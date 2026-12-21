import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  FileText,
  GripHorizontal,
  Minimize2,
  Minus,
  Plus,
  StickyNote,
  X
} from 'lucide-react';
import { QuickTempNote, StickyColor } from '../types/index.js';
import { ConfirmModal } from './ConfirmModal.js';

export interface QuickNoteTriggerProps {
  count: number;
  onCreateQuickNote: () => void;
  compact?: boolean;
}

export const QuickNoteTriggerButton: React.FC<QuickNoteTriggerProps> = ({
  count,
  onCreateQuickNote,
  compact = false
}) => {
  return (
    <button
      type="button"
      onClick={onCreateQuickNote}
      aria-label="New quick temp note"
      title={
        count > 0
          ? `New Quick Temp Note (${count} temp note${count === 1 ? '' : 's'} needing attention)`
          : 'New Quick Temp Note (Needs Attention)'
      }
      className={`relative inline-flex items-center justify-center gap-1 rounded-lg border transition-colors cursor-pointer shrink-0 ${
        compact ? 'p-1.5' : 'px-2.5 py-2'
      } ${
        count > 0
          ? 'bg-amber-950/60 text-amber-300 border-amber-700/70 hover:bg-amber-900/70 hover:text-amber-100'
          : 'bg-slate-900 text-amber-300 border-slate-800 hover:text-amber-200 hover:bg-slate-800 hover:border-slate-700'
      }`}
    >
      <StickyNote className="w-3.5 h-3.5 shrink-0" />
      {!compact && (
        <span className="hidden xl:inline text-xs font-medium whitespace-nowrap">
          Quick Note
        </span>
      )}
      <Plus className="w-3 h-3 opacity-80 hidden sm:inline shrink-0" />
      {count > 0 && (
        <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold font-mono tabular-nums flex items-center justify-center shadow-sm ring-2 ring-slate-950">
          {count > 9 ? '9+' : count}
        </span>
      )}
    </button>
  );
};

interface QuickNotePaletteTheme {
  id: StickyColor;
  label: string;
  dot: string;
  cardBg: string;
  headerBg: string;
  border: string;
  tabBg: string;
  tabBorder: string;
}

const QUICK_NOTE_THEMES: Record<StickyColor, QuickNotePaletteTheme> = {
  yellow: {
    id: 'yellow',
    label: 'Canary Yellow',
    dot: 'bg-amber-400',
    cardBg: 'bg-slate-900/95',
    headerBg: 'bg-amber-950/80',
    border: 'border-amber-500/50',
    tabBg: 'bg-amber-950/95 hover:bg-amber-900/95 text-amber-100',
    tabBorder: 'border-amber-500/60'
  },
  green: {
    id: 'green',
    label: 'Mint Lime',
    dot: 'bg-emerald-400',
    cardBg: 'bg-slate-900/95',
    headerBg: 'bg-emerald-950/80',
    border: 'border-emerald-500/50',
    tabBg: 'bg-emerald-950/95 hover:bg-emerald-900/95 text-emerald-100',
    tabBorder: 'border-emerald-500/60'
  },
  blue: {
    id: 'blue',
    label: 'Sky Blue',
    dot: 'bg-sky-400',
    cardBg: 'bg-slate-900/95',
    headerBg: 'bg-sky-950/80',
    border: 'border-sky-500/50',
    tabBg: 'bg-sky-950/95 hover:bg-sky-900/95 text-sky-100',
    tabBorder: 'border-sky-500/60'
  },
  pink: {
    id: 'pink',
    label: 'Neon Rose',
    dot: 'bg-rose-400',
    cardBg: 'bg-slate-900/95',
    headerBg: 'bg-rose-950/80',
    border: 'border-rose-500/50',
    tabBg: 'bg-rose-950/95 hover:bg-rose-900/95 text-rose-100',
    tabBorder: 'border-rose-500/60'
  },
  purple: {
    id: 'purple',
    label: 'Lavender Purple',
    dot: 'bg-purple-400',
    cardBg: 'bg-slate-900/95',
    headerBg: 'bg-purple-950/80',
    border: 'border-purple-500/50',
    tabBg: 'bg-purple-950/95 hover:bg-purple-900/95 text-purple-100',
    tabBorder: 'border-purple-500/60'
  },
  orange: {
    id: 'orange',
    label: 'Warm Tangerine',
    dot: 'bg-orange-400',
    cardBg: 'bg-slate-900/95',
    headerBg: 'bg-orange-950/80',
    border: 'border-orange-500/50',
    tabBg: 'bg-orange-950/95 hover:bg-orange-900/95 text-orange-100',
    tabBorder: 'border-orange-500/60'
  },
  dark: {
    id: 'dark',
    label: 'Slate Minimal',
    dot: 'bg-slate-400',
    cardBg: 'bg-slate-900/95',
    headerBg: 'bg-slate-950/90',
    border: 'border-slate-600/70',
    tabBg: 'bg-slate-900/95 hover:bg-slate-800/95 text-slate-100',
    tabBorder: 'border-slate-600/80'
  }
};

const COLOR_ORDER: StickyColor[] = ['yellow', 'green', 'blue', 'pink', 'purple', 'orange', 'dark'];
const CARD_WIDTH = 344;

function clampCoords(x: number, y: number): { x: number; y: number } {
  if (typeof window === 'undefined') return { x, y };
  const maxX = Math.max(8, window.innerWidth - Math.min(CARD_WIDTH, window.innerWidth - 16) - 8);
  const maxY = Math.max(8, window.innerHeight - 64);
  return {
    x: Math.min(Math.max(8, x), maxX),
    y: Math.min(Math.max(8, y), maxY)
  };
}

interface FloatingQuickNoteCardProps {
  note: QuickTempNote;
  isNewest: boolean;
  onUpdate: (id: string, patch: Partial<QuickTempNote>) => void;
  onFocus: (id: string) => void;
  onMinimize: (id: string) => void;
  onRequestClose: (id: string) => void;
  onDone: (id: string) => Promise<void>;
}

const FloatingQuickNoteCard: React.FC<FloatingQuickNoteCardProps> = ({
  note,
  isNewest,
  onUpdate,
  onFocus,
  onMinimize,
  onRequestClose,
  onDone
}) => {
  const theme = QUICK_NOTE_THEMES[note.color] || QUICK_NOTE_THEMES.yellow;
  const [isDragging, setIsDragging] = useState(false);
  const [isSavingDone, setIsSavingDone] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  useEffect(() => {
    if (isNewest && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [isNewest]);

  useEffect(() => {
    const handleResize = () => {
      const clamped = clampCoords(note.x, note.y);
      if (clamped.x !== note.x || clamped.y !== note.y) {
        onUpdate(note.id, clamped);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [note.id, note.x, note.y, onUpdate]);

  const handleDragPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    onFocus(note.id);
    setIsDragging(true);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: note.x,
      origY: note.y
    };

    const handlePointerMove = (moveEvent: PointerEvent) => {
      if (!dragRef.current) return;
      const dx = moveEvent.clientX - dragRef.current.startX;
      const dy = moveEvent.clientY - dragRef.current.startY;
      const clamped = clampCoords(dragRef.current.origX + dx, dragRef.current.origY + dy);
      onUpdate(note.id, clamped);
    };

    const handlePointerUp = () => {
      dragRef.current = null;
      setIsDragging(false);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
  };

  const hasContent = Boolean(note.title.trim() || note.content.trim());

  const handleDoneClick = async () => {
    if (!hasContent || isSavingDone) return;
    setIsSavingDone(true);
    try {
      await onDone(note.id);
    } finally {
      setIsSavingDone(false);
    }
  };

  const clampedPos = clampCoords(note.x, note.y);

  return (
    <div
      onMouseDown={() => onFocus(note.id)}
      style={{
        left: `${clampedPos.x}px`,
        top: `${clampedPos.y}px`,
        zIndex: isDragging ? 49 : 42 + Math.min(Math.max(0, note.zIndex), 6)
      }}
      className={`fixed w-[min(344px,calc(100vw-16px))] rounded-2xl border ${theme.border} ${theme.cardBg} backdrop-blur-xl shadow-2xl shadow-black/60 flex flex-col overflow-hidden transition-shadow ${
        isDragging ? 'ring-2 ring-amber-400/70 shadow-amber-950/40' : ''
      }`}
    >
      {/* Draggable Header Bar */}
      <div
        onPointerDown={handleDragPointerDown}
        className={`px-3 py-2 ${theme.headerBg} border-b ${theme.border} flex items-center justify-between gap-2 select-none ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <GripHorizontal className="w-3.5 h-3.5 text-slate-300/70 shrink-0" />
          <span className={`w-2 h-2 rounded-full ${theme.dot} animate-pulse shrink-0`} />
          <span className="text-[11px] font-bold tracking-wide text-white truncate">
            Quick Temp Note
          </span>
          <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold uppercase tracking-wider bg-amber-500/20 text-amber-200 border border-amber-400/30 shrink-0">
            Attention
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onMinimize(note.id)}
            title="Minimize to bottom tab"
            aria-label="Minimize quick note"
            className="p-1 rounded-md text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onRequestClose(note.id)}
            title="Close temp quick note"
            aria-label="Close quick note"
            className="p-1 rounded-md text-slate-300 hover:text-rose-300 hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Temp Notice Banner */}
      <div className="px-3 py-1 bg-slate-950/70 border-b border-slate-800/80 flex items-center justify-between gap-2 text-[10px] text-slate-400">
        <span>Not in Notes &amp; Sticky yet — temporary capture</span>
        <span className="font-mono text-amber-300/90 shrink-0">
          {note.targetType === 'sticky' ? '→ Sticky' : '→ Doc'}
        </span>
      </div>

      {/* Editable Content */}
      <div className="p-3 space-y-2">
        <input
          type="text"
          value={note.title}
          onChange={e => onUpdate(note.id, { title: e.target.value })}
          maxLength={300}
          placeholder="Title (optional)..."
          className="w-full px-2.5 py-1.5 text-xs font-semibold bg-slate-950/80 border border-slate-800 focus:border-amber-500/70 rounded-lg text-white placeholder:text-slate-500 outline-none transition-colors"
        />

        <textarea
          ref={textareaRef}
          value={note.content}
          onChange={e => onUpdate(note.id, { content: e.target.value })}
          maxLength={20000}
          rows={5}
          placeholder="Capture temp note needing attention... Minimize to tab below or click Done to move to Notes & Sticky."
          className="w-full px-2.5 py-2 text-xs leading-relaxed bg-slate-950/80 border border-slate-800 focus:border-amber-500/70 rounded-lg text-slate-100 placeholder:text-slate-500 outline-none resize-y min-h-[96px] max-h-[280px] transition-colors"
        />
      </div>

      {/* Footer Controls */}
      <div className="px-3 py-2.5 bg-slate-950/80 border-t border-slate-800/80 flex items-center justify-between gap-2">
        {/* Left: Done -> Move to Notes & Sticky + Color Dots + Type Toggle */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            disabled={!hasContent || isSavingDone}
            onClick={() => void handleDoneClick()}
            title="Done · Move to Notes & Sticky"
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold transition-all whitespace-nowrap shrink-0 ${
              hasContent && !isSavingDone
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm shadow-emerald-600/30 cursor-pointer'
                : 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed'
            }`}
          >
            <CheckCircle2 className="w-3 h-3" />
            <span>{isSavingDone ? 'Moving...' : 'Done'}</span>
          </button>

          {/* Color Dots */}
          <div className="flex items-center gap-1 shrink-0" title="Color when moved to Notes & Sticky">
            {COLOR_ORDER.map(colorId => {
              const t = QUICK_NOTE_THEMES[colorId];
              const selected = note.color === colorId;
              return (
                <button
                  key={colorId}
                  type="button"
                  onClick={() => onUpdate(note.id, { color: colorId })}
                  title={t.label}
                  className={`w-3 h-3 rounded-full ${t.dot} transition-transform cursor-pointer ${
                    selected ? 'ring-2 ring-white ring-offset-1 ring-offset-slate-950 scale-110' : 'opacity-65 hover:opacity-100'
                  }`}
                />
              );
            })}
          </div>

          {/* Target Type Toggle */}
          <button
            type="button"
            onClick={() =>
              onUpdate(note.id, {
                targetType: note.targetType === 'sticky' ? 'document' : 'sticky'
              })
            }
            title="Choose whether Done converts this to a Sticky Note or Rich Document"
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] font-medium text-slate-300 cursor-pointer shrink-0"
          >
            {note.targetType === 'sticky' ? (
              <>
                <StickyNote className="w-2.5 h-2.5 text-amber-400" />
                <span>Sticky</span>
              </>
            ) : (
              <>
                <FileText className="w-2.5 h-2.5 text-sky-400" />
                <span>Doc</span>
              </>
            )}
          </button>
        </div>

        {/* Right: Minimize Icon -> Tab to Bottom of Page */}
        <button
          type="button"
          onClick={() => onMinimize(note.id)}
          title="Minimize & tab to bottom of page"
          aria-label="Minimize quick note to bottom tab"
          className="inline-flex items-center justify-center p-1.5 rounded-lg bg-slate-900 hover:bg-amber-950/80 text-amber-300 hover:text-amber-100 border border-slate-700/80 hover:border-amber-500/60 transition-colors shrink-0 cursor-pointer"
        >
          <Minimize2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

export interface QuickNoteFloatingLayerProps {
  notes: QuickTempNote[];
  newestNoteId: string | null;
  onCreateQuickNote?: () => void;
  onUpdateNote: (id: string, patch: Partial<QuickTempNote>) => void;
  onFocusNote: (id: string) => void;
  onMinimizeNote: (id: string) => void;
  onRestoreNote: (id: string) => void;
  onDiscardNote: (id: string) => void;
  onDoneMoveToNotes: (id: string) => Promise<void>;
}

export const QuickNoteFloatingLayer: React.FC<QuickNoteFloatingLayerProps> = ({
  notes,
  newestNoteId,
  onCreateQuickNote,
  onUpdateNote,
  onFocusNote,
  onMinimizeNote,
  onRestoreNote,
  onDiscardNote,
  onDoneMoveToNotes
}) => {
  const [pendingCloseNoteId, setPendingCloseNoteId] = useState<string | null>(null);
  const [savingTabId, setSavingTabId] = useState<string | null>(null);

  const pendingCloseNote = pendingCloseNoteId
    ? notes.find(n => n.id === pendingCloseNoteId) || null
    : null;
  const pendingCloseHasContent = Boolean(
    pendingCloseNote && (pendingCloseNote.title.trim() || pendingCloseNote.content.trim())
  );
  const pendingCloseLabel = pendingCloseNote
    ? pendingCloseNote.title.trim() ||
      pendingCloseNote.content.trim().split('\n')[0]?.slice(0, 60) ||
      'Untitled Quick Temp Note'
    : '';

  const openNotes = notes.filter(n => !n.minimized);
  const topOpenNoteId =
    openNotes.length > 0
      ? openNotes.reduce((top, cur) => ((cur.zIndex || 0) >= (top.zIndex || 0) ? cur : top), openNotes[0]).id
      : null;

  const handleBottomTabClick = (note: QuickTempNote) => {
    if (note.minimized) {
      onRestoreNote(note.id);
      return;
    }
    if (topOpenNoteId === note.id) {
      onMinimizeNote(note.id);
    } else {
      onFocusNote(note.id);
    }
  };

  const handleTabDoneClick = async (noteId: string) => {
    if (savingTabId === noteId) return;
    setSavingTabId(noteId);
    try {
      await onDoneMoveToNotes(noteId);
    } finally {
      setSavingTabId(null);
    }
  };

  return (
    <>
      {/* Hovering Draggable Quick Notes */}
      {openNotes.map(note => (
        <FloatingQuickNoteCard
          key={note.id}
          note={note}
          isNewest={note.id === newestNoteId}
          onUpdate={onUpdateNote}
          onFocus={onFocusNote}
          onMinimize={onMinimizeNote}
          onRequestClose={id => setPendingCloseNoteId(id)}
          onDone={onDoneMoveToNotes}
        />
      ))}

      {/* Persistent Bottom Tab Bar for All Created Quick Temp Notes */}
      {notes.length > 0 && (
        <div
          aria-label="Quick temp note tabs"
          className="fixed bottom-0 right-3 left-3 sm:left-auto z-[48] flex flex-wrap-reverse items-end justify-end gap-1.5 pointer-events-none"
        >
          {notes.map(note => {
            const theme = QUICK_NOTE_THEMES[note.color] || QUICK_NOTE_THEMES.yellow;
            const previewLabel =
              note.title.trim() ||
              note.content.trim().split('\n')[0]?.slice(0, 36) ||
              'Quick Temp Note';
            const hasContent = Boolean(note.title.trim() || note.content.trim());
            const isTopOpen = !note.minimized && topOpenNoteId === note.id;

            return (
              <div
                key={note.id}
                className={`pointer-events-auto flex items-center gap-1.5 px-2.5 py-1.5 rounded-t-xl border border-b-0 ${theme.tabBorder} ${theme.tabBg} shadow-2xl shadow-black/70 max-w-[260px] transition-all ${
                  !note.minimized
                    ? isTopOpen
                      ? 'ring-1 ring-amber-400/70 pb-2'
                      : 'ring-1 ring-white/20'
                    : 'opacity-90 hover:opacity-100'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleBottomTabClick(note)}
                  title={
                    note.minimized
                      ? 'Click to restore floating quick note'
                      : isTopOpen
                      ? 'Click to minimize to tab'
                      : 'Click to bring quick note to front'
                  }
                  className="flex items-center gap-1.5 min-w-0 flex-1 text-left cursor-pointer"
                >
                  <span
                    className={`w-2 h-2 rounded-full ${theme.dot} ${
                      note.minimized ? 'animate-pulse' : ''
                    } shrink-0`}
                  />
                  <span className="text-xs font-semibold truncate">{previewLabel}</span>
                  <span className="text-[9px] font-mono uppercase px-1 py-0.2 rounded bg-black/35 text-amber-200 shrink-0">
                    {note.minimized ? 'Tab' : 'Open'}
                  </span>
                </button>

                {hasContent && (
                  <button
                    type="button"
                    disabled={savingTabId === note.id}
                    onClick={() => void handleTabDoneClick(note.id)}
                    title="Done · Move to Notes & Sticky"
                    aria-label="Move quick note to Notes and Sticky"
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-600/90 hover:bg-emerald-500 text-white text-[10px] font-semibold transition-colors shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    <span className="hidden sm:inline">Done</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setPendingCloseNoteId(note.id)}
                  title="Close temp quick note"
                  aria-label="Close quick note"
                  className="p-0.5 rounded hover:bg-white/15 text-slate-300 hover:text-rose-300 transition-colors shrink-0 cursor-pointer flex items-center"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })}

          {onCreateQuickNote && (
            <button
              type="button"
              onClick={onCreateQuickNote}
              title="New Quick Temp Note"
              aria-label="New Quick Temp Note"
              className="pointer-events-auto flex items-center justify-center px-2 py-1.5 rounded-t-xl border border-b-0 border-amber-500/50 bg-slate-900/95 hover:bg-amber-950/90 text-amber-300 hover:text-amber-100 shadow-xl cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Warning Modal When Closing Quick Temp Note */}
      <ConfirmModal
        isOpen={Boolean(pendingCloseNote)}
        variant="warning"
        title="Close Quick Temp Note?"
        itemName={pendingCloseLabel}
        message={
          pendingCloseHasContent
            ? 'Closing this temporary quick note will permanently discard its content. It has not been moved to Notes & Sticky yet.'
            : 'Are you sure you want to close and discard this temporary quick note?'
        }
        detail={
          pendingCloseHasContent
            ? 'You can keep it open, move it into Notes & Sticky now, or discard it permanently.'
            : undefined
        }
        cancelLabel="Keep Open"
        confirmLabel="Close & Discard"
        secondaryAction={
          pendingCloseNote && pendingCloseHasContent
            ? {
                label: 'Move to Notes & Sticky',
                onClick: async () => {
                  const targetId = pendingCloseNote.id;
                  await onDoneMoveToNotes(targetId);
                  setPendingCloseNoteId(null);
                }
              }
            : undefined
        }
        onCancel={() => setPendingCloseNoteId(null)}
        onConfirm={() => {
          if (pendingCloseNote) {
            onDiscardNote(pendingCloseNote.id);
          }
          setPendingCloseNoteId(null);
        }}
      />
    </>
  );
};
