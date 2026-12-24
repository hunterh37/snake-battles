// Renderer, procedural HDR lighting, the two arenas and the post chain.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ROCKS, ROYALE_R } from '../../../sim/sim.js';
import { loadModel } from './snake.js';

const NOISE = `float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n2(p);p=p*2.03+7.1;a*=.5;}return s;}`;
export { NOISE };
const SUN = new THREE.Vector3(-0.34, 0.2, -1).normalize();

const skyMat = (hdr) => new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: SUN }, t: { value: 0 }, hdr: { value: hdr } },
  vertexShader: 'varying vec3 d; void main(){ d=normalize(position); vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position=p.xyww; }',
  fragmentShader: `uniform vec3 sun; uniform float t, hdr; varying vec3 d; ${NOISE}
  void main(){ vec3 v=normalize(d); float y=v.y;
    vec3 c=mix(vec3(.62,.2,.055),vec3(.4,.075,.045),smoothstep(0.,.16,y)); c=mix(c,vec3(.025,.12,.135),smoothstep(.07,.42,y)); c=mix(c,vec3(.008,.028,.04),smoothstep(.45,1.,y));
    float s=dot(v,sun); vec3 r=normalize(cross(sun,vec3(0,1,0))), u=cross(r,sun); float an=atan(dot(v,u),dot(v,r));
    float ray=smoothstep(-.12,.12,sin(an*18.+t*.02)); float glow=pow(max(s,0.),5.); c+=vec3(1.0,.45,.12)*glow*(.05+.26*ray)*smoothstep(-.02,.06,y);
    float disc=smoothstep(.9885,.9893,s); c=mix(c,vec3(1.7,.72,.2)*hdr,disc); c+=vec3(.7,.24,.05)*pow(max(s,0.),60.);
    vec2 cp=v.xz/(y+.16); float cl=smoothstep(.5,.62,fbm(cp*vec2(.55,1.9)+vec2(t*.006,0.)))*smoothstep(.02,.12,y)*smoothstep(.75,.25,y); c=mix(c,mix(vec3(.2,.04,.045),vec3(.9,.33,.11),pow(max(s,0.),3.)),cl*.7);
    if(y<0.) c=mix(vec3(.3,.09,.035),vec3(.03,.03,.03),smoothstep(0.,-.35,y));
    gl_FragColor=vec4(c,1.); }`,
});

function stoneTex(size, draw, rep) { // canvas albedo + derived bump
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); draw(g, size);
  const d = g.getImageData(0, 0, size, size), p = d.data; let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < p.length; i += 4) { const n = (r() - 0.5) * 26; p[i] += n; p[i + 1] += n; p[i + 2] += n; } g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); } return t;
}
function carve(g, S, big) { // concentric ritual floor
  const c = S / 2, T = Math.PI * 2; let sd = 3; const r = () => (sd = (sd * 48271) % 2147483647) / 2147483647;
  g.fillStyle = '#7d5a40'; g.fillRect(0, 0, S, S);
  const rings = big ? 11 : 8; for (let k = rings; k > 0; k--) {
    const R = (c * k) / rings, r0 = (c * (k - 1)) / rings, n = Math.max(6, Math.round(k * 7));
    for (let i = 0; i < n; i++) { const a = (i + (k % 2) * 0.5) / n * T, b = a + T / n, l = 27 + r() * 12, h = 20 + r() * 22; g.beginPath(); g.arc(c, c, R, a, b); g.arc(c, c, r0, b, a, true); g.closePath(); g.fillStyle = `hsl(${h} 22% ${l}%)`; g.fill(); g.lineWidth = S / 380; g.strokeStyle = 'rgba(35,18,12,.85)'; g.stroke(); }
  }
  const ink = (w, col) => { g.lineWidth = w; g.strokeStyle = col; g.lineCap = 'round'; g.lineJoin = 'round'; };
  const snake = (R, amp, w, col, n) => { g.beginPath(); for (let i = 0; i <= 720; i++) { const a = i / 720 * T, q = R + Math.sin(a * n) * amp; g[i ? 'lineTo' : 'moveTo'](c + Math.cos(a) * q, c + Math.sin(a) * q); } g.closePath(); ink(w, 'rgba(30,14,10,.9)'); g.stroke(); ink(w * 0.6, col); g.stroke(); g.setLineDash([w * 0.5, w * 0.8]); ink(w * 0.22, 'rgba(30,14,10,.8)'); g.stroke(); g.setLineDash([]); };
  snake(c * 0.79, c * 0.045, S / 44, '#1c7a6c', 14); snake(c * 0.42, c * 0.05, S / 52, '#c8472a', 8);
  for (let i = 0; i < 16; i++) { const a = i / 16 * T; g.beginPath(); g.moveTo(c + Math.cos(a - 0.09) * c * 0.13, c + Math.sin(a - 0.09) * c * 0.13); g.lineTo(c + Math.cos(a) * c * 0.3, c + Math.sin(a) * c * 0.3); g.lineTo(c + Math.cos(a + 0.09) * c * 0.13, c + Math.sin(a + 0.09) * c * 0.13); g.fillStyle = '#e0a03a'; g.fill(); ink(S / 340, 'rgba(30,14,10,.9)'); g.stroke(); }
  g.beginPath(); g.arc(c, c, c * 0.12, 0, T); g.fillStyle = '#e0a03a'; g.fill(); ink(S / 150, '#2a140d'); g.stroke();
}

export class World {
  constructor(canvas) {
    const mob = (this.mobile = matchMedia('(pointer: coarse)').matches || innerWidth < 900);
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    this.r.toneMapping = THREE.ACESFilmicToneMapping; this.r.toneMappingExposure = 0.92; this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.PCFShadowMap; this.r.info.autoReset = false;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(42, 1, 0.1, 400); this.cam.position.set(0, 4, 14);
    // HDR environment, rendered from a small light rig into a half-float cube
    const env = new THREE.Scene(); env.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), skyMat(14)));
    const panel = (x, y, z, w, h, c, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
    panel(-14, 16, 14, 16, 5, '#ffe3b8', 9); panel(18, 9, 10, 8, 16, '#59d8e0', 9); panel(-20, 7, 4, 6, 12, '#59b8e0', 5); panel(0, 24, 0, 14, 14, '#ffd9a8', 2.2);
    const pm = new THREE.PMREMGenerator(this.r); this.scene.environment = pm.fromScene(env, 0.02).texture; this.scene.environmentIntensity = 0.34; pm.dispose();
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(200, 40, 24), skyMat(1)); this.sky.frustumCulled = false; this.sky.renderOrder = -10; this.scene.add(this.sky);
    this.scene.fog = new THREE.Fog('#6b3426', 34, 190);
    this.key = new THREE.DirectionalLight('#fff0de', 2.3); this.key.castShadow = true; this.key.shadow.mapSize.set(mob ? 1024 : 2048, mob ? 1024 : 2048); this.key.shadow.bias = -0.0008; this.key.shadow.normalBias = 0.04;
    this.back = new THREE.DirectionalLight('#ff7a35', 1.5); this.back.position.copy(SUN).multiplyScalar(40).setY(14); this.scene.add(this.key, this.key.target, this.back, new THREE.HemisphereLight('#8fd6d6', '#7a4a34', 0.62));
    // A few pooled point lights for flashes
    this.pl = Array.from({ length: mob ? 2 : 3 }, () => { const l = new THREE.PointLight('#fff', 0, 14, 1.6); l.userData.t = 0; this.scene.add(l); return l; });
    this.comp = new EffectComposer(this.r, new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: mob ? 2 : 4 })); this.comp.addPass(new RenderPass(this.scene, this.cam)); this.bloom = new UnrealBloomPass(new THREE.Vector2(2, 2), 0.22, 0.5, 1.5); this.comp.addPass(this.bloom); this.comp.addPass(new OutputPass());
    this.q = +(localStorage.getItem('sb-q') ?? (mob ? 1 : 2)); this.ft = 16; this.fc = 0; this.shake = 0; this.arena = null; this.camP = this.cam.position.clone(); this.camT = new THREE.Vector3(0, 1.6, 0); this.fov = 42; this.resize(); addEventListener('resize', () => this.resize());
  }

  // 0 = no bloom, low resolution; 1 = phone; 2 = desktop
  resize() {
    const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, [1, 1.6, 2][this.q]); this.r.setPixelRatio(d); this.r.setSize(w, h, false); this.comp.setPixelRatio(d); this.comp.setSize(w, h); this.bloom.setSize(w * d * 0.5, h * d * 0.5); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.portrait = h > w;
  }
  setQuality(q) { this.q = q; localStorage.setItem('sb-q', q); this.resize(); }

  setArena(kind) {
    if (this.arena?.kind === kind) return; if (this.arena) { this.scene.remove(this.arena.g); this.arena.g.traverse((o) => { if (o.geometry && !o.userData.keep) o.geometry.dispose(); }); }
    const g = new THREE.Group(); this.arena = { kind, g, fires: [] }; this.scene.add(g); const royale = kind === 'royale';
    const stone = (c, rough = 0.85) => new THREE.MeshStandardMaterial({ color: c, roughness: rough }); const add = (geo, m, x, y, z, sh = true) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = sh; o.receiveShadow = true; g.add(o); return o; };
    const R = royale ? ROYALE_R + 1 : 13.5, tex = stoneTex(royale ? 2048 : 1024, (q, s) => carve(q, s, royale));
    const floor = add(new THREE.CircleGeometry(R, 96), new THREE.MeshStandardMaterial({ map: tex, bumpMap: tex, bumpScale: 2.2, roughness: 0.62, metalness: 0.04 }), 0, 0, 0, false); floor.rotation.x = -Math.PI / 2;
    const lip = add(new THREE.TorusGeometry(R + 0.35, 0.55, 8, 110), stone('#6d4a36'), 0, -0.05, 0); lip.rotation.x = Math.PI / 2;
    // verdigris water around the disc
    this.water = new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, sun: { value: SUN }, fc: { value: new THREE.Color('#7a2f1b') } }, vertexShader: 'varying vec3 w; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }',
      fragmentShader: `uniform float t; uniform vec3 sun, fc; varying vec3 w; ${NOISE} void main(){ vec3 v=normalize(w-cameraPosition); vec2 q=w.xz*.35; vec2 g=vec2(n2(q+t*.25)-n2(q+vec2(.4,0.)+t*.25),n2(q+9.-t*.2)-n2(q+vec2(9.,9.4)-t*.2)); vec3 n=normalize(vec3(g.x*.5,1.,g.y*.5)); vec3 r=reflect(v,n); float f=pow(1.-max(dot(-v,n),0.),3.); vec3 sky=mix(vec3(.6,.2,.06),vec3(.03,.09,.1),smoothstep(0.,.45,r.y)); vec3 c=mix(vec3(.008,.13,.12),sky,.06+f*.55); c+=vec3(2.6,1.,.25)*pow(max(dot(r,sun),0.),90.); float d=length(w-cameraPosition); gl_FragColor=vec4(mix(c,fc*.55,smoothstep(50.,150.,d)),1.); }` });
    const wt = add(new THREE.CircleGeometry(190, 48), this.water, 0, -0.75, 0, false); wt.rotation.x = -Math.PI / 2; wt.receiveShadow = false;
    const col = [], colH = (x, z, h, r, y = -0.8) => { const s = new THREE.CylinderGeometry(r * 0.92, r, h, 12, 1); s.translate(x, y + h / 2, z); const a = new THREE.CylinderGeometry(r * 1.3, r * 1.3, 0.35, 12); a.translate(x, y + 0.2, z); const b = new THREE.CylinderGeometry(r * 1.32, r * 1.05, 0.5, 12); b.translate(x, y + h, z); col.push(s, a, b); };
    const fire = (x, y, z, s = 1) => this.arena.fires.push([x, y, z, s]);
    if (!royale) {
      for (const [x, z, h] of [[-10.5, -9.5, 7], [10.5, -9.5, 5.2], [-15.5, -4, 4.6], [15.5, -4, 7.2], [-6.5, -14, 8.5], [6.5, -14, 8.5]]) colH(x, z, h, 0.85);
      for (const s of [1, -1]) { add(new THREE.CylinderGeometry(0.75, 0.4, 0.9, 10), stone('#2f5d55', 0.45), 8.2 * s, 0.95, -7.4); add(new THREE.CylinderGeometry(0.35, 0.6, 1.1, 8), stone('#6d4a36'), 8.2 * s, 0.2, -7.4); fire(8.2 * s, 1.5, -7.4, 1); }
      this.statue(g, -20, -27, 0.6, 5.2); this.statue(g, 13, -27, -0.45, 5.2);
    } else {
      ROCKS.forEach(([x, z, r], i) => { colH(x, z, i ? 1.6 + (i % 4) * 0.9 : 3.4, r / 1.3, -0.1); if (i % 3 === 0) fire(x, i ? 1.9 + (i % 4) * 0.9 : 3.9, z, i ? 1 : 1.7); });
      for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283; colH(Math.cos(a) * (R + 3.5), Math.sin(a) * (R + 3.5), 3 + ((i * 7) % 5) * 1.3, 1.0); }
      this.statue(g, -30, -52, 0.5, 9); this.statue(g, 22, -54, -0.4, 9);
    }
    const cm = add(mergeGeometries(col), stone('#8d7460'), 0, 0, 0); cm.castShadow = true;
    // stepped pyramids on the horizon
    const py = []; for (const [x, z, s] of [[-62, -100, 1.5], [44, -118, 2.1], [96, -70, 1.3], [-108, -56, 1.7]]) for (let k = 0; k < 6; k++) { const b = new THREE.BoxGeometry((22 - k * 3.4) * s, 3.1 * s, (22 - k * 3.4) * s); b.translate(x, (k * 3 + 0.6) * s, z); py.push(b); }
    const pm = add(mergeGeometries(py), stone('#5a3a3c', 1), 0, 0, 0, false); pm.receiveShadow = false;
    const c = this.key.shadow.camera, e = royale ? 19 : 13; c.left = -e; c.right = e; c.top = e; c.bottom = -e; c.near = 1; c.far = 70; c.updateProjectionMatrix();
    // closing ring (royale) with inside-safe wall
    this.ring = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 9, 96, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: { value: 0 }, r: { value: 1 } }, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `uniform float t,r; varying vec2 u; ${NOISE} void main(){ float n=fbm(vec2(u.x*r*3.2,u.y*3.-t*.9)); float a=smoothstep(u.y*1.05,u.y*1.05+.35,n+.18)*(1.-u.y); vec3 c=mix(vec3(.1,.55,.3),vec3(1.5,2.4,.35),smoothstep(.35,.9,n+(1.-u.y)*.35)); gl_FragColor=vec4(c,a*.75); }` })); this.ring.position.y = 4.4; this.ring.visible = false; g.add(this.ring);
    this.toxic = new THREE.Mesh(new THREE.RingGeometry(1, 60, 96, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, c: { value: new THREE.Vector3() } }, vertexShader: 'varying vec3 w; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }', fragmentShader: `uniform float t; uniform vec3 c; varying vec3 w; ${NOISE} void main(){ float d=length(w.xz-c.xy)-c.z; if(d<0.) discard; float n=fbm(w.xz*.35+vec2(t*.2,-t*.13)); gl_FragColor=vec4(mix(vec3(.03,.16,.08),vec3(.5,.9,.15),smoothstep(.45,.75,n)),.62*smoothstep(0.,.5,d)); }` })); this.toxic.rotation.x = -Math.PI / 2; this.toxic.position.y = 0.05; this.toxic.geometry.dispose(); this.toxic.geometry = new THREE.CircleGeometry(ROYALE_R + 0.6, 64); this.toxic.visible = false; g.add(this.toxic);
  }

  // Colossal stone cobra, built from the same sculpted head the fighter uses.
  statue(g, x, z, ry, s) {
    const m = new THREE.MeshStandardMaterial({ color: '#4f7068', roughness: 0.75, metalness: 0.15 }), G = new THREE.Group(); G.position.set(x, -1.5, z); G.rotation.y = -Math.PI / 2 + ry; G.scale.setScalar(s); g.add(G);
    const pts = [[-0.9, 0, 0.5], [-0.3, 0.18, 0.8], [0.35, 0.22, 0.25], [0.1, 0.34, -0.5], [-0.6, 0.45, -0.45], [-0.55, 0.7, 0.15], [-0.25, 1.05, 0], [-0.3, 1.55, 0], [-0.18, 2.0, 0]].map((p) => new THREE.Vector3(...p));
    const t = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.24, 10); const p = t.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > 1.1) { const k = Math.exp(-(((y - 1.62) / 0.3) ** 2)); p.setZ(i, p.getZ(i) * (1 + k * 2.6)); } } t.computeVertexNormals(); const b = new THREE.Mesh(t, m); b.castShadow = false; G.add(b);
    loadModel('khepra', true).then((o) => { for (const k of ['head', 'jaw']) { const h = new THREE.Mesh(o[k], m); h.userData.keep = 1; h.position.set(0.38, 2.12, 0); h.scale.setScalar(0.74); if (k === 'jaw') { h.rotation.z = -0.35; h.position.y -= 0.08; } G.add(h); } }).catch(() => {});
    const e = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff7a1c').multiplyScalar(3) }); for (const k of [1, -1]) { const q = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), e); q.position.set(0.52, 2.28, 0.25 * k); G.add(q); }
  }

  flash(x, y, z, c, k = 60, t = 0.22) { const l = this.pl.reduce((a, b) => (a.userData.t < b.userData.t ? a : b)); l.position.set(x, y, z); l.color.set(c); l.userData = { t, T: t, k: k * 0.22 }; }

  render(dt, time, focus) {
    this.sky.material.uniforms.t.value = time; if (this.water) this.water.uniforms.t.value = time; if (this.ring) { this.ring.material.uniforms.t.value = time; this.toxic.material.uniforms.t.value = time; } this.sky.position.copy(this.cam.position);
    for (const l of this.pl) { l.userData.t = Math.max(0, l.userData.t - dt); l.intensity = l.userData.t > 0 ? l.userData.k * (l.userData.t / l.userData.T) : 0; }
    if (focus) { this.key.target.position.copy(focus); this.key.position.set(focus.x - 9, 22, focus.z + 14); }
    this.shake *= Math.exp(-dt * 7); const s = this.shake; const cp = this.cam.position.copy(this.camP); cp.x += Math.sin(time * 71) * s; cp.y += Math.sin(time * 87 + 1) * s; if (this.cam.fov !== this.fov) { this.cam.fov = this.fov; this.cam.updateProjectionMatrix(); } this.cam.lookAt(this.camT);
    this.r.info.reset(); if (this.q > 0) this.comp.render(dt); else this.r.render(this.scene, this.cam);
    // step quality down if this device cannot hold ~30 fps
    this.ft += (Math.min(100, dt * 1000) - this.ft) * 0.03; if (++this.fc > 200 && this.ft > 36 && this.q > 0 && !this.lock) { this.fc = 0; this.ft = 20; this.setQuality(this.q - 1); }
  }
}
