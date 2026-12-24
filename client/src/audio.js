// Everything is synthesised: no audio files.
let ac, out, mus, nb, on = localStorage.getItem('sb-snd') !== '0', timer, beat = 0, nextT = 0, hot = 0;
export const soundOn = () => on;
export function setSound(v) { on = v; localStorage.setItem('sb-snd', v ? '1' : '0'); if (out) out.gain.value = v ? 0.8 : 0; }
export function unlock() {
  if (!ac) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; ac = new A(); out = ac.createGain(); out.gain.value = on ? 0.8 : 0; const c = ac.createDynamicsCompressor(); c.threshold.value = -16; c.ratio.value = 5; out.connect(c); c.connect(ac.destination); mus = ac.createGain(); mus.gain.value = 0.42; mus.connect(out); nb = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; nextT = ac.currentTime + 0.1; timer = setInterval(sched, 60); void timer; }
  if (ac.state !== 'running') ac.resume();
}
document.addEventListener('visibilitychange', () => { if (ac) document.hidden ? ac.suspend() : ac.resume(); });
const env = (v, t, a, d, dst) => { const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); g.connect(dst); return g; };
function tone(f, f2, d, v, ty = 'sine', t = 0, dst = out) { t += ac.currentTime; const o = ac.createOscillator(); o.type = ty; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + d); o.connect(env(v, t, 0.004, d, dst)); o.start(t); o.stop(t + d + 0.05); }
function noise(d, f, f2, v, q = 1, ty = 'bandpass', t = 0, dst = out, a = 0.004) { t += ac.currentTime; const s = ac.createBufferSource(); s.buffer = nb; s.loop = true; const b = ac.createBiquadFilter(); b.type = ty; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t + d); s.connect(b); b.connect(env(v, t, a, d, dst)); s.start(t, Math.random() * 0.5); s.stop(t + d + a + 0.05); }
const FX = {
  hit: () => { noise(0.09, 1900, 500, 0.5); tone(190, 70, 0.12, 0.5); }, heavy: () => { noise(0.2, 1100, 160, 0.75, 0.7); tone(140, 38, 0.3, 0.95); tone(320, 90, 0.08, 0.3, 'square'); },
  block: () => { tone(620, 500, 0.09, 0.22, 'triangle'); noise(0.06, 3200, 2000, 0.25); }, parry: () => { tone(1480, 1460, 0.5, 0.25); tone(2230, 2200, 0.4, 0.16); noise(0.05, 6000, 5000, 0.3); },
  bite: () => noise(0.13, 900, 3400, 0.16, 1.4), tail: () => noise(0.24, 300, 1500, 0.28, 1.1, 'bandpass', 0, out, 0.05), hiss: () => noise(0.6, 5200, 7200, 0.16, 0.8, 'bandpass', 0, out, 0.12),
  fire: () => { noise(0.55, 700, 120, 0.7, 0.5, 'lowpass'); tone(90, 34, 0.4, 0.6); }, bolt: () => { noise(0.16, 5200, 900, 0.5, 0.6); tone(1700, 120, 0.16, 0.22, 'sawtooth'); noise(0.5, 260, 60, 0.5, 0.6, 'lowpass', 0.03); },
  ice: () => { for (let i = 0; i < 5; i++) tone(1500 + Math.random() * 2400, 1300, 0.16, 0.1, 'triangle', i * 0.028); noise(0.22, 6200, 3000, 0.26); }, shade: () => { tone(420, 60, 0.42, 0.26, 'sawtooth'); noise(0.4, 1800, 200, 0.3, 3); }, venom: () => { noise(0.2, 2600, 700, 0.3, 4); tone(520, 180, 0.16, 0.18); },
  sound: () => { for (const f of [196, 293, 415]) tone(f, f * 0.98, 0.7, 0.2); rattle(); }, dash: () => noise(0.2, 500, 2200, 0.24, 0.9), jump: () => noise(0.16, 400, 1200, 0.16), thud: () => tone(110, 36, 0.24, 0.7),
  item: () => { tone(660, 660, 0.09, 0.2, 'triangle'); tone(990, 990, 0.14, 0.2, 'triangle', 0.07); }, lvl: () => [523, 659, 784].forEach((f, i) => tone(f, f, 0.2, 0.18, 'triangle', i * 0.07)), click: () => { noise(0.03, 2400, 1800, 0.25); tone(240, 160, 0.05, 0.25); },
  count: () => { drum(1); tone(165, 160, 0.4, 0.4, 'triangle'); }, strike: () => { gong(0.8); FX.heavy(); }, ko: () => { gong(0.9); noise(0.9, 500, 60, 0.8, 0.5, 'lowpass'); }, ult: () => { tone(70, 280, 0.6, 0.5, 'sawtooth'); noise(0.7, 300, 4200, 0.4, 0.8, 'bandpass', 0, out, 0.3); gong(0.4); }, match: () => { noise(0.14, 3000, 5200, 0.4); noise(0.7, 1800, 500, 0.3, 0.5, 'bandpass', 0.12, out, 0.1); },
};
function rattle() { for (let i = 0; i < 14; i++) noise(0.022, 7200, 6400, 0.2, 3, 'bandpass', i * 0.034); }
function gong(v) { for (const [f, k] of [[98, 1], [147, 0.6], [233, 0.4], [311, 0.3], [466, 0.16]]) tone(f, f * 0.985, 1.9, v * 0.3 * k); }
function drum(v, t = 0, dst = out) { tone(128, 46, 0.26, 0.8 * v, 'sine', t, dst); noise(0.05, 900, 300, 0.25 * v, 1, 'bandpass', t, dst); }
export function play(k, gap = 0.03) { if (!ac || !on || ac.state !== 'running') return; const n = ac.currentTime; if (n - (last[k] || 0) < gap) return; last[k] = n; FX[k]?.(); if (k === 'rattle') rattle(); }
const last = {};
export const heat = (v) => { hot = v; };
const SC = [0, 1, 4, 5, 7, 8, 11, 12], LICK = [0, -1, 4, 3, -1, 1, 0, -1, 4, 5, 7, 5, 4, -1, 1, -1];
function sched() { if (ac.state !== 'running' || !on) { nextT = ac.currentTime + 0.1; return; } const sp = hot ? 0.142 : 0.19; while (nextT < ac.currentTime + 0.16) { const t = Math.max(0, nextT - ac.currentTime), b = beat % 16, bar = Math.floor(beat / 16) % 8; if ([0, 3, 6, 10, 12].includes(b)) drum(b ? 0.42 : 0.75, t, mus); if (hot && b % 2) noise(0.025, 6800, 6000, 0.1, 2, 'bandpass', t, mus); if (b === 4 || b === 12) noise(0.09, 1700, 1000, 0.2, 1.2, 'bandpass', t, mus); const n = LICK[(b + bar * 5) % 16]; if (n >= 0 && (bar % 4 !== 3 || b < 8) && (hot || b % 2 === 0)) { const f = 146.8 * 2 ** ((SC[n] + (bar > 5 ? 5 : 0)) / 12); tone(f * 2, f * 1.99, 0.26, 0.13, 'triangle', t, mus); tone(f, f, 0.14, 0.07, 'sawtooth', t, mus); } if (b === 0 && bar % 2 === 0) { tone(73.4, 73.2, sp * 30, 0.16, 'triangle', t, mus); tone(110, 109.8, sp * 30, 0.08, 'triangle', t, mus); } beat++; nextT += sp; } }
