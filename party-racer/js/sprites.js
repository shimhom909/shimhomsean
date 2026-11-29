// 俯視遊戲共用的小繪圖：Q 版角色（腳下影子＋顏色圈）、名牌、漫畫爆炸框、速度線。
// 相撲擂台、三對三足球的主機畫面都用它。

import { charaImage } from './characters.js';

export const INK = '#1b1a1f';
const FONT = 'system-ui, "PingFang TC", "Noto Sans TC", "Noto Sans CJK TC", sans-serif';
const COMIC = '"Bangers", ' + FONT;

// Q 版角色：腳底在 (x, y)。scale：世界單位／圖片像素
export function drawChibi(ctx, o) {
  const { x, y, chara, color, scale = 0.24, faceLeft = false, alpha = 1, rot = 0, squash = 0, ring = color, ringW = 26, bob = 0 } = o;
  const img = charaImage(chara, 'sprite');
  const ready = img && img.complete && img.naturalWidth;
  const H = ready ? img.naturalHeight * scale : 90;
  const W = ready ? img.naturalWidth * scale : 60;
  ctx.save();
  ctx.globalAlpha = alpha;
  // 影子＋顏色圈
  ctx.fillStyle = 'rgba(27,26,31,0.28)';
  ctx.beginPath(); ctx.ellipse(x, y, ringW * 0.92, ringW * 0.34, 0, 0, Math.PI * 2); ctx.fill();
  if (ring) {
    ctx.strokeStyle = INK; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.ellipse(x, y, ringW, ringW * 0.37, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = ring; ctx.lineWidth = 3.5;
    ctx.stroke();
  }
  ctx.translate(x, y - bob);
  if (rot) ctx.rotate(rot);
  ctx.scale((faceLeft ? -1 : 1) * (1 + squash), 1 - squash);
  if (ready) ctx.drawImage(img, -W / 2, -H, W, H);
  else {
    ctx.fillStyle = color; ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, -30, 26, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
  return H;
}

// 名牌：小圓章（玩家顏色，可放數字或符號）＋白字墨線名字
export function drawNameTag(ctx, x, y, name, color, badge = '') {
  ctx.save();
  ctx.font = `900 14px ${FONT}`;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const nameW = ctx.measureText(name).width;
  const total = (badge !== '' ? 20 : 0) + nameW;
  let x0 = x - total / 2;
  if (badge !== '') {
    ctx.fillStyle = color; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(x0 + 8, y, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.font = `13px ${COMIC}`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3; ctx.strokeStyle = INK;
    ctx.strokeText(String(badge), x0 + 8, y + 1);
    ctx.fillStyle = '#fff';
    ctx.fillText(String(badge), x0 + 8, y + 1);
    x0 += 20;
  }
  ctx.font = `900 14px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.lineWidth = 4.5; ctx.strokeStyle = INK;
  ctx.strokeText(name, x0, y);
  ctx.fillStyle = '#fff';
  ctx.fillText(name, x0, y);
  ctx.restore();
}

// 漫畫爆炸框（BAM!、POW!）：鋸齒星形＋墨線＋硬邊陰影，中間是字
export function drawBurst(ctx, x, y, r, text, { fill = '#ffcf33', textColor = '#e23a2c', rot = -0.15, spikes = 11, seed = 1 } = {}) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  const pts = [];
  let s = seed * 9301 + 49297;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  for (let i = 0; i < spikes * 2; i++) {
    const a = (i / (spikes * 2)) * Math.PI * 2;
    const k = i % 2 ? 0.62 + rnd() * 0.1 : 0.92 + rnd() * 0.12;
    pts.push([Math.cos(a) * r * k * 1.25, Math.sin(a) * r * k]);
  }
  const path = () => { ctx.beginPath(); pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py))); ctx.closePath(); };
  ctx.translate(4, 5); ctx.fillStyle = INK; path(); ctx.fill(); ctx.translate(-4, -5);
  ctx.fillStyle = fill; path(); ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.lineJoin = 'round'; path(); ctx.stroke();
  if (text) {
    ctx.font = `${Math.round(r * 0.62)}px ${COMIC}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(3, r * 0.1); ctx.strokeStyle = INK;
    ctx.strokeText(text, 0, r * 0.04);
    ctx.fillStyle = textColor;
    ctx.fillText(text, 0, r * 0.04);
  }
  ctx.restore();
}

// 衝刺的速度線：往移動方向的反方向拉出幾條墨線
export function drawSpeedLines(ctx, x, y, vx, vy, len = 46, n = 3, spread = 18) {
  const sp = Math.hypot(vx, vy);
  if (sp < 1) return;
  const ux = vx / sp, uy = vy / sp;
  ctx.save();
  ctx.strokeStyle = INK; ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const off = (i - (n - 1) / 2) * spread;
    const sx = x - ux * 22 + -uy * off, sy = y - uy * 22 + ux * off;
    ctx.lineWidth = 3 - Math.abs(i - (n - 1) / 2);
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - ux * len, sy - uy * len); ctx.stroke();
  }
  ctx.restore();
}

// 種子亂數（場景裝飾每次畫都一樣）
export function seeded(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// 一層斜線（剪裁區域內），畫陰影用
export function hatchArea(ctx, x, y, w, h, { color = 'rgba(27,26,31,0.5)', gap = 7, width = 1.4 } = {}) {
  ctx.save();
  ctx.strokeStyle = color; ctx.lineWidth = width;
  ctx.beginPath();
  for (let k = -h; k < w; k += gap) { ctx.moveTo(x + k, y + h); ctx.lineTo(x + k + h, y); }
  ctx.stroke();
  ctx.restore();
}
