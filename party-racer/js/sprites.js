// 俯視遊戲共用的小繪圖：Q 版角色（腳下影子＋顏色圈）、名牌、漫畫爆炸框、速度線。
// 摔角擂台、三對三足球的主機畫面都用它。

import { charaImage, charaById, CHARACTERS } from './characters.js';
import { CHARA_ANIMS } from './chara-anims.js';

export const INK = '#1b1a1f';
export const FONT = 'system-ui, "PingFang TC", "Noto Sans TC", "Noto Sans CJK TC", sans-serif';
const COMIC = '"Bangers", ' + FONT;

// Q 版角色：腳底在 (x, y)。scale：世界單位／圖片像素
//
// pose：'sprite'（平常）或 'hold'（手上拿東西）。給 key（例如玩家 id）的話，換姿勢的瞬間會彈一下
// anim：動畫（見 animFrame）{ name: 'walk'｜'hurt'｜'hit'｜'dizzy', t: 秒 }；圖還沒載入時先用 pose 的靜態圖
export function drawChibi(ctx, o) {
  const { x, y, chara, color, scale = 0.24, alpha = 1, rot = 0, ring = color, ringW = 26, bob = 0, pose = 'sprite', key = null } = o;
  let { squash = 0 } = o;
  const fr = o.anim ? animFrame(chara, o.anim.name, o.anim.t) : null;
  const img = fr ? fr.img : charaImage(chara, pose);
  const ready = img && img.complete && img.naturalWidth;
  const H = fr ? fr.h * scale : ready ? img.naturalHeight * scale : 90;
  const W = fr ? fr.w * scale : ready ? img.naturalWidth * scale : 60;
  const faceLeft = flipFor(chara, fr ? 'hold' : pose, o.faceLeft);
  const pop = key !== null ? posePop(key, pose) : 0;
  if (pop) squash -= Math.sin(pop * Math.PI) * 0.14;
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
  if (fr) ctx.drawImage(img, fr.sx, 0, fr.sw, fr.sh, -W / 2, -H, W, H);
  else if (ready) ctx.drawImage(img, -W / 2, -H, W, H);
  else {
    ctx.fillStyle = color; ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, -30, 26, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
  return H;
}

// ── 角色動畫（使用者給的 GIF 切出來的分格圖）────────────────
// 動畫的格子跟「拿東西的圖」同一套姿勢、一樣大、腳底對齊，所以換來換去不會跳；面向也跟拿東西的圖一樣（用 flipFor 的 'hold'）
//   walk   走路（t 用場上時間，會一直循環）
//   hit    被打中的那一下（t = 被打中後過了幾秒，播完停在最後一格）
//   dizzy  被打暈：蚊香眼、頭上轉星星（來回播）
//   hurt   hit 播完接 dizzy（t 一樣是被打中後過了幾秒）
// 回傳 { img, sx, sw, sh, w, h }：圖、這一格在圖上的位置大小、畫出來的大小（還要乘 scale）；圖還沒載入就回傳 null
export function animFrame(chara, name, t = 0) {
  const set = CHARA_ANIMS[charaById(chara).id];
  if (!set) return null;
  if (name === 'hurt') {
    const hitLen = set.hit.n / set.hit.fps;
    if (t < hitLen) name = 'hit';
    else { name = 'dizzy'; t -= hitLen; }
  }
  const a = set[name];
  const img = a && charaImage(chara, name);
  if (!img || !img.complete || !img.naturalWidth) return null;
  const f = Math.floor(Math.max(0, t) * a.fps);
  let i;
  if (name === 'walk') i = f % a.n;
  else if (name === 'hit') i = Math.min(a.n - 1, f);
  else { const loop = Math.max(1, a.n * 2 - 2), j = f % loop; i = j < a.n ? j : loop - j; }
  return { img, sx: i * a.w, sw: a.w, sh: a.h, w: a.w * a.s, h: a.h * a.s };
}

// 角色站著／走路時用哪段動畫：有在移動就走路（每個人錯開一點，不會整齊劃一）
// speed：移動速度（世界單位／秒）、top：跑最快的速度（走路的腳步跟著加快）
export function walkAnim(key, time, speed, top = 300, min = 25) {
  if (!(speed > min)) return null;
  let h = 0;
  for (const ch of String(key)) h = (h * 31 + ch.charCodeAt(0)) % 997;
  return { name: 'walk', t: time * (0.75 + 0.55 * Math.min(1, speed / top)) + h * 0.137 };
}

// 被打的動畫：on = 這個角色現在是不是被打中／暈著（例如 stunT > 0）。從變成 true 的那一刻開始算，
// 先播被打中那一下、再接暈頭轉向；on 變回 false 就結束。key 每個角色要不一樣（例如 'dodge' + id）
const hurtSince = new Map();
export function hurtAnim(key, on, time) {
  if (!on) { hurtSince.delete(key); return null; }
  let t0 = hurtSince.get(key);
  if (t0 === undefined || time < t0) { t0 = time; hurtSince.set(key, t0); }
  return { name: 'hurt', t: time - t0 };
}

// 主機頁一開始先把動畫圖載好（第一次被打時就有圖；手機不用載）
export function preloadAnims() {
  for (const c of CHARACTERS) for (const k of ['walk', 'hit', 'dizzy']) charaImage(c.id, k);
}

// 角色要面向左邊時，圖要不要左右翻（拿東西的圖有的本來就面向左／右）
export function flipFor(chara, pose, faceLeft) {
  if (pose !== 'hold') return !!faceLeft;
  const f = charaById(chara).facing || 0;
  return f === 0 ? !!faceLeft : faceLeft ? f > 0 : f < 0;
}

// 拿東西時前面那隻手在畫面上的位置（球、道具畫在這裡）。參數同 drawChibi
export function chibiGrip({ x, y, chara, scale = 0.24, faceLeft = false, bob = 0 }) {
  const c = charaById(chara);
  const img = charaImage(chara, 'hold');
  const ready = img && img.complete && img.naturalWidth;
  const W = ready ? img.naturalWidth * scale : 60;
  const H = ready ? img.naturalHeight * scale : 90;
  const [gx, gy] = c.grip || [0.3, 0.45];
  return { x: x + (faceLeft ? -1 : 1) * gx * W, y: y - bob - gy * H };
}

// 換姿勢的彈跳：回傳 0..1（剛換時從 0 開始往 1 走，結束後回 0）
const poses = new Map();
const POP_MS = 220;
export function posePop(key, pose) {
  const now = typeof performance !== 'undefined' ? performance.now() : 0;
  const was = poses.get(key);
  if (!was || was.pose !== pose) {
    poses.set(key, { pose, t: was ? now : -1e9 });
    return was ? 0.001 : 0;
  }
  const k = (now - was.t) / POP_MS;
  return k > 0 && k < 1 ? k : 0;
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
