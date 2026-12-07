# Week 15 verification runner (Windows PowerShell).
#   powershell -ExecutionPolicy Bypass -File scripts\verify-w15.ps1 [-Ref week-15]
# Contract steps run in WSL on clean clones of the committed ref; app steps run
# here against app\node_modules. Logs: docs\logs\w15-contracts.log and
# docs\logs\w15-app.log. No transaction is signed or sent.
param([string]$Ref = "HEAD")
$ErrorActionPreference = "Continue"

$repo = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$logs = Join-Path $repo "docs\logs"
New-Item -ItemType Directory -Force $logs | Out-Null
$wslRepo = "/mnt/" + $repo.Substring(0, 1).ToLower() + ($repo.Substring(2) -replace '\\', '/')

Write-Host "== Contracts (WSL, clean clones of $Ref)"
wsl.exe -e bash -lc "tr -d '\r' < '$wslRepo/scripts/verify-w15-contracts.sh' | bash -s -- '$wslRepo' '$Ref'"
$contractsExit = $LASTEXITCODE

Write-Host "== App (npm in app\)"
$appLog = Join-Path $logs "w15-app.log"
"Week 15 app verification $(Get-Date -Format o)" | Set-Content -Path $appLog -Encoding utf8
"node $(node --version), npm $(npm.cmd --version)" | Add-Content -Path $appLog -Encoding utf8
Push-Location (Join-Path $repo "app")
$appExit = 0
foreach ($step in @(@("test"), @("run", "lint"), @("run", "build"))) {
  $name = "npm " + ($step -join " ")
  Write-Host "-- $name"
  $output = & npm.cmd @step 2>&1 | Out-String
  $code = $LASTEXITCODE
  Write-Host $output
  "`n== $name`n$output`nRESULT ${name}: exit $code" | Add-Content -Path $appLog -Encoding utf8
  if ($code -ne 0) { $appExit = 1 }
}
Pop-Location

Write-Host ""
Write-Host "Contracts exit: $contractsExit  (log: docs\logs\w15-contracts.log)"
Write-Host "App exit:       $appExit  (log: docs\logs\w15-app.log)"
