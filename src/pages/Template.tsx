import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AppFooter } from '../components/AppFooter';
import { AppTopline } from '../components/AppTopline';
import { Dialog } from '../components/Dialog';
import { useReveal } from '../hooks/useReveal';
import { useToast } from '../hooks/useToast';
import {
  BUILTIN_SAMPLE_TEMPLATES,
  loadCustomTemplatesFromStorage,
  saveCustomTemplatesToStorage,
  type LocalTemplateItem
} from '../lib/audit-helpers';
import { PROJECT_TYPE_ORDER, PROJECT_TYPES } from '../lib/project-data';
import type { ProjectTypeId } from '../types';

export function Template() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<'official' | 'community'>('official');
  const [customTemplates, setCustomTemplates] = useState<LocalTemplateItem[]>(() =>
    typeof window !== 'undefined' ? loadCustomTemplatesFromStorage(window.localStorage) : []
  );
  const localCollection = useMemo(
    () => [...customTemplates, ...BUILTIN_SAMPLE_TEMPLATES],
    [customTemplates]
  );

  useReveal(rootRef, [activeTab, localCollection.length]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    saveCustomTemplatesToStorage(window.localStorage, customTemplates);
  }, [customTemplates]);

  const [submitOpen, setSubmitOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newAuthor, setNewAuthor] = useState('');
  const [newType, setNewType] = useState<ProjectTypeId>('web-crud');
  const [newDesc, setNewDesc] = useState('');
  const [newTags, setNewTags] = useState('');

  const types = PROJECT_TYPE_ORDER.map((id) => PROJECT_TYPES[id]);

  const handleSubmitTemplate = (e: FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newDesc.trim()) {
      showToast('Judul dan deskripsi template wajib diisi.');
      return;
    }
    const item: LocalTemplateItem = {
      id: `local-${Date.now()}`,
      title: newTitle.trim(),
      projectType: newType,
      sourceLabel: newAuthor.trim() || 'Koleksi Lokal',
      desc: newDesc.trim(),
      tags: newTags ? newTags.split(',').map((t) => t.trim()).filter(Boolean) : ['Lokal'],
      isCustom: true
    };
    const nextCustom = [item, ...customTemplates];
    setCustomTemplates(nextCustom);
    if (typeof window !== 'undefined') {
      saveCustomTemplatesToStorage(window.localStorage, nextCustom);
    }
    setActiveTab('community');
    setSubmitOpen(false);
    setNewTitle('');
    setNewAuthor('');
    setNewDesc('');
    setNewTags('');
    showToast('Template disimpan ke koleksi lokal perangkat ini.');
  };

  return (
    <div className="app-main" ref={rootRef}>
      <div className="app-wrap">
        <AppTopline label="TEMPLATE & KOLEKSI LOKAL" meta={`${types.length + localCollection.length} TEMPLATE`} />
        
        <div className="section-head section-head--actions" data-reveal>
          <div className="section-head__intro">
            <h1 className="h-display section-title">
              Mulai dari <em>titik</em> yang paling dekat.
            </h1>
            <p className="section-copy section-copy--left">
              Pilih template resmi atau gunakan koleksi draf template lokal yang tersimpan di perangkat ini untuk mempercepat penyusunan PRD.
            </p>
          </div>
          <button
            type="button"
            className="btn btn--primary btn--sm section-head__cta"
            onClick={() => setSubmitOpen(true)}
          >
            + Simpan Template Lokal
          </button>
        </div>

        <div className="analytics-segmented template-tablist" role="tablist" aria-label="Tab jenis template">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'official'}
            className={`analytics-seg-btn${activeTab === 'official' ? ' is-active' : ''}`}
            onClick={() => setActiveTab('official')}
          >
            Template Resmi ({types.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'community'}
            className={`analytics-seg-btn${activeTab === 'community' ? ' is-active' : ''}`}
            onClick={() => setActiveTab('community')}
          >
            Koleksi Lokal ({localCollection.length})
          </button>
        </div>

        {activeTab === 'official' ? (
          <div className="template-grid tab-panel-enter">
            {types.map((type, index) => {
              const num = `0${index + 1}`;
              return (
                <Link
                  key={type.id}
                  className={`template-card tone-${type.tone}`}
                  to={`/buat?template=${type.id}`}
                  data-reveal
                  style={{ '--reveal-delay': `${index * 70}ms` } as React.CSSProperties}
                >
                  <span className="template-card__media">
                    <span className="template-card__bg" aria-hidden="true" />
                    <span className="template-card__ring" aria-hidden="true" />
                    <span className="mono template-card__num">{num}</span>
                    <span className="template-card__word" aria-hidden="true">
                      {type.word}
                    </span>
                    <span className="template-card__pill" aria-hidden="true">
                      Pakai Template
                    </span>
                  </span>
                  <span className="template-card__line line-draw" aria-hidden="true" />
                  <span className="template-card__meta">
                    <span className="mono">{type.category}</span>
                    <span className="mono">{num} / 04</span>
                  </span>
                  <span className="template-card__title">{type.label}</span>
                  <span className="template-card__desc">{type.desc}</span>
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="template-grid tab-panel-enter">
            {localCollection.map((item, index) => {
              const t = PROJECT_TYPES[item.projectType] || PROJECT_TYPES['web-crud'];
              return (
                <div
                  key={item.id}
                  className={`template-card tone-${t.tone}`}
                  data-reveal
                  style={{ '--reveal-delay': `${index * 70}ms` } as React.CSSProperties}
                >
                  <span className="template-card__media">
                    <span className="template-card__bg" aria-hidden="true" />
                    <span className="template-card__ring" aria-hidden="true" />
                    <span className="mono template-card__num">{item.isCustom ? 'LKL' : 'DRF'}</span>
                    <span className="template-card__word" aria-hidden="true">
                      {item.isCustom ? 'LOKAL' : 'DRAF'}
                    </span>
                    <Link
                      className="template-card__pill"
                      to={`/buat?template=${item.projectType}&title=${encodeURIComponent(item.title)}&idea=${encodeURIComponent(item.desc)}`}
                    >
                      Gunakan Template Ini
                    </Link>
                  </span>
                  <span className="template-card__line line-draw" aria-hidden="true" />
                  <span className="template-card__meta">
                    <span className="mono">{item.sourceLabel}</span>
                    <span className="mono">{t.label}</span>
                  </span>
                  <span className="template-card__title">{item.title}</span>
                  <span className="template-card__desc">{item.desc}</span>
                  <div className="template-card__tags">
                    {item.tags.map((tag) => (
                      <span key={tag} className="mono template-card__tag-chip">
                        #{tag}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <Dialog
          open={submitOpen}
          onClose={() => setSubmitOpen(false)}
          eyebrow="KOLEKSI LOKAL PERANGKAT"
          title="Simpan Template PRD Lokal"
        >
          <form onSubmit={handleSubmitTemplate} className="dialog__body dialog-form" noValidate>
            <p className="text-xs leading-relaxed text-[#525252] mb-4">
              Tersimpan lokal di browser perangkat ini sebagai referensi pribadi (belum dipublikasikan ke pengguna lain).
            </p>
            <div className="field" style={{ marginBottom: '1rem' }}>
              <label className="field__label" htmlFor="comm-title">Judul Template</label>
              <input
                id="comm-title"
                type="text"
                name="title"
                autoComplete="off"
                className="input"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Misal: Platform E-Learning Interaktif"
              />
            </div>
            <div className="field" style={{ marginBottom: '1rem' }}>
              <label className="field__label" htmlFor="comm-author">Label Sumber / Catatan</label>
              <input
                id="comm-author"
                type="text"
                name="author"
                autoComplete="off"
                className="input"
                value={newAuthor}
                onChange={(e) => setNewAuthor(e.target.value)}
                placeholder="Opsional, misal: Koleksi Pribadi"
              />
            </div>
            <div className="field" style={{ marginBottom: '1rem' }}>
              <label className="field__label" htmlFor="comm-type">Jenis Proyek Dasar</label>
              <select
                id="comm-type"
                name="projectType"
                className="input select"
                value={newType}
                onChange={(e) => setNewType(e.target.value as ProjectTypeId)}
              >
                <option value="web-crud">Web CRUD & Dashboard</option>
                <option value="mobile-app">Aplikasi Mobile</option>
                <option value="landing-page">Landing Page / SaaS</option>
                <option value="chatbot">Chatbot / AI Agent</option>
              </select>
            </div>
            <div className="field" style={{ marginBottom: '1rem' }}>
              <label className="field__label" htmlFor="comm-desc">Deskripsi & Ringkasan Ide</label>
              <textarea
                id="comm-desc"
                className="textarea"
                rows={3}
                required
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Jelaskan secara ringkas apa yang diselesaikan template ini…"
              />
            </div>
            <div className="field" style={{ marginBottom: '1.25rem' }}>
              <label className="field__label" htmlFor="comm-tags">Tag (pisahkan dengan koma)</label>
              <input
                id="comm-tags"
                type="text"
                name="tags"
                autoComplete="off"
                className="input"
                value={newTags}
                onChange={(e) => setNewTags(e.target.value)}
                placeholder="E-Learning, React, Edukasi"
              />
            </div>
            <div className="dialog-form__actions">
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setSubmitOpen(false)}>
                Batal
              </button>
              <button type="submit" className="btn btn--primary btn--sm">
                Simpan ke Koleksi Lokal
              </button>
            </div>
          </form>
        </Dialog>

        <AppFooter />
      </div>
    </div>
  );
}
