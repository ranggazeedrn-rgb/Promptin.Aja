import { Link } from 'react-router-dom';

export function AppFooter() {
  return (
    <footer className="app-foot">
      <span>PROMPTIN.AJA</span>
      <nav className="app-foot__links" aria-label="Tautan sekunder">
        <Link to="/cara-kerja">Cara Kerja</Link>
        <Link to="/harga">Harga</Link>
        <Link to="/faq">Tanya Jawab</Link>
        <Link to="/privasi">Privasi</Link>
        <Link to="/syarat">Syarat</Link>
      </nav>
    </footer>
  );
}
