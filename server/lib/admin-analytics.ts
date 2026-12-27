import { getAuth, type UserRecord } from 'firebase-admin/auth';
import { config } from '../config.js';
import type { BridgeTokenRecord, UsageLogRecord } from '../types.js';
import { getAdminApp, getAdminFirestore } from './firebase-auth.js';
import { getStorageMode, listMcpToolLogs, readStore, todayKey } from './store.js';

function wibDateKeyFromDate(date: Date): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

function toIsoStringSafe(value: unknown): string | null {
  if (!value) return null;
  if (typeof value === 'string') {
    const ms = new Date(value).getTime();
    return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
  }
  if (value instanceof Date) {
    return Number.isFinite(value.getTime()) ? value.toISOString() : null;
  }
  if (typeof value === 'object' && value !== null) {
    const maybeTs = value as { toDate?: () => Date; _seconds?: number; seconds?: number };
    if (typeof maybeTs.toDate === 'function') {
      const d = maybeTs.toDate();
      return d instanceof Date && Number.isFinite(d.getTime()) ? d.toISOString() : null;
    }
    const secs = typeof maybeTs.seconds === 'number' ? maybeTs.seconds : maybeTs._seconds;
    if (typeof secs === 'number' && Number.isFinite(secs)) {
      return new Date(secs * 1000).toISOString();
    }
  }
  return null;
}

function last7DayKeys(): Array<{ dateKey: string; label: string }> {
  const days: Array<{ dateKey: string; label: string }> = [];
  const now = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
    const dateKey = wibDateKeyFromDate(d);
    let label = dateKey.slice(5);
    try {
      label = new Intl.DateTimeFormat('id-ID', {
        timeZone: 'Asia/Jakarta',
        day: '2-digit',
        month: 'short'
      }).format(d);
    } catch {
      // keep fallback label
    }
    days.push({ dateKey, label });
  }
  return days;
}

function normalizeTechStackLabel(raw: string): string {
  const clean = raw.replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  const lower = clean.toLowerCase();
  if (lower.includes('firebase') && lower.includes('react')) return 'Firebase Serverless';
  if (lower.includes('next.js') || lower.includes('nextjs')) {
    if (lower.includes('trpc') || lower.includes('t3')) return 'T3 / Type-Safe SaaS';
    return 'Next.js Fullstack';
  }
  if (lower.includes('laravel')) return 'Laravel CRUD';
  if (lower.includes('supabase')) return 'Supabase Starter';
  if (lower.includes('fastapi')) return 'Python FastAPI';
  if (lower.includes('django')) return 'Django Data & Admin';
  if (lower.includes('flutter')) return 'Flutter Mobile';
  if (lower.includes('expo') || lower.includes('react native')) return 'React Native / Expo';
  if (lower.includes('nuxt') || lower.includes('vue')) return 'Nuxt / Vue Modern';
  if (lower.includes('svelte')) return 'SvelteKit Fullstack';
  if (lower.includes('astro')) return 'Astro Content';
  if (lower.includes('hono') || lower.includes('bun')) return 'Edge API (Hono/Bun)';
  if (lower.includes('nestjs')) return 'NestJS Enterprise';
  if (lower.includes('langchain') || lower.includes('pgvector') || lower.includes('rag')) return 'AI / RAG Agent';
  if (lower.includes('tauri') || lower.includes('rust')) return 'Tauri + Rust Desktop';
  if (lower.includes('gin') || (lower.includes('go ') && lower.includes('postgres'))) return 'Go Microservice';
  if (lower.includes('express') && lower.includes('postgres')) return 'Fullstack Modern';
  return clean.slice(0, 32);
}

export function detectProviderAlerts(
  logs: UsageLogRecord[],
  activeProviderIds: Set<string>
): Array<{
  providerId: string;
  providerName: string;
  statusCode: number;
  consecutiveErrors: number;
  modelId?: string;
  message: string;
}> {
  const byProvider = new Map<string, UsageLogRecord[]>();
  const sorted = logs
    .slice()
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  for (const log of sorted) {
    if (!log.providerId || !activeProviderIds.has(log.providerId)) continue;
    const list = byProvider.get(log.providerId) ?? [];
    if (list.length < 8) {
      list.push(log);
      byProvider.set(log.providerId, list);
    }
  }

  const alerts: Array<{
    providerId: string;
    providerName: string;
    statusCode: number;
    consecutiveErrors: number;
    modelId?: string;
    message: string;
  }> = [];

  for (const [providerId, recent] of byProvider.entries()) {
    let streak = 0;
    let firstStatus = 0;
    let firstName = recent[0]?.providerName || providerId;
    let firstModel = recent[0]?.modelId;

    for (const item of recent) {
      const code = Number(item.statusCode) || 0;
      if (code === 404 || code === 503 || code === 504) {
        if (streak === 0) {
          firstStatus = code;
          firstName = item.providerName || providerId;
          firstModel = item.modelId;
        }
        streak += 1;
      } else {
        break;
      }
    }

    if (streak >= 2) {
      const advice =
        firstStatus === 404
          ? 'cek Model ID atau endpoint provider.'
          : firstStatus === 503
            ? 'provider sedang overload, pertimbangkan geser prioritas.'
            : 'request sering timeout, pertimbangkan model yang lebih cepat.';
      alerts.push({
        providerId,
        providerName: firstName,
        statusCode: firstStatus,
        consecutiveErrors: streak,
        ...(firstModel ? { modelId: firstModel } : {}),
        message: `${firstName} mengembalikan HTTP ${firstStatus} (${streak}x beruntun) — ${advice}`
      });
    }
  }

  return alerts;
}

export function isProDocActive(data: Record<string, unknown> | undefined): {
  isPro: boolean;
  proExpiresAt: string | null;
} {
  if (!data) return { isPro: false, proExpiresAt: null };
  const flagged = data.isPro === true || data.tier === 'pro' || data.plan === 'pro';
  const expIso = toIsoStringSafe(data.proExpiresAt);
  if (!flagged) return { isPro: false, proExpiresAt: expIso };
  if (expIso && new Date(expIso).getTime() <= Date.now()) {
    return { isPro: false, proExpiresAt: expIso };
  }
  return { isPro: true, proExpiresAt: expIso };
}

export function buildEnvChecklist() {
  const hasMidtrans = Boolean(
    (process.env.MIDTRANS_SERVER_KEY || '').trim() || (process.env.MIDTRANS_CLIENT_KEY || '').trim()
  );
  const hasStripe = Boolean((process.env.STRIPE_SECRET_KEY || '').trim());
  const hasMayarOrXendit = Boolean(
    (process.env.XENDIT_SECRET_KEY || '').trim() || (process.env.MAYAR_API_KEY || '').trim()
  );

  return [
    {
      key: 'ADMIN_EMAILS',
      label: 'Daftar email admin terverifikasi',
      configured: config.adminEmails.size > 0,
      category: 'security' as const
    },
    {
      key: 'ENCRYPTION_KEY',
      label: 'Kunci enkripsi API key provider (AES-256-GCM)',
      configured: config.encryptionKey.length >= 16,
      category: 'security' as const
    },
    {
      key: 'IP_HASH_SALT',
      label: 'Salt acak untuk hash IP (rate limit & kuota)',
      configured: config.ipHashSalt.length >= 16,
      category: 'security' as const
    },
    {
      key: 'FIREBASE_SERVICE_ACCOUNT_KEY',
      label: 'Kredensial Firebase Admin SDK (Firestore & Auth)',
      configured: Boolean(config.firebaseServiceAccount),
      category: 'firebase' as const
    },
    {
      key: 'GLOBAL_DAILY_AI_LIMIT',
      label: 'Batas global request AI harian',
      configured: Boolean((process.env.GLOBAL_DAILY_AI_LIMIT || '').trim()),
      category: 'limits' as const
    },
    {
      key: 'DAILY_GENERATE_LIMIT',
      label: 'Batas generate PRD harian per user',
      configured: Boolean((process.env.DAILY_GENERATE_LIMIT || '').trim()),
      category: 'limits' as const
    },
    {
      key: 'GEMINI_API_KEY',
      label: 'Fallback API key Gemini (env)',
      configured: Boolean(config.geminiApiKey),
      category: 'ai' as const
    },
    {
      key: 'PAYMENT_GATEWAY',
      label: 'Payment Gateway (Midtrans / Stripe / Xendit / Mayar)',
      configured: hasMidtrans || hasStripe || hasMayarOrXendit,
      category: 'billing' as const
    }
  ];
}

async function listAllAuthUsersSafe(): Promise<{ loaded: boolean; users: UserRecord[] }> {
  if (!config.firebaseServiceAccount && !config.firebaseProjectId) {
    return { loaded: false, users: [] };
  }
  try {
    const auth = getAuth(getAdminApp());
    const users: UserRecord[] = [];
    let pageToken: string | undefined;
    for (let page = 0; page < 3; page++) {
      const res = await auth.listUsers(200, pageToken);
      users.push(...res.users);
      if (!res.pageToken) break;
      pageToken = res.pageToken;
    }
    return { loaded: true, users };
  } catch {
    return { loaded: false, users: [] };
  }
}

export async function buildAdminOverview() {
  const store = await readStore({ forceRefresh: true });
  const logs = store.usageLogs;
  const nowMs = Date.now();
  const cutoff24h = nowMs - 24 * 60 * 60 * 1000;
  const cutoff7d = nowMs - 7 * 24 * 60 * 60 * 1000;
  const today = todayKey();

  const logs24h = logs.filter((l) => {
    const t = new Date(l.createdAt).getTime();
    return Number.isFinite(t) && t >= cutoff24h;
  });
  const logsToday = logs.filter((l) => wibDateKeyFromDate(new Date(l.createdAt)) === today);
  const errorCount = logs.filter((l) => Number(l.statusCode) >= 400).length;
  const successCount = logs.length - errorCount;
  const timeoutOr5xxCount = logs.filter((l) => Number(l.statusCode) >= 500 || l.statusCode === 504).length;
  const avgLatencyMs = logs.length
    ? Math.round(logs.reduce((sum, l) => sum + (Number(l.latencyMs) || 0), 0) / logs.length)
    : 0;

  const activeProvidersList = store.providers.filter((p) => p.isActive);
  const activeProviderIds = new Set(activeProvidersList.map((p) => p.id));
  const healthyProviders = activeProvidersList.filter((p) => {
    if (Number(p.cooldownUntil) > nowMs) return false;
    if (p.lastTestOk === false) return false;
    if (p.usedToday >= p.dailyLimit) return false;
    return true;
  }).length;

  const providerAlerts = detectProviderAlerts(logs, activeProviderIds);

  // Slot distribution from real usageLogs
  const slotMap = new Map<string, { count: number; tokens: number }>();
  for (const log of logs) {
    const slotKey = (log.slotId || 'default').toLowerCase();
    const cur = slotMap.get(slotKey) ?? { count: 0, tokens: 0 };
    cur.count += 1;
    cur.tokens += Math.max(0, Number(log.tokens) || 0);
    slotMap.set(slotKey, cur);
  }
  const slotLabelMap: Record<string, string> = {
    ringkas: 'Ringkas',
    cepat: 'Cepat',
    standar: 'Standar',
    arsitek: 'Arsitek',
    frontier: 'Frontier',
    default: 'Bawaan'
  };
  const slotDistribution = Array.from(slotMap.entries())
    .map(([slotId, val]) => ({
      slotId,
      label: slotLabelMap[slotId] || slotId,
      count: val.count,
      tokens: val.tokens
    }))
    .sort((a, b) => b.count - a.count);

  // Day buckets for 7-day trend
  const days = last7DayKeys();
  const trendMap = new Map<string, { dateKey: string; label: string; prds: number; aiRequests: number; errors: number }>();
  for (const d of days) {
    trendMap.set(d.dateKey, { dateKey: d.dateKey, label: d.label, prds: 0, aiRequests: 0, errors: 0 });
  }
  for (const log of logs) {
    const dk = wibDateKeyFromDate(new Date(log.createdAt));
    const bucket = trendMap.get(dk);
    if (bucket) {
      bucket.aiRequests += 1;
      if (Number(log.statusCode) >= 400) bucket.errors += 1;
    }
  }

  let totalUsers = 0;
  let newUsersToday = 0;
  let newUsers7d = 0;
  let proUsers = 0;
  let totalPrds = 0;
  let prdsToday = 0;
  let prds7d = 0;
  let totalCanvasFrames = 0;
  let totalChatSessions = 0;
  let activeGlobalMcpTokens = 0;
  let pendingCanvasFeedback = 0;
  let resolvedCanvasFeedback = 0;
  const workspaceModes = { simple: 0, developer: 0 };
  const techStackCounts = new Map<string, number>();

  const db = getAdminFirestore();
  const firestoreConnected = getStorageMode() === 'firestore' && Boolean(db);
  let authUsersLoaded = false;
  let prdsLoaded = false;
  let mcpLoaded = false;

  const authRes = await listAllAuthUsersSafe();
  if (authRes.loaded) {
    authUsersLoaded = true;
    const nonAnon = authRes.users.filter((u) => Boolean(u.email));
    totalUsers = nonAnon.length;
    for (const u of nonAnon) {
      const createdIso = u.metadata?.creationTime ? toIsoStringSafe(u.metadata.creationTime) : null;
      if (createdIso) {
        const ms = new Date(createdIso).getTime();
        if (wibDateKeyFromDate(new Date(ms)) === today) newUsersToday += 1;
        if (ms >= cutoff7d) newUsers7d += 1;
      }
    }
  }

  if (db) {
    try {
      const [usersSnap, prdsSnap, prefsSnap, tokensSnap, chatsCountSnap] = await Promise.all([
        db.collection('users').limit(500).get().catch(() => null),
        db.collection('prds').limit(500).get().catch(() => null),
        db.collection('userPreferences').limit(500).get().catch(() => null),
        db.collection('bridgeTokens').limit(500).get().catch(() => null),
        db.collection('chatSessions').count().get().catch(() => null)
      ]);

      if (usersSnap) {
        for (const doc of usersSnap.docs) {
          const { isPro } = isProDocActive(doc.data() as Record<string, unknown>);
          if (isPro) proUsers += 1;
        }
        if (!authUsersLoaded && usersSnap.size > 0) {
          totalUsers = Math.max(totalUsers, usersSnap.size);
        }
      }

      if (prdsSnap) {
        prdsLoaded = true;
        totalPrds = prdsSnap.size;
        for (const doc of prdsSnap.docs) {
          const data = doc.data() as Record<string, unknown>;
          const createdIso = toIsoStringSafe(data.createdAt);
          if (createdIso) {
            const ms = new Date(createdIso).getTime();
            const dk = wibDateKeyFromDate(new Date(ms));
            if (dk === today) prdsToday += 1;
            if (ms >= cutoff7d) prds7d += 1;
            const bucket = trendMap.get(dk);
            if (bucket) bucket.prds += 1;
          }
          if (typeof data.techStack === 'string' && data.techStack.trim()) {
            const label = normalizeTechStackLabel(data.techStack);
            if (label) {
              techStackCounts.set(label, (techStackCounts.get(label) || 0) + 1);
            }
          }
        }
      }

      if (prefsSnap) {
        for (const doc of prefsSnap.docs) {
          const mode = doc.data()?.workspaceMode;
          if (mode === 'developer') workspaceModes.developer += 1;
          else if (mode === 'simple') workspaceModes.simple += 1;
        }
      }

      if (tokensSnap) {
        mcpLoaded = true;
        for (const doc of tokensSnap.docs) {
          const data = doc.data() as Partial<BridgeTokenRecord>;
          if (!data.scope || data.scope === 'account') {
            activeGlobalMcpTokens += 1;
          }
        }
      }

      if (chatsCountSnap) {
        totalChatSessions = chatsCountSnap.data().count;
      }

      // Collection group counts for frames & feedback
      const [framesCount, pendingFbCount, resolvedFbCount] = await Promise.all([
        db.collectionGroup('canvasFrames').count().get().catch(() => null),
        db.collectionGroup('canvasFeedback').where('status', '==', 'pending').count().get().catch(() => null),
        db.collectionGroup('canvasFeedback').where('status', '==', 'resolved').count().get().catch(() => null)
      ]);
      if (framesCount) totalCanvasFrames = framesCount.data().count;
      if (pendingFbCount) pendingCanvasFeedback = pendingFbCount.data().count;
      if (resolvedFbCount) resolvedCanvasFeedback = resolvedFbCount.data().count;
    } catch {
      // keep safe partial counts
    }
  }

  const topTechStacks = Array.from(techStackCounts.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  const freeUsers = Math.max(0, totalUsers - proUsers);

  return {
    globalDailyAiLimit: config.globalDailyAiLimit,
    dailyGenerateLimit: store.dailyLimit,
    ai: {
      requests24h: logs24h.length,
      requestsToday: logsToday.length,
      totalLogs: logs.length,
      successCount,
      errorCount,
      successRate: logs.length ? Math.round((successCount / logs.length) * 1000) / 10 : 0,
      avgLatencyMs,
      timeoutOr5xxCount,
      healthyProviders,
      activeProviders: activeProvidersList.length,
      totalProviders: store.providers.length
    },
    providerAlerts,
    product: {
      totalUsers,
      newUsersToday,
      newUsers7d,
      proUsers,
      freeUsers,
      totalPrds,
      prdsToday,
      prds7d,
      totalCanvasFrames,
      totalChatSessions,
      activeGlobalMcpTokens,
      pendingCanvasFeedback,
      resolvedCanvasFeedback
    },
    trend7d: Array.from(trendMap.values()),
    popular: {
      workspaceModes,
      topTechStacks,
      slotDistribution
    },
    dataAvailability: {
      firestoreConnected,
      authUsersLoaded,
      prdsLoaded,
      mcpLoaded
    }
  };
}

export async function buildAdminUsersList() {
  const store = await readStore({ forceRefresh: true });
  const today = todayKey();
  const db = getAdminFirestore();
  const authRes = await listAllAuthUsersSafe();

  const userMetaMap = new Map<string, Record<string, unknown>>();
  const prdCountByUid = new Map<string, number>();
  const lastPrdAtByUid = new Map<string, string>();
  const tokenCountByUid = new Map<string, number>();
  const canvasFramesByUid = new Map<string, number>();

  if (db) {
    const [usersSnap, prdsSnap, tokensSnap, framesSnap] = await Promise.all([
      db.collection('users').limit(500).get().catch(() => null),
      db.collection('prds').select('ownerAnonId', 'updatedAt').limit(1000).get().catch(() => null),
      db.collection('bridgeTokens').select('uid').limit(500).get().catch(() => null),
      db.collectionGroup('canvasFrames').select('ownerUid').limit(1000).get().catch(() => null)
    ]);

    if (usersSnap) {
      for (const doc of usersSnap.docs) {
        userMetaMap.set(doc.id, doc.data() as Record<string, unknown>);
      }
    }
    if (prdsSnap) {
      for (const doc of prdsSnap.docs) {
        const d = doc.data() as { ownerAnonId?: string; updatedAt?: unknown };
        if (typeof d.ownerAnonId === 'string' && d.ownerAnonId) {
          prdCountByUid.set(d.ownerAnonId, (prdCountByUid.get(d.ownerAnonId) || 0) + 1);
          const iso = toIsoStringSafe(d.updatedAt);
          if (iso) {
            const prev = lastPrdAtByUid.get(d.ownerAnonId);
            if (!prev || new Date(iso).getTime() > new Date(prev).getTime()) {
              lastPrdAtByUid.set(d.ownerAnonId, iso);
            }
          }
        }
      }
    }
    if (tokensSnap) {
      for (const doc of tokensSnap.docs) {
        const uid = (doc.data() as { uid?: string }).uid;
        if (typeof uid === 'string' && uid) {
          tokenCountByUid.set(uid, (tokenCountByUid.get(uid) || 0) + 1);
        }
      }
    }
    if (framesSnap) {
      for (const doc of framesSnap.docs) {
        const uid = (doc.data() as { ownerUid?: string }).ownerUid;
        if (typeof uid === 'string' && uid) {
          canvasFramesByUid.set(uid, (canvasFramesByUid.get(uid) || 0) + 1);
        }
      }
    }
  }

  const usersOut: Array<{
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
  }> = [];

  const seenUids = new Set<string>();

  if (authRes.loaded) {
    for (const u of authRes.users) {
      if (!u.email) continue;
      seenUids.add(u.uid);
      const emailLower = u.email.toLowerCase();
      const isAdminUser = Boolean(u.emailVerified && config.adminEmails.has(emailLower));
      const meta = userMetaMap.get(u.uid);
      const { isPro, proExpiresAt } = isProDocActive(meta);
      const quotaEntry = store.quotasByUid[u.uid];
      const quotaUsedToday = quotaEntry?.date === today ? quotaEntry.count : 0;
      const lastSignInIso = toIsoStringSafe(u.metadata?.lastSignInTime);
      const lastPrdIso = lastPrdAtByUid.get(u.uid) ?? null;
      const lastActiveAt =
        lastPrdIso && lastSignInIso
          ? new Date(lastPrdIso).getTime() > new Date(lastSignInIso).getTime()
            ? lastPrdIso
            : lastSignInIso
          : lastPrdIso || lastSignInIso;
      const tokenCount = tokenCountByUid.get(u.uid) || 0;

      usersOut.push({
        uid: u.uid,
        displayName: u.displayName || u.email.split('@')[0],
        email: u.email,
        photoURL: u.photoURL || null,
        emailVerified: Boolean(u.emailVerified),
        plan: isAdminUser ? 'admin' : isPro ? 'pro' : 'free',
        isPro: isAdminUser || isPro,
        proExpiresAt,
        prdCount: prdCountByUid.get(u.uid) || 0,
        canvasFrameCount: canvasFramesByUid.get(u.uid) || 0,
        quotaUsedToday,
        quotaLimitToday: isAdminUser ? 999 : store.dailyLimit + 2,
        hasActiveMcpToken: tokenCount > 0,
        activeMcpTokenCount: tokenCount,
        createdAt: toIsoStringSafe(u.metadata?.creationTime),
        lastActiveAt,
        source: 'auth'
      });
    }
  }

  // Include Firestore users docs missing from Auth list (e.g. partial IAM)
  for (const [uid, meta] of userMetaMap.entries()) {
    if (seenUids.has(uid)) continue;
    seenUids.add(uid);
    const email = typeof meta.email === 'string' ? meta.email : '';
    const isAdminUser = Boolean(email && config.adminEmails.has(email.toLowerCase()));
    const { isPro, proExpiresAt } = isProDocActive(meta);
    const quotaEntry = store.quotasByUid[uid];
    const tokenCount = tokenCountByUid.get(uid) || 0;
    usersOut.push({
      uid,
      displayName: typeof meta.displayName === 'string' ? meta.displayName : email ? email.split('@')[0] : uid.slice(0, 10),
      email: email || '(email tidak tersedia)',
      photoURL: null,
      emailVerified: meta.emailVerified === true,
      plan: isAdminUser ? 'admin' : isPro ? 'pro' : 'free',
      isPro: isAdminUser || isPro,
      proExpiresAt,
      prdCount: prdCountByUid.get(uid) || 0,
      canvasFrameCount: canvasFramesByUid.get(uid) || 0,
      quotaUsedToday: quotaEntry?.date === today ? quotaEntry.count : 0,
      quotaLimitToday: isAdminUser ? 999 : store.dailyLimit + 2,
      hasActiveMcpToken: tokenCount > 0,
      activeMcpTokenCount: tokenCount,
      createdAt: toIsoStringSafe(meta.createdAt),
      lastActiveAt: lastPrdAtByUid.get(uid) || toIsoStringSafe(meta.updatedAt),
      source: 'quota-only'
    });
  }

  usersOut.sort((a, b) => {
    const aMs = a.lastActiveAt ? new Date(a.lastActiveAt).getTime() : 0;
    const bMs = b.lastActiveAt ? new Date(b.lastActiveAt).getTime() : 0;
    return bMs - aMs;
  });

  return {
    users: usersOut,
    authUsersLoaded: authRes.loaded,
    firestoreConnected: getStorageMode() === 'firestore' && Boolean(db),
    dailyLimitBase: store.dailyLimit
  };
}

export async function buildAdminMcpStats() {
  const mcpLogs = await listMcpToolLogs(300);
  const nowMs = Date.now();
  const cutoff24h = nowMs - 24 * 60 * 60 * 1000;
  const cutoff7d = nowMs - 7 * 24 * 60 * 60 * 1000;

  let calls24h = 0;
  let calls7d = 0;
  let errorCalls7d = 0;
  const breakdownMap = new Map<string, { count: number; okCount: number; errorCount: number }>();

  for (const item of mcpLogs) {
    const ms = new Date(item.createdAt).getTime();
    if (Number.isFinite(ms) && ms >= cutoff24h) calls24h += 1;
    if (Number.isFinite(ms) && ms >= cutoff7d) {
      calls7d += 1;
      if (!item.ok) errorCalls7d += 1;
    }
    const cur = breakdownMap.get(item.toolName) ?? { count: 0, okCount: 0, errorCount: 0 };
    cur.count += 1;
    if (item.ok) cur.okCount += 1;
    else cur.errorCount += 1;
    breakdownMap.set(item.toolName, cur);
  }

  const toolBreakdown = Array.from(breakdownMap.entries())
    .map(([toolName, val]) => ({ toolName, ...val }))
    .sort((a, b) => b.count - a.count);

  const db = getAdminFirestore();
  const firestoreConnected = getStorageMode() === 'firestore' && Boolean(db);
  let tokensLoaded = false;
  let totalActiveTokens = 0;
  const accountsSet = new Set<string>();
  let pendingFeedback = 0;
  let resolvedFeedback = 0;
  let totalFrames = 0;

  if (db) {
    const [tokensSnap, pendingSnap, resolvedSnap, framesSnap] = await Promise.all([
      db.collection('bridgeTokens').select('uid', 'scope').limit(500).get().catch(() => null),
      db.collectionGroup('canvasFeedback').where('status', '==', 'pending').count().get().catch(() => null),
      db.collectionGroup('canvasFeedback').where('status', '==', 'resolved').count().get().catch(() => null),
      db.collectionGroup('canvasFrames').count().get().catch(() => null)
    ]);
    if (tokensSnap) {
      tokensLoaded = true;
      totalActiveTokens = tokensSnap.size;
      for (const doc of tokensSnap.docs) {
        const d = doc.data() as { uid?: string; scope?: string };
        if (typeof d.uid === 'string' && d.uid && (!d.scope || d.scope === 'account')) {
          accountsSet.add(d.uid);
        }
      }
    }
    if (pendingSnap) pendingFeedback = pendingSnap.data().count;
    if (resolvedSnap) resolvedFeedback = resolvedSnap.data().count;
    if (framesSnap) totalFrames = framesSnap.data().count;
  }

  return {
    accountsWithGlobalToken: accountsSet.size,
    totalActiveTokens,
    calls24h,
    calls7d,
    totalCalls: mcpLogs.length,
    errorCalls7d,
    toolBreakdown,
    pendingFeedback,
    resolvedFeedback,
    totalFrames,
    recentCalls: mcpLogs.slice(0, 25).map(({ id, toolName, ok, latencyMs, scope, tokenPrefix, errorCategory, createdAt }) => ({
      id,
      toolName,
      ok,
      latencyMs,
      scope,
      ...(tokenPrefix ? { tokenPrefix } : {}),
      ...(errorCategory ? { errorCategory } : {}),
      createdAt
    })),
    dataAvailability: {
      firestoreConnected,
      tokensLoaded
    }
  };
}
