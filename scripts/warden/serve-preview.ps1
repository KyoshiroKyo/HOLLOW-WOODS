param([switch]$NoBrowser, [int]$Port = 43140)
$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath($PSScriptRoot).TrimEnd([IO.Path]::DirectorySeparatorChar)
$prefix = "$root$([IO.Path]::DirectorySeparatorChar)"
$listener = $null
foreach ($candidate in $Port..($Port+2)) {
  $tryListener = New-Object Net.HttpListener
  $url = "http://127.0.0.1:$candidate/"
  try {
    $tryListener.Prefixes.Add($url)
    $tryListener.Start()
    $listener = $tryListener
    break
  } catch {
    $tryListener.Close()
  }
}
if (-not $listener) { throw "Cannot start Warden Preview on loopback port $Port through $($Port+2)." }
$mime = @{
  '.html'='text/html; charset=utf-8'; '.js'='application/javascript'; '.css'='text/css';
  '.json'='application/json'; '.tmj'='application/json'; '.png'='image/png';
}
Write-Host "Hollow Woods Warden Preview: $url"
if (-not $NoBrowser) { Start-Process $url }
try {
  while ($listener.IsListening) {
    $context = $listener.GetContext()
    $res = $context.Response
    try {
      if ($context.Request.HttpMethod -notin @('GET','HEAD')) { $res.StatusCode=405; continue }
      $route = [Uri]::UnescapeDataString($context.Request.Url.AbsolutePath).TrimStart('/')
      if ($route -eq 'favicon.ico') { $res.StatusCode=204; continue }
      if (-not $route) { $route='index.html' }
      $file = [IO.Path]::GetFullPath((Join-Path $root $route))
      if (-not $file.StartsWith($prefix,[StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path -LiteralPath $file -PathType Leaf)) {
        $res.StatusCode=404
        continue
      }
      $ext = [IO.Path]::GetExtension($file).ToLowerInvariant()
      $res.ContentType = if ($mime.ContainsKey($ext)) { $mime[$ext] } else { 'application/octet-stream' }
      $stream = [IO.File]::OpenRead($file)
      try {
        $res.ContentLength64 = $stream.Length
        if ($context.Request.HttpMethod -ne 'HEAD') { $stream.CopyTo($res.OutputStream) }
      } finally { $stream.Dispose() }
    } catch {
      try { $res.StatusCode=500 } catch {}
    } finally { $res.Close() }
  }
} finally { $listener.Close() }
