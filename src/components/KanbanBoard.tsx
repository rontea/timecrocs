import React, { useState } from 'react';
import {
  Plus,
  Clock,
  ArrowRight,
  Trash2,
  Search,
  GripVertical
} from 'lucide-react';
import { CalendarEvent, TaskItem, CustomTag, EventStatus } from '../types/index.js';
import { format } from 'date-fns';

interface KanbanBoardProps {
  events: CalendarEvent[];
  tasks: TaskItem[];
  tags: CustomTag[];
  onUpdateEventStatus: (eventId: string, newStatus: EventStatus) => void;
  onUpdateTaskStatus: (taskId: string, newStatus: EventStatus) => void;
  onDeleteEvent: (eventId: string) => void;
  onDeleteTask: (taskId: string) => void;
  onSelectEvent: (event: CalendarEvent) => void;
  onOpenNewEvent: () => void;
}

interface DragPayload {
  id: string;
  type: 'event' | 'task';
  status: EventStatus;
}

export const KanbanBoard: React.FC<KanbanBoardProps> = ({
  events,
  tasks,
  tags,
  onUpdateEventStatus,
  onUpdateTaskStatus,
  onDeleteEvent,
  onDeleteTask,
  onSelectEvent,
  onOpenNewEvent
}) => {
  const [filterTag, setFilterTag] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [draggingItem, setDraggingItem] = useState<DragPayload | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<EventStatus | null>(null);

  const columns: { id: EventStatus; title: string; color: string; badgeColor: string }[] = [
    { id: 'todo', title: 'Backlog / Inbox', color: 'border-slate-800', badgeColor: 'bg-slate-800 text-slate-300' },
    { id: 'scheduled', title: 'Scheduled Events', color: 'border-indigo-900/60', badgeColor: 'bg-indigo-950 text-indigo-300' },
    { id: 'in_progress', title: 'In Progress', color: 'border-amber-900/60', badgeColor: 'bg-amber-950 text-amber-300' },
    { id: 'completed', title: 'Completed', color: 'border-emerald-900/60', badgeColor: 'bg-emerald-950 text-emerald-300' }
  ];

  // Combine tasks & events for Kanban representation
  const allItems = [
    ...events.map(e => ({
      id: e.id,
      title: e.title,
      type: 'event' as const,
      status: e.status,
      date: e.startTime,
      tagIds: e.tagIds || [],
      raw: e
    })),
    ...tasks.map(t => ({
      id: t.id,
      title: t.title,
      type: 'task' as const,
      status: t.status,
      date: t.dueDate,
      tagIds: t.tagId ? [t.tagId] : [],
      priority: t.priority,
      raw: t
    }))
  ].filter(item => {
    if (filterTag !== 'all' && !item.tagIds.includes(filterTag)) return false;
    if (searchQuery && !item.title.toLowerCase().includes(searchQuery.toLowerCase())) return false;
    return true;
  });

  const handleCardDragStart = (e: React.DragEvent<HTMLDivElement>, payload: DragPayload) => {
    setDraggingItem(payload);
    e.dataTransfer.effectAllowed = 'move';
    try {
      e.dataTransfer.setData('application/json', JSON.stringify(payload));
      e.dataTransfer.setData('text/plain', `${payload.type}:${payload.id}`);
    } catch {
      // Fallback relies on draggingItem state
    }
  };

  const handleCardDragEnd = () => {
    setDraggingItem(null);
    setDragOverColumn(null);
  };

  const handleColumnDragOver = (e: React.DragEvent<HTMLDivElement>, colId: EventStatus) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverColumn !== colId) {
      setDragOverColumn(colId);
    }
  };

  const handleColumnDragLeave = (e: React.DragEvent<HTMLDivElement>, colId: EventStatus) => {
    const related = e.relatedTarget as Node | null;
    if (!related || !e.currentTarget.contains(related)) {
      if (dragOverColumn === colId) {
        setDragOverColumn(null);
      }
    }
  };

  const handleColumnDrop = (e: React.DragEvent<HTMLDivElement>, targetStatus: EventStatus) => {
    e.preventDefault();
    let payload: DragPayload | null = draggingItem;

    try {
      const rawJson = e.dataTransfer.getData('application/json');
      if (rawJson) {
        const parsed = JSON.parse(rawJson) as DragPayload;
        if (parsed && parsed.id && (parsed.type === 'event' || parsed.type === 'task')) {
          payload = parsed;
        }
      }
    } catch {
      // Use React state fallback
    }

    setDraggingItem(null);
    setDragOverColumn(null);

    if (!payload || payload.status === targetStatus) return;

    if (payload.type === 'event') {
      onUpdateEventStatus(payload.id, targetStatus);
    } else {
      onUpdateTaskStatus(payload.id, targetStatus);
    }
  };

  return (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100 overflow-hidden">
      {/* Kanban Header & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3 bg-slate-900/60 border-b border-slate-800 shrink-0">
        <div className="flex items-center gap-3">
          <h2 className="text-base sm:text-lg font-bold tracking-tight text-white">
            Kanban Task &amp; Event Board
          </h2>
          <span className="text-xs text-slate-400 bg-slate-900 border border-slate-800 px-2 py-0.5 rounded font-mono tabular-nums">
            {allItems.length} items
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Search Input */}
          <div className="relative min-w-[160px] sm:min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Filter board..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1 text-xs bg-slate-900 border border-slate-800 rounded-lg text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>

          {/* Tag Filter */}
          <select
            value={filterTag}
            onChange={(e) => setFilterTag(e.target.value)}
            className="px-2.5 py-1 text-xs bg-slate-900 border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-indigo-500 cursor-pointer"
          >
            <option value="all">All Tags</option>
            {tags.map(t => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>

          <button
            onClick={onOpenNewEvent}
            className="flex items-center gap-1.5 px-3 py-1 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition-colors whitespace-nowrap shadow-sm shadow-indigo-600/30 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Event</span>
          </button>
        </div>
      </div>

      {/* Kanban Columns Grid / Horizontal Scroll Area */}
      <div className="flex-1 p-4 sm:p-6 overflow-x-auto overflow-y-hidden">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 h-full min-w-[300px] md:min-w-[850px] lg:min-w-0">
          {columns.map(col => {
            const colItems = allItems.filter(i => i.status === col.id);
            const isDropTarget =
              dragOverColumn === col.id && draggingItem !== null && draggingItem.status !== col.id;

            return (
              <div
                key={col.id}
                onDragOver={(e) => handleColumnDragOver(e, col.id)}
                onDragLeave={(e) => handleColumnDragLeave(e, col.id)}
                onDrop={(e) => handleColumnDrop(e, col.id)}
                className={`flex flex-col rounded-xl border p-3.5 h-full overflow-hidden transition-colors ${
                  isDropTarget
                    ? 'bg-indigo-950/25 border-indigo-500 ring-2 ring-indigo-500/40'
                    : `bg-slate-900/40 ${col.color}`
                }`}
              >
                {/* Column Header */}
                <div className="flex items-center justify-between pb-3 border-b border-slate-800/80 mb-3 shrink-0">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 font-mono">
                    {col.title}
                  </h3>
                  <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-semibold tabular-nums ${col.badgeColor}`}>
                    {colItems.length}
                  </span>
                </div>

                {/* Card Container */}
                <div className="flex-1 overflow-y-auto space-y-2.5 pr-1 scrollbar-thin">
                  {colItems.length === 0 ? (
                    <div
                      className={`p-6 text-center text-xs border border-dashed rounded-lg transition-colors ${
                        isDropTarget
                          ? 'border-indigo-400 text-indigo-300 bg-indigo-950/30'
                          : 'border-slate-800/60 text-slate-600'
                      }`}
                    >
                      {isDropTarget ? `Drop here to move to ${col.title}` : 'No items in this status'}
                    </div>
                  ) : (
                    <>
                      {colItems.map(item => {
                        const itemTags = tags.filter(t => item.tagIds.includes(t.id));
                        const isBeingDragged =
                          draggingItem?.id === item.id && draggingItem?.type === item.type;

                        return (
                          <div
                            key={`${item.type}-${item.id}`}
                            draggable
                            onDragStart={(e) =>
                              handleCardDragStart(e, {
                                id: item.id,
                                type: item.type,
                                status: item.status
                              })
                            }
                            onDragEnd={handleCardDragEnd}
                            onClick={() => {
                              if (draggingItem) return;
                              if (item.type === 'event') onSelectEvent(item.raw as CalendarEvent);
                            }}
                            className={`p-3 rounded-lg bg-slate-900 border transition-all shadow-sm space-y-2 group cursor-grab active:cursor-grabbing select-none ${
                              isBeingDragged
                                ? 'opacity-45 border-indigo-500/70 scale-[0.98]'
                                : 'border-slate-800 hover:border-slate-700'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-start gap-1.5 min-w-0">
                                <GripVertical className="w-3.5 h-3.5 text-slate-600 group-hover:text-slate-400 shrink-0 mt-0.5" />
                                <h4
                                  className={`text-xs font-semibold text-slate-100 group-hover:text-indigo-300 transition-colors ${
                                    item.status === 'completed' ? 'line-through text-slate-500' : ''
                                  }`}
                                >
                                  {item.title}
                                </h4>
                              </div>
                              <span
                                className={`text-[9px] uppercase tracking-wider px-1.5 py-0.2 rounded font-mono shrink-0 ${
                                  item.type === 'event'
                                    ? 'bg-indigo-950/80 text-indigo-300 border border-indigo-800/60'
                                    : 'bg-slate-800 text-slate-400'
                                }`}
                              >
                                {item.type}
                              </span>
                            </div>

                            {item.date && (
                              <div className="flex items-center gap-1.5 text-[10px] text-slate-400 font-mono tabular-nums pl-5">
                                <Clock className="w-3 h-3 text-slate-500" />
                                <span>{format(new Date(item.date), 'MMM d, HH:mm')}</span>
                              </div>
                            )}

                            <div className="flex items-center justify-between pt-1 border-t border-slate-800/60 gap-1">
                              <div className="flex items-center gap-1 flex-wrap">
                                {itemTags.map(t => (
                                  <span
                                    key={t.id}
                                    className="text-[9px] px-1.5 py-0.2 rounded font-medium"
                                    style={{ backgroundColor: `${t.color}20`, color: t.color }}
                                  >
                                    {t.name}
                                  </span>
                                ))}
                              </div>

                              {/* Quick Status Advance & Delete Button */}
                              <div className="flex items-center gap-1 opacity-70 group-hover:opacity-100 transition-opacity shrink-0">
                                {item.status !== 'completed' && (
                                  <button
                                    type="button"
                                    title="Advance to next status column"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      const nextStatus: Record<EventStatus, EventStatus> = {
                                        todo: 'scheduled',
                                        scheduled: 'in_progress',
                                        in_progress: 'completed',
                                        completed: 'completed',
                                        archived: 'todo'
                                      };
                                      if (item.type === 'event') {
                                        onUpdateEventStatus(item.id, nextStatus[item.status]);
                                      } else {
                                        onUpdateTaskStatus(item.id, nextStatus[item.status]);
                                      }
                                    }}
                                    className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-indigo-400 transition-colors cursor-pointer"
                                  >
                                    <ArrowRight className="w-3 h-3" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  title="Delete item"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (item.type === 'event') onDeleteEvent(item.id);
                                    else onDeleteTask(item.id);
                                  }}
                                  className="p-1 rounded bg-slate-800 hover:bg-red-950 text-slate-500 hover:text-red-400 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}

                      {isDropTarget && (
                        <div className="p-3 text-center text-[11px] font-medium text-indigo-300 border border-dashed border-indigo-400/70 rounded-lg bg-indigo-950/30">
                          Drop here to move to {col.title}
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
