# The Foundry - Build, Check, and Run
# Usage: .\build.ps1 [-BuildOnly] [-CheckOnly] [-RunOnly] [-Help]

param(
    [switch]$BuildOnly,
    [switch]$CheckOnly,
    [switch]$RunOnly,
    [switch]$Help
)

$ErrorActionPreference = "Stop"

function Show-Help {
    Write-Host "The Foundry - Build, Check, and Run script"
    Write-Host ""
    Write-Host "Usage: .\build.ps1 [options]"
    Write-Host ""
    Write-Host "Options:"
    Write-Host "  -BuildOnly    Only run the build step"
    Write-Host "  -CheckOnly    Only run the check step"
    Write-Host "  -RunOnly      Only start the dev server"
    Write-Host "  -Help         Show this help message"
    Write-Host ""
    Write-Host "Without options, runs: build -> check -> dev"
}

if ($Help) {
    Show-Help
    exit 0
}

$repoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $repoRoot

if ($RunOnly) {
    Write-Host "=== Starting The Foundry (dev mode) ===" -ForegroundColor Cyan
    npm run dev
    exit
}

if (!$CheckOnly) {
    Write-Host "=== Building The Foundry ===" -ForegroundColor Cyan
    npm run build
    Write-Host "Build complete." -ForegroundColor Green
}

if ($BuildOnly) {
    exit 0
}

if (!$RunOnly) {
    Write-Host "=== Checking The Foundry ===" -ForegroundColor Cyan
    npm run check
    Write-Host "Check complete." -ForegroundColor Green
}

if (!$BuildOnly -and !$CheckOnly) {
    Write-Host "=== Starting The Foundry (dev mode) ===" -ForegroundColor Cyan
    npm run dev
}
