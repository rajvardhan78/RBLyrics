using System.Text;
using Sangat.Domain;
using Sangat.Realtime;
using Xunit;

namespace Sangat.UnitTests;

public class AutoCueTests
{
    [Fact]
    public void NormalizeBlocks_NormalizesAndClampsCue()
    {
        var blocks = new List<BlockDto>
        {
            new()
            {
                Id = "b1",
                Type = "line",
                Text = "ओळ",
                Cue = new BlockCueDto
                {
                    Enabled = true,
                    Text = "  e\u0301\u200D\u200C" + new string('अ', 60),
                    LeadBlocks = 9,
                    TtlSeconds = 99
                }
            },
            new()
            {
                Id = "b2",
                Type = "line",
                Text = "ओळ २",
                Cue = new BlockCueDto
                {
                    Enabled = true,
                    Text = "हळू",
                    LeadBlocks = -2,
                    TtlSeconds = 0
                }
            }
        };

        var normalized = UnicodeTextNormalizer.NormalizeBlocks(blocks);

        var cue1 = normalized[0].Cue!;
        Assert.True(cue1.Enabled);
        Assert.Equal(48, cue1.Text.Length);
        Assert.True(cue1.Text.IsNormalized(NormalizationForm.FormC));
        Assert.Contains('\u200D', cue1.Text);
        Assert.Contains('\u200C', cue1.Text);
        Assert.Equal(5, cue1.LeadBlocks);
        Assert.Equal(6, cue1.TtlSeconds);

        var cue2 = normalized[1].Cue!;
        Assert.Equal(0, cue2.LeadBlocks);
        Assert.Equal(6, cue2.TtlSeconds);
    }

    [Fact]
    public void TryTriggerAutoCue_TriggersInLeadWindow_Deduplicates_AndRearmsWhenLeavingWindow()
    {
        var songId = Guid.NewGuid();
        var userId = Guid.NewGuid();
        var state = new ShowRuntimeState
        {
            ShowId = Guid.NewGuid(),
            Snapshot = new ShowSnapshotPayload
            {
                ShowId = Guid.NewGuid(),
                Songs =
                [
                    new SnapshotSongDto
                    {
                        Id = songId,
                        Order = 0,
                        Title = "Song 1",
                        Blocks =
                        [
                            new BlockDto { Id = "b0", Type = "line", Text = "Line 0" },
                            new BlockDto { Id = "b1", Type = "line", Text = "Line 1" },
                            new BlockDto { Id = "sp", Type = "spacer", Text = "" },
                            new BlockDto
                            {
                                Id = "b2",
                                Type = "section",
                                Text = "अंतरा\nदुसरी ओळ",
                                Cue = new BlockCueDto { Enabled = true, Text = "", LeadBlocks = 1, TtlSeconds = 10 }
                            },
                            new BlockDto { Id = "b3", Type = "line", Text = "Line 3" }
                        ]
                    }
                ]
            },
            CurrentSongId = songId,
            CurrentBlockId = "b0"
        };

        var now = DateTimeOffset.UtcNow;

        // At b0: 2 non-spacer blocks before b2 -> out of window (leadBlocks = 1)
        Assert.Null(state.TryTriggerAutoCue(userId, now));

        // Step to b1: 1 non-spacer block before b2 (spacer ignored) -> triggers with fallback text
        state.CurrentBlockId = "b1";
        var triggered1 = state.TryTriggerAutoCue(userId, now);
        Assert.NotNull(triggered1);
        Assert.Equal("Auto Cue", triggered1!.Value.Cue.SenderName);
        Assert.Equal("अंतरा", triggered1.Value.Cue.Text);
        Assert.Equal(TimeSpan.FromSeconds(10), triggered1.Value.Cue.ExpiresAt - triggered1.Value.Cue.SentAt);

        // Step to b2: still in window -> does NOT duplicate
        state.CurrentBlockId = "b2";
        Assert.Null(state.TryTriggerAutoCue(userId, now.AddSeconds(1)));

        // Step forward to b3 (past window) -> re-arms
        state.CurrentBlockId = "b3";
        Assert.Null(state.TryTriggerAutoCue(userId, now.AddSeconds(2)));

        // Return to b1 -> re-triggers!
        state.CurrentBlockId = "b1";
        var triggered2 = state.TryTriggerAutoCue(userId, now.AddSeconds(3));
        Assert.NotNull(triggered2);
        Assert.Equal("अंतरा", triggered2!.Value.Cue.Text);
    }
}
