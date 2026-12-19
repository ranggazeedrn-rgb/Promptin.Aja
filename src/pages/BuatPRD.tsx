import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent
} from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  ArrowUp,
  ChevronDown,
  FileText,
  MessageSquare,
  Paintbrush,
  Plus,
  RotateCcw,
  X
} from 'lucide-react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatedHeading } from '../components/AnimatedHeading';
import { AppFooter } from '../components/AppFooter';
import { AppTopline } from '../components/AppTopline';
import { AuthDialog } from '../components/AuthDialog';
import { ModelSelector } from '../components/ModelSelector';
import { WorkspaceModeSwitcher } from '../components/WorkspaceModeSwitcher';
import { LatticeLoader } from '../components/ui/LatticeLoader';
import { useAuth } from '../hooks/useAuth';
import { usePrdStore } from '../hooks/usePrdStore';
import { useToast } from '../hooks/useToast';
import { useWorkspaceMode } from '../hooks/useWorkspaceMode';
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

const MAX_IDEA_LENGTH = 2000;
const DRAFT_BRIEF_STORAGE_KEY = 'promptinaja_draft_brief';
const MAX_IDEA_WARNING =
  'Batas maksimal 2.000 karakter tercapai. Ringkas sedikit idemu agar hasil lebih fokus.';

const TECH_STACK_CHIPS: ReadonlyArray<string> = [
  'React',
  'Next.js',
  'Express',
  'Firebase',
  'Supabase',
  'Tailwind'
];

const STUDIO_TABS: ReadonlyArray<{
  id: StudioMode;
  label: string;
  simplePlaceholder: string;
  devPlaceholder: string;
}> = [
  {
    id: 'plan',
    label: 'Plan PRD',
    simplePlaceholder: 'Ceritakan ide aplikasimu dengan bahasa sehari-hari...',
    devPlaceholder:
      'Jelaskan kebutuhan produk, alur data, autentikasi, API, atau batasan teknis...'
  },
  {
    id: 'design',
    label: 'Desain',
    simplePlaceholder: 'Ceritakan tampilan atau nuansa aplikasi yang kamu bayangkan...',
    devPlaceholder:
      'Jelaskan arah visual, token desain, komponen inti, dan target layar responsif...'
  },
  {
    id: 'chat',
    label: 'Chat',
    simplePlaceholder: 'Tanya apa saja soal ide aplikasimu dengan bahasa sehari-hari...',
    devPlaceholder:
      'Diskusikan arsitektur, skema data, kontrak API, autentikasi, atau trade-off teknis...'
  }
] as const;

const CHAT_STARTERS: ReadonlyArray<string> = [
  'Bantu pecah ide aplikasi kasir warung kopi jadi fitur Must dan Out of scope.',
  'Saya ingin bikin aplikasi booking klinik kecil, fitur apa yang paling penting untuk MVP?',
  'Bagaimana struktur data paling aman untuk aplikasi manajemen inventaris tim kecil?'
];

const CHAT_ROLE_CHOICES: ReadonlyArray<{ id: ChatRoleId; label: string; desc: string }> = [
  { id: 'general', label: 'Konsultan PRD', desc: 'Diskusi terstruktur dari ide ke spesifikasi.' },
  { id: 'fast', label: 'Asisten Kilat', desc: 'Jawaban ringkas dan langsung ke inti.' },
  { id: 'reasoning', label: 'Arsitek Sistem', desc: 'Analisis struktur data, alur, dan risiko.' },
  { id: 'interactive', label: 'Desainer Alur', desc: 'Eksplorasi pengalaman pengguna dan layar.' }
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
  const { isDeveloperMode } = useWorkspaceMode();
  const location = useLocation();
  const navigate = useNavigate();
  const { user, ensureAnonymous } = useAuth();
  const { draft, prds, quota, createDraft, setDraft, syncQuota } = usePrdStore();
  const { showToast } = useToast();

  const routeState = (location.state as StudioRouteState | null) ?? null;
  const initialType = resolveProjectType(
    routeState?.initialProjectType || searchParams.get('template')
  );

  const [studioMode, setStudioMode] = useState<StudioMode>('plan');
  const [projectType, setProjectType] = useState<ProjectTypeId>(initialType);
  const [designPreset, setDesignPreset] = useState<DesignStylePreset | null>(null);
  const [chatRoleId, setChatRoleId] = useState<ChatRoleId>('general');
  const [techStack, setTechStack] = useState('');
  const [idea, setIdea] = useState(() => {
    const fromRoute = routeState?.initialIdea?.trim();
    if (fromRoute) return fromRoute.slice(0, MAX_IDEA_LENGTH);
    try {
      const fromStorage = window.sessionStorage.getItem(DRAFT_BRIEF_STORAGE_KEY)?.trim();
      if (fromStorage) return fromStorage.slice(0, MAX_IDEA_LENGTH);
    } catch {
      // Ignore storage access errors
    }
    return '';
  });
  const [ideaError, setIdeaError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  const ideaInputRef = useRef<HTMLTextAreaElement | null>(null);
  const formErrorRef = useRef<HTMLParagraphElement | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const maxLimitWarnedRef = useRef(false);
  const consumedBriefToastRef = useRef(false);

  useEffect(() => {
    const paramType = searchParams.get('template');
    if (paramType) {
      setProjectType(resolveProjectType(paramType));
    }
  }, [searchParams]);

  useEffect(() => {
    if (consumedBriefToastRef.current) return;
    let hadStoredBrief = false;
    try {
      const storedBrief = window.sessionStorage.getItem(DRAFT_BRIEF_STORAGE_KEY)?.trim();
      if (storedBrief) {
        hadStoredBrief = true;
        window.sessionStorage.removeItem(DRAFT_BRIEF_STORAGE_KEY);
        setIdea(storedBrief.slice(0, MAX_IDEA_LENGTH));
      }
    } catch {
      // Ignore storage access errors
    }
    if (hadStoredBrief) {
      consumedBriefToastRef.current = true;
      showToast('Brief dari Chat siap dilanjutkan');
      ideaInputRef.current?.focus();
    }
  }, [showToast]);

  useEffect(() => {
    if (routeState?.initialIdea) {
      setIdea(routeState.initialIdea.trim().slice(0, MAX_IDEA_LENGTH));
      if (routeState.initialProjectType) {
        setProjectType(resolveProjectType(routeState.initialProjectType));
      }
      navigate(location.pathname + location.search, { replace: true, state: null });
      ideaInputRef.current?.focus();
    }
  }, [routeState?.initialIdea, routeState?.initialProjectType, location.pathname, location.search, navigate]);

  // Auto-adjust textarea height so longer briefs from Chat are readable immediately
  useEffect(() => {
    const el = ideaInputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    if (idea.trim().length > 0) {
      const nextHeight = Math.min(Math.max(el.scrollHeight, 128), 380);
      el.style.height = `${nextHeight}px`;
    } else {
      el.style.height = '';
    }
  }, [idea]);

  // Auto-clear brief validation alert after a short delay
  useEffect(() => {
    if (!ideaError) return;
    const timer = window.setTimeout(() => {
      setIdeaError('');
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [ideaError]);

  // Close custom dropdown on outside click or Escape key and keep desktop portal anchored
  useEffect(() => {
    if (!dropdownOpen) return;

    const updateMenuPos = () => {
      const btn = dropdownRef.current?.querySelector('button');
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const menuWidth = Math.min(328, window.innerWidth - 24);
      const left = Math.max(12, Math.min(rect.left, window.innerWidth - menuWidth - 12));
      const estimatedHeight = 360;
      const spaceBelow = window.innerHeight - rect.bottom - 12;
      const top =
        spaceBelow >= 200 || spaceBelow >= rect.top
          ? rect.bottom + 8
          : Math.max(12, rect.top - Math.min(estimatedHeight, rect.top - 12) - 8);
      setMenuPos({ top, left });
    };

    updateMenuPos();

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target;
      if (
        target instanceof Node &&
        !dropdownRef.current?.contains(target) &&
        !menuRef.current?.contains(target)
      ) {
        setDropdownOpen(false);
      }
    };

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setDropdownOpen(false);
      }
    };

    window.addEventListener('resize', updateMenuPos);
    window.addEventListener('scroll', updateMenuPos, true);
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('resize', updateMenuPos);
      window.removeEventListener('scroll', updateMenuPos, true);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [dropdownOpen]);

  const selectedType = PROJECT_TYPES[projectType];
  const selectedRole =
    CHAT_ROLE_CHOICES.find((role) => role.id === chatRoleId) ?? CHAT_ROLE_CHOICES[0];
  const activeTab = STUDIO_TABS.find((t) => t.id === studioMode) ?? STUDIO_TABS[0];
  const activePlaceholder = isDeveloperMode ? activeTab.devPlaceholder : activeTab.simplePlaceholder;
  const activeDesignMeta = designPreset
    ? DESIGN_STYLE_PRESETS.find((item) => item.id === designPreset) ?? null
    : null;
  const greetingName = getGreetingName(user?.email, Boolean(user?.isAnonymous ?? true));

  const parsedStackTokens = techStack
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  const toggleTechStackChip = (chip: string) => {
    const exists = parsedStackTokens.some((t) => t.toLowerCase() === chip.toLowerCase());
    const nextTokens = exists
      ? parsedStackTokens.filter((t) => t.toLowerCase() !== chip.toLowerCase())
      : [...parsedStackTokens, chip];
    setTechStack(nextTokens.join(', ').slice(0, 240));
  };

  const latestPrd = prds
    .slice()
    .sort(
      (a, b) =>
        new Date(b.updatedAt || b.createdAt).getTime() -
        new Date(a.updatedAt || a.createdAt).getTime()
    )[0];

  const notifyMaxLengthIfReached = (length: number) => {
    if (length >= MAX_IDEA_LENGTH) {
      if (!maxLimitWarnedRef.current) {
        maxLimitWarnedRef.current = true;
        showToast(MAX_IDEA_WARNING);
      }
    } else {
      maxLimitWarnedRef.current = false;
    }
  };

  const handleIdeaChange = (nextRaw: string) => {
    const nextVal = nextRaw.slice(0, MAX_IDEA_LENGTH);
    setIdea(nextVal);
    if (ideaError) setIdeaError('');
    if (submitError) setSubmitError('');
    notifyMaxLengthIfReached(nextVal.length);
  };

  const handleIdeaPaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const pasted = event.clipboardData.getData('text');
    if (!pasted) return;
    const el = event.currentTarget;
    const selectionLen = (el.selectionEnd ?? 0) - (el.selectionStart ?? 0);
    const projectedLength = idea.length - selectionLen + pasted.length;
    if (projectedLength >= MAX_IDEA_LENGTH) {
      window.setTimeout(() => {
        notifyMaxLengthIfReached(MAX_IDEA_LENGTH);
      }, 0);
    }
  };

  const handleFillSample = () => {
    if (studioMode === 'chat') {
      handleIdeaChange(CHAT_STARTERS[0]);
    } else if (studioMode === 'design') {
      handleIdeaChange(
        activeDesignMeta
          ? `${SAMPLE_IDEA} Nuansa visual ${activeDesignMeta.label.toLowerCase()} dengan fokus keterbacaan cepat di layar desktop dan ponsel.`
          : `${SAMPLE_IDEA} Fokus pada tata letak bersih, kontras teks jelas, dan nyaman di layar desktop maupun ponsel.`
      );
    } else {
      handleIdeaChange(SAMPLE_IDEA);
    }
    ideaInputRef.current?.focus();
  };

  const submitStudio = async () => {
    if (submitting) return;
    setIdeaError('');
    setSubmitError('');
    setDropdownOpen(false);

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

    if (studioMode === 'design') {
      if (trimmed.length < 5) {
        setIdeaError('Tulis arah visual atau konsep desain produk.');
        ideaInputRef.current?.focus();
        return;
      }
      const targetPath = latestPrd ? `/desain/${latestPrd.id}` : '/desain';
      navigate(targetPath, {
        state: {
          initialDirection: trimmed,
          initialPreset: designPreset
        }
      });
      return;
    }

    if (trimmed.length < 20) {
      setIdeaError(
        'Tulis ide minimal 20 karakter agar konteks PRD jelas. Contoh: aplikasi kasir sederhana untuk satu warung.'
      );
      ideaInputRef.current?.focus();
      return;
    }

    if (!quota.isAdmin && quota.remaining <= 0) {
      setSubmitError(
        `Kuota generate hari ini habis, sisa 0 dari ${quota.limit}. Kuota kembali tersedia pukul 00.00 WIB.`
      );
      return;
    }

    const contextNotes: string[] = [];
    if (activeDesignMeta) {
      contextNotes.push(
        `[Arah visual pilihan: ${activeDesignMeta.label} — ${activeDesignMeta.summary}]`
      );
    }
    if (isDeveloperMode && techStack.trim()) {
      contextNotes.push(`[Tech Stack pilihan: ${techStack.trim()}]`);
    }
    const finalIdea = contextNotes.length > 0 ? `${trimmed}\n${contextNotes.join('\n')}` : trimmed;

    setSubmitting(true);
    try {
      await ensureAnonymous();
      void syncQuota();
      const activeSlotId = localStorage.getItem('promptin_active_model_slot') || undefined;
      const res = await requestClarifyQuestions(finalIdea, projectType, activeSlotId);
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
      return;
    }
    if (
      idea.length >= MAX_IDEA_LENGTH &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      event.key.length === 1 &&
      event.currentTarget.selectionStart === event.currentTarget.selectionEnd
    ) {
      showToast(MAX_IDEA_WARNING);
    }
  };

  return (
    <div className="app-main studio-page">
      <div className="studio-glow" aria-hidden="true" />
      <div className="app-wrap studio-wrap">
        <AppTopline
          label="BUAT PRD"
          step={1}
          right={
            <WorkspaceModeSwitcher
              compact
              shortLabelOnMobile
              className="workspace-mode-switcher--topline"
            />
          }
        />

        <div className="studio-stage">
          <header className="studio-hero">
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

          {!quota.isAdmin && quota.remaining <= 0 && studioMode !== 'chat' ? (
            <div className="studio-notices">
              <div className="notice notice--warn">
                <span className="notice__mark" aria-hidden="true" />
                <div>
                  <strong>Kuota generate hari ini habis.</strong> Masuk atau buat akun permanen untuk
                  langsung membuka <strong>+2 kuota gratis ekstra</strong> hari ini!
                  <div className="notice__actions">
                    <button
                      type="button"
                      className="btn btn--primary btn--xs"
                      onClick={() => setAuthModalOpen(true)}
                    >
                      Klaim +2 Kuota Gratis
                    </button>
                    <Link className="btn btn--outline btn--xs" to="/riwayat">
                      Buka Riwayat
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
                  setDropdownOpen(false);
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
                  setDropdownOpen(false);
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
                  setDropdownOpen(false);
                  setIdeaError('');
                  setSubmitError('');
                }}
              >
                <MessageSquare size={15} strokeWidth={1.85} aria-hidden="true" />
                <span>Chat</span>
              </button>
            </div>

            {/* Unified prompt card */}
            <div className="prompt-glow-ring rounded-[1.25rem]">
              <div className={`studio-card${ideaError ? ' is-invalid' : ''}`}>
              <label className="sr-only" htmlFor="idea-input">
                {studioMode === 'chat' ? 'Pertanyaan untuk Chat AI' : 'Ide singkat proyek'}
              </label>
              <textarea
                ref={ideaInputRef}
                className="studio-textarea"
                id="idea-input"
                name="idea"
                maxLength={MAX_IDEA_LENGTH}
                required
                value={idea}
                aria-invalid={ideaError ? 'true' : undefined}
                aria-describedby="idea-error"
                placeholder={activePlaceholder}
                onKeyDown={handleTextareaKeyDown}
                onPaste={handleIdeaPaste}
                onChange={(event) => handleIdeaChange(event.target.value)}
              />

              <div
                className={`mode-collapse${isDeveloperMode ? ' is-open' : ''}`}
                aria-hidden={!isDeveloperMode}
                inert={!isDeveloperMode ? true : undefined}
              >
                <div className="mode-collapse__inner">
                  <div className="studio-tech-strip" role="group" aria-label="Tech stack opsional">
                    <div className="studio-tech-strip__head">
                      <label className="mono studio-tech-strip__label" htmlFor="studio-tech-stack">
                        TECH STACK
                      </label>
                      <div className="studio-tech-chips">
                        {TECH_STACK_CHIPS.map((chip) => {
                          const active = parsedStackTokens.some(
                            (t) => t.toLowerCase() === chip.toLowerCase()
                          );
                          return (
                            <button
                              key={chip}
                              type="button"
                              className={`studio-preset-btn${active ? ' is-active' : ''}`}
                              aria-pressed={active ? 'true' : 'false'}
                              onClick={() => toggleTechStackChip(chip)}
                            >
                              {chip}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <input
                      id="studio-tech-stack"
                      type="text"
                      className="input studio-tech-strip__input"
                      maxLength={240}
                      value={techStack}
                      onChange={(event) => setTechStack(event.target.value)}
                      placeholder="Opsional — mis. React, Express, Firebase"
                    />
                  </div>
                </div>
              </div>

              {studioMode === 'design' ? (
                <div
                  key="studio-design-strip"
                  className="studio-design-strip tab-panel-enter"
                  role="group"
                  aria-label="Pilih gaya visual"
                >
                  <div className="studio-design-strip__head">
                    <span className="mono studio-design-strip__label">ARAH VISUAL</span>
                    <span className="studio-design-strip__summary">
                      {activeDesignMeta
                        ? activeDesignMeta.summary
                        : 'Opsional — pilih arah visual atau biarkan kosong agar mengikuti deskripsimu.'}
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
                          onClick={() =>
                            setDesignPreset((prev) => (prev === preset.id ? null : preset.id))
                          }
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
                        maxLimitWarnedRef.current = false;
                        ideaInputRef.current?.focus();
                      }}
                    >
                      <RotateCcw size={13} strokeWidth={1.9} aria-hidden="true" />
                      <span>Bersihkan</span>
                    </button>
                  ) : null}

                  {/* Custom DESIGN.md Dropdown Popup for Template or Chat Role (Developer Mode only) */}
                  {isDeveloperMode ? (
                    <div className="studio-dropdown mode-inline-reveal" ref={dropdownRef}>
                      <button
                        type="button"
                        id={studioMode === 'chat' ? 'studio-chat-role' : 'studio-project-type'}
                        className={`studio-dropdown__trigger${dropdownOpen ? ' is-open' : ''}`}
                        aria-haspopup="listbox"
                        aria-expanded={dropdownOpen}
                        onClick={() => setDropdownOpen((prev) => !prev)}
                      >
                        <span className="studio-dropdown__trigger-text">
                          {studioMode === 'chat'
                            ? `Peran: ${selectedRole.label}`
                            : `Template: ${selectedType.label}`}
                        </span>
                        <ChevronDown
                          size={14}
                          strokeWidth={2}
                          className="studio-dropdown__chevron"
                          aria-hidden="true"
                        />
                      </button>

                      {dropdownOpen && typeof document !== 'undefined'
                        ? createPortal(
                            <>
                              <div
                                className="studio-dropdown__backdrop"
                                aria-hidden="true"
                                onClick={() => setDropdownOpen(false)}
                              />
                              <div
                                ref={menuRef}
                                className="studio-dropdown__menu"
                                style={{ top: `${menuPos.top}px`, left: `${menuPos.left}px` }}
                                role="listbox"
                                aria-label={
                                  studioMode === 'chat'
                                    ? 'Pilih peran asisten chat'
                                    : 'Pilih template proyek'
                                }
                              >
                                <div className="studio-dropdown__sheet-head">
                                  <span className="studio-dropdown__sheet-title">
                                    {studioMode === 'chat'
                                      ? 'Pilih peran asisten'
                                      : 'Pilih template proyek'}
                                  </span>
                                  <button
                                    type="button"
                                    className="studio-dropdown__sheet-close"
                                    aria-label="Tutup daftar pilihan"
                                    onClick={() => setDropdownOpen(false)}
                                  >
                                    <X size={16} aria-hidden="true" />
                                  </button>
                                </div>
                                {studioMode === 'chat'
                                  ? CHAT_ROLE_CHOICES.map((role) => {
                                      const active = role.id === chatRoleId;
                                      return (
                                        <button
                                          key={role.id}
                                          type="button"
                                          role="option"
                                          aria-selected={active}
                                          className={`studio-dropdown__item${active ? ' is-active' : ''}`}
                                          onClick={() => {
                                            setChatRoleId(role.id);
                                            setDropdownOpen(false);
                                          }}
                                        >
                                          <div className="studio-dropdown__item-head">
                                            <span className="studio-dropdown__item-name">
                                              {role.label}
                                            </span>
                                            <span className="studio-dropdown__dot" aria-hidden="true" />
                                          </div>
                                          <span className="studio-dropdown__item-desc">{role.desc}</span>
                                        </button>
                                      );
                                    })
                                  : PROJECT_TYPE_ORDER.map((id) => {
                                      const type = PROJECT_TYPES[id];
                                      const active = projectType === type.id;
                                      return (
                                        <button
                                          key={type.id}
                                          type="button"
                                          role="option"
                                          aria-selected={active}
                                          className={`studio-dropdown__item${active ? ' is-active' : ''}`}
                                          onClick={() => {
                                            setProjectType(type.id);
                                            setSubmitError('');
                                            setDropdownOpen(false);
                                          }}
                                        >
                                          <div className="studio-dropdown__item-head">
                                            <span className="studio-dropdown__item-name">
                                              {type.label}
                                            </span>
                                            <span className="studio-dropdown__dot" aria-hidden="true" />
                                          </div>
                                          <span className="studio-dropdown__item-desc">
                                            {type.shortDesc}
                                          </span>
                                        </button>
                                      );
                                    })}
                              </div>
                            </>,
                            document.body
                          )
                        : null}
                    </div>
                  ) : null}
                </div>

                <div className="studio-toolbar__right">
                  {isDeveloperMode ? (
                    <span className="mode-inline-reveal">
                      <ModelSelector compact />
                    </span>
                  ) : null}

                  <span
                    className="studio-quota-inline tabular-nums"
                    aria-label={
                      quota.isAdmin || quota.limit >= 999
                        ? 'Akun admin dengan kuota tanpa batas'
                        : `Kuota ${quota.remaining} dari ${quota.limit}, reset pukul 00.00`
                    }
                  >
                    {quota.isAdmin || quota.limit >= 999
                      ? 'Admin · Tanpa batas'
                      : `Kuota ${quota.remaining}/${quota.limit} · Reset 00.00`}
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
            </div>

            {submitting ? (
              <div className="mt-3 flex items-center justify-center tab-panel-enter">
                <LatticeLoader
                  grid={3}
                  pattern="orbit"
                  shape="round"
                  color="#4338ca"
                  cellSize={5}
                  gap={2}
                  fontSize={13}
                  label={
                    studioMode === 'chat'
                      ? 'Menyiapkan ruang diskusi AI...'
                      : 'Menyusun pertanyaan klarifikasi...'
                  }
                />
              </div>
            ) : null}

            {ideaError || submitError ? (
              <div key={`feedback-${studioMode}`} className="studio-feedback tab-panel-enter">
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
            ) : null}
          </form>

          {/* Contextual starter prompts only in chat mode */}
          {studioMode === 'chat' ? (
            <section
              key="quick-chat"
              className="studio-quick tab-panel-enter"
              aria-label="Contoh pertanyaan cepat"
            >
              <span className="mono studio-quick__label">CONTOH PERTANYAAN CEPAT</span>
              <div className="studio-starter-grid">
                {CHAT_STARTERS.map((starter) => (
                  <button
                    key={starter}
                    type="button"
                    className="studio-starter-btn"
                    onClick={() => {
                      handleIdeaChange(starter);
                      ideaInputRef.current?.focus();
                    }}
                  >
                    {starter}
                  </button>
                ))}
              </div>
            </section>
          ) : null}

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
      <AuthDialog open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
    </div>
  );
}
