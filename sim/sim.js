// Deterministic fight simulation. No DOM, no three.js: the same file runs on
// the server (authority), in the browser (prediction) and offline (bots).
import { FIGHTERS, TICK } from './fighters.js';
export { TICK };

export const B = { BITE: 1, TAIL: 2, POWER: 4, GUARD: 8, ULT: 16 };
export const DUEL_X = 9.5;
export const ROYALE_R = 38;
export const MAX_ROYALE = 10;
const DT = 1 / TICK;
const GRAV = 30;

// Broken columns in the royale arena. Circle colliders: x, z, radius.
export const ROCKS = [
  [0, 0, 2.6], [12, 6, 1.5], [-11, 8, 1.7], [8, -13, 1.6], [-13, -9, 1.5],
  [21, -4, 1.9], [-23, 3, 1.8], [3, 21, 1.8], [-6, -23, 1.9], [19, 17, 1.5],
  [-19, 19, 1.6], [18, -20, 1.6], [-22, -18, 1.5],
];
const RING = [ // radius, wait, shrink (seconds)
  [38, 18, 12], [25, 14, 11], [15, 12, 10], [8, 10, 10], [3, 6, 12], [0, 999, 1],
];

const free = (p) => p.s === 'idle';
export const alive = (p) => p.s !== 'dead' && p.s !== 'gone';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const hyp = Math.hypot;

function rnd(S) { // mulberry32
  S.rng = (S.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(S.rng ^ (S.rng >>> 15), 1 | S.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const ev = (S, k, o) => { S.events.push({ k, ...o }); };

export function makePlayer(slot, { f = 0, name = 'Snake', bot = false } = {}) {
  const F = FIGHTERS[f];
  return {
    i: slot, f, name, bot, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, a: 0,
    hp: F.hp, mhp: F.hp, me: 0, g: 100, s: 'idle', n: 0, d: 0, mk: '', q: '', qt: 0,
    hist: '', ht: 0, con: 0, hm: 0, hc: 0, hx: 0, hz: 0, cd: 0, res: 0, venom: 0, vt: 0, chill: 0, ct: 0, burn: 0,
    bo: -1, veil: 0, inv: 0, dk: 0, cn: 0, cd2: 0, turn: 0, hold: -1, pb: 0, pj: 0, gt: 0, pdm: 0,
    lvl: 1, xp: 0, kills: 0, place: 0, rage: 0, haste: 0, shield: 0, taken: 0, dealt: 0, hd: 0,
  };
}

export function createState({ mode, seed = 1, players }) {
  const S = {
    mode, tick: 0, phase: 'intro', pt: 0, round: 1, w0: 0, w1: 0, time: 60 * TICK, rng: seed | 0, nid: 1,
    win: -1, fatal: -1, left: players.length, ringR: ROYALE_R, ringF: ROYALE_R, ringT: ROYALE_R, ringX: 0, ringZ: 0, ringFX: 0, ringFZ: 0, ringTX: 0, ringTZ: 0,
    ringS: 0, ringC: RING[0][1] * TICK, ringM: 0,
    players: players.map((p, i) => makePlayer(i, p)), ents: [], items: [], events: [],
  };
  placeAll(S);
  if (mode === 'royale') { for (let i = 0; i < 46; i++) dropItem(S, i < 34 ? 'egg' : ['rage', 'haste', 'shield'][i % 3]); }
  return S;
}

function placeAll(S) {
  const n = S.players.length;
  S.players.forEach((p, i) => {
    if (S.mode === 'duel') { p.x = i ? 3.2 : -3.2; p.z = 0; p.a = i ? Math.PI : 0; } else {
      const a = (i / n) * Math.PI * 2 + 0.4;
      p.x = Math.cos(a) * 28; p.z = Math.sin(a) * 28; p.a = a + Math.PI;
    }
  });
}

function dropItem(S, k, x, z) {
  if (x === undefined) {
    for (let t = 0; t < 8; t++) {
      const a = rnd(S) * Math.PI * 2, r = Math.sqrt(rnd(S)) * Math.max(4, S.ringR - 3);
      x = S.ringX + Math.cos(a) * r; z = S.ringZ + Math.sin(a) * r;
      if (ROCKS.every((o) => hyp(o[0] - x, o[1] - z) > o[2] + 1)) break;
    }
  }
  S.items.push({ id: S.nid++, k, x: +x.toFixed(2), z: +z.toFixed(2) });
}

export const cloneState = (S) => ({
  ...S, players: S.players.map((p) => ({ ...p })), ents: S.ents.map((e) => ({ ...e })),
  items: S.items.slice(), events: [],
});

const specOf = (e) => { const m = FIGHTERS[e.f].moves[e.m]; return e.ty === 'p' ? m.proj : m.zone; };
export const moveOf = (p) => (p.mk ? FIGHTERS[p.f].moves[p.mk] : null);
export const rad = (p) => 0.62 * FIGHTERS[p.f].size * (1 + (p.lvl - 1) * 0.07);

function setS(p, s, d = 0) { p.s = s; p.n = 0; p.d = d; if (s !== 'atk') p.mk = ''; }

function nearest(S, p, max = 99, ignoreVeil = false) {
  let best = null, bd = max;
  for (const o of S.players) {
    if (o === p || !alive(o) || (o.veil > 0 && !ignoreVeil)) continue;
    const d = hyp(o.x - p.x, o.z - p.z);
    if (d < bd) { bd = d; best = o; }
  }
  return best;
}
const angTo = (p, o) => Math.atan2(o.z - p.z, o.x - p.x);
const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

// --- damage ---------------------------------------------------------------
function hurt(S, t, dmg, by, quiet) {
  if (!alive(t) || S.phase !== 'fight') return;
  if (by >= 0) dmg *= S.mode === 'royale' ? 0.42 : 0.62;
  if (t.shield > 0) { const a = Math.min(t.shield, dmg); t.shield -= a; dmg -= a; }
  t.hp -= dmg; t.taken += dmg;
  const A = by >= 0 ? S.players[by] : null;
  if (A && A !== t) A.dealt += dmg;
  if (!quiet) t.me = Math.min(100, t.me + dmg * 0.75);
  if (t.hp <= 0) { t.hp = 0; ko(S, t, by); }
}

function releaseHold(S, p) {
  if (p.hold < 0) return;
  const o = S.players[p.hold]; p.hold = -1;
  if (o && o.hold === p.i) { o.hold = -1; if (o.s === 'held' || o.s === 'grab') setS(o, 'idle'); }
}

function ko(S, t, by) {
  releaseHold(S, t);
  t.venom = t.burn = t.chill = t.veil = 0;
  if (S.mode === 'duel') {
    const w = 1 - t.i, W = S.players[w];
    S.win = w; S[w ? 'w1' : 'w0']++;
    const last = S[w ? 'w1' : 'w0'] >= 2;
    ev(S, 'ko', { t: t.i, a: w, last: last ? 1 : 0, x: t.x, z: t.z });
    if (last && alive(W)) { setS(t, 'dizzy', 999); t.y = 0; t.vx = t.vy = 0; phase(S, 'finish'); setS(W, 'idle'); W.cd = 0; W.q = ''; S.ents = []; } else {
      setS(t, 'dead'); t.vy = 5; phase(S, 'roundEnd');
    }
    return;
  }
  setS(t, 'dead'); t.vy = 5; t.place = S.left; S.left--;
  const k = by >= 0 && by !== t.i ? S.players[by] : null;
  ev(S, 'elim', { t: t.i, a: k ? k.i : -1, place: t.place, x: t.x, z: t.z });
  if (k) { k.kills++; k.hp = Math.min(k.mhp, k.hp + 22); gainXp(S, k, 3); }
  for (let i = 0; i < 4 + t.lvl; i++) {
    const a = rnd(S) * 6.28, r = 0.8 + rnd(S) * 2; dropItem(S, 'egg', t.x + Math.cos(a) * r, t.z + Math.sin(a) * r);
  }
  if (S.left <= 1) {
    const w = S.players.find(alive); S.win = w ? w.i : t.i;
    S.players[S.win].place = 1; phase(S, 'over'); ev(S, 'win', { a: S.win });
  }
}

function gainXp(S, p, n) {
  p.xp += n;
  while (p.lvl < 6 && p.xp >= p.lvl * 3) {
    p.xp -= p.lvl * 3; p.lvl++; p.mhp += 9; p.hp = Math.min(p.mhp, p.hp + 14); ev(S, 'lvl', { t: p.i, n: p.lvl });
  }
}

function power(p) {
  let m = 1 + (p.lvl - 1) * 0.06;
  if (p.rage > 0) m *= 1.3;
  if (p.f === 1 && p.res >= 100) m *= 1.33;
  return m;
}

// Returns true when the attack connected (hit, blocked or countered).
function strike(S, A, T, m, sx, sz, id) {
  if (!alive(T) || T.inv > 0 || T === A || S.phase !== 'fight') return false;
  if (T.hold >= 0 && T.hold !== A.i && T.s === 'held' && S.mode === 'duel') return false;
  const dx = T.x - sx, dz = T.z - sz, L = hyp(dx, dz) || 1;
  const fx = dx / L, fz = dz / L;
  const M = { x: +T.x.toFixed(2), y: +(T.y + 1.3).toFixed(2), z: +T.z.toFixed(2), t: T.i, a: A.i, e: FIGHTERS[A.f].element };

  if (T.s === 'atk' && T.mk === 'pow' && FIGHTERS[T.f].moves.pow.counter && T.n >= 2 && T.n < 22 && m.h !== 'grab') {
    ev(S, 'counter', { ...M, t: A.i, a: T.i });
    T.con = 1; T.inv = 12; T.me = Math.min(100, T.me + 12); T.n = 22; T.hm = -1;
    if (hyp(A.x - T.x, A.z - T.z) < 5) { knock(A, 26, -fx * 8, -fz * 8, 4); hurt(S, A, 13 * power(T), T.i); }
    return true;
  }
  if (T.s === 'guard' && m.h !== 'grab' && !(A.f === 5 && A.res >= 100 && A.mk === 't1')) {
    const facing = Math.cos(T.a) * -fx + Math.sin(T.a) * -fz;
    if (facing > -0.2) {
      if (T.gt <= 5 && !m.nopar) {
        ev(S, 'parry', M); T.me = Math.min(100, T.me + 14); T.g = Math.min(100, T.g + 20); T.inv = 8;
        if (hyp(A.x - T.x, A.z - T.z) < 5) { setS(A, 'stun', 20); A.vx = -fx * 4; A.vz = -fz * 4; }
        return true;
      }
      const d = m.dmg * power(A);
      T.g -= d * 1.5 + 4 + (m.crush || 0); T.vx = fx * 4; T.vz = fz * 4;
      if (T.f === 5) T.res = Math.min(100, T.res + 26);
      if (T.g <= 0) { T.g = 40; setS(T, 'stun', 34); ev(S, 'crush', M); hurt(S, T, d * 0.5, A.i); } else { ev(S, 'block', M); hurt(S, T, d * 0.12, A.i); }
      A.me = Math.min(100, A.me + 2);
      return true;
    }
  }

  let d = m.dmg * power(A), crit = 0;
  T.cn = T.cd2 > 0 ? T.cn + 1 : 1; T.cd2 = 26;
  d *= Math.max(0.35, 1 - (T.cn - 1) * 0.075);
  if (A.f === 3) {
    const back = Math.cos(T.a) * fx + Math.sin(T.a) * fz;
    if (A.veil > 0 || back > 0.25) { d *= 1.5; crit = 1; }
  }
  if (A.veil > 0) A.veil = 0;
  if (A.f === 1) {
    if (A.res >= 100) { T.burn = Math.max(T.burn, 40); T.bo = A.i; } else A.res = Math.min(100, A.res + 9);
  }
  if (T.f === 1 && T.res < 100) T.res = Math.min(100, T.res + 7);
  let st = m.st;
  if (A.f === 2 && A.res >= 100 && !m.nochain) {
    A.res = 0; d += 5; st += 7; ev(S, 'jolt', M);
    for (const o of S.players) {
      if (o !== A && o !== T && alive(o) && hyp(o.x - T.x, o.z - T.z) < 6) {
        ev(S, 'chain', { x: T.x, z: T.z, x2: o.x, z2: o.z }); hurt(S, o, 5, A.i); if (alive(o) && o.inv <= 0) { setS(o, 'hit', 10); }
      }
    }
  }
  if (A.f === 5 && A.res >= 100 && A.mk === 't1') { A.res = 0; st += 16; d += 4; ev(S, 'gong', M); }
  if (m.detonate && T.venom) { d += T.venom * m.detonate; ev(S, 'detonate', { ...M, n: T.venom }); T.venom = 0; }
  if (m.venom) { T.venom = Math.min(6, T.venom + m.venom); T.vt = 150; T.bo = A.i; }
  if (m.burn) { T.burn = Math.max(T.burn, m.burn); T.bo = A.i; }
  if (m.chill) { T.chill += m.chill; T.ct = 130; }

  A.con = 1; A.me = Math.min(100, A.me + d * 1.15);
  ev(S, 'hit', { ...M, d: +d.toFixed(1), n: T.cn, c: crit, h: d >= 9 ? 1 : 0 });
  if (T.s === 'grab') releaseHold(S, T);

  // Long juggles always end in a knockdown so nobody gets locked forever.
  const cap = T.cn >= 13 && !(m.hits > 6);
  const freeze = m.freeze || (T.chill >= 4 ? 32 : 0);
  if (freeze && T.s !== 'ice' && !cap) {
    T.chill = 0; setS(T, 'ice', freeze); T.vx = T.vz = 0; ev(S, 'freeze', M);
  } else if (cap) { knock(T, st, fx * 6, fz * 6, 7); T.inv = 14; T.cn = 0; T.cd2 = 0; } else if (m.launch || T.y > 0.3) {
    knock(T, st, fx * m.kb, fz * m.kb, m.launch || 4.5);
  } else { setS(T, m.stun ? 'stun' : 'hit', st); T.vx = fx * m.kb; T.vz = fz * m.kb; }
  hurt(S, T, d, A.i);
  return true;
}
function knock(T, st, vx, vz, vy) { setS(T, 'air', st); T.vx = vx; T.vz = vz; T.vy = vy; T.y = Math.max(T.y, 0.05); }

// --- moves ----------------------------------------------------------------
function begin(S, p, mk) {
  const m = FIGHTERS[p.f].moves[mk];
  const T = nearest(S, p, S.mode === 'duel' ? 99 : Math.max(8, (m.range || 0) + 2), mk === 'ult');
  if (T) p.a = angTo(p, T);
  setS(p, 'atk', m.su + m.ac + m.rc); p.mk = mk; p.con = 0; p.hm = 0; p.hc = 0; p.dk = 0;
  p.hx = T ? T.x : p.x + Math.cos(p.a) * 5; p.hz = T ? T.z : p.z + Math.sin(p.a) * 5;
  if (mk === 'pow') p.cd = m.cd;
  if (mk === 'ult') { p.me = 0; p.inv = m.su; ev(S, 'ult', { a: p.i, x: p.x, z: p.z }); }
  if (mk[0] === 'c') ev(S, 'combo', { a: p.i, m: mk });
}

function resolve(S, p, key) {
  const F = FIGHTERS[p.f];
  const h = (p.hist + key).slice(-3);
  for (const [seq, mk] of F.combos) if (h === seq) { p.hist = ''; p.ht = 0; begin(S, p, mk); return true; }
  if (key === 'P') { if (p.cd > 0) return false; p.hist = ''; begin(S, p, 'pow'); return true; }
  p.hist = h; p.ht = 24;
  if (p.y > 0.4) begin(S, p, 'air');
  else if (key === 'T') begin(S, p, 't1');
  else if (p.dk && S.mode === 'duel') begin(S, p, 'up');
  else begin(S, p, p.hist.endsWith('BB') ? 'b2' : 'b1');
  return true;
}

function spawn(S, p, m) {
  if (m.proj) {
    const o = m.proj;
    for (let i = 0; i < o.n; i++) {
      const k = i - (o.n - 1) / 2; let a = p.a, vy = 0;
      if (S.mode === 'duel') vy = k * (o.spread || 0) * 9; else a += k * (o.spread || 0);
      S.ents.push({ id: S.nid++, ty: 'p', k: o.k, f: p.f, m: p.mk, o: p.i, x: p.x + Math.cos(a) * 1.4, y: o.k === 'tornado' ? 0 : 1.7 + p.y, z: p.z + Math.sin(a) * 1.4,
        vx: Math.cos(a) * o.speed, vy, vz: Math.sin(a) * o.speed, t: 0, hm: 0, c: 0 });
    }
    ev(S, 'shoot', { a: p.i, e: o.k, x: p.x, z: p.z });
  }
  if (m.zone) {
    const o = m.zone, n = o.n || 1;
    const put = (x, z, dl) => {
      if (S.mode === 'duel') { z = 0; x = clamp(x, -DUEL_X, DUEL_X); }
      S.ents.push({ id: S.nid++, ty: 'z', k: o.k, f: p.f, m: p.mk, o: p.i, x, y: 0, z, vx: 0, vy: 0, vz: 0, t: -dl, hm: 0, c: 0 });
    };
    const near = (d) => { // where the rival is now, limited to the move's range
      const T = nearest(S, p, d + 2, false), tx = T ? T.x : p.hx, tz = T ? T.z : p.hz;
      const L = hyp(tx - p.x, tz - p.z) || 1, k = Math.min(1, d / L); return [p.x + (tx - p.x) * k, p.z + (tz - p.z) * k];
    };
    if (o.at === 'self') put(p.x, p.z, o.delay);
    else if (o.at === 'line') for (let i = 0; i < n; i++) put(p.x + Math.cos(p.a) * (1.8 + i * o.step), p.z + Math.sin(p.a) * (1.8 + i * o.step), o.delay + i * o.gap);
    else if (o.at === 'each') {
      for (const T of S.players) {
        if (T === p || !alive(T) || hyp(T.x - p.x, T.z - p.z) > o.max) continue;
        for (let i = 0; i < n; i++) put(T.x + (rnd(S) - 0.5) * 2 * o.jitter, T.z + (rnd(S) - 0.5) * 2 * o.jitter, o.delay + i * o.gap);
      }
    } else {
      const [x, z] = near(o.max);
      for (let i = 0; i < n; i++) { const j = i ? o.jitter || 0 : 0; put(x + (rnd(S) - 0.5) * 2 * j, z + (rnd(S) - 0.5) * 2 * j, o.delay + i * (o.gap || 0)); }
    }
  }
}

function attackTick(S, p) {
  const m = moveOf(p), n = p.n, act = n >= m.su && n < m.su + m.ac;
  const c = Math.cos(p.a), s = Math.sin(p.a);
  if (n < m.su + 1 && m.lunge && p.y <= 0.01) {
    const T = nearest(S, p, 9, true), d = T ? hyp(T.x - p.x, T.z - p.z) : 9;
    const v = m.lunge > 0 && d < 1.5 ? 0 : m.lunge; p.vx = c * v; p.vz = s * v;
  }
  if (n === m.su && m.tele) {
    const T = nearest(S, p, m.tele + 1, true);
    ev(S, 'tele', { a: p.i, x: p.x, z: p.z });
    if (T) {
      if (S.mode === 'duel') { const sd = T.x >= p.x ? 1 : -1; p.x = clamp(T.x + sd * 1.7, -DUEL_X, DUEL_X); if (Math.abs(p.x - T.x) < 1) p.x = T.x - sd * 1.7; p.z = 0; T.turn = 14; } else { p.x = T.x - Math.cos(T.a) * 1.8; p.z = T.z - Math.sin(T.a) * 1.8; }
      p.a = angTo(p, T); p.y = 0;
    } else { p.x += c * m.tele * 0.6; p.z += s * m.tele * 0.6; }
    p.inv = Math.max(p.inv, 4);
  }
  if (n === m.su && (m.proj || (m.zone && !m.counter))) spawn(S, p, m);
  if (n === m.su && m.veil) { p.veil = m.veil; ev(S, 'veil', { a: p.i, x: p.x, z: p.z }); }
  if (m.counter && n === m.su + m.ac && p.hm !== -1) spawn(S, p, m);
  if (act && m.dash) {
    if (m.zig && (n - m.su) % m.zig === 0) { const T = nearest(S, p, 9); if (T) p.a = angTo(p, T); }
    p.vx = Math.cos(p.a) * m.dash; p.vz = Math.sin(p.a) * m.dash; p.inv = Math.max(p.inv, 2);
  }
  if (!act || !m.reach) return;
  if (m.hits) { const i = Math.floor((n - m.su) / m.every); if (i !== p.hc) { p.hc = i; p.hm = 0; } if (i >= m.hits) return; }
  if (m.anim === 'flurry') { const T = nearest(S, p, 6, true); if (T) p.a = angTo(p, T); }
  for (const T of S.players) {
    if (T === p || !alive(T) || (p.hm >> T.i) & 1) continue;
    const dx = T.x - p.x, dz = T.z - p.z, d = hyp(dx, dz);
    if (d - rad(T) * 0.8 > m.reach * (1 + (p.lvl - 1) * 0.05)) continue;
    if (d > 0.9 && (dx * Math.cos(p.a) + dz * Math.sin(p.a)) / d < m.arc) continue;
    if (Math.abs(T.y - p.y) > 2.3) continue;
    if (m.h === 'high' && T.dk && T.y < 0.1 && T.s !== 'atk') { p.hm |= 1 << T.i; ev(S, 'dodge', { t: T.i, x: T.x, z: T.z }); continue; }
    if (m.h === 'low' && T.y > 0.75 && T.s !== 'air') continue;
    if (m.grab) {
      if (T.y > 0.6 || T.inv > 0 || T.s === 'held') continue;
      p.hm |= 1 << T.i; releaseHold(S, T);
      setS(T, 'held', m.grab.ticks + 4); T.hold = p.i; setS(p, 'grab', m.grab.ticks); p.hold = T.i; p.vx = p.vz = 0;
      ev(S, 'grab', { a: p.i, t: T.i, x: T.x, z: T.z }); return;
    }
    p.hm |= 1 << T.i;
    strike(S, p, T, m, p.x, p.z);
    if (p.s !== 'atk') return;
  }
}

// --- per player -----------------------------------------------------------
function stepPlayer(S, p, I) {
  const live = S.phase === 'fight' || (S.phase === 'finish' && S.win === p.i);
  let bt = live ? I.b | 0 : 0, mx = live ? clamp(I.x || 0, -1, 1) : 0, mz = live ? clamp(I.z || 0, -1, 1) : 0;
  const L = hyp(mx, mz); if (L > 1) { mx /= L; mz /= L; }
  const F = FIGHTERS[p.f], duel = S.mode === 'duel';
  const press = bt & ~p.pb; p.pb = bt;
  const jump = duel && mz < -0.55 && !p.pj; p.pj = mz < -0.55 ? 1 : 0;
  const dm = duel ? (Math.abs(mx) > 0.5 ? Math.sign(mx) : 0) : (L > 0.5 ? 1 : 0), flick = dm && dm !== p.pdm; p.pdm = dm;
  if (press & 1) { p.q = (p.q + 'B').slice(-3); p.qt = 17; }
  if (press & 2) { p.q = (p.q + 'T').slice(-3); p.qt = 17; }
  if (press & 4) { p.q = (p.q + 'P').slice(-3); p.qt = 17; }
  if (p.qt > 0 && --p.qt === 0) p.q = '';

  for (const k of ['cd', 'cd2', 'inv', 'veil', 'rage', 'haste', 'turn']) if (p[k] > 0) p[k]--;
  if (p.cd2 === 0) p.cn = 0;
  if (p.ht > 0 && p.s !== 'atk' && --p.ht === 0) p.hist = '';
  if (S.phase === 'fight') {
    p.me = Math.min(100, p.me + 0.045);
    if (p.venom > 0) { if (S.tick % 15 === 0) hurt(S, p, p.venom * 0.42, p.bo, 1); if (--p.vt <= 0) p.venom = 0; if (!alive(p) || p.s === 'dizzy') return; }
    if (p.burn > 0) { p.burn--; if (S.tick % 10 === 0) hurt(S, p, 1.1, p.bo, 1); if (!alive(p) || p.s === 'dizzy') return; }
    if (p.f === 1) p.res = Math.max(0, p.res - (p.res >= 100 ? 0 : 0.05));
    if (p.f === 1 && p.res >= 100) { if (++p.hd > 180) { p.res = 0; p.hd = 0; } }
    if (p.f === 2) p.res = Math.min(100, p.res + hyp(p.vx, p.vz) * 0.13);
    if (p.f === 5) p.res = Math.max(0, p.res - 0.06);
  }
  if (p.ct > 0 && --p.ct === 0) p.chill = 0;
  if (p.s !== 'guard') p.g = Math.min(100, p.g + 0.55);
  p.n++;

  const grounded = p.y <= 0.01;
  let frict = 0.72;
  if (p.s === 'dead' || p.s === 'dizzy') { frict = 0.85; } else if (p.s === 'atk') {
    const m = moveOf(p);
    attackTick(S, p);
    if (p.s === 'atk') {
      const end = m.su + (m.hits ? m.ac : 1);
      if (press & 16 && p.me >= 100 && p.con && p.mk !== 'ult') { p.q = ''; p.hist = ''; begin(S, p, 'ult'); } else if (p.con && p.n > end && p.q && p.mk !== 'ult') {
        const key = p.q[0]; p.q = p.q.slice(1); p.qt = p.q ? 17 : 0;
        if (!resolve(S, p, key) && p.n >= p.d) setS(p, 'idle');
      } else if (p.n >= p.d) { setS(p, 'idle'); }
    }
  } else if (p.s === 'grab') {
    const g = F.moves.pow.grab, T = S.players[p.hold];
    if (!T || T.s !== 'held') { p.hold = -1; setS(p, 'idle'); } else {
      T.x += (p.x + Math.cos(p.a) * 1.1 - T.x) * 0.3; T.z += (p.z + Math.sin(p.a) * 1.1 - T.z) * 0.3; T.vx = T.vz = 0; T.y = 0;
      if (p.n % g.every === 0) { ev(S, 'squeeze', { a: p.i, t: T.i, x: T.x, z: T.z, y: 1.2 }); p.hp = Math.min(p.mhp, p.hp + g.heal); hurt(S, T, g.dmg * power(p), p.i); p.me = Math.min(100, p.me + 3); }
      if (p.s === 'grab' && p.n >= p.d) {
        p.hold = -1; T.hold = -1; const c = Math.cos(p.a), s = Math.sin(p.a);
        T.chill = Math.min(3, T.chill + g.chill); T.ct = 130; setS(p, 'idle');
        if (alive(T) && T.s === 'held') { knock(T, 16, c * g.thr, s * g.thr, 7); }
      }
    }
  } else if (p.s === 'held') { if (p.n > p.d) { p.hold = -1; setS(p, 'idle'); } } else if (p.s === 'ice') {
    if (p.n >= p.d) { setS(p, 'idle'); p.inv = 6; ev(S, 'thaw', { t: p.i, x: p.x, z: p.z }); }
  } else if (p.s === 'air') { frict = 0.97; if (grounded && p.n > 3) { setS(p, 'down', 15); p.inv = 20; ev(S, 'thud', { t: p.i, x: p.x, z: p.z }); } } else if (p.s === 'dash') {
    frict = 0.9; if (p.n >= p.d) setS(p, 'idle');
  } else if (p.s !== 'idle' && p.s !== 'guard') { if (p.n >= p.d) setS(p, 'idle'); } else {
    // free to act
    const T = duel ? S.players[1 - p.i] : null;
    if (duel) { if (T && p.turn <= 0 && !T.veil && Math.abs(T.x - p.x) > 0.2) p.a = T.x > p.x ? 0 : Math.PI; } else if (L > 0.15) { p.a = wrap(p.a + clamp(wrap(Math.atan2(mz, mx) - p.a), -0.42, 0.42)); }
    p.dk = duel && grounded && mz > 0.55 ? 1 : 0;
    const guard = bt & 8;
    if (S.phase === 'finish') {
      if (press & 20 || (press && hyp(T.x - p.x, T.z - p.z) < 5 && press & 4)) { S.fatal = p.i; phase(S, 'exec'); p.a = angTo(p, T); ev(S, 'fatal', { a: p.i, t: T.i, x: T.x, z: T.z }); return; }
      if (press & 3) { setS(T, 'dead'); T.vy = 5; T.vx = Math.cos(p.a) * 5; ev(S, 'hit', { x: T.x, y: 1.3, z: 0, t: T.i, a: p.i, e: F.element, d: 0, n: 1, c: 0, h: 1 }); begin(S, p, 't1'); phase(S, 'over'); return; }
    } else if (press & 16 && p.me >= 100) { p.q = ''; p.hist = ''; begin(S, p, 'ult'); return; } else if (p.q) {
      const key = p.q[0]; p.q = p.q.slice(1); if (resolve(S, p, key)) { p.qt = p.q ? 17 : 0; return; }
    }
    if (guard && grounded) {
      if (dm && p.g >= 18 && ((press & 8) || flick)) {
        p.g -= 18; const a = duel ? (mx > 0 ? 0 : Math.PI) : Math.atan2(mz, mx);
        setS(p, 'dash', 8); p.vx = Math.cos(a) * 17; p.vz = Math.sin(a) * 17; p.inv = 6; if (!duel) p.a = a;
        if (p.f === 2) p.res = Math.min(100, p.res + 25);
        ev(S, 'dash', { a: p.i, x: p.x, z: p.z }); return;
      }
      if (p.s !== 'guard') { setS(p, 'guard'); p.gt = 0; }
      p.gt++; p.g -= 0.35;
      if (!duel) { const E = nearest(S, p, 9); if (E) p.a = angTo(p, E); }
      if (p.g <= 0) { p.g = 25; setS(p, 'stun', 26); }
    } else {
      if (p.s === 'guard') setS(p, 'idle');
      let v = F.speed * (1 - Math.min(3, p.chill) * 0.12) * (p.haste > 0 ? 1.4 : 1) * (p.veil > 0 ? 1.25 : 1) * (p.dk ? 0.35 : 1);
      if (duel) { if (mx * Math.cos(p.a) < 0) v *= 0.82; p.vx += (mx * v - p.vx) * 0.45; p.vz = 0; } else { p.vx += (mx * v - p.vx) * 0.35; p.vz += (mz * v - p.vz) * 0.35; }
      frict = 1;
      if (jump && grounded) { p.vy = 11.4; p.y = 0.02; p.dk = 0; ev(S, 'jump', { a: p.i, x: p.x, z: p.z }); }
    }
  }
  if (!grounded && p.s !== 'atk' && p.s !== 'air') frict = Math.max(frict, 0.95);
  p.vx *= frict; p.vz *= frict;
  if (p.y > 0 || p.vy > 0) { p.y += p.vy * DT; p.vy -= GRAV * DT; if (p.y <= 0) { p.y = 0; p.vy = 0; } }
  p.x += p.vx * DT; p.z += p.vz * DT;
}

function bounds(S) {
  const P = S.players;
  for (let i = 0; i < P.length; i++) {
    for (let j = i + 1; j < P.length; j++) {
      const a = P[i], b = P[j]; if (!alive(a) || !alive(b) || a.s === 'dizzy' || b.s === 'dizzy') continue;
      if ((a.s === 'atk' && moveOf(a).dash) || (b.s === 'atk' && moveOf(b).dash) || a.s === 'dash' || b.s === 'dash' || a.hold === j) continue;
      if (Math.abs(a.y - b.y) > 1.3) continue;
      let dx = b.x - a.x, dz = b.z - a.z; let d = hyp(dx, dz); const R = (rad(a) + rad(b)) * 0.95;
      if (d < R) { if (d < 0.01) { dx = i % 2 ? 1 : -1; dz = 0; d = 1; } const k = (R - d) * 0.25 / d; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k; }
    }
  }
  for (const p of P) {
    if (S.mode === 'duel') { p.z = 0; p.x = clamp(p.x, -DUEL_X, DUEL_X); } else {
      for (const o of ROCKS) { const dx = p.x - o[0], dz = p.z - o[1], d = hyp(dx, dz) || 1, R = o[2] + rad(p) * 0.8; if (d < R) { p.x = o[0] + dx / d * R; p.z = o[1] + dz / d * R; } }
      const d = hyp(p.x, p.z); if (d > ROYALE_R - 0.8) { p.x *= (ROYALE_R - 0.8) / d; p.z *= (ROYALE_R - 0.8) / d; }
    }
  }
}

function stepEnts(S) {
  for (const e of S.ents) {
    const o = specOf(e), A = S.players[e.o]; e.t++;
    if (e.ty === 'p') {
      if (o.homing) {
        const T = nearest(S, A, 40); if (T) {
          const dx = T.x - e.x, dz = T.z - e.z, d = hyp(dx, dz) || 1;
          e.vx += (dx / d * o.speed - e.vx) * o.homing; e.vz += (dz / d * o.speed - e.vz) * o.homing;
        }
      }
      if (o.ret && e.t >= o.ret) {
        if (e.t === o.ret) e.hm = 0;
        const dx = A.x - e.x, dz = A.z - e.z, d = hyp(dx, dz) || 1; e.vx += (dx / d * 19 - e.vx) * 0.25; e.vz += (dz / d * 19 - e.vz) * 0.25; if (d < 1 && e.t > o.ret + 5) e.t = 999;
      }
      e.x += e.vx * DT; e.y += e.vy * DT; e.z += e.vz * DT; e.vy *= 0.92;
      if (o.multi && e.t % o.multi === 0) e.hm = 0;
      if (S.mode === 'royale') { if (!o.homing) for (const r of ROCKS) if (hyp(e.x - r[0], e.z - r[1]) < r[2]) e.t = 999; } else if (Math.abs(e.x) > DUEL_X + 3) e.t = 999;
      for (const T of S.players) {
        if (T.i === e.o || !alive(T) || (e.hm >> T.i) & 1 || e.t > 900) continue;
        if (hyp(T.x - e.x, T.z - e.z) > o.r + rad(T) || (o.k !== 'tornado' && (T.y > e.y + 0.4 || T.y + (T.dk ? 1.1 : 2.6) < e.y))) continue;
        if (T.inv > 0) continue;
        e.hm |= 1 << T.i; e.c++;
        const con = A.con, ok = strike(S, A, T, { nochain: 1, ...o }, e.x - e.vx * 0.05, e.z - e.vz * 0.05); A.con = con;
        if (ok && ((!o.multi && !o.ret) || (o.max && e.c >= o.max))) e.t = 999;
      }
      if (e.t >= o.life) e.dead = 1;
    } else if (e.t >= 0) {
      if (e.t === 0) ev(S, 'zone', { e: e.k, x: e.x, z: e.z, r: o.r });
      if (o.every && e.t % o.every === 0) e.hm = 0;
      for (const T of S.players) {
        if (T.i === e.o || !alive(T)) continue;
        const dx = e.x - T.x, dz = e.z - T.z, d = hyp(dx, dz);
        if (d > o.r + rad(T) * 0.5 || T.y > 2.2) continue;
        if (o.pull && T.inv <= 0 && T.s !== 'dash') { T.x += dx / (d || 1) * o.pull * DT * Math.min(1, d); T.z += dz / (d || 1) * o.pull * DT * Math.min(1, d); }
        if ((e.hm >> T.i) & 1 || T.inv > 0) continue;
        e.hm |= 1 << T.i; const con = A.con; strike(S, A, T, { nochain: 1, nopar: 1, h: 'mid', ...o }, e.x - dx * 0.01 + (A.x - e.x) * 0.02, e.z + (A.z - e.z) * 0.02); A.con = con;
      }
      if (o.eat) for (const q of S.ents) if (q.ty === 'p' && q.o !== e.o && hyp(q.x - e.x, q.z - e.z) < o.r + 0.4) q.dead = 1;
      if (e.t >= o.life) e.dead = 1;
    }
  }
  S.ents = S.ents.filter((e) => !e.dead);
}

function stepRoyale(S) {
  if (S.phase !== 'fight') return;
  // closing ring
  if (S.ringC > 0) {
    if (--S.ringC === 0) {
      const nx = RING[Math.min(S.ringS + 1, RING.length - 1)];
      S.ringF = S.ringR; S.ringT = nx[0]; S.ringFX = S.ringX; S.ringFZ = S.ringZ;
      const slack = Math.max(0, S.ringF - S.ringT) * 0.55, a = rnd(S) * 6.28, r = rnd(S) * slack;
      S.ringTX = S.ringX + Math.cos(a) * r; S.ringTZ = S.ringZ + Math.sin(a) * r;
      S.ringM = RING[S.ringS][2] * TICK; ev(S, 'ring', {});
    }
  } else if (S.ringM > 0) {
    S.ringM--; const k = 1 - S.ringM / (RING[S.ringS][2] * TICK);
    S.ringR = S.ringF + (S.ringT - S.ringF) * k; S.ringX = S.ringFX + (S.ringTX - S.ringFX) * k; S.ringZ = S.ringFZ + (S.ringTZ - S.ringFZ) * k;
    if (S.ringM === 0) { S.ringS = Math.min(S.ringS + 1, RING.length - 1); S.ringC = RING[S.ringS][1] * TICK; }
  }
  if (S.tick % 15 === 0) {
    for (const p of S.players) if (alive(p) && hyp(p.x - S.ringX, p.z - S.ringZ) > S.ringR) { hurt(S, p, 2.2 + S.ringS * 1.4, -1, 1); ev(S, 'toxic', { t: p.i }); if (S.phase !== 'fight') return; }
  }
  for (const p of S.players) {
    if (!alive(p)) continue;
    for (const it of S.items) {
      if (it.x2 || hyp(it.x - p.x, it.z - p.z) > rad(p) + 0.75) continue;
      it.x2 = 1; ev(S, 'item', { a: p.i, e: it.k, x: it.x, z: it.z });
      if (it.k === 'egg') { p.hp = Math.min(p.mhp, p.hp + 5); p.me = Math.min(100, p.me + 4); gainXp(S, p, 1); } else if (it.k === 'shield') p.shield = 30; else p[it.k] = 240;
    }
  }
  if (S.items.some((i) => i.x2)) S.items = S.items.filter((i) => !i.x2);
  if (S.tick % 45 === 0 && S.items.length < 40 && S.ringR > 5) dropItem(S, rnd(S) < 0.75 ? 'egg' : ['rage', 'haste', 'shield'][Math.floor(rnd(S) * 3)]);
}

export function phase(S, ph) { S.phase = ph; S.pt = 0; ev(S, 'phase', { e: ph }); }
export const INTRO = 66, COUNT = 90, ROUND_END = 84, FINISH = 150, EXEC = 120;

function newRound(S) {
  S.round++; S.time = 60 * TICK; S.ents = []; S.win = -1;
  S.players = S.players.map((p) => { const n = makePlayer(p.i, p); n.name = p.name; n.me = Math.min(100, p.me); n.dealt = p.dealt; n.taken = p.taken; return n; });
  placeAll(S); phase(S, 'count');
}

export const NOIN = { x: 0, z: 0, b: 0 };
export function step(S, inputs) {
  S.events = []; S.tick++; S.pt++;
  switch (S.phase) {
    case 'intro': if (S.pt >= INTRO) phase(S, 'count'); break;
    case 'count': if (S.pt >= COUNT) phase(S, 'fight'); break;
    case 'roundEnd': if (S.pt >= ROUND_END) { newRound(S); return S; } break;
    case 'finish': if (S.pt >= FINISH) { const t = S.players[1 - S.win]; setS(t, 'dead'); t.vy = 3; phase(S, 'over'); } break;
    case 'exec': if (S.pt === 40) { const t = S.players[1 - S.win]; setS(t, 'gone'); ev(S, 'execHit', { a: S.win, t: t.i, x: t.x, z: t.z }); } if (S.pt >= EXEC) phase(S, 'over'); break;
    default:
  }
  if (S.phase === 'fight' && S.mode === 'duel' && --S.time <= 0) {
    const [a, b] = S.players, l = a.hp / a.mhp > b.hp / b.mhp ? b : a;
    ev(S, 'time', {}); l.hp = 0; ko(S, l, 1 - l.i);
  }
  for (const p of S.players) if (p.s !== 'gone') stepPlayer(S, p, inputs[p.i] || NOIN);
  if (S.phase === 'fight') stepEnts(S);
  bounds(S);
  if (S.mode === 'royale') stepRoyale(S);
  return S;
}

// --- wire format ----------------------------------------------------------
const PK = Object.keys(makePlayer(0)).filter((k) => k !== 'name' && k !== 'bot');
const EK = ['id', 'ty', 'k', 'f', 'm', 'o', 'x', 'y', 'z', 'vx', 'vy', 'vz', 't', 'hm', 'c'];
const r3 = (v) => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1000) / 1000 : v);
const SK = ['mode', 'tick', 'phase', 'pt', 'round', 'w0', 'w1', 'time', 'rng', 'nid', 'win', 'fatal', 'left', 'ringR', 'ringF', 'ringT', 'ringX', 'ringZ', 'ringFX', 'ringFZ', 'ringTX', 'ringTZ', 'ringS', 'ringC', 'ringM'];
export function pack(S, withItems = true) {
  const o = [SK.map((k) => r3(S[k])), S.players.map((p) => PK.map((k) => r3(p[k] ?? 0))), S.ents.map((e) => EK.map((k) => r3(e[k])))];
  if (withItems) o.push(S.items.map((i) => [i.id, i.k, i.x, i.z]));
  return o;
}
export function unpack(o, prev) {
  const S = {}; SK.forEach((k, i) => { S[k] = o[0][i]; });
  S.players = o[1].map((a, i) => { const p = { name: prev.players[i].name, bot: prev.players[i].bot }; PK.forEach((k, j) => { p[k] = a[j]; }); return p; });
  S.ents = o[2].map((a) => { const e = {}; EK.forEach((k, j) => { e[k] = a[j]; }); return e; });
  S.items = o[3] ? o[3].map(([id, k, x, z]) => ({ id, k, x, z })) : prev.items;
  S.events = []; return S;
}
