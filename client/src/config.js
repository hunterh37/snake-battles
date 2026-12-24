const q = new URLSearchParams(location.search).get('server');
const local = ['localhost', '127.0.0.1'].includes(location.hostname);
export const SERVER = q && /^wss?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(q) ? q : local && q !== 'live' ? 'ws://localhost:8917' : 'wss://snake-battles-server.onrender.com';
