// 可選角色：六隻擬人化動物（圖都是使用者提供的插畫，去背後放在 img/chara/）。
//
//   art     全身立繪（手機選角色、等待畫面）
//   sprite  Q 版全身（遊戲場上的角色、等候室卡片、頒獎台）
//   face    Q 版頭像（排名、擊倒訊息、結果表）
//   hold    手上拿東西的 Q 版全身（拿到球、道具時換這張；冠軍上台也用這張）
//   holdFace 拿東西時的頭像（手機上拿到球／道具時換這張）
//   walk／hit／dizzy  走路、被打中、被打暈的動畫分格圖（一張橫條，畫法見 sprites.js 的 animFrame）
//   color   角色代表色（卡片上的名字顏色）
//
// 這些圖都是用 tools/cut-sprites.py 從 tools/sheets/ 的兩張角色卡切出來的。

// 拿東西的那張圖：
//   prop    手上拿的東西
//   facing  圖本來面向哪邊（-1 左、1 右、0 正面）；畫的時候依角色要面向的方向決定要不要翻過來
//   grip    前面那隻手的位置（以腳底中心為原點；x 以圖寬為單位、往面向的方向為正，y 以圖高為單位、往上為正）。
//           遊戲裡拿著的球就畫在這裡
const HOLD = {
  cat: { prop: '咖啡和一疊報告', facing: -1, grip: [0.40, 0.53] },
  dog: { prop: '衝鋒槍', facing: 1, grip: [0.12, 0.46] },
  rabbit: { prop: '球棒', facing: -1, grip: [0.33, 0.46] },
  capybara: { prop: '線香和蓮花', facing: 0, grip: [0.40, 0.47] },
  raccoon: { prop: '枕頭和扳手', facing: 0, grip: [0.12, 0.45] },
  alpaca: { prop: '滅火器和公事包', facing: 1, grip: [0.28, 0.36] },
};

export const CHARACTERS = [
  { id: 'cat', name: '加班橘貓', color: '#c8702a', desc: '被報告追著跑的上班族，臉很臭但很可靠' },
  { id: 'dog', name: '帽T柴柴', color: '#3d5468', desc: '一臉不在乎，其實每件事都看在眼裡' },
  { id: 'rabbit', name: '躺平兔', color: '#d84a35', desc: '能躺就不坐，咖啡打翻了也沒差' },
  { id: 'capybara', name: '佛系水豚', color: '#4cae4f', desc: '情緒超穩定，天塌下來也先泡杯咖啡' },
  { id: 'raccoon', name: '想睡浣熊', color: '#9c63c9', desc: '哈欠打到眼淚都出來了，還是想再睡五分鐘' },
  { id: 'alpaca', name: '崩潰羊駝', color: '#e3a92c', desc: '西裝領帶穿好了，人先倒下了' },
].map((c) => ({
  ...c,
  ...HOLD[c.id],
  art: `img/chara/${c.id}.webp`,
  sprite: `img/chara/${c.id}-chibi.webp`,
  face: `img/chara/${c.id}-face.webp`,
  hold: `img/chara/${c.id}-hold.webp`,
  holdFace: `img/chara/${c.id}-hold-face.webp`,
  // 動畫分格圖（tools/cut-anim.py 切的；每格多大、幾格在 js/chara-anims.js）
  walk: `img/chara/${c.id}-walk.webp`,
  hit: `img/chara/${c.id}-hit.webp`,
  dizzy: `img/chara/${c.id}-dizzy.webp`,
}));

export function charaById(id) {
  return CHARACTERS.find((c) => c.id === id) || CHARACTERS[0];
}

export function isChara(id) {
  return CHARACTERS.some((c) => c.id === id);
}

export function randomChara(rand = Math.random) {
  return CHARACTERS[Math.floor(rand() * CHARACTERS.length)].id;
}

// 產生 <img> 標籤（alt 用角色名字）
export function charaImg(id, kind = 'art', cls = '') {
  const c = charaById(id);
  return `<img src="${c[kind]}" alt="${c.name}" draggable="false"${cls ? ` class="${cls}"` : ''}>`;
}

// 角色卡：羊皮紙卡片＋代表色的名字＋圖（Q 版或立繪）。alt：滑鼠移上去時換成的圖（例如 'hold'）
export function charaCard(id, { kind = 'sprite', cls = '', label = '', alt = '' } = {}) {
  const c = charaById(id);
  const art = charaImg(id, kind) + (alt ? charaImg(id, alt, 'alt') : '');
  return `<div class="ccard ${cls}${alt ? ' has-alt' : ''}" style="--cc:${c.color}"><b class="ccard-name">${label || c.name}</b><div class="ccard-art">${art}</div></div>`;
}

// 畫布用的圖片（載入一次後重複使用）
const cache = new Map();
// 角色圖都載入後再呼叫一次（畫布上的預覽圖要等圖片才畫得出角色）
export function whenCharasLoaded(cb, kind = 'sprite') {
  const pending = CHARACTERS.map((c) => charaImage(c.id, kind)).filter((img) => !img.complete);
  let left = pending.length;
  for (const img of pending) img.addEventListener('load', () => { if (--left === 0) cb(); }, { once: true });
}

export function charaImage(id, kind = 'sprite') {
  const src = charaById(id)[kind];
  let img = cache.get(src);
  if (!img && typeof Image !== 'undefined') {
    img = new Image();
    img.src = src;
    cache.set(src, img);
  }
  return img;
}
