import { authFetch } from '../firebase/authFetch.js';
import { ensureValidId } from '../firebase/firestoreService.js';
import {
  BirthdayItem,
  BirthdayRelationship,
  CalendarEvent,
  ContactItem,
  CustomTag,
  EventStatus,
  MonthlyGoalCategory,
  MonthlyGoalItem,
  MonthlyGoalPriority,
  MonthlyGoalStatus,
  NoteItem,
  ProjectItem,
  ProjectPriority,
  ProjectStatus,
  ProjectTaskItem,
  ProjectTaskStatus,
  RecurrencePattern,
  SoundType,
  StickyColor,
  SubscriptionCategory,
  SubscriptionCycle,
  SubscriptionItem,
  TaskItem,
  TimerItem,
  WorkChunkItem,
  WorkChunkStatus
} from '../types/index.js';
import { getClockFormatPreference, getTimezoneOffsetString } from './timezone.js';
import type { ActiveTab } from '../components/Header.js';

export interface GeminiPart {
  text?: string;
  functionCall?: {
    id?: string;
    name?: string;
    args?: Record<string, unknown>;
  };
  functionResponse?: {
    id?: string;
    name: string;
    response: Record<string, unknown>;
  };
  thoughtSignature?: string;
  [key: string]: unknown;
}

export interface GeminiContent {
  role: 'user' | 'model';
  parts: GeminiPart[];
}

export interface ExecutedSchedulingAction {
  id: string;
  toolName: string;
  entityType:
    | 'event'
    | 'task'
    | 'project'
    | 'work_chunk'
    | 'project_task'
    | 'monthly_goal'
    | 'timer'
    | 'birthday'
    | 'subscription'
    | 'note'
    | 'navigation';
  action: 'created' | 'updated' | 'deleted' | 'navigated' | 'cancelled';
  title: string;
  summary: string;
  targetTab: ActiveTab;
  entityId?: string;
}

export interface ChatUiMessage {
  id: string;
  role: 'user' | 'assistant' | 'error';
  text: string;
  timestamp: string;
  actions?: ExecutedSchedulingAction[];
}

export interface WorkspaceSnapshotInput {
  selectedTimezone: string;
  activeTab: ActiveTab;
  tags: CustomTag[];
  contacts: ContactItem[];
  events: CalendarEvent[];
  tasks: TaskItem[];
  projects: ProjectItem[];
  workChunks: WorkChunkItem[];
  projectTasks: ProjectTaskItem[];
  monthlyGoals: MonthlyGoalItem[];
  birthdays: BirthdayItem[];
  subscriptions: SubscriptionItem[];
  timers: TimerItem[];
  notes: NoteItem[];
}

export interface SchedulerActionHandlers {
  onSaveEvent: (event: CalendarEvent) => Promise<void>;
  onDeleteEvent: (id: string) => Promise<boolean>;
  onSaveTask: (task: Partial<TaskItem>) => Promise<void>;
  onDeleteTask: (id: string) => Promise<boolean>;
  onSaveProject: (project: ProjectItem) => Promise<void>;
  onSaveWorkChunk: (chunk: WorkChunkItem) => Promise<void>;
  onSaveProjectTask: (task: ProjectTaskItem) => Promise<void>;
  onSaveMonthlyGoal: (goal: MonthlyGoalItem) => Promise<void>;
  onCreateTimer: (
    label: string,
    durationSeconds: number,
    soundType: SoundType,
    repeatAlarm: boolean,
    autoStart?: boolean
  ) => void;
  onSaveBirthday: (birthday: BirthdayItem) => Promise<void>;
  onSaveSubscription: (sub: SubscriptionItem) => Promise<void>;
  onSaveNote: (note: Partial<NoteItem>) => Promise<NoteItem | void>;
  onNavigateTab: (tab: ActiveTab) => void;
}

const VALID_RECURRENCES: RecurrencePattern[] = [
  'none',
  'daily',
  'workdays',
  'weekly',
  'biweekly',
  'monthly',
  'yearly'
];

const VALID_EVENT_STATUSES: EventStatus[] = [
  'todo',
  'scheduled',
  'in_progress',
  'completed',
  'archived'
];

const VALID_PRIORITIES: ProjectPriority[] = ['low', 'medium', 'high', 'urgent'];

const VALID_TABS: ActiveTab[] = [
  'appointments',
  'calendar',
  'kanban',
  'projects',
  'goals',
  'contacts',
  'prompt',
  'outlook',
  'notes',
  'birthdays',
  'subscriptions',
  'timer',
  'archive',
  'settings',
  'timezone'
];

function pickEnumValue<T extends string>(val: unknown, allowed: readonly T[], fallback: T): T {
  return typeof val === 'string' && (allowed as readonly string[]).includes(val) ? (val as T) : fallback;
}

function normalizeIsoTimestamp(raw: unknown, fallback: Date): string {
  if (typeof raw === 'string' && raw.trim()) {
    const parsed = new Date(raw.trim());
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString();
    }
  }
  return fallback.toISOString();
}

function normalizeDateYmd(raw: unknown, fallbackDate: Date): string {
  if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
    return raw.trim();
  }
  const y = fallbackDate.getFullYear();
  const m = String(fallbackDate.getMonth() + 1).padStart(2, '0');
  const d = String(fallbackDate.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function normalizeTimeHm(raw: unknown, fallback = '09:00'): string {
  if (typeof raw === 'string' && /^\d{2}:\d{2}$/.test(raw.trim())) {
    return raw.trim();
  }
  return fallback;
}

function normalizeBirthdayDate(raw: unknown, fallbackDate: Date): string {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      return trimmed;
    }
    if (/^\d{2}-\d{2}$/.test(trimmed)) {
      return trimmed;
    }
    const mdMatch = trimmed.match(/^(\d{1,2})[/-](\d{1,2})$/);
    if (mdMatch) {
      return `${mdMatch[1].padStart(2, '0')}-${mdMatch[2].padStart(2, '0')}`;
    }
    const ymdMatch = trimmed.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/);
    if (ymdMatch) {
      return `${ymdMatch[1]}-${ymdMatch[2].padStart(2, '0')}-${ymdMatch[3].padStart(2, '0')}`;
    }
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      const mm = String(parsed.getMonth() + 1).padStart(2, '0');
      const dd = String(parsed.getDate()).padStart(2, '0');
      return `${mm}-${dd}`;
    }
  }
  return normalizeDateYmd(undefined, fallbackDate);
}

function formatLocalDateTimeLabel(now: Date, timeZone: string, clockFormat: '12h' | '24h'): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone,
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: clockFormat === '12h'
    }).format(now);
  } catch {
    return now.toLocaleString();
  }
}

export function buildWorkspaceContext(state: WorkspaceSnapshotInput) {
  const now = new Date();
  const clockFormat = getClockFormatPreference();
  const tzOffset = getTimezoneOffsetString(state.selectedTimezone, now);

  return {
    currentTimeIso: now.toISOString(),
    localDateTimeLabel: formatLocalDateTimeLabel(now, state.selectedTimezone, clockFormat),
    timezone: state.selectedTimezone,
    timezoneOffset: tzOffset,
    clockFormat,
    activeTab: state.activeTab,
    tags: state.tags.map((t) => ({
      id: t.id,
      name: t.name,
      priority: t.priority,
      notificationLeadMinutes: t.notificationLeadMinutes
    })),
    contacts: state.contacts.map((c) => ({
      id: c.id,
      name: c.name,
      email: c.email,
      company: c.company,
      role: c.role,
      category: c.category
    })),
    events: state.events.map((e) => ({
      id: e.id,
      title: e.title,
      startTime: e.startTime,
      endTime: e.endTime,
      isAllDay: e.isAllDay,
      recurrence: e.recurrence,
      status: e.status,
      location: e.location,
      tagIds: e.tagIds
    })),
    tasks: state.tasks.map((t) => ({
      id: t.id,
      title: t.title,
      dueDate: t.dueDate,
      status: t.status,
      priority: t.priority,
      recurrence: t.recurrence
    })),
    projects: state.projects
      .filter((p) => !p.archived)
      .map((p) => ({
        id: p.id,
        name: p.name,
        status: p.status,
        priority: p.priority,
        startDate: p.startDate,
        dueDate: p.dueDate,
        dueTime: p.dueTime,
        hasDeadline: p.hasDeadline
      })),
    workChunks: state.workChunks.map((wc) => ({
      id: wc.id,
      projectId: wc.projectId,
      title: wc.title,
      status: wc.status,
      startDate: wc.startDate,
      targetEndDate: wc.targetEndDate
    })),
    projectTasks: state.projectTasks.map((pt) => ({
      id: pt.id,
      projectId: pt.projectId,
      workChunkId: pt.workChunkId,
      title: pt.title,
      scheduledDate: pt.scheduledDate,
      scheduledTime: pt.scheduledTime,
      dueDate: pt.dueDate,
      dueTime: pt.dueTime,
      timeLimitMinutes: pt.timeLimitMinutes,
      status: pt.status,
      priority: pt.priority
    })),
    monthlyGoals: state.monthlyGoals.map((g) => ({
      id: g.id,
      year: g.year,
      month: g.month,
      title: g.title,
      category: g.category,
      status: g.status,
      progress: g.progress,
      targetValue: g.targetValue,
      currentValue: g.currentValue,
      unit: g.unit
    })),
    birthdays: state.birthdays.map((b) => ({
      id: b.id,
      name: b.name,
      birthDate: b.birthDate,
      relationship: b.relationship,
      leadDays: b.leadDays
    })),
    subscriptions: state.subscriptions.map((s) => ({
      id: s.id,
      name: s.name,
      vendor: s.vendor,
      cost: s.cost,
      currency: s.currency,
      billingCycle: s.billingCycle,
      nextBillingDate: s.nextBillingDate,
      attentionDate: s.attentionDate,
      status: s.status
    })),
    timers: state.timers.map((tm) => ({
      id: tm.id,
      label: tm.label,
      durationSeconds: tm.durationSeconds,
      remainingSeconds: tm.remainingSeconds,
      status: tm.status
    })),
    notes: state.notes.map((n) => ({
      id: n.id,
      title: n.title,
      type: n.type,
      pinned: n.pinned,
      updatedAt: n.updatedAt
    }))
  };
}

function resolveTagIds(rawNamesOrIds: unknown, tags: CustomTag[]): string[] {
  if (!Array.isArray(rawNamesOrIds)) return [];
  const resolved: string[] = [];
  for (const item of rawNamesOrIds) {
    if (typeof item !== 'string' || !item.trim()) continue;
    const q = item.trim().toLowerCase();
    const match =
      tags.find((t) => t.id.toLowerCase() === q) ||
      tags.find((t) => t.name.toLowerCase() === q) ||
      tags.find((t) => t.name.toLowerCase().includes(q));
    if (match && !resolved.includes(match.id)) {
      resolved.push(match.id);
    }
  }
  return resolved;
}

function resolveContactIds(rawNamesOrIds: unknown, contacts: ContactItem[]): string[] {
  if (!Array.isArray(rawNamesOrIds)) return [];
  const resolved: string[] = [];
  for (const item of rawNamesOrIds) {
    if (typeof item !== 'string' || !item.trim()) continue;
    const q = item.trim().toLowerCase();
    const match =
      contacts.find((c) => c.id.toLowerCase() === q) ||
      contacts.find((c) => c.name.toLowerCase() === q) ||
      contacts.find((c) => c.name.toLowerCase().includes(q));
    if (match && !resolved.includes(match.id)) {
      resolved.push(match.id);
    }
  }
  return resolved;
}

function resolveProjectMatch(
  rawProjectIdOrName: string,
  snapshotProjects: ProjectItem[],
  createdProjects: Map<string, ProjectItem>
): ProjectItem | undefined {
  if (!rawProjectIdOrName) return undefined;
  const exact =
    snapshotProjects.find((p) => p.id === rawProjectIdOrName) ||
    createdProjects.get(rawProjectIdOrName);
  if (exact) return exact;

  const q = rawProjectIdOrName.toLowerCase();
  return (
    snapshotProjects.find((p) => !p.archived && p.name.trim().toLowerCase() === q) ||
    [...createdProjects.values()].find((p) => p.name.trim().toLowerCase() === q)
  );
}

function resolveWorkChunkId(
  rawChunkIdOrTitle: unknown,
  projectId: string,
  snapshotChunks: WorkChunkItem[],
  createdChunks: Map<string, WorkChunkItem>
): string | undefined {
  if (typeof rawChunkIdOrTitle !== 'string' || !rawChunkIdOrTitle.trim()) return undefined;
  const q = rawChunkIdOrTitle.trim();
  const candidates = [
    ...snapshotChunks.filter((wc) => wc.projectId === projectId),
    ...[...createdChunks.values()].filter((wc) => wc.projectId === projectId)
  ];
  const exact = candidates.find((wc) => wc.id === q);
  if (exact) return exact.id;

  const lower = q.toLowerCase();
  const byTitle = candidates.find((wc) => wc.title.trim().toLowerCase() === lower);
  return byTitle?.id;
}

async function executeSingleToolCall(
  name: string,
  args: Record<string, unknown>,
  snapshot: WorkspaceSnapshotInput,
  handlers: SchedulerActionHandlers,
  createdIds: {
    events: Map<string, CalendarEvent>;
    tasks: Map<string, TaskItem>;
    projects: Map<string, ProjectItem>;
    workChunks: Map<string, WorkChunkItem>;
    projectTasks: Map<string, ProjectTaskItem>;
    monthlyGoals: Map<string, MonthlyGoalItem>;
  }
): Promise<{ result: Record<string, unknown>; action?: ExecutedSchedulingAction }> {
  const now = new Date();
  const nowIso = now.toISOString();

  switch (name) {
    case 'create_calendar_event': {
      const startIso = normalizeIsoTimestamp(args.startTime, now);
      const startDateObj = new Date(startIso);
      const defaultEnd = new Date(startDateObj.getTime() + 60 * 60 * 1000);
      const endIso = normalizeIsoTimestamp(args.endTime, defaultEnd);
      const finalEndIso =
        new Date(endIso).getTime() <= startDateObj.getTime() ? defaultEnd.toISOString() : endIso;

      const id = ensureValidId(undefined, 'evt');
      const tagIds = resolveTagIds(args.tagNames, snapshot.tags);
      const contactIds = resolveContactIds(args.contactNames, snapshot.contacts);
      const newEvent: CalendarEvent = {
        id,
        title: typeof args.title === 'string' && args.title.trim() ? args.title.trim().slice(0, 300) : 'Scheduled Event',
        description: typeof args.description === 'string' ? args.description.slice(0, 10000) : '',
        startTime: startIso,
        endTime: finalEndIso,
        timezone:
          typeof args.timezone === 'string' && args.timezone.trim()
            ? args.timezone.trim()
            : snapshot.selectedTimezone,
        isAllDay: Boolean(args.isAllDay),
        recurrence: pickEnumValue(args.recurrence, VALID_RECURRENCES, 'none'),
        recurUntil: typeof args.recurUntil === 'string' && args.recurUntil.trim() ? args.recurUntil.trim() : undefined,
        status: pickEnumValue(args.status, VALID_EVENT_STATUSES, 'scheduled'),
        location: typeof args.location === 'string' && args.location.trim() ? args.location.trim().slice(0, 500) : undefined,
        kanbanOrder: 0,
        tagIds,
        contactIds: contactIds.length > 0 ? contactIds : undefined,
        createdAt: nowIso,
        updatedAt: nowIso
      };

      await handlers.onSaveEvent(newEvent);
      createdIds.events.set(id, newEvent);

      return {
        result: { success: true, event: newEvent },
        action: {
          id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          toolName: name,
          entityType: 'event',
          action: 'created',
          title: newEvent.title,
          summary: `${newEvent.startTime.slice(0, 10)}${newEvent.isAllDay ? ' · All Day' : ''}${newEvent.location ? ` · ${newEvent.location}` : ''}`,
          targetTab: 'appointments',
          entityId: id
        }
      };
    }

    case 'update_calendar_event': {
      const eventId = typeof args.eventId === 'string' ? args.eventId.trim() : '';
      const existing =
        snapshot.events.find((e) => e.id === eventId) || createdIds.events.get(eventId);
      if (!existing) {
        return { result: { success: false, error: `Calendar event '${eventId}' not found.` } };
      }

      const existingStartMs = new Date(existing.startTime).getTime();
      const existingEndMs = new Date(existing.endTime).getTime();
      const origDurationMs =
        Number.isFinite(existingStartMs) && Number.isFinite(existingEndMs) && existingEndMs > existingStartMs
          ? existingEndMs - existingStartMs
          : 60 * 60 * 1000;

      const nextStart = args.startTime
        ? normalizeIsoTimestamp(args.startTime, new Date(existing.startTime))
        : existing.startTime;
      const nextStartMs = new Date(nextStart).getTime();

      let nextEnd = args.endTime
        ? normalizeIsoTimestamp(args.endTime, new Date(nextStartMs + origDurationMs))
        : args.startTime
          ? new Date(nextStartMs + origDurationMs).toISOString()
          : existing.endTime;

      if (new Date(nextEnd).getTime() <= nextStartMs) {
        nextEnd = new Date(nextStartMs + origDurationMs).toISOString();
      }

      const updated: CalendarEvent = {
        ...existing,
        title: typeof args.title === 'string' && args.title.trim() ? args.title.trim().slice(0, 300) : existing.title,
        description: typeof args.description === 'string' ? args.description : existing.description,
        startTime: nextStart,
        endTime: nextEnd,
        location: typeof args.location === 'string' ? args.location : existing.location,
        isAllDay: typeof args.isAllDay === 'boolean' ? args.isAllDay : existing.isAllDay,
        recurrence: args.recurrence
          ? pickEnumValue(args.recurrence, VALID_RECURRENCES, existing.recurrence)
          : existing.recurrence,
        status: args.status
          ? pickEnumValue(args.status, VALID_EVENT_STATUSES, existing.status)
          : existing.status,
        timezone:
          typeof args.timezone === 'string' && args.timezone.trim()
            ? args.timezone.trim()
            : existing.timezone,
        updatedAt: nowIso
      };

      await handlers.onSaveEvent(updated);
      createdIds.events.set(updated.id, updated);

      return {
        result: { success: true, event: updated },
        action: {
          id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          toolName: name,
          entityType: 'event',
          action: 'updated',
          title: updated.title,
          summary: `${updated.startTime.slice(0, 10)} · ${updated.status}`,
          targetTab: 'appointments',
          entityId: updated.id
        }
      };
    }

    case 'delete_calendar_event': {
      const eventId = typeof args.eventId === 'string' ? args.eventId.trim() : '';
      const existing =
        snapshot.events.find((e) => e.id === eventId) || createdIds.events.get(eventId);
      if (!existing) {
        return { result: { success: false, error: `Calendar event '${eventId}' not found.` } };
      }
      const deleted = await handlers.onDeleteEvent(eventId);
      return {
        result: deleted
          ? { success: true, deletedEventId: eventId, archived: true }
          : { success: false, cancelledByUser: true },
        action: {
          id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          toolName: name,
          entityType: 'event',
          action: deleted ? 'deleted' : 'cancelled',
          title: existing.title,
          summary: deleted ? 'Moved to Archive' : 'Deletion cancelled',
          targetTab: deleted ? 'archive' : 'appointments',
          entityId: eventId
        }
      };
    }

    case 'create_kanban_task': {
      const id = ensureValidId(undefined, 'tsk');
      const matchedTagIds = args.tagName ? resolveTagIds([args.tagName], snapshot.tags) : [];
      const newTask: TaskItem = {
        id,
        title: typeof args.title === 'string' && args.title.trim() ? args.title.trim().slice(0, 300) : 'New Task',
        dueDate: typeof args.dueDate === 'string' && args.dueDate.trim() ? normalizeIsoTimestamp(args.dueDate, now) : undefined,
        status: pickEnumValue(args.status, VALID_EVENT_STATUSES, 'todo'),
        tagId: matchedTagIds[0],
        priority: pickEnumValue(args.priority, VALID_PRIORITIES, 'medium'),
        notes: typeof args.notes === 'string' ? args.notes.slice(0, 10000) : undefined,
        recurrence: pickEnumValue(args.recurrence, VALID_RECURRENCES, 'none'),
        createdAt: nowIso
      };

      await handlers.onSaveTask(newTask);
      createdIds.tasks.set(id, newTask);

      return {
        result: { success: true, task: newTask },
        action: {
          id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          toolName: name,
          entityType: 'task',
          action: 'created',
          title: newTask.title,
          summary: `Priority: ${newTask.priority}${newTask.dueDate ? ` · Due ${newTask.dueDate.slice(0, 10)}` : ''}`,
          targetTab: 'kanban',
          entityId: id
        }
      };
    }

    case 'update_kanban_task': {
      const taskId = typeof args.taskId === 'string' ? args.taskId.trim() : '';
      const existing = snapshot.tasks.find((t) => t.id === taskId) || createdIds.tasks.get(taskId);
      if (!existing) {
        return { result: { success: false, error: `Task '${taskId}' not found.` } };
      }

      const updated: TaskItem = {
        ...existing,
        title: typeof args.title === 'string' && args.title.trim() ? args.title.trim().slice(0, 300) : existing.title,
        dueDate: typeof args.dueDate === 'string' && args.dueDate.trim() ? normalizeIsoTimestamp(args.dueDate, now) : existing.dueDate,
        status: args.status ? pickEnumValue(args.status, VALID_EVENT_STATUSES, existing.status) : existing.status,
        priority: args.priority ? pickEnumValue(args.priority, VALID_PRIORITIES, existing.priority) : existing.priority,
        notes: typeof args.notes === 'string' ? args.notes : existing.notes
      };

      await handlers.onSaveTask(updated);
      createdIds.tasks.set(updated.id, updated);

      return {
        result: { success: true, task: updated },
        action: {
          id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          toolName: name,
          entityType: 'task',
          action: 'updated',
          title: updated.title,
          summary: `${updated.status} · ${updated.priority}`,
          targetTab: 'kanban',
          entityId: updated.id
        }
      };
    }

    case 'delete_kanban_task': {
      const taskId = typeof args.taskId === 'string' ? args.taskId.trim() : '';
      const existing =
        snapshot.tasks.find((t) => t.id === taskId) || createdIds.tasks.get(taskId);
      if (!existing) {
        return { result: { success: false, error: `Task '${taskId}' not found.` } };
      }
      const deleted = await handlers.onDeleteTask(taskId);
      return {
        result: deleted
          ? { success: true, deletedTaskId: taskId, archived: true }
          : { success: false, cancelledByUser: true },
        action: {
          id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          toolName: name,
          entityType: 'task',
          action: deleted ? 'deleted' : 'cancelled',
          title: existing.title,
          summary: deleted ? 'Moved to Archive' : 'Deletion cancelled',
          targetTab: deleted ? 'archive' : 'kanban',
          entityId: taskId
        }
      };
    }

    case 'create_project': {
      const id = ensureValidId(undefined, 'proj');
      const startDate = normalizeDateYmd(args.startDate, now);
      const hasDeadline = args.hasDeadline !== false;
      const dueDate = hasDeadline
        ? normalizeDateYmd(args.dueDate, new Date(now.getTime() + 14 * 86400000))
        : undefined;
      const newProject: ProjectItem = {
        id,
        name: typeof args.name === 'string' && args.name.trim() ? args.name.trim().slice(0, 200) : 'New Project',
        description: typeof args.description === 'string' ? args.description.slice(0, 5000) : '',
        objectives: Array.isArray(args.objectives)
          ? args.objectives.filter((o): o is string => typeof o === 'string' && o.trim().length > 0).slice(0, 20)
          : undefined,
        color: typeof args.color === 'string' && args.color.trim() ? args.color.trim() : '#6366F1',
        status: pickEnumValue<ProjectStatus>(args.status, ['planning', 'active', 'on_hold', 'completed'], 'active'),
        priority: pickEnumValue(args.priority, VALID_PRIORITIES, 'medium'),
        hasDeadline,
        startDate,
        dueDate,
        dueTime: typeof args.dueTime === 'string' && args.dueTime.trim() ? normalizeTimeHm(args.dueTime, '17:00') : undefined,
        reminderDays: typeof args.reminderDays === 'number' && Number.isFinite(args.reminderDays) ? Math.max(0, args.reminderDays) : 3,
        soundAlert: true,
        soundType: 'executive_alert',
        createdAt: nowIso,
        updatedAt: nowIso
      };

      await handlers.onSaveProject(newProject);
      createdIds.projects.set(id, newProject);

      return {
        result: { success: true, project: newProject },
        action: {
          id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          toolName: name,
          entityType: 'project',
          action: 'created',
          title: newProject.name,
          summary: `${newProject.startDate}${newProject.dueDate ? ` → ${newProject.dueDate}` : ' · Open-ended'}`,
          targetTab: 'projects',
          entityId: id
        }
      };
    }

    case 'create_work_chunk': {
      const rawProjectId = typeof args.projectId === 'string' ? args.projectId.trim() : '';
      const parentProject = resolveProjectMatch(rawProjectId, snapshot.projects, createdIds.projects);
      if (!parentProject) {
        return { result: { success: false, error: `Project '${rawProjectId}' not found.` } };
      }

      const projectId = parentProject.id;
      const id = ensureValidId(undefined, 'chunk');
      const existingChunksForProj = [
        ...snapshot.workChunks.filter((wc) => wc.projectId === projectId),
        ...[...createdIds.workChunks.values()].filter((wc) => wc.projectId === projectId)
      ];
      const newChunk: WorkChunkItem = {
        id,
        projectId,
        title: typeof args.title === 'string' && args.title.trim() ? args.title.trim().slice(0, 200) : 'Work Phase',
        description: typeof args.description === 'string' ? args.description.slice(0, 5000) : '',
        status: pickEnumValue<WorkChunkStatus>(args.status, ['todo', 'in_progress', 'blocked', 'completed'], 'todo'),
        priority: pickEnumValue(args.priority, VALID_PRIORITIES, 'medium'),
        startDate: normalizeDateYmd(args.startDate, now),
        targetEndDate: normalizeDateYmd(args.targetEndDate, new Date(now.getTime() + 7 * 86400000)),
        sortOrder: existingChunksForProj.length,
        createdAt: nowIso,
        updatedAt: nowIso
      };

      await handlers.onSaveWorkChunk(newChunk);
      createdIds.workChunks.set(id, newChunk);

      return {
        result: { success: true, workChunk: newChunk },
        action: {
          id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          toolName: name,
          entityType: 'work_chunk',
          action: 'created',
          title: newChunk.title,
          summary: `${parentProject.name} · ${newChunk.startDate} → ${newChunk.targetEndDate}`,
          targetTab: 'projects',
          entityId: id
        }
      };
    }

    case 'create_project_task': {
      const rawProjectId = typeof args.projectId === 'string' ? args.projectId.trim() : '';
      const parentProject = resolveProjectMatch(rawProjectId, snapshot.projects, createdIds.projects);
      if (!parentProject) {
        return { result: { success: false, error: `Project '${rawProjectId}' not found.` } };
      }

      const projectId = parentProject.id;
      const resolvedChunkId = resolveWorkChunkId(
        args.workChunkId,
        projectId,
        snapshot.workChunks,
        createdIds.workChunks
      );
      const id = ensureValidId(undefined, 'ptask');
      const existingTasksCount =
        snapshot.projectTasks.filter((t) => t.projectId === projectId).length +
        [...createdIds.projectTasks.values()].filter((t) => t.projectId === projectId).length;

      const subtasks = Array.isArray(args.subtasks)
        ? args.subtasks
            .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
            .slice(0, 30)
            .map((title, idx) => ({
              id: `sub-${Date.now()}-${idx}`,
              title: title.trim().slice(0, 200),
              completed: false
            }))
        : undefined;

      const newProjectTask: ProjectTaskItem = {
        id,
        projectId,
        workChunkId: resolvedChunkId,
        title: typeof args.title === 'string' && args.title.trim() ? args.title.trim().slice(0, 300) : 'Project Task',
        description: typeof args.description === 'string' ? args.description.slice(0, 5000) : '',
        phase: typeof args.phase === 'string' && args.phase.trim() ? args.phase.trim().slice(0, 150) : 'Execution',
        status: 'todo',
        priority: pickEnumValue(args.priority, VALID_PRIORITIES, 'medium'),
        scheduledDate: normalizeDateYmd(args.scheduledDate, now),
        scheduledTime: normalizeTimeHm(args.scheduledTime, '09:00'),
        dueDate: typeof args.dueDate === 'string' && args.dueDate.trim() ? normalizeDateYmd(args.dueDate, now) : undefined,
        dueTime: typeof args.dueTime === 'string' && args.dueTime.trim() ? normalizeTimeHm(args.dueTime, '17:00') : undefined,
        timeLimitMinutes:
          typeof args.timeLimitMinutes === 'number' && Number.isFinite(args.timeLimitMinutes)
            ? Math.max(5, args.timeLimitMinutes)
            : 60,
        elapsedSeconds: 0,
        reminderMinutesBefore:
          typeof args.reminderMinutesBefore === 'number' && Number.isFinite(args.reminderMinutesBefore)
            ? Math.max(0, args.reminderMinutesBefore)
            : 15,
        orderIndex: existingTasksCount,
        subtasks: subtasks && subtasks.length > 0 ? subtasks : undefined,
        createdAt: nowIso,
        updatedAt: nowIso
      };

      await handlers.onSaveProjectTask(newProjectTask);
      createdIds.projectTasks.set(id, newProjectTask);

      return {
        result: { success: true, projectTask: newProjectTask },
        action: {
          id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          toolName: name,
          entityType: 'project_task',
          action: 'created',
          title: newProjectTask.title,
          summary: `${parentProject.name} · ${newProjectTask.scheduledDate} ${newProjectTask.scheduledTime}`,
          targetTab: 'projects',
          entityId: id
        }
      };
    }

    case 'update_project_task': {
      const taskId = typeof args.taskId === 'string' ? args.taskId.trim() : '';
      const existing =
        snapshot.projectTasks.find((t) => t.id === taskId) || createdIds.projectTasks.get(taskId);
      if (!existing) {
        return { result: { success: false, error: `Project task '${taskId}' not found.` } };
      }

      const updated: ProjectTaskItem = {
        ...existing,
        title: typeof args.title === 'string' && args.title.trim() ? args.title.trim().slice(0, 300) : existing.title,
        scheduledDate: typeof args.scheduledDate === 'string' && args.scheduledDate.trim() ? normalizeDateYmd(args.scheduledDate, now) : existing.scheduledDate,
        scheduledTime: typeof args.scheduledTime === 'string' && args.scheduledTime.trim() ? normalizeTimeHm(args.scheduledTime, existing.scheduledTime) : existing.scheduledTime,
        dueDate: typeof args.dueDate === 'string' && args.dueDate.trim() ? normalizeDateYmd(args.dueDate, now) : existing.dueDate,
        dueTime: typeof args.dueTime === 'string' && args.dueTime.trim() ? normalizeTimeHm(args.dueTime, existing.dueTime || '17:00') : existing.dueTime,
        status: args.status ? pickEnumValue<ProjectTaskStatus>(args.status, ['todo', 'in_progress', 'done'], existing.status) : existing.status,
        priority: args.priority ? pickEnumValue(args.priority, VALID_PRIORITIES, existing.priority) : existing.priority,
        timeLimitMinutes:
          typeof args.timeLimitMinutes === 'number' && Number.isFinite(args.timeLimitMinutes)
            ? Math.max(5, args.timeLimitMinutes)
            : existing.timeLimitMinutes,
        updatedAt: nowIso
      };

      await handlers.onSaveProjectTask(updated);
      createdIds.projectTasks.set(updated.id, updated);

      return {
        result: { success: true, projectTask: updated },
        action: {
          id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          toolName: name,
          entityType: 'project_task',
          action: 'updated',
          title: updated.title,
          summary: `${updated.scheduledDate} ${updated.scheduledTime} · ${updated.status}`,
          targetTab: 'projects',
          entityId: updated.id
        }
      };
    }

    case 'create_monthly_goal': {
      const id = ensureValidId(undefined, 'goal');
      const rawYear =
        typeof args.year === 'number' && Number.isFinite(args.year) ? Math.round(args.year) : now.getFullYear();
      const year = Math.min(2100, Math.max(2000, rawYear));
      const month =
        typeof args.month === 'number' && Number.isFinite(args.month)
          ? Math.min(12, Math.max(1, Math.round(args.month)))
          : now.getMonth() + 1;
      const newGoal: MonthlyGoalItem = {
        id,
        year,
        month,
        title: typeof args.title === 'string' && args.title.trim() ? args.title.trim().slice(0, 300) : 'Monthly Goal',
        description: typeof args.description === 'string' ? args.description.slice(0, 5000) : undefined,
        category: pickEnumValue<MonthlyGoalCategory>(
          args.category,
          ['career', 'health', 'finance', 'learning', 'personal', 'project', 'other'],
          'personal'
        ),
        priority: pickEnumValue<MonthlyGoalPriority>(args.priority, VALID_PRIORITIES, 'medium'),
        status: pickEnumValue<MonthlyGoalStatus>(
          args.status,
          ['not_started', 'in_progress', 'completed', 'paused'],
          'in_progress'
        ),
        progress: 0,
        targetValue:
          typeof args.targetValue === 'number' && Number.isFinite(args.targetValue) ? args.targetValue : undefined,
        currentValue: typeof args.targetValue === 'number' ? 0 : undefined,
        unit: typeof args.unit === 'string' && args.unit.trim() ? args.unit.trim().slice(0, 40) : undefined,
        milestones: Array.isArray(args.milestones)
          ? args.milestones.filter((m): m is string => typeof m === 'string' && m.trim().length > 0).slice(0, 20)
          : undefined,
        createdAt: nowIso,
        updatedAt: nowIso
      };

      await handlers.onSaveMonthlyGoal(newGoal);
      createdIds.monthlyGoals.set(id, newGoal);

      return {
        result: { success: true, monthlyGoal: newGoal },
        action: {
          id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          toolName: name,
          entityType: 'monthly_goal',
          action: 'created',
          title: newGoal.title,
          summary: `${year}-${String(month).padStart(2, '0')} · ${newGoal.category}`,
          targetTab: 'goals',
          entityId: id
        }
      };
    }

    case 'update_monthly_goal': {
      const goalId = typeof args.goalId === 'string' ? args.goalId.trim() : '';
      const existing =
        snapshot.monthlyGoals.find((g) => g.id === goalId) || createdIds.monthlyGoals.get(goalId);
      if (!existing) {
        return { result: { success: false, error: `Monthly goal '${goalId}' not found.` } };
      }

      const nextCurrent =
        typeof args.currentValue === 'number' && Number.isFinite(args.currentValue)
          ? args.currentValue
          : existing.currentValue;
      let nextProgress =
        typeof args.progress === 'number' && Number.isFinite(args.progress)
          ? Math.min(100, Math.max(0, args.progress))
          : existing.progress;
      if (
        typeof args.progress !== 'number' &&
        typeof nextCurrent === 'number' &&
        typeof existing.targetValue === 'number' &&
        existing.targetValue > 0
      ) {
        nextProgress = Math.min(100, Math.round((nextCurrent / existing.targetValue) * 100));
      }

      const updated: MonthlyGoalItem = {
        ...existing,
        title: typeof args.title === 'string' && args.title.trim() ? args.title.trim().slice(0, 300) : existing.title,
        progress: nextProgress,
        currentValue: nextCurrent,
        status: args.status
          ? pickEnumValue<MonthlyGoalStatus>(
              args.status,
              ['not_started', 'in_progress', 'completed', 'paused'],
              existing.status
            )
          : nextProgress >= 100
            ? 'completed'
            : existing.status,
        completedAt: nextProgress >= 100 ? existing.completedAt || nowIso : existing.completedAt,
        updatedAt: nowIso
      };

      await handlers.onSaveMonthlyGoal(updated);
      createdIds.monthlyGoals.set(updated.id, updated);

      return {
        result: { success: true, monthlyGoal: updated },
        action: {
          id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          toolName: name,
          entityType: 'monthly_goal',
          action: 'updated',
          title: updated.title,
          summary: `${updated.progress}% · ${updated.status}`,
          targetTab: 'goals',
          entityId: updated.id
        }
      };
    }

    case 'create_timer': {
      const label =
        typeof args.label === 'string' && args.label.trim() ? args.label.trim().slice(0, 200) : 'Focus Timer';
      const minutes =
        typeof args.durationMinutes === 'number' && Number.isFinite(args.durationMinutes)
          ? Math.max(0.1, Math.min(1440, args.durationMinutes))
          : 25;
      const durationSeconds = Math.max(5, Math.round(minutes * 60));
      const autoStart = args.autoStart !== false;
      const soundType = pickEnumValue<SoundType>(
        args.soundType,
        [
          'chime',
          'soft_bell',
          'metallic_ding',
          'crystal_pulse',
          'executive_alert',
          'subtle_click',
          'singing_bowl',
          'marimba'
        ],
        'executive_alert'
      );

      handlers.onCreateTimer(label, durationSeconds, soundType, false, autoStart);

      return {
        result: {
          success: true,
          timer: { label, durationSeconds, durationMinutes: minutes, autoStart, soundType }
        },
        action: {
          id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          toolName: name,
          entityType: 'timer',
          action: 'created',
          title: label,
          summary: `${minutes} min · ${autoStart ? 'Running now' : 'Ready'}`,
          targetTab: 'timer'
        }
      };
    }

    case 'create_birthday_reminder': {
      const id = ensureValidId(undefined, 'bday');
      const newBirthday: BirthdayItem = {
        id,
        name: typeof args.name === 'string' && args.name.trim() ? args.name.trim().slice(0, 200) : 'Birthday',
        birthDate: normalizeBirthdayDate(args.birthDate, now),
        birthYear:
          typeof args.birthYear === 'number' && Number.isFinite(args.birthYear) ? Math.round(args.birthYear) : undefined,
        relationship: pickEnumValue<BirthdayRelationship>(
          args.relationship,
          ['family', 'friend', 'colleague', 'partner', 'vip', 'other'],
          'friend'
        ),
        notes: typeof args.notes === 'string' ? args.notes.slice(0, 5000) : undefined,
        leadDays: typeof args.leadDays === 'number' && Number.isFinite(args.leadDays) ? Math.max(0, args.leadDays) : 1,
        soundAlert: true,
        soundType: 'celestial_harp',
        createdAt: nowIso,
        updatedAt: nowIso
      };

      await handlers.onSaveBirthday(newBirthday);

      return {
        result: { success: true, birthday: newBirthday },
        action: {
          id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          toolName: name,
          entityType: 'birthday',
          action: 'created',
          title: `${newBirthday.name}'s Birthday`,
          summary: `${newBirthday.birthDate} · Lead ${newBirthday.leadDays}d`,
          targetTab: 'birthdays',
          entityId: id
        }
      };
    }

    case 'create_subscription': {
      const id = ensureValidId(undefined, 'sub');
      const newSub: SubscriptionItem = {
        id,
        name: typeof args.name === 'string' && args.name.trim() ? args.name.trim().slice(0, 200) : 'Subscription',
        vendor: typeof args.vendor === 'string' && args.vendor.trim() ? args.vendor.trim().slice(0, 200) : undefined,
        cost: typeof args.cost === 'number' && Number.isFinite(args.cost) ? Math.max(0, args.cost) : 0,
        currency: typeof args.currency === 'string' && args.currency.trim() ? args.currency.trim().slice(0, 16) : 'USD',
        billingCycle: pickEnumValue<SubscriptionCycle>(
          args.billingCycle,
          ['weekly', 'monthly', 'quarterly', 'yearly'],
          'monthly'
        ),
        nextBillingDate: normalizeDateYmd(args.nextBillingDate, new Date(now.getTime() + 30 * 86400000)),
        status: 'active',
        category: pickEnumValue<SubscriptionCategory>(
          args.category,
          ['software', 'cloud', 'media', 'productivity', 'finance', 'security', 'utilities', 'other'],
          'software'
        ),
        autoRenew: args.autoRenew !== false,
        cancelBeforeRenewal: Boolean(args.cancelBeforeRenewal),
        attentionDate:
          typeof args.attentionDate === 'string' && args.attentionDate.trim()
            ? normalizeDateYmd(args.attentionDate, now)
            : undefined,
        attentionNote:
          typeof args.attentionNote === 'string' && args.attentionNote.trim()
            ? args.attentionNote.trim().slice(0, 500)
            : undefined,
        reminderDays:
          typeof args.reminderDays === 'number' && Number.isFinite(args.reminderDays)
            ? Math.max(0, args.reminderDays)
            : 3,
        createdAt: nowIso,
        updatedAt: nowIso
      };

      await handlers.onSaveSubscription(newSub);

      return {
        result: { success: true, subscription: newSub },
        action: {
          id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          toolName: name,
          entityType: 'subscription',
          action: 'created',
          title: newSub.name,
          summary: `${newSub.currency} ${newSub.cost.toFixed(2)}/${newSub.billingCycle} · Next ${newSub.nextBillingDate}`,
          targetTab: 'subscriptions',
          entityId: id
        }
      };
    }

    case 'create_note': {
      const id = ensureValidId(undefined, 'note');
      const newNote: NoteItem = {
        id,
        title: typeof args.title === 'string' && args.title.trim() ? args.title.trim().slice(0, 300) : 'AI Note',
        content: typeof args.content === 'string' ? args.content.slice(0, 100000) : '',
        type: args.type === 'document' ? 'document' : 'sticky',
        color: pickEnumValue<StickyColor>(
          args.color,
          ['yellow', 'green', 'blue', 'pink', 'purple', 'orange', 'dark'],
          'blue'
        ),
        pinned: Boolean(args.pinned),
        tags: Array.isArray(args.tags)
          ? args.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0).slice(0, 20)
          : ['ai-scheduled'],
        archived: false,
        createdAt: nowIso,
        updatedAt: nowIso
      };

      await handlers.onSaveNote(newNote);

      return {
        result: { success: true, note: newNote },
        action: {
          id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          toolName: name,
          entityType: 'note',
          action: 'created',
          title: newNote.title,
          summary: `${newNote.type === 'document' ? 'Document' : 'Sticky Note'} · ${newNote.color}`,
          targetTab: 'notes',
          entityId: id
        }
      };
    }

    case 'navigate_to_view': {
      const tab = pickEnumValue<ActiveTab>(args.tab, VALID_TABS, 'appointments');
      handlers.onNavigateTab(tab);
      return {
        result: { success: true, navigatedTo: tab },
        action: {
          id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          toolName: name,
          entityType: 'navigation',
          action: 'navigated',
          title: `Opened ${tab}`,
          summary: 'Switched workspace view',
          targetTab: tab
        }
      };
    }

    default:
      return { result: { success: false, error: `Unknown tool '${name}'` } };
  }
}

export async function sendSchedulerMessage(params: {
  userText: string;
  priorContents: GeminiContent[];
  getLatestSnapshot: () => WorkspaceSnapshotInput;
  handlers: SchedulerActionHandlers;
  getHandlers?: () => SchedulerActionHandlers;
}): Promise<{
  assistantText: string;
  actions: ExecutedSchedulingAction[];
  updatedContents: GeminiContent[];
}> {
  let contents: GeminiContent[] = [
    ...params.priorContents,
    { role: 'user', parts: [{ text: params.userText }] }
  ];

  const executedActions: ExecutedSchedulingAction[] = [];
  const createdIds = {
    events: new Map<string, CalendarEvent>(),
    tasks: new Map<string, TaskItem>(),
    projects: new Map<string, ProjectItem>(),
    workChunks: new Map<string, WorkChunkItem>(),
    projectTasks: new Map<string, ProjectTaskItem>(),
    monthlyGoals: new Map<string, MonthlyGoalItem>()
  };

  const MAX_TOOL_ROUNDS = 6;

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const context = buildWorkspaceContext(params.getLatestSnapshot());
    const res = await authFetch('/api/ai/schedule-chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents, context })
    });

    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      status?: 'tool_calls' | 'final';
      text?: string;
      modelContent?: GeminiContent;
      functionCalls?: Array<{ id?: string; name?: string; args?: Record<string, unknown> }>;
    };

    if (!res.ok) {
      throw new Error(data.error || `AI scheduler request failed (${res.status})`);
    }

    if (data.status === 'tool_calls' && Array.isArray(data.functionCalls) && data.modelContent) {
      const responseParts: GeminiPart[] = [];
      const latestSnapshot = params.getLatestSnapshot();
      const activeHandlers = params.getHandlers ? params.getHandlers() : params.handlers;

      for (const call of data.functionCalls) {
        const toolName = call.name || '';
        let result: Record<string, unknown>;
        let action: ExecutedSchedulingAction | undefined;

        try {
          const outcome = await executeSingleToolCall(
            toolName,
            call.args || {},
            latestSnapshot,
            activeHandlers,
            createdIds
          );
          result = outcome.result;
          action = outcome.action;
        } catch (toolErr) {
          const errMessage =
            toolErr instanceof Error ? toolErr.message : 'Failed to execute scheduling action.';
          result = { success: false, error: errMessage };
        }

        if (action) {
          executedActions.push(action);
        }

        responseParts.push({
          functionResponse: {
            ...(call.id ? { id: call.id } : {}),
            name: toolName,
            response: result
          }
        });
      }

      contents = [
        ...contents,
        data.modelContent,
        {
          role: 'user',
          parts: responseParts
        }
      ];
      continue;
    }

    const finalContent: GeminiContent = data.modelContent || {
      role: 'model',
      parts: [{ text: data.text || 'Done.' }]
    };

    return {
      assistantText: data.text || 'Done.',
      actions: executedActions,
      updatedContents: [...contents, finalContent]
    };
  }

  return {
    assistantText: 'I completed the scheduling steps above. Let me know if you want any adjustments!',
    actions: executedActions,
    updatedContents: contents
  };
}
