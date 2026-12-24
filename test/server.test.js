import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { createServer } from '../server/index.js';

const url = process.env.SB_URL; let base = url, S;
test.before(async () => { if (url) return; S = createServer({ duelWait: 500, royaleWait: 500 }); await new Promise((r) => S.srv.listen(0, r)); base = `ws://127.0.0.1:${S.srv.address().port}`; });
test.after(() => { if (S) { for (const w of S.wss.clients) w.terminate(); S.srv.close(); } });

class C { constructor() { this.log = []; this.w = []; this.ws = new WebSocket(base); this.ws.on('message', (d) => { const m = JSON.parse(d); this.log.push(m); if (m.t === 's') this.s = m; this.w = this.w.filter((f) => !f(m)); }); this.seq = 0; } open() { return new Promise((r, j) => { this.ws.once('open', r); this.ws.once('error', j); }); } send(o) { this.ws.send(JSON.stringify(o)); } want(f, ms = 20000, l = '') { const old = this.log.find(f); if (old) return Promise.resolve(old); return new Promise((r, j) => { const t = setTimeout(() => j(new Error('timeout ' + l)), ms); this.w.push((m) => { if (f(m)) { clearTimeout(t); r(m); return true; } return false; }); }); } input(b, x = 0, z = 0) { this.send({ t: 'i', s: ++this.seq, x, z, b }); } }
const pair = async (mode) => { const a = new C(), b = new C(); await Promise.all([a.open(), b.open()]); a.send({ t: 'create', mode, name: 'Ann', f: 0 }); const r = await a.want((m) => m.t === 'room'); b.send({ t: 'join', code: r.code, name: 'Bo<b>', f: 4 }); await a.want((m) => m.t === 'room' && m.players.length === 2); a.send({ t: 'start' }); const [ga, gb] = await Promise.all([a.want((m) => m.t === 'go'), b.want((m) => m.t === 'go')]); return { a, b, ga, gb, code: r.code }; };

test('two players share one authoritative duel and inputs land', { concurrency: true }, async () => {
  const { a, b, ga, gb } = await pair('duel'); assert.equal(ga.you, 0); assert.equal(gb.you, 1); assert.deepEqual(ga.st, gb.st); assert.equal(ga.players[1].name, 'Bob'); assert.equal(ga.players[1].f, 4);
  let k = 0; const iv = setInterval(() => { k++; a.input(k % 8 === 0 ? 1 : 0, 1); b.input(0, -1); }, 33);
  try { const hit = await a.want((m) => m.t === 's' && m.ev.some((e) => e.k === 'hit' && e.a === 0), 20000, 'hit'); await b.want((m) => m.t === 's' && m.st[0][1] === hit.st[0][1], 3000, 'same tick'); const same = b.log.find((m) => m.t === 's' && m.st[0][1] === hit.st[0][1]); assert.deepEqual(same.st, hit.st); assert.ok(a.s.a > 50, 'inputs acknowledged'); } finally { clearInterval(iv); a.ws.close(); b.ws.close(); }
});
test('dropping mid-match hands over to a bot and resume works', { concurrency: true }, async () => {
  const { a, b, gb } = await pair('duel'); b.ws.terminate(); await a.want((m) => m.t === 'drop' && m.i === 1);
  const c = new C(); await c.open(); c.send({ t: 'resume', token: gb.token }); const g = await c.want((m) => m.t === 'go'); assert.equal(g.you, 1); assert.ok(g.resumed); await a.want((m) => m.t === 'back'); await c.want((m) => m.t === 's'); a.ws.close(); c.ws.close();
});
test('quick match fills empty seats with bots', { concurrency: true }, async () => {
  const a = new C(); await a.open(); a.send({ t: 'quick', mode: 'royale', name: 'Solo', f: 2 }); const g = await a.want((m) => m.t === 'go', 25000); assert.equal(g.players.length, 10); assert.equal(g.players.filter((p) => p.bot).length >= 8, true); await a.want((m) => m.t === 's' && m.st[0][2] === 'fight', 15000, 'fight'); a.ws.close();
});
test('bad input is survived', { concurrency: true }, async () => {
  const a = new C(); await a.open(); for (const x of ['{', 'null', '[]', '{"t":"constructor"}', '{"t":"join"}', '{"t":"i","s":"x","b":99}', '{"t":"start"}']) a.ws.send(x); a.send({ t: 'join', code: 'ZZZZ' }); await a.want((m) => m.t === 'err'); a.send({ t: 'ping', c: 5 }); assert.equal((await a.want((m) => m.t === 'pong')).c, 5); a.ws.close();
});
test('a rematch asked for before the server closes the match still starts', { concurrency: true, skip: !!url }, async () => {
  const { a, b, code } = await pair('duel'); const R = S.rooms.get(code); await a.want((m) => m.t === 's' && m.st[0][2] === 'fight', 15000, 'fight');
  R.S.w0 = 1; R.S.phase = 'over'; R.S.win = 0; a.send({ t: 'again' }); b.send({ t: 'again' }); await a.want((m) => m.t === 'end', 8000, 'end');
  const n = () => a.log.filter((m) => m.t === 'go').length; await a.want(() => n() === 2, 4000, 'second go'); assert.equal(R.S.phase, 'intro'); a.ws.close(); b.ws.close();
});
