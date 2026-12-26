// 三對三足球的繪圖（美漫線稿風）：條紋草皮（沙灘、冰面）＋場線、斜線網子的球門、網點觀眾席、
// 黑白足球（火焰射門會著火）、Q 版球員（腳下是隊伍顏色的圈）。

import { WORLD_W, WORLD_H, FIELD, GOAL, MID, SOC, TEAMS, PITCHES } from './soccer.js';
import { INK, drawChibi, chibiGrip, drawNameTag, drawSpeedLines, seeded, hatchArea } from './sprites.js';
import { attacking } from './moves.js';

// 球場的配色（頂樓天台是辦公室場地，排第一個、預設）
const PAL = {
  roof: { stands: '#9a9894', track: '#6d7178', a: '#58a95b', b: '#4d9b51', line: '#fbf1d8', tuft: 'rgba(27,26,31,0.14)', net: '#e9e2cc', crowd: 0 },
  grass: { stands: '#2b2a30', track: '#c8955c', a: '#5caa4c', b: '#4f9a43', line: '#fbf1d8', tuft: 'rgba(27,26,31,0.16)', net: '#e9e2cc', crowd: 1 },
  beach: { stands: '#e3c88c', track: '#d4b16c', a: '#f0dba6', b: '#e8cf92', line: '#2a5db0', tuft: 'rgba(120,80,30,0.3)', net: '#f6efdc', crowd: 0.35 },
  ice: { stands: '#22324a', track: '#eef6fb', a: '#e2f3fa', b: '#d4ebf5', line: '#2a5db0', tuft: 'rgba(42,93,176,0.25)', net: '#eef3f6', crowd: 1 },
};
const palOf = (pitch) => PAL[(pitch && pitch.theme) || 'grass'] || PAL.grass;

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
export function drawPitch(ctx, pitch = PITCHES[0]) {
  const P = palOf(pitch);
  const theme = (pitch && pitch.theme) || 'grass';
  const rand = seeded(23);
  ctx.save();
  // 觀眾席：底色＋彩色網點人頭（沙灘是稀疏的遊客）
  ctx.fillStyle = P.stands;
  ctx.fillRect(-300, -300, WORLD_W + 600, WORLD_H + 600);
  if (theme === 'beach') drawBeachSurround(ctx, rand);
  if (theme === 'roof') drawRoofSurround(ctx);
  const crowd = ['#e23a2c', '#2a5db0', '#ffcf33', '#fbf1d8', '#3fa34d', '#f5891f'];
  for (let y = -280; y < WORLD_H + 280; y += 15) {
    for (let x = -280 + ((y / 15) % 2) * 7; x < WORLD_W + 280; x += 15) {
      if (x > FIELD.l - 40 && x < FIELD.r + 40 && y > FIELD.t - 30 && y < FIELD.b + 30) continue;
      const c = crowd[Math.floor(rand() * crowd.length)];
      const show = rand() < P.crowd;
      const a = 0.5 + rand() * 0.4, ox = rand() * 3, oy = rand() * 3, r = 4 + rand() * 2.5;
      if (!show || (theme === 'beach' && y < -60)) continue;
      ctx.fillStyle = c;
      ctx.globalAlpha = a;
      ctx.beginPath(); ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2); ctx.fill();
      if (theme === 'ice' && rand() < 0.5) {
        // 冬天的毛帽
        ctx.fillStyle = '#fbf1d8';
        ctx.beginPath(); ctx.arc(x + ox, y + oy - r * 0.7, r * 0.45, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  ctx.globalAlpha = 1;
  // 場邊（跑道／沙堆／雪堆）
  ctx.fillStyle = P.track;
  ctx.strokeStyle = INK; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.roundRect(FIELD.l - 44, FIELD.t - 34, FIELD.r - FIELD.l + 88, FIELD.b - FIELD.t + 68, FIELD.corner + 30); ctx.fill(); ctx.stroke();
  if (theme === 'roof') drawRoofFence(ctx);
  if (theme === 'ice') {
    // 雪堆的鼓起
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = 'rgba(27,26,31,0.45)'; ctx.lineWidth = 2;
    for (let x = FIELD.l; x < FIELD.r; x += 46) {
      for (const y of [FIELD.t - 22, FIELD.b + 22]) { ctx.beginPath(); ctx.arc(x + rand() * 20, y, 10 + rand() * 6, Math.PI, 0); ctx.fill(); ctx.stroke(); }
    }
  }
  // 場地：深淺條紋
  ctx.save();
  fieldPath(ctx); ctx.clip();
  for (let i = 0, x = FIELD.l; x < FIELD.r; x += 104, i++) {
    ctx.fillStyle = i % 2 ? P.b : P.a;
    ctx.fillRect(x, FIELD.t, 104, FIELD.b - FIELD.t);
  }
  if (theme === 'roof') {
    // 人工草皮：細細的草＋黑色橡膠粒、幾塊磨禿的地方
    ctx.fillStyle = 'rgba(27,26,31,0.22)';
    for (let i = 0; i < 900; i++) ctx.fillRect(FIELD.l + rand() * (FIELD.r - FIELD.l), FIELD.t + rand() * (FIELD.b - FIELD.t), 2, 2);
    ctx.fillStyle = 'rgba(200,230,160,0.35)';
    for (const [x, y, r] of [[MID.x, MID.y, 60], [FIELD.l + 120, MID.y, 50], [FIELD.r - 120, MID.y, 50]]) { ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.7, 0, 0, Math.PI * 2); ctx.fill(); }
  }
  if (theme === 'grass' || theme === 'roof') {
    ctx.strokeStyle = P.tuft; ctx.lineWidth = 1.3;
    for (let i = 0; i < 260; i++) {
      const x = FIELD.l + rand() * (FIELD.r - FIELD.l), y = FIELD.t + rand() * (FIELD.b - FIELD.t);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 2, y - 6); ctx.stroke();
    }
  } else if (theme === 'beach') {
    // 沙子顆粒、腳印、貝殼
    ctx.fillStyle = P.tuft;
    for (let i = 0; i < 700; i++) {
      ctx.beginPath(); ctx.arc(FIELD.l + rand() * (FIELD.r - FIELD.l), FIELD.t + rand() * (FIELD.b - FIELD.t), 0.8 + rand() * 1.4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = 'rgba(140,100,40,0.28)';
    for (let k = 0; k < 6; k++) {
      let x = FIELD.l + 100 + rand() * (FIELD.r - FIELD.l - 200), y = FIELD.t + 80 + rand() * (FIELD.b - FIELD.t - 160);
      const a = rand() * Math.PI * 2;
      for (let st = 0; st < 7; st++) {
        const side = st % 2 ? 1 : -1;
        ctx.save(); ctx.translate(x - Math.sin(a) * side * 7, y + Math.cos(a) * side * 7); ctx.rotate(a);
        ctx.beginPath(); ctx.ellipse(0, 0, 7, 4, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        x += Math.cos(a) * 26; y += Math.sin(a) * 26;
      }
    }
    for (let k = 0; k < 10; k++) {
      const x = FIELD.l + 60 + rand() * (FIELD.r - FIELD.l - 120), y = FIELD.t + 50 + rand() * (FIELD.b - FIELD.t - 100);
      ctx.fillStyle = rand() < 0.5 ? '#ffd9e2' : '#fbf1d8'; ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x - 7, y + 4); ctx.quadraticCurveTo(x, y - 10, x + 7, y + 4); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x, y + 4); ctx.lineTo(x, y - 4); ctx.moveTo(x - 3.5, y + 4); ctx.lineTo(x - 2, y - 3); ctx.moveTo(x + 3.5, y + 4); ctx.lineTo(x + 2, y - 3); ctx.stroke();
    }
  } else {
    // 冰刀刮痕、反光
    ctx.strokeStyle = P.tuft; ctx.lineWidth = 1.5;
    for (let i = 0; i < 46; i++) {
      const x = FIELD.l + rand() * (FIELD.r - FIELD.l), y = FIELD.t + rand() * (FIELD.b - FIELD.t);
      const r = 40 + rand() * 120, a = rand() * Math.PI * 2;
      ctx.beginPath(); ctx.arc(x, y, r, a, a + 0.5 + rand() * 0.8); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      const x = FIELD.l + 80 + rand() * (FIELD.r - FIELD.l - 160), y = FIELD.t + 60 + rand() * (FIELD.b - FIELD.t - 120);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 40, y - 16); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + 10, y + 10); ctx.lineTo(x + 26, y + 4); ctx.stroke();
    }
  }
  // 場線（沙灘是藍色繩子、冰面是藍線＋紅色中線）
  ctx.strokeStyle = P.line; ctx.lineWidth = 6;
  if (theme === 'beach') ctx.setLineDash([18, 7]);
  fieldPath(ctx, 12); ctx.stroke();
  if (theme === 'ice') ctx.strokeStyle = '#e23a2c';
  ctx.beginPath(); ctx.moveTo(MID.x, FIELD.t + 12); ctx.lineTo(MID.x, FIELD.b - 12); ctx.stroke();
  ctx.strokeStyle = P.line;
  ctx.beginPath(); ctx.arc(MID.x, MID.y, 110, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = P.line;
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
    ctx.fillStyle = P.net;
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

// 頂樓天台外圍（從上往下看）：水泥地磚、排水溝、四個角落的冷氣室外機、水塔
function drawRoofSurround(ctx) {
  ctx.strokeStyle = 'rgba(60,60,60,0.25)'; ctx.lineWidth = 2;
  for (let x = -300; x < WORLD_W + 300; x += 80) { ctx.beginPath(); ctx.moveTo(x, -300); ctx.lineTo(x, WORLD_H + 300); ctx.stroke(); }
  for (let y = -300; y < WORLD_H + 300; y += 80) { ctx.beginPath(); ctx.moveTo(-300, y); ctx.lineTo(WORLD_W + 300, y); ctx.stroke(); }
  // 水漬
  ctx.fillStyle = 'rgba(70,70,80,0.12)';
  for (const [x, y, r] of [[-60, 120, 90], [WORLD_W + 50, 760, 110], [400, WORLD_H + 60, 80], [1250, -50, 90]]) { ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.6, 0.3, 0, Math.PI * 2); ctx.fill(); }
  // 冷氣室外機（上視：方塊＋風扇）
  const ac = (x, y) => {
    ctx.fillStyle = '#d5d8dc'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(x - 46, y - 34, 92, 68, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#3a3f47';
    ctx.beginPath(); ctx.arc(x - 12, y, 24, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#8a9099'; ctx.lineWidth = 2;
    for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2; ctx.beginPath(); ctx.moveTo(x - 12, y); ctx.lineTo(x - 12 + Math.cos(a) * 20, y + Math.sin(a) * 20); ctx.stroke(); }
    ctx.fillStyle = '#b9bec5'; ctx.fillRect(x + 18, y - 24, 20, 48);
  };
  ac(-8, -10); ac(WORLD_W + 8, -10); ac(-8, WORLD_H + 10); ac(WORLD_W + 8, WORLD_H + 10);
  // 水塔（上視：圓形）
  for (const [x, y] of [[-120, WORLD_H / 2], [WORLD_W + 120, WORLD_H / 2]]) {
    ctx.fillStyle = '#4f8fc0'; ctx.strokeStyle = INK; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(x, y, 70, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x, y, 46, 0, Math.PI * 2); ctx.stroke();
  }
}

// 頂樓的鐵絲網＋場邊（長椅上的便當、毛巾、地上漆的 RF）
function drawRoofFence(ctx) {
  const x0 = FIELD.l - 44, y0 = FIELD.t - 34, w = FIELD.r - FIELD.l + 88, h = FIELD.b - FIELD.t + 68, r = FIELD.corner + 30;
  // 地上漆的字
  ctx.save();
  ctx.fillStyle = 'rgba(251,241,216,0.55)'; ctx.font = '900 22px system-ui, "PingFang TC", "Noto Sans TC", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('RF 頂樓天台・午休 12:00–13:00', MID.x, FIELD.t - 17);
  ctx.restore();
  // 長椅＋便當、水壺、毛巾（下方場邊）
  const bench = (bx, by) => {
    ctx.fillStyle = '#9a6a3a'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
    ctx.fillRect(bx - 110, by - 10, 220, 20); ctx.strokeRect(bx - 110, by - 10, 220, 20);
    ctx.strokeStyle = 'rgba(27,26,31,0.35)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(bx - 110, by); ctx.lineTo(bx + 110, by); ctx.stroke();
    const items = [['#e23a2c', 26, 16], ['#ffcf33', 26, 16], ['#2fb3d9', 10, 10], ['#fbf1d8', 34, 12]];
    items.forEach(([c, iw, ih], i) => { ctx.fillStyle = c; ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.fillRect(bx - 80 + i * 48, by - ih / 2, iw, ih); ctx.strokeRect(bx - 80 + i * 48, by - ih / 2, iw, ih); });
  };
  bench(MID.x - 380, FIELD.b + 18);
  bench(MID.x + 380, FIELD.b + 18);
  // 鐵絲網：外緣一圈菱形網＋柱子
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x0 - 10, y0 - 10, w + 20, h + 20, r + 10); ctx.roundRect(x0 + 4, y0 + 4, w - 8, h - 8, r - 4); ctx.clip('evenodd');
  ctx.strokeStyle = 'rgba(200,205,212,0.9)'; ctx.lineWidth = 1.5;
  for (let k = -WORLD_H; k < WORLD_W + WORLD_H; k += 12) {
    ctx.beginPath(); ctx.moveTo(k, -60); ctx.lineTo(k + WORLD_H + 120, WORLD_H + 60); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(k, WORLD_H + 60); ctx.lineTo(k + WORLD_H + 120, -60); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(x0 - 10, y0 - 10, w + 20, h + 20, r + 10); ctx.stroke();
  ctx.fillStyle = '#c9ced8';
  const posts = [];
  for (let x = x0 + r; x <= x0 + w - r; x += 140) posts.push([x, y0 - 3], [x, y0 + h + 3]);
  for (let y = y0 + r; y <= y0 + h - r; y += 140) posts.push([x0 - 3, y], [x0 + w + 3, y]);
  for (const [px, py] of posts) { ctx.beginPath(); ctx.arc(px, py, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
}

// 沙灘球場外圍：上方是海、四周有遮陽傘和浴巾
function drawBeachSurround(ctx, rand) {
  // 海（上方）
  ctx.fillStyle = '#3c8fb3';
  ctx.fillRect(-300, -300, WORLD_W + 600, 290);
  ctx.fillStyle = '#5fb0cf';
  ctx.beginPath();
  ctx.moveTo(-300, -10);
  for (let x = -300; x <= WORLD_W + 300; x += 60) ctx.quadraticCurveTo(x + 30, -24, x + 60, -10);
  ctx.lineTo(WORLD_W + 300, -300); ctx.lineTo(-300, -300); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#fbf1d8'; ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-300, -6);
  for (let x = -300; x <= WORLD_W + 300; x += 60) ctx.quadraticCurveTo(x + 30, 6, x + 60, -6);
  ctx.stroke();
  // 遮陽傘、浴巾
  const spots = [[-150, 200], [-170, 640], [WORLD_W + 150, 260], [WORLD_W + 160, 700], [260, WORLD_H + 150], [1300, WORLD_H + 160], [800, WORLD_H + 190], [500, -150], [1150, -160]];
  const colors = ['#e23a2c', '#ffcf33', '#2a5db0', '#3fa34d', '#ff70a6'];
  for (const [x, y] of spots) {
    const c1 = colors[Math.floor(rand() * colors.length)], c2 = '#fbf1d8';
    ctx.save(); ctx.translate(x + 50, y + 30); ctx.rotate(rand() - 0.5);
    ctx.fillStyle = c1; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
    ctx.fillRect(-26, -46, 52, 92); ctx.strokeRect(-26, -46, 52, 92);
    ctx.fillStyle = c2;
    for (let k = -36; k < 46; k += 20) ctx.fillRect(-26, k, 52, 8);
    ctx.restore();
    for (let k = 0; k < 8; k++) {
      const a0 = (k / 8) * Math.PI * 2, a1 = ((k + 1) / 8) * Math.PI * 2;
      ctx.fillStyle = k % 2 ? c2 : c1;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, 62, a0, a1); ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x, y, 62, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
  }
}

// 足球：白底＋黑塊，跟著滾動轉
export function drawBall(ctx, b) {
  const r = SOC.br;
  ctx.save();
  ctx.fillStyle = 'rgba(27,26,31,0.3)';
  ctx.beginPath(); ctx.ellipse(b.x + 4, b.y + r * 0.8, r, r * 0.45, 0, 0, Math.PI * 2); ctx.fill();
  const sp = Math.hypot(b.vx, b.vy);
  if (b.fire > 0 && sp > 1) {
    // 火焰射門：球後面拖一條火
    const ux = b.vx / sp, uy = b.vy / sp;
    const L = Math.min(90, 30 + sp * 0.05);
    const flick = 1 + Math.sin(performance.now() / 40) * 0.12;
    for (const [c, w, l] of [['#e23a2c', 1.25, 1], ['#f5891f', 0.95, 0.8], ['#ffcf33', 0.6, 0.55]]) {
      ctx.fillStyle = c; ctx.strokeStyle = INK; ctx.lineWidth = c === '#e23a2c' ? 2.5 : 0;
      ctx.beginPath();
      ctx.moveTo(b.x - uy * r * w, b.y + ux * r * w);
      ctx.quadraticCurveTo(b.x - ux * L * l * 0.5 - uy * r * w * 1.1, b.y - uy * L * l * 0.5 + ux * r * w * 1.1, b.x - ux * L * l * flick, b.y - uy * L * l * flick);
      ctx.quadraticCurveTo(b.x - ux * L * l * 0.5 + uy * r * w * 1.1, b.y - uy * L * l * 0.5 - ux * r * w * 1.1, b.x + uy * r * w, b.y - ux * r * w);
      ctx.arc(b.x, b.y, r * w, Math.atan2(-ux, uy), Math.atan2(ux, -uy), true);
      ctx.closePath(); ctx.fill();
      if (ctx.lineWidth) ctx.stroke();
    }
  } else if (sp > 500) drawSpeedLines(ctx, b.x, b.y, b.vx, b.vy, 30, 3, 9);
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

// 出招時手的位置（出招特效從這裡開始）
export function playerGrip(p, a) {
  return chibiGrip({ x: p.x, y: p.y + 10, chara: p.chara, scale: SCALE, faceLeft: Math.cos(a) < -0.1 });
}

// 踢球動作（沒有踢球的圖，用畫的）：身體往後仰再往前壓、小跳一下，一條腿從後面甩到前面，腳後面拉出弧線
export const KICK_T = 0.34;
function kickState(p, time) {
  const k = p._kick;
  if (!k) return null;
  const u = (time - k.t0) / KICK_T;
  if (u < 0 || u >= 1) return null;
  return { u, a: k.a, fire: k.fire };
}
// 腿的角度（0＝往下，正的＝往前）：先往後拉、很快甩到前面、再收回來
function legAngle(u) {
  if (u < 0.28) return -0.95 * Math.sin((u / 0.28) * Math.PI / 2);
  if (u < 0.52) { const k = (u - 0.28) / 0.24; return -0.95 + 2.35 * (1 - (1 - k) ** 3); }
  const k = (u - 0.52) / 0.48; return 1.4 * (1 - k) ** 2;
}
function drawKickLeg(ctx, p, kick, H, team) {
  const side = Math.cos(kick.a) < 0 ? -1 : 1;
  const L = H * 0.36;
  const hx = p.x + side * H * 0.04, hy = p.y + 10 - H * 0.3;
  const ang = legAngle(kick.u);
  const fx = hx + side * Math.sin(ang) * L, fy = hy + Math.cos(ang) * L;
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // 甩腿的弧線（往前甩的那段）
  if (kick.u > 0.26 && kick.u < 0.72) {
    const a0 = -0.95, a1 = ang;
    const toCanvas = (an) => Math.PI / 2 - side * an;          // 腿角度 → 畫布角度
    const fade = kick.u < 0.52 ? 1 : 1 - (kick.u - 0.52) / 0.2;
    ctx.globalAlpha = 0.75 * fade;
    for (const [r, w, col] of [[L + 6, 7, kick.fire ? '#f5891f' : '#fbf8f0'], [L - 6, 3, kick.fire ? '#ffcf33' : '#fbf8f0']]) {
      ctx.strokeStyle = col; ctx.lineWidth = w;
      ctx.beginPath();
      if (side > 0) ctx.arc(hx, hy, r, toCanvas(a0), toCanvas(a1), true);
      else ctx.arc(hx, hy, r, toCanvas(a0), toCanvas(a1), false);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  // 腿：墨線外框＋隊伍色球襪、白色襪頭
  const sock = team.color;
  ctx.strokeStyle = INK; ctx.lineWidth = 14;
  ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(fx, fy); ctx.stroke();
  ctx.strokeStyle = sock; ctx.lineWidth = 9; ctx.stroke();
  const mx = hx + (fx - hx) * 0.62, my = hy + (fy - hy) * 0.62;
  ctx.strokeStyle = '#fbf8f0'; ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(hx + (fx - hx) * 0.72, hy + (fy - hy) * 0.72); ctx.stroke();
  // 球鞋：沿著腿的垂直方向往前伸
  const lx = (fx - hx) / L, ly = (fy - hy) / L;
  const tx = side * ly, ty = -side * lx;                      // 腳尖方向（跟腿垂直、朝前）
  ctx.translate(fx, fy);
  ctx.rotate(Math.atan2(ty, tx));
  ctx.fillStyle = '#26252b'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
  rrectPath(ctx, -6, -6, 22, 12, 6); ctx.fill(); ctx.stroke();
  ctx.fillStyle = kick.fire ? '#f5891f' : '#fbf8f0';
  ctx.fillRect(1, -1.5, 9, 3);
  ctx.restore();
  // 踢中的那一下：腳尖冒出一小圈衝擊線
  if (kick.u > 0.42 && kick.u < 0.62) {
    const k = (kick.u - 0.42) / 0.2;
    ctx.save();
    ctx.strokeStyle = kick.fire ? '#ffcf33' : '#fbf8f0'; ctx.lineWidth = 3; ctx.globalAlpha = 1 - k;
    for (let i = 0; i < 7; i++) {
      const an = (i / 7) * Math.PI * 2, r0 = 8 + k * 10, r1 = 14 + k * 16;
      ctx.beginPath(); ctx.moveTo(fx + Math.cos(an) * r0, fy + Math.sin(an) * r0); ctx.lineTo(fx + Math.cos(an) * r1, fy + Math.sin(an) * r1); ctx.stroke();
    }
    ctx.restore();
  }
}
function rrectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

export function drawPlayer(ctx, p, time) {
  if (p.dashT > 0) drawSpeedLines(ctx, p.x, p.y - 22, p.vx, p.vy, 40, 3, 15);
  const moving = Math.hypot(p.vx, p.vy) > 40;
  let bob = moving ? Math.abs(Math.sin(time * 14 + p.x * 0.01)) * 2.5 : 0;
  const team = TEAMS[p.team];
  const kick = kickState(p, time);
  // 大腳射門、鏟球的那一下：換成手上拿東西的圖（出招）
  const pose = attacking('soccer' + p.id) ? 'hold' : 'sprite';
  let faceLeft = Math.cos(p.face) < -0.1;
  let rot = p.stunT > 0 ? Math.sin(time * 20) * 0.15 : 0;
  let squash = 0;
  if (kick) {
    const side = Math.cos(kick.a) < 0 ? -1 : 1;
    faceLeft = side < 0;
    const ang = legAngle(kick.u);
    rot += side * -ang * 0.12;                 // 腿往前，身體往後仰
    bob += Math.sin(kick.u * Math.PI) * (kick.fire ? 9 : 5);
    squash = kick.u < 0.28 ? (kick.u / 0.28) * 0.08 : -Math.sin(((kick.u - 0.28) / 0.72) * Math.PI) * 0.08;
  }
  const H = drawChibi(ctx, {
    x: p.x, y: p.y + 10, chara: p.chara, color: team.color, scale: SCALE, faceLeft,
    ring: team.color, ringW: 28, bob, rot, squash, pose, key: 'soccer' + p.id,
  });
  if (kick) drawKickLeg(ctx, { ...p, y: p.y - bob }, kick, H, team);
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

// 進球時球網被撐出去（k：0→1 動畫進度）
export function drawNetBulge(ctx, side, y, k) {
  if (k >= 1) return;
  const x0 = side === 'red' ? FIELD.r : FIELD.l;
  const dir = side === 'red' ? 1 : -1;
  const bulge = Math.sin(Math.min(1, k * 2.2) * Math.PI) * 26 * (1 - k * 0.6);
  ctx.save();
  ctx.globalAlpha = 0.9;
  ctx.strokeStyle = '#fbf1d8'; ctx.lineWidth = 3;
  for (let i = 0; i < 5; i++) {
    const t = i / 4;
    const yy = GOAL.t + 10 + t * (GOAL.b - GOAL.t - 20);
    const pull = bulge * Math.exp(-((yy - y) ** 2) / 4000);
    ctx.beginPath(); ctx.moveTo(x0 + dir * GOAL.depth * 0.2, yy); ctx.quadraticCurveTo(x0 + dir * (GOAL.depth * 0.6 + pull), yy, x0 + dir * (GOAL.depth + pull * 0.8), yy); ctx.stroke();
  }
  ctx.strokeStyle = INK; ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x0 + dir * GOAL.depth, GOAL.t);
  ctx.quadraticCurveTo(x0 + dir * (GOAL.depth + bulge * 1.6), y, x0 + dir * GOAL.depth, GOAL.b);
  ctx.stroke();
  ctx.restore();
}

// 觀眾席的相機閃光（進球時一大片）
export function drawCrowdFlashes(ctx, flashes, time) {
  ctx.save();
  for (const f of flashes) {
    const k = (time - f.t) / f.life;
    if (k < 0 || k > 1) continue;
    const r = f.r * Math.sin(k * Math.PI);
    ctx.globalAlpha = 1 - k * 0.5;
    ctx.fillStyle = '#fffbe6';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rr = i % 2 ? r * 0.3 : r;
      ctx.lineTo(f.x + Math.cos(a) * rr, f.y + Math.sin(a) * rr);
    }
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

// 觀眾席上隨機的位置（避開球場）
export function crowdSpot(rand = Math.random) {
  for (let i = 0; i < 20; i++) {
    const x = -200 + rand() * (WORLD_W + 400), y = -200 + rand() * (WORLD_H + 400);
    if (x > FIELD.l - 50 && x < FIELD.r + 50 && y > FIELD.t - 40 && y < FIELD.b + 40) continue;
    return { x, y };
  }
  return { x: 20, y: 20 };
}

export function drawSoccerThumb(canvas, { chibis = [], pitch = PITCHES[0] } = {}) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return false;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d');
  const s = Math.max(w / WORLD_W, h / WORLD_H) * 1.02;
  ctx.setTransform(s * dpr, 0, 0, s * dpr, (w / 2 - MID.x * s) * dpr, (h / 2 - MID.y * s) * dpr);
  drawPitch(ctx, pitch);
  drawBall(ctx, { x: MID.x + 40, y: MID.y + 90, vx: 0, vy: 0, spin: 0 });
  chibis.forEach((c, i) => {
    const t = chibis.length > 1 ? i / (chibis.length - 1) : 0.5;
    const team = i % 2 ? 'blue' : 'red';
    drawChibi(ctx, { x: MID.x - 420 + t * 840, y: MID.y + 190 - (i % 2) * 70, chara: c, color: TEAMS[team].color, ring: TEAMS[team].color, scale: SCALE * 2.6, ringW: 66, faceLeft: team === 'blue' });
  });
  return true;
}
