using System.Security.Cryptography;
using System.Text;

namespace Sangat.Domain;

public static class JoinCodeHelper
{
    public const string Alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
    public const int CodeLength = 10;

    private static readonly HashSet<char> AllowedChars = new(Alphabet);

    public static string Generate()
    {
        Span<char> buffer = stackalloc char[CodeLength];
        for (var i = 0; i < CodeLength; i++)
        {
            buffer[i] = Alphabet[RandomNumberGenerator.GetInt32(Alphabet.Length)];
        }
        return new string(buffer);
    }

    public static string Format(string rawCode)
    {
        var normalized = Normalize(rawCode);
        return $"{normalized[..3]}-{normalized[3..7]}-{normalized[7..10]}";
    }

    public static bool TryNormalize(string? input, out string normalized)
    {
        normalized = string.Empty;
        if (string.IsNullOrWhiteSpace(input)) return false;

        Span<char> chars = stackalloc char[CodeLength];
        var idx = 0;
        foreach (var ch in input.Trim())
        {
            if (ch is '-' or ' ' or '\t') continue;
            var lower = char.ToLowerInvariant(ch);
            if (!AllowedChars.Contains(lower) || idx >= CodeLength)
            {
                return false;
            }
            chars[idx++] = lower;
        }

        if (idx != CodeLength) return false;
        normalized = new string(chars);
        return true;
    }

    public static string Normalize(string input)
    {
        if (!TryNormalize(input, out var normalized))
        {
            throw new ArgumentException("Invalid 10-character join code.", nameof(input));
        }
        return normalized;
    }
}

public static class UnicodeTextNormalizer
{
    public const char ZeroWidthNonJoiner = '\u200C';
    public const char ZeroWidthJoiner = '\u200D';

    private static readonly HashSet<string> ValidBlockTypes = ["heading", "section", "line", "marker", "spacer"];
    private static readonly HashSet<string> ValidSizes = ["S", "M", "L", "XL", "XXL"];
    private static readonly HashSet<string> ValidColors = ["default", "amber", "sky", "emerald", "rose", "violet", "slate", "gold"];
    private static readonly HashSet<string> ValidAligns = ["left", "center"];

    public static string NormalizeNfcPreservingJoiners(string? input)
    {
        if (string.IsNullOrEmpty(input)) return string.Empty;
        // NormalizationForm.FormC preserves U+200C (ZWNJ) and U+200D (ZWJ).
        return input.Normalize(NormalizationForm.FormC);
    }

    public static List<BlockDto> NormalizeBlocks(IEnumerable<BlockDto>? blocks)
    {
        var result = new List<BlockDto>();
        if (blocks is null) return result;

        foreach (var block in blocks)
        {
            var id = string.IsNullOrWhiteSpace(block.Id) ? Guid.NewGuid().ToString("N") : block.Id.Trim();
            var type = block.Type?.Trim().ToLowerInvariant() ?? "line";
            if (!ValidBlockTypes.Contains(type))
            {
                type = "line";
            }

            int? level = type == "heading"
                ? (block.Level is >= 1 and <= 3 ? block.Level : 1)
                : null;

            var style = block.Style ?? new BlockStyleDto();
            var size = style.Size?.Trim().ToUpperInvariant() ?? "L";
            if (!ValidSizes.Contains(size)) size = "L";

            var color = style.Color?.Trim().ToLowerInvariant() ?? "default";
            if (!ValidColors.Contains(color)) color = "default";

            var align = style.Align?.Trim().ToLowerInvariant() ?? "left";
            if (!ValidAligns.Contains(align)) align = "left";

            BlockCueDto? normalizedCue = null;
            if (block.Cue is not null)
            {
                var cueText = NormalizeNfcPreservingJoiners(block.Cue.Text).Trim();
                if (cueText.Length > 48)
                {
                    cueText = cueText[..48];
                }

                normalizedCue = new BlockCueDto
                {
                    Enabled = block.Cue.Enabled,
                    Text = cueText,
                    LeadBlocks = Math.Clamp(block.Cue.LeadBlocks, 0, 5),
                    TtlSeconds = block.Cue.TtlSeconds is >= 1 and <= 30 ? block.Cue.TtlSeconds : 6
                };
            }

            result.Add(new BlockDto
            {
                Id = id,
                Type = type,
                Level = level,
                Text = NormalizeNfcPreservingJoiners(block.Text),
                Html = block.Html is null ? null : NormalizeNfcPreservingJoiners(block.Html),
                Style = new BlockStyleDto
                {
                    Size = size,
                    Bold = style.Bold,
                    Color = color,
                    Align = align
                },
                Cue = normalizedCue
            });
        }

        return result;
    }
}

public static class PermissionEvaluator
{
    public static bool CanManageGroup(GroupRole role) => role == GroupRole.Admin;

    public static bool CanEditShowContent(GroupRole role) => role is GroupRole.Admin or GroupRole.Editor;

    public static bool CanStartOrEndShow(GroupRole role, bool isActiveController) =>
        role == GroupRole.Admin || isActiveController;

    public static bool CanControlPositionOrCues(MembershipStatus status) =>
        status == MembershipStatus.Active;

    public static bool CanControlPositionOrCues(GroupRole role, bool isActiveController, MembershipStatus status = MembershipStatus.Active) =>
        status == MembershipStatus.Active;

    public static bool CanRequestSharedPosition(MembershipStatus status) =>
        status == MembershipStatus.Active;

    public static bool CanHandOffControl(GroupRole role, bool isActiveController) =>
        role == GroupRole.Admin || isActiveController;

    public static bool CanAssignOrTakeControl(GroupRole role) => role == GroupRole.Admin;

    public static bool CanModifyShowWhenStatusIs(ShowStatus status) => status != ShowStatus.Live;
}
