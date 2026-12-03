$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Windows.Forms

trap {
    [System.Windows.Forms.MessageBox]::Show(
        "PostgreSQL setup failed: $($_.Exception.Message)",
        "Smart CP - PostgreSQL setup",
        [System.Windows.Forms.MessageBoxButtons]::OK,
        [System.Windows.Forms.MessageBoxIcon]::Error
    ) | Out-Null
    exit 1
}

$postgresVersion = "17.10"
$installerUrl = "https://get.enterprisedb.com/postgresql/postgresql-17.10-1-windows-x64.exe"
$serviceName = "postgresql-x64-17"

function Get-PostgresBin {
    $installationRoot = "HKLM:\SOFTWARE\PostgreSQL\Installations"
    if (Test-Path $installationRoot) {
        foreach ($installation in Get-ChildItem $installationRoot -ErrorAction SilentlyContinue) {
            $baseDirectory = (Get-ItemProperty $installation.PSPath -ErrorAction SilentlyContinue)."Base Directory"
            if ($baseDirectory) {
                $binDirectory = Join-Path $baseDirectory "bin"
                if (Test-Path (Join-Path $binDirectory "psql.exe")) {
                    return $binDirectory
                }
            }
        }
    }

    $defaultBin = "C:\Program Files\PostgreSQL\17\bin"
    if (Test-Path (Join-Path $defaultBin "psql.exe")) {
        return $defaultBin
    }

    return $null
}

function Test-PostgresReady([string]$BinDirectory) {
    if (-not $BinDirectory) { return $false }
    & (Join-Path $BinDirectory "pg_isready.exe") -h 127.0.0.1 -p 5432 *> $null
    return $LASTEXITCODE -eq 0
}

$services = @(Get-Service -Name "postgresql*" -ErrorAction SilentlyContinue)
$postgresBin = Get-PostgresBin

if ($services.Count -gt 0) {
    $targetService = $services | Where-Object { $_.Name -eq $serviceName } | Select-Object -First 1
    if (-not $targetService) {
        throw "A PostgreSQL service already exists, but it is not PostgreSQL 17. Smart CP will not install a duplicate service."
    }

    if ($targetService.Status -ne "Running") {
        Start-Service -Name $serviceName
        $targetService.WaitForStatus("Running", [TimeSpan]::FromSeconds(60))
    }

    if (-not (Test-PostgresReady $postgresBin)) {
        throw "The existing PostgreSQL 17 service did not become ready on 127.0.0.1:5432."
    }

    exit 0
}

$portOwner = Get-NetTCPConnection -State Listen -LocalPort 5432 -ErrorAction SilentlyContinue
if ($portOwner) {
    throw "Port 5432 is already in use, but no PostgreSQL 17 service was detected. Resolve the port conflict before installing."
}

[System.Windows.Forms.MessageBox]::Show(
    "The official PostgreSQL 17.10 installer will now open. Select PostgreSQL Server and Command Line Tools. Leave pgAdmin and StackBuilder unselected. Use port 5432 and remember the PostgreSQL administrator password for the next setup step.",
    "Smart CP - PostgreSQL setup",
    [System.Windows.Forms.MessageBoxButtons]::OK,
    [System.Windows.Forms.MessageBoxIcon]::Information
) | Out-Null

$installerPath = Join-Path $env:TEMP "postgresql-17.10-1-windows-x64.exe"
try {
    Invoke-WebRequest -Uri $installerUrl -OutFile $installerPath -UseBasicParsing

    $signature = Get-AuthenticodeSignature -FilePath $installerPath
    if ($signature.Status -ne "Valid" -or $signature.SignerCertificate.Subject -notmatch "EnterpriseDB") {
        throw "The PostgreSQL installer signature could not be verified as an official EDB signature. The installer was not run."
    }

    $process = Start-Process -FilePath $installerPath -Wait -PassThru
    if ($process.ExitCode -ne 0) {
        throw "The PostgreSQL installer returned exit code $($process.ExitCode)."
    }
}
finally {
    if (Test-Path $installerPath) {
        Remove-Item -LiteralPath $installerPath -Force
    }
}

$deadline = (Get-Date).AddSeconds(90)
do {
    Start-Sleep -Seconds 2
    $postgresBin = Get-PostgresBin
    $targetService = Get-Service -Name $serviceName -ErrorAction SilentlyContinue
} until (($targetService -and $targetService.Status -eq "Running" -and (Test-PostgresReady $postgresBin)) -or (Get-Date) -ge $deadline)

if (-not $targetService -or $targetService.Status -ne "Running" -or -not (Test-PostgresReady $postgresBin)) {
    throw "PostgreSQL 17.10 did not start on 127.0.0.1:5432. Confirm the installer selected port 5432 and installed the Server and Command Line Tools."
}

Write-Output "PostgreSQL is ready on 127.0.0.1:5432."
