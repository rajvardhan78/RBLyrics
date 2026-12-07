using System.Text.Json;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Sangat.Domain;
using Sangat.Infrastructure;
using Sangat.Realtime;

namespace Sangat.Api.Endpoints;

public static class ShowEndpoints
{
    public static IEndpointRouteBuilder MapShowEndpoints(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api").RequireAuthorization();

        api.MapGet("/groups/{groupId:guid}/shows", async (
            Guid groupId,
            HttpContext http,
            SangatDbContext db,
            CancellationToken ct) =>
        {
            var membership = await GetActiveMembershipAsync(db, groupId, http.User.GetUserId(), ct);
            if (membership is null) return Results.Forbid();

            var shows = await db.Shows.AsNoTracking()
                .Where(s => s.GroupId == groupId)
                .OrderByDescending(s => s.CreatedAt)
                .ToListAsync(ct);

            var showIds = shows.Select(s => s.Id).ToList();
            var songCounts = await db.Songs.AsNoTracking()
                .Where(s => showIds.Contains(s.ShowId))
                .GroupBy(s => s.ShowId)
                .Select(g => new { ShowId = g.Key, Count = g.Count() })
                .ToDictionaryAsync(x => x.ShowId, x => x.Count, ct);

            return Results.Ok(shows.Select(s => ToShowDto(s, songCounts.GetValueOrDefault(s.Id, 0))).ToList());
        });

        api.MapPost("/groups/{groupId:guid}/shows", async (
            Guid groupId,
            CreateShowRequest req,
            HttpContext http,
            SangatDbContext db,
            CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(req.Title))
            {
                return Results.BadRequest(new { error = "Show title is required." });
            }

            var membership = await GetActiveMembershipAsync(db, groupId, http.User.GetUserId(), ct);
            if (membership is null || !PermissionEvaluator.CanEditShowContent(membership.Role))
            {
                return Results.Forbid();
            }

            var mode = SessionMode.Cloud;
            if (!string.IsNullOrWhiteSpace(req.SessionMode) && !ProtocolStrings.TryParseSessionMode(req.SessionMode, out mode))
            {
                return Results.BadRequest(new { error = "SessionMode must be 'cloud' or 'lan'." });
            }

            var show = new Show
            {
                Id = Guid.NewGuid(),
                GroupId = groupId,
                Title = UnicodeTextNormalizer.NormalizeNfcPreservingJoiners(req.Title.Trim()),
                Status = ShowStatus.Draft,
                ContentVersion = 0,
                SessionMode = mode,
                CreatedAt = DateTimeOffset.UtcNow
            };
            db.Shows.Add(show);
            await db.SaveChangesAsync(ct);

            return Results.Created($"/api/shows/{show.Id}", ToShowDto(show, 0));
        });

        api.MapGet("/shows/{showId:guid}", async (
            Guid showId,
            HttpContext http,
            SangatDbContext db,
            CancellationToken ct) =>
        {
            var show = await db.Shows.AsNoTracking().FirstOrDefaultAsync(s => s.Id == showId, ct);
            if (show is null) return Results.NotFound();

            var membership = await GetActiveMembershipAsync(db, show.GroupId, http.User.GetUserId(), ct);
            if (membership is null) return Results.Forbid();

            var songs = await db.Songs.AsNoTracking()
                .Where(s => s.ShowId == showId)
                .OrderBy(s => s.Order)
                .ToListAsync(ct);

            return Results.Ok(new ShowDetailDto(
                show.Id,
                show.GroupId,
                show.Title,
                show.Status.ToProtocolString(),
                show.ContentVersion,
                show.PublishedAt,
                show.SessionMode.ToProtocolString(),
                show.CreatedAt,
                songs.Select(ToSongDto).ToList()));
        });

        api.MapPatch("/shows/{showId:guid}", async (
            Guid showId,
            UpdateShowRequest req,
            HttpContext http,
            SangatDbContext db,
            CancellationToken ct) =>
        {
            var show = await db.Shows.FirstOrDefaultAsync(s => s.Id == showId, ct);
            if (show is null) return Results.NotFound();

            var membership = await GetActiveMembershipAsync(db, show.GroupId, http.User.GetUserId(), ct);
            if (membership is null || !PermissionEvaluator.CanEditShowContent(membership.Role))
            {
                return Results.Forbid();
            }

            if (!PermissionEvaluator.CanModifyShowWhenStatusIs(show.Status))
            {
                return Results.Conflict(new { error = "Show cannot be modified while live." });
            }

            if (!string.IsNullOrWhiteSpace(req.Title))
            {
                show.Title = UnicodeTextNormalizer.NormalizeNfcPreservingJoiners(req.Title.Trim());
            }

            if (!string.IsNullOrWhiteSpace(req.SessionMode))
            {
                if (!ProtocolStrings.TryParseSessionMode(req.SessionMode, out var mode))
                {
                    return Results.BadRequest(new { error = "SessionMode must be 'cloud' or 'lan'." });
                }
                show.SessionMode = mode;
            }

            await db.SaveChangesAsync(ct);
            var count = await db.Songs.CountAsync(s => s.ShowId == showId, ct);
            return Results.Ok(ToShowDto(show, count));
        });

        api.MapDelete("/shows/{showId:guid}", async (
            Guid showId,
            HttpContext http,
            SangatDbContext db,
            CancellationToken ct) =>
        {
            var show = await db.Shows.FirstOrDefaultAsync(s => s.Id == showId, ct);
            if (show is null) return Results.NotFound();

            var membership = await GetActiveMembershipAsync(db, show.GroupId, http.User.GetUserId(), ct);
            if (membership is null || !PermissionEvaluator.CanEditShowContent(membership.Role))
            {
                return Results.Forbid();
            }

            if (!PermissionEvaluator.CanModifyShowWhenStatusIs(show.Status))
            {
                return Results.Conflict(new { error = "Show cannot be deleted while live." });
            }

            var songs = await db.Songs.Where(s => s.ShowId == showId).ToListAsync(ct);
            var songIds = songs.Select(s => s.Id).ToList();
            if (songIds.Count > 0)
            {
                var versions = await db.SongVersions.Where(v => songIds.Contains(v.SongId)).ToListAsync(ct);
                db.SongVersions.RemoveRange(versions);
            }
            db.Songs.RemoveRange(songs);

            var snapshots = await db.ShowSnapshots.Where(s => s.ShowId == showId).ToListAsync(ct);
            db.ShowSnapshots.RemoveRange(snapshots);

            var readiness = await db.ShowDeviceReadiness.Where(r => r.ShowId == showId).ToListAsync(ct);
            db.ShowDeviceReadiness.RemoveRange(readiness);

            var cues = await db.CueLogs.Where(c => c.ShowId == showId).ToListAsync(ct);
            db.CueLogs.RemoveRange(cues);

            var assignments = await db.ControllerAssignments.Where(a => a.ShowId == showId).ToListAsync(ct);
            db.ControllerAssignments.RemoveRange(assignments);

            var live = await db.LiveSessions.FirstOrDefaultAsync(l => l.ShowId == showId, ct);
            if (live is not null) db.LiveSessions.Remove(live);

            db.Shows.Remove(show);
            await db.SaveChangesAsync(ct);
            return Results.NoContent();
        });

        api.MapPost("/shows/{showId:guid}/songs", async (
            Guid showId,
            CreateSongRequest req,
            HttpContext http,
            SangatDbContext db,
            CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(req.Title))
            {
                return Results.BadRequest(new { error = "Song title is required." });
            }

            var show = await db.Shows.FirstOrDefaultAsync(s => s.Id == showId, ct);
            if (show is null) return Results.NotFound();

            var userId = http.User.GetUserId();
            var membership = await GetActiveMembershipAsync(db, show.GroupId, userId, ct);
            if (membership is null || !PermissionEvaluator.CanEditShowContent(membership.Role))
            {
                return Results.Forbid();
            }

            if (!PermissionEvaluator.CanModifyShowWhenStatusIs(show.Status))
            {
                return Results.Conflict(new { error = "Songs cannot be added while show is live." });
            }

            var maxOrder = await db.Songs.Where(s => s.ShowId == showId)
                .Select(s => (int?)s.Order)
                .MaxAsync(ct) ?? -1;

            var normalizedBlocks = UnicodeTextNormalizer.NormalizeBlocks(req.Content);
            var contentJson = JsonSerializer.Serialize(normalizedBlocks);
            var now = DateTimeOffset.UtcNow;

            var song = new Song
            {
                Id = Guid.NewGuid(),
                ShowId = showId,
                Order = maxOrder + 1,
                Title = UnicodeTextNormalizer.NormalizeNfcPreservingJoiners(req.Title.Trim()),
                ContentJson = contentJson,
                Version = 1,
                UpdatedAt = now,
                UpdatedBy = userId
            };
            db.Songs.Add(song);

            db.SongVersions.Add(new SongVersion
            {
                Id = Guid.NewGuid(),
                SongId = song.Id,
                Version = 1,
                ContentJson = contentJson,
                SavedAt = now,
                SavedBy = userId
            });

            await db.SaveChangesAsync(ct);
            return Results.Created($"/api/songs/{song.Id}", ToSongDto(song));
        });

        api.MapPut("/shows/{showId:guid}/songs/reorder", async (
            Guid showId,
            ReorderSongsRequest req,
            HttpContext http,
            SangatDbContext db,
            CancellationToken ct) =>
        {
            var show = await db.Shows.FirstOrDefaultAsync(s => s.Id == showId, ct);
            if (show is null) return Results.NotFound();

            var membership = await GetActiveMembershipAsync(db, show.GroupId, http.User.GetUserId(), ct);
            if (membership is null || !PermissionEvaluator.CanEditShowContent(membership.Role))
            {
                return Results.Forbid();
            }

            if (!PermissionEvaluator.CanModifyShowWhenStatusIs(show.Status))
            {
                return Results.Conflict(new { error = "Songs cannot be reordered while show is live." });
            }

            var songs = await db.Songs.Where(s => s.ShowId == showId).ToListAsync(ct);
            var map = songs.ToDictionary(s => s.Id);
            var order = 0;

            foreach (var id in req.SongIds)
            {
                if (map.TryGetValue(id, out var song))
                {
                    song.Order = order++;
                }
            }

            foreach (var remaining in songs.Where(s => !req.SongIds.Contains(s.Id)).OrderBy(s => s.Order))
            {
                remaining.Order = order++;
            }

            await db.SaveChangesAsync(ct);
            return Results.Ok(songs.OrderBy(s => s.Order).Select(ToSongDto).ToList());
        });

        api.MapPatch("/songs/{songId:guid}", async (
            Guid songId,
            UpdateSongRequest req,
            HttpContext http,
            SangatDbContext db,
            CancellationToken ct) =>
        {
            var song = await db.Songs.FirstOrDefaultAsync(s => s.Id == songId, ct);
            if (song is null) return Results.NotFound();

            var show = await db.Shows.AsNoTracking().FirstOrDefaultAsync(s => s.Id == song.ShowId, ct);
            if (show is null) return Results.NotFound();

            var userId = http.User.GetUserId();
            var membership = await GetActiveMembershipAsync(db, show.GroupId, userId, ct);
            if (membership is null || !PermissionEvaluator.CanEditShowContent(membership.Role))
            {
                return Results.Forbid();
            }

            if (!PermissionEvaluator.CanModifyShowWhenStatusIs(show.Status))
            {
                return Results.Conflict(new { error = "Lyrics cannot be edited while show is live." });
            }

            var now = DateTimeOffset.UtcNow;
            if (!string.IsNullOrWhiteSpace(req.Title))
            {
                song.Title = UnicodeTextNormalizer.NormalizeNfcPreservingJoiners(req.Title.Trim());
            }

            if (req.Content is not null)
            {
                var normalizedBlocks = UnicodeTextNormalizer.NormalizeBlocks(req.Content);
                song.ContentJson = JsonSerializer.Serialize(normalizedBlocks);
            }

            song.Version++;
            song.UpdatedAt = now;
            song.UpdatedBy = userId;

            db.SongVersions.Add(new SongVersion
            {
                Id = Guid.NewGuid(),
                SongId = song.Id,
                Version = song.Version,
                ContentJson = song.ContentJson,
                SavedAt = now,
                SavedBy = userId
            });

            await db.SaveChangesAsync(ct);
            return Results.Ok(ToSongDto(song));
        });

        api.MapDelete("/songs/{songId:guid}", async (
            Guid songId,
            HttpContext http,
            SangatDbContext db,
            CancellationToken ct) =>
        {
            var song = await db.Songs.FirstOrDefaultAsync(s => s.Id == songId, ct);
            if (song is null) return Results.NotFound();

            var show = await db.Shows.AsNoTracking().FirstOrDefaultAsync(s => s.Id == song.ShowId, ct);
            if (show is null) return Results.NotFound();

            var membership = await GetActiveMembershipAsync(db, show.GroupId, http.User.GetUserId(), ct);
            if (membership is null || !PermissionEvaluator.CanEditShowContent(membership.Role))
            {
                return Results.Forbid();
            }

            if (!PermissionEvaluator.CanModifyShowWhenStatusIs(show.Status))
            {
                return Results.Conflict(new { error = "Songs cannot be deleted while show is live." });
            }

            var versions = await db.SongVersions.Where(v => v.SongId == songId).ToListAsync(ct);
            db.SongVersions.RemoveRange(versions);
            db.Songs.Remove(song);
            await db.SaveChangesAsync(ct);
            return Results.NoContent();
        });

        api.MapGet("/songs/{songId:guid}/versions", async (
            Guid songId,
            HttpContext http,
            SangatDbContext db,
            CancellationToken ct) =>
        {
            var song = await db.Songs.AsNoTracking().FirstOrDefaultAsync(s => s.Id == songId, ct);
            if (song is null) return Results.NotFound();

            var show = await db.Shows.AsNoTracking().FirstOrDefaultAsync(s => s.Id == song.ShowId, ct);
            if (show is null) return Results.NotFound();

            var membership = await GetActiveMembershipAsync(db, show.GroupId, http.User.GetUserId(), ct);
            if (membership is null) return Results.Forbid();

            var versions = await db.SongVersions.AsNoTracking()
                .Where(v => v.SongId == songId)
                .OrderByDescending(v => v.Version)
                .ToListAsync(ct);

            var userIds = versions.Select(v => v.SavedBy).Distinct().ToList();
            var userNames = await db.Users.AsNoTracking()
                .Where(u => userIds.Contains(u.Id))
                .ToDictionaryAsync(u => u.Id, u => u.Name, ct);

            var result = versions.Select(v => new SongVersionDto(
                v.Id,
                v.SongId,
                v.Version,
                DeserializeBlocks(v.ContentJson),
                v.SavedAt,
                v.SavedBy,
                userNames.GetValueOrDefault(v.SavedBy)))
                .ToList();

            return Results.Ok(result);
        });

        api.MapPost("/songs/{songId:guid}/versions/{versionId:guid}/restore", async (
            Guid songId,
            Guid versionId,
            HttpContext http,
            SangatDbContext db,
            CancellationToken ct) =>
        {
            var song = await db.Songs.FirstOrDefaultAsync(s => s.Id == songId, ct);
            if (song is null) return Results.NotFound();

            var show = await db.Shows.AsNoTracking().FirstOrDefaultAsync(s => s.Id == song.ShowId, ct);
            if (show is null) return Results.NotFound();

            var userId = http.User.GetUserId();
            var membership = await GetActiveMembershipAsync(db, show.GroupId, userId, ct);
            if (membership is null || !PermissionEvaluator.CanEditShowContent(membership.Role))
            {
                return Results.Forbid();
            }

            if (!PermissionEvaluator.CanModifyShowWhenStatusIs(show.Status))
            {
                return Results.Conflict(new { error = "Song versions cannot be restored while show is live." });
            }

            var versionRow = await db.SongVersions.AsNoTracking()
                .FirstOrDefaultAsync(v => v.Id == versionId && v.SongId == songId, ct);
            if (versionRow is null) return Results.NotFound();

            var now = DateTimeOffset.UtcNow;
            song.ContentJson = versionRow.ContentJson;
            song.Version++;
            song.UpdatedAt = now;
            song.UpdatedBy = userId;

            db.SongVersions.Add(new SongVersion
            {
                Id = Guid.NewGuid(),
                SongId = song.Id,
                Version = song.Version,
                ContentJson = song.ContentJson,
                SavedAt = now,
                SavedBy = userId
            });

            await db.SaveChangesAsync(ct);
            return Results.Ok(ToSongDto(song));
        });

        api.MapPost("/shows/{showId:guid}/publish", async (
            Guid showId,
            HttpContext http,
            SangatDbContext db,
            LiveShowManager liveManager,
            IShowSessionStore sessionStore,
            CancellationToken ct) =>
        {
            var show = await db.Shows.FirstOrDefaultAsync(s => s.Id == showId, ct);
            if (show is null) return Results.NotFound();

            var userId = http.User.GetUserId();
            var membership = await GetActiveMembershipAsync(db, show.GroupId, userId, ct);
            if (membership is null || !PermissionEvaluator.CanEditShowContent(membership.Role))
            {
                return Results.Forbid();
            }

            if (!PermissionEvaluator.CanModifyShowWhenStatusIs(show.Status))
            {
                return Results.Conflict(new { error = "Show cannot be republished while live." });
            }

            var songs = await db.Songs.AsNoTracking()
                .Where(s => s.ShowId == showId)
                .OrderBy(s => s.Order)
                .ToListAsync(ct);

            var now = DateTimeOffset.UtcNow;
            var nextVersion = show.ContentVersion + 1;

            var payload = new ShowSnapshotPayload
            {
                ShowId = show.Id,
                GroupId = show.GroupId,
                Title = show.Title,
                ContentVersion = nextVersion,
                PublishedAt = now,
                Songs = songs.Select(s => new SnapshotSongDto
                {
                    Id = s.Id,
                    Order = s.Order,
                    Title = s.Title,
                    Version = s.Version,
                    Blocks = DeserializeBlocks(s.ContentJson)
                }).ToList()
            };

            var snapshot = new ShowSnapshot
            {
                Id = Guid.NewGuid(),
                ShowId = show.Id,
                ContentVersion = nextVersion,
                PublishedContentJson = JsonSerializer.Serialize(payload),
                PublishedAt = now,
                PublishedBy = userId
            };
            db.ShowSnapshots.Add(snapshot);

            show.ContentVersion = nextVersion;
            show.PublishedAt = now;
            if (show.Status is ShowStatus.Draft or ShowStatus.Ended)
            {
                show.Status = ShowStatus.Ready;
            }

            await db.SaveChangesAsync(ct);
            await liveManager.RefreshPublishedShowAsync(showId, sessionStore, ct);

            return Results.Ok(new PublishShowResponse(show.Id, nextVersion, now, payload));
        });

        api.MapGet("/shows/{showId:guid}/snapshot", async (
            Guid showId,
            Guid? deviceId,
            HttpContext http,
            SangatDbContext db,
            ShowPassService showPassService,
            CancellationToken ct) =>
        {
            var show = await db.Shows.AsNoTracking().FirstOrDefaultAsync(s => s.Id == showId, ct);
            if (show is null) return Results.NotFound();

            var userId = http.User.GetUserId();
            var membership = await GetActiveMembershipAsync(db, show.GroupId, userId, ct);
            if (membership is null) return Results.Forbid();

            if (show.ContentVersion <= 0)
            {
                return Results.BadRequest(new { error = "Show has not been published yet." });
            }

            var snapshotRow = await db.ShowSnapshots.AsNoTracking()
                .FirstOrDefaultAsync(s => s.ShowId == showId && s.ContentVersion == show.ContentVersion, ct);
            if (snapshotRow is null) return Results.NotFound();

            var payload = JsonSerializer.Deserialize<ShowSnapshotPayload>(snapshotRow.PublishedContentJson)
                ?? throw new InvalidOperationException("Corrupt snapshot JSON.");

            var user = await db.Users.AsNoTracking().FirstAsync(u => u.Id == userId, ct);
            var effectiveDeviceId = deviceId ?? http.User.GetDeviceId() ?? Guid.NewGuid();
            var pass = await showPassService.IssueShowPassAsync(
                db,
                showId,
                user,
                effectiveDeviceId,
                membership.Role,
                show.ContentVersion,
                ct);

            return Results.Ok(new SnapshotResponse(
                payload,
                new ShowPassDto(
                    pass.Token,
                    pass.ExpiresAt,
                    pass.ShowId,
                    pass.UserId,
                    pass.DeviceId,
                    pass.Role,
                    pass.ContentVersion)));
        });

        api.MapGet("/shows/{showId:guid}/bundle", async (
            Guid showId,
            HttpContext http,
            SangatDbContext db,
            ShowPassService showPassService,
            CancellationToken ct) =>
        {
            var show = await db.Shows.AsNoTracking().FirstOrDefaultAsync(s => s.Id == showId, ct);
            if (show is null) return Results.NotFound();

            var userId = http.User.GetUserId();
            var membership = await GetActiveMembershipAsync(db, show.GroupId, userId, ct);
            if (membership is null || !PermissionEvaluator.CanEditShowContent(membership.Role))
            {
                return Results.Forbid();
            }

            if (show.ContentVersion <= 0)
            {
                return Results.BadRequest(new { error = "Show must be published before exporting a .sangat bundle." });
            }

            var snapshotRow = await db.ShowSnapshots.AsNoTracking()
                .FirstOrDefaultAsync(s => s.ShowId == showId && s.ContentVersion == show.ContentVersion, ct);
            if (snapshotRow is null) return Results.NotFound();

            var payload = JsonSerializer.Deserialize<ShowSnapshotPayload>(snapshotRow.PublishedContentJson)
                ?? throw new InvalidOperationException("Corrupt snapshot JSON.");

            var activeMembers = await db.Memberships.AsNoTracking()
                .Where(m => m.GroupId == show.GroupId && m.Status == MembershipStatus.Active)
                .ToListAsync(ct);

            var memberIds = activeMembers.Select(m => m.UserId).ToList();
            var users = await db.Users.AsNoTracking()
                .Where(u => memberIds.Contains(u.Id))
                .ToDictionaryAsync(u => u.Id, ct);

            var allowlist = activeMembers
                .Where(m => users.ContainsKey(m.UserId))
                .Select(m =>
                {
                    var u = users[m.UserId];
                    return new BundleAllowlistEntry
                    {
                        UserId = u.Id,
                        Name = u.Name,
                        Email = u.Email,
                        Role = m.Role.ToProtocolString()
                    };
                })
                .ToList();

            var (_, publicKeyPem) = await showPassService.GetOrCreateKeyPairAsync(db, ct);

            var bundle = new SangatBundleDto
            {
                BundleVersion = 1,
                ExportedAt = DateTimeOffset.UtcNow,
                ShowId = show.Id,
                GroupId = show.GroupId,
                Title = show.Title,
                SessionMode = show.SessionMode.ToProtocolString(),
                Snapshot = payload,
                Allowlist = allowlist,
                VerificationKey = new BundleVerificationKey
                {
                    Algorithm = "ES256",
                    PublicKeyPem = publicKeyPem
                }
            };

            return Results.Ok(bundle);
        });

        api.MapPost("/shows/{showId:guid}/readiness", async (
            Guid showId,
            ReadinessUpsertRequest req,
            HttpContext http,
            SangatDbContext db,
            IShowSessionStore sessionStore,
            LiveShowManager liveManager,
            IHubContext<ShowHub> hubContext,
            CancellationToken ct) =>
        {
            var show = await db.Shows.AsNoTracking().FirstOrDefaultAsync(s => s.Id == showId, ct);
            if (show is null) return Results.NotFound();

            var userId = http.User.GetUserId();
            var membership = await GetActiveMembershipAsync(db, show.GroupId, userId, ct);
            if (membership is null) return Results.Forbid();

            var user = await db.Users.AsNoTracking().FirstAsync(u => u.Id == userId, ct);

            var dto = await sessionStore.UpsertReadinessAsync(
                showId,
                userId,
                user.Name,
                membership.Role,
                new SetDeviceReadinessRequest(
                    showId,
                    req.DeviceId,
                    req.DeviceName,
                    req.Platform,
                    req.AppVersion,
                    req.ContentVersion,
                    req.ShowPassStatus,
                    req.ChecklistDone,
                    req.KeepAwakeStatus),
                ct);

            await liveManager.BroadcastReadinessAsync(showId, dto, hubContext, ct);
            return Results.Ok(dto);
        });

        api.MapGet("/shows/{showId:guid}/readiness", async (
            Guid showId,
            HttpContext http,
            SangatDbContext db,
            IShowSessionStore sessionStore,
            CancellationToken ct) =>
        {
            var show = await db.Shows.AsNoTracking().FirstOrDefaultAsync(s => s.Id == showId, ct);
            if (show is null) return Results.NotFound();

            var membership = await GetActiveMembershipAsync(db, show.GroupId, http.User.GetUserId(), ct);
            if (membership is null) return Results.Forbid();

            var board = await sessionStore.GetReadinessBoardAsync(showId, ct);
            return Results.Ok(board);
        });

        api.MapGet("/shows/{showId:guid}/cues", async (
            Guid showId,
            HttpContext http,
            SangatDbContext db,
            CancellationToken ct) =>
        {
            var show = await db.Shows.AsNoTracking().FirstOrDefaultAsync(s => s.Id == showId, ct);
            if (show is null) return Results.NotFound();

            var membership = await GetActiveMembershipAsync(db, show.GroupId, http.User.GetUserId(), ct);
            if (membership is null) return Results.Forbid();

            var cues = await db.CueLogs.AsNoTracking()
                .Where(c => c.ShowId == showId)
                .OrderByDescending(c => c.SentAt)
                .Take(100)
                .ToListAsync(ct);

            var senderIds = cues.Select(c => c.SenderId).Distinct().ToList();
            var names = await db.Users.AsNoTracking()
                .Where(u => senderIds.Contains(u.Id))
                .ToDictionaryAsync(u => u.Id, u => u.Name, ct);

            var result = cues.Select(c => new CueLogDto(
                c.Id,
                c.ShowId,
                c.SenderId,
                names.GetValueOrDefault(c.SenderId, "Member"),
                c.Text,
                JsonSerializer.Deserialize<List<Guid>>(c.TargetsJson) ?? [],
                c.SentAt,
                c.ExpiresAt))
                .ToList();

            return Results.Ok(result);
        });

        return app;
    }

    private static async Task<Membership?> GetActiveMembershipAsync(
        SangatDbContext db,
        Guid groupId,
        Guid userId,
        CancellationToken ct)
    {
        return await db.Memberships.AsNoTracking()
            .FirstOrDefaultAsync(m => m.GroupId == groupId && m.UserId == userId && m.Status == MembershipStatus.Active, ct);
    }

    private static ShowDto ToShowDto(Show s, int songCount) => new(
        s.Id,
        s.GroupId,
        s.Title,
        s.Status.ToProtocolString(),
        s.ContentVersion,
        s.PublishedAt,
        s.SessionMode.ToProtocolString(),
        s.CreatedAt,
        songCount);

    private static SongDto ToSongDto(Song s) => new(
        s.Id,
        s.ShowId,
        s.Order,
        s.Title,
        DeserializeBlocks(s.ContentJson),
        s.Version,
        s.UpdatedAt,
        s.UpdatedBy);

    private static List<BlockDto> DeserializeBlocks(string json)
    {
        if (string.IsNullOrWhiteSpace(json)) return [];
        return JsonSerializer.Deserialize<List<BlockDto>>(json) ?? [];
    }
}
