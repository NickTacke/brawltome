# makes this computer take a local folder for github.com, so a released app finds the release under test in its feed

Set-StrictMode -Version 3
$ErrorActionPreference = 'Stop'

$HostsFile = "$env:SystemRoot\System32\drivers\etc\hosts"
$HostsLine = '127.0.0.1 github.com # BrawlTome acceptance'
$RepositoryPath = 'NickTacke/brawltome/releases'
# each app version reads one of these: 0.1 the first, 0.2 and later the second
$FeedPaths = 'latest/download/latest.json', 'download/desktop-latest/latest.json'

$folder = $null
$server = $null
$certificate = $null

function Start-Feed {
    param([Parameter(Mandatory)] [string]$Folder, [Parameter(Mandatory)] [string]$RequestLog)

    $script:folder = $Folder
    New-Item -ItemType Directory -Force $Folder | Out-Null
    New-Item -ItemType File -Force $RequestLog | Out-Null

    $certificatePath, $keyPath = New-TrustedCertificate
    Add-Content $HostsFile $HostsLine
    Clear-DnsClientCache

    $arguments = 'run', (Join-Path $PSScriptRoot 'feed.ts'), $Folder, $certificatePath, $keyPath, $RequestLog
    $script:server = Start-Process bun -ArgumentList $arguments -PassThru -NoNewWindow
}

# the key stays in a temp file until Stop-Feed, and the certificate ends by itself after two hours
function New-TrustedCertificate {
    $key = [System.Security.Cryptography.RSA]::Create(2048)
    $request = [System.Security.Cryptography.X509Certificates.CertificateRequest]::new(
        'CN=github.com', $key, 'SHA256', [System.Security.Cryptography.RSASignaturePadding]::Pkcs1)
    $names = [System.Security.Cryptography.X509Certificates.SubjectAlternativeNameBuilder]::new()
    $names.AddDnsName('github.com')
    $request.CertificateExtensions.Add($names.Build())
    $script:certificate = $request.CreateSelfSigned((Get-Date).AddHours(-1), (Get-Date).AddHours(2))

    $certificatePath = Join-Path $env:TEMP 'acceptance-feed.pem'
    $keyPath = Join-Path $env:TEMP 'acceptance-feed.key'
    Set-Content $certificatePath $certificate.ExportCertificatePem()
    Set-Content $keyPath $key.ExportPkcs8PrivateKeyPem()

    Edit-TrustedRoot { param($store) $store.Add($certificate) }

    return $certificatePath, $keyPath
}

function Edit-TrustedRoot {
    param([scriptblock]$Change)

    $store = [System.Security.Cryptography.X509Certificates.X509Store]::new('Root', 'LocalMachine')
    $store.Open('ReadWrite')
    & $Change $store
    $store.Close()
}

# announces a release in both feeds and serves its installer, as a published release would
function Publish-ToFeed {
    param([Parameter(Mandatory)] [string]$LatestJson, [string]$Installer)

    $release = Get-Content $LatestJson -Raw | ConvertFrom-Json

    if ($Installer) {
        $installerPath = ([uri]$release.platforms.'windows-x86_64'.url).AbsolutePath
        Copy-ToFeed $Installer $installerPath
    }

    foreach ($feedPath in $FeedPaths) {
        Copy-ToFeed $LatestJson "/$RepositoryPath/$feedPath"
    }
}

function Copy-ToFeed {
    param([string]$File, [string]$UrlPath)

    $destination = Join-Path $folder $UrlPath
    New-Item -ItemType Directory -Force (Split-Path $destination) | Out-Null
    Copy-Item $File $destination -Force
}

# asked the way the app asks, over https and by name, so a feed the app can't reach stops the run here
function Wait-Feed {
    param([Parameter(Mandatory)] [string]$Version)

    $deadline = (Get-Date).AddSeconds(20)

    do {
        try {
            $announced = Invoke-RestMethod "https://github.com/$RepositoryPath/$($FeedPaths[0])" -TimeoutSec 5

            if ($announced.version -eq $Version) {
                return
            }
        } catch {
            $lastError = $_
        }

        Start-Sleep -Milliseconds 500
    } while ((Get-Date) -lt $deadline)

    throw "the local feed does not announce $Version`: $lastError"
}

function Stop-Feed {
    # one step that fails must not keep the others from running
    $ErrorActionPreference = 'Continue'

    if ($server) {
        Stop-Process $server -Force
    }

    if ($certificate) {
        Edit-TrustedRoot { param($store) $store.Remove($certificate) }
    }

    $otherLines = @(Get-Content $HostsFile | Where-Object { $_ -ne $HostsLine })
    Set-Content $HostsFile $otherLines
    Clear-DnsClientCache
    Remove-Item (Join-Path $env:TEMP 'acceptance-feed.*') -Force
}

function Test-FeedIsGone {
    $isTrusted = $certificate -and (Test-Path "Cert:\LocalMachine\Root\$($certificate.Thumbprint)")
    $isRedirected = (Get-Content $HostsFile) -contains $HostsLine

    return -not $isTrusted -and -not $isRedirected
}

Export-ModuleMember -Function Start-Feed, Publish-ToFeed, Wait-Feed, Stop-Feed, Test-FeedIsGone
