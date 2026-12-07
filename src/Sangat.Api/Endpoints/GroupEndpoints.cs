using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Sangat.Domain;
using Sangat.Infrastructure;
using Sangat.Realtime;

namespace Sangat.Api.Endpoints;

public static class GroupEndpoints
{
    public static IEndpointRouteBuilder MapGroupEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/groups").RequireAuthorization();

        group.MapPost("/", async (
            CreateGroupRequest req,
            HttpContext http,
            SangatDbContext db,
            CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(req.Name))
            {
                return Results.BadRequest(new { error = "Group name is required." });
            }

            var userId = http.User.GetUserId();
            var joinCode = await GenerateUniqueJoinCodeAsync(db, ct);
            var now = DateTimeOffset.UtcNow;

            var entity = new Group
            {
                Id = Guid.NewGuid(),
                Name = UnicodeTextNormalizer.NormalizeNfcPreservingJoiners(req.Name.Trim()),
                OwnerId = userId,
                JoinCode = joinCode,
                SettingsJson = string.IsNullOrWhiteSpace(req.SettingsJson) ? "{}" : req.SettingsJson,
                CreatedAt = now
            };
            db.Groups.Add(entity);

            var membership = new Membership
            {
                GroupId = entity.Id,
                UserId = userId,
                Role = GroupRole.Admin,
                Status = MembershipStatus.Active,
                JoinedAt = now,
                UpdatedAt = now
            };
            db.Memberships.Add(membership);

            await db.SaveChangesAsync(ct);

            return Results.Created($"/api/groups/{entity.Id}", ToGroupDto(entity, membership));
        });

        group.MapGet("/", async (
            HttpContext http,
            SangatDbContext db,
            CancellationToken ct) =>
        {
            var userId = http.User.GetUserId();
            var memberships = await db.Memberships.AsNoTracking()
                .Where(m => m.UserId == userId && m.Status != MembershipStatus.Removed)
                .ToListAsync(ct);

            var groupIds = memberships.Select(m => m.GroupId).ToList();
            var groups = await db.Groups.AsNoTracking()
                .Where(g => groupIds.Contains(g.Id))
                .ToDictionaryAsync(g => g.Id, ct);

            var result = memberships
                .Where(m => groups.ContainsKey(m.GroupId))
                .Select(m => ToGroupDto(groups[m.GroupId], m))
                .OrderByDescending(g => g.CreatedAt)
                .ToList();

            return Results.Ok(result);
        });

        group.MapGet("/{groupId:guid}", async (
            Guid groupId,
            HttpContext http,
            SangatDbContext db,
            CancellationToken ct) =>
        {
            var userId = http.User.GetUserId();
            var myMembership = await db.Memberships.AsNoTracking()
                .FirstOrDefaultAsync(m => m.GroupId == groupId && m.UserId == userId, ct);

            if (myMembership is null || myMembership.Status != MembershipStatus.Active)
            {
                return Results.Forbid();
            }

            var entity = await db.Groups.AsNoTracking().FirstOrDefaultAsync(g => g.Id == groupId, ct);
            if (entity is null) return Results.NotFound();

            var isAdmin = myMembership.Role == GroupRole.Admin;
            var membersQuery = db.Memberships.AsNoTracking()
                .Where(m => m.GroupId == groupId && (isAdmin ? m.Status != MembershipStatus.Removed : m.Status == MembershipStatus.Active));

            var members = await membersQuery.ToListAsync(ct);
            var userIds = members.Select(m => m.UserId).Distinct().ToList();
            var users = await db.Users.AsNoTracking()
                .Where(u => userIds.Contains(u.Id))
                .ToDictionaryAsync(u => u.Id, ct);

            var memberDtos = members
                .Where(m => users.ContainsKey(m.UserId))
                .Select(m =>
                {
                    var u = users[m.UserId];
                    return new GroupMemberDto(
                        u.Id,
                        u.Name,
                        u.Email,
                        u.PhotoUrl,
                        m.Role.ToProtocolString(),
                        m.Status.ToProtocolString(),
                        m.JoinedAt);
                })
                .OrderBy(m => m.Status == "pending" ? 0 : 1)
                .ThenBy(m => m.Name, StringComparer.OrdinalIgnoreCase)
                .ToList();

            return Results.Ok(new GroupDetailDto(
                entity.Id,
                entity.Name,
                entity.OwnerId,
                isAdmin ? entity.JoinCode : null,
                isAdmin ? JoinCodeHelper.Format(entity.JoinCode) : null,
                entity.SettingsJson,
                entity.CreatedAt,
                myMembership.Role.ToProtocolString(),
                myMembership.Status.ToProtocolString(),
                memberDtos));
        });

        group.MapPost("/join", async (
            JoinGroupRequest req,
            HttpContext http,
            SangatDbContext db,
            CancellationToken ct) =>
        {
            if (!JoinCodeHelper.TryNormalize(req.JoinCode, out var normalizedCode))
            {
                return Results.BadRequest(new { error = "Invalid 10-character join code." });
            }

            var entity = await db.Groups.AsNoTracking().FirstOrDefaultAsync(g => g.JoinCode == normalizedCode, ct);
            if (entity is null)
            {
                return Results.NotFound(new { error = "Group not found for that join code." });
            }

            var userId = http.User.GetUserId();
            var existing = await db.Memberships
                .FirstOrDefaultAsync(m => m.GroupId == entity.Id && m.UserId == userId, ct);

            var now = DateTimeOffset.UtcNow;
            if (existing is null)
            {
                existing = new Membership
                {
                    GroupId = entity.Id,
                    UserId = userId,
                    Role = GroupRole.Singer,
                    Status = MembershipStatus.Pending,
                    JoinedAt = now,
                    UpdatedAt = now
                };
                db.Memberships.Add(existing);
                await db.SaveChangesAsync(ct);
            }
            else if (existing.Status == MembershipStatus.Removed)
            {
                existing.Status = MembershipStatus.Pending;
                existing.Role = GroupRole.Singer;
                existing.UpdatedAt = now;
                await db.SaveChangesAsync(ct);
            }

            return Results.Ok(new
            {
                groupId = entity.Id,
                groupName = entity.Name,
                status = existing.Status.ToProtocolString()
            });
        }).RequireRateLimiting("join-rate-limit");

        group.MapPost("/{groupId:guid}/members/{targetUserId:guid}/approve", async (
            Guid groupId,
            Guid targetUserId,
            ApproveMemberRequest req,
            HttpContext http,
            SangatDbContext db,
            CancellationToken ct) =>
        {
            if (!ProtocolStrings.TryParseRole(req.Role, out var role))
            {
                return Results.BadRequest(new { error = "Role must be admin, editor, or singer." });
            }

            var callerId = http.User.GetUserId();
            if (!await IsActiveAdminAsync(db, groupId, callerId, ct))
            {
                return Results.Forbid();
            }

            var membership = await db.Memberships
                .FirstOrDefaultAsync(m => m.GroupId == groupId && m.UserId == targetUserId, ct);
            if (membership is null) return Results.NotFound();

            membership.Role = role;
            membership.Status = MembershipStatus.Active;
            membership.UpdatedAt = DateTimeOffset.UtcNow;
            await db.SaveChangesAsync(ct);

            var user = await db.Users.AsNoTracking().FirstAsync(u => u.Id == targetUserId, ct);
            return Results.Ok(new GroupMemberDto(
                user.Id,
                user.Name,
                user.Email,
                user.PhotoUrl,
                membership.Role.ToProtocolString(),
                membership.Status.ToProtocolString(),
                membership.JoinedAt));
        });

        group.MapPatch("/{groupId:guid}/members/{targetUserId:guid}/role", async (
            Guid groupId,
            Guid targetUserId,
            ChangeRoleRequest req,
            HttpContext http,
            SangatDbContext db,
            CancellationToken ct) =>
        {
            if (!ProtocolStrings.TryParseRole(req.Role, out var role))
            {
                return Results.BadRequest(new { error = "Role must be admin, editor, or singer." });
            }

            var callerId = http.User.GetUserId();
            if (!await IsActiveAdminAsync(db, groupId, callerId, ct))
            {
                return Results.Forbid();
            }

            var membership = await db.Memberships
                .FirstOrDefaultAsync(m => m.GroupId == groupId && m.UserId == targetUserId && m.Status == MembershipStatus.Active, ct);
            if (membership is null) return Results.NotFound();

            membership.Role = role;
            membership.UpdatedAt = DateTimeOffset.UtcNow;
            await db.SaveChangesAsync(ct);

            var user = await db.Users.AsNoTracking().FirstAsync(u => u.Id == targetUserId, ct);
            return Results.Ok(new GroupMemberDto(
                user.Id,
                user.Name,
                user.Email,
                user.PhotoUrl,
                membership.Role.ToProtocolString(),
                membership.Status.ToProtocolString(),
                membership.JoinedAt));
        });

        group.MapPost("/{groupId:guid}/rotate-code", async (
            Guid groupId,
            HttpContext http,
            SangatDbContext db,
            CancellationToken ct) =>
        {
            var callerId = http.User.GetUserId();
            if (!await IsActiveAdminAsync(db, groupId, callerId, ct))
            {
                return Results.Forbid();
            }

            var entity = await db.Groups.FirstOrDefaultAsync(g => g.Id == groupId, ct);
            if (entity is null) return Results.NotFound();

            entity.JoinCode = await GenerateUniqueJoinCodeAsync(db, ct);
            await db.SaveChangesAsync(ct);

            return Results.Ok(new
            {
                joinCode = entity.JoinCode,
                formattedJoinCode = JoinCodeHelper.Format(entity.JoinCode)
            });
        });

        group.MapDelete("/{groupId:guid}/members/{targetUserId:guid}", async (
            Guid groupId,
            Guid targetUserId,
            HttpContext http,
            SangatDbContext db,
            LiveShowManager liveManager,
            IHubContext<ShowHub> hubContext,
            CancellationToken ct) =>
        {
            var callerId = http.User.GetUserId();
            if (!await IsActiveAdminAsync(db, groupId, callerId, ct))
            {
                return Results.Forbid();
            }

            var membership = await db.Memberships
                .FirstOrDefaultAsync(m => m.GroupId == groupId && m.UserId == targetUserId, ct);
            if (membership is null) return Results.NotFound();

            if (targetUserId == callerId)
            {
                var otherAdmins = await db.Memberships.CountAsync(
                    m => m.GroupId == groupId && m.UserId != callerId && m.Status == MembershipStatus.Active && m.Role == GroupRole.Admin,
                    ct);
                if (otherAdmins == 0)
                {
                    return Results.BadRequest(new { error = "Cannot remove the sole admin of a group." });
                }
            }

            membership.Status = MembershipStatus.Removed;
            membership.UpdatedAt = DateTimeOffset.UtcNow;
            await db.SaveChangesAsync(ct);

            await liveManager.RevokeMemberAccessAsync(groupId, targetUserId, hubContext, ct);
            return Results.NoContent();
        });

        return app;
    }

    private static async Task<bool> IsActiveAdminAsync(SangatDbContext db, Guid groupId, Guid userId, CancellationToken ct)
    {
        var membership = await db.Memberships.AsNoTracking()
            .FirstOrDefaultAsync(m => m.GroupId == groupId && m.UserId == userId, ct);
        return membership is not null
            && membership.Status == MembershipStatus.Active
            && PermissionEvaluator.CanManageGroup(membership.Role);
    }

    private static async Task<string> GenerateUniqueJoinCodeAsync(SangatDbContext db, CancellationToken ct)
    {
        for (var i = 0; i < 10; i++)
        {
            var candidate = JoinCodeHelper.Generate();
            var exists = await db.Groups.AsNoTracking().AnyAsync(g => g.JoinCode == candidate, ct);
            if (!exists) return candidate;
        }
        throw new InvalidOperationException("Failed to generate a unique join code.");
    }

    private static GroupDto ToGroupDto(Group group, Membership membership)
    {
        var showCode = membership.Status == MembershipStatus.Active && membership.Role == GroupRole.Admin;
        return new GroupDto(
            group.Id,
            group.Name,
            group.OwnerId,
            showCode ? group.JoinCode : null,
            showCode ? JoinCodeHelper.Format(group.JoinCode) : null,
            group.SettingsJson,
            group.CreatedAt,
            membership.Role.ToProtocolString(),
            membership.Status.ToProtocolString());
    }
}
