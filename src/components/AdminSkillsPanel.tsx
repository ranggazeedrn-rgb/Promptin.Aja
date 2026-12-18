import { ExternalLink, FileUp, GitBranch, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import { formatDate } from '../lib/formatters';
import {
  createAdminSkill,
  deleteAdminSkill,
  importAdminSkillFromGitHub,
  updateAdminSkill
} from '../services/api';
import type { SkillCategory, SkillDto, StorageMode } from '../types';

const MAX_SKILL_BYTES = 20 * 1024;

const SKILL_CATEGORY_LABELS: Record<SkillCategory, string> = {
  'ui-design': 'UI / Desain',
  copywriting: 'Copywriting',
  architecture: 'Arsitektur',
  general: 'Umum'
};

const SKILL_CATEGORY_OPTIONS: Array<{ value: SkillCategory; label: string }> = [
  { value: 'ui-design', label: 'UI / Desain (DESIGN.md & Canvas)' },
  { value: 'copywriting', label: 'Copywriting (PRD & Teks UI)' },
  { value: 'architecture', label: 'Arsitektur (PRD, AGENTS & CLAUDE)' },
  { value: 'general', label: 'Umum (Semua output blueprint)' }
];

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
  // Form 1: GitHub import
  const [ghUrl, setGhUrl] = useState('');
  const [ghName, setGhName] = useState('');
  const [ghCategory, setGhCategory] = useState<SkillCategory>('ui-design');
  const [ghSubmitting, setGhSubmitting] = useState(false);
  const [ghError, setGhError] = useState<string | null>(null);

  // Form 2: Manual / Upload .md
  const [manualName, setManualName] = useState('');
  const [manualCategory, setManualCategory] = useState<SkillCategory>('general');
  const [manualContent, setManualContent] = useState('');
  const [manualSubmitting, setManualSubmitting] = useState(false);
  const [manualError, setManualError] = useState<string | null>(null);

  // List states
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState<SkillCategory>('general');
  const [editContent, setEditContent] = useState('');
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const manualBytes = new TextEncoder().encode(manualContent).length;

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
      const res = await importAdminSkillFromGitHub({
        url: trimmedUrl,
        name: ghName.trim() || undefined,
        category: ghCategory,
        active: true
      });
      onSkillsChange((prev) => [res.skill, ...prev.filter((s) => s.id !== res.skill.id)]);
      if (res.storageMode && onStorageMode) onStorageMode(res.storageMode);
      setGhUrl('');
      setGhName('');
      onToast(`Skill "${res.skill.name}" berhasil diimpor dari GitHub.`);
    } catch (error) {
      setGhError(error instanceof Error ? error.message : 'Gagal mengimpor skill dari GitHub.');
    } finally {
      setGhSubmitting(false);
    }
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
      onToast(`Isi "${file.name}" dimuat. Klik Simpan Skill untuk menambahkan.`);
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

  const handleStartEdit = (skill: SkillDto) => {
    setEditingId(skill.id);
    setEditName(skill.name);
    setEditCategory(skill.category);
    setEditContent(skill.content);
    setEditError(null);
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
      setEditingId(null);
      onToast(`Skill "${res.skill.name}" diperbarui.`);
    } catch (error) {
      setEditError(error instanceof Error ? error.message : 'Gagal memperbarui skill.');
    } finally {
      setEditSaving(false);
    }
  };

  const handleDeleteSkill = async (skill: SkillDto) => {
    try {
      const res = await deleteAdminSkill(skill.id);
      onSkillsChange((prev) => prev.filter((s) => s.id !== skill.id));
      if (res.storageMode && onStorageMode) onStorageMode(res.storageMode);
      setConfirmDeleteId(null);
      onToast(`Skill "${skill.name}" dihapus.`);
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Gagal menghapus skill.');
    }
  };

  const activeSkillsCount = skills.filter((s) => s.active).length;

  return (
    <section
      key="tab-skills"
      id="tab-panel-skills"
      role="tabpanel"
      aria-labelledby="tab-btn-skills"
      className="admin-tab-panel tab-panel-enter"
    >
      <div className="admin-panel-head">
        <div>
          <h2 className="admin-h2">
            Skill AI <em>Anti-Slop</em> dari GitHub.
          </h2>
          <p className="admin-copy">
            Skill berstatus aktif otomatis disuntikkan sebagai panduan read-only ke system prompt
            saat menghasilkan PRD, DESIGN.md, Live Design Canvas, AGENTS.md, dan CLAUDE.md.{' '}
            <strong>
              ({activeSkillsCount} aktif dari {skills.length} skill)
            </strong>
          </p>
        </div>
      </div>

      <div className="skills-forms-grid">
        {/* Import from GitHub */}
        <form className="skill-form-card" onSubmit={handleImportGitHub} noValidate>
          <div className="skill-form-card__head">
            <span className="mono skill-form-card__eyebrow">
              <GitBranch size={13} aria-hidden="true" />
              IMPORT DARI GITHUB
            </span>
            <h3 className="skill-form-card__title">Ambil file Markdown publik</h3>
            <p className="skill-form-card__desc">
              Mendukung tautan <code>github.com/.../blob/...</code> atau{' '}
              <code>raw.githubusercontent.com</code> (maks. 20 KB, non-biner).
            </p>
          </div>

          <div className="skill-form-card__fields">
            <div className="field">
              <label className="field__label" htmlFor="skill-gh-url">
                URL File GitHub (.md)
              </label>
              <input
                id="skill-gh-url"
                className="input"
                type="url"
                placeholder="https://github.com/owner/repo/blob/main/SKILL.md"
                value={ghUrl}
                onChange={(e) => setGhUrl(e.target.value)}
              />
            </div>

            <div className="skill-form-card__row">
              <div className="field">
                <label className="field__label" htmlFor="skill-gh-name">
                  Nama Skill (opsional)
                </label>
                <input
                  id="skill-gh-name"
                  className="input"
                  type="text"
                  maxLength={120}
                  placeholder="Otomatis dari nama file"
                  value={ghName}
                  onChange={(e) => setGhName(e.target.value)}
                />
              </div>

              <div className="field">
                <label className="field__label" htmlFor="skill-gh-category">
                  Kategori
                </label>
                <select
                  id="skill-gh-category"
                  className="select"
                  value={ghCategory}
                  onChange={(e) => setGhCategory(e.target.value as SkillCategory)}
                >
                  {SKILL_CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {ghError ? (
              <p className="skill-form-card__error" role="alert">
                {ghError}
              </p>
            ) : null}

            <div className="skill-form-card__foot">
              <button
                type="submit"
                className="btn btn--primary btn--sm"
                disabled={ghSubmitting}
              >
                <GitBranch size={14} aria-hidden="true" />
                {ghSubmitting ? 'Mengimpor...' : 'Impor dari GitHub'}
              </button>
            </div>
          </div>
        </form>

        {/* Manual / Upload .md */}
        <form className="skill-form-card" onSubmit={handleCreateManual} noValidate>
          <div className="skill-form-card__head">
            <span className="mono skill-form-card__eyebrow">
              <FileUp size={13} aria-hidden="true" />
              UPLOAD .MD / MANUAL
            </span>
            <h3 className="skill-form-card__title">Tambah panduan Markdown</h3>
            <p className="skill-form-card__desc">
              Unggah file <code>.md</code> dari komputer atau tempel langsung aturan desain dan
              arsitektur Anda.
            </p>
          </div>

          <div className="skill-form-card__fields">
            <div className="skill-form-card__row">
              <div className="field">
                <label className="field__label" htmlFor="skill-manual-name">
                  Nama Skill
                </label>
                <input
                  id="skill-manual-name"
                  className="input"
                  type="text"
                  maxLength={120}
                  placeholder="Mis. Editorial UI Anti-Slop"
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                />
              </div>

              <div className="field">
                <label className="field__label" htmlFor="skill-manual-category">
                  Kategori
                </label>
                <select
                  id="skill-manual-category"
                  className="select"
                  value={manualCategory}
                  onChange={(e) => setManualCategory(e.target.value as SkillCategory)}
                >
                  {SKILL_CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="field">
              <div className="skill-form-card__label-row">
                <label className="field__label" htmlFor="skill-manual-content">
                  Isi Markdown ({Math.round((manualBytes / 1024) * 10) / 10} / 20 KB)
                </label>
                <label className="btn btn--outline btn--xs skill-upload-btn">
                  <FileUp size={13} aria-hidden="true" />
                  Pilih File .md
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
                className="textarea skill-form-card__textarea"
                rows={5}
                placeholder="# Aturan Kualitas&#10;- Gunakan tipografi editorial yang kontras..."
                value={manualContent}
                onChange={(e) => setManualContent(e.target.value)}
              />
            </div>

            {manualError ? (
              <p className="skill-form-card__error" role="alert">
                {manualError}
              </p>
            ) : null}

            <div className="skill-form-card__foot">
              <button
                type="submit"
                className="btn btn--primary btn--sm"
                disabled={manualSubmitting}
              >
                <Plus size={14} aria-hidden="true" />
                {manualSubmitting ? 'Menyimpan...' : 'Simpan Skill'}
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* Saved Skills List */}
      <div className="skills-list-wrap">
        <div className="skills-list-head">
          <h3 className="skills-list-head__title">Daftar Skill Tersimpan ({skills.length})</h3>
        </div>

        {skills.length === 0 ? (
          <div className="provider-empty-card">
            <p className="provider-empty-card__title">Belum ada skill AI tersimpan.</p>
            <p className="provider-empty-card__copy">
              Impor file <code>SKILL.md</code> dari GitHub atau tambahkan aturan Markdown manual di
              atas untuk menjaga kualitas dan konsistensi output AI.
            </p>
          </div>
        ) : (
          <ul className="skills-list" aria-label="Daftar skill AI">
            {skills.map((skill) => {
              const isExpanded = expandedId === skill.id;
              const isEditing = editingId === skill.id;
              const isDeleting = confirmDeleteId === skill.id;
              const previewText =
                !isExpanded && skill.content.length > 320
                  ? `${skill.content.slice(0, 320).trim()}...`
                  : skill.content;

              return (
                <li
                  key={skill.id}
                  className={`skill-card${!skill.active ? ' is-inactive' : ''}`}
                >
                  <div className="skill-card__head">
                    <div className="skill-card__identity">
                      <div className="skill-card__badges">
                        <span className="mono skill-category-badge">
                          {SKILL_CATEGORY_LABELS[skill.category] || skill.category}
                        </span>
                        <span className={`status status--${skill.active ? 'active' : 'inactive'}`}>
                          {skill.active ? 'AKTIF' : 'NONAKTIF'}
                        </span>
                        <span className="mono skill-card__date">
                          Diperbarui {formatDate(skill.updatedAt)}
                        </span>
                      </div>
                      <h4 className="skill-card__name">{skill.name}</h4>
                      {skill.sourceUrl ? (
                        <a
                          className="skill-card__source"
                          href={skill.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <ExternalLink size={12} aria-hidden="true" />
                          <span>{skill.sourceUrl}</span>
                        </a>
                      ) : null}
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={skill.active}
                      className={`provider-switch${skill.active ? ' is-on' : ''}`}
                      onClick={() => {
                        void handleToggleSkill(skill);
                      }}
                    >
                      <span className="provider-switch__track" aria-hidden="true">
                        <span className="provider-switch__thumb" />
                      </span>
                      <span className="provider-switch__label">
                        {skill.active ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </button>
                  </div>

                  {isEditing ? (
                    <form
                      className="skill-edit-form"
                      onSubmit={(e) => {
                        void handleSaveEdit(e, skill.id);
                      }}
                    >
                      <div className="skill-form-card__row">
                        <div className="field">
                          <label className="field__label" htmlFor={`edit-name-${skill.id}`}>
                            Nama Skill
                          </label>
                          <input
                            id={`edit-name-${skill.id}`}
                            className="input"
                            type="text"
                            maxLength={120}
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                          />
                        </div>
                        <div className="field">
                          <label className="field__label" htmlFor={`edit-cat-${skill.id}`}>
                            Kategori
                          </label>
                          <select
                            id={`edit-cat-${skill.id}`}
                            className="select"
                            value={editCategory}
                            onChange={(e) => setEditCategory(e.target.value as SkillCategory)}
                          >
                            {SKILL_CATEGORY_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <div className="field">
                        <label className="field__label" htmlFor={`edit-content-${skill.id}`}>
                          Isi Markdown
                        </label>
                        <textarea
                          id={`edit-content-${skill.id}`}
                          className="textarea skill-form-card__textarea"
                          rows={7}
                          value={editContent}
                          onChange={(e) => setEditContent(e.target.value)}
                        />
                      </div>
                      {editError ? (
                        <p className="skill-form-card__error" role="alert">
                          {editError}
                        </p>
                      ) : null}
                      <div className="skill-edit-form__actions">
                        <button
                          type="submit"
                          className="btn btn--primary btn--xs"
                          disabled={editSaving}
                        >
                          {editSaving ? 'Menyimpan...' : 'Simpan Perubahan'}
                        </button>
                        <button
                          type="button"
                          className="btn btn--ghost btn--xs"
                          onClick={() => setEditingId(null)}
                        >
                          Batal
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <pre className="skill-card__preview">{previewText}</pre>
                      <div className="skill-card__actions">
                        <div className="skill-card__actions-left">
                          {skill.content.length > 320 ? (
                            <button
                              type="button"
                              className="btn btn--ghost btn--xs"
                              onClick={() => setExpandedId(isExpanded ? null : skill.id)}
                            >
                              {isExpanded ? 'Ringkas preview' : 'Lihat isi lengkap'}
                            </button>
                          ) : null}
                        </div>

                        <div className="skill-card__actions-right">
                          <button
                            type="button"
                            className="btn btn--line btn--xs"
                            onClick={() => handleStartEdit(skill)}
                          >
                            <Pencil size={13} aria-hidden="true" />
                            Edit
                          </button>

                          {isDeleting ? (
                            <div className="provider-delete-confirm">
                              <button
                                type="button"
                                className="btn btn--danger btn--xs"
                                onClick={() => {
                                  void handleDeleteSkill(skill);
                                }}
                              >
                                Ya, Hapus
                              </button>
                              <button
                                type="button"
                                className="btn btn--ghost btn--xs"
                                onClick={() => setConfirmDeleteId(null)}
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              className="btn btn--line btn--xs provider-delete-btn"
                              onClick={() => setConfirmDeleteId(skill.id)}
                            >
                              <Trash2 size={13} aria-hidden="true" />
                              Hapus
                            </button>
                          )}
                        </div>
                      </div>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
