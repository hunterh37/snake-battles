// node tools/shot.mjs out.png url [js] [WxH]
import { chromium } from 'playwright-core';
const [out, url, js, size = '1280x720'] = process.argv.slice(2); const [width, height] = size.split('x').map(Number);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }); const p = await b.newPage({ viewport: { width, height } });
p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log(m.type(), m.text().slice(0, 900)); }); p.on('pageerror', (e) => console.log('pageerror', e.message)); await p.goto(url); await p.waitForFunction('window.ready', null, { timeout: 40000 }); if (js) await p.evaluate(js); await p.screenshot({ path: out }); await b.close();
