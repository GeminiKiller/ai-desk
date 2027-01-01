# Puts AI Desk in a folder called "AI Desk" in your user folder, and opens it.
# Run it again to update: your team, skills, chats and files stay as they are.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$repo = if ($env:AI_DESK_REPO) { $env:AI_DESK_REPO } else { 'GeminiKiller/ai-desk' }
$place = if ($env:AI_DESK_HOME) { $env:AI_DESK_HOME } else { Join-Path $env:USERPROFILE 'AI Desk' }
# Version 1.0.0 was called Deskmates. An office from then is updated in the folder where it is,
# because Claude Code files conversations by folder, and people would forget theirs after a move.
$before = Join-Path $env:USERPROFILE 'Deskmates'
if (-not $env:AI_DESK_HOME -and -not (Test-Path $place) -and (Test-Path (Join-Path $before 'web\index.html'))) { $place = $before }
$from = if ($env:AI_DESK_FROM) { $env:AI_DESK_FROM } else { "https://github.com/$repo/releases/latest/download" }
$file = 'ai-desk-windows-x64.zip'
$old = 'deskmates-windows-x64.zip'
$work = Join-Path ([IO.Path]::GetTempPath()) ("ai-desk-" + [guid]::NewGuid().ToString('N'))

# An open office would go on with the old version, so it has to close first. It can do that itself.
# One from before version 1.0.2 cannot.
function Close-Office {
    $note = Join-Path $place '.office\address'
    if (-not (Test-Path $note)) { return $true }
    $door = (Get-Content -Raw $note).Trim()
    if ($door -notlike 'http://127.0.0.1:*') { return $true }
    function Test-Open { try { (Invoke-WebRequest -UseBasicParsing -TimeoutSec 5 "$door/api/state").Content -like '*"seq":*' } catch { $false } }
    if (-not (Test-Open)) { return $true }
    $body = [Text.Encoding]::UTF8.GetBytes((ConvertTo-Json @{ office = $place } -Compress))
    $said = try { (Invoke-WebRequest -UseBasicParsing -TimeoutSec 5 -Method Post -Headers @{ 'X-Office' = '1' } -ContentType 'application/json' -Body $body "$door/api/close").Content } catch {
        # A "no" from the office arrives as an error, with the words inside.
        if ($_.ErrorDetails) { $_.ErrorDetails.Message } else { try { (New-Object IO.StreamReader($_.Exception.Response.GetResponseStream())).ReadToEnd() } catch { '' } }
    }
    if ("$said" -eq 'This is another office.') { return $true }
    Write-Host 'Closing your office, to put the new version in.'
    foreach ($i in 1..20) { if (-not (Test-Open)) { Start-Sleep 1; return $true }; Start-Sleep -Milliseconds 500 }
    $false
}

# Wrapped in a function so that a problem ends the script and not the whole window.
function Install-AiDesk {
    if (-not [Environment]::Is64BitOperatingSystem) { Write-Host 'AI Desk needs a 64-bit Windows.'; return }
    New-Item -ItemType Directory -Force -Path $work | Out-Null
    try {
        Write-Host 'Getting AI Desk.'
        [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
        try {
            try { Invoke-WebRequest -UseBasicParsing "$from/$file" -OutFile (Join-Path $work $file) } catch {
                try { Invoke-WebRequest -UseBasicParsing "$from/$old" -OutFile (Join-Path $work $old); $file = $old } catch {
                    # A new version can be out before its file for Windows is. Then take the newest one that has it.
                    if ($env:AI_DESK_FROM) { throw }
                    $all = Invoke-RestMethod -UseBasicParsing "https://api.github.com/repos/$repo/releases?per_page=20"
                    $older = $all.assets | Where-Object { $_.name -in $file, $old } | Select-Object -First 1
                    $from = $older.browser_download_url -replace '/[^/]*$', ''
                    $file = $older.name
                    Invoke-WebRequest -UseBasicParsing "$from/$file" -OutFile (Join-Path $work $file)
                    Write-Host 'The newest version is not ready for Windows yet, so you get the one before it.'
                }
            }
            # Version 1.0.0 has one list for all systems.
            try { Invoke-WebRequest -UseBasicParsing "$from/$file.sha256" -OutFile (Join-Path $work 'sums') }
            catch { Invoke-WebRequest -UseBasicParsing "$from/SHA256SUMS.txt" -OutFile (Join-Path $work 'sums') }
        } catch { Write-Host "The download did not work. Check that you are online, then try again."; return }

        # The file has to be the one that was published, or nothing is installed.
        $want = Get-Content (Join-Path $work 'sums') | ForEach-Object { $p = $_ -split '\s+'; if ($p[1] -eq $file) { $p[0] } }
        $got = (Get-FileHash -Algorithm SHA256 (Join-Path $work $file)).Hash
        if (-not $want -or $want -ne $got) { Write-Host 'The download is damaged, so nothing was installed. Please try again.'; return }

        Expand-Archive -Path (Join-Path $work $file) -DestinationPath $work
        $new = Join-Path $work 'AI Desk'
        if (-not (Test-Path $new)) {
            Rename-Item (Join-Path $work 'Deskmates') 'AI Desk'
            Rename-Item (Join-Path $new 'deskmates.exe') 'ai-desk.exe'
            $text = Join-Path $new 'READ-ME-FIRST.txt'
            (Get-Content $text) -creplace 'DESKMATES', 'AI DESK' -creplace 'Deskmates', 'AI Desk' -creplace 'deskmates', 'ai-desk' | Set-Content $text
        }
        $there = Test-Path (Join-Path $place 'web\index.html')

        if ($there) {
            if (-not (Close-Office)) { Write-Host 'Your office is still open. Close the window it runs in, then run the same line again. Nothing was changed.'; return }
            Write-Host "Updating the office in $place. Your team, skills and files stay as they are."
            try {
                Remove-Item (Join-Path $place 'deskmates.exe') -Force -ErrorAction Ignore
                if (Test-Path (Join-Path $place 'deskmates.exe')) { throw }
                Copy-Item (Join-Path $new 'ai-desk.exe') $place -Force
            } catch { Write-Host 'Close the office window first, then run this again.'; return }
            Remove-Item -Recurse -Force (Join-Path $place 'web')
            Copy-Item -Recurse (Join-Path $new 'web') $place
            Get-ChildItem -File $new | Where-Object Name -ne 'ai-desk.exe' | Copy-Item -Destination $place -Force
            if (Test-Path (Join-Path $new 'companies')) { Copy-Item -Recurse -Force (Join-Path $new 'companies') $place }
            Get-ChildItem (Join-Path $new 'skills') | Where-Object { -not (Test-Path (Join-Path $place "skills\$($_.Name)")) } | Copy-Item -Destination (Join-Path $place 'skills') -Recurse
        } elseif ((Test-Path $place) -and (Get-ChildItem -Force $place)) {
            Write-Host "There is already a folder at $place with other things in it. Rename that folder, then run the same line again."
            return
        } else {
            New-Item -ItemType Directory -Force -Path $place | Out-Null
            Copy-Item -Recurse (Join-Path $new '*') $place
        }

        Write-Host "`nAI Desk is in $place"
        try {
            $shell = New-Object -ComObject WScript.Shell
            $menu = [Environment]::GetFolderPath('Programs')
            Remove-Item (Join-Path $menu 'Deskmates.lnk') -Force -ErrorAction Ignore
            $link = $shell.CreateShortcut((Join-Path $menu 'AI Desk.lnk'))
            $link.TargetPath = Join-Path $place 'ai-desk.exe'
            $link.WorkingDirectory = $place
            $link.Save()
            Write-Host 'To open it another day, choose AI Desk in the Start menu.'
        } catch { Write-Host 'To open it another day, double-click "ai-desk" in that folder.' }
        if ($env:AI_DESK_START -ne 'no') { Start-Process (Join-Path $place 'ai-desk.exe') -WorkingDirectory $place }
    } finally {
        Remove-Item -Recurse -Force $work -ErrorAction SilentlyContinue
    }
}

Install-AiDesk
