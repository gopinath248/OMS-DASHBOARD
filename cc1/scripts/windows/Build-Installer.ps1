param()

$ErrorActionPreference = "Stop"
$workspaceRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..\")).Path
$payloadRoot = Join-Path $workspaceRoot "dist\installer-payload"
$nodeVersion = "22.17.0"
$nodeZipName = "node-v$nodeVersion-win-x64.zip"
$nodeUrl = "https://nodejs.org/dist/v$nodeVersion/$nodeZipName"
$nodeChecksumsUrl = "https://nodejs.org/dist/v$nodeVersion/SHASUMS256.txt"
$temporaryRoot = Join-Path $env:TEMP ("smartcp-installer-" + [Guid]::NewGuid().ToString("N"))

function Invoke-CheckedCommand {
    param([string]$File, [string[]]$Arguments)
    & $File @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "Command failed with exit code $LASTEXITCODE`: $File"
    }
}

New-Item -ItemType Directory -Force -Path $payloadRoot, $temporaryRoot | Out-Null
try {
    Push-Location $workspaceRoot
    try {
        Invoke-CheckedCommand "corepack" @("pnpm", "--filter", "@workspace/smart-cp", "run", "build")
        Invoke-CheckedCommand "corepack" @("pnpm", "--filter", "@workspace/smart-cp", "run", "typecheck")
        Invoke-CheckedCommand "corepack" @("pnpm", "--filter", "@workspace/api-server", "run", "build")
        Invoke-CheckedCommand "corepack" @("pnpm", "--filter", "@workspace/api-server", "run", "typecheck")
    } finally {
        Pop-Location
    }

    $servicePublish = Join-Path $payloadRoot "ServiceHost"
    dotnet publish (Join-Path $PSScriptRoot "ServiceHost\ServiceHost.csproj") -c Release -r win-x64 --self-contained true -o $servicePublish
    if ($LASTEXITCODE -ne 0) { throw "The Smart CP Windows service host could not be published." }
    Get-ChildItem -LiteralPath $servicePublish -Filter "*.pdb" -File | Remove-Item -Force

    $checksums = (Invoke-WebRequest -Uri $nodeChecksumsUrl -UseBasicParsing).Content
    $checksumLine = $checksums -split "`r?`n" | Where-Object { $_ -match "^\s*([0-9a-fA-F]{64})\s+$([Regex]::Escape($nodeZipName))\s*$" } | Select-Object -First 1
    if (-not $checksumLine) { throw "The official Node.js SHA-256 entry for $nodeZipName was not found." }
    $expectedHash = ($checksumLine.Trim() -split "\s+")[0].ToLowerInvariant()

    $nodeArchive = Join-Path $temporaryRoot $nodeZipName
    Invoke-WebRequest -Uri $nodeUrl -OutFile $nodeArchive -UseBasicParsing
    $actualHash = (Get-FileHash -LiteralPath $nodeArchive -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($actualHash -ne $expectedHash) { throw "The Node.js runtime archive failed SHA-256 verification." }

    $nodeExtract = Join-Path $temporaryRoot "node"
    Expand-Archive -LiteralPath $nodeArchive -DestinationPath $nodeExtract
    $nodeSource = Join-Path $nodeExtract "node-v$nodeVersion-win-x64"
    Copy-Item -LiteralPath (Join-Path $nodeSource "node.exe") -Destination (Join-Path $payloadRoot "node.exe") -Force
    Copy-Item -LiteralPath (Join-Path $nodeSource "LICENSE") -Destination (Join-Path $payloadRoot "NODE-LICENSE.txt") -Force

    Add-Type -AssemblyName System.Drawing
    $logoPath = Join-Path $workspaceRoot "artifacts\smart-cp\public\company-logo.png"
    $iconPath = Join-Path $payloadRoot "smartcp.ico"
    $bitmap = [System.Drawing.Bitmap]::FromFile($logoPath)
    try {
        $canvas = New-Object System.Drawing.Bitmap(256, 256, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
        try {
            $graphics = [System.Drawing.Graphics]::FromImage($canvas)
            try {
                $graphics.Clear([System.Drawing.Color]::Transparent)
                $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
                $scale = [Math]::Min(224.0 / $bitmap.Width, 224.0 / $bitmap.Height)
                $width = [Math]::Max(1, [int]($bitmap.Width * $scale))
                $height = [Math]::Max(1, [int]($bitmap.Height * $scale))
                $x = [int]((256 - $width) / 2)
                $y = [int]((256 - $height) / 2)
                $graphics.DrawImage($bitmap, $x, $y, $width, $height)
            } finally {
                $graphics.Dispose()
            }

            $pngStream = New-Object System.IO.MemoryStream
            try {
                $canvas.Save($pngStream, [System.Drawing.Imaging.ImageFormat]::Png)
                $png = $pngStream.ToArray()
                $iconBytes = New-Object byte[] (22 + $png.Length)
                $iconBytes[2] = 1
                $iconBytes[4] = 1
                $iconBytes[10] = 1
                $iconBytes[12] = 32
                [Array]::Copy([BitConverter]::GetBytes([uint32]$png.Length), 0, $iconBytes, 14, 4)
                [Array]::Copy([BitConverter]::GetBytes([uint32]22), 0, $iconBytes, 18, 4)
                [Array]::Copy($png, 0, $iconBytes, 22, $png.Length)
                [System.IO.File]::WriteAllBytes($iconPath, $iconBytes)
            } finally {
                $pngStream.Dispose()
            }
        } finally {
            $canvas.Dispose()
        }
    } finally {
        $bitmap.Dispose()
    }
} finally {
    Remove-Item -LiteralPath $temporaryRoot -Recurse -Force -ErrorAction SilentlyContinue
}

$manifest = Get-Content -LiteralPath (Join-Path $workspaceRoot "artifacts\smart-cp\package.json") -Raw | ConvertFrom-Json
$compilerCandidates = @(
    (Get-Command ISCC.exe -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source -ErrorAction SilentlyContinue),
    "C:\Program Files (x86)\Inno Setup 6\ISCC.exe",
    "C:\Program Files\Inno Setup 6\ISCC.exe"
) | Where-Object { $_ -and (Test-Path $_) }
$compiler = $compilerCandidates | Select-Object -First 1
if (-not $compiler) { throw "Inno Setup Compiler (ISCC.exe) was not found." }

$installerScript = Join-Path $workspaceRoot "SmartCP_Setup.iss"
Invoke-CheckedCommand $compiler @("/DAppVersion=$($manifest.version)", $installerScript)
Write-Output ("Installer created: " + (Join-Path $workspaceRoot "dist\installer\SmartCP_Setup.exe"))
