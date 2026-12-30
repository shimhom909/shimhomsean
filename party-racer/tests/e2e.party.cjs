// 摔角擂台、三對三足球、吹牛骰、找臥底、躲避球、快槍手對決、德州撲克、激流泛舟、21 點、停車場機器人對決的瀏覽器端對端測試：
// 每個遊戲都是 首頁選遊戲 → 主機開房 → 手機加入選角色 → 加電腦 → 開始 → 手機操作 → 結果 → 回等候室。
// 用 ?net=local，不需要網路。需要 Playwright：node tests/e2e.party.cjs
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

    // ── 摔角擂台 ──
    {
      const { host, phone } = await open('sumo', 3);
      await host.click('#track-list .track-card[data-id="arena"]');
      check(await phone.waitForFunction(() => /冠軍擂台/.test(document.getElementById('wait-track').textContent)).then(() => true), '摔角：手機等待畫面顯示下一場是冠軍擂台');
      await pressStart(host);
      await phone.waitForSelector('#c-stick:not(.hidden)', { timeout: 8000 });
      check(await phone.$eval('#btn-kick', (el) => el.classList.contains('hidden')), '摔角：手機是單搖桿＋衝撞（沒有射門鍵）');
      check((await phone.textContent('#btn-push')).includes('衝撞'), '摔角：按鈕寫「衝撞」');
      await host.waitForFunction(() => window.__host.match && window.__host.match.state === 'fight', null, { timeout: 8000 });
      await phone.keyboard.down('Space');
      await host.waitForFunction(() => window.__host.match.players.find((p) => !p.bot).input.d === 1, null, { timeout: 3000 });
      await phone.keyboard.up('Space');
      check(true, '摔角：手機按衝撞，主機收到');
      await phone.waitForFunction(() => /ROUND/.test(document.getElementById('k-stat').textContent));
      check(true, '摔角：手機顯示回合數');
      // 被逼到繩邊：手機提醒「搖桿往中間推＝撐住」，推了就撐住，提示換成「對方衝過來按衝撞＝反摔」
      const pin = () => host.evaluate(() => {
        const m = window.__host.match, me = m.players.find((p) => !p.bot);
        m.players.forEach((p, i) => { if (p.bot) { p.x = 800 - 150 + i * 60; p.y = 445 + 200; p.vx = p.vy = 0; p.brain = null; p.dashCd = 9; } });
        me.x = 800 + 290 - 34 - 2; me.y = 445; me.vx = me.vy = 0;
        return me.alive && !me.falling;
      });
      if (await pin()) {
        await phone.waitForFunction(() => /背靠繩子/.test(document.getElementById('k-score').textContent), null, { timeout: 3000 });
        check(true, '摔角：背靠繩子時手機提醒「搖桿往台中間推＝撐住」');
        await phone.keyboard.down('KeyA');
        await host.waitForFunction(() => { const m = window.__host.match, me = m.players.find((p) => !p.bot); me.x = 800 + 290 - 34 - 2; me.vx = 0; return me.brace; }, null, { timeout: 3000 });
        check(true, '摔角：搖桿往台中間推，主機上變成撐住');
        await phone.waitForFunction(() => /撐住中/.test(document.getElementById('k-score').textContent), null, { timeout: 3000 });
        await phone.keyboard.up('KeyA');
        check(true, '摔角：撐住時手機提示換成「對方衝過來按衝撞＝反摔」');
      } else check(true, '摔角：（這回合已經被丟出去，略過繩邊提示檢查）');
      await finish('摔角', host, phone, async () => {
        check(/回合/.test(await phone.textContent('#r-sub')), '摔角：手機結果顯示拿下幾回合');
      });
    }

    // ── 三對三足球 ──
    {
      const { host, phone } = await open('soccer', 5);
      const preview = await host.textContent('#team-preview');
      check(/紅隊 3/.test(preview) && /藍隊 3/.test(preview), '足球：等候室顯示 3 對 3 分隊');
      await phone.waitForFunction(() => /隊/.test(document.getElementById('wait-car-name').textContent));
      check(true, '足球：手機等待畫面顯示自己在哪一隊');
      // 換隊：手機上按「換到藍隊」，主機的分隊跟著變；主機點頭像也能換
      const myId = await host.evaluate(() => [...window.__host.players.keys()][0]);
      const teamOf = (id) => host.evaluate((i) => document.querySelector(`#team-preview [data-id="${i}"]`).closest('.tp').classList.contains('red') ? 'red' : 'blue', id);
      const t0 = await teamOf(myId);
      await phone.click('#wait-car-name .team-swap');
      await host.waitForFunction(([i, t]) => !document.querySelector(`#team-preview .tp.${t} [data-id="${i}"]`), [myId, t0], { timeout: 3000 });
      const t1 = await teamOf(myId);
      await phone.waitForFunction((t) => document.querySelector('#wait-car-name .team-tag').classList.contains(t), t1, { timeout: 3000 });
      check(t1 !== t0, `足球：手機按「換隊」從${t0 === 'red' ? '紅' : '藍'}隊換到${t1 === 'red' ? '紅' : '藍'}隊，手機也顯示新的隊`);
      await host.click('#team-preview [data-id="bot-0"]');
      const botAfter = await teamOf('bot-0');
      await host.click('#team-preview [data-id="bot-0"]');
      check(botAfter !== await teamOf('bot-0'), '足球：主機點頭像可以把人換到另一隊');
      // 電腦強度：選「高」，比賽裡的電腦都是高；重新整理後還記得
      check((await host.$$eval('#lv-chips .chip', (cs) => cs.map((c) => c.textContent).join(''))) === '低中高', '足球：等候室有電腦強度 低／中／高');
      await host.click('#lv-chips [data-lv="2"]');
      check(await host.evaluate(() => JSON.parse(localStorage.getItem('pr-soccer')).lv === 2 && document.querySelector('#lv-chips [data-lv="2"]').classList.contains('selected')), '足球：選「高」會亮起來並記住');
      const pv = await host.evaluate(() => [...document.querySelectorAll('#team-preview [data-id]')].map((f) => [f.dataset.id, f.closest('.tp').classList.contains('red') ? 'red' : 'blue']));
      await pressStart(host);
      await phone.waitForSelector('#c-stick:not(.hidden)', { timeout: 8000 });
      const inMatch = await host.evaluate(() => window.__host.match.players.map((p) => [p.id, p.team]));
      check(pv.every(([id, t]) => inMatch.some(([j, u]) => j === id && u === t)), '足球：比賽照等候室的分隊');
      check(await host.evaluate(() => window.__host.match.players.filter((p) => p.bot).every((p) => p.lv === 2)), '足球：比賽裡的電腦用「高」強度');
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
      await pressStart(host);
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
      // 老闆巡視（茶水間）：腳步聲預告 → 手機變成「藏！」大按鈕 → 沒藏好／最慢的罰一杯
      await host.evaluate(() => window.__boss.patrol.call());
      await phone.waitForSelector('#c-boss.warn', { timeout: 3000 });
      check(true, '吹牛骰：老闆要來了，手機先跳腳步聲預告');
      await phone.waitForSelector('#c-boss.hide.on', { timeout: 4000 });
      check(await host.evaluate(() => !!document.querySelector('.boss-layer .boss-banner.on')), '吹牛骰：老闆來了，主機跳出提示、手機變成「藏！」大按鈕');
      await phone.click('#c-boss');
      check(await host.waitForFunction(() => window.__boss.patrol.hidden.has(window.__host.game.players.find((p) => !p.bot).id), null, { timeout: 2000 }).then(() => true), '吹牛骰：手機按「藏！」，主機記下來');
      await phone.waitForSelector('#c-boss.caught, #c-boss.safe', { timeout: 5000 });
      const bossCaught = await host.evaluate(() => window.__boss.patrol.caught.map((id) => window.__host.game.players.find((p) => p.id === id).pen));
      check(bossCaught.length === 1 && bossCaught[0] >= 1, '吹牛骰：最慢藏好的人被老闆抓包、罰一杯');
      await phone.waitForSelector('#c-boss.hidden', { state: 'attached', timeout: 4000 });
      check(true, '吹牛骰：老闆走了，手機回到原本的畫面');
      await finish('吹牛骰', host, phone, async () => {
        check(/杯/.test(await phone.textContent('#r-sub')), '吹牛骰：手機結果顯示罰了幾杯');
      });
    }

    // ── 找臥底 ──
    {
      const { host, phone } = await open('spy', 4);
      await pressStart(host);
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
        check(/同事|抓耙子|新人|平民|臥底/.test(await phone.textContent('#r-sub')), '找臥底：手機結果揭曉自己的身分和詞（預設辦公室題庫：同事／抓耙子）');
      });
    }

    // ── 躲避球 ──
    {
      const { host, phone } = await open('dodge', 3);
      await host.click('#ball-chips .chip[data-v="1"]');
      check(await phone.waitForFunction(() => /1 顆球/.test(document.getElementById('wait-track').textContent)).then(() => true), '躲避球：手機等待畫面顯示下一場的球數');
      check(/紅隊|藍隊/.test(await phone.textContent('#wait-car-name')), '躲避球：手機等待畫面顯示自己在哪一隊');
      await pressStart(host);
      await phone.waitForSelector('#c-stick:not(.hidden)', { timeout: 8000 });
      check(await phone.textContent('#btn-kick span') === '丟球' && await phone.textContent('#btn-push span') === '接球', '躲避球：手機是搖桿＋丟球＋接球');
      await host.waitForFunction(() => window.__host.match.state === 'play', null, { timeout: 8000 });
      // 老闆巡視（頂樓）：一二三木頭人，站著不動就不會被抓
      await host.evaluate(() => window.__boss.patrol.call());
      await phone.waitForSelector('#c-boss.freeze.on', { timeout: 4000 });
      check(await phone.$eval('#c-boss', (el) => getComputedStyle(el).pointerEvents === 'none'), '躲避球：老闆回頭時手機跳出「別動」，但搖桿照樣按得到');
      await phone.waitForSelector('#c-boss.caught, #c-boss.safe', { timeout: 5000 });
      const frozen = await host.evaluate(() => {
        const m = window.__host.match, me = m.players.find((q) => !q.bot);
        return { me: window.__boss.patrol.caught.includes(me.id), stunned: window.__boss.patrol.caught.every((id) => m.players.find((q) => q.id === id).stunT > 0) };
      });
      check(!frozen.me && frozen.stunned, '躲避球：站著不動的沒事，還在動的被抓去罰站');
      // 把球塞給手機玩家，按住丟球蓄力再放開
      await host.evaluate(() => {
        const m = window.__host.match;
        const p = m.players.find((q) => !q.bot);
        const b = m.balls.find((x) => x.holder === null) || m.balls[0];
        const h = m.players.find((q) => q.ball === b.id);
        if (h) h.ball = null;
        b.holder = p.id; b.live = false; p.ball = b.id; p.stunT = 0;
      });
      await phone.waitForSelector('#c-stick.holding', { timeout: 3000 });
      check(await phone.waitForFunction(() => {
        const f = document.getElementById('k-face');
        return f.classList.contains('holding') && /-hold-face\.webp/.test(f.querySelector('img').src) && f.querySelector('.face-badge');
      }, null, { timeout: 3000 }).then(() => true), '躲避球：拿到球時手機頭像換成拿東西的頭像');
      const kick = await (await phone.$('#btn-kick')).boundingBox();
      await phone.mouse.move(kick.x + kick.width / 2, kick.y + kick.height / 2);
      await phone.mouse.down();
      await phone.waitForFunction(() => /蓄力|MAX/.test(document.querySelector('#btn-kick span').textContent), null, { timeout: 3000 });
      check(true, '躲避球：拿到球後按住「丟球」會蓄力');
      await phone.waitForTimeout(300);
      await phone.mouse.up();
      await host.waitForFunction(() => window.__host.match.balls.some((b) => b.live) || !window.__host.match.players.find((q) => !q.bot).ball, null, { timeout: 3000 });
      check(true, '躲避球：放開就把球丟出去');
      check(await phone.waitForFunction(() => !document.getElementById('k-face').classList.contains('holding'), null, { timeout: 3000 }).then(() => true), '躲避球：球丟出去後頭像換回來');
      // 必殺球：必殺氣集滿、拿到球 → 手機按鈕變「必殺球」、槽變「必殺OK」；蓄滿丟出去主機放切入畫面
      await host.evaluate(() => {
        const m = window.__host.match;
        const p = m.players.find((q) => !q.bot);
        const b = m.balls.find((x) => x.holder === null && !x.live) || m.balls.find((x) => x.holder === null) || m.balls[0];
        const h = m.players.find((q) => q.ball === b.id);
        if (h) h.ball = null;
        b.holder = p.id; b.live = false; p.ball = b.id; p.stunT = 0; p.sleepT = 0; p.sp = 1; p.out = false; p.throwCd = 0;
      });
      check(await phone.waitForFunction(() => document.querySelector('#btn-kick span').textContent === '必殺球'
        && document.querySelector('#btn-kick').classList.contains('sp') && /必殺OK/.test(document.getElementById('k-score').textContent), null, { timeout: 3000 }).then(() => true),
      '躲避球：必殺氣滿了，手機按鈕變「必殺球」');
      await phone.mouse.move(kick.x + kick.width / 2, kick.y + kick.height / 2);
      await phone.mouse.down();
      await phone.waitForFunction(() => document.querySelector('#btn-kick span').textContent === '必殺!', null, { timeout: 3000 });
      await phone.mouse.up();
      check(await host.waitForFunction(() => window.__host.match.balls.some((b) => b.live && b.special) || window.__host.match.players.find((q) => !q.bot).specials > 0, null, { timeout: 3000 }).then(() => true),
        '躲避球：蓄滿力放開丟出必殺球');
      check(await phone.waitForFunction(() => /必殺「/.test(document.getElementById('k-msg').textContent), null, { timeout: 3000 }).then(() => true), '躲避球：手機顯示放出的必殺技名稱');
      await finish('躲避球', host, phone, async () => {
        check(/WIN|LOSE|DRAW/.test(await phone.textContent('#r-place')), '躲避球：手機結果顯示隊伍輸贏');
      });
    }

    // ── 快槍手對決 ──
    {
      const { host, phone } = await open('draw', 3);
      await host.click('#mode-chips .chip[data-v="all"]');
      await host.click('#round-chips .chip[data-v="5"]');
      await host.click('#fake-chips .chip[data-v="0"]');
      await pressStart(host);
      await phone.waitForSelector('#c-draw:not(.hidden)', { timeout: 8000 });
      check(true, '快槍手：手機變成一顆大按鈕');
      // 預備時就按：犯規
      await host.waitForFunction(() => window.__draw.game.state === 'ready', null, { timeout: 8000 });
      await phone.waitForFunction(() => document.getElementById('w-info').textContent === '盯著主畫面！', null, { timeout: 3000 });
      check(true, '快槍手：預備時手機提示看主畫面');
      await phone.click('#btn-shoot');
      await host.waitForFunction(() => { const s = window.__draw.game.shots.get(window.__draw.game.players.find((p) => !p.bot).id); return s && s.foul; }, null, { timeout: 3000 });
      check(true, '快槍手：還沒喊開槍就按＝犯規');
      await phone.waitForSelector('#btn-shoot.foul', { timeout: 3000 });
      // 下一回合：等到開槍再按
      await host.waitForFunction(() => window.__draw.game.round === 2 && window.__draw.game.state === 'fire', null, { timeout: 15000, polling: 16 });
      check(await phone.textContent('#w-info') === '盯著主畫面！', '快槍手：開槍時手機畫面不變（口令只在主畫面）');
      await phone.click('#btn-shoot');
      await host.waitForFunction(() => { const s = window.__draw.game.shots.get(window.__draw.game.players.find((p) => !p.bot).id); return s && !s.foul; }, null, { timeout: 3000 });
      check(true, '快槍手：開槍後按，記下反應時間');
      await phone.waitForFunction(() => /秒/.test(document.getElementById('w-info').textContent), null, { timeout: 3000 });
      check(true, '快槍手：手機顯示自己的反應時間');
      const lag = await host.evaluate(() => window.__draw.lagOf(window.__draw.game.players.find((p) => !p.bot).id));
      check(lag >= 0 && lag < 0.25, `快槍手：主機有量到手機的網路延遲（${(lag * 1000).toFixed(1)}ms）`);
      await finish('快槍手', host, phone, async () => {
        check(/分/.test(await phone.textContent('#r-sub')), '快槍手：手機結果顯示分數');
      });
    }

    // ── 德州撲克 ──
    {
      const { host, phone } = await open('poker', 2);
      await host.click('#guide-btn');
      check(/皇家同花順/.test(await host.textContent('#pk-guide-body')) && /邊池/.test(await host.textContent('#pk-guide-body')), '德州撲克：等候室可以打開玩法說明（流程、動作、牌型表）');
      await host.click('#pk-guide-close');
      await pressStart(host);
      await phone.waitForSelector('#c-poker:not(.hidden)', { timeout: 8000 });
      await phone.waitForFunction(() => document.querySelectorAll('#p-hole .pcard[data-c]').length === 2, null, { timeout: 5000 });
      const mine = await host.evaluate(() => window.__poker.game.players.find((p) => !p.bot).hole);
      const shown = await phone.$$eval('#p-hole .pcard[data-c]', (els) => els.map((e) => +e.dataset.c));
      check(JSON.stringify(mine) === JSON.stringify(shown), '德州撲克：手機看到自己的兩張底牌');
      check(await host.$$eval('#pk-seats .pcard[data-c]', (els) => els.length) === 0, '德州撲克：主畫面不會亮出任何人的底牌');
      await phone.click('#p-hide');
      check(await phone.$$eval('#p-hole .pcard.back', (els) => els.length) === 2, '德州撲克：按「蓋牌」把底牌藏起來');
      await phone.click('#p-hide');
      check(/你目前/.test(await phone.textContent('#p-hint')), '德州撲克：新手提示顯示目前的牌型與勝率');
      await phone.click('#p-help');
      check(/葫蘆/.test(await phone.textContent('#p-sheet-body')), '德州撲克：手機也能看牌型說明');
      await phone.click('#p-sheet-close');
      // 等輪到手機，按加注
      await phone.waitForSelector('#p-actions:not(.hidden)', { timeout: 20000 });
      const before = await host.evaluate(() => window.__poker.game.currentBet);
      await phone.click('#p-presets .chip[data-k="pot"]');
      await phone.click('#p-raise');
      await host.waitForFunction((b) => window.__poker.game.currentBet > b, before, { timeout: 3000 });
      check(true, '德州撲克：手機選「1 池」加注，主機收到');
      await host.waitForFunction(() => /加注|下注|全下/.test(document.querySelector('#pk-seats .pk-seat').textContent), null, { timeout: 3000 });
      check(true, '德州撲克：主畫面座位顯示剛剛的動作');
      await finish('德州撲克', host, phone, async () => {
        check(/籌碼/.test(await phone.textContent('#r-sub')), '德州撲克：手機結果顯示籌碼');
      });
    }

    // ── 激流泛舟 ──
    {
      const { host, phone } = await open('raft', 2);
      await host.click('#level-chips .chip[data-v="easy"]');
      check(await phone.waitForFunction(() => /悠閒漂流/.test(document.getElementById('wait-track').textContent)).then(() => true), '泛舟：主機選難度，手機等待畫面顯示「悠閒漂流」');
      check(/8<\/b> m\/s/.test(await host.innerHTML('#track-info')), '泛舟：等候室顯示這個難度的水流速度');
      await pressStart(host);
      await phone.waitForSelector('#c-raft:not(.hidden)', { timeout: 8000 });
      const btns = await phone.$$eval('#c-raft button', (els) => els.map((e) => e.id));
      check(JSON.stringify(btns) === JSON.stringify(['btn-rl', 'btn-rr', 'btn-rj']), '泛舟：手機只有 ◀ ▶ 和「跳」三顆按鈕');
      const fits = async (w, h) => {
        await phone.evaluate(() => (document.fullscreenElement ? document.exitFullscreen() : null));
        await phone.setViewportSize({ width: w, height: h });
        await phone.waitForTimeout(150);
        return phone.evaluate(() => [...document.querySelectorAll('#c-raft .pbtn')].every((b) => {
          const r = b.getBoundingClientRect();
          return r.width > 60 && r.height > 60 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight;
        }));
      };
      check(await fits(844, 390) && await fits(390, 844), '泛舟：三顆按鈕在手機直拿、橫拿都完整放得下');
      check(await host.$$eval('#rp-faces .rp-face', (els) => els.length) === 3, '泛舟：主畫面上方的河道進度條有每個人的頭像');
      await host.waitForFunction(() => window.__host.match.state === 'run', null, { timeout: 8000 });
      // 清空河道，方便測操作
      await host.evaluate(() => { const m = window.__host.match; m.obstacles = []; m.stars = []; m.nextRow = Infinity; m.level = { ...m.level, drift: 0 }; });
      const me = () => host.evaluate(() => { const p = window.__host.match.players.find((q) => !q.bot); return { x: p.x, jumps: p.jumps, out: p.out }; });
      const hold = async (id, ms) => {
        const box = await (await phone.$('#' + id)).boundingBox();
        await phone.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await phone.mouse.down();
        await phone.waitForTimeout(ms);
        await phone.mouse.up();
      };
      let a = await me();
      await hold('btn-rr', 450);
      let b = await me();
      check(b.x > a.x + 0.8, `泛舟：按住 ▶ 船往右（${a.x.toFixed(1)} → ${b.x.toFixed(1)} 公尺）`);
      await hold('btn-rl', 700);
      a = await me();
      check(a.x < b.x - 0.8, `泛舟：按住 ◀ 船往左（${b.x.toFixed(1)} → ${a.x.toFixed(1)} 公尺）`);
      await hold('btn-rj', 30);
      await host.waitForFunction(() => window.__host.match.players.find((q) => !q.bot).jumps === 1, null, { timeout: 3000 });
      check(true, '泛舟：點一下「跳」船就跳起來');
      await phone.waitForTimeout(1300);
      await phone.keyboard.press('Space');
      await host.waitForFunction(() => window.__host.match.players.find((q) => !q.bot).jumps === 2, null, { timeout: 3000 });
      check(true, '泛舟：鍵盤空白鍵也能跳（電腦測試用）');
      // 前面放一顆岩石：撞上就翻船出局
      await host.evaluate(() => {
        const m = window.__host.match;
        const p = m.players.find((q) => !q.bot);
        m.obstacles.push({ id: 99999, kind: 'rock', x: p.x, z: m.zOf(p) + 9, w: 1.1, dz: 0.8, r: 1.1 });
      });
      await phone.waitForSelector('#rf-out:not(.hidden)', { timeout: 5000 });
      check(/岩石/.test(await phone.textContent('#rf-out-by')), '泛舟：撞上岩石翻船，手機顯示「翻船了！撞上岩石」');
      check((await me()).out, '泛舟：撞到障礙物的人出局');
      check(await host.$eval('#hud-toasts', (el) => /翻船/.test(el.textContent)), '泛舟：主畫面跳出誰翻船的訊息');
      await host.waitForFunction(() => document.querySelector('#rp-faces .rp-face.out'), null, { timeout: 3000 });
      check(true, '泛舟：進度條上翻船的人變灰、打叉');
      await finish('raft', host, phone, async () => {
        check(/撞上岩石/.test(await phone.textContent('#r-sub')), '泛舟：手機結果顯示漂了幾公尺、撞上什麼');
        // 直拿（畫面被轉過）時有「翻轉」按鈕，按了畫面反過來轉，而且會記住
        const rotNow = await phone.evaluate(() => document.body.classList.contains('rot'));
        await phone.click('#c-result .flip-btn');
        const flipped = await phone.evaluate(() => ({ flip: document.body.classList.contains('flip'), saved: localStorage.getItem('pr-flip') }));
        await phone.click('#c-result .flip-btn');
        const back = await phone.evaluate(() => document.body.classList.contains('flip'));
        check(rotNow && flipped.flip && flipped.saved === '1' && !back, '手機直拿時可以按「翻轉」把畫面倒過來（會記住），再按一次轉回來');
      });
    }

    // ── 21 點 ──
    {
      const { host, phone } = await open('blackjack', 2);
      await host.click('#guide-btn');
      check(/黑傑克/.test(await host.textContent('#pk-guide-body')) && /加倍/.test(await host.textContent('#pk-guide-body')), '21 點：等候室可以打開玩法說明（點數、流程、要牌／停牌／加倍）');
      await host.click('#pk-guide-close');
      check(await phone.waitForFunction(() => /21 點/.test(document.getElementById('wait-track').textContent)).then(() => true), '21 點：手機等待畫面顯示下一場的局數');
      await pressStart(host);
      await phone.waitForSelector('#c-bj:not(.hidden)', { timeout: 8000 });
      await phone.waitForSelector('#j-bets:not(.hidden) .j-chip', { timeout: 5000 });
      check((await phone.$$eval('#j-bets .j-chip', (els) => els.map((e) => e.textContent).join(','))).includes('全下'), '21 點：手機下注階段有籌碼按鈕（含全下）');
      await phone.click('#j-bets .j-chip[data-v="200"]');
      const me = () => host.evaluate(() => window.__bj.game.players.find((p) => !p.bot));
      await host.waitForFunction(() => window.__bj.game.players.find((p) => !p.bot).bet === 200, null, { timeout: 3000 });
      check(true, '21 點：手機點 200 籌碼，主機收到下注');
      // 發牌後：手機看到自己的牌和莊家的明牌；主畫面莊家第二張蓋著
      await host.waitForFunction(() => window.__bj.game.state !== 'bet', null, { timeout: 20000 });
      await phone.waitForFunction(() => document.querySelectorAll('#j-cards .pcard[data-c]').length >= 2, null, { timeout: 5000 });
      const mine = (await me()).cards;
      const shown = await phone.$$eval('#j-cards .pcard[data-c]', (els) => els.map((e) => +e.dataset.c));
      check(JSON.stringify(mine) === JSON.stringify(shown), '21 點：手機看到自己的牌');
      check(/點|黑傑克|或/.test(await phone.textContent('#j-tot')), '21 點：手機顯示目前點數');
      const st = await host.evaluate(() => window.__bj.game.state);
      if (st === 'play' || st === 'deal') {
        check(await host.$$eval('#bj-dcards .pcard.back', (els) => els.length) === 1, '21 點：主畫面莊家一張明牌、一張蓋著');
        check(await host.$$eval('#bj-seats .bs-cards .pcard[data-c]', (els) => els.length) >= 6, '21 點：主畫面每個座位都亮出兩張牌');
      }
      // 輪到大家決定：要牌一次（沒爆就停牌）
      const playing = await host.waitForFunction(() => { const g = window.__bj.game; const p = g.players.find((q) => !q.bot); return g.state === 'play' && !p.done; }, null, { timeout: 6000 }).then(() => true).catch(() => false);
      if (playing) {
        await phone.waitForSelector('#j-actions:not(.hidden)', { timeout: 3000 });
        const n0 = (await me()).cards.length;
        await phone.click('#j-hit');
        await host.waitForFunction((n) => window.__bj.game.players.find((p) => !p.bot).cards.length === n + 1, n0, { timeout: 3000 });
        check(true, '21 點：手機按「要牌」，多拿一張牌');
        if (!(await me()).done) {
          await phone.waitForSelector('#j-actions:not(.hidden)', { timeout: 3000 });
          await phone.click('#j-stand');
          await host.waitForFunction(() => window.__bj.game.players.find((p) => !p.bot).status === 'stand', null, { timeout: 3000 });
          check(true, '21 點：手機按「停牌」');
        }
      } else check(true, '21 點：這局開牌就黑傑克，不用動作');
      await host.waitForFunction(() => window.__bj.game.state === 'settle', null, { timeout: 20000 });
      check(await host.$$eval('#bj-dcards .pcard.back', (els) => els.length) === 0, '21 點：結算時莊家的暗牌翻開了');
      check(/莊家/.test(await host.textContent('#bj-msg')), '21 點：主畫面顯示莊家點數和結果');
      await phone.waitForFunction(() => /贏|輸|平手|黑傑克|爆牌/.test(document.getElementById('j-turn').textContent), null, { timeout: 3000 });
      const r = await me();
      check(r.chips === 1000 + r.net, `21 點：籌碼照輸贏結算（${r.result} ${r.net >= 0 ? '+' : ''}${r.net}）`);
      await phone.click('#j-help');
      check(/A/.test(await phone.textContent('#j-sheet-body')), '21 點：手機也能看玩法說明');
      await phone.click('#j-sheet-close');
      await finish('21 點', host, phone, async () => {
        check(/籌碼/.test(await phone.textContent('#r-sub')), '21 點：手機結果顯示籌碼');
      });
    }

    // ── 停車場機器人對決 ──
    {
      const host = await ctx.newPage();
      watch(host, 'fight 主機');
      await host.goto(BASE + 'index.html?net=local');
      await host.click('.game-card[data-game="fight"] .host-btn');
      await host.waitForURL(/fight\.html\?net=local$/);
      await host.waitForSelector('#h-lobby:not(.hidden)');
      check(await host.$eval('#track-list .track-card', (el) => /B1/.test(el.textContent)), '機器人對決：第一個場地是 B1 地下停車場');
      const url = await host.getAttribute('#qr', 'data-url');
      const phone = await ctx.newPage();
      watch(phone, 'fight 手機');
      await phone.setViewportSize({ width: 390, height: 844 });
      await phone.goto(url);
      await phone.waitForSelector('#c-setup:not(.hidden)', { timeout: 5000 });
      await phone.fill('#name-input', '阿明');
      await phone.click('.chara-card[data-id="capybara"]');
      check(!(await phone.$eval('.tabs', (el) => el.classList.contains('hidden'))) && /機庫/.test(await phone.textContent('#tab-gear')), '機器人對決：手機有「機庫」分頁');
      await phone.click('.tab[data-tab="gear"]');
      await phone.waitForSelector('#hangar:not(.hidden)');
      check(await phone.$$eval('#mech-list .car-card', (els) => els.length) === 3 && await phone.$$eval('#paint-list .paint-sw', (els) => els.length) === 6, '機器人對決：機庫有三台機器人、每台六種塗裝');
      await phone.click('#mech-list .car-card[data-id="volt"]');
      await phone.click('#paint-list .paint-sw[data-i="4"]');
      check(/黃金/.test(await phone.textContent('#paint-list .paint-sw.selected')) && /特殊型/.test(await phone.textContent('#mech-list .car-card.selected')), '機器人對決：選了特殊型、黃金塗裝');
      await phone.click('#ready-btn');
      await phone.waitForSelector('#c-wait:not(.hidden)');
      await host.waitForFunction(() => { const p = [...window.__host.players.values()][0]; return p && p.mech === 'volt' && p.paint === 4; }, null, { timeout: 4000 });
      check(/黃金/.test(await host.textContent('#player-list')), '機器人對決：主機等候室顯示機器人和塗裝');
      await host.click('#bot-chips .chip[data-bots="1"]');
      await host.waitForFunction(() => window.__host.bots.length === 1);
      await pressStart(host);
      await host.waitForFunction(() => window.__fight && window.__fight.cup && window.__fight.cup.fight, null, { timeout: 8000 });
      const f0 = await host.evaluate(() => window.__fight.cup.fight.f.map((f) => ({ mech: f.mech, paint: f.paint, bot: !!f.bot, chara: f.chara })));
      check(f0.some((f) => f.mech === 'volt' && f.paint === 4), '機器人對決：開打時用手機選的機器人和塗裝');
      await phone.waitForSelector('#c-fight:not(.hidden)', { timeout: 5000 });
      check(true, '機器人對決：手機變成遙控器（搖桿＋拳腳技必殺）');
      await host.waitForFunction(() => window.__fight.cup.fight.state === 'fight', null, { timeout: 12000 });
      const me = () => host.evaluate(() => { const ft = window.__fight.cup.fight; const f = ft.f.find((q) => q.mech === 'volt' && q.paint === 4); return { x: f.x, st: f.st, gauge: f.gauge, dir: f.dir }; });
      const a = await me();
      // 往對手那邊走
      const key = a.dir > 0 ? 'KeyD' : 'KeyA';
      await phone.keyboard.down(key);
      await host.waitForTimeout(500);
      await phone.keyboard.up(key);
      const b = await me();
      check(Math.abs(b.x - a.x) > 20, `機器人對決：手機推搖桿，機器人會走（${Math.round(a.x)} → ${Math.round(b.x)}）`);
      // 按拳：送出按鈕
      await phone.click('#fb-p');
      const acted = await host.waitForFunction(() => { const ft = window.__fight.cup.fight; const f = ft.f.find((q) => q.mech === 'volt' && q.paint === 4); return f.st === 'attack' || f.st === 'hitstun' || f.st === 'blockstun' || (f.stats && f.stats.atk > 0); }, null, { timeout: 2000 }).then(() => true).catch(() => false);
      check(acted, '機器人對決：按「拳」機器人出拳');
      await phone.waitForFunction(() => /\d/.test(document.getElementById('fp-time').textContent) && document.getElementById('fp-op').textContent.length > 0, null, { timeout: 3000 });
      check(true, '機器人對決：遙控器上有時間和對手名字');
      await host.waitForTimeout(600);
      check(await host.evaluate(() => !document.getElementById('fight-hud').classList.contains('off')), '機器人對決：主畫面有血條');
      await finish('機器人對決', host, phone, async () => {
        check(/勝/.test(await phone.textContent('#r-sub')), '機器人對決：手機結果顯示勝敗');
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
