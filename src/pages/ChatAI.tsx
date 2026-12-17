import { ArrowRight, Check, Copy, RotateCcw, Send, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AppFooter } from '../components/AppFooter';
import { AppTopline } from '../components/AppTopline';
import { MarkdownView } from '../components/MarkdownView';
import { usePrdStore } from '../hooks/usePrdStore';
import { useToast } from '../hooks/useToast';
import { copyText } from '../lib/clipboard';
import { getSamplePrd } from '../lib/export-builders';
import { formatRelative, truncate } from '../lib/formatters';
import { requestGeminiChat } from '../services/api';
import type { ChatMessageItem, ChatRoleId, PrdDocument } from '../types';

interface RoleOption {
  id: ChatRoleId;
  label: string;
  modelLabel: string;
  tag: string;
  description: string;
  defaultInstruction: string;
  starters: string[];
}

const ROLE_OPTIONS: ReadonlyArray<RoleOption> = [
  {
    id: 'general',
    label: 'Konsultan PRD & Produk',
    modelLabel: 'gemini-3.5-flash-lite · low',
    tag: 'UMUM',
    description: 'Membantu konsep produk, prioritas MVP (MoSCoW), dan ruang lingkup.',
    defaultInstruction:
      'Konsultan Produk & PRD senior Promptin.Aja: memberi masukan terstruktur untuk mematangkan ide, persona, dan batas MVP.',
    starters: [
      'Bantu pecah ide aplikasi kasir warung kopi jadi fitur Must dan Out of scope.',
      'Bagaimana cara menguji apakah ide MVP saya sudah cukup sempit untuk versi pertama?'
    ]
  },
  {
    id: 'fast',
    label: 'Asisten Kilat',
    modelLabel: 'gemini-3.5-flash-lite · minimal',
    tag: 'CEPAT',
    description: 'Jawaban ringkas langsung ke inti untuk tanya istilah atau cek daftar.',
    defaultInstruction:
      'Asisten Kilat Promptin.Aja: menjawab sangat singkat, padat, dan praktis tanpa basa-basi panjang.',
    starters: [
      'Sebutkan 5 contoh pertanyaan klarifikasi paling penting sebelum membuat aplikasi CRUD.',
      'Apa bedanya AGENTS.md dan CLAUDE.md secara singkat?'
    ]
  },
  {
    id: 'reasoning',
    label: 'Arsitek Sistem & Penalaran',
    modelLabel: 'gemini-3.5-flash-lite · high',
    tag: 'MENDALAM',
    description: 'Analisis arsitektur, struktur data, keamanan, dan kasus tepi.',
    defaultInstruction:
      'Arsitek Sistem & Penalaran Mendalam: membedah skema data, aturan akses server, risiko teknis, dan kasus tepi secara sistematis.',
    starters: [
      'Review risiko keamanan dan pembatasan akses untuk aplikasi multi-pengguna berbasis Firestore.',
      'Rancang struktur koleksi database dan aturan validasi untuk sistem booking klinik kecil.'
    ]
  },
  {
    id: 'interactive',
    label: 'Desainer Alur Interaktif',
    modelLabel: 'gemini-3.5-flash-lite · medium',
    tag: 'INTERAKTIF',
    description: 'Merancang user flow, state antarmuka, dan microcopy ramah pengguna.',
    defaultInstruction:
      'Desainer Alur Interaktif & UX: menyusun alur layar langkah demi langkah, state UI, aksesibilitas, dan microcopy bahasa Indonesia.',
    starters: [
      'Susun alur layar dan state kosong/error untuk form pemesanan satu halaman di ponsel.',
      'Bagaimana desain dialog ekspor agar nyaman dipakai di layar 360px?'
    ]
  },
  {
    id: 'custom',
    label: 'Peran Kustom',
    modelLabel: 'gemini-3.5-flash-lite · low',
    tag: 'KUSTOM',
    description: 'Tulis sendiri instruksi peran sesuai kebutuhan spesifikmu.',
    defaultInstruction:
      'Kamu adalah reviewer kode dan spesifikasi teknis yang teliti, kritis, dan selalu memberi langkah uji yang konkret.',
    starters: [
      'Periksa ide saya dari sudut pandang pengguna awam yang baru pertama kali memakai aplikasi.',
      'Bantu buat daftar kriteria selesai untuk task prompt pertama.'
    ]
  }
] as const;

const STORAGE_KEY = 'promptin-gemini-chat-v1';

interface StoredChatState {
  sessionId: string;
  roleId: ChatRoleId;
  customInstruction: string;
  selectedPrdId: string;
  messages: ChatMessageItem[];
}

function makeSessionId(): string {
  return `chat_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function loadStoredChat(): StoredChatState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredChatState>;
      const validRole = ROLE_OPTIONS.some((r) => r.id === parsed.roleId)
        ? (parsed.roleId as ChatRoleId)
        : 'general';
      return {
        sessionId:
          typeof parsed.sessionId === 'string' && parsed.sessionId.trim()
            ? parsed.sessionId
            : makeSessionId(),
        roleId: validRole,
        customInstruction:
          typeof parsed.customInstruction === 'string'
            ? parsed.customInstruction
            : ROLE_OPTIONS[4].defaultInstruction,
        selectedPrdId: typeof parsed.selectedPrdId === 'string' ? parsed.selectedPrdId : '',
        messages: Array.isArray(parsed.messages) ? parsed.messages.slice(-40) : []
      };
    }
  } catch {
    // Ignore storage error
  }
  return {
    sessionId: makeSessionId(),
    roleId: 'general',
    customInstruction: ROLE_OPTIONS[4].defaultInstruction,
    selectedPrdId: '',
    messages: []
  };
}

function summarizePrdForChat(prd: PrdDocument): {
  title: string;
  projectType: string;
  summary: string;
} {
  const highlights = prd.sections
    .filter((s) => ['ringkasan', 'fitur', 'teknis', 'outscope'].includes(s.id))
    .map((s) => `## ${s.title}\n${s.content}`)
    .join('\n\n')
    .slice(0, 2800);
  return {
    title: prd.title,
    projectType: prd.projectType,
    summary: highlights || prd.idea
  };
}

interface ChatRouteState {
  initialMessage?: string;
  initialRoleId?: ChatRoleId;
  initialPrdId?: string;
}

export function ChatAI() {
  const location = useLocation();
  const navigate = useNavigate();
  const { prds } = usePrdStore();
  const { showToast } = useToast();

  const initialRef = useRef<StoredChatState | null>(null);
  if (!initialRef.current) {
    initialRef.current = loadStoredChat();
  }

  const routeState = (location.state as ChatRouteState | null) ?? null;
  const initialRoleFromRoute =
    routeState?.initialRoleId && ROLE_OPTIONS.some((r) => r.id === routeState.initialRoleId)
      ? routeState.initialRoleId
      : initialRef.current.roleId;
  const initialPrdFromRoute =
    typeof routeState?.initialPrdId === 'string'
      ? routeState.initialPrdId
      : initialRef.current.selectedPrdId;

  const [sessionId, setSessionId] = useState(initialRef.current.sessionId);
  const [roleId, setRoleId] = useState<ChatRoleId>(initialRoleFromRoute);
  const [customInstruction, setCustomInstruction] = useState(
    initialRef.current.customInstruction
  );
  const [selectedPrdId, setSelectedPrdId] = useState(initialPrdFromRoute);
  const [messages, setMessages] = useState<ChatMessageItem[]>(initialRef.current.messages);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const threadRef = useRef<HTMLDivElement | null>(null);
  const launchedFromRouteRef = useRef(false);

  const activeRole = ROLE_OPTIONS.find((r) => r.id === roleId) ?? ROLE_OPTIONS[0];
  const samplePrd = getSamplePrd();

  const selectedPrd: PrdDocument | null =
    selectedPrdId === 'sample'
      ? samplePrd
      : prds.find((item) => item.id === selectedPrdId) ?? null;

  useEffect(() => {
    try {
      const payload: StoredChatState = {
        sessionId,
        roleId,
        customInstruction,
        selectedPrdId,
        messages: messages.slice(-40)
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage error
    }
  }, [sessionId, roleId, customInstruction, selectedPrdId, messages]);

  useEffect(() => {
    const el = threadRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [messages.length, sending]);

  const sendMessage = async (rawText: string, overridePrdId?: string) => {
    const text = rawText.trim();
    if (!text || sending) return;

    const effectivePrdId = overridePrdId ?? selectedPrdId;
    const contextPrd: PrdDocument | null =
      effectivePrdId === 'sample'
        ? samplePrd
        : prds.find((item) => item.id === effectivePrdId) ?? null;

    const userMsg: ChatMessageItem = {
      id: `u_${Date.now().toString(36)}`,
      role: 'user',
      text,
      createdAt: new Date().toISOString()
    };

    const priorHistory = messages.slice(-24).map((m) => ({
      role: m.role,
      text: m.text
    }));

    setMessages((prev) => [...prev, userMsg]);
    setDraft('');
    setChatError(null);
    setSending(true);

    try {
      const res = await requestGeminiChat({
        sessionId,
        roleId,
        message: text,
        history: priorHistory,
        customSystemInstruction: roleId === 'custom' ? customInstruction : undefined,
        prdContext: contextPrd ? summarizePrdForChat(contextPrd) : null
      });

      const assistantMsg: ChatMessageItem = {
        id: `m_${Date.now().toString(36)}`,
        role: 'model',
        text: res.reply,
        model: res.model,
        thinkingLevel: res.thinkingLevel,
        latencyMs: res.latencyMs,
        createdAt: new Date().toISOString()
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (error) {
      const msg =
        error instanceof Error && error.message
          ? error.message
          : 'Layanan Gemini sedang sibuk. Coba lagi sebentar.';
      setMessages((prev) => prev.filter((item) => item.id !== userMsg.id));
      setDraft(text);
      setChatError(msg);
    } finally {
      setSending(false);
    }
  };

  useEffect(() => {
    if (!routeState || launchedFromRouteRef.current) return;
    const incomingMsg = routeState.initialMessage?.trim();
    const incomingPrd = routeState.initialPrdId;
    if (!incomingMsg && !incomingPrd) return;

    launchedFromRouteRef.current = true;
    if (typeof incomingPrd === 'string') {
      setSelectedPrdId(incomingPrd);
    }
    navigate(location.pathname, { replace: true, state: null });
    if (incomingMsg) {
      void sendMessage(incomingMsg, incomingPrd);
    }
    // Only trigger once on route handoff arrival
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeState, location.pathname, navigate]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void sendMessage(draft);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void sendMessage(draft);
    }
  };

  const handleResetChat = () => {
    setMessages([]);
    setSessionId(makeSessionId());
    setChatError(null);
    showToast('Percakapan baru dimulai.');
  };

  const handleCopyReply = (item: ChatMessageItem) => {
    copyText(item.text)
      .then(() => {
        setCopiedId(item.id);
        showToast('Jawaban disalin ke papan klip.');
        window.setTimeout(() => {
          setCopiedId((prev) => (prev === item.id ? null : prev));
        }, 2000);
      })
      .catch(() => {
        showToast('Gagal menyalin otomatis. Pilih teks lalu salin manual.');
      });
  };

  const handleSendToPrd = (sourceText: string) => {
    const cleaned = truncate(sourceText.replace(/[#*`]+/g, ' ').replace(/\s+/g, ' ').trim(), 900);
    navigate('/buat', {
      state: {
        initialIdea: cleaned
      }
    });
  };

  return (
    <div className="app-main">
      <div className="app-wrap">
        <AppTopline
          label="ASISTEN AI GEMINI"
          meta={`${activeRole.modelLabel.toUpperCase()} · ${messages.length} PESAN`}
        />

        <header className="page-head">
          <span className="mono eyebrow">ASISTEN MULTI-TURN · GEMINI</span>
          <h1 className="page-title">
            Diskusi ide dan PRD secara <em>bertahap.</em>
          </h1>
          <p className="page-lede">
            Ajukan pertanyaan lanjutan dalam satu utas percakapan. Lampirkan PRD bila ingin
            membedah dokumen tertentu, atau ubah hasil diskusi menjadi rencana PRD.
          </p>
        </header>

        <section className="chat-shell" aria-label="Chatbot multi-turn Gemini">
          <aside className="chat-controls" aria-label="Pengaturan peran dan konteks asisten">
            <div className="chat-control-block">
              <label className="field__label" htmlFor="chat-prd-context">
                Konteks PRD yang dibahas
              </label>
              <select
                id="chat-prd-context"
                className="select chat-context-select"
                value={selectedPrdId}
                disabled={sending}
                onChange={(event) => setSelectedPrdId(event.target.value)}
              >
                <option value="">Tanpa konteks PRD (diskusi bebas)</option>
                <option value="sample">Contoh PRD · {samplePrd.title}</option>
                {prds.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title} (v{item.currentVersion})
                  </option>
                ))}
              </select>
              {selectedPrd ? (
                <p className="chat-context-active">
                  Terpasang: <strong>{selectedPrd.title}</strong>
                </p>
              ) : null}
            </div>

            <div className="chat-control-block">
              <span className="mono chat-control__eyebrow">PERAN ASISTEN</span>
              <div className="chat-roles" role="radiogroup" aria-label="Pilih peran asisten">
                {ROLE_OPTIONS.map((role) => {
                  const active = role.id === roleId;
                  return (
                    <button
                      key={role.id}
                      type="button"
                      role="radio"
                      aria-checked={active ? 'true' : 'false'}
                      className={`chat-role-card chat-role-card--compact${
                        active ? ' is-active' : ''
                      }`}
                      disabled={sending}
                      onClick={() => setRoleId(role.id)}
                    >
                      <div className="chat-role-card__top">
                        <span className="chat-role-card__title">{role.label}</span>
                        <span className="mono chat-role-card__tag">{role.tag}</span>
                      </div>
                      <p className="chat-role-card__desc">{role.description}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {roleId === 'custom' ? (
              <div className="chat-control-block">
                <div className="field">
                  <label className="field__label" htmlFor="chat-custom-system">
                    Instruksi peran kustom
                  </label>
                  <textarea
                    id="chat-custom-system"
                    className="textarea chat-custom-textarea"
                    rows={3}
                    maxLength={1500}
                    value={customInstruction}
                    onChange={(event) => setCustomInstruction(event.target.value)}
                    placeholder="Contoh: Kamu adalah QA engineer yang mencari celah validasi dan edge case..."
                  />
                </div>
              </div>
            ) : (
              <p className="field__hint chat-model-note">
                Model: <code>gemini-3.5-flash-lite</code> · {activeRole.modelLabel.split('·')[1]?.trim()}
              </p>
            )}
          </aside>

          <div className="chat-panel">
            <div className="chat-panel__head">
              <div className="chat-panel__meta">
                <Sparkles size={16} aria-hidden="true" />
                <div>
                  <strong className="chat-panel__role">{activeRole.label}</strong>
                  <span className="mono chat-panel__model">
                    {activeRole.modelLabel}
                    {selectedPrd ? ` · KONTEKS: ${selectedPrd.title}` : ''}
                  </span>
                </div>
              </div>
              <button
                type="button"
                className="btn btn--outline btn--xs"
                id="chat-reset"
                disabled={sending || messages.length === 0}
                onClick={handleResetChat}
              >
                <RotateCcw size={14} aria-hidden="true" />
                Percakapan baru
              </button>
            </div>

            <div
              ref={threadRef}
              className="chat-thread"
              role="log"
              aria-live="polite"
              aria-label="Riwayat percakapan asisten"
            >
              {messages.length === 0 ? (
                <div className="chat-empty">
                  <span className="mono eyebrow">UTAS BARU</span>
                  <h2 className="chat-empty__title">
                    Mulai diskusi dengan <em>{activeRole.label}.</em>
                  </h2>
                  <p className="chat-empty__copy">
                    {selectedPrd
                      ? `Asisten sudah membawa konteks "${selectedPrd.title}". Tanyakan perbaikan fitur, risiko teknis, atau langkah eksekusi.`
                      : 'Riwayat percakapan dipertahankan di tiap giliran sehingga kamu bisa meminta penjelasan lanjutan, revisi, atau rincian teknis tanpa mengulang konteks awal.'}
                  </p>
                  <div className="chat-starters">
                    {(selectedPrd
                      ? [
                          `Review kekurangan dan risiko tersembunyi dari PRD "${selectedPrd.title}".`,
                          `Pecah fitur Must pada PRD "${selectedPrd.title}" menjadi target rilis minggu pertama.`
                        ]
                      : activeRole.starters
                    ).map((starter) => (
                      <button
                        key={starter}
                        type="button"
                        className="chat-starter"
                        disabled={sending}
                        onClick={() => {
                          void sendMessage(starter);
                        }}
                      >
                        {starter}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((item) => (
                  <article
                    key={item.id}
                    className={`chat-msg chat-msg--${item.role}`}
                    aria-label={item.role === 'user' ? 'Pesan pengguna' : 'Balasan asisten'}
                  >
                    <div className="chat-msg__head">
                      <span className="mono chat-msg__author">
                        {item.role === 'user'
                          ? 'KAMU'
                          : `ASISTEN · ${item.model || activeRole.modelLabel}`}
                      </span>
                      <div className="chat-msg__tools">
                        <span className="mono chat-msg__time tabular-nums">
                          {formatRelative(item.createdAt)}
                          {item.latencyMs ? ` · ${item.latencyMs} ms` : ''}
                        </span>
                        {item.role === 'model' ? (
                          <>
                            <button
                              type="button"
                              className="chat-msg__action"
                              title="Jadikan balasan ini sebagai bahan ide PRD"
                              onClick={() => handleSendToPrd(item.text)}
                            >
                              <span>Jadikan PRD</span>
                              <ArrowRight size={12} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              className="chat-msg__copy"
                              aria-label="Salin balasan asisten"
                              onClick={() => handleCopyReply(item)}
                            >
                              {copiedId === item.id ? (
                                <Check size={14} aria-hidden="true" />
                              ) : (
                                <Copy size={14} aria-hidden="true" />
                              )}
                            </button>
                          </>
                        ) : null}
                      </div>
                    </div>
                    <div className="chat-msg__body">
                      {item.role === 'model' ? (
                        <MarkdownView content={item.text} />
                      ) : (
                        <p className="chat-msg__plain">{item.text}</p>
                      )}
                    </div>
                  </article>
                ))
              )}

              {sending ? (
                <div className="chat-msg chat-msg--model chat-msg--loading" role="status">
                  <div className="chat-msg__head">
                    <span className="mono chat-msg__author">
                      ASISTEN · {activeRole.modelLabel}
                    </span>
                  </div>
                  <div className="inline-loading">
                    <span className="loading-dots" aria-hidden="true">
                      <span />
                      <span />
                      <span />
                    </span>
                    <span className="mono">Menyusun jawaban...</span>
                  </div>
                </div>
              ) : null}
            </div>

            {chatError ? (
              <div className="chat-error" role="alert">
                <span>{chatError}</span>
              </div>
            ) : null}

            <form className="chat-composer" onSubmit={handleSubmit} noValidate>
              <label className="sr-only" htmlFor="chat-input">
                Tulis pesan untuk asisten Gemini
              </label>
              <textarea
                id="chat-input"
                className="textarea chat-composer__input"
                rows={2}
                maxLength={4000}
                value={draft}
                disabled={sending}
                onKeyDown={handleKeyDown}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Tulis pertanyaan atau instruksi lanjutan... (Enter untuk kirim, Shift+Enter untuk baris baru)"
              />
              <button
                type="submit"
                id="chat-send"
                className="btn btn--primary btn--sm"
                disabled={sending || !draft.trim()}
              >
                <Send size={15} aria-hidden="true" />
                {sending ? 'Mengirim...' : 'Kirim'}
              </button>
            </form>
          </div>
        </section>

        <AppFooter />
      </div>
    </div>
  );
}
