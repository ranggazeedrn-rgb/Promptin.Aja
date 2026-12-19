import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Globe2,
  KeyRound,
  LogIn,
  Plug,
  RefreshCw,
  ShieldCheck,
  Terminal,
  Trash2,
  X
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { useToast } from '../hooks/useToast';
import { copyText } from '../lib/clipboard';
import {
  buildDesignPromptForAgent,
  buildFullstackPromptAfterAcc
} from '../lib/design-first-gate';
import { formatDateTime } from '../lib/formatters';
import { createBridgeToken, fetchBridgeTokens, revokeBridgeToken } from '../services/api';
import type { AuthUserState, BridgeTokenDto } from '../types';
import { SlideCommit } from './ui/SlideCommit';

interface HarnessBridgeDialogProps {
  open: boolean;
  onClose: () => void;
  user: AuthUserState | null;
  prdId?: string;
  prdTitle?: string;
  hasRealPrd?: boolean;
  liveFramesCount?: number;
  onOpenAuth: () => void;
}

type IntegrationTab = 'mcp' | 'rest';
type McpClientTab = 'opencode' | 'claude' | 'cursor';

const PUBLIC_ORIGIN = 'https://promptinaja.my.id';
const MCP_URL = `${PUBLIC_ORIGIN}/api/bridge/mcp`;

interface RestEndpointDoc {
  id: string;
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  mode: 'read' | 'write';
  path: string;
  summary: string;
  curl: string;
}

export function HarnessBridgeDialog({
  open,
  onClose,
  user,
  prdId,
  prdTitle,
  hasRealPrd = false,
  liveFramesCount = 0,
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
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [integrationTab, setIntegrationTab] = useState<IntegrationTab>('mcp');
  const [mcpClient, setMcpClient] = useState<McpClientTab>('opencode');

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

  const targetPrdId = hasRealPrd && prdId ? prdId : '<PRD_ID>';
  const tokenPlaceholder = freshToken || 'pa_live_TOKEN_ANDA';

  const latestUsedToken = useMemo(() => {
    let latest: BridgeTokenDto | null = null;
    let latestMs = 0;
    for (const tok of tokens) {
      if (!tok.lastUsedAt) continue;
      const ms = new Date(tok.lastUsedAt).getTime();
      if (!Number.isFinite(ms)) continue;
      if (ms > latestMs) {
        latestMs = ms;
        latest = tok;
      }
    }
    return latest;
  }, [tokens]);

  // Global account MCP configs (setup once — NOT bound to a single prdId)
  const openCodeConfigJson = useMemo(
    () =>
      JSON.stringify(
        {
          $schema: 'https://opencode.ai/config.json',
          mcp: {
            'promptin-aja': {
              type: 'remote',
              url: MCP_URL,
              enabled: true,
              oauth: false,
              headers: {
                Authorization: `Bearer ${tokenPlaceholder}`
              }
            }
          }
        },
        null,
        2
      ),
    [tokenPlaceholder]
  );

  // Verified Claude Code CLI command (official --transport http and --header flags)
  const claudeCodeCommand = useMemo(
    () =>
      `claude mcp add --transport http promptin-aja ${MCP_URL} --header "Authorization: Bearer ${tokenPlaceholder}"`,
    [tokenPlaceholder]
  );

  // Verified Cursor / generic mcpServers config (global, no prdId lock)
  const cursorConfigJson = useMemo(
    () =>
      JSON.stringify(
        {
          mcpServers: {
            'promptin-aja': {
              url: MCP_URL,
              headers: {
                Authorization: `Bearer ${tokenPlaceholder}`
              }
            }
          }
        },
        null,
        2
      ),
    [tokenPlaceholder]
  );

  const restEndpoints = useMemo<ReadonlyArray<RestEndpointDoc>>(() => {
    const projectsListUrl = `${PUBLIC_ORIGIN}/api/bridge/projects`;
    const projectUrl = `${PUBLIC_ORIGIN}/api/bridge/projects/${targetPrdId}`;
    const feedbackUrl = `${PUBLIC_ORIGIN}/api/bridge/projects/${targetPrdId}/feedback?status=open`;
    const framesUrl = `${PUBLIC_ORIGIN}/api/bridge/projects/${targetPrdId}/frames`;
    const frameDeleteUrl = `${PUBLIC_ORIGIN}/api/bridge/projects/${targetPrdId}/frames/<FRAME_ID>`;
    const feedbackPatchUrl = `${PUBLIC_ORIGIN}/api/bridge/projects/${targetPrdId}/feedback/<FEEDBACK_ID>`;
    const designUrl = `${PUBLIC_ORIGIN}/api/bridge/projects/${targetPrdId}/design`;

    return [
      {
        id: 'get-projects',
        method: 'GET',
        mode: 'read',
        path: '/api/bridge/projects',
        summary: 'Daftar seluruh PRD milik akun (prdId, title, updatedAt, frameCount).',
        curl: `curl -s "${projectsListUrl}" \\\n  -H "Authorization: Bearer ${tokenPlaceholder}"`
      },
      {
        id: 'get-project',
        method: 'GET',
        mode: 'read',
        path: `/api/bridge/projects/${targetPrdId}`,
        summary: 'Baca PRD.md, DESIGN.md, metadata, dan daftar frame aktif.',
        curl: `curl -s "${projectUrl}" \\\n  -H "Authorization: Bearer ${tokenPlaceholder}"`
      },
      {
        id: 'get-feedback',
        method: 'GET',
        mode: 'read',
        path: `/api/bridge/projects/${targetPrdId}/feedback?status=open`,
        summary: 'Baca catatan revisi terbuka (status: open, resolved, atau all).',
        curl: `curl -s "${feedbackUrl}" \\\n  -H "Authorization: Bearer ${tokenPlaceholder}"`
      },
      {
        id: 'post-frame',
        method: 'POST',
        mode: 'write',
        path: `/api/bridge/projects/${targetPrdId}/frames`,
        summary: 'Buat atau perbarui 1 frame HTML di Live Design Canvas (maks. 150 KB).',
        curl: [
          `curl -s -X POST "${framesUrl}" \\`,
          `  -H "Authorization: Bearer ${tokenPlaceholder}" \\`,
          '  -H "Content-Type: application/json" \\',
          '  -d \'{"frameId":"desktop-home","label":"Desktop Home","kind":"desktop","width":1280,"height":800,"html":"<!doctype html><html><body><h1>Preview</h1></body></html>"}\''
        ].join('\n')
      },
      {
        id: 'put-design',
        method: 'PUT',
        mode: 'write',
        path: `/api/bridge/projects/${targetPrdId}/design`,
        summary: 'Perbarui isi DESIGN.md proyek dari agen (maks. 100 KB).',
        curl: [
          `curl -s -X PUT "${designUrl}" \\`,
          `  -H "Authorization: Bearer ${tokenPlaceholder}" \\`,
          '  -H "Content-Type: application/json" \\',
          '  -d \'{"designMarkdown":"# DESIGN.md\\n\\n..."}\''
        ].join('\n')
      },
      {
        id: 'patch-feedback',
        method: 'PATCH',
        mode: 'write',
        path: `/api/bridge/projects/${targetPrdId}/feedback/<FEEDBACK_ID>`,
        summary: 'Ubah status catatan revisi (resolved atau open).',
        curl: [
          `curl -s -X PATCH "${feedbackPatchUrl}" \\`,
          `  -H "Authorization: Bearer ${tokenPlaceholder}" \\`,
          '  -H "Content-Type: application/json" \\',
          '  -d \'{"status":"resolved"}\''
        ].join('\n')
      },
      {
        id: 'delete-frame',
        method: 'DELETE',
        mode: 'write',
        path: `/api/bridge/projects/${targetPrdId}/frames/<FRAME_ID>`,
        summary: 'Hapus 1 frame dari Live Design Canvas.',
        curl: `curl -s -X DELETE "${frameDeleteUrl}" \\\n  -H "Authorization: Bearer ${tokenPlaceholder}"`
      }
    ];
  }, [targetPrdId, tokenPlaceholder]);

  const readEndpoints = useMemo(
    () => restEndpoints.filter((item) => item.mode === 'read'),
    [restEndpoints]
  );
  const writeEndpoints = useMemo(
    () => restEndpoints.filter((item) => item.mode === 'write'),
    [restEndpoints]
  );

  const safeAgentRules = useMemo(() => {
    const contextLine =
      hasRealPrd && prdTitle && prdId
        ? `Aturan Aman Promptin.Aja (proyek aktif saat ini: "${prdTitle}", prdId: ${prdId})`
        : 'Aturan Aman Promptin.Aja (MCP Global Akun)';

    return [
      contextLine,
      '',
      '1. Panggil list_projects (atau GET /api/bridge/projects) terlebih dahulu untuk melihat semua proyek PRD milik akun saya.',
      '2. Tanyakan dan minta konfirmasi saya proyek (prdId) mana yang dipilih sebelum mengambil detail atau melakukan tindakan.',
      '3. Selalu gunakan mode BACA (list_projects, get_project, list_frames, list_canvas_feedback / GET) terlebih dahulu.',
      '4. DESIGN-FIRST GATE: Jika diminta membuat aplikasi/desain, kerjakan Tahap 1 di Live Design Canvas (#/desain/:prdId) dengan push_canvas_frame dulu — DILARANG menulis file kode lokal sebelum saya menyetujui desain.',
      '5. JANGAN memanggil tool/endpoint tulis lain (update_design_md, resolve_canvas_feedback, delete_canvas_frame / PUT, PATCH, DELETE) sebelum saya meminta secara eksplisit.'
    ].join('\n');
  }, [hasRealPrd, prdId, prdTitle]);

  const designFirstPrompt = useMemo(
    () =>
      buildDesignPromptForAgent({
        title: prdTitle,
        prdId,
        hasRealPrd
      }),
    [hasRealPrd, prdId, prdTitle]
  );

  const buildAfterAccPrompt = useMemo(
    () =>
      buildFullstackPromptAfterAcc({
        title: prdTitle,
        prdId,
        hasRealPrd
      }),
    [hasRealPrd, prdId, prdTitle]
  );

  const activeMcpSnippet = useMemo(() => {
    if (mcpClient === 'opencode') {
      return {
        fileLabel: 'opencode.json',
        hint: 'Salin ke file opencode.json, lalu restart OpenCode. Tidak perlu diubah per proyek.',
        code: openCodeConfigJson,
        copyKey: 'mcp-opencode',
        copyLabel: 'Salin opencode.json'
      };
    }
    if (mcpClient === 'claude') {
      return {
        fileLabel: 'Terminal (Claude Code)',
        hint: 'Jalankan 1 baris ini sekali di terminal, lalu cek dengan claude mcp list.',
        code: claudeCodeCommand,
        copyKey: 'mcp-claude',
        copyLabel: 'Salin Perintah'
      };
    }
    return {
      fileLabel: '.cursor/mcp.json',
      hint: 'Tempel ke .cursor/mcp.json (atau menu MCP editor lain), lalu restart editor.',
      code: cursorConfigJson,
      copyKey: 'mcp-cursor',
      copyLabel: 'Salin mcp.json'
    };
  }, [claudeCodeCommand, cursorConfigJson, mcpClient, openCodeConfigJson]);

  const handleCreateToken = async (e: FormEvent) => {
    e.preventDefault();
    if (creating || !isAuthenticatedUser) return;
    const cleanName = tokenName.trim() || 'OpenCode HP';
    setCreating(true);
    setTokenError(null);
    try {
      const res = await createBridgeToken(cleanName, { scope: 'account' });
      setFreshToken(res.token);
      setTokens((prev) => [res.record, ...prev]);
      setTokenName('');
      showToast('Token Akun Global dibuat. Salin sekarang sebelum panel ditutup.');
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

  const handleCopy = async (text: string, key: string, successMessage: string) => {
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
      <div className="w-full md:max-w-2xl max-h-[92dvh] flex flex-col bg-[#fcfbf9] text-[#171717] border border-[#e5e5e5] rounded-t-3xl md:rounded-3xl shadow-[0_24px_60px_rgba(23,23,23,0.18)] overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-4 sm:px-6 pt-5 pb-4 border-b border-[#e5e5e5] bg-white">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[0.6875rem] font-medium tracking-[0.06em] text-[#4338ca] uppercase">
                <Plug size={12} aria-hidden="true" />
                <span>HARNESS BRIDGE · MCP GLOBAL</span>
              </span>
              {liveFramesCount > 0 ? (
                <span className="inline-flex items-center gap-1 font-mono text-[0.65rem] tracking-[0.04em] px-2 py-0.5 rounded-full bg-[#ecfdf5] text-[#15803d] border border-[#bbf7d0]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#15803d]" />
                  <span>{liveFramesCount} frame live</span>
                </span>
              ) : null}
            </div>
            <h2
              id="harness-bridge-title"
              className="font-serif text-xl sm:text-2xl font-normal text-[#171717] mt-1 leading-tight"
            >
              MCP Global Akun (Setup 1×)
            </h2>
            <p className="font-sans text-xs text-[#525252] mt-1 leading-relaxed">
              Cukup pasang sekali di OpenCode / Claude Code / Cursor. Agen otomatis bisa membaca semua PRD milik akunmu.
            </p>
            {hasRealPrd && prdTitle && prdId ? (
              <p className="font-mono text-[0.65rem] tracking-[0.04em] text-[#737373] mt-1 truncate">
                Proyek aktif saat ini: <strong className="text-[#171717]">{prdTitle}</strong> ({prdId})
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog MCP Global"
            className="w-11 h-11 shrink-0 rounded-full border border-[#e5e5e5] bg-[#fcfbf9] hover:border-[#171717] flex items-center justify-center text-[#171717] transition cursor-pointer"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden px-4 sm:px-6 py-4 space-y-4 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]">
          {!isAuthenticatedUser ? (
            <div className="bg-white border border-[#e5e5e5] rounded-2xl p-4 sm:p-5 space-y-3">
              <p className="font-mono text-[0.6875rem] font-medium tracking-[0.06em] text-[#4338ca] uppercase">
                LOGIN DIPERLUKAN
              </p>
              <p className="font-sans text-sm text-[#171717] leading-relaxed">
                Masuk dengan akun Google, GitHub, atau Email untuk membuat Token Akun Global (setup 1×) yang bisa membaca seluruh PRD milikmu dari OpenCode, Claude Code, atau Cursor.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAuth();
                }}
                className="inline-flex items-center justify-center gap-2 w-full sm:w-auto min-h-[44px] px-5 rounded-full bg-[#171717] text-white text-xs sm:text-sm font-medium hover:bg-[#4338ca] transition cursor-pointer"
              >
                <LogIn size={15} aria-hidden="true" />
                <span>Masuk ke Akun</span>
              </button>
            </div>
          ) : (
            <>
              {/* Honest Live Activity Summary */}
              <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-[#e5e5e5] rounded-2xl px-4 py-3">
                <div className="min-w-0">
                  <p className="font-mono text-[0.65rem] tracking-[0.06em] text-[#737373] uppercase">
                    STATUS PANGGILAN TERAKHIR
                  </p>
                  {latestUsedToken?.lastUsedAt ? (
                    <p className="font-sans text-xs sm:text-sm text-[#15803d] font-medium mt-0.5 flex items-center gap-1.5">
                      <CheckCircle2 size={14} className="shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        Aktif · {formatDateTime(latestUsedToken.lastUsedAt)} ({latestUsedToken.name})
                      </span>
                    </p>
                  ) : (
                    <p className="font-sans text-xs sm:text-sm text-[#525252] mt-0.5">
                      Belum ada panggilan terdeteksi
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void loadTokens()}
                  disabled={loadingTokens}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-full border border-[#e5e5e5] bg-[#fcfbf9] text-xs font-medium text-[#171717] hover:border-[#4338ca] transition shrink-0 cursor-pointer disabled:opacity-50"
                  aria-label="Segarkan status koneksi dan daftar token"
                >
                  <RefreshCw
                    size={13}
                    className={loadingTokens ? 'animate-spin' : ''}
                    aria-hidden="true"
                  />
                  <span>Segarkan</span>
                </button>
              </div>

              {/* Design-First Gate Quick Prompts */}
              <section className="rounded-2xl border border-[#c7d2fe] bg-[#eef2ff]/65 p-4 space-y-2.5 min-w-0">
                <div className="min-w-0">
                  <p className="font-mono text-[0.65rem] font-semibold tracking-[0.06em] text-[#3730a3] uppercase">
                    DESIGN-FIRST GATE · 2 TAHAP
                  </p>
                  <p className="font-sans text-xs text-[#1e1b4b] leading-relaxed mt-0.5">
                    Suruh agen membuat frame di Live Design Canvas dulu dan berhenti sebelum menyentuh file kode lokal.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopy(
                        designFirstPrompt,
                        'design-first-prompt',
                        'Prompt Desain Tersalin.'
                      )
                    }
                    className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-full bg-[#4338ca] text-white text-xs font-medium hover:bg-[#312e81] transition cursor-pointer"
                  >
                    {copiedKey === 'design-first-prompt' ? (
                      <Check size={14} aria-hidden="true" />
                    ) : (
                      <Copy size={14} aria-hidden="true" />
                    )}
                    <span>
                      {copiedKey === 'design-first-prompt'
                        ? 'Prompt Desain Tersalin'
                        : 'Salin Prompt Desain → OpenCode'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopy(
                        buildAfterAccPrompt,
                        'build-after-acc-prompt',
                        'Prompt lanjut build tersalin.'
                      )
                    }
                    className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-full border border-[#c7d2fe] bg-white text-[#3730a3] text-xs font-medium hover:border-[#4338ca] transition cursor-pointer"
                  >
                    {copiedKey === 'build-after-acc-prompt' ? (
                      <Check size={14} aria-hidden="true" />
                    ) : (
                      <Copy size={14} aria-hidden="true" />
                    )}
                    <span>
                      {copiedKey === 'build-after-acc-prompt'
                        ? 'Prompt Build Tersalin'
                        : 'Salin Prompt Lanjut Build (Setelah ACC)'}
                    </span>
                  </button>
                </div>
              </section>

              {/* STEP 1: Create Global Account Token */}
              <section className="bg-white border border-[#e5e5e5] rounded-2xl p-4 space-y-3 min-w-0">
                <div className="flex items-start gap-2.5">
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#4338ca] text-white font-mono text-xs font-semibold shrink-0 mt-0.5">
                    1
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-serif text-lg font-normal text-[#171717] leading-snug">
                      Buat Token Akun Global
                    </h3>
                    <p className="font-sans text-xs text-[#666666] leading-relaxed mt-0.5">
                      1 token memberi akses ke seluruh PRD milik akunmu (aman, terisolasi per akun).{' '}
                      <strong className="text-[#92400e] font-medium">
                        Jangan bagikan ke publik atau commit ke GitHub.
                      </strong>
                    </p>
                  </div>
                </div>

                <form onSubmit={handleCreateToken} className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={tokenName}
                    onChange={(e) => setTokenName(e.target.value)}
                    placeholder="Label token (mis. OpenCode HP atau Laptop)"
                    maxLength={60}
                    disabled={creating}
                    aria-label="Label token akun global"
                    className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-xl border border-[#e5e5e5] bg-[#fcfbf9] text-sm text-[#171717] placeholder:text-[#8c8c8c] focus:outline-none focus:border-[#4338ca]"
                  />
                  <button
                    type="submit"
                    disabled={creating}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-5 rounded-full bg-[#171717] text-white text-xs sm:text-sm font-medium hover:bg-[#4338ca] transition disabled:opacity-50 shrink-0 whitespace-nowrap cursor-pointer"
                  >
                    <KeyRound size={14} aria-hidden="true" />
                    <span>{creating ? 'Membuat…' : 'Buat Token Global'}</span>
                  </button>
                </form>

                {tokenError ? (
                  <p
                    role="alert"
                    className="text-xs text-[#b91c1c] bg-[#fef2f2] border border-[#fecaca] rounded-xl px-3 py-2"
                  >
                    {tokenError}
                  </p>
                ) : null}

                {freshToken ? (
                  <div className="rounded-xl border border-[#c7d2fe] bg-[#eef2ff] p-3.5 space-y-2.5 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[0.6875rem] font-medium tracking-[0.06em] text-[#3730a3] uppercase">
                        TOKEN GLOBAL BARU · TAMPIL 1× SAJA
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopy(freshToken, 'token', 'Token akun global disalin.')
                        }
                        className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-full bg-[#4338ca] text-white text-xs font-medium hover:bg-[#312e81] transition shrink-0 cursor-pointer"
                      >
                        {copiedKey === 'token' ? (
                          <Check size={13} aria-hidden="true" />
                        ) : (
                          <Copy size={13} aria-hidden="true" />
                        )}
                        <span>{copiedKey === 'token' ? 'Tersalin' : 'Salin Token'}</span>
                      </button>
                    </div>
                    <code className="block font-mono text-xs text-[#1e1b4b] bg-white border border-[#c7d2fe] rounded-lg px-3 py-2 overflow-x-auto whitespace-nowrap select-all">
                      {freshToken}
                    </code>
                    <p className="text-xs text-[#3730a3] leading-relaxed">
                      Token otomatis sudah terpasang pada contoh config di Langkah 2. Simpan sekarang karena tidak bisa dilihat lagi setelah panel ditutup.
                    </p>
                  </div>
                ) : null}

                {/* Existing Token List */}
                <div className="space-y-2 pt-1">
                  {loadingTokens && tokens.length === 0 ? (
                    <p className="text-xs text-[#666666] py-1">Memuat daftar token…</p>
                  ) : tokens.length === 0 ? (
                    <p className="text-xs text-[#666666] py-1">
                      Belum ada token aktif. Klik <strong>Buat Token Global</strong> di atas untuk memulai.
                    </p>
                  ) : (
                    tokens.map((tok) => {
                      const isConfirming = confirmRevokeId === tok.id;
                      const isLegacyProject = tok.scope === 'project' && Boolean(tok.prdId);
                      return (
                        <div
                          key={tok.id}
                          className="rounded-xl border border-[#e5e5e5] bg-[#fcfbf9] px-3 py-2.5 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2.5">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                <span className="font-sans text-xs sm:text-sm font-medium text-[#171717] truncate">
                                  {tok.name}
                                </span>
                                <span
                                  className={`inline-flex items-center gap-1 font-mono text-[0.625rem] tracking-[0.04em] px-1.5 py-0.5 rounded border shrink-0 ${
                                    isLegacyProject
                                      ? 'bg-[#fffbeb] text-[#92400e] border-[#fde68a]'
                                      : 'bg-[#eef2ff] text-[#3730a3] border-[#c7d2fe]'
                                  }`}
                                >
                                  {isLegacyProject ? (
                                    <span>1 Proyek</span>
                                  ) : (
                                    <>
                                      <Globe2 size={10} aria-hidden="true" />
                                      <span>Akun Global</span>
                                    </>
                                  )}
                                </span>
                                <code className="font-mono text-[0.65rem] tracking-[0.04em] text-[#525252] bg-white border border-[#e5e5e5] rounded px-1.5 py-0.5 shrink-0">
                                  {tok.prefix}
                                </code>
                              </div>
                              <p className="font-mono text-[0.65rem] tracking-[0.04em] text-[#737373] mt-0.5 truncate">
                                {tok.lastUsedAt
                                  ? `Terakhir dipakai ${formatDateTime(tok.lastUsedAt)}`
                                  : 'Belum ada panggilan terdeteksi'}
                                {isLegacyProject && tok.prdId ? ` · Terikat ${tok.prdId}` : ''}
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={revokingId === tok.id}
                              onClick={() =>
                                setConfirmRevokeId((curr) => (curr === tok.id ? null : tok.id))
                              }
                              className="inline-flex items-center gap-1 min-h-[40px] px-3 rounded-full border border-[#fecaca] bg-white text-xs font-medium text-[#b91c1c] hover:bg-[#fef2f2] transition disabled:opacity-50 shrink-0 cursor-pointer"
                            >
                              <Trash2 size={12} aria-hidden="true" />
                              <span>{isConfirming ? 'Batal' : 'Cabut'}</span>
                            </button>
                          </div>

                          {isConfirming ? (
                            <div className="pt-2 border-t border-[#eceae4] space-y-1.5 tab-panel-enter">
                              <p className="text-xs text-[#737373]">
                                Agen yang memakai token <strong>{tok.prefix}</strong> akan langsung kehilangan akses.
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

              {/* STEP 2: One-time Global Setup */}
              <section className="bg-white border border-[#e5e5e5] rounded-2xl p-4 space-y-3.5 min-w-0">
                <div className="flex items-start gap-2.5">
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#4338ca] text-white font-mono text-xs font-semibold shrink-0 mt-0.5">
                    2
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-serif text-lg font-normal text-[#171717] leading-snug">
                      Pasang Config 1× Saja (Global)
                    </h3>
                    <p className="font-sans text-xs text-[#666666] leading-relaxed mt-0.5">
                      Snippet di bawah tidak mengunci satu <code className="font-mono text-[#171717]">prdId</code>. Agen otomatis bisa melihat seluruh PRD akunmu lewat endpoint tunggal.
                    </p>
                  </div>
                </div>

                {/* Primary Mode Tabs: MCP vs REST API */}
                <div
                  className="grid grid-cols-2 gap-1 bg-[#f3f0e8] p-1 rounded-2xl border border-[#e5e5e5]"
                  role="tablist"
                  aria-label="Pilih cara sambung agen"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={integrationTab === 'mcp'}
                    onClick={() => setIntegrationTab('mcp')}
                    className={`min-h-[42px] px-2.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                      integrationTab === 'mcp'
                        ? 'bg-white text-[#4338ca] shadow-xs border border-[#e5e5e5]'
                        : 'text-[#666666] hover:text-[#171717]'
                    }`}
                  >
                    MCP (Disarankan)
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={integrationTab === 'rest'}
                    onClick={() => setIntegrationTab('rest')}
                    className={`min-h-[42px] px-2.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                      integrationTab === 'rest'
                        ? 'bg-white text-[#171717] shadow-xs border border-[#e5e5e5]'
                        : 'text-[#666666] hover:text-[#171717]'
                    }`}
                  >
                    REST API (Manual)
                  </button>
                </div>

                {integrationTab === 'mcp' ? (
                  <div className="space-y-3 min-w-0 tab-panel-enter">
                    <p className="text-xs text-[#404040] bg-[#eef2ff]/60 border border-[#c7d2fe]/70 rounded-xl px-3 py-2.5 leading-relaxed">
                      MCP membuat agen bisa langsung mendaftar semua PRD akunmu, membaca blueprint, dan melihat kanvas lewat perintah natural — tanpa menyalin cURL manual.
                    </p>

                    {/* Client Sub-tabs */}
                    <div
                      className="flex flex-wrap gap-1.5"
                      role="tablist"
                      aria-label="Pilih aplikasi agen MCP"
                    >
                      {(
                        [
                          { id: 'opencode', label: 'OpenCode' },
                          { id: 'claude', label: 'Claude Code' },
                          { id: 'cursor', label: 'Cursor / Lainnya' }
                        ] as const
                      ).map((tab) => {
                        const active = mcpClient === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => setMcpClient(tab.id)}
                            className={`min-h-[40px] px-3.5 rounded-full text-xs font-medium border transition cursor-pointer ${
                              active
                                ? 'bg-[#171717] text-white border-[#171717]'
                                : 'bg-[#fcfbf9] text-[#525252] border-[#e5e5e5] hover:border-[#171717]'
                            }`}
                          >
                            {tab.label}
                          </button>
                        );
                      })}
                    </div>

                    {/* Client Config Card */}
                    <div className="rounded-xl border border-[#e5e5e5] bg-[#fcfbf9] p-3 space-y-2.5 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="inline-flex items-center gap-1.5 font-mono text-[0.6875rem] tracking-[0.05em] text-[#4338ca] uppercase font-medium">
                            <Terminal size={12} aria-hidden="true" />
                            <span>{activeMcpSnippet.fileLabel}</span>
                          </span>
                          <p className="text-xs text-[#525252] mt-0.5 leading-relaxed">
                            {activeMcpSnippet.hint}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopy(
                              activeMcpSnippet.code,
                              activeMcpSnippet.copyKey,
                              `${activeMcpSnippet.fileLabel} disalin.`
                            )
                          }
                          className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-full bg-[#4338ca] text-white text-xs font-medium hover:bg-[#312e81] transition shrink-0 cursor-pointer"
                        >
                          {copiedKey === activeMcpSnippet.copyKey ? (
                            <Check size={13} aria-hidden="true" />
                          ) : (
                            <Copy size={13} aria-hidden="true" />
                          )}
                          <span>
                            {copiedKey === activeMcpSnippet.copyKey
                              ? 'Tersalin'
                              : activeMcpSnippet.copyLabel}
                          </span>
                        </button>
                      </div>

                      <pre className="w-full max-w-full font-mono text-[0.6875rem] leading-relaxed text-[#1f1f1f] bg-white border border-[#e5e5e5] rounded-lg p-3 overflow-x-auto whitespace-pre select-all">
                        {activeMcpSnippet.code}
                      </pre>

                      {!freshToken ? (
                        <p className="text-[0.72rem] text-[#737373]">
                          Ganti <code className="font-mono text-[#171717]">pa_live_TOKEN_ANDA</code> dengan Token Akun Global dari Langkah 1.
                        </p>
                      ) : null}
                    </div>

                    {/* Exact Server MCP Tools Split: BACA vs TULIS */}
                    <div className="rounded-xl border border-[#e5e5e5] bg-[#f7f5ef] p-3 space-y-2.5 min-w-0">
                      <p className="font-mono text-[0.65rem] uppercase tracking-[0.06em] text-[#525252]">
                        Tools MCP Tersedia (POST /api/bridge/mcp)
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div className="rounded-lg bg-white border border-[#bbf7d0] p-2.5 space-y-1">
                          <span className="inline-block font-mono text-[0.625rem] font-semibold tracking-[0.06em] text-[#15803d] bg-[#ecfdf5] px-1.5 py-0.5 rounded uppercase">
                            BACA · AMAN
                          </span>
                          <ul className="font-mono text-[0.6875rem] text-[#171717] space-y-0.5 pt-0.5">
                            <li className="break-all">list_projects</li>
                            <li className="break-all">get_project</li>
                            <li className="break-all">list_frames</li>
                            <li className="break-all">list_canvas_feedback</li>
                            <li className="break-all text-[#737373]">get_project_blueprint</li>
                          </ul>
                        </div>
                        <div className="rounded-lg bg-white border border-[#fde68a] p-2.5 space-y-1">
                          <span className="inline-block font-mono text-[0.625rem] font-semibold tracking-[0.06em] text-[#92400e] bg-[#fffbeb] px-1.5 py-0.5 rounded uppercase">
                            TULIS · KONFIRMASI DULU
                          </span>
                          <ul className="font-mono text-[0.6875rem] text-[#171717] space-y-0.5 pt-0.5">
                            <li className="break-all">push_canvas_frame</li>
                            <li className="break-all">update_design_md</li>
                            <li className="break-all">resolve_canvas_feedback</li>
                            <li className="break-all">delete_canvas_frame</li>
                          </ul>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3.5 min-w-0 tab-panel-enter">
                    <p className="text-xs text-[#525252] leading-relaxed">
                      Semua endpoint REST wajib header{' '}
                      <code className="font-mono text-[#171717] break-all">
                        Authorization: Bearer pa_live_...
                      </code>
                      . Mulai dari <code className="font-mono text-[#171717]">GET /api/bridge/projects</code> untuk mengambil daftar proyek akunmu.
                    </p>

                    {/* READ Endpoints */}
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[0.65rem] font-semibold tracking-[0.06em] uppercase px-2 py-0.5 rounded bg-[#ecfdf5] text-[#15803d] border border-[#bbf7d0]">
                          BACA SAJA (GET)
                        </span>
                        <span className="text-xs text-[#666666]">Aman untuk melihat proyek</span>
                      </div>
                      {readEndpoints.map((ep) => (
                        <div
                          key={ep.id}
                          className="rounded-xl border border-[#e5e5e5] bg-[#fcfbf9] p-3 space-y-2 min-w-0"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-mono text-[0.65rem] font-semibold tracking-[0.05em] px-1.5 py-0.5 rounded bg-[#ecfdf5] text-[#15803d] border border-[#bbf7d0]">
                                  {ep.method}
                                </span>
                                <code className="font-mono text-[0.6875rem] text-[#171717] break-all">
                                  {ep.path}
                                </code>
                              </div>
                              <p className="text-xs text-[#666666] mt-1">{ep.summary}</p>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopy(ep.curl, ep.id, `Contoh ${ep.method} disalin.`)
                              }
                              className="inline-flex items-center gap-1 min-h-[38px] px-3 rounded-full border border-[#e5e5e5] bg-white text-xs font-medium text-[#171717] hover:border-[#4338ca] hover:text-[#4338ca] transition shrink-0 cursor-pointer"
                            >
                              {copiedKey === ep.id ? (
                                <Check size={12} aria-hidden="true" />
                              ) : (
                                <Copy size={12} aria-hidden="true" />
                              )}
                              <span>{copiedKey === ep.id ? 'Tersalin' : 'Salin cURL'}</span>
                            </button>
                          </div>
                          <pre className="w-full max-w-full font-mono text-[0.6875rem] leading-relaxed text-[#262626] bg-white border border-[#e5e5e5] rounded-lg p-2.5 overflow-x-auto whitespace-pre select-all">
                            {ep.curl}
                          </pre>
                        </div>
                      ))}
                    </div>

                    {/* WRITE Endpoints */}
                    <div className="space-y-2 pt-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[0.65rem] font-semibold tracking-[0.06em] uppercase px-2 py-0.5 rounded bg-[#fffbeb] text-[#92400e] border border-[#fde68a]">
                          TULIS (POST / PUT / PATCH / DELETE)
                        </span>
                        <span className="text-xs text-[#666666]">Mengubah kanvas</span>
                      </div>
                      {writeEndpoints.map((ep) => (
                        <div
                          key={ep.id}
                          className="rounded-xl border border-[#e5e5e5] bg-[#fcfbf9] p-3 space-y-2 min-w-0"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-mono text-[0.65rem] font-semibold tracking-[0.05em] px-1.5 py-0.5 rounded bg-[#fffbeb] text-[#92400e] border border-[#fde68a]">
                                  {ep.method}
                                </span>
                                <code className="font-mono text-[0.6875rem] text-[#171717] break-all">
                                  {ep.path}
                                </code>
                              </div>
                              <p className="text-xs text-[#666666] mt-1">{ep.summary}</p>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopy(ep.curl, ep.id, `Contoh ${ep.method} disalin.`)
                              }
                              className="inline-flex items-center gap-1 min-h-[38px] px-3 rounded-full border border-[#e5e5e5] bg-white text-xs font-medium text-[#171717] hover:border-[#4338ca] hover:text-[#4338ca] transition shrink-0 cursor-pointer"
                            >
                              {copiedKey === ep.id ? (
                                <Check size={12} aria-hidden="true" />
                              ) : (
                                <Copy size={12} aria-hidden="true" />
                              )}
                              <span>{copiedKey === ep.id ? 'Tersalin' : 'Salin cURL'}</span>
                            </button>
                          </div>
                          <pre className="w-full max-w-full font-mono text-[0.6875rem] leading-relaxed text-[#262626] bg-white border border-[#e5e5e5] rounded-lg p-2.5 overflow-x-auto whitespace-pre select-all">
                            {ep.curl}
                          </pre>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              {/* STEP 3: Safe Agent Rules (1-click Copy) */}
              <section className="bg-white border border-[#c7d2fe] rounded-2xl p-4 space-y-3 min-w-0">
                <div className="flex flex-wrap items-start justify-between gap-2.5">
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#4338ca] text-white font-mono text-xs font-semibold shrink-0 mt-0.5">
                      3
                    </span>
                    <div className="min-w-0">
                      <h3 className="font-serif text-lg font-normal text-[#171717] leading-snug flex items-center gap-1.5">
                        <ShieldCheck size={16} className="text-[#4338ca] shrink-0" aria-hidden="true" />
                        <span>Tempel &ldquo;Aturan Aman untuk Agen&rdquo;</span>
                      </h3>
                      <p className="font-sans text-xs text-[#666666] leading-relaxed mt-0.5">
                        Minta agen memanggil <code className="font-mono text-[#171717]">list_projects</code> dulu, konfirmasi proyek, dan jangan ubah kanvas tanpa izinmu.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopy(
                        safeAgentRules,
                        'safe-rules',
                        'Aturan aman untuk agen disalin.'
                      )
                    }
                    className="inline-flex items-center justify-center gap-1.5 min-h-[44px] w-full sm:w-auto px-4 rounded-full bg-[#4338ca] text-white text-xs sm:text-sm font-medium hover:bg-[#312e81] transition shrink-0 cursor-pointer"
                  >
                    {copiedKey === 'safe-rules' ? (
                      <Check size={14} aria-hidden="true" />
                    ) : (
                      <Copy size={14} aria-hidden="true" />
                    )}
                    <span>
                      {copiedKey === 'safe-rules' ? 'Tersalin' : 'Salin Aturan Aman'}
                    </span>
                  </button>
                </div>

                <div className="rounded-xl bg-[#eef2ff]/60 border border-[#c7d2fe] p-3 text-xs text-[#1e1b4b] leading-relaxed whitespace-pre-wrap break-words font-sans">
                  {safeAgentRules}
                </div>

                <p className="flex items-start gap-1.5 text-[0.72rem] text-[#92400e] bg-[#fffbeb] border border-[#fde68a] rounded-xl px-3 py-2 leading-relaxed">
                  <AlertTriangle size={13} className="shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    Token akun global hanya dapat mengakses PRD milik akunmu sendiri; permintaan lintas akun otomatis ditolak server (403).
                  </span>
                </p>
              </section>

              {/* How to Verify Connection */}
              <section className="bg-[#f7f5ef] border border-[#e5e5e5] rounded-2xl p-4 space-y-2">
                <h3 className="font-mono text-[0.6875rem] font-semibold tracking-[0.06em] text-[#404040] uppercase">
                  Cara Cek Sudah Terhubung
                </h3>
                <ol className="list-decimal list-inside space-y-1.5 font-sans text-xs text-[#404040] leading-relaxed">
                  <li>
                    <strong>Restart agen</strong> setelah menyimpan config (atau jalankan{' '}
                    <code className="font-mono text-[#171717]">claude mcp list</code> di terminal).
                  </li>
                  <li>
                    Minta agen memanggil <code className="font-mono text-[#171717]">list_projects</code>{' '}
                    untuk melihat daftar PRD akunmu (mode baca saja).
                  </li>
                  <li>
                    Klik <strong>Segarkan</strong> di atas — waktu panggilan terakhir asli dari server akan muncul tanpa error.
                  </li>
                </ol>
              </section>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
