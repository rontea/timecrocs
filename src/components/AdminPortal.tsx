import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { auth, googleProvider, FIREBASE_PROJECT_ID, FIRESTORE_DATABASE_ID } from '../firebase/config.js';
import {
  getSuperAdminConfigCloud,
  saveSuperAdminConfigCloud,
  resetSuperAdminConfigCloud
} from '../firebase/firestoreService.js';
import { hashPasswordPbkdf2 } from '../firebase/crypto.js';
import { CustomTag, MaintenanceConfig, SuperAdminConfig, SyncDataPayload } from '../types/index.js';
import { SuperAdminGateScreen } from './SuperAdminGateScreen.js';
import { SuperAdminPanel } from './SuperAdminPanel.js';
import { MobileConnectPanel } from './MobileConnectPanel.js';
import { SettingsView } from './SettingsView.js';
import {
  Shield,
  Users,
  Smartphone,
  Server,
  KeyRound,
  Lock,
  Unlock,
  LogOut,
  ArrowLeft,
  AlertCircle,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Eye,
  EyeOff,
  Wrench,
  Power,
  Clock
} from 'lucide-react';

interface AdminPortalProps {
  onNavigateMain: () => void;
  selectedTimezone: string;
  onSelectTimezone: (tz: string) => void;
  tags: CustomTag[];
  onSaveTag: (tag: CustomTag) => void;
  onDeleteTag: (id: string) => void;
  soundEnabled: boolean;
  setSoundEnabled: (val: boolean) => void;
  onExportCurrentData: () => SyncDataPayload;
  onImportData: (payload: SyncDataPayload) => void;
  navPosition: 'left' | 'top';
  onSetNavPosition: (pos: 'left' | 'top') => void;
  onResetAllSettings: (options?: { resetTags?: boolean }) => Promise<void>;
  onResetTagsToDefault: () => Promise<void>;
  firebaseProjectId: string;
  onMigrateLocalToCloud: () => Promise<{ migrated: boolean; itemCount: number }>;
  eventsCount?: number;
  tasksCount?: number;
  promptsCount?: number;
}

type AdminTab = 'users' | 'mobile' | 'backend' | 'maintenance' | 'security';

export const AdminPortal: React.FC<AdminPortalProps> = ({
  onNavigateMain,
  selectedTimezone,
  onSelectTimezone,
  tags,
  onSaveTag,
  onDeleteTag,
  soundEnabled,
  setSoundEnabled,
  onExportCurrentData,
  onImportData,
  navPosition,
  onSetNavPosition,
  onResetAllSettings,
  onResetTagsToDefault,
  firebaseProjectId,
  onMigrateLocalToCloud,
  eventsCount = 0,
  tasksCount = 0,
  promptsCount = 0
}) => {
  const [checkingStatus, setCheckingStatus] = useState(true);
  const [initialized, setInitialized] = useState(false);
  const [hasDefaultPasswordEnv, setHasDefaultPasswordEnv] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  // Static Firebase Hosting (Spark plan) fallback mode — no Express /api/* backend
  const [sparkMode, setSparkMode] = useState(false);
  const [sparkUser, setSparkUser] = useState<User | null>(null);
  const [sparkAuthReady, setSparkAuthReady] = useState(false);
  const [sparkAuthBusy, setSparkAuthBusy] = useState(false);
  const [sparkAuthError, setSparkAuthError] = useState<string | null>(null);
  const [sparkCheckingAdmin, setSparkCheckingAdmin] = useState(false);
  const [sparkIsSuperAdmin, setSparkIsSuperAdmin] = useState(false);
  const [sparkConfig, setSparkConfig] = useState<SuperAdminConfig | null>(null);
  const [sparkSetupUsername, setSparkSetupUsername] = useState('superadmin');
  const [sparkSetupAdminEmail, setSparkSetupAdminEmail] = useState('');
  const [sparkSetupPassword, setSparkSetupPassword] = useState('');
  const [sparkSetupConfirm, setSparkSetupConfirm] = useState('');
  const [sparkSetupShowPwd, setSparkSetupShowPwd] = useState(false);
  const [sparkSetupSaving, setSparkSetupSaving] = useState(false);
  const [sparkSetupError, setSparkSetupError] = useState<string | null>(null);

  // In-memory Bearer session token (never stored in localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminUsername, setAdminUsername] = useState('superadmin');
  const [passwordChangedAt, setPasswordChangedAt] = useState<string | undefined>(undefined);

  // Login state when initialized === true
  const [loginUsername, setLoginUsername] = useState('superadmin');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const [activeAdminTab, setActiveAdminTab] = useState<AdminTab>('users');

  // Password rotation on Security tab
  const [currentPwd, setCurrentPwd] = useState('');
  const [nextPwd, setNextPwd] = useState('');
  const [confirmNextPwd, setConfirmNextPwd] = useState('');
  const [showRotatePwds, setShowRotatePwds] = useState(false);
  const [pwdStatus, setPwdStatus] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [isSavingPwd, setIsSavingPwd] = useState(false);

  // Reset to Installation State confirmation
  const [confirmResetStep, setConfirmResetStep] = useState(false);
  const [resetClearAllowlist, setResetClearAllowlist] = useState(false);
  const [isResettingInstall, setIsResettingInstall] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  // Maintenance Mode state
  const [maintenanceConfig, setMaintenanceConfig] = useState<MaintenanceConfig | null>(null);
  const [maintMessage, setMaintMessage] = useState(
    'timecrocs is currently undergoing scheduled maintenance. Please check back shortly.'
  );
  const [maintEstimatedReturn, setMaintEstimatedReturn] = useState('');
  const [maintLoading, setMaintLoading] = useState(false);
  const [maintSaving, setMaintSaving] = useState(false);
  const [maintNotice, setMaintNotice] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  const fetchAdminStatus = useCallback(async () => {
    setCheckingStatus(true);
    setStatusError(null);
    try {
      const res = await fetch('/api/admin-auth/status');
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        // Static Firebase Hosting (Spark plan) returns index.html for /api/*
        setSparkMode(true);
        return;
      }
      const data = (await res.json().catch(() => null)) as {
        initialized?: boolean;
        hasDefaultPasswordEnv?: boolean;
        error?: string;
      } | null;
      if (!res.ok || !data || typeof data.initialized !== 'boolean') {
        throw new Error(data?.error || 'Unable to reach Admin status endpoint.');
      }
      setSparkMode(false);
      setInitialized(data.initialized);
      setHasDefaultPasswordEnv(Boolean(data.hasDefaultPasswordEnv));
    } catch (err) {
      if (err instanceof TypeError) {
        // Network error reaching /api/* -> allow Spark Firebase Direct mode
        setSparkMode(true);
      } else {
        setStatusError(err instanceof Error ? err.message : 'Unable to check Super Admin status.');
      }
    } finally {
      setCheckingStatus(false);
    }
  }, []);

  useEffect(() => {
    void fetchAdminStatus();
  }, [fetchAdminStatus]);

  // Listen to Firebase Auth when in Spark (Cloud Firestore) Admin mode
  useEffect(() => {
    if (!sparkMode) return;
    const unsub = onAuthStateChanged(auth, user => {
      setSparkUser(user);
      setSparkAuthReady(true);
    });
    return unsub;
  }, [sparkMode]);

  // Verify Super Admin privileges against Firestore when signed in on Spark mode
  useEffect(() => {
    if (!sparkMode || !sparkAuthReady) return;
    if (!sparkUser) {
      setSparkIsSuperAdmin(false);
      setSparkConfig(null);
      setSparkCheckingAdmin(false);
      return;
    }

    const emailLower = (sparkUser.email || '').trim().toLowerCase();
    const isGoogleVerified = Boolean(
      sparkUser.emailVerified &&
        sparkUser.providerData?.some(p => p.providerId === 'google.com')
    );

    if (!isGoogleVerified || !emailLower) {
      setSparkIsSuperAdmin(false);
      setSparkConfig(null);
      setSparkCheckingAdmin(false);
      return;
    }

    let cancelled = false;
    const verifySparkAdmin = async () => {
      setSparkCheckingAdmin(true);
      setSparkAuthError(null);
      try {
        const cfg = await getSuperAdminConfigCloud();
        if (cancelled) return;
        // firestore.rules restricts get on systemConfig/superAdmin strictly to isSuperAdmin()
        // (bootstrap owner or configured adminEmail), so a successful read proves Super Admin access.
        const isAllowedAdmin = true;

        setSparkIsSuperAdmin(isAllowedAdmin);
        setSparkConfig(cfg);
        setSparkSetupAdminEmail(cfg?.adminEmail || emailLower);
        setSparkSetupUsername(cfg?.username || 'superadmin');
        setAdminUsername(cfg?.username || 'superadmin');
        setPasswordChangedAt(cfg?.passwordChangedAt);
      } catch (err) {
        if (cancelled) return;
        let rawDetail = err instanceof Error ? err.message : String(err);
        try {
          const parsed = JSON.parse(rawDetail) as { error?: string };
          if (typeof parsed?.error === 'string' && parsed.error.trim()) {
            rawDetail = parsed.error.trim();
          }
        } catch {
          // Non-JSON error message, keep as-is
        }
        const isPermissionDenied = /permission|insufficient/i.test(rawDetail);
        const isDbConnectionIssue = /offline|unavailable|not-found|does not exist/i.test(rawDetail);
        setSparkIsSuperAdmin(false);
        setSparkConfig(null);
        if (isDbConnectionIssue) {
          setSparkAuthError(
            `Firestore connection failed (${FIREBASE_PROJECT_ID} / db: ${FIRESTORE_DATABASE_ID}): ${rawDetail}. Confirm Firestore is created and firebase-applet-config.json matches your Firebase Console database ID, then rebuild and redeploy Hosting.`
          );
        } else if (isPermissionDenied) {
          setSparkAuthError(
            `${sparkUser.email} was denied by Firestore security rules (${FIREBASE_PROJECT_ID} / db: ${FIRESTORE_DATABASE_ID}): ${rawDetail}. Set "bootstrapAdminEmail" in admin-config.json, confirm firebase.json uses "rules": "firestore.local.rules" and "database": "${FIRESTORE_DATABASE_ID}", run npm run rules:build && firebase deploy --only firestore:rules, and verify bootstrapAdminEmail() in Firebase Console → Firestore Database → Rules.`
          );
        } else {
          setSparkAuthError(
            `Failed to verify Super Admin access (${FIREBASE_PROJECT_ID} / db: ${FIRESTORE_DATABASE_ID}): ${rawDetail}`
          );
        }
      } finally {
        if (!cancelled) setSparkCheckingAdmin(false);
      }
    };

    void verifySparkAdmin();
    return () => {
      cancelled = true;
    };
  }, [sparkMode, sparkAuthReady, sparkUser]);

  const handleSparkGoogleSignIn = async () => {
    setSparkAuthError(null);
    setSparkAuthBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setSparkAuthError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setSparkAuthBusy(false);
    }
  };

  const handleSparkInitializeConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sparkUser?.email) return;
    setSparkSetupError(null);

    const cleanUsername = sparkSetupUsername.trim() || 'superadmin';
    const targetEmail = (sparkSetupAdminEmail.trim() || sparkUser.email).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
      setSparkSetupError('Enter a valid Google email address for the Super Admin.');
      return;
    }
    if (sparkSetupPassword.length < 8) {
      setSparkSetupError('Super Admin password must be at least 8 characters long.');
      return;
    }
    if (sparkSetupPassword !== sparkSetupConfirm) {
      setSparkSetupError('Passwords do not match.');
      return;
    }

    setSparkSetupSaving(true);
    try {
      const { passwordHash, passwordSalt } = await hashPasswordPbkdf2(sparkSetupPassword);
      const changedAt = new Date().toISOString();
      const saved = await saveSuperAdminConfigCloud(sparkUser.uid, targetEmail, {
        username: cleanUsername,
        passwordHash,
        passwordSalt,
        mustChangePassword: false,
        adminPortalInitialized: true,
        passwordChangedAt: changedAt
      });
      setSparkConfig(saved);
      setAdminUsername(saved.username);
      setPasswordChangedAt(saved.passwordChangedAt);
      setSparkSetupPassword('');
      setSparkSetupConfirm('');
    } catch (err) {
      setSparkSetupError(
        err instanceof Error ? err.message : 'Failed to save Super Admin configuration to Firestore.'
      );
    } finally {
      setSparkSetupSaving(false);
    }
  };

  const fetchMaintenanceConfig = useCallback(async (token: string) => {
    if (sparkMode) return;
    setMaintLoading(true);
    try {
      const res = await fetch('/api/admin/maintenance', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.status === 401) {
        setAdminToken(null);
        return;
      }
      const data = (await res.json().catch(() => null)) as MaintenanceConfig | null;
      if (res.ok && data) {
        setMaintenanceConfig(data);
        setMaintMessage(data.message);
        setMaintEstimatedReturn(data.estimatedReturn || '');
      }
    } catch {
      // Keep existing state if transient error
    } finally {
      setMaintLoading(false);
    }
  }, [sparkMode]);

  useEffect(() => {
    if (adminToken && !sparkMode) {
      void fetchMaintenanceConfig(adminToken);
    }
  }, [adminToken, sparkMode, fetchMaintenanceConfig]);

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    if (!loginUsername.trim() || !loginPassword) {
      setLoginError('Enter your Super Admin username and password.');
      return;
    }

    setIsLoggingIn(true);
    try {
      const res = await fetch('/api/admin-auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: loginUsername.trim(),
          password: loginPassword
        })
      });
      const data = (await res.json().catch(() => ({}))) as {
        token?: string;
        username?: string;
        passwordChangedAt?: string;
        error?: string;
      };
      if (!res.ok || !data.token) {
        throw new Error(data.error || 'Invalid Super Admin username or password.');
      }
      setAdminToken(data.token);
      setAdminUsername(data.username || loginUsername.trim());
      setPasswordChangedAt(data.passwordChangedAt);
      setLoginPassword('');
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogoutAdmin = async () => {
    if (sparkMode) {
      await signOut(auth).catch(() => {});
      setSparkIsSuperAdmin(false);
      setSparkConfig(null);
      setCurrentPwd('');
      setNextPwd('');
      setConfirmNextPwd('');
      return;
    }
    if (adminToken) {
      await fetch('/api/admin-auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` }
      }).catch(() => {});
    }
    setAdminToken(null);
    setLoginPassword('');
    setCurrentPwd('');
    setNextPwd('');
    setConfirmNextPwd('');
  };

  const handleRotatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdStatus(null);

    if (nextPwd.length < 8) {
      setPwdStatus({ type: 'error', text: 'New password must be at least 8 characters long.' });
      return;
    }
    if (nextPwd !== confirmNextPwd) {
      setPwdStatus({ type: 'error', text: 'New passwords do not match.' });
      return;
    }

    if (sparkMode) {
      if (!sparkUser?.email || !sparkIsSuperAdmin) return;
      setIsSavingPwd(true);
      try {
        const { passwordHash, passwordSalt } = await hashPasswordPbkdf2(nextPwd);
        const changedAt = new Date().toISOString();
        const saved = await saveSuperAdminConfigCloud(
          sparkUser.uid,
          sparkConfig?.adminEmail || sparkUser.email.toLowerCase(),
          {
            username: sparkConfig?.username || adminUsername || 'superadmin',
            passwordHash,
            passwordSalt,
            mustChangePassword: false,
            adminPortalInitialized: true,
            passwordChangedAt: changedAt
          }
        );
        setSparkConfig(saved);
        setPasswordChangedAt(saved.passwordChangedAt);
        setCurrentPwd('');
        setNextPwd('');
        setConfirmNextPwd('');
        setPwdStatus({
          type: 'success',
          text: 'Super Admin password hash updated securely in Firestore.'
        });
      } catch (err) {
        setPwdStatus({
          type: 'error',
          text: err instanceof Error ? err.message : 'Failed to update Super Admin password.'
        });
      } finally {
        setIsSavingPwd(false);
      }
      return;
    }

    if (!adminToken) return;

    setIsSavingPwd(true);
    try {
      const res = await fetch('/api/admin-auth/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`
        },
        body: JSON.stringify({
          currentPassword: currentPwd,
          newPassword: nextPwd
        })
      });
      if (res.status === 401 && res.headers.get('content-type')?.includes('json')) {
        const errCheck = (await res.clone().json().catch(() => ({}))) as { error?: string };
        if (errCheck.error?.toLowerCase().includes('session')) {
          setAdminToken(null);
          return;
        }
      }
      const data = (await res.json().catch(() => ({}))) as {
        token?: string;
        username?: string;
        passwordChangedAt?: string;
        error?: string;
      };
      if (!res.ok || !data.token) {
        throw new Error(data.error || 'Failed to update Super Admin password.');
      }

      setAdminToken(data.token);
      if (data.username) setAdminUsername(data.username);
      setPasswordChangedAt(data.passwordChangedAt);
      setCurrentPwd('');
      setNextPwd('');
      setConfirmNextPwd('');
      setPwdStatus({ type: 'success', text: 'Super Admin password updated securely.' });
    } catch (err) {
      setPwdStatus({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update Super Admin password.'
      });
    } finally {
      setIsSavingPwd(false);
    }
  };

  const handleResetToInstallation = async () => {
    setResetError(null);
    if (sparkMode) {
      if (!sparkIsSuperAdmin) return;
      setIsResettingInstall(true);
      try {
        await resetSuperAdminConfigCloud();
        setSparkConfig(null);
        setConfirmResetStep(false);
        setResetClearAllowlist(false);
      } catch (err) {
        setResetError(err instanceof Error ? err.message : 'Failed to reset installation state.');
      } finally {
        setIsResettingInstall(false);
      }
      return;
    }

    if (!adminToken) return;
    setIsResettingInstall(true);
    try {
      const res = await fetch('/api/admin-auth/reset-installation', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`
        },
        body: JSON.stringify({ clearAllowlist: resetClearAllowlist })
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Failed to reset installation state.');
      }
      setAdminToken(null);
      setConfirmResetStep(false);
      setResetClearAllowlist(false);
      setInitialized(false);
      await fetchAdminStatus();
    } catch (err) {
      setResetError(err instanceof Error ? err.message : 'Failed to reset installation state.');
    } finally {
      setIsResettingInstall(false);
    }
  };

  const handleSaveMaintenance = async (nextEnabled: boolean, overrideMsg?: string) => {
    if (!adminToken) return;
    setMaintNotice(null);
    setMaintSaving(true);
    try {
      const res = await fetch('/api/admin/maintenance', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`
        },
        body: JSON.stringify({
          enabled: nextEnabled,
          message: (overrideMsg !== undefined ? overrideMsg : maintMessage).trim(),
          estimatedReturn: maintEstimatedReturn.trim()
        })
      });
      if (res.status === 401) {
        setAdminToken(null);
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        maintenance?: MaintenanceConfig;
        error?: string;
      };
      if (!res.ok || !data.maintenance) {
        throw new Error(data.error || 'Failed to update maintenance mode.');
      }
      setMaintenanceConfig(data.maintenance);
      setMaintMessage(data.maintenance.message);
      setMaintEstimatedReturn(data.maintenance.estimatedReturn || '');
      setMaintNotice({
        type: 'success',
        text: data.maintenance.enabled
          ? 'Maintenance mode is now ACTIVE. Main app (/) users see the maintenance screen.'
          : 'Maintenance mode disabled. Main app (/) access is restored.'
      });
    } catch (err) {
      setMaintNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update maintenance mode.'
      });
    } finally {
      setMaintSaving(false);
    }
  };

  if (checkingStatus) {
    return (
      <div className="min-h-[100dvh] w-full bg-slate-950 text-slate-100 flex items-center justify-center p-6 relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(circle_at_top,rgba(245,158,11,0.14),transparent_55%)]" />
        <div className="relative z-10 flex flex-col items-center gap-4 text-center">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center shadow-lg shadow-amber-950/50">
            <Shield className="w-6 h-6 text-amber-400" />
          </div>
          <div className="space-y-1">
            <h1 className="text-lg font-bold tracking-tight text-white">timecrocs Admin Portal</h1>
            <div className="flex items-center justify-center gap-2 text-xs text-slate-400">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
              <span>Checking Super Admin status...</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (statusError) {
    return (
      <div className="min-h-[100dvh] w-full bg-slate-950 text-slate-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-4 text-center">
          <AlertCircle className="w-8 h-8 text-red-400 mx-auto" />
          <h1 className="text-base font-bold text-white">Admin Portal Unavailable</h1>
          <p className="text-xs text-slate-400">{statusError}</p>
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => void fetchAdminStatus()}
              className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-xs font-semibold text-white cursor-pointer"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={onNavigateMain}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
            >
              Main Login (/)
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Spark Plan (Static Firebase Hosting) Admin Flow — Verified Google Sign-In + Firestore
  if (sparkMode) {
    if (!sparkAuthReady || sparkCheckingAdmin) {
      return (
        <div className="min-h-[100dvh] w-full bg-slate-950 text-slate-100 flex items-center justify-center p-6">
          <div className="flex flex-col items-center gap-3 text-center">
            <Shield className="w-8 h-8 text-amber-400" />
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
              <span>Verifying Super Admin access in Firestore...</span>
            </div>
          </div>
        </div>
      );
    }

    if (!sparkUser || !sparkIsSuperAdmin) {
      return (
        <div className="min-h-[100dvh] w-full bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-4 sm:p-6 relative overflow-hidden">
          <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(ellipse_at_top,rgba(245,158,11,0.14),transparent_55%)]" />
          <div className="relative z-10 w-full max-w-md rounded-2xl bg-slate-900/95 border border-slate-800 shadow-2xl p-6 sm:p-8 space-y-5 text-center">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center mx-auto">
              <Shield className="w-6 h-6 text-amber-400" />
            </div>
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-amber-950/70 border border-amber-800/70 text-[10px] font-mono font-semibold uppercase tracking-wider text-amber-300">
                <Lock className="w-3 h-3" />
                <span>Spark Cloud Admin • /admin</span>
              </div>
              <h1 className="text-xl font-bold text-white">Super Admin Sign-In</h1>
              <p className="text-xs text-slate-400 leading-relaxed">
                This site is hosted on the free Spark plan without an Express backend. Sign in with your verified Super Admin Google account to initialize or manage admin access securely via Firestore Security Rules.
              </p>
            </div>

            {sparkAuthError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-red-950/50 border border-red-800/70 text-xs text-red-200 flex items-start gap-2 text-left"
              >
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span>{sparkAuthError}</span>
              </div>
            )}

            {sparkUser && !sparkIsSuperAdmin ? (
              <div className="space-y-3">
                <p className="text-xs text-slate-300">
                  Signed in as <span className="font-mono text-amber-300">{sparkUser.email}</span>, which is not authorized as Super Admin.
                </p>
                <button
                  type="button"
                  onClick={() => void handleLogoutAdmin()}
                  className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Sign Out &amp; Switch Account
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={sparkAuthBusy}
                onClick={() => void handleSparkGoogleSignIn()}
                className="w-full py-2.5 px-4 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {sparkAuthBusy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Signing in...</span>
                  </>
                ) : (
                  <>
                    <Unlock className="w-4 h-4" />
                    <span>Sign In with Super Admin Google Account</span>
                  </>
                )}
              </button>
            )}

            <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
              <button
                type="button"
                onClick={onNavigateMain}
                className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Main Login (/)</span>
              </button>
              <span className="font-mono text-[10px] text-slate-500">Firebase Auth</span>
            </div>
          </div>
        </div>
      );
    }

    // First-Run Setup in Spark Mode: create systemConfig/superAdmin record in Firestore
    if (!sparkConfig) {
      return (
        <div className="min-h-[100dvh] w-full bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-4 sm:p-6 relative overflow-hidden">
          <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(ellipse_at_top,rgba(16,185,129,0.12),transparent_55%)]" />
          <div className="relative z-10 w-full max-w-md rounded-2xl bg-slate-900/95 border border-slate-800 shadow-2xl p-6 sm:p-8 space-y-5">
            <div className="flex flex-col items-center text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center">
                <KeyRound className="w-6 h-6 text-emerald-400" />
              </div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-950/70 border border-emerald-800/70 text-[10px] font-mono font-semibold uppercase tracking-wider text-emerald-300">
                <span>First-Run Firestore Setup</span>
              </div>
              <h1 className="text-xl font-bold text-white">Initialize Super Admin</h1>
              <p className="text-xs text-slate-400 leading-relaxed">
                Signed in as <span className="font-mono text-slate-200">{sparkUser.email}</span>. Set your Super Admin configuration and password hash (stored securely via PBKDF2-SHA256 in Firestore) to open the Admin Console.
              </p>
            </div>

            {sparkSetupError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-red-950/50 border border-red-800/70 text-xs text-red-200 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span>{sparkSetupError}</span>
              </div>
            )}

            <form onSubmit={handleSparkInitializeConfig} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Super Admin Username
                </label>
                <input
                  type="text"
                  required
                  value={sparkSetupUsername}
                  onChange={e => setSparkSetupUsername(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Super Admin Google Email
                </label>
                <input
                  type="email"
                  required
                  value={sparkSetupAdminEmail}
                  onChange={e => setSparkSetupAdminEmail(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Super Admin Password (min 8 chars)
                </label>
                <div className="relative">
                  <input
                    type={sparkSetupShowPwd ? 'text' : 'password'}
                    required
                    value={sparkSetupPassword}
                    onChange={e => setSparkSetupPassword(e.target.value)}
                    placeholder="Create a strong password"
                    className="w-full px-3 py-2 pr-10 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => setSparkSetupShowPwd(v => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 p-1"
                  >
                    {sparkSetupShowPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Confirm Password
                </label>
                <input
                  type={sparkSetupShowPwd ? 'text' : 'password'}
                  required
                  value={sparkSetupConfirm}
                  onChange={e => setSparkSetupConfirm(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <button
                type="submit"
                disabled={sparkSetupSaving}
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                {sparkSetupSaving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Saving Super Admin Config...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Initialize Admin &amp; Open Console</span>
                  </>
                )}
              </button>
            </form>

            <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
              <button
                type="button"
                onClick={onNavigateMain}
                className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Main Login (/)</span>
              </button>
              <button
                type="button"
                onClick={() => void handleLogoutAdmin()}
                className="text-slate-400 hover:text-red-300 cursor-pointer"
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>
      );
    }
  }

  // Step 1: Installation / Default Password Replacement (Express Backend Mode)
  if (!sparkMode && !initialized) {
    return (
      <SuperAdminGateScreen
        hasDefaultPasswordEnv={hasDefaultPasswordEnv}
        onSetupCompleted={session => {
          setAdminToken(session.token);
          setAdminUsername(session.username);
          setLoginUsername(session.username);
          setPasswordChangedAt(session.passwordChangedAt);
          setInitialized(true);
        }}
        onNavigateMain={onNavigateMain}
      />
    );
  }

  // Step 2: Super Admin Username + Password Login (Express Backend Mode)
  if (!sparkMode && !adminToken) {
    return (
      <div className="min-h-[100dvh] w-full bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-4 sm:p-6 relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(ellipse_at_top,rgba(245,158,11,0.14),transparent_55%)]" />
        <div className="relative z-10 w-full max-w-md space-y-5">
          <div className="rounded-2xl bg-slate-900/95 backdrop-blur-xl border border-slate-800 shadow-2xl shadow-black/60 p-6 sm:p-8 space-y-6">
            <div className="flex flex-col items-center text-center space-y-2.5">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center">
                <KeyRound className="w-6 h-6 text-amber-400" />
              </div>

              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-amber-950/70 border border-amber-800/70 text-[10px] font-mono font-semibold uppercase tracking-wider text-amber-300">
                <Lock className="w-3 h-3" />
                <span>Dedicated Admin Portal • /admin</span>
              </div>

              <h1 className="text-2xl font-bold tracking-tight text-white">
                Super Admin Login
              </h1>
              <p className="text-xs text-slate-400 leading-relaxed max-w-sm">
                Sign in with your Super Admin username and password to register users for the main system and manage backend settings.
              </p>
            </div>

            {loginError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-red-950/50 border border-red-800/70 text-xs text-red-200 flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                <span>{loginError}</span>
              </div>
            )}

            <form onSubmit={handleAdminLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Super Admin Username
                </label>
                <input
                  type="text"
                  required
                  value={loginUsername}
                  onChange={e => setLoginUsername(e.target.value)}
                  autoComplete="username"
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Super Admin Password
                </label>
                <div className="relative">
                  <input
                    type={showLoginPassword ? 'text' : 'password'}
                    required
                    value={loginPassword}
                    onChange={e => setLoginPassword(e.target.value)}
                    placeholder="Enter your Super Admin password"
                    autoComplete="current-password"
                    className="w-full px-3 py-2.5 pr-10 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPassword(v => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 p-1"
                  >
                    {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoggingIn || !loginPassword}
                className="w-full py-2.5 px-4 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {isLoggingIn ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Signing in...</span>
                  </>
                ) : (
                  <>
                    <Unlock className="w-4 h-4" />
                    <span>Sign In to Admin Console</span>
                  </>
                )}
              </button>
            </form>

            <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
              <button
                type="button"
                onClick={onNavigateMain}
                className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Main Login (/)</span>
              </button>
              <span className="font-mono text-[10px] text-slate-500">Password Auth</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Step 3: Authenticated /admin Management Console
  return (
    <div className="h-[100dvh] w-full flex flex-col overflow-hidden bg-slate-950 font-sans text-slate-100 antialiased selection:bg-amber-500 selection:text-white">
      {/* Top Admin Header */}
      <header className="h-14 bg-slate-900/95 border-b border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-3 shrink-0 backdrop-blur-md">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center shrink-0">
            <Shield className="w-4 h-4 text-amber-400" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold tracking-tight text-white truncate">
                timecrocs Admin Portal
              </span>
              <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded bg-amber-950/70 border border-amber-800/70 text-[10px] font-mono font-semibold uppercase tracking-wider text-amber-300">
                /admin
              </span>
            </div>
            <p className="text-[11px] text-slate-400 truncate">
              User registration &amp; access control, storage tasks &amp; security
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {maintenanceConfig?.enabled && (
            <button
              type="button"
              onClick={() => setActiveAdminTab('maintenance')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-950/80 hover:bg-amber-900/80 border border-amber-700/80 text-[11px] font-semibold text-amber-200 transition-colors cursor-pointer"
            >
              <Wrench className="w-3 h-3 text-amber-400" />
              <span>Maintenance ON</span>
            </button>
          )}

          <button
            type="button"
            onClick={onNavigateMain}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-indigo-400" />
            <span className="hidden sm:inline">Main App (/)</span>
          </button>

          <span className="hidden md:inline-block px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 font-mono text-[11px] text-slate-300 max-w-[200px] truncate">
            {sparkMode ? sparkUser?.email || adminUsername : adminUsername}
          </span>

          <button
            type="button"
            onClick={() => void handleLogoutAdmin()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-red-950/60 border border-slate-800 hover:border-red-800/70 text-xs font-medium text-slate-300 hover:text-red-200 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </header>

      {/* Admin Navigation Tabs */}
      <div className="bg-slate-900/60 border-b border-slate-800 px-4 sm:px-6 py-2 flex items-center gap-2 overflow-x-auto shrink-0">
        <button
          type="button"
          onClick={() => setActiveAdminTab('users')}
          className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
            activeAdminTab === 'users'
              ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/30'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>User Management</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveAdminTab('mobile')}
          className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
            activeAdminTab === 'mobile'
              ? 'bg-cyan-600 text-white shadow-sm shadow-cyan-600/30'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
          }`}
        >
          <Smartphone className="w-3.5 h-3.5" />
          <span>Mobile App Connect</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveAdminTab('backend')}
          className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
            activeAdminTab === 'backend'
              ? 'bg-amber-600 text-white shadow-sm shadow-amber-600/30'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
          }`}
        >
          <Server className="w-3.5 h-3.5" />
          <span>Admin &amp; Storage Tasks</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveAdminTab('maintenance')}
          className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
            activeAdminTab === 'maintenance'
              ? 'bg-orange-600 text-white shadow-sm shadow-orange-600/30'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
          }`}
        >
          <Wrench className="w-3.5 h-3.5" />
          <span>Maintenance Mode</span>
          {maintenanceConfig?.enabled && (
            <span className="w-2 h-2 rounded-full bg-amber-300 animate-pulse" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveAdminTab('security')}
          className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
            activeAdminTab === 'security'
              ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/30'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
          }`}
        >
          <KeyRound className="w-3.5 h-3.5" />
          <span>Admin Security &amp; Reset</span>
        </button>
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-hidden">
        {activeAdminTab === 'users' && (
          <div className="h-full overflow-y-auto p-4 sm:p-6">
            <div className="max-w-4xl mx-auto">
              <SuperAdminPanel
                adminToken={adminToken || ''}
                adminUsername={sparkMode ? sparkUser?.email || adminUsername : adminUsername}
                cloudAdmin={
                  sparkMode && sparkUser?.email
                    ? { uid: sparkUser.uid, email: sparkUser.email.toLowerCase() }
                    : undefined
                }
                onSessionExpired={() => setAdminToken(null)}
                onLockPortal={() => void handleLogoutAdmin()}
              />
            </div>
          </div>
        )}

        {activeAdminTab === 'mobile' && (
          <div className="h-full overflow-y-auto p-4 sm:p-6">
            <div className="max-w-4xl mx-auto">
              {sparkMode ? (
                <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-6 text-center space-y-2">
                  <Smartphone className="w-7 h-7 text-cyan-400 mx-auto" />
                  <h3 className="text-sm font-bold text-white">Express Backend Required</h3>
                  <p className="text-xs text-slate-400 max-w-md mx-auto">
                    Mobile App Connect pairing endpoints (<span className="font-mono text-slate-300">/api/mobile/v1/*</span>) require deploying <span className="font-mono text-slate-300">server.ts</span> (Cloud Run / Blaze plan).
                  </p>
                </div>
              ) : (
                <MobileConnectPanel
                  adminToken={adminToken || ''}
                  onSessionExpired={() => setAdminToken(null)}
                />
              )}
            </div>
          </div>
        )}

        {activeAdminTab === 'backend' &&
          (sparkMode ? (
            <div className="h-full overflow-y-auto p-4 sm:p-6">
              <div className="max-w-4xl mx-auto rounded-2xl bg-slate-900/90 border border-slate-800 p-6 text-center space-y-2">
                <Server className="w-7 h-7 text-amber-400 mx-auto" />
                <h3 className="text-sm font-bold text-white">Running in Spark Cloud Mode</h3>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  SQLite storage maintenance tasks require the Express backend (<span className="font-mono text-slate-300">server.ts</span>). User data is synced directly to Cloud Firestore.
                </p>
              </div>
            </div>
          ) : (
            <SettingsView
              initialSection="storage"
              selectedTimezone={selectedTimezone}
              onSelectTimezone={onSelectTimezone}
              tags={tags}
              onSaveTag={onSaveTag}
              onDeleteTag={onDeleteTag}
              soundEnabled={soundEnabled}
              setSoundEnabled={setSoundEnabled}
              onExportCurrentData={onExportCurrentData}
              onImportData={onImportData}
              userEmail={null}
              onGoogleLogin={() => {}}
              onGoogleLogout={() => {}}
              eventsCount={eventsCount}
              tasksCount={tasksCount}
              promptsCount={promptsCount}
              navPosition={navPosition}
              onSetNavPosition={onSetNavPosition}
              onResetAllSettings={onResetAllSettings}
              onResetTagsToDefault={onResetTagsToDefault}
              isCloudSynced={false}
              firebaseProjectId={firebaseProjectId}
              onMigrateLocalToCloud={onMigrateLocalToCloud}
              uid={null}
              isSuperAdmin={true}
              superAdminOnly={true}
              adminToken={adminToken || ''}
              adminUsername={adminUsername}
            />
          ))}

        {activeAdminTab === 'maintenance' && (
          <div className="h-full overflow-y-auto p-4 sm:p-6">
            {sparkMode ? (
              <div className="max-w-3xl mx-auto rounded-2xl bg-slate-900/90 border border-slate-800 p-6 text-center space-y-2">
                <Wrench className="w-7 h-7 text-orange-400 mx-auto" />
                <h3 className="text-sm font-bold text-white">Express Backend Required</h3>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  Server-enforced Maintenance Mode requires the Express backend (<span className="font-mono text-slate-300">/api/admin/maintenance</span> on Cloud Run / Blaze plan).
                </p>
              </div>
            ) : (
            <div className="max-w-3xl mx-auto space-y-6">
              {/* Live Maintenance Status & Toggle */}
              <div
                className={`rounded-2xl border p-5 sm:p-6 space-y-4 ${
                  maintenanceConfig?.enabled
                    ? 'bg-amber-950/30 border-amber-700/70'
                    : 'bg-slate-900/90 border-slate-800'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${
                        maintenanceConfig?.enabled
                          ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                          : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                      }`}
                    >
                      <Wrench className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-bold text-white">
                          Main Site Maintenance Mode
                        </h3>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider border ${
                            maintenanceConfig?.enabled
                              ? 'bg-amber-950 border-amber-700 text-amber-300'
                              : 'bg-emerald-950 border-emerald-800 text-emerald-300'
                          }`}
                        >
                          {maintLoading
                            ? 'Loading'
                            : maintenanceConfig?.enabled
                              ? 'Active'
                              : 'Online'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                        {maintenanceConfig?.enabled
                          ? 'Main workspace (/) and user API routes are paused with a maintenance screen. /admin remains accessible.'
                          : 'Main workspace (/) is live and accessible to registered users.'}
                      </p>
                      {maintenanceConfig?.updatedAt &&
                        !maintenanceConfig.updatedAt.startsWith('1970-') && (
                          <p className="text-[11px] font-mono text-slate-500 mt-1">
                            Last updated {new Date(maintenanceConfig.updatedAt).toLocaleString()}
                            {maintenanceConfig.updatedBy ? ` by ${maintenanceConfig.updatedBy}` : ''}
                          </p>
                        )}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={maintSaving || maintLoading}
                    onClick={() =>
                      void handleSaveMaintenance(!Boolean(maintenanceConfig?.enabled))
                    }
                    className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer shrink-0 disabled:opacity-60 ${
                      maintenanceConfig?.enabled
                        ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                        : 'bg-amber-600 hover:bg-amber-500 text-white'
                    }`}
                  >
                    {maintSaving ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Power className="w-4 h-4" />
                    )}
                    <span>
                      {maintenanceConfig?.enabled
                        ? 'Disable Maintenance Mode'
                        : 'Enable Maintenance Mode'}
                    </span>
                  </button>
                </div>

                {maintNotice && (
                  <div
                    className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
                      maintNotice.type === 'error'
                        ? 'bg-red-950/50 border-red-800/70 text-red-200'
                        : 'bg-emerald-950/50 border-emerald-800/70 text-emerald-200'
                    }`}
                  >
                    {maintNotice.type === 'error' ? (
                      <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    )}
                    <span>{maintNotice.text}</span>
                  </div>
                )}
              </div>

              {/* Maintenance Banner Message & Window Editor */}
              <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 sm:p-6 space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-white">Maintenance Notice Settings</h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Customize the message and optional return window displayed on the maintenance screen.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {[
                    {
                      label: 'Scheduled DB Maintenance',
                      msg: 'timecrocs is undergoing scheduled database maintenance and optimization. Please check back shortly.'
                    },
                    {
                      label: 'System Upgrade',
                      msg: 'We are deploying a timecrocs platform update. Your calendar and project data remain safely preserved.'
                    },
                    {
                      label: 'Emergency Maintenance',
                      msg: 'timecrocs is temporarily offline for urgent maintenance. Service will resume as soon as possible.'
                    }
                  ].map(preset => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setMaintMessage(preset.msg)}
                      className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-[11px] font-medium text-slate-300 transition-colors cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <div className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-medium text-slate-300">
                        User-Facing Maintenance Message
                      </label>
                      <span className="text-[10px] font-mono text-slate-500">
                        {maintMessage.length}/500
                      </span>
                    </div>
                    <textarea
                      rows={3}
                      maxLength={500}
                      value={maintMessage}
                      onChange={e => setMaintMessage(e.target.value)}
                      placeholder="timecrocs is currently undergoing scheduled maintenance..."
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500 resize-y"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Estimated Return / Window (optional)
                    </label>
                    <div className="relative">
                      <Clock className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        maxLength={120}
                        value={maintEstimatedReturn}
                        onChange={e => setMaintEstimatedReturn(e.target.value)}
                        placeholder="e.g., ~15 minutes or Today at 4:00 PM UTC"
                        className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={onNavigateMain}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-300 hover:text-indigo-200 transition-colors cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Open Main App (/) to preview</span>
                  </button>

                  <button
                    type="button"
                    disabled={maintSaving || maintLoading}
                    onClick={() =>
                      void handleSaveMaintenance(Boolean(maintenanceConfig?.enabled))
                    }
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {maintSaving ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    )}
                    <span>Save Notice Settings</span>
                  </button>
                </div>
              </div>
            </div>
            )}
          </div>
        )}

        {activeAdminTab === 'security' && (
          <div className="h-full overflow-y-auto p-4 sm:p-6">
            <div className="max-w-3xl mx-auto space-y-6">
              {/* Rotate Password Card */}
              <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <KeyRound className="w-5 h-5 text-amber-400" />
                    <div>
                      <h3 className="text-base font-bold text-white">Replace Super Admin Password</h3>
                      <p className="text-xs text-slate-400">
                        Username: <span className="font-mono text-slate-200">{adminUsername}</span>
                        {passwordChangedAt && (
                          <span className="ml-2 text-slate-500">
                            • Updated {new Date(passwordChangedAt).toLocaleDateString()}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowRotatePwds(v => !v)}
                    className="text-xs text-slate-400 hover:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                  >
                    {showRotatePwds ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    <span>{showRotatePwds ? 'Hide' : 'Show'}</span>
                  </button>
                </div>

                {pwdStatus && (
                  <div
                    className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
                      pwdStatus.type === 'error'
                        ? 'bg-red-950/50 border-red-800/70 text-red-200'
                        : 'bg-emerald-950/50 border-emerald-800/70 text-emerald-200'
                    }`}
                  >
                    {pwdStatus.type === 'error' ? (
                      <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    )}
                    <span>{pwdStatus.text}</span>
                  </div>
                )}

                <form onSubmit={handleRotatePassword} className={`grid grid-cols-1 ${sparkMode ? 'sm:grid-cols-2' : 'sm:grid-cols-3'} gap-3`}>
                  {!sparkMode && (
                    <input
                      type={showRotatePwds ? 'text' : 'password'}
                      required
                      value={currentPwd}
                      onChange={e => setCurrentPwd(e.target.value)}
                      placeholder="Current password"
                      className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                    />
                  )}
                  <input
                    type={showRotatePwds ? 'text' : 'password'}
                    required
                    value={nextPwd}
                    onChange={e => setNextPwd(e.target.value)}
                    placeholder="New password (min 8 chars)"
                    className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                  />
                  <div className="flex gap-2">
                    <input
                      type={showRotatePwds ? 'text' : 'password'}
                      required
                      value={confirmNextPwd}
                      onChange={e => setConfirmNextPwd(e.target.value)}
                      placeholder="Confirm new"
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                    />
                    <button
                      type="submit"
                      disabled={isSavingPwd}
                      className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white text-xs font-semibold shrink-0 cursor-pointer"
                    >
                      {isSavingPwd ? 'Saving...' : 'Update'}
                    </button>
                  </div>
                </form>
              </div>

              {/* Reset to Installation State Card */}
              <div className="rounded-2xl bg-slate-900/90 border border-red-900/50 p-5 sm:p-6 space-y-4">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-red-500/15 border border-red-500/40 flex items-center justify-center shrink-0">
                    <RotateCcw className="w-5 h-5 text-red-400" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-white">Reset to Installation State</h3>
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                      Clears the saved Super Admin password hash so <span className="font-mono text-slate-300">/admin</span> returns to first-installation setup or default password verification.
                    </p>
                  </div>
                </div>

                {resetError && (
                  <div className="p-3 rounded-xl bg-red-950/50 border border-red-800/70 text-xs text-red-200 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                    <span>{resetError}</span>
                  </div>
                )}

                {!confirmResetStep ? (
                  <button
                    type="button"
                    onClick={() => setConfirmResetStep(true)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-red-950/70 hover:bg-red-900/70 border border-red-800/80 text-xs font-semibold text-red-200 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Put Back in Installation State</span>
                  </button>
                ) : (
                  <div className="p-4 rounded-xl bg-red-950/40 border border-red-800/70 space-y-3">
                    <p className="text-xs text-red-200 font-medium">
                      Confirm reset: You will be returned to the First Installation screen on /admin.
                    </p>
                    {!sparkMode && (
                      <label className="flex items-center gap-2 text-xs text-red-200/90 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={resetClearAllowlist}
                          onChange={e => setResetClearAllowlist(e.target.checked)}
                          className="rounded border-red-700 bg-slate-950 text-red-500"
                        />
                        <span>Also clear registered users allowlist</span>
                      </label>
                    )}
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        disabled={isResettingInstall}
                        onClick={handleResetToInstallation}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-60 text-xs font-semibold text-white transition-colors cursor-pointer"
                      >
                        {isResettingInstall ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RotateCcw className="w-3.5 h-3.5" />
                        )}
                        <span>{isResettingInstall ? 'Resetting...' : 'Yes, Reset Installation'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isResettingInstall}
                        onClick={() => setConfirmResetStep(false)}
                        className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-300 transition-colors cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
