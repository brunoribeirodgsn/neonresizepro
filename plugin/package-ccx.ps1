# Script para empacotar o NeonResize Pro no formato oficial .ccx do Adobe Photoshop
# O usuário final só precisa dar 2 cliques no arquivo .ccx para a Creative Cloud instalar automaticamente!

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
$pluginDir = $PSScriptRoot
$manifest = Get-Content (Join-Path $pluginDir "manifest.json") | ConvertFrom-Json
$version = $manifest.version
$distDir = Join-Path $pluginDir "dist"

if (!(Test-Path $distDir)) {
  New-Item -ItemType Directory -Path $distDir | Out-Null
}

$zipPath = Join-Path $distDir "NeonResizePro-v$version.zip"
$ccxPath = Join-Path $distDir "NeonResizePro-v$version.ccx"

if (Test-Path $zipPath) { Remove-Item $zipPath -Force }
if (Test-Path $ccxPath) { Remove-Item $ccxPath -Force }

$filesToInclude = @(
  "manifest.json",
  "index.html",
  "styles.css",
  "main.js",
  "photoshop-engine.js",
  "layout-planner.js",
  "ai-layout.js",
  "icons"
) | ForEach-Object { Join-Path $pluginDir $_ } | Where-Object { Test-Path $_ }

Compress-Archive -Path $filesToInclude -DestinationPath $zipPath -Force
Rename-Item -Path $zipPath -NewName "NeonResizePro-v$version.ccx"

Write-Host "Pacote criado com sucesso: $ccxPath" -ForegroundColor Cyan
Write-Host "De 2 cliques no .ccx para instalar automaticamente no Photoshop (ou suba no Supabase Storage -> releases)." -ForegroundColor Green
