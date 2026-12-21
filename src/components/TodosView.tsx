import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  FileText,
  ListTodo,
  Pin,
  Plus,
  Search,
  Tag,
  Trash2,
  X,
  Zap
} from 'lucide-react';
import { TodoItem, TodoKind, TodoPriority, TodoSubtaskItem } from '../types/index.js';
import { playSound } from '../utils/sound.js';

interface TodosViewProps {
  todos: TodoItem[];
  requestedSelectTodo?: { todoId: string; nonce: number } | null;
  onSaveTodo: (todo: Partial<TodoItem>) => Promise<TodoItem | void>;
  onToggleTodoComplete: (todo: TodoItem) => Promise<void> | void;
  onDeleteTodo: (id: string) => Promise<boolean | void> | void;
}

type TodoFilterTab = 'all' | 'active' | 'long' | 'quick' | 'done';

const PRIORITY_LABEL: Record<TodoPriority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent'
};

const PRIORITY_TEXT_CLASS: Record<TodoPriority, string> = {
  low: 'text-slate-400',
  medium: 'text-sky-400',
  high: 'text-amber-400',
  urgent: 'text-rose-400 font-semibold'
};

const PRIORITY_RANK: Record<TodoPriority, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3
};

function makeSubtaskId(): string {
  return `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function buildSnapshotKey(fields: {
  title: string;
  details: string;
  todoType: TodoKind;
  priority: TodoPriority;
  dueDate: string;
  dueTime: string;
  pinned: boolean;
  tags: string[];
  subtasks: TodoSubtaskItem[];
}): string {
  return JSON.stringify({
    title: fields.title.trim(),
    details: fields.details,
    todoType: fields.todoType,
    priority: fields.priority,
    dueDate: fields.dueDate || '',
    dueTime: fields.dueTime || '',
    pinned: Boolean(fields.pinned),
    tags: fields.tags,
    subtasks: fields.subtasks
  });
}

export const TodosView: React.FC<TodosViewProps> = ({
  todos,
  requestedSelectTodo,
  onSaveTodo,
  onToggleTodoComplete,
  onDeleteTodo
}) => {
  const [filterTab, setFilterTab] = useState<TodoFilterTab>('active');
  const [priorityFilter, setPriorityFilter] = useState<TodoPriority | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTodoId, setSelectedTodoId] = useState<string | null>(null);
  const [mobileShowDetail, setMobileShowDetail] = useState(false);

  // Quick/Long inline creator in left pane
  const [newTitle, setNewTitle] = useState('');
  const [newKind, setNewKind] = useState<TodoKind>('long');
  const [isCreating, setIsCreating] = useState(false);

  // Editor draft state for selected todo
  const [draftTitle, setDraftTitle] = useState('');
  const [draftDetails, setDraftDetails] = useState('');
  const [draftTodoType, setDraftTodoType] = useState<TodoKind>('long');
  const [draftPriority, setDraftPriority] = useState<TodoPriority>('medium');
  const [draftDueDate, setDraftDueDate] = useState('');
  const [draftDueTime, setDraftDueTime] = useState('');
  const [draftPinned, setDraftPinned] = useState(false);
  const [draftTags, setDraftTags] = useState<string[]>([]);
  const [draftSubtasks, setDraftSubtasks] = useState<TodoSubtaskItem[]>([]);
  const [newTagInput, setNewTagInput] = useState('');
  const [newSubtaskInput, setNewSubtaskInput] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  const hydratedTodoIdRef = useRef<string | null>(null);
  const lastSavedKeyRef = useRef<string>('');
  const debounceTimerRef = useRef<number | null>(null);
  const titleInputRef = useRef<HTMLTextAreaElement>(null);

  const counts = useMemo(() => {
    let open = 0;
    let done = 0;
    let longOpen = 0;
    let quickOpen = 0;
    for (const t of todos) {
      if (t.completed) {
        done++;
      } else {
        open++;
        if (t.todoType === 'long') longOpen++;
        else quickOpen++;
      }
    }
    return { total: todos.length, open, done, longOpen, quickOpen };
  }, [todos]);

  const filteredTodos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = todos.filter(t => {
      if (filterTab === 'active' && t.completed) return false;
      if (filterTab === 'done' && !t.completed) return false;
      if (filterTab === 'long' && (t.todoType !== 'long' || t.completed)) return false;
      if (filterTab === 'quick' && (t.todoType !== 'quick' || t.completed)) return false;
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
      if (q) {
        const hay = [
          t.title,
          t.details || '',
          ...t.tags,
          ...t.subtasks.map(s => s.title)
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (a.completed !== b.completed) return Number(a.completed) - Number(b.completed);
      if (a.pinned !== b.pinned) return Number(b.pinned) - Number(a.pinned);
      const priDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      if (priDiff !== 0) return priDiff;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  }, [todos, filterTab, priorityFilter, searchQuery]);

  // Honor navigation request from Quick Todo popover
  useEffect(() => {
    if (!requestedSelectTodo?.todoId) return;
    const match = todos.find(t => t.id === requestedSelectTodo.todoId);
    if (match) {
      if (match.completed) setFilterTab('done');
      else setFilterTab('active');
      setSelectedTodoId(match.id);
      setMobileShowDetail(true);
    }
  }, [requestedSelectTodo, todos]);

  // Keep a valid selection when list changes
  useEffect(() => {
    if (selectedTodoId && todos.some(t => t.id === selectedTodoId)) return;
    if (filteredTodos.length > 0) {
      setSelectedTodoId(filteredTodos[0].id);
    } else if (todos.length > 0) {
      setSelectedTodoId(todos[0].id);
    } else {
      setSelectedTodoId(null);
    }
  }, [selectedTodoId, filteredTodos, todos]);

  const selectedTodo = useMemo(
    () => (selectedTodoId ? todos.find(t => t.id === selectedTodoId) || null : null),
    [todos, selectedTodoId]
  );

  // Sync editor draft when selected todo changes or remote update arrives while clean
  useEffect(() => {
    if (!selectedTodo) {
      hydratedTodoIdRef.current = null;
      lastSavedKeyRef.current = '';
      return;
    }

    const incomingSnapshotKey = buildSnapshotKey({
      title: selectedTodo.title,
      details: selectedTodo.details || '',
      todoType: selectedTodo.todoType,
      priority: selectedTodo.priority,
      dueDate: selectedTodo.dueDate || '',
      dueTime: selectedTodo.dueTime || '',
      pinned: selectedTodo.pinned,
      tags: selectedTodo.tags,
      subtasks: selectedTodo.subtasks
    });

    const currentDraftKey = buildSnapshotKey({
      title: draftTitle,
      details: draftDetails,
      todoType: draftTodoType,
      priority: draftPriority,
      dueDate: draftDueDate,
      dueTime: draftDueTime,
      pinned: draftPinned,
      tags: draftTags,
      subtasks: draftSubtasks
    });

    const isSwitchedTodo = hydratedTodoIdRef.current !== selectedTodo.id;
    const isClean = currentDraftKey === lastSavedKeyRef.current;

    if (isSwitchedTodo || isClean) {
      if (debounceTimerRef.current) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      hydratedTodoIdRef.current = selectedTodo.id;
      setDraftTitle(selectedTodo.title);
      setDraftDetails(selectedTodo.details || '');
      setDraftTodoType(selectedTodo.todoType);
      setDraftPriority(selectedTodo.priority);
      setDraftDueDate(selectedTodo.dueDate || '');
      setDraftDueTime(selectedTodo.dueTime || '');
      setDraftPinned(selectedTodo.pinned);
      setDraftTags(selectedTodo.tags);
      setDraftSubtasks(selectedTodo.subtasks);
      setNewTagInput('');
      setNewSubtaskInput('');
      lastSavedKeyRef.current = incomingSnapshotKey;
    }
  }, [selectedTodo]);

  const persistDraft = useCallback(
    async (
      baseTodo: TodoItem,
      overrides?: Partial<{
        title: string;
        details: string;
        todoType: TodoKind;
        priority: TodoPriority;
        dueDate: string;
        dueTime: string;
        pinned: boolean;
        tags: string[];
        subtasks: TodoSubtaskItem[];
      }>
    ) => {
      const nextFields = {
        title: overrides?.title ?? draftTitle,
        details: overrides?.details ?? draftDetails,
        todoType: overrides?.todoType ?? draftTodoType,
        priority: overrides?.priority ?? draftPriority,
        dueDate: overrides?.dueDate ?? draftDueDate,
        dueTime: overrides?.dueTime ?? draftDueTime,
        pinned: overrides?.pinned ?? draftPinned,
        tags: overrides?.tags ?? draftTags,
        subtasks: overrides?.subtasks ?? draftSubtasks
      };

      const cleanTitle = nextFields.title.trim() || baseTodo.title || 'Untitled Todo';
      const normalizedFields = { ...nextFields, title: cleanTitle };
      const nextKey = buildSnapshotKey(normalizedFields);
      if (nextKey === lastSavedKeyRef.current) return;

      setIsSaving(true);
      try {
        await onSaveTodo({
          ...baseTodo,
          title: cleanTitle.slice(0, 300),
          details: nextFields.details.slice(0, 50000) || undefined,
          todoType: nextFields.todoType,
          priority: nextFields.priority,
          dueDate: nextFields.dueDate || undefined,
          dueTime: nextFields.dueTime || undefined,
          pinned: nextFields.pinned,
          tags: nextFields.tags.slice(0, 30),
          subtasks: nextFields.subtasks.slice(0, 100),
          updatedAt: new Date().toISOString()
        });
        lastSavedKeyRef.current = nextKey;
        setLastSavedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      } finally {
        setIsSaving(false);
      }
    },
    [
      draftTitle,
      draftDetails,
      draftTodoType,
      draftPriority,
      draftDueDate,
      draftDueTime,
      draftPinned,
      draftTags,
      draftSubtasks,
      onSaveTodo
    ]
  );

  // Debounced auto-save for text typing (>= 1200ms, skips no-op writes)
  const currentDraftKey = useMemo(
    () =>
      buildSnapshotKey({
        title: draftTitle,
        details: draftDetails,
        todoType: draftTodoType,
        priority: draftPriority,
        dueDate: draftDueDate,
        dueTime: draftDueTime,
        pinned: draftPinned,
        tags: draftTags,
        subtasks: draftSubtasks
      }),
    [
      draftTitle,
      draftDetails,
      draftTodoType,
      draftPriority,
      draftDueDate,
      draftDueTime,
      draftPinned,
      draftTags,
      draftSubtasks
    ]
  );

  const isDirty = Boolean(selectedTodo && currentDraftKey !== lastSavedKeyRef.current);

  useEffect(() => {
    if (!selectedTodo || !isDirty) return;
    if (debounceTimerRef.current) {
      window.clearTimeout(debounceTimerRef.current);
    }
    const targetTodo = selectedTodo;
    debounceTimerRef.current = window.setTimeout(() => {
      void persistDraft(targetTodo);
    }, 1200);

    return () => {
      if (debounceTimerRef.current) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, [selectedTodo, isDirty, currentDraftKey, persistDraft]);

  const handleCreateTodo = async (kind: TodoKind, explicitTitle?: string) => {
    if (isCreating) return;
    const title = (explicitTitle ?? newTitle).trim() || (kind === 'long' ? 'Untitled Long Todo' : 'Quick Todo');
    setIsCreating(true);
    try {
      const nowIso = new Date().toISOString();
      const id = `todo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const created: Partial<TodoItem> = {
        id,
        title: title.slice(0, 300),
        details: '',
        todoType: kind,
        completed: false,
        priority: 'medium',
        pinned: false,
        tags: [],
        subtasks: [],
        createdAt: nowIso,
        updatedAt: nowIso
      };
      const saved = (await onSaveTodo(created)) || (created as TodoItem);
      if (explicitTitle === undefined) setNewTitle('');
      if (filterTab === 'done') setFilterTab('active');
      else if (filterTab === 'quick' && kind === 'long') setFilterTab('long');
      else if (filterTab === 'long' && kind === 'quick') setFilterTab('quick');
      setSelectedTodoId(saved.id || id);
      setMobileShowDetail(true);
      playSound('subtle_click');
      window.setTimeout(() => {
        titleInputRef.current?.focus();
        if (!explicitTitle) titleInputRef.current?.select();
      }, 40);
    } finally {
      setIsCreating(false);
    }
  };

  const handleSelectTodo = (todo: TodoItem) => {
    if (selectedTodo && isDirty) {
      if (debounceTimerRef.current) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      void persistDraft(selectedTodo);
    }
    setSelectedTodoId(todo.id);
    setMobileShowDetail(true);
  };

  const handleAddSubtask = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!selectedTodo) return;
    const clean = newSubtaskInput.trim().slice(0, 300);
    if (!clean || draftSubtasks.length >= 100) return;
    const next = [
      ...draftSubtasks,
      { id: makeSubtaskId(), title: clean, completed: false }
    ];
    setDraftSubtasks(next);
    setNewSubtaskInput('');
    void persistDraft(selectedTodo, { subtasks: next });
  };

  const handleToggleSubtask = (subId: string) => {
    if (!selectedTodo) return;
    const next = draftSubtasks.map(s =>
      s.id === subId ? { ...s, completed: !s.completed } : s
    );
    setDraftSubtasks(next);
    void persistDraft(selectedTodo, { subtasks: next });
  };

  const handleUpdateSubtaskTitle = (subId: string, title: string) => {
    const next = draftSubtasks.map(s =>
      s.id === subId ? { ...s, title: title.slice(0, 300) } : s
    );
    setDraftSubtasks(next);
  };

  const handleDeleteSubtask = (subId: string) => {
    if (!selectedTodo) return;
    const next = draftSubtasks.filter(s => s.id !== subId);
    setDraftSubtasks(next);
    void persistDraft(selectedTodo, { subtasks: next });
  };

  const handleAddTag = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!selectedTodo) return;
    const clean = newTagInput.trim().slice(0, 60);
    if (!clean || draftTags.length >= 30 || draftTags.includes(clean)) return;
    const next = [...draftTags, clean];
    setDraftTags(next);
    setNewTagInput('');
    void persistDraft(selectedTodo, { tags: next });
  };

  const handleRemoveTag = (tag: string) => {
    if (!selectedTodo) return;
    const next = draftTags.filter(t => t !== tag);
    setDraftTags(next);
    void persistDraft(selectedTodo, { tags: next });
  };

  const subDoneCount = draftSubtasks.filter(s => s.completed).length;
  const subProgressPct =
    draftSubtasks.length > 0 ? Math.round((subDoneCount / draftSubtasks.length) * 100) : 0;

  return (
    <div className="h-full flex flex-col lg:flex-row overflow-hidden bg-slate-950 text-slate-100">
      {/* Left Master List Pane */}
      <section
        className={`w-full lg:w-[390px] xl:w-[430px] shrink-0 border-b lg:border-b-0 lg:border-r border-slate-800 bg-slate-950 flex flex-col overflow-hidden ${
          mobileShowDetail ? 'hidden lg:flex' : 'flex flex-1 lg:flex-initial'
        }`}
      >
        {/* Header & Primary Action */}
        <div className="px-4 py-3.5 border-b border-slate-800 space-y-3 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <ListTodo className="w-4 h-4 text-emerald-400 shrink-0" />
                <h1 className="text-sm font-bold text-white tracking-tight">
                  Todos
                </h1>
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                {counts.open} open · {counts.longOpen} long · {counts.quickOpen} quick · {counts.done} done
              </p>
            </div>

            <button
              type="button"
              onClick={() => void handleCreateTodo('long', '')}
              disabled={isCreating}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Long Todo</span>
            </button>
          </div>

          {/* Inline Create Bar */}
          <form
            onSubmit={e => {
              e.preventDefault();
              if (!newTitle.trim()) return;
              void handleCreateTodo(newKind);
            }}
            className="flex items-center gap-1.5"
          >
            <input
              type="text"
              value={newTitle}
              onChange={e => setNewTitle(e.target.value)}
              maxLength={300}
              placeholder={
                newKind === 'long'
                  ? 'Add a long todo title and expand...'
                  : 'Add a quick todo...'
              }
              className="flex-1 min-w-0 px-3 py-1.5 text-xs bg-slate-900 border border-slate-800 focus:border-emerald-500/80 rounded-lg text-white placeholder:text-slate-500 outline-none transition-colors"
            />
            <div className="inline-flex rounded-lg bg-slate-900 border border-slate-800 p-0.5 shrink-0">
              <button
                type="button"
                onClick={() => setNewKind('long')}
                className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                  newKind === 'long' ? 'bg-slate-800 text-emerald-300' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Long
              </button>
              <button
                type="button"
                onClick={() => setNewKind('quick')}
                className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                  newKind === 'quick' ? 'bg-slate-800 text-emerald-300' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Quick
              </button>
            </div>
            <button
              type="submit"
              disabled={!newTitle.trim() || isCreating}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-semibold text-white border border-slate-700 transition-colors cursor-pointer shrink-0"
            >
              Add
            </button>
          </form>

          {/* Search & Filters */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search todos, steps, tags..."
                className="w-full pl-8 pr-7 py-1.5 text-xs bg-slate-900 border border-slate-800 focus:border-slate-600 rounded-lg text-slate-100 placeholder:text-slate-500 outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <select
              value={priorityFilter}
              onChange={e => setPriorityFilter(e.target.value as TodoPriority | 'all')}
              aria-label="Filter by priority"
              className="px-2 py-1.5 text-xs bg-slate-900 border border-slate-800 rounded-lg text-slate-300 outline-none cursor-pointer"
            >
              <option value="all">All Priorities</option>
              <option value="urgent">Urgent</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>

          {/* Segmented View Tabs */}
          <div className="grid grid-cols-5 rounded-lg bg-slate-900 border border-slate-800 p-0.5 gap-0.5">
            {(
              [
                { id: 'active', label: `Open (${counts.open})` },
                { id: 'long', label: `Long (${counts.longOpen})` },
                { id: 'quick', label: `Quick (${counts.quickOpen})` },
                { id: 'done', label: `Done (${counts.done})` },
                { id: 'all', label: `All (${counts.total})` }
              ] as { id: TodoFilterTab; label: string }[]
            ).map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterTab(tab.id)}
                className={`py-1 px-1 rounded-md text-[11px] font-medium truncate transition-colors cursor-pointer tabular-nums ${
                  filterTab === tab.id
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Todo Items List */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-800/70">
          {filteredTodos.length === 0 ? (
            <div className="px-6 py-12 text-center space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-slate-900 border border-slate-800 text-emerald-400 flex items-center justify-center mx-auto">
                <ListTodo className="w-5 h-5" />
              </div>
              <p className="text-xs font-semibold text-slate-200">
                No todos match this view
              </p>
              <p className="text-[11px] text-slate-400">
                Create a Long Todo for rich plans and checklists, or a Quick Todo for fast captures.
              </p>
            </div>
          ) : (
            filteredTodos.map(todo => {
              const isSelected = selectedTodo?.id === todo.id;
              const doneSteps = todo.subtasks.filter(s => s.completed).length;
              const totalSteps = todo.subtasks.length;
              const hasDetails = Boolean(todo.details && todo.details.trim().length > 0);

              return (
                <div
                  key={todo.id}
                  onClick={() => handleSelectTodo(todo)}
                  className={`px-4 py-3 flex items-start gap-2.5 cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-slate-900 border-r-2 border-r-emerald-500'
                      : 'hover:bg-slate-900/50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={e => {
                      e.stopPropagation();
                      void onToggleTodoComplete(todo);
                    }}
                    aria-label={todo.completed ? `Reopen ${todo.title}` : `Complete ${todo.title}`}
                    className="mt-0.5 text-slate-400 hover:text-emerald-400 transition-colors shrink-0 cursor-pointer"
                  >
                    {todo.completed ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <Circle className="w-4 h-4" />
                    )}
                  </button>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={`text-xs font-semibold leading-snug break-words ${
                          todo.completed ? 'line-through text-slate-500' : 'text-slate-100'
                        }`}
                      >
                        {todo.title}
                      </span>
                      {todo.pinned && (
                        <Pin className="w-3 h-3 text-amber-400 shrink-0 mt-0.5" />
                      )}
                    </div>

                    {hasDetails && (
                      <p className="text-[11px] text-slate-400 line-clamp-1">
                        {todo.details?.trim()}
                      </p>
                    )}

                    <div className="text-[11px] text-slate-500 flex items-center gap-1.5 flex-wrap tabular-nums">
                      <span className={todo.todoType === 'long' ? 'text-indigo-300' : 'text-emerald-300'}>
                        {todo.todoType === 'long' ? 'Long' : 'Quick'}
                      </span>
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
                      {totalSteps > 0 && (
                        <>
                          <span>·</span>
                          <span>
                            {doneSteps}/{totalSteps} steps
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Right Long Todo Detail & Checklist Editor */}
      <section
        className={`flex-1 min-w-0 flex flex-col overflow-hidden bg-slate-950 ${
          mobileShowDetail ? 'flex' : 'hidden lg:flex'
        }`}
      >
        {!selectedTodo ? (
          <div className="flex-1 flex flex-col items-center justify-center px-6 py-12 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-slate-900 border border-slate-800 text-emerald-400 flex items-center justify-center">
              <FileText className="w-6 h-6" />
            </div>
            <div className="space-y-1 max-w-sm">
              <h2 className="text-sm font-bold text-white">
                Long Todos &amp; Quick Checklist Workspace
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                Select a todo on the left to write detailed plans, attach multi-step checklists, set deadlines, or create a new long todo.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCreateTodo('long', '')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create Long Todo</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCreateTodo('quick', '')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 text-xs font-medium transition-colors cursor-pointer"
              >
                <Zap className="w-3.5 h-3.5 text-emerald-400" />
                <span>Create Quick Todo</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Detail Toolbar */}
            <div className="px-4 sm:px-6 py-3 border-b border-slate-800 bg-slate-950/90 flex items-center justify-between gap-2 flex-wrap shrink-0">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMobileShowDetail(false)}
                  className="lg:hidden inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-300 hover:text-white cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>List</span>
                </button>

                <button
                  type="button"
                  onClick={() => void onToggleTodoComplete(selectedTodo)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                    selectedTodo.completed
                      ? 'bg-emerald-950/70 text-emerald-300 border-emerald-700/70 hover:bg-emerald-900/70'
                      : 'bg-slate-900 text-slate-200 border-slate-800 hover:border-emerald-600/60 hover:text-emerald-300'
                  }`}
                >
                  {selectedTodo.completed ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Circle className="w-3.5 h-3.5" />
                  )}
                  <span>{selectedTodo.completed ? 'Completed' : 'Mark Complete'}</span>
                </button>

                {/* Quick vs Long Toggle */}
                <div className="inline-flex items-center rounded-lg bg-slate-900 border border-slate-800 p-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setDraftTodoType('long');
                      void persistDraft(selectedTodo, { todoType: 'long' });
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      draftTodoType === 'long'
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <FileText className="w-3 h-3" />
                    <span>Long Todo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftTodoType('quick');
                      void persistDraft(selectedTodo, { todoType: 'quick' });
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      draftTodoType === 'quick'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Zap className="w-3 h-3" />
                    <span>Quick Todo</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[11px] text-slate-500 hidden sm:inline">
                  {isSaving
                    ? 'Saving...'
                    : isDirty
                    ? 'Unsaved edits'
                    : lastSavedAt
                    ? `Saved ${lastSavedAt}`
                    : 'Synced'}
                </span>

                <button
                  type="button"
                  onClick={() => void persistDraft(selectedTodo)}
                  disabled={!isDirty || isSaving}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-900 disabled:text-slate-500 disabled:border-slate-800 border border-emerald-500/60 text-xs font-semibold text-white transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Save</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const nextPinned = !draftPinned;
                    setDraftPinned(nextPinned);
                    void persistDraft(selectedTodo, { pinned: nextPinned });
                  }}
                  title={draftPinned ? 'Unpin todo' : 'Pin todo to top'}
                  className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                    draftPinned
                      ? 'bg-amber-950/60 text-amber-300 border-amber-700/70'
                      : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
                  }`}
                >
                  <Pin className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => void onDeleteTodo(selectedTodo.id)}
                  title="Delete todo (moves to Archive)"
                  className="p-1.5 rounded-lg bg-slate-900 text-slate-400 hover:text-rose-400 border border-slate-800 hover:border-rose-800/70 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Detail Editor Body */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-6 max-w-4xl w-full">
              {/* Title */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-slate-400 uppercase tracking-wider">
                  Title
                </label>
                <textarea
                  ref={titleInputRef}
                  rows={2}
                  value={draftTitle}
                  onChange={e => setDraftTitle(e.target.value.replace(/\r?\n/g, ' '))}
                  onBlur={() => {
                    if (isDirty) void persistDraft(selectedTodo);
                  }}
                  maxLength={300}
                  placeholder="Enter todo title..."
                  className={`w-full px-3.5 py-2.5 text-base font-semibold bg-slate-900 border border-slate-800 focus:border-emerald-500/80 rounded-xl outline-none resize-none transition-colors ${
                    selectedTodo.completed ? 'line-through text-slate-400' : 'text-white'
                  }`}
                />
              </div>

              {/* Priority & Schedule Row */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-slate-400 uppercase tracking-wider">
                    Priority
                  </label>
                  <select
                    value={draftPriority}
                    onChange={e => {
                      const val = e.target.value as TodoPriority;
                      setDraftPriority(val);
                      void persistDraft(selectedTodo, { priority: val });
                    }}
                    className="w-full px-3 py-2 text-xs bg-slate-900 border border-slate-800 focus:border-emerald-500/80 rounded-xl text-slate-100 outline-none cursor-pointer"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-slate-400 uppercase tracking-wider flex items-center gap-1">
                    <Calendar className="w-3 h-3 text-slate-400" />
                    <span>Due Date</span>
                  </label>
                  <div className="flex items-center gap-1">
                    <input
                      type="date"
                      value={draftDueDate}
                      onChange={e => {
                        const val = e.target.value;
                        setDraftDueDate(val);
                        void persistDraft(selectedTodo, { dueDate: val });
                      }}
                      className="flex-1 min-w-0 px-3 py-2 text-xs bg-slate-900 border border-slate-800 focus:border-emerald-500/80 rounded-xl text-slate-100 outline-none cursor-pointer"
                    />
                    {draftDueDate && (
                      <button
                        type="button"
                        onClick={() => {
                          setDraftDueDate('');
                          setDraftDueTime('');
                          void persistDraft(selectedTodo, { dueDate: '', dueTime: '' });
                        }}
                        title="Clear due date"
                        className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-slate-400 uppercase tracking-wider flex items-center gap-1">
                    <Clock className="w-3 h-3 text-slate-400" />
                    <span>Due Time</span>
                  </label>
                  <input
                    type="time"
                    value={draftDueTime}
                    onChange={e => {
                      const val = e.target.value;
                      setDraftDueTime(val);
                      void persistDraft(selectedTodo, { dueTime: val });
                    }}
                    className="w-full px-3 py-2 text-xs bg-slate-900 border border-slate-800 focus:border-emerald-500/80 rounded-xl text-slate-100 outline-none cursor-pointer"
                  />
                </div>
              </div>

              {/* Long Todo Details / Notes */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-medium text-slate-400 uppercase tracking-wider">
                    Long Todo Details &amp; Notes
                  </label>
                  <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                    {draftDetails.length.toLocaleString()} / 50,000
                  </span>
                </div>
                <textarea
                  value={draftDetails}
                  onChange={e => setDraftDetails(e.target.value)}
                  onBlur={() => {
                    if (isDirty) void persistDraft(selectedTodo);
                  }}
                  maxLength={50000}
                  rows={8}
                  placeholder="Write full context, action notes, references, or long-form plans for this todo..."
                  className="w-full px-3.5 py-3 text-xs leading-relaxed bg-slate-900 border border-slate-800 focus:border-emerald-500/80 rounded-xl text-slate-100 placeholder:text-slate-500 outline-none resize-y min-h-[180px] transition-colors"
                />
              </div>

              {/* Subtasks / Action Checklist */}
              <div className="space-y-3 border border-slate-800 rounded-xl bg-slate-900/40 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-200">
                    Checklist Steps
                  </span>
                  <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                    {subDoneCount}/{draftSubtasks.length} completed ({subProgressPct}%)
                  </span>
                </div>

                {draftSubtasks.length > 0 && (
                  <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 transition-all duration-200"
                      style={{ width: `${subProgressPct}%` }}
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  {draftSubtasks.map(sub => (
                    <div
                      key={sub.id}
                      className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-950/70 border border-slate-800/80"
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleSubtask(sub.id)}
                        aria-label={sub.completed ? `Uncheck ${sub.title}` : `Check ${sub.title}`}
                        className="text-slate-400 hover:text-emerald-400 transition-colors shrink-0 cursor-pointer"
                      >
                        {sub.completed ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        ) : (
                          <Circle className="w-4 h-4" />
                        )}
                      </button>
                      <input
                        type="text"
                        value={sub.title}
                        onChange={e => handleUpdateSubtaskTitle(sub.id, e.target.value)}
                        onBlur={() => {
                          if (isDirty) void persistDraft(selectedTodo);
                        }}
                        maxLength={300}
                        className={`flex-1 min-w-0 bg-transparent text-xs outline-none ${
                          sub.completed ? 'line-through text-slate-500' : 'text-slate-100'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => handleDeleteSubtask(sub.id)}
                        title="Remove step"
                        className="p-1 text-slate-500 hover:text-rose-400 transition-colors cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                <form onSubmit={handleAddSubtask} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newSubtaskInput}
                    onChange={e => setNewSubtaskInput(e.target.value)}
                    maxLength={300}
                    placeholder="Add a checklist step..."
                    className="flex-1 min-w-0 px-3 py-1.5 text-xs bg-slate-950 border border-slate-800 focus:border-emerald-500/80 rounded-lg text-slate-100 placeholder:text-slate-500 outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!newSubtaskInput.trim() || draftSubtasks.length >= 100}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-medium text-white border border-slate-700 transition-colors cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Step</span>
                  </button>
                </form>
              </div>

              {/* Tags */}
              <div className="space-y-2">
                <label className="text-[11px] font-medium text-slate-400 uppercase tracking-wider flex items-center gap-1">
                  <Tag className="w-3 h-3" />
                  <span>Tags ({draftTags.length}/30)</span>
                </label>

                <div className="flex items-center gap-1.5 flex-wrap">
                  {draftTags.map(tag => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => handleRemoveTag(tag)}
                      title={`Remove tag "${tag}"`}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs text-slate-200 transition-colors cursor-pointer"
                    >
                      <span>{tag}</span>
                      <X className="w-3 h-3 text-slate-400" />
                    </button>
                  ))}

                  <form onSubmit={handleAddTag} className="inline-flex items-center gap-1">
                    <input
                      type="text"
                      value={newTagInput}
                      onChange={e => setNewTagInput(e.target.value)}
                      maxLength={60}
                      placeholder="Add tag..."
                      className="w-32 px-2.5 py-1 text-xs bg-slate-900 border border-slate-800 focus:border-emerald-500/80 rounded-md text-slate-100 placeholder:text-slate-500 outline-none"
                    />
                    {newTagInput.trim() && (
                      <button
                        type="submit"
                        className="px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-200 cursor-pointer"
                      >
                        Add
                      </button>
                    )}
                  </form>
                </div>
              </div>

              {/* Audit Timestamps */}
              <div className="pt-2 border-t border-slate-800/70 text-[11px] font-mono text-slate-500 flex items-center justify-between gap-2 flex-wrap">
                <span>Created: {new Date(selectedTodo.createdAt).toLocaleString()}</span>
                <span>Updated: {new Date(selectedTodo.updatedAt).toLocaleString()}</span>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
};
