// 21 點的玩法說明（主機的說明視窗、手機的「怎麼玩」共用）。

import { card } from './poker.js';
import { cardHTML } from './poker-guide.js';
import { BJ } from './blackjack.js';

const ex = (str) => str.split(' ').map((t) => card(t.slice(0, -1), '♠♥♦♣'.indexOf(t.slice(-1))));
const cards = (str) => `<span class="pg-cards">${ex(str).map((c) => cardHTML(c, 'mini')).join('')}</span>`;

export const BJ_FLOW = [
  ['下注', `每一局先下注（最低 ${BJ.minBet}），用手機點籌碼。${BJ.betTime} 秒內沒下，會自動下上一次的金額。`],
  ['發牌', '每人兩張牌，都是明牌（主畫面看得到）；莊家一張明牌、一張暗牌。'],
  ['大家同時決定', '每個人在自己手機上要牌、停牌或加倍，不用排隊等。'],
  ['莊家開牌', `大家都停了，莊家翻開暗牌：16 點以下一定要再拿，${BJ.dealerStand} 點以上就停。`],
  ['結算', '比誰比較接近 21 點但不超過。贏了拿回賭注再多一倍；黑傑克多 1.5 倍；平手退回。'],
];

export const BJ_ACTIONS = [
  ['要牌', '再拿一張。可以一直要，超過 21 點就爆牌，直接輸。'],
  ['停牌', '不拿了，用現在的點數跟莊家比。'],
  ['加倍', '只有頭兩張時可以：賭注翻倍，再拿一張就自動停牌。手上 10 或 11 點、莊家明牌小的時候最划算。'],
];

export function bjGuideHTML() {
  return `
  <div class="pg-sec"><h3>目標</h3><p>每人 ${BJ.stack.toLocaleString('en-US')} 籌碼，大家一起跟<b>莊家</b>比（不是互相比）。手上的牌<b>越接近 21 點越好，但不能超過</b>。打完設定的局數，籌碼最多的人贏。</p></div>
  <div class="pg-sec"><h3>點數怎麼算</h3><ul class="pg-vals">
    <li>${cards('2♠ 9♥')}<span><b>2～10</b>照牌面</span></li>
    <li>${cards('J♦ Q♣ K♠')}<span><b>J、Q、K</b>都算 10</span></li>
    <li>${cards('A♥')}<span><b>A</b> 算 11 或 1，自動挑不會爆的</span></li>
    <li>${cards('A♠ K♥')}<span><b>黑傑克</b>：頭兩張就 21 點，贏了賠 1.5 倍</span></li>
  </ul></div>
  <div class="pg-sec"><h3>一局的流程</h3><ol class="pg-flow">${BJ_FLOW.map(([t, d]) => `<li><b>${t}</b>${d}</li>`).join('')}</ol></div>
  <div class="pg-sec"><h3>你可以</h3><dl class="pg-acts">${BJ_ACTIONS.map(([t, d]) => `<dt>${t}</dt><dd>${d}</dd>`).join('')}</dl></div>
  <div class="pg-sec"><h3>小撇步</h3><p>12～16 點最尷尬：莊家明牌 2～6 時常常自己爆牌，可以停；莊家明牌 7 以上就再拿一張。17 點以上通常停牌。</p>
  <p class="pg-note">莊家明牌是 A 或 10 點時會先偷看暗牌，是黑傑克就直接開牌。為了好上手，這裡沒有分牌和保險。</p></div>`;
}
