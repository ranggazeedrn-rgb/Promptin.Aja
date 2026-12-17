import { useEffect, useRef, useState, type FormEvent } from 'react';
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

const TABS: ReadonlyArray<{ kind: ExportKind; label: string }> = [
  { kind: 'prd', label: 'PRD.md' },
  { kind: 'design', label: 'DESIGN.md' },
  { kind: 'agents', label: 'AGENTS.md' },
  { kind: 'claude', label: 'CLAUDE.md' }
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
  const [designPreset, setDesignPreset] = useState<DesignStylePreset>('otomatis');
  const [designDirection, setDesignDirection] = useState('');
  const [appliedPreset, setAppliedPreset] = useState<DesignStylePreset>('otomatis');
  const [appliedDirection, setAppliedDirection] = useState('');
  const [loadingKind, setLoadingKind] = useState<ExportKind | null>(null);
  const [cacheVersion, setCacheVersion] = useState(0);
  const cacheRef = useRef<Map<string, ExportDocument>>(new Map());

  const makeCacheKey = (
    kind: ExportKind,
    preset: DesignStylePreset = appliedPreset,
    direction: string = appliedDirection
  ): string => {
    const base = `${prd.id || 'sample'}:v${versionNumber}:${kind}`;
    if (kind !== 'design') return base;
    return `${base}:${preset}:${direction.trim().toLowerCase()}`;
  };

  const fetchDesignDoc = async (preset: DesignStylePreset, direction: string) => {
    setAppliedPreset(preset);
    setAppliedDirection(direction);
    if (prd.sample) {
      showToast('DESIGN.md diperbarui sesuai preset gaya.');
      return;
    }

    const key = makeCacheKey('design', preset, direction);
    if (cacheRef.current.has(key)) {
      setCacheVersion((prev) => prev + 1);
      return;
    }

    setLoadingKind('design');
    try {
      const res = await requestDesignExport({
        title: prd.title,
        projectType: prd.projectType,
        sections,
        stylePreset: preset,
        direction
      });
      if (res?.content?.trim()) {
        const base = buildExportDoc('design', prd, sections, versionNumber, {
          stylePreset: preset,
          direction
        });
        cacheRef.current.set(key, {
          kind: 'design',
          filename: res.filename || base.filename,
          label: base.label,
          description: base.description,
          content: res.content.trim()
        });
        setCacheVersion((prev) => prev + 1);
      }
    } catch {
      showToast('Layanan AI sedang sibuk, menampilkan draf DESIGN.md dari struktur PRD.');
    } finally {
      setLoadingKind((prev) => (prev === 'design' ? null : prev));
    }
  };

  useEffect(() => {
    if (!open) return;
    setActive(initialTab);
    setDesignPreset('otomatis');
    setDesignDirection('');
    setAppliedPreset('otomatis');
    setAppliedDirection('');
    setLoadingKind(null);

    if (initialTab === 'design' && !prd.sample) {
      void fetchDesignDoc('otomatis', '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, prd.id, versionNumber, initialTab]);

  const currentDoc = (): ExportDocument => {
    const key = makeCacheKey(active, appliedPreset, appliedDirection);
    const cached = cacheRef.current.get(key);
    if (cached) return cached;
    return buildExportDoc(active, prd, sections, versionNumber, {
      stylePreset: appliedPreset,
      direction: appliedDirection
    });
  };

  const handleTabSelect = async (kind: ExportKind) => {
    setActive(kind);
    if (kind === 'prd' || prd.sample) return;

    if (kind === 'design') {
      await fetchDesignDoc(designPreset, designDirection);
      return;
    }

    const key = makeCacheKey(kind);
    if (cacheRef.current.has(key)) return;

    setLoadingKind(kind);
    try {
      const res = await requestAgentExport({
        format: kind,
        title: prd.title,
        projectType: prd.projectType,
        sections
      });
      if (res?.content?.trim()) {
        const base = buildExportDoc(kind, prd, sections, versionNumber);
        cacheRef.current.set(key, {
          kind,
          filename: res.filename || base.filename,
          label: base.label,
          description: base.description,
          content: res.content.trim()
        });
        setCacheVersion((prev) => prev + 1);
      }
    } catch {
      // Fall back to deterministic template builder when gateway is unavailable
    } finally {
      setLoadingKind((prev) => (prev === kind ? null : prev));
    }
  };

  const handlePresetClick = (preset: DesignStylePreset) => {
    setDesignPreset(preset);
    if (prd.sample) {
      setAppliedPreset(preset);
      setAppliedDirection(designDirection);
    } else {
      void fetchDesignDoc(preset, designDirection);
    }
  };

  const handleDesignGenerateSubmit = (event: FormEvent) => {
    event.preventDefault();
    void fetchDesignDoc(designPreset, designDirection);
  };

  void cacheVersion;
  const doc = currentDoc();
  const isLoading = loadingKind === active;

  const handleCopy = () => {
    copyText(doc.content)
      .then(() => {
        showToast(`${doc.filename} disalin ke papan klip.`);
      })
      .catch(() => {
        showToast('Gagal menyalin otomatis. Pilih teks pratinjau lalu salin manual.');
      });
  };

  const handleDownload = () => {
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
            disabled={isLoading}
            onClick={handleCopy}
          >
            Salin
          </button>
          <button
            className="btn btn--primary btn--sm"
            type="button"
            disabled={isLoading}
            onClick={handleDownload}
          >
            Unduh {doc.filename}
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
              onClick={() => {
                void handleTabSelect(tab.kind);
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {active === 'design' ? (
          <form
            key="design-gen-panel"
            className="design-gen tab-panel-enter"
            onSubmit={handleDesignGenerateSubmit}
            noValidate
          >
            <div className="design-gen__head">
              <span className="mono design-gen__label">PRESET GAYA VISUAL</span>
              <span className="design-gen__hint">
                Pilih arah tampilan untuk menghasilkan DESIGN.md yang konsisten.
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
                placeholder="Arahan opsional: misal nuansa hijau sage, kartu tabel rapat, ramah mobile..."
                aria-label="Arahan gaya visual tambahan"
              />
              <button
                className="btn btn--outline btn--sm"
                type="submit"
                disabled={isLoading}
              >
                {isLoading ? 'Menyusun...' : 'Susun DESIGN.md'}
              </button>
            </div>
          </form>
        ) : null}

        <p key={`note-${active}`} className="export-note tab-panel-enter" id="export-desc">
          {isLoading
            ? `Menyusun ${doc.filename} dari PRD melalui AI...`
            : doc.description}
        </p>
        <div key={`panel-${active}`} id="export-panel" className="tab-panel-enter">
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
      </div>
    </Dialog>
  );
}
