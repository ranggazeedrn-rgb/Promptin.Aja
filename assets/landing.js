(function () {
  'use strict';

  const PA = window.Promptin;

  function renderLanding() {
    const thisYear = new Date().getFullYear();

    return (
      '<div class="landing">' +
        '<section class="hero" id="beranda" aria-labelledby="hero-title">' +
          '<div class="hero__mesh" aria-hidden="true"><span class="mesh--a"></span><span class="mesh--b"></span><span class="mesh--c"></span></div>' +
          '<div class="hero__inner container">' +
            '<div class="hero__meta" data-reveal>' +
              '<span class="mono">PROMPTIN.AJA · PROVIDER AI AKTIF</span>' +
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
                '<p>Promptin.Aja membantu menyusun ide menjadi PRD dan task prompt yang terarah. Provider AI aktif mengubah jawabanmu jadi spesifikasi siap pakai.</p>' +
              '</div>' +
              '<div class="footer-col">' +
                '<span class="mono">KONTAK</span>' +
                '<h3 class="footer-col__title">Belum tersedia.</h3>' +
                '<p>Email resmi dan kanal bantuan belum dicantumkan. Kolom ini sengaja dibiarkan sebagai placeholder tanpa alamat palsu.</p>' +
              '</div>' +
              '<div class="footer-col">' +
                '<span class="mono">LOKASI &amp; SOSIAL</span>' +
                '<h3 class="footer-col__title">Belum tersedia.</h3>' +
                '<p>Alamat kantor dan tautan media sosial belum tersedia. Tempat ini disiapkan untuk data resmi saat Promptin.Aja diluncurkan.</p>' +
              '</div>' +
            '</div>' +
            '<div class="footer-bottom">' +
              '<span class="mono">© ' + thisYear + ' PROMPTIN.AJA</span>' +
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

  PA.bindLanding = function () {};

  PA.renderLanding = renderLanding;
})();