// WebSocket client with ping, reconnect-to-match and a wake-up call for the
// free server, which sleeps when nobody has played for a while.
import { SERVER } from './config.js';
export class Net {
  constructor() { this.h = {}; this.ws = null; this.ping = 0; this.token = null; this.live = false; }
  on(k, f) { this.h[k] = f; return this; }
  emit(k, m) { this.h[k]?.(m); }
  wake() { return fetch(`${SERVER.replace('ws', 'http')}/healthz`, { cache: 'no-store' }).then((r) => r.ok).catch(() => false); }
  connect() {
    if (this.ws?.readyState === 1) return Promise.resolve(); if (this.pending) return this.pending;
    const t0 = Date.now(); const once = () => new Promise((ok, no) => {
      const ws = new WebSocket(SERVER); const to = setTimeout(() => { ws.close(); no(new Error('timeout')); }, 20000);
      ws.onopen = () => { clearTimeout(to); this.ws = ws; clearInterval(this.pi); this.pi = setInterval(() => this.send({ t: 'ping', c: performance.now() }), 2000); this.send({ t: 'ping', c: performance.now() }); ok(); };
      ws.onerror = () => { clearTimeout(to); no(new Error('unreachable')); };
      ws.onclose = () => { clearTimeout(to); no(new Error('closed')); if (this.ws === ws) { this.ws = null; clearInterval(this.pi); this.lost(); } };
      ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === 'pong') { const r = performance.now() - m.c; this.ping = this.ping ? this.ping * 0.7 + r * 0.3 : r; this.emit('pong', m); return; } if (m.t === 'go') { this.token = m.token; this.live = true; } if (m.t === 'end') this.live = false; this.emit(m.t, m); };
    });
    const run = async () => { for (;;) { try { await once(); return; } catch (e) { if (this.quit || Date.now() - t0 > 95000) throw e; await new Promise((r) => setTimeout(r, 1500)); } } };
    const tk = setInterval(() => { const s = Math.round((Date.now() - t0) / 1000); if (s >= 2 && !this.quit) this.emit('waking', s); }, 1000);
    this.quit = false; return (this.pending = run().finally(() => { clearInterval(tk); this.pending = null; }));
  }
  async lost() { if (!this.live || this.quit) { this.emit('lost'); return; } this.emit('dropped'); try { await this.connect(); this.send({ t: 'resume', token: this.token }); } catch { this.live = false; this.emit('lost'); } }
  send(o) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(o)); }
  leave() { this.live = false; this.send({ t: 'leave' }); }
}
