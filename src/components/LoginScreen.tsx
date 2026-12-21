import React from 'react';
import {
  Calendar,
  Lock,
  AlertCircle,
  Loader2,
  LogOut,
  Shield
} from 'lucide-react';

interface LoginScreenProps {
  isCheckingSession?: boolean;
  isSigningIn?: boolean;
  authError?: string | null;
  unverifiedUserEmail?: string | null;
  onGoogleLogin: () => void;
  onGoogleLogout?: () => void;
  onOpenAdmin?: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  isCheckingSession = false,
  isSigningIn = false,
  authError = null,
  unverifiedUserEmail = null,
  onGoogleLogin,
  onGoogleLogout,
  onOpenAdmin
}) => {
  if (isCheckingSession) {
    return (
      <div className="min-h-[100dvh] w-full bg-slate-950 text-slate-100 flex items-center justify-center p-6 relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(circle_at_top,rgba(99,102,241,0.14),transparent_55%)]" />
        <div className="relative z-10 flex flex-col items-center gap-4 text-center">
          <div className="w-12 h-12 rounded-2xl bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center shadow-lg shadow-indigo-950/50">
            <Calendar className="w-6 h-6 text-indigo-400" />
          </div>
          <div className="space-y-1">
            <h1 className="text-lg font-bold tracking-tight text-white">timecrocs</h1>
            <div className="flex items-center justify-center gap-2 text-xs text-slate-400">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-400" />
              <span>Verifying secure session...</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] w-full bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-4 sm:p-6 relative overflow-hidden">
      {/* Subtle architectural background glow */}
      <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(ellipse_at_top,rgba(79,70,229,0.18),transparent_55%)]" />
      <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(circle_at_bottom_right,rgba(14,165,233,0.08),transparent_45%)]" />

      <div className="relative z-10 w-full max-w-md space-y-6">
        {/* Main Auth Card */}
        <div className="rounded-2xl bg-slate-900/90 backdrop-blur-xl border border-slate-800/90 shadow-2xl shadow-black/60 p-6 sm:p-8 space-y-6">
          {/* Brand Header */}
          <div className="flex flex-col items-center text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-600/30">
              <Calendar className="w-6 h-6 text-white" />
            </div>
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-indigo-950/80 border border-indigo-800/70 text-[10px] font-mono font-semibold uppercase tracking-wider text-indigo-300">
                <Lock className="w-3 h-3 text-indigo-400" />
                <span>Protected Workspace</span>
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-white pt-1">
                Sign in to timecrocs
              </h1>
              <p className="text-xs sm:text-sm text-slate-400 leading-relaxed max-w-sm">
                Access your appointments, project timelines, contacts, notes, and countdown timers securely.
              </p>
            </div>
          </div>

          {/* Error or Unverified Account Notice */}
          {authError && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-red-950/50 border border-red-800/70 text-xs text-red-200 flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold text-red-100">
                  {authError.toLowerCase().includes('allowlist') || authError.toLowerCase().includes('authorized') || authError.toLowerCase().includes('register')
                    ? 'Access Restricted'
                    : 'Google Sign-In could not complete'}
                </p>
                <p className="text-red-300/90 leading-relaxed">{authError}</p>
              </div>
            </div>
          )}

          {unverifiedUserEmail && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-amber-950/50 border border-amber-800/70 text-xs text-amber-200 space-y-2.5"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-semibold text-amber-100">Verified Google Account Required</p>
                  <p className="text-amber-300/90 leading-relaxed">
                    The session for <span className="font-mono text-amber-100">{unverifiedUserEmail}</span> is not a verified Google Sign-In session. Sign out and continue with a verified Google account.
                  </p>
                </div>
              </div>
              {onGoogleLogout && (
                <button
                  type="button"
                  onClick={onGoogleLogout}
                  className="w-full py-2 px-3 rounded-lg bg-amber-900/60 hover:bg-amber-900 text-amber-100 font-semibold text-xs flex items-center justify-center gap-1.5 border border-amber-700/70 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out Current Session</span>
                </button>
              )}
            </div>
          )}

          {/* Google-Only Primary Login Button */}
          <div className="space-y-3">
            <button
              type="button"
              onClick={onGoogleLogin}
              disabled={isSigningIn}
              className="w-full py-3 px-4 rounded-xl bg-white hover:bg-slate-100 active:bg-slate-200 disabled:opacity-60 disabled:cursor-not-allowed text-slate-900 font-semibold text-sm flex items-center justify-center gap-3 shadow-lg shadow-black/25 transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 focus:ring-offset-slate-900"
            >
              {isSigningIn ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                  <span>Signing in with Google...</span>
                </>
              ) : (
                <>
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                  <span>Continue with Google</span>
                </>
              )}
            </button>

            <p className="text-[11px] text-center text-slate-400 leading-relaxed">
              Google authentication is required. Access is restricted to administrator-registered accounts in /admin.
            </p>
          </div>

          {onOpenAdmin && (
            <div className="pt-4 border-t border-slate-800/80 flex items-center justify-between gap-3">
              <span className="text-[11px] text-slate-400">
                Administrator access
              </span>
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-300 hover:text-amber-200 transition-colors cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5 text-amber-400" />
                <span>Admin Portal (/admin)</span>
              </button>
            </div>
          )}

        </div>
      </div>
    </div>
  );
};
