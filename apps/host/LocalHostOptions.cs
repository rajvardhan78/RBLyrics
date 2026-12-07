namespace Sangat.Host;

public sealed class LocalHostOptions
{
    public string? BundlePath { get; set; }
    public int Port { get; set; } = 5055;
    public string? SelectedIp { get; set; }
    public string? WebRoot { get; set; }
    public string? StateFile { get; set; }
    public bool NoPrompt { get; set; }

    public static LocalHostOptions Parse(string[] args, IConfiguration config)
    {
        var opts = new LocalHostOptions
        {
            BundlePath = config["SANGAT_BUNDLE"] ?? config["Bundle"],
            WebRoot = config["SANGAT_WEB_ROOT"] ?? config["WebRoot"],
            StateFile = config["SANGAT_STATE_FILE"] ?? config["StateFile"],
            SelectedIp = config["SANGAT_IP"] ?? config["Ip"]
        };

        if (int.TryParse(config["PORT"] ?? config["Port"], out var envPort) && envPort is > 0 and <= 65535)
        {
            opts.Port = envPort;
        }

        for (var i = 0; i < args.Length; i++)
        {
            var arg = args[i];
            switch (arg)
            {
                case "--bundle" or "-b" when i + 1 < args.Length:
                    opts.BundlePath = args[++i];
                    break;
                case "--port" or "-p" when i + 1 < args.Length && int.TryParse(args[++i], out var p) && p is > 0 and <= 65535:
                    opts.Port = p;
                    break;
                case "--ip" when i + 1 < args.Length:
                    opts.SelectedIp = args[++i];
                    break;
                case "--web-root" when i + 1 < args.Length:
                    opts.WebRoot = args[++i];
                    break;
                case "--state-file" when i + 1 < args.Length:
                    opts.StateFile = args[++i];
                    break;
                case "--no-prompt":
                    opts.NoPrompt = true;
                    break;
            }
        }

        return opts;
    }

    public static string? ResolveWebRoot(string? explicitWebRoot)
    {
        if (!string.IsNullOrWhiteSpace(explicitWebRoot))
        {
            var full = Path.GetFullPath(explicitWebRoot);
            if (Directory.Exists(full)) return full;
        }

        var candidates = new[]
        {
            Path.Combine(AppContext.BaseDirectory, "wwwroot"),
            Path.Combine(Directory.GetCurrentDirectory(), "wwwroot"),
            Path.GetFullPath(Path.Combine(Directory.GetCurrentDirectory(), "apps", "web", "dist")),
            Path.GetFullPath(Path.Combine(Directory.GetCurrentDirectory(), "..", "web", "dist")),
            Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", "web", "dist")),
            Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", "..", "apps", "web", "dist"))
        };

        return candidates.FirstOrDefault(dir => Directory.Exists(dir) && File.Exists(Path.Combine(dir, "index.html")))
            ?? candidates.FirstOrDefault(Directory.Exists);
    }
}
