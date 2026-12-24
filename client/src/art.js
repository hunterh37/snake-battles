// Hand-built vector artwork in the style of old matchbox labels.
import { FIGHTERS } from '../../sim/fighters.js';
const INK = '#1d1410', PAPER = '#f3e3bd';
export const PAL = {
  khepra: { field: '#f0a51e', ray: '#df8412', body: '#1f4fb0', pat: '#f7cf5a', belly: '#f7e0a8' },
  magmaw: { field: '#1c7a6c', ray: '#166357', body: '#38282b', pat: '#ff6a1f', belly: '#b23418' },
  volta: { field: '#d63a1e', ray: '#bb2c15', body: '#12386b', pat: '#e9f7f4', belly: '#e9f7f4' },
  nyx: { field: '#e9a39a', ray: '#dd8b84', body: '#1e172b', pat: '#a23cff', belly: '#4a2a66' },
  borea: { field: '#1d3f5e', ray: '#17334d', body: '#e3f1f6', pat: '#4e97b8', belly: '#ffffff' },
  dustbell: { field: '#7c1f2a', ray: '#691822', body: '#c98c50', pat: '#5b3320', belly: '#f7e0a8' },
};
const BODY = 'M18 176 C34 226 150 236 164 196 C176 160 62 178 58 148 C54 118 104 134 108 104 C110 90 100 82 92 76';
const st = `stroke="${INK}" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round"`;
const p = (d, f, x = '') => `<path d="${d}" fill="${f}" ${st} ${x}/>`;
const gem = (x, y, a, l, w, f) => `<g transform="translate(${x} ${y}) rotate(${a})">${p(`M0 0L${-w} ${-l * 0.65}L0 ${-l}L${w} ${-l * 0.65}Z`, f)}<path d="M0 -3V${-l + 4}" stroke="${INK}" stroke-width="1.6"/></g>`;

const EXTRA = {
  khepra: { back: (c) => `${p('M-20 -24C-66 -20 -82 34 -48 78C-34 92 2 92 14 76C36 42 22 4 0 -8Z', c.body)}${p('M-22 -10C-50 -4 -58 34 -38 66C-26 74 -2 74 4 64C18 40 12 14 -2 4Z', c.belly)}<circle cx="-18" cy="34" r="13" fill="#d63a1e" ${st}/>${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<path d="M-18 16l4 -8h-8z" fill="${INK}" transform="rotate(${a} -18 34)"/>`).join('')}${[-62, -38, -14, 10].map((a) => `<path d="M-4 -26L0 -52L6 -26Z" fill="#f7cf5a" ${st} transform="rotate(${a} -6 -4)"/>`).join('')}`, over: () => `<path d="M-26 -8C-4 -18 26 -14 50 -4" fill="none" stroke="#f7cf5a" stroke-width="4.5" stroke-linecap="round"/><circle cx="2" cy="-27" r="5.5" fill="#d63a1e" ${st}/>` },
  magmaw: { back: (c) => `${p('M-10 -22C-22 -58 -56 -70 -82 -54C-60 -52 -48 -36 -38 -12Z', '#ffb163')}${p('M-28 2C-48 -6 -66 0 -76 14C-60 12 -46 18 -36 26Z', '#ffb163')}`, over: (c) => `${p('M36 -18C46 -30 46 -42 38 -52C34 -40 28 -30 22 -23Z', '#ffb163')}<path d="M-26 -14l12 8l-3 11M-14 -6l16 -4M34 -12l8 8" fill="none" stroke="${c.pat}" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>` },
  volta: { back: () => `${p('M-14 -14L-34 -58L-40 -30L-68 -48L-58 -18L-88 -16L-66 4L-88 26L-58 24L-60 50L-36 30L-14 20Z', '#39c6e6')}<path d="M-16 -4L-36 -54M-18 -2L-66 -44M-20 2L-84 -14M-20 6L-84 24M-18 12L-58 46" stroke="${INK}" stroke-width="2.4"/>`, over: (c) => `<path d="M-24 -20C-18 -8 -20 4 -26 12L-14 10C-8 0 -8 -14 -12 -26ZM16 -26C22 -16 22 -4 18 6L30 4C34 -6 32 -16 28 -22Z" fill="${c.pat}"/><path d="M-30 0L-10 -4L-14 4L52 -4" fill="none" stroke="#ffe24a" stroke-width="3"/>` },
  nyx: { back: (c) => `${p('M-8 -26C-40 -46 -70 -44 -96 -26C-68 -30 -50 -22 -34 -8Z', c.pat)}${p('M-24 -12C-56 -18 -78 -6 -92 14C-70 4 -52 8 -34 16Z', c.pat)}${p('M-26 4C-48 8 -62 24 -66 42C-52 30 -40 26 -24 24Z', c.pat)}`, over: (c) => `<path d="M-24 -14C0 -24 28 -16 48 -5" fill="none" stroke="${c.pat}" stroke-width="3.4" stroke-linecap="round"/>` },
  borea: { back: () => gem(-30, -12, -62, 50, 9, '#8fd3ee') + gem(-22, -18, -36, 60, 10, '#c9f0ff') + gem(-10, -22, -10, 46, 9, '#8fd3ee') + gem(-32, 6, -92, 40, 8, '#c9f0ff'), over: (c) => `<path d="M-28 -8C-14 -20 4 -20 10 -14C0 -4 -16 0 -28 4ZM26 -18C36 -16 44 -10 48 -5C40 -2 32 -6 26 -10Z" fill="${c.pat}" opacity=".85"/>${gem(6, -25, 8, 24, 6, '#c9f0ff')}` },
  dustbell: { back: (c) => `${p('M-14 -24C-20 -44 -34 -52 -50 -50C-44 -40 -40 -28 -36 -14Z', PAPER)}${p('M-28 0C-44 -8 -56 -4 -66 4C-52 6 -44 14 -36 20Z', PAPER)}`, over: () => `<path d="M-32 -6C-26 -28 0 -32 20 -27C38 -20 54 -12 54 -4C40 -8 30 -6 24 0C14 -6 2 -4 -4 4C-14 -2 -24 0 -32 -6Z" fill="${PAPER}" stroke="${INK}" stroke-width="2.6"/><path d="M-16 -18l7 -5l6 6l-7 5zM34 -14l5 3" fill="#14a79b" stroke="${INK}" stroke-width="1.8"/>` },
};
const TAIL = {
  khepra: `<g transform="translate(18 172)">${[...Array(8)].map((_, i) => `<path d="M0 -10L3 -24L6 -10Z" transform="rotate(${i * 45}) translate(-3 0)" fill="#f7cf5a" ${st}/>`).join('')}<circle r="10" fill="#f7cf5a" ${st}/></g>`,
  magmaw: `<g transform="translate(18 166)">${[...Array(7)].map((_, i) => `<path d="M-5 -12L0 -28L5 -12Z" transform="rotate(${i * 51})" fill="#ffb163" ${st}/>`).join('')}<circle r="15" fill="#38282b" ${st}/><path d="M-9 -4l8 4l-2 9M-1 0l9 -5" stroke="#ff6a1f" stroke-width="3" fill="none"/></g>`,
  volta: p('M18 184C14 160 0 150 -6 128C10 134 18 146 22 158C28 144 38 136 54 134C44 150 32 162 26 184Z', '#39c6e6'),
  nyx: p('M12 184C4 160 10 128 44 112C32 134 30 158 28 182Z', '#a23cff'),
  borea: gem(18, 182, -34, 46, 8, '#8fd3ee') + gem(24, 182, 30, 42, 8, '#8fd3ee') + gem(20, 184, -4, 56, 9, '#c9f0ff'),
  dustbell: `<g transform="translate(19 180) rotate(-12)">${[0, 1, 2, 3, 4, 5].map((i) => `<ellipse cx="0" cy="${-i * 10}" rx="${12 - i * 1.4}" ry="7" fill="${i % 2 ? '#14a79b' : PAPER}" ${st}/>`).join('')}</g>`,
};
const DASH = { khepra: '3 13', magmaw: '9 8', volta: '14 14', nyx: '2 18', borea: '12 10', dustbell: '10 12' };

export function snake(id) {
  const c = PAL[id], e = EXTRA[id];
  return `<g>${TAIL[id]}<path d="${BODY}" fill="none" stroke="${INK}" stroke-width="37" stroke-linecap="round"/><path d="${BODY}" fill="none" stroke="${c.body}" stroke-width="30" stroke-linecap="round"/><path d="${BODY}" fill="none" stroke="${c.pat}" stroke-width="${id === 'nyx' ? 7 : id === 'volta' ? 30 : 17}" stroke-dasharray="${DASH[id]}"/><path d="${BODY}" fill="none" stroke="#fff" stroke-opacity=".2" stroke-width="5" transform="translate(-4 -8)"/>
  <g transform="translate(98 66) scale(1.12)">${e.back(c)}${p('M-32 8C-16 14 -2 12 8 14L46 25C46 33 38 35 28 34C6 34 -22 34 -36 22Z', c.belly)}${p('M-8 8L50 3L43 25L4 16Z', '#b8324a')}<path d="M22 15C40 12 52 20 62 16M62 16l12 -5M62 16l11 5" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>${p('M-36 14C-42 -14 -20 -31 6 -29C24 -28 36 -20 50 -12C60 -7 60 1 52 4L-2 9C-14 11 -22 24 -36 14Z', c.body)}${e.over(c)}<path d="M34 5L38 23L45 4ZM20 7L22 14L27 6Z" fill="#fff8e2" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/><path d="M36 24L39 15L43 25Z" fill="#fff8e2" stroke="${INK}" stroke-width="2"/><ellipse cx="13" cy="-12" rx="8.5" ry="6.5" fill="${id === 'nyx' ? '#ff3d6e' : '#ffe24a'}" ${st}/><path d="M13 -18V-6" stroke="${INK}" stroke-width="3.4"/><path d="M0 -23L26 -13" stroke="${INK}" stroke-width="5" stroke-linecap="round"/><circle cx="46" cy="-6" r="2.2" fill="${INK}"/></g></g>`;
}
const rays = (n, cx, cy, r, f) => [...Array(n)].map((_, i) => { const a = (i / n) * 6.2832, b = a + 3.1416 / n; return `<path d="M${cx} ${cy}L${(cx + Math.cos(a) * r).toFixed(1)} ${(cy + Math.sin(a) * r).toFixed(1)}L${(cx + Math.cos(b) * r).toFixed(1)} ${(cy + Math.sin(b) * r).toFixed(1)}Z" fill="${f}"/>`; }).join('');

let uid = 0;
export function label(i, { name = true } = {}) { // full matchbox label
  const F = FIGHTERS[i], c = PAL[F.id], k = `lb${uid++}`, H = name ? 252 : 212;
  return `<svg viewBox="0 0 200 ${H}" aria-hidden="true"><defs><clipPath id="${k}"><rect x="11" y="11" width="178" height="${H - 22}" rx="3"/></clipPath></defs><rect x="2" y="2" width="196" height="${H - 4}" rx="7" fill="${PAPER}" stroke="${INK}" stroke-width="4"/><g clip-path="url(#${k})"><rect width="200" height="260" fill="${c.field}"/>${rays(15, 100, 96, 240, c.ray)}<g transform="translate(13 12) scale(.92)">${snake(F.id)}</g>${name ? `<path d="M0 206H200V260H0Z" fill="${INK}"/><path d="M0 206${[...Array(13)].map((_, q) => `L${q * 16 + 8} 198L${q * 16 + 16} 206`).join('')}Z" fill="${INK}"/><text x="100" y="${232}" text-anchor="middle" font-family="Rakkas" font-size="27" fill="${PAPER}">${F.name}</text>` : ''}</g><rect x="11" y="11" width="178" height="${H - 22}" rx="3" fill="none" stroke="${INK}" stroke-width="3"/></svg>`;
}
export function bust(i, flip) { const c = PAL[FIGHTERS[i].id], k = `bu${uid++}`; return `<svg viewBox="0 0 100 100" aria-hidden="true"><defs><clipPath id="${k}"><circle cx="50" cy="50" r="44"/></clipPath></defs><circle cx="50" cy="50" r="47" fill="${PAPER}" stroke="${INK}" stroke-width="4"/><g clip-path="url(#${k})"><rect width="100" height="100" fill="${c.field}"/>${rays(11, 50, 50, 90, c.ray)}<g transform="${flip ? 'translate(100 0) scale(-1 1)' : ''} translate(-26 -4) scale(.78)">${snake(FIGHTERS[i].id)}</g></g><circle cx="50" cy="50" r="44" fill="none" stroke="${INK}" stroke-width="3"/></svg>`; }

export const logo = () => `<svg viewBox="0 0 640 300" role="img" aria-label="Snake Battles"><defs><path id="arc" d="M96 262Q330 214 592 250"/></defs><g><path d="M150 44C104 10 34 34 42 82C50 124 142 104 146 152C150 204 66 212 32 172" fill="none" stroke="${INK}" stroke-width="54" stroke-linecap="round"/><path d="M150 44C104 10 34 34 42 82C50 124 142 104 146 152C150 204 66 212 32 172" fill="none" stroke="#f0a51e" stroke-width="40" stroke-linecap="round"/><path d="M150 44C104 10 34 34 42 82C50 124 142 104 146 152C150 204 66 212 32 172" fill="none" stroke="#d63a1e" stroke-width="22" stroke-dasharray="13 15"/><g transform="translate(160 44) scale(.86) rotate(12)">${p('M-32 8C-16 14 -2 12 8 14L46 25C46 33 38 35 28 34C6 34 -22 34 -36 22Z', PAPER)}${p('M-8 8L50 3L43 25L4 16Z', '#b8324a')}${p('M-36 14C-42 -14 -20 -31 6 -29C24 -28 36 -20 50 -12C60 -7 60 1 52 4L-2 9C-14 11 -22 24 -36 14Z', '#f0a51e')}<path d="M34 5L38 23L45 4Z" fill="#fff8e2" stroke="${INK}" stroke-width="2.4"/><ellipse cx="13" cy="-12" rx="8.5" ry="6.5" fill="${PAPER}" ${st}/><path d="M13 -18V-6" stroke="${INK}" stroke-width="3.6"/><path d="M0 -23L26 -13" stroke="${INK}" stroke-width="5" stroke-linecap="round"/></g></g><g font-family="Rakkas" stroke-linejoin="round" paint-order="stroke" stroke="${INK}" stroke-width="15"><text x="188" y="190" font-size="176" fill="${PAPER}" textLength="410" lengthAdjust="spacingAndGlyphs">nake</text></g><g font-family="Rakkas" paint-order="stroke" stroke="${INK}" stroke-width="13" stroke-linejoin="round"><text font-size="104" fill="#e8472a"><textPath href="#arc" textLength="470" lengthAdjust="spacingAndGlyphs">Battles</textPath></text></g></svg>`;

const ic = (d) => `<svg viewBox="0 0 48 48" aria-hidden="true"><g fill="currentColor" stroke="none">${d}</g></svg>`;
const ln = (d, w = 4.6) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
export const ICON = {
  bite: ic('<path d="M5 12C14 5 34 5 43 12L41 19C38 18 36 17 34 17L31 32L25 17H23L17 32L14 17C12 17 10 18 7 19Z"/><path d="M8 36C16 43 32 43 40 36L38 32C36 33 35 33 34 33L32 27L28 35H20L16 27L14 33C13 33 12 33 10 32Z"/>'),
  tail: ic(ln('M8 40C28 44 44 32 36 20C30 12 18 18 22 26', 6.2) + '<path d="M36 22C30 18 28 8 38 2C38 10 46 12 42 22Z"/>'),
  guard: ic(ln('M24 5C40 5 44 18 43 26C41 38 32 43 24 43C14 43 5 36 6 24C7 14 16 11 24 12C33 13 36 20 35 26C34 32 28 35 23 34C17 33 14 28 16 23C18 20 22 20 24 22', 5)),
  khepra: ic('<path d="M24 3C32 15 39 22 39 31A15 14 0 0 1 9 31C9 22 16 15 24 3Z"/><path d="M17 31A8 8 0 0 0 25 39" stroke="#fff" stroke-opacity=".75" stroke-width="3" fill="none" stroke-linecap="round"/>'),
  magmaw: ic('<path d="M17 45C19 34 10 30 12 18C16 22 18 22 18 26C20 18 17 10 25 2C24 12 32 14 31 25C33 23 34 21 34 17C41 28 30 34 32 45Z"/><path d="M2 45H46" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>'),
  volta: ic('<path d="M27 2L10 26H21L15 46L39 19H27L34 2Z"/>'),
  nyx: ic('<path d="M30 3A21 21 0 1 0 45 32A17 17 0 0 1 30 3Z"/>' + '<path d="M29 17l5 7l8 -1l-6 6l3 8l-8 -4l-6 5l1 -8l-7 -5l8 -1z"/>'),
  borea: ic(ln('M10 12C10 4 38 4 38 12S10 18 10 25S38 31 38 38S10 44 10 38', 5.4)),
  dustbell: ic('<ellipse cx="24" cy="38" rx="13" ry="7"/><ellipse cx="24" cy="27" rx="10.5" ry="6"/><ellipse cx="24" cy="17" rx="8" ry="5"/><ellipse cx="24" cy="8.5" rx="5.4" ry="4"/>' + ln('M5 14C2 20 2 28 5 34M43 14C46 20 46 28 43 34', 3.4)),
  egg: ic('<path d="M24 4C35 4 40 20 40 29A16 15 0 0 1 8 29C8 20 13 4 24 4Z"/>'),
  back: ic(ln('M30 8L14 24L30 40', 6)), gear: ic('<path d="M20 3h8l1.4 6 4 1.8 5.3-3.2 5.6 5.7-3.2 5.2L43 22.6 46 24v4l-4.900 2.200-1.800 4 3.200 5.200-5.700 5.600-5.200-3.100-3.600 1.600L27 46h-7l-1.500-5.200-3.800-1.600-5.100 3-5.600-5.700 3-5.100-1.600-3.700L2 26v-6l5.300-1.600 1.700-3.800-3.100-5 5.700-5.700 5 3.100L18.700 8.600ZM24 16.500a7.500 7.500 0 1 0 0 15a7.500 7.500 0 1 0 0-15Z" fill-rule="evenodd"/>'), help: ic(ln('M15 16C15 5 34 5 33 16C32 23 24 22 24 30', 5.6) + '<circle cx="24" cy="40" r="3.8"/>'),
};
export const flame = `<svg viewBox="0 0 30 44" aria-hidden="true"><path d="M15 1C19 12 29 17 28 29C27 38 21 43 15 43S3 38 2 29C1 21 9 17 9 9C13 12 14 14 15 1Z" fill="#e8472a" stroke="${INK}" stroke-width="2.4"/><path d="M15 18C17 25 22 27 21 33C20 38 18 40 15 40S9 37 9 33C9 27 14 26 15 18Z" fill="#ffd34a"/></svg>`;
