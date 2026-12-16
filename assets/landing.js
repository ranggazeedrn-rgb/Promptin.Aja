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

  function renderLanding() {
    const types = PA.PROJECT_TYPE_ORDER.map(function (id) { return PA.PROJECT_TYPES[id]; });
    const thisYear = new Date().getFullYear();
    const limit = PA.state && PA.state.dailyLimit ? PA.state.dailyLimit : 5;

    const templateCards = types.map(function (type, index) {
      return (
        '<a class="template-card tone-' + type.tone + '" href="#/buat?template=' + type.id + '" data-reveal style="--reveal-delay:' + (index * 70) + 'ms">' +
          '<span class="template-card__media">' +
            '<span class="template-card__bg" aria-hidden="true"></span>' +
            '<span class="template-card__ring" aria-hidden="true"></span>' +
            '<span class="mono template-card__num">0' + (index + 1) + '</span>' +
            '<span class="template-card__word" aria-hidden="true">' + type.word + '</span>' +
            '<span class="template-card__pill" aria-hidden="true">Pakai Template</span>' +
          '</span>' +
          '<span class="template-card__line line-draw" aria-hidden="true"></span>' +
          '<span class="template-card__meta"><span class="mono">' + type.category + '</span><span class="mono">0' + (index + 1) + ' / 04</span></span>' +
          '<span class="template-card__title">' + type.label + '</span>' +
          '<span class="template-card__desc">' + type.desc + '</span>' +
        '</a>'
      );
    }).join('');

    const howItems = [
      {
        id: 'cara-1',
        num: '01',
        title: 'Tulis idemu',
        tag: '[IDE]',
        open: true,
        paragraphs: [
          'Mulai dari satu ide singkat atau pilih template Web CRUD, Mobile App, Landing Page, atau Chatbot. Belum punya ide? Ada contoh ide yang bisa langsung diisi.',
          'Tidak perlu login. Preview ini menyimpan riwayat di browser yang sedang kamu pakai.'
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

    const faqItems = [
      {
        id: 'faq-1',
        num: '01',
        title: 'Apakah preview ini sudah memakai AI asli?',
        tag: '[MODE PREVIEW]',
        open: true,
        paragraphs: [
          'Belum. Di preview ini seluruh alur berjalan lokal di browser. Pertanyaan klarifikasi diambil dari konfigurasi tiap jenis proyek, sedangkan PRD dan task prompt disusun dari aturan lokal yang disimulasikan. Tidak ada data yang dikirim ke provider AI mana pun.'
        ]
      },
      {
        id: 'faq-2',
        num: '02',
        title: 'Apakah saya perlu membuat akun?',
        tag: '[AKSES]',
        paragraphs: [
          'Tidak. Semua halaman pengguna bisa dibuka tanpa login. Riwayat PRD, kuota harian, dan preferensi preview disimpan di localStorage browser ini, jadi data hanya tersedia di browser dan perangkat yang sama.'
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
          'Bawaan preview adalah lima PRD per hari untuk pengguna. Sisa kuota terlihat di halaman Buat PRD dan Klarifikasi, dan hitungannya kembali ke nol setiap ganti tanggal di perangkat. Halaman Admin menyediakan pengaturan batas harian untuk mencoba nilai lain.'
        ]
      },
      {
        id: 'faq-5',
        num: '05',
        title: 'Apakah halaman Admin terhubung ke provider sungguhan?',
        tag: '[ADMIN]',
        paragraphs: [
          'Belum. Halaman Admin adalah simulasi pengelolaan provider: daftar provider, log pemakaian, status, dan uji koneksi memakai data contoh. Tombol Uji koneksi tidak menghubungi jaringan. API key yang kamu ketik di form hanya disimpan sebagai empat karakter terakhir, bukan kunci lengkap.'
        ]
      },
      {
        id: 'faq-6',
        num: '06',
        title: 'Apakah aman menulis ide di sini?',
        tag: '[PRIVASI]',
        paragraphs: [
          'Ide dan jawabanmu tidak dikirim ke mana pun dan hanya tersimpan di browser ini. Meski begitu, jangan masukkan data rahasia seperti kata sandi, API key, nomor kartu, atau data pribadi sensitif. Kamu selalu bisa mengekspor PRD sebelum menghapus data browser.'
        ]
      }
    ].map(accordionItem).join('');

    return (
      '<div class="landing">' +
        '<section class="hero" id="beranda" aria-labelledby="hero-title">' +
          '<div class="hero__mesh" aria-hidden="true"><span class="mesh--a"></span><span class="mesh--b"></span><span class="mesh--c"></span></div>' +
          '<div class="hero__inner container">' +
            '<div class="hero__meta" data-reveal>' +
              '<span class="mono">PROMPTIN.AJA · PRD UNTUK VIBE CODING</span>' +
              '<span class="mono">MODE PREVIEW · ALUR AI DISIMULASIKAN</span>' +
            '</div>' +
            '<h1 class="hero__title" id="hero-title" data-reveal style="--reveal-delay: 80ms">' +
              '<span class="hero__line">Tulis ide,</span>' +
              '<span class="hero__line">jadi <em>PRD.</em></span>' +
            '</h1>' +
            '<p class="hero__lede" data-reveal style="--reveal-delay: 160ms">Ubah ide mentah menjadi PRD terstruktur dan urutan task prompt untuk vibe coding. <em>Promptin aja.</em></p>' +
          '</div>' +
          '<div class="hero__wave" aria-hidden="true"><div class="wave-curve"></div></div>' +
          '<div class="hero__cta">' +
            '<a class="btn btn--primary btn--pulse hero__button" href="#/buat">Mulai Promptin</a>' +
            '<span class="hero__note">TANPA LOGIN · ' + limit + ' GENERATE PRD PER HARI · DATA DI BROWSER INI</span>' +
          '</div>' +
        '</section>' +

        '<section class="section section--sample" id="contoh" aria-labelledby="contoh-title">' +
          '<div class="container sample-grid">' +
            '<div class="sample-intro" data-reveal>' +
              '<span class="mono eyebrow">CONTOH HASIL</span>' +
              '<h2 class="h-display sample-title" id="contoh-title">PRD yang siap <em>dibaca</em> AI coding.</h2>' +
              '<p class="lede">Struktur yang konsisten membuat AI coding tahu apa yang harus dibangun, urutannya, dan apa yang tidak boleh ditambahkan.</p>' +
              '<ol class="sample-points">' +
                '<li><span class="mono">01</span><span>Sepuluh bagian tetap, dari tujuan dan persona sampai out of scope serta risiko.</span></li>' +
                '<li><span class="mono">02</span><span>Fitur dibagi dengan prioritas MoSCoW agar batas versi pertama jelas.</span></li>' +
                '<li><span class="mono">03</span><span>Bisa diedit per bagian, diekspor, lalu dipecah menjadi tujuh task prompt.</span></li>' +
              '</ol>' +
              '<a class="text-link" href="#/editor?sample=1">Buka contoh PRD <span class="text-link__arrow" aria-hidden="true">→</span></a>' +
            '</div>' +
            '<div class="sample-art" data-reveal style="--reveal-delay: 120ms">' +
              '<article class="prd-sheet" aria-label="Cuplikan contoh PRD aplikasi pencatat pengeluaran mahasiswa">' +
                '<div class="sheet-top"><span class="mono">CONTOH PRD · WEB CRUD</span><span class="mono">VERSI 1</span></div>' +
                '<h3 class="sheet-title">Aplikasi Pencatat Pengeluaran Mahasiswa</h3>' +
                '<p class="sheet-subtitle">Aplikasi web untuk mencatat pengeluaran harian, mengatur batas budget bulanan, dan membaca ringkasan mingguan.</p>' +
                '<dl class="sheet-meta">' +
                  '<div><dt>JENIS PROYEK</dt><dd>Web CRUD</dd></div>' +
                  '<div><dt>STRUKTUR</dt><dd>10 bagian</dd></div>' +
                  '<div><dt>SUMBER</dt><dd>Contoh ide dan klarifikasi</dd></div>' +
                '</dl>' +
                '<div class="sheet-section">' +
                  '<span class="mono sheet-section__num">01</span>' +
                  '<div><h4>Ringkasan dan tujuan</h4><p>Aplikasi web yang membantu mahasiswa mencatat pengeluaran harian, mengatur batas budget bulanan, dan membaca ringkasan mingguan tanpa pencatatan manual yang berulang.</p></div>' +
                '</div>' +
                '<div class="sheet-section">' +
                  '<span class="mono sheet-section__num">04</span>' +
                  '<div><h4>Daftar fitur</h4><p>Fitur dibagi ke dalam Must, Should, Could, dan Won’t. Versi pertama memprioritaskan input cepat, batas budget bulanan, dan ringkasan mingguan.</p></div>' +
                '</div>' +
                '<div class="sheet-section">' +
                  '<span class="mono sheet-section__num">10</span>' +
                  '<div><h4>Bagian lainnya</h4>' +
                    '<ul class="sheet-index-list">' +
                      '<li><span class="mono">02</span>Masalah yang diselesaikan</li>' +
                      '<li><span class="mono">07</span>Struktur data</li>' +
                      '<li><span class="mono">03</span>User persona</li>' +
                      '<li><span class="mono">08</span>Kebutuhan non-fungsional</li>' +
                      '<li><span class="mono">05</span>Alur pengguna</li>' +
                      '<li><span class="mono">09</span>Out of scope</li>' +
                      '<li><span class="mono">06</span>Kebutuhan teknis dan tech stack</li>' +
                      '<li><span class="mono">10</span>Asumsi dan risiko</li>' +
                    '</ul>' +
                  '</div>' +
                '</div>' +
                '<div class="sheet-foot">' +
                  '<p>Contoh tampilan. PRD milikmu mengikuti ide dan jawabanmu.</p>' +
                  '<a class="text-link" href="#/editor?sample=1">Lihat lengkap <span class="text-link__arrow" aria-hidden="true">→</span></a>' +
                '</div>' +
              '</article>' +
            '</div>' +
          '</div>' +
        '</section>' +

        '<section class="section section--templates" id="template" aria-labelledby="template-title">' +
          '<div class="container">' +
            '<div class="section-head" data-reveal>' +
              '<div>' +
                '<span class="mono eyebrow">TEMPLATE</span>' +
                '<h2 class="h-display section-title" id="template-title">Mulai dari <em>titik</em> yang paling dekat.</h2>' +
              '</div>' +
              '<p class="section-copy">Pilih jenis proyek untuk mengisi pertanyaan klarifikasi dan struktur awal PRD. Setiap template punya bahasa, fitur wajib, dan tech stack yang disesuaikan.</p>' +
            '</div>' +
            '<div class="template-grid">' + templateCards + '</div>' +
          '</div>' +
        '</section>' +

        '<section class="section section--how" id="cara-kerja" aria-labelledby="cara-title">' +
          '<div class="container split">' +
            '<div class="split__intro" data-reveal>' +
              '<span class="mono eyebrow">CARA KERJA</span>' +
              '<h2 class="h-display split__title" id="cara-title">Dari ide mentah ke <em>task prompt.</em></h2>' +
              '<p class="lede">Empat langkah singkat. Tidak perlu pengalaman menulis spesifikasi, tidak perlu memasang apa pun.</p>' +
              '<a class="text-link" href="#/buat">Coba alurnya <span class="text-link__arrow" aria-hidden="true">→</span></a>' +
            '</div>' +
            '<div class="accordion" data-accordion data-reveal style="--reveal-delay: 80ms">' + howItems + '</div>' +
          '</div>' +
        '</section>' +

        '<section class="section section--faq" id="tanya-jawab" aria-labelledby="faq-title">' +
          '<div class="container split">' +
            '<div class="split__intro" data-reveal>' +
              '<span class="mono eyebrow">TANYA JAWAB</span>' +
              '<h2 class="h-display split__title" id="faq-title">Pertanyaan yang <em>sering</em> muncul.</h2>' +
              '<p class="lede">Jawaban jujur tentang apa yang sudah berjalan di preview ini dan apa yang masih disimulasikan.</p>' +
              '<a class="text-link" href="#/editor?sample=1">Lihat contoh PRD <span class="text-link__arrow" aria-hidden="true">→</span></a>' +
            '</div>' +
            '<div class="accordion" data-accordion data-reveal style="--reveal-delay: 80ms">' + faqItems + '</div>' +
          '</div>' +
        '</section>' +

        '<footer class="site-footer" aria-labelledby="footer-quote">' +
          '<div class="container site-footer__inner">' +
            '<p class="footer-quote" id="footer-quote" data-reveal>Ide boleh mentah. <em>Spesifikasinya</em> kami rapikan.</p>' +
            '<div class="footer-action" data-reveal style="--reveal-delay: 80ms">' +
              '<a class="btn btn--on-dark" href="#/buat">Mulai Promptin</a>' +
              '<p class="footer-tagline">Tulis ide, jadi PRD. Promptin aja.</p>' +
            '</div>' +
            '<div class="footer-grid">' +
              '<div class="footer-col">' +
                '<span class="mono">TENTANG</span>' +
                '<h3 class="footer-col__title">PRD untuk vibe coding.</h3>' +
                '<p>Promptin.Aja membantu menyusun ide menjadi PRD dan task prompt yang terarah. Versi ini adalah preview antarmuka; alur AI masih disimulasikan di browser.</p>' +
              '</div>' +
              '<div class="footer-col">' +
                '<span class="mono">KONTAK</span>' +
                '<h3 class="footer-col__title">Belum tersedia.</h3>' +
                '<p>Email resmi dan kanal bantuan belum dicantumkan di PRD. Kolom ini sengaja dibiarkan sebagai placeholder tanpa alamat palsu.</p>' +
              '</div>' +
              '<div class="footer-col">' +
                '<span class="mono">LOKASI &amp; SOSIAL</span>' +
                '<h3 class="footer-col__title">Belum tersedia.</h3>' +
                '<p>Alamat kantor dan tautan media sosial belum tersedia. Tempat ini disiapkan untuk data resmi saat Promptin.Aja diluncurkan.</p>' +
              '</div>' +
            '</div>' +
            '<div class="footer-bottom">' +
              '<span class="mono">© ' + thisYear + ' PROMPTIN.AJA · PREVIEW ANTARMUKA</span>' +
              '<div class="footer-bottom__links">' +
                '<a href="#/buat">Buat PRD</a>' +
                '<a href="#/riwayat">Riwayat</a>' +
                '<a href="#/admin">Admin</a>' +
                '<a href="#/">Kembali ke atas</a>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</footer>' +
      '</div>'
    );
  }

  function bindLanding(main) {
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

  PA.renderLanding = renderLanding;
  PA.bindLanding = bindLanding;
})();
