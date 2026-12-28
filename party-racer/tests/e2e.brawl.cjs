// 彩彈大亂鬥瀏覽器端對端測試：主機＋兩支手機，走完 角色設定→選武器→比賽（雙搖桿）→結果→回等候室。
// 用 ?net=local，不需要網路。需要 Playwright：node tests/e2e.brawl.cjs
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

// 按開始：第一次會先演開場漫畫（在等候室上面），點一下跳過才開賽
async function pressStart(host) {
  await host.click('#start-btn');
  if (await host.$('.office-intro:not(.out)')) await host.click('.office-intro');
}

const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' };

function serve() {
  const server = http.createServer((req, res) => {
    const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': (TYPES[path.extname(p)] || 'application/octet-stream') + '; charset=utf-8' });
    fs.createReadStream(p).pipe(res);
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r(server)));
}

function check(cond, msg) {
  if (!cond) throw new Error('檢查失敗：' + msg);
  console.log('✓ ' + msg);
}

(async () => {
  const server = await serve();
  const BASE = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch();
  const errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const watch = (p, tag) => p.on('pageerror', (e) => errors.push(`${tag}: ${e.message}`));

    const home = await ctx.newPage();
    watch(home, 'home');
    await home.goto(BASE + 'index.html?net=local');
    await home.click('.game-card[data-game="brawl"] .host-btn');
    await home.waitForURL(/brawl\.html\?net=local$/);
    check(true, '首頁選「彩彈大亂鬥」會開射擊遊戲的主機畫面');
    const host = home;
    await host.waitForSelector('#h-lobby:not(.hidden)');
    const url = await host.getAttribute('#qr', 'data-url');

    const phones = [];
    for (const [name, chara, weapon, color] of [['小櫻', 'rabbit', 'shotgun', '#ff70a6'], ['阿翔', 'raccoon', 'sniper', '#3a86ff']]) {
      const p = await ctx.newPage();
      watch(p, name);
      await p.setViewportSize({ width: 844, height: 390 });   // 手機一律橫拿；直拿的情況下面另外測
      await p.goto(url);
      await p.waitForSelector('#c-setup:not(.hidden)', { timeout: 5000 });
      await p.fill('#name-input', name);
      await p.click(`.color-dot[data-hex="${color}"]`);
      await p.click(`.chara-card[data-id="${chara}"]`);
      await p.click('.tab[data-tab="gear"]');
      await p.click(`#wpn-list .car-card[data-id="${weapon}"]`);
      phones.push(p);
    }
    const [a, b] = phones;
    check((await a.textContent('#tab-gear')) === '武器庫', '手機知道是射擊遊戲，顯示「武器庫」');
    check(await a.$eval('#chara-art img', (el) => el.complete && el.naturalWidth > 0), '角色設定畫面有立繪');
    check(await a.waitForFunction(() => { const im = document.querySelector('#chara-art .chara-hold img'); return im && im.complete && im.naturalWidth > 0 && /-hold\.webp/.test(im.src); }).then(() => true), '角色設定畫面也有拿東西時的樣子');
    check((await a.$$('.chara-card')).length === 6, '六位角色可以選');
    check((await a.textContent('#chara-name')) === '躺平兔', '選了兔子，大卡片顯示「躺平兔」');
    check((await a.textContent('#wpn-sp')).includes('全壘打'), '武器庫寫出兔子的必殺技「全壘打」');
    await a.click('#ready-btn');
    await b.click('#ready-btn');
    await host.waitForTimeout(300);
    const ps = await host.evaluate(() => [...window.__host.players.values()].map((p) => ({ n: p.name, w: p.weapon, ch: p.chara, c: p.color, r: p.ready })));
    check(ps.some((p) => p.n === '小櫻' && p.w === 'shotgun' && p.ch === 'rabbit' && p.c === '#ff70a6' && p.r), '主機收到小櫻的角色（躺平兔）、武器、顏色');
    check(ps.some((p) => p.n === '阿翔' && p.w === 'sniper' && p.ch === 'raccoon' && p.r), '主機收到阿翔的角色（想睡浣熊）、武器');
    check((await host.$$('.slot.player-card .slot-art img')).length === 2, '等候室顯示兩位玩家的 Q 版角色');

    await host.click('#bot-chips .chip[data-bots="1"]');
    await host.click('#time-chips .chip[data-min="1"]');
    await pressStart(host);
    for (const p of phones) await p.waitForSelector('#c-brawl:not(.hidden)', { timeout: 4000 });
    check(true, '開打後手機切換成雙搖桿');
    await host.waitForFunction(() => window.__host.match && window.__host.match.state === 'running', null, { timeout: 6000 });

    // 用觸控同時推左右搖桿
    const mz = await (await a.$('#stick-move')).boundingBox();
    const az = await (await a.$('#stick-aim')).boundingBox();
    const cdp = await a.context().newCDPSession(a);
    const before = await host.evaluate(() => { const p = window.__host.match.players.find((x) => x.name === '小櫻'); return [p.x, p.y]; });
    const mx = mz.x + mz.width / 2, my = mz.y + mz.height / 2, ax = az.x + az.width / 2, ay = az.y + az.height / 2;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: mx, y: my, id: 1 }, { x: ax, y: ay, id: 2 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: mx + 60, y: my, id: 1 }, { x: ax + 50, y: ay - 50, id: 2 }] });
    await host.waitForTimeout(1000);
    const st = await host.evaluate(() => { const p = window.__host.match.players.find((x) => x.name === '小櫻'); return { x: p.x, y: p.y, firing: p.firing }; });
    check(st.x - before[0] > 60, `左搖桿往右推，角色往右走（${Math.round(st.x - before[0])}）`);
    check(st.firing, '右搖桿推出去就會射擊');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await host.waitForTimeout(300);
    const after = await host.evaluate(() => window.__host.match.players.find((x) => x.name === '小櫻').input);
    check(after.mx === 0 && after.ax === 0, '放開搖桿就停下、停火');

    // 直拿：畫面轉 90°，往螢幕下方推＝橫向畫面的往右推
    await a.evaluate(() => (document.fullscreenElement ? document.exitFullscreen() : null));
    await a.setViewportSize({ width: 390, height: 844 });
    await a.waitForFunction(() => document.body.classList.contains('rot'));
    const rz = await (await a.$('#stick-move')).boundingBox();
    const rx = rz.x + rz.width / 2, ry = rz.y + rz.height / 2;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: rx, y: ry, id: 3 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: rx, y: ry + 60, id: 3 }] });
    await host.waitForTimeout(250);
    const rin = await host.evaluate(() => window.__host.match.players.find((x) => x.name === '小櫻').input);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    check(rin.mx > 0.9 && Math.abs(rin.my) < 0.1, `直拿轉成橫向後，搖桿的方向照橫拿算（mx ${rin.mx.toFixed(2)}, my ${rin.my.toFixed(2)}）`);
    await a.setViewportSize({ width: 844, height: 390 });
    await host.waitForTimeout(200);
    await a.waitForFunction(() => document.getElementById('b-hp-num').textContent !== '');
    check(true, '手機顯示血量與分數');

    // 必殺技：手機按鈕顯示招式名、集滿會亮、按下去主機放出必殺
    check((await a.textContent('#sp-label')) === '全壘打', '手機的必殺技按鈕寫著「全壘打」');
    await host.evaluate(() => { window.__host.match.players.find((x) => x.name === '小櫻').sp = 100; });
    await a.waitForSelector('#btn-sp.full', { timeout: 3000 });
    check(true, '必殺氣集滿，手機按鈕會亮');
    const spBox = await (await a.$('#btn-sp')).boundingBox();
    await a.mouse.move(spBox.x + spBox.width / 2, spBox.y + spBox.height / 2);
    await a.mouse.down();
    await host.waitForFunction(() => window.__host.match.players.find((x) => x.name === '小櫻').specials >= 1, null, { timeout: 3000 });
    await a.mouse.up();
    check(true, '按手機的必殺技按鈕，主機放出必殺');
    await host.waitForSelector('.sp-cut', { timeout: 2000 });
    check(true, '主機畫面跳出必殺技登場條');
    await a.waitForFunction(() => !document.getElementById('btn-sp').classList.contains('full'), null, { timeout: 3000 });
    check(true, '放完必殺，手機按鈕的氣歸零');

    // 安排一次擊倒：讓阿翔站在小櫻正前方，小櫻開火
    await host.evaluate(() => {
      const m = window.__host.match;
      const s = m.players.find((x) => x.name === '小櫻'), t = m.players.find((x) => x.name === '阿翔');
      // 開放辦公區（預設場地）這一排沒有隔間桌擋著
      s.x = 660; s.y = 600; t.x = 780; t.y = 600; t.hp = 10; t.protectUntil = 0; s.protectUntil = 0;
    });
    // 被打的方向：阿翔被左邊的小櫻打到，阿翔手機的左邊閃紅光
    const hitSeen = b.waitForFunction(() => [...document.querySelectorAll('.hitdir')].some((el) => el.style.getPropertyValue('--hx') === '0%'), null, { timeout: 4000, polling: 'raf' });
    await a.keyboard.down('ArrowRight');
    await host.waitForFunction(() => window.__host.match.players.find((x) => x.name === '小櫻').ko >= 1, null, { timeout: 4000 });
    await a.keyboard.up('ArrowRight');
    check(true, '打倒對手會加分');
    await hitSeen;
    check(true, '被打的手機在子彈飛來的那一邊（左邊）閃紅光');
    await b.waitForSelector('#b-dead:not(.hidden)', { timeout: 3000 });
    check(true, '被擊倒的手機顯示復活倒數');
    await b.waitForSelector('#b-dead.hidden', { state: 'attached', timeout: 6000 });

    // 懸賞：小櫻領先 5 分 → 頭上掛懸賞，兩支手機都看得到
    // （先讓小櫻暫時無敵：被電腦打倒的話懸賞會先撤掉）
    await host.evaluate(() => { const m = window.__host.match; const s = m.players.find((x) => x.name === '小櫻'); s.protectUntil = m.time + 30; s.pts = 5; m.updateBounty(); });
    await a.waitForSelector('#b-buffs .bounty-chip.me', { timeout: 4000 });
    check(true, '被懸賞的人手機上寫「你被懸賞了」');
    await b.waitForFunction(() => /打倒 小櫻/.test(document.getElementById('b-buffs').textContent), null, { timeout: 3000 });
    check(true, '其他人手機上寫「打倒 小櫻 多拿分」');
    // 最後一擊：剩不到 3 秒時阿翔打倒懸賞的小櫻 → 慢動作特寫、FINAL K.O.、擊倒訊息有懸賞標籤
    await host.evaluate(() => {
      const m = window.__host.match;
      const s = m.players.find((x) => x.name === '小櫻'), t = m.players.find((x) => x.name === '阿翔');
      m.duration = m.time + 2.5;
      s.protectUntil = 0; s.hp = 5;
      m.damage(s, 30, t.id);
    });
    await host.waitForFunction(() => document.getElementById('hud-count').textContent === 'FINAL K.O.!', null, { timeout: 2000 });
    check(true, '最後 3 秒的擊倒跳出 FINAL K.O.!');
    check(await host.$('#hud-feed .feed-tag') !== null, '擊倒訊息標出「懸賞」');
    check((await host.evaluate(() => window.__host.match.players.find((x) => x.name === '阿翔').pts)) >= 3, '打倒懸賞目標多拿分');

    await host.waitForSelector('#results:not(.hidden)', { timeout: 8000 });
    for (const p of phones) await p.waitForSelector('#c-result:not(.hidden)', { timeout: 6000 });
    check((await host.$$('.pod .pod-art .ccard img')).length >= 2, '結果頒獎台顯示角色卡');
    check((await a.textContent('#r-sub')).includes('擊倒'), '手機結果顯示擊倒數');

    await host.click('#lobby-btn');
    for (const p of phones) await p.waitForSelector('#c-setup:not(.hidden)', { timeout: 4000 });
    check(true, '回等候室後手機回到設定畫面');

    // ── 塗地模式：紅藍兩隊比塗地 ──
    await host.click('#mode-chips .chip[data-mode="turf"]');
    check(await host.$eval('#team-preview', (el) => !el.classList.contains('hidden') && /紅隊/.test(el.textContent) && /藍隊/.test(el.textContent)), '選「塗地」等候室出現兩隊預覽');
    for (const p of phones) await p.click('#ready-btn');
    await a.waitForSelector('#wait-car-name .team-swap', { timeout: 3000 });
    check(true, '塗地：手機等待畫面顯示自己在哪一隊、可以換隊');
    const tA = await a.$eval('#wait-car-name .team-tag', (el) => (el.classList.contains('red') ? 'red' : 'blue'));
    await a.click('#wait-car-name .team-swap');
    await a.waitForFunction((t) => !document.querySelector(`#wait-car-name .team-tag.${t}`), tA, { timeout: 3000 });
    check(true, '塗地：手機按「換隊」換到另一隊');
    await pressStart(host);
    for (const p of phones) await p.waitForSelector('#c-brawl:not(.hidden)', { timeout: 4000 });
    await host.waitForFunction(() => window.__host.match && window.__host.match.state === 'running', null, { timeout: 6000 });
    const teamsOk = await host.evaluate((t) => { const m = window.__host.match; const s = m.players.find((x) => x.name === '小櫻'); return m.mode === 'turf' && s.team !== t; }, tA);
    check(teamsOk, '塗地：比賽照手機選的隊');
    check(await host.$eval('#hud-turf', (el) => !el.classList.contains('hidden')), '塗地：主畫面顯示兩隊塗了幾 %');
    await a.keyboard.down('ArrowRight');
    await host.waitForFunction(() => { const c = window.__host.match.coverage(); return c.red + c.blue > 0.01; }, null, { timeout: 5000 });
    await a.keyboard.up('ArrowRight');
    check(true, '塗地：開槍會把地板塗上隊伍顏色');
    await a.waitForSelector('#b-buffs .turf-chip', { timeout: 3000 });
    check(true, '塗地：手機顯示自己的隊和兩隊的 %');
    await host.click('#end-btn');
    await host.waitForSelector('#results:not(.hidden) .teams-result', { timeout: 6000 });
    check(/獲勝|平手/.test(await host.textContent('#results-title')), '塗地：結果顯示哪一隊贏');
    await a.waitForSelector('#c-result:not(.hidden)', { timeout: 6000 });
    check(/WIN!|LOSE|DRAW/.test(await a.textContent('#r-place')), '塗地：手機結果顯示輸贏');
    await host.click('#lobby-btn');
    await host.click('#mode-chips .chip[data-mode="ffa"]');
    check(errors.length === 0, '沒有 JavaScript 錯誤' + (errors.length ? '：\n' + errors.join('\n') : ''));
    console.log('\n全部通過');
  } finally {
    await browser.close();
    server.close();
  }
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
