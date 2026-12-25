// 泛舟的畫面：第三人稱，從船隊後上方往下游看（假 3D：河道從遠到近一段一段畫上去）。
// 世界座標是 1600×900 的畫面；河上的位置用公尺（x 左右、z 往下游、y 高度）。
// 主機畫面和等候室的預覽圖共用。

import { RIVER, RAFT, OBSTACLES, riverX, RaftMatch } from './raft.js';
import { drawChibi, drawNameTag, INK } from './sprites.js';
import { drawLifeRing } from './gags.js';
import { charaImage } from './characters.js';

export const WORLD_W = 1600, WORLD_H = 900;
// 攝影機：高度、在最後一排船後面多遠、焦距、地平線、看多遠、彎道畫多彎
export const CAM = { h: 4.4, back: 7.2, F: 720, horizon: 290, far: 185, near: 1.6, bend: 0.45 };
const CX = WORLD_W / 2;
const FONT = 'system-ui, "PingFang TC", "Noto Sans TC", "Noto Sans CJK TC", sans-serif';
const COMIC = '"Bangers", ' + FONT;

const START_Z = 7;
const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const slopeAt = (z, seed) => riverX(z + 0.5, seed) - riverX(z - 0.5, seed);

// ── 攝影機與投影 ───────────────────────────────────

export function makeCamera(m) {
  const c = m.dist;
  return {
    z: c - (m.ranks - 1) * RAFT.rankGap - CAM.back,
    c, seed: m.seed,
    x0: riverX(c, m.seed), d0: slopeAt(c, m.seed),
    heading: Math.atan(slopeAt(c, m.seed)),
  };
}

// 河道中心在 z 處偏離鏡頭正前方多少（公尺）：只畫彎的部分，鏡頭跟著河轉
function offAt(cam, z) {
  return CAM.bend * (riverX(z, cam.seed) - cam.x0 - cam.d0 * (z - cam.c));
}

// 河上的一點 → 畫面上的位置。s：那個距離每公尺幾個像素
export function project(cam, x, y, z) {
  const dz = z - cam.z;
  if (dz < CAM.near) return null;
  const s = CAM.F / dz;
  const o = 760 * Math.tanh((offAt(cam, z) * s) / 760);
  return { x: CX + o + x * s, y: CAM.horizon + (CAM.h - y) * s, s, dz };
}

// ── 小工具 ─────────────────────────────────────────

function poly(ctx, pts) {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
  ctx.closePath();
}
function ellipse(ctx, x, y, rx, ry) {
  ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, Math.PI * 2);
}
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
const lw = (s, k = 0.045, min = 1.2) => Math.max(min, s * k);

// 船的底面：圓角長方形（世界座標的點）
function raftShape(x, z, hw, hl, r) {
  const pts = [];
  const corners = [[x + hw - r, z + hl - r, 0], [x - hw + r, z + hl - r, Math.PI / 2], [x - hw + r, z - hl + r, Math.PI], [x + hw - r, z - hl + r, Math.PI * 1.5]];
  for (const [cx, cz, a0] of corners) {
    for (let i = 0; i <= 4; i++) {
      const a = a0 + (i / 4) * (Math.PI / 2);
      pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
    }
  }
  return pts;
}
// 船靠鏡頭這一半的邊（從左邊中間繞過船尾到右邊中間）
function raftNear(x, z, hw, hl, r) {
  const pts = [[x - hw, z]];
  for (const [cx, cz, a0] of [[x - hw + r, z - hl + r, Math.PI], [x + hw - r, z - hl + r, Math.PI * 1.5]]) {
    for (let i = 0; i <= 4; i++) {
      const a = a0 + (i / 4) * (Math.PI / 2);
      pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
    }
  }
  pts.push([x + hw, z]);
  return pts;
}
const projAll = (cam, pts, y) => pts.map(([x, z]) => { const p = project(cam, x, y, z); return p ? [p.x, p.y] : null; });

// ── 天空、遠山 ─────────────────────────────────────

function drawSky(ctx, cam, t) {
  const H = CAM.horizon;
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#58b0d6'); g.addColorStop(0.6, '#a8dbe8'); g.addColorStop(1, '#fbe6b6');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, WORLD_W, H + 4);
  // 太陽（隨河轉彎慢慢移動）
  const sx = ((1180 - cam.heading * 700) % 1900 + 1900) % 1900 - 150;
  ctx.fillStyle = 'rgba(255,240,190,0.55)';
  ellipse(ctx, sx, 92, 78, 78); ctx.fill();
  ctx.fillStyle = '#ffd95a'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ellipse(ctx, sx, 92, 46, 46); ctx.fill(); ctx.stroke();
  // 雲
  for (let i = 0; i < 5; i++) {
    const x = ((hash(i * 3.1) * 1900 + t * (8 + i * 3) - cam.heading * 500) % 1900 + 1900) % 1900 - 150;
    const y = 40 + hash(i * 7.7) * 120;
    const w = 70 + hash(i * 5.3) * 80;
    ctx.fillStyle = '#fbf1d8'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(x, y, w, w * 0.32, 0, Math.PI, 0);
    ctx.ellipse(x - w * 0.35, y - w * 0.12, w * 0.4, w * 0.3, 0, Math.PI, 0);
    ctx.ellipse(x + w * 0.3, y - w * 0.18, w * 0.45, w * 0.36, 0, Math.PI, 0);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  // 兩層遠山（往左右滑：河轉彎的感覺）
  const layer = (base, amp, shift, color, seed) => {
    ctx.fillStyle = color; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(-20, H + 4);
    for (let x = -20; x <= WORLD_W + 20; x += 16) {
      const u = ((x + shift) / WORLD_W) * Math.PI * 2;
      const y = base - amp * (0.55 + 0.25 * Math.sin(u * 2 + seed) + 0.15 * Math.sin(u * 5 + seed * 2) + 0.08 * Math.sin(u * 11 + seed));
      ctx.lineTo(x, y);
    }
    ctx.lineTo(WORLD_W + 20, H + 4); ctx.closePath(); ctx.fill(); ctx.stroke();
  };
  layer(H - 10, 120, -cam.heading * 600, '#8fb7c9', 1.3);
  layer(H + 2, 70, -cam.heading * 1000, '#5d9a7a', 4.1);
  // 地平線上的樹林
  ctx.fillStyle = '#2f6b3a';
  ctx.beginPath(); ctx.moveTo(0, H + 4);
  for (let x = 0; x <= WORLD_W; x += 12) {
    const u = x - cam.heading * 1400;
    ctx.lineTo(x, H - 6 - 10 * Math.abs(Math.sin(u * 0.05)) - 6 * hash(Math.floor(u / 12)));
  }
  ctx.lineTo(WORLD_W, H + 4); ctx.closePath(); ctx.fill();
}

// ── 地面：草地、河岸、水面（遠到近一段一段畫） ──────────

const GRASS = ['#5aa64a', '#4f9a41'];
const BANK = ['#e6c88c', '#d6b273'];
const WATER = ['#3ea6d4', '#3599c6'];

function drawGround(ctx, cam, m) {
  const L = 3, B = RIVER.half, E = 1.4;
  const zNear = cam.z + CAM.near + 0.01;
  let z1 = Math.ceil((cam.z + CAM.far) / L) * L;
  ctx.fillStyle = GRASS[1];
  ctx.fillRect(0, CAM.horizon, WORLD_W, WORLD_H - CAM.horizon);
  while (z1 > zNear) {
    const z0 = Math.max(zNear, z1 - L);
    const a = project(cam, 0, 0, z0), b = project(cam, 0, 0, z1);
    const k = Math.floor(z0 / L + 1e-6) & 1;
    const band = (lat0, lat1, color) => {
      ctx.fillStyle = color;
      poly(ctx, [[a.x + lat0 * a.s, a.y + 0.5], [a.x + lat1 * a.s, a.y + 0.5], [b.x + lat1 * b.s, b.y - 0.5], [b.x + lat0 * b.s, b.y - 0.5]]);
      ctx.fill();
    };
    ctx.fillStyle = GRASS[k];
    ctx.fillRect(0, b.y - 0.5, WORLD_W, a.y - b.y + 1);
    band(-B - E, B + E, BANK[k]);
    band(-B, B, WATER[k]);
    // 岸邊的白浪
    ctx.globalAlpha = 0.75;
    band(-B, -B + 0.35, '#e8f7fc');
    band(B - 0.35, B, '#e8f7fc');
    ctx.globalAlpha = 1;
    z1 = z0;
  }
  // 水面上的波紋（固定在河上，往船這邊流過來，看得出速度）
  ctx.lineCap = 'round';
  const C = 5;
  for (let i = Math.ceil((cam.z + 100) / C); i >= Math.floor(zNear / C); i--) {
    for (let j = 0; j < 3; j++) {
      const z = i * C + hash(i * 5 + j * 17) * C;
      const lat = (hash(i * 11 + j * 3) - 0.5) * 2 * (B - 0.8);
      const p = project(cam, lat, 0, z);
      if (!p) continue;
      const w = (0.5 + hash(i * 13 + j) * 0.9) * p.s;
      ctx.strokeStyle = j === 2 ? 'rgba(20,80,130,0.25)' : 'rgba(255,255,255,0.55)';
      ctx.lineWidth = Math.max(1, p.s * 0.07);
      if (j === 2) {
        // 深色的流線
        const q = project(cam, lat, 0, z + 2.2);
        if (q) { ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke(); }
      } else {
        ctx.beginPath();
        ctx.moveTo(p.x - w, p.y);
        ctx.quadraticCurveTo(p.x - w / 2, p.y - w * 0.18, p.x, p.y);
        ctx.quadraticCurveTo(p.x + w / 2, p.y + w * 0.18, p.x + w, p.y);
        ctx.stroke();
      }
    }
  }
  // 遠處的霧
  const yFog = CAM.horizon + (CAM.h * CAM.F) / 60;
  const g = ctx.createLinearGradient(0, CAM.horizon, 0, yFog);
  g.addColorStop(0, 'rgba(230,240,235,0.7)'); g.addColorStop(1, 'rgba(230,240,235,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, CAM.horizon - 1, WORLD_W, yFog - CAM.horizon + 1);
  // 起點、終點線（水上的格子）
  for (const [z, kind] of [[START_Z, 'start'], [m.level.length, 'finish']]) {
    const a = project(cam, 0, 0.02, z - 0.6), b = project(cam, 0, 0.02, z + 0.6);
    if (!a || !b) continue;
    const n = 14;
    for (let i = 0; i < n; i++) {
      for (let r = 0; r < 2; r++) {
        if ((i + r) % 2) continue;
        const l0 = -B + (2 * B * i) / n, l1 = -B + (2 * B * (i + 1)) / n;
        const p0 = r ? a : project(cam, 0, 0.02, z), p1 = r ? project(cam, 0, 0.02, z) : b;
        if (!p0 || !p1) continue;
        ctx.fillStyle = kind === 'finish' ? '#fbf1d8' : 'rgba(251,241,216,0.8)';
        poly(ctx, [[p0.x + l0 * p0.s, p0.y], [p0.x + l1 * p0.s, p0.y], [p1.x + l1 * p1.s, p1.y], [p1.x + l0 * p1.s, p1.y]]);
        ctx.fill();
      }
    }
  }
}

// ── 岸上的裝飾：樹、蘆葦、大石頭、距離牌、起終點拱門 ─────

function sceneryItems(cam, m, out) {
  const B = RIVER.half;
  const C = 7;
  for (let i = Math.floor((cam.z + CAM.near) / C); i <= Math.ceil((cam.z + CAM.far) / C); i++) {
    for (const side of [-1, 1]) {
      const h = hash(i * 7 + side * 3.3);
      const z = i * C + hash(i * 5 + side) * C;
      const lat = side * (B + 2.2 + hash(i * 13 + side * 2) * 10);
      const kind = h < 0.45 ? 'pine' : h < 0.75 ? 'round' : h < 0.88 ? 'boulder' : 'bush';
      out.push({ z, draw: (ctx) => drawTree(ctx, cam, lat, z, kind, i * 2 + side) });
      if (hash(i * 3 + side * 9) < 0.55) {
        const zr = z + C * 0.4;
        out.push({ z: zr, draw: (ctx) => drawReeds(ctx, cam, side * (B + 0.5 + hash(i + side) * 0.6), zr) });
      }
    }
  }
  // 每 100 公尺一塊距離牌
  for (let d = Math.ceil((cam.z + CAM.near) / 100) * 100; d < cam.z + CAM.far; d += 100) {
    if (d <= 0 || d >= m.level.length) continue;
    out.push({ z: d, draw: (ctx) => drawSign(ctx, cam, -(B + 1.7), d, `${d}m`) });
  }
  for (const [z, text, kind] of [[START_Z, 'START', 'start'], [m.level.length, 'FINISH', 'finish']]) {
    if (z > cam.z + CAM.near && z < cam.z + CAM.far) out.push({ z, draw: (ctx) => drawArch(ctx, cam, z, text, kind) });
  }
}

function drawTree(ctx, cam, lat, z, kind, seed) {
  const p = project(cam, lat, 0, z);
  if (!p || p.x < -400 || p.x > WORLD_W + 400) return;
  const s = p.s;
  ctx.strokeStyle = INK; ctx.lineWidth = lw(s, 0.06);
  ctx.lineJoin = 'round';
  const fade = p.dz > CAM.far * 0.8 ? 1 - (p.dz - CAM.far * 0.8) / (CAM.far * 0.2) : 1;
  ctx.globalAlpha = Math.max(0, fade);
  if (kind === 'pine') {
    const H = (5 + hash(seed) * 3) * s, W = (1.6 + hash(seed + 1) * 0.6) * s;
    ctx.fillStyle = '#7a4a22';
    ctx.fillRect(p.x - W * 0.08, p.y - H * 0.25, W * 0.16, H * 0.25);
    for (let i = 0; i < 3; i++) {
      const y0 = p.y - H * (0.2 + i * 0.25), y1 = y0 - H * 0.42;
      const w = W * (1 - i * 0.25);
      ctx.fillStyle = i % 2 ? '#3f8a46' : '#2f6b3a';
      poly(ctx, [[p.x - w, y0], [p.x + w, y0], [p.x, y1]]); ctx.fill(); ctx.stroke();
    }
  } else if (kind === 'round') {
    const H = (4 + hash(seed) * 2.5) * s, R = (1.5 + hash(seed + 2) * 0.8) * s;
    ctx.fillStyle = '#7a4a22';
    ctx.fillRect(p.x - R * 0.12, p.y - H * 0.55, R * 0.24, H * 0.55);
    ctx.strokeRect(p.x - R * 0.12, p.y - H * 0.55, R * 0.24, H * 0.55);
    ctx.fillStyle = '#4f9a41';
    ellipse(ctx, p.x, p.y - H * 0.62, R, R * 0.9); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#6cb85a';
    ellipse(ctx, p.x - R * 0.3, p.y - H * 0.72, R * 0.45, R * 0.35); ctx.fill();
  } else if (kind === 'boulder') {
    const R = (0.9 + hash(seed) * 0.8) * s;
    ctx.fillStyle = '#9a96a3';
    ctx.beginPath(); ctx.ellipse(p.x, p.y, R, R * 0.8, 0, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#c3c0cc';
    ellipse(ctx, p.x - R * 0.35, p.y - R * 0.5, R * 0.25, R * 0.15); ctx.fill();
  } else {
    const R = (0.9 + hash(seed) * 0.5) * s;
    ctx.fillStyle = '#3f8a46';
    ctx.beginPath();
    ctx.ellipse(p.x - R * 0.5, p.y, R * 0.6, R * 0.6, 0, Math.PI, 0);
    ctx.ellipse(p.x + R * 0.4, p.y, R * 0.7, R * 0.75, 0, Math.PI, 0);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawReeds(ctx, cam, lat, z) {
  const p = project(cam, lat, 0, z);
  if (!p || p.x < -100 || p.x > WORLD_W + 100) return;
  const s = p.s;
  ctx.strokeStyle = '#4c7a2e'; ctx.lineWidth = lw(s, 0.05, 1); ctx.lineCap = 'round';
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath(); ctx.moveTo(p.x + i * 0.12 * s, p.y);
    ctx.quadraticCurveTo(p.x + i * 0.2 * s, p.y - 0.7 * s, p.x + i * 0.32 * s, p.y - (1 + Math.abs(i) * -0.15) * s);
    ctx.stroke();
  }
  ctx.fillStyle = '#7a4a22';
  for (const i of [-1, 1]) { ellipse(ctx, p.x + i * 0.3 * s, p.y - 0.95 * s, 0.05 * s, 0.16 * s); ctx.fill(); }
}

function drawSign(ctx, cam, lat, z, text) {
  const p = project(cam, lat, 0, z);
  if (!p) return;
  const s = p.s;
  ctx.fillStyle = '#7a4a22'; ctx.strokeStyle = INK; ctx.lineWidth = lw(s, 0.05);
  ctx.fillRect(p.x - 0.07 * s, p.y - 1.6 * s, 0.14 * s, 1.6 * s);
  const w = 1.5 * s, h = 0.7 * s, y = p.y - 2.1 * s;
  ctx.fillStyle = '#fbf1d8';
  ctx.fillRect(p.x - w / 2, y - h / 2, w, h); ctx.strokeRect(p.x - w / 2, y - h / 2, w, h);
  ctx.strokeStyle = '#e23a2c'; ctx.lineWidth = lw(s, 0.05);
  ctx.strokeRect(p.x - w / 2 + 0.08 * s, y - h / 2 + 0.08 * s, w - 0.16 * s, h - 0.16 * s);
  if (s > 6) {
    ctx.font = `${Math.round(0.45 * s)}px ${COMIC}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = INK;
    ctx.fillText(text, p.x, y + 0.03 * s);
  }
}

function drawArch(ctx, cam, z, text, kind) {
  const B = RIVER.half + 0.8;
  const a = project(cam, -B, 0, z), b = project(cam, B, 0, z);
  if (!a || !b) return;
  const s = a.s;
  ctx.strokeStyle = INK; ctx.lineWidth = lw(s, 0.05);
  for (const p of [a, b]) {
    ctx.fillStyle = '#e23a2c';
    ctx.fillRect(p.x - 0.18 * s, p.y - 5 * s, 0.36 * s, 5 * s);
    ctx.strokeRect(p.x - 0.18 * s, p.y - 5 * s, 0.36 * s, 5 * s);
  }
  const y0 = a.y - 5 * s, y1 = a.y - 3.9 * s;
  // 格子旗布條
  const n = 24;
  for (let i = 0; i < n; i++) {
    for (let r = 0; r < 2; r++) {
      ctx.fillStyle = (i + r) % 2 ? INK : '#fbf1d8';
      const x0 = a.x + ((b.x - a.x) * i) / n, x1 = a.x + ((b.x - a.x) * (i + 1)) / n;
      ctx.fillRect(x0, y0 + ((y1 - y0) * r) / 2, x1 - x0 + 0.5, (y1 - y0) / 2 + 0.5);
    }
  }
  ctx.strokeRect(a.x, y0, b.x - a.x, y1 - y0);
  const tw = Math.min(b.x - a.x, 6 * s);
  ctx.fillStyle = kind === 'finish' ? '#ffcf33' : '#2a5db0';
  const cx = (a.x + b.x) / 2;
  ctx.fillRect(cx - tw / 2, y0 - 0.15 * s, tw, y1 - y0 + 0.3 * s);
  ctx.strokeRect(cx - tw / 2, y0 - 0.15 * s, tw, y1 - y0 + 0.3 * s);
  if (s > 4) {
    ctx.font = `${Math.round(0.95 * s)}px ${COMIC}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = lw(s, 0.08, 2); ctx.strokeStyle = INK;
    ctx.fillStyle = kind === 'finish' ? '#e23a2c' : '#fbf1d8';
    ctx.strokeText(text, cx, (y0 + y1) / 2 + 0.05 * s);
    ctx.fillText(text, cx, (y0 + y1) / 2 + 0.05 * s);
  }
}

// ── 障礙物 ─────────────────────────────────────────

function foam(ctx, x, y, w, s, t, seed) {
  ctx.fillStyle = 'rgba(240,250,255,0.8)';
  ellipse(ctx, x, y, w * 1.25, Math.max(2, w * 0.28)); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = lw(s, 0.06, 1);
  for (let i = 0; i < 3; i++) {
    const k = ((t * 1.4 + i / 3 + seed) % 1);
    ctx.globalAlpha = 1 - k;
    ellipse(ctx, x, y, w * (1.3 + k * 0.7), w * (0.3 + k * 0.16)); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawRock(ctx, cam, o, t) {
  const p = project(cam, o.x, 0, o.z);
  if (!p) return;
  const s = p.s, W = o.w * s, H = o.w * 1.35 * s;
  foam(ctx, p.x, p.y, W, s, t, o.id * 0.37);
  const pts = [];
  for (let i = 0; i <= 12; i++) {
    const a = Math.PI - (i / 12) * Math.PI;
    const k = 0.86 + 0.2 * hash(o.id * 11 + i);
    pts.push([p.x + Math.cos(a) * W * k, p.y - Math.sin(a) * H * k]);
  }
  pts.push([p.x + W * 0.95, p.y + W * 0.08], [p.x - W * 0.95, p.y + W * 0.08]);
  ctx.fillStyle = '#8d8998';
  poly(ctx, pts); ctx.fill();
  // 右邊的陰影、左上的亮面
  ctx.save(); poly(ctx, pts); ctx.clip();
  ctx.fillStyle = '#6a6677';
  ctx.beginPath(); ctx.ellipse(p.x + W * 0.55, p.y - H * 0.25, W * 0.7, H * 0.95, 0.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c6c3cf';
  ctx.beginPath(); ctx.ellipse(p.x - W * 0.35, p.y - H * 0.7, W * 0.32, H * 0.18, -0.3, 0, Math.PI * 2); ctx.fill();
  // 濕掉的下緣
  ctx.fillStyle = 'rgba(30,40,60,0.35)';
  ctx.fillRect(p.x - W * 1.2, p.y - H * 0.12, W * 2.4, H * 0.3);
  ctx.restore();
  ctx.strokeStyle = INK; ctx.lineWidth = lw(s, 0.06, 1.5); ctx.lineJoin = 'round';
  poly(ctx, pts); ctx.stroke();
  // 裂縫
  ctx.lineWidth = lw(s, 0.03, 1);
  ctx.beginPath(); ctx.moveTo(p.x + W * 0.1, p.y - H * 0.9); ctx.lineTo(p.x + W * 0.2, p.y - H * 0.55); ctx.lineTo(p.x + W * 0.05, p.y - H * 0.35); ctx.stroke();
  // 前面濺起的水
  ctx.fillStyle = '#fff';
  for (let i = 0; i < 4; i++) {
    const a = Math.PI * (0.15 + i * 0.23);
    const bob = Math.sin(t * 9 + i * 2 + o.id) * 0.06 * s;
    ellipse(ctx, p.x + Math.cos(a + Math.PI) * W * 1.05, p.y - 0.05 * s + bob, 0.12 * s, 0.08 * s); ctx.fill();
  }
}

function drawLog(ctx, cam, o, t, wall) {
  const R = wall ? 0.34 : 0.28;
  const a = project(cam, o.x - o.w, R * 0.55, o.z - o.tilt * o.w), b = project(cam, o.x + o.w, R * 0.55, o.z + o.tilt * o.w);
  if (!a || !b) return;
  const ra = R * a.s, rb = R * b.s;
  // 水面的白浪
  ctx.fillStyle = 'rgba(240,250,255,0.75)';
  poly(ctx, [[a.x - ra, a.y + ra * 1.6], [b.x + rb, b.y + rb * 1.6], [b.x + rb * 0.6, b.y + rb * 0.4], [a.x - ra * 0.6, a.y + ra * 0.4]]);
  ctx.fill();
  const body = [[a.x, a.y - ra], [b.x, b.y - rb], [b.x, b.y + rb], [a.x, a.y + ra]];
  ctx.fillStyle = wall ? '#7a4c24' : '#8a5a2b';
  poly(ctx, body); ctx.fill();
  ctx.fillStyle = wall ? '#a3703d' : '#b8834a';
  poly(ctx, [[a.x, a.y - ra], [b.x, b.y - rb], [b.x, b.y - rb * 0.35], [a.x, a.y - ra * 0.35]]); ctx.fill();
  // 樹皮紋路
  ctx.strokeStyle = 'rgba(27,26,31,0.55)'; ctx.lineWidth = lw(a.s, 0.025, 1);
  const n = Math.max(3, Math.round(o.w * 2.2));
  for (let i = 1; i < n; i++) {
    const k = i / n, x = a.x + (b.x - a.x) * k, y = a.y + (b.y - a.y) * k, r = ra + (rb - ra) * k;
    const off = (hash(o.id * 3 + i) - 0.5) * r * 0.8;
    ctx.beginPath(); ctx.moveTo(x - r * 0.5, y + off - r * 0.2); ctx.lineTo(x + r * 0.5, y + off); ctx.stroke();
  }
  if (wall) {
    // 樹枝和葉子
    for (let i = 1; i < 4; i++) {
      const k = i / 4 + (hash(o.id + i) - 0.5) * 0.1;
      const x = a.x + (b.x - a.x) * k, y = a.y + (b.y - a.y) * k, r = ra + (rb - ra) * k;
      ctx.strokeStyle = INK; ctx.lineWidth = lw(a.s, 0.08, 2);
      ctx.beginPath(); ctx.moveTo(x, y - r * 0.8); ctx.lineTo(x + r * 0.6, y - r * 2.2); ctx.stroke();
      ctx.strokeStyle = '#7a4c24'; ctx.lineWidth = lw(a.s, 0.05, 1.2); ctx.stroke();
      ctx.fillStyle = '#4f9a41'; ctx.strokeStyle = INK; ctx.lineWidth = lw(a.s, 0.025, 1);
      ellipse(ctx, x + r * 0.7, y - r * 2.3, r * 0.5, r * 0.32); ctx.fill(); ctx.stroke();
    }
  }
  ctx.strokeStyle = INK; ctx.lineWidth = lw(a.s, 0.05, 1.5);
  poly(ctx, body); ctx.stroke();
  // 兩頭的年輪
  for (const [p, r] of [[a, ra], [b, rb]]) {
    ctx.fillStyle = '#e2b77a'; ctx.strokeStyle = INK; ctx.lineWidth = lw(p.s, 0.045, 1.2);
    ellipse(ctx, p.x, p.y, r * 0.42, r); ctx.fill(); ctx.stroke();
    ctx.lineWidth = lw(p.s, 0.02, 0.8);
    ellipse(ctx, p.x, p.y, r * 0.22, r * 0.55); ctx.stroke();
  }
  // 整排的大木頭：上面跳一個「JUMP!」
  if (wall && a.dz < 55 && o.z > cam.c) {
    const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2 - ra * 3.2;
    const k = 1 + Math.sin(t * 10) * 0.06;
    ctx.save();
    ctx.translate(cx, cy); ctx.scale(k, k); ctx.rotate(-0.06);
    const size = Math.max(16, Math.min(46, a.s * 0.75));
    ctx.font = `${Math.round(size)}px ${COMIC}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = size * 0.2; ctx.strokeStyle = INK; ctx.lineJoin = 'round';
    ctx.strokeText('JUMP!', 0, 0);
    ctx.fillStyle = '#ffcf33';
    ctx.fillText('JUMP!', 0, 0);
    ctx.restore();
  }
}

function drawBarrel(ctx, cam, o, t) {
  const p = project(cam, o.x, 0.22, o.z);
  if (!p) return;
  const s = p.s, W = 0.62 * s, H = 0.4 * s;
  const bob = Math.sin(t * 3 + o.id) * 0.04 * s;
  foam(ctx, p.x, p.y + H, W, s, t, o.id * 0.21);
  const y = p.y + bob;
  ctx.save();
  ctx.translate(p.x, y);
  ctx.rotate(Math.sin(t * 2 + o.id) * 0.08);
  ctx.fillStyle = '#b5703a'; ctx.strokeStyle = INK; ctx.lineWidth = lw(s, 0.04, 1.2);
  ctx.beginPath(); ctx.roundRect(-W, -H, W * 2, H * 2, H * 0.7); ctx.fill();
  // 會轉的鐵箍
  ctx.save(); ctx.beginPath(); ctx.roundRect(-W, -H, W * 2, H * 2, H * 0.7); ctx.clip();
  ctx.fillStyle = '#d08a4c';
  ctx.fillRect(-W, -H, W * 2, H * 0.55);
  ctx.fillStyle = '#4c4f5a';
  for (let i = 0; i < 3; i++) {
    const u = Math.sin(o.spin + t * 5 + (i * Math.PI * 2) / 3);
    if (Math.cos(o.spin + t * 5 + (i * Math.PI * 2) / 3) < 0) continue;
    ctx.fillRect(u * W * 0.85 - W * 0.07, -H, W * 0.14, H * 2);
  }
  ctx.restore();
  ctx.beginPath(); ctx.roundRect(-W, -H, W * 2, H * 2, H * 0.7); ctx.stroke();
  ctx.fillStyle = '#e2b77a';
  ellipse(ctx, W * 0.92, 0, H * 0.35, H * 0.95); ctx.fill(); ctx.stroke();
  ctx.restore();
}

function drawCroc(ctx, cam, o, t, m) {
  const p = project(cam, o.x, 0, o.z);
  if (!p) return;
  const s = p.s;
  const dir = Math.cos(m.time * o.w0 + o.ph) >= 0 ? 1 : -1;
  const L = o.w * s, H = 0.22 * s;
  // 游泳的波紋
  ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = lw(s, 0.05, 1);
  ctx.beginPath();
  ctx.moveTo(p.x + dir * L * 1.1, p.y);
  ctx.lineTo(p.x - dir * L * 0.4, p.y + H * 1.2); ctx.moveTo(p.x + dir * L * 1.1, p.y); ctx.lineTo(p.x - dir * L * 0.4, p.y - H * 0.6);
  ctx.stroke();
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(dir, 1);
  ctx.strokeStyle = INK; ctx.lineWidth = lw(s, 0.04, 1.2); ctx.lineJoin = 'round';
  // 尾巴（左右甩）
  const wag = Math.sin(t * 8 + o.id) * H * 1.2;
  ctx.fillStyle = '#4f8a3a';
  ctx.beginPath(); ctx.moveTo(-L * 0.55, -H * 0.4); ctx.quadraticCurveTo(-L * 0.95, -H * 0.5 + wag * 0.5, -L * 1.3, wag); ctx.quadraticCurveTo(-L * 0.95, H * 0.3 + wag * 0.3, -L * 0.55, H * 0.4); ctx.closePath();
  ctx.fill(); ctx.stroke();
  // 身體
  ctx.beginPath(); ctx.ellipse(0, 0, L * 0.65, H, 0, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
  // 背上的鱗
  ctx.fillStyle = '#3c6e2c';
  for (let i = -3; i <= 3; i++) {
    const x = i * L * 0.16, y = -H * Math.sqrt(Math.max(0, 1 - (x / (L * 0.65)) ** 2));
    poly(ctx, [[x - L * 0.06, y + 1], [x, y - H * 0.55], [x + L * 0.06, y + 1]]); ctx.fill(); ctx.stroke();
  }
  // 頭和嘴巴
  ctx.fillStyle = '#4f8a3a';
  ctx.beginPath(); ctx.moveTo(L * 0.5, -H * 0.7); ctx.quadraticCurveTo(L * 1.25, -H * 0.6, L * 1.3, 0); ctx.lineTo(L * 0.5, H * 0.2); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff';
  for (let i = 0; i < 4; i++) { poly(ctx, [[L * (0.75 + i * 0.13), -H * 0.08], [L * (0.8 + i * 0.13), H * 0.15], [L * (0.85 + i * 0.13), -H * 0.08]]); ctx.fill(); }
  // 眼睛
  for (const ex of [0.62, 0.78]) {
    ctx.fillStyle = '#f5e663';
    ellipse(ctx, L * ex, -H * 0.95, H * 0.36, H * 0.4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = INK;
    ellipse(ctx, L * ex + H * 0.06, -H * 0.95, H * 0.08, H * 0.3); ctx.fill();
  }
  ctx.restore();
}

function drawStar(ctx, cam, s0, t) {
  const y = (s0.high ? 1.3 : 0.5) + Math.sin(t * 3 + s0.id) * 0.08;
  const p = project(cam, s0.x, y, s0.z), g = project(cam, s0.x, 0, s0.z);
  if (!p) return;
  const r = 0.42 * p.s;
  ctx.fillStyle = 'rgba(27,26,31,0.25)';
  ellipse(ctx, g.x, g.y, r * 0.8, r * 0.25); ctx.fill();
  if (s0.high) {
    ctx.setLineDash([3, 4]); ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = lw(p.s, 0.03, 1);
    ctx.beginPath(); ctx.moveTo(g.x, g.y); ctx.lineTo(p.x, p.y + r); ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.fillStyle = 'rgba(255,230,120,0.35)';
  ellipse(ctx, p.x, p.y, r * 1.6, r * 1.6); ctx.fill();
  const sx = 0.35 + 0.65 * Math.abs(Math.cos(t * 2.5 + s0.id));
  ctx.save(); ctx.translate(p.x, p.y); ctx.scale(sx, 1);
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r;
    pts.push([Math.cos(a) * rr, Math.sin(a) * rr]);
  }
  ctx.fillStyle = s0.high ? '#ff9f1c' : '#ffcf33'; ctx.strokeStyle = INK; ctx.lineWidth = lw(p.s, 0.05, 1.2); ctx.lineJoin = 'round';
  poly(ctx, pts); ctx.fill(); ctx.stroke();
  ctx.restore();
}

// ── 橡皮艇 ─────────────────────────────────────────

// p：玩家；o：{ x, z, h, out, t, squash, pose, faceLeft }
function drawRaft(ctx, cam, p, o) {
  const { x, z, h } = o;
  const c = project(cam, x, 0, z);
  if (!c) return null;
  const s = c.s;
  const ink = lw(s, 0.035, 1.2);
  // 水上的影子
  ctx.fillStyle = h > 0 ? 'rgba(10,40,70,0.3)' : 'rgba(10,40,70,0.22)';
  const sh = Math.max(0.5, 1 - h * 0.25);
  ellipse(ctx, c.x, c.y, RIVER.raftHalf * 1.1 * s * sh, RIVER.raftHalf * 0.45 * s * sh); ctx.fill();
  // 船尾拖出的白浪
  if (!o.out && h <= 0.05) {
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = lw(s, 0.08, 1.5); ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      const a = project(cam, x + side * 0.6, 0, z - 1.1), b = project(cam, x + side * 1.5, 0, z - 3.4);
      if (a && b) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo((a.x + b.x) / 2 + side * 0.2 * s, (a.y + b.y) / 2, b.x, b.y); ctx.stroke(); }
    }
  }
  const outer = raftShape(x, z, RIVER.raftHalf, RIVER.raftLen, 0.55);
  const inner = raftShape(x, z + 0.05, RIVER.raftHalf - 0.28, RIVER.raftLen - 0.3, 0.3);
  const bottom = projAll(cam, outer, h), top = projAll(cam, outer, h + 0.38), floor = projAll(cam, inner, h + 0.12);
  if (bottom.includes(null) || top.includes(null) || floor.includes(null)) return null;
  const color = o.out ? '#4a4856' : p.color;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK; ctx.lineWidth = ink;
  ctx.fillStyle = shade(o.out ? '#4a4856' : p.color, -0.35);
  poly(ctx, bottom); ctx.fill(); ctx.stroke();
  ctx.fillStyle = color;
  poly(ctx, top); ctx.fill(); ctx.stroke();
  if (!o.out) {
    ctx.fillStyle = '#2c3a4a';
    poly(ctx, floor); ctx.fill(); ctx.stroke();
  } else {
    // 翻過來：看到船底，上面一條船的顏色
    ctx.fillStyle = p.color;
    const mid = projAll(cam, raftShape(x, z, RIVER.raftHalf - 0.35, 0.25, 0.2), h + 0.4);
    if (!mid.includes(null)) { poly(ctx, mid); ctx.fill(); ctx.stroke(); }
  }
  // 角色：腳沉在船裡，前面的船身會蓋住腳；槳畫在角色後面
  const fc = project(cam, x, h + 0.12, z + (o.out ? 0.2 : -0.1));
  if (!o.out) drawPaddle(ctx, cam, p, o, fc);
  const img = charaImage(p.chara, o.pose);
  const ih = img && img.naturalHeight ? img.naturalHeight : 390;
  const scale = (1.35 * fc.s) / ih;
  const sink = (o.out ? 0.1 : 0.45) * fc.s;
  // 翻船的人套著救生圈（後半圈在角色後面、前半圈在前面）
  const ringY = fc.y + sink - 0.42 * fc.s, ringRx = 0.42 * fc.s, ringRy = 0.16 * fc.s, ringW = Math.max(3, 0.11 * fc.s);
  if (o.out) drawLifeRing(ctx, fc.x, ringY, ringRx, ringRy, { w: ringW, part: 'back' });
  drawChibi(ctx, {
    x: fc.x, y: fc.y + sink, chara: p.chara, color: p.color, scale, ring: null, ringW: 0,
    faceLeft: o.faceLeft, squash: o.squash || 0, pose: o.pose, key: 'raft' + p.id,
    rot: o.out ? Math.sin(o.t * 2) * 0.12 + 0.25 : o.tilt || 0,
  });
  const headY = fc.y + sink - 1.35 * fc.s;
  if (o.out) drawLifeRing(ctx, fc.x, ringY, ringRx, ringRy, { w: ringW, part: 'front' });
  if (!o.out) {
    // 前面那半圈船身（蓋在角色的腳前面）
    const nOut = raftNear(x, z, RIVER.raftHalf, RIVER.raftLen, 0.55);
    const nIn = raftNear(x, z + 0.05, RIVER.raftHalf - 0.28, RIVER.raftLen - 0.3, 0.3);
    const oTop = projAll(cam, nOut, h + 0.38), oBot = projAll(cam, nOut, h), iTop = projAll(cam, nIn, h + 0.38);
    if (![...oTop, ...oBot, ...iTop].includes(null)) {
      ctx.fillStyle = shade(p.color, -0.35);
      poly(ctx, [...oTop, ...oBot.slice().reverse()]); ctx.fill(); ctx.stroke();
      ctx.fillStyle = p.color;
      poly(ctx, [...oTop, ...iTop.slice().reverse()]); ctx.fill(); ctx.stroke();
      // 亮面
      ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = lw(s, 0.05, 1);
      const mid = oTop.map((q, i) => [(q[0] * 2 + iTop[i][0]) / 3, (q[1] * 2 + iTop[i][1]) / 3]);
      ctx.beginPath();
      mid.slice(1, -1).forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])));
      ctx.stroke();
    }
  } else {
    // 頭上轉圈的星星
    for (let i = 0; i < 3; i++) {
      const a = o.t * 4 + (i * Math.PI * 2) / 3;
      const r = 0.38 * fc.s;
      ctx.fillStyle = '#ffcf33'; ctx.strokeStyle = INK; ctx.lineWidth = lw(fc.s, 0.025, 1);
      const sx = fc.x + Math.cos(a) * r, sy = headY + Math.sin(a) * r * 0.3;
      const pts = [];
      for (let k = 0; k < 10; k++) { const b = -Math.PI / 2 + (k * Math.PI) / 5, rr = (k % 2 ? 0.045 : 0.1) * fc.s; pts.push([sx + Math.cos(b) * rr, sy + Math.sin(b) * rr]); }
      poly(ctx, pts); ctx.fill(); ctx.stroke();
    }
  }
  return { x: fc.x, y: headY, s: fc.s };
}

function drawPaddle(ctx, cam, p, o, fc) {
  const s = fc.s;
  const ph = o.t * 5.5 + (p.id.length * 1.7 + p.id.charCodeAt(p.id.length - 1));
  ctx.lineCap = 'round';
  if (o.h > 0.05) {
    // 跳起來：雙手把槳舉過頭
    const y = fc.y - 0.95 * s;
    const ax = fc.x - 0.75 * s, bx = fc.x + 0.75 * s;
    ctx.strokeStyle = INK; ctx.lineWidth = lw(s, 0.11, 3);
    ctx.beginPath(); ctx.moveTo(ax, y + 0.1 * s); ctx.lineTo(bx, y - 0.1 * s); ctx.stroke();
    ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = lw(s, 0.065, 1.6); ctx.stroke();
    for (const [x, yy] of [[ax, y + 0.1 * s], [bx, y - 0.1 * s]]) {
      ctx.fillStyle = '#ffcf33'; ctx.strokeStyle = INK; ctx.lineWidth = lw(s, 0.035, 1);
      ellipse(ctx, x, yy, 0.18 * s, 0.09 * s); ctx.fill(); ctx.stroke();
    }
    return;
  }
  const side = Math.sin(ph) >= 0 ? 1 : -1;
  const swing = Math.cos(ph * 2);
  const hand = { x: fc.x + side * 0.15 * s, y: fc.y - 0.55 * s };
  const blade = project(cam, o.x + side * 1.05, 0.05, o.z - 0.2 + swing * 0.5);
  if (!blade) return;
  const top = { x: hand.x - (blade.x - hand.x) * 0.35, y: hand.y - (blade.y - hand.y) * 0.35 };
  ctx.strokeStyle = INK; ctx.lineWidth = lw(s, 0.11, 3);
  ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(blade.x, blade.y); ctx.stroke();
  ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = lw(s, 0.065, 1.6); ctx.stroke();
  const ang = Math.atan2(blade.y - top.y, blade.x - top.x);
  ctx.save(); ctx.translate(blade.x, blade.y); ctx.rotate(ang);
  ctx.fillStyle = '#ffcf33'; ctx.strokeStyle = INK; ctx.lineWidth = lw(s, 0.035, 1);
  ellipse(ctx, 0, 0, 0.22 * s, 0.1 * s); ctx.fill(); ctx.stroke();
  ctx.restore();
  // 划水的水花
  if (swing > 0.3) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 3; i++) { ellipse(ctx, blade.x + (i - 1) * 0.12 * s, blade.y - (0.05 + i * 0.04) * s * swing, 0.06 * s, 0.05 * s); ctx.fill(); }
  }
}

// ── 整個畫面 ───────────────────────────────────────

// fxOf(p)：{ squash, pose, tilt }（被撞壓扁、出招換圖）
export function drawRiver(ctx, m, t, { fxOf = () => ({}), tags = true, headsOut = null } = {}) {
  const cam = makeCamera(m);
  drawSky(ctx, cam, t);
  drawGround(ctx, cam, m);
  const items = [];
  sceneryItems(cam, m, items);
  for (const o of m.obstacles) {
    if (o.z - cam.z < CAM.near + 0.5 || o.z - cam.z > CAM.far) continue;
    const zz = o.kind === 'log' || o.kind === 'wall' ? o.z + Math.abs(o.tilt) * o.w : o.z;
    items.push({ z: zz, draw: (c) => {
      if (o.kind === 'rock') drawRock(c, cam, o, t);
      else if (o.kind === 'log') drawLog(c, cam, o, t, false);
      else if (o.kind === 'wall') drawLog(c, cam, o, t, true);
      else if (o.kind === 'barrel') drawBarrel(c, cam, o, t);
      else if (o.kind === 'croc') drawCroc(c, cam, o, t, m);
    } });
  }
  for (const s of m.stars) if (s.z - cam.z > CAM.near && s.z - cam.z < CAM.far) items.push({ z: s.z, draw: (c) => drawStar(c, cam, s, t) });
  const heads = [];
  for (const p of m.players) {
    const z = p.out ? p.crashZ : m.zOf(p);
    if (z - cam.z < CAM.near + 1.3) continue;
    items.push({ z: z - 0.01, draw: (c) => {
      const f = fxOf(p);
      const head = drawRaft(c, cam, p, {
        x: p.out ? p.crashX : p.x, z, h: p.h, out: p.out, t,
        squash: f.squash, pose: f.pose || 'sprite', faceLeft: p.vx < -0.6, tilt: p.out ? 0 : p.vx * 0.03,
      });
      if (head) heads.push({ p, ...head });
    } });
  }
  items.sort((a, b) => b.z - a.z);
  for (const it of items) it.draw(ctx);
  if (tags) for (const hd of heads) drawNameTag(ctx, hd.x, hd.y - 12, hd.p.name, hd.p.color, hd.p.out ? '✖' : hd.p.stars ? hd.p.stars : '');
  if (headsOut) headsOut.push(...heads);      // 主機要知道每個人頭在哪（吐槽泡泡）
  return cam;
}

// 速度線：從畫面中間往四周放射（水流越快越多）
export function drawSpeedLines(ctx, speed, t) {
  const n = Math.round(speed * 0.9);
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const a = hash(i * 3.3 + Math.floor(t * 20) * 0.71) * Math.PI * 2;
    if (Math.sin(a) < -0.2) continue;
    const r0 = 700 + hash(i * 1.7 + Math.floor(t * 20)) * 250;
    const len = 80 + speed * 6;
    ctx.lineWidth = 2 + hash(i) * 3;
    ctx.beginPath();
    ctx.moveTo(CX + Math.cos(a) * r0, CAM.horizon + Math.sin(a) * r0 * 0.7);
    ctx.lineTo(CX + Math.cos(a) * (r0 + len), CAM.horizon + Math.sin(a) * (r0 + len) * 0.7);
    ctx.stroke();
  }
  ctx.restore();
}

// 等候室的預覽圖：拿一場電腦玩家的比賽漂一小段，畫一格
export function drawRaftThumb(canvas, levelId) {
  const w = canvas.clientWidth || 320, h = canvas.clientHeight || 180;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d');
  let seed = 7;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const ids = ['cat', 'dog', 'rabbit', 'capybara'];
  const colors = ['#e23a2c', '#2a5db0', '#3fa34d', '#f5891f'];
  const m = new RaftMatch(ids.map((c, i) => ({ id: 't' + i, name: '', color: colors[i], chara: c, bot: true })), levelId, { rand });
  for (let i = 0; i < 60 * 6.2; i++) m.step(1 / 60);
  // 填滿整張圖；太扁的時候切掉天空和最下面，留地平線到船這一段
  const s = Math.max(w / WORLD_W, h / WORLD_H) * dpr;
  const visH = (h * dpr) / s;
  const top = Math.max(0, Math.min(WORLD_H - visH, 560 - visH / 2));
  ctx.setTransform(s, 0, 0, s, (w * dpr - WORLD_W * s) / 2, -top * s);
  drawRiver(ctx, m, 1.2, { tags: false });
  drawSpeedLines(ctx, m.speed(), 1.2);
}
