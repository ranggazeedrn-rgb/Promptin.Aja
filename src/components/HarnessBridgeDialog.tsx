import {
  Check,
  Code2,
  Copy,
  Cpu,
  KeyRound,
  LogIn,
  Plug,
  RefreshCw,
  Terminal,
  Trash2,
  Workflow,
  X
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { useToast } from '../hooks/useToast';
import { copyText } from '../lib/clipboard';
import { formatDateTime } from '../lib/formatters';
import { createBridgeToken, fetchBridgeTokens, revokeBridgeToken } from '../services/api';
import type { AuthUserState, BridgeTokenDto } from '../types';
import { AgentRelay } from './ui/AgentRelay';
import { SlideCommit } from './ui/SlideCommit';

interface HarnessBridgeDialogProps {
  open: boolean;
  onClose: () => void;
  user: AuthUserState | null;
  prdId: string;
  prdTitle: string;
  hasRealPrd: boolean;
  liveFramesCount: number;
  onOpenAuth: () => void;
}

const PUBLIC_ORIGIN = 'https://promptinaja.my.id';

export function HarnessBridgeDialog({
  open,
  onClose,
  user,
  prdId,
  prdTitle,
  hasRealPrd,
  liveFramesCount,
  onOpenAuth
}: HarnessBridgeDialogProps) {
  const { showToast } = useToast();

  const isAuthenticatedUser = Boolean(user && !user.isAnonymous);

  const [tokens, setTokens] = useState<BridgeTokenDto[]>([]);
  const [loadingTokens, setLoadingTokens] = useState(false);
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [tokenName, setTokenName] = useState('');
  const [creating, setCreating] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [confirmRevokeId, setConfirmRevokeId] = useState<string | null>(null);
  const [freshToken, setFreshToken] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<'token' | 'rest' | 'mcp' | null>(null);
  const [docTab, setDocTab] = useState<'rest' | 'mcp'>('rest');

  const loadTokens = useCallback(async () => {
    if (!isAuthenticatedUser) {
      setTokens([]);
      return;
    }
    setLoadingTokens(true);
    setTokenError(null);
    try {
      const res = await fetchBridgeTokens();
      setTokens(Array.isArray(res.tokens) ? res.tokens : []);
    } catch (err) {
      setTokenError(err instanceof Error ? err.message : 'Gagal memuat token.');
    } finally {
      setLoadingTokens(false);
    }
  }, [isAuthenticatedUser]);

  useEffect(() => {
    if (!open) {
      setFreshToken(null);
      setCopiedKey(null);
      setTokenError(null);
      setConfirmRevokeId(null);
      return;
    }
    if (isAuthenticatedUser) {
      void loadTokens();
    }
  }, [open, isAuthenticatedUser, loadTokens]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const targetPrdId = hasRealPrd ? prdId : '<PRD_ID>';
  const projectGetUrl = `${PUBLIC_ORIGIN}/api/bridge/projects/${targetPrdId}`;
  const framePostUrl = `${PUBLIC_ORIGIN}/api/bridge/projects/${targetPrdId}/frames`;
  const feedbackGetUrl = `${PUBLIC_ORIGIN}/api/bridge/projects/${targetPrdId}/feedback?status=open`;
  const feedbackPatchUrl = `${PUBLIC_ORIGIN}/api/bridge/projects/${targetPrdId}/feedback/<FEEDBACK_ID>`;
  const designPutUrl = `${PUBLIC_ORIGIN}/api/bridge/projects/${targetPrdId}/design`;
  const mcpUrl = `${PUBLIC_ORIGIN}/api/bridge/mcp`;

  const restInstructions = useMemo(() => {
    const tokenPlaceholder = freshToken || 'pa_live_TOKEN_ANDA';
    return [
      `Hubungkan agent coding ke proyek Promptin.Aja "${prdTitle}" (${targetPrdId}).`,
      '',
      '1. Ambil PRD.md, DESIGN.md, dan frame aktif:',
      `curl -s "${projectGetUrl}" \\`,
      `  -H "Authorization: Bearer ${tokenPlaceholder}"`,
      '',
      '2. Cek antrean catatan revisi yang terbuka (status=open):',
      `curl -s "${feedbackGetUrl}" \\`,
      `  -H "Authorization: Bearer ${tokenPlaceholder}"`,
      '',
      '3. Kirim atau perbarui frame UI ke Live Canvas (maks. 150 KB):',
      `curl -s -X POST "${framePostUrl}" \\`,
      `  -H "Authorization: Bearer ${tokenPlaceholder}" \\`,
      '  -H "Content-Type: application/json" \\',
      '  -d \'{"frameId":"desktop-home","label":"Desktop Home","kind":"desktop","width":1280,"height":800,"html":"<!doctype html><html><body><main><h1>Preview</h1></main></body></html>"}\'',
      '',
      '4. Tandai catatan revisi selesai (resolved) setelah frame diperbarui:',
      `curl -s -X PATCH "${feedbackPatchUrl}" \\`,
      `  -H "Authorization: Bearer ${tokenPlaceholder}" \\`,
      '  -H "Content-Type: application/json" \\',
      '  -d \'{"status":"resolved"}\'',
      '',
      '5. Sinkronkan balik DESIGN.md yang disempurnakan agent (maks. 100 KB):',
      `curl -s -X PUT "${designPutUrl}" \\`,
      `  -H "Authorization: Bearer ${tokenPlaceholder}" \\`,
      '  -H "Content-Type: application/json" \\',
      '  -d \'{"designMarkdown":"# DESIGN.md\\n\\n..."}\''
    ].join('\n');
  }, [
    designPutUrl,
    feedbackGetUrl,
    feedbackPatchUrl,
    framePostUrl,
    freshToken,
    prdTitle,
    projectGetUrl,
    targetPrdId
  ]);

  const mcpConfigJson = useMemo(() => {
    const tokenPlaceholder = freshToken || 'pa_live_TOKEN_ANDA';
    return JSON.stringify(
      {
        mcpServers: {
          'promptin-aja': {
            type: 'http',
            url: mcpUrl,
            headers: {
              Authorization: `Bearer ${tokenPlaceholder}`
            }
          }
        }
      },
      null,
      2
    );
  }, [freshToken, mcpUrl]);

  const handleCreateToken = async (e: FormEvent) => {
    e.preventDefault();
    if (creating || !isAuthenticatedUser) return;
    const cleanName = tokenName.trim() || 'OpenCode HP';
    setCreating(true);
    setTokenError(null);
    try {
      const res = await createBridgeToken(cleanName);
      setFreshToken(res.token);
      setTokens((prev) => [res.record, ...prev]);
      setTokenName('');
      showToast('Token Harness dibuat. Salin sekarang sebelum dialog ditutup.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal membuat token.';
      setTokenError(msg);
      showToast(msg);
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async (id: string) => {
    if (revokingId) return;
    setRevokingId(id);
    setTokenError(null);
    try {
      await revokeBridgeToken(id);
      setTokens((prev) => prev.filter((item) => item.id !== id));
      setConfirmRevokeId((curr) => (curr === id ? null : curr));
      showToast('Token Harness dicabut.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mencabut token.';
      setTokenError(msg);
      showToast(msg);
      throw err;
    } finally {
      setRevokingId(null);
    }
  };

  const handleCopy = async (
    text: string,
    key: 'token' | 'rest' | 'mcp',
    successMessage: string
  ) => {
    try {
      await copyText(text);
      setCopiedKey(key);
      showToast(successMessage);
      window.setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? null : curr));
      }, 1800);
    } catch {
      showToast('Gagal menyalin ke papan klip.');
    }
  };

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-end md:items-center justify-center bg-black/45 backdrop-blur-[2px] md:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="harness-bridge-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full md:max-w-xl max-h-[90dvh] flex flex-col bg-[#fcfbf9] text-[#171717] border border-[#e5e5e5] rounded-t-3xl md:rounded-3xl shadow-[0_24px_60px_rgba(23,23,23,0.18)] overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-4 border-b border-[#e5e5e5] bg-white">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[0.6875rem] font-medium tracking-[0.06em] text-[#4338ca] uppercase">
                <Plug size={12} aria-hidden="true" />
                <span>HARNESS BRIDGE</span>
              </span>
              {liveFramesCount > 0 ? (
                <span className="inline-flex items-center gap-1 font-mono text-[0.65rem] px-2 py-0.5 rounded-full bg-[#ecfdf5] text-[#15803d] border border-[#bbf7d0]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#15803d]" />
                  <span>{liveFramesCount} live</span>
                </span>
              ) : null}
            </div>
            <h2
              id="harness-bridge-title"
              className="font-serif text-xl sm:text-2xl font-normal text-[#171717] mt-1 leading-tight"
            >
              Hubungkan Agent Eksternal
            </h2>
            <p className="font-sans text-xs text-[#666666] mt-1 truncate">
              Proyek: <strong className="text-[#171717] font-medium">{prdTitle}</strong>{' '}
              <span className="font-mono text-[0.6875rem] text-[#737373]">({targetPrdId})</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog Harness Bridge"
            className="w-11 h-11 shrink-0 rounded-full border border-[#e5e5e5] bg-[#fcfbf9] hover:border-[#171717] flex items-center justify-center text-[#171717] transition"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))]">
          {!isAuthenticatedUser ? (
            <div className="bg-white border border-[#e5e5e5] rounded-2xl p-4 sm:p-5 space-y-3">
              <p className="font-mono text-[0.6875rem] font-medium tracking-[0.06em] text-[#4338ca] uppercase">
                LOGIN DIPERLUKAN
              </p>
              <p className="font-sans text-sm text-[#171717] leading-relaxed">
                Masuk dengan akun Google, GitHub, atau Email untuk membuat token akses pribadi dan menyinkronkan frame HTML dari OpenCode, Claude Code, Codex, atau Anti-Gravity langsung ke kanvas ini.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAuth();
                }}
                className="inline-flex items-center justify-center gap-2 w-full sm:w-auto min-h-[44px] px-5 rounded-full bg-[#171717] text-white text-xs sm:text-sm font-medium hover:bg-[#4338ca] transition"
              >
                <LogIn size={15} aria-hidden="true" />
                <span>Masuk ke Akun</span>
              </button>
            </div>
          ) : (
            <>
              {!hasRealPrd ? (
                <div className="bg-[#fffbeb] border border-[#fde68a] text-[#92400e] rounded-2xl p-3.5 text-xs leading-relaxed">
                  Pilih atau buat PRD tersimpan terlebih dahulu agar agent eksternal punya ID proyek yang valid untuk dibaca dan dikirimi frame.
                </div>
              ) : null}

              {/* Interactive Agent Routing Diagram */}
              <AgentRelay
                hubLabel="Promptin.Aja"
                hubSubtitle="Harness Bridge"
                ariaLabel="Diagram routing Harness Bridge ke agent eksternal"
                nodes={[
                  {
                    id: 'opencode',
                    label: 'OpenCode',
                    subtitle: 'CLI / Agent',
                    icon: <Terminal size={14} />,
                    detail:
                      'Baca PRD.md & DESIGN.md via REST API atau MCP, kirim frame Live Canvas baru, lalu tandai catatan revisi selesai.'
                  },
                  {
                    id: 'claude-code',
                    label: 'Claude Code',
                    subtitle: 'MCP Server',
                    icon: <Code2 size={14} />,
                    detail:
                      'Sambungkan endpoint POST /api/bridge/mcp dengan token Bearer untuk membaca blueprint dan menyinkronkan revisi dua arah.'
                  },
                  {
                    id: 'codex',
                    label: 'Codex',
                    subtitle: 'REST API',
                    icon: <Cpu size={14} />,
                    detail:
                      'Ambil konteks proyek dari GET /api/bridge/projects/:prdId lalu dorong prototipe HTML terisolasi ke canvas.'
                  },
                  {
                    id: 'mcp',
                    label: 'MCP',
                    subtitle: '6 Tools Aktif',
                    icon: <Workflow size={14} />,
                    detail:
                      'Menyediakan get_project_blueprint, push_canvas_frame, delete_canvas_frame, list_canvas_feedback, resolve_canvas_feedback, dan update_design_md.'
                  }
                ]}
              />

              {/* Token Creation */}
              <section className="bg-white border border-[#e5e5e5] rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <KeyRound size={14} className="text-[#4338ca]" aria-hidden="true" />
                    <h3 className="font-sans text-sm font-semibold text-[#171717]">
                      Token Akses Harness
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadTokens()}
                    disabled={loadingTokens}
                    className="inline-flex items-center gap-1 min-h-[36px] px-2.5 rounded-full text-xs text-[#666666] hover:text-[#171717] hover:bg-[#f3f0e8] transition"
                    aria-label="Muat ulang daftar token"
                  >
                    <RefreshCw size={12} className={loadingTokens ? 'animate-spin' : ''} aria-hidden="true" />
                    <span>Segarkan</span>
                  </button>
                </div>

                <form onSubmit={handleCreateToken} className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={tokenName}
                    onChange={(e) => setTokenName(e.target.value)}
                    placeholder="Nama perangkat/agent (mis. OpenCode HP)"
                    maxLength={60}
                    disabled={creating}
                    aria-label="Nama token Harness"
                    className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-xl border border-[#e5e5e5] bg-[#fcfbf9] text-sm text-[#171717] placeholder:text-[#8c8c8c] focus:outline-none focus:border-[#4338ca]"
                  />
                  <button
                    type="submit"
                    disabled={creating}
                    className="min-h-[44px] px-4 rounded-full bg-[#171717] text-white text-xs font-medium hover:bg-[#4338ca] transition disabled:opacity-50 shrink-0 whitespace-nowrap"
                  >
                    {creating ? 'Membuat…' : 'Buat Token'}
                  </button>
                </form>

                {tokenError ? (
                  <p role="alert" className="text-xs text-[#b91c1c] bg-[#fef2f2] border border-[#fecaca] rounded-xl px-3 py-2">
                    {tokenError}
                  </p>
                ) : null}

                {freshToken ? (
                  <div className="rounded-xl border border-[#c7d2fe] bg-[#eef2ff] p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[0.6875rem] font-medium text-[#3730a3] uppercase">
                        TOKEN BARU · TAMPIL 1× SAJA
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopy(freshToken, 'token', 'Token Harness disalin.')
                        }
                        className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-full bg-[#4338ca] text-white text-xs font-medium hover:bg-[#312e81] transition shrink-0"
                      >
                        {copiedKey === 'token' ? (
                          <Check size={13} aria-hidden="true" />
                        ) : (
                          <Copy size={13} aria-hidden="true" />
                        )}
                        <span>{copiedKey === 'token' ? 'Tersalin' : 'Salin'}</span>
                      </button>
                    </div>
                    <code className="block font-mono text-xs text-[#1e1b4b] bg-white/85 border border-[#c7d2fe] rounded-lg px-2.5 py-2 break-all select-all">
                      {freshToken}
                    </code>
                    <p className="text-[0.75rem] text-[#3730a3]">
                      Salin dan simpan token ini sekarang. Setelah dialog ditutup, nilai token tidak bisa dilihat lagi.
                    </p>
                  </div>
                ) : null}

                {/* Token List */}
                <div className="space-y-2 pt-1">
                  {loadingTokens && tokens.length === 0 ? (
                    <p className="text-xs text-[#666666] py-2">Memuat token aktif…</p>
                  ) : tokens.length === 0 ? (
                    <p className="text-xs text-[#666666] py-2">
                      Belum ada token aktif. Buat token pertama untuk menghubungkan OpenCode atau Claude Code.
                    </p>
                  ) : (
                    tokens.map((tok) => {
                      const isConfirming = confirmRevokeId === tok.id;
                      return (
                        <div
                          key={tok.id}
                          className="rounded-xl border border-[#e5e5e5] bg-[#fcfbf9] px-3 py-2.5 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2.5">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-sans text-xs sm:text-sm font-medium text-[#171717] truncate">
                                  {tok.name}
                                </span>
                                <code className="font-mono text-[0.6875rem] text-[#525252] bg-white border border-[#e5e5e5] rounded px-1.5 py-0.5 shrink-0">
                                  {tok.prefix}
                                </code>
                                {tok.lastUsedAt ? (
                                  <span className="inline-flex items-center gap-1 font-mono text-[0.625rem] px-1.5 py-0.5 rounded-full bg-[#ecfdf5] text-[#15803d] border border-[#bbf7d0] shrink-0">
                                    <span className="w-1.5 h-1.5 rounded-full bg-[#15803d]" />
                                    <span>Terhubung</span>
                                  </span>
                                ) : null}
                              </div>
                              <p className="font-mono text-[0.65rem] text-[#737373] mt-0.5 truncate">
                                Dibuat {formatDateTime(tok.createdAt)}
                                {tok.lastUsedAt
                                  ? ` · Terakhir aktif ${formatDateTime(tok.lastUsedAt)}`
                                  : ' · Belum dipakai'}
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={revokingId === tok.id}
                              onClick={() =>
                                setConfirmRevokeId((curr) => (curr === tok.id ? null : tok.id))
                              }
                              className="inline-flex items-center gap-1 min-h-[40px] px-3 rounded-full border border-[#fecaca] bg-white text-xs font-medium text-[#b91c1c] hover:bg-[#fef2f2] transition disabled:opacity-50 shrink-0"
                            >
                              <Trash2 size={12} aria-hidden="true" />
                              <span>{isConfirming ? 'Batal' : 'Cabut'}</span>
                            </button>
                          </div>

                          {isConfirming ? (
                            <div className="pt-2 border-t border-[#eceae4] space-y-1.5 tab-panel-enter">
                              <p className="text-[0.72rem] text-[#737373]">
                                Agent yang memakai token <strong>{tok.prefix}</strong> akan langsung kehilangan akses.
                              </p>
                              <SlideCommit
                                variant="danger"
                                label="Geser untuk cabut token"
                                committedLabel="Token dicabut"
                                disabled={revokingId === tok.id}
                                onCommit={() => handleRevoke(tok.id)}
                              />
                            </div>
                          ) : null}
                        </div>
                      );
                    })
                  )}
                </div>
              </section>

              {/* REST API | MCP Tabs */}
              <section className="bg-white border border-[#e5e5e5] rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Terminal size={14} className="text-[#4338ca] shrink-0" aria-hidden="true" />
                    <h3 className="font-sans text-sm font-semibold text-[#171717] truncate">
                      Integrasi Agent
                    </h3>
                  </div>

                  <div
                    className="inline-flex items-center bg-[#f3f0e8] p-0.5 rounded-full border border-[#e5e5e5]"
                    role="tablist"
                    aria-label="Mode integrasi agent"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={docTab === 'rest'}
                      onClick={() => setDocTab('rest')}
                      className={`min-h-[34px] px-3 rounded-full text-xs font-medium transition ${
                        docTab === 'rest'
                          ? 'bg-white text-[#171717] shadow-xs'
                          : 'text-[#666666] hover:text-[#171717]'
                      }`}
                    >
                      REST API
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={docTab === 'mcp'}
                      onClick={() => setDocTab('mcp')}
                      className={`min-h-[34px] px-3 rounded-full text-xs font-medium transition ${
                        docTab === 'mcp'
                          ? 'bg-white text-[#171717] shadow-xs'
                          : 'text-[#666666] hover:text-[#171717]'
                      }`}
                    >
                      MCP
                    </button>
                  </div>
                </div>

                {docTab === 'rest' ? (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-sans text-xs text-[#666666] leading-relaxed flex-1 min-w-[200px]">
                        Perintah <code className="font-mono text-[#171717]">curl</code> dua arah: baca blueprint &amp; revisi terbuka, kirim frame (maks. 150 KB), lalu update <code className="font-mono text-[#171717]">DESIGN.md</code>.
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopy(
                            restInstructions,
                            'rest',
                            'Instruksi REST API disalin.'
                          )
                        }
                        className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-full bg-[#4338ca] text-white text-xs font-medium hover:bg-[#312e81] transition shrink-0 whitespace-nowrap"
                      >
                        {copiedKey === 'rest' ? (
                          <Check size={13} aria-hidden="true" />
                        ) : (
                          <Copy size={13} aria-hidden="true" />
                        )}
                        <span>
                          {copiedKey === 'rest' ? 'Tersalin' : 'Salin Instruksi REST'}
                        </span>
                      </button>
                    </div>
                    <pre className="font-mono text-[0.6875rem] leading-relaxed text-[#262626] bg-[#f7f5ef] border border-[#e5e5e5] rounded-xl p-3 overflow-x-auto max-h-52 whitespace-pre-wrap break-all select-all">
                      {restInstructions}
                    </pre>
                  </>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-sans text-xs text-[#666666] leading-relaxed flex-1 min-w-[200px]">
                        Tempel konfigurasi JSON berikut ke pengaturan MCP di <strong>OpenCode</strong>, <strong>Claude Code</strong>, atau <strong>Codex</strong> (gunakan <code className="font-mono text-[#171717]">prdId: {targetPrdId}</code> saat memanggil tools).
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopy(
                            mcpConfigJson,
                            'mcp',
                            'Konfigurasi MCP disalin ke papan klip.'
                          )
                        }
                        className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-full bg-[#4338ca] text-white text-xs font-medium hover:bg-[#312e81] transition shrink-0 whitespace-nowrap"
                      >
                        {copiedKey === 'mcp' ? (
                          <Check size={13} aria-hidden="true" />
                        ) : (
                          <Copy size={13} aria-hidden="true" />
                        )}
                        <span>
                          {copiedKey === 'mcp' ? 'Tersalin' : 'Salin Konfigurasi MCP'}
                        </span>
                      </button>
                    </div>
                    <pre className="font-mono text-[0.6875rem] leading-relaxed text-[#262626] bg-[#f7f5ef] border border-[#e5e5e5] rounded-xl p-3 overflow-x-auto max-h-48 whitespace-pre-wrap break-all select-all">
                      {mcpConfigJson}
                    </pre>
                    <div className="bg-[#f7f5ef] border border-[#e5e5e5] rounded-xl p-3 space-y-1.5">
                      <p className="font-mono text-[0.65rem] uppercase tracking-[0.06em] text-[#525252]">
                        Tools MCP Tersedia (POST /api/bridge/mcp)
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 font-mono text-[0.6875rem] text-[#171717]">
                        <span>• get_project_blueprint</span>
                        <span>• push_canvas_frame</span>
                        <span>• delete_canvas_frame</span>
                        <span>• list_canvas_feedback</span>
                        <span>• resolve_canvas_feedback</span>
                        <span>• update_design_md</span>
                      </div>
                    </div>
                  </>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
