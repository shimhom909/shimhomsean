// 彩彈大亂鬥的繪圖：場地（學園頂樓、櫻花神社、港口貨櫃場）、2.5D 障礙物與光影、角色（受擊、倒地）、
// 子彈與必殺技、道具、木箱、彈跳板、油漆池、彩漆。

import { ARENA_W, ARENA_H, BRAWL, POWERS, SP } from './brawl.js';
import { charaImage } from './characters.js';
import { flipFor, posePop } from './sprites.js';
import { attacking } from './moves.js';
import { drawLetter, drawTomb, drawWhiteFlag } from './gags.js';

const INK = '#1d1c22';

function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}

function seeded(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// ── 漫畫筆觸小工具 ───────────────────────────────────

// 斜線網點（漫畫陰影）：每個 context 建一次
const hatchCache = new WeakMap();
function hatch(ctx, color = 'rgba(29,28,34,0.55)', gap = 7) {
  const key = color + gap;
  let m = hatchCache.get(ctx);
  if (!m) { m = new Map(); hatchCache.set(ctx, m); }
  if (m.has(key)) return m.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = gap * 4;
  const g = c.getContext('2d');
  g.strokeStyle = color; g.lineWidth = 1.6;
  g.beginPath();
  for (let k = -4; k <= 8; k++) { g.moveTo(k * gap, 0); g.lineTo(k * gap - gap * 4, gap * 4); }
  g.stroke();
  const pat = ctx.createPattern(c, 'repeat');
  m.set(key, pat);
  return pat;
}

// 物件投下的影子：淡色底＋斜線
function hatchShadow(ctx, path, dx = 9, dy = 11) {
  ctx.save();
  ctx.translate(dx, dy);
  path();
  ctx.fillStyle = 'rgba(29,28,34,0.16)';
  ctx.fill();
  ctx.fillStyle = hatch(ctx);
  ctx.fill();
  ctx.restore();
}

// 手繪感的線：每段加一點抖動
function wobblyLine(ctx, x0, y0, x1, y1, rand, amp = 1.2) {
  const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 40));
  ctx.moveTo(x0 + (rand() - 0.5) * amp, y0 + (rand() - 0.5) * amp);
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    ctx.lineTo(x0 + (x1 - x0) * t + (rand() - 0.5) * amp, y0 + (y1 - y0) * t + (rand() - 0.5) * amp);
  }
}

// 墨點噴濺
function inkSplatter(ctx, rand, x, y, size) {
  ctx.fillStyle = 'rgba(29,28,34,0.8)';
  for (let k = 0; k < 14; k++) {
    const a = rand() * Math.PI * 2, d = rand() * size, r = 0.8 + rand() * (k < 3 ? size * 0.12 : 2.4);
    ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, r, 0, Math.PI * 2); ctx.fill();
  }
}

// ── 地面 ─────────────────────────────────────────────

// 油畫筆觸（地面質感）
function strokes(ctx, rand, n, colors, len, width, alpha) {
  ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x = rand() * ARENA_W, y = rand() * ARENA_H, a = -0.8 + (rand() - 0.5) * 0.8, l = len[0] + rand() * (len[1] - len[0]);
    ctx.strokeStyle = colors[Math.floor(rand() * colors.length)];
    ctx.globalAlpha = alpha[0] + rand() * (alpha[1] - alpha[0]);
    ctx.lineWidth = width[0] + rand() * (width[1] - width[0]);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function glowPatches(ctx, rand, n, rgb, rMin, rMax, alpha) {
  for (let i = 0; i < n; i++) {
    const x = rand() * ARENA_W, y = rand() * ARENA_H, r = rMin + rand() * (rMax - rMin);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb},${alpha})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
}

// 斜射的光束：亮帶與灰帶交錯
function lightShafts(ctx, rand) {
  for (let i = 0; i < 7; i++) {
    const x = -200 + i * 330 + rand() * 60, w = 90 + rand() * 70;
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.32)' : 'rgba(110,112,122,0.2)';
    ctx.beginPath(); ctx.moveTo(x + 420, 0); ctx.lineTo(x + 420 + w, 0); ctx.lineTo(x + w, ARENA_H); ctx.lineTo(x, ARENA_H); ctx.closePath(); ctx.fill();
  }
}

// 學園頂樓：米色方格磁磚、斜光、手繪格線、紅色中圈
function floorRooftop(ctx) {
  const rand = seeded(9);
  const T = 80;
  for (let y = 0; y < ARENA_H; y += T) {
    for (let x = 0; x < ARENA_W; x += T) {
      const dark = ((x + y) / T) % 2 === 1;
      const v = Math.round((rand() - 0.5) * 10);
      ctx.fillStyle = dark ? `rgb(${214 + v},${206 + v},${190 + v})` : `rgb(${236 + v},${228 + v},${210 + v})`;
      ctx.fillRect(x, y, T, T);
    }
  }
  strokes(ctx, rand, 900, ['#d6cdb8', '#efe8d6', '#cfc5ae'], [10, 26], [4, 8], [0.18, 0.35]);
  // 磨損的小點
  for (let k = 0; k < 1600; k++) {
    ctx.fillStyle = k % 4 ? 'rgba(90,80,60,0.22)' : 'rgba(255,255,250,0.6)';
    ctx.fillRect(rand() * ARENA_W, rand() * ARENA_H, 2, 2);
  }
  lightShafts(ctx, rand);
  ctx.strokeStyle = 'rgba(29,28,34,0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = 0; x <= ARENA_W; x += T) wobblyLine(ctx, x, 0, x, ARENA_H, rand);
  for (let y = 0; y <= ARENA_H; y += T) wobblyLine(ctx, 0, y, ARENA_W, y, rand);
  ctx.stroke();
  // 紅色中圈：手繪的好幾圈
  const cx = ARENA_W / 2, cy = ARENA_H / 2;
  ctx.strokeStyle = 'rgba(200,52,40,0.85)';
  ctx.lineCap = 'round';
  for (let k = 0; k < 3; k++) {
    ctx.lineWidth = 3 - k * 0.6;
    ctx.beginPath();
    const r = 160 + (rand() - 0.5) * 10, a0 = rand() * 6;
    ctx.ellipse(cx + (rand() - 0.5) * 6, cy + (rand() - 0.5) * 6, r, r * (0.97 + rand() * 0.05), rand() * 0.3, a0, a0 + Math.PI * (1.85 + rand() * 0.3));
    ctx.stroke();
  }
  ctx.lineWidth = 3;
  ctx.beginPath();
  wobblyLine(ctx, cx, 16, cx, cy - 160, rand, 1.5);
  wobblyLine(ctx, cx, cy + 160, cx, ARENA_H - 16, rand, 1.5);
  ctx.stroke();
  for (const [x, y] of [[40, 860], [1560, 40], [30, 330], [1570, 600], [700, 870]]) inkSplatter(ctx, rand, x, y, 26);
}

function floorShrine(ctx) {
  ctx.fillStyle = '#ece2cc';
  ctx.fillRect(0, 0, ARENA_W, ARENA_H);
  const rand = seeded(42);
  strokes(ctx, rand, 1300, ['#e2d6bc', '#f6efdf', '#d6c8aa', '#cfe6e2'], [10, 24], [4, 9], [0.3, 0.55]);
  glowPatches(ctx, rand, 10, '246,184,196', 80, 160, 0.22);
  for (let k = 0; k < 2200; k++) {
    ctx.fillStyle = k % 3 ? 'rgba(120,100,70,0.3)' : 'rgba(255,255,240,0.6)';
    ctx.fillRect(rand() * ARENA_W, rand() * ARENA_H, 3, 3);
  }
  lightShafts(ctx, rand);
  // 石板參道：中間一條直的、一條橫的
  const slab = (x, y, w, h) => {
    ctx.fillStyle = '#d3c8b1'; ctx.strokeStyle = 'rgba(29,28,34,0.6)'; ctx.lineWidth = 2;
    rrect(ctx, x, y, w, h, 4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(29,28,34,0.12)';
    ctx.fillRect(x + 2, y + h - 7, w - 4, 5);
  };
  for (let y = 170; y < ARENA_H - 160; y += 52) { slab(ARENA_W / 2 - 46, y, 44, 44); slab(ARENA_W / 2 + 2, y, 44, 44); }
  for (let x = 40; x < ARENA_W - 40; x += 52) {
    if (Math.abs(x + 22 - ARENA_W / 2) < 120) continue;
    slab(x, ARENA_H / 2 - 22, 44, 44);
  }
  for (const [x, y] of [[40, 860], [1560, 40], [1570, 600]]) inkSplatter(ctx, rand, x, y, 22);
}

// 港口貨櫃場：水泥地坪、伸縮縫、黃色車道線、斑馬禁停區、油漬與人孔蓋
function floorHarbor(ctx) {
  ctx.fillStyle = '#9aa1a6';
  ctx.fillRect(0, 0, ARENA_W, ARENA_H);
  const rand = seeded(77);
  // 一塊塊水泥板（顏色稍微不同）
  const PW = 200, PH = 150;
  for (let y = 0; y < ARENA_H; y += PH) for (let x = 0; x < ARENA_W; x += PW) {
    const v = Math.round((rand() - 0.5) * 14);
    ctx.fillStyle = `rgb(${158 + v},${165 + v},${170 + v})`;
    ctx.fillRect(x, y, PW, PH);
  }
  strokes(ctx, rand, 1100, ['#8d949a', '#b4bbc0', '#a2a9ae'], [10, 26], [4, 9], [0.2, 0.4]);
  glowPatches(ctx, rand, 9, '60,64,70', 50, 120, 0.18);
  for (let k = 0; k < 2000; k++) {
    ctx.fillStyle = k % 3 ? 'rgba(40,44,50,0.3)' : 'rgba(255,255,255,0.45)';
    ctx.fillRect(rand() * ARENA_W, rand() * ARENA_H, 2, 2);
  }
  // 伸縮縫
  ctx.strokeStyle = 'rgba(29,28,34,0.5)'; ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = 0; x <= ARENA_W; x += PW) wobblyLine(ctx, x, 0, x, ARENA_H, rand);
  for (let y = 0; y <= ARENA_H; y += PH) wobblyLine(ctx, 0, y, ARENA_W, y, rand);
  ctx.stroke();
  // 油漬
  for (let k = 0; k < 14; k++) {
    const x = rand() * ARENA_W, y = rand() * ARENA_H, r = 14 + rand() * 30;
    ctx.fillStyle = 'rgba(40,36,44,0.22)';
    ctx.beginPath(); ctx.ellipse(x, y, r * 1.4, r, rand() * 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(120,90,200,0.12)';
    ctx.beginPath(); ctx.ellipse(x - r * 0.2, y - r * 0.2, r * 0.6, r * 0.35, rand() * 3, 0, Math.PI * 2); ctx.fill();
  }
  // 黃色車道虛線（上下各一條）與中間的斑馬禁停框
  ctx.strokeStyle = '#f3c93e'; ctx.lineWidth = 7; ctx.lineCap = 'butt';
  ctx.setLineDash([38, 26]);
  for (const y of [70, ARENA_H - 70]) { ctx.beginPath(); ctx.moveTo(40, y); ctx.lineTo(ARENA_W - 40, y); ctx.stroke(); }
  ctx.setLineDash([]);
  const bx = ARENA_W / 2 - 130, by = ARENA_H / 2 - 130;
  ctx.save();
  rrect(ctx, bx, by, 260, 260, 6); ctx.clip();
  ctx.strokeStyle = 'rgba(243,201,62,0.75)'; ctx.lineWidth = 10;
  ctx.beginPath();
  for (let k = -260; k < 520; k += 34) { ctx.moveTo(bx + k, by); ctx.lineTo(bx + k + 260, by + 260); }
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = '#f3c93e'; ctx.lineWidth = 6;
  rrect(ctx, bx, by, 260, 260, 6); ctx.stroke();
  // 地上的白色噴字
  ctx.font = '900 46px "Bangers", system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const [t, x, y, a] of [['A-07', 330, 520, -0.04], ['B-12', 1270, 380, 0.03], ['DOCK 3', 800, 120, 0], ['DOCK 4', 800, 780, 0]]) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.fillText(t, 0, 0); ctx.restore();
  }
  // 人孔蓋
  for (const [x, y] of [[560, 760], [1040, 140], [80, 120], [1520, 780]]) {
    ctx.fillStyle = '#5e646b'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x, y, 26, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(29,28,34,0.5)'; ctx.lineWidth = 2;
    ctx.beginPath(); for (let k = -18; k <= 18; k += 6) { ctx.moveTo(x - 20, y + k); ctx.lineTo(x + 20, y + k); } ctx.stroke();
  }
  for (const [x, y] of [[40, 860], [1560, 40], [1570, 600], [30, 330]]) inkSplatter(ctx, rand, x, y, 24);
}

// 塗鴉廣場：暖色水泥磚、球場白線、滿地噴漆塗鴉、排水溝鐵蓋
function floorPlaza(ctx) {
  ctx.fillStyle = '#c9c7c1';
  ctx.fillRect(0, 0, ARENA_W, ARENA_H);
  const rand = seeded(31);
  const T = 100;
  for (let y = 0; y < ARENA_H; y += T) for (let x = 0; x < ARENA_W; x += T) {
    const v = Math.round((rand() - 0.5) * 12);
    ctx.fillStyle = `rgb(${202 + v},${200 + v},${194 + v})`;
    ctx.fillRect(x, y, T, T);
  }
  strokes(ctx, rand, 1000, ['#bdbab2', '#dddbd5', '#b3b0a8'], [10, 24], [4, 8], [0.2, 0.4]);
  for (let k = 0; k < 1800; k++) {
    ctx.fillStyle = k % 3 ? 'rgba(90,70,50,0.25)' : 'rgba(255,255,250,0.55)';
    ctx.fillRect(rand() * ARENA_W, rand() * ARENA_H, 2, 2);
  }
  ctx.strokeStyle = 'rgba(29,28,34,0.4)'; ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = 0; x <= ARENA_W; x += T) wobblyLine(ctx, x, 0, x, ARENA_H, rand);
  for (let y = 0; y <= ARENA_H; y += T) wobblyLine(ctx, 0, y, ARENA_W, y, rand);
  ctx.stroke();
  // 噴漆塗鴉：粗粗的彎線條（白邊＋墨線）、箭頭、星星
  const COLS = ['#ff70a6', '#2ec4d0', '#ffcf33', '#a259ff', '#3fa34d'];
  for (let k = 0; k < 9; k++) {
    const x = 80 + rand() * (ARENA_W - 160), y = 80 + rand() * (ARENA_H - 160), c = COLS[k % COLS.length];
    const pts = [[x, y]];
    for (let i = 0; i < 4; i++) pts.push([pts[i][0] + (rand() - 0.3) * 120, pts[i][1] + (rand() - 0.5) * 80]);
    for (const [w, col] of [[22, 'rgba(29,28,34,0.55)'], [17, '#fbf8f0'], [11, c]]) {
      ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.globalAlpha = 0.55;
      ctx.beginPath(); ctx.moveTo(...pts[0]);
      for (let i = 1; i < pts.length - 1; i++) ctx.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
      ctx.stroke();
    }
    // 往下滴的漆
    ctx.fillStyle = c;
    for (let i = 0; i < 3; i++) { const [px, py] = pts[1 + i]; ctx.fillRect(px - 2, py, 4, 10 + rand() * 18); }
    ctx.globalAlpha = 1;
  }
  // 球場白線：中間大圓＋中線＋兩邊半圓
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(ARENA_W / 2, ARENA_H / 2, 230, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(ARENA_W / 2, 16); ctx.lineTo(ARENA_W / 2, ARENA_H / 2 - 230); ctx.moveTo(ARENA_W / 2, ARENA_H / 2 + 230); ctx.lineTo(ARENA_W / 2, ARENA_H - 16); ctx.stroke();
  for (const [cx, a0] of [[16, -Math.PI / 2], [ARENA_W - 16, Math.PI / 2]]) { ctx.beginPath(); ctx.arc(cx, ARENA_H / 2, 150, a0, a0 + Math.PI); ctx.stroke(); }
  // 排水溝鐵蓋
  for (const [x, y] of [[240, 300], [1360, 600], [700, 130], [900, 770]]) {
    ctx.fillStyle = '#6e7178'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
    rrect(ctx, x - 30, y - 12, 60, 24, 3); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#2b2a30'; ctx.lineWidth = 3;
    ctx.beginPath(); for (let k = -24; k <= 24; k += 7) { ctx.moveTo(x + k, y - 8); ctx.lineTo(x + k, y + 8); } ctx.stroke();
  }
  for (const [x, y] of [[40, 860], [1560, 40], [1570, 600], [30, 330]]) inkSplatter(ctx, rand, x, y, 24);
}

// ── 古城廢墟、熱帶叢林的障礙物 ─────────────────────────

// 斷掉的磚牆：沿著長邊切成一格一格，每格高度不一樣（上緣參差不齊）
function drawRuinWall(ctx, o, Z) {
  const rand = seeded(Math.round(o.x * 7 + o.y * 13));
  const horiz = o.w >= o.h;
  const cell = 18;
  const n = Math.max(1, Math.round((horiz ? o.w : o.h) / cell));
  const hs = Array.from({ length: n }, (_, i) => Z * (i % 4 === 1 && rand() < 0.6 ? 0.42 + rand() * 0.2 : 0.72 + rand() * 0.28));
  const front = (x, y, w, h) => {
    ctx.fillStyle = '#a99a80'; ctx.fillRect(x, y, w, h);
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.strokeStyle = 'rgba(70,52,34,0.55)'; ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let yy = y + h, r = 0; yy > y; yy -= 9, r++) {
      ctx.moveTo(x, yy); ctx.lineTo(x + w, yy);
      for (let xx = x + (r % 2 ? 0 : 9) - (x % 18); xx < x + w; xx += 18) { ctx.moveTo(xx, yy); ctx.lineTo(xx, yy - 9); }
    }
    ctx.stroke();
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, 'rgba(29,28,34,0.02)'); g.addColorStop(1, 'rgba(29,28,34,0.34)');
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    ctx.restore();
  };
  const top = (x, y, w, h) => {
    ctx.fillStyle = '#cbbd9f'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(120,150,70,0.55)';
    if (rand() < 0.4) { ctx.beginPath(); ctx.arc(x + w * rand(), y + h * rand(), 4 + rand() * 4, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = 'rgba(70,52,34,0.35)'; ctx.fillRect(x + 2, y + 2, 3, 3);
  };
  ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
  if (horiz) {
    const cw = o.w / n;
    for (let i = 0; i < n; i++) {
      const x = o.x + i * cw, z = hs[i];
      front(x, o.y + o.h - z, cw, z);
      top(x, o.y - z, cw, o.h);
      ctx.strokeRect(x, o.y - z, cw, o.h + z);
    }
  } else {
    const ch = o.h / n;
    for (let i = 0; i < n; i++) {
      const y = o.y + i * ch, z = hs[i];
      front(o.x, y + ch - z, o.w, z);
      top(o.x, y - z, o.w, ch);
      ctx.strokeRect(o.x, y - z, o.w, ch + z);
    }
  }
  // 牆腳的碎磚
  ctx.fillStyle = '#b8a888';
  for (let k = 0; k < 5; k++) {
    const bx = horiz ? o.x + rand() * o.w : o.x + o.w + 3 + rand() * 10, by = horiz ? o.y + o.h + 3 + rand() * 8 : o.y + rand() * o.h;
    ctx.beginPath(); ctx.rect(bx - 4, by - 3, 8, 5); ctx.fill(); ctx.lineWidth = 1.5; ctx.stroke();
  }
  ctx.lineWidth = 4; ctx.beginPath();
  if (horiz) { ctx.moveTo(o.x + 2, o.y + o.h); ctx.lineTo(o.x + o.w - 2, o.y + o.h); } else { ctx.moveTo(o.x + 2, o.y + o.h); ctx.lineTo(o.x + o.w - 2, o.y + o.h); }
  ctx.stroke();
}

// 碎石堆：一顆顆石頭疊成小山
function drawRubble(ctx, o, Z) {
  const rand = seeded(Math.round(o.x * 3 + o.y * 5));
  const stones = [];
  for (let k = 0; k < 16; k++) {
    const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * o.r * 0.85;
    const x = o.x + Math.cos(a) * d, y = o.y + Math.sin(a) * d * 0.8;
    stones.push({ x, y, z: Z * (1 - (d / o.r) ** 2), s: 7 + rand() * 7, c: ['#b9ad94', '#a59a82', '#cfc4aa', '#958a74'][k % 4], rot: rand() * 6 });
  }
  stones.sort((p, q) => p.y - q.y);
  ctx.fillStyle = 'rgba(90,70,50,0.35)';
  ctx.beginPath(); ctx.ellipse(o.x, o.y + 4, o.r, o.r * 0.75, 0, 0, Math.PI * 2); ctx.fill();
  for (const st of stones) {
    const cy = st.y - st.z;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) { const a = st.rot + (i / 6) * Math.PI * 2, rr = st.s * (0.75 + ((i * 37) % 10) / 30); ctx.lineTo(st.x + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.8); }
    ctx.closePath();
    ctx.fillStyle = st.c; ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.arc(st.x - st.s * 0.3, cy - st.s * 0.3, st.s * 0.25, 0, Math.PI * 2); ctx.fill();
  }
}

// 陶罐（打得破）
function drawUrn(ctx, o, Z) {
  const { x, y, r } = o;
  const body = () => {
    ctx.beginPath();
    ctx.moveTo(x - r * 0.55, y);
    ctx.bezierCurveTo(x - r * 1.25, y - Z * 0.25, x - r * 1.15, y - Z * 0.8, x - r * 0.5, y - Z * 0.92);
    ctx.lineTo(x - r * 0.55, y - Z);
    ctx.lineTo(x + r * 0.55, y - Z);
    ctx.lineTo(x + r * 0.5, y - Z * 0.92);
    ctx.bezierCurveTo(x + r * 1.15, y - Z * 0.8, x + r * 1.25, y - Z * 0.25, x + r * 0.55, y);
    ctx.closePath();
  };
  ctx.fillStyle = '#c4632f'; body(); ctx.fill();
  ctx.save(); body(); ctx.clip();
  const g = ctx.createLinearGradient(x - r, 0, x + r, 0);
  g.addColorStop(0, 'rgba(255,230,190,0.35)'); g.addColorStop(0.4, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(60,20,10,0.4)');
  ctx.fillStyle = g; ctx.fillRect(x - r * 1.3, y - Z, r * 2.6, Z);
  ctx.strokeStyle = '#2b1a14'; ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i <= 8; i++) { const xx = x - r * 1.2 + (i * r * 2.4) / 8; ctx.lineTo(xx, y - Z * 0.55 + (i % 2 ? -4 : 4)); }
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = INK; ctx.lineWidth = 2.5; body(); ctx.stroke();
  ctx.fillStyle = '#3a1d10';
  ctx.beginPath(); ctx.ellipse(x, y - Z, r * 0.55, r * 0.22, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
}

// 倒塌的塔：石磚圓牆，上面是破掉的城垛、裡面一堆碎石
function drawTowerTop(ctx, o) {
  const { x, y, r } = o;
  ctx.fillStyle = '#c9bc9e'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#6d6150';
  ctx.beginPath(); ctx.arc(x, y, r * 0.66, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  const rand = seeded(77);
  for (let k = 0; k < 12; k++) {
    const a = rand() * Math.PI * 2, d = rand() * r * 0.5;
    ctx.fillStyle = ['#a59a82', '#8d826c', '#b9ad94'][k % 3];
    ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 5 + rand() * 6, 0, Math.PI * 2); ctx.fill(); ctx.lineWidth = 1.5; ctx.stroke();
  }
  // 從裂縫長出來的小樹
  ctx.fillStyle = '#5f9e48'; ctx.lineWidth = 2;
  for (const [dx, dy, s] of [[-0.2, 0.1, 13], [-0.05, -0.05, 10], [-0.3, -0.1, 9]]) { ctx.beginPath(); ctx.arc(x + dx * r, y + dy * r, s, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
  // 城垛：一圈石塊，有幾塊掉了
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 16; i++) {
    if (i % 5 === 3 || i === 9) continue;
    const a0 = (i / 16) * Math.PI * 2, a1 = a0 + (Math.PI * 2) / 16 * 0.62;
    ctx.fillStyle = i % 2 ? '#d8ccb0' : '#cdbf9f';
    ctx.beginPath(); ctx.arc(x, y, r + 2, a0, a1); ctx.arc(x, y, r * 0.74, a1, a0, true); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
}

// 熱帶大樹：地上一圈樹根，樹幹，上面是很大片的樹冠（會遮住樹下的人）
function drawJungleBase(ctx, o, Z) {
  ctx.fillStyle = '#5b4026'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#3e2a17'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    ctx.beginPath(); ctx.moveTo(o.x + Math.cos(a) * o.r * 0.2, o.y + Math.sin(a) * o.r * 0.2);
    ctx.quadraticCurveTo(o.x + Math.cos(a + 0.3) * o.r * 0.7, o.y + Math.sin(a + 0.3) * o.r * 0.7, o.x + Math.cos(a) * o.r * 0.95, o.y + Math.sin(a) * o.r * 0.95);
    ctx.stroke();
  }
  const tw = o.r * 0.42;
  ctx.fillStyle = '#7a5532'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  rrect(ctx, o.x - tw / 2, o.y - Z, tw, Z, 5); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(29,28,34,0.3)'; ctx.fillRect(o.x + tw * 0.1, o.y - Z, tw * 0.38, Z);
  ctx.strokeStyle = 'rgba(40,24,10,0.6)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); for (let yy = o.y - Z + 8; yy < o.y; yy += 9) { ctx.moveTo(o.x - tw / 2 + 3, yy); ctx.lineTo(o.x - tw / 2 + tw * 0.4, yy + 3); } ctx.stroke();
}

function drawJungleCanopy(ctx, o) {
  const R = o.r * 1.32;
  const rand = seeded(Math.round(o.x + o.y * 3));
  const lobes = [];
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; lobes.push([Math.cos(a) * R * 0.62, Math.sin(a) * R * 0.55, R * (0.42 + rand() * 0.1)]); }
  lobes.push([0, 0, R * 0.62]);
  ctx.strokeStyle = INK; ctx.lineWidth = 3;
  for (const [dx, dy, rr] of lobes) { ctx.fillStyle = '#2f6b35'; ctx.beginPath(); ctx.arc(o.x + dx, o.y + dy, rr, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
  ctx.fillStyle = '#2f6b35';
  for (const [dx, dy, rr] of lobes) { ctx.beginPath(); ctx.arc(o.x + dx, o.y + dy, rr - 2.5, 0, Math.PI * 2); ctx.fill(); }
  // 亮綠色的葉片（左上被太陽照到）
  for (let k = 0; k < 22; k++) {
    const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * R * 0.8;
    const lx = o.x + Math.cos(a) * d, ly = o.y + Math.sin(a) * d * 0.9;
    const lit = (lx - o.x) + (ly - o.y) < 0;
    ctx.fillStyle = lit ? '#6fb34a' : '#3f8a3c';
    ctx.beginPath(); ctx.ellipse(lx, ly, 10, 4.5, a, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(20,50,20,0.55)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(lx - Math.cos(a) * 9, ly - Math.sin(a) * 9); ctx.lineTo(lx + Math.cos(a) * 9, ly + Math.sin(a) * 9); ctx.stroke();
  }
  ctx.fillStyle = hatch(ctx, 'rgba(10,40,20,0.35)', 6);
  ctx.beginPath(); ctx.arc(o.x + R * 0.28, o.y + R * 0.26, R * 0.62, 0, Math.PI * 2); ctx.fill();
  // 垂下來的藤蔓和小花
  ctx.strokeStyle = '#3f8a3c'; ctx.lineWidth = 2.5;
  for (const a of [0.6, 1.9, 2.6]) {
    const sx = o.x + Math.cos(a) * R * 0.8, sy = o.y + Math.sin(a) * R * 0.7;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(sx + 6, sy + 14, sx - 2, sy + 26); ctx.stroke();
    ctx.fillStyle = '#ff70a6'; ctx.beginPath(); ctx.arc(sx - 2, sy + 27, 3.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#ffcf33';
  for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(o.x + (rand() - 0.5) * R, o.y + (rand() - 0.5) * R * 0.8, 3, 0, Math.PI * 2); ctx.fill(); }
}

// 長青苔的大石頭
function drawRock(ctx, o, Z) {
  const rand = seeded(Math.round(o.x * 11 + o.y));
  const path = () => {
    ctx.beginPath();
    const n = 9, pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const rr = o.r * (0.88 + ((i * 53 + Math.round(o.x)) % 10) / 45);
      const up = Math.sin(a) < 0 ? Z * Math.min(1, -Math.sin(a) * 1.6) : 0;
      pts.push([o.x + Math.cos(a) * rr, o.y + Math.sin(a) * rr * 0.8 - up]);
    }
    const mid = (i) => [(pts[i][0] + pts[(i + 1) % n][0]) / 2, (pts[i][1] + pts[(i + 1) % n][1]) / 2];
    ctx.moveTo(...mid(n - 1));
    for (let i = 0; i < n; i++) ctx.quadraticCurveTo(pts[i][0], pts[i][1], ...mid(i));
    ctx.closePath();
  };
  ctx.fillStyle = '#8c8a80'; path(); ctx.fill();
  ctx.save(); path(); ctx.clip();
  const g = ctx.createLinearGradient(o.x - o.r, o.y - Z - o.r, o.x + o.r, o.y + o.r);
  g.addColorStop(0, 'rgba(255,255,255,0.35)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(29,28,34,0.45)');
  ctx.fillStyle = g; ctx.fillRect(o.x - o.r * 1.2, o.y - Z - o.r, o.r * 2.4, Z + o.r * 2);
  ctx.fillStyle = '#5f9e48';
  ctx.beginPath(); ctx.ellipse(o.x - o.r * 0.15, o.y - Z * 0.95, o.r * 0.6, o.r * 0.32, -0.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7fbf55';
  ctx.beginPath(); ctx.ellipse(o.x - o.r * 0.28, o.y - Z * 1.02, o.r * 0.3, o.r * 0.14, -0.2, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(29,28,34,0.5)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(o.x + o.r * 0.2, o.y - Z * 0.4); ctx.lineTo(o.x + o.r * 0.38, o.y - Z * 0.1 + rand() * 4); ctx.lineTo(o.x + o.r * 0.3, o.y + o.r * 0.3); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = INK; ctx.lineWidth = 3; path(); ctx.stroke();
}

// 樹叢：一團團葉子
function drawBush(ctx, o, Z) {
  const rand = seeded(Math.round(o.x + o.y * 7));
  const horiz = o.w >= o.h;
  const n = Math.max(3, Math.round((horiz ? o.w : o.h) / 22));
  const puffs = [];
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n;
    const bx = horiz ? o.x + o.w * u : o.x + o.w / 2, by = horiz ? o.y + o.h / 2 : o.y + o.h * u;
    puffs.push([bx + (rand() - 0.5) * 6, by - Z * 0.55, 15 + rand() * 6]);
    puffs.push([bx + (rand() - 0.5) * 10, by + o.h * 0.25 - Z * 0.2, 13 + rand() * 4]);
  }
  puffs.sort((a, b) => a[1] - b[1]);
  ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
  for (const [x, y, r] of puffs) {
    ctx.fillStyle = '#3a7a3a'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#5ba04a'; ctx.beginPath(); ctx.arc(x - r * 0.25, y - r * 0.3, r * 0.55, 0, Math.PI * 2); ctx.fill();
  }
  const cols = ['#ff70a6', '#ffcf33', '#fbf8f0'];
  for (let k = 0; k < n + 2; k++) {
    const [x, y, r] = puffs[Math.floor(rand() * puffs.length)];
    ctx.fillStyle = cols[k % 3]; ctx.beginPath(); ctx.arc(x + (rand() - 0.5) * r, y + (rand() - 0.5) * r, 3, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 1; ctx.stroke();
  }
  ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(o.x + 4, o.y + o.h); ctx.lineTo(o.x + o.w - 4, o.y + o.h); ctx.stroke();
}

// 竹籬笆：一根根竹子中間有縫，子彈穿得過
function drawBamboo(ctx, o, Z) {
  const rand = seeded(Math.round(o.x * 5 + o.y));
  const horiz = o.w >= o.h;
  ctx.fillStyle = 'rgba(90,70,40,0.35)'; rrect(ctx, o.x, o.y, o.w, o.h, 3); ctx.fill();
  const poles = [];
  if (horiz) for (let x = o.x + 5; x < o.x + o.w; x += 13) poles.push([x, o.y + o.h / 2]);
  else for (let y = o.y + 4; y < o.y + o.h; y += 13) poles.push([o.x + o.w / 2, y]);
  const ties = [0.3, 0.72];
  if (!horiz) poles.sort((a, b) => a[1] - b[1]);
  for (const [px, py] of poles) {
    const h = Z * (0.85 + rand() * 0.15);
    ctx.fillStyle = '#b9c46a'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
    rrect(ctx, px - 4, py - h, 8, h, 3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(70,90,20,0.45)'; ctx.fillRect(px + 1, py - h + 2, 3, h - 2);
    ctx.strokeStyle = 'rgba(70,90,20,0.9)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); for (const k of [0.33, 0.66]) { ctx.moveTo(px - 4, py - h * k); ctx.lineTo(px + 4, py - h * k); } ctx.stroke();
  }
  if (horiz) {
    ctx.strokeStyle = '#7a5532'; ctx.lineWidth = 3;
    ctx.beginPath(); for (const k of ties) { ctx.moveTo(o.x, o.y + o.h / 2 - Z * k); ctx.lineTo(o.x + o.w, o.y + o.h / 2 - Z * k); } ctx.stroke();
  }
}

// ── 地板 ──

// 古城廢墟：大小不一的石板（有的碎了、有的不見了露出泥土）、青苔、雜草、碎石、燒焦痕跡
function floorRuins(ctx) {
  const rand = seeded(53);
  ctx.fillStyle = '#9c8f74'; ctx.fillRect(0, 0, ARENA_W, ARENA_H);
  strokes(ctx, rand, 900, ['#8a7d62', '#a89b80', '#7d7058'], [8, 20], [3, 7], [0.25, 0.45]);
  const CW = 92, CH = 74;
  const jit = (i, j) => { const r = seeded(i * 131 + j * 17 + 5); return [i * CW + (r() - 0.5) * 22, j * CH + (r() - 0.5) * 18]; };
  for (let j = 0; j <= ARENA_H / CH; j++) for (let i = 0; i <= ARENA_W / CW; i++) {
    if (rand() < 0.1) continue;                       // 這塊石板不見了
    const p = [jit(i, j), jit(i + 1, j), jit(i + 1, j + 1), jit(i, j + 1)];
    const v = Math.round((rand() - 0.5) * 22);
    ctx.fillStyle = `rgb(${196 + v},${184 + v},${158 + v})`;
    ctx.beginPath(); p.forEach(([x, y], k) => (k ? ctx.lineTo(x + 3, y + 3) : ctx.moveTo(x + 3, y + 3))); ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(29,28,34,0.45)'; ctx.lineWidth = 2; ctx.stroke();
    if (rand() < 0.35) {                              // 裂痕
      const [x0, y0] = p[0];
      ctx.strokeStyle = 'rgba(29,28,34,0.4)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(x0 + 10, y0 + 10);
      for (let k = 0; k < 3; k++) ctx.lineTo(x0 + 18 + k * 18 + rand() * 10, y0 + 14 + rand() * 40);
      ctx.stroke();
    }
  }
  glowPatches(ctx, rand, 30, '96,132,60', 20, 60, 0.4);     // 青苔
  glowPatches(ctx, rand, 10, '40,30,24', 30, 70, 0.3);      // 燒焦
  // 雜草
  ctx.strokeStyle = '#5f8a3a'; ctx.lineWidth = 2; ctx.lineCap = 'round';
  for (let k = 0; k < 120; k++) {
    const x = rand() * ARENA_W, y = rand() * ARENA_H;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 4, y - 8); ctx.moveTo(x, y); ctx.lineTo(x + 1, y - 10); ctx.moveTo(x, y); ctx.lineTo(x + 5, y - 7); ctx.stroke();
  }
  // 碎石子
  for (let k = 0; k < 260; k++) {
    const x = rand() * ARENA_W, y = rand() * ARENA_H, s = 2 + rand() * 4;
    ctx.fillStyle = rand() < 0.5 ? '#b5a98e' : '#857a64';
    ctx.beginPath(); ctx.moveTo(x - s, y); ctx.lineTo(x, y - s * 0.8); ctx.lineTo(x + s, y + s * 0.2); ctx.lineTo(x, y + s * 0.7); ctx.closePath(); ctx.fill();
  }
  // 褪色的古老圓形地磚（在中間的塔底下露出一圈）
  ctx.strokeStyle = 'rgba(160,60,40,0.45)'; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.arc(ARENA_W / 2, ARENA_H / 2, 140, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(40,80,120,0.35)'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(ARENA_W / 2, ARENA_H / 2, 156, 0, Math.PI * 2); ctx.stroke();
  for (const [x, y] of [[40, 860], [1560, 40], [1570, 600], [30, 330]]) inkSplatter(ctx, rand, x, y, 22);
}

// 熱帶叢林：深綠草地、泥土小路、落葉、蕨類、小花
function floorJungle(ctx) {
  const rand = seeded(61);
  ctx.fillStyle = '#4e7a38'; ctx.fillRect(0, 0, ARENA_W, ARENA_H);
  glowPatches(ctx, rand, 26, '30,70,30', 60, 160, 0.45);
  glowPatches(ctx, rand, 18, '130,170,70', 50, 120, 0.25);
  strokes(ctx, rand, 2600, ['#3d6a2c', '#5f8f40', '#6fa04a', '#2f5a24'], [6, 14], [2, 3.5], [0.4, 0.8]);
  // 泥土小路：從左邊彎彎曲曲到右邊，中間繞過大樹
  const path = (pts, w) => {
    for (const [lw, col] of [[w + 8, 'rgba(29,28,34,0.35)'], [w, '#8a6a42'], [w * 0.55, '#a5825a']]) {
      ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(...pts[0]);
      for (let i = 1; i < pts.length - 1; i++) ctx.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
      ctx.lineTo(...pts[pts.length - 1]);
      ctx.stroke();
    }
  };
  path([[0, 450], [180, 430], [420, 400], [600, 320], [800, 300], [1000, 320], [1180, 400], [1420, 470], [1600, 450]], 46);
  path([[400, 900], [470, 760], [600, 560], [800, 600], [1000, 560], [1130, 340], [1200, 0]], 34);
  // 小路上的石子和腳印
  for (let k = 0; k < 120; k++) {
    const t = rand(), x = t * ARENA_W, y = 450 + Math.sin(t * Math.PI * 2) * -110 + (rand() - 0.5) * 30;
    ctx.fillStyle = 'rgba(70,50,30,0.5)'; ctx.beginPath(); ctx.arc(x, y, 1.5 + rand() * 2, 0, Math.PI * 2); ctx.fill();
  }
  // 蕨類
  for (let k = 0; k < 34; k++) {
    const x = rand() * ARENA_W, y = rand() * ARENA_H, s = 14 + rand() * 12, a0 = -Math.PI / 2 + (rand() - 0.5);
    for (let i = -3; i <= 3; i++) {
      const a = a0 + i * 0.38;
      ctx.strokeStyle = '#2f6b35'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + Math.cos(a) * s * 0.6, y + Math.sin(a) * s * 0.4, x + Math.cos(a) * s, y + Math.sin(a) * s * 0.8); ctx.stroke();
      ctx.strokeStyle = '#6fb34a'; ctx.lineWidth = 1.5; ctx.stroke();
    }
  }
  // 落葉和小花
  for (let k = 0; k < 160; k++) {
    const x = rand() * ARENA_W, y = rand() * ARENA_H;
    ctx.fillStyle = ['#c9a43a', '#8f6a2a', '#a8c45a'][k % 3];
    ctx.beginPath(); ctx.ellipse(x, y, 5, 2.5, rand() * 6, 0, Math.PI * 2); ctx.fill();
  }
  for (let k = 0; k < 60; k++) {
    const x = rand() * ARENA_W, y = rand() * ARENA_H;
    ctx.fillStyle = k % 2 ? '#ff70a6' : '#ffcf33'; ctx.strokeStyle = INK; ctx.lineWidth = 1;
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; ctx.beginPath(); ctx.arc(x + Math.cos(a) * 3, y + Math.sin(a) * 3, 2.4, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#fbf8f0'; ctx.beginPath(); ctx.arc(x, y, 1.6, 0, Math.PI * 2); ctx.fill();
  }
}

function fence(ctx, theme) {
  const t = 16;
  const base = { office: '#d9d4c7', shrine: '#e8452c', harbor: '#f3c93e', plaza: '#3b3a42', ruins: '#8f8270', jungle: '#6b4a2b' }[theme] || '#4fb0bb';
  const line = { office: 'rgba(29,28,34,0.3)', shrine: 'rgba(29,28,34,0.55)', harbor: 'rgba(29,28,34,0.85)', plaza: 'rgba(255,112,166,0.9)', ruins: 'rgba(29,28,34,0.5)', jungle: 'rgba(95,158,72,0.95)' }[theme] || 'rgba(29,70,80,0.55)';
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, ARENA_W, t); ctx.fillRect(0, ARENA_H - t, ARENA_W, t);
  ctx.fillRect(0, 0, t, ARENA_H); ctx.fillRect(ARENA_W - t, 0, t, ARENA_H);
  ctx.strokeStyle = line;
  ctx.lineWidth = theme === 'harbor' ? 6 : 3;
  ctx.beginPath();
  for (let x = 0; x < ARENA_W; x += 14) { ctx.moveTo(x, 0); ctx.lineTo(x + 14, t); ctx.moveTo(x, ARENA_H - t); ctx.lineTo(x + 14, ARENA_H); }
  for (let y = 0; y < ARENA_H; y += 14) { ctx.moveTo(0, y); ctx.lineTo(t, y + 14); ctx.moveTo(ARENA_W - t, y); ctx.lineTo(ARENA_W, y + 14); }
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.strokeRect(t, t, ARENA_W - 2 * t, ARENA_H - 2 * t);
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, ARENA_W - 3, ARENA_H - 3);
}

// 鏽斑
function rust(ctx, rand, x, y, w, h, n) {
  for (let k = 0; k < n; k++) {
    const rx = x + rand() * w, ry = y + rand() * h, r = 2 + rand() * 6;
    ctx.fillStyle = k % 3 ? 'rgba(150,70,30,0.55)' : 'rgba(90,40,20,0.6)';
    ctx.beginPath(); ctx.ellipse(rx, ry, r * 1.4, r, rand() * 3, 0, Math.PI * 2); ctx.fill();
  }
}


function drawDesk(ctx, o) {
  block(ctx, o, '#f1e5c8');
  const rand = seeded(o.x * 7 + o.y);
  ctx.strokeStyle = 'rgba(29,28,34,0.4)'; ctx.lineWidth = 1.8;
  ctx.beginPath();
  for (let k = 0; k < 6; k++) {
    const x = o.x + 14 + rand() * (o.w - 28), y = o.y + 10 + rand() * (o.h - 30);
    ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 20, y + 6 * (rand() - 0.5), x + 30 + rand() * 30, y + 4);
  }
  ctx.stroke();
}

// ── 開放辦公區（俯視）──────────────────────────────

// 隔間辦公桌：布面隔板圍一圈，中間一道，兩邊各有螢幕、鍵盤、馬克杯、文件、便利貼
function drawCubicle(ctx, o) {
  const rand = seeded(Math.round(o.x * 5 + o.y * 3));
  const vert = o.h > o.w;
  ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.fillStyle = '#7f8ea6'; rrect(ctx, o.x, o.y, o.w, o.h, 6); ctx.fill(); ctx.stroke();
  const b = 7;
  const cells = vert ? [[o.x + b, o.y + b, o.w - b * 2, o.h / 2 - b * 1.5], [o.x + b, o.y + o.h / 2 + b / 2, o.w - b * 2, o.h / 2 - b * 1.5]]
    : [[o.x + b, o.y + b, o.w / 2 - b * 1.5, o.h - b * 2], [o.x + o.w / 2 + b / 2, o.y + b, o.w / 2 - b * 1.5, o.h - b * 2]];
  cells.forEach(([x, y, w, h], i) => {
    ctx.fillStyle = '#efe2c4'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.fillRect(x, y, w, h); ctx.strokeRect(x, y, w, h);
    // 螢幕（靠隔板那一側）＋鍵盤
    const far = i === 0;
    if (vert) {
      const my = far ? y + 6 : y + h - 18;
      ctx.fillStyle = '#2b303c'; rrect(ctx, x + w * 0.2, my, w * 0.6, 12, 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#7fd4ff'; ctx.fillRect(x + w * 0.24, my + 3, w * 0.52, 5);
      ctx.fillStyle = '#d9dde4'; rrect(ctx, x + w * 0.28, far ? my + 22 : my - 20, w * 0.44, 10, 2); ctx.fill(); ctx.stroke();
    } else {
      const mx = far ? x + 6 : x + w - 18;
      ctx.fillStyle = '#2b303c'; rrect(ctx, mx, y + h * 0.2, 12, h * 0.6, 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#7fd4ff'; ctx.fillRect(mx + 3, y + h * 0.24, 5, h * 0.52);
      ctx.fillStyle = '#d9dde4'; rrect(ctx, far ? mx + 22 : mx - 20, y + h * 0.28, 10, h * 0.44, 2); ctx.fill(); ctx.stroke();
    }
    // 文件、馬克杯、便利貼
    const px = x + 10 + rand() * (w - 40), py = y + 10 + rand() * (h - 40);
    ctx.save(); ctx.translate(px + 12, py + 15); ctx.rotate((rand() - 0.5) * 0.6);
    ctx.fillStyle = '#fbf8ef'; ctx.fillRect(-12, -15, 24, 30); ctx.lineWidth = 1.5; ctx.strokeRect(-12, -15, 24, 30);
    ctx.fillStyle = 'rgba(29,28,34,0.35)'; for (let l = 0; l < 4; l++) ctx.fillRect(-8, -10 + l * 6, 16, 1.5);
    ctx.restore();
    const cx = x + w * (0.3 + rand() * 0.4), cy = y + h * (0.3 + rand() * 0.4);
    ctx.fillStyle = ['#e23a2c', '#fbf1d8', '#2fb3d9', '#ffcf33'][Math.floor(rand() * 4)]; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#6b3a1a'; ctx.beginPath(); ctx.arc(cx, cy, 3.5, 0, Math.PI * 2); ctx.fill();
  });
  // 隔板上貼的便利貼
  for (let k = 0; k < 3; k++) {
    ctx.fillStyle = ['#ffe07a', '#ff9fbe', '#a6e3ff'][k];
    const sx = vert ? o.x + 1 : o.x + 20 + k * (o.w - 50) / 2, sy = vert ? o.y + 20 + k * (o.h - 50) / 2 : o.y + 1;
    ctx.fillRect(sx, sy, 9, 6);
  }
  // 中間的隔板（亮一點，有立體感）
  ctx.fillStyle = '#9aa8be'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
  if (vert) { ctx.fillRect(o.x + 3, o.y + o.h / 2 - 4, o.w - 6, 8); ctx.strokeRect(o.x + 3, o.y + o.h / 2 - 4, o.w - 6, 8); }
  else { ctx.fillRect(o.x + o.w / 2 - 4, o.y + 3, 8, o.h - 6); ctx.strokeRect(o.x + o.w / 2 - 4, o.y + 3, 8, o.h - 6); }
}

// 影印機：灰色機身、深色面板、綠燈、紙匣伸出一張紙、貼著「卡紙」
function drawPrinter(ctx, o) {
  block(ctx, o, '#dfe2e7');
  ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.fillStyle = '#2b303c'; rrect(ctx, o.x + 8, o.y + 8, o.w * 0.45, o.h * 0.35, 3); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#7dff8a'; ctx.beginPath(); ctx.arc(o.x + o.w * 0.65, o.y + 16, 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#e23a2c'; ctx.beginPath(); ctx.arc(o.x + o.w * 0.78, o.y + 16, 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fbf8ef'; ctx.fillRect(o.x + 12, o.y + o.h * 0.55, o.w - 24, o.h * 0.35); ctx.strokeRect(o.x + 12, o.y + o.h * 0.55, o.w - 24, o.h * 0.35);
  ctx.save(); ctx.translate(o.x + o.w - 16, o.y + o.h * 0.4); ctx.rotate(0.2);
  ctx.fillStyle = '#ffe07a'; ctx.fillRect(-12, -9, 24, 18); ctx.lineWidth = 1.5; ctx.strokeRect(-12, -9, 24, 18);
  ctx.fillStyle = '#e23a2c'; ctx.font = '900 9px system-ui, "PingFang TC", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('卡紙', 0, 0);
  ctx.restore();
}

// 飲水機（俯視）：白色機身＋藍色水桶
function drawCooler(ctx, o) {
  ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.fillStyle = '#f3f6f8'; ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(80,170,230,0.85)'; ctx.beginPath(); ctx.arc(o.x, o.y, o.r * 0.72, 0, Math.PI * 2); ctx.fill(); ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#2a7fc0'; ctx.beginPath(); ctx.arc(o.x, o.y, o.r * 0.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(o.x, o.y, o.r * 0.55, Math.PI * 1.1, Math.PI * 1.5); ctx.stroke();
}

// 鐵灰色檔案櫃：上面堆著卷宗
function drawCabinet(ctx, o) {
  block(ctx, o, '#a9b2c0');
  ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
  for (let k = 0; k < 3; k++) {
    ctx.fillStyle = ['#e9a23b', '#2fb3d9', '#e23a2c'][k];
    ctx.fillRect(o.x + 8 + k * 3, o.y + 12 + k * 26, o.w - 18, 20); ctx.strokeRect(o.x + 8 + k * 3, o.y + 12 + k * 26, o.w - 18, 20);
  }
}

// 影印紙箱（打得破）
function drawPaperBox(ctx, o) {
  ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.fillStyle = '#d9b07a'; ctx.fillRect(o.x, o.y, o.w, o.h); ctx.strokeRect(o.x, o.y, o.w, o.h);
  ctx.fillStyle = '#e9d3a2'; ctx.fillRect(o.x + o.w / 2 - 6, o.y, 12, o.h);
  ctx.strokeStyle = 'rgba(90,50,10,0.45)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(o.x, o.y + o.h / 2); ctx.lineTo(o.x + o.w, o.y + o.h / 2); ctx.stroke();
  ctx.fillStyle = INK; ctx.font = '900 12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('A4', o.x + o.w * 0.25, o.y + o.h * 0.27);
}

// 會議桌：深色木頭、筆電、文件、投影機
function drawMeetingTable(ctx, o) {
  ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.fillStyle = '#8a5a33'; rrect(ctx, o.x, o.y, o.w, o.h, 30); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.12)'; rrect(ctx, o.x + 10, o.y + 8, o.w * 0.5, o.h * 0.4, 20); ctx.fill();
  const laptop = (x, y) => {
    ctx.fillStyle = '#c9ced8'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
    rrect(ctx, x - 14, y - 9, 28, 18, 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#2b303c'; ctx.fillRect(x - 11, y - 7, 22, 6);
  };
  laptop(o.x + 34, o.y + 26); laptop(o.x + o.w - 34, o.y + o.h - 26); laptop(o.x + o.w - 40, o.y + 26);
  ctx.fillStyle = '#fbf8ef'; ctx.lineWidth = 1.5;
  ctx.save(); ctx.translate(o.x + 44, o.y + o.h - 28); ctx.rotate(-0.2); ctx.fillRect(-12, -15, 24, 30); ctx.strokeRect(-12, -15, 24, 30); ctx.restore();
  ctx.fillStyle = '#2b303c'; rrect(ctx, o.x + o.w / 2 - 12, o.y + o.h / 2 - 8, 24, 16, 3); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffe58a'; ctx.beginPath(); ctx.arc(o.x + o.w / 2 + 6, o.y + o.h / 2, 4, 0, Math.PI * 2); ctx.fill();
}

// 矮隔板（子彈打得過）：灰藍色布面＋鋁框
function drawPartition(ctx, o, Z) {
  const horiz = o.w >= o.h;
  ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
  if (horiz) {
    const y = o.y + o.h / 2;
    ctx.fillStyle = '#8f9cb3'; rrect(ctx, o.x, y - Z, o.w, Z, 3); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(29,28,34,0.22)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); for (let x = o.x + 5; x < o.x + o.w; x += 5) { ctx.moveTo(x, y - Z + 3); ctx.lineTo(x, y - 2); } ctx.stroke();
    ctx.fillStyle = '#c9ced8'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
    rrect(ctx, o.x - 2, y - Z - 5, o.w + 4, 7, 3); ctx.fill(); ctx.stroke();
    ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(o.x + 3, y); ctx.lineTo(o.x + o.w - 3, y); ctx.stroke();
  } else {
    const x = o.x + o.w / 2;
    ctx.fillStyle = '#8f9cb3'; ctx.fillRect(x - 4, o.y - Z, 8, o.h + Z); ctx.strokeRect(x - 4, o.y - Z, 8, o.h + Z);
  }
}

function floorOffice(ctx) {
  const rand = seeded(17);
  const T = 60;
  // 地毯方塊：兩種灰藍交錯，每塊紋路方向不同
  for (let y = 0; y < ARENA_H; y += T) {
    for (let x = 0; x < ARENA_W; x += T) {
      const k = ((x + y) / T) % 2;
      const v = Math.round((rand() - 0.5) * 8);
      ctx.fillStyle = k ? `rgb(${108 + v},${120 + v},${140 + v})` : `rgb(${120 + v},${132 + v},${152 + v})`;
      ctx.fillRect(x, y, T, T);
      ctx.strokeStyle = 'rgba(255,255,255,0.05)'; ctx.lineWidth = 1;
      ctx.beginPath();
      for (let d = 6; d < T; d += 6) { if (k) { ctx.moveTo(x + d, y); ctx.lineTo(x + d, y + T); } else { ctx.moveTo(x, y + d); ctx.lineTo(x + T, y + d); } }
      ctx.stroke();
    }
  }
  for (let k = 0; k < 1400; k++) { ctx.fillStyle = k % 3 ? 'rgba(30,34,52,0.18)' : 'rgba(255,255,255,0.12)'; ctx.fillRect(rand() * ARENA_W, rand() * ARENA_H, 2, 2); }
  // 中間是淺色木地板的茶水吧／會議區
  const cx = ARENA_W / 2, cy = ARENA_H / 2;
  ctx.fillStyle = '#d8b98a'; rrect(ctx, cx - 230, cy - 150, 460, 300, 24); ctx.fill();
  ctx.strokeStyle = 'rgba(120,80,40,0.35)'; ctx.lineWidth = 1.5;
  for (let y = cy - 150 + 20; y < cy + 150; y += 20) { ctx.beginPath(); ctx.moveTo(cx - 226, y); ctx.lineTo(cx + 226, y); ctx.stroke(); }
  ctx.strokeStyle = INK; ctx.lineWidth = 3; rrect(ctx, cx - 230, cy - 150, 460, 300, 24); ctx.stroke();
  // 椅子滾輪的痕跡、地上的電線蓋板
  ctx.strokeStyle = 'rgba(30,34,52,0.25)'; ctx.lineWidth = 2;
  for (let k = 0; k < 14; k++) { const x = rand() * ARENA_W, y = rand() * ARENA_H; ctx.beginPath(); ctx.arc(x, y, 16 + rand() * 10, rand() * 6, rand() * 6 + 1.5); ctx.stroke(); }
  ctx.fillStyle = '#596276';
  for (const [x, y, w] of [[60, 270, 200], [1340, 620, 200]]) { ctx.fillRect(x, y, w, 8); ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.strokeRect(x, y, w, 8); }
  // 地上的公司標誌
  ctx.save(); ctx.globalAlpha = 0.16; ctx.fillStyle = '#5e3a1f';
  ctx.font = '900 40px system-ui, "PingFang TC", "Noto Sans TC", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('摸魚股份有限公司', cx, cy + 118);
  ctx.restore();
  // 窗戶灑進來的陽光
  ctx.globalCompositeOperation = 'lighter';
  for (const x of [200, 640, 1080, 1520]) {
    ctx.fillStyle = 'rgba(255,240,200,0.07)';
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 140, 0); ctx.lineTo(x + 40, ARENA_H); ctx.lineTo(x - 100, ARENA_H); ctx.closePath(); ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
}

function drawSofa(ctx, o) {
  ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.fillStyle = '#8f7642';
  rrect(ctx, o.x, o.y, o.w, o.h, 14); ctx.fill(); ctx.stroke();
  // 椅背在右側、扶手在上下
  ctx.fillStyle = '#a88d55';
  rrect(ctx, o.x + o.w - 34, o.y + 4, 30, o.h - 8, 10); ctx.fill(); ctx.stroke();
  rrect(ctx, o.x + 4, o.y + 4, o.w - 40, 24, 10); ctx.fill(); ctx.stroke();
  rrect(ctx, o.x + 4, o.y + o.h - 28, o.w - 40, 24, 10); ctx.fill(); ctx.stroke();
  // 兩個坐墊
  ctx.fillStyle = '#b89c62';
  const ch = (o.h - 60) / 2;
  for (let k = 0; k < 2; k++) { rrect(ctx, o.x + 10, o.y + 30 + k * (ch + 2), o.w - 48, ch - 2, 8); ctx.fill(); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(29,28,34,0.35)'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 4]);
  for (let k = 0; k < 2; k++) { rrect(ctx, o.x + 16, o.y + 36 + k * (ch + 2), o.w - 60, ch - 14, 5); ctx.stroke(); }
  ctx.setLineDash([]);
  ctx.save(); rrect(ctx, o.x + o.w - 34, o.y + 4, 30, o.h - 8, 10); ctx.clip();
  ctx.fillStyle = hatch(ctx, 'rgba(29,28,34,0.3)', 6); ctx.fillRect(o.x + o.w - 34, o.y, 30, o.h);
  ctx.restore();
}

// 藍色鐵桶（俯視）
function drawBarrel(ctx, o) {
  const rand = seeded(Math.round(o.x * 3 + o.y));
  ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.fillStyle = '#3f6f96';
  ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#5b8db5';
  ctx.beginPath(); ctx.arc(o.x, o.y, o.r * 0.84, 0, Math.PI * 2); ctx.fill(); ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#4a7aa2';
  ctx.beginPath(); ctx.arc(o.x, o.y, o.r * 0.62, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(29,28,34,0.45)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(o.x, o.y, o.r * 0.5, 0, Math.PI * 2); ctx.stroke();
  rust(ctx, rand, o.x - o.r * 0.9, o.y - o.r * 0.9, o.r * 1.8, o.r * 1.8, 10);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(o.x, o.y, o.r * 0.73, Math.PI * 1.05, Math.PI * 1.45); ctx.stroke();
  // 蓋子
  ctx.fillStyle = '#2f5878'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(o.x + o.r * 0.3, o.y - o.r * 0.25, o.r * 0.12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
}

// 生鏽的紅白路障
function drawBarrier(ctx, o) {
  const rand = seeded(Math.round(o.x + o.y * 5));
  ctx.save();
  rrect(ctx, o.x, o.y, o.w, o.h, 5); ctx.clip();
  ctx.fillStyle = '#ece3d0'; ctx.fillRect(o.x, o.y, o.w, o.h);
  ctx.fillStyle = '#c8372a';
  for (let x = o.x - o.h; x < o.x + o.w; x += 34) {
    ctx.beginPath(); ctx.moveTo(x, o.y + o.h); ctx.lineTo(x + 16, o.y + o.h); ctx.lineTo(x + 16 + o.h, o.y); ctx.lineTo(x + o.h, o.y); ctx.closePath(); ctx.fill();
  }
  rust(ctx, rand, o.x, o.y, o.w, o.h, Math.round(o.w / 10));
  ctx.fillStyle = 'rgba(29,28,34,0.28)'; ctx.fillRect(o.x, o.y + o.h - 9, o.w, 9);
  ctx.restore();
  ctx.strokeStyle = INK; ctx.lineWidth = 3;
  rrect(ctx, o.x, o.y, o.w, o.h, 5); ctx.stroke();
}

// 白色水泥牆
function drawWall(ctx, o) {
  block(ctx, o, '#f6f3ec');
  const rand = seeded(Math.round(o.x * 11 + o.y));
  ctx.strokeStyle = 'rgba(29,28,34,0.22)'; ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let k = 0; k < 7; k++) {
    const x = o.x + 6 + rand() * (o.w - 12), y = o.y + 6 + rand() * (o.h - 24);
    ctx.moveTo(x, y); ctx.lineTo(x + (rand() - 0.5) * 8, y + 10 + rand() * 18);
  }
  ctx.stroke();
}

// 方形抽風扇
function drawFan(ctx, o) {
  ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.fillStyle = '#7a6656';
  rrect(ctx, o.x, o.y, o.w, o.h, 6); ctx.fill(); ctx.stroke();
  const cx = o.x + o.w / 2, cy = o.y + o.h / 2, r = Math.min(o.w, o.h) * 0.38;
  ctx.fillStyle = '#3a3330';
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#a8957f';
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    ctx.beginPath(); ctx.ellipse(cx + Math.cos(a) * r * 0.48, cy + Math.sin(a) * r * 0.48, r * 0.46, r * 0.2, a + 0.5, 0, Math.PI * 2); ctx.fill(); ctx.lineWidth = 1.2; ctx.stroke();
  }
  ctx.fillStyle = '#5a4a3e'; ctx.beginPath(); ctx.arc(cx, cy, r * 0.16, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#c9b8a2';
  for (const [dx, dy] of [[6, 6], [o.w - 6, 6], [6, o.h - 6], [o.w - 6, o.h - 6]]) { ctx.beginPath(); ctx.arc(o.x + dx, o.y + dy, 2.2, 0, Math.PI * 2); ctx.fill(); }
}

// 陶土盆栽
function drawPlantPot(ctx, o) {
  ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.fillStyle = '#d9692e';
  ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#5a3a22';
  ctx.beginPath(); ctx.arc(o.x, o.y, o.r * 0.76, 0, Math.PI * 2); ctx.fill(); ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#5f9e48';
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2 + 0.3;
    ctx.beginPath();
    ctx.moveTo(o.x, o.y);
    ctx.quadraticCurveTo(o.x + Math.cos(a - 0.5) * o.r * 0.6, o.y + Math.sin(a - 0.5) * o.r * 0.6, o.x + Math.cos(a) * o.r * 0.95, o.y + Math.sin(a) * o.r * 0.95);
    ctx.quadraticCurveTo(o.x + Math.cos(a + 0.5) * o.r * 0.6, o.y + Math.sin(a + 0.5) * o.r * 0.6, o.x, o.y);
    ctx.fill(); ctx.lineWidth = 1.6; ctx.stroke();
  }
  ctx.fillStyle = '#8cc25e';
  ctx.beginPath(); ctx.arc(o.x, o.y, o.r * 0.18, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
}

// 木箱
function drawCrate(ctx, o) {
  ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.fillStyle = '#c9965a';
  ctx.fillRect(o.x, o.y, o.w, o.h); ctx.strokeRect(o.x, o.y, o.w, o.h);
  ctx.strokeStyle = 'rgba(90,50,10,0.45)'; ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let y = o.y + 16; y < o.y + o.h; y += 16) { ctx.moveTo(o.x + 2, y); ctx.lineTo(o.x + o.w - 2, y); }
  ctx.stroke();
  const f = 9;
  ctx.fillStyle = '#a8743e'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.fillRect(o.x, o.y, o.w, f); ctx.strokeRect(o.x, o.y, o.w, f);
  ctx.fillRect(o.x, o.y + o.h - f, o.w, f); ctx.strokeRect(o.x, o.y + o.h - f, o.w, f);
  ctx.fillRect(o.x, o.y, f, o.h); ctx.strokeRect(o.x, o.y, f, o.h);
  ctx.fillRect(o.x + o.w - f, o.y, f, o.h); ctx.strokeRect(o.x + o.w - f, o.y, f, o.h);
  // X 形支架
  for (const [x0, y0, x1, y1] of [[o.x + f, o.y + f, o.x + o.w - f, o.y + o.h - f], [o.x + o.w - f, o.y + f, o.x + f, o.y + o.h - f]]) {
    const a = Math.atan2(y1 - y0, x1 - x0), L = Math.hypot(x1 - x0, y1 - y0);
    ctx.save(); ctx.translate(x0, y0); ctx.rotate(a);
    ctx.fillStyle = '#b8834a'; ctx.fillRect(0, -4.5, L, 9); ctx.strokeRect(0, -4.5, L, 9);
    ctx.restore();
  }
  ctx.fillStyle = INK;
  for (const [dx, dy] of [[4.5, 4.5], [o.w - 4.5, 4.5], [4.5, o.h - 4.5], [o.w - 4.5, o.h - 4.5]]) { ctx.beginPath(); ctx.arc(o.x + dx, o.y + dy, 1.8, 0, Math.PI * 2); ctx.fill(); }
  // 中間沾到的紅漆
  ctx.fillStyle = 'rgba(232,69,44,0.75)';
  ctx.beginPath(); ctx.ellipse(o.x + o.w * 0.78, o.y + o.h * 0.45, 9, 14, 0.3, 0, Math.PI * 2); ctx.fill();
}

function drawTop(ctx, o) {
  switch (o.kind) {
    case 'cubicle': drawCubicle(ctx, o); break;
    case 'printer': drawPrinter(ctx, o); break;
    case 'cooler': drawCooler(ctx, o); break;
    case 'cabinet': drawCabinet(ctx, o); break;
    case 'paperbox': drawPaperBox(ctx, o); break;
    case 'meeting': drawMeetingTable(ctx, o); break;
    case 'stairs': if (o.flip) drawSofa(ctx, o); else drawDesk(ctx, o); break;
    case 'crate': drawCrate(ctx, o); break;
    case 'offer': drawOffer(ctx, o); break;
    case 'container': drawContainer(ctx, o); break;
    case 'bollard': drawBollard(ctx, o); break;
    case 'board':
      block(ctx, o, '#4a4f5c');
      ctx.fillStyle = '#8a929a'; for (const x of [o.x + 12, o.x + o.w - 18]) ctx.fillRect(x, o.y + 3, 6, o.h - 6);
      break;
    case 'kiosk': drawKiosk(ctx, o); break;
    case 'tower': drawTowerTop(ctx, o); break;
    case 'column': {
      // 柱頭：比柱子寬一點的方石
      const c = o.r * 1.25;
      ctx.fillStyle = '#ddd2b8'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
      rrect(ctx, o.x - c, o.y - c, c * 2, c * 2, 3); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#cbbd9f'; ctx.beginPath(); ctx.arc(o.x, o.y, o.r * 0.85, 0, Math.PI * 2); ctx.fill(); ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = 'rgba(96,132,60,0.6)'; ctx.beginPath(); ctx.arc(o.x - c * 0.5, o.y - c * 0.5, 5, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'colbase': {
      // 斷掉的柱子：斷面參差不齊、顏色比較新
      ctx.fillStyle = '#e3d8bf'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, rr = o.r * (i % 2 ? 0.82 : 1); ctx.lineTo(o.x + Math.cos(a) * rr, o.y + Math.sin(a) * rr); }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(29,28,34,0.4)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(o.x - o.r * 0.5, o.y - 3); ctx.lineTo(o.x + 2, o.y + 2); ctx.lineTo(o.x + o.r * 0.5, o.y - 4); ctx.stroke();
      break;
    }
    case 'log': {
      // 倒木頂面：樹皮、青苔、小香菇；左邊切口看得到年輪
      ctx.fillStyle = '#8a6239'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
      rrect(ctx, o.x, o.y, o.w, o.h, o.h / 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(40,24,10,0.55)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); for (let x = o.x + 12; x < o.x + o.w - 6; x += 11) { ctx.moveTo(x, o.y + 4); ctx.lineTo(x + 6, o.y + o.h - 4); } ctx.stroke();
      ctx.fillStyle = '#5f9e48'; ctx.beginPath(); ctx.ellipse(o.x + o.w * 0.6, o.y + o.h * 0.35, 16, 6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e8452c'; ctx.lineWidth = 1.5; ctx.strokeStyle = INK;
      for (const k of [0.3, 0.36]) { ctx.beginPath(); ctx.arc(o.x + o.w * k, o.y + o.h * 0.4, 4.5, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke(); }
      break;
    }
    case 'tank': drawBarrel(ctx, o); break;
    case 'bench': drawBarrier(ctx, o); break;
    case 'wall': drawWall(ctx, o); break;
    case 'vent': drawFan(ctx, o); break;
    case 'plant': drawPlantPot(ctx, o); break;
    case 'box': drawCrate(ctx, o); break;
    case 'shrine': {
      // 屋頂（俯視）＋朱紅柱子
      ctx.fillStyle = '#e8452c'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
      rrect(ctx, o.x, o.y, o.w, o.h, 8); ctx.fill(); ctx.stroke();
      const roof = o.flip ? '#1f4c9a' : '#2ea6b6';   // 深藍／土耳其藍屋頂
      ctx.fillStyle = roof;
      ctx.beginPath();
      ctx.moveTo(o.x - 10, o.y + 8); ctx.lineTo(o.x + o.w + 10, o.y + 8); ctx.lineTo(o.x + o.w - 20, o.y + o.h / 2);
      ctx.lineTo(o.x + o.w + 10, o.y + o.h - 8); ctx.lineTo(o.x - 10, o.y + o.h - 8); ctx.lineTo(o.x + 20, o.y + o.h / 2); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(29,28,34,0.3)'; ctx.lineWidth = 2;
      for (let x = o.x + 20; x < o.x + o.w - 10; x += 14) { ctx.beginPath(); ctx.moveTo(x, o.y + 12); ctx.lineTo(x, o.y + o.h - 12); ctx.stroke(); }
      ctx.strokeStyle = '#f3c93e'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(o.x + 20, o.y + o.h / 2); ctx.lineTo(o.x + o.w - 20, o.y + o.h / 2); ctx.stroke();
      ctx.fillStyle = '#f3c93e'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
      for (const x of [o.x + 20, o.x + o.w - 20]) { ctx.beginPath(); ctx.arc(x, o.y + o.h / 2, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      break;
    }
    case 'sakura': {
      ctx.strokeStyle = INK; ctx.lineWidth = 3;
      const puffs = [[0, 0, 1], [-0.45, -0.3, 0.62], [0.45, -0.3, 0.62], [-0.4, 0.38, 0.6], [0.42, 0.36, 0.6]];
      for (const [dx, dy, k] of puffs) { ctx.fillStyle = '#f7a8b8'; ctx.beginPath(); ctx.arc(o.x + dx * o.r, o.y + dy * o.r, o.r * k * 0.72, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      ctx.fillStyle = '#f7a8b8';
      for (const [dx, dy, k] of puffs) { ctx.beginPath(); ctx.arc(o.x + dx * o.r, o.y + dy * o.r, o.r * k * 0.72 - 2.5, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = hatch(ctx, 'rgba(150,40,80,0.35)', 6);
      ctx.beginPath(); ctx.arc(o.x + o.r * 0.25, o.y + o.r * 0.3, o.r * 0.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff0f2';
      for (const [dx, dy] of [[-0.25, -0.35], [0.3, -0.1], [-0.1, 0.3]]) { ctx.beginPath(); ctx.arc(o.x + dx * o.r, o.y + dy * o.r, o.r * 0.16, 0, Math.PI * 2); ctx.fill(); }
      break;
    }
    case 'lantern': {
      block(ctx, o, '#dcd6c6');
      ctx.fillStyle = '#9a9284'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
      rrect(ctx, o.x + 6, o.y + 6, o.w - 12, o.h - 12, 4); ctx.fill(); ctx.stroke();
      break;
    }
    case 'torii':
      ctx.fillStyle = '#e8452c'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#1d1c22';
      ctx.beginPath(); ctx.arc(o.x, o.y, o.r * 0.55, 0, Math.PI * 2); ctx.fill();
      break;
    case 'pond': {
      ctx.fillStyle = '#8cc25e'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(o.x, o.y, o.r + 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#2ec4d0';
      ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 2;
      for (const k of [0.55, 0.8]) { ctx.beginPath(); ctx.arc(o.x, o.y, o.r * k, Math.PI * 1.1, Math.PI * 1.5); ctx.stroke(); }
      ctx.fillStyle = '#5f9e48'; ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
      for (const [dx, dy] of [[-0.45, -0.3], [0.35, 0.4], [0.5, -0.35]]) {
        ctx.beginPath(); ctx.moveTo(o.x + dx * o.r, o.y + dy * o.r);
        ctx.arc(o.x + dx * o.r, o.y + dy * o.r, 11, 0.4, Math.PI * 2 - 0.2); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      ctx.fillStyle = '#f07b22';
      for (const [dx, dy, a] of [[-0.1, 0.25, 0.4], [0.15, -0.2, 2.6]]) {
        ctx.beginPath(); ctx.ellipse(o.x + dx * o.r, o.y + dy * o.r, 9, 4.5, a, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      break;
    }
    default:
      block(ctx, o, '#ddd');
  }
}

// 鳥居的橫梁畫在角色上面（角色從底下穿過）
// 鳥居的橫梁畫在角色上面（角色從底下穿過）
function drawToriiBeams(ctx, arena) {
  // 兩根柱子一組：找最近的另一根配對
  const pillars = arena.obstacles.filter((o) => o.kind === 'torii');
  const used = new Set();
  const pairs = [];
  for (const a of pillars) {
    if (used.has(a)) continue;
    let best = null, bd = Infinity;
    for (const b of pillars) {
      if (b === a || used.has(b)) continue;
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d < bd) { bd = d; best = b; }
    }
    if (best && bd < 160) { used.add(a); used.add(best); pairs.push([a, best]); }
  }
  const Z = heightOf({ kind: 'torii' });
  for (const [a, b] of pairs) {
    const minX = Math.min(a.x, b.x), maxX = Math.max(a.x, b.x), minY = Math.min(a.y, b.y) - Z, maxY = Math.max(a.y, b.y) - Z;
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = INK; ctx.lineWidth = 3;
    if (maxY - minY > maxX - minX) {
      ctx.fillStyle = '#1d1c22'; rrect(ctx, minX - 13, minY - 30, 26, maxY - minY + 60, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e8452c'; rrect(ctx, minX - 7, minY - 22, 14, maxY - minY + 44, 4); ctx.fill(); ctx.stroke();
    } else {
      ctx.fillStyle = '#1d1c22'; rrect(ctx, minX - 30, minY - 13, maxX - minX + 60, 26, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e8452c'; rrect(ctx, minX - 22, minY - 7, maxX - minX + 44, 14, 4); ctx.fill(); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}


// ── 2.5D：障礙物有高度（頂面往上抬、看得到正面），光從左上方來，影子往右下 ──

// 障礙物頂面的平塗＋描邊（細節由各自的函式畫）
function block(ctx, o, top) {
  ctx.fillStyle = top;
  ctx.strokeStyle = INK; ctx.lineWidth = 3;
  rrect(ctx, o.x, o.y, o.w, o.h, 6); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(o.x + 7, o.y + o.h - 6); ctx.lineTo(o.x + 7, o.y + 7); ctx.lineTo(o.x + o.w - 7, o.y + 7); ctx.stroke();
}

const HEIGHT = {
  cubicle: 30, printer: 40, cooler: 54, cabinet: 56, partition: 26, paperbox: 34, meeting: 24,
  stairs: 28, tank: 46, bench: 24, wall: 58, vent: 18, plant: 30, box: 36, crate: 36, offer: 30,
  shrine: 46, sakura: 54, lantern: 36, torii: 62, container: 64, bollard: 22, pond: 0,
  curve: 40, board: 76, fence: 48, kiosk: 58,
  ruinwall: 50, column: 74, colbase: 26, rubble: 18, urn: 26, tower: 66, jtree: 62, rock: 32, log: 22, bush: 26, bamboo: 54,
};
export const heightOf = (o) => (HEIGHT[o.kind] ?? 24);

const BOARD_COLORS = ['#ff70a6', '#2ec4d0', '#ffcf33', '#a259ff'];
const BANNERS = ['#e8452c', '#2a5db0', '#ffcf33', '#3fa34d', '#ff70a6', '#a259ff'];
const BOARD_TEXT = ['彩彈祭!', 'SPLAT!', 'GO GO!', '漆彈特賣'];
export const CONTAINER_COLORS = [['#c8372a', '#8f2219'], ['#2a5db0', '#1b3f7c'], ['#3fa34d', '#28733a'], ['#f5891f', '#b8600f'], ['#e3a92c', '#a8781a']];

function sideColor(o) {
  switch (o.kind) {
    case 'cubicle': return '#7f8ea6';
    case 'printer': return '#c3c7ce';
    case 'cooler': return '#e9eef2';
    case 'cabinet': return '#8c96a6';
    case 'paperbox': return '#b88a52';
    case 'meeting': return '#5e3a1f';
    case 'stairs': return o.flip ? '#6e5a2f' : '#bfa77a';
    case 'tank': return '#2c5272';
    case 'bench': return '#d9cfbb';
    case 'wall': return '#bdb8ad';
    case 'vent': return '#5a4a3e';
    case 'plant': return '#a84d1d';
    case 'box': case 'crate': return '#9a6a36';
    case 'offer': return '#4a2a18';
    case 'shrine': return '#c8402a';
    case 'lantern': return '#8a8274';
    case 'torii': return '#c8372a';
    case 'bollard': return '#26252b';
    case 'container': return CONTAINER_COLORS[(o.c || 0) % CONTAINER_COLORS.length][1];
    case 'board': return BOARD_COLORS[(o.c || 0) % BOARD_COLORS.length];
    case 'kiosk': return '#b07a45';
    case 'column': case 'colbase': return '#c9bc9e';
    case 'tower': return '#b3a587';
    case 'log': return '#6b4a2b';
    default: return '#999';
  }
}

// 光的方向：每 1 單位高度，影子往右 0.7、往下 0.42
const LIGHT = { x: 0.7, y: 0.42 };

// 方塊的正面（頂面下緣到地面）
function extrudeRect(ctx, o, Z) {
  const side = sideColor(o);
  const y0 = o.y + o.h - Z - 6;
  ctx.fillStyle = side; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  rrect(ctx, o.x, y0, o.w, Z + 6, 5); ctx.fill();
  ctx.save();
  rrect(ctx, o.x, y0, o.w, Z + 6, 5); ctx.clip();
  // 往下越暗（地面反光少）＋排線
  const g = ctx.createLinearGradient(0, y0, 0, o.y + o.h);
  g.addColorStop(0, 'rgba(29,28,34,0.05)'); g.addColorStop(1, 'rgba(29,28,34,0.32)');
  ctx.fillStyle = g; ctx.fillRect(o.x, y0, o.w, Z + 6);
  ctx.fillStyle = hatch(ctx, 'rgba(29,28,34,0.22)', 6); ctx.fillRect(o.x, y0, o.w, Z + 6);
  frontDetail(ctx, o, Z);
  ctx.restore();
  rrect(ctx, o.x, y0, o.w, Z + 6, 5); ctx.stroke();
  // 貼地的那一條粗墨線
  ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(o.x + 3, o.y + o.h); ctx.lineTo(o.x + o.w - 3, o.y + o.h); ctx.stroke();
}

// 圓柱的側面
function extrudeCircle(ctx, o, Z) {
  const side = sideColor(o);
  const cyl = () => {
    ctx.beginPath();
    ctx.moveTo(o.x + o.r, o.y - Z);
    ctx.lineTo(o.x + o.r, o.y);
    ctx.arc(o.x, o.y, o.r, 0, Math.PI);
    ctx.lineTo(o.x - o.r, o.y - Z);
    ctx.closePath();
  };
  ctx.fillStyle = side; cyl(); ctx.fill();
  ctx.save(); cyl(); ctx.clip();
  // 左亮右暗
  const g = ctx.createLinearGradient(o.x - o.r, 0, o.x + o.r, 0);
  g.addColorStop(0, 'rgba(255,255,255,0.28)'); g.addColorStop(0.35, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(29,28,34,0.38)');
  ctx.fillStyle = g; ctx.fillRect(o.x - o.r, o.y - Z, o.r * 2, Z + o.r);
  ctx.fillStyle = hatch(ctx, 'rgba(29,28,34,0.25)', 6);
  ctx.fillRect(o.x + o.r * 0.2, o.y - Z, o.r, Z + o.r);
  frontDetail(ctx, o, Z);
  ctx.restore();
  ctx.strokeStyle = INK; ctx.lineWidth = 3; cyl(); ctx.stroke();
}

// 正面的小細節（抽屜、貨櫃門、紅白條紋…）
function frontDetail(ctx, o, Z) {
  const fy = o.r ? o.y - Z : o.y + o.h - Z;      // 正面上緣
  ctx.strokeStyle = INK; ctx.lineWidth = 2;
  switch (o.kind) {
    case 'cubicle':
      // 隔板布面的直紋
      ctx.strokeStyle = 'rgba(29,28,34,0.25)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); for (let x = o.x + 5; x < o.x + o.w; x += 5) { ctx.moveTo(x, fy); ctx.lineTo(x, o.y + o.h); } ctx.stroke();
      break;
    case 'cabinet':
      for (let k = 0; k < 2; k++) {
        const yy = fy + 4 + k * ((Z - 4) / 2);
        ctx.fillStyle = '#a3acba'; rrect(ctx, o.x + 6, yy, o.w - 12, (Z - 4) / 2 - 4, 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#5a6270'; ctx.fillRect(o.x + o.w / 2 - 8, yy + 6, 16, 4);
      }
      break;
    case 'printer':
      ctx.fillStyle = '#9aa0aa'; rrect(ctx, o.x + 8, fy + 8, o.w - 16, Z - 16, 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fbf8ef'; ctx.fillRect(o.x + 14, fy + 12, o.w - 28, 5);
      break;
    case 'paperbox':
      ctx.fillStyle = '#e9d3a2'; ctx.fillRect(o.x + o.w / 2 - 6, fy, 12, Z);
      ctx.fillStyle = INK; ctx.font = '900 11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('A4', o.x + 12, fy + Z / 2);
      break;
    case 'stairs': {
      if (o.flip) break;
      const dx = o.x + o.w - 60;
      ctx.fillStyle = '#a8743e';
      rrect(ctx, dx, fy + 5, 40, Z - 8, 3); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#f3c93e'; ctx.beginPath(); ctx.arc(dx + 20, fy + Z / 2, 3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      break;
    }
    case 'bench':
      ctx.fillStyle = '#c8372a';
      for (let x = o.x - Z; x < o.x + o.w; x += 34) {
        ctx.beginPath(); ctx.moveTo(x, o.y + o.h); ctx.lineTo(x + 16, o.y + o.h); ctx.lineTo(x + 16 + Z, fy); ctx.lineTo(x + Z, fy); ctx.closePath(); ctx.fill();
      }
      break;
    case 'vent':
      ctx.strokeStyle = 'rgba(29,28,34,0.6)';
      ctx.beginPath(); for (let x = o.x + 8; x < o.x + o.w - 4; x += 7) { ctx.moveTo(x, fy + 4); ctx.lineTo(x, o.y + o.h - 3); } ctx.stroke();
      break;
    case 'box': case 'crate': {
      ctx.strokeStyle = 'rgba(70,40,10,0.6)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); for (let y = fy + 11; y < o.y + o.h; y += 11) { ctx.moveTo(o.x + 2, y); ctx.lineTo(o.x + o.w - 2, y); } ctx.stroke();
      ctx.fillStyle = '#7a4f25'; ctx.fillRect(o.x, fy, 8, Z); ctx.fillRect(o.x + o.w - 8, fy, 8, Z);
      break;
    }
    case 'offer':
      ctx.fillStyle = '#d9a632';
      ctx.fillRect(o.x, fy + 3, o.w, 4); ctx.fillRect(o.x, o.y + o.h - 6, o.w, 4);
      ctx.font = '900 13px "Noto Sans TC", system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('奉納', o.x + o.w / 2, fy + Z / 2 + 1);
      break;
    case 'shrine':
      ctx.fillStyle = '#5a1d12';
      for (let x = o.x + 8; x < o.x + o.w; x += 58) ctx.fillRect(x, fy, 9, Z);
      ctx.fillStyle = '#2b1a14'; rrect(ctx, o.x + o.w / 2 - 34, fy + 8, 68, Z - 8, 4); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#f3c93e'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(o.x + o.w / 2, fy + 10); ctx.lineTo(o.x + o.w / 2, o.y + o.h - 2); ctx.stroke();
      break;
    case 'lantern':
      ctx.fillStyle = '#f6e27a';
      rrect(ctx, o.x + o.w / 2 - 7, fy + 6, 14, Z - 14, 3); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(246,226,122,0.35)';
      ctx.beginPath(); ctx.arc(o.x + o.w / 2, fy + Z / 2, 14, 0, Math.PI * 2); ctx.fill();
      break;
    case 'container': {
      const horiz = o.w >= o.h;
      ctx.strokeStyle = 'rgba(29,28,34,0.55)'; ctx.lineWidth = 2;
      ctx.beginPath(); for (let x = o.x + 6; x < o.x + o.w - 3; x += 8) { ctx.moveTo(x, fy + 3); ctx.lineTo(x, o.y + o.h - 2); } ctx.stroke();
      if (horiz) {
        ctx.font = '22px "Bangers", system-ui, sans-serif';
        ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText(`PRX ${4200 + Math.round(o.x + o.y) % 900}`, o.x + 18, fy + Z / 2 + 2);
      } else {
        // 短邊是貨櫃門：兩扇門＋四根鎖桿
        ctx.strokeStyle = INK; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(o.x + o.w / 2, fy + 2); ctx.lineTo(o.x + o.w / 2, o.y + o.h - 2); ctx.stroke();
        ctx.strokeStyle = '#d8dcdf'; ctx.lineWidth = 3;
        ctx.beginPath(); for (const k of [0.18, 0.38, 0.62, 0.82]) { ctx.moveTo(o.x + o.w * k, fy + 5); ctx.lineTo(o.x + o.w * k, o.y + o.h - 5); } ctx.stroke();
      }
      break;
    }
    case 'board': {
      // 看板：彩色底＋白色爆炸框＋大字
      const bc = BOARD_COLORS[(o.c || 0) % BOARD_COLORS.length];
      ctx.fillStyle = bc; ctx.fillRect(o.x, fy, o.w, Z);
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      for (let x = o.x - Z; x < o.x + o.w; x += 22) { ctx.beginPath(); ctx.moveTo(x, o.y + o.h); ctx.lineTo(x + 9, o.y + o.h); ctx.lineTo(x + 9 + Z, fy); ctx.lineTo(x + Z, fy); ctx.closePath(); ctx.fill(); }
      const cx = o.x + o.w / 2, cy = fy + Z / 2;
      ctx.fillStyle = '#fbf8f0'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2, rr = i % 2 ? 0.36 : 0.5; ctx.lineTo(cx + Math.cos(a) * o.w * rr * 0.62, cy + Math.sin(a) * Z * rr * 0.95); }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.font = `${Math.round(Z * 0.36)}px "Bangers", "Noto Sans TC", system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      const txt = BOARD_TEXT[((o.c || 0) + (o.flip ? 2 : 0)) % BOARD_TEXT.length];
      ctx.lineWidth = 4; ctx.strokeText(txt, cx, cy + 1);
      ctx.fillStyle = bc; ctx.fillText(txt, cx, cy + 1);
      // 潑上去的漆
      ctx.fillStyle = BOARD_COLORS[((o.c || 0) + 1) % BOARD_COLORS.length];
      ctx.beginPath(); ctx.arc(o.x + o.w * 0.86, fy + Z * 0.3, 7, 0, Math.PI * 2); ctx.arc(o.x + o.w * 0.9, fy + Z * 0.55, 3, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'kiosk': {
      // 小攤子：上面招牌、中間玻璃櫃（擺滿罐子）、下面木頭櫃台
      ctx.fillStyle = '#e8452c'; ctx.fillRect(o.x, fy, o.w, 12);
      ctx.font = '900 10px "Noto Sans TC", system-ui, sans-serif'; ctx.fillStyle = '#fbf8f0';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('彩漆補給站', o.x + o.w / 2, fy + 6.5);
      ctx.fillStyle = '#2b3a4a'; ctx.fillRect(o.x + 6, fy + 14, o.w - 12, Z * 0.42);
      const cols = ['#ff70a6', '#2ec4d0', '#ffcf33', '#3fa34d', '#a259ff', '#e8452c'];
      for (let i = 0; i < 7; i++) {
        ctx.fillStyle = cols[i % cols.length];
        rrect(ctx, o.x + 10 + i * ((o.w - 20) / 7), fy + 18, (o.w - 20) / 7 - 3, Z * 0.42 - 8, 2); ctx.fill();
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(o.x + 10, fy + 16 + Z * 0.38); ctx.lineTo(o.x + 26, fy + 16); ctx.stroke();
      ctx.strokeStyle = 'rgba(70,40,10,0.6)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); for (let x = o.x + 12; x < o.x + o.w; x += 12) { ctx.moveTo(x, fy + 16 + Z * 0.44); ctx.lineTo(x, o.y + o.h); } ctx.stroke();
      break;
    }
    case 'column': case 'colbase':
      ctx.strokeStyle = 'rgba(80,66,44,0.5)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); for (const k of [-0.6, -0.25, 0.1, 0.45]) { ctx.moveTo(o.x + o.r * k, fy + 4); ctx.lineTo(o.x + o.r * k, o.y + o.r * Math.sqrt(1 - k * k) - 2); } ctx.stroke();
      ctx.fillStyle = 'rgba(96,132,60,0.55)'; ctx.beginPath(); ctx.ellipse(o.x - o.r * 0.3, o.y + o.r * 0.6, o.r * 0.5, 6, 0, 0, Math.PI * 2); ctx.fill();
      break;
    case 'tower': {
      ctx.strokeStyle = 'rgba(70,52,34,0.55)'; ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let yy = fy + 12, r = 0; yy < o.y + o.r; yy += 12, r++) {
        ctx.moveTo(o.x - o.r, yy); ctx.lineTo(o.x + o.r, yy);
        for (let xx = o.x - o.r + (r % 2 ? 0 : 14); xx < o.x + o.r; xx += 28) { ctx.moveTo(xx, yy); ctx.lineTo(xx, yy - 12); }
      }
      ctx.stroke();
      // 拱形小門（黑黑的）
      ctx.fillStyle = '#2b2620'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(o.x - 14, o.y + o.r - 4); ctx.lineTo(o.x - 14, fy + Z * 0.55); ctx.arc(o.x, fy + Z * 0.55, 14, Math.PI, 0); ctx.lineTo(o.x + 14, o.y + o.r - 4); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(96,132,60,0.6)';
      for (const [dx, dy, r] of [[-0.6, 0.6, 12], [0.55, 0.3, 9], [0.2, 0.8, 7]]) { ctx.beginPath(); ctx.arc(o.x + dx * o.r, fy + Z * dy, r, 0, Math.PI * 2); ctx.fill(); }
      break;
    }
    case 'log':
      ctx.strokeStyle = 'rgba(40,24,10,0.6)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); for (let x = o.x + 10; x < o.x + o.w; x += 13) { ctx.moveTo(x, fy + 3); ctx.lineTo(x - 3, o.y + o.h - 3); } ctx.stroke();
      ctx.fillStyle = '#d9b57a'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(o.x + 7, fy + Z / 2 + 1, 7, Z / 2 + 2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(120,80,40,0.8)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(o.x + 7, fy + Z / 2 + 1, 3.5, Z / 4, 0, 0, Math.PI * 2); ctx.stroke();
      break;
    case 'tank':
      ctx.strokeStyle = 'rgba(29,28,34,0.55)'; ctx.lineWidth = 2.5;
      for (const k of [0.33, 0.7]) { ctx.beginPath(); ctx.ellipse(o.x, fy + Z * k, o.r, o.r * 0.35, 0, 0, Math.PI); ctx.stroke(); }
      break;
    case 'bollard':
      ctx.fillStyle = '#ffcf33';
      ctx.fillRect(o.x - o.r, fy + 3, o.r * 2, 6);
      break;
    case 'torii':
      ctx.fillStyle = '#1d1c22'; ctx.fillRect(o.x - o.r, o.y - 10, o.r * 2, 12);
      break;
    default: break;
  }
}

// 櫻花樹：地上一圈石頭花台（擋人的範圍），中間樹幹，樹冠在上面
function drawTreeBase(ctx, o, Z) {
  ctx.fillStyle = '#a49c8c'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#7fae55';
  ctx.beginPath(); ctx.arc(o.x, o.y, o.r - 7, 0, Math.PI * 2); ctx.fill(); ctx.lineWidth = 2; ctx.stroke();
  const tw = o.r * 0.32;
  ctx.fillStyle = '#6b4a2e'; ctx.lineWidth = 3;
  rrect(ctx, o.x - tw / 2, o.y - Z, tw, Z, 4); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(29,28,34,0.3)'; ctx.fillRect(o.x + tw * 0.1, o.y - Z, tw * 0.35, Z);
}

// 一個障礙物（2.5D）。stage：木箱的破損程度 0~2
export function drawObstacle(ctx, o, stage = 0) {
  const Z = heightOf(o);
  if (o.kind === 'curve') { drawCurvePiece(ctx, o, Z); return; }
  if (o.kind === 'fence') { drawFence(ctx, o, Z); return; }
  if (o.kind === 'partition') { drawPartition(ctx, o, Z); return; }
  const custom = { ruinwall: drawRuinWall, rubble: drawRubble, urn: drawUrn, rock: drawRock, bush: drawBush, bamboo: drawBamboo }[o.kind];
  if (custom) { custom(ctx, o, Z); return; }
  if (o.kind === 'jtree') { drawJungleBase(ctx, o, Z); drawJungleCanopy(ctx, { ...o, y: o.y - Z }); return; }
  if (o.kind === 'sakura') drawTreeBase(ctx, o, Z);
  else if (Z > 0) { if (o.r) extrudeCircle(ctx, o, Z); else extrudeRect(ctx, o, Z); }
  const t = { ...o, y: o.y - Z };
  drawTop(ctx, t);
  if (stage > 0 && !o.r) crateCracks(ctx, t, stage);
}

// 彎曲矮牆的一小段（一串小圓連成的牆，每段各自依前後排序）：正面是廣告布條
function drawCurvePiece(ctx, o, Z) {
  const mid = (q) => (q ? [(q[0] + o.x) / 2, (q[1] + o.y) / 2] : null);
  let a = mid(o.pa), b = mid(o.na);
  const unit = (x, y) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
  if (!a && b) { const d = unit(o.x - b[0], o.y - b[1]); a = [o.x + d[0] * 9, o.y + d[1] * 9]; }
  if (!b && a) { const d = unit(o.x - a[0], o.y - a[1]); b = [o.x + d[0] * 9, o.y + d[1] * 9]; }
  if (!a || !b) return;
  const [ux, uy] = unit(b[0] - a[0], b[1] - a[1]);
  const nx = -uy, ny = ux, t = 9, e = 0.9;
  const A1 = [a[0] + nx * t - ux * e, a[1] + ny * t - uy * e], A2 = [a[0] - nx * t - ux * e, a[1] - ny * t - uy * e];
  const B1 = [b[0] + nx * t + ux * e, b[1] + ny * t + uy * e], B2 = [b[0] - nx * t + ux * e, b[1] - ny * t + uy * e];
  const [P, Q] = ny >= 0 ? [A1, B1] : [A2, B2];       // 朝畫面下方的那一邊是看得到的正面
  const poly = (pts) => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); };
  const block = Math.floor(o.u / 75);
  const col = BANNERS[(block + (o.flip ? 3 : 0) + (o.wall || '').length) % BANNERS.length];
  // 正面布條
  poly([P, Q, [Q[0], Q[1] - Z], [P[0], P[1] - Z]]);
  ctx.fillStyle = col; ctx.fill();
  ctx.save(); ctx.clip();
  const g = ctx.createLinearGradient(0, Math.min(P[1], Q[1]) - Z, 0, Math.max(P[1], Q[1]));
  g.addColorStop(0, 'rgba(255,255,255,0.12)'); g.addColorStop(0.55, 'rgba(29,28,34,0)'); g.addColorStop(1, 'rgba(29,28,34,0.35)');
  ctx.fillStyle = g; ctx.fillRect(Math.min(P[0], Q[0]) - 2, Math.min(P[1], Q[1]) - Z - 2, Math.abs(Q[0] - P[0]) + 4, Z + Math.abs(Q[1] - P[1]) + 4);
  // 白色腰帶＋每隔一段一顆星
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  poly([[P[0], P[1] - Z * 0.62], [Q[0], Q[1] - Z * 0.62], [Q[0], Q[1] - Z * 0.5], [P[0], P[1] - Z * 0.5]]); ctx.fill();
  ctx.restore();
  if (o.seg % 5 === 2) {
    const cx = (P[0] + Q[0]) / 2, cy = (P[1] + Q[1]) / 2 - Z * 0.27;
    ctx.fillStyle = '#fbf8f0';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) { const r = i % 2 ? 2.6 : 6, an = -Math.PI / 2 + (i / 10) * Math.PI * 2; ctx.lineTo(cx + Math.cos(an) * r, cy + Math.sin(an) * r); }
    ctx.closePath(); ctx.fill();
  }
  // 頂面（黑色橡膠邊）
  const up = (q) => [q[0], q[1] - Z];
  poly([up(A1), up(B1), up(B2), up(A2)]);
  ctx.fillStyle = '#3b3a42'; ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(...up(A1)); ctx.lineTo(...up(B1));
  ctx.moveTo(...up(A2)); ctx.lineTo(...up(B2));
  ctx.moveTo(...P); ctx.lineTo(...Q);
  if (!o.pa) { ctx.moveTo(...up(A1)); ctx.lineTo(...up(A2)); ctx.moveTo(...P); ctx.lineTo(P[0], P[1] - Z); }
  if (!o.na) { ctx.moveTo(...up(B1)); ctx.lineTo(...up(B2)); ctx.moveTo(...Q); ctx.lineTo(Q[0], Q[1] - Z); }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.5;
  const m1 = up([(A1[0] + A2[0]) / 2, (A1[1] + A2[1]) / 2]), m2 = up([(B1[0] + B2[0]) / 2, (B1[1] + B2[1]) / 2]);
  ctx.beginPath(); ctx.moveTo(...m1); ctx.lineTo(...m2); ctx.stroke();
}

// 鐵絲網：擋人不擋子彈。地上一條水泥座，上面柱子＋菱形網（半透明）
function drawFence(ctx, o, Z) {
  ctx.fillStyle = '#b9b4a8'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
  rrect(ctx, o.x, o.y, o.w, o.h, 3); ctx.fill(); ctx.stroke();
  const horiz = o.w >= o.h;
  const posts = [];
  if (horiz) {
    const y = o.y + o.h / 2;
    ctx.save();
    ctx.beginPath(); ctx.rect(o.x, y - Z, o.w, Z); ctx.clip();
    ctx.fillStyle = 'rgba(210,220,226,0.16)'; ctx.fillRect(o.x, y - Z, o.w, Z);
    ctx.strokeStyle = 'rgba(70,76,84,0.8)'; ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (let k = -Z; k < o.w + Z; k += 9) { ctx.moveTo(o.x + k, y); ctx.lineTo(o.x + k + Z, y - Z); ctx.moveTo(o.x + k, y - Z); ctx.lineTo(o.x + k + Z, y); }
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = INK; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(o.x, y - Z); ctx.lineTo(o.x + o.w, y - Z); ctx.stroke();
    ctx.strokeStyle = '#c9d0d6'; ctx.lineWidth = 2.5; ctx.stroke();
    const n = Math.max(1, Math.round(o.w / 70));
    for (let i = 0; i <= n; i++) posts.push([o.x + (o.w * i) / n, y]);
  } else {
    const x = o.x + o.w / 2;
    ctx.fillStyle = 'rgba(210,220,226,0.2)'; ctx.fillRect(x - 3, o.y - Z, 6, o.h + Z);
    ctx.strokeStyle = 'rgba(70,76,84,0.8)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); for (let y = o.y - Z; y < o.y + o.h; y += 7) { ctx.moveTo(x - 3, y); ctx.lineTo(x + 3, y + 7); } ctx.stroke();
    const n = Math.max(1, Math.round(o.h / 70));
    for (let i = 0; i <= n; i++) posts.push([x, o.y + (o.h * i) / n]);
  }
  for (const [px, py] of posts) {
    ctx.fillStyle = '#8a929a'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
    rrect(ctx, px - 3.5, py - Z - 5, 7, Z + 5, 2); ctx.fill(); ctx.stroke();
  }
}

// 木箱被打的裂痕
function crateCracks(ctx, o, stage) {
  const rand = seeded(Math.round(o.x * 13 + o.y * 7) + stage);
  ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.lineCap = 'round';
  ctx.beginPath();
  for (let k = 0; k < stage * 2; k++) {
    let x = o.x + o.w * (0.2 + rand() * 0.6), y = o.y + o.h * (0.2 + rand() * 0.6);
    ctx.moveTo(x, y);
    for (let s = 0; s < 3; s++) { x += (rand() - 0.5) * 18; y += (rand() - 0.5) * 18; ctx.lineTo(x, y); }
  }
  ctx.stroke();
  if (stage >= 2) {
    ctx.fillStyle = '#2b1a10';
    rrect(ctx, o.x + o.w * 0.3, o.y + o.h * 0.38, o.w * 0.4, 9, 2); ctx.fill();
  }
}

// 小攤子的屋頂：紅白條紋遮雨棚，前緣是一個個半圓
function drawKiosk(ctx, o) {
  ctx.save();
  rrect(ctx, o.x - 4, o.y - 2, o.w + 8, o.h + 2, 6); ctx.clip();
  for (let x = o.x - 4, i = 0; x < o.x + o.w + 4; x += 14, i++) { ctx.fillStyle = i % 2 ? '#fbf8f0' : '#e8452c'; ctx.fillRect(x, o.y - 2, 14, o.h + 2); }
  ctx.fillStyle = 'rgba(29,28,34,0.12)'; ctx.fillRect(o.x - 4, o.y + o.h * 0.55, o.w + 8, o.h * 0.45);
  ctx.restore();
  ctx.strokeStyle = INK; ctx.lineWidth = 3;
  rrect(ctx, o.x - 4, o.y - 2, o.w + 8, o.h + 2, 6); ctx.stroke();
  ctx.lineWidth = 2;
  for (let x = o.x - 4, i = 0; x < o.x + o.w + 4; x += 14, i++) {
    ctx.fillStyle = i % 2 ? '#fbf8f0' : '#e8452c';
    ctx.beginPath(); ctx.arc(x + 7, o.y + o.h, 7, 0, Math.PI); ctx.fill(); ctx.stroke();
  }
}

// 香油錢箱（櫻花神社）
function drawOffer(ctx, o) {
  block(ctx, o, '#6b3d22');
  ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.fillStyle = '#2b1a10';
  rrect(ctx, o.x + 6, o.y + 6, o.w - 12, o.h - 12, 3); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#a06a3c'; ctx.lineWidth = 3;
  ctx.beginPath(); for (let x = o.x + 11; x < o.x + o.w - 8; x += 7) { ctx.moveTo(x, o.y + 8); ctx.lineTo(x, o.y + o.h - 8); } ctx.stroke();
  ctx.strokeStyle = '#d9a632'; ctx.lineWidth = 3;
  rrect(ctx, o.x + 1.5, o.y + 1.5, o.w - 3, o.h - 3, 5); ctx.stroke();
}

// 貨櫃：屋頂有一條條浪板
function drawContainer(ctx, o) {
  const [top] = CONTAINER_COLORS[(o.c || 0) % CONTAINER_COLORS.length];
  block(ctx, o, top);
  const horiz = o.w >= o.h;
  ctx.strokeStyle = 'rgba(29,28,34,0.3)'; ctx.lineWidth = 2;
  ctx.beginPath();
  if (horiz) for (let x = o.x + 12; x < o.x + o.w - 8; x += 9) { ctx.moveTo(x, o.y + 6); ctx.lineTo(x, o.y + o.h - 6); }
  else for (let y = o.y + 12; y < o.y + o.h - 8; y += 9) { ctx.moveTo(o.x + 6, y); ctx.lineTo(o.x + o.w - 6, y); }
  ctx.stroke();
  ctx.fillStyle = 'rgba(29,28,34,0.35)';
  if (horiz) { ctx.fillRect(o.x + 3, o.y + 3, 7, o.h - 6); ctx.fillRect(o.x + o.w - 10, o.y + 3, 7, o.h - 6); }
  else { ctx.fillRect(o.x + 3, o.y + 3, o.w - 6, 7); ctx.fillRect(o.x + 3, o.y + o.h - 10, o.w - 6, 7); }
  ctx.fillStyle = INK;
  for (const [dx, dy] of [[6, 6], [o.w - 6, 6], [6, o.h - 6], [o.w - 6, o.h - 6]]) ctx.fillRect(o.x + dx - 3, o.y + dy - 3, 6, 6);
  const rand = seeded(Math.round(o.x * 5 + o.y * 3));
  rust(ctx, rand, o.x + 8, o.y + 8, o.w - 16, o.h - 16, Math.round((o.w + o.h) / 30));
}

// 繫船柱
function drawBollard(ctx, o) {
  ctx.fillStyle = '#3a3940'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffcf33';
  ctx.beginPath(); ctx.arc(o.x, o.y, o.r * 0.62, 0, Math.PI * 2); ctx.fill(); ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.beginPath(); ctx.arc(o.x - o.r * 0.3, o.y - o.r * 0.3, o.r * 0.2, 0, Math.PI * 2); ctx.fill();
}

// 影子形狀：障礙物腳印沿光的方向拉長（方塊是六邊形、圓是膠囊形）
function shadowPath(ctx, o, Z) {
  const dx = Z * LIGHT.x, dy = Z * LIGHT.y;
  ctx.beginPath();
  if (o.r) {
    const a = Math.atan2(dy, dx), r = o.kind === 'sakura' ? o.r * 1.05 : o.kind === 'jtree' ? o.r * 1.3 : o.r;
    ctx.arc(o.x, o.y, r, a + Math.PI / 2, a + Math.PI * 1.5);
    ctx.arc(o.x + dx, o.y + dy, r, a - Math.PI / 2, a + Math.PI / 2);
    ctx.closePath();
  } else {
    ctx.moveTo(o.x, o.y); ctx.lineTo(o.x + o.w, o.y); ctx.lineTo(o.x + o.w + dx, o.y + dy);
    ctx.lineTo(o.x + o.w + dx, o.y + o.h + dy); ctx.lineTo(o.x + dx, o.y + o.h + dy); ctx.lineTo(o.x, o.y + o.h);
    ctx.closePath();
  }
}

const SHADOW_FILL = 'rgba(38,30,58,0.26)';

// 不會動的障礙物的影子畫成一張圖（疊在彩漆上面，地上的漆也會被遮暗）
export function makeShadeLayer(arena, k) {
  const c = document.createElement('canvas');
  c.width = Math.round(ARENA_W * k); c.height = Math.round(ARENA_H * k);
  const g = c.getContext('2d');
  g.setTransform(k, 0, 0, k, 0, 0);
  g.fillStyle = '#261e3a';
  for (const o of arena.obstacles) {
    if (o.breakable || o.see) continue;
    const Z = heightOf(o);
    if (Z > 0) { shadowPath(g, o, Z); g.fill(); }
  }
  // 整張統一透明度（重疊的地方不會更黑），再加斜線
  const out = document.createElement('canvas');
  out.width = c.width; out.height = c.height;
  const og = out.getContext('2d');
  og.globalAlpha = 0.26; og.drawImage(c, 0, 0);
  og.globalAlpha = 1;
  g.globalCompositeOperation = 'source-in';
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = hatch(g, 'rgba(29,28,34,0.5)', 7 * k); g.fillRect(0, 0, c.width, c.height);
  og.globalAlpha = 0.55; og.drawImage(c, 0, 0);
  return out;
}

// 木箱的影子（每格畫，打破就沒有）
export function drawCrateShadow(ctx, o) {
  ctx.fillStyle = SHADOW_FILL;
  shadowPath(ctx, o, heightOf(o));
  ctx.fill();
}

// 每個障礙物先畫成一張小圖，比賽時跟角色一起依前後順序貼上去
export function makeObstacleSprite(o, k, stage = 0) {
  const Z = heightOf(o);
  const pad = 16 + (o.kind === 'jtree' ? o.r * 0.45 : 0) + (o.kind === 'column' ? o.r * 0.3 : 0);
  const x0 = (o.r ? o.x - o.r : o.x) - pad, y0 = (o.r ? o.y - o.r : o.y) - Z - pad;
  const w = (o.r ? o.r * 2 : o.w) + pad * 2, h = (o.r ? o.r * 2 : o.h) + Z + pad * 2;
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * k); c.height = Math.ceil(h * k);
  const g = c.getContext('2d');
  g.setTransform(k, 0, 0, k, -x0 * k, -y0 * k);
  drawObstacle(g, o, stage);
  // 排序用：角色腳底比這條線低（畫面下方）就畫在障礙物前面
  const sortY = o.r ? o.y : o.y + o.h * 0.6;
  return { c, x: x0, y: y0, w, h, sortY, top: y0 + pad, bottom: o.r ? o.y + o.r : o.y + o.h };
}

export const crateStage = (o) => (o.hp > BRAWL.crateHp * 0.66 ? 0 : o.hp > BRAWL.crateHp * 0.33 ? 1 : 2);

// 地面：地板、圍欄、平的障礙物（水池）。立體的障礙物另外畫
export function drawArena(ctx, arena) {
  if (arena.theme === 'office') floorOffice(ctx);
  else if (arena.theme === 'shrine') floorShrine(ctx);
  else if (arena.theme === 'harbor') floorHarbor(ctx);
  else if (arena.theme === 'plaza') floorPlaza(ctx);
  else if (arena.theme === 'ruins') floorRuins(ctx);
  else if (arena.theme === 'jungle') floorJungle(ctx);
  else floorRooftop(ctx);
  fence(ctx, arena.theme);
  for (const o of arena.obstacles) if (heightOf(o) === 0) drawTop(ctx, o);
}

// 鳥居橫梁畫在角色上面（角色從底下穿過）
export function drawArenaOverlay(ctx, arena) {
  drawToriiBeams(ctx, arena);
}

// 等候室的小圖：全部畫在一起
export function drawArenaThumb(canvas, arena) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return false;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d');
  const s = Math.min(w / ARENA_W, h / ARENA_H) * dpr;
  ctx.setTransform(s, 0, 0, s, (canvas.width - ARENA_W * s) / 2, (canvas.height - ARENA_H * s) / 2);
  drawArena(ctx, arena);
  ctx.fillStyle = 'rgba(38,30,58,0.26)';
  for (const o of arena.obstacles) { const Z = heightOf(o); if (Z > 0 && !o.see) { shadowPath(ctx, o, Z); ctx.fill(); } }
  drawPools(ctx, arena.pools || [], 0);
  drawPads(ctx, (arena.pads || []).map((p, i) => ({ ...p, id: i, usedAt: -9 })), 0);
  const list = arena.obstacles.filter((o) => heightOf(o) > 0).sort((a, b) => (a.r ? a.y : a.y + a.h * 0.6) - (b.r ? b.y : b.y + b.h * 0.6));
  for (const o of list) drawObstacle(ctx, o);
  drawToriiBeams(ctx, arena);
  return true;
}

// 整個畫面的光：中間亮、四角暗（暗角）
export function drawLighting(ctx, theme) {
  const g = ctx.createRadialGradient(ARENA_W / 2, ARENA_H * 0.45, ARENA_H * 0.25, ARENA_W / 2, ARENA_H / 2, ARENA_W * 0.62);
  const edge = { office: '30,34,52', harbor: '18,28,48', shrine: '60,24,40', plaza: '40,20,60', ruins: '50,34,20', jungle: '8,36,18' }[theme] || '20,40,60';
  g.addColorStop(0, 'rgba(255,244,214,0.07)');
  g.addColorStop(0.55, 'rgba(255,244,214,0)');
  g.addColorStop(1, `rgba(${edge},0.34)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, ARENA_W, ARENA_H);
}

// ── 場地機關 ─────────────────────────────────────────

// 油漆池：紫色黏漆，有厚度、亮面、會冒泡；旁邊倒著一個油漆桶
const GOO = '#8e5bd0';
function gooPath(p) {
  const rand = seeded((p.seed || 1) * 97 + Math.round(p.x));
  const path = new Path2D();
  const n = 14;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, rr = p.r * (0.82 + rand() * 0.3);
    pts.push([p.x + Math.cos(a) * rr * 1.12, p.y + Math.sin(a) * rr * 0.86]);
  }
  for (let i = 0; i < n; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % n];
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    if (i === 0) path.moveTo(mx, my); else path.quadraticCurveTo(x0, y0, mx, my);
  }
  path.quadraticCurveTo(pts[0][0], pts[0][1], (pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2);
  path.closePath();
  return path;
}
const gooCache = new Map();
export function drawPools(ctx, pools, time) {
  for (const p of pools) {
    let path = gooCache.get(p);
    if (!path) { path = gooPath(p); gooCache.set(p, path); }
    ctx.save();
    ctx.translate(2, 4);
    ctx.fillStyle = '#4b2a7a'; ctx.fill(path);
    ctx.restore();
    ctx.fillStyle = GOO; ctx.fill(path);
    ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke(path);
    ctx.save(); ctx.clip(path);
    ctx.fillStyle = 'rgba(60,20,110,0.35)';
    ctx.beginPath(); ctx.ellipse(p.x + p.r * 0.3, p.y + p.r * 0.35, p.r * 0.9, p.r * 0.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    // 亮面
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.beginPath(); ctx.ellipse(p.x - p.r * 0.35, p.y - p.r * 0.32, p.r * 0.42, p.r * 0.14, -0.35, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.arc(p.x - p.r * 0.62, p.y - p.r * 0.2, p.r * 0.06, 0, Math.PI * 2); ctx.fill();
    // 冒泡
    for (let k = 0; k < 3; k++) {
      const ph = (time * 0.7 + k * 0.37 + (p.seed || 0) * 0.13) % 1;
      const bx = p.x + Math.cos(k * 2.1 + (p.seed || 0)) * p.r * 0.5, by = p.y + Math.sin(k * 2.1 + (p.seed || 0)) * p.r * 0.35;
      ctx.strokeStyle = `rgba(255,255,255,${0.7 * (1 - ph)})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(bx, by, 3 + ph * 7, 0, Math.PI * 2); ctx.stroke();
    }
    // 倒掉的油漆桶
    const a = (p.seed || 1) * 1.7;
    const cx = p.x + Math.cos(a) * p.r * 1.05, cy = p.y + Math.sin(a) * p.r * 0.82;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(a + Math.PI / 2);
    ctx.fillStyle = '#d8dcdf'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
    rrect(ctx, -11, -15, 22, 26, 4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = GOO; ctx.beginPath(); ctx.ellipse(0, 11, 11, 4.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#e8452c'; ctx.fillRect(-11, -6, 22, 6); ctx.strokeRect(-11, -6, 22, 6);
    ctx.restore();
  }
}

// 彈跳板：黃黑警示圈＋彈簧板，箭頭指向落點；剛被踩會壓下去
export function drawPads(ctx, pads, time) {
  for (const p of pads) {
    const R = BRAWL.padR;
    const used = time - p.usedAt;
    const press = used >= 0 && used < 0.25 ? Math.sin((used / 0.25) * Math.PI) : 0;
    const a = Math.atan2(p.ty - p.y, p.tx - p.x);
    // 落點的虛線圈（淡淡的）
    ctx.strokeStyle = 'rgba(29,28,34,0.35)'; ctx.lineWidth = 2.5; ctx.setLineDash([6, 7]);
    ctx.beginPath(); ctx.ellipse(p.tx, p.ty + 4, 26, 11, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    // 底座
    ctx.fillStyle = '#26252b'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(p.x, p.y + 5, R + 4, (R + 4) * 0.62, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.save();
    ctx.beginPath(); ctx.ellipse(p.x, p.y + 5, R + 2, (R + 2) * 0.62, 0, 0, Math.PI * 2); ctx.clip();
    ctx.strokeStyle = '#ffcf33'; ctx.lineWidth = 6;
    ctx.beginPath(); for (let k = -60; k < 60; k += 14) { ctx.moveTo(p.x + k, p.y - 30); ctx.lineTo(p.x + k + 30, p.y + 40); } ctx.stroke();
    ctx.restore();
    // 板子（壓下去時變低）
    const lift = 9 - press * 7;
    ctx.fillStyle = '#e8452c'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(p.x, p.y + 5 - lift, R - 5, (R - 5) * 0.6, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // 箭頭（一閃一閃）
    const blink = 0.6 + 0.4 * Math.sin(time * 6 + p.id);
    ctx.save();
    ctx.translate(p.x, p.y + 5 - lift); ctx.scale(1, 0.6); ctx.rotate(a);
    ctx.fillStyle = `rgba(255,255,255,${blink})`; ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-4, -11); ctx.lineTo(-4, -4); ctx.lineTo(-13, -4); ctx.lineTo(-13, 4); ctx.lineTo(-4, 4); ctx.lineTo(-4, 11); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }
}

// ── 彩漆 ─────────────────────────────────────────────

// 顏色變深／變淺（f：-1 ~ 1）
const shadeCache = new Map();
export function shade(hex, f) {
  const key = hex + f;
  if (shadeCache.has(key)) return shadeCache.get(key);
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const t = f < 0 ? 0 : 255, k = Math.abs(f);
  r = Math.round(r + (t - r) * k); g = Math.round(g + (t - g) * k); b = Math.round(b + (t - b) * k);
  const out = `rgb(${r},${g},${b})`;
  shadeCache.set(key, out);
  return out;
}

// 不規則的圓團（濕漆的形狀）
function blobPath(path, x, y, r, rand, stretchA = null, n = 11) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    let rr = r * (0.74 + rand() * 0.46);
    if (stretchA != null) rr *= 1 + 0.4 * Math.max(0, Math.cos(a - stretchA));
    pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]);
  }
  const mid = (i) => [(pts[i][0] + pts[(i + 1) % n][0]) / 2, (pts[i][1] + pts[(i + 1) % n][1]) / 2];
  const m0 = mid(n - 1);
  path.moveTo(m0[0], m0[1]);
  for (let i = 0; i < n; i++) { const m = mid(i); path.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]); }
  path.closePath();
}

// 地上的彩漆：不規則濺開、順著子彈方向噴出去的尾巴和小點、深色厚邊、亮面
// a：子彈飛的方向（沒有就是到處濺）
export function splat(ctx, x, y, color, size = 1, rand = Math.random, a = null) {
  const r = 6.5 * size + rand() * 3.5 * Math.sqrt(size);
  const path = new Path2D();
  blobPath(path, x, y, r, rand, a);
  const drops = [];
  if (a != null) {
    // 往前噴的尾巴（尖的）
    const len = r * (1.5 + rand() * 1.3), w = r * 0.42;
    const ca = Math.cos(a), sa = Math.sin(a);
    path.moveTo(x - sa * w, y + ca * w);
    path.quadraticCurveTo(x + ca * len * 0.55 - sa * w * 0.4, y + sa * len * 0.55 + ca * w * 0.4, x + ca * len, y + sa * len);
    path.quadraticCurveTo(x + ca * len * 0.55 + sa * w * 0.4, y + sa * len * 0.55 - ca * w * 0.4, x + sa * w, y - ca * w);
    path.closePath();
    const nd = 2 + Math.round(rand() * 2 + size * 1.5);
    for (let k = 0; k < nd; k++) {
      const da = a + (rand() - 0.5) * 0.7, d = r * (1.5 + k * 0.6 + rand() * 0.5), s = r * Math.max(0.08, 0.3 - k * 0.05) * (0.6 + rand() * 0.6);
      drops.push([x + Math.cos(da) * d, y + Math.sin(da) * d, s]);
    }
  }
  const ns = 3 + Math.round(rand() * 3 + size * 2);
  for (let k = 0; k < ns; k++) {
    const da = rand() * Math.PI * 2, d = r * (1.1 + rand() * 1.3), s = r * (0.07 + rand() * 0.16);
    drops.push([x + Math.cos(da) * d, y + Math.sin(da) * d, s]);
  }
  for (const [dx, dy, s] of drops) { path.moveTo(dx + s, dy); path.arc(dx, dy, s, 0, Math.PI * 2); }
  ctx.save();
  // 厚度：往右下偏一點的深色
  ctx.save();
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = shade(color, -0.42);
  ctx.translate(0.7 + size * 0.5, 1.2 + size * 0.8);
  ctx.fill(path);
  ctx.restore();
  ctx.globalAlpha = 0.93;
  ctx.fillStyle = color;
  ctx.fill(path);
  // 亮面（濕的反光）
  ctx.globalAlpha = 0.3;
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.ellipse(x - r * 0.22, y - r * 0.28, r * 0.46, r * 0.24, -0.5, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 0.8;
  ctx.beginPath(); ctx.arc(x - r * 0.42, y - r * 0.38, Math.max(0.8, r * 0.11), 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// ── 角色與武器 ───────────────────────────────────────

function drawGun(ctx, p, k = GUN_K) {
  const w = p.weapon.id;
  ctx.save();
  ctx.translate(p.x, p.y - 10 * k);
  ctx.rotate(p.aim);
  ctx.scale(k, k);
  ctx.strokeStyle = INK; ctx.lineWidth = 2;
  const len = w === 'sniper' ? 40 : w === 'shotgun' ? 28 : 26;
  const thick = w === 'shotgun' ? 11 : 8;
  ctx.fillStyle = '#4a4f5c';
  rrect(ctx, 6, -thick / 2, len, thick, 3); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(8, -thick / 2 + 1.5, len - 6, 2);
  // 彩漆罐（玩家顏色）
  ctx.fillStyle = p.color;
  ctx.beginPath(); ctx.arc(14, -thick / 2 - 4, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.arc(12, -thick / 2 - 6, 1.8, 0, Math.PI * 2); ctx.fill();
  if (w === 'sniper') { ctx.fillStyle = '#c9d2d8'; rrect(ctx, 16, thick / 2 - 1, 14, 5, 2); ctx.fill(); ctx.stroke(); }
  ctx.fillStyle = p.color;
  ctx.fillRect(6 + len - 4, -thick / 2 + 1, 4, thick - 2);
  ctx.restore();
}

// Q 版角色圖：每張圖的像素比例一樣（耳朵、光環比較高的角色圖也比較高），腳底對齊角色位置下方
export const SPRITE_SCALE = 0.235;     // 世界單位／圖片像素（電視上看得清楚）
const FOOT = 18;                       // 腳底在角色中心下方多少
const GUN_K = 1.2;

// 角色圖疊上彩漆污漬、受擊閃光、低血量紅光（只蓋在角色身上）
const scratch = typeof document !== 'undefined' ? document.createElement('canvas') : null;
function composeSprite(img, W, H, res, { flash = 0, flashColor = '#fff', tint = null, stains = null, gray = 0 }) {
  const cw = Math.max(2, Math.ceil(W * res)), ch = Math.max(2, Math.ceil(H * res));
  if (scratch.width < cw || scratch.height < ch) { scratch.width = Math.max(scratch.width, cw); scratch.height = Math.max(scratch.height, ch); }
  const g = scratch.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;
  g.clearRect(0, 0, cw + 2, ch + 2);
  g.drawImage(img, 0, 0, cw, ch);
  g.globalCompositeOperation = 'source-atop';
  if (gray > 0) { g.globalAlpha = gray; g.fillStyle = '#8d8a96'; g.fillRect(0, 0, cw, ch); }
  if (stains) {
    for (const s of stains) {
      const rand = seeded(s.seed);
      const sx = s.u * cw, sy = s.v * ch, sr = s.r * cw;
      const path = new Path2D();
      blobPath(path, sx, sy, sr, rand, Math.PI / 2, 9);
      // 往下流的漆
      const dl = sr * (1.2 + rand() * 1.6), dw = sr * 0.28;
      path.moveTo(sx - dw, sy); path.lineTo(sx - dw * 0.7, sy + dl); path.arc(sx, sy + dl, dw * 0.7, Math.PI, 0, true); path.lineTo(sx + dw, sy);
      g.globalAlpha = 0.95; g.fillStyle = shade(s.color, -0.35);
      g.save(); g.translate(0, sr * 0.12); g.fill(path); g.restore();
      g.fillStyle = s.color; g.fill(path);
      g.globalAlpha = 0.45; g.fillStyle = '#fff';
      g.beginPath(); g.arc(sx - sr * 0.3, sy - sr * 0.3, sr * 0.22, 0, Math.PI * 2); g.fill();
    }
  }
  if (tint) { g.globalAlpha = tint.a; g.fillStyle = tint.color; g.fillRect(0, 0, cw, ch); }
  if (flash > 0) { g.globalAlpha = flash; g.fillStyle = flashColor; g.fillRect(0, 0, cw, ch); }
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
  return [scratch, cw, ch];
}

function spriteFor(p, time) {
  // 吃到道具（連射、加速鞋、三向彈）、放必殺技、剛出招（開槍的出招特效）：換成手上拿東西的圖
  const holding = time < p.rapidUntil || time < p.speedUntil || time < p.tripleUntil || time < (p.barrageUntil || 0) || attacking('brawl' + p.id);
  const pose = holding ? 'hold' : 'sprite';
  return { pose, img: charaImage(p.chara, pose) };
}

// 受擊的反應（0~1 的進度，1 = 結束）：往被打的反方向後仰、壓扁再彈回
function hurtPose(hurt) {
  if (!hurt || hurt.k >= 1) return { rot: 0, sx: 1, sy: 1, dx: 0 };
  const e = Math.sin(hurt.k * Math.PI) * (1 - hurt.k * 0.4);
  const dir = Math.cos(hurt.a) >= 0 ? 1 : -1;     // 子彈往右飛 → 往右倒
  const big = Math.min(1.4, 0.6 + (hurt.dmg || 10) / 30);
  return { rot: dir * 0.3 * e * big, sx: 1 + 0.12 * e * big, sy: 1 - 0.14 * e * big, dx: dir * 7 * e * big };
}

// 角色（世界座標）。opts：
//   hitFlash（0~1 白閃）、flashColor、hurt {k, a, dmg}、stains（身上的漆）、scale、res（像素密度）、
//   ghost（被障礙物擋住時的半透明輪廓）
export function drawFighter(ctx, p, time, opts = {}) {
  const { hitFlash = 0, flashColor = '#fff', hurt = null, stains = null, scale = 1, res = 2, ghost = false } = opts;
  const { pose, img } = spriteFor(p, time);
  const ready = img && img.complete && img.naturalWidth;
  const pop = posePop('brawl' + p.id, pose);
  const popK = pop ? 1 + Math.sin(pop * Math.PI) * 0.14 : 1;
  const air = p.z || 0;
  const airK = 1 + air / 520;
  const H = (ready ? img.naturalHeight * SPRITE_SCALE : 90) * popK * scale * airK;
  const W = (ready ? img.naturalWidth * SPRITE_SCALE : 60) * (pop ? 2 - popK : 1) * scale * airK;
  const foot = p.y + FOOT * scale;
  const slipping = (p.slipT || 0) > 0;
  const facingLeft = slipping ? Math.floor(time * 12) % 2 === 0 : flipFor(p.chara, pose, Math.cos(p.aim) < -0.05);
  const protectedNow = time < p.protectUntil;
  const blink = protectedNow && Math.floor(time * 10) % 2 === 0;
  const asleep = time < (p.sleepUntil || 0);
  const moving = !asleep && Math.hypot(p.vx || 0, p.vy || 0) > 20 && !air;
  const bob = moving ? Math.abs(Math.sin(time * 14 + (p.x + p.y) * 0.01)) * 3.5 * scale : 0;
  const hp = hurtPose(hurt);
  const lowHp = p.hp > 0 && p.hp < 30;
  p._tagY = foot - H - air - 12;

  if (ghost) {
    if (!ready) return;
    ctx.save();
    ctx.globalAlpha = 0.32;
    ctx.translate(p.x + hp.dx, foot - bob - air);
    if (facingLeft) ctx.scale(-1, 1);
    ctx.drawImage(img, -W / 2, -H, W, H);
    ctx.restore();
    return;
  }

  // 腳下：影子（往右下偏，跟障礙物同一個光）＋玩家顏色的圈
  const sh = 1 / (1 + air / 90);
  ctx.fillStyle = 'rgba(38,30,58,0.3)';
  ctx.beginPath(); ctx.ellipse(p.x + 5 + air * 0.25, foot + 2, 27 * scale * sh, 9 * scale * sh, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.ellipse(p.x, foot - 1, 27 * scale, 10 * scale, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = p.color; ctx.lineWidth = 3;
  ctx.stroke();

  // 衝刺殘影
  if (p.dashT > 0 && ready) {
    for (let k = 1; k <= 3; k++) {
      ctx.globalAlpha = 0.28 / k;
      ctx.drawImage(img, p.x - p.vx * 0.028 * k - W / 2, foot - H - p.vy * 0.028 * k, W, H);
    }
    ctx.globalAlpha = 1;
  }
  const gp = { ...p, y: p.y - air };
  const behind = Math.sin(p.aim) < -0.3;      // 槍往上指時畫在身體後面
  if (behind && !asleep) drawGun(ctx, gp, GUN_K * scale);
  if (ready) {
    // 受擊閃光：先白、再變成打人者的顏色
    let flash = 0, fc = '#fff';
    if (hitFlash > 0) { flash = hitFlash > 0.1 ? 0.85 : hitFlash * 5; fc = hitFlash > 0.1 ? '#fff' : flashColor; }
    const tint = lowHp ? { color: '#ff2a3a', a: 0.12 + 0.2 * Math.abs(Math.sin(time * 7)) } : asleep ? { color: '#6b4fb0', a: 0.2 } : null;
    const fancy = flash > 0 || tint || (stains && stains.length);
    ctx.save();
    ctx.globalAlpha = blink ? 0.45 : 1;
    ctx.translate(p.x + hp.dx, foot - bob - air);
    ctx.rotate(hp.rot + (asleep ? (facingLeft ? -0.18 : 0.18) : 0) + (slipping ? Math.sin(time * 30) * 0.5 : 0));
    ctx.scale((facingLeft ? -1 : 1) * hp.sx, hp.sy);
    if (fancy) {
      // 身上的漆跟著身體翻面（wu 是畫面上的左右位置）
      const st = stains && stains.map((q) => ({ ...q, u: q.u != null ? q.u : facingLeft ? 1 - q.wu : q.wu }));
      const [c, cw, ch] = composeSprite(img, W, H, res, { flash, flashColor: fc, tint, stains: st });
      ctx.drawImage(c, 0, 0, cw, ch, -W / 2, -H, W, H);
    } else ctx.drawImage(img, -W / 2, -H, W, H);
    ctx.restore();
  } else {
    ctx.fillStyle = p.color; ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(p.x, p.y - 12 - air, BRAWL.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  if (!behind && !asleep) drawGun(ctx, gp, GUN_K * scale);
  const top = foot - H - air;
  if (protectedNow) {
    ctx.strokeStyle = 'rgba(46,196,208,0.9)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(p.x, top + H * 0.52, Math.max(W, 54) * 0.6, H * 0.56, 0, 0, Math.PI * 2); ctx.stroke();
  }
  if (p.shield > 0) {
    ctx.strokeStyle = 'rgba(46,196,208,0.75)'; ctx.lineWidth = 4;
    ctx.setLineDash([8, 6]);
    ctx.beginPath(); ctx.arc(p.x, top + H * 0.55, H * 0.6, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
  // 受擊：頭旁邊噴汗＋生氣符號
  if (hurt && hurt.k < 1) drawPainMarks(ctx, p.x + hp.dx, top + H * 0.2, hurt, W);
  if (asleep) drawZzz(ctx, p.x + (facingLeft ? -W * 0.3 : W * 0.3), top + H * 0.1, time);
  // 身上的效果：繞著腳下轉的小球（連射加速、加速鞋、三向彈）
  const buffs = [];
  if (time < p.rapidUntil) buffs.push(POWERS.rapid.color);
  if (time < p.speedUntil) buffs.push(POWERS.speed.color);
  if (time < p.tripleUntil) buffs.push(POWERS.triple.color);
  buffs.forEach((c, i) => {
    const a = time * 4 + (i / buffs.length) * Math.PI * 2;
    const bx = p.x + Math.cos(a) * 32 * scale, by = foot - 1 + Math.sin(a) * 12 * scale;
    ctx.fillStyle = c; ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(bx, by, 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  });
  // 加速鞋：腳邊的速度線
  if (time < p.speedUntil && moving) {
    const sp = Math.hypot(p.vx, p.vy) || 1;
    ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (const off of [-9, 0, 9]) {
      const sx = p.x - (p.vx / sp) * 26 - (p.vy / sp) * off, sy = foot - 4 - (p.vy / sp) * 26 + (p.vx / sp) * off * 0.4;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - (p.vx / sp) * 18, sy - (p.vy / sp) * 18); ctx.stroke();
    }
  }
}

// 噴出去的汗滴＋漫畫的生氣符號
function drawPainMarks(ctx, x, y, hurt, W) {
  const k = hurt.k, dir = Math.cos(hurt.a) >= 0 ? -1 : 1;     // 往打過來的那一邊噴
  ctx.save();
  ctx.globalAlpha = Math.min(1, (1 - k) * 2);
  ctx.strokeStyle = INK; ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const a = -Math.PI / 2 + dir * (0.5 + i * 0.45);
    const d = W * 0.35 + k * 26 + i * 4;
    const sx = x + Math.cos(a) * d, sy = y + Math.sin(a) * d * 0.8;
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(a + Math.PI / 2);
    ctx.fillStyle = '#bfe8f6';
    ctx.beginPath(); ctx.moveTo(0, -7); ctx.quadraticCurveTo(5, 1, 0, 5); ctx.quadraticCurveTo(-5, 1, 0, -7); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  // 生氣符號（四個弧）
  const ax = x - dir * W * 0.32, ay = y - 6, s = 7 + Math.sin(k * Math.PI) * 3;
  ctx.strokeStyle = '#e23a2c'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (let q = 0; q < 4; q++) {
    const a = q * Math.PI / 2 + Math.PI / 4;
    ctx.beginPath(); ctx.arc(ax + Math.cos(a) * s, ay + Math.sin(a) * s, s * 0.7, a + Math.PI * 0.75, a + Math.PI * 1.25); ctx.stroke();
  }
  ctx.restore();
}

// 睡著的 Zzz
function drawZzz(ctx, x, y, time) {
  ctx.save();
  ctx.font = '20px "Bangers", system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  for (let i = 0; i < 3; i++) {
    const ph = (time * 0.8 + i / 3) % 1;
    const s = 0.7 + ph * 0.7;
    ctx.globalAlpha = Math.min(1, (1 - ph) * 2);
    ctx.save(); ctx.translate(x + ph * 22 + Math.sin(ph * 6) * 4, y - ph * 40); ctx.scale(s, s);
    ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.strokeText('Z', 0, 0);
    ctx.fillStyle = '#d9b8ff'; ctx.fillText('Z', 0, 0);
    ctx.restore();
  }
  ctx.restore();
}

// 被擊倒：往後飛、轉成躺平、全身沾滿對手的漆、頭上轉星星，最後靈魂飄走、淡出
// d: { chara, color(被擊倒的人), paint(打人者的顏色), x, y, a(被打的方向), age(秒), stains }
export const DOWN_TIME = 2.1;
export function drawDowned(ctx, d, { res = 2 } = {}) {
  const img = charaImage(d.chara, 'sprite');
  if (!img || !img.complete || !img.naturalWidth) return;
  const t = d.age;
  const H = img.naturalHeight * SPRITE_SCALE, W = img.naturalWidth * SPRITE_SCALE;
  const dir = Math.cos(d.a) >= 0 ? 1 : -1;
  const fly = Math.min(1, t / 0.38);
  const ease = 1 - (1 - fly) * (1 - fly);
  const x = d.x + Math.cos(d.a) * 46 * ease, y = d.y + FOOT + Math.sin(d.a) * 22 * ease;
  const hop = fly < 1 ? Math.sin(fly * Math.PI) * 42 : 0;
  // 落地時的小彈跳
  const land = t > 0.38 && t < 0.58 ? Math.sin(((t - 0.38) / 0.2) * Math.PI) * 6 : 0;
  const rot = dir * (Math.PI / 2) * Math.min(1, ease * 1.15);
  const fade = t > DOWN_TIME - 0.45 ? Math.max(0, (DOWN_TIME - t) / 0.45) : 1;
  ctx.save();
  ctx.globalAlpha = fade;
  // 影子
  ctx.fillStyle = 'rgba(38,30,58,0.3)';
  ctx.beginPath(); ctx.ellipse(x + dir * H * 0.45 * ease + 4, y + 2, 16 + H * 0.45 * ease, 9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.translate(x, y - hop - land);
  ctx.rotate(rot);
  ctx.scale(dir < 0 ? -1 : 1, 1);
  const [c, cw, ch] = composeSprite(img, W, H, res, { tint: { color: d.paint, a: 0.28 + 0.22 * ease }, stains: d.stains, gray: 0.15 * ease });
  ctx.drawImage(c, 0, 0, cw, ch, -W / 2, -H, W, H);
  ctx.restore();
  // 頭上轉圈的星星（頭在倒下去的那一邊）
  if (t > 0.3) {
    const hx = x + dir * H * 0.78, hy = y - 16;
    ctx.save();
    ctx.globalAlpha = fade;
    for (let i = 0; i < 3; i++) {
      const a = t * 7 + (i / 3) * Math.PI * 2;
      const sx = hx + Math.cos(a) * 20, sy = hy - 10 + Math.sin(a) * 7;
      starShape(ctx, sx, sy, 6.5, i === 0 ? '#ffcf33' : i === 1 ? '#fbf1d8' : '#ff8a4c');
    }
    // 靈魂飄出來
    if (t > 0.7) {
      const u = (t - 0.7) / (DOWN_TIME - 0.7);
      const gx = hx + Math.sin(u * 8) * 6, gy = hy - 20 - u * 60;
      ctx.globalAlpha = fade * 0.85;
      ctx.fillStyle = '#fbf8f0'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(gx, gy, 9, Math.PI, 0);
      ctx.lineTo(gx + 9, gy + 10); ctx.quadraticCurveTo(gx + 5, gy + 6, gx + 3, gy + 11); ctx.quadraticCurveTo(gx, gy + 6, gx - 3, gy + 11);
      ctx.quadraticCurveTo(gx - 5, gy + 6, gx - 9, gy + 10); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath(); ctx.arc(gx - 3, gy - 1, 1.6, 0, Math.PI * 2); ctx.arc(gx + 3, gy - 1, 1.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  // 搞笑擊倒（每次隨機一種）：辭呈飛走／腳邊長出「已讀不回」墓碑／頭那邊插一支投降白旗
  if (d.gag) {
    ctx.save();
    ctx.globalAlpha = fade;
    if (d.gag === 'letter' && t > 0.12) {
      const u = Math.min(1, (t - 0.12) / 1.5);
      const lx = x + dir * H * 0.3 - dir * (10 + u * 110) + Math.sin(u * 13) * 12;
      const ly = y - 34 - Math.sin(Math.min(1, u * 1.8) * Math.PI / 2) * 96 + u * u * 34;
      drawLetter(ctx, lx, ly, { rot: Math.sin(u * 11) * 0.55 - dir * u * 1.6, scale: 1.15, alpha: u > 0.85 ? (1 - u) / 0.15 : 1 });
    } else if (d.gag === 'tomb' && t > 0.45) {
      drawTomb(ctx, x - dir * 30, y - 2, Math.min(1, (t - 0.45) / 0.35), { scale: 1.1 });
    } else if (d.gag === 'flag' && t > 0.42) {
      drawWhiteFlag(ctx, x + dir * (H * 1.05 + 22), y - 2, t, { k: Math.min(1, (t - 0.42) / 0.3), scale: 1.1 });
    }
    ctx.restore();
  }
}

function starShape(ctx, x, y, r, color) {
  ctx.fillStyle = color; ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i / 10) * Math.PI * 2, rr = i % 2 ? r * 0.45 : r;
    if (i === 0) ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); else ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath(); ctx.fill(); ctx.stroke();
}

// 佛系結界：金色光圈＋旋轉的法輪線條（地面層）
export function drawZen(ctx, p, time) {
  const left = p.zenUntil - time;
  if (left <= 0) return;
  const R = SP.zen.r * Math.min(1, (SP.zen.time - left) * 6 + 0.2);
  const fade = Math.min(1, left * 2);
  ctx.save();
  ctx.globalAlpha = fade;
  const g = ctx.createRadialGradient(p.x, p.y, R * 0.2, p.x, p.y, R);
  g.addColorStop(0, 'rgba(255,216,107,0.05)'); g.addColorStop(0.85, 'rgba(255,216,107,0.22)'); g.addColorStop(1, 'rgba(255,216,107,0.4)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(p.x, p.y + 10, R, R * 0.8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#f3c93e'; ctx.lineWidth = 3;
  ctx.setLineDash([14, 10]); ctx.lineDashOffset = -time * 40;
  ctx.beginPath(); ctx.ellipse(p.x, p.y + 10, R, R * 0.8, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(243,201,62,0.6)'; ctx.lineWidth = 2;
  for (let i = 0; i < 8; i++) {
    const a = time * 0.8 + (i / 8) * Math.PI * 2;
    ctx.beginPath(); ctx.moveTo(p.x + Math.cos(a) * R * 0.35, p.y + 10 + Math.sin(a) * R * 0.28); ctx.lineTo(p.x + Math.cos(a) * R * 0.92, p.y + 10 + Math.sin(a) * R * 0.74); ctx.stroke();
  }
  ctx.restore();
}

// 名牌＋血條＋必殺技集氣條（世界座標）
export function drawFighterTag(ctx, p, rank) {
  const y = p._tagY != null ? p._tagY : p.y - 96;
  const bw = 52;
  ctx.fillStyle = INK;
  rrect(ctx, p.x - bw / 2 - 2, y - 2, bw + 4, 14, 4); ctx.fill();
  const hp = Math.max(0, p.hp) / BRAWL.hp;
  ctx.fillStyle = hp > 0.6 ? '#5fbf5a' : hp > 0.3 ? '#f3c93e' : '#e8452c';
  rrect(ctx, p.x - bw / 2, y, bw * hp, 6, 3); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  rrect(ctx, p.x - bw / 2 + 2, y + 0.5, Math.max(0, bw * hp - 4), 2, 1); ctx.fill();
  if (p.shield > 0) {
    ctx.fillStyle = '#2ec4d0';
    rrect(ctx, p.x - bw / 2, y, bw * Math.min(1, p.shield / 50), 3, 2); ctx.fill();
  }
  // 集氣條：滿了會閃
  const sp = Math.min(1, (p.sp || 0) / BRAWL.spMax);
  const full = sp >= 1;
  ctx.fillStyle = full ? (Math.floor(performance.now() / 160) % 2 ? '#ffcf33' : '#fff3b0') : '#d9b8ff';
  rrect(ctx, p.x - bw / 2, y + 7.5, bw * sp, 3, 1.5); ctx.fill();
  ctx.font = '900 14px system-ui, "PingFang TC", "Noto Sans TC", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const nameW = ctx.measureText(p.name).width;
  const total = 17 + 3 + nameW;
  const x0 = p.x - total / 2, ly = y - 13;
  // 名次圓章
  ctx.fillStyle = p.color; ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x0 + 8.5, ly, 8.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = 'italic 900 11px system-ui, sans-serif';
  ctx.lineWidth = 3; ctx.strokeStyle = INK;
  ctx.strokeText(String(rank), x0 + 8.5, ly + 0.5);
  ctx.fillStyle = '#fff';
  ctx.fillText(String(rank), x0 + 8.5, ly + 0.5);
  // 名字
  ctx.font = '900 14px system-ui, "PingFang TC", "Noto Sans TC", sans-serif';
  ctx.textAlign = 'left';
  ctx.lineWidth = 4;
  ctx.strokeStyle = INK;
  ctx.strokeText(p.name, x0 + 20, ly);
  ctx.fillStyle = '#fff';
  ctx.fillText(p.name, x0 + 20, ly);
  if (full) {
    ctx.font = '13px "Bangers", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3; ctx.strokeStyle = INK;
    ctx.strokeText('SP', p.x + bw / 2 + 12, y + 5);
    ctx.fillStyle = '#ffcf33';
    ctx.fillText('SP', p.x + bw / 2 + 12, y + 5);
  }
  // 連殺中：名字旁邊一團火＋連殺數
  if (p.streak >= 2) {
    const fx = x0 + total + 12, fy = ly - 2;
    const fl = 1 + Math.sin(performance.now() / 70) * 0.08;
    ctx.save();
    ctx.translate(fx, fy); ctx.scale(fl, fl);
    ctx.fillStyle = p.streak >= 5 ? '#a259ff' : '#e23a2c'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -14); ctx.quadraticCurveTo(10, -4, 8, 4); ctx.quadraticCurveTo(6, 10, 0, 10);
    ctx.quadraticCurveTo(-6, 10, -8, 4); ctx.quadraticCurveTo(-9, -4, -3, -6); ctx.quadraticCurveTo(-2, -10, 0, -14);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffcf33';
    ctx.beginPath(); ctx.moveTo(0, -4); ctx.quadraticCurveTo(5, 2, 3, 6); ctx.quadraticCurveTo(0, 8, -3, 6); ctx.quadraticCurveTo(-4, 1, 0, -4); ctx.fill();
    ctx.restore();
    ctx.font = '14px "Bangers", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.lineWidth = 3; ctx.strokeStyle = INK;
    ctx.strokeText('×' + p.streak, fx + 9, fy + 2);
    ctx.fillStyle = '#ffcf33';
    ctx.fillText('×' + p.streak, fx + 9, fy + 2);
  }
}

// ── 子彈 ─────────────────────────────────────────────

export function drawBullet(ctx, b) {
  const sp = Math.hypot(b.vx, b.vy) || 1;
  const ux = b.vx / sp, uy = b.vy / sp;
  if (b.pierce) { drawHomerun(ctx, b, ux, uy); return; }
  // 拖尾：越快越長、尾巴尖
  const L = Math.min(70, sp * 0.034) * (b.homing ? 0.6 : 1);
  ctx.fillStyle = b.color;
  ctx.globalAlpha = 0.5;
  ctx.beginPath();
  ctx.moveTo(b.x - uy * b.r, b.y + ux * b.r);
  ctx.lineTo(b.x - ux * L, b.y - uy * L);
  ctx.lineTo(b.x + uy * b.r, b.y - ux * b.r);
  ctx.closePath(); ctx.fill();
  ctx.globalAlpha = 1;
  if (sp > 1200) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - ux * L * 0.8, b.y - uy * L * 0.8); ctx.stroke();
  }
  if (b.homing) {
    // 追蹤彈：後面冒煙
    ctx.fillStyle = 'rgba(240,236,226,0.7)';
    for (let k = 1; k <= 3; k++) { ctx.beginPath(); ctx.arc(b.x - ux * (10 + k * 9), b.y - uy * (10 + k * 9), 3 + k * 1.5, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#ff8a4c';
    ctx.beginPath(); ctx.arc(b.x - ux * 8, b.y - uy * 8, 4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = b.color;
  ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.beginPath(); ctx.arc(b.x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.3, 0, Math.PI * 2); ctx.fill();
}

// 全壘打：一顆超大棒球（玩家顏色的縫線）＋速度線
function drawHomerun(ctx, b, ux, uy) {
  ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (const off of [-12, 0, 12]) {
    ctx.beginPath();
    ctx.moveTo(b.x - ux * (b.r + 8) - uy * off, b.y - uy * (b.r + 8) + ux * off);
    ctx.lineTo(b.x - ux * (b.r + 50 - Math.abs(off)) - uy * off, b.y - uy * (b.r + 50 - Math.abs(off)) + ux * off);
    ctx.stroke();
  }
  ctx.fillStyle = b.color; ctx.globalAlpha = 0.45;
  ctx.beginPath(); ctx.arc(b.x - ux * 14, b.y - uy * 14, b.r * 1.1, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#fbf8f0'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = b.color; ctx.lineWidth = 3;
  const t = performance.now() / 60;
  ctx.beginPath(); ctx.arc(b.x - b.r * 0.9, b.y, b.r * 0.75, -1 + t * 0.1, 1 + t * 0.1); ctx.stroke();
  ctx.beginPath(); ctx.arc(b.x + b.r * 0.9, b.y, b.r * 0.75, Math.PI - 1 + t * 0.1, Math.PI + 1 + t * 0.1); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath(); ctx.arc(b.x - b.r * 0.35, b.y - b.r * 0.4, b.r * 0.2, 0, Math.PI * 2); ctx.fill();
}

// 催眠枕頭：拋物線飛過去（影子在地上），落點有一圈紫色虛線
export function drawLob(ctx, l, time) {
  const u = Math.min(1, l.t / l.T);
  const x = l.x0 + (l.x1 - l.x0) * u, y = l.y0 + (l.y1 - l.y0) * u;
  const z = Math.sin(u * Math.PI) * 150;
  ctx.strokeStyle = 'rgba(162,89,255,0.85)'; ctx.lineWidth = 3; ctx.setLineDash([8, 6]); ctx.lineDashOffset = -time * 30;
  ctx.beginPath(); ctx.ellipse(l.x1, l.y1, SP.sleep.r * (1 - u * 0.15), SP.sleep.r * 0.8 * (1 - u * 0.15), 0, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(38,30,58,0.3)';
  ctx.beginPath(); ctx.ellipse(x, y, 18, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.translate(x, y - z);
  ctx.rotate(u * Math.PI * 3);
  ctx.fillStyle = '#fbf8f0'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
  rrect(ctx, -20, -13, 40, 26, 11); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#a259ff'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-12, -10); ctx.lineTo(-12, 10); ctx.moveTo(0, -12); ctx.lineTo(0, 12); ctx.moveTo(12, -10); ctx.lineTo(12, 10); ctx.stroke();
  ctx.restore();
}

// ── 道具 ─────────────────────────────────────────────

export function drawPower(ctx, pw, time) {
  const bob = Math.sin(time * 4 + pw.id) * 4;
  const x = pw.x, y = pw.y + bob;
  const def = POWERS[pw.kind];
  ctx.fillStyle = 'rgba(20,20,30,0.2)';
  ctx.beginPath(); ctx.ellipse(pw.x, pw.y + 18, 14, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = def.color;
  ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x, y, 17, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
  ctx.beginPath();
  if (pw.kind === 'heal') {
    ctx.rect(x - 3.5, y - 10, 7, 20); ctx.rect(x - 10, y - 3.5, 20, 7);
  } else if (pw.kind === 'shield') {
    ctx.moveTo(x, y - 11); ctx.lineTo(x + 9, y - 7); ctx.lineTo(x + 8, y + 3); ctx.lineTo(x, y + 11); ctx.lineTo(x - 8, y + 3); ctx.lineTo(x - 9, y - 7); ctx.closePath();
  } else if (pw.kind === 'rapid') {
    for (const dx of [-7, 0, 7]) { ctx.moveTo(x + dx + 3.5, y); ctx.arc(x + dx, y, 3.5, 0, Math.PI * 2); }
  } else if (pw.kind === 'triple') {
    // 三支散開的箭頭
    for (const a of [-0.55, 0, 0.55]) {
      const ca = Math.cos(a - Math.PI / 2), sa = Math.sin(a - Math.PI / 2);
      const tx = x + ca * 11, ty = y + 4 + sa * 11;
      ctx.moveTo(x - ca * 2, y + 6 - sa * 2); ctx.lineTo(tx, ty);
      ctx.moveTo(tx + 0.01, ty); ctx.arc(tx, ty, 3, 0, Math.PI * 2);
    }
  } else if (pw.kind === 'bomb') {
    // 圓滾滾的炸彈＋引信
    ctx.moveTo(x + 8, y + 2); ctx.arc(x, y + 2, 8, 0, Math.PI * 2);
  } else {
    ctx.moveTo(x + 3, y - 12); ctx.lineTo(x - 7, y + 2); ctx.lineTo(x, y + 2); ctx.lineTo(x - 3, y + 12); ctx.lineTo(x + 7, y - 2); ctx.lineTo(x, y - 2); ctx.closePath();
  }
  ctx.fill(); ctx.stroke();
  if (pw.kind === 'triple') {
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    ctx.beginPath();
    for (const a of [-0.55, 0, 0.55]) {
      const ca = Math.cos(a - Math.PI / 2), sa = Math.sin(a - Math.PI / 2);
      ctx.moveTo(x - ca * 2, y + 6 - sa * 2); ctx.lineTo(x + ca * 11, y + 4 + sa * 11);
    }
    ctx.stroke();
  } else if (pw.kind === 'bomb') {
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.arc(x, y + 2, 6.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x - 2, y, 3, Math.PI, Math.PI * 1.5); ctx.stroke();
    ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x + 4, y - 4); ctx.quadraticCurveTo(x + 8, y - 12, x + 12, y - 9); ctx.stroke();
    const sp = 2.5 + Math.sin(time * 20) * 1.2;
    ctx.fillStyle = '#ffcf33';
    ctx.beginPath(); ctx.arc(x + 12, y - 9, sp, 0, Math.PI * 2); ctx.fill();
  }
}

// 武器小圖（手機武器庫的縮圖）
export function drawWeaponIcon(canvas, weaponId, color) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return false;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d');
  const k = (h / 26) * dpr;
  ctx.setTransform(k, 0, 0, k, canvas.width / 2 - 26 * k, canvas.height / 2 + 4 * k);
  drawGun(ctx, { x: 0, y: 8, aim: 0, color, weapon: { id: weaponId } }, 1);
  return true;
}

// ── 搞笑突發事件：老闆、雞、香蕉皮、摸魚印章 ─────────────

const FONT = '"Noto Sans TC", system-ui, "PingFang TC", sans-serif';

// 老闆的視線（地上一塊扇形）：走路時淡黃色，停下來回頭看時變紅
export function drawBossCone(ctx, b, time) {
  const look = b.mode === 'look';
  const x = b.x, y = b.y + FOOT;
  const a0 = b.face > 0 ? 0 : Math.PI;
  const R = BRAWL.bossRange;
  ctx.save();
  const g = ctx.createRadialGradient(x, y, 20, x, y, R);
  const c = look ? '255,72,56' : '255,214,90';
  g.addColorStop(0, `rgba(${c},${look ? 0.34 : 0.22})`);
  g.addColorStop(1, `rgba(${c},0)`);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(x, y);
  ctx.arc(x, y, R, a0 - BRAWL.bossCone, a0 + BRAWL.bossCone); ctx.closePath(); ctx.fill();
  ctx.setLineDash([10, 8]); ctx.lineDashOffset = -time * 40;
  ctx.strokeStyle = `rgba(${c},${look ? 0.7 : 0.45})`; ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a0 - BRAWL.bossCone) * R * 0.85, y + Math.sin(a0 - BRAWL.bossCone) * R * 0.85);
  ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a0 + BRAWL.bossCone) * R * 0.85, y + Math.sin(a0 + BRAWL.bossCone) * R * 0.85);
  ctx.stroke();
  ctx.restore();
}

// 老闆：禿頭、粗框眼鏡、八字鬍、深藍西裝紅領帶，一手拿咖啡杯
export function drawBoss(ctx, b, time) {
  const walk = b.mode === 'walk';
  const ph = walk ? time * 9 : 0;
  const bob = walk ? Math.abs(Math.sin(ph)) * 3 : 0;
  const x = b.x, foot = b.y + FOOT;
  ctx.save();
  ctx.fillStyle = 'rgba(38,30,58,0.3)';
  ctx.beginPath(); ctx.ellipse(x + 6, foot + 2, 34, 11, 0, 0, Math.PI * 2); ctx.fill();
  ctx.translate(x, foot - bob);
  ctx.scale(b.face < 0 ? -1 : 1, 1);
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
  const eye = b.mode === 'look' ? 1.2 : 0;
  ctx.beginPath(); ctx.arc(-9 + eye, -103, 2, 0, Math.PI * 2); ctx.arc(10 + eye, -103, 2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#4a3a30';
  ctx.beginPath(); ctx.moveTo(0, -94); ctx.quadraticCurveTo(-12, -96, -15, -88); ctx.quadraticCurveTo(-7, -92, 0, -90); ctx.quadraticCurveTo(7, -92, 15, -88); ctx.quadraticCurveTo(12, -96, 0, -94); ctx.fill();
  ctx.restore();
  // 名牌「老闆」＋回頭看時的「👀？」
  ctx.save();
  ctx.font = `900 15px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const ty = foot - bob - 142;
  ctx.fillStyle = '#d23a2c'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.roundRect(x - 24, ty - 11, 48, 22, 6); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fbf8f0'; ctx.fillText('老闆', x, ty + 1);
  if (b.mode === 'look') {
    const k = Math.min(1, (BRAWL.bossLook - b.modeT) / 0.15);
    ctx.font = `900 ${Math.round(30 * k)}px ${FONT}`;
    ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.fillStyle = '#ffcf33';
    ctx.strokeText('？！', x + b.face * 36, ty - 8); ctx.fillText('？！', x + b.face * 36, ty - 8);
  }
  ctx.restore();
}

// 亂跑的雞：白色、紅雞冠，腳跑很快、翅膀拍不停
export function drawChicken(ctx, c, time) {
  const dir = c.vx < 0 ? -1 : 1;
  const ph = time * 26;
  const hop = Math.abs(Math.sin(ph)) * 4;
  ctx.save();
  ctx.fillStyle = 'rgba(38,30,58,0.28)';
  ctx.beginPath(); ctx.ellipse(c.x + 4, c.y + FOOT - 4, 24, 8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.translate(c.x, c.y + FOOT - 6 - hop);
  ctx.scale(dir * 1.55, 1.55);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = INK;
  // 腳
  ctx.strokeStyle = '#f0a020'; ctx.lineWidth = 3;
  for (const s of [1, -1]) { const o = Math.sin(ph) * 6 * s; ctx.beginPath(); ctx.moveTo(s * 2, -8); ctx.lineTo(s * 2 + o, 2); ctx.stroke(); }
  ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
  // 尾巴
  ctx.fillStyle = '#f2efe6';
  ctx.beginPath(); ctx.moveTo(-12, -16); ctx.lineTo(-22, -26); ctx.lineTo(-19, -14); ctx.lineTo(-24, -18); ctx.lineTo(-14, -8); ctx.closePath(); ctx.fill(); ctx.stroke();
  // 身體
  ctx.fillStyle = '#fbfaf5';
  ctx.beginPath(); ctx.ellipse(0, -16, 15, 11, -0.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // 翅膀（拍）
  ctx.fillStyle = '#ece8dc';
  const w = Math.sin(time * 34) * 0.7;
  ctx.save(); ctx.translate(-2, -18); ctx.rotate(-0.4 + w);
  ctx.beginPath(); ctx.ellipse(-4, 0, 9, 5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.restore();
  // 頭
  ctx.fillStyle = '#fbfaf5';
  ctx.beginPath(); ctx.arc(12, -29, 7.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#e23a2c';
  ctx.beginPath(); ctx.arc(10, -37, 3, 0, Math.PI * 2); ctx.arc(14, -38, 3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(17, -24, 2.2, 3.4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffb02e';
  ctx.beginPath(); ctx.moveTo(18, -31); ctx.lineTo(25, -29); ctx.lineTo(18, -27); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = INK;
  ctx.beginPath(); ctx.arc(14, -31, 1.6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // 慌張的汗滴
  if (Math.sin(time * 5) > 0) {
    ctx.save();
    ctx.fillStyle = '#9fd3ff'; ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
    const sx = c.x - dir * 22, sy = c.y + FOOT - 66;
    ctx.beginPath(); ctx.moveTo(sx, sy - 6); ctx.quadraticCurveTo(sx + 5, sy, sx, sy + 3); ctx.quadraticCurveTo(sx - 5, sy, sx, sy - 6); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
}

// 香蕉皮（平放在地上）
export function drawBananas(ctx, list, time) {
  for (const b of list) {
    ctx.save();
    ctx.translate(b.x, b.y + FOOT - 2);
    ctx.scale(1.7, 1.7 * 0.62);
    ctx.rotate(b.a);
    ctx.fillStyle = 'rgba(38,30,58,0.25)';
    ctx.beginPath(); ctx.arc(3, 4, 15, 0, Math.PI * 2); ctx.fill();
    ctx.lineJoin = 'round'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
    for (let i = 0; i < 3; i++) {
      ctx.save();
      ctx.rotate((i / 3) * Math.PI * 2 + 0.3);
      ctx.fillStyle = i === 1 ? '#f2cf3a' : '#ffdf4a';
      ctx.beginPath(); ctx.moveTo(-5, 0); ctx.quadraticCurveTo(-8, 12, 1, 19); ctx.quadraticCurveTo(7, 12, 5, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#6b4a1e';
      ctx.beginPath(); ctx.arc(1, 17, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#fff3b0';
    ctx.beginPath(); ctx.arc(0, 0, 6.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#6b4a1e';
    ctx.fillRect(-1.5, -9, 3, 5);
    ctx.restore();
    // 一閃一閃提醒大家
    const tw = (Math.sin(time * 4 + b.id) + 1) / 2;
    if (tw > 0.85) {
      ctx.save();
      ctx.fillStyle = '#fffbe0'; ctx.globalAlpha = (tw - 0.85) / 0.15;
      const sx = b.x + 18, sy = b.y + FOOT - 20;
      ctx.beginPath(); ctx.moveTo(sx, sy - 7); ctx.lineTo(sx + 2, sy - 2); ctx.lineTo(sx + 7, sy); ctx.lineTo(sx + 2, sy + 2); ctx.lineTo(sx, sy + 7); ctx.lineTo(sx - 2, sy + 2); ctx.lineTo(sx - 7, sy); ctx.lineTo(sx - 2, sy - 2); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
}

// 摸魚被老闆抓到：頭上蓋一個紅色「摸魚」印章（k 0..1 剩下的時間）
export function drawMoyuStamp(ctx, p, k, time) {
  const y = p.y - 34;                       // 蓋在身上
  const pop = k > 0.92 ? 1 + (k - 0.92) * 10 : 1;
  ctx.save();
  ctx.globalAlpha = 0.88 * Math.min(1, k * 6);
  ctx.translate(p.x, y); ctx.rotate(-0.22 + Math.sin(time * 6) * 0.03); ctx.scale(pop, pop);
  ctx.fillStyle = 'rgba(251,246,234,0.55)'; ctx.strokeStyle = '#d23a2c'; ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.roundRect(-38, -16, 76, 32, 6); ctx.fill(); ctx.stroke();
  ctx.lineWidth = 1.4; ctx.beginPath(); ctx.roundRect(-33, -11.5, 66, 23, 3); ctx.stroke();
  ctx.fillStyle = '#d23a2c'; ctx.font = `900 18px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('摸魚中', 0, 1);
  ctx.restore();
}
