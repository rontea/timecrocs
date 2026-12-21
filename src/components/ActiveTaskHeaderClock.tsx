import React, { useEffect, useRef, useState } from 'react';
import { Pause, Square, ChevronDown, FolderKanban } from 'lucide-react';
import { ProjectItem, ProjectTaskItem } from '../types/index.js';
import {
  formatTaskDurationClock,
  getProjectCurrentElapsedSeconds,
  getProjectDueStatus,
  getTaskCurrentElapsedSeconds
} from './ProjectsView.js';

interface ActiveTaskHeaderClockProps {
  projectTasks: ProjectTaskItem[];
  projects: ProjectItem[];
  onPauseTaskTimer: (taskId: string) => void;
  onEndTaskTimer: (taskId: string) => void;
  onPauseProjectRealtime?: (projectId: string) => void;
  onEndProjectRealtime?: (projectId: string) => void;
  onOpenProject: (projectId: string) => void;
  compact?: boolean;
}

export const ActiveTaskHeaderClock: React.FC<ActiveTaskHeaderClockProps> = ({
  projectTasks,
  projects,
  onPauseTaskTimer,
  onEndTaskTimer,
  onPauseProjectRealtime,
  onEndProjectRealtime,
  onOpenProject,
  compact = false
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const runningProjects = projects
    .filter(p => Boolean(p.timerStartedAtMs) && !p.archived && p.status !== 'completed')
    .sort((a, b) => (b.timerStartedAtMs || 0) - (a.timerStartedAtMs || 0));

  const runningTasks = projectTasks
    .filter(t => Boolean(t.timerStartedAtMs) && t.status !== 'done')
    .sort((a, b) => (b.timerStartedAtMs || 0) - (a.timerStartedAtMs || 0));

  const totalRunningCount = runningProjects.length + runningTasks.length;
  const hasRunning = totalRunningCount > 0;

  useEffect(() => {
    if (!hasRunning) {
      setIsOpen(false);
      return;
    }
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(id);
  }, [hasRunning]);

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

  if (!hasRunning) return null;

  const nowDate = new Date(nowMs);
  const primaryIsProject = runningProjects.length > 0;
  const primaryProjectItem = primaryIsProject ? runningProjects[0] : undefined;
  const primaryTaskItem = !primaryIsProject ? runningTasks[0] : undefined;

  const primaryTitle = primaryProjectItem ? primaryProjectItem.name : primaryTaskItem!.title;
  const primaryProjectId = primaryProjectItem
    ? primaryProjectItem.id
    : primaryTaskItem!.projectId;
  const primaryParentProj = primaryProjectItem
    ? primaryProjectItem
    : projects.find(p => p.id === primaryTaskItem!.projectId);

  const primaryElapsedSec = primaryProjectItem
    ? getProjectCurrentElapsedSeconds(primaryProjectItem, nowMs)
    : getTaskCurrentElapsedSeconds(primaryTaskItem!, nowMs);

  const primaryProjectDue = primaryProjectItem
    ? getProjectDueStatus(
        primaryProjectItem.hasDeadline === false ? undefined : primaryProjectItem.dueDate,
        primaryProjectItem.dueTime,
        nowDate,
        primaryProjectItem.nearDeadlineMinutes ??
          (primaryProjectItem.isFreeform && primaryProjectItem.dueTime ? 30 : 0)
      )
    : null;

  const isOverOrMissed = primaryProjectItem
    ? Boolean(primaryProjectDue?.isMissed)
    : primaryElapsedSec >= Math.max(60, (primaryTaskItem!.timeLimitMinutes || 30) * 60);
  const isNearDeadline = Boolean(primaryProjectDue?.isNearDeadline);

  const handlePausePrimary = () => {
    if (primaryProjectItem) {
      onPauseProjectRealtime?.(primaryProjectItem.id);
    } else if (primaryTaskItem) {
      onPauseTaskTimer(primaryTaskItem.id);
    }
  };

  const handleEndPrimary = () => {
    if (primaryProjectItem) {
      onEndProjectRealtime?.(primaryProjectItem.id);
    } else if (primaryTaskItem) {
      onEndTaskTimer(primaryTaskItem.id);
    }
  };

  return (
    <div className="relative shrink-0" ref={dropdownRef}>
      <div
        className={`flex items-center gap-1.5 rounded-lg border shadow-sm transition-colors ${
          isOverOrMissed
            ? 'bg-rose-950/60 border-rose-500/60 text-rose-100'
            : isNearDeadline
            ? 'bg-amber-950/60 border-amber-500/60 text-amber-100'
            : 'bg-emerald-950/50 border-emerald-500/45 text-emerald-100'
        } ${compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1 sm:py-1.5 text-xs'}`}
      >
        <button
          type="button"
          onClick={() => {
            if (totalRunningCount > 1) {
              setIsOpen(prev => !prev);
            } else {
              onOpenProject(primaryProjectId);
            }
          }}
          title={`${primaryTitle}${!primaryIsProject && primaryParentProj ? ` (${primaryParentProj.name})` : ''} · Elapsed: ${formatTaskDurationClock(primaryElapsedSec)}`}
          className="flex items-center gap-1.5 min-w-0 cursor-pointer"
        >
          <span className="relative flex items-center justify-center w-2 h-2 shrink-0">
            <span
              className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                isOverOrMissed
                  ? 'bg-rose-400'
                  : isNearDeadline
                  ? 'bg-amber-400'
                  : 'bg-emerald-400'
              }`}
            />
            <span
              className={`relative inline-flex rounded-full h-1.5 w-1.5 ${
                isOverOrMissed
                  ? 'bg-rose-500'
                  : isNearDeadline
                  ? 'bg-amber-400'
                  : 'bg-emerald-400'
              }`}
            />
          </span>

          {!compact && (
            <span className="hidden sm:inline font-medium text-slate-100 truncate max-w-[130px] lg:max-w-[170px]">
              {primaryTitle}
            </span>
          )}

          <span
            className={`font-mono font-bold tabular-nums tracking-tight ${
              isOverOrMissed
                ? 'text-rose-300'
                : isNearDeadline
                ? 'text-amber-300'
                : 'text-emerald-300'
            }`}
          >
            {!compact && (
              <span className="hidden xl:inline text-slate-400 font-normal mr-1">
                {primaryProjectItem ? 'Live' : 'Spent'}
              </span>
            )}
            {formatTaskDurationClock(primaryElapsedSec)}
          </span>

          {!compact && primaryProjectDue?.hasDeadline && (isNearDeadline || isOverOrMissed) && (
            <span
              className={`hidden lg:inline font-mono text-[10px] font-semibold tabular-nums ${
                isOverOrMissed ? 'text-rose-300' : 'text-amber-300'
              }`}
            >
              · {primaryProjectDue.label}
            </span>
          )}

          {totalRunningCount > 1 && (
            <span className="inline-flex items-center gap-0.5 text-[10px] font-mono font-semibold text-slate-300 ml-0.5">
              +{totalRunningCount - 1}
              <ChevronDown className="w-2.5 h-2.5" />
            </span>
          )}
        </button>

        {!compact && (
          <div className="flex items-center gap-1 pl-1.5 ml-0.5 border-l border-slate-700/80">
            {(!primaryIsProject || onPauseProjectRealtime) && (
              <button
                type="button"
                onClick={handlePausePrimary}
                title={primaryIsProject ? 'Pause running project clock' : 'Pause running task clock'}
                className="p-1 rounded bg-slate-900/80 hover:bg-amber-600 text-amber-300 hover:text-white transition-colors cursor-pointer"
              >
                <Pause className="w-3 h-3" />
              </button>
            )}
            {(!primaryIsProject || onEndProjectRealtime) && (
              <button
                type="button"
                onClick={handleEndPrimary}
                title={
                  primaryIsProject
                    ? 'End real-time project & move to Done List'
                    : 'End task & record completion date'
                }
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-semibold transition-colors cursor-pointer"
              >
                <Square className="w-2.5 h-2.5" />
                <span className="hidden md:inline">End</span>
              </button>
            )}
          </div>
        )}
      </div>

      {isOpen && totalRunningCount > 1 && (
        <div
          className={`absolute top-full mt-1.5 z-50 w-76 max-w-[calc(100vw-1rem)] rounded-xl bg-slate-900 border border-slate-800 shadow-2xl shadow-black/60 p-3 space-y-2 text-xs ${
            compact ? 'left-1/2 -translate-x-1/2 sm:left-auto sm:translate-x-0 sm:right-0' : 'right-0'
          }`}
        >
          <div className="flex items-center justify-between pb-1.5 border-b border-slate-800">
            <span className="font-semibold text-white">
              Running Real-Time Clocks ({totalRunningCount})
            </span>
            <span className="text-[11px] font-mono text-emerald-400">Live</span>
          </div>

          <div className="space-y-1.5 max-h-64 overflow-y-auto">
            {runningProjects.map(proj => {
              const elapsed = getProjectCurrentElapsedSeconds(proj, nowMs);
              const due = getProjectDueStatus(
                proj.hasDeadline === false ? undefined : proj.dueDate,
                proj.dueTime,
                nowDate,
                proj.nearDeadlineMinutes ?? (proj.isFreeform && proj.dueTime ? 30 : 0)
              );
              return (
                <div
                  key={`live-proj-${proj.id}`}
                  className="p-2 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-between gap-2"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onOpenProject(proj.id);
                      setIsOpen(false);
                    }}
                    className="min-w-0 text-left flex-1 cursor-pointer"
                  >
                    <div className="font-semibold text-white truncate">{proj.name}</div>
                    <div className="text-[11px] text-slate-400 flex items-center gap-1.5 font-mono tabular-nums mt-0.5">
                      <span
                        className="w-2 h-2 rounded-sm shrink-0"
                        style={{ backgroundColor: proj.color }}
                      />
                      <span>Project</span>
                      <span>·</span>
                      <span className="text-emerald-400 font-semibold">
                        {formatTaskDurationClock(elapsed)}
                      </span>
                      {due.hasDeadline && (due.isNearDeadline || due.isMissed) && (
                        <>
                          <span>·</span>
                          <span className={due.isMissed ? 'text-rose-400' : 'text-amber-300'}>
                            {due.label}
                          </span>
                        </>
                      )}
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    {onPauseProjectRealtime && (
                      <button
                        type="button"
                        onClick={() => onPauseProjectRealtime(proj.id)}
                        title="Pause"
                        className="p-1.5 rounded bg-slate-900 hover:bg-amber-600 text-amber-300 hover:text-white border border-slate-800 cursor-pointer"
                      >
                        <Pause className="w-3 h-3" />
                      </button>
                    )}
                    {onEndProjectRealtime && (
                      <button
                        type="button"
                        onClick={() => onEndProjectRealtime(proj.id)}
                        title="End Real-Time"
                        className="p-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                      >
                        <Square className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {runningTasks.map(task => {
              const elapsed = getTaskCurrentElapsedSeconds(task, nowMs);
              const proj = projects.find(p => p.id === task.projectId);
              return (
                <div
                  key={task.id}
                  className="p-2 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-between gap-2"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onOpenProject(task.projectId);
                      setIsOpen(false);
                    }}
                    className="min-w-0 text-left flex-1 cursor-pointer"
                  >
                    <div className="font-semibold text-white truncate">{task.title}</div>
                    <div className="text-[11px] text-slate-400 flex items-center gap-1.5 font-mono tabular-nums mt-0.5">
                      <FolderKanban className="w-3 h-3 text-indigo-400 shrink-0" />
                      <span className="truncate">{proj?.name || 'Project'}</span>
                      <span>·</span>
                      <span className="text-emerald-400 font-semibold">
                        {formatTaskDurationClock(elapsed)}
                      </span>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onPauseTaskTimer(task.id)}
                      title="Pause"
                      className="p-1.5 rounded bg-slate-900 hover:bg-amber-600 text-amber-300 hover:text-white border border-slate-800 cursor-pointer"
                    >
                      <Pause className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onEndTaskTimer(task.id)}
                      title="End & Complete"
                      className="p-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                    >
                      <Square className="w-3 h-3" />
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
