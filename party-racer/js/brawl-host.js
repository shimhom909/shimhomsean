// 彩彈大亂鬥的主機畫面：等候室（共用的 room.js）、比賽畫面、結果頒獎台。

import { savedOk } from './office.js';
import { ARENAS, ARENA_W, ARENA_H, BRAWL, SP, MODES, Match, arenaById, weaponById, POWERS, specialOf } from './brawl.js';
import { assignTeams, TEAMS } from './teams.js';
import { attachPost } from './post.js';
import { FX, Ambient } from './fx.js';
import { Quips } from './quips.js';
import { KO_GAGS } from './gags.js';
import { giveAwards, awardHTML } from './awards.js';
import { playMove, markAttack } from './moves.js';
import { brawlBotInput } from './brawl-ai.js';
import {
  drawArena, drawArenaOverlay, drawArenaThumb, splat, drawFighter, drawFighterTag, drawBullet, drawPower,
  makeShadeLayer, makeObstacleSprite, crateStage, drawCrateShadow, drawPools, drawPads, drawLighting,
  drawDowned, DOWN_TIME, drawZen, drawLob,
  drawBossCone, drawBoss, drawChicken, drawBananas, drawMoyuStamp,
  drawInk, drawBounty, drawHitArc,
} from './brawl-render.js';
import { charaImg, charaCard } from './characters.js';
import { sfx } from './audio.js';
import { createRoom, esc, show } from './room.js';
import { toast, bigText, banner, resetHud, startConfetti, fmtClock } from './hud.js';
import { preloadAnims } from './sprites.js';

preloadAnims();   // 角色走路、被打的動畫圖先載好

const $ = (id) => document.getElementById(id);
const STEP = 1 / 60;
const TIMES = [1, 2, 3, 5];          // 比賽時間選項（分鐘）

const G = { arenaId: ARENAS[0].id, minutes: 2, gags: true, mode: 'ffa' };
const turfMode = () => G.mode === 'turf';

// 塗地模式的分隊：主機點頭像或玩家在手機上選的隊（id → 'red' | 'blue'），沒選的自動平均分
const PICKS = new Map();
function lobbyTeams() {
  return assignTeams([...room.humans().filter((p) => p.connected), ...S.bots], PICKS);
}
function pickTeam(id, t) {
  if (S.phase === 'play' || !turfMode() || (t !== 'red' && t !== 'blue')) return;
  PICKS.set(id, t);
  room.refreshLobby();
}


const room = createRoom({
  game: 'brawl',
  storageKey: 'pr-brawl',
  loadSettings(saved) {
    if (savedOk(saved) && ARENAS.some((a) => a.id === saved.arena)) G.arenaId = saved.arena;
    if (TIMES.includes(saved.minutes)) G.minutes = saved.minutes;
    if (typeof saved.gags === 'boolean') G.gags = saved.gags;
    if (MODES.some((m) => m.id === saved.mode)) G.mode = saved.mode;
  },
  saveSettings: () => ({ arena: G.arenaId, minutes: G.minutes, gags: G.gags, mode: G.mode }),
  venue: () => G.arenaId,
  lobbyInfo: () => ({ arena: G.arenaId, minutes: G.minutes, gags: G.gags, mode: G.mode, ...(turfMode() ? { teams: Object.fromEntries(lobbyTeams()) } : {}) }),
  slotSub: (p) => {
    const w = weaponById(p.weapon);
    const t = turfMode() && lobbyTeams().get(p.id);
    return t ? `${TEAMS[t].name} · ${w.name}` : `${w.name} · ${w.type}`;
  },
  slotArt(el, p) {
    if (el.dataset.key !== p.chara) { el.dataset.key = p.chara; el.innerHTML = charaImg(p.chara, 'sprite'); }
  },
  onInput(p, m) {
    p.input = { mx: m.mx, my: m.my, ax: m.ax, ay: m.ay, d: m.d, k: m.k };
    if (S.match) S.match.setInput(p.id, p.input);
  },
  onDrop(p) {
    p.input = { mx: 0, my: 0, ax: 0, ay: 0, d: 0, k: 0 };
    if (S.match) S.match.setInput(p.id, p.input);
  },
  onTeam(p, m) { pickTeam(p.id, m.v); },
  onReady: setupLobbyExtras,
  afterRefresh: refreshSettingsUI,
  start: startMatch,
});
const S = room.S;
S.match = null;

// ── 等候室：場地與時間 ───────────────────────────────

function setupLobbyExtras() {
  const list = $('track-list');
  list.innerHTML = '';
  for (const a of ARENAS) {
    const b = document.createElement('button');
    b.className = 'track-card';
    b.dataset.id = a.id;
    b.title = a.desc;
    b.innerHTML = `<canvas></canvas><div class="track-name">${esc(a.name)}</div>`;
    b.onclick = () => { G.arenaId = a.id; room.saveSettings(); room.refreshLobby(); };
    list.appendChild(b);
  }
  requestAnimationFrame(() => {
    for (const b of list.children) drawArenaThumb(b.querySelector('canvas'), arenaById(b.dataset.id));
  });
  const tc = $('time-chips');
  tc.innerHTML = '';
  for (const m of TIMES) {
    const c = document.createElement('button');
    c.className = 'chip wide';
    c.dataset.min = m;
    c.textContent = `${m} 分`;
    c.setAttribute('role', 'radio');
    c.onclick = () => { G.minutes = m; room.saveSettings(); room.refreshLobby(); };
    tc.appendChild(c);
  }
  // 玩法：混戰／塗地
  const mc = $('mode-chips');
  mc.innerHTML = '';
  for (const md of MODES) {
    const c = document.createElement('button');
    c.className = 'chip wide';
    c.dataset.mode = md.id;
    c.textContent = md.name;
    c.title = md.desc;
    c.setAttribute('role', 'radio');
    c.onclick = () => { G.mode = md.id; room.saveSettings(); room.refreshLobby(); };
    mc.appendChild(c);
  }
  // 塗地：點隊伍預覽裡的頭像換到另一隊
  $('team-preview').onclick = (e) => {
    const f = e.target.closest('[data-id]');
    if (f) pickTeam(f.dataset.id, lobbyTeams().get(f.dataset.id) === 'red' ? 'blue' : 'red');
  };
  // 搞笑突發事件：老闆巡視、雞亂跑、香蕉皮
  const gc = $('gag-chips');
  gc.innerHTML = '';
  for (const [on, label, tip] of [[true, '開', '老闆巡視、雞亂跑、香蕉皮'], [false, '關', '只打彩彈']]) {
    const c = document.createElement('button');
    c.className = 'chip wide';
    c.dataset.gags = on ? '1' : '0';
    c.textContent = label;
    c.title = tip;
    c.setAttribute('role', 'radio');
    c.onclick = () => { G.gags = on; room.saveSettings(); room.refreshLobby(); };
    gc.appendChild(c);
  }
  $('again-btn').onclick = startMatch;
  $('lobby-btn').onclick = () => { S.match = null; resetHud(); room.backToLobby(); };
  $('end-btn').onclick = () => { if (S.match) S.match.finish(); };
}

function refreshSettingsUI() {
  for (const b of $('track-list').children) b.classList.toggle('selected', b.dataset.id === G.arenaId);
  for (const c of $('time-chips').children) c.classList.toggle('selected', +c.dataset.min === G.minutes);
  for (const c of $('gag-chips').children) c.classList.toggle('selected', (c.dataset.gags === '1') === G.gags);
  for (const c of $('mode-chips').children) c.classList.toggle('selected', c.dataset.mode === G.mode);
  const a = arenaById(G.arenaId);
  const md = MODES.find((x) => x.id === G.mode);
  $('track-info').innerHTML = `<b>${esc(a.name)}</b>　${esc(a.desc)}<br><b>${esc(md.name)}</b>：${esc(md.desc)}`;
  // 塗地：兩隊的預覽（點頭像換隊）
  const tp = $('team-preview');
  tp.classList.toggle('hidden', !turfMode());
  if (turfMode()) {
    const tm = lobbyTeams();
    const all = [...room.humans().filter((p) => p.connected), ...S.bots];
    const side = (t) => all.filter((p) => tm.get(p.id) === t)
      .map((p) => `<button type="button" class="tp-face" data-id="${esc(p.id)}" style="--pc:${p.color}" title="${esc(p.name)}：點一下換隊">${charaImg(p.chara, 'face')}</button>`).join('');
    const nr = all.filter((p) => tm.get(p.id) === 'red').length, nb = all.length - nr;
    tp.innerHTML = `<div class="tp red"><b>紅隊 ${nr}</b>${side('red')}</div><i>VS</i><div class="tp blue"><b>藍隊 ${nb}</b>${side('blue')}</div><p class="tp-hint">點頭像可以換隊，玩家也能在手機上自己換</p>`;
  }
}

// ── 比賽 ─────────────────────────────────────────────

const flash = new Map();       // 被打中時閃白→打人者的顏色 { t, color }
const hurt = new Map();        // 受擊後仰 { at, a, dmg }
const stains = new Map();      // 身上沾到的漆
const quips = new Quips();     // 角色吐槽泡泡
const downs = [];              // 被擊倒、躺在地上的角色
const fx = new FX();
let ambient = null;
const KO_WORDS = ['K.O.!', 'SPLAT!', 'POW!', '中彈！'];
const feed = [];               // 擊倒訊息
let lastTenShown = false;
let clock = 0;                 // 畫面時間（比賽停格時也會走）
let freeze = 0;                // 擊倒瞬間停格
let slow = { t: 0, k: 1 };     // 慢動作
let cam = null;                // 鏡頭拉近 { x, y, z, t, dur }
let bountySaidAt = -99;        // 上次播報懸賞的時間（換人太頻繁就不每次都講）
let finalShown = false;        // 最後一擊的特寫只演一次
const AMBIENT_OF = { office: ['petals', 0], ruins: ['sand', 0.35], jungle: ['leaves', 0.9] };
const BG_OF = { office: '#6c7894', ruins: '#5e5446', jungle: '#1d3a22' };

function startMatch() {
  room.keepAwake();
  const entries = room.entries();
  if (!entries.length) return;
  S.match = new Match(arenaById(G.arenaId), entries, G.minutes * 60, {
    botInput: brawlBotInput, gags: G.gags, mode: G.mode, teams: turfMode() ? assignTeams(entries, PICKS) : null,
  });
  S.racers = entries.filter((e) => !e.bot).map((e) => e.id);
  S.results = null;
  S.phase = 'play';
  flash.clear(); hurt.clear(); stains.clear(); downs.length = 0;
  freeze = 0; slow = { t: 0, k: 1 }; cam = null;
  fx.clear();
  quips.clear();
  const [amb, dens] = AMBIENT_OF[S.match.arena.theme] || AMBIENT_OF.office;
  ambient = new Ambient(amb, { alpha: 0.85, density: dens });
  feed.length = 0;
  $('hud-feed').innerHTML = '';
  lastTenShown = false;
  bountySaidAt = -99;
  finalShown = false;
  $('hud-turf').classList.toggle('hidden', !S.match.turf);
  $('results-title').textContent = '比賽結果';
  rankRows.clear();
  $('hud-standings').innerHTML = '';
  resetHud();
  $('end-btn').classList.remove('hidden');
  show('h-race');
  resize();
  post?.setLook(LOOK_OF[S.match.arena.theme] || 'sunny');
  room.refreshLobby();
}

let shotSfxAt = 0;
const moveAt = new Map();          // 每個人上次放出招特效的時間
const paintCtx = () => paint.getContext('2d');

// 身上沾到漆：wu 是從畫面看的左右位置（0 左、1 右），畫的時候再依面向換算
function addStain(id, color, a) {
  const list = stains.get(id) || [];
  const side = -Math.cos(a || 0);
  list.push({ wu: 0.5 + side * 0.2 + (Math.random() - 0.5) * 0.22, v: 0.32 + Math.random() * 0.5, r: 0.07 + Math.random() * 0.06, color, seed: Math.floor(Math.random() * 1e6) });
  while (list.length > 9) list.shift();
  stains.set(id, list);
}

// 必殺技登場：畫面下方滑過一條角色插圖＋招式名（半透明、不擋畫面）
function cutIn(p, sp) {
  const box = $('h-race');
  const el = document.createElement('div');
  el.className = 'sp-cut';
  el.style.setProperty('--pc', p.color);
  el.innerHTML = `<span class="sp-art">${charaImg(p.chara, 'hold')}</span><span class="sp-txt"><small>${esc(p.name)}</small><b>${esc(sp.name)}</b></span>`;
  box.appendChild(el);
  setTimeout(() => el.remove(), 1500);
}

function zoomTo(x, y, z = 1.1, dur = 0.8) {
  cam = { x, y, z, t: 0, dur };
}

function handleEvents() {
  const m = S.match;
  const byId = (id) => m.players.find((p) => p.id === id);
  for (const e of m.drainEvents()) {
    switch (e.type) {
      case 'count':
        bigText(String(e.n), 'c' + e.n); sfx.count();
        room.broadcast({ t: 'fx', k: 'count', n: e.n });
        break;
      case 'go':
        bigText('開打！', 'go'); sfx.go();
        room.broadcast({ t: 'fx', k: 'go' });
        quips.opening(m.players, 2);
        break;
      case 'shot': {
        const now = performance.now();
        if (now - shotSfxAt > 90) { shotSfxAt = now; sfx.shot(); }
        // 開槍＝出招：每個人隔一段時間放一次自己的出招特效（不然連射會滿畫面都是）
        const p = byId(e.id);
        if (p && now - (moveAt.get(p.id) || -1e9) > 1300) {
          moveAt.set(p.id, now);
          markAttack('brawl' + p.id);
          playMove(fx, p.chara, p.x + Math.cos(p.aim) * 26, p.y - 10 + Math.sin(p.aim) * 26, p.aim, { scale: 1.15 });
        }
        break;
      }
      case 'splat':
        if (e.zen) { fx.sparks(e.x, e.y, { n: 2, color: '#ffd86b', speed: 90, life: 0.25 }); break; }
        // 塗地模式：地上只畫規則算出來的漆（ink），看到的就是實際塗到的
        if (!m.turf) splat(paintCtx(), e.x, e.y, e.color, e.size, Math.random, e.a);
        break;
      case 'ink':
        drawInk(paintCtx(), e.x, e.y, e.r, e.team);
        break;
      case 'hit': {
        const by = byId(e.by);
        flash.set(e.id, { t: 0.18, color: by ? by.color : '#fff' });
        hurt.set(e.id, { at: clock, a: e.a, dmg: e.dmg, from: by && e.a != null ? e.a + Math.PI : null, color: by ? by.color : '#e23a2c' });
        if (by) addStain(e.id, by.color, e.a);
        if (e.x != null) fx.sparks(e.x, e.y - 20, { n: e.dmg > 30 ? 9 : 4, color: by ? by.color : '#ffd54f', dir: e.a, arc: 1.4, speed: 260, life: 0.3 });
        if (e.dmg > 30) { fx.float(e.x, e.y - 76, '-' + e.dmg, { size: 24, color: '#fbf1d8', life: 0.8, rise: 40 }); fx.shake(4, 0.15); }
        { const v = byId(e.id); if (v && v.hp > 0) quips.say(v.id, v.chara, 'hit', { chance: e.dmg > 30 ? 0.35 : 0.08 }); }
        // 手機：被打的那一邊閃紅光（from＝子彈從哪個方向飛來，畫面座標）
        room.sendTo(e.id, { t: 'fx', k: 'hit', dmg: e.dmg, ...(e.a != null && by ? { from: Math.round((e.a + Math.PI) * 100) / 100 } : {}) });
        break;
      }
      case 'dash': {
        const p = byId(e.id);
        if (p) fx.dust(p.x, p.y + 16, { n: 5, color: '#eef0ea', speed: 60, size: 9 });
        break;
      }
      case 'respawn': {
        const p = byId(e.id);
        stains.delete(e.id);
        if (p) { fx.ring(p.x, p.y + 16, { r0: 10, r1: 80, life: 0.5, w: 4, color: p.color, flat: 0.4 }); fx.stars(p.x, p.y - 24, { n: 5, color: '#fbf1d8', speed: 90 }); }
        break;
      }
      case 'bomb': {
        const g = paintCtx();
        if (!m.turf) for (let i = 0; i < 8; i++) { const a = Math.random() * Math.PI * 2, d = Math.random() * e.r * 0.8; splat(g, e.x + Math.cos(a) * d, e.y + Math.sin(a) * d, e.color, 1.2 + Math.random() * 1.6, Math.random, a); }
        fx.ring(e.x, e.y, { r0: 20, r1: e.r, life: 0.45, w: 7, color: e.color, flat: 0.7 });
        fx.ring(e.x, e.y, { r0: 10, r1: e.r * 0.7, life: 0.35, w: 4, flat: 0.7 });
        fx.pop(e.x, e.y, 'BOOM!', { r: 52, fill: '#ffcf33', color: '#e23a2c', life: 0.8, dy: -40 });
        fx.debris(e.x, e.y, { n: 14, colors: [e.color, '#fbf1d8'], speed: 260, up: 320 });
        fx.shake(12, 0.4);
        sfx.bump();
        break;
      }
      case 'special': {
        const p = byId(e.id);
        if (!p) break;
        const sp = specialOf(p.chara);
        cutIn(p, sp);
        quips.say(p.id, p.chara, 'special');
        sfx.whoosh();
        markAttack('brawl' + p.id);
        playMove(fx, p.chara, p.x + Math.cos(e.a) * 30, p.y - 14 + Math.sin(e.a) * 30, e.a, { scale: 1.6 });
        fx.ring(p.x, p.y + 10, { r0: 16, r1: 120, life: 0.5, w: 6, color: sp.color, flat: 0.6 });
        fx.stars(p.x, p.y - 40, { n: 8, color: sp.color, speed: 160 });
        if (e.kind === 'zen') fx.ring(p.x, p.y + 10, { r0: 20, r1: SP.zen.r, life: 0.6, w: 8, color: '#f3c93e', flat: 0.8 });
        if (e.kind === 'pierce') fx.pop(p.x + Math.cos(e.a) * 40, p.y, 'HOME RUN!', { r: 46, fill: '#fbf1d8', color: p.color, life: 0.8, dy: -70 });
        fx.shake(6, 0.2);
        room.sendTo(p.id, { t: 'fx', k: 'special', name: sp.name, me: 1 });
        break;
      }
      case 'nova':
        fx.ring(e.x, e.y, { r0: 20, r1: 150, life: 0.35, w: 5, color: '#f4efe2', flat: 0.7 });
        break;
      case 'sleepBomb': {
        const g = paintCtx();
        if (!m.turf) for (let i = 0; i < 5; i++) { const a = Math.random() * Math.PI * 2, d = Math.random() * e.r * 0.6; splat(g, e.x + Math.cos(a) * d, e.y + Math.sin(a) * d, '#a259ff', 1 + Math.random(), Math.random, a); }
        fx.ring(e.x, e.y, { r0: 20, r1: e.r, life: 0.5, w: 7, color: '#a259ff', flat: 0.75 });
        fx.pop(e.x, e.y, 'Zzz…', { r: 44, fill: '#d9b8ff', color: '#3b2470', life: 0.9, dy: -50 });
        fx.debris(e.x, e.y, { n: 16, colors: ['#fbf8f0', '#e8e0ff'], speed: 220, up: 300, size: 6 });
        fx.shake(8, 0.3);
        sfx.bump();
        break;
      }
      case 'sleep':
        room.sendTo(e.id, { t: 'fx', k: 'sleep' });
        break;
      case 'crate': {
        fx.debris(e.x, e.y, { n: 16, colors: ['#c9965a', '#8a5a2b', '#a8743e'], speed: 240, up: 320, size: 7 });
        fx.dust(e.x, e.y + 10, { n: 8, color: '#e8dcbf', speed: 90, size: 14 });
        fx.pop(e.x, e.y - 20, 'CRACK!', { r: 34, fill: '#c9965a', color: '#fbf1d8', life: 0.6, dy: -40 });
        fx.shake(6, 0.2);
        sfx.bump();
        break;
      }
      case 'crateBack':
        fx.dust(e.x, e.y + 10, { n: 6, color: '#e8dcbf', speed: 50, size: 12 });
        break;
      case 'jump': {
        fx.ring(e.x, e.y + 6, { r0: 10, r1: 60, life: 0.35, w: 5, color: '#ffcf33', flat: 0.55 });
        fx.dust(e.x, e.y + 8, { n: 5, color: '#eef0ea', speed: 80, size: 10 });
        sfx.spin();
        break;
      }
      case 'land': {
        fx.ring(e.x, e.y + 16, { r0: 12, r1: BRAWL.stompR + 20, life: 0.35, w: 5, color: e.color, flat: 0.45 });
        fx.dust(e.x, e.y + 16, { n: 8, color: '#eef0ea', speed: 120, size: 12 });
        fx.shake(5, 0.18);
        break;
      }
      case 'streak': {
        const p = byId(e.id);
        if (!p) break;
        fx.float(p.x, p.y - 130, e.text, { size: 32, color: e.n >= 5 ? '#d9b8ff' : '#ffcf33', life: 1.6, rise: 50 });
        if (e.n >= 3) banner(`${p.name} ${e.text}`, e.n >= 5 ? 'finish' : '');
        room.sendTo(p.id, { t: 'fx', k: 'streak', text: e.text });
        break;
      }
      case 'shutdown': {
        const p = byId(e.id), v = byId(e.victim);
        if (p && v) toast(`${p.name} 終結了 ${v.name} 的 ${e.n} 連殺！`, p.color);
        if (p) fx.float(p.x, p.y - 160, '終結！', { size: 28, color: '#ff8a4c', life: 1.4 });
        break;
      }
      case 'ko': {
        const v = byId(e.id), k = byId(e.by);
        const g = paintCtx();
        if (!m.turf) splat(g, e.x, e.y + 10, e.color, 2.6, Math.random, e.a);
        fx.pop(e.x, e.y, KO_WORDS[Math.floor(Math.random() * KO_WORDS.length)], { r: 40, fill: e.color, color: '#fbf1d8', life: 0.8, dy: -80 });
        fx.debris(e.x, e.y, { n: 10, colors: [e.color, '#fbf1d8'], speed: 200, up: 300 });
        fx.shake(8, 0.25);
        sfx.bump();
        // 倒地的角色（身上的漆也帶著，再多潑兩坨）
        const dir = Math.cos(e.a || 0) >= 0 ? 1 : -1;
        const st = [...(stains.get(e.id) || [])];
        for (let i = 0; i < 3; i++) st.push({ wu: 0.3 + Math.random() * 0.4, v: 0.3 + Math.random() * 0.5, r: 0.12 + Math.random() * 0.06, color: e.color, seed: Math.floor(Math.random() * 1e6) });
        if (k) quips.say(k.id, k.chara, 'ko', { chance: k.streak >= 2 ? 1 : undefined });
        quips.say(v.id, v.chara, 'out');
        downs.push({ id: v.id, gag: KO_GAGS[Math.floor(Math.random() * KO_GAGS.length)], chara: v.chara, x: e.x, y: e.y, a: e.a || 0, paint: e.color, start: clock, stains: st.map((s) => ({ ...s, u: dir < 0 ? 1 - s.wu : s.wu })) });
        stains.delete(e.id);
        hurt.delete(e.id);
        // 打擊感：停格一下；用必殺技、連殺或最後 10 秒的擊倒再加慢動作和鏡頭拉近
        freeze = Math.max(freeze, 0.07);
        const big = (k && k.streak >= 2) || ['homing', 'pierce', 'nova', 'barrage', 'sleep'].includes(e.weapon) || m.timeLeft() <= 10;
        if (big) { slow = { t: 0.45, k: 0.3 }; zoomTo(e.x, e.y, 1.12, 0.9); freeze = 0.1; }
        // 最後一擊（剩 3 秒內）：更慢、拉更近、跳出大字
        if (k && k !== v && m.timeLeft() <= 3 && !finalShown) {
          finalShown = true;
          slow = { t: 1.2, k: 0.18 }; zoomTo(e.x, e.y, 1.32, 2); freeze = 0.14;
          bigText('FINAL K.O.!', 'go');
          fx.ring(e.x, e.y, { r0: 20, r1: 220, life: 0.9, w: 8, color: k.color, flat: 0.6 });
        }
        addFeed(k, v, e);
        if (k) room.sendTo(k.id, { t: 'fx', k: 'ko', name: v.name });
        room.sendTo(v.id, { t: 'fx', k: 'down', name: k ? k.name : '' });
        break;
      }
      // ── 懸賞 ──
      case 'bounty': {
        const p = byId(e.id);
        if (!p) break;
        fx.stars(p.x, p.y - 60, { n: 6, color: '#ffcf33', speed: 120 });
        // 換人太頻繁時，6 秒內只播報一次（加價不播）
        if (!e.up && m.time - bountySaidAt > 6) {
          bountySaidAt = m.time;
          toast(m.turf ? `💰 懸賞 ${p.name}！打倒他就在那裡潑一大灘漆` : `💰 懸賞 ${p.name}！打倒他多拿 ${e.bonus} 分`, '#ffcf33');
          sfx.lap();
        }
        room.sendTo(p.id, { t: 'fx', k: 'bounty', bonus: e.bonus || 0, turf: m.turf ? 1 : 0 });
        break;
      }
      case 'bountyKo': {
        const k = byId(e.id), v = byId(e.victim);
        if (!k || !v) break;
        fx.pop(e.x, e.y - 30, m.turf ? '懸賞達成！' : `懸賞 +${e.bonus}！`, { r: 52, fill: '#ffcf33', color: '#1b1a1f', life: 1.1, dy: -90 });
        fx.confetti(e.x, e.y - 40, { n: 40, colors: ['#ffcf33', '#fbf1d8', k.color], speed: 420, spread: 360, size: 1.2 });
        fx.ring(e.x, e.y, { r0: 20, r1: m.turf ? BRAWL.turfBounty : 160, life: 0.7, w: 8, color: '#ffcf33', flat: 0.6 });
        banner(m.turf ? `${k.name} 打倒懸賞目標 ${v.name}！${TEAMS[k.team].name}潑了一大灘` : `${k.name} 打倒懸賞目標 ${v.name}，多拿 ${e.bonus} 分！`, 'finish');
        // 打倒領先者：慢動作＋拉近
        slow = { t: 0.9, k: 0.22 }; zoomTo(e.x, e.y, 1.25, 1.6); freeze = 0.12;
        sfx.finish();
        room.sendTo(k.id, { t: 'fx', k: 'bountyKo', name: v.name, bonus: e.bonus, turf: m.turf ? 1 : 0 });
        break;
      }
      case 'power': {
        const p = byId(e.id);
        fx.stars(e.x, e.y, { n: 7, color: POWERS[e.kind].color });
        if (e.kind !== 'bomb') fx.float(e.x, e.y - 50, POWERS[e.kind].name, { size: 22, color: '#fbf1d8', life: 1 });
        sfx.lap();
        room.sendTo(e.id, { t: 'fx', k: 'power', kind: e.kind });
        if (p && !p.bot) toast(`${p.name} 撿到 ${POWERS[e.kind].name}！`, p.color);
        if (p) quips.say(p.id, p.chara, 'item');
        break;
      }
      // ── 搞笑突發事件 ──
      case 'boss':
        banner('老闆來巡視了！別站著不動 👀');
        sfx.whoosh();
        room.broadcast({ t: 'fx', k: 'boss' });
        break;
      case 'bossLook':
        fx.pop(e.x + 30, e.y - 150, '嗯？', { r: 26, fill: '#fbf1d8', color: '#1b1a1f', dy: -10, life: 0.7 });
        break;
      case 'caught': {
        const p = byId(e.id);
        fx.pop(e.x, e.y - 70, '摸魚被抓！', { r: 42, fill: '#e23a2c', color: '#fbf1d8', dy: -60, life: 0.9 });
        sfx.bump();
        if (p) {
          quips.say(p.id, p.chara, 'hit', { force: true });
          if (!p.bot) toast(`${p.name} 摸魚被老闆抓到，變慢 3 秒！`, p.color);
          room.sendTo(p.id, { t: 'fx', k: 'moyu' });
        }
        break;
      }
      case 'chickenIn':
        toast('🐔 一隻雞跑進場了！打中牠必殺氣 +35');
        break;
      case 'chicken': {
        const by = byId(e.by);
        fx.debris(e.x, e.y, { n: 16, colors: ['#ffffff', '#f2efe6', '#ffcf33'], speed: 240, up: 280 });
        fx.stars(e.x, e.y - 20, { n: 6, color: '#ffcf33' });
        fx.pop(e.x, e.y - 30, '咕咕咕！', { r: 36, fill: '#fbf1d8', color: '#e23a2c', dy: -60 });
        sfx.pickup();
        if (by) {
          quips.say(by.id, by.chara, 'item', { force: true });
          if (!by.bot) toast(`${by.name} 打中雞！必殺氣 +35`, by.color);
          room.sendTo(by.id, { t: 'fx', k: 'chicken' });
        }
        break;
      }
      case 'banana':
        fx.stars(e.x, e.y, { n: 4, color: '#ffdf4a', speed: 70 });
        break;
      case 'slip': {
        const p = byId(e.id);
        fx.pop(e.x, e.y - 50, '滑～！', { r: 32, fill: '#ffdf4a', color: '#1b1a1f', dy: -50 });
        fx.stars(e.x, e.y - 30, { n: 5, color: '#ffdf4a', speed: 120 });
        sfx.whoosh();
        if (p) {
          quips.say(p.id, p.chara, 'hit', { force: true });
          room.sendTo(p.id, { t: 'fx', k: 'slip' });
        }
        break;
      }
      case 'done': {
        $('end-btn').classList.add('hidden');
        sfx.finish();
        if (m.turf) {
          const c = m.coverage(), w = m.winner();
          const pct = (v) => `${(v * 100).toFixed(1)}%`;
          banner(w ? `${TEAMS[w].name}獲勝！ ${pct(c.red)} : ${pct(c.blue)}` : `平手！ ${pct(c.red)} : ${pct(c.blue)}`, 'finish');
          const star = w && m.players.filter((p) => p.team === w).sort((a, b) => b.painted - a.painted)[0];
          if (star) quips.say(star.id, star.chara, 'win', { force: true });
        } else {
          banner('時間到！', 'finish');
          const w = m.standings()[0];
          if (w) {
            quips.say(w.id, w.chara, 'win', { force: true });
            // 結束時鏡頭拉到第一名身上
            if (w.alive) { zoomTo(w.x, w.y, 1.22, 1.6); fx.stars(w.x, w.y - 70, { n: 10, color: '#ffcf33', speed: 180 }); }
          }
        }
        setTimeout(showResults, 1600);
        break;
      }
      default:
        break;
    }
  }
  if (!lastTenShown && m.state === 'running' && m.timeLeft() <= 10) {
    lastTenShown = true;
    banner('最後 10 秒！');
  }
}

// 擊倒訊息用什麼打的：武器、必殺技
const FEED_ICON = { blaster: '🔫', shotgun: '💥', sniper: '🎯', homing: '🚀', barrage: '🔥', pierce: '⚾', nova: '🌀', sleep: '💤' };
function addFeed(k, v, e = {}) {
  const el = document.createElement('div');
  el.className = 'feed-row';
  const tag = e.bounty ? '<span class="feed-tag">💰懸賞</span>' : '';
  el.innerHTML = k && k !== v
    ? `<span class="feed-face" style="--pc:${k.color}">${charaImg(k.chara, 'face')}</span><b style="color:${k.color}">${esc(k.name)}</b><span class="feed-hit">${FEED_ICON[e.weapon] || '💥'}</span><span class="feed-face" style="--pc:${v.color}">${charaImg(v.chara, 'face')}</span><b style="color:${v.color}">${esc(v.name)}</b>${tag}`
    : `<b style="color:${v.color}">${esc(v.name)}</b> 被擊倒`;
  const box = $('hud-feed');
  box.prepend(el);
  while (box.children.length > 3) box.lastChild.remove();
  setTimeout(() => el.remove(), 5000);
}

function showResults() {
  if (!S.match || S.phase !== 'play') return;
  S.phase = 'results';
  const list = giveAwards('brawl', S.match.results());
  S.results = list;
  room.broadcast({ t: 'res', list });
  room.refreshLobby();
  if (S.match.turf) { showTurfResults(list); return; }
  const pod = $('podium');
  pod.innerHTML = '';
  for (const place of [2, 1, 3]) {
    const r = list[place - 1];
    if (!r) continue;
    const el = document.createElement('div');
    el.className = 'pod p' + place;
    el.style.setProperty('--pc', r.color);
    el.innerHTML = `<div class="pod-art">${charaCard(r.chara, place === 1 ? { kind: 'hold' } : {})}</div><div class="pod-name">${esc(r.name)}</div>${awardHTML(r.award)}` +
      `<div class="pod-time">${r.pts !== r.ko ? `得分 ${r.pts}・` : ''}擊倒 ${r.ko}・被擊倒 ${r.deaths}${r.specials ? `・必殺 ${r.specials}` : ''}</div><div class="pod-block"><span class="pod-no">${r.place}</span></div>`;
    pod.appendChild(el);
  }
  $('results-table').innerHTML = list.slice(3).map((r) => `
    <div class="res-row" style="--pc:${r.color}">
      <div class="res-place">${r.place}</div>
      <div class="res-face">${charaImg(r.chara, 'face')}</div>
      <div class="res-name">${esc(r.name)}${r.bot ? ' <span class="tag">電腦</span>' : ''}<div class="res-sub">${esc(weaponById(r.weapon).name)}</div></div>${awardHTML(r.award, 'award sm')}
      <div class="res-time">${r.pts !== r.ko ? `得分 ${r.pts}・` : ''}擊倒 ${r.ko}・被擊倒 ${r.deaths}</div>
    </div>`).join('');
  $('results').classList.remove('hidden');
  requestAnimationFrame(startConfetti);
}

// 塗地的結果：兩隊各一塊板子，中間是兩隊塗了幾 %
function showTurfResults(list) {
  const w = list.length ? list[0].win : null;
  const red = list.length ? list[0].red : 0, blue = list.length ? list[0].blue : 0;
  $('results-title').textContent = w ? `${TEAMS[w].name}獲勝！` : '平手！';
  const board = (t) => {
    const rows = list.filter((r) => r.team === t).sort((a, b) => b.paint - a.paint);
    return `<div class="team-board ${t}${w === t ? ' win' : ''}">
      <div class="tb-head"><b>${TEAMS[t].name}</b><span>${t === 'red' ? red : blue}%</span>${w === t ? '<em>WIN!</em>' : ''}</div>
      <div class="tb-cards">${rows.map((r) => `<div class="tb-card">${charaCard(r.chara)}<div class="pod-name" style="--pc:${r.color}">${esc(r.name)}</div>${awardHTML(r.award)}<div class="pod-time">🖌 ${r.paint}%・擊倒 ${r.ko}</div></div>`).join('')}</div>
    </div>`;
  };
  $('podium').innerHTML = `<div class="teams-result">${board('red')}<div class="tr-score">${Math.round(red)} : ${Math.round(blue)}</div>${board('blue')}</div>`;
  $('results-table').innerHTML = '';
  $('results').classList.remove('hidden');
  requestAnimationFrame(startConfetti);
}

// ── 畫面 ─────────────────────────────────────────────

const canvas = $('game');
const ctx = canvas.getContext('2d');
const post = attachPost(canvas);                    // 後製光影（WebGL；不支援或太慢會自己關）
const LOOK_OF = { office: 'gym', ruins: 'dusk', jungle: 'jungle' };
const bg = document.createElement('canvas');      // 地面（畫一次）
const paint = document.createElement('canvas');   // 地上的彩漆（一直累積）
let shade = null;                                 // 障礙物的影子（疊在彩漆上面）
let sprites = new Map();                          // 障礙物小圖（木箱依破損程度各一張）
let view = null;

function resize() {
  if (!S.match) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = window.innerWidth, h = window.innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const s = Math.min(w / ARENA_W, h / ARENA_H);
  const ox = (w - ARENA_W * s) / 2, oy = (h - ARENA_H * s) / 2;
  // 場地和彩漆各畫在一張圖上，解析度跟著螢幕走（高解析度螢幕也清楚）
  const k = Math.min(2.5, Math.max(1, s * dpr));
  view = { dpr, s, ox, oy, k, m: [s * dpr, 0, 0, s * dpr, ox * dpr, oy * dpr] };
  bg.width = paint.width = Math.round(ARENA_W * k);
  bg.height = paint.height = Math.round(ARENA_H * k);
  const b = bg.getContext('2d');
  b.setTransform(k, 0, 0, k, 0, 0);
  drawArena(b, S.match.arena);
  paint.getContext('2d').setTransform(k, 0, 0, k, 0, 0);
  shade = makeShadeLayer(S.match.arena, k);
  sprites = new Map();
}
window.addEventListener('resize', () => {
  if (!S.match || !view) return;
  const keep = document.createElement('canvas');
  keep.width = paint.width; keep.height = paint.height;
  keep.getContext('2d').drawImage(paint, 0, 0);
  resize();
  paint.getContext('2d').drawImage(keep, 0, 0, ARENA_W, ARENA_H);
});

function spriteOf(o) {
  const stage = o.breakable ? crateStage(o) : 0;
  const key = o.idx * 4 + stage;
  let sp = sprites.get(key);
  if (!sp) { sp = makeObstacleSprite(o, view.k * 1.25, stage); sprites.set(key, sp); }
  return sp;
}

function render(dt) {
  const m = S.match;
  clock += dt;
  fx.update(dt);
  quips.update(dt);
  if (ambient) ambient.update(dt);
  const [sx, sy] = fx.shakeOffset();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = BG_OF[m.arena.theme] || BG_OF.office;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const mm = [...view.m];
  mm[4] += sx * view.dpr; mm[5] += sy * view.dpr;
  ctx.setTransform(...mm);
  // 鏡頭拉近（擊倒的瞬間）
  if (cam) {
    cam.t += dt;
    const u = cam.t / cam.dur;
    if (u >= 1) cam = null;
    else {
      const z = 1 + (cam.z - 1) * Math.sin(Math.min(1, u * 1.6) * Math.PI / 2) * (u > 0.6 ? 1 - (u - 0.6) / 0.4 : 1);
      ctx.translate(cam.x, cam.y); ctx.scale(z, z); ctx.translate(-cam.x, -cam.y);
    }
  }
  const res = view.s * view.dpr * 1.2;
  ctx.drawImage(bg, 0, 0, ARENA_W, ARENA_H);
  ctx.drawImage(paint, 0, 0, ARENA_W, ARENA_H);
  drawPools(ctx, m.pools, clock);
  ctx.drawImage(shade, 0, 0, ARENA_W, ARENA_H);
  drawPads(ctx, m.pads, m.time);
  for (const p of m.players) if (p.alive) drawZen(ctx, p, m.time);
  for (const o of m.obstacles) if (o.breakable && !o.broken) drawCrateShadow(ctx, o);
  fx.drawGround(ctx);
  for (const pw of m.powers) drawPower(ctx, pw, m.time);
  if (m.bananas.length) drawBananas(ctx, m.bananas, clock);
  if (m.boss) drawBossCone(ctx, m.boss, clock);

  // 障礙物、角色、倒地的角色：依前後（y）排好再畫，角色走到障礙物後面就會被擋住
  const items = [];
  for (const o of m.obstacles) {
    if (o.broken) continue;
    const sp = spriteOf(o);
    if (sp.h > 0 && (o.r || o.w)) items.push({ y: sp.sortY, o, sp });
  }
  const alive = m.players.filter((p) => p.alive);
  for (const p of alive) if (!p.jump) items.push({ y: p.y, p });
  if (m.boss) items.push({ y: m.boss.y, boss: m.boss });
  if (m.chicken) items.push({ y: m.chicken.y, chicken: m.chicken });
  for (let i = downs.length - 1; i >= 0; i--) {
    const d = downs[i];
    d.age = clock - d.start;
    if (d.age > DOWN_TIME) { downs.splice(i, 1); continue; }
    if (!d.landed && d.age > 0.38) {
      d.landed = true;
      fx.dust(d.x + Math.cos(d.a) * 46, d.y + 20, { n: 6, color: '#eef0ea', speed: 70, size: 11 });
    }
    items.push({ y: d.y + 4, d });
  }
  items.sort((a, b) => a.y - b.y);
  const drawP = (p, ghost = false) => {
    const f = flash.get(p.id);
    const h = hurt.get(p.id);
    const hk = h ? (clock - h.at) / 0.34 : 1;
    if (h && hk >= 1) hurt.delete(p.id);
    drawFighter(ctx, p, m.time, {
      hitFlash: f ? f.t : 0, flashColor: f ? f.color : '#fff', hurt: h && hk < 1 ? { k: hk, a: h.a, dmg: h.dmg } : null,
      stains: stains.get(p.id), res, ghost,
    });
  };
  for (const it of items) {
    if (it.o) {
      // 剛被打的木箱抖一下
      const shake = it.o.breakable && m.time - it.o.hitAt < 0.1 ? (Math.random() - 0.5) * 5 : 0;
      ctx.drawImage(it.sp.c, it.sp.x + shake, it.sp.y, it.sp.w, it.sp.h);
    } else if (it.p) drawP(it.p);
    else if (it.boss) drawBoss(ctx, it.boss, clock);
    else if (it.chicken) drawChicken(ctx, it.chicken, clock);
    else drawDowned(ctx, it.d, { res });
  }
  // 被障礙物擋住的角色畫一個半透明的輪廓（不會找不到自己）
  for (const p of alive) {
    if (p.jump) continue;
    const top = (p._tagY ?? p.y - 100) + 10, bottom = p.y + 18;
    const hidden = items.some((it) => it.o && it.y > p.y && it.sp.x < p.x + 30 && it.sp.x + it.sp.w > p.x - 30 && it.sp.y < bottom && it.sp.y + it.sp.h > top);
    if (hidden) drawP(p, true);
  }
  for (const [id, f] of flash) { f.t -= dt; if (f.t <= 0) flash.delete(id); }
  // 空中：跳起來的人、子彈、飛行中的枕頭
  for (const p of alive) if (p.jump) drawP(p);
  for (const b of m.bullets) drawBullet(ctx, b);
  for (const l of m.lobs) drawLob(ctx, l, m.time);
  drawArenaOverlay(ctx, m.arena);
  drawLighting(ctx, m.arena.theme);
  // 被打的方向：腳下一道弧線指向子彈飛來的那邊
  for (const p of alive) {
    const h = hurt.get(p.id);
    if (h && h.from != null) drawHitArc(ctx, p, h.from, (clock - h.at) / 0.34);
  }
  const order = m.standings();
  const rank = new Map(order.map((p, i) => [p.id, i + 1]));
  for (const p of alive) drawFighterTag(ctx, p, rank.get(p.id));
  if (m.bounty) { const bp = alive.find((p) => p.id === m.bounty.id); if (bp && !bp.jump) drawBounty(ctx, bp, m.bounty.bonus, clock); }
  for (const p of alive) if (m.time < p.caughtUntil) drawMoyuStamp(ctx, p, (p.caughtUntil - m.time) / BRAWL.bossCatch, clock);
  fx.drawAir(ctx);
  // 吐槽泡泡：活著的人在名牌上面，剛被打倒的在倒地的地方
  quips.draw(ctx, (id) => {
    const p = m.players.find((q) => q.id === id);
    if (p && p.alive && !p.jump) return { x: p.x, y: (p._tagY ?? p.y - 96) - 6 };
    const d = downs.find((q) => q.id === id);
    return d ? { x: d.x, y: d.y - 50 } : null;
  }, { size: 21, bounds: { w: ARENA_W, h: ARENA_H } });
  if (ambient) ambient.draw(ctx);
}

// ── HUD ─────────────────────────────────────────────

const rankRows = new Map();
let hudAt = 0;
function updateHud(now) {
  if (now - hudAt < 150) return;
  hudAt = now;
  const m = S.match;
  const clock = $('hud-timer');
  clock.textContent = fmtClock(m.state === 'countdown' ? m.duration : m.timeLeft());
  clock.classList.toggle('urgent', m.state === 'running' && m.timeLeft() <= 10);
  const order = m.standings();
  const rows = order.map((p, i) => {
    let el = rankRows.get(p.id);
    if (!el) {
      el = document.createElement('div');
      el.className = 'rk-row';
      el.innerHTML = `<span class="rk-pos"></span><span class="rk-face">${charaImg(p.chara, 'face')}</span><span class="rk-name"></span><span class="rk-lap"></span>`;
      el.style.setProperty('--pc', p.color);
      el.querySelector('.rk-name').textContent = p.name;
      rankRows.set(p.id, el);
    }
    el.className = `rk-row rk-${i + 1}${p.alive ? '' : ' dead'}`;
    el.querySelector('.rk-pos').textContent = i + 1;
    const score = m.turf ? `🖌 ${m.paintPct(p)}%` : `★ ${p.pts}`;
    el.querySelector('.rk-lap').textContent = p.alive ? `${m.bounty && m.bounty.id === p.id ? '💰' : ''}${score}` : `💤 ${Math.max(1, Math.ceil(p.respawnAt - m.time))}`;
    return el;
  });
  $('hud-standings').replaceChildren(...rows);
  if (m.turf) {
    const c = m.coverage();
    $('turf-red').textContent = `${(c.red * 100).toFixed(1)}%`;
    $('turf-blue').textContent = `${(c.blue * 100).toFixed(1)}%`;
    $('turf-red-bar').style.width = `${c.red * 100}%`;
    $('turf-blue-bar').style.width = `${c.blue * 100}%`;
  }
  // 有角色走到排行榜、擊倒訊息、塗地比例底下時，它們變得更透明
  for (const id of ['hud-standings', 'hud-feed', 'hud-turf']) {
    const el = $(id);
    const r = el.getBoundingClientRect();
    const under = r.width > 0 && m.players.some((p) => {
      if (!p.alive) return false;
      const x = view.ox + p.x * view.s, y = view.oy + p.y * view.s;
      return x > r.left - 30 && x < r.right + 30 && y > r.top - 20 && y < r.bottom + 90 * view.s;
    });
    el.classList.toggle('peek', under);
  }
}

let statusAt = 0;
function sendStatus(now) {
  if (now - statusAt < 100) return;
  statusAt = now;
  const m = S.match;
  const order = m.standings();
  const ph = m.state === 'countdown' ? 'count' : m.state === 'running' ? 'run' : 'done';
  order.forEach((p, i) => {
    if (p.bot) return;
    room.sendTo(p.id, {
      t: 'st', g: 'brawl', ph, c: ph === 'count' ? Math.ceil(-m.time) : 0,
      hp: Math.max(0, Math.round(p.hp)), sh: Math.round(p.shield), ko: p.ko, de: p.deaths,
      rk: i + 1, n: order.length, tl: Math.ceil(m.timeLeft()),
      dead: p.alive ? 0 : Math.max(1, Math.ceil(p.respawnAt - m.time)),
      dash: Math.round((p.dashCd / BRAWL.dashCd) * 100) / 100,
      rapid: m.time < p.rapidUntil ? 1 : 0, speed: m.time < p.speedUntil ? 1 : 0, tri: m.time < p.tripleUntil ? 1 : 0, stk: p.streak,
      sp: Math.floor(p.sp) / BRAWL.spMax, zz: m.time < p.sleepUntil ? 1 : 0, zen: m.time < p.zenUntil ? 1 : 0, bar: m.time < p.barrageUntil ? 1 : 0,
      pts: p.pts, ...turfSt(p), ...bountySt(p),
    });
  });
}

// 塗地：自己的隊、兩隊塗了幾 %、自己塗了幾 %
function turfSt(p) {
  const m = S.match;
  if (!m.turf) return {};
  const c = m.coverage();
  return { tf: 1, tm: p.team, cr: Math.round(c.red * 1000) / 10, cb: Math.round(c.blue * 1000) / 10, pt: m.paintPct(p) };
}
// 懸賞：自己是不是懸賞目標（bt），不是的話懸賞的是誰（bn）、打倒他多幾分（bb）
function bountySt(p) {
  const m = S.match, b = m.bounty;
  if (!b) return {};
  if (b.id === p.id) return { bt: 1, bb: b.bonus };
  const q = m.players.find((x) => x.id === b.id);
  return q && m.foe(p, q) ? { bn: q.name, bb: b.bonus } : {};
}

// ── 主迴圈 ───────────────────────────────────────────

let last = performance.now();
let acc = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if ((S.phase === 'play' || S.phase === 'results') && S.match && view) {
    if (S.phase === 'play') {
      if (freeze > 0) freeze -= dt;
      else {
        if (slow.t > 0) slow.t -= dt;
        acc += dt * (slow.t > 0 ? slow.k : 1);
      }
      let n = 0;
      while (acc >= STEP && n < 6) { S.match.step(STEP); acc -= STEP; n++; }
      if (n === 6) acc = 0;
      handleEvents();
      sendStatus(now);
    }
    render(dt);
    post?.render(now);
    updateHud(now);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
