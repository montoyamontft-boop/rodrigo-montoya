// Frame capture with headless Chromium. Serves engine + data over a local HTTP server.
//   node capture.cjs stills OUTDIR t1,t2,...  [dpr] [bg]
//   node capture.cjs frames OUTDIR start end fps [dpr] [workers]
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = __dirname, REPO = path.resolve(__dirname, '..', '..');
const MAP = { '/data/': path.join(REPO, 'build/mezquital/geo/'), '/font/': path.join(REPO, 'build/mezquital/raw/font/') };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.ttf': 'font/ttf' };
function serve() {
  return new Promise(res => {
    const srv = http.createServer((req, rsp) => {
      let u = decodeURIComponent(req.url.split('?')[0]); if (u === '/') u = '/index.html';
      let f = path.join(ROOT, u);
      for (const [k, v] of Object.entries(MAP)) if (u.startsWith(k)) f = path.join(v, u.slice(k.length));
      fs.readFile(f, (e, d) => { if (e) { rsp.writeHead(404); rsp.end(); return; } rsp.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); rsp.end(d); });
    }).listen(0, '127.0.0.1', () => res(srv));
  });
}
async function openPage(browser, port, dpr, bg) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: dpr });
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.error('[page]', m.text()); });
  page.on('pageerror', e => console.error('[pageerror]', e.message));
  await page.goto(`http://127.0.0.1:${port}/?dpr=${dpr}${bg ? '&bg=1' : ''}`);
  await page.evaluate(() => window.READY);
  return page;
}
async function shot(page, t, file) {
  await page.evaluate(t => window.renderAt(t), t);
  await page.screenshot({ path: file, omitBackground: true, clip: { x: 0, y: 0, width: 1920, height: 1080 } });
}
(async () => {
  const [mode, out, ...rest] = process.argv.slice(2);
  fs.mkdirSync(out, { recursive: true });
  const srv = await serve(); const port = srv.address().port;
  const browser = await chromium.launch({ args: ['--disable-gpu-vsync', '--force-color-profile=srgb'] });
  try {
    if (mode === 'stills') {
      const times = rest[0].split(',').map(Number), dpr = +(rest[1] || 1), bg = rest[2] !== '0';
      const page = await openPage(browser, port, dpr, bg);
      for (const t of times) { const t0 = Date.now(); await shot(page, t, path.join(out, `t${t.toFixed(2).padStart(7, '0')}.png`)); console.log('still', t, Date.now() - t0, 'ms'); }
    } else if (mode === 'frames') {
      const [a, b, fpsS, dprS, wS, bgS] = rest; const fpsN = fpsS.includes('/') ? eval(fpsS) : +fpsS;
      const dpr = +(dprS || 1), workers = +(wS || 4), bg = bgS === '1';
      const n = Math.round((+b - +a) * fpsN);
      const todo = []; for (let i = 0; i < n; i++) { const f = path.join(out, `f${String(i).padStart(5, '0')}.png`); if (!fs.existsSync(f)) todo.push(i); }
      let next = 0, done = 0; const T0 = Date.now();
      await Promise.all(Array.from({ length: workers }, async () => {
        const page = await openPage(browser, port, dpr, bg);
        while (next < todo.length) {
          const i = todo[next++];
          const f = path.join(out, `f${String(i).padStart(5, '0')}.png`);
          await shot(page, +a + i / fpsN, f + '.tmp.png'); fs.renameSync(f + '.tmp.png', f);
          if (++done % 100 === 0) console.log(`${done}/${todo.length} frames  ${((Date.now() - T0) / done).toFixed(0)} ms/frame`);
        }
      }));
      console.log('frames done', n);
    }
  } finally { await browser.close(); srv.close(); }
})();
