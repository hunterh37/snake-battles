// Sculpts every fighter head, jaw and tail weapon from signed distance fields,
// polygonises them with surface nets, bakes colour, occlusion and an emissive
// mask into the vertices and writes one GLB per fighter.
//   node tools/sculpt.mjs            all fighters, in parallel processes
//   node tools/sculpt.mjs khepra     one fighter
import { writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const LO = process.argv[3] === 'lo';
const H = LO ? 0.05 : 0.0225;
const { hypot, abs, max, min, sin, cos, atan2, floor, PI } = Math;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v));
const mix = (a, b, t) => a + (b - a) * t;
const ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const hex = (h) => [1, 3, 5].map((i) => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const mixc = (a, b, t) => a.map((v, i) => mix(v, b[i], t));

// ---- distance fields
const ell = (x, y, z, c, r) => { const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2]; const k = hypot(a, b, d); const k1 = hypot(a / r[0], b / r[1], d / r[2]); return k1 < 1e-6 ? -min(...r) : k * (k - 1) / k1; };
const cap = (x, y, z, a, b, r0, r1 = r0) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2]; const t = clamp(((x - a[0]) * bx + (y - a[1]) * by + (z - a[2]) * bz) / (bx * bx + by * by + bz * bz)); return hypot(x - a[0] - bx * t, y - a[1] - by * t, z - a[2] - bz * t) - mix(r0, r1, t); };
const su = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
const sd = (a, b, k) => -su(-a, b, k); // a minus b
const vor = (x, y, z) => { // F2 - F1 cell noise, used for lava cracks and ice facets
  const ix = floor(x), iy = floor(y), iz = floor(z); let f1 = 9, f2 = 9, id = 0;
  for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) {
    const cx = ix + i, cy = iy + j, cz = iz + k; let h = sin(cx * 127.1 + cy * 311.7 + cz * 74.7) * 43758.5453; h -= floor(h); let g = sin(cx * 269.5 + cy * 183.3 + cz * 246.1) * 43758.5453; g -= floor(g); let q = sin(cx * 113.5 + cy * 271.9 + cz * 124.6) * 43758.5453; q -= floor(q);
    const d = hypot(cx + h - x, cy + g - y, cz + q - z); if (d < f1) { f2 = f1; f1 = d; id = h; } else if (d < f2) f2 = d;
  } return [f2 - f1, id];
};

function nets(f, lo, hi, h = H) {
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / h) + 1), [nx, ny, nz] = n, V = new Float32Array(nx * ny * nz);
  for (let k = 0, q = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, q++) V[q] = f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
  const id = new Int32Array(V.length).fill(-1), P = [], I = [], at = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let c = 0, sx = 0, sy = 0, sz = 0, neg = 0; const v = [];
    for (let q = 0; q < 8; q++) { v[q] = V[at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]; if (v[q] < 0) neg++; }
    if (!neg || neg === 8) continue;
    for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) { if (a & b) continue; const e = a | b; if (v[a] < 0 === v[e] < 0) continue; const t = v[a] / (v[a] - v[e]); sx += (a & 1) + (b === 1 ? t : 0); sy += ((a >> 1) & 1) + (b === 2 ? t : 0); sz += (a >> 2) + (b === 4 ? t : 0); c++; }
    id[at(i, j, k)] = P.length / 3; P.push(lo[0] + (i + sx / c) * h, lo[1] + (j + sy / c) * h, lo[2] + (k + sz / c) * h);
  }
  const quad = (a, b, c, d, fl) => { if (min(a, b, c, d) < 0) return; if (fl) I.push(a, b, c, a, c, d); else I.push(a, c, b, a, d, c); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = V[at(i, j, k)] < 0;
    if (s !== V[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], s);
    if (s !== V[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], s);
    if (s !== V[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], s);
  }
  return { P, I };
}

class Part {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; }
  field(f, col, lo, hi, h) {
    const { P, I } = nets(f, lo, hi, LO ? H : h), b = this.p.length / 3, e = 0.008;
    for (let q = 0; q < P.length; q += 3) {
      let [x, y, z] = [P[q], P[q + 1], P[q + 2]], nx, ny, nz;
      for (let r = 0; r < 2; r++) { // gradient normal, then project onto the surface
        nx = f(x + e, y, z) - f(x - e, y, z); ny = f(x, y + e, z) - f(x, y - e, z); nz = f(x, y, z + e) - f(x, y, z - e); const l = hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
        if (!r) { const d = clamp(f(x, y, z), -0.012, 0.012); x -= nx * d; y -= ny * d; z -= nz * d; }
      }
      let ao = 0; for (const [s, w] of [[0.05, 1], [0.12, 0.7], [0.26, 0.5]]) ao += w * max(0, s - f(x + nx * s, y + ny * s, z + nz * s)) / s;
      const k = clamp(1 - ao * 0.55, 0.18, 1), [rgb, glow] = col(x, y, z, nx, ny, nz);
      this.p.push(x, y, z); this.n.push(nx, ny, nz); this.c.push(rgb[0] * k, rgb[1] * k, rgb[2] * k, glow);
    }
    for (const q of I) this.i.push(b + q); return this;
  }
  // Tapered tube along a curve: horns, fangs, spikes, crystals.
  horn(pts, r0, r1, colA, colB, { seg = 14, sides = 9, ridge = 0, glow = 0, flat = 1, facet = 0 } = {}) {
    const C = (t) => { const n = pts.length - 1, u = t * n, i = min(n - 1, floor(u)), f = u - i, g = (j) => pts[clamp(j, 0, n)]; return [0, 1, 2].map((a) => { const p0 = g(i - 1)[a], p1 = g(i)[a], p2 = g(i + 1)[a], p3 = g(i + 2)[a]; return 0.5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f * f * f); }); };
    const b = this.p.length / 3; let up = [0.01, 1, 0.02];
    for (let i = 0; i <= seg; i++) {
      const t = i / seg, c = C(t), d = C(min(1, t + 0.01)), e = C(max(0, t - 0.01)); let T = [d[0] - e[0], d[1] - e[1], d[2] - e[2]]; const l = hypot(...T) || 1; T = T.map((v) => v / l);
      let S = [up[1] * T[2] - up[2] * T[1], up[2] * T[0] - up[0] * T[2], up[0] * T[1] - up[1] * T[0]]; const sl = hypot(...S) || 1; S = S.map((v) => v / sl); const U = [T[1] * S[2] - T[2] * S[1], T[2] * S[0] - T[0] * S[2], T[0] * S[1] - T[1] * S[0]]; up = U;
      const w = max(0.002, mix(r0, r1, facet ? (t < 0.72 ? t * 0.35 : 0.25 + (t - 0.72) * 2.68) : t ** 1.15)) * (1 + ridge * sin(t * 46));
      const rgb = mixc(colA, colB, t), k = 0.55 + 0.45 * ss(0, 0.3, t);
      for (let s = 0; s < sides; s++) { const a = s / sides * PI * 2, x = cos(a) * flat, y = sin(a); const n = [0, 1, 2].map((q) => S[q] * x + U[q] * y); this.p.push(c[0] + n[0] * w, c[1] + n[1] * w, c[2] + n[2] * w); this.n.push(...n); this.c.push(rgb[0] * k, rgb[1] * k, rgb[2] * k, glow * ss(0.25, 1, t)); }
      if (i) for (let s = 0; s < sides; s++) { const q = b + (i - 1) * sides, a = q + s, c2 = q + (s + 1) % sides; this.i.push(a, c2, a + sides, c2, c2 + sides, a + sides); }
    } return this;
  }
  pair(pts, ...a) { this.horn(pts, ...a); return this.horn(pts.map(([x, y, z]) => [x, y, -z]), ...a); }
  // Thin webbed fan used for Volta's ear fins. Rays from a root to a rim.
  fan(root, rim, col, colE, glow) {
    for (const m of [1, -1]) for (const side of [1, -1]) {
      const b = this.p.length / 3; this.p.push(root[0], root[1], root[2] * m); this.n.push(side * 0.5, 0.2, 0.8 * m); this.c.push(...col, 0);
      rim.forEach(([x, y, z], i) => { this.p.push(x, y, z * m); this.n.push(side * 0.5, 0.2, 0.8 * m); this.c.push(...(i % 2 ? col : colE), i % 2 ? glow * 0.25 : glow); });
      for (let i = 0; i < rim.length - 1; i++) if ((side > 0) === (m > 0)) this.i.push(b, b + 1 + i, b + 2 + i); else this.i.push(b, b + 2 + i, b + 1 + i);
    } return this;
  }
}

// ---- shared snake anatomy; q holds the proportions of one species
function head(q) {
  const { sn = 0.34, len = 1, jw = 0.36, cr = 0.33, brow = 0.09, flat = 1 } = q;
  const top = (x, y, z) => {
    const a = abs(z); y /= flat;
    let d = ell(x, y, z, [-0.12, 0.13, 0], [0.62, cr, 0.45]);
    d = su(d, ell(x, y, z, [0.5 * len, 0.05, 0], [0.56 * len, 0.235, sn]), 0.22);
    d = su(d, ell(x, y, a, [-0.36, 0.0, jw], [0.4, 0.25, 0.25]), 0.2);
    d = su(d, cap(x, y, z, [-0.4, 0.02, 0], [-1.05, -0.02, 0], 0.36, 0.33), 0.25);
    d = su(d, cap(x, y, a, [-0.22, 0.34, 0.34], [0.46 * len, 0.235, 0.24], brow, brow * 0.5), 0.07);
    d = su(d, cap(x, y, z, [0.05, 0.4, 0], [0.95 * len, 0.2, 0], 0.03, 0.02), 0.14);
    d = sd(d, ell(x, y, a, [0.18 * len, 0.2, 0.43], [0.15, 0.115, 0.12]), 0.04);
    d = sd(d, ell(x, y, a, [0.98 * len, 0.13, 0.13], [0.045, 0.035, 0.05]), 0.03);
    if (q.pit) d = sd(d, ell(x, y, a, [0.62 * len, 0.08, 0.34], [0.06, 0.045, 0.06]), 0.03);
    const lip = -0.065 + 0.05 * sin(x * 3.2 + 0.6) * ss(-0.4, 0.2, x); // mouth line
    const cut = max(y - lip, -0.42 - x);
    d = sd(d, cut, 0.03);
    d = sd(d, ell(x, y, z, [0.32 * len, -0.09, 0], [0.62 * len, 0.13, sn * 0.72]), 0.03);
    return d + (q.dent ? q.dent(x, y, z) : 0);
  };
  const low = (x, y, z) => {
    const a = abs(z); let d = ell(x, y, z, [0.24 * len, -0.15, 0], [0.76 * len, 0.17, sn * 0.98]);
    d = su(d, ell(x, y, a, [-0.32, -0.12, jw * 0.8], [0.32, 0.17, 0.2]), 0.12);
    d = su(d, cap(x, y, z, [-0.35, -0.12, 0], [-0.75, -0.1, 0], 0.24, 0.2), 0.15);
    const lip = -0.085 + 0.05 * sin(x * 3.2 + 0.6) * ss(-0.4, 0.2, x);
    d = max(d, y - lip); d = sd(d, ell(x, y, z, [0.24 * len, -0.06, 0], [0.62 * len, 0.13, sn * 0.72]), 0.03); return d;
  };
  return { top, low };
}
const FLESH = hex('#b8324a'), IVORY = hex('#fff1cf'), BONE = hex('#efe0bd');

function build(q) {
  const { top, low } = head(q), L = q.len ?? 1, sn = q.sn ?? 0.34;
  const flesh = q.flesh ? hex(q.flesh) : FLESH;
  const inside = (x, y, z, ny) => y < 0.06 && x > -0.32 && x < 0.93 * L && abs(z) < sn * 0.78 && ny < -0.25;
  const U = new Part(), J = new Part(), T = new Part(), G = new Part();
  U.field(top, (x, y, z, nx, ny, nz) => { if (inside(x, y, z, ny)) return [mixc(flesh, hex('#2a0610'), ss(0.4, -0.2, x)), 0]; const s = ell(x, y, abs(z), [0.18 * L, 0.2, 0.43], [0.19, 0.15, 0.16]); const [c, g] = q.skin(x, y, z, ny); return s < 0 ? [mixc(c, hex('#0b0708'), 0.85), 0] : [c, g]; }, [-1.45, -0.5, -0.85], [1.35 * L, 0.72, 0.85]);
  J.field(low, (x, y, z, nx, ny) => (ny > 0.35 && x < 0.95 * L && abs(z) < sn * 0.8 ? [flesh, 0] : [mixc(q.belly, q.skin(x, y + 0.3, z, 0)[0], ss(0.18, 0.4, abs(z)) * 0.6), 0]), [-1.1, -0.5, -0.75], [1.2 * L, 0.12, 0.75]);
  const fl = q.fang ?? 0.42;
  U.pair([[0.72 * L, 0.02, 0.17], [0.78 * L, -fl * 0.45, 0.185], [0.7 * L, -fl, 0.17]], 0.05, 0.004, IVORY, IVORY, { seg: 10, glow: q.fangGlow || 0 });
  for (const x of [0.5, 0.3, 0.12]) U.pair([[x * L, 0, sn * 0.62], [x * L, -0.1, sn * 0.62], [x * L - 0.03, -0.15, sn * 0.6]], 0.026, 0.003, IVORY, IVORY, { seg: 4, sides: 6 });
  J.pair([[0.78 * L, -0.1, 0.16], [0.8 * L, 0.03, 0.165], [0.77 * L, 0.12, 0.155]], 0.032, 0.003, IVORY, IVORY, { seg: 6, sides: 7 });
  for (const x of [0.58, 0.38, 0.18]) J.pair([[x * L, -0.1, sn * 0.66], [x * L, 0.03, sn * 0.66], [x * L - 0.02, 0.07, sn * 0.64]], 0.024, 0.003, IVORY, IVORY, { seg: 4, sides: 6 });
  const tc = hex(q.tongue || '#1d0a12');
  G.horn([[0, 0, 0], [0.4, 0.02, 0], [0.78, 0, 0]], 0.045, 0.032, tc, tc, { flat: 1, seg: 8, sides: 6 });
  G.pair([[0.76, 0, 0.0], [0.92, 0.03, 0.05], [1.1, 0.1, 0.13]], 0.03, 0.004, tc, tc, { seg: 6, sides: 5 });
  q.extra(U, J, T);
  return { head: U, jaw: J, tongue: G, tail: T };
}

const C = Object.fromEntries(Object.entries({ lapis: '#17409c', deep: '#0b1f57', gold: '#f0a51e', cream: '#f7e0a8', char: '#33262a', soot: '#191315', lava: '#ff5a14', ember: '#8c2413', navy: '#0f2748', foam: '#e9f7f4', cyan: '#39d8f2', ink: '#171320', plum: '#3b2052', violet: '#a23cff', snow: '#e3f1f6', glacier: '#6fb4cf', abyss: '#1f5877', tan: '#b9814a', brown: '#5b3320', bone: '#eedfbb', turq: '#14a79b' }).map(([k, v]) => [k, hex(v)]));

const SPECIES = {
  khepra: { sn: 0.33, len: 0.92, jw: 0.31, cr: 0.36, belly: C.cream,
    skin: (x, y, z) => { const a = abs(z), mask = ss(0.02, 0.0, abs(a - 0.1 - 0.16 * ss(0.9, -0.2, x)) - 0.028) * ss(-0.02, 0.1, y); const band = ss(0.03, 0, abs(x + 0.62) - 0.05) + ss(0.03, 0, abs(x + 0.86) - 0.03); let c = mixc(C.lapis, C.deep, ss(0.5, -0.2, x) * 0.6); c = mixc(c, C.cream, ss(0.02, -0.12, y)); return [mixc(c, C.gold, clamp(mask + band)), mask * 0.35]; },
    extra: (U, J, T) => {
      for (let i = 0; i < 9; i++) { const a = -1.15 + i / 8 * 2.3, l = 0.42 + 0.16 * cos(a * 1.4); U.horn([[-0.34, 0.36 * cos(a) + 0.02, 0.36 * sin(a)], [-0.46, (0.36 + l * 0.55) * cos(a) + 0.04, (0.36 + l * 0.55) * sin(a)], [-0.62, (0.36 + l) * cos(a) + 0.05, (0.36 + l) * sin(a)]], 0.07, 0.006, C.gold, hex('#ffd873'), { flat: 0.55, glow: 0.5, sides: 8 }); }
      U.field((x, y, z) => hypot(hypot(x - 0.12, y - 0.47) - 0.11, z) - 0.028, () => [C.gold, 0.25], [-0.1, 0.25, -0.1], [0.35, 0.7, 0.1]);
      U.field((x, y, z) => ell(x, y, z, [0.12, 0.47, 0], [0.075, 0.075, 0.05]), () => [hex('#ff3b1f'), 0.7], [0, 0.35, -0.1], [0.25, 0.6, 0.1]);
      for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2; T.horn([[-0.3 + cos(a) * 0.12, sin(a) * 0.12, 0], [-0.3 + cos(a) * 0.32, sin(a) * 0.32, 0], [-0.3 + cos(a) * 0.52, sin(a) * 0.52, 0]], 0.05, 0.006, C.gold, hex('#ffd873'), { glow: 0.5, sides: 6, seg: 6 }); }
      T.field((x, y, z) => ell(x, y, z, [-0.3, 0, 0], [0.2, 0.2, 0.11]), () => [C.gold, 0.3], [-0.55, -0.25, -0.2], [0, 0.25, 0.2]);
    } },
  magmaw: { sn: 0.38, len: 0.95, jw: 0.47, cr: 0.31, brow: 0.12, pit: 1, fang: 0.5, belly: C.ember, tongue: '#ff7a1c',
    dent: (x, y, z) => 0.03 * (1 - ss(0, 0.16, vor(x * 3.4, y * 3.4, z * 3.4)[0])),
    skin: (x, y, z) => { const e = vor(x * 3.4, y * 3.4, z * 3.4), k = (1 - ss(0.02, 0.13, e[0])) * ss(0.95, 0.2, x); return [mixc(mixc(C.char, C.soot, e[1]), C.lava, k), k]; },
    extra: (U, J, T) => {
      const h = [C.soot, hex('#ff8a3a')];
      U.pair([[0.0, 0.32, 0.3], [-0.12, 0.72, 0.5], [-0.5, 1.02, 0.62], [-0.95, 1.05, 0.52]], 0.135, 0.008, ...h, { ridge: 0.09, glow: 0.8, seg: 26, sides: 10 });
      U.pair([[-0.35, 0.2, 0.52], [-0.62, 0.38, 0.8], [-1.0, 0.42, 0.92]], 0.09, 0.006, ...h, { ridge: 0.08, glow: 0.5 });
      U.pair([[-0.4, -0.02, 0.56], [-0.62, 0.0, 0.78], [-0.9, -0.05, 0.86]], 0.07, 0.006, ...h, { glow: 0.4 });
      U.horn([[0.82, 0.18, 0], [0.93, 0.42, 0], [0.82, 0.62, 0]], 0.09, 0.006, ...h, { ridge: 0.08, glow: 0.8 });
      T.field((x, y, z) => ell(x, y, z, [-0.4, 0, 0], [0.42, 0.34, 0.34]) + 0.06 * (1 - ss(0, 0.2, vor(x * 4, y * 4, z * 4)[0])), (x, y, z) => { const k = 1 - ss(0.02, 0.16, vor(x * 4, y * 4, z * 4)[0]); return [mixc(C.soot, C.lava, k), k]; }, [-0.95, -0.45, -0.45], [0.15, 0.45, 0.45], 0.03);
      for (let i = 0; i < 7; i++) { const a = i * 2.4, r = i % 2 ? 0.2 : 0.3, x = -0.2 - i * 0.07; T.horn([[x, cos(a) * r, sin(a) * r], [x - 0.08, cos(a) * (r + 0.2), sin(a) * (r + 0.2)], [x - 0.2, cos(a) * (r + 0.38), sin(a) * (r + 0.38)]], 0.085, 0.006, ...h, { glow: 0.7, seg: 7 }); }
    } },
  volta: { sn: 0.27, len: 1.08, jw: 0.27, cr: 0.29, brow: 0.07, belly: C.foam, tongue: '#39d8f2',
    skin: (x, y, z) => { const b = ss(0.05, -0.05, abs(((x + 2.05) % 0.52) - 0.26) - 0.12), st = ss(0.022, 0, abs(abs(z) - 0.2 + x * 0.07) - 0.014) * ss(0.05, 0.12, y); return [mixc(mixc(C.navy, C.foam, b), C.cyan, st), st]; },
    extra: (U, J, T) => {
      const rim = []; for (let i = 0; i < 13; i++) { const a = -0.75 + i / 12 * 2.0, r = (i % 2 ? 0.62 : 0.86) + 0.12 * sin(i / 12 * PI); rim.push([-0.42 - r * 0.62 * cos(a * 0.55), 0.1 + r * sin(a), 0.36 + r * 0.72 * cos(a)]); }
      U.fan([-0.22, 0.08, 0.34], rim, C.navy, C.cyan, 1);
      rim.filter((_, i) => i % 2 === 0).forEach((p) => U.pair([[-0.22, 0.08, 0.34], [(p[0] - 0.22) / 2, (p[1] + 0.08) / 2, (p[2] + 0.38) / 2], p], 0.032, 0.005, C.navy, C.cyan, { glow: 1, seg: 6, sides: 5 }));
      for (let i = 0; i < 5; i++) U.horn([[0.3 - i * 0.24, 0.34 + 0.02 * i, 0], [0.18 - i * 0.24, 0.52 + i * 0.05, 0], [0.0 - i * 0.24, 0.62 + i * 0.08, 0]], 0.05, 0.005, C.navy, C.cyan, { glow: 1, flat: 0.5, seg: 7 });
      for (const s of [1, -1]) { T.horn([[0, 0, 0], [-0.4, 0.22 * s, 0], [-0.85, 0.62 * s, 0], [-1.2, 0.72 * s, 0]], 0.13, 0.008, C.navy, C.cyan, { flat: 0.4, glow: 1, seg: 14 }); T.horn([[-0.1, 0, 0], [-0.55, 0.12 * s, 0], [-0.9, 0.2 * s, 0]], 0.1, 0.008, C.foam, C.cyan, { flat: 0.4, glow: 0.8 }); }
    } },
  nyx: { sn: 0.25, len: 1.2, jw: 0.3, cr: 0.27, brow: 0.085, fang: 0.5, belly: C.plum, flesh: '#07050c', tongue: '#a23cff',
    skin: (x, y, z) => { const a = abs(z), v = ss(0.02, 0, abs(a - 0.05 - 0.2 * ss(1.1, 0, x)) - 0.012) * ss(0.06, 0.14, y) * ss(1.1, 0.8, x); return [mixc(mixc(C.ink, C.plum, ss(0.1, -0.15, y)), C.violet, v), v]; },
    extra: (U, J, T) => {
      const h = [C.ink, C.violet];
      for (let i = 0; i < 4; i++) U.pair([[-0.2 - i * 0.16, 0.34 - i * 0.07, 0.2 + i * 0.09], [-0.62 - i * 0.14, 0.44 - i * 0.12, 0.32 + i * 0.13], [-1.2 - i * 0.08, 0.42 - i * 0.2, 0.4 + i * 0.16]], 0.065, 0.004, ...h, { flat: 0.45, glow: 0.9, seg: 12 });
      T.horn([[0, 0, 0], [-0.45, 0.1, 0], [-0.95, 0.5, 0], [-1.05, 1.0, 0]], 0.17, 0.006, ...h, { flat: 0.24, glow: 1, seg: 20, sides: 10 });
      T.horn([[-0.2, 0.0, 0], [-0.6, -0.12, 0], [-1.0, -0.05, 0]], 0.1, 0.006, ...h, { flat: 0.3, glow: 0.8 });
    } },
  borea: { sn: 0.42, len: 0.98, jw: 0.42, cr: 0.36, brow: 0.11, pit: 1, fang: 0.38, belly: C.snow, flesh: '#2f6e93', tongue: '#7fd6f5',
    skin: (x, y, z) => { const e = vor(x * 2.4 + 5, y * 2.4, z * 2.4), k = ss(0.12, 0.2, e[0]); const s = ss(0.03, 0, abs(abs(z) - 0.24) - 0.05) * ss(0.02, 0.14, y); return [mixc(mixc(C.snow, C.glacier, (1 - k) * 0.7), C.abyss, s * 0.85), 0]; },
    extra: (U, J, T) => {
      const h = [C.glacier, hex('#f4feff')], o = { sides: 6, seg: 8, glow: 0.45, facet: 1 };
      const cr = [[0, 0.7, 0.1], [0.34, 0.56, 0.085], [-0.34, 0.56, 0.085], [0.72, 0.5, 0.08], [-0.72, 0.5, 0.08], [1.1, 0.4, 0.07], [-1.1, 0.4, 0.07]];
      for (const [a, l, r] of cr) U.horn([[-0.28, 0.32 * cos(a), 0.36 * sin(a)], [-0.45, (0.32 + l * 0.5) * cos(a), (0.36 + l * 0.5) * sin(a)], [-0.62, (0.32 + l) * cos(a), (0.36 + l) * sin(a)]], r, 0.004, ...h, o);
      U.pair([[0.2, 0.33, 0.22], [0.12, 0.47, 0.27], [0.04, 0.58, 0.31]], 0.06, 0.004, ...h, o);
      J.pair([[0.05, -0.22, 0.2], [-0.02, -0.36, 0.24], [-0.1, -0.52, 0.27]], 0.055, 0.004, ...h, o); J.horn([[0.6, -0.24, 0], [0.55, -0.4, 0], [0.45, -0.54, 0]], 0.06, 0.004, ...h, o);
      for (let i = 0; i < 9; i++) { const a = i * 2.4, s = 0.35 + (i % 3) * 0.16; T.horn([[-0.1, 0, 0], [-0.3 - s * 0.4, cos(a) * s * 0.5, sin(a) * s * 0.5], [-0.4 - s * 0.9, cos(a) * s, sin(a) * s]], 0.12, 0.005, ...h, o); }
    } },
  dustbell: { sn: 0.35, len: 0.95, jw: 0.44, cr: 0.31, brow: 0.12, pit: 1, fang: 0.46, belly: C.cream, tongue: '#0f5e58',
    skin: (x, y, z) => { const a = abs(z), m = ss(0.03, 0, a - (0.16 + 0.2 * ss(0.95, 0.1, x) - 0.12 * ss(-0.2, -0.6, x))) * ss(0.08, 0.16, y) * ss(-0.72, -0.62, x); const t = ss(0.02, 0, abs(hypot(x + 0.12, z) - 0.13) - 0.022) * m; const stripe = ss(0.03, 0, abs(a - 0.4 + x * 0.12) - 0.035) * (1 - m); return [mixc(mixc(mixc(C.tan, C.brown, stripe), C.bone, m), C.turq, t), t * 0.8]; },
    dent: (x, y, z) => { const a = abs(z); return y > 0.05 ? 0.018 * ss(0.02, 0, abs(a - (0.16 + 0.2 * ss(0.95, 0.1, x) - 0.12 * ss(-0.2, -0.6, x))) - 0.01) : 0; },
    extra: (U, J, T) => {
      const h = [C.brown, C.bone];
      U.pair([[0.12, 0.34, 0.26], [0.02, 0.52, 0.34], [-0.16, 0.64, 0.38]], 0.075, 0.006, ...h, { ridge: 0.06 });
      for (let i = 0; i < 3; i++) U.pair([[-0.4 - i * 0.14, 0.14 - i * 0.05, 0.52 - i * 0.05], [-0.56 - i * 0.14, 0.2 - i * 0.04, 0.66 - i * 0.04], [-0.76 - i * 0.14, 0.2 - i * 0.04, 0.74 - i * 0.04]], 0.06, 0.005, ...h, {});
      T.field((x, y, z) => { let d = 9; for (let i = 0; i < 7; i++) { const r = 0.27 - i * 0.024, c = -0.1 - i * 0.2; d = su(d, ell(x, y, z, [c, 0, 0], [0.125, r, r * 0.72]), 0.05); } return d; }, (x) => { const k = ss(0.05, 0.0, abs(((x + 4.0) % 0.2) - 0.1) - 0.02); return [mixc(C.bone, C.turq, k * 0.9), k * 0.6]; }, [-1.6, -0.4, -0.35], [0.2, 0.4, 0.35], 0.028);
    } },
};

// ---- minimal GLB writer (quantised attributes)
function glb(parts, file) {
  const S = 2, bufs = [], views = [], acc = [], meshes = [], nodes = []; let off = 0;
  const push = (ta, target, a) => { const b = Buffer.from(ta.buffer, ta.byteOffset, ta.byteLength), pad = (4 - (b.length % 4)) % 4; bufs.push(b, Buffer.alloc(pad)); views.push({ buffer: 0, byteOffset: off, byteLength: b.length, target, ...(a.stride ? { byteStride: a.stride } : {}) }); off += b.length + pad; const { stride, ...rest } = a; acc.push({ bufferView: views.length - 1, ...rest }); return acc.length - 1; };
  for (const [name, P] of Object.entries(parts)) {
    const n = P.p.length / 3, pos = new Int16Array(n * 4), nor = new Int8Array(n * 4), col = new Uint8Array(n * 4); const lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9];
    for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { const v = Math.round(clamp(P.p[i * 3 + k] / S, -1, 1) * 32767); pos[i * 4 + k] = v; lo[k] = min(lo[k], v); hi[k] = max(hi[k], v); nor[i * 4 + k] = Math.round(clamp(P.n[i * 3 + k], -1, 1) * 127); } for (let k = 0; k < 4; k++) col[i * 4 + k] = Math.round(clamp(k < 3 ? Math.sqrt(P.c[i * 4 + k]) : P.c[i * 4 + 3]) * 255); }
    const idx = n > 65535 ? new Uint32Array(P.i) : new Uint16Array(P.i);
    const attributes = { POSITION: push(pos, 34962, { stride: 8, componentType: 5122, normalized: true, count: n, type: 'VEC3', min: lo, max: hi }), NORMAL: push(nor, 34962, { stride: 4, componentType: 5120, normalized: true, count: n, type: 'VEC3' }), COLOR_0: push(col, 34962, { componentType: 5121, normalized: true, count: n, type: 'VEC4' }) };
    meshes.push({ name, primitives: [{ attributes, indices: push(idx, 34963, { componentType: n > 65535 ? 5125 : 5123, count: P.i.length, type: 'SCALAR' }), material: 0 }] }); nodes.push({ name, mesh: meshes.length - 1, scale: [S, S, S] });
  }
  const json = { asset: { version: '2.0', generator: 'snake-battles sculpt' }, extensionsUsed: ['KHR_mesh_quantization'], extensionsRequired: ['KHR_mesh_quantization'], scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }], nodes, meshes, materials: [{ name: 'skin', pbrMetallicRoughness: { roughnessFactor: 0.45, metallicFactor: 0.1 } }], accessors: acc, bufferViews: views, buffers: [{ byteLength: off }] };
  let j = Buffer.from(JSON.stringify(json)); j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 0x20)]); const bin = Buffer.concat(bufs), h = Buffer.alloc(20); h.write('glTF', 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + j.length + bin.length, 8); h.writeUInt32LE(j.length, 12); h.write('JSON', 16); const bh = Buffer.alloc(8); bh.writeUInt32LE(bin.length, 0); bh.write('BIN\0', 4); writeFileSync(file, Buffer.concat([h, j, bh, bin]));
}

const only = process.argv[2], self = fileURLToPath(import.meta.url);
if (only) {
  const t = Date.now(), parts = build(SPECIES[only]); glb(parts, fileURLToPath(new URL(`../client/public/models/${only}${LO ? '-lo' : ''}.glb`, import.meta.url)));
  console.log(only, Object.entries(parts).map(([k, p]) => `${k} ${p.p.length / 3}v`).join(' '), `${Date.now() - t}ms`);
} else {
  const ids = Object.keys(SPECIES).flatMap((k) => [[k], [k, 'lo']]); const run = async () => { while (ids.length) { const id = ids.shift(); await new Promise((r) => { spawn(process.execPath, [self, ...id], { stdio: 'inherit' }).on('exit', r); }); } };
  await Promise.all([run(), run(), run()]);
}
