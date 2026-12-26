// 老闆巡視的畫面（主機）：老闆本人的畫法、蓋在遊戲上的一層（不擋操作、場地看得到），
// 以及把 BossPatrol 接到主機房間的小幫手（傳訊息給手機、電腦玩家反應、抓到人時叫遊戲處罰）。
import { BossPatrol, PATROL } from './boss.js';

const INK = '#1d1c22';
const FONT = '"Noto Sans TC", system-ui, "PingFang TC", sans-serif';

// 老闆（側面）：禿頭、眼鏡、八字鬍、西裝紅領帶、手拿咖啡。腳底在 (x, foot)，face 1 朝右、-1 朝左
// look：回頭看（頭上冒「？！」），lookK：「？！」長出來的進度 0~1
export function drawBossFigure(ctx, { x, foot, face = 1, walk = false, look = false, lookK = 1, time = 0 }) {
  const ph = walk ? time * 9 : 0;
  const bob = walk ? Math.abs(Math.sin(ph)) * 3 : 0;
  ctx.save();
  ctx.fillStyle = 'rgba(38,30,58,0.3)';
  ctx.beginPath(); ctx.ellipse(x + 6, foot + 2, 34, 11, 0, 0, Math.PI * 2); ctx.fill();
  ctx.translate(x, foot - bob);
  ctx.scale(face < 0 ? -1 : 1, 1);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.strokeStyle = INK; ctx.lineWidth = 3;
  // 腿
  for (const [s, o] of [[-1, Math.sin(ph)], [1, -Math.sin(ph)]]) {
    ctx.fillStyle = '#2a2f45';
    ctx.beginPath(); ctx.roundRect(s * 9 - 6 + o * 4, -34, 12, 32, 4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#1b1a1f';
    ctx.beginPath(); ctx.ellipse(s * 9 + 2 + o * 4, -2, 10, 5, 0, 0, Math.PI * 2); ctx.fill();
  }
  // 身體（西裝）
  ctx.fillStyle = '#2f3a5e';
  ctx.beginPath(); ctx.moveTo(-26, -30); ctx.quadraticCurveTo(-30, -70, -18, -82); ctx.lineTo(18, -82); ctx.quadraticCurveTo(30, -70, 26, -30); ctx.closePath();
  ctx.fill(); ctx.stroke();
  // 襯衫、領帶
  ctx.fillStyle = '#fbf8f0';
  ctx.beginPath(); ctx.moveTo(-9, -82); ctx.lineTo(0, -60); ctx.lineTo(9, -82); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#d23a2c'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-3, -80); ctx.lineTo(3, -80); ctx.lineTo(5, -56); ctx.lineTo(0, -50); ctx.lineTo(-5, -56); ctx.closePath(); ctx.fill(); ctx.stroke();
  // 手：後面那隻插腰、前面那隻拿咖啡
  ctx.lineWidth = 3;
  ctx.fillStyle = '#2f3a5e';
  ctx.beginPath(); ctx.ellipse(-27, -58, 7, 14, 0.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(27, -58, 7, 14, -0.7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fbf8f0';
  ctx.beginPath(); ctx.roundRect(30, -66, 13, 15, 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(45, -59, 4, -Math.PI / 2, Math.PI / 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2;
  for (let i = 0; i < 2; i++) { const s = Math.sin(time * 3 + i) * 2; ctx.beginPath(); ctx.moveTo(34 + i * 5, -70); ctx.quadraticCurveTo(32 + i * 5 + s, -76, 35 + i * 5, -82); ctx.stroke(); }
  // 頭
  ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.fillStyle = '#f2c6a0';
  ctx.beginPath(); ctx.arc(0, -104, 24, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // 兩側的頭髮（頭頂禿）
  ctx.fillStyle = '#4a3a30';
  ctx.beginPath(); ctx.ellipse(-21, -104, 6, 11, 0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(21, -104, 6, 11, -0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(-6, -116, 8, Math.PI * 1.1, Math.PI * 1.6); ctx.stroke();
  // 眉毛（生氣）、眼鏡、八字鬍
  ctx.strokeStyle = INK; ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.moveTo(-14, -114); ctx.lineTo(-3, -110); ctx.moveTo(14, -114); ctx.lineTo(3, -110); ctx.stroke();
  ctx.lineWidth = 2.5; ctx.fillStyle = 'rgba(200,230,255,0.55)';
  ctx.beginPath(); ctx.roundRect(-16, -108, 13, 10, 3); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.roundRect(3, -108, 13, 10, 3); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-3, -104); ctx.lineTo(3, -104); ctx.stroke();
  ctx.fillStyle = INK;
  const eye = look ? 1.2 : 0;
  ctx.beginPath(); ctx.arc(-9 + eye, -103, 2, 0, Math.PI * 2); ctx.arc(10 + eye, -103, 2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#4a3a30';
  ctx.beginPath(); ctx.moveTo(0, -94); ctx.quadraticCurveTo(-12, -96, -15, -88); ctx.quadraticCurveTo(-7, -92, 0, -90); ctx.quadraticCurveTo(7, -92, 15, -88); ctx.quadraticCurveTo(12, -96, 0, -94); ctx.fill();
  ctx.restore();
  // 名牌「老闆」＋回頭看時的「？！」
  ctx.save();
  ctx.font = `900 15px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const ty = foot - bob - 142;
  ctx.fillStyle = '#d23a2c'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.roundRect(x - 24, ty - 11, 48, 22, 6); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fbf8f0'; ctx.fillText('老闆', x, ty + 1);
  if (look) {
    const k = Math.max(0, Math.min(1, lookK));
    ctx.font = `900 ${Math.max(1, Math.round(30 * k))}px ${FONT}`;
    ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.fillStyle = '#ffcf33';
    ctx.strokeText('？！', x + face * 36, ty - 8); ctx.fillText('？！', x + face * 36, ty - 8);
  }
  ctx.restore();
}

// ── 主機用：老闆巡視 ─────────────────────────────────
// room：createRoom 回傳的房間；mode：hide（牌桌：手機狂按「藏！」）／freeze（球場：別動）
// side：老闆從畫面哪裡出現（bottom 右下角走進來／top 從上面的圍欄後面探頭）
// onCaught(ids)：抓到人時由遊戲處罰，回傳要顯示的罰則文字（例如「罰一杯」）
// freezeBot(id, on)：freeze 模式讓電腦玩家站住（有些電腦會恍神照樣亂跑）
// 電腦注意到老闆的機率（低、中、高）
const BOT_NOTICE = [0.55, 0.75, 0.9];

export function bossHost(room, { mode = 'hide', side = 'bottom', onCaught = () => '', freezeBot = null, rand = Math.random } = {}) {
  let patrol = null;
  let players = [];          // [{ id, name, bot, lv }]
  let layer = null, cv = null, ctx = null, banner = null;
  let clock = 0, phaseT = 0, lastState = 'idle';
  let fine = '', caughtNames = [], showCaught = 0;
  let counts = new Map();    // 一整場誰被抓幾次（停掉之後還留著給結算用）

  const nameOf = (id) => (players.find((p) => p.id === id) || {}).name || '?';
  const humans = () => players.filter((p) => !p.bot);
  const tell = (msg) => { for (const p of humans()) room.sendTo(p.id, msg); };

  function ensureLayer() {
    if (layer) return;
    layer = document.createElement('div');
    layer.className = 'boss-layer side-' + side;
    layer.setAttribute('aria-hidden', 'true');
    layer.innerHTML = '<canvas></canvas><div class="boss-banner hidden"></div>';
    document.body.appendChild(layer);
    cv = layer.querySelector('canvas');
    ctx = cv.getContext('2d');
    banner = layer.querySelector('.boss-banner');
  }

  function setBanner(html, cls) {
    if (!banner) return;
    if (!html) { banner.classList.add('hidden'); return; }
    banner.className = 'boss-banner ' + (cls || '');
    banner.innerHTML = html;
  }

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function hideRoster() {
    if (mode !== 'hide' || !patrol) return '';
    return '<div class="bb-roster">' + players.map((p) => `<span class="${patrol.hidden.has(p.id) ? 'ok' : ''}">${patrol.hidden.has(p.id) ? '✔' : '…'} ${esc(p.name)}</span>`).join('') + '</div>';
  }

  function onEvents(evs) {
    for (const e of evs) {
      if (e.type === 'warn') {
        phaseT = 0;
        tell({ t: 'boss', s: 'warn', m: mode });
        setBanner('👞 叩、叩、叩…<b>有腳步聲！</b>', 'warn');
        if (mode === 'freeze' && freezeBot) {
          for (const p of players) if (p.bot && rand() < BOT_NOTICE[Math.max(0, Math.min(2, p.lv | 0))]) freezeBot(p.id, true);
        }
      } else if (e.type === 'arrive') {
        phaseT = 0;
        tell({ t: 'boss', s: 'on', m: mode, d: Math.round(e.t * 10) / 10 });
        setBanner(mode === 'hide' ? '<b>老闆來了！</b>快在手機按「藏！」' + hideRoster() : '<b>老闆回頭了！</b>全部不准動！', 'on');
      } else if (e.type === 'hid') {
        room.sendTo(e.id, { t: 'boss', s: 'hid' });
        setBanner('<b>老闆來了！</b>快在手機按「藏！」' + hideRoster(), 'on');
      } else if (e.type === 'caught') {
        phaseT = 0;
        if (mode === 'freeze' && freezeBot) for (const p of players) if (p.bot) freezeBot(p.id, false);
        fine = e.ids.length ? onCaught(e.ids) || '' : '';
        caughtNames = e.ids.map(nameOf);
        showCaught = 2.8;
        for (const p of humans()) room.sendTo(p.id, { t: 'boss', s: 'off', caught: e.ids.includes(p.id) ? 1 : 0, fine });
        setBanner(caughtNames.length
          ? `<b>被抓包！</b>${caughtNames.map((n) => `<span class="bb-name">${esc(n)}</span>`).join('')}${fine ? `<em>${esc(fine)}</em>` : ''}`
          : '<b>好險！</b>老闆什麼都沒看到', caughtNames.length ? 'caught' : 'safe');
      } else if (e.type === 'gone') {
        tell({ t: 'boss', s: 'gone' });
      }
    }
  }

  function draw() {
    if (!layer) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = window.innerWidth, H = window.innerHeight;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const st = patrol ? patrol.state : 'idle';
    if (st === 'idle') return;
    // 老闆的位置：bottom 從右邊走到右下角；top 從左邊走到左上角（圍欄後面）
    const s = side === 'top' ? Math.min(H * 0.2, 170) / 150 : Math.min(H * 0.27, 230) / 150;
    const footY = side === 'top' ? H * 0.235 : H - 14;
    const enter = side === 'top' ? -60 * s : W + 60 * s;
    const stand = side === 'top' ? W * 0.14 : W * 0.86;
    let x = stand, face = side === 'top' ? 1 : -1, walk = false, look = false, lookK = 1;
    if (st === 'warn') {
      const k = Math.min(1, phaseT / PATROL.warn);
      x = enter + (stand - enter) * (1 - (1 - k) * (1 - k));
      walk = k < 1;
    } else if (st === 'on') {
      look = true; lookK = phaseT / 0.15;
      // freeze：回頭看的視線（半透明，照到整個場地）
      if (mode === 'freeze') {
        const ex = x + face * 10 * s, ey = footY - 104 * s;
        const g = ctx.createRadialGradient(ex, ey, 10, ex, ey, Math.hypot(W, H));
        g.addColorStop(0, 'rgba(255,226,120,0.32)'); g.addColorStop(1, 'rgba(255,226,120,0.04)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.moveTo(ex, ey);
        ctx.lineTo(ex + face * W * 1.2, ey + H * 0.15); ctx.lineTo(ex + face * W * 0.25, ey + H * 1.2); ctx.closePath(); ctx.fill();
      }
    } else if (st === 'leave') {
      const k = Math.min(1, phaseT / PATROL.leave);
      face = -face;
      x = stand + (enter - stand) * k * k;
      walk = true;
    }
    ctx.save();
    ctx.translate(x, footY); ctx.scale(s, s);
    drawBossFigure(ctx, { x: 0, foot: 0, face, walk, look, lookK, time: clock });
    ctx.restore();
    // 腳步聲
    if (st === 'warn') {
      ctx.save();
      ctx.font = `900 ${Math.round(22 * s)}px ${FONT}`; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.strokeStyle = INK; ctx.lineWidth = 4;
      const k = Math.floor(clock * 3) % 3;
      for (let i = 0; i <= k; i++) { const tx = x - face * (40 + i * 26) * s, ty = footY - (20 + i * 12) * s; ctx.strokeText('叩', tx, ty); ctx.fillText('叩', tx, ty); }
      ctx.restore();
    }
  }

  const api = {
    get patrol() { return patrol; },
    get busy() { return !!patrol && patrol.state !== 'idle'; },
    // list：參加的人 [{ id, name, bot, lv }]
    start(list, opts = {}) {
      players = list.map((p) => ({ id: p.id, name: p.name, bot: !!p.bot, lv: p.lv }));
      const bots = {};
      for (const p of players) if (p.bot) bots[p.id] = p.lv == null ? 1 : p.lv;
      patrol = new BossPatrol(players.map((p) => p.id), { mode, rand, bots, ...opts });
      counts = patrol.count;
      lastState = 'idle';
      showCaught = 0;
      ensureLayer();
      setBanner('');
    },
    stop() {
      if (patrol && freezeBot) for (const p of players) if (p.bot) freezeBot(p.id, false);
      patrol = null;
      if (layer) { layer.remove(); layer = null; banner = null; }
    },
    has(id) { return players.some((p) => p.id === id); },
    remove(id) { if (patrol) patrol.remove(id); players = players.filter((p) => p.id !== id); },
    // 手機按「藏！」：{ t: 'in', a: 'hide' }。是老闆的訊息就回 true（遊戲就不用再處理）
    input(p, m) {
      if (!m || m.a !== 'hide') return false;
      if (patrol) patrol.hide(p.id);
      return true;
    },
    // 每一格呼叫。paused：遊戲現在不方便被打擾（老闆晚點來）；speedOf(id)：freeze 模式下每個人現在的速度
    tick(dt, { paused = false, speedOf = null } = {}) {
      if (!patrol) return;
      clock += dt;
      phaseT += dt;
      patrol.setPaused(paused);
      if (mode === 'freeze' && patrol.state === 'on' && speedOf) for (const p of players) patrol.watch(p.id, speedOf(p.id) || 0);
      patrol.step(dt);
      onEvents(patrol.drainEvents());
      if (showCaught > 0) { showCaught -= dt; if (showCaught <= 0 && patrol.state === 'idle') setBanner(''); }
      if (patrol.state !== lastState) { if (patrol.state === 'idle' && showCaught <= 0) setBanner(''); lastState = patrol.state; }
      draw();
    },
    // 一整場被抓幾次（結算用）
    countOf(id) { return counts.get(id) || 0; },
  };
  if (typeof window !== 'undefined') window.__boss = api;   // 測試用：叫老闆馬上來
  return api;
}
