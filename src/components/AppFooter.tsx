import { Link } from 'react-router-dom';

export function AppFooter() {
  return (
    <footer className="app-foot">
      <span>PROMPTIN.AJA</span>
      <div className="app-foot__links">
        <Link to="/cara-kerja">Cara Kerja</Link>
        <Link to="/harga">Harga</Link>
        <Link to="/template">Template</Link>
        <Link to="/faq">Tanya Jawab</Link>
        <Link to="/chat">Asisten AI</Link>
        <Link to="/buat">Buat PRD</Link>
        <Link to="/riwayat">Riwayat</Link>
        <Link to="/admin">Admin</Link>
      </div>
    </footer>
  );
}
