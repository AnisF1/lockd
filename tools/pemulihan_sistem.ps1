# Pemulihan sistem darurat.
# HANYA mengembalikan pengaturan sistem dari snapshot.json (registry, task autostart, taskbar/explorer)
# dan menghentikan proses milik aplikasi ini. Tidak menyentuh file materi, riwayat, atau proses lain.
# Bila dijalankan saat sesi aktif: tetap memulihkan, tetapi dicatat sebagai pelanggaran
# (file recovery-events/<ts>.json dibaca aplikasi saat dibuka berikutnya).
# >>> profil (ditulis scripts/terapkan-profil.mjs)
$AppName = 'Lockd'
$DataFolder = 'LockdStudy'
$ProjectFolder = '_lockd'
$HelperExe = 'lockd-helper.exe'
# <<< profil

$ErrorActionPreference = 'Continue'
$root = Join-Path $env:APPDATA $DataFolder
$dirs = @($root, (Join-Path $root 'dev'))
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Say($m) { Write-Host $m; if ($script:logFile) { Add-Content -Path $script:logFile -Value ("{0} {1}" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $m) } }

Add-Type -Namespace FortressRecovery -Name Win -MemberDefinition @'
[DllImport("user32.dll")] public static extern System.IntPtr FindWindow(string c, string w);
[DllImport("user32.dll")] public static extern System.IntPtr FindWindowEx(System.IntPtr p, System.IntPtr a, string c, string w);
[DllImport("user32.dll")] public static extern bool ShowWindow(System.IntPtr h, int n);
'@

function Show-Taskbar {
  foreach ($cls in @('Shell_TrayWnd', 'Shell_SecondaryTrayWnd')) {
    $h = [System.IntPtr]::Zero
    while ($true) {
      $h = [FortressRecovery.Win]::FindWindowEx([System.IntPtr]::Zero, $h, $cls, $null)
      if ($h -eq [System.IntPtr]::Zero) { break }
      [void][FortressRecovery.Win]::ShowWindow($h, 5)
    }
  }
}

function To-PsPath($k) { return ($k -replace '^HKCU\\', 'HKCU:\') -replace '^HKEY_CURRENT_USER\\', 'HKCU:\' }

# 1) Hentikan proses aplikasi ini (watchdog dulu agar tidak menyalakan ulang app).
Write-Host "== ${AppName}: pemulihan sistem =="
# Folder tempat skrip ini berada ikut dicari, karena folder proyek bisa bernama lain (mis. hasil git clone).
$projectPattern = '[\\/]' + [regex]::Escape($ProjectFolder) + '([\\/"]|$)|' + [regex]::Escape((Split-Path -Parent $PSScriptRoot)) + '[\\/]'
$ours = Get-CimInstance Win32_Process | Where-Object {
  $_.Name -ieq $HelperExe -or
  $_.Name -ieq "$AppName.exe" -or
  ($_.Name -ieq 'electron.exe' -and $_.CommandLine -match $projectPattern)
}
foreach ($p in ($ours | Sort-Object { if ($_.Name -ieq $HelperExe) { 0 } else { 1 } })) {
  Write-Host ("menghentikan {0} (pid {1})" -f $p.Name, $p.ProcessId)
  Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue
}
Start-Sleep -Milliseconds 800

$anySnapshot = $false
foreach ($d in $dirs) {
  if (-not (Test-Path $d)) { continue }
  $logDir = Join-Path $d 'logs'
  New-Item -ItemType Directory -Force -Path $logDir | Out-Null
  $script:logFile = Join-Path $logDir 'pemulihan.log'
  Say ("--- folder data: {0}" -f $d)

  # 2) Catat pelanggaran bila sesi sedang aktif.
  $stateFile = Join-Path $d 'session-state.json'
  $active = $false
  if (Test-Path $stateFile) {
    try { $active = [bool]((Get-Content $stateFile -Raw | ConvertFrom-Json).active) } catch { $active = $false }
  }
  if ($active) {
    $ts = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
    $evDir = Join-Path $d 'recovery-events'
    New-Item -ItemType Directory -Force -Path $evDir | Out-Null
    [IO.File]::WriteAllText((Join-Path $evDir "$ts.json"), "{""ts"":$ts}", $utf8)
    [IO.File]::WriteAllText($stateFile, "{""active"":false,""pid"":0,""updatedAt"":$ts,""by"":""pemulihan""}", $utf8)
    Say 'SESI AKTIF: pemulihan dicatat sebagai PELANGGARAN (penalti berlaku saat app dibuka lagi).'
  }

  # 3) Pulihkan dari snapshot.
  $snapFile = Join-Path $d 'snapshot.json'
  if (-not (Test-Path $snapFile)) { Say 'tidak ada snapshot: sistem tidak sedang diubah oleh folder ini.'; continue }
  $anySnapshot = $true
  $snap = $null
  try { $snap = Get-Content $snapFile -Raw -ErrorAction Stop | ConvertFrom-Json } catch { $snap = $null }
  if ($null -eq $snap -or $null -eq $snap.values -or $null -eq $snap.task -or $null -eq $snap.shell) {
    # Berkas rusak (mis. laptop mati saat menulis): kembalikan ke keadaan bawaan Windows, jangan biarkan terkunci.
    Say 'snapshot tidak terbaca: memakai keadaan bawaan Windows.'
    $n = $DataFolder
    if ((Split-Path $d -Leaf) -eq 'dev') { $n = $DataFolder + 'Dev' }
    $cv = 'HKCU\Software\Microsoft\Windows\CurrentVersion'
    $snap = [pscustomobject]@{
      values = @(
        [pscustomobject]@{ key = "$cv\Policies\System"; name = 'DisableTaskMgr'; value = $null },
        [pscustomobject]@{ key = "$cv\Policies\System"; name = 'DisableLockWorkstation'; value = $null },
        [pscustomobject]@{ key = "$cv\Run"; name = $n; value = $null })
      keys = @()
      task = [pscustomobject]@{ name = $n; existed = $false }
      shell = [pscustomobject]@{ explorerRunning = $true; taskbarVisible = $true }
    }
  }
  foreach ($v in $snap.values) {
    $path = To-PsPath $v.key
    if ($null -eq $v.value) {
      if (Test-Path $path) { Remove-ItemProperty -Path $path -Name $v.name -ErrorAction SilentlyContinue }
      Say ("{0}: dihapus (aslinya tidak ada)" -f $v.name)
    } else {
      if (-not (Test-Path $path)) { New-Item -Path $path -Force | Out-Null }
      switch ($v.value.type) {
        'REG_DWORD' { $t = 'DWord'; $data = [int64]$v.value.data }
        'REG_QWORD' { $t = 'QWord'; $data = [int64]$v.value.data }
        'REG_EXPAND_SZ' { $t = 'ExpandString'; $data = [string]$v.value.data }
        default { $t = 'String'; $data = [string]$v.value.data }
      }
      New-ItemProperty -Path $path -Name $v.name -PropertyType $t -Value $data -Force | Out-Null
      Say ("{0}: dikembalikan ke {1}" -f $v.name, $v.value.data)
    }
  }
  foreach ($k in $snap.keys) {
    if (-not $k.existed) {
      $path = To-PsPath $k.key
      if (Test-Path $path) {
        $item = Get-Item $path
        if ($item.ValueCount -eq 0 -and $item.SubKeyCount -eq 0) { Remove-Item $path -Force; Say ("key {0} dihapus (aslinya tidak ada)" -f $k.key) }
      }
    }
  }
  if (-not $snap.task.existed) {
    schtasks.exe /Query /TN $snap.task.name *> $null
    if ($LASTEXITCODE -eq 0) { schtasks.exe /Delete /TN $snap.task.name /F *> $null; Say ("task {0} dihapus" -f $snap.task.name) }
  }
  if ($snap.shell.explorerRunning -and -not (Get-Process explorer -ErrorAction SilentlyContinue)) { Start-Process explorer.exe; Start-Sleep 2; Say 'explorer.exe dijalankan lagi' }
  if ($snap.shell.taskbarVisible) { Show-Taskbar; Say 'taskbar ditampilkan' }

  $arch = Join-Path $d ("snapshot-restored-{0}.json" -f [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds())
  Move-Item $snapFile $arch -Force
  Say ("snapshot diarsipkan: {0}" -f (Split-Path $arch -Leaf))
}

# Jaring pengaman terakhir: taskbar & explorer selalu dimunculkan.
if (-not (Get-Process explorer -ErrorAction SilentlyContinue)) { Start-Process explorer.exe }
Show-Taskbar
if (-not $anySnapshot) { Write-Host 'Tidak ada perubahan sistem yang perlu dipulihkan.' }
Write-Host 'Selesai. Pengaturan sistem sudah dikembalikan.'
