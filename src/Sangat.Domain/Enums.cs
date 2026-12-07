using System.Text.Json.Serialization;

namespace Sangat.Domain;

[JsonConverter(typeof(JsonStringEnumConverter<GroupRole>))]
public enum GroupRole
{
    Admin,
    Editor,
    Singer
}

[JsonConverter(typeof(JsonStringEnumConverter<MembershipStatus>))]
public enum MembershipStatus
{
    Pending,
    Active,
    Removed
}

[JsonConverter(typeof(JsonStringEnumConverter<ShowStatus>))]
public enum ShowStatus
{
    Draft,
    Ready,
    Live,
    Ended
}

[JsonConverter(typeof(JsonStringEnumConverter<SessionMode>))]
public enum SessionMode
{
    Cloud,
    Lan
}

[JsonConverter(typeof(JsonStringEnumConverter<LiveSessionStatus>))]
public enum LiveSessionStatus
{
    Idle,
    Live,
    Ended
}

public static class ProtocolStrings
{
    public static string ToProtocolString(this GroupRole role) => role switch
    {
        GroupRole.Admin => "admin",
        GroupRole.Editor => "editor",
        GroupRole.Singer => "singer",
        _ => "singer"
    };

    public static bool TryParseRole(string? value, out GroupRole role)
    {
        role = GroupRole.Singer;
        if (string.IsNullOrWhiteSpace(value)) return false;
        return value.Trim().ToLowerInvariant() switch
        {
            "admin" => (role = GroupRole.Admin) == GroupRole.Admin,
            "editor" => (role = GroupRole.Editor) == GroupRole.Editor,
            "singer" => (role = GroupRole.Singer) == GroupRole.Singer,
            _ => false
        };
    }

    public static string ToProtocolString(this MembershipStatus status) => status.ToString().ToLowerInvariant();
    public static string ToProtocolString(this ShowStatus status) => status.ToString().ToLowerInvariant();
    public static string ToProtocolString(this SessionMode mode) => mode.ToString().ToLowerInvariant();
    public static string ToProtocolString(this LiveSessionStatus status) => status.ToString().ToLowerInvariant();

    public static bool TryParseSessionMode(string? value, out SessionMode mode)
    {
        mode = SessionMode.Cloud;
        if (string.IsNullOrWhiteSpace(value)) return false;
        return value.Trim().ToLowerInvariant() switch
        {
            "cloud" => (mode = SessionMode.Cloud) == SessionMode.Cloud,
            "lan" => (mode = SessionMode.Lan) == SessionMode.Lan,
            "local" => (mode = SessionMode.Lan) == SessionMode.Lan,
            _ => false
        };
    }
}
