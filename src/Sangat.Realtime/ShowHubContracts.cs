using System.Text.Json.Serialization;

namespace Sangat.Realtime;

public sealed record JoinShowRequest(
    [property: JsonPropertyName("showId")] Guid ShowId,
    [property: JsonPropertyName("deviceId")] Guid DeviceId,
    [property: JsonPropertyName("deviceName")] string? DeviceName = null,
    [property: JsonPropertyName("platform")] string? Platform = null,
    [property: JsonPropertyName("appVersion")] string? AppVersion = null,
    [property: JsonPropertyName("showPass")] string? ShowPass = null);

public sealed record StartShowRequest(
    [property: JsonPropertyName("showId")] Guid ShowId,
    [property: JsonPropertyName("requestId")] string? RequestId = null);

public sealed record EndShowRequest(
    [property: JsonPropertyName("showId")] Guid ShowId,
    [property: JsonPropertyName("requestId")] string? RequestId = null);

public sealed record SetPositionRequest(
    [property: JsonPropertyName("showId")] Guid ShowId,
    [property: JsonPropertyName("songId")] Guid SongId,
    [property: JsonPropertyName("blockId")] string BlockId,
    [property: JsonPropertyName("controllerEpoch")] long ControllerEpoch = 0,
    [property: JsonPropertyName("requestId")] string RequestId = "",
    [property: JsonPropertyName("blockProgress")] double BlockProgress = 0.0,
    [property: JsonPropertyName("scrollProgress")] double ScrollProgress = 0.0,
    [property: JsonPropertyName("senderDeviceId")] Guid? SenderDeviceId = null);

public sealed record RequestSharedPositionRequest(
    [property: JsonPropertyName("showId")] Guid ShowId,
    [property: JsonPropertyName("songId")] Guid SongId,
    [property: JsonPropertyName("blockId")] string BlockId,
    [property: JsonPropertyName("requestId")] string RequestId = "",
    [property: JsonPropertyName("blockProgress")] double BlockProgress = 0.0,
    [property: JsonPropertyName("scrollProgress")] double ScrollProgress = 0.0,
    [property: JsonPropertyName("senderDeviceId")] Guid? SenderDeviceId = null);

public sealed record SendCueRequest(
    [property: JsonPropertyName("showId")] Guid ShowId,
    [property: JsonPropertyName("text")] string Text,
    [property: JsonPropertyName("icon")] string? Icon = null,
    [property: JsonPropertyName("targetDeviceIds")] List<Guid>? TargetDeviceIds = null,
    [property: JsonPropertyName("ttlSeconds")] int? TtlSeconds = null,
    [property: JsonPropertyName("controllerEpoch")] long ControllerEpoch = 0,
    [property: JsonPropertyName("requestId")] string? RequestId = null);

public sealed record ClearCueRequest(
    [property: JsonPropertyName("showId")] Guid ShowId,
    [property: JsonPropertyName("controllerEpoch")] long ControllerEpoch = 0,
    [property: JsonPropertyName("requestId")] string? RequestId = null);

public sealed record HandOffControlRequest(
    [property: JsonPropertyName("showId")] Guid ShowId,
    [property: JsonPropertyName("targetUserId")] Guid TargetUserId,
    [property: JsonPropertyName("targetDeviceId")] Guid TargetDeviceId,
    [property: JsonPropertyName("controllerEpoch")] long ControllerEpoch = 0);

public sealed record AssignControllerRequest(
    [property: JsonPropertyName("showId")] Guid ShowId,
    [property: JsonPropertyName("targetUserId")] Guid TargetUserId,
    [property: JsonPropertyName("targetDeviceId")] Guid TargetDeviceId);

public sealed record TakeControlRequest(
    [property: JsonPropertyName("showId")] Guid ShowId,
    [property: JsonPropertyName("deviceId")] Guid? DeviceId = null);

public sealed record HeartbeatRequest(
    [property: JsonPropertyName("showId")] Guid ShowId,
    [property: JsonPropertyName("deviceId")] Guid DeviceId);

public sealed record SetDeviceReadinessRequest(
    [property: JsonPropertyName("showId")] Guid ShowId,
    [property: JsonPropertyName("deviceId")] Guid DeviceId,
    [property: JsonPropertyName("deviceName")] string? DeviceName,
    [property: JsonPropertyName("platform")] string? Platform,
    [property: JsonPropertyName("appVersion")] string? AppVersion,
    [property: JsonPropertyName("contentVersion")] int ContentVersion,
    [property: JsonPropertyName("showPassStatus")] string ShowPassStatus,
    [property: JsonPropertyName("checklistDone")] bool ChecklistDone,
    [property: JsonPropertyName("keepAwakeStatus")] string KeepAwakeStatus);

public sealed record ActiveCueDto(
    [property: JsonPropertyName("id")] Guid Id,
    [property: JsonPropertyName("showId")] Guid ShowId,
    [property: JsonPropertyName("text")] string Text,
    [property: JsonPropertyName("icon")] string? Icon,
    [property: JsonPropertyName("senderId")] Guid SenderId,
    [property: JsonPropertyName("senderName")] string SenderName,
    [property: JsonPropertyName("targetDeviceIds")] List<Guid> TargetDeviceIds,
    [property: JsonPropertyName("sentAt")] DateTimeOffset SentAt,
    [property: JsonPropertyName("expiresAt")] DateTimeOffset ExpiresAt);

public sealed record DevicePresenceDto(
    [property: JsonPropertyName("userId")] Guid UserId,
    [property: JsonPropertyName("userName")] string UserName,
    [property: JsonPropertyName("role")] string Role,
    [property: JsonPropertyName("deviceId")] Guid DeviceId,
    [property: JsonPropertyName("deviceName")] string DeviceName,
    [property: JsonPropertyName("platform")] string Platform,
    [property: JsonPropertyName("isOnline")] bool IsOnline,
    [property: JsonPropertyName("lastHeartbeatAt")] DateTimeOffset LastHeartbeatAt);

public sealed record ShowDeviceReadinessDto(
    [property: JsonPropertyName("showId")] Guid ShowId,
    [property: JsonPropertyName("deviceId")] Guid DeviceId,
    [property: JsonPropertyName("userId")] Guid UserId,
    [property: JsonPropertyName("userName")] string UserName,
    [property: JsonPropertyName("role")] string Role,
    [property: JsonPropertyName("deviceName")] string DeviceName,
    [property: JsonPropertyName("platform")] string Platform,
    [property: JsonPropertyName("appVersion")] string AppVersion,
    [property: JsonPropertyName("contentVersion")] int ContentVersion,
    [property: JsonPropertyName("showPassStatus")] string ShowPassStatus,
    [property: JsonPropertyName("checklistDone")] bool ChecklistDone,
    [property: JsonPropertyName("keepAwakeStatus")] string KeepAwakeStatus,
    [property: JsonPropertyName("readyAt")] DateTimeOffset? ReadyAt);

public sealed record StateSnapshotEvent(
    [property: JsonPropertyName("showId")] Guid ShowId,
    [property: JsonPropertyName("status")] string Status,
    [property: JsonPropertyName("sessionMode")] string SessionMode,
    [property: JsonPropertyName("contentVersion")] int ContentVersion,
    [property: JsonPropertyName("songId")] Guid? SongId,
    [property: JsonPropertyName("blockId")] string? BlockId,
    [property: JsonPropertyName("seq")] long Seq,
    [property: JsonPropertyName("controllerUserId")] Guid? ControllerUserId,
    [property: JsonPropertyName("controllerUserName")] string? ControllerUserName,
    [property: JsonPropertyName("controllerDeviceId")] Guid? ControllerDeviceId,
    [property: JsonPropertyName("controllerEpoch")] long ControllerEpoch,
    [property: JsonPropertyName("activeCue")] ActiveCueDto? ActiveCue,
    [property: JsonPropertyName("presence")] List<DevicePresenceDto> Presence,
    [property: JsonPropertyName("readiness")] List<ShowDeviceReadinessDto> Readiness,
    [property: JsonPropertyName("blockProgress")] double BlockProgress = 0.0,
    [property: JsonPropertyName("scrollProgress")] double ScrollProgress = 0.0,
    [property: JsonPropertyName("senderDeviceId")] Guid? SenderDeviceId = null);

public sealed record PositionChangedEvent(
    [property: JsonPropertyName("showId")] Guid ShowId,
    [property: JsonPropertyName("songId")] Guid SongId,
    [property: JsonPropertyName("blockId")] string BlockId,
    [property: JsonPropertyName("seq")] long Seq,
    [property: JsonPropertyName("source")] string Source,
    [property: JsonPropertyName("requestedByUserId")] Guid RequestedByUserId,
    [property: JsonPropertyName("requestedByName")] string RequestedByName,
    [property: JsonPropertyName("controllerEpoch")] long ControllerEpoch,
    [property: JsonPropertyName("requestId")] string? RequestId,
    [property: JsonPropertyName("updatedAt")] DateTimeOffset UpdatedAt,
    [property: JsonPropertyName("blockProgress")] double BlockProgress = 0.0,
    [property: JsonPropertyName("scrollProgress")] double ScrollProgress = 0.0,
    [property: JsonPropertyName("senderDeviceId")] Guid? SenderDeviceId = null);

public sealed record ShowStartedEvent(
    [property: JsonPropertyName("showId")] Guid ShowId,
    [property: JsonPropertyName("songId")] Guid? SongId,
    [property: JsonPropertyName("blockId")] string? BlockId,
    [property: JsonPropertyName("seq")] long Seq,
    [property: JsonPropertyName("contentVersion")] int ContentVersion,
    [property: JsonPropertyName("controllerUserId")] Guid? ControllerUserId,
    [property: JsonPropertyName("controllerDeviceId")] Guid? ControllerDeviceId,
    [property: JsonPropertyName("controllerEpoch")] long ControllerEpoch,
    [property: JsonPropertyName("startedAt")] DateTimeOffset StartedAt);

public sealed record ShowEndedEvent(
    [property: JsonPropertyName("showId")] Guid ShowId,
    [property: JsonPropertyName("endedAt")] DateTimeOffset EndedAt);

public sealed record CueClearedEvent(
    [property: JsonPropertyName("showId")] Guid ShowId,
    [property: JsonPropertyName("clearedAt")] DateTimeOffset ClearedAt);

public sealed record ControllerChangedEvent(
    [property: JsonPropertyName("showId")] Guid ShowId,
    [property: JsonPropertyName("controllerUserId")] Guid? ControllerUserId,
    [property: JsonPropertyName("controllerUserName")] string? ControllerUserName,
    [property: JsonPropertyName("controllerDeviceId")] Guid? ControllerDeviceId,
    [property: JsonPropertyName("controllerEpoch")] long ControllerEpoch,
    [property: JsonPropertyName("assignedByUserId")] Guid AssignedByUserId);

public sealed record PresenceChangedEvent(
    [property: JsonPropertyName("showId")] Guid ShowId,
    [property: JsonPropertyName("presence")] List<DevicePresenceDto> Presence);

public sealed record DeviceReadinessChangedEvent(
    [property: JsonPropertyName("showId")] Guid ShowId,
    [property: JsonPropertyName("readiness")] ShowDeviceReadinessDto Readiness);

public sealed record AccessRevokedEvent(
    [property: JsonPropertyName("groupId")] Guid GroupId,
    [property: JsonPropertyName("showId")] Guid? ShowId,
    [property: JsonPropertyName("reason")] string Reason);
