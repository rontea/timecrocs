export type RecurrencePattern = 'none' | 'daily' | 'workdays' | 'weekly' | 'biweekly' | 'monthly' | 'yearly';

export type EventStatus = 'todo' | 'scheduled' | 'in_progress' | 'completed' | 'archived';

export type SoundType =
  | 'chime'
  | 'soft_bell'
  | 'metallic_ding'
  | 'crystal_pulse'
  | 'executive_alert'
  | 'subtle_click'
  | 'singing_bowl'
  | 'marimba'
  | 'sonar_ping'
  | 'harbor_bell'
  | 'retro_synth'
  | 'celestial_harp'
  | 'glass_ping'
  | 'digital_pulse'
  | 'deep_gong';

export interface CustomTag {
  id: string;
  name: string;
  color: string; // Hex or Tailwind color class
  soundType: SoundType;
  notificationLeadMinutes: number; // Minutes before event to trigger audio notification
  priority: 'low' | 'medium' | 'high' | 'urgent';
}

export interface CalendarEvent {
  id: string;
  title: string;
  description: string;
  startTime: string; // ISO String
  endTime: string; // ISO String
  timezone: string;
  isAllDay: boolean;
  recurrence: RecurrencePattern;
  recurUntil?: string;
  status: EventStatus;
  location?: string;
  kanbanOrder: number;
  tagIds: string[];
  contactIds?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface PromptItem {
  id: string;
  title: string;
  systemPrompt: string;
  userTest: string;
  category: string;
  tags: string[];
  usageCount: number;
  favorite: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TaskItem {
  id: string;
  title: string;
  dueDate?: string;
  status: EventStatus;
  tagId?: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  notes?: string;
  recurrence?: RecurrencePattern;
  completedAt?: string;
  createdAt: string;
}

export interface SyncDataPayload {
  version: number;
  timestamp: string;
  deviceId: string;
  events: CalendarEvent[];
  tags: CustomTag[];
  prompts: PromptItem[];
  tasks: TaskItem[];
  birthdays?: BirthdayItem[];
  contacts?: ContactItem[];
  subscriptions?: SubscriptionItem[];
  projects?: ProjectItem[];
  workChunks?: WorkChunkItem[];
  projectTasks?: ProjectTaskItem[];
  monthlyGoals?: MonthlyGoalItem[];
  goalDefinitions?: GoalDefinitionItem[];
  ratingScales?: RatingScaleItem[];
  todos?: TodoItem[];
  archive?: ArchivedItem[];
}

export interface TimezoneInfo {
  code: string;
  name: string;
  offset: string;
  city: string;
  country?: string;
  shortCode?: string;
}

export interface OutlookMessage {
  id: string;
  subject: string;
  senderName: string;
  senderEmail: string;
  preview: string;
  receivedDateTime: string;
  importance: 'low' | 'normal' | 'high';
  isRead: boolean;
  hasAttachments: boolean;
  webLink?: string;
  category?: 'meeting' | 'urgent' | 'general' | 'task';
}

export interface OutlookConfig {
  isConnected: boolean;
  accountEmail?: string;
  accountName?: string;
  pollIntervalSeconds: number;
  soundAlert: boolean;
  soundType: SoundType;
  filterUrgentOnly: boolean;
  autoExtractEvents: boolean;
  lastChecked?: string;
}

export type StickyColor = 'yellow' | 'green' | 'blue' | 'pink' | 'purple' | 'orange' | 'dark';

export interface NoteItem {
  id: string;
  title: string;
  content: string; // Plain text or HTML from rich editor
  type: 'document' | 'sticky';
  color: StickyColor;
  pinned: boolean;
  tags: string[];
  contactIds?: string[];
  archived: boolean;
  posX?: number; // Optional canvas position for freeform sticky board
  posY?: number;
  width?: number;
  height?: number;
  createdAt: string;
  updatedAt: string;
}

export interface QuickTempNote {
  id: string;
  title: string;
  content: string;
  color: StickyColor;
  targetType: 'sticky' | 'document';
  minimized: boolean;
  x: number;
  y: number;
  zIndex: number;
  createdAt: string;
  updatedAt: string;
}

export type TodoKind = 'quick' | 'long';
export type TodoPriority = 'low' | 'medium' | 'high' | 'urgent';

export interface TodoSubtaskItem {
  id: string;
  title: string;
  completed: boolean;
}

export interface TodoItem {
  id: string;
  title: string;
  details?: string;
  todoType: TodoKind;
  completed: boolean;
  priority: TodoPriority;
  dueDate?: string; // 'YYYY-MM-DD'
  dueTime?: string; // 'HH:MM'
  pinned: boolean;
  tags: string[];
  subtasks: TodoSubtaskItem[];
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type BirthdayRelationship = 'family' | 'friend' | 'colleague' | 'partner' | 'vip' | 'other';

export interface BirthdayItem {
  id: string;
  name: string;
  birthDate: string; // 'YYYY-MM-DD' or 'MM-DD'
  birthYear?: number;
  relationship: BirthdayRelationship;
  notes?: string;
  leadDays: number; // 0 = on birthday, 1 = 1 day before, 3 = 3 days before, 7 = 7 days before
  soundAlert: boolean;
  soundType: SoundType;
  calendarEventId?: string;
  contactId?: string;
  wishedYear?: number;
  createdAt: string;
  updatedAt: string;
}

export type ContactCategory = 'client' | 'colleague' | 'friend' | 'family' | 'partner' | 'vip' | 'vendor' | 'other';

export interface ContactItem {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  company?: string;
  role?: string;
  category: ContactCategory;
  birthday?: string; // 'YYYY-MM-DD' or 'MM-DD'
  birthYear?: number;
  address?: string;
  notes?: string;
  avatarColor?: string;
  tags: string[];
  favorite: boolean;
  createdAt: string;
  updatedAt: string;
}

export type SubscriptionCycle = 'weekly' | 'monthly' | 'quarterly' | 'yearly';

export type SubscriptionStatus = 'active' | 'trial' | 'paused' | 'cancelled';

export type SubscriptionCategory =
  | 'software'
  | 'cloud'
  | 'media'
  | 'productivity'
  | 'finance'
  | 'security'
  | 'utilities'
  | 'other';

export interface SubscriptionItem {
  id: string;
  name: string;
  vendor?: string;
  cost: number;
  currency: string;
  billingCycle: SubscriptionCycle;
  nextBillingDate: string; // 'YYYY-MM-DD'
  startDate?: string; // 'YYYY-MM-DD'
  status: SubscriptionStatus;
  category: SubscriptionCategory;
  autoRenew: boolean;
  cancelBeforeRenewal?: boolean;
  attentionDate?: string; // 'YYYY-MM-DD' user-set day needing attention
  attentionNote?: string;
  reminderDays: number;
  paymentMethod?: string;
  url?: string;
  notes?: string;
  color?: string;
  calendarEventId?: string;
  createdAt: string;
  updatedAt: string;
}

export type TimerStatus = 'idle' | 'running' | 'paused' | 'completed';

export interface TimerItem {
  id: string;
  label: string;
  durationSeconds: number;
  remainingSeconds: number;
  status: TimerStatus;
  endTimeMs?: number;
  soundType: SoundType;
  repeatAlarm: boolean;
  completedAt?: string;
  createdAt: string;
}

export type ProjectStatus = 'planning' | 'active' | 'on_hold' | 'completed';
export type ProjectPriority = 'low' | 'medium' | 'high' | 'urgent';
export type WorkChunkStatus = 'todo' | 'in_progress' | 'blocked' | 'completed';
export type ProjectTaskStatus = 'todo' | 'in_progress' | 'done';

export interface ProjectItem {
  id: string;
  name: string;
  description?: string;
  objectives?: string[];
  color: string;
  status: ProjectStatus;
  priority: ProjectPriority;
  isFreeform?: boolean;
  hasDeadline?: boolean; // false for open-ended free-form real-time projects without an end date/time
  startDate: string; // 'YYYY-MM-DD'
  initialDueDate?: string; // Preserved 1st due date ('YYYY-MM-DD') when project is reopened/updated
  initialDueTime?: string; // Preserved 1st due time ('HH:MM')
  dueDate?: string; // 'YYYY-MM-DD' (optional when hasDeadline === false)
  dueTime?: string; // 'HH:MM'
  reminderDays: number;
  nearDeadlineMinutes?: number; // Minute-level lead before dueDate + dueTime for near-deadline notifications
  soundAlert: boolean;
  soundType: SoundType;
  actualStartAt?: string; // Exact ISO timestamp when real-time project clock first started
  elapsedSeconds?: number; // Accumulated tracked seconds for real-time project mode
  timerStartedAtMs?: number; // Epoch ms when project real-time clock is actively running
  archived?: boolean;
  archivedAt?: string;
  completedAt?: string;
  reopenedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface WorkChunkItem {
  id: string;
  projectId: string;
  title: string;
  description?: string;
  status: WorkChunkStatus;
  priority: ProjectPriority;
  startDate: string; // 'YYYY-MM-DD'
  targetEndDate: string; // 'YYYY-MM-DD'
  dependencies?: string[]; // Optional WorkChunkItem IDs within the same project
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectSubtaskItem {
  id: string;
  title: string;
  completed: boolean;
}

export interface ProjectTaskItem {
  id: string;
  projectId: string;
  workChunkId?: string;
  title: string;
  description?: string;
  phase: string;
  status: ProjectTaskStatus;
  priority: ProjectPriority;
  scheduledDate: string; // 'YYYY-MM-DD'
  scheduledTime: string; // 'HH:MM'
  dueDate?: string; // Optional 'YYYY-MM-DD' (can be skipped for real-time open-ended tasks)
  dueTime?: string; // 'HH:MM'
  timeLimitMinutes: number;
  elapsedSeconds: number;
  timerStartedAtMs?: number;
  timeLimitAlerted?: boolean;
  reminderMinutesBefore: number;
  orderIndex: number;
  subtasks?: ProjectSubtaskItem[];
  actualStartAt?: string; // Exact ISO timestamp when real-time clock started
  completedAt?: string; // Exact ISO timestamp when task was ended/completed
  createdAt: string;
  updatedAt: string;
}

export interface SuperAdminConfig {
  id: 'superAdmin';
  ownerId: string;
  adminEmail: string;
  username: string;
  passwordHash: string;
  passwordSalt: string;
  mustChangePassword: boolean;
  adminPortalInitialized?: boolean;
  passwordChangedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AllowedUserItem {
  id: string;
  ownerId: string;
  email: string;
  role: 'user' | 'super_admin';
  enabled: boolean;
  notes?: string;
  addedBy: string;
  superAdminEmail?: string;
  firebaseUid?: string;
  lastSeenAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type MobileClientPlatform = 'ios' | 'android' | 'flutter' | 'react-native' | 'other';

export interface MobileClientItem {
  id: string;
  label: string;
  platform: MobileClientPlatform;
  bundleId?: string;
  userEmail: string;
  firebaseUid?: string;
  keyPrefix: string;
  enabled: boolean;
  notes?: string;
  createdBy: string;
  lastUsedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MobileFirebaseClientConfig {
  projectId: string;
  firestoreDatabaseId: string;
  authDomain: string;
  storageBucket: string;
  appId: string;
  apiKey: string;
  messagingSenderId: string;
  oAuthClientId: string;
}

export type MonthlyGoalStatus = 'not_started' | 'in_progress' | 'completed' | 'paused';
export type MonthlyGoalCategory = 'career' | 'health' | 'finance' | 'learning' | 'personal' | 'project' | 'other';
export type MonthlyGoalPriority = 'low' | 'medium' | 'high' | 'urgent';
export type RatingScaleMode = 'stars' | 'numeric' | 'labels';

export interface RatingScaleItem {
  id: string;
  name: string;
  mode: RatingScaleMode;
  maxValue: number; // 2..100
  levels: string[]; // custom level labels (for labels mode or optional tier names)
  createdAt: string;
  updatedAt: string;
}

export interface GoalDefinitionItem {
  id: string;
  title: string;
  richContent: string; // sanitized WYSIWYG HTML
  company?: string;
  category: MonthlyGoalCategory;
  priority: MonthlyGoalPriority;
  ratingScaleId?: string;
  ratingScaleName?: string;
  ratingMode?: RatingScaleMode;
  ratingMax?: number;
  ratingLevels?: string[];
  ratingValue?: number;
  ratingLabel?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MonthlyGoalItem {
  id: string;
  year: number; // e.g. 2026
  month: number; // 1..12
  title: string;
  description?: string;
  richDescription?: string;
  sourceGoalId?: string;
  category: MonthlyGoalCategory;
  priority: MonthlyGoalPriority;
  status: MonthlyGoalStatus;
  progress: number; // 0..100
  targetValue?: number;
  currentValue?: number;
  unit?: string;
  milestones?: string[];
  color?: string;
  company?: string;
  seriesId?: string;
  spanLabel?: string;
  ratingScaleId?: string;
  ratingScaleName?: string;
  ratingMode?: RatingScaleMode;
  ratingMax?: number;
  ratingLevels?: string[];
  ratingValue?: number;
  ratingLabel?: string;
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type ArchiveEntityType =
  | 'event'
  | 'task'
  | 'note'
  | 'tag'
  | 'prompt'
  | 'birthday'
  | 'contact'
  | 'subscription'
  | 'project'
  | 'work_chunk'
  | 'project_task'
  | 'monthly_goal'
  | 'goal_definition'
  | 'rating_scale'
  | 'timer'
  | 'todo';

export interface ArchivedItem {
  id: string;
  entityType: ArchiveEntityType;
  originalId: string;
  title: string;
  summary?: string;
  archivedAt: string;
  itemData: Record<string, unknown>;
  relatedChunks?: WorkChunkItem[];
  relatedTasks?: ProjectTaskItem[];
  createdAt?: string;
  updatedAt?: string;
}

export interface MaintenanceConfig {
  enabled: boolean;
  message: string;
  estimatedReturn?: string;
  updatedAt: string;
  updatedBy?: string;
}

