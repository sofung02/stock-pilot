# =============================================================================
# StockPilot — No-Docker Deploy & Start Script (Windows PowerShell)
# Usage: .\scripts\deploy-nodocker.ps1
# =============================================================================

$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$BackendDir = Join-Path $RootDir "backend"
$FrontendDir = Join-Path $RootDir "frontend"

Write-Host "==> Checking prerequisites..."
if (-not (Get-Command python -ErrorAction SilentlyContinue)) { throw "Python 3.11+ is required." }
if (-not (Get-Command npm -ErrorAction SilentlyContinue))    { throw "Node.js 20+ & npm are required." }

$EnvFile = Join-Path $RootDir ".env"
if (-not (Test-Path $EnvFile)) {
    Write-Host "==> Creating .env for no-Docker mode (SQLite)..."
    $content = Get-Content (Join-Path $RootDir ".env.example") -Raw
    $content = $content -replace "(?m)^DATABASE_URL=.*$", "DATABASE_URL=sqlite+aiosqlite:///./stockpilot.db"
    Set-Content -Path $EnvFile -Value $content
}

Write-Host "==> Setting up Python backend..."
Push-Location $BackendDir
if (-not (Test-Path ".venv")) { python -m venv .venv }
& ".\.venv\Scripts\pip.exe" install -q -r requirements.txt
Pop-Location

Write-Host "==> Setting up & building Next.js frontend..."
Push-Location $FrontendDir
npm install --no-audit --no-fund
npm run build
Pop-Location

Write-Host "==> Starting Backend (port 8000) and Frontend (port 3000)..."
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$BackendDir'; .\.venv\Scripts\uvicorn.exe app.main:app --host 0.0.0.0 --port 8000"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$FrontendDir'; npm run start -- -H 0.0.0.0 -p 3000"

Write-Host ""
Write-Host "StockPilot launched!" -ForegroundColor Green
Write-Host "  Frontend: http://localhost:3000"
Write-Host "  API Docs: http://localhost:8000/docs"
