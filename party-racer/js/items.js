// 派對賽車的「道具賽」：賽道上的道具箱、四種道具、油漬、彩彈砲彈，以及電腦車什麼時候用道具。
// 純計算、不碰 DOM，主機畫面與 Node 測試共用。

import { locate } from './track.js';

// ── 道具 ─────────────────────────────────────────────
// w：抽到的權重 [第一名, 最後一名]（中間照名次內插），落後的人比較容易抽到加速和攻擊道具
export const ITEMS = {
  turbo: { name: '渦輪', icon: '🔥', desc: '馬上噴一大段加速，不耗氮氣', w: [0.6, 3] },
  oil: { name: '油漬', icon: '🛢️', desc: '往後丟一灘油，踩到的車會打轉', w: [2.4, 0.8] },
  paint: { name: '彩彈砲', icon: '🎨', desc: '沿著賽道往前飛，打中前面的車讓他打轉', w: [0.7, 2.4] },
  shield: { name: '護盾', icon: '🛡️', desc: '擋掉一次油漬或彩彈', w: [1.8, 0.8] },
};
export const ITEM_KINDS = Object.keys(ITEMS);

export const ITEM = {
  boxR: 17,            // 道具箱的碰撞半徑
  boxRespawn: 2.5,     // 被吃掉後幾秒長回來
  rollTime: 0.9,       // 抽道具的轉盤時間（這段時間還不能用）
  turboTime: 1.6,      // 渦輪的極速／加速倍率在 physics.js 的 PHYS.turbo*
  slickR: 26,          // 油漬大小
  slickLife: 14,       // 油漬留多久
  slickSafe: 1,        // 丟油的人幾秒內踩到自己的油不會滑
  spinTime: 0.9,       // 打轉多久（剛好轉兩圈，轉完車頭方向不變）
  spinSlow: 0.5,       // 打轉時速度剩幾成
  shotSpeed: 660,      // 彩彈沿著賽道飛的速度
  shotLife: 2.4,
  shotR: 20,
  shotSeek: 170,       // 往前方目標的車道靠過去的橫向速度（每秒）
  shieldTime: 8,
};

// 每條賽道放兩排道具箱（約 1/3 與 2/3 圈的地方），每排三個橫跨路面
export function placeBoxes(track) {
  const boxes = [];
  let id = 0;
  for (const f of [0.3, 0.68]) {
    const i = Math.floor(track.n * f) % track.n;
    for (const lat of [-0.55, 0, 0.55]) {
      const off = lat * track.half;
      boxes.push({ id: ++id, i, x: track.pts[i].x + track.nx[i] * off, y: track.pts[i].y + track.ny[i] * off, respawn: 0 });
    }
  }
  return boxes;
}

// 依名次抽道具：frac 0 = 第一名、1 = 最後一名
export function rollItem(rand, frac) {
  const ws = ITEM_KINDS.map((k) => ITEMS[k].w[0] + (ITEMS[k].w[1] - ITEMS[k].w[0]) * frac);
  let r = rand() * ws.reduce((a, b) => a + b, 0);
  for (let i = 0; i < ws.length; i++) { r -= ws[i]; if (r <= 0) return ITEM_KINDS[i]; }
  return ITEM_KINDS[ITEM_KINDS.length - 1];
}

// 賽道上 along 的位置（再往右偏 lat）。取樣點是等距的，直接算出在哪一段
export function trackPoint(track, along, lat = 0) {
  const L = track.length;
  const a = ((along % L) + L) % L;
  const i = Math.min(track.n - 1, Math.floor(a / track.ds));
  const j = (i + 1) % track.n;
  const t = (a - i * track.ds) / track.ds;
  const p = track.pts[i], q = track.pts[j];
  return { x: p.x + (q.x - p.x) * t + track.nx[i] * lat, y: p.y + (q.y - p.y) * t + track.ny[i] * lat, i };
}

// 沿賽道方向，b 在 a 前面多遠（0～L）
export function aheadDist(track, aAlong, bAlong) {
  const L = track.length;
  return (((bAlong - aAlong) % L) + L) % L;
}

// 電腦車：拿到道具後什麼時候用
export function botWantsItem(race, car, dt) {
  const br = car.brain;
  if (!car.item || car.itemRoll > 0 || !br) return false;
  br.itemHold = (br.itemHold || 0) + dt;
  const tr = race.track;
  const others = race.cars.filter((c) => c !== car && !c.finished);
  const behind = others.some((c) => { const d = aheadDist(tr, c.lastAlong, car.lastAlong); return d > 0 && d < 140; });
  const ahead = others.some((c) => { const d = aheadDist(tr, car.lastAlong, c.lastAlong); return d > 30 && d < 380; });
  switch (car.item) {
    case 'turbo': {
      // 前面一段路夠直才用
      let straight = true;
      for (let k = 1; k < Math.round(220 / tr.ds); k++) if (tr.curv[(car.idx + k) % tr.n] > 0.003) { straight = false; break; }
      return (straight && br.itemHold > 0.4) || br.itemHold > 5;
    }
    case 'oil': return behind || br.itemHold > 6;
    case 'paint': return (ahead && br.rand() < dt * 2.5) || br.itemHold > 7;
    case 'shield': return behind || br.itemHold > 2.5;
    default: return false;
  }
}

// 電腦車：手上沒道具就往前方的道具箱開；前方路上有油漬就換到另一邊的車道
export function botDodge(race, car) {
  const br = car.brain;
  if (!br) return;
  const tr = race.track;
  if (!car.item && br.skill > 0.84) {
    let best = null, bd = 260;
    for (const b of race.boxes) {
      if (b.respawn > 0.4) continue;
      const d = aheadDist(tr, car.lastAlong, tr.s[b.i]);
      if (d < 30 || d > bd + 40) continue;
      const lat = (b.x - tr.pts[b.i].x) * tr.nx[b.i] + (b.y - tr.pts[b.i].y) * tr.ny[b.i];
      const cur = br.lane * tr.half;
      if (!best || d < bd - 40 || Math.abs(lat - cur) < Math.abs(best - cur)) { best = lat; bd = d; }
    }
    if (best !== null) { br.lane = best / tr.half; br.laneTimer = Math.max(br.laneTimer, 0.6); }
  }
  for (const s of race.slicks) {
    const loc = locate(tr, s.x, s.y, car.idx);
    const d = aheadDist(tr, car.lastAlong, loc.along);
    if (d > 220 || d < 10) continue;
    const laneLat = br.lane * tr.half;
    s.dodge = s.dodge || {};
    if (!(car.id in s.dodge)) s.dodge[car.id] = br.rand() < 0.85 * br.skill;   // 每灘油每台車只判斷一次看不看得到
    if (s.dodge[car.id] && Math.abs(laneLat - loc.lat) < ITEM.slickR + 26) {
      br.lane = loc.lat > 0 ? -0.6 : 0.6;
      br.laneTimer = 1.5;
    }
  }
}

// 每一步更新道具：吃箱子、油漬、彩彈；回傳時把事件放進 race.events
export function stepItems(race, dt) {
  const tr = race.track;
  const ev = race.events;
  // 道具箱
  for (const b of race.boxes) {
    if (b.respawn > 0) { b.respawn = Math.max(0, b.respawn - dt); continue; }
    for (const car of race.cars) {
      if (car.finished) continue;
      if ((car.x - b.x) ** 2 + (car.y - b.y) ** 2 > (ITEM.boxR + 14) ** 2) continue;
      b.respawn = ITEM.boxRespawn;
      let kind = null;
      if (!car.item) {
        const order = race.standings();
        const n = order.length;
        const frac = n > 1 ? order.indexOf(car) / (n - 1) : 0;
        kind = rollItem(race.rand, frac);
        car.item = kind;
        car.itemRoll = ITEM.rollTime;
      }
      ev.push({ type: 'box', id: car.id, x: b.x, y: b.y, kind });
      break;
    }
  }
  for (const car of race.cars) {
    if (car.itemRoll > 0) {
      car.itemRoll = Math.max(0, car.itemRoll - dt);
      if (car.itemRoll === 0) ev.push({ type: 'itemReady', id: car.id, kind: car.item });
    }
    if (car.shieldT > 0) car.shieldT = Math.max(0, car.shieldT - dt);
  }
  // 油漬
  race.slicks = race.slicks.filter((s) => race.time - s.born < ITEM.slickLife);
  for (const s of race.slicks) {
    if (s.gone) continue;
    for (const car of race.cars) {
      if (car.spinT > 0) continue;
      if (car.id === s.owner && race.time - s.born < ITEM.slickSafe) continue;
      if ((car.x - s.x) ** 2 + (car.y - s.y) ** 2 > (ITEM.slickR + 10) ** 2) continue;
      s.gone = true;
      hitCar(race, car, 'oil', s.owner, s.x, s.y);
      break;
    }
  }
  race.slicks = race.slicks.filter((s) => !s.gone);
  // 彩彈：沿著賽道飛，慢慢往前方最近的車的車道靠
  for (const sh of race.shots) {
    sh.life -= dt;
    sh.along += ITEM.shotSpeed * dt;
    let target = null, best = 420;
    for (const car of race.cars) {
      if (car.id === sh.owner || car.finished) continue;
      const d = aheadDist(tr, sh.along, car.lastAlong);
      if (d < best) { best = d; target = car; }
    }
    if (target) {
      const tl = locate(tr, target.x, target.y, target.idx).lat;
      const step = ITEM.shotSeek * dt;
      sh.lat += Math.max(-step, Math.min(step, tl - sh.lat));
    }
    const p = trackPoint(tr, sh.along, sh.lat);
    sh.vx = (p.x - sh.x) / dt; sh.vy = (p.y - sh.y) / dt;
    sh.x = p.x; sh.y = p.y;
    for (const car of race.cars) {
      if (car.id === sh.owner || car.spinT > 0) continue;
      if ((car.x - sh.x) ** 2 + (car.y - sh.y) ** 2 > ITEM.shotR ** 2) continue;
      sh.life = 0;
      hitCar(race, car, 'paint', sh.owner, sh.x, sh.y);
      break;
    }
    if (sh.life <= 0 && !sh.hit) { sh.hit = true; ev.push({ type: 'shotEnd', x: sh.x, y: sh.y, owner: sh.owner }); }
  }
  race.shots = race.shots.filter((s) => s.life > 0);
}

function hitCar(race, car, cause, by, x, y) {
  if (car.shieldT > 0) {
    car.shieldT = 0;
    race.events.push({ type: 'block', id: car.id, cause, by, x, y });
    return;
  }
  car.spinT = ITEM.spinTime;
  car.spinA = car.a;          // 記住原本的車頭方向，轉完兩圈要回到這裡
  car.turboT = 0;
  car.vx *= ITEM.spinSlow; car.vy *= ITEM.spinSlow;
  race.events.push({ type: 'spin', id: car.id, cause, by, x: car.x, y: car.y });
  car.spins = (car.spins || 0) + 1;
  const hitter = by && by !== car.id && race.cars.find((c) => c.id === by);
  if (hitter) hitter.itemHits = (hitter.itemHits || 0) + 1;
}

// 用掉手上的道具
export function useItem(race, car) {
  const kind = car.item;
  if (!kind || car.itemRoll > 0) return false;
  car.item = null;
  const ca = Math.cos(car.a), sa = Math.sin(car.a);
  if (kind === 'turbo') car.turboT = ITEM.turboTime;
  else if (kind === 'shield') car.shieldT = ITEM.shieldTime;
  else if (kind === 'oil') race.slicks.push({ x: car.x - ca * 30, y: car.y - sa * 30, born: race.time, owner: car.id, rot: race.rand() * 6 });
  else if (kind === 'paint') {
    const loc = locate(race.track, car.x, car.y, car.idx);
    const p = trackPoint(race.track, loc.along + 26, loc.lat);
    race.shots.push({ along: loc.along + 26, lat: loc.lat, x: p.x, y: p.y, vx: 0, vy: 0, owner: car.id, color: car.color, life: ITEM.shotLife });
  }
  race.events.push({ type: 'use', id: car.id, kind, x: car.x, y: car.y, a: car.a });
  return true;
}
