using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.SignalR;
using Microsoft.AspNetCore.SignalR.Client;
using Sangat.Api.Endpoints;
using Sangat.Domain;
using Sangat.Realtime;
using Xunit;

namespace Sangat.IntegrationTests;

public class AuthAndGroupIntegrationTests
{
    [Fact]
    public async Task AuthFlow_DevLoginRefreshRotateAndDeleteMe_Works()
    {
        await using var factory = new SangatTestFactory();
        using var client = factory.CreateClient();

        var login = await factory.DevLoginAsync(client, "raj@ritualbox.test", "Raj");
        Assert.False(string.IsNullOrWhiteSpace(login.AccessToken));
        Assert.False(string.IsNullOrWhiteSpace(login.RefreshToken));

        using var authed = factory.CreateAuthorizedClient(login.AccessToken);
        var meResp = await authed.GetAsync("/api/auth/me");
        meResp.EnsureSuccessStatusCode();
        var me = await meResp.Content.ReadFromJsonAsync<UserDto>();
        Assert.Equal("raj@ritualbox.test", me!.Email);

        // Rotate refresh token
        var refreshResp = await client.PostAsJsonAsync("/api/auth/refresh", new { refreshToken = login.RefreshToken });
        refreshResp.EnsureSuccessStatusCode();
        var rotated = await refreshResp.Content.ReadFromJsonAsync<AuthResponse>();
        Assert.NotEqual(login.RefreshToken, rotated!.RefreshToken);

        // Old refresh token cannot be reused
        var reuseResp = await client.PostAsJsonAsync("/api/auth/refresh", new { refreshToken = login.RefreshToken });
        Assert.Equal(HttpStatusCode.Unauthorized, reuseResp.StatusCode);

        // Delete account
        using var authed2 = factory.CreateAuthorizedClient(rotated.AccessToken);
        var deleteResp = await authed2.DeleteAsync("/api/auth/me");
        Assert.Equal(HttpStatusCode.NoContent, deleteResp.StatusCode);

        var meAfterDelete = await authed2.GetAsync("/api/auth/me");
        Assert.Equal(HttpStatusCode.Unauthorized, meAfterDelete.StatusCode);
    }

    [Fact]
    public async Task AuthFlow_NameOnlyAndPasswordProtectedDevAdminLogin_WorksWithoutEmail()
    {
        await using var factory = new SangatTestFactory();
        using var client = factory.CreateClient();

        // Password-protected Dev Admin
        var adminResp = await client.PostAsJsonAsync("/api/auth/dev-admin", new { password = "gemsbhaat", deviceName = "Admin Laptop" });
        adminResp.EnsureSuccessStatusCode();
        var adminAuth = await adminResp.Content.ReadFromJsonAsync<AuthResponse>();
        Assert.Equal("dev-raj-admin", adminAuth!.User.GoogleSub);
        Assert.Equal("Raj (Dev Admin)", adminAuth.User.Name);

        // Name-only login (English)
        var meeraResp1 = await client.PostAsJsonAsync("/api/auth/name-login", new { name = "Meera", deviceName = "Meera Tab" });
        meeraResp1.EnsureSuccessStatusCode();
        var meera1 = await meeraResp1.Content.ReadFromJsonAsync<AuthResponse>();
        Assert.Equal("Meera", meera1!.User.Name);
        Assert.Equal("meera@sangat.local", meera1.User.Email);

        // Re-login with same name resolves same user
        var meeraResp2 = await client.PostAsJsonAsync("/api/auth/name-login", new { name = "Meera" });
        meeraResp2.EnsureSuccessStatusCode();
        var meera2 = await meeraResp2.Content.ReadFromJsonAsync<AuthResponse>();
        Assert.Equal(meera1.User.Id, meera2!.User.Id);

        // Name-only login (Devanagari) & dev-login without email
        var devanagariResp = await client.PostAsJsonAsync("/api/auth/name-login", new { name = "मीरा" });
        devanagariResp.EnsureSuccessStatusCode();
        var devanagari = await devanagariResp.Content.ReadFromJsonAsync<AuthResponse>();
        Assert.Equal("मीरा", devanagari!.User.Name);
        Assert.EndsWith("@sangat.local", devanagari.User.Email);

        var devNoEmailResp = await client.PostAsJsonAsync("/api/auth/dev-login", new { name = "Kiran" });
        devNoEmailResp.EnsureSuccessStatusCode();
        var kiran = await devNoEmailResp.Content.ReadFromJsonAsync<AuthResponse>();
        Assert.Equal("kiran@sangat.local", kiran!.User.Email);
    }

    [Fact]
    public async Task GroupJoinApproveRoleRotateAndRemoveDisconnectsSignalR()
    {
        await using var factory = new SangatTestFactory();
        using var anonClient = factory.CreateClient();

        var adminAuth = await factory.DevLoginAsync(anonClient, "admin@ritualbox.test", "Admin");
        var singerAuth = await factory.DevLoginAsync(anonClient, "singer@ritualbox.test", "Singer");

        using var adminClient = factory.CreateAuthorizedClient(adminAuth.AccessToken);
        using var singerClient = factory.CreateAuthorizedClient(singerAuth.AccessToken);

        // Create group
        var createGroupResp = await adminClient.PostAsJsonAsync("/api/groups", new { name = "RitualBox" });
        createGroupResp.EnsureSuccessStatusCode();
        var group = (await createGroupResp.Content.ReadFromJsonAsync<GroupDto>())!;
        Assert.Equal(10, group.JoinCode!.Length);
        Assert.Matches("^[a-z2-9]{3}-[a-z2-9]{4}-[a-z2-9]{3}$", group.FormattedJoinCode!);

        // Singer joins with formatted code -> Pending
        var joinResp = await singerClient.PostAsJsonAsync("/api/groups/join", new { joinCode = group.FormattedJoinCode });
        joinResp.EnsureSuccessStatusCode();
        var joinJson = await joinResp.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("pending", joinJson.GetProperty("status").GetString());

        // Singer cannot access group detail while pending
        var detailBeforeApprove = await singerClient.GetAsync($"/api/groups/{group.Id}");
        Assert.Equal(HttpStatusCode.Forbidden, detailBeforeApprove.StatusCode);

        // Admin approves singer
        var approveResp = await adminClient.PostAsJsonAsync(
            $"/api/groups/{group.Id}/members/{singerAuth.User.Id}/approve",
            new { role = "singer" });
        approveResp.EnsureSuccessStatusCode();

        // Admin changes role to editor and rotates code
        var roleResp = await adminClient.PatchAsJsonAsync(
            $"/api/groups/{group.Id}/members/{singerAuth.User.Id}/role",
            new { role = "editor" });
        roleResp.EnsureSuccessStatusCode();
        var updatedMember = await roleResp.Content.ReadFromJsonAsync<GroupMemberDto>();
        Assert.Equal("editor", updatedMember!.Role);

        var rotateResp = await adminClient.PostAsync($"/api/groups/{group.Id}/rotate-code", null);
        rotateResp.EnsureSuccessStatusCode();
        var rotatedJson = await rotateResp.Content.ReadFromJsonAsync<JsonElement>();
        Assert.NotEqual(group.JoinCode, rotatedJson.GetProperty("joinCode").GetString());

        // Create & publish a show so singer can connect via SignalR
        var showResp = await adminClient.PostAsJsonAsync($"/api/groups/{group.Id}/shows", new { title = "Evening Abhang" });
        showResp.EnsureSuccessStatusCode();
        var show = (await showResp.Content.ReadFromJsonAsync<ShowDto>())!;

        await using var singerHub = factory.CreateHubConnection(singerAuth.AccessToken);
        var revokedTcs = new TaskCompletionSource<AccessRevokedEvent>(TaskCreationOptions.RunContinuationsAsynchronously);
        singerHub.On<AccessRevokedEvent>("AccessRevoked", ev => revokedTcs.TrySetResult(ev));
        await singerHub.StartAsync();
        await singerHub.InvokeAsync("JoinShow", new JoinShowRequest(show.Id, singerAuth.DeviceId, "Singer iPad", "web", "1.0.0"));

        // Admin removes member -> triggers AccessRevoked on SignalR and rejects future JoinShow
        var removeResp = await adminClient.DeleteAsync($"/api/groups/{group.Id}/members/{singerAuth.User.Id}");
        Assert.Equal(HttpStatusCode.NoContent, removeResp.StatusCode);

        var revokedEvent = await revokedTcs.Task.WaitAsync(TimeSpan.FromSeconds(5));
        Assert.Equal(group.Id, revokedEvent.GroupId);

        await Assert.ThrowsAsync<HubException>(() =>
            singerHub.InvokeAsync("JoinShow", new JoinShowRequest(show.Id, singerAuth.DeviceId, "Singer iPad", "web", "1.0.0")));
    }

    [Fact]
    public async Task GroupJoin_EnforcesRateLimitOf5PerMinute()
    {
        await using var factory = new SangatTestFactory();
        using var anonClient = factory.CreateClient();
        var userAuth = await factory.DevLoginAsync(anonClient, "ratelimit@ritualbox.test", "Tester");
        using var client = factory.CreateAuthorizedClient(userAuth.AccessToken);

        for (var i = 0; i < 5; i++)
        {
            var resp = await client.PostAsJsonAsync("/api/groups/join", new { joinCode = "abcdefghjk" });
            Assert.Equal(HttpStatusCode.NotFound, resp.StatusCode);
        }

        var sixthResp = await client.PostAsJsonAsync("/api/groups/join", new { joinCode = "abcdefghjk" });
        Assert.Equal(HttpStatusCode.TooManyRequests, sixthResp.StatusCode);
    }
}
