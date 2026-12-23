# Cetak kondisi sistem yang dikelola app ini (untuk dibandingkan sebelum/sesudah sesi).
param([string]$Suffix = 'Dev', [string]$Helper)
# >>> profil (ditulis scripts/terapkan-profil.mjs)
$AppName = 'Lockd'
$DataFolder = 'LockdStudy'
$ProjectFolder = '_lockd'
$HelperExe = 'lockd-helper.exe'
# <<< profil
$pol = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Policies\System'
$run = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
function Val($p, $n) { if (Test-Path $p) { $v = Get-ItemProperty -Path $p -Name $n -ErrorAction SilentlyContinue; if ($v) { return [string]$v.$n } }; return $null }
schtasks.exe /Query /TN "$DataFolder$Suffix" *> $null; $task = ($LASTEXITCODE -eq 0)
$tb = $null; if ($Helper) { $tb = (& $Helper taskbar status | ConvertFrom-Json).visible }
[pscustomobject]@{
  policyKeyExists = (Test-Path $pol)
  DisableTaskMgr = (Val $pol 'DisableTaskMgr')
  DisableLockWorkstation = (Val $pol 'DisableLockWorkstation')
  RunValue = (Val $run "$DataFolder$Suffix")
  task = $task
  taskbarVisible = $tb
  explorerRunning = [bool](Get-Process explorer -ErrorAction SilentlyContinue)
} | ConvertTo-Json -Compress
