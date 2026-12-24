import test from 'node:test';
import assert from 'node:assert/strict';
import { FIGHTERS } from '../sim/fighters.js';
import { createState, step, pack, unpack, cloneState, B } from '../sim/sim.js';
import { Bot } from '../sim/bot.js';

const run = (S, bots, max) => { const kinds = new Set(); let n = 0; while (S.phase !== 'over' && n++ < max) { step(S, bots.map((b) => ({ ...b.think(S) }))); S.events.forEach((e) => kinds.add(e.k)); for (const p of S.players) for (const k of ['x', 'y', 'z', 'hp', 'vx', 'a', 'me']) assert.ok(Number.isFinite(p[k]), `${k} of ${p.f} in ${p.s}/${p.mk}`); } return { n, kinds }; };
const duel = (a, b, seed = 1) => createState({ mode: 'duel', seed, players: [{ f: a }, { f: b }] });
const toFight = (S) => { while (S.phase !== 'fight') step(S, []); return S; };

test('every duel pairing finishes and no fighter dominates', () => {
  const wins = FIGHTERS.map(() => 0), games = FIGHTERS.map(() => 0); let ticks = 0, N = 0;
  for (let a = 0; a < 6; a++) for (let b = 0; b < 6; b++) if (a !== b) for (let r = 0; r < 14; r++) {
    const S = duel(a, b, r + 1); const { n } = run(S, [new Bot(0, 0.7), new Bot(1, 0.7)], 9000);
    assert.equal(S.phase, 'over'); games[a]++; games[b]++; wins[S.win ? b : a]++; ticks += n; N++;
  }
  const rate = wins.map((w, i) => w / games[i]);
  console.log('win rate', FIGHTERS.map((f, i) => `${f.id} ${(rate[i] * 100).toFixed(0)}%`).join('  '), 'avg match s', (ticks / N / 30).toFixed(0));
  rate.forEach((r, i) => assert.ok(r > 0.33 && r < 0.67, `${FIGHTERS[i].id} ${r}`));
});

test('royale always ends with one winner', () => {
  let t = 0; const w = FIGHTERS.map(() => 0);
  for (let r = 0; r < 24; r++) {
    const S = createState({ mode: 'royale', seed: r * 7 + 1, players: Array.from({ length: 10 }, (_, i) => ({ f: (i + r) % 6, bot: true })) });
    const { n } = run(S, S.players.map((p) => new Bot(p.i, 0.5)), 9000); t += n;
    assert.equal(S.phase, 'over'); assert.equal(S.players[S.win].place, 1); w[S.players[S.win].f]++;
    assert.equal(new Set(S.players.map((p) => p.place)).size, 10, 'places unique');
  }
  console.log('royale avg s', (t / 24 / 30).toFixed(0), 'wins', w.join(' '));
});

test('each fighter can perform every combo, power and ultimate', () => {
  for (let f = 0; f < 6; f++) {
    for (const [seq, mk] of [...FIGHTERS[f].combos, ['P', 'pow'], ['U', 'ult']]) {
      const S = toFight(duel(f, 0)); S.players[0].x = -1; S.players[1].x = 1; S.players[0].me = 100; S.players[1].hp = S.players[1].mhp = 9999;
      const seen = []; const keys = [...seq]; let n = 0;
      while (n++ < 160) { const b = n % 5 === 1 && keys.length ? { B: 1, T: 2, P: 4, U: 16 }[keys.shift()] : 0; step(S, [{ x: 0, z: 0, b }]); if (S.players[0].mk) seen.push(S.players[0].mk); }
      assert.ok(seen.includes(mk), `${FIGHTERS[f].id} ${seq} -> ${mk}, saw ${[...new Set(seen)]}`);
      const veil = mk === 'c2' && f === 3, counter = mk === 'pow' && f === 5;
      if (!veil && !counter) assert.ok(S.players[1].hp < 9999, `${FIGHTERS[f].id} ${mk} does damage`);
    }
  }
});

test('defence works: guard, parry, duck, jump, grab beats guard, counter', () => {
  const go = (fa, fb, key, inB, at = 0) => { const S = toFight(duel(fa, fb)); S.players[0].x = -1; S.players[1].x = 1; S.players[1].hp = S.players[1].mhp = 500; const ks = new Set(); for (let i = 0; i < 30; i++) { step(S, [{ x: 0, z: 0, b: i === 8 ? key : 0 }, i >= at ? inB : undefined]); S.events.forEach((e) => ks.add(e.k)); } return { S, ks }; };
  assert.ok(go(0, 1, B.BITE, { x: 0, z: 0, b: 8 }).ks.has('block'));
  assert.ok(go(0, 1, B.BITE, { x: 0, z: 0, b: 8 }, 9).ks.has('parry'));
  assert.ok(go(0, 1, B.BITE, { x: 0, z: 1, b: 0 }).ks.has('dodge'));
  assert.equal(go(0, 1, B.TAIL, { x: 0, z: -1, b: 0 }, 8).S.players[1].hp, 500);
  assert.ok(go(4, 1, B.POWER, { x: 0, z: 0, b: 8 }).ks.has('grab'));
  assert.ok(go(0, 5, B.BITE, { x: 0, z: 0, b: 4 }, 5).ks.has('counter'));
});

test('the finisher window leads to a fatal', () => {
  const S = toFight(duel(2, 3)); S.w0 = 1; S.players[1].hp = 1; S.players[0].x = -1; S.players[1].x = 1;
  const ks = new Set(); for (let i = 0; i < 400 && S.phase !== 'over'; i++) { step(S, [{ x: 0, z: 0, b: S.phase === 'fight' ? (i % 6 ? 0 : 1) : (i % 6 ? 0 : 4) }]); S.events.forEach((e) => ks.add(e.k)); }
  assert.ok(ks.has('fatal') && ks.has('execHit')); assert.equal(S.phase, 'over'); assert.equal(S.win, 0);
});

test('snapshots round-trip and prediction replays to the same result', () => {
  const S = createState({ mode: 'royale', seed: 5, players: Array.from({ length: 10 }, (_, i) => ({ f: i % 6 })) });
  const bots = S.players.map((p) => new Bot(p.i, 0.6)); for (let i = 0; i < 900; i++) step(S, bots.map((b) => ({ ...b.think(S) })));
  const wire = JSON.stringify(pack(S)); const A = unpack(JSON.parse(wire), S), C = cloneState(S);
  const ins = S.players.map(() => ({ x: 0.5, z: 0.5, b: 1 })); for (let i = 0; i < 6; i++) { step(A, ins); step(C, ins); }
  A.players.forEach((p, i) => { assert.equal(p.s, C.players[i].s); assert.ok(Math.abs(p.x - C.players[i].x) < 0.05); });
  console.log('royale snapshot bytes', wire.length);
});
