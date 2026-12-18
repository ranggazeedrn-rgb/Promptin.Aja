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
              Promptin.Aja membantu menyusun ide mentah menjadi PRD 10 bagian dan urutan task
              prompt siap pakai untuk membangun produk digital dengan lebih terarah.
            </p>
          </div>
          <div className="footer-col">
            <span className="mono">KONTAK</span>
            <h3 className="footer-col__title">
              <a className="footer-col__link" href="mailto:support@promptinaja.my.id">
                support@promptinaja.my.id
              </a>
            </h3>
            <p>
              Ada pertanyaan, masukan, atau kebutuhan kolaborasi? Tim kami siap membantu pada hari
              kerja, 09.00–17.00 WIB.
            </p>
          </div>
          <div className="footer-col">
            <span className="mono">LOKASI &amp; SOSIAL</span>
            <h3 className="footer-col__title">Indonesia · Remote-first</h3>
            <p>
              Beroperasi secara remote untuk developer dan product builder di seluruh Indonesia.
            </p>
            <nav className="footer-social mono" aria-label="Tautan media sosial Promptin.Aja">
              <a href="https://instagram.com/promptinaja" target="_blank" rel="noreferrer">
                INSTAGRAM
              </a>
              <span aria-hidden="true">·</span>
              <a href="https://x.com/promptinaja" target="_blank" rel="noreferrer">
                X
              </a>
              <span aria-hidden="true">·</span>
              <a href="https://github.com/promptinaja" target="_blank" rel="noreferrer">
                GITHUB
              </a>
            </nav>
          </div>
        </div>
        <div className="footer-bottom">
          <span className="mono">© {year} PROMPTIN.AJA</span>
          <div className="footer-bottom__links">
            <Link to="/cara-kerja">Cara Kerja</Link>
            <Link to="/harga">Harga</Link>
            <Link to="/faq">Tanya Jawab</Link>
            <Link to="/privasi">Privasi</Link>
            <Link to="/syarat">Syarat</Link>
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
