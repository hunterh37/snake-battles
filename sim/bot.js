// Bot brain. Lives outside the sim state so prediction never needs it.
import { FIGHTERS } from './fighters.js';
import { alive, ROCKS } from './sim.js';

const KEY = { B: 1, T: 2, P: 4 };
export class Bot {
  // skill 0..1: reaction time, combo knowledge and blocking all follow from it.
  constructor(slot, skill = 0.5) { this.i = slot; this.k = skill; this.t = 0; this.plan = ''; this.gap = 0; this.out = { x: 0, z: 0, b: 0 }; this.guard = 0; this.strafe = 1; this.go = 0; this.wx = 0; this.wz = 0; }

  think(S) {
    const p = S.players[this.i], o = this.out; o.b = 0;
    if (!p || !alive(p)) { o.x = o.z = 0; return o; }
    if (S.phase === 'finish' && S.win === this.i) {
      const T = S.players[1 - this.i]; o.x = Math.abs(T.x - p.x) > 3 ? Math.sign(T.x - p.x) : 0; o.z = 0;
      if (S.pt > 45 && S.pt % 8 === 0) o.b = 4; return o;
    }
    if (S.phase !== 'fight') { o.x = o.z = 0; return o; }
    const duel = S.mode === 'duel', M = FIGHTERS[p.f].moves;
    let T = null, bd = 99;
    for (const q of S.players) { if (q === p || !alive(q) || q.veil > 0) continue; const d = Math.hypot(q.x - p.x, q.z - p.z) - (q.hp < 25 ? 2 : 0); if (d < bd) { bd = d; T = q; } }
    const d = T ? Math.hypot(T.x - p.x, T.z - p.z) : 99;
    const ux = T ? (T.x - p.x) / (d || 1) : 0, uz = T ? (T.z - p.z) / (d || 1) : 0;
    this.t--; this.gap--; this.guard--; this.go--;

    // react to an incoming strike
    if (T && d < 4.2 && T.s === 'atk' && T.n === 2 && p.s === 'idle' && Math.random() < 0.14 + this.k * 0.5) {
      const mv = M && FIGHTERS[T.f].moves[T.mk];
      if (duel && mv.h === 'low' && Math.random() < 0.3) { o.z = -1; return o; }
      if (duel && mv.h === 'high' && Math.random() < 0.3) { this.duck = 9; } else this.guard = 7 + Math.random() * 12;
    }
    for (const e of S.ents) {
      if (e.o === this.i) continue;
      const ed = Math.hypot(e.x - p.x, e.z - p.z);
      if (e.ty === 'p' && ed < 3.4 && Math.random() < this.k * 0.35) this.guard = 8;
      if (e.ty === 'z' && e.t < 0 && ed < 2.4 && Math.random() < 0.15 + this.k * 0.3) { this.go = 10; const l = ed || 1; this.wx = -(e.x - p.x) / l || 1; this.wz = -(e.z - p.z) / l; }
    }
    if (this.guard > 0) { o.x = o.z = 0; o.b = 8; return o; }
    if (this.duck > 0) { this.duck--; o.x = 0; o.z = 1; if (this.duck === 1 && Math.random() < 0.6) o.b = 1; return o; }

    // play out a planned string, one tap every few ticks
    if (this.plan && T) {
      o.x = duel ? 0 : ux * 0.4; o.z = duel ? 0 : uz * 0.4;
      if (this.gap <= 0) {
        const waiting = p.s === 'atk' && !p.con; // only continue a string that landed
        if (!waiting || Math.random() < 0.15) { o.b = KEY[this.plan[0]]; this.plan = this.plan.slice(1); this.gap = 4 + Math.round((1 - this.k) * 4); }
      }
      if (p.s === 'hit' || p.s === 'air' || d > 5) this.plan = '';
      return o;
    }
    if (T && p.me >= 100 && d < (M.ult.range || 5) - 0.6 && Math.random() < 0.05 + this.k * 0.1) { o.b = 16; return o; }
    if (T && p.cd === 0 && d < (M.pow.range || 4) - 0.3 && Math.random() < 0.012 + this.k * 0.04) { o.b = 4; return o; }
    if (T && d < 3.1 && this.t <= 0) {
      this.t = 8 + Math.random() * (34 - this.k * 24) + Math.max(0, 0.4 - this.k) * 90;
      const r = Math.random();
      this.plan = r < 0.25 + this.k * 0.5 ? FIGHTERS[p.f].combos[Math.floor(Math.random() * 3)][0] : r < 0.8 ? 'BB' : 'T';
      this.gap = 0; return o;
    }

    // movement
    if (duel) {
      if (this.go > 0) { o.x = this.wx > 0 ? 1 : -1; o.z = 0; return o; }
      const want = this.t > 12 && this.k > 0.3 ? 3.6 : 2.3;
      o.x = d > want ? Math.sign(ux) : d < want - 1 ? -Math.sign(ux) : 0; o.z = 0;
      if (Math.random() < 0.004) o.z = -1;
      if (d > 6 && Math.random() < 0.012) o.b = 8;
      return o;
    }
    let gx = 0, gz = 0;
    const rx = p.x - S.ringX, rz = p.z - S.ringZ, rd = Math.hypot(rx, rz);
    if (rd > S.ringR - 2.5) { gx = -rx / (rd || 1); gz = -rz / (rd || 1); } else if (this.go > 0) { gx = this.wx; gz = this.wz; } else {
      const weak = p.hp < p.mhp * 0.35;
      let it = null, id = weak ? 16 : 8;
      for (const q of S.items) { const l = Math.hypot(q.x - p.x, q.z - p.z); if (l < id && Math.hypot(q.x - S.ringX, q.z - S.ringZ) < S.ringR - 1) { id = l; it = q; } }
      if (T && d < 10 && !weak) {
        if (Math.random() < 0.02) this.strafe *= -1;
        const w = this.t > 10 ? 4 : 2.2, k = d > w ? 1 : -0.6; gx = ux * k - uz * 0.55 * this.strafe; gz = uz * k + ux * 0.55 * this.strafe;
      } else if (it) { gx = (it.x - p.x) / (id || 1); gz = (it.z - p.z) / (id || 1); if (weak && T && d < 7) { gx -= ux * 0.8; gz -= uz * 0.8; } } else if (T) { gx = weak && d < 12 ? -ux : ux; gz = weak && d < 12 ? -uz : uz; }
    }
    for (const r of ROCKS) { // steer round columns
      const dx = p.x - r[0], dz = p.z - r[1], l = Math.hypot(dx, dz); if (l < r[2] + 2.2) { const s = (r[2] + 2.2 - l) * 0.7; gx += dx / l * s - dz / l * 0.3; gz += dz / l * s + dx / l * 0.3; }
    }
    const l = Math.hypot(gx, gz) || 1; o.x = gx / l; o.z = gz / l;
    return o;
  }
}
