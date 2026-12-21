// 相撲擂台的繪圖（美漫線稿風）：木地板會場＋四角流蘇、黏土擂台和草繩圈（會縮小），
// 冰上擂台是浮在冰水上的冰塊，颱風擂台是海上的木棧台；角色用 Q 版圖。

import { WORLD_W, WORLD_H, CENTER, SUMO } from './sumo.js';
import { INK, drawChibi, drawNameTag, drawSpeedLines, seeded, hatchArea } from './sprites.js';

const SCALE = 0.34;          // Q 版圖縮放（世界單位／像素）

function platformR(stage) { return stage.radius + 38; }

// 場地背景（不會變的部分，畫一次）
export function drawSumoBackground(ctx, stage) {
  const rand = seeded(stage.theme === 'ice' ? 77 : stage.theme === 'typhoon' ? 13 : 41);
  ctx.save();
  if (stage.theme === 'typhoon') {
    drawStormSea(ctx, stage, rand);
  } else if (stage.theme === 'ice') {
    // 冰水
    ctx.fillStyle = '#2d6f9e';
    ctx.fillRect(-200, -200, WORLD_W + 400, WORLD_H + 400);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (let i = 0; i < 70; i++) {
      const x = rand() * WORLD_W, y = rand() * WORLD_H, w = 20 + rand() * 40;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + w / 2, y - 6, x + w, y); ctx.stroke();
    }
    // 漂浮的小冰塊
    for (let i = 0; i < 14; i++) {
      const a = rand() * Math.PI * 2, d = platformR(stage) + 60 + rand() * 300;
      const x = CENTER.x + Math.cos(a) * d * 1.5, y = CENTER.y + Math.sin(a) * d;
      if (x < 20 || x > WORLD_W - 20 || y < 20 || y > WORLD_H - 20) continue;
      const s = 18 + rand() * 26;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) { const aa = (k / 6) * Math.PI * 2 + rand() * 0.5; ctx.lineTo(x + Math.cos(aa) * s, y + Math.sin(aa) * s * 0.7); }
      ctx.closePath();
      ctx.fillStyle = '#e6f6fc'; ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.stroke();
    }
  } else {
    // 木地板會場
    ctx.fillStyle = '#c8955c';
    ctx.fillRect(-200, -200, WORLD_W + 400, WORLD_H + 400);
    ctx.strokeStyle = 'rgba(27,26,31,0.45)'; ctx.lineWidth = 2;
    for (let y = -200; y < WORLD_H + 200; y += 46) {
      ctx.beginPath(); ctx.moveTo(-200, y); ctx.lineTo(WORLD_W + 200, y); ctx.stroke();
      for (let x = -200 + (Math.floor(y / 46) % 2) * 120; x < WORLD_W + 200; x += 240) {
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 46); ctx.stroke();
      }
    }
    ctx.strokeStyle = 'rgba(27,26,31,0.18)'; ctx.lineWidth = 1.2;
    for (let i = 0; i < 160; i++) {
      const x = rand() * WORLD_W, y = rand() * WORLD_H;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 18 + rand() * 30, y + (rand() - 0.5) * 3); ctx.stroke();
    }
    // 四角的流蘇（青、紅、白、黑）
    const tassels = [[90, 80, '#2a5db0'], [WORLD_W - 90, 80, '#e23a2c'], [WORLD_W - 90, WORLD_H - 80, '#fbf1d8'], [90, WORLD_H - 80, '#2b2a30']];
    for (const [x, y, c] of tassels) {
      ctx.fillStyle = 'rgba(27,26,31,0.35)';
      ctx.beginPath(); ctx.arc(x + 8, y + 10, 46, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = c; ctx.strokeStyle = INK; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(x, y, 46, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.lineWidth = 2;
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * 14, y + Math.sin(a) * 14); ctx.lineTo(x + Math.cos(a) * 42, y + Math.sin(a) * 42); ctx.stroke();
      }
      ctx.fillStyle = '#ffcf33';
      ctx.beginPath(); ctx.arc(x, y, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  }
  // 擂台底座：斜線陰影＋側面
  const PR = platformR(stage);
  ctx.save();
  ctx.beginPath(); ctx.arc(CENTER.x + 14, CENTER.y + 18, PR, 0, Math.PI * 2); ctx.clip();
  hatchArea(ctx, CENTER.x - PR, CENTER.y - PR, PR * 2 + 40, PR * 2 + 40, { color: INK, gap: 6, width: 1.6 });
  ctx.restore();
  ctx.fillStyle = stage.theme === 'ice' ? '#9fd3e6' : stage.theme === 'typhoon' ? '#6e4522' : '#a8703f';
  ctx.strokeStyle = INK; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.ellipse(CENTER.x, CENTER.y + 12, PR, PR, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  if (stage.theme === 'typhoon') {
    // 木棧台的樁腳
    for (let k = 0; k < 10; k++) {
      const a = Math.PI * 0.08 + (k / 9) * Math.PI * 0.84;
      const x = CENTER.x + Math.cos(a) * (PR - 10), y = CENTER.y + 12 + Math.sin(a) * (PR - 10);
      ctx.fillStyle = '#5a3a1c';
      ctx.beginPath(); ctx.rect(x - 9, y - 4, 18, 26); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#fbf1d8'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(x - 9, y + 16); ctx.quadraticCurveTo(x, y + 11, x + 9, y + 16); ctx.stroke();
      ctx.strokeStyle = INK; ctx.lineWidth = 4;
    }
  }
  ctx.restore();
}

// 颱風擂台的海：深色海水＋漫畫浪頭＋白色泡沫線＋浮標
function drawStormSea(ctx, stage, rand) {
  ctx.fillStyle = '#29536a';
  ctx.fillRect(-200, -200, WORLD_W + 400, WORLD_H + 400);
  // 網點暗部
  ctx.fillStyle = 'rgba(16,40,56,0.45)';
  for (let y = -200; y < WORLD_H + 200; y += 14) {
    for (let x = -200 + ((y / 14) % 2) * 7; x < WORLD_W + 200; x += 14) {
      const k = 0.5 + 0.5 * Math.sin(x * 0.006 + y * 0.011);
      if (k < 0.45) continue;
      ctx.beginPath(); ctx.arc(x, y, 1 + k * 2.2, 0, Math.PI * 2); ctx.fill();
    }
  }
  // 浪頭：一排排捲起來的浪
  const PR = platformR(stage);
  for (let row = 0; row < 9; row++) {
    const y0 = 40 + row * 105 + rand() * 20;
    for (let x0 = -60 + rand() * 120; x0 < WORLD_W + 60; x0 += 170 + rand() * 90) {
      if (Math.hypot((x0 - CENTER.x) * 0.9, y0 - CENTER.y) < PR + 70) continue;
      const w = 70 + rand() * 50;
      ctx.fillStyle = '#3c7891'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x0 - w / 2, y0 + 10);
      ctx.quadraticCurveTo(x0 - w * 0.1, y0 - 30, x0 + w * 0.25, y0 - 18);
      ctx.quadraticCurveTo(x0 + w * 0.42, y0 - 12, x0 + w * 0.3, y0 - 4);
      ctx.quadraticCurveTo(x0 + w * 0.15, y0 - 12, x0 + w * 0.1, y0);
      ctx.quadraticCurveTo(x0 + w * 0.3, y0 + 8, x0 + w / 2, y0 + 10);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      // 白色浪花
      ctx.strokeStyle = '#fbf1d8'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x0 - w * 0.12, y0 - 20); ctx.quadraticCurveTo(x0 + w * 0.12, y0 - 30, x0 + w * 0.3, y0 - 14); ctx.stroke();
      ctx.fillStyle = '#fbf1d8'; ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
      for (let k = 0; k < 3; k++) {
        ctx.beginPath(); ctx.arc(x0 + w * (0.32 + k * 0.06), y0 - 22 - k * 6, 4 - k, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    }
  }
  // 泡沫線
  ctx.strokeStyle = 'rgba(251,241,216,0.55)'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
  for (let i = 0; i < 60; i++) {
    const x = rand() * WORLD_W, y = rand() * WORLD_H;
    if (Math.hypot((x - CENTER.x) * 0.9, y - CENTER.y) < PR + 40) continue;
    const w = 24 + rand() * 40;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + w / 2, y - 7, x + w, y); ctx.stroke();
  }
  // 浮標（紅白）
  for (const [bx, by] of [[150, 160], [1450, 740], [1420, 150], [170, 760]]) {
    ctx.fillStyle = 'rgba(16,40,56,0.5)';
    ctx.beginPath(); ctx.ellipse(bx + 6, by + 20, 30, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.fillStyle = '#e23a2c';
    ctx.beginPath(); ctx.moveTo(bx - 20, by + 14); ctx.lineTo(bx - 12, by - 30); ctx.lineTo(bx + 12, by - 30); ctx.lineTo(bx + 20, by + 14); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fbf1d8';
    ctx.beginPath(); ctx.rect(bx - 16, by - 12, 32, 10); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffcf33';
    ctx.beginPath(); ctx.arc(bx, by - 36, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
}

// 擂台面：圈內是可以站的地方，圈外（台上但已經縮掉的部分）畫成危險區
export function drawRing(ctx, stage, R, time) {
  const PR = platformR(stage);
  const ice = stage.theme === 'ice';
  const deck = stage.theme === 'typhoon';
  ctx.save();
  // 整個台面（危險區顏色）
  ctx.fillStyle = ice ? '#b6e2f1' : deck ? '#a26b3a' : '#c48852';
  ctx.strokeStyle = INK; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(CENTER.x, CENTER.y, PR, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  if (R < stage.radius - 1) {
    ctx.save();
    ctx.beginPath(); ctx.arc(CENTER.x, CENTER.y, PR, 0, Math.PI * 2); ctx.arc(CENTER.x, CENTER.y, R, 0, Math.PI * 2, true); ctx.clip();
    const blink = 0.35 + 0.15 * Math.sin(time * 6);
    hatchArea(ctx, CENTER.x - PR, CENTER.y - PR, PR * 2, PR * 2, { color: `rgba(226,58,44,${blink})`, gap: 12, width: 4 });
    ctx.restore();
  }
  // 圈內
  ctx.fillStyle = ice ? '#eaf8fd' : deck ? '#d9a66b' : '#e6bd85';
  ctx.beginPath(); ctx.arc(CENTER.x, CENTER.y, R, 0, Math.PI * 2); ctx.fill();
  if (deck) {
    // 木板＋釘子＋積水
    ctx.save();
    ctx.beginPath(); ctx.arc(CENTER.x, CENTER.y, PR, 0, Math.PI * 2); ctx.clip();
    ctx.strokeStyle = 'rgba(27,26,31,0.55)'; ctx.lineWidth = 2;
    const rand = seeded(9);
    for (let y = CENTER.y - PR; y < CENTER.y + PR; y += 38) {
      ctx.beginPath(); ctx.moveTo(CENTER.x - PR, y); ctx.lineTo(CENTER.x + PR, y); ctx.stroke();
      for (let x = CENTER.x - PR + (Math.floor((y - CENTER.y) / 38) % 3) * 70; x < CENTER.x + PR; x += 210) {
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 38); ctx.stroke();
        ctx.fillStyle = INK;
        ctx.beginPath(); ctx.arc(x + 8, y + 8, 2, 0, Math.PI * 2); ctx.arc(x + 8, y + 30, 2, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.strokeStyle = 'rgba(27,26,31,0.18)'; ctx.lineWidth = 1.2;
    for (let i = 0; i < 90; i++) {
      const x = CENTER.x + (rand() - 0.5) * PR * 2, y = CENTER.y + (rand() - 0.5) * PR * 2;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 16 + rand() * 30, y); ctx.stroke();
    }
    ctx.restore();
    ctx.save();
    ctx.beginPath(); ctx.arc(CENTER.x, CENTER.y, R, 0, Math.PI * 2); ctx.clip();
    for (const [px, py, pw] of [[-150, -120, 70], [130, 90, 90], [-60, 170, 55], [190, -170, 50]]) {
      ctx.fillStyle = 'rgba(160,214,232,0.75)'; ctx.strokeStyle = 'rgba(27,26,31,0.5)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(CENTER.x + px, CENTER.y + py, pw, pw * 0.42, 0.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(CENTER.x + px - pw * 0.5, CENTER.y + py - pw * 0.1); ctx.lineTo(CENTER.x + px - pw * 0.2, CENTER.y + py - pw * 0.22); ctx.stroke();
    }
    ctx.restore();
  } else if (ice) {
    // 冰的裂紋與反光
    const rand = seeded(5);
    ctx.save();
    ctx.beginPath(); ctx.arc(CENTER.x, CENTER.y, R, 0, Math.PI * 2); ctx.clip();
    ctx.strokeStyle = 'rgba(42,93,176,0.35)'; ctx.lineWidth = 1.5;
    for (let i = 0; i < 10; i++) {
      let x = CENTER.x + (rand() - 0.5) * stage.radius * 1.6, y = CENTER.y + (rand() - 0.5) * stage.radius * 1.6;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let k = 0; k < 4; k++) { x += (rand() - 0.5) * 90; y += (rand() - 0.5) * 90; ctx.lineTo(x, y); }
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(CENTER.x - R * 0.15, CENTER.y - R * 0.2, R * 0.55, Math.PI * 1.1, Math.PI * 1.35); ctx.stroke();
    ctx.restore();
  } else {
    // 黏土的網點陰影
    ctx.save();
    ctx.beginPath(); ctx.arc(CENTER.x, CENTER.y, R, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = 'rgba(150,90,40,0.25)';
    for (let y = CENTER.y - R; y < CENTER.y + R; y += 11) {
      for (let x = CENTER.x - R + ((y / 11) % 2) * 5.5; x < CENTER.x + R; x += 11) {
        const d = Math.hypot(x - CENTER.x, y - CENTER.y) / R;
        if (d < 0.72) continue;
        ctx.beginPath(); ctx.arc(x, y, 2.6 * (d - 0.72) / 0.28 + 0.4, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
    // 中間兩條白色起跑線
    ctx.fillStyle = '#fbf1d8'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
    for (const dx of [-46, 34]) { ctx.beginPath(); ctx.rect(CENTER.x + dx, CENTER.y - 30, 12, 60); ctx.fill(); ctx.stroke(); }
  }
  // 圈：草繩（土俵）或紅白繩（冰）
  const band = 18;
  ctx.lineWidth = band + 6; ctx.strokeStyle = INK;
  ctx.beginPath(); ctx.arc(CENTER.x, CENTER.y, R, 0, Math.PI * 2); ctx.stroke();
  if (ice) {
    ctx.lineWidth = band - 2;
    ctx.strokeStyle = '#fbf1d8';
    ctx.beginPath(); ctx.arc(CENTER.x, CENTER.y, R, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#e23a2c';
    ctx.setLineDash([22, 22]);
    ctx.lineDashOffset = -time * 20;
    ctx.beginPath(); ctx.arc(CENTER.x, CENTER.y, R, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  } else {
    ctx.lineWidth = band - 2;
    ctx.strokeStyle = '#ead69c';
    ctx.beginPath(); ctx.arc(CENTER.x, CENTER.y, R, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(27,26,31,0.6)'; ctx.lineWidth = 1.6;
    const n = Math.max(24, Math.round(R / 9));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(CENTER.x + Math.cos(a) * (R - band / 2 + 1), CENTER.y + Math.sin(a) * (R - band / 2 + 1));
      ctx.lineTo(CENTER.x + Math.cos(a) * (R + band / 2 - 1), CENTER.y + Math.sin(a) * (R + band / 2 - 1));
      ctx.stroke();
    }
  }
  ctx.restore();
}

// 角色（排好前後順序後呼叫）
// fx：ice 冰上、squash 被撞壓扁、giant 大飯糰（剩幾秒）、chili 辣椒（剩幾秒）
export function drawSumoFighter(ctx, p, time, fx = {}) {
  const ice = fx.ice;
  const big = fx.giant > 0 ? SUMO.giantScale : 1;
  let alpha = 1, rot = 0, sink = 0, s = SCALE * big;
  if (p.falling) {
    const k = Math.min(1, p.fallT / SUMO.fallTime);
    alpha = 1 - k * 0.85;
    rot = (p.vx >= 0 ? 1 : -1) * k * 1.4;
    s *= 1 - k * 0.45;
    sink = k * 30;
  } else if (p.slipT > 0) {
    rot = Math.sin(time * 26) * 0.5;               // 踩到香蕉皮：手腳亂揮
  }
  if (p.dashT > 0) drawSpeedLines(ctx, p.x, p.y - 30 * big, p.vx, p.vy, 54 * big, 3, 20 * big);
  // 大飯糰快結束時閃一閃
  const blink = fx.giant > 0 && fx.giant < 1.2 && Math.sin(time * 30) > 0;
  if (blink) s = SCALE * (1 + (big - 1) * 0.5);
  const moving = Math.hypot(p.vx, p.vy) > 40 && !p.falling;
  const bob = moving ? Math.abs(Math.sin(time * 13 + p.x * 0.01)) * 3 : 0;
  const H = drawChibi(ctx, {
    x: p.x, y: p.y + 12 + sink, chara: p.chara, color: p.color, scale: s, faceLeft: Math.cos(p.face) < -0.1,
    alpha, rot, squash: fx.squash || 0, ringW: 38 * big, bob, ring: p.falling ? null : p.color,
  });
  if (!p.falling && fx.chili > 0) {
    // 辣椒：頭上冒火
    for (let k = 0; k < 3; k++) {
      const ph = (time * 3 + k / 3) % 1;
      const fx0 = p.x + (k - 1) * 14, fy = p.y - H * 0.9 - ph * 34;
      ctx.save();
      ctx.globalAlpha = 1 - ph;
      ctx.fillStyle = k === 1 ? '#ffcf33' : '#e23a2c'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(fx0, fy - 14 * (1 - ph * 0.5));
      ctx.quadraticCurveTo(fx0 + 9, fy, fx0, fy + 7);
      ctx.quadraticCurveTo(fx0 - 9, fy, fx0, fy - 14 * (1 - ph * 0.5));
      ctx.fill(); ctx.stroke();
      ctx.restore();
    }
  }
  if (!p.falling && p.slipT > 0) {
    // 香蕉皮：頭上轉圈的星星
    for (let k = 0; k < 3; k++) {
      const a = time * 7 + (k / 3) * Math.PI * 2;
      drawStar(ctx, p.x + Math.cos(a) * 26, p.y - H * 0.95 + Math.sin(a) * 7, 7);
    }
  }
  if (p.falling && fx.water && p.fallT > SUMO.fallTime * 0.5) {
    // 掉進水裡的水花
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
    for (let k = 0; k < 6; k++) {
      const a = -Math.PI / 2 + (k - 2.5) * 0.35;
      ctx.beginPath(); ctx.moveTo(p.x + Math.cos(a) * 20, p.y + 12 + Math.sin(a) * 10); ctx.lineTo(p.x + Math.cos(a) * 44, p.y + 12 + Math.sin(a) * 30); ctx.stroke();
    }
  }
  return H;
}

function drawStar(ctx, x, y, r) {
  ctx.fillStyle = '#ffcf33'; ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2; const rr = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  ctx.closePath(); ctx.fill(); ctx.stroke();
}

export function drawSumoTag(ctx, p, rank, big = 1) {
  if (p.falling) return;
  drawNameTag(ctx, p.x, p.y - 122 * big, p.name, p.color, p.pts > 0 ? '★' + p.pts : rank);
}

// 擂台道具：大飯糰、辣椒、香蕉皮（香蕉皮平躺在地上，不會浮）
export function drawSumoItem(ctx, it, time) {
  const trap = it.kind === 'banana';
  const born = Math.min(1, (time - it.born) / 0.35);
  const pop = born < 1 ? 0.4 + born * 0.75 : 1 + Math.sin(time * 4 + it.id) * 0.04;
  const hover = trap ? 0 : 10 + Math.sin(time * 3 + it.id) * 5;
  ctx.save();
  ctx.translate(it.x, it.y);
  ctx.fillStyle = 'rgba(27,26,31,0.25)';
  ctx.beginPath(); ctx.ellipse(0, 6, 26 - hover * 0.6, 9, 0, 0, Math.PI * 2); ctx.fill();
  if (!trap) {
    // 閃光圈
    ctx.strokeStyle = 'rgba(255,207,51,0.9)'; ctx.lineWidth = 3;
    ctx.setLineDash([8, 8]); ctx.lineDashOffset = -time * 30;
    ctx.beginPath(); ctx.ellipse(0, 6, 34, 13, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.translate(0, -hover);
  ctx.scale(pop, pop);
  ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.lineJoin = 'round';
  if (it.kind === 'giant') {
    // 飯糰：圓角三角形＋海苔
    ctx.fillStyle = '#fbf8ef';
    ctx.beginPath();
    ctx.moveTo(0, -26);
    ctx.quadraticCurveTo(6, -27, 24, 8); ctx.quadraticCurveTo(26, 16, 16, 16);
    ctx.lineTo(-16, 16); ctx.quadraticCurveTo(-26, 16, -24, 8); ctx.quadraticCurveTo(-6, -27, 0, -26);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#23402e';
    ctx.beginPath(); ctx.rect(-11, 0, 22, 16); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(27,26,31,0.25)';
    for (const [dx, dy] of [[-8, -10], [6, -6], [-2, -16], [12, 4], [-14, 4]]) { ctx.beginPath(); ctx.ellipse(dx, dy, 2.4, 1.4, 0.5, 0, Math.PI * 2); ctx.fill(); }
  } else if (it.kind === 'chili') {
    // 辣椒：彎彎的紅色＋綠蒂
    ctx.fillStyle = '#e23a2c';
    ctx.beginPath();
    ctx.moveTo(-16, -14);
    ctx.quadraticCurveTo(8, -18, 18, 2);
    ctx.quadraticCurveTo(22, 18, 8, 22);
    ctx.quadraticCurveTo(14, 6, -4, -2);
    ctx.quadraticCurveTo(-14, -4, -16, -14);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#3fa34d';
    ctx.beginPath(); ctx.moveTo(-16, -14); ctx.lineTo(-24, -12); ctx.lineTo(-22, -22); ctx.lineTo(-12, -20); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-6, -11); ctx.quadraticCurveTo(6, -12, 12, -2); ctx.stroke();
  } else {
    // 香蕉皮：三片攤開的皮
    ctx.fillStyle = '#ffd23f';
    for (const a of [-0.4, 1.7, 3.6]) {
      ctx.save(); ctx.rotate(a);
      ctx.beginPath(); ctx.moveTo(-4, 0); ctx.quadraticCurveTo(10, -10, 24, -2); ctx.quadraticCurveTo(12, 6, -4, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#6b4a1f'; ctx.beginPath(); ctx.arc(22, -2, 2, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#ffd23f';
      ctx.restore();
    }
    ctx.fillStyle = '#f0c02a';
    ctx.beginPath(); ctx.ellipse(0, 2, 8, 6, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#6b4a1f'; ctx.beginPath(); ctx.rect(-3, -8, 6, 6); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

// 風向警告：擂台中央的大箭頭（警告時閃爍、吹的時候變紅）
export function drawWindArrow(ctx, wind, time) {
  if (!wind || wind.phase === 'calm') return;
  const warn = wind.phase === 'warn';
  if (warn && Math.sin(time * 18) < -0.2) return;
  ctx.save();
  ctx.translate(CENTER.x, CENTER.y);
  ctx.rotate(wind.a);
  ctx.globalAlpha = warn ? 0.9 : 0.55;
  const L = 150, W = 34;
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(-L, -W * 0.5); ctx.lineTo(L * 0.4, -W * 0.5); ctx.lineTo(L * 0.4, -W * 1.2);
    ctx.lineTo(L, 0); ctx.lineTo(L * 0.4, W * 1.2); ctx.lineTo(L * 0.4, W * 0.5); ctx.lineTo(-L, W * 0.5);
    ctx.closePath();
  };
  ctx.translate(5, 6); ctx.fillStyle = INK; path(); ctx.fill(); ctx.translate(-5, -6);
  ctx.fillStyle = warn ? '#ffcf33' : '#fbf1d8';
  path(); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.lineJoin = 'round'; path(); ctx.stroke();
  // 箭身上的速度線
  ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (let k = 0; k < 3; k++) {
    const x = -L * 0.8 + k * 40 + ((time * (warn ? 60 : 160)) % 40);
    ctx.beginPath(); ctx.moveTo(x, -W * 0.22); ctx.lineTo(x + 22, -W * 0.22); ctx.moveTo(x - 10, W * 0.22); ctx.lineTo(x + 12, W * 0.22); ctx.stroke();
  }
  ctx.restore();
}

// 颱風擂台四邊的旗子：跟著風向飄（沒風時垂下來微微擺）
export function drawStormFlags(ctx, stage, wind, time) {
  const PR = platformR(stage);
  const blowing = wind && wind.phase === 'blow';
  const wa = blowing ? wind.a : 0;
  const flags = ['#e23a2c', '#ffcf33', '#2a5db0', '#3fa34d', '#ff70a6', '#fbf1d8'];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
    const x = CENTER.x + Math.cos(a) * (PR + 6), y = CENTER.y + Math.sin(a) * (PR + 6);
    // 旗桿（往上畫）
    ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 90); ctx.stroke();
    ctx.strokeStyle = '#d9a66b'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 90); ctx.stroke();
    // 旗面：沒風時是垂在旗桿旁的幟，起風時往風的方向拉成長條
    ctx.fillStyle = flags[k]; ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
    ctx.beginPath();
    if (!blowing) {
      const sway = Math.sin(time * 2 + k) * 4;
      ctx.moveTo(x, y - 88);
      ctx.lineTo(x + 20, y - 88);
      ctx.quadraticCurveTo(x + 22 + sway, y - 62, x + 20 + sway * 1.5, y - 36);
      ctx.lineTo(x + 10 + sway * 1.5, y - 44);
      ctx.lineTo(x + sway, y - 36);
    } else {
      const ux = Math.cos(wa), uy = Math.sin(wa) * 0.5;
      const ul = Math.hypot(ux, uy) || 1, dx = ux / ul, dy = uy / ul;
      const len = 74;
      const wave = Math.sin(time * 22 + k) * 6;
      const tx = x + dx * len, ty = y - 76 + dy * len;
      ctx.moveTo(x, y - 90);
      ctx.quadraticCurveTo((x + tx) / 2 - dy * wave, (y - 90 + ty) / 2 + dx * wave, tx, ty - 3);
      ctx.lineTo(tx, ty + 5);
      ctx.quadraticCurveTo((x + tx) / 2 - dy * wave, (y - 62 + ty) / 2 + dx * wave, x, y - 62);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
}

// 首頁、等候室用的縮圖
export function drawStageThumb(canvas, stage, { chibis = [] } = {}) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return false;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d');
  const s = Math.max(w / WORLD_W, h / WORLD_H) * 1.25;
  ctx.setTransform(s * dpr, 0, 0, s * dpr, (w / 2 - CENTER.x * s) * dpr, (h / 2 - CENTER.y * s) * dpr);
  drawSumoBackground(ctx, stage);
  drawRing(ctx, stage, stage.radius, 0);
  if (stage.theme === 'typhoon') drawStormFlags(ctx, stage, { phase: 'blow', a: 0.3 }, 0.4);
  chibis.forEach((id, i) => {
    const a = Math.PI * (0.8 + (i / Math.max(1, chibis.length - 1)) * 1.4);
    drawChibi(ctx, { x: CENTER.x + Math.cos(a) * 170, y: CENTER.y + 120, chara: id, color: '#ffcf33', scale: SCALE * 2.1, ring: '#ffcf33', ringW: 70, faceLeft: Math.cos(a) > 0 });
  });
  return true;
}
