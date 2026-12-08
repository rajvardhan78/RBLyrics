using System.Text.Json.Serialization;

namespace Sangat.Domain;

public sealed class BlockStyleDto
{
    [JsonPropertyName("size")]
    public string Size { get; set; } = "L";

    [JsonPropertyName("bold")]
    public bool Bold { get; set; }

    [JsonPropertyName("color")]
    public string Color { get; set; } = "default";

    [JsonPropertyName("align")]
    public string Align { get; set; } = "left";
}

public sealed class BlockCueDto
{
    [JsonPropertyName("enabled")]
    public bool Enabled { get; set; }

    [JsonPropertyName("text")]
    public string Text { get; set; } = string.Empty;

    [JsonPropertyName("leadBlocks")]
    public int LeadBlocks { get; set; } = 1;

    [JsonPropertyName("ttlSeconds")]
    public int TtlSeconds { get; set; } = 6;
}

public sealed class BlockDto
{
    [JsonPropertyName("id")]
    public string Id { get; set; } = string.Empty;

    [JsonPropertyName("type")]
    public string Type { get; set; } = "line";

    [JsonPropertyName("level")]
    public int? Level { get; set; }

    [JsonPropertyName("text")]
    public string Text { get; set; } = string.Empty;

    [JsonPropertyName("html")]
    public string? Html { get; set; }

    [JsonPropertyName("style")]
    public BlockStyleDto Style { get; set; } = new();

    [JsonPropertyName("cue")]
    public BlockCueDto? Cue { get; set; }
}

public sealed class SnapshotSongDto
{
    [JsonPropertyName("id")]
    public Guid Id { get; set; }

    [JsonPropertyName("order")]
    public int Order { get; set; }

    [JsonPropertyName("title")]
    public string Title { get; set; } = string.Empty;

    [JsonPropertyName("version")]
    public int Version { get; set; }

    [JsonPropertyName("blocks")]
    public List<BlockDto> Blocks { get; set; } = [];
}

public sealed class ShowSnapshotPayload
{
    [JsonPropertyName("showId")]
    public Guid ShowId { get; set; }

    [JsonPropertyName("groupId")]
    public Guid GroupId { get; set; }

    [JsonPropertyName("title")]
    public string Title { get; set; } = string.Empty;

    [JsonPropertyName("contentVersion")]
    public int ContentVersion { get; set; }

    [JsonPropertyName("publishedAt")]
    public DateTimeOffset PublishedAt { get; set; }

    [JsonPropertyName("songs")]
    public List<SnapshotSongDto> Songs { get; set; } = [];
}

public sealed class BundleAllowlistEntry
{
    [JsonPropertyName("userId")]
    public Guid UserId { get; set; }

    [JsonPropertyName("name")]
    public string Name { get; set; } = string.Empty;

    [JsonPropertyName("email")]
    public string Email { get; set; } = string.Empty;

    [JsonPropertyName("role")]
    public string Role { get; set; } = "singer";
}

public sealed class BundleVerificationKey
{
    [JsonPropertyName("algorithm")]
    public string Algorithm { get; set; } = "ES256";

    [JsonPropertyName("publicKeyPem")]
    public string PublicKeyPem { get; set; } = string.Empty;
}

public sealed class SangatBundleDto
{
    [JsonPropertyName("bundleVersion")]
    public int BundleVersion { get; set; } = 1;

    [JsonPropertyName("exportedAt")]
    public DateTimeOffset ExportedAt { get; set; } = DateTimeOffset.UtcNow;

    [JsonPropertyName("showId")]
    public Guid ShowId { get; set; }

    [JsonPropertyName("groupId")]
    public Guid GroupId { get; set; }

    [JsonPropertyName("title")]
    public string Title { get; set; } = string.Empty;

    [JsonPropertyName("sessionMode")]
    public string SessionMode { get; set; } = "lan";

    [JsonPropertyName("snapshot")]
    public ShowSnapshotPayload Snapshot { get; set; } = new();

    [JsonPropertyName("allowlist")]
    public List<BundleAllowlistEntry> Allowlist { get; set; } = [];

    [JsonPropertyName("verificationKey")]
    public BundleVerificationKey VerificationKey { get; set; } = new();
}
