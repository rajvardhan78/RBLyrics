using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;
using Sangat.Domain;

namespace Sangat.Infrastructure;

public sealed class SangatDbContext : DbContext
{
    public SangatDbContext(DbContextOptions<SangatDbContext> options) : base(options) { }

    public DbSet<User> Users => Set<User>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
    public DbSet<Group> Groups => Set<Group>();
    public DbSet<Membership> Memberships => Set<Membership>();
    public DbSet<Show> Shows => Set<Show>();
    public DbSet<Song> Songs => Set<Song>();
    public DbSet<SongVersion> SongVersions => Set<SongVersion>();
    public DbSet<ShowSnapshot> ShowSnapshots => Set<ShowSnapshot>();
    public DbSet<Device> Devices => Set<Device>();
    public DbSet<ShowDeviceReadiness> ShowDeviceReadiness => Set<ShowDeviceReadiness>();
    public DbSet<LiveSession> LiveSessions => Set<LiveSession>();
    public DbSet<ControllerAssignment> ControllerAssignments => Set<ControllerAssignment>();
    public DbSet<CueLog> CueLogs => Set<CueLog>();
    public DbSet<SigningKey> SigningKeys => Set<SigningKey>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.Entity<User>(e =>
        {
            e.HasKey(x => x.Id);
            e.HasIndex(x => x.GoogleSub).IsUnique();
            e.HasIndex(x => x.Email);
            e.Property(x => x.Name).HasMaxLength(200);
            e.Property(x => x.Email).HasMaxLength(320);
        });

        modelBuilder.Entity<RefreshToken>(e =>
        {
            e.HasKey(x => x.Id);
            e.HasIndex(x => x.TokenHash).IsUnique();
            e.HasIndex(x => x.UserId);
        });

        modelBuilder.Entity<Group>(e =>
        {
            e.HasKey(x => x.Id);
            e.HasIndex(x => x.JoinCode).IsUnique();
            e.Property(x => x.Name).HasMaxLength(200);
            e.Property(x => x.JoinCode).HasMaxLength(10);
        });

        modelBuilder.Entity<Membership>(e =>
        {
            e.HasKey(x => new { x.GroupId, x.UserId });
            e.HasIndex(x => x.UserId);
        });

        modelBuilder.Entity<Show>(e =>
        {
            e.HasKey(x => x.Id);
            e.HasIndex(x => x.GroupId);
            e.Property(x => x.Title).HasMaxLength(300);
        });

        modelBuilder.Entity<Song>(e =>
        {
            e.HasKey(x => x.Id);
            e.HasIndex(x => new { x.ShowId, x.Order });
            e.Property(x => x.Title).HasMaxLength(300);
        });

        modelBuilder.Entity<SongVersion>(e =>
        {
            e.HasKey(x => x.Id);
            e.HasIndex(x => new { x.SongId, x.Version });
        });

        modelBuilder.Entity<ShowSnapshot>(e =>
        {
            e.HasKey(x => x.Id);
            e.HasIndex(x => new { x.ShowId, x.ContentVersion }).IsUnique();
        });

        modelBuilder.Entity<Device>(e =>
        {
            e.HasKey(x => x.Id);
            e.HasIndex(x => x.UserId);
            e.Property(x => x.DeviceName).HasMaxLength(200);
            e.Property(x => x.Platform).HasMaxLength(64);
            e.Property(x => x.AppVersion).HasMaxLength(64);
        });

        modelBuilder.Entity<ShowDeviceReadiness>(e =>
        {
            e.HasKey(x => new { x.ShowId, x.DeviceId });
        });

        modelBuilder.Entity<LiveSession>(e =>
        {
            e.HasKey(x => x.ShowId);
        });

        modelBuilder.Entity<ControllerAssignment>(e =>
        {
            e.HasKey(x => x.Id);
            e.HasIndex(x => new { x.ShowId, x.Epoch });
        });

        modelBuilder.Entity<CueLog>(e =>
        {
            e.HasKey(x => x.Id);
            e.HasIndex(x => new { x.ShowId, x.SentAt });
            e.Property(x => x.Text).HasMaxLength(96);
        });

        modelBuilder.Entity<SigningKey>(e =>
        {
            e.HasKey(x => x.Id);
        });

        if (Database.ProviderName?.Contains("Sqlite", StringComparison.OrdinalIgnoreCase) == true)
        {
            var dtoConverter = new DateTimeOffsetToStringConverter();
            var nullableDtoConverter = new ValueConverter<DateTimeOffset?, string?>(
                v => v.HasValue ? v.Value.ToUniversalTime().ToString("O") : null,
                v => string.IsNullOrEmpty(v) ? null : DateTimeOffset.Parse(v));

            foreach (var entityType in modelBuilder.Model.GetEntityTypes())
            {
                foreach (var property in entityType.GetProperties())
                {
                    if (property.ClrType == typeof(DateTimeOffset))
                    {
                        property.SetValueConverter(dtoConverter);
                    }
                    else if (property.ClrType == typeof(DateTimeOffset?))
                    {
                        property.SetValueConverter(nullableDtoConverter);
                    }
                }
            }
        }
    }
}
