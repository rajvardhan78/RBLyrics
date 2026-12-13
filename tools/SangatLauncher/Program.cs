using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;

internal static class Program
{
    [STAThread]
    private static int Main(string[] args)
    {
        var projectRoot = FindProjectRoot(AppDomain.CurrentDomain.BaseDirectory);
        if (projectRoot == null)
        {
            MessageBox.Show(
                "Couldn't find the Sangat Live project files. Keep this launcher in the repository root beside the scripts folder.",
                "Sangat Live Launcher",
                MessageBoxButtons.OK,
                MessageBoxIcon.Error);
            return 1;
        }

        var scriptPath = Path.Combine(projectRoot, "scripts", "Sangat-LAN.ps1");
        var action = "Start";
        for (var index = 0; index < args.Length; index++)
        {
            if (string.Equals(args[index], "--stop", StringComparison.OrdinalIgnoreCase))
            {
                action = "Stop";
                break;
            }
        }

        var startInfo = new ProcessStartInfo("powershell.exe")
        {
            Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \"" +
                scriptPath + "\" -Action " + action,
            WorkingDirectory = projectRoot,
            UseShellExecute = false,
            CreateNoWindow = true,
            WindowStyle = ProcessWindowStyle.Hidden
        };

        try
        {
            Process.Start(startInfo);
            return 0;
        }
        catch (Exception exception)
        {
            MessageBox.Show(
                "Couldn't start Sangat Live: " + exception.Message,
                "Sangat Live Launcher",
                MessageBoxButtons.OK,
                MessageBoxIcon.Error);
            return 1;
        }
    }

    private static string FindProjectRoot(string startingDirectory)
    {
        var directory = new DirectoryInfo(startingDirectory);
        while (directory != null)
        {
            var hasLauncherScript = File.Exists(Path.Combine(directory.FullName, "scripts", "Sangat-LAN.ps1"));
            var hasApi = Directory.Exists(Path.Combine(directory.FullName, "src", "Sangat.Api"));
            var hasWebApp = Directory.Exists(Path.Combine(directory.FullName, "apps", "web"));

            if (hasLauncherScript && hasApi && hasWebApp)
            {
                return directory.FullName;
            }

            directory = directory.Parent;
        }

        return null;
    }
}
