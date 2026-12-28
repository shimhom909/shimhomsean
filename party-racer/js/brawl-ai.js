// 彩彈大亂鬥的電腦玩家：找目標、保持武器喜歡的距離、左右閃、預判射擊、低血量去撿補血、
// 集滿氣看時機放必殺技、沒對手可打時順手打破木箱。
// 塗地模式：只打敵隊；附近沒有敵人可打時，找還沒塗成自己顏色的地方（對方的漆優先）過去塗。

import { BRAWL, SP, ARENA_W, ARENA_H, lineOfSight, pointBlocked, specialOf, obstacleCenter } from './brawl.js';
import { lvRange } from './botlevel.js';

const clampAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function brainFor(match, p) {
  if (!p.brain) {
    const r = match.rand;
    p.brain = {
      strafe: r() < 0.5 ? -1 : 1,
      strafeT: 1 + r() * 2,
      // 依電腦強度［低, 中, 高］
      err: lvRange(p, [[0.2, 0.4], [0.12, 0.26], [0.05, 0.14]], r),      // 瞄準誤差（越大越不準）
      lead: lvRange(p, [[0.1, 0.5], [0.3, 0.8], [0.6, 1]], r),          // 預判提前量
      react: lvRange(p, [[0.55, 0.95], [0.35, 0.7], [0.15, 0.35]], r),  // 反應時間
      spWait: lvRange(p, [[2, 6], [0.6, 2.4], [0, 0.8]], r),           // 集滿氣後多久才會想放
      spT: 0,
      seen: 0,
      stuck: 0, unstickT: 0, unstickA: 0,
      lastX: p.x, lastY: p.y,
      paint: null, paintT: 0,
    };
  }
  return p.brain;
}

// 往想去的方向走，遇到障礙物就試試旁邊的方向
function steer(match, p, ang) {
  for (const off of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4]) {
    const a = ang + off;
    const x = p.x + Math.cos(a) * 44, y = p.y + Math.sin(a) * 44;
    if (!pointBlocked(match, x, y, BRAWL.radius + 2)) return a;
  }
  return ang + Math.PI;
}

// 塗地：在附近找一個還不是自己隊顏色的地方（對方的漆、往敵方那邊的優先）
function paintSpot(match, p, b, dt) {
  const r = match.rand;
  b.paintT -= dt;
  if (b.paint && b.paintT > 0 && match.turfAt(b.paint[0], b.paint[1]) !== p.team) return b.paint;
  b.paintT = 0.7 + r() * 0.7;
  let best = null, bs = -1;
  for (let k = 0; k < 18; k++) {
    const a = r() * Math.PI * 2, d = 140 + r() * 420;
    const x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
    if (x < 30 || y < 30 || x > ARENA_W - 30 || y > ARENA_H - 30 || pointBlocked(match, x, y, 10)) continue;
    const t = match.turfAt(x, y);
    if (t === p.team) continue;
    let sc = (t ? 2 : 1) + r() * 0.5;
    if (p.team === 'red' ? x > p.x : x < p.x) sc += 0.4;
    if (!lineOfSight(match, p.x, p.y, x, y, 2)) sc *= 0.5;
    if (sc > bs) { bs = sc; best = [x, y]; }
  }
  b.paint = best;
  return best;
}

// 塗地：一邊走一邊往要塗的地方射
function paintInput(match, p, b, spot, dt) {
  const r = match.rand;
  b.strafeT -= dt;
  if (b.strafeT <= 0) { b.strafe *= -1; b.strafeT = 0.8 + r() * 1.8; }
  if (!spot) return { mx: 0, my: 0, ax: 0, ay: 0, d: 0, k: 0 };
  const toS = Math.atan2(spot[1] - p.y, spot[0] - p.x);
  const d = Math.hypot(spot[0] - p.x, spot[1] - p.y);
  let moveA = d > 240 ? toS + b.strafe * 0.3 : toS + b.strafe * 1.2;
  const movedSq = (p.x - b.lastX) ** 2 + (p.y - b.lastY) ** 2;
  b.lastX = p.x; b.lastY = p.y;
  b.stuck = movedSq < 0.6 ? b.stuck + dt : 0;
  if (b.stuck > 0.6) { b.unstickT = 0.6; b.unstickA = r() * Math.PI * 2; b.stuck = 0; b.paint = null; }
  if (b.unstickT > 0) { b.unstickT -= dt; moveA = b.unstickA; }
  moveA = steer(match, p, moveA);
  const aimA = toS + (r() - 0.5) * 0.5;
  const fire = lineOfSight(match, p.x, p.y, spot[0], spot[1], 2);
  return { mx: Math.cos(moveA), my: Math.sin(moveA), ax: fire ? Math.cos(aimA) : 0, ay: fire ? Math.sin(aimA) : 0, d: 0, k: 0 };
}

export function brawlBotInput(match, p, dt) {
  const b = brainFor(match, p);
  const r = match.rand;
  const foes = match.players.filter((q) => match.foe(p, q) && q.alive);
  const none = { mx: 0, my: 0, ax: 0, ay: 0, d: 0 };
  if (!foes.length) return match.turf ? paintInput(match, p, b, paintSpot(match, p, b, dt), dt) : none;

  // 目標：近的、看得到的優先
  let target = null, best = Infinity;
  for (const q of foes) {
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    const los = lineOfSight(match, p.x, p.y, q.x, q.y, 4);
    const score = d * (los ? 1 : 1.7) * (match.time < q.protectUntil ? 1.5 : 1);
    if (score < best) { best = score; target = q; }
  }
  const dx = target.x - p.x, dy = target.y - p.y;
  const dist = Math.hypot(dx, dy);
  const toT = Math.atan2(dy, dx);
  const los = lineOfSight(match, p.x, p.y, target.x, target.y, 4);
  b.seen = los ? b.seen + dt : 0;
  // 塗地：敵人不在射程內、看不到，就先去塗地（必殺技集滿還是會找人放）
  if (match.turf && !(los && dist < p.weapon.range * 1.1) && p.sp < BRAWL.spMax) return paintInput(match, p, b, paintSpot(match, p, b, dt), dt);

  // 移動方向
  b.strafeT -= dt;
  if (b.strafeT <= 0) { b.strafe *= -1; b.strafeT = 0.8 + r() * 1.8; }
  const range = p.weapon.prefRange;
  let moveA;
  const heal = p.hp < 50 && match.powers.find((pw) => (pw.kind === 'heal' || pw.kind === 'shield') && Math.hypot(pw.x - p.x, pw.y - p.y) < 520);
  // 附近的攻擊道具也會去撿（炸彈要旁邊有人才有用）
  const grab = !heal && match.powers.find((pw) => Math.hypot(pw.x - p.x, pw.y - p.y) < 300 &&
    (pw.kind === 'triple' || pw.kind === 'rapid' || (pw.kind === 'bomb' && foes.some((q) => Math.hypot(q.x - pw.x, q.y - pw.y) < 200))));
  if (heal) moveA = Math.atan2(heal.y - p.y, heal.x - p.x);
  else if (grab) moveA = Math.atan2(grab.y - p.y, grab.x - p.x);
  else if (!los || dist > range * 1.2) moveA = toT + b.strafe * 0.35;
  else if (dist < range * 0.6) moveA = toT + Math.PI + b.strafe * 0.5;
  else moveA = toT + b.strafe * Math.PI / 2;

  // 卡住就隨便換個方向走一下
  const movedSq = (p.x - b.lastX) ** 2 + (p.y - b.lastY) ** 2;
  b.lastX = p.x; b.lastY = p.y;
  b.stuck = movedSq < 0.6 ? b.stuck + dt : 0;
  if (b.stuck > 0.6) { b.unstickT = 0.6; b.unstickA = r() * Math.PI * 2; b.stuck = 0; }
  if (b.unstickT > 0) { b.unstickT -= dt; moveA = b.unstickA; }
  moveA = steer(match, p, moveA);

  // 瞄準：預判目標移動，再加一點誤差
  const t = dist / p.weapon.speed;
  const lx = target.x + target.vx * t * b.lead, ly = target.y + target.vy * t * b.lead;
  const aimA = Math.atan2(ly - p.y, lx - p.x) + (r() - 0.5) * 2 * b.err;
  let fire = los && b.seen > b.react && dist < p.weapon.range * 0.92 && match.time >= p.protectUntil - 1;
  let ax = Math.cos(aimA), ay = Math.sin(aimA);

  // 沒有對手看得到：附近有木箱就打破它（裡面有道具）
  if (!fire && !foes.some((q) => lineOfSight(match, p.x, p.y, q.x, q.y, 4))) {
    let crate = null, cd = 420;
    for (const o of match.obstacles) {
      if (!o.breakable || o.broken) continue;
      const [cx, cy] = obstacleCenter(o);
      const d = Math.hypot(cx - p.x, cy - p.y);
      if (d < cd && lineOfSight(match, p.x, p.y, cx, cy, 2, o)) { cd = d; crate = [cx, cy]; }
    }
    if (crate) {
      const a = Math.atan2(crate[1] - p.y, crate[0] - p.x) + (r() - 0.5) * b.err;
      fire = true; ax = Math.cos(a); ay = Math.sin(a);
    }
  }

  // 必殺技：集滿氣、等一下（電腦越弱等越久），看到好時機才放
  let k = 0;
  if (p.sp >= BRAWL.spMax) {
    b.spT += dt;
    if (b.spT > b.spWait) {
      const near = (R) => foes.filter((q) => Math.hypot(q.x - p.x, q.y - p.y) < R).length;
      const kind = specialOf(p.chara).kind;
      let use = false;
      if (kind === 'homing') use = near(750) >= 1;
      else if (kind === 'barrage') use = los && dist < 650;
      else if (kind === 'pierce') use = los && dist < 1000 && b.seen > b.react;
      else if (kind === 'zen') use = (p.hp < 55 && near(420) >= 1) || near(300) >= 2;
      else if (kind === 'nova') use = near(260) >= 1 || near(380) >= 2;
      else if (kind === 'sleep') {
        use = dist > 90 && dist < SP.sleep.range + 20;
        // 丟的距離用瞄準搖桿推多遠表示
        const m = Math.max(0.4, Math.min(1, dist / SP.sleep.range));
        if (use) { fire = true; ax = Math.cos(aimA) * m; ay = Math.sin(aimA) * m; }
      }
      if (use) {
        k = 1; b.spT = 0;
        if (kind === 'pierce') { fire = true; ax = Math.cos(aimA); ay = Math.sin(aimA); }
      }
    }
  } else b.spT = 0;

  // 剛被打到偶爾衝刺閃開；霰彈槍會衝刺接近
  let dash = 0;
  if (p.dashCd <= 0) {
    if (match.time - p.lastHitAt < 0.25 && r() < 0.08) dash = 1;
    else if (p.weapon.id === 'shotgun' && los && dist > 200 && dist < 380 && r() < 0.03) { dash = 1; moveA = toT; }
  }

  return {
    mx: Math.cos(moveA), my: Math.sin(moveA),
    ax: fire ? ax : 0, ay: fire ? ay : 0,
    d: dash, k,
  };
}
