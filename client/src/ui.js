import { FIGHTERS } from '../../sim/fighters.js';
import { label, bust, logo, ICON, flame } from './art.js';
import { play } from './audio.js';
export const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const ui = $('#ui');
export const seq = (s, f) => `<span class="seq">${[...s].map((k) => `<i class="${k}">${{ B: ICON.bite, T: ICON.tail, P: ICON[FIGHTERS[f].id], U: ICON[FIGHTERS[f].id] }[k]}</i>`).join('')}</span>`;
let tt; export function toast(m, ms = 3200) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), ms); }
function show(html, acts) { ui.innerHTML = html; ui.querySelectorAll('[data-a]').forEach((b) => b.addEventListener('click', () => { play('click'); acts[b.dataset.a]?.(b); })); }
export const clear = () => { ui.innerHTML = ''; };

export function home(a) {
  show(`<section class="scr home"><div class="bar"><button class="ico" data-a="help" aria-label="How to play">${ICON.help}</button><button class="btn sm" data-a="sound">${a.sound() ? 'Sound on' : 'Sound off'}</button></div>
  <div class="logo">${logo()}</div><p class="say">Six snakes, one pit. Chain bites and tail whips into combos, then finish it.</p>
  <div class="modes"><button class="mode a" data-a="duel"><div>${bust(1)}</div><div><h2>Mortal Coil</h2><p>One on one, best of three, with a finisher</p></div></button><button class="mode b" data-a="royale"><div>${bust(2)}</div><div><h2>Battle Royale</h2><p>Ten snakes, one closing ring, last one alive wins</p></div></button><div class="row"><button class="btn" data-a="join">Join with a code</button></div></div></section>`, { ...a, sound: (b) => { a.toggle(); b.textContent = a.sound() ? 'Sound on' : 'Sound off'; } });
}

const SK = ['Gentle', 'Fair', 'Cruel'];
export function select({ mode, f, skill, marks, name, onPick, onSkill, onMove, onName, solo, quick, room, back }) {
  const draw = () => {
    const F = FIGHTERS[f];
    $('.info', ui).innerHTML = `<h3>${F.name}</h3><p class="sub">${F.species}. ${F.title}.</p><p class="pas"><b>${F.passive.name}.</b> ${F.passive.text}</p>`;
    $('.moves', ui).innerHTML = [['P', 'pow'], ...F.combos, ['U', 'ult']].map(([s, m]) => `<button class="mv" data-m="${m}">${seq(s, f)}<b>${F.moves[m].name}</b><span>${F.moves[m].text}</span></button>`).join('');
    ui.querySelectorAll('.mv').forEach((b) => b.addEventListener('click', () => onMove(b.dataset.m)));
    ui.querySelectorAll('.card').forEach((c, i) => c.setAttribute('aria-pressed', i === f));
  };
  show(`<section class="scr sel"><div class="hd"><button class="ico" data-a="back" aria-label="Back">${ICON.back}</button><h2>${mode === 'duel' ? 'Mortal Coil' : 'Battle Royale'}</h2></div><div class="info panel"></div><div class="moves"></div>
  <div class="cards">${FIGHTERS.map((F, i) => `<button class="card" aria-label="${F.name}" aria-pressed="${i === f}">${label(i)}${marks[F.id] ? `<em title="Gauntlet cleared">${flame}</em>` : ''}</button>`).join('')}
  <div class="go"><div class="skill" role="group" aria-label="Bot difficulty">${SK.map((s, i) => `<button data-s="${i}" aria-pressed="${i === skill}">${s}</button>`).join('')}</div><button class="btn gold" data-a="solo">Fight bots</button><button class="btn red" data-a="quick">Play online</button><button class="btn" data-a="room">Invite</button></div></div></section>`, { solo, quick, room, back });
  ui.querySelectorAll('.card').forEach((c, i) => c.addEventListener('click', () => { f = i; play('click'); onPick(i); draw(); }));
  ui.querySelectorAll('[data-s]').forEach((b) => b.addEventListener('click', () => { play('click'); onSkill(+b.dataset.s); ui.querySelectorAll('[data-s]').forEach((q) => q.setAttribute('aria-pressed', q === b)); })); void name; void onName; draw();
}

export function lobby(m, a, name) {
  const seats = Array.from({ length: m.cap }, (_, i) => (m.players[i] ? `<div class="seat">${bust(m.players[i].f)}${esc(m.players[i].name)}${i === m.you ? ' (you)' : ''}</div>` : `<div class="seat empty">${bust(i % 6)}Open</div>`)).join('');
  show(`<section class="scr mid"><div class="panel lob"><h2>${m.priv ? 'Your room' : 'Finding rivals'}</h2>${m.priv ? `<div class="code">${m.code}</div><button class="btn sm" data-a="share">Share the invite link</button>` : `<p id="wait"></p>`}<div class="seats">${seats}</div>
  <label>Your name<input id="nm" maxlength="12" autocomplete="off" value="${esc(name)}"></label>
  <div class="acts"><button class="btn" data-a="leave">Leave</button>${m.priv ? (m.host ? `<button class="btn red" data-a="start">${m.players.length > 1 ? 'Start the fight' : 'Start with bots'}</button>` : '<button class="btn" disabled>Waiting for the host</button>') : ''}</div></div></section>`, a);
  $('#nm', ui).addEventListener('change', (e) => a.name(e.target.value));
}
export function waking(s, back) { if (!$('#wk')) show(`<section class="scr mid"><div class="panel"><h2>Waking the server</h2><p id="wk"></p><div class="acts"><button class="btn gold" data-a="bots">Fight bots instead</button><button class="btn" data-a="back">Back</button></div></div></section>`, back); $('#wk').textContent = `It naps when nobody is playing and needs up to a minute. ${s} seconds so far.`; }
export function joinCode(a, code = '') { show(`<section class="scr mid"><div class="panel"><h2>Join a room</h2><label>Four letter code<input id="cd" maxlength="4" autocapitalize="characters" autocomplete="off" value="${esc(code)}" style="text-transform:uppercase;font-size:34px;letter-spacing:.2em"></label><div class="acts"><button class="btn" data-a="back">Back</button><button class="btn red" data-a="ok">Choose a snake</button></div></div></section>`, { back: a.back, ok: () => a.ok($('#cd').value.trim().toUpperCase()) }); }
export function help(back) {
  const d = [['B', ICON.bite, 'Bite', 'Fast and high. Two in a row chain. Ducking slips under it.'], ['T', ICON.tail, 'Tail', 'Slow, low and long. Jump over it.'], ['P', ICON.magmaw, 'Power', 'Your snake\'s own special. Refills after a few seconds.'], ['G', ICON.guard, 'Guard', 'Hold to block. Tap at the last moment to parry and stagger the rival.'], ['D', ICON.volta, 'Dash', 'Flick the stick while guarding. You cannot be hit for the first part.'], ['U', ICON.khepra, 'Ultimate', 'Fills as you fight. When the button glows, let it go.']];
  show(`<section class="scr mid help"><div class="panel"><h2>How to fight</h2><dl>${d.map(([k, i, n, t]) => `<div><dt><i style="background:${{ B: '#d63a1e', T: '#1c7a6c', P: '#c77c00', G: '#33506b', D: '#1d1410', U: '#1d1410' }[k]}">${i}</i>${n}</dt><dd>${t}</dd></div>`).join('')}</dl>
  <p><b>Combos.</b> Tap three buttons in order, such as Bite, Bite, Tail. The list beside the buttons lights up as you go. Each snake has three.</p><p><b>Mortal Coil.</b> Push the stick up to jump and down to duck. Win two rounds, then tap Power while the rival is swaying.</p><p><b>Battle Royale.</b> The stick moves you anywhere and attacks aim themselves. Eat eggs to heal and grow, and stay inside the ring.</p><p><b>Keyboard.</b> WASD to move, J bite, K tail, L power, I or Shift guard, Space ultimate.</p><button class="btn red" data-a="back">Got it</button></div></section>`, { back });
}
export function result(o, acts) {
  show(`<section class="scr mid res"><div class="panel"><div class="big">${bust(o.f)}</div><h2>${o.title}</h2><p>${esc(o.text)}</p>${o.rungs ? `<div class="rungs">${o.rungs.list.map((f, i) => `<span class="${i < o.rungs.at ? 'done' : i === o.rungs.at ? 'next' : ''}">${bust(f)}</span>`).join('')}</div>` : ''}<div class="nums">${o.nums.map(([n, t]) => `<div><b>${n}</b>${t}</div>`).join('')}</div><div class="acts">${o.btns.map(([a, t, c]) => `<button class="btn ${c || ''}" data-a="${a}">${t}</button>`).join('')}</div></div></section>`, acts);
}

// --- in-match HUD ---------------------------------------------------------
const cache = new Map(); const set = (el, k, v, f) => { const q = el.id ? `#${el.id}` : (el._k ||= Math.random()); const key = `${q}|${k}`; if (cache.get(key) !== v) { cache.set(key, v); f(el, v); } };
const side = (p, r) => `<div class="side ${r ? 'r' : ''}"><div class="bust">${bust(p.f, r)}</div><div><div class="nm"><span>${esc(p.name)}</span><span class="wins"></span></div><div class="match"><div class="char"></div><div class="lag"></div><div class="stick"></div><div class="fl">${flame}</div></div><div class="fuse"><i></i></div><div class="pips"></div></div></div>`;
export function hudInit(S, me, input) {
  cache.clear(); const ry = S.mode === 'royale', p = S.players[me], F = FIGHTERS[p.f]; $('#hud').hidden = false; $('#hud').classList.remove('cine'); $('#hud').classList.toggle('ry', ry); $('#map').hidden = !ry; $('#feed').innerHTML = ''; $('#link').textContent = ''; $('#call').innerHTML = ''; $('#hits').className = '';
  $('#top').className = ry ? 'ry' : ''; $('#top').innerHTML = ry ? `${side(p)}<div class="clock"><span id="lv"></span><small>alive</small><span id="tm"></span><small id="tl">ring</small></div>` : `${side(S.players[me ? 0 : 0], false)}<div class="clock"><span id="tm">60</span><small id="tl">Round 1</small></div>${side(S.players[1], true)}`;
  $('#strings').innerHTML = F.combos.map(([s, m]) => `<div class="str" data-s="${s}" data-m="${m}"><span>${F.moves[m].name}</span>${seq(s, p.f)}</div>`).join('');
  $('#pad').querySelector('[data-b="4"] svg').outerHTML = ICON[F.id]; void input;
  $('#tags').innerHTML = ry ? S.players.map((q, i) => `<div class="tag ${i === me ? 'me' : ''}">${esc(q.name)}<i><b></b></i></div>`).join('') : '';
}
export function padInit() { $('#pad').innerHTML = `<button class="k" data-b="1">${ICON.bite}<span>Bite</span></button><button class="k" data-b="2">${ICON.tail}<span>Tail</span></button><button class="k" data-b="4">${ICON.khepra}<span>Power</span></button><button class="k" data-b="8">${ICON.guard}<span>Guard</span></button><button class="k" data-b="16">${ICON.volta}<span>Ultimate</span></button>`; $('#quit').innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 4L20 20M20 4L4 20" stroke="currentColor" stroke-width="4.500" stroke-linecap="round"/></svg>'; }
export function hudOff() { $('#hud').hidden = true; $('#tags').innerHTML = ''; $('#call').innerHTML = ''; }

export function hud(S, me) {
  const ry = S.mode === 'royale', P = S.players[me]; if (!P) return; const el = document.querySelectorAll('#top .side'); const who = ry ? [P] : S.players;
  who.forEach((p, i) => {
    const e = el[i]; if (!e) return; const h = Math.max(0, p.hp / p.mhp) * 100, q = (s) => (e[`$${s}`] ||= $(s, e));
    set(q('.stick'), 'w', Math.round(h * 2) / 2, (x, v) => { x.style.width = `${v}%`; q('.lag').style.width = `${v}%`; q('.fl').style.left = `${v}%`; q('.match').classList.toggle('low', v < 28); q('.fl').hidden = v <= 0; });
    set(q('.fuse'), 'w', Math.floor(p.me), (x, v) => { x.firstChild.style.width = `${v}%`; x.classList.toggle('full', v >= 100); });
    if (!ry) set(q('.wins'), 'n', i ? S.w1 : S.w0, (x, v) => { x.innerHTML = [0, 1].map((k) => `<i class="${k < v ? 'on' : ''}"></i>`).join(''); });
    const s = []; if (ry) s.push(`Level ${p.lvl}`); if (p.venom) s.push(`Venom ${p.venom}`); if (p.burn > 0) s.push('Burning'); if (p.chill) s.push(`Chill ${Math.min(3, p.chill)}`); if (p.f === 1) s.push(p.res >= 100 ? 'Stoked!' : `Heat ${Math.floor(p.res / 10) * 10}`); if (p.f === 2) s.push(p.res >= 100 ? 'Charged!' : `Static ${Math.floor(p.res / 10) * 10}`); if (p.f === 5) s.push(p.res >= 100 ? 'Rattle ready!' : `Rattle ${Math.floor(p.res / 10) * 10}`); if (p.veil > 0) s.push('Veiled'); if (p.rage > 0) s.push('Rage'); if (p.haste > 0) s.push('Haste'); if (p.shield > 0) s.push('Shield');
    set(q('.pips'), 'h', s.join('|'), (x) => { x.innerHTML = s.map((t) => `<span>${t}</span>`).join(''); });
  });
  if (ry) { set($('#lv'), 't', S.left, (x, v) => { x.textContent = v; }); const cl = S.ringM > 0; set($('#tm'), 't', Math.ceil((cl ? S.ringM : S.ringC) / 30), (x, v) => { x.textContent = v > 900 ? 0 : v; }); set($('#tl'), 't', cl ? 'closing' : 'to ring', (x, v) => { x.textContent = v; }); map(S, me); } else { set($('#tm'), 't', Math.ceil(S.time / 30), (x, v) => { x.textContent = v; }); set($('#tl'), 't', S.round, (x, v) => { x.textContent = `Round ${v}`; }); }
  const F = FIGHTERS[P.f], b4 = $('#pad [data-b="4"]'), bu = $('#pad [data-b="16"]'); set(b4, 'cd', Math.round((P.cd / F.moves.pow.cd) * 50) * 2, (x, v) => x.style.setProperty('--cd', v)); set(bu, 'cd', Math.floor(P.me), (x, v) => { x.style.setProperty('--cd', v); x.classList.toggle('rdy', v >= 100); });
  document.querySelectorAll('#strings .str').forEach((e) => { const s = e.dataset.s, fire = P.mk === e.dataset.m; let n = 0; for (let k = 1; k < 3; k++) if (P.hist.endsWith(s.slice(0, k))) n = k; if (fire) n = 3; set(e, 'n', `${n}${fire}`, () => { e.classList.toggle('hot', n > 0); e.classList.toggle('fire', fire); [...e.querySelectorAll('.seq i')].forEach((x, k) => x.classList.toggle('on', k < n)); }); });
}
function map(S, me) { const c = $('#map'), g = c.getContext('2d'), k = 78 / 39; g.clearRect(0, 0, 168, 168); g.save(); g.translate(84, 84); g.beginPath(); g.arc(0, 0, 80, 0, 7); g.fillStyle = '#5d8f3c'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#1d1410'; g.stroke(); g.clip(); g.beginPath(); g.arc(S.ringX * k, S.ringZ * k, S.ringR * k, 0, 7); g.fillStyle = '#f3e3bd'; g.fill(); g.beginPath(); g.arc((S.ringM > 0 ? S.ringTX : S.ringX) * k, (S.ringM > 0 ? S.ringTZ : S.ringZ) * k, (S.ringM > 0 ? S.ringT : S.ringR) * k, 0, 7); g.lineWidth = 3; g.setLineDash([7, 6]); g.stroke(); g.setLineDash([]); S.players.forEach((p, i) => { if (p.s === 'dead' || p.s === 'gone' || (p.veil > 0 && i !== me)) return; g.beginPath(); g.arc(p.x * k, p.z * k, i === me ? 9 : 6, 0, 7); g.fillStyle = i === me ? '#1187b8' : '#d63a1e'; g.fill(); if (i === me) { g.lineWidth = 3; g.stroke(); } }); g.restore(); }
let ct; export function call(big, small = '', cls = '', ms = 900) { const c = $('#call'); c.innerHTML = `${cls.includes('cine') ? '<div class="bar" style="top:0"></div><div class="bar" style="bottom:0"></div>' : ''}${big ? `<div class="w ${cls}">${esc(big)}</div>` : ''}${small ? `<div class="s">${esc(small)}</div>` : ''}`; clearTimeout(ct); if (ms) ct = setTimeout(() => { c.innerHTML = ''; }, ms); }
export function feed(t) { const f = $('#feed'), p = document.createElement('p'); p.textContent = t; f.append(p); while (f.children.length > 4) f.firstChild.remove(); setTimeout(() => p.remove(), 4500); }
let ht; export function hits(n, note, right) { if (n === 1 && note === 'hits') return; const h = $('#hits'); h.className = right ? 'r' : ''; h.firstElementChild.textContent = n > 1 ? n : ''; h.lastElementChild.textContent = note || 'hits'; void h.offsetWidth; h.classList.add('on'); clearTimeout(ht); ht = setTimeout(() => h.classList.remove('on'), 900); }
