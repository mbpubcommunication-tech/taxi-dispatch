import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
const ctx = await b.createBrowserContext();
const p = await ctx.newPage();
await p.setViewport({ width: 1366, height: 820 });
await p.setRequestInterception(true);
p.on('request', (r) => {
  const u = r.url();
  if (u.startsWith('file:') || u.startsWith('data:')) return r.continue();
  if (false) {
    const q = new URL(u).searchParams.get('q').toLowerCase();
    const list = q.includes('gare') ? [{ display_name: 'Gare de Lyon, Paris', name: 'Gare de Lyon', lat: '48.8443', lon: '2.3744', address: {} }] : [{ display_name: "Aéroport d'Orly", name: "Aéroport d'Orly", lat: '48.7262', lon: '2.3652', address: {} }];
    return r.respond({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(list) });
  }
  r.respond({ status: 404, body: '' });
});
p.on('dialog', (d) => d.accept());
p.on('pageerror', (e) => console.log('ERR', e.message));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const click = async (t) => { await p.evaluate((t) => [...document.querySelectorAll('button')].find((b) => b.innerText.trim().startsWith(t) && !b.disabled).click(), t); };
const fill = async (label, v) => { const h = await p.evaluateHandle((l) => [...document.querySelectorAll('label.field')].find((x) => x.querySelector('span')?.innerText.trim() === l).querySelector('input'), label); await h.click({ clickCount: 3 }); await h.type(v); };
await p.goto('file:///mnt/user-data/outputs/dispatch-demo.html');
await sleep(800);
await p.screenshot({ path: '/tmp/d0.png' });
await click('Dispatcheur'); await click('Se connecter');
await sleep(2000);
await p.screenshot({ path: '/tmp/d1.png' });
await click('Nouvelle course');
await fill('Départ', 'Gare de Lyon'); await (await p.waitForSelector('.suggest li', {timeout: 8000})).click(); await sleep(300);
await fill('Destination', 'Orly'); await (await p.waitForSelector('.suggest li', {timeout: 8000})).click(); await sleep(300);
await fill('Prix (€)', '42');
await click('Créer et partager');
await sleep(14000);
await p.screenshot({ path: '/tmp/d2.png' });
await p.evaluate(() => [...document.querySelectorAll('.drow.pending button')].find((b) => b.innerText === 'Attribuer')?.click());
await sleep(12000);
await p.screenshot({ path: '/tmp/d3.png' });
console.log((await p.evaluate(() => document.querySelector('.badge')?.innerText)));
await b.close();
