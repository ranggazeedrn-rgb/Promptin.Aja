import { useEffect, useState, type FormEvent } from 'react';
import { FileCode, FileText, RotateCcw, Sparkles } from 'lucide-react';
import { useToast } from '../hooks/useToast';
import { copyText, downloadMarkdownFile } from '../lib/clipboard';
import { buildExportDoc, DESIGN_STYLE_PRESETS } from '../lib/export-builders';
import { requestAgentExport, requestDesignExport } from '../services/api';
import type {
  DesignStylePreset,
  ExportDocument,
  ExportKind,
  PrdDocument,
  PrdSection
} from '../types';
import { Dialog } from './Dialog';

interface ExportDialogProps {
  open: boolean;
  onClose: () => void;
  prd: PrdDocument;
  sections: PrdSection[];
  versionNumber: number;
  initialTab?: ExportKind;
}

const TABS: ReadonlyArray<{ kind: ExportKind; label: string; desc: string }> = [
  {
    kind: 'prd',
    label: 'PRD.md',
    desc: 'Dokumen spesifikasi produk lengkap tersimpan yang siap dipakai tim pengembang.'
  },
  {
    kind: 'design',
    label: 'DESIGN.md',
    desc: 'Sistem desain, tipografi, warna, dan aturan layout visual untuk UI/UX.'
  },
  {
    kind: 'agents',
    label: 'AGENTS.md',
    desc: 'Instruksi standar untuk coding agent seperti Copilot, Cursor, Roo, dan Codex.'
  },
  {
    kind: 'claude',
    label: 'CLAUDE.md',
    desc: 'Pedoman alur kerja dan konfigurasi runtime untuk Claude Code di terminal.'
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
  const { showToast } = useToast();
  const [active, setActive] = useState<ExportKind>(initialTab);
  const [designPreset, setDesignPreset] = useState<DesignStylePreset | null>(null);
  const [designDirection, setDesignDirection] = useState('');
  const [loadingKind, setLoadingKind] = useState<ExportKind | null>(null);
  const [generatedDocs, setGeneratedDocs] = useState<Partial<Record<ExportKind, ExportDocument>>>({});

  // Reset generated docs when switching to a different PRD or version
  useEffect(() => {
    setGeneratedDocs({});
    setDesignPreset(null);
    setDesignDirection('');
  }, [prd.id, versionNumber]);

  // Sync initial tab when dialog opens without triggering any AI calls
  useEffect(() => {
    if (!open) return;
    setActive(initialTab);
    setLoadingKind(null);
  }, [open, initialTab]);

  const activeTabMeta = TABS.find((t) => t.kind === active) || TABS[0];

  // PRD.md is deterministic and always available from active PRD data without calling AI
  const prdDoc = buildExportDoc('prd', prd, sections, versionNumber);
  const activeGeneratedDoc = generatedDocs[active];
  const hasDoc = active === 'prd' ? true : Boolean(activeGeneratedDoc);
  const doc: ExportDocument | null = active === 'prd' ? prdDoc : activeGeneratedDoc || null;
  const isLoading = loadingKind === active;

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

    const presetToApply = designPreset || 'otomatis';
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

      const res = await requestDesignExport({
        title: prd.title,
        projectType: prd.projectType,
        sections,
        stylePreset: presetToApply,
        direction: directionToApply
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
        content: res?.content?.trim() || base.content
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

  const handleGenerateAgentDoc = async (kind: 'agents' | 'claude') => {
    const tabInfo = TABS.find((t) => t.kind === kind);
    const label = tabInfo?.label || kind.toUpperCase();

    setLoadingKind(kind);
    try {
      if (prd.sample) {
        const sampleDoc = buildExportDoc(kind, prd, sections, versionNumber);
        setGeneratedDocs((prev) => ({ ...prev, [kind]: sampleDoc }));
        showToast(`${label} berhasil disusun dari draf contoh.`);
        return;
      }

      const res = await requestAgentExport({
        format: kind,
        title: prd.title,
        projectType: prd.projectType,
        sections
      });

      const base = buildExportDoc(kind, prd, sections, versionNumber);
      const newDoc: ExportDocument = {
        kind,
        filename: res?.filename || base.filename,
        label: base.label,
        description: base.description,
        content: res?.content?.trim() || base.content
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

  return (
    <Dialog
      open={open}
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
          {TABS.map((tab) => (
            <button
              key={tab.kind}
              className="export-tab"
              type="button"
              aria-pressed={tab.kind === active ? 'true' : 'false'}
              onClick={() => handleTabSelect(tab.kind)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab DESIGN.md Controls */}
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
            <div className="design-gen__presets" role="group" aria-label="Pilih preset gaya DESIGN.md">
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
            <div className="spinner" aria-hidden="true" />
            <p className="export-loading-state__text">
              Menyusun {activeTabMeta.label} melalui AI...
            </p>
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
            {active !== 'design' && active !== 'prd' && (
              <div className="export-doc-header">
                <p className="export-note" id="export-desc">
                  {doc.description}
                </p>
                <button
                  type="button"
                  className="btn btn--outline btn--sm"
                  disabled={isLoading}
                  onClick={() => void handleGenerateAgentDoc(active as 'agents' | 'claude')}
                >
                  <RotateCcw size={14} style={{ marginRight: '0.35rem' }} />
                  Buat Ulang {activeTabMeta.label}
                </button>
              </div>
            )}
            {(active === 'design' || active === 'prd') && (
              <p className="export-note" id="export-desc">
                {doc.description}
              </p>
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
  );
}
