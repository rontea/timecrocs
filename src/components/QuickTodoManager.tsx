import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Calendar,
  Check,
  CheckCircle2,
  Circle,
  ListTodo,
  Pin,
  Plus,
  Trash2,
  X
} from 'lucide-react';
import { TodoItem, TodoPriority } from '../types/index.js';
import { playSound } from '../utils/sound.js';

export interface QuickTodoTriggerProps {
  todos: TodoItem[];
  onSaveTodo: (todo: Partial<TodoItem>) => Promise<TodoItem | void>;
  onToggleTodoComplete: (todo: TodoItem) => Promise<void> | void;
  onDeleteTodo: (id: string) => Promise<boolean | void> | void;
  onOpenTodosPage: (todoId?: string) => void;
  compact?: boolean;
}

function getLocalIsoDate(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const PRIORITY_TEXT_CLASS: Record<TodoPriority, string> = {
  low: 'text-slate-400',
  medium: 'text-sky-400',
  high: 'text-amber-400',
  urgent: 'text-rose-400 font-semibold'
};

const PRIORITY_LABEL: Record<TodoPriority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent'
};

export const QuickTodoTriggerButton: React.FC<QuickTodoTriggerProps> = ({
  todos,
  onSaveTodo,
  onToggleTodoComplete,
  onDeleteTodo,
  onOpenTodosPage,
  compact = false
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [titleInput, setTitleInput] = useState('');
  const [priority, setPriority] = useState<TodoPriority>('medium');
  const [dueDate, setDueDate] = useState('');
  const [filterMode, setFilterMode] = useState<'active' | 'quick' | 'done'>('active');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const openTodos = useMemo(() => todos.filter(t => !t.completed), [todos]);
  const quickOpenCount = useMemo(
    () => openTodos.filter(t => t.todoType === 'quick').length,
    [openTodos]
  );
  const doneCount = useMemo(() => todos.filter(t => t.completed).length, [todos]);

  useEffect(() => {
    if (!isOpen) return;

    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 30);

    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const visibleTodos = useMemo(() => {
    const filtered = todos.filter(t => {
      if (filterMode === 'done') return t.completed;
      if (filterMode === 'quick') return !t.completed && t.todoType === 'quick';
      return !t.completed;
    });

    const priorityRank: Record<TodoPriority, number> = {
      urgent: 0,
      high: 1,
      medium: 2,
      low: 3
    };

    return [...filtered].sort((a, b) => {
      if (a.pinned !== b.pinned) return Number(b.pinned) - Number(a.pinned);
      if (!a.completed && !b.completed) {
        if (a.todoType !== b.todoType) return a.todoType === 'quick' ? -1 : 1;
        const priDiff = priorityRank[a.priority] - priorityRank[b.priority];
        if (priDiff !== 0) return priDiff;
      }
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  }, [todos, filterMode]);

  const handleAddQuickTodo = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanTitle = titleInput.trim();
    if (!cleanTitle || isSubmitting) return;

    setIsSubmitting(true);
    try {
      const nowIso = new Date().toISOString();
      const newTodo: Partial<TodoItem> = {
        id: `todo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: cleanTitle.slice(0, 300),
        todoType: 'quick',
        completed: false,
        priority,
        dueDate: dueDate || undefined,
        pinned: false,
        tags: [],
        subtasks: [],
        createdAt: nowIso,
        updatedAt: nowIso
      };
      await onSaveTodo(newTodo);
      setTitleInput('');
      setDueDate('');
      setPriority('medium');
      if (filterMode === 'done') setFilterMode('active');
      playSound('subtle_click');
      inputRef.current?.focus();
    } finally {
      setIsSubmitting(false);
    }
  };

  const todayIso = getLocalIsoDate(0);
  const tomorrowIso = getLocalIsoDate(1);
  const openCount = openTodos.length;

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setIsOpen(prev => !prev)}
        aria-label="Quick Todo"
        aria-expanded={isOpen}
        title={
          openCount > 0
            ? `Quick Todo (${openCount} open todo${openCount === 1 ? '' : 's'})`
            : 'Quick Todo'
        }
        className={`relative inline-flex items-center justify-center gap-1 rounded-lg border transition-colors cursor-pointer shrink-0 ${
          compact ? 'p-1.5' : 'px-2.5 py-2'
        } ${
          isOpen
            ? 'bg-emerald-600 text-white border-emerald-500 shadow-sm shadow-emerald-600/30'
            : openCount > 0
            ? 'bg-emerald-950/60 text-emerald-300 border-emerald-700/70 hover:bg-emerald-900/70 hover:text-emerald-100'
            : 'bg-slate-900 text-emerald-300 border-slate-800 hover:text-emerald-200 hover:bg-slate-800 hover:border-slate-700'
        }`}
      >
        <ListTodo className="w-3.5 h-3.5 shrink-0" />
        {!compact && (
          <span className="hidden xl:inline text-xs font-medium whitespace-nowrap">
            Quick Todo
          </span>
        )}
        <Plus className="w-3 h-3 opacity-80 hidden sm:inline shrink-0" />
        {openCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-bold font-mono tabular-nums flex items-center justify-center shadow-sm ring-2 ring-slate-950">
            {openCount > 99 ? '99+' : openCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label="Quick Todo Panel"
          className="fixed inset-x-3 top-14 sm:inset-x-auto sm:top-full sm:absolute sm:right-0 sm:mt-2 sm:w-[410px] max-h-[78vh] flex flex-col bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl shadow-black/70 overflow-hidden z-50 text-slate-100"
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-slate-800 bg-slate-950/80 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <ListTodo className="w-4 h-4 text-emerald-400 shrink-0" />
              <h3 className="text-xs font-bold text-white tracking-tight truncate">
                Quick Todo
              </h3>
              <span className="text-[11px] font-mono text-slate-400 tabular-nums shrink-0">
                {openCount} open · {doneCount} done
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  onOpenTodosPage();
                }}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-medium text-emerald-300 hover:text-emerald-200 transition-colors cursor-pointer"
                title="Open Long Todos workspace"
              >
                <span>Long View</span>
                <ArrowUpRight className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close Quick Todo"
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Quick Add Composer */}
          <form
            onSubmit={e => void handleAddQuickTodo(e)}
            className="p-3 border-b border-slate-800 bg-slate-950/40 space-y-2 shrink-0"
          >
            <div className="flex items-center gap-2">
              <input
                ref={inputRef}
                type="text"
                value={titleInput}
                onChange={e => setTitleInput(e.target.value)}
                maxLength={300}
                placeholder="Add a quick todo and press Enter..."
                className="flex-1 min-w-0 px-3 py-2 text-xs bg-slate-950 border border-slate-800 focus:border-emerald-500/80 rounded-xl text-white placeholder:text-slate-500 outline-none transition-colors"
              />
              <button
                type="submit"
                disabled={!titleInput.trim() || isSubmitting}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-semibold transition-colors shrink-0 cursor-pointer disabled:cursor-not-allowed"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1">
                {(['low', 'medium', 'high', 'urgent'] as TodoPriority[]).map(level => (
                  <button
                    key={level}
                    type="button"
                    onClick={() => setPriority(level)}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                      priority === level
                        ? 'bg-slate-800 text-white border-emerald-500/60'
                        : 'bg-slate-950/60 text-slate-400 border-slate-800 hover:text-slate-200'
                    }`}
                  >
                    {PRIORITY_LABEL[level]}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setDueDate(prev => (prev === todayIso ? '' : todayIso))}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                    dueDate === todayIso
                      ? 'bg-emerald-950/70 text-emerald-300 border-emerald-700/70'
                      : 'bg-slate-950/60 text-slate-400 border-slate-800 hover:text-slate-200'
                  }`}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => setDueDate(prev => (prev === tomorrowIso ? '' : tomorrowIso))}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                    dueDate === tomorrowIso
                      ? 'bg-emerald-950/70 text-emerald-300 border-emerald-700/70'
                      : 'bg-slate-950/60 text-slate-400 border-slate-800 hover:text-slate-200'
                  }`}
                >
                  Tomorrow
                </button>
                <label
                  title="Pick due date"
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-950/60 border border-slate-800 text-[11px] text-slate-400 hover:text-slate-200 cursor-pointer"
                >
                  <Calendar className="w-3 h-3" />
                  <input
                    type="date"
                    value={dueDate}
                    onChange={e => setDueDate(e.target.value)}
                    className="bg-transparent text-[11px] text-slate-200 outline-none w-[98px] cursor-pointer"
                  />
                </label>
              </div>
            </div>
          </form>

          {/* Filter Switcher */}
          <div className="px-3 py-2 border-b border-slate-800/80 bg-slate-950/30 flex items-center justify-between gap-2 shrink-0">
            <div className="inline-flex items-center rounded-lg bg-slate-950 border border-slate-800 p-0.5">
              <button
                type="button"
                onClick={() => setFilterMode('active')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer tabular-nums ${
                  filterMode === 'active'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                All Open ({openCount})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('quick')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer tabular-nums ${
                  filterMode === 'quick'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Quick Only ({quickOpenCount})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('done')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer tabular-nums ${
                  filterMode === 'done'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Done ({doneCount})
              </button>
            </div>
          </div>

          {/* Todo List */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-800/70">
            {visibleTodos.length === 0 ? (
              <div className="px-6 py-10 text-center space-y-2">
                <div className="w-10 h-10 rounded-xl bg-slate-800/80 border border-slate-700/60 text-emerald-400 flex items-center justify-center mx-auto">
                  {filterMode === 'done' ? (
                    <CheckCircle2 className="w-5 h-5" />
                  ) : (
                    <ListTodo className="w-5 h-5" />
                  )}
                </div>
                <p className="text-xs font-semibold text-slate-200">
                  {filterMode === 'done'
                    ? 'No completed todos yet'
                    : filterMode === 'quick'
                    ? 'No open quick todos'
                    : 'All caught up on todos'}
                </p>
                <p className="text-[11px] text-slate-400">
                  {filterMode === 'done'
                    ? 'Checked-off items will appear here.'
                    : 'Type above for a quick todo, or open Long View for multi-step plans.'}
                </p>
              </div>
            ) : (
              visibleTodos.map(todo => {
                const subDone = todo.subtasks.filter(s => s.completed).length;
                const subTotal = todo.subtasks.length;

                return (
                  <div
                    key={todo.id}
                    className="group px-3.5 py-2.5 hover:bg-slate-800/50 transition-colors flex items-start gap-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => void onToggleTodoComplete(todo)}
                      title={todo.completed ? 'Mark as active' : 'Mark as completed'}
                      aria-label={todo.completed ? `Reopen ${todo.title}` : `Complete ${todo.title}`}
                      className="mt-0.5 text-slate-400 hover:text-emerald-400 transition-colors shrink-0 cursor-pointer"
                    >
                      {todo.completed ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <Circle className="w-4 h-4" />
                      )}
                    </button>

                    <div className="min-w-0 flex-1 space-y-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setIsOpen(false);
                          onOpenTodosPage(todo.id);
                        }}
                        title="Open in Long Todos workspace"
                        className={`text-left text-xs font-medium leading-snug w-full break-words cursor-pointer hover:text-emerald-300 transition-colors ${
                          todo.completed ? 'line-through text-slate-500' : 'text-slate-100'
                        }`}
                      >
                        {todo.title}
                      </button>

                      <div className="text-[11px] text-slate-400 flex items-center gap-1.5 flex-wrap tabular-nums">
                        {todo.pinned && (
                          <>
                            <span className="text-amber-400 font-medium">Pinned</span>
                            <span>·</span>
                          </>
                        )}
                        <span>{todo.todoType === 'long' ? 'Long' : 'Quick'}</span>
                        <span>·</span>
                        <span className={PRIORITY_TEXT_CLASS[todo.priority]}>
                          {PRIORITY_LABEL[todo.priority]}
                        </span>
                        {todo.dueDate && (
                          <>
                            <span>·</span>
                            <span>
                              Due {todo.dueDate}
                              {todo.dueTime ? ` ${todo.dueTime}` : ''}
                            </span>
                          </>
                        )}
                        {subTotal > 0 && (
                          <>
                            <span>·</span>
                            <span>
                              {subDone}/{subTotal} steps
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onClick={() =>
                          void onSaveTodo({
                            ...todo,
                            pinned: !todo.pinned,
                            updatedAt: new Date().toISOString()
                          })
                        }
                        title={todo.pinned ? 'Unpin todo' : 'Pin to top'}
                        className={`p-1 rounded-md hover:bg-slate-700/80 transition-colors cursor-pointer ${
                          todo.pinned ? 'text-amber-400' : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <Pin className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsOpen(false);
                          onOpenTodosPage(todo.id);
                        }}
                        title="Edit details & steps in Long Todos"
                        className="p-1 rounded-md text-slate-400 hover:text-emerald-300 hover:bg-slate-700/80 transition-colors cursor-pointer"
                      >
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteTodo(todo.id)}
                        title="Delete todo"
                        className="p-1 rounded-md text-slate-400 hover:text-rose-400 hover:bg-slate-700/80 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer */}
          <div className="px-4 py-2.5 border-t border-slate-800 bg-slate-950/80 flex items-center justify-between gap-2 shrink-0">
            <span className="text-[11px] text-slate-400 flex items-center gap-1.5">
              <Check className="w-3 h-3 text-emerald-400" />
              <span>Syncs with Long Todos on left sidebar</span>
            </span>
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                onOpenTodosPage();
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-[11px] font-semibold text-emerald-300 transition-colors cursor-pointer"
            >
              <span>Open Long Todos</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
