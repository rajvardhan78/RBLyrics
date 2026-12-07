using System.Text;
using Sangat.Domain;
using Xunit;

namespace Sangat.UnitTests;

public class UnicodeTextNormalizerTests
{
    [Fact]
    public void NormalizeNfcPreservingJoiners_NormalizesDecomposedAndKeepsZwjZwnj()
    {
        // Decomposed e + combining acute + ZWJ + ZWNJ + Devanagari
        var raw = "e\u0301\u200D\u200Cक्ष ज्ञ श्र द्ध त्र ड्ड ऱ्ह ऑ ॐ";
        var normalized = UnicodeTextNormalizer.NormalizeNfcPreservingJoiners(raw);

        Assert.True(normalized.IsNormalized(NormalizationForm.FormC));
        Assert.Contains('\u200D', normalized);
        Assert.Contains('\u200C', normalized);
        Assert.Contains("ऱ्ह", normalized);
        Assert.Contains("क्ष", normalized);
        Assert.Contains("ज्ञ", normalized);
        Assert.Contains("ॐ", normalized);
    }

    [Fact]
    public void NormalizeBlocks_NormalizesTextHtmlAndSanitizesStyles()
    {
        var blocks = new List<BlockDto>
        {
            new()
            {
                Id = "b1",
                Type = "SECTION",
                Level = 2,
                Text = "मुखडा\u200D",
                Html = "<p>मुखडा\u200C</p>",
                Style = new BlockStyleDto
                {
                    Size = "xl",
                    Bold = true,
                    Color = "Gold",
                    Align = "CENTER"
                }
            },
            new()
            {
                Id = "b2",
                Type = "invalid-type",
                Text = "ओळ",
                Style = new BlockStyleDto
                {
                    Size = "HUGE",
                    Color = "neon",
                    Align = "justify"
                }
            }
        };

        var result = UnicodeTextNormalizer.NormalizeBlocks(blocks);
        Assert.Equal(2, result.Count);

        Assert.Equal("section", result[0].Type);
        Assert.Null(result[0].Level);
        Assert.Contains('\u200D', result[0].Text);
        Assert.Contains('\u200C', result[0].Html!);
        Assert.Equal("XL", result[0].Style.Size);
        Assert.Equal("gold", result[0].Style.Color);
        Assert.Equal("center", result[0].Style.Align);

        Assert.Equal("line", result[1].Type);
        Assert.Equal("L", result[1].Style.Size);
        Assert.Equal("default", result[1].Style.Color);
        Assert.Equal("left", result[1].Style.Align);
    }
}
