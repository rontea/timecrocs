import React from 'react';
import {
  Wrench,
  Clock,
  RefreshCw,
  Shield,
  LogOut,
  Calendar
} from 'lucide-react';
import { MaintenanceConfig } from '../types/index.js';

interface MaintenanceScreenProps {
  maintenance: MaintenanceConfig;
  isRefreshing?: boolean;
  onRefresh: () => void;
  onOpenAdmin: () => void;
  userEmail?: string | null;
  onGoogleLogout?: () => void;
}

export const MaintenanceScreen: React.FC<MaintenanceScreenProps> = ({
  maintenance,
  isRefreshing = false,
  onRefresh,
  onOpenAdmin,
  userEmail = null,
  onGoogleLogout
}) => {
  const updatedTimeText =
    maintenance.updatedAt && !maintenance.updatedAt.startsWith('1970-')
      ? new Date(maintenance.updatedAt).toLocaleString()
      : null;

  return (
    <div className="min-h-[100dvh] w-full bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-4 sm:p-6 relative overflow-hidden">
      <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(ellipse_at_top,rgba(245,158,11,0.16),transparent_55%)]" />
      <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(circle_at_bottom_right,rgba(99,102,241,0.08),transparent_45%)]" />

      <div className="relative z-10 w-full max-w-lg">
        <div className="rounded-2xl bg-slate-900/90 backdrop-blur-xl border border-amber-800/60 shadow-2xl shadow-black/60 p-6 sm:p-8 space-y-6">
          {/* Header */}
          <div className="flex flex-col items-center text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center shadow-lg shadow-amber-950/40">
              <Wrench className="w-7 h-7 text-amber-400" />
            </div>

            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-amber-950/80 border border-amber-800/70 text-[10px] font-mono font-semibold uppercase tracking-wider text-amber-300">
              <Calendar className="w-3 h-3 text-amber-400" />
              <span>Scheduled Maintenance</span>
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-white">
              timecrocs is Temporarily Unavailable
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed max-w-md whitespace-pre-line">
              {maintenance.message ||
                'timecrocs is currently undergoing scheduled maintenance. Please check back shortly.'}
            </p>
          </div>

          {/* Estimated Return & Metadata */}
          {(maintenance.estimatedReturn || updatedTimeText) && (
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-4 space-y-2 text-xs">
              {maintenance.estimatedReturn && (
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-400 inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-amber-400" />
                    <span>Estimated return</span>
                  </span>
                  <span className="font-semibold text-amber-200 text-right">
                    {maintenance.estimatedReturn}
                  </span>
                </div>
              )}
              {updatedTimeText && (
                <div className="flex items-center justify-between gap-3 text-[11px]">
                  <span className="text-slate-500">Status updated</span>
                  <span className="font-mono text-slate-400">{updatedTimeText}</span>
                </div>
              )}
            </div>
          )}

          {/* Actions */}
          <div className="space-y-3">
            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing}
              className="w-full py-2.5 px-4 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>{isRefreshing ? 'Checking status...' : 'Check Status Again'}</span>
            </button>

            {userEmail && onGoogleLogout && (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-950/70 border border-slate-800/80 text-xs">
                <span className="text-slate-400 truncate">
                  Signed in as <span className="font-mono text-slate-200">{userEmail}</span>
                </span>
                <button
                  type="button"
                  onClick={onGoogleLogout}
                  className="inline-flex items-center gap-1 text-slate-300 hover:text-white font-medium shrink-0 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            )}
          </div>

          {/* Admin Portal Link */}
          <div className="pt-4 border-t border-slate-800/80 flex items-center justify-between gap-3">
            <span className="text-[11px] text-slate-400">
              Need to manage maintenance mode?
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
        </div>
      </div>
    </div>
  );
};
