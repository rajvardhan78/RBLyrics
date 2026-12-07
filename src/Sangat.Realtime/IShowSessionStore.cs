using Sangat.Domain;

namespace Sangat.Realtime;

public sealed record ParticipantAuthInfo(
    Guid UserId,
    string UserName,
    GroupRole Role,
    MembershipStatus Status,
    Guid GroupId);

public sealed record LoadedShowData(
    Guid ShowId,
    Guid GroupId,
    ShowStatus ShowStatus,
    SessionMode SessionMode,
    int ContentVersion,
    ShowSnapshotPayload? Snapshot,
    LiveSession? LiveSession,
    string? ControllerUserName);

public interface IShowSessionStore
{
    Task<ParticipantAuthInfo?> AuthorizeParticipantAsync(
        Guid showId,
        Guid? jwtUserId,
        string? showPass,
        CancellationToken ct = default);

    Task<ParticipantAuthInfo?> GetActiveGroupMemberAsync(
        Guid groupId,
        Guid userId,
        CancellationToken ct = default);

    Task<LoadedShowData?> LoadShowDataAsync(Guid showId, CancellationToken ct = default);

    Task SaveLiveSessionAsync(LiveSession session, ShowStatus? updatedShowStatus = null, CancellationToken ct = default);

    Task RecordControllerAssignmentAsync(
        Guid showId,
        Guid userId,
        Guid deviceId,
        long epoch,
        Guid assignedByUserId,
        CancellationToken ct = default);

    Task SaveCueLogAsync(CueLog cueLog, CancellationToken ct = default);

    Task<ShowDeviceReadinessDto> UpsertReadinessAsync(
        Guid showId,
        Guid userId,
        string userName,
        GroupRole role,
        SetDeviceReadinessRequest request,
        CancellationToken ct = default);

    Task<List<ShowDeviceReadinessDto>> GetReadinessBoardAsync(Guid showId, CancellationToken ct = default);

    Task EnsureDeviceRegisteredAsync(
        Guid userId,
        Guid deviceId,
        string deviceName,
        string platform,
        string appVersion,
        CancellationToken ct = default);
}
