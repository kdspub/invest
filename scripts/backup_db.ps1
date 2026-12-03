param(
    [string]$OutputDir = "backups",
    [string]$DbName = $env:POSTGRES_DB,
    [string]$DbUser = $env:POSTGRES_USER,
    [string]$DbHost = $env:POSTGRES_HOST,
    [string]$DbPort = $env:POSTGRES_PORT
)

if (-not $DbName) { $DbName = "kds_group" }
if (-not $DbUser) { $DbUser = "kds_user" }
if (-not $DbHost) { $DbHost = "127.0.0.1" }
if (-not $DbPort) { $DbPort = "5433" }

New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null
$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$outFile = Join-Path $OutputDir "kds_${DbName}_${timestamp}.sql"

Write-Host "Creating PostgreSQL backup at $outFile..."
pg_dump -h $DbHost -p $DbPort -U $DbUser -F p -f $outFile $DbName
if ($LASTEXITCODE -ne 0) {
    throw "pg_dump failed with exit code $LASTEXITCODE"
}
Write-Host "Backup complete: $outFile"
