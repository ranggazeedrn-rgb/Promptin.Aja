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

  /* ---------- Default sample admin data ---------- */

  PA.makeDefaultProviders = function () {
    const now = Date.now();
    const day = 86400000;
    return [
      {
        id: 'prov-gemini',
        name: 'Gemini 2.5 Flash',
        baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
        model: 'gemini-2.5-flash',
        keyMask: '...7f2a',
        isActive: true,
        dailyLimit: 200,
        usedToday: 184,
        addedAt: new Date(now - day * 12).toISOString()
      },
      {
        id: 'prov-groq',
        name: 'Groq Llama 3.3 70B',
        baseUrl: 'https://api.groq.com/openai/v1',
        model: 'llama-3.3-70b-versatile',
        keyMask: '...c41d',
        isActive: true,
        dailyLimit: 1000,
        usedToday: 1000,
        addedAt: new Date(now - day * 8).toISOString()
      },
      {
        id: 'prov-openrouter',
        name: 'OpenRouter Qwen',
        baseUrl: 'https://openrouter.ai/api/v1',
        model: 'qwen/qwen-2.5-72b-instruct:free',
        keyMask: '...9b07',
        isActive: false,
        dailyLimit: 50,
        usedToday: 0,
        addedAt: new Date(now - day * 3).toISOString()
      }
    ];
  };

  PA.makeDefaultLogs = function () {
    const now = Date.now();
    const rows = [
      { minutesAgo: 6, providerId: 'prov-gemini', providerName: 'Gemini 2.5 Flash', kind: 'generate', statusCode: 200, latencyMs: 1840, tokens: 2150 },
      { minutesAgo: 9, providerId: 'prov-groq', providerName: 'Groq Llama 3.3 70B', kind: 'generate', statusCode: 429, latencyMs: 230, tokens: 0 },
      { minutesAgo: 9, providerId: 'prov-gemini', providerName: 'Gemini 2.5 Flash', kind: 'generate', statusCode: 200, latencyMs: 2010, tokens: 1980 },
      { minutesAgo: 14, providerId: 'prov-groq', providerName: 'Groq Llama 3.3 70B', kind: 'generate', statusCode: 200, latencyMs: 1120, tokens: 1740 },
      { minutesAgo: 22, providerId: 'prov-openrouter', providerName: 'OpenRouter Qwen', kind: 'generate', statusCode: 503, latencyMs: 3480, tokens: 0 },
      { minutesAgo: 22, providerId: 'prov-gemini', providerName: 'Gemini 2.5 Flash', kind: 'generate', statusCode: 200, latencyMs: 1930, tokens: 2260 },
      { minutesAgo: 37, providerId: 'prov-gemini', providerName: 'Gemini 2.5 Flash', kind: 'generate', statusCode: 200, latencyMs: 1750, tokens: 2090 },
      { minutesAgo: 51, providerId: 'prov-groq', providerName: 'Groq Llama 3.3 70B', kind: 'generate', statusCode: 429, latencyMs: 210, tokens: 0 }
    ];
    return rows.map(function (row, index) {
      return {
        id: 'log-contoh-' + (index + 1),
        createdAt: new Date(now - row.minutesAgo * 60000).toISOString(),
        providerId: row.providerId,
        providerName: row.providerName,
        kind: row.kind,
        statusCode: row.statusCode,
        latencyMs: row.latencyMs,
        tokens: row.tokens
      };
    });
  };

  PA.defaultState = function () {
    return {
      version: 1,
      dailyLimit: 5,
      quota: { date: PA.todayKey(), count: 0 },
      prds: [],
      draft: null,
      providers: PA.makeDefaultProviders(),
      logs: PA.makeDefaultLogs()
    };
  };

  /* ---------- Persisted preview state ---------- */

  PA.state = null;
  PA.storageOk = true;
  PA.storageWarned = false;

  function sanitizeLoadedState(loaded) {
    const base = PA.defaultState();
    const s = base;

    if (!loaded || typeof loaded !== 'object') return s;

    s.dailyLimit = PA.clampInt(loaded.dailyLimit, 1, 20, base.dailyLimit);
    s.quota = (loaded.quota && typeof loaded.quota === 'object') ? {
      date: String(loaded.quota.date || PA.todayKey()),
      count: PA.clampInt(loaded.quota.count, 0, 100000, 0)
    } : base.quota;

    s.prds = Array.isArray(loaded.prds) ? loaded.prds.filter(function (prd) {
      return prd && typeof prd === 'object' && typeof prd.id === 'string' && Array.isArray(prd.sections) && prd.sections.length > 0;
    }).map(function (prd) {
      const versions = Array.isArray(prd.versions) && prd.versions.length
        ? prd.versions.filter(function (v) { return v && Number.isFinite(Number(v.n)) && Array.isArray(v.sections); })
        : [];
      if (!versions.length) {
        versions.push({
          n: Number(prd.currentVersion) || 1,
          label: 'Versi ' + (Number(prd.currentVersion) || 1),
          note: 'PRD pertama dari ide dan klarifikasi',
          createdAt: prd.createdAt || new Date().toISOString(),
          sections: prd.sections
        });
      }
      if (!Array.isArray(prd.sections) || !prd.sections.length) {
        prd.sections = versions[versions.length - 1].sections;
      }
      if (!prd.answers || typeof prd.answers !== 'object') prd.answers = {};
      prd.projectType = PA.PROJECT_TYPES[prd.projectType] ? prd.projectType : 'web-crud';
      prd.currentVersion = Number(prd.currentVersion) || versions[versions.length - 1].n || 1;
      prd.versions = versions;
      prd.createdAt = prd.createdAt || new Date().toISOString();
      prd.updatedAt = prd.updatedAt || prd.createdAt;
      return prd;
    }) : [];

    s.draft = (loaded.draft && typeof loaded.draft === 'object' && typeof loaded.draft.idea === 'string') ? {
      idea: loaded.draft.idea,
      projectType: PA.PROJECT_TYPES[loaded.draft.projectType] ? loaded.draft.projectType : 'web-crud',
      answers: (loaded.draft.answers && typeof loaded.draft.answers === 'object') ? loaded.draft.answers : {},
      skipped: (loaded.draft.skipped && typeof loaded.draft.skipped === 'object') ? loaded.draft.skipped : {},
      index: PA.clampInt(loaded.draft.index, 0, 5, 0),
      startedAt: loaded.draft.startedAt || new Date().toISOString()
    } : null;

    s.providers = Array.isArray(loaded.providers) ? loaded.providers.filter(function (p) {
      return p && typeof p === 'object' && typeof p.id === 'string' && typeof p.name === 'string';
    }).map(function (p) {
      return {
        id: p.id,
        name: String(p.name),
        baseUrl: String(p.baseUrl || ''),
        model: String(p.model || ''),
        keyMask: /^\.\.\.[^\s]{2,8}$/.test(String(p.keyMask || '')) ? String(p.keyMask) : '...',
        isActive: Boolean(p.isActive),
        dailyLimit: PA.clampInt(p.dailyLimit, 1, 100000, 100),
        usedToday: PA.clampInt(p.usedToday, 0, 100000, 0),
        addedAt: p.addedAt || new Date().toISOString()
      };
    }) : base.providers;

    s.logs = Array.isArray(loaded.logs) ? loaded.logs.filter(function (l) {
      return l && typeof l === 'object' && typeof l.createdAt === 'string';
    }).slice(0, 80) : base.logs;

    return s;
  }

  PA.loadState = function () {
    let loaded = null;
    try {
      const raw = window.localStorage.getItem(PA.STORAGE_KEY);
      if (raw) loaded = JSON.parse(raw);
    } catch (error) {
      PA.storageOk = false;
      loaded = null;
    }
    PA.state = sanitizeLoadedState(loaded);
    PA.ensureQuota(false);
    if (!loaded || !PA.storageOk) PA.saveState();
  };

  PA.saveState = function () {
    try {
      window.localStorage.setItem(PA.STORAGE_KEY, JSON.stringify(PA.state));
      PA.storageOk = true;
      return true;
    } catch (error) {
      PA.storageOk = false;
      if (!PA.storageWarned) {
        PA.storageWarned = true;
        PA.warnStorageOnce();
      }
      return false;
    }
  };

  PA.warnStorageOnce = function () {
    window.setTimeout(function () {
      if (typeof PA.toast === 'function') {
        PA.toast('Penyimpanan browser tidak tersedia. Data hanya bertahan selama tab ini terbuka.');
      }
    }, 400);
  };

  PA.ensureQuota = function (persist) {
    const today = PA.todayKey();
    if (!PA.state.quota || PA.state.quota.date !== today) {
      PA.state.quota = { date: today, count: 0 };
      if (persist !== false) PA.saveState();
      return true;
    }
    return false;
  };

  PA.quotaInfo = function () {
    PA.ensureQuota(true);
    const limit = PA.state.dailyLimit;
    const used = Math.min(PA.state.quota.count, limit);
    return {
      used: used,
      rawUsed: PA.state.quota.count,
      limit: limit,
      remaining: Math.max(0, limit - PA.state.quota.count)
    };
  };

  PA.consumeQuota = function () {
    PA.ensureQuota(true);
    PA.state.quota.count += 1;
    PA.saveState();
    return PA.quotaInfo();
  };

  /* ---------- Draft helpers ---------- */

  PA.createDraft = function (idea, projectType) {
    return {
      idea: String(idea || '').trim(),
      projectType: PA.PROJECT_TYPES[projectType] ? projectType : 'web-crud',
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
    PA.saveState();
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
      '<span class="status-pill" title="Provider AI aktif">' +
        '<span class="status-pill__dot" aria-hidden="true"></span>' +
        '<span class="status-pill__label">' + label + '</span>' +
      '</span>'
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
