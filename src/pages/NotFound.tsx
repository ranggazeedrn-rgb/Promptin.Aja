import { Link } from 'react-router-dom';
import { AppFooter } from '../components/AppFooter';
import { AppTopline } from '../components/AppTopline';
import { StatePanel } from '../components/StatePanel';

export function NotFound() {
  return (
    <div className="app-main">
      <div className="app-wrap app-wrap--narrow">
        <AppTopline label="PROMPTIN.AJA" meta="HALAMAN TIDAK DITEMUKAN" />
        <StatePanel
          eyebrow="404 · TIDAK DITEMUKAN"
          title={
            <>
              Halaman yang kamu cari <em>tidak ada</em> di sini.
            </>
          }
          copy="Alamatnya mungkin salah ketik atau halaman itu belum dibuat. Pilih salah satu tujuan di bawah untuk melanjutkan."
          actions={
            <>
              <Link className="btn btn--primary" to="/">
                Kembali ke beranda <span aria-hidden="true">→</span>
              </Link>
              <Link className="btn btn--outline" to="/buat">
                Buat PRD
              </Link>
              <Link className="btn btn--ghost" to="/riwayat">
                Lihat Riwayat
              </Link>
            </>
          }
        />
        <AppFooter />
      </div>
    </div>
  );
}
