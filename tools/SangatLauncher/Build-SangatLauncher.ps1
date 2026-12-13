$ErrorActionPreference = 'Stop'

$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$compilerCandidates = @(
    (Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'),
    (Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319\csc.exe')
)
$compilerPath = $compilerCandidates | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1

if (-not $compilerPath) {
    throw 'The .NET Framework C# compiler was not found. Install the Windows .NET Framework developer tools to rebuild the launcher.'
}

$frameworkDirectory = Split-Path -Parent $compilerPath
$sourcePath = Join-Path $PSScriptRoot 'Program.cs'
$outputPath = Join-Path $projectRoot 'Sangat Live Launcher.exe'
$frameworkReferences = @(
    "/reference:$(Join-Path $frameworkDirectory 'System.dll')",
    "/reference:$(Join-Path $frameworkDirectory 'System.Windows.Forms.dll')"
)

& $compilerPath /nologo /target:winexe "/out:$outputPath" $frameworkReferences $sourcePath
if ($LASTEXITCODE -ne 0) {
    throw "Launcher compilation failed with exit code $LASTEXITCODE."
}

Write-Host "Created $outputPath"
