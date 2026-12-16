(function () {
  'use strict';

  const PA = window.Promptin;

  function e(value) { return PA.escapeHtml(value); }

  function renderTemplate() {
    const types = PA.PROJECT_TYPE_ORDER.map(function (id) { return PA.PROJECT_TYPES[id]; });

    const templateCards = types.map(function (type, index) {
      return (
        '<a class="template-card tone-' + type.tone + '" href="#/buat?template=' + type.id + '" data-reveal style="--reveal-delay:' + (index * 70) + 'ms">' +
          '<span class="template-card__media">' +
            '<span class="template-card__bg" aria-hidden="true"></span>' +
            '<span class="template-card__ring" aria-hidden="true"></span>' +
            '<span class="mono template-card__num">0' + (index + 1) + '</span>' +
            '<span class="template-card__word" aria-hidden="true">' + e(type.word) + '</span>' +
            '<span class="template-card__pill" aria-hidden="true">Pakai Template</span>' +
          '</span>' +
          '<span class="template-card__line line-draw" aria-hidden="true"></span>' +
          '<span class="template-card__meta"><span class="mono">' + e(type.category) + '</span><span class="mono">0' + (index + 1) + ' / 04</span></span>' +
          '<span class="template-card__title">' + e(type.label) + '</span>' +
          '<span class="template-card__desc">' + e(type.desc) + '</span>' +
        '</a>'
      );
    }).join('');

    return (
      '<div class="app-main">' +
        '<div class="app-wrap">' +
          PA.appTopline({ label: 'TEMPLATE', meta: types.length + ' JENIS PROYEK' }) +
          '<div class="section-head" data-reveal>' +
            '<div>' +
              '<span class="mono eyebrow">TEMPLATE</span>' +
              '<h2 class="h-display section-title">Mulai dari <em>titik</em> yang paling dekat.</h2>' +
            '</div>' +
            '<p class="section-copy">Pilih jenis proyek untuk mengisi pertanyaan klarifikasi dan struktur awal PRD. Setiap template punya bahasa, fitur wajib, dan tech stack yang disesuaikan.</p>' +
          '</div>' +
          '<div class="template-grid">' + templateCards + '</div>' +
          PA.appFoot() +
        '</div>' +
      '</div>'
    );
  }

  PA.renderTemplate = renderTemplate;
})();