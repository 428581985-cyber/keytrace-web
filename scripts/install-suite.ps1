<#
.SYNOPSIS
    One-command installer for KeyTrace Suite (KeyTrace desktop collector + KeyTrace Web trainer).

.DESCRIPTION
    Downloads the verified latest (or specified) release zip from
    428581985-cyber/keytrace-web, verifies SHA256 checksums, extracts to
    %LOCALAPPDATA%\KeyTraceSuite (preserving any existing data/ folder across upgrades),
    verifies Node.js >= 22.5 (offering winget installation if missing), wires
    webPracticeUrl into %USERPROFILE%\.keytrace\config.json, creates a Desktop shortcut,
    and launches the unified trainer.

.EXAMPLE
    irm https://raw.githubusercontent.com/428581985-cyber/keytrace-web/main/scripts/install-suite.ps1 | iex
#>
[CmdletBinding()]
param(
    [string]$InstallDir = (Join-Path $env:LOCALAPPDATA 'KeyTraceSuite'),
    [string]$Version = 'latest',
    [switch]$NoDesktopShortcut,
    [switch]$NoLaunch,
    [switch]$WebOnly
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$Repo = '428581985-cyber/keytrace-web'
$Headers = @{
    'User-Agent' = 'keytrace-suite-installer'
    'Accept'     = 'application/vnd.github+json'
}

function Test-NodeReady {
    $nodeCmd = Get-Command node -ErrorAction SilentlyContinue
    if (-not $nodeCmd) {
        return $false
    }
    try {
        $verText = (& $nodeCmd.Source -v).Trim()
        if ($verText -match '^v(\d+)\.(\d+)\.') {
            $maj = [int]$Matches[1]
            $min = [int]$Matches[2]
            return ($maj -gt 22) -or ($maj -eq 22 -and $min -ge 5)
        }
    } catch {
        return $false
    }
    return $false
}

function Ensure-NodeInstalled {
    if (Test-NodeReady) {
        Write-Host "[OK] Node.js $((& node -v).Trim()) detected." -ForegroundColor Green
        return $true
    }

    Write-Host '[!] Node.js >= 22.5 (recommended 24+ / 26 LTS) is required to run the local KeyTrace Web server.' -ForegroundColor Yellow
    $winget = Get-Command winget -ErrorAction SilentlyContinue
    if ($winget) {
        Write-Host 'Installing OpenJS.NodeJS.LTS via winget...' -ForegroundColor Cyan
        & $winget.Source install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
        if ($LASTEXITCODE -eq 0) {
            $env:Path = [System.Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [System.Environment]::GetEnvironmentVariable('Path', 'User')
            if (Test-NodeReady) {
                Write-Host "[OK] Node.js $((& node -v).Trim()) installed successfully." -ForegroundColor Green
                return $true
            }
        }
    }

    Write-Host 'Please install Node.js LTS from https://nodejs.org/ and re-run the launcher later.' -ForegroundColor Yellow
    return $false
}

function Merge-KeyTraceConfig([string]$PracticeUrl) {
    $ktDir = Join-Path $env:USERPROFILE '.keytrace'
    New-Item -ItemType Directory -Path $ktDir -Force | Out-Null
    $cfgPath = Join-Path $ktDir 'config.json'

    $cfg = [ordered]@{}
    if (Test-Path $cfgPath) {
        try {
            $raw = Get-Content -Path $cfgPath -Raw -Encoding UTF8
            $parsed = ConvertFrom-Json -InputObject $raw
            if ($null -ne $parsed) {
                foreach ($prop in $parsed.PSObject.Properties) {
                    $cfg[$prop.Name] = $prop.Value
                }
            }
        } catch {
            Write-Warning "Existing $cfgPath was not valid JSON; writing fresh config with backup."
            Copy-Item -Path $cfgPath -Destination ($cfgPath + '.bak') -Force
            $cfg = [ordered]@{}
        }
    }

    if (-not $cfg.Contains('showMiniHud')) { $cfg['showMiniHud'] = $false }
    if (-not $cfg.Contains('captureText')) { $cfg['captureText'] = $true }
    if (-not $cfg.Contains('imeOverride')) { $cfg['imeOverride'] = $null }
    if (-not $cfg.Contains('extraExclusions')) { $cfg['extraExclusions'] = @() }
    if ([string]::IsNullOrWhiteSpace([string]$cfg['webPracticeUrl']) -or [string]$cfg['webPracticeUrl'] -eq 'http://localhost:3000') {
        $cfg['webPracticeUrl'] = $PracticeUrl
    }

    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    $jsonOut = ($cfg | ConvertTo-Json -Depth 10) + "`n"
    [System.IO.File]::WriteAllText($cfgPath, $jsonOut, $utf8NoBom)
    Write-Host "[OK] Configured KeyTrace tray link -> $($cfg['webPracticeUrl']) ($cfgPath)" -ForegroundColor Green
}

Write-Host '=== KeyTrace Suite Installer ===' -ForegroundColor Cyan

$apiUrl = if ($Version -eq 'latest') {
    "https://api.github.com/repos/$Repo/releases/latest"
} else {
    "https://api.github.com/repos/$Repo/releases/tags/$Version"
}

Write-Host "[1/5] Fetching release metadata ($Version) from $Repo..."
$release = Invoke-RestMethod -Uri $apiUrl -Headers $Headers
$tagName = [string]$release.tag_name

$zipPattern = if ($WebOnly) { '^keytrace-web-.*-portable\.zip$' } else { '^KeyTrace-Suite-.*-win-x64\.zip$' }
$zipAsset = $release.assets | Where-Object { $_.name -match $zipPattern } | Select-Object -First 1
if (-not $zipAsset) {
    throw "Release $tagName does not contain an asset matching '$zipPattern'."
}
$sumsAsset = $release.assets | Where-Object { $_.name -eq 'SHA256SUMS.txt' } | Select-Object -First 1

$tmpDir = Join-Path ([System.IO.Path]::GetTempPath()) ("keytrace-suite-install-" + [guid]::NewGuid().ToString('N').Substring(0, 8))
New-Item -ItemType Directory -Path $tmpDir -Force | Out-Null

try {
    $zipFile = Join-Path $tmpDir $zipAsset.name
    Write-Host "[2/5] Downloading $($zipAsset.name)..."
    Invoke-WebRequest -Uri $zipAsset.browser_download_url -OutFile $zipFile -Headers @{ 'User-Agent' = 'keytrace-suite-installer' }

    if ($sumsAsset) {
        $sumsFile = Join-Path $tmpDir 'SHA256SUMS.txt'
        Invoke-WebRequest -Uri $sumsAsset.browser_download_url -OutFile $sumsFile -Headers @{ 'User-Agent' = 'keytrace-suite-installer' }
        $expectedLine = Get-Content -Path $sumsFile | Where-Object { $_ -match ([regex]::Escape($zipAsset.name) + '$') } | Select-Object -First 1
        if ($expectedLine) {
            $expectedHash = ($expectedLine -split '\s+')[0].Trim().ToLowerInvariant()
            $actualHash = (Get-FileHash -Path $zipFile -Algorithm SHA256).Hash.ToLowerInvariant()
            if ($expectedHash -ne $actualHash) {
                throw "SHA256 mismatch for $($zipAsset.name): expected $expectedHash, got $actualHash"
            }
            Write-Host "[OK] SHA256 verified ($actualHash)." -ForegroundColor Green
        }
    }

    Write-Host "[3/5] Installing into $InstallDir (preserving user data)..."
    $stageExtract = Join-Path $tmpDir 'extract'
    New-Item -ItemType Directory -Path $stageExtract -Force | Out-Null
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    [System.IO.Compression.ZipFile]::ExtractToDirectory($zipFile, $stageExtract)

    if (-not (Test-Path $InstallDir)) {
        New-Item -ItemType Directory -Path $InstallDir -Force | Out-Null
    } else {
        # Preserve data/ across upgrades while replacing application code & binaries cleanly
        Get-ChildItem -Path $InstallDir -Force | Where-Object { $_.Name -ne 'data' } | ForEach-Object {
            Remove-Item -Path $_.FullName -Recurse -Force
        }
    }

    Get-ChildItem -Path $stageExtract -Force | ForEach-Object {
        Copy-Item -Path $_.FullName -Destination (Join-Path $InstallDir $_.Name) -Recurse -Force
    }
    New-Item -ItemType Directory -Path (Join-Path $InstallDir 'data') -Force | Out-Null

    Write-Host '[4/5] Checking runtime & linking config...'
    $bundledNode = Join-Path $InstallDir 'runtime\node.exe'
    if (Test-Path $bundledNode) {
        Write-Host "[OK] Bundled portable Node.js runtime detected ($bundledNode)." -ForegroundColor Green
        $nodeOk = $true
    } else {
        $nodeOk = Ensure-NodeInstalled
    }
    if (-not $WebOnly) {
        Merge-KeyTraceConfig -PracticeUrl 'http://localhost:18300'
    }

    $launcherName = if ($WebOnly) { 'keybr-server.bat' } else { 'Start-KeyTrace-Suite.bat' }
    $launcherPath = Join-Path $InstallDir $launcherName

    if (-not $NoDesktopShortcut) {
        try {
            $desktop = [Environment]::GetFolderPath('Desktop')
            if ($desktop -and (Test-Path $desktop)) {
                $shortcutName = if ($WebOnly) { 'KeyTrace Web.lnk' } else { 'KeyTrace Suite.lnk' }
                $shortcutPath = Join-Path $desktop $shortcutName
                $wsh = New-Object -ComObject WScript.Shell
                $sc = $wsh.CreateShortcut($shortcutPath)
                $sc.TargetPath = $launcherPath
                $sc.WorkingDirectory = $InstallDir
                $sc.Description = 'Launch KeyTrace Suite (Adaptive Typing Trainer + Telemetry)'
                $icoPath = Join-Path $InstallDir 'keytrace\keytrace.exe'
                if (Test-Path $icoPath) {
                    $sc.IconLocation = "$icoPath,0"
                }
                $sc.Save()
                Write-Host "[OK] Desktop shortcut created: $shortcutPath" -ForegroundColor Green
            }
        } catch {
            Write-Warning "Could not create Desktop shortcut: $_"
        }
    }

    Write-Host "[5/5] Installed KeyTrace Suite $tagName to $InstallDir" -ForegroundColor Green
    Write-Host "Launcher: $launcherPath" -ForegroundColor Cyan

    if (-not $NoLaunch -and $nodeOk -and (Test-Path $launcherPath)) {
        Write-Host 'Launching KeyTrace Suite...' -ForegroundColor Cyan
        Start-Process -FilePath $launcherPath -WorkingDirectory $InstallDir
    }
} finally {
    if (Test-Path $tmpDir) {
        Remove-Item -Path $tmpDir -Recurse -Force -ErrorAction SilentlyContinue
    }
}
