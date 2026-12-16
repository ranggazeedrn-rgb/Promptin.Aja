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

  function renderFAQ() {
    const faqItems = [
      {
        id: 'faq-1',
        num: '01',
        title: 'Apakah ini memakai AI asli?',
        tag: '[PROVIDER]',
        open: true,
        paragraphs: [
          'Ya. Promptin.Aja memanggil provider AI lewat gateway terpadu. Bila provider utama gagal atau kehabisan kuota harian, permintaan otomatis dialihkan ke provider cadangan sampai rantai fallback habis.'
        ]
      },
      {
        id: 'faq-2',
        num: '02',
        title: 'Apakah saya perlu membuat akun?',
        tag: '[AKSES]',
        paragraphs: [
          'Tidak. Semua halaman pengguna bisa dibuka tanpa login. Riwayat PRD, kuota harian, dan preferensi disimpan di localStorage browser ini, jadi data hanya tersedia di browser dan perangkat yang sama.'
        ]
      },
      {
        id: 'faq-3',
        num: '03',
        title: 'Apa saja yang bisa diekspor?',
        tag: '[EKSPOR]',
        paragraphs: [
          'Dari Editor PRD kamu bisa menyalin atau mengunduh PRD.md, AGENTS.md, dan CLAUDE.md. Ketiganya dihasilkan dari versi PRD yang sedang tampil, termasuk saat kamu sedang melihat versi lama. File ditulis sebagai Markdown biasa tanpa layanan tambahan.'
        ]
      },
      {
        id: 'faq-4',
        num: '04',
        title: 'Berapa batas generate PRD per hari?',
        tag: '[KUOTA]',
        paragraphs: [
          'Bawaannya lima PRD per hari untuk pengguna. Sisa kuota terlihat di halaman Buat PRD dan Klarifikasi, dan hitungannya kembali ke nol setiap ganti tanggal di perangkat. Halaman Admin menyediakan pengaturan batas harian untuk mencoba nilai lain.'
        ]
      },
      {
        id: 'faq-5',
        num: '05',
        title: 'Apakah halaman Admin terhubung ke provider sungguhan?',
        tag: '[ADMIN]',
        paragraphs: [
          'Ya. Halaman Admin mengelola daftar provider AI, urutan fallback, batas pemakaian harian, dan log request. Tombol Uji koneksi memverifikasi format request OpenAI-compatible. API key yang kamu ketik di form hanya disimpan sebagai empat karakter terakhir, bukan kunci lengkap.'
        ]
      },
      {
        id: 'faq-6',
        num: '06',
        title: 'Apakah aman menulis ide di sini?',
        tag: '[PRIVASI]',
        paragraphs: [
          'Ide dan jawabanmu hanya tersimpan di browser ini. Jangan masukkan data rahasia seperti kata sandi, API key, nomor kartu, atau data pribadi sensitif. Kamu selalu bisa mengekspor PRD sebelum menghapus data browser.'
        ]
      }
    ].map(accordionItem).join('');

    return (
      '<div class="app-main">' +
        '<div class="app-wrap app-wrap--narrow">' +
          PA.appTopline({ label: 'TANYA JAWAB', meta: '6 PERTANYAAN' }) +
          '<div class="split">' +
            '<div class="split__intro" data-reveal>' +
              '<span class="mono eyebrow">TANYA JAWAB</span>' +
              '<h2 class="h-display split__title">Pertanyaan yang <em>sering</em> muncul.</h2>' +
              '<p class="lede">Enam pertanyaan yang paling sering masuk, dijawab apa adanya.</p>' +
              '<a class="text-link" href="#/editor?sample=1">Lihat contoh PRD <span class="text-link__arrow" aria-hidden="true">→</span></a>' +
            '</div>' +
            '<div class="accordion" data-accordion data-reveal style="--reveal-delay: 80ms">' + faqItems + '</div>' +
          '</div>' +
          PA.appFoot() +
        '</div>' +
      '</div>'
    );
  }

  function bindFAQ(main) {
    PA.bindAccordions(main);
  }

  PA.renderFAQ = renderFAQ;
  PA.bindFAQ = bindFAQ;
})();