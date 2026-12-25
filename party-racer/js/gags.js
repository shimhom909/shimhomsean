// 搞笑擊倒／出局的小道具（全部用畫的，大亂鬥、賽車、摔角、躲避球、泛舟共用）：
// 頭上轉圈的小鳥、飛走的辭呈、「已讀不回」墓碑、投降白旗、救生圈、頭上腫包、飄出來的靈魂。
// 座標都是目前 ctx 的座標系；scale 1 ≈ 大亂鬥角色的大小。

const INK = '#1b1a1f';
const FONT = 'system-ui, "PingFang TC", "Noto Sans TC", "Noto Sans CJK TC", sans-serif';

// 一隻小藍鳥（側面），flap 0..1 翅膀上下
export function drawBird(ctx, x, y, { flap = 0, dir = 1, scale = 1, color = '#6fb6ff' } = {}) {
  ctx.save();
  ctx.translate(x, y); ctx.scale(dir * scale, scale);
  ctx.lineJoin = 'round'; ctx.lineWidth = 1.8; ctx.strokeStyle = INK;
  // 尾巴
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(-12, -3); ctx.lineTo(-11, 3); ctx.closePath(); ctx.fill(); ctx.stroke();
  // 身體
  ctx.beginPath(); ctx.ellipse(0, 0, 7.5, 6, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // 肚子
  ctx.fillStyle = '#fbf3df';
  ctx.beginPath(); ctx.ellipse(1.5, 2.2, 4.2, 3, 0, 0, Math.PI * 2); ctx.fill();
  // 嘴
  ctx.fillStyle = '#ffb02e';
  ctx.beginPath(); ctx.moveTo(6.5, -1.5); ctx.lineTo(11, 0); ctx.lineTo(6.5, 1.5); ctx.closePath(); ctx.fill(); ctx.stroke();
  // 眼睛（暈：打叉）
  ctx.strokeStyle = INK; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(2.2, -3.4); ctx.lineTo(4.6, -1.2); ctx.moveTo(4.6, -3.4); ctx.lineTo(2.2, -1.2); ctx.stroke();
  // 翅膀
  ctx.fillStyle = shade(color);
  ctx.lineWidth = 1.6;
  const wy = -2 - flap * 7;
  ctx.beginPath(); ctx.moveTo(-3, -1); ctx.quadraticCurveTo(-1, wy - 3, 3, wy); ctx.quadraticCurveTo(1, -1, -3, -1); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}

function shade(hex) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.round(v * 0.78));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

const BIRD_COLORS = ['#6fb6ff', '#ffcf33', '#ff8fb1'];

// 頭上轉圈的小鳥（暈頭轉向）；後半圈的鳥小一點、淡一點
export function drawBirdsCircle(ctx, cx, cy, t, { r = 22, ry = 7, n = 3, scale = 1, speed = 4.5 } = {}) {
  const birds = [];
  for (let i = 0; i < n; i++) {
    const a = t * speed + (i / n) * Math.PI * 2;
    birds.push({ a, i, x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * ry, back: Math.sin(a) < 0 });
  }
  birds.sort((p, q) => p.y - q.y);
  for (const b of birds) {
    ctx.save();
    ctx.globalAlpha *= b.back ? 0.75 : 1;
    // 順著圈圈飛：前半圈往右、後半圈往左
    drawBird(ctx, b.x, b.y, { flap: (Math.sin(t * 22 + b.i * 2) + 1) / 2, dir: Math.sin(b.a) >= 0 ? -1 : 1, scale: scale * (b.back ? 0.82 : 1), color: BIRD_COLORS[b.i % BIRD_COLORS.length] });
    ctx.restore();
  }
}

// 辭呈（白色信封，紅字直書「辭呈」）
export function drawLetter(ctx, x, y, { rot = 0, scale = 1, alpha = 1 } = {}) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y); ctx.rotate(rot); ctx.scale(scale, scale);
  ctx.lineJoin = 'round';
  ctx.fillStyle = 'rgba(27,26,31,0.25)';
  ctx.fillRect(-9, -14, 22, 32);
  ctx.fillStyle = '#fbf8f0'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.fillRect(-11, -16, 22, 32); ctx.strokeRect(-11, -16, 22, 32);
  ctx.strokeStyle = '#d23a2c'; ctx.lineWidth = 1.2;
  ctx.strokeRect(-7.5, -12.5, 15, 25);
  ctx.fillStyle = '#d23a2c';
  ctx.font = `900 10px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('辭', 0, -5); ctx.fillText('呈', 0, 6);
  ctx.restore();
}

// 墓碑（k 0..1：從地面長出來）；預設寫「已讀不回」
export function drawTomb(ctx, x, y, k, { scale = 1, lines = ['已讀', '不回'] } = {}) {
  if (k <= 0) return;
  const e = k < 1 ? 1 - (1 - k) ** 3 : 1;
  ctx.save();
  ctx.translate(x, y); ctx.scale(scale, scale);
  // 土堆
  ctx.fillStyle = '#8a6a48'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(0, 0, 24, 6, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.rect(-30, -60, 60, 60); ctx.clip();
  ctx.translate(0, (1 - e) * 46);
  ctx.fillStyle = '#9aa0ab';
  ctx.beginPath();
  ctx.moveTo(-17, 0); ctx.lineTo(-17, -30); ctx.arc(0, -30, 17, Math.PI, 0); ctx.lineTo(17, 0); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(-14, -36, 3, 30);
  ctx.fillStyle = INK; ctx.font = `900 9px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(lines[0], 0, -30);
  if (lines[1]) ctx.fillText(lines[1], 0, -18);
  ctx.restore();
}

// 投降白旗（插在地上，旗子飄動）
export function drawWhiteFlag(ctx, x, y, t, { scale = 1, text = '投降', k = 1 } = {}) {
  if (k <= 0) return;
  ctx.save();
  ctx.translate(x, y); ctx.scale(scale, scale);
  const e = k < 1 ? 1 - (1 - k) ** 3 : 1;
  ctx.rotate((1 - e) * 0.9 + Math.sin(t * 3) * 0.04);
  ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -52 * e); ctx.stroke();
  ctx.strokeStyle = '#a77a4c'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -52 * e); ctx.stroke();
  if (e > 0.6) {
    ctx.fillStyle = '#fbf8f0'; ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.lineJoin = 'round';
    const w = 30, h = 20, top = -50;
    ctx.beginPath();
    ctx.moveTo(1, top);
    for (let i = 0; i <= 6; i++) { const u = i / 6; ctx.lineTo(1 + u * w, top + Math.sin(t * 8 - u * 4) * 3 * u); }
    for (let i = 6; i >= 0; i--) { const u = i / 6; ctx.lineTo(1 + u * w, top + h + Math.sin(t * 8 - u * 4) * 3 * u); }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = INK; ctx.font = `900 9px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, 1 + w / 2, top + h / 2 + Math.sin(t * 8 - 2) * 1.5);
  }
  ctx.restore();
}

// 救生圈（紅白相間）。part：'back' 畫後半圈、'front' 畫前半圈（角色畫在中間）
export function drawLifeRing(ctx, x, y, rx, ry, { w = 8, part = 'front' } = {}) {
  const [a0, a1] = part === 'back' ? [Math.PI, Math.PI * 2] : [0, Math.PI];
  ctx.save();
  ctx.lineCap = 'butt';
  ctx.strokeStyle = INK; ctx.lineWidth = w + 4;
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, a0, a1); ctx.stroke();
  ctx.strokeStyle = '#f04a32'; ctx.lineWidth = w;
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, a0, a1); ctx.stroke();
  // 白色的四段
  ctx.strokeStyle = '#fbf8f0';
  for (let i = 0; i < 4; i++) {
    const c = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const s0 = c - 0.28, s1 = c + 0.28;
    const lo = Math.max(a0, s0), hi = Math.min(a1, s1);
    if (hi > lo) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, lo, hi); ctx.stroke(); }
    const lo2 = Math.max(a0, s0 + Math.PI * 2), hi2 = Math.min(a1, s1 + Math.PI * 2);
    if (hi2 > lo2) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, lo2, hi2); ctx.stroke(); }
  }
  if (part === 'front') {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = Math.max(1.5, w * 0.25);
    ctx.beginPath(); ctx.ellipse(x, y - w * 0.15, rx, ry, 0, Math.PI * 0.25, Math.PI * 0.6); ctx.stroke();
  }
  ctx.restore();
}

// 頭上腫一個包（k 0..1：鼓起來）
export function drawLump(ctx, x, y, k, { scale = 1 } = {}) {
  if (k <= 0) return;
  const e = k < 0.25 ? (k / 0.25) * 1.15 : 1.15 - Math.min(0.15, (k - 0.25) * 0.5);
  ctx.save();
  ctx.translate(x, y); ctx.scale(scale * e, scale * e);
  ctx.fillStyle = '#ff9a8a'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-9, 0); ctx.bezierCurveTo(-9, -14, 9, -14, 9, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-5, -6); ctx.bezierCurveTo(-4, -11, 2, -12, 4, -9); ctx.bezierCurveTo(1, -11, -3, -10, -5, -6); ctx.closePath();
  ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fill();
  ctx.restore();
}

// 飄出來的靈魂（白色小幽靈）
export function drawSoul(ctx, x, y, { alpha = 1, scale = 1, t = 0 } = {}) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x + Math.sin(t * 6) * 4, y); ctx.scale(scale, scale);
  ctx.fillStyle = '#fbf8f0'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 9, Math.PI, 0);
  ctx.lineTo(9, 10); ctx.quadraticCurveTo(5, 6, 3, 11); ctx.quadraticCurveTo(0, 6, -3, 11); ctx.quadraticCurveTo(-5, 6, -9, 10); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = INK;
  ctx.beginPath(); ctx.arc(-3, -1, 1.6, 0, Math.PI * 2); ctx.arc(3, -1, 1.6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

export const KO_GAGS = ['letter', 'tomb', 'flag'];
