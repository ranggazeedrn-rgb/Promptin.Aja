import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatedHeading } from '../components/AnimatedHeading';
import { AppFooter } from '../components/AppFooter';
import { AppTopline } from '../components/AppTopline';
import { ExportDialog } from '../components/ExportDialog';
import { MarkdownView } from '../components/MarkdownView';
import { ProcessingCard } from '../components/ProcessingCard';
import { StatePanel } from '../components/StatePanel';
import { usePrdStore } from '../hooks/usePrdStore';
import { useReveal } from '../hooks/useReveal';
import { useToast } from '../hooks/useToast';
import { copyText } from '../lib/clipboard';
import {
  cloneSections,
  getSamplePrd,
  regenerateSampleSectionContent
} from '../lib/export-builders';
import { formatRelative } from '../lib/formatters';
import { PROJECT_TYPES } from '../lib/project-data';
import { requestRegenerateSection } from '../services/api';
import {
  addPrdVersionToFirestore,
  loadPrdByIdFromFirestore
} from '../services/firestore';
import type { ExportKind, PrdDocument, PrdSection, PrdSectionId } from '../types';

export function EditorPRD() {
  const [searchParams] = useSearchParams();
  const isSample = searchParams.get('sample') === '1';
  const queryId = searchParams.get('id') || '';

  const { findPrd, upsertPrd } = usePrdStore();
  const { showToast } = useToast();

  const [samplePrd, setSamplePrd] = useState<PrdDocument>(() => getSamplePrd());
  const [loadingById, setLoadingById] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [viewVersion, setViewVersion] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<PrdSectionId | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [regenOpenId, setRegenOpenId] = useState<PrdSectionId | null>(null);
  const [regenInstructions, setRegenInstructions] = useState<Record<string, string>>({});
  const [busySectionId, setBusySectionId] = useState<PrdSectionId | null>(null);
  const [copiedSectionId, setCopiedSectionId] = useState<PrdSectionId | null>(null);
  const [activeJumpId, setActiveJumpId] = useState<PrdSectionId | null>(null);

  const [sideOpen, setSideOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportTab, setExportTab] = useState<ExportKind>('prd');

  const rootRef = useRef<HTMLDivElement | null>(null);

  const storePrd = !isSample && queryId ? findPrd(queryId) : null;
  const prd = isSample ? samplePrd : storePrd;

  useEffect(() => {
    setViewVersion(null);
    setEditingId(null);
    setRegenOpenId(null);
    setBusySectionId(null);
    setCopiedSectionId(null);
    setSideOpen(false);
    setLoadError(null);
    if (isSample) {
      setSamplePrd(getSamplePrd());
    }
  }, [isSample, queryId]);

  useEffect(() => {
    if (isSample || !queryId) return;
    if (storePrd && storePrd.versionsLoaded) return;

    let cancelled = false;
    setLoadingById(!storePrd);
    setLoadError(null);

    loadPrdByIdFromFirestore(queryId)
      .then((loaded) => {
        if (cancelled) return;
        if (loaded) {
          upsertPrd(loaded);
        }
      })
      .catch((error) => {
        if (cancelled) return;
        if (!storePrd) {
          setLoadError(error instanceof Error ? error.message : 'Gagal memuat PRD.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingById(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isSample, queryId, storePrd?.versionsLoaded, upsertPrd]);

  useReveal(rootRef, [prd?.id, prd?.currentVersion, viewVersion], { instant: true });

  useEffect(() => {
    if (!prd || typeof IntersectionObserver === 'undefined') return;
    const container = rootRef.current;
    if (!container) return;

    const sectionEls = Array.from(container.querySelectorAll<HTMLElement>('.prd-section[data-section]'));
    if (!sectionEls.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0) {
          const secId = visible[0].target.getAttribute('data-section') as PrdSectionId | null;
          if (secId) setActiveJumpId(secId);
        }
      },
      { rootMargin: '-20% 0px -65% 0px', threshold: 0 }
    );

    for (const el of sectionEls) {
      observer.observe(el);
    }

    return () => observer.disconnect();
  }, [prd?.id, prd?.currentVersion, viewVersion]);

  if (loadingById && !prd) {
    return (
      <div className="app-main" ref={rootRef}>
        <div className="app-wrap app-wrap--narrow">
          <AppTopline label="EDITOR PRD" step={3} meta="MEMUAT PRD" />
          <ProcessingCard
            statusLabel="MEMUAT PRD"
            title={
              <>
                Membuka <em>PRD</em> dari riwayat.
              </>
            }
            copy="Mengambil dokumen PRD dan riwayat versinya dari Firestore."
          />
          <AppFooter />
        </div>
      </div>
    );
  }

  if (loadError && !prd) {
    return (
      <div className="app-main" ref={rootRef}>
        <div className="app-wrap app-wrap--narrow">
          <AppTopline label="EDITOR PRD" step={3} meta="GAGAL MEMUAT" />
          <StatePanel
            eyebrow="TERJADI KENDALA"
            title={
              <>
                PRD belum berhasil <em>dimuat.</em>
              </>
            }
            copy={loadError}
            actions={
              <>
                <Link className="btn btn--primary" to="/riwayat">
                  Buka Riwayat
                </Link>
                <Link className="btn btn--outline" to="/buat">
                  Buat PRD baru
                </Link>
              </>
            }
          />
          <AppFooter />
        </div>
      </div>
    );
  }

  if (!prd) {
    const hasId = Boolean(queryId);
    return (
      <div className="app-main" ref={rootRef}>
        <div className="app-wrap app-wrap--narrow">
          <AppTopline label="EDITOR PRD" step={3} meta="PRD TIDAK DITEMUKAN" />
          <StatePanel
            eyebrow={hasId ? 'PRD TIDAK DITEMUKAN' : 'BELUM ADA PRD DIBUKA'}
            title={
              hasId ? (
                <>
                  PRD itu tidak ada di <em>riwayat</em> sesi ini.
                </>
              ) : (
                <>
                  Pilih PRD dari riwayat atau <em>mulai</em> dari ide baru.
                </>
              )
            }
            copy={
              hasId
                ? 'Mungkin tautannya berasal dari perangkat lain atau sesi anonim yang berbeda.'
                : 'Editor membutuhkan PRD yang sudah dibuat. Kamu juga bisa membuka contoh PRD untuk melihat kesepuluh bagiannya.'
            }
            actions={
              <>
                <Link className="btn btn--primary" to="/buat">
                  Buat PRD <span aria-hidden="true">→</span>
                </Link>
                <Link className="btn btn--outline" to="/editor?sample=1">
                  Lihat contoh PRD
                </Link>
                {hasId ? (
                  <Link className="btn btn--ghost" to="/riwayat">
                    Buka Riwayat
                  </Link>
                ) : null}
              </>
            }
          />
          <AppFooter />
        </div>
      </div>
    );
  }

  const type = PROJECT_TYPES[prd.projectType] ?? PROJECT_TYPES['web-crud'];
  const currentVersionNum = Number(prd.currentVersion) || 1;
  const viewedVersionObj =
    viewVersion !== null && viewVersion !== currentVersionNum
      ? prd.versions.find((v) => Number(v.n) === viewVersion) ?? null
      : null;

  const displayVersion = viewedVersionObj ? Number(viewedVersionObj.n) : currentVersionNum;
  const displaySections = viewedVersionObj ? viewedVersionObj.sections : prd.sections;
  const archived = displayVersion !== currentVersionNum;
  const busyAny = busySectionId !== null || savingEdit;
  const nextVersionNumber =
    prd.versions.reduce((max, v) => Math.max(max, Number(v.n) || 0), 0) + 1;

  const taskHref = prd.sample
    ? '/task-prompt?sample=1'
    : `/task-prompt?id=${encodeURIComponent(prd.id)}`;
  const chatContextId = prd.sample ? 'sample' : prd.id;
  const timeText = archived
    ? `Diarsipkan ${formatRelative(viewedVersionObj?.createdAt || prd.updatedAt)}`
    : `Diperbarui ${formatRelative(prd.updatedAt)}`;

  const sortedVersions = prd.versions.slice().sort((a, b) => Number(b.n) - Number(a.n));

  const isSectionEdited = (sectionId: PrdSectionId, currentContent: string): boolean => {
    if (!prd.versions || prd.versions.length <= 1) return false;
    const original = prd.versions[0]?.sections.find((s) => s.id === sectionId);
    return Boolean(original && original.content !== currentContent);
  };

  const commitNewVersion = async (newSections: PrdSection[], note: string): Promise<number> => {
    if (prd.sample) {
      const now = new Date().toISOString();
      const nextN = nextVersionNumber;
      const cloned = cloneSections(newSections);
      setSamplePrd((prev) => ({
        ...prev,
        sections: cloned,
        currentVersion: nextN,
        updatedAt: now,
        versions: [
          ...prev.versions,
          {
            n: nextN,
            label: `Versi ${nextN}`,
            note,
            createdAt: now,
            sections: cloneSections(cloned)
          }
        ]
      }));
      return nextN;
    }

    const savedVersion = await addPrdVersionToFirestore(prd, newSections, note);
    const updated: PrdDocument = {
      ...prd,
      sections: cloneSections(newSections),
      currentVersion: savedVersion.n,
      updatedAt: savedVersion.createdAt,
      versions: [...prd.versions, savedVersion]
    };
    upsertPrd(updated);
    return savedVersion.n;
  };

  const handleToggleEdit = (section: PrdSection) => {
    if (busyAny) return;
    if (editingId === section.id) {
      setEditingId(null);
      setEditError('');
      return;
    }
    setEditingId(section.id);
    setEditDraft(section.content);
    setEditError('');
    setRegenOpenId(null);
  };

  const handleToggleRegen = (sectionId: PrdSectionId) => {
    if (busyAny) return;
    setRegenOpenId((prev) => (prev === sectionId ? null : sectionId));
    setEditingId(null);
  };

  const handleCopySection = (section: PrdSection) => {
    const formatted = `## ${section.title}\n\n${section.content}`;
    copyText(formatted)
      .then(() => {
        setCopiedSectionId(section.id);
        showToast(`Bagian "${section.title}" disalin.`);
        window.setTimeout(() => {
          setCopiedSectionId((prev) => (prev === section.id ? null : prev));
        }, 2000);
      })
      .catch(() => {
        showToast('Gagal menyalin otomatis. Pilih teks bagian lalu salin manual.');
      });
  };

  const handleSaveEdit = async (event: FormEvent, section: PrdSection) => {
    event.preventDefault();
    if (busyAny) return;
    const cleaned = editDraft.replace(/\s+$/, '');
    if (!cleaned.trim()) {
      setEditError('Isi bagian tidak boleh kosong. Tekan Batal untuk menutup tanpa menyimpan.');
      return;
    }
    if (section.content === cleaned) {
      setEditingId(null);
      setEditError('');
      showToast('Tidak ada perubahan pada bagian ini.');
      return;
    }

    const newSections = prd.sections.map((s) =>
      s.id === section.id ? { ...s, content: cleaned } : { ...s }
    );
    setSavingEdit(true);
    try {
      const nextN = await commitNewVersion(newSections, `Edit manual: ${section.title}`);
      setEditingId(null);
      setRegenOpenId(null);
      setViewVersion(null);
      setEditError('');
      showToast(`Bagian "${section.title}" disimpan sebagai Versi ${nextN}.`);
    } catch {
      setEditError('Gagal menyimpan perubahan ke Firestore. Coba lagi sebentar.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleRegenerate = async (event: FormEvent, section: PrdSection) => {
    event.preventDefault();
    if (busyAny) return;
    const instruction = (regenInstructions[section.id] || '').trim();

    setEditingId(null);
    setRegenOpenId(null);
    setBusySectionId(section.id);

    try {
      let newContent = '';
      if (prd.sample) {
        newContent = regenerateSampleSectionContent(prd, section.id, instruction);
      } else {
        const res = await requestRegenerateSection({
          title: prd.title,
          projectType: prd.projectType,
          idea: prd.idea || '',
          answers: prd.answers || {},
          sectionId: section.id,
          currentContent: section.content,
          instruction
        });
        newContent = res?.content || '';
      }

      if (!newContent) {
        throw new Error('Konten baru kosong.');
      }

      const newSections = prd.sections.map((s) =>
        s.id === section.id ? { ...s, content: newContent } : { ...s }
      );
      const nextN = await commitNewVersion(newSections, `Regenerate: ${section.title}`);
      setViewVersion(null);
      showToast(`Bagian "${section.title}" dibuat ulang sebagai Versi ${nextN}.`);
    } catch (error) {
      showToast(
        error instanceof Error && error.message
          ? error.message
          : 'Server sedang sibuk, coba lagi sebentar.'
      );
    } finally {
      setBusySectionId(null);
    }
  };

  const handleRestoreVersion = async () => {
    if (busyAny || !viewedVersionObj) return;
    const oldVersion = displayVersion;
    const newSections = cloneSections(viewedVersionObj.sections);
    setSavingEdit(true);
    try {
      const nextN = await commitNewVersion(newSections, `Pulihkan dari Versi ${oldVersion}`);
      setViewVersion(null);
      setEditingId(null);
      setRegenOpenId(null);
      showToast(`Versi ${oldVersion} dipulihkan sebagai Versi ${nextN}.`);
    } catch {
      showToast('Gagal memulihkan versi. Coba lagi sebentar.');
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <div className="app-main" ref={rootRef}>
      <div className="app-wrap">
        <AppTopline
          label="EDITOR PRD"
          step={3}
          meta={`${type.label} · ${displaySections.length} BAGIAN`}
        />

        <div className="editor-layout">
          <aside
            className={`editor-side${sideOpen ? ' is-open' : ''}`}
            aria-label="Riwayat versi PRD"
          >
            <button
              className="editor-side__toggle"
              type="button"
              id="version-toggle"
              aria-expanded={sideOpen ? 'true' : 'false'}
              aria-controls="version-body"
              onClick={() => setSideOpen((prev) => !prev)}
            >
              <span className="editor-side__toggle-label">
                Versi &amp; Daftar Isi <span className="mono">{prd.versions.length}</span>
              </span>
              <span className="editor-side__chevron" aria-hidden="true" />
            </button>

            <div className="editor-side__body" id="version-body">
              <span className="mono editor-side__eyebrow">VERSI TERSIMPAN</span>
              <h2 className="editor-side__title">Riwayat versi</h2>
              <p className="editor-side__hint">
                Pilih versi untuk melihat isinya. Memulihkan versi lama selalu membuat versi baru.
              </p>

              <div className="version-list">
                {sortedVersions.map((v) => {
                  const isCurrent = Number(v.n) === currentVersionNum;
                  const isViewed = Number(v.n) === displayVersion;
                  return (
                    <button
                      key={v.n}
                      className="version-item"
                      type="button"
                      aria-current={isViewed ? 'true' : 'false'}
                      disabled={busyAny}
                      onClick={() => {
                        setViewVersion(isCurrent ? null : Number(v.n));
                        setEditingId(null);
                        setRegenOpenId(null);
                      }}
                    >
                      <span className="version-item__top">
                        <span className="version-item__label">
                          {v.label || `Versi ${v.n}`}
                        </span>
                        {isCurrent ? (
                          <span className="version-item__badge">Terbaru</span>
                        ) : isViewed ? (
                          <span className="version-item__badge">Dilihat</span>
                        ) : null}
                      </span>
                      <span className="version-item__note">
                        {v.note || 'Perubahan tersimpan'}
                      </span>
                      <span className="version-item__time">{formatRelative(v.createdAt)}</span>
                    </button>
                  );
                })}
              </div>

              <nav className="section-jump" aria-label="Lompat ke bagian PRD">
                <span className="mono editor-side__eyebrow">LOMPAT KE BAGIAN</span>
                <ul className="section-jump__list">
                  {displaySections.map((section, index) => {
                    const edited = isSectionEdited(section.id, section.content);
                    const isActive = activeJumpId === section.id;
                    const num = String(index + 1).padStart(2, '0');
                    return (
                      <li key={section.id}>
                        <a
                          className={`section-jump__link${edited ? ' is-edited' : ''}${
                            isActive ? ' is-active' : ''
                          }`}
                          href={`#sec-${section.id}`}
                          onClick={(event) => {
                            event.preventDefault();
                            setActiveJumpId(section.id);
                            setSideOpen(false);
                            const target = rootRef.current?.querySelector<HTMLElement>(
                              `#sec-${section.id}`
                            );
                            if (target) {
                              target.scrollIntoView({ behavior: 'smooth', block: 'start' });
                              target.focus({ preventScroll: true });
                            }
                          }}
                        >
                          <span className="mono">{num}</span>
                          <span className="section-jump__title">{section.title}</span>
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </nav>

              <div className="editor-side__links">
                <Link className="text-link" to="/riwayat">
                  Riwayat PRD{' '}
                  <span className="text-link__arrow" aria-hidden="true">
                    →
                  </span>
                </Link>
                <Link className="text-link" to="/buat">
                  Buat PRD baru{' '}
                  <span className="text-link__arrow" aria-hidden="true">
                    →
                  </span>
                </Link>
              </div>
            </div>
          </aside>

          <div className="editor-main">
            <header className="editor-intro">
              <span className="mono eyebrow">
                {prd.sample ? 'CONTOH PRD' : 'HASIL PRD'}
              </span>
              <h1 className="page-title">
                Rapikan PRD, <em>bagian demi bagian.</em>
              </h1>
              <p className="page-lede">
                Edit manual atau minta satu bagian dibuat ulang tanpa menyentuh bagian lain. Setiap
                perubahan tersimpan sebagai versi baru yang bisa dilihat dan dipulihkan.
              </p>
            </header>

            <div className="doc-bar">
              <div className="doc-bar__info">
                <p className="mono doc-bar__label">
                  {prd.sample
                    ? 'CONTOH PRD · TIDAK MASUK RIWAYAT'
                    : `PRD TERSIMPAN · ${type.label}`}
                </p>
                <h2 className="doc-title">{prd.title}</h2>
                <p className="doc-meta">
                  <span>
                    Versi {displayVersion}
                    {archived ? ' (arsip)' : ''}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{displaySections.length} bagian</span>
                  <span aria-hidden="true">·</span>
                  <span>{timeText}</span>
                  {prd.sample ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Contoh interaktif</span>
                    </>
                  ) : null}
                </p>
              </div>

              <div className="export-group">
                <button
                  className="btn btn--primary btn--sm btn--pulse"
                  type="button"
                  id="open-export"
                  onClick={() => {
                    setExportTab('prd');
                    setExportOpen(true);
                  }}
                >
                  Ekspor <span aria-hidden="true">↓</span>
                </button>
                <button
                  className="btn btn--outline btn--sm"
                  type="button"
                  id="open-design-export"
                  onClick={() => {
                    setExportTab('design');
                    setExportOpen(true);
                  }}
                >
                  DESIGN.md
                </button>
                <Link className="btn btn--outline btn--sm" to={taskHref}>
                  Task Prompt <span aria-hidden="true">→</span>
                </Link>
                <Link
                  className="btn btn--ghost btn--sm"
                  to="/chat"
                  state={{ initialPrdId: chatContextId }}
                >
                  Diskusi AI
                </Link>
              </div>
            </div>

            <div className="editor-notices">
              {archived ? (
                <div className="section-banner" role="status">
                  <div>
                    <strong>Kamu sedang melihat arsip Versi {displayVersion}.</strong> Versi
                    terbaru adalah Versi {currentVersionNum}. Pulihkan untuk melanjutkan edit, atau
                    kembali ke versi terbaru.
                  </div>
                  <div className="section-banner__actions">
                    <button
                      className="btn btn--primary btn--xs"
                      type="button"
                      disabled={busyAny}
                      onClick={() => {
                        void handleRestoreVersion();
                      }}
                    >
                      Pulihkan versi ini
                    </button>
                    <button
                      className="btn btn--outline btn--xs"
                      type="button"
                      disabled={busyAny}
                      onClick={() => {
                        setViewVersion(null);
                        setEditingId(null);
                        setRegenOpenId(null);
                      }}
                    >
                      Lihat versi terbaru
                    </button>
                  </div>
                </div>
              ) : null}

              {prd.sample ? (
                <div className="notice">
                  <span className="notice__mark" aria-hidden="true" />
                  <div>
                    <strong>Ini contoh PRD.</strong> Kamu bisa mencoba edit, regenerate, memulihkan
                    versi, dan ekspor di sini. Perubahan pada contoh hanya bertahan selama tab ini
                    terbuka dan tidak masuk Riwayat.
                  </div>
                </div>
              ) : null}
            </div>

            <div className="prd-sections">
              {displaySections.map((section, index) => {
                const num = String(index + 1).padStart(2, '0');
                const isBusy = busySectionId === section.id;
                const isEditing = editingId === section.id && !archived && !isBusy;
                const isRegenOpen =
                  regenOpenId === section.id && !archived && !isEditing && !isBusy;
                const isEdited = isSectionEdited(section.id, section.content);
                const isCopied = copiedSectionId === section.id;

                return (
                  <section
                    key={section.id}
                    className={`prd-section${isBusy ? ' is-busy' : ''}`}
                    data-section={section.id}
                    aria-labelledby={`sec-${section.id}`}
                  >
                    <span className="line-draw prd-section__line" aria-hidden="true" />
                    <div className="prd-section__head">
                      <div className="prd-section__heading">
                        <span className="mono prd-section__num">{num}</span>
                        <AnimatedHeading
                          className="prd-section__title"
                          id={`sec-${section.id}`}
                          tabIndex={-1}
                          text={section.title || `Bagian ${index + 1}`}
                          staggerMs={16}
                          durationMs={560}
                        />
                        {isEdited ? (
                          <span className="mono prd-section__edited">· DISUNTING</span>
                        ) : null}
                      </div>

                      {!archived ? (
                        isBusy ? (
                          <span className="inline-loading" role="status">
                            <span className="loading-dots" aria-hidden="true">
                              <span />
                              <span />
                              <span />
                            </span>
                            <span className="mono">Menyusun ulang</span>
                          </span>
                        ) : (
                          <div className="prd-section__actions">
                            <button
                              className={`btn btn--ghost btn--xs${isCopied ? ' is-copied' : ''}`}
                              type="button"
                              disabled={busyAny}
                              onClick={() => handleCopySection(section)}
                            >
                              {isCopied ? 'Tersalin' : 'Salin'}
                            </button>
                            <button
                              className="btn btn--outline btn--xs"
                              type="button"
                              aria-expanded={isEditing ? 'true' : 'false'}
                              aria-controls={`edit-${section.id}`}
                              disabled={busyAny}
                              onClick={() => handleToggleEdit(section)}
                            >
                              {isEditing ? 'Tutup editor' : 'Edit'}
                            </button>
                            <button
                              className="btn btn--ghost btn--xs"
                              type="button"
                              aria-expanded={isRegenOpen ? 'true' : 'false'}
                              aria-controls={`regen-${section.id}`}
                              disabled={busyAny}
                              onClick={() => handleToggleRegen(section.id)}
                            >
                              Regenerate
                            </button>
                          </div>
                        )
                      ) : null}
                    </div>

                    {isEditing ? (
                      <form
                        className="edit-form"
                        id={`edit-${section.id}`}
                        onSubmit={(event) => {
                          void handleSaveEdit(event, section);
                        }}
                        noValidate
                      >
                        <label className="field__label" htmlFor={`edit-text-${section.id}`}>
                          Edit isi bagian (Markdown sederhana)
                        </label>
                        <textarea
                          className="textarea"
                          id={`edit-text-${section.id}`}
                          value={editDraft}
                          aria-invalid={editError ? 'true' : undefined}
                          aria-describedby={`edit-hint-${section.id} edit-error-${section.id}`}
                          onChange={(event) => {
                            setEditDraft(event.target.value);
                            if (editError) setEditError('');
                          }}
                        />
                        <p className="edit-form__hint" id={`edit-hint-${section.id}`}>
                          Gunakan ### untuk subjudul, tanda minus untuk daftar, angka dan titik untuk
                          daftar bernomor, serta **teks** untuk tebal. Menyimpan perubahan akan
                          membuat Versi {nextVersionNumber}. Bagian lain tidak ikut berubah.
                        </p>
                        <p
                          className="field__error"
                          id={`edit-error-${section.id}`}
                          role="alert"
                          hidden={!editError}
                        >
                          {editError}
                        </p>
                        <div className="edit-form__actions">
                          <button
                            className="btn btn--primary btn--xs"
                            type="submit"
                            disabled={savingEdit}
                          >
                            {savingEdit ? 'Menyimpan...' : 'Simpan perubahan'}
                          </button>
                          <button
                            className="btn btn--ghost btn--xs"
                            type="button"
                            disabled={savingEdit}
                            onClick={() => {
                              setEditingId(null);
                              setEditError('');
                            }}
                          >
                            Batal
                          </button>
                        </div>
                      </form>
                    ) : (
                      <>
                        <MarkdownView content={section.content} />
                        <div
                          className="regen-panel"
                          id={`regen-${section.id}`}
                          hidden={!isRegenOpen}
                        >
                          <form
                            className="regen-form"
                            onSubmit={(event) => {
                              void handleRegenerate(event, section);
                            }}
                            noValidate
                          >
                            <label className="field__label" htmlFor={`regen-input-${section.id}`}>
                              Arahan regenerate (opsional)
                            </label>
                            <input
                              className="input"
                              id={`regen-input-${section.id}`}
                              type="text"
                              maxLength={240}
                              autoComplete="off"
                              value={regenInstructions[section.id] ?? ''}
                              placeholder="Contoh: buat daftar fitur lebih ringkas dan tambahkan kriteria keberhasilan."
                              onChange={(event) => {
                                const val = event.target.value;
                                setRegenInstructions((prev) => ({
                                  ...prev,
                                  [section.id]: val
                                }));
                              }}
                            />
                            <p className="field__hint">
                              Regenerate menyusun ulang bagian ini memakai provider AI. Bagian lain
                              tidak ikut berubah. Ketik arahan atau kosongkan untuk variasi kalimat
                              dan urutan penekanan.
                            </p>
                            <div className="regen-form__actions">
                              <button className="btn btn--primary btn--xs" type="submit">
                                Buat ulang bagian
                              </button>
                              <button
                                className="btn btn--ghost btn--xs"
                                type="button"
                                onClick={() => setRegenOpenId(null)}
                              >
                                Batal
                              </button>
                            </div>
                          </form>
                        </div>
                      </>
                    )}
                  </section>
                );
              })}
            </div>
          </div>
        </div>

        <ExportDialog
          open={exportOpen}
          onClose={() => setExportOpen(false)}
          prd={prd}
          sections={displaySections}
          versionNumber={displayVersion}
          initialTab={exportTab}
        />

        <AppFooter />
      </div>
    </div>
  );
}
