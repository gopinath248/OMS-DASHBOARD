param(
    [Parameter(Mandatory = $true)]
    [ValidateSet("Prepare", "Start", "Remove")]
    [string]$Action,

    [Parameter(Mandatory = $true)]
    [string]$AppDirectory,

    [Parameter(Mandatory = $true)]
    [string]$DataDirectory
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Windows.Forms

trap {
    [System.Windows.Forms.MessageBox]::Show(
        "Smart CP service setup failed: $($_.Exception.Message)",
        "Smart CP - Service setup",
        [System.Windows.Forms.MessageBoxButtons]::OK,
        [System.Windows.Forms.MessageBoxIcon]::Error
    ) | Out-Null
    exit 1
}

$serviceName = "SmartCP"
$serviceDisplayName = "Smart CP"
$serviceHost = Join-Path $AppDirectory "SmartCP.ServiceHost.exe"
$sc = Join-Path $env:SystemRoot "System32\sc.exe"

function Invoke-Sc([string[]]$Arguments) {
    & $sc @Arguments *> $null
    if ($LASTEXITCODE -ne 0) {
        throw "Windows Service Control failed while running: sc.exe $($Arguments -join ' ')."
    }
}

function Wait-ServiceState([string]$State, [int]$TimeoutSeconds = 45) {
    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    do {
        $service = Get-Service -Name $serviceName -ErrorAction SilentlyContinue
        if ($service -and $service.Status.ToString() -eq $State) { return }
        Start-Sleep -Milliseconds 500
    } until ((Get-Date) -ge $deadline)

    throw "Smart CP service did not reach state '$State' in time."
}

switch ($Action) {
    "Prepare" {
        New-Item -ItemType Directory -Force -Path $DataDirectory, (Join-Path $DataDirectory "config"), (Join-Path $DataDirectory "data"), (Join-Path $DataDirectory "logs"), (Join-Path $DataDirectory "backups") | Out-Null

        $service = Get-Service -Name $serviceName -ErrorAction SilentlyContinue
        if ($service -and $service.Status -ne "Stopped") {
            Stop-Service -Name $serviceName -Force
            Wait-ServiceState "Stopped"
        }

        if (-not $service) {
            Invoke-Sc @("create", $serviceName, "binPath=", "`"$serviceHost`"", "start=", "auto", "obj=", "NT AUTHORITY\LocalService", "DisplayName=", $serviceDisplayName)
            Invoke-Sc @("sidtype", $serviceName, "unrestricted")
        } else {
            Invoke-Sc @("config", $serviceName, "binPath=", "`"$serviceHost`"", "start=", "auto", "obj=", "NT AUTHORITY\LocalService", "DisplayName=", $serviceDisplayName)
        }

        Invoke-Sc @("sidtype", $serviceName, "unrestricted")
        Invoke-Sc @("failure", $serviceName, "reset=", "60", "actions=", "restart/5000/restart/15000/restart/60000")
        Invoke-Sc @("description", $serviceName, "Smart CP local application service")

        $icacls = Join-Path $env:SystemRoot "System32\icacls.exe"
        & $icacls $DataDirectory "/inheritance:r" "/grant:r" "*S-1-5-18:(OI)(CI)F" "*S-1-5-32-544:(OI)(CI)F" "NT SERVICE\SmartCP:(OI)(CI)M" *> $null
        if ($LASTEXITCODE -ne 0) { throw "Could not set permissions on the Smart CP data directory." }

        $configDirectory = Join-Path $DataDirectory "config"
        & $icacls $configDirectory "/inheritance:r" "/grant:r" "*S-1-5-18:(OI)(CI)F" "*S-1-5-32-544:(OI)(CI)F" "NT SERVICE\SmartCP:(OI)(CI)R" *> $null
        if ($LASTEXITCODE -ne 0) { throw "Could not set permissions on the protected configuration directory." }
    }

    "Start" {
        Start-Service -Name $serviceName
        Wait-ServiceState "Running"

        $deadline = (Get-Date).AddSeconds(90)
        $healthy = $false
        do {
            try {
                $response = Invoke-RestMethod -Uri "http://127.0.0.1:5000/api/health" -TimeoutSec 3
                $healthy = $response.status -eq "ok" -and $response.database -eq "connected"
            } catch {
                Start-Sleep -Seconds 2
            }
        } until ($healthy -or (Get-Date) -ge $deadline)

        if (-not $healthy) {
            throw "Smart CP service started but the application/database health check failed. Review C:\ProgramData\Smart CP\logs\smartcp-service.log."
        }
    }

    "Remove" {
        $service = Get-Service -Name $serviceName -ErrorAction SilentlyContinue
        if ($service) {
            if ($service.Status -ne "Stopped") {
                Stop-Service -Name $serviceName -Force
                Wait-ServiceState "Stopped"
            }

            Invoke-Sc @("delete", $serviceName)
        }
    }
}
