import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarRange,
  ListTree,
  ChevronRight,
  ChevronDown,
  ChevronsDownUp,
  ChevronsUpDown,
  Search,
  ExternalLink,
  GitBranch,
  AlertTriangle,
  Flag,
  Target,
  FolderKanban
} from 'lucide-react';
import {
  ProjectItem,
  WorkChunkItem,
  ProjectTaskItem,
  ProjectPriority,
  ProjectStatus,
  WorkChunkStatus
} from '../types/index.js';
import {
  computeProjectMetrics,
  computeWorkChunkMetrics,
  getWorkChunksForProject,
  getTasksForWorkChunk,
  ProjectMetrics,
  WorkChunkMetrics
} from '../utils/projectProgress.js';
import { DatePickerField } from './DateTimePickerFields.js';

interface ProjectRoadmapViewProps {
  projects: ProjectItem[];
  workChunks: WorkChunkItem[];
  projectTasks: ProjectTaskItem[];
  onOpenProjectDetails: (projectId: string) => void;
  onCreateProject?: () => void;
}

type RoadmapMode = 'timeline' | 'list';
type RoadmapRangeMode = 'auto' | '14d' | '30d' | '60d';
type RoadmapSortKey = 'dueDate' | 'startDate' | 'progress' | 'priority' | 'name';
type RoadmapStatusFilter = 'all' | 'planning' | 'active' | 'on_hold' | 'completed';

const PRIORITY_RANK: Record<ProjectPriority, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3
};

const PRIORITY_META: Record<ProjectPriority, { label: string; textClass: string }> = {
  urgent: { label: 'Urgent', textClass: 'text-rose-400' },
  high: { label: 'High', textClass: 'text-amber-400' },
  medium: { label: 'Medium', textClass: 'text-sky-400' },
  low: { label: 'Low', textClass: 'text-slate-400' }
};

const PROJECT_STATUS_META: Record<ProjectStatus, { label: string; textClass: string }> = {
  planning: { label: 'Planning', textClass: 'text-sky-400' },
  active: { label: 'Active', textClass: 'text-emerald-400' },
  on_hold: { label: 'On Hold', textClass: 'text-amber-400' },
  completed: { label: 'Completed', textClass: 'text-slate-400' }
};

const CHUNK_STATUS_META: Record<WorkChunkStatus, { label: string; textClass: string; barClass: string }> = {
  todo: { label: 'To Do', textClass: 'text-slate-400', barClass: 'bg-slate-600' },
  in_progress: { label: 'In Progress', textClass: 'text-indigo-300', barClass: 'bg-indigo-500' },
  blocked: { label: 'Blocked', textClass: 'text-rose-400', barClass: 'bg-rose-500' },
  completed: { label: 'Completed', textClass: 'text-emerald-400', barClass: 'bg-emerald-500' }
};

function getTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function parseDayStartMs(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0).getTime();
}

function getDaysRemaining(dueDate?: string): number {
  if (!dueDate) return 9999;
  const target = parseDayStartMs(dueDate);
  const today = parseDayStartMs(getTodayIso());
  return Math.round((target - today) / 86400000);
}

function getProjectEffectiveEndDate(p: ProjectItem, fallbackIso: string): string {
  if (p.hasDeadline !== false && p.dueDate) return p.dueDate;
  return fallbackIso >= p.startDate ? fallbackIso : p.startDate;
}

function formatShortCol(isoDate: string): { top: string; bottom: string } {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return {
    top: dt.toLocaleDateString(undefined, { weekday: 'short' }),
    bottom: dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  };
}

function matchesStatusGroup(
  filter: RoadmapStatusFilter,
  projectStatus: ProjectStatus,
  chunkStatus?: WorkChunkStatus
): boolean {
  if (filter === 'all') return true;
  if (chunkStatus) {
    if (filter === 'planning') return chunkStatus === 'todo';
    if (filter === 'active') return chunkStatus === 'in_progress';
    if (filter === 'on_hold') return chunkStatus === 'blocked';
    if (filter === 'completed') return chunkStatus === 'completed';
  }
  return projectStatus === filter;
}

function overlapsDateWindow(startA: string, endA: string, fromDate: string, toDate: string): boolean {
  if (fromDate && endA < fromDate) return false;
  if (toDate && startA > toDate) return false;
  return true;
}

interface RoadmapProjectEntry {
  project: ProjectItem;
  metrics: ProjectMetrics;
  chunks: {
    chunk: WorkChunkItem;
    metrics: WorkChunkMetrics;
    dependencyTitles: string[];
  }[];
  allChunksCount: number;
}

export const ProjectRoadmapView: React.FC<ProjectRoadmapViewProps> = ({
  projects,
  workChunks,
  projectTasks,
  onOpenProjectDetails,
  onCreateProject
}) => {
  const [viewMode, setViewMode] = useState<RoadmapMode>('timeline');
  const [rangeMode, setRangeMode] = useState<RoadmapRangeMode>('auto');
  const [searchQuery, setSearchQuery] = useState('');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<RoadmapStatusFilter>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | ProjectPriority>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState<RoadmapSortKey>('dueDate');
  const [expandedProjectIds, setExpandedProjectIds] = useState<Record<string, boolean>>({});

  // Only open (non-archived, non-completed) projects appear on the active Roadmap unless filtering by Completed
  const activeProjects = useMemo(
    () =>
      projects.filter(p => {
        if (p.archived) return false;
        if (statusFilter === 'completed') return p.status === 'completed';
        return p.status !== 'completed';
      }),
    [projects, statusFilter]
  );

  // Default newly discovered projects to expanded so Work Chunks are immediately visible
  useEffect(() => {
    setExpandedProjectIds(prev => {
      let changed = false;
      const next = { ...prev };
      for (const p of activeProjects) {
        if (next[p.id] === undefined) {
          next[p.id] = true;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [activeProjects]);

  const roadmapEntries = useMemo<RoadmapProjectEntry[]>(() => {
    const q = searchQuery.trim().toLowerCase();

    const entries: RoadmapProjectEntry[] = [];

    for (const project of activeProjects) {
      if (projectFilter !== 'all' && project.id !== projectFilter) continue;

      const projectChunks = getWorkChunksForProject(workChunks, project.id);
      const chunkTitleById = new Map(projectChunks.map(c => [c.id, c.title]));
      const metrics = computeProjectMetrics(project, workChunks, projectTasks);

      const enrichedChunks = projectChunks.map(chunk => {
        const chunkTasks = getTasksForWorkChunk(projectTasks, project.id, chunk.id);
        const chunkMetrics = computeWorkChunkMetrics(chunk, chunkTasks);
        const dependencyTitles = (chunk.dependencies || [])
          .map(depId => chunkTitleById.get(depId))
          .filter((t): t is string => Boolean(t));
        return { chunk, metrics: chunkMetrics, dependencyTitles };
      });

      const matchingChunks = enrichedChunks.filter(({ chunk }) => {
        if (statusFilter !== 'all' && !matchesStatusGroup(statusFilter, project.status, chunk.status)) {
          return false;
        }
        if (priorityFilter !== 'all' && chunk.priority !== priorityFilter) {
          return false;
        }
        if ((dateFrom || dateTo) && !overlapsDateWindow(chunk.startDate, chunk.targetEndDate, dateFrom, dateTo)) {
          return false;
        }
        if (q) {
          const hitChunk =
            chunk.title.toLowerCase().includes(q) ||
            (chunk.description || '').toLowerCase().includes(q);
          const hitProject =
            project.name.toLowerCase().includes(q) ||
            (project.description || '').toLowerCase().includes(q) ||
            (project.objectives || []).some(o => o.toLowerCase().includes(q));
          if (!hitChunk && !hitProject) return false;
        }
        return true;
      });

      const projectMatchesStatus = matchesStatusGroup(statusFilter, project.status);
      const projectMatchesPriority = priorityFilter === 'all' || project.priority === priorityFilter;
      const projectMatchesDate =
        (!dateFrom && !dateTo) ||
        overlapsDateWindow(
          project.startDate,
          project.hasDeadline !== false && project.dueDate ? project.dueDate : '9999-12-31',
          dateFrom,
          dateTo
        );
      const projectMatchesSearch =
        !q ||
        project.name.toLowerCase().includes(q) ||
        (project.description || '').toLowerCase().includes(q) ||
        (project.objectives || []).some(o => o.toLowerCase().includes(q));

      const projectSelfMatches =
        projectMatchesStatus && projectMatchesPriority && projectMatchesDate && projectMatchesSearch;

      if (!projectSelfMatches && matchingChunks.length === 0) {
        continue;
      }

      // When user filters by status/priority/date and project itself matches while having chunks,
      // show matchingChunks if any filter narrowed chunks; otherwise if project matched directly and
      // no chunk filter was narrow enough, show matchingChunks (may be 0 if only parent matched).
      const visibleChunks =
        statusFilter === 'all' && priorityFilter === 'all' && !dateFrom && !dateTo && !q
          ? enrichedChunks
          : matchingChunks.length > 0
          ? matchingChunks
          : projectSelfMatches
          ? []
          : matchingChunks;

      entries.push({
        project,
        metrics,
        chunks: visibleChunks,
        allChunksCount: enrichedChunks.length
      });
    }

    entries.sort((a, b) => {
      switch (sortBy) {
        case 'dueDate':
          return (
            (a.project.dueDate || '9999-12-31').localeCompare(b.project.dueDate || '9999-12-31') ||
            a.project.name.localeCompare(b.project.name)
          );
        case 'startDate':
          return a.project.startDate.localeCompare(b.project.startDate) || a.project.name.localeCompare(b.project.name);
        case 'progress':
          return (
            b.metrics.progress - a.metrics.progress ||
            (a.project.dueDate || '9999-12-31').localeCompare(b.project.dueDate || '9999-12-31')
          );
        case 'priority':
          return (
            PRIORITY_RANK[a.project.priority] - PRIORITY_RANK[b.project.priority] ||
            (a.project.dueDate || '9999-12-31').localeCompare(b.project.dueDate || '9999-12-31')
          );
        case 'name':
          return a.project.name.localeCompare(b.project.name);
        default:
          return 0;
      }
    });

    return entries;
  }, [
    activeProjects,
    workChunks,
    projectTasks,
    projectFilter,
    statusFilter,
    priorityFilter,
    dateFrom,
    dateTo,
    searchQuery,
    sortBy
  ]);

  // Summary metrics for header strip
  const summaryStats = useMemo(() => {
    const projCount = roadmapEntries.length;
    const chunkCount = roadmapEntries.reduce((sum, e) => sum + e.metrics.chunkCount, 0);
    const avgProgress =
      projCount > 0
        ? Math.round(roadmapEntries.reduce((sum, e) => sum + e.metrics.progress, 0) / projCount)
        : 0;
    const attentionCount = roadmapEntries.filter(e => {
      if (e.project.status === 'completed') return false;
      const hasDeadline = e.project.hasDeadline !== false && Boolean(e.project.dueDate);
      const days = hasDeadline ? getDaysRemaining(e.project.dueDate) : 9999;
      const hasBlocked = e.chunks.some(c => c.chunk.status === 'blocked');
      return (hasDeadline && days <= e.project.reminderDays) || hasBlocked;
    }).length;

    return { projCount, chunkCount, avgProgress, attentionCount };
  }, [roadmapEntries]);

  // Timeline coordinate calculation across visible projects & Work Chunks
  const timelineWindow = useMemo(() => {
    const today = getTodayIso();
    if (roadmapEntries.length === 0) return null;

    let minStart = today;
    let maxEnd = addDaysIso(today, 14);

    if (rangeMode === 'auto') {
      minStart = roadmapEntries[0].project.startDate;
      maxEnd = getProjectEffectiveEndDate(roadmapEntries[0].project, today);
      for (const entry of roadmapEntries) {
        const projEnd = getProjectEffectiveEndDate(entry.project, today);
        if (entry.project.startDate < minStart) minStart = entry.project.startDate;
        if (projEnd > maxEnd) maxEnd = projEnd;
        for (const c of entry.chunks) {
          if (c.chunk.startDate < minStart) minStart = c.chunk.startDate;
          if (c.chunk.targetEndDate > maxEnd) maxEnd = c.chunk.targetEndDate;
        }
      }
      if (dateFrom && dateFrom < minStart) minStart = dateFrom;
      if (dateTo && dateTo > maxEnd) maxEnd = dateTo;
      minStart = addDaysIso(minStart, -2);
      maxEnd = addDaysIso(maxEnd, 2);
    } else if (rangeMode === '14d') {
      minStart = addDaysIso(today, -2);
      maxEnd = addDaysIso(today, 11);
    } else if (rangeMode === '30d') {
      minStart = addDaysIso(today, -3);
      maxEnd = addDaysIso(today, 26);
    } else {
      minStart = addDaysIso(today, -5);
      maxEnd = addDaysIso(today, 54);
    }

    const totalDays = Math.max(
      7,
      Math.round((parseDayStartMs(maxEnd) - parseDayStartMs(minStart)) / 86400000) + 1
    );

    // For spans up to 65 days use daily columns; for longer spans use multi-day column buckets so grid stays clean
    const stepDays = totalDays <= 65 ? 1 : totalDays <= 140 ? 3 : 7;
    const columns: { startIso: string; labelTop: string; labelBottom: string; isToday: boolean }[] = [];

    let cursor = minStart;
    let safety = 0;
    while (cursor <= maxEnd && safety < 90) {
      const bucketEnd = addDaysIso(cursor, stepDays - 1);
      const { top, bottom } = formatShortCol(cursor);
      columns.push({
        startIso: cursor,
        labelTop: stepDays === 1 ? top : `${stepDays}d`,
        labelBottom: bottom,
        isToday: today >= cursor && today <= bucketEnd
      });
      cursor = addDaysIso(cursor, stepDays);
      safety++;
    }

    const rangeStartMs = parseDayStartMs(minStart);
    const actualEndIso = addDaysIso(cursor, -1);
    const rangeEndMs = parseDayStartMs(actualEndIso >= maxEnd ? actualEndIso : maxEnd) + 86400000;
    const totalSpanMs = Math.max(86400000, rangeEndMs - rangeStartMs);

    return { columns, rangeStartMs, totalSpanMs, today };
  }, [roadmapEntries, rangeMode, dateFrom, dateTo]);

  const toggleExpandProject = (projectId: string) => {
    setExpandedProjectIds(prev => ({ ...prev, [projectId]: !(prev[projectId] ?? true) }));
  };

  const expandAll = () => {
    const next: Record<string, boolean> = {};
    roadmapEntries.forEach(e => {
      next[e.project.id] = true;
    });
    setExpandedProjectIds(next);
  };

  const collapseAll = () => {
    const next: Record<string, boolean> = {};
    roadmapEntries.forEach(e => {
      next[e.project.id] = false;
    });
    setExpandedProjectIds(next);
  };

  const hasFiltersApplied =
    Boolean(searchQuery.trim()) ||
    projectFilter !== 'all' ||
    statusFilter !== 'all' ||
    priorityFilter !== 'all' ||
    Boolean(dateFrom) ||
    Boolean(dateTo);

  const resetFilters = () => {
    setSearchQuery('');
    setProjectFilter('all');
    setStatusFilter('all');
    setPriorityFilter('all');
    setDateFrom('');
    setDateTo('');
  };

  const renderSpanMetrics = (startDate: string, endDate: string) => {
    if (!timelineWindow) return { leftPct: 0, widthPct: 5 };
    const startMs = parseDayStartMs(startDate);
    const endMs = Math.max(startMs + 86400000, parseDayStartMs(endDate) + 86400000);
    const rawLeft = ((startMs - timelineWindow.rangeStartMs) / timelineWindow.totalSpanMs) * 100;
    const rawRight = ((endMs - timelineWindow.rangeStartMs) / timelineWindow.totalSpanMs) * 100;
    const leftPct = Math.max(0, Math.min(97, rawLeft));
    const rightPct = Math.max(leftPct + 2.5, Math.min(100, rawRight));
    return {
      leftPct,
      widthPct: Math.max(2.5, rightPct - leftPct)
    };
  };

  return (
    <div className="space-y-4">
      {/* Hairline KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-800 rounded-xl bg-slate-900 divide-y lg:divide-y-0 lg:divide-x divide-slate-800">
        <div className="p-3.5">
          <div className="text-[11px] text-slate-400">Active Roadmap Projects</div>
          <div className="text-lg font-bold font-mono tabular-nums text-white mt-0.5">
            {summaryStats.projCount}
          </div>
        </div>
        <div className="p-3.5">
          <div className="text-[11px] text-slate-400">Mapped Work Chunks</div>
          <div className="text-lg font-bold font-mono tabular-nums text-white mt-0.5">
            {summaryStats.chunkCount}
          </div>
        </div>
        <div className="p-3.5">
          <div className="text-[11px] text-slate-400">Average Derived Progress</div>
          <div className="text-lg font-bold font-mono tabular-nums text-indigo-300 mt-0.5">
            {summaryStats.avgProgress}%
          </div>
        </div>
        <div className="p-3.5">
          <div className="text-[11px] text-slate-400">Due Soon / Blocked</div>
          <div
            className={`text-lg font-bold font-mono tabular-nums mt-0.5 ${
              summaryStats.attentionCount > 0 ? 'text-amber-300' : 'text-emerald-400'
            }`}
          >
            {summaryStats.attentionCount}
          </div>
        </div>
      </div>

      {/* Roadmap Controls & Filter Bar */}
      <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {/* Timeline vs Hierarchical List toggle */}
            <div className="flex items-center gap-1 p-1 bg-slate-950 rounded-lg border border-slate-800">
              <button
                type="button"
                onClick={() => setViewMode('timeline')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'timeline'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <CalendarRange className="w-3.5 h-3.5 shrink-0" />
                <span>Timeline View</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <ListTree className="w-3.5 h-3.5 shrink-0" />
                <span>Hierarchical List</span>
              </button>
            </div>

            {viewMode === 'timeline' && (
              <div className="flex items-center gap-1 p-1 bg-slate-950 rounded-lg border border-slate-800">
                {(['auto', '14d', '30d', '60d'] as const).map(rm => (
                  <button
                    key={rm}
                    type="button"
                    onClick={() => setRangeMode(rm)}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      rangeMode === rm
                        ? 'bg-slate-800 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {rm === 'auto' ? 'Auto Span' : rm === '14d' ? '14 Days' : rm === '30d' ? '30 Days' : '60 Days'}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={expandAll}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ChevronsUpDown className="w-3.5 h-3.5" />
              <span>Expand All</span>
            </button>
            <button
              type="button"
              onClick={collapseAll}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ChevronsDownUp className="w-3.5 h-3.5" />
              <span>Collapse All</span>
            </button>
          </div>
        </div>

        {/* Multi-dimensional Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <div className="relative lg:col-span-2">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search projects, objectives, or work chunks..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <select
            value={projectFilter}
            onChange={e => setProjectFilter(e.target.value)}
            aria-label="Filter roadmap by project"
            className="px-2.5 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-indigo-500"
          >
            <option value="all">All Projects ({activeProjects.length})</option>
            {activeProjects.map(p => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value as RoadmapStatusFilter)}
            aria-label="Filter roadmap by status"
            className="px-2.5 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-indigo-500"
          >
            <option value="all">All Statuses</option>
            <option value="planning">Planning / To Do</option>
            <option value="active">Active / In Progress</option>
            <option value="on_hold">On Hold / Blocked</option>
            <option value="completed">Completed</option>
          </select>

          <select
            value={priorityFilter}
            onChange={e => setPriorityFilter(e.target.value as 'all' | ProjectPriority)}
            aria-label="Filter roadmap by priority"
            className="px-2.5 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-indigo-500"
          >
            <option value="all">All Priorities</option>
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <select
            value={sortBy}
            onChange={e => setSortBy(e.target.value as RoadmapSortKey)}
            aria-label="Sort roadmap projects"
            className="px-2.5 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-indigo-500"
          >
            <option value="dueDate">Sort: Due Date</option>
            <option value="startDate">Sort: Start Date</option>
            <option value="progress">Sort: Progress</option>
            <option value="priority">Sort: Priority</option>
            <option value="name">Sort: Name</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <div className="flex flex-wrap items-center gap-2">
            <span>Date Window:</span>
            <DatePickerField
              inline
              allowClear
              value={dateFrom}
              onChange={setDateFrom}
              placeholder="From date..."
              ariaLabel="Roadmap filter start date"
              className="px-2.5 py-1 text-[11px] bg-slate-950 border border-slate-800 rounded-md text-slate-200 font-mono tabular-nums hover:border-slate-700"
            />
            <span>to</span>
            <DatePickerField
              inline
              allowClear
              value={dateTo}
              onChange={setDateTo}
              placeholder="To date..."
              ariaLabel="Roadmap filter end date"
              className="px-2.5 py-1 text-[11px] bg-slate-950 border border-slate-800 rounded-md text-slate-200 font-mono tabular-nums hover:border-slate-700"
            />
            {hasFiltersApplied && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-2.5 py-1 text-[11px] font-medium text-indigo-300 hover:text-white bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-md transition-colors cursor-pointer"
              >
                Clear Filters
              </button>
            )}
          </div>

          <span className="text-[11px] text-slate-500">
            Derived directly from Project Dashboard · Archived projects excluded
          </span>
        </div>
      </div>

      {/* Empty State */}
      {roadmapEntries.length === 0 ? (
        <div className="p-12 bg-slate-900 border border-slate-800 rounded-xl text-center space-y-3">
          <FolderKanban className="w-9 h-9 text-slate-600 mx-auto" />
          <h3 className="text-sm font-bold text-white">
            {activeProjects.length === 0
              ? 'No active projects on your Roadmap yet'
              : 'No projects or Work Chunks match your filters'}
          </h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            {activeProjects.length === 0
              ? 'Create a project in the Project Dashboard and break it into Work Chunks — it will appear here automatically.'
              : 'Try broadening your status, priority, search, or date window filters.'}
          </p>
          <div className="flex items-center justify-center gap-2 pt-1">
            {hasFiltersApplied && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-3.5 py-2 text-xs font-medium bg-slate-950 hover:bg-slate-800 text-slate-200 border border-slate-800 rounded-lg cursor-pointer"
              >
                Reset Filters
              </button>
            )}
            {activeProjects.length === 0 && onCreateProject && (
              <button
                type="button"
                onClick={onCreateProject}
                className="px-4 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg cursor-pointer"
              >
                Create Project in Dashboard
              </button>
            )}
          </div>
        </div>
      ) : viewMode === 'timeline' && timelineWindow ? (
        /* TIMELINE VIEW */
        <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <div className="min-w-[860px]">
              {/* Ruler Header */}
              <div className="flex border-b border-slate-800 bg-slate-950/90">
                <div className="w-80 shrink-0 px-4 py-2.5 text-xs font-semibold text-slate-300 border-r border-slate-800 sticky left-0 bg-slate-950 z-30 flex items-center justify-between">
                  <span>Project / Work Chunk</span>
                  <span className="text-[11px] font-mono text-slate-500 tabular-nums">Progress</span>
                </div>
                <div className="flex-1 flex relative">
                  {timelineWindow.columns.map(col => (
                    <div
                      key={col.startIso}
                      className={`flex-1 min-w-[44px] py-1.5 px-1 text-center border-r border-slate-800/60 last:border-r-0 ${
                        col.isToday ? 'bg-indigo-950/50' : ''
                      }`}
                    >
                      <div className={`text-[10px] font-medium ${col.isToday ? 'text-indigo-300' : 'text-slate-500'}`}>
                        {col.isToday ? 'TODAY' : col.labelTop}
                      </div>
                      <div className={`text-[10px] font-mono tabular-nums ${col.isToday ? 'text-white font-bold' : 'text-slate-400'}`}>
                        {col.labelBottom}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Project & Nested Work Chunk Timeline Rows */}
              <div className="divide-y divide-slate-800">
                {roadmapEntries.map(({ project, metrics, chunks }) => {
                  const isExpanded = expandedProjectIds[project.id] ?? true;
                  const hasDeadline = project.hasDeadline !== false && Boolean(project.dueDate);
                  const effectiveEnd = getProjectEffectiveEndDate(project, timelineWindow.today);
                  const projSpan = renderSpanMetrics(project.startDate, effectiveEnd);
                  const todayPct =
                    ((parseDayStartMs(timelineWindow.today) - timelineWindow.rangeStartMs) /
                      timelineWindow.totalSpanMs) *
                    100;
                  const daysLeft = hasDeadline ? getDaysRemaining(project.dueDate) : 9999;

                  return (
                    <div key={`rm-tl-${project.id}`} className="bg-slate-900/50">
                      {/* Parent Project Row */}
                      <div className="flex items-stretch hover:bg-slate-800/35 transition-colors">
                        <div className="w-80 shrink-0 px-3 py-2.5 border-r border-slate-800 sticky left-0 bg-slate-900 z-30 flex items-center justify-between gap-2 min-w-0">
                          <div className="flex items-center gap-2 min-w-0">
                            <button
                              type="button"
                              onClick={() => toggleExpandProject(project.id)}
                              title={isExpanded ? 'Collapse Work Chunks' : 'Expand Work Chunks'}
                              className="p-1 text-slate-400 hover:text-white rounded cursor-pointer shrink-0"
                            >
                              {isExpanded ? (
                                <ChevronDown className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <span
                              className="w-2.5 h-2.5 rounded-sm shrink-0"
                              style={{ backgroundColor: project.color }}
                            />
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => onOpenProjectDetails(project.id)}
                                className="text-xs font-bold text-white hover:text-indigo-300 truncate block text-left cursor-pointer max-w-[165px]"
                              >
                                {project.name}
                              </button>
                              <div className="text-[11px] text-slate-400 font-mono tabular-nums truncate">
                                <span className={PROJECT_STATUS_META[project.status].textClass}>
                                  {PROJECT_STATUS_META[project.status].label}
                                </span>
                                <span aria-hidden="true"> · </span>
                                <span>{chunks.length} ch</span>
                                <span aria-hidden="true"> · </span>
                                <span
                                  className={
                                    !hasDeadline
                                      ? 'text-sky-400'
                                      : daysLeft < 0 && project.status !== 'completed'
                                      ? 'text-rose-400'
                                      : ''
                                  }
                                >
                                  {hasDeadline ? project.dueDate : 'Open-ended'}
                                </span>
                              </div>
                            </div>
                          </div>

                          <span className="text-xs font-mono font-bold text-slate-200 tabular-nums shrink-0">
                            {metrics.progress}%
                          </span>
                        </div>

                        <div
                          onClick={() => onOpenProjectDetails(project.id)}
                          className="flex-1 h-14 relative flex items-center cursor-pointer"
                        >
                          {timelineWindow.columns.map(col => (
                            <div
                              key={col.startIso}
                              className={`flex-1 h-full border-r border-slate-800/40 last:border-r-0 ${
                                col.isToday ? 'bg-indigo-950/15' : ''
                              }`}
                            />
                          ))}

                          {todayPct >= 0 && todayPct <= 100 && (
                            <div
                              className="absolute top-0 bottom-0 w-px bg-indigo-400/75 pointer-events-none z-10"
                              style={{ left: `${todayPct}%` }}
                            />
                          )}

                          <div
                            className="absolute h-7 rounded-md border flex items-center px-2.5 overflow-hidden z-20"
                            style={{
                              left: `${projSpan.leftPct}%`,
                              width: `${projSpan.widthPct}%`,
                              backgroundColor: `${project.color}26`,
                              borderColor: `${project.color}99`
                            }}
                            title={`${project.name} (${project.startDate} → ${hasDeadline ? project.dueDate : 'Open-ended'}) · ${metrics.progress}%`}
                          >
                            <div
                              className="absolute inset-y-0 left-0 opacity-40 transition-all duration-200"
                              style={{ width: `${metrics.progress}%`, backgroundColor: project.color }}
                            />
                            <span className="relative text-[11px] font-semibold text-white truncate font-mono tabular-nums">
                              {project.name} · {metrics.progress}%
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Nested Work Chunk Rows */}
                      {isExpanded && (
                        <div className="divide-y divide-slate-800/60 border-t border-slate-800/70 bg-slate-950/60">
                          {chunks.length === 0 ? (
                            <div className="flex items-center">
                              <div className="w-80 shrink-0 pl-10 pr-3 py-2 text-[11px] text-slate-500 border-r border-slate-800 sticky left-0 bg-slate-950 z-30">
                                No matching Work Chunks
                              </div>
                              <div className="flex-1 h-8 px-4 flex items-center text-[11px] text-slate-600">
                                Add Work Chunks in Project Details to schedule scope breakdown
                              </div>
                            </div>
                          ) : (
                            chunks.map(({ chunk, metrics: cm, dependencyTitles }) => {
                              const chunkSpan = renderSpanMetrics(chunk.startDate, chunk.targetEndDate);
                              const chunkStatusMeta = CHUNK_STATUS_META[chunk.status];
                              const isChunkOverdue =
                                chunk.status !== 'completed' && getDaysRemaining(chunk.targetEndDate) < 0;

                              return (
                                <div
                                  key={`rm-chk-${chunk.id}`}
                                  onClick={() => onOpenProjectDetails(project.id)}
                                  className="flex items-stretch hover:bg-slate-900/75 transition-colors cursor-pointer"
                                >
                                  <div className="w-80 shrink-0 pl-9 pr-3 py-2 border-r border-slate-800 sticky left-0 bg-slate-950 z-30 flex items-center justify-between gap-2 min-w-0">
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5 min-w-0">
                                        <span className="text-xs font-medium text-slate-200 truncate">
                                          {chunk.title}
                                        </span>
                                        {dependencyTitles.length > 0 && (
                                          <span
                                            title={`Depends on: ${dependencyTitles.join(', ')}`}
                                            className="text-slate-500 shrink-0"
                                          >
                                            <GitBranch className="w-3 h-3" />
                                          </span>
                                        )}
                                      </div>
                                      <div className="text-[11px] text-slate-400 font-mono tabular-nums truncate">
                                        <span className={chunkStatusMeta.textClass}>{chunkStatusMeta.label}</span>
                                        <span aria-hidden="true"> · </span>
                                        <span className={PRIORITY_META[chunk.priority].textClass}>
                                          {PRIORITY_META[chunk.priority].label}
                                        </span>
                                        <span aria-hidden="true"> · </span>
                                        <span className={isChunkOverdue ? 'text-rose-400' : ''}>
                                          {chunk.startDate} → {chunk.targetEndDate}
                                        </span>
                                      </div>
                                    </div>
                                    <span className="text-[11px] font-mono text-slate-300 tabular-nums shrink-0">
                                      {cm.progress}%
                                    </span>
                                  </div>

                                  <div className="flex-1 h-11 relative flex items-center">
                                    {timelineWindow.columns.map(col => (
                                      <div
                                        key={col.startIso}
                                        className={`flex-1 h-full border-r border-slate-800/35 last:border-r-0 ${
                                          col.isToday ? 'bg-indigo-950/15' : ''
                                        }`}
                                      />
                                    ))}

                                    {todayPct >= 0 && todayPct <= 100 && (
                                      <div
                                        className="absolute top-0 bottom-0 w-px bg-indigo-400/50 pointer-events-none z-10"
                                        style={{ left: `${todayPct}%` }}
                                      />
                                    )}

                                    <div
                                      className={`absolute h-5 rounded border px-2 flex items-center overflow-hidden z-20 ${
                                        chunk.status === 'blocked'
                                          ? 'bg-rose-950/75 border-rose-500/70'
                                          : chunk.status === 'completed'
                                          ? 'bg-emerald-950/70 border-emerald-500/65'
                                          : 'bg-slate-900 border-slate-700'
                                      }`}
                                      style={{
                                        left: `${chunkSpan.leftPct}%`,
                                        width: `${chunkSpan.widthPct}%`
                                      }}
                                      title={`${chunk.title}: ${chunk.startDate} → ${chunk.targetEndDate} (${cm.progress}%, ${cm.completedTaskCount}/${cm.taskCount} tasks)`}
                                    >
                                      <div
                                        className={`absolute inset-y-0 left-0 opacity-45 transition-all duration-200 ${chunkStatusMeta.barClass}`}
                                        style={{ width: `${cm.progress}%` }}
                                      />
                                      <span className="relative text-[10px] font-medium text-slate-100 truncate font-mono tabular-nums">
                                        {chunk.title} · {cm.progress}%
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              );
                            })
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* HIERARCHICAL LIST VIEW */
        <div className="bg-slate-900 border border-slate-800 rounded-xl divide-y divide-slate-800 overflow-hidden">
          {roadmapEntries.map(({ project, metrics, chunks, allChunksCount }) => {
            const isExpanded = expandedProjectIds[project.id] ?? true;
            const hasDeadline = project.hasDeadline !== false && Boolean(project.dueDate);
            const daysLeft = hasDeadline ? getDaysRemaining(project.dueDate) : 9999;
            const hasBlocked = chunks.some(c => c.chunk.status === 'blocked');

            return (
              <div key={`rm-list-${project.id}`}>
                {/* Parent Project Header Row */}
                <div className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-800/25 transition-colors">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => toggleExpandProject(project.id)}
                      title={isExpanded ? 'Collapse Work Chunks' : 'Expand Work Chunks'}
                      className="mt-0.5 p-1 text-slate-400 hover:text-white bg-slate-950 border border-slate-800 rounded-md cursor-pointer shrink-0"
                    >
                      {isExpanded ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" />
                      )}
                    </button>

                    <span
                      className="w-3 h-3 rounded-sm mt-1.5 shrink-0"
                      style={{ backgroundColor: project.color }}
                    />

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <button
                          type="button"
                          onClick={() => onOpenProjectDetails(project.id)}
                          className="text-sm font-bold text-white hover:text-indigo-300 text-left cursor-pointer"
                        >
                          {project.name}
                        </button>
                        <span className={`text-xs font-medium ${PROJECT_STATUS_META[project.status].textClass}`}>
                          {PROJECT_STATUS_META[project.status].label}
                        </span>
                        <span className="text-slate-700" aria-hidden="true">·</span>
                        <span className={`text-xs font-medium ${PRIORITY_META[project.priority].textClass}`}>
                          {PRIORITY_META[project.priority].label} Priority
                        </span>
                        {hasBlocked && (
                          <>
                            <span className="text-slate-700" aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-400">
                              <AlertTriangle className="w-3 h-3" />
                              <span>Has blocked chunk</span>
                            </span>
                          </>
                        )}
                      </div>

                      {project.description && (
                        <p className="text-xs text-slate-400 line-clamp-2 max-w-3xl">
                          {project.description}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400 font-mono tabular-nums">
                        <span>
                          {project.startDate} → {hasDeadline ? project.dueDate : 'Open-ended'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            project.status === 'completed'
                              ? 'text-emerald-400'
                              : !hasDeadline
                              ? 'text-sky-400'
                              : daysLeft < 0
                              ? 'text-rose-400'
                              : daysLeft <= project.reminderDays
                              ? 'text-amber-300'
                              : 'text-slate-400'
                          }
                        >
                          {project.status === 'completed'
                            ? 'Completed'
                            : !hasDeadline
                            ? 'Open-ended'
                            : daysLeft < 0
                            ? `${Math.abs(daysLeft)}d overdue`
                            : daysLeft === 0
                            ? 'Due today'
                            : `${daysLeft}d remaining`}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {metrics.completedChunkCount}/{allChunksCount} chunks
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {metrics.completedTaskCount}/{metrics.taskCount} tasks
                        </span>
                        {project.objectives && project.objectives.length > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1">
                              <Target className="w-3 h-3 text-indigo-400" />
                              <span>{project.objectives.length} objectives</span>
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right: Derived Progress & Open Action */}
                  <div className="flex items-center gap-4 pl-10 lg:pl-0 shrink-0">
                    <div className="w-40 space-y-1">
                      <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                        <span className="text-slate-400">Progress</span>
                        <span className="font-bold text-white">{metrics.progress}%</span>
                      </div>
                      <div className="h-1.5 w-full bg-slate-950 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-200"
                          style={{ width: `${metrics.progress}%`, backgroundColor: project.color }}
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenProjectDetails(project.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-950 hover:bg-slate-800 text-slate-200 border border-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>Open Project</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Expanded Work Chunks Hierarchy */}
                {isExpanded && (
                  <div className="bg-slate-950/70 border-t border-slate-800/70 divide-y divide-slate-800/60">
                    {chunks.length === 0 ? (
                      <div className="pl-12 pr-4 py-3 text-xs text-slate-500 flex items-center justify-between">
                        <span>No matching Work Chunks under this project.</span>
                        <button
                          type="button"
                          onClick={() => onOpenProjectDetails(project.id)}
                          className="text-indigo-400 hover:text-indigo-300 font-medium cursor-pointer"
                        >
                          Manage Work Chunks →
                        </button>
                      </div>
                    ) : (
                      chunks.map(({ chunk, metrics: cm, dependencyTitles }, idx) => {
                        const statusMeta = CHUNK_STATUS_META[chunk.status];
                        const isOverdue =
                          chunk.status !== 'completed' && getDaysRemaining(chunk.targetEndDate) < 0;

                        return (
                          <div
                            key={`rm-li-chk-${chunk.id}`}
                            onClick={() => onOpenProjectDetails(project.id)}
                            className="pl-11 pr-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-slate-900/65 transition-colors cursor-pointer"
                          >
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                                <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                                  #{idx + 1}
                                </span>
                                <span className="text-xs font-semibold text-slate-100">
                                  {chunk.title}
                                </span>
                                <span className={`text-[11px] font-medium ${statusMeta.textClass}`}>
                                  {statusMeta.label}
                                </span>
                                <span className="text-slate-700" aria-hidden="true">·</span>
                                <span className={`text-[11px] font-medium ${PRIORITY_META[chunk.priority].textClass}`}>
                                  {PRIORITY_META[chunk.priority].label}
                                </span>
                              </div>

                              {chunk.description && (
                                <p className="text-[11px] text-slate-400 line-clamp-1">
                                  {chunk.description}
                                </p>
                              )}

                              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-400 font-mono tabular-nums">
                                <span className={isOverdue ? 'text-rose-400 font-medium' : ''}>
                                  <Flag className="w-3 h-3 inline mr-1 opacity-70" />
                                  {chunk.startDate} → {chunk.targetEndDate}
                                  {isOverdue ? ' (Overdue)' : ''}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {cm.completedTaskCount}/{cm.taskCount} tasks
                                  {cm.subtaskCount > 0 ? ` · ${cm.completedSubtaskCount}/${cm.subtaskCount} subtasks` : ''}
                                </span>
                                {dependencyTitles.length > 0 && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="inline-flex items-center gap-1 text-slate-300">
                                      <GitBranch className="w-3 h-3 text-indigo-400" />
                                      <span>Depends on: {dependencyTitles.join(', ')}</span>
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>

                            <div className="w-40 shrink-0 space-y-1">
                              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                                <span className="text-slate-500">Chunk Progress</span>
                                <span className="font-semibold text-slate-200">{cm.progress}%</span>
                              </div>
                              <div className="h-1.5 w-full bg-slate-900 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-all duration-200 ${statusMeta.barClass}`}
                                  style={{ width: `${cm.progress}%` }}
                                />
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}

                    {metrics.unassignedTaskCount > 0 && (
                      <div className="pl-11 pr-4 py-2 text-[11px] text-amber-300/90 flex items-center justify-between bg-amber-950/15">
                        <span className="font-mono tabular-nums">
                          {metrics.unassignedTaskCount} legacy task{metrics.unassignedTaskCount === 1 ? '' : 's'} not yet assigned to a Work Chunk
                        </span>
                        <button
                          type="button"
                          onClick={() => onOpenProjectDetails(project.id)}
                          className="text-amber-300 hover:text-amber-200 underline cursor-pointer"
                        >
                          Organize in Project Details
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
