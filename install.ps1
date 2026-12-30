# Puts Deskmates in a folder called Deskmates in your user folder, and opens it.
# Run it again to update: your team, skills, chats and files stay as they are.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$repo = if ($env:DESKMATES_REPO) { $env:DESKMATES_REPO } else { 'GeminiKiller/ai-desk' }
$place = if ($env:DESKMATES_HOME) { $env:DESKMATES_HOME } else { Join-Path $env:USERPROFILE 'Deskmates' }
$from = if ($env:DESKMATES_FROM) { $env:DESKMATES_FROM } else { "https://github.com/$repo/releases/latest/download" }
$file = 'deskmates-windows-x64.zip'
$work = Join-Path ([IO.Path]::GetTempPath()) ("deskmates-" + [guid]::NewGuid().ToString('N'))

# Wrapped in a function so that a problem ends the script and not the whole window.
function Install-Deskmates {
    if (-not [Environment]::Is64BitOperatingSystem) { Write-Host 'Deskmates needs a 64-bit Windows.'; return }
    New-Item -ItemType Directory -Force -Path $work | Out-Null
    try {
        Write-Host 'Getting Deskmates.'
        [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
        try {
            try { Invoke-WebRequest -UseBasicParsing "$from/$file" -OutFile (Join-Path $work $file) } catch {
                # A new version can be out before its file for Windows is. Then take the newest one that has it.
                if ($env:DESKMATES_FROM) { throw }
                $all = Invoke-RestMethod -UseBasicParsing "https://api.github.com/repos/$repo/releases?per_page=20"
                $older = $all.assets | Where-Object { $_.name -eq $file } | Select-Object -First 1
                $from = $older.browser_download_url -replace '/[^/]*$', ''
                Invoke-WebRequest -UseBasicParsing "$from/$file" -OutFile (Join-Path $work $file)
                Write-Host 'The newest version is not ready for Windows yet, so you get the one before it.'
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
        $new = Join-Path $work 'Deskmates'
        $there = Test-Path (Join-Path $place 'web\index.html')

        if ($there) {
            Write-Host "Updating the office in $place. Your team, skills and files stay as they are."
            try { Copy-Item (Join-Path $new 'deskmates.exe') $place -Force } catch { Write-Host 'Close the office window first, then run this again.'; return }
            Remove-Item -Recurse -Force (Join-Path $place 'web')
            Copy-Item -Recurse (Join-Path $new 'web') $place
            Get-ChildItem -File $new | Where-Object Name -ne 'deskmates.exe' | Copy-Item -Destination $place -Force
            Get-ChildItem (Join-Path $new 'skills') | Where-Object { -not (Test-Path (Join-Path $place "skills\$($_.Name)")) } | Copy-Item -Destination (Join-Path $place 'skills') -Recurse
        } elseif ((Test-Path $place) -and (Get-ChildItem -Force $place)) {
            Write-Host "There is already a folder at $place with other things in it. Rename that folder, then run the same line again."
            return
        } else {
            New-Item -ItemType Directory -Force -Path $place | Out-Null
            Copy-Item -Recurse (Join-Path $new '*') $place
        }

        Write-Host "`nDeskmates is in $place"
        try {
            $shell = New-Object -ComObject WScript.Shell
            $link = $shell.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Programs')) 'Deskmates.lnk'))
            $link.TargetPath = Join-Path $place 'deskmates.exe'
            $link.WorkingDirectory = $place
            $link.Save()
            Write-Host 'To open it another day, choose Deskmates in the Start menu.'
        } catch { Write-Host 'To open it another day, double-click "deskmates" in that folder.' }
        if ($env:DESKMATES_START -ne 'no') { Start-Process (Join-Path $place 'deskmates.exe') -WorkingDirectory $place }
    } finally {
        Remove-Item -Recurse -Force $work -ErrorAction SilentlyContinue
    }
}

Install-Deskmates
