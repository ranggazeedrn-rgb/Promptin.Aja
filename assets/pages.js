(function () {
  'use strict';

  const PA = window.Promptin;

  function e(value) { return PA.escapeHtml(value); }

  function getTaskPrd(ctx) {
    const query = ctx && ctx.query;
    if (query && query.get('sample') === '1') return PA.getSamplePrd();
    const id = query ? query.get('id') : '';
    return id ? PA.findPrd(id) : null;
  }

  /* =========================================================
     Task Prompt
     ========================================================= */

  function getTaskChecklistKey(prdId) {
    return 'task-checklist-' + (prdId || 'sample');
  }

  function loadTaskChecklist(prdId) {
    try {
      const raw = window.localStorage.getItem(getTaskChecklistKey(prdId));
      if (raw) return JSON.parse(raw);
    } catch (error) {}
    return {};
  }

  function saveTaskChecklist(prdId, checklist) {
    try {
      window.localStorage.setItem(getTaskChecklistKey(prdId), JSON.stringify(checklist));
    } catch (error) {}
  }

  function isTaskDone(prdId, taskNum) {
    const checklist = loadTaskChecklist(prdId);
    return Boolean(checklist[taskNum]);
  }

  function setTaskDone(prdId, taskNum, done) {
    const checklist = loadTaskChecklist(prdId);
    checklist[taskNum] = done;
    saveTaskChecklist(prdId, checklist);
  }

  const tasksCache = new Map();
  const tasksLoading = new Set();
  const tasksError = new Map();

  function tasksCacheKey(prd) {
    return (prd.id || 'sample') + ':v' + (prd.currentVersion || 1);
  }

  PA.renderTaskPrompt = function (ctx) {
    const prd = getTaskPrd(ctx);
    if (!prd) {
      const latest = PA.state.prds.slice().sort(function (a, b) {
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      })[0];
      return (
        '<div class="app-main">' +
          '<div class="app-wrap app-wrap--narrow">' +
            PA.appTopline({ label: 'TASK PROMPT', meta: 'BELUM ADA SUMBER' }) +
            '<div class="state-panel state-panel--center">' +
              '<span class="mono state-panel__eyebrow">TASK PROMPT</span>' +
              '<h1 class="state-panel__title">Buka task prompt dari <em>Editor PRD.</em></h1>' +
              '<p class="state-panel__copy">Task prompt disusun dari satu PRD. Pilih PRD yang sudah ada, mulai dari ide baru, atau coba contoh task prompt untuk melihat langkah-langkahnya.</p>' +
              '<div class="state-panel__actions">' +
                (latest
                  ? '<a class="btn btn--primary" href="#/editor?id=' + encodeURIComponent(latest.id) + '">Buka PRD terbaru <span aria-hidden="true">→</span></a><a class="btn btn--outline" href="#/riwayat">Lihat Riwayat</a>'
                  : '<a class="btn btn--primary" href="#/buat">Mulai Buat PRD <span aria-hidden="true">→</span></a>') +
                '<a class="btn btn--outline" href="#/task-prompt?sample=1">Coba contoh task prompt</a>' +
              '</div>' +
            '</div>' +
            PA.appFoot() +
          '</div>' +
        '</div>'
      );
    }

    const type = PA.PROJECT_TYPES[prd.projectType] || PA.PROJECT_TYPES['web-crud'];
    const editorHref = prd.sample ? '#/editor?sample=1' : '#/editor?id=' + encodeURIComponent(prd.id);
    const prdId = prd.sample ? 'sample' : prd.id;
    const key = tasksCacheKey(prd);

    if (!prd.sample && !tasksCache.has(key)) {
      const errMsg = tasksError.get(key);
      if (errMsg) {
        return (
          '<div class="app-main">' +
            '<div class="app-wrap app-wrap--narrow">' +
              PA.appTopline({ label: 'TASK PROMPT', meta: type.label + ' · GAGAL MEMUAT' }) +
              '<div class="state-panel state-panel--center">' +
                '<span class="mono state-panel__eyebrow">TASK PROMPT</span>' +
                '<h1 class="state-panel__title">Task prompt belum berhasil <em>disusun.</em></h1>' +
                '<p class="state-panel__copy">' + e(errMsg) + '</p>' +
                '<div class="state-panel__actions">' +
                  '<button class="btn btn--primary" type="button" id="retry-tasks">Coba lagi</button>' +
                  '<a class="btn btn--outline" href="' + editorHref + '">Kembali ke Editor</a>' +
                '</div>' +
              '</div>' +
              PA.appFoot() +
            '</div>' +
          '</div>'
        );
      }

      return (
        '<div class="app-main">' +
          '<div class="app-wrap app-wrap--narrow">' +
            PA.appTopline({ label: 'TASK PROMPT', meta: type.label + ' · MENYUSUN TASK' }) +
            '<div class="q-stage">' +
              '<div class="processing" role="status" aria-live="polite">' +
                '<div class="processing__top">' +
                  '<span class="processing__status"><span class="loading-dots" aria-hidden="true"><span></span><span></span><span></span></span><span class="mono">MEMECAH PRD</span></span>' +
                  '<span class="mono">' + e(type.label) + '</span>' +
                '</div>' +
                '<h1 class="processing__title">Menyusun urutan <em>task prompt.</em></h1>' +
                '<p class="processing__copy">Memecah "' + e(prd.title) + '" menjadi langkah kerja kecil yang siap disalin satu per satu ke AI coding tool.</p>' +
              '</div>' +
            '</div>' +
            PA.appFoot() +
          '</div>' +
        '</div>'
      );
    }

    const tasks = prd.sample ? PA.buildTaskPrompts(prd) : tasksCache.get(key);
    const doneCount = tasks.filter(function (t) { return isTaskDone(prdId, t.n); }).length;

    const cards = tasks.map(function (task) {
      const done = isTaskDone(prdId, task.n);
      return (
        '<li class="task-card' + (done ? ' is-done' : '') + '" data-task="' + task.n + '">' +
          '<span class="task-card__num" aria-hidden="true">' + task.num + '</span>' +
          '<div class="task-card__body">' +
            '<div class="task-card__meta">' +
              '<span class="mono">URUTAN ' + task.n + ' DARI ' + tasks.length + '</span>' +
              '<span class="mono task-card__tag">' + e(task.tag) + '</span>' +
            '</div>' +
            '<h2 class="task-card__title">' + e(task.title) + '</h2>' +
            '<p class="task-card__text">' + e(task.text) + '</p>' +
          '</div>' +
          '<div class="task-card__actions">' +
            '<button class="btn btn--outline btn--xs task-card__copy" type="button" data-copy-task="' + task.n + '" aria-label="Salin Task ' + task.num + ': ' + e(task.title) + '">Salin</button>' +
            '<label class="task-checkbox" title="Tandai selesai">' +
              '<input type="checkbox" class="sr-only" data-task-check="' + task.n + '"' + (done ? ' checked' : '') + ' aria-label="Tandai Task ' + task.num + ' sebagai selesai">' +
              '<span class="task-checkbox__box" aria-hidden="true"></span>' +
              '<span class="task-checkbox__label">Selesai</span>' +
            '</label>' +
          '</div>' +
        '</li>'
      );
    }).join('');

    return (
      '<div class="app-main">' +
        '<div class="app-wrap">' +
          PA.appTopline({ label: 'TASK PROMPT', meta: type.label + ' · ' + tasks.length + ' TASK BERURUTAN' }) +
          '<header class="page-head">' +
            '<span class="mono eyebrow">TASK PROMPT</span>' +
            '<h1 class="page-title">Langkah kecil berurutan, <em>satu per satu.</em></h1>' +
            '<p class="page-lede">Salin setiap task ke AI coding tool secara berurutan. Periksa hasil tiap task sebelum lanjut, dan jangan menggabungkan beberapa task dalam satu permintaan.</p>' +
          '</header>' +
          '<div class="editor-notices">' +
            '<div class="notice">' +
              '<span class="notice__mark" aria-hidden="true"></span>' +
              '<div>Urutan task di bawah disusun AI dari PRD dan jawabanmu. Kamu bisa menyalin tiap task satu per satu dan menandai progres pengerjaan.</div>' +
            '</div>' +
          '</div>' +
          '<div class="task-toolbar">' +
            '<div class="task-source">' +
              '<span class="mono">SUMBER</span>' +
              '<strong>' + e(prd.title) + '</strong>' +
              '<span>· Versi ' + prd.currentVersion + '</span>' +
              (prd.sample ? '<span class="tag tag--indigo">Contoh</span>' : '') +
            '</div>' +
            '<div class="task-toolbar__actions">' +
              '<button class="btn btn--primary btn--sm" type="button" id="copy-all-tasks">Salin semua</button>' +
              '<a class="btn btn--outline btn--sm" href="' + editorHref + '">Kembali ke Editor</a>' +
            '</div>' +
          '</div>' +
          '<div class="task-progress" role="progressbar" aria-valuemin="0" aria-valuemax="' + tasks.length + '" aria-valuenow="' + doneCount + '" aria-label="Kemajuan task">' +
            '<span class="task-progress__label"><span class="mono">KEMAJUAN</span> <strong>' + doneCount + ' dari ' + tasks.length + '</strong> task selesai</span>' +
            '<div class="task-progress__bar"><span class="task-progress__fill" style="width:' + Math.round((doneCount / tasks.length) * 100) + '%"></span></div>' +
          '</div>' +
          '<ol class="task-list">' + cards + '</ol>' +
          '<p class="task-note">Tip: tempel satu task per percakapan. Setelah AI coding selesai, minta ringkasan berkas yang diubah dan hasil pengujian sebelum memberi task berikutnya.</p>' +
          PA.appFoot() +
        '</div>' +
      '</div>'
    );
  };

  function refreshTaskView(main, ctx) {
    if (!main.isConnected) return;
    main.innerHTML = PA.renderTaskPrompt(ctx);
    PA.bindTaskPrompt(main, ctx);
    PA.initReveal(main, { instant: true });
  }

  function fetchTasksForPrd(prd, main, ctx) {
    const key = tasksCacheKey(prd);
    if (tasksLoading.has(key)) return;
    tasksLoading.add(key);
    tasksError.delete(key);

    PA.apiFetch('/api/prd/tasks', {
      method: 'POST',
      body: {
        title: prd.title,
        projectType: prd.projectType,
        sections: prd.sections
      }
    })
      .then(function (res) {
        if (res && Array.isArray(res.tasks) && res.tasks.length) {
          tasksCache.set(key, res.tasks);
        } else {
          tasksError.set(key, 'Server sedang sibuk, coba lagi sebentar.');
        }
      })
      .catch(function (error) {
        tasksError.set(key, (error && error.message) || 'Server sedang sibuk, coba lagi sebentar.');
      })
      .finally(function () {
        tasksLoading.delete(key);
        refreshTaskView(main, ctx);
      });
  }

  PA.bindTaskPrompt = function (main, ctx) {
    const queryId = ctx && ctx.query ? ctx.query.get('id') : '';
    const isSample = ctx && ctx.query && ctx.query.get('sample') === '1';
    const prd = getTaskPrd(ctx);

    if (!isSample && queryId && !prd && PA.fb && typeof PA.fb.loadPrdById === 'function') {
      PA.fb.loadPrdById(queryId).then(function (loaded) {
        if (!loaded) return;
        PA.persistPrd(loaded);
        refreshTaskView(main, ctx);
      }).catch(function () {});
      return;
    }

    if (!prd) return;

    if (!prd.sample) {
      const key = tasksCacheKey(prd);
      if (!tasksCache.has(key)) {
        const retryBtn = main.querySelector('#retry-tasks');
        if (retryBtn) {
          retryBtn.addEventListener('click', function () {
            tasksError.delete(key);
            refreshTaskView(main, ctx);
            fetchTasksForPrd(prd, main, ctx);
          });
          return;
        }
        fetchTasksForPrd(prd, main, ctx);
        return;
      }
    }

    const tasks = prd.sample ? PA.buildTaskPrompts(prd) : tasksCache.get(tasksCacheKey(prd));
    const prdId = prd.sample ? 'sample' : prd.id;

    function markCopied(button, copiedLabel, originalLabel, originalAria) {
      button.textContent = copiedLabel;
      button.classList.add('is-copied');
      if (originalAria) button.setAttribute('aria-label', 'Tersalin ke papan klip');
      PA.after(function () {
        if (!button.isConnected) return;
        button.textContent = originalLabel;
        button.classList.remove('is-copied');
        if (originalAria) button.setAttribute('aria-label', originalAria);
      }, 2300);
    }

    main.querySelectorAll('[data-copy-task]').forEach(function (button) {
      button.addEventListener('click', function () {
        const n = Number(button.getAttribute('data-copy-task'));
        const task = tasks.find(function (item) { return item.n === n; });
        if (!task) return;
        PA.copyText(task.text).then(function () {
          markCopied(button, 'Tersalin', 'Salin', 'Salin Task ' + task.num + ': ' + task.title);
          PA.toast('Task ' + task.num + ' disalin. Tempel ke AI coding tool.');
        }).catch(function () {
          PA.toast('Gagal menyalin otomatis. Pilih teks task lalu salin manual.');
        });
      });
    });

    const copyAll = main.querySelector('#copy-all-tasks');
    if (copyAll) {
      copyAll.addEventListener('click', function () {
        const combined = tasks.map(function (task) {
          return 'TASK ' + task.num + ' DARI ' + tasks.length + ': ' + task.title + '\n\n' + task.text;
        }).join('\n\n========================================\n\n');
        PA.copyText(combined).then(function () {
          markCopied(copyAll, 'Semua tersalin', 'Salin semua', null);
          PA.toast(tasks.length + ' task prompt disalin berurutan.');
        }).catch(function () {
          PA.toast('Gagal menyalin otomatis. Salin task satu per satu secara manual.');
        });
      });
    }

    main.querySelectorAll('[data-task-check]').forEach(function (checkbox) {
      checkbox.addEventListener('change', function () {
        const taskNum = Number(checkbox.getAttribute('data-task-check'));
        const done = checkbox.checked;
        setTaskDone(prdId, taskNum, done);
        const card = checkbox.closest('.task-card');
        if (card) {
          card.classList.toggle('is-done', done);
        }
        const progressFill = main.querySelector('.task-progress__fill');
        const progressLabel = main.querySelector('.task-progress__label strong');
        if (progressFill && progressLabel) {
          const currentDone = tasks.filter(function (t) { return isTaskDone(prdId, t.n); }).length;
          progressFill.style.width = Math.round((currentDone / tasks.length) * 100) + '%';
          progressLabel.textContent = currentDone + ' dari ' + tasks.length;
        }
        if (done) {
          PA.toast('Task ' + taskNum + ' ditandai selesai. Lanjut ke task berikutnya!');
        }
      });
    });
  };

  /* =========================================================
     Riwayat
     ========================================================= */

  PA.renderRiwayat = function () {
    const quota = PA.quotaInfo();
    const prds = PA.state.prds.slice().sort(function (a, b) {
      return new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime();
    });

    const cards = prds.map(function (prd, index) {
      const type = PA.PROJECT_TYPES[prd.projectType] || PA.PROJECT_TYPES['web-crud'];
      const versionCount = Math.max(Number(prd.currentVersion) || 1, Array.isArray(prd.versions) ? prd.versions.length : 1);
      return (
        '<a class="history-card tone-' + type.tone + '" href="#/editor?id=' + encodeURIComponent(prd.id) + '" data-reveal style="--reveal-delay:' + (index % 2) * 70 + 'ms">' +
          '<div class="history-card__media">' +
            '<div class="history-card__bg" aria-hidden="true"></div>' +
            '<div class="history-card__ring" aria-hidden="true"></div>' +
            '<span class="mono history-card__tag">' + e(type.category) + '</span>' +
            '<span class="history-card__word" aria-hidden="true">' + e(type.word) + '</span>' +
            '<span class="history-card__pill" aria-hidden="true">Buka</span>' +
          '</div>' +
          '<span class="history-card__line line-draw" aria-hidden="true"></span>' +
          '<div class="history-card__meta">' +
            '<span class="mono">' + e(type.label) + '</span>' +
            '<span class="mono">' + versionCount + ' VERSI TERSIMPAN</span>' +
          '</div>' +
          '<h2 class="history-card__title">' + e(prd.title) + '</h2>' +
          '<p class="history-card__updated">Terakhir diubah ' + PA.formatRelative(prd.updatedAt) + ' · Versi ' + prd.currentVersion + '</p>' +
        '</a>'
      );
    }).join('');

    const empty = (
      '<div class="riwayat-empty">' +
        '<div class="state-panel state-panel--center">' +
          '<span class="mono state-panel__eyebrow">BELUM ADA RIWAYAT</span>' +
          '<h2 class="state-panel__title">Mulai dari satu ide, lalu <em>kembali ke sini.</em></h2>' +
          '<p class="state-panel__copy">Setiap PRD yang selesai dibuat akan tersimpan di Firestore untuk sesi anonim perangkat ini bersama versi terbarunya.</p>' +
          '<div class="state-panel__actions">' +
            '<a class="btn btn--primary" href="#/buat">Buat PRD pertama <span aria-hidden="true">→</span></a>' +
            '<a class="btn btn--outline" href="#/editor?sample=1">Lihat contoh PRD</a>' +
          '</div>' +
        '</div>' +
      '</div>'
    );

    return (
      '<div class="app-main">' +
        '<div class="app-wrap">' +
          PA.appTopline({ label: 'RIWAYAT', meta: prds.length + ' PRD TERSIMPAN' }) +
          '<div class="riwayat-head">' +
            '<div class="riwayat-head__copy">' +
              '<span class="mono eyebrow">RIWAYAT PRD</span>' +
              '<h1 class="page-title">PRD yang pernah <em>kamu buat.</em></h1>' +
              '<p class="page-lede">Semua PRD di halaman ini tersimpan aman di Firestore untuk sesi perangkat ini. Buka untuk melanjutkan edit, melihat versi lama, mengekspor, atau membuat task prompt.</p>' +
              '<p class="mono riwayat-count">' + prds.length + ' PRD TERSIMPAN · KUOTA ' + quota.remaining + ' DARI ' + quota.limit + ' TERSISA HARI INI · <em>Reset pukul 00.00</em></p>' +
            '</div>' +
            '<div class="riwayat-head__actions">' +
              '<a class="btn btn--primary" href="#/buat">Buat PRD baru</a>' +
              '<a class="btn btn--outline" href="#/editor?sample=1">Lihat contoh</a>' +
            '</div>' +
          '</div>' +
          (prds.length ? '<div class="riwayat-grid">' + cards + '</div>' : empty) +
          PA.appFoot() +
        '</div>' +
      '</div>'
    );
  };

  PA.bindRiwayat = function (main) {
    if (!PA.state.prdsLoaded && typeof PA.syncPrdsFromFirestore === 'function') {
      PA.syncPrdsFromFirestore().then(function () {
        if (!main.isConnected) return;
        main.innerHTML = PA.renderRiwayat();
        PA.initReveal(main, { instant: true });
      }).catch(function () {});
    }
  };
})();
