// 三對三足球的繪圖（美漫線稿風）：條紋草皮＋白線、斜線網子的球門、網點觀眾席、
// 黑白足球、Q 版球員（腳下是隊伍顏色的圈）。

import { WORLD_W, WORLD_H, FIELD, GOAL, MID, SOC, TEAMS } from './soccer.js';
import { INK, drawChibi, drawNameTag, drawBurst, drawSpeedLines, seeded, hatchArea } from './sprites.js';

const SCALE = 0.25;

function fieldPath(ctx, inset = 0) {
  const { l, r, t, b } = FIELD;
  const c = FIELD.corner - inset;
  ctx.beginPath();
  ctx.moveTo(l + inset + c, t + inset);
  ctx.lineTo(r - inset - c, t + inset); ctx.arcTo(r - inset, t + inset, r - inset, t + inset + c, c);
  ctx.lineTo(r - inset, b - inset - c); ctx.arcTo(r - inset, b - inset, r - inset - c, b - inset, c);
  ctx.lineTo(l + inset + c, b - inset); ctx.arcTo(l + inset, b - inset, l + inset, b - inset - c, c);
  ctx.lineTo(l + inset, t + inset + c); ctx.arcTo(l + inset, t + inset, l + inset + c, t + inset, c);
  ctx.closePath();
}

// 背景（不會變，畫一次）
export function drawPitch(ctx) {
  const rand = seeded(23);
  ctx.save();
  // 觀眾席：深色底＋彩色網點人頭
  ctx.fillStyle = '#2b2a30';
  ctx.fillRect(-300, -300, WORLD_W + 600, WORLD_H + 600);
  const crowd = ['#e23a2c', '#2a5db0', '#ffcf33', '#fbf1d8', '#3fa34d', '#f5891f'];
  for (let y = -280; y < WORLD_H + 280; y += 15) {
    for (let x = -280 + ((y / 15) % 2) * 7; x < WORLD_W + 280; x += 15) {
      if (x > FIELD.l - 40 && x < FIELD.r + 40 && y > FIELD.t - 30 && y < FIELD.b + 30) continue;
      ctx.fillStyle = crowd[Math.floor(rand() * crowd.length)];
      ctx.globalAlpha = 0.5 + rand() * 0.4;
      ctx.beginPath(); ctx.arc(x + rand() * 3, y + rand() * 3, 4 + rand() * 2.5, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  // 場邊跑道
  ctx.fillStyle = '#c8955c';
  ctx.strokeStyle = INK; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.roundRect(FIELD.l - 44, FIELD.t - 34, FIELD.r - FIELD.l + 88, FIELD.b - FIELD.t + 68, FIELD.corner + 30); ctx.fill(); ctx.stroke();
  // 草皮：深淺條紋
  ctx.save();
  fieldPath(ctx); ctx.clip();
  for (let i = 0, x = FIELD.l; x < FIELD.r; x += 104, i++) {
    ctx.fillStyle = i % 2 ? '#4f9a43' : '#5caa4c';
    ctx.fillRect(x, FIELD.t, 104, FIELD.b - FIELD.t);
  }
  ctx.strokeStyle = 'rgba(27,26,31,0.16)'; ctx.lineWidth = 1.3;
  for (let i = 0; i < 260; i++) {
    const x = FIELD.l + rand() * (FIELD.r - FIELD.l), y = FIELD.t + rand() * (FIELD.b - FIELD.t);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 2, y - 6); ctx.stroke();
  }
  // 白線
  ctx.strokeStyle = '#fbf1d8'; ctx.lineWidth = 6;
  fieldPath(ctx, 12); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(MID.x, FIELD.t + 12); ctx.lineTo(MID.x, FIELD.b - 12); ctx.stroke();
  ctx.beginPath(); ctx.arc(MID.x, MID.y, 110, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#fbf1d8';
  ctx.beginPath(); ctx.arc(MID.x, MID.y, 8, 0, Math.PI * 2); ctx.fill();
  for (const side of [-1, 1]) {
    const gx = side < 0 ? FIELD.l + 12 : FIELD.r - 12;
    ctx.beginPath(); ctx.rect(side < 0 ? gx : gx - 190, MID.y - 210, 190, 420); ctx.stroke();
    ctx.beginPath(); ctx.rect(side < 0 ? gx : gx - 80, MID.y - 140, 80, 280); ctx.stroke();
    ctx.beginPath(); ctx.arc(gx - side * 190, MID.y, 70, side < 0 ? -Math.PI / 2 : Math.PI / 2, side < 0 ? Math.PI / 2 : Math.PI * 1.5); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = INK; ctx.lineWidth = 5;
  fieldPath(ctx); ctx.stroke();
  // 球門：網子（斜線交叉）＋白色門柱
  for (const side of [-1, 1]) {
    const x0 = side < 0 ? FIELD.l - GOAL.depth : FIELD.r;
    ctx.fillStyle = '#e9e2cc';
    ctx.fillRect(x0, GOAL.t, GOAL.depth, GOAL.b - GOAL.t);
    ctx.save();
    ctx.beginPath(); ctx.rect(x0, GOAL.t, GOAL.depth, GOAL.b - GOAL.t); ctx.clip();
    hatchArea(ctx, x0 - 10, GOAL.t, GOAL.depth + 20, GOAL.b - GOAL.t, { color: 'rgba(27,26,31,0.55)', gap: 11, width: 1.5 });
    ctx.translate(x0 * 2 + GOAL.depth, 0); ctx.scale(-1, 1);
    hatchArea(ctx, x0 - 10, GOAL.t, GOAL.depth + 20, GOAL.b - GOAL.t, { color: 'rgba(27,26,31,0.55)', gap: 11, width: 1.5 });
    ctx.restore();
    ctx.strokeStyle = INK; ctx.lineWidth = 4;
    ctx.strokeRect(x0, GOAL.t, GOAL.depth, GOAL.b - GOAL.t);
    const px = side < 0 ? FIELD.l : FIELD.r;
    for (const py of [GOAL.t, GOAL.b]) {
      ctx.fillStyle = '#fbf1d8';
      ctx.beginPath(); ctx.arc(px, py, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    // 隊伍顏色的旗子
    const team = side < 0 ? TEAMS.red : TEAMS.blue;
    for (const fy of [FIELD.t - 18, FIELD.b + 18]) {
      ctx.fillStyle = team.color;
      ctx.beginPath(); ctx.moveTo(px, fy); ctx.lineTo(px + side * -34, fy - 12); ctx.lineTo(px, fy - 24); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  }
  ctx.restore();
}

// 足球：白底＋黑塊，跟著滾動轉
export function drawBall(ctx, b) {
  const r = SOC.br;
  ctx.save();
  ctx.fillStyle = 'rgba(27,26,31,0.3)';
  ctx.beginPath(); ctx.ellipse(b.x + 4, b.y + r * 0.8, r, r * 0.45, 0, 0, Math.PI * 2); ctx.fill();
  const sp = Math.hypot(b.vx, b.vy);
  if (sp > 500) drawSpeedLines(ctx, b.x, b.y, b.vx, b.vy, 30, 3, 9);
  ctx.translate(b.x, b.y);
  ctx.fillStyle = '#fff'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.rotate(Math.atan2(b.vy, b.vx));
  const roll = ((b.spin * r * 0.5) % (r * 2.4)) - r * 1.2;
  ctx.fillStyle = INK;
  for (const [dx, dy] of [[0, 0], [r * 1.2, -r * 0.7], [r * 1.2, r * 0.7], [-r * 1.2, -r * 0.7], [-r * 1.2, r * 0.7], [r * 2.4, 0], [-r * 2.4, 0]]) {
    ctx.beginPath();
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 - Math.PI / 2;
      ctx.lineTo(dx + roll + Math.cos(a) * r * 0.36, dy + Math.sin(a) * r * 0.36);
    }
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

export function drawPlayer(ctx, p, time) {
  if (p.dashT > 0) drawSpeedLines(ctx, p.x, p.y - 22, p.vx, p.vy, 40, 3, 15);
  const moving = Math.hypot(p.vx, p.vy) > 40;
  const bob = moving ? Math.abs(Math.sin(time * 14 + p.x * 0.01)) * 2.5 : 0;
  const team = TEAMS[p.team];
  drawChibi(ctx, {
    x: p.x, y: p.y + 10, chara: p.chara, color: team.color, scale: SCALE, faceLeft: Math.cos(p.face) < -0.1,
    ring: team.color, ringW: 28, bob, rot: p.stunT > 0 ? Math.sin(time * 20) * 0.15 : 0,
  });
  if (p.stunT > 0) {
    // 暈：頭上轉圈的星星
    for (let k = 0; k < 3; k++) {
      const a = time * 6 + (k / 3) * Math.PI * 2;
      const sx = p.x + Math.cos(a) * 20, sy = p.y - 80 + Math.sin(a) * 6;
      ctx.fillStyle = '#ffcf33'; ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) { const aa = (i / 10) * Math.PI * 2; const rr = i % 2 ? 3 : 7; ctx.lineTo(sx + Math.cos(aa) * rr, sy + Math.sin(aa) * rr); }
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  }
}

export function drawPlayerTag(ctx, p) {
  drawNameTag(ctx, p.x, p.y - 92, p.name, p.color, p.goals > 0 ? '⚽' + p.goals : '');
}

export function drawSoccerEffects(ctx, list, now) {
  for (const e of list) {
    const k = (now - e.t) / e.life;
    if (k >= 1) continue;
    const pop = k < 0.15 ? 0.6 + (k / 0.15) * 0.5 : 1.1 - (k - 0.15) * 0.15;
    ctx.save();
    ctx.globalAlpha = k > 0.75 ? 1 - (k - 0.75) / 0.25 : 1;
    drawBurst(ctx, e.x, e.y - 50, e.r * pop, e.text, { fill: e.fill, textColor: e.color, rot: e.rot, seed: e.seed });
    ctx.restore();
  }
}

export function drawSoccerThumb(canvas, { chibis = [] } = {}) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return false;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d');
  const s = Math.max(w / WORLD_W, h / WORLD_H) * 1.02;
  ctx.setTransform(s * dpr, 0, 0, s * dpr, (w / 2 - MID.x * s) * dpr, (h / 2 - MID.y * s) * dpr);
  drawPitch(ctx);
  drawBall(ctx, { x: MID.x + 40, y: MID.y + 90, vx: 0, vy: 0, spin: 0 });
  chibis.forEach((c, i) => {
    const t = chibis.length > 1 ? i / (chibis.length - 1) : 0.5;
    const team = i % 2 ? 'blue' : 'red';
    drawChibi(ctx, { x: MID.x - 420 + t * 840, y: MID.y + 190 - (i % 2) * 70, chara: c, color: TEAMS[team].color, ring: TEAMS[team].color, scale: SCALE * 2.6, ringW: 66, faceLeft: team === 'blue' });
  });
  return true;
}
