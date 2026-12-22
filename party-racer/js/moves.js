// 出招特效：角色攻擊、出招時的動畫（照使用者給的動畫做的）。
//   橘貓   咖啡潑出去一道弧＋報告紙滿天飛
//   柴柴   衝鋒槍連發三下的火光、曳光、彈殼往後噴、槍口冒煙
//   躺平兔 球棒揮出一道金色的弧光，尾端一顆閃光
//   水豚   手上的蓮花發出金光（放射光芒＋光圈＋小星星）
//   浣熊   扳手揮一道銀色弧光，腳下冒電光，頭上飄 Z，枕頭羽毛亂飛
//   羊駝   滅火器噴出一大團白色泡沫，紙張亂飛
//
// 用法：playMove(fx, 角色 id, x, y, 方向角度, { scale, big })。
// x、y 是手的位置（世界座標）；角度是攻擊的方向；scale 1 大約配一個 100 單位高的角色；big＝必殺技版（更大更久）。
// 特效存在 fx.moves 裡，FX 會幫忙更新與畫（drawAir 那一層）。

import { INK } from './sprites.js';

const LIFE = { cat: 0.7, dog: 0.45, rabbit: 0.5, capybara: 0.8, raccoon: 0.65, alpaca: 0.8 };
const rnd = (a, b) => a + Math.random() * (b - a);

// 誰剛出招（主機收到攻擊事件時記一下，畫角色的地方看這個換成手上拿東西的圖）
const ATTACK = new Map();
const nowMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
export function markAttack(key) { ATTACK.set(key, nowMs()); }
export function attacking(key, ms = 420) {
  const t = ATTACK.get(key);
  return t !== undefined && nowMs() - t < ms;
}

// 每個角色出招時的狀聲字（必殺技的爆炸框用）
export const MOVE_WORDS = { cat: 'DEADLINE!', dog: 'BRATATA!', rabbit: 'HOME RUN!', capybara: 'ZEN…', raccoon: 'ZZZ!', alpaca: 'PANIC!' };

export function playMove(fx, chara, x, y, a = 0, { scale = 1, big = false } = {}) {
  if (!LIFE[chara]) chara = 'dog';
  const z = big ? 1.7 : 1;               // 特效本身放大幾倍（位置不跟著放大：槍口還是在槍口）
  const s = scale * z;                   // 粒子的大小、速度
  const m = { chara, x, y, a, s: scale, z, big, age: 0, life: LIFE[chara] * (big ? 1.35 : 1), seed: Math.random() * 1000 };
  fx.moves.push(m);
  const ca = Math.cos(a), sa = Math.sin(a);
  const fwd = (d, up = 0) => ({ x: x + ca * d * scale, y: y + sa * d * scale - up * scale });
  const n = big ? 2 : 1;
  switch (chara) {
    case 'cat': {
      // 咖啡滴＋報告紙
      for (let i = 0; i < 8 * n; i++) {
        const aa = a + rnd(-0.5, 0.4), v = rnd(160, 380) * s;
        fx.add({ kind: 'drop', x: x + ca * 20 * scale, y: y + sa * 20 * scale, vx: Math.cos(aa) * v, vy: Math.sin(aa) * v * 0.6, z: 14 * s, vz: rnd(80, 260) * s, g: 900, drag: 1.2, size: rnd(2.5, 4.5) * s, life: 0.8, color: '#7a4320' });
      }
      for (let i = 0; i < 5 * n; i++) paper(fx, x, y, a + rnd(-0.9, 0.9), s);
      break;
    }
    case 'dog': {
      // 彈殼往後上方噴（每一發一顆）
      for (let i = 0; i < 3 * n; i++) {
        const aa = a + Math.PI * 0.5 * (ca >= 0 ? -1 : 1) + rnd(-0.4, 0.4);
        fx.add({ kind: 'chip', x, y, vx: Math.cos(aa) * rnd(60, 140) * s - ca * 40 * s, vy: Math.sin(aa) * rnd(40, 90) * s, z: 12 * s, vz: rnd(180, 300) * s, g: 1100, drag: 1, size: 4 * s, life: 0.9, rot: rnd(0, 6), spin: rnd(-20, 20), color: '#e0b040' });
      }
      const p = fwd(30);
      for (let i = 0; i < 3 * n; i++) puff(fx, p.x, p.y, a + rnd(-0.4, 0.4), s * 0.6, '#d9d4c7', rnd(20, 60));
      break;
    }
    case 'rabbit': {
      const e = arcEnd(m, 46);
      fx.sparks(e.x, e.y, { n: 8 * n, speed: 260 * s, color: '#ffcf33', life: 0.35 });
      break;
    }
    case 'capybara': {
      const p = fwd(18, 6);
      fx.ring(p.x, p.y + 8 * s, { r0: 8 * s, r1: (big ? 140 : 80) * s, life: 0.6, w: 4, color: '#ffcf33', flat: 0.45 });
      for (let i = 0; i < 6 * n; i++) {
        fx.add({ kind: 'star', x: p.x + rnd(-24, 24) * s, y: p.y + rnd(-20, 10) * s, vx: rnd(-40, 40), vy: rnd(-90, -30), drag: 1, size: rnd(3.5, 6) * s, life: rnd(0.6, 1.0), rot: rnd(0, 6), spin: rnd(-4, 4), color: '#ffe27a' });
      }
      break;
    }
    case 'raccoon': {
      for (let i = 0; i < 5 * n; i++) {
        fx.add({ kind: 'feather', x: x - ca * 14 * scale, y: y + rnd(-6, 6) * scale, vx: rnd(-90, 90) * s, vy: rnd(-120, -30) * s, drag: 2.2, size: rnd(4, 6.5) * s, life: rnd(0.8, 1.3), rot: rnd(0, 6), spin: rnd(-5, 5), color: '#ffffff' });
      }
      fx.sparks(x, y + 34 * scale, { n: 6 * n, speed: 200 * s, color: '#ffe066', life: 0.3 });
      break;
    }
    case 'alpaca': {
      // 滅火器：一大團泡沫往前噴
      const p = fwd(24);
      for (let i = 0; i < 12 * n; i++) puff(fx, p.x, p.y, a + rnd(-0.38, 0.38), s, '#ffffff', rnd(200, 430));
      for (let i = 0; i < 2 * n; i++) paper(fx, x, y, a + Math.PI + rnd(-1, 1), s);
      break;
    }
    default:
      break;
  }
  return m;
}

function paper(fx, x, y, a, s) {
  const v = rnd(120, 300) * s;
  fx.add({ kind: 'paper', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6, z: rnd(10, 30) * s, vz: rnd(120, 300) * s, g: 380, drag: 1.6, size: rnd(8, 12) * s, life: rnd(0.9, 1.3), rot: rnd(0, 6), spin: rnd(-9, 9) });
}

function puff(fx, x, y, a, s, color, v) {
  fx.add({ kind: 'puff', x, y, vx: Math.cos(a) * v * s, vy: Math.sin(a) * v * s * 0.8, drag: 3.2, size: rnd(6, 10) * s, grow: 2.2, life: rnd(0.55, 0.95), color });
}

// 弧光的尾端在哪（世界座標）
function arcEnd(m, R) {
  const { ox, oy, flip } = frame(m);
  const end = 0.9;
  const lx = Math.cos(end) * R * m.s * m.z, ly = Math.sin(end) * R * m.s * m.z * flip;
  return { x: m.x + ox + Math.cos(m.a) * lx - Math.sin(m.a) * ly, y: m.y + oy + Math.sin(m.a) * lx + Math.cos(m.a) * ly };
}

function frame(m) {
  // 往左打的時候上下翻回來，讓「上面」還是上面
  return { ox: 0, oy: 0, flip: Math.cos(m.a) < 0 ? -1 : 1 };
}

// ── 畫 ─────────────────────────────────────────────

export function drawMove(ctx, m) {
  const k = m.age / m.life;
  ctx.save();
  ctx.translate(m.x, m.y);
  ctx.rotate(m.a);
  if (Math.cos(m.a) < 0) ctx.scale(1, -1);
  ctx.scale(m.s, m.s);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  switch (m.chara) {
    case 'cat': drawCoffee(ctx, k, m); break;
    case 'dog': drawGunfire(ctx, k, m); break;
    case 'rabbit': drawSwing(ctx, k, m, { R: 46, w: 16, from: -2.6, to: 0.9, outer: '#ffcf33', inner: '#fff7d1', glow: 'rgba(255,207,51,0.35)' }); break;
    case 'capybara': drawLotus(ctx, k, m); break;
    case 'raccoon': drawWrench(ctx, k, m); break;
    case 'alpaca': drawSpray(ctx, k, m); break;
    default: break;
  }
  ctx.restore();
}

const ease = (t) => 1 - (1 - t) * (1 - t);
const fadeOut = (k, from) => (k < from ? 1 : Math.max(0, 1 - (k - from) / (1 - from)));

// 揮擊的弧光：從 from 掃到 to（弧度，以 +x 為前方、-y 為上方），頭粗尾細
function drawSwing(ctx, k, m, { R, w, from, to, outer, inner, glow }) {
  R *= m.z; w *= m.z;
  const e = ease(Math.min(1, k / 0.32));
  const head = from + (to - from) * e;
  const tail = Math.max(from, head - 2.6);
  if (head - tail < 0.05) return;
  ctx.globalAlpha = fadeOut(k, 0.45);
  const N = 18;
  const pts = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, ang = tail + (head - tail) * t;
    const th = w * t * (0.4 + 0.6 * t);
    pts.push({ ang, ro: R + th * 0.35, ri: R - th * 0.65 });
  }
  const shape = () => {
    ctx.beginPath();
    for (const p of pts) ctx.lineTo(Math.cos(p.ang) * p.ro, Math.sin(p.ang) * p.ro);
    for (let i = pts.length - 1; i >= 0; i--) ctx.lineTo(Math.cos(pts[i].ang) * pts[i].ri, Math.sin(pts[i].ang) * pts[i].ri);
    ctx.closePath();
  };
  // 外面一圈淡淡的光暈
  ctx.save();
  ctx.lineWidth = w * 1.2; ctx.strokeStyle = glow;
  ctx.beginPath(); ctx.arc(0, 0, R, tail + (head - tail) * 0.3, head); ctx.stroke();
  ctx.restore();
  shape();
  ctx.fillStyle = outer; ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
  // 白色的芯
  ctx.save();
  ctx.beginPath();
  for (const p of pts.slice(Math.floor(N * 0.35))) ctx.lineTo(Math.cos(p.ang) * (p.ro * 0.55 + p.ri * 0.45), Math.sin(p.ang) * (p.ro * 0.55 + p.ri * 0.45));
  ctx.strokeStyle = inner; ctx.lineWidth = w * 0.28; ctx.stroke();
  ctx.restore();
  // 速度線
  ctx.strokeStyle = INK; ctx.lineWidth = 1.4; ctx.globalAlpha *= 0.7;
  for (const dr of [R + w * 0.9, R + w * 1.5]) {
    ctx.beginPath(); ctx.arc(0, 0, dr, Math.max(tail, head - 1.2), head - 0.15); ctx.stroke();
  }
  // 弧光頭上的閃光
  if (k > 0.22 && k < 0.6) {
    const hx = Math.cos(head) * R, hy = Math.sin(head) * R;
    const f = 1 - Math.abs((k - 0.36) / 0.16);
    flash(ctx, hx, hy, (8 + 10 * Math.max(0, f)) * m.z, 8, '#ffffff', '#ffcf33', m.seed);
  }
}

// 星形閃光（白芯＋外圈顏色＋墨線）
function flash(ctx, x, y, r, spikes, core, edge, seed = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(seed % 6.28);
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const a = (i / (spikes * 2)) * Math.PI * 2;
    const rr = i % 2 ? r * 0.38 : r * (0.8 + 0.2 * Math.sin(seed + i * 1.7));
    ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fillStyle = edge; ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = core;
  ctx.beginPath(); ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// 柴柴：三發的槍口火光＋曳光＋煙
function drawGunfire(ctx, k, m) {
  const t = k * m.life;
  const shots = m.big ? 5 : 3;
  for (let i = 0; i < shots; i++) {
    const t0 = i * 0.11;
    const dt = t - t0;
    if (dt < 0 || dt > 0.08) continue;
    const f = 1 - dt / 0.08;
    // 曳光
    ctx.strokeStyle = INK; ctx.lineWidth = 4;
    const len = (70 + i * 12) * m.z;
    ctx.beginPath(); ctx.moveTo(40, (i % 2) * 2 - 1); ctx.lineTo(40 + len, (i % 2) * 4 - 2); ctx.stroke();
    ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 2;
    ctx.stroke();
    flash(ctx, 30, 0, (12 + 8 * f) * m.z, 7, '#ffffff', '#ffcf33', m.seed + i * 3.1);
  }
  // 槍口的小煙
  if (k > 0.3) {
    ctx.globalAlpha = (1 - k) * 0.7;
    ctx.fillStyle = '#e6e1d6'; ctx.strokeStyle = INK; ctx.lineWidth = 1;
    for (let i = 0; i < 3; i++) {
      const r = 5 + k * 8 + i * 2;
      ctx.beginPath(); ctx.arc(30 + i * 9 + k * 10, -6 - i * 5 - k * 14, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  }
}

// 橘貓：咖啡潑出去的一道褐色弧
function drawCoffee(ctx, k, m) {
  drawSwing(ctx, k, m, { R: 34, w: 13, from: -2.0, to: 0.5, outer: '#8a4d22', inner: '#c98b54', glow: 'rgba(138,77,34,0.25)' });
  // 熱氣
  if (k < 0.8) {
    ctx.globalAlpha = (1 - k) * 0.8;
    ctx.strokeStyle = INK; ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i++) {
      const x = 4 + i * 8, y0 = -18 - k * 26;
      ctx.beginPath(); ctx.moveTo(x, y0);
      ctx.bezierCurveTo(x - 5, y0 - 6, x + 5, y0 - 10, x, y0 - 16);
      ctx.stroke();
    }
  }
}

// 水豚：蓮花金光
function drawLotus(ctx, k, m) {
  const cx = 18, cy = -6;
  const grow = ease(Math.min(1, k / 0.3));
  const alpha = fadeOut(k, 0.55);
  ctx.globalAlpha = alpha;
  // 光暈
  const R = (26 + 30 * grow) * m.z;
  const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, R);
  g.addColorStop(0, 'rgba(255,250,220,0.95)');
  g.addColorStop(0.45, 'rgba(255,216,107,0.55)');
  g.addColorStop(1, 'rgba(255,207,51,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
  // 放射光芒（慢慢轉）
  const rays = 14;
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2 + k * 0.8;
    const L = (i % 2 ? 34 : 58) * grow * m.z;
    const w = i % 2 ? 0.05 : 0.08;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a - w) * 10, cy + Math.sin(a - w) * 10);
    ctx.lineTo(cx + Math.cos(a) * (10 + L), cy + Math.sin(a) * (10 + L));
    ctx.lineTo(cx + Math.cos(a + w) * 10, cy + Math.sin(a + w) * 10);
    ctx.closePath();
    ctx.fillStyle = i % 2 ? 'rgba(255,240,170,0.9)' : 'rgba(255,207,51,0.9)';
    ctx.fill();
  }
  // 蓮花（五片花瓣）
  const ls = (0.6 + 0.4 * grow) * (m.big ? 1.4 : 1);
  ctx.save();
  ctx.translate(cx, cy); ctx.scale(ls, ls);
  for (const [a, c] of [[-1.15, '#ffd2df'], [1.15, '#ffd2df'], [-0.55, '#ffe8ef'], [0.55, '#ffe8ef'], [0, '#ffffff']]) {
    ctx.save(); ctx.rotate(a);
    ctx.beginPath(); ctx.ellipse(0, -9, 4.5, 10, 0, 0, Math.PI * 2);
    ctx.fillStyle = c; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = '#ffcf33';
  ctx.beginPath(); ctx.arc(0, -2, 3, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// 浣熊：扳手的銀色弧光＋腳下電光＋Z
function drawWrench(ctx, k, m) {
  drawSwing(ctx, k, m, { R: 38, w: 13, from: -2.2, to: 0.7, outer: '#cfd6de', inner: '#ffffff', glow: 'rgba(207,214,222,0.35)' });
  // 腳下的電光（地面上往外放射的鋸齒）
  if (k < 0.55) {
    ctx.save();
    ctx.globalAlpha = 1 - k / 0.55;
    const flick = Math.floor(k * 30) % 2;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + flick * 0.3;
      const L = (18 + 14 * ease(Math.min(1, k / 0.2))) * (m.big ? 1.3 : 1);
      ctx.beginPath();
      ctx.moveTo(-6 + Math.cos(a) * 6, 34 + Math.sin(a) * 2.5);
      for (let j = 1; j <= 3; j++) {
        const d = 6 + (L * j) / 3, side = j % 2 ? 3 : -3;
        ctx.lineTo(-6 + Math.cos(a) * d - Math.sin(a) * side, 34 + (Math.sin(a) * d + Math.cos(a) * side) * 0.4);
      }
      ctx.strokeStyle = INK; ctx.lineWidth = 3.5; ctx.stroke();
      ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 1.8; ctx.stroke();
    }
    ctx.restore();
  }
  // Z 往上飄
  ctx.globalAlpha = fadeOut(k, 0.5);
  ctx.font = `900 ${m.big ? 18 : 14}px "Bangers", system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let i = 0; i < 3; i++) {
    const kk = Math.max(0, k * 1.4 - i * 0.18);
    if (kk <= 0) continue;
    const x = -14 + i * 9, y = -40 - kk * 40 - i * 6;
    ctx.save(); ctx.translate(x, y);
    if (Math.cos(m.a) < 0) ctx.scale(1, -1);
    ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.strokeText('Z', 0, 0);
    ctx.fillStyle = '#7fb3ff'; ctx.fillText('Z', 0, 0);
    ctx.restore();
  }
}

// 羊駝：滅火器噴嘴的白色噴流（一道錐形，前端是一團團泡沫）
function drawSpray(ctx, k, m) {
  if (k > 0.55) return;
  const f = k < 0.35 ? 1 : 1 - (k - 0.35) / 0.2;
  const L = (55 + 45 * ease(Math.min(1, k / 0.15))) * m.z;
  const W = 16 * m.z;
  const wob = Math.sin(k * 60) * 2;
  ctx.globalAlpha = f;
  const cone = () => {
    ctx.beginPath();
    ctx.moveTo(22, -3);
    ctx.quadraticCurveTo(22 + L * 0.5, -W * 0.6 - wob, 22 + L, -W - wob);
    ctx.lineTo(22 + L, W + wob);
    ctx.quadraticCurveTo(22 + L * 0.5, W * 0.6 + wob, 22, 3);
    ctx.closePath();
  };
  cone();
  ctx.fillStyle = '#ffffff'; ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.stroke();
  // 前端一團團的泡沫
  const rand = mulberry(m.seed);
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    const x = 22 + L + rand() * 8 - 4, y = -W + t * W * 2 + (rand() - 0.5) * 6;
    const r = (7 + rand() * 6) * m.z;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 1.3; ctx.stroke();
  }
  // 中間淡藍的線條（噴出去的速度感）
  ctx.strokeStyle = 'rgba(126,180,210,0.7)'; ctx.lineWidth = 1.5;
  for (const dy of [-0.35, 0.1, 0.45]) {
    ctx.beginPath(); ctx.moveTo(30, dy * 4); ctx.lineTo(22 + L * 0.85, dy * W * 1.3); ctx.stroke();
  }
  flash(ctx, 22, 0, 7 * m.z, 6, '#ffffff', '#dfeff7', m.seed);
}

function mulberry(seed) {
  let a = Math.floor(seed * 1000) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
