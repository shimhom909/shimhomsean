// 停車場機器人對決的主機畫面：等候室（共用的 room.js）、VS 畫面、對打（鏡頭跟著兩台機器人，旁邊站著拿遙控器的同事）、
// 上面的血條／時間／局數／必殺量表、連段數、必殺技特寫、K.O. 慢動作、淘汰賽／擂台賽的排隊表、結果頒獎台。

import { savedOk } from './office.js';
import { FightCup, fightBot, FIGHT, FPS, STAGES, MODES, VIEW_W, VIEW_H, STAGE_W, GROUND, ROBOTS, stageById, robotFor } from './fight.js';
import { drawStage, drawStageFront, drawMech, drawShadow, drawMoveFx, drawGuard, drawSleep, drawProj, drawPilotTag, drawPilot, drawFightThumb, loadMechs, preparePaint, mechStill,
  addImpact, addCallout, addFocus, clearImpacts, updateImpacts, drawImpacts, drawFocusLines, drawCharge } from './fight-render.js';
import { paintOf } from './mech-paint.js';
import { attachPost } from './post.js';
import { FX } from './fx.js';
import { Quips } from './quips.js';
import { giveAwards } from './awards.js';
import { charaImg } from './characters.js';
import { sfx, tone } from './audio.js';
import { createRoom, esc, show } from './room.js';
import { toast, bigText, banner, resetHud, startConfetti } from './hud.js';
import { chipRow, markChips, cardList, markCards, showPodium, runLoop, fitWorld } from './host-kit.js';

loadMechs();   // 三台機器人的分格圖先載好

const $ = (id) => document.getElementById(id);
const G = { stage: STAGES[0].id, mode: 'cup', rounds: 2, time: 60 };
const THUMB_MECHS = { garage: ['tank', 'ninja'], roof: ['ninja', 'volt'], dock: ['volt', 'tank'] };

const room = createRoom({
  game: 'fight',
  storageKey: 'pr-fight',
  minPlayers: 2,
  defaultBots: 1,
  loadSettings(saved) {
    if (savedOk(saved) && STAGES.some((s) => s.id === saved.stage)) G.stage = saved.stage;
    if (MODES.some((m) => m.id === saved.mode)) G.mode = saved.mode;
    if (FIGHT.roundOptions.includes(saved.rounds)) G.rounds = saved.rounds;
    if (FIGHT.timeOptions.includes(saved.time)) G.time = saved.time;
  },
  saveSettings: () => ({ stage: G.stage, mode: G.mode, rounds: G.rounds, time: G.time }),
  lobbyInfo: () => ({ stage: G.stage, mode: G.mode, rounds: G.rounds, time: G.time }),
  venue: () => G.stage,
  slotSub(p) {
    const M = robotFor(p);
    return `${M.type}・${paintOf(M.id, p.paint).name}`;
  },
  slotArt(el, p) {
    const M = robotFor(p);
    const key = `${M.id}:${p.paint | 0}:${p.chara}`;
    if (el.dataset.key === key) return;
    el.dataset.key = key;
    el.innerHTML = `<canvas class="slot-mech"></canvas><span class="slot-pilot">${charaImg(p.chara, 'face')}</span>`;
    drawStill(el.querySelector('canvas'), M.id, p.paint | 0);
  },
  onInput(p, m) {
    if (!S.cup) return;
    if (m.a === 'fs') S.cup.setInput(p.id, { x: m.x, y: m.y });
    else if (m.a === 'fb' && typeof m.b === 'string') S.cup.press(p.id, m.b);
  },
  onDrop(p) { if (S.cup) S.cup.setInput(p.id, { x: 0, y: 0 }); },
  onReady() {
    cardList('track-list', STAGES, (cv, st) => drawFightThumb(cv, st.id, { mechs: THUMB_MECHS[st.id] }), (id) => { G.stage = id; room.saveSettings(); room.refreshLobby(); });
    chipRow('mode-chips', MODES.map((m) => m.id), (v) => MODES.find((m) => m.id === v).name, (v) => { G.mode = v; room.saveSettings(); room.refreshLobby(); });
    chipRow('round-chips', FIGHT.roundOptions, (v) => (v === 2 ? '三戰兩勝' : '一局決勝'), (v) => { G.rounds = v; room.saveSettings(); room.refreshLobby(); });
    chipRow('time-chips', FIGHT.timeOptions, (v) => `${v} 秒`, (v) => { G.time = v; room.saveSettings(); room.refreshLobby(); });
    $('again-btn').onclick = startGame;
    $('lobby-btn').onclick = () => { S.cup = null; resetHud(); hideOverlays(); room.backToLobby(); };
    $('end-btn').onclick = () => { if (S.cup) S.cup.finish(); };
  },
  afterRefresh() {
    markCards('track-list', G.stage);
    markChips('mode-chips', G.mode);
    markChips('round-chips', G.rounds);
    markChips('time-chips', G.time);
    const st = stageById(G.stage);
    const md = MODES.find((m) => m.id === G.mode);
    $('track-info').innerHTML = `<b>${esc(st.name)}</b>　${esc(st.desc)}<br><b>${esc(md.name)}</b>：${esc(md.desc)}`
      + '<br>手機上選機器人（力量型、敏捷型、特殊型）和塗裝。拳、腳、技（離很遠時變遠程攻擊、↓＋技是第二招）、必殺（量表滿一格）。';
    // 等候室有人換了塗裝：先在背景把那台的圖換好色
    for (const e of room.entries()) preparePaint(robotFor(e).id, e.paint | 0);
  },
  start: startGame,
});
const S = room.S;
S.cup = null;

// 等候室的小立繪（換好顏色的版本還沒好，就過一下再畫一次）
// 立繪畫到 canvas 上（W×H 是 CSS 大小）。換色在背景做，還沒好就過一下再畫；
// 剛建立、還沒放進畫面的 canvas 也要等，不然等候室新加的電腦卡片會是空的
function drawStill(cv, mech, paint, tries = 0, W = 120, H = 128) {
  const img = mechStill(mech, paint);
  const ok = img && (img.naturalWidth || img.width);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = W * dpr; cv.height = H * dpr;
  const c = cv.getContext('2d');
  c.scale(dpr, dpr);
  if (ok) {
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    const k = Math.min(W / iw, H / ih);
    c.drawImage(img, (W - iw * k) / 2, H - ih * k, iw * k, ih * k);
  }
  const done = ok && (paintOf(mech, paint).to == null || img instanceof HTMLCanvasElement);
  if (!done && tries < 40 && (tries < 4 || cv.isConnected)) setTimeout(() => drawStill(cv, mech, paint, tries + 1, W, H), 250);
}

// ── 比賽 ─────────────────────────────────────────────

const fx = new FX();
const quips = new Quips();
let camX = (STAGE_W - VIEW_W) / 2;
let slow = 0;                 // K.O. 慢動作剩幾秒
let flash = 0;
let lastFight = null;
const hpShown = new Map();    // 血條後面那段紅色（慢慢退）
// 鏡頭拉近：打得重、放必殺、K.O. 時往打中的地方推一下（螢幕座標的焦點）
const cam = { z: 1, kick: 1, age: 0, dur: 0.3, fx: VIEW_W / 2, fy: VIEW_H / 2 };
function camPunch(z, dur, x, y) {
  const left = cam.dur > 0 ? 1 - Math.min(1, cam.age / cam.dur) : 0;
  if (left > 0.4 && z <= cam.kick) return;
  cam.kick = z; cam.dur = dur; cam.age = 0; cam.fx = x; cam.fy = y;
}
const trails = new Map();     // 每台最近幾格的位置（畫殘影）
const dustAt = new Map();
const HIT_WORDS = ['POW!', 'BAM!', 'WHAM!', 'CRASH!', 'KRAK!', 'BOOM!'];

function startGame() {
  room.keepAwake();
  const entries = room.entries();
  if (entries.length < 2) return;
  for (const e of entries) preparePaint(robotFor(e).id, e.paint | 0);
  S.cup = new FightCup(entries, { mode: G.mode, rounds: G.rounds, time: G.time, botInput: fightBot });
  S.cup.stage = stageById(G.stage);
  S.racers = entries.filter((e) => !e.bot).map((e) => e.id);
  S.results = null;
  S.phase = 'play';
  fx.clear();
  quips.clear();
  hpShown.clear();
  clearImpacts();
  trails.clear();
  Object.assign(cam, { z: 1, kick: 1, age: 0, dur: 0 });
  slow = 0; flash = 0; lastFight = null;
  camX = (STAGE_W - VIEW_W) / 2;
  resetHud();
  hideOverlays();
  $('end-btn').classList.remove('hidden');
  post?.setLook(S.cup.stage.id === 'roof' ? 'dusk' : 'night');
  show('h-race');
  resize();
  room.refreshLobby();
  handleEvents();
}

const byId = (id) => S.cup.byId(id);
function hideOverlays() {
  $('fight-vs').classList.add('hidden');
  $('fight-cut').classList.add('hidden');
  $('fight-hud').classList.add('off');
  $('fh-combo-l').className = 'fh-combo l';
  $('fh-combo-r').className = 'fh-combo r';
}

// 直立圖（VS 畫面、必殺技特寫用）：<canvas> 裡畫換好顏色的立繪
function stillCanvas(mech, paint, cls) {
  const cv = document.createElement('canvas');
  cv.className = cls;
  drawStill(cv, mech, paint, 0, 460, 500);
  return cv;
}

function showVs(e) {
  const a = byId(e.a), b = byId(e.b);
  const el = $('fight-vs');
  const side = (p, cls) => {
    const M = ROBOTS[p.mech];
    return `<div class="vs-side ${cls}" style="--pc:${p.color}">
      <div class="vs-art"></div>
      <div class="vs-info"><span class="vs-face">${charaImg(p.chara, 'face')}</span>
        <div><b class="vs-name">${esc(p.name)}</b><span class="vs-mech">${esc(M.mech)}</span><span class="vs-type">${esc(M.type)}・${esc(paintOf(M.id, p.paint).name)}</span></div></div>
      ${S.cup.mode === 'king' ? `<div class="vs-rec">${p.wins} 勝 ${p.losses} 敗${p.streak >= 2 ? `・${p.streak} 連勝中` : ''}</div>` : ''}
    </div>`;
  };
  el.innerHTML = `<div class="vs-stage">${esc(e.stage)}</div>${side(a, 'l')}<div class="vs-mark">VS</div>${side(b, 'r')}`;
  el.querySelector('.vs-side.l .vs-art').appendChild(stillCanvas(a.mech, a.paint, 'vs-still'));
  el.querySelector('.vs-side.r .vs-art').appendChild(stillCanvas(b.mech, b.paint, 'vs-still flip'));
  el.classList.remove('hidden');
  el.classList.remove('go'); void el.offsetWidth; el.classList.add('go');
  $('fight-hud').classList.add('off');
  tone(110, 0.5, { type: 'sawtooth', vol: 0.08, slide: 2 });
  for (const p of [a, b]) if (!p.bot) room.sendTo(p.id, { t: 'fx', k: 'vs', op: (p === a ? b : a).name });
}

let cutTimer = null;
function showCut(f, name) {
  const el = $('fight-cut');
  el.className = 'fight-cut ' + (f.side ? 'r' : 'l');
  el.style.setProperty('--pc', f.color);
  el.innerHTML = `<div class="fc-band"><span class="fc-face">${charaImg(f.chara, 'face')}</span><b class="fc-name">${esc(name)}</b><span class="fc-pilot">${esc(f.name)}・${esc(f.M.mech)}</span></div>`;
  el.querySelector('.fc-band').prepend(stillCanvas(f.mech, f.paint, 'fc-still' + (f.side ? ' flip' : '')));
  void el.offsetWidth;
  el.classList.add('show');
  clearTimeout(cutTimer);
  cutTimer = setTimeout(() => el.classList.add('hidden'), 950);
}

function showCombo(f, n, dmg) {
  const el = $(f.side ? 'fh-combo-r' : 'fh-combo-l');
  el.innerHTML = `<b>${n}</b><span>HITS</span><i>${dmg} 傷害</i>`;
  el.className = 'fh-combo ' + (f.side ? 'r' : 'l');
  void el.offsetWidth;
  el.className = 'fh-combo show ' + (f.side ? 'r' : 'l');
}

const sx = (x) => x;                    // 場地座標（畫的時候整個平移 -camX）
const clampN = (v, a, b) => (v < a ? a : v > b ? b : v);
const ease01 = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));
const sy = (y) => GROUND - y;

function handleEvents() {
  const cup = S.cup;
  if (!cup) return;
  const F = cup.fight;
  const fOf = (id) => (F && F.byId(id)) || null;
  for (const e of cup.drainEvents()) {
    switch (e.type) {
      case 'vs': showVs(e); break;
      case 'bracket': banner(e.size === 2 ? '決賽！' : e.size <= 4 ? '準決賽！' : `第 ${e.level} 輪`); break;
      case 'matchStart':
        $('fight-vs').classList.add('hidden');
        $('fight-hud').classList.remove('off');
        hpShown.clear();
        break;
      case 'round':
        bigText(e.final ? 'FINAL ROUND' : `ROUND ${e.n}`, 'go small fight-round');
        tone(330, 0.3, { type: 'triangle', vol: 0.1 });
        room.broadcast({ t: 'fx', k: 'round', n: e.n });
        break;
      case 'fight':
        bigText('FIGHT!', 'go fight-go');
        sfx.go();
        break;
      case 'hit': {
        const v = fOf(e.id), a = fOf(e.by);
        const sup = e.kind === 'super';
        const big = e.dmg >= 8 || sup;
        const heavy = e.heavy || e.kd || sup;
        const power = clampN((e.dmg || 4) / 8, 0.5, sup ? 2.4 : 1.9);
        // 衝擊爆點（攻擊方的代表色）＋火花；重擊加集中線、鏡頭推近
        addImpact(sx(e.x), sy(e.y), { power, dir: e.dir || 1, color: sup ? '#ffcf33' : (a && a.color) || '#fff3c4' });
        fx.sparks(sx(e.x), sy(e.y), { n: 8 + Math.round(e.dmg * 1.5), color: sup ? '#ffcf33' : '#fff3c4', speed: 260 + e.dmg * 30 });
        if (big) fx.pop(sx(e.x), sy(e.y) - 20, HIT_WORDS[(Math.random() * HIT_WORDS.length) | 0], { r: 30 + e.dmg, dy: -60 });
        fx.shake(Math.min(18, 2 + e.dmg * (heavy ? 1.2 : 0.8)), heavy ? 0.26 : 0.16);
        if (heavy) {
          camPunch(sup ? 1.12 : e.kd ? 1.09 : 1.06, sup ? 0.42 : 0.32, sx(e.x) - camX, sy(e.y));
          addFocus(sx(e.x) - camX, sy(e.y), { power: sup ? 1 : 0.7, life: sup ? 0.4 : 0.28 });
          flash = Math.max(flash, sup ? 0.55 : 0.25);
        }
        tone(90 + Math.random() * 40, 0.1, { type: 'square', vol: Math.min(0.16, 0.05 + e.dmg * 0.01), slide: 0.4 });
        if (v && !v.bot) room.sendTo(v.id, { t: 'fx', k: 'hit', d: Math.round(e.dmg) });
        if (a && v && Math.random() < 0.08) quips.say(v.id, v.chara, 'hit', { chance: 1 });
        break;
      }
      case 'block':
        addImpact(sx(e.x), sy(e.y), { kind: 'block', dir: e.dir || 1 });
        fx.sparks(sx(e.x), sy(e.y), { n: 6, color: '#7fe8ff', speed: 200 });
        tone(600, 0.05, { type: 'triangle', vol: 0.05 });
        break;
      case 'armor':
        fx.ring(sx(e.x), sy(e.y), { r0: 20, r1: 110, color: '#ffcf33', w: 6, life: 0.3 });
        fx.float(sx(e.x), sy(e.y) - 60, '霸體！', { color: '#ffcf33', size: 26 });
        break;
      case 'throw': {
        fx.pop(sx(e.x), sy(160), 'THROW!', { r: 40, fill: '#fbf1d8', color: '#1b1a1f' });
        sfx.whoosh();
        break;
      }
      case 'clash':
        fx.sparks(sx(e.x), sy(e.y + 150), { n: 26, color: '#ffffff', speed: 420 });
        fx.pop(sx(e.x), sy(e.y + 150) - 30, 'CLASH!', { r: 36, fill: '#7fe8ff', color: '#1b1a1f' });
        tone(1200, 0.12, { type: 'square', vol: 0.08, slide: 0.5 });
        break;
      case 'wall':
        fx.debris(e.side < 0 ? 40 : STAGE_W - 40, sy(e.y), { n: 10, colors: ['#9aa3b0', '#5a6270'] });
        fx.shake(12, 0.3);
        sfx.bump();
        break;
      case 'land':
        fx.dust(sx(e.x), GROUND, { n: e.hard ? 14 : 5, spread: e.hard ? 70 : 30, color: '#cfd6e0' });
        if (e.hard) fx.shake(8, 0.25);
        break;
      case 'jump': {
        const f = fOf(e.id);
        if (f) fx.dust(sx(f.x), GROUND, { n: 4, spread: 26, color: '#cfd6e0' });
        break;
      }
      case 'special': {
        const f = fOf(e.id);
        if (f) addCallout(sx(f.x), GROUND - f.y - 400, e.name + '！', { color: f.color || '#e23a2c' });
        tone(440, 0.12, { type: 'triangle', vol: 0.07, slide: 1.5 });
        break;
      }
      case 'super': {
        const f = fOf(e.id);
        if (f) {
          showCut(f, e.name);
          // 必殺暫停時：鏡頭推近出招的那台、集中線
          camPunch(1.16, 0.95, sx(f.x) - camX, GROUND - f.y - 170);
          addFocus(sx(f.x) - camX, GROUND - f.y - 170, { power: 1.2, life: 0.75 });
        }
        flash = 0.8;
        tone(220, 0.6, { type: 'sawtooth', vol: 0.12, slide: 3 });
        if (f && !f.bot) room.sendTo(f.id, { t: 'fx', k: 'super', n: e.name });
        if (f && Math.random() < 0.5) quips.say(f.id, f.chara, 'special', { chance: 1 });
        break;
      }
      case 'shot': sfx.shot(); break;
      case 'sleep': {
        const f = fOf(e.id);
        fx.float(sx(e.x), GROUND - 360, '麻痺！', { color: '#b9f0ff', size: 32 });
        if (f && !f.bot) room.sendTo(f.id, { t: 'fx', k: 'sleep' });
        break;
      }
      case 'combo': {
        const f = fOf(e.id);
        if (f && e.n >= 2) showCombo(f, e.n, e.dmg);
        break;
      }
      case 'ko': {
        const a = fOf(e.id);
        bigText(e.perfect ? 'PERFECT!' : 'K.O.', 'go fight-ko');
        slow = e.last ? 1.6 : 1.0;
        flash = 1;
        fx.shake(18, 0.5);
        camPunch(1.14, slow + 0.4, sx(e.x) - camX, sy(e.y));
        addFocus(sx(e.x) - camX, sy(e.y), { power: 1.2, life: 0.9 });
        addImpact(sx(e.x), sy(e.y), { power: 2.5, dir: e.dir || 1, color: '#ffcf33' });
        fx.sparks(sx(e.x), sy(e.y), { n: 40, color: '#ffcf33', speed: 520 });
        tone(70, 0.8, { type: 'sawtooth', vol: 0.16, slide: 0.3 });
        if (a) quips.say(a.id, a.chara, 'ko', { chance: 1 });
        break;
      }
      case 'timeup': bigText('TIME UP', 'go small fight-round'); sfx.count(); break;
      case 'roundEnd': {
        const w = fOf(e.id);
        if (w) toast(`${w.name} 拿下第 ${e.n} 局`, w.color);
        else toast('平手！這局兩邊都不算', '#fff');
        break;
      }
      case 'matchEnd': {
        const w = fOf(e.id);
        if (w) {
          banner(`${w.name} 獲勝！`, 'finish');
          sfx.lap();
          quips.say(w.id, w.chara, 'win', { chance: 1 });
          for (const f of F.f) if (!f.bot) room.sendTo(f.id, { t: 'fx', k: 'mres', win: f.id === w.id ? 1 : 0 });
        }
        break;
      }
      case 'cupMatch': {
        const w = byId(e.winner), l = byId(e.loser);
        if (cup.mode === 'cup' && cup.state !== 'done') toast(`${w.name} 晉級！${l.name} 淘汰`, w.color);
        else if (cup.mode === 'king' && w.streak >= 2) toast(`${w.name} ${w.streak} 連勝！`, w.color);
        break;
      }
      case 'cupDone':
        $('end-btn').classList.add('hidden');
        sfx.finish();
        setTimeout(showResults, 1500);
        break;
      default: break;
    }
  }
}

function showResults() {
  if (!S.cup || S.phase !== 'play') return;
  S.phase = 'results';
  hideOverlays();
  const list = giveAwards('fight', S.cup.results());
  S.results = list;
  room.broadcast({ t: 'res', list });
  room.refreshLobby();
  $('results-title').textContent = S.cup.mode === 'cup' ? '機甲冠軍' : '擂台王';
  showPodium(list, {
    sub: (r) => `${r.wins} 勝 ${r.losses} 敗・${ROBOTS[r.mech].type}`,
    tail: (r) => `${r.wins} 勝`,
    note: (r) => `傷害 ${r.dmg}・最長連段 ${r.combo}・必殺 ${r.supers} 次${r.best >= 2 ? `・最多 ${r.best} 連勝` : ''}`,
  });
  $('results').classList.remove('hidden');
  requestAnimationFrame(startConfetti);
}

// ── 畫面 ─────────────────────────────────────────────

const canvas = $('game');
const ctx = canvas.getContext('2d');
const post = attachPost(canvas, { look: 'night' });   // 後製光影（WebGL；不支援或太慢會自己關）
let view = null;

function resize() {
  if (!S.cup) return;
  view = fitWorld(canvas, VIEW_W, VIEW_H);
}
window.addEventListener('resize', () => { if (S.cup) resize(); });

// 等著上場的同事：站在後面當觀眾
function crowdOf(cup) {
  const F = cup.fight;
  const busy = new Set(F ? F.f.map((f) => f.id) : cup.next ? [cup.next.a, cup.next.b] : []);
  return cup.players.filter((p) => !busy.has(p.id)).map((p) => ({ chara: p.chara, color: p.color }));
}

function render(now, dt) {
  const cup = S.cup;
  const t = now / 1000;
  const F = cup.fight || lastFight;
  if (cup.fight) lastFight = cup.fight;
  fx.update(dt);
  quips.update(dt);
  updateImpacts(dt);
  // 鏡頭推近：很快推上去，再慢慢退回來
  // 必殺暫停的時候停在最近的位置，暫停結束才退
  cam.age = F && F.freeze > 0 ? Math.min(cam.age + dt, cam.dur * 0.12) : cam.age + dt;
  const ck = cam.dur > 0 ? Math.min(1, cam.age / cam.dur) : 1;
  const env = ck < 0.12 ? ck / 0.12 : 1 - ease01((ck - 0.12) / 0.88);
  cam.z = 1 + (cam.kick - 1) * Math.max(0, env);
  // 鏡頭：兩台的中間
  if (F) {
    const [a, b] = F.f;
    const want = Math.max(0, Math.min(STAGE_W - VIEW_W, (a.x + b.x) / 2 - VIEW_W / 2));
    camX += (want - camX) * Math.min(1, dt * 6);
  }
  const [ox, oy] = fx.shakeOffset();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0d0f16';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const mm = [...view.m];
  mm[4] += ox * view.dpr; mm[5] += oy * view.dpr;
  ctx.setTransform(...mm);
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, VIEW_W, VIEW_H); ctx.clip();
  if (cam.z > 1.001) {
    const fxp = clampN(cam.fx, 0, VIEW_W), fyp = clampN(cam.fy, 0, VIEW_H);
    ctx.translate(fxp, fyp); ctx.scale(cam.z, cam.z); ctx.translate(-fxp, -fyp);
  }
  const stage = cup.stage.id;
  const cheer = F && (F.state === 'ko' || F.freeze > 0) ? 1 : 0;
  drawStage(ctx, stage, camX, t, { crowd: crowdOf(cup), cheer });
  if (F) {
    // 拿遙控器的同事：站在兩邊，跟著自己的機器人一起緊張
    for (const f of F.f) {
      const hurt = f.st === 'hitstun' || f.st === 'fall' || f.st === 'down' || f.st === 'thrown' || f.st === 'sleep';
      const state = f.st === 'win' ? 'win' : f.st === 'lose' || (f.hp <= 0 && (f.st === 'down' || f.st === 'ko')) ? 'lose' : hurt ? 'hit' : 'idle';
      drawPilot(ctx, f, f.side ? VIEW_W - 120 : 120, GROUND - 46, t, { state, t: f.t / FPS });
    }
    ctx.save();
    ctx.translate(-camX, 0);
    fx.drawGround(ctx);
    for (const f of F.f) drawShadow(ctx, f.x, f.y, f.M.id === 'tank' ? 130 : 110);
    // 正在出招的畫在前面
    const order = [...F.f].sort((p, q) => (p.st === 'attack' ? 1 : 0) - (q.st === 'attack' ? 1 : 0));
    const tops = new Map();
    for (const f of order) {
      const x = f.x, y = GROUND - f.y;
      // 殘影：技、必殺、重踢出招和衝刺時，身後拖著兩三個玩家顏色的影子
      const tr = trails.get(f.id) || [];
      tr.unshift({ x, y });
      if (tr.length > 10) tr.length = 10;
      trails.set(f.id, tr);
      const fast = (f.st === 'attack' && f.m && (f.mkind === 'special' || f.mkind === 'super' || f.m.name === '重踢')) || f.st === 'dash' || f.st === 'backdash';
      if (fast) {
        for (const [j, a] of [[3, 0.32], [6, 0.2], [9, 0.1]]) {
          const q = tr[Math.min(j, tr.length - 1)];
          if (q && Math.abs(q.x - x) + Math.abs(q.y - y) > 6) drawMech(ctx, f, q.x, q.y, t, { ghost: f.color, alpha: a });
        }
      }
      // 打中的瞬間（停頓）：被打的那台原地抖
      const hurt = f.st === 'hitstun' || f.st === 'fall' || f.st === 'ko' || f.st === 'blockstun' || f.st === 'sleep';
      const jx = F.stop > 0 && hurt ? (F.frame % 2 ? 7 : -7) : 0;
      const r = drawMech(ctx, f, x, y, t, { jx });
      tops.set(f.id, r.top);
      drawCharge(ctx, f, x, y, t);
      drawMoveFx(ctx, f, x, y, t);
      drawGuard(ctx, f, x, y);
      if (f.st === 'sleep') drawSleep(ctx, x, y, t);
      // 被打得往後滑：腳底揚起灰塵
      if ((f.push && f.y <= 0) || (f.st === 'down' && f.t < 6)) {
        const last = dustAt.get(f.id) || 0;
        if (now - last > 60) { dustAt.set(f.id, now); fx.dust(x, GROUND, { n: 3, spread: 24, color: '#cfd6e0' }); }
      }
    }
    for (const p of F.projs) drawProj(ctx, p, t);
    drawImpacts(ctx);
    for (const f of F.f) drawPilotTag(ctx, f, f.x, Math.max(70, (tops.get(f.id) ?? GROUND - 330) - 34));
    fx.drawAir(ctx);
    ctx.restore();
    quips.draw(ctx, (id) => {
      const f = F.byId(id);
      if (!f) return null;
      return { x: f.x - camX, y: Math.max(140, (tops.get(id) ?? GROUND - 330) - 80) };
    }, { size: 22, bounds: { w: VIEW_W, h: VIEW_H } });
    // 必殺技暫停：畫面變暗（四周更暗），只留出招的那台亮著
    if (F.freeze > 0) {
      const f = F.f.find((q) => q.m && q.m === q.M.super);
      const cx = f ? f.x - camX : VIEW_W / 2, cy = f ? GROUND - f.y - 170 : VIEW_H / 2;
      const g = ctx.createRadialGradient(cx, cy, 120, cx, cy, VIEW_W * 0.75);
      g.addColorStop(0, 'rgba(10,12,30,0.25)'); g.addColorStop(1, 'rgba(10,12,30,0.72)');
      ctx.fillStyle = g;
      ctx.fillRect(-VIEW_W, -VIEW_H, VIEW_W * 3, VIEW_H * 3);
      if (f) { ctx.save(); ctx.translate(-camX, 0); drawCharge(ctx, f, f.x, GROUND - f.y, t); drawMech(ctx, f, f.x, GROUND - f.y, t); ctx.restore(); }
    }
    drawFocusLines(ctx, t);
  }
  drawStageFront(ctx, stage, t);
  ctx.restore();
  if (flash > 0) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = `rgba(255,250,230,${flash * 0.4})`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    flash = Math.max(0, flash - dt * 3);
  }
  post?.render(now);
}

// ── HUD（DOM）──────────────────────────────────────────
let hudAt = 0;
function updateHud(now) {
  if (now - hudAt < 50) return;
  const dt = (now - hudAt) / 1000;
  hudAt = now;
  const cup = S.cup;
  renderQueue(cup);
  const F = cup.fight;
  if (!F) return;
  F.f.forEach((f, i) => {
    const el = $(i ? 'fh-r' : 'fh-l');
    if (el.dataset.id !== f.id) {
      el.dataset.id = f.id;
      el.style.setProperty('--pc', f.color);
      el.querySelector('.fh-face').innerHTML = charaImg(f.chara, 'face');
      el.querySelector('.fh-name b').textContent = f.name;
      el.querySelector('.fh-mech').textContent = `${f.M.mech}・${f.M.type}`;
      hpShown.set(f.id, 1);
    }
    const k = Math.max(0, f.hp / f.maxHp);
    let red = hpShown.get(f.id) ?? 1;
    red = red > k ? Math.max(k, red - dt * (F.f.some((q) => q.combo) ? 0 : 0.6)) : k;
    hpShown.set(f.id, red);
    el.querySelector('.fh-hp').style.width = `${k * 100}%`;
    el.querySelector('.fh-red').style.width = `${red * 100}%`;
    el.classList.toggle('low', k < 0.3);
    el.querySelector('.fh-wins').innerHTML = Array.from({ length: F.need }, (_, j) => `<i class="${j < f.wins ? 'on' : ''}"></i>`).join('');
    const g = f.gauge / FIGHT.superCost;
    const stocks = Math.floor(g);
    el.querySelector('.fh-gauge i').style.width = `${(stocks >= 2 ? 1 : g - stocks) * 100}%`;
    el.querySelector('.fh-gauge b').textContent = stocks ? `×${stocks}` : '';
    el.querySelector('.fh-gauge').classList.toggle('ready', stocks > 0);
  });
  $('fh-time').textContent = String(Math.max(0, Math.ceil(F.left / FPS)));
  $('fh-time').classList.toggle('hurry', F.left < 10 * FPS && F.state === 'fight');
  $('fh-round').textContent = `ROUND ${F.round}`;
}

// 下面一排：淘汰賽的對戰表／擂台賽的排隊
let queueKey = '';
function renderQueue(cup) {
  const el = $('fight-queue');
  if (cup.players.length <= 2) { el.innerHTML = ''; return; }
  const face = (p, cls = '') => `<span class="fq-p ${cls}${p.alive === false ? ' out' : ''}" style="--pc:${p.color}">${charaImg(p.chara, 'face')}<b>${esc(p.name)}</b></span>`;
  let html = '', key = '';
  if (cup.mode === 'cup') {
    const br = cup.bracket;
    key = `c${br.level}:${br.idx}:${br.pairs.map((d) => d.winner).join()}`;
    html = `<span class="fq-title">${cup.stageLabel()}</span>` + br.pairs.map((d, i) => `<span class="fq-pair${i === br.idx ? ' now' : ''}${d.winner ? ' done' : ''}">${face(byId(d.a), d.winner === d.a ? 'win' : '')}<i>VS</i>${face(byId(d.b), d.winner === d.b ? 'win' : '')}</span>`).join('')
      + (br.bye ? `<span class="fq-pair bye">${face(byId(br.bye))}<i>輪空</i></span>` : '');
  } else {
    key = `k${cup.played}:${cup.queue.join()}`;
    const champ = byId(cup.queue[0]);
    html = `<span class="fq-title">擂台 第 ${Math.min(cup.played + 1, cup.total)}／${cup.total} 場</span>`
      + `<span class="fq-pair now">${face(champ, 'win')}<i>👑 ${champ.streak} 連勝</i></span>`
      + `<span class="fq-line">排隊：</span>` + cup.queue.slice(1).map((id) => face(byId(id))).join('');
  }
  if (key === queueKey) return;
  queueKey = key;
  el.innerHTML = html;
}

// ── 給手機的狀態 ───────────────────────────────────────
let statusAt = 0;
function sendStatus(now) {
  if (now - statusAt < 120) return;
  statusAt = now;
  const cup = S.cup;
  const F = cup.fight;
  const ph = cup.state === 'done' ? 'done' : cup.state === 'vs' ? 'vs' : F ? F.state : 'vs';
  const nextOf = (id) => {
    if (cup.mode === 'king') { const i = cup.queue.indexOf(id); return i <= 1 ? 0 : i - 1; }
    const br = cup.bracket;
    const i = br.pairs.findIndex((d) => !d.winner && (d.a === id || d.b === id));
    return i < 0 ? -1 : i - br.idx;
  };
  for (const p of cup.players) {
    if (p.bot) continue;
    const f = F && F.byId(p.id);
    const o = f && F.other(f);
    const base = { t: 'st', g: 'fight', ph, md: cup.mode, mech: p.mech, paint: p.paint, w: p.wins, l: p.losses, al: p.alive ? 1 : 0 };
    if (f) {
      room.sendTo(p.id, {
        ...base, in: 1, side: f.side, hp: Math.round((f.hp / f.maxHp) * 100), ohp: Math.round((o.hp / o.maxHp) * 100),
        ga: Math.round(f.gauge), gm: FIGHT.gaugeMax, gc: FIGHT.superCost, rw: f.wins, ow: o.wins, need: F.need, rd: F.round,
        tl: Math.ceil(F.left / FPS), op: o.name, oc: o.color, om: o.M.mech, sl: f.st === 'sleep' ? 1 : 0, cb: f.combo || 0,
        far: Math.abs(f.x - o.x) >= FIGHT.rangedDist ? 1 : 0,
      });
    } else {
      const nx = cup.next && (cup.next.a === p.id || cup.next.b === p.id) ? 1 : 0;
      const vsOp = nx ? byId(cup.next.a === p.id ? cup.next.b : cup.next.a) : null;
      room.sendTo(p.id, { ...base, in: 0, nx, q: nextOf(p.id), op: vsOp ? vsOp.name : '', st: cup.stageLabel ? cup.stageLabel() : '' });
    }
  }
}

runLoop({
  active: () => (S.phase === 'play' || S.phase === 'results') && S.cup && view,
  step: (dt) => {
    if (S.phase !== 'play') return;
    // K.O. 慢動作
    if (slow > 0) { slow -= dt; S.cup.step(dt * 0.3); } else S.cup.step(dt);
  },
  frame: (dt, now) => {
    if (S.phase === 'play') { handleEvents(); sendStatus(now); }
    render(now, dt);
    updateHud(now);
  },
});

// 測試用
window.__fight = { get cup() { return S.cup; }, get camX() { return camX; } };
