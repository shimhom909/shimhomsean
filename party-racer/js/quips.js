// 角色吐槽泡泡（大亂鬥、賽車、摔角、足球、躲避球、泛舟共用）。
// 每個角色有自己的上班族台詞：開場、打倒人、被打、出局、放必殺、撿到道具、進球、驚險閃過、贏了。
// Quips 管理畫面上的泡泡：同一個人說完要冷卻一下、同時最多幾個泡泡，泡泡半透明，不擋角色。
// 泡泡跟著角色頭上走：draw(ctx, anchorOf) 時由主機告訴我們每個人頭頂在哪。

const FONT = 'system-ui, "PingFang TC", "Noto Sans TC", "Noto Sans CJK TC", sans-serif';
const INK = '#1b1a1f';

export const QUIP_EVENTS = ['start', 'ko', 'hit', 'out', 'special', 'item', 'goal', 'phew', 'win'];

export const QUIPS = {
  cat: {          // 加班橘貓：被報告追著跑，臉很臭但很可靠
    start: ['打完要回去改報告', '準時開始，準時下班', '今天的 KPI：贏', '先說好，不加班'],
    ko: ['這個 KPI 我收下了', '結案。', '下一位', '交件！', '效率，懂嗎'],
    hit: ['我的報告！', '喂！我在忙', '這要算工傷', '誰踩到我的檔案'],
    out: ['我先去開會了…', '這不在今天的進度', '幫我請假…', '報告…還沒存檔…'],
    special: ['加班模式啟動！', '死線衝刺！', '全部給我交出來'],
    item: ['預算到手', '這個我要報帳', '資源整合完成'],
    goal: ['目標達成', '這季業績有了', '進度 100%'],
    phew: ['差點要重做', '好險有備份'],
    win: ['今天可以準時下班了', '年終給我加倍'],
  },
  dog: {          // 帽T柴柴：一臉不在乎，其實都看在眼裡
    start: ['隨便打打啦', '帽子戴好，開工', '汪，誰先來'],
    ko: ['早就看到了', '太明顯了吧', '汪。', '就這樣？', '穩'],
    hit: ['…哦？', '我的帽T啦！', '有點東西', '嘖'],
    out: ['我只是路過…', '算了，去散步', '沒差，下一場'],
    special: ['認真一下好了', '這招看好', '帽T全開'],
    item: ['撿到，我的', '這個不錯'],
    goal: ['輕鬆', '看到沒', '汪汪！'],
    phew: ['早看到了（其實沒有）', '呼…帽子差點掉'],
    win: ['我根本沒在認真'],
  },
  rabbit: {       // 躺平兔：能躺就不坐
    start: ['開始再叫我', '能躺絕不坐', '努力是不可能努力的'],
    ko: ['躺著也能贏', '躺平攻擊', '順手而已', '抱歉，我睡著了'],
    hit: ['別吵，我在躺', '我的咖啡！', '幹嘛啦', '好痛…不想動'],
    out: ['正好，休息一下', '躺好躺滿', '我早就想躺了', '這樣也好'],
    special: ['難得起來一次', '只動這一下喔'],
    item: ['免費的？那我要', '不拿白不拿'],
    goal: ['啊…進了？', '躺著射門'],
    phew: ['懶得閃，結果閃過了'],
    win: ['我什麼都沒做耶'],
  },
  capybara: {     // 佛系水豚：情緒超穩定
    start: ['隨緣就好', '先泡杯咖啡', '放輕鬆～'],
    ko: ['緣分到了', '一切都是安排', '不好意思喔', '阿彌陀佛'],
    hit: ['沒關係，都可以', '心靜自然涼', '喔～', '嗯…有感覺'],
    out: ['輸贏都是浮雲', '一切都會過去的', '那我去泡溫泉', '放下了'],
    special: ['佛系之力！', '冷靜，深呼吸'],
    item: ['謝謝老天', '福報'],
    goal: ['順其自然', '隨便踢就進了'],
    phew: ['天塌下來也沒事'],
    win: ['其實大家都是贏家'],
  },
  raccoon: {      // 想睡浣熊：還想再睡五分鐘
    start: ['再五分鐘就好…', '哈啊～開始了嗎', '咖啡…給我咖啡'],
    ko: ['Zzz…我贏了？', '夢遊打到的', '別吵醒我', '呼…'],
    hit: ['誰叫醒我', '好睏…好痛', '我還沒醒啦', '嗚哇'],
    out: ['終於可以睡了', '晚安大家', 'Zzz…', '棉被在哪'],
    special: ['起床氣爆發！', '被吵醒的代價'],
    item: ['是枕頭嗎？', '咖啡因補充'],
    goal: ['睡著也能進', '哈啊～進了'],
    phew: ['剛剛有醒著嗎'],
    win: ['可以回去睡了嗎'],
  },
  alpaca: {       // 崩潰羊駝：西裝穿好了，人先倒下了
    start: ['冷靜…我很冷靜！', '為什麼又要比賽', '領帶勒得好緊'],
    ko: ['哈哈哈哈哈！', '這就是報應！', '我終於贏一次了！', '嗚嗚好感動'],
    hit: ['為什麼又是我！', '啊啊啊啊', '我不幹了！', '呸！'],
    out: ['我要離職！', '這世界壞掉了', '啊啊啊我不幹了', '我先倒了…'],
    special: ['全部給我爆炸！', '崩潰攻擊！！'],
    item: ['終於有好事了！', '是我的！是我的！'],
    goal: ['進了！？進了！！', '我是天才！'],
    phew: ['心臟要停了', '嚇死我了！！'],
    win: ['我…我贏了？（哭）'],
  },
};

// 每種事件說話的機率（不然整個畫面都在講話）
export const QUIP_CHANCE = { start: 1, ko: 0.6, hit: 0.2, out: 0.7, special: 0.85, item: 0.35, goal: 1, phew: 0.5, win: 1 };

const lastPick = new Map();
// 挑一句台詞；同一個角色同一種事件不會連續講同一句
export function quipFor(chara, ev, rand = Math.random) {
  const set = (QUIPS[chara] || QUIPS.cat)[ev];
  if (!set || !set.length) return null;
  const key = chara + ':' + ev;
  let i = Math.floor(rand() * set.length);
  if (set.length > 1 && set[i] === lastPick.get(key)) i = (i + 1) % set.length;
  lastPick.set(key, set[i]);
  return set[i];
}

export class Quips {
  // cd：同一個人兩句之間至少隔幾秒；max：畫面上最多幾個泡泡；life：泡泡停留秒數
  constructor({ cd = 3, max = 3, life = 2.1, rand = Math.random } = {}) {
    this.cd = cd; this.max = max; this.life = life; this.rand = rand;
    this.list = [];
    this.last = new Map();
    this.t = 0;
  }

  // 讓某個人講一句；force 會無視機率與冷卻（例如進球）。回傳講的話，沒講就回傳 null
  say(id, chara, ev, { force = false, chance } = {}) {
    if (!force) {
      if (this.rand() > (chance ?? QUIP_CHANCE[ev] ?? 0.5)) return null;
      if (this.t - (this.last.get(id) ?? -1e9) < this.cd) return null;
      if (this.list.length >= this.max && !this.list.some((b) => b.id === id)) return null;
    }
    const text = quipFor(chara, ev, this.rand);
    if (!text) return null;
    this.list = this.list.filter((b) => b.id !== id);
    this.list.push({ id, text, age: 0, life: this.life + Math.min(0.8, text.length * 0.04) });
    while (this.list.length > this.max + 1) this.list.shift();
    this.last.set(id, this.t);
    return text;
  }

  // 開場：挑幾個人講開場白（錯開一點時間）
  opening(players, n = 2) {
    const pool = [...players];
    for (let i = 0; i < n && pool.length; i++) {
      const p = pool.splice(Math.floor(this.rand() * pool.length), 1)[0];
      const b = this.say(p.id, p.chara, 'start', { force: true });
      if (b) this.list[this.list.length - 1].age = -i * 0.7;
    }
  }

  update(dt) {
    this.t += dt;
    for (const b of this.list) b.age += dt;
    this.list = this.list.filter((b) => b.age < b.life);
  }

  clear() { this.list = []; this.last.clear(); }

  // anchorOf(id) → { x, y }：這個人頭頂（名牌上面）的位置；回傳 null 就不畫
  // size：字的大小（目前座標系的像素）；bounds：{ w, h } 泡泡不要超出畫面
  draw(ctx, anchorOf, { size = 20, bounds = null, alpha = 0.86 } = {}) {
    // 兩個人靠很近時泡泡會疊在一起：後面的往上疊（尾巴拉長，還是指著自己）
    const placed = [];
    for (const b of this.list) {
      if (b.age < 0) continue;
      const at = anchorOf(b.id);
      if (!at) continue;
      let lift = 0;
      let r = bubbleRect(ctx, at.x, at.y, b.text, size, bounds, 0);
      for (let k = 0; k < 4 && placed.some((q) => overlap(q, r)); k++) {
        lift += r.h + size * 0.3;
        r = bubbleRect(ctx, at.x, at.y, b.text, size, bounds, lift);
      }
      placed.push(r);
      drawBubble(ctx, at.x, at.y, b.text, b.age, b.life, size, bounds, alpha, lift);
    }
  }
}

const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

// 泡泡的框（不含尾巴）放在哪：頭頂右上方一點；靠右邊時改放左上方
function bubbleRect(ctx, x, y, text, size, bounds, lift) {
  ctx.save();
  ctx.font = `900 ${size}px ${FONT}`;
  const tw = ctx.measureText(text).width;
  ctx.restore();
  const w = tw + size * 1.24, h = size * 1.84;
  const side = bounds && x + w * 0.85 > bounds.w ? -1 : 1;
  let bx = x - w * 0.22 * side - (side < 0 ? w * 0.56 : 0);
  let by = y - size * 0.7 - h - lift;
  if (bounds) { bx = Math.max(6, Math.min(bounds.w - w - 6, bx)); by = Math.max(6, by); }
  return { x: bx, y: by, w, h, side };
}

// 漫畫對話框：白底、墨線、圓角，尾巴指向角色頭頂；出現時彈一下，最後淡出
export function drawBubble(ctx, x, y, text, age, life, size, bounds, alpha = 0.86, lift = 0) {
  const pop = age < 0.18 ? 0.5 + (age / 0.18) * 0.62 : age < 0.28 ? 1.12 - ((age - 0.18) / 0.1) * 0.12 : 1;
  const fade = age > life - 0.3 ? Math.max(0, (life - age) / 0.3) : 1;
  const { x: bx, y: by, w, h, side } = bubbleRect(ctx, x, y, text, size, bounds, lift);
  ctx.save();
  ctx.font = `900 ${size}px ${FONT}`;
  const tail = size * 0.7;
  const cx = x, cy = y;                                  // 尾巴尖端
  ctx.globalAlpha = alpha * fade;
  ctx.translate(cx, cy); ctx.scale(pop, pop); ctx.rotate(-0.025 * side); ctx.translate(-cx, -cy);
  const r = Math.min(h / 2, size * 0.7);
  const tx0 = Math.max(bx + r, Math.min(bx + w - r - tail, cx - tail * 0.3));
  ctx.beginPath();
  ctx.moveTo(bx + r, by);
  ctx.arcTo(bx + w, by, bx + w, by + h, r);
  ctx.arcTo(bx + w, by + h, bx, by + h, r);
  ctx.lineTo(tx0 + tail * 0.9, by + h);
  ctx.lineTo(cx, cy);
  ctx.lineTo(tx0, by + h);
  ctx.arcTo(bx, by + h, bx, by, r);
  ctx.arcTo(bx, by, bx + w, by, r);
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.fillStyle = 'rgba(27,26,31,0.35)';
  ctx.save(); ctx.translate(size * 0.14, size * 0.18); ctx.fill(); ctx.restore();
  ctx.fillStyle = '#fffdf4'; ctx.fill();
  ctx.lineWidth = Math.max(2, size * 0.13); ctx.strokeStyle = INK; ctx.stroke();
  ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, bx + w / 2, by + h / 2 + size * 0.04);
  ctx.restore();
}
