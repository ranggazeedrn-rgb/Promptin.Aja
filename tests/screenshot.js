const { chromium } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

const BASE = process.env.BASE_URL || 'http://127.0.0.1:4321';
const OUT = path.resolve(__dirname, '..', 'test-results', 'screenshots');
fs.mkdirSync(OUT, { recursive: true });

const routes = [
  { hash: '#/', slug: 'landing' },
  { hash: '#/cara-kerja', slug: 'cara-kerja' },
  { hash: '#/template', slug: 'template' },
  { hash: '#/faq', slug: 'faq' },
  { hash: '#/buat', slug: 'buat' },
  { hash: '#/klarifikasi', slug: 'klarifikasi' },
  { hash: '#/editor', slug: 'editor' },
  { hash: '#/task-prompt', slug: 'task-prompt' },
  { hash: '#/riwayat', slug: 'riwayat' },
  { hash: '#/admin', slug: 'admin' },
];

const viewports = [
  { name: 'desktop', width: 1440, height: 900, isMobile: false },
  { name: 'mobile', width: 390, height: 844, isMobile: true },
];

(async () => {
  const browser = await chromium.launch();

  for (const vp of viewports) {
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      isMobile: vp.isMobile,
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();

    let index = 0;
    for (const route of routes) {
      index += 1;
      await page.goto(BASE + '/' + route.hash, { waitUntil: 'networkidle' });
      await page.waitForTimeout(400);

      // Scroll through the page so scroll-reveal elements become visible
      await page.evaluate(async () => {
        const step = window.innerHeight * 0.7;
        const total = document.body.scrollHeight;
        for (let y = 0; y <= total; y += step) {
          window.scrollTo(0, y);
          await new Promise(r => setTimeout(r, 120));
        }
        window.scrollTo(0, 0);
        await new Promise(r => setTimeout(r, 250));
      });
      await page.waitForTimeout(600);

      const file = path.join(
        OUT,
        `${vp.name}-${String(index).padStart(2, '0')}-${route.slug}.png`
      );
      await page.screenshot({ path: file, fullPage: true });
      console.log('saved', path.basename(file));
    }

    await context.close();
  }

  await browser.close();
})().catch(function (err) {
  console.error(err);
  process.exit(1);
});
