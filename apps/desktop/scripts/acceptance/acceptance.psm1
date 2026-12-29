# what the acceptance checks share: checks that are recorded, screenshots, and the installed app as a player has it

Set-StrictMode -Version 3
$ErrorActionPreference = 'Stop'

$ProcessName = 'brawltome-desktop'
$AppIdentifier = 'com.brawltome.overlay'
$PlayerName = 'player'
$PlayerFolder = "$env:SystemDrive\Users\$PlayerName"
$ConfigFolder = "$PlayerFolder\AppData\Roaming\$AppIdentifier"
$DataFolder = "$PlayerFolder\AppData\Local\$AppIdentifier"
$StartMenuEntry = "$PlayerFolder\AppData\Roaming\Microsoft\Windows\Start Menu\Programs\BrawlTome.lnk"
$SettingsFile = "$ConfigFolder\settings.json"
$LogFolder = "$DataFolder\logs"

$playerPassword = $null
$playerRegistry = $null
$evidenceFolder = $null
$checks = [System.Collections.Generic.List[object]]::new()
$screenshotCount = 0

Add-Type -AssemblyName System.Drawing, System.Windows.Forms
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;

public record DesktopWindow(IntPtr Handle, uint ProcessId, string Title, int Left, int Top, int Width, int Height);

public static class Desktop
{
    [StructLayout(LayoutKind.Sequential)]
    private struct Rect { public int Left, Top, Right, Bottom; }

    private delegate bool WindowCallback(IntPtr window, IntPtr parameter);

    [DllImport("user32.dll")] private static extern bool EnumWindows(WindowCallback callback, IntPtr parameter);
    [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] private static extern bool IsIconic(IntPtr window);
    [DllImport("user32.dll")] private static extern bool GetWindowRect(IntPtr window, out Rect rect);
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr window, out uint processId);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetWindowText(IntPtr window, StringBuilder text, int length);
    [DllImport("user32.dll")] private static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll")] private static extern void mouse_event(uint flags, uint x, uint y, uint data, UIntPtr extra);

    public static List<DesktopWindow> VisibleWindows()
    {
        var windows = new List<DesktopWindow>();

        EnumWindows((window, _) =>
        {
            if (!IsWindowVisible(window) || IsIconic(window) || !GetWindowRect(window, out var rect)) return true;

            var title = new StringBuilder(256);
            GetWindowText(window, title, title.Capacity);
            GetWindowThreadProcessId(window, out var processId);
            windows.Add(new DesktopWindow(window, processId, title.ToString(), rect.Left, rect.Top,
                rect.Right - rect.Left, rect.Bottom - rect.Top));

            return true;
        }, IntPtr.Zero);

        return windows;
    }

    public static void Click(int x, int y)
    {
        const uint leftDown = 0x0002, leftUp = 0x0004;

        SetCursorPos(x, y);
        mouse_event(leftDown, 0, 0, 0, UIntPtr.Zero);
        mouse_event(leftUp, 0, 0, 0, UIntPtr.Zero);
    }
}
'@

function Start-Evidence {
    param([Parameter(Mandatory)] [string]$Folder)

    New-Item -ItemType Directory -Force $Folder | Out-Null
    $script:evidenceFolder = (Resolve-Path $Folder).Path

    # a runner starts at 1024x768
    if (Get-Command Set-DisplayResolution -ErrorAction SilentlyContinue) {
        Set-DisplayResolution -Width 1920 -Height 1080 -Force | Out-Null
    }

    (New-Object -ComObject Shell.Application).MinimizeAll()
    New-Player
}

# a runner's own account is the administrator, and Windows, the installer and the app all treat that one differently;
# most players have an account like this one
function New-Player {
    $password = ConvertTo-SecureString "$(New-Guid)-Aa1" -AsPlainText -Force
    $account = New-LocalUser $PlayerName -Password $password
    $usersGroup = 'S-1-5-32-545'
    Add-LocalGroupMember -SID $usersGroup -Member $account

    $script:playerPassword = $password
    $script:playerRegistry = "Registry::HKEY_USERS\$($account.SID)\Software\Microsoft\Windows\CurrentVersion"

    # the account's registry is only there while one of its programs runs
    Start-AsPlayer 'cmd.exe' '/c pause' | Out-Null

    $deadline = (Get-Date).AddSeconds(60)

    while (-not (Test-Path $playerRegistry)) {
        if ((Get-Date) -gt $deadline) {
            throw 'the account for the player has no registry after 60 s'
        }

        Start-Sleep -Milliseconds 250
    }
}

function Add-Check {
    param([string]$Name, [bool]$HasPassed, [string]$Detail)

    $checks.Add([pscustomobject]@{ Name = $Name; HasPassed = $HasPassed; Detail = $Detail })
    $verdict = $HasPassed ? 'ok  ' : 'FAIL'
    Write-Host "$verdict $Name$($Detail ? ": $Detail" : '')"

    if (-not $HasPassed) {
        Save-Screenshot "failed $Name"
    }
}

# passes as soon as the condition holds; what the condition throws counts as not yet
function Confirm-Within {
    param([int]$Seconds, [string]$Name, [scriptblock]$Condition)

    $startedAt = Get-Date
    $reason = "not within $Seconds s"

    do {
        try {
            if (& $Condition) {
                Add-Check $Name $true ('after {0:0.0} s' -f ((Get-Date) - $startedAt).TotalSeconds)
                return
            }
        } catch {
            $reason = "not within $Seconds s, $_"
        }

        Start-Sleep -Milliseconds 250
    } while (((Get-Date) - $startedAt).TotalSeconds -lt $Seconds)

    Add-Check $Name $false $reason
}

# passes only when the condition holds the whole time
function Confirm-Throughout {
    param([int]$Seconds, [string]$Name, [scriptblock]$Condition)

    $startedAt = Get-Date

    do {
        if (-not (& $Condition)) {
            Add-Check $Name $false ('no longer after {0:0.0} s' -f ((Get-Date) - $startedAt).TotalSeconds)
            return
        }

        Start-Sleep -Milliseconds 250
    } while (((Get-Date) - $startedAt).TotalSeconds -lt $Seconds)

    Add-Check $Name $true "for $Seconds s"
}

function Save-Screenshot {
    param([Parameter(Mandatory)] [string]$Name)

    $script:screenshotCount++
    $fileName = '{0:00}-{1}.png' -f $screenshotCount, ($Name.ToLower() -replace '[^a-z0-9.]+', '-')
    $screen = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
    $bitmap = [System.Drawing.Bitmap]::new($screen.Width, $screen.Height)
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)

    $graphics.CopyFromScreen($screen.Location, [System.Drawing.Point]::Empty, $screen.Size)
    $bitmap.Save((Join-Path $evidenceFolder $fileName), [System.Drawing.Imaging.ImageFormat]::Png)
    $graphics.Dispose()
    $bitmap.Dispose()
}

# not Start-Process, which gives the player's programs this account's folders in their environment
function Start-AsPlayer {
    param([Parameter(Mandatory)] [string]$Path, [string]$Arguments)

    $start = [System.Diagnostics.ProcessStartInfo]::new($Path, $Arguments)
    $start.Domain = $env:COMPUTERNAME
    $start.UserName = $PlayerName
    $start.Password = $playerPassword
    $start.LoadUserProfile = $true
    $start.WorkingDirectory = $env:PUBLIC
    $start.CreateNoWindow = $true

    [System.Diagnostics.Process]::Start($start)
}

function Install-Silently {
    param([Parameter(Mandatory)] [string]$Installer)

    # a download of the player's own, as the runner's folders are closed to other accounts
    $download = Join-Path $env:PUBLIC 'BrawlTome-Setup.exe'
    Copy-Item $Installer $download -Force
    $install = Start-AsPlayer $download '/S'

    if (-not $install.WaitForExit(60000)) {
        throw "the installer $Installer still runs after 60 s"
    }

    if (-not (Get-InstalledApp)) {
        throw "the installer $Installer ended without registering the app"
    }
}

# what Windows lists under installed apps; nothing when it isn't installed
function Get-InstalledApp {
    $entry = Get-ItemProperty "$playerRegistry\Uninstall\BrawlTome" -ErrorAction SilentlyContinue

    if (-not $entry) {
        return
    }

    $folder = $entry.InstallLocation.Trim('"')

    [pscustomobject]@{
        Version = $entry.DisplayVersion
        Folder = $folder
        Program = Join-Path $folder "$ProcessName.exe"
        Uninstaller = $entry.UninstallString.Trim('"')
    }
}

function Get-AppProcess {
    Get-Process $ProcessName -ErrorAction SilentlyContinue
}

function Start-App {
    Start-AsPlayer (Get-InstalledApp).Program | Out-Null
}

function Start-AppFromStartMenu {
    Start-AsPlayer 'cmd.exe' "/c start `"`" `"$StartMenuEntry`"" | Out-Null
}

# the command Windows runs when the player signs in
function Start-AppWithWindows {
    if ((Get-RunCommand) -notmatch '^(?<program>.+\.exe) (?<arguments>.+)$') {
        throw "no program and arguments in the start with Windows entry: $(Get-RunCommand)"
    }

    Start-AsPlayer $Matches.program $Matches.arguments | Out-Null
}

function Get-AppWindow {
    $processIds = Get-AppProcess | ForEach-Object Id
    # the app's own message windows count as visible for Windows, but show nothing
    $messageWindowSize = 16

    [Desktop]::VisibleWindows() | Where-Object { $_.ProcessId -in $processIds -and $_.Width -gt $messageWindowSize }
}

function Get-MainWindow {
    Get-AppWindow | Where-Object Title -CEQ 'BrawlTome'
}

function Test-RunsWithoutWindow {
    return @(Get-AppProcess).Count -eq 1 -and -not (Get-AppWindow)
}

# the page is mostly its background, with the many shades of its text; a blank webview is one colour, and the desktop,
# still on screen just after the window opens, has no main colour
function Test-WindowIsDrawn {
    param([Parameter(Mandatory)] $Window)

    $bitmap = [System.Drawing.Bitmap]::new($Window.Width, $Window.Height)
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    $graphics.CopyFromScreen($Window.Left, $Window.Top, 0, 0, $bitmap.Size)
    $colours = @{}
    $sampleCount = 0

    for ($y = 0; $y -lt $Window.Height; $y += 4) {
        for ($x = 0; $x -lt $Window.Width; $x += 4) {
            $colours[$bitmap.GetPixel($x, $y).ToArgb()]++
            $sampleCount++
        }
    }

    $graphics.Dispose()
    $bitmap.Dispose()
    $backgroundCount = ($colours.Values | Measure-Object -Maximum).Maximum

    return $colours.Count -ge 100 -and $backgroundCount -ge $sampleCount / 2
}

function Stop-App {
    Get-AppProcess | Stop-Process -Force
    Get-AppProcess | Wait-Process -Timeout 10
}

function Get-RunCommand {
    (Get-Item "$playerRegistry\Run" -ErrorAction SilentlyContinue)?.GetValue('BrawlTome')
}

function Get-Settings {
    Get-Content $SettingsFile -Raw | ConvertFrom-Json
}

# the 12 bytes Task Manager keeps per startup app: 2 is on, 3 is off, then the time it was turned off
function Set-TaskManagerStartup {
    param([Parameter(Mandatory)] [bool]$IsOn)

    $bytes = [byte[]]::new(12)
    $bytes[0] = $IsOn ? 2 : 3

    if (-not $IsOn) {
        [BitConverter]::GetBytes((Get-Date).ToFileTime()).CopyTo($bytes, 4)
    }

    $key = "$playerRegistry\Explorer\StartupApproved\Run"

    if (-not (Test-Path $key)) {
        New-Item $key -Force | Out-Null
    }

    Set-ItemProperty $key -Name 'BrawlTome' -Value $bytes -Type Binary
}

function Test-TaskManagerStartupIsOff {
    $bytes = (Get-Item "$playerRegistry\Explorer\StartupApproved\Run" -ErrorAction SilentlyContinue)?.GetValue('BrawlTome')

    return $null -ne $bytes -and $bytes[0] -eq 3
}

function Get-LogLine {
    param([Parameter(Mandatory)] [string]$Level)

    if (-not (Test-Path $LogFolder)) {
        throw "The app wrote no log in $LogFolder"
    }

    Get-ChildItem $LogFolder -Filter *.log | Sort-Object LastWriteTime | Get-Content |
        Where-Object { $_ -match "\[$Level\]" }
}

# the app's logs and the summary; throws when a check failed
function Complete-Evidence {
    param([Parameter(Mandatory)] [string]$Title)

    if (Test-Path $LogFolder) {
        Copy-Item $LogFolder (Join-Path $evidenceFolder 'app-logs') -Recurse -Force
    }

    $rows = $checks | ForEach-Object {
        $detail = $_.Detail -replace '\|', '\|' -replace '\s+', ' '
        "| $($_.HasPassed ? 'ok' : '**failed**') | $($_.Name) | $detail |"
    }
    $summary = @("### $Title", '', '| Result | Check | Detail |', '| --- | --- | --- |') + $rows + ''
    $summary | Set-Content (Join-Path $evidenceFolder 'summary.md')

    if ($env:GITHUB_STEP_SUMMARY) {
        $summary | Add-Content $env:GITHUB_STEP_SUMMARY
    }

    $failed = @($checks | Where-Object { -not $_.HasPassed })

    if ($failed.Count -gt 0) {
        throw "$($failed.Count) of $($checks.Count) checks failed: $($failed.Name -join '; ')"
    }
}

Export-ModuleMember -Function *-* -Variable StartMenuEntry, SettingsFile, ConfigFolder, DataFolder
