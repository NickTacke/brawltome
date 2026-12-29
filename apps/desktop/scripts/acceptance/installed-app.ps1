# installs a release and uses it the way a player does: first start, closing, a second start, a start with Windows,
# Task Manager, uninstalling and installing again
#
# makes a Windows account to play the player, so it belongs on a runner:
#   ./installed-app.ps1 -Installer BrawlTome-Setup.exe -Version 0.2.0 -Evidence evidence

#Requires -Version 7
#Requires -RunAsAdministrator

param(
    [Parameter(Mandatory)] [string]$Installer,
    [Parameter(Mandatory)] [string]$Version,
    [Parameter(Mandatory)] [string]$Evidence
)

$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSScriptRoot 'acceptance.psm1') -Force

function Test-FirstStart {
    Install-Silently $Installer
    $app = Get-InstalledApp
    Add-Check 'the installer registers this version' ($app.Version -eq $Version) $app.Version
    Add-Check 'the installer adds a start menu entry' (Test-Path $StartMenuEntry)
    Add-Check 'installing starts nothing' (@(Get-AppProcess).Count -eq 0)

    Start-AppFromStartMenu
    Confirm-Within 30 'the first start shows the main window' { Get-MainWindow }
    Confirm-Within 15 'the main window shows its page' { Test-WindowIsDrawn (Get-MainWindow) }
    Save-Screenshot 'first start'

    Confirm-Within 5 'the first start writes settings.json with Start with Windows on' {
        (Get-Settings).startsWithWindows -eq $true
    }
    Confirm-Within 5 'the first start registers the app to start with Windows' {
        (Get-RunCommand) -eq "$($app.Program) --autostarted"
    }
}

function Test-ClosingAndOpening {
    # the close button is 46 by 36 in the top right corner, inside a border of 8 that Windows doesn't draw
    $window = Get-MainWindow
    [Desktop]::Click($window.Left + $window.Width - 8 - 23, $window.Top + 18)
    Confirm-Within 5 'the close button closes the window' { -not (Get-MainWindow) }
    Confirm-Throughout 5 'the app keeps running without its window' { Test-RunsWithoutWindow }
    Save-Screenshot 'closed to the tray'

    $processId = (Get-AppProcess).Id
    Start-App
    Confirm-Within 15 'a second start brings the window back' { Test-WindowIsDrawn (Get-MainWindow) }
    Confirm-Within 5 'a second start leaves only the first process' {
        @(Get-AppProcess).Count -eq 1 -and (Get-AppProcess).Id -eq $processId
    }
    Save-Screenshot 'second start'
}

function Test-StartWithWindows {
    Stop-App
    Start-AppWithWindows
    Confirm-Within 10 'a start with Windows starts the app' { @(Get-AppProcess).Count -eq 1 }
    Confirm-Throughout 10 'a start with Windows shows no window' { Test-RunsWithoutWindow }
    Save-Screenshot 'started with Windows'

    Start-App
    Confirm-Within 15 'the window opens after a start with Windows' { Test-WindowIsDrawn (Get-MainWindow) }
}

function Test-TaskManager {
    Stop-App
    Set-TaskManagerStartup -IsOn $false

    foreach ($start in 'first', 'second') {
        Start-App
        Confirm-Within 15 "turned off in Task Manager, the $start start opens" { Test-WindowIsDrawn (Get-MainWindow) }
        Add-Check "turned off in Task Manager, it stays off after the $start start" (Test-TaskManagerStartupIsOff)
        Confirm-Within 5 "turned off in Task Manager, the app's setting is off after the $start start" {
            (Get-Settings).startsWithWindows -eq $false
        }
        Save-Screenshot "turned off in Task Manager, $start start"
        Stop-App
    }

    Set-TaskManagerStartup -IsOn $true
    Start-App
    Confirm-Within 15 "turned on again in Task Manager, the app's setting is on" {
        (Get-Settings).startsWithWindows -eq $true
    }
}

# with the app open in the tray, as a player would
function Test-Uninstall {
    $app = Get-InstalledApp
    Start-AsPlayer $app.Uninstaller '/S' | Out-Null
    Confirm-Within 30 'uninstalling closes the app and removes the program' {
        @(Get-AppProcess).Count -eq 0 -and -not (Test-Path $app.Program)
    }
    Confirm-Within 10 'uninstalling removes its folder, start menu entry and registration' {
        -not (Test-Path $app.Folder) -and -not (Test-Path $StartMenuEntry) -and -not (Get-InstalledApp)
    }
    Confirm-Within 5 'uninstalling removes the start with Windows entry' { -not (Get-RunCommand) }
    Save-Screenshot 'uninstalled'

    $leftovers = $ConfigFolder, $DataFolder | Where-Object { Test-Path $_ } | Get-ChildItem -Force | ForEach-Object {
        $size = (Get-ChildItem $_ -Recurse -File -Force | Measure-Object Length -Sum).Sum
        '{0} ({1:0.0} MB)' -f $_.FullName, ($size / 1MB)
    }
    Write-Host "left behind by uninstalling:`n$($leftovers -join "`n")"
    $leftovers | Set-Content (Join-Path $Evidence 'left-behind.txt')
}

# also what the installer's window does by default when a player runs a newer one by hand
function Test-InstallingAgain {
    Install-Silently $Installer
    Start-App
    Confirm-Within 15 'installed again, the app opens' { Test-WindowIsDrawn (Get-MainWindow) }
    Confirm-Within 5 'installed again, it still starts with Windows' {
        (Get-RunCommand) -and (Get-Settings).startsWithWindows -eq $true
    }
    Save-Screenshot 'installed again'
}

Start-Evidence $Evidence

try {
    Test-FirstStart
    Test-ClosingAndOpening
    Test-StartWithWindows
    Test-TaskManager
    Test-Uninstall
    Test-InstallingAgain

    $errors = @(Get-LogLine 'ERROR')
    Add-Check 'the app logs no errors' ($errors.Count -eq 0) ($errors -join ' ')
} catch {
    Add-Check 'the checks ran to the end' $false "$_ $($_.ScriptStackTrace)"
} finally {
    Stop-App
    Complete-Evidence "BrawlTome $Version installed"
}
