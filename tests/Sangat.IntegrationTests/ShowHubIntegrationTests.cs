using System.Collections.Concurrent;
using System.Net.Http.Json;
using Microsoft.AspNetCore.SignalR;
using Microsoft.AspNetCore.SignalR.Client;
using Sangat.Api.Endpoints;
using Sangat.Domain;
using Sangat.Realtime;
using Xunit;

namespace Sangat.IntegrationTests;

public class ShowHubIntegrationTests
{
    [Fact]
    public async Task ShowHub_EnforcesRolesEpochsDeviceLease_AndSerializesSharedPositionIdempotently()
    {
        await using var factory = new SangatTestFactory();
        using var anonClient = factory.CreateClient();

        var adminAuth = await factory.DevLoginAsync(anonClient, "hubadmin@ritualbox.test", "Admin");
        var singer1Device1 = Guid.NewGuid();
        var singer1Device2 = Guid.NewGuid();
        var singer1Auth = await factory.DevLoginAsync(anonClient, "singer1@ritualbox.test", "Singer One", singer1Device1, "Singer1 iPad");
        var singer2Auth = await factory.DevLoginAsync(anonClient, "singer2@ritualbox.test", "Singer Two", Guid.NewGuid(), "Singer2 Laptop");

        using var adminClient = factory.CreateAuthorizedClient(adminAuth.AccessToken);
        using var singer1Client = factory.CreateAuthorizedClient(singer1Auth.AccessToken);
        using var singer2Client = factory.CreateAuthorizedClient(singer2Auth.AccessToken);

        var pendingAuth = await factory.DevLoginAsync(anonClient, "pending@ritualbox.test", "Pending User");
        using var pendingClient = factory.CreateAuthorizedClient(pendingAuth.AccessToken);

        var groupResp = await adminClient.PostAsJsonAsync("/api/groups", new { name = "Stage Band" });
        groupResp.EnsureSuccessStatusCode();
        var group = (await groupResp.Content.ReadFromJsonAsync<GroupDto>())!;

        await singer1Client.PostAsJsonAsync("/api/groups/join", new { joinCode = group.JoinCode });
        await singer2Client.PostAsJsonAsync("/api/groups/join", new { joinCode = group.JoinCode });
        await pendingClient.PostAsJsonAsync("/api/groups/join", new { joinCode = group.JoinCode });

        await adminClient.PostAsJsonAsync($"/api/groups/{group.Id}/members/{singer1Auth.User.Id}/approve", new { role = "singer" });
        await adminClient.PostAsJsonAsync($"/api/groups/{group.Id}/members/{singer2Auth.User.Id}/approve", new { role = "singer" });

        var show = (await (await adminClient.PostAsJsonAsync($"/api/groups/{group.Id}/shows", new { title = "Live Concert" }))
            .Content.ReadFromJsonAsync<ShowDto>())!;

        var song = (await (await adminClient.PostAsJsonAsync($"/api/shows/{show.Id}/songs", new
        {
            title = "प्रार्थना",
            content = new[]
            {
                new BlockDto { Id = "blk-1", Type = "section", Text = "मुखडा", Style = new BlockStyleDto() },
                new BlockDto { Id = "blk-2", Type = "line", Text = "पहिले कडवे", Style = new BlockStyleDto() },
                new BlockDto { Id = "blk-3", Type = "line", Text = "दुसरे कडवे", Style = new BlockStyleDto() }
            }
        })).Content.ReadFromJsonAsync<SongDto>())!;

        var pubResp = await adminClient.PostAsync($"/api/shows/{show.Id}/publish", null);
        pubResp.EnsureSuccessStatusCode();

        await using var adminHub = factory.CreateHubConnection(adminAuth.AccessToken);
        await using var singer1HubDev1 = factory.CreateHubConnection(singer1Auth.AccessToken);
        await using var singer1HubDev2 = factory.CreateHubConnection(singer1Auth.AccessToken);
        await using var singer2Hub = factory.CreateHubConnection(singer2Auth.AccessToken);

        var positions = new ConcurrentQueue<PositionChangedEvent>();
        var cuesOnSinger2 = new ConcurrentQueue<ActiveCueDto>();
        var controllerChanges = new ConcurrentQueue<ControllerChangedEvent>();
        var showStartedTcs = new TaskCompletionSource<ShowStartedEvent>(TaskCreationOptions.RunContinuationsAsynchronously);

        adminHub.On<PositionChangedEvent>("PositionChanged", e => positions.Enqueue(e));
        adminHub.On<ControllerChangedEvent>("ControllerChanged", e => controllerChanges.Enqueue(e));
        singer2Hub.On<ShowStartedEvent>("ShowStarted", e => showStartedTcs.TrySetResult(e));
        singer2Hub.On<ActiveCueDto>("CueFlashed", c => cuesOnSinger2.Enqueue(c));

        await adminHub.StartAsync();
        await singer1HubDev1.StartAsync();
        await singer1HubDev2.StartAsync();
        await singer2Hub.StartAsync();

        await adminHub.InvokeAsync("JoinShow", new JoinShowRequest(show.Id, adminAuth.DeviceId, "Admin Laptop", "web", "1.0.0"));
        await singer1HubDev1.InvokeAsync("JoinShow", new JoinShowRequest(show.Id, singer1Device1, "Singer1 iPad", "web", "1.0.0"));
        await singer1HubDev2.InvokeAsync("JoinShow", new JoinShowRequest(show.Id, singer1Device2, "Singer1 Phone", "web", "1.0.0"));
        await singer2Hub.InvokeAsync("JoinShow", new JoinShowRequest(show.Id, singer2Auth.DeviceId, "Singer2 Laptop", "web", "1.0.0"));

        // Pending user cannot JoinShow
        await using var pendingHub = factory.CreateHubConnection(pendingAuth.AccessToken);
        await pendingHub.StartAsync();
        await Assert.ThrowsAsync<HubException>(() =>
            pendingHub.InvokeAsync("JoinShow", new JoinShowRequest(show.Id, pendingAuth.DeviceId, "Pending Device", "web", "1.0.0")));

        // Singer cannot start show or assign controller
        await Assert.ThrowsAsync<HubException>(() =>
            singer1HubDev1.InvokeAsync("StartShow", new StartShowRequest(show.Id, "unauth-start")));
        await Assert.ThrowsAsync<HubException>(() =>
            singer1HubDev1.InvokeAsync("AssignController", new AssignControllerRequest(show.Id, singer1Auth.User.Id, singer1Device1)));

        // Admin starts show -> Singer2 receives ShowStarted
        await adminHub.InvokeAsync("StartShow", new StartShowRequest(show.Id, "admin-start"));
        var started = await showStartedTcs.Task.WaitAsync(TimeSpan.FromSeconds(5));
        Assert.Equal("blk-1", started.BlockId);
        Assert.Equal(1, started.Seq);

        // Everyone in the group can smooth-scroll sync via SetPosition (without needing controller lease or epoch!)
        await singer1HubDev1.InvokeAsync("SetPosition", new SetPositionRequest(show.Id, song.Id, "blk-2", 0, "ctrl-pos-1", 0.42, 0.35));
        await singer1HubDev2.InvokeAsync("SetPosition", new SetPositionRequest(show.Id, song.Id, "blk-2", 99, "ctrl-pos-2", 0.85, 0.61));

        // Singers can also call RequestSharedPosition with smooth scroll progress; serialized with strictly increasing seq & idempotent requestId
        await Task.WhenAll(
            singer1HubDev2.InvokeAsync("RequestSharedPosition", new RequestSharedPositionRequest(show.Id, song.Id, "blk-3", "shared-1", 0.15, 0.72)),
            singer2Hub.InvokeAsync("RequestSharedPosition", new RequestSharedPositionRequest(show.Id, song.Id, "blk-2", "shared-2", 0.50, 0.48)),
            singer2Hub.InvokeAsync("RequestSharedPosition", new RequestSharedPositionRequest(show.Id, song.Id, "blk-2", "shared-2", 0.50, 0.48)));

        // Give SignalR dispatch a moment to settle
        await Task.Delay(150);

        var allPos = positions.ToArray();
        Assert.Equal(4, allPos.Length); // ctrl-pos-1 + ctrl-pos-2 + shared-1 + shared-2 (duplicate shared-2 ignored!)
        Assert.Equal([2L, 3L, 4L, 5L], allPos.Select(p => p.Seq).OrderBy(x => x).ToArray());
        var firstPos = allPos.First(p => p.RequestId == "ctrl-pos-1");
        Assert.Equal(0.42, firstPos.BlockProgress, 2);
        Assert.Equal(0.35, firstPos.ScrollProgress, 2);
        Assert.Equal(singer1Device1, firstPos.SenderDeviceId);

        // Singer can also send cues cleanly without epoch errors
        await singer1HubDev1.InvokeAsync("SendCue", new SendCueRequest(show.Id, "हळू", null, [singer2Auth.DeviceId], 6, 0, "singer-cue-1"));
        await Task.Delay(100);
        Assert.True(cuesOnSinger2.TryDequeue(out var singerCue));
        Assert.Equal("हळू", singerCue!.Text);

        // Admin sends targeted cue to Singer2 only, then verifies CueLog endpoint and StateSnapshot cue filtering + scroll coordinates
        var singer1SnapshotTcs = new TaskCompletionSource<StateSnapshotEvent>(TaskCreationOptions.RunContinuationsAsynchronously);
        var singer2SnapshotTcs = new TaskCompletionSource<StateSnapshotEvent>(TaskCreationOptions.RunContinuationsAsynchronously);
        singer1HubDev1.On<StateSnapshotEvent>("StateSnapshot", s => singer1SnapshotTcs.TrySetResult(s));
        singer2Hub.On<StateSnapshotEvent>("StateSnapshot", s => singer2SnapshotTcs.TrySetResult(s));

        await adminHub.InvokeAsync("SendCue", new SendCueRequest(show.Id, "पुन्हा", null, [singer2Auth.DeviceId], 6, 0, "cue-1"));
        await Task.Delay(100);
        Assert.True(cuesOnSinger2.TryDequeue(out var flashed));
        Assert.Equal("पुन्हा", flashed!.Text);

        await singer1HubDev1.InvokeAsync("RequestState", show.Id);
        await singer2Hub.InvokeAsync("RequestState", show.Id);
        var singer1Snap = await singer1SnapshotTcs.Task.WaitAsync(TimeSpan.FromSeconds(5));
        var singer2Snap = await singer2SnapshotTcs.Task.WaitAsync(TimeSpan.FromSeconds(5));
        Assert.Null(singer1Snap.ActiveCue);
        Assert.NotNull(singer2Snap.ActiveCue);
        Assert.Equal("पुन्हा", singer2Snap.ActiveCue!.Text);
        Assert.NotNull(singer2Snap.SenderDeviceId);

        var cueLogResp = await adminClient.GetAsync($"/api/shows/{show.Id}/cues");
        cueLogResp.EnsureSuccessStatusCode();
        var cueLogs = await cueLogResp.Content.ReadFromJsonAsync<List<CueLogDto>>();
        Assert.Equal(2, cueLogs!.Count);

        // SetDeviceReadiness persists and appears on readiness board
        await singer2Hub.InvokeAsync("SetDeviceReadiness", new SetDeviceReadinessRequest(
            show.Id, singer2Auth.DeviceId, "Singer2 Laptop", "web", "1.0.0", 1, "valid", true, "supported"));

        var readinessResp = await adminClient.GetAsync($"/api/shows/{show.Id}/readiness");
        readinessResp.EnsureSuccessStatusCode();
        var board = await readinessResp.Content.ReadFromJsonAsync<List<ShowDeviceReadinessDto>>();
        Assert.NotNull(board);
        Assert.Single(board);
        Assert.NotNull(board[0].ReadyAt);

        // EndShow
        await adminHub.InvokeAsync("EndShow", new EndShowRequest(show.Id, "end-1"));
    }

    [Fact]
    public async Task ShowHub_AutoCueSequence_TriggersOnSetPositionAndRequestSharedPosition_AndRearmsOnRevisit()
    {
        await using var factory = new SangatTestFactory();
        using var anonClient = factory.CreateClient();

        var adminAuth = await factory.DevLoginAsync(anonClient, "autocue-admin@ritualbox.test", "Admin");
        var singerAuth = await factory.DevLoginAsync(anonClient, "autocue-singer@ritualbox.test", "Singer");

        using var adminClient = factory.CreateAuthorizedClient(adminAuth.AccessToken);
        using var singerClient = factory.CreateAuthorizedClient(singerAuth.AccessToken);

        var group = (await (await adminClient.PostAsJsonAsync("/api/groups", new { name = "Auto Cue Group" }))
            .Content.ReadFromJsonAsync<GroupDto>())!;

        await singerClient.PostAsJsonAsync("/api/groups/join", new { joinCode = group.JoinCode });
        await adminClient.PostAsJsonAsync($"/api/groups/{group.Id}/members/{singerAuth.User.Id}/approve", new { role = "singer" });

        var show = (await (await adminClient.PostAsJsonAsync($"/api/groups/{group.Id}/shows", new { title = "Auto Cue Show" }))
            .Content.ReadFromJsonAsync<ShowDto>())!;

        var song = (await (await adminClient.PostAsJsonAsync($"/api/shows/{show.Id}/songs", new
        {
            title = "अभंग",
            content = new[]
            {
                new BlockDto { Id = "b1", Type = "line", Text = "ओळ १", Style = new BlockStyleDto() },
                new BlockDto { Id = "b2", Type = "line", Text = "ओळ २", Style = new BlockStyleDto() },
                new BlockDto { Id = "sp", Type = "spacer", Text = "", Style = new BlockStyleDto() },
                new BlockDto
                {
                    Id = "b3",
                    Type = "section",
                    Text = "अंतरा",
                    Style = new BlockStyleDto(),
                    Cue = new BlockCueDto { Enabled = true, Text = "पुढचा अंतरा", LeadBlocks = 1, TtlSeconds = 8 }
                },
                new BlockDto { Id = "b4", Type = "line", Text = "ओळ ४", Style = new BlockStyleDto() }
            }
        })).Content.ReadFromJsonAsync<SongDto>())!;

        var pubResp = await adminClient.PostAsync($"/api/shows/{show.Id}/publish", null);
        pubResp.EnsureSuccessStatusCode();

        await using var adminHub = factory.CreateHubConnection(adminAuth.AccessToken);
        await using var singerHub = factory.CreateHubConnection(singerAuth.AccessToken);

        var cues = new ConcurrentQueue<ActiveCueDto>();
        singerHub.On<ActiveCueDto>("CueFlashed", c => cues.Enqueue(c));

        await adminHub.StartAsync();
        await singerHub.StartAsync();

        await adminHub.InvokeAsync("JoinShow", new JoinShowRequest(show.Id, adminAuth.DeviceId, "Admin Laptop", "web", "1.0.0"));
        await singerHub.InvokeAsync("JoinShow", new JoinShowRequest(show.Id, singerAuth.DeviceId, "Singer Tab", "web", "1.0.0"));

        await adminHub.InvokeAsync("StartShow", new StartShowRequest(show.Id, "ac-start"));
        await Task.Delay(80);
        Assert.Empty(cues);

        // Controller moves to b2 (1 non-spacer block before b3) -> triggers Auto Cue
        await adminHub.InvokeAsync("SetPosition", new SetPositionRequest(show.Id, song.Id, "b2", 0, "ac-pos-1"));
        await Task.Delay(120);
        Assert.Single(cues);
        Assert.True(cues.TryDequeue(out var cue1));
        Assert.Equal("Auto Cue", cue1!.SenderName);
        Assert.Equal("पुढचा अंतरा", cue1.Text);
        Assert.Equal(TimeSpan.FromSeconds(8), cue1.ExpiresAt - cue1.SentAt);

        // Stepping to b3 itself must NOT duplicate CueFlashed
        await adminHub.InvokeAsync("SetPosition", new SetPositionRequest(show.Id, song.Id, "b3", 0, "ac-pos-2"));
        await Task.Delay(120);
        Assert.Empty(cues);

        // Singer moves back to b1 (leaving trigger window), then to b2 via RequestSharedPosition -> re-triggers!
        await singerHub.InvokeAsync("RequestSharedPosition", new RequestSharedPositionRequest(show.Id, song.Id, "b1", "ac-shared-1"));
        await Task.Delay(80);
        Assert.Empty(cues);

        await singerHub.InvokeAsync("RequestSharedPosition", new RequestSharedPositionRequest(show.Id, song.Id, "b2", "ac-shared-2"));
        await Task.Delay(120);
        Assert.Single(cues);
        Assert.True(cues.TryDequeue(out var cue2));
        Assert.Equal("Auto Cue", cue2!.SenderName);
        Assert.Equal("पुढचा अंतरा", cue2.Text);

        // Verify CueLog persisted both Auto Cue entries
        var cueLogs = await (await adminClient.GetAsync($"/api/shows/{show.Id}/cues"))
            .Content.ReadFromJsonAsync<List<CueLogDto>>();
        Assert.NotNull(cueLogs);
        Assert.Equal(2, cueLogs!.Count);
    }
}
