using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Sangat.Domain;
using Sangat.Infrastructure;

namespace Sangat.Realtime;

public sealed class EfShowSessionStore : IShowSessionStore
{
    private readonly SangatDbContext _db;
    private readonly ShowPassService _showPassService;

    public EfShowSessionStore(SangatDbContext db, ShowPassService showPassService)
    {
        _db = db;
        _showPassService = showPassService;
    }

    public async Task<ParticipantAuthInfo?> AuthorizeParticipantAsync(
        Guid showId,
        Guid? jwtUserId,
        string? showPass,
        CancellationToken ct = default)
    {
        var show = await _db.Shows.AsNoTracking().FirstOrDefaultAsync(x => x.Id == showId, ct);
        if (show is null) return null;

        Guid effectiveUserId;
        if (jwtUserId.HasValue)
        {
            effectiveUserId = jwtUserId.Value;
        }
        else if (!string.IsNullOrWhiteSpace(showPass))
        {
            var (_, publicPem) = await _showPassService.GetOrCreateKeyPairAsync(_db, ct);
            var verified = ShowPassService.VerifyShowPass(showPass, publicPem, showId);
            if (verified is null) return null;
            effectiveUserId = verified.UserId;
        }
        else
        {
            return null;
        }

        var membership = await _db.Memberships.AsNoTracking()
            .FirstOrDefaultAsync(x => x.GroupId == show.GroupId && x.UserId == effectiveUserId, ct);
        if (membership is null) return null;

        var user = await _db.Users.AsNoTracking().FirstOrDefaultAsync(x => x.Id == effectiveUserId, ct);
        if (user is null) return null;

        return new ParticipantAuthInfo(user.Id, user.Name, membership.Role, membership.Status, show.GroupId);
    }

    public async Task<ParticipantAuthInfo?> GetActiveGroupMemberAsync(
        Guid groupId,
        Guid userId,
        CancellationToken ct = default)
    {
        var membership = await _db.Memberships.AsNoTracking()
            .FirstOrDefaultAsync(x => x.GroupId == groupId && x.UserId == userId, ct);
        if (membership is null || membership.Status != MembershipStatus.Active) return null;

        var user = await _db.Users.AsNoTracking().FirstOrDefaultAsync(x => x.Id == userId, ct);
        if (user is null) return null;

        return new ParticipantAuthInfo(user.Id, user.Name, membership.Role, membership.Status, groupId);
    }

    public async Task<LoadedShowData?> LoadShowDataAsync(Guid showId, CancellationToken ct = default)
    {
        var show = await _db.Shows.AsNoTracking().FirstOrDefaultAsync(x => x.Id == showId, ct);
        if (show is null) return null;

        ShowSnapshotPayload? snapshotPayload = null;
        if (show.ContentVersion > 0)
        {
            var snapshot = await _db.ShowSnapshots.AsNoTracking()
                .FirstOrDefaultAsync(x => x.ShowId == showId && x.ContentVersion == show.ContentVersion, ct);
            if (snapshot is not null)
            {
                snapshotPayload = JsonSerializer.Deserialize<ShowSnapshotPayload>(snapshot.PublishedContentJson);
            }
        }

        var live = await _db.LiveSessions.AsNoTracking().FirstOrDefaultAsync(x => x.ShowId == showId, ct);
        string? controllerName = null;
        if (live?.ControllerUserId is Guid cid)
        {
            controllerName = await _db.Users.AsNoTracking()
                .Where(u => u.Id == cid)
                .Select(u => u.Name)
                .FirstOrDefaultAsync(ct);
        }

        return new LoadedShowData(
            show.Id,
            show.GroupId,
            show.Status,
            show.SessionMode,
            show.ContentVersion,
            snapshotPayload,
            live,
            controllerName);
    }

    public async Task SaveLiveSessionAsync(
        LiveSession session,
        ShowStatus? updatedShowStatus = null,
        CancellationToken ct = default)
    {
        var existing = await _db.LiveSessions.FirstOrDefaultAsync(x => x.ShowId == session.ShowId, ct);
        if (existing is null)
        {
            _db.LiveSessions.Add(new LiveSession
            {
                ShowId = session.ShowId,
                Mode = session.Mode,
                HostInstanceId = session.HostInstanceId,
                Status = session.Status,
                StartedAt = session.StartedAt,
                EndedAt = session.EndedAt,
                CurrentSongId = session.CurrentSongId,
                CurrentBlockId = session.CurrentBlockId,
                Seq = session.Seq,
                ControllerUserId = session.ControllerUserId,
                ControllerDeviceId = session.ControllerDeviceId,
                ControllerEpoch = session.ControllerEpoch,
                ContentVersion = session.ContentVersion
            });
        }
        else
        {
            existing.Mode = session.Mode;
            existing.HostInstanceId = session.HostInstanceId;
            existing.Status = session.Status;
            existing.StartedAt = session.StartedAt;
            existing.EndedAt = session.EndedAt;
            existing.CurrentSongId = session.CurrentSongId;
            existing.CurrentBlockId = session.CurrentBlockId;
            existing.Seq = session.Seq;
            existing.ControllerUserId = session.ControllerUserId;
            existing.ControllerDeviceId = session.ControllerDeviceId;
            existing.ControllerEpoch = session.ControllerEpoch;
            existing.ContentVersion = session.ContentVersion;
        }

        if (updatedShowStatus.HasValue)
        {
            var show = await _db.Shows.FirstOrDefaultAsync(x => x.Id == session.ShowId, ct);
            if (show is not null)
            {
                show.Status = updatedShowStatus.Value;
            }
        }

        await _db.SaveChangesAsync(ct);
    }

    public async Task RecordControllerAssignmentAsync(
        Guid showId,
        Guid userId,
        Guid deviceId,
        long epoch,
        Guid assignedByUserId,
        CancellationToken ct = default)
    {
        var active = await _db.ControllerAssignments
            .Where(x => x.ShowId == showId && x.RevokedAt == null)
            .ToListAsync(ct);
        var now = DateTimeOffset.UtcNow;
        foreach (var item in active)
        {
            item.RevokedAt = now;
        }

        _db.ControllerAssignments.Add(new ControllerAssignment
        {
            Id = Guid.NewGuid(),
            ShowId = showId,
            UserId = userId,
            DeviceId = deviceId,
            Epoch = epoch,
            AssignedAt = now,
            AssignedBy = assignedByUserId
        });

        await _db.SaveChangesAsync(ct);
    }

    public async Task SaveCueLogAsync(CueLog cueLog, CancellationToken ct = default)
    {
        _db.CueLogs.Add(cueLog);
        await _db.SaveChangesAsync(ct);
    }

    public async Task EnsureDeviceRegisteredAsync(
        Guid userId,
        Guid deviceId,
        string deviceName,
        string platform,
        string appVersion,
        CancellationToken ct = default)
    {
        var now = DateTimeOffset.UtcNow;
        var device = await _db.Devices.FirstOrDefaultAsync(x => x.Id == deviceId, ct);
        if (device is null)
        {
            _db.Devices.Add(new Device
            {
                Id = deviceId,
                UserId = userId,
                DeviceName = string.IsNullOrWhiteSpace(deviceName) ? "Browser" : deviceName.Trim(),
                Platform = string.IsNullOrWhiteSpace(platform) ? "web" : platform.Trim(),
                AppVersion = string.IsNullOrWhiteSpace(appVersion) ? "1.0.0" : appVersion.Trim(),
                LastSeenAt = now
            });
        }
        else
        {
            device.UserId = userId;
            if (!string.IsNullOrWhiteSpace(deviceName)) device.DeviceName = deviceName.Trim();
            if (!string.IsNullOrWhiteSpace(platform)) device.Platform = platform.Trim();
            if (!string.IsNullOrWhiteSpace(appVersion)) device.AppVersion = appVersion.Trim();
            device.LastSeenAt = now;
        }

        await _db.SaveChangesAsync(ct);
    }

    public async Task<ShowDeviceReadinessDto> UpsertReadinessAsync(
        Guid showId,
        Guid userId,
        string userName,
        GroupRole role,
        SetDeviceReadinessRequest request,
        CancellationToken ct = default)
    {
        await EnsureDeviceRegisteredAsync(
            userId,
            request.DeviceId,
            request.DeviceName ?? "Browser",
            request.Platform ?? "web",
            request.AppVersion ?? "1.0.0",
            ct);

        var row = await _db.ShowDeviceReadiness
            .FirstOrDefaultAsync(x => x.ShowId == showId && x.DeviceId == request.DeviceId, ct);
        var show = await _db.Shows.AsNoTracking().FirstOrDefaultAsync(x => x.Id == showId, ct);
        var isReady = show is not null
            && show.ContentVersion > 0
            && request.ContentVersion == show.ContentVersion
            && string.Equals(request.ShowPassStatus, "valid", StringComparison.OrdinalIgnoreCase)
            && request.ChecklistDone;
        var now = DateTimeOffset.UtcNow;

        if (row is null)
        {
            row = new ShowDeviceReadiness
            {
                ShowId = showId,
                DeviceId = request.DeviceId,
                ContentVersion = request.ContentVersion,
                ShowPassStatus = request.ShowPassStatus,
                ChecklistDone = request.ChecklistDone,
                KeepAwakeStatus = request.KeepAwakeStatus,
                ReadyAt = isReady ? now : null
            };
            _db.ShowDeviceReadiness.Add(row);
        }
        else
        {
            row.ContentVersion = request.ContentVersion;
            row.ShowPassStatus = request.ShowPassStatus;
            row.ChecklistDone = request.ChecklistDone;
            row.KeepAwakeStatus = request.KeepAwakeStatus;
            row.ReadyAt = isReady ? (row.ReadyAt ?? now) : null;
        }

        await _db.SaveChangesAsync(ct);

        var device = await _db.Devices.AsNoTracking().FirstAsync(x => x.Id == request.DeviceId, ct);
        return new ShowDeviceReadinessDto(
            showId,
            device.Id,
            userId,
            userName,
            role.ToProtocolString(),
            device.DeviceName,
            device.Platform,
            device.AppVersion,
            row.ContentVersion,
            row.ShowPassStatus,
            row.ChecklistDone,
            row.KeepAwakeStatus,
            row.ReadyAt);
    }

    public async Task<List<ShowDeviceReadinessDto>> GetReadinessBoardAsync(Guid showId, CancellationToken ct = default)
    {
        var show = await _db.Shows.AsNoTracking().FirstOrDefaultAsync(x => x.Id == showId, ct);
        if (show is null) return [];

        var rows = await _db.ShowDeviceReadiness.AsNoTracking()
            .Where(x => x.ShowId == showId)
            .ToListAsync(ct);

        var deviceIds = rows.Select(x => x.DeviceId).Distinct().ToList();
        var devices = await _db.Devices.AsNoTracking()
            .Where(x => deviceIds.Contains(x.Id))
            .ToDictionaryAsync(x => x.Id, ct);

        var userIds = devices.Values.Select(d => d.UserId).Distinct().ToList();
        var users = await _db.Users.AsNoTracking()
            .Where(u => userIds.Contains(u.Id))
            .ToDictionaryAsync(u => u.Id, ct);

        var memberships = await _db.Memberships.AsNoTracking()
            .Where(m => m.GroupId == show.GroupId && userIds.Contains(m.UserId))
            .ToDictionaryAsync(m => m.UserId, ct);

        var result = new List<ShowDeviceReadinessDto>();
        foreach (var r in rows)
        {
            if (!devices.TryGetValue(r.DeviceId, out var device)) continue;
            if (!users.TryGetValue(device.UserId, out var user)) continue;
            if (!memberships.TryGetValue(user.Id, out var membership) || membership.Status != MembershipStatus.Active)
            {
                continue;
            }

            result.Add(new ShowDeviceReadinessDto(
                r.ShowId,
                r.DeviceId,
                user.Id,
                user.Name,
                membership.Role.ToProtocolString(),
                device.DeviceName,
                device.Platform,
                device.AppVersion,
                r.ContentVersion,
                r.ShowPassStatus,
                r.ChecklistDone,
                r.KeepAwakeStatus,
                r.ReadyAt));
        }

        return result;
    }
}
