import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  where,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  Timestamp,
  Unsubscribe
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { auth, db } from './config.js';
import { authFetch } from './authFetch.js';
import {
  CalendarEvent,
  CustomTag,
  PromptItem,
  TaskItem,
  NoteItem,
  BirthdayItem,
  ContactItem,
  SubscriptionItem,
  ProjectItem,
  WorkChunkItem,
  ProjectTaskItem,
  ProjectSubtaskItem,
  MonthlyGoalItem,
  RatingScaleItem,
  GoalDefinitionItem,
  TimerItem,
  OutlookConfig,
  OutlookMessage,
  SyncDataPayload,
  EventStatus,
  SuperAdminConfig,
  AllowedUserItem,
  ArchiveEntityType,
  ArchivedItem,
  TodoItem,
  TodoSubtaskItem
} from '../types/index.js';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write'
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map(provider => ({
          providerId: provider.providerId,
          email: provider.email
        })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export const DEFAULT_TAGS: CustomTag[] = [
  { id: 'tag-personal', name: 'Personal', color: '#10B981', soundType: 'soft_bell', notificationLeadMinutes: 15, priority: 'medium' },
  { id: 'tag-birthday', name: 'Birthday 🎂', color: '#EC4899', soundType: 'celestial_harp', notificationLeadMinutes: 0, priority: 'high' },
  { id: 'tag-1', name: 'Urgent Meeting', color: '#EF4444', soundType: 'metallic_ding', notificationLeadMinutes: 15, priority: 'urgent' },
  { id: 'tag-2', name: 'Deep Work', color: '#3B82F6', soundType: 'soft_bell', notificationLeadMinutes: 5, priority: 'high' },
  { id: 'tag-3', name: 'Personal & Health', color: '#06B6D4', soundType: 'crystal_pulse', notificationLeadMinutes: 30, priority: 'medium' },
  { id: 'tag-4', name: 'Client Call', color: '#F59E0B', soundType: 'executive_alert', notificationLeadMinutes: 10, priority: 'high' },
  { id: 'tag-5', name: 'Quick Task', color: '#8B5CF6', soundType: 'subtle_click', notificationLeadMinutes: 0, priority: 'low' }
];

// Cache raw Firestore createdAt Timestamps so updates keep createdAt == existing().createdAt
const createdAtCache = new Map<string, unknown>();

function cacheKey(uid: string, colName: string, docId: string): string {
  return `${uid}/${colName}/${docId}`;
}

export function ensureValidId(rawId: string | undefined | null, prefix: string): string {
  const cleaned = (rawId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .slice(0, 128);
  if (cleaned.length >= 1) return cleaned;
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function clampStr(val: unknown, maxLen: number, fallback = ''): string {
  const s = typeof val === 'string' ? val : val == null ? fallback : String(val);
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

function clampNonEmptyStr(val: unknown, maxLen: number, fallback: string): string {
  const s = clampStr(val, maxLen, fallback).trim();
  return s.length >= 1 ? s : fallback.slice(0, maxLen);
}

function optStr(val: unknown, maxLen: number): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  if (!trimmed) return undefined;
  return trimmed.length > maxLen ? trimmed.slice(0, maxLen) : trimmed;
}

function optNum(val: unknown): number | undefined {
  if (val === null || val === undefined || val === '') return undefined;
  const n = Number(val);
  return Number.isFinite(n) ? n : undefined;
}

function clampStrArray(val: unknown, maxItems = 50, maxItemLen = 128): string[] {
  if (!Array.isArray(val)) return [];
  const out: string[] = [];
  for (const item of val) {
    if (typeof item === 'string' && item.trim().length > 0) {
      out.push(item.trim().slice(0, maxItemLen));
      if (out.length >= maxItems) break;
    }
  }
  return out;
}

function pickEnum<T extends string>(val: unknown, allowed: readonly T[], fallback: T): T {
  return typeof val === 'string' && (allowed as readonly string[]).includes(val) ? (val as T) : fallback;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined && v !== null) {
      out[k] = v;
    }
  }
  return out as T;
}

function tsToIso(val: unknown, fallback = new Date().toISOString()): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (val && typeof val === 'object' && typeof (val as { toDate?: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string' && val.length > 0) return val;
  return fallback;
}

async function resolveTimestamps(
  uid: string,
  colName: string,
  docId: string
): Promise<{ isUpdate: boolean; createdAt: unknown; updatedAt: unknown }> {
  const key = cacheKey(uid, colName, docId);
  const cached = createdAtCache.get(key);
  if (cached) {
    return {
      isUpdate: true,
      createdAt: cached,
      updatedAt: serverTimestamp()
    };
  }

  const path = `users/${uid}/${colName}/${docId}`;
  try {
    const ref = doc(db, 'users', uid, colName, docId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const existingCreated = snap.data()?.createdAt ?? serverTimestamp();
      createdAtCache.set(key, existingCreated);
      return {
        isUpdate: true,
        createdAt: existingCreated,
        updatedAt: serverTimestamp()
      };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }

  const serverNow = serverTimestamp();
  return {
    isUpdate: false,
    createdAt: serverNow,
    updatedAt: serverNow
  };
}

async function writeEntity(
  uid: string,
  colName: string,
  docId: string,
  buildPayload: (timestamps: { createdAt: unknown; updatedAt: unknown }) => Record<string, unknown>
): Promise<void> {
  const path = `users/${uid}/${colName}/${docId}`;
  const { isUpdate, createdAt, updatedAt } = await resolveTimestamps(uid, colName, docId);
  const payload = stripUndefined(buildPayload({ createdAt, updatedAt }));

  try {
    const ref = doc(db, 'users', uid, colName, docId);
    await setDoc(ref, payload);
  } catch (err) {
    handleFirestoreError(err, isUpdate ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

async function removeEntity(uid: string, colName: string, rawId: string): Promise<void> {
  const docId = ensureValidId(rawId, colName);
  const path = `users/${uid}/${colName}/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, colName, docId));
    createdAtCache.delete(cacheKey(uid, colName, docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- User Profile ---
export async function ensureUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    const email = optStr(user.email, 320);
    const displayName = optStr(user.displayName, 200);
    const photoURL = optStr(user.photoURL, 2000);

    if (!snap.exists()) {
      const serverNow = serverTimestamp();
      await setDoc(
        ref,
        stripUndefined({
          uid: user.uid,
          email,
          displayName,
          photoURL,
          createdAt: serverNow,
          updatedAt: serverNow
        })
      );
    } else {
      const prev = snap.data();
      if (
        prev?.email !== email ||
        prev?.displayName !== displayName ||
        prev?.photoURL !== photoURL
      ) {
        await updateDoc(
          ref,
          stripUndefined({
            email,
            displayName,
            photoURL,
            updatedAt: serverTimestamp()
          })
        );
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// --- Subscription Helper ---
export function subscribeUserCollection<T>(
  uid: string,
  colName: string,
  mapper: (id: string, data: Record<string, unknown>) => T,
  onData: (items: T[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const colPath = `users/${uid}/${colName}`;
  const q = query(collection(db, 'users', uid, colName), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    snapshot => {
      const items: T[] = [];
      snapshot.docs.forEach(d => {
        const data = d.data() as Record<string, unknown>;
        if (data.createdAt !== undefined) {
          createdAtCache.set(cacheKey(uid, colName, d.id), data.createdAt);
        }
        items.push(mapper(d.id, data));
      });
      onData(items);
    },
    err => {
      try {
        handleFirestoreError(err, OperationType.LIST, colPath);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        } else {
          throw wrapped;
        }
      }
    }
  );
}

// --- Document Mappers (Firestore -> UI Types) ---
export function mapTagDoc(id: string, d: Record<string, unknown>): CustomTag {
  return {
    id,
    name: String(d.name || 'Tag'),
    color: String(d.color || '#6366F1'),
    soundType: (d.soundType as CustomTag['soundType']) || 'soft_bell',
    notificationLeadMinutes: Number(d.notificationLeadMinutes ?? 15),
    priority: pickEnum(d.priority, ['low', 'medium', 'high', 'urgent'], 'medium')
  };
}

export function mapEventDoc(id: string, d: Record<string, unknown>): CalendarEvent {
  return {
    id,
    title: String(d.title || 'Untitled Appointment'),
    description: String(d.description || ''),
    startTime: String(d.startTime || new Date().toISOString()),
    endTime: String(d.endTime || new Date().toISOString()),
    timezone: String(d.timezone || 'UTC'),
    isAllDay: Boolean(d.isAllDay),
    recurrence: pickEnum(d.recurrence, ['none', 'daily', 'workdays', 'weekly', 'biweekly', 'monthly', 'yearly'], 'none'),
    recurUntil: optStr(d.recurUntil, 64),
    status: pickEnum(d.status, ['todo', 'scheduled', 'in_progress', 'completed', 'archived'], 'scheduled'),
    location: optStr(d.location, 500),
    kanbanOrder: Number(d.kanbanOrder ?? 0),
    tagIds: Array.isArray(d.tagIds) ? (d.tagIds as string[]) : [],
    contactIds: Array.isArray(d.contactIds) ? (d.contactIds as string[]) : undefined,
    createdAt: tsToIso(d.createdAt),
    updatedAt: tsToIso(d.updatedAt)
  };
}

export function mapPromptDoc(id: string, d: Record<string, unknown>): PromptItem {
  return {
    id,
    title: String(d.title || 'Untitled Prompt'),
    systemPrompt: String(d.systemPrompt || ''),
    userTest: String(d.userTest || ''),
    category: String(d.category || 'General'),
    tags: Array.isArray(d.tags) ? (d.tags as string[]) : [],
    usageCount: Number(d.usageCount ?? 0),
    favorite: Boolean(d.favorite),
    createdAt: tsToIso(d.createdAt),
    updatedAt: tsToIso(d.updatedAt)
  };
}

export function mapTaskDoc(id: string, d: Record<string, unknown>): TaskItem {
  return {
    id,
    title: String(d.title || 'Untitled Task'),
    dueDate: optStr(d.dueDate, 64),
    status: pickEnum(d.status, ['todo', 'scheduled', 'in_progress', 'completed', 'archived'], 'todo'),
    tagId: optStr(d.tagId, 128),
    priority: pickEnum(d.priority, ['low', 'medium', 'high', 'urgent'], 'medium'),
    notes: optStr(d.notes, 10000),
    recurrence: d.recurrence
      ? pickEnum(d.recurrence, ['none', 'daily', 'workdays', 'weekly', 'biweekly', 'monthly', 'yearly'] as const, 'none')
      : undefined,
    completedAt: optStr(d.completedAt, 64),
    createdAt: tsToIso(d.createdAt)
  };
}

export function mapNoteDoc(id: string, d: Record<string, unknown>): NoteItem {
  return {
    id,
    title: String(d.title || 'Untitled Note'),
    content: String(d.content || ''),
    type: pickEnum(d.type, ['document', 'sticky'], 'sticky'),
    color: pickEnum(d.color, ['yellow', 'green', 'blue', 'pink', 'purple', 'orange', 'dark'], 'yellow'),
    pinned: Boolean(d.pinned),
    tags: Array.isArray(d.tags) ? (d.tags as string[]) : [],
    contactIds: Array.isArray(d.contactIds) ? (d.contactIds as string[]) : [],
    archived: Boolean(d.archived),
    posX: optNum(d.posX),
    posY: optNum(d.posY),
    width: optNum(d.width),
    height: optNum(d.height),
    createdAt: tsToIso(d.createdAt),
    updatedAt: tsToIso(d.updatedAt)
  };
}

export function mapBirthdayDoc(id: string, d: Record<string, unknown>): BirthdayItem {
  return {
    id,
    name: String(d.name || 'Birthday'),
    birthDate: String(d.birthDate || '01-01'),
    birthYear: optNum(d.birthYear),
    relationship: pickEnum(d.relationship, ['family', 'friend', 'colleague', 'partner', 'vip', 'other'], 'friend'),
    notes: optStr(d.notes, 5000) ?? '',
    leadDays: Number(d.leadDays ?? 1),
    soundAlert: Boolean(d.soundAlert ?? true),
    soundType: (d.soundType as BirthdayItem['soundType']) || 'celestial_harp',
    calendarEventId: optStr(d.calendarEventId, 128),
    contactId: optStr(d.contactId, 128),
    wishedYear: optNum(d.wishedYear),
    createdAt: tsToIso(d.createdAt),
    updatedAt: tsToIso(d.updatedAt)
  };
}

export function mapContactDoc(id: string, d: Record<string, unknown>): ContactItem {
  return {
    id,
    name: String(d.name || 'Unnamed Contact'),
    email: optStr(d.email, 320),
    phone: optStr(d.phone, 64),
    company: optStr(d.company, 200),
    role: optStr(d.role, 200),
    category: pickEnum(d.category, ['client', 'colleague', 'friend', 'family', 'partner', 'vip', 'vendor', 'other'], 'other'),
    birthday: optStr(d.birthday, 32),
    birthYear: optNum(d.birthYear),
    address: optStr(d.address, 500),
    notes: optStr(d.notes, 10000),
    avatarColor: optStr(d.avatarColor, 40) || '#3B82F6',
    tags: Array.isArray(d.tags) ? (d.tags as string[]) : [],
    favorite: Boolean(d.favorite),
    createdAt: tsToIso(d.createdAt),
    updatedAt: tsToIso(d.updatedAt)
  };
}

export function mapSubscriptionDoc(id: string, d: Record<string, unknown>): SubscriptionItem {
  return {
    id,
    name: String(d.name || 'Subscription'),
    vendor: optStr(d.vendor, 200),
    cost: Number(d.cost ?? 0),
    currency: String(d.currency || 'USD'),
    billingCycle: pickEnum(d.billingCycle, ['weekly', 'monthly', 'quarterly', 'yearly'], 'monthly'),
    nextBillingDate: String(d.nextBillingDate || new Date().toISOString().split('T')[0]),
    startDate: optStr(d.startDate, 32),
    status: pickEnum(d.status, ['active', 'trial', 'paused', 'cancelled'], 'active'),
    category: pickEnum(d.category, ['software', 'cloud', 'media', 'productivity', 'finance', 'security', 'utilities', 'other'], 'other'),
    autoRenew: Boolean(d.autoRenew ?? true),
    cancelBeforeRenewal: d.cancelBeforeRenewal !== undefined ? Boolean(d.cancelBeforeRenewal) : undefined,
    attentionDate: optStr(d.attentionDate, 32),
    attentionNote: optStr(d.attentionNote, 500),
    reminderDays: Number(d.reminderDays ?? 3),
    paymentMethod: optStr(d.paymentMethod, 200),
    url: optStr(d.url, 1000),
    notes: optStr(d.notes, 5000),
    color: optStr(d.color, 40) || '#6366F1',
    calendarEventId: optStr(d.calendarEventId, 128),
    createdAt: tsToIso(d.createdAt),
    updatedAt: tsToIso(d.updatedAt)
  };
}

function mapSubtaskList(val: unknown): ProjectSubtaskItem[] | undefined {
  if (!Array.isArray(val) || val.length === 0) return undefined;
  const out: ProjectSubtaskItem[] = [];
  for (let i = 0; i < val.length && out.length < 100; i++) {
    const raw = val[i];
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const title = typeof item.title === 'string' ? item.title.trim().slice(0, 300) : '';
    if (!title) continue;
    out.push({
      id: typeof item.id === 'string' && item.id.trim() ? item.id.trim().slice(0, 128) : `sub-${i + 1}`,
      title,
      completed: Boolean(item.completed)
    });
  }
  return out.length > 0 ? out : undefined;
}

export function mapProjectDoc(id: string, d: Record<string, unknown>): ProjectItem {
  const objectives = Array.isArray(d.objectives) ? clampStrArray(d.objectives, 20, 300) : undefined;
  const rawDueDate = optStr(d.dueDate, 32);
  const hasDeadline =
    d.hasDeadline !== undefined ? Boolean(d.hasDeadline) : Boolean(rawDueDate);
  const rawNearMins = optNum(d.nearDeadlineMinutes);
  const rawElapsed = optNum(d.elapsedSeconds);
  return {
    id,
    name: String(d.name || 'Untitled Project'),
    description: optStr(d.description, 5000),
    objectives: objectives && objectives.length > 0 ? objectives : undefined,
    color: String(d.color || '#6366F1'),
    status: pickEnum(d.status, ['planning', 'active', 'on_hold', 'completed'], 'active'),
    priority: pickEnum(d.priority, ['low', 'medium', 'high', 'urgent'], 'medium'),
    isFreeform: d.isFreeform !== undefined ? Boolean(d.isFreeform) : undefined,
    hasDeadline,
    startDate: String(d.startDate || new Date().toISOString().split('T')[0]),
    initialDueDate: optStr(d.initialDueDate, 32),
    initialDueTime: optStr(d.initialDueTime, 16),
    dueDate: hasDeadline ? (rawDueDate || String(d.startDate || new Date().toISOString().split('T')[0])) : undefined,
    dueTime: hasDeadline ? optStr(d.dueTime, 16) : undefined,
    reminderDays: Number(d.reminderDays ?? 3),
    nearDeadlineMinutes:
      rawNearMins !== undefined ? Math.min(10080, Math.max(0, Math.round(rawNearMins))) : undefined,
    soundAlert: Boolean(d.soundAlert ?? true),
    soundType: (d.soundType as ProjectItem['soundType']) || 'executive_alert',
    actualStartAt: optStr(d.actualStartAt, 64),
    elapsedSeconds: rawElapsed !== undefined ? Math.max(0, Math.round(rawElapsed)) : undefined,
    timerStartedAtMs: optNum(d.timerStartedAtMs),
    archived: d.archived !== undefined ? Boolean(d.archived) : undefined,
    archivedAt: optStr(d.archivedAt, 64),
    completedAt: optStr(d.completedAt, 64),
    reopenedAt: optStr(d.reopenedAt, 64),
    createdAt: tsToIso(d.createdAt),
    updatedAt: tsToIso(d.updatedAt)
  };
}

export function mapWorkChunkDoc(id: string, d: Record<string, unknown>): WorkChunkItem {
  const deps = Array.isArray(d.dependencies) ? clampStrArray(d.dependencies, 30, 128) : undefined;
  return {
    id,
    projectId: String(d.projectId || ''),
    title: String(d.title || 'Work Chunk'),
    description: optStr(d.description, 5000),
    status: pickEnum(d.status, ['todo', 'in_progress', 'blocked', 'completed'], 'todo'),
    priority: pickEnum(d.priority, ['low', 'medium', 'high', 'urgent'], 'medium'),
    startDate: String(d.startDate || new Date().toISOString().split('T')[0]),
    targetEndDate: String(d.targetEndDate || new Date().toISOString().split('T')[0]),
    dependencies: deps && deps.length > 0 ? deps : undefined,
    sortOrder: Math.max(0, Number(d.sortOrder ?? 0)),
    createdAt: tsToIso(d.createdAt),
    updatedAt: tsToIso(d.updatedAt)
  };
}

export function mapProjectTaskDoc(id: string, d: Record<string, unknown>): ProjectTaskItem {
  return {
    id,
    projectId: String(d.projectId || ''),
    workChunkId: optStr(d.workChunkId, 128),
    title: String(d.title || 'Task'),
    description: optStr(d.description, 5000),
    phase: String(d.phase || 'Phase 1: Planning'),
    status: pickEnum(d.status, ['todo', 'in_progress', 'done'], 'todo'),
    priority: pickEnum(d.priority, ['low', 'medium', 'high', 'urgent'], 'medium'),
    scheduledDate: String(d.scheduledDate || new Date().toISOString().split('T')[0]),
    scheduledTime: String(d.scheduledTime || '09:00'),
    dueDate: optStr(d.dueDate, 32),
    dueTime: optStr(d.dueTime, 16),
    timeLimitMinutes: Math.max(1, Number(d.timeLimitMinutes ?? 30)),
    elapsedSeconds: Math.max(0, Number(d.elapsedSeconds ?? 0)),
    timerStartedAtMs: optNum(d.timerStartedAtMs),
    timeLimitAlerted: d.timeLimitAlerted !== undefined ? Boolean(d.timeLimitAlerted) : undefined,
    reminderMinutesBefore: Math.max(0, Number(d.reminderMinutesBefore ?? 10)),
    orderIndex: Number(d.orderIndex ?? 0),
    subtasks: mapSubtaskList(d.subtasks),
    actualStartAt: optStr(d.actualStartAt, 64),
    completedAt: optStr(d.completedAt, 64),
    createdAt: tsToIso(d.createdAt),
    updatedAt: tsToIso(d.updatedAt)
  };
}

export function mapMonthlyGoalDoc(id: string, d: Record<string, unknown>): MonthlyGoalItem {
  const rawMax = optNum(d.ratingMax);
  const rawVal = optNum(d.ratingValue);
  return {
    id,
    year: Math.min(2100, Math.max(2000, Math.round(Number(d.year ?? new Date().getFullYear())))),
    month: Math.min(12, Math.max(1, Math.round(Number(d.month ?? 1)))),
    title: String(d.title || 'Untitled Goal'),
    description: optStr(d.description, 5000),
    richDescription: optStr(d.richDescription, 50000),
    sourceGoalId: optStr(d.sourceGoalId, 128),
    category: pickEnum(d.category, ['career', 'health', 'finance', 'learning', 'personal', 'project', 'other'], 'personal'),
    priority: pickEnum(d.priority, ['low', 'medium', 'high', 'urgent'], 'medium'),
    status: pickEnum(d.status, ['not_started', 'in_progress', 'completed', 'paused'], 'not_started'),
    progress: Math.min(100, Math.max(0, Math.round(Number(d.progress ?? 0)))),
    targetValue: optNum(d.targetValue),
    currentValue: optNum(d.currentValue),
    unit: optStr(d.unit, 40),
    milestones: Array.isArray(d.milestones) ? (d.milestones as string[]) : undefined,
    color: optStr(d.color, 40),
    company: optStr(d.company, 120),
    seriesId: optStr(d.seriesId, 128),
    spanLabel: optStr(d.spanLabel, 80),
    ratingScaleId: optStr(d.ratingScaleId, 128),
    ratingScaleName: optStr(d.ratingScaleName, 100),
    ratingMode: d.ratingMode ? pickEnum(d.ratingMode, ['stars', 'numeric', 'labels'] as const, 'stars') : undefined,
    ratingMax: rawMax !== undefined ? Math.min(100, Math.max(2, Math.round(rawMax))) : undefined,
    ratingLevels: Array.isArray(d.ratingLevels) ? clampStrArray(d.ratingLevels, 20, 60) : undefined,
    ratingValue: rawVal !== undefined ? Math.min(100, Math.max(0, rawVal)) : undefined,
    ratingLabel: optStr(d.ratingLabel, 60),
    completedAt: optStr(d.completedAt, 64),
    createdAt: tsToIso(d.createdAt),
    updatedAt: tsToIso(d.updatedAt)
  };
}

export function mapRatingScaleDoc(id: string, d: Record<string, unknown>): RatingScaleItem {
  const rawMax = Number(d.maxValue ?? 5);
  return {
    id,
    name: String(d.name || 'Custom Scale'),
    mode: pickEnum(d.mode, ['stars', 'numeric', 'labels'], 'stars'),
    maxValue: Number.isFinite(rawMax) ? Math.min(100, Math.max(2, Math.round(rawMax))) : 5,
    levels: clampStrArray(d.levels, 20, 60),
    createdAt: tsToIso(d.createdAt),
    updatedAt: tsToIso(d.updatedAt)
  };
}

export function mapGoalDefinitionDoc(id: string, d: Record<string, unknown>): GoalDefinitionItem {
  const rawMax = optNum(d.ratingMax);
  const rawVal = optNum(d.ratingValue);
  return {
    id,
    title: String(d.title || 'Untitled Goal'),
    richContent: clampStr(d.richContent, 50000, ''),
    company: optStr(d.company, 120),
    category: pickEnum(d.category, ['career', 'health', 'finance', 'learning', 'personal', 'project', 'other'], 'personal'),
    priority: pickEnum(d.priority, ['low', 'medium', 'high', 'urgent'], 'medium'),
    ratingScaleId: optStr(d.ratingScaleId, 128),
    ratingScaleName: optStr(d.ratingScaleName, 100),
    ratingMode: d.ratingMode ? pickEnum(d.ratingMode, ['stars', 'numeric', 'labels'] as const, 'stars') : undefined,
    ratingMax: rawMax !== undefined ? Math.min(100, Math.max(2, Math.round(rawMax))) : undefined,
    ratingLevels: Array.isArray(d.ratingLevels) ? clampStrArray(d.ratingLevels, 20, 60) : undefined,
    ratingValue: rawVal !== undefined ? Math.min(100, Math.max(0, rawVal)) : undefined,
    ratingLabel: optStr(d.ratingLabel, 60),
    createdAt: tsToIso(d.createdAt),
    updatedAt: tsToIso(d.updatedAt)
  };
}

const ARCHIVE_ENTITY_TYPES: readonly ArchiveEntityType[] = [
  'event',
  'task',
  'note',
  'tag',
  'prompt',
  'birthday',
  'contact',
  'subscription',
  'project',
  'work_chunk',
  'project_task',
  'monthly_goal',
  'goal_definition',
  'rating_scale',
  'timer',
  'todo'
];

function sanitizeArchiveValue(val: unknown, depth = 0): unknown {
  if (val === undefined || val === null) return undefined;
  if (typeof val === 'string') return val.length > 50000 ? val.slice(0, 50000) : val;
  if (typeof val === 'number') return Number.isFinite(val) ? val : undefined;
  if (typeof val === 'boolean') return val;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (depth >= 4) return undefined;
  if (Array.isArray(val)) {
    const out: unknown[] = [];
    for (const item of val) {
      const cleaned = sanitizeArchiveValue(item, depth + 1);
      if (cleaned !== undefined) {
        out.push(cleaned);
        if (out.length >= 200) break;
      }
    }
    return out;
  }
  if (typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    if (typeof obj.toDate === 'function') {
      return (obj as { toDate: () => Date }).toDate().toISOString();
    }
    const out: Record<string, unknown> = {};
    let keysCount = 0;
    for (const [k, v] of Object.entries(obj)) {
      if (keysCount >= 40) break;
      const cleaned = sanitizeArchiveValue(v, depth + 1);
      if (cleaned !== undefined) {
        out[k] = cleaned;
        keysCount += 1;
      }
    }
    return out;
  }
  return String(val).slice(0, 1000);
}

function sanitizeArchiveRecord(raw: Record<string, unknown>, fallbackId: string): Record<string, unknown> {
  const cleaned = sanitizeArchiveValue(raw, 0);
  if (cleaned && typeof cleaned === 'object' && !Array.isArray(cleaned) && Object.keys(cleaned).length > 0) {
    return cleaned as Record<string, unknown>;
  }
  return { id: fallbackId };
}

export function mapArchiveDoc(id: string, d: Record<string, unknown>): ArchivedItem {
  const rawItemData =
    d.itemData && typeof d.itemData === 'object' && !Array.isArray(d.itemData)
      ? (d.itemData as Record<string, unknown>)
      : { id: String(d.originalId || id) };
  const rawRelatedChunks = Array.isArray(d.relatedChunks)
    ? (d.relatedChunks.filter(c => c && typeof c === 'object') as WorkChunkItem[])
    : undefined;
  const rawRelated = Array.isArray(d.relatedTasks)
    ? (d.relatedTasks.filter(t => t && typeof t === 'object') as ProjectTaskItem[])
    : undefined;

  return {
    id,
    entityType: pickEnum(d.entityType, ARCHIVE_ENTITY_TYPES, 'event'),
    originalId: String(d.originalId || id),
    title: String(d.title || 'Archived Item'),
    summary: optStr(d.summary, 500),
    archivedAt: String(d.archivedAt || tsToIso(d.createdAt)),
    itemData: rawItemData,
    relatedChunks: rawRelatedChunks && rawRelatedChunks.length > 0 ? rawRelatedChunks : undefined,
    relatedTasks: rawRelated && rawRelated.length > 0 ? rawRelated : undefined,
    createdAt: tsToIso(d.createdAt),
    updatedAt: tsToIso(d.updatedAt)
  };
}


export function mapTimerDoc(id: string, d: Record<string, unknown>): TimerItem {
  const status = pickEnum(d.status, ['idle', 'running', 'paused', 'completed'], 'idle');
  const endTimeMs = optNum(d.endTimeMs);
  let remainingSeconds = Math.max(0, Number(d.remainingSeconds ?? 0));
  if (status === 'running' && endTimeMs) {
    remainingSeconds = Math.max(0, Math.ceil((endTimeMs - Date.now()) / 1000));
  }
  return {
    id,
    label: String(d.label || 'Timer'),
    durationSeconds: Math.max(0, Number(d.durationSeconds ?? 0)),
    remainingSeconds,
    status,
    endTimeMs,
    soundType: (d.soundType as TimerItem['soundType']) || 'executive_alert',
    repeatAlarm: Boolean(d.repeatAlarm),
    completedAt: optStr(d.completedAt, 64),
    createdAt: tsToIso(d.createdAt)
  };
}

function mapTodoSubtaskList(val: unknown): TodoSubtaskItem[] {
  if (!Array.isArray(val) || val.length === 0) return [];
  const out: TodoSubtaskItem[] = [];
  for (let i = 0; i < val.length && out.length < 100; i++) {
    const raw = val[i];
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const title = typeof item.title === 'string' ? item.title.trim().slice(0, 300) : '';
    if (!title) continue;
    out.push({
      id: typeof item.id === 'string' && item.id.trim() ? ensureValidId(item.id, `sub-${i + 1}`) : `sub-${i + 1}`,
      title,
      completed: Boolean(item.completed)
    });
  }
  return out;
}

export function mapTodoDoc(id: string, d: Record<string, unknown>): TodoItem {
  return {
    id,
    title: String(d.title || 'Untitled Todo'),
    details: optStr(d.details, 50000),
    todoType: pickEnum(d.todoType, ['quick', 'long'], 'quick'),
    completed: Boolean(d.completed),
    priority: pickEnum(d.priority, ['low', 'medium', 'high', 'urgent'], 'medium'),
    dueDate: optStr(d.dueDate, 32),
    dueTime: optStr(d.dueTime, 16),
    pinned: Boolean(d.pinned),
    tags: clampStrArray(d.tags, 30, 60),
    subtasks: mapTodoSubtaskList(d.subtasks),
    completedAt: optStr(d.completedAt, 64),
    createdAt: tsToIso(d.createdAt),
    updatedAt: tsToIso(d.updatedAt)
  };
}

export function mapOutlookMessageDoc(id: string, d: Record<string, unknown>): OutlookMessage {
  return {
    id,
    subject: String(d.subject || 'No Subject'),
    senderName: String(d.senderName || ''),
    senderEmail: String(d.senderEmail || ''),
    preview: String(d.preview || ''),
    receivedDateTime: String(d.receivedDateTime || new Date().toISOString()),
    importance: pickEnum(d.importance, ['low', 'normal', 'high'], 'normal'),
    isRead: Boolean(d.isRead),
    hasAttachments: Boolean(d.hasAttachments),
    webLink: optStr(d.webLink, 2000),
    category: d.category ? pickEnum(d.category, ['meeting', 'urgent', 'general', 'task'] as const, 'general') : undefined
  };
}

// --- CRUD Operations ---

export async function saveTagCloud(uid: string, tag: CustomTag): Promise<CustomTag> {
  const id = ensureValidId(tag.id, 'tag');
  await writeEntity(uid, 'tags', id, ({ createdAt, updatedAt }) => ({
    id,
    ownerId: uid,
    name: clampNonEmptyStr(tag.name, 100, 'Tag'),
    color: clampNonEmptyStr(tag.color, 40, '#6366F1'),
    soundType: clampNonEmptyStr(tag.soundType, 40, 'soft_bell'),
    notificationLeadMinutes: Math.min(10080, Math.max(0, Math.round(Number(tag.notificationLeadMinutes ?? 15)))),
    priority: pickEnum(tag.priority, ['low', 'medium', 'high', 'urgent'], 'medium'),
    createdAt,
    updatedAt
  }));
  return { ...tag, id };
}

export async function deleteTagCloud(uid: string, id: string): Promise<void> {
  await removeEntity(uid, 'tags', id);
}

export async function resetTagsToDefaultCloud(uid: string): Promise<void> {
  await Promise.all(DEFAULT_TAGS.map(t => saveTagCloud(uid, t)));
}

export async function saveEventCloud(uid: string, evt: CalendarEvent): Promise<CalendarEvent> {
  const id = ensureValidId(evt.id, 'evt');
  const nowIso = new Date().toISOString();
  const payloadValues = {
    title: clampNonEmptyStr(evt.title, 300, 'Untitled Appointment'),
    description: clampStr(evt.description, 10000, ''),
    startTime: clampNonEmptyStr(evt.startTime, 64, nowIso),
    endTime: clampNonEmptyStr(evt.endTime, 64, nowIso),
    timezone: clampNonEmptyStr(evt.timezone, 100, 'UTC'),
    isAllDay: Boolean(evt.isAllDay),
    recurrence: pickEnum(evt.recurrence, ['none', 'daily', 'workdays', 'weekly', 'biweekly', 'monthly', 'yearly'], 'none'),
    recurUntil: optStr(evt.recurUntil, 64),
    status: pickEnum(evt.status, ['todo', 'scheduled', 'in_progress', 'completed', 'archived'], 'scheduled') as EventStatus,
    location: optStr(evt.location, 500),
    kanbanOrder: Number.isFinite(Number(evt.kanbanOrder)) ? Number(evt.kanbanOrder) : 0,
    tagIds: clampStrArray(evt.tagIds, 50, 128),
    contactIds: evt.contactIds && evt.contactIds.length > 0 ? clampStrArray(evt.contactIds, 50, 128) : undefined
  };

  await writeEntity(uid, 'events', id, ({ createdAt, updatedAt }) => ({
    id,
    ownerId: uid,
    ...payloadValues,
    createdAt,
    updatedAt
  }));

  return { ...evt, id };
}

export async function deleteEventCloud(uid: string, id: string): Promise<void> {
  await removeEntity(uid, 'events', id);
}

export async function savePromptCloud(uid: string, prompt: PromptItem): Promise<PromptItem> {
  const id = ensureValidId(prompt.id, 'prompt');
  await writeEntity(uid, 'prompts', id, ({ createdAt, updatedAt }) => ({
    id,
    ownerId: uid,
    title: clampNonEmptyStr(prompt.title, 300, 'Untitled Prompt'),
    systemPrompt: clampStr(prompt.systemPrompt, 20000, ''),
    userTest: clampStr(prompt.userTest, 20000, ''),
    category: clampStr(prompt.category, 100, 'General'),
    tags: clampStrArray(prompt.tags, 50, 100),
    usageCount: Math.max(0, Math.round(Number(prompt.usageCount ?? 0))),
    favorite: Boolean(prompt.favorite),
    createdAt,
    updatedAt
  }));
  return { ...prompt, id };
}

export async function deletePromptCloud(uid: string, id: string): Promise<void> {
  await removeEntity(uid, 'prompts', id);
}

export async function saveTaskCloud(uid: string, task: Partial<TaskItem>): Promise<TaskItem> {
  const id = ensureValidId(task.id, 'tsk');
  const nowIso = new Date().toISOString();
  const status = pickEnum(task.status, ['todo', 'scheduled', 'in_progress', 'completed', 'archived'], 'todo');
  const resolved: TaskItem = {
    id,
    title: clampNonEmptyStr(task.title, 300, 'Untitled Task'),
    dueDate: optStr(task.dueDate, 64),
    status,
    tagId: optStr(task.tagId, 128),
    priority: pickEnum(task.priority, ['low', 'medium', 'high', 'urgent'], 'medium'),
    notes: optStr(task.notes, 10000),
    recurrence: task.recurrence
      ? pickEnum(task.recurrence, ['none', 'daily', 'workdays', 'weekly', 'biweekly', 'monthly', 'yearly'] as const, 'none')
      : 'none',
    completedAt: status === 'completed' ? optStr(task.completedAt, 64) || nowIso : optStr(task.completedAt, 64),
    createdAt: task.createdAt || nowIso
  };

  await writeEntity(uid, 'tasks', id, ({ createdAt, updatedAt }) => ({
    id,
    ownerId: uid,
    title: resolved.title,
    dueDate: resolved.dueDate,
    status: resolved.status,
    tagId: resolved.tagId,
    priority: resolved.priority,
    notes: resolved.notes,
    recurrence: resolved.recurrence,
    completedAt: resolved.completedAt,
    createdAt,
    updatedAt
  }));

  return resolved;
}

export async function deleteTaskCloud(uid: string, id: string): Promise<void> {
  await removeEntity(uid, 'tasks', id);
}

export async function saveNoteCloud(uid: string, note: Partial<NoteItem>): Promise<NoteItem> {
  const id = ensureValidId(note.id, 'note');
  const nowIso = new Date().toISOString();
  const resolved: NoteItem = {
    id,
    title: clampNonEmptyStr(note.title, 300, 'Untitled Note'),
    content: clampStr(note.content, 100000, ''),
    type: pickEnum(note.type, ['document', 'sticky'], 'sticky'),
    color: pickEnum(note.color, ['yellow', 'green', 'blue', 'pink', 'purple', 'orange', 'dark'], 'yellow'),
    pinned: Boolean(note.pinned),
    tags: clampStrArray(note.tags, 50, 100),
    contactIds: note.contactIds && note.contactIds.length > 0 ? clampStrArray(note.contactIds, 50, 128) : undefined,
    archived: Boolean(note.archived),
    posX: optNum(note.posX),
    posY: optNum(note.posY),
    width: optNum(note.width),
    height: optNum(note.height),
    createdAt: note.createdAt || nowIso,
    updatedAt: nowIso
  };

  await writeEntity(uid, 'notes', id, ({ createdAt, updatedAt }) => ({
    id,
    ownerId: uid,
    title: resolved.title,
    content: resolved.content,
    type: resolved.type,
    color: resolved.color,
    pinned: resolved.pinned,
    tags: resolved.tags,
    contactIds: resolved.contactIds,
    archived: resolved.archived,
    posX: resolved.posX,
    posY: resolved.posY,
    width: resolved.width,
    height: resolved.height,
    createdAt,
    updatedAt
  }));

  return resolved;
}

export async function deleteNoteCloud(uid: string, id: string): Promise<void> {
  await removeEntity(uid, 'notes', id);
}

export async function saveBirthdayCloud(
  uid: string,
  b: BirthdayItem,
  syncCalendarEvent = true
): Promise<BirthdayItem> {
  const id = ensureValidId(b.id, 'bday');
  const calendarEventId = ensureValidId(b.calendarEventId || `evt-bday-${id}`, 'evt');
  const nowIso = new Date().toISOString();

  const resolved: BirthdayItem = {
    ...b,
    id,
    name: clampNonEmptyStr(b.name, 200, 'Birthday'),
    birthDate: clampNonEmptyStr(b.birthDate, 32, '01-01'),
    birthYear: optNum(b.birthYear),
    relationship: pickEnum(b.relationship, ['family', 'friend', 'colleague', 'partner', 'vip', 'other'], 'friend'),
    notes: optStr(b.notes, 5000),
    leadDays: Math.max(0, Math.round(Number(b.leadDays ?? 1))),
    soundAlert: Boolean(b.soundAlert ?? true),
    soundType: clampNonEmptyStr(b.soundType, 40, 'celestial_harp') as BirthdayItem['soundType'],
    calendarEventId,
    contactId: optStr(b.contactId, 128) ? ensureValidId(b.contactId, 'cont') : undefined,
    wishedYear: optNum(b.wishedYear),
    createdAt: b.createdAt || nowIso,
    updatedAt: nowIso
  };

  await writeEntity(uid, 'birthdays', id, ({ createdAt, updatedAt }) => ({
    id,
    ownerId: uid,
    name: resolved.name,
    birthDate: resolved.birthDate,
    birthYear: resolved.birthYear,
    relationship: resolved.relationship,
    notes: resolved.notes,
    leadDays: resolved.leadDays,
    soundAlert: resolved.soundAlert,
    soundType: resolved.soundType,
    calendarEventId: resolved.calendarEventId,
    contactId: resolved.contactId,
    wishedYear: resolved.wishedYear,
    createdAt,
    updatedAt
  }));

  if (syncCalendarEvent) {
    try {
      const parts = resolved.birthDate.split('-');
      const month = (parts.length === 3 ? parts[1] : parts[0]) || '01';
      const day = (parts.length === 3 ? parts[2] : parts[1]) || '01';
      const currentYear = new Date().getFullYear();
      const isoDate = `${currentYear}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
      const turningAge = resolved.birthYear ? currentYear - resolved.birthYear : null;
      const title = turningAge ? `🎂 ${resolved.name}'s Birthday (${turningAge})` : `🎂 ${resolved.name}'s Birthday`;

      await saveEventCloud(uid, {
        id: calendarEventId,
        title,
        description: `Birthday celebration for ${resolved.name} (${resolved.relationship}).${resolved.notes ? `\nNotes & Gift Ideas: ${resolved.notes}` : ''}`,
        startTime: `${isoDate}T09:00:00.000Z`,
        endTime: `${isoDate}T10:00:00.000Z`,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        isAllDay: true,
        recurrence: 'yearly',
        status: 'scheduled',
        location: 'Celebration 🎈',
        kanbanOrder: 0,
        tagIds: ['tag-birthday'],
        contactIds: resolved.contactId ? [resolved.contactId] : undefined,
        createdAt: resolved.createdAt,
        updatedAt: nowIso
      });
    } catch (err) {
      console.warn('Auto-sync calendar event for birthday failed:', err);
    }
  }

  return resolved;
}

export async function deleteBirthdayCloud(uid: string, bday: BirthdayItem): Promise<void> {
  const bdayId = ensureValidId(bday.id, 'bday');
  if (bday.calendarEventId) {
    await removeEntity(uid, 'events', bday.calendarEventId).catch(() => {});
  }
  await removeEntity(uid, 'events', `evt-bday-${bdayId}`).catch(() => {});
  await removeEntity(uid, 'birthdays', bdayId);
}

export async function saveContactCloud(
  uid: string,
  c: ContactItem,
  existingBirthdays: BirthdayItem[] = [],
  syncBirthday = true
): Promise<ContactItem> {
  const id = ensureValidId(c.id, 'cont');
  const nowIso = new Date().toISOString();
  const resolved: ContactItem = {
    ...c,
    id,
    name: clampNonEmptyStr(c.name, 200, 'Unnamed Contact'),
    email: optStr(c.email, 320),
    phone: optStr(c.phone, 64),
    company: optStr(c.company, 200),
    role: optStr(c.role, 200),
    category: pickEnum(c.category, ['client', 'colleague', 'friend', 'family', 'partner', 'vip', 'vendor', 'other'], 'other'),
    birthday: optStr(c.birthday, 32),
    birthYear: optNum(c.birthYear),
    address: optStr(c.address, 500),
    notes: optStr(c.notes, 10000),
    avatarColor: optStr(c.avatarColor, 40) || '#3B82F6',
    tags: clampStrArray(c.tags, 50, 100),
    favorite: Boolean(c.favorite),
    createdAt: c.createdAt || nowIso,
    updatedAt: nowIso
  };

  await writeEntity(uid, 'contacts', id, ({ createdAt, updatedAt }) => ({
    id,
    ownerId: uid,
    name: resolved.name,
    email: resolved.email,
    phone: resolved.phone,
    company: resolved.company,
    role: resolved.role,
    category: resolved.category,
    birthday: resolved.birthday,
    birthYear: resolved.birthYear,
    address: resolved.address,
    notes: resolved.notes,
    avatarColor: resolved.avatarColor,
    tags: resolved.tags,
    favorite: resolved.favorite,
    createdAt,
    updatedAt
  }));

  if (syncBirthday && resolved.birthday) {
    const linked = existingBirthdays.find(b => b.contactId === id);
    const bdayId = linked?.id || `bday-c-${id}`;
    await saveBirthdayCloud(
      uid,
      {
        id: bdayId,
        name: resolved.name,
        birthDate: resolved.birthday,
        birthYear: resolved.birthYear,
        relationship:
          resolved.category === 'family' || resolved.category === 'friend' || resolved.category === 'colleague'
            ? resolved.category
            : 'friend',
        contactId: id,
        notes: `Linked Contact: ${resolved.name}${resolved.phone ? ` • Tel: ${resolved.phone}` : ''}${resolved.email ? ` • Email: ${resolved.email}` : ''}`,
        leadDays: linked?.leadDays ?? 1,
        soundAlert: linked?.soundAlert ?? true,
        soundType: linked?.soundType ?? 'celestial_harp',
        wishedYear: linked?.wishedYear,
        createdAt: linked?.createdAt || nowIso,
        updatedAt: nowIso
      },
      true
    );
  }

  return resolved;
}

export async function deleteContactCloud(uid: string, id: string): Promise<void> {
  await removeEntity(uid, 'contacts', id);
}

export async function saveSubscriptionCloud(uid: string, sub: SubscriptionItem): Promise<SubscriptionItem> {
  const id = ensureValidId(sub.id, 'sub');
  const nowIso = new Date().toISOString();
  const resolved: SubscriptionItem = {
    ...sub,
    id,
    name: clampNonEmptyStr(sub.name, 200, 'Untitled Subscription'),
    vendor: optStr(sub.vendor, 200),
    cost: Math.max(0, Number(sub.cost ?? 0)),
    currency: clampNonEmptyStr(sub.currency, 16, 'USD'),
    billingCycle: pickEnum(sub.billingCycle, ['weekly', 'monthly', 'quarterly', 'yearly'], 'monthly'),
    nextBillingDate: clampNonEmptyStr(sub.nextBillingDate, 32, nowIso.split('T')[0]),
    startDate: optStr(sub.startDate, 32),
    status: pickEnum(sub.status, ['active', 'trial', 'paused', 'cancelled'], 'active'),
    category: pickEnum(sub.category, ['software', 'cloud', 'media', 'productivity', 'finance', 'security', 'utilities', 'other'], 'other'),
    autoRenew: sub.autoRenew !== undefined ? Boolean(sub.autoRenew) : true,
    cancelBeforeRenewal: sub.cancelBeforeRenewal !== undefined ? Boolean(sub.cancelBeforeRenewal) : undefined,
    attentionDate: optStr(sub.attentionDate, 32),
    attentionNote: optStr(sub.attentionNote, 500),
    reminderDays: Math.max(0, Math.round(Number(sub.reminderDays ?? 3))),
    paymentMethod: optStr(sub.paymentMethod, 200),
    url: optStr(sub.url, 1000),
    notes: optStr(sub.notes, 5000),
    color: optStr(sub.color, 40) || '#6366F1',
    calendarEventId: optStr(sub.calendarEventId, 128),
    createdAt: sub.createdAt || nowIso,
    updatedAt: nowIso
  };

  await writeEntity(uid, 'subscriptions', id, ({ createdAt, updatedAt }) => ({
    id,
    ownerId: uid,
    name: resolved.name,
    vendor: resolved.vendor,
    cost: resolved.cost,
    currency: resolved.currency,
    billingCycle: resolved.billingCycle,
    nextBillingDate: resolved.nextBillingDate,
    startDate: resolved.startDate,
    status: resolved.status,
    category: resolved.category,
    autoRenew: resolved.autoRenew,
    cancelBeforeRenewal: resolved.cancelBeforeRenewal,
    attentionDate: resolved.attentionDate,
    attentionNote: resolved.attentionNote,
    reminderDays: resolved.reminderDays,
    paymentMethod: resolved.paymentMethod,
    url: resolved.url,
    notes: resolved.notes,
    color: resolved.color,
    calendarEventId: resolved.calendarEventId,
    createdAt,
    updatedAt
  }));

  return resolved;
}

export async function deleteSubscriptionCloud(uid: string, id: string): Promise<void> {
  await removeEntity(uid, 'subscriptions', id);
}

export async function renewSubscriptionCloud(uid: string, existing: SubscriptionItem): Promise<SubscriptionItem> {
  const [y, m, d] = existing.nextBillingDate.split('-').map(Number);
  const nextDate = new Date(y, (m || 1) - 1, d || 1);

  if (existing.billingCycle === 'weekly') {
    nextDate.setDate(nextDate.getDate() + 7);
  } else if (existing.billingCycle === 'monthly') {
    nextDate.setMonth(nextDate.getMonth() + 1);
  } else if (existing.billingCycle === 'quarterly') {
    nextDate.setMonth(nextDate.getMonth() + 3);
  } else if (existing.billingCycle === 'yearly') {
    nextDate.setFullYear(nextDate.getFullYear() + 1);
  }

  const yyyy = nextDate.getFullYear();
  const mm = String(nextDate.getMonth() + 1).padStart(2, '0');
  const dd = String(nextDate.getDate()).padStart(2, '0');

  return saveSubscriptionCloud(uid, {
    ...existing,
    status: existing.status === 'trial' ? 'active' : existing.status,
    nextBillingDate: `${yyyy}-${mm}-${dd}`
  });
}

export async function saveProjectCloud(uid: string, project: ProjectItem): Promise<ProjectItem> {
  const id = ensureValidId(project.id, 'proj');
  const today = new Date().toISOString().split('T')[0];
  const nowIso = new Date().toISOString();
  const cleanObjectives = project.objectives && project.objectives.length > 0
    ? clampStrArray(project.objectives, 20, 300)
    : undefined;

  const nextStatus = pickEnum(project.status, ['planning', 'active', 'on_hold', 'completed'], 'active');
  const hasDeadline =
    project.hasDeadline !== undefined ? Boolean(project.hasDeadline) : Boolean(project.dueDate);
  const resolvedDueDate = hasDeadline ? clampNonEmptyStr(project.dueDate, 32, today) : undefined;
  const resolvedDueTime = hasDeadline ? optStr(project.dueTime, 16) : undefined;
  const resolvedNearMins =
    hasDeadline && project.nearDeadlineMinutes !== undefined && Number.isFinite(project.nearDeadlineMinutes)
      ? Math.min(10080, Math.max(0, Math.round(Number(project.nearDeadlineMinutes))))
      : undefined;
  const resolvedElapsed =
    project.elapsedSeconds !== undefined && Number.isFinite(project.elapsedSeconds)
      ? Math.max(0, Math.round(Number(project.elapsedSeconds)))
      : undefined;
  const resolvedTimerStart =
    nextStatus !== 'completed' &&
    !project.archived &&
    project.timerStartedAtMs !== undefined &&
    Number.isFinite(project.timerStartedAtMs)
      ? Math.round(Number(project.timerStartedAtMs))
      : undefined;

  const resolved: ProjectItem = {
    ...project,
    id,
    name: clampNonEmptyStr(project.name, 200, 'Untitled Project'),
    description: optStr(project.description, 5000),
    objectives: cleanObjectives && cleanObjectives.length > 0 ? cleanObjectives : undefined,
    color: clampNonEmptyStr(project.color, 40, '#6366F1'),
    status: nextStatus,
    priority: pickEnum(project.priority, ['low', 'medium', 'high', 'urgent'], 'medium'),
    isFreeform: project.isFreeform !== undefined ? Boolean(project.isFreeform) : undefined,
    hasDeadline,
    startDate: clampNonEmptyStr(project.startDate, 32, today),
    initialDueDate: optStr(project.initialDueDate, 32),
    initialDueTime: optStr(project.initialDueTime, 16),
    dueDate: resolvedDueDate,
    dueTime: resolvedDueTime,
    reminderDays: Math.max(0, Math.round(Number(project.reminderDays ?? 3))),
    nearDeadlineMinutes: resolvedNearMins,
    soundAlert: Boolean(project.soundAlert ?? true),
    soundType: clampNonEmptyStr(project.soundType, 40, 'executive_alert') as ProjectItem['soundType'],
    actualStartAt: optStr(project.actualStartAt, 64),
    elapsedSeconds: resolvedElapsed,
    timerStartedAtMs: resolvedTimerStart,
    archived: project.archived !== undefined ? Boolean(project.archived) : undefined,
    archivedAt: project.archived ? (optStr(project.archivedAt, 64) || nowIso) : undefined,
    completedAt: nextStatus === 'completed' ? (optStr(project.completedAt, 64) || nowIso) : undefined,
    reopenedAt: optStr(project.reopenedAt, 64),
    createdAt: project.createdAt || nowIso,
    updatedAt: nowIso
  };

  await writeEntity(uid, 'projects', id, ({ createdAt, updatedAt }) => ({
    id,
    ownerId: uid,
    name: resolved.name,
    description: resolved.description,
    objectives: resolved.objectives,
    color: resolved.color,
    status: resolved.status,
    priority: resolved.priority,
    isFreeform: resolved.isFreeform,
    hasDeadline: resolved.hasDeadline,
    startDate: resolved.startDate,
    initialDueDate: resolved.initialDueDate,
    initialDueTime: resolved.initialDueTime,
    dueDate: resolved.dueDate,
    dueTime: resolved.dueTime,
    reminderDays: resolved.reminderDays,
    nearDeadlineMinutes: resolved.nearDeadlineMinutes,
    soundAlert: resolved.soundAlert,
    soundType: resolved.soundType,
    actualStartAt: resolved.actualStartAt,
    elapsedSeconds: resolved.elapsedSeconds,
    timerStartedAtMs: resolved.timerStartedAtMs,
    archived: resolved.archived,
    archivedAt: resolved.archivedAt,
    completedAt: resolved.completedAt,
    reopenedAt: resolved.reopenedAt,
    createdAt,
    updatedAt
  }));

  return resolved;
}

export async function deleteProjectCloud(
  uid: string,
  projectId: string,
  childTasks: ProjectTaskItem[],
  childChunks: WorkChunkItem[] = []
): Promise<void> {
  const validProjectId = ensureValidId(projectId, 'proj');
  const matchingTasks = childTasks.filter(t => t.projectId === projectId || t.projectId === validProjectId);
  const matchingChunks = childChunks.filter(c => c.projectId === projectId || c.projectId === validProjectId);
  await Promise.all([
    ...matchingTasks.map(t => deleteProjectTaskCloud(uid, t.id)),
    ...matchingChunks.map(c => removeEntity(uid, 'workChunks', c.id))
  ]);
  await removeEntity(uid, 'projects', validProjectId);
}

export async function saveWorkChunkCloud(uid: string, chunk: WorkChunkItem): Promise<WorkChunkItem> {
  const id = ensureValidId(chunk.id, 'chk');
  const projectId = ensureValidId(chunk.projectId, 'proj');
  const today = new Date().toISOString().split('T')[0];
  const nowIso = new Date().toISOString();
  const cleanDeps = chunk.dependencies && chunk.dependencies.length > 0
    ? clampStrArray(chunk.dependencies, 30, 128)
        .map(d => ensureValidId(d, 'chk'))
        .filter(d => d !== id)
    : undefined;

  const resolved: WorkChunkItem = {
    ...chunk,
    id,
    projectId,
    title: clampNonEmptyStr(chunk.title, 200, 'Work Chunk'),
    description: optStr(chunk.description, 5000),
    status: pickEnum(chunk.status, ['todo', 'in_progress', 'blocked', 'completed'], 'todo'),
    priority: pickEnum(chunk.priority, ['low', 'medium', 'high', 'urgent'], 'medium'),
    startDate: clampNonEmptyStr(chunk.startDate, 32, today),
    targetEndDate: clampNonEmptyStr(chunk.targetEndDate, 32, today),
    dependencies: cleanDeps && cleanDeps.length > 0 ? cleanDeps : undefined,
    sortOrder: Math.max(0, Math.round(Number(chunk.sortOrder ?? 0))),
    createdAt: chunk.createdAt || nowIso,
    updatedAt: nowIso
  };

  await writeEntity(uid, 'workChunks', id, ({ createdAt, updatedAt }) => ({
    id,
    ownerId: uid,
    projectId: resolved.projectId,
    title: resolved.title,
    description: resolved.description,
    status: resolved.status,
    priority: resolved.priority,
    startDate: resolved.startDate,
    targetEndDate: resolved.targetEndDate,
    dependencies: resolved.dependencies,
    sortOrder: resolved.sortOrder,
    createdAt,
    updatedAt
  }));

  return resolved;
}

export async function reorderWorkChunksCloud(uid: string, orderedChunks: WorkChunkItem[]): Promise<void> {
  await Promise.all(orderedChunks.map(c => saveWorkChunkCloud(uid, c)));
}

export async function deleteWorkChunkCloud(
  uid: string,
  chunkId: string,
  childTasks: ProjectTaskItem[] = []
): Promise<void> {
  const validChunkId = ensureValidId(chunkId, 'chk');
  const matchingTasks = childTasks.filter(t => t.workChunkId === chunkId || t.workChunkId === validChunkId);
  await Promise.all(matchingTasks.map(t => deleteProjectTaskCloud(uid, t.id)));
  await removeEntity(uid, 'workChunks', validChunkId);
}

export async function saveProjectTaskCloud(uid: string, task: ProjectTaskItem): Promise<ProjectTaskItem> {
  const id = ensureValidId(task.id, 'ptsk');
  const projectId = ensureValidId(task.projectId, 'proj');
  const workChunkId = optStr(task.workChunkId, 128) ? ensureValidId(task.workChunkId, 'chk') : undefined;
  const today = new Date().toISOString().split('T')[0];
  const nowIso = new Date().toISOString();
  const cleanSubtasks = mapSubtaskList(task.subtasks)?.map((s, idx) => ({
    id: ensureValidId(s.id, `sub-${idx + 1}`),
    title: clampNonEmptyStr(s.title, 300, 'Subtask'),
    completed: Boolean(s.completed)
  }));

  const resolved: ProjectTaskItem = {
    ...task,
    id,
    projectId,
    workChunkId,
    title: clampNonEmptyStr(task.title, 300, 'Project Task'),
    description: optStr(task.description, 5000),
    phase: clampNonEmptyStr(task.phase, 150, 'Phase 1: Execution'),
    status: pickEnum(task.status, ['todo', 'in_progress', 'done'], 'todo'),
    priority: pickEnum(task.priority, ['low', 'medium', 'high', 'urgent'], 'medium'),
    scheduledDate: clampNonEmptyStr(task.scheduledDate, 32, today),
    scheduledTime: clampNonEmptyStr(task.scheduledTime, 16, '09:00'),
    dueDate: optStr(task.dueDate, 32),
    dueTime: optStr(task.dueTime, 16),
    timeLimitMinutes: Math.max(1, Number(task.timeLimitMinutes ?? 30)),
    elapsedSeconds: Math.max(0, Number(task.elapsedSeconds ?? 0)),
    timerStartedAtMs: optNum(task.timerStartedAtMs),
    timeLimitAlerted: task.timeLimitAlerted !== undefined ? Boolean(task.timeLimitAlerted) : undefined,
    reminderMinutesBefore: Math.max(0, Number(task.reminderMinutesBefore ?? 10)),
    orderIndex: Number.isFinite(Number(task.orderIndex)) ? Number(task.orderIndex) : 0,
    subtasks: cleanSubtasks && cleanSubtasks.length > 0 ? cleanSubtasks : undefined,
    actualStartAt: optStr(task.actualStartAt, 64),
    completedAt: optStr(task.completedAt, 64),
    createdAt: task.createdAt || nowIso,
    updatedAt: nowIso
  };

  await writeEntity(uid, 'projectTasks', id, ({ createdAt, updatedAt }) => ({
    id,
    ownerId: uid,
    projectId: resolved.projectId,
    workChunkId: resolved.workChunkId,
    title: resolved.title,
    description: resolved.description,
    phase: resolved.phase,
    status: resolved.status,
    priority: resolved.priority,
    scheduledDate: resolved.scheduledDate,
    scheduledTime: resolved.scheduledTime,
    dueDate: resolved.dueDate,
    dueTime: resolved.dueTime,
    timeLimitMinutes: resolved.timeLimitMinutes,
    elapsedSeconds: resolved.elapsedSeconds,
    timerStartedAtMs: resolved.timerStartedAtMs,
    timeLimitAlerted: resolved.timeLimitAlerted,
    reminderMinutesBefore: resolved.reminderMinutesBefore,
    orderIndex: resolved.orderIndex,
    subtasks: resolved.subtasks,
    actualStartAt: resolved.actualStartAt,
    completedAt: resolved.completedAt,
    createdAt,
    updatedAt
  }));

  return resolved;
}

export async function deleteProjectTaskCloud(uid: string, id: string): Promise<void> {
  await removeEntity(uid, 'projectTasks', id);
}

export async function saveMonthlyGoalCloud(uid: string, goal: MonthlyGoalItem): Promise<MonthlyGoalItem> {
  const id = ensureValidId(goal.id, 'goal');
  const nowIso = new Date().toISOString();
  const status = pickEnum(goal.status, ['not_started', 'in_progress', 'completed', 'paused'], 'not_started');
  const clampedProgress = status === 'completed'
    ? 100
    : Math.min(100, Math.max(0, Math.round(Number(goal.progress ?? 0))));
  const cleanMilestones = goal.milestones && goal.milestones.length > 0
    ? clampStrArray(goal.milestones, 20, 200)
    : undefined;
  const cleanRatingMax = optNum(goal.ratingMax);
  const cleanRatingVal = optNum(goal.ratingValue);
  const cleanRatingLevels =
    goal.ratingLevels && goal.ratingLevels.length > 0
      ? clampStrArray(goal.ratingLevels, 20, 60)
      : undefined;

  const resolved: MonthlyGoalItem = {
    ...goal,
    id,
    year: Math.min(2100, Math.max(2000, Math.round(Number(goal.year ?? new Date().getFullYear())))),
    month: Math.min(12, Math.max(1, Math.round(Number(goal.month ?? 1)))),
    title: clampNonEmptyStr(goal.title, 300, 'Untitled Goal'),
    description: optStr(goal.description, 5000),
    richDescription: optStr(goal.richDescription, 50000),
    sourceGoalId: optStr(goal.sourceGoalId, 128),
    category: pickEnum(goal.category, ['career', 'health', 'finance', 'learning', 'personal', 'project', 'other'], 'personal'),
    priority: pickEnum(goal.priority, ['low', 'medium', 'high', 'urgent'], 'medium'),
    status,
    progress: clampedProgress,
    targetValue: optNum(goal.targetValue),
    currentValue: optNum(goal.currentValue),
    unit: optStr(goal.unit, 40),
    milestones: cleanMilestones,
    color: optStr(goal.color, 40) || '#6366F1',
    company: optStr(goal.company, 120),
    seriesId: optStr(goal.seriesId, 128),
    spanLabel: optStr(goal.spanLabel, 80),
    ratingScaleId: optStr(goal.ratingScaleId, 128),
    ratingScaleName: optStr(goal.ratingScaleName, 100),
    ratingMode: goal.ratingMode ? pickEnum(goal.ratingMode, ['stars', 'numeric', 'labels'] as const, 'stars') : undefined,
    ratingMax: cleanRatingMax !== undefined ? Math.min(100, Math.max(2, Math.round(cleanRatingMax))) : undefined,
    ratingLevels: cleanRatingLevels,
    ratingValue: cleanRatingVal !== undefined ? Math.min(100, Math.max(0, cleanRatingVal)) : undefined,
    ratingLabel: optStr(goal.ratingLabel, 60),
    completedAt: status === 'completed' ? (optStr(goal.completedAt, 64) || nowIso) : undefined,
    createdAt: goal.createdAt || nowIso,
    updatedAt: nowIso
  };

  await writeEntity(uid, 'monthlyGoals', id, ({ createdAt, updatedAt }) => ({
    id,
    ownerId: uid,
    year: resolved.year,
    month: resolved.month,
    title: resolved.title,
    description: resolved.description,
    richDescription: resolved.richDescription,
    sourceGoalId: resolved.sourceGoalId,
    category: resolved.category,
    priority: resolved.priority,
    status: resolved.status,
    progress: resolved.progress,
    targetValue: resolved.targetValue,
    currentValue: resolved.currentValue,
    unit: resolved.unit,
    milestones: resolved.milestones,
    color: resolved.color,
    company: resolved.company,
    seriesId: resolved.seriesId,
    spanLabel: resolved.spanLabel,
    ratingScaleId: resolved.ratingScaleId,
    ratingScaleName: resolved.ratingScaleName,
    ratingMode: resolved.ratingMode,
    ratingMax: resolved.ratingMax,
    ratingLevels: resolved.ratingLevels,
    ratingValue: resolved.ratingValue,
    ratingLabel: resolved.ratingLabel,
    completedAt: resolved.completedAt,
    createdAt,
    updatedAt
  }));

  return resolved;
}

export async function deleteMonthlyGoalCloud(uid: string, id: string): Promise<void> {
  await removeEntity(uid, 'monthlyGoals', id);
}

export async function saveRatingScaleCloud(uid: string, scale: RatingScaleItem): Promise<RatingScaleItem> {
  const id = ensureValidId(scale.id, 'rscale');
  const nowIso = new Date().toISOString();
  const mode = pickEnum(scale.mode, ['stars', 'numeric', 'labels'], 'stars');
  const cleanLevels = clampStrArray(scale.levels, 20, 60);
  const rawMax = Number(scale.maxValue ?? (mode === 'labels' ? Math.max(2, cleanLevels.length) : 5));
  const maxValue = Number.isFinite(rawMax)
    ? Math.min(100, Math.max(2, Math.round(rawMax)))
    : 5;

  const resolved: RatingScaleItem = {
    id,
    name: clampNonEmptyStr(scale.name, 100, 'Custom Rating'),
    mode,
    maxValue,
    levels: cleanLevels,
    createdAt: scale.createdAt || nowIso,
    updatedAt: nowIso
  };

  await writeEntity(uid, 'ratingScales', id, ({ createdAt, updatedAt }) => ({
    id,
    ownerId: uid,
    name: resolved.name,
    mode: resolved.mode,
    maxValue: resolved.maxValue,
    levels: resolved.levels,
    createdAt,
    updatedAt
  }));

  return resolved;
}

export async function deleteRatingScaleCloud(uid: string, id: string): Promise<void> {
  await removeEntity(uid, 'ratingScales', id);
}

export async function saveGoalDefinitionCloud(uid: string, def: GoalDefinitionItem): Promise<GoalDefinitionItem> {
  const id = ensureValidId(def.id, 'gdef');
  const nowIso = new Date().toISOString();
  const cleanRatingMax = optNum(def.ratingMax);
  const cleanRatingVal = optNum(def.ratingValue);
  const cleanRatingLevels =
    def.ratingLevels && def.ratingLevels.length > 0
      ? clampStrArray(def.ratingLevels, 20, 60)
      : undefined;

  const resolved: GoalDefinitionItem = {
    id,
    title: clampNonEmptyStr(def.title, 300, 'Untitled Goal'),
    richContent: clampStr(def.richContent, 50000, ''),
    company: optStr(def.company, 120),
    category: pickEnum(def.category, ['career', 'health', 'finance', 'learning', 'personal', 'project', 'other'], 'personal'),
    priority: pickEnum(def.priority, ['low', 'medium', 'high', 'urgent'], 'medium'),
    ratingScaleId: optStr(def.ratingScaleId, 128),
    ratingScaleName: optStr(def.ratingScaleName, 100),
    ratingMode: def.ratingMode ? pickEnum(def.ratingMode, ['stars', 'numeric', 'labels'] as const, 'stars') : undefined,
    ratingMax: cleanRatingMax !== undefined ? Math.min(100, Math.max(2, Math.round(cleanRatingMax))) : undefined,
    ratingLevels: cleanRatingLevels,
    ratingValue: cleanRatingVal !== undefined ? Math.min(100, Math.max(0, cleanRatingVal)) : undefined,
    ratingLabel: optStr(def.ratingLabel, 60),
    createdAt: def.createdAt || nowIso,
    updatedAt: nowIso
  };

  await writeEntity(uid, 'goalDefinitions', id, ({ createdAt, updatedAt }) => ({
    id,
    ownerId: uid,
    title: resolved.title,
    richContent: resolved.richContent,
    company: resolved.company,
    category: resolved.category,
    priority: resolved.priority,
    ratingScaleId: resolved.ratingScaleId,
    ratingScaleName: resolved.ratingScaleName,
    ratingMode: resolved.ratingMode,
    ratingMax: resolved.ratingMax,
    ratingLevels: resolved.ratingLevels,
    ratingValue: resolved.ratingValue,
    ratingLabel: resolved.ratingLabel,
    createdAt,
    updatedAt
  }));

  return resolved;
}

export async function deleteGoalDefinitionCloud(uid: string, id: string): Promise<void> {
  await removeEntity(uid, 'goalDefinitions', id);
}

export async function saveArchiveItemCloud(uid: string, item: ArchivedItem): Promise<ArchivedItem> {
  const id = ensureValidId(item.id, 'arc');
  const originalId = ensureValidId(item.originalId, 'item');
  const nowIso = new Date().toISOString();
  const entityType = pickEnum(item.entityType, ARCHIVE_ENTITY_TYPES, 'event');
  const cleanItemData = sanitizeArchiveRecord(item.itemData || {}, originalId);
  const cleanRelatedChunks =
    Array.isArray(item.relatedChunks) && item.relatedChunks.length > 0
      ? item.relatedChunks
          .slice(0, 100)
          .map(rc => sanitizeArchiveRecord(rc as unknown as Record<string, unknown>, rc.id || 'chk'))
      : undefined;
  const cleanRelatedTasks =
    Array.isArray(item.relatedTasks) && item.relatedTasks.length > 0
      ? item.relatedTasks
          .slice(0, 200)
          .map(rt => sanitizeArchiveRecord(rt as unknown as Record<string, unknown>, rt.id || 'ptask'))
      : undefined;

  const resolved: ArchivedItem = {
    id,
    entityType,
    originalId,
    title: clampNonEmptyStr(item.title, 300, 'Archived Item'),
    summary: optStr(item.summary, 500),
    archivedAt: clampNonEmptyStr(item.archivedAt, 64, nowIso),
    itemData: cleanItemData,
    relatedChunks: cleanRelatedChunks as unknown as WorkChunkItem[] | undefined,
    relatedTasks: cleanRelatedTasks as unknown as ProjectTaskItem[] | undefined,
    createdAt: item.createdAt || nowIso,
    updatedAt: nowIso
  };

  await writeEntity(uid, 'archive', id, ({ createdAt, updatedAt }) => ({
    id,
    ownerId: uid,
    entityType: resolved.entityType,
    originalId: resolved.originalId,
    title: resolved.title,
    summary: resolved.summary,
    archivedAt: resolved.archivedAt,
    itemData: resolved.itemData,
    relatedChunks: cleanRelatedChunks,
    relatedTasks: cleanRelatedTasks,
    createdAt,
    updatedAt
  }));

  return resolved;
}

export async function deleteArchiveItemCloud(uid: string, id: string): Promise<void> {
  await removeEntity(uid, 'archive', id);
}

export async function saveTimerCloud(uid: string, timer: TimerItem): Promise<TimerItem> {
  const id = ensureValidId(timer.id, 'timer');
  const resolved: TimerItem = {
    ...timer,
    id,
    label: clampNonEmptyStr(timer.label, 200, 'Timer'),
    durationSeconds: Math.max(0, Math.round(Number(timer.durationSeconds ?? 0))),
    remainingSeconds: Math.max(0, Math.round(Number(timer.remainingSeconds ?? 0))),
    status: pickEnum(timer.status, ['idle', 'running', 'paused', 'completed'], 'idle'),
    endTimeMs: optNum(timer.endTimeMs),
    soundType: clampNonEmptyStr(timer.soundType, 40, 'executive_alert') as TimerItem['soundType'],
    repeatAlarm: Boolean(timer.repeatAlarm),
    completedAt: optStr(timer.completedAt, 64),
    createdAt: timer.createdAt || new Date().toISOString()
  };

  await writeEntity(uid, 'timers', id, ({ createdAt, updatedAt }) => ({
    id,
    ownerId: uid,
    label: resolved.label,
    durationSeconds: resolved.durationSeconds,
    remainingSeconds: resolved.remainingSeconds,
    status: resolved.status,
    endTimeMs: resolved.endTimeMs,
    soundType: resolved.soundType,
    repeatAlarm: resolved.repeatAlarm,
    completedAt: resolved.completedAt,
    createdAt,
    updatedAt
  }));

  return resolved;
}

export async function deleteTimerCloud(uid: string, id: string): Promise<void> {
  await removeEntity(uid, 'timers', id);
}

function sanitizeTodoSubtasks(val: unknown): TodoSubtaskItem[] {
  if (!Array.isArray(val) || val.length === 0) return [];
  const out: TodoSubtaskItem[] = [];
  for (let i = 0; i < val.length && out.length < 100; i++) {
    const raw = val[i];
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const title = typeof item.title === 'string' ? item.title.trim().slice(0, 300) : '';
    if (!title) continue;
    out.push({
      id: ensureValidId(typeof item.id === 'string' ? item.id : undefined, `sub-${i + 1}`),
      title,
      completed: Boolean(item.completed)
    });
  }
  return out;
}

export async function saveTodoCloud(uid: string, todo: Partial<TodoItem>): Promise<TodoItem> {
  const id = ensureValidId(todo.id, 'todo');
  const nowIso = new Date().toISOString();
  const completed = Boolean(todo.completed);
  const resolved: TodoItem = {
    id,
    title: clampNonEmptyStr(todo.title, 300, 'Untitled Todo'),
    details: optStr(todo.details, 50000),
    todoType: pickEnum(todo.todoType, ['quick', 'long'], 'quick'),
    completed,
    priority: pickEnum(todo.priority, ['low', 'medium', 'high', 'urgent'], 'medium'),
    dueDate: optStr(todo.dueDate, 32),
    dueTime: optStr(todo.dueTime, 16),
    pinned: Boolean(todo.pinned),
    tags: clampStrArray(todo.tags, 30, 60),
    subtasks: sanitizeTodoSubtasks(todo.subtasks),
    completedAt: completed ? optStr(todo.completedAt, 64) || nowIso : undefined,
    createdAt: todo.createdAt || nowIso,
    updatedAt: nowIso
  };

  await writeEntity(uid, 'todos', id, ({ createdAt, updatedAt }) => ({
    id,
    ownerId: uid,
    title: resolved.title,
    details: resolved.details,
    todoType: resolved.todoType,
    completed: resolved.completed,
    priority: resolved.priority,
    dueDate: resolved.dueDate,
    dueTime: resolved.dueTime,
    pinned: resolved.pinned,
    tags: resolved.tags,
    subtasks: resolved.subtasks,
    completedAt: resolved.completedAt,
    createdAt,
    updatedAt
  }));

  return resolved;
}

export async function deleteTodoCloud(uid: string, id: string): Promise<void> {
  await removeEntity(uid, 'todos', id);
}

export async function saveOutlookSettingsCloud(uid: string, cfg: OutlookConfig): Promise<void> {
  const id = 'default';
  await writeEntity(uid, 'outlookSettings', id, ({ createdAt, updatedAt }) => ({
    id,
    ownerId: uid,
    isConnected: Boolean(cfg.isConnected),
    accountEmail: optStr(cfg.accountEmail, 320),
    accountName: optStr(cfg.accountName, 200),
    pollIntervalSeconds: Math.max(5, Math.round(Number(cfg.pollIntervalSeconds ?? 60))),
    soundAlert: Boolean(cfg.soundAlert ?? true),
    soundType: clampNonEmptyStr(cfg.soundType, 40, 'executive_alert'),
    filterUrgentOnly: Boolean(cfg.filterUrgentOnly),
    autoExtractEvents: Boolean(cfg.autoExtractEvents ?? true),
    lastChecked: optStr(cfg.lastChecked, 64),
    createdAt,
    updatedAt
  }));
}

export async function syncImportToFirestore(uid: string, payload: SyncDataPayload): Promise<number> {
  let count = 0;

  if (Array.isArray(payload.tags)) {
    await Promise.all(payload.tags.map(t => saveTagCloud(uid, t)));
    count += payload.tags.length;
  }

  // Projects MUST be created before WorkChunks & ProjectTasks due to Firestore exists() security rule!
  if (Array.isArray(payload.projects)) {
    await Promise.all(payload.projects.map(p => saveProjectCloud(uid, p)));
    count += payload.projects.length;
  }

  if ((Array.isArray(payload.workChunks) && payload.workChunks.length > 0) || (Array.isArray(payload.projectTasks) && payload.projectTasks.length > 0)) {
    const validProjIds = new Set((payload.projects || []).map(p => ensureValidId(p.id, 'proj')));
    // Also fetch any already-existing project IDs in Firestore
    try {
      const existingProjSnap = await getDocs(
        query(collection(db, 'users', uid, 'projects'), where('ownerId', '==', uid))
      );
      existingProjSnap.docs.forEach(d => validProjIds.add(d.id));
    } catch {
      // ignore if empty
    }

    if (Array.isArray(payload.workChunks) && payload.workChunks.length > 0) {
      const validChunks = payload.workChunks.filter(wc => validProjIds.has(ensureValidId(wc.projectId, 'proj')));
      await Promise.all(validChunks.map(wc => saveWorkChunkCloud(uid, wc)));
      count += validChunks.length;
    }

    if (Array.isArray(payload.projectTasks) && payload.projectTasks.length > 0) {
      const validTasks = payload.projectTasks.filter(pt => validProjIds.has(ensureValidId(pt.projectId, 'proj')));
      await Promise.all(validTasks.map(pt => saveProjectTaskCloud(uid, pt)));
      count += validTasks.length;
    }
  }

  if (Array.isArray(payload.events)) {
    await Promise.all(payload.events.map(e => saveEventCloud(uid, e)));
    count += payload.events.length;
  }

  if (Array.isArray(payload.prompts)) {
    await Promise.all(payload.prompts.map(p => savePromptCloud(uid, p)));
    count += payload.prompts.length;
  }

  if (Array.isArray(payload.tasks)) {
    await Promise.all(payload.tasks.map(t => saveTaskCloud(uid, t)));
    count += payload.tasks.length;
  }

  if (Array.isArray(payload.contacts)) {
    await Promise.all(payload.contacts.map(c => saveContactCloud(uid, c, payload.birthdays || [], false)));
    count += payload.contacts.length;
  }

  if (Array.isArray(payload.birthdays)) {
    await Promise.all(payload.birthdays.map(b => saveBirthdayCloud(uid, b, false)));
    count += payload.birthdays.length;
  }

  if (Array.isArray(payload.subscriptions)) {
    await Promise.all(payload.subscriptions.map(s => saveSubscriptionCloud(uid, s)));
    count += payload.subscriptions.length;
  }

  if (Array.isArray(payload.ratingScales)) {
    await Promise.all(payload.ratingScales.map(s => saveRatingScaleCloud(uid, s)));
    count += payload.ratingScales.length;
  }

  if (Array.isArray(payload.goalDefinitions)) {
    await Promise.all(payload.goalDefinitions.map(d => saveGoalDefinitionCloud(uid, d)));
    count += payload.goalDefinitions.length;
  }

  if (Array.isArray(payload.monthlyGoals)) {
    await Promise.all(payload.monthlyGoals.map(g => saveMonthlyGoalCloud(uid, g)));
    count += payload.monthlyGoals.length;
  }

  if (Array.isArray(payload.todos)) {
    await Promise.all(payload.todos.map(td => saveTodoCloud(uid, td)));
    count += payload.todos.length;
  }

  if (Array.isArray(payload.archive)) {
    await Promise.all(payload.archive.map(a => saveArchiveItemCloud(uid, a)));
    count += payload.archive.length;
  }

  return count;
}

export async function isCloudWorkspaceEmpty(uid: string): Promise<boolean> {
  const collectionsToCheck = ['tags', 'events', 'projects', 'subscriptions', 'contacts', 'notes', 'timers', 'todos', 'monthlyGoals', 'goalDefinitions', 'ratingScales', 'archive'];
  try {
    const checks = await Promise.all(
      collectionsToCheck.map(c =>
        getDocs(query(collection(db, 'users', uid, c), where('ownerId', '==', uid)))
      )
    );
    return checks.every(snap => snap.empty);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}`);
  }
}

export async function migrateLocalSqliteToFirestore(
  uid: string,
  localTimers: TimerItem[] = [],
  options: { onlyIfCloudEmpty?: boolean } = {}
): Promise<{ migrated: boolean; itemCount: number }> {
  if (options.onlyIfCloudEmpty) {
    const empty = await isCloudWorkspaceEmpty(uid);
    if (!empty) {
      return { migrated: false, itemCount: 0 };
    }
  }

  let total = 0;

  // 1. Pull full export from local SQLite server if available
  try {
    const res = await authFetch('/api/sync/export');
    if (res.ok) {
      const payload = (await res.json()) as SyncDataPayload;
      total += await syncImportToFirestore(uid, payload);
    }
  } catch {
    // Static or offline without local Express API
  }

  // 2. Pull local notes
  try {
    const notesRes = await authFetch('/api/notes');
    if (notesRes.ok) {
      const localNotes = (await notesRes.json()) as NoteItem[];
      if (Array.isArray(localNotes) && localNotes.length > 0) {
        await Promise.all(localNotes.map(n => saveNoteCloud(uid, n)));
        total += localNotes.length;
      }
    }
  } catch {
    // ignore
  }

  // 3. Push local countdown timers from localStorage
  if (localTimers.length > 0) {
    await Promise.all(localTimers.map(t => saveTimerCloud(uid, t)));
    total += localTimers.length;
  }

  // 4. Ensure default tags always exist in cloud workspace
  try {
    const tagsSnap = await getDocs(
      query(collection(db, 'users', uid, 'tags'), where('ownerId', '==', uid))
    );
    if (tagsSnap.empty) {
      await resetTagsToDefaultCloud(uid);
      total += DEFAULT_TAGS.length;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/tags`);
  }

  return { migrated: true, itemCount: total };
}

// =========================================================================
// Super Admin Configuration & Allowed Gmail Users (Firestore Access Control)
// =========================================================================

const EMAIL_ID_REGEX = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;

export function normalizeEmailId(email: string): string {
  return (email || '').trim().toLowerCase();
}

export function isValidEmailAddress(email: string): boolean {
  const normalized = normalizeEmailId(email);
  return normalized.length >= 3 && normalized.length <= 320 && EMAIL_ID_REGEX.test(normalized);
}

export async function getSuperAdminConfigCloud(): Promise<SuperAdminConfig | null> {
  const path = 'systemConfig/superAdmin';
  try {
    const snap = await getDoc(doc(db, 'systemConfig', 'superAdmin'));
    if (!snap.exists()) return null;
    const d = snap.data() as Record<string, unknown>;
    return {
      id: 'superAdmin',
      ownerId: String(d.ownerId || ''),
      adminEmail: String(d.adminEmail || ''),
      username: String(d.username || 'superadmin'),
      passwordHash: String(d.passwordHash || ''),
      passwordSalt: String(d.passwordSalt || ''),
      mustChangePassword: Boolean(d.mustChangePassword),
      adminPortalInitialized: d.adminPortalInitialized !== undefined ? Boolean(d.adminPortalInitialized) : false,
      passwordChangedAt: typeof d.passwordChangedAt === 'string' ? d.passwordChangedAt : undefined,
      createdAt: tsToIso(d.createdAt),
      updatedAt: tsToIso(d.updatedAt)
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveSuperAdminConfigCloud(
  uid: string,
  adminEmail: string,
  payload: {
    username: string;
    passwordHash: string;
    passwordSalt: string;
    mustChangePassword: boolean;
    adminPortalInitialized?: boolean;
    passwordChangedAt?: string;
  }
): Promise<SuperAdminConfig> {
  const path = 'systemConfig/superAdmin';
  const ref = doc(db, 'systemConfig', 'superAdmin');
  const normalizedEmail = normalizeEmailId(adminEmail);
  const cleanUsername = clampNonEmptyStr(payload.username, 64, 'superadmin');
  const cleanChangedAt = optStr(payload.passwordChangedAt, 64);
  const initializedFlag = payload.adminPortalInitialized ?? true;

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      const updatePayload = stripUndefined({
        adminEmail: normalizedEmail,
        username: cleanUsername,
        passwordHash: clampNonEmptyStr(payload.passwordHash, 256, ''),
        passwordSalt: clampNonEmptyStr(payload.passwordSalt, 128, ''),
        mustChangePassword: Boolean(payload.mustChangePassword),
        adminPortalInitialized: initializedFlag,
        passwordChangedAt: cleanChangedAt,
        updatedAt: serverTimestamp()
      });
      await updateDoc(ref, updatePayload);
    } else {
      const createPayload = stripUndefined({
        id: 'superAdmin',
        ownerId: uid,
        adminEmail: normalizedEmail,
        username: cleanUsername,
        passwordHash: clampNonEmptyStr(payload.passwordHash, 256, ''),
        passwordSalt: clampNonEmptyStr(payload.passwordSalt, 128, ''),
        mustChangePassword: Boolean(payload.mustChangePassword),
        adminPortalInitialized: initializedFlag,
        passwordChangedAt: cleanChangedAt,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      await setDoc(ref, createPayload);
    }

    const nowIso = new Date().toISOString();
    return {
      id: 'superAdmin',
      ownerId: uid,
      adminEmail: normalizedEmail,
      username: cleanUsername,
      passwordHash: payload.passwordHash,
      passwordSalt: payload.passwordSalt,
      mustChangePassword: Boolean(payload.mustChangePassword),
      adminPortalInitialized: initializedFlag,
      passwordChangedAt: cleanChangedAt,
      createdAt: existingSnap.exists() ? tsToIso(existingSnap.data()?.createdAt, nowIso) : nowIso,
      updatedAt: nowIso
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function resetSuperAdminConfigCloud(): Promise<void> {
  const path = 'systemConfig/superAdmin';
  try {
    await deleteDoc(doc(db, 'systemConfig', 'superAdmin'));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function checkUserEmailAllowedCloud(
  email: string
): Promise<{ allowed: boolean; record: AllowedUserItem | null }> {
  const emailId = normalizeEmailId(email);
  if (!isValidEmailAddress(emailId)) {
    return { allowed: false, record: null };
  }
  const path = `allowedUsers/${emailId}`;
  try {
    const snap = await getDoc(doc(db, 'allowedUsers', emailId));
    if (!snap.exists()) {
      return { allowed: false, record: null };
    }
    const d = snap.data() as Record<string, unknown>;
    const record: AllowedUserItem = {
      id: snap.id,
      ownerId: String(d.ownerId || ''),
      email: String(d.email || snap.id),
      role: d.role === 'super_admin' ? 'super_admin' : 'user',
      enabled: Boolean(d.enabled),
      notes: typeof d.notes === 'string' ? d.notes : undefined,
      addedBy: String(d.addedBy || ''),
      superAdminEmail: typeof d.superAdminEmail === 'string' ? d.superAdminEmail : undefined,
      createdAt: tsToIso(d.createdAt),
      updatedAt: tsToIso(d.updatedAt)
    };
    return { allowed: record.enabled, record };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

function buildAllowedUsersQuery(viewerEmail: string) {
  const normalized = normalizeEmailId(viewerEmail);
  if (normalized === 'izafelion@gmail.com') {
    return query(collection(db, 'allowedUsers'), where('role', 'in', ['user', 'super_admin']));
  }
  return query(collection(db, 'allowedUsers'), where('superAdminEmail', '==', normalized));
}

export function subscribeAllowedUsersCloud(
  viewerEmail: string,
  onData: (items: AllowedUserItem[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const path = 'allowedUsers';
  const q = buildAllowedUsersQuery(viewerEmail);
  return onSnapshot(
    q,
    snapshot => {
      const items: AllowedUserItem[] = snapshot.docs
        .map(dSnap => {
          const d = dSnap.data() as Record<string, unknown>;
          return {
            id: dSnap.id,
            ownerId: String(d.ownerId || ''),
            email: String(d.email || dSnap.id),
            role: (d.role === 'super_admin' ? 'super_admin' : 'user') as 'user' | 'super_admin',
            enabled: Boolean(d.enabled),
            notes: typeof d.notes === 'string' ? d.notes : undefined,
            addedBy: String(d.addedBy || ''),
            superAdminEmail: typeof d.superAdminEmail === 'string' ? d.superAdminEmail : undefined,
            createdAt: tsToIso(d.createdAt),
            updatedAt: tsToIso(d.updatedAt)
          };
        })
        .sort((a, b) => {
          if (a.role === 'super_admin' && b.role !== 'super_admin') return -1;
          if (a.role !== 'super_admin' && b.role === 'super_admin') return 1;
          return a.email.localeCompare(b.email);
        });
      onData(items);
    },
    err => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError) onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function addAllowedUserCloud(
  uid: string,
  adminEmail: string,
  emailInput: string,
  role: 'user' | 'super_admin' = 'user',
  notes?: string,
  superAdminEmail?: string
): Promise<AllowedUserItem> {
  const emailId = normalizeEmailId(emailInput);
  if (!isValidEmailAddress(emailId)) {
    throw new Error('Please enter a valid Gmail or Google account email address.');
  }

  const path = `allowedUsers/${emailId}`;
  const ref = doc(db, 'allowedUsers', emailId);
  const cleanNotes = optStr(notes, 500);
  const cleanAddedBy = normalizeEmailId(adminEmail);
  const cleanSuperAdminEmail = normalizeEmailId(superAdminEmail || adminEmail);

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(
        ref,
        stripUndefined({
          role,
          enabled: true,
          notes: cleanNotes,
          superAdminEmail: isValidEmailAddress(cleanSuperAdminEmail) ? cleanSuperAdminEmail : undefined,
          updatedAt: serverTimestamp()
        })
      );
    } else {
      await setDoc(
        ref,
        stripUndefined({
          id: emailId,
          ownerId: uid,
          email: emailId,
          role,
          enabled: true,
          notes: cleanNotes,
          addedBy: cleanAddedBy,
          superAdminEmail: isValidEmailAddress(cleanSuperAdminEmail) ? cleanSuperAdminEmail : undefined,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        })
      );
    }

    const nowIso = new Date().toISOString();
    return {
      id: emailId,
      ownerId: uid,
      email: emailId,
      role,
      enabled: true,
      notes: cleanNotes,
      addedBy: cleanAddedBy,
      superAdminEmail: isValidEmailAddress(cleanSuperAdminEmail) ? cleanSuperAdminEmail : undefined,
      createdAt: existingSnap.exists() ? tsToIso(existingSnap.data()?.createdAt, nowIso) : nowIso,
      updatedAt: nowIso
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function toggleAllowedUserCloud(emailInput: string, enabled: boolean): Promise<void> {
  const emailId = normalizeEmailId(emailInput);
  const path = `allowedUsers/${emailId}`;
  try {
    await updateDoc(doc(db, 'allowedUsers', emailId), {
      enabled,
      updatedAt: serverTimestamp()
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function removeAllowedUserCloud(emailInput: string): Promise<void> {
  const emailId = normalizeEmailId(emailInput);
  const path = `allowedUsers/${emailId}`;
  try {
    await deleteDoc(doc(db, 'allowedUsers', emailId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function syncAllowedUsersToServer(entries: AllowedUserItem[]): Promise<void> {
  try {
    await authFetch('/api/super-admin/sync-allowlist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        entries: entries.map(e => ({
          email: e.email,
          enabled: e.enabled,
          role: e.role
        }))
      })
    });
  } catch {
    // Non-fatal if static/offline
  }
}

export async function syncAllowlistFromFirestoreToServer(viewerEmail = 'izafelion@gmail.com'): Promise<void> {
  try {
    const q = buildAllowedUsersQuery(viewerEmail);
    const snap = await getDocs(q);
    const items: AllowedUserItem[] = snap.docs.map(dSnap => {
      const d = dSnap.data() as Record<string, unknown>;
      return {
        id: dSnap.id,
        ownerId: String(d.ownerId || ''),
        email: String(d.email || dSnap.id),
        role: (d.role === 'super_admin' ? 'super_admin' : 'user') as 'user' | 'super_admin',
        enabled: Boolean(d.enabled),
        notes: typeof d.notes === 'string' ? d.notes : undefined,
        addedBy: String(d.addedBy || ''),
        superAdminEmail: typeof d.superAdminEmail === 'string' ? d.superAdminEmail : undefined,
        createdAt: tsToIso(d.createdAt),
        updatedAt: tsToIso(d.updatedAt)
      };
    });
    await syncAllowedUsersToServer(items);
  } catch {
    // Non-fatal background sync
  }
}


