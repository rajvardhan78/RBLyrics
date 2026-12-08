using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text.Json;
using Microsoft.AspNetCore.SignalR;
using Sangat.Domain;

namespace Sangat.Realtime;

public sealed class ShowHub : Hub
{
    private readonly LiveShowManager _manager;
    private readonly IShowSessionStore _store;

    public ShowHub(LiveShowManager manager, IShowSessionStore store)
    {
        _manager = manager;
        _store = store;
    }

    public static string ShowGroupName(Guid showId) => $"show:{showId:N}";

    private Guid? GetJwtUserId()
    {
        var raw = Context.User?.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? Context.User?.FindFirstValue(JwtRegisteredClaimNames.Sub);
        return Guid.TryParse(raw, out var id) ? id : null;
    }

    private string? GetQueryShowPass()
    {
        var httpContext = Context.GetHttpContext();
        if (httpContext is null) return null;
        if (httpContext.Request.Query.TryGetValue("show_pass", out var pass) && !string.IsNullOrWhiteSpace(pass))
        {
            return pass.ToString();
        }
        return null;
    }

    private async Task<(ShowRuntimeState State, ConnectionPresence Presence, ParticipantAuthInfo Auth)> RequireActiveParticipantAsync(
        Guid showId,
        CancellationToken ct = default)
    {
        var presence = _manager.GetConnection(Context.ConnectionId);
        if (presence is null || presence.ShowId != showId)
        {
            throw new HubException("JoinShow must be called before invoking show actions.");
        }

        var auth = await _store.AuthorizeParticipantAsync(showId, presence.UserId, null, ct);
        if (auth is null || auth.Status != MembershipStatus.Active)
        {
            await Clients.Caller.SendAsync(
                "AccessRevoked",
                new AccessRevokedEvent(presence.GroupId, showId, "Membership is no longer active."),
                ct);
            throw new HubException("Access revoked: active membership required.");
        }

        // Sync role in case Admin changed it while connected
        presence.Role = auth.Role;
        presence.UserName = auth.UserName;

        if (!_manager.TryGetShowState(showId, out var state) || state is null)
        {
            throw new HubException("Show state not loaded.");
        }

        return (state, presence, auth);
    }

    private static bool IsActiveController(ShowRuntimeState state, ConnectionPresence presence) =>
        state.ControllerUserId == presence.UserId && state.ControllerDeviceId == presence.DeviceId;

    private static double ClampProgress(double value) =>
        double.IsFinite(value) ? Math.Clamp(value, 0.0, 1.0) : 0.0;

    public async Task JoinShow(JoinShowRequest request)
    {
        var jwtUserId = GetJwtUserId();
        var showPass = request.ShowPass ?? GetQueryShowPass();

        var auth = await _store.AuthorizeParticipantAsync(request.ShowId, jwtUserId, showPass, Context.ConnectionAborted);
        if (auth is null || auth.Status != MembershipStatus.Active)
        {
            if (auth is not null && auth.Status == MembershipStatus.Removed)
            {
                await Clients.Caller.SendAsync(
                    "AccessRevoked",
                    new AccessRevokedEvent(auth.GroupId, request.ShowId, "Membership has been removed."),
                    Context.ConnectionAborted);
            }
            throw new HubException("Unauthorized: active group membership or valid show pass required.");
        }

        var state = await _manager.GetOrLoadShowAsync(request.ShowId, _store, Context.ConnectionAborted)
            ?? throw new HubException("Show not found.");

        var deviceName = string.IsNullOrWhiteSpace(request.DeviceName) ? "Browser" : request.DeviceName.Trim();
        var platform = string.IsNullOrWhiteSpace(request.Platform) ? "web" : request.Platform.Trim();
        var appVersion = string.IsNullOrWhiteSpace(request.AppVersion) ? "1.0.0" : request.AppVersion.Trim();

        await _store.EnsureDeviceRegisteredAsync(
            auth.UserId,
            request.DeviceId,
            deviceName,
            platform,
            appVersion,
            Context.ConnectionAborted);

        var presence = new ConnectionPresence
        {
            ConnectionId = Context.ConnectionId,
            ShowId = request.ShowId,
            GroupId = auth.GroupId,
            UserId = auth.UserId,
            UserName = auth.UserName,
            Role = auth.Role,
            DeviceId = request.DeviceId,
            DeviceName = deviceName,
            Platform = platform,
            AppVersion = appVersion,
            IsOnline = true,
            LastHeartbeatAt = DateTimeOffset.UtcNow
        };

        _manager.RegisterConnection(state, presence);

        var groupName = ShowGroupName(request.ShowId);
        await Groups.AddToGroupAsync(Context.ConnectionId, groupName, Context.ConnectionAborted);

        var readiness = await _store.GetReadinessBoardAsync(request.ShowId, Context.ConnectionAborted);
        var snapshotEvent = LiveShowManager.BuildStateSnapshot(state, readiness, request.DeviceId);
        await Clients.Caller.SendAsync("StateSnapshot", snapshotEvent, Context.ConnectionAborted);

        await Clients.Group(groupName).SendAsync(
            "PresenceChanged",
            new PresenceChangedEvent(request.ShowId, state.BuildPresenceList()),
            Context.ConnectionAborted);
    }

    public async Task RequestState(Guid showId)
    {
        var (state, presence, _) = await RequireActiveParticipantAsync(showId, Context.ConnectionAborted);
        var readiness = await _store.GetReadinessBoardAsync(showId, Context.ConnectionAborted);
        var snapshotEvent = LiveShowManager.BuildStateSnapshot(state, readiness, presence.DeviceId);
        await Clients.Caller.SendAsync("StateSnapshot", snapshotEvent, Context.ConnectionAborted);
    }

    public async Task StartShow(StartShowRequest request)
    {
        var (state, presence, auth) = await RequireActiveParticipantAsync(request.ShowId, Context.ConnectionAborted);

        if (!PermissionEvaluator.CanStartOrEndShow(auth.Role, IsActiveController(state, presence)))
        {
            throw new HubException("Forbidden: only Admin or active Controller can start Showtime.");
        }

        // Refresh latest published snapshot before going live
        await _manager.RefreshPublishedShowAsync(request.ShowId, _store, Context.ConnectionAborted);

        ShowStartedEvent? startedEvent = null;
        ActiveCueDto? autoCueEvent = null;
        await state.Gate.WaitAsync(Context.ConnectionAborted);
        try
        {
            if (state.ContentVersion <= 0 || state.Snapshot is null)
            {
                throw new HubException("Show must be published before starting Showtime.");
            }

            if (!state.TryMarkRequestProcessed(request.RequestId))
            {
                return;
            }

            state.ClearTriggeredAutoCues();
            var (openingSongId, openingBlockId) = state.GetOpeningPosition();
            var startedAt = DateTimeOffset.UtcNow;
            state.Status = LiveSessionStatus.Live;
            state.StartedAt = startedAt;
            state.EndedAt = null;
            state.CurrentSongId = openingSongId;
            state.CurrentBlockId = openingBlockId;
            state.BlockProgress = 0.0;
            state.ScrollProgress = 0.0;
            state.LastPositionSenderDeviceId = presence.DeviceId;
            state.LastDbPersistAt = startedAt;
            state.Seq++;
            state.ActiveCue = null;

            var autoCue = state.TryTriggerAutoCue(auth.UserId, startedAt);
            if (autoCue is not null)
            {
                autoCueEvent = autoCue.Value.Cue;
                await _store.SaveCueLogAsync(autoCue.Value.Log, Context.ConnectionAborted);
            }

            await _store.SaveLiveSessionAsync(
                state.ToLiveSessionEntity(),
                ShowStatus.Live,
                Context.ConnectionAborted);

            startedEvent = new ShowStartedEvent(
                state.ShowId,
                state.CurrentSongId,
                state.CurrentBlockId,
                state.Seq,
                state.ContentVersion,
                state.ControllerUserId,
                state.ControllerDeviceId,
                state.ControllerEpoch,
                startedAt);
        }
        finally
        {
            state.Gate.Release();
        }

        if (startedEvent is not null)
        {
            await Clients.Group(ShowGroupName(request.ShowId)).SendAsync(
                "ShowStarted",
                startedEvent,
                Context.ConnectionAborted);
        }

        if (autoCueEvent is not null)
        {
            await Clients.Group(ShowGroupName(request.ShowId)).SendAsync(
                "CueFlashed",
                autoCueEvent,
                Context.ConnectionAborted);
        }
    }

    public async Task EndShow(EndShowRequest request)
    {
        var (state, presence, auth) = await RequireActiveParticipantAsync(request.ShowId, Context.ConnectionAborted);

        if (!PermissionEvaluator.CanStartOrEndShow(auth.Role, IsActiveController(state, presence)))
        {
            throw new HubException("Forbidden: only Admin or active Controller can end Showtime.");
        }

        ShowEndedEvent? endedEvent = null;
        await state.Gate.WaitAsync(Context.ConnectionAborted);
        try
        {
            if (!state.TryMarkRequestProcessed(request.RequestId))
            {
                return;
            }

            state.Status = LiveSessionStatus.Ended;
            state.EndedAt = DateTimeOffset.UtcNow;
            state.BlockProgress = 0.0;
            state.ScrollProgress = 0.0;
            state.LastPositionSenderDeviceId = null;
            state.ActiveCue = null;
            state.ClearTriggeredAutoCues();

            await _store.SaveLiveSessionAsync(
                state.ToLiveSessionEntity(),
                ShowStatus.Ended,
                Context.ConnectionAborted);

            endedEvent = new ShowEndedEvent(state.ShowId, state.EndedAt.Value);
        }
        finally
        {
            state.Gate.Release();
        }

        if (endedEvent is not null)
        {
            await Clients.Group(ShowGroupName(request.ShowId)).SendAsync(
                "ShowEnded",
                endedEvent,
                Context.ConnectionAborted);
        }
    }

    public async Task SetPosition(SetPositionRequest request)
    {
        var (state, presence, auth) = await RequireActiveParticipantAsync(request.ShowId, Context.ConnectionAborted);

        if (!PermissionEvaluator.CanControlPositionOrCues(auth.Status))
        {
            throw new HubException("Forbidden: active show participant required.");
        }

        PositionChangedEvent? positionEvent = null;
        ActiveCueDto? autoCueEvent = null;
        await state.Gate.WaitAsync(Context.ConnectionAborted);
        try
        {
            if (state.Status != LiveSessionStatus.Live)
            {
                throw new HubException("Show is not live.");
            }

            if (!state.HasBlock(request.SongId, request.BlockId))
            {
                throw new HubException("Target song or block does not exist in the published snapshot.");
            }

            if (!state.TryMarkRequestProcessed(request.RequestId))
            {
                return;
            }

            var now = DateTimeOffset.UtcNow;
            var blockOrSongChanged = state.CurrentSongId != request.SongId
                || !string.Equals(state.CurrentBlockId, request.BlockId, StringComparison.Ordinal);

            var blockProgress = ClampProgress(request.BlockProgress);
            var scrollProgress = ClampProgress(request.ScrollProgress);
            var senderDeviceId = request.SenderDeviceId ?? presence.DeviceId;

            state.CurrentSongId = request.SongId;
            state.CurrentBlockId = request.BlockId;
            state.BlockProgress = blockProgress;
            state.ScrollProgress = scrollProgress;
            state.LastPositionSenderDeviceId = senderDeviceId;
            state.Seq++;

            var autoCue = state.TryTriggerAutoCue(auth.UserId, now);
            if (autoCue is not null)
            {
                autoCueEvent = autoCue.Value.Cue;
                await _store.SaveCueLogAsync(autoCue.Value.Log, Context.ConnectionAborted);
            }

            if (blockOrSongChanged || (now - state.LastDbPersistAt) >= TimeSpan.FromSeconds(1))
            {
                await _store.SaveLiveSessionAsync(state.ToLiveSessionEntity(), null, Context.ConnectionAborted);
                state.LastDbPersistAt = now;
            }

            positionEvent = new PositionChangedEvent(
                state.ShowId,
                request.SongId,
                request.BlockId,
                state.Seq,
                "controller",
                auth.UserId,
                auth.UserName,
                state.ControllerEpoch,
                request.RequestId,
                now,
                blockProgress,
                scrollProgress,
                senderDeviceId);
        }
        finally
        {
            state.Gate.Release();
        }

        if (positionEvent is not null)
        {
            await Clients.Group(ShowGroupName(request.ShowId)).SendAsync(
                "PositionChanged",
                positionEvent,
                Context.ConnectionAborted);
        }

        if (autoCueEvent is not null)
        {
            await Clients.Group(ShowGroupName(request.ShowId)).SendAsync(
                "CueFlashed",
                autoCueEvent,
                Context.ConnectionAborted);
        }
    }

    public async Task RequestSharedPosition(RequestSharedPositionRequest request)
    {
        var (state, presence, auth) = await RequireActiveParticipantAsync(request.ShowId, Context.ConnectionAborted);

        if (!PermissionEvaluator.CanRequestSharedPosition(auth.Status))
        {
            throw new HubException("Forbidden: active show participant required.");
        }

        PositionChangedEvent? positionEvent = null;
        ActiveCueDto? autoCueEvent = null;
        await state.Gate.WaitAsync(Context.ConnectionAborted);
        try
        {
            if (state.Status != LiveSessionStatus.Live)
            {
                throw new HubException("Show is not live.");
            }

            if (!state.HasBlock(request.SongId, request.BlockId))
            {
                throw new HubException("Target song or block does not exist in the published snapshot.");
            }

            if (!state.TryMarkRequestProcessed(request.RequestId))
            {
                return;
            }

            var now = DateTimeOffset.UtcNow;
            var blockOrSongChanged = state.CurrentSongId != request.SongId
                || !string.Equals(state.CurrentBlockId, request.BlockId, StringComparison.Ordinal);

            var blockProgress = ClampProgress(request.BlockProgress);
            var scrollProgress = ClampProgress(request.ScrollProgress);
            var senderDeviceId = request.SenderDeviceId ?? presence.DeviceId;

            // Never alters controllerUserId, controllerDeviceId, or controllerEpoch.
            state.CurrentSongId = request.SongId;
            state.CurrentBlockId = request.BlockId;
            state.BlockProgress = blockProgress;
            state.ScrollProgress = scrollProgress;
            state.LastPositionSenderDeviceId = senderDeviceId;
            state.Seq++;

            var autoCue = state.TryTriggerAutoCue(auth.UserId, now);
            if (autoCue is not null)
            {
                autoCueEvent = autoCue.Value.Cue;
                await _store.SaveCueLogAsync(autoCue.Value.Log, Context.ConnectionAborted);
            }

            if (blockOrSongChanged || (now - state.LastDbPersistAt) >= TimeSpan.FromSeconds(1))
            {
                await _store.SaveLiveSessionAsync(state.ToLiveSessionEntity(), null, Context.ConnectionAborted);
                state.LastDbPersistAt = now;
            }

            positionEvent = new PositionChangedEvent(
                state.ShowId,
                request.SongId,
                request.BlockId,
                state.Seq,
                "shared_request",
                auth.UserId,
                auth.UserName,
                state.ControllerEpoch,
                request.RequestId,
                now,
                blockProgress,
                scrollProgress,
                senderDeviceId);
        }
        finally
        {
            state.Gate.Release();
        }

        if (positionEvent is not null)
        {
            await Clients.Group(ShowGroupName(request.ShowId)).SendAsync(
                "PositionChanged",
                positionEvent,
                Context.ConnectionAborted);
        }

        if (autoCueEvent is not null)
        {
            await Clients.Group(ShowGroupName(request.ShowId)).SendAsync(
                "CueFlashed",
                autoCueEvent,
                Context.ConnectionAborted);
        }
    }

    public async Task SendCue(SendCueRequest request)
    {
        var (state, presence, auth) = await RequireActiveParticipantAsync(request.ShowId, Context.ConnectionAborted);

        var normalizedText = UnicodeTextNormalizer.NormalizeNfcPreservingJoiners(request.Text).Trim();
        if (string.IsNullOrEmpty(normalizedText) || normalizedText.Length > 48)
        {
            throw new HubException("Cue text must be between 1 and 48 characters.");
        }

        var ttlSeconds = request.TtlSeconds is > 0 and <= 60 ? request.TtlSeconds.Value : 6;
        var targets = request.TargetDeviceIds ?? [];

        ActiveCueDto? cueDto = null;
        List<string>? targetConnectionIds = null;

        await state.Gate.WaitAsync(Context.ConnectionAborted);
        try
        {
            if (!PermissionEvaluator.CanControlPositionOrCues(auth.Status))
            {
                throw new HubException("Forbidden: active show participant required.");
            }

            if (!state.TryMarkRequestProcessed(request.RequestId))
            {
                return;
            }

            var sentAt = DateTimeOffset.UtcNow;
            var expiresAt = sentAt.AddSeconds(ttlSeconds);
            var cueId = Guid.NewGuid();

            await _store.SaveCueLogAsync(new CueLog
            {
                Id = cueId,
                ShowId = state.ShowId,
                SenderId = auth.UserId,
                Text = normalizedText,
                TargetsJson = JsonSerializer.Serialize(targets),
                SentAt = sentAt,
                ExpiresAt = expiresAt
            }, Context.ConnectionAborted);

            cueDto = new ActiveCueDto(
                cueId,
                state.ShowId,
                normalizedText,
                request.Icon,
                auth.UserId,
                auth.UserName,
                targets,
                sentAt,
                expiresAt);

            state.ActiveCue = cueDto;

            if (targets.Count > 0)
            {
                var targetSet = new HashSet<Guid>(targets);
                targetConnectionIds = state.Connections.Values
                    .Where(c => targetSet.Contains(c.DeviceId) || c.ConnectionId == Context.ConnectionId)
                    .Select(c => c.ConnectionId)
                    .Distinct()
                    .ToList();
            }
        }
        finally
        {
            state.Gate.Release();
        }

        if (cueDto is not null)
        {
            if (targetConnectionIds is not null)
            {
                await Clients.Clients(targetConnectionIds).SendAsync("CueFlashed", cueDto, Context.ConnectionAborted);
            }
            else
            {
                await Clients.Group(ShowGroupName(request.ShowId)).SendAsync("CueFlashed", cueDto, Context.ConnectionAborted);
            }
        }
    }

    public async Task ClearCue(ClearCueRequest request)
    {
        var (state, presence, auth) = await RequireActiveParticipantAsync(request.ShowId, Context.ConnectionAborted);

        await state.Gate.WaitAsync(Context.ConnectionAborted);
        try
        {
            if (!PermissionEvaluator.CanControlPositionOrCues(auth.Status))
            {
                throw new HubException("Forbidden: active show participant required.");
            }

            if (!state.TryMarkRequestProcessed(request.RequestId))
            {
                return;
            }

            state.ActiveCue = null;
        }
        finally
        {
            state.Gate.Release();
        }

        await Clients.Group(ShowGroupName(request.ShowId)).SendAsync(
            "CueCleared",
            new CueClearedEvent(request.ShowId, DateTimeOffset.UtcNow),
            Context.ConnectionAborted);
    }

    public async Task HandOffControl(HandOffControlRequest request)
    {
        var (state, presence, auth) = await RequireActiveParticipantAsync(request.ShowId, Context.ConnectionAborted);

        if (!PermissionEvaluator.CanControlPositionOrCues(auth.Status))
        {
            throw new HubException("Forbidden: active show participant required.");
        }

        var targetAuth = await _store.GetActiveGroupMemberAsync(state.GroupId, request.TargetUserId, Context.ConnectionAborted)
            ?? throw new HubException("Target user is not an active member of this group.");

        ControllerChangedEvent changedEvent;
        await state.Gate.WaitAsync(Context.ConnectionAborted);
        try
        {
            state.ControllerEpoch++;
            state.ControllerUserId = targetAuth.UserId;
            state.ControllerUserName = targetAuth.UserName;
            state.ControllerDeviceId = request.TargetDeviceId;

            await _store.RecordControllerAssignmentAsync(
                state.ShowId,
                targetAuth.UserId,
                request.TargetDeviceId,
                state.ControllerEpoch,
                auth.UserId,
                Context.ConnectionAborted);

            await _store.SaveLiveSessionAsync(state.ToLiveSessionEntity(), null, Context.ConnectionAborted);

            changedEvent = new ControllerChangedEvent(
                state.ShowId,
                state.ControllerUserId,
                state.ControllerUserName,
                state.ControllerDeviceId,
                state.ControllerEpoch,
                auth.UserId);
        }
        finally
        {
            state.Gate.Release();
        }

        await Clients.Group(ShowGroupName(request.ShowId)).SendAsync(
            "ControllerChanged",
            changedEvent,
            Context.ConnectionAborted);
    }

    public async Task AssignController(AssignControllerRequest request)
    {
        var (state, _, auth) = await RequireActiveParticipantAsync(request.ShowId, Context.ConnectionAborted);

        if (!PermissionEvaluator.CanAssignOrTakeControl(auth.Role))
        {
            throw new HubException("Forbidden: only Admin can assign the controller.");
        }

        var targetAuth = await _store.GetActiveGroupMemberAsync(state.GroupId, request.TargetUserId, Context.ConnectionAborted)
            ?? throw new HubException("Target user is not an active member of this group.");

        ControllerChangedEvent changedEvent;
        await state.Gate.WaitAsync(Context.ConnectionAborted);
        try
        {
            state.ControllerEpoch++;
            state.ControllerUserId = targetAuth.UserId;
            state.ControllerUserName = targetAuth.UserName;
            state.ControllerDeviceId = request.TargetDeviceId;

            await _store.RecordControllerAssignmentAsync(
                state.ShowId,
                targetAuth.UserId,
                request.TargetDeviceId,
                state.ControllerEpoch,
                auth.UserId,
                Context.ConnectionAborted);

            await _store.SaveLiveSessionAsync(state.ToLiveSessionEntity(), null, Context.ConnectionAborted);

            changedEvent = new ControllerChangedEvent(
                state.ShowId,
                state.ControllerUserId,
                state.ControllerUserName,
                state.ControllerDeviceId,
                state.ControllerEpoch,
                auth.UserId);
        }
        finally
        {
            state.Gate.Release();
        }

        await Clients.Group(ShowGroupName(request.ShowId)).SendAsync(
            "ControllerChanged",
            changedEvent,
            Context.ConnectionAborted);
    }

    public async Task TakeControl(TakeControlRequest request)
    {
        var (state, presence, auth) = await RequireActiveParticipantAsync(request.ShowId, Context.ConnectionAborted);

        if (!PermissionEvaluator.CanAssignOrTakeControl(auth.Role))
        {
            throw new HubException("Forbidden: only Admin can take control.");
        }

        var targetDeviceId = request.DeviceId ?? presence.DeviceId;

        ControllerChangedEvent changedEvent;
        await state.Gate.WaitAsync(Context.ConnectionAborted);
        try
        {
            state.ControllerEpoch++;
            state.ControllerUserId = auth.UserId;
            state.ControllerUserName = auth.UserName;
            state.ControllerDeviceId = targetDeviceId;

            await _store.RecordControllerAssignmentAsync(
                state.ShowId,
                auth.UserId,
                targetDeviceId,
                state.ControllerEpoch,
                auth.UserId,
                Context.ConnectionAborted);

            await _store.SaveLiveSessionAsync(state.ToLiveSessionEntity(), null, Context.ConnectionAborted);

            changedEvent = new ControllerChangedEvent(
                state.ShowId,
                state.ControllerUserId,
                state.ControllerUserName,
                state.ControllerDeviceId,
                state.ControllerEpoch,
                auth.UserId);
        }
        finally
        {
            state.Gate.Release();
        }

        await Clients.Group(ShowGroupName(request.ShowId)).SendAsync(
            "ControllerChanged",
            changedEvent,
            Context.ConnectionAborted);
    }

    public async Task Heartbeat(HeartbeatRequest request)
    {
        var presence = _manager.GetConnection(Context.ConnectionId);
        if (presence is null || presence.ShowId != request.ShowId) return;

        var wasOffline = !presence.IsOnline;
        presence.IsOnline = true;
        presence.LastHeartbeatAt = DateTimeOffset.UtcNow;

        if (wasOffline && _manager.TryGetShowState(request.ShowId, out var state) && state is not null)
        {
            await Clients.Group(ShowGroupName(request.ShowId)).SendAsync(
                "PresenceChanged",
                new PresenceChangedEvent(request.ShowId, state.BuildPresenceList()),
                Context.ConnectionAborted);
        }
    }

    public async Task SetDeviceReadiness(SetDeviceReadinessRequest request)
    {
        var (state, presence, auth) = await RequireActiveParticipantAsync(request.ShowId, Context.ConnectionAborted);

        var dto = await _store.UpsertReadinessAsync(
            request.ShowId,
            auth.UserId,
            auth.UserName,
            auth.Role,
            request,
            Context.ConnectionAborted);

        if (!string.IsNullOrWhiteSpace(request.DeviceName)) presence.DeviceName = request.DeviceName.Trim();
        if (!string.IsNullOrWhiteSpace(request.Platform)) presence.Platform = request.Platform.Trim();

        await Clients.Group(ShowGroupName(request.ShowId)).SendAsync(
            "DeviceReadinessChanged",
            new DeviceReadinessChangedEvent(request.ShowId, dto),
            Context.ConnectionAborted);
    }

    public override async Task OnDisconnectedAsync(Exception? exception)
    {
        var (state, presence) = _manager.MarkDisconnected(Context.ConnectionId);
        if (state is not null && presence is not null)
        {
            await Clients.Group(ShowGroupName(state.ShowId)).SendAsync(
                "PresenceChanged",
                new PresenceChangedEvent(state.ShowId, state.BuildPresenceList()));
        }

        await base.OnDisconnectedAsync(exception);
    }
}
