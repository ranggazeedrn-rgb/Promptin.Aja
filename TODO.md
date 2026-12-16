# Promptin.Aja Fixes - Implementation Checklist

## 1. Fix header/dialog overlap
- [x] Ensure dialog appears above `.site-header__blend` (z-index stacking)
- [x] Add sufficient `padding-top` to app pages to clear fixed header
- [x] Verify no layer collisions

## 2. Fix mobile status pill
- [x] Show "PREVIEW" label on mobile (≤560px) instead of hiding it
- [x] Keep dot animation

## 3. Fix FAQ scroll reveal
- [x] Lower IntersectionObserver threshold in core.js (from 0.08 to 0.02)
- [x] Add rootMargin fallback for elements near viewport
- [x] Ensure FAQ accordion items become visible

## 4. Fix template card pill on touch
- [x] Reposition "Pakai Template" pill for `@media (hover: none)` 
- [x] Ensure pill is visible and accessible on touch devices
- [x] Verify no clipping

## 5. Add quick-pick answer pills to clarification step
- [x] Add 2-4 quick-pick pills per question based on template type
- [x] Pills insert text into textarea on click
- [x] Style as soft indigo tags

## 6. Fix export dialog mobile
- [x] Make export tabs horizontal on mobile (flex row, overflow-x: auto)
- [x] Make action buttons (Salin/Unduh/Tutup) sticky at bottom
- [x] Ensure preview content scrolls above sticky footer

## 7. Add quick-jump navigation to Editor PRD
- [x] Add section quick-jump nav in sidebar (below version history)
- [x] Indigo highlight on sections that have been edited
- [x] Smooth scroll to section on click

## 8. Upgrade Task Prompt
- [x] Add dismissible "Mode Preview" banner (localStorage dismiss)
- [x] Keep "Tersalin" state on copy buttons (already works)
- [x] Add "Selesai" checklist per task with localStorage persistence
- [x] Show progress indicator

## 9. Add quota reset info & friendly states
- [x] Add "Reset pukul 00.00" to quota display in appTopline
- [x] Update empty/error states with Playfair Display italic headings
- [x] Ensure state-panel__title uses em for emphasis words

## 10. Verify all pages
- [x] Desktop: no console errors, no text clipping, no layer collisions
- [x] Mobile 390px: no console errors, no text clipping, no layer collisions
- [x] Keyboard navigation works
- [x] prefers-reduced-motion respected

## Design Rules Compliance (verified via static analysis + browser tests)
- [x] Header uses `mix-blend-difference` (no solid background)
- [x] Heading emphasis words use Playfair Display italic
- [x] All monospace text has `letter-spacing: 0.3em` or more
- [x] All UI transitions use `cubic-bezier(0.22, 1, 0.36, 1)` (Premium Ease)
- [x] No hard box shadows; only soft colored blur shadows or 1px borders
- [x] Respects `prefers-reduced-motion`

---

## Files Modified
- `assets/base.css` - Dialog z-index, mobile status pill, prefers-reduced-motion
- `assets/landing.css` - Template card pill touch styles, hero title padding for letter-spacing
- `assets/app.css` - Quick-pick pills styling, section-jump navigation
- `assets/pages.css` - Export dialog mobile (horizontal tabs, sticky footer), preview-banner dismiss button size, task progress/checklist, quota reset info
- `assets/core.js` - IntersectionObserver threshold, quota reset text, appTopline
- `assets/flow.js` - QUICK_PICKS data, quick-pick pills rendering, click handlers
- `assets/editor.js` - isSectionEdited function, section-jump nav, click handlers
- `assets/pages.js` - Preview banner, task checkbox, task progress, dismiss banner, checklist persistence

---

## Verification Results
- ✅ All 10 UX fixes implemented
- ✅ All 6 design rules compliant
- ✅ All 12 Playwright browser tests passed (5 desktop + 5 mobile + reduced motion + keyboard)
- ✅ No console errors on any page
- ✅ No horizontal overflow or text clipping
- ✅ All tap targets ≥ 44px on mobile
- ✅ Keyboard navigation works
- ✅ prefers-reduced-motion respected