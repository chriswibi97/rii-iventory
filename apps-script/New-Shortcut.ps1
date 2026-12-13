param(
  [Parameter(Mandatory = $true)]
  [uri]$Url
)

$ErrorActionPreference = 'Stop'
if ($Url.Scheme -ne 'https' -or $Url.Host -ne 'script.google.com' -or
    $Url.AbsolutePath -notmatch '^/(?:a/macros/[^/]+/|macros/)s/[A-Za-z0-9_-]+/exec$') {
  throw 'Provide the deployed HTTPS Google Apps Script web app URL ending in /exec.'
}

$desktop = [Environment]::GetFolderPath([Environment+SpecialFolder]::DesktopDirectory)
if (!$desktop) { throw 'Windows desktop folder could not be located.' }
$shortcut = Join-Path $desktop 'Inventaris Yamaha.url'
[IO.File]::WriteAllLines($shortcut, @('[InternetShortcut]', "URL=$($Url.AbsoluteUri)"))
Get-Item -LiteralPath $shortcut
