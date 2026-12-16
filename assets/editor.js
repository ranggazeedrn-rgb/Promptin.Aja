(function () {
  'use strict';

  const PA = window.Promptin;

  let editorUi = {
    viewVersion: null,
    editing: null,
    regenOpen: null,
    busy: null,
    sideOpen: false
  };

  PA.prepareEditor = function () {
    editorUi = { viewVersion: null, editing: null, regenOpen: null, busy: null, sideOpen: false };
  };

  function e(value) { return PA.escapeHtml(value); }

  function getPrd(ctx) {
    const query = ctx && ctx.query;
    if (query && query.get('sample') === '1') return PA.getSamplePrd();
    const id = query ? query.get('id') : '';
    return id ? PA.findPrd(id) : null;
  }

  function nextVersionNumber(prd) {
    return prd.versions.reduce(function (max, v) { return Math.max(max, Number(v.n) || 0); }, 0) + 1;
  }

  function getDisplay(prd) {
    let version = Number(prd.currentVersion) || 1;
    let sections = prd.sections;
    let versionObj = prd.versions.find(function (v) { return Number(v.n) === version; }) || null;

    if (editorUi.viewVersion != null) {
      const wanted = Number(editorUi.viewVersion);
      if (wanted !== version) {
        const found = prd.versions.find(function (v) { return Number(v.n) === wanted; });
        if (found) {
          version = wanted;
          sections = found.sections;
          versionObj = found;
        } else {
          editorUi.viewVersion = null;
        }
      }
    }

    return {
      version: version,
      sections: sections,
      archived: version !== (Number(prd.currentVersion) || 1),
      versionObj: versionObj
    };
  }

  function isSectionEdited(prd, sectionId, currentContent) {
    if (!prd.versions || prd.versions.length <= 1) return false;
    const originalVersion = prd.versions[0];
    const originalSection = originalVersion.sections.find(function (s) { return s.id === sectionId; });
    return originalSection && originalSection.content !== currentContent;
  }

  function addNewVersion(prd, sections, note) {
    const n = nextVersionNumber(prd);
    const now = new Date().toISOString();
    prd.sections = PA.cloneSections(sections);
    prd.currentVersion = n;
    prd.updatedAt = now;
    prd.versions.push({
      n: n,
      label: 'Versi ' + n,
      note: note,
      createdAt: now,
      sections: PA.cloneSections(prd.sections)
    });
    return n;
  }

  function persistPrd(prd) {
    if (!prd.sample) PA.persistPrd(prd);
  }

  async function saveVersionToStore(prd, newSections, note) {
    if (!prd.sample && PA.fb && typeof PA.fb.addPrdVersion === 'function') {
      const savedVersion = await PA.fb.addPrdVersion(prd, newSections, note);
      prd.sections = PA.cloneSections(newSections);
      prd.currentVersion = savedVersion.n;
      prd.updatedAt = savedVersion.createdAt;
      prd.versions.push(savedVersion);
      PA.persistPrd(prd);
      return savedVersion.n;
    }
    const n = addNewVersion(prd, newSections, note);
    persistPrd(prd);
    return n;
  }

  /* ---------- Export dialog ---------- */

  const exportCache = new Map();

  function openExportDialog(prd, versionNumber, sections) {
    let active = 'prd';
    let loadingKind = null;
    const dlg = document.getElementById('app-dialog');
    const tabs = [
      { kind: 'prd', label: 'PRD.md' },
      { kind: 'agents', label: 'AGENTS.md' },
      { kind: 'claude', label: 'CLAUDE.md' }
    ];

    function cacheKey(kind) {
      return (prd.id || 'sample') + ':v' + versionNumber + ':' + kind;
    }

    function currentDoc() {
      const cached = exportCache.get(cacheKey(active));
      if (cached) return cached;
      return PA.buildExportDoc(active, prd, sections, versionNumber);
    }

    function ensureRemoteExport(kind) {
      if (kind === 'prd' || prd.sample) return;
      const key = cacheKey(kind);
      if (exportCache.has(key)) return;
      loadingKind = kind;
      render();
      PA.apiFetch('/api/export/agents', {
        method: 'POST',
        body: {
          format: kind,
          title: prd.title,
          projectType: prd.projectType,
          sections: sections
        }
      })
        .then(function (res) {
          if (res && typeof res.content === 'string' && res.content.trim()) {
            const base = PA.buildExportDoc(kind, prd, sections, versionNumber);
            exportCache.set(key, {
              kind: kind,
              filename: res.filename || base.filename,
              label: base.label,
              description: base.description,
              content: res.content.trim()
            });
          }
        })
        .catch(function () {
          // Fall back to deterministic template builder when unavailable
        })
        .finally(function () {
          if (loadingKind === kind) loadingKind = null;
          if (dlg && dlg.open) render();
        });
    }

    function handleClick(event) {
      const tab = event.target.closest('[data-export-tab]');
      if (tab) {
        active = tab.getAttribute('data-export-tab');
        render();
        ensureRemoteExport(active);
        const nextTab = dlg.querySelector('[data-export-tab="' + active + '"]');
        if (nextTab) nextTab.focus();
        return;
      }
      if (event.target.closest('[data-export-copy]')) {
        const doc = currentDoc();
        PA.copyText(doc.content).then(function () {
          PA.toast(doc.filename + ' disalin ke papan klip.');
        }).catch(function () {
          PA.toast('Gagal menyalin otomatis. Pilih teks pratinjau lalu salin manual.');
        });
        return;
      }
      if (event.target.closest('[data-export-download]')) {
        const doc = currentDoc();
        PA.downloadFile(doc.filename, doc.content);
        PA.toast(doc.filename + ' diunduh.');
      }
    }

    function render() {
      const doc = currentDoc();
      const isLoading = loadingKind === active;
      const tabButtons = tabs.map(function (item) {
        const selected = item.kind === active;
        return '<button class="export-tab" type="button" data-export-tab="' + item.kind + '" aria-pressed="' + (selected ? 'true' : 'false') + '">' + item.label + '</button>';
      }).join('');
      const html = PA.dialogShell({
        eyebrow: 'EKSPOR · VERSI ' + versionNumber + (prd.sample ? ' · CONTOH' : ''),
        title: 'Ekspor dokumen PRD',
        body:
          '<div class="export-tabs" role="group" aria-label="Pilih dokumen ekspor">' + tabButtons + '</div>' +
          '<p class="export-note" id="export-desc">' + e(isLoading ? 'Menyusun ' + doc.filename + ' dari PRD melalui AI...' : doc.description) + '</p>' +
          '<div id="export-panel">' +
            '<pre class="export-preview" tabindex="0" aria-label="Pratinjau ' + doc.filename + '">' + e(doc.content) + '</pre>' +
            '<div class="export-meta"><span>' + doc.filename + '</span><span>' + doc.content.length.toLocaleString('id-ID') + ' karakter · versi ' + versionNumber + '</span></div>' +
          '</div>',
        foot:
          '<div class="export-dialog__foot">' +
            '<button class="btn btn--ghost btn--sm" type="button" data-dialog-close>Tutup</button>' +
            '<button class="btn btn--outline btn--sm" type="button" data-export-copy' + (isLoading ? ' disabled' : '') + '>Salin</button>' +
            '<button class="btn btn--primary btn--sm" type="button" data-export-download' + (isLoading ? ' disabled' : '') + '>Unduh ' + doc.filename + '</button>' +
          '</div>'
      });
      PA.setDialog(html, { onClick: handleClick });
    }

    render();
  }

  /* ---------- Editor markup ---------- */

  function missingMarkup(ctx) {
    const hasId = Boolean(ctx && ctx.query && ctx.query.get('id'));
    return (
      '<div class="app-main">' +
        '<div class="app-wrap app-wrap--narrow">' +
          PA.appTopline({ label: 'EDITOR PRD', step: 3, meta: 'PRD TIDAK DITEMUKAN' }) +
          '<div class="state-panel state-panel--center">' +
            '<span class="mono state-panel__eyebrow">' + (hasId ? 'PRD TIDAK DITEMUKAN' : 'BELUM ADA PRD DIBUKA') + '</span>' +
            '<h1 class="state-panel__title">' + (hasId ? 'PRD itu tidak ada di <em>riwayat</em> browser ini.' : 'Pilih PRD dari riwayat atau <em>mulai</em> dari ide baru.') + '</h1>' +
            '<p class="state-panel__copy">' + (hasId ? 'Mungkin data browser sudah dihapus atau tautannya berasal dari perangkat lain. Riwayat hanya tersimpan di browser yang sama.' : 'Editor membutuhkan PRD yang sudah dibuat. Kamu juga bisa membuka contoh PRD untuk melihat kesepuluh bagiannya.') + '</p>' +
            '<div class="state-panel__actions">' +
              '<a class="btn btn--primary" href="#/buat">Buat PRD <span aria-hidden="true">→</span></a>' +
              '<a class="btn btn--outline" href="#/editor?sample=1">Lihat contoh PRD</a>' +
              (hasId ? '<a class="btn btn--ghost" href="#/riwayat">Buka Riwayat</a>' : '') +
            '</div>' +
          '</div>' +
          PA.appFoot() +
        '</div>' +
      '</div>'
    );
  }

  PA.renderEditor = function (ctx) {
    const prd = getPrd(ctx);
    if (!prd) return missingMarkup(ctx);

    const type = PA.PROJECT_TYPES[prd.projectType] || PA.PROJECT_TYPES['web-crud'];
    const display = getDisplay(prd);
    const busyAny = Boolean(editorUi.busy);
    const nextN = nextVersionNumber(prd);
    const taskHref = prd.sample ? '#/task-prompt?sample=1' : '#/task-prompt?id=' + encodeURIComponent(prd.id);
    const timeText = display.archived
      ? 'Diarsipkan ' + PA.formatRelative(display.versionObj ? display.versionObj.createdAt : prd.updatedAt)
      : 'Diperbarui ' + PA.formatRelative(prd.updatedAt);

    const versions = prd.versions.slice().sort(function (a, b) { return Number(b.n) - Number(a.n); });
    const versionButtons = versions.map(function (v) {
      const isCurrent = Number(v.n) === (Number(prd.currentVersion) || 1);
      const isViewed = Number(v.n) === display.version;
      const badge = isCurrent ? '<span class="version-item__badge">Terbaru</span>' : (isViewed ? '<span class="version-item__badge">Dilihat</span>' : '');
      return (
        '<button class="version-item" type="button" data-version="' + v.n + '" aria-current="' + (isViewed ? 'true' : 'false') + '"' + (busyAny ? ' disabled' : '') + '>' +
          '<span class="version-item__top"><span class="version-item__label">' + e(v.label || ('Versi ' + v.n)) + '</span>' + badge + '</span>' +
          '<span class="version-item__note">' + e(v.note || 'Perubahan tersimpan') + '</span>' +
          '<span class="version-item__time">' + PA.formatRelative(v.createdAt) + '</span>' +
        '</button>'
      );
    }).join('');

    const notices = [];
    if (display.archived) {
      notices.push(
        '<div class="section-banner" role="status">' +
          '<div><strong>Kamu sedang melihat arsip Versi ' + display.version + '.</strong> Versi terbaru adalah Versi ' + prd.currentVersion + '. Pulihkan untuk melanjutkan edit, atau kembali ke versi terbaru.</div>' +
          '<div class="section-banner__actions">' +
            '<button class="btn btn--primary btn--xs" type="button" data-action="restore-version">Pulihkan versi ini</button>' +
            '<button class="btn btn--outline btn--xs" type="button" data-action="view-current">Lihat versi terbaru</button>' +
          '</div>' +
        '</div>'
      );
    }
    if (prd.sample) {
      notices.push(
        '<div class="notice">' +
          '<span class="notice__mark" aria-hidden="true"></span>' +
          '<div><strong>Ini contoh PRD.</strong> Kamu bisa mencoba edit, regenerate, memulihkan versi, dan ekspor di sini. Perubahan pada contoh hanya bertahan selama tab ini terbuka dan tidak masuk Riwayat.</div>' +
        '</div>'
      );
    }

    const sectionsHtml = display.sections.map(function (section, index) {
      const id = section.id;
      const num = String(index + 1).padStart(2, '0');
      const isBusy = editorUi.busy === id;
      const editing = editorUi.editing === id && !display.archived && !busyAny;
      const regenOpen = editorUi.regenOpen === id && !display.archived && !editing && !busyAny;
      const title = e(section.title || ('Bagian ' + (index + 1)));

      let actions = '';
      if (!display.archived) {
        if (isBusy) {
          actions =
            '<span class="inline-loading" role="status">' +
              '<span class="loading-dots" aria-hidden="true"><span></span><span></span><span></span></span>' +
              '<span class="mono">Menyusun ulang</span>' +
            '</span>';
        } else {
          actions =
            '<div class="prd-section__actions">' +
              '<button class="btn btn--outline btn--xs" type="button" data-action="edit" data-section="' + id + '" aria-expanded="' + (editing ? 'true' : 'false') + '" aria-controls="edit-' + id + '"' + (busyAny ? ' disabled' : '') + '>' + (editing ? 'Tutup editor' : 'Edit') + '</button>' +
              '<button class="btn btn--ghost btn--xs" type="button" data-action="regen" data-section="' + id + '" aria-expanded="' + (regenOpen ? 'true' : 'false') + '" aria-controls="regen-' + id + '"' + (busyAny ? ' disabled' : '') + '>Regenerate</button>' +
            '</div>';
        }
      }

      let body = '';
      if (editing) {
        body =
          '<form class="edit-form" data-edit-form="' + id + '" novalidate>' +
            '<label class="field__label" for="edit-text-' + id + '">Edit isi bagian (Markdown sederhana)</label>' +
            '<textarea class="textarea" id="edit-text-' + id + '" data-edit-input="' + id + '" aria-describedby="edit-hint-' + id + ' edit-error-' + id + '">' + e(section.content) + '</textarea>' +
            '<p class="edit-form__hint" id="edit-hint-' + id + '">Gunakan ### untuk subjudul, tanda minus untuk daftar, angka dan titik untuk daftar bernomor, serta **teks** untuk tebal. Menyimpan perubahan akan membuat Versi ' + nextN + '. Bagian lain tidak ikut berubah.</p>' +
            '<p class="field__error" id="edit-error-' + id + '" role="alert" hidden></p>' +
            '<div class="edit-form__actions">' +
              '<button class="btn btn--primary btn--xs" type="submit">Simpan perubahan</button>' +
              '<button class="btn btn--ghost btn--xs" type="button" data-action="cancel-edit">Batal</button>' +
            '</div>' +
          '</form>';
      } else {
        body =
          '<div class="prd-prose">' + PA.renderMarkdown(section.content) + '</div>' +
          '<div class="regen-panel" id="regen-' + id + '"' + (regenOpen ? '' : ' hidden') + '>' +
            '<form class="regen-form" data-regen-form="' + id + '" novalidate>' +
              '<label class="field__label" for="regen-input-' + id + '">Arahan regenerate (opsional)</label>' +
              '<input class="input" id="regen-input-' + id + '" data-regen-input="' + id + '" type="text" maxlength="240" autocomplete="off" placeholder="Contoh: buat daftar fitur lebih ringkas dan tambahkan kriteria keberhasilan.">' +
              '<p class="field__hint">Regenerate menyusun ulang bagian ini memakai provider AI. Bagian lain tidak ikut berubah. Ketik arahan atau kosongkan untuk variasi kalimat dan urutan penekanan.</p>' +
              '<div class="regen-form__actions">' +
                '<button class="btn btn--primary btn--xs" type="submit">Buat ulang bagian</button>' +
                '<button class="btn btn--ghost btn--xs" type="button" data-action="cancel-regen">Batal</button>' +
              '</div>' +
            '</form>' +
          '</div>';
      }

      return (
        '<section class="prd-section' + (isBusy ? ' is-busy' : '') + '" data-section="' + id + '" aria-labelledby="sec-' + id + '">' +
          '<span class="line-draw prd-section__line" aria-hidden="true"></span>' +
          '<div class="prd-section__head">' +
            '<div class="prd-section__heading">' +
              '<span class="mono prd-section__num">' + num + '</span>' +
              '<h3 class="prd-section__title" id="sec-' + id + '">' + title + '</h3>' +
            '</div>' +
            actions +
          '</div>' +
          body +
        '</section>'
      );
    }).join('');

    return (
      '<div class="app-main">' +
        '<div class="app-wrap">' +
          PA.appTopline({ label: 'EDITOR PRD', step: 3, meta: type.label + ' · ' + display.sections.length + ' BAGIAN' }) +
          '<div class="editor-layout">' +
            '<aside class="editor-side' + (editorUi.sideOpen ? ' is-open' : '') + '" aria-label="Riwayat versi PRD">' +
              '<button class="editor-side__toggle" type="button" id="version-toggle" aria-expanded="' + (editorUi.sideOpen ? 'true' : 'false') + '" aria-controls="version-body">' +
                '<span class="editor-side__toggle-label">Riwayat Versi <span class="mono">' + prd.versions.length + '</span></span>' +
                '<span class="editor-side__chevron" aria-hidden="true"></span>' +
              '</button>' +
              '<div class="editor-side__body" id="version-body">' +
                '<span class="mono editor-side__eyebrow">VERSI TERSIMPAN</span>' +
                '<h2 class="editor-side__title">Riwayat versi</h2>' +
                '<p class="editor-side__hint">Pilih versi untuk melihat isinya. Memulihkan versi lama selalu membuat versi baru.</p>' +
                '<div class="version-list">' + versionButtons + '</div>' +
                '<nav class="section-jump" aria-label="Lompat ke bagian PRD">' +
                  '<span class="mono editor-side__eyebrow">LOMPAT KE BAGIAN</span>' +
                  '<ul class="section-jump__list">' +
                    display.sections.map(function (section, index) {
                      const edited = isSectionEdited(prd, section.id, section.content);
                      const num = String(index + 1).padStart(2, '0');
                      return '<li><a class="section-jump__link' + (edited ? ' is-edited' : '') + '" href="#sec-' + section.id + '" data-section="' + section.id + '"><span class="mono">' + num + '</span><span class="section-jump__title">' + e(section.title) + '</span></a></li>';
                    }).join('') +
                  '</ul>' +
                '</nav>' +
                '<div class="editor-side__links">' +
                  '<a class="text-link" href="#/riwayat">Riwayat PRD <span class="text-link__arrow" aria-hidden="true">→</span></a>' +
                  '<a class="text-link" href="#/buat">Buat PRD baru <span class="text-link__arrow" aria-hidden="true">→</span></a>' +
                '</div>' +
              '</div>' +
            '</aside>' +
            '<div class="editor-main">' +
              '<header class="editor-intro">' +
                '<span class="mono eyebrow">' + (prd.sample ? 'CONTOH PRD' : 'HASIL PRD') + '</span>' +
                '<h1 class="page-title">Rapikan PRD, <em>bagian demi bagian.</em></h1>' +
                '<p class="page-lede">Edit manual atau minta satu bagian dibuat ulang tanpa menyentuh bagian lain. Setiap perubahan tersimpan sebagai versi baru yang bisa dilihat dan dipulihkan.</p>' +
              '</header>' +
              '<div class="doc-bar">' +
                '<div class="doc-bar__info">' +
                  '<p class="mono doc-bar__label">' + (prd.sample ? 'CONTOH PRD · TIDAK MASUK RIWAYAT' : 'PRD TERSIMPAN · ' + e(type.label)) + '</p>' +
                  '<h2 class="doc-title">' + e(prd.title) + '</h2>' +
                  '<p class="doc-meta">' +
                    '<span>Versi ' + display.version + (display.archived ? ' (arsip)' : '') + '</span>' +
                    '<span aria-hidden="true">·</span><span>' + display.sections.length + ' bagian</span>' +
                    '<span aria-hidden="true">·</span><span>' + e(timeText) + '</span>' +
                    (prd.sample ? '<span class="tag tag--indigo">Contoh</span>' : '') +
                  '</p>' +
                '</div>' +
                '<div class="export-group">' +
                  '<button class="btn btn--primary btn--sm btn--pulse" type="button" id="open-export">Ekspor <span aria-hidden="true">↓</span></button>' +
                  '<a class="btn btn--outline btn--sm" href="' + taskHref + '">Task Prompt <span aria-hidden="true">→</span></a>' +
                '</div>' +
              '</div>' +
              '<div class="editor-notices">' + notices.join('') + '</div>' +
              '<div class="prd-sections">' + sectionsHtml + '</div>' +
            '</div>' +
          '</div>' +
          PA.appFoot() +
        '</div>' +
      '</div>'
    );
  };

  /* ---------- Editor interactions ---------- */

  function refreshEditor(main, ctx, focusSelector) {
    const y = window.scrollY;
    main.innerHTML = PA.renderEditor(ctx);
    PA.bindEditor(main, ctx);
    window.scrollTo(0, y);
    PA.initReveal(main, { instant: true });
    const openDialog = document.getElementById('app-dialog');
    if (focusSelector && !(openDialog && openDialog.open)) {
      const el = main.querySelector(focusSelector);
      if (el) el.focus({ preventScroll: true });
    }
  }

  PA.bindEditor = function (main, ctx) {
    const queryId = ctx && ctx.query ? ctx.query.get('id') : '';
    const isSample = ctx && ctx.query && ctx.query.get('sample') === '1';
    const prd = getPrd(ctx);

    if (!isSample && queryId && (!prd || !prd.versionsLoaded) && PA.fb && typeof PA.fb.loadPrdById === 'function') {
      PA.fb.loadPrdById(queryId).then(function (loaded) {
        if (!loaded) return;
        PA.persistPrd(loaded);
        if (main.isConnected) {
          refreshEditor(main, ctx);
        }
      }).catch(function () {
        // Keep current view if offline
      });
    }

    if (!prd) return;
    const display = getDisplay(prd);

    const toggle = main.querySelector('#version-toggle');
    if (toggle) {
      toggle.addEventListener('click', function () {
        editorUi.sideOpen = !editorUi.sideOpen;
        const side = toggle.closest('.editor-side');
        if (side) side.classList.toggle('is-open', editorUi.sideOpen);
        toggle.setAttribute('aria-expanded', editorUi.sideOpen ? 'true' : 'false');
      });
    }

    main.querySelectorAll('[data-version]').forEach(function (button) {
      button.addEventListener('click', function () {
        if (editorUi.busy) return;
        const n = Number(button.getAttribute('data-version'));
        editorUi.viewVersion = n === Number(prd.currentVersion) ? null : n;
        editorUi.editing = null;
        editorUi.regenOpen = null;
        refreshEditor(main, ctx);
      });
    });

    const exportBtn = main.querySelector('#open-export');
    if (exportBtn) {
      exportBtn.addEventListener('click', function () {
        openExportDialog(prd, display.version, display.sections);
      });
    }

    main.querySelectorAll('.section-jump__link').forEach(function (link) {
      link.addEventListener('click', function (event) {
        event.preventDefault();
        const targetId = link.getAttribute('href').slice(1);
        const target = main.querySelector('#' + targetId);
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
          target.focus({ preventScroll: true });
        }
      });
    });

    function openEdit(id) {
      if (editorUi.busy) return;
      const willOpen = editorUi.editing !== id;
      editorUi.editing = willOpen ? id : null;
      editorUi.regenOpen = null;
      refreshEditor(main, ctx);
      if (willOpen) {
        const textarea = main.querySelector('#edit-text-' + id);
        if (textarea) {
          textarea.scrollIntoView({ block: 'nearest' });
          textarea.focus({ preventScroll: true });
        }
      } else {
        const btn = main.querySelector('[data-action="edit"][data-section="' + id + '"]');
        if (btn) btn.focus({ preventScroll: true });
      }
    }

    function openRegen(id) {
      if (editorUi.busy) return;
      const willOpen = editorUi.regenOpen !== id;
      editorUi.regenOpen = willOpen ? id : null;
      editorUi.editing = null;
      refreshEditor(main, ctx);
      if (willOpen) {
        const input = main.querySelector('#regen-input-' + id);
        if (input) {
          input.scrollIntoView({ block: 'nearest' });
          input.focus({ preventScroll: true });
        }
      } else {
        const btn = main.querySelector('[data-action="regen"][data-section="' + id + '"]');
        if (btn) btn.focus({ preventScroll: true });
      }
    }

    main.querySelectorAll('[data-action="edit"]').forEach(function (button) {
      button.addEventListener('click', function () {
        openEdit(button.getAttribute('data-section'));
      });
    });

    main.querySelectorAll('[data-action="regen"]').forEach(function (button) {
      button.addEventListener('click', function () {
        openRegen(button.getAttribute('data-section'));
      });
    });

    main.querySelectorAll('[data-action="cancel-edit"]').forEach(function (button) {
      button.addEventListener('click', function () {
        const sectionId = editorUi.editing;
        editorUi.editing = null;
        refreshEditor(main, ctx, sectionId ? '[data-action="edit"][data-section="' + sectionId + '"]' : null);
      });
    });

    main.querySelectorAll('[data-action="cancel-regen"]').forEach(function (button) {
      button.addEventListener('click', function () {
        const sectionId = editorUi.regenOpen;
        editorUi.regenOpen = null;
        refreshEditor(main, ctx, sectionId ? '[data-action="regen"][data-section="' + sectionId + '"]' : null);
      });
    });

    main.querySelectorAll('[data-edit-form]').forEach(function (form) {
      form.addEventListener('submit', async function (event) {
        event.preventDefault();
        if (editorUi.busy) return;
        const id = form.getAttribute('data-edit-form');
        const textarea = form.querySelector('[data-edit-input]');
        const errorEl = form.querySelector('.field__error');
        const value = textarea ? textarea.value.replace(/\s+$/, '') : '';
        if (!value.trim()) {
          if (textarea) textarea.setAttribute('aria-invalid', 'true');
          if (errorEl) {
            errorEl.textContent = 'Isi bagian tidak boleh kosong. Tekan Batal untuk menutup tanpa menyimpan.';
            errorEl.hidden = false;
          }
          if (textarea) textarea.focus();
          return;
        }
        const existing = prd.sections.find(function (s) { return s.id === id; });
        if (!existing) return;
        if (existing.content === value) {
          editorUi.editing = null;
          refreshEditor(main, ctx, '[data-action="edit"][data-section="' + id + '"]');
          PA.toast('Tidak ada perubahan pada bagian ini.');
          return;
        }
        const newSections = prd.sections.map(function (s) {
          return s.id === id ? { id: s.id, title: s.title, content: value } : { id: s.id, title: s.title, content: s.content };
        });
        try {
          const n = await saveVersionToStore(prd, newSections, 'Edit manual: ' + existing.title);
          editorUi.editing = null;
          editorUi.regenOpen = null;
          editorUi.viewVersion = null;
          refreshEditor(main, ctx);
          PA.toast('Bagian "' + existing.title + '" disimpan sebagai Versi ' + n + '.');
        } catch (error) {
          if (errorEl) {
            errorEl.textContent = 'Gagal menyimpan perubahan ke Firestore. Coba lagi sebentar.';
            errorEl.hidden = false;
          }
        }
      });
    });

    main.querySelectorAll('[data-regen-form]').forEach(function (form) {
      form.addEventListener('submit', async function (event) {
        event.preventDefault();
        if (editorUi.busy) return;
        const id = form.getAttribute('data-regen-form');
        const input = form.querySelector('[data-regen-input]');
        const instruction = input ? input.value.trim() : '';
        const section = prd.sections.find(function (s) { return s.id === id; });
        if (!section) return;

        editorUi.editing = null;
        editorUi.regenOpen = null;
        editorUi.busy = id;
        refreshEditor(main, ctx);

        try {
          let newContent = '';
          if (prd.sample) {
            newContent = PA.regenerateSectionContent(prd, id, instruction);
          } else {
            const res = await PA.apiFetch('/api/prd/regenerate-section', {
              method: 'POST',
              body: {
                title: prd.title,
                projectType: prd.projectType,
                idea: prd.idea || '',
                answers: prd.answers || {},
                sectionId: id,
                currentContent: section.content,
                instruction: instruction
              }
            });
            newContent = res && typeof res.content === 'string' ? res.content : '';
          }

          if (!newContent) {
            throw new Error('Konten baru kosong.');
          }

          const newSections = prd.sections.map(function (s) {
            return s.id === id ? { id: s.id, title: s.title, content: newContent } : { id: s.id, title: s.title, content: s.content };
          });
          const n = await saveVersionToStore(prd, newSections, 'Regenerate: ' + section.title);
          editorUi.busy = null;
          editorUi.editing = null;
          editorUi.regenOpen = null;
          editorUi.viewVersion = null;
          refreshEditor(main, ctx, '[data-action="regen"][data-section="' + id + '"]');
          PA.toast('Bagian "' + section.title + '" dibuat ulang sebagai Versi ' + n + '.');
        } catch (error) {
          editorUi.busy = null;
          refreshEditor(main, ctx, '[data-action="regen"][data-section="' + id + '"]');
          PA.toast((error && error.message) || 'Server sedang sibuk, coba lagi sebentar.');
        }
      });
    });

    const restoreBtn = main.querySelector('[data-action="restore-version"]');
    if (restoreBtn) {
      restoreBtn.addEventListener('click', async function () {
        if (editorUi.busy) return;
        const oldVersion = display.version;
        const newSections = PA.cloneSections(display.sections);
        try {
          const n = await saveVersionToStore(prd, newSections, 'Pulihkan dari Versi ' + oldVersion);
          editorUi.viewVersion = null;
          editorUi.editing = null;
          editorUi.regenOpen = null;
          editorUi.busy = null;
          refreshEditor(main, ctx);
          PA.toast('Versi ' + oldVersion + ' dipulihkan sebagai Versi ' + n + '.');
        } catch (error) {
          PA.toast('Gagal memulihkan versi. Coba lagi sebentar.');
        }
      });
    }

    const viewCurrentBtn = main.querySelector('[data-action="view-current"]');
    if (viewCurrentBtn) {
      viewCurrentBtn.addEventListener('click', function () {
        if (editorUi.busy) return;
        editorUi.viewVersion = null;
        editorUi.editing = null;
        editorUi.regenOpen = null;
        refreshEditor(main, ctx);
      });
    }
  };
})();
