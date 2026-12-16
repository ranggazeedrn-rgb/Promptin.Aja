(function () {
  'use strict';

  const PA = window.Promptin;

  const LANDING_ANCHORS = ['cara-kerja', 'template', 'tanya-jawab', 'contoh', 'beranda'];

  const APP_NAV = [
    { key: 'buat', label: 'Buat PRD', href: '#/buat' },
    { key: 'riwayat', label: 'Riwayat', href: '#/riwayat' },
    { key: 'admin', label: 'Admin', href: '#/admin' }
  ];

  const LANDING_NAV = [
    { label: 'Cara Kerja', href: '#cara-kerja' },
    { label: 'Template', href: '#template' },
    { label: 'Tanya Jawab', href: '#tanya-jawab' }
  ];

  let currentKey = null;
  let menuOpen = false;

  function mainEl() {
    return document.getElementById('konten');
  }

  function toggleEl() {
    return document.getElementById('menu-toggle');
  }

  function menuEl() {
    return document.getElementById('mobile-menu');
  }

  /* ---------- Routing ---------- */

  function parseRoute() {
    const raw = window.location.hash || '';
    if (!raw || raw === '#/' || raw === '#') {
      return { type: 'landing', path: '/', search: '', query: new URLSearchParams(''), key: 'landing', page: 'landing' };
    }
    if (raw.charAt(0) === '#' && raw.charAt(1) !== '/') {
      const id = raw.slice(1);
      if (LANDING_ANCHORS.indexOf(id) !== -1) {
        return { type: 'anchor', id: id, key: 'landing', page: 'landing' };
      }
      return { type: 'ignore', id: id };
    }

    const withoutHash = raw.slice(1);
    const qIndex = withoutHash.indexOf('?');
    let path = qIndex === -1 ? withoutHash : withoutHash.slice(0, qIndex);
    const search = qIndex === -1 ? '' : withoutHash.slice(qIndex + 1);
    if (path.length > 1) path = path.replace(/\/+$/, '');
    let query;
    try {
      query = new URLSearchParams(search);
    } catch (error) {
      query = new URLSearchParams('');
    }

    const pages = {
      '/': 'landing',
      '/buat': 'create',
      '/klarifikasi': 'clarify',
      '/editor': 'editor',
      '/task-prompt': 'task',
      '/riwayat': 'riwayat',
      '/admin': 'admin'
    };
    const page = pages[path] || 'notfound';
    const key = page === 'landing' ? 'landing' : page + '|' + path + (search ? '?' + search : '');
    return {
      type: page === 'landing' ? 'landing' : 'route',
      path: path,
      search: search,
      query: query,
      key: key,
      page: page
    };
  }

  /* ---------- Header and mobile menu ---------- */

  function activeNavKey(page, ctx) {
    if (page === 'create' || page === 'clarify' || page === 'editor' || page === 'task') return 'buat';
    if (page === 'riwayat') return 'riwayat';
    if (page === 'admin') return 'admin';
    return '';
  }

  function buildChrome(page, ctx) {
    const isLanding = page === 'landing';
    const activeKey = activeNavKey(page, ctx);

    if (isLanding) {
      document.getElementById('primary-nav').innerHTML = LANDING_NAV.map(function (item) {
        return '<a class="nav-link" href="' + item.href + '">' + item.label + '</a>';
      }).join('');

      const items = [
        { label: 'Cara Kerja', href: '#cara-kerja' },
        { label: 'Template', href: '#template' },
        { label: 'Tanya Jawab', href: '#tanya-jawab' },
        { label: 'Buat PRD', href: '#/buat', current: false }
      ];
      document.getElementById('mobile-nav').innerHTML = items.map(function (item, index) {
        return '<a class="mobile-nav-link" href="' + item.href + '"' + (item.current ? ' aria-current="page"' : '') + '>' +
          '<span>' + item.label + '</span><span class="mono">' + String(index + 1).padStart(2, '0') + '</span></a>';
      }).join('');
      return;
    }

    document.getElementById('primary-nav').innerHTML = APP_NAV.map(function (item) {
      const current = item.key === activeKey;
      return '<a class="nav-link" href="' + item.href + '"' + (current ? ' aria-current="page"' : '') + '>' + item.label + '</a>';
    }).join('');

    const mobileItems = [{ label: 'Beranda', href: '#/', key: '' }].concat(APP_NAV.map(function (item) {
      return { label: item.label, href: item.href, key: item.key };
    }));
    document.getElementById('mobile-nav').innerHTML = mobileItems.map(function (item, index) {
      const current = item.key && item.key === activeKey;
      return '<a class="mobile-nav-link" href="' + item.href + '"' + (current ? ' aria-current="page"' : '') + '>' +
        '<span>' + item.label + '</span><span class="mono">' + String(index + 1).padStart(2, '0') + '</span></a>';
    }).join('');

    if (ctx && ctx.name === 'editor') PA.setDocumentTitle(ctx.isSample ? 'Contoh PRD' : 'Editor PRD');
    else if (ctx && ctx.name === 'admin') PA.setDocumentTitle('Admin Provider AI');
    else if (ctx && ctx.name === 'create') PA.setDocumentTitle('Buat PRD');
    else if (ctx && ctx.name === 'clarify') PA.setDocumentTitle('Klarifikasi');
    else if (ctx && ctx.name === 'task') PA.setDocumentTitle('Task Prompt');
    else if (ctx && ctx.name === 'riwayat') PA.setDocumentTitle('Riwayat');
    else if (ctx && ctx.name === 'notfound') PA.setDocumentTitle('Halaman tidak ditemukan');
  }

  function closeMenu(restoreFocus) {
    const toggle = toggleEl();
    const menu = menuEl();
    if (!toggle || !menu) return;
    if (!menu.hidden) {
      menu.hidden = true;
      toggle.setAttribute('aria-expanded', 'false');
      toggle.textContent = 'Menu';
      document.body.classList.remove('is-locked');
      menuOpen = false;
      if (restoreFocus === true) toggle.focus();
    }
  }

  function openMenu() {
    const toggle = toggleEl();
    const menu = menuEl();
    if (!toggle || !menu) return;
    menu.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    toggle.textContent = 'Tutup';
    document.body.classList.add('is-locked');
    menuOpen = true;
    const first = menu.querySelector('a, button');
    if (first) first.focus({ preventScroll: true });
  }

  function bindChrome() {
    const toggle = toggleEl();
    const menu = menuEl();
    if (!toggle || !menu) return;

    toggle.addEventListener('click', function () {
      if (menuOpen) closeMenu();
      else openMenu();
    });

    menu.addEventListener('click', function (event) {
      const link = event.target.closest('a');
      if (link) closeMenu();
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && menuOpen) closeMenu(true);
    });

    document.addEventListener('click', function (event) {
      if (!menuOpen) return;
      const header = document.getElementById('site-header');
      const target = event.target;
      if (header && target instanceof Node && !header.contains(target) && !menu.contains(target)) {
        closeMenu();
      }
    });

    if (typeof window.matchMedia === 'function') {
      const desktopQuery = window.matchMedia('(min-width: 1021px)');
      const handleChange = function (event) {
        if (event.matches) closeMenu();
      };
      if (typeof desktopQuery.addEventListener === 'function') desktopQuery.addEventListener('change', handleChange);
      else if (typeof desktopQuery.addListener === 'function') desktopQuery.addListener(handleChange);
    }
  }

  /* ---------- Not found ---------- */

  function notFoundMarkup() {
    return (
      '<div class="app-main">' +
        '<div class="app-wrap app-wrap--narrow">' +
          PA.appTopline({ label: 'PROMPTIN.AJA', meta: 'HALAMAN TIDAK DITEMUKAN' }) +
          '<div class="state-panel state-panel--center">' +
            '<span class="mono state-panel__eyebrow">404 · TIDAK DITEMUKAN</span>' +
            '<h1 class="state-panel__title">Halaman yang kamu cari <em>tidak ada</em> di preview ini.</h1>' +
            '<p class="state-panel__copy">Alamatnya mungkin salah ketik atau halaman itu belum dibuat. Pilih salah satu tujuan di bawah untuk melanjutkan.</p>' +
            '<div class="state-panel__actions">' +
              '<a class="btn btn--primary" href="#/">Kembali ke beranda <span aria-hidden="true">→</span></a>' +
              '<a class="btn btn--outline" href="#/buat">Buat PRD</a>' +
              '<a class="btn btn--ghost" href="#/riwayat">Lihat Riwayat</a>' +
            '</div>' +
          '</div>' +
          PA.appFoot() +
        '</div>' +
      '</div>'
    );
  }

  /* ---------- Route rendering ---------- */

  function renderLandingRoute(main, scrollToAnchor) {
    PA.clearRouteTimers();
    PA.closeDialog();
    closeMenu();
    currentKey = 'landing';
    buildChrome('landing', null);
    PA.setDocumentTitle('');
    main.innerHTML = PA.renderLanding();
    PA.initReveal(main);
    bindLanding(main);
    if (scrollToAnchor) {
      window.requestAnimationFrame(function () {
        const target = document.getElementById(scrollToAnchor);
        if (target) target.scrollIntoView({ block: 'start' });
        else window.scrollTo(0, 0);
      });
    } else {
      window.scrollTo(0, 0);
    }
  }

  function bindLanding(main) {
    PA.bindLanding(main);
  }

  function scrollForRoute() {
    window.scrollTo(0, 0);
  }

  function renderRoute(route, options) {
    const main = mainEl();
    if (!main) return;
    const opts = options || {};

    if (route.page === 'landing') {
      renderLandingRoute(main, null);
      return;
    }

    PA.clearRouteTimers();
    PA.closeDialog();
    closeMenu();

    const ctx = {
      name: route.page,
      path: route.path,
      query: route.query,
      search: route.search,
      raw: window.location.hash
    };

    let html = '';
    let after = null;

    switch (route.page) {
      case 'create':
        ctx.name = 'create';
        html = PA.renderCreate(route.query);
        after = function () { PA.bindCreate(main, ctx); };
        break;
      case 'clarify':
        ctx.name = 'clarify';
        html = PA.renderClarify(ctx);
        after = function () { PA.bindClarify(main, ctx); };
        break;
      case 'editor': {
        PA.prepareEditor();
        ctx.isSample = route.query.get('sample') === '1';
        ctx.name = 'editor';
        html = PA.renderEditor(ctx);
        after = function () { PA.bindEditor(main, ctx); };
        break;
      }
      case 'task':
        ctx.name = 'task';
        html = PA.renderTaskPrompt(ctx);
        after = function () { PA.bindTaskPrompt(main, ctx); };
        break;
      case 'riwayat':
        ctx.name = 'riwayat';
        html = PA.renderRiwayat();
        break;
      case 'admin':
        PA.prepareAdmin();
        ctx.name = 'admin';
        html = PA.renderAdmin(ctx);
        after = function () { PA.bindAdmin(main, ctx); };
        break;
      default:
        ctx.name = 'notfound';
        html = notFoundMarkup();
        break;
    }

    currentKey = route.key;
    main.innerHTML = html;
    if (after) after();
    buildChrome(route.page, ctx);
    PA.initReveal(main);
    scrollForRoute();
    if (opts.focusMain) main.focus({ preventScroll: true });
  }

  function handleLocation() {
    const route = parseRoute();

    if (route.type === 'ignore') return;

    if (route.type === 'anchor') {
      if (currentKey === 'landing') {
        return;
      }
      const main = mainEl();
      if (!main) return;
      renderLandingRoute(main, route.id);
      return;
    }

    if (route.key === currentKey) {
      if (route.page === 'landing' && window.location.hash === '#/') window.scrollTo(0, 0);
      return;
    }

    renderRoute(route, { focusMain: true });
  }

  /* ---------- Init ---------- */

  function init() {
    PA.loadState();
    bindChrome();

    const main = mainEl();
    if (main) {
      const skip = document.querySelector('.skip-link');
      if (skip) {
        skip.addEventListener('click', function (event) {
          event.preventDefault();
          main.focus({ preventScroll: true });
          const rect = main.getBoundingClientRect();
          if (rect.top < 0) window.scrollTo(0, 0);
        });
      }
    }

    const route = parseRoute();
    if (route.type === 'anchor') {
      currentKey = 'landing';
      buildChrome('landing', null);
      PA.setDocumentTitle('');
      if (main) {
        main.innerHTML = PA.renderLanding();
        PA.initReveal(main);
        bindLanding(main);
      }
      window.requestAnimationFrame(function () {
        const target = document.getElementById(route.id);
        if (target) target.scrollIntoView({ block: 'start' });
      });
    } else if (route.type === 'ignore') {
      currentKey = 'landing';
      buildChrome('landing', null);
      PA.setDocumentTitle('');
      if (main) {
        main.innerHTML = PA.renderLanding();
        PA.initReveal(main);
        bindLanding(main);
      }
    } else {
      renderRoute(route);
    }

    window.addEventListener('hashchange', handleLocation);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
