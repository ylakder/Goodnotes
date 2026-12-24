$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
Write-Host "Goodnotes - Windows installer builder" -ForegroundColor Cyan
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw "Node.js is required. Install Node.js 22 or newer, then run this script again." }
if (-not (Test-Path "package-lock.json")) { throw "package-lock.json is missing. Restore the original project files before building." }
Write-Host "Installing project dependencies and Electron Builder..." -ForegroundColor Yellow
npm install --save-dev electron-builder
if ($LASTEXITCODE -ne 0) { throw "Dependency installation failed." }
Write-Host "Building the Windows installer..." -ForegroundColor Yellow
npm run dist
if ($LASTEXITCODE -ne 0) { throw "Windows installer build failed. Review the error above." }
Write-Host "Build finished. Open the release folder to find Goodnotes Setup.exe." -ForegroundColor Green
Start-Process explorer.exe (Join-Path $PSScriptRoot "release")
