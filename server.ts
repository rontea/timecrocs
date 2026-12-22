import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import express from 'express';
import path from 'path';
import type { MobileClientPlatform, MobileFirebaseClientConfig } from './src/types/index.js';
import {
  createGeminiClient,
  formatGeminiApiError,
  generateContentWithResilience,
  runSchedulerChatTurn,
  type SchedulerWorkspaceContext
} from './src/server/aiScheduler.js';
import {
  requireGoogleFirebaseAuth,
  checkEmailAllowedForMainApp,
  clearAllowlistRestCache,
  cleanEnvValue,
  type VerifiedFirebaseToken
} from './src/server/verifyFirebaseToken.js';
import {
  initDatabase,
  getSuperAdminAuthRecord,
  bootstrapSuperAdminAuth,
  saveSuperAdminAuth,
  resetSuperAdminAuth,
  getAllowedUsersSqlite,
  upsertAllowedUserSqlite,
  toggleAllowedUserSqlite,
  deleteAllowedUserSqlite,
  syncAllowedUsersSqlite,
  clearAllowedUsersSqlite,
  getMaintenanceConfigSqlite,
  saveMaintenanceConfigSqlite,
  getEvents,
  saveEvent,
  deleteEvent,
  getTags,
  saveTag,
  deleteTag,
  getPrompts,
  savePrompt,
  deletePrompt,
  getTasks,
  saveTask,
  deleteTask,
  getTodos,
  saveTodo,
  deleteTodo,
  getFullExportPayload,
  importFullPayload,
  getDatabaseAdminStats,
  optimizeDatabase,
  purgeCompletedAppointments,
  resetTagsToDefault,
  getOutlookSettings,
  updateOutlookSettings,
  getOutlookMessages,
  saveOutlookMessage,
  markOutlookMessageRead,
  deleteOutlookMessage,
  clearAllOutlookMessages,
  getNotes,
  saveNote,
  deleteNote,
  togglePinNote,
  getBirthdays,
  saveBirthday,
  deleteBirthday,
  markBirthdayWished,
  getContacts,
  saveContact,
  deleteContact,
  toggleFavoriteContact,
  getContactRelations,
  getSubscriptions,
  saveSubscription,
  deleteSubscription,
  renewSubscription,
  getProjects,
  saveProject,
  deleteProject,
  getWorkChunks,
  saveWorkChunk,
  reorderWorkChunksSqlite,
  deleteWorkChunk,
  getProjectTasks,
  saveProjectTask,
  deleteProjectTask,
  getMonthlyGoals,
  saveMonthlyGoal,
  deleteMonthlyGoal,
  getRatingScales,
  saveRatingScale,
  deleteRatingScale,
  getGoalDefinitions,
  saveGoalDefinition,
  deleteGoalDefinition,
  getArchivedItems,
  saveArchivedItem,
  deleteArchivedItem,
  clearArchivedItems,
  recordUserFirebaseUidSqlite,
  getMobileClientsSqlite,
  createMobileClientSqlite,
  updateMobileClientSqlite,
  rotateMobileClientKeySqlite,
  deleteMobileClientSqlite,
  verifyMobileClientKeySqlite,
  getTimers,
  saveTimer,
  deleteTimer,
  recordMobileDeletion,
  getMobileDeletionsSince,
  type SqliteMobileClientRecord
} from './src/db/database.js';

const app = express();
app.set('trust proxy', 1);
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '10mb' }));

// Initialize SQLite database
try {
  initDatabase();
  console.log('Local SQLite database initialized.');
} catch (err) {
  console.error('Failed to initialize SQLite database:', err);
}

// Enforce maintenance mode & Google Firebase Auth on main workspace /api routes
app.use('/api', (req, res, next) => {
  if (
    req.path === '/maintenance' ||
    req.path === '/maintenance/' ||
    req.path.startsWith('/admin-auth/') ||
    req.path.startsWith('/super-admin/') ||
    req.path.startsWith('/admin/')
  ) {
    return next();
  }

  const maintenance = getMaintenanceConfigSqlite();
  if (maintenance.enabled) {
    return res.status(503).json({
      error: maintenance.message || 'Timechrocs is currently undergoing scheduled maintenance.',
      maintenance
    });
  }

  if (
    req.path === '/outlook/auth/callback' ||
    req.path === '/outlook/auth/callback/' ||
    req.path.startsWith('/mobile/v1/')
  ) {
    return next();
  }

  // Allow server-side AI routes to authenticate via either Mobile Pairing Key or Firebase Google Token
  if (
    (req.path === '/ai/schedule-chat' || req.path === '/prompt/test') &&
    hasMobileClientKeyHeader(req)
  ) {
    return requireMobileClientAuth(req, res, next);
  }

  return requireGoogleFirebaseAuth(req, res, next);
});

function timingSafeCompareText(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf-8');
  const bufB = Buffer.from(b, 'utf-8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const ADMIN_SESSION_SECRET =
  cleanEnvValue(process.env.ADMIN_SESSION_SECRET) || crypto.randomBytes(32).toString('hex');
const ADMIN_AUTH_MAX_FAILURES = 5;
const ADMIN_AUTH_WINDOW_MS = 15 * 60 * 1000;
const adminAuthAttempts = new Map<string, { failures: number; lockedUntilMs: number }>();

type AdminSessionScope = 'setup' | 'full';
interface AdminSessionInfo {
  jti: string;
  username: string;
  scope: AdminSessionScope;
  expiresAtMs: number;
}
const activeAdminSessions = new Map<string, AdminSessionInfo>();

function getConfiguredDefaultSuperAdminPassword(): string {
  return cleanEnvValue(process.env.SUPER_ADMIN_DEFAULT_PASSWORD || process.env.SUPER_ADMIN_PASSWORD);
}

function getConfiguredDefaultSuperAdminUsername(): string {
  return cleanEnvValue(process.env.SUPER_ADMIN_USERNAME) || 'superadmin';
}

async function hashPasswordScrypt(password: string): Promise<{ hash: string; salt: string }> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return { hash: derived.toString('hex'), salt };
}

async function verifyPasswordScrypt(password: string, hashHex: string, saltHex: string): Promise<boolean> {
  if (!password || !hashHex || !saltHex) return false;
  try {
    const expectedBuf = Buffer.from(hashHex, 'hex');
    const derived = await new Promise<Buffer>((resolve, reject) => {
      crypto.scrypt(password, saltHex, expectedBuf.length, { N: 16384, r: 8, p: 1 }, (err, key) => {
        if (err) reject(err);
        else resolve(key);
      });
    });
    if (derived.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derived, expectedBuf);
  } catch {
    return false;
  }
}

function issueAdminToken(username: string, scope: AdminSessionScope): string {
  const nowMs = Date.now();
  const ttlMs = scope === 'setup' ? 30 * 60 * 1000 : 12 * 60 * 60 * 1000;
  const expiresAtMs = nowMs + ttlMs;
  const jti = crypto.randomBytes(16).toString('hex');

  activeAdminSessions.set(jti, { jti, username, scope, expiresAtMs });

  const payloadB64 = Buffer.from(
    JSON.stringify({ sub: username, scope, jti, iat: nowMs, exp: expiresAtMs }),
    'utf-8'
  ).toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', ADMIN_SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sigB64}`;
}

function verifyAdminToken(token: string): AdminSessionInfo | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto
    .createHmac('sha256', ADMIN_SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');
  if (!timingSafeCompareText(sigB64, expectedSig)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8')) as {
      sub?: string;
      scope?: AdminSessionScope;
      jti?: string;
      exp?: number;
    };
    if (!parsed.jti || !parsed.sub || !parsed.exp) return null;
    if (Date.now() > parsed.exp) {
      activeAdminSessions.delete(parsed.jti);
      return null;
    }
    const session = activeAdminSessions.get(parsed.jti);
    if (!session || Date.now() > session.expiresAtMs) {
      activeAdminSessions.delete(parsed.jti);
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

function requireAdminSession(allowedScopes: AdminSessionScope[] = ['full']) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Super Admin authentication required.' });
    }
    const token = authHeader.slice('Bearer '.length).trim();
    const session = verifyAdminToken(token);
    if (!session) {
      return res.status(401).json({ error: 'Invalid or expired Super Admin session.' });
    }
    if (!allowedScopes.includes(session.scope)) {
      return res.status(403).json({ error: 'Complete Super Admin password replacement before accessing Admin tools.' });
    }
    (req as express.Request & { adminSession?: AdminSessionInfo }).adminSession = session;
    next();
  };
}

function checkRateLimit(rateKey: string): { blocked: boolean; retryAfterSeconds: number } {
  const nowMs = Date.now();
  const rec = adminAuthAttempts.get(rateKey);
  if (rec && rec.lockedUntilMs > nowMs) {
    return {
      blocked: true,
      retryAfterSeconds: Math.max(1, Math.ceil((rec.lockedUntilMs - nowMs) / 1000))
    };
  }
  return { blocked: false, retryAfterSeconds: 0 };
}

function recordAuthFailure(rateKey: string): boolean {
  const nowMs = Date.now();
  const prev = adminAuthAttempts.get(rateKey);
  const prevFailures =
    prev && prev.lockedUntilMs <= nowMs && prev.failures < ADMIN_AUTH_MAX_FAILURES ? prev.failures : 0;
  const nextFailures = prevFailures + 1;
  const lockedUntilMs = nextFailures >= ADMIN_AUTH_MAX_FAILURES ? nowMs + ADMIN_AUTH_WINDOW_MS : 0;
  adminAuthAttempts.set(rateKey, { failures: nextFailures, lockedUntilMs });
  return lockedUntilMs > nowMs;
}

const EMAIL_REGEX = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;

// --- Main Workspace Access Status Endpoint (Google Firebase Token Verified) ---
app.get('/api/auth/access-status', async (req, res) => {
  const reqExt = req as express.Request & { firebaseUser?: VerifiedFirebaseToken; firebaseIdToken?: string };
  const emailLower = (reqExt.firebaseUser?.email || '').trim().toLowerCase();
  const uid = (reqExt.firebaseUser?.uid || '').trim();
  const idToken = reqExt.firebaseIdToken || '';
  if (!emailLower || !idToken) {
    return res.json({ allowed: false, email: emailLower });
  }
  const allowed = await checkEmailAllowedForMainApp(emailLower, idToken);
  if (allowed && uid) {
    try {
      recordUserFirebaseUidSqlite(emailLower, uid);
    } catch {
      // Non-fatal if user is allowlisted only in Firestore
    }
  }
  return res.json({ allowed, email: emailLower, uid: allowed ? uid : undefined });
});

// --- Password-Based Super Admin Auth Routes (/admin — No Google Login Required) ---
app.get('/api/admin-auth/status', (_req, res) => {
  const record = getSuperAdminAuthRecord();
  const hasDefaultPasswordEnv = Boolean(getConfiguredDefaultSuperAdminPassword());
  res.json({
    initialized: Boolean(record && record.initialized),
    hasDefaultPasswordEnv
  });
});

app.post('/api/admin-auth/bootstrap', async (req, res) => {
  try {
    if (getConfiguredDefaultSuperAdminPassword()) {
      return res.status(403).json({
        error: 'A default installation password is configured. Sign in with the default password first.'
      });
    }

    const existing = getSuperAdminAuthRecord();
    if (existing && existing.initialized) {
      return res.status(409).json({
        error: 'Super Admin password has already been initialized. Sign in with your username and password.'
      });
    }

    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!username || username.length > 64) {
      return res.status(400).json({ error: 'Enter a valid Super Admin username (1-64 characters).' });
    }
    if (password.length < 8 || password.length > 256) {
      return res.status(400).json({ error: 'Super Admin password must be between 8 and 256 characters.' });
    }

    const { hash, salt } = await hashPasswordScrypt(password);
    const saved = bootstrapSuperAdminAuth(username, hash, salt);
    const token = issueAdminToken(saved.username, 'full');

    return res.json({
      token,
      username: saved.username,
      passwordChangedAt: saved.passwordChangedAt,
      initialized: true
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'ALREADY_INITIALIZED') {
      return res.status(409).json({ error: 'Super Admin is already initialized.' });
    }
    console.error('Failed to bootstrap Super Admin credentials:', err);
    return res.status(500).json({ error: 'Failed to initialize Super Admin credentials.' });
  }
});

app.post('/api/admin-auth/login-default', (req, res) => {
  const existing = getSuperAdminAuthRecord();
  if (existing && existing.initialized) {
    return res.status(409).json({
      error: 'Installation is already complete. Sign in with your updated Super Admin password.'
    });
  }

  const expectedPassword = getConfiguredDefaultSuperAdminPassword();
  if (!expectedPassword) {
    return res.status(400).json({
      error: 'No SUPER_ADMIN_DEFAULT_PASSWORD secret is configured. Use First-Run Setup instead.'
    });
  }

  const rateKey = `default:${req.ip || 'unknown'}`;
  const rate = checkRateLimit(rateKey);
  if (rate.blocked) {
    res.setHeader('Retry-After', String(rate.retryAfterSeconds));
    return res.status(429).json({
      error: `Too many failed login attempts. Wait ${rate.retryAfterSeconds}s before retrying.`
    });
  }

  const submittedUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
  const submittedPassword = typeof req.body?.password === 'string' ? req.body.password : '';
  const expectedUsername = getConfiguredDefaultSuperAdminUsername();

  if (
    !timingSafeCompareText(submittedUsername, expectedUsername) ||
    !timingSafeCompareText(submittedPassword, expectedPassword)
  ) {
    const locked = recordAuthFailure(rateKey);
    if (locked) {
      return res.status(429).json({ error: 'Too many failed login attempts. Locked for 15 minutes.' });
    }
    return res.status(401).json({ error: 'Invalid Super Admin username or default password.' });
  }

  adminAuthAttempts.delete(rateKey);
  const setupToken = issueAdminToken(expectedUsername, 'setup');
  return res.json({
    token: setupToken,
    username: expectedUsername,
    mustChangePassword: true,
    initialized: false
  });
});

app.post('/api/admin-auth/set-initial-password', requireAdminSession(['setup', 'full']), async (req, res) => {
  const existing = getSuperAdminAuthRecord();
  if (existing && existing.initialized) {
    return res.status(409).json({ error: 'Super Admin password is already set. Use change-password instead.' });
  }

  const session = (req as express.Request & { adminSession?: AdminSessionInfo }).adminSession!;
  const username =
    typeof req.body?.username === 'string' && req.body.username.trim()
      ? req.body.username.trim().slice(0, 64)
      : session.username;
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

  if (newPassword.length < 8 || newPassword.length > 256) {
    return res.status(400).json({ error: 'New Super Admin password must be between 8 and 256 characters.' });
  }

  const defaultPwd = getConfiguredDefaultSuperAdminPassword();
  if (defaultPwd && timingSafeCompareText(newPassword, defaultPwd)) {
    return res.status(400).json({ error: 'You must choose a new password different from the default installation password.' });
  }

  const { hash, salt } = await hashPasswordScrypt(newPassword);
  const saved = saveSuperAdminAuth(username, hash, salt);

  activeAdminSessions.delete(session.jti);
  const fullToken = issueAdminToken(saved.username, 'full');

  return res.json({
    token: fullToken,
    username: saved.username,
    passwordChangedAt: saved.passwordChangedAt,
    initialized: true
  });
});

app.post('/api/admin-auth/login', async (req, res) => {
  const record = getSuperAdminAuthRecord();
  if (!record || !record.initialized) {
    return res.status(400).json({
      error: 'Super Admin setup is not completed yet. Complete installation setup first.'
    });
  }

  const rateKey = `login:${req.ip || 'unknown'}`;
  const rate = checkRateLimit(rateKey);
  if (rate.blocked) {
    res.setHeader('Retry-After', String(rate.retryAfterSeconds));
    return res.status(429).json({
      error: `Too many failed login attempts. Wait ${rate.retryAfterSeconds}s before retrying.`
    });
  }

  const submittedUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
  const submittedPassword = typeof req.body?.password === 'string' ? req.body.password : '';

  const userOk = timingSafeCompareText(submittedUsername, record.username);
  const pwdOk = await verifyPasswordScrypt(submittedPassword, record.passwordHash, record.passwordSalt);

  if (!userOk || !pwdOk) {
    const locked = recordAuthFailure(rateKey);
    if (locked) {
      return res.status(429).json({ error: 'Too many failed login attempts. Locked for 15 minutes.' });
    }
    return res.status(401).json({ error: 'Invalid Super Admin username or password.' });
  }

  adminAuthAttempts.delete(rateKey);
  const token = issueAdminToken(record.username, 'full');
  return res.json({
    token,
    username: record.username,
    passwordChangedAt: record.passwordChangedAt,
    initialized: true
  });
});

app.get('/api/admin-auth/me', requireAdminSession(['full']), (req, res) => {
  const record = getSuperAdminAuthRecord();
  if (!record || !record.initialized) {
    return res.status(401).json({ error: 'Super Admin is not initialized.' });
  }
  return res.json({
    username: record.username,
    passwordChangedAt: record.passwordChangedAt,
    initialized: true
  });
});

app.post('/api/admin-auth/change-password', requireAdminSession(['full']), async (req, res) => {
  const record = getSuperAdminAuthRecord();
  if (!record || !record.initialized) {
    return res.status(400).json({ error: 'Super Admin is not initialized.' });
  }

  const session = (req as express.Request & { adminSession?: AdminSessionInfo }).adminSession!;
  const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  const nextUsername =
    typeof req.body?.username === 'string' && req.body.username.trim()
      ? req.body.username.trim().slice(0, 64)
      : record.username;

  if (newPassword.length < 8 || newPassword.length > 256) {
    return res.status(400).json({ error: 'New password must be between 8 and 256 characters.' });
  }

  const validCurrent = await verifyPasswordScrypt(currentPassword, record.passwordHash, record.passwordSalt);
  if (!validCurrent) {
    return res.status(401).json({ error: 'Current Super Admin password is incorrect.' });
  }

  const { hash, salt } = await hashPasswordScrypt(newPassword);
  const updated = saveSuperAdminAuth(nextUsername, hash, salt);

  // Rotate session tokens
  activeAdminSessions.clear();
  const token = issueAdminToken(updated.username, 'full');

  return res.json({
    success: true,
    token,
    username: updated.username,
    passwordChangedAt: updated.passwordChangedAt
  });
});

app.post('/api/admin-auth/logout', requireAdminSession(['setup', 'full']), (req, res) => {
  const session = (req as express.Request & { adminSession?: AdminSessionInfo }).adminSession;
  if (session) {
    activeAdminSessions.delete(session.jti);
  }
  return res.json({ success: true });
});

app.post('/api/admin-auth/reset-installation', requireAdminSession(['full']), (req, res) => {
  const clearAllowlist = Boolean(req.body?.clearAllowlist);
  resetSuperAdminAuth(clearAllowlist);
  if (clearAllowlist) {
    clearAllowlistRestCache();
  }
  activeAdminSessions.clear();
  return res.json({ success: true });
});

// --- Super Admin User Registration / Allowlist CRUD (/admin) ---
app.get('/api/super-admin/allowed-users', requireAdminSession(['full']), (_req, res) => {
  try {
    res.json({ users: getAllowedUsersSqlite() });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load allowed users.' });
  }
});

app.post('/api/super-admin/allowed-users', requireAdminSession(['full']), (req, res) => {
  const session = (req as express.Request & { adminSession?: AdminSessionInfo }).adminSession!;
  const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!rawEmail || rawEmail.length < 3 || rawEmail.length > 320 || !EMAIL_REGEX.test(rawEmail)) {
    return res.status(400).json({ error: 'Enter a valid email address.' });
  }
  const role = req.body?.role === 'super_admin' ? 'super_admin' : 'user';
  const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 500) : undefined;

  try {
    const saved = upsertAllowedUserSqlite({
      email: rawEmail,
      role,
      enabled: true,
      notes,
      addedBy: session.username
    });
    clearAllowlistRestCache();
    return res.json({ user: saved });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to register allowed user.' });
  }
});

app.patch('/api/super-admin/allowed-users/:email', requireAdminSession(['full']), (req, res) => {
  const email = decodeURIComponent(req.params.email || '').trim().toLowerCase();
  if (!email || !EMAIL_REGEX.test(email)) {
    return res.status(400).json({ error: 'Invalid email address.' });
  }
  if (typeof req.body?.enabled !== 'boolean') {
    return res.status(400).json({ error: 'Boolean enabled field is required.' });
  }

  try {
    const updated = toggleAllowedUserSqlite(email, req.body.enabled);
    if (!updated) {
      return res.status(404).json({ error: 'User not found in allowlist.' });
    }
    clearAllowlistRestCache();
    return res.json({ user: updated });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to update allowed user.' });
  }
});

app.delete('/api/super-admin/allowed-users/:email', requireAdminSession(['full']), (req, res) => {
  const email = decodeURIComponent(req.params.email || '').trim().toLowerCase();
  if (!email || !EMAIL_REGEX.test(email)) {
    return res.status(400).json({ error: 'Invalid email address.' });
  }

  try {
    deleteAllowedUserSqlite(email);
    clearAllowlistRestCache();
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to remove allowed user.' });
  }
});

app.post('/api/super-admin/sync-allowlist', requireAdminSession(['full']), (req, res) => {
  const rawEntries: unknown[] = Array.isArray(req.body?.entries) ? req.body.entries : [];
  const sanitized: Array<{ email: string; enabled: boolean; role: 'super_admin' | 'user' }> = rawEntries
    .filter((item: unknown): item is { email: string; enabled?: unknown; role?: unknown } => {
      return Boolean(item && typeof item === 'object' && typeof (item as { email?: unknown }).email === 'string');
    })
    .map((item: { email: string; enabled?: unknown; role?: unknown }) => ({
      email: item.email.trim().toLowerCase(),
      enabled: Boolean(item.enabled),
      role: (item.role === 'super_admin' ? 'super_admin' : 'user') as 'super_admin' | 'user'
    }));

  syncAllowedUsersSqlite(sanitized);
  clearAllowlistRestCache();
  return res.json({ success: true, count: sanitized.length });
});

app.post('/api/super-admin/reset-installation', requireAdminSession(['full']), (req, res) => {
  const clearAllowlist = Boolean(req.body?.clearAllowlist);
  resetSuperAdminAuth(clearAllowlist);
  if (clearAllowlist) {
    clearAllowedUsersSqlite();
    clearAllowlistRestCache();
  }
  activeAdminSessions.clear();
  return res.json({ success: true });
});

// --- Super Admin Mobile App Mapping & Pairing Endpoints (/admin) ---
const MOBILE_PLATFORMS = new Set<MobileClientPlatform>([
  'ios',
  'android',
  'flutter',
  'react-native',
  'other'
]);
const FIREBASE_UID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

function readPublicFirebaseClientConfig(): MobileFirebaseClientConfig | null {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<MobileFirebaseClientConfig>;
    if (!parsed.projectId) return null;
    return {
      projectId: parsed.projectId,
      firestoreDatabaseId: parsed.firestoreDatabaseId || '(default)',
      authDomain: parsed.authDomain || '',
      storageBucket: parsed.storageBucket || '',
      appId: parsed.appId || '',
      apiKey: parsed.apiKey || '',
      messagingSenderId: parsed.messagingSenderId || '',
      oAuthClientId: parsed.oAuthClientId || ''
    };
  } catch {
    return null;
  }
}

app.get('/api/super-admin/mobile-clients', requireAdminSession(['full']), (_req, res) => {
  try {
    res.json({
      clients: getMobileClientsSqlite(),
      registeredUsers: getAllowedUsersSqlite(),
      firebaseConfig: readPublicFirebaseClientConfig()
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load mobile app mappings.' });
  }
});

app.post('/api/super-admin/mobile-clients', requireAdminSession(['full']), (req, res) => {
  const session = (req as express.Request & { adminSession?: AdminSessionInfo }).adminSession!;
  const label = typeof req.body?.label === 'string' ? req.body.label.trim() : '';
  const platformRaw = typeof req.body?.platform === 'string' ? req.body.platform.trim() : 'flutter';
  const userEmail = typeof req.body?.userEmail === 'string' ? req.body.userEmail.trim().toLowerCase() : '';
  const bundleId = typeof req.body?.bundleId === 'string' ? req.body.bundleId.trim() : undefined;
  const firebaseUid = typeof req.body?.firebaseUid === 'string' ? req.body.firebaseUid.trim() : undefined;
  const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() : undefined;
  const autoAllowUser = Boolean(req.body?.autoAllowUser);

  if (!label || label.length > 100) {
    return res.status(400).json({ error: 'Enter a mobile app/device label (1-100 characters).' });
  }
  if (!MOBILE_PLATFORMS.has(platformRaw as MobileClientPlatform)) {
    return res.status(400).json({ error: 'Invalid mobile platform selected.' });
  }
  if (!userEmail || userEmail.length < 3 || userEmail.length > 320 || !EMAIL_REGEX.test(userEmail)) {
    return res.status(400).json({ error: 'Enter a valid Google email address to map this mobile client to.' });
  }
  if (firebaseUid && !FIREBASE_UID_REGEX.test(firebaseUid)) {
    return res.status(400).json({ error: 'Invalid Firebase UID format.' });
  }
  if (bundleId && bundleId.length > 200) {
    return res.status(400).json({ error: 'Bundle / Package ID must be 200 characters or fewer.' });
  }

  try {
    const existingUsers = getAllowedUsersSqlite();
    const isRegistered = existingUsers.some(u => u.email === userEmail);
    if (!isRegistered) {
      if (!autoAllowUser) {
        return res.status(400).json({
          error: 'Account email is not registered on the allowlist yet. Register it first or enable auto-register.'
        });
      }
      upsertAllowedUserSqlite({
        email: userEmail,
        role: 'user',
        enabled: true,
        notes: `Mapped via Mobile Connect (${label})`,
        addedBy: session.username,
        firebaseUid
      });
      clearAllowlistRestCache();
    } else if (firebaseUid) {
      upsertAllowedUserSqlite({
        email: userEmail,
        firebaseUid,
        addedBy: session.username
      });
    }

    const created = createMobileClientSqlite({
      label,
      platform: platformRaw as MobileClientPlatform,
      bundleId,
      userEmail,
      firebaseUid,
      notes,
      createdBy: session.username
    });

    return res.json({
      client: created.client,
      apiKey: created.apiKey
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to create mobile client mapping.' });
  }
});

app.patch('/api/super-admin/mobile-clients/:id', requireAdminSession(['full']), (req, res) => {
  const id = (req.params.id || '').trim();
  if (!id || id.length > 128) {
    return res.status(400).json({ error: 'Invalid mobile client ID.' });
  }

  const patch: {
    enabled?: boolean;
    label?: string;
    platform?: MobileClientPlatform;
    bundleId?: string;
    userEmail?: string;
    firebaseUid?: string;
    notes?: string;
  } = {};

  if (req.body?.enabled !== undefined) {
    if (typeof req.body.enabled !== 'boolean') {
      return res.status(400).json({ error: 'enabled must be a boolean.' });
    }
    patch.enabled = req.body.enabled;
  }
  if (typeof req.body?.label === 'string') {
    const lbl = req.body.label.trim();
    if (!lbl || lbl.length > 100) {
      return res.status(400).json({ error: 'Label must be 1-100 characters.' });
    }
    patch.label = lbl;
  }
  if (typeof req.body?.platform === 'string') {
    if (!MOBILE_PLATFORMS.has(req.body.platform as MobileClientPlatform)) {
      return res.status(400).json({ error: 'Invalid mobile platform.' });
    }
    patch.platform = req.body.platform as MobileClientPlatform;
  }
  if (typeof req.body?.bundleId === 'string') {
    patch.bundleId = req.body.bundleId.trim().slice(0, 200);
  }
  if (typeof req.body?.userEmail === 'string') {
    const email = req.body.userEmail.trim().toLowerCase();
    if (!EMAIL_REGEX.test(email)) {
      return res.status(400).json({ error: 'Invalid mapped account email.' });
    }
    patch.userEmail = email;
  }
  if (typeof req.body?.firebaseUid === 'string') {
    const uid = req.body.firebaseUid.trim();
    if (uid && !FIREBASE_UID_REGEX.test(uid)) {
      return res.status(400).json({ error: 'Invalid Firebase UID format.' });
    }
    patch.firebaseUid = uid;
  }
  if (typeof req.body?.notes === 'string') {
    patch.notes = req.body.notes.trim().slice(0, 500);
  }

  try {
    const updated = updateMobileClientSqlite(id, patch);
    if (!updated) {
      return res.status(404).json({ error: 'Mobile client mapping not found.' });
    }
    return res.json({ client: updated });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to update mobile client.' });
  }
});

app.post('/api/super-admin/mobile-clients/:id/rotate-key', requireAdminSession(['full']), (req, res) => {
  const id = (req.params.id || '').trim();
  if (!id || id.length > 128) {
    return res.status(400).json({ error: 'Invalid mobile client ID.' });
  }
  try {
    const rotated = rotateMobileClientKeySqlite(id);
    if (!rotated) {
      return res.status(404).json({ error: 'Mobile client mapping not found.' });
    }
    return res.json({ client: rotated.client, apiKey: rotated.apiKey });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to rotate mobile pairing key.' });
  }
});

app.delete('/api/super-admin/mobile-clients/:id', requireAdminSession(['full']), (req, res) => {
  const id = (req.params.id || '').trim();
  if (!id || id.length > 128) {
    return res.status(400).json({ error: 'Invalid mobile client ID.' });
  }
  try {
    const deleted = deleteMobileClientSqlite(id);
    if (!deleted) {
      return res.status(404).json({ error: 'Mobile client mapping not found.' });
    }
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to delete mobile client mapping.' });
  }
});

// --- Mobile App Runtime Endpoints (/api/mobile/v1/*) ---
// Open-source self-hosted BYO-instance API:
// Authenticate with pairing key alone via `X-Mobile-Client-Key` or `Authorization: Bearer tc_mob_...`.
// No Firebase SDK or google-services.json is required inside the universal mobile binary.
const MOBILE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

interface MobileCollectionAdapter {
  list: () => Array<Record<string, any>>;
  save: (payload: Record<string, any>) => Record<string, any>;
  remove: (id: string) => void;
}

const MOBILE_COLLECTION_ADAPTERS: Record<string, MobileCollectionAdapter> = {
  tags: {
    list: () => getTags() as unknown as Array<Record<string, any>>,
    save: p => saveTag(p as any) as unknown as Record<string, any>,
    remove: id => deleteTag(id)
  },
  events: {
    list: () => getEvents() as unknown as Array<Record<string, any>>,
    save: p => saveEvent(p as any) as unknown as Record<string, any>,
    remove: id => deleteEvent(id)
  },
  prompts: {
    list: () => getPrompts() as unknown as Array<Record<string, any>>,
    save: p => savePrompt(p as any) as unknown as Record<string, any>,
    remove: id => deletePrompt(id)
  },
  tasks: {
    list: () => getTasks() as unknown as Array<Record<string, any>>,
    save: p => saveTask(p as any) as unknown as Record<string, any>,
    remove: id => deleteTask(id)
  },
  todos: {
    list: () => getTodos() as unknown as Array<Record<string, any>>,
    save: p => saveTodo(p as any) as unknown as Record<string, any>,
    remove: id => deleteTodo(id)
  },
  notes: {
    list: () => getNotes() as unknown as Array<Record<string, any>>,
    save: p => saveNote(p as any) as unknown as Record<string, any>,
    remove: id => deleteNote(id)
  },
  birthdays: {
    list: () => getBirthdays() as unknown as Array<Record<string, any>>,
    save: p => saveBirthday(p as any) as unknown as Record<string, any>,
    remove: id => deleteBirthday(id)
  },
  contacts: {
    list: () => getContacts() as unknown as Array<Record<string, any>>,
    save: p => saveContact(p as any) as unknown as Record<string, any>,
    remove: id => deleteContact(id)
  },
  subscriptions: {
    list: () => getSubscriptions() as unknown as Array<Record<string, any>>,
    save: p => saveSubscription(p as any) as unknown as Record<string, any>,
    remove: id => deleteSubscription(id)
  },
  projects: {
    list: () => getProjects() as unknown as Array<Record<string, any>>,
    save: p => saveProject(p as any) as unknown as Record<string, any>,
    remove: id => deleteProject(id)
  },
  workChunks: {
    list: () => getWorkChunks() as unknown as Array<Record<string, any>>,
    save: p => saveWorkChunk(p as any) as unknown as Record<string, any>,
    remove: id => deleteWorkChunk(id)
  },
  projectTasks: {
    list: () => getProjectTasks() as unknown as Array<Record<string, any>>,
    save: p => saveProjectTask(p as any) as unknown as Record<string, any>,
    remove: id => deleteProjectTask(id)
  },
  monthlyGoals: {
    list: () => getMonthlyGoals() as unknown as Array<Record<string, any>>,
    save: p => saveMonthlyGoal(p as any) as unknown as Record<string, any>,
    remove: id => deleteMonthlyGoal(id)
  },
  ratingScales: {
    list: () => getRatingScales() as unknown as Array<Record<string, any>>,
    save: p => saveRatingScale(p as any) as unknown as Record<string, any>,
    remove: id => deleteRatingScale(id)
  },
  goalDefinitions: {
    list: () => getGoalDefinitions() as unknown as Array<Record<string, any>>,
    save: p => saveGoalDefinition(p as any) as unknown as Record<string, any>,
    remove: id => deleteGoalDefinition(id)
  },
  timers: {
    list: () => getTimers() as unknown as Array<Record<string, any>>,
    save: p => saveTimer(p as any) as unknown as Record<string, any>,
    remove: id => deleteTimer(id)
  },
  archive: {
    list: () => getArchivedItems() as unknown as Array<Record<string, any>>,
    save: p => saveArchivedItem(p as any) as unknown as Record<string, any>,
    remove: id => deleteArchivedItem(id)
  }
};

const ALLOWED_MOBILE_COLLECTIONS = new Set(Object.keys(MOBILE_COLLECTION_ADAPTERS));

function extractMobileClientKey(req: express.Request): string {
  const headerKey = (req.header('x-mobile-client-key') || '').trim();
  if (headerKey) return headerKey;

  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (token.startsWith('tc_mob_')) return token;
  }
  return '';
}

function hasMobileClientKeyHeader(req: express.Request): boolean {
  return Boolean(extractMobileClientKey(req));
}

function extractOptionalFirebaseBearer(req: express.Request): string {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return '';
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || token.startsWith('tc_mob_')) return '';
  return token;
}

function authenticateMobileClientHeader(
  req: express.Request,
  res: express.Response
): SqliteMobileClientRecord | null {
  const rateKey = `mobile:${req.ip || 'unknown'}`;
  const rate = checkRateLimit(rateKey);
  if (rate.blocked) {
    res.setHeader('Retry-After', String(rate.retryAfterSeconds));
    res.status(429).json({
      error: `Too many invalid pairing key attempts. Wait ${rate.retryAfterSeconds}s before retrying.`
    });
    return null;
  }

  const rawKey = extractMobileClientKey(req);
  if (!rawKey) {
    res.status(401).json({
      error: 'Missing pairing key. Provide X-Mobile-Client-Key or Authorization: Bearer <pairing_key>.'
    });
    return null;
  }

  const client = verifyMobileClientKeySqlite(rawKey);
  if (!client) {
    const locked = recordAuthFailure(rateKey);
    if (locked) {
      res.status(429).json({ error: 'Too many invalid pairing key attempts. Locked for 15 minutes.' });
      return null;
    }
    res.status(401).json({ error: 'Invalid mobile client pairing key.' });
    return null;
  }

  adminAuthAttempts.delete(rateKey);

  if (!client.enabled) {
    res.status(403).json({ error: 'This mobile client mapping has been suspended by the administrator.' });
    return null;
  }
  const allowedList = getAllowedUsersSqlite();
  const mappedUser = allowedList.find(u => u.email === client.userEmail);
  if (mappedUser && !mappedUser.enabled) {
    res.status(403).json({ error: 'The mapped user account is currently suspended.' });
    return null;
  }
  return client;
}

function requireMobileClientAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  const client = authenticateMobileClientHeader(req, res);
  if (!client) return;
  (req as express.Request & { mobileClient?: SqliteMobileClientRecord }).mobileClient = client;
  next();
}

function isPlainObject(val: unknown): val is Record<string, any> {
  return Boolean(val && typeof val === 'object' && !Array.isArray(val));
}

function getItemTimestamp(item: Record<string, any>): string {
  const candidate = item.updatedAt || item.createdAt || '';
  return typeof candidate === 'string' ? candidate : '';
}

function decodeFirestoreValue(val: any): unknown {
  if (!val || typeof val !== 'object') return null;
  if ('stringValue' in val) return String(val.stringValue);
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('timestampValue' in val) return String(val.timestampValue);
  if ('nullValue' in val) return null;
  if ('arrayValue' in val) {
    const values = Array.isArray(val.arrayValue?.values) ? val.arrayValue.values : [];
    return values.map((item: unknown) => decodeFirestoreValue(item));
  }
  if ('mapValue' in val) {
    const fields = val.mapValue?.fields && typeof val.mapValue.fields === 'object' ? val.mapValue.fields : {};
    const obj: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(fields)) {
      obj[k] = decodeFirestoreValue(v);
    }
    return obj;
  }
  return null;
}

function buildPublicMobileApiMetadata(client: SqliteMobileClientRecord) {
  const firebaseConfig = readPublicFirebaseClientConfig();
  return {
    protocolVersion: 1,
    authMode: 'pairing-key' as const,
    dataMode: 'instance-api' as const,
    serverTime: new Date().toISOString(),
    client: {
      id: client.id,
      label: client.label,
      platform: client.platform,
      bundleId: client.bundleId || null,
      enabled: client.enabled
    },
    mappedAccount: {
      email: client.userEmail,
      firebaseUid: client.firebaseUid || null
    },
    capabilities: {
      crud: true,
      deltaSync: true,
      aiScheduleChat: Boolean(cleanEnvValue(process.env.GEMINI_API_KEY)),
      promptTest: Boolean(cleanEnvValue(process.env.GEMINI_API_KEY)),
      timers: true,
      firestoreOptional: Boolean(firebaseConfig)
    },
    collections: Array.from(ALLOWED_MOBILE_COLLECTIONS),
    firebase: firebaseConfig
      ? {
          ...firebaseConfig,
          collectionRoot: client.firebaseUid ? `users/${client.firebaseUid}` : 'users/{firebaseUid}'
        }
      : null,
    endpoints: {
      bootstrap: '/api/mobile/v1/bootstrap',
      me: '/api/mobile/v1/me',
      sync: '/api/mobile/v1/sync',
      collections: '/api/mobile/v1/collections/{collection}',
      collectionItem: '/api/mobile/v1/collections/{collection}/{id}',
      aiScheduleChat: '/api/ai/schedule-chat',
      promptTest: '/api/prompt/test'
    },
    authRequirements: {
      firebaseTokenRequired: false,
      acceptedHeaders: [
        'X-Mobile-Client-Key: <pairing_key>',
        'Authorization: Bearer <pairing_key>'
      ],
      optionalFirestoreMode: 'Append ?source=firestore and send Authorization: Bearer <firebase_google_id_token> to read Firestore directly.'
    }
  };
}

app.get('/api/mobile/v1/bootstrap', (req, res) => {
  const client = authenticateMobileClientHeader(req, res);
  if (!client) return;
  return res.json(buildPublicMobileApiMetadata(client));
});

app.get('/api/mobile/v1/me', (req, res) => {
  const client = authenticateMobileClientHeader(req, res);
  if (!client) return;

  const optionalFirebaseToken = extractOptionalFirebaseBearer(req);
  if (optionalFirebaseToken) {
    return requireGoogleFirebaseAuth(req, res, () => {
      const reqExt = req as express.Request & { firebaseUser?: VerifiedFirebaseToken };
      const emailLower = (reqExt.firebaseUser?.email || '').trim().toLowerCase();
      const uid = (reqExt.firebaseUser?.uid || '').trim();
      if (!emailLower || emailLower !== client.userEmail.toLowerCase()) {
        return res.status(403).json({
          error: `Account mismatch: this pairing key is mapped to ${client.userEmail}, not ${emailLower || 'unknown'}.`
        });
      }
      if (uid) {
        try {
          recordUserFirebaseUidSqlite(emailLower, uid);
        } catch {}
      }
      return res.json({
        authMode: 'pairing-key+firebase',
        dataMode: 'instance-api',
        serverTime: new Date().toISOString(),
        client: {
          id: client.id,
          label: client.label,
          platform: client.platform,
          bundleId: client.bundleId || null
        },
        account: {
          uid,
          email: emailLower,
          name: reqExt.firebaseUser?.name || null,
          allowed: true
        }
      });
    });
  }

  return res.json({
    authMode: 'pairing-key',
    dataMode: 'instance-api',
    serverTime: new Date().toISOString(),
    client: {
      id: client.id,
      label: client.label,
      platform: client.platform,
      bundleId: client.bundleId || null
    },
    account: {
      uid: client.firebaseUid || null,
      email: client.userEmail,
      allowed: true
    }
  });
});

// Delta Sync across all (or selected) instance collections + deletion tombstones
app.get('/api/mobile/v1/sync', (req, res) => {
  const client = authenticateMobileClientHeader(req, res);
  if (!client) return;

  const sinceRaw = typeof req.query.since === 'string' ? req.query.since.trim() : '';
  const sinceIso = sinceRaw && !Number.isNaN(Date.parse(sinceRaw)) ? sinceRaw : undefined;

  const requestedCollections =
    typeof req.query.collections === 'string' && req.query.collections.trim()
      ? req.query.collections
          .split(',')
          .map(s => s.trim())
          .filter(Boolean)
      : Array.from(ALLOWED_MOBILE_COLLECTIONS);

  const invalidCollections = requestedCollections.filter(c => !ALLOWED_MOBILE_COLLECTIONS.has(c));
  if (invalidCollections.length > 0) {
    return res.status(400).json({
      error: `Unsupported collection(s): ${invalidCollections.join(', ')}`,
      allowedCollections: Array.from(ALLOWED_MOBILE_COLLECTIONS)
    });
  }

  try {
    const serverTime = new Date().toISOString();
    const data: Record<string, Array<Record<string, any>>> = {};
    const counts: Record<string, number> = {};

    for (const col of requestedCollections) {
      const adapter = MOBILE_COLLECTION_ADAPTERS[col];
      let items = adapter.list();
      if (sinceIso) {
        const sinceMs = Date.parse(sinceIso);
        items = items.filter(item => {
          const ts = getItemTimestamp(item);
          return !ts || Date.parse(ts) > sinceMs;
        });
      }
      data[col] = items;
      counts[col] = items.length;
    }

    const deletions = getMobileDeletionsSince(sinceIso).filter(d =>
      requestedCollections.includes(d.collection)
    );

    return res.json({
      serverTime,
      since: sinceIso || null,
      source: 'instance',
      counts,
      data,
      deletions
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to build sync payload.' });
  }
});

// List collection items (Key-only instance API by default; optional ?source=firestore with Firebase ID token)
app.get('/api/mobile/v1/collections/:collection', async (req, res) => {
  const client = authenticateMobileClientHeader(req, res);
  if (!client) return;

  const collectionName = (req.params.collection || '').trim();
  if (!ALLOWED_MOBILE_COLLECTIONS.has(collectionName)) {
    return res.status(400).json({
      error: 'Unsupported collection.',
      allowedCollections: Array.from(ALLOWED_MOBILE_COLLECTIONS)
    });
  }

  const rawLimit = Number(req.query.limit ?? 200);
  const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(1, Math.floor(rawLimit)), 500) : 200;
  const sourceParam = typeof req.query.source === 'string' ? req.query.source.trim().toLowerCase() : 'instance';

  // Optional Firestore passthrough if explicitly requested alongside a Firebase Google ID token
  if (sourceParam === 'firestore') {
    const firebaseToken = extractOptionalFirebaseBearer(req);
    if (!firebaseToken) {
      return res.status(401).json({
        error: 'Firebase Google ID token is required when requesting ?source=firestore.'
      });
    }
    return requireGoogleFirebaseAuth(req, res, async () => {
      const reqExt = req as express.Request & { firebaseUser?: VerifiedFirebaseToken; firebaseIdToken?: string };
      const emailLower = (reqExt.firebaseUser?.email || '').trim().toLowerCase();
      const uid = (reqExt.firebaseUser?.uid || '').trim();
      const idToken = reqExt.firebaseIdToken || '';

      if (!emailLower || !uid || !idToken) {
        return res.status(401).json({ error: 'Firebase Google ID token is required.' });
      }
      if (emailLower !== client.userEmail.toLowerCase()) {
        return res.status(403).json({
          error: `Account mismatch: this mobile client key is mapped to ${client.userEmail}.`
        });
      }

      const firebaseConfig = readPublicFirebaseClientConfig();
      if (!firebaseConfig) {
        return res.status(500).json({ error: 'Firebase configuration is unavailable.' });
      }

      try {
        recordUserFirebaseUidSqlite(emailLower, uid);
      } catch {}

      const queryUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        firebaseConfig.projectId
      )}/databases/${encodeURIComponent(
        firebaseConfig.firestoreDatabaseId
      )}/documents/users/${encodeURIComponent(uid)}:runQuery`;

      try {
        const fsRes = await fetch(queryUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`
          },
          body: JSON.stringify({
            structuredQuery: {
              from: [{ collectionId: collectionName }],
              where: {
                fieldFilter: {
                  field: { fieldPath: 'ownerId' },
                  op: 'EQUAL',
                  value: { stringValue: uid }
                }
              },
              limit
            }
          })
        });

        if (!fsRes.ok) {
          const errBody = await fsRes.text().catch(() => '');
          return res.status(fsRes.status).json({
            error: `Firestore query failed (${fsRes.status}).`,
            detail: errBody.slice(0, 300)
          });
        }

        const rows = (await fsRes.json()) as Array<{
          document?: { name?: string; fields?: Record<string, unknown> };
        }>;

        const items = rows
          .filter(r => r.document && r.document.fields)
          .map(r => {
            const docName = r.document!.name || '';
            const docId = docName.split('/').pop() || '';
            const decoded: Record<string, unknown> = { id: docId };
            for (const [k, v] of Object.entries(r.document!.fields || {})) {
              decoded[k] = decodeFirestoreValue(v);
            }
            return decoded;
          });

        return res.json({
          collection: collectionName,
          source: 'firestore',
          uid,
          email: emailLower,
          serverTime: new Date().toISOString(),
          count: items.length,
          items
        });
      } catch (err: any) {
        return res.status(500).json({ error: err.message || 'Failed to query Firestore collection.' });
      }
    });
  }

  // Default open-source self-hosted mode: key-only read from instance database
  try {
    const adapter = MOBILE_COLLECTION_ADAPTERS[collectionName];
    const updatedSinceRaw = typeof req.query.updatedSince === 'string' ? req.query.updatedSince.trim() : '';
    const updatedSinceIso =
      updatedSinceRaw && !Number.isNaN(Date.parse(updatedSinceRaw)) ? updatedSinceRaw : undefined;

    let items = adapter.list();
    if (updatedSinceIso) {
      const sinceMs = Date.parse(updatedSinceIso);
      items = items.filter(item => {
        const ts = getItemTimestamp(item);
        return !ts || Date.parse(ts) > sinceMs;
      });
    }

    const totalMatching = items.length;
    const sliced = items.slice(0, limit);
    const deletions = updatedSinceIso
      ? getMobileDeletionsSince(updatedSinceIso, collectionName)
      : undefined;

    return res.json({
      collection: collectionName,
      source: 'instance',
      accountEmail: client.userEmail,
      serverTime: new Date().toISOString(),
      count: sliced.length,
      total: totalMatching,
      items: sliced,
      ...(deletions ? { deletions } : {})
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to load collection items.' });
  }
});

// Get single collection item
app.get('/api/mobile/v1/collections/:collection/:id', (req, res) => {
  const client = authenticateMobileClientHeader(req, res);
  if (!client) return;

  const collectionName = (req.params.collection || '').trim();
  const itemId = (req.params.id || '').trim();
  if (!ALLOWED_MOBILE_COLLECTIONS.has(collectionName)) {
    return res.status(400).json({ error: 'Unsupported collection.' });
  }
  if (!MOBILE_ID_REGEX.test(itemId)) {
    return res.status(400).json({ error: 'Invalid item ID format.' });
  }

  try {
    const found = MOBILE_COLLECTION_ADAPTERS[collectionName].list().find(item => item.id === itemId);
    if (!found) {
      return res.status(404).json({ error: 'Item not found.' });
    }
    return res.json({
      collection: collectionName,
      source: 'instance',
      serverTime: new Date().toISOString(),
      item: found
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to load item.' });
  }
});

// Create / upsert collection item
app.post('/api/mobile/v1/collections/:collection', (req, res) => {
  const client = authenticateMobileClientHeader(req, res);
  if (!client) return;

  const collectionName = (req.params.collection || '').trim();
  if (!ALLOWED_MOBILE_COLLECTIONS.has(collectionName)) {
    return res.status(400).json({
      error: 'Unsupported collection.',
      allowedCollections: Array.from(ALLOWED_MOBILE_COLLECTIONS)
    });
  }
  if (!isPlainObject(req.body)) {
    return res.status(400).json({ error: 'Request body must be a JSON object.' });
  }

  const rawId = typeof req.body.id === 'string' ? req.body.id.trim() : '';
  if (rawId && !MOBILE_ID_REGEX.test(rawId)) {
    return res.status(400).json({ error: 'Invalid item ID format (letters, numbers, _ and - only).' });
  }

  const now = new Date().toISOString();
  const generatedId =
    rawId || `${collectionName.slice(0, 3).toLowerCase()}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;

  try {
    const payload: Record<string, any> = {
      ...req.body,
      id: generatedId,
      createdAt: typeof req.body.createdAt === 'string' && req.body.createdAt ? req.body.createdAt : now,
      updatedAt: now
    };
    const saved = MOBILE_COLLECTION_ADAPTERS[collectionName].save(payload);
    return res.status(201).json({
      collection: collectionName,
      source: 'instance',
      serverTime: now,
      item: saved
    });
  } catch (err: any) {
    return res.status(400).json({ error: err.message || 'Failed to save item.' });
  }
});

// Update existing item (PATCH merges partial fields; PUT replaces/upserts)
const handleMobileUpdateItem = (isPatch: boolean) => (req: express.Request, res: express.Response) => {
  const client = authenticateMobileClientHeader(req, res);
  if (!client) return;

  const collectionName = (req.params.collection || '').trim();
  const itemId = (req.params.id || '').trim();
  if (!ALLOWED_MOBILE_COLLECTIONS.has(collectionName)) {
    return res.status(400).json({ error: 'Unsupported collection.' });
  }
  if (!MOBILE_ID_REGEX.test(itemId)) {
    return res.status(400).json({ error: 'Invalid item ID format.' });
  }
  if (!isPlainObject(req.body)) {
    return res.status(400).json({ error: 'Request body must be a JSON object.' });
  }

  try {
    const adapter = MOBILE_COLLECTION_ADAPTERS[collectionName];
    const existing = adapter.list().find(item => item.id === itemId);
    if (isPatch && !existing) {
      return res.status(404).json({ error: 'Item not found.' });
    }

    const now = new Date().toISOString();
    const merged: Record<string, any> = {
      ...(isPatch && existing ? existing : {}),
      ...req.body,
      id: itemId,
      createdAt:
        existing?.createdAt ||
        (typeof req.body.createdAt === 'string' && req.body.createdAt ? req.body.createdAt : now),
      updatedAt: now
    };

    const saved = adapter.save(merged);
    return res.json({
      collection: collectionName,
      source: 'instance',
      serverTime: now,
      item: saved
    });
  } catch (err: any) {
    return res.status(400).json({ error: err.message || 'Failed to update item.' });
  }
};

app.patch('/api/mobile/v1/collections/:collection/:id', handleMobileUpdateItem(true));
app.put('/api/mobile/v1/collections/:collection/:id', handleMobileUpdateItem(false));

// Delete item and record tombstone for delta sync
app.delete('/api/mobile/v1/collections/:collection/:id', (req, res) => {
  const client = authenticateMobileClientHeader(req, res);
  if (!client) return;

  const collectionName = (req.params.collection || '').trim();
  const itemId = (req.params.id || '').trim();
  if (!ALLOWED_MOBILE_COLLECTIONS.has(collectionName)) {
    return res.status(400).json({ error: 'Unsupported collection.' });
  }
  if (!MOBILE_ID_REGEX.test(itemId)) {
    return res.status(400).json({ error: 'Invalid item ID format.' });
  }

  try {
    const adapter = MOBILE_COLLECTION_ADAPTERS[collectionName];
    const existing = adapter.list().find(item => item.id === itemId);
    adapter.remove(itemId);
    recordMobileDeletion(collectionName, itemId);

    return res.json({
      collection: collectionName,
      id: itemId,
      deleted: true,
      existed: Boolean(existing),
      serverTime: new Date().toISOString()
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to delete item.' });
  }
});

// --- Maintenance Mode Endpoints ---
app.get('/api/maintenance', (_req, res) => {
  try {
    res.json(getMaintenanceConfigSqlite());
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to read maintenance mode status.' });
  }
});

app.get('/api/admin/maintenance', requireAdminSession(['full']), (_req, res) => {
  try {
    res.json(getMaintenanceConfigSqlite());
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to read maintenance mode configuration.' });
  }
});

app.post('/api/admin/maintenance', requireAdminSession(['full']), (req, res) => {
  const session = (req as express.Request & { adminSession?: AdminSessionInfo }).adminSession!;
  if (typeof req.body?.enabled !== 'boolean') {
    return res.status(400).json({ error: 'Boolean enabled field is required.' });
  }

  const message = typeof req.body?.message === 'string' ? req.body.message : undefined;
  const estimatedReturn =
    typeof req.body?.estimatedReturn === 'string' ? req.body.estimatedReturn : '';

  try {
    const updated = saveMaintenanceConfigSqlite({
      enabled: req.body.enabled,
      message,
      estimatedReturn,
      updatedBy: session.username
    });
    return res.json({ maintenance: updated });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to update maintenance mode.' });
  }
});

// REST API Endpoints
// --- Tags ---
app.get('/api/tags', (req, res) => {
  try {
    res.json(getTags());
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/tags', (req, res) => {
  try {
    const saved = saveTag(req.body);
    res.json(saved);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/tags/:id', (req, res) => {
  try {
    deleteTag(req.params.id);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/tags/reset-defaults', (req, res) => {
  try {
    const defaultTags = resetTagsToDefault();
    res.json(defaultTags);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- Events ---
app.get('/api/events', (req, res) => {
  try {
    res.json(getEvents());
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/events', (req, res) => {
  try {
    const saved = saveEvent(req.body);
    res.json(saved);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/events/:id', (req, res) => {
  try {
    deleteEvent(req.params.id);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- Prompts ---
app.get('/api/prompts', (req, res) => {
  try {
    res.json(getPrompts());
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/prompts', (req, res) => {
  try {
    const saved = savePrompt(req.body);
    res.json(saved);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/prompts/:id', (req, res) => {
  try {
    deletePrompt(req.params.id);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- Tasks ---
app.get('/api/tasks', (req, res) => {
  try {
    res.json(getTasks());
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/tasks', (req, res) => {
  try {
    const saved = saveTask(req.body);
    res.json(saved);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/tasks/:id', (req, res) => {
  try {
    deleteTask(req.params.id);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- Todos (Quick & Long) ---
app.get('/api/todos', (req, res) => {
  try {
    res.json(getTodos());
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/todos', (req, res) => {
  try {
    const saved = saveTodo(req.body);
    res.json(saved);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/todos/:id', (req, res) => {
  try {
    deleteTodo(req.params.id);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- Sync Backup & Restore ---
app.get('/api/sync/export', (req, res) => {
  try {
    res.json(getFullExportPayload());
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/sync/import', (req, res) => {
  try {
    importFullPayload(req.body);
    res.json({ success: true, payload: getFullExportPayload() });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- Admin Database & Storage Endpoints ---
app.get('/api/admin/stats', requireAdminSession(['full']), (req, res) => {
  try {
    const stats = getDatabaseAdminStats();
    res.json({
      status: 'healthy',
      ...stats,
      uptimeSeconds: Math.floor(process.uptime()),
      memoryUsage: process.memoryUsage(),
      nodeVersion: process.version
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/admin/optimize', requireAdminSession(['full']), (req, res) => {
  try {
    const result = optimizeDatabase();
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/admin/purge-completed', requireAdminSession(['full']), (req, res) => {
  try {
    const result = purgeCompletedAppointments();
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- Outlook Integration & Live Email Monitor Endpoints ---
app.get('/api/outlook/settings', (req, res) => {
  try {
    res.json(getOutlookSettings());
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/outlook/settings', (req, res) => {
  try {
    const updated = updateOutlookSettings(req.body);
    res.json(updated);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/outlook/messages', (req, res) => {
  try {
    const messages = getOutlookMessages();
    res.json(messages);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/outlook/messages', (req, res) => {
  try {
    const saved = saveOutlookMessage(req.body);
    res.json(saved);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/outlook/messages/:id/read', (req, res) => {
  try {
    const { isRead } = req.body;
    markOutlookMessageRead(req.params.id, isRead !== undefined ? isRead : true);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/outlook/messages/:id', (req, res) => {
  try {
    deleteOutlookMessage(req.params.id);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/outlook/messages', (req, res) => {
  try {
    clearAllOutlookMessages();
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

function resolveAppBaseUrl(req: express.Request): string {
  const configured = cleanEnvValue(process.env.APP_URL).replace(/\/+$/, '');
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      // Fall back to request-derived origin if APP_URL is invalid
    }
  }
  return `${req.protocol}://${req.get('host')}`;
}

const OUTLOOK_STATE_TTL_MS = 10 * 60 * 1000;
const outlookOAuthStates = new Map<string, number>();

function pruneExpiredOutlookStates(now: number): void {
  for (const [token, expiresAt] of outlookOAuthStates.entries()) {
    if (expiresAt <= now) {
      outlookOAuthStates.delete(token);
    }
  }
}

function sendOutlookCallbackError(res: express.Response, message: string): void {
  const safeErrorHtml = escapeHtml(message);
  const safeErrorJson = JSON.stringify(message).replace(/</g, '\\u003c');
  res.status(400).type('html').send(`
      <html>
        <body style="background:#0f172a;color:#e2e8f0;font-family:sans-serif;padding:2rem;text-align:center;">
          <h2 style="color:#ef4444;">Authentication Notice</h2>
          <p>${safeErrorHtml}</p>
          <script>
            if (window.opener) {
              window.opener.postMessage({ type: 'OUTLOOK_AUTH_ERROR', error: ${safeErrorJson} }, window.location.origin);
              setTimeout(() => window.close(), 1500);
            }
          </script>
        </body>
      </html>
    `);
}

// OAuth authorization URL builder for Microsoft Graph
app.get('/api/outlook/auth/url', (req, res) => {
  const now = Date.now();
  pruneExpiredOutlookStates(now);
  const state = crypto.randomBytes(24).toString('hex');
  outlookOAuthStates.set(state, now + OUTLOOK_STATE_TTL_MS);

  const clientId = process.env.OUTLOOK_CLIENT_ID || process.env.MICROSOFT_CLIENT_ID || 'demo-client-id';
  const redirectUri = `${resolveAppBaseUrl(req)}/api/outlook/auth/callback`;
  const scopes = encodeURIComponent('offline_access User.Read Mail.Read');
  const authUrl = `https://login.microsoftonline.com/common/oauth2/v2.0/authorize?client_id=${encodeURIComponent(clientId)}&response_type=code&redirect_uri=${encodeURIComponent(redirectUri)}&response_mode=query&scope=${scopes}&state=${encodeURIComponent(state)}`;
  
  res.json({
    url: authUrl,
    clientIdConfigured: Boolean(process.env.OUTLOOK_CLIENT_ID || process.env.MICROSOFT_CLIENT_ID),
    redirectUri
  });
});

// OAuth callback receiver (returns HTML that posts message to same-origin parent opener and closes popup)
app.get(['/api/outlook/auth/callback', '/api/outlook/auth/callback/'], (req, res) => {
  const now = Date.now();
  pruneExpiredOutlookStates(now);

  const rawError = typeof req.query.error === 'string' ? req.query.error.slice(0, 300) : '';
  const rawCode = typeof req.query.code === 'string' ? req.query.code.trim().slice(0, 512) : '';
  const rawState = typeof req.query.state === 'string' ? req.query.state.trim() : '';

  const expectedExpiry = rawState ? outlookOAuthStates.get(rawState) : undefined;
  if (rawState) {
    outlookOAuthStates.delete(rawState);
  }

  if (rawError) {
    sendOutlookCallbackError(res, rawError);
    return;
  }

  if (!expectedExpiry || expectedExpiry <= now) {
    sendOutlookCallbackError(res, 'Invalid or expired OAuth state parameter. Please try connecting again.');
    return;
  }

  if (!rawCode) {
    sendOutlookCallbackError(res, 'Missing authorization code from Outlook. Connection was not completed.');
    return;
  }

  // Mark as connected in SQLite without hardcoding personal email
  updateOutlookSettings({
    isConnected: true,
    accountName: 'Outlook Live Connected',
    lastChecked: new Date().toISOString()
  });

  const safeCodeJson = JSON.stringify(rawCode).replace(/</g, '\\u003c');
  res.type('html').send(`
    <html>
      <body style="background:#0f172a;color:#e2e8f0;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;">
        <div style="background:#1e293b;border:1px solid #334155;border-radius:12px;padding:2rem;text-align:center;max-width:400px;">
          <div style="width:48px;height:48px;background:#0284c7;border-radius:50%;margin:0 auto 1rem;display:flex;align-items:center;justify-content:center;color:white;font-size:24px;">✓</div>
          <h2 style="margin:0 0 0.5rem;color:#f8fafc;">Outlook Connected</h2>
          <p style="color:#94a3b8;font-size:14px;margin:0 0 1rem;">Timechrocs has established connection with your Outlook mailbox.</p>
          <script>
            if (window.opener) {
              window.opener.postMessage({ type: 'OUTLOOK_AUTH_SUCCESS', code: ${safeCodeJson} }, window.location.origin);
              setTimeout(() => window.close(), 1200);
            } else {
              window.location.href = '/';
            }
          </script>
        </div>
      </body>
    </html>
  `);
});

// Real-time simulated check/incoming email generator
app.post('/api/outlook/check-new', async (req, res) => {
  try {
    const settings = getOutlookSettings();
    const existing = getOutlookMessages();

    // Check if user requested a simulated new incoming message or real fetch
    const pool = [
      {
        subject: 'Confirmed: Product Architecture Review - Wednesday 3:30 PM',
        senderName: 'Sarah Jenkins',
        senderEmail: 'sarah.jenkins@azure-solutions.com',
        preview: 'Hi Ron, calendar invite accepted for 3:30 PM. I have attached the updated latency metrics and SQLite WAL stress test results.',
        importance: 'high',
        category: 'meeting',
        hasAttachments: true
      },
      {
        subject: 'Urgent: Client Presentation Slides Final Review',
        senderName: 'Marcus Bradley',
        senderEmail: 'mbradley@enterprise-tech.org',
        preview: 'Please verify slide 14 on time-slot allocation before the 10:00 AM kickoff tomorrow morning.',
        importance: 'high',
        category: 'urgent',
        hasAttachments: false
      },
      {
        subject: 'New Team Meeting: Bi-weekly Standup & Sprint Planning',
        senderName: 'Elena Rostova',
        senderEmail: 'elena.rostova@globalteam.io',
        preview: 'We have synchronized the schedule across UTC, EST, and Tokyo timezones. Looking forward to your updates.',
        importance: 'normal',
        category: 'meeting',
        hasAttachments: false
      },
      {
        subject: 'Action item: Approval for Cloudflare SSL Gateway Renewal',
        senderName: 'IT Security Operations',
        senderEmail: 'secops@cloudops-network.net',
        preview: 'Automatic certificate rotation scheduled. Zero downtime anticipated during maintenance window.',
        importance: 'normal',
        category: 'task',
        hasAttachments: true
      }
    ];

    // Pick a message not currently in existing by subject or generate fresh
    const unpicked = pool.filter(p => !existing.some(e => e.subject === p.subject));
    const template = unpicked.length > 0 ? unpicked[0] : pool[Math.floor(Math.random() * pool.length)];

    const newMsg = {
      id: `msg-live-${Date.now()}`,
      subject: template.subject,
      senderName: template.senderName,
      senderEmail: template.senderEmail,
      preview: template.preview,
      receivedDateTime: new Date().toISOString(),
      importance: template.importance as any,
      isRead: false,
      hasAttachments: template.hasAttachments,
      webLink: 'https://outlook.office.com/mail/inbox',
      category: template.category as any
    };

    saveOutlookMessage(newMsg);
    updateOutlookSettings({ lastChecked: new Date().toISOString() });

    res.json({
      success: true,
      newMessage: newMsg,
      totalCount: existing.length + 1
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- Notes & Sticky Notes REST Endpoints ---
app.get('/api/notes', (req, res) => {
  try {
    const notes = getNotes();
    res.json(notes);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/notes', (req, res) => {
  try {
    const saved = saveNote(req.body);
    res.json(saved);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/notes/:id/pin', (req, res) => {
  try {
    const pinned = togglePinNote(req.params.id);
    res.json({ success: true, pinned });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/notes/:id', (req, res) => {
  try {
    deleteNote(req.params.id);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- Birthdays & Reminders REST Endpoints ---
app.get('/api/birthdays', (req, res) => {
  try {
    const list = getBirthdays();
    res.json(list);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/birthdays', (req, res) => {
  try {
    const saved = saveBirthday(req.body);
    res.json(saved);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/birthdays/:id', (req, res) => {
  try {
    deleteBirthday(req.params.id);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/birthdays/:id/wished', (req, res) => {
  try {
    const year = req.body?.year || new Date().getFullYear();
    markBirthdayWished(req.params.id, year);
    res.json({ success: true, year });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- Contacts REST Endpoints ---
app.get('/api/contacts', (req, res) => {
  try {
    const contacts = getContacts();
    res.json(contacts);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/contacts', (req, res) => {
  try {
    const saved = saveContact(req.body);
    res.json(saved);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/contacts/:id', (req, res) => {
  try {
    deleteContact(req.params.id);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/contacts/:id/favorite', (req, res) => {
  try {
    const favorite = toggleFavoriteContact(req.params.id);
    res.json({ success: true, favorite });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/contacts/:id/relations', (req, res) => {
  try {
    const relations = getContactRelations(req.params.id);
    res.json(relations);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- Subscriptions REST Endpoints ---
app.get('/api/subscriptions', (req, res) => {
  try {
    res.json(getSubscriptions());
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/subscriptions', (req, res) => {
  try {
    const saved = saveSubscription(req.body);
    res.json(saved);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/subscriptions/:id/renew', (req, res) => {
  try {
    const updated = renewSubscription(req.params.id);
    if (!updated) {
      return res.status(404).json({ error: 'Subscription not found' });
    }
    res.json(updated);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/subscriptions/:id', (req, res) => {
  try {
    deleteSubscription(req.params.id);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- Projects & Chunked Project Tasks REST Endpoints ---
app.get('/api/projects', (req, res) => {
  try {
    res.json(getProjects());
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/projects', (req, res) => {
  try {
    const saved = saveProject(req.body);
    res.json(saved);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/projects/:id', (req, res) => {
  try {
    deleteProject(req.params.id);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/work-chunks', (req, res) => {
  try {
    const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : undefined;
    res.json(getWorkChunks(projectId));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/work-chunks', (req, res) => {
  try {
    const saved = saveWorkChunk(req.body);
    res.json(saved);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/work-chunks/reorder', (req, res) => {
  try {
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    reorderWorkChunksSqlite(items);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/work-chunks/:id', (req, res) => {
  try {
    deleteWorkChunk(req.params.id);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/project-tasks', (req, res) => {
  try {
    const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : undefined;
    res.json(getProjectTasks(projectId));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/project-tasks', (req, res) => {
  try {
    const saved = saveProjectTask(req.body);
    res.json(saved);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/project-tasks/:id', (req, res) => {
  try {
    deleteProjectTask(req.params.id);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- Monthly Goals REST Endpoints ---
app.get('/api/monthly-goals', (req, res) => {
  try {
    res.json(getMonthlyGoals());
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/monthly-goals', (req, res) => {
  try {
    const saved = saveMonthlyGoal(req.body);
    res.json(saved);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/monthly-goals/:id', (req, res) => {
  try {
    deleteMonthlyGoal(req.params.id);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- Custom Rating Scales REST Endpoints ---
app.get('/api/rating-scales', (req, res) => {
  try {
    res.json(getRatingScales());
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/rating-scales', (req, res) => {
  try {
    const saved = saveRatingScale(req.body);
    res.json(saved);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/rating-scales/:id', (req, res) => {
  try {
    deleteRatingScale(req.params.id);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- Goal Library Definitions REST Endpoints ---
app.get('/api/goal-definitions', (req, res) => {
  try {
    res.json(getGoalDefinitions());
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/goal-definitions', (req, res) => {
  try {
    const saved = saveGoalDefinition(req.body);
    res.json(saved);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/goal-definitions/:id', (req, res) => {
  try {
    deleteGoalDefinition(req.params.id);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- Archive (Soft-Deleted Items) REST Endpoints ---
app.get('/api/archive', (req, res) => {
  try {
    res.json(getArchivedItems());
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/archive', (req, res) => {
  try {
    const saved = saveArchivedItem(req.body);
    res.json(saved);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/archive/:id', (req, res) => {
  try {
    deleteArchivedItem(req.params.id);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/archive', (req, res) => {
  try {
    clearArchivedItems();
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- AI Scheduling Assistant Chat Route ---
app.post('/api/ai/schedule-chat', async (req, res) => {
  try {
    const contents = Array.isArray(req.body?.contents) ? req.body.contents : null;
    const context = (req.body?.context && typeof req.body.context === 'object'
      ? req.body.context
      : {}) as SchedulerWorkspaceContext;

    if (!contents || contents.length === 0) {
      return res.status(400).json({ error: 'Conversation contents are required.' });
    }

    const result = await runSchedulerChatTurn({ contents, context });
    return res.status(result.status).json(result.body);
  } catch (err: any) {
    console.error('AI Scheduler Error:', err);
    const formatted = formatGeminiApiError(err);
    return res.status(formatted.status).json({
      error: formatted.message
    });
  }
});

// --- Gemini Prompt Testing Route ---
app.post('/api/prompt/test', async (req, res) => {
  const { systemPrompt, userTest } = req.body;
  const ai = createGeminiClient();

  if (!ai) {
    return res.status(400).json({
      error: 'GEMINI_API_KEY is missing in environment variables. Please check your secrets setup.'
    });
  }

  try {
    const response = await generateContentWithResilience(ai, {
      contents: [
        {
          role: 'user',
          parts: [
            { text: `System Instructions:\n${systemPrompt || 'You are a helpful AI assistant.'}\n\nUser Input:\n${userTest || 'Hello'}` }
          ]
        }
      ]
    });

    res.json({ result: response.text || 'No response text generated.' });
  } catch (err: any) {
    console.error('Gemini API Error:', err);
    const formatted = formatGeminiApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// Ensure unknown /api/* routes always return JSON 404 instead of SPA index.html
app.all('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Serve frontend in production or mount Vite middleware in development
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
