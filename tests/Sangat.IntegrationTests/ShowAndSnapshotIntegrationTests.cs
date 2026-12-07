using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.SignalR.Client;
using Sangat.Api.Endpoints;
using Sangat.Domain;
using Sangat.Infrastructure;
using Sangat.Realtime;
using Xunit;

namespace Sangat.IntegrationTests;

public class ShowAndSnapshotIntegrationTests
{
    [Fact]
    public async Task ShowLifecycle_NfcVersionsPublishBundleAndLiveEditLock_Works()
    {
        await using var factory = new SangatTestFactory();
        using var anonClient = factory.CreateClient();
        var adminAuth = await factory.DevLoginAsync(anonClient, "admin2@ritualbox.test", "Admin2");
        using var adminClient = factory.CreateAuthorizedClient(adminAuth.AccessToken);

        var groupResp = await adminClient.PostAsJsonAsync("/api/groups", new { name = "RitualBox Live" });
        groupResp.EnsureSuccessStatusCode();
        var group = (await groupResp.Content.ReadFromJsonAsync<GroupDto>())!;

        var showResp = await adminClient.PostAsJsonAsync($"/api/groups/{group.Id}/shows", new { title = "मुख्य कार्यक्रम", sessionMode = "lan" });
        showResp.EnsureSuccessStatusCode();
        var show = (await showResp.Content.ReadFromJsonAsync<ShowDto>())!;

        // Add two songs and reorder
        var song1Resp = await adminClient.PostAsJsonAsync($"/api/shows/{show.Id}/songs", new
        {
            title = "गाणे १",
            content = new[]
            {
                new BlockDto
                {
                    Id = "b1",
                    Type = "section",
                    Text = "मुखडा",
                    Style = new BlockStyleDto { Size = "L", Bold = true, Color = "gold", Align = "center" }
                }
            }
        });
        song1Resp.EnsureSuccessStatusCode();
        var song1 = (await song1Resp.Content.ReadFromJsonAsync<SongDto>())!;

        var song2Resp = await adminClient.PostAsJsonAsync($"/api/shows/{show.Id}/songs", new
        {
            title = "गाणे २",
            content = new[]
            {
                new BlockDto
                {
                    Id = "b2",
                    Type = "line",
                    Text = "ओळ १",
                    Style = new BlockStyleDto { Size = "XL", Bold = false, Color = "default", Align = "left" }
                }
            }
        });
        song2Resp.EnsureSuccessStatusCode();
        var song2 = (await song2Resp.Content.ReadFromJsonAsync<SongDto>())!;

        var reorderResp = await adminClient.PutAsJsonAsync(
            $"/api/shows/{show.Id}/songs/reorder",
            new { songIds = new[] { song2.Id, song1.Id } });
        reorderResp.EnsureSuccessStatusCode();
        var reordered = await reorderResp.Content.ReadFromJsonAsync<List<SongDto>>();
        Assert.Equal(song2.Id, reordered![0].Id);
        Assert.Equal(song1.Id, reordered[1].Id);

        // Patch song1 with decomposed text + ZWJ/ZWNJ + Devanagari conjuncts
        var decomposedAndJoiners = "e\u0301 \u200D\u200Cक्ष ज्ञ श्र द्ध त्र ड्ड ऱ्ह ऑ ॐ";
        var patchResp = await adminClient.PatchAsJsonAsync($"/api/songs/{song1.Id}", new
        {
            content = new[]
            {
                new BlockDto
                {
                    Id = "b1",
                    Type = "line",
                    Text = decomposedAndJoiners,
                    Style = new BlockStyleDto { Size = "XXL", Bold = true, Color = "amber", Align = "center" }
                }
            }
        });
        patchResp.EnsureSuccessStatusCode();
        var patched = (await patchResp.Content.ReadFromJsonAsync<SongDto>())!;
        Assert.Equal(2, patched.Version);
        Assert.Contains('\u200D', patched.Content[0].Text);
        Assert.Contains('\u200C', patched.Content[0].Text);
        Assert.Contains("ऱ्ह", patched.Content[0].Text);

        // Verify versions & restore v1
        var versionsResp = await adminClient.GetAsync($"/api/songs/{song1.Id}/versions");
        versionsResp.EnsureSuccessStatusCode();
        var versions = (await versionsResp.Content.ReadFromJsonAsync<List<SongVersionDto>>())!;
        Assert.Equal(2, versions.Count);
        var v1 = versions.Single(v => v.Version == 1);

        var restoreResp = await adminClient.PostAsync($"/api/songs/{song1.Id}/versions/{v1.Id}/restore", null);
        restoreResp.EnsureSuccessStatusCode();
        var restored = (await restoreResp.Content.ReadFromJsonAsync<SongDto>())!;
        Assert.Equal(3, restored.Version);
        Assert.Equal("मुखडा", restored.Content[0].Text);

        // Publish show
        var publishResp = await adminClient.PostAsync($"/api/shows/{show.Id}/publish", null);
        publishResp.EnsureSuccessStatusCode();
        var published = (await publishResp.Content.ReadFromJsonAsync<PublishShowResponse>())!;
        Assert.Equal(1, published.ContentVersion);
        Assert.Equal(2, published.PublishedContent.Songs.Count);

        // Snapshot + ShowPass + Bundle
        var snapshotResp = await adminClient.GetAsync($"/api/shows/{show.Id}/snapshot?deviceId={adminAuth.DeviceId}");
        snapshotResp.EnsureSuccessStatusCode();
        var snapshotData = (await snapshotResp.Content.ReadFromJsonAsync<SnapshotResponse>())!;
        Assert.Equal(1, snapshotData.Snapshot.ContentVersion);
        Assert.False(string.IsNullOrWhiteSpace(snapshotData.ShowPass.Token));

        var bundleResp = await adminClient.GetAsync($"/api/shows/{show.Id}/bundle");
        bundleResp.EnsureSuccessStatusCode();
        var bundle = (await bundleResp.Content.ReadFromJsonAsync<SangatBundleDto>())!;
        Assert.Equal("ES256", bundle.VerificationKey.Algorithm);
        Assert.Single(bundle.Allowlist);

        // Verify ShowPass offline against bundle verification key
        var verifiedPass = ShowPassService.VerifyShowPass(
            snapshotData.ShowPass.Token,
            bundle.VerificationKey.PublicKeyPem,
            show.Id);
        Assert.NotNull(verifiedPass);
        Assert.Equal(adminAuth.User.Id, verifiedPass!.UserId);

        // Start Show via SignalR -> Live Edit Lock rejects all content edits with 409 Conflict
        await using var hub = factory.CreateHubConnection(adminAuth.AccessToken);
        await hub.StartAsync();
        await hub.InvokeAsync("JoinShow", new JoinShowRequest(show.Id, adminAuth.DeviceId));
        await hub.InvokeAsync("StartShow", new StartShowRequest(show.Id, "start-1"));

        var editWhileLive = await adminClient.PatchAsJsonAsync($"/api/songs/{song1.Id}", new { title = "Blocked" });
        Assert.Equal(HttpStatusCode.Conflict, editWhileLive.StatusCode);

        var addSongWhileLive = await adminClient.PostAsJsonAsync($"/api/shows/{show.Id}/songs", new { title = "Blocked" });
        Assert.Equal(HttpStatusCode.Conflict, addSongWhileLive.StatusCode);

        var reorderWhileLive = await adminClient.PutAsJsonAsync($"/api/shows/{show.Id}/songs/reorder", new { songIds = new[] { song1.Id, song2.Id } });
        Assert.Equal(HttpStatusCode.Conflict, reorderWhileLive.StatusCode);

        var publishWhileLive = await adminClient.PostAsync($"/api/shows/{show.Id}/publish", null);
        Assert.Equal(HttpStatusCode.Conflict, publishWhileLive.StatusCode);
    }
}
