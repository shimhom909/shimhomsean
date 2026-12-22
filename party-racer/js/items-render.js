// 道具賽的圖：問號道具箱、油漬、彩彈砲彈、護盾泡泡、打轉的星星。美漫線稿風（黑墨粗線＋平塗）。
// 都畫在賽道（世界）座標；textRot 是直立手機把賽道轉 90 度時，讓字轉回正的角度。

import { INK } from './render.js';
import { ITEMS, ITEM } from './items.js';

const FONT = 'system-ui, "PingFang TC", "Noto Sans TC", sans-serif';
const BOX_COLORS = ['#ffcf33', '#4fc3f7', '#ff6fae', '#7ed957'];

// 問號箱：上下浮動、慢慢轉，被吃掉後縮成小點再長回來
export function drawItemBox(ctx, b, time, textRot = 0) {
  const grow = b.respawn > 0 ? (b.respawn < 0.35 ? 1 - b.respawn / 0.35 : 0) : 1;
  if (grow <= 0.02) {
    // 還沒長回來：地上留一個淡淡的光圈
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = '#fbf1d8'; ctx.lineWidth = 2; ctx.setLineDash([4, 5]);
    ctx.beginPath(); ctx.arc(b.x, b.y, 12, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    return;
  }
  const bob = Math.sin(time * 3 + b.id) * 2.5;
  const s = 17 * grow;
  const col = BOX_COLORS[(Math.floor(time * 2) + b.id) % BOX_COLORS.length];
  ctx.save();
  // 影子
  ctx.fillStyle = 'rgba(20,20,26,0.28)';
  ctx.beginPath(); ctx.ellipse(b.x + 3, b.y + 5, s * 0.95, s * 0.6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.translate(b.x, b.y - 3 + bob * 0.4);
  ctx.rotate(Math.sin(time * 1.4 + b.id) * 0.25);
  // 箱子：黑框＋亮面＋側面陰影
  ctx.lineJoin = 'round';
  ctx.fillStyle = col; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(-s, -s, s * 2, s * 2, 4); else ctx.rect(-s, -s, s * 2, s * 2);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.beginPath(); ctx.moveTo(-s + 3, -s + 3); ctx.lineTo(s * 0.2, -s + 3); ctx.lineTo(-s + 3, s * 0.2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(-s + 2, s * 0.45, s * 2 - 4, s * 0.5);
  // 問號
  ctx.rotate(textRot);
  ctx.font = `900 ${Math.round(s * 1.5)}px "Bangers", ${FONT}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.strokeText('?', 0, 1);
  ctx.fillStyle = '#fbf1d8'; ctx.fillText('?', 0, 1);
  ctx.restore();
  // 亮晶晶
  if (grow >= 1) {
    const tw = (time * 1.7 + b.id * 0.37) % 1;
    if (tw < 0.3) {
      const k = Math.sin((tw / 0.3) * Math.PI);
      const sx = b.x + s * 0.8, sy = b.y - s * 1.1;
      ctx.save();
      ctx.fillStyle = '#fff'; ctx.globalAlpha = k;
      ctx.beginPath();
      ctx.moveTo(sx, sy - 6 * k); ctx.lineTo(sx + 1.5, sy - 1.5); ctx.lineTo(sx + 6 * k, sy); ctx.lineTo(sx + 1.5, sy + 1.5);
      ctx.lineTo(sx, sy + 6 * k); ctx.lineTo(sx - 1.5, sy + 1.5); ctx.lineTo(sx - 6 * k, sy); ctx.lineTo(sx - 1.5, sy - 1.5);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
}

// 油漬：黑亮的一灘，邊緣不規則，上面有彩虹反光；快消失時變淡
export function drawSlick(ctx, s, time) {
  const age = time - s.born;
  const left = ITEM.slickLife - age;
  const grow = Math.min(1, age / 0.25);
  const R = ITEM.slickR * (0.4 + 0.6 * grow);
  ctx.save();
  ctx.globalAlpha = left < 1.5 ? Math.max(0, left / 1.5) : 1;
  ctx.translate(s.x, s.y);
  ctx.rotate(s.rot);
  const blob = () => {
    ctx.beginPath();
    for (let i = 0; i <= 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const r = R * (0.82 + 0.22 * Math.sin(a * 3 + s.rot * 5) + 0.1 * Math.cos(a * 5));
      const x = Math.cos(a) * r * 1.15, y = Math.sin(a) * r * 0.85;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
  };
  ctx.fillStyle = '#16151a'; blob(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 2; ctx.stroke();
  // 小油滴
  ctx.fillStyle = '#16151a';
  for (const [dx, dy, r] of [[R * 1.25, -R * 0.4, 4], [-R * 1.2, R * 0.5, 3.5], [R * 0.4, R * 0.95, 3]]) {
    ctx.beginPath(); ctx.arc(dx, dy, r, 0, Math.PI * 2); ctx.fill();
  }
  // 彩虹反光
  const sh = Math.sin(time * 2 + s.rot) * 0.15;
  const cols = ['rgba(255,90,90,0.55)', 'rgba(255,220,80,0.55)', 'rgba(90,220,140,0.5)', 'rgba(90,160,255,0.55)', 'rgba(190,110,255,0.5)'];
  ctx.lineWidth = 2.2; ctx.lineCap = 'round';
  cols.forEach((c, i) => {
    ctx.strokeStyle = c;
    ctx.beginPath(); ctx.arc(-R * 0.15, -R * 0.1, R * (0.32 + i * 0.09), -2.4 + sh, -1.2 + sh); ctx.stroke();
  });
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.ellipse(R * 0.35, -R * 0.3, 4, 2, -0.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// 彩彈砲彈：玩家顏色的大顆漆彈，後面拖著漆點
export function drawShot(ctx, sh, time) {
  const sp = Math.hypot(sh.vx, sh.vy) || 1;
  const ux = sh.vx / sp, uy = sh.vy / sp;
  ctx.save();
  // 拖尾漆點
  for (let i = 1; i <= 5; i++) {
    ctx.globalAlpha = 0.55 - i * 0.09;
    ctx.fillStyle = sh.color;
    ctx.beginPath(); ctx.arc(sh.x - ux * i * 9 + Math.sin(time * 30 + i) * 2, sh.y - uy * i * 9, 7 - i, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(20,20,26,0.25)';
  ctx.beginPath(); ctx.ellipse(sh.x + 3, sh.y + 6, 10, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.translate(sh.x, sh.y);
  ctx.rotate(Math.atan2(uy, ux));
  ctx.fillStyle = sh.color; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, 0, 11, 9, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.beginPath(); ctx.ellipse(3, -3.5, 3.5, 2, -0.4, 0, Math.PI * 2); ctx.fill();
  // 速度線
  ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.lineCap = 'round';
  for (const y of [-6, 0, 6]) { ctx.beginPath(); ctx.moveTo(-16, y); ctx.lineTo(-26 - Math.abs(y), y); ctx.stroke(); }
  ctx.restore();
}

// 護盾：半透明泡泡，邊緣有網點與亮光，快沒了會閃
export function drawShield(ctx, car, time) {
  if (car.shieldT > 0 && car.shieldT < 1.5 && Math.floor(time * 10) % 2) return;
  const r = 30 + Math.sin(time * 6) * 1.5;
  ctx.save();
  ctx.translate(car.x, car.y);
  const g = ctx.createRadialGradient(0, 0, r * 0.5, 0, 0, r);
  g.addColorStop(0, 'rgba(120,210,255,0.05)');
  g.addColorStop(1, 'rgba(120,210,255,0.35)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.strokeStyle = '#7fd6ff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, 0, r - 3, 0, Math.PI * 2); ctx.stroke();
  // 旋轉的亮光
  ctx.rotate(time * 1.5);
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, 0, r - 7, -0.6, 0.2); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, r - 7, 2.6, 2.8); ctx.stroke();
  ctx.restore();
}

// 打轉中：頭上繞圈的小星星
export function drawDizzy(ctx, car, time) {
  ctx.save();
  ctx.translate(car.x, car.y);
  for (let i = 0; i < 3; i++) {
    const a = time * 7 + (i / 3) * Math.PI * 2;
    const x = Math.cos(a) * 22, y = Math.sin(a) * 10 - 4;
    ctx.fillStyle = '#ffcf33'; ctx.strokeStyle = INK; ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let k = 0; k < 10; k++) {
      const b = (k / 10) * Math.PI * 2 - Math.PI / 2;
      const rr = k % 2 ? 2.6 : 6;
      ctx.lineTo(x + Math.cos(b) * rr, y + Math.sin(b) * rr);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

// 名牌旁邊的道具小圖示（螢幕座標）：抽道具時會快速切換
export function itemIcon(car, time) {
  if (!car.item) return '';
  if (car.itemRoll > 0) {
    const kinds = Object.keys(ITEMS);
    return ITEMS[kinds[Math.floor(time * 14) % kinds.length]].icon;
  }
  return ITEMS[car.item].icon;
}
