import React from 'react';
import { AlertTriangle, RefreshCw, LogOut } from 'lucide-react';
import { signOut } from 'firebase/auth';
import { auth } from '../firebase/config.js';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  firestoreContext?: {
    operationType?: string;
    path?: string | null;
    error?: string;
  };
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: ''
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let parsed: any = null;
    try {
      parsed = JSON.parse(error.message);
    } catch {
      parsed = null;
    }

    if (parsed && typeof parsed === 'object' && 'operationType' in parsed && 'error' in parsed) {
      return {
        hasError: true,
        errorMessage: parsed.error || error.message,
        firestoreContext: {
          operationType: parsed.operationType,
          path: parsed.path,
          error: parsed.error
        }
      };
    }

    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected application error occurred.'
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('timecrocs ErrorBoundary caught:', error, info);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleSignOutAndReload = async () => {
    try {
      await signOut(auth);
    } catch {
      // ignore
    }
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const { errorMessage, firestoreContext } = this.state;

    return (
      <div className="min-h-screen w-full bg-slate-950 text-slate-100 flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-slate-900 border border-red-800/70 rounded-2xl p-6 shadow-2xl space-y-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-red-950 border border-red-800 text-red-400 shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-white">
                {firestoreContext ? 'Cloud Database Sync Error' : 'Application Recovery'}
              </h1>
              <p className="text-xs text-slate-400 mt-0.5">
                {firestoreContext
                  ? 'A Firestore cloud operation was rejected or interrupted.'
                  : 'Something interrupted rendering in this view.'}
              </p>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 font-mono text-xs text-red-300 space-y-1.5 break-words">
            {firestoreContext && (
              <div className="text-[11px] text-slate-400">
                Operation: <span className="text-amber-300 uppercase">{firestoreContext.operationType}</span>
                {firestoreContext.path ? (
                  <>
                    {' '}• Path: <span className="text-slate-300">{firestoreContext.path}</span>
                  </>
                ) : null}
              </div>
            )}
            <div>{errorMessage}</div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={this.handleSignOutAndReload}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1.5 border border-slate-700 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out & Reload</span>
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reload Workspace</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
