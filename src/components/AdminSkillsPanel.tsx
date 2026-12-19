import { ExternalLink, Eye, FileUp, GitBranch, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { formatDate } from '../lib/formatters';
import {
  createAdminSkill,
  deleteAdminSkill,
  importAdminSkillFromGitHub,
  updateAdminSkill
} from '../services/api';
import type { SkillCategory, SkillDto, StorageMode } from '../types';
import { Dialog } from './Dialog';
import { AgentGate } from './ui/AgentGate';
import { LatticeLoader } from './ui/LatticeLoader';
import { SlideCommit } from './ui/SlideCommit';

const MAX_SKILL_BYTES = 20 * 1024;

const SKILL_CATEGORY_LABELS: Record<SkillCategory, string> = {
  'ui-design': 'ui-design',
  copywriting: 'copywriting',
  architecture: 'architecture',
  general: 'general'
};

const SKILL_CATEGORY_OPTIONS: Array<{ value: SkillCategory; label: string }> = [
  { value: 'ui-design', label: 'ui-design (DESIGN.md & Live Canvas)' },
  { value: 'copywriting', label: 'copywriting (PRD & Teks UI)' },
  { value: 'architecture', label: 'architecture (PRD, AGENTS & CLAUDE)' },
  { value: 'general', label: 'general (Semua output blueprint)' }
];

type CategoryFilter = 'all' | SkillCategory;
type SkillModalState =
  | { type: 'closed' }
  | { type: 'github' }
  | { type: 'manual' }
  | { type: 'view'; skill: SkillDto }
  | { type: 'edit'; skill: SkillDto };

interface AdminSkillsPanelProps {
  skills: SkillDto[];
  onSkillsChange: (updater: (prev: SkillDto[]) => SkillDto[]) => void;
  onStorageMode?: (mode: StorageMode) => void;
  onToast: (message: string) => void;
}

export function AdminSkillsPanel({
  skills,
  onSkillsChange,
  onStorageMode,
  onToast
}: AdminSkillsPanelProps) {
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [modal, setModal] = useState<SkillModalState>({ type: 'closed' });
  const [deleteTarget, setDeleteTarget] = useState<SkillDto | null>(null);
  const [deletingSkill, setDeletingSkill] = useState(false);

  // GitHub import form + AgentGate review
  const [ghUrl, setGhUrl] = useState('');
  const [ghName, setGhName] = useState('');
  const [ghCategory, setGhCategory] = useState<SkillCategory>('ui-design');
  const [ghSubmitting, setGhSubmitting] = useState(false);
  const [ghError, setGhError] = useState<string | null>(null);
  const [pendingGateSkill, setPendingGateSkill] = useState<SkillDto | null>(null);
  const [pendingGateRejected, setPendingGateRejected] = useState(false);

  // Manual / Upload .md form
  const [manualName, setManualName] = useState('');
  const [manualCategory, setManualCategory] = useState<SkillCategory>('general');
  const [manualContent, setManualContent] = useState('');
  const [manualSubmitting, setManualSubmitting] = useState(false);
  const [manualError, setManualError] = useState<string | null>(null);

  // Edit form
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState<SkillCategory>('general');
  const [editContent, setEditContent] = useState('');
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const manualBytes = new TextEncoder().encode(manualContent).length;

  useEffect(() => {
    if (modal.type === 'closed') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setModal({ type: 'closed' });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modal.type]);

  const filteredSkills = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return skills.filter((skill) => {
      if (categoryFilter !== 'all' && skill.category !== categoryFilter) return false;
      if (q) {
        const hay = `${skill.name} ${skill.category} ${skill.content}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [skills, categoryFilter, searchQuery]);

  const activeSkillsCount = skills.filter((s) => s.active).length;

  const openGitHubModal = () => {
    setGhError(null);
    setPendingGateSkill(null);
    setPendingGateRejected(false);
    setModal({ type: 'github' });
  };

  const openManualModal = () => {
    setManualError(null);
    setModal({ type: 'manual' });
  };

  const openEditModal = (skill: SkillDto) => {
    setEditName(skill.name);
    setEditCategory(skill.category);
    setEditContent(skill.content);
    setEditError(null);
    setModal({ type: 'edit', skill });
  };

  const handleImportGitHub = async (event: FormEvent) => {
    event.preventDefault();
    if (ghSubmitting) return;
    const trimmedUrl = ghUrl.trim();
    if (!trimmedUrl) {
      setGhError('Masukkan URL file Markdown dari github.com atau raw.githubusercontent.com.');
      return;
    }

    setGhError(null);
    setGhSubmitting(true);
    try {
      // Import as inactive first so admin explicitly reviews & approves via AgentGate
      const res = await importAdminSkillFromGitHub({
        url: trimmedUrl,
        name: ghName.trim() || undefined,
        category: ghCategory,
        active: false
      });
      if (res.storageMode && onStorageMode) onStorageMode(res.storageMode);
      setPendingGateSkill(res.skill);
      setPendingGateRejected(false);
      setGhUrl('');
      setGhName('');
      onToast(`File "${res.skill.name}" dimuat. Tinjau izin sebelum mengaktifkan.`);
    } catch (error) {
      setGhError(error instanceof Error ? error.message : 'Gagal mengimpor skill dari GitHub.');
    } finally {
      setGhSubmitting(false);
    }
  };

  const closeGitHubModalCleanup = async () => {
    if (pendingGateSkill && pendingGateRejected) {
      try {
        await deleteAdminSkill(pendingGateSkill.id);
        onSkillsChange((prev) => prev.filter((s) => s.id !== pendingGateSkill.id));
      } catch {
        // Ignore cleanup failure
      }
    }
    setPendingGateSkill(null);
    setPendingGateRejected(false);
    setModal({ type: 'closed' });
  };

  const handleFileUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setManualError(null);
    if (file.size > MAX_SKILL_BYTES) {
      setManualError('Ukuran file melebihi batas maksimal 20 KB.');
      return;
    }

    try {
      const text = await file.text();
      const byteLen = new TextEncoder().encode(text).length;
      if (byteLen > MAX_SKILL_BYTES) {
        setManualError('Isi file melebihi batas maksimal 20 KB.');
        return;
      }
      if (!text.trim()) {
        setManualError('File Markdown kosong.');
        return;
      }
      setManualContent(text.trim());
      if (!manualName.trim()) {
        const cleaned = file.name.replace(/\.(md|markdown|txt)$/i, '').replace(/[-_]+/g, ' ').trim();
        if (cleaned.length >= 2) {
          setManualName(cleaned.slice(0, 120));
        }
      }
      setModal({ type: 'manual' });
      onToast(`File "${file.name}" dimuat. Klik Simpan Skill untuk menambahkan.`);
    } catch {
      setManualError('Gagal membaca file teks Markdown.');
    }
  };

  const handleCreateManual = async (event: FormEvent) => {
    event.preventDefault();
    if (manualSubmitting) return;
    const trimmedName = manualName.trim();
    if (trimmedName.length < 2) {
      setManualError('Nama skill minimal 2 karakter.');
      return;
    }
    if (!manualContent.trim()) {
      setManualError('Isi panduan Markdown wajib diisi.');
      return;
    }
    if (manualBytes > MAX_SKILL_BYTES) {
      setManualError('Isi skill melebihi batas maksimal 20 KB.');
      return;
    }

    setManualError(null);
    setManualSubmitting(true);
    try {
      const res = await createAdminSkill({
        name: trimmedName,
        category: manualCategory,
        content: manualContent.trim(),
        active: true
      });
      onSkillsChange((prev) => [res.skill, ...prev.filter((s) => s.id !== res.skill.id)]);
      if (res.storageMode && onStorageMode) onStorageMode(res.storageMode);
      setManualName('');
      setManualContent('');
      setModal({ type: 'closed' });
      onToast(`Skill "${res.skill.name}" tersimpan.`);
    } catch (error) {
      setManualError(error instanceof Error ? error.message : 'Gagal menyimpan skill.');
    } finally {
      setManualSubmitting(false);
    }
  };

  const handleToggleSkill = async (skill: SkillDto) => {
    try {
      const res = await updateAdminSkill(skill.id, { active: !skill.active });
      onSkillsChange((prev) => prev.map((s) => (s.id === skill.id ? res.skill : s)));
      if (res.storageMode && onStorageMode) onStorageMode(res.storageMode);
      onToast(
        res.skill.active
          ? `Skill "${skill.name}" diaktifkan untuk prompt AI.`
          : `Skill "${skill.name}" dinonaktifkan.`
      );
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Gagal mengubah status skill.');
    }
  };

  const handleSaveEdit = async (event: FormEvent, skillId: string) => {
    event.preventDefault();
    if (editSaving) return;
    if (editName.trim().length < 2) {
      setEditError('Nama skill minimal 2 karakter.');
      return;
    }
    if (!editContent.trim()) {
      setEditError('Isi Markdown tidak boleh kosong.');
      return;
    }
    setEditError(null);
    setEditSaving(true);
    try {
      const res = await updateAdminSkill(skillId, {
        name: editName.trim(),
        category: editCategory,
        content: editContent.trim()
      });
      onSkillsChange((prev) => prev.map((s) => (s.id === skillId ? res.skill : s)));
      if (res.storageMode && onStorageMode) onStorageMode(res.storageMode);
      setModal({ type: 'closed' });
      onToast(`Skill "${res.skill.name}" diperbarui.`);
    } catch (error) {
      setEditError(error instanceof Error ? error.message : 'Gagal memperbarui skill.');
    } finally {
      setEditSaving(false);
    }
  };

  const handleDeleteSkill = async (skill: SkillDto) => {
    setDeletingSkill(true);
    try {
      const res = await deleteAdminSkill(skill.id);
      onSkillsChange((prev) => prev.filter((s) => s.id !== skill.id));
      if (res.storageMode && onStorageMode) onStorageMode(res.storageMode);
      onToast(`Skill "${skill.name}" dihapus.`);
      window.setTimeout(() => {
        setDeleteTarget(null);
        setDeletingSkill(false);
      }, 360);
    } catch (error) {
      setDeletingSkill(false);
      onToast(error instanceof Error ? error.message : 'Gagal menghapus skill.');
      throw error;
    }
  };

  return (
    <section
      key="tab-skills"
      id="tab-panel-skills"
      role="tabpanel"
      aria-labelledby="tab-btn-skills"
      className="space-y-5 admin-tab-enter"
    >
      {/* Top Action Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="font-serif text-xl sm:text-2xl font-normal text-[#171717]">
            Skill AI Anti-Slop
          </h2>
          <p className="text-xs sm:text-sm text-[#666666] mt-1 max-w-2xl">
            Panduan Markdown aktif disisipkan ke system prompt saat menyusun PRD, DESIGN.md, dan Live Canvas.{' '}
            <span className="font-mono text-[#171717] tabular-nums">
              ({activeSkillsCount} aktif / {skills.length} total)
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={openGitHubModal}
            className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-full border border-[#e5e5e5] bg-white text-xs font-medium text-[#171717] hover:border-[#171717] transition whitespace-nowrap"
          >
            <GitBranch size={14} aria-hidden="true" />
            <span>Import GitHub URL</span>
          </button>

          <label className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-full border border-[#e5e5e5] bg-white text-xs font-medium text-[#171717] hover:border-[#171717] transition cursor-pointer whitespace-nowrap">
            <FileUp size={14} aria-hidden="true" />
            <span>Upload .md</span>
            <input
              type="file"
              accept=".md,.markdown,.txt,text/markdown,text/plain"
              className="sr-only"
              onChange={handleFileUpload}
            />
          </label>

          <button
            type="button"
            onClick={openManualModal}
            className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-full bg-[#171717] text-white text-xs font-medium hover:bg-[#4338ca] transition whitespace-nowrap"
          >
            <Plus size={14} aria-hidden="true" />
            <span>Tempel Manual</span>
          </button>
        </div>
      </div>

      {/* Category Filters & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5" role="group" aria-label="Filter kategori skill">
          {(
            [
              { id: 'all', label: 'Semua' },
              { id: 'ui-design', label: 'ui-design' },
              { id: 'copywriting', label: 'copywriting' },
              { id: 'architecture', label: 'architecture' },
              { id: 'general', label: 'general' }
            ] as const
          ).map((item) => {
            const active = categoryFilter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setCategoryFilter(item.id)}
                className={`min-h-[40px] px-3.5 rounded-full text-xs font-medium border transition whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#171717] text-white border-[#171717]'
                    : 'bg-white text-[#525252] border-[#e5e5e5] hover:border-[#171717] hover:text-[#171717]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <label className="flex items-center gap-2 min-h-[40px] px-3.5 rounded-full border border-[#e5e5e5] bg-white w-full sm:w-64 focus-within:border-[#4338ca]" htmlFor="skill-search-input">
          <Search size={14} className="text-[#737373] shrink-0" aria-hidden="true" />
          <input
            id="skill-search-input"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari skill..."
            className="w-full text-xs bg-transparent text-[#171717] focus:outline-none placeholder:text-[#8c8c8c]"
          />
        </label>
      </div>

      {/* Skills List */}
      {skills.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#d4d4d4] bg-white p-6 sm:p-8 text-center space-y-2.5">
          <p className="font-serif text-xl text-[#171717]">Belum ada skill AI tersimpan</p>
          <p className="text-xs sm:text-sm text-[#666666] max-w-md mx-auto">
            Impor file Markdown dari GitHub, unggah file <code className="font-mono">.md</code>, atau tempel panduan desain &amp; arsitektur secara manual.
          </p>
        </div>
      ) : filteredSkills.length === 0 ? (
        <div className="rounded-2xl border border-[#e5e5e5] bg-white p-6 text-center space-y-2">
          <p className="font-serif text-lg text-[#171717]">Tidak ada skill yang cocok</p>
          <p className="text-xs text-[#666666]">
            Ubah filter kategori atau kata kunci pencarian.
          </p>
        </div>
      ) : (
        <ul className="grid grid-cols-1 md:grid-cols-2 gap-3.5" aria-label="Daftar skill AI">
          {filteredSkills.map((skill) => {
            return (
              <li
                key={skill.id}
                className={`admin-kpi-card rounded-2xl border border-[#e5e5e5] bg-white p-4 flex flex-col justify-between gap-3 transition ${
                  !skill.active ? 'opacity-75 bg-[#fcfbf9]' : ''
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-[#666666]">
                        <span className="text-[#4338ca] font-medium">
                          {SKILL_CATEGORY_LABELS[skill.category] || skill.category}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className={skill.active ? 'text-[#166534]' : 'text-[#737373]'}>
                          {skill.active ? 'Aktif' : 'Nonaktif'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatDate(skill.updatedAt)}</span>
                      </div>
                      <h3 className="text-sm sm:text-base font-semibold text-[#171717] mt-1 truncate">
                        {skill.name}
                      </h3>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={skill.active}
                      aria-label={`Aktifkan skill ${skill.name}`}
                      onClick={() => {
                        void handleToggleSkill(skill);
                      }}
                      className={`shrink-0 inline-flex items-center gap-2 min-h-[36px] px-2.5 rounded-full border text-xs font-medium transition ${
                        skill.active
                          ? 'bg-[#f0fdf4] border-[#bbf7d0] text-[#166534]'
                          : 'bg-[#f5f5f5] border-[#e5e5e5] text-[#525252]'
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          skill.active ? 'bg-[#16a34a]' : 'bg-[#a3a3a3]'
                        }`}
                        aria-hidden="true"
                      />
                      <span>{skill.active ? 'Aktif' : 'Off'}</span>
                    </button>
                  </div>

                  {skill.sourceUrl ? (
                    <a
                      className="inline-flex items-center gap-1 font-mono text-[11px] text-[#4338ca] hover:underline max-w-full truncate"
                      href={skill.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <ExternalLink size={11} className="shrink-0" aria-hidden="true" />
                      <span className="truncate">{skill.sourceUrl}</span>
                    </a>
                  ) : null}

                  <p className="text-xs text-[#525252] line-clamp-2 font-mono leading-relaxed bg-[#fcfbf9] border border-[#f0ede6] rounded-xl px-3 py-2">
                    {skill.content.slice(0, 180)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#f0ede6]">
                  <button
                    type="button"
                    onClick={() => setModal({ type: 'view', skill })}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl border border-[#e5e5e5] bg-[#fcfbf9] text-xs font-medium text-[#171717] hover:border-[#171717] transition"
                  >
                    <Eye size={13} aria-hidden="true" />
                    <span>Lihat Isi</span>
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditModal(skill)}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl border border-[#e5e5e5] bg-white text-xs font-medium text-[#171717] hover:border-[#171717] transition"
                    >
                      <Pencil size={13} aria-hidden="true" />
                      <span>Edit</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeleteTarget(skill)}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl border border-[#e5e5e5] bg-white text-xs font-medium text-[#b91c1c] hover:border-[#fca5a5] transition"
                    >
                      <Trash2 size={13} aria-hidden="true" />
                      <span>Hapus</span>
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Portal Modal / Mobile Bottom Sheet for GitHub Import, Manual Paste/Upload, View, and Edit */}
      {modal.type !== 'closed' && typeof document !== 'undefined'
        ? createPortal(
            <div
              className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center sm:p-4 bg-[#171717]/45 backdrop-blur-xs"
              role="presentation"
              onClick={(e) => {
                if (e.target === e.currentTarget) {
                  if (modal.type === 'github') {
                    void closeGitHubModalCleanup();
                  } else {
                    setModal({ type: 'closed' });
                  }
                }
              }}
            >
              <div
                role="dialog"
                aria-modal="true"
                className="z-[100] w-full sm:max-w-xl h-auto max-h-[90dvh] flex flex-col bg-white border border-[#e5e5e5] rounded-t-3xl sm:rounded-3xl shadow-[0_24px_64px_rgba(23,23,23,0.18)] overflow-hidden"
              >
                <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-4 border-b border-[#e5e5e5]">
                  <div className="min-w-0">
                    <p className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[#4338ca]">
                      {modal.type === 'github'
                        ? 'IMPORT GITHUB'
                        : modal.type === 'manual'
                          ? 'SKILL BARU'
                          : modal.type === 'edit'
                            ? 'UBAH SKILL'
                            : SKILL_CATEGORY_LABELS[modal.skill.category]}
                    </p>
                    <h3 className="font-serif text-2xl font-normal text-[#171717] mt-0.5 truncate">
                      {modal.type === 'github'
                        ? 'Import Skill dari GitHub URL'
                        : modal.type === 'manual'
                          ? 'Tambah atau Upload Markdown'
                          : modal.type === 'edit'
                            ? modal.skill.name
                            : modal.skill.name}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (modal.type === 'github') {
                        void closeGitHubModalCleanup();
                      } else {
                        setModal({ type: 'closed' });
                      }
                    }}
                    aria-label="Tutup modal"
                    className="w-10 h-10 shrink-0 rounded-full border border-[#e5e5e5] bg-[#fcfbf9] text-[#171717] flex items-center justify-center hover:border-[#171717] transition"
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                </div>

                {modal.type === 'github' ? (
                  pendingGateSkill ? (
                    <div className="flex flex-col min-h-0 flex-1">
                      <div className="overflow-y-auto px-5 py-4 space-y-3">
                        <AgentGate
                          title={`Aktifkan "${pendingGateSkill.name}"?`}
                          sourceLabel={`SUMBER GITHUB · ${pendingGateSkill.category}`}
                          sourceUrl={pendingGateSkill.sourceUrl}
                          summary="Tinjau isi SKILL.md sebelum disisipkan ke prompt sistem AI. Kamu dapat memilih uji coba (disimpan nonaktif) atau aktif global."
                          previewContent={pendingGateSkill.content.slice(0, 1200)}
                          defaultScope="trial"
                          scopes={[
                            {
                              value: 'trial',
                              label: 'Uji coba (nonaktif)',
                              description: 'Simpan ke daftar tanpa memengaruhi prompt pengguna lain dulu.'
                            },
                            {
                              value: 'global',
                              label: 'Aktif global',
                              description: 'Langsung diterapkan pada generasi PRD, DESIGN.md, & Canvas.'
                            }
                          ]}
                          approveLabel="Izinkan"
                          rejectLabel="Tolak"
                          undoLabel="Undo"
                          approvedTitle={`"${pendingGateSkill.name}" diizinkan`}
                          rejectedTitle={`"${pendingGateSkill.name}" ditolak`}
                          surfaceColor="#ffffff"
                          color="#171717"
                          duration={320}
                          radius={22}
                          reversible
                          onApprove={async (scope) => {
                            const activate = scope === 'global';
                            const updated = await updateAdminSkill(pendingGateSkill.id, {
                              active: activate
                            });
                            if (updated.storageMode && onStorageMode) onStorageMode(updated.storageMode);
                            setPendingGateRejected(false);
                            onSkillsChange((prev) => [
                              updated.skill,
                              ...prev.filter((s) => s.id !== updated.skill.id)
                            ]);
                            onToast(
                              activate
                                ? `Skill "${updated.skill.name}" diaktifkan secara global.`
                                : `Skill "${updated.skill.name}" disimpan dalam mode uji coba.`
                            );
                          }}
                          onReject={async () => {
                            await updateAdminSkill(pendingGateSkill.id, { active: false });
                            setPendingGateRejected(true);
                            onSkillsChange((prev) => prev.filter((s) => s.id !== pendingGateSkill.id));
                            onToast(`Skill "${pendingGateSkill.name}" ditolak.`);
                          }}
                          onUndo={async () => {
                            setPendingGateRejected(false);
                            await updateAdminSkill(pendingGateSkill.id, { active: false });
                          }}
                        />
                      </div>
                      <div className="flex items-center justify-end gap-2 px-5 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] border-t border-[#e5e5e5] bg-[#fcfbf9]">
                        <button
                          type="button"
                          onClick={() => {
                            void closeGitHubModalCleanup();
                          }}
                          className="min-h-[42px] px-5 rounded-full bg-[#171717] text-white text-xs font-medium hover:bg-[#4338ca] transition"
                        >
                          Selesai
                        </button>
                      </div>
                    </div>
                  ) : (
                    <form onSubmit={handleImportGitHub} noValidate className="flex flex-col min-h-0 flex-1">
                      <div className="overflow-y-auto px-5 py-4 space-y-3.5">
                        <div>
                          <label className="block text-xs font-semibold text-[#171717] mb-1.5" htmlFor="skill-gh-url">
                            URL File GitHub (.md)
                          </label>
                          <input
                            id="skill-gh-url"
                            type="url"
                            placeholder="https://github.com/owner/repo/blob/main/SKILL.md"
                            value={ghUrl}
                            onChange={(e) => setGhUrl(e.target.value)}
                            className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#e5e5e5] bg-white font-mono text-xs text-[#171717] focus:outline-none focus:border-[#4338ca]"
                          />
                          <p className="text-[11px] text-[#666666] mt-1">
                            Mendukung tautan github.com atau raw.githubusercontent.com (maks. 20 KB). Setelah ditarik, kamu akan meninjau izin lewat AgentGate.
                          </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-semibold text-[#171717] mb-1.5" htmlFor="skill-gh-name">
                              Nama Skill (opsional)
                            </label>
                            <input
                              id="skill-gh-name"
                              type="text"
                              maxLength={120}
                              placeholder="Otomatis dari nama file"
                              value={ghName}
                              onChange={(e) => setGhName(e.target.value)}
                              className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#e5e5e5] bg-white text-xs text-[#171717] focus:outline-none focus:border-[#4338ca]"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-[#171717] mb-1.5" htmlFor="skill-gh-category">
                              Kategori
                            </label>
                            <select
                              id="skill-gh-category"
                              value={ghCategory}
                              onChange={(e) => setGhCategory(e.target.value as SkillCategory)}
                              className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#e5e5e5] bg-white text-xs text-[#171717] focus:outline-none focus:border-[#4338ca]"
                            >
                              {SKILL_CATEGORY_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        {ghSubmitting ? (
                          <div className="rounded-xl border border-[#c7d2fe] bg-[#eef2ff] px-3.5 py-3">
                            <LatticeLoader
                              grid={3}
                              pattern="orbit"
                              shape="round"
                              color="#4338ca"
                              cellSize={5}
                              gap={2}
                              fontSize={12}
                              label="Mengambil SKILL.md dari GitHub..."
                            />
                          </div>
                        ) : null}

                        {ghError ? (
                          <p className="text-xs text-[#b91c1c] bg-[#fef2f2] border border-[#fecaca] rounded-xl px-3.5 py-2.5" role="alert">
                            {ghError}
                          </p>
                        ) : null}
                      </div>

                      <div className="flex items-center justify-end gap-2 px-5 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] border-t border-[#e5e5e5] bg-[#fcfbf9]">
                        <button
                          type="button"
                          onClick={() => setModal({ type: 'closed' })}
                          className="min-h-[42px] px-4 rounded-full border border-[#e5e5e5] bg-white text-xs font-medium text-[#171717]"
                        >
                          Batal
                        </button>
                        <button
                          type="submit"
                          disabled={ghSubmitting}
                          className="min-h-[42px] px-5 rounded-full bg-[#171717] text-white text-xs font-medium hover:bg-[#4338ca] transition disabled:opacity-50"
                        >
                          {ghSubmitting ? 'Menarik File...' : 'Tinjau & Impor'}
                        </button>
                      </div>
                    </form>
                  )
                ) : modal.type === 'manual' ? (
                  <form onSubmit={handleCreateManual} noValidate className="flex flex-col min-h-0 flex-1">
                    <div className="overflow-y-auto px-5 py-4 space-y-3.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-[#171717] mb-1.5" htmlFor="skill-manual-name">
                            Nama Skill
                          </label>
                          <input
                            id="skill-manual-name"
                            type="text"
                            maxLength={120}
                            placeholder="Mis. Editorial UI Anti-Slop"
                            value={manualName}
                            onChange={(e) => setManualName(e.target.value)}
                            className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#e5e5e5] bg-white text-xs text-[#171717] focus:outline-none focus:border-[#4338ca]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#171717] mb-1.5" htmlFor="skill-manual-category">
                            Kategori
                          </label>
                          <select
                            id="skill-manual-category"
                            value={manualCategory}
                            onChange={(e) => setManualCategory(e.target.value as SkillCategory)}
                            className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#e5e5e5] bg-white text-xs text-[#171717] focus:outline-none focus:border-[#4338ca]"
                          >
                            {SKILL_CATEGORY_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <label className="text-xs font-semibold text-[#171717]" htmlFor="skill-manual-content">
                            Isi Markdown ({Math.round((manualBytes / 1024) * 10) / 10} / 20 KB)
                          </label>
                          <label className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-full border border-[#e5e5e5] bg-[#fcfbf9] text-xs font-medium text-[#171717] cursor-pointer hover:border-[#171717] transition">
                            <FileUp size={12} aria-hidden="true" />
                            <span>Pilih File .md</span>
                            <input
                              type="file"
                              accept=".md,.markdown,.txt,text/markdown,text/plain"
                              className="sr-only"
                              onChange={handleFileUpload}
                            />
                          </label>
                        </div>
                        <textarea
                          id="skill-manual-content"
                          rows={7}
                          placeholder="# Aturan Kualitas&#10;- Gunakan tipografi editorial yang kontras..."
                          value={manualContent}
                          onChange={(e) => setManualContent(e.target.value)}
                          className="w-full p-3.5 rounded-xl border border-[#e5e5e5] bg-white font-mono text-xs text-[#171717] focus:outline-none focus:border-[#4338ca]"
                        />
                      </div>

                      {manualError ? (
                        <p className="text-xs text-[#b91c1c] bg-[#fef2f2] border border-[#fecaca] rounded-xl px-3.5 py-2.5" role="alert">
                          {manualError}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex items-center justify-end gap-2 px-5 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] border-t border-[#e5e5e5] bg-[#fcfbf9]">
                      <button
                        type="button"
                        onClick={() => setModal({ type: 'closed' })}
                        className="min-h-[42px] px-4 rounded-full border border-[#e5e5e5] bg-white text-xs font-medium text-[#171717]"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        disabled={manualSubmitting}
                        className="min-h-[42px] px-5 rounded-full bg-[#171717] text-white text-xs font-medium hover:bg-[#4338ca] transition disabled:opacity-50"
                      >
                        {manualSubmitting ? 'Menyimpan...' : 'Simpan Skill'}
                      </button>
                    </div>
                  </form>
                ) : modal.type === 'edit' ? (
                  <form
                    onSubmit={(e) => {
                      void handleSaveEdit(e, modal.skill.id);
                    }}
                    className="flex flex-col min-h-0 flex-1"
                  >
                    <div className="overflow-y-auto px-5 py-4 space-y-3.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-[#171717] mb-1.5" htmlFor="edit-skill-name">
                            Nama Skill
                          </label>
                          <input
                            id="edit-skill-name"
                            type="text"
                            maxLength={120}
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#e5e5e5] bg-white text-xs text-[#171717] focus:outline-none focus:border-[#4338ca]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#171717] mb-1.5" htmlFor="edit-skill-cat">
                            Kategori
                          </label>
                          <select
                            id="edit-skill-cat"
                            value={editCategory}
                            onChange={(e) => setEditCategory(e.target.value as SkillCategory)}
                            className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#e5e5e5] bg-white text-xs text-[#171717] focus:outline-none focus:border-[#4338ca]"
                          >
                            {SKILL_CATEGORY_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#171717] mb-1.5" htmlFor="edit-skill-content">
                          Isi Markdown
                        </label>
                        <textarea
                          id="edit-skill-content"
                          rows={9}
                          value={editContent}
                          onChange={(e) => setEditContent(e.target.value)}
                          className="w-full p-3.5 rounded-xl border border-[#e5e5e5] bg-white font-mono text-xs text-[#171717] focus:outline-none focus:border-[#4338ca]"
                        />
                      </div>

                      {editError ? (
                        <p className="text-xs text-[#b91c1c] bg-[#fef2f2] border border-[#fecaca] rounded-xl px-3.5 py-2.5" role="alert">
                          {editError}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex items-center justify-end gap-2 px-5 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] border-t border-[#e5e5e5] bg-[#fcfbf9]">
                      <button
                        type="button"
                        onClick={() => setModal({ type: 'closed' })}
                        className="min-h-[42px] px-4 rounded-full border border-[#e5e5e5] bg-white text-xs font-medium text-[#171717]"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        disabled={editSaving}
                        className="min-h-[42px] px-5 rounded-full bg-[#171717] text-white text-xs font-medium hover:bg-[#4338ca] transition disabled:opacity-50"
                      >
                        {editSaving ? 'Menyimpan...' : 'Simpan Perubahan'}
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    <div className="overflow-y-auto px-5 py-4 space-y-3">
                      <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-[#666666]">
                        <span>{modal.skill.active ? 'Status: Aktif' : 'Status: Nonaktif'}</span>
                        <span aria-hidden="true">·</span>
                        <span>Diperbarui {formatDate(modal.skill.updatedAt)}</span>
                      </div>
                      <pre className="p-4 rounded-2xl bg-[#fcfbf9] border border-[#e5e5e5] font-mono text-xs text-[#171717] whitespace-pre-wrap break-words leading-relaxed">
                        {modal.skill.content}
                      </pre>
                    </div>
                    <div className="flex items-center justify-end gap-2 px-5 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] border-t border-[#e5e5e5] bg-[#fcfbf9]">
                      <button
                        type="button"
                        onClick={() => openEditModal(modal.skill)}
                        className="min-h-[42px] px-4 rounded-full border border-[#e5e5e5] bg-white text-xs font-medium text-[#171717] hover:border-[#171717] transition"
                      >
                        Edit Skill
                      </button>
                      <button
                        type="button"
                        onClick={() => setModal({ type: 'closed' })}
                        className="min-h-[42px] px-5 rounded-full bg-[#171717] text-white text-xs font-medium hover:bg-[#4338ca] transition"
                      >
                        Tutup
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>,
            document.body
          )
        : null}

      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => {
          if (!deletingSkill) setDeleteTarget(null);
        }}
        narrow
        eyebrow="HAPUS SKILL AI"
        title="Hapus skill ini?"
      >
        <div className="dialog__body space-y-4">
          <p className="text-sm leading-relaxed text-[#525252]">
            Skill <strong className="text-[#171717]">{deleteTarget?.name}</strong> akan dihapus
            permanen dari daftar panduan system prompt AI.
          </p>
          <SlideCommit
            key={deleteTarget?.id || 'delete-skill'}
            variant="danger"
            label="Geser untuk hapus skill"
            committedLabel="Skill dihapus"
            disabled={deletingSkill}
            onCommit={async () => {
              if (!deleteTarget) return;
              await handleDeleteSkill(deleteTarget);
            }}
          />
          <div className="flex justify-end">
            <button
              type="button"
              className="btn btn--outline btn--sm"
              disabled={deletingSkill}
              onClick={() => setDeleteTarget(null)}
            >
              Batal
            </button>
          </div>
        </div>
      </Dialog>
    </section>
  );
}
