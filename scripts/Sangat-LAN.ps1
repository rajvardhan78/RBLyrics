param(
    [ValidateSet('Start', 'Stop')]
    [string]$Action = 'Start'
)

$ErrorActionPreference = 'Stop'

$script:ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$script:ApiDirectory = Join-Path $script:ProjectRoot 'src\Sangat.Api'
$script:WebDirectory = Join-Path $script:ProjectRoot 'apps\web'
$script:StateDirectory = Join-Path $env:LOCALAPPDATA 'SangatLive\LanLauncher'
$script:StatePath = Join-Path $script:StateDirectory 'servers.json'
$script:ApiUrl = 'http://localhost:5000'
$script:WebUrl = 'http://localhost:5173'
$script:StartedApiProcess = $null
$script:StartedViteProcess = $null

function Show-LauncherMessage {
    param(
        [string]$Message,
        [string]$Title = 'Sangat Live LAN',
        [bool]$IsError = $false
    )

    Add-Type -AssemblyName System.Windows.Forms
    $icon = if ($IsError) {
        [System.Windows.Forms.MessageBoxIcon]::Error
    } else {
        [System.Windows.Forms.MessageBoxIcon]::Information
    }

    [void][System.Windows.Forms.MessageBox]::Show(
        $Message,
        $Title,
        [System.Windows.Forms.MessageBoxButtons]::OK,
        $icon
    )
}

function Get-LauncherState {
    if (-not (Test-Path -LiteralPath $script:StatePath)) {
        return $null
    }

    try {
        return Get-Content -LiteralPath $script:StatePath -Raw | ConvertFrom-Json
    } catch {
        return $null
    }
}

function Test-TrackedProcess {
    param(
        [object]$ProcessId,
        [object]$StartTimeUtc
    )

    if (-not $ProcessId -or -not $StartTimeUtc) {
        return $false
    }

    try {
        $process = Get-Process -Id ([int]$ProcessId) -ErrorAction Stop
        $savedStart = [DateTimeOffset]::Parse([string]$StartTimeUtc).UtcDateTime
        return [Math]::Abs(($process.StartTime.ToUniversalTime() - $savedStart).TotalSeconds) -lt 3
    } catch {
        return $false
    }
}

function Get-ListeningProcessId {
    param([int]$Port)

    try {
        $connection = Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction Stop |
            Select-Object -First 1
        if ($connection) {
            return [int]$connection.OwningProcess
        }
    } catch {
        return $null
    }

    return $null
}

function Test-ApiReady {
    try {
        $health = Invoke-RestMethod -Uri "$script:ApiUrl/api/health" -TimeoutSec 2
        return $health.status -eq 'ok'
    } catch {
        return $false
    }
}

function Test-WebReady {
    try {
        $health = Invoke-RestMethod -Uri "$script:WebUrl/api/health" -TimeoutSec 2
        if ($health.status -ne 'ok') {
            return $false
        }

        $page = Invoke-WebRequest -Uri "$script:WebUrl/" -UseBasicParsing -TimeoutSec 2
        return $page.StatusCode -eq 200 -and $page.Content.Contains('Sangat Live')
    } catch {
        return $false
    }
}

function Wait-ForReady {
    param(
        [scriptblock]$Probe,
        [int]$TimeoutSeconds
    )

    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    while ((Get-Date) -lt $deadline) {
        if (& $Probe) {
            return $true
        }
        Start-Sleep -Seconds 1
    }

    return $false
}

function Stop-ProcessTree {
    param([int]$ProcessId)

    $taskkill = Join-Path $env:SystemRoot 'System32\taskkill.exe'
    if (Test-Path -LiteralPath $taskkill) {
        & $taskkill /PID $ProcessId /T /F 2>$null | Out-Null
    }
}

function Get-LanAddresses {
    try {
        $addresses = @(Get-NetIPAddress -AddressFamily IPv4 -ErrorAction Stop |
            Where-Object {
                $_.AddressState -eq 'Preferred' -and
                $_.IPAddress -notmatch '^(127\.|169\.254\.|0\.)'
            })

        $wifiAddresses = @($addresses | Where-Object { $_.InterfaceAlias -match '(?i)wi-?fi|wireless' })
        if ($wifiAddresses.Count -gt 0) {
            return @($wifiAddresses | Select-Object -ExpandProperty IPAddress -Unique)
        }

        return @($addresses | Select-Object -ExpandProperty IPAddress -Unique)
    } catch {
        return @()
    }
}

function Start-SangatLan {
    $dotnet = Get-Command dotnet.exe -ErrorAction SilentlyContinue
    $node = Get-Command node.exe -ErrorAction SilentlyContinue
    $viteCli = Join-Path $script:WebDirectory 'node_modules\vite\bin\vite.js'

    if (-not $dotnet) {
        throw '.NET 10 SDK was not found. Install the .NET SDK, then double-click this launcher again.'
    }
    if (-not $node -or -not (Test-Path -LiteralPath $viteCli)) {
        throw "Node.js or the web dependencies are missing. Install Node.js and run 'npm install' once in apps\web."
    }

    [void](New-Item -ItemType Directory -Path $script:StateDirectory -Force)
    $previousState = Get-LauncherState
    $apiProcess = $null
    $viteProcess = $null
    $apiPid = $null
    $apiStartTime = $null
    $vitePid = $null
    $viteStartTime = $null
    $runId = Get-Date -Format 'yyyyMMdd-HHmmss'
    $apiOutputLog = Join-Path $script:StateDirectory "api-$runId.out.log"
    $apiErrorLog = Join-Path $script:StateDirectory "api-$runId.err.log"
    $viteOutputLog = Join-Path $script:StateDirectory "vite-$runId.out.log"
    $viteErrorLog = Join-Path $script:StateDirectory "vite-$runId.err.log"

    if (Test-ApiReady) {
        if ($previousState -and (Test-TrackedProcess $previousState.apiPid $previousState.apiStartTimeUtc)) {
            $apiPid = [int]$previousState.apiPid
            $apiStartTime = [string]$previousState.apiStartTimeUtc
        }
    } else {
        $listener = Get-ListeningProcessId -Port 5000
        if ($listener) {
            throw "Port 5000 is already used by process $listener, but it is not the Sangat API. Close it and try again."
        }

        $previousUrls = $env:ASPNETCORE_URLS
        try {
            $env:ASPNETCORE_URLS = $script:ApiUrl
            $apiProcess = Start-Process `
                -FilePath $dotnet.Source `
                -ArgumentList 'run --no-launch-profile' `
                -WorkingDirectory $script:ApiDirectory `
                -WindowStyle Hidden `
                -RedirectStandardOutput $apiOutputLog `
                -RedirectStandardError $apiErrorLog `
                -PassThru
        } finally {
            if ($null -eq $previousUrls) {
                Remove-Item Env:ASPNETCORE_URLS -ErrorAction SilentlyContinue
            } else {
                $env:ASPNETCORE_URLS = $previousUrls
            }
        }

        $script:StartedApiProcess = $apiProcess
        $apiPid = $apiProcess.Id
        $apiStartTime = $apiProcess.StartTime.ToUniversalTime().ToString('o')
        if (-not (Wait-ForReady -Probe { Test-ApiReady } -TimeoutSeconds 120)) {
            throw "The Sangat API did not start. Check its logs: $apiOutputLog and $apiErrorLog"
        }
    }

    if (Test-WebReady) {
        if ($previousState -and (Test-TrackedProcess $previousState.vitePid $previousState.viteStartTimeUtc)) {
            $vitePid = [int]$previousState.vitePid
            $viteStartTime = [string]$previousState.viteStartTimeUtc
        }
    } else {
        $listener = Get-ListeningProcessId -Port 5173
        if ($listener) {
            throw "Port 5173 is already used by process $listener, but it is not the Sangat web app. Close it and try again."
        }

        $viteArguments = '"{0}" --host 0.0.0.0 --port 5173 --strictPort' -f $viteCli
        $viteProcess = Start-Process `
            -FilePath $node.Source `
            -ArgumentList $viteArguments `
            -WorkingDirectory $script:WebDirectory `
            -WindowStyle Hidden `
            -RedirectStandardOutput $viteOutputLog `
            -RedirectStandardError $viteErrorLog `
            -PassThru

        $script:StartedViteProcess = $viteProcess
        $vitePid = $viteProcess.Id
        $viteStartTime = $viteProcess.StartTime.ToUniversalTime().ToString('o')
        if (-not (Wait-ForReady -Probe { Test-WebReady } -TimeoutSeconds 60)) {
            throw "The Vite web app did not start. Check its logs: $viteOutputLog and $viteErrorLog"
        }
    }

    $state = [ordered]@{
        apiPid = $apiPid
        apiStartTimeUtc = $apiStartTime
        vitePid = $vitePid
        viteStartTimeUtc = $viteStartTime
    }
    $state | ConvertTo-Json | Set-Content -LiteralPath $script:StatePath -Encoding UTF8

    $lanAddresses = @(Get-LanAddresses)
    $lanLines = if ($lanAddresses.Count -gt 0) {
        ($lanAddresses | ForEach-Object { "  http://${_}:5173" }) -join "`r`n"
    } else {
        '  No LAN IPv4 address was found. Check that Wi-Fi is connected.'
    }

    $browserOpened = $true
    try {
        Start-Process $script:WebUrl
    } catch {
        $browserOpened = $false
    }

    $message = "Sangat Live is running.`r`n`r`nOn this laptop:`r`n  $script:WebUrl`r`n`r`nOn the singer and controller tablets, use one of these LAN URLs:`r`n$lanLines`r`n`r`nKeep all devices on the same Wi-Fi. Use Stop Sangat Live.vbs when finished."
    if (-not $browserOpened) {
        $message += "`r`n`r`nThe browser did not open automatically; open the laptop URL above."
    }
    Show-LauncherMessage -Message $message
}

function Stop-SangatLan {
    $state = Get-LauncherState
    if (-not $state) {
        Show-LauncherMessage -Message 'No launcher-managed Sangat servers are running.'
        return
    }

    $stopped = @()
    if (Test-TrackedProcess $state.vitePid $state.viteStartTimeUtc) {
        Stop-ProcessTree -ProcessId ([int]$state.vitePid)
        $stopped += 'Vite web server'
    }
    if (Test-TrackedProcess $state.apiPid $state.apiStartTimeUtc) {
        Stop-ProcessTree -ProcessId ([int]$state.apiPid)
        $stopped += '.NET API'
    }

    Remove-Item -LiteralPath $script:StatePath -Force -ErrorAction SilentlyContinue

    if ($stopped.Count -gt 0) {
        $message = "Stopped: $($stopped -join ' and ')."
    } else {
        $message = 'No launcher-managed Sangat servers were running. Any services that were already running before the launcher are left alone.'
    }
    Show-LauncherMessage -Message $message
}

try {
    if ($Action -eq 'Start') {
        Start-SangatLan
    } else {
        Stop-SangatLan
    }
} catch {
    if ($script:StartedViteProcess) {
        Stop-ProcessTree -ProcessId $script:StartedViteProcess.Id
    }
    if ($script:StartedApiProcess) {
        Stop-ProcessTree -ProcessId $script:StartedApiProcess.Id
    }
    Show-LauncherMessage -Message $_.Exception.Message -IsError $true
    exit 1
}
