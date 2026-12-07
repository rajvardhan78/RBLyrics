namespace Sangat.Domain;

public sealed class User
{
    public Guid Id { get; set; }
    public string GoogleSub { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string? PhotoUrl { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class RefreshToken
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public string TokenHash { get; set; } = string.Empty;
    public Guid? DeviceId { get; set; }
    public DateTimeOffset ExpiresAt { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset? RevokedAt { get; set; }
    public string? ReplacedByTokenHash { get; set; }
}

public sealed class Group
{
    public Guid Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public Guid OwnerId { get; set; }
    public string JoinCode { get; set; } = string.Empty;
    public string SettingsJson { get; set; } = "{}";
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class Membership
{
    public Guid GroupId { get; set; }
    public Guid UserId { get; set; }
    public GroupRole Role { get; set; } = GroupRole.Singer;
    public MembershipStatus Status { get; set; } = MembershipStatus.Pending;
    public DateTimeOffset JoinedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class Show
{
    public Guid Id { get; set; }
    public Guid GroupId { get; set; }
    public string Title { get; set; } = string.Empty;
    public ShowStatus Status { get; set; } = ShowStatus.Draft;
    public int ContentVersion { get; set; }
    public DateTimeOffset? PublishedAt { get; set; }
    public SessionMode SessionMode { get; set; } = SessionMode.Cloud;
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class Song
{
    public Guid Id { get; set; }
    public Guid ShowId { get; set; }
    public int Order { get; set; }
    public string Title { get; set; } = string.Empty;
    public string ContentJson { get; set; } = "[]";
    public int Version { get; set; } = 1;
    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;
    public Guid UpdatedBy { get; set; }
}

public sealed class SongVersion
{
    public Guid Id { get; set; }
    public Guid SongId { get; set; }
    public int Version { get; set; }
    public string ContentJson { get; set; } = "[]";
    public DateTimeOffset SavedAt { get; set; } = DateTimeOffset.UtcNow;
    public Guid SavedBy { get; set; }
}

public sealed class ShowSnapshot
{
    public Guid Id { get; set; }
    public Guid ShowId { get; set; }
    public int ContentVersion { get; set; }
    public string PublishedContentJson { get; set; } = "{}";
    public DateTimeOffset PublishedAt { get; set; } = DateTimeOffset.UtcNow;
    public Guid PublishedBy { get; set; }
}

public sealed class Device
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public string DeviceName { get; set; } = "Browser";
    public string Platform { get; set; } = "web";
    public string AppVersion { get; set; } = "1.0.0";
    public DateTimeOffset LastSeenAt { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class ShowDeviceReadiness
{
    public Guid ShowId { get; set; }
    public Guid DeviceId { get; set; }
    public int ContentVersion { get; set; }
    public string ShowPassStatus { get; set; } = "missing";
    public bool ChecklistDone { get; set; }
    public string KeepAwakeStatus { get; set; } = "unknown";
    public DateTimeOffset? ReadyAt { get; set; }
}

public sealed class LiveSession
{
    public Guid ShowId { get; set; }
    public SessionMode Mode { get; set; } = SessionMode.Cloud;
    public string HostInstanceId { get; set; } = "cloud";
    public LiveSessionStatus Status { get; set; } = LiveSessionStatus.Idle;
    public DateTimeOffset? StartedAt { get; set; }
    public DateTimeOffset? EndedAt { get; set; }
    public Guid? CurrentSongId { get; set; }
    public string? CurrentBlockId { get; set; }
    public long Seq { get; set; }
    public Guid? ControllerUserId { get; set; }
    public Guid? ControllerDeviceId { get; set; }
    public long ControllerEpoch { get; set; }
    public int ContentVersion { get; set; }
}

public sealed class ControllerAssignment
{
    public Guid Id { get; set; }
    public Guid ShowId { get; set; }
    public Guid UserId { get; set; }
    public Guid DeviceId { get; set; }
    public long Epoch { get; set; }
    public DateTimeOffset AssignedAt { get; set; } = DateTimeOffset.UtcNow;
    public Guid AssignedBy { get; set; }
    public DateTimeOffset? RevokedAt { get; set; }
}

public sealed class CueLog
{
    public Guid Id { get; set; }
    public Guid ShowId { get; set; }
    public Guid SenderId { get; set; }
    public string Text { get; set; } = string.Empty;
    public string TargetsJson { get; set; } = "[]";
    public DateTimeOffset SentAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset ExpiresAt { get; set; }
}

public sealed class SigningKey
{
    public string Id { get; set; } = "default-es256";
    public string Algorithm { get; set; } = "ES256";
    public string PrivateKeyPem { get; set; } = string.Empty;
    public string PublicKeyPem { get; set; } = string.Empty;
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}
