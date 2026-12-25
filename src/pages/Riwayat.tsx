import { Search, Trash2, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppFooter } from '../components/AppFooter';
import { AppTopline } from '../components/AppTopline';
import { Dialog } from '../components/Dialog';
import { ProcessingCard } from '../components/ProcessingCard';
import { StatePanel } from '../components/StatePanel';
import { SlideCommit } from '../components/ui/SlideCommit';
import { usePrdStore } from '../hooks/usePrdStore';
import { useReveal } from '../hooks/useReveal';
import { useToast } from '../hooks/useToast';
import { formatRelative } from '../lib/formatters';
import { PROJECT_TYPE_ORDER, PROJECT_TYPES } from '../lib/project-data';
import type { PrdDocument, ProjectTypeId } from '../types';

type TypeFilter = 'all' | ProjectTypeId;

export function Riwayat() {
  const { prds, prdsLoaded, prdsLoading, prdsError, syncPrds, removePrd } = usePrdStore();
  const { showToast } = useToast();
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [deleteTarget, setDeleteTarget] = useState<PrdDocument | null>(null);
  const [deleting, setDeleting] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const sortedPrds = prds
    .slice()
    .sort(
      (a, b) =>
        new Date(b.updatedAt || b.createdAt).getTime() -
        new Date(a.updatedAt || a.createdAt).getTime()
    );

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredPrds = sortedPrds.filter((prd) => {
    if (typeFilter !== 'all' && prd.projectType !== typeFilter) return false;
    if (!normalizedQuery) return true;
    const typeLabel = PROJECT_TYPES[prd.projectType]?.label.toLowerCase() ?? '';
    return (
      prd.title.toLowerCase().includes(normalizedQuery) ||
      (prd.idea || '').toLowerCase().includes(normalizedQuery) ||
      typeLabel.includes(normalizedQuery)
    );
  });

  const filteredIdsKey = filteredPrds.map((p) => p.id).join(',');
  useReveal(rootRef, [filteredIdsKey, searchQuery, typeFilter, prdsLoaded]);

  return (
    <div className="app-main" ref={rootRef}>
      <div className="app-wrap">
        <AppTopline label="RIWAYAT" meta={`${sortedPrds.length} PRD TERSIMPAN`} />

        <div className="riwayat-head">
          <div className="riwayat-head__copy">
            <h1 className="page-title">
              PRD yang pernah <em>kamu buat.</em>
            </h1>
            <p className="page-lede">
              Tersimpan untuk sesi perangkat ini. Buka untuk menyunting, mengekspor, atau membuat
              task prompt.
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

        {sortedPrds.length > 0 ? (
          <div className="riwayat-toolbar" aria-label="Cari dan filter riwayat PRD">
            <div className="riwayat-search">
              <Search size={15} className="riwayat-search__icon" aria-hidden="true" />
              <label className="sr-only" htmlFor="riwayat-search-input">
                Cari judul atau ide PRD
              </label>
              <input
                id="riwayat-search-input"
                type="search"
                className="input riwayat-search__input"
                placeholder="Cari judul atau kata kunci ide..."
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
              />
              {searchQuery ? (
                <button
                  type="button"
                  className="riwayat-search__clear"
                  aria-label="Hapus pencarian"
                  onClick={() => setSearchQuery('')}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              ) : null}
            </div>

            <div className="riwayat-filters" role="tablist" aria-label="Filter jenis proyek">
              <button
                type="button"
                role="tab"
                aria-selected={typeFilter === 'all'}
                className={`analytics-seg-btn${typeFilter === 'all' ? ' is-active' : ''}`}
                onClick={() => setTypeFilter('all')}
              >
                Semua ({sortedPrds.length})
              </button>
              {PROJECT_TYPE_ORDER.map((id) => {
                const count = sortedPrds.filter((p) => p.projectType === id).length;
                if (count === 0) return null;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={typeFilter === id}
                    className={`analytics-seg-btn${typeFilter === id ? ' is-active' : ''}`}
                    onClick={() => setTypeFilter(id)}
                  >
                    {PROJECT_TYPES[id].label} ({count})
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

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
        ) : sortedPrds.length > 0 && filteredPrds.length === 0 ? (
          <div className="riwayat-empty">
            <StatePanel
              eyebrow="TIDAK ADA HASIL"
              title={
                <>
                  Tidak ada PRD yang cocok dengan <em>pencarianmu.</em>
                </>
              }
              copy="Coba kata kunci lain atau tampilkan semua jenis proyek."
              actions={
                <button
                  className="btn btn--outline"
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setTypeFilter('all');
                  }}
                >
                  Tampilkan semua PRD
                </button>
              }
            />
          </div>
        ) : filteredPrds.length > 0 ? (
          <div className="riwayat-grid">
            {filteredPrds.map((prd, index) => {
              const type = PROJECT_TYPES[prd.projectType] ?? PROJECT_TYPES['web-crud'];
              const versionCount = Math.max(
                Number(prd.currentVersion) || 1,
                Array.isArray(prd.versions) ? prd.versions.length : 1
              );
              return (
                <div
                  key={prd.id}
                  className={`history-card tone-${type.tone}`}
                  data-reveal
                  style={{ '--reveal-delay': `${(index % 2) * 70}ms` } as React.CSSProperties}
                >
                  <Link
                    className="history-card__main"
                    to={`/editor?id=${encodeURIComponent(prd.id)}`}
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
                      <span className="mono tabular-nums">{versionCount} VERSI TERSIMPAN</span>
                    </div>
                    <h2 className="history-card__title">{prd.title}</h2>
                    <p className="history-card__updated">
                      Terakhir diubah {formatRelative(prd.updatedAt)} · Versi {prd.currentVersion}
                    </p>
                  </Link>
                  <div className="history-card__quick">
                    <Link
                      className="text-link"
                      to={`/task-prompt?id=${encodeURIComponent(prd.id)}`}
                    >
                      Task Prompt{' '}
                      <span className="text-link__arrow" aria-hidden="true">
                        →
                      </span>
                    </Link>
                    <Link
                      className="text-link"
                      to="/chat"
                      state={{ initialPrdId: prd.id }}
                    >
                      Chat Pomi{' '}
                      <span className="text-link__arrow" aria-hidden="true">
                        →
                      </span>
                    </Link>
                    <div className="history-card__quick-right">
                      <button
                        type="button"
                        className="history-card__delete-btn"
                        aria-label={`Hapus PRD ${prd.title}`}
                        onClick={() => setDeleteTarget(prd)}
                      >
                        <Trash2 size={14} aria-hidden="true" />
                        <span>Hapus</span>
                      </button>
                    </div>
                  </div>
                </div>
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

      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        narrow
        eyebrow="KONFIRMASI HAPUS"
        title="Hapus PRD ini?"
      >
        <div className="dialog__body space-y-4">
          <p className="text-sm leading-relaxed text-[#525252]">
            PRD <strong className="text-[#171717]">{deleteTarget?.title}</strong> akan dihapus
            permanen dari riwayat perangkat dan akun kamu. Tindakan ini tidak bisa dibatalkan.
          </p>
          <SlideCommit
            key={deleteTarget?.id || 'delete-prd'}
            variant="danger"
            label="Geser untuk hapus"
            committedLabel="PRD dihapus"
            disabled={deleting}
            onCommit={async () => {
              if (!deleteTarget) return;
              setDeleting(true);
              try {
                await removePrd(deleteTarget.id);
                showToast(`PRD "${deleteTarget.title}" dihapus.`);
                window.setTimeout(() => {
                  setDeleteTarget(null);
                  setDeleting(false);
                }, 420);
              } catch (err) {
                setDeleting(false);
                showToast(err instanceof Error ? err.message : 'Gagal menghapus PRD.');
                throw err;
              }
            }}
          />
          <div className="flex justify-end">
            <button
              type="button"
              className="btn btn--outline btn--sm"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
            >
              Batal
            </button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
