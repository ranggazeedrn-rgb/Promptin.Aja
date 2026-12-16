(function () {
  'use strict';

  const PA = window.Promptin;

  /* ---------- Small utilities ---------- */

  PA.escapeHtml = function (value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  };

  PA.uid = function (prefix) {
    return (prefix || 'id') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
  };

  PA.clampInt = function (value, min, max, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.round(n)));
  };

  PA.truncate = function (text, max) {
    const s = String(text || '');
    if (s.length <= max) return s;
    return s.slice(0, Math.max(0, max - 1)).trimEnd() + '…';
  };

  PA.todayKey = function (date) {
    const d = date || new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  };

  PA.formatDate = function (iso) {
    const d = iso ? new Date(iso) : new Date();
    if (Number.isNaN(d.getTime())) return 'Tanggal tidak diketahui';
    try {
      return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(d);
    } catch (error) {
      return d.toLocaleDateString();
    }
  };

  PA.formatDateTime = function (iso) {
    const d = iso ? new Date(iso) : new Date();
    if (Number.isNaN(d.getTime())) return 'Tanggal tidak diketahui';
    try {
      return new Intl.DateTimeFormat('id-ID', {
        day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
      }).format(d);
    } catch (error) {
      return d.toLocaleString();
    }
  };

  PA.formatClock = function (iso) {
    const d = iso ? new Date(iso) : new Date();
    if (Number.isNaN(d.getTime())) return '00.00.00';
    try {
      return new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(d);
    } catch (error) {
      return d.toLocaleTimeString();
    }
  };

  PA.formatRelative = function (iso, now) {
    const d = iso ? new Date(iso) : new Date();
    if (Number.isNaN(d.getTime())) return 'Tanggal tidak diketahui';
    const base = now ? new Date(now) : new Date();
    const diff = Math.max(0, base.getTime() - d.getTime());
    const minutes = Math.floor(diff / 60000);
    if (minutes < 1) return 'baru saja';
    if (minutes < 60) return minutes + ' menit lalu';
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return hours + ' jam lalu';
    const days = Math.floor(hours / 24);
    if (days === 1) return 'kemarin';
    if (days < 7) return days + ' hari lalu';
    return PA.formatDate(iso);
  };

  /* ---------- Default application state ---------- */

  PA.DRAFT_STORAGE_KEY = 'promptin-aja-draft-v1';

  PA.defaultState = function () {
    return {
      version: 1,
      dailyLimit: 5,
      quota: { date: PA.todayKey(), count: 0, limit: 5, remaining: 5, resetAt: '00.00 WIB' },
      prds: [],
      prdsLoaded: false,
      draft: null,
      providers: [],
      logs: [],
      health: { active: true, readyCount: 0, mode: 'unknown' }
    };
  };

  /* ---------- Application state & draft cache ---------- */

  PA.state = PA.defaultState();
  PA.storageOk = true;
  PA.storageWarned = false;

  function sanitizeDraft(raw) {
    if (!raw || typeof raw !== 'object' || typeof raw.idea !== 'string') return null;
    return {
      idea: raw.idea,
      projectType: PA.PROJECT_TYPES[raw.projectType] ? raw.projectType : 'web-crud',
      questions: Array.isArray(raw.questions) ? raw.questions : null,
      answers: (raw.answers && typeof raw.answers === 'object') ? raw.answers : {},
      skipped: (raw.skipped && typeof raw.skipped === 'object') ? raw.skipped : {},
      index: PA.clampInt(raw.index, 0, 7, 0),
      startedAt: raw.startedAt || new Date().toISOString()
    };
  }

  PA.loadState = function () {
    PA.state = PA.defaultState();
    try {
      const rawDraft = window.localStorage.getItem(PA.DRAFT_STORAGE_KEY);
      if (rawDraft) PA.state.draft = sanitizeDraft(JSON.parse(rawDraft));
    } catch (error) {
      PA.storageOk = false;
    }
  };

  PA.saveState = function () {
    try {
      if (PA.state.draft) {
        window.localStorage.setItem(PA.DRAFT_STORAGE_KEY, JSON.stringify(PA.state.draft));
      } else {
        window.localStorage.removeItem(PA.DRAFT_STORAGE_KEY);
      }
      PA.storageOk = true;
      return true;
    } catch (error) {
      PA.storageOk = false;
      return false;
    }
  };

  PA.warnStorageOnce = function () {
    window.setTimeout(function () {
      if (typeof PA.toast === 'function') {
        PA.toast('Penyimpanan browser tidak tersedia.');
      }
    }, 400);
  };

  PA.ensureQuota = function () {
    const today = PA.todayKey();
    if (!PA.state.quota || PA.state.quota.date !== today) {
      PA.state.quota = {
        date: today,
        count: 0,
        limit: PA.state.dailyLimit,
        remaining: PA.state.dailyLimit,
        resetAt: '00.00 WIB'
      };
      return true;
    }
    return false;
  };

  PA.setQuotaFromServer = function (q) {
    if (!q || typeof q !== 'object') return;
    const limit = PA.clampInt(q.limit, 1, 100, PA.state.dailyLimit);
    const used = PA.clampInt(q.used, 0, 100000, 0);
    const remaining = PA.clampInt(q.remaining, 0, 100000, Math.max(0, limit - used));
    PA.state.dailyLimit = limit;
    PA.state.quota = {
      date: String(q.date || PA.todayKey()),
      count: used,
      limit: limit,
      remaining: remaining,
      resetAt: String(q.resetAt || '00.00 WIB')
    };
    const quotaEls = document.querySelectorAll('.app-topline__quota');
    quotaEls.forEach(function (el) {
      el.innerHTML =
        '<span class="mono">KUOTA HARI INI</span>' +
        '<span>' + remaining + ' dari ' + limit + ' tersisa · <em>Reset pukul 00.00</em></span>';
    });
  };

  PA.quotaInfo = function () {
    PA.ensureQuota();
    const limit = PA.state.quota.limit || PA.state.dailyLimit;
    const used = Math.min(PA.state.quota.count || 0, limit);
    const remaining = typeof PA.state.quota.remaining === 'number'
      ? PA.state.quota.remaining
      : Math.max(0, limit - used);
    return {
      used: used,
      rawUsed: PA.state.quota.count || 0,
      limit: limit,
      remaining: remaining,
      resetAt: PA.state.quota.resetAt || '00.00 WIB'
    };
  };

  PA.consumeQuota = function () {
    return PA.quotaInfo();
  };

  /* ---------- Backend API client ---------- */

  PA.apiFetch = async function (path, options) {
    const opts = options || {};
    const headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
    if (opts.auth !== false && PA.fb && typeof PA.fb.getIdToken === 'function') {
      const token = await PA.fb.getIdToken({ allowAnonymous: opts.allowAnonymous !== false });
      if (token) {
        headers.Authorization = 'Bearer ' + token;
      }
    }
    const fetchOpts = {
      method: opts.method || 'GET',
      headers: headers
    };
    if (opts.body !== undefined) {
      fetchOpts.body = typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body);
    }
    const response = await fetch(path, fetchOpts);
    let data = null;
    try {
      data = await response.json();
    } catch (error) {
      data = null;
    }
    if (!response.ok) {
      const err = new Error((data && data.error) || 'Permintaan gagal (' + response.status + ').');
      err.status = response.status;
      err.data = data;
      throw err;
    }
    return data;
  };

  PA.syncHealth = async function () {
    try {
      const data = await PA.apiFetch('/api/health', { auth: false });
      if (data && data.gateway) {
        PA.state.health = data.gateway;
        const pill = document.getElementById('status-pill');
        if (pill) {
          pill.title = data.status || 'Provider AI Aktif';
          pill.setAttribute('data-gateway-active', data.gateway.active ? 'true' : 'false');
        }
      }
    } catch {
      // Keep default indicator if offline
    }
  };

  PA.syncQuota = async function () {
    try {
      const data = await PA.apiFetch('/api/quota');
      if (data && data.quota) {
        PA.setQuotaFromServer(data.quota);
      }
    } catch {
      // Ignore if auth is not ready yet
    }
  };

  PA.syncPrdsFromFirestore = async function () {
    if (!PA.fb || typeof PA.fb.loadPrds !== 'function') return [];
    try {
      const list = await PA.fb.loadPrds();
      if (Array.isArray(list)) {
        PA.state.prds = list;
        PA.state.prdsLoaded = true;
      }
      return PA.state.prds;
    } catch {
      return PA.state.prds;
    }
  };

  /* ---------- Draft helpers ---------- */

  PA.createDraft = function (idea, projectType, questions) {
    return {
      idea: String(idea || '').trim(),
      projectType: PA.PROJECT_TYPES[projectType] ? projectType : 'web-crud',
      questions: Array.isArray(questions) && questions.length ? questions : null,
      answers: {},
      skipped: {},
      index: 0,
      startedAt: new Date().toISOString()
    };
  };

  PA.setDraft = function (draft) {
    PA.state.draft = draft;
    PA.saveState();
  };

  PA.clearDraft = function () {
    PA.state.draft = null;
    PA.saveState();
  };

  /* ---------- PRD lookup / persistence ---------- */

  PA.findPrd = function (id) {
    return PA.state.prds.find(function (prd) { return prd.id === id; }) || null;
  };

  PA.persistPrd = function (prd) {
    const index = PA.state.prds.findIndex(function (item) { return item.id === prd.id; });
    if (index === -1) PA.state.prds.unshift(prd);
    else PA.state.prds[index] = prd;
  };

  /* ---------- Route-scoped timers ---------- */

  PA._routeTimers = [];

  PA.after = function (fn, ms) {
    const id = window.setTimeout(function () {
      const index = PA._routeTimers.indexOf(id);
      if (index !== -1) PA._routeTimers.splice(index, 1);
      fn();
    }, ms);
    PA._routeTimers.push(id);
    return id;
  };

  PA.every = function (fn, ms) {
    const id = window.setInterval(fn, ms);
    PA._routeTimers.push(id);
    return id;
  };

  PA.clearRouteTimers = function () {
    PA._routeTimers.forEach(function (id) {
      window.clearTimeout(id);
      window.clearInterval(id);
    });
    PA._routeTimers = [];
  };

  /* ---------- Shared UI feedback ---------- */

  let toastTimer = null;
  PA.toast = function (message) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      el.classList.remove('is-visible');
    }, 3200);
  };

  PA.copyText = function (text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      return navigator.clipboard.writeText(text).catch(function () {
        return fallbackCopy(text);
      });
    }
    return fallbackCopy(text);
  };

  function fallbackCopy(text) {
    return new Promise(function (resolve, reject) {
      try {
        const area = document.createElement('textarea');
        area.value = text;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.top = '0';
        area.style.left = '-9999px';
        document.body.appendChild(area);
        area.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(area);
        if (ok) resolve();
        else reject(new Error('copy-failed'));
      } catch (error) {
        reject(error);
      }
    });
  }

  PA.downloadFile = function (filename, content) {
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  };

  /* ---------- Dialog ---------- */

  PA.closeDialog = function () {
    const dlg = document.getElementById('app-dialog');
    if (dlg && dlg.open) dlg.close();
  };

  PA.setDialog = function (html, options) {
    const dlg = document.getElementById('app-dialog');
    if (!dlg) return null;
    const opts = options || {};
    dlg.classList.toggle('dialog--narrow', Boolean(opts.narrow));
    dlg.innerHTML = html;
    if (typeof dlg.showModal === 'function') {
      if (!dlg.open) {
        try { dlg.showModal(); } catch (error) { dlg.setAttribute('open', ''); }
      }
    } else {
      dlg.setAttribute('open', '');
    }
    dlg.onclick = function (event) {
      if (event.target === dlg) {
        PA.closeDialog();
        return;
      }
      if (event.target.closest('[data-dialog-close]')) {
        PA.closeDialog();
        return;
      }
      if (typeof opts.onClick === 'function') opts.onClick(event);
    };
    return dlg;
  };

  PA.dialogShell = function (config) {
    const cfg = config || {};
    return (
      '<div class="dialog__panel">' +
        '<div class="dialog__head">' +
          '<div>' +
            '<p class="mono dialog__eyebrow">' + PA.escapeHtml(cfg.eyebrow || 'PROMPTIN.AJA') + '</p>' +
            '<h2 class="dialog__title" id="dialog-title">' + PA.escapeHtml(cfg.title || '') + '</h2>' +
          '</div>' +
          '<button class="dialog__close" type="button" data-dialog-close>Tutup</button>' +
        '</div>' +
        (cfg.body || '') +
        (cfg.foot ? '<div class="dialog__foot">' + cfg.foot + '</div>' : '') +
      '</div>'
    );
  };

  /* ---------- Reveal on scroll ---------- */

  let revealObserver = null;

  PA.initReveal = function (root, options) {
    const scope = root || document;
    const opts = options || {};
    const items = Array.prototype.slice.call(scope.querySelectorAll('[data-reveal], .line-draw'));

    if (opts.instant) {
      document.documentElement.classList.add('reveal-instant');
      items.forEach(function (el) { el.classList.add('is-visible'); });
      window.requestAnimationFrame(function () {
        window.requestAnimationFrame(function () {
          document.documentElement.classList.remove('reveal-instant');
        });
      });
      return;
    }

    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !('IntersectionObserver' in window)) {
      items.forEach(function (el) { el.classList.add('is-visible'); });
      return;
    }

    if (revealObserver) revealObserver.disconnect();
    revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          revealObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.02, rootMargin: '0px 0px -2% 0px' });

    items.forEach(function (el) {
      if (!el.classList.contains('is-visible')) revealObserver.observe(el);
    });

    // Fallback: reveal elements that are already near viewport after short delay
    window.setTimeout(function () {
      const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
      items.forEach(function (el) {
        if (!el.classList.contains('is-visible')) {
          const rect = el.getBoundingClientRect();
          if (rect.top < viewportHeight * 1.1 && rect.bottom > -viewportHeight * 0.1) {
            el.classList.add('is-visible');
            revealObserver.unobserve(el);
          }
        }
      });
    }, 800);
  };

  PA.bindAccordions = function (main) {
    const triggers = (main || document).querySelectorAll('.accordion__trigger');
    triggers.forEach(function (trigger) {
      trigger.addEventListener('click', function () {
        const item = trigger.closest('.accordion__item');
        const accordion = trigger.closest('.accordion');
        if (!item || !accordion) return;
        const willOpen = !item.classList.contains('is-open');
        accordion.querySelectorAll('.accordion__item').forEach(function (other) {
          const otherTrigger = other.querySelector('.accordion__trigger');
          const otherPanel = other.querySelector('.accordion__panel');
          if (other === item) return;
          other.classList.remove('is-open');
          if (otherTrigger) otherTrigger.setAttribute('aria-expanded', 'false');
          if (otherPanel) {
            otherPanel.setAttribute('inert', '');
            otherPanel.setAttribute('aria-hidden', 'true');
          }
        });
        item.classList.toggle('is-open', willOpen);
        trigger.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        const panel = item.querySelector('.accordion__panel');
        if (panel) {
          if (willOpen) {
            panel.removeAttribute('inert');
            panel.removeAttribute('aria-hidden');
          } else {
            panel.setAttribute('inert', '');
            panel.setAttribute('aria-hidden', 'true');
          }
        }
      });
    });
  };

  PA.setDocumentTitle = function (title) {
    document.title = title ? title + ' · Promptin.Aja' : 'Promptin.Aja · Tulis ide, jadi PRD';
  };

  PA.renderStatusPill = function (isMobile) {
    const label = isMobile ? 'AI AKTIF' : 'Provider AI Aktif';
    return (
      '<span class="status-pill__dot" aria-hidden="true"></span>' +
      '<span class="status-pill__label">' + label + '</span>'
    );
  };

  /* ---------- Shared app shell pieces ---------- */

  PA.appTopline = function (options) {
    const opts = options || {};
    const quota = PA.quotaInfo();
    let steps = '';
    let meta = opts.meta || '';
    if (opts.step) {
      const total = 3;
      steps = '<span class="steps" aria-hidden="true">' +
        [1, 2, 3].map(function (n) {
          const cls = n < opts.step ? 'is-done' : (n === opts.step ? 'is-current' : '');
          return '<span class="' + cls + '"></span>';
        }).join('') +
        '</span>';
      meta = 'Tahap ' + opts.step + ' dari ' + total + (meta ? ' · ' + meta : '');
    }
    return (
      '<div class="app-topline">' +
        '<div class="app-topline__left">' +
          '<span class="mono">' + PA.escapeHtml(opts.label || 'PROMPTIN.AJA') + '</span>' +
          steps +
          (meta ? '<span class="app-topline__meta">' + PA.escapeHtml(meta) + '</span>' : '') +
        '</div>' +
        '<div class="app-topline__quota">' +
          '<span class="mono">KUOTA HARI INI</span>' +
          '<span>' + quota.remaining + ' dari ' + quota.limit + ' tersisa · <em>Reset pukul 00.00</em></span>' +
        '</div>' +
      '</div>'
    );
  };

  PA.appFoot = function () {
    return (
      '<footer class="app-foot">' +
        '<span>PROMPTIN.AJA · PROVIDER AI AKTIF</span>' +
        '<div class="app-foot__links">' +
          '<a href="#/cara-kerja">Cara Kerja</a>' +
          '<a href="#/template">Template</a>' +
          '<a href="#/faq">Tanya Jawab</a>' +
          '<a href="#/buat">Buat PRD</a>' +
          '<a href="#/riwayat">Riwayat</a>' +
          '<a href="#/admin">Admin</a>' +
        '</div>' +
      '</footer>'
    );
  };

  PA.latestMenuClose = null;
})();
