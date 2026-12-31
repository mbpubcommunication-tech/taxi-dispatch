import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
for (const [w, h, tag] of [[390, 844, 'm'], [1280, 760, 'd']]) {
  const p = await (await b.createBrowserContext()).newPage();
  await p.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
  await p.evaluateOnNewDocument(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
  await p.setRequestInterception(true);
  p.on('request', (r) => (r.url().startsWith('http://localhost') ? r.continue() : r.respond({ status: 404, body: '' })));
  await p.goto('http://localhost:5191/', { waitUntil: 'domcontentloaded' });
  const t0 = Date.now();
  for (const t of [400, 1200, 1900, 2400, 3200, 3900, 4600, 5200, 5900]) { await new Promise((r) => setTimeout(r, Math.max(0, t - (Date.now() - t0)))); await p.screenshot({ path: `/tmp/sp-${tag}-${t}.png` }); }
}
await b.close();
