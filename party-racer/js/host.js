// 派對賽車的主機畫面：等候室（共用的 room.js）、跑比賽、顯示結果。

import { TRACKS, WORLD, carById, trackById } from './config.js';
import { savedOk } from './office.js';
import { buildTrack, cornersOf } from './track.js';
import { Race } from './race.js';
import { speedOf } from './physics.js';
import { drawCar, drawShowcase, drawGantry, CAR_SIZE, INK } from './render.js';
import { drawTrackScene, drawTrackThumb, themeOf } from './scenery.js';
import { charaImg, charaImage } from './characters.js';
import { sfx } from './audio.js';
import { createRoom, esc, show } from './room.js';
import { toast, bigText, banner, resetHud, startConfetti, fmtTime } from './hud.js';
import { chipRow, markChips } from './host-kit.js';
import { FX } from './fx.js';
import { Quips } from './quips.js';
import { giveAwards, awardHTML } from './awards.js';
import { ITEMS } from './items.js';
import { drawItemBox, drawSlick, drawShot, drawShield, drawDizzy, itemIcon } from './items-render.js';
import { TILT, tiltY, groundMatrix, upright } from './oblique.js';
import { attachPost } from './post.js';

const $ = (id) => document.getElementById(id);
const STEP = 1 / 60;

const trackCache = new Map();
function getTrack(id) {
  if (!trackCache.has(id)) trackCache.set(id, buildTrack(trackById(id)));
  return trackCache.get(id);
}

// mode：race 競速賽／items 道具賽
const G = { trackId: TRACKS[0].id, laps: 3, mode: 'race' };
const MODES = ['race', 'items'];
const fx = new FX({ max: 600 });
const quips = new Quips();     // 角色吐槽泡泡

const room = createRoom({
  game: 'racer',
  storageKey: 'pr-host',
  loadSettings(saved) {
    if (savedOk(saved) && TRACKS.some((t) => t.id === saved.track)) G.trackId = saved.track;
    if (Number.isInteger(saved.laps)) G.laps = Math.max(1, Math.min(9, saved.laps));
    if (MODES.includes(saved.mode)) G.mode = saved.mode;
  },
  saveSettings: () => ({ laps: G.laps, track: G.trackId, mode: G.mode }),
  venue: () => G.trackId,
  lobbyInfo: () => ({ track: G.trackId, laps: G.laps, items: G.mode === 'items' ? 1 : 0 }),
  slotSub: (p) => { const c = carById(p.car); return `${c.name} · ${c.type}`; },
  slotArt(el, p) {
    let cv = el.querySelector('canvas');
    if (!cv) { cv = document.createElement('canvas'); el.appendChild(cv); }
    const face = charaImage(p.chara, 'face');
    const key = p.car + p.color + p.chara + (face.complete ? '+' : '');
    if (cv.dataset.key !== key) {
      requestAnimationFrame(() => { if (drawShowcase(cv, carById(p.car).shape, p.color, -0.55, { face })) cv.dataset.key = key; });
      if (!face.complete) face.addEventListener('load', () => { cv.dataset.key = ''; drawShowcase(cv, carById(p.car).shape, p.color, -0.55, { face }); }, { once: true });
    }
  },
  onInput(p, m) {
    // 手機的小地圖要賽道形狀（不是操作，不能把油門歸零）
    if (m.q === 'trk') { const tm = trackMsg(p.id); if (tm) room.sendTo(p.id, tm); return; }
    p.input = { s: Math.max(-1, Math.min(1, +m.s || 0)), g: m.g ? 1 : 0, b: m.b ? 1 : 0, n: m.n ? 1 : 0, it: m.it ? 1 : 0 };
    if (S.race) S.race.setInput(p.id, p.input);
  },
  onDrop(p) {
    p.input = { s: 0, g: 0, b: 0, n: 0, it: 0 };
    if (S.race) S.race.setInput(p.id, p.input);
  },
  onReady: setupLobbyExtras,
  afterRefresh: refreshTrackUI,
  start: startRace,
});
const S = room.S;
S.race = null;
S.track = null;

// ── 等候室：賽道與圈數 ───────────────────────────────

function setupLobbyExtras() {
  const list = $('track-list');
  list.innerHTML = '';
  for (const t of TRACKS) {
    const b = document.createElement('button');
    b.className = 'track-card';
    b.dataset.id = t.id;
    b.title = t.desc;
    b.innerHTML = `<canvas></canvas><div class="track-name">${esc(t.name)}</div>`;
    b.onclick = () => { G.trackId = t.id; room.saveSettings(); room.refreshLobby(); };
    list.appendChild(b);
  }
  requestAnimationFrame(() => {
    for (const b of list.children) drawTrackThumb(b.querySelector('canvas'), getTrack(b.dataset.id));
  });
  chipRow('mode-chips', MODES, (v) => (v === 'items' ? '道具賽' : '競速賽'), (v) => { G.mode = v; room.saveSettings(); room.refreshLobby(); });
  $('lap-minus').onclick = () => { G.laps = Math.max(1, G.laps - 1); room.saveSettings(); room.refreshLobby(); };
  $('lap-plus').onclick = () => { G.laps = Math.min(9, G.laps + 1); room.saveSettings(); room.refreshLobby(); };
  $('again-btn').onclick = startRace;
  $('lobby-btn').onclick = () => { S.race = null; resetHud(); room.backToLobby(); };
  $('end-btn').onclick = () => { if (S.race) S.race.finish(); };
}

function refreshTrackUI() {
  $('lap-count').textContent = G.laps;
  for (const b of $('track-list').children) b.classList.toggle('selected', b.dataset.id === G.trackId);
  const tdef = trackById(G.trackId);
  markChips('mode-chips', G.mode);
  const items = G.mode === 'items'
    ? `<div class="item-legend">道具箱：${Object.values(ITEMS).map((it) => `<span title="${esc(it.desc)}">${it.icon} ${esc(it.name)}</span>`).join('')}<small>落後的人比較容易抽到渦輪和彩彈砲</small></div>`
    : '';
  $('track-info').innerHTML = `<span class="theme-tag">${themeOf(getTrack(G.trackId)).label}</span><b>${esc(tdef.name)}</b>　${esc(tdef.desc)}${items}`;
}

// ── 比賽 ─────────────────────────────────────────────

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const charas = new Map();

function startRace() {
  room.keepAwake();
  const entries = shuffle(room.entries());
  if (!entries.length) return;
  for (const e of entries) charas.set(e.id, e.chara);
  S.track = getTrack(G.trackId);
  S.race = new Race(S.track, entries, G.laps, { items: G.mode === 'items' });
  S.raceSeq = (S.raceSeq || 0) + 1;
  S.racers = entries.filter((e) => !e.bot).map((e) => e.id);
  S.results = null;
  S.phase = 'play';
  particles.length = 0;
  fx.clear();
  quips.clear();
  finalLapShown = false;
  resetHud();
  $('end-btn').classList.remove('hidden');
  $('h-race').style.background = themeOf(S.track).letterbox;
  show('h-race');
  resize();
  room.refreshLobby();
}

let finalLapShown = false;

function handleRaceEvents() {
  const race = S.race;
  for (const e of race.drainEvents()) {
    if (e.type === 'count') {
      bigText(String(e.n), 'c' + e.n);
      sfx.count();
      room.broadcast({ t: 'fx', k: 'count', n: e.n });
    } else if (e.type === 'go') {
      bigText('GO!', 'go');
      sfx.go();
      room.broadcast({ t: 'fx', k: 'go' });
      quips.opening(race.cars.map((c) => ({ id: c.id, chara: charas.get(c.id) })), 2);
    } else if (e.type === 'lap') {
      const car = race.cars.find((c) => c.id === e.id);
      if (car && !car.bot) {
        toast(`${car.name} 進入第 ${e.lap} 圈（單圈 ${e.time.toFixed(2)} 秒）`, car.color);
        sfx.lap();
      }
      room.sendTo(e.id, { t: 'fx', k: 'lap', lap: e.lap, final: e.lap === race.laps });
      if (e.lap === race.laps && !finalLapShown) {
        finalLapShown = true;
        banner('最後一圈！');
      }
    } else if (e.type === 'finish') {
      const car = race.cars.find((c) => c.id === e.id);
      if (car) toast(`🏁 ${car.name} 第 ${e.place} 名抵達！`, car.color);
      if (car && e.place <= 3) fx.confetti(car.x, car.y, { n: e.place === 1 ? 60 : 30, up: 260, speed: 260, life: 1.6 });
      if (e.place === 1 && car) banner(`FINISH! ${car.name}`, 'finish');
      if (car) quips.say(car.id, charas.get(car.id), e.place === 1 ? 'win' : e.place === race.cars.length ? 'out' : 'phew', { force: e.place === 1 });
      sfx.finish();
      room.sendTo(e.id, { t: 'fx', k: 'finish', place: e.place });
    } else if (e.type === 'bump') {
      const car = race.cars.find((c) => c.id === e.id);
      if (!car) continue;
      const now = performance.now();
      if (!car.lastBump || now - car.lastBump > 300) {
        car.lastBump = now;
        room.sendTo(e.id, { t: 'fx', k: 'bump', p: Math.round(e.power) });
        if (!car.bot) sfx.bump();
        if (e.wall) {
          fx.sparks(car.x, car.y, { n: e.power > 160 ? 12 : 7, speed: 260 });
          if (e.power > 200) fx.pop(car.x, car.y, 'CRASH!', { r: 30, dy: -40 });
        }
      }
    } else if (e.type === 'box') {
      fx.stars(e.x, e.y, { n: e.kind ? 7 : 4, speed: 130 });
      fx.ring(e.x, e.y, { r0: 8, r1: 44, life: 0.35, w: 3, color: '#ffcf33' });
      const car = race.cars.find((c) => c.id === e.id);
      if (e.kind && car && !car.bot) { sfx.pickup(); room.sendTo(e.id, { t: 'fx', k: 'box' }); }
    } else if (e.type === 'itemReady') {
      room.sendTo(e.id, { t: 'fx', k: 'itemReady', kind: e.kind });
      quips.say(e.id, charas.get(e.id), 'item', { chance: 0.3 });
    } else if (e.type === 'use') {
      const car = race.cars.find((c) => c.id === e.id);
      if (!car) continue;
      if (e.kind === 'turbo') {
        fx.ring(e.x, e.y, { r0: 12, r1: 70, life: 0.35, w: 4, color: '#ff8a3d' });
        fx.float(e.x, e.y - 30, '渦輪！', { size: 22, color: '#ff8a3d' });
        fx.dust(e.x - Math.cos(e.a) * 26, e.y - Math.sin(e.a) * 26, { n: 6, color: '#fbf1d8', vx: -Math.cos(e.a) * 120, vy: -Math.sin(e.a) * 120 });
        if (!car.bot) sfx.whoosh();
      } else if (e.kind === 'shield') {
        fx.ring(e.x, e.y, { r0: 10, r1: 46, life: 0.4, w: 4, color: '#7fd6ff' });
      } else if (e.kind === 'paint') {
        fx.sparks(e.x + Math.cos(e.a) * 24, e.y + Math.sin(e.a) * 24, { n: 8, color: car.color, speed: 220, dir: e.a, arc: 1.2 });
        if (!car.bot) sfx.shot();
      } else if (e.kind === 'oil') {
        fx.splash(e.x - Math.cos(e.a) * 30, e.y - Math.sin(e.a) * 30, { n: 8, color: '#2a2930', up: 120, speed: 70 });
      }
    } else if (e.type === 'spin') {
      const car = race.cars.find((c) => c.id === e.id);
      const by = race.cars.find((c) => c.id === e.by);
      if (!car) continue;
      fx.pop(e.x, e.y, e.cause === 'oil' ? '滑！' : '啪！', { r: 30, fill: e.cause === 'oil' ? '#ffd23f' : (by ? by.color : '#ff6fae'), color: '#1b1a1f', dy: -46 });
      fx.stars(e.x, e.y, { n: 7 });
      if (e.cause === 'paint') fx.splash(e.x, e.y, { n: 12, color: by ? by.color : '#ff6fae', up: 140, speed: 110 });
      if (!car.bot || (by && !by.bot)) {
        sfx.spin();
        fx.shake(5, 0.25);
        const who = by && by.id !== car.id ? (e.cause === 'oil' ? `${by.name} 的油漬` : `${by.name} 的彩彈`) : '油漬';
        toast(`💫 ${car.name} 被${who}${e.cause === 'oil' ? '滑倒' : '打中'}了！`, car.color);
      }
      room.sendTo(e.id, { t: 'fx', k: 'spin', cause: e.cause });
      quips.say(car.id, charas.get(car.id), 'hit', { chance: 0.6 });
      if (by && by.id !== car.id) quips.say(by.id, charas.get(by.id), 'ko', { chance: 0.5 });
      if (by && by.id !== car.id) room.sendTo(by.id, { t: 'fx', k: 'itemHit', name: car.name });
    } else if (e.type === 'block') {
      fx.ring(e.x, e.y, { r0: 14, r1: 60, life: 0.4, w: 4, color: '#7fd6ff' });
      fx.float(e.x, e.y - 30, '擋下！', { size: 22, color: '#7fd6ff' });
      room.sendTo(e.id, { t: 'fx', k: 'block' });
    } else if (e.type === 'shotEnd') {
      const owner = race.cars.find((c) => c.id === e.owner);
      fx.splash(e.x, e.y, { n: 8, color: owner ? owner.color : '#ff6fae', up: 90, speed: 60 });
    } else if (e.type === 'done') {
      $('end-btn').classList.add('hidden');
      setTimeout(showResults, 1200);
    }
  }
}

function showResults() {
  if (!S.race || S.phase !== 'play') return;
  S.phase = 'results';
  const list = giveAwards('race', S.race.results().map((r) => ({ ...r, chara: charas.get(r.id) })));
  S.results = list;
  room.broadcast({ t: 'res', list });
  room.refreshLobby();
  const sub = (r) => (r.finished ? fmtTime(r.time) : `未完成 ${r.laps}/${S.race.laps} 圈`);
  const pod = $('podium');
  pod.innerHTML = '';
  for (const place of [2, 1, 3]) {
    const r = list[place - 1];
    if (!r) continue;
    const el = document.createElement('div');
    el.className = 'pod p' + place;
    el.style.setProperty('--pc', r.color);
    el.innerHTML = `<div class="pod-stage"><canvas></canvas>${charaImg(r.chara, 'sprite', 'pod-chibi')}</div><div class="pod-name"><span class="pod-face">${charaImg(r.chara, 'face')}</span>${esc(r.name)}</div>${awardHTML(r.award)}<div class="pod-time">${sub(r)}</div><div class="pod-block"><span class="pod-no">${place}</span></div>`;
    pod.appendChild(el);
  }
  $('results-table').innerHTML = list.slice(3).map((r) => `
    <div class="res-row" style="--pc:${r.color}">
      <div class="res-place">${r.place}</div>
      <div class="res-face">${charaImg(r.chara, 'face')}</div>
      <div class="res-name">${esc(r.name)}${r.bot ? ' <span class="tag">電腦</span>' : ''}<div class="res-sub">${esc(carById(r.car).name)} · 最快單圈 ${r.best != null ? r.best.toFixed(2) + ' 秒' : '—'}</div></div>${awardHTML(r.award, 'award sm')}
      <div class="res-time">${sub(r)}</div>
    </div>`).join('');
  $('results').classList.remove('hidden');
  requestAnimationFrame(() => {
    for (const el of pod.children) {
      const r = list[+el.className.match(/p(\d)/)[1] - 1];
      drawShowcase(el.querySelector('canvas'), carById(r.car).shape, r.color, -0.5, { face: charaImage(r.chara, 'face') });
    }
    startConfetti();
  });
}

// ── 畫面 ─────────────────────────────────────────────

const canvas = $('game');
const ctx = canvas.getContext('2d');
const bg = document.createElement('canvas');
const skid = document.createElement('canvas');
let view = null;
// 電視、電腦（橫的畫面）用 2.5D 斜視角；直立的手機轉 90 度，維持平面俯視
let tilt = 1;
const post = attachPost(canvas, { look: 'sunny' });
const POST_LOOK = { garage: 'night', meadow: 'sunny', park: 'sunny', desert: 'dusk', city: 'night' };
const up = (x, y, fn) => upright(ctx, x, y, tilt, fn);

function resize() {
  if (!S.track) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = window.innerWidth, h = window.innerHeight;
  canvas.width = bg.width = skid.width = Math.round(w * dpr);
  canvas.height = bg.height = skid.height = Math.round(h * dpr);
  // 直立的手機就把賽道轉 90 度，畫面才不會太小
  const rot = h > w * 1.15;
  const ww = rot ? WORLD.h : WORLD.w, wh = rot ? WORLD.w : WORLD.h;
  const s = Math.min(w / ww, h / wh);
  const ox = (w - ww * s) / 2, oy = (h - wh * s) / 2;
  const k = s * dpr;
  const m = rot ? [0, k, -k, 0, (ox + WORLD.h * s) * dpr, oy * dpr] : [k, 0, 0, k, ox * dpr, oy * dpr];
  tilt = rot ? 1 : TILT;
  const gm = tilt === 1 ? m : groundMatrix(m, WORLD.h, tilt);
  view = { dpr, s, ox, oy, rot, w, h, m, gm };
  fx.textRot = rot ? -Math.PI / 2 : 0;
  fx.upY = 1 / tilt;
  post?.setLook(POST_LOOK[(S.track.def && S.track.def.theme) || 'meadow'] || 'sunny');

  const b = bg.getContext('2d');
  b.setTransform(1, 0, 0, 1, 0, 0);
  b.fillStyle = themeOf(S.track).letterbox;
  b.fillRect(0, 0, bg.width, bg.height);
  b.setTransform(...m);
  drawTrackScene(b, S.track, { iconAngle: rot ? -Math.PI / 2 : 0, tilt });
  skid.getContext('2d').clearRect(0, 0, skid.width, skid.height);
}
window.addEventListener('resize', () => { if (S.phase === 'play' || S.phase === 'results') resize(); });

function toScreen(x, y) {
  return view.rot ? [view.ox + (WORLD.h - y) * view.s, view.oy + x * view.s] : [view.ox + x * view.s, view.oy + tiltY(y, WORLD.h, tilt) * view.s];
}

const particles = [];

function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= 0.92; p.vy *= 0.92;
  }
}

function drawSkids(race) {
  const g = skid.getContext('2d');
  g.setTransform(...view.gm);
  g.lineCap = 'round';
  for (const car of race.cars) {
    const sz = CAR_SIZE[car.def.shape];
    const ca = Math.cos(car.a), sa = Math.sin(car.a);
    const rx = car.x - ca * sz.l * 0.32, ry = car.y - sa * sz.l * 0.32;
    const wl = sz.w * 0.36;
    const wheels = [[rx - sa * wl, ry + ca * wl], [rx + sa * wl, ry - ca * wl]];
    const spd = speedOf(car);
    const marking = !car.offroad && (car.slip > 55 || (car.input.b && spd > 110 && car.vx * ca + car.vy * sa > 0));
    if (marking && car.prevWheels) {
      g.strokeStyle = 'rgba(20,20,24,0.22)';
      g.lineWidth = 3.2;
      g.beginPath();
      for (let k = 0; k < 2; k++) { g.moveTo(...car.prevWheels[k]); g.lineTo(...wheels[k]); }
      g.stroke();
    }
    car.prevWheels = wheels;
    // 揚起的沙塵：出界或甩尾時
    if ((car.offroad && spd > 60 && Math.random() < 0.5) || (marking && Math.random() < 0.35)) {
      const k = Math.random() < 0.5 ? 0 : 1;
      particles.push({
        x: wheels[k][0], y: wheels[k][1], vx: -car.vx * 0.15 + (Math.random() - 0.5) * 30, vy: -car.vy * 0.15 + (Math.random() - 0.5) * 30,
        life: 0.7, max: 0.7, c: car.offroad ? '#b89a62' : '#c9b48a', r: 4 + Math.random() * 3, grow: 1.8,
      });
    }
  }
}

function render() {
  const race = S.race;
  const time = performance.now() / 1000;
  // 畫面震動：整個賽道一起位移（胎痕畫布用沒震動的座標畫，貼上去時再一起位移）
  const [qx, qy] = fx.shakeOffset();
  const dx = qx * view.dpr, dy = qy * view.dpr;
  const m = [...view.gm];
  m[4] += dx; m[5] += dy;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (dx || dy) { ctx.fillStyle = themeOf(S.track).letterbox; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  ctx.drawImage(bg, dx, dy);
  drawSkids(race);
  ctx.drawImage(skid, dx, dy);

  ctx.setTransform(...m);
  for (const s of race.slicks) drawSlick(ctx, s, race.time);
  fx.drawGround(ctx);
  for (const p of particles) {
    const age = 1 - Math.max(0, p.life / p.max);
    ctx.globalAlpha = (1 - age) * 0.75;
    ctx.fillStyle = p.c;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1 + age * (p.grow || 0)), 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const b of race.boxes) up(b.x, b.y, () => drawItemBox(ctx, b, time, fx.textRot));
  if (themeOf(S.track).night) drawHeadlights(race);

  for (const car of race.cars) {
    ctx.save();
    ctx.setTransform(...m);
    ctx.translate(car.x, car.y);
    ctx.rotate(car.a);
    drawCar(ctx, car.def.shape, car.color, { boost: car.turboT > 0 ? 2 : car.boosting, brake: car.input.b, face: charaImage(charas.get(car.id), 'face') });
    ctx.restore();
  }

  ctx.setTransform(...m);
  for (const car of race.cars) {
    if (car.shieldT > 0) up(car.x, car.y, () => drawShield(ctx, car, time));
    if (car.spinT > 0) up(car.x, car.y, () => drawDizzy(ctx, car, time));
  }
  for (const sh of race.shots) drawShot(ctx, sh, time);
  drawGantry(ctx, S.track, tilt === 1 ? {} : { lift: 62 / tilt, k: tilt });
  fx.drawAir(ctx);

  // 名牌（螢幕座標，不跟著賽道旋轉）：玩家顏色的膠囊＋名次徽章
  const order = race.standings();
  const pos = new Map(order.map((c, i) => [c.id, i + 1]));
  const fs = Math.max(10, Math.min(15, view.s * 18));
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  ctx.font = `900 ${fs}px system-ui, "PingFang TC", "Noto Sans TC", sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const medal = ['#ffcf33', '#d3deee', '#f3a66c'];
  for (const car of race.cars) {
    const [px, py] = toScreen(car.x, car.y);
    const sx = px + qx, sy = py + qy;
    const rank = pos.get(car.id);
    const tw = ctx.measureText(car.name).width;
    const h = fs * 1.5, br = h * 0.5;
    const wTot = tw + 12 + h;
    const x0 = sx - wTot / 2, y = sy - fs * 2.2;
    // 小三角指向車子
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.moveTo(sx - 5, y + h / 2 - 1); ctx.lineTo(sx + 5, y + h / 2 - 1); ctx.lineTo(sx, y + h / 2 + 6); ctx.fill();
    ctx.fillStyle = car.color;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x0, y - h / 2, wTot, h, br); else ctx.rect(x0, y - h / 2, wTot, h);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = medal[rank - 1] || '#ffffff';
    ctx.beginPath(); ctx.arc(x0 + br, y, br - 1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = INK;
    ctx.fillText(String(rank), x0 + br, y + 0.5);
    ctx.textAlign = 'left';
    ctx.lineWidth = 3;
    ctx.strokeText(car.name, x0 + h + 3, y + 0.5);
    ctx.fillStyle = '#fff';
    ctx.fillText(car.name, x0 + h + 3, y + 0.5);
    // 手上的道具：名牌右邊的小圓
    const icon = race.items ? itemIcon(car, time) : '';
    if (icon) {
      const ix = x0 + wTot + br * 0.9, r = br * 0.95;
      ctx.fillStyle = car.itemRoll > 0 ? '#fbf1d8' : '#ffcf33';
      ctx.strokeStyle = INK; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(ix, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.textAlign = 'center';
      ctx.font = `${Math.round(fs * 0.95)}px system-ui, "Apple Color Emoji", "Noto Color Emoji", sans-serif`;
      ctx.fillText(icon, ix, y + 1);
      ctx.font = `900 ${fs}px system-ui, "PingFang TC", "Noto Sans TC", sans-serif`;
      ctx.lineWidth = 3;
    }
    if (car.wrongWay && !car.finished) {
      ctx.textAlign = 'center';
      ctx.strokeText('⚠ 逆向！', sx, sy + fs * 2);
      ctx.fillStyle = '#ffd23f';
      ctx.fillText('⚠ 逆向！', sx, sy + fs * 2);
    }
  }
  // 吐槽泡泡：在名牌上面（螢幕座標）
  quips.draw(ctx, (id) => {
    const car = race.cars.find((c) => c.id === id);
    if (!car) return null;
    const [px, py] = toScreen(car.x, car.y);
    return { x: px + qx, y: py + qy - fs * 3.1 };
  }, { size: fs * 1.15, bounds: { w: canvas.width / view.dpr, h: canvas.height / view.dpr } });
  post?.render();
}

// 夜景賽道：每台車前面照出一道車燈光（煞車時車尾也會亮，畫在車上）
function drawHeadlights(race) {
  for (const car of race.cars) {
    const ca = Math.cos(car.a), sa = Math.sin(car.a);
    const x0 = car.x + ca * 16, y0 = car.y + sa * 16;
    const L = 120, w0 = 7, w1 = 44;
    const g = ctx.createLinearGradient(x0, y0, x0 + ca * L, y0 + sa * L);
    g.addColorStop(0, 'rgba(255,246,205,0.42)');
    g.addColorStop(1, 'rgba(255,246,205,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x0 - sa * w0, y0 + ca * w0);
    ctx.lineTo(x0 + ca * L - sa * w1, y0 + sa * L + ca * w1);
    ctx.lineTo(x0 + ca * L + sa * w1, y0 + sa * L - ca * w1);
    ctx.lineTo(x0 + sa * w0, y0 - ca * w0);
    ctx.closePath();
    ctx.fill();
  }
}

// ── HUD ─────────────────────────────────────────────

let hudAt = 0;
function updateHud(now) {
  if (now - hudAt < 150) return;
  hudAt = now;
  const race = S.race;
  const order = race.standings();
  $('hud-standings').innerHTML = order.map((c, i) => `
    <div class="rk-row rk-${i + 1}${c.finished ? ' done' : ''}" style="--pc:${c.color}">
      <span class="rk-pos">${i + 1}</span>
      <span class="rk-name">${esc(c.name)}</span>
      <span class="rk-lap">${c.finished ? 'GOAL' : `${race.lap(c)}/${race.laps}`}</span>
    </div>`).join('');
  $('hud-timer').textContent = fmtTime(Math.max(0, race.time));
  const lead = order[0];
  $('hud-lap').innerHTML = lead ? `${race.lap(lead)}<small>/${race.laps}</small>` : '';
}

// 手機小地圖用：這場比賽的代號（車子數量變了也要重抓，順序才對得上）
const trackKey = () => (S.race ? `${S.raceSeq}:${S.race.cars.length}` : '');

// 賽道中心線（每 3 個取樣點取一個）、每台車的顏色、彎道編號的位置
function trackMsg(id) {
  const race = S.race;
  if (!race) return null;
  const t = race.track;
  const pts = [];
  for (let i = 0; i < t.n; i += 3) pts.push(Math.round(t.pts[i].x), Math.round(t.pts[i].y));
  const cn = cornersOf(t).map((c) => {
    const d = c.side * (t.half + t.runoff + 46);
    return [Math.round(t.pts[c.i].x + t.nx[c.i] * d), Math.round(t.pts[c.i].y + t.ny[c.i] * d), c.num];
  });
  return {
    t: 'trk', k: trackKey(), pts, w: t.width, cn, night: themeOf(t).night ? 1 : 0,
    cars: race.cars.map((c) => [c.color, c.id === id ? 1 : 0]),
  };
}

const ds = (sec) => Math.round(sec * 10);   // 時間用 0.1 秒為單位傳

let statusAt = 0;
function sendStatus(now) {
  if (now - statusAt < 100) return;
  statusAt = now;
  const race = S.race;
  const order = race.standings();
  const st = race.state === 'countdown' ? 'count' : race.state === 'running' ? 'run' : 'done';
  const tk = trackKey();
  const cx = [];
  for (const c of race.cars) cx.push(Math.round(c.x), Math.round(c.y));
  order.forEach((c, i) => {
    if (c.bot) return;
    room.sendTo(c.id, {
      t: 'st', ph: st, c: st === 'count' ? Math.ceil(-race.time) : 0,
      p: i + 1, n: order.length, l: race.lap(c), L: race.laps,
      ni: Math.round(c.nitro * 100) / 100, bo: c.boosting ? 1 : 0,
      w: c.wrongWay && !c.finished ? 1 : 0, f: c.finished ? c.place : 0,
      sp: Math.round(speedOf(c)),
      rt: ds(c.finished ? c.finishTime : Math.max(0, race.time)),
      lt: ds(Math.max(0, race.time - c.lapStart)), bl: c.best != null ? ds(c.best) : -1,
      tk, cx,
      ...(race.items ? { im: 1, it: c.item || '', ir: c.itemRoll > 0 ? 1 : 0, sh: c.shieldT > 0 ? 1 : 0, tu: c.turboT > 0 ? 1 : 0, sn: c.spinT > 0 ? 1 : 0 } : {}),
    });
  });
}

// ── 主迴圈 ───────────────────────────────────────────

let last = performance.now();
let acc = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if ((S.phase === 'play' || S.phase === 'results') && S.race && view) {
    if (S.phase === 'play') {
      acc += dt;
      let n = 0;
      while (acc >= STEP && n < 6) { S.race.step(STEP); acc -= STEP; n++; }
      if (n === 6) acc = 0;
      handleRaceEvents();
      sendStatus(now);
    }
    updateParticles(dt);
    fx.update(dt);
    quips.update(dt);
    render();
    updateHud(now);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
