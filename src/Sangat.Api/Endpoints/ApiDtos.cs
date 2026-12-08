using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Sangat.Domain;

namespace Sangat.Api.Endpoints;

public static class HttpContextUserExtensions
{
    public static Guid GetUserId(this ClaimsPrincipal user)
    {
        var raw = user.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? user.FindFirstValue(JwtRegisteredClaimNames.Sub);
        return Guid.TryParse(raw, out var id)
            ? id
            : throw new UnauthorizedAccessException("Missing user identifier claim.");
    }

    public static Guid? GetDeviceId(this ClaimsPrincipal user)
    {
        var raw = user.FindFirstValue("device_id");
        return Guid.TryParse(raw, out var id) ? id : null;
    }
}

public sealed record GoogleLoginRequest(
    string IdToken,
    string? DeviceName = null,
    string? Platform = null,
    string? AppVersion = null,
    Guid? DeviceId = null);

public sealed record DevLoginRequest(
    string? Email = null,
    string Name = "",
    string? GoogleSub = null,
    string? DeviceName = null,
    string? Platform = null,
    string? AppVersion = null,
    Guid? DeviceId = null);

public sealed record NameLoginRequest(
    string Name,
    string? DeviceName = null,
    string? Platform = null,
    string? AppVersion = null,
    Guid? DeviceId = null);

public sealed record DevAdminLoginRequest(
    string? Password = null,
    string? DeviceName = null,
    string? Platform = null,
    string? AppVersion = null,
    Guid? DeviceId = null);

public sealed record RefreshRequest(string RefreshToken, Guid? DeviceId = null);
public sealed record LogoutRequest(string? RefreshToken = null);

public sealed record UserDto(
    Guid Id,
    string GoogleSub,
    string Name,
    string Email,
    string? PhotoUrl,
    DateTimeOffset CreatedAt);

public sealed record AuthResponse(
    string AccessToken,
    string RefreshToken,
    DateTimeOffset ExpiresAt,
    Guid DeviceId,
    UserDto User);

public sealed record CreateGroupRequest(string Name, string? SettingsJson = null);
public sealed record JoinGroupRequest(string JoinCode);
public sealed record ApproveMemberRequest(string Role);
public sealed record ChangeRoleRequest(string Role);

public sealed record GroupMemberDto(
    Guid UserId,
    string Name,
    string Email,
    string? PhotoUrl,
    string Role,
    string Status,
    DateTimeOffset JoinedAt);

public sealed record GroupDto(
    Guid Id,
    string Name,
    Guid OwnerId,
    string? JoinCode,
    string? FormattedJoinCode,
    string SettingsJson,
    DateTimeOffset CreatedAt,
    string MyRole,
    string MyStatus);

public sealed record GroupDetailDto(
    Guid Id,
    string Name,
    Guid OwnerId,
    string? JoinCode,
    string? FormattedJoinCode,
    string SettingsJson,
    DateTimeOffset CreatedAt,
    string MyRole,
    string MyStatus,
    List<GroupMemberDto> Members);

public sealed record CreateShowRequest(string Title, string? SessionMode = null);
public sealed record UpdateShowRequest(string? Title = null, string? SessionMode = null);

public sealed record ShowDto(
    Guid Id,
    Guid GroupId,
    string Title,
    string Status,
    int ContentVersion,
    DateTimeOffset? PublishedAt,
    string SessionMode,
    DateTimeOffset CreatedAt,
    int SongCount);

public sealed record SongDto(
    Guid Id,
    Guid ShowId,
    int Order,
    string Title,
    List<BlockDto> Content,
    int Version,
    DateTimeOffset UpdatedAt,
    Guid UpdatedBy);

public sealed record ShowDetailDto(
    Guid Id,
    Guid GroupId,
    string Title,
    string Status,
    int ContentVersion,
    DateTimeOffset? PublishedAt,
    string SessionMode,
    DateTimeOffset CreatedAt,
    List<SongDto> Songs);

public sealed record CreateSongRequest(string Title, List<BlockDto>? Content = null);
public sealed record UpdateSongRequest(string? Title = null, List<BlockDto>? Content = null);
public sealed record ReorderSongsRequest(List<Guid> SongIds);

public sealed record SongVersionDto(
    Guid Id,
    Guid SongId,
    int Version,
    List<BlockDto> Content,
    DateTimeOffset SavedAt,
    Guid SavedBy,
    string? SavedByName);

public sealed record PublishShowResponse(
    Guid ShowId,
    int ContentVersion,
    DateTimeOffset PublishedAt,
    ShowSnapshotPayload PublishedContent);

public sealed record ShowPassDto(
    string Token,
    DateTimeOffset ExpiresAt,
    Guid ShowId,
    Guid UserId,
    Guid DeviceId,
    string Role,
    int ContentVersion);

public sealed record SnapshotResponse(
    ShowSnapshotPayload Snapshot,
    ShowPassDto ShowPass);

public sealed record ReadinessUpsertRequest(
    Guid DeviceId,
    string? DeviceName,
    string? Platform,
    string? AppVersion,
    int ContentVersion,
    string ShowPassStatus,
    bool ChecklistDone,
    string KeepAwakeStatus);

public sealed record CueLogDto(
    Guid Id,
    Guid ShowId,
    Guid SenderId,
    string SenderName,
    string Text,
    List<Guid> Targets,
    DateTimeOffset SentAt,
    DateTimeOffset ExpiresAt);
