// Snake Battles match server: authoritative 30 Hz simulation over WebSocket.
import http from 'node:http';
import { randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { WebSocketServer } from 'ws';
import { createState, step, pack, TICK, MAX_ROYALE } from '../sim/sim.js';
import { FIGHTERS } from '../sim/fighters.js';
import { Bot } from '../sim/bot.js';

const BOTS = ['Asp', 'Hex', 'Sable', 'Coil', 'Bramble', 'Fang', 'Ripple', 'Cinder', 'Mossy', 'Slink', 'Adder', 'Quill'];
const CAP = { duel: 2, royale: MAX_ROYALE }, HOLD = 25000;

export function createServer({ duelWait = 15000, royaleWait = 12000, log = () => {} } = {}) {
  const rooms = new Map(); let online = 0, played = 0;
  const srv = http.createServer((q, r) => {
    r.setHeader('Access-Control-Allow-Origin', '*'); r.setHeader('Content-Type', 'application/json'); r.setHeader('Cache-Control', 'no-store');
    if (q.url.startsWith('/healthz') || q.url === '/') { r.end(JSON.stringify({ ok: true, name: 'snake-battles', online, rooms: rooms.size, played })); return; }
    r.statusCode = 404; r.end('{"ok":false}');
  });
  const wss = new WebSocketServer({ server: srv, maxPayload: 2048, perMessageDeflate: false });
  const send = (c, o) => { if (c.ws && c.ws.readyState === 1) c.ws.send(typeof o === 'string' ? o : JSON.stringify(o)); };
  const cleanName = (n) => String(n ?? '').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 12) || 'Snake';
  const cleanF = (f) => (Number.isInteger(f) && f >= 0 && f < FIGHTERS.length ? f : 0);
  const code = () => { const A = 'BCDFGHJKLMNPQRSTVWXZ'; let c; do { c = Array.from(randomBytes(4), (b) => A[b % A.length]).join(''); } while (rooms.has(c)); return c; };

  function lobby(R) {
    const players = R.c.map((c) => ({ name: c.name, f: c.f }));
    R.c.forEach((c, i) => send(c, { t: 'room', code: R.code, mode: R.mode, priv: R.priv, you: i, host: i === 0, cap: CAP[R.mode], players, wait: R.at ? Math.max(0, R.at - Date.now()) : -1 }));
  }
  function open(mode, priv) { const R = { code: code(), mode, priv, c: [], S: null, at: 0, tm: 0, iv: null, ev: [], again: new Set(), made: Date.now() }; rooms.set(R.code, R); return R; }
  function join(R, c) {
    leave(c); c.room = R; R.c.push(c); c.q = []; c.ack = 0; c.last = { x: 0, z: 0, b: 0 };
    if (!R.priv) {
      if (R.c.length >= CAP[R.mode]) { R.at = Date.now() + 600; clearTimeout(R.tm); R.tm = setTimeout(() => start(R), 600); } else if (!R.at) { const w = R.mode === 'duel' ? duelWait : royaleWait; R.at = Date.now() + w; R.tm = setTimeout(() => start(R), w); }
    }
    lobby(R);
  }
  function start(R) {
    clearTimeout(R.tm); clearInterval(R.iv); R.at = 0; if (!R.c.length) { rooms.delete(R.code); return; }
    R.again.clear(); R.ev = []; played++;
    const used = R.c.map((c) => c.f), P = R.c.map((c, i) => { c.i = i; c.q = []; c.ack = 0; c.last = { x: 0, z: 0, b: 0 }; return { f: c.f, name: c.name, bot: false }; });
    while (P.length < CAP[R.mode]) { let f = Math.floor(Math.random() * 6); if (P.length < 6) while (used.includes(f)) f = (f + 1) % 6; used.push(f); P.push({ f, name: BOTS[(P.length * 5 + played) % BOTS.length], bot: true }); }
    const seed = (Math.random() * 2 ** 31) | 0; R.S = createState({ mode: R.mode, seed, players: P }); R.bots = P.map((p, i) => new Bot(i, p.bot ? 0.35 + Math.random() * 0.35 : 0.5)); R.over = 0;
    const st = pack(R.S); R.c.forEach((c) => { send(c, { t: 'go', mode: R.mode, seed, you: c.i, token: c.token, code: R.code, priv: R.priv, players: P, st }); }); log('start', R.code, R.mode, R.c.length);
    let next = Date.now(); R.iv = setInterval(() => { const now = Date.now(); if (now - next > 500) next = now - 100; while (next <= now) { next += 1000 / TICK; tick(R); if (!R.S) return; } }, 12);
  }
  function tick(R) {
    const S = R.S, ins = S.players.map(() => null);
    for (const c of R.c) {
      if (!c.ws) continue; let m = c.q.shift();
      if (m) { let b = m.b; while (c.q.length > 2) { m = c.q.shift(); b |= m.b; } c.ack = m.s; c.last = { x: m.x, z: m.z, b: m.b }; ins[c.i] = { x: m.x, z: m.z, b }; c.idle = 0; } else { c.idle = (c.idle || 0) + 1; ins[c.i] = c.idle > 20 ? { x: 0, z: 0, b: 0 } : c.last; }
    }
    S.players.forEach((p, i) => { if (!ins[i]) ins[i] = { ...R.bots[i].think(S) }; });
    step(S, ins); for (const e of S.events) R.ev.push(e);
    const every = S.mode === 'duel' ? 1 : 2, hot = S.events.some((e) => e.k === 'phase');
    if (S.tick % every === 0 || hot) {
      const items = S.mode === 'royale' && (S.tick % 30 < 2 || R.ev.some((e) => e.k === 'item' || e.k === 'elim')); const body = `"st":${JSON.stringify(pack(S, items))},"ev":${JSON.stringify(R.ev)},"in":${JSON.stringify(ins.map((i) => [+(i.x || 0).toFixed(2), +(i.z || 0).toFixed(2), i.b]))}}`; R.ev = [];
      for (const c of R.c) if (c.ws && c.ws.bufferedAmount < 60000) send(c, `{"t":"s","a":${c.ack},${body}`);
    }
    if (S.phase === 'over' && ++R.over > TICK * 2.5) { clearInterval(R.iv); R.S = null; R.c = R.c.filter((c) => c.ws); R.c.forEach((c) => send(c, { t: 'end' })); if (!R.c.length) rooms.delete(R.code); else { for (const c of R.again) if (!R.c.includes(c)) R.again.delete(c); R.tm = setTimeout(() => close(R), 90000); again(R); } }
  }
  function close(R) { clearInterval(R.iv); clearTimeout(R.tm); R.c.forEach((c) => { send(c, { t: 'closed' }); c.room = null; }); rooms.delete(R.code); }
  function leave(c) {
    const R = c.room; if (!R) return; c.room = null;
    if (R.S) { c.gone = 1; const i = c.i; R.c = R.c.filter((o) => o !== c); R.c.forEach((o) => send(o, { t: 'left', i })); if (!R.c.some((o) => o.ws || o.holdT)) { clearInterval(R.iv); rooms.delete(R.code); } return; }
    R.c = R.c.filter((o) => o !== c); R.again.delete(c); if (!R.c.length) { clearTimeout(R.tm); clearInterval(R.iv); rooms.delete(R.code); } else { if (R.played2) again(R); lobby(R); }
  }
  function again(R) { if (!R.S && R.c.length && R.c.every((c) => R.again.has(c))) { clearTimeout(R.tm); R.played2 = 0; start(R); } }

  const handlers = {
    quick(c, m) { const mode = m.mode === 'royale' ? 'royale' : 'duel'; let R = [...rooms.values()].find((r) => !r.priv && r.mode === mode && !r.S && r.at && r.c.length < CAP[mode]); if (!R) { if (rooms.size >= 60) return send(c, { t: 'err', m: 'Every arena is full right now. Try again in a minute.' }); R = open(mode, false); } join(R, c); },
    create(c, m) { if (rooms.size >= 60) return send(c, { t: 'err', m: 'Every arena is full right now. Try again in a minute.' }); join(open(m.mode === 'royale' ? 'royale' : 'duel', true), c); },
    join(c, m) { const R = rooms.get(String(m.code || '').toUpperCase()); if (!R) return send(c, { t: 'err', m: 'No room with that code. Check it and try again.' }); if (R.S) return send(c, { t: 'err', m: 'That room is mid-fight. Try again when the match ends.' }); if (R.c.length >= CAP[R.mode]) return send(c, { t: 'err', m: 'That room is full.' }); if (R.c.includes(c)) return; join(R, c); },
    start(c) { const R = c.room; if (R && !R.S && R.priv && R.c[0] === c) start(R); },
    again(c) { const R = c.room; if (!R || (R.S && R.S.phase !== 'over')) return; R.again.add(c); R.played2 = 1; R.c.forEach((o) => send(o, { t: 'again', n: R.again.size, of: R.c.length })); again(R); },
    leave(c) { leave(c); },
    i(c, m) { if (!c.room?.S || c.q.length > 30) return; const n = (v) => (Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0); if (!Number.isInteger(m.s) || m.s <= c.ack) return; c.q.push({ s: m.s, x: n(m.x), z: n(m.z), b: (m.b | 0) & 31 }); },
    resume(c, m) {
      for (const R of rooms.values()) { const o = R.c.find((q) => q.token === m.token && !q.ws); if (!o || !R.S) continue; clearTimeout(o.holdT); o.holdT = null; o.ws = c.ws; o.q = []; o.ack = 0; o.ws.client = o; c.ws = null; send(o, { t: 'go', mode: R.mode, you: o.i, token: o.token, code: R.code, priv: R.priv, resumed: 1, players: R.S.players.map((p) => ({ f: p.f, name: p.name, bot: p.bot })), st: pack(R.S) }); R.c.forEach((q) => q !== o && send(q, { t: 'back', i: o.i })); return; }
      send(c, { t: 'err', m: 'That match has already finished.' });
    },
  };

  wss.on('connection', (ws) => {
    if (online >= 200) { ws.close(1013); return; } online++;
    ws.client = { ws, name: 'Snake', f: 0, room: null, token: randomBytes(12).toString('hex'), q: [], ack: 0 }; ws.alive = true; let budget = 120, bt = Date.now();
    ws.on('pong', () => { ws.alive = true; });
    ws.on('message', (d, bin) => {
      const now = Date.now(); budget = Math.min(120, budget + (now - bt) * 0.07); bt = now; if (bin || --budget < 0) return;
      let m; try { m = JSON.parse(d); } catch { return; } if (!m || typeof m !== 'object') return; const c = ws.client;
      if (m.t === 'ping') return void ws.send(JSON.stringify({ t: 'pong', c: m.c, online }));
      if (m.name !== undefined) c.name = cleanName(m.name); if (m.f !== undefined) c.f = cleanF(m.f);
      if (Object.hasOwn(handlers, m.t)) handlers[m.t](c, m);
    });
    ws.on('close', () => {
      online--; const c = ws.client; if (!c || c.ws !== ws) return; c.ws = null; const R = c.room; if (!R) return;
      if (R.S) { R.c.forEach((o) => send(o, { t: 'drop', i: c.i })); c.holdT = setTimeout(() => { c.holdT = null; leave(c); }, HOLD); } else leave(c);
    });
    ws.on('error', () => {});
  });
  const hb = setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); } for (const R of rooms.values()) if (!R.S && Date.now() - R.made > 20 * 60000 && !R.at) close(R); }, 15000);
  srv.on('close', () => { clearInterval(hb); for (const R of rooms.values()) { clearInterval(R.iv); clearTimeout(R.tm); } });
  return { srv, wss, rooms };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = process.env.PORT || 8787; const { srv, wss } = createServer({ log: console.log }); srv.listen(port, '0.0.0.0', () => console.log('snake-battles server on', port));
  process.on('SIGTERM', () => { for (const w of wss.clients) w.close(1012); srv.close(() => process.exit(0)); setTimeout(() => process.exit(0), 3000).unref(); });
}
