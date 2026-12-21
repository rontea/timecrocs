import React, { useEffect, useMemo, useRef, useState } from 'react';
import { format } from 'date-fns';
import {
  FolderKanban,
  Plus,
  CalendarClock,
  Clock,
  Hourglass,
  CheckCircle2,
  Circle,
  Play,
  Pause,
  Square,
  RotateCcw,
  Trash2,
  Edit3,
  Bell,
  BellRing,
  Flag,
  Layers,
  CalendarRange,
  ListTodo,
  AlertTriangle,
  Volume2,
  Search,
  X,
  ArrowUp,
  ArrowDown,
  Archive,
  ArchiveRestore,
  LayoutGrid,
  List,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  GitBranch,
  Target,
  Map as MapIcon,
  ArrowLeft,
  CheckSquare,
  ExternalLink
} from 'lucide-react';
import {
  ProjectItem,
  WorkChunkItem,
  ProjectTaskItem,
  ProjectSubtaskItem,
  ProjectPriority,
  ProjectStatus,
  WorkChunkStatus,
  ProjectTaskStatus,
  SoundType
} from '../types/index.js';
import { playSound } from '../utils/sound.js';
import {
  computeProjectMetrics,
  computeWorkChunkMetrics,
  computeTaskProgress,
  getSubtaskSummary,
  getWorkChunksForProject,
  getTasksForWorkChunk,
  getUnassignedTasksForProject
} from '../utils/projectProgress.js';
import { ProjectRoadmapView } from './ProjectRoadmapView.js';
import { ConfirmModal } from './ConfirmModal.js';
import { DatePickerField, TimePickerField, DateTimePickerField } from './DateTimePickerFields.js';

interface ProjectsViewProps {
  projects: ProjectItem[];
  workChunks: WorkChunkItem[];
  projectTasks: ProjectTaskItem[];
  soundEnabled: boolean;
  initialSelectedProjectId?: string;
  requestedWorkspaceView?: {
    view: 'dashboard' | 'details' | 'roadmap' | 'done';
    projectId?: string;
    taskId?: string;
    nonce: number;
  } | null;
  onSaveProject: (project: ProjectItem) => Promise<void> | void;
  onDeleteProject: (id: string) => Promise<boolean | void> | void;
  onSaveWorkChunk: (chunk: WorkChunkItem) => Promise<void> | void;
  onDeleteWorkChunk: (id: string) => Promise<boolean | void> | void;
  onReorderWorkChunks: (chunks: WorkChunkItem[]) => Promise<void> | void;
  onSaveProjectTask: (task: ProjectTaskItem) => Promise<void> | void;
  onDeleteProjectTask: (id: string) => Promise<boolean | void> | void;
  onStartTaskTimer: (taskId: string) => void;
  onPauseTaskTimer: (taskId: string) => void;
  onEndTaskTimer: (taskId: string) => void;
  onResetTaskTimer: (taskId: string) => void;
  onExtendTaskTimeLimit: (taskId: string, extraMinutes: number) => void;
  onStartProjectRealtime?: (projectId: string) => void;
  onPauseProjectRealtime?: (projectId: string) => void;
  onEndProjectRealtime?: (projectId: string) => void;
}

const PROJECT_COLORS = [
  '#6366F1',
  '#10B981',
  '#06B6D4',
  '#F59E0B',
  '#EC4899',
  '#8B5CF6',
  '#EF4444'
];

const SOUND_OPTIONS: { id: SoundType; label: string }[] = [
  { id: 'executive_alert', label: 'Executive Double Alert' },
  { id: 'metallic_ding', label: 'Metallic Ding' },
  { id: 'soft_bell', label: 'Soft Bell Chime' },
  { id: 'chime', label: 'Triple Chime' },
  { id: 'crystal_pulse', label: 'Crystal Pulse' },
  { id: 'sonar_ping', label: 'Sonar Radar Ping' },
  { id: 'harbor_bell', label: 'Harbor Brass Bell' },
  { id: 'singing_bowl', label: 'Tibetan Singing Bowl' },
  { id: 'marimba', label: 'Acoustic Marimba' }
];

const PRIORITY_META: Record<ProjectPriority, { label: string; textClass: string }> = {
  urgent: { label: 'Urgent', textClass: 'text-rose-400' },
  high: { label: 'High', textClass: 'text-amber-400' },
  medium: { label: 'Medium', textClass: 'text-sky-400' },
  low: { label: 'Low', textClass: 'text-slate-400' }
};

const STATUS_META: Record<ProjectStatus, { label: string; textClass: string }> = {
  planning: { label: 'Planning', textClass: 'text-sky-400' },
  active: { label: 'In Progress', textClass: 'text-emerald-400' },
  on_hold: { label: 'On Hold', textClass: 'text-amber-400' },
  completed: { label: 'Completed', textClass: 'text-slate-400' }
};

const CHUNK_STATUS_META: Record<WorkChunkStatus, { label: string; textClass: string; barClass: string }> = {
  todo: { label: 'To Do', textClass: 'text-slate-400', barClass: 'bg-slate-600' },
  in_progress: { label: 'In Progress', textClass: 'text-indigo-300', barClass: 'bg-indigo-500' },
  blocked: { label: 'Blocked', textClass: 'text-rose-400', barClass: 'bg-rose-500' },
  completed: { label: 'Completed', textClass: 'text-emerald-400', barClass: 'bg-emerald-500' }
};

const DEFAULT_PHASES = [
  'Phase 1 · Discovery & Spec',
  'Phase 2 · Execution & Build',
  'Phase 3 · QA & Review',
  'Phase 4 · Launch'
];

export function getTodayIsoDate(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function addDaysToIsoDate(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + days);
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function getProjectDaysRemaining(dueDate?: string): number {
  if (!dueDate) return 9999;
  const [y, m, d] = dueDate.split('-').map(Number);
  const target = new Date(y, (m || 1) - 1, d || 1);
  target.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export interface ProjectDueStatus {
  daysLeft: number;
  isMissed: boolean;
  isDueToday: boolean;
  hasDeadline: boolean;
  minutesLeft?: number;
  isNearDeadline?: boolean;
  label: string;
}

export function getProjectDueStatus(
  dueDate?: string,
  dueTime?: string,
  now = new Date(),
  nearDeadlineMinutes?: number
): ProjectDueStatus {
  if (!dueDate) {
    return {
      daysLeft: 9999,
      isMissed: false,
      isDueToday: false,
      hasDeadline: false,
      minutesLeft: undefined,
      isNearDeadline: false,
      label: 'Open-ended'
    };
  }

  const [y, m, d] = dueDate.split('-').map(Number);
  const target = new Date(y, (m || 1) - 1, d || 1);
  target.setHours(0, 0, 0, 0);
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const daysLeft = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

  let deadlineMoment: Date;
  if (dueTime && dueTime.includes(':')) {
    const [hhStr, mmStr] = dueTime.split(':');
    const hh = Number(hhStr);
    const mm = Number(mmStr);
    deadlineMoment =
      Number.isFinite(hh) && Number.isFinite(mm)
        ? new Date(y, (m || 1) - 1, d || 1, hh, mm, 0, 0)
        : new Date(y, (m || 1) - 1, d || 1, 23, 59, 59, 999);
  } else {
    deadlineMoment = new Date(y, (m || 1) - 1, d || 1, 23, 59, 59, 999);
  }

  const diffMs = deadlineMoment.getTime() - now.getTime();
  const minutesLeft = Math.ceil(diffMs / 60000);
  const leadMins = nearDeadlineMinutes !== undefined ? Math.max(0, nearDeadlineMinutes) : 0;

  if (daysLeft < 0) {
    return {
      daysLeft,
      isMissed: true,
      isDueToday: false,
      hasDeadline: true,
      minutesLeft,
      isNearDeadline: false,
      label: `Missed ${Math.abs(daysLeft)}d`
    };
  }

  if (daysLeft === 0 && dueTime && dueTime.includes(':') && diffMs < 0) {
    return {
      daysLeft: 0,
      isMissed: true,
      isDueToday: true,
      hasDeadline: true,
      minutesLeft,
      isNearDeadline: false,
      label: `Missed ${dueTime}`
    };
  }

  const isNearDeadline = leadMins > 0 && diffMs >= 0 && diffMs <= leadMins * 60000;

  if (isNearDeadline) {
    return {
      daysLeft,
      isMissed: false,
      isDueToday: daysLeft === 0,
      hasDeadline: true,
      minutesLeft: Math.max(0, minutesLeft),
      isNearDeadline: true,
      label: minutesLeft <= 1 ? '<1m left' : `${minutesLeft}m left`
    };
  }

  if (daysLeft === 0) {
    return {
      daysLeft: 0,
      isMissed: false,
      isDueToday: true,
      hasDeadline: true,
      minutesLeft: Math.max(0, minutesLeft),
      isNearDeadline: false,
      label: 'Due Today'
    };
  }

  return {
    daysLeft,
    isMissed: false,
    isDueToday: false,
    hasDeadline: true,
    minutesLeft: Math.max(0, minutesLeft),
    isNearDeadline: false,
    label: `In ${daysLeft}d`
  };
}

export function getProjectCurrentElapsedSeconds(project: ProjectItem, nowMs = Date.now()): number {
  const base = Math.max(0, project.elapsedSeconds || 0);
  if (!project.timerStartedAtMs) return base;
  const delta = Math.max(0, Math.floor((nowMs - project.timerStartedAtMs) / 1000));
  return base + delta;
}

export function getTaskCurrentElapsedSeconds(task: ProjectTaskItem, nowMs = Date.now()): number {
  const base = Math.max(0, task.elapsedSeconds || 0);
  if (!task.timerStartedAtMs) return base;
  const delta = Math.max(0, Math.floor((nowMs - task.timerStartedAtMs) / 1000));
  return base + delta;
}

export function formatTaskDurationClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function parseIsoDayStartMs(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0).getTime();
}

function parseIsoDateTimeMs(isoDate: string, hhmm?: string, fallbackHour = 9): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  let hr = fallbackHour;
  let min = 0;
  if (hhmm && hhmm.includes(':')) {
    const [hStr, mStr] = hhmm.split(':');
    hr = Number(hStr) || 0;
    min = Number(mStr) || 0;
  }
  return new Date(y, (m || 1) - 1, d || 1, hr, min, 0, 0).getTime();
}

function formatDayShort(isoDate: string): { top: string; bottom: string } {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const weekday = dt.toLocaleDateString(undefined, { weekday: 'short' });
  const monthDay = dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  return { top: weekday, bottom: monthDay };
}

function getCurrentLocalHm(date = new Date()): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function isoToLocalYmd(iso?: string): string | undefined {
  if (!iso) return undefined;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return undefined;
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function formatIsoDateTimeShort(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

function formatDoneTimestamp(iso?: string): string {
  if (!iso) return '—';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return format(d, 'MMM d, yyyy · h:mm a');
  } catch {
    return iso;
  }
}

function toLocalDateTimeInput(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
}

function fromLocalDateTimeInput(val: string): string | undefined {
  if (!val) return undefined;
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return undefined;
  return d.toISOString();
}

function wouldCreateChunkCycle(
  candidateDepId: string,
  targetChunkId: string | undefined,
  siblingChunks: WorkChunkItem[]
): boolean {
  if (!targetChunkId) return false;
  if (candidateDepId === targetChunkId) return true;
  const chunkMap = new Map(siblingChunks.map(c => [c.id, c]));
  const visited = new Set<string>();
  const stack = [candidateDepId];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    if (cur === targetChunkId) return true;
    if (visited.has(cur)) continue;
    visited.add(cur);
    const node = chunkMap.get(cur);
    if (node?.dependencies) {
      node.dependencies.forEach(dep => stack.push(dep));
    }
  }
  return false;
}

export const ProjectsView: React.FC<ProjectsViewProps> = ({
  projects,
  workChunks,
  projectTasks,
  soundEnabled,
  initialSelectedProjectId,
  requestedWorkspaceView,
  onSaveProject,
  onDeleteProject,
  onSaveWorkChunk,
  onDeleteWorkChunk,
  onReorderWorkChunks,
  onSaveProjectTask,
  onDeleteProjectTask,
  onStartTaskTimer,
  onPauseTaskTimer,
  onEndTaskTimer,
  onResetTaskTimer,
  onExtendTaskTimeLimit,
  onStartProjectRealtime,
  onPauseProjectRealtime,
  onEndProjectRealtime
}) => {
  // Primary 4-tab navigation: Project Dashboard | Project Details | Roadmap | Done List
  const [workspaceView, setWorkspaceView] = useState<'dashboard' | 'details' | 'roadmap' | 'done'>(() =>
    initialSelectedProjectId ? 'details' : 'dashboard'
  );
  const [selectedProjectId, setSelectedProjectId] = useState<string>(() => {
    if (initialSelectedProjectId) return initialSelectedProjectId;
    const firstOpen = projects.find(p => !p.archived && p.status !== 'completed');
    return firstOpen?.id || projects[0]?.id || '';
  });

  // Dashboard filters & layout
  const [dashboardFilter, setDashboardFilter] = useState<
    'active_all' | 'planning' | 'active' | 'on_hold' | 'archived'
  >('active_all');
  const [dashboardPriorityFilter, setDashboardPriorityFilter] = useState<'all' | ProjectPriority>('all');
  const [dashboardLayout, setDashboardLayout] = useState<'cards' | 'list'>('cards');
  const [projectSearch, setProjectSearch] = useState('');

  // Done List filters & state
  const [doneSearch, setDoneSearch] = useState('');
  const [donePriorityFilter, setDonePriorityFilter] = useState<'all' | ProjectPriority>('all');
  const [doneSortBy, setDoneSortBy] = useState<'completed_desc' | 'created_desc' | 'due_desc' | 'name_asc'>('completed_desc');
  const [expandedDoneProjectId, setExpandedDoneProjectId] = useState<string | null>(null);

  // Project Details sub-navigation & filters
  const [detailsSubTab, setDetailsSubTab] = useState<'hierarchy' | 'timeline'>('hierarchy');
  const [chunkStatusFilter, setChunkStatusFilter] = useState<'all' | WorkChunkStatus>('all');
  const [taskStatusFilter, setTaskStatusFilter] = useState<'all' | ProjectTaskStatus>('all');
  const [timelineRangeMode, setTimelineRangeMode] = useState<'project' | '14d' | '30d'>('project');
  const [expandedChunkIds, setExpandedChunkIds] = useState<Record<string, boolean>>({});
  const [newObjectiveInput, setNewObjectiveInput] = useState('');
  const [subtaskDraftByTaskId, setSubtaskDraftByTaskId] = useState<Record<string, string>>({});

  // Local 1-second tick for live countdown display while any task or project timer is running
  const [nowMs, setNowMs] = useState(() => Date.now());
  const hasRunningProjectTimer = projects.some(p => Boolean(p.timerStartedAtMs));
  const hasRunningTaskTimer = projectTasks.some(t => Boolean(t.timerStartedAtMs));
  useEffect(() => {
    if (!hasRunningTaskTimer && !hasRunningProjectTimer) return;
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(id);
  }, [hasRunningTaskTimer, hasRunningProjectTimer]);

  // Sync explicit workspace view requests from notifications or notice banner
  const lastHandledRequestNonceRef = useRef<number | null>(null);
  useEffect(() => {
    if (!requestedWorkspaceView) return;
    if (lastHandledRequestNonceRef.current === requestedWorkspaceView.nonce) return;
    lastHandledRequestNonceRef.current = requestedWorkspaceView.nonce;
    const resolvedProjectId =
      requestedWorkspaceView.projectId ||
      (requestedWorkspaceView.taskId
        ? projectTasks.find(t => t.id === requestedWorkspaceView.taskId)?.projectId
        : undefined);
    if (
      resolvedProjectId &&
      projects.some(p => p.id === resolvedProjectId)
    ) {
      setSelectedProjectId(resolvedProjectId);
    }
    setWorkspaceView(requestedWorkspaceView.view);
    if (requestedWorkspaceView.view === 'details') {
      setDetailsSubTab('hierarchy');
    }
  }, [requestedWorkspaceView, projects, projectTasks]);

  // Sync selection when external notification opens a project
  const lastHandledInitProjectRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (
      initialSelectedProjectId &&
      initialSelectedProjectId !== lastHandledInitProjectRef.current &&
      projects.some(p => p.id === initialSelectedProjectId)
    ) {
      lastHandledInitProjectRef.current = initialSelectedProjectId;
      setSelectedProjectId(initialSelectedProjectId);
      setWorkspaceView('details');
      return;
    }
    if ((!selectedProjectId || !projects.some(p => p.id === selectedProjectId)) && projects.length > 0) {
      const firstOpen = projects.find(p => !p.archived && p.status !== 'completed');
      setSelectedProjectId(firstOpen?.id || projects[0].id);
    }
  }, [projects, selectedProjectId, initialSelectedProjectId]);

  // Reset per-project details filters when switching projects
  useEffect(() => {
    setChunkStatusFilter('all');
    setTaskStatusFilter('all');
    setNewObjectiveInput('');
  }, [selectedProjectId]);

  // Local delete confirmations for subtasks & inline objectives (never window.confirm)
  const [pendingSubitemDelete, setPendingSubitemDelete] = useState<
    | { kind: 'subtask'; task: ProjectTaskItem; subtaskId: string; label: string }
    | { kind: 'objective'; idx: number; label: string }
    | null
  >(null);

  // Quick Free-Form Real-Time Project Starter State
  const [quickProjName, setQuickProjName] = useState('');
  const [quickProjSetEndTime, setQuickProjSetEndTime] = useState(false);
  const [quickProjEndDate, setQuickProjEndDate] = useState(() => getTodayIsoDate());
  const [quickProjEndTime, setQuickProjEndTime] = useState('17:00');
  const [quickProjNearMins, setQuickProjNearMins] = useState('30');

  // Project Modal State
  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectItem | null>(null);
  const [projName, setProjName] = useState('');
  const [projDesc, setProjDesc] = useState('');
  const [projObjectives, setProjObjectives] = useState<string[]>([]);
  const [projObjectiveDraft, setProjObjectiveDraft] = useState('');
  const [projColor, setProjColor] = useState('#6366F1');
  const [projStatus, setProjStatus] = useState<ProjectStatus>('active');
  const [projPriority, setProjPriority] = useState<ProjectPriority>('high');
  const [projIsFreeform, setProjIsFreeform] = useState(false);
  const [projHasDeadline, setProjHasDeadline] = useState(true);
  const [projStartDate, setProjStartDate] = useState(getTodayIsoDate());
  const [projDueDate, setProjDueDate] = useState(addDaysToIsoDate(getTodayIsoDate(), 7));
  const [projDueTime, setProjDueTime] = useState('17:00');
  const [projReminderDays, setProjReminderDays] = useState('2');
  const [projNearDeadlineMins, setProjNearDeadlineMins] = useState('30');
  const [projStartClockNow, setProjStartClockNow] = useState(false);
  const [projSoundAlert, setProjSoundAlert] = useState(true);
  const [projSoundType, setProjSoundType] = useState<SoundType>('executive_alert');
  const [projError, setProjError] = useState<string | null>(null);

  // Reopen Project Modal State
  const [reopeningProject, setReopeningProject] = useState<ProjectItem | null>(null);
  const [reopenDueDate, setReopenDueDate] = useState(addDaysToIsoDate(getTodayIsoDate(), 7));
  const [reopenDueTime, setReopenDueTime] = useState('17:00');
  const [reopenStatus, setReopenStatus] = useState<'active' | 'planning'>('active');
  const [reopenNoteDraft, setReopenNoteDraft] = useState('');
  const [reopenError, setReopenError] = useState<string | null>(null);

  // Work Chunk Modal State
  const [isChunkModalOpen, setIsChunkModalOpen] = useState(false);
  const [editingChunk, setEditingChunk] = useState<WorkChunkItem | null>(null);
  const [chunkTitle, setChunkTitle] = useState('');
  const [chunkDesc, setChunkDesc] = useState('');
  const [chunkStatus, setChunkStatus] = useState<WorkChunkStatus>('todo');
  const [chunkPriority, setChunkPriority] = useState<ProjectPriority>('medium');
  const [chunkStartDate, setChunkStartDate] = useState(getTodayIsoDate());
  const [chunkEndDate, setChunkEndDate] = useState(addDaysToIsoDate(getTodayIsoDate(), 5));
  const [chunkDependencies, setChunkDependencies] = useState<string[]>([]);
  const [chunkSortOrder, setChunkSortOrder] = useState('1');
  const [chunkError, setChunkError] = useState<string | null>(null);

  // Inline Real-Time Task Starter State
  const [quickTaskTitle, setQuickTaskTitle] = useState('');
  const [quickTaskChunkId, setQuickTaskChunkId] = useState('');
  const [quickTaskLimit, setQuickTaskLimit] = useState('30');

  // Task Modal State
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<ProjectTaskItem | null>(null);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskWorkChunkId, setTaskWorkChunkId] = useState('');
  const [taskPhase, setTaskPhase] = useState('Phase 1 · Discovery & Spec');
  const [taskStatus, setTaskStatus] = useState<ProjectTaskStatus>('todo');
  const [taskPriority, setTaskPriority] = useState<ProjectPriority>('medium');
  const [taskSchedDate, setTaskSchedDate] = useState(getTodayIsoDate());
  const [taskSchedTime, setTaskSchedTime] = useState('09:00');
  const [taskSkipDueDate, setTaskSkipDueDate] = useState(false);
  const [taskDueDate, setTaskDueDate] = useState(getTodayIsoDate());
  const [taskDueTime, setTaskDueTime] = useState('17:00');
  const [taskStartClockNow, setTaskStartClockNow] = useState(false);
  const [taskActualStartInput, setTaskActualStartInput] = useState('');
  const [taskCompletedAtInput, setTaskCompletedAtInput] = useState('');
  const [taskTimeLimit, setTaskTimeLimit] = useState('30');
  const [taskReminderMins, setTaskReminderMins] = useState('15');
  const [taskError, setTaskError] = useState<string | null>(null);

  const selectedProject = useMemo(
    () => projects.find(p => p.id === selectedProjectId) || null,
    [projects, selectedProjectId]
  );

  const selectedProjectChunks = useMemo(
    () => (selectedProject ? getWorkChunksForProject(workChunks, selectedProject.id) : []),
    [workChunks, selectedProject]
  );

  // Default Work Chunks to expanded when created or discovered
  useEffect(() => {
    setExpandedChunkIds(prev => {
      let changed = false;
      const next = { ...prev };
      for (const c of selectedProjectChunks) {
        if (next[c.id] === undefined) {
          next[c.id] = true;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [selectedProjectChunks]);

  // Keep quick real-time task starter chunk default in sync
  useEffect(() => {
    if (selectedProjectChunks.length === 0) {
      setQuickTaskChunkId('');
      return;
    }
    if (!quickTaskChunkId || !selectedProjectChunks.some(c => c.id === quickTaskChunkId)) {
      setQuickTaskChunkId(selectedProjectChunks[0].id);
    }
  }, [selectedProjectChunks, quickTaskChunkId]);

  const selectedProjectTasks = useMemo(
    () =>
      projectTasks
        .filter(t => t.projectId === selectedProjectId)
        .sort((a, b) => a.orderIndex - b.orderIndex || a.scheduledDate.localeCompare(b.scheduledDate)),
    [projectTasks, selectedProjectId]
  );

  const unassignedProjectTasks = useMemo(
    () =>
      selectedProject
        ? getUnassignedTasksForProject(projectTasks, workChunks, selectedProject.id)
        : [],
    [projectTasks, workChunks, selectedProject]
  );

  const existingPhases = useMemo(() => {
    const seen = new Set<string>();
    selectedProjectTasks.forEach(t => {
      if (t.phase) seen.add(t.phase);
    });
    return Array.from(seen);
  }, [selectedProjectTasks]);

  const filteredSelectedProjectChunks = useMemo(() => {
    return selectedProjectChunks.filter(c => {
      if (chunkStatusFilter !== 'all' && c.status !== chunkStatusFilter) return false;
      return true;
    });
  }, [selectedProjectChunks, chunkStatusFilter]);

  const filteredProjectTasks = useMemo(() => {
    return selectedProjectTasks.filter(t => {
      if (taskStatusFilter !== 'all' && t.status !== taskStatusFilter) return false;
      return true;
    });
  }, [selectedProjectTasks, taskStatusFilter]);

  // Dashboard metrics & filtered projects (Open vs Done List vs Archived)
  const openProjects = useMemo(
    () => projects.filter(p => !p.archived && p.status !== 'completed'),
    [projects]
  );
  const doneProjects = useMemo(
    () => projects.filter(p => !p.archived && p.status === 'completed'),
    [projects]
  );
  const archivedProjects = useMemo(() => projects.filter(p => Boolean(p.archived)), [projects]);

  const dashboardSummary = useMemo(() => {
    const activeCount = openProjects.length;
    const totalChunks = openProjects.reduce(
      (sum, p) => sum + getWorkChunksForProject(workChunks, p.id).length,
      0
    );
    const openProjectIds = new Set(openProjects.map(p => p.id));
    const totalTasks = projectTasks.filter(t => openProjectIds.has(t.projectId)).length;
    const avgProgress =
      activeCount > 0
        ? Math.round(
            openProjects.reduce(
              (sum, p) => sum + computeProjectMetrics(p, workChunks, projectTasks).progress,
              0
            ) / activeCount
          )
        : 0;
    return { activeCount, totalChunks, totalTasks, avgProgress };
  }, [openProjects, workChunks, projectTasks]);

  const filteredDashboardProjects = useMemo(() => {
    const q = projectSearch.trim().toLowerCase();
    return projects.filter(p => {
      const isArch = Boolean(p.archived);
      if (dashboardFilter === 'archived') {
        if (!isArch) return false;
      } else {
        if (isArch || p.status === 'completed') return false;
        if (dashboardFilter !== 'active_all' && p.status !== dashboardFilter) return false;
      }
      if (dashboardPriorityFilter !== 'all' && p.priority !== dashboardPriorityFilter) return false;
      if (q) {
        const hit =
          p.name.toLowerCase().includes(q) ||
          (p.description || '').toLowerCase().includes(q) ||
          (p.objectives || []).some(o => o.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });
  }, [projects, dashboardFilter, dashboardPriorityFilter, projectSearch]);

  const sortedDoneProjects = useMemo(() => {
    const q = doneSearch.trim().toLowerCase();
    const list = doneProjects.filter(p => {
      if (donePriorityFilter !== 'all' && p.priority !== donePriorityFilter) return false;
      if (!q) return true;
      const chunks = getWorkChunksForProject(workChunks, p.id);
      return (
        p.name.toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q) ||
        (p.objectives || []).some(o => o.toLowerCase().includes(q)) ||
        chunks.some(c => c.title.toLowerCase().includes(q))
      );
    });

    return [...list].sort((a, b) => {
      switch (doneSortBy) {
        case 'completed_desc':
          return (b.completedAt || b.updatedAt).localeCompare(a.completedAt || a.updatedAt);
        case 'created_desc':
          return b.createdAt.localeCompare(a.createdAt);
        case 'due_desc':
          return (b.dueDate || '').localeCompare(a.dueDate || '');
        case 'name_asc':
          return a.name.localeCompare(b.name);
        default:
          return 0;
      }
    });
  }, [doneProjects, donePriorityFilter, doneSearch, doneSortBy, workChunks]);

  const doneSummary = useMemo(() => {
    const totalDone = doneProjects.length;
    const doneIds = new Set(doneProjects.map(p => p.id));
    const totalChunks = doneProjects.reduce(
      (sum, p) => sum + getWorkChunksForProject(workChunks, p.id).length,
      0
    );
    const doneTasks = projectTasks.filter(t => doneIds.has(t.projectId));
    const totalTasks = doneTasks.length;
    const totalTrackedSeconds = doneProjects.reduce((sum, p) => {
      const projTaskSec = doneTasks
        .filter(t => t.projectId === p.id)
        .reduce((tSum, t) => tSum + getTaskCurrentElapsedSeconds(t, nowMs), 0);
      const projSelfSec = getProjectCurrentElapsedSeconds(p, nowMs);
      return sum + Math.max(projTaskSec, projSelfSec);
    }, 0);
    return { totalDone, totalChunks, totalTasks, totalTrackedSeconds };
  }, [doneProjects, workChunks, projectTasks, nowMs]);

  // Global Reminder Radar (Excludes archived & completed projects and their tasks)
  const reminderAlerts = useMemo(() => {
    const openProjSet = new Set(openProjects.map(p => p.id));
    const nowDate = new Date(nowMs);
    const dueProjects = openProjects
      .filter(p => p.hasDeadline !== false && Boolean(p.dueDate))
      .map(p => {
        const leadMins = p.nearDeadlineMinutes ?? (p.isFreeform && p.dueTime ? 30 : 0);
        return {
          project: p,
          due: getProjectDueStatus(p.dueDate, p.dueTime, nowDate, leadMins)
        };
      })
      .filter(
        item =>
          item.due.isMissed ||
          item.due.isNearDeadline ||
          item.due.daysLeft <= item.project.reminderDays
      )
      .sort(
        (a, b) =>
          (a.due.isMissed === b.due.isMissed ? 0 : a.due.isMissed ? -1 : 1) ||
          (a.due.isNearDeadline === b.due.isNearDeadline ? 0 : a.due.isNearDeadline ? -1 : 1) ||
          a.due.daysLeft - b.due.daysLeft
      );

    const limitHitTasks = projectTasks.filter(t => {
      if (!openProjSet.has(t.projectId)) return false;
      if (t.status === 'done') return false;
      const elapsed = getTaskCurrentElapsedSeconds(t, nowMs);
      return t.timeLimitMinutes > 0 && elapsed >= t.timeLimitMinutes * 60;
    });

    return { dueProjects, limitHitTasks };
  }, [openProjects, projectTasks, nowMs]);

  // Derived Metrics for Selected Project
  const selectedMetrics = useMemo(() => {
    if (!selectedProject) return null;
    return computeProjectMetrics(selectedProject, workChunks, projectTasks);
  }, [selectedProject, workChunks, projectTasks]);

  const selectedTimeStats = useMemo(() => {
    const totalBudgetMinutes = selectedProjectTasks.reduce((acc, t) => acc + (t.timeLimitMinutes || 0), 0);
    const tasksTrackedSeconds = selectedProjectTasks.reduce(
      (acc, t) => acc + getTaskCurrentElapsedSeconds(t, nowMs),
      0
    );
    const projectElapsedSeconds = selectedProject
      ? getProjectCurrentElapsedSeconds(selectedProject, nowMs)
      : 0;
    const hasDeadline = Boolean(
      selectedProject && selectedProject.hasDeadline !== false && selectedProject.dueDate
    );
    const daysLeft =
      selectedProject && hasDeadline ? getProjectDaysRemaining(selectedProject.dueDate) : 9999;
    const dueStatus = selectedProject
      ? getProjectDueStatus(
          hasDeadline ? selectedProject.dueDate : undefined,
          selectedProject.dueTime,
          new Date(nowMs),
          selectedProject.nearDeadlineMinutes ?? (selectedProject.isFreeform && selectedProject.dueTime ? 30 : 0)
        )
      : null;
    return {
      totalBudgetMinutes,
      totalTrackedSeconds: Math.max(tasksTrackedSeconds, projectElapsedSeconds),
      projectElapsedSeconds,
      daysLeft,
      hasDeadline,
      dueStatus
    };
  }, [selectedProject, selectedProjectTasks, nowMs]);

  // Timeline dates generator for Selected Project Details Timeline sub-tab
  const projectTimelineData = useMemo(() => {
    if (!selectedProject) return null;
    const today = getTodayIsoDate();
    let startStr = selectedProject.startDate;
    let endStr =
      (selectedProject.hasDeadline !== false ? selectedProject.dueDate : undefined) ||
      isoToLocalYmd(selectedProject.completedAt) ||
      today;
    if (endStr < startStr) endStr = startStr;

    if (timelineRangeMode === 'project') {
      selectedProjectChunks.forEach(c => {
        if (c.startDate < startStr) startStr = c.startDate;
        if (c.targetEndDate > endStr) endStr = c.targetEndDate;
      });
      selectedProjectTasks.forEach(t => {
        if (t.scheduledDate < startStr) startStr = t.scheduledDate;
        const actualStartYmd = isoToLocalYmd(t.actualStartAt);
        if (actualStartYmd && actualStartYmd < startStr) startStr = actualStartYmd;
        if (t.dueDate && t.dueDate > endStr) endStr = t.dueDate;
        const completedYmd = isoToLocalYmd(t.completedAt);
        if (completedYmd && completedYmd > endStr) endStr = completedYmd;
        if (!t.dueDate && t.status !== 'done' && today > endStr) endStr = today;
      });
      startStr = addDaysToIsoDate(startStr, -1);
      endStr = addDaysToIsoDate(endStr, 1);
    } else if (timelineRangeMode === '14d') {
      startStr = addDaysToIsoDate(today, -2);
      endStr = addDaysToIsoDate(today, 11);
    } else {
      startStr = addDaysToIsoDate(today, -3);
      endStr = addDaysToIsoDate(today, 26);
    }

    const days: string[] = [];
    let cursor = startStr;
    let safety = 0;
    while (cursor <= endStr && safety < 60) {
      days.push(cursor);
      cursor = addDaysToIsoDate(cursor, 1);
      safety++;
    }
    if (days.length === 0) days.push(today);

    const rangeStartMs = parseIsoDayStartMs(days[0]);
    const rangeEndMs = parseIsoDayStartMs(days[days.length - 1]) + 86400000;
    const totalSpanMs = Math.max(86400000, rangeEndMs - rangeStartMs);

    return { days, rangeStartMs, rangeEndMs, totalSpanMs, today };
  }, [selectedProject, selectedProjectChunks, selectedProjectTasks, timelineRangeMode]);

  // Quick Free-Form Real-Time Project Handler
  const handleQuickFreeformProjectStart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickProjName.trim()) return;
    const now = new Date();
    const nowMsVal = now.getTime();
    const nowIso = now.toISOString();
    const today = getTodayIsoDate();
    const hasDeadline = quickProjSetEndTime && Boolean(quickProjEndDate);
    const endDate = hasDeadline && quickProjEndDate < today ? today : quickProjEndDate;
    const nearMins = hasDeadline ? Math.max(0, parseInt(quickProjNearMins || '30', 10) || 0) : undefined;
    const id = `proj-${nowMsVal}-${Math.random().toString(36).substring(2, 6)}`;

    const payload: ProjectItem = {
      id,
      name: quickProjName.trim(),
      color: PROJECT_COLORS[projects.length % PROJECT_COLORS.length],
      status: 'active',
      priority: 'high',
      isFreeform: true,
      hasDeadline,
      startDate: today,
      dueDate: hasDeadline ? endDate : undefined,
      dueTime: hasDeadline ? quickProjEndTime || '17:00' : undefined,
      nearDeadlineMinutes: nearMins,
      reminderDays: 1,
      soundAlert: true,
      soundType: 'executive_alert',
      actualStartAt: nowIso,
      elapsedSeconds: 0,
      timerStartedAtMs: nowMsVal,
      archived: false,
      createdAt: nowIso,
      updatedAt: nowIso
    };
    await onSaveProject(payload);
    setQuickProjName('');
    setSelectedProjectId(id);
    setWorkspaceView('details');
  };

  const handleToggleProjectRealtimeClock = (p: ProjectItem) => {
    if (p.timerStartedAtMs) {
      if (onPauseProjectRealtime) {
        onPauseProjectRealtime(p.id);
      } else {
        const now = Date.now();
        void onSaveProject({
          ...p,
          elapsedSeconds: getProjectCurrentElapsedSeconds(p, now),
          timerStartedAtMs: undefined,
          updatedAt: new Date(now).toISOString()
        });
      }
    } else if (onStartProjectRealtime) {
      onStartProjectRealtime(p.id);
    } else {
      const now = Date.now();
      const nowIso = new Date(now).toISOString();
      void onSaveProject({
        ...p,
        isFreeform: true,
        status: 'active',
        actualStartAt: p.actualStartAt || nowIso,
        completedAt: undefined,
        timerStartedAtMs: now,
        updatedAt: nowIso
      });
    }
  };

  // Project CRUD Handlers
  const openNewProjectModal = () => {
    const today = getTodayIsoDate();
    setEditingProject(null);
    setProjName('');
    setProjDesc('');
    setProjObjectives([]);
    setProjObjectiveDraft('');
    setProjColor(PROJECT_COLORS[projects.length % PROJECT_COLORS.length]);
    setProjStatus('active');
    setProjPriority('high');
    setProjIsFreeform(false);
    setProjHasDeadline(true);
    setProjStartDate(today);
    setProjDueDate(addDaysToIsoDate(today, 7));
    setProjDueTime('17:00');
    setProjReminderDays('2');
    setProjNearDeadlineMins('30');
    setProjStartClockNow(false);
    setProjSoundAlert(true);
    setProjSoundType('executive_alert');
    setProjError(null);
    setIsProjectModalOpen(true);
  };

  const openEditProjectModal = (p: ProjectItem) => {
    const hasDeadline = p.hasDeadline !== undefined ? p.hasDeadline : Boolean(p.dueDate);
    setEditingProject(p);
    setProjName(p.name);
    setProjDesc(p.description || '');
    setProjObjectives(Array.isArray(p.objectives) ? [...p.objectives] : []);
    setProjObjectiveDraft('');
    setProjColor(p.color || '#6366F1');
    setProjStatus(p.status);
    setProjPriority(p.priority);
    setProjIsFreeform(Boolean(p.isFreeform));
    setProjHasDeadline(hasDeadline);
    setProjStartDate(p.startDate);
    setProjDueDate(p.dueDate || addDaysToIsoDate(p.startDate || getTodayIsoDate(), 7));
    setProjDueTime(p.dueTime || '17:00');
    setProjReminderDays(String(p.reminderDays ?? 2));
    setProjNearDeadlineMins(String(p.nearDeadlineMinutes ?? 30));
    setProjStartClockNow(false);
    setProjSoundAlert(p.soundAlert);
    setProjSoundType(p.soundType || 'executive_alert');
    setProjError(null);
    setIsProjectModalOpen(true);
  };

  const handleAddObjectiveInModal = () => {
    const val = projObjectiveDraft.trim();
    if (!val) return;
    setProjObjectives(prev => [...prev, val]);
    setProjObjectiveDraft('');
  };

  const handleProjectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projName.trim()) {
      setProjError('Project name is required.');
      return;
    }
    if (projHasDeadline && projDueDate < projStartDate) {
      setProjError('Due date must be on or after start date.');
      return;
    }
    const pendingObj = projObjectiveDraft.trim();
    const finalObjectives = pendingObj ? [...projObjectives, pendingObj] : projObjectives;
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const id = editingProject?.id || `proj-${now}-${Math.random().toString(36).substring(2, 6)}`;
    const preservedInitialDueDate =
      projHasDeadline && editingProject?.dueDate
        ? editingProject.initialDueDate || (projDueDate !== editingProject.dueDate ? editingProject.dueDate : undefined)
        : editingProject?.initialDueDate;
    const preservedInitialDueTime =
      projHasDeadline && editingProject?.dueDate
        ? editingProject.initialDueTime ??
          (projDueDate !== editingProject.dueDate || projDueTime !== (editingProject.dueTime || '')
            ? editingProject.dueTime
            : undefined)
        : editingProject?.initialDueTime;

    const shouldStartClock = projStartClockNow && projStatus !== 'completed';
    const resolvedStatus: ProjectStatus =
      shouldStartClock && projStatus === 'planning' ? 'active' : projStatus;
    let resolvedElapsed = editingProject?.elapsedSeconds;
    let resolvedTimerStart = shouldStartClock
      ? editingProject?.timerStartedAtMs || now
      : editingProject?.timerStartedAtMs;
    if (resolvedStatus === 'completed') {
      if (editingProject?.timerStartedAtMs) {
        resolvedElapsed = getProjectCurrentElapsedSeconds(editingProject, now);
      }
      resolvedTimerStart = undefined;
    } else if (projIsFreeform && resolvedElapsed === undefined) {
      resolvedElapsed = 0;
    }

    const payload: ProjectItem = {
      id,
      name: projName.trim(),
      description: projDesc.trim() || undefined,
      objectives: finalObjectives.length > 0 ? finalObjectives : undefined,
      color: projColor,
      status: resolvedStatus,
      priority: projPriority,
      isFreeform: projIsFreeform || Boolean(resolvedTimerStart),
      hasDeadline: projHasDeadline,
      startDate: projStartDate,
      initialDueDate: preservedInitialDueDate,
      initialDueTime: preservedInitialDueTime,
      dueDate: projHasDeadline ? projDueDate : undefined,
      dueTime: projHasDeadline ? projDueTime || undefined : undefined,
      nearDeadlineMinutes: projHasDeadline
        ? Math.max(0, parseInt(projNearDeadlineMins || '0', 10) || 0)
        : undefined,
      reminderDays: Math.max(0, parseInt(projReminderDays || '0', 10) || 0),
      soundAlert: projSoundAlert,
      soundType: projSoundType,
      actualStartAt:
        shouldStartClock
          ? editingProject?.actualStartAt || nowIso
          : editingProject?.actualStartAt,
      elapsedSeconds: resolvedElapsed,
      timerStartedAtMs: resolvedTimerStart,
      archived: editingProject?.archived ?? false,
      archivedAt: editingProject?.archivedAt,
      completedAt: resolvedStatus === 'completed' ? (editingProject?.completedAt || nowIso) : undefined,
      reopenedAt: editingProject?.reopenedAt,
      createdAt: editingProject?.createdAt || nowIso,
      updatedAt: nowIso
    };
    await onSaveProject(payload);
    setSelectedProjectId(id);
    if (!editingProject) {
      setWorkspaceView('details');
    }
    setIsProjectModalOpen(false);
  };

  const handleCloseProjectToDone = async (p: ProjectItem) => {
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const finalElapsed =
      p.isFreeform || p.timerStartedAtMs !== undefined || (p.elapsedSeconds ?? 0) > 0
        ? getProjectCurrentElapsedSeconds(p, now)
        : p.elapsedSeconds;
    await onSaveProject({
      ...p,
      status: 'completed',
      actualStartAt:
        p.actualStartAt ||
        (p.timerStartedAtMs ? new Date(p.timerStartedAtMs).toISOString() : undefined),
      elapsedSeconds: finalElapsed,
      timerStartedAtMs: undefined,
      completedAt: p.completedAt || nowIso,
      updatedAt: nowIso
    });
    if (soundEnabled) {
      playSound('crystal_pulse');
    }
  };

  const openReopenProjectModal = (p: ProjectItem) => {
    const today = getTodayIsoDate();
    setReopeningProject(p);
    setReopenDueDate(p.dueDate && p.dueDate >= today ? p.dueDate : addDaysToIsoDate(today, 7));
    setReopenDueTime(p.dueTime || '17:00');
    setReopenStatus('active');
    setReopenNoteDraft('');
    setReopenError(null);
  };

  const handleReopenProjectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reopeningProject) return;
    if (!reopenDueDate) {
      setReopenError('Please select a new due date for this project update.');
      return;
    }
    if (reopenDueDate < reopeningProject.startDate) {
      setReopenError(`New due date must be on or after start date (${reopeningProject.startDate}).`);
      return;
    }

    const nowIso = new Date().toISOString();
    const preservedFirstDue = reopeningProject.initialDueDate || reopeningProject.dueDate;
    const preservedFirstTime =
      reopeningProject.initialDueTime !== undefined
        ? reopeningProject.initialDueTime
        : reopeningProject.dueTime;

    const noteTrimmed = reopenNoteDraft.trim();
    const existingObjectives = Array.isArray(reopeningProject.objectives)
      ? [...reopeningProject.objectives]
      : [];
    const nextObjectives =
      noteTrimmed && existingObjectives.length < 20
        ? [...existingObjectives, noteTrimmed.slice(0, 300)]
        : existingObjectives.length > 0
        ? existingObjectives
        : undefined;

    await onSaveProject({
      ...reopeningProject,
      status: reopenStatus,
      hasDeadline: true,
      initialDueDate: preservedFirstDue,
      initialDueTime: preservedFirstTime,
      dueDate: reopenDueDate,
      dueTime: reopenDueTime || undefined,
      objectives: nextObjectives,
      completedAt: undefined,
      reopenedAt: nowIso,
      updatedAt: nowIso
    });
    setSelectedProjectId(reopeningProject.id);
    setWorkspaceView('details');
    setReopeningProject(null);
  };

  const handleToggleProjectArchive = async (p: ProjectItem) => {
    const nowIso = new Date().toISOString();
    const nextArchived = !p.archived;
    await onSaveProject({
      ...p,
      archived: nextArchived,
      archivedAt: nextArchived ? nowIso : undefined,
      updatedAt: nowIso
    });
  };

  const handleAddInlineObjective = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProject || !newObjectiveInput.trim()) return;
    const nextList = [...(selectedProject.objectives || []), newObjectiveInput.trim()];
    await onSaveProject({
      ...selectedProject,
      objectives: nextList,
      updatedAt: new Date().toISOString()
    });
    setNewObjectiveInput('');
  };

  const handleRemoveInlineObjective = async (idx: number) => {
    if (!selectedProject) return;
    const nextList = (selectedProject.objectives || []).filter((_, i) => i !== idx);
    await onSaveProject({
      ...selectedProject,
      objectives: nextList.length > 0 ? nextList : undefined,
      updatedAt: new Date().toISOString()
    });
  };

  // Work Chunk CRUD & Reorder Handlers
  const openNewChunkModal = () => {
    if (!selectedProject) return;
    const nextOrder =
      selectedProjectChunks.reduce((max, c) => Math.max(max, c.sortOrder), 0) + 1;
    setEditingChunk(null);
    setChunkTitle('');
    setChunkDesc('');
    setChunkStatus('todo');
    setChunkPriority(selectedProject.priority || 'medium');
    setChunkStartDate(selectedProject.startDate);
    setChunkEndDate(selectedProject.dueDate || addDaysToIsoDate(selectedProject.startDate, 7));
    setChunkDependencies([]);
    setChunkSortOrder(String(nextOrder));
    setChunkError(null);
    setIsChunkModalOpen(true);
  };

  const openEditChunkModal = (chunk: WorkChunkItem) => {
    setEditingChunk(chunk);
    setChunkTitle(chunk.title);
    setChunkDesc(chunk.description || '');
    setChunkStatus(chunk.status);
    setChunkPriority(chunk.priority);
    setChunkStartDate(chunk.startDate);
    setChunkEndDate(chunk.targetEndDate);
    setChunkDependencies(Array.isArray(chunk.dependencies) ? [...chunk.dependencies] : []);
    setChunkSortOrder(String(chunk.sortOrder));
    setChunkError(null);
    setIsChunkModalOpen(true);
  };

  const handleChunkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProject) return;
    if (!chunkTitle.trim()) {
      setChunkError('Work Chunk title is required.');
      return;
    }
    if (chunkEndDate < chunkStartDate) {
      setChunkError('Target End Date must be on or after Start Date.');
      return;
    }
    const nowIso = new Date().toISOString();
    const id =
      editingChunk?.id || `wchk-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const parsedOrder = Math.max(
      0,
      parseInt(chunkSortOrder || '1', 10) || selectedProjectChunks.length + 1
    );
    const validDeps = chunkDependencies.filter(
      depId =>
        depId !== id &&
        selectedProjectChunks.some(s => s.id === depId) &&
        !wouldCreateChunkCycle(depId, id, selectedProjectChunks)
    );
    const payload: WorkChunkItem = {
      id,
      projectId: selectedProject.id,
      title: chunkTitle.trim(),
      description: chunkDesc.trim() || undefined,
      status: chunkStatus,
      priority: chunkPriority,
      startDate: chunkStartDate,
      targetEndDate: chunkEndDate,
      dependencies: validDeps.length > 0 ? validDeps : undefined,
      sortOrder: parsedOrder,
      createdAt: editingChunk?.createdAt || nowIso,
      updatedAt: nowIso
    };
    await onSaveWorkChunk(payload);
    setExpandedChunkIds(prev => ({ ...prev, [id]: true }));
    setIsChunkModalOpen(false);
  };

  const handleMoveWorkChunk = async (chunkId: string, direction: 'up' | 'down') => {
    const idx = selectedProjectChunks.findIndex(c => c.id === chunkId);
    if (idx < 0) return;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= selectedProjectChunks.length) return;

    const reordered = [...selectedProjectChunks];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(swapIdx, 0, moved);

    const nowIso = new Date().toISOString();
    const normalized = reordered.map((c, i) => ({
      ...c,
      sortOrder: i + 1,
      updatedAt: nowIso
    }));
    await onReorderWorkChunks(normalized);
  };

  const handleAutoConvertPhasesToChunks = async () => {
    if (!selectedProject || unassignedProjectTasks.length === 0) return;
    const nowIso = new Date().toISOString();
    const phaseGroups = new Map<string, ProjectTaskItem[]>();
    unassignedProjectTasks.forEach(t => {
      const key = (t.phase || 'General Work Chunk').trim();
      if (!phaseGroups.has(key)) phaseGroups.set(key, []);
      phaseGroups.get(key)!.push(t);
    });

    let nextOrder =
      selectedProjectChunks.reduce((max, c) => Math.max(max, c.sortOrder), 0) + 1;

    for (const [phaseTitle, groupTasks] of phaseGroups.entries()) {
      let existingChunk = selectedProjectChunks.find(
        c => c.title.toLowerCase() === phaseTitle.toLowerCase()
      );
      if (!existingChunk) {
        const minDate = groupTasks.reduce(
          (min, t) => (t.scheduledDate < min ? t.scheduledDate : min),
          selectedProject.startDate
        );
        const fallbackEnd = selectedProject.dueDate || addDaysToIsoDate(selectedProject.startDate, 7);
        const maxDate = groupTasks.reduce(
          (max, t) => ((t.dueDate || fallbackEnd) > max ? t.dueDate || fallbackEnd : max),
          fallbackEnd
        );
        const allDone = groupTasks.every(t => t.status === 'done');
        const anyStarted = groupTasks.some(t => t.status !== 'todo');
        existingChunk = {
          id: `wchk-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          projectId: selectedProject.id,
          title: phaseTitle,
          status: allDone ? 'completed' : anyStarted ? 'in_progress' : 'todo',
          priority: selectedProject.priority || 'medium',
          startDate: minDate,
          targetEndDate: maxDate >= minDate ? maxDate : minDate,
          sortOrder: nextOrder++,
          createdAt: nowIso,
          updatedAt: nowIso
        };
        await onSaveWorkChunk(existingChunk);
      }

      for (const task of groupTasks) {
        await onSaveProjectTask({
          ...task,
          workChunkId: existingChunk.id,
          updatedAt: nowIso
        });
      }
    }
  };

  // Task CRUD & Subtasks Handlers
  const openNewTaskModal = (defaultWorkChunkId?: string, startRealtime?: boolean) => {
    if (!selectedProject) return;
    const now = new Date();
    const today = getTodayIsoDate();
    const targetChunk =
      selectedProjectChunks.find(c => c.id === defaultWorkChunkId) ||
      selectedProjectChunks[0] ||
      null;
    const baseStart = targetChunk ? targetChunk.startDate : selectedProject.startDate;
    const baseEnd = targetChunk
      ? targetChunk.targetEndDate
      : selectedProject.dueDate || addDaysToIsoDate(selectedProject.startDate, 7);
    const defaultDate = startRealtime
      ? today
      : today >= baseStart && today <= baseEnd
      ? today
      : baseStart;

    setEditingTask(null);
    setTaskTitle('');
    setTaskDesc('');
    setTaskWorkChunkId(targetChunk?.id || '');
    setTaskPhase(targetChunk?.title || existingPhases[0] || DEFAULT_PHASES[0]);
    setTaskStatus(startRealtime ? 'in_progress' : 'todo');
    setTaskPriority(targetChunk?.priority || 'medium');
    setTaskSchedDate(defaultDate);
    setTaskSchedTime(startRealtime ? getCurrentLocalHm(now) : '09:30');
    setTaskSkipDueDate(Boolean(startRealtime));
    setTaskDueDate(defaultDate <= baseEnd ? baseEnd : defaultDate);
    setTaskDueTime('17:00');
    setTaskStartClockNow(Boolean(startRealtime));
    setTaskActualStartInput(startRealtime ? toLocalDateTimeInput(now.toISOString()) : '');
    setTaskCompletedAtInput('');
    setTaskTimeLimit('30');
    setTaskReminderMins('15');
    setTaskError(null);
    setIsTaskModalOpen(true);
  };

  const openEditTaskModal = (t: ProjectTaskItem) => {
    setEditingTask(t);
    setTaskTitle(t.title);
    setTaskDesc(t.description || '');
    setTaskWorkChunkId(t.workChunkId || '');
    setTaskPhase(t.phase || DEFAULT_PHASES[0]);
    setTaskStatus(t.status);
    setTaskPriority(t.priority);
    setTaskSchedDate(t.scheduledDate);
    setTaskSchedTime(t.scheduledTime || '09:00');
    setTaskSkipDueDate(!t.dueDate);
    setTaskDueDate(t.dueDate || t.scheduledDate);
    setTaskDueTime(t.dueTime || '17:00');
    setTaskStartClockNow(false);
    setTaskActualStartInput(toLocalDateTimeInput(t.actualStartAt));
    setTaskCompletedAtInput(toLocalDateTimeInput(t.completedAt));
    setTaskTimeLimit(String(t.timeLimitMinutes || 30));
    setTaskReminderMins(String(t.reminderMinutesBefore ?? 15));
    setTaskError(null);
    setIsTaskModalOpen(true);
  };

  // Open specific task details modal when navigated from a project_task notification
  const lastHandledTaskRequestNonceRef = useRef<number | null>(null);
  useEffect(() => {
    if (!requestedWorkspaceView?.taskId) return;
    if (lastHandledTaskRequestNonceRef.current === requestedWorkspaceView.nonce) return;
    const targetTask = projectTasks.find(t => t.id === requestedWorkspaceView.taskId);
    if (!targetTask) return;
    lastHandledTaskRequestNonceRef.current = requestedWorkspaceView.nonce;
    if (targetTask.workChunkId) {
      setExpandedChunkIds(prev => ({ ...prev, [targetTask.workChunkId!]: true }));
    }
    openEditTaskModal(targetTask);
  }, [requestedWorkspaceView, projectTasks]);

  const handleQuickRealtimeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProject || !quickTaskTitle.trim()) return;
    const now = new Date();
    const nowIso = now.toISOString();
    const mins = Math.max(1, parseInt(quickTaskLimit || '30', 10) || 30);
    const chosenChunk = selectedProjectChunks.find(c => c.id === quickTaskChunkId);
    const chosenPhase = chosenChunk?.title || existingPhases[0] || DEFAULT_PHASES[0];

    const payload: ProjectTaskItem = {
      id: `ptsk-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      projectId: selectedProject.id,
      workChunkId: chosenChunk?.id,
      title: quickTaskTitle.trim(),
      phase: chosenPhase,
      status: 'in_progress',
      priority: 'medium',
      scheduledDate: getTodayIsoDate(),
      scheduledTime: getCurrentLocalHm(now),
      dueDate: undefined,
      dueTime: undefined,
      actualStartAt: nowIso,
      timeLimitMinutes: mins,
      elapsedSeconds: 0,
      timerStartedAtMs: now.getTime(),
      timeLimitAlerted: false,
      reminderMinutesBefore: 0,
      orderIndex: selectedProjectTasks.length + 1,
      createdAt: nowIso,
      updatedAt: nowIso
    };
    await onSaveProjectTask(payload);
    setQuickTaskTitle('');
  };

  const handleTaskSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProject) return;
    if (!taskTitle.trim()) {
      setTaskError('Task title is required.');
      return;
    }
    const mins = Math.max(1, parseInt(taskTimeLimit || '30', 10) || 30);
    if (!taskSkipDueDate && taskDueDate < taskSchedDate) {
      setTaskError('Task due date cannot be earlier than its scheduled date.');
      return;
    }
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const nextOrder = editingTask?.orderIndex ?? selectedProjectTasks.length + 1;

    const parsedActualStart = taskActualStartInput
      ? fromLocalDateTimeInput(taskActualStartInput)
      : undefined;
    const parsedCompletedAt = taskCompletedAtInput
      ? fromLocalDateTimeInput(taskCompletedAtInput)
      : undefined;

    const shouldStartClock = taskStartClockNow && taskStatus !== 'done';
    const resolvedStatus: ProjectTaskStatus =
      shouldStartClock && taskStatus === 'todo' ? 'in_progress' : taskStatus;
    const resolvedActualStart = shouldStartClock
      ? parsedActualStart || editingTask?.actualStartAt || nowIso
      : parsedActualStart;

    let resolvedElapsed = editingTask?.elapsedSeconds ?? 0;
    let resolvedTimerStart = shouldStartClock
      ? editingTask?.timerStartedAtMs || now
      : editingTask?.timerStartedAtMs;

    if (resolvedStatus === 'done') {
      if (editingTask?.timerStartedAtMs) {
        resolvedElapsed = getTaskCurrentElapsedSeconds(editingTask, now);
      }
      resolvedTimerStart = undefined;
    }

    const linkedChunk = selectedProjectChunks.find(c => c.id === taskWorkChunkId);
    const resolvedPhase = linkedChunk?.title || taskPhase.trim() || DEFAULT_PHASES[0];

    const payload: ProjectTaskItem = {
      id: editingTask?.id || `ptsk-${now}-${Math.random().toString(36).substring(2, 6)}`,
      projectId: selectedProject.id,
      workChunkId: linkedChunk?.id,
      title: taskTitle.trim(),
      description: taskDesc.trim() || undefined,
      phase: resolvedPhase,
      status: resolvedStatus,
      priority: taskPriority,
      scheduledDate: taskSchedDate,
      scheduledTime: taskSchedTime || getCurrentLocalHm(),
      dueDate: taskSkipDueDate ? undefined : taskDueDate,
      dueTime: taskSkipDueDate ? undefined : taskDueTime || undefined,
      actualStartAt: resolvedActualStart,
      timeLimitMinutes: mins,
      elapsedSeconds: resolvedElapsed,
      timerStartedAtMs: resolvedTimerStart,
      timeLimitAlerted:
        editingTask && mins * 60 > resolvedElapsed
          ? false
          : editingTask?.timeLimitAlerted ?? false,
      reminderMinutesBefore: Math.max(0, parseInt(taskReminderMins || '0', 10) || 0),
      orderIndex: nextOrder,
      subtasks: editingTask?.subtasks,
      completedAt:
        resolvedStatus === 'done'
          ? parsedCompletedAt || editingTask?.completedAt || nowIso
          : undefined,
      createdAt: editingTask?.createdAt || nowIso,
      updatedAt: nowIso
    };
    await onSaveProjectTask(payload);
    setIsTaskModalOpen(false);
  };

  const handleCycleTaskStatus = (task: ProjectTaskItem) => {
    const nextStatus: ProjectTaskStatus =
      task.status === 'todo' ? 'in_progress' : task.status === 'in_progress' ? 'done' : 'todo';
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    let elapsed = task.elapsedSeconds;
    if (nextStatus === 'done' && task.timerStartedAtMs) {
      elapsed = getTaskCurrentElapsedSeconds(task, now);
    }
    onSaveProjectTask({
      ...task,
      status: nextStatus,
      actualStartAt:
        nextStatus === 'in_progress'
          ? task.actualStartAt || nowIso
          : task.actualStartAt,
      elapsedSeconds: elapsed,
      timerStartedAtMs: nextStatus === 'done' ? undefined : task.timerStartedAtMs,
      completedAt: nextStatus === 'done' ? nowIso : undefined,
      updatedAt: nowIso
    });
  };

  // Subtask CRUD & Synchronization
  const handleAddSubtask = async (task: ProjectTaskItem) => {
    const draft = (subtaskDraftByTaskId[task.id] || '').trim();
    if (!draft) return;
    const nowIso = new Date().toISOString();
    const nextSubtasks: ProjectSubtaskItem[] = [
      ...(task.subtasks || []),
      {
        id: `sub-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        title: draft,
        completed: false
      }
    ];
    // Adding an incomplete subtask to a completed task moves it back to in_progress
    const nextStatus: ProjectTaskStatus = task.status === 'done' ? 'in_progress' : task.status;
    await onSaveProjectTask({
      ...task,
      status: nextStatus,
      completedAt: undefined,
      subtasks: nextSubtasks,
      updatedAt: nowIso
    });
    setSubtaskDraftByTaskId(prev => ({ ...prev, [task.id]: '' }));
  };

  const handleToggleSubtask = async (task: ProjectTaskItem, subtaskId: string) => {
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const current = task.subtasks || [];
    const nextSubtasks = current.map(s =>
      s.id === subtaskId ? { ...s, completed: !s.completed } : s
    );
    const allCompleted = nextSubtasks.length > 0 && nextSubtasks.every(s => s.completed);
    const anyCompleted = nextSubtasks.some(s => s.completed);

    let nextStatus = task.status;
    let nextCompletedAt = task.completedAt;
    let nextTimerStart = task.timerStartedAtMs;
    let nextElapsed = task.elapsedSeconds;

    if (allCompleted) {
      nextStatus = 'done';
      if (task.timerStartedAtMs) {
        nextElapsed = getTaskCurrentElapsedSeconds(task, now);
      }
      nextTimerStart = undefined;
      nextCompletedAt = task.completedAt || nowIso;
    } else if (task.status === 'done') {
      nextStatus = 'in_progress';
      nextCompletedAt = undefined;
    } else if (anyCompleted && task.status === 'todo') {
      nextStatus = 'in_progress';
    }

    await onSaveProjectTask({
      ...task,
      status: nextStatus,
      actualStartAt:
        nextStatus === 'in_progress' ? task.actualStartAt || nowIso : task.actualStartAt,
      elapsedSeconds: nextElapsed,
      timerStartedAtMs: nextTimerStart,
      completedAt: nextCompletedAt,
      subtasks: nextSubtasks,
      updatedAt: nowIso
    });
  };

  const handleDeleteSubtask = async (task: ProjectTaskItem, subtaskId: string) => {
    const nowIso = new Date().toISOString();
    const nextSubtasks = (task.subtasks || []).filter(s => s.id !== subtaskId);
    await onSaveProjectTask({
      ...task,
      subtasks: nextSubtasks.length > 0 ? nextSubtasks : undefined,
      updatedAt: nowIso
    });
  };

  // Reusable Task Row Renderer (shared by Work Chunk containers and Legacy Unassigned tasks)
  const renderTaskRow = (task: ProjectTaskItem) => {
    const elapsedSec = getTaskCurrentElapsedSeconds(task, nowMs);
    const limitSec = Math.max(60, (task.timeLimitMinutes || 30) * 60);
    const remainingSec = limitSec - elapsedSec;
    const isRunning = Boolean(task.timerStartedAtMs);
    const isOverLimit = remainingSec <= 0;
    const usedPct = Math.min(100, Math.round((elapsedSec / limitSec) * 100));
    const taskDaysLeft = task.dueDate ? getProjectDaysRemaining(task.dueDate) : null;
    const taskProgress = computeTaskProgress(task);
    const subSummary = getSubtaskSummary(task);
    const subtasks = task.subtasks || [];
    const draftVal = subtaskDraftByTaskId[task.id] || '';

    return (
      <div
        key={task.id}
        className="py-3 px-2.5 space-y-2.5 hover:bg-slate-950/60 transition-colors rounded-lg"
      >
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          {/* Left: Status toggle + Task Info */}
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => handleCycleTaskStatus(task)}
              title="Cycle status (To Do → In Progress → Done)"
              className="mt-0.5 text-slate-400 hover:text-indigo-400 transition-colors shrink-0 cursor-pointer"
            >
              {task.status === 'done' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              ) : task.status === 'in_progress' ? (
                <Clock className="w-4 h-4 text-amber-400" />
              ) : (
                <Circle className="w-4 h-4 text-slate-500" />
              )}
            </button>

            <div className="min-w-0 space-y-1 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className={`text-sm font-semibold ${
                    task.status === 'done' ? 'line-through text-slate-500' : 'text-white'
                  }`}
                >
                  {task.title}
                </span>
                <span className={`text-[11px] font-medium ${PRIORITY_META[task.priority].textClass}`}>
                  {PRIORITY_META[task.priority].label}
                </span>
                <span className="text-[11px] font-mono text-indigo-300 tabular-nums">
                  · {taskProgress}%
                </span>
                {subSummary.total > 0 && (
                  <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                    · {subSummary.completed}/{subSummary.total} subtasks
                  </span>
                )}
              </div>

              {task.description && (
                <p className="text-xs text-slate-400 line-clamp-2">{task.description}</p>
              )}

              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-400 font-mono tabular-nums">
                <span>
                  {task.actualStartAt
                    ? `Clock Started: ${formatIsoDateTimeShort(task.actualStartAt)}`
                    : `Start: ${task.scheduledDate} ${task.scheduledTime}`}
                </span>
                <span aria-hidden="true">·</span>
                {task.status === 'done' && task.completedAt ? (
                  <span className="text-emerald-400 font-medium">
                    Completed: {formatIsoDateTimeShort(task.completedAt)}
                  </span>
                ) : task.dueDate && taskDaysLeft !== null ? (
                  <span
                    className={
                      task.status === 'done'
                        ? 'text-slate-500'
                        : taskDaysLeft < 0
                        ? 'text-rose-400 font-semibold'
                        : taskDaysLeft === 0
                        ? 'text-amber-300 font-semibold'
                        : 'text-slate-400'
                    }
                  >
                    Due: {task.dueDate}
                    {task.dueTime ? ` ${task.dueTime}` : ''}
                  </span>
                ) : (
                  <span className="text-sky-400">No due date · Ends on completion</span>
                )}
                <span aria-hidden="true">·</span>
                <span>Limit: {task.timeLimitMinutes}m</span>
                {(isRunning || elapsedSec > 0 || task.status === 'done') && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className={isRunning ? 'text-emerald-400 font-semibold' : 'text-slate-300'}>
                      Time Spent: {formatTaskDurationClock(elapsedSec)}
                    </span>
                  </>
                )}
                {task.reminderMinutesBefore > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Remind: {task.reminderMinutesBefore}m prior</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Right: Live Time-Limit Tracker & Controls */}
          <div className="flex flex-wrap items-center gap-3 min-w-0 max-w-full pl-7 xl:pl-0 xl:justify-end">
            <div className="w-44 sm:w-48 space-y-1 shrink-0">
              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                <span
                  className={
                    isRunning
                      ? 'text-emerald-400 font-bold inline-flex items-center gap-1.5'
                      : elapsedSec > 0
                      ? 'text-slate-200 font-semibold'
                      : 'text-slate-400'
                  }
                >
                  {isRunning && (
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                  )}
                  <span>Spent {formatTaskDurationClock(elapsedSec)}</span>
                </span>
                <span
                  className={
                    isOverLimit && task.status !== 'done'
                      ? 'text-rose-400 font-bold'
                      : 'text-slate-400'
                  }
                >
                  {isOverLimit
                    ? `Over +${formatTaskDurationClock(Math.abs(remainingSec))}`
                    : `${formatTaskDurationClock(remainingSec)} left`}
                </span>
              </div>
              <div className="h-1.5 w-full bg-slate-950 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-200 ${
                    isOverLimit
                      ? 'bg-rose-500'
                      : usedPct >= 80
                      ? 'bg-amber-500'
                      : isRunning
                      ? 'bg-emerald-500'
                      : 'bg-indigo-500'
                  }`}
                  style={{ width: `${usedPct}%` }}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {task.status !== 'done' && (
                <>
                  {isRunning ? (
                    <button
                      type="button"
                      onClick={() => onPauseTaskTimer(task.id)}
                      title="Pause task time-limit timer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-amber-600 hover:bg-amber-500 text-white rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Pause className="w-3 h-3" />
                      <span>Pause</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onStartTaskTimer(task.id)}
                      title="Start clock for this task"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Play className="w-3 h-3" />
                      <span>{elapsedSec > 0 ? 'Resume' : 'Start'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onEndTaskTimer(task.id)}
                    title="End task & record completion date/time"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Square className="w-3 h-3" />
                    <span>End</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => onExtendTaskTimeLimit(task.id, 15)}
                title="Add +15 minutes to time limit"
                className="px-2 py-1.5 text-[11px] font-mono font-medium bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 rounded-lg transition-colors tabular-nums cursor-pointer"
              >
                +15m
              </button>

              {elapsedSec > 0 && (
                <button
                  type="button"
                  onClick={() => onResetTaskTimer(task.id)}
                  title="Reset tracked timer to 00:00"
                  className="p-1.5 text-slate-400 hover:text-white bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-lg transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={() => openEditTaskModal(task)}
                title="Edit task"
                className="p-1.5 text-slate-400 hover:text-indigo-300 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-lg transition-colors cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => void onDeleteProjectTask(task.id)}
                title="Delete task"
                className="p-1.5 text-slate-500 hover:text-rose-400 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-lg transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Subtasks Checklist under each Task */}
        <div className="ml-5 sm:ml-7 pl-3.5 sm:pl-4 border-l-2 border-slate-700/75 space-y-1.5">
          {subtasks.length > 0 && (
            <div className="space-y-1 pt-0.5">
              {subtasks.map(sub => (
                <div
                  key={sub.id}
                  className="flex items-center justify-between gap-2 text-xs py-0.5 group"
                >
                  <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sub.completed}
                      onChange={() => void handleToggleSubtask(task, sub.id)}
                      className="rounded border-slate-700 bg-slate-900 text-indigo-500 focus:ring-indigo-500 cursor-pointer shrink-0"
                    />
                    <span
                      className={`truncate ${
                        sub.completed ? 'line-through text-slate-500' : 'text-slate-300'
                      }`}
                    >
                      {sub.title}
                    </span>
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setPendingSubitemDelete({
                        kind: 'subtask',
                        task,
                        subtaskId: sub.id,
                        label: sub.title
                      })
                    }
                    title="Remove subtask"
                    className="p-0.5 text-slate-600 hover:text-rose-400 opacity-70 group-hover:opacity-100 cursor-pointer shrink-0"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Quick Add Subtask Input */}
          <form
            onSubmit={e => {
              e.preventDefault();
              void handleAddSubtask(task);
            }}
            className="flex items-center gap-1.5 max-w-md pt-0.5"
          >
            <CheckSquare className="w-3 h-3 text-slate-600 shrink-0" />
            <input
              type="text"
              value={draftVal}
              onChange={e =>
                setSubtaskDraftByTaskId(prev => ({ ...prev, [task.id]: e.target.value }))
              }
              placeholder="Add subtask..."
              className="flex-1 px-2 py-1 text-[11px] bg-slate-950/80 border border-slate-800/80 rounded text-slate-200 placeholder-slate-600 focus:outline-none focus:border-indigo-500"
            />
            {draftVal.trim() && (
              <button
                type="submit"
                className="px-2 py-1 text-[11px] font-medium bg-slate-800 hover:bg-indigo-600 text-slate-200 hover:text-white rounded cursor-pointer shrink-0"
              >
                Add
              </button>
            )}
          </form>
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100 overflow-y-auto">
      <div className="max-w-[1440px] w-full mx-auto p-4 sm:p-6 space-y-5 flex-1 flex flex-col">
        {/* Top Page Header & Primary Navigation */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800/80 pb-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              Projects &amp; Project-Centric Roadmap
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Manage projects, Work Chunks, timed Tasks, and Subtasks in the Dashboard — automatically synchronized with your master Roadmap.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="flex items-center gap-1 p-1 bg-slate-900 rounded-lg border border-slate-800">
              <button
                type="button"
                onClick={() => setWorkspaceView('dashboard')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  workspaceView === 'dashboard'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <FolderKanban className="w-3.5 h-3.5 shrink-0" />
                <span>Project Dashboard</span>
              </button>

              {selectedProject && (
                <button
                  type="button"
                  onClick={() => setWorkspaceView('details')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    workspaceView === 'details'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5 shrink-0" />
                  <span>Project Details</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setWorkspaceView('roadmap')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  workspaceView === 'roadmap'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <MapIcon className="w-3.5 h-3.5 shrink-0" />
                <span>Roadmap</span>
              </button>

              <button
                type="button"
                onClick={() => setWorkspaceView('done')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  workspaceView === 'done'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Done List</span>
                {doneProjects.length > 0 && (
                  <span
                    className={`px-1.5 py-0.25 text-[10px] font-mono rounded-md tabular-nums ${
                      workspaceView === 'done'
                        ? 'bg-emerald-800/80 text-emerald-100'
                        : 'bg-slate-800 text-emerald-300'
                    }`}
                  >
                    {doneProjects.length}
                  </span>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={openNewProjectModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>New Project</span>
            </button>
          </div>
        </div>

        {/* Due Date Reminders & Time Limit Alerts Radar (Open Projects Only) */}
        {(reminderAlerts.dueProjects.length > 0 || reminderAlerts.limitHitTasks.length > 0) && (
          <div className="p-3.5 rounded-xl bg-amber-950/25 border border-amber-500/45 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BellRing className="w-4 h-4 text-amber-400 shrink-0 animate-attention-float" />
                <span className="text-xs font-semibold text-white">
                  Project Due Date &amp; Time-Limit Reminders
                </span>
              </div>
              <span className="text-xs font-mono text-amber-300 tabular-nums">
                {reminderAlerts.dueProjects.length} project {reminderAlerts.dueProjects.length === 1 ? 'reminder' : 'reminders'}
                {reminderAlerts.limitHitTasks.length > 0 ? ` · ${reminderAlerts.limitHitTasks.length} time-limit alert` : ''}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              {reminderAlerts.dueProjects.map(({ project, due }) => (
                <div
                  key={`rem-${project.id}`}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border ${
                    due.isMissed
                      ? 'bg-rose-950/40 border-rose-500/50'
                      : due.isNearDeadline
                      ? 'bg-amber-950/50 border-amber-500/60'
                      : 'bg-slate-900/90 border-slate-800'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedProjectId(project.id);
                      setWorkspaceView('details');
                    }}
                    className="inline-flex items-center gap-2 text-left hover:opacity-90 cursor-pointer"
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: project.color }}
                    />
                    <span className="font-semibold text-white truncate max-w-[160px]">{project.name}</span>
                    <span
                      className={`font-mono tabular-nums ${
                        due.isMissed
                          ? 'text-rose-300'
                          : due.isNearDeadline
                          ? 'text-amber-300 font-semibold'
                          : due.isDueToday
                          ? 'text-amber-300'
                          : 'text-slate-300'
                      }`}
                    >
                      {due.isNearDeadline
                        ? `Near deadline (${due.label}${project.dueTime ? ` · ${project.dueTime}` : ''})`
                        : due.daysLeft < 0
                        ? `Missed ${Math.abs(due.daysLeft)}d`
                        : due.isMissed
                        ? `Missed ${project.dueTime || ''}`
                        : due.isDueToday
                        ? `Due today${project.dueTime ? ` ${project.dueTime}` : ''}`
                        : `Due in ${due.daysLeft}d`}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCloseProjectToDone(project)}
                    title="Close project and move to Done List"
                    className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold bg-emerald-600/90 hover:bg-emerald-500 text-white rounded-md transition-colors cursor-pointer shrink-0"
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    <span>Close &amp; Done</span>
                  </button>
                </div>
              ))}

              {reminderAlerts.limitHitTasks.map(t => (
                <button
                  key={`lim-${t.id}`}
                  type="button"
                  onClick={() => {
                    setSelectedProjectId(t.projectId);
                    setWorkspaceView('details');
                  }}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900/60 border border-rose-500/50 text-left transition-colors cursor-pointer"
                >
                  <Hourglass className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  <span className="font-semibold text-white truncate max-w-[180px]">{t.title}</span>
                  <span className="font-mono text-rose-300 tabular-nums">
                    {t.timeLimitMinutes}m limit reached
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* VIEW 1: PROJECT DASHBOARD */}
        {workspaceView === 'dashboard' && (
          <div className="space-y-4">
            {/* Dashboard KPI Hairline Bar */}
            <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-800 rounded-xl bg-slate-900 divide-y lg:divide-y-0 lg:divide-x divide-slate-800">
              <div className="p-3.5">
                <div className="text-[11px] text-slate-400">Open Projects</div>
                <div className="text-lg font-bold font-mono tabular-nums text-white mt-0.5 flex flex-wrap items-baseline gap-x-2">
                  <span>{dashboardSummary.activeCount}</span>
                  {(doneProjects.length > 0 || archivedProjects.length > 0) && (
                    <span className="text-xs font-normal text-slate-500">
                      ({doneProjects.length} done{archivedProjects.length > 0 ? ` · ${archivedProjects.length} archived` : ''})
                    </span>
                  )}
                </div>
              </div>
              <div className="p-3.5">
                <div className="text-[11px] text-slate-400">Total Work Chunks</div>
                <div className="text-lg font-bold font-mono tabular-nums text-white mt-0.5">
                  {dashboardSummary.totalChunks}
                </div>
              </div>
              <div className="p-3.5">
                <div className="text-[11px] text-slate-400">Total Tasks</div>
                <div className="text-lg font-bold font-mono tabular-nums text-white mt-0.5">
                  {dashboardSummary.totalTasks}
                </div>
              </div>
              <div className="p-3.5">
                <div className="text-[11px] text-slate-400">Avg Derived Progress</div>
                <div className="text-lg font-bold font-mono tabular-nums text-indigo-300 mt-0.5">
                  {dashboardSummary.avgProgress}%
                </div>
              </div>
            </div>

            {/* Free-Form Real-Time Project Starter & Active Live Clocks */}
            <div className="rounded-xl bg-slate-900 border border-slate-800 divide-y divide-slate-800">
              <form
                onSubmit={handleQuickFreeformProjectStart}
                className="p-3.5 flex flex-col xl:flex-row xl:items-center gap-2.5"
              >
                <div className="flex items-center gap-2 shrink-0">
                  <Play className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="text-xs font-semibold text-white whitespace-nowrap">
                    Free-Form Real-Time Project
                  </span>
                </div>

                <input
                  type="text"
                  value={quickProjName}
                  onChange={e => setQuickProjName(e.target.value)}
                  placeholder="Project name — start real-time immediately (optional end time)..."
                  className="flex-1 min-w-[200px] px-3 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                />

                <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer shrink-0 select-none">
                  <input
                    type="checkbox"
                    checked={quickProjSetEndTime}
                    onChange={e => setQuickProjSetEndTime(e.target.checked)}
                    className="rounded border-slate-700 bg-slate-950 text-indigo-500 focus:ring-indigo-500"
                  />
                  <span>Set End Time</span>
                </label>

                {quickProjSetEndTime && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <div className="w-36">
                      <DatePickerField
                        value={quickProjEndDate}
                        min={getTodayIsoDate()}
                        onChange={setQuickProjEndDate}
                        ariaLabel="Free-form project end date"
                      />
                    </div>
                    <div className="w-28">
                      <TimePickerField
                        value={quickProjEndTime}
                        onChange={setQuickProjEndTime}
                        ariaLabel="Free-form project end time"
                      />
                    </div>
                    <select
                      value={quickProjNearMins}
                      onChange={e => setQuickProjNearMins(e.target.value)}
                      aria-label="Near-deadline notification lead time"
                      title="Alert when remaining time reaches this threshold"
                      className="px-2.5 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-indigo-500"
                    >
                      <option value="5">Alert 5m left</option>
                      <option value="15">Alert 15m left</option>
                      <option value="30">Alert 30m left</option>
                      <option value="60">Alert 1h left</option>
                      <option value="120">Alert 2h left</option>
                      <option value="0">Alert off</option>
                    </select>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={!quickProjName.trim()}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Play className="w-3 h-3" />
                  <span>Start Real-Time</span>
                </button>
              </form>

              {openProjects.some(p => Boolean(p.timerStartedAtMs)) && (
                <div className="px-3.5 py-2.5 bg-emerald-950/20 flex flex-wrap items-center gap-3">
                  {openProjects
                    .filter(p => Boolean(p.timerStartedAtMs))
                    .map(activeProj => {
                      const projElapsed = getProjectCurrentElapsedSeconds(activeProj, nowMs);
                      const projHasDeadline = activeProj.hasDeadline !== false && Boolean(activeProj.dueDate);
                      const projDue = getProjectDueStatus(
                        projHasDeadline ? activeProj.dueDate : undefined,
                        activeProj.dueTime,
                        new Date(nowMs),
                        activeProj.nearDeadlineMinutes ?? (activeProj.isFreeform && activeProj.dueTime ? 30 : 0)
                      );
                      return (
                        <div
                          key={`dash-live-${activeProj.id}`}
                          className="flex flex-wrap items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-950/90 border border-slate-800 text-xs"
                        >
                          <span className="relative flex items-center justify-center w-2 h-2 shrink-0">
                            <span
                              className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                                projDue.isMissed
                                  ? 'bg-rose-400'
                                  : projDue.isNearDeadline
                                  ? 'bg-amber-400'
                                  : 'bg-emerald-400'
                              }`}
                            />
                            <span
                              className={`relative inline-flex rounded-full h-1.5 w-1.5 ${
                                projDue.isMissed
                                  ? 'bg-rose-400'
                                  : projDue.isNearDeadline
                                  ? 'bg-amber-400'
                                  : 'bg-emerald-400'
                              }`}
                            />
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedProjectId(activeProj.id);
                              setWorkspaceView('details');
                            }}
                            className="font-semibold text-white hover:text-indigo-300 truncate max-w-[180px] cursor-pointer"
                          >
                            {activeProj.name}
                          </button>
                          <span className="font-mono font-bold text-emerald-400 tabular-nums">
                            {formatTaskDurationClock(projElapsed)}
                          </span>
                          {projHasDeadline ? (
                            <span
                              className={`text-[11px] font-mono tabular-nums ${
                                projDue.isMissed
                                  ? 'text-rose-400 font-semibold'
                                  : projDue.isNearDeadline
                                  ? 'text-amber-300 font-semibold'
                                  : 'text-slate-400'
                              }`}
                            >
                              · {projDue.isNearDeadline ? `Near Deadline (${projDue.label})` : `Ends ${activeProj.dueDate}${activeProj.dueTime ? ` ${activeProj.dueTime}` : ''}`}
                            </span>
                          ) : (
                            <span className="text-[11px] font-mono text-sky-400">· Open-ended</span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleToggleProjectRealtimeClock(activeProj)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium bg-slate-900 hover:bg-amber-600 text-amber-300 hover:text-white border border-slate-800 rounded cursor-pointer"
                          >
                            <Pause className="w-2.5 h-2.5" />
                            <span>Pause</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onEndProjectRealtime
                                ? onEndProjectRealtime(activeProj.id)
                                : void handleCloseProjectToDone(activeProj)
                            }
                            className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded cursor-pointer"
                          >
                            <Square className="w-2.5 h-2.5" />
                            <span>End Real-Time</span>
                          </button>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>

            {/* Dashboard Filter & Layout Toolbar */}
            <div className="p-3.5 bg-slate-900 border border-slate-800 rounded-xl flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-950 rounded-lg border border-slate-800">
                  {(
                    [
                      { id: 'active_all', label: `Open (${openProjects.length})` },
                      { id: 'planning', label: 'Planning' },
                      { id: 'active', label: 'In Progress' },
                      { id: 'on_hold', label: 'On Hold' },
                      { id: 'archived', label: `Archived (${archivedProjects.length})` }
                    ] as const
                  ).map(tab => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setDashboardFilter(tab.id)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        dashboardFilter === tab.id
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {doneProjects.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setWorkspaceView('done')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-emerald-950/50 hover:bg-emerald-900/60 text-emerald-300 border border-emerald-800/60 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Done List ({doneProjects.length})</span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-[200px] flex-1 sm:flex-initial">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={projectSearch}
                    onChange={e => setProjectSearch(e.target.value)}
                    placeholder="Filter projects or objectives..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <select
                  value={dashboardPriorityFilter}
                  onChange={e => setDashboardPriorityFilter(e.target.value as 'all' | ProjectPriority)}
                  aria-label="Filter projects by priority"
                  className="px-2.5 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-indigo-500"
                >
                  <option value="all">All Priorities</option>
                  <option value="urgent">Urgent</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>

                <div className="flex items-center gap-1 p-0.5 bg-slate-950 rounded-lg border border-slate-800">
                  <button
                    type="button"
                    onClick={() => setDashboardLayout('cards')}
                    title="Cards layout"
                    className={`p-1.5 rounded-md cursor-pointer transition-colors ${
                      dashboardLayout === 'cards' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDashboardLayout('list')}
                    title="List layout"
                    className={`p-1.5 rounded-md cursor-pointer transition-colors ${
                      dashboardLayout === 'list' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <List className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Projects Cards or List */}
            {filteredDashboardProjects.length === 0 ? (
              <div className="p-12 bg-slate-900 border border-slate-800 rounded-xl text-center space-y-3">
                <FolderKanban className="w-10 h-10 text-slate-600 mx-auto" />
                <h2 className="text-base font-bold text-white">
                  {dashboardFilter === 'archived'
                    ? 'No archived projects'
                    : openProjects.length === 0 && doneProjects.length > 0
                    ? 'All projects closed to Done List'
                    : projects.length === 0
                    ? 'Create Your First Project'
                    : 'No projects match your current filters'}
                </h2>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  {dashboardFilter === 'archived'
                    ? 'Archiving a project preserves its Work Chunks and Tasks while removing it from the active Roadmap.'
                    : openProjects.length === 0 && doneProjects.length > 0
                    ? 'Review completed project history in the Done List or start a new project.'
                    : 'Create a project, define its objectives, break scope into Work Chunks, and track Tasks & Subtasks.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {doneProjects.length > 0 && dashboardFilter !== 'archived' && (
                    <button
                      type="button"
                      onClick={() => setWorkspaceView('done')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Open Done List ({doneProjects.length})</span>
                    </button>
                  )}
                  {dashboardFilter !== 'archived' && (
                    <button
                      type="button"
                      onClick={openNewProjectModal}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>New Project</span>
                    </button>
                  )}
                </div>
              </div>
            ) : dashboardLayout === 'cards' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {filteredDashboardProjects.map(p => {
                  const metrics = computeProjectMetrics(p, workChunks, projectTasks);
                  const hasDeadline = p.hasDeadline !== false && Boolean(p.dueDate);
                  const due = getProjectDueStatus(
                    hasDeadline ? p.dueDate : undefined,
                    p.dueTime,
                    new Date(nowMs),
                    p.nearDeadlineMinutes ?? (p.isFreeform && p.dueTime ? 30 : 0)
                  );
                  const projRunning = Boolean(p.timerStartedAtMs);
                  const projElapsed = getProjectCurrentElapsedSeconds(p, nowMs);
                  const hasTaskRunning = projectTasks.some(
                    t => t.projectId === p.id && Boolean(t.timerStartedAtMs)
                  );
                  const hasRunning = projRunning || hasTaskRunning;
                  const showRealtimeTrack = Boolean(p.isFreeform) || projRunning || projElapsed > 0;

                  return (
                    <div
                      key={p.id}
                      className={`p-4 bg-slate-900 border rounded-xl flex flex-col justify-between gap-4 hover:border-slate-700 transition-colors ${
                        due.isNearDeadline && p.status !== 'completed'
                          ? 'border-amber-500/60'
                          : 'border-slate-800'
                      }`}
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <span
                              className="w-3 h-3 rounded-sm mt-1 shrink-0"
                              style={{ backgroundColor: p.color }}
                            />
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedProjectId(p.id);
                                  setWorkspaceView('details');
                                }}
                                className="text-sm font-bold text-white hover:text-indigo-300 text-left line-clamp-1 cursor-pointer"
                              >
                                {p.name}
                              </button>
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400 mt-0.5 tabular-nums">
                                <span className={STATUS_META[p.status].textClass}>
                                  {STATUS_META[p.status].label}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className={PRIORITY_META[p.priority].textClass}>
                                  {PRIORITY_META[p.priority].label}
                                </span>
                                {p.isFreeform && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-sky-400 font-medium">Free-Form</span>
                                  </>
                                )}
                                {p.archived && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-amber-300 font-medium">Archived</span>
                                  </>
                                )}
                                {hasRunning && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-emerald-400 font-mono">
                                      {projRunning
                                        ? `Live ${formatTaskDurationClock(projElapsed)}`
                                        : 'Clock Active'}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          <span className="text-sm font-bold font-mono tabular-nums text-white shrink-0">
                            {metrics.progress}%
                          </span>
                        </div>

                        {p.description && (
                          <p className="text-xs text-slate-400 line-clamp-2">{p.description}</p>
                        )}

                        <div className="h-1.5 w-full bg-slate-950 rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-200"
                            style={{ width: `${metrics.progress}%`, backgroundColor: p.color }}
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400 font-mono tabular-nums">
                          <span>
                            {hasDeadline
                              ? `${p.startDate} → ${p.dueDate}${p.dueTime ? ` ${p.dueTime}` : ''}`
                              : p.actualStartAt
                              ? `Started ${formatIsoDateTimeShort(p.actualStartAt)}`
                              : `Started ${p.startDate}`}
                          </span>
                          {hasDeadline && p.initialDueDate && p.initialDueDate !== p.dueDate && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-slate-400">1st Due {p.initialDueDate}</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              p.status === 'completed'
                                ? 'text-emerald-400'
                                : !hasDeadline
                                ? 'text-sky-400'
                                : due.isMissed
                                ? 'text-rose-400 font-semibold'
                                : due.isNearDeadline
                                ? 'text-amber-300 font-semibold'
                                : due.daysLeft <= 2
                                ? 'text-rose-400 font-semibold'
                                : due.daysLeft <= p.reminderDays
                                ? 'text-amber-300'
                                : 'text-slate-400'
                            }
                          >
                            {p.status === 'completed'
                              ? 'Completed'
                              : !hasDeadline
                              ? 'Open-Ended Real-Time'
                              : due.isNearDeadline
                              ? `Near Deadline · ${due.label}`
                              : due.daysLeft < 0
                              ? `${Math.abs(due.daysLeft)}d overdue`
                              : due.isMissed
                              ? `Missed ${p.dueTime || ''}`
                              : due.isDueToday
                              ? `Due today${p.dueTime ? ` ${p.dueTime}` : ''} · Urgent`
                              : due.daysLeft <= 2
                              ? `${due.daysLeft}d left · Urgent`
                              : `${due.daysLeft}d left`}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-300 font-mono tabular-nums">
                          <span>
                            {metrics.completedChunkCount}/{metrics.chunkCount} chunks
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {metrics.completedTaskCount}/{metrics.taskCount} tasks
                          </span>
                          {showRealtimeTrack && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className={projRunning ? 'text-emerald-400 font-semibold' : 'text-slate-300'}>
                                Clock {formatTaskDurationClock(projElapsed)}
                              </span>
                            </>
                          )}
                          {p.objectives && p.objectives.length > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{p.objectives.length} objectives</span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedProjectId(p.id);
                              setWorkspaceView('details');
                            }}
                            className="px-3 py-1.5 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                          >
                            Open Details
                          </button>
                          {!p.archived && p.status !== 'completed' && (
                            <button
                              type="button"
                              onClick={() => handleToggleProjectRealtimeClock(p)}
                              title={projRunning ? 'Pause project real-time clock' : 'Start real-time clock for project'}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                                projRunning
                                  ? 'bg-amber-600 hover:bg-amber-500 text-white'
                                  : 'bg-slate-950 hover:bg-slate-800 text-emerald-300 border border-slate-800'
                              }`}
                            >
                              {projRunning ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                              <span>{projRunning ? 'Pause' : projElapsed > 0 ? 'Resume' : 'Start Clock'}</span>
                            </button>
                          )}
                          {!p.archived && p.status !== 'completed' && (
                            <button
                              type="button"
                              onClick={() =>
                                projRunning && onEndProjectRealtime
                                  ? onEndProjectRealtime(p.id)
                                  : void handleCloseProjectToDone(p)
                              }
                              title="End real-time project & move to Done List"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-emerald-950/60 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-800/70 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{projRunning || p.isFreeform ? 'End Real-Time' : 'Done'}</span>
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditProjectModal(p)}
                            title="Edit Project"
                            className="p-1.5 text-slate-400 hover:text-indigo-300 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-lg cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleToggleProjectArchive(p)}
                            title={p.archived ? 'Restore Project' : 'Archive Project'}
                            className="p-1.5 text-slate-400 hover:text-amber-300 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-lg cursor-pointer"
                          >
                            {p.archived ? (
                              <ArchiveRestore className="w-3.5 h-3.5" />
                            ) : (
                              <Archive className="w-3.5 h-3.5" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => void onDeleteProject(p.id)}
                            title="Delete Project"
                            className="p-1.5 text-slate-400 hover:text-rose-400 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-lg cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              /* Dashboard List Layout */
              <div className="bg-slate-900 border border-slate-800 rounded-xl divide-y divide-slate-800 overflow-hidden">
                {filteredDashboardProjects.map(p => {
                  const metrics = computeProjectMetrics(p, workChunks, projectTasks);
                  const hasDeadline = p.hasDeadline !== false && Boolean(p.dueDate);
                  const due = getProjectDueStatus(
                    hasDeadline ? p.dueDate : undefined,
                    p.dueTime,
                    new Date(nowMs),
                    p.nearDeadlineMinutes ?? (p.isFreeform && p.dueTime ? 30 : 0)
                  );
                  const projRunning = Boolean(p.timerStartedAtMs);
                  const projElapsed = getProjectCurrentElapsedSeconds(p, nowMs);

                  return (
                    <div
                      key={p.id}
                      className="p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4 hover:bg-slate-800/30 transition-colors"
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <span
                          className="w-3 h-3 rounded-sm mt-1 shrink-0"
                          style={{ backgroundColor: p.color }}
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedProjectId(p.id);
                                setWorkspaceView('details');
                              }}
                              className="text-sm font-bold text-white hover:text-indigo-300 text-left cursor-pointer"
                            >
                              {p.name}
                            </button>
                            <span className={`text-xs font-medium ${STATUS_META[p.status].textClass}`}>
                              {STATUS_META[p.status].label}
                            </span>
                            <span className="text-slate-700" aria-hidden="true">·</span>
                            <span className={`text-xs font-medium ${PRIORITY_META[p.priority].textClass}`}>
                              {PRIORITY_META[p.priority].label}
                            </span>
                            {p.isFreeform && (
                              <>
                                <span className="text-slate-700" aria-hidden="true">·</span>
                                <span className="text-xs font-medium text-sky-400">Free-Form</span>
                              </>
                            )}
                            {projRunning && (
                              <>
                                <span className="text-slate-700" aria-hidden="true">·</span>
                                <span className="text-xs font-mono font-semibold text-emerald-400 tabular-nums">
                                  Live {formatTaskDurationClock(projElapsed)}
                                </span>
                              </>
                            )}
                            {p.archived && (
                              <>
                                <span className="text-slate-700" aria-hidden="true">·</span>
                                <span className="text-xs font-medium text-amber-300">Archived</span>
                              </>
                            )}
                          </div>
                          {p.description && (
                            <p className="text-xs text-slate-400 line-clamp-1">{p.description}</p>
                          )}
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-400 font-mono tabular-nums">
                            <span>
                              {hasDeadline
                                ? `${p.startDate} → ${p.dueDate}${p.dueTime ? ` ${p.dueTime}` : ''}`
                                : p.actualStartAt
                                ? `Started ${formatIsoDateTimeShort(p.actualStartAt)}`
                                : `Started ${p.startDate}`}
                            </span>
                            {hasDeadline && p.initialDueDate && p.initialDueDate !== p.dueDate && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>1st Due {p.initialDueDate}</span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span
                              className={
                                p.status === 'completed'
                                  ? 'text-emerald-400'
                                  : !hasDeadline
                                  ? 'text-sky-400'
                                  : due.isMissed
                                  ? 'text-rose-400 font-semibold'
                                  : due.isNearDeadline
                                  ? 'text-amber-300 font-semibold'
                                  : due.daysLeft <= 2
                                  ? 'text-rose-400 font-semibold'
                                  : due.daysLeft <= p.reminderDays
                                  ? 'text-amber-300'
                                  : ''
                              }
                            >
                              {p.status === 'completed'
                                ? 'Completed'
                                : !hasDeadline
                                ? 'Open-Ended Real-Time'
                                : due.isNearDeadline
                                ? `Near Deadline · ${due.label}`
                                : due.daysLeft < 0
                                ? `${Math.abs(due.daysLeft)}d overdue`
                                : due.isMissed
                                ? `Missed ${p.dueTime || ''}`
                                : due.isDueToday
                                ? `Due today${p.dueTime ? ` ${p.dueTime}` : ''} · Urgent`
                                : due.daysLeft <= 2
                                ? `${due.daysLeft}d left · Urgent`
                                : `${due.daysLeft}d left`}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {metrics.completedChunkCount}/{metrics.chunkCount} chunks
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {metrics.completedTaskCount}/{metrics.taskCount} tasks
                            </span>
                            {metrics.subtaskCount > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {metrics.completedSubtaskCount}/{metrics.subtaskCount} subtasks
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pl-6 xl:pl-0 shrink-0">
                        <div className="w-32 space-y-1">
                          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                            <span className="text-slate-400">Progress</span>
                            <span className="font-bold text-white">{metrics.progress}%</span>
                          </div>
                          <div className="h-1.5 w-full bg-slate-950 rounded-full overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{ width: `${metrics.progress}%`, backgroundColor: p.color }}
                            />
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setSelectedProjectId(p.id);
                            setWorkspaceView('details');
                          }}
                          className="px-3 py-1.5 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg cursor-pointer whitespace-nowrap"
                        >
                          Open Details
                        </button>
                        {!p.archived && p.status !== 'completed' && (
                          <button
                            type="button"
                            onClick={() => handleToggleProjectRealtimeClock(p)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap ${
                              projRunning
                                ? 'bg-amber-600 hover:bg-amber-500 text-white'
                                : 'bg-slate-950 hover:bg-slate-800 text-emerald-300 border border-slate-800'
                            }`}
                          >
                            {projRunning ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                            <span>{projRunning ? 'Pause' : projElapsed > 0 ? 'Resume' : 'Start Clock'}</span>
                          </button>
                        )}
                        {!p.archived && p.status !== 'completed' && (
                          <button
                            type="button"
                            onClick={() =>
                              projRunning && onEndProjectRealtime
                                ? onEndProjectRealtime(p.id)
                                : void handleCloseProjectToDone(p)
                            }
                            title="Close Project & Move to Done List"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-emerald-950/60 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-800/70 rounded-lg cursor-pointer whitespace-nowrap"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{projRunning || p.isFreeform ? 'End Real-Time' : 'Done'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditProjectModal(p)}
                          title="Edit Project"
                          className="p-1.5 text-slate-400 hover:text-indigo-300 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-lg cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleProjectArchive(p)}
                          title={p.archived ? 'Restore Project' : 'Archive Project'}
                          className="p-1.5 text-slate-400 hover:text-amber-300 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-lg cursor-pointer"
                        >
                          {p.archived ? (
                            <ArchiveRestore className="w-3.5 h-3.5" />
                          ) : (
                            <Archive className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteProject(p.id)}
                          title="Delete Project"
                          className="p-1.5 text-slate-400 hover:text-rose-400 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* VIEW 2: PROJECT DETAILS PAGE */}
        {workspaceView === 'details' && (
          !selectedProject || !selectedMetrics ? (
            <div className="p-12 bg-slate-900 border border-slate-800 rounded-xl text-center space-y-3">
              <FolderKanban className="w-10 h-10 text-slate-600 mx-auto" />
              <h2 className="text-base font-bold text-white">No Project Selected</h2>
              <p className="text-xs text-slate-400">
                Choose a project from the Dashboard or create a new one.
              </p>
              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setWorkspaceView('dashboard')}
                  className="px-3.5 py-2 text-xs font-medium bg-slate-950 hover:bg-slate-800 text-slate-200 border border-slate-800 rounded-lg cursor-pointer"
                >
                  Go to Dashboard
                </button>
                <button
                  type="button"
                  onClick={openNewProjectModal}
                  className="px-4 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg cursor-pointer"
                >
                  New Project
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Details Breadcrumb / Switcher Strip */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setWorkspaceView('dashboard')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>All Projects</span>
                  </button>

                  {projects.length > 1 && (
                    <select
                      value={selectedProject.id}
                      onChange={e => setSelectedProjectId(e.target.value)}
                      aria-label="Switch selected project"
                      className="px-3 py-1.5 text-xs bg-slate-900 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                    >
                      {projects.map(p => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                          {p.archived ? ' (Archived)' : ''}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setWorkspaceView('roadmap')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-indigo-300 border border-slate-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <MapIcon className="w-3.5 h-3.5" />
                  <span>View on Roadmap</span>
                </button>
              </div>

              {selectedProject.archived && (
                <div className="p-3.5 rounded-xl bg-amber-950/30 border border-amber-500/40 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <span className="text-amber-200">
                    This project is archived. Its Work Chunks and Tasks are preserved here, and it is hidden from the active Roadmap and reminders.
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleToggleProjectArchive(selectedProject)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold bg-amber-600 hover:bg-amber-500 text-white rounded-lg cursor-pointer shrink-0"
                  >
                    <ArchiveRestore className="w-3.5 h-3.5" />
                    <span>Restore to Active Roadmap</span>
                  </button>
                </div>
              )}

              {selectedProject.status === 'completed' && !selectedProject.archived && (
                <div className="p-3.5 rounded-xl bg-emerald-950/35 border border-emerald-500/40 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2 text-emerald-200">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>
                      Closed and recorded in the Done List
                      {selectedProject.completedAt
                        ? ` (${formatDoneTimestamp(selectedProject.completedAt)})`
                        : ''}
                      .
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setWorkspaceView('done')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold bg-slate-900 hover:bg-slate-800 text-emerald-300 border border-emerald-700/60 rounded-lg cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>View Done List</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openReopenProjectModal(selectedProject)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reopen &amp; Set New Due Date</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Project Details Master Card */}
              <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
                <div className="p-4 sm:p-5 border-b border-slate-800 space-y-4">
                  {/* Top Row: Project Info + Utility Controls */}
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span
                          className="w-3 h-3 rounded-sm shrink-0"
                          style={{ backgroundColor: selectedProject.color }}
                        />
                        <h2 className="text-lg font-bold text-white leading-snug">
                          {selectedProject.name}
                        </h2>
                        <span className={`text-xs font-medium whitespace-nowrap ${PRIORITY_META[selectedProject.priority].textClass}`}>
                          {PRIORITY_META[selectedProject.priority].label} Priority
                        </span>
                        {selectedProject.isFreeform && (
                          <span className="text-xs font-medium text-sky-400 whitespace-nowrap">
                            · Free-Form Real-Time
                          </span>
                        )}
                        {selectedProject.timerStartedAtMs && (
                          <span className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-emerald-400 tabular-nums whitespace-nowrap">
                            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                            <span>Live {formatTaskDurationClock(selectedTimeStats.projectElapsedSeconds)}</span>
                          </span>
                        )}
                      </div>

                      {selectedProject.description && (
                        <p className="text-xs text-slate-300 max-w-3xl leading-relaxed">
                          {selectedProject.description}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400 pt-0.5 font-mono tabular-nums">
                        <span className="inline-flex items-center gap-1.5 text-slate-300 whitespace-nowrap">
                          <CalendarClock className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                          <span>
                            {selectedTimeStats.hasDeadline
                              ? `${selectedProject.startDate} → ${selectedProject.dueDate}${selectedProject.dueTime ? ` · ${selectedProject.dueTime}` : ''}`
                              : selectedProject.actualStartAt
                              ? `Started ${formatIsoDateTimeShort(selectedProject.actualStartAt)} · Open-Ended`
                              : `Started ${selectedProject.startDate} · Open-Ended`}
                          </span>
                        </span>
                        {selectedTimeStats.hasDeadline &&
                          selectedProject.initialDueDate &&
                          selectedProject.initialDueDate !== selectedProject.dueDate && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-slate-300 whitespace-nowrap">
                                1st Due: {selectedProject.initialDueDate}
                                {selectedProject.initialDueTime ? ` ${selectedProject.initialDueTime}` : ''}
                              </span>
                            </>
                          )}
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                          <Bell className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          <span>
                            {selectedTimeStats.hasDeadline
                              ? `Reminder ${selectedProject.reminderDays}d prior${
                                  (selectedProject.nearDeadlineMinutes ?? 0) > 0
                                    ? ` · Near-deadline ${selectedProject.nearDeadlineMinutes}m`
                                    : ''
                                }`
                              : 'No due deadline'}
                            {selectedProject.soundAlert ? ' · Audio on' : ' · Silent'}
                          </span>
                        </span>
                      </div>
                    </div>

                    {/* Compact Utility Actions (Status / Edit / Archive / Delete) */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <select
                        value={selectedProject.status}
                        onChange={e => {
                          const nextStatus = e.target.value as ProjectStatus;
                          if (selectedProject.status === 'completed' && nextStatus !== 'completed') {
                            openReopenProjectModal(selectedProject);
                            return;
                          }
                          const now = Date.now();
                          const nowIso = new Date(now).toISOString();
                          onSaveProject({
                            ...selectedProject,
                            status: nextStatus,
                            elapsedSeconds:
                              nextStatus === 'completed' && selectedProject.timerStartedAtMs
                                ? getProjectCurrentElapsedSeconds(selectedProject, now)
                                : selectedProject.elapsedSeconds,
                            timerStartedAtMs:
                              nextStatus === 'completed' ? undefined : selectedProject.timerStartedAtMs,
                            completedAt:
                              nextStatus === 'completed'
                                ? selectedProject.completedAt || nowIso
                                : undefined,
                            updatedAt: nowIso
                          });
                        }}
                        aria-label="Project status"
                        className="px-2.5 py-1.5 text-xs font-medium bg-slate-950 border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-indigo-500 cursor-pointer"
                      >
                        <option value="planning">Status: Planning</option>
                        <option value="active">Status: In Progress</option>
                        <option value="on_hold">Status: On Hold</option>
                        <option value="completed">Status: Completed</option>
                      </select>

                      <button
                        type="button"
                        onClick={() => openEditProjectModal(selectedProject)}
                        title="Edit Project & Objectives"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-slate-950 hover:bg-slate-800 text-slate-200 border border-slate-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleToggleProjectArchive(selectedProject)}
                        title={selectedProject.archived ? 'Restore Project' : 'Archive Project'}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-slate-950 hover:bg-slate-800 text-slate-200 border border-slate-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                      >
                        {selectedProject.archived ? (
                          <>
                            <ArchiveRestore className="w-3.5 h-3.5 text-amber-300" />
                            <span>Restore</span>
                          </>
                        ) : (
                          <>
                            <Archive className="w-3.5 h-3.5" />
                            <span>Archive</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={async () => {
                          const deleted = await onDeleteProject(selectedProject.id);
                          if (deleted !== false) {
                            setWorkspaceView('dashboard');
                          }
                        }}
                        title="Delete Project"
                        className="p-1.5 text-slate-400 hover:text-rose-400 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-lg transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Action Bar Row: Real-Time Clock Controls & Work Breakdown Creation */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-slate-800/80">
                    <div className="flex flex-wrap items-center gap-2">
                      {selectedProject.status !== 'completed' && !selectedProject.archived && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleToggleProjectRealtimeClock(selectedProject)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                              selectedProject.timerStartedAtMs
                                ? 'bg-amber-600 hover:bg-amber-500 text-white'
                                : 'bg-slate-950 hover:bg-slate-800 text-emerald-300 border border-emerald-700/60'
                            }`}
                          >
                            {selectedProject.timerStartedAtMs ? (
                              <Pause className="w-3.5 h-3.5" />
                            ) : (
                              <Play className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {selectedProject.timerStartedAtMs
                                ? 'Pause Real-Time'
                                : selectedTimeStats.projectElapsedSeconds > 0
                                ? 'Resume Real-Time'
                                : 'Start Real-Time'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              selectedProject.timerStartedAtMs && onEndProjectRealtime
                                ? onEndProjectRealtime(selectedProject.id)
                                : void handleCloseProjectToDone(selectedProject)
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                          >
                            {selectedProject.timerStartedAtMs || selectedProject.isFreeform ? (
                              <Square className="w-3.5 h-3.5" />
                            ) : (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {selectedProject.timerStartedAtMs || selectedProject.isFreeform
                                ? 'End Real-Time & Done'
                                : 'Close & Move to Done'}
                            </span>
                          </button>
                        </>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={openNewChunkModal}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-950 hover:bg-slate-800 text-indigo-300 border border-indigo-500/50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Work Chunk</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openNewTaskModal()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Task</span>
                      </button>
                    </div>
                  </div>

                  {/* Single-Elevation Hairline KPI Strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 border border-slate-800 rounded-lg bg-slate-950 divide-y sm:divide-y-0 sm:divide-x divide-slate-800">
                    <div className="p-3 space-y-1">
                      <div className="text-[11px] text-slate-400">Derived Project Progress</div>
                      <div className="text-base font-bold font-mono tabular-nums text-white">
                        {selectedMetrics.progress}%
                        <span className="text-xs font-normal text-slate-400 ml-1.5">
                          ({selectedMetrics.completedChunkCount}/{selectedMetrics.chunkCount} chunks)
                        </span>
                      </div>
                      <div className="h-1 w-full bg-slate-900 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-200"
                          style={{
                            width: `${selectedMetrics.progress}%`,
                            backgroundColor: selectedProject.color
                          }}
                        />
                      </div>
                    </div>

                    <div className="p-3">
                      <div className="text-[11px] text-slate-400">Tasks &amp; Subtasks</div>
                      <div className="text-base font-bold font-mono tabular-nums text-white mt-0.5">
                        {selectedMetrics.completedTaskCount} / {selectedMetrics.taskCount}
                        {selectedMetrics.subtaskCount > 0 && (
                          <span className="text-xs font-normal text-slate-400 ml-1.5">
                            · {selectedMetrics.completedSubtaskCount}/{selectedMetrics.subtaskCount} sub
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="p-3">
                      <div className="text-[11px] text-slate-400">
                        {selectedProject.isFreeform ? 'Real-Time Clock / Budget' : 'Tracked / Time Budget'}
                      </div>
                      <div
                        className={`text-base font-bold font-mono tabular-nums mt-0.5 ${
                          selectedProject.timerStartedAtMs ? 'text-emerald-400' : 'text-indigo-300'
                        }`}
                      >
                        {formatTaskDurationClock(selectedTimeStats.totalTrackedSeconds)}
                        {selectedTimeStats.totalBudgetMinutes > 0 && (
                          <span className="text-xs font-normal text-slate-400 ml-1.5">
                            / {selectedTimeStats.totalBudgetMinutes}m
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="p-3">
                      <div className="text-[11px] text-slate-400">
                        {selectedTimeStats.hasDeadline ? 'Project Due' : 'Real-Time Schedule'}
                      </div>
                      <div
                        className={`text-base font-bold font-mono tabular-nums mt-0.5 ${
                          selectedProject.status === 'completed'
                            ? 'text-emerald-400'
                            : !selectedTimeStats.hasDeadline
                            ? 'text-sky-400'
                            : selectedTimeStats.dueStatus?.isMissed
                            ? 'text-rose-400'
                            : selectedTimeStats.dueStatus?.isNearDeadline
                            ? 'text-amber-300'
                            : selectedTimeStats.daysLeft <= selectedProject.reminderDays
                            ? 'text-amber-300'
                            : 'text-white'
                        }`}
                      >
                        {selectedProject.status === 'completed'
                          ? 'Completed'
                          : !selectedTimeStats.hasDeadline
                          ? 'Open-Ended'
                          : selectedTimeStats.dueStatus?.isNearDeadline
                          ? `Near · ${selectedTimeStats.dueStatus.label}`
                          : selectedTimeStats.daysLeft < 0
                          ? `${Math.abs(selectedTimeStats.daysLeft)}d overdue`
                          : selectedTimeStats.dueStatus?.isMissed
                          ? `Missed ${selectedProject.dueTime || ''}`
                          : selectedTimeStats.daysLeft === 0
                          ? 'Due today'
                          : `In ${selectedTimeStats.daysLeft}d`}
                      </div>
                    </div>
                  </div>

                  {/* Project Objectives Section */}
                  <div className="p-3.5 rounded-lg bg-slate-950 border border-slate-800 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                        <Target className="w-3.5 h-3.5 text-indigo-400" />
                        <span>Project Objectives</span>
                      </div>
                      <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                        {(selectedProject.objectives || []).length} defined
                      </span>
                    </div>

                    {(selectedProject.objectives || []).length > 0 && (
                      <ul className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                        {(selectedProject.objectives || []).map((obj, idx) => (
                          <li
                            key={`obj-${idx}`}
                            className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs bg-slate-900 border border-slate-800/80 rounded-md text-slate-200"
                          >
                            <span className="truncate">
                              <span className="font-mono text-indigo-400 mr-1.5">{idx + 1}.</span>
                              {obj}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setPendingSubitemDelete({
                                  kind: 'objective',
                                  idx,
                                  label: obj
                                })
                              }
                              title="Remove objective"
                              className="p-0.5 text-slate-500 hover:text-rose-400 cursor-pointer shrink-0"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}

                    <form onSubmit={handleAddInlineObjective} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={newObjectiveInput}
                        onChange={e => setNewObjectiveInput(e.target.value)}
                        placeholder="Add a key project objective or milestone outcome..."
                        className="flex-1 px-3 py-1.5 text-xs bg-slate-900 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                      />
                      <button
                        type="submit"
                        disabled={!newObjectiveInput.trim()}
                        className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-indigo-600 disabled:opacity-40 text-slate-200 hover:text-white rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                      >
                        Add Objective
                      </button>
                    </form>
                  </div>

                  {/* Sub-Navigation & Work Chunk / Task Filters */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex items-center gap-1 p-1 bg-slate-950 rounded-lg border border-slate-800">
                      <button
                        type="button"
                        onClick={() => setDetailsSubTab('hierarchy')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                          detailsSubTab === 'hierarchy'
                            ? 'bg-indigo-600 text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <ListTodo className="w-3.5 h-3.5" />
                        <span>Work Chunks &amp; Tasks</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDetailsSubTab('timeline')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                          detailsSubTab === 'timeline'
                            ? 'bg-indigo-600 text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <CalendarRange className="w-3.5 h-3.5" />
                        <span>Project Timeline</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={chunkStatusFilter}
                        onChange={e => setChunkStatusFilter(e.target.value as 'all' | WorkChunkStatus)}
                        aria-label="Filter Work Chunks by status"
                        className="px-2.5 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-slate-300 focus:outline-none focus:border-indigo-500"
                      >
                        <option value="all">All Work Chunks ({selectedProjectChunks.length})</option>
                        <option value="todo">Chunk: To Do</option>
                        <option value="in_progress">Chunk: In Progress</option>
                        <option value="blocked">Chunk: Blocked</option>
                        <option value="completed">Chunk: Completed</option>
                      </select>

                      <div className="flex items-center gap-1 p-0.5 bg-slate-950 rounded-lg border border-slate-800">
                        {(['all', 'todo', 'in_progress', 'done'] as const).map(st => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setTaskStatusFilter(st)}
                            className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                              taskStatusFilter === st
                                ? 'bg-slate-800 text-white'
                                : 'text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {st === 'all'
                              ? 'All Tasks'
                              : st === 'todo'
                              ? 'To Do'
                              : st === 'in_progress'
                              ? 'In Progress'
                              : 'Done'}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* DETAILS BODY */}
                {detailsSubTab === 'hierarchy' ? (
                  <div className="p-4 sm:p-5 space-y-5">
                    {/* Quick Real-Time Task Starter */}
                    <div className="rounded-lg bg-slate-950 border border-slate-800 divide-y divide-slate-800/80">
                      <form
                        onSubmit={handleQuickRealtimeSubmit}
                        className="p-3 flex flex-col md:flex-row md:items-center gap-2.5"
                      >
                        <div className="flex items-center gap-2 shrink-0">
                          <Play className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          <span className="text-xs font-semibold text-slate-200 whitespace-nowrap">
                            Real-Time Task
                          </span>
                        </div>
                        <input
                          type="text"
                          value={quickTaskTitle}
                          onChange={e => setQuickTaskTitle(e.target.value)}
                          placeholder="Enter task & start clock immediately..."
                          className="flex-1 min-w-[180px] px-3 py-1.5 text-xs bg-slate-900 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                        />
                        {selectedProjectChunks.length > 0 && (
                          <select
                            value={quickTaskChunkId}
                            onChange={e => setQuickTaskChunkId(e.target.value)}
                            aria-label="Target Work Chunk"
                            className="px-2.5 py-1.5 text-xs bg-slate-900 border border-slate-800 rounded-lg text-slate-300 focus:outline-none focus:border-indigo-500 max-w-[210px]"
                          >
                            {selectedProjectChunks.map(c => (
                              <option key={c.id} value={c.id}>
                                Chunk: {c.title}
                              </option>
                            ))}
                          </select>
                        )}
                        <div className="flex items-center gap-1.5 shrink-0">
                          <input
                            type="number"
                            min="1"
                            max="1440"
                            value={quickTaskLimit}
                            onChange={e => setQuickTaskLimit(e.target.value)}
                            aria-label="Time limit in minutes"
                            className="w-16 px-2 py-1.5 text-xs bg-slate-900 border border-slate-800 rounded-lg text-white font-mono tabular-nums text-right focus:outline-none focus:border-indigo-500"
                          />
                          <span className="text-[11px] text-slate-400 font-mono">min</span>
                        </div>
                        <button
                          type="submit"
                          disabled={!quickTaskTitle.trim()}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Play className="w-3 h-3" />
                          <span>Start Clock Now</span>
                        </button>
                      </form>

                      {selectedProjectTasks.some(t => Boolean(t.timerStartedAtMs) && t.status !== 'done') && (
                        <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 bg-emerald-950/20">
                          <div className="flex flex-wrap items-center gap-3 text-xs">
                            {selectedProjectTasks
                              .filter(t => Boolean(t.timerStartedAtMs) && t.status !== 'done')
                              .map(activeT => {
                                const activeElapsed = getTaskCurrentElapsedSeconds(activeT, nowMs);
                                return (
                                  <div key={`live-${activeT.id}`} className="flex items-center gap-2">
                                    <span className="relative flex items-center justify-center w-2 h-2 shrink-0">
                                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                                      <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-400" />
                                    </span>
                                    <span className="font-semibold text-white truncate max-w-[200px]">
                                      {activeT.title}
                                    </span>
                                    <span className="font-mono font-bold text-emerald-400 tabular-nums">
                                      Time Spent: {formatTaskDurationClock(activeElapsed)}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => onPauseTaskTimer(activeT.id)}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium bg-slate-900 hover:bg-amber-600 text-amber-300 hover:text-white border border-slate-800 rounded cursor-pointer"
                                    >
                                      <Pause className="w-2.5 h-2.5" />
                                      <span>Pause</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => onEndTaskTimer(activeT.id)}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded cursor-pointer"
                                    >
                                      <Square className="w-2.5 h-2.5" />
                                      <span>End</span>
                                    </button>
                                  </div>
                                );
                              })}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Work Chunks Hierarchy */}
                    {selectedProjectChunks.length === 0 && unassignedProjectTasks.length === 0 ? (
                      <div className="p-10 border border-slate-800 rounded-xl bg-slate-950 text-center space-y-3">
                        <Layers className="w-8 h-8 text-slate-600 mx-auto" />
                        <p className="text-sm font-semibold text-white">No Work Chunks yet</p>
                        <p className="text-xs text-slate-400 max-w-md mx-auto">
                          Create Work Chunks to structure this project&apos;s scope, dates, and dependencies — every Work Chunk will automatically appear on your Roadmap.
                        </p>
                        <div className="flex flex-wrap items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={openNewChunkModal}
                            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition-colors cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Create First Work Chunk</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {filteredSelectedProjectChunks.map((chunk, chunkIdx) => {
                          const allChunkTasks = getTasksForWorkChunk(
                            selectedProjectTasks,
                            selectedProject.id,
                            chunk.id
                          );
                          const visibleChunkTasks = allChunkTasks.filter(
                            t => taskStatusFilter === 'all' || t.status === taskStatusFilter
                          );
                          const chunkMetrics = computeWorkChunkMetrics(chunk, allChunkTasks);
                          const isChunkExpanded = expandedChunkIds[chunk.id] ?? true;
                          const depTitles = (chunk.dependencies || [])
                            .map(dId => selectedProjectChunks.find(sc => sc.id === dId)?.title)
                            .filter((t): t is string => Boolean(t));
                          const statusMeta = CHUNK_STATUS_META[chunk.status];
                          const isOverdue =
                            chunk.status !== 'completed' &&
                            getProjectDaysRemaining(chunk.targetEndDate) < 0;

                          return (
                            <div
                              key={chunk.id}
                              className="bg-slate-950 border border-slate-800 rounded-xl overflow-hidden"
                            >
                              {/* Work Chunk Header */}
                              <div className="p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-950">
                                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedChunkIds(prev => ({
                                        ...prev,
                                        [chunk.id]: !isChunkExpanded
                                      }))
                                    }
                                    title={isChunkExpanded ? 'Collapse Work Chunk' : 'Expand Work Chunk'}
                                    className="mt-0.5 p-1 text-slate-400 hover:text-white bg-slate-900 border border-slate-800 rounded cursor-pointer shrink-0"
                                  >
                                    {isChunkExpanded ? (
                                      <ChevronDown className="w-3.5 h-3.5" />
                                    ) : (
                                      <ChevronRight className="w-3.5 h-3.5" />
                                    )}
                                  </button>

                                  <div className="min-w-0 flex-1 space-y-1">
                                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                                      <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                                        #{chunkIdx + 1}
                                      </span>
                                      <h3 className="text-sm font-bold text-white">{chunk.title}</h3>
                                      <span className={`text-xs font-medium ${PRIORITY_META[chunk.priority].textClass}`}>
                                        {PRIORITY_META[chunk.priority].label}
                                      </span>
                                      <span className="text-slate-700" aria-hidden="true">·</span>
                                      <span className={`text-xs font-medium ${statusMeta.textClass}`}>
                                        {statusMeta.label}
                                      </span>
                                    </div>

                                    {chunk.description && (
                                      <p className="text-xs text-slate-400">{chunk.description}</p>
                                    )}

                                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-400 font-mono tabular-nums">
                                      <span className={isOverdue ? 'text-rose-400 font-semibold' : ''}>
                                        <Flag className="w-3 h-3 inline mr-1 opacity-75" />
                                        {chunk.startDate} → {chunk.targetEndDate}
                                        {isOverdue ? ' (Overdue)' : ''}
                                      </span>
                                      <span aria-hidden="true">·</span>
                                      <span>
                                        {chunkMetrics.completedTaskCount}/{chunkMetrics.taskCount} tasks
                                      </span>
                                      {chunkMetrics.subtaskCount > 0 && (
                                        <>
                                          <span aria-hidden="true">·</span>
                                          <span>
                                            {chunkMetrics.completedSubtaskCount}/{chunkMetrics.subtaskCount} subtasks
                                          </span>
                                        </>
                                      )}
                                      {depTitles.length > 0 && (
                                        <>
                                          <span aria-hidden="true">·</span>
                                          <span className="inline-flex items-center gap-1 text-indigo-300">
                                            <GitBranch className="w-3 h-3" />
                                            <span>Depends on: {depTitles.join(', ')}</span>
                                          </span>
                                        </>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                {/* Right: Derived Chunk Progress & Controls */}
                                <div className="flex flex-wrap items-center gap-2 pl-7 lg:pl-0 shrink-0">
                                  <div className="w-32 space-y-1 mr-1">
                                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                                      <span className="text-slate-500">Progress</span>
                                      <span className="font-bold text-white">{chunkMetrics.progress}%</span>
                                    </div>
                                    <div className="h-1.5 w-full bg-slate-900 rounded-full overflow-hidden">
                                      <div
                                        className={`h-full rounded-full transition-all duration-200 ${statusMeta.barClass}`}
                                        style={{ width: `${chunkMetrics.progress}%` }}
                                      />
                                    </div>
                                  </div>

                                  <select
                                    value={chunk.status}
                                    onChange={e =>
                                      void onSaveWorkChunk({
                                        ...chunk,
                                        status: e.target.value as WorkChunkStatus,
                                        updatedAt: new Date().toISOString()
                                      })
                                    }
                                    aria-label={`Status for ${chunk.title}`}
                                    className="px-2 py-1 text-[11px] font-medium bg-slate-900 border border-slate-800 rounded-md text-slate-200 focus:outline-none focus:border-indigo-500 cursor-pointer"
                                  >
                                    <option value="todo">To Do</option>
                                    <option value="in_progress">In Progress</option>
                                    <option value="blocked">Blocked</option>
                                    <option value="completed">Completed</option>
                                  </select>

                                  {chunkStatusFilter === 'all' && (
                                    <div className="flex items-center gap-0.5">
                                      <button
                                        type="button"
                                        disabled={chunkIdx === 0}
                                        onClick={() => void handleMoveWorkChunk(chunk.id, 'up')}
                                        title="Move Work Chunk up"
                                        className="p-1 text-slate-400 hover:text-white disabled:opacity-30 bg-slate-900 border border-slate-800 rounded cursor-pointer"
                                      >
                                        <ArrowUp className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={chunkIdx === filteredSelectedProjectChunks.length - 1}
                                        onClick={() => void handleMoveWorkChunk(chunk.id, 'down')}
                                        title="Move Work Chunk down"
                                        className="p-1 text-slate-400 hover:text-white disabled:opacity-30 bg-slate-900 border border-slate-800 rounded cursor-pointer"
                                      >
                                        <ArrowDown className="w-3 h-3" />
                                      </button>
                                    </div>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => openNewTaskModal(chunk.id, false)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-md transition-colors whitespace-nowrap cursor-pointer"
                                  >
                                    <Plus className="w-3 h-3" />
                                    <span>Task</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => openEditChunkModal(chunk)}
                                    title="Edit Work Chunk"
                                    className="p-1.5 text-slate-400 hover:text-indigo-300 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-md cursor-pointer"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => void onDeleteWorkChunk(chunk.id)}
                                    title="Delete Work Chunk (moves chunk & tasks to Archive)"
                                    className="p-1.5 text-slate-500 hover:text-rose-400 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-md cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              {/* Tasks inside Work Chunk */}
                              {isChunkExpanded && (
                                <div className="border-t border-slate-800/80 pl-5 sm:pl-9 pr-3 py-2.5 bg-slate-900/45">
                                  <div className="border-l-2 border-indigo-500/35 pl-3 sm:pl-4 divide-y divide-slate-800/70">
                                    {visibleChunkTasks.length === 0 ? (
                                      <div className="py-2.5 px-2 flex items-center justify-between text-xs text-slate-500">
                                        <span>
                                          {allChunkTasks.length === 0
                                            ? 'No tasks in this Work Chunk yet.'
                                            : 'No tasks match the active task status filter.'}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => openNewTaskModal(chunk.id, false)}
                                          className="text-indigo-400 hover:text-indigo-300 font-medium cursor-pointer"
                                        >
                                          + Add Task
                                        </button>
                                      </div>
                                    ) : (
                                      visibleChunkTasks.map(task => renderTaskRow(task))
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}

                        {/* Legacy / Unassigned Tasks (Migration & Preserved Backward Compatibility) */}
                        {unassignedProjectTasks.length > 0 && (
                          <div className="bg-slate-950 border border-amber-500/35 rounded-xl overflow-hidden">
                            <div className="p-3.5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-amber-950/15">
                              <div className="space-y-0.5">
                                <div className="text-xs font-bold text-amber-200">
                                  Unassigned / Legacy Tasks ({unassignedProjectTasks.length})
                                </div>
                                <div className="text-[11px] text-slate-400">
                                  Assign these tasks to a Work Chunk or convert their phase labels into structured Work Chunks.
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => void handleAutoConvertPhasesToChunks()}
                                className="px-3 py-1.5 text-xs font-semibold bg-amber-600 hover:bg-amber-500 text-white rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                              >
                                Convert Phases to Work Chunks
                              </button>
                            </div>
                            <div className="pl-5 sm:pl-9 pr-3 py-2.5">
                              <div className="border-l-2 border-amber-500/35 pl-3 sm:pl-4 divide-y divide-slate-800/70">
                                {unassignedProjectTasks
                                  .filter(
                                    t => taskStatusFilter === 'all' || t.status === taskStatusFilter
                                  )
                                  .map(task => renderTaskRow(task))}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  /* PROJECT VISUAL TIMELINE (TASK TIMELINE) */
                  <div className="p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3 text-xs text-slate-400">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2.5 h-0.5 bg-indigo-400 inline-block" />
                          <span>Today ({projectTimelineData?.today})</span>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1.5">
                          <Flag className="w-3 h-3 text-rose-400" />
                          <span>
                            {selectedTimeStats.hasDeadline
                              ? `Project Due (${selectedProject.dueDate})`
                              : 'Open-Ended Real-Time'}
                          </span>
                        </span>
                      </div>

                      <div className="flex items-center gap-1 p-0.5 bg-slate-950 rounded-lg border border-slate-800">
                        {(['project', '14d', '30d'] as const).map(rm => (
                          <button
                            key={rm}
                            type="button"
                            onClick={() => setTimelineRangeMode(rm)}
                            className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                              timelineRangeMode === rm
                                ? 'bg-indigo-600 text-white'
                                : 'text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {rm === 'project' ? 'Project Span' : rm === '14d' ? '2 Weeks' : '30 Days'}
                          </button>
                        ))}
                      </div>
                    </div>

                    {filteredProjectTasks.length === 0 || !projectTimelineData ? (
                      <div className="p-10 border border-slate-800 rounded-xl bg-slate-950 text-center space-y-2">
                        <CalendarRange className="w-8 h-8 text-slate-600 mx-auto" />
                        <p className="text-sm font-semibold text-white">No tasks to plot on project timeline</p>
                        <button
                          type="button"
                          onClick={() => openNewTaskModal()}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Task</span>
                        </button>
                      </div>
                    ) : (
                      <div className="overflow-x-auto border border-slate-800 rounded-lg bg-slate-950">
                        <div className="min-w-[820px]">
                          <div className="flex border-b border-slate-800 bg-slate-900/95">
                            <div className="w-64 shrink-0 px-3 py-2.5 text-xs font-semibold text-slate-300 border-r border-slate-800 sticky left-0 bg-slate-900 z-30">
                              Task &amp; Time Limit
                            </div>
                            <div className="flex-1 flex">
                              {projectTimelineData.days.map(dayStr => {
                                const { top, bottom } = formatDayShort(dayStr);
                                const isTodayCol = dayStr === projectTimelineData.today;
                                const isDueCol = dayStr === selectedProject.dueDate;
                                return (
                                  <div
                                    key={dayStr}
                                    className={`flex-1 min-w-[56px] py-1.5 px-1 text-center border-r border-slate-800/60 last:border-r-0 ${
                                      isDueCol
                                        ? 'bg-rose-950/35'
                                        : isTodayCol
                                        ? 'bg-indigo-950/45'
                                        : ''
                                    }`}
                                  >
                                    <div className={`text-[10px] font-medium ${isDueCol ? 'text-rose-300' : isTodayCol ? 'text-indigo-300' : 'text-slate-500'}`}>
                                      {isDueCol ? 'DUE' : top}
                                    </div>
                                    <div className={`text-[10px] font-mono tabular-nums ${isTodayCol || isDueCol ? 'text-white font-bold' : 'text-slate-400'}`}>
                                      {bottom}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          <div className="divide-y divide-slate-800/70">
                            {filteredProjectTasks.map(task => {
                              const parentChunk = selectedProjectChunks.find(
                                c => c.id === task.workChunkId
                              );
                              const startMs = task.actualStartAt
                                ? new Date(task.actualStartAt).getTime()
                                : parseIsoDateTimeMs(task.scheduledDate, task.scheduledTime, 9);
                              const minEndMs = startMs + Math.max(task.timeLimitMinutes || 30, 60) * 60000;
                              const completedMs =
                                task.status === 'done' && task.completedAt
                                  ? new Date(task.completedAt).getTime()
                                  : null;
                              const dueMs = task.dueDate
                                ? parseIsoDateTimeMs(task.dueDate, task.dueTime || '17:00', 17)
                                : null;
                              const endMs =
                                completedMs !== null
                                  ? Math.max(completedMs, startMs + 30 * 60000)
                                  : dueMs !== null
                                  ? Math.max(dueMs, minEndMs)
                                  : Math.max(nowMs, minEndMs);

                              const leftPct = Math.max(
                                0,
                                Math.min(97, ((startMs - projectTimelineData.rangeStartMs) / projectTimelineData.totalSpanMs) * 100)
                              );
                              const rightPct = Math.max(
                                leftPct + 4,
                                Math.min(100, ((endMs - projectTimelineData.rangeStartMs) / projectTimelineData.totalSpanMs) * 100)
                              );
                              const widthPct = Math.max(4, rightPct - leftPct);

                              const todayPct =
                                ((parseIsoDayStartMs(projectTimelineData.today) -
                                  projectTimelineData.rangeStartMs) /
                                  projectTimelineData.totalSpanMs) *
                                100;
                              const projectDuePct =
                                selectedTimeStats.hasDeadline && selectedProject.dueDate
                                  ? ((parseIsoDateTimeMs(
                                      selectedProject.dueDate,
                                      selectedProject.dueTime || '17:00',
                                      17
                                    ) -
                                      projectTimelineData.rangeStartMs) /
                                      projectTimelineData.totalSpanMs) *
                                    100
                                  : -1;

                              const barBg =
                                task.status === 'done'
                                  ? 'bg-emerald-600/35 border-emerald-500/70 text-emerald-100'
                                  : task.status === 'in_progress'
                                  ? 'bg-indigo-600/45 border-indigo-400/80 text-white'
                                  : task.priority === 'urgent'
                                  ? 'bg-rose-600/35 border-rose-500/70 text-rose-100'
                                  : 'bg-slate-800 border-slate-600 text-slate-100';

                              return (
                                <div
                                  key={`tl-row-${task.id}`}
                                  onClick={() => openEditTaskModal(task)}
                                  className="flex items-center hover:bg-slate-900/50 transition-colors cursor-pointer"
                                >
                                  <div className="w-64 shrink-0 px-3 py-2.5 border-r border-slate-800 sticky left-0 bg-slate-950 z-30 min-w-0">
                                    <div className="text-xs font-semibold text-white truncate">
                                      {task.title}
                                    </div>
                                    <div className="text-[11px] text-slate-400 font-mono tabular-nums truncate mt-0.5">
                                      {parentChunk ? `${parentChunk.title} · ` : ''}
                                      {task.timeLimitMinutes}m
                                    </div>
                                  </div>

                                  <div className="flex-1 h-14 relative flex items-center">
                                    {projectTimelineData.days.map(dayStr => (
                                      <div
                                        key={dayStr}
                                        className={`flex-1 h-full border-r border-slate-800/40 last:border-r-0 ${
                                          dayStr === selectedProject.dueDate
                                            ? 'bg-rose-950/15'
                                            : dayStr === projectTimelineData.today
                                            ? 'bg-indigo-950/15'
                                            : ''
                                        }`}
                                      />
                                    ))}

                                    {todayPct >= 0 && todayPct <= 100 && (
                                      <div
                                        className="absolute top-0 bottom-0 w-px bg-indigo-400/70 pointer-events-none z-10"
                                        style={{ left: `${todayPct}%` }}
                                      />
                                    )}

                                    {projectDuePct >= 0 && projectDuePct <= 100 && (
                                      <div
                                        className="absolute top-0 bottom-0 w-px border-l border-dashed border-rose-400/80 pointer-events-none z-10"
                                        style={{ left: `${projectDuePct}%` }}
                                      />
                                    )}

                                    <div
                                      className={`absolute h-7 rounded-md border px-2 flex items-center gap-1.5 overflow-hidden z-20 ${barBg}`}
                                      style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                                    >
                                      <span className="text-[11px] font-medium truncate">
                                        {task.title}
                                      </span>
                                      <span className="text-[10px] font-mono opacity-80 shrink-0 tabular-nums">
                                        {computeTaskProgress(task)}%
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )
        )}

        {/* VIEW 3: PROJECT-CENTRIC ROADMAP */}
        {workspaceView === 'roadmap' && (
          <ProjectRoadmapView
            projects={projects}
            workChunks={workChunks}
            projectTasks={projectTasks}
            onOpenProjectDetails={projectId => {
              setSelectedProjectId(projectId);
              setWorkspaceView('details');
            }}
            onCreateProject={openNewProjectModal}
          />
        )}

        {/* VIEW 4: PROJECT DONE LIST (Archive-like history of closed projects) */}
        {workspaceView === 'done' && (
          <div className="space-y-5">
            {/* Archive-style Done List Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800/80 pb-5">
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-emerald-950/60 border border-emerald-800/60 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                </div>
                <div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h2 className="text-xl font-bold tracking-tight text-white">
                      Project Done List
                    </h2>
                    <span className="text-xs font-mono px-2 py-0.5 rounded-md bg-slate-900 border border-slate-800 text-emerald-300 tabular-nums">
                      {doneProjects.length} {doneProjects.length === 1 ? 'project' : 'projects'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    Permanent history of projects you created and closed. Inspect finished chunks and tasks, reopen a project to active work, or delete it to Archive.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setWorkspaceView('dashboard')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800 transition-colors cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Open Projects</span>
              </button>
            </div>

            {/* Done History Summary Strip */}
            {doneProjects.length > 0 && (
              <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-800 rounded-xl bg-slate-900 divide-y lg:divide-y-0 lg:divide-x divide-slate-800">
                <div className="p-3.5">
                  <div className="text-[11px] text-slate-400">Closed Projects</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-emerald-300 mt-0.5">
                    {doneSummary.totalDone}
                  </div>
                </div>
                <div className="p-3.5">
                  <div className="text-[11px] text-slate-400">Delivered Work Chunks</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-white mt-0.5">
                    {doneSummary.totalChunks}
                  </div>
                </div>
                <div className="p-3.5">
                  <div className="text-[11px] text-slate-400">Recorded Project Tasks</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-white mt-0.5">
                    {doneSummary.totalTasks}
                  </div>
                </div>
                <div className="p-3.5">
                  <div className="text-[11px] text-slate-400">Total Tracked Time</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-indigo-300 mt-0.5">
                    {formatTaskDurationClock(doneSummary.totalTrackedSeconds)}
                  </div>
                </div>
              </div>
            )}

            {/* Search, Priority & Sort Controls */}
            {doneProjects.length > 0 && (
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={doneSearch}
                    onChange={e => setDoneSearch(e.target.value)}
                    placeholder="Search closed projects by name, objectives, description, or chunk..."
                    className="w-full pl-10 pr-4 py-2 text-xs bg-slate-900 border border-slate-800 rounded-xl text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <select
                  value={donePriorityFilter}
                  onChange={e => setDonePriorityFilter(e.target.value as 'all' | ProjectPriority)}
                  aria-label="Filter done projects by priority"
                  className="px-3 py-2 text-xs bg-slate-900 border border-slate-800 rounded-xl text-slate-200 focus:outline-none focus:border-indigo-500 sm:w-44"
                >
                  <option value="all">All Priorities ({doneProjects.length})</option>
                  <option value="urgent">Urgent</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>

                <select
                  value={doneSortBy}
                  onChange={e =>
                    setDoneSortBy(
                      e.target.value as 'completed_desc' | 'created_desc' | 'due_desc' | 'name_asc'
                    )
                  }
                  aria-label="Sort done projects"
                  className="px-3 py-2 text-xs bg-slate-900 border border-slate-800 rounded-xl text-slate-200 focus:outline-none focus:border-indigo-500 sm:w-52"
                >
                  <option value="completed_desc">Recently Closed</option>
                  <option value="created_desc">Recently Created</option>
                  <option value="due_desc">Due Date (Newest)</option>
                  <option value="name_asc">Name (A–Z)</option>
                </select>
              </div>
            )}

            {/* Done List Rows or Empty State */}
            {doneProjects.length === 0 ? (
              <div className="rounded-2xl border border-slate-800/80 bg-slate-900/40 p-10 sm:p-14 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-6 h-6 text-slate-500" />
                </div>
                <h3 className="text-base font-semibold text-slate-200">Done List is empty</h3>
                <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                  Whenever you finish a due or active project and click Close &amp; Move to Done from a notification, dashboard card, or Project Details, it moves here to preserve your full project history.
                </p>
                <button
                  type="button"
                  onClick={() => setWorkspaceView('dashboard')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg cursor-pointer"
                >
                  <FolderKanban className="w-4 h-4" />
                  <span>Go to Open Projects</span>
                </button>
              </div>
            ) : sortedDoneProjects.length === 0 ? (
              <div className="rounded-2xl border border-slate-800/80 bg-slate-900/40 p-10 text-center space-y-2">
                <p className="text-sm font-medium text-slate-300">
                  No closed projects match your filter
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setDoneSearch('');
                    setDonePriorityFilter('all');
                  }}
                  className="text-xs text-indigo-400 hover:text-indigo-300 font-medium cursor-pointer"
                >
                  Reset filters
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-800/80 rounded-2xl border border-slate-800/80 bg-slate-900/40 overflow-hidden">
                {sortedDoneProjects.map(p => {
                  const metrics = computeProjectMetrics(p, workChunks, projectTasks);
                  const chunks = getWorkChunksForProject(workChunks, p.id);
                  const tasksForProj = projectTasks
                    .filter(t => t.projectId === p.id)
                    .sort((a, b) => a.orderIndex - b.orderIndex);
                  const tasksTrackedSeconds = tasksForProj.reduce(
                    (sum, t) => sum + getTaskCurrentElapsedSeconds(t, nowMs),
                    0
                  );
                  const trackedSeconds = Math.max(
                    tasksTrackedSeconds,
                    getProjectCurrentElapsedSeconds(p, nowMs)
                  );
                  const hasDeadline = p.hasDeadline !== false && Boolean(p.dueDate);
                  const closedIso = p.completedAt || p.updatedAt;
                  const closedDateYmd = isoToLocalYmd(closedIso);
                  const closedLate = Boolean(
                    hasDeadline && p.dueDate && closedDateYmd && closedDateYmd > p.dueDate
                  );
                  const isExpanded = expandedDoneProjectId === p.id;

                  return (
                    <div key={p.id} className="p-4 sm:p-5 transition-colors hover:bg-slate-900/70">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center shrink-0 mt-0.5 relative">
                            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                            <span
                              className="w-2 h-2 rounded-full absolute -top-0.5 -right-0.5 border border-slate-950"
                              style={{ backgroundColor: p.color }}
                            />
                          </div>

                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md border text-emerald-300 bg-emerald-950/60 border-emerald-800/60">
                                Done
                              </span>
                              <span
                                className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border bg-slate-950 border-slate-800 ${PRIORITY_META[p.priority].textClass}`}
                              >
                                {PRIORITY_META[p.priority].label}
                              </span>
                              {p.isFreeform && (
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md border bg-sky-950/60 border-sky-800/60 text-sky-300">
                                  Free-Form
                                </span>
                              )}
                              <span className="text-[11px] text-slate-500 font-mono">
                                Created {formatDoneTimestamp(p.createdAt)}
                              </span>
                              <span className="text-slate-700" aria-hidden="true">·</span>
                              <span className="text-[11px] text-emerald-300/90 font-mono">
                                Closed {formatDoneTimestamp(closedIso)}
                              </span>
                            </div>

                            <h3 className="text-sm font-semibold text-white truncate">
                              {p.name}
                            </h3>

                            {p.description && (
                              <p className="text-xs text-slate-400 line-clamp-2">
                                {p.description}
                              </p>
                            )}

                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400 font-mono tabular-nums pt-0.5">
                              <span>
                                {hasDeadline
                                  ? `Schedule: ${p.startDate} → ${p.dueDate}${p.dueTime ? ` (${p.dueTime})` : ''}`
                                  : p.actualStartAt
                                  ? `Real-Time: ${formatIsoDateTimeShort(p.actualStartAt)} → ${formatIsoDateTimeShort(closedIso)}`
                                  : `Real-Time: Started ${p.startDate}`}
                              </span>
                              {hasDeadline && p.initialDueDate && p.initialDueDate !== p.dueDate && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-slate-300">
                                    1st Due: {p.initialDueDate}
                                    {p.initialDueTime ? ` (${p.initialDueTime})` : ''}
                                  </span>
                                </>
                              )}
                              <span aria-hidden="true">·</span>
                              <span className={closedLate ? 'text-amber-300' : 'text-emerald-400'}>
                                {!hasDeadline
                                  ? 'Open-ended real-time completion'
                                  : closedLate
                                  ? 'Closed after due date'
                                  : 'Closed on/before due date'}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="text-indigo-300/90">
                                {metrics.completedChunkCount}/{metrics.chunkCount} chunks ·{' '}
                                {metrics.completedTaskCount}/{metrics.taskCount} tasks ·{' '}
                                {metrics.progress}% · {formatTaskDurationClock(trackedSeconds)} tracked
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0 sm:ml-4">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedDoneProjectId(isExpanded ? null : p.id)
                            }
                            className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 transition-colors cursor-pointer"
                          >
                            <span>Details</span>
                            {isExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setSelectedProjectId(p.id);
                              setWorkspaceView('details');
                            }}
                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 hover:bg-slate-800 text-indigo-300 border border-slate-800 transition-colors cursor-pointer"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Open</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => openReopenProjectModal(p)}
                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-950/60 hover:bg-emerald-900/70 text-emerald-300 border border-emerald-800/60 transition-colors cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Reopen</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => void onDeleteProject(p.id)}
                            title="Move to Archive"
                            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 border border-rose-800/50 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="mt-4 pt-3 border-t border-slate-800/70 space-y-3">
                          {p.objectives && p.objectives.length > 0 && (
                            <div className="rounded-xl bg-slate-950/80 border border-slate-800/80 p-3 space-y-1.5">
                              <div className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5">
                                <Target className="w-3.5 h-3.5 text-indigo-400" />
                                <span>Objectives ({p.objectives.length})</span>
                              </div>
                              <ul className="space-y-1 text-xs text-slate-300 pl-5 list-disc">
                                {p.objectives.map((obj, idx) => (
                                  <li key={idx}>{obj}</li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {chunks.length > 0 && (
                            <div className="rounded-xl bg-slate-950/80 border border-slate-800/80 p-3 space-y-2">
                              <div className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5">
                                <Layers className="w-3.5 h-3.5 text-cyan-400" />
                                <span>Work Chunks History ({chunks.length})</span>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {chunks.map(c => (
                                  <div
                                    key={c.id}
                                    className="px-2.5 py-2 rounded-lg bg-slate-900/70 border border-slate-800/80 flex items-center justify-between gap-2 text-xs"
                                  >
                                    <span className="text-slate-200 font-medium truncate">
                                      {c.title}
                                    </span>
                                    <span
                                      className={`text-[11px] font-mono shrink-0 ${CHUNK_STATUS_META[c.status].textClass}`}
                                    >
                                      {CHUNK_STATUS_META[c.status].label}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {tasksForProj.length > 0 && (
                            <div className="rounded-xl bg-slate-950/80 border border-slate-800/80 p-3 space-y-2">
                              <div className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5">
                                <ListTodo className="w-3.5 h-3.5 text-blue-400" />
                                <span>Tasks History ({tasksForProj.length})</span>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {tasksForProj.map(t => (
                                  <div
                                    key={t.id}
                                    className="px-2.5 py-2 rounded-lg bg-slate-900/70 border border-slate-800/80 flex items-center justify-between gap-2 text-xs"
                                  >
                                    <span className="text-slate-200 truncate">{t.title}</span>
                                    <span className="text-[11px] font-mono text-slate-400 shrink-0 tabular-nums">
                                      {t.status === 'done' ? 'Done' : t.status} ·{' '}
                                      {formatTaskDurationClock(
                                        getTaskCurrentElapsedSeconds(t, nowMs)
                                      )}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {(!p.objectives || p.objectives.length === 0) &&
                            chunks.length === 0 &&
                            tasksForProj.length === 0 && (
                              <p className="text-xs text-slate-500">
                                No objectives, work chunks, or tasks were attached to this project.
                              </p>
                            )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Create / Edit Project Modal */}
      {isProjectModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-xl shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">
                {editingProject ? 'Edit Project, Objectives & Due Reminder' : 'Create New Project'}
              </h3>
              <button
                type="button"
                onClick={() => setIsProjectModalOpen(false)}
                className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleProjectSubmit} className="p-5 space-y-4 text-xs max-h-[82vh] overflow-y-auto">
              {projError && (
                <div className="p-2.5 rounded-lg bg-rose-950/60 border border-rose-800 text-rose-300 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{projError}</span>
                </div>
              )}

              {/* Mode Selector: Structured vs Free-Form Real-Time */}
              <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-slate-950 border border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setProjIsFreeform(false);
                    setProjHasDeadline(true);
                  }}
                  className={`py-1.5 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    !projIsFreeform
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Structured / Scheduled
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProjIsFreeform(true);
                    if (!editingProject) {
                      setProjStartClockNow(true);
                      setProjStatus('active');
                    }
                  }}
                  className={`py-1.5 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    projIsFreeform
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Free-Form Real-Time
                </button>
              </div>

              <div className="space-y-1">
                <label className="block font-medium text-slate-300">Project Name</label>
                <input
                  type="text"
                  value={projName}
                  onChange={e => setProjName(e.target.value)}
                  placeholder="e.g. Website Redesign Sprint"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="block font-medium text-slate-300">Description &amp; Scope</label>
                <textarea
                  rows={2}
                  value={projDesc}
                  onChange={e => setProjDesc(e.target.value)}
                  placeholder="High-level scope, deliverables, and execution overview..."
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 resize-none"
                />
              </div>

              {/* Project Objectives Editor */}
              <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-2">
                <label className="block font-medium text-slate-300">Project Objectives</label>
                {projObjectives.length > 0 && (
                  <ul className="space-y-1">
                    {projObjectives.map((obj, idx) => (
                      <li
                        key={`modal-obj-${idx}`}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-slate-900 border border-slate-800 rounded text-slate-200"
                      >
                        <span className="truncate">
                          <span className="font-mono text-indigo-400 mr-1.5">{idx + 1}.</span>
                          {obj}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setProjObjectives(prev => prev.filter((_, i) => i !== idx))
                          }
                          className="p-0.5 text-slate-500 hover:text-rose-400 cursor-pointer shrink-0"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={projObjectiveDraft}
                    onChange={e => setProjObjectiveDraft(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddObjectiveInModal();
                      }
                    }}
                    placeholder="Add objective..."
                    className="flex-1 px-2.5 py-1.5 bg-slate-900 border border-slate-800 rounded-md text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={handleAddObjectiveInModal}
                    className="px-2.5 py-1.5 bg-slate-800 hover:bg-indigo-600 text-slate-200 hover:text-white rounded-md cursor-pointer shrink-0"
                  >
                    Add
                  </button>
                </div>
              </div>

              {editingProject?.initialDueDate && (
                <div className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-between text-[11px] font-mono tabular-nums">
                  <span className="text-slate-400">Preserved 1st Due Date</span>
                  <span className="text-indigo-300 font-semibold">
                    {editingProject.initialDueDate}
                    {editingProject.initialDueTime ? ` · ${editingProject.initialDueTime}` : ''}
                  </span>
                </div>
              )}

              {/* Deadline & Real-Time Configuration */}
              <div className="p-3.5 rounded-lg bg-slate-950 border border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-slate-200 font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={projHasDeadline}
                      onChange={e => setProjHasDeadline(e.target.checked)}
                      className="rounded border-slate-700 bg-slate-900 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>Set End Date &amp; Time (Deadline)</span>
                  </label>
                  {(!editingProject || (!editingProject.timerStartedAtMs && projStatus !== 'completed')) && (
                    <label className="inline-flex items-center gap-2 text-emerald-300 font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={projStartClockNow}
                        onChange={e => setProjStartClockNow(e.target.checked)}
                        className="rounded border-slate-700 bg-slate-900 text-emerald-500 focus:ring-emerald-500"
                      />
                      <span>Start real-time clock now</span>
                    </label>
                  )}
                </div>

                {!projHasDeadline && (
                  <p className="text-[11px] text-sky-300/90">
                    Open-ended project — runs in real time until you click End Real-Time.
                  </p>
                )}

                <div className={`grid gap-3 ${projHasDeadline ? 'grid-cols-2' : 'grid-cols-1'}`}>
                  <div className="space-y-1">
                    <label className="block font-medium text-slate-300">Start Date</label>
                    <DatePickerField
                      value={projStartDate}
                      onChange={setProjStartDate}
                      required
                      ariaLabel="Project start date"
                    />
                  </div>
                  {projHasDeadline && (
                    <div className="space-y-1">
                      <label className="block font-medium text-slate-300">
                        {editingProject?.initialDueDate ? 'Updated End Date' : 'End Date'}
                      </label>
                      <DatePickerField
                        value={projDueDate}
                        onChange={setProjDueDate}
                        required
                        ariaLabel="Project due date"
                      />
                    </div>
                  )}
                </div>

                <div className={`grid gap-3 ${projHasDeadline ? 'grid-cols-3' : 'grid-cols-2'}`}>
                  {projHasDeadline && (
                    <div className="space-y-1">
                      <label className="block font-medium text-slate-300">End Time</label>
                      <TimePickerField
                        value={projDueTime}
                        onChange={setProjDueTime}
                        ariaLabel="Project due time"
                      />
                    </div>
                  )}

                  <div className="space-y-1">
                    <label className="block font-medium text-slate-300">Priority</label>
                    <select
                      value={projPriority}
                      onChange={e => setProjPriority(e.target.value as ProjectPriority)}
                      className="w-full px-2.5 py-2 bg-slate-900 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                      <option value="urgent">Urgent</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="block font-medium text-slate-300">Status</label>
                    <select
                      value={projStatus}
                      onChange={e => setProjStatus(e.target.value as ProjectStatus)}
                      className="w-full px-2.5 py-2 bg-slate-900 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                    >
                      <option value="planning">Planning</option>
                      <option value="active">In Progress</option>
                      <option value="on_hold">On Hold</option>
                      <option value="completed">Completed</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Due Date & Near-Deadline Reminder Configuration */}
              <div className="p-3.5 rounded-lg bg-slate-950 border border-slate-800 space-y-3">
                <div className={`grid gap-3 ${projHasDeadline ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-1'}`}>
                  {projHasDeadline && (
                    <>
                      <div className="space-y-1">
                        <label className="block font-medium text-slate-300">Due-Date Reminder Lead</label>
                        <select
                          value={projReminderDays}
                          onChange={e => setProjReminderDays(e.target.value)}
                          className="w-full px-2.5 py-2 bg-slate-900 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                        >
                          <option value="0">On due day (0d)</option>
                          <option value="1">1 day before</option>
                          <option value="2">2 days before</option>
                          <option value="3">3 days before</option>
                          <option value="7">7 days before</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="block font-medium text-slate-300">Near-Deadline Alert</label>
                        <select
                          value={projNearDeadlineMins}
                          onChange={e => setProjNearDeadlineMins(e.target.value)}
                          className="w-full px-2.5 py-2 bg-slate-900 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                        >
                          <option value="0">Disabled</option>
                          <option value="5">5m before end time</option>
                          <option value="15">15m before end time</option>
                          <option value="30">30m before end time</option>
                          <option value="60">1 hour before end time</option>
                          <option value="120">2 hours before end time</option>
                        </select>
                      </div>
                    </>
                  )}

                  <div className="space-y-1">
                    <label className="block font-medium text-slate-300">Reminder Sound</label>
                    <div className="flex items-center gap-1.5">
                      <select
                        value={projSoundType}
                        onChange={e => setProjSoundType(e.target.value as SoundType)}
                        className="flex-1 px-2.5 py-2 bg-slate-900 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                      >
                        {SOUND_OPTIONS.map(s => (
                          <option key={s.id} value={s.id}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => soundEnabled && playSound(projSoundType)}
                        title="Preview sound"
                        className="p-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-lg text-slate-300 cursor-pointer"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={projSoundAlert}
                    onChange={e => setProjSoundAlert(e.target.checked)}
                    className="rounded border-slate-700 bg-slate-900 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>Play sound alert on due-date, near-deadline &amp; time-limit reminders</span>
                </label>
              </div>

              <div className="space-y-1.5">
                <label className="block font-medium text-slate-300">Project Color</label>
                <div className="flex items-center gap-2">
                  {PROJECT_COLORS.map(c => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setProjColor(c)}
                      className={`w-6 h-6 rounded-md transition-transform cursor-pointer ${
                        projColor === c ? 'ring-2 ring-white scale-110' : 'opacity-75 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: c }}
                      aria-label={`Color ${c}`}
                    />
                  ))}
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsProjectModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg cursor-pointer"
                >
                  {editingProject ? 'Save Changes' : 'Create Project'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create / Edit Work Chunk Modal */}
      {isChunkModalOpen && selectedProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-xl shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-white truncate">
                  {editingChunk ? 'Edit Work Chunk' : 'Create Work Chunk'}
                </h3>
                <p className="text-[11px] text-slate-400 truncate">{selectedProject.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setIsChunkModalOpen(false)}
                className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleChunkSubmit} className="p-5 space-y-4 text-xs max-h-[82vh] overflow-y-auto">
              {chunkError && (
                <div className="p-2.5 rounded-lg bg-rose-950/60 border border-rose-800 text-rose-300 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{chunkError}</span>
                </div>
              )}

              <div className="space-y-1">
                <label className="block font-medium text-slate-300">Work Chunk Title</label>
                <input
                  type="text"
                  value={chunkTitle}
                  onChange={e => setChunkTitle(e.target.value)}
                  placeholder="e.g. Core API & Authentication Layer"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="block font-medium text-slate-300">Description</label>
                <textarea
                  rows={2}
                  value={chunkDesc}
                  onChange={e => setChunkDesc(e.target.value)}
                  placeholder="Scope, acceptance expectations, or deliverables for this chunk..."
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block font-medium text-slate-300">Start Date</label>
                  <DatePickerField
                    value={chunkStartDate}
                    onChange={setChunkStartDate}
                    required
                    ariaLabel="Work chunk start date"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-medium text-slate-300">Target End Date</label>
                  <DatePickerField
                    value={chunkEndDate}
                    onChange={setChunkEndDate}
                    required
                    ariaLabel="Work chunk target end date"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="block font-medium text-slate-300">Status</label>
                  <select
                    value={chunkStatus}
                    onChange={e => setChunkStatus(e.target.value as WorkChunkStatus)}
                    className="w-full px-2.5 py-2 bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                  >
                    <option value="todo">To Do</option>
                    <option value="in_progress">In Progress</option>
                    <option value="blocked">Blocked</option>
                    <option value="completed">Completed</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block font-medium text-slate-300">Priority</label>
                  <select
                    value={chunkPriority}
                    onChange={e => setChunkPriority(e.target.value as ProjectPriority)}
                    className="w-full px-2.5 py-2 bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block font-medium text-slate-300">Sort Order</label>
                  <input
                    type="number"
                    min="0"
                    value={chunkSortOrder}
                    onChange={e => setChunkSortOrder(e.target.value)}
                    className="w-full px-2.5 py-2 bg-slate-950 border border-slate-800 rounded-lg text-white font-mono tabular-nums focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              {/* Optional Dependencies */}
              {selectedProjectChunks.filter(
                c => c.id !== editingChunk?.id && !wouldCreateChunkCycle(c.id, editingChunk?.id, selectedProjectChunks)
              ).length > 0 && (
                <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-2">
                  <label className="block font-medium text-slate-300">
                    Dependencies (Optional)
                  </label>
                  <div className="space-y-1.5 max-h-32 overflow-y-auto">
                    {selectedProjectChunks
                      .filter(
                        c =>
                          c.id !== editingChunk?.id &&
                          !wouldCreateChunkCycle(c.id, editingChunk?.id, selectedProjectChunks)
                      )
                      .map(sibling => {
                        const checked = chunkDependencies.includes(sibling.id);
                        return (
                          <label
                            key={sibling.id}
                            className="flex items-center gap-2 text-slate-300 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={e => {
                                if (e.target.checked) {
                                  setChunkDependencies(prev => [...prev, sibling.id]);
                                } else {
                                  setChunkDependencies(prev => prev.filter(id => id !== sibling.id));
                                }
                              }}
                              className="rounded border-slate-700 bg-slate-900 text-indigo-600 focus:ring-indigo-500"
                            />
                            <span className="truncate">{sibling.title}</span>
                            <span className="text-[10px] font-mono text-slate-500 ml-auto shrink-0">
                              {sibling.targetEndDate}
                            </span>
                          </label>
                        );
                      })}
                  </div>
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsChunkModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg cursor-pointer"
                >
                  {editingChunk ? 'Save Work Chunk' : 'Create Work Chunk'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create / Edit Task Modal */}
      {isTaskModalOpen && selectedProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-xl shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-white truncate">
                  {editingTask ? 'Edit Task' : 'Add Task'}
                </h3>
                <p className="text-[11px] text-slate-400 truncate">{selectedProject.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setIsTaskModalOpen(false)}
                className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleTaskSubmit} className="p-5 space-y-4 text-xs max-h-[82vh] overflow-y-auto">
              {taskError && (
                <div className="p-2.5 rounded-lg bg-rose-950/60 border border-rose-800 text-rose-300 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{taskError}</span>
                </div>
              )}

              <div className="space-y-1">
                <label className="block font-medium text-slate-300">Task Title</label>
                <input
                  type="text"
                  value={taskTitle}
                  onChange={e => setTaskTitle(e.target.value)}
                  placeholder="e.g. Build auth route handler"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="block font-medium text-slate-300">Parent Work Chunk</label>
                <select
                  value={taskWorkChunkId}
                  onChange={e => {
                    const nextId = e.target.value;
                    setTaskWorkChunkId(nextId);
                    const matched = selectedProjectChunks.find(c => c.id === nextId);
                    if (matched) setTaskPhase(matched.title);
                  }}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                >
                  <option value="">Unassigned (Legacy Phase)</option>
                  {selectedProjectChunks.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.title} ({c.startDate} → {c.targetEndDate})
                    </option>
                  ))}
                </select>
              </div>

              {!taskWorkChunkId && (
                <div className="space-y-1.5">
                  <label className="block font-medium text-slate-300">Legacy Phase Label</label>
                  <input
                    type="text"
                    value={taskPhase}
                    onChange={e => setTaskPhase(e.target.value)}
                    placeholder="e.g. Phase 1 · Discovery & Spec"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label className="block font-medium text-slate-300">Notes (optional)</label>
                <textarea
                  rows={2}
                  value={taskDesc}
                  onChange={e => setTaskDesc(e.target.value)}
                  placeholder="Implementation or acceptance notes..."
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block font-medium text-slate-300">
                    {taskSkipDueDate ? 'Start Date' : 'Scheduled Date'}
                  </label>
                  <DatePickerField
                    value={taskSchedDate}
                    onChange={setTaskSchedDate}
                    required
                    ariaLabel={taskSkipDueDate ? 'Task start date' : 'Task scheduled date'}
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-medium text-slate-300">
                    {taskSkipDueDate ? 'Start Time' : 'Scheduled Time'}
                  </label>
                  <TimePickerField
                    value={taskSchedTime}
                    onChange={setTaskSchedTime}
                    required
                    ariaLabel={taskSkipDueDate ? 'Task start time' : 'Task scheduled time'}
                  />
                </div>
              </div>

              {/* Skip Due Date & Real-Time Clock Controls */}
              <div className="p-3.5 rounded-lg bg-slate-950 border border-slate-800 space-y-3">
                <label className="flex items-start gap-2.5 text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={taskSkipDueDate}
                    onChange={e => {
                      const next = e.target.checked;
                      setTaskSkipDueDate(next);
                      if (next && !editingTask) {
                        const now = new Date();
                        setTaskSchedDate(getTodayIsoDate());
                        setTaskSchedTime(getCurrentLocalHm(now));
                        setTaskStartClockNow(true);
                        setTaskActualStartInput(toLocalDateTimeInput(now.toISOString()));
                      }
                    }}
                    className="mt-0.5 rounded border-slate-700 bg-slate-900 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>
                    <span className="font-semibold block text-white">
                      Skip Task Due Date (Real-Time Tracking)
                    </span>
                    <span className="text-[11px] text-slate-400">
                      Leave due date open and record completion automatically when finished.
                    </span>
                  </span>
                </label>

                {!taskSkipDueDate && (
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div className="space-y-1">
                      <label className="block font-medium text-slate-300">Task Due Date</label>
                      <DatePickerField
                        value={taskDueDate}
                        onChange={setTaskDueDate}
                        required
                        ariaLabel="Task due date"
                        className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-white font-mono tabular-nums text-xs hover:border-slate-700"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block font-medium text-slate-300">Task Due Time</label>
                      <TimePickerField
                        value={taskDueTime}
                        onChange={setTaskDueTime}
                        ariaLabel="Task due time"
                        className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-white font-mono tabular-nums text-xs hover:border-slate-700"
                      />
                    </div>
                  </div>
                )}

                {(!editingTask || (!editingTask.timerStartedAtMs && taskStatus !== 'done')) && (
                  <label className="inline-flex items-center gap-2 text-emerald-300 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={taskStartClockNow}
                      onChange={e => {
                        const checked = e.target.checked;
                        setTaskStartClockNow(checked);
                        if (checked && !taskActualStartInput) {
                          setTaskActualStartInput(toLocalDateTimeInput(new Date().toISOString()));
                        }
                      }}
                      className="rounded border-slate-700 bg-slate-900 text-emerald-500 focus:ring-emerald-500"
                    />
                    <span className="font-medium">Start clock immediately on save</span>
                  </label>
                )}

                {(editingTask || taskActualStartInput || taskStatus === 'done') && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-slate-800/80">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="font-medium text-slate-300">Clock Started At</label>
                        <button
                          type="button"
                          onClick={() => setTaskActualStartInput(toLocalDateTimeInput(new Date().toISOString()))}
                          className="text-[11px] text-indigo-400 hover:text-indigo-300 cursor-pointer"
                        >
                          Set Now
                        </button>
                      </div>
                      <DateTimePickerField
                        value={taskActualStartInput}
                        onChange={setTaskActualStartInput}
                        placeholder="Select start date & time..."
                        ariaLabel="Clock started at"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="font-medium text-slate-300">End / Completion Date</label>
                        <button
                          type="button"
                          onClick={() => {
                            setTaskCompletedAtInput(toLocalDateTimeInput(new Date().toISOString()));
                            setTaskStatus('done');
                            setTaskStartClockNow(false);
                          }}
                          className="text-[11px] text-emerald-400 hover:text-emerald-300 cursor-pointer"
                        >
                          Set End Now
                        </button>
                      </div>
                      <DateTimePickerField
                        value={taskCompletedAtInput}
                        onChange={val => {
                          setTaskCompletedAtInput(val);
                          if (val) {
                            setTaskStatus('done');
                            setTaskStartClockNow(false);
                          }
                        }}
                        placeholder="Select completion date & time..."
                        ariaLabel="End or completion date"
                        accent="emerald"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Time Limit Budget */}
              <div className="p-3.5 rounded-lg bg-slate-950 border border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-medium text-slate-200">Time Limit (minutes)</label>
                  <input
                    type="number"
                    min="1"
                    max="1440"
                    value={taskTimeLimit}
                    onChange={e => setTaskTimeLimit(e.target.value)}
                    className="w-24 px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-white font-mono tabular-nums text-right focus:outline-none focus:border-indigo-500"
                    required
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[15, 25, 30, 45, 60, 90, 120].map(m => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setTaskTimeLimit(String(m))}
                      className={`px-2.5 py-1 text-[11px] font-mono rounded-md border tabular-nums transition-colors cursor-pointer ${
                        Number(taskTimeLimit) === m
                          ? 'bg-indigo-600 text-white border-indigo-500'
                          : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      {m}m
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="block font-medium text-slate-300">Priority</label>
                  <select
                    value={taskPriority}
                    onChange={e => setTaskPriority(e.target.value as ProjectPriority)}
                    className="w-full px-2.5 py-2 bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block font-medium text-slate-300">Status</label>
                  <select
                    value={taskStatus}
                    onChange={e => {
                      const next = e.target.value as ProjectTaskStatus;
                      setTaskStatus(next);
                      if (next === 'done' && !taskCompletedAtInput) {
                        setTaskCompletedAtInput(toLocalDateTimeInput(new Date().toISOString()));
                      }
                    }}
                    className="w-full px-2.5 py-2 bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                  >
                    <option value="todo">To Do</option>
                    <option value="in_progress">In Progress</option>
                    <option value="done">Done</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block font-medium text-slate-300">Remind Before</label>
                  <select
                    value={taskReminderMins}
                    onChange={e => setTaskReminderMins(e.target.value)}
                    className="w-full px-2.5 py-2 bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                  >
                    <option value="0">At start time</option>
                    <option value="10">10m before</option>
                    <option value="15">15m before</option>
                    <option value="30">30m before</option>
                    <option value="60">60m before</option>
                  </select>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-between gap-2 border-t border-slate-800">
                <div>
                  {editingTask && editingTask.status !== 'done' && (
                    <button
                      type="button"
                      onClick={() => {
                        onEndTaskTimer(editingTask.id);
                        setIsTaskModalOpen(false);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg cursor-pointer"
                    >
                      <Square className="w-3 h-3" />
                      <span>End &amp; Complete Now</span>
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsTaskModalOpen(false)}
                    className="px-4 py-2 text-xs font-medium bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg cursor-pointer"
                  >
                    {editingTask ? 'Save Task' : taskStartClockNow ? 'Create & Start Clock' : 'Add Task'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reopen Project & Set New Due Date Modal */}
      {reopeningProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-xl shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <RotateCcw className="w-4 h-4 text-emerald-400 shrink-0" />
                <h3 className="text-sm font-bold text-white truncate">
                  Reopen Project &amp; Set New Due Date
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReopeningProject(null)}
                className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleReopenProjectSubmit} className="p-5 space-y-4 text-xs">
              {reopenError && (
                <div className="p-2.5 rounded-lg bg-rose-950/60 border border-rose-800 text-rose-300 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{reopenError}</span>
                </div>
              )}

              <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-1.5">
                <div className="flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: reopeningProject.color }}
                  />
                  <span className="font-semibold text-white truncate">{reopeningProject.name}</span>
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums pt-1 border-t border-slate-800/80">
                  <span className="text-slate-400">Preserved 1st Due Date</span>
                  <span className="text-indigo-300 font-semibold">
                    {reopeningProject.initialDueDate || reopeningProject.dueDate || 'None (Open-ended)'}
                    {(reopeningProject.initialDueTime ?? reopeningProject.dueTime)
                      ? ` · ${reopeningProject.initialDueTime ?? reopeningProject.dueTime}`
                      : ''}
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block font-medium text-slate-300">
                    New Updated Due Date
                  </label>
                  <div className="flex items-center gap-1">
                    {[3, 7, 14].map(days => (
                      <button
                        key={days}
                        type="button"
                        onClick={() => setReopenDueDate(addDaysToIsoDate(getTodayIsoDate(), days))}
                        className="px-2 py-0.5 text-[11px] font-mono bg-slate-950 hover:bg-slate-800 text-indigo-300 border border-slate-800 rounded cursor-pointer"
                      >
                        +{days}d
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <DatePickerField
                    value={reopenDueDate}
                    min={reopeningProject.startDate}
                    onChange={setReopenDueDate}
                    required
                    ariaLabel="Reopen new due date"
                  />
                  <TimePickerField
                    value={reopenDueTime}
                    onChange={setReopenDueTime}
                    ariaLabel="Reopen new due time"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block font-medium text-slate-300">Reopen As</label>
                <select
                  value={reopenStatus}
                  onChange={e => setReopenStatus(e.target.value as 'active' | 'planning')}
                  className="w-full px-2.5 py-2 bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                >
                  <option value="active">In Progress (Active)</option>
                  <option value="planning">Planning</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="block font-medium text-slate-300">
                  Additional Update Objective (Optional)
                </label>
                <input
                  type="text"
                  value={reopenNoteDraft}
                  onChange={e => setReopenNoteDraft(e.target.value)}
                  placeholder="e.g. Follow-up revision or phase 2 update..."
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setReopeningProject(null)}
                  className="px-4 py-2 text-xs font-medium bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reopen Project</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(pendingSubitemDelete)}
        title={pendingSubitemDelete?.kind === 'objective' ? 'Remove Project Objective?' : 'Remove Subtask?'}
        itemName={pendingSubitemDelete?.label}
        message={
          pendingSubitemDelete?.kind === 'objective'
            ? 'Are you sure you want to remove this objective from the project?'
            : 'Are you sure you want to remove this subtask from the task checklist?'
        }
        confirmLabel="Remove"
        onCancel={() => setPendingSubitemDelete(null)}
        onConfirm={async () => {
          if (pendingSubitemDelete?.kind === 'subtask') {
            await handleDeleteSubtask(pendingSubitemDelete.task, pendingSubitemDelete.subtaskId);
          } else if (pendingSubitemDelete?.kind === 'objective') {
            await handleRemoveInlineObjective(pendingSubitemDelete.idx);
          }
          setPendingSubitemDelete(null);
        }}
      />
    </div>
  );
};
