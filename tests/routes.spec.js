const { test, expect } = require('@playwright/test');

const routes = [
  { hash: '#/', name: 'Landing' },
  { hash: '#/cara-kerja', name: 'Cara Kerja' },
  { hash: '#/template', name: 'Template' },
  { hash: '#/faq', name: 'FAQ' },
  { hash: '#/buat', name: 'Buat PRD' },
  { hash: '#/klarifikasi', name: 'Klarifikasi' },
  { hash: '#/editor', name: 'Editor' },
  { hash: '#/task-prompt', name: 'Task Prompt' },
  { hash: '#/riwayat', name: 'Riwayat' },
  { hash: '#/admin', name: 'Admin' },
];

const forbiddenText = /Mode Preview|Simulasi|Data Contoh|Preview antarmuka/i;

for (const route of routes) {
  test(`${route.name} loads`, async ({ page }) => {
    const isMobile = test.info().project.name === 'Mobile 390px';

    const errors = [];
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });

    await page.goto(route.hash);
    await page.waitForLoadState('networkidle');

    // Status pill removed from navbar
    await expect(page.locator('.status-pill')).toHaveCount(0);

    // Brand visible
    await expect(page.locator('.site-header__blend .brand')).toBeVisible();

    // Mobile only: menu toggle visible
    if (isMobile) {
      await expect(page.locator('#menu-toggle')).toBeVisible();
    }

    // No horizontal overflow
    const overflow = await page.evaluate(() => document.body.scrollWidth > window.innerWidth);
    expect(overflow).toBeFalsy();

    // No preview/simulation text in body
    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toMatch(forbiddenText);

    // No console errors
    expect(errors).toHaveLength(0);
  });
}
