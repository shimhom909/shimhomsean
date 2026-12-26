// 摔角擂台的主機畫面：等候室（共用的 room.js）、比賽畫面、結果頒獎台。（內部代號 sumo）

import { savedOk } from './office.js';
import { STAGES, ROUND_OPTIONS, WORLD_W, WORLD_H, CENTER, SUMO, SUMO_ITEMS, SumoMatch, stageById } from './sumo.js';
import { drawSumoBackground, drawRopes, drawSumoFighter, drawSumoTag, drawStageThumb, drawSumoItem, drawWindArrow, drawPostFlags, drawLights, layerOf, wrestlerGrip } from './sumo-render.js';
import { TILT, tiltY, groundMatrix, upright } from './oblique.js';
import { attachPost } from './post.js';
import { FX, Ambient } from './fx.js';
import { Quips } from './quips.js';
import { giveAwards } from './awards.js';
import { playMove, markAttack } from './moves.js';
import { charaImg } from './characters.js';
import { sfx } from './audio.js';
import { createRoom, esc, show } from './room.js';
import { toast, bigText, banner, resetHud, startConfetti } from './hud.js';
import { chipRow, markChips, cardList, markCards, showPodium, runLoop, fitWorld, renderRank, resetRank } from './host-kit.js';
import { preloadAnims } from './sprites.js';

preloadAnims();   // 角色走路、被打的動畫圖先載好

const $ = (id) => document.getElementById(id);
const G = { stageId: STAGES[0].id, rounds: 5, items: 1 };

const room = createRoom({
  game: 'sumo',
  storageKey: 'pr-sumo',
  loadSettings(saved) {
    if (savedOk(saved) && STAGES.some((s) => s.id === saved.stage)) G.stageId = saved.stage;
    if (ROUND_OPTIONS.includes(saved.rounds)) G.rounds = saved.rounds;
    if (saved.items === 0 || saved.items === 1) G.items = saved.items;
  },
  saveSettings: () => ({ stage: G.stageId, rounds: G.rounds, items: G.items }),
  venue: () => G.stageId,
  lobbyInfo: () => ({ stage: G.stageId, rounds: G.rounds, items: G.items }),
  slotSub: () => '',
  slotArt(el, p) {
    if (el.dataset.key !== p.chara) { el.dataset.key = p.chara; el.innerHTML = charaImg(p.chara, 'sprite'); }
  },
  onInput(p, m) {
    p.input = { mx: m.mx, my: m.my, d: m.d };
    if (S.match) S.match.setInput(p.id, p.input);
  },
  onDrop(p) {
    p.input = { mx: 0, my: 0, d: 0 };
    if (S.match) S.match.setInput(p.id, p.input);
  },
  onReady() {
    cardList('track-list', STAGES, (cv, st) => drawStageThumb(cv, st), (id) => { G.stageId = id; room.saveSettings(); room.refreshLobby(); });
    chipRow('round-chips', ROUND_OPTIONS, (v) => `${v} 回合`, (v) => { G.rounds = v; room.saveSettings(); room.refreshLobby(); });
    chipRow('item-chips', [1, 0], (v) => (v ? '有道具' : '沒有道具'), (v) => { G.items = v; room.saveSettings(); room.refreshLobby(); });
    $('again-btn').onclick = startMatch;
    $('lobby-btn').onclick = () => { S.match = null; resetHud(); room.backToLobby(); };
    $('end-btn').onclick = () => { if (S.match) S.match.finish(); };
  },
  afterRefresh() {
    markCards('track-list', G.stageId);
    markChips('round-chips', G.rounds);
    markChips('item-chips', G.items);
    const st = stageById(G.stageId);
    const items = G.items ? '・台上會冒出💪蛋白粉（變大變重）、⚡能量飲料（連續衝撞）、🪑鐵椅（下一撞加倍）、🍌香蕉皮（踩到滑一跤）' : '';
    $('track-info').innerHTML = `<b>${esc(st.name)}</b>　${esc(st.desc)}　・撞上圍繩會彈回來，撞得夠快就翻出場外；最後還在台上的人拿下一回合${items}`;
  },
  start: startMatch,
});
const S = room.S;
S.match = null;

// ── 比賽 ─────────────────────────────────────────────

const fx = new FX();
fx.upY = 1 / TILT;             // 地板往後倒：字、爆炸框拉回直立
const quips = new Quips();     // 角色吐槽泡泡
const LAND_WORDS = ['咚！', '砰！', 'ㄎㄧㄤ！', '嗚哇！', '啪嘰！'];
let ambient = null;
const squash = new Map();       // 被撞到時壓扁一下
const hurtAt = new Map();       // 被衝撞／鐵椅打到的時間（播被打中的動畫）
const BUMP_WORDS = ['BAM!', 'POW!', 'WHAM!', 'SLAM!', 'BONK!'];
const AMBIENT_OF = { roof: 'rain', banquet: 'confetti' };
const dustColor = () => ({ roof: '#c9cdd6' }[S.match.stage.theme] || '#e8e2d4');
const wobble = [];               // 圍繩被撞到時的晃動
let champId = null;

function startMatch() {
  room.keepAwake();
  const entries = room.entries();
  if (!entries.length) return;
  S.match = new SumoMatch(stageById(G.stageId), entries, G.rounds, { items: !!G.items });
  S.racers = entries.filter((e) => !e.bot).map((e) => e.id);
  S.results = null;
  S.phase = 'play';
  fx.clear();
  quips.clear();
  const amb = AMBIENT_OF[S.match.stage.theme];
  post?.setLook({ arena: 'arena', banquet: 'arena', roof: 'night' }[S.match.stage.theme] || 'arena');
  ambient = amb ? new Ambient(amb, { alpha: amb === 'rain' ? 0.55 : 0.8, density: amb === 'bubbles' ? 2.5 : 1 }) : null;
  wobble.length = 0;
  champId = null;
  wind = amb === 'rain' ? new Ambient('wind', { alpha: 0.7, density: 1 }) : null;
  if (wind) wind.setWind(0, 0);
  squash.clear(); hurtAt.clear();
  resetRank();
  resetHud();
  $('end-btn').classList.remove('hidden');
  show('h-race');
  resize();
  room.refreshLobby();
}

let wind = null;                 // 颱風擂台的強風線

const WIND_ARROWS = ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'];
const arrowOf = (a) => WIND_ARROWS[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];

let bumpSfxAt = 0;
function handleEvents() {
  const m = S.match;
  const byId = (id) => m.players.find((p) => p.id === id);
  for (const e of m.drainEvents()) {
    switch (e.type) {
      case 'round':
        if (e.n > 1) room.broadcast({ t: 'fx', k: 'round', n: e.n });
        break;
      case 'count':
        bigText(String(e.n), 'c' + e.n); sfx.count();
        room.broadcast({ t: 'fx', k: 'count', n: e.n });
        break;
      case 'go':
        bigText('開打！', 'go'); sfx.go();
        fx.ring(CENTER.x, CENTER.y, { r0: 30, r1: 420, life: 0.6, w: 8, flat: 0.5, color: '#ffcf33' });
        room.broadcast({ t: 'fx', k: 'go' });
        quips.opening(m.players.filter((p) => p.alive), m.round > 1 ? 1 : 2);
        break;
      case 'bump': {
        const now = performance.now();
        if (e.p > 200 || e.dash) {
          if (now - bumpSfxAt > 80) { bumpSfxAt = now; sfx.bump(); }
          fx.pop(e.x, e.y, BUMP_WORDS[Math.floor(Math.random() * BUMP_WORDS.length)], { r: e.dash ? 40 : 28, dy: -60 });
          fx.ring(e.x, e.y + 10, { r0: 16, r1: e.dash ? 110 : 70, life: 0.35, w: 5, flat: 0.45 });
          fx.sparks(e.x, e.y - 30, { n: e.dash ? 12 : 6, speed: 380 });
          if (e.dash && e.p > 380) fx.shake(7, 0.25);
          squash.set(e.a, now); squash.set(e.b, now);
        }
        if (e.hurt != null) hurtAt.set(e.hurt, now);
        for (const id of [e.a, e.b]) room.sendTo(id, { t: 'fx', k: 'bump', p: e.p });
        break;
      }
      case 'dash': {
        fx.dust(e.x - Math.cos(e.a) * 26, e.y + 14 - Math.sin(e.a) * 14, { n: 5, color: dustColor(), vx: -Math.cos(e.a) * 90, vy: -Math.sin(e.a) * 60, size: 10 });
        // 衝撞＝出招：角色換拿東西的圖、放出自己的出招特效
        const p = m.players.find((q) => q.id === e.id);
        if (p) {
          const big = m.time < p.giantUntil ? SUMO.giantScale : 1;
          const g = wrestlerGrip(p, e.a, big);
          markAttack('sumo' + p.id);
          playMove(fx, p.chara, g.x, g.y, e.a, { scale: 1.35 * big });
        }
        break;
      }
      case 'rope': {
        wobble.push({ side: e.side, x: e.x, y: e.y, t0: performance.now() / 1000, amp: Math.min(30, 6 + e.v / 22) });
        if (wobble.length > 12) wobble.shift();
        if (e.run) {
          fx.float(e.x, e.y - 100, 'BOING!', { size: 22, color: '#7ef0ff', life: 0.7, rise: 40 });
          if (performance.now() - bumpSfxAt > 120) { bumpSfxAt = performance.now(); sfx.bump(); }
        }
        break;
      }
      case 'chair': {
        const w = m.players.find((q) => q.id === e.id);
        if (w) {
          const a = Math.atan2(e.y - w.y, e.x - w.x);
          const g = wrestlerGrip(w, a);
          markAttack('sumo' + w.id);
          playMove(fx, w.chara, g.x, g.y, a, { scale: 1.2, big: true });
          quips.say(w.id, w.chara, 'special', { chance: 0.6 });
        }
      }
        fx.pop(e.x, e.y - 30, 'CLANG!', { r: 52, fill: '#c3c6cf', color: '#e23a2c', life: 0.8, dy: -70 });
        fx.sparks(e.x, e.y - 40, { n: 18, speed: 480, color: '#fbf1d8' });
        fx.shake(10, 0.3);
        sfx.bump();
        break;
      case 'brace': {
        // 背靠繩子撐住了：繩子大力晃一下、跳「撐住！」
        fx.float(e.x, e.y - 120, '撐住！', { size: 24, color: '#ffcf33', life: 0.8, rise: 36 });
        fx.ring(e.x, e.y + 8, { r0: 20, r1: 64, life: 0.3, w: 4, flat: 0.45, color: '#ffcf33' });
        const p = byId(e.id);
        if (p) quips.say(p.id, p.chara, 'special', { chance: 0.25 });
        room.sendTo(e.id, { t: 'fx', k: 'brace' });
        break;
      }
      case 'counter': {
        // 反摔：從繩邊迎上去把衝過來的人摔回去
        const w = byId(e.id), l = byId(e.v);
        if (w && l) {
          const a = Math.atan2(l.y - w.y, l.x - w.x);
          const g = wrestlerGrip(w, a);
          markAttack('sumo' + w.id);
          playMove(fx, w.chara, g.x, g.y, a, { scale: 1.3, big: true });
          quips.say(w.id, w.chara, 'special', { chance: 0.7 });
          if (!w.bot || !l.bot) toast(`${w.name} 反摔 ${l.name}！`, w.color);
        }
        fx.pop(e.x, e.y - 30, 'REVERSAL!', { r: 56, fill: '#7ef0ff', color: '#1b1a1f', life: 0.9, dy: -70 });
        fx.float(e.x, e.y - 150, '反摔！', { size: 30, color: '#ffcf33', life: 1.1 });
        fx.sparks(e.x, e.y - 40, { n: 16, speed: 460, color: '#7ef0ff' });
        fx.shake(9, 0.28);
        sfx.bump();
        room.sendTo(e.id, { t: 'fx', k: 'counter', name: l ? l.name : '' });
        room.sendTo(e.v, { t: 'fx', k: 'reversed', name: w ? w.name : '' });
        break;
      }
      case 'loose':
        banner('繩子變鬆了！撞得夠快就會翻出場外');
        break;
      case 'land': {
        const theme = m.stage.theme;
        if (theme === 'roof') { fx.splash(e.x, e.y + 8, { n: 12, color: '#bcd9e6' }); fx.dust(e.x, e.y + 8, { n: 6, color: '#c9cdd6', size: 14, speed: 90 }); }
        else { fx.dust(e.x, e.y + 8, { n: 10, color: '#8a86a6', size: 16, speed: 100 }); fx.debris(e.x, e.y, { n: 6, colors: ['#c3c6cf', '#1b1a1f'] }); }
        // 摔出場外落地的狀聲字
        fx.pop(e.x, e.y - 30, LAND_WORDS[Math.floor(Math.random() * LAND_WORDS.length)], { r: 34, dy: -56, fill: '#fbf1d8', color: '#e23a2c' });
        fx.pop(e.x, e.y - 40, 'THUD!', { r: 34, fill: '#fbf1d8', color: '#1b1a1f', life: 0.6, dy: -40 });
        fx.shake(6, 0.2);
        sfx.bump();
        break;
      }
      case 'out': {
        const v = byId(e.id), k = byId(e.by);
        fx.pop(e.x, Math.max(70, e.y - 40), 'OUT!', { r: 46, fill: '#e23a2c', color: '#ffcf33', life: 0.9, dy: -60 });
        fx.float(e.x, Math.max(90, e.y - 150), 'OVER THE TOP!', { size: 30, color: '#ffcf33', life: 1.3 });
        wobble.push({ side: e.side, x: e.x, y: e.y, t0: performance.now() / 1000, amp: 30 });
        fx.shake(9, 0.3);
        sfx.bump();
        if (v && !v.bot) toast(k ? `${k.name} 把 ${v.name} 丟出場外！` : `${v.name} 自己翻出場外了`, k ? k.color : v.color);
        else if (k) toast(`${k.name} 把 ${v.name} 丟出場外！`, k.color);
        room.sendTo(e.id, { t: 'fx', k: 'down', name: k ? k.name : '' });
        if (k) room.sendTo(k.id, { t: 'fx', k: 'ko', name: v.name });
        if (k) quips.say(k.id, k.chara, 'ko');
        if (v) quips.say(v.id, v.chara, 'out', { chance: 0.85 });
        break;
      }
      case 'roundWin': {
        const w = byId(e.id);
        if (w) { fx.confetti(w.x, w.y - 40, { n: 50 }); fx.float(w.x, w.y - 150, 'WIN!', { size: 40, life: 1.6 }); }
        banner(w ? `${w.name} 拿下第 ${e.n} 回合！` : `第 ${e.n} 回合平手`, 'finish');
        sfx.lap();
        room.broadcast({ t: 'fx', k: 'roundWin', name: w ? w.name : '', me: '' });
        if (w) room.sendTo(w.id, { t: 'fx', k: 'roundWin', name: w.name, me: 1 });
        if (w) quips.say(w.id, w.chara, 'win', { force: true });
        break;
      }
      case 'itemSpawn':
        fx.stars(e.x, e.y - 10, { n: 6, color: '#fbf1d8', speed: 110 });
        fx.ring(e.x, e.y + 6, { r0: 6, r1: 46, life: 0.4, w: 3, flat: 0.4, color: '#ffcf33' });
        break;
      case 'item': {
        const p = byId(e.id);
        const def = SUMO_ITEMS[e.kind];
        if (e.kind === 'banana') {
          fx.pop(e.x, e.y, '滑！', { r: 30, fill: '#ffd23f', color: '#1b1a1f', dy: -70 });
          sfx.bump();
        } else {
          fx.stars(e.x, e.y - 20, { n: 8 });
          fx.float(e.x, e.y - 110, def.name + '！', { size: 26, color: e.kind === 'energy' ? '#7ef0ff' : '#fbf1d8' });
          sfx.lap();
        }
        if (p) quips.say(p.id, p.chara, e.kind === 'banana' ? 'hit' : 'item', { chance: e.kind === 'banana' ? 0.8 : undefined });
        if (p && !p.bot) toast(e.kind === 'banana' ? `${p.name} 踩到香蕉皮 🍌` : `${p.name} 拿到${def.name} ${def.icon}`, p.color);
        room.sendTo(e.id, { t: 'fx', k: 'item', kind: e.kind });
        break;
      }
      case 'windWarn':
        banner(`強風要來了 ${arrowOf(e.a)}`);
        sfx.count();
        room.broadcast({ t: 'fx', k: 'wind', a: arrowOf(e.a) });
        break;
      case 'wind':
        if (wind) wind.setWind(e.a, 1);
        if (ambient) ambient.setWind(e.a, 1);
        fx.shake(4, 0.4);
        sfx.bump();
        break;
      case 'windEnd':
        if (wind) wind.setWind(0, 0);
        if (ambient) ambient.setWind(0, 0);
        break;
      case 'done':
        $('end-btn').classList.add('hidden');
        sfx.finish();
        setTimeout(showResults, 900);
        break;
      default:
        break;
    }
  }
}

function showResults() {
  if (!S.match || S.phase !== 'play') return;
  S.phase = 'results';
  const list = giveAwards('sumo', S.match.results());
  S.results = list;
  room.broadcast({ t: 'res', list });
  room.refreshLobby();
  showPodium(list, {
    sub: (r) => `拿下 ${r.pts} 回合・丟出場外 ${r.ko} 人`,
    tail: (r) => `★ ${r.pts}・丟出 ${r.ko}`,
    note: (r) => `被丟出去 ${r.falls} 次`,
  });
  $('results').classList.remove('hidden');
  requestAnimationFrame(startConfetti);
}

// ── 畫面 ─────────────────────────────────────────────

const canvas = $('game');
const ctx = canvas.getContext('2d');
const bg = document.createElement('canvas');
const post = attachPost(canvas, { look: 'arena' });   // 後製光影（WebGL；不支援或太慢會自己關）
let view = null;

function resize() {
  if (!S.match) return;
  view = fitWorld(canvas, WORLD_W, WORLD_H);
  bg.width = Math.round(canvas.width);
  bg.height = Math.round(canvas.height);
  const b = bg.getContext('2d');
  b.setTransform(...view.m);
  drawSumoBackground(b, S.match.stage);
}
window.addEventListener('resize', () => { if (S.match) resize(); });

function updateFx(dt) {
  const m = S.match;
  fx.update(dt);
  quips.update(dt);
  if (ambient) ambient.update(dt);
  if (wind) wind.update(dt);
  // 快速移動時腳邊揚起一點塵土（冰上是冰屑）
  if (m.state === 'fight') {
    for (const p of m.standing()) {
      const sp = Math.hypot(p.vx, p.vy);
      if (sp > 230 && Math.random() < dt * (p.slipT > 0 ? 30 : 8)) {
        fx.dust(p.x - (p.vx / sp) * 20, p.y + 16, { n: 1, color: dustColor(), size: 7, speed: 20, life: 0.5 });
      }
    }
  }
}

function render(now, dt) {
  const m = S.match;
  updateFx(dt);
  const [sx, sy] = fx.shakeOffset();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#1b1a1f';
  if (sx || sy) ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bg, sx * view.dpr, sy * view.dpr);
  const mm = [...view.m];
  mm[4] += sx * view.dpr; mm[5] += sy * view.dpr;
  // 2.5D：地板往後倒，角色、道具、名牌在自己腳下拉回直立（oblique.js）
  ctx.setTransform(...groundMatrix(mm, WORLD_H));
  const up = (x, y, fn) => upright(ctx, x, y, TILT, fn);
  const t = now / 1000;
  const fxOf = (p) => {
    const tt = squash.get(p.id);
    const k = tt ? (now - tt) / 220 : 1;
    return {
      squash: k < 1 ? Math.sin(k * Math.PI) * 0.16 : 0,
      hurt: now - (hurtAt.get(p.id) ?? -1e9) < 520,
      giant: Math.max(0, p.giantUntil - m.time), energy: Math.max(0, p.energyUntil - m.time), chair: Math.max(0, p.chairUntil - m.time),
    };
  };
  // 依位置分層：擂台後面的場邊 → 後面的繩子 → 台上（前後排序）→ 前面的繩子 → 擂台前面的場邊
  const layers = { back: [], ring: [], front: [] };
  for (const p of m.players) layers[layerOf(p)].push(p);
  const byY = (a, b) => a.y - b.y;
  const drawF = (p) => up(p.x, p.y, () => drawSumoFighter(ctx, p, t, fxOf(p)));
  for (const p of layers.back.sort(byY)) drawF(p);
  while (wobble.length && t - wobble[0].t0 > 1.5) wobble.shift();
  const ropeOpt = { loose: m.loose, wobble, time: t };
  drawRopes(ctx, m.stage, 'back', ropeOpt);
  for (const it of m.items) up(it.x, it.y, () => drawSumoItem(ctx, it, m.time));
  drawWindArrow(ctx, m.wind, t);
  fx.drawGround(ctx);
  // 台上：還站著的在上層，被丟出去還在飛的照位置排
  for (const p of layers.ring.sort(byY)) drawF(p);
  drawRopes(ctx, m.stage, 'front', ropeOpt);
  for (const p of layers.front.sort(byY)) drawF(p);
  if (m.stage.theme === 'roof') drawPostFlags(ctx, m.stage, m.wind, t);
  const order = m.standings();
  const rank = new Map(order.map((p, i) => [p.id, i + 1]));
  for (const p of m.players) up(p.x, p.y, () => drawSumoTag(ctx, p, rank.get(p.id), m.time < p.giantUntil ? SUMO.giantScale : 1, p.id === champId));
  fx.drawAir(ctx);
  drawLights(ctx, m.stage, t);
  // 吐槽泡泡、天氣：畫面座標（不跟著地板倒）
  ctx.setTransform(...mm);
  quips.draw(ctx, (id) => {
    const p = m.players.find((q) => q.id === id);
    if (!p) return null;
    const big = m.time < p.giantUntil ? SUMO.giantScale : 1;
    return { x: p.x, y: tiltY(p.y, WORLD_H) - (p.alive && !p.falling ? 136 : 100) * big };
  }, { size: 21, bounds: { w: WORLD_W, h: WORLD_H } });
  if (wind) wind.draw(ctx);
  if (ambient) ambient.draw(ctx);
  post?.render(now);
}

let hudAt = 0;
function updateHud(now) {
  if (now - hudAt < 150) return;
  hudAt = now;
  const m = S.match;
  $('hud-timer').textContent = `ROUND ${m.round}/${m.rounds}`;
  // 冠軍腰帶：拿最多回合的人（同分就沒有）
  const top = m.standings();
  champId = top[0] && top[0].pts > 0 && (!top[1] || top[1].pts < top[0].pts) ? top[0].id : null;
  renderRank(m.standings().map((p) => ({
    id: p.id, name: p.name, color: p.color, chara: p.chara,
    text: `★ ${p.pts}`, cls: p.alive && !p.falling ? '' : 'dead',
  })));
}

let statusAt = 0;
function sendStatus(now) {
  if (now - statusAt < 100) return;
  statusAt = now;
  const m = S.match;
  const order = m.standings();
  const ph = m.state === 'countdown' ? 'count' : m.state === 'fight' ? 'run' : m.state === 'roundEnd' ? 'end' : 'done';
  const left = m.standing().length;
  order.forEach((p, i) => {
    if (p.bot) return;
    room.sendTo(p.id, {
      t: 'st', g: 'sumo', ph, c: ph === 'count' ? Math.ceil(-m.time) : 0,
      rd: m.round, R: m.rounds, pts: p.pts, ko: p.ko, rk: i + 1, n: order.length,
      up: p.alive && !p.falling ? 1 : 0, left,
      dash: Math.round((p.dashCd / SUMO.dashCd) * 100) / 100,
      pw: p.stunT > 0 ? 'stun' : m.time < p.giantUntil ? 'giant' : m.time < p.chairUntil ? 'chair' : m.time < p.energyUntil ? 'energy' : p.slipT > 0 ? 'banana' : '',
      // 靠繩提示：nr 背靠繩子、br 撐住中
      nr: p.alive && !p.falling && m.ropeNear(p, SUMO.counterZone).length ? 1 : 0, br: p.brace ? 1 : 0,
      wd: m.wind && m.wind.phase !== 'calm' ? arrowOf(m.wind.a) : '',
    });
  });
}

runLoop({
  active: () => (S.phase === 'play' || S.phase === 'results') && S.match && view,
  step: (dt) => { if (S.phase === 'play') S.match.step(dt); },
  frame: (dt, now) => {
    if (S.phase === 'play') { handleEvents(); sendStatus(now); }
    render(now, dt);
    updateHud(now);
  },
});
