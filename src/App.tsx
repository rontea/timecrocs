import React, { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { auth, googleProvider, FIREBASE_PROJECT_ID } from './firebase/config.js';
import {
  ensureUserProfile,
  subscribeUserCollection,
  migrateLocalSqliteToFirestore,
  syncImportToFirestore,
  mapTagDoc,
  mapEventDoc,
  mapPromptDoc,
  mapTaskDoc,
  mapTodoDoc,
  mapNoteDoc,
  mapBirthdayDoc,
  mapContactDoc,
  mapSubscriptionDoc,
  mapProjectDoc,
  mapWorkChunkDoc,
  mapProjectTaskDoc,
  mapMonthlyGoalDoc,
  mapRatingScaleDoc,
  mapGoalDefinitionDoc,
  mapTimerDoc,
  mapOutlookMessageDoc,
  saveTagCloud,
  deleteTagCloud,
  resetTagsToDefaultCloud,
  saveEventCloud,
  deleteEventCloud,
  savePromptCloud,
  deletePromptCloud,
  saveTaskCloud,
  deleteTaskCloud,
  saveTodoCloud,
  deleteTodoCloud,
  saveNoteCloud,
  deleteNoteCloud,
  saveBirthdayCloud,
  deleteBirthdayCloud,
  saveContactCloud,
  deleteContactCloud,
  saveSubscriptionCloud,
  deleteSubscriptionCloud,
  renewSubscriptionCloud,
  saveProjectCloud,
  deleteProjectCloud,
  saveWorkChunkCloud,
  reorderWorkChunksCloud,
  deleteWorkChunkCloud,
  saveProjectTaskCloud,
  deleteProjectTaskCloud,
  saveMonthlyGoalCloud,
  deleteMonthlyGoalCloud,
  saveRatingScaleCloud,
  deleteRatingScaleCloud,
  saveGoalDefinitionCloud,
  deleteGoalDefinitionCloud,
  saveTimerCloud,
  deleteTimerCloud,
  mapArchiveDoc,
  saveArchiveItemCloud,
  deleteArchiveItemCloud,
  checkUserEmailAllowedCloud,
  getSuperAdminConfigCloud
} from './firebase/firestoreService.js';
import { authFetch } from './firebase/authFetch.js';
import { AdminPortal } from './components/AdminPortal.js';
import { Header, ActiveTab } from './components/Header.js';
import { Sidebar } from './components/Sidebar.js';
import { QuickCapture } from './components/QuickCapture.js';
import { AppointmentsView } from './components/AppointmentsView.js';
import { CalendarView } from './components/CalendarView.js';
import { KanbanBoard } from './components/KanbanBoard.js';
import { PromptManager } from './components/PromptManager.js';
import { SettingsView, SettingsSection } from './components/SettingsView.js';
import { OutlookMonitorView } from './components/OutlookMonitorView.js';
import { NotesView } from './components/NotesView.js';
import { BirthdaysView, getBirthdayDetails } from './components/BirthdaysView.js';
import { ContactsView } from './components/ContactsView.js';
import { EventModal } from './components/EventModal.js';
import { TimezoneConverter } from './components/TimezoneConverter.js';
import { SubscriptionsView, getDaysUntilBilling, getDaysUntilDate } from './components/SubscriptionsView.js';
import { TimerView, formatCountdown } from './components/TimerView.js';
import {
  ProjectsView,
  getProjectDueStatus,
  getProjectCurrentElapsedSeconds,
  getTaskCurrentElapsedSeconds
} from './components/ProjectsView.js';
import { MonthlyGoalsView } from './components/MonthlyGoalsView.js';
import { TodosView } from './components/TodosView.js';
import { ArchiveView } from './components/ArchiveView.js';
import { TagManagerModal } from './components/TagManagerModal.js';
import { NotificationToast, ActiveNotification } from './components/NotificationToast.js';
import { NotificationBell, NotificationBellProps } from './components/NotificationBell.js';
import {
  QuickNoteTriggerButton,
  QuickNoteTriggerProps,
  QuickNoteFloatingLayer
} from './components/QuickNoteManager.js';
import {
  QuickTodoTriggerButton,
  QuickTodoTriggerProps
} from './components/QuickTodoManager.js';
import { SyncModal } from './components/SyncModal.js';
import { ConfirmModal } from './components/ConfirmModal.js';
import { LoginScreen } from './components/LoginScreen.js';
import { MaintenanceScreen } from './components/MaintenanceScreen.js';
import { AiSchedulerChat } from './components/AiSchedulerChat.js';
import type { SchedulerActionHandlers, WorkspaceSnapshotInput } from './utils/aiSchedulerClient.js';
import { isToday } from 'date-fns';
import { Cloud, X, Bot } from 'lucide-react';
import { playSound } from './utils/sound.js';

import { CalendarEvent, CustomTag, PromptItem, TaskItem, TodoItem, EventStatus, SyncDataPayload, OutlookMessage, NoteItem, QuickTempNote, BirthdayItem, ContactItem, SubscriptionItem, TimerItem, SoundType, ProjectItem, WorkChunkItem, ProjectTaskItem, MonthlyGoalItem, RatingScaleItem, GoalDefinitionItem, ArchivedItem, ArchiveEntityType, MaintenanceConfig } from './types/index.js';
import { TopClock } from './components/TopClock.js';
import { ActiveTaskHeaderClock } from './components/ActiveTaskHeaderClock.js';
import { ActiveTimerHeaderClock } from './components/ActiveTimerHeaderClock.js';

function isAdminPathname(pathname: string): boolean {
  const cleaned = pathname.replace(/\/+$/, '') || '/';
  return cleaned === '/admin';
}

function createDefaultTimers(): TimerItem[] {
  const nowIso = new Date().toISOString();
  return [
    {
      id: 'timer-focus-25',
      label: 'Focus Sprint (25m)',
      durationSeconds: 1500,
      remainingSeconds: 1500,
      status: 'idle',
      soundType: 'executive_alert',
      repeatAlarm: false,
      createdAt: nowIso
    },
    {
      id: 'timer-break-5',
      label: 'Short Break (5m)',
      durationSeconds: 300,
      remainingSeconds: 300,
      status: 'idle',
      soundType: 'soft_bell',
      repeatAlarm: false,
      createdAt: nowIso
    }
  ];
}

function loadCachedTimersForUser(uid: string): TimerItem[] {
  try {
    const raw = localStorage.getItem(`chronos_timers_v1_${uid}`) || localStorage.getItem('chronos_timers_v1');
    if (raw) {
      const parsed = JSON.parse(raw) as TimerItem[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        const now = Date.now();
        return parsed.map(t => {
          if (t.status === 'running' && t.endTimeMs) {
            const rem = Math.max(0, Math.ceil((t.endTimeMs - now) / 1000));
            if (rem <= 0) {
              return {
                ...t,
                status: 'completed' as const,
                remainingSeconds: 0,
                endTimeMs: undefined,
                completedAt: t.completedAt || new Date().toISOString()
              };
            }
            return { ...t, remainingSeconds: rem };
          }
          return t;
        });
      }
    }
  } catch {}
  return createDefaultTimers();
}

function escapeQuickNoteHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function quickNoteTextToDocumentHtml(text: string): string {
  const lines = text.split('\n');
  return lines
    .map(line => (line.trim() ? `<p>${escapeQuickNoteHtml(line)}</p>` : '<p><br></p>'))
    .join('');
}

function loadQuickTempNotesForUser(uid: string): QuickTempNote[] {
  try {
    const raw = localStorage.getItem(`chronos_quick_temp_notes_v1_${uid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is QuickTempNote =>
        Boolean(item && typeof item === 'object' && typeof item.id === 'string')
    );
  } catch {
    return [];
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('appointments');
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('general');
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [tags, setTags] = useState<CustomTag[]>([]);
  const [prompts, setPrompts] = useState<PromptItem[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [todos, setTodos] = useState<TodoItem[]>([]);
  const [birthdays, setBirthdays] = useState<BirthdayItem[]>([]);
  const [contacts, setContacts] = useState<ContactItem[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionItem[]>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [workChunks, setWorkChunks] = useState<WorkChunkItem[]>([]);
  const [projectTasks, setProjectTasks] = useState<ProjectTaskItem[]>([]);
  const [monthlyGoals, setMonthlyGoals] = useState<MonthlyGoalItem[]>([]);
  const [goalDefinitions, setGoalDefinitions] = useState<GoalDefinitionItem[]>([]);
  const [ratingScales, setRatingScales] = useState<RatingScaleItem[]>([]);
  const [archiveItems, setArchiveItems] = useState<ArchivedItem[]>([]);
  const [selectedProjectIdForNav, setSelectedProjectIdForNav] = useState<string | undefined>(undefined);
  const [requestedProjectsView, setRequestedProjectsView] = useState<{
    view: 'dashboard' | 'details' | 'roadmap' | 'done';
    projectId?: string;
    taskId?: string;
    nonce: number;
  } | null>(null);
  const [requestedSubscriptionEdit, setRequestedSubscriptionEdit] = useState<{
    subscriptionId: string;
    nonce: number;
  } | null>(null);
  const [requestedBirthdayEdit, setRequestedBirthdayEdit] = useState<{
    birthdayId: string;
    nonce: number;
  } | null>(null);
  const [requestedTimerFocus, setRequestedTimerFocus] = useState<{
    timerId: string;
    nonce: number;
  } | null>(null);
  const [requestedTodoSelect, setRequestedTodoSelect] = useState<{
    todoId: string;
    nonce: number;
  } | null>(null);

  useEffect(() => {
    if (activeTab !== 'projects' && requestedProjectsView) setRequestedProjectsView(null);
    if (activeTab !== 'subscriptions' && requestedSubscriptionEdit) setRequestedSubscriptionEdit(null);
    if (activeTab !== 'birthdays' && requestedBirthdayEdit) setRequestedBirthdayEdit(null);
    if (activeTab !== 'timer' && requestedTimerFocus) setRequestedTimerFocus(null);
    if (activeTab !== 'todos' && requestedTodoSelect) setRequestedTodoSelect(null);
  }, [activeTab, requestedProjectsView, requestedSubscriptionEdit, requestedBirthdayEdit, requestedTimerFocus, requestedTodoSelect]);
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [notesCount, setNotesCount] = useState<number>(0);
  const [unreadOutlookCount, setUnreadOutlookCount] = useState<number>(0);
  const [initialContactForMeeting, setInitialContactForMeeting] = useState<string | undefined>(undefined);

  // Countdown Timers state (hydrated per authenticated user once signed in)
  const [timers, setTimers] = useState<TimerItem[]>(() => createDefaultTimers());

  // Temporary Quick Notes state (kept local until marked Done -> converted to Notes & Sticky)
  const [quickNotes, setQuickNotes] = useState<QuickTempNote[]>([]);
  const [newestQuickNoteId, setNewestQuickNoteId] = useState<string | null>(null);
  const quickNotesHydratedUidRef = useRef<string | null>(null);

  // Navigation placement: 'left' (sidebar) or 'top' (header)
  const [navPosition, setNavPosition] = useState<'left' | 'top'>(
    () => (localStorage.getItem('chronos_nav_position') as 'left' | 'top') || 'left'
  );

  const handleSetNavPosition = (pos: 'left' | 'top') => {
    setNavPosition(pos);
    localStorage.setItem('chronos_nav_position', pos);
  };

  const [selectedTimezone, setSelectedTimezone] = useState<string>(
    () => localStorage.getItem('chronos_default_tz') || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  );

  const [, setClockFormat] = useState<'12h' | '24h'>(
    () => (localStorage.getItem('chronos_clock_format') as '12h' | '24h') || '12h'
  );

  useEffect(() => {
    const syncFmt = (e: any) => {
      const nextFmt = e?.detail || localStorage.getItem('chronos_clock_format') || '12h';
      setClockFormat(nextFmt === '24h' ? '24h' : '12h');
    };
    window.addEventListener('chronos_clock_format_changed', syncFmt);
    window.addEventListener('chronos_settings_reset', syncFmt);
    return () => {
      window.removeEventListener('chronos_clock_format_changed', syncFmt);
      window.removeEventListener('chronos_settings_reset', syncFmt);
    };
  }, []);

  const handleSetDefaultTimezone = (tz: string) => {
    setSelectedTimezone(tz);
    localStorage.setItem('chronos_default_tz', tz);
  };

  const handleOpenSettings = (sec: SettingsSection = 'timezone') => {
    setSettingsSection(sec);
    setActiveTab('settings');
  };

  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [cloudError, setCloudError] = useState<Error | null>(null);
  const [cloudNotice, setCloudNotice] = useState<string | null>(null);

  // Dedicated /admin vs main / route tracking
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() =>
    typeof window !== 'undefined' ? isAdminPathname(window.location.pathname) : false
  );

  const navigateTo = (targetPath: '/' | '/admin') => {
    if (typeof window !== 'undefined') {
      const normalizedCurrent = window.location.pathname.replace(/\/+$/, '') || '/';
      if (normalizedCurrent !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
      setAuthError(null);
      setIsAdminRoute(targetPath === '/admin');
    }
  };

  useEffect(() => {
    const handlePopState = () => {
      setAuthError(null);
      setIsAdminRoute(isAdminPathname(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Main login allowlist & maintenance verification state (used on / only)
  const [accessChecking, setAccessChecking] = useState<boolean>(false);
  const [isAccessVerified, setIsAccessVerified] = useState<boolean>(false);
  const [maintenanceStatus, setMaintenanceStatus] = useState<MaintenanceConfig | null>(null);
  const [isRefreshingMaintenance, setIsRefreshingMaintenance] = useState<boolean>(false);

  const staticHostRef = useRef<boolean>(false);

  const fetchMaintenanceStatus = async (showSpinner = false) => {
    if (staticHostRef.current && !showSpinner) return;
    if (showSpinner) setIsRefreshingMaintenance(true);
    try {
      const res = await fetch('/api/maintenance');
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        // Static Firebase Hosting (Spark plan) has no /api/* Express backend
        staticHostRef.current = true;
        return;
      }
      if (res.ok) {
        staticHostRef.current = false;
        const data = (await res.json()) as MaintenanceConfig;
        setMaintenanceStatus(data);
      }
    } catch {
      // Ignore transient network errors during background maintenance polling
    } finally {
      if (showSpinner) setIsRefreshingMaintenance(false);
    }
  };

  useEffect(() => {
    if (isAdminRoute) return;
    void fetchMaintenanceStatus(false);
    const intervalId = window.setInterval(() => {
      void fetchMaintenanceStatus(false);
    }, 25000);
    const handleFocus = () => {
      void fetchMaintenanceStatus(false);
    };
    window.addEventListener('focus', handleFocus);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleFocus);
    };
  }, [isAdminRoute]);

  const isMaintenanceActive = !isAdminRoute && Boolean(maintenanceStatus?.enabled);

  const isGoogleUser = Boolean(
    firebaseUser &&
      firebaseUser.emailVerified &&
      firebaseUser.providerData?.some(p => p.providerId === 'google.com')
  );
  const cloudUid =
    authReady && !isAdminRoute && !isMaintenanceActive && isGoogleUser && isAccessVerified && firebaseUser
      ? firebaseUser.uid
      : null;
  const timersRef = useRef<TimerItem[]>(timers);
  timersRef.current = timers;
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showTransientNotice = (message: string, durationMs = 5000) => {
    setCloudNotice(message);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => {
      setCloudNotice(null);
      noticeTimerRef.current = null;
    }, durationMs);
  };

  const [pendingConfirmDialog, setPendingConfirmDialog] = useState<{
    title: string;
    message: string;
    itemName?: string;
    detail?: string;
    confirmLabel?: string;
    cancelLabel?: string;
    variant?: 'danger' | 'warning';
  } | null>(null);
  const confirmResolverRef = useRef<((confirmed: boolean) => void) | null>(null);

  const askConfirmation = (options: {
    title: string;
    message: string;
    itemName?: string;
    detail?: string;
    confirmLabel?: string;
    cancelLabel?: string;
    variant?: 'danger' | 'warning';
  }): Promise<boolean> => {
    if (confirmResolverRef.current) {
      confirmResolverRef.current(false);
      confirmResolverRef.current = null;
    }
    return new Promise(resolve => {
      confirmResolverRef.current = resolve;
      setPendingConfirmDialog(options);
    });
  };

  const resolveConfirmation = (confirmed: boolean) => {
    const resolver = confirmResolverRef.current;
    confirmResolverRef.current = null;
    setPendingConfirmDialog(null);
    resolver?.(confirmed);
  };

  // Modals & Notifications
  const [isEventModalOpen, setIsEventModalOpen] = useState<boolean>(false);
  const [isTagModalOpen, setIsTagModalOpen] = useState<boolean>(false);
  const [isSyncModalOpen, setIsSyncModalOpen] = useState<boolean>(false);
  const [isAiSchedulerOpen, setIsAiSchedulerOpen] = useState<boolean>(false);
  const [aiPrefillPrompt, setAiPrefillPrompt] = useState<string | null>(null);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(undefined);
  const [activeNotifications, setActiveNotifications] = useState<ActiveNotification[]>([]);
  const [activeModalNotification, setActiveModalNotification] = useState<ActiveNotification | null>(null);

  const workspaceSnapshotRef = useRef<WorkspaceSnapshotInput>({
    selectedTimezone,
    activeTab,
    tags,
    contacts,
    events,
    tasks,
    projects,
    workChunks,
    projectTasks,
    monthlyGoals,
    birthdays,
    subscriptions,
    timers,
    notes
  });
  workspaceSnapshotRef.current = {
    selectedTimezone,
    activeTab,
    tags,
    contacts,
    events,
    tasks,
    projects,
    workChunks,
    projectTasks,
    monthlyGoals,
    birthdays,
    subscriptions,
    timers,
    notes
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        setIsAiSchedulerOpen(prev => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Persist timers per authenticated user UID
  useEffect(() => {
    if (!cloudUid) return;
    try {
      localStorage.setItem(`chronos_timers_v1_${cloudUid}`, JSON.stringify(timers));
    } catch {}
  }, [timers, cloudUid]);

  // Hydrate & persist Temporary Quick Notes per authenticated user UID (never stored in Notes & Sticky until Done)
  useEffect(() => {
    if (!cloudUid) {
      quickNotesHydratedUidRef.current = null;
      setQuickNotes([]);
      return;
    }
    const loaded = loadQuickTempNotesForUser(cloudUid);
    quickNotesHydratedUidRef.current = cloudUid;
    setQuickNotes(loaded);
  }, [cloudUid]);

  useEffect(() => {
    if (!cloudUid || quickNotesHydratedUidRef.current !== cloudUid) return;
    try {
      localStorage.setItem(`chronos_quick_temp_notes_v1_${cloudUid}`, JSON.stringify(quickNotes));
    } catch {}
  }, [quickNotes, cloudUid]);

  // Global wall-clock ticker for running countdown timers (ticks across all tabs)
  const hasRunningTimers = timers.some(t => t.status === 'running');
  useEffect(() => {
    if (!hasRunningTimers) return;

    const tick = () => {
      const now = Date.now();
      const newlyCompleted: TimerItem[] = [];
      setTimers(prev => {
        let changed = false;
        const next = prev.map(t => {
          if (t.status !== 'running' || !t.endTimeMs) return t;
          const rem = Math.max(0, Math.ceil((t.endTimeMs - now) / 1000));
          if (rem <= 0) {
            changed = true;
            if (typeof window !== 'undefined' && 'Notification' in window && window.Notification.permission === 'granted') {
              try {
                new window.Notification(`Time's Up: ${t.label}`, {
                  body: `Your ${formatCountdown(t.durationSeconds)} timer hit 00:00.`
                });
              } catch {}
            }
            const completed: TimerItem = {
              ...t,
              status: 'completed' as const,
              remainingSeconds: 0,
              endTimeMs: undefined,
              completedAt: new Date().toISOString()
            };
            newlyCompleted.push(completed);
            return completed;
          }
          if (rem !== t.remainingSeconds) {
            changed = true;
            return { ...t, remainingSeconds: rem };
          }
          return t;
        });
        return changed ? next : prev;
      });

      if (cloudUid && newlyCompleted.length > 0) {
        newlyCompleted.forEach(ct => {
          saveTimerCloud(cloudUid, ct).catch(err => setCloudError(err instanceof Error ? err : new Error(String(err))));
        });
      }
    };

    tick();
    const interval = setInterval(tick, 250);
    return () => clearInterval(interval);
  }, [hasRunningTimers, cloudUid]);

  // Timer Handlers
  const handleCreateTimer = (
    label: string,
    durationSeconds: number,
    soundType: SoundType,
    repeatAlarm: boolean,
    autoStart = true
  ) => {
    const now = Date.now();
    const newTimer: TimerItem = {
      id: `timer-${now}-${Math.random().toString(36).substring(2, 6)}`,
      label,
      durationSeconds,
      remainingSeconds: durationSeconds,
      status: autoStart ? 'running' : 'idle',
      endTimeMs: autoStart ? now + durationSeconds * 1000 : undefined,
      soundType,
      repeatAlarm,
      createdAt: new Date().toISOString()
    };
    setTimers(prev => [newTimer, ...prev]);
    if (cloudUid) {
      saveTimerCloud(cloudUid, newTimer).catch(err => setCloudError(err instanceof Error ? err : new Error(String(err))));
    }
  };

  const handleStartTimer = (id: string) => {
    const now = Date.now();
    let updated: TimerItem | null = null;
    setTimers(prev =>
      prev.map(t => {
        if (t.id !== id) return t;
        const baseSeconds = t.remainingSeconds > 0 ? t.remainingSeconds : t.durationSeconds;
        updated = {
          ...t,
          remainingSeconds: baseSeconds,
          status: 'running',
          endTimeMs: now + baseSeconds * 1000,
          completedAt: undefined
        };
        return updated;
      })
    );
    if (cloudUid && updated) {
      saveTimerCloud(cloudUid, updated).catch(err => setCloudError(err instanceof Error ? err : new Error(String(err))));
    }
  };

  const handlePauseTimer = (id: string) => {
    const now = Date.now();
    let updated: TimerItem | null = null;
    setTimers(prev =>
      prev.map(t => {
        if (t.id !== id || t.status !== 'running') return t;
        const rem = t.endTimeMs ? Math.max(0, Math.ceil((t.endTimeMs - now) / 1000)) : t.remainingSeconds;
        updated = {
          ...t,
          remainingSeconds: rem,
          status: 'paused',
          endTimeMs: undefined
        };
        return updated;
      })
    );
    if (cloudUid && updated) {
      saveTimerCloud(cloudUid, updated).catch(err => setCloudError(err instanceof Error ? err : new Error(String(err))));
    }
  };

  const handleResetTimer = (id: string) => {
    let updated: TimerItem | null = null;
    setTimers(prev =>
      prev.map(t => {
        if (t.id !== id) return t;
        updated = {
          ...t,
          remainingSeconds: t.durationSeconds,
          status: 'idle',
          endTimeMs: undefined,
          completedAt: undefined
        };
        return updated;
      })
    );
    if (cloudUid && updated) {
      saveTimerCloud(cloudUid, updated).catch(err => setCloudError(err instanceof Error ? err : new Error(String(err))));
    }
  };

  const handleRestartTimer = (id: string) => {
    const now = Date.now();
    let updated: TimerItem | null = null;
    setTimers(prev =>
      prev.map(t => {
        if (t.id !== id) return t;
        updated = {
          ...t,
          remainingSeconds: t.durationSeconds,
          status: 'running',
          endTimeMs: now + t.durationSeconds * 1000,
          completedAt: undefined
        };
        return updated;
      })
    );
    if (cloudUid && updated) {
      saveTimerCloud(cloudUid, updated).catch(err => setCloudError(err instanceof Error ? err : new Error(String(err))));
    }
  };

  const handleExtendTimer = (id: string, extraSeconds: number) => {
    const now = Date.now();
    let updated: TimerItem | null = null;
    setTimers(prev =>
      prev.map(t => {
        if (t.id !== id) return t;
        if (t.status === 'running' && t.endTimeMs) {
          const currentRem = Math.max(0, Math.ceil((t.endTimeMs - now) / 1000));
          const nextRem = currentRem + extraSeconds;
          updated = {
            ...t,
            remainingSeconds: nextRem,
            durationSeconds: Math.max(t.durationSeconds, nextRem),
            endTimeMs: t.endTimeMs + extraSeconds * 1000
          };
          return updated;
        }
        if (t.status === 'completed') {
          updated = {
            ...t,
            remainingSeconds: extraSeconds,
            durationSeconds: Math.max(t.durationSeconds, extraSeconds),
            status: 'running',
            endTimeMs: now + extraSeconds * 1000,
            completedAt: undefined
          };
          return updated;
        }
        const nextRem = t.remainingSeconds + extraSeconds;
        updated = {
          ...t,
          remainingSeconds: nextRem,
          durationSeconds: Math.max(t.durationSeconds, nextRem)
        };
        return updated;
      })
    );
    if (cloudUid && updated) {
      saveTimerCloud(cloudUid, updated).catch(err => setCloudError(err instanceof Error ? err : new Error(String(err))));
    }
  };

  const archiveEntity = async (payload: {
    entityType: ArchiveEntityType;
    originalId: string;
    title: string;
    summary?: string;
    itemData: Record<string, unknown>;
    relatedChunks?: WorkChunkItem[];
    relatedTasks?: ProjectTaskItem[];
  }): Promise<boolean> => {
    const nowIso = new Date().toISOString();
    const safeOriginal = (payload.originalId || 'item').replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 80);
    const archiveEntry: ArchivedItem = {
      id: `arc-${payload.entityType}-${safeOriginal}-${Date.now()}`,
      entityType: payload.entityType,
      originalId: payload.originalId,
      title: (payload.title || 'Archived Item').trim().slice(0, 300) || 'Archived Item',
      summary: payload.summary ? payload.summary.trim().slice(0, 500) : undefined,
      archivedAt: nowIso,
      itemData: payload.itemData,
      relatedChunks:
        payload.relatedChunks && payload.relatedChunks.length > 0
          ? payload.relatedChunks
          : undefined,
      relatedTasks:
        payload.relatedTasks && payload.relatedTasks.length > 0
          ? payload.relatedTasks
          : undefined,
      createdAt: nowIso,
      updatedAt: nowIso
    };

    if (cloudUid) {
      try {
        await saveArchiveItemCloud(cloudUid, archiveEntry);
        showTransientNotice(`Moved "${archiveEntry.title}" to Archive.`);
        return true;
      } catch (err) {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
        return false;
      }
    }

    try {
      const res = await fetch('/api/archive', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(archiveEntry)
      });
      if (!res.ok) return false;
      const saved: ArchivedItem = await res.json();
      setArchiveItems(prev => [saved, ...prev.filter(a => a.id !== saved.id)]);
      showTransientNotice(`Moved "${archiveEntry.title}" to Archive.`);
      return true;
    } catch (err) {
      console.error('Error archiving item:', err);
      return false;
    }
  };

  const handleDeleteTimer = async (id: string): Promise<boolean> => {
    const target = timers.find(t => t.id === id);
    const confirmed = await askConfirmation({
      title: 'Delete Timer?',
      itemName: target?.label || 'Focus Timer',
      message: 'Are you sure you want to delete this timer?',
      detail: 'It will be moved to Archive so you can restore it later.',
      confirmLabel: 'Delete Timer'
    });
    if (!confirmed) return false;

    if (target) {
      const archivedOk = await archiveEntity({
        entityType: 'timer',
        originalId: target.id,
        title: target.label,
        summary: `Duration: ${Math.max(1, Math.round(target.durationSeconds / 60))}m · ${target.status}`,
        itemData: target as unknown as Record<string, unknown>
      });
      if (!archivedOk) return false;
    }
    setTimers(prev => prev.filter(t => t.id !== id));
    if (cloudUid) {
      deleteTimerCloud(cloudUid, id).catch(err => setCloudError(err instanceof Error ? err : new Error(String(err))));
    }
    return true;
  };

  const handleUpdateTimerSound = (id: string, soundType: SoundType, repeatAlarm: boolean) => {
    let updated: TimerItem | null = null;
    setTimers(prev =>
      prev.map(t => {
        if (t.id !== id) return t;
        updated = { ...t, soundType, repeatAlarm };
        return updated;
      })
    );
    if (cloudUid && updated) {
      saveTimerCloud(cloudUid, updated).catch(err => setCloudError(err instanceof Error ? err : new Error(String(err))));
    }
  };

  const clearWorkspaceState = () => {
    setEvents([]);
    setTags([]);
    setPrompts([]);
    setTasks([]);
    setTodos([]);
    setRequestedTodoSelect(null);
    setBirthdays([]);
    setContacts([]);
    setSubscriptions([]);
    setProjects([]);
    setWorkChunks([]);
    setProjectTasks([]);
    setMonthlyGoals([]);
    setGoalDefinitions([]);
    setRatingScales([]);
    setArchiveItems([]);
    setNotes([]);
    setNotesCount(0);
    setUnreadOutlookCount(0);
    setTimers(createDefaultTimers());
    setIsEventModalOpen(false);
    setIsTagModalOpen(false);
    setIsSyncModalOpen(false);
    setIsAiSchedulerOpen(false);
    setAiPrefillPrompt(null);
    setEditingEvent(null);
    setSelectedDate(undefined);
    setInitialContactForMeeting(undefined);
    setSelectedProjectIdForNav(undefined);
    setCloudNotice(null);
    setActiveNotifications([]);
    setActiveModalNotification(null);
    setIsAccessVerified(false);
    setActiveTab('appointments');
  };

  // Firebase Auth State Listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, user => {
      setFirebaseUser(user);
      setUserEmail(user?.email ?? null);
      setAuthReady(true);
      if (!user) {
        clearWorkspaceState();
      }
    });

    return () => unsubscribe();
  }, []);

  // Main Application (/) Allowlist Verification (completely separate from /admin)
  useEffect(() => {
    if (!authReady || isAdminRoute || isMaintenanceActive) {
      setAccessChecking(false);
      return;
    }

    if (!firebaseUser || !isGoogleUser) {
      setAccessChecking(false);
      clearWorkspaceState();
      return;
    }

    let cancelled = false;

    const verifyMainUserAllowlist = async () => {
      setAccessChecking(true);
      setAuthError(null);
      try {
        let allowed = false;
        let usedCloudFallback = false;

        try {
          const accessRes = await authFetch('/api/auth/access-status', {}, firebaseUser);
          if (cancelled) return;
          const contentType = accessRes.headers.get('content-type') || '';

          if (contentType.includes('application/json')) {
            const accessData = (await accessRes.json().catch(() => ({}))) as {
              allowed?: boolean;
              maintenance?: MaintenanceConfig;
            };

            if (accessRes.status === 503 && accessData?.maintenance?.enabled) {
              setMaintenanceStatus(accessData.maintenance);
              setAccessChecking(false);
              return;
            }

            allowed = accessRes.ok && Boolean(accessData?.allowed);
          } else {
            // Static Hosting (Spark plan) returns HTML instead of JSON for /api/*
            staticHostRef.current = true;
            usedCloudFallback = true;
          }
        } catch {
          usedCloudFallback = true;
        }

        if (usedCloudFallback) {
          const emailLower = (firebaseUser.email || '').trim().toLowerCase();
          const allowCheck = await checkUserEmailAllowedCloud(emailLower);
          if (cancelled) return;
          allowed = allowCheck.allowed;
          if (!allowed) {
            try {
              await getSuperAdminConfigCloud();
              if (cancelled) return;
              // firestore.rules restricts get on systemConfig/superAdmin strictly to isSuperAdmin()
              allowed = true;
            } catch {
              // Non-admin users are denied access to systemConfig/superAdmin by security rules
            }
          }
        }

        if (!allowed) {
          const rejectedEmail = firebaseUser.email || 'This Google account';
          clearWorkspaceState();
          setAccessChecking(false);
          await signOut(auth);
          if (!cancelled) {
            setAuthError(
              `${rejectedEmail} is not authorized to access timecrocs. Ask an administrator to register your email on /admin.`
            );
          }
          return;
        }

        setIsAccessVerified(true);
        await ensureUserProfile(firebaseUser);
        if (cancelled) return;

        const userTimers = loadCachedTimersForUser(firebaseUser.uid);
        setTimers(userTimers);
        timersRef.current = userTimers;

        const mig = await migrateLocalSqliteToFirestore(firebaseUser.uid, userTimers, {
          onlyIfCloudEmpty: true
        });
        if (!cancelled && mig.migrated && mig.itemCount > 0) {
          setCloudNotice(`Migrated ${mig.itemCount} local records into your Cloud Firestore workspace.`);
          setTimeout(() => setCloudNotice(null), 6000);
        }
      } catch (err) {
        if (!cancelled) {
          const errMsg = err instanceof Error ? err.message : String(err);
          clearWorkspaceState();
          await signOut(auth).catch(() => {});
          setAuthError(
            errMsg.toLowerCase().includes('permission')
              ? 'Access denied. Ask an administrator to enable your Gmail account in /admin.'
              : errMsg
          );
        }
      } finally {
        if (!cancelled) {
          setAccessChecking(false);
        }
      }
    };

    void verifyMainUserAllowlist();

    return () => {
      cancelled = true;
    };
  }, [authReady, isAdminRoute, isMaintenanceActive, firebaseUser, isGoogleUser]);

  // Cloud Firestore Real-time Sync (Main Workspace Only)
  useEffect(() => {
    if (!authReady || isAdminRoute || !cloudUid) return;

    setIsSyncing(true);
    const onErr = (err: Error) => setCloudError(err);

    const unsubs = [
      subscribeUserCollection(
        cloudUid,
        'tags',
        mapTagDoc,
        items => setTags(items),
        onErr
      ),
      subscribeUserCollection(
        cloudUid,
        'events',
        mapEventDoc,
        items => {
          setEvents(items.sort((a, b) => a.startTime.localeCompare(b.startTime)));
          setIsSyncing(false);
        },
        onErr
      ),
      subscribeUserCollection(
        cloudUid,
        'prompts',
        mapPromptDoc,
        items => setPrompts(items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))),
        onErr
      ),
      subscribeUserCollection(
        cloudUid,
        'tasks',
        mapTaskDoc,
        items => setTasks(items.sort((a, b) => b.createdAt.localeCompare(a.createdAt))),
        onErr
      ),
      subscribeUserCollection(
        cloudUid,
        'todos',
        mapTodoDoc,
        items =>
          setTodos(
            items.sort(
              (a, b) =>
                Number(a.completed) - Number(b.completed) ||
                Number(b.pinned) - Number(a.pinned) ||
                b.updatedAt.localeCompare(a.updatedAt)
            )
          ),
        onErr
      ),
      subscribeUserCollection(
        cloudUid,
        'notes',
        mapNoteDoc,
        items => {
          const active = items
            .filter(n => !n.archived)
            .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt));
          setNotes(active);
          setNotesCount(active.length);
        },
        onErr
      ),
      subscribeUserCollection(
        cloudUid,
        'birthdays',
        mapBirthdayDoc,
        items => setBirthdays(items.sort((a, b) => a.birthDate.localeCompare(b.birthDate))),
        onErr
      ),
      subscribeUserCollection(
        cloudUid,
        'contacts',
        mapContactDoc,
        items => setContacts(items.sort((a, b) => Number(b.favorite) - Number(a.favorite) || a.name.localeCompare(b.name))),
        onErr
      ),
      subscribeUserCollection(
        cloudUid,
        'subscriptions',
        mapSubscriptionDoc,
        items => setSubscriptions(items.sort((a, b) => a.nextBillingDate.localeCompare(b.nextBillingDate))),
        onErr
      ),
      subscribeUserCollection(
        cloudUid,
        'projects',
        mapProjectDoc,
        items => setProjects(items.sort((a, b) => (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31'))),
        onErr
      ),
      subscribeUserCollection(
        cloudUid,
        'workChunks',
        mapWorkChunkDoc,
        items =>
          setWorkChunks(
            items.sort(
              (a, b) => a.sortOrder - b.sortOrder || a.startDate.localeCompare(b.startDate)
            )
          ),
        onErr
      ),
      subscribeUserCollection(
        cloudUid,
        'projectTasks',
        mapProjectTaskDoc,
        items => setProjectTasks(items.sort((a, b) => a.orderIndex - b.orderIndex)),
        onErr
      ),
      subscribeUserCollection(
        cloudUid,
        'monthlyGoals',
        mapMonthlyGoalDoc,
        items => setMonthlyGoals(items.sort((a, b) => a.year - b.year || a.month - b.month || a.createdAt.localeCompare(b.createdAt))),
        onErr
      ),
      subscribeUserCollection(
        cloudUid,
        'goalDefinitions',
        mapGoalDefinitionDoc,
        items => setGoalDefinitions(items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))),
        onErr
      ),
      subscribeUserCollection(
        cloudUid,
        'ratingScales',
        mapRatingScaleDoc,
        items => setRatingScales(items.sort((a, b) => a.createdAt.localeCompare(b.createdAt))),
        onErr
      ),
      subscribeUserCollection(
        cloudUid,
        'archive',
        mapArchiveDoc,
        items => setArchiveItems(items.sort((a, b) => b.archivedAt.localeCompare(a.archivedAt))),
        onErr
      ),
      subscribeUserCollection(
        cloudUid,
        'timers',
        mapTimerDoc,
        items => {
          setTimers(items.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
        },
        onErr
      ),
      subscribeUserCollection(
        cloudUid,
        'outlookMessages',
        mapOutlookMessageDoc,
        msgs => setUnreadOutlookCount(msgs.filter(m => !m.isRead).length),
        onErr
      )
    ];

    return () => {
      unsubs.forEach(u => u());
    };
  }, [authReady, isAdminRoute, cloudUid]);

  useEffect(() => {
    // Listen for custom tab switch events (e.g. from SettingsView button)
    const handleTabSwitch = (e: any) => {
      if (e?.detail) {
        setActiveTab(e.detail);
      }
    };
    window.addEventListener('chronos_switch_tab', handleTabSwitch);
    return () => window.removeEventListener('chronos_switch_tab', handleTabSwitch);
  }, []);

  // Event Handlers
  const handleSaveEvent = async (event: CalendarEvent) => {
    if (cloudUid) {
      try {
        await saveEventCloud(cloudUid, event);
      } catch (err) {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
      }
      return;
    }

    try {
      const res = await fetch('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(event)
      });
      const saved = await res.json();
      setEvents(prev => {
        const idx = prev.findIndex(e => e.id === saved.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = saved;
          return next;
        }
        return [...prev, saved];
      });
    } catch (err) {
      console.error('Error saving event:', err);
    }
  };

  const handleDeleteEvent = async (id: string): Promise<boolean> => {
    const target = events.find(e => e.id === id);
    const confirmed = await askConfirmation({
      title: 'Delete Appointment?',
      itemName: target?.title || 'Appointment',
      message: 'Are you sure you want to delete this appointment?',
      detail: 'It will be moved to Archive so you can restore it later.',
      confirmLabel: 'Delete Appointment'
    });
    if (!confirmed) return false;

    if (target) {
      const archivedOk = await archiveEntity({
        entityType: 'event',
        originalId: target.id,
        title: target.title,
        summary: `${target.startTime.slice(0, 10)} · ${target.status}${target.location ? ` · ${target.location}` : ''}`,
        itemData: target as unknown as Record<string, unknown>
      });
      if (!archivedOk) return false;
    }

    if (editingEvent?.id === id) {
      setIsEventModalOpen(false);
      setInitialContactForMeeting(undefined);
    }

    if (cloudUid) {
      try {
        await deleteEventCloud(cloudUid, id);
      } catch (err) {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
      }
      return true;
    }

    try {
      await fetch(`/api/events/${id}`, { method: 'DELETE' });
      setEvents(prev => prev.filter(e => e.id !== id));
    } catch (err) {
      console.error('Error deleting event:', err);
    }
    return true;
  };

  const handleUpdateEventStatus = async (eventId: string, newStatus: EventStatus) => {
    const evt = events.find(e => e.id === eventId);
    if (!evt) return;
    const updated = { ...evt, status: newStatus, updatedAt: new Date().toISOString() };
    await handleSaveEvent(updated);
  };

  // Open actual appointment details modal directly from notification without redirecting away from current page
  const handleOpenEventFromNotification = (eventId: string) => {
    const evt = events.find(e => e.id === eventId);
    if (evt) {
      setEditingEvent(evt);
      setIsEventModalOpen(true);
    }
  };

  // Snooze appointment notification
  const handleSnoozeEvent = (eventId: string, minutes: number) => {
    const now = Date.now();
    const snoozeUntil = now + minutes * 60 * 1000;
    try {
      const stored = JSON.parse(localStorage.getItem('chronos_snoozed_events') || '{}');
      stored[eventId] = { snoozeUntil, minutes };
      localStorage.setItem('chronos_snoozed_events', JSON.stringify(stored));
      window.dispatchEvent(new CustomEvent('chronos_snooze_event', { detail: { eventId, snoozeUntil, minutes } }));
    } catch (e) {
      console.warn('Failed to persist snooze in App:', e);
    }
  };

  // Task Handlers
  const handleSaveTask = async (task: Partial<TaskItem>) => {
    if (cloudUid) {
      try {
        await saveTaskCloud(cloudUid, task);
      } catch (err) {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
      }
      return;
    }

    const fullTask: TaskItem = {
      id: task.id || `tsk-${Date.now()}`,
      title: task.title || 'Untitled Task',
      dueDate: task.dueDate,
      status: task.status || 'todo',
      tagId: task.tagId,
      priority: task.priority || 'medium',
      notes: task.notes,
      recurrence: task.recurrence || 'none',
      createdAt: task.createdAt || new Date().toISOString()
    };

    try {
      const res = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(fullTask)
      });
      const saved = await res.json();
      setTasks(prev => {
        const idx = prev.findIndex(t => t.id === saved.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = saved;
          return next;
        }
        return [saved, ...prev];
      });
    } catch (err) {
      console.error('Error saving task:', err);
    }
  };

  const handleDeleteTask = async (id: string): Promise<boolean> => {
    const target = tasks.find(t => t.id === id);
    const confirmed = await askConfirmation({
      title: 'Delete Task?',
      itemName: target?.title || 'Kanban Task',
      message: 'Are you sure you want to delete this task?',
      detail: 'It will be moved to Archive so you can restore it later.',
      confirmLabel: 'Delete Task'
    });
    if (!confirmed) return false;

    if (target) {
      const archivedOk = await archiveEntity({
        entityType: 'task',
        originalId: target.id,
        title: target.title,
        summary: `Priority: ${target.priority} · ${target.status}${target.dueDate ? ` · Due ${target.dueDate.slice(0, 10)}` : ''}`,
        itemData: target as unknown as Record<string, unknown>
      });
      if (!archivedOk) return false;
    }

    if (cloudUid) {
      try {
        await deleteTaskCloud(cloudUid, id);
      } catch (err) {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
      }
      return true;
    }

    try {
      await fetch(`/api/tasks/${id}`, { method: 'DELETE' });
      setTasks(prev => prev.filter(t => t.id !== id));
    } catch (err) {
      console.error('Error deleting task:', err);
    }
    return true;
  };

  const handleUpdateTaskStatus = async (taskId: string, newStatus: EventStatus) => {
    const task = tasks.find(t => t.id === taskId);
    if (!task) return;
    const updated = { ...task, status: newStatus };
    await handleSaveTask(updated);
  };

  // Todo Handlers (Quick Todos + Long Todos)
  const handleSaveTodo = async (todo: Partial<TodoItem>): Promise<TodoItem | void> => {
    if (cloudUid) {
      try {
        return await saveTodoCloud(cloudUid, todo);
      } catch (err) {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
        return;
      }
    }

    const nowIso = new Date().toISOString();
    const completed = Boolean(todo.completed);
    const fullTodo: TodoItem = {
      id: todo.id || `todo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: (todo.title || 'Untitled Todo').trim().slice(0, 300),
      details: todo.details,
      todoType: todo.todoType === 'long' ? 'long' : 'quick',
      completed,
      priority: todo.priority || 'medium',
      dueDate: todo.dueDate || undefined,
      dueTime: todo.dueTime || undefined,
      pinned: Boolean(todo.pinned),
      tags: Array.isArray(todo.tags) ? todo.tags : [],
      subtasks: Array.isArray(todo.subtasks) ? todo.subtasks : [],
      completedAt: completed ? todo.completedAt || nowIso : undefined,
      createdAt: todo.createdAt || nowIso,
      updatedAt: nowIso
    };

    try {
      const res = await fetch('/api/todos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(fullTodo)
      });
      if (res.ok) {
        const saved: TodoItem = await res.json();
        setTodos(prev => {
          const idx = prev.findIndex(t => t.id === saved.id);
          return idx >= 0 ? prev.map(t => (t.id === saved.id ? saved : t)) : [saved, ...prev];
        });
        return saved;
      }
    } catch (err) {
      console.error('Error saving todo:', err);
    }
  };

  const handleToggleTodoComplete = async (todo: TodoItem) => {
    const nextCompleted = !todo.completed;
    const nowIso = new Date().toISOString();
    if (nextCompleted) {
      playSound('crystal_pulse');
    } else {
      playSound('subtle_click');
    }
    await handleSaveTodo({
      ...todo,
      completed: nextCompleted,
      completedAt: nextCompleted ? nowIso : undefined,
      updatedAt: nowIso
    });
  };

  const handleDeleteTodo = async (id: string): Promise<boolean> => {
    const target = todos.find(t => t.id === id);
    const confirmed = await askConfirmation({
      title: 'Delete Todo?',
      itemName: target?.title || 'Todo',
      message: 'Are you sure you want to delete this todo?',
      detail: 'It will be moved to Archive so you can restore it later.',
      confirmLabel: 'Delete Todo'
    });
    if (!confirmed) return false;

    if (target) {
      const archivedOk = await archiveEntity({
        entityType: 'todo',
        originalId: target.id,
        title: target.title,
        summary: `${target.todoType === 'long' ? 'Long' : 'Quick'} · ${target.priority}${target.dueDate ? ` · Due ${target.dueDate}` : ''}`,
        itemData: target as unknown as Record<string, unknown>
      });
      if (!archivedOk) return false;
    }

    if (cloudUid) {
      try {
        await deleteTodoCloud(cloudUid, id);
      } catch (err) {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
      }
      return true;
    }

    try {
      await fetch(`/api/todos/${id}`, { method: 'DELETE' });
      setTodos(prev => prev.filter(t => t.id !== id));
    } catch (err) {
      console.error('Error deleting todo:', err);
    }
    return true;
  };

  // Note Handlers (Cloud Firestore + SQLite fallback)
  const handleSaveNote = async (note: Partial<NoteItem>): Promise<NoteItem | void> => {
    if (cloudUid) {
      try {
        return await saveNoteCloud(cloudUid, note);
      } catch (err) {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
        return;
      }
    }

    try {
      const res = await fetch('/api/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(note)
      });
      if (res.ok) {
        const saved: NoteItem = await res.json();
        setNotes(prev => {
          const idx = prev.findIndex(n => n.id === saved.id);
          const next = idx >= 0 ? prev.map(n => (n.id === saved.id ? saved : n)) : [saved, ...prev];
          setNotesCount(next.length);
          return next;
        });
        return saved;
      }
    } catch (err) {
      console.error('Error saving note:', err);
    }
  };

  // Temporary Quick Note Handlers (stay temp until Done -> converted to Notes & Sticky)
  const handleCreateQuickNote = () => {
    const nowIso = new Date().toISOString();
    const id = `qnote-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const openCount = quickNotes.filter(n => !n.minimized).length;
    const cascade = (openCount % 5) * 24;
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    const initialX = Math.max(12, Math.min(vw - 360 - cascade, vw - 360));
    const initialY = Math.max(58, Math.min(64 + cascade, vh - 320));

    setQuickNotes(prev => {
      const maxZ = prev.reduce((acc, n) => Math.max(acc, n.zIndex || 0), 0);
      const nextNote: QuickTempNote = {
        id,
        title: '',
        content: '',
        color: 'yellow',
        targetType: 'sticky',
        minimized: false,
        x: initialX,
        y: initialY,
        zIndex: maxZ + 1,
        createdAt: nowIso,
        updatedAt: nowIso
      };
      return [...prev, nextNote];
    });
    setNewestQuickNoteId(id);
    if (soundEnabled) playSound('subtle_click');
  };

  const handleUpdateQuickNote = (id: string, patch: Partial<QuickTempNote>) => {
    const nowIso = new Date().toISOString();
    setQuickNotes(prev =>
      prev.map(n => (n.id === id ? { ...n, ...patch, updatedAt: nowIso } : n))
    );
  };

  const handleFocusQuickNote = (id: string) => {
    setQuickNotes(prev => {
      const sorted = [...prev].sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));
      let nextZ = 1;
      const zMap = new Map<string, number>();
      sorted.forEach(item => {
        if (item.id !== id) {
          zMap.set(item.id, nextZ++);
        }
      });
      zMap.set(id, nextZ);
      return prev.map(n => ({ ...n, zIndex: zMap.get(n.id) ?? n.zIndex }));
    });
  };

  const handleMinimizeQuickNote = (id: string) => {
    setQuickNotes(prev =>
      prev.map(n => (n.id === id ? { ...n, minimized: true, updatedAt: new Date().toISOString() } : n))
    );
    if (newestQuickNoteId === id) setNewestQuickNoteId(null);
  };

  const handleRestoreQuickNote = (id: string) => {
    setQuickNotes(prev => {
      const maxZ = prev.reduce((acc, n) => Math.max(acc, n.zIndex || 0), 0);
      return prev.map(n =>
        n.id === id
          ? { ...n, minimized: false, zIndex: maxZ + 1, updatedAt: new Date().toISOString() }
          : n
      );
    });
    setNewestQuickNoteId(id);
  };

  const handleDiscardQuickNote = (id: string) => {
    setQuickNotes(prev => prev.filter(n => n.id !== id));
    if (newestQuickNoteId === id) setNewestQuickNoteId(null);
  };

  const handleDoneQuickNote = async (id: string) => {
    const target = quickNotes.find(n => n.id === id);
    if (!target) return;

    const trimmedTitle = target.title.trim();
    const trimmedContent = target.content.trim();
    if (!trimmedTitle && !trimmedContent) return;

    const derivedTitle =
      trimmedTitle ||
      trimmedContent.split('\n').find(line => line.trim())?.trim().slice(0, 80) ||
      'Quick Attention Note';

    const convertedContent =
      target.targetType === 'document'
        ? quickNoteTextToDocumentHtml(target.content)
        : target.content;

    const nowIso = new Date().toISOString();
    const saved = await handleSaveNote({
      id: `note-${Date.now()}`,
      title: derivedTitle,
      content: convertedContent,
      type: target.targetType,
      color: target.color,
      pinned: false,
      tags: ['quick-note', 'attention'],
      archived: false,
      createdAt: nowIso,
      updatedAt: nowIso
    });

    if (saved || cloudUid) {
      setQuickNotes(prev => prev.filter(n => n.id !== id));
      if (newestQuickNoteId === id) setNewestQuickNoteId(null);
      if (soundEnabled) playSound('crystal_pulse');
      showTransientNotice('Quick note moved to Notes & Sticky.');
    }
  };

  const handleDeleteNote = async (id: string): Promise<boolean> => {
    const target = notes.find(n => n.id === id);
    const confirmed = await askConfirmation({
      title: 'Delete Note?',
      itemName: target?.title || 'Untitled Note',
      message: 'Are you sure you want to delete this note?',
      detail: 'It will be moved to Archive so you can restore it later.',
      confirmLabel: 'Delete Note'
    });
    if (!confirmed) return false;

    if (target) {
      const archivedOk = await archiveEntity({
        entityType: 'note',
        originalId: target.id,
        title: target.title,
        summary: `${target.type === 'sticky' ? 'Sticky Note' : 'Document'} · ${target.color}`,
        itemData: target as unknown as Record<string, unknown>
      });
      if (!archivedOk) return false;
    }

    if (cloudUid) {
      try {
        await deleteNoteCloud(cloudUid, id);
      } catch (err) {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
      }
      return true;
    }

    try {
      await fetch(`/api/notes/${id}`, { method: 'DELETE' });
      setNotes(prev => {
        const next = prev.filter(n => n.id !== id);
        setNotesCount(next.length);
        return next;
      });
    } catch (err) {
      console.error('Error deleting note:', err);
    }
    return true;
  };

  const handleTogglePinNote = async (id: string) => {
    const existing = notes.find(n => n.id === id);
    if (!existing) return;

    if (cloudUid) {
      try {
        await saveNoteCloud(cloudUid, { ...existing, pinned: !existing.pinned });
      } catch (err) {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
      }
      return;
    }

    try {
      const res = await fetch(`/api/notes/${id}/pin`, { method: 'PATCH' });
      if (res.ok) {
        const data = await res.json();
        setNotes(prev => prev.map(n => (n.id === id ? { ...n, pinned: data.pinned } : n)));
      }
    } catch (err) {
      console.error('Error toggling pin:', err);
    }
  };

  // Tag Handlers
  const handleSaveTag = async (tag: CustomTag) => {
    if (cloudUid) {
      try {
        await saveTagCloud(cloudUid, tag);
      } catch (err) {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
      }
      return;
    }

    try {
      const res = await fetch('/api/tags', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(tag)
      });
      const saved = await res.json();
      setTags(prev => {
        const idx = prev.findIndex(t => t.id === saved.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = saved;
          return next;
        }
        return [...prev, saved];
      });
    } catch (err) {
      console.error('Error saving tag:', err);
    }
  };

  const handleDeleteTag = async (id: string): Promise<boolean> => {
    const target = tags.find(t => t.id === id);
    const confirmed = await askConfirmation({
      title: 'Delete Tag?',
      itemName: target ? `#${target.name}` : 'Tag',
      message: 'Are you sure you want to delete this tag?',
      detail: 'It will be moved to Archive so you can restore it later.',
      confirmLabel: 'Delete Tag'
    });
    if (!confirmed) return false;

    if (target) {
      const archivedOk = await archiveEntity({
        entityType: 'tag',
        originalId: target.id,
        title: target.name,
        summary: `Priority: ${target.priority} · Lead ${target.notificationLeadMinutes}m`,
        itemData: target as unknown as Record<string, unknown>
      });
      if (!archivedOk) return false;
    }

    if (cloudUid) {
      try {
        await deleteTagCloud(cloudUid, id);
      } catch (err) {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
      }
      return true;
    }

    try {
      await fetch(`/api/tags/${id}`, { method: 'DELETE' });
      setTags(prev => prev.filter(t => t.id !== id));
    } catch (err) {
      console.error('Error deleting tag:', err);
    }
    return true;
  };

  const handleResetTagsToDefault = async () => {
    if (cloudUid) {
      try {
        await resetTagsToDefaultCloud(cloudUid);
      } catch (err) {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
      }
      return;
    }

    try {
      const res = await fetch('/api/tags/reset-defaults', { method: 'POST' });
      if (res.ok) {
        const defaultTags = await res.json();
        if (Array.isArray(defaultTags)) {
          setTags(defaultTags);
        }
      }
    } catch (err) {
      console.error('Error resetting tags to default:', err);
    }
  };

  const handleResetAllSettings = async (options?: { resetTags?: boolean }) => {
    // 1. Navigation Placement -> 'left'
    handleSetNavPosition('left');

    // 2. Default Timezone -> System local timezone
    const systemTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    handleSetDefaultTimezone(systemTz);

    // 3. Audio & Volume
    setSoundEnabled(true);
    localStorage.setItem('chronos_audio_volume', '0.8');

    // 4. LocalStorage keys
    localStorage.setItem('chronos_clock_format', '12h');
    localStorage.setItem('chronos_default_duration', '30');
    localStorage.setItem('chronos_week_start', 'sunday');

    // Notify listeners
    window.dispatchEvent(new CustomEvent('chronos_clock_format_changed', { detail: '12h' }));
    window.dispatchEvent(new CustomEvent('chronos_settings_reset'));

    // 5. If requested, reset tags to default
    if (options?.resetTags) {
      await handleResetTagsToDefault();
    }
  };

  // Prompt Handlers
  const handleSavePrompt = async (prompt: PromptItem) => {
    if (cloudUid) {
      try {
        await savePromptCloud(cloudUid, prompt);
      } catch (err) {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
      }
      return;
    }

    try {
      const res = await fetch('/api/prompts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(prompt)
      });
      const saved = await res.json();
      setPrompts(prev => {
        const idx = prev.findIndex(p => p.id === saved.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = saved;
          return next;
        }
        return [saved, ...prev];
      });
    } catch (err) {
      console.error('Error saving prompt:', err);
    }
  };

  const handleDeletePrompt = async (id: string): Promise<boolean> => {
    const target = prompts.find(p => p.id === id);
    const confirmed = await askConfirmation({
      title: 'Delete Prompt Template?',
      itemName: target?.title || 'Prompt Template',
      message: 'Are you sure you want to delete this prompt template?',
      detail: 'It will be moved to Archive so you can restore it later.',
      confirmLabel: 'Delete Prompt'
    });
    if (!confirmed) return false;

    if (target) {
      const archivedOk = await archiveEntity({
        entityType: 'prompt',
        originalId: target.id,
        title: target.title,
        summary: target.category ? `Category: ${target.category}` : 'Prompt template',
        itemData: target as unknown as Record<string, unknown>
      });
      if (!archivedOk) return false;
    }

    if (cloudUid) {
      try {
        await deletePromptCloud(cloudUid, id);
      } catch (err) {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
      }
      return true;
    }

    try {
      await fetch(`/api/prompts/${id}`, { method: 'DELETE' });
      setPrompts(prev => prev.filter(p => p.id !== id));
    } catch (err) {
      console.error('Error deleting prompt:', err);
    }
    return true;
  };

  // Birthday Handlers
  const handleSaveBirthday = async (birthday: BirthdayItem) => {
    if (cloudUid) {
      try {
        await saveBirthdayCloud(cloudUid, birthday, true);
      } catch (err) {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
      }
      return;
    }

    try {
      const res = await fetch('/api/birthdays', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(birthday)
      });
      const saved = await res.json();
      setBirthdays(prev => {
        const idx = prev.findIndex(b => b.id === saved.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = saved;
          return next;
        }
        return [...prev, saved];
      });

      // Reload events to keep calendar sync up to date
      fetch('/api/events')
        .then(r => r.json())
        .then(evts => { if (Array.isArray(evts)) setEvents(evts); })
        .catch(() => {});
    } catch (err) {
      console.error('Error saving birthday:', err);
    }
  };

  const handleDeleteBirthday = async (id: string): Promise<boolean> => {
    const target = birthdays.find(b => b.id === id);
    const confirmed = await askConfirmation({
      title: 'Delete Birthday?',
      itemName: target?.name || 'Birthday Entry',
      message: 'Are you sure you want to delete this birthday reminder?',
      detail: 'It will be moved to Archive so you can restore it later.',
      confirmLabel: 'Delete Birthday'
    });
    if (!confirmed) return false;

    if (target) {
      const archivedOk = await archiveEntity({
        entityType: 'birthday',
        originalId: target.id,
        title: target.name,
        summary: `Birthday ${target.birthDate} (${target.relationship})`,
        itemData: target as unknown as Record<string, unknown>
      });
      if (!archivedOk) return false;
    }

    if (cloudUid) {
      const cloudTarget = target || ({ id } as BirthdayItem);
      try {
        await deleteBirthdayCloud(cloudUid, cloudTarget);
      } catch (err) {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
      }
      return true;
    }

    try {
      await fetch(`/api/birthdays/${id}`, { method: 'DELETE' });
      setBirthdays(prev => prev.filter(b => b.id !== id));
      setEvents(prev => prev.filter(e => e.id !== `evt-bday-${id}`));
    } catch (err) {
      console.error('Error deleting birthday:', err);
    }
    return true;
  };

  const handleMarkWished = async (id: string, year: number) => {
    if (cloudUid) {
      const existing = birthdays.find(b => b.id === id);
      if (!existing) return;
      try {
        await saveBirthdayCloud(cloudUid, { ...existing, wishedYear: year }, false);
      } catch (err) {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
      }
      return;
    }

    try {
      await fetch(`/api/birthdays/${id}/wished`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ year })
      });
      setBirthdays(prev => prev.map(b => (b.id === id ? { ...b, wishedYear: year } : b)));
    } catch (err) {
      console.error('Error marking birthday wished:', err);
    }
  };

  // Contacts Handlers
  const handleSaveContact = async (contact: ContactItem) => {
    if (cloudUid) {
      try {
        await saveContactCloud(cloudUid, contact, birthdays, true);
      } catch (err) {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
      }
      return;
    }

    try {
      const res = await fetch('/api/contacts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(contact)
      });
      const saved = await res.json();
      setContacts(prev => {
        const idx = prev.findIndex(c => c.id === saved.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = saved;
          return next;
        }
        return [saved, ...prev];
      });

      // Reload birthdays & events in case a birthday was synchronized
      fetch('/api/birthdays')
        .then(r => r.json())
        .then(bdays => { if (Array.isArray(bdays)) setBirthdays(bdays); });
      fetch('/api/events')
        .then(r => r.json())
        .then(evts => { if (Array.isArray(evts)) setEvents(evts); });
    } catch (err) {
      console.error('Error saving contact:', err);
    }
  };

  const handleDeleteContact = async (id: string): Promise<boolean> => {
    const target = contacts.find(c => c.id === id);
    const confirmed = await askConfirmation({
      title: 'Delete Contact?',
      itemName: target?.name || 'Contact',
      message: 'Are you sure you want to delete this contact?',
      detail: 'It will be moved to Archive so you can restore it later.',
      confirmLabel: 'Delete Contact'
    });
    if (!confirmed) return false;

    if (target) {
      const archivedOk = await archiveEntity({
        entityType: 'contact',
        originalId: target.id,
        title: target.name,
        summary: [target.company, target.email, target.category].filter(Boolean).join(' · '),
        itemData: target as unknown as Record<string, unknown>
      });
      if (!archivedOk) return false;
    }

    if (cloudUid) {
      try {
        await deleteContactCloud(cloudUid, id);
      } catch (err) {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
      }
      return true;
    }

    try {
      await fetch(`/api/contacts/${id}`, { method: 'DELETE' });
      setContacts(prev => prev.filter(c => c.id !== id));
    } catch (err) {
      console.error('Error deleting contact:', err);
    }
    return true;
  };

  const handleToggleFavoriteContact = async (id: string) => {
    if (cloudUid) {
      const existing = contacts.find(c => c.id === id);
      if (!existing) return;
      try {
        await saveContactCloud(cloudUid, { ...existing, favorite: !existing.favorite }, birthdays, false);
      } catch (err) {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
      }
      return;
    }

    try {
      const res = await fetch(`/api/contacts/${id}/favorite`, { method: 'PATCH' });
      const data = await res.json();
      setContacts(prev => prev.map(c => (c.id === id ? { ...c, favorite: data.favorite } : c)));
    } catch (err) {
      console.error('Error toggling contact favorite:', err);
    }
  };

  // Real Firebase Google Login / Logout
  const handleGoogleLogin = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      if (!result.user.emailVerified) {
        setAuthError('Your Google account email must be verified to access timecrocs.');
      }
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError('Google sign-in was cancelled. Click "Continue with Google" when ready.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError('The sign-in popup was blocked by your browser. Please allow popups for this site and try again.');
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError('This domain is not authorized in Firebase Authentication settings.');
      } else if (code === 'auth/network-request-failed') {
        setAuthError('Network error while contacting Google Sign-In. Check your connection and try again.');
      } else {
        console.error('Google Sign-In error:', err);
        setAuthError(err?.message || 'Unable to sign in with Google right now. Please try again.');
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleGoogleLogout = async () => {
    try {
      await signOut(auth);
      clearWorkspaceState();
      setAuthError(null);
    } catch (err) {
      console.error('Google Sign-Out error:', err);
    }
  };

  const handleManualMigrateToCloud = async () => {
    if (!cloudUid) {
      return { migrated: false, itemCount: 0 };
    }
    return migrateLocalSqliteToFirestore(cloudUid, timersRef.current, { onlyIfCloudEmpty: false });
  };

  // Subscription Handlers
  const handleSaveSubscription = async (sub: SubscriptionItem) => {
    if (cloudUid) {
      try {
        await saveSubscriptionCloud(cloudUid, sub);
      } catch (err) {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
      }
      return;
    }

    try {
      const res = await fetch('/api/subscriptions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sub)
      });
      const saved = await res.json();
      setSubscriptions(prev => {
        const idx = prev.findIndex(s => s.id === saved.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = saved;
          return next;
        }
        return [...prev, saved];
      });
    } catch (err) {
      console.error('Error saving subscription:', err);
    }
  };

  const handleDeleteSubscription = async (id: string): Promise<boolean> => {
    const target = subscriptions.find(s => s.id === id);
    const confirmed = await askConfirmation({
      title: 'Delete Subscription?',
      itemName: target?.name || 'Subscription',
      message: 'Are you sure you want to delete this subscription?',
      detail: 'It will be moved to Archive so you can restore it later.',
      confirmLabel: 'Delete Subscription'
    });
    if (!confirmed) return false;

    if (target) {
      const archivedOk = await archiveEntity({
        entityType: 'subscription',
        originalId: target.id,
        title: target.name,
        summary: `${target.currency} ${target.cost.toFixed(2)} / ${target.billingCycle} · Next ${target.nextBillingDate}`,
        itemData: target as unknown as Record<string, unknown>
      });
      if (!archivedOk) return false;
    }

    if (cloudUid) {
      try {
        await deleteSubscriptionCloud(cloudUid, id);
      } catch (err) {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
      }
      return true;
    }

    try {
      await fetch(`/api/subscriptions/${id}`, { method: 'DELETE' });
      setSubscriptions(prev => prev.filter(s => s.id !== id));
    } catch (err) {
      console.error('Error deleting subscription:', err);
    }
    return true;
  };

  const handleRenewSubscription = async (id: string) => {
    if (cloudUid) {
      const existing = subscriptions.find(s => s.id === id);
      if (!existing) return;
      try {
        await renewSubscriptionCloud(cloudUid, existing);
      } catch (err) {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
      }
      return;
    }

    try {
      const res = await fetch(`/api/subscriptions/${id}/renew`, { method: 'POST' });
      if (res.ok) {
        const updated = await res.json();
        setSubscriptions(prev => prev.map(s => (s.id === id ? updated : s)));
      }
    } catch (err) {
      console.error('Error renewing subscription:', err);
    }
  };

  // Project & Project Task Handlers
  const handleSaveProject = async (project: ProjectItem) => {
    if (cloudUid) {
      try {
        await saveProjectCloud(cloudUid, project);
      } catch (err) {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
      }
      return;
    }

    try {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(project)
      });
      const saved = await res.json();
      setProjects(prev => {
        const idx = prev.findIndex(p => p.id === saved.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = saved;
          return next;
        }
        return [...prev, saved];
      });
    } catch (err) {
      console.error('Error saving project:', err);
    }
  };

  const handleCompleteProject = async (project: ProjectItem) => {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const finalElapsed =
      project.isFreeform || project.timerStartedAtMs !== undefined || (project.elapsedSeconds ?? 0) > 0
        ? getProjectCurrentElapsedSeconds(project, nowMs)
        : project.elapsedSeconds;
    await handleSaveProject({
      ...project,
      status: 'completed',
      actualStartAt:
        project.actualStartAt ||
        (project.timerStartedAtMs ? new Date(project.timerStartedAtMs).toISOString() : undefined),
      elapsedSeconds: finalElapsed,
      timerStartedAtMs: undefined,
      completedAt: project.completedAt || nowIso,
      updatedAt: nowIso
    });
    setActiveNotifications(prev =>
      prev.filter(n => !(n.type === 'project' && n.projectId === project.id))
    );
    if (soundEnabled) {
      playSound('crystal_pulse');
    }
    showTransientNotice(`Project "${project.name}" closed and moved to Done List.`);
  };

  const handleStartProjectRealtime = (projectId: string) => {
    const project = projects.find(p => p.id === projectId);
    if (!project) return;
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    void handleSaveProject({
      ...project,
      isFreeform: true,
      status: 'active',
      actualStartAt: project.actualStartAt || nowIso,
      completedAt: undefined,
      timerStartedAtMs: nowMs,
      updatedAt: nowIso
    });
  };

  const handlePauseProjectRealtime = (projectId: string) => {
    const project = projects.find(p => p.id === projectId);
    if (!project || !project.timerStartedAtMs) return;
    const nowMs = Date.now();
    const elapsed = getProjectCurrentElapsedSeconds(project, nowMs);
    void handleSaveProject({
      ...project,
      elapsedSeconds: elapsed,
      timerStartedAtMs: undefined,
      updatedAt: new Date(nowMs).toISOString()
    });
  };

  const handleEndProjectRealtime = (projectId: string) => {
    const project = projects.find(p => p.id === projectId);
    if (!project) return;
    void handleCompleteProject(project);
  };

  const handleDeleteProject = async (id: string): Promise<boolean> => {
    const target = projects.find(p => p.id === id);
    const childChunks = workChunks.filter(wc => wc.projectId === id);
    const childTasks = projectTasks.filter(pt => pt.projectId === id);
    const confirmed = await askConfirmation({
      title: 'Delete Project?',
      itemName: target?.name || 'Project',
      message: 'Are you sure you want to delete this project?',
      detail: `This project along with ${childChunks.length} work ${childChunks.length === 1 ? 'chunk' : 'chunks'} and ${childTasks.length} ${childTasks.length === 1 ? 'task' : 'tasks'} will be moved to Archive.`,
      confirmLabel: 'Delete Project'
    });
    if (!confirmed) return false;

    if (target) {
      const dueSummary =
        target.hasDeadline === false || !target.dueDate
          ? 'Real-Time Open-Ended'
          : `Due ${target.dueDate}`;
      const archivedOk = await archiveEntity({
        entityType: 'project',
        originalId: target.id,
        title: target.name,
        summary: `${dueSummary} · ${childChunks.length} ${childChunks.length === 1 ? 'chunk' : 'chunks'} · ${childTasks.length} ${childTasks.length === 1 ? 'task' : 'tasks'}`,
        itemData: target as unknown as Record<string, unknown>,
        relatedChunks: childChunks,
        relatedTasks: childTasks
      });
      if (!archivedOk) return false;
    }

    if (cloudUid) {
      try {
        await deleteProjectCloud(cloudUid, id, projectTasks, workChunks);
      } catch (err) {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
      }
      return true;
    }

    try {
      await fetch(`/api/projects/${id}`, { method: 'DELETE' });
      setProjects(prev => prev.filter(p => p.id !== id));
      setWorkChunks(prev => prev.filter(wc => wc.projectId !== id));
      setProjectTasks(prev => prev.filter(t => t.projectId !== id));
    } catch (err) {
      console.error('Error deleting project:', err);
    }
    return true;
  };

  // Work Chunk Handlers
  const handleSaveWorkChunk = async (chunk: WorkChunkItem) => {
    if (cloudUid) {
      try {
        await saveWorkChunkCloud(cloudUid, chunk);
      } catch (err) {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
      }
      return;
    }

    try {
      const res = await fetch('/api/work-chunks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(chunk)
      });
      const saved = await res.json();
      setWorkChunks(prev => {
        const idx = prev.findIndex(wc => wc.id === saved.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = saved;
          return next.sort((a, b) => a.sortOrder - b.sortOrder);
        }
        return [...prev, saved].sort((a, b) => a.sortOrder - b.sortOrder);
      });
    } catch (err) {
      console.error('Error saving work chunk:', err);
    }
  };

  const handleReorderWorkChunks = async (chunks: WorkChunkItem[]) => {
    if (chunks.length === 0) return;
    if (cloudUid) {
      try {
        await reorderWorkChunksCloud(cloudUid, chunks);
      } catch (err) {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
      }
      return;
    }

    try {
      await fetch('/api/work-chunks/reorder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          updates: chunks.map(c => ({ id: c.id, sortOrder: c.sortOrder }))
        })
      });
      const orderMap = new Map(chunks.map(c => [c.id, c.sortOrder]));
      setWorkChunks(prev =>
        prev
          .map(wc => (orderMap.has(wc.id) ? { ...wc, sortOrder: orderMap.get(wc.id)! } : wc))
          .sort((a, b) => a.sortOrder - b.sortOrder)
      );
    } catch (err) {
      console.error('Error reordering work chunks:', err);
    }
  };

  const handleDeleteWorkChunk = async (id: string): Promise<boolean> => {
    const target = workChunks.find(wc => wc.id === id);
    const childTasks = projectTasks.filter(pt => pt.workChunkId === id);
    const confirmed = await askConfirmation({
      title: 'Delete Work Chunk?',
      itemName: target?.title || 'Work Chunk',
      message: 'Are you sure you want to delete this work chunk?',
      detail: `This work chunk and its ${childTasks.length} ${childTasks.length === 1 ? 'task' : 'tasks'} will be moved to Archive.`,
      confirmLabel: 'Delete Work Chunk'
    });
    if (!confirmed) return false;

    if (target) {
      const parentProj = projects.find(p => p.id === target.projectId);
      const archivedOk = await archiveEntity({
        entityType: 'work_chunk',
        originalId: target.id,
        title: target.title,
        summary: `${parentProj ? `${parentProj.name} · ` : ''}${target.startDate} → ${target.targetEndDate} · ${childTasks.length} ${childTasks.length === 1 ? 'task' : 'tasks'}`,
        itemData: target as unknown as Record<string, unknown>,
        relatedTasks: childTasks
      });
      if (!archivedOk) return false;
    }

    if (cloudUid) {
      try {
        await deleteWorkChunkCloud(cloudUid, id, projectTasks);
      } catch (err) {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
      }
      return true;
    }

    try {
      await fetch(`/api/work-chunks/${id}`, { method: 'DELETE' });
      setWorkChunks(prev => prev.filter(wc => wc.id !== id));
      setProjectTasks(prev => prev.filter(t => t.workChunkId !== id));
    } catch (err) {
      console.error('Error deleting work chunk:', err);
    }
    return true;
  };

  const handleSaveProjectTask = async (task: ProjectTaskItem) => {
    if (cloudUid) {
      try {
        await saveProjectTaskCloud(cloudUid, task);
      } catch (err) {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
      }
      return;
    }

    try {
      const res = await fetch('/api/project-tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(task)
      });
      const saved = await res.json();
      setProjectTasks(prev => {
        const idx = prev.findIndex(t => t.id === saved.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = saved;
          return next;
        }
        return [...prev, saved];
      });
    } catch (err) {
      console.error('Error saving project task:', err);
    }
  };

  const handleDeleteProjectTask = async (id: string): Promise<boolean> => {
    const target = projectTasks.find(t => t.id === id);
    const confirmed = await askConfirmation({
      title: 'Delete Project Task?',
      itemName: target?.title || 'Project Task',
      message: 'Are you sure you want to delete this project task?',
      detail: 'It will be moved to Archive so you can restore it later.',
      confirmLabel: 'Delete Task'
    });
    if (!confirmed) return false;

    if (target) {
      const parentProj = projects.find(p => p.id === target.projectId);
      const archivedOk = await archiveEntity({
        entityType: 'project_task',
        originalId: target.id,
        title: target.title,
        summary: `${parentProj ? `${parentProj.name} · ` : ''}${target.phase} (${target.status})`,
        itemData: target as unknown as Record<string, unknown>
      });
      if (!archivedOk) return false;
    }

    if (cloudUid) {
      try {
        await deleteProjectTaskCloud(cloudUid, id);
      } catch (err) {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
      }
      return true;
    }

    try {
      await fetch(`/api/project-tasks/${id}`, { method: 'DELETE' });
      setProjectTasks(prev => prev.filter(t => t.id !== id));
    } catch (err) {
      console.error('Error deleting project task:', err);
    }
    return true;
  };

  // Monthly Goal Handlers
  const handleSaveMonthlyGoal = async (goal: MonthlyGoalItem) => {
    if (cloudUid) {
      try {
        await saveMonthlyGoalCloud(cloudUid, goal);
      } catch (err) {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
      }
      return;
    }

    try {
      const res = await fetch('/api/monthly-goals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(goal)
      });
      const saved = await res.json();
      setMonthlyGoals(prev => {
        const idx = prev.findIndex(g => g.id === saved.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = saved;
          return next;
        }
        return [...prev, saved];
      });
    } catch (err) {
      console.error('Error saving monthly goal:', err);
    }
  };

  const executeDeleteMonthlyGoal = async (id: string) => {
    const target = monthlyGoals.find(g => g.id === id);
    if (target) {
      const archivedOk = await archiveEntity({
        entityType: 'monthly_goal',
        originalId: target.id,
        title: target.title,
        summary: `${target.year}-${String(target.month).padStart(2, '0')} · ${target.progress}% (${target.status})`,
        itemData: target as unknown as Record<string, unknown>
      });
      if (!archivedOk) return;
    }

    if (cloudUid) {
      try {
        await deleteMonthlyGoalCloud(cloudUid, id);
      } catch (err) {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
      }
      return;
    }

    try {
      await fetch(`/api/monthly-goals/${id}`, { method: 'DELETE' });
      setMonthlyGoals(prev => prev.filter(g => g.id !== id));
    } catch (err) {
      console.error('Error deleting monthly goal:', err);
    }
  };

  const handleDeleteMonthlyGoal = async (id: string): Promise<boolean> => {
    const target = monthlyGoals.find(g => g.id === id);
    const confirmed = await askConfirmation({
      title: 'Delete Monthly Goal?',
      itemName: target ? `${target.title} (${target.year}-${String(target.month).padStart(2, '0')})` : 'Monthly Goal',
      message: 'Are you sure you want to delete this monthly goal?',
      detail: 'It will be moved to Archive so you can restore it later.',
      confirmLabel: 'Delete Goal'
    });
    if (!confirmed) return false;
    await executeDeleteMonthlyGoal(id);
    return true;
  };

  const handleDeleteMonthlyGoalSeries = async (ids: string[], seriesTitle: string): Promise<boolean> => {
    if (ids.length === 0) return false;
    const confirmed = await askConfirmation({
      title: 'Delete Multi-Month Goal Series?',
      itemName: `${seriesTitle} (${ids.length} ${ids.length === 1 ? 'month' : 'months'})`,
      message: `Are you sure you want to delete all ${ids.length} monthly goals in this series?`,
      detail: 'Each goal in the series will be moved to Archive so you can restore them later.',
      confirmLabel: `Delete All (${ids.length})`
    });
    if (!confirmed) return false;
    for (const id of ids) {
      await executeDeleteMonthlyGoal(id);
    }
    return true;
  };

  // Goal Library Definition Handlers
  const handleSaveGoalDefinition = async (def: GoalDefinitionItem) => {
    if (cloudUid) {
      try {
        await saveGoalDefinitionCloud(cloudUid, def);
      } catch (err) {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
      }
      return;
    }

    try {
      const res = await fetch('/api/goal-definitions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(def)
      });
      const saved = await res.json();
      setGoalDefinitions(prev => {
        const idx = prev.findIndex(d => d.id === saved.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = saved;
          return next;
        }
        return [saved, ...prev];
      });
    } catch (err) {
      console.error('Error saving goal definition:', err);
    }
  };

  const handleDeleteGoalDefinition = async (id: string): Promise<boolean> => {
    const target = goalDefinitions.find(d => d.id === id);
    const confirmed = await askConfirmation({
      title: 'Delete Goal Library Item?',
      itemName: target?.title || 'Goal Definition',
      message: 'Are you sure you want to remove this goal from your library?',
      detail: 'It will be moved to Archive so you can restore it later.',
      confirmLabel: 'Delete Goal'
    });
    if (!confirmed) return false;

    if (target) {
      const archivedOk = await archiveEntity({
        entityType: 'goal_definition',
        originalId: target.id,
        title: target.title,
        summary: `${target.category} · ${target.priority}${target.company ? ` · ${target.company}` : ''}`,
        itemData: target as unknown as Record<string, unknown>
      });
      if (!archivedOk) return false;
    }

    if (cloudUid) {
      try {
        await deleteGoalDefinitionCloud(cloudUid, id);
      } catch (err) {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
      }
      return true;
    }

    try {
      await fetch(`/api/goal-definitions/${id}`, { method: 'DELETE' });
      setGoalDefinitions(prev => prev.filter(d => d.id !== id));
    } catch (err) {
      console.error('Error deleting goal definition:', err);
    }
    return true;
  };

  // Custom Rating Scale Handlers
  const handleSaveRatingScale = async (scale: RatingScaleItem) => {
    if (cloudUid) {
      try {
        await saveRatingScaleCloud(cloudUid, scale);
      } catch (err) {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
      }
      return;
    }

    try {
      const res = await fetch('/api/rating-scales', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(scale)
      });
      const saved = await res.json();
      setRatingScales(prev => {
        const idx = prev.findIndex(s => s.id === saved.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = saved;
          return next;
        }
        return [...prev, saved];
      });
    } catch (err) {
      console.error('Error saving rating scale:', err);
    }
  };

  const handleDeleteRatingScale = async (id: string): Promise<boolean> => {
    const target = ratingScales.find(s => s.id === id);
    const confirmed = await askConfirmation({
      title: 'Delete Rating Scale?',
      itemName: target?.name || 'Rating Scale',
      message: 'Are you sure you want to delete this custom rating scale?',
      detail: 'It will be moved to Archive so you can restore it later.',
      confirmLabel: 'Delete Scale'
    });
    if (!confirmed) return false;

    if (target) {
      const archivedOk = await archiveEntity({
        entityType: 'rating_scale',
        originalId: target.id,
        title: target.name,
        summary: `Mode: ${target.mode} · Max ${target.maxValue}`,
        itemData: target as unknown as Record<string, unknown>
      });
      if (!archivedOk) return false;
    }

    if (cloudUid) {
      try {
        await deleteRatingScaleCloud(cloudUid, id);
      } catch (err) {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
      }
      return true;
    }

    try {
      await fetch(`/api/rating-scales/${id}`, { method: 'DELETE' });
      setRatingScales(prev => prev.filter(s => s.id !== id));
    } catch (err) {
      console.error('Error deleting rating scale:', err);
    }
    return true;
  };

  const handlePermanentDeleteArchiveItem = async (id: string, silent = false): Promise<boolean> => {
    if (!silent) {
      const target = archiveItems.find(a => a.id === id);
      const confirmed = await askConfirmation({
        title: 'Delete Forever?',
        itemName: target?.title || 'Archived Item',
        message: 'Are you sure you want to permanently delete this archived item?',
        detail: 'This action is permanent and cannot be undone.',
        confirmLabel: 'Delete Permanently'
      });
      if (!confirmed) return false;
    }

    if (cloudUid) {
      try {
        await deleteArchiveItemCloud(cloudUid, id);
        if (!silent) {
          showTransientNotice('Item permanently deleted from Archive.');
        }
      } catch (err) {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
      }
      return true;
    }

    try {
      await fetch(`/api/archive/${id}`, { method: 'DELETE' });
      setArchiveItems(prev => prev.filter(a => a.id !== id));
      if (!silent) {
        showTransientNotice('Item permanently deleted from Archive.');
      }
    } catch (err) {
      console.error('Error deleting archived item:', err);
    }
    return true;
  };

  const handleEmptyArchive = async (): Promise<boolean> => {
    if (archiveItems.length === 0) return false;
    const confirmed = await askConfirmation({
      title: 'Empty Entire Archive?',
      itemName: `${archiveItems.length} archived ${archiveItems.length === 1 ? 'item' : 'items'}`,
      message: `Are you sure you want to permanently delete all ${archiveItems.length} items in the Archive?`,
      detail: 'This action is permanent and cannot be undone.',
      confirmLabel: `Empty Archive (${archiveItems.length})`
    });
    if (!confirmed) return false;

    if (cloudUid) {
      try {
        await Promise.all(archiveItems.map(a => deleteArchiveItemCloud(cloudUid, a.id)));
        showTransientNotice('Archive emptied permanently.');
      } catch (err) {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
      }
      return true;
    }

    try {
      await fetch('/api/archive', { method: 'DELETE' });
      setArchiveItems([]);
      showTransientNotice('Archive emptied permanently.');
    } catch (err) {
      console.error('Error emptying archive:', err);
    }
    return true;
  };

  const handleRestoreArchivedItem = async (arcItem: ArchivedItem) => {
    const raw = (arcItem.itemData || {}) as Record<string, unknown>;
    switch (arcItem.entityType) {
      case 'event':
        await handleSaveEvent({ ...(raw as unknown as CalendarEvent), id: arcItem.originalId });
        break;
      case 'task':
        await handleSaveTask({ ...(raw as unknown as TaskItem), id: arcItem.originalId });
        break;
      case 'todo':
        await handleSaveTodo({ ...(raw as unknown as TodoItem), id: arcItem.originalId });
        break;
      case 'note':
        await handleSaveNote({ ...(raw as unknown as NoteItem), id: arcItem.originalId, archived: false });
        break;
      case 'tag':
        await handleSaveTag({ ...(raw as unknown as CustomTag), id: arcItem.originalId });
        break;
      case 'prompt':
        await handleSavePrompt({ ...(raw as unknown as PromptItem), id: arcItem.originalId });
        break;
      case 'birthday':
        await handleSaveBirthday({ ...(raw as unknown as BirthdayItem), id: arcItem.originalId });
        break;
      case 'contact':
        await handleSaveContact({ ...(raw as unknown as ContactItem), id: arcItem.originalId });
        break;
      case 'subscription':
        await handleSaveSubscription({ ...(raw as unknown as SubscriptionItem), id: arcItem.originalId });
        break;
      case 'project': {
        await handleSaveProject({ ...(raw as unknown as ProjectItem), id: arcItem.originalId, archived: false });
        if (Array.isArray(arcItem.relatedChunks) && arcItem.relatedChunks.length > 0) {
          for (const chunk of arcItem.relatedChunks) {
            await handleSaveWorkChunk({ ...chunk, projectId: arcItem.originalId });
          }
        }
        if (Array.isArray(arcItem.relatedTasks) && arcItem.relatedTasks.length > 0) {
          for (const task of arcItem.relatedTasks) {
            await handleSaveProjectTask({ ...task, projectId: arcItem.originalId });
          }
        }
        break;
      }
      case 'work_chunk': {
        const chunkData = { ...(raw as unknown as WorkChunkItem), id: arcItem.originalId };
        const parentExists = projects.some(p => p.id === chunkData.projectId);
        if (!parentExists) {
          const archivedParent = archiveItems.find(
            a => a.entityType === 'project' && a.originalId === chunkData.projectId
          );
          if (!archivedParent) {
            showTransientNotice('Cannot restore Work Chunk: parent project no longer exists.', 6000);
            return;
          }
          await handleSaveProject({
            ...(archivedParent.itemData as unknown as ProjectItem),
            id: archivedParent.originalId,
            archived: false
          });
          await handlePermanentDeleteArchiveItem(archivedParent.id, true);
        }
        await handleSaveWorkChunk(chunkData);
        if (Array.isArray(arcItem.relatedTasks) && arcItem.relatedTasks.length > 0) {
          for (const task of arcItem.relatedTasks) {
            await handleSaveProjectTask({ ...task, projectId: chunkData.projectId, workChunkId: chunkData.id });
          }
        }
        break;
      }
      case 'project_task': {
        const taskData = { ...(raw as unknown as ProjectTaskItem), id: arcItem.originalId };
        const parentExists = projects.some(p => p.id === taskData.projectId);
        if (!parentExists) {
          const archivedParent = archiveItems.find(
            a => a.entityType === 'project' && a.originalId === taskData.projectId
          );
          if (!archivedParent) {
            showTransientNotice('Cannot restore task: parent project no longer exists.', 6000);
            return;
          }
          await handleSaveProject({
            ...(archivedParent.itemData as unknown as ProjectItem),
            id: archivedParent.originalId,
            archived: false
          });
          await handlePermanentDeleteArchiveItem(archivedParent.id, true);
        }
        if (taskData.workChunkId && !workChunks.some(wc => wc.id === taskData.workChunkId)) {
          const archivedChunk = archiveItems.find(
            a => a.entityType === 'work_chunk' && a.originalId === taskData.workChunkId
          );
          if (archivedChunk) {
            await handleSaveWorkChunk({
              ...(archivedChunk.itemData as unknown as WorkChunkItem),
              id: archivedChunk.originalId
            });
            await handlePermanentDeleteArchiveItem(archivedChunk.id, true);
          } else {
            taskData.workChunkId = undefined;
          }
        }
        await handleSaveProjectTask(taskData);
        break;
      }
      case 'monthly_goal':
        await handleSaveMonthlyGoal({ ...(raw as unknown as MonthlyGoalItem), id: arcItem.originalId });
        break;
      case 'goal_definition':
        await handleSaveGoalDefinition({ ...(raw as unknown as GoalDefinitionItem), id: arcItem.originalId });
        break;
      case 'rating_scale':
        await handleSaveRatingScale({ ...(raw as unknown as RatingScaleItem), id: arcItem.originalId });
        break;
      case 'timer': {
        const restoredTimer: TimerItem = {
          ...(raw as unknown as TimerItem),
          id: arcItem.originalId,
          status: (raw as unknown as TimerItem).status === 'running' ? 'paused' : ((raw as unknown as TimerItem).status || 'idle'),
          endTimeMs: undefined
        };
        setTimers(prev => [restoredTimer, ...prev.filter(t => t.id !== restoredTimer.id)]);
        if (cloudUid) {
          await saveTimerCloud(cloudUid, restoredTimer);
        }
        break;
      }
      default:
        break;
    }

    await handlePermanentDeleteArchiveItem(arcItem.id, true);
    showTransientNotice(`Restored "${arcItem.title}".`);
  };

  const handleStartProjectTaskTimer = (taskId: string) => {
    const task = projectTasks.find(t => t.id === taskId);
    if (!task) return;
    const nowIso = new Date().toISOString();
    handleSaveProjectTask({
      ...task,
      status: task.status === 'done' || task.status === 'todo' ? 'in_progress' : task.status,
      actualStartAt: task.actualStartAt || nowIso,
      completedAt: undefined,
      timerStartedAtMs: Date.now(),
      updatedAt: nowIso
    });
  };

  const handlePauseProjectTaskTimer = (taskId: string) => {
    const task = projectTasks.find(t => t.id === taskId);
    if (!task || !task.timerStartedAtMs) return;
    const elapsed = getTaskCurrentElapsedSeconds(task, Date.now());
    handleSaveProjectTask({
      ...task,
      elapsedSeconds: elapsed,
      timerStartedAtMs: undefined,
      updatedAt: new Date().toISOString()
    });
  };

  const handleEndProjectTaskTimer = (taskId: string) => {
    const task = projectTasks.find(t => t.id === taskId);
    if (!task) return;
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const elapsed = getTaskCurrentElapsedSeconds(task, now);
    handleSaveProjectTask({
      ...task,
      status: 'done',
      actualStartAt: task.actualStartAt || nowIso,
      elapsedSeconds: elapsed,
      timerStartedAtMs: undefined,
      completedAt: nowIso,
      updatedAt: nowIso
    });
  };

  const handleResetProjectTaskTimer = (taskId: string) => {
    const task = projectTasks.find(t => t.id === taskId);
    if (!task) return;
    handleSaveProjectTask({
      ...task,
      elapsedSeconds: 0,
      timerStartedAtMs: undefined,
      timeLimitAlerted: false,
      updatedAt: new Date().toISOString()
    });
  };

  const handleExtendProjectTaskLimit = (taskId: string, extraMinutes: number) => {
    const task = projectTasks.find(t => t.id === taskId);
    if (!task) return;
    const nextLimit = Math.max(1, (task.timeLimitMinutes || 30) + extraMinutes);
    const currentElapsed = getTaskCurrentElapsedSeconds(task, Date.now());
    handleSaveProjectTask({
      ...task,
      timeLimitMinutes: nextLimit,
      timeLimitAlerted: currentElapsed >= nextLimit * 60,
      updatedAt: new Date().toISOString()
    });
  };

  // Monitor active project task time-limit timers across all tabs
  const hasActiveProjectTaskTimers = projectTasks.some(t => Boolean(t.timerStartedAtMs));
  useEffect(() => {
    if (!hasActiveProjectTaskTimers) return;

    const checkLimits = () => {
      const now = Date.now();
      projectTasks.forEach(task => {
        if (!task.timerStartedAtMs || task.status === 'done' || task.timeLimitAlerted) return;
        const limitSec = Math.max(60, (task.timeLimitMinutes || 30) * 60);
        const currentElapsed = getTaskCurrentElapsedSeconds(task, now);
        if (currentElapsed >= limitSec) {
          if (typeof window !== 'undefined' && 'Notification' in window && window.Notification.permission === 'granted') {
            try {
              new window.Notification(`Time Limit Reached: ${task.title}`, {
                body: `Your ${task.timeLimitMinutes}m task limit has been reached.`
              });
            } catch {}
          }
          handleSaveProjectTask({
            ...task,
            timeLimitAlerted: true,
            updatedAt: new Date().toISOString()
          });
        }
      });
    };

    checkLimits();
    const interval = setInterval(checkLimits, 1000);
    return () => clearInterval(interval);
  }, [hasActiveProjectTaskTimers, projectTasks]);

  // Sync Export & Import
  const handleExportCurrentData = (): SyncDataPayload => {
    return {
      version: 1,
      timestamp: new Date().toISOString(),
      deviceId: cloudUid ? `cloud-${cloudUid.slice(0, 8)}` : 'local-browser',
      events,
      tags,
      prompts,
      tasks,
      todos,
      birthdays,
      contacts,
      subscriptions,
      projects,
      workChunks,
      projectTasks,
      monthlyGoals,
      goalDefinitions,
      ratingScales,
      archive: archiveItems
    };
  };

  const handleImportData = async (payload: SyncDataPayload) => {
    if (!cloudUid) return;
    try {
      await syncImportToFirestore(cloudUid, payload);
    } catch (err) {
      setCloudError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  const todayCount = events.filter(e => isToday(new Date(e.startTime))).length;
  const upcomingBirthdaysCount = birthdays.filter(b => {
    const details = getBirthdayDetails(b);
    return details.daysUntil <= 7 && details.daysUntil >= 0;
  }).length;
  const subscriptionsDueCount = subscriptions.filter(s => {
    if (s.status === 'cancelled') return false;
    const attDays = getDaysUntilDate(s.attentionDate);
    if (attDays !== null && attDays <= 0) return true;
    if (s.status !== 'active' && s.status !== 'trial') return false;
    const days = getDaysUntilBilling(s.nextBillingDate);
    return days <= Math.max(s.reminderDays ?? 3, 7);
  }).length;

  const completedTimers = timers.filter(t => t.status === 'completed');
  const runningTimers = timers
    .filter(t => t.status === 'running')
    .sort((a, b) => a.remainingSeconds - b.remainingSeconds);
  const activeTimersCount = completedTimers.length + runningTimers.length;
  const timerBadgeText =
    completedTimers.length > 0
      ? '00:00'
      : runningTimers.length > 0
      ? formatCountdown(runningTimers[0].remainingSeconds)
      : undefined;

  const projectsDueCount = projects.filter(p => {
    if (p.archived || p.status === 'completed') return false;
    if (p.hasDeadline === false || !p.dueDate) return false;
    const due = getProjectDueStatus(
      p.dueDate,
      p.dueTime,
      new Date(),
      p.nearDeadlineMinutes ?? (p.isFreeform && p.dueTime ? 30 : 0)
    );
    return due.isMissed || Boolean(due.isNearDeadline) || due.daysLeft <= p.reminderDays;
  }).length;

  const activeMonthlyGoalsCount = monthlyGoals.filter(g => {
    const now = new Date();
    return g.year === now.getFullYear() && g.month === now.getMonth() + 1 && g.status !== 'completed';
  }).length;

  const openTodosCount = todos.filter(t => !t.completed).length;

  // View renderer helper
  const renderMainView = () => {
    if (activeTab === 'appointments') {
      return (
        <AppointmentsView
          events={events}
          tags={tags}
          contacts={contacts}
          projects={projects}
          workChunks={workChunks}
          projectTasks={projectTasks}
          selectedTimezone={selectedTimezone}
          onSelectEvent={(evt) => {
            setEditingEvent(evt);
            setIsEventModalOpen(true);
          }}
          onOpenNewEvent={() => {
            setEditingEvent(null);
            setSelectedDate(undefined);
            setIsEventModalOpen(true);
          }}
          onUpdateEventStatus={handleUpdateEventStatus}
          onDeleteEvent={handleDeleteEvent}
          onOpenTagManager={() => handleOpenSettings('tags')}
          onOpenProject={(projId) => {
            if (projId) setSelectedProjectIdForNav(projId);
            setRequestedProjectsView({
              view: projId ? 'details' : 'dashboard',
              projectId: projId,
              nonce: Date.now()
            });
            setActiveTab('projects');
          }}
          onCompleteProject={handleCompleteProject}
        />
      );
    }

    if (activeTab === 'calendar') {
      return (
        <CalendarView
          events={events}
          tags={tags}
          selectedTimezone={selectedTimezone}
          birthdays={birthdays}
          contacts={contacts}
          projects={projects}
          onOpenBirthdays={() => setActiveTab('birthdays')}
          onOpenProject={(projId) => {
            if (projId) setSelectedProjectIdForNav(projId);
            setRequestedProjectsView({
              view: projId ? 'details' : 'dashboard',
              projectId: projId,
              nonce: Date.now()
            });
            setActiveTab('projects');
          }}
          onSelectEvent={(evt) => {
            setEditingEvent(evt);
            setIsEventModalOpen(true);
          }}
          onSelectDate={(date) => {
            setEditingEvent(null);
            setSelectedDate(date);
            setIsEventModalOpen(true);
          }}
        />
      );
    }

    if (activeTab === 'birthdays') {
      return (
        <BirthdaysView
          birthdays={birthdays}
          requestedEditBirthday={requestedBirthdayEdit}
          contacts={contacts}
          onSaveBirthday={handleSaveBirthday}
          onDeleteBirthday={handleDeleteBirthday}
          onMarkWished={handleMarkWished}
          soundEnabled={soundEnabled}
          onNavigateToCalendarDate={(date) => {
            setSelectedDate(date);
            setActiveTab('calendar');
          }}
          onNavigateToContact={() => setActiveTab('contacts')}
        />
      );
    }

    if (activeTab === 'contacts') {
      return (
        <ContactsView
          contacts={contacts}
          events={events}
          notes={notes}
          birthdays={birthdays}
          onSaveContact={handleSaveContact}
          onDeleteContact={handleDeleteContact}
          onToggleFavorite={handleToggleFavoriteContact}
          onOpenNewEventWithContact={(c) => {
            setEditingEvent({
              id: `evt-${Date.now()}`,
              title: `Meeting with ${c.name}`,
              description: `Meeting with ${c.name} (${c.role || ''} ${c.company || ''}).\nEmail: ${c.email || ''}\nPhone: ${c.phone || ''}`,
              startTime: new Date().toISOString(),
              endTime: new Date(Date.now() + 30 * 60000).toISOString(),
              timezone: selectedTimezone,
              isAllDay: false,
              recurrence: 'none',
              status: 'scheduled',
              kanbanOrder: 1,
              tagIds: [],
              contactIds: [c.id],
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString()
            });
            setInitialContactForMeeting(c.id);
            setIsEventModalOpen(true);
          }}
          onOpenNewNoteWithContact={() => {
            setActiveTab('notes');
          }}
          onNavigateToBirthday={() => {
            setActiveTab('birthdays');
          }}
        />
      );
    }

    if (activeTab === 'projects') {
      return (
        <ProjectsView
          projects={projects}
          workChunks={workChunks}
          projectTasks={projectTasks}
          soundEnabled={soundEnabled}
          initialSelectedProjectId={selectedProjectIdForNav}
          requestedWorkspaceView={requestedProjectsView}
          onSaveProject={handleSaveProject}
          onDeleteProject={handleDeleteProject}
          onSaveWorkChunk={handleSaveWorkChunk}
          onDeleteWorkChunk={handleDeleteWorkChunk}
          onReorderWorkChunks={handleReorderWorkChunks}
          onSaveProjectTask={handleSaveProjectTask}
          onDeleteProjectTask={handleDeleteProjectTask}
          onStartTaskTimer={handleStartProjectTaskTimer}
          onPauseTaskTimer={handlePauseProjectTaskTimer}
          onEndTaskTimer={handleEndProjectTaskTimer}
          onResetTaskTimer={handleResetProjectTaskTimer}
          onExtendTaskTimeLimit={handleExtendProjectTaskLimit}
          onStartProjectRealtime={handleStartProjectRealtime}
          onPauseProjectRealtime={handlePauseProjectRealtime}
          onEndProjectRealtime={handleEndProjectRealtime}
        />
      );
    }

    if (activeTab === 'goals') {
      return (
        <MonthlyGoalsView
          goals={monthlyGoals}
          goalDefinitions={goalDefinitions}
          ratingScales={ratingScales}
          onSaveGoal={handleSaveMonthlyGoal}
          onDeleteGoal={handleDeleteMonthlyGoal}
          onDeleteGoalSeries={handleDeleteMonthlyGoalSeries}
          onSaveGoalDefinition={handleSaveGoalDefinition}
          onDeleteGoalDefinition={handleDeleteGoalDefinition}
          onSaveRatingScale={handleSaveRatingScale}
          onDeleteRatingScale={handleDeleteRatingScale}
        />
      );
    }

    if (activeTab === 'kanban') {
      return (
        <KanbanBoard
          events={events}
          tasks={tasks}
          tags={tags}
          onUpdateEventStatus={handleUpdateEventStatus}
          onUpdateTaskStatus={handleUpdateTaskStatus}
          onDeleteEvent={handleDeleteEvent}
          onDeleteTask={handleDeleteTask}
          onSelectEvent={(evt) => {
            setEditingEvent(evt);
            setIsEventModalOpen(true);
          }}
          onOpenNewEvent={() => {
            setEditingEvent(null);
            setIsEventModalOpen(true);
          }}
        />
      );
    }

    if (activeTab === 'todos') {
      return (
        <TodosView
          todos={todos}
          requestedSelectTodo={requestedTodoSelect}
          onSaveTodo={handleSaveTodo}
          onToggleTodoComplete={handleToggleTodoComplete}
          onDeleteTodo={handleDeleteTodo}
        />
      );
    }

    if (activeTab === 'prompt') {
      return (
        <PromptManager
          prompts={prompts}
          onSavePrompt={handleSavePrompt}
          onDeletePrompt={handleDeletePrompt}
        />
      );
    }

    if (activeTab === 'outlook') {
      return (
        <OutlookMonitorView
          selectedTimezone={selectedTimezone}
          onOpenSettings={() => handleOpenSettings('outlook')}
          onScheduleEventFromEmail={(eventData) => {
            setEditingEvent({
              id: `evt-${Date.now()}`,
              title: eventData.title || 'New Meeting from Outlook',
              description: eventData.description || '',
              startTime: eventData.startTime || new Date().toISOString(),
              endTime: eventData.endTime || new Date(Date.now() + 30 * 60000).toISOString(),
              timezone: selectedTimezone,
              isAllDay: false,
              recurrence: 'none',
              status: 'scheduled',
              kanbanOrder: 0,
              tagIds: [],
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString()
            });
            setIsEventModalOpen(true);
          }}
        />
      );
    }

    if (activeTab === 'notes') {
      return (
        <NotesView
          selectedTimezone={selectedTimezone}
          contacts={contacts}
          notes={notes}
          isCloudSynced={Boolean(cloudUid)}
          onSaveNote={handleSaveNote}
          onDeleteNote={handleDeleteNote}
          onTogglePinNote={handleTogglePinNote}
          onScheduleEventFromNote={(eventData) => {
            setEditingEvent({
              id: `evt-${Date.now()}`,
              title: eventData.title || 'Meeting from Note',
              description: eventData.description || '',
              startTime: eventData.startTime || new Date().toISOString(),
              endTime: eventData.endTime || new Date(Date.now() + 45 * 60000).toISOString(),
              timezone: selectedTimezone,
              isAllDay: false,
              recurrence: 'none',
              status: 'scheduled',
              kanbanOrder: 0,
              tagIds: [],
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString()
            });
            setIsEventModalOpen(true);
          }}
        />
      );
    }
    if (activeTab === 'timezone') {
      return (
        <TimezoneConverter
          defaultTimezone={selectedTimezone}
          events={events}
          tags={tags}
          onSetDefaultTimezone={handleSetDefaultTimezone}
          onSelectEvent={(evt) => {
            setEditingEvent(evt);
            setIsEventModalOpen(true);
          }}
          onScheduleInTimezone={(dateIso, tz, detailsText) => {
            setEditingEvent({
              id: `evt-${Date.now()}`,
              title: 'Cross-Timezone Meeting',
              description: detailsText || `Scheduled via World Time Buddy converter in ${tz}`,
              startTime: dateIso,
              endTime: new Date(new Date(dateIso).getTime() + 60 * 60000).toISOString(),
              timezone: tz,
              isAllDay: false,
              recurrence: 'none',
              status: 'scheduled',
              kanbanOrder: 0,
              tagIds: [],
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString()
            });
            setIsEventModalOpen(true);
          }}
        />
      );
    }
    if (activeTab === 'subscriptions') {
      return (
        <SubscriptionsView
          subscriptions={subscriptions}
          requestedEditSubscription={requestedSubscriptionEdit}
          onSaveSubscription={handleSaveSubscription}
          onDeleteSubscription={handleDeleteSubscription}
          onRenewSubscription={handleRenewSubscription}
          onScheduleRenewalEvent={(sub) => {
            const [y, m, d] = sub.nextBillingDate.split('-').map(Number);
            const target = new Date(y, (m || 1) - 1, d || 1, 9, 0, 0);
            if (sub.cancelBeforeRenewal) {
              target.setDate(target.getDate() - 1);
            }
            const end = new Date(target.getTime() + 30 * 60000);
            setEditingEvent({
              id: `evt-sub-${sub.id}-${Date.now()}`,
              title: sub.cancelBeforeRenewal
                ? `Cancel Before Auto-Renew: ${sub.name} (${sub.currency} ${sub.cost.toFixed(2)})`
                : `Subscription Renewal: ${sub.name} (${sub.currency} ${sub.cost.toFixed(2)})`,
              description: `Vendor: ${sub.vendor || 'Direct'}\nBilling Cycle: ${sub.billingCycle}\nNext Billing Date: ${sub.nextBillingDate}\nPayment Method: ${sub.paymentMethod || 'N/A'}\nAuto-Renew: ${sub.autoRenew ? 'Enabled' : 'Manual'}${sub.cancelBeforeRenewal ? '\nAction: Cancel 1 day prior to prevent auto-renewal' : ''}\n${sub.url ? `Portal: ${sub.url}\n` : ''}${sub.notes ? `\nNotes: ${sub.notes}` : ''}`,
              startTime: target.toISOString(),
              endTime: end.toISOString(),
              timezone: selectedTimezone,
              isAllDay: false,
              recurrence: sub.cancelBeforeRenewal
                ? 'none'
                : sub.billingCycle === 'weekly'
                  ? 'weekly'
                  : sub.billingCycle === 'monthly'
                    ? 'monthly'
                    : sub.billingCycle === 'yearly'
                      ? 'yearly'
                      : 'none',
              status: 'scheduled',
              kanbanOrder: 0,
              tagIds: [],
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString()
            });
            setIsEventModalOpen(true);
          }}
        />
      );
    }
    if (activeTab === 'timer') {
      return (
        <TimerView
          timers={timers}
          requestedFocusTimer={requestedTimerFocus}
          soundEnabled={soundEnabled}
          onCreateTimer={handleCreateTimer}
          onStartTimer={handleStartTimer}
          onPauseTimer={handlePauseTimer}
          onResetTimer={handleResetTimer}
          onRestartTimer={handleRestartTimer}
          onExtendTimer={handleExtendTimer}
          onDeleteTimer={handleDeleteTimer}
          onUpdateTimerSound={handleUpdateTimerSound}
        />
      );
    }
    if (activeTab === 'settings') {
      return (
        <SettingsView
          initialSection={settingsSection}
          selectedTimezone={selectedTimezone}
          onSelectTimezone={handleSetDefaultTimezone}
          tags={tags}
          onSaveTag={handleSaveTag}
          onDeleteTag={handleDeleteTag}
          soundEnabled={soundEnabled}
          setSoundEnabled={setSoundEnabled}
          onExportCurrentData={handleExportCurrentData}
          onImportData={handleImportData}
          userEmail={userEmail}
          onGoogleLogin={handleGoogleLogin}
          onGoogleLogout={handleGoogleLogout}
          eventsCount={events.length}
          tasksCount={tasks.length}
          promptsCount={prompts.length}
          navPosition={navPosition}
          onSetNavPosition={handleSetNavPosition}
          onResetAllSettings={handleResetAllSettings}
          onResetTagsToDefault={handleResetTagsToDefault}
          isCloudSynced={Boolean(cloudUid)}
          firebaseProjectId={FIREBASE_PROJECT_ID}
          onMigrateLocalToCloud={handleManualMigrateToCloud}
          uid={cloudUid}
        />
      );
    }

    if (activeTab === 'archive') {
      return (
        <ArchiveView
          archiveItems={archiveItems}
          onRestoreItem={handleRestoreArchivedItem}
          onPermanentDeleteItem={id => handlePermanentDeleteArchiveItem(id, false)}
          onEmptyArchive={handleEmptyArchive}
        />
      );
    }

    return null;
  };

  const globalConfirmModal = (
    <ConfirmModal
      isOpen={Boolean(pendingConfirmDialog)}
      title={pendingConfirmDialog?.title || 'Confirm Delete'}
      message={pendingConfirmDialog?.message || 'Are you sure you want to delete this item?'}
      itemName={pendingConfirmDialog?.itemName}
      detail={pendingConfirmDialog?.detail}
      confirmLabel={pendingConfirmDialog?.confirmLabel || 'Delete'}
      cancelLabel={pendingConfirmDialog?.cancelLabel || 'Cancel'}
      variant={pendingConfirmDialog?.variant || 'danger'}
      onConfirm={() => resolveConfirmation(true)}
      onCancel={() => resolveConfirmation(false)}
    />
  );

  if (cloudError) {
    throw cloudError;
  }

  // Dedicated /admin Super Admin Portal (completely separated from main / user workspace)
  if (isAdminRoute) {
    return (
      <>
        <AdminPortal
          onNavigateMain={() => navigateTo('/')}
          selectedTimezone={selectedTimezone}
          onSelectTimezone={handleSetDefaultTimezone}
          tags={tags}
          onSaveTag={handleSaveTag}
          onDeleteTag={handleDeleteTag}
          soundEnabled={soundEnabled}
          setSoundEnabled={setSoundEnabled}
          onExportCurrentData={handleExportCurrentData}
          onImportData={handleImportData}
          navPosition={navPosition}
          onSetNavPosition={handleSetNavPosition}
          onResetAllSettings={handleResetAllSettings}
          onResetTagsToDefault={handleResetTagsToDefault}
          firebaseProjectId={FIREBASE_PROJECT_ID}
          onMigrateLocalToCloud={handleManualMigrateToCloud}
          eventsCount={events.length}
          tasksCount={tasks.length}
          promptsCount={prompts.length}
        />
        {globalConfirmModal}
      </>
    );
  }

  if (isMaintenanceActive && maintenanceStatus) {
    return (
      <MaintenanceScreen
        maintenance={maintenanceStatus}
        isRefreshing={isRefreshingMaintenance}
        onRefresh={() => void fetchMaintenanceStatus(true)}
        onOpenAdmin={() => navigateTo('/admin')}
        userEmail={firebaseUser?.email ?? null}
        onGoogleLogout={firebaseUser ? handleGoogleLogout : undefined}
      />
    );
  }

  if (!authReady || accessChecking) {
    return (
      <LoginScreen
        isCheckingSession={true}
        onGoogleLogin={handleGoogleLogin}
      />
    );
  }

  if (!cloudUid) {
    return (
      <LoginScreen
        isCheckingSession={false}
        isSigningIn={isSigningIn}
        authError={authError}
        unverifiedUserEmail={
          firebaseUser && !isGoogleUser ? (firebaseUser.email || 'Current session') : null
        }
        onGoogleLogin={handleGoogleLogin}
        onGoogleLogout={firebaseUser ? handleGoogleLogout : undefined}
        onOpenAdmin={() => navigateTo('/admin')}
      />
    );
  }

  const handleOpenBirthdaysFromNotification = (birthdayId?: string) => {
    if (birthdayId) {
      setRequestedBirthdayEdit({ birthdayId, nonce: Date.now() });
    }
    setActiveTab('birthdays');
  };

  const handleOpenSubscriptionsFromNotification = (subscriptionId?: string) => {
    if (subscriptionId) {
      setRequestedSubscriptionEdit({ subscriptionId, nonce: Date.now() });
    }
    setActiveTab('subscriptions');
  };

  const handleOpenTimerFromNotification = (timerId?: string) => {
    if (timerId) {
      setRequestedTimerFocus({ timerId, nonce: Date.now() });
    }
    setActiveTab('timer');
  };

  const handleOpenProjectFromNotification = (projId?: string, taskId?: string) => {
    const resolvedProjId =
      projId || (taskId ? projectTasks.find(t => t.id === taskId)?.projectId : undefined);
    if (resolvedProjId) setSelectedProjectIdForNav(resolvedProjId);
    setRequestedProjectsView({
      view: resolvedProjId || taskId ? 'details' : 'dashboard',
      projectId: resolvedProjId,
      taskId,
      nonce: Date.now()
    });
    setActiveTab('projects');
  };

  const handleSelectNotification = (notif: ActiveNotification) => {
    if (notif.type === 'subscription') {
      handleOpenSubscriptionsFromNotification(notif.subscriptionId);
      return;
    }
    if (notif.type === 'timer') {
      handleOpenTimerFromNotification(notif.timerId);
      return;
    }
    if (notif.type === 'project' || notif.type === 'project_task') {
      handleOpenProjectFromNotification(notif.projectId, notif.projectTaskId);
      return;
    }
    setActiveModalNotification(notif);
  };

  const notificationBellProps: Omit<NotificationBellProps, 'compact'> = {
    activeNotifications,
    onDismissNotification: (id) =>
      setActiveNotifications(prev => prev.filter(n => n.id !== id)),
    onClearAllNotifications: () => setActiveNotifications([]),
    onSelectNotification: handleSelectNotification,
    onMarkEventDone: (eventId) => {
      handleUpdateEventStatus(eventId, 'completed');
      playSound('crystal_pulse');
    },
    onSnoozeEvent: (eventId, minutes) => {
      handleSnoozeEvent(eventId, minutes);
      playSound('subtle_click');
    },
    events,
    birthdays,
    subscriptions,
    timers,
    projects,
    projectTasks,
    selectedTimezone,
    soundEnabled,
    onToggleSound: () => setSoundEnabled(!soundEnabled),
    onOpenEvent: handleOpenEventFromNotification,
    onOpenBirthdays: handleOpenBirthdaysFromNotification,
    onOpenSubscriptions: handleOpenSubscriptionsFromNotification,
    onOpenTimer: handleOpenTimerFromNotification,
    onOpenProject: handleOpenProjectFromNotification,
    onCompleteProject: handleCompleteProject
  };

  const quickTodoTriggerProps: Omit<QuickTodoTriggerProps, 'compact'> = {
    todos,
    onSaveTodo: handleSaveTodo,
    onToggleTodoComplete: handleToggleTodoComplete,
    onDeleteTodo: handleDeleteTodo,
    onOpenTodosPage: (todoId?: string) => {
      if (todoId) {
        setRequestedTodoSelect({ todoId, nonce: Date.now() });
      }
      setActiveTab('todos');
    }
  };

  const quickNoteTriggerProps: Omit<QuickNoteTriggerProps, 'compact'> = {
    count: quickNotes.length,
    onCreateQuickNote: handleCreateQuickNote
  };

  const openAiScheduler = (prefillText?: string) => {
    if (prefillText && prefillText.trim()) {
      setAiPrefillPrompt(prefillText.trim());
    }
    setIsAiSchedulerOpen(true);
  };

  const schedulerActionHandlers: SchedulerActionHandlers = {
    onSaveEvent: handleSaveEvent,
    onDeleteEvent: handleDeleteEvent,
    onSaveTask: handleSaveTask,
    onDeleteTask: handleDeleteTask,
    onSaveProject: handleSaveProject,
    onSaveWorkChunk: handleSaveWorkChunk,
    onSaveProjectTask: handleSaveProjectTask,
    onSaveMonthlyGoal: handleSaveMonthlyGoal,
    onCreateTimer: handleCreateTimer,
    onSaveBirthday: handleSaveBirthday,
    onSaveSubscription: handleSaveSubscription,
    onSaveNote: handleSaveNote,
    onNavigateTab: (tab) => setActiveTab(tab)
  };

  return (
    <div className={`h-[100dvh] w-full overflow-hidden bg-slate-950 font-sans text-slate-100 antialiased selection:bg-indigo-500 selection:text-white ${
      navPosition === 'left' ? 'flex flex-col md:flex-row' : 'flex flex-col'
    }`}>
      {/* 1. LEFT SIDEBAR NAVIGATION (When navPosition === 'left') */}
      {navPosition === 'left' && (
        <Sidebar
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          onOpenNewEvent={() => {
            setEditingEvent(null);
            setSelectedDate(undefined);
            setInitialContactForMeeting(undefined);
            setIsEventModalOpen(true);
          }}
          userEmail={userEmail}
          userDisplayName={firebaseUser?.displayName ?? null}
          userPhotoURL={firebaseUser?.photoURL ?? null}
          onGoogleLogin={handleGoogleLogin}
          onGoogleLogout={handleGoogleLogout}
          soundEnabled={soundEnabled}
          setSoundEnabled={setSoundEnabled}
          onToggleNavPosition={() => handleSetNavPosition('top')}
          selectedTimezone={selectedTimezone}
          todayCount={todayCount}
          unreadOutlookCount={unreadOutlookCount}
          todosCount={openTodosCount}
          notesCount={notesCount}
          birthdaysCount={upcomingBirthdaysCount}
          contactsCount={contacts.length}
          subscriptionsDueCount={subscriptionsDueCount}
          activeTimersCount={activeTimersCount}
          timerBadgeText={timerBadgeText}
          projectsDueCount={projectsDueCount}
          goalsCount={activeMonthlyGoalsCount}
          archiveCount={archiveItems.length}
          projectTasks={projectTasks}
          projects={projects}
          onPauseTaskTimer={handlePauseProjectTaskTimer}
          onEndTaskTimer={handleEndProjectTaskTimer}
          onPauseProjectRealtime={handlePauseProjectRealtime}
          onEndProjectRealtime={handleEndProjectRealtime}
          onOpenProject={(projId) => {
            setSelectedProjectIdForNav(projId);
            setRequestedProjectsView({
              view: 'details',
              projectId: projId,
              nonce: Date.now()
            });
            setActiveTab('projects');
          }}
          timers={timers}
          onPauseTimer={handlePauseTimer}
          onRestartTimer={handleRestartTimer}
          onResetTimer={handleResetTimer}
          onExtendTimer={handleExtendTimer}
          onOpenTimer={() => setActiveTab('timer')}
          notificationBellProps={notificationBellProps}
          quickTodoTriggerProps={quickTodoTriggerProps}
          quickNoteTriggerProps={quickNoteTriggerProps}
          onOpenAiScheduler={() => openAiScheduler()}
          isAiSchedulerOpen={isAiSchedulerOpen}
        />
      )}

      {/* 2. TOP HEADER NAVIGATION (When navPosition === 'top') */}
      {navPosition === 'top' && (
        <Header
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          onOpenNewEvent={() => {
            setEditingEvent(null);
            setSelectedDate(undefined);
            setInitialContactForMeeting(undefined);
            setIsEventModalOpen(true);
          }}
          userEmail={userEmail}
          userDisplayName={firebaseUser?.displayName ?? null}
          userPhotoURL={firebaseUser?.photoURL ?? null}
          onGoogleLogin={handleGoogleLogin}
          onGoogleLogout={handleGoogleLogout}
          soundEnabled={soundEnabled}
          setSoundEnabled={setSoundEnabled}
          onToggleNavPosition={() => handleSetNavPosition('left')}
          selectedTimezone={selectedTimezone}
          onSelectTimezone={handleSetDefaultTimezone}
          onOpenSettings={() => handleOpenSettings('timezone')}
          unreadOutlookCount={unreadOutlookCount}
          todosCount={openTodosCount}
          notesCount={notesCount}
          birthdaysCount={upcomingBirthdaysCount}
          contactsCount={contacts.length}
          subscriptionsDueCount={subscriptionsDueCount}
          activeTimersCount={activeTimersCount}
          timerBadgeText={timerBadgeText}
          projectsDueCount={projectsDueCount}
          goalsCount={activeMonthlyGoalsCount}
          archiveCount={archiveItems.length}
          projectTasks={projectTasks}
          projects={projects}
          onPauseTaskTimer={handlePauseProjectTaskTimer}
          onEndTaskTimer={handleEndProjectTaskTimer}
          onPauseProjectRealtime={handlePauseProjectRealtime}
          onEndProjectRealtime={handleEndProjectRealtime}
          onOpenProject={(projId) => {
            setSelectedProjectIdForNav(projId);
            setRequestedProjectsView({
              view: 'details',
              projectId: projId,
              nonce: Date.now()
            });
            setActiveTab('projects');
          }}
          timers={timers}
          onPauseTimer={handlePauseTimer}
          onRestartTimer={handleRestartTimer}
          onResetTimer={handleResetTimer}
          onExtendTimer={handleExtendTimer}
          onOpenTimer={() => setActiveTab('timer')}
          notificationBellProps={notificationBellProps}
          quickTodoTriggerProps={quickTodoTriggerProps}
          quickNoteTriggerProps={quickNoteTriggerProps}
          onOpenAiScheduler={() => openAiScheduler()}
          isAiSchedulerOpen={isAiSchedulerOpen}
        />
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col h-full overflow-hidden min-w-0">
        {/* Desktop Top Header Bar for Left-Nav Mode */}
        {navPosition === 'left' && (
          <header className="hidden md:flex relative z-40 h-12 bg-slate-950/80 backdrop-blur-md border-b border-slate-800/80 px-4 sm:px-6 items-center justify-between gap-3 shrink-0">
            {/* View Breadcrumb */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-200 capitalize">
                {activeTab}
              </span>
              <span className="text-slate-700 text-xs">/</span>
              <span className="text-[11px] text-slate-400 font-medium">
                {activeTab === 'appointments' && "Today's Schedule & Meetings"}
                {activeTab === 'calendar' && 'Grid Calendar & Timeline'}
                {activeTab === 'todos' && 'Quick Captures, Long Todos & Multi-Step Checklists'}
                {activeTab === 'timer' && 'Countdown Timers & Zero-Hit Audio Notifications'}
                {activeTab === 'contacts' && 'Address Book, Direct Channels & Multi-Way App Links'}
                {activeTab === 'projects' && 'Project Dashboard, Work Chunks, Tasks, Subtasks & Roadmap'}
                {activeTab === 'goals' && '12-Month Goal Roadmap & Monthly Progress'}
                {activeTab === 'kanban' && 'Task Workflow Board'}
                {activeTab === 'prompt' && 'Prompt Studio & Templates'}
                {activeTab === 'outlook' && 'Outlook Live Email Radar & Notifications'}
                {activeTab === 'notes' && 'Color-Coded Sticky Notes & Rich Documents'}
                {activeTab === 'birthdays' && 'Birthday Reminders & Celebration Calendar'}
                {activeTab === 'subscriptions' && 'Recurring Spend, Renewal Radar & License Monitor'}
                {activeTab === 'archive' && 'Soft-Deleted Items · Restore or Permanently Delete'}
                {activeTab === 'settings' && 'Preferences & Admin Hub'}
              </span>
            </div>

            {/* Active Task Time Spent (Left of Live Top Clock & Date) */}
            <div className="flex items-center gap-2 sm:gap-3">
              <ActiveTaskHeaderClock
                projectTasks={projectTasks}
                projects={projects}
                onPauseTaskTimer={handlePauseProjectTaskTimer}
                onEndTaskTimer={handleEndProjectTaskTimer}
                onPauseProjectRealtime={handlePauseProjectRealtime}
                onEndProjectRealtime={handleEndProjectRealtime}
                onOpenProject={(projId) => {
                  setSelectedProjectIdForNav(projId);
                  setRequestedProjectsView({
                    view: 'details',
                    projectId: projId,
                    nonce: Date.now()
                  });
                  setActiveTab('projects');
                }}
              />
              <ActiveTimerHeaderClock
                timers={timers}
                onPauseTimer={handlePauseTimer}
                onRestartTimer={handleRestartTimer}
                onResetTimer={handleResetTimer}
                onExtendTimer={handleExtendTimer}
                onOpenTimer={() => setActiveTab('timer')}
              />
              <TopClock
                selectedTimezone={selectedTimezone}
                onSelectTimezone={handleSetDefaultTimezone}
                onOpenSettings={() => handleOpenSettings('timezone')}
              />
              <NotificationBell {...notificationBellProps} />
              <QuickTodoTriggerButton {...quickTodoTriggerProps} />
              <QuickNoteTriggerButton {...quickNoteTriggerProps} />
              <button
                type="button"
                onClick={() => openAiScheduler()}
                title="Open AI Schedule Assistant (Ctrl/Cmd + J)"
                className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isAiSchedulerOpen
                    ? 'bg-indigo-600 text-white border-indigo-500 shadow-sm shadow-indigo-600/30'
                    : 'bg-slate-900 text-indigo-300 border-slate-800 hover:bg-slate-800 hover:text-white hover:border-slate-700'
                }`}
              >
                <Bot className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden lg:inline">AI Chat</span>
              </button>
            </div>
          </header>
        )}

        {cloudNotice && (
          <div className="bg-emerald-950/70 border-b border-emerald-800/70 px-4 sm:px-6 py-1.5 flex items-center justify-between gap-2 text-xs text-emerald-200 shrink-0">
            <span className="flex items-center gap-2">
              <Cloud className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>{cloudNotice}</span>
            </span>
            <div className="flex items-center gap-2 shrink-0">
              {activeTab !== 'archive' && cloudNotice.includes('Archive') && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('archive');
                    setCloudNotice(null);
                  }}
                  className="px-2 py-0.5 text-[11px] font-semibold rounded bg-emerald-800/70 hover:bg-emerald-700 text-emerald-100 cursor-pointer"
                >
                  Open Archive
                </button>
              )}
              {activeTab !== 'notes' && cloudNotice.includes('Notes & Sticky') && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('notes');
                    setCloudNotice(null);
                  }}
                  className="px-2 py-0.5 text-[11px] font-semibold rounded bg-emerald-800/70 hover:bg-emerald-700 text-emerald-100 cursor-pointer"
                >
                  Open Notes &amp; Sticky
                </button>
              )}
              {cloudNotice.includes('Done List') && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('projects');
                    setRequestedProjectsView({ view: 'done', nonce: Date.now() });
                    setCloudNotice(null);
                  }}
                  className="px-2 py-0.5 text-[11px] font-semibold rounded bg-emerald-800/70 hover:bg-emerald-700 text-emerald-100 cursor-pointer"
                >
                  Open Done List
                </button>
              )}
              <button
                type="button"
                onClick={() => setCloudNotice(null)}
                className="p-0.5 text-emerald-400 hover:text-white rounded cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Quick Capture Bar */}
        <QuickCapture
          tags={tags}
          onAddEvent={(partialEvt) => {
            const fullEvt: CalendarEvent = {
              id: `evt-${Date.now()}`,
              title: partialEvt.title || 'Untitled Appointment',
              description: '',
              startTime: partialEvt.startTime || new Date().toISOString(),
              endTime: partialEvt.endTime || new Date(Date.now() + 3600000).toISOString(),
              timezone: partialEvt.timezone || selectedTimezone,
              isAllDay: false,
              recurrence: 'none',
              status: 'scheduled',
              kanbanOrder: 1,
              tagIds: partialEvt.tagIds || [],
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString()
            };
            handleSaveEvent(fullEvt);
          }}
          onAddTask={(partialTask) => {
            handleSaveTask(partialTask);
          }}
          onOpenAiScheduler={(prefillText) => openAiScheduler(prefillText)}
        />

        {/* Active Page View */}
        <main className="flex-1 overflow-hidden relative">
          {renderMainView()}
        </main>
      </div>

      {/* Modals */}
      <EventModal
        isOpen={isEventModalOpen}
        onClose={() => {
          setIsEventModalOpen(false);
          setInitialContactForMeeting(undefined);
        }}
        onSave={handleSaveEvent}
        onDelete={handleDeleteEvent}
        initialEvent={editingEvent}
        tags={tags}
        contacts={contacts}
        defaultDate={selectedDate}
        initialContactId={initialContactForMeeting}
        onSnoozeAlert={handleSnoozeEvent}
      />

      <TagManagerModal
        isOpen={isTagModalOpen}
        onClose={() => setIsTagModalOpen(false)}
        tags={tags}
        onSaveTag={handleSaveTag}
        onDeleteTag={handleDeleteTag}
      />

      <SyncModal
        isOpen={isSyncModalOpen}
        onClose={() => setIsSyncModalOpen(false)}
        onExportCurrentData={handleExportCurrentData}
        onImportData={handleImportData}
        userEmail={userEmail}
      />

      {/* Real-time Tag, Birthday, Subscription, Project & Timer Notification Monitor */}
      <NotificationToast
        events={events}
        tags={tags}
        birthdays={birthdays}
        contacts={contacts}
        subscriptions={subscriptions}
        timers={timers}
        projects={projects}
        projectTasks={projectTasks}
        selectedTimezone={selectedTimezone}
        soundEnabled={soundEnabled}
        onOpenBirthdays={handleOpenBirthdaysFromNotification}
        onOpenSubscriptions={handleOpenSubscriptionsFromNotification}
        onOpenTimer={handleOpenTimerFromNotification}
        onOpenProject={handleOpenProjectFromNotification}
        onCompleteProject={handleCompleteProject}
        onCompleteProjectTask={(task) =>
          handleSaveProjectTask({
            ...task,
            status: 'done',
            elapsedSeconds: getTaskCurrentElapsedSeconds(task, Date.now()),
            timerStartedAtMs: undefined,
            completedAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          })
        }
        onExtendProjectTaskLimit={handleExtendProjectTaskLimit}
        onCancelSubscription={(sub) =>
          handleSaveSubscription({
            ...sub,
            status: 'cancelled',
            autoRenew: false,
            cancelBeforeRenewal: false,
            attentionDate: undefined,
            attentionNote: undefined,
            updatedAt: new Date().toISOString()
          })
        }
        onClearSubscriptionAttention={(sub) =>
          handleSaveSubscription({
            ...sub,
            attentionDate: undefined,
            attentionNote: undefined,
            updatedAt: new Date().toISOString()
          })
        }
        onRestartTimer={handleRestartTimer}
        onExtendTimer={handleExtendTimer}
        onResetTimer={handleResetTimer}
        onOpenEvent={handleOpenEventFromNotification}
        onUpdateEventStatus={handleUpdateEventStatus}
        onMarkBirthdayWished={handleMarkWished}
        onSnoozeEvent={handleSnoozeEvent}
        activeNotifications={activeNotifications}
        setActiveNotifications={setActiveNotifications}
        modalNotif={activeModalNotification}
        setModalNotif={setActiveModalNotification}
      />

      {/* Floating Draggable Quick Temp Notes & Persistent Bottom Tabs */}
      <QuickNoteFloatingLayer
        notes={quickNotes}
        newestNoteId={newestQuickNoteId}
        onCreateQuickNote={handleCreateQuickNote}
        onUpdateNote={handleUpdateQuickNote}
        onFocusNote={handleFocusQuickNote}
        onMinimizeNote={handleMinimizeQuickNote}
        onRestoreNote={handleRestoreQuickNote}
        onDiscardNote={handleDiscardQuickNote}
        onDoneMoveToNotes={handleDoneQuickNote}
      />

      <AiSchedulerChat
        isOpen={isAiSchedulerOpen}
        onClose={() => setIsAiSchedulerOpen(false)}
        userUid={cloudUid}
        selectedTimezone={selectedTimezone}
        soundEnabled={soundEnabled}
        prefillPrompt={aiPrefillPrompt}
        onClearPrefillPrompt={() => setAiPrefillPrompt(null)}
        getLatestSnapshot={() => workspaceSnapshotRef.current}
        handlers={schedulerActionHandlers}
      />

      {globalConfirmModal}
    </div>
  );
}
