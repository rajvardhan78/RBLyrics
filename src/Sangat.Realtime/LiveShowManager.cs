using System.Collections.Concurrent;
using Microsoft.AspNetCore.SignalR;
using Sangat.Domain;

namespace Sangat.Realtime;

public sealed class ConnectionPresence
{
    public string ConnectionId { get; init; } = string.Empty;
    public Guid ShowId { get; init; }
    public Guid GroupId { get; init; }
    public Guid UserId { get; init; }
    public string UserName { get; set; } = string.Empty;
    public GroupRole Role { get; set; }
    public Guid DeviceId { get; init; }
    public string DeviceName { get; set; } = "Browser";
    public string Platform { get; set; } = "web";
    public string AppVersion { get; set; } = "1.0.0";
    public bool IsOnline { get; set; } = true;
    public DateTimeOffset LastHeartbeatAt { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class ShowRuntimeState
{
    public SemaphoreSlim Gate { get; } = new(1, 1);
    public Guid ShowId { get; init; }
    public Guid GroupId { get; set; }
    public LiveSessionStatus Status { get; set; } = LiveSessionStatus.Idle;
    public SessionMode SessionMode { get; set; } = SessionMode.Cloud;
    public int ContentVersion { get; set; }
    public ShowSnapshotPayload? Snapshot { get; set; }
    public DateTimeOffset? StartedAt { get; set; }
    public DateTimeOffset? EndedAt { get; set; }
    public Guid? CurrentSongId { get; set; }
    public string? CurrentBlockId { get; set; }
    public double BlockProgress { get; set; }
    public double ScrollProgress { get; set; }
    public Guid? LastPositionSenderDeviceId { get; set; }
    public DateTimeOffset LastDbPersistAt { get; set; } = DateTimeOffset.MinValue;
    public long Seq { get; set; }
    public Guid? ControllerUserId { get; set; }
    public string? ControllerUserName { get; set; }
    public Guid? ControllerDeviceId { get; set; }
    public long ControllerEpoch { get; set; }
    public ActiveCueDto? ActiveCue { get; set; }

    private readonly HashSet<string> _seenRequestIds = new(StringComparer.Ordinal);
    private readonly Queue<string> _requestIdOrder = new();
    private readonly HashSet<string> _triggeredAutoCueKeys = new(StringComparer.Ordinal);

    public ConcurrentDictionary<string, ConnectionPresence> Connections { get; } = new();

    public void ClearTriggeredAutoCues() => _triggeredAutoCueKeys.Clear();

    public (ActiveCueDto Cue, CueLog Log)? TryTriggerAutoCue(Guid fallbackSenderId, DateTimeOffset now)
    {
        if (Snapshot is null || !CurrentSongId.HasValue || string.IsNullOrWhiteSpace(CurrentBlockId))
        {
            _triggeredAutoCueKeys.Clear();
            return null;
        }

        var song = Snapshot.Songs.FirstOrDefault(s => s.Id == CurrentSongId.Value);
        if (song is null)
        {
            _triggeredAutoCueKeys.Clear();
            return null;
        }

        var blocks = song.Blocks
            .Where(b => !string.Equals(b.Type, "spacer", StringComparison.OrdinalIgnoreCase))
            .ToList();
        var currentIndex = blocks.FindIndex(b => string.Equals(b.Id, CurrentBlockId, StringComparison.Ordinal));
        if (currentIndex < 0)
        {
            return null;
        }

        var blockIndexByKey = new Dictionary<string, (int Index, int Lead)>(StringComparer.Ordinal);
        for (var j = 0; j < blocks.Count; j++)
        {
            var b = blocks[j];
            if (b.Cue is { Enabled: true })
            {
                blockIndexByKey[$"{song.Id:N}:{b.Id}"] = (j, Math.Clamp(b.Cue.LeadBlocks, 0, 5));
            }
        }

        _triggeredAutoCueKeys.RemoveWhere(key =>
        {
            if (!blockIndexByKey.TryGetValue(key, out var info)) return true;
            return currentIndex < info.Index - info.Lead || currentIndex > info.Index;
        });

        for (var j = currentIndex; j < blocks.Count && j - currentIndex <= 5; j++)
        {
            var target = blocks[j];
            if (target.Cue is not { Enabled: true }) continue;

            var lead = Math.Clamp(target.Cue.LeadBlocks, 0, 5);
            if (j - currentIndex > lead) continue;

            var key = $"{song.Id:N}:{target.Id}";
            if (!_triggeredAutoCueKeys.Add(key)) continue;

            var cueText = UnicodeTextNormalizer.NormalizeNfcPreservingJoiners(target.Cue.Text).Trim();
            if (string.IsNullOrEmpty(cueText))
            {
                cueText = UnicodeTextNormalizer.NormalizeNfcPreservingJoiners(target.Text)
                    .Split(['\r', '\n'], StringSplitOptions.RemoveEmptyEntries)
                    .FirstOrDefault()?.Trim() ?? string.Empty;
            }
            if (cueText.Length > 48) cueText = cueText[..48];
            if (string.IsNullOrEmpty(cueText)) cueText = "Cue";

            var ttlSeconds = target.Cue.TtlSeconds is >= 1 and <= 30 ? target.Cue.TtlSeconds : 6;
            var cueId = Guid.NewGuid();
            var expiresAt = now.AddSeconds(ttlSeconds);
            var senderId = ControllerUserId ?? fallbackSenderId;

            var cueDto = new ActiveCueDto(
                cueId,
                ShowId,
                cueText,
                null,
                senderId,
                "Auto Cue",
                [],
                now,
                expiresAt);

            var cueLog = new CueLog
            {
                Id = cueId,
                ShowId = ShowId,
                SenderId = senderId,
                Text = cueText,
                TargetsJson = "[]",
                SentAt = now,
                ExpiresAt = expiresAt
            };

            ActiveCue = cueDto;
            return (cueDto, cueLog);
        }

        return null;
    }

    public bool TryMarkRequestProcessed(string? requestId)
    {
        if (string.IsNullOrWhiteSpace(requestId)) return true;
        if (_seenRequestIds.Contains(requestId)) return false;

        _seenRequestIds.Add(requestId);
        _requestIdOrder.Enqueue(requestId);
        while (_requestIdOrder.Count > 2000 && _requestIdOrder.TryDequeue(out var oldest))
        {
            _seenRequestIds.Remove(oldest);
        }
        return true;
    }

    public bool HasBlock(Guid songId, string blockId)
    {
        if (Snapshot is null || string.IsNullOrWhiteSpace(blockId)) return false;
        var song = Snapshot.Songs.FirstOrDefault(s => s.Id == songId);
        if (song is null) return false;
        return song.Blocks.Any(b => string.Equals(b.Id, blockId, StringComparison.Ordinal));
    }

    public (Guid? SongId, string? BlockId) GetOpeningPosition()
    {
        if (Snapshot is null || Snapshot.Songs.Count == 0) return (null, null);
        var firstSong = Snapshot.Songs.OrderBy(s => s.Order).First();
        var firstBlock = firstSong.Blocks.FirstOrDefault(b => b.Type != "spacer")
            ?? firstSong.Blocks.FirstOrDefault();
        return (firstSong.Id, firstBlock?.Id);
    }

    public List<DevicePresenceDto> BuildPresenceList()
    {
        // Group by DeviceId, taking the most recent connection state per device
        return Connections.Values
            .GroupBy(c => c.DeviceId)
            .Select(g => g.OrderByDescending(x => x.IsOnline).ThenByDescending(x => x.LastHeartbeatAt).First())
            .Select(c => new DevicePresenceDto(
                c.UserId,
                c.UserName,
                c.Role.ToProtocolString(),
                c.DeviceId,
                c.DeviceName,
                c.Platform,
                c.IsOnline,
                c.LastHeartbeatAt))
            .OrderBy(p => p.UserName, StringComparer.OrdinalIgnoreCase)
            .ThenBy(p => p.DeviceName, StringComparer.OrdinalIgnoreCase)
            .ToList();
    }

    public LiveSession ToLiveSessionEntity(string hostInstanceId = "cloud") => new()
    {
        ShowId = ShowId,
        Mode = SessionMode,
        HostInstanceId = hostInstanceId,
        Status = Status,
        StartedAt = StartedAt,
        EndedAt = EndedAt,
        CurrentSongId = CurrentSongId,
        CurrentBlockId = CurrentBlockId,
        Seq = Seq,
        ControllerUserId = ControllerUserId,
        ControllerDeviceId = ControllerDeviceId,
        ControllerEpoch = ControllerEpoch,
        ContentVersion = ContentVersion
    };
}

public sealed class LiveShowManager
{
    public static readonly TimeSpan HeartbeatTimeout = TimeSpan.FromSeconds(8);

    private readonly ConcurrentDictionary<Guid, ShowRuntimeState> _shows = new();
    private readonly ConcurrentDictionary<string, Guid> _connectionToShow = new();

    public async Task<ShowRuntimeState?> GetOrLoadShowAsync(
        Guid showId,
        IShowSessionStore store,
        CancellationToken ct = default)
    {
        if (_shows.TryGetValue(showId, out var existing))
        {
            if (existing.Snapshot is null || existing.ContentVersion == 0)
            {
                var refreshed = await store.LoadShowDataAsync(showId, ct);
                if (refreshed is not null)
                {
                    await existing.Gate.WaitAsync(ct);
                    try
                    {
                        if (existing.Status != LiveSessionStatus.Live)
                        {
                            existing.ContentVersion = refreshed.ContentVersion;
                            existing.Snapshot = refreshed.Snapshot;
                            existing.SessionMode = refreshed.SessionMode;
                        }
                    }
                    finally
                    {
                        existing.Gate.Release();
                    }
                }
            }
            return existing;
        }

        var loaded = await store.LoadShowDataAsync(showId, ct);
        if (loaded is null) return null;

        var created = new ShowRuntimeState
        {
            ShowId = loaded.ShowId,
            GroupId = loaded.GroupId,
            SessionMode = loaded.SessionMode,
            ContentVersion = loaded.ContentVersion,
            Snapshot = loaded.Snapshot,
            Status = loaded.LiveSession?.Status ?? (loaded.ShowStatus switch
            {
                ShowStatus.Live => LiveSessionStatus.Live,
                ShowStatus.Ended => LiveSessionStatus.Ended,
                _ => LiveSessionStatus.Idle
            }),
            StartedAt = loaded.LiveSession?.StartedAt,
            EndedAt = loaded.LiveSession?.EndedAt,
            CurrentSongId = loaded.LiveSession?.CurrentSongId,
            CurrentBlockId = loaded.LiveSession?.CurrentBlockId,
            Seq = loaded.LiveSession?.Seq ?? 0,
            ControllerUserId = loaded.LiveSession?.ControllerUserId,
            ControllerUserName = loaded.ControllerUserName,
            ControllerDeviceId = loaded.LiveSession?.ControllerDeviceId,
            ControllerEpoch = loaded.LiveSession?.ControllerEpoch ?? 0
        };

        return _shows.GetOrAdd(showId, created);
    }

    public async Task RefreshPublishedShowAsync(Guid showId, IShowSessionStore store, CancellationToken ct = default)
    {
        if (!_shows.TryGetValue(showId, out var state)) return;
        var loaded = await store.LoadShowDataAsync(showId, ct);
        if (loaded is null) return;

        await state.Gate.WaitAsync(ct);
        try
        {
            if (state.Status != LiveSessionStatus.Live)
            {
                state.ContentVersion = loaded.ContentVersion;
                state.Snapshot = loaded.Snapshot;
                state.SessionMode = loaded.SessionMode;
            }
        }
        finally
        {
            state.Gate.Release();
        }
    }

    public void RegisterConnection(ShowRuntimeState state, ConnectionPresence presence)
    {
        // Remove older connection IDs for the same device so presence doesn't duplicate
        foreach (var kvp in state.Connections.Where(x => x.Value.DeviceId == presence.DeviceId && x.Key != presence.ConnectionId).ToList())
        {
            state.Connections.TryRemove(kvp.Key, out _);
            _connectionToShow.TryRemove(kvp.Key, out _);
        }

        state.Connections[presence.ConnectionId] = presence;
        _connectionToShow[presence.ConnectionId] = state.ShowId;
    }

    public ConnectionPresence? GetConnection(string connectionId)
    {
        if (!_connectionToShow.TryGetValue(connectionId, out var showId)) return null;
        if (!_shows.TryGetValue(showId, out var state)) return null;
        state.Connections.TryGetValue(connectionId, out var presence);
        return presence;
    }

    public bool TryGetShowState(Guid showId, out ShowRuntimeState? state) =>
        _shows.TryGetValue(showId, out state);

    public (ShowRuntimeState? State, ConnectionPresence? Presence) MarkDisconnected(string connectionId)
    {
        if (!_connectionToShow.TryRemove(connectionId, out var showId)) return (null, null);
        if (!_shows.TryGetValue(showId, out var state)) return (null, null);
        if (state.Connections.TryGetValue(connectionId, out var presence))
        {
            presence.IsOnline = false;
            return (state, presence);
        }
        return (state, null);
    }

    public async Task<List<(ShowRuntimeState State, bool Changed)>> SweepExpiredHeartbeatsAsync(DateTimeOffset now)
    {
        var changedShows = new List<(ShowRuntimeState State, bool Changed)>();
        foreach (var state in _shows.Values)
        {
            var changed = false;
            foreach (var conn in state.Connections.Values)
            {
                if (conn.IsOnline && now - conn.LastHeartbeatAt > HeartbeatTimeout)
                {
                    conn.IsOnline = false;
                    changed = true;
                }
            }
            if (changed)
            {
                changedShows.Add((state, true));
            }
        }
        await Task.CompletedTask;
        return changedShows;
    }

    public async Task RevokeMemberAccessAsync(
        Guid groupId,
        Guid userId,
        IHubContext<ShowHub> hubContext,
        CancellationToken ct = default)
    {
        foreach (var state in _shows.Values.Where(s => s.GroupId == groupId))
        {
            var targets = state.Connections.Values
                .Where(c => c.UserId == userId)
                .ToList();

            if (targets.Count == 0) continue;

            foreach (var conn in targets)
            {
                try
                {
                    await hubContext.Clients.Client(conn.ConnectionId).SendAsync(
                        "AccessRevoked",
                        new AccessRevokedEvent(groupId, state.ShowId, "Membership removed by admin"),
                        ct);
                    await hubContext.Groups.RemoveFromGroupAsync(conn.ConnectionId, ShowHub.ShowGroupName(state.ShowId), ct);
                }
                catch
                {
                    // Ignore transport close errors while revoking
                }
                state.Connections.TryRemove(conn.ConnectionId, out _);
                _connectionToShow.TryRemove(conn.ConnectionId, out _);
            }

            await hubContext.Clients.Group(ShowHub.ShowGroupName(state.ShowId)).SendAsync(
                "PresenceChanged",
                new PresenceChangedEvent(state.ShowId, state.BuildPresenceList()),
                ct);
        }
    }

    public async Task BroadcastReadinessAsync(
        Guid showId,
        ShowDeviceReadinessDto readiness,
        IHubContext<ShowHub> hubContext,
        CancellationToken ct = default)
    {
        await hubContext.Clients.Group(ShowHub.ShowGroupName(showId)).SendAsync(
            "DeviceReadinessChanged",
            new DeviceReadinessChangedEvent(showId, readiness),
            ct);
    }

    public static StateSnapshotEvent BuildStateSnapshot(
        ShowRuntimeState state,
        List<ShowDeviceReadinessDto> readiness,
        Guid? forDeviceId = null)
    {
        var cue = state.ActiveCue;
        if (cue is not null && cue.ExpiresAt <= DateTimeOffset.UtcNow)
        {
            state.ActiveCue = null;
            cue = null;
        }
        else if (cue is not null && cue.TargetDeviceIds is { Count: > 0 })
        {
            if (!forDeviceId.HasValue || !cue.TargetDeviceIds.Contains(forDeviceId.Value))
            {
                cue = null;
            }
        }

        return new StateSnapshotEvent(
            state.ShowId,
            state.Status.ToProtocolString(),
            state.SessionMode.ToProtocolString(),
            state.ContentVersion,
            state.CurrentSongId,
            state.CurrentBlockId,
            state.Seq,
            state.ControllerUserId,
            state.ControllerUserName,
            state.ControllerDeviceId,
            state.ControllerEpoch,
            cue,
            state.BuildPresenceList(),
            readiness,
            state.BlockProgress,
            state.ScrollProgress,
            state.LastPositionSenderDeviceId);
    }
}
