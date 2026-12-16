# Promptin.Aja Production UI Transform — Design Doc

## Intent & Why
Turn the current "Mode Preview" SPA into a production-feeling product UI: remove all preview/simulation labels, add a live "Provider AI Aktif" status pill, shrink the landing to Hero + CTA + Footer, and give every feature its own hash route while keeping full DESIGN.md compliance.

## Goals
- Zero "preview", "simulasi", "contoh" text anywhere in UI
- Header shows a green-pulsing "Provider AI Aktif" pill (monospace, ≥0.3em letter-spacing)
- Landing (`#/`) = Hero + single CTA + Footer only
- Dedicated routes for every feature:
  - `#/cara-kerja`
  - `#/template`
  - `#/faq` (was `#/tanya-jawab`)
  - `#/buat`
  - `#/klarifikasi`
  - `#/editor`
  - `#/task-prompt`
  - `#/riwayat`
  - `#/admin`
- All DESIGN.md rules preserved:
  - `mix-blend-difference` header blend layer
  - Playfair Display italic for emphasis words
  - Monospace letter-spacing ≥ 0.3em
  - Easing `cubic-bezier(0.22, 1, 0.36, 1)` everywhere
  - No hard box-shadows; colored blur or 1px borders only
  - Safe `padding-top` for header (72px mobile / 80px desktop)
- Playwright tests: desktop + 390px mobile for every new route

## Non-Goals
- No build step, no framework migration — stay vanilla hash-routed SPA
- No real AI gateway / auth integration (stay simulated with visible messaging)
- No new fonts; use existing `assets/fonts/`
- No backend persistence beyond `localStorage` (`promptin-aja-preview-v1`)

## Constraints
- Existing vanilla HTML/CSS/JS architecture (index.html + 9 asset files)
- State persisted in `localStorage` under `promptin-aja-preview-v1`
- Server runs at `http://localhost:8080/`
- Mobile header = 72px, Desktop = 80px
- Fonts already downloaded: Playfair Display (400, 400i, 700, 700i), Inter (400, 500, 600, 700), JetBrains Mono (400, 500, 600, 700)

## Approaches Considered

### Approach A: Incremental Route Split (Recommended)
- Keep single `index.html` shell; extend `app.js` routing table with 9 new routes
- Create 3 new page modules: `pages-cara-kerja.js`, `pages-template.js`, `pages-faq.js` (or reuse `landing.js` accordion logic)
- Slim `landing.js` to Hero + CTA + Footer only
- Add "Provider AI Aktif" pill in header (shared component in `core.js` / `base.css`)
- Update nav arrays in `app.js` to point to new routes
- **Tradeoffs**: Minimal file churn; reuses existing accordion/reveal patterns; single deploy artifact.

### Approach B: Separate HTML per Route
- Create `cara-kerja.html`, `template.html`, `faq.html`, etc.
- Duplicate header/footer or use server-side includes (not available on static server)
- **Tradeoffs**: More files, duplicate header logic, harder to maintain SPA feel, breaks hash routing.

### Approach C: Full Rewrite with Framework (React/Vue/Svelte)
- **Tradeoffs**: Massive effort, adds build step, overkill for this scope, violates "no build step" constraint.

## Recommended Approach: A — Incremental Route Split
Fits constraints, reuses existing patterns, single deploy, minimal risk.

## Design Decisions (recorded per R-31)

| Decision | Reason |
|----------|--------|
| Keep hash routing (`#/route`) | No server config needed; works on static hosting |
| Single `index.html` shell | Avoids header/footer duplication; SPA navigation stays instant |
| New page modules under `assets/pages-*.js` | Colocates route-specific markup; mirrors existing `pages.js` pattern |
| "Provider AI Aktif" pill in header blend layer | Visible on every route; uses existing `mix-blend-difference` layer; monospace + pulse = DESIGN.md compliant |
| Remove all preview labels in one sweep | Prevents missed occurrences; single source of truth in `core.js` toast/label helpers |
| Playwright config per route | Ensures mobile (390px) + desktop parity; catches header padding regressions |

## Parts to Touch (Implementation Map)

### Files to Modify
1. `index.html` — update title/meta, ensure header pill slot
2. `assets/base.css` — add `.status-pill` (green pulse, mono, letter-spacing), ensure header blend layer z-index
3. `assets/landing.css` — delete template cards, cara kerja, FAQ sections; keep only Hero, CTA, Footer
4. `assets/app.css` — verify `padding-top: var(--header-h)` on `.app-main`; adjust any route-specific overrides
5. `assets/pages.css` — add styles for new static pages (cara-kerja, template, faq) if needed
6. `assets/core.js` — add `PA.renderStatusPill()`, remove any preview-label helpers
5. `assets/app.js` — extend routing table with 9 routes; update `APP_NAV` / `LANDING_NAV`
6. `assets/landing.js` — slim to `renderHero()`, `renderCTA()`, `renderFooter()`; remove accordions, template grid
7. `assets/flow.js` — ensure `PA.renderCreate` works at `#/buat` (no changes likely)
8. `assets/editor.js` — ensure `PA.renderEditor` works at `#/editor` and `#/klarifikasi`
9. `assets/pages.js` — split: `PA.renderTaskPrompt` → `#/task-prompt`, `PA.renderHistory` → `#/riwayat`; create `PA.renderCaraKerja`, `PA.renderTemplate`, `PA.renderFAQ`
10. `assets/admin.js` — ensure `PA.renderAdmin` works at `#/admin`
11. `assets/data.js` — no changes (data source unchanged)

### New Files
- `assets/pages-cara-kerja.js` — markup for Cara Kerja page (accordion style)
- `assets/pages-template.js` — markup for Template page (card grid)
- `assets/pages-faq.js` — markup for FAQ page (accordion)

### Tests
- `tests/playwright.config.js` — config for desktop + 390px mobile
- `tests/routes.spec.js` — one test per route: load, no console errors, header pill visible, no horizontal overflow

## Open Questions (Theirs)
None — all decisions derivable from checkpoint and DESIGN.md.

## Approval
**Please confirm this design doc (Approach A, file map, open questions = none).** Once approved I will invoke `writing-plans` and execute.