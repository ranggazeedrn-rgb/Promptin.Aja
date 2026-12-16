(function () {
  'use strict';

  const PA = window.Promptin;

  let adminUi = {
    loading: false,
    loaded: false,
    forbidden: false,
    authError: null,
    loadError: null,
    pendingTests: new Set(),
    results: {},
    quotaMsg: null,
    dragId: null,
    summary: { totalRequests: 0, errorCount: 0, avgLatencyMs: 0, usedProviders: 0 }
  };

  PA.prepareAdmin = function () {
    adminUi = {
      loading: false,
      loaded: false,
      forbidden: false,
      authError: null,
      loadError: null,
      pendingTests: new Set(),
      results: {},
      quotaMsg: null,
      dragId: null,
      summary: { totalRequests: 0, errorCount: 0, avgLatencyMs: 0, usedProviders: 0 }
    };
  };

  function e(value) { return PA.escapeHtml(value); }

  function currentGoogleAdmin() {
    if (!PA.fb || typeof PA.fb.getCurrentUser !== 'function') return null;
    const user = PA.fb.getCurrentUser();
    if (!user || user.isAnonymous) return null;
    return user;
  }

  function findProvider(id) {
    return PA.state.providers.find(function (p) { return p.id === id; }) || null;
  }

  function providerStatus(p) {
    if (!p.isActive) {
      return { key: 'inactive', label: 'Nonaktif', note: 'Dilewati saat fallback' };
    }
    if (Number(p.cooldownUntil) > Date.now()) {
      return { key: 'exhausted', label: 'Cooldown', note: 'Sedang jeda setelah error/limit' };
    }
    if (p.usedToday >= p.dailyLimit) {
      return { key: 'exhausted', label: 'Limit habis', note: 'Dilewati sampai batas direset' };
    }
    return { key: 'active', label: 'Aktif', note: 'Siap di urutan ini' };
  }

  function fallbackText(providers) {
    if (!providers.length) {
      return 'Belum ada provider tersimpan di server. Jika GEMINI_API_KEY diatur di environment, backend memakainya sebagai provider utama default.';
    }
    const chain = providers.map(function (p, index) {
      const status = providerStatus(p);
      const note = status.key === 'inactive' ? 'nonaktif, dilewati' : (status.key === 'exhausted' ? status.label.toLowerCase() + ', dilewati' : 'siap');
      return (index + 1) + '. ' + p.name + ' (' + note + ')';
    }).join(' → ');
    const hasReady = providers.some(function (p) { return providerStatus(p).key === 'active'; });
    return 'Rantai fallback aktif: ' + chain + '.' + (hasReady ? '' : ' Tidak ada provider siap, sehingga request akan mengembalikan pesan server sibuk.');
  }

  function dragIcon() {
    return (
      '<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" focusable="false">' +
        '<circle cx="5" cy="3" r="1.2"></circle><circle cx="11" cy="3" r="1.2"></circle>' +
        '<circle cx="5" cy="8" r="1.2"></circle><circle cx="11" cy="8" r="1.2"></circle>' +
        '<circle cx="5" cy="13" r="1.2"></circle><circle cx="11" cy="13" r="1.2"></circle>' +
      '</svg>'
    );
  }

  function providerRows(providers) {
    if (!providers.length) {
      return '<li class="provider-empty">Belum ada provider tersimpan. Gunakan tombol Tambah Provider untuk menambahkan provider AI.</li>';
    }
    return providers.map(function (p, index) {
      const status = providerStatus(p);
      const pending = adminUi.pendingTests.has(p.id);
      const result = adminUi.results[p.id];
      const num = String(index + 1).padStart(2, '0');
      const usageText = (Number(p.usedToday) || 0).toLocaleString('id-ID') + ' / ' + (Number(p.dailyLimit) || 0).toLocaleString('id-ID') + ' hari ini';
      return (
        '<li class="provider-row" data-provider-id="' + e(p.id) + '">' +
          '<div class="provider-row__top">' +
            '<span class="drag-handle" draggable="true" data-drag-handle title="Seret untuk mengubah prioritas" aria-hidden="true">' + dragIcon() + '</span>' +
            '<div class="provider-row__id">' +
              '<span class="mono provider-row__priority">PRIORITAS ' + num + '</span>' +
              '<h3 class="provider-row__name">' + e(p.name) + '</h3>' +
            '</div>' +
            '<div class="provider-row__status">' +
              '<span class="status status--' + status.key + '">' + status.label + '</span>' +
              '<span class="status-note">' + status.note + '</span>' +
            '</div>' +
          '</div>' +
          '<dl class="provider-row__meta">' +
            '<div><dt>BASE URL</dt><dd>' + e(p.baseUrl) + '</dd></div>' +
            '<div><dt>MODEL</dt><dd>' + e(p.model) + '</dd></div>' +
            '<div><dt>API KEY (DISAMARKAN)</dt><dd>' + e(p.keyMask) + '</dd></div>' +
            '<div><dt>PEMAKAIAN</dt><dd>' + usageText + '</dd></div>' +
          '</dl>' +
          '<div class="provider-row__actions">' +
            '<button class="btn btn--line btn--xs" type="button" data-provider-action="test" data-id="' + e(p.id) + '"' + (pending ? ' disabled' : '') + '>' + (pending ? 'Menguji...' : 'Uji koneksi') + '</button>' +
            '<button class="btn btn--line btn--xs" type="button" data-provider-action="edit" data-id="' + e(p.id) + '">Ubah</button>' +
            '<button class="btn btn--line btn--xs" type="button" data-provider-action="up" data-id="' + e(p.id) + '" aria-label="Naikkan prioritas ' + e(p.name) + '"' + (index === 0 ? ' disabled' : '') + '>Naik</button>' +
            '<button class="btn btn--line btn--xs" type="button" data-provider-action="down" data-id="' + e(p.id) + '" aria-label="Turunkan prioritas ' + e(p.name) + '"' + (index === providers.length - 1 ? ' disabled' : '') + '>Turun</button>' +
            '<button class="btn btn--line btn--xs" type="button" data-provider-action="toggle" data-id="' + e(p.id) + '">' + (p.isActive ? 'Nonaktifkan' : 'Aktifkan') + '</button>' +
            '<button class="btn btn--line btn--xs" type="button" data-provider-action="delete" data-id="' + e(p.id) + '">Hapus</button>' +
          '</div>' +
          '<p class="provider-row__result' + (result && result.isError ? ' is-error' : '') + '" role="status" data-result-for="' + e(p.id) + '">' + (result ? e(result.text) : '') + '</p>' +
        '</li>'
      );
    }).join('');
  }

  function logRows(logs) {
    const sorted = logs.slice().sort(function (a, b) {
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
    return sorted.map(function (log) {
      const ok = Number(log.statusCode) < 400;
      const kindMap = {
        test: 'Uji koneksi',
        clarify: 'Klarifikasi',
        generate: 'Generate PRD',
        regenerate: 'Regenerate',
        tasks: 'Task Prompt',
        export: 'Ekspor'
      };
      const kindLabel = kindMap[log.kind] || 'Generate';
      return (
        '<tr>' +
          '<td data-label="Waktu"><span class="log-time">' + PA.formatClock(log.createdAt) + '</span><span class="log-date">' + PA.formatDate(log.createdAt) + '</span></td>' +
          '<td data-label="Provider"><span class="log-provider">' + e(log.providerName) + '</span></td>' +
          '<td data-label="Jenis">' + e(kindLabel) + '</td>' +
          '<td data-label="Status"><span class="log-code ' + (ok ? 'log-code--ok' : 'log-code--err') + '">' + e(log.statusCode) + '</span></td>' +
          '<td data-label="Latensi">' + (Number(log.latencyMs) || 0).toLocaleString('id-ID') + ' ms</td>' +
          '<td data-label="Token">' + (Number(log.tokens) || 0).toLocaleString('id-ID') + '</td>' +
        '</tr>'
      );
    }).join('');
  }

  PA.renderAdmin = function () {
    const user = currentGoogleAdmin();

    if (!user) {
      return (
        '<div class="app-main">' +
          '<div class="app-wrap app-wrap--narrow">' +
            PA.appTopline({ label: 'ADMIN', meta: 'AUTENTIKASI ADMIN' }) +
            '<div class="state-panel state-panel--center">' +
              '<span class="mono state-panel__eyebrow">KHUSUS ADMIN</span>' +
              '<h1 class="state-panel__title">Masuk dengan akun <em>Google Admin.</em></h1>' +
              '<p class="state-panel__copy">Halaman ini dilindungi oleh Firebase Auth dan daftar email admin di server. Masuk dengan akun Google terdaftar untuk mengelola provider AI dan log pemakaian.</p>' +
              (adminUi.authError ? '<p class="form-error" role="alert">' + e(adminUi.authError) + '</p>' : '') +
              '<div class="state-panel__actions">' +
                '<button class="btn btn--primary" type="button" id="admin-google-signin">Masuk dengan Google</button>' +
                '<a class="btn btn--outline" href="#/buat">Kembali ke Buat PRD</a>' +
              '</div>' +
            '</div>' +
            PA.appFoot() +
          '</div>' +
        '</div>'
      );
    }

    if (adminUi.forbidden) {
      return (
        '<div class="app-main">' +
          '<div class="app-wrap app-wrap--narrow">' +
            PA.appTopline({ label: 'ADMIN', meta: 'AKSES DITOLAK' }) +
            '<div class="state-panel state-panel--center">' +
              '<span class="mono state-panel__eyebrow">403 · AKSES DITOLAK</span>' +
              '<h1 class="state-panel__title">Akun ini bukan <em>admin</em> terdaftar.</h1>' +
              '<p class="state-panel__copy">Kamu masuk sebagai <strong>' + e(user.email || 'pengguna') + '</strong>, tetapi email tersebut tidak ada di konfigurasi <code>ADMIN_EMAILS</code> server.</p>' +
              '<div class="state-panel__actions">' +
                '<button class="btn btn--primary" type="button" id="admin-signout">Keluar akun</button>' +
                '<a class="btn btn--outline" href="#/">Kembali ke beranda</a>' +
              '</div>' +
            '</div>' +
            PA.appFoot() +
          '</div>' +
        '</div>'
      );
    }

    if (adminUi.loading && !adminUi.loaded) {
      return (
        '<div class="app-main">' +
          '<div class="app-wrap app-wrap--narrow">' +
            PA.appTopline({ label: 'ADMIN', meta: 'MEMUAT DATA SERVER' }) +
            '<div class="q-stage">' +
              '<div class="processing" role="status" aria-live="polite">' +
                '<div class="processing__top">' +
                  '<span class="processing__status"><span class="loading-dots" aria-hidden="true"><span></span><span></span><span></span></span><span class="mono">MEMVERIFIKASI ADMIN</span></span>' +
                '</div>' +
                '<h1 class="processing__title">Memuat daftar <em>provider</em> dan log.</h1>' +
                '<p class="processing__copy">Mengambil konfigurasi gateway AI terenkripsi dari server.</p>' +
              '</div>' +
            '</div>' +
            PA.appFoot() +
          '</div>' +
        '</div>'
      );
    }

    if (adminUi.loadError && !adminUi.loaded) {
      return (
        '<div class="app-main">' +
          '<div class="app-wrap app-wrap--narrow">' +
            PA.appTopline({ label: 'ADMIN', meta: 'GAGAL MEMUAT' }) +
            '<div class="state-panel state-panel--center">' +
              '<span class="mono state-panel__eyebrow">ADMIN · PROVIDER AI</span>' +
              '<h1 class="state-panel__title">Data admin belum berhasil <em>dimuat.</em></h1>' +
              '<p class="state-panel__copy">' + e(adminUi.loadError) + '</p>' +
              '<div class="state-panel__actions">' +
                '<button class="btn btn--primary" type="button" id="admin-retry">Coba lagi</button>' +
                '<button class="btn btn--outline" type="button" id="admin-signout">Keluar akun</button>' +
              '</div>' +
            '</div>' +
            PA.appFoot() +
          '</div>' +
        '</div>'
      );
    }

    const providers = PA.state.providers;
    const logs = PA.state.logs;
    const quota = PA.quotaInfo();
    const errorCount = logs.filter(function (log) { return Number(log.statusCode) >= 400; }).length;
    const avgLatency = logs.length
      ? Math.round(logs.reduce(function (sum, log) { return sum + (Number(log.latencyMs) || 0); }, 0) / logs.length)
      : 0;
    const usedProviders = new Set(logs.map(function (log) { return log.providerId || log.providerName; })).size;
    const quotaMsg = adminUi.quotaMsg;
    const logsHtml = logs.length
      ? logRows(logs)
      : '<tr><td colspan="6"><span class="log-empty">Belum ada log pemakaian. Uji koneksi salah satu provider atau buat PRD untuk mencatat log.</span></td></tr>';

    return (
      '<div class="app-main">' +
        '<div class="app-wrap admin-wrap">' +
          PA.appTopline({ label: 'ADMIN', meta: 'PROVIDER AI · ' + e(user.email || 'ADMIN') }) +
          '<header class="admin-head">' +
            '<span class="mono eyebrow">ADMIN · PROVIDER AI</span>' +
            '<h1 class="page-title">Kelola provider, <em>jaga layanan tetap hidup.</em></h1>' +
            '<p class="page-lede">Atur urutan provider, batas pemakaian, dan pantau log request dari backend. Masuk sebagai <strong>' + e(user.email || '') + '</strong>. <button class="inline-link" type="button" id="admin-signout">Keluar</button></p>' +
          '</header>' +
          '<div class="notice admin-notice">' +
            '<span class="notice__mark" aria-hidden="true"></span>' +
            '<div>Provider dipanggil berurutan dari atas ke bawah. API key dienkripsi dengan AES-256-GCM di server dan hanya dikembalikan dalam bentuk tersamarkan.</div>' +
          '</div>' +

          '<section class="admin-section admin-section--first" aria-labelledby="providers-title">' +
            '<div class="admin-section__head">' +
              '<div class="admin-section__intro">' +
                '<span class="mono eyebrow">DAFTAR PROVIDER</span>' +
                '<h2 class="admin-h2" id="providers-title">Urutan prioritas dan <em>fallback.</em></h2>' +
                '<p class="admin-copy">Provider dipanggil dari atas ke bawah melalui format OpenAI-compatible. Jika provider aktif gagal (429/5xx/timeout), backend menandai cooldown lalu mencoba provider berikutnya.</p>' +
              '</div>' +
              '<button class="btn btn--primary btn--sm" type="button" id="add-provider">Tambah Provider</button>' +
            '</div>' +
            '<ol class="provider-list" id="provider-list" aria-label="Daftar provider berdasarkan prioritas">' + providerRows(providers) + '</ol>' +
            '<p class="admin-hint" id="fallback-chain">' + e(fallbackText(providers)) + '</p>' +
          '</section>' +

          '<section class="admin-section" aria-labelledby="quota-title">' +
            '<div class="admin-section__head">' +
              '<div class="admin-section__intro">' +
                '<span class="mono eyebrow">BATAS GENERATE</span>' +
                '<h2 class="admin-h2" id="quota-title">Atur kuota harian <em>pengguna.</em></h2>' +
                '<p class="admin-copy">Batasi berapa PRD baru yang bisa dibuat per pengguna per hari di backend. Nilai awal di PRD adalah 5 PRD per hari.</p>' +
              '</div>' +
            '</div>' +
            '<div class="admin-two">' +
              '<form class="admin-quota" id="quota-form" novalidate>' +
                '<div class="admin-quota__row">' +
                  '<div class="field">' +
                    '<label class="field__label" for="quota-input">Batas generate harian pengguna</label>' +
                    '<input class="input" id="quota-input" name="dailyLimit" type="number" inputmode="numeric" min="1" max="20" step="1" value="' + PA.state.dailyLimit + '" aria-describedby="quota-hint quota-msg">' +
                  '</div>' +
                  '<button class="btn btn--primary btn--sm" type="submit">Simpan batas</button>' +
                '</div>' +
                '<p class="field__hint" id="quota-hint">Masukkan angka bulat 1 sampai 20. Kuota akun ini hari ini: ' + quota.used + ' dari ' + quota.limit + ' terpakai, ' + quota.remaining + ' tersisa.</p>' +
                '<p class="admin-quota__msg' + (quotaMsg && quotaMsg.isError ? ' is-error' : '') + '" id="quota-msg" role="status">' + (quotaMsg ? e(quotaMsg.text) : '') + '</p>' +
              '</form>' +
              '<div>' +
                '<p class="admin-quota-label">Cara kerja kuota harian</p>' +
                '<p class="admin-quota-value">Batas ini ditegakkan di backend per UID anonim dan hash IP, serta direset otomatis pukul 00.00 WIB.</p>' +
              '</div>' +
            '</div>' +
          '</section>' +

          '<section class="admin-section" aria-labelledby="logs-title">' +
            '<div class="admin-section__head">' +
              '<div class="admin-section__intro">' +
                '<span class="mono eyebrow">LOG PEMAKAIAN</span>' +
                '<h2 class="admin-h2" id="logs-title">Pantau request dan <em>latensi.</em></h2>' +
                '<p class="admin-copy">Tabel di bawah mencatat setiap panggilan provider AI di backend. Menjalankan Uji koneksi menambah baris log baru.</p>' +
              '</div>' +
              '<button class="btn btn--outline btn--sm" type="button" id="refresh-logs">Muat ulang log</button>' +
            '</div>' +
            '<div class="log-summary" aria-label="Ringkasan log">' +
              '<span><strong>' + logs.length + '</strong> total request</span>' +
              '<span><strong>' + errorCount + '</strong> error</span>' +
              '<span><strong>' + avgLatency.toLocaleString('id-ID') + ' ms</strong> rata-rata latensi</span>' +
              '<span><strong>' + usedProviders + '</strong> provider terpakai</span>' +
            '</div>' +
            '<div class="log-table-wrap">' +
              '<table class="log-table">' +
                '<caption class="sr-only">Log pemakaian provider AI</caption>' +
                '<thead><tr><th scope="col">Waktu</th><th scope="col">Provider</th><th scope="col">Jenis</th><th scope="col">Status</th><th scope="col">Latensi</th><th scope="col">Token</th></tr></thead>' +
                '<tbody>' + logsHtml + '</tbody>' +
              '</table>' +
            '</div>' +
          '</section>' +
          PA.appFoot() +
        '</div>' +
      '</div>'
    );
  };

  /* ---------- Refresh & API actions ---------- */

  function refreshAdmin(main, ctx, focusSelector) {
    if (!main.isConnected) return;
    const y = window.scrollY;
    main.innerHTML = PA.renderAdmin(ctx);
    PA.bindAdmin(main, ctx);
    window.scrollTo(0, y);
    PA.initReveal(main, { instant: true });
    const openDialog = document.getElementById('app-dialog');
    if (focusSelector && !(openDialog && openDialog.open)) {
      const el = main.querySelector(focusSelector);
      if (el) el.focus({ preventScroll: true });
    }
  }

  async function loadAdminData(main, ctx) {
    if (adminUi.loading) return;
    adminUi.loading = true;
    adminUi.forbidden = false;
    adminUi.loadError = null;
    refreshAdmin(main, ctx);

    try {
      const [provRes, logsRes] = await Promise.all([
        PA.apiFetch('/api/admin/providers', { allowAnonymous: false }),
        PA.apiFetch('/api/admin/logs', { allowAnonymous: false })
      ]);
      PA.state.providers = Array.isArray(provRes.providers) ? provRes.providers : [];
      if (typeof provRes.dailyLimit === 'number') {
        PA.state.dailyLimit = provRes.dailyLimit;
      }
      PA.state.logs = Array.isArray(logsRes.logs) ? logsRes.logs : [];
      if (logsRes.summary) adminUi.summary = logsRes.summary;
      adminUi.loaded = true;
      await PA.syncQuota();
    } catch (error) {
      if (error && error.status === 403) {
        adminUi.forbidden = true;
      } else {
        adminUi.loadError = (error && error.message) || 'Gagal memuat data admin.';
      }
    } finally {
      adminUi.loading = false;
      refreshAdmin(main, ctx);
    }
  }

  async function persistReorder(orderedIds, movedName, newIndex, id, main, ctx) {
    try {
      const res = await PA.apiFetch('/api/admin/providers/reorder', {
        method: 'PATCH',
        allowAnonymous: false,
        body: { orderedIds: orderedIds }
      });
      if (Array.isArray(res.providers)) {
        PA.state.providers = res.providers;
      }
      refreshAdmin(main, ctx, '[data-provider-action="edit"][data-id="' + id + '"]');
      PA.toast('Prioritas diperbarui: ' + movedName + ' sekarang di urutan ' + String(newIndex + 1).padStart(2, '0') + '.');
    } catch (error) {
      PA.toast((error && error.message) || 'Gagal mengubah prioritas.');
      loadAdminData(main, ctx);
    }
  }

  function moveProvider(id, delta, main, ctx) {
    const list = PA.state.providers.slice();
    const from = list.findIndex(function (p) { return p.id === id; });
    const to = from + delta;
    if (from < 0 || to < 0 || to >= list.length) return;
    const moved = list.splice(from, 1)[0];
    list.splice(to, 0, moved);
    PA.state.providers = list;
    persistReorder(list.map(function (p) { return p.id; }), moved.name, to, id, main, ctx);
  }

  function dropProvider(draggedId, targetId, main, ctx) {
    const list = PA.state.providers.slice();
    const from = list.findIndex(function (p) { return p.id === draggedId; });
    const to = list.findIndex(function (p) { return p.id === targetId; });
    if (from < 0 || to < 0 || from === to) return;
    const moved = list.splice(from, 1)[0];
    list.splice(to, 0, moved);
    adminUi.dragId = null;
    PA.state.providers = list;
    persistReorder(list.map(function (p) { return p.id; }), moved.name, to, draggedId, main, ctx);
  }

  async function runTest(id, main, ctx) {
    const provider = findProvider(id);
    if (!provider || adminUi.pendingTests.has(id)) return;
    adminUi.pendingTests.add(id);
    delete adminUi.results[id];
    refreshAdmin(main, ctx, '[data-provider-action="test"][data-id="' + id + '"]');

    try {
      const res = await PA.apiFetch('/api/admin/providers/' + encodeURIComponent(id) + '/test', {
        method: 'POST',
        allowAnonymous: false
      });
      adminUi.results[id] = {
        text: res.message || 'Uji koneksi berhasil.',
        isError: !res.ok
      };
      PA.toast('Uji koneksi selesai untuk ' + provider.name + '.');
    } catch (error) {
      const data = error && error.data;
      adminUi.results[id] = {
        text: (data && data.message) || (error && error.message) || 'Uji koneksi gagal.',
        isError: true
      };
      PA.toast('Uji koneksi gagal untuk ' + provider.name + '.');
    } finally {
      adminUi.pendingTests.delete(id);
      try {
        const logsRes = await PA.apiFetch('/api/admin/logs', { allowAnonymous: false });
        if (Array.isArray(logsRes.logs)) PA.state.logs = logsRes.logs;
      } catch {}
      const dlg = document.getElementById('app-dialog');
      const focusTarget = dlg && dlg.open ? null : '[data-provider-action="edit"][data-id="' + id + '"]';
      refreshAdmin(main, ctx, focusTarget);
    }
  }

  /* ---------- Provider form dialog ---------- */

  function openProviderDialog(main, ctx, providerId) {
    const existing = providerId ? findProvider(providerId) : null;
    const isEdit = Boolean(existing);
    const values = existing || { name: '', baseUrl: '', model: '', keyMask: '', isActive: true, dailyLimit: 100 };
    const dlg = document.getElementById('app-dialog');

    const html =
      '<div class="dialog__panel">' +
        '<div class="dialog__head">' +
          '<div>' +
            '<p class="mono dialog__eyebrow">' + (isEdit ? 'UBAH PROVIDER' : 'TAMBAH PROVIDER') + '</p>' +
            '<h2 class="dialog__title" id="dialog-title">' + (isEdit ? 'Ubah ' + e(existing.name) : 'Tambah provider baru') + '</h2>' +
          '</div>' +
          '<button class="dialog__close" type="button" data-dialog-close>Tutup</button>' +
        '</div>' +
        '<form id="provider-form" class="provider-form" novalidate>' +
          '<div class="dialog__body dialog-form">' +
            '<div class="dialog-form__note">API key dienkripsi di server menggunakan AES-256-GCM dan tidak pernah dikirim ulang ke browser.</div>' +
            '<div class="field">' +
              '<label class="field__label" for="provider-name">Nama provider</label>' +
              '<input class="input" id="provider-name" name="name" type="text" maxlength="60" required autocomplete="off" value="' + e(values.name) + '" placeholder="Contoh: Gemini 2.5 Flash">' +
            '</div>' +
            '<div class="form-row">' +
              '<div class="field">' +
                '<label class="field__label" for="provider-base-url">Base URL</label>' +
                '<input class="input" id="provider-base-url" name="baseUrl" type="url" maxlength="240" required autocomplete="off" spellcheck="false" value="' + e(values.baseUrl) + '" placeholder="https://api.example.com/v1">' +
              '</div>' +
              '<div class="field">' +
                '<label class="field__label" for="provider-model">Model</label>' +
                '<input class="input" id="provider-model" name="model" type="text" maxlength="100" required autocomplete="off" spellcheck="false" value="' + e(values.model) + '" placeholder="nama-model">' +
              '</div>' +
            '</div>' +
            '<div class="form-row">' +
              '<div class="field">' +
                '<label class="field__label" for="provider-key">API key</label>' +
                '<input class="input" id="provider-key" name="apiKey" type="password" maxlength="300" autocomplete="new-password" spellcheck="false"' + (isEdit ? '' : ' required') + ' placeholder="' + (isEdit ? 'Kosongkan untuk tetap memakai ' + e(values.keyMask) : 'Tempel API key provider') + '">' +
                '<p class="field__hint" id="provider-key-hint">' + (isEdit ? 'Kunci saat ini ' + e(values.keyMask) + '. ' : '') + 'Disimpan terenkripsi di server.</p>' +
              '</div>' +
              '<div class="field">' +
                '<label class="field__label" for="provider-limit">Batas harian provider</label>' +
                '<input class="input" id="provider-limit" name="dailyLimit" type="number" inputmode="numeric" min="1" max="100000" step="1" required value="' + e(values.dailyLimit) + '">' +
                '<p class="field__hint">Jumlah request maksimum per hari sebelum provider dilewati fallback.</p>' +
              '</div>' +
            '</div>' +
            '<div class="field">' +
              '<label class="field__label" for="provider-status">Status</label>' +
              '<select class="select" id="provider-status" name="isActive">' +
                '<option value="1"' + (values.isActive ? ' selected' : '') + '>Aktif</option>' +
                '<option value="0"' + (!values.isActive ? ' selected' : '') + '>Nonaktif</option>' +
              '</select>' +
            '</div>' +
            '<p class="form-error" id="provider-form-error" role="alert" hidden></p>' +
          '</div>' +
          '<div class="dialog__foot">' +
            '<button class="btn btn--ghost btn--sm" type="button" data-dialog-close>Batal</button>' +
            '<button class="btn btn--primary btn--sm" type="submit" id="provider-submit">' + (isEdit ? 'Simpan perubahan' : 'Tambah provider') + '</button>' +
          '</div>' +
        '</form>' +
      '</div>';

    PA.setDialog(html, { narrow: true });
    const form = dlg.querySelector('#provider-form');
    if (!form) return;

    const fields = {
      name: form.querySelector('#provider-name'),
      baseUrl: form.querySelector('#provider-base-url'),
      model: form.querySelector('#provider-model'),
      apiKey: form.querySelector('#provider-key'),
      dailyLimit: form.querySelector('#provider-limit'),
      isActive: form.querySelector('#provider-status')
    };
    const errorEl = form.querySelector('#provider-form-error');
    const submitBtn = form.querySelector('#provider-submit');

    Object.keys(fields).forEach(function (key) {
      const field = fields[key];
      if (!field) return;
      field.addEventListener('input', function () {
        field.removeAttribute('aria-invalid');
        if (errorEl) {
          errorEl.hidden = true;
          errorEl.textContent = '';
        }
      });
    });

    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      Object.keys(fields).forEach(function (key) {
        if (fields[key]) fields[key].removeAttribute('aria-invalid');
      });
      if (errorEl) {
        errorEl.hidden = true;
        errorEl.textContent = '';
      }

      const name = fields.name.value.trim();
      const baseUrl = fields.baseUrl.value.trim();
      const model = fields.model.value.trim();
      const apiKey = fields.apiKey.value.trim();
      const limitRaw = fields.dailyLimit.value.trim();
      const limit = Number(limitRaw);
      const active = fields.isActive.value === '1';
      const problems = [];

      function mark(key, message) {
        problems.push(message);
        if (fields[key]) fields[key].setAttribute('aria-invalid', 'true');
      }

      if (name.length < 2 || name.length > 60) mark('name', 'nama provider minimal 2 karakter');
      let urlOk = false;
      try {
        const parsed = new URL(baseUrl);
        urlOk = parsed.protocol === 'https:';
      } catch (error) {
        urlOk = false;
      }
      if (!urlOk) mark('baseUrl', 'base URL harus berupa alamat https:// yang valid');
      if (!model) mark('model', 'model wajib diisi');
      if (!isEdit && !apiKey) mark('apiKey', 'API key wajib diisi untuk provider baru');
      else if (apiKey && apiKey.length < 4) mark('apiKey', 'API key minimal 4 karakter');
      if (!limitRaw || !Number.isInteger(limit) || limit < 1 || limit > 100000) mark('dailyLimit', 'batas harian provider harus angka bulat 1 sampai 100000');

      if (problems.length) {
        if (errorEl) {
          errorEl.textContent = 'Periksa kembali: ' + problems.join('; ') + '.';
          errorEl.hidden = false;
          errorEl.scrollIntoView({ block: 'nearest' });
        }
        const firstInvalid = form.querySelector('[aria-invalid="true"]');
        if (firstInvalid) firstInvalid.focus();
        return;
      }

      if (submitBtn) submitBtn.disabled = true;

      try {
        if (isEdit && existing) {
          const payload = {
            name: name,
            baseUrl: baseUrl,
            model: model,
            isActive: active,
            dailyLimit: limit
          };
          if (apiKey) payload.apiKey = apiKey;
          const res = await PA.apiFetch('/api/admin/providers/' + encodeURIComponent(existing.id), {
            method: 'PATCH',
            allowAnonymous: false,
            body: payload
          });
          const idx = PA.state.providers.findIndex(function (p) { return p.id === existing.id; });
          if (idx !== -1 && res.provider) PA.state.providers[idx] = res.provider;
          if (fields.apiKey) fields.apiKey.value = '';
          PA.closeDialog();
          refreshAdmin(main, ctx, '[data-provider-action="edit"][data-id="' + existing.id + '"]');
          PA.toast('Provider "' + name + '" diperbarui.');
        } else {
          const res = await PA.apiFetch('/api/admin/providers', {
            method: 'POST',
            allowAnonymous: false,
            body: {
              name: name,
              baseUrl: baseUrl,
              model: model,
              apiKey: apiKey,
              isActive: active,
              dailyLimit: limit
            }
          });
          if (res.provider) PA.state.providers.push(res.provider);
          if (fields.apiKey) fields.apiKey.value = '';
          PA.closeDialog();
          refreshAdmin(main, ctx, res.provider ? '[data-provider-action="edit"][data-id="' + res.provider.id + '"]' : null);
          PA.toast('Provider "' + name + '" ditambahkan.');
        }
        PA.syncHealth();
      } catch (error) {
        if (errorEl) {
          errorEl.textContent = (error && error.message) || 'Gagal menyimpan provider.';
          errorEl.hidden = false;
        }
      } finally {
        if (submitBtn && submitBtn.isConnected) submitBtn.disabled = false;
      }
    });
  }

  /* ---------- Admin bindings ---------- */

  PA.bindAdmin = function (main, ctx) {
    const signInBtn = main.querySelector('#admin-google-signin');
    if (signInBtn) {
      signInBtn.addEventListener('click', async function () {
        if (!PA.fb || typeof PA.fb.signInAdminWithGoogle !== 'function') return;
        adminUi.authError = null;
        signInBtn.disabled = true;
        try {
          await PA.fb.signInAdminWithGoogle();
          adminUi.loaded = false;
          loadAdminData(main, ctx);
        } catch (error) {
          adminUi.authError = (error && error.message) || 'Gagal masuk dengan Google.';
          refreshAdmin(main, ctx);
        }
      });
    }

    const signOutBtn = main.querySelector('#admin-signout');
    if (signOutBtn) {
      signOutBtn.addEventListener('click', async function () {
        if (!PA.fb || typeof PA.fb.signOutUser !== 'function') return;
        await PA.fb.signOutUser();
        PA.prepareAdmin();
        PA.state.providers = [];
        PA.state.logs = [];
        refreshAdmin(main, ctx);
      });
    }

    const retryBtn = main.querySelector('#admin-retry');
    if (retryBtn) {
      retryBtn.addEventListener('click', function () {
        adminUi.loaded = false;
        loadAdminData(main, ctx);
      });
    }

    const user = currentGoogleAdmin();
    if (user && !adminUi.loaded && !adminUi.loading && !adminUi.forbidden && !adminUi.loadError) {
      loadAdminData(main, ctx);
      return;
    }

    const addBtn = main.querySelector('#add-provider');
    if (addBtn) {
      addBtn.addEventListener('click', function () {
        openProviderDialog(main, ctx, null);
      });
    }

    const refreshLogsBtn = main.querySelector('#refresh-logs');
    if (refreshLogsBtn) {
      refreshLogsBtn.addEventListener('click', function () {
        loadAdminData(main, ctx);
      });
    }

    main.querySelectorAll('[data-provider-action]').forEach(function (button) {
      button.addEventListener('click', async function () {
        const action = button.getAttribute('data-provider-action');
        const id = button.getAttribute('data-id');
        if (!id) return;
        if (action === 'test') {
          runTest(id, main, ctx);
        } else if (action === 'edit') {
          openProviderDialog(main, ctx, id);
        } else if (action === 'up') {
          moveProvider(id, -1, main, ctx);
        } else if (action === 'down') {
          moveProvider(id, 1, main, ctx);
        } else if (action === 'toggle') {
          const provider = findProvider(id);
          if (!provider) return;
          try {
            const res = await PA.apiFetch('/api/admin/providers/' + encodeURIComponent(id), {
              method: 'PATCH',
              allowAnonymous: false,
              body: { isActive: !provider.isActive }
            });
            if (res.provider) {
              const idx = PA.state.providers.findIndex(function (p) { return p.id === id; });
              if (idx !== -1) PA.state.providers[idx] = res.provider;
            }
            refreshAdmin(main, ctx, '[data-provider-action="toggle"][data-id="' + id + '"]');
            PA.toast(res.provider && res.provider.isActive ? 'Provider diaktifkan.' : 'Provider dinonaktifkan dan dilewati saat fallback.');
            PA.syncHealth();
          } catch (error) {
            PA.toast((error && error.message) || 'Gagal mengubah status provider.');
          }
        } else if (action === 'delete') {
          try {
            await PA.apiFetch('/api/admin/providers/' + encodeURIComponent(id), {
              method: 'DELETE',
              allowAnonymous: false
            });
            PA.state.providers = PA.state.providers.filter(function (p) { return p.id !== id; });
            refreshAdmin(main, ctx);
            PA.toast('Provider dihapus.');
            PA.syncHealth();
          } catch (error) {
            PA.toast((error && error.message) || 'Gagal menghapus provider.');
          }
        }
      });
    });

    main.querySelectorAll('.provider-row').forEach(function (row) {
      const id = row.getAttribute('data-provider-id');
      const handle = row.querySelector('[data-drag-handle]');
      if (handle) {
        handle.addEventListener('dragstart', function (event) {
          adminUi.dragId = id;
          row.classList.add('is-dragging');
          if (event.dataTransfer) {
            event.dataTransfer.effectAllowed = 'move';
            try { event.dataTransfer.setData('text/plain', id); } catch (error) { /* ignore */ }
          }
        });
        handle.addEventListener('dragend', function () {
          row.classList.remove('is-dragging');
          adminUi.dragId = null;
          main.querySelectorAll('.provider-row').forEach(function (other) {
            other.classList.remove('is-dragging', 'is-drag-over');
          });
        });
      }
      row.addEventListener('dragover', function (event) {
        if (!adminUi.dragId || adminUi.dragId === id) return;
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
        row.classList.add('is-drag-over');
      });
      row.addEventListener('dragleave', function (event) {
        if (event.relatedTarget && row.contains(event.relatedTarget)) return;
        row.classList.remove('is-drag-over');
      });
      row.addEventListener('drop', function (event) {
        event.preventDefault();
        row.classList.remove('is-drag-over');
        const draggedId = adminUi.dragId || (event.dataTransfer ? event.dataTransfer.getData('text/plain') : '');
        if (draggedId && draggedId !== id) dropProvider(draggedId, id, main, ctx);
      });
    });

    const quotaForm = main.querySelector('#quota-form');
    if (quotaForm) {
      const input = quotaForm.querySelector('#quota-input');
      if (input) {
        input.addEventListener('input', function () {
          input.removeAttribute('aria-invalid');
        });
      }
      quotaForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        if (!input) return;
        const raw = input.value.trim();
        const value = Number(raw);
        if (!raw || !Number.isInteger(value) || value < 1 || value > 20) {
          adminUi.quotaMsg = { text: 'Masukkan angka bulat 1 sampai 20.', isError: true };
          input.setAttribute('aria-invalid', 'true');
          refreshAdmin(main, ctx, '#quota-input');
          return;
        }
        try {
          const res = await PA.apiFetch('/api/admin/settings', {
            method: 'PATCH',
            allowAnonymous: false,
            body: { dailyLimit: value }
          });
          PA.state.dailyLimit = res.dailyLimit;
          await PA.syncQuota();
          adminUi.quotaMsg = { text: 'Batas harian disimpan: ' + value + ' PRD per pengguna.', isError: false };
          refreshAdmin(main, ctx, '#quota-input');
          PA.toast('Batas generate harian diatur ke ' + value + ' PRD.');
        } catch (error) {
          adminUi.quotaMsg = { text: (error && error.message) || 'Gagal menyimpan batas harian.', isError: true };
          refreshAdmin(main, ctx, '#quota-input');
        }
      });
    }
  };
})();
