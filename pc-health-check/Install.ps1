# 安裝／移除「電腦故障自動檢測」。不需要系統管理員權限。
param([switch]$Uninstall)

$ErrorActionPreference = 'Stop'
$TaskName = 'PCHealthCheck'
$Dir      = Join-Path $env:LOCALAPPDATA 'PCHealthCheck'
$Script   = Join-Path $Dir 'HealthCheck.ps1'
$Minutes  = 30      # 每隔幾分鐘檢測一次

try {
    if ($Uninstall) {
        if (Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue) {
            Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
        }
        if (Test-Path $Dir) { Remove-Item $Dir -Recurse -Force }
        Write-Host '已移除自動檢測、報告與歷史紀錄。'
        exit 0
    }

    New-Item -ItemType Directory -Path $Dir -Force | Out-Null
    Copy-Item (Join-Path $PSScriptRoot 'HealthCheck.ps1') $Script -Force
    Unblock-File $Script

    $exe     = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
    $action  = New-ScheduledTaskAction -Execute $exe `
        -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$Script`""
    $trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes($Minutes) `
        -RepetitionInterval (New-TimeSpan -Minutes $Minutes)
    $setting = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
        -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 10)
    # Interactive：在使用者登入的桌面執行，通知才看得到
    $user    = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited
    Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $setting `
        -Principal $user -Description '定期檢測電腦故障並通知' -Force | Out-Null

    Write-Host "已設定每 $Minutes 分鐘自動檢測。"
    Write-Host '正在進行第一次檢測，約需 1 分鐘…'
} catch {
    Write-Host "失敗：$($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
& $exe -NoProfile -ExecutionPolicy Bypass -File $Script -Show -Welcome
