export type ProjectTypeId = 'web-crud' | 'mobile-app' | 'landing-page' | 'chatbot';

export type DesignStylePreset = 'otomatis' | 'clean-saas' | 'editorial' | 'warm-craft' | 'dark-tech';

export type WorkspaceMode = 'simple' | 'developer';

export type ChatRoleId = 'general' | 'fast' | 'reasoning' | 'interactive' | 'custom';

export interface ChatTurnMessage {
  role: 'user' | 'model';
  text: string;
}

export interface ProjectContextPayload {
  title: string;
  projectType: string;
  techStack?: string;
  summary: string;
  designSummary?: string;
  workspaceMode: WorkspaceMode;
}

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

export interface ClarifyQuestion {
  id: string;
  tag: string;
  question: string;
  help: string;
  placeholder: string;
  quickPicks: string[];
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

export type SkillCategory = 'ui-design' | 'copywriting' | 'architecture' | 'general';

export interface SkillRecord {
  id: string;
  name: string;
  sourceUrl?: string;
  category: SkillCategory;
  content: string;
  active: boolean;
  updatedAt: string;
}

export interface ProviderRecord {
  id: string;
  name: string;
  baseUrl: string;
  apiKeyEncrypted: string;
  keyMask: string;
  model: string;
  availableModels?: string[];
  priority: number;
  isActive: boolean;
  dailyLimit: number;
  usedToday: number;
  usageDate: string;
  cooldownUntil: number;
  lastTestOk?: boolean;
  lastTestStatusCode?: number;
  lastTestLatencyMs?: number;
  lastTestMessage?: string;
  lastTestAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicProviderDto {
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

export interface UsageLogRecord {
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

export interface SystemConfig {
  maintenanceMode: boolean;
  maintenanceMessage: string;
  enableGeneratePrd: boolean;
  enableLiveCanvas: boolean;
  enableChatPomi: boolean;
  enableSignup: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export type AdminAuditAction =
  | 'provider.create'
  | 'provider.update'
  | 'provider.delete'
  | 'provider.reorder'
  | 'slots.update'
  | 'output.update'
  | 'skill.create'
  | 'skill.update'
  | 'skill.delete'
  | 'quota.daily_limit'
  | 'user.plan_update'
  | 'user.quota_reset'
  | 'logs.clear'
  | 'system.flags_update';

export interface AdminAuditLogRecord {
  id: string;
  action: AdminAuditAction;
  actorEmail: string;
  actorUid: string;
  target?: string;
  summary: string;
  createdAt: string;
}

export interface McpToolLogRecord {
  id: string;
  toolName: string;
  ok: boolean;
  latencyMs: number;
  uid: string;
  scope: 'account' | 'project';
  tokenPrefix?: string;
  errorCategory?: string;
  createdAt: string;
}

export interface QuotaEntry {
  date: string;
  count: number;
}

export interface QuotaStatus {
  used: number;
  limit: number;
  baseLimit: number;
  bonusLimit: number;
  remaining: number;
  resetAt: string;
  date: string;
  isAuthenticated: boolean;
  isAdmin?: boolean;
  provider: string | null;
}

export type AiSlotTier = 'free' | 'pro';

export interface AiSlotRecord {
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

export interface OutputConfig {
  globalStyleRules: string;
  bannedPhrases: string[];
  tasks: Record<OutputTaskId, OutputTaskConfig>;
  updatedAt?: string;
}

export interface ServerStoreData {
  dailyLimit: number;
  providers: ProviderRecord[];
  skills: SkillRecord[];
  aiSlots: AiSlotRecord[];
  outputConfig: OutputConfig;
  systemConfig: SystemConfig;
  usageLogs: UsageLogRecord[];
  auditLogs: AdminAuditLogRecord[];
  mcpToolLogs: McpToolLogRecord[];
  quotasByUid: Record<string, QuotaEntry>;
  quotasByIp: Record<string, QuotaEntry>;
}

export type StorageMode = 'firestore' | 'tmp' | 'local';

export interface AuthUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  isAnonymous: boolean;
  isAdmin: boolean;
  provider: string;
}

export type BridgeTokenScope = 'account' | 'project';

export interface BridgeTokenRecord {
  id: string;
  uid: string;
  name: string;
  prefix: string;
  tokenHash: string;
  scope?: BridgeTokenScope;
  prdId?: string | null;
  createdAt: string;
  lastUsedAt: string | null;
}

export interface PublicBridgeTokenDto {
  id: string;
  name: string;
  prefix: string;
  scope: BridgeTokenScope;
  prdId: string | null;
  createdAt: string;
  lastUsedAt: string | null;
}

export interface BridgeAuthContext {
  tokenId: string;
  uid: string;
  scope: BridgeTokenScope;
  prdId: string | null;
}

export interface BridgeProjectSummaryDto {
  prdId: string;
  id: string;
  title: string;
  projectType: ProjectTypeId;
  currentVersion: number;
  updatedAt: string;
  mode: 'prd';
  frameCount: number;
}

export type CanvasFrameKind = 'desktop' | 'mobile' | 'tablet' | 'component' | 'custom';

export interface CanvasFrameRecord {
  id: string;
  prdId: string;
  ownerUid: string;
  label: string;
  kind: CanvasFrameKind;
  width: number;
  height: number;
  html: string;
  previousHtml?: string | null;
  previousUpdatedAt?: string | null;
  version?: number;
  source: 'harness';
  createdAt: string;
  updatedAt: string;
}

export interface PublicCanvasFrameDto {
  frameId: string;
  label: string;
  kind: CanvasFrameKind;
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

export interface CanvasFeedbackRecord {
  id: string;
  prdId: string;
  ownerAnonId: string;
  targetScope: CanvasFeedbackTargetScope;
  targetFrameId: string | null;
  targetFrameName: string | null;
  message: string;
  status: CanvasFeedbackStatus;
  source: 'user_canvas';
  createdAt: string;
  resolvedAt: string | null;
  resolvedBy: string | null;
}

export interface PublicCanvasFeedbackDto {
  id: string;
  prdId: string;
  targetScope: CanvasFeedbackTargetScope;
  targetFrameId: string | null;
  targetFrameName: string | null;
  frameId: string | null;
  message: string;
  status: CanvasFeedbackStatus;
  source: 'user_canvas';
  createdAt: string;
  resolvedAt: string | null;
  resolvedBy: string | null;
}

export interface BridgeProjectDto {
  id: string;
  title: string;
  projectType: ProjectTypeId;
  idea: string;
  currentVersion: number;
  updatedAt: string;
  sections: PrdSection[];
  prdMarkdown: string;
  designMarkdown: string;
  frames: PublicCanvasFrameDto[];
}

export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}
