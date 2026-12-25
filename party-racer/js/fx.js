// 漫畫特效（賽車、大亂鬥、摔角、足球共用）：塵土、火花、彩帶、水花、碎片、星星、衝擊波、
// 狀聲字爆炸框、浮字、畫面震動，以及背景飄落物（花瓣、雪、落葉、風沙、強風）。
// 全部畫在世界座標（1600×900）裡；主機每個畫面呼叫 update(dt)，再分層呼叫 drawGround / drawAir。

import { INK, drawBurst } from './sprites.js';
import { drawMove } from './moves.js';

const FONT = 'system-ui, "PingFang TC", "Noto Sans TC", "Noto Sans CJK TC", sans-serif';
export const CONFETTI = ['#e23a2c', '#ffcf33', '#2a5db0', '#3fa34d', '#f5891f', '#ff70a6', '#fbf1d8'];
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

export class FX {
  constructor({ max = 500 } = {}) {
    this.max = max;
    this.textRot = 0;         // 畫面整個轉了 90 度時（直立手機的賽車），字要轉回來
    this.upY = 1;             // 2.5D：地板往後倒、上下壓扁時，字和爆炸框要拉回直立（= 1 / 壓扁比例）
    this.clear();
  }

  clear() {
    this.parts = [];
    this.moves = [];          // 出招特效（js/moves.js 的 playMove 加進來）
    this.pops = [];
    this.rings = [];
    this.texts = [];
    this.shakeT = 0; this.shakeDur = 0; this.shakeAmp = 0;
  }

  add(p) {
    if (this.parts.length >= this.max) this.parts.shift();
    p.age = 0;
    this.parts.push(p);
    return p;
  }

  // ── 預設效果 ──────────────────────────────────────

  // 塵土：淺色圓團＋細墨線，會膨脹、變淡（地面層）
  dust(x, y, { n = 5, color = '#efe4c8', speed = 50, size = 9, life = 0.6, vx = 0, vy = 0, spread = 8 } = {}) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = rnd(0.3, 1) * speed;
      this.add({ kind: 'dust', x: x + rnd(-spread, spread), y: y + rnd(-spread, spread) * 0.6, vx: vx + Math.cos(a) * v, vy: vy + Math.sin(a) * v * 0.6, drag: 3, size: size * rnd(0.7, 1.3), grow: 1.6, life: life * rnd(0.8, 1.2), color });
    }
  }

  // 火花：黃色短線（墨線描邊）沿速度方向
  sparks(x, y, { n = 10, color = '#ffd54f', speed = 320, life = 0.35, dir = null, arc = Math.PI * 2 } = {}) {
    for (let i = 0; i < n; i++) {
      const a = dir == null ? Math.random() * Math.PI * 2 : dir + (Math.random() - 0.5) * arc;
      const v = rnd(0.4, 1) * speed;
      this.add({ kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 5, life: life * rnd(0.7, 1.2), color, size: rnd(2, 3.5) });
    }
  }

  // 彩帶：旋轉翻面的小紙片，往上噴再飄落
  confetti(x, y, { n = 40, speed = 420, life = 2.4, colors = CONFETTI, up = 520, spread = 20, size = 1 } = {}) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = rnd(0.2, 1) * speed;
      this.add({
        kind: 'confetti', x: x + rnd(-spread, spread), y, z: 0, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.5, vz: rnd(0.4, 1) * up, g: 520, drag: 1.6,
        life: life * rnd(0.7, 1.2), color: pick(colors), size: rnd(7, 12) * size, rot: Math.random() * 6, spin: rnd(-12, 12), flip: rnd(6, 14),
      });
    }
  }

  // 水花：白色水滴往上噴再落下
  splash(x, y, { n = 16, color = '#e6f6fc', speed = 120, up = 300, life = 0.9 } = {}) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = rnd(0.3, 1) * speed;
      this.add({ kind: 'drop', x, y, z: 0, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6, vz: rnd(0.5, 1) * up, g: 900, drag: 0.5, life: life * rnd(0.7, 1.1), color, size: rnd(3, 6) });
    }
    this.ring(x, y, { r0: 10, r1: 70, life: 0.55, color: '#fff', w: 4, flat: 0.45 });
  }

  // 碎片：小方塊往上彈再落下（木屑、泥塊、彩漆）
  debris(x, y, { n = 8, colors = ['#c8955c', '#8a5a2b'], speed = 160, up = 260, life = 0.8, size = 5 } = {}) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = rnd(0.3, 1) * speed;
      this.add({ kind: 'chip', x, y, z: 0, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6, vz: rnd(0.4, 1) * up, g: 900, drag: 1, life: life * rnd(0.8, 1.2), color: pick(colors), size: size * rnd(0.7, 1.3), rot: Math.random() * 6, spin: rnd(-10, 10) });
    }
  }

  // 閃亮小星星（撿到道具、得分）
  stars(x, y, { n = 6, color = '#ffcf33', speed = 140, life = 0.7, size = 7 } = {}) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.4, v = rnd(0.6, 1) * speed;
      this.add({ kind: 'star', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 3.5, life: life * rnd(0.8, 1.2), color, size: size * rnd(0.8, 1.2), rot: Math.random() * 6, spin: rnd(-6, 6) });
    }
  }

  // 衝擊波：地上擴散的橢圓圈（flat：上下壓扁的比例）
  ring(x, y, { r0 = 10, r1 = 80, life = 0.4, color = INK, w = 4, flat = 1 } = {}) {
    this.rings.push({ x, y, r0, r1, life, age: 0, color, w, flat });
    if (this.rings.length > 24) this.rings.shift();
  }

  // 狀聲字爆炸框（BAM!、POW!）
  pop(x, y, text, { r = 32, fill = '#ffcf33', color = '#e23a2c', life = 0.65, dy = -50 } = {}) {
    this.pops.push({ x, y: y + dy, text, r, fill, color, life, age: 0, rot: (Math.random() - 0.5) * 0.5, seed: Math.floor(Math.random() * 1000) });
    while (this.pops.length > 8) this.pops.shift();
  }

  // 浮字：往上飄、淡出（+1、雙殺！）
  float(x, y, text, { color = '#ffcf33', size = 26, life = 1.1, rise = 60 } = {}) {
    this.texts.push({ x, y, text, color, size, life, rise, age: 0 });
    while (this.texts.length > 10) this.texts.shift();
  }

  // 畫面震動（像素）
  shake(amp = 8, dur = 0.3) {
    if (amp >= this.shakeAmp * (this.shakeT / (this.shakeDur || 1))) { this.shakeAmp = amp; this.shakeDur = dur; this.shakeT = dur; }
  }

  shakeOffset() {
    if (this.shakeT <= 0) return [0, 0];
    const k = this.shakeT / this.shakeDur;
    const a = this.shakeAmp * k * k;
    return [(Math.random() - 0.5) * 2 * a, (Math.random() - 0.5) * 2 * a];
  }

  // ── 更新與繪製 ────────────────────────────────────

  update(dt) {
    this.shakeT = Math.max(0, this.shakeT - dt);
    const keep = [];
    for (const p of this.parts) {
      p.age += dt;
      if (p.age >= p.life) continue;
      const d = Math.exp(-(p.drag || 0) * dt);
      p.vx *= d; p.vy *= d;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.vz !== undefined) {
        p.vz -= p.g * dt;
        p.z += p.vz * dt;
        if (p.z < 0) {
          if (p.kind === 'confetti') { p.z = 0; p.vz = 0; p.vx *= 0.5; p.vy *= 0.5; }
          else if (p.kind === 'chip') { p.z = 0; p.vz = -p.vz * 0.3; p.vx *= 0.6; p.vy *= 0.6; }
          else if (p.kind === 'paper') { p.z = 0; p.vz = 0; p.vx *= 0.3; p.vy *= 0.3; p.spin *= 0.2; }
          else { p.z = 0; p.age = p.life; }
        }
        // 彩帶落下時飄啊飄
        if (p.kind === 'confetti' && p.vz < 0) { p.vz = Math.max(p.vz, -90); p.x += Math.sin(p.age * 5 + p.rot) * 30 * dt; }
      }
      if (p.spin) p.rot += p.spin * dt;
      keep.push(p);
    }
    this.parts = keep;
    for (const list of [this.pops, this.rings, this.texts, this.moves]) for (const e of list) e.age += dt;
    this.moves = this.moves.filter((e) => e.age < e.life);
    this.pops = this.pops.filter((e) => e.age < e.life);
    this.rings = this.rings.filter((e) => e.age < e.life);
    this.texts = this.texts.filter((e) => e.age < e.life);
  }

  // 地面層：衝擊波、塵土（畫在角色下面）
  drawGround(ctx) {
    ctx.save();
    for (const r of this.rings) {
      const k = r.age / r.life;
      const rad = r.r0 + (r.r1 - r.r0) * (1 - (1 - k) * (1 - k));
      ctx.globalAlpha = 1 - k;
      ctx.strokeStyle = r.color; ctx.lineWidth = r.w * (1 - k * 0.6);
      ctx.beginPath(); ctx.ellipse(r.x, r.y, rad, rad * r.flat, 0, 0, Math.PI * 2); ctx.stroke();
    }
    for (const p of this.parts) {
      if (p.kind !== 'dust') continue;
      const k = p.age / p.life;
      const rad = p.size * (1 + k * p.grow);
      ctx.globalAlpha = (1 - k) * 0.85;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, rad, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.globalAlpha = (1 - k) * 0.45;
      ctx.beginPath(); ctx.arc(p.x, p.y, rad, Math.PI * 0.1, Math.PI * 1.1); ctx.stroke();
    }
    ctx.restore();
  }

  // 空中層：火花、彩帶、水花、碎片、星星，再上面是爆炸框和浮字
  drawAir(ctx) {
    ctx.save();
    ctx.lineCap = 'round';
    for (const p of this.parts) {
      const k = p.age / p.life;
      const y = p.y - (p.z || 0);
      switch (p.kind) {
        case 'spark': {
          const len = Math.min(26, Math.hypot(p.vx, p.vy) * 0.05 + 3);
          const sp = Math.hypot(p.vx, p.vy) || 1;
          const ux = p.vx / sp, uy = p.vy / sp;
          ctx.globalAlpha = 1 - k * 0.6;
          ctx.strokeStyle = INK; ctx.lineWidth = p.size + 2;
          ctx.beginPath(); ctx.moveTo(p.x, y); ctx.lineTo(p.x - ux * len, y - uy * len); ctx.stroke();
          ctx.strokeStyle = p.color; ctx.lineWidth = p.size;
          ctx.stroke();
          break;
        }
        case 'confetti': {
          ctx.globalAlpha = k > 0.8 ? (1 - k) / 0.2 : 1;
          ctx.save();
          ctx.translate(p.x, y); ctx.rotate(p.rot);
          ctx.scale(1, Math.cos(p.age * p.flip));
          ctx.fillStyle = p.color; ctx.strokeStyle = INK; ctx.lineWidth = 1;
          ctx.fillRect(-p.size / 2, -p.size * 0.3, p.size, p.size * 0.6);
          ctx.strokeRect(-p.size / 2, -p.size * 0.3, p.size, p.size * 0.6);
          ctx.restore();
          break;
        }
        case 'drop':
          ctx.globalAlpha = 1 - k * 0.5;
          ctx.fillStyle = p.color; ctx.strokeStyle = INK; ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.arc(p.x, y, p.size, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          break;
        case 'chip':
          ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
          ctx.save();
          ctx.translate(p.x, y); ctx.rotate(p.rot);
          ctx.fillStyle = p.color; ctx.strokeStyle = INK; ctx.lineWidth = 1.4;
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
          ctx.strokeRect(-p.size / 2, -p.size / 2, p.size, p.size);
          ctx.restore();
          break;
        case 'star':
          ctx.globalAlpha = 1 - k;
          starPath(ctx, p.x, y, p.size * (1 - k * 0.4), p.rot);
          ctx.fillStyle = p.color; ctx.fill();
          ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.stroke();
          break;
        case 'paper': {
          // 飛散的紙張：白紙＋幾條字的橫線，翻轉
          ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
          ctx.save();
          ctx.translate(p.x, y); ctx.rotate(p.rot);
          ctx.scale(1, 0.35 + 0.65 * Math.abs(Math.cos(p.age * 7 + p.rot)));
          const w = p.size, h = p.size * 1.3;
          ctx.fillStyle = '#fbf8ef'; ctx.strokeStyle = INK; ctx.lineWidth = 1.3;
          ctx.fillRect(-w / 2, -h / 2, w, h); ctx.strokeRect(-w / 2, -h / 2, w, h);
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          for (let i = 1; i <= 3; i++) { ctx.moveTo(-w / 2 + 2, -h / 2 + (h * i) / 4.2); ctx.lineTo(w / 2 - 2 - (i === 3 ? w * 0.3 : 0), -h / 2 + (h * i) / 4.2); }
          ctx.stroke();
          ctx.restore();
          break;
        }
        case 'puff': {
          // 泡沫／煙：會膨脹的圓團
          const rad = p.size * (1 + k * p.grow);
          ctx.globalAlpha = (1 - k) * 0.95;
          ctx.fillStyle = p.color;
          ctx.beginPath(); ctx.arc(p.x, y, rad, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(27,26,31,0.08)';
          ctx.beginPath(); ctx.arc(p.x + rad * 0.2, y + rad * 0.25, rad * 0.7, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = INK; ctx.lineWidth = 1.3; ctx.globalAlpha = (1 - k) * 0.6;
          ctx.beginPath(); ctx.arc(p.x, y, rad, Math.PI * 0.05, Math.PI * 1.05); ctx.stroke();
          break;
        }
        case 'feather':
          ctx.globalAlpha = k > 0.6 ? (1 - k) / 0.4 : 1;
          ctx.save();
          ctx.translate(p.x, y + Math.sin(p.age * 6 + p.rot) * 3); ctx.rotate(p.rot);
          ctx.fillStyle = p.color; ctx.strokeStyle = INK; ctx.lineWidth = 1.1;
          ctx.beginPath(); ctx.ellipse(0, 0, p.size, p.size * 0.38, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(-p.size, 0); ctx.lineTo(p.size * 0.8, 0); ctx.stroke();
          ctx.restore();
          break;
        default:
          break;
      }
    }
    ctx.restore();

    for (const m of this.moves) {
      if (this.upY === 1) { drawMove(ctx, m); continue; }
      ctx.save(); ctx.translate(m.x, m.y); ctx.scale(1, this.upY); ctx.translate(-m.x, -m.y);
      drawMove(ctx, m);
      ctx.restore();
    }

    this.drawPops(ctx);

    for (const e of this.texts) {
      const k = e.age / e.life;
      const scale = k < 0.12 ? 0.5 + (k / 0.12) * 0.7 : 1.2 - Math.min(0.2, (k - 0.12) * 0.6);
      ctx.save();
      ctx.translate(e.x, e.y);
      if (this.textRot) ctx.rotate(this.textRot);
      if (this.upY !== 1) ctx.scale(1, this.upY);
      ctx.translate(0, -e.rise * (1 - (1 - k) * (1 - k)));
      ctx.scale(scale, scale);
      ctx.globalAlpha = (k > 0.7 ? (1 - k) / 0.3 : 1) * FLOAT_ALPHA;
      ctx.font = `900 ${e.size}px "Bangers", ${FONT}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      ctx.lineWidth = e.size * 0.24; ctx.strokeStyle = INK;
      ctx.fillStyle = '#e23a2c';
      ctx.strokeText(e.text, 2, 3); ctx.fillText(e.text, 2, 3);
      ctx.strokeText(e.text, 0, 0);
      ctx.fillStyle = e.color;
      ctx.fillText(e.text, 0, 0);
      ctx.restore();
    }
  }
}

// 狀聲字爆炸框（SLAM!、POW!）：半透明，不要擋住角色。
// 先整張畫在另一張透明畫布上再一次貼上，框、字、外框疊在一起的地方才不會透出底下的線。
FX.prototype.drawPops = function drawPops(ctx) {
  if (!this.pops.length) return;
  const one = (c, e) => {
    const k = e.age / e.life;
    const pop = k < 0.15 ? 0.6 + (k / 0.15) * 0.5 : 1.1 - (k - 0.15) * 0.15;
    c.save();
    if (this.textRot) { c.translate(e.x, e.y); c.rotate(this.textRot); c.translate(-e.x, -e.y); }
    if (this.upY !== 1) { c.translate(e.x, e.y); c.scale(1, this.upY); c.translate(-e.x, -e.y); }
    drawBurst(c, e.x, e.y, e.r * pop, e.text, { fill: e.fill, textColor: e.color, rot: e.rot, seed: e.seed });
    c.restore();
  };
  const fade = (e) => {
    const k = e.age / e.life;
    return POP_ALPHA * (k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1);
  };
  const cv = ctx.canvas;
  if (typeof document === 'undefined' || !cv || !cv.width || !ctx.getTransform) {
    for (const e of this.pops) { ctx.save(); ctx.globalAlpha = fade(e); one(ctx, e); ctx.restore(); }
    return;
  }
  const L = this.popLayer || (this.popLayer = document.createElement('canvas'));
  if (L.width !== cv.width || L.height !== cv.height) { L.width = cv.width; L.height = cv.height; }
  const lc = L.getContext('2d');
  const m = ctx.getTransform();
  for (const e of this.pops) {
    lc.setTransform(1, 0, 0, 1, 0, 0);
    lc.clearRect(0, 0, L.width, L.height);
    lc.setTransform(m);
    one(lc, e);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = fade(e);
    ctx.drawImage(L, 0, 0);
    ctx.restore();
  }
};
const POP_ALPHA = 0.55;
const FLOAT_ALPHA = 0.78;   // 飄字（+1、雙殺！）也半透明，不擋角色

function starPath(ctx, x, y, r, rot = 0) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = rot + (i / 10) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
}

// ── 背景飄落物 ─────────────────────────────────────
// kind：petals 櫻花瓣、snow 雪、leaves 落葉、sand 風沙、wind 強風（摔角屋頂擂台）、bubbles 泡泡
// 風向可以隨時改（setWind），颱風擂台用它顯示風往哪裡吹。

const AMBIENT = {
  petals: { n: 36, colors: ['#ffc4d6', '#ff9fbe', '#fde3ec'], speed: [26, 50], fall: [22, 40], size: [5, 8] },
  snow: { n: 70, colors: ['#ffffff', '#eef6fb'], speed: [6, 18], fall: [30, 60], size: [2.5, 5] },
  leaves: { n: 22, colors: ['#e9a23b', '#d4622a', '#8fb84a', '#c9a33c'], speed: [30, 60], fall: [16, 30], size: [6, 9] },
  sand: { n: 60, colors: ['#e8cf96', '#d8b874', '#f3e2b6'], speed: [160, 280], fall: [-8, 8], size: [8, 18] },
  wind: { n: 34, colors: ['#ffffff'], speed: [520, 760], fall: [0, 0], size: [40, 90] },
  bubbles: { n: 18, colors: ['#ffffff'], speed: [-6, 6], fall: [-30, -14], size: [3, 7] },
  rain: { n: 110, colors: ['#e6f2f8', '#ffffff', '#bcd9e6'], speed: [40, 80], fall: [620, 820], size: [14, 26] },
  confetti: { n: 40, colors: ['#ffcf33', '#e23a2c', '#fbf1d8', '#ffb347'], speed: [8, 24], fall: [36, 64], size: [4, 7] },   // 尾牙的金紙彩帶
};

export class Ambient {
  constructor(kind, { W = 1600, H = 900, density = 1, alpha = 0.85 } = {}) {
    this.kind = kind;
    this.W = W; this.H = H;
    this.alpha = alpha;
    this.cfg = AMBIENT[kind];
    this.wind = 1;          // 風向（-1 往左、1 往右），強風也可以是任意角度
    this.windA = 0;
    this.strength = 1;
    this.list = [];
    if (!this.cfg) return;
    const n = Math.round(this.cfg.n * density);
    for (let i = 0; i < n; i++) this.list.push(this.spawn(true));
  }

  spawn(anywhere) {
    const c = this.cfg;
    return {
      x: anywhere ? Math.random() * this.W : (this.windDir() > 0 ? -60 : this.W + 60),
      y: Math.random() * this.H,
      sp: rnd(...c.speed), fall: rnd(...c.fall), size: rnd(...c.size),
      color: pick(c.colors), rot: Math.random() * 6, spin: rnd(-3, 3), phase: Math.random() * 6, life: Math.random(),
    };
  }

  windDir() { return Math.cos(this.windA) * this.wind >= 0 ? 1 : -1; }

  // 強風用：角度（弧度）與強度（0 = 停）
  setWind(angle, strength = 1) { this.windA = angle; this.strength = strength; }

  update(dt) {
    if (!this.cfg) return;
    const W = this.W, H = this.H, m = 90;
    const ca = Math.cos(this.windA), sa = Math.sin(this.windA);
    for (const f of this.list) {
      f.phase += dt * 2;
      f.rot += f.spin * dt;
      if (this.kind === 'rain') {
        f.vx = f.sp + ca * this.strength * 520;
        f.vy = f.fall + sa * this.strength * 520;
        f.x += f.vx * dt; f.y += f.vy * dt;
      } else if (this.kind === 'wind') {
        f.life += dt * 1.4;
        f.x += ca * f.sp * this.strength * dt;
        f.y += sa * f.sp * this.strength * dt;
        if (f.life > 1) { f.life = 0; f.x = Math.random() * W; f.y = Math.random() * H; }
      } else {
        f.x += (f.sp * this.wind + Math.sin(f.phase) * 12) * dt;
        f.y += f.fall * dt;
      }
      if (f.x < -m) f.x += W + m * 2; else if (f.x > W + m) f.x -= W + m * 2;
      if (f.y < -m) f.y += H + m * 2; else if (f.y > H + m) f.y -= H + m * 2;
    }
  }

  draw(ctx) {
    if (!this.cfg) return;
    ctx.save();
    ctx.globalAlpha = this.alpha;
    ctx.lineCap = 'round';
    for (const f of this.list) {
      switch (this.kind) {
        case 'petals': {
          ctx.save();
          ctx.translate(f.x, f.y); ctx.rotate(f.rot);
          ctx.scale(1, 0.55 + Math.abs(Math.sin(f.phase)) * 0.45);
          ctx.fillStyle = f.color; ctx.strokeStyle = 'rgba(27,26,31,0.55)'; ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, -f.size);
          ctx.quadraticCurveTo(f.size * 0.9, -f.size * 0.2, 0, f.size);
          ctx.quadraticCurveTo(-f.size * 0.9, -f.size * 0.2, 0, -f.size);
          ctx.fill(); ctx.stroke();
          ctx.restore();
          break;
        }
        case 'snow':
          ctx.fillStyle = f.color; ctx.strokeStyle = 'rgba(27,26,31,0.35)'; ctx.lineWidth = 0.8;
          ctx.beginPath(); ctx.arc(f.x, f.y, f.size, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          break;
        case 'leaves': {
          ctx.save();
          ctx.translate(f.x, f.y); ctx.rotate(f.rot);
          ctx.scale(1, 0.4 + Math.abs(Math.sin(f.phase)) * 0.6);
          ctx.fillStyle = f.color; ctx.strokeStyle = INK; ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(-f.size, 0);
          ctx.quadraticCurveTo(0, -f.size * 0.7, f.size, 0);
          ctx.quadraticCurveTo(0, f.size * 0.7, -f.size, 0);
          ctx.fill(); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(-f.size * 0.8, 0); ctx.lineTo(f.size * 0.8, 0); ctx.stroke();
          ctx.restore();
          break;
        }
        case 'sand':
          ctx.strokeStyle = f.color; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.x - f.size * this.wind, f.y + Math.sin(f.phase) * 2); ctx.stroke();
          break;
        case 'wind': {
          if (this.strength < 0.05) break;
          const a = Math.sin(f.life * Math.PI);
          const ca = Math.cos(this.windA), sa = Math.sin(this.windA);
          const len = f.size * (0.6 + this.strength * 0.6);
          ctx.globalAlpha = this.alpha * a * Math.min(1, this.strength);
          ctx.strokeStyle = INK; ctx.lineWidth = 4.5;
          const path = () => {
            ctx.beginPath();
            ctx.moveTo(f.x - ca * len, f.y - sa * len);
            ctx.quadraticCurveTo(f.x - sa * 10, f.y + ca * 10, f.x, f.y);
          };
          path(); ctx.stroke();
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.2;
          path(); ctx.stroke();
          break;
        }
        case 'rain': {
          const sp = Math.hypot(f.vx || 0, f.vy || 1) || 1;
          ctx.strokeStyle = f.color; ctx.lineWidth = 1.8;
          ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.x - (f.vx / sp) * f.size, f.y - (f.vy / sp) * f.size); ctx.stroke();
          break;
        }
        case 'confetti': {
          ctx.save();
          ctx.translate(f.x, f.y); ctx.rotate(f.rot);
          ctx.scale(1, 0.3 + Math.abs(Math.sin(f.phase * 1.5)) * 0.7);
          ctx.fillStyle = f.color;
          ctx.fillRect(-f.size * 0.6, -f.size, f.size * 1.2, f.size * 2);
          ctx.restore();
          break;
        }
        case 'bubbles':
          ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(f.x, f.y, f.size, 0, Math.PI * 2); ctx.stroke();
          break;
        default:
          break;
      }
    }
    ctx.restore();
  }
}
