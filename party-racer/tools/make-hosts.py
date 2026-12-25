#!/usr/bin/env python3
"""產生摔角擂台、三對三足球、吹牛骰、找臥底、躲避球、快槍手、德州撲克、泛舟的主機頁（共用同一個版型）。

用法：python3 tools/make-hosts.py（在 party-racer 資料夾執行）
改版型時改這裡再重新產生，各頁就會一起更新。
"""
import os

os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))


def setting(label, id_, aria, row=''):
    rid = f' id="{row}"' if row else ''
    return f"""      <div class="setting-row"{rid}>
        <span class="setting-label">{label}</span>
        <div id="{id_}" class="chips" role="radiogroup" aria-label="{aria}"></div>
      </div>
"""


BOTS = setting('電腦玩家', 'bot-chips', '電腦玩家數量') + setting('電腦強度', 'lv-chips', '電腦強度')
RESULTS = """  <div id="results" class="results hidden">
    <canvas id="confetti"></canvas>
    <div class="results-inner">
      <div id="results-title" class="results-title">比賽結果</div>
      <div id="podium" class="podium portrait-podium"></div>
      <div id="results-table" class="results-table"></div>
      <div class="results-actions">
        <button id="again-btn" class="btn go big">再來一場</button>
        <button id="lobby-btn" class="btn blue big">回等候室</button>
      </div>
    </div>
  </div>
"""
HUD_COMMON = """  <div id="hud-count" class="hud-count"></div>
  <div id="hud-banner" class="hud-banner"><span></span></div>
  <div id="hud-toasts" class="hud-toasts"></div>
  <div class="hud-buttons">
    <span class="hud-room">房間 <b id="hud-room"></b></span>
    <button id="end-btn" class="btn small">結束比賽</button>
  </div>
"""

GAMES = [
    dict(
        file='sumo.html', title='摔角擂台', cls='host sumo', flag='flag sumo', start='開打！', script='sumo-host.js',
        settings='      <div id="track-list" class="track-list arena-list"></div>\n      <div id="track-info" class="track-info"></div>\n'
        + setting('回合數', 'round-chips', '回合數') + setting('道具', 'item-chips', '擂台道具') + BOTS,
        stage="""  <canvas id="game"></canvas>
  <div class="hud-clock"><div id="hud-timer" class="clock">ROUND 1/5</div></div>
  <div id="hud-standings" class="hud-rank brawl-rank"></div>
""",
    ),
    dict(
        file='soccer.html', title='三對三足球', cls='host soccer', flag='flag ball', start='開球！', script='soccer-host.js',
        settings='      <div id="track-list" class="track-list arena-list"></div>\n      <div id="track-info" class="track-info"></div>\n      <div id="team-preview" class="team-preview"></div>\n'
        + setting('比賽時間', 'time-chips', '比賽時間') + BOTS,
        stage="""  <canvas id="game"></canvas>
  <div class="hud-score">
    <span class="sc-team red"><b>紅隊</b><i id="sc-red">0</i></span>
    <span id="hud-timer" class="clock">3:00</span>
    <span class="sc-team blue"><i id="sc-blue">0</i><b>藍隊</b></span>
  </div>
""",
    ),
    dict(
        file='dice.html', title='吹牛骰', cls='host dice', flag='flag die', start='開骰！', script='dice-host.js',
        settings='      <div id="track-info" class="track-info"></div>\n'
        + setting('局數', 'round-chips', '局數') + setting('思考時間', 'turn-chips', '每回合思考時間') + setting('懲罰', 'punish-chips', '懲罰方式') + BOTS,
        stage="""  <div id="dice-stage" class="table-stage">
    <div class="dice-top">
      <div id="dice-round" class="clock">第 1 局</div>
      <div id="dice-rule" class="rule-tag"></div>
    </div>
    <div class="dice-center">
      <div id="dice-bid" class="bid-bubble"></div>
      <div id="dice-history" class="bid-history"></div>
      <div id="dice-reveal" class="dice-reveal hidden"></div>
    </div>
    <div id="dice-seats" class="seats"></div>
  </div>
""",
    ),
    dict(
        file='spy.html', title='找臥底', cls='host spy', flag='flag spy', start='發詞！', script='spy-host.js',
        settings='      <div id="track-info" class="track-info"></div>\n'
        + setting('描述時間', 'talk-chips', '每人描述時間') + setting('白板', 'blank-chips', '白板') + BOTS,
        stage="""  <div id="spy-stage" class="table-stage">
    <div class="dice-top">
      <div id="spy-round" class="clock">第 1 輪</div>
      <div id="spy-phase" class="rule-tag"></div>
    </div>
    <div id="spy-center" class="spy-center"></div>
    <div id="spy-seats" class="seats"></div>
  </div>
""",
    ),
    dict(
        file='dodge.html', title='躲避球', cls='host dodge', flag='flag dodge', start='開打！', script='dodge-host.js',
        settings='      <canvas id="dodge-thumb" class="lobby-thumb"></canvas>\n      <div id="track-info" class="track-info"></div>\n      <div id="team-preview" class="team-preview"></div>\n'
        + setting('賽制', 'round-chips', '幾勝制') + setting('球數', 'ball-chips', '場上幾顆球') + BOTS,
        stage="""  <canvas id="game"></canvas>
  <div class="hud-score">
    <span class="sc-team red"><b>紅隊</b><i id="sc-red">0</i></span>
    <span id="hud-timer" class="clock">1:20</span>
    <span class="sc-team blue"><i id="sc-blue">0</i><b>藍隊</b></span>
  </div>
  <div id="hud-alive" class="hud-alive"></div>
""",
    ),
    dict(
        file='draw.html', title='快槍手對決', cls='host draw', flag='flag draw', start='決鬥！', script='draw-host.js',
        settings='      <canvas id="draw-thumb" class="lobby-thumb"></canvas>\n      <div id="track-info" class="track-info"></div>\n'
        + setting('模式', 'mode-chips', '比賽模式') + setting('回合數', 'round-chips', '回合數', 'round-row') + setting('假口令', 'fake-chips', '假口令') + BOTS,
        stage="""  <canvas id="game"></canvas>
  <div class="hud-clock"><div id="hud-timer" class="clock">第 1 回合</div></div>
  <div id="draw-cue" class="draw-cue"></div>
  <div id="hud-standings" class="hud-rank brawl-rank"></div>
  <div id="draw-bracket" class="draw-bracket hidden"></div>
""",
    ),
    dict(
        file='poker.html', title='德州撲克', cls='host poker', flag='flag poker', start='發牌！', script='poker-host.js',
        settings='      <div id="track-info" class="track-info"></div>\n      <button id="guide-btn" class="btn blue guide-btn" type="button">📖 玩法說明＋牌型表</button>\n'
        + setting('手數', 'hand-chips', '打幾手') + setting('思考時間', 'turn-chips', '每次思考時間') + setting('新手提示', 'hint-chips', '手機顯示牌型與勝率') + BOTS,
        stage="""  <div id="pk-stage" class="pk-stage">
    <div class="dice-top">
      <div id="pk-hand" class="clock">第 1 手</div>
      <div id="pk-blinds" class="rule-tag"></div>
    </div>
    <div class="pk-table">
      <div class="pk-felt">
        <div id="pk-board" class="pk-board"></div>
        <div id="pk-pot" class="pk-pot"></div>
        <div id="pk-msg" class="pk-msg"></div>
      </div>
      <div id="pk-seats" class="pk-seats"></div>
    </div>
    <button id="pk-side-btn" class="btn small pk-side-btn" type="button">牌型表</button>
    <div id="pk-side" class="pk-side hidden"></div>
  </div>
""",
        extra="""<div id="pk-guide" class="pk-guide hidden">
  <div class="pk-guide-box">
    <div class="panel-title blue"><span>德州撲克怎麼玩</span></div>
    <button id="pk-guide-close" class="icon-btn pk-guide-close" type="button" title="關閉">✕</button>
    <div id="pk-guide-body" class="pk-guide-body"></div>
  </div>
</div>
""",
    ),
    dict(
        file='raft.html', title='激流泛舟', cls='host raft', flag='flag raft', start='出發！', script='raft-host.js',
        settings='      <canvas id="raft-thumb" class="lobby-thumb"></canvas>\n'
        + setting('難度（水流速度）', 'level-chips', '難度') + '      <div id="track-info" class="track-info"></div>\n' + BOTS,
        stage="""  <canvas id="game"></canvas>
  <div class="hud-clock"><div id="hud-timer" class="clock">0 m</div></div>
  <div class="raft-prog">
    <div class="rp-track"><i id="rp-fill"></i><span class="rp-start">START</span><span class="rp-flag"></span><div id="rp-faces" class="rp-faces"></div></div>
    <div id="rp-speed" class="rp-speed"></div>
  </div>
  <div id="hud-standings" class="hud-rank brawl-rank"></div>
""",
    ),
    dict(
        file='blackjack.html', title='21 點', cls='host poker blackjack', flag='flag bj', start='發牌！', script='blackjack-host.js',
        settings='      <div id="track-info" class="track-info"></div>\n      <button id="guide-btn" class="btn blue guide-btn" type="button">📖 21 點怎麼玩</button>\n'
        + setting('局數', 'round-chips', '打幾局') + setting('思考時間', 'turn-chips', '每次思考時間') + BOTS,
        stage="""  <div id="bj-stage" class="pk-stage bj-stage">
    <div class="dice-top">
      <div id="bj-round" class="clock">第 1 局</div>
      <div id="bj-phase" class="rule-tag"></div>
      <div id="bj-timer" class="rule-tag bj-timer"></div>
    </div>
    <div class="pk-table bj-table">
      <div class="pk-felt bj-felt">
        <div class="bj-dealer">
          <div class="bj-dealer-tag"><i class="bj-hat"></i>莊家</div>
          <div id="bj-dcards" class="bj-dcards"></div>
          <div id="bj-dtotal" class="bs-total"></div>
        </div>
        <div class="bj-arc">BLACKJACK 賠 3 比 2・莊家 17 點以上停牌</div>
        <div id="bj-msg" class="pk-msg"></div>
        <div class="bj-shoe"></div>
      </div>
      <div id="bj-seats" class="pk-seats bj-seats"></div>
    </div>
    <button id="bj-help-btn" class="btn small pk-side-btn" type="button">玩法說明</button>
  </div>
""",
        extra="""<div id="pk-guide" class="pk-guide hidden">
  <div class="pk-guide-box">
    <div class="panel-title blue"><span>21 點怎麼玩</span></div>
    <button id="pk-guide-close" class="icon-btn pk-guide-close" type="button" title="關閉">✕</button>
    <div id="pk-guide-body" class="pk-guide-body"></div>
  </div>
</div>
""",
    ),
]

for g in GAMES:
    html = f"""<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#1b1a1f">
<title>{g['title']} · 主機</title>
<link rel="preload" href="fonts/bangers.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="css/style.css">
<script type="module" src="js/backdrop.js"></script>
</head>
<body class="{g['cls']}">
<!-- 這個檔案由 tools/make-hosts.py 產生 -->

<section id="h-boot" class="screen center">
  <div class="logo"><i class="{g['flag']}"></i><span>{g['title']}</span></div>
  <div class="spinner"></div>
  <p id="h-boot-msg" class="hint">建立房間中…</p>
  <button id="h-retry" class="btn primary hidden" onclick="location.reload()">重新整理</button>
</section>

<section id="h-lobby" class="screen hidden">
  <header class="topbar">
    <div class="logo"><i class="{g['flag']}"></i><span>{g['title']}</span></div>
    <div class="top-actions">
      <a class="icon-btn" href="index.html" title="換遊戲">🏠</a>
      <button id="mute-btn" class="icon-btn" title="音效">🔊</button>
      <button id="fs-btn" class="icon-btn" title="全螢幕">⛶</button>
    </div>
  </header>
  <div class="lobby">
    <div class="panel join-panel">
      <div class="panel-title orange"><span>掃描加入</span></div>
      <div class="qr-wrap"><canvas id="qr"></canvas></div>
      <div class="room-code-label">房間代碼</div>
      <div id="room-code" class="room-code">----</div>
      <p class="join-hint">用手機相機掃 QR code<br>或開啟 <b id="join-url-short"></b> 輸入代碼</p>
      <p id="local-warn" class="warn hidden"></p>
    </div>

    <div class="panel slots-panel">
      <div class="panel-title pink"><span>等候室 <b id="p-count">0/8</b></span></div>
      <div class="slots-head"><span id="slots-sum" class="slots-sum"></span></div>
      <div id="player-list" class="slots"></div>
    </div>

    <div class="panel track-panel">
      <div class="panel-title green"><span>遊戲設定</span></div>
{g['settings']}    </div>

    <div class="start-panel">
      <button id="start-btn" class="btn go mega" disabled>{g['start']}</button>
      <p id="start-hint" class="hint"></p>
    </div>
  </div>
</section>

<section id="h-race" class="screen hidden">
{g['stage']}{HUD_COMMON}{RESULTS}</section>

{g.get('extra', '')}<div id="net-status" class="net-status hidden"></div>

<script src="vendor/peerjs.min.js"></script>
<script src="vendor/qrcode.js"></script>
<script type="module" src="js/{g['script']}"></script>
</body>
</html>
"""
    open(g['file'], 'w', encoding='utf-8').write(html)
    print('wrote', g['file'])
