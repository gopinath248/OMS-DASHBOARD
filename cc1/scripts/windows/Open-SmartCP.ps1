$ErrorActionPreference = "Stop"
$url = "http://127.0.0.1:5000/"

try {
    $health = Invoke-RestMethod -Uri "http://127.0.0.1:5000/api/health" -TimeoutSec 5
    if ($health.status -ne "ok" -or $health.database -ne "connected") {
        throw "The Smart CP service or database is not ready."
    }

    Start-Process $url
} catch {
    Add-Type -AssemblyName System.Windows.Forms
    [System.Windows.Forms.MessageBox]::Show(
        "Smart CP is unavailable. Confirm the Smart CP service and PostgreSQL are running. Details: $($_.Exception.Message)",
        "Smart CP",
        [System.Windows.Forms.MessageBoxButtons]::OK,
        [System.Windows.Forms.MessageBoxIcon]::Error
    ) | Out-Null
    exit 1
}
