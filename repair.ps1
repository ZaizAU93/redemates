$ErrorActionPreference = 'Stop'
$p = 'src\main\resources\static\ride_mate_app.js'
if (-not (Test-Path $p)) { throw "Не найден $p" }
$c = [System.IO.File]::ReadAllText($p)
$pairs = @(
  @('const tg = window.Telegram.WebApp;', 'const tg = (window.Telegram && window.Telegram.WebApp) ? window.Telegram.WebApp : null;'),
  @("tg.ready();`r`ntg.expand();", 'if (tg) { tg.ready(); tg.expand(); }'),
  @("tg.ready();`ntg.expand();", 'if (tg) { tg.ready(); tg.expand(); }'),
  @('let tgInitData = tg.initData', 'let tgInitData = (tg && tg.initData)'),
  @('let isTestMode = !(tg.initData', 'let isTestMode = !(tgInitData'),
  @('tg.initDataUnsafe?.start_param', '(tg && tg.initDataUnsafe ? tg.initDataUnsafe.start_param : null)'),
  @('= >', '=>'),
  @('onclic k =', 'onclick ='),
  @('textConte nt =', 'textContent ='),
  @('tgI nitData', 'tgInitData'),
  @('con st ', 'const '),
  @('innerH TML', 'innerHTML'),
  @('inner HTML', 'innerHTML'),
  @('ge tElementById', 'getElementById'),
  @('containe rEl', 'containerEl'),
  @('chatsLis t', 'chatsList'),
  @('point er', 'pointer'),
  @('p osition:fixed', 'position:fixed'),
  @('# 4CAF50', '#4CAF50'),
  @('''button ''', '''button'''),
  @('.replaceAll(''&'', ''&'')', '.replaceAll(''&'', ''&amp;'')'),
  @('.replaceAll(''<'', ''<'')', '.replaceAll(''<'', ''&lt;'')'),
  @('.replaceAll(''>'', ''>'')', '.replaceAll(''>'', ''&gt;'')'),
  @(".replaceAll('`"', '`"')", ".replaceAll('`"', '&quot;')"),
  @(".replaceAll(`"', ''');", ".replaceAll(`"', '&#39;');"),
  @('reviewsCache.get(telegramId );', 'reviewsCache.get(telegramId);'),
  @('const COORD_PATTERN = /[(]?\s*(\d{1,2}.\d{3,6}),\s*(\d{1,3}.\d{3,6})\s*[)]?/g;', 'const COORD_PATTERN = /[(]?(\d{1,2}\.\d{3,6}),\s*(\d{1,3}\.\d{3,6})[)]?/g;'),
  @('/ <html', '/<html'),
  @('[ "{}]', '["{}]'),
  @('tg.openTelegramLink(', 'if (tg && tg.openTelegramLink) tg.openTelegramLink('),
  @("getElementById('fromSelected').classList", "getElementById('fromSelected')?.classList"),
  @("getElementById('toSelected').classList", "getElementById('toSelected')?.classList"),
  @("getElementById('myRide').classList", "getElementById('myRide')?.classList")
)
foreach ($pr in $pairs) { $c = $c.Replace($pr[0], $pr[1]) }
[System.IO.File]::WriteAllText($p, $c, (New-Object System.Text.UTF8Encoding $false))
Copy-Item $p 'target\classes\static\ride_mate_app.js' -Force
$bad = @('= >','innerH TML','inner HTML','ge tElementById','con st ','onclic k','textConte nt','tgI nitData','containe rEl','chatsLis t','point er','p osition:fixed') | Where-Object { $c.Contains($_) }
if ($bad) { Write-Host ("ОСТАЛОСЬ: " + ($bad -join ', ')) } else { Write-Host 'CLEAN: синтаксических обрывков нет' }
Write-Host 'Готово. Обнови браузер Ctrl+F5 и подними ?v= у скриптов.'