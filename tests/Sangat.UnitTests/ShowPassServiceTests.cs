using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Sangat.Domain;
using Sangat.Infrastructure;
using Xunit;

namespace Sangat.UnitTests;

public class ShowPassServiceTests
{
    [Fact]
    public async Task IssueAndVerifyShowPass_RoundTripsEcdsaToken()
    {
        var options = new DbContextOptionsBuilder<SangatDbContext>()
            .UseSqlite("Data Source=:memory:")
            .Options;

        await using var db = new SangatDbContext(options);
        await db.Database.OpenConnectionAsync();
        await db.Database.EnsureCreatedAsync();

        var service = new ShowPassService(Options.Create(new AuthOptions { ShowPassHours = 48 }));
        var user = new User { Id = Guid.NewGuid(), Name = "आनंद", Email = "anand@example.com", GoogleSub = "dev:anand" };
        var showId = Guid.NewGuid();
        var deviceId = Guid.NewGuid();

        var (_, publicPem) = await service.GetOrCreateKeyPairAsync(db);

        for (var i = 0; i < 5; i++)
        {
            var pass = await service.IssueShowPassAsync(db, showId, user, deviceId, GroupRole.Singer, 3);
            var verified = ShowPassService.VerifyShowPass(pass.Token, publicPem, showId);
            Assert.NotNull(verified);
            Assert.Equal(showId, verified!.ShowId);
            Assert.Equal(user.Id, verified.UserId);
            Assert.Equal(deviceId, verified.DeviceId);
            Assert.Equal(GroupRole.Singer, verified.Role);
            Assert.Equal(3, verified.ContentVersion);

            if (i == 0)
            {
                // Wrong show ID must be rejected
                Assert.Null(ShowPassService.VerifyShowPass(pass.Token, publicPem, Guid.NewGuid()));
                // Tampered token must be rejected
                Assert.Null(ShowPassService.VerifyShowPass(pass.Token + "x", publicPem, showId));
            }
        }
    }
}
