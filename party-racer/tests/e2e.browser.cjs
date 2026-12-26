// 瀏覽器端對端測試：開一個主機分頁＋兩支「手機」分頁，走完 加入→設定→比賽→結果→回大廳。
// 用 ?net=local（BroadcastChannel），不需要網路。需要 Playwright：
//   node tests/e2e.browser.cjs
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
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };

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

    const host = await ctx.newPage();
    watch(host, 'host');
    await host.goto(BASE + 'host.html?net=local');
    await host.waitForSelector('#h-lobby:not(.hidden)');
    const url = await host.getAttribute('#qr', 'data-url');
    check(/play\.html\?room=[A-Z0-9]{4}&net=local$/.test(url), 'QR code 指向加入網址 ' + url);

    const phones = [];
    for (let i = 0; i < 2; i++) {
      const p = await ctx.newPage();
      watch(p, 'phone' + i);
      await p.setViewportSize({ width: 844, height: 390 });   // 手機一律橫拿；直拿的情況下面另外測
      await p.goto(url);
      await p.waitForSelector('#c-setup:not(.hidden)', { timeout: 5000 });
      phones.push(p);
    }
    check(true, '兩支手機都進入設定畫面');

    const [a, b] = phones;
    await a.fill('#name-input', '阿明');
    await a.click('.color-dot[data-hex="#3a86ff"]');
    await a.click('.tab[data-tab="gear"]');
    await a.click('.car-card[data-id="bolt"]');
    await b.waitForTimeout(500);
    check(await b.$eval('.color-dot[data-hex="#3a86ff"]', (el) => el.disabled), '別人選走的顏色不能再選');
    await b.click('.color-dot[data-hex="#ff70a6"]');
    await b.click('.tab[data-tab="gear"]');
    await b.click('.car-card[data-id="pixie"]');
    await a.click('#ready-btn');
    await b.click('#ready-btn');
    await host.waitForTimeout(300);

    const players = await host.evaluate(() => [...window.__host.players.values()].map((p) => [p.name, p.color, p.car, p.ready]));
    check(players.some(([n, c, car, r]) => n === '阿明' && c === '#3a86ff' && car === 'bolt' && r), '主機收到阿明的名稱、顏色、車款');
    check(players.some(([, c, car, r]) => c === '#ff70a6' && car === 'pixie' && r), '主機收到第二位玩家的設定');

    // 電腦玩家數量設定
    const cards = () => host.$$eval('.slot.player-card', (els) => els.length);
    const botsShown = () => host.$$eval('.slot-badge.bot', (els) => els.length);
    await host.click('#bot-chips .chip[data-bots="3"]');
    check((await botsShown()) === 3 && (await cards()) === 5, '選「3」＝等候室出現 3 台電腦');
    check(await host.$eval('#bot-chips .chip[data-bots="7"]', (el) => el.disabled), '已有 2 位真人時，最多只能選 6 台電腦');
    await host.click('.slot.empty');
    check((await botsShown()) === 4, '點空位會加入一台電腦');
    await host.click('.slot-badge.bot');
    check((await botsShown()) === 3, '點電腦的 ✕ 會移除一台');
    await host.click('#bot-chips .chip[data-bots="6"]');
    check((await cards()) === 8, '選「6」＝8 個位置全滿');
    const extra = await ctx.newPage();
    watch(extra, 'phone-extra');
    await extra.goto(url);
    await extra.waitForSelector('#c-setup:not(.hidden)', { timeout: 5000 });
    await host.waitForTimeout(300);
    check((await botsShown()) === 5 && (await cards()) === 8, '滿員時有人加入，電腦自動讓出一個位置');
    const extraId = await extra.evaluate(() => window.__pad.state.cid);
    await extra.close();
    // 主機要等心跳逾時才會把關掉的手機移出等候室，測試裡直接移除
    await host.evaluate((id) => { window.__host.players.delete(id); }, extraId);
    await host.click('#bot-chips .chip[data-bots="1"]');
    check((await botsShown()) === 1 && (await cards()) === 3, '改回「1」＝2 位玩家＋1 台電腦');
    check(await host.evaluate(() => JSON.parse(localStorage.getItem('pr-host')).bots === 1), '主機會記住電腦玩家數量');

    await host.click('#start-btn');
    check(await host.evaluate(() => !!document.querySelector('.office-intro') && !window.__host.race), '按開始先演開場漫畫（B1 停車場），比賽還沒開始、不會蓋住賽道');
    await host.click('.office-intro');
    for (const p of phones) await p.waitForSelector('#c-pad:not(.hidden)', { timeout: 3000 });
    check(await host.evaluate(() => !!window.__host.race), '點一下跳過開場漫畫才開賽');
    check(true, '開始比賽後手機切換成搖桿');

    await host.waitForFunction(() => window.__host.race && window.__host.race.state === 'running', null, { timeout: 6000 });
    const progOf = () => host.evaluate(() => window.__host.race.cars.find((x) => x.name === '阿明').prog);
    const p0 = await progOf();
    // 阿明用觸控按住油門；另一位用鍵盤也一起開，免得停著的車擋在前面
    const gas = await (await a.$('#btn-gas')).boundingBox();
    await a.mouse.move(gas.x + gas.width / 2, gas.y + gas.height / 2);
    await a.mouse.down();
    await b.keyboard.down('ArrowUp');
    await host.waitForTimeout(1500);
    const car = await host.evaluate(() => {
      const c = window.__host.race.cars.find((x) => x.name === '阿明');
      return { g: c.input.g, sp: Math.round(Math.hypot(c.vx, c.vy)), prog: c.prog };
    });
    check(car.g === 1 && car.prog - p0 > 60, `按住油門車子會往前跑（前進 ${(car.prog - p0).toFixed(0)}，速度 ${car.sp}）`);
    await b.keyboard.up('ArrowUp');
    await a.mouse.up();
    // 氮氣：只按氮氣（右手不用同時按油門）就會噴
    const nb = await (await a.$('#btn-nitro')).boundingBox();
    await a.mouse.move(nb.x + nb.width / 2, nb.y + nb.height / 2);
    await a.mouse.down();
    await host.waitForTimeout(500);
    const boost = await host.evaluate(() => { const c = window.__host.race.cars.find((x) => x.name === '阿明'); return { bo: c.boosting, ni: c.nitro, g: c.input.g }; });
    await a.mouse.up();
    check(boost.bo && boost.g === 0 && boost.ni < 0.95, `只按手機上的氮氣就會噴射加速（不用同時按油門，氮氣剩 ${boost.ni.toFixed(2)}）`);
    await a.waitForFunction(() => /\d/.test(document.getElementById('pad-pos').textContent));
    check(true, '手機上顯示名次');
    // 儀表板：時間在跑、轉速表指針有轉、小地圖畫出賽道和車
    await a.waitForFunction(() => document.getElementById('pad-time').textContent !== '0:00.0', null, { timeout: 3000 });
    check(true, '手機儀表板的比賽時間在跑');
    const needle = await a.evaluate(() => document.getElementById('needle').style.transform);
    check(/rotate\(-?\d/.test(needle), `轉速表有指針（${needle}）`);
    await a.waitForFunction(() => {
      const cv = document.getElementById('pad-map');
      if (!cv.width) return false;
      const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
      let n = 0;
      for (let i = 3; i < d.length; i += 16) if (d[i] > 0) n++;
      return n > 200;
    }, null, { timeout: 4000 });
    check(true, '手機小地圖畫出賽道（向主機要了賽道形狀）');
    // 搖桿（預設）：推到左邊打滿、靠中間轉一點、放開回正
    const st = await (await a.$('#steer')).boundingBox();
    await a.mouse.move(st.x + st.width * 0.08, st.y + st.height / 2);
    await a.mouse.down();
    await host.waitForTimeout(250);
    const sFull = await host.evaluate(() => window.__host.race.cars.find((x) => x.name === '阿明').input.s);
    await a.mouse.move(st.x + st.width * 0.38, st.y + st.height / 2);
    await host.waitForTimeout(250);
    const sPart = await host.evaluate(() => window.__host.race.cars.find((x) => x.name === '阿明').input.s);
    await a.mouse.up();
    await host.waitForTimeout(250);
    const sZero = await host.evaluate(() => window.__host.race.cars.find((x) => x.name === '阿明').input.s);
    check(sFull === -1 && sPart < 0 && sPart > -1 && sZero === 0, `搖桿：最左打滿、靠中間轉一點、放開回正（${sFull}, ${sPart}, ${sZero}）`);
    check(await a.evaluate(() => /倒車/.test(document.getElementById('btn-brake').textContent)), '煞車鍵改成「倒車」');
    // 方向盤模式：按右上角切換，抓著方向盤繞圈轉（順時針＝右轉），放開自己回正
    await a.click('#steer-btn');
    check(await a.evaluate(() => document.getElementById('steer').classList.contains('mode-wheel') && /方向盤/.test(document.getElementById('steer-btn').textContent)), '按右上角切換成方向盤模式');
    const sOf = () => host.evaluate(() => window.__host.race.cars.find((x) => x.name === '阿明').input.s);
    const wcx = st.x + st.width / 2, wcy = st.y + st.height / 2, wr = Math.min(st.width, st.height) * 0.32;
    const turnTo = async (from, to) => { for (let k = 1; k <= 8; k++) { const t = from + (to - from) * k / 8; await a.mouse.move(wcx + wr * Math.cos(t), wcy + wr * Math.sin(t)); } };
    await a.mouse.move(wcx, wcy - wr);
    await a.mouse.down();
    await turnTo(-Math.PI / 2, 0);              // 12 點 → 3 點：順時針 90°
    await host.waitForTimeout(250);
    const wRight = await sOf();
    await turnTo(0, -Math.PI);                  // 3 點 → 經過 12 點 → 9 點：逆時針 180°
    await host.waitForTimeout(250);
    const wLeft = await sOf();
    await a.mouse.up();
    await host.waitForTimeout(250);
    const wZero = await sOf();
    check(wRight > 0.6 && wRight < 0.9 && wLeft < -0.6 && wLeft > -0.9 && wZero === 0, `方向盤：順時針轉 90° 右轉、再逆時針轉到左邊左轉、放開回正（${wRight}, ${wLeft}, ${wZero}）`);
    for (let k = 0; k < 3 && !(await a.evaluate(() => document.getElementById('steer').classList.contains('mode-stick'))); k++) { await a.click('#steer-btn'); await a.waitForTimeout(300); }
    check(await a.evaluate(() => document.getElementById('steer').classList.contains('mode-stick')), '再按幾下切回搖桿');
    check(await a.evaluate(() => document.body.classList.contains('land') && !document.body.classList.contains('rot')), '橫拿：搖桿畫面直接是橫向，不用轉');

    // 直拿（或手機鎖定直向）：整個搖桿畫面轉 90°，轉過來橫著拿剛好是正的；手指座標要換算回來
    await a.evaluate(() => (document.fullscreenElement ? document.exitFullscreen() : null));
    await a.setViewportSize({ width: 390, height: 844 });
    await a.waitForFunction(() => document.body.classList.contains('rot'));
    const turned = await a.evaluate(() => {
      const st = document.getElementById('stage'), r = st.getBoundingClientRect();
      return { w: st.clientWidth, h: st.clientHeight, fits: r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 };
    });
    check(turned.w === 844 && turned.h === 390 && turned.fits, `直拿：搖桿畫面轉成橫向（${turned.w}×${turned.h}）而且完整在螢幕裡`);
    const rs = await (await a.$('#steer')).boundingBox();
    const steerAt = async (fx, fy) => {
      await a.mouse.move(rs.x + rs.width * fx, rs.y + rs.height * fy);
      await a.mouse.down();
      await host.waitForTimeout(250);
      const v = await host.evaluate(() => window.__host.race.cars.find((x) => x.name === '阿明').input.s);
      await a.mouse.up();
      await host.waitForTimeout(150);
      return v;
    };
    // 轉 90° 後，方向盤的「左邊」在螢幕上方、「右邊」在螢幕下方
    const sTop = await steerAt(0.5, 0.06), sBottom = await steerAt(0.5, 0.94);
    check(sTop === -1 && sBottom === 1, `直拿轉成橫向後，按方向盤的左邊轉左、右邊轉右（${sTop}, ${sBottom}）`);
    // 手機往右轉（頂端在右、左側邊朝上）：感測器偵測到就把畫面反過來轉，左右也跟著反過來
    for (let i = 0; i < 8; i++) {
      await a.evaluate(() => window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: 5, gamma: 80 })));
      await a.waitForTimeout(80);
    }
    const fl = await a.evaluate(() => {
      const r = document.getElementById('stage').getBoundingClientRect();
      return { flip: document.body.classList.contains('flip'), fits: r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 };
    });
    check(fl.flip && fl.fits, '手機往另一邊轉時，感測器偵測到會把畫面反過來轉，而且完整在螢幕裡');
    const rs2 = await (await a.$('#steer')).boundingBox();
    Object.assign(rs, rs2);
    const fTop = await steerAt(0.5, 0.06), fBottom = await steerAt(0.5, 0.94);
    check(fTop === 1 && fBottom === -1, `反過來轉之後，方向盤的左邊在螢幕下方、右邊在上方（${fTop}, ${fBottom}）`);
    await a.setViewportSize({ width: 844, height: 390 });

    await host.click('#end-btn');
    await host.waitForSelector('#results:not(.hidden)', { timeout: 4000 });
    for (const p of phones) await p.waitForSelector('#c-result:not(.hidden)', { timeout: 4000 });
    check(true, '比賽結束，主機與手機都顯示結果');

    await host.click('#lobby-btn');
    for (const p of phones) await p.waitForSelector('#c-setup:not(.hidden)', { timeout: 3000 });
    check(true, '回大廳後手機回到設定畫面');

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
