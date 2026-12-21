import React, { useState, useEffect, useRef } from 'react';
import {
  Timer,
  Play,
  Pause,
  RotateCcw,
  Trash2,
  Plus,
  Volume2,
  BellRing,
  Bell,
  CheckCircle2
} from 'lucide-react';
import { SoundType, TimerItem } from '../types/index.js';
import { playSound } from '../utils/sound.js';

interface TimerViewProps {
  timers: TimerItem[];
  requestedFocusTimer?: { timerId: string; nonce: number } | null;
  soundEnabled: boolean;
  onCreateTimer: (
    label: string,
    durationSeconds: number,
    soundType: SoundType,
    repeatAlarm: boolean,
    autoStart?: boolean
  ) => void;
  onStartTimer: (id: string) => void;
  onPauseTimer: (id: string) => void;
  onResetTimer: (id: string) => void;
  onRestartTimer: (id: string) => void;
  onExtendTimer: (id: string, extraSeconds: number) => void;
  onDeleteTimer: (id: string) => void;
  onUpdateTimerSound: (id: string, soundType: SoundType, repeatAlarm: boolean) => void;
}

const SOUND_OPTIONS: { id: SoundType; label: string }[] = [
  { id: 'executive_alert', label: 'Executive Double Alert' },
  { id: 'metallic_ding', label: 'Metallic Ding' },
  { id: 'harbor_bell', label: 'Harbor Brass Bell' },
  { id: 'singing_bowl', label: 'Tibetan Singing Bowl' },
  { id: 'soft_bell', label: 'Soft Bell Chime' },
  { id: 'chime', label: 'Standard Triple Chime' },
  { id: 'crystal_pulse', label: 'Crystal Pulse' },
  { id: 'sonar_ping', label: 'Sonar Radar Ping' },
  { id: 'marimba', label: 'Acoustic Marimba' },
  { id: 'celestial_harp', label: 'Celestial Harp' },
  { id: 'digital_pulse', label: 'Digital Pulse' },
  { id: 'deep_gong', label: 'Deep Gong' },
  { id: 'glass_ping', label: 'Glass Ping' },
  { id: 'retro_synth', label: 'Retro Arcade' }
];

const QUICK_PRESETS: { label: string; name: string; seconds: number }[] = [
  { label: '10s Test', name: 'Quick 10s Test', seconds: 10 },
  { label: '1 min', name: '1-Minute Timer', seconds: 60 },
  { label: '5 min', name: 'Short Break', seconds: 300 },
  { label: '10 min', name: '10-Minute Sprint', seconds: 600 },
  { label: '15 min', name: 'Standup Prep', seconds: 900 },
  { label: '25 min', name: 'Focus Block (25m)', seconds: 1500 },
  { label: '45 min', name: 'Deep Work (45m)', seconds: 2700 },
  { label: '60 min', name: '1-Hour Session', seconds: 3600 }
];

export function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const TimerView: React.FC<TimerViewProps> = ({
  timers,
  requestedFocusTimer,
  soundEnabled,
  onCreateTimer,
  onStartTimer,
  onPauseTimer,
  onResetTimer,
  onRestartTimer,
  onExtendTimer,
  onDeleteTimer,
  onUpdateTimerSound
}) => {
  const [label, setLabel] = useState('');
  const [hours, setHours] = useState('0');
  const [minutes, setMinutes] = useState('5');
  const [seconds, setSeconds] = useState('0');
  const [soundType, setSoundType] = useState<SoundType>('executive_alert');
  const [repeatAlarm, setRepeatAlarm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notifPermission, setNotifPermission] = useState<string>(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      return window.Notification.permission;
    }
    return 'unsupported';
  });

  const [focusedTimerId, setFocusedTimerId] = useState<string | null>(null);
  const timerCardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const lastHandledFocusNonceRef = useRef<number | null>(null);

  useEffect(() => {
    if (!requestedFocusTimer?.timerId) return;
    if (lastHandledFocusNonceRef.current === requestedFocusTimer.nonce) return;
    const exists = timers.some(t => t.id === requestedFocusTimer.timerId);
    if (!exists) return;

    lastHandledFocusNonceRef.current = requestedFocusTimer.nonce;
    setFocusedTimerId(requestedFocusTimer.timerId);

    const frameId = requestAnimationFrame(() => {
      const el = timerCardRefs.current[requestedFocusTimer.timerId];
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });

    const clearId = window.setTimeout(() => {
      setFocusedTimerId(prev => (prev === requestedFocusTimer.timerId ? null : prev));
    }, 4500);

    return () => {
      cancelAnimationFrame(frameId);
      window.clearTimeout(clearId);
    };
  }, [requestedFocusTimer, timers]);

  const completedTimers = timers.filter(t => t.status === 'completed');
  const runningTimers = timers.filter(t => t.status === 'running');

  const handleRequestBrowserNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const result = await window.Notification.requestPermission();
      setNotifPermission(result);
    } catch {
      // Ignore unsupported environment error
    }
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const h = Math.max(0, parseInt(hours || '0', 10) || 0);
    const m = Math.max(0, parseInt(minutes || '0', 10) || 0);
    const s = Math.max(0, parseInt(seconds || '0', 10) || 0);
    const totalSeconds = h * 3600 + m * 60 + s;

    if (totalSeconds <= 0) {
      setFormError('Duration must be at least 1 second.');
      return;
    }

    setFormError(null);
    const resolvedLabel = label.trim() || `${formatCountdown(totalSeconds)} Timer`;
    onCreateTimer(resolvedLabel, totalSeconds, soundType, repeatAlarm, true);
    setLabel('');
  };

  const handleQuickPresetStart = (preset: { name: string; seconds: number }) => {
    setFormError(null);
    onCreateTimer(preset.name, preset.seconds, soundType, repeatAlarm, true);
  };

  return (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100 overflow-y-auto">
      <div className="max-w-6xl w-full mx-auto p-4 sm:p-6 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800/80 pb-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              Countdown Timer
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Run focus sprints or quick timers that continue across tabs and notify with sound when hitting 00:00.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {notifPermission === 'default' && (
              <button
                type="button"
                onClick={handleRequestBrowserNotifications}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 rounded-xl transition-colors whitespace-nowrap"
              >
                <Bell className="w-3.5 h-3.5 text-amber-400" />
                <span>Enable Desktop Alerts</span>
              </button>
            )}
            {notifPermission === 'granted' && (
              <span className="inline-flex items-center gap-1.5 text-xs text-emerald-400 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Desktop alerts active</span>
              </span>
            )}
          </div>
        </div>

        {/* Completed Timers Banner (00:00 Hit) */}
        {completedTimers.length > 0 && (
          <div className="p-4 rounded-xl bg-rose-950/40 border border-rose-500/60 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BellRing className="w-4 h-4 text-rose-400 shrink-0 animate-attention-float" />
                <h2 className="text-sm font-semibold text-white">
                  Timer Hit Zero (00:00) — Time&apos;s Up
                </h2>
              </div>
              <span className="text-xs font-mono text-rose-300 tabular-nums">
                {completedTimers.length} {completedTimers.length === 1 ? 'timer' : 'timers'} completed
              </span>
            </div>

            <div className="divide-y divide-rose-500/20">
              {completedTimers.map(timer => (
                <div
                  key={`done-${timer.id}`}
                  className="py-2.5 first:pt-1 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-white truncate">{timer.label}</span>
                      <span className="text-xs font-mono font-semibold text-rose-300 tabular-nums">
                        00:00 / {formatCountdown(timer.durationSeconds)}
                      </span>
                    </div>
                    <p className="text-xs text-rose-200/85">
                      Countdown finished — acknowledge to silence or add time.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onExtendTimer(timer.id, 60)}
                      className="px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:text-white bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-lg transition-colors whitespace-nowrap"
                    >
                      +1 min
                    </button>
                    <button
                      type="button"
                      onClick={() => onRestartTimer(timer.id)}
                      className="px-2.5 py-1.5 text-xs font-medium text-indigo-200 hover:text-white bg-indigo-950/70 hover:bg-indigo-900 border border-indigo-700/60 rounded-lg transition-colors whitespace-nowrap"
                    >
                      Restart
                    </button>
                    <button
                      type="button"
                      onClick={() => onResetTimer(timer.id)}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded-lg transition-colors whitespace-nowrap"
                    >
                      Acknowledge
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Quick Presets & Custom Timer Builder */}
        <div className="p-4 sm:p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
            <div className="flex items-center gap-2">
              <Timer className="w-4 h-4 text-indigo-400 shrink-0" />
              <h2 className="text-sm font-semibold text-white">Start a Countdown Timer</h2>
            </div>
            <span className="text-xs text-slate-400 font-mono tabular-nums">
              {runningTimers.length} active · {!soundEnabled ? 'Audio muted' : 'Sound alert on'}
            </span>
          </div>

          {/* 1-Click Quick Start Presets */}
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-slate-400 block">Quick Start Presets</span>
            <div className="flex flex-wrap items-center gap-2">
              {QUICK_PRESETS.map(preset => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => handleQuickPresetStart(preset)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-950 hover:bg-indigo-600 text-slate-200 hover:text-white border border-slate-800 hover:border-indigo-500 rounded-lg transition-colors whitespace-nowrap tabular-nums cursor-pointer"
                >
                  <Play className="w-3 h-3" />
                  <span>{preset.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Custom Timer Form */}
          <form onSubmit={handleCreateSubmit} className="pt-2 border-t border-slate-800/80 space-y-3 text-xs">
            {formError && (
              <div className="p-2.5 rounded-lg bg-rose-950/60 border border-rose-800 text-rose-300">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-4 space-y-1">
                <label className="block font-medium text-slate-300">Timer Label</label>
                <input
                  type="text"
                  value={label}
                  onChange={e => setLabel(e.target.value)}
                  placeholder="e.g. Deep Focus, Standup Prep..."
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="md:col-span-3 grid grid-cols-3 gap-2">
                <div className="space-y-1">
                  <label className="block font-medium text-slate-400 text-[11px]">Hours</label>
                  <input
                    type="number"
                    min="0"
                    max="99"
                    value={hours}
                    onChange={e => setHours(e.target.value)}
                    className="w-full px-2.5 py-2 bg-slate-950 border border-slate-800 rounded-lg text-white font-mono tabular-nums text-center focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-medium text-slate-400 text-[11px]">Minutes</label>
                  <input
                    type="number"
                    min="0"
                    max="599"
                    value={minutes}
                    onChange={e => setMinutes(e.target.value)}
                    className="w-full px-2.5 py-2 bg-slate-950 border border-slate-800 rounded-lg text-white font-mono tabular-nums text-center focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-medium text-slate-400 text-[11px]">Seconds</label>
                  <input
                    type="number"
                    min="0"
                    max="59"
                    value={seconds}
                    onChange={e => setSeconds(e.target.value)}
                    className="w-full px-2.5 py-2 bg-slate-950 border border-slate-800 rounded-lg text-white font-mono tabular-nums text-center focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="md:col-span-3 space-y-1">
                <label className="block font-medium text-slate-300">Alert Sound at 00:00</label>
                <div className="flex items-center gap-1.5">
                  <select
                    value={soundType}
                    onChange={e => setSoundType(e.target.value as SoundType)}
                    className="flex-1 px-2.5 py-2 bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                  >
                    {SOUND_OPTIONS.map(opt => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => playSound(soundType)}
                    title="Preview alert sound"
                    className="p-2 bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white rounded-lg transition-colors shrink-0"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="md:col-span-2">
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>Start Timer</span>
                </button>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={repeatAlarm}
                onChange={e => setRepeatAlarm(e.target.checked)}
                className="rounded border-slate-700 bg-slate-950 text-indigo-600 focus:ring-indigo-500"
              />
              <span>Repeat sound alert every 4 seconds at 00:00 until acknowledged</span>
            </label>
          </form>
        </div>

        {/* Timers Grid */}
        {timers.length === 0 ? (
          <div className="p-10 rounded-xl bg-slate-900 border border-slate-800 text-center space-y-2">
            <Timer className="w-8 h-8 text-slate-600 mx-auto" />
            <p className="text-sm font-semibold text-white">No timers created yet</p>
            <p className="text-xs text-slate-400">
              Click any quick preset above or set a custom duration to start counting down.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {timers.map(timer => {
              const progressPct =
                timer.durationSeconds > 0
                  ? Math.max(0, Math.min(100, (timer.remainingSeconds / timer.durationSeconds) * 100))
                  : 0;
              const isCompleted = timer.status === 'completed';
              const isRunning = timer.status === 'running';
              const isPaused = timer.status === 'paused';

              const isFocused = focusedTimerId === timer.id;

              return (
                <div
                  key={timer.id}
                  ref={el => {
                    timerCardRefs.current[timer.id] = el;
                  }}
                  onClick={() => {
                    if (isFocused) setFocusedTimerId(null);
                  }}
                  className={`p-5 rounded-xl border flex flex-col justify-between gap-4 transition-all ${
                    isFocused
                      ? 'ring-2 ring-amber-400 border-amber-400 shadow-lg shadow-amber-500/20 bg-slate-900'
                      : isCompleted
                      ? 'bg-rose-950/35 border-rose-500/60'
                      : isRunning
                      ? 'bg-slate-900 border-indigo-500/60'
                      : 'bg-slate-900 border-slate-800'
                  }`}
                >
                  {/* Card Top */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-white truncate">{timer.label}</h3>
                      <div className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-1.5">
                        <span
                          className={
                            isCompleted
                              ? 'text-rose-400 font-semibold'
                              : isRunning
                              ? 'text-emerald-400 font-semibold'
                              : isPaused
                              ? 'text-amber-400 font-medium'
                              : 'text-slate-400'
                          }
                        >
                          {isCompleted
                            ? "Time's up (00:00)"
                            : isRunning
                            ? 'Running'
                            : isPaused
                            ? 'Paused'
                            : 'Ready'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          Total {formatCountdown(timer.durationSeconds)}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onDeleteTimer(timer.id)}
                      title="Delete timer"
                      className="p-1.5 text-slate-500 hover:text-rose-400 hover:bg-slate-800 rounded-lg transition-colors shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Large Countdown Display */}
                  <div className="space-y-2.5">
                    <div
                      className={`text-4xl font-bold font-mono tabular-nums tracking-tight ${
                        isCompleted
                          ? 'text-rose-400'
                          : isRunning
                          ? 'text-white'
                          : 'text-slate-200'
                      }`}
                    >
                      {formatCountdown(timer.remainingSeconds)}
                    </div>

                    <div className="h-1.5 w-full bg-slate-950 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-200 ${
                          isCompleted
                            ? 'bg-rose-500'
                            : isRunning
                            ? 'bg-indigo-500'
                            : isPaused
                            ? 'bg-amber-500'
                            : 'bg-slate-700'
                        }`}
                        style={{ width: `${isCompleted ? 100 : progressPct}%` }}
                      />
                    </div>
                  </div>

                  {/* Sound & Repeat Settings */}
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 border-t border-slate-800/70 pt-3">
                    <select
                      value={timer.soundType}
                      onChange={e =>
                        onUpdateTimerSound(timer.id, e.target.value as SoundType, timer.repeatAlarm)
                      }
                      aria-label={`Alert sound for ${timer.label}`}
                      className="bg-slate-950 border border-slate-800 rounded-md px-2 py-1 text-[11px] text-slate-300 focus:outline-none focus:border-indigo-500 max-w-[165px]"
                    >
                      {SOUND_OPTIONS.map(opt => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>

                    <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-400 hover:text-slate-200">
                      <input
                        type="checkbox"
                        checked={timer.repeatAlarm}
                        onChange={e =>
                          onUpdateTimerSound(timer.id, timer.soundType, e.target.checked)
                        }
                        className="rounded border-slate-700 bg-slate-950 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span>Repeat</span>
                    </label>
                  </div>

                  {/* Action Controls */}
                  <div className="flex items-center gap-2 pt-1">
                    {isRunning ? (
                      <button
                        type="button"
                        onClick={() => onPauseTimer(timer.id)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-amber-600 hover:bg-amber-500 text-white rounded-lg transition-colors whitespace-nowrap"
                      >
                        <Pause className="w-3.5 h-3.5" />
                        <span>Pause</span>
                      </button>
                    ) : isCompleted ? (
                      <button
                        type="button"
                        onClick={() => onRestartTimer(timer.id)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition-colors whitespace-nowrap"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Restart</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onStartTimer(timer.id)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition-colors whitespace-nowrap"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>{isPaused ? 'Resume' : 'Start'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onExtendTimer(timer.id, 60)}
                      title="Add 1 minute"
                      className="px-2.5 py-2 text-xs font-mono font-medium bg-slate-950 hover:bg-slate-800 text-slate-200 border border-slate-800 rounded-lg transition-colors whitespace-nowrap tabular-nums"
                    >
                      +1m
                    </button>

                    <button
                      type="button"
                      onClick={() => onResetTimer(timer.id)}
                      title={isCompleted ? 'Acknowledge & reset timer' : 'Reset timer'}
                      className={`p-2 rounded-lg border transition-colors ${
                        isCompleted
                          ? 'bg-rose-600 hover:bg-rose-500 text-white border-rose-500'
                          : 'bg-slate-950 hover:bg-slate-800 text-slate-300 hover:text-white border-slate-800'
                      }`}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
