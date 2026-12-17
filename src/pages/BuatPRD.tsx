import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  ArrowRight,
  ArrowUp,
  FileText,
  Lightbulb,
  MessageSquare,
  Paintbrush,
  Plus,
  RotateCcw
} from 'lucide-react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatedHeading } from '../components/AnimatedHeading';
import { AppFooter } from '../components/AppFooter';
import { AppTopline } from '../components/AppTopline';
import { useAuth } from '../hooks/useAuth';
import { usePrdStore } from '../hooks/usePrdStore';
import { DESIGN_STYLE_PRESETS } from '../lib/export-builders';
import { truncate } from '../lib/formatters';
import { PROJECT_TYPE_ORDER, PROJECT_TYPES, SAMPLE_IDEA } from '../lib/project-data';
import { requestClarifyQuestions } from '../services/api';
import type { ChatRoleId, DesignStylePreset, ProjectTypeId } from '../types';

type StudioMode = 'plan' | 'design' | 'chat';

interface StudioRouteState {
  initialIdea?: string;
  initialProjectType?: ProjectTypeId;
}

const STUDIO_TABS: ReadonlyArray<{
  id: StudioMode;
  label: string;
  placeholder: string;
  hint: string;
}> = [
  {
    id: 'plan',
    label: 'Plan PRD',
    placeholder:
      'Ceritakan ide aplikasimu, masalah yang diselesaikan, siapa penggunanya, dan fitur utama yang kamu bayangkan...',
    hint: 'Setelah dikirim, AI menyiapkan 6 pertanyaan klarifikasi singkat sebelum PRD 10 bagian disusun.'
  },
  {
    id: 'design',
    label: 'Desain',
    placeholder:
      'Jelaskan konsep produk sekaligus arah visual, warna, tipografi, atau nuansa antarmuka yang kamu inginkan...',
    hint: 'Arah gaya visual yang dipilih dibawa langsung ke penyusunan PRD dan dokumen DESIGN.md.'
  },
  {
    id: 'chat',
    label: 'Chat',
    placeholder:
      'Tanya apa saja, diskusikan ide produk, atau minta saran ruang lingkup MVP sebelum membuat PRD...',
    hint: 'Terhubung langsung ke asisten multi-turn Gemini untuk mematangkan ide sebelum masuk PRD.'
  }
] as const;

const CHAT_STARTERS: ReadonlyArray<string> = [
  'Bantu pecah ide aplikasi kasir warung kopi jadi fitur Must dan Out of scope.',
  'Saya ingin bikin aplikasi booking klinik kecil, fitur apa yang paling penting untuk MVP?',
  'Bagaimana struktur data paling aman untuk aplikasi manajemen inventaris tim kecil?'
];

const CHAT_ROLE_CHOICES: ReadonlyArray<{ id: ChatRoleId; label: string }> = [
  { id: 'general', label: 'Konsultan PRD' },
  { id: 'fast', label: 'Asisten Kilat' },
  { id: 'reasoning', label: 'Arsitek Sistem' },
  { id: 'interactive', label: 'Desainer Alur' }
];

function resolveProjectType(raw: string | null | undefined): ProjectTypeId {
  if (raw && raw in PROJECT_TYPES) {
    return raw as ProjectTypeId;
  }
  return 'web-crud';
}

function getGreetingName(email: string | null | undefined, isAnonymous: boolean): string | null {
  if (!email || isAnonymous) return null;
  const local = email.split('@')[0]?.trim();
  if (!local) return null;
  return local.length > 22 ? `${local.slice(0, 20)}...` : local;
}

export function BuatPRD() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user, ensureAnonymous } = useAuth();
  const { draft, prds, quota, createDraft, setDraft, syncQuota } = usePrdStore();

  const routeState = (location.state as StudioRouteState | null) ?? null;
  const initialType = resolveProjectType(
    routeState?.initialProjectType || searchParams.get('template')
  );

  const [studioMode, setStudioMode] = useState<StudioMode>('plan');
  const [projectType, setProjectType] = useState<ProjectTypeId>(initialType);
  const [designPreset, setDesignPreset] = useState<DesignStylePreset>('otomatis');
  const [chatRoleId, setChatRoleId] = useState<ChatRoleId>('general');
  const [idea, setIdea] = useState(() => routeState?.initialIdea?.trim() || '');
  const [ideaError, setIdeaError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const ideaInputRef = useRef<HTMLTextAreaElement | null>(null);
  const formErrorRef = useRef<HTMLParagraphElement | null>(null);

  useEffect(() => {
    const paramType = searchParams.get('template');
    if (paramType) {
      setProjectType(resolveProjectType(paramType));
    }
  }, [searchParams]);

  useEffect(() => {
    if (routeState?.initialIdea) {
      setIdea(routeState.initialIdea.trim());
      if (routeState.initialProjectType) {
        setProjectType(resolveProjectType(routeState.initialProjectType));
      }
      navigate(location.pathname + location.search, { replace: true, state: null });
      ideaInputRef.current?.focus();
    }
  }, [routeState?.initialIdea, routeState?.initialProjectType, location.pathname, location.search, navigate]);

  const selectedType = PROJECT_TYPES[projectType];
  const activeTab = STUDIO_TABS.find((t) => t.id === studioMode) ?? STUDIO_TABS[0];
  const activeDesignMeta =
    DESIGN_STYLE_PRESETS.find((item) => item.id === designPreset) ?? DESIGN_STYLE_PRESETS[0];
  const greetingName = getGreetingName(user?.email, Boolean(user?.isAnonymous ?? true));

  const trimmedLength = idea.trim().length;
  const minLength = studioMode === 'chat' ? 3 : 20;
  const remainingCharsNeeded = Math.max(0, minLength - trimmedLength);
  const readinessText =
    trimmedLength === 0
      ? studioMode === 'chat'
        ? 'Tulis minimal 3 karakter'
        : 'Minimal 20 karakter agar konteks PRD jelas'
      : remainingCharsNeeded > 0
        ? `Tambahkan ${remainingCharsNeeded} karakter lagi`
        : studioMode === 'chat'
          ? 'Siap dikirim ke Asisten AI'
          : 'Siap dilanjutkan ke klarifikasi';

  const latestPrd = prds
    .slice()
    .sort(
      (a, b) =>
        new Date(b.updatedAt || b.createdAt).getTime() -
        new Date(a.updatedAt || a.createdAt).getTime()
    )[0];

  const handleFillSample = () => {
    if (studioMode === 'chat') {
      setIdea(CHAT_STARTERS[0]);
    } else if (studioMode === 'design') {
      setIdea(
        `${SAMPLE_IDEA} Nuansa visual ${activeDesignMeta.label.toLowerCase()} dengan fokus keterbacaan cepat di layar desktop dan ponsel.`
      );
    } else {
      setIdea(SAMPLE_IDEA);
    }
    setIdeaError('');
    setSubmitError('');
    ideaInputRef.current?.focus();
  };

  const submitStudio = async () => {
    if (submitting) return;
    setIdeaError('');
    setSubmitError('');

    const trimmed = idea.trim();

    if (studioMode === 'chat') {
      if (trimmed.length < 3) {
        setIdeaError('Tulis pertanyaan atau ide singkat minimal 3 karakter untuk memulai chat.');
        ideaInputRef.current?.focus();
        return;
      }
      navigate('/chat', {
        state: {
          initialMessage: trimmed,
          initialRoleId: chatRoleId
        }
      });
      return;
    }

    if (trimmed.length < 20) {
      setIdeaError(
        'Tulis ide minimal 20 karakter agar PRD punya cukup konteks. Contoh: aplikasi kasir sederhana untuk satu warung dengan laporan harian.'
      );
      ideaInputRef.current?.focus();
      return;
    }

    if (quota.remaining <= 0) {
      setSubmitError(
        `Kuota generate hari ini habis, sisa 0 dari ${quota.limit}. Kuota kembali tersedia pukul 00.00 WIB.`
      );
      return;
    }

    const finalIdea =
      studioMode === 'design' && designPreset !== 'otomatis'
        ? `${trimmed}\n[Arah visual pilihan: ${activeDesignMeta.label} — ${activeDesignMeta.summary}]`
        : trimmed;

    setSubmitting(true);
    try {
      await ensureAnonymous();
      void syncQuota();
      const res = await requestClarifyQuestions(finalIdea, projectType);
      const questions = Array.isArray(res.questions) ? res.questions : null;
      const nextDraft = createDraft(finalIdea, projectType, questions);
      setDraft(nextDraft);
      navigate('/klarifikasi');
    } catch (error) {
      setSubmitError(
        error instanceof Error && error.message
          ? error.message
          : 'Server sedang sibuk, coba lagi sebentar.'
      );
      window.requestAnimationFrame(() => {
        formErrorRef.current?.scrollIntoView({ block: 'center' });
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void submitStudio();
  };

  const handleTextareaKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      void submitStudio();
    }
  };

  return (
    <div className="app-main studio-page">
      <div className="studio-glow" aria-hidden="true" />
      <div className="app-wrap studio-wrap">
        <AppTopline label="BUAT PRD" step={1} meta="IDE DAN TEMPLATE" />

        <div className="studio-stage">
          <header className="studio-hero">
            <span className="mono eyebrow">STUDIO PERENCANAAN PRODUK</span>
            <h1 className="page-title studio-hero__title">
              {greetingName ? (
                <>
                  Mau bikin apa, <em>{greetingName}?</em>
                </>
              ) : (
                <>
                  Mau bikin apa <em>hari ini?</em>
                </>
              )}
            </h1>
            <p className="page-lede studio-hero__lede">
              Pilih mode di atas kotak prompt untuk menyusun PRD, menentukan arah desain, atau
              berdiskusi cepat sebelum mulai membangun.
            </p>
            <div className="studio-flow-guide" aria-label="Alur hasil Promptin.Aja">
              <span className="studio-flow-guide__step">01. Tulis ide</span>
              <span aria-hidden="true">/</span>
              <span className="studio-flow-guide__step">02. Jawab 6 klarifikasi</span>
              <span aria-hidden="true">/</span>
              <span className="studio-flow-guide__step">
                03. PRD, DESIGN.md &amp; Task Prompt
              </span>
            </div>
          </header>

          {draft?.idea ? (
            <div className="studio-notices">
              <div className="notice">
                <span className="notice__mark" aria-hidden="true" />
                <div>
                  <strong>Ada draf klarifikasi yang belum selesai.</strong>{' '}
                  {truncate(draft.idea, 88)}{' '}
                  <Link className="inline-link" to="/klarifikasi">
                    Lanjutkan draf
                  </Link>
                  , atau mulai ide baru lewat kotak di bawah.
                </div>
              </div>
            </div>
          ) : null}

          {quota.remaining <= 0 && studioMode !== 'chat' ? (
            <div className="studio-notices">
              <div className="notice notice--warn">
                <span className="notice__mark" aria-hidden="true" />
                <div>
                  <strong>Kuota generate hari ini habis.</strong> Kamu masih bisa memakai tab{' '}
                  <strong>Chat</strong>, membaca contoh PRD, atau membuka riwayat. Kuota kembali
                  tersedia pukul 00.00 WIB.
                  <div className="notice__actions">
                    <Link className="btn btn--outline btn--xs" to="/riwayat">
                      Buka Riwayat
                    </Link>
                    <Link className="btn btn--ghost btn--xs" to="/editor?sample=1">
                      Lihat contoh PRD
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          <form
            className="studio-composer-shell"
            id="create-form"
            onSubmit={handleSubmit}
            noValidate
          >
            {/* Attached folder tabs directly above the prompt box */}
            <div
              className="studio-tabs"
              role="tablist"
              aria-label="Mode pembuatan spesifikasi atau diskusi"
            >
              <button
                type="button"
                role="tab"
                id="studio-tab-plan"
                aria-selected={studioMode === 'plan'}
                className={`studio-tab${studioMode === 'plan' ? ' is-active' : ''}`}
                onClick={() => {
                  setStudioMode('plan');
                  setIdeaError('');
                  setSubmitError('');
                }}
              >
                <FileText size={15} strokeWidth={1.85} aria-hidden="true" />
                <span>Plan PRD</span>
              </button>

              <button
                type="button"
                role="tab"
                id="studio-tab-design"
                aria-selected={studioMode === 'design'}
                className={`studio-tab${studioMode === 'design' ? ' is-active' : ''}`}
                onClick={() => {
                  setStudioMode('design');
                  setIdeaError('');
                  setSubmitError('');
                }}
              >
                <Paintbrush size={15} strokeWidth={1.85} aria-hidden="true" />
                <span>Desain</span>
              </button>

              <button
                type="button"
                role="tab"
                id="studio-tab-chat"
                aria-selected={studioMode === 'chat'}
                className={`studio-tab${studioMode === 'chat' ? ' is-active' : ''}`}
                onClick={() => {
                  setStudioMode('chat');
                  setIdeaError('');
                  setSubmitError('');
                }}
              >
                <MessageSquare size={15} strokeWidth={1.85} aria-hidden="true" />
                <span>Chat</span>
              </button>
            </div>

            {/* Unified prompt card */}
            <div className={`studio-card${ideaError ? ' is-invalid' : ''}`}>
              <label className="sr-only" htmlFor="idea-input">
                {studioMode === 'chat' ? 'Pertanyaan untuk Chat AI' : 'Ide singkat proyek'}
              </label>
              <textarea
                ref={ideaInputRef}
                className="studio-textarea"
                id="idea-input"
                name="idea"
                maxLength={1200}
                required
                value={idea}
                aria-invalid={ideaError ? 'true' : undefined}
                aria-describedby="idea-hint idea-error"
                placeholder={activeTab.placeholder}
                onKeyDown={handleTextareaKeyDown}
                onChange={(event) => {
                  setIdea(event.target.value);
                  if (ideaError) setIdeaError('');
                  if (submitError) setSubmitError('');
                }}
              />

              {studioMode === 'design' ? (
                <div className="studio-design-strip" role="group" aria-label="Pilih gaya visual">
                  <div className="studio-design-strip__head">
                    <span className="mono studio-design-strip__label">ARAH VISUAL</span>
                    <span className="studio-design-strip__summary">
                      {activeDesignMeta.summary}
                    </span>
                  </div>
                  <div className="studio-design-strip__options">
                    {DESIGN_STYLE_PRESETS.map((preset) => {
                      const active = designPreset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          className={`studio-preset-btn${active ? ' is-active' : ''}`}
                          aria-pressed={active ? 'true' : 'false'}
                          onClick={() => setDesignPreset(preset.id)}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              <div className="studio-toolbar">
                <div className="studio-toolbar__left">
                  <button
                    className="studio-chip-btn"
                    type="button"
                    id="idea-example"
                    title="Isi contoh ide otomatis"
                    onClick={handleFillSample}
                  >
                    <Plus size={14} strokeWidth={2} aria-hidden="true" />
                    <span>Contoh ide</span>
                  </button>

                  {idea.length > 0 ? (
                    <button
                      className="studio-chip-btn studio-chip-btn--subtle"
                      type="button"
                      id="idea-clear"
                      title="Kosongkan kotak ide"
                      onClick={() => {
                        setIdea('');
                        setIdeaError('');
                        setSubmitError('');
                        ideaInputRef.current?.focus();
                      }}
                    >
                      <RotateCcw size={13} strokeWidth={1.9} aria-hidden="true" />
                      <span>Bersihkan</span>
                    </button>
                  ) : null}

                  {studioMode === 'chat' ? (
                    <div className="studio-select-wrap">
                      <label className="sr-only" htmlFor="studio-chat-role">
                        Pilih peran asisten chat
                      </label>
                      <select
                        id="studio-chat-role"
                        className="studio-inline-select"
                        value={chatRoleId}
                        onChange={(event) => setChatRoleId(event.target.value as ChatRoleId)}
                      >
                        {CHAT_ROLE_CHOICES.map((role) => (
                          <option key={role.id} value={role.id}>
                            Peran: {role.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div className="studio-select-wrap">
                      <label className="sr-only" htmlFor="studio-project-type">
                        Pilih jenis proyek
                      </label>
                      <select
                        id="studio-project-type"
                        className="studio-inline-select"
                        value={projectType}
                        onChange={(event) => {
                          setProjectType(event.target.value as ProjectTypeId);
                          setSubmitError('');
                        }}
                      >
                        {PROJECT_TYPE_ORDER.map((id) => (
                          <option key={id} value={id}>
                            Template: {PROJECT_TYPES[id].label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {studioMode !== 'design' ? (
                    <span className="studio-mode-badge">
                      <Lightbulb size={13} strokeWidth={1.9} aria-hidden="true" />
                      <span>{studioMode === 'chat' ? 'Gemini Multi-Turn' : 'Klarifikasi AI'}</span>
                    </span>
                  ) : null}
                </div>

                <div className="studio-toolbar__right">
                  <span
                    className={`studio-readiness${remainingCharsNeeded === 0 ? ' is-ready' : ''}`}
                    aria-live="polite"
                  >
                    {readinessText}
                  </span>
                  <span className="idea-count tabular-nums" id="idea-count" aria-live="polite">
                    {idea.length} / 1200
                  </span>

                  <button
                    className={`studio-send-btn${submitting ? ' is-loading' : ''}`}
                    type="submit"
                    id="create-submit"
                    disabled={submitting}
                    aria-label={
                      studioMode === 'chat'
                        ? 'Mulai diskusi di Chat AI'
                        : 'Lanjut ke Klarifikasi PRD'
                    }
                    title={
                      studioMode === 'chat'
                        ? 'Kirim ke Chat AI (Ctrl+Enter)'
                        : 'Lanjut ke Klarifikasi (Ctrl+Enter)'
                    }
                  >
                    {submitting ? (
                      <span className="studio-spinner" aria-hidden="true" />
                    ) : (
                      <ArrowUp size={17} strokeWidth={2.2} aria-hidden="true" />
                    )}
                    <span className="studio-send-btn__label">
                      {submitting
                        ? 'Menyiapkan...'
                        : studioMode === 'chat'
                          ? 'Tanya AI'
                          : 'Lanjut'}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            <div className="studio-feedback">
              <p className="field__hint studio-hint" id="idea-hint">
                {activeTab.hint} Tekan <kbd className="studio-kbd">Ctrl+Enter</kbd> untuk kirim
                cepat.
              </p>
              <p className="field__error" id="idea-error" role="alert" hidden={!ideaError}>
                {ideaError}
              </p>
              <p
                ref={formErrorRef}
                className="form-error"
                id="create-error"
                role="alert"
                hidden={!submitError}
              >
                {submitError}
              </p>
            </div>
          </form>

          {/* Contextual quick template or starter selector below composer */}
          {studioMode === 'chat' ? (
            <section className="studio-quick" aria-label="Contoh pertanyaan cepat">
              <span className="mono studio-quick__label">CONTOH PERTANYAAN CEPAT</span>
              <div className="studio-starter-grid">
                {CHAT_STARTERS.map((starter) => (
                  <button
                    key={starter}
                    type="button"
                    className="studio-starter-btn"
                    onClick={() => {
                      setIdea(starter);
                      setIdeaError('');
                      ideaInputRef.current?.focus();
                    }}
                  >
                    {starter}
                  </button>
                ))}
              </div>
            </section>
          ) : (
            <fieldset className="choice-set studio-quick">
              <legend className="mono studio-quick__label">
                TEMPLATE PROYEK TERPILIH · {selectedType.label.toUpperCase()}
              </legend>
              <div className="studio-template-grid">
                {PROJECT_TYPE_ORDER.map((id) => {
                  const type = PROJECT_TYPES[id];
                  const active = projectType === type.id;
                  return (
                    <label
                      key={type.id}
                      className={`studio-template-card${active ? ' is-active' : ''}`}
                    >
                      <input
                        className="sr-only"
                        type="radio"
                        name="projectType"
                        value={type.id}
                        checked={active}
                        onChange={() => {
                          setProjectType(type.id);
                          setSubmitError('');
                        }}
                      />
                      <span className="studio-template-card__top">
                        <span className="studio-template-card__name">{type.label}</span>
                        <span className="studio-template-card__dot" aria-hidden="true" />
                      </span>
                      <span className="studio-template-card__desc">{type.shortDesc}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          )}

          {/* Direct discovery strip for trying outputs or resuming recent work */}
          <section className="studio-shortcuts" aria-label="Jalan pintas fitur lain">
            <div className="studio-shortcuts__copy">
              <span className="mono studio-quick__label">JUGA TERSEDIA</span>
              <AnimatedHeading
                text="Lihat contoh jadi atau lanjutkan draf."
                size="compact"
                staggerMs={18}
                durationMs={580}
              />
              <p className="studio-shortcuts__text">
                Buka contoh PRD, DESIGN.md, dan Task Prompt sebelum menulis ide sendiri.
              </p>
            </div>
            <div className="studio-shortcuts__links">
              <Link className="studio-shortcut-link" to="/editor?sample=1">
                <span>Contoh PRD &amp; DESIGN.md</span>
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
              <Link className="studio-shortcut-link" to="/task-prompt?sample=1">
                <span>Contoh Task Prompt</span>
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
              {latestPrd ? (
                <Link
                  className="studio-shortcut-link"
                  to={`/editor?id=${encodeURIComponent(latestPrd.id)}`}
                >
                  <span>Buka Terakhir: {truncate(latestPrd.title, 26)}</span>
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
              ) : (
                <Link className="studio-shortcut-link" to="/riwayat">
                  <span>Riwayat PRD</span>
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
              )}
            </div>
          </section>
        </div>

        <AppFooter />
      </div>
    </div>
  );
}
