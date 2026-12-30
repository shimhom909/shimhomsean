// 停車場機器人對決：畫機器人（三台：力量型、敏捷型、特殊型）、拿遙控器的同事、飛行道具、場地背景。
// 機器人用使用者給的立繪和 GIF 切出來的分格圖（tools/cut-mechs.py → img/mech/、js/mech-anims.js）：
//   idle 待機、walk 移動、jump 跳躍、atk1 技、atk2 ↓＋技、ranged 遠程攻擊、super 必殺、guard 防禦、
//   hit 被擊中（前半段往後退、最後跪下：輸了、起身也用這幾格）
// 倒地、被摔、麻痺用被擊中那幾格再加上旋轉、閃白、發抖。
// 座標：場地座標（寬 STAGE_W、地面在 GROUND），主機畫面再用鏡頭平移。

import { INK, FONT, drawChibi } from './sprites.js';
import { charaImage } from './characters.js';
import { ROBOTS, ROBOT_IDS, FIGHT, FPS, STAGE_W, VIEW_W, VIEW_H, GROUND, STAGES, stageById } from './fight.js';
import { MECH_ANIMS } from './mech-anims.js';
import { repaintImage, paintOf } from './mech-paint.js';

const COMIC = '"Bangers", ' + FONT;
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ease = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));
const ANIM_NAMES = ['idle', 'walk', 'jump', 'atk1', 'atk2', 'ranged', 'super', 'guard', 'hit', 'kb', 'down', 'combo'];

// 遊戲裡多高（場地單位）：分格圖裡待機的身高 × 這個倍率
const WORLD_H = { tank: 330, ninja: 300, volt: 290 };
const scaleOf = (mech) => WORLD_H[mech] / (MECH_ANIMS[mech] ? MECH_ANIMS[mech].bodyH : 250);
// 每段動畫裡機器人面向哪邊（1＝右、-1＝左）：原圖是斜前方的角度，招式打向哪邊就算面向哪邊
export const FACE = {
  tank: { idle: -1, walk: -1, jump: -1, atk1: -1, atk2: -1, ranged: -1, super: -1, guard: -1, hit: 1, kb: 1, down: -1, combo: -1 },
  ninja: { idle: 1, walk: 1, jump: 1, atk1: -1, atk2: 1, ranged: 1, super: 1, guard: 1, hit: 1, kb: 1, down: 1, combo: 1 },
  volt: { idle: -1, walk: -1, jump: -1, atk1: -1, atk2: 1, ranged: -1, super: -1, guard: -1, hit: -1, kb: -1, down: -1, combo: -1 },
};

// ── 圖：分格圖、立繪、換過顏色的版本 ─────────────────────
const imgs = new Map();
function image(src) {
  let im = imgs.get(src);
  if (!im && typeof Image !== 'undefined') {
    im = new Image();
    im.src = src;
    imgs.set(src, im);
  }
  return im;
}
const ready = (im) => im && (im.width || im.naturalWidth) && (im.complete !== false);
export const sheetSrc = (mech, anim) => `img/mech/${mech}-${anim}.webp`;
export const stillSrc = (mech) => `img/mech/${mech}.webp`;
export function loadMechs(ids = ROBOT_IDS) {
  const list = [];
  for (const id of ids) {
    list.push(image(stillSrc(id)));
    for (const a of ANIM_NAMES) list.push(image(sheetSrc(id, a)));
  }
  return list;
}
// 全部載完再呼叫 cb（等候室縮圖、VS 畫面用）
export function whenMechsLoaded(cb, ids = ROBOT_IDS) {
  const list = loadMechs(ids).filter((im) => im && !im.complete);
  let left = list.length;
  if (!left) return cb();
  for (const im of list) {
    const done = () => { if (--left === 0) cb(); };
    im.addEventListener('load', done, { once: true });
    im.addEventListener('error', done, { once: true });
  }
}

// 換顏色很花時間（每張分格圖都要逐點算），排隊一張一張慢慢做，不會卡住畫面
const painted = new Map();
const jobs = [];
let working = false;
function runJobs() {
  if (working) return;
  working = true;
  const step = () => {
    const job = jobs.shift();
    if (!job) { working = false; return; }
    const im = image(job.src);
    if (!im.complete) { im.addEventListener('load', () => { jobs.unshift(job); setTimeout(step, 0); }, { once: true }); return; }
    try { painted.set(job.key, repaintImage(im, job.mech, job.paint)); } catch { painted.set(job.key, im); }
    setTimeout(step, 0);
  };
  setTimeout(step, 0);
}
function paintedImage(src, mech, paint) {
  if (!paintOf(mech, paint).to) return image(src);
  const key = `${src}#${paint}`;
  const c = painted.get(key);
  if (c && c !== 'wait') return c;
  if (!c) { painted.set(key, 'wait'); jobs.push({ key, src, mech, paint }); runJobs(); }
  return image(src);          // 還沒換好先用原色
}
// 事先準備某台機器人某種顏色的全部圖（等候室、VS 畫面時呼叫）
export function preparePaint(mech, paint) {
  if (!ROBOTS[mech] || !paintOf(mech, paint).to) return;
  paintedImage(stillSrc(mech), mech, paint);
  for (const a of ANIM_NAMES) paintedImage(sheetSrc(mech, a), mech, paint);
}
// 立繪（VS 畫面、結果）：有換好顏色就用換好的
export function mechStill(mech, paint = 0) { return paintedImage(stillSrc(mech), mech, paint); }

// ── 每一格畫哪張、怎麼擺 ───────────────────────────────
function firstActive(m) {
  let a = Infinity;
  if (m.hits) for (const h of m.hits) a = Math.min(a, h.from);
  if (m.shots) for (const s of m.shots) a = Math.min(a, s.f);
  return a === Infinity ? Math.round((m.len || 20) / 3) : a;
}
// 招式進行到哪：0（還沒）→ 1（打出去）→ 0（收招）
function moveAmt(m, mf) {
  const a = firstActive(m);
  let to = a + 3;
  if (m.hits) for (const h of m.hits) to = Math.max(to, h.to);
  if (mf < a) return ease(mf / a);
  if (mf <= to) return 1;
  return 1 - ease((mf - to) / Math.max(1, (m.len || to + 10) - to));
}
// 招式的動畫：打出去那一格對齊招式第一次有判定的那一格
function moveFrame(A, m, mf) {
  const fa = firstActive(m), hit = A.hit ?? Math.floor(A.n / 2);
  if (mf < fa) return clamp(Math.round((mf / fa) * hit), 0, A.n - 1);
  return clamp(hit + Math.floor(((mf - fa) / Math.max(1, (m.len || fa + 10) - fa)) * (A.n - hit)), 0, A.n - 1);
}
const loopFrame = (A, t, fps = A.fps) => Math.floor(t * fps) % A.n;
// 連擊的一段：[第一格, 最後一格, 打中的那一格]，打中那一格對齊招式第一次有判定的那一格
function segFrame(seg, m, mf) {
  const [a, b, hit] = seg, fa = firstActive(m);
  if (mf < fa) return a + Math.round((mf / fa) * (hit - a));
  return Math.min(b, hit + Math.floor(((mf - fa) / Math.max(1, (m.len || fa + 10) - fa)) * (b - hit + 1)));
}
const DOWN_TILT = { volt: 0.42 };
const SEG_OF = { '拳': 'jab', '蹲拳': 'jab', '腳': 'kick', '重踢': 'heavy', '掃腿': 'sweep' };
const pingFrame = (A, t, fps = A.fps) => { const L = Math.max(1, A.n * 2 - 2), j = Math.floor(t * fps) % L; return j < A.n ? j : L - j; };

// 回傳 { anim, i, dx, dy, rot, sx, sy, filter, alpha }：rot 正的＝往前倒（面向的方向）
export function poseOf(f, time = 0) {
  const A = MECH_ANIMS[f.mech];
  const p = { anim: 'idle', i: 0, dx: 0, dy: 0, rot: 0, sx: 1, sy: 1, filter: '', alpha: 1, hover: 1, lift: 1 };
  if (!A) return p;
  const st = f.st, t = f.t;
  const m = f.m;
  const tt = time + (f.side ? 0.37 : 0);
  p.i = pingFrame(A.idle, tt);
  if (m && (st === 'attack' || st === 'jump')) {
    if (m.anim && A[m.anim]) { p.anim = m.anim; p.i = moveFrame(A[m.anim], m, f.mf); return p; }
    // 拳、腳、重踢、掃腿：播連擊動畫裡對應的那一段（連著按就接成一整套）
    const k = moveAmt(m, f.mf);
    const seg = !m.air && A.combo && A.combo.seg && A.combo.seg[SEG_OF[m.name]];
    if (seg) {
      p.anim = 'combo'; p.i = segFrame(seg, m, f.mf);
      p.dx = (m.name === '重踢' ? 34 : m.name === '掃腿' ? 24 : 16) * k;
      if (m.crouch) { p.sy = 0.86; p.sx = 1.06; }
      return p;
    }
    // 空中的拳腳：用跳躍那一格往前衝、傾斜
    p.i = 0;
    if (m.air) { p.anim = 'jump'; p.i = 3; p.rot = 0.28 * k; p.dx = 10 * k; return p; }
    if (m.crouch) { p.anim = 'jump'; p.i = 7; }
    switch (m.name) {
      case '拳': case '蹲拳': p.dx = 30 * k; p.rot = 0.1 * k; p.sx = 1 + 0.05 * k; break;
      case '腳': p.dx = 20 * k; p.rot = -0.13 * k; break;
      case '重踢': p.dx = 48 * k; p.rot = -0.17 * k; p.sx = 1 + 0.06 * k; break;
      case '掃腿': p.dx = 40 * k; p.rot = 0.16 * k; break;
      default: p.dx = 24 * k; p.rot = 0.08 * k;
    }
    return p;
  }
  switch (st) {
    case 'intro': {
      const k = clamp(t / 34, 0, 1);
      p.dy = -Math.pow(1 - k, 2) * 700;           // 從天上掉下來
      if (k < 1) { p.anim = 'jump'; p.i = 6; }
      break;
    }
    case 'walk': case 'dash': {
      p.anim = 'walk';
      const back = f.vx * f.dir < 0;
      const n = A.walk.n, j = Math.floor(time * A.walk.fps * (st === 'dash' ? 1.6 : 1)) % n;
      p.i = back ? n - 1 - j : j;
      if (st === 'dash') p.rot = 0.12;
      break;
    }
    case 'crouch': case 'land': p.anim = 'jump'; p.i = st === 'land' ? 7 : 8; break;
    case 'backdash': p.anim = 'jump'; p.i = 2; p.rot = -0.18; break;
    case 'jump': {
      p.anim = 'jump';
      const vy = f.vy;
      const v = FIGHT.jumpV;
      p.i = vy > v * 0.56 ? 1 : vy > v * 0.2 ? 2 : vy > -v * 0.2 ? 3 : vy > -v * 0.56 ? 5 : 6;
      break;
    }
    case 'blockstun': {
      p.anim = 'guard';
      p.i = clamp(Math.floor(t / 3), 0, A.guard.n - 1);
      if (f.crouchBlock) { p.sy = 0.84; p.sx = 1.06; }
      break;
    }
    case 'hitstun': {
      // 被擊中：播往後退的那半段（打越重退越久）
      const H = A.hit;
      if (!H) { p.i = 0; p.rot = -0.2; break; }
      const back = Math.max(2, Math.round(H.n * 0.55));
      p.anim = 'hit';
      p.i = clamp(Math.floor((t / Math.max(1, f.hitstun)) * back), 0, back - 1);
      p.dx = Math.sin(time * 80) * 3 * (1 - t / Math.max(1, f.hitstun));
      break;
    }
    case 'fall': case 'ko': case 'thrown': {
      // 被打飛：往後仰著飛出去（被打飛的分格圖），越往下掉越往後倒
      const K = A.kb;
      if (K) { p.anim = 'kb'; p.i = Math.min(K.n - 1, Math.floor((t / FPS) * K.fps)); }
      else if (A.hit) { p.anim = 'hit'; p.i = Math.round(A.hit.n * 0.45); }
      if (st === 'thrown') p.rot = -clamp(t / 24, 0, 1) * Math.PI * 1.1;
      else p.rot = -clamp(0.1 + t * 0.012 + (f.vy < 0 ? 0.25 : 0), 0, st === 'ko' ? 0.75 : 0.5);
      p.lift = st === 'thrown' ? 1 : 0;
      break;
    }
    case 'down': {
      // 摔在地上：從「摔到地上」那一格播下去（重裝垮成一團冒煙、影子趴著冒星星、雷電斷電落地）
      const D = A.down;
      if (D) {
        p.anim = 'down'; p.i = Math.min(D.n - 1, (D.land || 0) + Math.floor((t / FPS) * D.fps)); p.hover = 0;
        // 雷電倒地的圖是直立的（斷電落地）：讓它往後歪倒在地上
        if (DOWN_TILT[f.mech]) { p.rot = -DOWN_TILT[f.mech] * ease(t / 8); p.lift = 0.3; }
      }
      else { if (A.hit) { p.anim = 'hit'; p.i = Math.round(A.hit.n * 0.45); } p.rot = -1.5; }
      if (f.hp <= 0) p.filter = 'brightness(0.75)';
      break;
    }
    case 'getup': {
      // 爬起來：倒下去的動畫倒過來播
      const k = clamp(t / FIGHT.getupF, 0, 1);
      const D = A.down;
      if (D) {
        // 先在地上躺一下，再把「倒下去」那段倒過來播（摔到地上的爆炸不重播）
        const land = D.land || 0;
        p.anim = 'down'; p.hover = k;
        p.i = k < 0.35 ? D.n - 1 : Math.max(0, Math.round((1 - (k - 0.35) / 0.65) * (land - 1)));
        if (DOWN_TILT[f.mech]) { p.rot = -DOWN_TILT[f.mech] * (1 - ease(k)); p.lift = 0.3; }
      }
      else {
        const H = A.hit, e = ease(k);
        if (e < 0.65 && H) { p.anim = 'hit'; p.i = H.n - 1; p.rot = -1.5 * (1 - e / 0.65); }
        else { p.anim = 'jump'; p.i = 8; }
      }
      break;
    }
    case 'throw': {
      const k = ease(t / 10) * (1 - ease((t - 24) / 10));
      p.dx = 26 * k; p.rot = (t < 18 ? 0.12 : -0.22) * k;
      break;
    }
    case 'sleep': {
      const H = A.hit;
      if (H) { p.anim = 'hit'; p.i = 1; } else p.i = 0;
      p.dx = Math.sin(time * 70) * 2.5; p.filter = 'grayscale(0.55) brightness(0.92)';
      break;
    }
    case 'win': {
      const k = ease(t / 18);
      p.i = pingFrame(A.idle, tt * 1.6);
      p.dy = -Math.abs(Math.sin(time * 5)) * 16 * k;
      p.sx = p.sy = 1 + 0.06 * k;
      break;
    }
    case 'lose': {
      // 輸了：倒在地上（已經倒著的直接停在最後一格；時間到輸的整個垮下去）
      const D = A.down;
      if (D) {
        const was = f.hp <= 0;
        p.anim = 'down'; p.hover = 0;
        p.i = was ? D.n - 1 : Math.min(D.n - 1, Math.floor((t / FPS) * D.fps));
        if (DOWN_TILT[f.mech]) { p.rot = -DOWN_TILT[f.mech] * 1.4 * (was ? 1 : ease(t / 10)); p.lift = 0.3; }
      } else if (A.hit) { p.anim = 'hit'; p.i = clamp(Math.round(A.hit.n * 0.55) + Math.floor(t / 8), 0, A.hit.n - 1); }
      else { p.i = 0; p.rot = 0.28 * ease(t / 30); }
      p.filter = 'brightness(0.78) saturate(0.7)';
      break;
    }
    default: break;
  }
  return p;
}

// ── 畫一台機器人：f 是 Fight 的選手，(x, y) 是腳底在畫面上的位置 ──
// 回傳頭頂的位置（名牌畫在這上面）
// 殘影：把這一格塗成單一顏色（用一張暫存 canvas）
let tintCv = null;
function tinted(img, sx, sy, w, h, color) {
  if (typeof document === 'undefined') return null;
  if (!tintCv) tintCv = document.createElement('canvas');
  if (tintCv.width < w) tintCv.width = w;
  if (tintCv.height < h) tintCv.height = h;
  const c = tintCv.getContext('2d');
  c.globalCompositeOperation = 'source-over';
  c.clearRect(0, 0, tintCv.width, tintCv.height);
  c.drawImage(img, sx, sy, w, h, 0, 0, w, h);
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = color;
  c.fillRect(0, 0, w, h);
  return tintCv;
}

export function drawMech(ctx, f, x, y, time, { alpha = 1, scale = 1, paint = f.paint || 0, ghost = null, jx = 0 } = {}) {
  const A = MECH_ANIMS[f.mech];
  const K = scaleOf(f.mech) * scale;
  const top = y - WORLD_H[f.mech] * scale;
  if (!A) return { top };
  const p = poseOf(f, time);
  const S = A[p.anim] || A.idle;
  const img = paintedImage(sheetSrc(f.mech, p.anim), f.mech, paint);
  const flying = f.st === 'fall' || f.st === 'ko' || f.st === 'thrown';
  const hover = f.M && f.M.hover && !flying ? (f.M.hover + Math.sin(time * 3 + f.side) * 6) * p.hover : 0;
  ctx.save();
  ctx.globalAlpha = alpha * p.alpha;
  ctx.translate(x + jx + p.dx * f.dir * scale, y + p.dy * scale - hover * scale);
  // 倒地：躺在地上（繞腳底轉，再往上抬一點，身體才不會插進地板）
  if (p.rot) {
    const lie = Math.min(1, Math.abs(p.rot) / 1.5) * p.lift;
    ctx.translate(0, -lie * 54 * scale);
    ctx.rotate(p.rot * f.dir);
  }
  const flip = f.dir !== (FACE[f.mech][p.anim] || 1);
  ctx.scale((flip ? -1 : 1) * K * p.sx, K * p.sy);
  let filter = ghost ? '' : p.filter;
  if (!ghost && f.flash > 0 && f.flash % 4 < 2) filter = 'brightness(2.4) saturate(0.2)';
  if (!ghost && f.m && f.m === f.M.super && f.mf < 30) filter = (filter ? filter + ' ' : '') + 'drop-shadow(0 0 10px #ffd54f)';
  if (filter && 'filter' in ctx) ctx.filter = filter;
  if (ready(img)) {
    const i = clamp(p.i, 0, S.n - 1);
    const sx = (i % S.cols) * S.w, sy = Math.floor(i / S.cols) * S.h;
    if (ghost) {
      const t = tinted(img, sx, sy, S.w, S.h, ghost);
      if (t) ctx.drawImage(t, 0, 0, S.w, S.h, -S.ax, -S.ay, S.w, S.h);
    } else ctx.drawImage(img, sx, sy, S.w, S.h, -S.ax, -S.ay, S.w, S.h);
  } else if (!ghost) {
    ctx.fillStyle = f.color || '#888'; ctx.strokeStyle = INK; ctx.lineWidth = 4;
    ctx.fillRect(-60, -WORLD_H[f.mech] / K, 120, WORLD_H[f.mech] / K);
  }
  ctx.restore();
  return { top: top - hover * scale + p.dy * scale };
}

// 腳下的影子（離地越高越小、越淡）
export function drawShadow(ctx, x, h, w = 120) {
  const k = clamp(1 - h / 500, 0.35, 1);
  ctx.fillStyle = `rgba(10,10,20,${0.38 * k})`;
  ctx.beginPath(); ctx.ellipse(x, GROUND + 6, w * k, 18 * k, 0, 0, TAU); ctx.fill();
}

// 名牌：駕駛的頭像（圓框、玩家顏色）＋名字；機器人頭上
export function drawPilotTag(ctx, f, x, y) {
  const face = charaImage(f.chara, 'face');
  ctx.save();
  ctx.font = `900 22px ${FONT}`;
  const w = ctx.measureText(f.name).width + 64;
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = 'rgba(27,26,31,0.72)';
  rrect(ctx, x - w / 2, y - 22, w, 40, 20); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = f.color || '#fff'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x - w / 2 + 20, y - 2, 22, 0, TAU); ctx.fill(); ctx.stroke();
  if (face && face.complete && face.naturalWidth) {
    ctx.save();
    ctx.beginPath(); ctx.arc(x - w / 2 + 20, y - 2, 18, 0, TAU); ctx.clip();
    ctx.drawImage(face, x - w / 2 + 2, y - 20, 36, 36);
    ctx.restore();
  }
  ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(f.name, x - w / 2 + 48, y);
  ctx.restore();
}

// ── 遙控的人：六位同事站在旁邊，手上拿遙控器 ─────────────────
// state：idle、hit（自己的機器人被打）、win、lose；side 0 在左邊（面向右）
export function drawPilot(ctx, f, x, y, time, { state = 'idle', t = 0, scale = 0.27 } = {}) {
  const dir = f.side ? -1 : 1;
  const anim = state === 'hit' ? { name: 'hit', t } : state === 'lose' ? { name: 'dizzy', t } : null;
  const bob = state === 'win' ? Math.abs(Math.sin(time * 7)) * 22 : Math.abs(Math.sin(time * 3 + f.side)) * 3;
  const H = drawChibi(ctx, { x, y, chara: f.chara, color: f.color, scale, ring: f.color, ringW: 34, bob, faceLeft: dir < 0, anim });
  // 遙控器（雙手拿在胸前）＋天線＋燈
  const rx = x + dir * 18, ry = y - bob - H * 0.36;
  const shake = state === 'idle' ? Math.sin(time * 18) * 1.5 : state === 'hit' ? Math.sin(time * 50) * 4 : 0;
  ctx.save();
  ctx.translate(rx, ry + shake);
  ctx.rotate(dir * -0.12);
  ctx.fillStyle = '#2b2f38'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  rrect(ctx, -26, -14, 52, 28, 8); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#e23a2c'; ctx.beginPath(); ctx.arc(-12, 0, 6, 0, TAU); ctx.fill();
  ctx.fillStyle = '#f4c542'; ctx.beginPath(); ctx.arc(12, -3, 4, 0, TAU); ctx.fill();
  ctx.fillStyle = '#7fe8ff'; ctx.beginPath(); ctx.arc(18, 5, 3.5, 0, TAU); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(dir * 16, -14); ctx.lineTo(dir * 26, -46); ctx.stroke();
  const on = Math.sin(time * 10) > 0;
  ctx.fillStyle = on ? f.color : '#5a5f6a';
  ctx.beginPath(); ctx.arc(dir * 26, -48, 5, 0, TAU); ctx.fill(); ctx.stroke();
  // 訊號：一圈一圈往機器人那邊
  if (state !== 'lose') {
    ctx.strokeStyle = f.color; ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      const k = (time * 1.6 + i / 3) % 1;
      ctx.globalAlpha = (1 - k) * 0.6;
      ctx.beginPath(); ctx.arc(dir * 26, -48, 10 + k * 36, dir > 0 ? -0.9 : Math.PI - 0.9, dir > 0 ? 0.3 : Math.PI + 0.3); ctx.stroke();
    }
  }
  ctx.restore();
  return H;
}

// ── 招式特效（畫在機器人前面）───────────────────────────
// 圖裡已經有閃電、火焰、刀光；這裡補上會飛出圖外的（雷射、衝刺殘影、震波）和拳腳的揮擊線
export function drawMoveFx(ctx, f, x, y, time) {
  const m = f.m;
  if (!m) return;
  const mf = f.mf, d = f.dir;
  const id = m.id;
  ctx.save();
  if (id === 'laser') {
    const h0 = m.hits[0].from - 3, h1 = m.hits[m.hits.length - 1].to + 4;
    if (mf >= h0 && mf <= h1) {
      const k = 1 - Math.abs((mf - (h0 + h1) / 2) / ((h1 - h0) / 2));
      const by = y - 229, bx = x + d * 70, len = 960;
      const g = ctx.createLinearGradient(bx, 0, bx + d * len, 0);
      g.addColorStop(0, 'rgba(255,250,200,0.95)'); g.addColorStop(1, 'rgba(255,220,90,0.15)');
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(255,200,60,0.35)';
      ctx.fillRect(Math.min(bx, bx + d * len), by - 34 * k - 6, len, 68 * k + 12);
      ctx.fillStyle = g;
      ctx.fillRect(Math.min(bx, bx + d * len), by - 12 * k - 3, len, 24 * k + 6);
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i <= 24; i++) ctx.lineTo(bx + d * (len * i) / 24, by + Math.sin(time * 40 + i) * 9 * k);
      ctx.stroke();
    }
  } else if (id === 'zap' && mf >= 9 && mf <= 23) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(160,240,255,0.9)'; ctx.lineWidth = 4;
    for (let j = 0; j < 3; j++) {
      ctx.beginPath();
      let px = x + d * 60, py = y - 180;
      ctx.moveTo(px, py);
      for (let i = 0; i < 7; i++) { px += d * (34 + Math.random() * 10); py += 26 + (Math.random() - 0.5) * 30; ctx.lineTo(px, Math.min(y, py)); }
      ctx.stroke();
    }
  } else if (id === 'flash' && mf >= 4 && mf <= 26) {
    // 雷光斬：殘影＋速度線
    ctx.strokeStyle = 'rgba(160,240,255,0.75)'; ctx.lineWidth = 4;
    for (let i = 0; i < 6; i++) {
      const yy = y - 50 - i * 42, len = 70 + ((i * 37) % 60);
      ctx.beginPath(); ctx.moveTo(x - d * 50, yy); ctx.lineTo(x - d * (50 + len), yy); ctx.stroke();
    }
  } else if ((id === 'quake' || id === 'burst') && m.hits) {
    const h = m.hits[0];
    const k = (mf - h.from + 2) / 16;
    if (k > 0 && k < 1) {
      const cx = id === 'quake' ? x + d * 170 : x;
      ctx.globalAlpha = (1 - k) * 0.85;
      ctx.strokeStyle = id === 'quake' ? '#ffcf33' : '#fff3c4'; ctx.lineWidth = 12 * (1 - k) + 3;
      ctx.beginPath(); ctx.ellipse(cx, y, 60 + k * 240, 14 + k * 40, 0, 0, TAU); ctx.stroke();
      if (id === 'burst') { ctx.beginPath(); ctx.ellipse(x, y - 160, 80 + k * 200, 90 + k * 190, 0, 0, TAU); ctx.stroke(); }
    }
  } else if (id === 'volcano' && mf >= 24 && mf <= 60) {
    const k = (mf - 24) / 36;
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(x, y - 60, 20, x, y - 60, 380);
    g.addColorStop(0, `rgba(255,170,60,${0.45 * (1 - k)})`); g.addColorStop(1, 'rgba(255,90,20,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(x, y - 60, 380, 240, 0, 0, TAU); ctx.fill();
  } else if ((id === 'blades' || id === 'storm') && mf >= 10 && mf <= 44) {
    // 旋風：一圈一圈的弧線
    ctx.strokeStyle = id === 'storm' ? 'rgba(150,230,255,0.7)' : 'rgba(200,235,255,0.65)'; ctx.lineWidth = 5;
    for (let i = 0; i < 4; i++) {
      const yy = y - 40 - i * 70, r = 150 + i * 18;
      const a0 = time * 9 + i;
      ctx.beginPath(); ctx.ellipse(x, yy, r, 26, 0, a0, a0 + 2.4); ctx.stroke();
    }
  } else if (id === 'swallow' && mf >= 5 && mf <= 15) {
    ctx.strokeStyle = 'rgba(255,190,110,0.85)'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.arc(x + d * 40, y - 190, 150, d > 0 ? -2.3 : -0.85, d > 0 ? 0.6 : 2.3 + 0.85 - 0.85); ctx.stroke();
  } else if (!m.anim && m.hits && (m.air || !(MECH_ANIMS[f.mech] && MECH_ANIMS[f.mech].combo))) {
    // 空中的拳腳：揮擊的弧線（地上的拳腳用連擊動畫，圖裡已經有揮擊的光）
    const h = m.hits[0];
    if (mf >= h.from - 1 && mf <= h.to + 2) {
      const cx = x + d * (h.hb[0] + h.hb[2]) / 2, cy = y - (h.hb[1] + h.hb[3]) / 2 - (m.air ? f.y : 0);
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(cx - d * 40, cy, 62, d > 0 ? -0.9 : Math.PI - 0.9 + 1.8 - 1.8, d > 0 ? 0.9 : Math.PI + 0.9); ctx.stroke();
    }
  }
  ctx.restore();
}

// 擋住：前面一片半透明的六角護盾
export function drawGuard(ctx, f, x, y) {
  if (f.st !== 'blockstun') return;
  const k = 1 - clamp(f.t / Math.max(1, f.hitstun), 0, 1);
  const cy = f.crouchBlock ? y - 100 : y - 175;
  ctx.save();
  ctx.globalAlpha = 0.18 + k * 0.32;
  ctx.translate(x + f.dir * 86, cy);
  ctx.fillStyle = '#7fe8ff';
  ctx.strokeStyle = '#e8fbff'; ctx.lineWidth = 4;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + Math.PI / 6; ctx.lineTo(Math.cos(a) * 28, Math.sin(a) * 88); }
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}

// 麻痺：身上劈哩啪啦的電流
export function drawSleep(ctx, x, y, time) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = 'rgba(170,240,255,0.9)'; ctx.lineWidth = 3;
  for (let j = 0; j < 4; j++) {
    if (Math.sin(time * 23 + j * 2) < 0) continue;
    let px = x + (Math.random() - 0.5) * 120, py = y - 40 - Math.random() * 220;
    ctx.beginPath(); ctx.moveTo(px, py);
    for (let i = 0; i < 4; i++) { px += (Math.random() - 0.5) * 50; py += (Math.random() - 0.5) * 50; ctx.lineTo(px, py); }
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.font = `400 34px ${COMIC}`;
  ctx.textAlign = 'center';
  ctx.globalAlpha = 0.55 + 0.45 * Math.sin(time * 10);
  ctx.fillStyle = '#b9f0ff'; ctx.strokeStyle = INK; ctx.lineWidth = 6;
  ctx.strokeText('麻痺!', x, y - 330); ctx.fillText('麻痺!', x, y - 330);
  ctx.restore();
}

// ── 飛行道具 ──────────────────────────────────────────
function zigzag(ctx, x0, y0, x1, y1, n, amp) {
  ctx.beginPath(); ctx.moveTo(x0, y0);
  for (let i = 1; i < n; i++) { const k = i / n; ctx.lineTo(x0 + (x1 - x0) * k + (Math.random() - 0.5) * amp, y0 + (y1 - y0) * k + (Math.random() - 0.5) * amp); }
  ctx.lineTo(x1, y1); ctx.stroke();
}
export function drawProj(ctx, p, time) {
  const x = p.x, y = GROUND - p.y;
  const dir = Math.sign(p.vx) || p.dir;
  ctx.save();
  ctx.translate(x, y);
  if (p.kind === 'bolt' || p.kind === 'storm') {
    const big = p.kind === 'storm';
    const R = big ? 62 : 34;
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(0, 0, 4, 0, 0, R * 1.9);
    g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.35, 'rgba(140,230,255,0.75)'); g.addColorStop(1, 'rgba(60,140,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, R * 1.9, 0, TAU); ctx.fill();
    // 尾巴
    ctx.fillStyle = 'rgba(140,220,255,0.35)';
    ctx.beginPath(); ctx.ellipse(-dir * R * 1.4, 0, R * 1.6, R * 0.55, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(220,250,255,0.95)'; ctx.lineWidth = big ? 4 : 3;
    for (let i = 0; i < (big ? 6 : 4); i++) {
      const a = Math.random() * TAU;
      zigzag(ctx, 0, 0, Math.cos(a) * R * 1.5, Math.sin(a) * R * 1.5, 4, R * 0.5);
    }
    if (big) {
      ctx.strokeStyle = 'rgba(255,240,150,0.8)'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.ellipse(0, 0, R * 1.3, R * 0.45, time * 4, 0, TAU); ctx.stroke();
    }
  } else if (p.kind === 'kunai') {
    ctx.scale(dir, 1);
    ctx.fillStyle = 'rgba(200,235,255,0.35)';
    ctx.fillRect(-90, -3, 70, 6);
    ctx.fillStyle = '#4a4f5c'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(34, 0); ctx.lineTo(6, -10); ctx.lineTo(-4, 0); ctx.lineTo(6, 10); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#c9d3df';
    ctx.beginPath(); ctx.moveTo(30, 0); ctx.lineTo(8, -5); ctx.lineTo(8, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#2b2a33'; ctx.fillRect(-26, -4, 24, 8);
    ctx.beginPath(); ctx.arc(-32, 0, 7, 0, TAU); ctx.lineWidth = 3; ctx.stroke();
  } else if (p.kind === 'fist') {
    ctx.scale(dir, 1);
    // 火焰尾巴
    const fl = 0.8 + Math.random() * 0.4;
    ctx.fillStyle = 'rgba(255,207,51,0.9)';
    ctx.beginPath(); ctx.moveTo(-30, -22); ctx.quadraticCurveTo(-30 - 90 * fl, 0, -30, 22); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(226,58,44,0.9)';
    ctx.beginPath(); ctx.moveTo(-30, -13); ctx.quadraticCurveTo(-30 - 52 * fl, 0, -30, 13); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(120,110,110,0.35)';
    for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.arc(-60 - i * 34, Math.sin(p.age * 0.4 + i) * 8, 10 + i * 5, 0, TAU); ctx.fill(); }
    // 拳頭
    ctx.strokeStyle = INK; ctx.lineWidth = 4;
    rrect(ctx, -34, -30, 54, 60, 10); ctx.fillStyle = '#7a7480'; ctx.fill(); ctx.stroke();
    rrect(ctx, 8, -34, 42, 68, 14); ctx.fillStyle = '#b8432f'; ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(27,26,31,0.7)'; ctx.lineWidth = 3;
    for (const yy of [-18, -2, 14]) { ctx.beginPath(); ctx.moveTo(30, yy); ctx.lineTo(50, yy); ctx.stroke(); }
    ctx.fillStyle = '#d8d2c8';
    for (const yy of [-22, 0, 22]) { ctx.beginPath(); ctx.moveTo(50, yy - 6); ctx.lineTo(62, yy); ctx.lineTo(50, yy + 6); ctx.closePath(); ctx.fill(); }
  }
  ctx.restore();
}

function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

// ── 場地 ─────────────────────────────────────────────
// 遠景（天空、城市）和中景（設備、貨櫃）先畫在離屏畫布上，跟著鏡頭用不同速度捲動（視差）；地板每個畫面依鏡頭重畫（2.5D 透視）

// ── 打擊感：衝擊爆點、方向速度線、震波、集中線、蓄力、招式名 ─────────────
// 這些都畫在場地座標（跟機器人同一層），由主機在事件發生時加進來
const impacts = [];
const callouts = [];
let focus = null;           // 集中線 { x, y, t, life, power, color }

// 打中：power 0.5～2.5（看傷害），dir 打過去的方向
export function addImpact(x, y, { power = 1, dir = 1, color = '#fff3c4', kind = 'hit' } = {}) {
  impacts.push({ x, y, power, dir, color, kind, t: 0, life: kind === 'block' ? 0.16 : 0.2 + power * 0.07, rot: Math.random() * TAU, seed: Math.random() * 1000 });
  if (impacts.length > 14) impacts.shift();
}
// 招式名：斜斜的色帶＋大字，在出招的那台頭上彈出來
export function addCallout(x, y, text, { color = '#e23a2c', big = false } = {}) {
  callouts.push({ x, y, text, color, big, t: 0, life: big ? 1.3 : 0.95 });
  if (callouts.length > 4) callouts.shift();
}
// 集中線（螢幕座標的中心點）
export function addFocus(x, y, { power = 1, life = 0.3, color = 'rgba(255,255,255,0.75)' } = {}) {
  if (focus && focus.t < focus.life && focus.power > power) return;
  focus = { x, y, t: 0, life, power, color };
}
export function clearImpacts() { impacts.length = 0; callouts.length = 0; focus = null; }
export function updateImpacts(dt) {
  for (const p of impacts) p.t += dt;
  for (const c of callouts) c.t += dt;
  while (impacts.length && impacts[0].t >= impacts[0].life) impacts.shift();
  while (callouts.length && callouts[0].t >= callouts[0].life) callouts.shift();
  if (focus) { focus.t += dt; if (focus.t >= focus.life) focus = null; }
}

// 簡單的亂數（同一個種子每次一樣，線才不會每格亂跳太兇）
const rnd = (s) => { const v = Math.sin(s * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

export function drawImpacts(ctx) {
  for (const p of impacts) {
    const k = p.t / p.life;
    if (k >= 1) continue;
    const a = 1 - k;
    ctx.save();
    ctx.translate(p.x, p.y);
    if (p.kind === 'block') {
      // 擋下：藍色六角形一閃
      ctx.globalAlpha = a;
      ctx.strokeStyle = '#7fe8ff'; ctx.lineWidth = 6 * a + 2;
      const R = 40 + 50 * ease(k);
      ctx.beginPath();
      for (let i = 0; i <= 6; i++) { const t = (i / 6) * TAU + p.rot; ctx.lineTo(Math.cos(t) * R, Math.sin(t) * R * 1.2); }
      ctx.stroke();
      ctx.restore();
      continue;
    }
    const P = p.power;
    // 1. 方向速度線：往打過去的方向噴出去的尖刺
    if (P >= 0.9) {
      ctx.globalAlpha = a * 0.9;
      ctx.fillStyle = '#ffffff';
      const n = 5 + Math.round(P * 3);
      for (let i = 0; i < n; i++) {
        const ang = (p.dir > 0 ? 0 : Math.PI) + (rnd(p.seed + i) - 0.5) * 1.1;
        const r0 = 30 + 30 * k, len = (120 + 160 * P) * (0.5 + rnd(p.seed + i * 3)) * (0.4 + 0.8 * ease(k * 2));
        const w = 5 + 5 * P * (1 - k);
        const c = Math.cos(ang), s2 = Math.sin(ang);
        ctx.beginPath();
        ctx.moveTo(c * r0 - s2 * w, s2 * r0 + c * w);
        ctx.lineTo(c * (r0 + len), s2 * (r0 + len));
        ctx.lineTo(c * r0 + s2 * w, s2 * r0 - c * w);
        ctx.closePath(); ctx.fill();
      }
    }
    // 2. 爆點：鋸齒星形（白心＋顏色邊＋墨線），前半段才有
    if (k < 0.6) {
      const kk = k / 0.6;
      const R = (46 + 46 * P) * (0.55 + 0.6 * Math.sqrt(kk));
      ctx.rotate(p.rot + kk * 0.3);
      ctx.globalAlpha = 1 - kk * 0.7;
      const spikes = 10 + Math.round(P * 2);
      ctx.beginPath();
      for (let i = 0; i < spikes * 2; i++) {
        const t = (i / (spikes * 2)) * TAU;
        const r = i % 2 ? R * (0.42 + rnd(p.seed + i) * 0.12) : R * (0.85 + rnd(p.seed + i) * 0.3);
        ctx.lineTo(Math.cos(t) * r, Math.sin(t) * r);
      }
      ctx.closePath();
      ctx.fillStyle = p.color; ctx.fill();
      ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(0, 0, R * 0.36 * (1 - kk * 0.5), 0, TAU); ctx.fill();
      ctx.rotate(-(p.rot + kk * 0.3));
    }
    // 3. 震波圈
    ctx.globalAlpha = a * 0.8;
    ctx.strokeStyle = p.color; ctx.lineWidth = 3 + 7 * a * P;
    ctx.beginPath(); ctx.ellipse(0, 0, (40 + 150 * P) * ease(k), (30 + 110 * P) * ease(k), 0, 0, TAU); ctx.stroke();
    ctx.restore();
  }
  // 招式名
  for (const c of callouts) {
    const k = c.t / c.life;
    const pop = k < 0.12 ? 1.5 - (k / 0.12) * 0.5 : 1;
    const a = k > 0.75 ? 1 - (k - 0.75) / 0.25 : 1;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(c.x, c.y - 26 * ease(k));
    ctx.scale(pop, pop);
    ctx.rotate(-0.07);
    ctx.font = `900 ${c.big ? 58 : 40}px ${FONT}`;
    const w = ctx.measureText(c.text).width + (c.big ? 70 : 50), h = c.big ? 78 : 58;
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.moveTo(-w / 2 + 14 + 6, -h / 2 + 6); ctx.lineTo(w / 2 + 14 + 6, -h / 2 + 6); ctx.lineTo(w / 2 - 14 + 6, h / 2 + 6); ctx.lineTo(-w / 2 - 14 + 6, h / 2 + 6); ctx.fill();
    ctx.fillStyle = c.color; ctx.strokeStyle = INK; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-w / 2 + 14, -h / 2); ctx.lineTo(w / 2 + 14, -h / 2); ctx.lineTo(w / 2 - 14, h / 2); ctx.lineTo(-w / 2 - 14, h / 2); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round'; ctx.lineWidth = 8; ctx.strokeStyle = INK;
    ctx.strokeText(c.text, 0, 3);
    ctx.fillStyle = '#fff'; ctx.fillText(c.text, 0, 3);
    ctx.restore();
  }
}

// 集中線：從畫面四邊往中心點射過來的細長三角形（螢幕座標），中間留一圈空白
export function drawFocusLines(ctx, time) {
  if (!focus) return;
  const k = focus.t / focus.life;
  const a = (k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85) * Math.min(1, focus.power);
  if (a <= 0) return;
  const seed = Math.floor(time * 24);
  const R = Math.hypot(VIEW_W, VIEW_H);
  const inner = 230 + 120 * (1 - Math.min(1, focus.power));
  ctx.save();
  ctx.globalAlpha = a;
  ctx.fillStyle = focus.color;
  const n = 90;
  for (let i = 0; i < n; i++) {
    const t = (i / n) * TAU + rnd(seed + i) * 0.05;
    const r0 = inner + rnd(seed * 3 + i) * 180;
    const w = 0.004 + rnd(seed + i * 7) * 0.012;
    ctx.beginPath();
    ctx.moveTo(focus.x + Math.cos(t) * r0, focus.y + Math.sin(t) * r0);
    ctx.lineTo(focus.x + Math.cos(t - w) * R, focus.y + Math.sin(t - w) * R);
    ctx.lineTo(focus.x + Math.cos(t + w) * R, focus.y + Math.sin(t + w) * R);
    ctx.fill();
  }
  ctx.restore();
}

// 蓄力：技、必殺出招前，手的位置有光點往裡面收（越接近打出去越亮）
const CHARGE = { tank: '#ff9a3c', ninja: '#9ff3ff', volt: '#7fd6ff' };
export function drawCharge(ctx, f, x, y, time) {
  const m = f.m;
  if (!m || f.st !== 'attack' || (f.mkind !== 'special' && f.mkind !== 'super')) return;
  const fa = firstActive(m);
  if (f.mf >= fa) return;
  const k = f.mf / Math.max(1, fa);
  const sup = f.mkind === 'super';
  const hx = x + f.dir * (sup ? 0 : 70), hy = y - WORLD_H[f.mech] * (sup ? 0.5 : 0.58) - (f.M.hover || 0);
  const col = CHARGE[f.mech] || '#fff';
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const R = (sup ? 170 : 110) * (1 - k) + 20;
  const g = ctx.createRadialGradient(hx, hy, 0, hx, hy, 70 + 60 * k);
  g.addColorStop(0, `rgba(255,255,255,${0.35 + 0.5 * k})`); g.addColorStop(0.4, col); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = 0.5 + 0.5 * k;
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(hx, hy, 70 + 60 * k, 0, TAU); ctx.fill();
  ctx.strokeStyle = col; ctx.lineWidth = 3 + 4 * k;
  ctx.beginPath(); ctx.arc(hx, hy, R, 0, TAU); ctx.stroke();
  // 往中心收的光點
  ctx.fillStyle = '#fff';
  for (let i = 0; i < (sup ? 14 : 8); i++) {
    const t = (i / (sup ? 14 : 8)) * TAU + time * 2;
    const r = R * (0.6 + 0.4 * rnd(i + Math.floor(time * 10)));
    ctx.beginPath(); ctx.arc(hx + Math.cos(t) * r, hy + Math.sin(t) * r, 3 + 3 * k, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

export const HORIZON = 640;          // 地板最遠那條線
const FAR_K = 0.35, MID_K = 0.7;
const layerCache = new Map();

function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
function mk(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function skyline(ctx, w, base, { color, minH, maxH, rand, windows = null, step = [50, 120] }) {
  let x = -20;
  while (x < w + 20) {
    const bw = step[0] + rand() * (step[1] - step[0]);
    const bh = minH + rand() * (maxH - minH);
    ctx.fillStyle = color;
    ctx.fillRect(x, base - bh, bw, bh + 4);
    if (rand() < 0.3) { ctx.fillRect(x + bw * 0.4, base - bh - 26, 4, 26); }
    if (windows) {
      for (let yy = base - bh + 12; yy < base - 10; yy += 16) {
        for (let xx = x + 8; xx < x + bw - 8; xx += 13) {
          if (rand() < windows.p) { ctx.fillStyle = windows.c[Math.floor(rand() * windows.c.length)]; ctx.fillRect(xx, yy, 6, 8); }
        }
      }
    }
    x += bw + rand() * 8;
  }
}

function buildLayers(id) {
  const farW = Math.ceil(VIEW_W + (STAGE_W - VIEW_W) * FAR_K) + 4;
  const midW = Math.ceil(VIEW_W + (STAGE_W - VIEW_W) * MID_K) + 4;
  const far = mk(farW, HORIZON + 10), mid = mk(midW, HORIZON + 30);
  const fc = far.getContext('2d'), mc = mid.getContext('2d');
  const rand = seeded(id.length * 977 + 13);
  if (id === 'garage') {
    // 遠景：停車場最裡面的牆、天花板、管線、遠處一排車
    const g = fc.createLinearGradient(0, 0, 0, HORIZON);
    g.addColorStop(0, '#2a2e36'); g.addColorStop(0.25, '#4a505a'); g.addColorStop(1, '#5d636d');
    fc.fillStyle = g; fc.fillRect(0, 0, farW, HORIZON + 10);
    // 天花板＋大樑
    fc.fillStyle = '#3a3f48'; fc.fillRect(0, 0, farW, 120);
    for (let x = 0; x < farW; x += 300) {
      fc.fillStyle = '#30343c'; fc.fillRect(x, 0, 60, 150);
      fc.fillStyle = 'rgba(0,0,0,0.25)'; fc.fillRect(x + 60, 120, 14, 30);
    }
    // 管線
    for (const [y, w, c] of [[64, 14, '#8b5a3c'], [86, 10, '#6b7f8f'], [102, 8, '#c94a3a']]) {
      fc.fillStyle = c; fc.fillRect(0, y, farW, w);
      fc.fillStyle = 'rgba(255,255,255,0.18)'; fc.fillRect(0, y + 1, farW, 2);
      for (let x = 40 + y; x < farW; x += 220) { fc.fillStyle = '#2a2e36'; fc.fillRect(x, y - 3, 8, w + 6); }
    }
    // 牆上的水漬、髒污
    for (let i = 0; i < 26; i++) {
      fc.fillStyle = `rgba(20,24,30,${0.06 + rand() * 0.1})`;
      const x = rand() * farW;
      fc.fillRect(x, 150 + rand() * 60, 6 + rand() * 30, 120 + rand() * 260);
    }
    // 牆上的大字、樓層色帶
    fc.fillStyle = '#2f6fb0'; fc.fillRect(0, 300, farW, 34);
    fc.fillStyle = '#e8eef5'; fc.font = `900 26px ${FONT}`; fc.textBaseline = 'middle';
    for (let x = 60; x < farW; x += 420) fc.fillText('B1  P  地下停車場  →  出口 EXIT', x, 318);
    fc.textBaseline = 'alphabetic';
    // 遠處停著的車（車頭朝外）
    const carCol = ['#c8ccd2', '#2b2f38', '#a33a32', '#e8e4da', '#3c5c8a', '#6b6f78'];
    for (let x = 30; x < farW; x += 150 + rand() * 40) {
      const w = 120, h = 66, y = HORIZON - 8 - h;
      fc.fillStyle = carCol[Math.floor(rand() * carCol.length)];
      fc.strokeStyle = INK; fc.lineWidth = 3;
      rrect(fc, x, y + 18, w, h - 18, 10); fc.fill(); fc.stroke();
      rrect(fc, x + 16, y, w - 32, 30, 10); fc.fill(); fc.stroke();
      fc.fillStyle = 'rgba(150,190,220,0.6)'; fc.fillRect(x + 22, y + 6, w - 44, 18);
      fc.fillStyle = '#fff3c4'; fc.fillRect(x + 8, y + 34, 18, 8); fc.fillRect(x + w - 26, y + 34, 18, 8);
      fc.fillStyle = '#1b1a1f'; fc.fillRect(x + 36, y + 50, w - 72, 8);
    }
    // 中景：大柱子（黃黑警示條、車位編號）、停在柱子之間的車、牆上的東西
    const mw = midW;
    mc.fillStyle = '#4c525c'; mc.fillRect(0, HORIZON - 26, mw, 56);
    mc.fillStyle = '#e8b830'; mc.fillRect(0, HORIZON - 30, mw, 6);
    const pillarXs = [];
    for (let x = 150; x < mw; x += 560) pillarXs.push(x);
    for (const [k, x] of pillarXs.entries()) {
      // 柱子
      const w = 110;
      const pg = mc.createLinearGradient(x, 0, x + w, 0);
      pg.addColorStop(0, '#8d939c'); pg.addColorStop(0.45, '#b4b9c0'); pg.addColorStop(1, '#6d737c');
      mc.fillStyle = pg; mc.strokeStyle = INK; mc.lineWidth = 5;
      mc.fillRect(x, 0, w, HORIZON); mc.strokeRect(x, -10, w, HORIZON + 10);
      // 黃黑警示條
      mc.save();
      mc.beginPath(); mc.rect(x, HORIZON - 150, w, 120); mc.clip();
      for (let yy = HORIZON - 260; yy < HORIZON; yy += 40) {
        mc.fillStyle = '#f4c542';
        mc.beginPath(); mc.moveTo(x - 10, yy); mc.lineTo(x + w + 10, yy - 60); mc.lineTo(x + w + 10, yy - 40); mc.lineTo(x - 10, yy + 20); mc.closePath(); mc.fill();
      }
      mc.restore();
      mc.fillStyle = 'rgba(27,26,31,0.92)';
      mc.fillRect(x, HORIZON - 150, w, 4); mc.fillRect(x, HORIZON - 34, w, 4);
      // 樓層牌
      mc.fillStyle = '#2f6fb0'; rrect(mc, x + 15, 190, 80, 80, 8); mc.fill(); mc.stroke();
      mc.fillStyle = '#fff'; mc.font = `900 44px ${FONT}`; mc.textAlign = 'center'; mc.textBaseline = 'middle';
      mc.fillText('B1', x + w / 2, 232);
      mc.fillStyle = '#1b1a1f'; mc.font = `900 26px ${FONT}`;
      mc.fillText(`${'ABCDEF'[k % 6]}-${String(k * 4 + 12).padStart(2, '0')}`, x + w / 2, 340);
      mc.textAlign = 'left'; mc.textBaseline = 'alphabetic';
      // 柱子上的滅火器箱
      if (k % 2) {
        mc.fillStyle = '#d23a2c'; rrect(mc, x + 30, 380, 50, 70, 6); mc.fill(); mc.stroke();
        mc.fillStyle = '#fff'; mc.font = `900 15px ${FONT}`; mc.fillText('滅火器', x + 32, 420);
      }
    }
    // 柱子之間停的車（側面）
    const side = (x, col, boss) => {
      const y = HORIZON - 30;
      mc.strokeStyle = INK; mc.lineWidth = 5;
      mc.fillStyle = col;
      mc.beginPath();
      mc.moveTo(x, y - 30); mc.lineTo(x + 30, y - 78); mc.lineTo(x + 100, y - 124); mc.lineTo(x + 250, y - 124); mc.lineTo(x + 320, y - 80);
      mc.lineTo(x + 380, y - 70); mc.lineTo(x + 392, y - 30); mc.closePath(); mc.fill(); mc.stroke();
      mc.fillStyle = 'rgba(160,200,230,0.7)';
      mc.beginPath(); mc.moveTo(x + 110, y - 114); mc.lineTo(x + 172, y - 114); mc.lineTo(x + 172, y - 82); mc.lineTo(x + 66, y - 82); mc.closePath(); mc.fill(); mc.stroke();
      mc.beginPath(); mc.moveTo(x + 184, y - 114); mc.lineTo(x + 244, y - 114); mc.lineTo(x + 296, y - 82); mc.lineTo(x + 184, y - 82); mc.closePath(); mc.fill(); mc.stroke();
      mc.fillStyle = '#1b1a1f';
      for (const wx of [x + 80, x + 310]) { mc.beginPath(); mc.arc(wx, y - 28, 30, 0, TAU); mc.fill(); mc.fillStyle = '#8d939c'; mc.beginPath(); mc.arc(wx, y - 28, 13, 0, TAU); mc.fill(); mc.fillStyle = '#1b1a1f'; }
      mc.fillStyle = '#fff3c4'; mc.fillRect(x + 372, y - 62, 16, 10);
      mc.fillStyle = '#ff5a4a'; mc.fillRect(x + 2, y - 60, 10, 12);
      if (boss) {
        // 總經理的車位
        mc.fillStyle = '#e8b830'; rrect(mc, x + 120, y - 200, 160, 50, 6); mc.fill(); mc.stroke();
        mc.fillStyle = '#1b1a1f'; mc.font = `900 22px ${FONT}`; mc.textAlign = 'center'; mc.textBaseline = 'middle';
        mc.fillText('總經理專用', x + 200, y - 175);
        mc.textAlign = 'left'; mc.textBaseline = 'alphabetic';
        mc.beginPath(); mc.moveTo(x + 200, y - 150); mc.lineTo(x + 200, y - 124); mc.stroke();
      }
    };
    pillarXs.forEach((x, k) => { if (x + 560 < mw + 200) side(x + 140, ['#2b2f38', '#c8ccd2', '#a33a32', '#3c5c8a', '#e8e4da'][k % 5], k === 1); });
    // 出口燈（綠色）
    for (const x of [mw * 0.27, mw * 0.78]) {
      mc.fillStyle = '#1b1a1f'; rrect(mc, x - 66, 140, 132, 46, 6); mc.fill();
      mc.fillStyle = '#2fbf5a'; rrect(mc, x - 60, 146, 120, 34, 4); mc.fill();
      mc.fillStyle = '#f2fff4'; mc.font = `900 22px ${FONT}`; mc.textAlign = 'center'; mc.textBaseline = 'middle';
      mc.fillText('🏃 EXIT 出口', x, 164);
      mc.textAlign = 'left'; mc.textBaseline = 'alphabetic';
    }
  } else if (id === 'roof') {
    const g = fc.createLinearGradient(0, 0, 0, HORIZON);
    g.addColorStop(0, '#3a2a6b'); g.addColorStop(0.35, '#b6477a'); g.addColorStop(0.7, '#f5894a'); g.addColorStop(1, '#ffd27a');
    fc.fillStyle = g; fc.fillRect(0, 0, farW, HORIZON + 10);
    // 夕陽
    const sx = farW * 0.6;
    const sg = fc.createRadialGradient(sx, 470, 20, sx, 470, 260);
    sg.addColorStop(0, 'rgba(255,240,180,0.9)'); sg.addColorStop(1, 'rgba(255,200,120,0)');
    fc.fillStyle = sg; fc.fillRect(sx - 260, 210, 520, 520);
    fc.fillStyle = '#fff0b8'; fc.beginPath(); fc.arc(sx, 470, 78, 0, TAU); fc.fill();
    // 雲
    fc.fillStyle = 'rgba(255,210,220,0.55)';
    for (let i = 0; i < 9; i++) { const x = rand() * farW, y = 70 + rand() * 230; fc.beginPath(); fc.ellipse(x, y, 90 + rand() * 120, 14 + rand() * 12, 0, 0, TAU); fc.fill(); }
    skyline(fc, farW, 560, { color: '#7a3a6e', minH: 80, maxH: 220, rand, step: [40, 100] });
    skyline(fc, farW, 600, { color: '#4a2450', minH: 60, maxH: 190, rand, windows: { p: 0.18, c: ['#ffcf6b', '#ffe39a'] } });
    // 中景：屋頂設備、公司招牌
    const mw = midW;
    mc.fillStyle = '#6e5a66'; mc.fillRect(0, HORIZON - 60, mw, 90);
    // 水塔
    const wx = 260;
    mc.strokeStyle = INK; mc.lineWidth = 5;
    for (const dx of [-50, 50]) { mc.beginPath(); mc.moveTo(wx + dx * 0.6, 420); mc.lineTo(wx + dx, HORIZON - 50); mc.stroke(); }
    mc.fillStyle = '#8a5a46'; rrect(mc, wx - 70, 300, 140, 130, 18); mc.fill(); mc.stroke();
    mc.beginPath(); mc.moveTo(wx - 76, 304); mc.lineTo(wx, 250); mc.lineTo(wx + 76, 304); mc.closePath(); mc.fillStyle = '#6b4232'; mc.fill(); mc.stroke();
    // 冷氣機
    for (const x of [mw - 520, mw - 400, 620]) {
      mc.fillStyle = '#c9c2b8'; rrect(mc, x, HORIZON - 130, 100, 80, 6); mc.fill(); mc.stroke();
      mc.beginPath(); mc.arc(x + 50, HORIZON - 90, 28, 0, TAU); mc.fillStyle = '#8f877c'; mc.fill(); mc.stroke();
    }
    // 招牌
    const bx = mw * 0.52;
    mc.lineWidth = 6;
    for (const dx of [-200, 200]) { mc.beginPath(); mc.moveTo(bx + dx, 290); mc.lineTo(bx + dx, HORIZON - 50); mc.stroke(); }
    mc.fillStyle = '#fbf1d8'; rrect(mc, bx - 280, 170, 560, 120, 8); mc.fill(); mc.stroke();
    mc.fillStyle = '#e23a2c'; mc.font = `900 64px ${FONT}`; mc.textAlign = 'center'; mc.textBaseline = 'middle';
    mc.fillText('摸魚股份有限公司', bx, 232);
    mc.textAlign = 'left'; mc.textBaseline = 'alphabetic';
    // 天線
    const tx = mw - 150;
    mc.lineWidth = 5;
    mc.beginPath(); mc.moveTo(tx, HORIZON - 60); mc.lineTo(tx, 160); mc.moveTo(tx - 30, 260); mc.lineTo(tx + 30, 260); mc.moveTo(tx - 20, 210); mc.lineTo(tx + 20, 210); mc.stroke();
    // 欄杆
    mc.strokeStyle = '#2e2433'; mc.lineWidth = 5;
    mc.beginPath(); mc.moveTo(0, HORIZON - 70); mc.lineTo(mw, HORIZON - 70); mc.stroke();
    for (let x = 20; x < mw; x += 46) { mc.beginPath(); mc.moveTo(x, HORIZON - 70); mc.lineTo(x, HORIZON - 20); mc.stroke(); }
  } else {
    // 夜港：夜空、海、對岸的燈
    const g = fc.createLinearGradient(0, 0, 0, HORIZON);
    g.addColorStop(0, '#060a1e'); g.addColorStop(0.55, '#14204a'); g.addColorStop(1, '#223468');
    fc.fillStyle = g; fc.fillRect(0, 0, farW, HORIZON + 10);
    for (let i = 0; i < 110; i++) { fc.fillStyle = `rgba(255,255,255,${0.25 + rand() * 0.6})`; fc.fillRect(rand() * farW, rand() * 330, 2, 2); }
    fc.fillStyle = '#fffbe6'; fc.beginPath(); fc.arc(farW * 0.25, 110, 44, 0, TAU); fc.fill();
    fc.fillStyle = '#14204a'; fc.beginPath(); fc.arc(farW * 0.25 + 18, 100, 40, 0, TAU); fc.fill();
    skyline(fc, farW, 430, { color: '#101834', minH: 40, maxH: 150, rand, windows: { p: 0.3, c: ['#ffd56b', '#ff9e6b', '#9fd6ff'] } });
    // 大橋
    fc.strokeStyle = '#2c3a66'; fc.lineWidth = 6;
    fc.beginPath(); fc.moveTo(0, 380); fc.lineTo(farW, 380); fc.stroke();
    for (let x = 140; x < farW; x += 420) {
      fc.beginPath(); fc.moveTo(x, 260); fc.lineTo(x, 430); fc.stroke();
      fc.lineWidth = 2;
      for (let k = -1; k <= 1; k += 2) for (let i = 1; i < 6; i++) { fc.beginPath(); fc.moveTo(x, 270); fc.lineTo(x + k * i * 34, 380); fc.stroke(); }
      fc.lineWidth = 6;
    }
    for (let x = 0; x < farW; x += 30) { fc.fillStyle = '#ffe9a6'; fc.fillRect(x, 376, 4, 4); }
    // 海
    const sg = fc.createLinearGradient(0, 430, 0, HORIZON);
    sg.addColorStop(0, '#0e1a40'); sg.addColorStop(1, '#1b2c5c');
    fc.fillStyle = sg; fc.fillRect(0, 430, farW, HORIZON - 420);
    // 中景：貨櫃、吊車
    const mw = midW;
    const cols = ['#c9452f', '#2f6fb0', '#3f9a5a', '#e0912f', '#7a4fb0', '#d6c14a'];
    for (const [x0, rows] of [[40, 3], [420, 2], [mw - 700, 3], [mw - 330, 2]]) {
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < 2; c++) {
          const x = x0 + c * 150 + (r % 2) * 20, y = HORIZON - 40 - (r + 1) * 70;
          mc.fillStyle = cols[Math.floor(rand() * cols.length)];
          mc.strokeStyle = INK; mc.lineWidth = 4;
          mc.fillRect(x, y, 146, 70); mc.strokeRect(x, y, 146, 70);
          mc.strokeStyle = 'rgba(0,0,0,0.25)'; mc.lineWidth = 2;
          for (let xx = x + 8; xx < x + 140; xx += 10) { mc.beginPath(); mc.moveTo(xx, y + 6); mc.lineTo(xx, y + 64); mc.stroke(); }
        }
      }
    }
    // 吊車
    const cx = mw * 0.5;
    mc.strokeStyle = '#e8b830'; mc.lineWidth = 12;
    mc.beginPath(); mc.moveTo(cx - 120, HORIZON - 40); mc.lineTo(cx - 90, 120); mc.moveTo(cx + 120, HORIZON - 40); mc.lineTo(cx + 90, 120); mc.moveTo(cx - 260, 120); mc.lineTo(cx + 300, 120); mc.stroke();
    mc.lineWidth = 4;
    for (let x = cx - 250; x < cx + 300; x += 40) { mc.beginPath(); mc.moveTo(x, 120); mc.lineTo(x + 20, 96); mc.lineTo(x + 40, 120); mc.stroke(); }
    mc.strokeStyle = INK; mc.lineWidth = 2;
    mc.beginPath(); mc.moveTo(cx + 180, 120); mc.lineTo(cx + 180, 320); mc.stroke();
    mc.fillStyle = '#2f6fb0'; mc.fillRect(cx + 110, 320, 140, 60); mc.strokeRect(cx + 110, 320, 140, 60);
    mc.fillStyle = '#2b2a33'; mc.fillRect(0, HORIZON - 40, mw, 70);
  }
  return { far, mid, farW, midW };
}

function layers(id) {
  let L = layerCache.get(id);
  if (!L) { L = buildLayers(id); layerCache.set(id, L); }
  return L;
}

// 地板：照鏡頭畫透視格線（地面那條線 GROUND 是角色站的地方）
function drawFloor(ctx, id, camX, time) {
  const top = HORIZON, bot = VIEW_H;
  const vp = VIEW_W / 2;
  let g = ctx.createLinearGradient(0, top, 0, bot);
  if (id === 'garage') { g.addColorStop(0, '#6b717a'); g.addColorStop(0.5, '#565c65'); g.addColorStop(1, '#3d424a'); }
  else if (id === 'roof') { g.addColorStop(0, '#c99a7e'); g.addColorStop(0.5, '#9a7568'); g.addColorStop(1, '#6e5150'); }
  else { g.addColorStop(0, '#2c3250'); g.addColorStop(0.5, '#22273d'); g.addColorStop(1, '#171a2a'); }
  ctx.fillStyle = g;
  ctx.fillRect(0, top, VIEW_W, bot - top);
  // 透視線
  const depth = (yy) => (yy - top) / (bot - top);
  ctx.strokeStyle = id === 'dock' ? 'rgba(255,255,255,0.08)' : 'rgba(27,26,31,0.16)';
  ctx.lineWidth = 2;
  const spacing = 160;
  const x0 = Math.floor((camX - 600) / spacing) * spacing;
  for (let sx = x0; sx < camX + VIEW_W + 600; sx += spacing) {
    const xb = sx - camX;
    const xt = vp + (xb - vp) * 0.34;
    ctx.beginPath(); ctx.moveTo(xt, top); ctx.lineTo(vp + (xb - vp) * 1.12, bot); ctx.stroke();
  }
  for (let i = 1; i < 7; i++) {
    const k = Math.pow(i / 7, 1.6);
    const yy = top + k * (bot - top);
    ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(VIEW_W, yy); ctx.stroke();
  }
  if (id === 'roof') {
    // 停機坪的大圓圈＋H
    const cx = STAGE_W / 2 - camX, cy = GROUND - 30;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,230,140,0.75)'; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.ellipse(cx, cy, 420, 92, 0, 0, TAU); ctx.stroke();
    ctx.fillStyle = 'rgba(255,240,200,0.55)';
    ctx.font = `900 120px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.translate(cx, cy); ctx.scale(1.4, 0.32);
    ctx.fillText('H', 0, 0);
    ctx.restore();
  } else if (id === 'garage') {
    // 地上的白色車位線、黃色車道線、油漬、箭頭
    ctx.save();
    const persp = (x, yy) => vp + (x - vp) * (0.34 + 0.78 * ((yy - top) / (bot - top)));
    // 車位線：後面一排（斜的白線）
    ctx.strokeStyle = 'rgba(240,240,235,0.55)'; ctx.lineWidth = 5;
    for (let wx = Math.floor((camX - 400) / 260) * 260; wx < camX + VIEW_W + 400; wx += 260) {
      const x = wx - camX;
      ctx.beginPath(); ctx.moveTo(persp(x, top + 6), top + 6); ctx.lineTo(persp(x + 40, GROUND - 60), GROUND - 60); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(0, GROUND - 60); ctx.lineTo(VIEW_W, GROUND - 60); ctx.stroke();
    // 黃色車道線（虛線）
    ctx.fillStyle = 'rgba(244,197,66,0.75)';
    for (let wx = Math.floor(camX / 200) * 200; wx < camX + VIEW_W + 200; wx += 200) {
      const x = wx - camX;
      ctx.beginPath(); ctx.moveTo(x, GROUND + 34); ctx.lineTo(x + 110, GROUND + 34); ctx.lineTo(x + 112, GROUND + 44); ctx.lineTo(x - 2, GROUND + 44); ctx.closePath(); ctx.fill();
    }
    // 地上的大箭頭和 B1
    ctx.fillStyle = 'rgba(240,240,235,0.4)';
    for (const ax of [STAGE_W * 0.3, STAGE_W * 0.72]) {
      const x = ax - camX;
      ctx.beginPath(); ctx.moveTo(x - 70, GROUND + 70); ctx.lineTo(x + 30, GROUND + 70); ctx.lineTo(x + 30, GROUND + 56); ctx.lineTo(x + 80, GROUND + 78); ctx.lineTo(x + 30, GROUND + 100); ctx.lineTo(x + 30, GROUND + 86); ctx.lineTo(x - 70, GROUND + 86); ctx.closePath(); ctx.fill();
    }
    // 油漬
    ctx.fillStyle = 'rgba(15,15,20,0.22)';
    for (const [ox, oy, w] of [[380, 20, 90], [1150, -30, 70], [1700, 50, 110], [820, 70, 60]]) {
      ctx.beginPath(); ctx.ellipse(ox - camX, GROUND + oy, w, w * 0.18, 0, 0, TAU); ctx.fill();
    }
    ctx.restore();
  } else {
    // 濕地板反光、黃線
    ctx.save();
    ctx.fillStyle = 'rgba(255,214,107,0.6)';
    for (let sx = Math.floor(camX / 240) * 240; sx < camX + VIEW_W + 240; sx += 240) {
      ctx.beginPath();
      const x = sx - camX;
      ctx.moveTo(x, GROUND + 50); ctx.lineTo(x + 110, GROUND + 50); ctx.lineTo(x + 104, GROUND + 60); ctx.lineTo(x - 6, GROUND + 60); ctx.closePath(); ctx.fill();
    }
    ctx.globalAlpha = 0.2;
    for (const [sx, c] of [[300, '#ffd56b'], [900, '#9fd6ff'], [1500, '#ff9e6b'], [1950, '#ffd56b']]) {
      const x = (sx - camX * MID_K) % (VIEW_W + 400);
      const rg = ctx.createLinearGradient(0, top, 0, bot);
      rg.addColorStop(0, c); rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(x - 14 + Math.sin(time * 2 + sx) * 3, top, 28, bot - top);
    }
    ctx.restore();
  }
}
const WALL_X = (camX, x) => x - camX;

// 遠景、中景、地板；crowd：背景觀眾（其他沒上場的人）
export function drawStage(ctx, id, camX, time, { crowd = [], cheer = 0 } = {}) {
  const L = layers(id);
  ctx.drawImage(L.far, -Math.round(camX * FAR_K), 0);
  // 會動的東西（遠景）
  if (id === 'garage') {
    // 遠處有台車在找車位（車燈慢慢晃過去）
    const px = ((time * 60) % (VIEW_W + 600)) - 300;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(px, HORIZON - 40, 4, px, HORIZON - 40, 120);
    g.addColorStop(0, 'rgba(255,245,200,0.35)'); g.addColorStop(1, 'rgba(255,245,200,0)');
    ctx.fillStyle = g; ctx.fillRect(px - 120, HORIZON - 160, 240, 240);
    ctx.restore();
  } else if (id === 'roof') {
    // 鳥
    ctx.strokeStyle = 'rgba(40,20,40,0.7)'; ctx.lineWidth = 2.5;
    for (let i = 0; i < 4; i++) {
      const bx = ((time * (30 + i * 7) + i * 400) % (VIEW_W + 200)) - 100, by = 150 + i * 32 + Math.sin(time + i) * 10;
      const fl = Math.sin(time * 8 + i) * 6;
      ctx.beginPath(); ctx.moveTo(bx - 12, by - fl); ctx.quadraticCurveTo(bx - 4, by - 4, bx, by); ctx.quadraticCurveTo(bx + 4, by - 4, bx + 12, by - fl); ctx.stroke();
    }
  } else {
    // 海面閃光
    ctx.fillStyle = 'rgba(255,230,160,0.35)';
    for (let i = 0; i < 18; i++) {
      const x = (i * 97 + Math.sin(time * 1.3 + i) * 30) % VIEW_W, y = 450 + (i * 37) % 160;
      ctx.fillRect(x, y, 30 + (i % 3) * 14, 2);
    }
  }
  ctx.drawImage(L.mid, -Math.round(camX * MID_K), 0);
  const mx = -camX * MID_K;
  // 中景會動的：車子的警示燈、監視器紅燈、天線紅燈、探照燈
  if (id === 'garage') {
    const blink = Math.sin(time * 5) > 0;
    for (let x = 150, k = 0; x + 560 < L.midW + 200; x += 560, k++) {
      if (k % 2 === 0 && blink) {
        ctx.fillStyle = 'rgba(255,170,40,0.9)';
        ctx.fillRect(mx + x + 140 + 372, HORIZON - 30 - 62, 16, 10);
        ctx.fillRect(mx + x + 140 + 2, HORIZON - 30 - 60, 10, 12);
      }
      // 監視器
      const cx = mx + x + 55;
      ctx.fillStyle = '#d8dde3'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
      ctx.fillRect(cx - 18, 150, 36, 20); ctx.strokeRect(cx - 18, 150, 36, 20);
      if (Math.sin(time * 2 + k) > 0.3) { ctx.fillStyle = '#ff3b3b'; ctx.beginPath(); ctx.arc(cx + 10, 160, 4, 0, TAU); ctx.fill(); }
    }
  } else if (id === 'roof') {
    if (Math.sin(time * 3) > 0) {
      ctx.fillStyle = '#ff3b3b';
      ctx.beginPath(); ctx.arc(mx + L.midW - 150, 158, 8, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,60,60,0.3)'; ctx.beginPath(); ctx.arc(mx + L.midW - 150, 158, 22, 0, TAU); ctx.fill();
    }
  } else {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const [x, ph] of [[300, 0], [L.midW - 400, 2]]) {
      const a = Math.sin(time * 0.5 + ph) * 0.5 - Math.PI / 2;
      const ox = mx + x, oy = HORIZON - 60;
      const g = ctx.createLinearGradient(ox, oy, ox + Math.cos(a) * 700, oy + Math.sin(a) * 700);
      g.addColorStop(0, 'rgba(255,250,210,0.28)'); g.addColorStop(1, 'rgba(255,250,210,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(ox, oy);
      ctx.lineTo(ox + Math.cos(a - 0.09) * 700, oy + Math.sin(a - 0.09) * 700);
      ctx.lineTo(ox + Math.cos(a + 0.09) * 700, oy + Math.sin(a + 0.09) * 700);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  // 觀眾：等著上場的同事站在後面加油
  if (crowd.length) {
    const n = crowd.length;
    for (let i = 0; i < n; i++) {
      const c = crowd[i];
      const sx = (VIEW_W / (n + 1)) * (i + 1) + (i % 2 ? 40 : -40);
      const jump = Math.max(0, Math.sin(time * (6 + (i % 3)) + i * 1.7)) * (6 + cheer * 16);
      drawChibi(ctx, { x: sx, y: HORIZON - 8 - jump, chara: c.chara, color: c.color, scale: 0.17, ring: null, ringW: 14, faceLeft: sx > VIEW_W / 2 });
    }
  }
  drawFloor(ctx, id, camX, time);
  // 天花板的日光燈（停車場）：有一支壞掉一直閃
  if (id === 'garage') {
    ctx.save();
    for (let i = 0; i < 4; i++) {
      const x = ((i * 520 - camX * 0.9) % (VIEW_W + 520) + VIEW_W + 520) % (VIEW_W + 520) - 260;
      const broken = i === 2 && (Math.sin(time * 23) > 0.6 || Math.sin(time * 3.1) > 0.85);
      ctx.fillStyle = '#2b2f38'; ctx.fillRect(x - 100, 0, 200, 18);
      ctx.fillStyle = broken ? '#6d747e' : '#eef8ff';
      ctx.fillRect(x - 90, 6, 180, 8);
      if (broken) continue;
      const g = ctx.createLinearGradient(0, 12, 0, 500);
      g.addColorStop(0, 'rgba(225,245,255,0.16)'); g.addColorStop(1, 'rgba(225,245,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(x - 90, 12); ctx.lineTo(x + 90, 12); ctx.lineTo(x + 240, 500); ctx.lineTo(x - 240, 500); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
}

// 近景：畫在機甲前面一點點的東西（停車場的冷光、夕陽光暈、夜港的霧）
export function drawStageFront(ctx, id, time) {
  if (id === 'garage') {
    ctx.fillStyle = 'rgba(150,200,210,0.05)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    // 畫面上緣：低低的天花板大樑
    ctx.fillStyle = 'rgba(30,33,40,0.55)';
    ctx.fillRect(0, 0, VIEW_W, 10);
  } else if (id === 'roof') {
    const g = ctx.createLinearGradient(0, 0, VIEW_W, 0);
    g.addColorStop(0, 'rgba(255,170,90,0.08)'); g.addColorStop(0.6, 'rgba(255,210,140,0)'); g.addColorStop(1, 'rgba(120,60,140,0.1)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  } else if (id === 'dock') {
    ctx.fillStyle = 'rgba(160,190,255,0.05)';
    ctx.fillRect(0, GROUND - 80, VIEW_W, 200);
  }
}

// ── 等候室縮圖 ───────────────────────────────────────
// 擺個姿勢給縮圖、截圖用的假選手
export function demoFighter(mech, x, dir, st = 'idle', extra = {}) {
  return { mech, chara: 'cat', name: '', color: '#fff', M: ROBOTS[mech], x, y: 0, dir, st, t: 30, m: null, mf: 0, side: dir > 0 ? 0 : 1, flash: 0, vx: 0, vy: 0, hitstun: 10, paint: 0, ...extra };
}
const thumbs = new Set();
export function drawFightThumb(canvas, stage = 'garage', { mechs = ['tank', 'ninja'] } = {}) {
  if (!canvas) return;
  const w = canvas.clientWidth || 320, h = canvas.clientHeight || 180;
  const dpr = Math.min(2, (typeof devicePixelRatio !== 'undefined' && devicePixelRatio) || 1);
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d');
  const k = Math.max(canvas.width / VIEW_W, canvas.height / VIEW_H);
  ctx.save();
  ctx.scale(k, k);
  ctx.translate((canvas.width / k - VIEW_W) / 2, (canvas.height / k - VIEW_H) / 2);
  const camX = (STAGE_W - VIEW_W) / 2;
  const id = stageById(typeof stage === 'string' ? stage : stage && stage.id).id;
  drawStage(ctx, id, camX, 1.2);
  const a = demoFighter(mechs[0], STAGE_W / 2 - 260, 1), b = demoFighter(mechs[1], STAGE_W / 2 + 260, -1);
  for (const f of [a, b]) { drawShadow(ctx, f.x - camX, 0); drawMech(ctx, f, f.x - camX, GROUND, 1.2); }
  drawStageFront(ctx, id, 1.2);
  ctx.restore();
  // 圖還沒載完：載完再畫一次
  if (!thumbs.has(canvas)) {
    thumbs.add(canvas);
    whenMechsLoaded(() => drawFightThumb(canvas, stage, { mechs }), mechs);
  }
}
export { STAGES };
