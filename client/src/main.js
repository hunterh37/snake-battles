import './style.css';
import { World } from './render/world.js';
import { Fx } from './render/fx.js';
import { loadModel } from './render/snake.js';
import { FIGHTERS } from '../../sim/fighters.js';
import { Match, Preview, ord } from './match.js';
import { Net } from './net.js';
import { Input } from './input.js';
import * as ui from './ui.js';
import { unlock, setSound, soundOn, play } from './audio.js';

const { $ } = ui, LS = localStorage, W = new World($('#gl')), fx = new Fx(W), net = new Net(); ui.padInit(); const input = new Input($('#hud'));
const st = { mode: 'duel', f: +(LS.getItem('sb-f') ?? Math.floor(Math.random() * 6)) || 0, skill: +(LS.getItem('sb-k') ?? 0), name: LS.getItem('sb-name') || '', marks: JSON.parse(LS.getItem('sb-marks') || '{}'), join: '', run: null };
if (!st.name) { st.name = `${['Swift', 'Sly', 'Bold', 'Odd', 'Lucky', 'Grim'][Math.floor(Math.random() * 6)]}${10 + Math.floor(Math.random() * 90)}`; LS.setItem('sb-name', st.name); }
let cur = null, where = 'home'; const swap = (n) => { cur?.dispose(); cur = n; if (!n) return; };
const pick = (n, not) => { const a = [0, 1, 2, 3, 4, 5].filter((i) => !not.includes(i)); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); };
const NAMES = ['Asp', 'Hex', 'Sable', 'Coil', 'Bramble', 'Fang', 'Ripple', 'Cinder', 'Mossy', 'Slink', 'Adder', 'Quill'];

function attract() { const [a, b] = pick(2, []); swap(new Match(W, fx, { mode: 'duel', attract: 1, seed: Date.now() | 0, players: [{ f: a, bot: 1, skill: 0.75 }, { f: b, bot: 1, skill: 0.75 }], onEnd: () => where === 'home' && attract() })); }
function home() { where = 'home'; net.quit = true; if (net.ws) net.leave(); history.replaceState(null, '', location.pathname); ui.hudOff(); st.join = ''; if (!cur?.attract) attract(); ui.home({ duel: () => select('duel'), royale: () => select('royale'), join: () => ui.joinCode({ back: home, ok: (c) => { if (!/^[A-Z]{4}$/.test(c)) return ui.toast('Codes are four letters'); st.join = c; select('duel'); } }), help: () => ui.help(home), sound: soundOn, toggle: () => { setSound(!soundOn()); unlock(); } }); }
function select(mode) {
  where = 'select'; st.mode = mode; ui.hudOff(); if (!(cur instanceof Preview)) swap(new Preview(W, fx, st.f)); net.wake(); FIGHTERS.forEach((F) => loadModel(F.id, mode === 'royale').catch(() => {}));
  ui.select({ mode, f: st.f, skill: st.skill, marks: st.marks, onPick: (f) => { st.f = f; LS.setItem('sb-f', f); cur.set(f); play('hiss'); }, onSkill: (k) => { st.skill = k; LS.setItem('sb-k', k); }, onMove: (m) => cur.move?.(m), back: home,
    solo: () => (mode === 'duel' ? gauntlet() : soloRoyale()), quick: () => online({ t: st.join ? 'join' : 'quick', code: st.join, mode }), room: () => online({ t: 'create', mode }) });
  if (st.join) { $('[data-a="quick"]').textContent = `Join ${st.join}`; $('[data-a="room"]').hidden = $('[data-a="solo"]').hidden = $('.skill').hidden = true; $('.sel .hd h2').textContent = 'Pick your snake'; }
}

// --- offline ---
const base = () => [0.12, 0.45, 0.8][st.skill];
function gauntlet() { st.run = { f: st.f, list: pick(5, [st.f]), at: 0, dmg: 0 }; soloDuel(); }
function soloDuel() { const r = st.run; where = 'solo'; ui.clear(); swap(new Match(W, fx, { mode: 'duel', me: 0, input, seed: Date.now() | 0, players: [{ f: r.f, name: st.name }, { f: r.list[r.at], name: FIGHTERS[r.list[r.at]].name, bot: 1, skill: Math.min(1, base() + r.at * 0.06) }], onEnd: soloDone })); }
function soloDone(S) {
  const r = st.run, won = S.win === 0, foe = FIGHTERS[r.list[r.at]]; r.dmg += S.players[0].dealt; if (won) r.at++; const all = r.at >= 5; if (all) { st.marks[FIGHTERS[r.f].id] = 1; LS.setItem('sb-marks', JSON.stringify(st.marks)); } ui.hudOff();
  ui.result({ f: won ? r.f : r.list[r.at], title: all ? 'Pit champion' : won ? 'You win' : 'Bitten', text: all ? `${FIGHTERS[r.f].name} has beaten all five rivals and earned a flame.` : won ? `Next up: ${FIGHTERS[r.list[r.at]].name}, ${FIGHTERS[r.list[r.at]].title}.` : `${foe.name} took it. Same rival, fresh start.`, rungs: { list: r.list, at: r.at }, nums: [[Math.round(S.players[0].dealt), 'damage dealt'], [Math.round(S.players[0].taken), 'damage taken'], [`${r.at}/5`, 'rivals beaten']], btns: [['menu', 'Change snake'], ['go', all ? 'Run it again' : won ? 'Next rival' : 'Try again', 'red']] }, { menu: () => select('duel'), go: () => (all ? gauntlet() : soloDuel()) });
}
function soloRoyale() { where = 'solo'; ui.clear(); const players = [{ f: st.f, name: st.name }]; for (let i = 1; i < 10; i++) players.push({ f: (st.f + i) % 6, name: NAMES[(i * 5 + (Date.now() % 12)) % 12], bot: 1, skill: Math.max(0, Math.min(1, base() + (Math.random() - 0.5) * 0.3)) }); const m = new Match(W, fx, { mode: 'royale', me: 0, input, seed: Date.now() | 0, players, onEnd: (S) => royaleDone(S, { menu: () => select('royale'), go: soloRoyale }) }); m.onOut = () => setTimeout(() => { if (cur === m && !m.done) royaleDone(m.S, { menu: () => select('royale'), go: soloRoyale }); }, 2600); swap(m); }
function royaleDone(S, acts, onlineM) { const me = S.players[cur.me], w = me.place === 1; if ($('.res')) return; ui.hudOff(); ui.result({ f: me.f, title: w ? 'Last snake alive' : `${ord(me.place)} place`, text: w ? 'Nine rivals down. The pit is yours.' : S.win >= 0 ? `${S.players[S.win].name} outlasted everyone.` : 'The fight goes on without you.', nums: [[me.kills, 'knockouts'], [`${me.lvl}`, 'level'], [Math.round(me.dealt), 'damage']], btns: [['menu', onlineM ? 'Leave' : 'Change snake'], ['go', onlineM ? 'Rematch' : 'Go again', 'red']] }, acts); }

// --- online ---
async function online(req) {
  where = 'lobby'; st.req = req; try { await net.connect(); } catch { if (where === 'lobby') { ui.toast('Could not reach the server. Bots are ready when you are.', 4500); select(st.mode); } return; } if (where === 'lobby') net.send({ ...req, name: st.name, f: st.f });
}
const quitLobby = () => { net.quit = true; net.leave(); st.join = ''; select(st.mode); };
let wt; net.on('waking', (s) => { if (where === 'lobby') ui.waking(s, { back: quitLobby, bots: () => { net.quit = true; st.mode === 'duel' ? gauntlet() : soloRoyale(); } }); })
  .on('room', (m) => { if (where !== 'lobby' && where !== 'online') return; where = 'lobby'; st.mode = m.mode; st.room = m; if (m.priv) history.replaceState(null, '', `?room=${m.code}`); ui.hudOff(); if (!(cur instanceof Preview)) swap(new Preview(W, fx, st.f)); ui.lobby(m, { leave: quitLobby, start: () => net.send({ t: 'start' }), name: (v) => { st.name = v.trim().slice(0, 12) || st.name; LS.setItem('sb-name', st.name); net.send({ t: 'name', name: st.name }); }, share }, st.name); clearInterval(wt); const t0 = Date.now(), el = $('#wait'); if (el) { const f = () => { const s = Math.max(0, Math.ceil((m.wait - Date.now() + t0) / 1000)); if (el.isConnected) el.textContent = `${m.mode === 'duel' ? 'If nobody shows up, a bot takes the seat' : 'Bots fill the open seats'} in ${s} seconds.`; else clearInterval(wt); }; f(); wt = setInterval(f, 250); } })
  .on('go', (m) => { if (where !== 'lobby' && where !== 'online') { net.leave(); return; } where = 'online'; st.mode = m.mode; ui.clear(); st.final = null; const M = new Match(W, fx, { mode: m.mode, me: m.you, input, net, seed: m.seed, st: m.st, players: m.players, onEnd: (S) => onlineDone(S) }); swap(M); if (m.resumed) ui.toast('Back in the fight'); })
  .on('s', (m) => { if (cur?.net) { cur.snap(m); } })
  .on('pong', () => { const e = $('#link'); if (cur?.net) e.textContent = `${Math.round(net.ping)} ms`; })
  .on('drop', (m) => cur?.net && ui.feed(`${cur.names[m.i].name} dropped, a bot is holding the seat`)).on('left', (m) => cur?.net && ui.feed(`${cur.names[m.i].name} left, a bot took over`)).on('back', (m) => cur?.net && ui.feed(`${cur.names[m.i].name} is back`))
  .on('again', (m) => { const b = $('.res [data-a="go"]'); if (b) b.textContent = `Rematch ${m.n}/${m.of}`; }).on('err', (m) => { ui.toast(m.m, 4500); st.join = ''; if (where === 'lobby' || where === 'online') select(st.mode); })
  .on('closed', () => { if (where !== 'home') { ui.toast('The room closed'); select(st.mode); } }).on('dropped', () => ui.toast('Connection lost. Reconnecting', 6000)).on('lost', () => { if (where === 'lobby' || where === 'online') { ui.toast('Connection lost', 4000); select(st.mode); } });
function onlineDone(S) { const acts = { menu: () => { net.leave(); st.join = ''; select(st.mode); }, go: (b) => { net.send({ t: 'again', f: st.f }); b.disabled = true; } }; if (S.mode === 'royale') return royaleDone(S, acts, 1); const i = cur.me, won = S.win === i, foe = cur.names[1 - i]; ui.hudOff(); ui.result({ f: S.players[S.win]?.f ?? st.f, title: won ? 'You win' : 'Bitten', text: won ? `${foe.name}'s ${FIGHTERS[foe.f].name} is out cold.` : `${foe.name}'s ${FIGHTERS[foe.f].name} took it.`, nums: [[Math.round(S.players[i].dealt), 'damage dealt'], [Math.round(S.players[i].taken), 'damage taken'], [`${i ? S.w1 : S.w0} to ${i ? S.w0 : S.w1}`, 'rounds']], btns: [['menu', 'Leave'], ['go', 'Rematch', 'red']] }, acts); }
async function share() { const u = `${location.origin}${location.pathname}?room=${st.room.code}`; try { if (navigator.share && W.mobile) await navigator.share({ title: 'Snake Battles', text: `Fight me in Snake Battles. Room ${st.room.code}`, url: u }); else { await navigator.clipboard.writeText(u); ui.toast('Invite link copied'); } } catch (e) { if (e.name !== 'AbortError') ui.toast(u, 8000); } }

let qa = 0; $('#quit').addEventListener('click', () => { if (Date.now() - qa > 2500) { qa = Date.now(); ui.toast('Tap the cross again to leave the match', 2400); return; } if (cur?.net) net.leave(); st.join = ''; select(st.mode); });
for (const e of ['pointerdown', 'keydown']) addEventListener(e, unlock, { passive: true }); document.addEventListener('gesturestart', (e) => e.preventDefault()); document.addEventListener('dblclick', (e) => e.preventDefault());

let last = performance.now(); function frame(n) { requestAnimationFrame(frame); const dt = Math.min(0.25, (n - last) / 1000); last = n; if (!cur) return; cur.update(dt); W.render(Math.min(dt, 0.05), cur.time, cur.focus); }
const code = new URLSearchParams(location.search).get('room'); if (code && /^[A-Za-z]{4}$/.test(code)) { st.join = code.toUpperCase(); select('duel'); } else home();
requestAnimationFrame(frame); Promise.race([cur.ready || cur.v.loading, new Promise((r) => setTimeout(r, 6000))]).then(() => document.fonts.ready).then(() => $('#boot').classList.add('off'));
window.__sb = { get m() { return cur; }, get where() { return where; }, W, net, st };
