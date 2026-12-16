import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { AppFooter } from '../components/AppFooter';
import { AppTopline } from '../components/AppTopline';
import { ProcessingCard } from '../components/ProcessingCard';
import { StatePanel } from '../components/StatePanel';
import { usePrdStore } from '../hooks/usePrdStore';
import { useReveal } from '../hooks/useReveal';
import { formatRelative } from '../lib/formatters';
import { PROJECT_TYPES } from '../lib/project-data';

export function Riwayat() {
  const { prds, prdsLoaded, prdsLoading, prdsError, quota, syncPrds } = usePrdStore();
  const rootRef = useRef<HTMLDivElement | null>(null);

  const sortedPrds = prds
    .slice()
    .sort(
      (a, b) =>
        new Date(b.updatedAt || b.createdAt).getTime() -
        new Date(a.updatedAt || a.createdAt).getTime()
    );

  useReveal(rootRef, [sortedPrds.length, prdsLoaded]);

  return (
    <div className="app-main" ref={rootRef}>
      <div className="app-wrap">
        <AppTopline label="RIWAYAT" meta={`${sortedPrds.length} PRD TERSIMPAN`} />

        <div className="riwayat-head">
          <div className="riwayat-head__copy">
            <span className="mono eyebrow">RIWAYAT PRD</span>
            <h1 className="page-title">
              PRD yang pernah <em>kamu buat.</em>
            </h1>
            <p className="page-lede">
              Semua PRD di halaman ini tersimpan aman di Firestore untuk sesi perangkat ini. Buka
              untuk melanjutkan edit, melihat versi lama, mengekspor, atau membuat task prompt.
            </p>
            <p className="mono riwayat-count">
              {sortedPrds.length} PRD TERSIMPAN · KUOTA {quota.remaining} DARI {quota.limit} TERSISA
              HARI INI · <em>Reset pukul 00.00</em>
            </p>
          </div>
          <div className="riwayat-head__actions">
            <Link className="btn btn--primary" to="/buat">
              Buat PRD baru
            </Link>
            <Link className="btn btn--outline" to="/editor?sample=1">
              Lihat contoh
            </Link>
          </div>
        </div>

        {prdsLoading && !prdsLoaded ? (
          <ProcessingCard
            statusLabel="MEMUAT RIWAYAT"
            title={
              <>
                Mengambil daftar <em>PRD</em> tersimpan.
              </>
            }
            copy="Menghubungkan ke Firestore untuk menampilkan riwayat PRD milik sesi ini."
          />
        ) : prdsError && sortedPrds.length === 0 ? (
          <div className="riwayat-empty">
            <StatePanel
              eyebrow="GAGAL MEMUAT RIWAYAT"
              title={
                <>
                  Riwayat PRD belum berhasil <em>dimuat.</em>
                </>
              }
              copy={prdsError}
              actions={
                <>
                  <button
                    className="btn btn--primary"
                    type="button"
                    onClick={() => {
                      void syncPrds();
                    }}
                  >
                    Coba lagi
                  </button>
                  <Link className="btn btn--outline" to="/buat">
                    Buat PRD baru
                  </Link>
                </>
              }
            />
          </div>
        ) : sortedPrds.length > 0 ? (
          <div className="riwayat-grid">
            {sortedPrds.map((prd, index) => {
              const type = PROJECT_TYPES[prd.projectType] ?? PROJECT_TYPES['web-crud'];
              const versionCount = Math.max(
                Number(prd.currentVersion) || 1,
                Array.isArray(prd.versions) ? prd.versions.length : 1
              );
              return (
                <Link
                  key={prd.id}
                  className={`history-card tone-${type.tone}`}
                  to={`/editor?id=${encodeURIComponent(prd.id)}`}
                  data-reveal
                  style={{ '--reveal-delay': `${(index % 2) * 70}ms` } as React.CSSProperties}
                >
                  <div className="history-card__media">
                    <div className="history-card__bg" aria-hidden="true" />
                    <div className="history-card__ring" aria-hidden="true" />
                    <span className="mono history-card__tag">{type.category}</span>
                    <span className="history-card__word" aria-hidden="true">
                      {type.word}
                    </span>
                    <span className="history-card__pill" aria-hidden="true">
                      Buka
                    </span>
                  </div>
                  <span className="history-card__line line-draw" aria-hidden="true" />
                  <div className="history-card__meta">
                    <span className="mono">{type.label}</span>
                    <span className="mono">{versionCount} VERSI TERSIMPAN</span>
                  </div>
                  <h2 className="history-card__title">{prd.title}</h2>
                  <p className="history-card__updated">
                    Terakhir diubah {formatRelative(prd.updatedAt)} · Versi {prd.currentVersion}
                  </p>
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="riwayat-empty">
            <StatePanel
              eyebrow="BELUM ADA RIWAYAT"
              title={
                <>
                  Mulai dari satu ide, lalu <em>kembali ke sini.</em>
                </>
              }
              copy="Setiap PRD yang selesai dibuat akan tersimpan di Firestore untuk sesi anonim perangkat ini bersama versi terbarunya."
              actions={
                <>
                  <Link className="btn btn--primary" to="/buat">
                    Buat PRD pertama <span aria-hidden="true">→</span>
                  </Link>
                  <Link className="btn btn--outline" to="/editor?sample=1">
                    Lihat contoh PRD
                  </Link>
                </>
              }
            />
          </div>
        )}

        <AppFooter />
      </div>
    </div>
  );
}
