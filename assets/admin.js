(function () {
  'use strict';

  const PA = window.Promptin;

  let adminUi = {
    pendingTests: new Set(),
    results: {},
    quotaMsg: null,
    dragId: null
  };

  PA.prepareAdmin = function () {
    adminUi = { pendingTests: new Set(), results: {}, quotaMsg: null, dragId: null };
  };

  function e(value) { return PA.escapeHtml(value); }

  function findProvider(id) {
    return PA.state.providers.find(function (p) { return p.id === id; }) || null;
  }

  function providerStatus(p) {
    if (!p.isActive) {
      return { key: 'inactive', label: 'Nonaktif', note: 'Dilewati saat fallback' };
    }
    if (p.usedToday >= p.dailyLimit) {
      return { key: 'exhausted', label: 'Limit habis', note: 'Dilewati sampai batas direset' };
    }
    return { key: 'active', label: 'Aktif', note: 'Siap di urutan ini' };
  }

  function fallbackText(providers) {
    if (!providers.length) {
      return 'Belum ada provider. Tambahkan provider untuk menyusun rantai fallback.';
    }
    const chain = providers.map(function (p, index) {
      const status = providerStatus(p);
      const note = status.key === 'inactive' ? 'nonaktif, dilewati' : (status.key === 'exhausted' ? 'limit habis, dilewati' : 'siap');
      return (index + 1) + '. ' + p.name + ' (' + note + ')';
    }).join(' → ');
    const hasReady = providers.some(function (p) { return providerStatus(p).key === 'active'; });
    return 'Rantai fallback contoh: ' + chain + '.' + (hasReady ? '' : ' Tidak ada provider siap, sehingga request akan gagal dengan pesan server sibuk.');
  }

  function addLog(entry) {
    PA.state.logs.unshift({
      id: PA.uid('log'),
      createdAt: new Date().toISOString(),
      providerId: entry.providerId,
      providerName: entry.providerName,
      kind: entry.kind,
      statusCode: entry.statusCode,
      latencyMs: entry.latencyMs,
      tokens: entry.tokens
    });
    if (PA.state.logs.length > 80) PA.state.logs.length = 80;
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
      return '<li class="provider-empty">Belum ada provider contoh. Gunakan tombol Tambah Provider untuk membuat satu.</li>';
    }
    return providers.map(function (p, index) {
      const status = providerStatus(p);
      const pending = adminUi.pendingTests.has(p.id);
      const result = adminUi.results[p.id];
      const num = String(index + 1).padStart(2, '0');
      const usageText = p.usedToday.toLocaleString('id-ID') + ' / ' + p.dailyLimit.toLocaleString('id-ID') + ' hari ini';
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
      const kindLabel = log.kind === 'test' ? 'Uji koneksi' : 'Generate';
      return (
        '<tr>' +
          '<td data-label="Waktu"><span class="log-time">' + PA.formatClock(log.createdAt) + '</span><span class="log-date">' + PA.formatDate(log.createdAt) + '</span></td>' +
          '<td data-label="Provider"><span class="log-provider">' + e(log.providerName) + '</span></td>' +
          '<td data-label="Jenis">' + kindLabel + '</td>' +
          '<td data-label="Status"><span class="log-code ' + (ok ? 'log-code--ok' : 'log-code--err') + '">' + e(log.statusCode) + '</span></td>' +
          '<td data-label="Latensi">' + (Number(log.latencyMs) || 0).toLocaleString('id-ID') + ' ms</td>' +
          '<td data-label="Token">' + (Number(log.tokens) || 0).toLocaleString('id-ID') + '</td>' +
        '</tr>'
      );
    }).join('');
  }

  PA.renderAdmin = function () {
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
      : '<tr><td colspan="6"><span class="log-empty">Belum ada log. Uji koneksi salah satu provider untuk menambah baris log simulasi.</span></td></tr>';

    return (
      '<div class="app-main">' +
        '<div class="app-wrap admin-wrap">' +
          PA.appTopline({ label: 'ADMIN', meta: 'PROVIDER AI · DATA CONTOH' }) +
          '<header class="admin-head">' +
            '<span class="mono eyebrow">ADMIN · PROVIDER AI</span>' +
            '<h1 class="page-title">Kelola provider, <em>jaga layanan tetap hidup.</em></h1>' +
            '<p class="page-lede">Atur urutan provider, batas pemakaian, dan pantau log request. Semua yang tampil di halaman ini adalah data contoh untuk preview, bukan koneksi ke layanan AI sungguhan.</p>' +
          '</header>' +
          '<div class="notice admin-notice">' +
            '<span class="notice__mark" aria-hidden="true"></span>' +
            '<div><strong>Mode Preview dan data contoh.</strong> Daftar provider, angka pemakaian, status, dan log di halaman ini adalah contoh. Tombol Uji koneksi hanya mensimulasikan hasil di browser. Autentikasi Google untuk admin belum aktif di preview ini. API key yang diketik di form hanya disimpan sebagai empat karakter terakhir, tidak pernah sebagai kunci lengkap.</div>' +
          '</div>' +

          '<section class="admin-section admin-section--first" aria-labelledby="providers-title">' +
            '<div class="admin-section__head">' +
              '<div class="admin-section__intro">' +
                '<span class="mono eyebrow">DAFTAR PROVIDER</span>' +
                '<h2 class="admin-h2" id="providers-title">Urutan prioritas dan <em>fallback.</em></h2>' +
                '<p class="admin-copy">Provider dipanggil dari atas ke bawah. Seret pegangan di kiri atau gunakan tombol Naik dan Turun untuk mengubah prioritas. Jika provider aktif gagal atau limit habis, backend mencoba provider aktif berikutnya.</p>' +
              '</div>' +
              '<button class="btn btn--primary btn--sm" type="button" id="add-provider">Tambah Provider</button>' +
            '</div>' +
            '<ol class="provider-list" id="provider-list" aria-label="Daftar provider berdasarkan prioritas">' + providerRows(providers) + '</ol>' +
            '<p class="admin-hint" id="fallback-chain">' + e(fallbackText(providers)) + '</p>' +
            '<p class="admin-hint">Perubahan daftar ini disimpan di localStorage browser ini. API key lengkap tidak pernah ditampilkan atau disimpan; hanya empat karakter terakhir yang tersimpan bersama data contoh.</p>' +
          '</section>' +

          '<section class="admin-section" aria-labelledby="quota-title">' +
            '<div class="admin-section__head">' +
              '<div class="admin-section__intro">' +
                '<span class="mono eyebrow">BATAS GENERATE</span>' +
                '<h2 class="admin-h2" id="quota-title">Atur kuota harian <em>pengguna.</em></h2>' +
                '<p class="admin-copy">Batasi berapa PRD baru yang bisa dibuat per pengguna per hari. Nilai awal di PRD adalah 5 PRD per hari dan dapat diubah di sini untuk mencoba alur preview.</p>' +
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
                '<p class="field__hint" id="quota-hint">Masukkan angka bulat 1 sampai 20. Kuota hari ini: ' + quota.used + ' dari ' + quota.limit + ' terpakai, ' + quota.remaining + ' tersisa. Hitungan kembali ke nol saat tanggal di perangkat berganti.</p>' +
                '<p class="admin-quota__msg' + (quotaMsg && quotaMsg.isError ? ' is-error' : '') + '" id="quota-msg" role="status">' + (quotaMsg ? e(quotaMsg.text) : '') + '</p>' +
              '</form>' +
              '<div>' +
                '<p class="admin-quota-label">Cara kerja kuota di preview</p>' +
                '<p class="admin-quota-value">Batas ini langsung terlihat di halaman Buat PRD, Klarifikasi, Riwayat, dan panel atas setiap halaman aplikasi. Jika kuota habis, pengguna tetap bisa membuka Riwayat dan contoh PRD, tetapi tidak bisa menyelesaikan PRD baru sampai kuota kembali atau batas diubah.</p>' +
                '<p class="admin-hint">Di backend produksi, batas ini perlu ditegakkan di server dan dicatat per identitas anonim atau hash IP, bukan hanya di browser.</p>' +
              '</div>' +
            '</div>' +
          '</section>' +

          '<section class="admin-section" aria-labelledby="logs-title">' +
            '<div class="admin-section__head">' +
              '<div class="admin-section__intro">' +
                '<span class="mono eyebrow">LOG PEMAKAIAN</span>' +
                '<h2 class="admin-h2" id="logs-title">Pantau request dan <em>latensi.</em></h2>' +
                '<p class="admin-copy">Ringkasan dan tabel di bawah adalah data contoh untuk memperlihatkan informasi yang perlu dicatat backend. Menjalankan Uji koneksi akan menambah satu baris log simulasi ke tabel ini.</p>' +
              '</div>' +
            '</div>' +
            '<div class="log-summary" aria-label="Ringkasan log contoh">' +
              '<span><strong>' + logs.length + '</strong> total request</span>' +
              '<span><strong>' + errorCount + '</strong> error</span>' +
              '<span><strong>' + avgLatency.toLocaleString('id-ID') + ' ms</strong> rata-rata latensi</span>' +
              '<span><strong>' + usedProviders + '</strong> provider terpakai</span>' +
            '</div>' +
            '<div class="log-table-wrap">' +
              '<table class="log-table">' +
                '<caption class="sr-only">Log pemakaian provider contoh</caption>' +
                '<thead><tr><th scope="col">Waktu</th><th scope="col">Provider</th><th scope="col">Jenis</th><th scope="col">Status</th><th scope="col">Latensi</th><th scope="col">Token</th></tr></thead>' +
                '<tbody>' + logsHtml + '</tbody>' +
              '</table>' +
            '</div>' +
            '<p class="admin-hint">Log contoh di atas tidak mewakili pemakaian nyata. Tidak ada request jaringan yang dikirim oleh halaman ini.</p>' +
          '</section>' +
          PA.appFoot() +
        '</div>' +
      '</div>'
    );
  };

  /* ---------- Refresh & interactions ---------- */

  function refreshAdmin(main, ctx, focusSelector) {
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

  function moveProvider(id, delta, main, ctx) {
    const list = PA.state.providers;
    const from = list.findIndex(function (p) { return p.id === id; });
    const to = from + delta;
    if (from < 0 || to < 0 || to >= list.length) return;
    const moved = list.splice(from, 1)[0];
    list.splice(to, 0, moved);
    PA.saveState();
    refreshAdmin(main, ctx, '[data-provider-action="edit"][data-id="' + id + '"]');
    PA.toast('Prioritas diperbarui: ' + moved.name + ' sekarang di urutan ' + String(to + 1).padStart(2, '0') + '.');
  }

  function dropProvider(draggedId, targetId, main, ctx) {
    const list = PA.state.providers;
    const from = list.findIndex(function (p) { return p.id === draggedId; });
    const to = list.findIndex(function (p) { return p.id === targetId; });
    if (from < 0 || to < 0 || from === to) return;
    const moved = list.splice(from, 1)[0];
    list.splice(to, 0, moved);
    adminUi.dragId = null;
    PA.saveState();
    refreshAdmin(main, ctx, '[data-provider-action="edit"][data-id="' + draggedId + '"]');
    PA.toast('Prioritas diperbarui: ' + moved.name + ' sekarang di urutan ' + String(to + 1).padStart(2, '0') + '.');
  }

  function runTest(id, main, ctx) {
    const provider = findProvider(id);
    if (!provider || adminUi.pendingTests.has(id)) return;
    adminUi.pendingTests.add(id);
    delete adminUi.results[id];
    refreshAdmin(main, ctx, '[data-provider-action="test"][data-id="' + id + '"]');
    PA.after(function () {
      adminUi.pendingTests.delete(id);
      const live = findProvider(id);
      if (!live) {
        refreshAdmin(main, ctx);
        return;
      }
      const latency = 620 + Math.floor(Math.random() * 760);
      const modelNote = live.model ? ' untuk model ' + live.model : '';
      adminUi.results[id] = {
        text: 'Simulasi uji koneksi: 200 OK dalam ' + latency + ' ms' + modelNote + '. Format request OpenAI-compatible valid. Tidak ada panggilan jaringan nyata.',
        isError: false
      };
      addLog({
        providerId: live.id,
        providerName: live.name,
        kind: 'test',
        statusCode: 200,
        latencyMs: latency,
        tokens: 0
      });
      PA.saveState();
      const dlg = document.getElementById('app-dialog');
      const focusTarget = dlg && dlg.open ? null : '[data-provider-action="edit"][data-id="' + id + '"]';
      refreshAdmin(main, ctx, focusTarget);
      PA.toast('Uji koneksi simulasi selesai untuk ' + live.name + '.');
    }, 1000);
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
            '<p class="mono dialog__eyebrow">' + (isEdit ? 'UBAH PROVIDER · DATA CONTOH' : 'TAMBAH PROVIDER · DATA CONTOH') + '</p>' +
            '<h2 class="dialog__title" id="dialog-title">' + (isEdit ? 'Ubah ' + e(existing.name) : 'Tambah provider baru') + '</h2>' +
          '</div>' +
          '<button class="dialog__close" type="button" data-dialog-close>Tutup</button>' +
        '</div>' +
        '<form id="provider-form" class="provider-form" novalidate>' +
          '<div class="dialog__body dialog-form">' +
            '<div class="dialog-form__note">Semua isian di form ini adalah data contoh untuk preview. Tidak ada koneksi ke layanan provider sungguhan.</div>' +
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
                '<input class="input" id="provider-key" name="apiKey" type="password" maxlength="200" autocomplete="new-password" spellcheck="false"' + (isEdit ? '' : ' required') + ' placeholder="' + (isEdit ? 'Kosongkan untuk tetap memakai ' + e(values.keyMask) : 'Tempel API key (tidak disimpan lengkap)') + '">' +
                '<p class="field__hint" id="provider-key-hint">' + (isEdit ? 'Kunci saat ini ' + e(values.keyMask) + '. ' : '') + 'Hanya 4 karakter terakhir yang disimpan di browser ini. Kunci lengkap tidak ditulis ke penyimpanan.</p>' +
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
            '<button class="btn btn--primary btn--sm" type="submit">' + (isEdit ? 'Simpan perubahan' : 'Tambah provider') + '</button>' +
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

    form.addEventListener('submit', function (event) {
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
        urlOk = parsed.protocol === 'http:' || parsed.protocol === 'https:';
      } catch (error) {
        urlOk = false;
      }
      if (!urlOk) mark('baseUrl', 'base URL harus berupa alamat http:// atau https:// yang valid');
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

      /* Only a four-character suffix is kept. The full key never enters state or storage. */
      const compactKey = apiKey.replace(/\s+/g, '');
      const keySuffix = compactKey ? compactKey.slice(-4) : '';

      if (fields.apiKey) fields.apiKey.value = '';

      if (isEdit && existing) {
        existing.name = name;
        existing.baseUrl = baseUrl;
        existing.model = model;
        existing.isActive = active;
        existing.dailyLimit = limit;
        if (keySuffix) existing.keyMask = '...' + keySuffix;
        PA.saveState();
        PA.closeDialog();
        refreshAdmin(main, ctx, '[data-provider-action="edit"][data-id="' + existing.id + '"]');
        PA.toast('Provider contoh "' + name + '" diperbarui.');
      } else {
        const provider = {
          id: PA.uid('prov'),
          name: name,
          baseUrl: baseUrl,
          model: model,
          keyMask: '...' + keySuffix,
          isActive: active,
          dailyLimit: limit,
          usedToday: 0,
          addedAt: new Date().toISOString()
        };
        PA.state.providers.push(provider);
        PA.saveState();
        PA.closeDialog();
        refreshAdmin(main, ctx, '[data-provider-action="edit"][data-id="' + provider.id + '"]');
        PA.toast('Provider contoh "' + name + '" ditambahkan di prioritas terakhir.');
      }
    });
  }

  /* ---------- Admin bindings ---------- */

  PA.bindAdmin = function (main, ctx) {
    const addBtn = main.querySelector('#add-provider');
    if (addBtn) {
      addBtn.addEventListener('click', function () {
        openProviderDialog(main, ctx, null);
      });
    }

    main.querySelectorAll('[data-provider-action]').forEach(function (button) {
      button.addEventListener('click', function () {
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
          provider.isActive = !provider.isActive;
          PA.saveState();
          refreshAdmin(main, ctx, '[data-provider-action="toggle"][data-id="' + id + '"]');
          PA.toast(provider.isActive ? 'Provider contoh "' + provider.name + '" diaktifkan.' : 'Provider contoh "' + provider.name + '" dinonaktifkan dan akan dilewati saat fallback.');
        }
      });
    });

    /* Drag reorder via the handle. Keyboard and touch users have Naik and Turun buttons. */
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
      quotaForm.addEventListener('submit', function (event) {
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
        PA.state.dailyLimit = value;
        PA.ensureQuota(false);
        PA.saveState();
        adminUi.quotaMsg = { text: 'Batas harian disimpan: ' + value + ' PRD per pengguna. Kuota tersisa hari ini: ' + PA.quotaInfo().remaining + '.', isError: false };
        refreshAdmin(main, ctx, '#quota-input');
        PA.toast('Batas generate harian diatur ke ' + value + ' PRD.');
      });
    }
  };
})();
