import React, { useMemo, useState } from 'react';
import {
  Archive,
  BookOpen,
  Cake,
  Calendar,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  CreditCard,
  FolderKanban,
  Layers,
  ListTodo,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  StickyNote,
  Tag,
  Target,
  Timer,
  Trash2,
  Users,
  AlertTriangle
} from 'lucide-react';
import { format } from 'date-fns';
import { ArchivedItem, ArchiveEntityType } from '../types/index.js';

interface ArchiveViewProps {
  archiveItems: ArchivedItem[];
  onRestoreItem: (item: ArchivedItem) => Promise<void> | void;
  onPermanentDeleteItem: (id: string) => Promise<boolean | void> | void;
  onEmptyArchive: () => Promise<boolean | void> | void;
}

const ENTITY_META: Record<
  ArchiveEntityType,
  { label: string; colorClass: string; icon: React.ReactNode }
> = {
  event: {
    label: 'Appointment',
    colorClass: 'text-indigo-400 bg-indigo-950/60 border-indigo-800/60',
    icon: <Calendar className="w-4 h-4 text-indigo-400" />
  },
  task: {
    label: 'Kanban Task',
    colorClass: 'text-sky-400 bg-sky-950/60 border-sky-800/60',
    icon: <CheckSquare className="w-4 h-4 text-sky-400" />
  },
  note: {
    label: 'Note / Sticky',
    colorClass: 'text-amber-400 bg-amber-950/60 border-amber-800/60',
    icon: <StickyNote className="w-4 h-4 text-amber-400" />
  },
  tag: {
    label: 'Tag',
    colorClass: 'text-emerald-400 bg-emerald-950/60 border-emerald-800/60',
    icon: <Tag className="w-4 h-4 text-emerald-400" />
  },
  prompt: {
    label: 'Prompt',
    colorClass: 'text-purple-400 bg-purple-950/60 border-purple-800/60',
    icon: <Sparkles className="w-4 h-4 text-purple-400" />
  },
  birthday: {
    label: 'Birthday',
    colorClass: 'text-pink-400 bg-pink-950/60 border-pink-800/60',
    icon: <Cake className="w-4 h-4 text-pink-400" />
  },
  contact: {
    label: 'Contact',
    colorClass: 'text-cyan-400 bg-cyan-950/60 border-cyan-800/60',
    icon: <Users className="w-4 h-4 text-cyan-400" />
  },
  subscription: {
    label: 'Subscription',
    colorClass: 'text-emerald-400 bg-emerald-950/60 border-emerald-800/60',
    icon: <CreditCard className="w-4 h-4 text-emerald-400" />
  },
  project: {
    label: 'Project',
    colorClass: 'text-indigo-400 bg-indigo-950/60 border-indigo-800/60',
    icon: <FolderKanban className="w-4 h-4 text-indigo-400" />
  },
  work_chunk: {
    label: 'Work Chunk',
    colorClass: 'text-cyan-400 bg-cyan-950/60 border-cyan-800/60',
    icon: <Layers className="w-4 h-4 text-cyan-400" />
  },
  project_task: {
    label: 'Project Task',
    colorClass: 'text-blue-400 bg-blue-950/60 border-blue-800/60',
    icon: <ListTodo className="w-4 h-4 text-blue-400" />
  },
  monthly_goal: {
    label: 'Monthly Goal',
    colorClass: 'text-violet-400 bg-violet-950/60 border-violet-800/60',
    icon: <Target className="w-4 h-4 text-violet-400" />
  },
  goal_definition: {
    label: 'Goal Definition',
    colorClass: 'text-fuchsia-400 bg-fuchsia-950/60 border-fuchsia-800/60',
    icon: <BookOpen className="w-4 h-4 text-fuchsia-400" />
  },
  rating_scale: {
    label: 'Rating Scale',
    colorClass: 'text-yellow-400 bg-yellow-950/60 border-yellow-800/60',
    icon: <Star className="w-4 h-4 text-yellow-400" />
  },
  timer: {
    label: 'Timer',
    colorClass: 'text-orange-400 bg-orange-950/60 border-orange-800/60',
    icon: <Timer className="w-4 h-4 text-orange-400" />
  },
  todo: {
    label: 'Todo',
    colorClass: 'text-emerald-400 bg-emerald-950/60 border-emerald-800/60',
    icon: <ListTodo className="w-4 h-4 text-emerald-400" />
  }
};

function formatArchivedTimestamp(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return format(d, 'MMM d, yyyy · h:mm a');
  } catch {
    return iso;
  }
}

function stripHtmlTags(raw: string): string {
  return raw.replace(/<[^>]*>?/gm, ' ').replace(/\s+/g, ' ').trim();
}

function getPreviewFields(item: ArchivedItem): Array<{ label: string; value: string }> {
  const d = item.itemData || {};
  const skip = new Set(['id', 'ownerId', 'createdAt', 'updatedAt', 'richContent', 'richDescription', 'passwordHash', 'passwordSalt']);
  const rows: Array<{ label: string; value: string }> = [];

  for (const [key, val] of Object.entries(d)) {
    if (skip.has(key) || val === undefined || val === null || val === '') continue;
    let formatted = '';
    if (typeof val === 'string') {
      formatted = stripHtmlTags(val);
    } else if (typeof val === 'number' || typeof val === 'boolean') {
      formatted = String(val);
    } else if (Array.isArray(val)) {
      if (val.length === 0) continue;
      formatted = val.map(v => (typeof v === 'object' ? JSON.stringify(v) : String(v))).join(', ');
    } else if (typeof val === 'object') {
      formatted = JSON.stringify(val);
    }
    if (!formatted) continue;
    rows.push({
      label: key.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').trim(),
      value: formatted.length > 240 ? `${formatted.slice(0, 240)}...` : formatted
    });
    if (rows.length >= 10) break;
  }

  return rows;
}

export const ArchiveView: React.FC<ArchiveViewProps> = ({
  archiveItems,
  onRestoreItem,
  onPermanentDeleteItem,
  onEmptyArchive
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState<'all' | ArchiveEntityType>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [isEmptying, setIsEmptying] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const typeCounts = useMemo(() => {
    const counts = new Map<ArchiveEntityType, number>();
    for (const item of archiveItems) {
      counts.set(item.entityType, (counts.get(item.entityType) || 0) + 1);
    }
    return counts;
  }, [archiveItems]);

  const availableTypes = useMemo(() => {
    return Array.from(typeCounts.entries()).sort((a, b) => b[1] - a[1]);
  }, [typeCounts]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return archiveItems.filter(item => {
      if (selectedType !== 'all' && item.entityType !== selectedType) return false;
      if (!q) return true;
      const meta = ENTITY_META[item.entityType];
      return (
        item.title.toLowerCase().includes(q) ||
        (item.summary && item.summary.toLowerCase().includes(q)) ||
        meta.label.toLowerCase().includes(q) ||
        item.originalId.toLowerCase().includes(q)
      );
    });
  }, [archiveItems, selectedType, searchQuery]);

  const handleRestore = async (item: ArchivedItem) => {
    setBusyId(item.id);
    try {
      await onRestoreItem(item);
    } finally {
      setBusyId(null);
    }
  };

  const handlePermanentDelete = async (id: string) => {
    setBusyId(id);
    try {
      await onPermanentDeleteItem(id);
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmEmpty = async () => {
    setIsEmptying(true);
    try {
      const emptied = await onEmptyArchive();
      if (emptied !== false) {
        setSelectedType('all');
      }
    } finally {
      setIsEmptying(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto bg-slate-950 text-slate-100 p-4 sm:p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800/80 pb-5">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-rose-950/60 border border-rose-800/60 flex items-center justify-center shrink-0">
              <Archive className="w-5 h-5 text-rose-400" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-xl font-bold tracking-tight text-white">Archive</h1>
                <span className="text-xs font-mono px-2 py-0.5 rounded-md bg-slate-900 border border-slate-800 text-slate-300 tabular-nums">
                  {archiveItems.length} {archiveItems.length === 1 ? 'item' : 'items'}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1">
                Deleted items are safely staged here first. Restore any item back to its section or delete it permanently.
              </p>
            </div>
          </div>

          {archiveItems.length > 0 && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isEmptying}
                onClick={() => void handleConfirmEmpty()}
                className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-rose-950/50 hover:bg-rose-900/60 text-rose-300 border border-rose-800/60 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isEmptying ? 'Emptying...' : 'Empty Archive'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Search & Filter Controls */}
        {archiveItems.length > 0 && (
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search archived items by title, type, or details..."
                className="w-full pl-10 pr-4 py-2 text-xs bg-slate-900 border border-slate-800 rounded-xl text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <select
              value={selectedType}
              onChange={e => setSelectedType(e.target.value as 'all' | ArchiveEntityType)}
              aria-label="Filter archive by category"
              className="px-3 py-2 text-xs bg-slate-900 border border-slate-800 rounded-xl text-slate-200 focus:outline-none focus:border-indigo-500 sm:w-56"
            >
              <option value="all">All Categories ({archiveItems.length})</option>
              {availableTypes.map(([type, count]) => (
                <option key={type} value={type}>
                  {ENTITY_META[type].label} ({count})
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Archive List or Empty State */}
        {archiveItems.length === 0 ? (
          <div className="rounded-2xl border border-slate-800/80 bg-slate-900/40 p-10 sm:p-14 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center mx-auto">
              <Archive className="w-6 h-6 text-slate-500" />
            </div>
            <h2 className="text-base font-semibold text-slate-200">Archive is empty</h2>
            <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
              Whenever you delete an appointment, task, note, project, goal, contact, subscription, birthday, prompt, tag, or timer, it moves here first so nothing is lost accidentally.
            </p>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="rounded-2xl border border-slate-800/80 bg-slate-900/40 p-10 text-center space-y-2">
            <p className="text-sm font-medium text-slate-300">No archived items match your filter</p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedType('all');
              }}
              className="text-xs text-indigo-400 hover:text-indigo-300 font-medium cursor-pointer"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-800/80 rounded-2xl border border-slate-800/80 bg-slate-900/40 overflow-hidden">
            {filteredItems.map(item => {
              const meta = ENTITY_META[item.entityType] || ENTITY_META.event;
              const isBusy = busyId === item.id;
              const isExpanded = expandedId === item.id;
              const previewRows = isExpanded ? getPreviewFields(item) : [];

              return (
                <div key={item.id} className="p-4 sm:p-5 transition-colors hover:bg-slate-900/70">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center shrink-0 mt-0.5">
                        {meta.icon}
                      </div>

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border ${meta.colorClass}`}>
                            {meta.label}
                          </span>
                          <span className="text-[11px] text-slate-500 font-mono">
                            Archived {formatArchivedTimestamp(item.archivedAt)}
                          </span>
                        </div>

                        <h3 className="text-sm font-semibold text-white truncate">
                          {item.title}
                        </h3>

                        {item.summary && (
                          <p className="text-xs text-slate-400 line-clamp-2">
                            {item.summary}
                          </p>
                        )}

                        {item.entityType === 'project' &&
                          ((item.relatedChunks && item.relatedChunks.length > 0) ||
                            (item.relatedTasks && item.relatedTasks.length > 0)) && (
                          <p className="text-[11px] text-indigo-300/90 font-mono tabular-nums">
                            Includes {item.relatedChunks?.length || 0} work {(item.relatedChunks?.length || 0) === 1 ? 'chunk' : 'chunks'} and {item.relatedTasks?.length || 0} project {(item.relatedTasks?.length || 0) === 1 ? 'task' : 'tasks'} (restored automatically with project)
                          </p>
                        )}
                        {item.entityType === 'work_chunk' && item.relatedTasks && item.relatedTasks.length > 0 && (
                          <p className="text-[11px] text-cyan-300/90 font-mono tabular-nums">
                            Includes {item.relatedTasks.length} archived {item.relatedTasks.length === 1 ? 'task' : 'tasks'} (restored automatically with work chunk)
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0 sm:ml-4">
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : item.id)}
                        className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-slate-950 hover:bg-slate-800 text-slate-400 hover:text-slate-200 border border-slate-800 transition-colors cursor-pointer"
                        title="Inspect stored details"
                      >
                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        <span>Details</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRestore(item)}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-950/60 hover:bg-emerald-900/70 text-emerald-300 border border-emerald-800/60 transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{isBusy ? 'Working...' : 'Restore'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handlePermanentDelete(item.id)}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-rose-950/40 hover:bg-rose-950/80 text-rose-300 border border-rose-900/60 transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete Permanently</span>
                      </button>
                    </div>
                  </div>

                  {/* Expanded Inspection Details */}
                  {isExpanded && (
                    <div className="mt-3 pt-3 border-t border-slate-800/70 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs">
                      {previewRows.map(row => (
                        <div key={row.label} className="flex items-baseline gap-2 min-w-0">
                          <span className="text-[11px] font-medium text-slate-500 capitalize shrink-0">
                            {row.label}:
                          </span>
                          <span className="text-slate-300 truncate" title={row.value}>
                            {row.value}
                          </span>
                        </div>
                      ))}
                      {previewRows.length === 0 && (
                        <span className="text-slate-500 text-xs">No additional metadata recorded.</span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
