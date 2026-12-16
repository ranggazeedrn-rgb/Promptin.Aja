(function () {
  'use strict';

  const PA = window.Promptin;

  function accordionItem(config) {
    const open = Boolean(config.open);
    const panelId = config.id + '-panel';
    const triggerId = config.id + '-trigger';
    const paragraphs = (config.paragraphs || []).map(function (p) {
      return '<p>' + p + '</p>';
    }).join('');
    return (
      '<div class="accordion__item' + (open ? ' is-open' : '') + '">' +
        '<button class="accordion__trigger" type="button" id="' + triggerId + '" aria-expanded="' + (open ? 'true' : 'false') + '" aria-controls="' + panelId + '">' +
          '<span class="mono accordion__num">' + config.num + '</span>' +
          '<span class="accordion__title">' + config.title + '</span>' +
          '<span class="accordion__icon" aria-hidden="true"></span>' +
        '</button>' +
        '<div class="accordion__panel" id="' + panelId + '" role="region" aria-labelledby="' + triggerId + '"' + (open ? '' : ' inert aria-hidden="true"') + '>' +
          '<div class="accordion__panel-inner">' +
            '<div class="accordion__content">' +
              '<span class="mono accordion__tag">' + config.tag + '</span>' +
              paragraphs +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>'
    );
  }

  function renderCaraKerja() {
    const howItems = [
      {
        id: 'cara-1',
        num: '01',
        title: 'Tulis idemu',
        tag: '[IDE]',
        open: true,
        paragraphs: [
          'Mulai dari satu ide singkat atau pilih template Web CRUD, Mobile App, Landing Page, atau Chatbot. Belum punya ide? Ada contoh ide yang bisa langsung diisi.',
          'Tidak perlu login. Riwayat disimpan di browser yang sedang kamu pakai.'
        ]
      },
      {
        id: 'cara-2',
        num: '02',
        title: 'Jawab pertanyaan singkat',
        tag: '[KLARIFIKASI]',
        paragraphs: [
          'Setiap jenis proyek punya enam pertanyaan tentang pengguna, fitur wajib, alur utama, platform, batasan, dan hal yang di luar lingkup. Jawab yang kamu tahu, lewati yang belum yakin.',
          'Pertanyaan muncul satu per satu dengan bilah kemajuan, jadi tidak terasa seperti mengisi formulir panjang.'
        ]
      },
      {
        id: 'cara-3',
        num: '03',
        title: 'Edit dan ekspor PRD',
        tag: '[EDITOR]',
        paragraphs: [
          'PRD disusun dalam sepuluh bagian, dari ringkasan dan persona sampai out of scope serta risiko. Edit bagian mana pun, minta bagian itu dibuat ulang, lalu lihat atau pulihkan versi sebelumnya dari panel riwayat versi.',
          'Ekspor PRD.md, AGENTS.md, atau CLAUDE.md sebagai file Markdown. Setiap versi yang dipulihkan disimpan sebagai versi baru, bukan menimpa riwayat lama.'
        ]
      },
      {
        id: 'cara-4',
        num: '04',
        title: 'Salin task prompt',
        tag: '[TASK PROMPT]',
        paragraphs: [
          'PRD dipecah menjadi tujuh task kecil yang dikerjakan berurutan: fondasi, data, akses, alur utama, tampilan, pengujian, lalu audit rilis.',
          'Salin satu task ke AI coding tool, periksa hasilnya, baru lanjut ke task berikutnya. Cara ini menjaga perubahan tetap kecil dan mudah dikendalikan.'
        ]
      }
    ].map(accordionItem).join('');

    return (
      '<div class="app-main">' +
        '<div class="app-wrap app-wrap--narrow">' +
          PA.appTopline({ label: 'CARA KERJA', meta: '4 LANGKAH' }) +
          '<div class="split">' +
            '<div class="split__intro" data-reveal>' +
              '<span class="mono eyebrow">CARA KERJA</span>' +
              '<h2 class="h-display split__title">Dari ide mentah ke <em>task prompt.</em></h2>' +
              '<p class="lede">Empat langkah singkat. Tidak perlu pengalaman menulis spesifikasi, tidak perlu memasang apa pun.</p>' +
              '<a class="text-link" href="#/buat">Coba alurnya <span class="text-link__arrow" aria-hidden="true">→</span></a>' +
            '</div>' +
            '<div class="accordion" data-accordion data-reveal style="--reveal-delay: 80ms">' + howItems + '</div>' +
          '</div>' +
          PA.appFoot() +
        '</div>' +
      '</div>'
    );
  }

  function bindCaraKerja(main) {
    const triggers = main.querySelectorAll('.accordion__trigger');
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
  }

  PA.renderCaraKerja = renderCaraKerja;
  PA.bindCaraKerja = bindCaraKerja;
})();