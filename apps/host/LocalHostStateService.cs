using System.Collections.Concurrent;
using System.Text.Json;
using System.Text.Json.Serialization;
using Sangat.Domain;
using Sangat.Infrastructure;
using Sangat.Realtime;

namespace Sangat.Host;

public sealed class PersistedHostState
{
    public Guid ShowId { get; set; }
    public int ContentVersion { get; set; }
    public LiveSessionStatus Status { get; set; } = LiveSessionStatus.Idle;
    public DateTimeOffset? StartedAt { get; set; }
    public DateTimeOffset? EndedAt { get; set; }
    public Guid? CurrentSongId { get; set; }
    public string? CurrentBlockId { get; set; }
    public double BlockProgress { get; set; }
    public double ScrollProgress { get; set; }
    public long Seq { get; set; }
    public Guid? ControllerUserId { get; set; }
    public string? ControllerUserName { get; set; }
    public Guid? ControllerDeviceId { get; set; }
    public long ControllerEpoch { get; set; }
    public ActiveCueDto? ActiveCue { get; set; }
    public List<ShowDeviceReadinessDto> Readiness { get; set; } = [];
    public List<CueLogRecord> CueLogs { get; set; } = [];
    public DateTimeOffset SavedAt { get; set; } = DateTimeOffset.UtcNow;
}

public sealed record CueLogRecord(
    Guid Id,
    Guid ShowId,
    Guid SenderId,
    string SenderName,
    string Text,
    List<Guid> Targets,
    DateTimeOffset SentAt,
    DateTimeOffset ExpiresAt);

public sealed class LocalHostStateService : IShowSessionStore
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true,
        WriteIndented = true,
        Converters = { new JsonStringEnumConverter() }
    };

    private readonly object _sync = new();
    private readonly string _hostInstanceId = $"host-{Environment.MachineName}";
    private readonly string? _explicitStateFile;

    private SangatBundleDto? _bundle;
    private string? _bundleSource;
    private Dictionary<Guid, BundleAllowlistEntry> _allowlist = new();
    private readonly ConcurrentDictionary<Guid, byte> _verifiedSessionUsers = new();
    private readonly ConcurrentDictionary<Guid, Device> _devices = new();
    private readonly Dictionary<Guid, ShowDeviceReadinessDto> _readiness = new();
    private readonly List<CueLogRecord> _cueLogs = [];
    private LiveSession? _liveSession;
    private double _blockProgress;
    private double _scrollProgress;
    private string? _controllerUserName;
    private ActiveCueDto? _activeCue;
    private bool _dirty;

    public double RestoredBlockProgress
    {
        get { lock (_sync) return _blockProgress; }
    }

    public double RestoredScrollProgress
    {
        get { lock (_sync) return _scrollProgress; }
    }

    public LocalHostStateService(LocalHostOptions options)
    {
        _explicitStateFile = options.StateFile;
    }

    public string HostInstanceId => _hostInstanceId;

    public SangatBundleDto? CurrentBundle
    {
        get { lock (_sync) return _bundle; }
    }

    public string? BundleSource
    {
        get { lock (_sync) return _bundleSource; }
    }

    public string GetStateFilePath(Guid showId)
    {
        if (!string.IsNullOrWhiteSpace(_explicitStateFile))
        {
            return Path.GetFullPath(_explicitStateFile);
        }

        var baseDir = !string.IsNullOrWhiteSpace(_bundleSource) && File.Exists(_bundleSource)
            ? Path.GetDirectoryName(Path.GetFullPath(_bundleSource))!
            : Directory.GetCurrentDirectory();

        return Path.Combine(baseDir, $".sangat-host-state-{showId:N}.json");
    }

    public async Task<SangatBundleDto> LoadBundleFromFileAsync(string path, CancellationToken ct = default)
    {
        var fullPath = Path.GetFullPath(path);
        if (!File.Exists(fullPath))
        {
            throw new FileNotFoundException($"Show bundle not found: {fullPath}", fullPath);
        }

        var json = await File.ReadAllTextAsync(fullPath, ct);
        var bundle = JsonSerializer.Deserialize<SangatBundleDto>(json, JsonOptions)
            ?? throw new InvalidOperationException("Failed to deserialize .sangat bundle.");

        LoadBundle(bundle, fullPath);
        return bundle;
    }

    public void LoadBundle(SangatBundleDto bundle, string? source = null)
    {
        if (bundle.ShowId == Guid.Empty)
            throw new InvalidOperationException("Bundle is missing a valid showId.");
        if (bundle.Snapshot is null || bundle.Snapshot.Songs is null)
            throw new InvalidOperationException("Bundle is missing snapshot content.");
        if (bundle.VerificationKey is null || string.IsNullOrWhiteSpace(bundle.VerificationKey.PublicKeyPem))
            throw new InvalidOperationException("Bundle is missing verificationKey.publicKeyPem.");

        PersistedHostState? restored = TryReadPersistedState(bundle.ShowId, source);

        lock (_sync)
        {
            var sameShow = _bundle?.ShowId == bundle.ShowId;
            _bundle = bundle;
            _bundleSource = source ?? _bundleSource;
            _allowlist = bundle.Allowlist.ToDictionary(x => x.UserId);

            if (!sameShow)
            {
                _verifiedSessionUsers.Clear();
                _readiness.Clear();
                _cueLogs.Clear();
                _liveSession = null;
                _blockProgress = 0;
                _scrollProgress = 0;
                _controllerUserName = null;
                _activeCue = null;
            }

            if (restored is not null && restored.ShowId == bundle.ShowId)
            {
                var songId = restored.CurrentSongId;
                var blockId = restored.CurrentBlockId;
                if (songId.HasValue && !string.IsNullOrWhiteSpace(blockId) && !HasBlock(bundle.Snapshot, songId.Value, blockId))
                {
                    songId = null;
                    blockId = null;
                }

                _liveSession = new LiveSession
                {
                    ShowId = bundle.ShowId,
                    Mode = SessionMode.Lan,
                    HostInstanceId = _hostInstanceId,
                    Status = restored.Status,
                    StartedAt = restored.StartedAt,
                    EndedAt = restored.EndedAt,
                    CurrentSongId = songId,
                    CurrentBlockId = blockId,
                    Seq = restored.Seq,
                    ControllerUserId = restored.ControllerUserId,
                    ControllerDeviceId = restored.ControllerDeviceId,
                    ControllerEpoch = restored.ControllerEpoch,
                    ContentVersion = bundle.Snapshot.ContentVersion
                };
                _blockProgress = songId.HasValue ? restored.BlockProgress : 0;
                _scrollProgress = songId.HasValue ? restored.ScrollProgress : 0;
                _controllerUserName = restored.ControllerUserName;
                _activeCue = restored.ActiveCue is not null && restored.ActiveCue.ExpiresAt > DateTimeOffset.UtcNow
                    ? restored.ActiveCue
                    : null;

                _readiness.Clear();
                foreach (var r in restored.Readiness)
                {
                    _readiness[r.DeviceId] = r;
                }

                _cueLogs.Clear();
                _cueLogs.AddRange(restored.CueLogs);
            }
            else if (_liveSession is null)
            {
                _liveSession = new LiveSession
                {
                    ShowId = bundle.ShowId,
                    Mode = SessionMode.Lan,
                    HostInstanceId = _hostInstanceId,
                    Status = LiveSessionStatus.Idle,
                    ContentVersion = bundle.Snapshot.ContentVersion
                };
            }

            _dirty = true;
        }
    }

    private PersistedHostState? TryReadPersistedState(Guid showId, string? sourcePath)
    {
        try
        {
            string statePath;
            if (!string.IsNullOrWhiteSpace(_explicitStateFile))
            {
                statePath = Path.GetFullPath(_explicitStateFile);
            }
            else
            {
                var baseDir = !string.IsNullOrWhiteSpace(sourcePath) && File.Exists(sourcePath)
                    ? Path.GetDirectoryName(Path.GetFullPath(sourcePath))!
                    : Directory.GetCurrentDirectory();
                statePath = Path.Combine(baseDir, $".sangat-host-state-{showId:N}.json");
            }

            if (!File.Exists(statePath)) return null;
            var json = File.ReadAllText(statePath);
            return JsonSerializer.Deserialize<PersistedHostState>(json, JsonOptions);
        }
        catch
        {
            return null;
        }
    }

    public (ParticipantAuthInfo? Auth, VerifiedShowPass? Pass, string? ErrorReason) VerifyShowPassForHttp(
        Guid showId,
        string? showPassToken)
    {
        SangatBundleDto? bundle;
        Dictionary<Guid, BundleAllowlistEntry> allowlist;
        lock (_sync)
        {
            bundle = _bundle;
            allowlist = _allowlist;
        }

        if (bundle is null || bundle.ShowId != showId)
        {
            return (null, null, "not_found");
        }

        if (string.IsNullOrWhiteSpace(showPassToken))
        {
            return (null, null, "missing");
        }

        var verified = ShowPassService.VerifyShowPass(showPassToken, bundle.VerificationKey.PublicKeyPem, showId);
        if (verified is null)
        {
            return (null, null, "invalid");
        }

        if (!allowlist.TryGetValue(verified.UserId, out var entry))
        {
            return (
                new ParticipantAuthInfo(verified.UserId, verified.UserName, verified.Role, MembershipStatus.Removed, bundle.GroupId),
                verified,
                "removed");
        }

        if (!ProtocolStrings.TryParseRole(entry.Role, out var role))
        {
            role = GroupRole.Singer;
        }

        return (
            new ParticipantAuthInfo(entry.UserId, entry.Name, role, MembershipStatus.Active, bundle.GroupId),
            verified,
            null);
    }

    public Task<ParticipantAuthInfo?> AuthorizeParticipantAsync(
        Guid showId,
        Guid? jwtUserId,
        string? showPass,
        CancellationToken ct = default)
    {
        SangatBundleDto? bundle;
        Dictionary<Guid, BundleAllowlistEntry> allowlist;
        lock (_sync)
        {
            bundle = _bundle;
            allowlist = _allowlist;
        }

        if (bundle is null || bundle.ShowId != showId)
        {
            return Task.FromResult<ParticipantAuthInfo?>(null);
        }

        if (!string.IsNullOrWhiteSpace(showPass))
        {
            var verified = ShowPassService.VerifyShowPass(showPass, bundle.VerificationKey.PublicKeyPem, showId);
            if (verified is null)
            {
                return Task.FromResult<ParticipantAuthInfo?>(null);
            }

            if (!allowlist.TryGetValue(verified.UserId, out var entry))
            {
                return Task.FromResult<ParticipantAuthInfo?>(
                    new ParticipantAuthInfo(
                        verified.UserId,
                        verified.UserName,
                        verified.Role,
                        MembershipStatus.Removed,
                        bundle.GroupId));
            }

            if (!ProtocolStrings.TryParseRole(entry.Role, out var role))
            {
                role = GroupRole.Singer;
            }

            _verifiedSessionUsers.TryAdd(entry.UserId, 1);
            return Task.FromResult<ParticipantAuthInfo?>(
                new ParticipantAuthInfo(entry.UserId, entry.Name, role, MembershipStatus.Active, bundle.GroupId));
        }

        if (jwtUserId.HasValue && _verifiedSessionUsers.ContainsKey(jwtUserId.Value))
        {
            if (!allowlist.TryGetValue(jwtUserId.Value, out var entry))
            {
                return Task.FromResult<ParticipantAuthInfo?>(
                    new ParticipantAuthInfo(
                        jwtUserId.Value,
                        "Removed Member",
                        GroupRole.Singer,
                        MembershipStatus.Removed,
                        bundle.GroupId));
            }

            if (!ProtocolStrings.TryParseRole(entry.Role, out var role))
            {
                role = GroupRole.Singer;
            }

            return Task.FromResult<ParticipantAuthInfo?>(
                new ParticipantAuthInfo(entry.UserId, entry.Name, role, MembershipStatus.Active, bundle.GroupId));
        }

        return Task.FromResult<ParticipantAuthInfo?>(null);
    }

    public Task<ParticipantAuthInfo?> GetActiveGroupMemberAsync(
        Guid groupId,
        Guid userId,
        CancellationToken ct = default)
    {
        lock (_sync)
        {
            if (_bundle is null || _bundle.GroupId != groupId)
            {
                return Task.FromResult<ParticipantAuthInfo?>(null);
            }

            if (!_allowlist.TryGetValue(userId, out var entry))
            {
                return Task.FromResult<ParticipantAuthInfo?>(null);
            }

            if (!ProtocolStrings.TryParseRole(entry.Role, out var role))
            {
                role = GroupRole.Singer;
            }

            return Task.FromResult<ParticipantAuthInfo?>(
                new ParticipantAuthInfo(entry.UserId, entry.Name, role, MembershipStatus.Active, groupId));
        }
    }

    public Task<LoadedShowData?> LoadShowDataAsync(Guid showId, CancellationToken ct = default)
    {
        lock (_sync)
        {
            if (_bundle is null || _bundle.ShowId != showId)
            {
                return Task.FromResult<LoadedShowData?>(null);
            }

            var liveCopy = _liveSession is null
                ? null
                : new LiveSession
                {
                    ShowId = _liveSession.ShowId,
                    Mode = SessionMode.Lan,
                    HostInstanceId = _hostInstanceId,
                    Status = _liveSession.Status,
                    StartedAt = _liveSession.StartedAt,
                    EndedAt = _liveSession.EndedAt,
                    CurrentSongId = _liveSession.CurrentSongId,
                    CurrentBlockId = _liveSession.CurrentBlockId,
                    Seq = _liveSession.Seq,
                    ControllerUserId = _liveSession.ControllerUserId,
                    ControllerDeviceId = _liveSession.ControllerDeviceId,
                    ControllerEpoch = _liveSession.ControllerEpoch,
                    ContentVersion = _bundle.Snapshot.ContentVersion
                };

            var showStatus = (_liveSession?.Status ?? LiveSessionStatus.Idle) switch
            {
                LiveSessionStatus.Live => ShowStatus.Live,
                LiveSessionStatus.Ended => ShowStatus.Ended,
                _ => ShowStatus.Ready
            };

            return Task.FromResult<LoadedShowData?>(new LoadedShowData(
                _bundle.ShowId,
                _bundle.GroupId,
                showStatus,
                SessionMode.Lan,
                _bundle.Snapshot.ContentVersion,
                _bundle.Snapshot,
                liveCopy,
                _controllerUserName));
        }
    }

    public Task SaveLiveSessionAsync(
        LiveSession session,
        ShowStatus? updatedShowStatus = null,
        CancellationToken ct = default)
    {
        lock (_sync)
        {
            _liveSession = new LiveSession
            {
                ShowId = session.ShowId,
                Mode = SessionMode.Lan,
                HostInstanceId = _hostInstanceId,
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
            };

            if (session.ControllerUserId is Guid cid && _allowlist.TryGetValue(cid, out var entry))
            {
                _controllerUserName = entry.Name;
            }
            else if (session.ControllerUserId is null)
            {
                _controllerUserName = null;
            }

            _dirty = true;
        }

        return Task.CompletedTask;
    }

    public Task RecordControllerAssignmentAsync(
        Guid showId,
        Guid userId,
        Guid deviceId,
        long epoch,
        Guid assignedByUserId,
        CancellationToken ct = default)
    {
        lock (_sync)
        {
            if (_liveSession is not null && _liveSession.ShowId == showId)
            {
                _liveSession.ControllerUserId = userId;
                _liveSession.ControllerDeviceId = deviceId;
                _liveSession.ControllerEpoch = epoch;
            }

            if (_allowlist.TryGetValue(userId, out var entry))
            {
                _controllerUserName = entry.Name;
            }

            _dirty = true;
        }

        return Task.CompletedTask;
    }

    public Task SaveCueLogAsync(CueLog cueLog, CancellationToken ct = default)
    {
        lock (_sync)
        {
            var senderName = _allowlist.TryGetValue(cueLog.SenderId, out var entry) ? entry.Name : "Member";
            var targets = JsonSerializer.Deserialize<List<Guid>>(cueLog.TargetsJson) ?? [];
            _cueLogs.Insert(0, new CueLogRecord(
                cueLog.Id,
                cueLog.ShowId,
                cueLog.SenderId,
                senderName,
                cueLog.Text,
                targets,
                cueLog.SentAt,
                cueLog.ExpiresAt));

            if (_cueLogs.Count > 200)
            {
                _cueLogs.RemoveRange(200, _cueLogs.Count - 200);
            }

            _dirty = true;
        }

        return Task.CompletedTask;
    }

    public Task EnsureDeviceRegisteredAsync(
        Guid userId,
        Guid deviceId,
        string deviceName,
        string platform,
        string appVersion,
        CancellationToken ct = default)
    {
        _devices[deviceId] = new Device
        {
            Id = deviceId,
            UserId = userId,
            DeviceName = string.IsNullOrWhiteSpace(deviceName) ? "Browser" : deviceName.Trim(),
            Platform = string.IsNullOrWhiteSpace(platform) ? "web" : platform.Trim(),
            AppVersion = string.IsNullOrWhiteSpace(appVersion) ? "1.0.0" : appVersion.Trim(),
            LastSeenAt = DateTimeOffset.UtcNow
        };
        return Task.CompletedTask;
    }

    public Task<ShowDeviceReadinessDto> UpsertReadinessAsync(
        Guid showId,
        Guid userId,
        string userName,
        GroupRole role,
        SetDeviceReadinessRequest request,
        CancellationToken ct = default)
    {
        lock (_sync)
        {
            var expectedVersion = _bundle?.Snapshot.ContentVersion ?? 0;
            var isReady = _bundle is not null &&
                          request.ContentVersion == expectedVersion &&
                          string.Equals(request.ShowPassStatus, "valid", StringComparison.OrdinalIgnoreCase) &&
                          request.ChecklistDone;

            var dto = new ShowDeviceReadinessDto(
                showId,
                request.DeviceId,
                userId,
                userName,
                role.ToProtocolString(),
                string.IsNullOrWhiteSpace(request.DeviceName) ? "Browser" : request.DeviceName.Trim(),
                string.IsNullOrWhiteSpace(request.Platform) ? "web" : request.Platform.Trim(),
                string.IsNullOrWhiteSpace(request.AppVersion) ? "1.0.0" : request.AppVersion.Trim(),
                request.ContentVersion,
                request.ShowPassStatus,
                request.ChecklistDone,
                request.KeepAwakeStatus,
                isReady ? DateTimeOffset.UtcNow : null);

            _readiness[request.DeviceId] = dto;
            _dirty = true;
            return Task.FromResult(dto);
        }
    }

    public Task<List<ShowDeviceReadinessDto>> GetReadinessBoardAsync(Guid showId, CancellationToken ct = default)
    {
        lock (_sync)
        {
            return Task.FromResult(
                _readiness.Values
                    .Where(r => r.ShowId == showId)
                    .OrderBy(r => r.UserName, StringComparer.OrdinalIgnoreCase)
                    .ThenBy(r => r.DeviceName, StringComparer.OrdinalIgnoreCase)
                    .ToList());
        }
    }

    public List<CueLogRecord> GetCueLogs(Guid showId)
    {
        lock (_sync)
        {
            return _cueLogs.Where(c => c.ShowId == showId).Take(100).ToList();
        }
    }

    public object GetLocalSessionSummary(LiveShowManager liveManager, string lanIp, string hostUrl)
    {
        lock (_sync)
        {
            if (_bundle is null)
            {
                return new
                {
                    showId = (Guid?)null,
                    title = (string?)null,
                    contentVersion = 0,
                    status = "idle",
                    sessionMode = "lan",
                    bundleLoaded = false,
                    lanIp,
                    hostUrl,
                    deepLink = NetworkHelper.BuildDeepLink(hostUrl, null),
                    seq = 0L,
                    songId = (Guid?)null,
                    blockId = (string?)null,
                    controllerUserId = (Guid?)null,
                    controllerUserName = (string?)null,
                    controllerDeviceId = (Guid?)null,
                    controllerEpoch = 0L,
                    connectedDevices = Array.Empty<DevicePresenceDto>()
                };
            }

            liveManager.TryGetShowState(_bundle.ShowId, out var runtime);
            var status = (runtime?.Status ?? _liveSession?.Status ?? LiveSessionStatus.Idle).ToProtocolString();
            var songId = runtime?.CurrentSongId ?? _liveSession?.CurrentSongId;
            var blockId = runtime?.CurrentBlockId ?? _liveSession?.CurrentBlockId;
            var blockProgress = runtime?.BlockProgress ?? _blockProgress;
            var scrollProgress = runtime?.ScrollProgress ?? _scrollProgress;
            var seq = runtime?.Seq ?? _liveSession?.Seq ?? 0L;
            var controllerUserId = runtime?.ControllerUserId ?? _liveSession?.ControllerUserId;
            var controllerUserName = runtime?.ControllerUserName ?? _controllerUserName;
            var controllerDeviceId = runtime?.ControllerDeviceId ?? _liveSession?.ControllerDeviceId;
            var controllerEpoch = runtime?.ControllerEpoch ?? _liveSession?.ControllerEpoch ?? 0L;
            var presence = runtime?.BuildPresenceList() ?? [];

            return new
            {
                showId = _bundle.ShowId,
                groupId = _bundle.GroupId,
                title = _bundle.Title,
                contentVersion = _bundle.Snapshot.ContentVersion,
                status,
                sessionMode = "lan",
                bundleLoaded = true,
                lanIp,
                hostUrl,
                deepLink = NetworkHelper.BuildDeepLink(hostUrl, _bundle.ShowId),
                seq,
                songId,
                blockId,
                blockProgress,
                scrollProgress,
                controllerUserId,
                controllerUserName,
                controllerDeviceId,
                controllerEpoch,
                connectedDevices = presence
            };
        }
    }

    public async Task PersistSnapshotToDiskAsync(LiveShowManager liveManager, bool force = false, CancellationToken ct = default)
    {
        PersistedHostState? toWrite = null;
        string? path = null;

        lock (_sync)
        {
            if (_bundle is null) return;

            if (liveManager.TryGetShowState(_bundle.ShowId, out var runtime) && runtime is not null)
            {
                var changed =
                    _liveSession is null ||
                    _liveSession.Status != runtime.Status ||
                    _liveSession.CurrentSongId != runtime.CurrentSongId ||
                    _liveSession.CurrentBlockId != runtime.CurrentBlockId ||
                    Math.Abs(_blockProgress - runtime.BlockProgress) > 0.0001 ||
                    Math.Abs(_scrollProgress - runtime.ScrollProgress) > 0.0001 ||
                    _liveSession.Seq != runtime.Seq ||
                    _liveSession.ControllerUserId != runtime.ControllerUserId ||
                    _liveSession.ControllerDeviceId != runtime.ControllerDeviceId ||
                    _liveSession.ControllerEpoch != runtime.ControllerEpoch;

                if (changed)
                {
                    _liveSession = runtime.ToLiveSessionEntity(_hostInstanceId);
                    _blockProgress = runtime.BlockProgress;
                    _scrollProgress = runtime.ScrollProgress;
                    _controllerUserName = runtime.ControllerUserName;
                    _activeCue = runtime.ActiveCue;
                    _dirty = true;
                }
            }

            if (!_dirty && !force) return;

            toWrite = new PersistedHostState
            {
                ShowId = _bundle.ShowId,
                ContentVersion = _bundle.Snapshot.ContentVersion,
                Status = _liveSession?.Status ?? LiveSessionStatus.Idle,
                StartedAt = _liveSession?.StartedAt,
                EndedAt = _liveSession?.EndedAt,
                CurrentSongId = _liveSession?.CurrentSongId,
                CurrentBlockId = _liveSession?.CurrentBlockId,
                BlockProgress = _blockProgress,
                ScrollProgress = _scrollProgress,
                Seq = _liveSession?.Seq ?? 0,
                ControllerUserId = _liveSession?.ControllerUserId,
                ControllerUserName = _controllerUserName,
                ControllerDeviceId = _liveSession?.ControllerDeviceId,
                ControllerEpoch = _liveSession?.ControllerEpoch ?? 0,
                ActiveCue = _activeCue,
                Readiness = _readiness.Values.ToList(),
                CueLogs = _cueLogs.ToList(),
                SavedAt = DateTimeOffset.UtcNow
            };

            path = GetStateFilePath(_bundle.ShowId);
            _dirty = false;
        }

        if (toWrite is not null && path is not null)
        {
            var dir = Path.GetDirectoryName(path);
            if (!string.IsNullOrEmpty(dir)) Directory.CreateDirectory(dir);
            var tmpPath = $"{path}.tmp";
            var json = JsonSerializer.Serialize(toWrite, JsonOptions);
            await File.WriteAllTextAsync(tmpPath, json, ct);
            File.Move(tmpPath, path, overwrite: true);
        }
    }

    private static bool HasBlock(ShowSnapshotPayload snapshot, Guid songId, string blockId)
    {
        var song = snapshot.Songs.FirstOrDefault(s => s.Id == songId);
        return song is not null && song.Blocks.Any(b => string.Equals(b.Id, blockId, StringComparison.Ordinal));
    }
}
