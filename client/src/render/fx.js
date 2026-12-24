// Effects: one draw call of point sprites, pooled shader meshes for shockwaves,
// columns, bolts and projectiles. Everything outputs HDR values so bloom reads it.
import * as THREE from 'three';
import { NOISE } from './world.js';
import { FIGHTERS } from '../../../sim/fighters.js';

const MAX = 900, C = (h) => new THREE.Color(h);
export const EL = {
  venom: ['#ffc12e', '#9fd11a', '#fff0a8'], fire: ['#ff5a14', '#ffb52e', '#3a1a12'], bolt: ['#4fe3ff', '#ffffff', '#1d6dff'],
  shade: ['#a23cff', '#ff3d8b', '#150a22'], ice: ['#9be8ff', '#ffffff', '#3a9fd0'], sound: ['#2fe0cf', '#ffd98a', '#a8763f'],
};
const PC = Object.fromEntries(Object.entries(EL).map(([k, v]) => [k, v.map(C)]));
const T = { soft: 0, spark: 1, smoke: 2, shard: 3, ring: 4 };
const V = 'varying vec2 u; varying vec3 w; void main(){ u=uv; vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }';
const sh = (frag, un = {}, o = {}) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { t: { value: 0 }, k: { value: 0 }, a: { value: C('#fff') }, b: { value: C('#fff') }, ...un }, vertexShader: V, fragmentShader: `uniform float t,k; uniform vec3 a,b; varying vec2 u; varying vec3 w; ${NOISE} void main(){ ${frag} }`, ...o });

const MATS = {
  shock: () => sh('float r=length(u-.5)*2.; float e=smoothstep(k-.28,k,r)*smoothstep(k+.03,k,r); float x=e*(1.-k)*(1.-k*.3); gl_FragColor=vec4(mix(b,a,e)*x*2.4,x*.35);'),
  warn: () => sh('float r=length(u-.5)*2.; if(r>1.) discard; float e=smoothstep(.86,.97,r); float s=smoothstep(.25,.3,abs(fract(atan(u.y-.5,u.x-.5)*2.546+t*.4)-.5)); float f=smoothstep(k,k-.05,r)*.3; gl_FragColor=vec4(a*(e*s*1.5+f),e*s*.6+f*.6);'),
  column: () => sh('float n=fbm(vec2(u.x*7.,u.y*2.6-t*4.5)); float h=smoothstep(u.y,u.y+.3,(1.1-k)*1.15); float x=smoothstep(.25,.7,n+.25*(1.-u.y))*h; gl_FragColor=vec4(mix(a,b,smoothstep(.45,.9,n+(1.-u.y)*.3))*x*1.75,x*.8);'),
  sink: () => sh('vec2 p=u-.5; float r=length(p)*2.; if(r>1.) discard; float an=atan(p.y,p.x); float s=fbm(vec2(an*1.9+r*7.-t*3.4,r*3.+t*1.2)); float m=smoothstep(1.,.75,r)*k; vec3 c=mix(vec3(.03,.02,.015),a,smoothstep(.45,.75,s)*r); gl_FragColor=vec4(c*m*1.2,m*.92);'),
  swirl: () => sh('float s=fbm(vec2(u.x*6.+t*3.2+u.y*2.6,u.y*4.-t*1.4)); float x=smoothstep(.36,.66,s)*smoothstep(0.,.12,u.y)*smoothstep(1.,.72,u.y); gl_FragColor=vec4(mix(a,b,s)*x*1.5,x*.72);'),
  beam: () => sh('float n=n2(vec2(u.y*16.-t*28.,u.x*8.)); float e=smoothstep(0.,.1,u.y)*k; gl_FragColor=vec4((mix(a,b,n)*1.1+vec3(.5,.36,.12))*e*(.5+.6*n),.5*e);'),
  bolt: () => sh('float x=k; gl_FragColor=vec4(mix(b,a,.35)*x*6.,x*.5);'),
  orb: () => sh('vec3 v=normalize(cameraPosition-w); float n=fbm(u*vec2(9.,6.)+t*2.4); float x=smoothstep(.35,.7,n); gl_FragColor=vec4(mix(a,b,x)*(1.3+2.4*x),1.);', {}, { depthWrite: true, side: THREE.FrontSide }),
};

export class Fx {
  constructor(world) {
    this.w = world; this.scene = world.scene; this.p = []; this.free = []; this.n = 0; this.m = []; this.ents = new Map(); this.items = null; this.trails = new Map(); this.time = 0;
    const g = (this.pg = new THREE.BufferGeometry()); this.aP = new Float32Array(MAX * 3); this.aC = new Float32Array(MAX * 4); this.aS = new Float32Array(MAX * 4);
    for (const [k, a, s] of [['position', this.aP, 3], ['c', this.aC, 4], ['s', this.aS, 4]]) g.setAttribute(k, new THREE.BufferAttribute(a, s).setUsage(THREE.DynamicDrawUsage));
    this.pts = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { px: { value: 600 } },
      vertexShader: 'attribute vec4 c; attribute vec4 s; varying vec4 vC; varying vec3 vS; uniform float px; void main(){ vC=c; vS=s.yzw; vec4 p=modelViewMatrix*vec4(position,1.); gl_PointSize=min(400.,s.x*px/-p.z); gl_Position=projectionMatrix*p; }',
      fragmentShader: `varying vec4 vC; varying vec3 vS; ${NOISE} void main(){ vec2 p=gl_PointCoord-.5; float cs=cos(vS.y), sn=sin(vS.y); p=mat2(cs,-sn,sn,cs)*p; float r=length(p)*2.; float a; float add=1.; int ty=int(vS.x+.5);
        if(ty==0) a=pow(max(0.,1.-r),2.); else if(ty==1){ a=smoothstep(.1,0.,abs(p.y))*smoothstep(.5,.1,abs(p.x)); } else if(ty==2){ a=smoothstep(1.,.2,r+n2(p*6.+vS.z*9.)*.7-.2)*.55; add=.12; } else if(ty==3){ a=step(abs(p.x)*1.9+abs(p.y)*.95,.42); add=.35; } else a=smoothstep(.12,.0,abs(r-.82));
        a*=vC.a; if(a<.004) discard; gl_FragColor=vec4(vC.rgb*a,a*(1.-add)); }` })); this.pts.frustumCulled = false; this.pts.renderOrder = 6; this.scene.add(this.pts);
    this.gPlane = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2); this.gCol = new THREE.CylinderGeometry(0.75, 1, 1, 18, 1, true).translate(0, 0.5, 0); this.gTor = new THREE.CylinderGeometry(1.5, 0.3, 1, 22, 6, true).translate(0, 0.5, 0); this.gOrb = new THREE.SphereGeometry(1, 18, 12); this.gBeam = new THREE.CylinderGeometry(1, 0.1, 1, 18, 1, true).translate(0, 0.5, 0).rotateZ(-Math.PI / 2); this.gCry = new THREE.ConeGeometry(0.34, 1, 6).translate(0, 0.5, 0).toNonIndexed(); this.gCry.computeVertexNormals(); this.gRock = new THREE.DodecahedronGeometry(0.62, 0); this.gBell = new THREE.CylinderGeometry(0.18, 0.52, 0.8, 12);
    this.mCry = new THREE.MeshStandardMaterial({ color: '#c8f1ff', emissive: '#4db8e6', emissiveIntensity: 0.45, roughness: 0.08, flatShading: true }); this.mRock = new THREE.MeshStandardMaterial({ color: '#2a1512', emissive: '#ff4a0a', emissiveIntensity: 2.4, roughness: 0.9, flatShading: true }); this.mBell = new THREE.MeshStandardMaterial({ color: '#eedfbb', emissive: '#14a79b', emissiveIntensity: 0.5, roughness: 0.5 });
  }
  part(x, y, z, o) { if (this.p.length >= MAX) this.p.shift(); this.p.push({ x, y, z, vx: 0, vy: 0, vz: 0, l: 0.5, a: 0, s: 0.4, e: 0, g: 0, d: 2, ty: 0, r: Math.random() * 6.28, rv: 0, c: PC.fire[0], k: 2, al: 1, sd: Math.random(), ...o }); }
  burst(x, y, z, n, sp, o) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, u = Math.random() * 1.6 - 0.5, q = Math.sqrt(Math.max(0, 1 - u * u * 0.6)), v = sp * (0.35 + Math.random() * 0.8); const vx = Math.cos(a) * q * v, vz = Math.sin(a) * q * v; this.part(x, y, z, { vx, vy: u * v + sp * 0.25, vz, r: Math.atan2(-(u * v + sp * 0.25), vx), ...o, l: (o.l || 0.5) * (0.6 + Math.random() * 0.8), s: (o.s || 0.3) * (0.6 + Math.random() * 0.8) }); } }
  mesh(geo, kind, x, y, z, s, life, el, fn) { const m = new THREE.Mesh(geo, MATS[kind] ? MATS[kind]() : kind); if (MATS[kind]) { m.material.uniforms.a.value = PC[el][0]; m.material.uniforms.b.value = PC[el][1]; m.renderOrder = 4; } else m.castShadow = true; m.position.set(x, y, z); if (typeof s === 'number') m.scale.setScalar(s); else m.scale.set(...s); m.frustumCulled = false; this.scene.add(m); const o = { m, l: life, a: 0, fn, own: !!MATS[kind] }; this.m.push(o); return o; }
  shock(x, y, z, r, el, life = 0.42) { this.mesh(this.gPlane, 'shock', x, y, z, r, life, el); }
  bolt(x, y, z, x2, y2, z2, el = 'bolt', w = 0.09, life = 0.2) {
    const n = 11, v = [], id = [], d = new THREE.Vector3(x2 - x, y2 - y, z2 - z), side = new THREE.Vector3().crossVectors(d, this.w.cam.getWorldDirection(new THREE.Vector3())).normalize(), L = d.length();
    for (let i = 0; i <= n; i++) { const f = i / n, j = i && i < n ? (Math.random() - 0.5) * L * 0.14 : 0, k = i && i < n ? (Math.random() - 0.5) * L * 0.1 : 0; for (const s of [1, -1]) v.push(x + d.x * f + side.x * (j + s * w), y + d.y * f + side.y * (j + s * w) + k, z + d.z * f + side.z * (j + s * w)); if (i < n) { const q = i * 2; id.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((n + 1) * 4), 2)); g.setIndex(id); const o = this.mesh(g, 'bolt', 0, 0, 0, 1, life, el); o.gd = 1; o.inv = 1;
  }
  hit(e) {
    const c = PC[e.e], n = e.h ? 20 : 11, { x, y, z } = e; this.burst(x, y, z, n, e.h ? 11 : 8, { ty: 1, c: c[1], s: 0.6, l: 0.28, k: 4, d: 4 }); this.burst(x, y, z, e.h ? 12 : 6, 5, { ty: 0, c: c[0], s: 0.42, l: 0.4, k: 2.6, d: 3 }); this.part(x, y, z, { s: e.h ? 4.2 : 2.6, l: 0.13, c: c[1], k: 1.1 }); if (e.h) this.part(x, y, z, { ty: 4, s: 1.2, e: 11, l: 0.24, c: c[0], k: 2.4 });
    if (e.e === 'ice') this.burst(x, y, z, 6, 6, { ty: 3, c: c[1], s: 0.3, l: 0.6, g: 16, k: 1.4 }); if (e.e === 'shade') this.burst(x, y, z, 5, 2, { ty: 2, c: c[2], s: 1.5, l: 0.6, k: 1 }); if (e.e === 'bolt') for (let i = 0; i < 3; i++) this.bolt(x, y, z, x + (Math.random() - 0.5) * 3, y + (Math.random() - 0.3) * 2.6, z + (Math.random() - 0.5) * 2, 'bolt', 0.04, 0.13);
    if (e.e === 'fire') this.burst(x, y, z, 5, 3, { ty: 2, c: c[2], s: 1.2, l: 0.6, k: 1, g: -3 });
  }
  dust(x, z, n = 8, s = 1) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28; this.part(x + Math.cos(a) * 0.5, 0.25, z + Math.sin(a) * 0.5, { ty: 2, vx: Math.cos(a) * 3.2 * s, vz: Math.sin(a) * 3.2 * s, vy: 0.8, c: C('#b88a62'), k: 0.8, s: 0.9 * s, e: 1.4, l: 0.55, d: 3 }); } }

  zone(e, el) {
    const { x, z, r } = e, c = PC[el]; const W = this.w;
    switch (e.e) {
      case 'geyser': this.mesh(this.gCol, 'column', x, 0, z, [r * 0.8, 5.5, r * 0.8], 0.55, el); this.burst(x, 0.4, z, 16, 10, { c: c[1], s: 0.4, l: 0.7, g: 18, k: 3.5 }); this.burst(x, 0.4, z, 6, 7, { ty: 3, c: c[2], s: 0.5, l: 0.8, g: 18, k: 1 }); this.shock(x, 0.12, z, r * 1.7, el); W.flash(x, 1.5, z, c[0], 90); W.shake = Math.max(W.shake, 0.16); break;
      case 'meteor': this.shock(x, 0.12, z, r * 1.9, el); this.burst(x, 0.3, z, 14, 9, { c: c[1], s: 0.45, l: 0.6, g: 14, k: 3.5 }); this.burst(x, 0.3, z, 7, 3, { ty: 2, c: c[2], s: 1.6, l: 0.8, k: 1 }); W.flash(x, 1, z, c[0], 80); W.shake = Math.max(W.shake, 0.2); break;
      case 'caldera': for (let i = 0; i < 9; i++) { const a = i * 2.4, q = r * Math.sqrt((i + 0.5) / 9) * 0.92; this.mesh(this.gCol, 'column', x + Math.cos(a) * q, 0, z + Math.sin(a) * q, [0.9, 3.5 + (i % 3) * 1.6, 0.9], 0.5 + i * 0.09, el); } this.shock(x, 0.12, z, r * 1.2, el, 0.7); this.shock(x, 0.14, z, r * 1.6, el, 1); this.burst(x, 0.5, z, 34, 13, { c: c[1], s: 0.5, l: 1, g: 16, k: 4 }); W.flash(x, 2, z, c[0], 260, 0.9); W.shake = 0.5; break;
      case 'bolt': this.bolt(x + 1, 14, z - 1, x, 0, z, 'bolt', 0.17, 0.26); this.bolt(x - 1, 14, z, x, 0, z, 'bolt', 0.06, 0.2); this.shock(x, 0.12, z, r * 1.8, el); this.burst(x, 0.2, z, 14, 9, { ty: 1, c: c[1], s: 0.6, l: 0.35, k: 5 }); W.flash(x, 2, z, c[0], 160); W.shake = Math.max(W.shake, 0.18); break;
      case 'decoy': this.shock(x, 0.12, z, r * 1.2, el, 0.5); this.burst(x, 1.2, z, 20, 9, { ty: 1, c: c[1], s: 0.8, l: 0.45, k: 4 }); this.burst(x, 1.2, z, 14, 6, { ty: 2, c: c[2], s: 2.2, l: 0.8, k: 1 }); W.flash(x, 1.5, z, c[0], 110); W.shake = Math.max(W.shake, 0.22); break;
      case 'spikes': for (let i = 0; i < 6; i++) { const a = i * 2.4, q = i ? r * 0.62 : 0, h = (i ? 1.3 : 2.9) * (0.8 + Math.random() * 0.4), o = this.mesh(this.gCry, this.mCry, x + Math.cos(a) * q, -0.1, z + Math.sin(a) * q, [1.2, 0.01, 1.2], 0.75, el, (m, f) => { m.scale.y = h * Math.min(1, f * 9) * (1 - Math.max(0, f - 0.75) * 4); }); o.m.rotation.set((Math.random() - 0.5) * 0.6, a, (Math.random() - 0.5) * 0.6); } this.burst(x, 0.6, z, 9, 7, { ty: 3, c: c[1], s: 0.3, l: 0.6, g: 16, k: 1.4 }); this.dust(x, z, 4); W.shake = Math.max(W.shake, 0.12); break;
      case 'ring': for (let i = 0; i < 3; i++) this.shock(x, 0.3 + i * 0.7, z, r * (1.25 - i * 0.18), el, 0.34 + i * 0.1); this.dust(x, z, 14, 2); W.shake = Math.max(W.shake, 0.2); break;
      default: this.shock(x, 0.12, z, r, el);
    }
  }

  // events from the simulation -> visuals
  event(e, S) {
    const W = this.w, el = e.a >= 0 && S.players[e.a] ? FIGHTERS[S.players[e.a].f].element : 'fire', c = PC[el];
    switch (e.k) {
      case 'hit': this.hit(e); W.shake = Math.max(W.shake, e.h ? 0.17 : 0.06); if (e.h) W.flash(e.x, e.y, e.z + 1, PC[e.e][0], 50, 0.15); break;
      case 'block': this.burst(e.x, e.y, e.z, 9, 7, { ty: 1, c: C('#ffe6b0'), s: 0.5, l: 0.2, k: 3 }); this.part(e.x, e.y, e.z, { ty: 4, s: 1, e: 6, l: 0.2, c: C('#ffe6b0'), k: 1.5 }); break;
      case 'parry': case 'counter': this.part(e.x, e.y, e.z, { ty: 4, s: 1, e: 16, l: 0.3, c: C('#fff6dd'), k: 3.4 }); this.burst(e.x, e.y, e.z, 22, 12, { ty: 1, c: C('#fff2c4'), s: 0.8, l: 0.3, k: 5 }); W.flash(e.x, 2, e.z + 1, '#fff2c4', 140); W.shake = Math.max(W.shake, 0.2); break;
      case 'crush': this.burst(e.x, e.y, e.z, 18, 10, { ty: 3, c: C('#ffe6b0'), s: 0.4, l: 0.6, g: 16, k: 1.6 }); W.shake = Math.max(W.shake, 0.25); break;
      case 'zone': { const o = S.ents.find((q) => q.k === e.e && q.ty === 'z'); this.zone(e, o ? FIGHTERS[o.f].element : { geyser: 'fire', meteor: 'fire', caldera: 'fire', bolt: 'bolt', decoy: 'shade', spikes: 'ice', ring: 'sound', sink: 'sound' }[e.e] || 'fire'); break; }
      case 'detonate': this.burst(e.x, e.y, e.z, 12 + e.n * 5, 10, { c: PC.venom[1], s: 0.6, l: 0.5, k: 3.4 }); this.part(e.x, e.y, e.z, { ty: 4, s: 1, e: 14, l: 0.35, c: PC.venom[0], k: 3 }); W.flash(e.x, 2, e.z, '#ffc12e', 150); break;
      case 'jolt': this.shock(e.x, 0.2, e.z, 3, 'bolt'); this.bolt(e.x, 9, e.z, e.x, e.y, e.z); break;
      case 'chain': this.bolt(e.x, 1.4, e.z, e.x2, 1.4, e.z2, 'bolt', 0.12, 0.28); break;
      case 'freeze': this.burst(e.x, 1.4, e.z, 22, 6, { ty: 3, c: PC.ice[1], s: 0.4, l: 0.7, g: 10, k: 1.6 }); this.shock(e.x, 0.15, e.z, 2.6, 'ice'); break;
      case 'thaw': this.burst(e.x, 1.4, e.z, 26, 8, { ty: 3, c: PC.ice[0], s: 0.45, l: 0.7, g: 18, k: 1.5 }); break;
      case 'tele': case 'veil': this.burst(e.x, 1.3, e.z, 16, 3.4, { ty: 2, c: PC.shade[2], s: 2, l: 0.7, k: 1 }); this.burst(e.x, 1.3, e.z, 14, 6, { c: PC.shade[0], s: 0.35, l: 0.5, k: 3 }); break;
      case 'ult': this.shock(e.x, 0.15, e.z, 4.5, el, 0.6); this.shock(e.x, 0.2, e.z, 2.6, el, 0.45); for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28, r = 2.4; this.part(e.x + Math.cos(a) * r, 0.2 + Math.random() * 2.6, e.z + Math.sin(a) * r, { vx: -Math.cos(a) * 5, vz: -Math.sin(a) * 5, vy: 1.5, c: c[0], s: 0.3, l: 0.45, k: 2.2, d: 0 }); } W.flash(e.x, 2.5, e.z + 1, c[0], 130, 0.6); W.shake = Math.max(W.shake, 0.15); break;
      case 'dash': this.dust(e.x, e.z, 6); break;
      case 'jump': this.dust(e.x, e.z, 5, 0.7); break;
      case 'thud': this.dust(e.x, e.z, 12, 1.4); W.shake = Math.max(W.shake, 0.12); break;
      case 'squeeze': this.burst(e.x, 1.4, e.z, 6, 4, { ty: 3, c: PC.ice[1], s: 0.28, l: 0.5, g: 12, k: 1.4 }); W.shake = Math.max(W.shake, 0.06); break;
      case 'gong': for (let i = 0; i < 3; i++) this.shock(e.x, 0.4 + i * 0.6, e.z, 3.4, 'sound', 0.3 + i * 0.12); break;
      case 'item': this.burst(e.x, 0.8, e.z, 9, 3.5, { c: C({ egg: '#ffd98a', rage: '#ff5a14', haste: '#4fe3ff', shield: '#9be8ff' }[e.e]), s: 0.3, l: 0.45, k: 3, g: -4 }); break;
      case 'lvl': { const p = S.players[e.t]; this.shock(p.x, 0.15, p.z, 2.8, 'venom', 0.6); break; }
      case 'elim': case 'ko': this.burst(e.x, 1.2, e.z, 30, 9, { c: C('#ffb52e'), s: 0.5, l: 0.9, g: 8, k: 3.4 }); this.shock(e.x, 0.15, e.z, 4.5, 'fire', 0.7); W.shake = Math.max(W.shake, 0.4); break;
      case 'execHit': this.fatal(e, el); break;
      default:
    }
  }
  fatal(e, el) { const W = this.w, c = PC[el], { x, z } = e; W.shake = 0.8; W.flash(x, 2, z + 1, c[0], 420, 1.2); for (let i = 0; i < 4; i++) this.shock(x, 0.15 + i * 0.05, z, 4 + i * 2.2, el, 0.5 + i * 0.25); this.mesh(this.gCol, 'column', x, 0, z, [1.6, 11, 1.6], 1.4, el); this.burst(x, 1.4, z, 70, 14, { ty: el === 'ice' || el === 'sound' ? 3 : 0, c: c[1], s: 0.5, l: 1.4, g: 9, k: 3.4 }); this.burst(x, 1.4, z, 24, 6, { ty: 2, c: c[2], s: 2.6, l: 1.6, k: 1 }); if (el === 'bolt') for (let i = 0; i < 9; i++) this.bolt(x + (Math.random() - 0.5) * 8, 14, z - 2, x, 1, z, 'bolt', 0.16, 0.3 + i * 0.09); }

  // Continuous looks that follow the simulation state.
  sync(S, views, dt, time) {
    this.time = time; const seen = new Set();
    for (const e of S.ents) {
      const el = FIGHTERS[e.f].element, c = PC[el], mv = FIGHTERS[e.f].moves[e.m], sp = e.ty === 'p' ? mv.proj : mv.zone; seen.add(e.id); let o = this.ents.get(e.id);
      if (!o) {
        const G = new THREE.Group(); o = { g: G, x: e.x, y: e.y, z: e.z, ms: [] }; const put = (g, m) => { const q = new THREE.Mesh(g, typeof m === 'string' ? MATS[m]() : m); if (typeof m === 'string') { q.material.uniforms.a.value = c[0]; q.material.uniforms.b.value = c[1]; o.ms.push(q.material); } q.frustumCulled = false; G.add(q); return q; };
        if (e.ty === 'p') { if (e.k === 'tornado') { o.tor = put(this.gTor, 'swirl'); o.tor.scale.set(1.5, 6.5, 1.5); const i = put(this.gTor, 'swirl'); i.scale.set(0.9, 5.4, 0.9); i.rotation.y = 2; } else if (e.k === 'bell') o.sp = put(this.gBell, this.mBell); else { const q = put(this.gOrb, 'orb'); q.scale.setScalar(e.k === 'orb' ? 0.62 : 0.34); o.sp = q; } } else {
          if (e.k !== 'bolt' || 1) { o.warn = put(this.gPlane, 'warn'); o.warn.scale.setScalar(sp.r); o.warn.position.y = 0.09; } if (e.k === 'sink') { o.sink = put(this.gPlane, 'sink'); o.sink.scale.setScalar(sp.r * 1.1); o.sink.position.y = 0.1; o.sink.visible = false; }
          if (e.k === 'meteor') { o.rock = put(this.gRock, this.mRock); } if (e.k === 'decoy') { o.dec = put(this.gOrb, 'orb'); o.dec.scale.set(0.42, 1.25, 0.42); o.dec.position.y = 1.2; }
        } this.scene.add(G); this.ents.set(e.id, o); o.d0 = -e.t + 1;
      }
      const f = Math.min(1, dt * 22); o.x += (e.x - o.x) * f; o.y += (e.y - o.y) * f; o.z += (e.z - o.z) * f; o.g.position.set(o.x, e.ty === 'p' ? o.y : 0, o.z); for (const m of o.ms) m.uniforms.t.value = time;
      if (e.ty === 'p') {
        if (o.sp) { o.sp.rotation.x += dt * 9; o.sp.rotation.z += dt * 13; } if (Math.random() < dt * 60) { if (e.k === 'tornado') { const a = Math.random() * 6.28; this.part(o.x + Math.cos(a) * 1.4, 0.3, o.z + Math.sin(a) * 1.4, { ty: 2, c: c[2], s: 1.5, l: 0.7, vy: 4, k: 0.9 }); } else this.part(o.x, o.y, o.z, { c: c[0], s: 0.75, l: 0.28, k: 2.4 }); }
        if (e.k === 'orb' && Math.random() < dt * 16) this.bolt(o.x, o.y, o.z, o.x + (Math.random() - 0.5) * 3, o.y + (Math.random() - 0.5) * 3, o.z + (Math.random() - 0.5) * 3, 'bolt', 0.035, 0.1);
      } else {
        const pre = e.t < 0; o.warn.visible = pre; if (pre) o.warn.material.uniforms.k.value = 1 + e.t / Math.max(1, o.d0); if (o.rock) { o.rock.visible = pre && e.t > -14; o.rock.position.set(-e.t * 0.25, -e.t * 0.85 + 0.3, 0); o.rock.rotation.x += dt * 8; if (o.rock.visible && Math.random() < dt * 50) this.part(o.x - e.t * 0.25, -e.t * 0.85 + 0.3, o.z, { c: c[1], s: 1, l: 0.35, k: 2.6 }); } if (o.dec) o.dec.visible = pre;
        if (o.sink) { o.sink.visible = !pre; o.sink.material.uniforms.k.value = Math.min(1, e.t / 6, (sp.life - e.t) / 8); if (!pre && Math.random() < dt * 26) { const a = Math.random() * 6.28; this.part(o.x + Math.cos(a) * sp.r, 0.3, o.z + Math.sin(a) * sp.r, { ty: 2, c: c[2], s: 1, l: 0.6, vx: -Math.cos(a) * 4, vz: -Math.sin(a) * 4, k: 0.8 }); } }
      }
    }
    for (const [id, o] of this.ents) if (!seen.has(id)) { this.scene.remove(o.g); o.ms.forEach((m) => m.dispose()); this.ents.delete(id); }
    // per-snake looks
    views.forEach((v, i) => {
      const p = v.v; if (!p || !v.g.visible) return; const el = FIGHTERS[p.f].element, c = PC[el], m = p.mk ? FIGHTERS[p.f].moves[p.mk] : null, act = m && p.n >= m.su - 1 && p.n < m.su + m.ac;
      this.trail(i, v, act && ['tail', 'spin', 'slam', 'stomp'].includes(m.anim) ? v.tailP : act && ['bite', 'biteL', 'biteR', 'dive', 'riser', 'dash', 'flurry', 'grab'].includes(m.anim) ? v.headP : null, c);
      const R = (k) => Math.random() < dt * k, hp = v.headP;
      if (act && m.fx === 'beam') { if (!v.bm) { v.bm = this.mesh(this.gBeam, 'beam', 0, 0, 0, 1, 9e9, el); } const b = v.bm.m; b.position.copy(hp); b.scale.set(m.reach, 1.7, 1.7); b.rotation.set(0, -p.a, 0); b.material.uniforms.k.value = 1; b.material.uniforms.t.value = time; b.visible = true; this.w.shake = Math.max(this.w.shake, 0.1); if (R(50)) this.part(hp.x + Math.cos(p.a) * m.reach * Math.random(), hp.y + (Math.random() - 0.5) * 2, hp.z + Math.sin(p.a) * m.reach * Math.random(), { c: c[1], s: 0.4, l: 0.4, vx: Math.cos(p.a) * 6, k: 4 }); } else if (v.bm) v.bm.m.visible = false;
      if (act && m.fx === 'breath') for (let k = 0; k < 3; k++) { const a = p.a + (Math.random() - 0.5) * 0.6; this.part(hp.x, hp.y - 0.1, hp.z, { ty: k ? 2 : 3, vx: Math.cos(a) * 11, vz: Math.sin(a) * 11, vy: (Math.random() - 0.55) * 4, c: k ? c[0] : c[1], s: k ? 1 : 0.24, e: 3, l: 0.5, k: k ? 0.9 : 1.6, d: 1 }); }
      if (act && m.fx === 'gaze' && R(30)) this.part(hp.x, hp.y, hp.z, { ty: 4, s: 0.6, e: 9, l: 0.5, vx: Math.cos(p.a) * 7, vz: Math.sin(p.a) * 7, c: c[0], k: 2.2, d: 0 });
      if (act && m.anim === 'dash' && R(60)) this.bolt(hp.x, hp.y, hp.z, hp.x - Math.cos(p.a) * 3, 0.4 + Math.random() * 2, hp.z + (Math.random() - 0.5) * 2, el, 0.05, 0.14);
      if (act && m.counter && R(14)) this.part(v.tailP.x, v.tailP.y, v.tailP.z, { ty: 4, s: 0.5, e: 6, l: 0.4, c: c[0], k: 1.8 });
      if (p.burn > 0 && R(34)) { const n = v.n[10 + Math.floor(Math.random() * 48)]; this.part(n.x, n.y + 0.2, n.z, { c: PC.fire[Math.random() < 0.5 ? 0 : 1], s: 0.7, l: 0.4, vy: 2.6, k: 2.4 }); }
      if (p.venom > 0 && R(3 + p.venom * 3)) { const n = v.n[20 + Math.floor(Math.random() * 38)]; this.part(n.x, n.y + 0.2, n.z, { c: PC.venom[1], s: 0.3, l: 0.6, vy: 1.4, k: 1.8 }); }
      if (p.f === 1 && p.res >= 100 && R(26)) { const n = v.n[14 + Math.floor(Math.random() * 44)]; this.part(n.x, n.y + 0.3, n.z, { c: PC.fire[1], s: 0.4, l: 0.6, vy: 2.4, k: 3 }); }
      if (p.f === 2 && p.res > 60 && R(p.res * 0.07)) { const n = v.n[20 + Math.floor(Math.random() * 38)], q = v.n[20 + Math.floor(Math.random() * 38)]; this.bolt(n.x, n.y + 0.4, n.z, q.x, q.y + 0.4, q.z, 'bolt', 0.03, 0.09); }
      if (p.f === 3 && p.s !== 'dead' && R(5)) { const n = v.n[Math.floor(Math.random() * 50)]; this.part(n.x, n.y, n.z, { ty: 2, c: c[2], s: 1, l: 0.8, vy: 0.5, k: 1 }); }
      if (p.f === 4 && R(3)) { const n = v.n[20 + Math.floor(Math.random() * 38)]; this.part(n.x, n.y + 0.2, n.z, { ty: 2, c: C('#cfeeff'), s: 0.9, l: 0.9, vy: -0.4, k: 0.5, al: 0.4 }); }
      if ((p.s === 'stun' || p.s === 'dizzy') && R(12)) { const a = time * 6; this.part(hp.x + Math.cos(a) * 0.8, hp.y + 0.8, hp.z + Math.sin(a) * 0.8, { c: C('#ffe08a'), s: 0.4, l: 0.35, k: 3 }); }
      if (p.shield > 0 && R(12)) { const a = Math.random() * 6.28; this.part(p.x + Math.cos(a) * 1.3, 0.3 + Math.random() * 2, p.z + Math.sin(a) * 1.3, { c: C('#9be8ff'), s: 0.3, l: 0.5, vy: 1, k: 2.4 }); }
      if (p.haste > 0 && R(20)) this.part(p.x, 0.5, p.z, { ty: 1, c: C('#4fe3ff'), s: 0.7, l: 0.3, k: 3 });
    });
    for (const [x, y, z, s] of this.w.arena?.fires || []) if (Math.abs(x - this.w.camT.x) < 26 && Math.random() < dt * 24) this.part(x + (Math.random() - 0.5) * 0.7 * s, y, z + (Math.random() - 0.5) * 0.7 * s, { c: PC.fire[Math.random() < 0.6 ? 0 : 1], s: 1.3 * s, e: -1, l: 0.6, vy: 3 * s, k: 1.9, d: 0.4 });
    if (Math.random() < dt * 7) this.part(this.w.camT.x + (Math.random() - 0.5) * 20, Math.random() * 3, this.w.camT.z + (Math.random() - 0.5) * 9, { c: PC.fire[1], s: 0.09, l: 3.4, vy: 0.6, vx: 0.7, k: 4, d: 0 });
    this.syncItems(S, time); this.step(dt);
  }
  trail(i, v, p, c) { // ribbon behind a tail or head while it swings
    let t = this.trails.get(i); if (!t) { const g = new THREE.BufferGeometry(), n = 14; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage)); const uv = [], id = []; for (let k = 0; k < n; k++) { uv.push(0, k / (n - 1), 1, k / (n - 1)); if (k < n - 1) { const q = k * 2; id.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } } g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(id); const m = new THREE.Mesh(g, sh('float x=(1.-u.y)*k*smoothstep(0.,.35,u.x)*smoothstep(1.,.6,u.x); gl_FragColor=vec4(mix(a,b,u.x)*x*1.5,x*.3);')); m.frustumCulled = false; m.renderOrder = 5; this.scene.add(m); t = { m, h: [], k: 0, n }; this.trails.set(i, t); }
    t.k += ((p ? 1 : 0) - t.k) * 0.3; if (p) { if (!t.on) t.h = []; t.h.unshift(p.clone()); if (t.h.length > t.n) t.h.pop(); } else if (t.h.length) t.h.pop(); t.on = !!p; t.m.visible = t.h.length > 1; if (!t.m.visible) return;
    t.m.material.uniforms.a.value = c[0]; t.m.material.uniforms.b.value = c[1]; t.m.material.uniforms.k.value = t.k; const a = t.m.geometry.attributes.position; for (let k = 0; k < t.n; k++) { const h = t.h[Math.min(k, t.h.length - 1)], w = 0.34 * (1 - k / t.n); a.setXYZ(k * 2, h.x, h.y - w, h.z); a.setXYZ(k * 2 + 1, h.x, h.y + w, h.z); } a.needsUpdate = true;
  }
  syncItems(S, time) {
    if (!S.items.length && !this.items) return;
    if (!this.items) { const eg = new THREE.SphereGeometry(0.36, 14, 10); eg.scale(0.8, 1.12, 0.8); const mk = (g, c, e, k) => { const m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: c, emissive: e, emissiveIntensity: k, roughness: 0.3 }), 120); m.frustumCulled = false; m.castShadow = true; this.scene.add(m); return m; }; const o = new THREE.OctahedronGeometry(0.5); this.items = { egg: mk(eg, '#f7e6bd', '#e08a1c', 0.45), rage: mk(o, '#ff5a14', '#ff3a08', 2.6), haste: mk(o, '#39d8f2', '#1fc4ff', 2.4), shield: mk(o, '#dff6ff', '#79d8ff', 1.6) }; }
    const n = { egg: 0, rage: 0, haste: 0, shield: 0 }, M = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0); for (const i of S.items) { if (i.x2) continue; q.setFromAxisAngle(up, time * 1.4 + i.id); p.set(i.x, i.k === 'egg' ? 0.42 : 0.95 + Math.sin(time * 2.4 + i.id) * 0.15, i.z); this.items[i.k].setMatrixAt(n[i.k]++, M.compose(p, q, s)); } for (const k in n) { this.items[k].count = n[k]; this.items[k].instanceMatrix.needsUpdate = true; }
  }
  step(dt) {
    let n = 0; const P = this.aP, Cc = this.aC, Sz = this.aS; this.p = this.p.filter((q) => { q.a += dt; if (q.a >= q.l) return false; const d = Math.exp(-q.d * dt); q.vx *= d; q.vy = q.vy * d - q.g * dt; q.vz *= d; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.y < 0.05 && q.g > 0) { q.y = 0.05; q.vy *= -0.35; } const f = q.a / q.l, al = (1 - f) * q.al; P[n * 3] = q.x; P[n * 3 + 1] = q.y; P[n * 3 + 2] = q.z; Cc[n * 4] = q.c.r * q.k; Cc[n * 4 + 1] = q.c.g * q.k; Cc[n * 4 + 2] = q.c.b * q.k; Cc[n * 4 + 3] = al; Sz[n * 4] = Math.max(0.01, q.s + q.e * q.a); Sz[n * 4 + 1] = q.ty; Sz[n * 4 + 2] = q.r; Sz[n * 4 + 3] = q.sd; n++; return true; });
    this.pg.setDrawRange(0, n); for (const k of ['position', 'c', 's']) this.pg.attributes[k].needsUpdate = true; this.pts.material.uniforms.px.value = this.w.r.domElement.height / (2 * Math.tan((this.w.cam.fov * Math.PI) / 360));
    this.m = this.m.filter((o) => { o.a += dt; const f = o.a / o.l; if (f >= 1) { this.scene.remove(o.m); if (o.own) o.m.material.dispose(); if (o.gd) o.m.geometry.dispose(); return false; } if (o.fn) o.fn(o.m, f); else if (o.own && o.l < 1e6) { o.m.material.uniforms.k.value = o.inv ? 1 - f : f; o.m.material.uniforms.t.value = this.time; } return true; });
  }
  clear() { this.p = []; for (const o of this.m) { this.scene.remove(o.m); if (o.own) o.m.material.dispose(); } this.m = []; for (const [, o] of this.ents) this.scene.remove(o.g); this.ents.clear(); for (const [, t] of this.trails) { this.scene.remove(t.m); t.m.geometry.dispose(); t.m.material.dispose(); } this.trails.clear(); if (this.items) for (const k in this.items) this.items[k].count = 0; }
}
