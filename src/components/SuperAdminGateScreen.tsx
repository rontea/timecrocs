import React, { useState } from 'react';
import {
  ShieldAlert,
  KeyRound,
  Lock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ArrowLeft,
  Eye,
  EyeOff,
  Info
} from 'lucide-react';

interface SuperAdminGateScreenProps {
  hasDefaultPasswordEnv: boolean;
  onSetupCompleted: (session: {
    token: string;
    username: string;
    passwordChangedAt?: string;
  }) => void;
  onNavigateMain?: () => void;
}

export const SuperAdminGateScreen: React.FC<SuperAdminGateScreenProps> = ({
  hasDefaultPasswordEnv,
  onSetupCompleted,
  onNavigateMain
}) => {
  const [step, setStep] = useState<'verify_default' | 'set_password'>(
    hasDefaultPasswordEnv ? 'verify_default' : 'set_password'
  );

  // Step 1 (when SUPER_ADMIN_DEFAULT_PASSWORD is set): Verify default install credentials
  const [username, setUsername] = useState('superadmin');
  const [defaultPassword, setDefaultPassword] = useState('');
  const [setupToken, setSetupToken] = useState<string | null>(null);
  const [showDefaultPassword, setShowDefaultPassword] = useState(false);

  // Step 2 (or First-Run Claim when no env default password is set): Set new Super Admin password
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleVerifyDefault = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!username.trim() || !defaultPassword) {
      setError('Enter the Super Admin username and default installation password.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/admin-auth/login-default', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.trim(),
          password: defaultPassword
        })
      });
      const contentType = res.headers.get('content-type') || '';
      const data = (contentType.includes('application/json')
        ? await res.json().catch(() => null)
        : null) as {
        token?: string;
        username?: string;
        error?: string;
      } | null;
      if (!res.ok || !data?.token) {
        if (!contentType.includes('application/json')) {
          throw new Error(
            `Admin backend unavailable (/api/admin-auth/login-default returned HTTP ${res.status} with non-JSON content). Verify the Express backend (server.ts / Cloud Run) is deployed and wired to /api/**.`
          );
        }
        throw new Error(data?.error || 'Invalid default Super Admin credentials.');
      }

      setSetupToken(data.token);
      if (data.username) {
        setUsername(data.username);
      }
      setDefaultPassword('');
      setStep('set_password');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify default Super Admin credentials.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!username.trim()) {
      setError('Super Admin username is required.');
      return;
    }
    if (newPassword.length < 8) {
      setError('New Super Admin password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (hasDefaultPasswordEnv) {
        if (!setupToken) {
          throw new Error('Default password verification session expired. Please verify again.');
        }
        const res = await fetch('/api/admin-auth/set-initial-password', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${setupToken}`
          },
          body: JSON.stringify({
            username: username.trim(),
            newPassword
          })
        });
        const contentType = res.headers.get('content-type') || '';
        const data = (contentType.includes('application/json')
          ? await res.json().catch(() => null)
          : null) as {
          token?: string;
          username?: string;
          passwordChangedAt?: string;
          error?: string;
        } | null;
        if (!res.ok || !data?.token) {
          if (!contentType.includes('application/json')) {
            throw new Error(
              `Admin backend unavailable (/api/admin-auth/set-initial-password returned HTTP ${res.status} with non-JSON content). Verify the Express backend (server.ts / Cloud Run) is deployed and wired to /api/**.`
            );
          }
          throw new Error(data?.error || 'Failed to save new Super Admin password.');
        }
        onSetupCompleted({
          token: data.token,
          username: data.username || username.trim(),
          passwordChangedAt: data.passwordChangedAt
        });
      } else {
        const res = await fetch('/api/admin-auth/bootstrap', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: username.trim(),
            password: newPassword
          })
        });
        const contentType = res.headers.get('content-type') || '';
        const data = (contentType.includes('application/json')
          ? await res.json().catch(() => null)
          : null) as {
          token?: string;
          username?: string;
          passwordChangedAt?: string;
          error?: string;
        } | null;
        if (!res.ok || !data?.token) {
          if (!contentType.includes('application/json')) {
            throw new Error(
              `Admin backend unavailable (/api/admin-auth/bootstrap returned HTTP ${res.status} with non-JSON content). Verify the Express backend (server.ts / Cloud Run) is deployed and wired to /api/**.`
            );
          }
          throw new Error(data?.error || `Failed to initialize Super Admin password (HTTP ${res.status}).`);
        }
        onSetupCompleted({
          token: data.token,
          username: data.username || username.trim(),
          passwordChangedAt: data.passwordChangedAt
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save Super Admin password.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] w-full bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-4 sm:p-6 relative overflow-hidden">
      <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(ellipse_at_top,rgba(245,158,11,0.14),transparent_55%)]" />
      <div className="relative z-10 w-full max-w-md space-y-5">
        <div className="rounded-2xl bg-slate-900/95 backdrop-blur-xl border border-slate-800 shadow-2xl shadow-black/60 p-6 sm:p-8 space-y-6">
          <div className="flex flex-col items-center text-center space-y-2.5">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center shadow-lg shadow-amber-950/40">
              {step === 'verify_default' ? (
                <ShieldAlert className="w-6 h-6 text-amber-400" />
              ) : (
                <KeyRound className="w-6 h-6 text-emerald-400" />
              )}
            </div>

            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-amber-950/70 border border-amber-800/70 text-[10px] font-mono font-semibold uppercase tracking-wider text-amber-300">
              <Lock className="w-3 h-3" />
              <span>
                {step === 'verify_default'
                  ? 'First Installation • Default Login'
                  : hasDefaultPasswordEnv
                    ? 'Replace Default Password'
                    : 'First-Run Super Admin Setup'}
              </span>
            </div>

            <h1 className="text-xl font-bold tracking-tight text-white">
              {step === 'verify_default'
                ? 'Super Admin Login'
                : hasDefaultPasswordEnv
                  ? 'Replace Default Password'
                  : 'Set Super Admin Password'}
            </h1>
            <p className="text-xs text-slate-400 leading-relaxed max-w-sm">
              {step === 'verify_default'
                ? 'Sign in with your default installation Super Admin username and password to replace the default password and configure user access.'
                : hasDefaultPasswordEnv
                  ? 'Default credentials verified. Set a permanent Super Admin password before entering the Admin Console.'
                  : 'Claim Super Admin access by creating your username and permanent password. No Google login is required for /admin.'}
            </p>
          </div>

          {!hasDefaultPasswordEnv && (
            <div className="p-3 rounded-xl bg-slate-950/90 border border-slate-800 text-[11px] text-slate-300 flex items-start gap-2.5">
              <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                No <span className="font-mono text-amber-200">SUPER_ADMIN_DEFAULT_PASSWORD</span> secret is configured yet. Create your initial Super Admin password below, or set <span className="font-mono text-amber-200">SUPER_ADMIN_DEFAULT_PASSWORD</span> in Settings &rarr; Secrets.
              </p>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-red-950/50 border border-red-800/70 text-xs text-red-200 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {step === 'verify_default' ? (
            <form onSubmit={handleVerifyDefault} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Super Admin Username
                </label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={e => setUsername(e.target.value)}
                  placeholder="superadmin"
                  autoComplete="username"
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Default Password
                </label>
                <div className="relative">
                  <input
                    type={showDefaultPassword ? 'text' : 'password'}
                    required
                    value={defaultPassword}
                    onChange={e => setDefaultPassword(e.target.value)}
                    placeholder="Enter default installation password"
                    autoComplete="current-password"
                    className="w-full px-3 py-2.5 pr-10 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowDefaultPassword(v => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 p-1"
                    title={showDefaultPassword ? 'Hide password' : 'Show password'}
                  >
                    {showDefaultPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-2.5 px-4 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Verifying...</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-4 h-4" />
                    <span>Sign In &amp; Replace Password</span>
                  </>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handleSetPassword} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Super Admin Username
                </label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={e => setUsername(e.target.value)}
                  autoComplete="username"
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  New Super Admin Password
                </label>
                <div className="relative">
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    autoComplete="new-password"
                    className="w-full px-3 py-2.5 pr-10 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword(v => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 p-1"
                    title={showNewPassword ? 'Hide password' : 'Show password'}
                  >
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Confirm New Password
                </label>
                <input
                  type={showNewPassword ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  autoComplete="new-password"
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Saving Super Admin Password...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Save Password &amp; Open Admin Console</span>
                  </>
                )}
              </button>
            </form>
          )}

          {onNavigateMain && (
            <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
              <button
                type="button"
                onClick={onNavigateMain}
                className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Main User Login (/)</span>
              </button>
              <span className="font-mono text-[10px] text-slate-500">/admin</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
