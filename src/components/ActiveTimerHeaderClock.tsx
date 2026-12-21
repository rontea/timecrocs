import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Pause, Plus, RotateCcw, Timer } from 'lucide-react';
import { TimerItem } from '../types/index.js';
import { formatCountdown } from './TimerView.js';

interface ActiveTimerHeaderClockProps {
  timers: TimerItem[];
  onPauseTimer: (id: string) => void;
  onRestartTimer: (id: string) => void;
  onResetTimer: (id: string) => void;
  onExtendTimer: (id: string, extraSeconds: number) => void;
  onOpenTimer: () => void;
  compact?: boolean;
}

function getLiveRemainingSeconds(timer: TimerItem, nowMs: number): number {
  if (timer.status === 'running' && timer.endTimeMs) {
    return Math.max(0, Math.ceil((timer.endTimeMs - nowMs) / 1000));
  }
  return Math.max(0, timer.remainingSeconds);
}

export const ActiveTimerHeaderClock: React.FC<ActiveTimerHeaderClockProps> = ({
  timers,
  onPauseTimer,
  onRestartTimer,
  onResetTimer,
  onExtendTimer,
  onOpenTimer,
  compact = false
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const activeTimers = timers
    .filter(t => t.status === 'running' || t.status === 'completed')
    .sort((a, b) => {
      if (a.status === 'completed' && b.status !== 'completed') return -1;
      if (a.status !== 'completed' && b.status === 'completed') return 1;
      return getLiveRemainingSeconds(a, nowMs) - getLiveRemainingSeconds(b, nowMs);
    });

  const hasActive = activeTimers.length > 0;
  const hasMultiple = activeTimers.length > 1;

  useEffect(() => {
    if (!hasActive) {
      setIsOpen(false);
      return;
    }
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), 250);
    return () => clearInterval(id);
  }, [hasActive]);

  useEffect(() => {
    if (!hasMultiple && isOpen) {
      setIsOpen(false);
    }
  }, [hasMultiple, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isOpen]);

  if (!hasActive) return null;

  const primaryTimer = activeTimers[0];
  const primaryRemaining = getLiveRemainingSeconds(primaryTimer, nowMs);
  const isCompleted = primaryTimer.status === 'completed' || primaryRemaining <= 0;

  return (
    <div className="relative shrink-0" ref={dropdownRef}>
      <div
        className={`flex items-center gap-1.5 rounded-lg border shadow-sm transition-colors ${
          isCompleted
            ? 'bg-rose-950/70 border-rose-500/70 text-rose-100'
            : 'bg-amber-950/50 border-amber-500/45 text-amber-100'
        } ${compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1 sm:py-1.5 text-xs'}`}
      >
        <button
          type="button"
          onClick={() => {
            if (hasMultiple) {
              setIsOpen(prev => !prev);
            } else {
              onOpenTimer();
            }
          }}
          title={
            hasMultiple
              ? `${activeTimers.length} active timers — click to view all`
              : `${primaryTimer.label} · ${isCompleted ? "Time's Up!" : `${formatCountdown(primaryRemaining)} remaining`}`
          }
          className="flex items-center gap-1.5 min-w-0 cursor-pointer"
        >
          <span className="relative flex items-center justify-center w-2 h-2 shrink-0">
            <span
              className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                isCompleted ? 'bg-rose-400' : 'bg-amber-400'
              }`}
            />
            <span
              className={`relative inline-flex rounded-full h-1.5 w-1.5 ${
                isCompleted ? 'bg-rose-500' : 'bg-amber-400'
              }`}
            />
          </span>

          <Timer
            className={`w-3.5 h-3.5 shrink-0 ${
              isCompleted ? 'text-rose-300' : 'text-amber-300'
            }`}
          />

          {!compact && (
            <span className="hidden sm:inline font-medium text-slate-100 truncate max-w-[130px] lg:max-w-[170px]">
              {primaryTimer.label}
            </span>
          )}

          <span
            className={`font-mono font-bold tabular-nums tracking-tight ${
              isCompleted ? 'text-rose-300' : 'text-amber-300'
            }`}
          >
            {formatCountdown(primaryRemaining)}
          </span>

          {hasMultiple && (
            <span className="inline-flex items-center gap-0.5 text-[10px] font-mono font-semibold text-slate-200 bg-slate-900/80 border border-slate-700/80 rounded px-1 py-0.2 ml-0.5">
              +{activeTimers.length - 1}
              <ChevronDown
                className={`w-2.5 h-2.5 transition-transform ${isOpen ? 'rotate-180' : ''}`}
              />
            </span>
          )}
        </button>

        {!compact && (
          <div className="flex items-center gap-1 pl-1.5 ml-0.5 border-l border-slate-700/80">
            {isCompleted ? (
              <button
                type="button"
                onClick={() => onRestartTimer(primaryTimer.id)}
                title="Restart timer"
                className="p-1 rounded bg-slate-900/80 hover:bg-amber-600 text-amber-300 hover:text-white transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onPauseTimer(primaryTimer.id)}
                title="Pause countdown timer"
                className="p-1 rounded bg-slate-900/80 hover:bg-amber-600 text-amber-300 hover:text-white transition-colors cursor-pointer"
              >
                <Pause className="w-3 h-3" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onResetTimer(primaryTimer.id)}
              title={isCompleted ? 'Dismiss & reset timer' : 'Reset timer'}
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-white text-[10px] font-semibold transition-colors cursor-pointer ${
                isCompleted
                  ? 'bg-rose-600 hover:bg-rose-500'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
              }`}
            >
              <RotateCcw className="w-2.5 h-2.5" />
              <span className="hidden md:inline">{isCompleted ? 'Dismiss' : 'Reset'}</span>
            </button>
          </div>
        )}
      </div>

      {isOpen && hasMultiple && (
        <div
          className={`absolute top-full mt-1.5 z-50 w-72 sm:w-80 max-w-[calc(100vw-1rem)] rounded-xl bg-slate-900 border border-slate-800 shadow-2xl shadow-black/60 p-3 space-y-2 text-xs ${
            compact ? 'left-1/2 -translate-x-1/2 sm:left-auto sm:translate-x-0 sm:right-0' : 'right-0'
          }`}
        >
          <div className="flex items-center justify-between pb-1.5 border-b border-slate-800">
            <span className="font-semibold text-white flex items-center gap-1.5">
              <Timer className="w-3.5 h-3.5 text-amber-400" />
              Active Timers ({activeTimers.length})
            </span>
            <button
              type="button"
              onClick={() => {
                onOpenTimer();
                setIsOpen(false);
              }}
              className="text-[11px] font-medium text-amber-400 hover:text-amber-300 transition-colors cursor-pointer"
            >
              Open Timer Tab
            </button>
          </div>

          <div className="space-y-1.5 max-h-64 overflow-y-auto">
            {activeTimers.map(timer => {
              const rem = getLiveRemainingSeconds(timer, nowMs);
              const timerCompleted = timer.status === 'completed' || rem <= 0;
              return (
                <div
                  key={timer.id}
                  className={`p-2 rounded-lg border flex items-center justify-between gap-2 ${
                    timerCompleted
                      ? 'bg-rose-950/40 border-rose-500/50'
                      : 'bg-slate-950 border-slate-800'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onOpenTimer();
                      setIsOpen(false);
                    }}
                    className="min-w-0 text-left flex-1 cursor-pointer"
                  >
                    <div className="font-semibold text-white truncate">{timer.label}</div>
                    <div className="text-[11px] text-slate-400 flex items-center gap-1.5 font-mono tabular-nums mt-0.5">
                      <span
                        className={`font-bold ${
                          timerCompleted ? 'text-rose-300' : 'text-amber-300'
                        }`}
                      >
                        {formatCountdown(rem)}
                      </span>
                      <span>·</span>
                      <span className={timerCompleted ? 'text-rose-400' : 'text-slate-400'}>
                        {timerCompleted ? "Time's Up" : 'Running'}
                      </span>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onExtendTimer(timer.id, 60)}
                      title="Add 1 minute"
                      className="inline-flex items-center px-1.5 py-1 rounded bg-slate-900 hover:bg-indigo-600 text-slate-300 hover:text-white border border-slate-800 text-[10px] font-mono font-semibold transition-colors cursor-pointer"
                    >
                      <Plus className="w-2.5 h-2.5 mr-0.5" />
                      1m
                    </button>
                    {timerCompleted ? (
                      <button
                        type="button"
                        onClick={() => onRestartTimer(timer.id)}
                        title="Restart timer"
                        className="p-1.5 rounded bg-slate-900 hover:bg-amber-600 text-amber-300 hover:text-white border border-slate-800 transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onPauseTimer(timer.id)}
                        title="Pause timer"
                        className="p-1.5 rounded bg-slate-900 hover:bg-amber-600 text-amber-300 hover:text-white border border-slate-800 transition-colors cursor-pointer"
                      >
                        <Pause className="w-3 h-3" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onResetTimer(timer.id)}
                      title={timerCompleted ? 'Dismiss alarm' : 'Reset timer'}
                      className={`px-2 py-1 rounded text-[10px] font-semibold transition-colors cursor-pointer ${
                        timerCompleted
                          ? 'bg-rose-600 hover:bg-rose-500 text-white'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                      }`}
                    >
                      {timerCompleted ? 'Dismiss' : 'Reset'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
