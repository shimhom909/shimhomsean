// 德州撲克的撲克牌 HTML 與玩法說明（主機的說明視窗、手機的「怎麼玩」都用這份）。

import { RANKS, SUITS, rankOf, suitOf, card } from './poker.js';

// 一張牌：左上角點數、中間花色；紅心、方塊是紅色
export function cardHTML(c, cls = '') {
  if (c == null || c < 0) return `<span class="pcard back${cls ? ' ' + cls : ''}"></span>`;
  const s = suitOf(c);
  return `<span class="pcard s${s}${s === 1 || s === 2 ? ' red' : ''}${cls ? ' ' + cls : ''}" data-c="${c}"><b>${RANKS[rankOf(c)]}</b><i>${SUITS[s]}</i></span>`;
}

const ex = (str) => str.split(' ').map((t) => card(t.slice(0, -1), '♠♥♦♣'.indexOf(t.slice(-1))));

// 牌型由大到小
export const HAND_GUIDE = [
  { name: '皇家同花順', desc: '同花色的 10、J、Q、K、A', cards: ex('10♠ J♠ Q♠ K♠ A♠') },
  { name: '同花順', desc: '同花色、點數連續的五張', cards: ex('5♥ 6♥ 7♥ 8♥ 9♥') },
  { name: '四條', desc: '四張一樣的點數', cards: ex('Q♠ Q♥ Q♦ Q♣ 3♠') },
  { name: '葫蘆', desc: '三張一樣＋一對', cards: ex('K♠ K♥ K♦ 9♣ 9♥') },
  { name: '同花', desc: '五張同花色（不用連續）', cards: ex('2♦ 7♦ 9♦ J♦ A♦') },
  { name: '順子', desc: '點數連續的五張（花色不限）；A 可以當最大或最小', cards: ex('6♣ 7♦ 8♠ 9♥ 10♣') },
  { name: '三條', desc: '三張一樣的點數', cards: ex('7♠ 7♥ 7♦ K♣ 2♠') },
  { name: '兩對', desc: '兩組對子', cards: ex('J♠ J♦ 4♣ 4♥ A♠') },
  { name: '一對', desc: '兩張一樣的點數', cards: ex('A♥ A♣ 9♠ 6♦ 3♣') },
  { name: '高牌', desc: '什麼都沒有，比最大的那張', cards: ex('A♠ J♦ 8♣ 5♥ 2♠') },
];

export const FLOW_GUIDE = [
  ['盲注', '每一手開始，莊家（D）左邊兩位先放「小盲」和「大盲」，底池才有錢可以搶。'],
  ['發底牌', '每人兩張底牌，只有自己的手機看得到（可以按「蓋牌」藏起來）。'],
  ['翻牌前', '從大盲左邊的人開始輪流說話：跟注、加注或棄牌。'],
  ['翻牌', '桌上翻開 3 張公牌，大家共用；再輪一次下注。'],
  ['轉牌、河牌', '再各翻 1 張（總共 5 張），每翻一次都輪一次下注。'],
  ['攤牌', '還沒棄牌的人亮牌，用「自己 2 張＋桌上 5 張」裡最好的 5 張比大小，最大的人拿走底池。'],
];

export const ACTION_GUIDE = [
  ['棄牌', '不玩這一手，已經下的錢拿不回來。'],
  ['過牌', '沒人下注時，先不下注、把機會讓給下一位。'],
  ['跟注', '補到跟目前最高的下注一樣多。'],
  ['下注／加注', '把注加大，其他人要跟、再加或棄牌。加注至少要加到上一次加注的量。'],
  ['全下', '把籌碼全部推出去。錢不夠跟也能全下，只能贏自己跟得到的那部分（邊池）。'],
];

export function handGuideHTML() {
  return `<ol class="pg-hands">${HAND_GUIDE.map((h, i) => `
    <li><span class="pg-no">${i + 1}</span><span class="pg-cards">${h.cards.map((c) => cardHTML(c, 'mini')).join('')}</span><span class="pg-txt"><b>${h.name}</b><small>${h.desc}</small></span></li>`).join('')}</ol>`;
}

export function guideHTML() {
  return `
  <div class="pg-sec"><h3>目標</h3><p>每人 1000 籌碼。每一手用<b>自己 2 張底牌＋桌上 5 張公牌</b>組出最大的 5 張牌，或是下注逼其他人棄牌，贏走底池。打完設定的手數，籌碼最多的人贏。</p></div>
  <div class="pg-sec"><h3>一手牌的流程</h3><ol class="pg-flow">${FLOW_GUIDE.map(([t, d]) => `<li><b>${t}</b>${d}</li>`).join('')}</ol></div>
  <div class="pg-sec"><h3>輪到你時可以</h3><dl class="pg-acts">${ACTION_GUIDE.map(([t, d]) => `<dt>${t}</dt><dd>${d}</dd>`).join('')}</dl></div>
  <div class="pg-sec"><h3>牌型大小（上面最大）</h3>${handGuideHTML()}<p class="pg-note">同樣牌型比點數：A 最大、2 最小；花色不分大小，完全一樣就平分底池。</p></div>`;
}
