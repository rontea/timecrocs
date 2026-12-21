import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Request, Response, NextFunction } from 'express';
import { hasSyncedAllowlistSqlite, isEmailAllowedSqlite } from '../db/database.js';

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

interface CertCache {
  certs: Record<string, string>;
  expiresAtMs: number;
}

export interface VerifiedFirebaseToken {
  uid: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
  aud: string;
  iss: string;
  sub: string;
  exp: number;
  iat: number;
  auth_time: number;
  firebase?: {
    sign_in_provider?: string;
    identities?: Record<string, unknown>;
  };
}

let certCache: CertCache | null = null;
let cachedFirebaseConfig: { projectId: string; firestoreDatabaseId: string } | null = null;

function getFirebaseAppletConfig(): { projectId: string; firestoreDatabaseId: string } {
  if (cachedFirebaseConfig) return cachedFirebaseConfig;

  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const raw = fs.readFileSync(configPath, 'utf-8');
  const parsed = JSON.parse(raw) as { projectId?: string; firestoreDatabaseId?: string };
  if (!parsed.projectId || typeof parsed.projectId !== 'string') {
    throw new Error('Firebase projectId is missing in firebase-applet-config.json');
  }
  cachedFirebaseConfig = {
    projectId: parsed.projectId,
    firestoreDatabaseId:
      parsed.firestoreDatabaseId && typeof parsed.firestoreDatabaseId === 'string'
        ? parsed.firestoreDatabaseId
        : '(default)'
  };
  return cachedFirebaseConfig;
}

function getFirebaseProjectId(): string {
  return getFirebaseAppletConfig().projectId;
}

const restAllowlistCache = new Map<string, { allowed: boolean; expiresAtMs: number }>();

export function clearAllowlistRestCache(): void {
  restAllowlistCache.clear();
}

async function isEmailAllowedInFirestoreRest(emailLower: string, idToken: string): Promise<boolean> {
  if (!emailLower) return false;

  const now = Date.now();
  const cached = restAllowlistCache.get(emailLower);
  if (cached && now < cached.expiresAtMs) {
    return cached.allowed;
  }

  const { projectId, firestoreDatabaseId } = getFirebaseAppletConfig();
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(
    firestoreDatabaseId
  )}/documents/allowedUsers/${encodeURIComponent(emailLower)}`;

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${idToken}`
      }
    });

    if (!response.ok) {
      restAllowlistCache.set(emailLower, { allowed: false, expiresAtMs: now + 10_000 });
      return false;
    }

    const docData = (await response.json()) as {
      fields?: { enabled?: { booleanValue?: boolean } };
    };
    const allowed = docData.fields?.enabled?.booleanValue === true;
    restAllowlistCache.set(emailLower, { allowed, expiresAtMs: now + 30_000 });
    return allowed;
  } catch {
    return false;
  }
}

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (certCache && now < certCache.expiresAtMs) {
    return certCache.certs;
  }

  const response = await fetch(GOOGLE_CERTS_URL);
  if (!response.ok) {
    throw new Error(`Failed to fetch Firebase public certificates (${response.status})`);
  }

  const certs = (await response.json()) as Record<string, string>;
  const cacheControl = response.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSeconds = maxAgeMatch ? Math.max(60, parseInt(maxAgeMatch[1], 10)) : 3600;

  certCache = {
    certs,
    expiresAtMs: now + maxAgeSeconds * 1000
  };
  return certs;
}

function decodeBase64UrlJson<T>(segment: string): T {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padding = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  const json = Buffer.from(normalized + padding, 'base64').toString('utf-8');
  return JSON.parse(json) as T;
}

function decodeBase64UrlBuffer(segment: string): Buffer {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padding = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + padding, 'base64');
}

export async function verifyFirebaseGoogleIdToken(idToken: string): Promise<VerifiedFirebaseToken> {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed Firebase ID token.');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string; typ?: string }>(headerB64);

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Invalid token algorithm or missing key ID.');
  }

  const certs = await getGooglePublicCerts();
  let certPem = certs[header.kid];
  if (!certPem) {
    // Force refresh once in case Google rotated keys
    certCache = null;
    const freshCerts = await getGooglePublicCerts();
    certPem = freshCerts[header.kid];
  }

  if (!certPem) {
    throw new Error('Unable to find matching Google public certificate for token.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  const signatureBuf = decodeBase64UrlBuffer(signatureB64);
  const isSignatureValid = verifier.verify(certPem, signatureBuf);
  if (!isSignatureValid) {
    throw new Error('Invalid Firebase ID token signature.');
  }

  const payload = decodeBase64UrlJson<VerifiedFirebaseToken>(payloadB64);
  const projectId = getFirebaseProjectId();
  const nowSeconds = Math.floor(Date.now() / 1000);

  if (payload.aud !== projectId) {
    throw new Error('Firebase token audience mismatch.');
  }

  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error('Firebase token issuer mismatch.');
  }

  if (typeof payload.sub !== 'string' || payload.sub.length === 0 || payload.sub.length > 128) {
    throw new Error('Invalid Firebase token subject.');
  }

  if (typeof payload.exp !== 'number' || payload.exp <= nowSeconds) {
    throw new Error('Firebase ID token has expired.');
  }

  if (typeof payload.iat !== 'number' || payload.iat > nowSeconds + 60) {
    throw new Error('Firebase ID token issued-at timestamp is invalid.');
  }

  if (typeof payload.auth_time !== 'number' || payload.auth_time > nowSeconds + 60) {
    throw new Error('Firebase ID token auth_time is invalid.');
  }

  if (payload.email_verified !== true) {
    throw new Error('Verified Google email is required.');
  }

  if (payload.firebase?.sign_in_provider !== 'google.com') {
    throw new Error('Only Google Sign-In sessions are permitted.');
  }

  return {
    ...payload,
    uid: payload.sub
  };
}

export const OWNER_RUNTIME_EMAIL = 'izafelion@gmail.com';

export function cleanEnvValue(raw: string | undefined): string {
  if (!raw) return '';
  let v = raw.trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
    v = v.slice(1, -1).trim();
  }
  return v;
}

export function getBootstrapSuperAdminEmail(): string {
  const configured = cleanEnvValue(process.env.SUPER_ADMIN_EMAIL).toLowerCase();
  return configured || OWNER_RUNTIME_EMAIL;
}

export function isEligibleBootstrapAdminEmail(emailLower: string): boolean {
  if (!emailLower) return false;
  return emailLower === getBootstrapSuperAdminEmail() || emailLower === OWNER_RUNTIME_EMAIL;
}

export async function checkEmailAllowedForMainApp(emailLower: string, idToken: string): Promise<boolean> {
  if (!emailLower) return false;
  if (hasSyncedAllowlistSqlite()) {
    return isEmailAllowedSqlite(emailLower);
  }
  if (isEmailAllowedSqlite(emailLower)) {
    return true;
  }
  return isEmailAllowedInFirestoreRest(emailLower, idToken);
}

export async function requireGoogleFirebaseAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      error: 'Authentication required. Please sign in with Google.'
    });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({
      error: 'Missing Firebase authentication token.'
    });
    return;
  }

  try {
    const decoded = await verifyFirebaseGoogleIdToken(token);
    const emailLower = (decoded.email || '').trim().toLowerCase();

    const isAccessStatusRoute = req.path === '/auth/access-status';
    if (!isAccessStatusRoute) {
      const allowed = await checkEmailAllowedForMainApp(emailLower, token);
      if (!allowed) {
        res.status(403).json({
          error: 'Access denied. Your Google account is not registered on the /admin allowlist.'
        });
        return;
      }
    }

    (req as Request & { firebaseUser?: VerifiedFirebaseToken; firebaseIdToken?: string }).firebaseUser = decoded;
    (req as Request & { firebaseUser?: VerifiedFirebaseToken; firebaseIdToken?: string }).firebaseIdToken = token;
    next();
  } catch (err) {
    res.status(401).json({
      error: err instanceof Error ? err.message : 'Invalid or expired Google session.'
    });
  }
}

export function requireSuperAdminAuth(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const user = (req as Request & { firebaseUser?: VerifiedFirebaseToken }).firebaseUser;
  const emailLower = (user?.email || '').trim().toLowerCase();
  if (!isEligibleBootstrapAdminEmail(emailLower)) {
    res.status(403).json({
      error: 'Super Admin privileges are required for this endpoint.'
    });
    return;
  }
  next();
}


