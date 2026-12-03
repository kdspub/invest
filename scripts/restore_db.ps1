param(
    [Parameter(Mandatory = $true)]
    [string]$BackupFile,
    [string]$DbName = $env:POSTGRES_DB,
    [string]$DbUser = $env:POSTGRES_USER,
    [string]$DbHost = $env:POSTGRES_HOST,
    [string]$DbPort = $env:POSTGRES_PORT
)

if (-not (Test-Path $BackupFile)) {
    throw "Backup file not found: $BackupFile"
}
if (-not $DbName) { $DbName = "kds_group" }
if (-not $DbUser) { $DbUser = "kds_user" }
if (-not $DbHost) { $DbHost = "127.0.0.1" }
if (-not $DbPort) { $DbPort = "5433" }

Write-Host "Restoring PostgreSQL backup from $BackupFile into $DbName..."
psql -h $DbHost -p $DbPort -U $DbUser -d $DbName -v ON_ERROR_STOP=1 -f $BackupFile
if ($LASTEXITCODE -ne 0) {
    throw "psql restore failed with exit code $LASTEXITCODE"
}
Write-Host "Restore complete."
