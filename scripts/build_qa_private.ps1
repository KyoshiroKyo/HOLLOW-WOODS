<# Builds an isolated private QA candidate from an exact committed source. #>
[CmdletBinding()]
param(
  [Parameter(Mandatory)][string]$Source,
  [Parameter(Mandatory)][Alias('OutDir')][string]$OutputRoot,
  [string]$Staging,
  [switch]$Serve,
  [int]$Port = 8080
)

$ErrorActionPreference = 'Stop'
$argsForCandidate = @(
  (Join-Path $PSScriptRoot 'release_candidate.mjs'), 'private-qa',
  '--source', $Source, '--output-root', $OutputRoot
)
if ($Staging) {
  $argsForCandidate += @('--staging', $Staging)
}

$result = & node @argsForCandidate
if ($LASTEXITCODE -ne 0) {
  throw "Private QA candidate failed with exit code $LASTEXITCODE"
}
$result
if ($Serve) {
  $candidate = ($result -join [Environment]::NewLine) | ConvertFrom-Json
  $python = if ($env:HW_RELEASE_PYTHON) { $env:HW_RELEASE_PYTHON } else { 'python' }
  & $python -m http.server $Port --bind 127.0.0.1 --directory (Join-Path $candidate.staging 'dist')
  if ($LASTEXITCODE -ne 0) {
    throw "Private QA server exited with code $LASTEXITCODE"
  }
}
