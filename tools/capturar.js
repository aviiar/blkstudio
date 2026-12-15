#!/usr/bin/env node
/*
  blkstudio — graba una web para el perchero.

  Uso:
    node tools/capturar.js https://tuweb.com slug [opciones]

  Opciones:
    --bajar 2.6        cuántas pantallas baja el video (por defecto 2.6)
    --ocultar "sel"    selectores CSS a esconder (popups, chats), separados por coma
    --solo telefono    o "escritorio": graba una sola de las dos vistas
    --luego URL        muestra la portada un segundo y después baja por esta otra página
                       (sirve cuando la portada ocupa una sola pantalla)

  Crea en assets/work/:
    slug.mp4           teléfono: arranca arriba, baja y vuelve a subir (loop perfecto)
    slug.jpg           primer cuadro (se ve mientras carga)
    slug-desk.mp4      lo mismo en escritorio
    slug-desk.jpg      primer cuadro de escritorio

  Requisitos (una sola vez):
    npm i -D playwright && npx playwright install chromium
    ffmpeg instalado (brew install ffmpeg / apt install ffmpeg)

  Si ya tenés un video grabado de la web, no hace falta este script:
  copialo a assets/work/slug.mp4 (vertical 9:16, sin audio, liviano) y su primer cuadro como slug.jpg.
*/
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf('--' + name); return i >= 0 ? args.splice(i, 2)[1] : def; };
const SCREENS = Number(opt('bajar', 2.6));
const HIDE = opt('ocultar', '');
const ONLY = opt('solo', '');
const THEN = opt('luego', '');
const [url, slug] = args;
if (!url || !slug || !/^[a-z0-9-]+$/.test(slug)) {
  console.log('Uso: node tools/capturar.js <url> <slug> [--bajar 2.6] [--ocultar "selector"] [--solo telefono|escritorio]');
  process.exit(1);
}
const OUT = path.join(__dirname, '..', 'assets', 'work');
fs.mkdirSync(OUT, { recursive: true });
const FPS = 30;
const UA_PHONE = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const UA_DESK = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

async function prepare(page, url) {
  await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => page.waitForTimeout(4000));
  // cerrar avisos de cookies comunes
  await page.evaluate(() => {
    const re = /^(entendido|aceptar|aceptar todo|aceptar todas|acepto|ok|accept|accept all|got it|allow all)$/i;
    for (const b of document.querySelectorAll('button, a, [role=button]')) {
      if (re.test((b.textContent || '').trim()) && b.offsetParent) b.click();
    }
  }).catch(() => {});
  await page.keyboard.press('Escape').catch(() => {});
  if (HIDE) await page.addStyleTag({ content: `${HIDE} { display: none !important; }` });
  await page.addStyleTag({ content: 'html { scroll-behavior: auto !important; } ::-webkit-scrollbar { display: none; }' });
  // bajar de a poco para que cargue lo diferido
  const { vh, max } = await page.evaluate(() => ({ vh: innerHeight, max: document.documentElement.scrollHeight - innerHeight }));
  const D = Math.max(0, Math.min(max, Math.round(vh * SCREENS)));
  for (let y = 0; y <= D + vh; y += Math.round(vh * 0.6)) {
    await page.evaluate((yy) => window.scrollTo(0, yy), y);
    await page.waitForTimeout(220);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(1500);
  return D;
}

async function record(browser, kind) {
  const phone = kind === 'telefono';
  const vw = phone ? 390 : 1440, vh = phone ? 693 : 900, outW = phone ? 540 : 960;
  const ctx = await browser.newContext({
    viewport: { width: vw, height: vh }, deviceScaleFactor: phone ? outW / vw : 1,
    isMobile: phone, hasTouch: phone, userAgent: phone ? UA_PHONE : UA_DESK, locale: 'es-AR',
  });
  const home = await ctx.newPage();
  let D = await prepare(home, url);
  let page = home;
  if (THEN) { page = await ctx.newPage(); D = await prepare(page, THEN); }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'blk-'));
  const hold = Math.round(0.9 * FPS), down = Math.round(2.7 * FPS), rest = Math.round(0.4 * FPS);
  let n = 0;
  const shot = async (pg = page) => {
    await pg.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await pg.screenshot({ path: path.join(dir, `f${String(n++).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 88 });
  };
  await home.bringToFront();
  for (let i = 0; i < (THEN ? hold + 12 : hold); i++) { await shot(home); await home.waitForTimeout(18); }
  const first = n;
  await page.bringToFront();
  for (let i = 1; i <= down; i++) {
    await page.evaluate((y) => window.scrollTo(0, y), Math.round(D * ease(i / down)));
    await shot();
  }
  for (let i = 0; i < rest; i++) await shot();
  // de vuelta arriba: los mismos cuadros al revés, así el loop no se corta
  for (let i = first + down - 1; i >= first; i--) {
    fs.copyFileSync(path.join(dir, `f${String(i).padStart(4, '0')}.jpg`), path.join(dir, `f${String(n++).padStart(4, '0')}.jpg`));
  }
  await ctx.close();
  const base = phone ? slug : `${slug}-desk`;
  const mp4 = path.join(OUT, `${base}.mp4`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(dir, 'f%04d.jpg'),
    '-vf', `scale=${outW}:-2:flags=lanczos,format=yuv420p`, '-c:v', 'libx264', '-preset', 'slow', '-crf', phone ? '27' : '29',
    '-movflags', '+faststart', '-an', mp4]);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', path.join(dir, 'f0000.jpg'), '-vf', `scale=${outW}:-2`, '-q:v', '4', path.join(OUT, `${base}.jpg`)]);
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(`  ${base}.mp4 (${(fs.statSync(mp4).size / 1024).toFixed(0)} KB)`);
}

(async () => {
  const browser = await chromium.launch();
  if (ONLY !== 'escritorio') await record(browser, 'telefono');
  if (ONLY !== 'telefono') await record(browser, 'escritorio');
  await browser.close();
  console.log(`Listo. Sumalo en js/data.js, dentro de BLK.work:
  {
    id: '${slug}', name: '', cat: '', kind: '', need: 'sitio', url: '${url}',
    desc: '',
    services: ['Diseño web', 'Desarrollo'],
    video: 'assets/work/${slug}.mp4', poster: 'assets/work/${slug}.jpg',
    deskVideo: 'assets/work/${slug}-desk.mp4', desk: 'assets/work/${slug}-desk.jpg',
  },`);
})().catch((e) => { console.error(e.message); process.exit(1); });
