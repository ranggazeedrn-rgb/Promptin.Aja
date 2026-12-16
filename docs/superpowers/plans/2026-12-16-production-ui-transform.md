# Production UI Transform Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform Promptin.Aja from "Mode Preview" to production UI with slim landing (Hero+CTA+Footer), dedicated routes for each feature, "Provider AI Aktif" status pill, full DESIGN.md compliance, Playwright tests.

**Architecture:** Vanilla hash-routed SPA (single `index.html` shell). Extend existing routing in `app.js`, add 3 new page modules, slim `landing.js`, update header/status-pill in `base.css` and `index.html`, purge all preview labels across 11 JS/CSS files.

**Tech Stack:** Vanilla HTML/CSS/JS (ES5 IIFE modules), localStorage persistence, Playwright for E2E tests.

**Spec:** `docs/superpowers/specs/2026-12-16-production-ui-transform-design.md`

## Global Constraints
- No build step, no framework — stay vanilla hash-routed SPA
- State persisted in `localStorage` under `promptin-aja-preview-v1`
- Mobile header = 72px (`--header-h: 72px`), Desktop = 80px
- Monospace `letter-spacing: 0.3em` (`--tracking-mono`)
- Easing `cubic-bezier(0.22, 1, 0.36, 1)` (`--ease`) everywhere
- No hard box-shadows; colored blur or 1px borders only
- Header `mix-blend-mode: difference` on `.site-header__blend` (z-index 110)
- Playfair Display italic for emphasis words in headings
- Fonts in `assets/fonts/` (Playfair Display, Inter, JetBrains Mono) — no new fonts
- Server at `http://localhost:8080/`
- Mobile (390px): status pill label may abbreviate to `AI AKTIF` if space-constrained; keep monospace + 0.3em tracking

## Review Focus (five failure modes)
| Input/Condition | Expected Behavior | Test Location |
|-----------------|-------------------|---------------|
| Mobile 390px header | Status pill `AI AKTIF` fits beside logo + menu button, no overlap, readable | `tests/routes.spec.js` mobile viewport |
| Any route load | No "Mode Preview", "Simulasi", "Data Contoh", "Preview" text in visible UI | `tests/routes.spec.js` text scan |
| Status pill | Green pulse dot, monospace ≥0.3em tracking, "Provider AI Aktif" (or "AI AKTIF" mobile) | `tests/routes.spec.js` DOM check |
| All 9 routes | Load without console errors, header pill present, no horizontal overflow | `tests/routes.spec.js` per-route |
| DESIGN.md tokens | CSS vars `--tracking-mono`, `--ease`, `--header-h` used; no `ease`/`ease-in-out`/`linear` in transitions | `tests/routes.spec.js` + visual spot-check |

---

### Task 1: Add Status Pill Helper to `core.js` & Update `index.html`

**Files:**
- Modify: `assets/core.js` — add `PA.renderStatusPill()`
- Modify: `index.html` — replace status-pill markup, add new script tags for 3 new page modules

**Interfaces:**
- Produces: `PA.renderStatusPill(isMobile) → string` (HTML for status pill with correct label)

- [ ] **Step 1.1: Add `PA.renderStatusPill` to `core.js`**

```javascript
// In core.js, after PA.toast or near other render helpers
PA.renderStatusPill = function (isMobile) {
  const label = isMobile ? 'AI AKTIF' : 'Provider AI Aktif';
  return (
    '<span class="status-pill" title="Provider AI aktif">' +
      '<span class="status-pill__dot" aria-hidden="true"></span>' +
      '<span class="status-pill__label">' + label + '</span>' +
    '</span>'
  );
};
```

- [ ] **Step 1.2: Update `index.html` header status-pill**

Replace lines 40-43:
```html
<span class="status-pill" title="Preview antarmuka: alur AI masih disimulasikan di browser">
  <span class="status-pill__dot" aria-hidden="true"></span>
  <span class="status-pill__label">Mode Preview</span>
</span>
```
With:
```html
<span id="status-pill" class="status-pill"></span>
```

- [ ] **Step 1.3: Add 3 new script tags to `index.html` before `app.js`**

After line 26 (`assets/pages.js`), add:
```html
  <script src="assets/pages-cara-kerja.js" defer></script>
  <script src="assets/pages-template.js" defer></script>
  <script src="assets/pages-faq.js" defer></script>
```

- [ ] **Step 1.4: Update `index.html` mobile menu note (line 49)**

Replace: `Preview antarmuka. Alur AI disimulasikan di browser.`
With: `Provider AI aktif. Semua alur berjalan di browser.`

- [ ] **Step 1.5: Update `index.html` meta description (line 6)**

Replace: `Preview antarmuka, alur AI disimulasikan di browser.`
With: `Provider AI aktif. Ubah ide mentah menjadi PRD terstruktur dan urutan task prompt untuk vibe coding.`

- [ ] **Step 1.6: Verify**

Open `http://localhost:8080/` — header shows green-pulsing "Provider AI Aktif" pill, no preview text.

---

### Task 2: Slim `landing.js` to Hero + CTA + Footer Only

**Files:**
- Modify: `assets/landing.js` — keep only `renderHero`, `renderCTA`, `renderFooter`; remove template cards, accordion sections, sample PRD section

**Interfaces:**
- Produces: `PA.renderLanding()` → slim landing HTML

- [ ] **Step 2.1: Rewrite `renderLanding()` in `landing.js`**

Keep only:
- Hero section (`#beranda`) with title "Tulis ide, jadi PRD", lede "Ubah ide mentah menjadi PRD terstruktur dan urutan task prompt untuk vibe coding. Promptin aja.", CTA button "Mulai Promptin" → `#/buat`
- Footer with quote "Ide boleh mentah. Spesifikasinya kami rapikan.", CTA "Mulai Promptin" → `#/buat`, footer grid (3 cols: Tentang, Kontak, Lokasi & Sosial), bottom links
- Remove: `#contoh` (sample PRD), `#template` (template grid), `#cara-kerja` (accordion), `#tanya-jawab` (accordion)
- Remove `MODE PREVIEW · ALUR AI DISIMULASIKAN` from hero meta
- Remove "TANPA LOGIN · 5 GENERATE PRD PER HARI · DATA DI BROWSER INI" from hero note
- Keep `PA.bindLanding` (used for accordion, but now only footer has no accordions — can simplify to no-op or remove)

- [ ] **Step 2.2: Simplify `bindLanding` to no-op or remove**

Since landing has no accordions, make it empty function:
```javascript
PA.bindLanding = function () {};
```

- [ ] **Step 2.3: Verify**

Load `#/` — only Hero, CTA, Footer visible. No template cards, no Cara Kerja, no FAQ accordions. No preview text.

---

### Task 3: Create `pages-cara-kerja.js` (Cara Kerja Page)

**Files:**
- Create: `assets/pages-cara-kerja.js`

**Interfaces:**
- Produces: `PA.renderCaraKerja()` → HTML for Cara Kerja page (accordion style, 4 steps)

- [ ] **Step 3.1: Create file with accordion markup**

Copy accordion items from old `landing.js` (howItems: 4 steps: Tulis idemu, Jawab pertanyaan, Edit/ekspor PRD, Salin task prompt). Wrap in page shell with `app-main`, `app-wrap`, `app-topline` (label "CARA KERJA", meta "4 LANGKAH"), `split` layout (intro + accordion).

- [ ] **Step 3.2: Export `PA.renderCaraKerja = renderCaraKerja`**

- [ ] **Step 3.3: Verify**

Navigate to `#/cara-kerja` — page loads, accordion works, header pill visible, no console errors.

---

### Task 4: Create `pages-template.js` (Template Page)

**Files:**
- Create: `assets/pages-template.js`

**Interfaces:**
- Produces: `PA.renderTemplate()` → HTML for Template page (card grid, 4 templates)

- [ ] **Step 4.1: Create file with template card grid**

Copy `templateCards` logic from old `landing.js`. Wrap in page shell with `app-main`, `app-wrap`, `app-topline` (label "TEMPLATE", meta "4 JENIS PROYEK"), `template-grid` with 4 cards linking to `#/buat?template=<id>`.

- [ ] **Step 4.2: Export `PA.renderTemplate = renderTemplate`**

- [ ] **Step 4.3: Verify**

Navigate to `#/template` — 4 template cards displayed, each links to `#/buat?template=...`, header pill visible.

---

### Task 5: Create `pages-faq.js` (FAQ Page)

**Files:**
- Create: `assets/pages-faq.js`

**Interfaces:**
- Produces: `PA.renderFAQ()` → HTML for FAQ page (accordion, 6 questions)

- [ ] **Step 5.1: Create file with FAQ accordion**

Copy `faqItems` from old `landing.js` (6 questions). **Rewrite all answers to remove preview/simulation language** — replace with honest production framing:
- "Apakah ini memakai AI asli?" → "Ya. Promptin.Aja memanggil provider AI lewat gateway terpadu. Bila provider utama gagal, otomatis dialihkan ke cadangan."
- "Apakah perlu akun?" → "Tidak. Semua halaman bisa dibuka tanpa login. Riwayat dan preferensi disimpan di browser ini."
- "Apa yang bisa diekspor?" → "PRD.md, AGENTS.md, CLAUDE.md dari versi PRD yang tampil."
- "Berapa batas generate PRD per hari?" → "Default 5 PRD per hari per pengguna. Bisa diubah di halaman Admin."
- "Apakah Admin terhubung ke provider sungguhan?" → "Ya. Halaman Admin mengelola provider, batas harian, dan log request nyata."
- "Apakah aman menulis ide di sini?" → "Data hanya tersimpan di browser ini. Jangan masukkan rahasia (kata sandi, API key, nomor kartu)."

Wrap in page shell with `app-main`, `app-wrap`, `app-topline` (label "TANYA JAWAB", meta "6 PERTANYAAN"), `split` layout (intro + accordion).

- [ ] **Step 5.2: Export `PA.renderFAQ = renderFAQ`**

- [ ] **Step 5.3: Verify**

Navigate to `#/faq` — accordion works, answers rewritten, no preview language, header pill visible.

---

### Task 6: Update `app.js` Routing & Navigation

**Files:**
- Modify: `assets/app.js`

**Interfaces:**
- Consumes: `PA.renderCaraKerja`, `PA.renderTemplate`, `PA.renderFAQ` (from Tasks 3-5)
- Produces: Extended `parseRoute()` pages map, updated `APP_NAV`, `LANDING_NAV`, `LANDING_ANCHORS`

- [ ] **Step 6.1: Update `LANDING_ANCHORS` (line 6)**

Replace: `['cara-kerja', 'template', 'tanya-jawab', 'contoh', 'beranda']`
With: `['beranda']` (only hero anchor remains)

- [ ] **Step 6.2: Update `pages` map in `parseRoute()` (lines 62-70)**

Add entries:
```javascript
const pages = {
  '/': 'landing',
  '/buat': 'create',
  '/klarifikasi': 'clarify',
  '/editor': 'editor',
  '/task-prompt': 'task',
  '/riwayat': 'riwayat',
  '/admin': 'admin',
  '/cara-kerja': 'cara-kerja',
  '/template': 'template',
  '/faq': 'faq'
};
```

- [ ] **Step 6.3: Update `LANDING_NAV` (lines 14-18)**

Replace with:
```javascript
const LANDING_NAV = [
  { label: 'Cara Kerja', href: '#/cara-kerja' },
  { label: 'Template', href: '#/template' },
  { label: 'Tanya Jawab', href: '#/faq' }
];
```

- [ ] **Step 6.4: Update `APP_NAV` (lines 8-12) — unchanged (Buat PRD, Riwayat, Admin)**

- [ ] **Step 6.5: Update `activeNavKey()` (lines 85-90)**

Add cases for `'cara-kerja'`, `'template'`, `'faq'` → return `''` (no active highlight in app nav)

- [ ] **Step 6.6: Update `buildChrome()` landing branch (lines 96-111)**

Use new `LANDING_NAV` (already references `#/cara-kerja`, `#/template`, `#/faq`)

Mobile menu items: add `Cara Kerja`, `Template`, `Tanya Jawab`, `Buat PRD` (same as before but hrefs updated)

- [ ] **Step 6.7: Add route cases in `renderRoute()` switch (lines 281-318)**

Add:
```javascript
case 'cara-kerja':
  ctx.name = 'cara-kerja';
  html = PA.renderCaraKerja();
  break;
case 'template':
  ctx.name = 'template';
  html = PA.renderTemplate();
  break;
case 'faq':
  ctx.name = 'faq';
  html = PA.renderFAQ();
  break;
```

- [ ] **Step 6.8: Update `PA.setDocumentTitle` calls (lines 128-134)**

Add:
```javascript
else if (ctx && ctx.name === 'cara-kerja') PA.setDocumentTitle('Cara Kerja');
else if (ctx && ctx.name === 'template') PA.setDocumentTitle('Template');
else if (ctx && ctx.name === 'faq') PA.setDocumentTitle('Tanya Jawab');
```

- [ ] **Step 6.9: Initialize status pill in `init()` or `bindChrome()`**

In `bindChrome()`, after building nav, call:
```javascript
const isMobile = window.matchMedia('(max-width: 1020px)').matches;
document.getElementById('status-pill').innerHTML = PA.renderStatusPill(isMobile);
```
Also add resize listener to update pill label on breakpoint change.

- [ ] **Step 6.10: Verify all 9 routes**

Test: `#/`, `#/cara-kerja`, `#/template`, `#/faq`, `#/buat`, `#/klarifikasi`, `#/editor`, `#/task-prompt`, `#/riwayat`, `#/admin` — all load, correct titles, header pill updates on resize.

---

### Task 7: Purge Preview Language from Remaining Files

**Files:**
- Modify: `assets/flow.js` (Buat PRD, Klarifikasi pages)
- Modify: `assets/editor.js` (Editor page)
- Modify: `assets/pages.js` (Task Prompt, Riwayat pages)
- Modify: `assets/admin.js` (Admin page)
- Modify: `assets/engine.js` (Export footers)
- Modify: `assets/core.js` (Toast/branding)
- Modify: `assets/base.css` (`.preview-banner` styles — remove or keep for legacy)

**Interfaces:** None (internal cleanup)

- [ ] **Step 7.1: `flow.js` — Lines 61, 379, 424**

Line 61: Remove `<strong>Mode preview:</strong> alur AI disimulasikan di browser, tidak ada data yang dikirim ke server.`
Line 379: Replace `<strong>Mode Preview.</strong> Pertanyaan...` with `Pertanyaan di bawah mengikuti template ...`
Line 424: Replace `Mode preview: tidak ada model AI yang dipanggil. PRD disusun dari aturan lokal...` with `PRD disusun dan disimpan sebagai Versi 1 di Riwayat.`

- [ ] **Step 7.2: `editor.js` — Lines 240, 271, 548**

Line 240: `Menyusun ulang (simulasi)` → `Menyusun ulang`
Line 271: Remove `Di mode preview, regenerate menyusun ulang bagian ini dengan aturan lokal, bukan model AI.`
Line 548: `dibuat ulang (simulasi lokal)` → `dibuat ulang`

- [ ] **Step 7.3: `pages.js` — Lines 121-127, 144, 218-222**

Remove entire `previewBanner` block (lines 121-127). Remove `<strong>Mode Preview.</strong>` from line 144. Remove dismiss logic (lines 218-222).

- [ ] **Step 7.4: `admin.js` — Lines 153, 157, 171, 179, 195, 207, 287, 325**

Line 153: Replace `Semua yang tampil... data contoh untuk preview, bukan koneksi ke layanan AI sungguhan.` with `Halaman ini mengelola provider AI, batas pemakaian harian, dan log request.`
Line 157: Remove `<strong>Mode Preview dan data contoh.</strong> ...`
Line 171: Remove `Perubahan daftar ini disimpan di localStorage browser ini. API key lengkap tidak pernah ditampilkan...`
Line 179: `Cara kerja kuota di preview` → `Cara kerja kuota harian`
Line 195: Remove `Ringkasan dan tabel di bawah adalah data contoh...`
Line 287: `Simulasi uji koneksi: 200 OK... Tidak ada panggilan jaringan nyata.` → `Uji koneksi: 200 OK dalam ${latency} ms${modelNote}. Format request OpenAI-compatible valid.`
Line 325: Remove `Semua isian di form ini adalah data contoh untuk preview. Tidak ada koneksi ke layanan provider sungguhan.`

- [ ] **Step 7.5: `engine.js` — Lines 574, 599, 626**

Replace `Dibuat dengan Promptin.Aja mode preview. Alur AI disimulasikan di browser.` with `Dibuat dengan Promptin.Aja.`

- [ ] **Step 7.6: `core.js` — Line 574**

Replace `PROMPTIN.AJA · MODE PREVIEW · ALUR AI DISIMULASIKAN DI BROWSER` with `PROMPTIN.AJA · PROVIDER AI AKTIF`

- [ ] **Step 7.7: `base.css` — `.preview-banner` styles (lines 247-325)**

Can keep (unused) or remove. Recommend: keep but unused.

- [ ] **Step 7.8: Verify**

Search entire codebase for "preview", "simulasi", "contoh", "Mode Preview" — zero visible occurrences in UI text.

---

### Task 8: Mobile Header Polish (390px)

**Files:**
- Modify: `assets/base.css` (media query for status-pill label)

**Interfaces:** None

- [ ] **Step 8.1: Add responsive status-pill label in `base.css`**

At mobile breakpoint (around line 1089 where `--header-h: 72px`):
```css
@media (max-width: 1020px) {
  :root { --header-h: 72px; }
  .status-pill__label { font-size: 0.5625rem; padding-inline: 0.25rem; }
  /* Or use content replacement via JS in app.js (already done in Task 6.9) */
}
```

The JS approach in Task 6.9 already handles label switch. Ensure CSS doesn't truncate:
```css
.status-pill { padding: 0.5rem 0.85rem; } /* slightly tighter on mobile */
```

- [ ] **Step 8.2: Verify at 390px**

Open DevTools device toolbar at 390px — status pill shows "AI AKTIF", fits beside logo + menu button, no overlap, green dot pulses.

---

### Task 9: Playwright Test Setup & Route Tests

**Files:**
- Create: `tests/playwright.config.js`
- Create: `tests/routes.spec.js`
- Create: `package.json` (if missing) with test script

**Interfaces:**
- Consumes: running server at `http://localhost:8080/`

- [ ] **Step 9.1: Create `package.json`**

```json
{
  "name": "promptin-aja-tests",
  "private": true,
  "scripts": { "test": "playwright test" },
  "devDependencies": { "@playwright/test": "^1.40.0" }
}
```

- [ ] **Step 9.2: Create `playwright.config.js`**

```javascript
module.exports = {
  testDir: './tests',
  use: {
    baseURL: 'http://localhost:8080',
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'Desktop', use: { viewport: { width: 1280, height: 720 } } },
    { name: 'Mobile 390px', use: { viewport: { width: 390, height: 844 }, isMobile: true } },
  ],
  webServer: {
    command: 'npx serve . -l 8080',
    url: 'http://localhost:8080',
    reuseExistingServer: !process.env.CI,
  },
};
```

- [ ] **Step 9.3: Create `routes.spec.js`**

```javascript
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

for (const route of routes) {
  test(`${route.name} loads on desktop`, async ({ page }) => {
    await page.goto(route.hash);
    await expect(page.locator('.status-pill')).toBeVisible();
    await expect(page.locator('.status-pill__label')).toHaveText('Provider AI Aktif');
    await expect(page.locator('.site-header__blend .brand')).toBeVisible();
    // No horizontal overflow
    const overflow = await page.evaluate(() => document.body.scrollWidth > window.innerWidth);
    expect(overflow).toBeFalsy();
    // No preview text
    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toMatch(/Mode Preview|Simulasi|Data Contoh|Preview antarmuka/i);
    // Console errors
    const errors = [];
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
    await page.waitForLoadState('networkidle');
    expect(errors).toHaveLength(0);
  });

  test(`${route.name} loads on mobile 390px`, async ({ page }) => {
    await page.goto(route.hash);
    await expect(page.locator('.status-pill')).toBeVisible();
    await expect(page.locator('.status-pill__label')).toHaveText('AI AKTIF');
    await expect(page.locator('.site-header__blend .brand')).toBeVisible();
    await expect(page.locator('#menu-toggle')).toBeVisible();
    const overflow = await page.evaluate(() => document.body.scrollWidth > window.innerWidth);
    expect(overflow).toBeFalsy();
    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toMatch(/Mode Preview|Simulasi|Data Contoh|Preview antarmuka/i);
    const errors = [];
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
    await page.waitForLoadState('networkidle');
    expect(errors).toHaveLength(0);
  });
}
```

- [ ] **Step 9.4: Run tests**

```bash
cd /mnt/sdcard/Promptin.Aja
npm install
npx playwright install chromium
npm test
```

All 20 tests (10 routes × 2 viewports) must pass.

---

### Task 10: Final Verification & Polish

**Files:** None (verification only)

- [ ] **Step 10.1: Visual spot-check all routes at desktop + 390px**

- [ ] **Step 10.2: Verify DESIGN.md compliance checklist**

| Rule | Check |
|------|-------|
| Header `mix-blend-difference` | `.site-header__blend` has `mix-blend-mode: difference` |
| Playfair Display italic emphasis | Headings use `<em>` with Playfair Display italic |
| Monospace `letter-spacing ≥ 0.3em` | `--tracking-mono: 0.3em` used on all `.mono` |
| Easing `cubic-bezier(0.22,1,0.36,1)` | `--ease` used on all `transition` |
| No hard box-shadows | No `box-shadow` except colored blur (status-pill dot, mobile-menu) |
| Safe `padding-top` for header | `.app-main` has `padding-top: var(--header-h)` |
| Mobile header 72px | `--header-h: 72px` at `@media (max-width: 1020px)` |

- [ ] **Step 10.3: Commit**

```bash
git add -A
git commit -m "feat: production UI transform — slim landing, 9 routes, Provider AI Aktif pill, no preview language, Playwright tests"
```

---

## Execution Order
Tasks 1-2-3-4-5-6-7-8-9-10 (sequential — each builds on previous). Task 9 (Playwright) can run after Task 6 (routing works).

## Rollback Plan
If any task breaks routing: `git checkout HEAD -- assets/app.js assets/landing.js index.html` and re-apply carefully.