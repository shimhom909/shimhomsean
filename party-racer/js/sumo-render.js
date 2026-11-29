// 相撲擂台的繪圖（美漫線稿風）：木地板會場＋四角流蘇、黏土擂台和草繩圈（會縮小），
// 冰上擂台是浮在冰水上的冰塊；角色用 Q 版圖。

import { WORLD_W, WORLD_H, CENTER, SUMO } from './sumo.js';
import { INK, drawChibi, drawNameTag, drawBurst, drawSpeedLines, seeded, hatchArea } from './sprites.js';

const SCALE = 0.34;          // Q 版圖縮放（世界單位／像素）

function platformR(stage) { return stage.radius + 38; }

// 場地背景（不會變的部分，畫一次）
export function drawSumoBackground(ctx, stage) {
  const rand = seeded(stage.theme === 'ice' ? 77 : 41);
  ctx.save();
  if (stage.theme === 'ice') {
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
  ctx.fillStyle = stage.theme === 'ice' ? '#9fd3e6' : '#a8703f';
  ctx.strokeStyle = INK; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.ellipse(CENTER.x, CENTER.y + 12, PR, PR, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.restore();
}

// 擂台面：圈內是可以站的地方，圈外（台上但已經縮掉的部分）畫成危險區
export function drawRing(ctx, stage, R, time) {
  const PR = platformR(stage);
  const ice = stage.theme === 'ice';
  ctx.save();
  // 整個台面（危險區顏色）
  ctx.fillStyle = ice ? '#b6e2f1' : '#c48852';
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
  ctx.fillStyle = ice ? '#eaf8fd' : '#e6bd85';
  ctx.beginPath(); ctx.arc(CENTER.x, CENTER.y, R, 0, Math.PI * 2); ctx.fill();
  if (ice) {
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
export function drawSumoFighter(ctx, p, time, fx = {}) {
  const ice = fx.ice;
  let alpha = 1, rot = 0, sink = 0, s = SCALE;
  if (p.falling) {
    const k = Math.min(1, p.fallT / SUMO.fallTime);
    alpha = 1 - k * 0.85;
    rot = (p.vx >= 0 ? 1 : -1) * k * 1.4;
    s = SCALE * (1 - k * 0.45);
    sink = k * 30;
  }
  if (p.dashT > 0) drawSpeedLines(ctx, p.x, p.y - 30, p.vx, p.vy, 54, 3, 20);
  const moving = Math.hypot(p.vx, p.vy) > 40 && !p.falling;
  const bob = moving ? Math.abs(Math.sin(time * 13 + p.x * 0.01)) * 3 : 0;
  const H = drawChibi(ctx, {
    x: p.x, y: p.y + 12 + sink, chara: p.chara, color: p.color, scale: s, faceLeft: Math.cos(p.face) < -0.1,
    alpha, rot, squash: fx.squash || 0, ringW: 38, bob, ring: p.falling ? null : p.color,
  });
  if (p.falling && ice && p.fallT > SUMO.fallTime * 0.5) {
    // 掉進冰水的水花
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
    for (let k = 0; k < 6; k++) {
      const a = -Math.PI / 2 + (k - 2.5) * 0.35;
      ctx.beginPath(); ctx.moveTo(p.x + Math.cos(a) * 20, p.y + 12 + Math.sin(a) * 10); ctx.lineTo(p.x + Math.cos(a) * 44, p.y + 12 + Math.sin(a) * 30); ctx.stroke();
    }
  }
  return H;
}

export function drawSumoTag(ctx, p, rank) {
  if (p.falling) return;
  drawNameTag(ctx, p.x, p.y - 122, p.name, p.color, p.pts > 0 ? '★' + p.pts : rank);
}

// 碰撞、出局的漫畫字（host 管理清單，這裡只畫）
export function drawSumoEffects(ctx, list, now) {
  for (const e of list) {
    const k = (now - e.t) / e.life;
    if (k >= 1) continue;
    const pop = k < 0.15 ? 0.6 + (k / 0.15) * 0.5 : 1.1 - (k - 0.15) * 0.15;
    ctx.save();
    ctx.globalAlpha = k > 0.75 ? 1 - (k - 0.75) / 0.25 : 1;
    drawBurst(ctx, e.x, e.y - 60, e.r * pop, e.text, { fill: e.fill, textColor: e.color, rot: e.rot, seed: e.seed });
    ctx.restore();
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
  chibis.forEach((id, i) => {
    const a = Math.PI * (0.8 + (i / Math.max(1, chibis.length - 1)) * 1.4);
    drawChibi(ctx, { x: CENTER.x + Math.cos(a) * 170, y: CENTER.y + 120, chara: id, color: '#ffcf33', scale: SCALE * 2.1, ring: '#ffcf33', ringW: 70, faceLeft: Math.cos(a) > 0 });
  });
  return true;
}
