export type ProjectTypeId = 'web-crud' | 'mobile-app' | 'landing-page' | 'chatbot';

export type PrdSectionId =
  | 'ringkasan'
  | 'masalah'
  | 'persona'
  | 'fitur'
  | 'alur'
  | 'teknis'
  | 'data'
  | 'nonfungsional'
  | 'outscope'
  | 'asumsi';

export interface PrdSection {
  id: PrdSectionId;
  title: string;
  content: string;
}

export interface PrdVersion {
  n: number;
  label: string;
  note: string;
  createdAt: string;
  sections: PrdSection[];
}

export type WorkspaceMode = 'simple' | 'developer';

export interface PrdDocument {
  id: string;
  ownerAnonId?: string;
  title: string;
  projectType: ProjectTypeId;
  idea: string;
  techStack?: string;
  answers: Record<string, string>;
  skipped: Record<string, boolean>;
  sections: PrdSection[];
  currentVersion: number;
  versions: PrdVersion[];
  createdAt: string;
  updatedAt: string;
  versionsLoaded?: boolean;
  sample?: boolean;
}

export interface ProjectContextPayload {
  title: string;
  projectType: string;
  techStack?: string;
  summary: string;
  designSummary?: string;
  workspaceMode: WorkspaceMode;
}

export interface ClarifyQuestion {
  id: string;
  tag: string;
  question: string;
  help: string;
  placeholder: string;
  quickPicks?: string[];
}

export interface DraftState {
  idea: string;
  projectType: ProjectTypeId;
  techStack?: string;
  questions: ClarifyQuestion[] | null;
  answers: Record<string, string>;
  skipped: Record<string, boolean>;
  index: number;
  startedAt: string;
}

export interface TaskSubtaskItem {
  id: string;
  title: string;
}

export interface TaskPromptItem {
  n: number;
  num: string;
  title: string;
  tag: string;
  text: string;
  subtasks?: TaskSubtaskItem[];
}

export interface QuotaStatus {
  date: string;
  used: number;
  limit: number;
  baseLimit?: number;
  bonusLimit?: number;
  remaining: number;
  resetAt: string;
  isAuthenticated?: boolean;
  isAdmin?: boolean;
  provider?: string | null;
}

export interface GatewayHealth {
  active: boolean;
  providerCount: number;
  readyCount: number;
  mode: 'ready' | 'store' | 'env-gemini' | 'unconfigured' | 'unknown';
}

export interface SystemConfigDto {
  maintenanceMode: boolean;
  maintenanceMessage: string;
  enableGeneratePrd: boolean;
  enableLiveCanvas: boolean;
  enableChatPomi: boolean;
  enableSignup: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export interface HealthResponse {
  ok: boolean;
  status: string;
  gateway: GatewayHealth;
  systemFlags?: Pick<
    SystemConfigDto,
    'maintenanceMode' | 'maintenanceMessage' | 'enableGeneratePrd' | 'enableLiveCanvas' | 'enableChatPomi' | 'enableSignup'
  >;
}

export interface ProviderDto {
  id: string;
  name: string;
  baseUrl: string;
  keyMask: string;
  model: string;
  availableModels?: string[];
  priority: number;
  isActive: boolean;
  dailyLimit: number;
  usedToday: number;
  cooldownUntil: number;
  lastTestOk?: boolean;
  lastTestStatusCode?: number;
  lastTestLatencyMs?: number;
  lastTestMessage?: string;
  lastTestAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProviderFormInput {
  name: string;
  baseUrl: string;
  model: string;
  availableModels?: string[];
  apiKey?: string;
  isActive: boolean;
  dailyLimit: number;
  resetCooldown?: boolean;
}

export type SkillCategory = 'ui-design' | 'copywriting' | 'architecture' | 'general';

export interface SkillDto {
  id: string;
  name: string;
  sourceUrl?: string;
  category: SkillCategory;
  content: string;
  active: boolean;
  updatedAt: string;
}

export interface UsageLogDto {
  id: string;
  providerId: string;
  providerName: string;
  kind: 'clarify' | 'generate' | 'regenerate' | 'tasks' | 'export' | 'design' | 'test' | 'chat';
  statusCode: number;
  tokens: number;
  latencyMs: number;
  createdAt: string;
  slotId?: string;
  modelId?: string;
  errorMessage?: string;
  errorCategory?: string;
  responseSnippet?: string;
  fallbackTriggered?: boolean;
  fallbackFromProvider?: string;
}

export interface LogSummaryDto {
  totalRequests: number;
  errorCount: number;
  avgLatencyMs: number;
  usedProviders: number;
  totalTokens?: number;
  successRate?: number;
}

export interface QuotaOverviewDto {
  date: string;
  activeUsersToday: number;
  totalGeneratesToday: number;
}

export type StorageMode = 'firestore' | 'tmp' | 'local';

export type DesignStylePreset = 'otomatis' | 'clean-saas' | 'editorial' | 'warm-craft' | 'dark-tech';

export type ExportKind =
  | 'prd'
  | 'design'
  | 'tasks'
  | 'architecture'
  | 'database'
  | 'api-spec'
  | 'agents'
  | 'claude';

export interface ExportDocument {
  kind: ExportKind;
  filename: string;
  label: string;
  description: string;
  content: string;
}

export interface PersonaTemplate {
  name: string;
  role: string;
  goals: string;
  needs: string;
}

export interface ProjectTypeConfig {
  id: ProjectTypeId;
  label: string;
  category: string;
  word: string;
  tone: 1 | 2 | 3 | 4;
  shortDesc: string;
  desc: string;
  noun: string;
  q1: string;
  q1Placeholder: string;
  q3: string;
  q3Placeholder: string;
  goals: string[];
  problemIntro: string;
  problems: string[];
  personas: PersonaTemplate[];
  features: {
    must: string[];
    should: string[];
    could: string[];
    wont: string[];
  };
  flow: string[];
  stack: string[];
  data: string[];
  nfr: string[];
  outOfScope: string[];
  assumptions: string[];
  risks: string[];
}

export interface AccordionItemData {
  id: string;
  num: string;
  title: string;
  tag: string;
  paragraphs: string[];
}

export interface AuthUserState {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  isAnonymous: boolean;
  provider: string;
}

export interface TemplateCatalogItem {
  id: string;
  name?: string;
  projectType?: ProjectTypeId;
  questions?: ClarifyQuestion[];
}

export type ChatRoleId = 'general' | 'fast' | 'reasoning' | 'interactive' | 'custom';

export interface PastedTextAttachment {
  id: string;
  title: string;
  content: string;
  charCount: number;
  lineCount: number;
}

export interface ChatMessageItem {
  id: string;
  role: 'user' | 'model';
  text: string;
  displayText?: string;
  attachments?: PastedTextAttachment[];
  model?: string;
  thinkingLevel?: string;
  latencyMs?: number;
  createdAt: string;
}

export interface ChatSessionRecord {
  id: string;
  ownerId?: string;
  title: string;
  roleId: ChatRoleId;
  customInstruction?: string;
  attachedPrdId: string;
  messages: ChatMessageItem[];
  createdAt: string;
  updatedAt: string;
}

export type AiSlotTier = 'free' | 'pro';

export interface PublicAiSlotDto {
  id: string;
  label: string;
  description: string;
  tier: AiSlotTier;
  order: number;
  locked: boolean;
  supportsThinking?: boolean;
}

export interface AdminAiSlotRecord {
  id: string;
  label: string;
  description: string;
  tier: AiSlotTier;
  providerId: string;
  modelId: string;
  enabled: boolean;
  order: number;
  supportsThinking?: boolean;
}

export type OutputTaskId =
  | 'clarify'
  | 'prd'
  | 'design'
  | 'canvas'
  | 'agents'
  | 'claude'
  | 'chat';

export interface OutputTaskConfig {
  systemPrompt: string;
  temperature: number;
  maxTokens: number;
}

export interface OutputConfigDto {
  globalStyleRules: string;
  bannedPhrases: string[];
  tasks: Record<OutputTaskId, OutputTaskConfig>;
  updatedAt?: string;
}

export type BridgeTokenScope = 'account' | 'project';

export interface BridgeTokenDto {
  id: string;
  name: string;
  prefix: string;
  scope?: BridgeTokenScope;
  prdId?: string | null;
  createdAt: string;
  lastUsedAt: string | null;
}

export type HarnessFrameKind = 'desktop' | 'mobile' | 'tablet' | 'component' | 'custom';

export interface HarnessCanvasFrame {
  frameId: string;
  label: string;
  kind: HarnessFrameKind;
  width: number;
  height: number;
  html: string;
  hasPreviousVersion?: boolean;
  previousUpdatedAt?: string | null;
  version?: number;
  source: 'harness';
  createdAt: string;
  updatedAt: string;
}

export type CanvasFeedbackStatus = 'pending' | 'resolved';
export type CanvasFeedbackTargetScope = 'frame' | 'all';

export interface CanvasFeedbackItem {
  id: string;
  prdId?: string;
  targetScope: CanvasFeedbackTargetScope;
  targetFrameId: string | null;
  targetFrameName: string | null;
  frameId: string | null;
  message: string;
  status: CanvasFeedbackStatus;
  source?: 'user_canvas';
  createdAt: string;
  resolvedAt: string | null;
  resolvedBy: string | null;
}

export interface BridgeDesignSyncState {
  designMarkdown: string;
  updatedAt: string;
  updatedBy: 'user' | 'agent';
}

export interface AdminProviderAlert {
  providerId: string;
  providerName: string;
  statusCode: number;
  consecutiveErrors: number;
  modelId?: string;
  message: string;
}

export interface AdminOverviewTrendPoint {
  dateKey: string;
  label: string;
  prds: number;
  aiRequests: number;
  errors: number;
}

export interface AdminOverviewDto {
  globalDailyAiLimit: number;
  dailyGenerateLimit: number;
  ai: {
    requests24h: number;
    requestsToday: number;
    totalLogs: number;
    successCount: number;
    errorCount: number;
    successRate: number;
    avgLatencyMs: number;
    timeoutOr5xxCount: number;
    healthyProviders: number;
    activeProviders: number;
    totalProviders: number;
  };
  providerAlerts: AdminProviderAlert[];
  product: {
    totalUsers: number;
    newUsersToday: number;
    newUsers7d: number;
    proUsers: number;
    freeUsers: number;
    totalPrds: number;
    prdsToday: number;
    prds7d: number;
    totalCanvasFrames: number;
    totalChatSessions: number;
    activeGlobalMcpTokens: number;
    pendingCanvasFeedback: number;
    resolvedCanvasFeedback: number;
  };
  trend7d: AdminOverviewTrendPoint[];
  popular: {
    workspaceModes: { simple: number; developer: number };
    topTechStacks: Array<{ label: string; count: number }>;
    slotDistribution: Array<{ slotId: string; label: string; count: number; tokens: number }>;
  };
  dataAvailability: {
    firestoreConnected: boolean;
    authUsersLoaded: boolean;
    prdsLoaded: boolean;
    mcpLoaded: boolean;
  };
}

export interface AdminUserItemDto {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string | null;
  emailVerified: boolean;
  plan: 'free' | 'pro' | 'admin';
  isPro: boolean;
  proExpiresAt: string | null;
  prdCount: number;
  canvasFrameCount: number;
  quotaUsedToday: number;
  quotaLimitToday: number;
  hasActiveMcpToken: boolean;
  activeMcpTokenCount: number;
  createdAt: string | null;
  lastActiveAt: string | null;
  source: 'auth' | 'quota-only';
}

export interface AdminAuditLogDto {
  id: string;
  action: string;
  actorEmail: string;
  actorUid: string;
  target?: string;
  summary: string;
  createdAt: string;
}

export interface AdminEnvChecklistItem {
  key: string;
  label: string;
  configured: boolean;
  category: 'security' | 'firebase' | 'limits' | 'ai' | 'billing';
}

export interface AdminSystemDto {
  systemConfig: SystemConfigDto;
  envChecklist: AdminEnvChecklistItem[];
  auditLogs: AdminAuditLogDto[];
  storageMode: StorageMode;
}

export interface AdminMcpStatsDto {
  accountsWithGlobalToken: number;
  totalActiveTokens: number;
  calls24h: number;
  calls7d: number;
  totalCalls: number;
  errorCalls7d: number;
  toolBreakdown: Array<{ toolName: string; count: number; okCount: number; errorCount: number }>;
  pendingFeedback: number;
  resolvedFeedback: number;
  totalFrames: number;
  recentCalls: Array<{
    id: string;
    toolName: string;
    ok: boolean;
    latencyMs: number;
    scope: 'account' | 'project';
    tokenPrefix?: string;
    errorCategory?: string;
    createdAt: string;
  }>;
  dataAvailability: {
    firestoreConnected: boolean;
    tokensLoaded: boolean;
  };
}
