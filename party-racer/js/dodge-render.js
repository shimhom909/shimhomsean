// 躲避球的繪圖（美漫線稿風）：木頭地板的體育館、紅藍兩半的內場、外場、牆邊的軟墊與籃球架、看台，
// 紅色橡膠躲避球（飛行中有影子、蓄滿力會冒火）、Q 版球員（拿球、蓄力、接球架式、被打中轉圈）。

import { WORLD_W, WORLD_H, COURT, GYM, MID_X, MID_Y, DODGE, TEAMS } from './dodge.js';
import { INK, drawChibi, chibiGrip, drawNameTag, drawSpeedLines, seeded, hatchArea } from './sprites.js';

const SCALE = 0.25;
const FONT = 'system-ui, "PingFang TC", "Noto Sans TC", "Noto Sans CJK TC", sans-serif';
const COMIC = '"Bangers", ' + FONT;

// 背景（不會變，畫一次）
export function drawGym(ctx) {
  const rand = seeded(41);
  ctx.save();
  // 看台：深色＋彩色網點人頭
  ctx.fillStyle = '#2b2a30';
  ctx.fillRect(-300, -300, WORLD_W + 600, WORLD_H + 600);
  const crowd = ['#e23a2c', '#2a5db0', '#ffcf33', '#fbf1d8', '#3fa34d', '#f5891f'];
  for (let y = -280; y < WORLD_H + 280; y += 15) {
    for (let x = -280 + ((y / 15) % 2) * 7; x < WORLD_W + 280; x += 15) {
      if (x > GYM.l - 30 && x < GYM.r + 30 && y > GYM.t - 30 && y < GYM.b + 30) continue;
      const c = crowd[Math.floor(rand() * crowd.length)];
      ctx.fillStyle = c; ctx.globalAlpha = 0.45 + rand() * 0.4;
      ctx.beginPath(); ctx.arc(x + rand() * 3, y + rand() * 3, 4 + rand() * 2.5, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  // 牆邊的藍色軟墊
  ctx.fillStyle = '#2a5db0'; ctx.strokeStyle = INK; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.roundRect(GYM.l - 26, GYM.t - 26, GYM.r - GYM.l + 52, GYM.b - GYM.t + 52, 18); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(27,26,31,0.45)'; ctx.lineWidth = 2;
  for (let x = GYM.l; x < GYM.r; x += 120) {
    ctx.beginPath(); ctx.moveTo(x, GYM.t - 26); ctx.lineTo(x, GYM.t); ctx.moveTo(x, GYM.b); ctx.lineTo(x, GYM.b + 26); ctx.stroke();
  }
  for (let y = GYM.t; y < GYM.b; y += 120) {
    ctx.beginPath(); ctx.moveTo(GYM.l - 26, y); ctx.lineTo(GYM.l, y); ctx.moveTo(GYM.r, y); ctx.lineTo(GYM.r + 26, y); ctx.stroke();
  }
  // 木頭地板：一條條木紋
  ctx.save();
  ctx.beginPath(); ctx.rect(GYM.l, GYM.t, GYM.r - GYM.l, GYM.b - GYM.t); ctx.clip();
  const woods = ['#e9b877', '#e2ad69', '#eec084', '#dca462'];
  for (let y = GYM.t, i = 0; y < GYM.b; y += 26, i++) {
    let x = GYM.l - rand() * 200;
    while (x < GYM.r) {
      const w = 160 + rand() * 200;
      ctx.fillStyle = woods[Math.floor(rand() * woods.length)];
      ctx.fillRect(x, y, w, 26);
      ctx.strokeStyle = 'rgba(120,70,20,0.35)'; ctx.lineWidth = 1.2;
      ctx.strokeRect(x, y, w, 26);
      // 木紋
      ctx.strokeStyle = 'rgba(120,70,20,0.18)';
      ctx.beginPath(); ctx.moveTo(x + 10, y + 8 + rand() * 10); ctx.quadraticCurveTo(x + w / 2, y + rand() * 26, x + w - 10, y + 8 + rand() * 10); ctx.stroke();
      x += w;
    }
  }
  // 外場（場線外）：顏色深一點＋斜線
  ctx.fillStyle = 'rgba(120,70,20,0.16)';
  ctx.beginPath();
  ctx.rect(GYM.l, GYM.t, GYM.r - GYM.l, GYM.b - GYM.t);
  ctx.rect(COURT.r, COURT.t, -(COURT.r - COURT.l), COURT.b - COURT.t);
  ctx.fill('evenodd');
  // 內場：紅藍兩半淡淡的顏色
  ctx.fillStyle = 'rgba(226,58,44,0.16)';
  ctx.fillRect(COURT.l, COURT.t, MID_X - COURT.l, COURT.b - COURT.t);
  ctx.fillStyle = 'rgba(42,93,176,0.16)';
  ctx.fillRect(MID_X, COURT.t, COURT.r - MID_X, COURT.b - COURT.t);
  // 外場地上的字
  ctx.font = `900 30px ${FONT}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const [x, t, c] of [[(GYM.l + COURT.l) / 2, '藍隊外場', '#2a5db0'], [(GYM.r + COURT.r) / 2, '紅隊外場', '#e23a2c']]) {
    ctx.save(); ctx.translate(x, MID_Y); ctx.rotate(x < MID_X ? -Math.PI / 2 : Math.PI / 2);
    ctx.globalAlpha = 0.5; ctx.fillStyle = c; ctx.fillText(t, 0, 0);
    ctx.restore();
  }
  ctx.restore();
  // 場線
  ctx.strokeStyle = '#fbf1d8'; ctx.lineWidth = 8;
  ctx.strokeRect(COURT.l, COURT.t, COURT.r - COURT.l, COURT.b - COURT.t);
  ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.strokeRect(COURT.l - 4, COURT.t - 4, COURT.r - COURT.l + 8, COURT.b - COURT.t + 8);
  ctx.strokeRect(COURT.l + 4, COURT.t + 4, COURT.r - COURT.l - 8, COURT.b - COURT.t - 8);
  // 中線（粗、黃色）＋中圈
  ctx.strokeStyle = '#ffcf33'; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.moveTo(MID_X, COURT.t); ctx.lineTo(MID_X, COURT.b); ctx.stroke();
  ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(MID_X - 5, COURT.t); ctx.lineTo(MID_X - 5, COURT.b); ctx.moveTo(MID_X + 5, COURT.t); ctx.lineTo(MID_X + 5, COURT.b); ctx.stroke();
  ctx.strokeStyle = '#fbf1d8'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(MID_X, MID_Y, 90, 0, Math.PI * 2); ctx.stroke();
  // 兩邊牆上的籃球架（俯視：籃板＋橘色籃框＋網子）
  for (const side of [-1, 1]) {
    const x = side < 0 ? GYM.l - 4 : GYM.r + 4;
    ctx.fillStyle = '#fbf1d8'; ctx.strokeStyle = INK; ctx.lineWidth = 4;
    ctx.fillRect(x - (side < 0 ? 0 : 14), MID_Y - 70, 14, 140); ctx.strokeRect(x - (side < 0 ? 0 : 14), MID_Y - 70, 14, 140);
    const rx = x - side * -40;
    ctx.strokeStyle = INK; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(rx, MID_Y, 26, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#f5891f'; ctx.lineWidth = 4;
    ctx.stroke();
    ctx.save(); ctx.beginPath(); ctx.arc(rx, MID_Y, 23, 0, Math.PI * 2); ctx.clip();
    hatchArea(ctx, rx - 30, MID_Y - 30, 60, 60, { color: 'rgba(251,241,216,0.8)', gap: 8, width: 1.4 });
    ctx.restore();
  }
  // 地板反光
  ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const x = GYM.l + 100 + rand() * (GYM.r - GYM.l - 200), y = GYM.t + 60 + rand() * (GYM.b - GYM.t - 120);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 46, y - 14); ctx.stroke();
  }
  ctx.strokeStyle = INK; ctx.lineWidth = 5;
  ctx.strokeRect(GYM.l, GYM.t, GYM.r - GYM.l, GYM.b - GYM.t);
  ctx.restore();
}

// 躲避球：紅色橡膠球＋白色縫線。飛行中（z）影子拉開、球變大一點。
// at：拿在手上時畫在哪（角色的手；不畫地上的影子）
export function drawDodgeball(ctx, b, time = 0, at = null) {
  const r = DODGE.br;
  const z = b.holder === null ? (b.z || 0) : 0;
  const lift = z * 26;
  ctx.save();
  if (!at) {
    ctx.fillStyle = 'rgba(27,26,31,0.3)';
    ctx.beginPath(); ctx.ellipse(b.x + 3 + lift * 0.3, b.y + r * 0.8 + lift * 0.4, r * (1 - z * 0.25), r * 0.42 * (1 - z * 0.25), 0, 0, Math.PI * 2); ctx.fill();
  }
  const x = at ? at.x : b.x, y = at ? at.y : b.y - lift;
  const sp = Math.hypot(b.vx, b.vy);
  if (b.live && sp > 1) {
    if (b.power) {
      // 蓄滿力：後面拖著火
      const ux = b.vx / sp, uy = b.vy / sp;
      const flick = 1 + Math.sin(time * 25) * 0.15;
      for (const [c, w, l] of [['#e23a2c', 1.3, 70], ['#f5891f', 1.0, 54], ['#ffcf33', 0.62, 36]]) {
        ctx.fillStyle = c; ctx.strokeStyle = INK; ctx.lineWidth = c === '#e23a2c' ? 2.5 : 0;
        ctx.beginPath();
        ctx.moveTo(x - uy * r * w, y + ux * r * w);
        ctx.lineTo(x - ux * l * flick, y - uy * l * flick);
        ctx.lineTo(x + uy * r * w, y - ux * r * w);
        ctx.closePath(); ctx.fill();
        if (ctx.lineWidth) ctx.stroke();
      }
    } else drawSpeedLines(ctx, x, y, b.vx, b.vy, 34, 3, 9);
  }
  const rr = r * (1 + z * 0.18);
  ctx.translate(x, y);
  ctx.fillStyle = '#e8503a'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(0, 0, rr, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.rotate(b.spin * 0.3);
  ctx.strokeStyle = '#fbf1d8'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(-rr * 1.3, 0, rr * 1.1, -0.9, 0.9); ctx.stroke();
  ctx.beginPath(); ctx.arc(rr * 1.3, 0, rr * 1.1, Math.PI - 0.9, Math.PI + 0.9); ctx.stroke();
  ctx.fillStyle = 'rgba(27,26,31,0.25)';
  ctx.beginPath(); ctx.arc(rr * 0.35, rr * 0.35, rr, 0, Math.PI * 2); ctx.arc(rr * 0.15, rr * 0.15, rr * 0.95, 0, Math.PI * 2, true); ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.ellipse(-rr * 0.35, -rr * 0.4, rr * 0.3, rr * 0.18, -0.6, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, rr, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

// 回傳手的位置（拿著球時球畫在這裡；沒拿球時是 null）
export function drawDodger(ctx, p, m, time) {
  const team = TEAMS[p.team];
  const moving = Math.hypot(p.vx, p.vy) > 40;
  const bob = moving ? Math.abs(Math.sin(time * 14 + p.x * 0.01)) * 2.5 : 0;
  const faceLeft = Math.cos(p.face) < -0.1;
  const holding = p.ball !== null;
  // 外場的人：腳下的圈改虛線、整個人淡一點
  if (p.out) {
    ctx.save();
    ctx.setLineDash([7, 6]); ctx.strokeStyle = team.color; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(p.x, p.y + 10, 30, 11, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  // 拿著球：換成手上拿東西的圖（球畫在前面那隻手上）
  const pose = holding ? 'hold' : 'sprite';
  const body = { x: p.x, y: p.y + 10, chara: p.chara, scale: SCALE, faceLeft, bob };
  drawChibi(ctx, {
    ...body, color: team.color, pose, key: 'dodge' + p.id,
    ring: p.out ? null : team.color, ringW: 28, alpha: p.out ? 0.82 : 1,
    rot: p.stunT > 0 ? Math.sin(time * 26) * 0.35 : 0, squash: p.charge > 0 ? Math.min(0.12, p.charge * 0.18) : 0,
  });
  // 蓄力時球往後拉
  let grip = null;
  if (holding) {
    grip = chibiGrip(body);
    if (p.charge > 0) grip.x -= (faceLeft ? -1 : 1) * Math.min(1, p.charge / DODGE.chargeTime) * 10;
  }
  // 蓄力：腳下一圈慢慢填滿的光環
  if (p.ball !== null && p.charge > 0) {
    const k = Math.min(1, p.charge / DODGE.chargeTime);
    ctx.save();
    ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.strokeStyle = INK;
    ctx.beginPath(); ctx.arc(p.x, p.y - 30, 34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); ctx.stroke();
    ctx.strokeStyle = k >= 1 ? '#f5891f' : '#ffcf33'; ctx.lineWidth = 3.5;
    ctx.stroke();
    if (k >= 1) {
      ctx.font = `20px ${COMIC}`; ctx.textAlign = 'center';
      ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.strokeText('MAX!', p.x, p.y - 72 + Math.sin(time * 18) * 2);
      ctx.fillStyle = '#ffcf33'; ctx.fillText('MAX!', p.x, p.y - 72 + Math.sin(time * 18) * 2);
    }
    ctx.restore();
  }
  // 接球架式：面前一個黃色的大括弧
  if (p.catchT > 0) {
    const a = p.face;
    const cx = p.x + Math.cos(a) * 26, cy = p.y - 26 + Math.sin(a) * 20;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = INK; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.arc(cx, cy, 26, a - 1.1, a + 1.1); ctx.stroke();
    ctx.strokeStyle = '#ffcf33'; ctx.lineWidth = 5;
    ctx.stroke();
    ctx.restore();
  }
  if (p.stunT > 0) {
    for (let k = 0; k < 3; k++) {
      const a = time * 6 + (k / 3) * Math.PI * 2;
      const sx = p.x + Math.cos(a) * 20, sy = p.y - 80 + Math.sin(a) * 6;
      ctx.fillStyle = '#ffcf33'; ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) { const aa = (i / 10) * Math.PI * 2; const rr = i % 2 ? 3 : 7; ctx.lineTo(sx + Math.cos(aa) * rr, sy + Math.sin(aa) * rr); }
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  }
  return grip;
}

export function drawDodgerTag(ctx, p) {
  drawNameTag(ctx, p.x, p.y - 92, p.name, TEAMS[p.team].color, p.out ? '外' : p.hits > 0 ? String(p.hits) : '');
}

export function drawDodgeThumb(canvas, { chibis = [] } = {}) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return false;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d');
  const s = Math.max(w / WORLD_W, h / WORLD_H) * 1.05;
  ctx.setTransform(s * dpr, 0, 0, s * dpr, (w / 2 - MID_X * s) * dpr, (h / 2 - MID_Y * s) * dpr);
  drawGym(ctx);
  chibis.forEach((c, i) => {
    const team = i % 2 ? 'blue' : 'red';
    const x = team === 'red' ? MID_X - 260 - (i >> 1) * 150 : MID_X + 260 + (i >> 1) * 150;
    drawChibi(ctx, { x, y: MID_Y + 150 - (i >> 1) * 40, chara: c, color: TEAMS[team].color, ring: TEAMS[team].color, scale: SCALE * 2.4, ringW: 62, faceLeft: team === 'blue' });
  });
  drawDodgeball(ctx, { x: MID_X - 40, y: MID_Y - 40, vx: 900, vy: 120, z: 0.8, holder: null, live: true, power: true, spin: 1 }, 0.3);
  drawDodgeball(ctx, { x: MID_X + 160, y: MID_Y + 220, vx: 0, vy: 0, z: 0, holder: null, live: false, spin: 0 });
  return true;
}
