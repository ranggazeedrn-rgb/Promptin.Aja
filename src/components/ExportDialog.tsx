import {
  Check,
  Copy,
  Eye,
  FileCode,
  FileText,
  RotateCcw,
  Sparkles
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { usePrdStore } from '../hooks/usePrdStore';
import { useToast } from '../hooks/useToast';
import { useWorkspaceMode } from '../hooks/useWorkspaceMode';
import { copyText, downloadMarkdownFile } from '../lib/clipboard';
import {
  buildDesignPromptForAgent,
  buildFullstackPromptAfterAcc,
  ensureAgentsDesignFirstGate,
  ensureDesignFirstGate
} from '../lib/design-first-gate';
import {
  buildExportDoc,
  buildSampleDesignCanvasHtml,
  DESIGN_STYLE_PRESETS
} from '../lib/export-builders';
import {
  requestAgentExport,
  requestDesignCanvas,
  requestDesignExport
} from '../services/api';
import type {
  DesignStylePreset,
  ExportDocument,
  ExportKind,
  PrdDocument,
  PrdSection
} from '../types';
import { Dialog } from './Dialog';
import { LatticeLoader } from './ui/LatticeLoader';
import { SpatialDesignCanvas } from './SpatialDesignCanvas';

interface ExportDialogProps {
  open: boolean;
  onClose: () => void;
  prd: PrdDocument;
  sections: PrdSection[];
  versionNumber: number;
  initialTab?: ExportKind;
}

type DesignViewMode = 'doc' | 'canvas';

const ALL_TABS: ReadonlyArray<{
  kind: ExportKind;
  label: string;
  desc: string;
  devOnly?: boolean;
  deterministic?: boolean;
}> = [
  {
    kind: 'prd',
    label: 'PRD.md',
    desc: 'Dokumen spesifikasi produk lengkap tersimpan yang siap dipakai tim pengembang.',
    deterministic: true
  },
  {
    kind: 'design',
    label: 'DESIGN.md',
    desc: 'Sistem desain, tipografi, warna, aturan layout visual, serta Live Design Canvas.'
  },
  {
    kind: 'tasks',
    label: 'TASKS.md',
    desc: 'Prompt siap pakai bertahap dengan checklist verifikasi untuk AI coding tools.',
    deterministic: true
  },
  {
    kind: 'architecture',
    label: 'ARCHITECTURE.md',
    desc: 'Ringkasan arsitektur sistem, tech stack, alur data, dan batasan keamanan.',
    devOnly: true,
    deterministic: true
  },
  {
    kind: 'database',
    label: 'DATABASE.md',
    desc: 'Struktur entitas, aturan kepemilikan data, indeks, dan konsistensi.',
    devOnly: true,
    deterministic: true
  },
  {
    kind: 'api-spec',
    label: 'API_SPEC.md',
    desc: 'Kontrak endpoint, autentikasi, validasi payload, dan format error standar.',
    devOnly: true,
    deterministic: true
  },
  {
    kind: 'agents',
    label: 'AGENTS.md',
    desc: 'Instruksi standar untuk coding agent seperti Copilot, Cursor, Roo, dan Codex.',
    devOnly: true
  },
  {
    kind: 'claude',
    label: 'CLAUDE.md',
    desc: 'Pedoman alur kerja dan konfigurasi runtime untuk Claude Code di terminal.',
    devOnly: true
  }
];

export function ExportDialog({
  open,
  onClose,
  prd,
  sections,
  versionNumber,
  initialTab = 'prd'
}: ExportDialogProps) {
  const { setQuotaFromServer } = usePrdStore();
  const { showToast } = useToast();
  const { isDeveloperMode } = useWorkspaceMode();
  const visibleTabs = isDeveloperMode ? ALL_TABS : ALL_TABS.filter((tab) => !tab.devOnly);
  const [active, setActive] = useState<ExportKind>(initialTab);
  const [designPreset, setDesignPreset] = useState<DesignStylePreset | null>(null);
  const [designDirection, setDesignDirection] = useState('');
  const [loadingKind, setLoadingKind] = useState<ExportKind | null>(null);
  const [generatedDocs, setGeneratedDocs] = useState<Partial<Record<ExportKind, ExportDocument>>>({});

  // Live Design Canvas state (never auto-generated on tab open)
  const [designViewMode, setDesignViewMode] = useState<DesignViewMode>('doc');
  const [canvasHtml, setCanvasHtml] = useState('');
  const [canvasRevision, setCanvasRevision] = useState('');
  const [canvasLoading, setCanvasLoading] = useState(false);
  const [canvasError, setCanvasError] = useState<string | null>(null);
  const [copiedPromptKey, setCopiedPromptKey] = useState<'design' | 'build' | null>(null);

  // Reset generated docs & canvas when switching to a different PRD or version
  useEffect(() => {
    setGeneratedDocs({});
    setDesignPreset(null);
    setDesignDirection('');
    setCanvasHtml('');
    setCanvasRevision('');
    setCanvasError(null);
  }, [prd.id, versionNumber]);

  // Sync initial tab when dialog opens without triggering any AI calls
  useEffect(() => {
    if (!open) return;
    const isAllowed = visibleTabs.some((t) => t.kind === initialTab);
    setActive(isAllowed ? initialTab : 'prd');
    setLoadingKind(null);
    setDesignViewMode('doc');
    setCanvasError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialTab, isDeveloperMode]);

  // Fall back cleanly to PRD.md when switching to Simple Mode while viewing a dev-only tab
  useEffect(() => {
    if (!visibleTabs.some((t) => t.kind === active)) {
      setActive('prd');
    }
  }, [active, visibleTabs]);

  const activeTabMeta = visibleTabs.find((t) => t.kind === active) || visibleTabs[0];
  const isDeterministicTab = Boolean(activeTabMeta.deterministic);

  // Deterministic docs (PRD.md, TASKS.md, ARCHITECTURE.md, DATABASE.md, API_SPEC.md) render directly without AI calls
  const deterministicDoc = isDeterministicTab
    ? buildExportDoc(active, prd, sections, versionNumber)
    : null;
  const activeGeneratedDoc = generatedDocs[active];
  const hasDoc = isDeterministicTab ? true : Boolean(activeGeneratedDoc);
  const doc: ExportDocument | null = isDeterministicTab ? deterministicDoc : activeGeneratedDoc || null;
  const isLoading = loadingKind === active;
  const isCanvasMode = active === 'design' && designViewMode === 'canvas';

  const designSummaryDoc =
    generatedDocs.design ||
    buildExportDoc('design', prd, sections, versionNumber, {
      stylePreset: designPreset,
      direction: designDirection
    });

  const canGenerateDesign =
    Boolean(designPreset || designDirection.trim()) && loadingKind !== 'design';

  const handleTabSelect = (kind: ExportKind) => {
    setActive(kind);
  };

  const handlePresetClick = (preset: DesignStylePreset) => {
    setDesignPreset((prev) => (prev === preset ? null : preset));
  };

  const handleGenerateDesign = async (event?: FormEvent) => {
    if (event) event.preventDefault();
    if (!canGenerateDesign) return;

    const presetToApply = designPreset;
    const directionToApply = designDirection.trim();

    setLoadingKind('design');
    try {
      if (prd.sample) {
        const sampleDoc = buildExportDoc('design', prd, sections, versionNumber, {
          stylePreset: presetToApply,
          direction: directionToApply
        });
        setGeneratedDocs((prev) => ({ ...prev, design: sampleDoc }));
        showToast('DESIGN.md berhasil disusun dari draf contoh.');
        return;
      }

      const activeSlotId = localStorage.getItem('promptin_active_model_slot') || undefined;
      const res = await requestDesignExport({
        title: prd.title,
        projectType: prd.projectType,
        sections,
        stylePreset: presetToApply,
        direction: directionToApply,
        prdId: prd.sample ? undefined : prd.id,
        slotId: activeSlotId
      });

      const base = buildExportDoc('design', prd, sections, versionNumber, {
        stylePreset: presetToApply,
        direction: directionToApply
      });

      const newDoc: ExportDocument = {
        kind: 'design',
        filename: res?.filename || base.filename,
        label: base.label,
        description: base.description,
        content: ensureDesignFirstGate(res?.content?.trim() || base.content, {
          title: prd.title,
          prdId: prd.id
        })
      };

      setGeneratedDocs((prev) => ({ ...prev, design: newDoc }));
      showToast('DESIGN.md berhasil disusun.');
    } catch {
      showToast('Layanan AI sedang sibuk, menyusun draf DESIGN.md dari struktur PRD.');
      const fallback = buildExportDoc('design', prd, sections, versionNumber, {
        stylePreset: presetToApply,
        direction: directionToApply
      });
      setGeneratedDocs((prev) => ({ ...prev, design: fallback }));
    } finally {
      setLoadingKind((prev) => (prev === 'design' ? null : prev));
    }
  };

  const handleGenerateCanvas = async (event?: FormEvent) => {
    if (event) event.preventDefault();
    if (canvasLoading) return;

    const presetToApply = designPreset;
    const directionToApply = designDirection.trim();
    const revisionToApply = canvasRevision.trim();

    setCanvasError(null);
    setCanvasLoading(true);

    try {
      if (prd.sample) {
        const sampleHtml = buildSampleDesignCanvasHtml(
          prd,
          presetToApply,
          directionToApply,
          revisionToApply
        );
        setCanvasHtml(sampleHtml);
        showToast('Pratinjau Live Design Canvas contoh siap.');
        return;
      }

      const activeSlotId = localStorage.getItem('promptin_active_model_slot') || undefined;
      const res = await requestDesignCanvas({
        title: prd.title,
        projectType: prd.projectType,
        sections,
        stylePreset: presetToApply,
        direction: directionToApply,
        designMd: designSummaryDoc.content,
        revisionPrompt: revisionToApply,
        slotId: activeSlotId
      });

      if (res.quota) {
        setQuotaFromServer(res.quota);
      }
      setCanvasHtml(res.html);
      showToast(
        canvasHtml ? 'Live Design Canvas diperbarui.' : 'Live Design Canvas berhasil dibuat.'
      );
    } catch (error) {
      const msg =
        error instanceof Error && error.message
          ? error.message
          : 'Gagal merender Live Design Canvas. Silakan coba lagi.';
      setCanvasError(msg);
      showToast(msg);
    } finally {
      setCanvasLoading(false);
    }
  };

  const handleGenerateAgentDoc = async (kind: 'agents' | 'claude') => {
    const tabInfo = ALL_TABS.find((t) => t.kind === kind);
    const label = tabInfo?.label || kind.toUpperCase();

    setLoadingKind(kind);
    try {
      if (prd.sample) {
        const sampleDoc = buildExportDoc(kind, prd, sections, versionNumber);
        setGeneratedDocs((prev) => ({ ...prev, [kind]: sampleDoc }));
        showToast(`${label} berhasil disusun dari draf contoh.`);
        return;
      }

      const activeSlotId = localStorage.getItem('promptin_active_model_slot') || undefined;
      const res = await requestAgentExport({
        format: kind,
        title: prd.title,
        projectType: prd.projectType,
        sections,
        prdId: prd.sample ? undefined : prd.id,
        slotId: activeSlotId
      });

      const base = buildExportDoc(kind, prd, sections, versionNumber);
      const newDoc: ExportDocument = {
        kind,
        filename: res?.filename || base.filename,
        label: base.label,
        description: base.description,
        content: ensureAgentsDesignFirstGate(res?.content?.trim() || base.content, prd.id)
      };

      setGeneratedDocs((prev) => ({ ...prev, [kind]: newDoc }));
      showToast(`${label} berhasil disusun.`);
    } catch {
      showToast(`Layanan AI sedang sibuk, menyusun draf ${label} dari struktur PRD.`);
      const fallback = buildExportDoc(kind, prd, sections, versionNumber);
      setGeneratedDocs((prev) => ({ ...prev, [kind]: fallback }));
    } finally {
      setLoadingKind((prev) => (prev === kind ? null : prev));
    }
  };

  const handleCopy = () => {
    if (isCanvasMode) {
      if (!canvasHtml) return;
      copyText(canvasHtml)
        .then(() => {
          showToast('Kode HTML Live Design Canvas disalin ke papan klip.');
        })
        .catch(() => {
          showToast('Gagal menyalin HTML otomatis.');
        });
      return;
    }

    if (!doc) return;
    copyText(doc.content)
      .then(() => {
        showToast(`${doc.filename} disalin ke papan klip.`);
      })
      .catch(() => {
        showToast('Gagal menyalin otomatis. Pilih teks pratinjau lalu salin manual.');
      });
  };

  const handleDownload = () => {
    if (!doc) return;
    downloadMarkdownFile(doc.filename, doc.content);
    showToast(`${doc.filename} diunduh.`);
  };

  const handleCopyDesignDoc = () => {
    copyText(designSummaryDoc.content)
      .then(() => {
        showToast('DESIGN.md disalin ke papan klip.');
      })
      .catch(() => {
        showToast('Gagal menyalin DESIGN.md otomatis.');
      });
  };

  const handleDownloadDesignDoc = () => {
    downloadMarkdownFile(designSummaryDoc.filename, designSummaryDoc.content);
    showToast(`${designSummaryDoc.filename} diunduh.`);
  };

  const handleCopyGatePrompt = (mode: 'design' | 'build') => {
    const text =
      mode === 'design'
        ? buildDesignPromptForAgent({
            title: prd.title,
            prdId: prd.id,
            hasRealPrd: !prd.sample
          })
        : buildFullstackPromptAfterAcc({
            title: prd.title,
            prdId: prd.id,
            hasRealPrd: !prd.sample
          });
    copyText(text)
      .then(() => {
        setCopiedPromptKey(mode);
        showToast(
          mode === 'design' ? 'Prompt Desain Tersalin.' : 'Prompt lanjut build tersalin.'
        );
        window.setTimeout(() => {
          setCopiedPromptKey((curr) => (curr === mode ? null : curr));
        }, 1800);
      })
      .catch(() => {
        showToast('Gagal menyalin prompt otomatis.');
      });
  };

  const handleCopyCanvasHtml = () => {
    if (!canvasHtml) return;
    copyText(canvasHtml)
      .then(() => {
        showToast('HTML Live Design Canvas disalin ke papan klip.');
      })
      .catch(() => {
        showToast('Gagal menyalin HTML otomatis.');
      });
  };

  const handleDownloadCanvasHtml = () => {
    if (!canvasHtml) return;
    const safeSlug =
      prd.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'promptin-aja';
    const filename = `${safeSlug}-canvas.html`;
    const blob = new Blob([canvasHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);
    showToast(`${filename} diunduh.`);
  };

  return (
    <>
      <Dialog
        open={open && !isCanvasMode}
        onClose={onClose}
        eyebrow={`EKSPOR · VERSI ${versionNumber}${prd.sample ? ' · CONTOH' : ''}`}
        title="Ekspor dokumen PRD & Desain"
        footer={
          <div className="export-dialog__foot">
            <button className="btn btn--ghost btn--sm" type="button" onClick={onClose}>
              Tutup
            </button>
            <button
              className="btn btn--outline btn--sm"
              type="button"
              disabled={!hasDoc || isLoading}
              onClick={handleCopy}
              title={!hasDoc ? 'Dokumen belum dibuat' : undefined}
            >
              Salin
            </button>
            <button
              className="btn btn--primary btn--sm"
              type="button"
              disabled={!hasDoc || isLoading}
              onClick={handleDownload}
              title={!hasDoc ? 'Dokumen belum dibuat' : undefined}
            >
              {hasDoc && doc ? `Unduh ${doc.filename}` : `Unduh ${activeTabMeta.label}`}
            </button>
          </div>
        }
      >
        <div className="dialog__body">
          <div className="export-tabs" role="group" aria-label="Pilih dokumen ekspor">
            {visibleTabs.map((tab) => (
              <button
                key={tab.kind}
                className={`export-tab${tab.devOnly ? ' mode-tab-enter' : ''}`}
                type="button"
                aria-pressed={tab.kind === active ? 'true' : 'false'}
                onClick={() => handleTabSelect(tab.kind)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Mode toggle inside DESIGN.md tab */}
          {active === 'design' && (
            <div className="design-mode-bar">
              <div
                className="analytics-segmented"
                role="tablist"
                aria-label="Mode perancangan DESIGN.md"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={designViewMode === 'doc'}
                  className={`analytics-seg-btn${designViewMode === 'doc' ? ' is-active' : ''}`}
                  onClick={() => setDesignViewMode('doc')}
                >
                  <FileText size={13} aria-hidden="true" />
                  Dokumen DESIGN.md
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={designViewMode === 'canvas'}
                  className={`analytics-seg-btn${designViewMode === 'canvas' ? ' is-active' : ''}`}
                  onClick={() => setDesignViewMode('canvas')}
                >
                  <Eye size={13} aria-hidden="true" />
                  Live Design Canvas
                </button>
              </div>
              <span className="design-mode-bar__hint">
                Buka ruang kerja spatial canvas penuh layar tanpa auto-generate.
              </span>
            </div>
          )}

          {/* Tab DESIGN.md Document Controls */}
            {active === 'design' && (
              <form
                key="design-gen-panel"
                className="design-gen tab-panel-enter"
                onSubmit={handleGenerateDesign}
                noValidate
              >
                <div className="design-gen__head">
                  <span className="mono design-gen__label">PRESET GAYA VISUAL</span>
                  <span className="design-gen__hint">
                    Pilih minimal 1 preset atau isi arahan manual untuk mengaktifkan tombol.
                  </span>
                </div>
                <div
                  className="design-gen__presets"
                  role="group"
                  aria-label="Pilih preset gaya DESIGN.md"
                >
                  {DESIGN_STYLE_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      className="design-gen__preset"
                      aria-pressed={designPreset === preset.id ? 'true' : 'false'}
                      disabled={isLoading}
                      onClick={() => handlePresetClick(preset.id)}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <div className="design-gen__row">
                  <input
                    className="input"
                    type="text"
                    maxLength={240}
                    value={designDirection}
                    onChange={(event) => setDesignDirection(event.target.value)}
                    placeholder="Arahan manual: misal nuansa hijau sage, kartu tabel rapat, ramah mobile..."
                    aria-label="Arahan gaya visual tambahan"
                  />
                  <button
                    className="btn btn--outline btn--sm"
                    type="submit"
                    disabled={!canGenerateDesign}
                  >
                    {isLoading ? (
                      'Menyusun...'
                    ) : hasDoc ? (
                      <>
                        <RotateCcw size={14} style={{ marginRight: '0.35rem' }} />
                        Buat Ulang DESIGN.md
                      </>
                    ) : (
                      <>
                        <Sparkles size={14} style={{ marginRight: '0.35rem' }} />
                        Buat DESIGN.md
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}

            {/* Loading state indicator */}
            {isLoading && (
              <div className="export-loading-state tab-panel-enter">
                <LatticeLoader
                  grid={4}
                  autoCycle
                  cyclePatterns={['sweep', 'pulse', 'rain']}
                  shape="round"
                  color="#4338ca"
                  cellSize={5}
                  gap={2}
                  fontSize={13}
                  label={`Menyusun ${activeTabMeta.label} melalui AI...`}
                />
              </div>
            )}

            {/* Empty state when document is not yet generated */}
            {!hasDoc && !isLoading && (
              <div className="export-empty-state tab-panel-enter">
                {active === 'design' ? (
                  <FileCode size={36} className="export-empty-state__icon" />
                ) : (
                  <FileText size={36} className="export-empty-state__icon" />
                )}
                <h4 className="export-empty-state__title">Belum dibuat</h4>
                <p className="export-empty-state__desc">
                  {active === 'design'
                    ? 'Pilih salah satu preset gaya di atas atau ketik arahan visual manual, lalu klik tombol "Buat DESIGN.md" untuk menyusun dokumen ini.'
                    : `Dokumen ${activeTabMeta.label} belum dibuat untuk PRD versi ini. Klik tombol di bawah untuk menyusun dokumen ini.`}
                </p>
                {active !== 'design' && (
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={() => void handleGenerateAgentDoc(active as 'agents' | 'claude')}
                  >
                    <Sparkles size={14} style={{ marginRight: '0.35rem' }} />
                    Buat {activeTabMeta.label}
                  </button>
                )}
              </div>
            )}

            {/* Generated Document Content Preview */}
            {hasDoc && !isLoading && doc && (
              <div key={`panel-${active}`} id="export-panel" className="tab-panel-enter">
                {(active === 'agents' || active === 'claude') && (
                  <div className="export-doc-header">
                    <p className="export-note" id="export-desc">
                      {doc.description}
                    </p>
                    <button
                      type="button"
                      className="btn btn--outline btn--sm"
                      disabled={isLoading}
                      onClick={() => void handleGenerateAgentDoc(active)}
                    >
                      <RotateCcw size={14} style={{ marginRight: '0.35rem' }} />
                      Buat Ulang {activeTabMeta.label}
                    </button>
                  </div>
                )}
                {active !== 'agents' && active !== 'claude' && (
                  <p className="export-note" id="export-desc">
                    {doc.description}
                  </p>
                )}
                {active === 'design' && (
                  <div className="mb-3 rounded-xl border border-[#c7d2fe] bg-[#eef2ff]/65 p-3 space-y-2">
                    <p className="font-sans text-xs text-[#1e1b4b] leading-relaxed">
                      <strong>Design-First Gate:</strong> Salin prompt agar agen merancang frame di Live Design Canvas dulu dan berhenti meminta ACC sebelum menulis file lokal.
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopyGatePrompt('design')}
                        className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-full bg-[#4338ca] text-white text-xs font-medium hover:bg-[#312e81] transition cursor-pointer"
                      >
                        {copiedPromptKey === 'design' ? (
                          <Check size={14} aria-hidden="true" />
                        ) : (
                          <Copy size={14} aria-hidden="true" />
                        )}
                        <span>
                          {copiedPromptKey === 'design'
                            ? 'Prompt Desain Tersalin'
                            : 'Salin Prompt Desain → OpenCode'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopyGatePrompt('build')}
                        className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-full border border-[#c7d2fe] bg-white text-[#3730a3] text-xs font-medium hover:border-[#4338ca] transition cursor-pointer"
                      >
                        {copiedPromptKey === 'build' ? (
                          <Check size={14} aria-hidden="true" />
                        ) : (
                          <Copy size={14} aria-hidden="true" />
                        )}
                        <span>
                          {copiedPromptKey === 'build'
                            ? 'Prompt Build Tersalin'
                            : 'Salin Prompt Lanjut Build (Setelah ACC)'}
                        </span>
                      </button>
                    </div>
                  </div>
                )}
                <pre
                  className="export-preview"
                  tabIndex={0}
                  aria-label={`Pratinjau ${doc.filename}`}
                >
                  {doc.content}
                </pre>
                <div className="export-meta">
                  <span>{doc.filename}</span>
                  <span>
                    {doc.content.length.toLocaleString('id-ID')} karakter · versi {versionNumber}
                  </span>
                </div>
              </div>
            )}
        </div>
      </Dialog>

      <SpatialDesignCanvas
        open={open && isCanvasMode}
        onClose={() => setDesignViewMode('doc')}
        prd={prd}
        sections={sections}
        presetId={designPreset}
        onSelectPreset={(nextPreset) => setDesignPreset(nextPreset)}
        direction={designDirection}
        designMd={designSummaryDoc.content}
        canvasHtml={canvasHtml}
        canvasRevision={canvasRevision}
        onChangeRevision={setCanvasRevision}
        canvasLoading={canvasLoading}
        canvasError={canvasError}
        onGenerate={handleGenerateCanvas}
        onCopyDesignMd={handleCopyDesignDoc}
        onDownloadDesignMd={handleDownloadDesignDoc}
        onCopyHtml={handleCopyCanvasHtml}
        onDownloadHtml={handleDownloadCanvasHtml}
      />
    </>
  );
}
