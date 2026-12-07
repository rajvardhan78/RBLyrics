using Sangat.Realtime;

namespace Sangat.Host;

public sealed class LocalStatePersistenceService : BackgroundService
{
    private readonly LocalHostStateService _stateService;
    private readonly LiveShowManager _liveManager;
    private readonly ILogger<LocalStatePersistenceService> _logger;

    public LocalStatePersistenceService(
        LocalHostStateService stateService,
        LiveShowManager liveManager,
        ILogger<LocalStatePersistenceService> logger)
    {
        _stateService = stateService;
        _liveManager = liveManager;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(2));
        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            try
            {
                await _stateService.PersistSnapshotToDiskAsync(_liveManager, force: false, stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Failed to persist Sangat Host state snapshot.");
            }
        }
    }

    public override async Task StopAsync(CancellationToken cancellationToken)
    {
        try
        {
            await _stateService.PersistSnapshotToDiskAsync(_liveManager, force: true, cancellationToken);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Failed to flush final Sangat Host state snapshot on shutdown.");
        }

        await base.StopAsync(cancellationToken);
    }
}
