(function () {
  'use strict';

  const PA = window.Promptin;

  function e(value) { return PA.escapeHtml(value); }

  /* =========================================================
     Buat PRD
     ========================================================= */

  PA.renderCreate = function (query) {
    const templateId = query && PA.PROJECT_TYPES[query.get('template')] ? query.get('template') : 'web-crud';
    const selectedType = PA.PROJECT_TYPES[templateId];
    const quota = PA.quotaInfo();
    const draft = PA.state.draft;

    const choices = PA.PROJECT_TYPE_ORDER.map(function (id) {
      const type = PA.PROJECT_TYPES[id];
      return (
        '<label class="choice">' +
          '<input class="choice__input sr-only" type="radio" name="projectType" value="' + type.id + '"' + (id === templateId ? ' checked' : '') + '>' +
          '<span class="choice__box">' +
            '<span class="choice__top">' +
              '<span class="choice__name">' + e(type.label) + '</span>' +
              '<span class="choice__mark" aria-hidden="true"></span>' +
            '</span>' +
            '<span class="choice__desc">' + e(type.shortDesc) + '</span>' +
          '</span>' +
        '</label>'
      );
    }).join('');

    const resumeNotice = draft && draft.idea ? (
      '<div class="create-notices"><div class="notice">' +
        '<span class="notice__mark" aria-hidden="true"></span>' +
        '<div><strong>Ada draf klarifikasi yang belum selesai.</strong> ' + e(PA.truncate(draft.idea, 96)) +
        ' <a class="inline-link" href="#/klarifikasi">Lanjutkan draf</a>, atau mulai ide baru lewat form di bawah.</div>' +
      '</div></div>'
    ) : '';

    const quotaNotice = quota.remaining <= 0 ? (
      '<div class="notice notice--warn">' +
        '<span class="notice__mark" aria-hidden="true"></span>' +
        '<div><strong>Kuota generate hari ini habis.</strong> Kamu masih bisa membaca contoh PRD dan riwayat. Kuota kembali tersedia pukul 00.00 WIB.' +
          '<div class="notice__actions">' +
            '<a class="btn btn--outline btn--xs" href="#/riwayat">Buka Riwayat</a>' +
            '<a class="btn btn--ghost btn--xs" href="#/editor?sample=1">Lihat contoh PRD</a>' +
          '</div>' +
        '</div>' +
      '</div>'
    ) : '';

    return (
      '<div class="app-main">' +
        '<div class="app-wrap app-wrap--narrow">' +
          PA.appTopline({ label: 'BUAT PRD', step: 1, meta: 'IDE DAN TEMPLATE' }) +
          '<header class="create-head">' +
            '<span class="mono eyebrow">MULAI DARI IDE</span>' +
            '<h1 class="page-title">Apa yang ingin <em>kamu</em> bangun?</h1>' +
            '<p class="page-lede">Tulis idemu dengan bahasa sendiri, lalu pilih jenis proyek. Setelah ini AI akan menyiapkan beberapa pertanyaan singkat sebelum PRD disusun. <strong>Provider AI aktif:</strong> jawabanmu jadi bahan PRD yang siap dibaca AI coding.</p>' +
          '</header>' +
          resumeNotice +
          '<form class="create-form" id="create-form" novalidate>' +
            quotaNotice +
            '<fieldset class="choice-set">' +
              '<legend class="field__label">Jenis proyek</legend>' +
              '<p class="field__hint choice-set__hint" id="template-summary">Template ' + e(selectedType.label) + ': ' + e(selectedType.desc) + '</p>' +
              '<div class="choice-grid">' + choices + '</div>' +
            '</fieldset>' +
            '<div class="field">' +
              '<div class="idea-head">' +
                '<label class="field__label" for="idea-input">Ide singkat</label>' +
                '<div class="idea-tools">' +
                  '<button class="btn btn--ghost btn--xs" type="button" id="idea-example">Isi contoh ide</button>' +
                  '<span class="idea-count" id="idea-count" aria-live="polite">0 / 1200</span>' +
                '</div>' +
              '</div>' +
              '<textarea class="textarea idea-textarea" id="idea-input" name="idea" maxlength="1200" required aria-describedby="idea-hint idea-error" placeholder="Contoh: Aplikasi web untuk mencatat pengeluaran harian mahasiswa. Ada kategori, batas budget bulanan, dan ringkasan mingguan yang mudah dibaca."></textarea>' +
              '<p class="field__hint" id="idea-hint">Ceritakan masalah yang ingin diselesaikan, siapa penggunanya, dan hasil yang kamu bayangkan. Minimal 20 karakter. Jangan masukkan data rahasia seperti kata sandi atau nomor kartu.</p>' +
              '<p class="field__error" id="idea-error" role="alert" hidden></p>' +
            '</div>' +
            '<div class="form-actions">' +
              '<button class="btn btn--primary" type="submit" id="create-submit">Lanjut ke Klarifikasi <span aria-hidden="true">→</span></button>' +
              '<span class="form-actions__note">Pertanyaan klarifikasi disusun oleh backend AI sesuai ide dan jenis proyek.</span>' +
            '</div>' +
            '<p class="form-error" id="create-error" role="alert" hidden></p>' +
          '</form>' +
          PA.appFoot() +
        '</div>' +
      '</div>'
    );
  };

  PA.bindCreate = function (main, ctx) {
    const form = main.querySelector('#create-form');
    if (!form) return;
    const ideaInput = main.querySelector('#idea-input');
    const ideaError = main.querySelector('#idea-error');
    const createError = main.querySelector('#create-error');
    const countEl = main.querySelector('#idea-count');
    const summaryEl = main.querySelector('#template-summary');
    const exampleBtn = main.querySelector('#idea-example');

    function updateCount() {
      if (countEl && ideaInput) countEl.textContent = ideaInput.value.length + ' / 1200';
    }

    function clearIdeaError() {
      if (!ideaInput || !ideaError) return;
      ideaInput.removeAttribute('aria-invalid');
      ideaError.hidden = true;
      ideaError.textContent = '';
    }

    function clearCreateError() {
      if (!createError) return;
      createError.hidden = true;
      createError.textContent = '';
    }

    if (ideaInput) {
      updateCount();
      ideaInput.addEventListener('input', function () {
        updateCount();
        if (ideaInput.getAttribute('aria-invalid') === 'true') clearIdeaError();
        clearCreateError();
      });
    }

    main.querySelectorAll('input[name="projectType"]').forEach(function (radio) {
      radio.addEventListener('change', function () {
        const type = PA.PROJECT_TYPES[radio.value];
        if (radio.checked && type && summaryEl) {
          summaryEl.textContent = 'Template ' + type.label + ': ' + type.desc;
        }
        clearCreateError();
      });
    });

    if (exampleBtn && ideaInput) {
      exampleBtn.addEventListener('click', function () {
        ideaInput.value = PA.SAMPLE_IDEA;
        updateCount();
        clearIdeaError();
        clearCreateError();
        ideaInput.focus();
      });
    }

    const submitBtn = main.querySelector('#create-submit');
    let submitting = false;

    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      if (submitting) return;
      clearIdeaError();
      clearCreateError();

      const idea = ideaInput ? ideaInput.value.trim() : '';
      if (idea.length < 20) {
        if (ideaInput && ideaError) {
          ideaInput.setAttribute('aria-invalid', 'true');
          ideaError.textContent = 'Tulis ide minimal 20 karakter agar PRD punya cukup konteks. Contoh: aplikasi kasir sederhana untuk satu warung dengan laporan harian.';
          ideaError.hidden = false;
          ideaInput.focus();
        }
        return;
      }

      const selected = form.querySelector('input[name="projectType"]:checked');
      const projectType = selected && PA.PROJECT_TYPES[selected.value] ? selected.value : 'web-crud';

      const quota = PA.quotaInfo();
      if (quota.remaining <= 0) {
        if (createError) {
          createError.textContent = 'Kuota generate hari ini habis, sisa 0 dari ' + quota.limit + '. Kuota kembali tersedia pukul 00.00 WIB.';
          createError.hidden = false;
          createError.scrollIntoView({ block: 'center' });
        }
        return;
      }

      submitting = true;
      const originalBtnHtml = submitBtn ? submitBtn.innerHTML : '';
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Menyiapkan pertanyaan...';
      }

      try {
        const res = await PA.apiFetch('/api/clarify', {
          method: 'POST',
          body: { idea: idea, projectType: projectType }
        });
        const questions = Array.isArray(res && res.questions) ? res.questions : null;
        const draft = PA.createDraft(idea, projectType, questions);
        PA.setDraft(draft);
        window.location.hash = '#/klarifikasi';
      } catch (error) {
        if (createError) {
          createError.textContent = (error && error.message) || 'Server sedang sibuk, coba lagi sebentar.';
          createError.hidden = false;
          createError.scrollIntoView({ block: 'center' });
        }
      } finally {
        submitting = false;
        if (submitBtn && submitBtn.isConnected) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = originalBtnHtml;
        }
      }
    });
  };

  /* =========================================================
     Klarifikasi
     ========================================================= */

  function missingDraftMarkup() {
    return (
      '<div class="app-main">' +
        '<div class="app-wrap app-wrap--narrow">' +
          PA.appTopline({ label: 'KLARIFIKASI', step: 2, meta: 'BELUM ADA IDE' }) +
          '<div class="state-panel state-panel--center">' +
            '<span class="mono state-panel__eyebrow">BELUM ADA IDE</span>' +
            '<h1 class="state-panel__title">Tulis idemu dulu, lalu <em>kami</em> tanyakan sisanya.</h1>' +
            '<p class="state-panel__copy">Halaman klarifikasi membutuhkan ide dan jenis proyek dari langkah sebelumnya. Tidak ada pertanyaan yang bisa ditampilkan sebelum itu.</p>' +
            '<div class="state-panel__actions">' +
              '<a class="btn btn--primary" href="#/buat">Tulis ide <span aria-hidden="true">→</span></a>' +
              '<a class="btn btn--outline" href="#/editor?sample=1">Lihat contoh PRD</a>' +
            '</div>' +
          '</div>' +
          PA.appFoot() +
        '</div>' +
      '</div>'
    );
  }

  const QUICK_PICKS = {
    'web-crud': {
      audience: [
        'Staf gudang yang mencatat stok di spreadsheet',
        'Admin toko online yang kelola pesanan harian',
        'Manajer proyek yang lacak progres tim'
      ],
      mustFeatures: [
        'Tambah, ubah, hapus data + cari + ringkasan',
        'Input cepat dengan validasi + filter status',
        'Dashboard ringkasan + ekspor CSV'
      ],
      mainFlow: [
        'Masuk → lihat dashboard → tambah data → simpan → filter daftar',
        'Buka app → cari record → edit status → lihat riwayat',
        'Login → ringkasan → aksi cepat → logout'
      ],
      platform: [
        'Browser desktop & HP, login Google/email',
        'Web responsif, akun pemilik & staf terpisah',
        'PWA installable, sync otomatis saat online'
      ],
      constraints: [
        'Gratis, rilis 2 minggu, pakai Firebase',
        'Budget terbatas, host gratis (Vercel/Netlify)',
        'Data sensitif tidak disimpan, hanya ID & nama'
      ],
      outOfScope: [
        'Integrasi bank, real-time sync, app native',
        'Multi-bahasa, kolaborasi tim, pembayaran',
        'AI analytics, webhook, API publik'
      ]
    },
    'mobile-app': {
      audience: [
        'Pekerja lapangan catat absensi & pengeluaran',
        'Kurir input status paket saat di jalan',
        'Teknisi isi checklist perawatan di lokasi'
      ],
      mustFeatures: [
        'Alur 4 ketukan: buka → pilih → foto → simpan',
        'Offline-first + sync otomatis + notifikasi lokal',
        'Auth aman + sinkron akun multi-device'
      ],
      mainFlow: [
        'Buka → lihat tugas → kerjakan → simpan (offline OK)',
        'Masuk → dashboard → aksi utama → history',
        'Notif → buka detail → selesaikan → sinkron'
      ],
      platform: [
        'iOS & Android via Expo, login Google/Apple',
        'PWA + native build, token di secure storage',
        'Tablet support nanti, fokus HP dulu'
      ],
      constraints: [
        'Gratis build Expo, backend Cloud Functions',
        'Rilis TestFlight/Play Console internal',
        'Offline wajib, data pribadi di device only'
      ],
      outOfScope: [
        'Web desktop terpisah, wearable, IoT',
        'Langganan berbayar, IAP, feed sosial',
        'Real-time chat, video call, AR'
      ]
    },
    'landing-page': {
      audience: [
        'Pemilik warung cek cocok app kasir untuk 1 toko',
        'Founder SaaS cari calon user dari iklan',
        'Marketing butuh halaman demo cepat deploy'
      ],
      mustFeatures: [
        'Hero: headline + CTA tunggal + form demo',
        '3 manfaat konkret + bukti terverifikasi + FAQ',
        'Form validasi + rate limit + sukses jelas'
      ],
      mainFlow: [
        'Iklan → hero → manfaat → bukti → CTA → form → sukses',
        'Organik → headline → scroll → FAQ → klik CTA',
        'Referral → landing → paham nilai → daftar demo'
      ],
      platform: [
        'Astro/Next.js statis, form ke Vercel/Sheets',
        'Domain custom, analitik async, CDN global',
        'Tidak perlu login, halaman publik full'
      ],
      constraints: [
        'Gratis hosting, deploy otomatis dari Git',
        'Hero <2dtk 4G, gambar optimasi WebP/AVIF',
        'Konten diverifikasi, no testimoni palsu'
      ],
      outOfScope: [
        'Blog, area akun, dashboard pelanggan',
        'Keranjang, pembayaran, A/B testing otomatis',
        'CMS kompleks, multi-bahasa, SSO'
      ]
    },
    chatbot: {
      audience: [
        'Calon beli tanya harga, kirim, status pesanan',
        'Pelanggan support tanya fitur, error, billing',
        'User baru butuh onboarding & FAQ cepat'
      ],
      mustFeatures: [
        'Chat UI + indikator proses + tombol eskalasi',
        'Jawab dari knowledge base + rujukan sumber',
        'Batas pesan/hari + validasi input + log anonim'
      ],
      mainFlow: [
        'Buka → sapaan + saran → tanya → jawab/eskalasi → salin/copy',
        'Masuk → pertanyaan → processing → jawab + rujukan',
        'Eskalasi → form kontak → notif tim → follow up'
      ],
      platform: [
        'Next.js/React + gateway AI backend (Express)',
        'API key di server, knowledge base Markdown',
        'Postgres log anonim + quota per anonId/hari'
      ],
      constraints: [
        'Gratis tier provider, fallback chain aktif',
        'Input <500 char, jawaban <1000 token',
        'No data sensitif di log, PII warning UI'
      ],
      outOfScope: [
        'Tiket internal, CRM, panggilan suara',
        'Training model custom, transaksi di chat',
        'Multi-bahasa, voice, video call'
      ]
    }
  };

  function getQuickPicks(typeId, questionId) {
    const map = QUICK_PICKS[typeId] || QUICK_PICKS['web-crud'];
    return map[questionId] || [];
  }

  function getDraftQuestions(draft, type) {
    if (draft && Array.isArray(draft.questions) && draft.questions.length >= 5) {
      return draft.questions;
    }
    return PA.QUESTIONS[type.id];
  }

  PA.renderClarify = function () {
    const draft = PA.state.draft;
    if (!draft || !draft.idea) return missingDraftMarkup();

    const type = PA.PROJECT_TYPES[draft.projectType] || PA.PROJECT_TYPES['web-crud'];
    const questions = getDraftQuestions(draft, type);
    const total = questions.length;
    const index = Math.max(0, Math.min(total - 1, Number(draft.index) || 0));
    const question = questions[index];
    const saved = draft.answers && typeof draft.answers[question.id] === 'string' ? draft.answers[question.id] : '';

    const progress = questions.map(function (item, i) {
      const cls = i < index ? 'is-done' : (i === index ? 'is-current' : '');
      return '<span class="' + cls + '"></span>';
    }).join('');

    const quickPicks = Array.isArray(question.quickPicks) && question.quickPicks.length
      ? question.quickPicks
      : getQuickPicks(type.id, question.id);
    const quickPicksHtml = quickPicks.length
      ? '<div class="q-picks" role="group" aria-label="Pilihan jawaban cepat">' +
          quickPicks.map(function (pick) {
            return '<button class="q-pick" type="button" data-quick-pick="' + e(pick) + '">' + e(pick) + '</button>';
          }).join('') +
        '</div>'
      : '';

    const cleanQuestion = String(question.question || '').replace(/<\/?em>/g, '');

    return (
      '<div class="app-main">' +
        '<div class="app-wrap app-wrap--narrow">' +
          PA.appTopline({ label: 'KLARIFIKASI', step: 2, meta: type.label + ' · PERTANYAAN ' + (index + 1) + ' DARI ' + total }) +
          '<a class="clarify-topback" href="#/buat"><span aria-hidden="true">←</span> Ubah ide dan template</a>' +
          '<div class="q-stage">' +
            '<div class="notice">' +
              '<span class="notice__mark" aria-hidden="true"></span>' +
              '<div>Pertanyaan di bawah disusun untuk proyek ' + e(type.label) + '. Jawabanmu dipakai menyusun PRD terstruktur. Kamu boleh melewati pertanyaan yang belum yakin.</div>' +
            '</div>' +
            '<div class="q-progress" style="--q-count:' + total + '" role="progressbar" aria-valuemin="1" aria-valuemax="' + total + '" aria-valuenow="' + (index + 1) + '" aria-label="Kemajuan pertanyaan">' + progress + '</div>' +
            '<article class="q-card" aria-labelledby="q-title">' +
              '<div class="q-meta">' +
                '<span class="mono">PERTANYAAN 0' + (index + 1) + ' / 0' + total + '</span>' +
                '<span class="mono q-tag">' + e(question.tag) + '</span>' +
              '</div>' +
              '<h1 class="q-question" id="q-title">' + e(cleanQuestion) + '</h1>' +
              '<p class="q-help">' + e(question.help) + '</p>' +
              '<form class="q-form" id="clarify-form" novalidate>' +
                '<div class="field">' +
                  '<label class="field__label" for="q-answer">Jawabanmu</label>' +
                  '<textarea class="textarea q-answer" id="q-answer" name="answer" maxlength="600" aria-describedby="q-hint q-error" placeholder="' + e(question.placeholder) + '">' + e(saved) + '</textarea>' +
                  '<p class="field__hint" id="q-hint">Jawaban tersimpan di draf saat kamu menekan Lanjut. Kosongkan saja jika belum yakin, lalu pilih Lewati pertanyaan.</p>' +
                '</div>' +
                quickPicksHtml +
                '<div class="q-actions">' +
                  (index > 0 ? '<button class="btn btn--ghost btn--sm q-prev" type="button" id="q-prev"><span aria-hidden="true">←</span> Sebelumnya</button>' : '') +
                  '<button class="btn btn--outline btn--sm q-skip" type="button" id="q-skip">Lewati pertanyaan</button>' +
                  '<button class="btn btn--primary btn--sm q-next" type="submit" id="q-next">' + (index === total - 1 ? 'Buat PRD' : 'Lanjut') + ' <span aria-hidden="true">→</span></button>' +
                '</div>' +
                '<p class="form-error" id="q-error" role="alert" hidden></p>' +
              '</form>' +
            '</article>' +
          '</div>' +
          PA.appFoot() +
        '</div>' +
      '</div>'
    );
  };

  function processingMarkup(type, label) {
    return (
      '<div class="app-main">' +
        '<div class="app-wrap app-wrap--narrow">' +
          PA.appTopline({ label: 'KLARIFIKASI', step: 3, meta: type.label + ' · MENYUSUN PRD' }) +
          '<div class="q-stage">' +
            '<div class="processing" role="status" aria-live="polite">' +
              '<div class="processing__top">' +
                '<span class="processing__status"><span class="loading-dots" aria-hidden="true"><span></span><span></span><span></span></span><span class="mono">MENYUSUN PRD</span></span>' +
                '<span class="mono">' + e(label) + '</span>' +
              '</div>' +
              '<h1 class="processing__title" id="processing-title" tabindex="-1">Menyusun <em>PRD</em> pertamamu.</h1>' +
              '<p class="processing__copy" id="processing-step">Membaca ide dan jawaban klarifikasi.</p>' +
              '<p class="processing__copy">PRD disusun dan disimpan sebagai Versi 1 di Riwayat.</p>' +
            '</div>' +
          '</div>' +
          PA.appFoot() +
        '</div>' +
      '</div>'
    );
  }

  PA.bindClarify = function (main, ctx) {
    const draft = PA.state.draft;
    if (!draft) return;
    const form = main.querySelector('#clarify-form');
    if (!form) return;

    const type = PA.PROJECT_TYPES[draft.projectType] || PA.PROJECT_TYPES['web-crud'];
    const questions = getDraftQuestions(draft, type);
    const total = questions.length;
    const index = Math.max(0, Math.min(total - 1, Number(draft.index) || 0));
    const question = questions[index];
    const answerEl = main.querySelector('#q-answer');
    const errorEl = main.querySelector('#q-error');
    const prevBtn = main.querySelector('#q-prev');
    const skipBtn = main.querySelector('#q-skip');
    let busy = false;

    function showQuestion(focusTitle) {
      window.scrollTo(0, 0);
      main.innerHTML = PA.renderClarify(ctx);
      PA.bindClarify(main, ctx);
      if (focusTitle) {
        const title = main.querySelector('#q-title');
        if (title) {
          title.setAttribute('tabindex', '-1');
          title.focus({ preventScroll: true });
        }
      }
    }

    function showError(message) {
      if (!errorEl) return;
      errorEl.textContent = message;
      errorEl.hidden = false;
      if (answerEl) answerEl.setAttribute('aria-invalid', 'true');
    }

    function clearError() {
      if (!errorEl) return;
      errorEl.hidden = true;
      errorEl.textContent = '';
      if (answerEl) answerEl.removeAttribute('aria-invalid');
      if (errorEl.parentElement) errorEl.parentElement.removeAttribute('aria-invalid');
    }

    if (answerEl) {
      answerEl.addEventListener('input', function () {
        clearError();
        if (answerEl.getAttribute('aria-invalid') === 'true') answerEl.removeAttribute('aria-invalid');
      });
    }

    main.querySelectorAll('[data-quick-pick]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const pick = btn.getAttribute('data-quick-pick');
        if (answerEl && pick) {
          const current = answerEl.value.trim();
          const separator = current ? '\n\n' : '';
          answerEl.value = current + separator + pick;
          answerEl.dispatchEvent(new Event('input', { bubbles: true }));
          answerEl.focus({ preventScroll: true });
        }
      });
    });

    async function startProcessing() {
      if (busy) return;
      const quota = PA.quotaInfo();
      if (quota.remaining <= 0) {
        showError('Kuota generate hari ini habis, sisa 0 dari ' + quota.limit + '. Kuota direset pukul 00.00 WIB.');
        return;
      }
      busy = true;
      main.innerHTML = processingMarkup(type, 'TAHAP 3 DARI 3');
      const title = main.querySelector('#processing-title');
      if (title) title.focus({ preventScroll: true });
      const stepEl = main.querySelector('#processing-step');
      const steps = [
        'Membaca ide dan jawaban klarifikasi.',
        'Menyusun tujuan, persona, dan daftar fitur.',
        'Menyiapkan bagian teknis, out of scope, dan risiko.',
        'Menyimpan Versi 1 ke Riwayat.'
      ];
      let stepIndex = 0;
      const intervalId = PA.every(function () {
        stepIndex = (stepIndex + 1) % steps.length;
        if (stepEl) stepEl.textContent = steps[stepIndex];
      }, 900);

      try {
        const liveDraft = PA.state.draft;
        if (!liveDraft) return;
        const res = await PA.apiFetch('/api/prd/generate', {
          method: 'POST',
          body: {
            idea: liveDraft.idea,
            projectType: liveDraft.projectType,
            answers: liveDraft.answers || {}
          }
        });
        window.clearInterval(intervalId);

        const now = new Date().toISOString();
        const generated = res.prd;
        const prd = {
          id: PA.uid('prd'),
          title: generated.title,
          projectType: generated.projectType,
          idea: generated.idea,
          answers: generated.answers || {},
          skipped: liveDraft.skipped || {},
          sections: generated.sections,
          currentVersion: 1,
          versions: [
            {
              n: 1,
              label: 'Versi 1',
              note: 'PRD pertama dari ide dan klarifikasi',
              createdAt: now,
              sections: PA.cloneSections(generated.sections)
            }
          ],
          createdAt: now,
          updatedAt: now,
          versionsLoaded: true
        };

        if (PA.fb && typeof PA.fb.saveNewPrd === 'function') {
          await PA.fb.saveNewPrd(prd);
        }
        PA.persistPrd(prd);
        if (res.quota) {
          PA.setQuotaFromServer(res.quota);
        }
        PA.clearDraft();
        window.location.hash = '#/editor?id=' + encodeURIComponent(prd.id);
      } catch (error) {
        window.clearInterval(intervalId);
        busy = false;
        if (error && error.data && error.data.quota) {
          PA.setQuotaFromServer(error.data.quota);
        }
        main.innerHTML =
          '<div class="app-main">' +
            '<div class="app-wrap app-wrap--narrow">' +
              PA.appTopline({ label: 'KLARIFIKASI', step: 3, meta: 'GAGAL MENYUSUN PRD' }) +
              '<div class="state-panel state-panel--center">' +
                '<span class="mono state-panel__eyebrow">TERJADI KENDALA</span>' +
                '<h1 class="state-panel__title">PRD belum berhasil <em>disusun.</em></h1>' +
                '<p class="state-panel__copy">' + e((error && error.message) || 'Server sedang sibuk, coba lagi sebentar.') + '</p>' +
                '<div class="state-panel__actions">' +
                  '<button class="btn btn--primary" type="button" id="retry-generate">Coba lagi</button>' +
                  '<a class="btn btn--outline" href="#/klarifikasi">Kembali ke pertanyaan</a>' +
                '</div>' +
              '</div>' +
              PA.appFoot() +
            '</div>' +
          '</div>';
        const retryBtn = main.querySelector('#retry-generate');
        if (retryBtn) {
          retryBtn.addEventListener('click', function () {
            startProcessing();
          });
        }
      }
    }

    function commitAnswer(allowEmpty) {
      const value = answerEl ? answerEl.value.trim() : '';
      if (!allowEmpty && !value) {
        showError('Tulis jawaban singkat terlebih dahulu, atau tekan Lewati pertanyaan jika belum yakin.');
        if (answerEl) answerEl.focus();
        return null;
      }
      draft.answers = draft.answers || {};
      draft.skipped = draft.skipped || {};
      draft.answers[question.id] = value;
      if (allowEmpty && !value) draft.skipped[question.id] = true;
      else delete draft.skipped[question.id];
      return value;
    }

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      if (busy) return;
      clearError();
      const value = commitAnswer(false);
      if (value === null) return;

      if (index === total - 1) {
        draft.index = index;
        PA.setDraft(draft);
        startProcessing();
        return;
      }

      draft.index = index + 1;
      PA.setDraft(draft);
      showQuestion(true);
    });

    if (skipBtn) {
      skipBtn.addEventListener('click', function () {
        if (busy) return;
        clearError();
        commitAnswer(true);
        if (index === total - 1) {
          draft.index = index;
          PA.setDraft(draft);
          startProcessing();
          return;
        }
        draft.index = index + 1;
        PA.setDraft(draft);
        showQuestion(true);
      });
    }

    if (prevBtn) {
      prevBtn.addEventListener('click', function () {
        if (busy) return;
        const value = answerEl ? answerEl.value.trim() : '';
        if (value) {
          draft.answers = draft.answers || {};
          draft.answers[question.id] = value;
          draft.skipped = draft.skipped || {};
          delete draft.skipped[question.id];
        }
        draft.index = Math.max(0, index - 1);
        PA.setDraft(draft);
        showQuestion(true);
      });
    }
  };
})();
