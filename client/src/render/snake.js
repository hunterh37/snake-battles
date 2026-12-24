// One animated snake: a spline-posed body with a sculpted head, jaw, tongue and
// tail weapon. Poses are 15 control points in the fighter's local frame
// (x forward, y up, z side), ordered from tail tip to neck.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FIGHTERS } from '../../../sim/fighters.js';
import { LOOK, skinMaterial } from './skin.js';

const K = 15, N = 60, SIDES = 14, HS = 1.12;
const loader = new GLTFLoader(), models = {};
export function loadModel(id, lo) {
  const k = id + (lo ? '-lo' : '');
  return (models[k] ||= loader.loadAsync(`${import.meta.env.BASE_URL}models/${k}.glb`).then((g) => {
    const o = {}; g.scene.traverse((m) => {
      if (!m.isMesh) return; // positions are stored as int16 at half scale
      const p = m.geometry.attributes.position, f = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { f[i * 3] = p.getX(i) * 2; f[i * 3 + 1] = p.getY(i) * 2; f[i * 3 + 2] = p.getZ(i) * 2; }
      m.geometry.setAttribute('position', new THREE.BufferAttribute(f, 3)); o[m.name] = m.geometry;
    }); return o;
  }).catch((e) => { delete models[k]; throw e; }));
}

const P = (s) => s.trim().split(/\s*;\s*/).map((t) => t.split(/\s+/).map(Number));
const COIL = P('-2.9 1.15 .5;-2.6 .5 .75;-1.8 .3 1.15;-.75 .3 1.15;.05 .32 .5;.0 .34 -.55;-.75 .38 -1.15;-1.65 .5 -.8;-1.85 .66 .1;-1.25 .86 .7;-.5 1.0 .35;-.3 1.45 .0;-.42 1.95 0;-.25 2.35 0;.12 2.5 0');
const SLITH = P('-6.6 .25 0;-6 .28 0;-5.4 .32 0;-4.8 .36 0;-4.2 .4 0;-3.6 .42 0;-3.0 .42 0;-2.4 .42 0;-1.9 .42 0;-1.4 .45 0;-.95 .6 0;-.6 .95 0;-.35 1.35 0;0 1.65 0;.4 1.75 0');
const FLAT = P('-4.2 .2 .9;-3.9 .24 .3;-3.4 .28 -.5;-2.8 .3 -.9;-2.1 .34 -.5;-1.6 .36 .3;-1.0 .38 .9;-.3 .38 .8;.1 .38 .1;.5 .38 -.6;1.0 .38 -.8;1.5 .36 -.4;1.8 .36 0;2.1 .34 .25;2.4 .34 .3');
const AIR = P('-1.9 .2 .2;-1.8 .6 .1;-1.6 1.0 0;-1.3 1.35 -.1;-1.0 1.65 -.2;-.7 1.85 -.2;-.4 1.95 -.1;-.1 1.95 0;.2 1.9 .1;.5 1.75 .1;.75 1.5 .1;.95 1.2 0;1.1 .9 0;1.2 .6 0;1.25 .3 0');
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

function spike(kind) { // small geometry repeated along the back
  const g = kind === 'crystal' ? new THREE.ConeGeometry(0.17, 1, 6, 1) : kind === 'fin' ? new THREE.ConeGeometry(0.34, 1, 4, 1) : kind === 'ring' ? new THREE.TorusGeometry(0.47, 0.055, 8, 22) : kind === 'plate' ? new THREE.SphereGeometry(0.3, 10, 6) : new THREE.ConeGeometry(0.15, 1, 7, 3);
  if (kind === 'ring') g.rotateY(Math.PI / 2); else if (kind === 'plate') g.scale(1.15, 0.5, 1); else { g.translate(0, 0.42, 0); if (kind === 'fin') g.scale(1, 1, 0.14); }
  const p = g.attributes.position; if (kind === 'horn' || kind === 'fin') for (let i = 0; i < p.count; i++) { const y = Math.max(0, p.getY(i)); p.setX(i, p.getX(i) - y * y * 0.55); }
  g.computeVertexNormals(); return kind === 'crystal' ? g.toNonIndexed() : g;
}
const BACK = {
  khepra: { k: 'ring', at: [0.24, 0.42, 0.6, 0.76], s: () => 1, c: '#f0a51e', e: 0.02, m: 0.9, r: 0.22 },
  magmaw: { k: 'horn', at: [0.2, 0.28, 0.36, 0.44, 0.52, 0.6, 0.67, 0.74, 0.8, 0.86, 0.91], s: (t) => 0.35 + 0.55 * Math.sin(t * 3), c: '#2a1b1a', e: 0.12, m: 0.1, r: 0.6 },
  volta: { k: 'fin', at: [0.22, 0.3, 0.38, 0.46, 0.54, 0.62, 0.7, 0.77, 0.83, 0.89, 0.94], s: (t) => 0.35 + 0.5 * t, c: '#1a6fa3', e: 0.45, m: 0.2, r: 0.3 },
  nyx: { k: 'fin', at: [0.7, 0.77, 0.83, 0.88, 0.93], s: (t) => (t - 0.55) * 1.8, c: '#241833', e: 0.35, m: 0.2, r: 0.35 },
  borea: { k: 'crystal', at: [0.25, 0.33, 0.41, 0.48, 0.55, 0.62, 0.68, 0.74, 0.8, 0.85, 0.9], s: (t) => 0.4 + 0.6 * Math.abs(Math.sin(t * 19)), c: '#a9e2f7', e: 0.1, m: 0, r: 0.08 },
  dustbell: { k: 'plate', at: [0.3, 0.38, 0.46, 0.54, 0.62, 0.69, 0.76, 0.82, 0.88, 0.93], s: (t) => 0.7 + t * 0.4, c: '#eedfbb', e: 0, m: 0, r: 0.6 },
};

const eyeMat = (c) => new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Color(c) }, k: { value: 1 }, fog: { value: 0 } },
  vertexShader: 'varying vec3 p; varying vec3 n; void main(){ p=position; n=normalize(normalMatrix*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: 'uniform vec3 c; uniform float k; varying vec3 p; varying vec3 n; void main(){ vec3 q=normalize(p); float slit=smoothstep(.05,.13,abs(q.x)*(1.+1.5*abs(q.y))); float iris=smoothstep(.0,.9,length(q.xy)); vec3 col=c*mix(1.5,.45,iris)*slit*k; col+=vec3(3.)*smoothstep(.985,.995,dot(q,normalize(vec3(.35,.5,.8)))); gl_FragColor=vec4(col,1.); }' });

const T3 = () => new THREE.Vector3();
const M = new THREE.Matrix4(), a1 = T3(), a2 = T3(), a3 = T3(), a4 = T3(), Q = new THREE.Quaternion(), ONE = T3();

export class SnakeView {
  constructor(scene, f, { lo = false, rich = true, shadows = true } = {}) {
    this.f = f; this.id = FIGHTERS[f].id; this.scene = scene; this.lo = lo;
    const L = LOOK[this.id], sz = FIGHTERS[f].size; this.size = sz; this.look = L; this.girth = L.girth;
    this.U = { uGlow: { value: new THREE.Color(L.glow) }, uRim: { value: new THREE.Color(L.rim) }, uTint: { value: new THREE.Color('#000') }, uTintK: { value: 0 }, uTime: { value: 0 }, uHeat: { value: 2.2 }, uFlash: { value: 0 }, uVeil: { value: 0 }, uIce: { value: 0 }, uDis: { value: 0 }, uDisC: { value: new THREE.Color(L.glow) }, uRimK: { value: 0.55 } };
    this.g = new THREE.Group(); scene.add(this.g);
    this.mBody = skinMaterial(this.id, this.U, 'body', rich); this.mSculpt = skinMaterial(this.id, this.U, 'sculpt', rich);
    // body mesh
    const nv = N * (SIDES + 1), g = (this.geo = new THREE.BufferGeometry());
    this.pos = new Float32Array(nv * 3); this.nor = new Float32Array(nv * 3); const sk = new Float32Array(nv * 2), idx = [];
    for (let i = 0; i < N; i++) for (let j = 0; j <= SIDES; j++) { const q = i * (SIDES + 1) + j; sk[q * 2] = i / (N - 1); sk[q * 2 + 1] = (j / SIDES) * 2 - 1; if (i < N - 1 && j < SIDES) { const b = q + SIDES + 1; idx.push(q, q + 1, b, q + 1, b + 1, b); } }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('sk', new THREE.BufferAttribute(sk, 2)); g.setIndex(idx);
    this.body = new THREE.Mesh(g, this.mBody); this.body.frustumCulled = false; this.body.castShadow = shadows; this.body.receiveShadow = shadows; this.g.add(this.body);
    this.head = new THREE.Group(); this.tail = new THREE.Group(); this.g.add(this.head, this.tail);
    // back ornaments
    const B = (this.back = BACK[this.id]); this.mBack = new THREE.MeshStandardMaterial({ color: B.c, emissive: L.glow, emissiveIntensity: B.e, metalness: B.m, roughness: B.r, flatShading: B.k === 'crystal' });
    this.spk = new THREE.InstancedMesh(spike(B.k), this.mBack, B.at.length); this.spk.frustumCulled = false; this.spk.castShadow = shadows; this.g.add(this.spk);
    this.c = COIL.map((p) => p.slice()); this.w = Array.from({ length: K }, () => T3()); this.n = Array.from({ length: N }, () => T3());
    this.fwd = new THREE.Vector3(1, 0, 0); this.hq = new THREE.Quaternion(); this.jaw = 0; this.hood = 0; this.mv = 0; this.ph = Math.random() * 6; this.first = true; this.flash = 0; this.tailP = T3(); this.headP = T3(); this.dis = 0; this.roll = 0; this.look2 = 0; this.ready = false;
    this.loading = this.load(shadows);
  }

  async load(shadows) {
    let o; try { o = await loadModel(this.id, this.lo); } catch { return; }
    if (this.dead) return;
    const mk = (k, m = this.mSculpt) => { const x = new THREE.Mesh(o[k], m); x.castShadow = shadows; x.receiveShadow = shadows; x.frustumCulled = false; return x; };
    const s = HS * this.size; this.head.add(mk('head')); this.jawG = new THREE.Group(); this.jawG.position.set(-0.3, -0.08, 0); const jm = mk('jaw'); jm.position.set(0.3, 0.08, 0); this.jawG.add(jm);
    this.tongue = mk('tongue'); this.tongue.position.set(0.55, 0.06, 0); this.jawG.add(this.tongue); this.head.add(this.jawG); this.head.scale.setScalar(s);
    const len = { khepra: 0.92, magmaw: 0.95, volta: 1.08, nyx: 1.2, borea: 0.98, dustbell: 0.95 }[this.id];
    this.eyeM = eyeMat(this.look.eye); const eg = new THREE.SphereGeometry(0.108, 16, 12);
    for (const z of [1, -1]) { const e = new THREE.Mesh(eg, this.eyeM); e.position.set(0.18 * len, 0.2, z * 0.352); e.rotation.y = z > 0 ? 0.3 : Math.PI - 0.3; e.rotation.z = -0.12 * z; this.head.add(e); }
    const t = mk('tail'); t.scale.setScalar(s * 0.92); this.tail.add(t); this.ready = true;
  }

  // v: interpolated player, o: opponent view (for wrapping grabs), dt seconds
  update(v, dt, time, o) {
    const U = this.U, sz = this.size, big = 1 + (v.lvl - 1) * 0.07; U.uTime.value = time; const gone = v.s === 'gone' || (v.royale && v.s === 'dead' && v.n > 40); this.g.visible = !v.away && (!gone || this.dis < 1);
    if (!this.g.visible) { this.first = true; return; }
    const F = FIGHTERS[this.f], m = v.mk ? F.moves[v.mk] : null, C = this.c, ice = v.s === 'ice';
    const spd = Math.hypot(v.vx, v.vz); this.mv += ((spd > 1.2 && v.s !== 'hit' ? 1 : 0) - this.mv) * Math.min(1, dt * 9); if (!ice) this.ph += dt * (3 + spd * 1.6);
    const t = time * 2 + this.f, br = Math.sin(t) * 0.05, ph = this.ph;
    let jaw = 0.06 + 0.03 * Math.sin(t * 0.7), hood = 0.35 + br, yaw = 0, pitch = 0, look = 0.62, rate = 1, rollT = 0, tw = 0;
    const royale = v.royale; let run = this.mv * (royale ? 1 : 0.42);
    if (v.s === 'dash') run = 1;
    for (let i = 0; i < K; i++) {
      const c = COIL[i], s = SLITH[i], q = C[i], wv = Math.sin(ph - i * 0.85) * 0.62 * (1 - i / 17), sw = i > 10 ? Math.sin(t * 0.8 + i * 0.3) * 0.05 * (i - 10) : 0;
      q[0] = lerp(c[0], s[0], run); q[1] = lerp(c[1] + (i > 10 ? br * (i - 9) * 0.35 : 0), s[1], run); q[2] = lerp(c[2] + sw, s[2] + wv, run);
      if (!i) q[1] += Math.sin(t * 1.7) * 0.1;
    }
    const front = (x, y, z, k = 1) => { for (let i = 9; i < K; i++) { const w = Math.pow((i - 8) / 6, 1.5) * k; C[i][0] += x * w; C[i][1] += y * w; C[i][2] += z * w; } };
    const sweep = (th, R, y, k) => { for (let i = 0; i < 9; i++) { const f = i / 8, a = th - f * 0.9, r = lerp(R, 0.5, f); C[i][0] = lerp(C[i][0], Math.cos(a) * r, k); C[i][1] = lerp(C[i][1], lerp(y, 0.4, f), k); C[i][2] = lerp(C[i][2], Math.sin(a) * r, k); } };
    const hy = F.size;
    switch (v.s) {
      case 'atk': {
        const n = v.n, end = m.su + m.ac, w = smooth(0, m.su * 0.75, n) * (1 - smooth(m.su * 0.75, m.su + 0.6, n)), h = smooth(m.su * 0.7, m.su + 0.8, n) * (1 - smooth(end, v.d, n)); rate = 2.4;
        const R = Math.max(1.4, m.reach) - 1.0; const p01 = Math.min(1, Math.max(0, (n - m.su * 0.6) / (end - m.su * 0.6 + 2)));
        switch (m.anim) {
          case 'biteL': case 'biteR': { const s = m.anim === 'biteL' ? 1 : -1; front(-0.8 * w + R * h, 0.35 * w - 0.75 * h, s * (0.7 * w - 0.1 * h)); jaw = 0.95 * w + 0.75 * (1 - smooth(m.su, m.su + 2, n)) * h; rollT = s * 0.4 * w; look = 0.9; break; }
          case 'dive': front(0.9 * h + 0.3, -0.7 * h, 0); pitch = -0.7; jaw = 0.8; break;
          case 'riser': front(-0.3 * w + 1.0 * h, -1.5 * w + 1.1 * h, 0); pitch = -0.5 * w + 0.9 * h; jaw = 0.7; break;
          case 'slam': front(-0.7 * w + R * h, 1.3 * w - 1.35 * h, 0); pitch = 0.5 * w - 0.55 * h; jaw = 0.5; sweep(Math.PI, 2.2, 0.4 + 2 * w, 0.7 * w); break;
          case 'tail': { const th = lerp(Math.PI * 1.02, -Math.PI * 0.75, p01); sweep(th, R + 1.2, 0.75, Math.max(w, h)); front(-0.5 * h, -0.45 * h, -0.5 * h); tw = 1; break; }
          case 'spin': { const turns = m.hits ? 2.5 : 1.3; sweep(Math.PI - p01 * Math.PI * 2 * turns, R + 1.1, 0.9, Math.max(w, h)); yaw = -p01 * 6.283 * Math.ceil(turns - 1); front(-0.3, 0.3 * h, 0); tw = 1; break; }
          case 'spit': front(-0.8 * w + 0.8 * h, 0.25 * w - 0.15 * h, 0); jaw = 1.1 * h + 0.3 * w; hood = 1; look = 0.95; break;
          case 'hood': front(-0.2, 0.65 * Math.max(w, h), 0); hood = 1.25 * Math.max(w, h) + 0.3; look = 1; break;
          case 'beam': front(-0.5 * w + 0.5 * h, 0.4 * Math.max(w, h), Math.sin(time * 30) * 0.05); jaw = 1.15 * h + 0.2; hood = 1.3; look = 1; pitch = -0.2 * h; break;
          case 'roar': front(-0.4 * w + 0.4 * h, -0.7 * w + 0.9 * h, Math.sin(time * 45) * 0.08 * h); jaw = 1.25 * h; hood = 1.3; pitch = 0.45 * h; break;
          case 'stomp': sweep(Math.PI, 2.2, 0.4 + 3.2 * w, Math.max(w, h)); front(0.3 * h, 0.4 * w - 0.4 * h, 0); jaw = 0.6 * h; break;
          case 'dash': for (let i = 0; i < K; i++) { C[i][0] = lerp(C[i][0], SLITH[i][0] + 0.8, h); C[i][1] = lerp(C[i][1], 0.35 + i * 0.05, h); C[i][2] = lerp(C[i][2], Math.sin(i * 1.4 + time * 40) * 0.3, h); } jaw = 0.8 * h; look = 1; rate = 4; break;
          case 'veil': front(-0.6, -1.1 * Math.max(w, h), 0); hood = 0; break;
          case 'flurry': { const j = Math.floor(n / 1.5), r = Math.sin(j * 12.9) * 0.9; front(h * (0.4 + (j % 2) * 1.5), Math.sin(j * 7.7) * 0.7 * h, r * h); jaw = 1 * h; look = 1; rate = 4; break; }
          case 'grab': front(-0.7 * w + 2.0 * h, 0.4 * w - 0.6 * h, 0); jaw = 1 * Math.max(w, h); look = 1; break;
          case 'rattle': { const k = Math.max(w, h) || 1, sh = Math.sin(time * 90) * 0.09; front(-0.5, -0.55, 0); for (let i = 0; i < 5; i++) { C[i][0] = lerp(C[i][0], -1.3 + i * 0.05, k); C[i][1] = lerp(C[i][1], 3.1 - i * 0.62, k); C[i][2] = lerp(C[i][2], 0.9 + (i === 0 ? sh * 2 : i === 1 ? sh : 0), k); } hood = 0.6; break; }
          default: front(R * h, 0, 0);
        } break; }
      case 'grab': { rate = 2.2; const k = smooth(0, 7, v.n), sq = 1 + 0.08 * Math.sin(time * 14); for (let i = 1; i < 13; i++) { const a = i * 1.18 + time * 0.6, r = 0.98 * sq; C[i][0] = lerp(C[i][0], 1.1 + Math.cos(a) * r, k); C[i][1] = lerp(C[i][1], 0.35 + i * 0.17, k); C[i][2] = lerp(C[i][2], Math.sin(a) * r, k); } C[13] = [lerp(C[13][0], 0.3, k), 2.75, 0.2]; C[14] = [lerp(C[14][0], 0.6, k), 3.1, 0]; pitch = -0.7; jaw = 0.7; break; }
      case 'held': for (let i = 0; i < K; i++) { const a = i * 0.5; C[i] = [Math.cos(a) * 0.22, 0.25 + i * 0.17, Math.sin(a) * 0.22]; } front(-0.2, 0.35, Math.sin(time * 26) * 0.12); jaw = 0.95; pitch = 0.6; break;
      case 'guard': front(-0.65, -0.55, 0); for (let i = 4; i < 9; i++) { C[i][0] += 0.65; C[i][1] += 0.35 * (i - 3) * 0.6; } hood = 0.9; look = 1; rate = 2; break;
      case 'dash': look = 1; rate = 3; break;
      case 'hit': { const k = 1 - smooth(0, v.d, v.n); front(-1.25 * k, 0.1 * k, Math.sin(v.n * 1.4) * 0.35 * k); pitch = 0.75 * k; jaw = 0.75 * k; look = 0.4; rate = 2.2; break; }
      case 'stun': case 'dizzy': { const a = time * 4; front(-0.1 + Math.cos(a) * 0.35, -0.5, Math.sin(a) * 0.45); rollT = Math.sin(a) * 0.35; jaw = 0.35; pitch = -0.25; hood = 0; look = 0.7; break; }
      case 'air': for (let i = 0; i < K; i++) { const w = Math.sin(time * 11 + i * 0.7) * 0.18; C[i] = [-AIR[i][0], AIR[i][1] * 0.8, AIR[i][2] + w]; } pitch = 1.1; jaw = 0.85; look = 0.2; hood = 0; rate = 1.4; break;
      case 'down': case 'dead': for (let i = 0; i < K; i++) C[i] = [-FLAT[i][0] * 0.8, FLAT[i][1], FLAT[i][2]]; look = 0; hood = 0; jaw = v.s === 'dead' ? 0.7 : 0.3; rollT = v.s === 'dead' ? 2.7 : 0; rate = 0.7; break;
      default:
        if (v.dk) { front(-0.25, -1.45, 0); for (let i = 7; i < 11; i++) C[i][1] *= 0.6; rate = 2; }
        if (v.y > 0.15) { for (let i = 0; i < 9; i++) { C[i][1] += Math.sin(i * 0.8 + time * 6) * 0.15; C[i][0] -= (8 - i) * 0.12; } front(0.2, -0.1, 0); }
        if (v.win) { front(0, 0.75 + Math.sin(time * 5) * 0.1, 0); hood = 1.3; jaw = 0.9 + 0.25 * Math.sin(time * 9); pitch = 0.45; }
    }
    if (v.intro > 0) { front(0, 0.5 * v.intro, 0); hood = lerp(hood, 1.25, v.intro); jaw = lerp(jaw, 1.1, v.intro); }

    // local pose -> world, with softer follow towards the tail
    const ca = Math.cos(v.a + yaw), sa = Math.sin(v.a + yaw), S = sz * big, kD = ice ? 0 : 1;
    const snap = this.first || Math.abs(this.w[K - 1].x - v.x) + Math.abs(this.w[K - 1].z - v.z) > 9;
    for (let i = 0; i < K; i++) {
      const c = C[i], x = v.x + (c[0] * ca - c[2] * sa) * S, z = v.z + (c[0] * sa + c[2] * ca) * S, y = v.y + Math.max(c[1], 0.12 * this.girth) * S;
      if (snap) { this.w[i].set(x, y, z); continue; }
      const k = kD * (1 - Math.exp(-dt * (tw && i < 9 ? 38 : lerp(royale ? 5 : 10, 24, i / (K - 1)) * rate))); const w = this.w[i]; w.x += (x - w.x) * k; w.y += (y - w.y) * k; w.z += (z - w.z) * k;
    }
    this.first = false;
    // Catmull-Rom through the control points
    const W = this.w; for (let i = 0; i < N; i++) {
      const u = (i / (N - 1)) * (K - 1), j = Math.min(K - 2, Math.floor(u)), f = u - j, p0 = W[Math.max(0, j - 1)], p1 = W[j], p2 = W[j + 1], p3 = W[Math.min(K - 1, j + 2)], f2 = f * f, f3 = f2 * f;
      const A = -0.5 * f3 + f2 - 0.5 * f, B = 1.5 * f3 - 2.5 * f2 + 1, D = -1.5 * f3 + 2 * f2 + 0.5 * f, E = 0.5 * f3 - 0.5 * f2;
      this.n[i].set(p0.x * A + p1.x * B + p2.x * D + p3.x * E, p0.y * A + p1.y * B + p2.y * D + p3.y * E, p0.z * A + p1.z * B + p2.z * D + p3.z * E);
    }
    this.hood += (hood - this.hood) * Math.min(1, dt * 12); this.roll += (rollT - this.roll) * Math.min(1, dt * 10);
    const fx = Math.cos(v.a), fz = Math.sin(v.a), dead = v.s === 'dead' || v.s === 'down' ? 1 : 0; this.fr = this.fr || [];
    const pos = this.pos, nor = this.nor, G = this.girth * S, isC = this.f === 0;
    for (let i = 0; i < N; i++) {
      const T = a1.subVectors(this.n[Math.min(N - 1, i + 1)], this.n[Math.max(0, i - 1)]).normalize();
      const ty = T.y, up = a2.set(-fx * ty, 1 - ty * ty + 0.001, -fz * ty); if (dead) up.set(0, 1, 0); up.addScaledVector(T, -up.dot(T)).normalize(); if (isC && !royale && !dead) { const h = smooth(0.6, 0.8, i / (N - 1)) * (1 - smooth(0.93, 1, i / (N - 1))) * Math.min(1, this.hood) * 1.05 * -Math.sign(fx || 1); if (h) up.applyAxisAngle(T, h); } const s = a3.crossVectors(T, up);
      const u = i / (N - 1); let r = 0.41 * Math.pow(Math.sin(Math.min(1, u * 1.75 + 0.035) * 1.5708), 0.8) * (1 - 0.1 * smooth(0.8, 1, u)) * G; if (u > 0.9) r = lerp(r, 0.385 * S, (u - 0.9) * 10); const pulse = 1 + 0.025 * Math.sin(t * 1.3 - u * 9); r *= pulse;
      let wx = 1, wy = 1, off = 0; if (isC && u > 0.68) { const b = Math.exp(-(((u - 0.885) / 0.062) ** 2)) * this.hood; wx = 1 + b * 2.1; wy = 1 - b * 0.35; off = b; }
      for (let j = 0; j <= SIDES; j++) {
        const an = ((j / SIDES) * 2 - 1) * Math.PI, co = Math.cos(an) * wy, si = Math.sin(an) * wx, q = (i * (SIDES + 1) + j) * 3, bend = off * r * si * si * -0.09; const n = this.n[i];
        pos[q] = n.x + up.x * (co * r + bend) + s.x * si * r; pos[q + 1] = n.y + up.y * (co * r + bend) + s.y * si * r; pos[q + 2] = n.z + up.z * (co * r + bend) + s.z * si * r;
        const cn = Math.cos(an) / wy, sn = Math.sin(an) / wx, l = 1 / Math.hypot(cn, sn); nor[q] = (up.x * cn + s.x * sn) * l; nor[q + 1] = (up.y * cn + s.y * sn) * l; nor[q + 2] = (up.z * cn + s.z * sn) * l;
      }
      const fr = (this.fr[i] ||= { u: T3(), t: T3(), s: T3(), r: 0 }); fr.u.copy(up); fr.t.copy(T); fr.s.copy(s); fr.r = r;
    }
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.normal.needsUpdate = true;
    this.back.at.forEach((u, i) => {
      const k = Math.round(u * (N - 1)), fr = this.fr[k], n = this.n[k], sc = this.back.s(u) * S, ring = this.back.k === 'ring'; M.makeBasis(fr.t, fr.u, fr.s); Q.setFromRotationMatrix(M);
      if (ring) { const q = fr.r / 0.43; M.compose(n, Q, ONE.set(S, q, q)); } else M.compose(a4.copy(n).addScaledVector(fr.u, fr.r * 0.82), Q, ONE.set(sc, sc, sc)); this.spk.setMatrixAt(i, M);
    }); this.spk.instanceMatrix.needsUpdate = true;
    // head
    const e = this.fr[N - 1]; const dir = a1.set(fx * Math.cos(pitch), Math.sin(pitch), fz * Math.cos(pitch)); dir.lerp(e.t, 1 - look); if (!royale && !dead) dir.z += 0.26; dir.normalize();
    const u2 = a2.set(0, 1, 0); if (Math.abs(dir.y) > 0.9) u2.set(-fx, 0.2, -fz); u2.addScaledVector(dir, -u2.dot(dir)).normalize(); a3.crossVectors(dir, u2); M.makeBasis(dir, u2, a3); Q.setFromRotationMatrix(M); if (this.roll) Q.multiply(new THREE.Quaternion().setFromAxisAngle(a4.set(1, 0, 0), this.roll));
    if (snap) this.hq.copy(Q); else if (!ice) this.hq.slerp(Q, 1 - Math.exp(-dt * 26)); this.head.quaternion.copy(this.hq); this.head.scale.setScalar(HS * S);
    a4.set(1, 0, 0).applyQuaternion(this.hq); this.head.position.copy(this.n[N - 1]).addScaledVector(a4, 0.72 * HS * S); this.fwd.copy(a4); this.headP.copy(this.head.position).addScaledVector(a4, 0.7 * S);
    this.jaw += (jaw - this.jaw) * Math.min(1, dt * 26); if (this.jawG) { this.jawG.rotation.z = -this.jaw * 0.72; const fl = Math.max(0, Math.sin(t * 1.9) - 0.55) * 2.2; this.tongue.scale.set(Math.max(0.05, fl + this.jaw * 0.5), 1, 1); this.tongue.rotation.z = Math.sin(time * 34) * 0.16 * fl + this.jaw * 0.2; this.eyeM.uniforms.k.value = v.s === 'dead' ? 0.05 : v.s === 'stun' || v.s === 'dizzy' ? 0.4 : 1 + this.hood * 0.5; }
    // tail weapon
    const f0 = this.fr[1]; M.makeBasis(f0.t, f0.u, f0.s); this.tail.quaternion.setFromRotationMatrix(M); this.tail.position.copy(this.n[1]); this.tail.scale.setScalar(big); this.tailP.copy(this.n[0]).addScaledVector(f0.t, -0.7 * S);
    // status looks
    this.flash = Math.max(0, this.flash - dt * 6); U.uFlash.value = this.flash; U.uIce.value += ((ice ? 1 : Math.min(3, v.chill) * 0.16) - U.uIce.value) * Math.min(1, dt * 14);
    U.uVeil.value += ((v.veil > 0 ? (v.me2 ? 0.55 : 0.94) : 0) - U.uVeil.value) * Math.min(1, dt * 10); this.spk.visible = this.U.uVeil.value < 0.5; if (this.jawG) this.tongue.visible = this.spk.visible;
    let heat = 2.2 + 0.4 * Math.sin(t * 2), tk = 0; if (this.f === 1) heat = 1.4 + v.res * 0.045; if (this.f === 2) heat = 1.2 + v.res * 0.05; if (this.f === 5) heat = 1 + v.res * 0.05; if (v.me >= 100) heat *= 1.5; if (v.s === 'dead') heat *= 0.25; U.uHeat.value = heat;
    if (v.venom > 0) { U.uTint.value.set('#7a8f12'); tk = 0.05 * v.venom + 0.03 * Math.sin(time * 8); } if (v.burn > 0) { U.uTint.value.set('#ff4a08'); tk = 0.22 + 0.1 * Math.sin(time * 20); } U.uTintK.value = tk;
    U.uRimK.value = 0.5 + (v.rage > 0 ? 1.4 : 0) + (v.inv > 0 && v.s !== 'dead' ? 0.5 : 0);
    if (gone) { this.dis = Math.min(1.05, this.dis + dt * 1.1); U.uDis.value = this.dis; } else this.dis = U.uDis.value = 0;
  }
  dispose() { this.dead = true; this.scene.remove(this.g); this.geo.dispose(); this.mBody.dispose(); this.mSculpt.dispose(); this.mBack.dispose(); this.spk.geometry.dispose(); this.spk.dispose(); }
}
