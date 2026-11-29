// 相撲擂台、三對三足球、吹牛骰、找臥底的瀏覽器端對端測試：
// 每個遊戲都是 首頁選遊戲 → 主機開房 → 手機加入選角色 → 加電腦 → 開始 → 手機操作 → 結果 → 回等候室。
// 用 ?net=local，不需要網路。需要 Playwright：node tests/e2e.party.cjs
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };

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

    async function open(game, bots) {
      const host = await ctx.newPage();
      watch(host, game + ' 主機');
      await host.goto(BASE + 'index.html?net=local');
      await host.click(`.game-card[data-game="${game}"] .host-btn`);
      await host.waitForURL(new RegExp(`${game}\\.html\\?net=local$`));
      await host.waitForSelector('#h-lobby:not(.hidden)');
      const url = await host.getAttribute('#qr', 'data-url');
      const phone = await ctx.newPage();
      watch(phone, game + ' 手機');
      await phone.setViewportSize({ width: 390, height: 844 });
      await phone.goto(url);
      await phone.waitForSelector('#c-setup:not(.hidden)', { timeout: 5000 });
      await phone.fill('#name-input', '阿明');
      await phone.click('.chara-card[data-id="capybara"]');
      check(await phone.$eval('.tabs', (el) => el.classList.contains('hidden')), `${game}：手機只有選角色，沒有車庫／武器庫分頁`);
      await phone.click('#ready-btn');
      await phone.waitForSelector('#c-wait:not(.hidden)');
      await host.click(`#bot-chips .chip[data-bots="${bots}"]`);
      await host.waitForFunction((n) => window.__host.bots.length === n, bots);
      check(true, `${game}：首頁開房、手機加入、加了 ${bots} 台電腦`);
      return { host, phone };
    }

    async function finish(game, host, phone, phoneCheck) {
      await host.click('#end-btn');
      await host.waitForSelector('#results:not(.hidden)', { timeout: 10000 });
      await phone.waitForSelector('#c-result:not(.hidden)', { timeout: 8000 });
      check(true, `${game}：結束後主機顯示結果、手機顯示自己的名次`);
      if (phoneCheck) await phoneCheck();
      await host.click('#lobby-btn');
      await phone.waitForSelector('#c-setup:not(.hidden)', { timeout: 5000 });
      check(true, `${game}：回等候室後手機回到設定畫面`);
      await host.close();
      await phone.close();
    }

    // ── 相撲擂台 ──
    {
      const { host, phone } = await open('sumo', 3);
      await host.click('#track-list .track-card[data-id="ice"]');
      check(await phone.waitForFunction(() => /冰上擂台/.test(document.getElementById('wait-track').textContent)).then(() => true), '相撲：手機等待畫面顯示下一場是冰上擂台');
      await host.click('#start-btn');
      await phone.waitForSelector('#c-stick:not(.hidden)', { timeout: 8000 });
      check(await phone.$eval('#btn-kick', (el) => el.classList.contains('hidden')), '相撲：手機是單搖桿＋衝撞（沒有射門鍵）');
      check((await phone.textContent('#btn-push')).includes('衝撞'), '相撲：按鈕寫「衝撞」');
      await host.waitForFunction(() => window.__host.match && window.__host.match.state === 'fight', null, { timeout: 8000 });
      await phone.keyboard.down('Space');
      await host.waitForFunction(() => window.__host.match.players.find((p) => !p.bot).input.d === 1, null, { timeout: 3000 });
      await phone.keyboard.up('Space');
      check(true, '相撲：手機按衝撞，主機收到');
      await phone.waitForFunction(() => /ROUND/.test(document.getElementById('k-stat').textContent));
      check(true, '相撲：手機顯示回合數');
      await finish('相撲', host, phone, async () => {
        check(/回合/.test(await phone.textContent('#r-sub')), '相撲：手機結果顯示拿下幾回合');
      });
    }

    // ── 三對三足球 ──
    {
      const { host, phone } = await open('soccer', 5);
      const preview = await host.textContent('#team-preview');
      check(/紅隊 3/.test(preview) && /藍隊 3/.test(preview), '足球：等候室顯示 3 對 3 分隊');
      await phone.waitForFunction(() => /隊/.test(document.getElementById('wait-car-name').textContent));
      check(true, '足球：手機等待畫面顯示自己在哪一隊');
      await host.click('#start-btn');
      await phone.waitForSelector('#c-stick:not(.hidden)', { timeout: 8000 });
      check(!(await phone.$eval('#btn-kick', (el) => el.classList.contains('hidden'))), '足球：手機有射門鍵');
      check((await phone.textContent('#btn-push')).includes('衝刺'), '足球：第二個鍵是衝刺');
      await host.waitForFunction(() => window.__host.match && window.__host.match.state === 'play', null, { timeout: 8000 });
      await phone.keyboard.down('KeyK');
      await host.waitForFunction(() => window.__host.match.players.find((p) => !p.bot).input.k === 1, null, { timeout: 3000 });
      await phone.keyboard.up('KeyK');
      check(true, '足球：手機按射門，主機收到');
      check(/紅|藍/.test(await phone.textContent('#k-score')), '足球：手機顯示比分');
      // 讓紅隊進一球
      await host.evaluate(() => { const m = window.__host.match; Object.assign(m.ball, { x: 1500, y: 450, vx: 900, vy: 0 }); });
      await host.waitForFunction(() => window.__host.match.score.red + window.__host.match.score.blue > 0, null, { timeout: 3000 });
      check((await host.textContent('#sc-red')) !== '' , '足球：進球後主機比分更新');
      await finish('足球', host, phone, async () => {
        check(/WIN|LOSE|DRAW/.test(await phone.textContent('#r-place')), '足球：手機結果顯示勝負');
        check(/紅隊|藍隊/.test(await host.textContent('#results-title')) || /平手/.test(await host.textContent('#results-title')), '足球：主機結果顯示哪一隊贏');
      });
    }

    // ── 吹牛骰 ──
    {
      const { host, phone } = await open('dice', 2);
      await host.click('#start-btn');
      await phone.waitForSelector('#c-dice:not(.hidden)', { timeout: 8000 });
      await phone.waitForFunction(() => document.querySelectorAll('#d-dice .die').length === 5, null, { timeout: 5000 });
      const mine = await phone.$$eval('#d-dice .die', (els) => els.map((e) => +e.className.match(/f(\d)/)[1]));
      const real = await host.evaluate(() => window.__host.game.players.find((p) => !p.bot).dice);
      check(JSON.stringify(mine) === JSON.stringify(real), '吹牛骰：手機只看到自己的 5 顆骰子，和主機一致');
      // 等輪到手機（電腦會先喊）
      await phone.waitForSelector('.d-turn.mine', { timeout: 30000 });
      check(!(await phone.$eval('#d-say', (b) => b.disabled)), '吹牛骰：輪到我時可以喊');
      const before = await host.evaluate(() => window.__host.game.history.length);
      await phone.click('#d-plus');
      await phone.click('#d-say');
      await host.waitForFunction((n) => window.__host.game.history.length > n || window.__host.game.state === 'reveal', before, { timeout: 3000 });
      const last = await host.evaluate(() => { const g = window.__host.game; const h = g.history[g.history.length - 1]; return h && g.players.find((p) => p.id === h.by).bot; });
      check(last === false, '吹牛骰：手機喊價，主機記下來');
      await phone.waitForSelector('#d-controls.off', { timeout: 3000 });
      check(true, '吹牛骰：喊完後換別人，按鈕鎖起來');
      // 蓋起來
      await phone.click('#d-hide');
      check((await phone.$$('#d-dice .die')).length === 0, '吹牛骰：可以把骰子蓋起來');
      await phone.click('#d-hide');
      await finish('吹牛骰', host, phone, async () => {
        check(/杯/.test(await phone.textContent('#r-sub')), '吹牛骰：手機結果顯示罰了幾杯');
      });
    }

    // ── 找臥底 ──
    {
      const { host, phone } = await open('spy', 4);
      await host.click('#start-btn');
      await phone.waitForSelector('#c-spy:not(.hidden)', { timeout: 8000 });
      check((await phone.textContent('#s-word')).includes('●'), '找臥底：詞預設蓋著');
      const box = await phone.$('#s-card');
      const b = await box.boundingBox();
      await phone.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
      await phone.mouse.down();
      const word = await phone.textContent('#s-word');
      await phone.mouse.up();
      const real = await host.evaluate(() => window.__host.game.players.find((p) => !p.bot).word);
      check(word === real, `找臥底：按住卡片看到自己的詞（${word}）`);
      check((await phone.textContent('#s-word')).includes('●'), '找臥底：放開就蓋起來');
      await host.click('#spy-skip');
      await host.waitForFunction(() => window.__host.game.state === 'talk');
      check(true, '找臥底：主機按「大家都看好了」開始描述');
      // 輪到手機時按「說完了」，其他人用主機跳過
      for (let i = 0; i < 12; i++) {
        const st = await host.evaluate(() => { const g = window.__host.game; return { s: g.state, me: g.speaker && !g.speaker.bot }; });
        if (st.s !== 'talk') break;
        if (st.me) {
          await phone.waitForSelector('#s-done:not(.hidden)', { timeout: 3000 });
          await phone.click('#s-done');
          check(true, '找臥底：輪到我時手機出現「說完了」，按了換下一位');
        } else await host.click('#spy-skip');
        await host.waitForTimeout(150);
      }
      await phone.waitForSelector('.vote-btn', { timeout: 5000 });
      const n = (await phone.$$('.vote-btn')).length;
      check(n === 4, '找臥底：投票時手機列出其他 4 個人（不含自己）');
      await phone.click('.vote-btn');
      await host.waitForFunction(() => window.__host.game.players.find((p) => !p.bot).vote !== null || window.__host.game.state !== 'vote');
      check(true, '找臥底：手機投票，主機記下來');
      await finish('找臥底', host, phone, async () => {
        check(/平民|臥底/.test(await phone.textContent('#r-sub')), '找臥底：手機結果揭曉自己的身分和詞');
      });
    }

    check(errors.length === 0, '沒有 JavaScript 錯誤' + (errors.length ? '：\n' + errors.join('\n') : ''));
    console.log('\n全部通過');
  } catch (e) {
    console.error(e.message);
    if (errors.length) console.error(errors.join('\n'));
    process.exitCode = 1;
  } finally {
    await browser.close();
    server.close();
  }
})();
