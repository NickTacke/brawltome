# installs an older release as players have it, offers it the release under test in its own update feed, and checks
# that it moves over by itself
#
# makes a Windows account to play the player and stands in for github.com meanwhile, so it belongs on a runner:
#   ./update.ps1 -From v0.1.4 -Candidate <folder with BrawlTome-Setup.exe and latest.json> -Evidence evidence

#Requires -Version 7
#Requires -RunAsAdministrator

param(
    [Parameter(Mandatory)] [string]$From,
    [Parameter(Mandatory)] [string]$Candidate,
    [Parameter(Mandatory)] [string]$Evidence
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
Import-Module (Join-Path $PSScriptRoot 'acceptance.psm1') -Force
Import-Module (Join-Path $PSScriptRoot 'feed.psm1') -Force

$fromVersion = $From.TrimStart('v')
$candidateFeed = Join-Path $Candidate 'latest.json'
$candidateVersion = (Get-Content $candidateFeed -Raw | ConvertFrom-Json).version
# 0.1 has only the overlay: no window, no settings and no start with Windows to keep
$hasMainWindow = [semver]$fromVersion -ge [semver]'0.2.0-beta.2'
$newFeedPath = 'releases/download/desktop-latest/latest.json'
$feedPath = $hasMainWindow ? $newFeedPath : 'releases/latest/download/latest.json'
$requestLog = Join-Path $Evidence 'feed-requests.log'
$settingsOfThePlayer = '{"overlayPosition":"bottomLeft","startsWithWindows":true}'

if ([semver]$candidateVersion -le [semver]$fromVersion) {
    throw "$candidateVersion is not newer than $fromVersion, so no install would take it"
}

function Get-FeedRequest {
    param([Parameter(Mandatory)] [string]$Path)

    @(Get-Content $requestLog | Where-Object { $_ -match " 200 .*$([regex]::Escape($Path))$" })
}

function Install-OldRelease {
    $release = "https://github.com/NickTacke/brawltome/releases/download/$From"
    $folder = New-Item -ItemType Directory (Join-Path $env:TEMP "release-$From-$(Get-Random)")
    $installer = Join-Path $folder 'BrawlTome-Setup.exe'
    $latestJson = Join-Path $folder 'latest.json'

    Invoke-WebRequest "$release/BrawlTome-Setup.exe" -OutFile $installer
    Invoke-WebRequest "$release/latest.json" -OutFile $latestJson
    Install-Silently $installer
    Add-Check "$From is installed" ((Get-InstalledApp).Version -eq $fromVersion) (Get-InstalledApp).Version

    return $latestJson
}

# the first start is over before the update, so the app has its settings and its start with Windows entry
function Start-OldRelease {
    Start-App

    if (-not $hasMainWindow) {
        Confirm-Within 30 "$From shows its overlay" { Get-AppWindow | Where-Object Title -EQ 'BrawlTome Overlay' }
        Save-Screenshot "$From before the update"
        Stop-App
        return
    }

    Confirm-Within 30 "$From shows its window" { Test-WindowIsDrawn (Get-MainWindow) }
    Confirm-Within 5 "$From wrote its settings and start with Windows entry" { (Get-Settings) -and (Get-RunCommand) }
    Save-Screenshot "$From before the update"
    Stop-App
    Set-Content $SettingsFile $settingsOfThePlayer -NoNewline
}

function Test-Update {
    $runCommand = Get-RunCommand
    Publish-ToFeed $candidateFeed (Join-Path $Candidate 'BrawlTome-Setup.exe')
    Wait-Feed $candidateVersion
    Start-App
    Confirm-Within 15 "$From starts again" { @(Get-AppProcess).Count -eq 1 }
    $oldProcessId = (Get-AppProcess | Select-Object -First 1).Id

    Confirm-Within 60 "$From finds $candidateVersion in its feed and downloads it" {
        (Get-FeedRequest $feedPath) -and (Get-FeedRequest 'BrawlTome-Setup.exe')
    }
    Confirm-Within 60 "$candidateVersion installs itself" { (Get-InstalledApp).Version -eq $candidateVersion }
    Confirm-Within 60 'the new version comes back running' {
        $running = @(Get-AppProcess)
        $running.Count -eq 1 -and $running[0].Id -ne $oldProcessId -and
            (Get-Item (Get-InstalledApp).Program).VersionInfo.ProductVersion -eq $candidateVersion
    }
    $requestsBefore = (Get-FeedRequest $newFeedPath).Count

    if ($hasMainWindow) {
        # longer than the 10 s the new version waits before it asks the feed itself
        Confirm-Throughout 15 'it comes back without its window' { Test-RunsWithoutWindow }
        Save-Screenshot 'after the update'
        Add-Check 'settings.json is kept' ((Get-Content $SettingsFile -Raw) -ceq $settingsOfThePlayer)
        Add-Check 'the start with Windows entry is kept' ($runCommand -and (Get-RunCommand) -eq $runCommand) (Get-RunCommand)

        Start-App
    }

    Confirm-Within 30 'the new version opens its window' { Test-WindowIsDrawn (Get-MainWindow) }
    Save-Screenshot 'the new version'
    Confirm-Within 5 'the new version starts with Windows' {
        (Get-Settings).startsWithWindows -and (Get-RunCommand) -like '*--autostarted'
    }
    Confirm-Within 30 'the new version asks its own feed' { (Get-FeedRequest $newFeedPath).Count -gt $requestsBefore }
    Confirm-Throughout 5 'the update was downloaded once' { (Get-FeedRequest 'BrawlTome-Setup.exe').Count -eq 1 }
}

Start-Evidence $Evidence

try {
    $oldFeed = Install-OldRelease
    Start-Feed -Folder (Join-Path $env:TEMP "feed-$(Get-Random)") -RequestLog $requestLog
    Publish-ToFeed $oldFeed
    Wait-Feed $fromVersion

    Start-OldRelease
    Test-Update

    $errors = @(Get-LogLine 'ERROR')
    Add-Check 'the app logs no errors' ($errors.Count -eq 0) ($errors -join ' ')
} catch {
    Add-Check 'the checks ran to the end' $false "$_ $($_.ScriptStackTrace)"
} finally {
    Stop-Feed
    Add-Check 'github.com is itself again' (Test-FeedIsGone)
    Stop-App
    Complete-Evidence "$From updates to $candidateVersion"
}
