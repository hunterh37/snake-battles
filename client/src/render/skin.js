// Procedural skin: body pattern textures, the shared scale normal map and the
// shader patch that turns them (plus baked vertex colour) into HDR skin.
import * as THREE from 'three';

const hex = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const ss = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const tri = (x) => Math.abs(((x % 1) + 1) % 1 - 0.5) * 2;

export const LOOK = {
  khepra: { glow: '#ffb020', rim: '#ffcf6a', eye: '#ffd21f', rough: 0.34, metal: 0.25, len: 1, girth: 1,
    body: (u, v) => { const d = tri(u * 13), dor = ss(0.62, 0.5, v); const c = mix(hex('#17409c'), hex('#0b1f57'), tri(u * 6.5) * 0.6); const chev = ss(0.1, 0.02, Math.abs(d - 0.25 - v * 0.9)) * dor; const belly = ss(0.6, 0.68, v); const band = belly * ss(0.72, 0.8, tri(u * 26)); return [...mix(mix(mix(c, hex('#f0a51e'), chev), hex('#f7e0a8'), belly), hex('#d98a14'), band * 0.7), chev * 0.28]; } },
  magmaw: { glow: '#ff5a14', rim: '#ff7a35', eye: '#ffdd55', rough: 0.72, metal: 0.05, len: 0.96, girth: 1.14,
    body: (u, v, n) => { const k = ss(0.16, 0.03, n(u * 46, v * 5)) * (0.35 + 0.65 * ss(0.95, 0.3, v)); const belly = ss(0.68, 0.8, v); return [...mix(mix(mix(hex('#33262a'), hex('#1c1517'), tri(u * 9)), hex('#8c2413'), belly), hex('#ff5a14'), k), k * (1 - belly * 0.5)]; } },
  volta: { glow: '#39d8f2', rim: '#8cf0ff', eye: '#ffffff', rough: 0.22, metal: 0.3, len: 1.04, girth: 0.86,
    body: (u, v) => { const b = ss(0.5, 0.58, tri(u * 15)); const line = ss(0.035, 0.01, Math.abs(v - 0.3)); return [...mix(mix(hex('#0f2748'), hex('#e9f7f4'), b), hex('#39d8f2'), line), line]; } },
  nyx: { glow: '#a23cff', rim: '#c58aff', eye: '#ff3d6e', rough: 0.3, metal: 0.15, len: 1.14, girth: 0.82,
    body: (u, v) => { const l = ss(0.05, 0.015, Math.abs(v - 0.16 - 0.06 * Math.sin(u * 60))) ; const belly = ss(0.6, 0.75, v); return [...mix(mix(hex('#171320'), hex('#3b2052'), belly), hex('#a23cff'), l * 0.9), l * 0.8]; } },
  borea: { glow: '#7fdcff', rim: '#d5f6ff', eye: '#38c8ff', rough: 0.26, metal: 0.08, len: 1.02, girth: 1.3,
    body: (u, v, n) => { const e = n(u * 26 + 3, v * 3.2), sad = ss(0.2, 0.32, e) * ss(0.75, 0.55, v); return [...mix(mix(hex('#e3f1f6'), hex('#6fb4cf'), tri(u * 7) * 0.4), hex('#1f5877'), sad * 0.85), 0]; } },
  dustbell: { glow: '#2fe0cf', rim: '#ffe0a0', eye: '#2fe0cf', rough: 0.6, metal: 0.05, len: 1, girth: 1.04,
    body: (u, v) => { const d = Math.abs(tri(u * 15) - 0) + v * 1.7; const dia = ss(0.86, 0.78, d), rim = ss(0.1, 0.05, Math.abs(d - 0.86)), core = ss(0.3, 0.22, d), belly = ss(0.66, 0.76, v); const tail = ss(0.1, 0.08, u) * tri(u * 60); return [...mix(mix(mix(mix(mix(hex('#b9814a'), hex('#5b3320'), dia), hex('#eedfbb'), rim), hex('#14a79b'), core), hex('#f7e0a8'), belly), hex('#241510'), tail), core * 0.5 * (1 - belly)]; } },
};

function cell(x, y) { // F2-F1 in 2D
  const ix = Math.floor(x), iy = Math.floor(y); let a = 9, b = 9;
  for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const cx = ix + i, cy = iy + j; let h = Math.sin(cx * 127.1 + cy * 311.7) * 43758.5453; h -= Math.floor(h); let g = Math.sin(cx * 269.5 + cy * 183.3) * 43758.5453; g -= Math.floor(g); const d = Math.hypot(cx + h - x, cy + g - y); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
  return b - a;
}

const cache = {};
export function bodyMap(id) {
  if (cache[id]) return cache[id];
  const W = 768, H = 64, px = new Uint8Array(W * H * 4), f = LOOK[id].body;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const c = f(i / W, j / (H - 1), cell), q = (j * W + i) * 4;
    for (let k = 0; k < 3; k++) px[q + k] = Math.sqrt(Math.min(1, Math.max(0, c[k]))) * 255;
    px[q + 3] = Math.min(1, c[3]) * 255;
  }
  const t = new THREE.DataTexture(px, W, H); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return (cache[id] = t);
}

let scales;
export function scaleMap() { // rgb = tangent normal, a = height
  if (scales) return scales;
  const N = 128, h = new Float32Array(N * N), px = new Uint8Array(N * N * 4);
  const one = (x, y) => { // overlapping keeled scale
    const d = Math.hypot(x * 1.08, y * 0.92); return d > 0.5 ? 0 : (0.45 + 0.75 * (y + 0.5)) * Math.sqrt(1 - (d * 2) ** 4) + 0.18 * Math.max(0, 1 - Math.abs(x) * 9);
  };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = i / N, y = j / N; let v = 0; for (const [ox, oy] of [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]]) v = Math.max(v, one(x - ox, y - oy)); h[j * N + i] = v; }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const g = (a, b) => h[((b + N) % N) * N + ((a + N) % N)]; const nx = (g(i - 1, j) - g(i + 1, j)) * 5, ny = (g(i, j - 1) - g(i, j + 1)) * 5, l = Math.hypot(nx, ny, 1), q = (j * N + i) * 4;
    px[q] = (nx / l * 0.5 + 0.5) * 255; px[q + 1] = (ny / l * 0.5 + 0.5) * 255; px[q + 2] = (1 / l * 0.5 + 0.5) * 255; px[q + 3] = Math.min(1, h[j * N + i]) * 255;
  }
  scales = new THREE.DataTexture(px, N, N); scales.wrapS = scales.wrapT = THREE.RepeatWrapping; scales.magFilter = THREE.LinearFilter; scales.minFilter = THREE.LinearMipmapLinearFilter; scales.generateMipmaps = true; scales.anisotropy = 4; scales.needsUpdate = true;
  return scales;
}

// kind: 'body' uses the pattern texture, 'sculpt' uses baked vertex colour.
export function skinMaterial(id, U, kind, rich) {
  const L = LOOK[id], Mat = rich ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  const m = new Mat({ color: 0xffffff, roughness: L.rough, metalness: L.metal, envMapIntensity: 1, side: kind === 'sculpt' ? THREE.DoubleSide : THREE.FrontSide, vertexColors: false });
  if (rich) { m.clearcoat = id === 'magmaw' ? 0.15 : 0.55; m.clearcoatRoughness = 0.28; }
  m.defines = { ...(m.defines || {}), [kind === 'body' ? 'SK_BODY' : 'SK_SCULPT']: 1 };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, { uBody: { value: bodyMap(id) }, uScale: { value: scaleMap() } });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      #ifdef SK_BODY
      attribute vec2 sk;
      #else
      attribute vec4 color;
      #endif
      varying vec2 vSk; varying vec4 vCol; varying vec3 vP;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef SK_BODY
      vSk = sk; vCol = vec4(1.0);
      #else
      vCol = color; vSk = vec2(position.x, 0.0);
      #endif
      vP = position;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D uBody, uScale; uniform vec3 uGlow, uRim, uTint; uniform float uTime, uHeat, uFlash, uVeil, uIce, uDis, uTintK, uRimK; uniform vec3 uDisC;
      varying vec2 vSk; varying vec4 vCol; varying vec3 vP; float skGlow, skH;
      float h31(vec3 p){ p=fract(p*.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      float ns(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f); return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
      .replace('#include <color_fragment>', `
      #ifdef SK_BODY
      vec4 bt = texture2D(uBody, vec2(vSk.x, abs(vSk.y))); vec2 suv = vec2(vSk.y * 9.0, vSk.x * 46.0);
      float bel = smoothstep(.62, .72, abs(vSk.y)); suv.x *= mix(1.0, .22, bel);
      #else
      vec4 bt = vCol; float an = atan(abs(vP.z), vP.y); vec2 suv = vec2(an * 3.2, vP.x * 7.0); float bel = 0.0;
      #endif
      vec4 sc = texture2D(uScale, suv); skH = sc.a;
      float horn = 0.0;
      #ifdef SK_SCULPT
      horn = smoothstep(.02, .3, bt.a);
      #endif
      vec3 alb = bt.rgb * bt.rgb * mix(mix(.42, 1.12, skH), 1.0, horn);
      float n3 = ns(vP * 3.0 + vec3(0.0, uTime * .5, 0.0));
      alb = mix(alb, vec3(.55,.82,.95) * (.55 + .6 * ns(vP * 5.0)), uIce * .85);
      alb = mix(alb, uTint, uTintK);
      if (uVeil > 0.0 && fract(gl_FragCoord.x * .5 + floor(gl_FragCoord.y) * .25) < uVeil) discard;
      float dn = ns(vP * 4.5) * .7 + ns(vP * 11.0) * .3; float dEdge = 0.0;
      if (uDis > 0.0) { if (dn < uDis) discard; dEdge = smoothstep(uDis + .12, uDis, dn); }
      diffuseColor.rgb = alb; skGlow = bt.a;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness * mix(1.25, .85, skH), .12, uIce * .8);')
      .replace('#include <normal_fragment_maps>', `
      { vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(suv), s1 = dFdy(suv);
        vec3 N = normal; vec3 q1p = cross(q1, N), q0p = cross(N, q0); vec3 T = q1p * s0.x + q0p * s1.x, Bt = q1p * s0.y + q0p * s1.y; float dt = max(dot(T,T), dot(Bt,Bt));
        float w = clamp(1.0 - max(length(s0), length(s1)) * 1.6, 0.0, 1.0) * (1.0 - horn);
        if (dt > 0.0) { vec3 mN = sc.xyz * 2.0 - 1.0; mN.xy *= .75 * w; normal = normalize(mat3(T * inversesqrt(dt), Bt * inversesqrt(dt), N) * mN); } }`)
      .replace('#include <emissivemap_fragment>', `
      float fr = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 3.0);
      totalEmissiveRadiance += uGlow * skGlow * uHeat * .62 * (.7 + .6 * n3) * (1.0 - uIce);
      totalEmissiveRadiance += uRim * fr * uRimK * (.4 + .6 * skH) + vec3(1.0, .93, .8) * uFlash * (.35 + fr * 1.5) + uDisC * dEdge * 9.0 + vec3(.3,.7,1.0) * uIce * fr * .9;`);
  };
  m.customProgramCacheKey = () => `skin-${kind}-${rich ? 1 : 0}`;
  return m;
}
