// 找臥底的主機畫面：看詞 → 輪流描述（聚光燈、倒數）→ 投票 → 開票（出局的人是不是臥底）→ 結果。

import { SpyGame, TALK_OPTIONS, SPY, spiesFor, BLANK_MIN, DECKS, DECK_IDS } from './spy.js';
import { savedOk } from './office.js';
import { venueBackdrop } from './office-rooms.js';
import { charaImg, charaCard } from './characters.js';
import { sfx } from './audio.js';
import { createRoom, esc, show } from './room.js';
import { toast, bigText, banner, resetHud, startConfetti } from './hud.js';
import { chipRow, markChips, runLoop } from './host-kit.js';

const $ = (id) => document.getElementById(id);
// blank：1＝加一個白板（5 人以上才會有）
const G = { talk: 20, blank: 0, deck: 'office' };
const RN = () => (S.game ? S.game.roles : DECKS[G.deck].roles);   // 這個題庫的身分叫法

const room = createRoom({
  game: 'spy',
  storageKey: 'pr-spy',
  minPlayers: 3,
  loadSettings(saved) {
    if (TALK_OPTIONS.includes(saved.talk)) G.talk = saved.talk;
    if (saved.blank === 0 || saved.blank === 1) G.blank = saved.blank;
    if (savedOk(saved) && DECKS[saved.deck]) G.deck = saved.deck;
  },
  saveSettings: () => ({ talk: G.talk, blank: G.blank, deck: G.deck }),
  lobbyInfo: () => ({ talk: G.talk, blank: G.blank, deck: G.deck }),
  venue: () => G.deck,
  slotSub: () => '',
  slotArt(el, p) {
    if (el.dataset.key !== p.chara) { el.dataset.key = p.chara; el.innerHTML = charaImg(p.chara, 'sprite'); }
  },
  onInput(p, m) {
    if (!S.game || S.phase !== 'play') return;
    const err = S.game.act(p.id, m);
    if (err) room.sendTo(p.id, { t: 'fx', k: 'err', msg: err });
    dirty = true;
  },
  onReady() {
    chipRow('talk-chips', TALK_OPTIONS, (v) => `${v} 秒`, (v) => { G.talk = v; room.saveSettings(); room.refreshLobby(); });
    chipRow('deck-chips', DECK_IDS, (v) => DECKS[v].name, (v) => { G.deck = v; room.saveSettings(); room.refreshLobby(); });
    chipRow('blank-chips', [0, 1], (v) => (v ? `加一個${DECKS[G.deck].roles.blank}` : `沒有${DECKS[G.deck].roles.blank}`), (v) => { G.blank = v; room.saveSettings(); room.refreshLobby(); });
    $('again-btn').onclick = startGame;
    $('lobby-btn').onclick = () => { S.game = null; resetHud(); room.backToLobby(); };
    $('end-btn').onclick = () => { if (S.game) S.game.finish(); };
    $('spy-center').addEventListener('click', (e) => { if (e.target.closest('#spy-skip') && S.game) { S.game.skip(); dirty = true; } });
  },
  afterRefresh() {
    markChips('talk-chips', G.talk);
    markChips('blank-chips', G.blank);
    markChips('deck-chips', G.deck);
    const r = DECKS[G.deck].roles;
    for (const c of $('blank-chips').children) c.textContent = +c.dataset.v ? `加一個${r.blank}` : `沒有${r.blank}`;
    const n = room.humans().filter((p) => p.connected).length + S.bots.length;
    const blank = G.blank && n >= BLANK_MIN;
    const intro = G.deck === 'office'
      ? `週會開到一半，有人在跟老闆打小報告！大家拿到同一個詞，<b>${r.spy}</b>拿到很像但不一樣的詞（他自己不知道）。輪流用一句話描述，再投票抓出${r.spy}。`
      : `大家拿到同一個詞，<b>${r.spy}</b>拿到很像但不一樣的詞（他自己不知道）。輪流用一句話描述，再投票抓${r.spy}。`;
    $('track-info').innerHTML = `${intro}${n >= 3 ? `　・這場 ${spiesFor(n, blank)} 個${r.spy}${blank ? `＋1 個${r.blank}` : ''}` : ''}`
      + (G.blank ? `<br>⬜ <b>${r.blank}</b>的手機上沒有詞，要聽別人講再混進去，跟${r.spy}同一隊。${n < BLANK_MIN ? `<small>（${BLANK_MIN} 人以上才會有${r.blank}）</small>` : ''}` : '')
      + '<br><small>電腦玩家會把描述打在畫面上；真人用講的。</small>';
  },
  start: startGame,
});
const S = room.S;
const backdrop = venueBackdrop($('spy-stage'), { when: 'office', scene: 'meeting', clock: [10, 0] });
S.game = null;
let dirty = true;

function startGame() {
  room.keepAwake();
  const entries = room.entries();
  if (entries.length < 3) return;
  S.game = new SpyGame(entries, { talkTime: G.talk, blank: !!G.blank, deck: G.deck });
  revealAt = 0;
  S.racers = entries.filter((e) => !e.bot).map((e) => e.id);
  S.results = null;
  S.phase = 'play';
  resetHud();
  $('end-btn').classList.remove('hidden');
  buildSeats();
  dirty = true;
  show('h-race');
  backdrop.set(G.deck);
  room.refreshLobby();
}

const byId = (id) => S.game.players.find((p) => p.id === id);

function buildSeats() {
  $('spy-seats').innerHTML = S.game.players.map((p) => `
    <div class="seat" data-id="${esc(p.id)}" style="--pc:${p.color}">
      <div class="seat-face">${charaImg(p.chara, 'face')}</div>
      <div class="seat-name">${esc(p.name)}</div>
      <div class="seat-tag"></div>
      <div class="seat-timer"><i></i></div>
    </div>`).join('');
}

function handleEvents() {
  const g = S.game;
  for (const e of g.drainEvents()) {
    dirty = true;
    switch (e.type) {
      case 'round':
        bigText(`第 ${e.n} 輪`, 'go small');
        sfx.count();
        break;
      case 'speak': {
        const p = byId(e.id);
        sfx.join();
        if (p && !p.bot) room.sendTo(p.id, { t: 'fx', k: 'speak' });
        break;
      }
      case 'say': {
        const p = byId(e.id);
        if (p) toast(`${p.name}：「${e.text}」`, p.color);
        break;
      }
      case 'vote':
        banner('投票時間！');
        sfx.go();
        room.broadcast({ t: 'fx', k: 'vote' });
        break;
      case 'voted':
        sfx.count();
        break;
      case 'reveal': {
        // 先一張一張開票（畫面動畫），開完才蓋章、告訴手機結果
        const out = e.out && byId(e.out);
        const wait = ballotTime(e.votes.length);
        revealAt = performance.now() + wait * 1000;
        e.votes.forEach((_, k) => setTimeout(() => sfx.count(), (BALLOT0 + k * BALLOT) * 1000));
        setTimeout(() => {
          if (!S.game || S.game !== g) return;
          // 結果看卡片上的章就好（大字會把章蓋住）
          if (out) { if (e.spy) sfx.finish(); else sfx.bump(); } else sfx.bump();
          for (const p of g.players) {
            if (p.bot) continue;
            room.sendTo(p.id, { t: 'fx', k: 'reveal', me: out && out.id === p.id ? 1 : 0, spy: e.spy ? 1 : 0, role: e.role, tie: out ? 0 : 1, name: out ? out.name : '', rn: g.roles });
          }
          dirty = true;
        }, wait * 1000);
        break;
      }
      case 'done':
        $('end-btn').classList.add('hidden');
        banner(`${e.winner === 'civ' ? g.roles.civ : g.roles.spy}獲勝！`, 'finish');
        sfx.finish();
        setTimeout(showResults, 1800);
        break;
      default:
        break;
    }
  }
}

function showResults() {
  if (!S.game || S.phase !== 'play') return;
  S.phase = 'results';
  const g = S.game;
  const list = g.results();
  S.results = list;
  room.broadcast({ t: 'res', list });
  room.refreshLobby();
  $('results-title').textContent = `${g.winner === 'civ' ? g.roles.civ : g.roles.spy}獲勝！`;
  const board = (role) => {
    const rows = list.filter((r) => (role === 'civ' ? r.role === 'civ' : r.role !== 'civ'));
    const word = role === 'civ' ? g.civWord : g.spyWord + (g.hasBlank ? `」＋${g.roles.blank}「` : '');
    return `<div class="team-board ${role === 'civ' ? 'blue' : 'red'}${g.winner === role ? ' win' : ''}">
      <div class="tb-head"><b>${role === 'civ' ? g.roles.civ : g.roles.spy}</b><span class="tb-word">「${esc(word)}」</span>${g.winner === role ? '<em>WIN!</em>' : ''}</div>
      <div class="tb-cards">${rows.slice(0, 7).map((r) => `<div class="tb-card${r.alive ? '' : ' out'}">${charaCard(r.chara)}<div class="pod-name" style="--pc:${r.color}">${esc(r.name)}</div><div class="pod-time">${r.role === 'blank' ? `${g.roles.blank}・` : ''}${r.alive ? '撐到最後' : '出局'}</div></div>`).join('')}</div>
    </div>`;
  };
  $('podium').innerHTML = `<div class="teams-result">${board('civ')}<div class="tr-score">VS</div>${board('spy')}</div>`;
  $('results-table').innerHTML = '';
  $('results').classList.remove('hidden');
  requestAnimationFrame(startConfetti);
}

// ── 畫面 ─────────────────────────────────────────────

const PHASE_NAME = { deal: '看詞', talk: '輪流描述', vote: '投票', reveal: '開票', done: '結束' };

// 開票：照投票順序一張一張翻（每張 BALLOT 秒），全部開完再翻出局的人、蓋身分章
const BALLOT0 = 0.5, BALLOT = 0.38;
const ballotTime = (n) => BALLOT0 + n * BALLOT + 0.5;
let revealAt = 0;

function revealHTML(rv) {
  const order = Object.entries(rv.counts).sort((a, b) => b[1] - a[1]).map(([id]) => id);
  const end = ballotTime(rv.votes.length);
  const rows = order.map((id) => {
    const q = byId(id);
    const ballots = rv.votes.map((v, k) => (v.to === id ? `<span class="bl" style="animation-delay:${(BALLOT0 + k * BALLOT).toFixed(2)}s;--vc:${byId(v.from).color}">${charaImg(byId(v.from).chara, 'face')}</span>` : '')).join('');
    return `<div class="bl-row${rv.out === id ? ' top' : ''}" style="--pc:${q.color};--end:${end.toFixed(2)}s">
      <div class="bl-who">${charaImg(q.chara, 'face')}<b>${esc(q.name)}</b></div>
      <div class="bl-box">${ballots}</div>
      <i class="bl-n">${rv.counts[id]}</i>
    </div>`;
  }).join('');
  const board = `<div class="ballot"><div class="bl-title">🗳️ 開票</div>${rows || '<div class="bl-none">沒有人投票</div>'}</div>`;
  const out = rv.out && byId(rv.out);
  if (!out) return `<div class="vote-reveal">${board}<div class="spy-call late" style="--d:${end.toFixed(2)}s">票數平手<small>這輪沒人出局</small></div></div>`;
  const cls = rv.role === 'civ' ? 'civ' : rv.role === 'blank' ? 'blank' : 'spy';
  return `<div class="vote-reveal">${board}
    <div class="spotlight out late" style="--d:${end.toFixed(2)}s">
      <div class="spot-card">${charaCard(out.chara)}<span class="stamp ${cls}" style="animation-delay:${(end + 0.35).toFixed(2)}s">${RN()[rv.role]}${rv.spy ? '！' : ''}</span></div>
      <div class="spot-info"><div class="spot-name" style="--pc:${out.color}">${esc(out.name)} 出局</div><div class="spot-say">${rv.spy ? (rv.role === 'blank' ? `${RN().blank}被抓到了！` : '抓到了！') : '抓錯人了…'}</div></div>
    </div></div>`;
}

function render() {
  const g = S.game;
  $('spy-round').textContent = g.round ? `第 ${g.round} 輪` : '發詞';
  $('spy-phase').innerHTML = `${PHASE_NAME[g.state]}・還有 ${g.alive().length} 人・<b>${g.players.filter((p) => p.role === 'spy').length} 個${g.roles.spy}${g.hasBlank ? `＋1 ${g.roles.blank}` : ''}</b>`;
  const c = $('spy-center');
  if (g.state === 'deal') {
    c.innerHTML = `<div class="spy-call">📱 看一下手機上的詞！<small>別讓旁邊的人偷看，按住才會顯示</small></div>
      <div class="spy-timer"><b data-timer></b> 秒後開始描述</div>
      <button id="spy-skip" class="btn primary">大家都看好了 ▶</button>`;
  } else if (g.state === 'talk') {
    const p = g.speaker;
    const said = g.log.filter((l) => l.round === g.round);
    c.innerHTML = `<div class="spotlight">
        <div class="spot-card">${charaCard(p.chara)}</div>
        <div class="spot-info">
          <div class="spot-name" style="--pc:${p.color}">${esc(p.name)}</div>
          <div class="spot-say">${p.bot ? '想一下…' : '用一句話描述你的詞<br><small>不能直接說出來！</small>'}</div>
          <div class="spy-timer"><b data-timer></b> 秒</div>
          <button id="spy-skip" class="btn small">下一位 ▶</button>
        </div>
      </div>
      <div class="clue-log">${said.map((l) => { const q = byId(l.id); return `<span style="--pc:${q.color}"><b>${esc(q.name)}</b>「${esc(l.text)}」</span>`; }).join('')}</div>`;
  } else if (g.state === 'vote') {
    const n = g.alive().filter((p) => p.vote).length;
    c.innerHTML = `<div class="spy-call">🗳️ 在手機上投出你覺得的${g.roles.spy}！</div>
      <div class="spy-timer">已投 <b>${n}</b> / ${g.alive().length}　・<b data-timer></b> 秒</div>
      <div class="clue-log">${g.log.filter((l) => l.round === g.round).map((l) => { const q = byId(l.id); return `<span style="--pc:${q.color}"><b>${esc(q.name)}</b>「${esc(l.text)}」</span>`; }).join('')}</div>`;
  } else if (g.state === 'reveal' || g.state === 'done') {
    const rv = g.lastReveal;
    const key = 'rv' + g.round;
    if (rv && c.dataset.key !== key) {
      c.dataset.key = key;
      c.innerHTML = revealHTML(rv);
    }
  }
  if (g.state !== 'reveal' && g.state !== 'done') c.dataset.key = '';
  const sp = g.speaker;
  for (const el of $('spy-seats').children) {
    const p = byId(el.dataset.id);
    el.classList.toggle('turn', !!sp && sp.id === p.id);
    // 開票動畫還沒跑完前，先不要讓剛出局的人變灰（不然就爆雷了）
    const pending = g.state === 'reveal' && g.lastReveal && g.lastReveal.out === p.id && performance.now() < revealAt;
    el.classList.toggle('out', !p.alive && !pending);
    const tag = el.querySelector('.seat-tag');
    if (!p.alive && !pending) tag.textContent = `${g.roles[p.role]}・出局`;
    else if (g.state === 'vote') tag.textContent = p.vote ? '✓ 已投票' : '投票中…';
    else if (g.state === 'talk') { const said = g.log.find((l) => l.id === p.id && l.round === g.round); tag.textContent = said ? `「${said.text}」` : ''; }
    else tag.textContent = '';
  }
  tickTimers();
}

function tickTimers() {
  const g = S.game;
  const t = $('spy-center').querySelector('[data-timer]');
  if (t) t.textContent = Math.max(0, Math.ceil(g.timer));
  const sp = g.speaker;
  for (const el of $('spy-seats').children) {
    const on = sp && sp.id === el.dataset.id;
    el.querySelector('.seat-timer i').style.width = on ? `${Math.max(0, g.timer / g.talkTime) * 100}%` : '0%';
  }
}

let statusAt = 0;
function sendStatus(now, force) {
  if (!force && now - statusAt < 1000) return;
  statusAt = now;
  const g = S.game;
  const sp = g.speaker;
  const rv = g.state === 'reveal' && performance.now() >= revealAt ? g.lastReveal : null;
  const out = rv && rv.out ? byId(rv.out) : null;
  for (const p of g.players) {
    if (p.bot) continue;
    room.sendTo(p.id, {
      t: 'st', g: 'spy', ph: g.state, rd: g.round, word: p.word, up: p.alive ? 1 : 0,
      sp: sp ? sp.name : '', spMe: sp && sp.id === p.id ? 1 : 0, tl: Math.max(0, Math.ceil(g.timer)),
      cands: g.state === 'vote' && p.alive ? g.alive().filter((q) => q.id !== p.id).map((q) => ({ id: q.id, name: q.name, color: q.color, chara: q.chara })) : null,
      voted: p.vote, rv: rv ? { name: out ? out.name : '', spy: rv.spy ? 1 : 0, role: rv.role, tie: rv.tie ? 1 : 0, me: out && out.id === p.id ? 1 : 0 } : null,
      left: g.alive().length, rn: g.roles,
    });
  }
}

runLoop({
  active: () => S.phase === 'play' && S.game,
  step: (dt) => S.game.step(dt),
  frame: (dt, now) => {
    handleEvents();
    if (dirty) { render(); sendStatus(now, true); dirty = false; }
    else { tickTimers(); sendStatus(now, false); }
  },
});

window.__spy = { get game() { return S.game; }, SPY };
