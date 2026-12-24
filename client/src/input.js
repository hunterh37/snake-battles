// Floating thumbstick on the left, buttons on the right, keyboard as well.
const KEYS = { KeyJ: 1, KeyK: 2, KeyL: 4, KeyI: 8, ShiftLeft: 8, Space: 16 };
export class Input {
  constructor(root) {
    this.x = 0; this.z = 0; this.held = 0; this.tap = 0; this.keys = new Set(); this.on = false; this.sid = null; this.root = root;
    this.zone = root.querySelector('#stickzone'); this.base = root.querySelector('#stick'); this.nub = root.querySelector('#nub');
    this.zone.addEventListener('pointerdown', (e) => { if (this.sid !== null) return; e.preventDefault(); this.sid = e.pointerId; try { this.zone.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ } const r = this.zone.getBoundingClientRect(), h = 58; this.ox = Math.max(r.left + h, Math.min(r.right - h, e.clientX)); this.oy = Math.max(r.top + h, Math.min(r.bottom - h, e.clientY)); this.base.style.transform = `translate(${this.ox - r.left}px,${this.oy - r.top}px)`; this.base.classList.add('live'); this.move(e); });
    this.zone.addEventListener('pointermove', (e) => { if (e.pointerId === this.sid) this.move(e); });
    const up = (e) => { if (e.pointerId !== this.sid) return; this.sid = null; this.x = this.z = 0; this.nub.style.transform = ''; this.base.style.transform = ''; this.base.classList.remove('live'); };
    for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) this.zone.addEventListener(k, up);
    root.querySelectorAll('[data-b]').forEach((el) => {
      const b = +el.dataset.b; el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.dataset.pid = e.pointerId; try { el.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ } this.held |= b; this.tap |= b; el.classList.add('down'); if (navigator.vibrate) navigator.vibrate(8); });
      const off = () => { this.held &= ~b; el.classList.remove('down'); }; for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(k, off); el.addEventListener('contextmenu', (e) => e.preventDefault());
    });
    addEventListener('keydown', (e) => { if (!this.on || e.target.tagName === 'INPUT') return; if (KEYS[e.code]) { if (!e.repeat) this.tap |= KEYS[e.code]; e.preventDefault(); } if (/^Arrow|^Key[WASD]$/.test(e.code)) e.preventDefault(); this.keys.add(e.code); });
    addEventListener('keyup', (e) => this.keys.delete(e.code)); addEventListener('blur', () => this.reset());
  }
  move(e) { const R = 46; let dx = e.clientX - this.ox, dy = e.clientY - this.oy; const l = Math.hypot(dx, dy); if (l > R) { dx *= R / l; dy *= R / l; } this.nub.style.transform = `translate(${dx}px,${dy}px)`; const k = l < 9 ? 0 : 1; this.x = (dx / R) * k; this.z = (dy / R) * k; }
  reset() { this.keys.clear(); this.held = this.tap = 0; this.x = this.z = 0; this.sid = null; this.nub.style.transform = ''; this.root.querySelectorAll('.down').forEach((e) => e.classList.remove('down')); }
  sample() {
    let { x, z } = this, b = this.held | this.tap; this.tap = 0; const K = this.keys; for (const k of K) if (KEYS[k]) b |= KEYS[k];
    const kx = (K.has('KeyD') || K.has('ArrowRight')) - (K.has('KeyA') || K.has('ArrowLeft')), kz = (K.has('KeyS') || K.has('ArrowDown')) - (K.has('KeyW') || K.has('ArrowUp')); if (kx || kz) { x = kx; z = kz; }
    return { x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, b };
  }
}
