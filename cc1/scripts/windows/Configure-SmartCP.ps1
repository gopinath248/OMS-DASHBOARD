param(
    [Parameter(Mandatory = $true)]
    [string]$AppDirectory,

    [Parameter(Mandatory = $true)]
    [string]$DataDirectory
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

trap {
    [System.Windows.Forms.MessageBox]::Show(
        "Smart CP database setup failed: $($_.Exception.Message)",
        "Smart CP - Database setup",
        [System.Windows.Forms.MessageBoxButtons]::OK,
        [System.Windows.Forms.MessageBoxIcon]::Error
    ) | Out-Null
    exit 1
}

$databaseName = "smart_cp"
$applicationUser = "smart_cp_app"
$configPath = Join-Path $DataDirectory "config\service.dpapi"
$serviceHost = Join-Path $AppDirectory "SmartCP.ServiceHost.exe"
$node = Join-Path $AppDirectory "node.exe"
$postgresBin = "C:\Program Files\PostgreSQL\17\bin"
$psql = Join-Path $postgresBin "psql.exe"
$pgDump = Join-Path $postgresBin "pg_dump.exe"
$pgRestore = Join-Path $postgresBin "pg_restore.exe"

function Show-InputForm {
    param(
        [string]$Title,
        [object[]]$Fields
    )

    $form = New-Object System.Windows.Forms.Form
    $form.Text = $Title
    $form.StartPosition = "CenterScreen"
    $form.FormBorderStyle = "FixedDialog"
    $form.MaximizeBox = $false
    $form.MinimizeBox = $false
    $form.ClientSize = New-Object System.Drawing.Size(490, [Math]::Max(190, 100 + 52 * $Fields.Count))

    $controls = @{}
    $y = 18
    foreach ($field in $Fields) {
        $label = New-Object System.Windows.Forms.Label
        $label.Text = $field.Label
        $label.Location = New-Object System.Drawing.Point(16, $y)
        $label.Size = New-Object System.Drawing.Size(455, 20)
        $null = $form.Controls.Add($label)

        $input = New-Object System.Windows.Forms.TextBox
        $input.Location = New-Object System.Drawing.Point(16, ($y + 21))
        $input.Size = New-Object System.Drawing.Size(455, 24)
        $input.Text = $field.Default
        if ($field.Secret) { $input.UseSystemPasswordChar = $true }
        $null = $form.Controls.Add($input)
        $controls[$field.Name] = $input
        $y += 52
    }

    $ok = New-Object System.Windows.Forms.Button
    $ok.Text = "Continue"
    $ok.DialogResult = [System.Windows.Forms.DialogResult]::OK
    $ok.Location = New-Object System.Drawing.Point(292, ($y + 2))
    $null = $form.Controls.Add($ok)

    $cancel = New-Object System.Windows.Forms.Button
    $cancel.Text = "Cancel"
    $cancel.DialogResult = [System.Windows.Forms.DialogResult]::Cancel
    $cancel.Location = New-Object System.Drawing.Point(376, ($y + 2))
    $null = $form.Controls.Add($cancel)
    $form.AcceptButton = $ok
    $form.CancelButton = $cancel

    if ($form.ShowDialog() -ne [System.Windows.Forms.DialogResult]::OK) {
        $form.Dispose()
        throw "Smart CP database configuration was cancelled."
    }

    $result = @{}
    foreach ($name in $controls.Keys) {
        $result[$name] = $controls[$name].Text
    }
    $form.Dispose()
    return $result
}

function Get-PostgresBin {
    $installationRoot = "HKLM:\SOFTWARE\PostgreSQL\Installations"
    if (Test-Path $installationRoot) {
        foreach ($installation in Get-ChildItem $installationRoot -ErrorAction SilentlyContinue) {
            $baseDirectory = (Get-ItemProperty $installation.PSPath -ErrorAction SilentlyContinue)."Base Directory"
            if ($baseDirectory) {
                $candidate = Join-Path $baseDirectory "bin"
                if (Test-Path (Join-Path $candidate "psql.exe")) { return $candidate }
            }
        }
    }

    if (Test-Path (Join-Path $postgresBin "psql.exe")) { return $postgresBin }
    throw "PostgreSQL 17 Command Line Tools were not found."
}

function Invoke-Psql {
    param(
        [string]$Database,
        [string]$User,
        [string]$Password,
        [string[]]$Arguments
    )

    $previousPassword = $env:PGPASSWORD
    $env:PGPASSWORD = $Password
    try {
        $result = & $psql -X -w -h 127.0.0.1 -p 5432 -U $User -d $Database @Arguments 2>$null
        $exitCode = $LASTEXITCODE
        if ($exitCode -ne 0) {
            throw "Could not complete a PostgreSQL operation as '$User'. Check the username, password, and server status."
        }
        return [string]::Join("`n", @($result))
    } finally {
        if ($null -eq $previousPassword) { Remove-Item Env:\PGPASSWORD -ErrorAction SilentlyContinue }
        else { $env:PGPASSWORD = $previousPassword }
    }
}

function Invoke-SqlFile {
    param(
        [string]$Database,
        [string]$User,
        [string]$Password,
        [string]$FilePath,
        [string[]]$AdditionalArguments = @()
    )

    $previousPassword = $env:PGPASSWORD
    $env:PGPASSWORD = $Password
    try {
        $result = & $psql -X -w -v "ON_ERROR_STOP=1" -h 127.0.0.1 -p 5432 -U $User -d $Database @AdditionalArguments -f $FilePath 2>$null
        $exitCode = $LASTEXITCODE
        if ($exitCode -ne 0) {
            throw "PostgreSQL setup failed. The existing database was not deleted or recreated."
        }
        return $result
    } finally {
        if ($null -eq $previousPassword) { Remove-Item Env:\PGPASSWORD -ErrorAction SilentlyContinue }
        else { $env:PGPASSWORD = $previousPassword }
    }
}

function New-RandomSecret {
    $bytes = New-Object byte[] 48
    $generator = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try { $generator.GetBytes($bytes) }
    finally { $generator.Dispose() }
    return [Convert]::ToBase64String($bytes)
}

function Set-EnvironmentValue {
    param([string]$Name, [string]$Value)
    [Environment]::SetEnvironmentVariable($Name, $Value, "Process")
}

function Protect-ServiceConfiguration([hashtable]$Configuration) {
    $json = $Configuration | ConvertTo-Json -Compress
    $process = New-Object System.Diagnostics.Process
    $process.StartInfo.FileName = $serviceHost
    $process.StartInfo.Arguments = "--protect-config `"$configPath`""
    $process.StartInfo.UseShellExecute = $false
    $process.StartInfo.RedirectStandardInput = $true
    $process.StartInfo.RedirectStandardOutput = $true
    $process.StartInfo.RedirectStandardError = $true
    if (-not $process.Start()) { throw "Could not protect the Smart CP configuration." }
    $process.StandardInput.Write($json)
    $process.StandardInput.Close()
    $stdout = $process.StandardOutput.ReadToEnd()
    $stderr = $process.StandardError.ReadToEnd()
    $process.WaitForExit()
    if ($process.ExitCode -ne 0) {
        throw "Windows DPAPI could not save the Smart CP configuration. $stderr"
    }
}

$binDirectory = Get-PostgresBin
$psql = Join-Path $binDirectory "psql.exe"
$pgDump = Join-Path $binDirectory "pg_dump.exe"
$pgRestore = Join-Path $binDirectory "pg_restore.exe"
if (-not (Test-Path $pgDump) -or -not (Test-Path $pgRestore)) {
    throw "PostgreSQL Command Line Tools (including pg_dump and pg_restore) are required."
}

$administrator = Show-InputForm "Smart CP - PostgreSQL administrator" @(
    @{ Name = "AdminUser"; Label = "PostgreSQL administrator username"; Default = "postgres"; Secret = $false },
    @{ Name = "AdminPassword"; Label = "PostgreSQL administrator password"; Default = ""; Secret = $true }
)
$adminUser = $administrator.AdminUser.Trim()
$adminPassword = $administrator.AdminPassword
if (-not $adminUser -or -not $adminPassword) {
    throw "A PostgreSQL administrator username and password are required."
}

try {
    $serverVersion = [int](Invoke-Psql "postgres" $adminUser $adminPassword @("-A", "-t", "-c", "SELECT current_setting('server_version_num')"))
    if ($serverVersion -lt 170010 -or $serverVersion -ge 180000) {
        throw "Smart CP requires PostgreSQL 17.10 or later in the PostgreSQL 17 series. No database changes were made."
    }

    $databaseExists = (Invoke-Psql "postgres" $adminUser $adminPassword @("-A", "-t", "-c", "SELECT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'smart_cp')")).Trim() -eq "t"
    $roleExists = (Invoke-Psql "postgres" $adminUser $adminPassword @("-A", "-t", "-c", "SELECT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'smart_cp_app')")).Trim() -eq "t"
    if ($roleExists) {
        $roleIsPrivileged = (Invoke-Psql "postgres" $adminUser $adminPassword @("-A", "-t", "-c", "SELECT rolsuper OR rolcreatedb OR rolcreaterole OR rolbypassrls FROM pg_roles WHERE rolname = 'smart_cp_app'")).Trim() -eq "t"
        if ($roleIsPrivileged) {
            throw "The existing smart_cp_app role has administrator-level privileges. Smart CP will not use or modify it."
        }
    }
    $hasProtectedConfig = $false
    if (Test-Path $configPath) {
        & $serviceHost --validate-config $configPath *> $null
        if ($LASTEXITCODE -ne 0) {
            throw "The existing protected Smart CP configuration could not be read. It has not been overwritten."
        }
        $hasProtectedConfig = $true
    }

    $appPassword = $null
    if (-not $roleExists -or -not $hasProtectedConfig) {
        $applicationCredentials = Show-InputForm "Smart CP - Application credentials" @(
            @{ Name = "AppPassword"; Label = "Smart CP database password (minimum 16 characters)"; Default = ""; Secret = $true }
        )
        $appPassword = $applicationCredentials.AppPassword
        if ($appPassword.Length -lt 16) {
            throw "The Smart CP database password must contain at least 16 characters."
        }
    }

    $backupPath = $null
    if ($databaseExists) {
        $backupDirectory = Join-Path $DataDirectory "backups"
        New-Item -ItemType Directory -Force -Path $backupDirectory | Out-Null
        $timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
        $backupPath = Join-Path $backupDirectory "smart_cp-$timestamp.dump"

        $previousPassword = $env:PGPASSWORD
        $env:PGPASSWORD = $adminPassword
        try {
            & $pgDump --no-password --host=127.0.0.1 --port=5432 --username=$adminUser --format=custom --file=$backupPath $databaseName *> $null
            if ($LASTEXITCODE -ne 0 -or -not (Test-Path $backupPath) -or (Get-Item $backupPath).Length -eq 0) {
                throw "A verified backup of the existing smart_cp database could not be created. Schema initialization was stopped."
            }
            & $pgRestore --list $backupPath *> $null
            if ($LASTEXITCODE -ne 0) {
                throw "The smart_cp backup could not be verified. Schema initialization was stopped."
            }
        } finally {
            if ($null -eq $previousPassword) { Remove-Item Env:\PGPASSWORD -ErrorAction SilentlyContinue }
            else { $env:PGPASSWORD = $previousPassword }
        }

        $icacls = Join-Path $env:SystemRoot "System32\icacls.exe"
        & $icacls $backupDirectory "/inheritance:r" "/grant:r" "*S-1-5-18:(OI)(CI)F" "*S-1-5-32-544:(OI)(CI)F" *> $null
        if ($LASTEXITCODE -ne 0) { throw "Could not restrict access to the database backup." }
    }

    $restorePath = $null
    if (-not $databaseExists) {
        $restoreChoice = [System.Windows.Forms.MessageBox]::Show(
            "A new smart_cp database will be created. Do you want to restore a PostgreSQL custom-format backup into this new, empty database?",
            "Smart CP - Optional database restore",
            [System.Windows.Forms.MessageBoxButtons]::YesNo,
            [System.Windows.Forms.MessageBoxIcon]::Question
        )
        if ($restoreChoice -eq [System.Windows.Forms.DialogResult]::Yes) {
            $dialog = New-Object System.Windows.Forms.OpenFileDialog
            $dialog.Title = "Select a verified PostgreSQL custom-format backup"
            $dialog.Filter = "PostgreSQL custom backups (*.dump;*.backup)|*.dump;*.backup|All files (*.*)|*.*"
            if ($dialog.ShowDialog() -ne [System.Windows.Forms.DialogResult]::OK) {
                throw "Database restore was selected, but no backup file was chosen."
            }

            $restorePath = $dialog.FileName
            & $pgRestore --list $restorePath *> $null
            if ($LASTEXITCODE -ne 0) {
                throw "The selected file is not a valid PostgreSQL custom-format backup."
            }

            $confirmation = [System.Windows.Forms.MessageBox]::Show(
                "Restore this backup only into the newly created empty smart_cp database? No existing database will be overwritten.",
                "Confirm database restore",
                [System.Windows.Forms.MessageBoxButtons]::YesNo,
                [System.Windows.Forms.MessageBoxIcon]::Warning
            )
            if ($confirmation -ne [System.Windows.Forms.DialogResult]::Yes) {
                throw "Database restore was not confirmed."
            }
        }
    }

    $placeholderPassword = if ($appPassword) { $appPassword } else { New-RandomSecret }
    $environmentSqlPassword = $env:SMART_CP_DB_PASSWORD
    Set-EnvironmentValue "SMART_CP_DB_PASSWORD" $placeholderPassword

    $roleAndDatabaseSql = Join-Path $env:TEMP ("smartcp-db-setup-" + [Guid]::NewGuid().ToString("N") + ".sql")
    @'
\set ON_ERROR_STOP on
\getenv app_password SMART_CP_DB_PASSWORD
SELECT format('CREATE ROLE smart_cp_app LOGIN PASSWORD %L', :'app_password')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'smart_cp_app')
\gexec
SELECT format('CREATE DATABASE smart_cp OWNER %I', :'admin_user')
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'smart_cp')
\gexec
'@ | Set-Content -LiteralPath $roleAndDatabaseSql -Encoding ASCII

    try {
        Invoke-SqlFile "postgres" $adminUser $adminPassword $roleAndDatabaseSql @("-v", "admin_user=$adminUser") | Out-Null
    } finally {
        Remove-Item -LiteralPath $roleAndDatabaseSql -Force -ErrorAction SilentlyContinue
        if ($null -eq $environmentSqlPassword) { Remove-Item Env:\SMART_CP_DB_PASSWORD -ErrorAction SilentlyContinue }
        else { Set-EnvironmentValue "SMART_CP_DB_PASSWORD" $environmentSqlPassword }
    }

    if ($restorePath) {
        $previousPassword = $env:PGPASSWORD
        $env:PGPASSWORD = $adminPassword
        try {
            & $pgRestore --no-owner --no-acl --exit-on-error --host=127.0.0.1 --port=5432 --username=$adminUser --dbname=$databaseName $restorePath *> $null
            if ($LASTEXITCODE -ne 0) {
                throw "The selected backup could not be restored. The existing smart_cp database was not touched."
            }
        } finally {
            if ($null -eq $previousPassword) { Remove-Item Env:\PGPASSWORD -ErrorAction SilentlyContinue }
            else { $env:PGPASSWORD = $previousPassword }
        }
    }

    $previousDatabase = $env:DB_NAME
    $previousDbUser = $env:DB_USER
    $previousDbPassword = $env:DB_PASSWORD
    $env:DB_HOST = "127.0.0.1"
    $env:DB_PORT = "5432"
    $env:DB_NAME = $databaseName
    $env:DB_USER = $adminUser
    $env:DB_PASSWORD = $adminPassword
    try {
        & $node (Join-Path $AppDirectory "api\initialize-database.mjs") *> $null
        if ($LASTEXITCODE -ne 0) {
            throw "Smart CP database initialization failed. The pre-initialization backup was preserved."
        }
    } finally {
        if ($null -eq $previousDatabase) { Remove-Item Env:\DB_NAME -ErrorAction SilentlyContinue } else { $env:DB_NAME = $previousDatabase }
        if ($null -eq $previousDbUser) { Remove-Item Env:\DB_USER -ErrorAction SilentlyContinue } else { $env:DB_USER = $previousDbUser }
        if ($null -eq $previousDbPassword) { Remove-Item Env:\DB_PASSWORD -ErrorAction SilentlyContinue } else { $env:DB_PASSWORD = $previousDbPassword }
    }

    $superAdminExists = (Invoke-Psql $databaseName $adminUser $adminPassword @(
        "-A", "-t", "-c", "SELECT EXISTS (SELECT 1 FROM users WHERE role::text = 'SUPER_ADMIN')"
    )).Trim() -eq "t"
    if (-not $superAdminExists) {
        $initialSuperAdmin = Show-InputForm "Smart CP - Initial Super Admin" @(
            @{ Name = "SuperAdminUsername"; Label = "Initial Super Admin username"; Default = ""; Secret = $false },
            @{ Name = "SuperAdminPassword"; Label = "Password (8+ chars, upper/lowercase, number, symbol)"; Default = ""; Secret = $true },
            @{ Name = "SuperAdminPasswordConfirm"; Label = "Confirm Super Admin password"; Default = ""; Secret = $true },
            @{ Name = "SuperAdminFullName"; Label = "Super Admin full name"; Default = "System Super Administrator"; Secret = $false },
            @{ Name = "SuperAdminEmail"; Label = "Super Admin email"; Default = "superadmin@smartcp.local"; Secret = $false }
        )

        if ($initialSuperAdmin.SuperAdminPassword -cne $initialSuperAdmin.SuperAdminPasswordConfirm) {
            throw "The Super Admin passwords do not match."
        }
        if ($initialSuperAdmin.SuperAdminUsername -notmatch '^[A-Za-z0-9._-]+$') {
            throw "The Super Admin username may contain only letters, numbers, dots, underscores, and hyphens."
        }
        if ($initialSuperAdmin.SuperAdminEmail -notmatch '^[^\s@]+@[^\s@]+\.[^\s@]+$') {
            throw "Enter a valid Super Admin email address."
        }

        $previousSuperAdminUsername = $env:SUPER_ADMIN_USERNAME
        $previousSuperAdminPassword = $env:SUPER_ADMIN_PASSWORD
        $previousSuperAdminFullName = $env:SUPER_ADMIN_FULL_NAME
        $previousSuperAdminEmail = $env:SUPER_ADMIN_EMAIL
        $previousBootstrapDbHost = $env:DB_HOST
        $previousBootstrapDbPort = $env:DB_PORT
        $previousBootstrapDbName = $env:DB_NAME
        $previousBootstrapDbUser = $env:DB_USER
        $previousBootstrapDbPassword = $env:DB_PASSWORD
        $env:DB_HOST = "127.0.0.1"
        $env:DB_PORT = "5432"
        $env:DB_NAME = $databaseName
        $env:DB_USER = $adminUser
        $env:DB_PASSWORD = $adminPassword
        $env:SUPER_ADMIN_USERNAME = $initialSuperAdmin.SuperAdminUsername
        $env:SUPER_ADMIN_PASSWORD = $initialSuperAdmin.SuperAdminPassword
        $env:SUPER_ADMIN_FULL_NAME = $initialSuperAdmin.SuperAdminFullName
        $env:SUPER_ADMIN_EMAIL = $initialSuperAdmin.SuperAdminEmail
        try {
            & $node (Join-Path $AppDirectory "api\bootstrap-superadmin.mjs") *> $null
            if ($LASTEXITCODE -ne 0) {
                throw "Initial Super Admin creation failed. Existing accounts were not modified."
            }
        } finally {
            if ($null -eq $previousSuperAdminUsername) { Remove-Item Env:\SUPER_ADMIN_USERNAME -ErrorAction SilentlyContinue } else { $env:SUPER_ADMIN_USERNAME = $previousSuperAdminUsername }
            if ($null -eq $previousSuperAdminPassword) { Remove-Item Env:\SUPER_ADMIN_PASSWORD -ErrorAction SilentlyContinue } else { $env:SUPER_ADMIN_PASSWORD = $previousSuperAdminPassword }
            if ($null -eq $previousSuperAdminFullName) { Remove-Item Env:\SUPER_ADMIN_FULL_NAME -ErrorAction SilentlyContinue } else { $env:SUPER_ADMIN_FULL_NAME = $previousSuperAdminFullName }
            if ($null -eq $previousSuperAdminEmail) { Remove-Item Env:\SUPER_ADMIN_EMAIL -ErrorAction SilentlyContinue } else { $env:SUPER_ADMIN_EMAIL = $previousSuperAdminEmail }
            if ($null -eq $previousBootstrapDbHost) { Remove-Item Env:\DB_HOST -ErrorAction SilentlyContinue } else { $env:DB_HOST = $previousBootstrapDbHost }
            if ($null -eq $previousBootstrapDbPort) { Remove-Item Env:\DB_PORT -ErrorAction SilentlyContinue } else { $env:DB_PORT = $previousBootstrapDbPort }
            if ($null -eq $previousBootstrapDbName) { Remove-Item Env:\DB_NAME -ErrorAction SilentlyContinue } else { $env:DB_NAME = $previousBootstrapDbName }
            if ($null -eq $previousBootstrapDbUser) { Remove-Item Env:\DB_USER -ErrorAction SilentlyContinue } else { $env:DB_USER = $previousBootstrapDbUser }
            if ($null -eq $previousBootstrapDbPassword) { Remove-Item Env:\DB_PASSWORD -ErrorAction SilentlyContinue } else { $env:DB_PASSWORD = $previousBootstrapDbPassword }
            $initialSuperAdmin.SuperAdminPassword = $null
            $initialSuperAdmin.SuperAdminPasswordConfirm = $null
        }
    }

    $grantsSql = Join-Path $env:TEMP ("smartcp-db-grants-" + [Guid]::NewGuid().ToString("N") + ".sql")
    @'
\set ON_ERROR_STOP on
GRANT CONNECT ON DATABASE smart_cp TO smart_cp_app;
GRANT USAGE ON SCHEMA public TO smart_cp_app;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON ALL TABLES IN SCHEMA public TO smart_cp_app;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO smart_cp_app;
ALTER DEFAULT PRIVILEGES FOR ROLE :"admin_user" IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLES TO smart_cp_app;
ALTER DEFAULT PRIVILEGES FOR ROLE :"admin_user" IN SCHEMA public GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO smart_cp_app;
DO $$
DECLARE item record;
BEGIN
  FOR item IN
    SELECT n.nspname, t.typname
    FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public' AND t.typtype IN ('e', 'd')
  LOOP
    EXECUTE format('GRANT USAGE ON TYPE %I.%I TO smart_cp_app', item.nspname, item.typname);
  END LOOP;
END
$$;
'@ | Set-Content -LiteralPath $grantsSql -Encoding ASCII

    try {
        Invoke-SqlFile $databaseName $adminUser $adminPassword $grantsSql @("-v", "admin_user=$adminUser") | Out-Null
    } finally {
        Remove-Item -LiteralPath $grantsSql -Force -ErrorAction SilentlyContinue
    }

    $appPasswordForConfig = $appPassword
    if ($appPasswordForConfig) {
        $appPasswordForTest = $appPasswordForConfig
        $previousPassword = $env:PGPASSWORD
        $env:PGPASSWORD = $appPasswordForTest
        try {
            & $psql -X -w -h 127.0.0.1 -p 5432 -U $applicationUser -d $databaseName -c "SELECT 1" *> $null
            if ($LASTEXITCODE -ne 0) {
                throw "The Smart CP database user could not connect. Confirm its password and permissions."
            }
        } finally {
            if ($null -eq $previousPassword) { Remove-Item Env:\PGPASSWORD -ErrorAction SilentlyContinue }
            else { $env:PGPASSWORD = $previousPassword }
        }
    }

    $serviceConfiguration = @{
        DB_HOST = "127.0.0.1"
        DB_PORT = "5432"
        DB_NAME = $databaseName
        DB_USER = $applicationUser
        PORT = "5000"
        HOST = "127.0.0.1"
    }
    if ($appPasswordForConfig) { $serviceConfiguration.DB_PASSWORD = $appPasswordForConfig }
    if (-not $hasProtectedConfig) {
        $serviceConfiguration.JWT_SECRET = New-RandomSecret
        $serviceConfiguration.SESSION_SECRET = New-RandomSecret
    }

    Protect-ServiceConfiguration $serviceConfiguration
    & $serviceHost --validate-config $configPath *> $null
    if ($LASTEXITCODE -ne 0) { throw "The protected application configuration could not be validated." }

    Write-Output "Smart CP database configuration and protected application credentials are ready."
} finally {
    Remove-Item Env:\PGPASSWORD, Env:\SMART_CP_DB_PASSWORD -ErrorAction SilentlyContinue
    $adminPassword = $null
    $appPassword = $null
}
