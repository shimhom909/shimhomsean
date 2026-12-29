<#
  電腦故障自動檢測（Windows 10／11，內建 Windows PowerShell 5.1 即可執行）

  只讀取系統狀態，不修改任何設定，也不會上傳資料。
  唯一的對外連線是網路檢測：連到微軟的 www.msftconnecttest.com（Windows 自己也用它判斷是否連網）。

  -Show     檢測後用瀏覽器打開報告
  -Welcome  安裝時使用：不論有無問題都送出一則通知，確認通知功能正常
#>
param(
    [switch]$Show,
    [switch]$Welcome
)

# ---------------------------------------------------------------- 可調整的設定
$EventDays        = 7     # 報告回顧最近幾天的事件
$CpuLimit         = 90    # CPU 平均使用率（%）
$CpuSamples       = 12    # 取樣次數，每次間隔 5 秒（共約 1 分鐘）
$CpuInterval      = 5
$MemLimit         = 90    # 記憶體使用率（%）
$TempLimit        = 90    # 溫度（攝氏）
$DiskFreePct      = 10    # 磁碟剩餘空間同時低於這個百分比…
$DiskFreeGB       = 30    # …和這個容量（GB）才提報，避免大硬碟誤報
$SystemFreeGB     = 5     # 系統磁碟低於這個容量（GB）列為嚴重
$DiskRetryLimit   = 5     # 硬碟讀寫重試、重設累積幾次才提報
$SignatureDays    = 7     # 病毒碼幾天沒更新才提報
$UpdateDays       = 60    # Windows 幾天沒安裝更新才提報（正常每月一次）
$TrendDays        = 14    # 用最近幾天的紀錄估算趨勢
$TrendMinDays     = 7     # 至少累積幾天才估算
$FullSoonDays     = 14    # 預估幾天內會用完空間才提報
$HistoryKeep      = 90    # 歷史紀錄保留幾天
$HotRuns          = 2     # CPU／記憶體連續幾次檢測都超標才算故障，避免短暫滿載誤報
$AppCrashLimit    = 3     # 同一程式在回顧期間內當掉幾次才提報
$WheaLimit        = 10    # 「已自動修正」的硬體錯誤累積幾次才提報
$RemindHours      = 24    # 同一問題持續存在時，隔多久再提醒一次
$ImportantServices = 'EventLog','Dhcp','Dnscache','Winmgmt','BFE','mpssvc','LanmanWorkstation','Audiosrv','Schedule','nsi'

# ---------------------------------------------------------------- 共用
$DataDir    = Join-Path $env:LOCALAPPDATA 'PCHealthCheck'
$ReportPath = Join-Path $DataDir 'report.html'
$StatePath  = Join-Path $DataDir 'state.json'
$HistoryPath = Join-Path $DataDir 'history.json'
if (-not (Test-Path $DataDir)) { New-Item -ItemType Directory -Path $DataDir -Force | Out-Null }

$RunStart  = Get-Date
$Findings  = New-Object System.Collections.ArrayList   # 發現的問題
$Passed    = New-Object System.Collections.ArrayList   # 檢查過且正常
$Unchecked = New-Object System.Collections.ArrayList   # 沒能檢查（不等於正常）
$Metrics   = @{ disk = @{} }                          # 這次的讀數，用來累積趨勢
$Hot       = @{}                                       # 這次超標的項目與連續次數

function Add-Finding {
    # EventTime 有值代表「曾發生的事件」，沒有值代表「目前的狀態」
    param($Key, $Level, $Title, $Detail, $Advice, $EventTime = $null)
    [void]$Findings.Add([pscustomobject]@{
        Key = $Key; Level = $Level; Title = $Title; Detail = $Detail
        Advice = $Advice; EventTime = $EventTime
    })
}

function Invoke-Check {
    # 單一項目出錯不影響其他項目，但會明白列為「未能檢查」
    param($Name, [scriptblock]$Body)
    $before = $Findings.Count
    try {
        $note = & $Body
        if ($Findings.Count -eq $before) {
            [void]$Passed.Add([pscustomobject]@{ Name = $Name; Note = ($note -join '；') })
        }
    } catch {
        [void]$Unchecked.Add([pscustomobject]@{ Name = $Name; Note = $_.Exception.Message })
    }
}

function Get-Events {
    # 只用 LogName＋Id 查詢，來源名稱再自行過濾：電腦上沒有登記某來源時查詢才不會整個失敗
    param($Log, $Ids, $Provider)
    try {
        $all = Get-WinEvent -FilterHashtable @{
            LogName = $Log; Id = $Ids; StartTime = $RunStart.AddDays(-$EventDays)
        } -ErrorAction Stop
    } catch {
        if ($_.FullyQualifiedErrorId -like 'NoMatchingEventsFound*') { return }
        throw
    }
    $all | Where-Object { $Provider -contains $_.ProviderName }
}

function Get-Prop {
    param($Event, [int]$Index)
    if ($Event.Properties.Count -gt $Index) { return $Event.Properties[$Index].Value }
}

function Get-Latest {
    param($Events)
    ($Events | Sort-Object TimeCreated -Descending | Select-Object -First 1).TimeCreated
}

function Format-Times {
    param($Events)
    $t = @($Events | Sort-Object TimeCreated -Descending | Select-Object -First 5 |
        ForEach-Object { $_.TimeCreated.ToString('MM/dd HH:mm') })
    '發生時間：' + ($t -join '、')
}

# ---------------------------------------------------------------- 讀取上次狀態
$PrevHot = @{}; $Notified = @{}
if (Test-Path $StatePath) {
    try {
        $s = Get-Content $StatePath -Raw -Encoding UTF8 | ConvertFrom-Json
        foreach ($p in $s.Hot.PSObject.Properties)      { $PrevHot[$p.Name]  = [int]$p.Value }
        foreach ($p in $s.Notified.PSObject.Properties) { $Notified[$p.Name] = [datetime][long]$p.Value }
    } catch { $PrevHot = @{}; $Notified = @{} }          # 狀態檔毀損就重新開始
}

# ---------------------------------------------------------------- 一、當機、藍屏、異常重開機
$BugHints = @{
    '1a' = '記憶體管理錯誤'; '50' = '記憶體或驅動程式錯誤'; '9f' = '驅動程式電源狀態錯誤'
    'd1' = '驅動程式錯誤（常見為網路卡）'; '0a' = '驅動程式或記憶體錯誤'; 'a' = '驅動程式或記憶體錯誤'
    '3b' = '系統服務錯誤，常見為顯示卡驅動'; '7e' = '驅動程式錯誤'; 'ef' = '重要系統程序終止'
    '116' = '顯示卡驅動無回應'; '119' = '顯示卡排程錯誤'; '124' = '硬體錯誤（CPU、記憶體、供電或過熱）'
    '133' = '驅動程式逾時'; '139' = '系統核心資料毀損'; '7a' = '磁碟讀取錯誤'; '101' = 'CPU 無回應'
}

Invoke-Check '藍屏與異常重開機' {
    $dumps = @(Get-Events 'System' 1001 'Microsoft-Windows-WER-SystemErrorReporting')
    $k41   = @(Get-Events 'System' 41 'Microsoft-Windows-Kernel-Power')
    $e6008 = @(Get-Events 'System' 6008 'EventLog')

    # 藍屏通常同時留下 1001 與「代碼不為 0 的 41」，取較多的一邊，避免重複計算
    $k41Blue  = @($k41 | Where-Object { [long](Get-Prop $_ 0) -ne 0 })
    $k41Power = @($k41 | Where-Object { [long](Get-Prop $_ 0) -eq 0 })
    $blue = $dumps
    if ($k41Blue.Count -gt $dumps.Count) { $blue = $k41Blue }

    if ($blue.Count) {
        $codes = @($blue | ForEach-Object {
            $v = Get-Prop $_ 0
            if ($v -is [string]) { if ($v -match '0x0*([0-9a-fA-F]+)') { $Matches[1].ToLower() } }
            else { '{0:x}' -f [long]$v }
        } | Select-Object -Unique | ForEach-Object {
            if ($BugHints[$_]) { "0x$_（$($BugHints[$_])）" } else { "0x$_" }
        })
        Add-Finding 'bluescreen' '嚴重' "最近 $EventDays 天藍屏 $($blue.Count) 次" `
            "錯誤代碼：$($codes -join '、')。$(Format-Times $blue)" `
            '更新顯示卡、網路卡與晶片組驅動程式。若一再發生，請執行「Windows 記憶體診斷」，並移除最近新增的硬體或軟體。' `
            (Get-Latest ($dumps + $k41Blue))
    }

    $power = $k41Power
    if (-not $k41.Count) { $power = $e6008 }
    if ($power.Count) {
        Add-Finding 'powerloss' '嚴重' "最近 $EventDays 天未正常關機 $($power.Count) 次" (Format-Times $power) `
            '若是停電或您自己長按電源鍵，可以忽略。否則請檢查電源線、電源供應器與散熱。' (Get-Latest $power)
    }
}

Invoke-Check '硬體錯誤（CPU、記憶體、主機板）' {
    $all   = @(Get-Events 'System' (1,17,18,19,20,46,47) 'Microsoft-Windows-WHEA-Logger')
    $fatal = @($all | Where-Object { $_.Level -le 2 })
    if ($fatal.Count) {
        Add-Finding 'whea' '嚴重' "偵測到硬體錯誤 $($fatal.Count) 次" (Format-Times $fatal) `
            '請先備份重要資料。關閉超頻、清理散熱，並執行「Windows 記憶體診斷」。持續發生時建議送修。' (Get-Latest $fatal)
    } elseif ($all.Count -ge $WheaLimit) {
        Add-Finding 'whea-minor' '注意' "已自動修正的硬體錯誤累積 $($all.Count) 次" (Format-Times $all) `
            '目前系統能自行修正。建議更新 BIOS 與晶片組驅動程式，並留意次數是否增加。' (Get-Latest $all)
    } elseif ($all.Count) { "有 $($all.Count) 次已自動修正的輕微錯誤，未達提報標準" }
}

Invoke-Check '程式當掉或沒有回應' {
    $ev  = @(Get-Events 'Application' 1000 'Application Error')
    $ev += @(Get-Events 'Application' 1002 'Application Hang')
    $ev | Group-Object { Get-Prop $_ 0 } | Where-Object { $_.Name -and $_.Count -ge $AppCrashLimit } | ForEach-Object {
        Add-Finding "app:$($_.Name)" '注意' "$($_.Name) 當掉或沒有回應 $($_.Count) 次" (Format-Times $_.Group) `
            '更新或重新安裝這個程式。若許多不同程式都會當掉，較可能是記憶體或系統檔案問題。' (Get-Latest $_.Group)
    }
}

# ---------------------------------------------------------------- 二、變慢、記憶體、過熱
function Test-Hot {
    # 連續 $HotRuns 次超標才回傳 $true
    param($Key)
    $n = 1
    if ($PrevHot[$Key]) { $n = $PrevHot[$Key] + 1 }
    $Hot[$Key] = $n
    $n -ge $HotRuns
}

Invoke-Check 'CPU 使用率' {
    # 用 CIM 類別而不用 Get-Counter：後者的計數器名稱在中文版 Windows 可能不同
    $first = @{}
    foreach ($p in Get-Process) { $first[$p.Id] = $p.CPU }
    $sum = 0
    for ($i = 0; $i -lt $CpuSamples; $i++) {
        Start-Sleep -Seconds $CpuInterval
        $c = Get-CimInstance Win32_PerfFormattedData_PerfOS_Processor -Filter "Name='_Total'" -ErrorAction Stop
        if ($null -eq $c) { throw '讀不到 CPU 使用率' }
        $sum += [double]$c.PercentProcessorTime
    }
    $avg = [math]::Round($sum / $CpuSamples)
    $Metrics.cpu = $avg
    if ($avg -ge $CpuLimit) {
        if (Test-Hot 'cpu') {
            $top = @(Get-Process | Where-Object { $null -ne $first[$_.Id] -and $null -ne $_.CPU } |
                Sort-Object { $_.CPU - $first[$_.Id] } -Descending | Select-Object -First 3 | ForEach-Object { $_.ProcessName })
            Add-Finding 'cpu' '注意' "CPU 持續滿載（平均 $avg%）" "用量最高的程式：$($top -join '、')" `
                '若不是您正在使用的程式，可以在工作管理員結束它，並用 Windows 安全性掃描一次。'
        } else { "平均 $avg%，偏高，下次檢測仍偏高才會提報" }
    } else { "平均 $avg%" }
}

Invoke-Check '記憶體' {
    $os = Get-CimInstance Win32_OperatingSystem -ErrorAction Stop
    if (-not $os.TotalVisibleMemorySize) { throw '讀不到記憶體資訊' }
    $used = [math]::Round((1 - $os.FreePhysicalMemory / $os.TotalVisibleMemorySize) * 100)
    $gb   = [math]::Round($os.TotalVisibleMemorySize / 1MB, 1)
    $Metrics.mem = $used
    if ($used -ge $MemLimit) {
        if (Test-Hot 'memory') {
            $top = @(Get-Process | Group-Object ProcessName | ForEach-Object {
                [pscustomobject]@{ Name = $_.Name; MB = [math]::Round(($_.Group | Measure-Object WorkingSet64 -Sum).Sum / 1MB) }
            } | Sort-Object MB -Descending | Select-Object -First 3 | ForEach-Object { "$($_.Name)（$($_.MB) MB）" })
            Add-Finding 'memory' '注意' "記憶體快用完（已用 $used%，共 $gb GB）" "用量最高的程式：$($top -join '、')" `
                '關閉不用的程式或瀏覽器分頁，或重新開機。若經常發生，考慮加裝記憶體。'
        } else { "已用 $used%，偏高，下次檢測仍偏高才會提報" }
    } else { "已用 $used%，共 $gb GB" }
}

Invoke-Check '溫度' {
    $down = @(Get-Events 'System' 86 'Microsoft-Windows-Kernel-Power')
    if ($down.Count) {
        Add-Finding 'thermal-shutdown' '嚴重' "因過熱而自動關機 $($down.Count) 次" (Format-Times $down) `
            '清理風扇與出風口的灰塵，確認風扇會轉。筆電請放在硬的平面上使用。' (Get-Latest $down)
    }
    $z = $null
    try { $z = @(Get-CimInstance Win32_PerfFormattedData_Counters_ThermalZoneInformation -ErrorAction Stop) } catch { $z = @() }
    # HighPrecisionTemperature 單位是 0.1 K；過濾掉明顯不合理的假讀數
    $temps = @($z | Where-Object { $_.HighPrecisionTemperature } |
        ForEach-Object { [math]::Round($_.HighPrecisionTemperature / 10 - 273.15) } |
        Where-Object { $_ -gt 5 -and $_ -lt 125 })
    if (-not $temps.Count) {
        if (-not $down.Count) { throw '這台電腦的主機板沒有向 Windows 提供溫度讀數，只能檢查是否曾因過熱關機（沒有發現）' }
        return
    }
    $max = ($temps | Measure-Object -Maximum).Maximum
    $Metrics.temp = $max
    if ($max -ge $TempLimit) {
        Add-Finding 'temperature' '嚴重' "溫度過高（$max°C）" '這是主機板回報的溫度區讀數。' `
            '先關閉高負載程式讓電腦降溫，並清理風扇與出風口的灰塵。'
    } else { "最高 $max°C" }
}

# ---------------------------------------------------------------- 硬碟
Invoke-Check '硬碟健康狀態' {
    $disks = @(Get-PhysicalDisk -ErrorAction Stop)
    if (-not $disks.Count) { throw '讀不到硬碟資訊' }
    $unknown = @()
    foreach ($d in $disks) {
        $h = [string]$d.HealthStatus
        if ($h -eq 'Healthy') { continue }
        if ($h -notin 'Warning', 'Unhealthy') { $unknown += $d.FriendlyName; continue }
        Add-Finding "disk-health:$($d.UniqueId)" '嚴重' "硬碟可能即將故障：$($d.FriendlyName)" "Windows 回報的健康狀態：$h" `
            '請立即備份重要資料，並儘快更換這顆硬碟。'
    }
    if ($unknown.Count -eq $disks.Count) { throw "硬碟沒有提供健康狀態：$($unknown -join '、')" }
    if ($unknown.Count) {
        [void]$Unchecked.Add([pscustomobject]@{ Name = '部分硬碟的健康狀態'; Note = $unknown -join '、' })
    }
    "$($disks.Count - $unknown.Count) 顆硬碟健康"
}

Invoke-Check '硬碟讀寫錯誤' {
    # disk 7 = 壞軌、52 = 硬碟自我預測即將故障；Ntfs 55 = 檔案系統損毀
    $bad = @(Get-Events 'System' (7,52) 'disk')
    if ($bad.Count) {
        Add-Finding 'disk-bad' '嚴重' "硬碟出現壞軌或故障預警 $($bad.Count) 次" (Format-Times $bad) `
            '請立即備份重要資料，並考慮更換硬碟。若當時接著外接硬碟或隨身碟，也可能是該裝置的問題。' (Get-Latest $bad)
    }
    $fs = @(Get-Events 'System' 55 ('Ntfs','Microsoft-Windows-Ntfs'))
    if ($fs.Count) {
        Add-Finding 'disk-ntfs' '嚴重' "磁碟檔案系統損毀 $($fs.Count) 次" (Format-Times $fs) `
            '先備份重要資料，再到「檔案總管」對磁碟按右鍵 →「內容」→「工具」→「檢查」。' (Get-Latest $fs)
    }
    # disk 11／51／153、控制器 129 = 讀寫錯誤、重試或重設；拔除外接裝置也會產生，因此累積多次才提報
    $retry  = @(Get-Events 'System' (11,51,153) 'disk')
    $retry += @(Get-Events 'System' 129 ('storahci','stornvme','iaStorA','iaStorAC','iaStorAVC','iaStorVD'))
    if ($retry.Count -ge $DiskRetryLimit) {
        Add-Finding 'disk-retry' '注意' "硬碟讀寫不穩定 $($retry.Count) 次" (Format-Times $retry) `
            '先備份重要資料，檢查硬碟連接線，並更新硬碟韌體與晶片組驅動程式。' (Get-Latest $retry)
    } elseif ($retry.Count) { "有 $($retry.Count) 次讀寫重試，未達提報標準" }
}

Invoke-Check '硬碟空間' {
    # DriveType 3 = 本機硬碟；略過 5 GB 以下的小分割區
    $vol = @(Get-CimInstance Win32_LogicalDisk -Filter 'DriveType = 3' -ErrorAction Stop | Where-Object { $_.Size -gt 5GB })
    if (-not $vol.Count) { throw '讀不到磁碟空間' }
    $note = @()
    foreach ($v in $vol) {
        $free = [math]::Round($v.FreeSpace / 1GB, 1)
        $pct  = [math]::Round($v.FreeSpace / $v.Size * 100)
        $note += "$($v.DeviceID) 剩 $free GB（$pct%）"
        $Metrics.disk[$v.DeviceID] = $free
        $level = $null
        if ($pct -lt $DiskFreePct -and $free -lt $DiskFreeGB) { $level = '注意' }
        if ($v.DeviceID -eq $env:SystemDrive -and $free -lt $SystemFreeGB) { $level = '嚴重' }
        if ($level) {
            Add-Finding "disk-space:$($v.DeviceID)" $level "$($v.DeviceID) 磁碟空間不足" "剩餘 $free GB（$pct%）" `
                '到「設定」→「系統」→「儲存體」清理暫存檔，並清空資源回收筒，或將大型檔案移到其他硬碟。'
        }
    }
    $note
}

# ---------------------------------------------------------------- 三、網路、驅動程式、系統服務
Invoke-Check '網路連線' {
    $ok = $false; $err = ''
    for ($i = 0; $i -lt 3 -and -not $ok; $i++) {
        if ($i) { Start-Sleep -Seconds 5 }
        try {
            $r = Invoke-WebRequest 'http://www.msftconnecttest.com/connecttest.txt' -UseBasicParsing -TimeoutSec 10 -ErrorAction Stop
            if ("$($r.Content)" -like '*Microsoft Connect Test*') { $ok = $true }
            else { $err = '連線被導向其他網頁，可能需要先登入 Wi-Fi' }
        } catch { $err = $_.Exception.Message }
    }
    if ($ok) { return '可連上網際網路' }

    $gw = $null
    try {
        $gw = (Get-NetRoute -DestinationPrefix '0.0.0.0/0' -ErrorAction Stop |
            Sort-Object RouteMetric | Select-Object -First 1).NextHop
    } catch { $gw = $null }
    if (-not $gw) {
        $where = '電腦沒有取得網路連線'
        $tip   = '確認網路線或 Wi-Fi 已連接，且沒有開啟飛航模式。'
    } elseif (Test-Connection $gw -Count 2 -Quiet) {
        $where = "可以連到分享器（$gw），但連不上網際網路"
        $tip   = '重新啟動分享器與數據機。若仍無法連線，請聯絡網路業者。'
    } else {
        $where = "連不到分享器（$gw），或分享器不回應測試"
        $tip   = '重新連接 Wi-Fi 或網路線，並重新啟動分享器。'
    }
    Add-Finding 'network' '注意' '無法連上網際網路' "$where。$err" $tip
}

Invoke-Check '裝置與驅動程式' {
    # 22 = 使用者自己停用、45 = 目前沒接上，都不是故障
    $bad = @(Get-CimInstance Win32_PnPEntity -Filter 'ConfigManagerErrorCode <> 0' -ErrorAction Stop |
        Where-Object { $_.ConfigManagerErrorCode -notin 22, 45 })
    foreach ($d in $bad) {
        $name = $d.Name
        if (-not $name) { $name = '未知裝置' }
        $why = "錯誤代碼 $($d.ConfigManagerErrorCode)"
        if ($d.ConfigManagerErrorCode -eq 28) { $why += '：沒有安裝驅動程式' }
        if ($d.ConfigManagerErrorCode -eq 43) { $why += '：裝置回報故障' }
        Add-Finding "device:$($d.DeviceID)" '注意' "裝置異常：$name" $why `
            '在「裝置管理員」對該裝置按右鍵，選「更新驅動程式」，或到電腦／主機板廠商網站下載。'
    }
    $tdr = @(Get-Events 'System' 4101 'Display')
    if ($tdr.Count) {
        Add-Finding 'display' '注意' "顯示卡驅動程式停止回應 $($tdr.Count) 次" (Format-Times $tdr) `
            '到顯示卡廠商網站更新驅動程式。若玩遊戲時才發生，也請檢查散熱。' (Get-Latest $tdr)
    }
}

Invoke-Check '系統服務' {
    $crash = @(Get-Events 'System' (7031,7034) 'Service Control Manager')
    $crash | Group-Object { Get-Prop $_ 0 } | Where-Object { $_.Name } | ForEach-Object {
        Add-Finding "svc-crash:$($_.Name)" '注意' "服務「$($_.Name)」意外停止 $($_.Count) 次" (Format-Times $_.Group) `
            '若屬於某個軟體，請更新或重新安裝該軟體。' (Get-Latest $_.Group)
    }
    $boot = (Get-CimInstance Win32_OperatingSystem -ErrorAction Stop).LastBootUpTime
    if (((Get-Date) - $boot).TotalMinutes -lt 10) { return '剛開機，略過服務狀態檢查' }
    $svc = @(Get-CimInstance Win32_Service -ErrorAction Stop)
    foreach ($s in $svc) {
        if ($ImportantServices -contains $s.Name -and $s.StartMode -eq 'Auto' -and $s.State -ne 'Running') {
            Add-Finding "svc-stopped:$($s.Name)" '嚴重' "重要服務沒有執行：$($s.DisplayName)" "服務名稱：$($s.Name)" `
                '重新開機後再檢測一次。若仍沒有執行，請用 Windows 安全性做完整掃描。'
        }
    }
}

# ---------------------------------------------------------------- 四、安全
Invoke-Check '防毒軟體' {
    $av = @(Get-CimInstance -Namespace root/SecurityCenter2 -ClassName AntiVirusProduct -ErrorAction Stop)
    if (-not $av.Count) { throw 'Windows 安全中心沒有回報任何防毒軟體' }
    # productState 沒有官方文件，以下是普遍採用的解讀：0x1000 = 啟用中、0x10 = 病毒碼過期
    $on = @($av | Where-Object { [int64]$_.productState -band 0x1000 })
    if (-not $on.Count) {
        Add-Finding 'av-off' '嚴重' '防毒軟體沒有開啟' "已安裝：$((@($av | ForEach-Object { $_.displayName })) -join '、')" `
            '打開「Windows 安全性」→「病毒與威脅防護」，開啟即時保護。若不是您自己關閉的，請做一次完整掃描。'
        return
    }
    foreach ($a in $on) {
        $old = [bool]([int64]$a.productState -band 0x10)
        $detail = '安全中心回報病毒碼已過期'
        if ($a.displayName -like '*Defender*') {
            $age = $null
            try { $age = (Get-MpComputerStatus -ErrorAction Stop).AntivirusSignatureAge } catch { $age = $null }
            if ($null -ne $age) { $old = $age -ge $SignatureDays; $detail = "病毒碼已 $age 天沒有更新" }
        }
        if ($old) {
            Add-Finding "av-old:$($a.displayName)" '注意' "病毒碼過期：$($a.displayName)" $detail '打開防毒軟體，手動更新一次病毒碼。'
        }
    }
    "$((@($on | ForEach-Object { $_.displayName })) -join '、') 啟用中"
}

Invoke-Check 'Windows 更新' {
    # 直接讀原始字串並固定用「月/日/年」解析，避免中文地區設定把月日弄反
    $dates = @(Get-CimInstance Win32_QuickFixEngineering -ErrorAction Stop | ForEach-Object {
        $d = [datetime]::MinValue
        if ([datetime]::TryParseExact([string]$_.CimInstanceProperties['InstalledOn'].Value, 'M/d/yyyy',
            [Globalization.CultureInfo]::InvariantCulture, [Globalization.DateTimeStyles]::None, [ref]$d)) { $d }
    })
    if (-not $dates.Count) { throw '讀不到更新紀錄' }
    # 剛安裝或大改版升級過的系統，以安裝日為準
    $dates += (Get-CimInstance Win32_OperatingSystem -ErrorAction Stop).InstallDate
    $last = $dates | Where-Object { $_ } | Sort-Object -Descending | Select-Object -First 1
    $days = [math]::Floor(($RunStart - $last).TotalDays)
    if ($days -ge $UpdateDays) {
        Add-Finding 'update-old' '注意' "Windows 已 $days 天沒有安裝更新" "上次更新：$($last.ToString('yyyy/MM/dd'))" `
            '打開「設定」→「Windows Update」檢查更新，並確認更新沒有被暫停。'
    } else { "上次更新 $($last.ToString('yyyy/MM/dd'))" }
}

# ---------------------------------------------------------------- 五、歷史趨勢（每天一筆）
$History = @()
if (Test-Path $HistoryPath) {
    try {
        $h = Get-Content $HistoryPath -Raw -Encoding UTF8 | ConvertFrom-Json
        $History = @($h.days | Where-Object { $_.day })
    } catch { $History = @() }                           # 檔案毀損就重新累積
}

function Add-Average {
    # 回傳加入新讀數後的「總和、次數」，沒有讀數就維持原值
    param($Old, $Value)
    $sum = 0; $n = 0
    if ($Old) { $sum = $Old.sum; $n = $Old.n }
    if ($null -ne $Value) { $sum += $Value; $n++ }
    [pscustomobject]@{ sum = $sum; n = $n }
}

$today = $RunStart.ToString('yyyyMMdd')
$old   = $History | Where-Object { $_.day -eq $today } | Select-Object -First 1
$temp  = $Metrics.temp
if ($old -and $null -ne $old.temp -and ($null -eq $temp -or $old.temp -gt $temp)) { $temp = $old.temp }
$disk  = [pscustomobject]$Metrics.disk
if ($old -and -not $Metrics.disk.Count) { $disk = $old.disk }
$entry = [pscustomobject]@{
    day = $today; cpu = (Add-Average $old.cpu $Metrics.cpu); mem = (Add-Average $old.mem $Metrics.mem)
    temp = $temp; disk = $disk
}
$History = @(@($History | Where-Object { $_.day -ne $today }) + $entry | Sort-Object day | Select-Object -Last $HistoryKeep)

function ConvertFrom-Day { param($Day) [datetime]::ParseExact($Day, 'yyyyMMdd', [Globalization.CultureInfo]::InvariantCulture) }

function Get-DaysLeft {
    # 預估幾天後用完；資料不足回傳 $null，沒有持續減少回傳 -1
    # 用「兩兩斜率的中位數」並要求半數以上的日子在減少，偶爾裝一個大程式不會被誤判成趨勢
    param($Drive)
    $from = $RunStart.Date.AddDays(-$TrendDays)
    $pts = @($History | Where-Object { (ConvertFrom-Day $_.day) -ge $from -and $null -ne $_.disk.$Drive } |
        ForEach-Object { [pscustomobject]@{ X = ((ConvertFrom-Day $_.day) - $from).TotalDays; Y = [double]$_.disk.$Drive } })
    if ($pts.Count -lt $TrendMinDays) { return $null }
    $slopes = @(); $down = 0
    for ($i = 0; $i -lt $pts.Count; $i++) {
        if ($i -and $pts[$i].Y -lt $pts[$i - 1].Y) { $down++ }
        for ($j = $i + 1; $j -lt $pts.Count; $j++) { $slopes += ($pts[$j].Y - $pts[$i].Y) / ($pts[$j].X - $pts[$i].X) }
    }
    $slopes = @($slopes | Sort-Object)
    $mid = $slopes[[math]::Floor($slopes.Count / 2)]
    if ($mid -ge 0 -or $down * 2 -lt ($pts.Count - 1)) { return -1 }
    [math]::Floor($pts[-1].Y / -$mid)
}

Invoke-Check '硬碟空間趨勢' {
    if (-not $Metrics.disk.Count) { throw '這次讀不到磁碟空間' }
    $note = @()
    foreach ($d in ($Metrics.disk.Keys | Sort-Object)) {
        $left = Get-DaysLeft $d
        if ($null -eq $left)   { $note += "$d 資料累積中（滿 $TrendMinDays 天後開始估算）" }
        elseif ($left -lt 0)   { $note += "$d 沒有持續減少" }
        elseif ($left -gt 365) { $note += "$d 一年內不會用完" }
        elseif ($left -gt $FullSoonDays -or @($Findings | Where-Object { $_.Key -eq "disk-space:$d" }).Count) {
            $note += "$d 照目前速度約 $left 天後用完"
        } else {
            Add-Finding "disk-trend:$d" '注意' "$d 照目前速度約 $left 天後會用完空間" "目前剩餘 $($Metrics.disk[$d]) GB，依最近 $TrendDays 天的變化估算。" `
                '檢查最近是否有程式大量產生檔案，並到「設定」→「系統」→「儲存體」查看哪些項目占用最多。'
        }
    }
    $note
}

# ---------------------------------------------------------------- 決定要通知哪些
# 事件：有比上次通知更新的事件才通知（「注意」等級另受 $RemindHours 限制）
# 狀態：新出現就通知，持續存在則每 $RemindHours 小時提醒一次
$ToNotify = @($Findings | Where-Object {
    $last = $Notified[$_.Key]
    if ($null -eq $last) { return $true }
    $waited = ($RunStart - $last).TotalHours -ge $RemindHours
    if ($_.EventTime) { ($_.EventTime -gt $last) -and ($waited -or $_.Level -eq '嚴重') }
    else { $waited }
})
$NextNotified = @{}
foreach ($f in $Findings) {
    if ($Notified[$f.Key]) { $NextNotified[$f.Key] = [string]$Notified[$f.Key].Ticks }
}
foreach ($f in $ToNotify) { $NextNotified[$f.Key] = [string]$RunStart.Ticks }

# ---------------------------------------------------------------- 報告
function ConvertTo-Html2 { param($Text) [System.Net.WebUtility]::HtmlEncode([string]$Text) }

$rows = New-Object System.Text.StringBuilder
foreach ($f in ($Findings | Sort-Object { if ($_.Level -eq '嚴重') { 0 } else { 1 } })) {
    $cls = 'warn'; if ($f.Level -eq '嚴重') { $cls = 'bad' }
    [void]$rows.Append("<section class='$cls'><h2><span>$($f.Level)</span>$(ConvertTo-Html2 $f.Title)</h2><p>$(ConvertTo-Html2 $f.Detail)</p><p><b>建議：</b>$(ConvertTo-Html2 $f.Advice)</p></section>")
}
$summary = "發現 $($Findings.Count) 個問題"
if (-not $Findings.Count) { $summary = '沒有發現問題' }
if ($Unchecked.Count) { $summary += "，有 $($Unchecked.Count) 項未能檢查" }

$lists = ''
foreach ($g in @(@('正常', $Passed), @('未能檢查（不代表正常）', $Unchecked))) {
    if ($g[1].Count) {
        $li = ($g[1] | ForEach-Object {
            $n = ''; if ($_.Note) { $n = "：$(ConvertTo-Html2 $_.Note)" }
            "<li>$(ConvertTo-Html2 $_.Name)$n</li>"
        }) -join ''
        $lists += "<h3>$($g[0])</h3><ul>$li</ul>"
    }
}
$recent = @($History | Select-Object -Last $TrendDays | Sort-Object day -Descending)
$drives = @($recent | ForEach-Object { $_.disk.PSObject.Properties } | ForEach-Object { $_.Name } | Where-Object { $_ -like '?:' } | Sort-Object -Unique)
function Format-Average { param($A) if ($A.n) { "$([math]::Round($A.sum / $A.n))%" } else { '－' } }
$trend = '<tr><th>日期</th><th>平均 CPU</th><th>平均記憶體</th><th>最高溫度</th>' +
    (($drives | ForEach-Object { "<th>$(ConvertTo-Html2 $_) 剩餘</th>" }) -join '') + '</tr>'
foreach ($h in $recent) {
    $tp = '－'; if ($null -ne $h.temp) { $tp = "$($h.temp)°C" }
    $trend += "<tr><td>$((ConvertFrom-Day $h.day).ToString('MM/dd'))</td><td>$(Format-Average $h.cpu)</td><td>$(Format-Average $h.mem)</td><td>$tp</td>"
    foreach ($d in $drives) {
        $v = '－'; if ($null -ne $h.disk.$d) { $v = "$($h.disk.$d) GB" }
        $trend += "<td>$v</td>"
    }
    $trend += '</tr>'
}
$html = @"
<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><title>電腦檢測報告</title>
<meta name="viewport" content="width=device-width"><style>
:root{color-scheme:light dark}
body{font:16px/1.7 "Microsoft JhengHei UI",sans-serif;max-width:760px;margin:32px auto;padding:0 20px}
h1{margin-bottom:0}h2{font-size:18px;margin:0}section{border:1px solid #8886;border-radius:8px;padding:14px 18px;margin:14px 0}
section p{margin:6px 0;overflow-wrap:anywhere}span{color:#fff;font-size:13px;border-radius:4px;padding:2px 8px;margin-right:10px}
.scroll{overflow-x:auto}table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}th,td{text-align:right;padding:6px 10px;border-bottom:1px solid #8886;white-space:nowrap}th:first-child,td:first-child{text-align:left}
.bad span{background:#b3261e}.warn span{background:#8a5a00}
</style></head><body><h1>$summary</h1>
<p>檢測時間 $($RunStart.ToString('yyyy/MM/dd HH:mm'))，事件回顧最近 $EventDays 天</p>
$rows$lists<h3>最近 $TrendDays 天趨勢</h3><div class="scroll"><table>$trend</table></div></body></html>
"@
$utf8 = New-Object System.Text.UTF8Encoding($true)
[System.IO.File]::WriteAllText($ReportPath, $html, $utf8)

# ---------------------------------------------------------------- 桌面通知
function Show-Notice {
    param($Title, $Body)
    try {
        [void][Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime]
        [void][Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime]
        $uri = ConvertTo-Html2 ([uri]$ReportPath).AbsoluteUri
        $xml = New-Object Windows.Data.Xml.Dom.XmlDocument
        $xml.LoadXml("<toast activationType='protocol' launch='$uri'><visual><binding template='ToastGeneric'><text>$(ConvertTo-Html2 $Title)</text><text>$(ConvertTo-Html2 $Body)</text></binding></visual><actions><action content='打開報告' activationType='protocol' arguments='$uri'/></actions></toast>")
        $app = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe'
        $toast = New-Object Windows.UI.Notifications.ToastNotification $xml
        [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($app).Show($toast)
    } catch {
        # 新式通知不能用時，改用系統匣氣球通知
        Add-Type -AssemblyName System.Windows.Forms, System.Drawing
        $n = New-Object System.Windows.Forms.NotifyIcon
        $n.Icon = [System.Drawing.SystemIcons]::Warning
        $n.Visible = $true
        $n.ShowBalloonTip(10000, $Title, "$Body`n報告：$ReportPath", 'Warning')
        Start-Sleep -Seconds 10
        $n.Dispose()
    }
}

$sent = $true
try {
    if ($Welcome) {
        Show-Notice '電腦故障檢測已啟用' $summary
    } elseif ($ToNotify.Count) {
        $body = (@($ToNotify | Select-Object -First 3 | ForEach-Object { $_.Title }) -join "`n")
        if ($ToNotify.Count -gt 3) { $body += "`n另有 $($ToNotify.Count - 3) 項" }
        Show-Notice '電腦檢測發現問題' $body
    }
} catch {
    $sent = $false
    Write-Warning "通知送出失敗：$($_.Exception.Message)"
}

# 通知失敗時不記錄為已通知，下次會再試
if (-not $sent) {
    $NextNotified = @{}
    foreach ($k in $Notified.Keys) { $NextNotified[$k] = [string]$Notified[$k].Ticks }
}
$state = @{ Hot = $Hot; Notified = $NextNotified } | ConvertTo-Json -Depth 4
[System.IO.File]::WriteAllText($StatePath, $state, $utf8)
[System.IO.File]::WriteAllText($HistoryPath, (@{ days = $History } | ConvertTo-Json -Depth 5), $utf8)

Write-Host $summary
Write-Host "報告：$ReportPath"
if ($Show) { Start-Process $ReportPath }
