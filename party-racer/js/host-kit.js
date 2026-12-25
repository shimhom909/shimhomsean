// 主機頁共用的小工具：設定用的選項按鈕、場地卡片、頒獎台、固定步長的遊戲迴圈、畫布縮放。
// 摔角、足球、吹牛骰、找臥底的主機頁都用它。

import { charaImg, charaCard } from './characters.js';
import { awardHTML } from './awards.js';
import { esc } from './room.js';

const $ = (id) => document.getElementById(id);

// 一排選項按鈕（圈數、時間…）。values：數字陣列；label(v)：按鈕文字
export function chipRow(id, values, label, onPick, wide = true) {
  const box = $(id);
  box.innerHTML = '';
  for (const v of values) {
    const c = document.createElement('button');
    c.className = 'chip' + (wide ? ' wide' : '');
    c.dataset.v = v;
    c.textContent = label(v);
    c.setAttribute('role', 'radio');
    c.onclick = () => onPick(v);
    box.appendChild(c);
  }
}
export function markChips(id, value) {
  for (const c of $(id).children) {
    const on = String(c.dataset.v) === String(value);
    c.classList.toggle('selected', on);
    c.setAttribute('aria-checked', on ? 'true' : 'false');
  }
}

// 場地卡片（有縮圖）
export function cardList(id, items, drawThumb, onPick) {
  const list = $(id);
  list.innerHTML = '';
  for (const it of items) {
    const b = document.createElement('button');
    b.className = 'track-card';
    b.dataset.id = it.id;
    b.title = it.desc || '';
    b.innerHTML = `<canvas></canvas><div class="track-name">${esc(it.name)}</div>`;
    b.onclick = () => onPick(it.id);
    list.appendChild(b);
  }
  requestAnimationFrame(() => {
    for (const b of list.children) drawThumb(b.querySelector('canvas'), items.find((x) => x.id === b.dataset.id));
  });
}
export function markCards(id, value) {
  for (const b of $(id).children) b.classList.toggle('selected', b.dataset.id === value);
}

// 頒獎台：前三名放角色卡，其他人列在下面
// sub(r)：名字下面的小字；tail(r)：表格右邊；note(r)：表格名字下面
export function showPodium(list, { sub, tail, note = () => '' }) {
  const pod = $('podium');
  pod.innerHTML = '';
  for (const place of [2, 1, 3]) {
    const r = list[place - 1];
    if (!r) continue;
    const el = document.createElement('div');
    el.className = 'pod p' + place;
    el.style.setProperty('--pc', r.color);
    el.innerHTML = `<div class="pod-art">${charaCard(r.chara, place === 1 ? { kind: 'hold' } : {})}</div><div class="pod-name">${esc(r.name)}</div>${awardHTML(r.award)}` +
      `<div class="pod-time">${esc(sub(r))}</div><div class="pod-block"><span class="pod-no">${r.place}</span></div>`;
    pod.appendChild(el);
  }
  $('results-table').innerHTML = list.slice(3).map((r) => `
    <div class="res-row" style="--pc:${r.color}">
      <div class="res-place">${r.place}</div>
      <div class="res-face">${charaImg(r.chara, 'face')}</div>
      <div class="res-name">${esc(r.name)}${r.bot ? ' <span class="tag">電腦</span>' : ''}<div class="res-sub">${esc(note(r))}</div></div>${awardHTML(r.award, 'award sm')}
      <div class="res-time">${esc(tail(r))}</div>
    </div>`).join('');
}

// 固定步長迴圈：step(dt) 每 1/60 秒一次；frame(dt, now) 每個畫面一次
export function runLoop({ active, step, frame }) {
  const STEP = 1 / 60;
  let last = performance.now();
  let acc = 0;
  const tick = (now) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (active()) {
      if (step) {
        acc += dt;
        let n = 0;
        while (acc >= STEP && n < 6) { step(STEP); acc -= STEP; n++; }
        if (n === 6) acc = 0;
      }
      frame(dt, now);
    } else acc = 0;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

// 把 W×H 的世界放進整個視窗（等比例，置中）
export function fitWorld(canvas, W, H, pad = 0) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = window.innerWidth, h = window.innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const s = Math.min(w / (W + pad * 2), h / (H + pad * 2));
  const ox = (w - W * s) / 2, oy = (h - H * s) / 2;
  return { dpr, s, ox, oy, k: Math.min(2.5, Math.max(1, s * dpr)), m: [s * dpr, 0, 0, s * dpr, ox * dpr, oy * dpr] };
}

// 右上角排行榜（木板）。rows：[{ id, name, color, chara, text, cls }]
const rankEls = new Map();
export function renderRank(rows) {
  const els = rows.map((r, i) => {
    let el = rankEls.get(r.id);
    if (!el) {
      el = document.createElement('div');
      el.innerHTML = `<span class="rk-pos"></span><span class="rk-face">${charaImg(r.chara, 'face')}</span><span class="rk-name"></span><span class="rk-lap"></span>`;
      el.querySelector('.rk-name').textContent = r.name;
      rankEls.set(r.id, el);
    }
    el.style.setProperty('--pc', r.color);
    el.className = `rk-row rk-${i + 1}${r.cls ? ' ' + r.cls : ''}`;
    el.querySelector('.rk-pos').textContent = r.pos != null ? r.pos : i + 1;
    el.querySelector('.rk-lap').textContent = r.text;
    return el;
  });
  $('hud-standings').replaceChildren(...els);
}
export function resetRank() { rankEls.clear(); $('hud-standings').innerHTML = ''; }
