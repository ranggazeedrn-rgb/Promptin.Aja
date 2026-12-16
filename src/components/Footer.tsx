import { Link } from 'react-router-dom';

export function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="site-footer" aria-labelledby="footer-quote">
      <div className="container site-footer__inner">
        <p className="footer-quote" id="footer-quote" data-reveal>
          Ide boleh mentah. <em>Spesifikasinya</em> kami rapikan.
        </p>
        <div
          className="footer-action"
          data-reveal
          style={{ '--reveal-delay': '80ms' } as React.CSSProperties}
        >
          <Link className="btn btn--on-dark" to="/buat">
            Mulai Promptin
          </Link>
          <p className="footer-tagline">Tulis ide, jadi PRD. Promptin aja.</p>
        </div>
        <div className="footer-grid">
          <div className="footer-col">
            <span className="mono">TENTANG</span>
            <h3 className="footer-col__title">PRD untuk vibe coding.</h3>
            <p>
              Promptin.Aja membantu menyusun ide menjadi PRD dan task prompt yang terarah.
              Provider AI aktif mengubah jawabanmu jadi spesifikasi siap pakai.
            </p>
          </div>
          <div className="footer-col">
            <span className="mono">KONTAK</span>
            <h3 className="footer-col__title">Belum tersedia.</h3>
            <p>
              Email resmi dan kanal bantuan belum dicantumkan. Kolom ini sengaja dibiarkan
              sebagai placeholder tanpa alamat palsu.
            </p>
          </div>
          <div className="footer-col">
            <span className="mono">LOKASI &amp; SOSIAL</span>
            <h3 className="footer-col__title">Belum tersedia.</h3>
            <p>
              Alamat kantor dan tautan media sosial belum tersedia. Tempat ini disiapkan
              untuk data resmi saat Promptin.Aja diluncurkan.
            </p>
          </div>
        </div>
        <div className="footer-bottom">
          <span className="mono">© {year} PROMPTIN.AJA</span>
          <div className="footer-bottom__links">
            <Link to="/buat">Buat PRD</Link>
            <Link to="/chat">Asisten AI</Link>
            <Link to="/riwayat">Riwayat</Link>
            <Link to="/admin">Admin</Link>
            <a
              href="#beranda"
              onClick={(event) => {
                event.preventDefault();
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            >
              Kembali ke atas
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
