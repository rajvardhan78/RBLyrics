using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using QRCoder;

namespace Sangat.Host;

public sealed record LanInterfaceOption(string InterfaceName, string IpAddress, NetworkInterfaceType Type);

public static class NetworkHelper
{
    public static List<LanInterfaceOption> GetLanInterfaces()
    {
        var results = new List<LanInterfaceOption>();
        try
        {
            foreach (var ni in NetworkInterface.GetAllNetworkInterfaces())
            {
                if (ni.OperationalStatus != OperationalStatus.Up) continue;
                if (ni.NetworkInterfaceType is NetworkInterfaceType.Loopback or NetworkInterfaceType.Tunnel) continue;

                var props = ni.GetIPProperties();
                foreach (var ua in props.UnicastAddresses)
                {
                    if (ua.Address.AddressFamily != AddressFamily.InterNetwork) continue;
                    if (IPAddress.IsLoopback(ua.Address)) continue;

                    var ip = ua.Address.ToString();
                    if (ip.StartsWith("169.254.", StringComparison.Ordinal)) continue;

                    results.Add(new LanInterfaceOption(ni.Name, ip, ni.NetworkInterfaceType));
                }
            }
        }
        catch
        {
            // Fallback to loopback if interface enumeration fails
        }

        return results
            .OrderByDescending(x => x.IpAddress.StartsWith("192.168.", StringComparison.Ordinal))
            .ThenByDescending(x => x.IpAddress.StartsWith("10.", StringComparison.Ordinal))
            .ThenByDescending(x => x.Type == NetworkInterfaceType.Wireless80211)
            .ThenBy(x => x.InterfaceName, StringComparer.OrdinalIgnoreCase)
            .ToList();
    }

    public static LanInterfaceOption SelectLanInterface(LocalHostOptions options)
    {
        var interfaces = GetLanInterfaces();
        if (!string.IsNullOrWhiteSpace(options.SelectedIp))
        {
            var match = interfaces.FirstOrDefault(x =>
                string.Equals(x.IpAddress, options.SelectedIp.Trim(), StringComparison.OrdinalIgnoreCase));
            return match ?? new LanInterfaceOption("Specified", options.SelectedIp.Trim(), NetworkInterfaceType.Unknown);
        }

        if (interfaces.Count == 0)
        {
            return new LanInterfaceOption("Loopback", "127.0.0.1", NetworkInterfaceType.Loopback);
        }

        if (interfaces.Count == 1 || options.NoPrompt || Console.IsInputRedirected)
        {
            return interfaces[0];
        }

        Console.WriteLine();
        Console.WriteLine("Select LAN network interface to display in QR code:");
        for (var i = 0; i < interfaces.Count; i++)
        {
            Console.WriteLine($"  [{i + 1}] {interfaces[i].IpAddress,-16} ({interfaces[i].InterfaceName} - {interfaces[i].Type})");
        }
        Console.Write($"Enter choice [1-{interfaces.Count}] (default 1): ");
        var line = Console.ReadLine()?.Trim();
        if (int.TryParse(line, out var choice) && choice >= 1 && choice <= interfaces.Count)
        {
            return interfaces[choice - 1];
        }

        return interfaces[0];
    }

    public static string? PromptOrDiscoverBundle(LocalHostOptions options)
    {
        if (!string.IsNullOrWhiteSpace(options.BundlePath))
        {
            return Path.GetFullPath(options.BundlePath);
        }

        var localBundles = Directory.GetFiles(Directory.GetCurrentDirectory(), "*.sangat")
            .Concat(Directory.GetFiles(AppContext.BaseDirectory, "*.sangat"))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();

        if (localBundles.Count == 1)
        {
            return localBundles[0];
        }

        if (options.NoPrompt || Console.IsInputRedirected)
        {
            return localBundles.FirstOrDefault();
        }

        Console.WriteLine();
        if (localBundles.Count > 1)
        {
            Console.WriteLine("Multiple .sangat bundles found:");
            for (var i = 0; i < localBundles.Count; i++)
            {
                Console.WriteLine($"  [{i + 1}] {localBundles[i]}");
            }
            Console.Write($"Select bundle [1-{localBundles.Count}] or enter path (Enter to load later via /host): ");
            var input = Console.ReadLine()?.Trim().Trim('"');
            if (int.TryParse(input, out var idx) && idx >= 1 && idx <= localBundles.Count)
            {
                return localBundles[idx - 1];
            }
            return string.IsNullOrWhiteSpace(input) ? null : Path.GetFullPath(input);
        }

        Console.Write("Enter path to .sangat show bundle (or press Enter to load later via /host): ");
        var pathInput = Console.ReadLine()?.Trim().Trim('"');
        return string.IsNullOrWhiteSpace(pathInput) ? null : Path.GetFullPath(pathInput);
    }

    public static string RenderAsciiQr(string url)
    {
        using var generator = new QRCodeGenerator();
        using var data = generator.CreateQrCode(url, QRCodeGenerator.ECCLevel.Q);
        var ascii = new AsciiQRCode(data);
        return ascii.GetGraphic(1, "##", "  ");
    }

    public static string RenderSvgQr(string url)
    {
        using var generator = new QRCodeGenerator();
        using var data = generator.CreateQrCode(url, QRCodeGenerator.ECCLevel.Q);
        var svg = new SvgQRCode(data);
        return svg.GetGraphic(6, "#f4f4f5", "#09090b", drawQuietZones: true);
    }

    public static string BuildDeepLink(string hostUrl, Guid? showId)
    {
        var encodedHost = Uri.EscapeDataString(hostUrl);
        return showId.HasValue && showId.Value != Guid.Empty
            ? $"sangatlive://join?host={encodedHost}&showId={showId.Value}"
            : $"sangatlive://join?host={encodedHost}";
    }
}
