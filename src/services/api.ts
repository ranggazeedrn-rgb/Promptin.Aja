import { getFirebaseIdToken } from '../lib/firebase';
import type {
  AdminAiSlotRecord,
  AdminMcpStatsDto,
  AdminOverviewDto,
  AdminSystemDto,
  AdminUserItemDto,
  BridgeTokenDto,
  CanvasFeedbackItem,
  CanvasFeedbackStatus,
  CanvasFeedbackTargetScope,
  ChatRoleId,
  ClarifyQuestion,
  DesignStylePreset,
  ExportKind,
  HarnessCanvasFrame,
  HealthResponse,
  LogSummaryDto,
  OutputConfigDto,
  PrdSection,
  PrdSectionId,
  ProjectContextPayload,
  ProjectTypeId,
  ProviderDto,
  ProviderFormInput,
  PublicAiSlotDto,
  QuotaOverviewDto,
  QuotaStatus,
  SkillCategory,
  SkillDto,
  StorageMode,
  SystemConfigDto,
  TaskPromptItem,
  UsageLogDto
} from '../types';

export interface ApiErrorPayload {
  error?: string;
  message?: string;
  quota?: QuotaStatus;
}

export class ApiError extends Error {
  readonly status: number;
  readonly data: ApiErrorPayload | null;

  constructor(message: string, status: number, data: ApiErrorPayload | null = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE' | 'PUT';
  body?: unknown;
  auth?: boolean;
  allowAnonymous?: boolean;
  signal?: AbortSignal;
}

async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json'
  };

  if (options.auth !== false) {
    const token = await getFirebaseIdToken({
      allowAnonymous: options.allowAnonymous !== false
    });
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  const init: RequestInit = {
    method: options.method ?? 'GET',
    headers,
    signal: options.signal
  };

  if (options.body !== undefined) {
    init.body = JSON.stringify(options.body);
  }

  let response = await fetch(path, init);
  if (response.status === 401 && options.auth !== false) {
    const refreshedToken = await getFirebaseIdToken({
      allowAnonymous: options.allowAnonymous !== false,
      forceRefresh: true
    });
    if (refreshedToken) {
      headers.Authorization = `Bearer ${refreshedToken}`;
      init.headers = headers;
      response = await fetch(path, init);
    }
  }

  let data: ApiErrorPayload | null = null;
  try {
    data = (await response.json()) as ApiErrorPayload;
  } catch {
    data = null;
  }

  if (!response.ok) {
    const message = data?.error || data?.message || `Permintaan gagal (${response.status}).`;
    throw new ApiError(message, response.status, data);
  }

  return data as T;
}

export async function fetchHealth(): Promise<HealthResponse> {
  return apiFetch<HealthResponse>('/api/health', { auth: false });
}

export async function fetchQuota(): Promise<{ quota: QuotaStatus }> {
  return apiFetch<{ quota: QuotaStatus }>('/api/quota');
}

export async function fetchAiSlots(): Promise<{
  slots: PublicAiSlotDto[];
  isAdmin?: boolean;
  isPro?: boolean;
}> {
  return apiFetch<{
    slots: PublicAiSlotDto[];
    isAdmin?: boolean;
    isPro?: boolean;
  }>('/api/ai/slots');
}

export async function fetchAdminAiSlots(): Promise<{ slots: AdminAiSlotRecord[] }> {
  return apiFetch<{ slots: AdminAiSlotRecord[] }>('/api/admin/ai-slots', {
    allowAnonymous: false
  });
}

export async function updateAdminAiSlots(slots: AdminAiSlotRecord[]): Promise<{
  slots: AdminAiSlotRecord[];
  ok: boolean;
}> {
  return apiFetch<{ slots: AdminAiSlotRecord[]; ok: boolean }>('/api/admin/ai-slots', {
    method: 'PUT',
    allowAnonymous: false,
    body: { slots }
  });
}

export async function fetchAdminOutputConfig(): Promise<{
  outputConfig: OutputConfigDto;
  defaultConfig: OutputConfigDto;
  storageMode?: StorageMode;
}> {
  return apiFetch<{
    outputConfig: OutputConfigDto;
    defaultConfig: OutputConfigDto;
    storageMode?: StorageMode;
  }>('/api/admin/output-config', {
    allowAnonymous: false
  });
}

export async function updateAdminOutputConfig(config: OutputConfigDto): Promise<{
  outputConfig: OutputConfigDto;
  ok: boolean;
  storageMode?: StorageMode;
}> {
  return apiFetch<{
    outputConfig: OutputConfigDto;
    ok: boolean;
    storageMode?: StorageMode;
  }>('/api/admin/output-config', {
    method: 'PUT',
    allowAnonymous: false,
    body: config
  });
}

export async function requestClarifyQuestions(
  idea: string,
  projectType: ProjectTypeId,
  slotId?: string
): Promise<{ questions: ClarifyQuestion[] }> {
  return apiFetch<{ questions: ClarifyQuestion[] }>('/api/clarify', {
    method: 'POST',
    body: { idea, projectType, slotId }
  });
}

export interface GeneratePrdApiResponse {
  prd: {
    title: string;
    projectType: ProjectTypeId;
    idea: string;
    answers: Record<string, string>;
    sections: PrdSection[];
    currentVersion: number;
  };
  quota?: QuotaStatus;
}

export async function requestGeneratePrd(payload: {
  idea: string;
  projectType: ProjectTypeId;
  answers: Record<string, string>;
  slotId?: string;
}): Promise<GeneratePrdApiResponse> {
  return apiFetch<GeneratePrdApiResponse>('/api/prd/generate', {
    method: 'POST',
    body: payload
  });
}

export async function requestRegenerateSection(payload: {
  title: string;
  projectType: ProjectTypeId;
  idea: string;
  answers: Record<string, string>;
  sectionId: PrdSectionId;
  currentContent: string;
  instruction: string;
  slotId?: string;
}): Promise<{ sectionId: PrdSectionId; title: string; content: string }> {
  return apiFetch<{ sectionId: PrdSectionId; title: string; content: string }>(
    '/api/prd/regenerate-section',
    {
      method: 'POST',
      body: payload
    }
  );
}

export async function requestTaskPrompts(payload: {
  title: string;
  projectType: ProjectTypeId;
  sections: PrdSection[];
  slotId?: string;
}): Promise<{ tasks: TaskPromptItem[] }> {
  return apiFetch<{ tasks: TaskPromptItem[] }>('/api/prd/tasks', {
    method: 'POST',
    body: payload
  });
}

export async function requestAgentExport(payload: {
  format: Extract<ExportKind, 'agents' | 'claude'>;
  title: string;
  projectType: ProjectTypeId;
  sections: PrdSection[];
  prdId?: string;
  slotId?: string;
}): Promise<{ format: 'agents' | 'claude'; filename: string; content: string }> {
  return apiFetch<{ format: 'agents' | 'claude'; filename: string; content: string }>(
    '/api/export/agents',
    {
      method: 'POST',
      body: payload
    }
  );
}

export async function requestDesignExport(payload: {
  title: string;
  projectType: ProjectTypeId;
  sections: PrdSection[];
  stylePreset?: DesignStylePreset | null;
  direction?: string;
  prdId?: string;
  slotId?: string;
}): Promise<{
  format: 'design';
  filename: string;
  stylePreset: DesignStylePreset | null;
  content: string;
}> {
  return apiFetch<{
    format: 'design';
    filename: string;
    stylePreset: DesignStylePreset | null;
    content: string;
  }>('/api/export/design', {
    method: 'POST',
    body: payload
  });
}

export async function requestGeminiChat(
  payload: {
    sessionId: string;
    roleId: ChatRoleId;
    message: string;
    history: Array<{ role: 'user' | 'model'; text: string }>;
    customSystemInstruction?: string;
    prdContext?: ProjectContextPayload | null;
    slotId?: string;
    thinkingEnabled?: boolean;
    thinkingMode?: 'default' | 'plan' | 'max';
    effort?: 'default' | 'plan' | 'max';
  },
  options?: { signal?: AbortSignal }
): Promise<{
  reply: string;
  slotKey?: string;
  slotLabel?: string;
  thinkingLevel?: string;
  latencyMs: number;
  quota?: QuotaStatus;
}> {
  return apiFetch<{
    reply: string;
    slotKey?: string;
    slotLabel?: string;
    thinkingLevel?: string;
    latencyMs: number;
    quota?: QuotaStatus;
  }>('/api/chat', {
    method: 'POST',
    body: payload,
    signal: options?.signal
  });
}

export async function requestPrdBriefFromChat(
  payload: {
    history: Array<{ role: 'user' | 'model'; text: string }>;
    slotId?: 'ringkas' | 'cepat';
  },
  options?: { signal?: AbortSignal }
): Promise<{
  brief: string;
  slotKey?: string;
  slotLabel?: string;
  slotId?: string;
  latencyMs: number;
  quota?: QuotaStatus;
}> {
  return apiFetch<{
    brief: string;
    slotKey?: string;
    slotLabel?: string;
    slotId?: string;
    latencyMs: number;
    quota?: QuotaStatus;
  }>('/api/chat/to-prd-brief', {
    method: 'POST',
    body: payload,
    signal: options?.signal
  });
}

export async function fetchAdminProviders(): Promise<{
  providers: ProviderDto[];
  dailyLimit: number;
  storageMode?: StorageMode;
}> {
  return apiFetch<{
    providers: ProviderDto[];
    dailyLimit: number;
    storageMode?: StorageMode;
  }>('/api/admin/providers', {
    allowAnonymous: false
  });
}

export async function fetchAdminLogs(): Promise<{
  logs: UsageLogDto[];
  summary: LogSummaryDto;
  quotaOverview?: QuotaOverviewDto;
  storageMode?: StorageMode;
}> {
  return apiFetch<{
    logs: UsageLogDto[];
    summary: LogSummaryDto;
    quotaOverview?: QuotaOverviewDto;
    storageMode?: StorageMode;
  }>('/api/admin/logs', {
    allowAnonymous: false
  });
}

export async function fetchAdminProviderModels(payload: {
  baseUrl: string;
  apiKey?: string;
  providerId?: string;
}): Promise<{ models: string[]; total: number }> {
  return apiFetch<{ models: string[]; total: number }>('/api/admin/providers/models', {
    method: 'POST',
    allowAnonymous: false,
    body: payload
  });
}

export async function createAdminProvider(
  input: ProviderFormInput
): Promise<{ provider: ProviderDto; storageMode?: StorageMode }> {
  return apiFetch<{ provider: ProviderDto; storageMode?: StorageMode }>('/api/admin/providers', {
    method: 'POST',
    allowAnonymous: false,
    body: input
  });
}

export async function updateAdminProvider(
  id: string,
  input: Partial<ProviderFormInput>
): Promise<{ provider: ProviderDto; storageMode?: StorageMode }> {
  return apiFetch<{ provider: ProviderDto; storageMode?: StorageMode }>(
    `/api/admin/providers/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      allowAnonymous: false,
      body: input
    }
  );
}

export async function deleteAdminProvider(
  id: string
): Promise<{ deleted: boolean; id: string; storageMode?: StorageMode }> {
  return apiFetch<{ deleted: boolean; id: string; storageMode?: StorageMode }>(
    `/api/admin/providers/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      allowAnonymous: false
    }
  );
}

export async function reorderAdminProviders(
  orderedIds: string[]
): Promise<{ providers: ProviderDto[]; storageMode?: StorageMode }> {
  return apiFetch<{ providers: ProviderDto[]; storageMode?: StorageMode }>(
    '/api/admin/providers/reorder',
    {
      method: 'PATCH',
      allowAnonymous: false,
      body: { orderedIds }
    }
  );
}

export async function testAdminProvider(id: string): Promise<{
  ok: boolean;
  statusCode: number;
  latencyMs: number;
  tokens: number;
  message: string;
}> {
  return apiFetch<{
    ok: boolean;
    statusCode: number;
    latencyMs: number;
    tokens: number;
    message: string;
  }>(`/api/admin/providers/${encodeURIComponent(id)}/test`, {
    method: 'POST',
    allowAnonymous: false
  });
}

export async function updateAdminDailyLimit(dailyLimit: number): Promise<{
  dailyLimit: number;
  storageMode?: StorageMode;
}> {
  return apiFetch<{ dailyLimit: number; storageMode?: StorageMode }>('/api/admin/settings', {
    method: 'PATCH',
    allowAnonymous: false,
    body: { dailyLimit }
  });
}

export async function fetchAdminOverview(): Promise<AdminOverviewDto> {
  return apiFetch<AdminOverviewDto>('/api/admin/overview', {
    allowAnonymous: false
  });
}

export async function fetchAdminUsers(): Promise<{
  users: AdminUserItemDto[];
  authUsersLoaded: boolean;
  firestoreConnected: boolean;
  dailyLimitBase: number;
}> {
  return apiFetch<{
    users: AdminUserItemDto[];
    authUsersLoaded: boolean;
    firestoreConnected: boolean;
    dailyLimitBase: number;
  }>('/api/admin/users', {
    allowAnonymous: false
  });
}

export async function updateAdminUserPlan(
  uid: string,
  payload: { plan: 'free' | 'pro'; durationDays?: number | null; proExpiresAt?: string | null }
): Promise<{
  ok: boolean;
  uid: string;
  plan: 'free' | 'pro';
  isPro: boolean;
  proExpiresAt: string | null;
  updatedAt: string;
}> {
  return apiFetch<{
    ok: boolean;
    uid: string;
    plan: 'free' | 'pro';
    isPro: boolean;
    proExpiresAt: string | null;
    updatedAt: string;
  }>(`/api/admin/users/${encodeURIComponent(uid)}/plan`, {
    method: 'PATCH',
    allowAnonymous: false,
    body: payload
  });
}

export async function resetAdminUserQuota(uid: string): Promise<{
  ok: boolean;
  uid: string;
  previousCount: number;
  date: string;
}> {
  return apiFetch<{
    ok: boolean;
    uid: string;
    previousCount: number;
    date: string;
  }>(`/api/admin/users/${encodeURIComponent(uid)}/reset-quota`, {
    method: 'POST',
    allowAnonymous: false
  });
}

export async function clearAdminLogs(olderThanDays: 0 | 7 | 30): Promise<{
  ok: boolean;
  olderThanDays: number;
  removed: number;
  remaining: number;
}> {
  return apiFetch<{
    ok: boolean;
    olderThanDays: number;
    removed: number;
    remaining: number;
  }>(`/api/admin/logs?olderThanDays=${encodeURIComponent(String(olderThanDays))}`, {
    method: 'DELETE',
    allowAnonymous: false
  });
}

export async function fetchAdminMcpStats(): Promise<AdminMcpStatsDto> {
  return apiFetch<AdminMcpStatsDto>('/api/admin/mcp-stats', {
    allowAnonymous: false
  });
}

export async function fetchAdminSystem(): Promise<AdminSystemDto> {
  return apiFetch<AdminSystemDto>('/api/admin/system', {
    allowAnonymous: false
  });
}

export async function updateAdminSystemFlags(
  patch: Partial<
    Pick<
      SystemConfigDto,
      | 'maintenanceMode'
      | 'maintenanceMessage'
      | 'enableGeneratePrd'
      | 'enableLiveCanvas'
      | 'enableChatPomi'
      | 'enableSignup'
    >
  >
): Promise<{
  ok: boolean;
  systemConfig: SystemConfigDto;
  storageMode: StorageMode;
}> {
  return apiFetch<{
    ok: boolean;
    systemConfig: SystemConfigDto;
    storageMode: StorageMode;
  }>('/api/admin/system/flags', {
    method: 'PATCH',
    allowAnonymous: false,
    body: patch
  });
}

export async function requestDesignCanvas(payload: {
  title: string;
  projectType: ProjectTypeId;
  sections: PrdSection[];
  stylePreset?: DesignStylePreset | null;
  direction?: string;
  designMd?: string;
  revisionPrompt?: string;
  slotId?: string;
}): Promise<{
  html: string;
  stylePreset: DesignStylePreset | null;
  quota?: QuotaStatus;
  meta?: { latencyMs: number };
}> {
  return apiFetch<{
    html: string;
    stylePreset: DesignStylePreset | null;
    quota?: QuotaStatus;
    meta?: { latencyMs: number };
  }>('/api/design/canvas', {
    method: 'POST',
    body: payload
  });
}

export async function fetchAdminSkills(): Promise<{
  skills: SkillDto[];
  storageMode?: StorageMode;
}> {
  return apiFetch<{
    skills: SkillDto[];
    storageMode?: StorageMode;
  }>('/api/admin/skills', {
    allowAnonymous: false
  });
}

export async function createAdminSkill(input: {
  name: string;
  category: SkillCategory;
  content: string;
  sourceUrl?: string;
  active?: boolean;
}): Promise<{ skill: SkillDto; storageMode?: StorageMode }> {
  return apiFetch<{ skill: SkillDto; storageMode?: StorageMode }>('/api/admin/skills', {
    method: 'POST',
    allowAnonymous: false,
    body: input
  });
}

export async function importAdminSkillFromGitHub(input: {
  url: string;
  name?: string;
  category: SkillCategory;
  active?: boolean;
}): Promise<{ skill: SkillDto; storageMode?: StorageMode }> {
  return apiFetch<{ skill: SkillDto; storageMode?: StorageMode }>(
    '/api/admin/skills/import-github',
    {
      method: 'POST',
      allowAnonymous: false,
      body: input
    }
  );
}

export async function updateAdminSkill(
  id: string,
  input: Partial<{
    name: string;
    category: SkillCategory;
    content: string;
    active: boolean;
  }>
): Promise<{ skill: SkillDto; storageMode?: StorageMode }> {
  return apiFetch<{ skill: SkillDto; storageMode?: StorageMode }>(
    `/api/admin/skills/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      allowAnonymous: false,
      body: input
    }
  );
}

export async function deleteAdminSkill(
  id: string
): Promise<{ deleted: boolean; id: string; storageMode?: StorageMode }> {
  return apiFetch<{ deleted: boolean; id: string; storageMode?: StorageMode }>(
    `/api/admin/skills/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      allowAnonymous: false
    }
  );
}

export async function requestCanvasDesign(payload: {
  title: string;
  projectType: ProjectTypeId;
  sections: PrdSection[];
  presetId?: DesignStylePreset | null;
  instruction?: string;
  slotId?: string;
}): Promise<{ html: string; designMarkdown: string }> {
  try {
    return await apiFetch<{ html: string; designMarkdown: string }>('/api/design/canvas', {
      method: 'POST',
      body: {
        title: payload.title,
        projectType: payload.projectType,
        sections: payload.sections,
        ...(payload.presetId ? { stylePreset: payload.presetId } : {}),
        direction: payload.instruction,
        slotId: payload.slotId
      }
    });
  } catch {
    const presetLine = payload.presetId
      ? `Preset gaya: **${payload.presetId}**.`
      : 'Arah visual ditentukan langsung dari deskripsi produk.';
    const md = `# DESIGN.md · ${payload.title}\n\n> Panduan sistem desain untuk **${payload.title}** (${payload.projectType}).\n\n## 1. Arahan Visual\n${presetLine}\n${payload.instruction ? `Catatan revisi: ${payload.instruction}` : ''}\n`;
    const html = `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8">
<title>${payload.title}</title>
<style>
body { font-family: 'Instrument Sans', sans-serif; background: #fcfbf9; color: #171717; padding: 32px; margin: 0; }
.card { background: #fff; border: 1px solid #e5e5e5; border-radius: 16px; padding: 24px; max-width: 600px; margin: 0 auto; box-shadow: 0 4px 12px rgba(0,0,0,0.03); }
h1 { font-family: 'Newsreader', serif; font-style: italic; font-size: 28px; margin-bottom: 12px; }
p { color: #666; line-height: 1.6; }
.btn { display: inline-block; background: #4338ca; color: #fff; padding: 10px 20px; border-radius: 999px; text-decoration: none; font-weight: 500; margin-top: 16px; }
</style>
</head>
<body>
<div class="card">
  <span style="font-family: monospace; font-size: 11px; color: #4338ca; letter-spacing: 0.2em; text-transform: uppercase;">PROTOTIPE LIVE CANVAS</span>
  <h1>${payload.title}</h1>
  <p>Prototipe antarmuka langsung untuk jenis proyek <strong>${payload.projectType}</strong>${payload.presetId ? ` dengan preset gaya <strong>${payload.presetId}</strong>` : ''}. ${payload.instruction ? `Catatan revisi: "${payload.instruction}"` : ''}</p>
  <a class="btn" href="#mulai">Mulai Eksplorasi</a>
</div>
  </body>
</html>`;
    return { html, designMarkdown: md };
  }
}

export async function fetchBridgeTokens(): Promise<{ tokens: BridgeTokenDto[] }> {
  return apiFetch<{ tokens: BridgeTokenDto[] }>('/api/bridge/tokens', {
    allowAnonymous: false
  });
}

export async function createBridgeToken(
  name: string,
  options?: { scope?: 'account' | 'project'; prdId?: string | null }
): Promise<{
  token: string;
  record: BridgeTokenDto;
}> {
  return apiFetch<{ token: string; record: BridgeTokenDto }>('/api/bridge/tokens', {
    method: 'POST',
    allowAnonymous: false,
    body: {
      name,
      scope: options?.scope ?? 'account',
      ...(options?.prdId ? { prdId: options.prdId } : {})
    }
  });
}

export async function revokeBridgeToken(id: string): Promise<{
  revoked: boolean;
  id: string;
}> {
  return apiFetch<{ revoked: boolean; id: string }>(
    `/api/bridge/tokens/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      allowAnonymous: false
    }
  );
}

export async function syncBridgeDesignDoc(
  prdId: string,
  designMarkdown: string
): Promise<{ updatedAt: string }> {
  return apiFetch<{ updatedAt: string }>(
    `/api/bridge/projects/${encodeURIComponent(prdId)}/design`,
    {
      method: 'PUT',
      allowAnonymous: false,
      body: { designMarkdown }
    }
  );
}

export async function fetchUserBridgeFrames(
  prdId: string
): Promise<{ prdId: string; frames: HarnessCanvasFrame[] }> {
  return apiFetch<{ prdId: string; frames: HarnessCanvasFrame[] }>(
    `/api/bridge/user/projects/${encodeURIComponent(prdId)}/frames`,
    {
      method: 'GET',
      allowAnonymous: false
    }
  );
}

export async function deleteUserBridgeFrame(
  prdId: string,
  frameId: string
): Promise<{ deleted: boolean; frameId: string }> {
  return apiFetch<{ deleted: boolean; frameId: string }>(
    `/api/bridge/user/projects/${encodeURIComponent(prdId)}/frames/${encodeURIComponent(frameId)}`,
    {
      method: 'DELETE',
      allowAnonymous: false
    }
  );
}

export async function revertUserBridgeFrame(
  prdId: string,
  frameId: string
): Promise<{ frame: HarnessCanvasFrame }> {
  return apiFetch<{ frame: HarnessCanvasFrame }>(
    `/api/bridge/user/projects/${encodeURIComponent(prdId)}/frames/${encodeURIComponent(frameId)}/revert`,
    {
      method: 'POST',
      allowAnonymous: false
    }
  );
}

export async function fetchUserCanvasFeedback(
  prdId: string,
  status: 'pending' | 'resolved' | 'all' = 'all'
): Promise<{ feedback: CanvasFeedbackItem[] }> {
  const qs = status ? `?status=${encodeURIComponent(status)}` : '';
  return apiFetch<{ feedback: CanvasFeedbackItem[] }>(
    `/api/bridge/user/projects/${encodeURIComponent(prdId)}/feedback${qs}`,
    {
      method: 'GET',
      allowAnonymous: false
    }
  );
}

export async function createUserCanvasFeedback(
  prdId: string,
  payload: {
    message: string;
    targetScope?: CanvasFeedbackTargetScope;
    targetFrameId?: string | null;
    targetFrameName?: string | null;
    frameId?: string | null;
  }
): Promise<{ feedback: CanvasFeedbackItem }> {
  return apiFetch<{ feedback: CanvasFeedbackItem }>(
    `/api/bridge/user/projects/${encodeURIComponent(prdId)}/feedback`,
    {
      method: 'POST',
      allowAnonymous: false,
      body: payload
    }
  );
}

export async function updateUserCanvasFeedback(
  prdId: string,
  feedbackId: string,
  status: CanvasFeedbackStatus
): Promise<{ feedback: CanvasFeedbackItem }> {
  return apiFetch<{ feedback: CanvasFeedbackItem }>(
    `/api/bridge/user/projects/${encodeURIComponent(prdId)}/feedback/${encodeURIComponent(feedbackId)}`,
    {
      method: 'PATCH',
      allowAnonymous: false,
      body: { status }
    }
  );
}

export async function deleteUserCanvasFeedback(
  prdId: string,
  feedbackId: string
): Promise<{ deleted: boolean; id: string }> {
  return apiFetch<{ deleted: boolean; id: string }>(
    `/api/bridge/user/projects/${encodeURIComponent(prdId)}/feedback/${encodeURIComponent(feedbackId)}`,
    {
      method: 'DELETE',
      allowAnonymous: false
    }
  );
}
