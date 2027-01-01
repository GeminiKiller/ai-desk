# Installs from dist/, opens the office, updates it while it is open, and opens it the way Windows
# does when somebody signs in.  usage: install/smoke-install.ps1
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $PSScriptRoot
$base = Join-Path $env:RUNNER_TEMP 'install test'
$office = Join-Path $base 'AI Desk'
$at = 'http://127.0.0.1:4796'
New-Item -ItemType Directory -Force -Path $base | Out-Null
$files = Start-Process python -ArgumentList '-m', 'http.server', '4795', '--bind', '127.0.0.1', '--directory', "`"$here\dist`"" -PassThru -WindowStyle Hidden

function Ask($path, $body) {
    if ($null -eq $body) { return (Invoke-WebRequest -UseBasicParsing -TimeoutSec 5 "$at/api/$path").Content }
    (Invoke-WebRequest -UseBasicParsing -TimeoutSec 30 -Method Post -Headers @{ 'X-Office' = '1' } -ContentType 'application/json' -Body ([Text.Encoding]::UTF8.GetBytes($body)) "$at/api/$path").Content
}
function Wait-For($text) {
    foreach ($i in 1..40) { try { if ((Ask 'state').Contains($text)) { return } } catch { }; Start-Sleep -Milliseconds 500 }
    throw "Never saw: $text"
}
function Open-Office($place) {
    $p = Start-Process (Join-Path $place 'ai-desk.exe') -ArgumentList '--no-open', '--port', '4796' -WorkingDirectory $place -PassThru -WindowStyle Hidden
    Wait-For '"name":"Marlo"'
    $p
}
function Install($place) {
    $env:AI_DESK_HOME = $place; $env:AI_DESK_FROM = 'http://127.0.0.1:4795'; $env:AI_DESK_START = 'no'
    # As in the line people paste.
    Get-Content -Raw (Join-Path $here 'install.ps1') | Invoke-Expression 6>&1 | Tee-Object -Variable said | Out-Host
    "$said"
}

try {
    foreach ($i in 1..40) { try { Invoke-WebRequest -UseBasicParsing 'http://127.0.0.1:4795/' | Out-Null; break } catch { Start-Sleep -Milliseconds 250 } }
    Install $office | Out-Null
    $p = Open-Office $office
    Set-Content (Join-Path $office 'shared\mine.txt') 'Something of mine'
    Ask 'names' '{"names":[{"id":"bex","name":"Nina"}]}' | Out-Null

    # Another office is not closed by mistake.
    $other = Join-Path $base 'Other'
    Install $other | Out-Null
    New-Item -ItemType Directory -Force -Path (Join-Path $other '.office') | Out-Null
    Set-Content (Join-Path $other '.office\address') $at
    $said = Install $other
    if ($said -like '*Closing your office*' -or $said -notlike '*Updating the office*' -or $p.HasExited) { throw 'The wrong office was closed.' }

    # An update closes the open office, and leaves what is mine alone.
    $said = Install $office
    if ($said -notlike '*Closing your office*' -or $said -like '*still open*') { throw 'The open office was not closed.' }
    if (-not $p.WaitForExit(10000)) { throw 'The old office is still there.' }
    if ((Get-Content (Join-Path $office 'shared\mine.txt')) -ne 'Something of mine') { throw 'A file is gone.' }
    $p = Open-Office $office
    Wait-For '"name":"Nina"'

    # When somebody signs in, Windows opens what is in the Startup folder.
    Wait-For '"starts":"no"'
    Ask 'start' '{"how":"quiet"}' | Out-Null
    Wait-For '"starts":"quiet"'
    $entry = Join-Path ([Environment]::GetFolderPath('Startup')) 'AI Desk.lnk'
    $link = (New-Object -ComObject WScript.Shell).CreateShortcut($entry)
    Write-Host "Opens: $($link.TargetPath) $($link.Arguments)"
    Ask 'close' '{}' | Out-Null
    if (-not $p.WaitForExit(10000)) { throw 'The office did not close.' }
    Remove-Item (Join-Path $office '.office\address')
    Invoke-Item $entry
    foreach ($i in 1..40) { if (Test-Path (Join-Path $office '.office\address')) { break }; Start-Sleep -Milliseconds 500 }
    $at = (Get-Content -Raw (Join-Path $office '.office\address')).Trim()
    Wait-For '"name":"Nina"'
    Ask 'start' '{"how":"no"}' | Out-Null
    if (Test-Path $entry) { throw 'The shortcut is still there.' }
    Ask 'close' '{}' | Out-Null
    Write-Host 'Installed, updated while open, and opened by itself.'
} finally {
    Stop-Process -Id $files.Id -ErrorAction SilentlyContinue
}
