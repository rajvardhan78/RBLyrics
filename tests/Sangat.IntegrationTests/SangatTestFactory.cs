using System.Net.Http.Headers;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.Extensions.Configuration;
using Sangat.Api.Endpoints;

namespace Sangat.IntegrationTests;

public sealed class SangatTestFactory : WebApplicationFactory<Program>
{
    private readonly string _dbPath = Path.Combine(Path.GetTempPath(), $"sangat_test_{Guid.NewGuid():N}.db");

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Development");
        builder.UseSetting("Database:Provider", "Sqlite");
        builder.UseSetting("ConnectionStrings:DefaultConnection", $"Data Source={_dbPath}");
        builder.UseSetting("Auth:AllowDevLogin", "true");
        builder.UseSetting("Auth:GoogleClientId", "");
        builder.UseSetting("Auth:DevAdminPassword", "gemsbhaat");
    }

    public async Task<AuthResponse> DevLoginAsync(
        HttpClient client,
        string email,
        string name,
        Guid? deviceId = null,
        string deviceName = "TestDevice")
    {
        var resp = await client.PostAsJsonAsync("/api/auth/dev-login", new
        {
            email,
            name,
            deviceId,
            deviceName,
            platform = "web",
            appVersion = "1.0.0"
        });
        resp.EnsureSuccessStatusCode();
        return (await resp.Content.ReadFromJsonAsync<AuthResponse>())!;
    }

    public HttpClient CreateAuthorizedClient(string accessToken)
    {
        var client = CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
        return client;
    }

    public HubConnection CreateHubConnection(string accessToken)
    {
        var baseUrl = Server.BaseAddress.ToString().TrimEnd('/');
        return new HubConnectionBuilder()
            .WithUrl($"{baseUrl}/hubs/show?access_token={Uri.EscapeDataString(accessToken)}", options =>
            {
                options.HttpMessageHandlerFactory = _ => Server.CreateHandler();
            })
            .Build();
    }

    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);
        if (disposing)
        {
            try
            {
                if (File.Exists(_dbPath)) File.Delete(_dbPath);
            }
            catch
            {
                // Ignore temp file lock during teardown
            }
        }
    }
}
