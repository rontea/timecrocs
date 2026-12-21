import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, Trash2, X } from 'lucide-react';

export interface ConfirmModalSecondaryAction {
  label: string;
  onClick: () => void | Promise<void>;
}

export interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  itemName?: string;
  detail?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning';
  secondaryAction?: ConfirmModalSecondaryAction;
  isBusy?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  message,
  itemName,
  detail,
  confirmLabel = 'Delete',
  cancelLabel = 'Cancel',
  variant = 'danger',
  secondaryAction,
  isBusy = false,
  onConfirm,
  onCancel
}) => {
  const [internalBusy, setInternalBusy] = useState(false);
  const busy = isBusy || internalBusy;

  useEffect(() => {
    if (!isOpen) {
      setInternalBusy(false);
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        e.preventDefault();
        onCancel();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, busy, onCancel]);

  if (!isOpen) return null;

  const isWarning = variant === 'warning';

  const handleConfirmClick = async () => {
    if (busy) return;
    setInternalBusy(true);
    try {
      await onConfirm();
    } finally {
      setInternalBusy(false);
    }
  };

  const handleSecondaryClick = async () => {
    if (busy || !secondaryAction) return;
    setInternalBusy(true);
    try {
      await secondaryAction.onClick();
    } finally {
      setInternalBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fade-in"
      onClick={() => {
        if (!busy) onCancel();
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        className={`w-full max-w-md rounded-2xl bg-slate-900 border ${
          isWarning ? 'border-amber-500/40' : 'border-rose-500/40'
        } shadow-2xl shadow-black/80 overflow-hidden`}
      >
        {/* Header */}
        <div
          className={`px-5 py-4 border-b border-slate-800 flex items-start justify-between gap-3 ${
            isWarning ? 'bg-amber-950/30' : 'bg-rose-950/30'
          }`}
        >
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${
                isWarning
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                  : 'bg-rose-500/15 border-rose-500/40 text-rose-400'
              }`}
            >
              {isWarning ? (
                <AlertTriangle className="w-4.5 h-4.5" />
              ) : (
                <Trash2 className="w-4.5 h-4.5" />
              )}
            </div>
            <div className="min-w-0">
              <h3 id="confirm-modal-title" className="text-sm font-bold text-white leading-snug">
                {title}
              </h3>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">{message}</p>
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            aria-label="Close confirmation dialog"
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0 cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        {(itemName || detail) && (
          <div className="px-5 py-3.5 space-y-2.5 bg-slate-950/50">
            {itemName && (
              <div className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs font-semibold text-slate-100 truncate">
                {itemName}
              </div>
            )}
            {detail && (
              <p className="text-[11px] text-slate-400 leading-relaxed">{detail}</p>
            )}
          </div>
        )}

        {/* Footer Actions */}
        <div className="px-5 py-3.5 bg-slate-950/80 border-t border-slate-800 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            autoFocus
            disabled={busy}
            onClick={onCancel}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
          >
            {cancelLabel}
          </button>

          {secondaryAction && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSecondaryClick()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors shadow-sm shadow-emerald-600/25 cursor-pointer disabled:opacity-60"
            >
              {busy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              <span>{secondaryAction.label}</span>
            </button>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleConfirmClick()}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-white text-xs font-semibold transition-colors shadow-sm cursor-pointer disabled:opacity-60 ${
              isWarning
                ? 'bg-rose-600 hover:bg-rose-500 shadow-rose-600/25'
                : 'bg-rose-600 hover:bg-rose-500 shadow-rose-600/25'
            }`}
          >
            {busy ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : isWarning ? (
              <AlertTriangle className="w-3.5 h-3.5" />
            ) : (
              <Trash2 className="w-3.5 h-3.5" />
            )}
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
