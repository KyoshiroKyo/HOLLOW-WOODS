param(
  [string]$Query = "",
  [switch]$NoBrowser
)
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$saveStorePath = Join-Path $root ".hw_standalone_saves.json"

# Deterministic localhost ports + cross-port standalone save bridge (43127 / 43128 / 43129)
$candidatePorts = @(43127, 43128, 43129)
$port = $null

try {
  $probeReq = [System.Net.HttpWebRequest]::Create("http://127.0.0.1:43127/p2game.json")
  $probeReq.Timeout = 350
  $probeResp = $probeReq.GetResponse()
  if ($probeResp.StatusCode -eq 200) {
    $probeResp.Close()
    $existingUrl = "http://127.0.0.1:43127/index.html${Query}"
    Write-Host "HOLLOW WOODS server da chay san tai $existingUrl" -ForegroundColor Green
    if (-not $NoBrowser) { Start-Process $existingUrl }
    exit 0
  }
  $probeResp.Close()
} catch {}

$listener = $null
foreach ($candidate in $candidatePorts) {
  try {
    $tryListener = New-Object System.Net.HttpListener
    $tryListener.Prefixes.Add("http://127.0.0.1:$candidate/")
    $tryListener.Start()
    $listener = $tryListener
    $port = $candidate
    break
  } catch {
    if ($tryListener) { try { $tryListener.Close() } catch {} }
  }
}

if (-not $listener) {
  throw "Khong the mo cong co dinh 43127..43129 cho HOLLOW WOODS."
}

$prefix = "http://127.0.0.1:$port/"

$mime = @{
  '.html' = 'text/html; charset=utf-8'
  '.js'   = 'application/javascript; charset=utf-8'
  '.mjs'  = 'application/javascript; charset=utf-8'
  '.css'  = 'text/css; charset=utf-8'
  '.json' = 'application/json; charset=utf-8'
  '.png'  = 'image/png'
  '.jpg'  = 'image/jpeg'
  '.svg'  = 'image/svg+xml'
  '.wav'  = 'audio/wav'
  '.mp3'  = 'audio/mpeg'
  '.ogg'  = 'audio/ogg'
  '.woff' = 'font/woff'
  '.woff2'= 'font/woff2'
  '.ico'  = 'image/x-icon'
}

function Read-SaveStore {
  if (Test-Path $saveStorePath -PathType Leaf) {
    try {
      $raw = Get-Content -Path $saveStorePath -Raw -Encoding UTF8
      if ($raw) {
        $obj = $raw | ConvertFrom-Json
        $h = @{}
        if ($obj.prod) { $h['prod'] = [string]$obj.prod }
        if ($obj.pilot) { $h['pilot'] = [string]$obj.pilot }
        return $h
      }
    } catch {}
  }
  return @{}
}

function Write-SaveStore($store) {
  $json = $store | ConvertTo-Json -Compress
  [System.IO.File]::WriteAllText($saveStorePath, $json, [System.Text.UTF8Encoding]::new($false))
}

$url = "${prefix}index.html${Query}"
Write-Host "HOLLOW WOODS (PHASER DEV03-R2 OPTIMIZED) dang chay tai $url" -ForegroundColor Green
Write-Host "Save Bridge kich hoat: chia se save an toan giua cac cong 43127/43128/43129." -ForegroundColor Cyan
Write-Host "Nhan Ctrl+C hoac dong cua so nay de dung." -ForegroundColor Yellow
if (-not $NoBrowser) {
  Start-Process $url
}

try {
  while ($listener.IsListening) {
    $ctx = $listener.GetContext()
    $reqPath = $ctx.Request.Url.AbsolutePath

    if ($reqPath -eq '/__hw_local_save') {
      $slot = $ctx.Request.QueryString['slot']
      if ($slot -ne 'pilot') { $slot = 'prod' }
      $ctx.Response.Headers.Add('Cache-Control', 'no-store')
      $ctx.Response.Headers.Add('X-HW-Save-Bridge', '1')

      if ($ctx.Request.HttpMethod -eq 'GET') {
        $store = Read-SaveStore
        if ($store.ContainsKey($slot) -and -not [string]::IsNullOrWhiteSpace($store[$slot])) {
          $bytes = [System.Text.Encoding]::UTF8.GetBytes($store[$slot])
          $ctx.Response.ContentType = 'application/json; charset=utf-8'
          $ctx.Response.StatusCode = 200
          $ctx.Response.ContentLength64 = $bytes.Length
          $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
        } else {
          $ctx.Response.StatusCode = 204
        }
      } elseif ($ctx.Request.HttpMethod -eq 'POST') {
        $reader = New-Object System.IO.StreamReader($ctx.Request.InputStream, [System.Text.Encoding]::UTF8)
        $body = $reader.ReadToEnd()
        $reader.Close()
        if (-not [string]::IsNullOrWhiteSpace($body)) {
          $store = Read-SaveStore
          $store[$slot] = $body
          Write-SaveStore $store
        }
        $ctx.Response.StatusCode = 204
      } elseif ($ctx.Request.HttpMethod -eq 'DELETE') {
        $store = Read-SaveStore
        if ($store.ContainsKey($slot)) { $store.Remove($slot) }
        Write-SaveStore $store
        $ctx.Response.StatusCode = 204
      } else {
        $ctx.Response.StatusCode = 405
      }
      $ctx.Response.Close()
      continue
    }

    $rel = $reqPath.TrimStart('/')
    if ([string]::IsNullOrWhiteSpace($rel)) { $rel = 'index.html' }
    $rel = [Uri]::UnescapeDataString($rel) -replace '/', '\'
    $full = [System.IO.Path]::GetFullPath((Join-Path $root $rel))
    if ($full.StartsWith($root, [System.StringComparison]::OrdinalIgnoreCase) -and (Test-Path $full -PathType Leaf)) {
      $ext = [System.IO.Path]::GetExtension($full).ToLowerInvariant()
      $ctx.Response.Headers.Add('X-HW-Save-Bridge', '1')
      $ctx.Response.ContentType = if ($mime.ContainsKey($ext)) { $mime[$ext] } else { 'application/octet-stream' }
      if ($ctx.Request.HttpMethod -ne 'HEAD') {
        $bytes = [System.IO.File]::ReadAllBytes($full)
        $ctx.Response.ContentLength64 = $bytes.Length
        $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
      }
    } else {
      $ctx.Response.StatusCode = 404
    }
    $ctx.Response.Close()
  }
} finally {
  $listener.Stop()
  $listener.Close()
}
