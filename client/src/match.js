// One running match: steps the simulation (offline) or predicts it and
// reconciles with the server (online), then draws it.
import * as THREE from 'three';
import { FIGHTERS } from '../../sim/fighters.js';
import { createState, step, cloneState, unpack, alive, TICK, COUNT, INTRO, DUEL_X } from '../../sim/sim.js';
import { Bot } from '../../sim/bot.js';
import { SnakeView } from './render/snake.js';
import * as ui from './ui.js';
import { play, heat } from './audio.js';

const DT = 1 / TICK, SFX = { venom: 'venom', fire: 'fire', bolt: 'bolt', shade: 'shade', ice: 'ice', sound: 'sound' };
const EDGE = { deg: Math.PI / 180 };

export class Match {
  constructor(world, fx, o) {
    this.w = world; this.fx = fx; this.me = o.me ?? 0; this.net = o.net; this.attract = o.attract; this.input = o.input; this.onEnd = o.onEnd; this.time = 0; this.acc = 0; this.slow = 1; this.slowT = 0; this.stop = 0; this.cine = null; this.done = false; this.seq = 0; this.pend = []; this.oth = [];
    this.S = createState({ mode: o.mode, seed: o.seed ?? 1, players: o.players }); if (o.st) this.S = unpack(o.st, this.S);
    this.names = o.players; const ry = (this.ry = o.mode === 'royale'); this.bots = o.net ? [] : o.players.map((p, i) => (p.bot ? new Bot(i, p.skill ?? 0.5) : null));
    world.setArena(o.mode); fx.clear(); this.prev = this.S.players.map((p) => ({ x: p.x, y: p.y, z: p.z, a: p.a })); this.err = this.S.players.map(() => ({ x: 0, y: 0, z: 0 }));
    this.v = o.players.map((p, i) => new SnakeView(world.scene, p.f, { lo: ry && (world.mobile || i !== this.me), rich: !ry && !world.mobile, shadows: true })); this.ready = Promise.all(this.v.map((v) => v.loading)); this.cam0 = true; if (!this.attract) { ui.hudInit(this.S, this.me); this.input.reset(); this.input.on = true; if (this.S.phase === 'intro') this.intro(); }
    this.watch = this.me; this.lastN = 0;
  }
  intro() { const P = this.S.players; if (this.ry) ui.call('Ten enter', 'Eat, grow, and stay inside the ring', '', 2100); else ui.call(`${FIGHTERS[P[0].f].name} vs ${FIGHTERS[P[1].f].name}`, `${P[0].name} against ${P[1].name}`, '', 2100); play('hiss'); }

  update(dt) {
    this.time += dt; if (this.stop > 0) { this.stop -= dt; this.draw(dt * 0.05); return; }
    if (this.slowT > 0) { this.slowT -= dt; if (this.slowT <= 0) this.slow = 1; }
    this.acc += Math.min(dt, 0.25) * (this.net ? 1 : this.slow); let n = 0; while (this.acc >= DT && n++ < 6) { this.acc -= DT; this.tick(); if (this.stop > 0) break; } if (n > 6) this.acc = 0; this.draw(dt * (this.net ? 1 : this.slow));
  }
  tick() {
    const S = this.S; S.players.forEach((p, i) => { const q = this.prev[i]; q.x = p.x; q.y = p.y; q.z = p.z; q.a = p.a; });
    if (this.net) {
      const inp = this.input.sample(); this.seq++; this.net.send({ t: 'i', s: this.seq, ...inp }); this.pend.push({ s: this.seq, i: inp }); if (this.pend.length > 45) this.pend.shift(); const ins = this.oth.slice(); ins[this.me] = inp; step(S, ins); this.count(); return;
    }
    const ins = S.players.map((_, i) => (this.bots[i] ? { ...this.bots[i].think(S) } : i === this.me && !this.attract ? this.input.sample() : null)); step(S, ins); this.events(S.events); this.count();
  }
  snap(m) { // authoritative state arrived
    if (m.st[0][1] < (this.srvTick || 0)) return; this.srvTick = m.st[0][1]; const old = this.S.players; const N = unpack(m.st, this.S); this.oth = m.in.map(([x, z, b]) => ({ x, z, b })); this.pend = this.pend.filter((p) => p.s > m.a);
    this.events(m.ev, N); for (const p of this.pend) { const ins = this.oth.slice(); ins[this.me] = p.i; step(N, ins); }
    N.events = []; N.players.forEach((p, i) => { const o = old[i], e = this.err[i], q = this.prev[i], dx = p.x - o.x, dy = p.y - o.y, dz = p.z - o.z; q.x += dx; q.y += dy; q.z += dz; e.x -= dx; e.y -= dy; e.z -= dz; if (Math.hypot(e.x, e.z) > 3.5) e.x = e.y = e.z = 0; }); this.S = N;
  }
  count() { const S = this.S; if (this.attract) return; if (S.phase === 'count') { const n = 3 - Math.floor(S.pt / (COUNT / 3)); if (n !== this.lastN && n > 0) { this.lastN = n; ui.call(String(n), '', 'n', 900); play('count', 0); } } else this.lastN = 0; }

  events(E, N = this.S) {
    for (const e of E) {
      this.fx.event(e, N); if (this.attract) { if (e.k === 'phase' && e.e === 'over') this.over(); continue; } const mine = e.a === this.me, onMe = e.t === this.me, P = N.players, near = !this.ry || e.x === undefined || Math.hypot(e.x - this.w.camT.x, e.z - this.w.camT.z) < 17;
      const nm = (i) => (i === this.me ? 'You' : P[i]?.name || 'The ring');
      switch (e.k) {
        case 'hit': if (this.v[e.t]) this.v[e.t].flash = 1; if (near) { play(e.h ? 'heavy' : 'hit'); if (e.h) play(SFX[e.e]); } if (mine) ui.hits(e.n, e.c ? 'from behind' : 'hits', !this.ry && this.me === 1); if (!this.net && !this.ry) this.stop = e.h ? 0.085 : 0.035; if (onMe && navigator.vibrate) navigator.vibrate(e.h ? 30 : 12); break;
        case 'block': if (near) play('block'); break; case 'parry': case 'counter': if (near) play('parry'); if (mine && e.k === 'counter') ui.hits(0, 'Countered!'); if (e.k === 'parry' && onMe) ui.hits(0, 'Parried!', !this.ry && this.me === 1); if (!this.net && !this.ry) this.stop = 0.12; break;
        case 'crush': if (near) { play('heavy'); play('parry'); } if (onMe) ui.hits(0, 'Guard broken'); break;
        case 'zone': if (near) play({ geyser: 'fire', meteor: 'fire', caldera: 'fire', bolt: 'bolt', decoy: 'shade', spikes: 'ice', ring: 'sound', sink: 'thud' }[e.e], 0.06); break;
        case 'shoot': if (near) play({ venom: 'venom', orb: 'bolt', bell: 'tail', tornado: 'tail' }[e.e]); break;
        case 'tele': case 'veil': if (near) play('shade'); break; case 'jolt': case 'chain': if (near) play('bolt'); break; case 'detonate': play('venom'); play('fire'); break; case 'freeze': case 'thaw': case 'squeeze': case 'grab': if (near) play('ice'); break; case 'gong': play('sound'); break;
        case 'combo': if (mine) play('hiss'); break; case 'ult': if (near) play('ult'); if (!this.ry || mine) { ui.call('', FIGHTERS[P[e.a].f].moves.ult.name, '', 1000); this.zoom = { i: e.a, t: 0.6 }; } break;
        case 'dash': if (near) play('dash'); break; case 'jump': if (near) play('jump'); break; case 'thud': if (near) play('thud'); break; case 'item': if (mine) play('item'); break; case 'lvl': if (onMe) { play('lvl'); ui.hits(0, `Level ${e.n}`); } break;
        case 'ring': if (this.ry) { ui.call('', 'The ring is closing', '', 1600); play('sound'); } break; case 'time': ui.call('Time', '', '', 1000); break;
        case 'ko': play('ko'); this.slowT = 0.9; this.slow = 0.3; if (!e.last) ui.call('Down', `${nm(e.a)} ${e.a === this.me ? 'take' : 'takes'} the round`, 'g', 2200); break;
        case 'elim': if (near) play('ko'); ui.feed(e.a >= 0 ? `${nm(e.a)} got ${e.t === this.me ? 'you' : P[e.t].name}` : `${nm(e.t)} ${onMe ? 'were' : 'was'} lost to the ring`); if (onMe) { this.watch = e.a >= 0 ? e.a : N.players.find(alive)?.i ?? 0; ui.call(`${ord(e.place)} place`, 'Watching the rest of the fight', '', 2400); this.onOut?.(e.place); } break;
        case 'fatal': this.cine = { t: 0, a: e.a, b: e.t }; ui.call(FIGHTERS[P[e.a].f].fatal.name, '', 'cine g', 3900); document.querySelector('#hud').classList.add('cine'); play('ult'); this.input.on = false; break;
        case 'execHit': play('ko'); play(SFX[FIGHTERS[P[e.a].f].element]); play('heavy'); if (navigator.vibrate) navigator.vibrate([40, 30, 90]); break;
        case 'phase': if (e.e === 'fight') { ui.call('Strike!', '', 'g', 750); play('strike'); heat(1); } if (e.e === 'finish') { const w = N.win === this.me; ui.call('Finish it', w ? 'Tap Power' : '', 'top', 2200); play('sound'); } if (e.e === 'count' && !this.ry) { this.fx.clear(); if (N.round > 1) this.err.forEach((q) => { q.x = q.y = q.z = 0; }); } if (e.e === 'over') this.over(); break;
        default:
      }
      if (e.k === 'phase' && e.e !== 'fight') heat(0);
    }
  }
  over() { if (this.done) return; this.done = true; const S = this.S; if (!this.attract) { play('sound'); } setTimeout(() => { if (!this.dead) this.onEnd?.(this.S, S); }, this.attract ? 1500 : 2100); }

  draw(dt) {
    const S = this.S, al = Math.min(1, this.acc / DT), k = Math.exp(-dt * 11), W = this.w; const P = S.players;
    P.forEach((p, i) => {
      const q = this.prev[i], e = this.err[i], v = this.v[i]; e.x *= k; e.y *= k; e.z *= k; let far = Math.hypot(p.x - q.x, p.z - q.z) > 2.5; const f = far ? 1 : al; let da = p.a - q.a; while (da > Math.PI) da -= 6.2832; while (da < -Math.PI) da += 6.2832;
      const o = (v.v = { ...p, x: q.x + (p.x - q.x) * f + e.x, y: Math.max(0, q.y + (p.y - q.y) * f + e.y), z: q.z + (p.z - q.z) * f + e.z, a: q.a + da * f, n: p.n + al, royale: this.ry, me2: i === this.me });
      o.win = S.phase === 'over' && S.win === i; o.intro = S.phase === 'intro' ? Math.sin(Math.min(1, S.pt / INTRO) * Math.PI) : 0; if (this.ry) { const c = W.camT; o.away = Math.abs(o.x - c.x) > 24 || Math.abs(o.z - c.z) > 24; } if (S.phase === 'fight' && p.s === 'atk' && !this.attract && p.n === 1 && v.swing !== p.mk + S.tick) { v.swing = p.mk + S.tick; const m = FIGHTERS[p.f].moves[p.mk]; if (!o.away) play(['tail', 'spin', 'slam', 'stomp'].includes(m.anim) ? 'tail' : 'bite', 0.05); if (m.counter) play('rattle'); }
      v.update(o, dt, this.time);
    });
    this.camera(dt); W.ring.visible = W.toxic.visible = this.ry && S.ringR < 37.9; if (this.ry) { W.ring.position.x = S.ringX; W.ring.position.z = S.ringZ; W.ring.scale.set(Math.max(0.05, S.ringR), 1, Math.max(0.05, S.ringR)); W.ring.material.uniforms.r.value = S.ringR; W.toxic.material.uniforms.c.value.set(S.ringX, S.ringZ, S.ringR); }
    this.fx.sync(S, this.v, dt, this.time); if (!this.attract) { ui.hud(S, this.me); if (this.ry) this.tags(); }
  }
  camera(dt) {
    const W = this.w, S = this.S, asp = W.cam.aspect, T = this.T || (this.T = { p: new THREE.Vector3(), t: new THREE.Vector3() }); let fov = 42, sp = 6;
    if (this.ry) {
      if (this.watch !== undefined && !alive(S.players[this.watch])) this.watch = alive(S.players[this.me]) ? this.me : (S.players.find(alive)?.i ?? this.watch); const v = this.v[this.watch].v, o = asp < 1; fov = o ? 54 : 44; const h = (o ? 15 : 12.5) + (v.lvl - 1) * 0.5; T.t.set(v.x + v.vx * 0.18, 0.7, v.z + v.vz * 0.12 - (o ? -1.2 : 0.2)); T.p.set(T.t.x, h, T.t.z + h * 0.78); sp = 7; if (S.phase === 'intro' || S.phase === 'count') { const q = S.phase === 'intro' ? 1 - S.pt / INTRO : 0; T.p.y += q * 16; T.p.z += q * 14; }
    } else {
      const [a, b] = this.v.map((v) => v.v), mid = (a.x + b.x) / 2, sep = Math.abs(a.x - b.x), port = asp < 1; fov = port ? 58 : 40; const need = (sep / 2 + (port ? 2.6 : 3.6)) / (Math.tan((fov / 2) * EDGE.deg) * asp), d = Math.max(port ? 9 : 8.6, need), hi = Math.max(a.y, b.y); T.t.set(THREE.MathUtils.clamp(mid, -DUEL_X + 3, DUEL_X - 3), (port ? 1.75 : 1.2) + hi * 0.35 - (port ? d * 0.17 : 0), 0); T.p.set(T.t.x * 0.92, 2.7 + d * 0.06 + hi * 0.2, d); sp = 8;
      if (this.attract) { const q = this.time * 0.09; T.p.x += Math.sin(q) * 5; T.p.z = d * 1.05; T.t.x += asp > 1 ? 1.4 : 0; if (port) T.t.y += 0.7; } if (S.phase === 'intro' && !this.attract) { const h = S.pt < INTRO / 2 ? a : b, sd = h === a ? 1 : -1; fov = port ? 62 : 40; T.t.set(h.x + 0.4 * sd, 2.1, 0); T.p.set(h.x + 4.6 * sd, 2.3, 5.2); sp = 5; }
      if (this.cine) { const c = this.cine; c.t += dt; const A = this.v[c.a].v, B = this.v[c.b].v, x = (A.x + B.x) / 2, q = 0.5 + c.t * 0.42, r = c.t < 1.3 ? 6.6 : 8.6; T.t.set(c.t < 1.3 ? A.x * 0.4 + B.x * 0.6 : x, 1.8, 0); T.p.set(x + Math.sin(q) * r * (A.x < B.x ? -1 : 1), 1.7 + c.t * 0.3, Math.cos(q) * r); fov = port ? 72 : 44; sp = 5; } else if (S.phase === 'over' && S.win >= 0) { const v = this.v[S.win].v; T.t.set(v.x, 1.9, 0); T.p.set(v.x + Math.cos(v.a) * 2.4, 2.2, port ? 9 : 6.6); sp = 2.4; }
      if (this.zoom) { this.zoom.t -= dt; const v = this.v[this.zoom.i].v; T.t.lerp(new THREE.Vector3(v.x, 2, 0), 0.5); T.p.lerp(new THREE.Vector3(v.x, 2.4, 5), 0.42); if (this.zoom.t <= 0) this.zoom = null; }
    }
    const f = this.cam0 ? 1 : 1 - Math.exp(-dt * sp); W.camP.lerp(T.p, f); W.camT.lerp(T.t, f); W.fov += (fov - W.fov) * f; this.cam0 = false; this.focus = W.camT;
  }
  tags() { const els = document.querySelectorAll('.tag'), c = this.w.cam, q = (this._q ||= new THREE.Vector3()); this.v.forEach((v, i) => { const e = els[i], p = v.v; if (!e) return; const off = !alive(p) || p.away || (p.veil > 0 && i !== this.me); if (off) { if (!e.hidden) e.hidden = true; return; } q.set(v.headP.x, v.headP.y + 1, v.headP.z).project(c); e.hidden = false; e.style.transform = `translate(${((q.x + 1) / 2) * innerWidth}px,${((1 - q.y) / 2) * innerHeight - 22}px)`; const h = Math.round((p.hp / p.mhp) * 50) * 2; if (e._h !== h) { e._h = h; e.lastElementChild.firstElementChild.style.width = `${h}%`; } }); }
  dispose() { this.dead = true; this.v.forEach((v) => v.dispose()); this.fx.clear(); if (this.input) this.input.on = false; heat(0); }
}
export const ord = (n) => `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10 > 3 ? 0 : n % 10]}`;

// Fighter preview on the select screen.
export class Preview {
  constructor(w, fx, f) { this.w = w; this.fx = fx; this.time = 0; w.setArena('duel'); fx.clear(); this.set(f); this.T = new THREE.Vector3(); }
  set(f) { if (this.v?.f === f) return; this.v?.dispose(); this.f = f; this.v = new SnakeView(this.w.scene, f, { rich: !this.w.mobile }); this.m = null; this.v.loading.then(() => { this.act = { mk: 'pow', n: 0, soft: 1 }; }); }
  move(mk) { this.act = { mk, n: 0 }; }
  update(dt) {
    this.time += dt; const W = this.w, F = FIGHTERS[this.f], v = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, a: 0.0, s: 'idle', n: 0, d: 0, mk: '', f: this.f, i: 0, lvl: 1, res: 60, me: 0, venom: 0, chill: 0, burn: 0, veil: 0, inv: 0, hp: 1, mhp: 1, rage: 0, haste: 0, shield: 0, dk: 0, me2: 1 };
    const S = { players: [v], ents: [], items: [] }; if (this.act) { const m = F.moves[this.act.mk], d = m.su + m.ac + m.rc; const was = this.act.n; this.act.n += dt * TICK * 0.8; if (this.act.soft) { v.intro = Math.sin(Math.min(1, this.act.n / 45) * Math.PI); if (this.act.n > 45) this.act = null; } else { Object.assign(v, { s: 'atk', mk: this.act.mk, n: this.act.n, d }); if (this.act.mk === 'ult' && was === 0) this.fx.event({ k: 'ult', a: 0, x: 0, z: 0 }, S); if (was < m.su && this.act.n >= m.su) { play({ venom: 'venom', fire: 'fire', bolt: 'bolt', shade: 'shade', ice: 'ice', sound: 'sound' }[F.element]); if (m.zone) this.fx.zone({ e: m.zone.k, x: m.zone.at === 'self' ? 0 : 3.2, z: 0, r: m.zone.r }, F.element); if (m.veil) this.fx.event({ k: 'veil', x: 0, z: 0 }, S); if (m.fx) this.fx.shock(1.5, 0.15, 0, 2.6, F.element); } if (m.veil && this.act.n > m.su) v.veil = 1; if (this.act.n > d) this.act = null; } }
    this.v.update((this.v.v = v), dt, this.time); const asp = W.cam.aspect, port = asp < 1, q = Math.sin(this.time * 0.35) * 0.35; W.fov = port ? 50 : 36; const r = port ? 14.5 : 9.6; W.camT.lerp(this.T.set(-0.3, port ? -2.7 : 0.95, 0), 0.12); W.camP.lerp(new THREE.Vector3(Math.sin(0.42 + q) * r, port ? 2.2 : 2.5, Math.cos(0.42 + q) * r), 0.12); this.focus = W.camT; this.fx.sync(S, [this.v], dt, this.time);
  }
  dispose() { this.v.dispose(); this.fx.clear(); }
}
