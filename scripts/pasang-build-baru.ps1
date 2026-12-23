# Pasang build production dari dist-baru ke dist (tempat shortcut desktop menunjuk).
# Hanya jalan kalau tidak ada app ini yang berjalan dari dist dan tidak ada sesi aktif.
# >>> profil (ditulis scripts/terapkan-profil.mjs)
$AppName = 'Lockd'
$DataFolder = 'LockdStudy'
$ProjectFolder = '_lockd'
$HelperExe = 'lockd-helper.exe'
# <<< profil
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$src = Join-Path $root 'dist-baru'
$dst = Join-Path $root 'dist'
if (-not (Test-Path (Join-Path $src "win-unpacked\$AppName.exe"))) { Write-Output 'GAGAL: dist-baru belum ada.'; exit 1 }
$running = Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -like "$dst\*" }
if ($running) { Write-Output "GAGAL: $AppName masih berjalan dari dist ($($running.Count) proses). Selesaikan sesi lalu tutup app dulu."; exit 2 }
$state = Join-Path $env:APPDATA "$DataFolder\session-state.json"
if ((Test-Path $state) -and ((Get-Content $state -Raw) -match '"active"\s*:\s*true')) { Write-Output 'GAGAL: sesi masih aktif.'; exit 3 }
robocopy (Join-Path $src 'win-unpacked') (Join-Path $dst 'win-unpacked') /MIR /NFL /NDL /NJH /NJS /NP | Out-Null
if ($LASTEXITCODE -ge 8) { Write-Output "GAGAL: robocopy kode $LASTEXITCODE"; exit 4 }
Get-ChildItem $src -File | Copy-Item -Destination $dst -Force
Write-Output 'OK: build baru terpasang di dist.'
