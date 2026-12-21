import React, { useEffect, useState } from 'react';
import { Bell, Volume2, X, Clock, Cake, CheckCircle2, ChevronDown, Calendar, Edit, ShieldAlert, AlarmClock, Timer, FolderKanban, Hourglass } from 'lucide-react';
import { CalendarEvent, CustomTag, BirthdayItem, EventStatus, ContactItem, SubscriptionItem, TimerItem, ProjectItem, ProjectTaskItem } from '../types/index.js';
import { playSound } from '../utils/sound.js';
import { formatInTimezone } from '../utils/timezone.js';
import { getBirthdayDetails } from './BirthdaysView.js';
import { getDaysUntilBilling, getDaysUntilDate } from './SubscriptionsView.js';
import { formatCountdown } from './TimerView.js';
import { getProjectDueStatus } from './ProjectsView.js';
import { NotificationActionModal } from './NotificationActionModal.js';

interface NotificationToastProps {
  events: CalendarEvent[];
  tags: CustomTag[];
  birthdays?: BirthdayItem[];
  contacts?: ContactItem[];
  subscriptions?: SubscriptionItem[];
  timers?: TimerItem[];
  projects?: ProjectItem[];
  projectTasks?: ProjectTaskItem[];
  selectedTimezone?: string;
  soundEnabled: boolean;
  onOpenBirthdays?: (birthdayId?: string) => void;
  onOpenSubscriptions?: (subscriptionId?: string) => void;
  onOpenTimer?: (timerId?: string) => void;
  onOpenProject?: (projectId?: string, projectTaskId?: string) => void;
  onCompleteProject?: (project: ProjectItem) => void;
  onCompleteProjectTask?: (task: ProjectTaskItem) => void;
  onExtendProjectTaskLimit?: (taskId: string, extraMinutes: number) => void;
  onCancelSubscription?: (sub: SubscriptionItem) => void;
  onClearSubscriptionAttention?: (sub: SubscriptionItem) => void;
  onRestartTimer?: (timerId: string) => void;
  onExtendTimer?: (timerId: string, seconds: number) => void;
  onResetTimer?: (timerId: string) => void;
  onOpenEvent?: (eventId: string) => void;
  onUpdateEventStatus?: (eventId: string, newStatus: EventStatus) => void;
  onMarkBirthdayWished?: (birthdayId: string, year: number) => void;
  onSnoozeEvent?: (eventId: string, minutes: number) => void;
  activeNotifications?: ActiveNotification[];
  setActiveNotifications?: React.Dispatch<React.SetStateAction<ActiveNotification[]>>;
  modalNotif?: ActiveNotification | null;
  setModalNotif?: React.Dispatch<React.SetStateAction<ActiveNotification | null>>;
}

export interface ActiveNotification {
  id: string;
  type: 'event' | 'birthday' | 'subscription' | 'timer' | 'project' | 'project_task';
  eventId?: string;
  birthdayId?: string;
  subscriptionId?: string;
  timerId?: string;
  projectId?: string;
  projectTaskId?: string;
  title: string;
  subtitle: string;
  badge: string;
  color: string;
  icon: 'bell' | 'cake' | 'shield' | 'alarm' | 'timer' | 'project' | 'hourglass';
  triggeredAt: Date;
  isSnoozed?: boolean;
  location?: string;
}

interface StoredSnooze {
  snoozeUntil: number; // timestamp ms
  minutes: number;
}

export const NotificationToast: React.FC<NotificationToastProps> = ({
  events,
  tags,
  birthdays = [],
  contacts = [],
  subscriptions = [],
  timers = [],
  projects = [],
  projectTasks = [],
  selectedTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  soundEnabled,
  onOpenBirthdays,
  onOpenSubscriptions,
  onOpenTimer,
  onOpenProject,
  onCompleteProject,
  onCompleteProjectTask,
  onExtendProjectTaskLimit,
  onCancelSubscription,
  onClearSubscriptionAttention,
  onRestartTimer,
  onExtendTimer,
  onResetTimer,
  onOpenEvent,
  onUpdateEventStatus,
  onMarkBirthdayWished,
  onSnoozeEvent,
  activeNotifications: controlledActiveNotifications,
  setActiveNotifications: controlledSetActiveNotifications,
  modalNotif: controlledModalNotif,
  setModalNotif: controlledSetModalNotif
}) => {
  const [internalActiveNotifications, setInternalActiveNotifications] = useState<ActiveNotification[]>([]);
  const activeNotifications = controlledActiveNotifications ?? internalActiveNotifications;
  const setActiveNotifications = controlledSetActiveNotifications ?? setInternalActiveNotifications;

  const [triggeredIds, setTriggeredIds] = useState<Set<string>>(new Set());
  const [snoozeOpenId, setSnoozeOpenId] = useState<string | null>(null);

  // Active modal notification for detailed complete/edit/dismiss/snooze review
  const [internalModalNotif, setInternalModalNotif] = useState<ActiveNotification | null>(null);
  const modalNotif = controlledModalNotif !== undefined ? controlledModalNotif : internalModalNotif;
  const setModalNotif = controlledSetModalNotif ?? setInternalModalNotif;

  // Stored snoozes in local memory & synced with localStorage
  const [snoozedEvents, setSnoozedEvents] = useState<Record<string, StoredSnooze>>(() => {
    try {
      return JSON.parse(localStorage.getItem('chronos_snoozed_events') || '{}');
    } catch {
      return {};
    }
  });

  // Listen for external snooze events (e.g., from EventModal)
  useEffect(() => {
    const handleExternalSnooze = (e: any) => {
      const { eventId, snoozeUntil, minutes } = e.detail || {};
      if (eventId && snoozeUntil) {
        setSnoozedEvents(prev => {
          const next = { ...prev, [eventId]: { snoozeUntil, minutes: minutes || 5 } };
          localStorage.setItem('chronos_snoozed_events', JSON.stringify(next));
          return next;
        });
        setActiveNotifications(prev => prev.filter(n => n.eventId !== eventId));
      }
    };

    window.addEventListener('chronos_snooze_event', handleExternalSnooze);
    return () => window.removeEventListener('chronos_snooze_event', handleExternalSnooze);
  }, []);

  // Listen for test preview notification trigger
  useEffect(() => {
    const handleTestNotification = (e: any) => {
      const targetEvt = e?.detail?.event || events.find(e => e.status !== 'completed') || events[0];
      if (targetEvt) {
        const evtTag = tags.find(t => targetEvt.tagIds?.includes(t.id));
        if (soundEnabled) {
          playSound(evtTag ? evtTag.soundType : 'chime');
        }

        const notif: ActiveNotification = {
          id: `preview-${targetEvt.id}-${Date.now()}`,
          type: 'event',
          eventId: targetEvt.id,
          title: targetEvt.title,
          subtitle: `Starts at ${formatInTimezone(targetEvt.startTime, targetEvt.timezone)}`,
          badge: evtTag?.name || 'Upcoming Alert',
          color: evtTag?.color || '#6366F1',
          icon: 'bell',
          triggeredAt: new Date(),
          location: targetEvt.location
        };

        setActiveNotifications(prev => [notif, ...prev.filter(n => n.eventId !== targetEvt.id)]);
      }
    };

    window.addEventListener('chronos_trigger_test_notification', handleTestNotification);
    return () => window.removeEventListener('chronos_trigger_test_notification', handleTestNotification);
  }, [events, tags, soundEnabled]);

  // Main Schedule Checker Loop (Ticks every 4s)
  useEffect(() => {
    const checkSchedule = () => {
      const now = new Date();
      const nowMs = now.getTime();

      // 1. Check if any snoozed event has reached its re-trigger time
      const currentSnoozes = { ...snoozedEvents };
      let snoozeUpdated = false;

      Object.entries(currentSnoozes).forEach(([eventId, snoozeData]) => {
        if (nowMs >= snoozeData.snoozeUntil) {
          const evt = events.find(e => e.id === eventId);
          if (evt && evt.status !== 'completed') {
            const evtTag = tags.find(t => evt.tagIds?.includes(t.id));
            if (soundEnabled) {
              playSound(evtTag ? evtTag.soundType : 'soft_bell');
            }

            const notif: ActiveNotification = {
              id: `snooze-fired-${evt.id}-${Date.now()}`,
              type: 'event',
              eventId: evt.id,
              title: evt.title,
              subtitle: `Snoozed Alert • Starts at ${formatInTimezone(evt.startTime, evt.timezone)}`,
              badge: `⏰ Snoozed (${snoozeData.minutes}m)`,
              color: evtTag?.color || '#F59E0B',
              icon: 'bell',
              triggeredAt: now,
              isSnoozed: true,
              location: evt.location
            };

            setActiveNotifications(prev => [notif, ...prev.filter(n => n.eventId !== evt.id)]);
          }

          delete currentSnoozes[eventId];
          snoozeUpdated = true;
        }
      });

      if (snoozeUpdated) {
        setSnoozedEvents(currentSnoozes);
        localStorage.setItem('chronos_snoozed_events', JSON.stringify(currentSnoozes));
      }

      // 2. Check upcoming standard events
      events.forEach(evt => {
        if (evt.status === 'completed') return;
        if (currentSnoozes[evt.id] && nowMs < currentSnoozes[evt.id].snoozeUntil) return;
        if (triggeredIds.has(`evt-${evt.id}`)) return;

        const evtStart = new Date(evt.startTime);
        const evtTags = tags.filter(t => evt.tagIds?.includes(t.id));

        if (evtTags.length > 0) {
          evtTags.forEach(tag => {
            const leadMs = (tag.notificationLeadMinutes || 0) * 60 * 1000;
            const targetTriggerTime = new Date(evtStart.getTime() - leadMs);
            const diffSeconds = (nowMs - targetTriggerTime.getTime()) / 1000;

            if (diffSeconds >= -10 && diffSeconds <= 60) {
              if (soundEnabled) {
                playSound(tag.soundType);
              }

              const notif: ActiveNotification = {
                id: `${evt.id}-${tag.id}-${Date.now()}`,
                type: 'event',
                eventId: evt.id,
                title: evt.title,
                subtitle: `Starts at ${formatInTimezone(evt.startTime, evt.timezone)}`,
                badge: tag.name,
                color: tag.color,
                icon: 'bell',
                triggeredAt: now,
                location: evt.location
              };

              setActiveNotifications(prev => [notif, ...prev.filter(n => n.eventId !== evt.id)]);
              setTriggeredIds(prev => new Set(prev).add(`evt-${evt.id}`));
            }
          });
        } else {
          const diffSeconds = (nowMs - evtStart.getTime()) / 1000;
          if (diffSeconds >= -10 && diffSeconds <= 60) {
            if (soundEnabled) {
              playSound('soft_bell');
            }

            const notif: ActiveNotification = {
              id: `${evt.id}-default-${Date.now()}`,
              type: 'event',
              eventId: evt.id,
              title: evt.title,
              subtitle: `Starts at ${formatInTimezone(evt.startTime, evt.timezone)}`,
              badge: 'Appointment',
              color: '#6366F1',
              icon: 'bell',
              triggeredAt: now,
              location: evt.location
            };

            setActiveNotifications(prev => [notif, ...prev.filter(n => n.eventId !== evt.id)]);
            setTriggeredIds(prev => new Set(prev).add(`evt-${evt.id}`));
          }
        }
      });
    };

    const interval = setInterval(checkSchedule, 4000);
    return () => clearInterval(interval);
  }, [events, tags, soundEnabled, triggeredIds, snoozedEvents]);

  // Check birthday reminders
  useEffect(() => {
    if (!birthdays || birthdays.length === 0) return;

    const now = new Date();
    birthdays.forEach(b => {
      const key = `bday-${b.id}-${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
      if (triggeredIds.has(key)) return;

      const details = getBirthdayDetails(b);
      if (details.daysUntil <= b.leadDays && details.daysUntil >= 0) {
        if (soundEnabled && b.soundAlert) {
          playSound(b.soundType || 'celestial_harp');
        }

        const subtitle = details.isToday
          ? details.turningAge
            ? `Turns ${details.turningAge} today! 🎂 Send your warmest wishes!`
            : "Today is their special day! 🎂"
          : details.isTomorrow
          ? `Tomorrow! (Turns ${details.turningAge || 'a year older'})`
          : `Coming up in ${details.daysUntil} days!`;

        const notif: ActiveNotification = {
          id: key,
          type: 'birthday',
          birthdayId: b.id,
          title: details.isToday ? `🎉 ${b.name}'s Birthday Today!` : `🎂 ${b.name}'s Birthday Reminder`,
          subtitle,
          badge: details.isToday ? 'Today! 🎂' : `In ${details.daysUntil}d`,
          color: '#EC4899',
          icon: 'cake',
          triggeredAt: now
        };

        setActiveNotifications(prev => [notif, ...prev]);
        setTriggeredIds(prev => new Set(prev).add(key));
      }
    });
  }, [birthdays, soundEnabled, triggeredIds]);

  // Check subscription 1-day-prior cancel alerts to prevent auto-renew
  useEffect(() => {
    if (!subscriptions || subscriptions.length === 0) return;

    const now = new Date();
    subscriptions.forEach(sub => {
      if (sub.status !== 'active' && sub.status !== 'trial') return;
      if (!sub.cancelBeforeRenewal && !sub.autoRenew) return;

      const days = getDaysUntilBilling(sub.nextBillingDate);
      if (days > 1) return;

      const key = `sub-cancel-${sub.id}-${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
      if (triggeredIds.has(key)) return;

      if (soundEnabled) {
        playSound('executive_alert');
      }

      const subtitle =
        days === 1
          ? `Auto-renews tomorrow (${sub.currency} ${sub.cost.toFixed(2)}) — cancel today (1 day prior)`
          : days === 0
          ? `Auto-renews today (${sub.currency} ${sub.cost.toFixed(2)}) — cancel now to stop renewal`
          : `Renewal passed ${Math.abs(days)}d ago (${sub.currency} ${sub.cost.toFixed(2)}) — verify cancellation`;

      const notif: ActiveNotification = {
        id: key,
        type: 'subscription',
        subscriptionId: sub.id,
        title: `Cancel Before Auto-Renew: ${sub.name}`,
        subtitle,
        badge: days === 1 ? '1 Day Prior' : days === 0 ? 'Renews Today' : 'Past Due',
        color: '#EF4444',
        icon: 'shield',
        triggeredAt: now
      };

      setActiveNotifications(prev => [notif, ...prev.filter(n => n.subscriptionId !== sub.id)]);
      setTriggeredIds(prev => new Set(prev).add(key));
    });
  }, [subscriptions, soundEnabled, triggeredIds]);

  // Check subscription user-set attention day notifications
  useEffect(() => {
    if (!subscriptions || subscriptions.length === 0) return;

    const now = new Date();
    subscriptions.forEach(sub => {
      if (sub.status === 'cancelled' || !sub.attentionDate) return;

      const attDays = getDaysUntilDate(sub.attentionDate);
      if (attDays === null || attDays > 0) return;

      const key = `sub-att-${sub.id}-${sub.attentionDate}`;
      if (triggeredIds.has(key)) return;

      if (soundEnabled) {
        playSound('executive_alert');
      }

      const subtitle = sub.attentionNote
        ? `${sub.attentionNote} (${sub.attentionDate})`
        : attDays === 0
        ? `Attention day reached today (${sub.attentionDate}) · ${sub.currency} ${sub.cost.toFixed(2)}`
        : `Attention overdue by ${Math.abs(attDays)}d (was ${sub.attentionDate})`;

      const notif: ActiveNotification = {
        id: key,
        type: 'subscription',
        subscriptionId: sub.id,
        title: `Attention Needed: ${sub.name}`,
        subtitle,
        badge: attDays === 0 ? 'Attention Today' : `Overdue ${Math.abs(attDays)}d`,
        color: '#E11D48',
        icon: 'alarm',
        triggeredAt: now
      };

      setActiveNotifications(prev => [notif, ...prev.filter(n => n.id !== key)]);
      setTriggeredIds(prev => new Set(prev).add(key));
    });
  }, [subscriptions, soundEnabled, triggeredIds]);

  // Check countdown timers hitting 00:00
  useEffect(() => {
    if (!timers || timers.length === 0) return;

    const now = new Date();
    timers.forEach(timer => {
      if (timer.status !== 'completed') return;

      const key = `timer-done-${timer.id}-${timer.completedAt || timer.createdAt}`;
      if (triggeredIds.has(key)) return;

      if (soundEnabled) {
        playSound(timer.soundType || 'executive_alert');
      }

      const notif: ActiveNotification = {
        id: key,
        type: 'timer',
        timerId: timer.id,
        title: `Time's Up: ${timer.label}`,
        subtitle: `Countdown hit 00:00 (${formatCountdown(timer.durationSeconds)})`,
        badge: '00:00',
        color: '#F59E0B',
        icon: 'timer',
        triggeredAt: now
      };

      setActiveNotifications(prev => [notif, ...prev.filter(n => n.timerId !== timer.id)]);
      setTriggeredIds(prev => new Set(prev).add(key));
    });
  }, [timers, soundEnabled, triggeredIds]);

  // Remove timer toast automatically if timer was restarted/reset from TimerView
  useEffect(() => {
    setActiveNotifications(prev =>
      prev.filter(n => {
        if (n.type !== 'timer' || !n.timerId) return true;
        const target = timers.find(t => t.id === n.timerId);
        return target ? target.status === 'completed' : false;
      })
    );
  }, [timers]);

  // Repeat alarm sound every 4s for completed timers with repeatAlarm enabled while toast is visible
  useEffect(() => {
    if (!soundEnabled) return;
    const repeatingTimers = activeNotifications
      .filter(n => n.type === 'timer' && n.timerId)
      .map(n => timers.find(t => t.id === n.timerId))
      .filter((t): t is TimerItem => Boolean(t && t.status === 'completed' && t.repeatAlarm));

    if (repeatingTimers.length === 0) return;

    const interval = setInterval(() => {
      const first = repeatingTimers[0];
      if (first) playSound(first.soundType || 'executive_alert');
    }, 4000);

    return () => clearInterval(interval);
  }, [activeNotifications, timers, soundEnabled]);

  // Check upcoming, near-deadline & missed project due-date reminders (re-evaluates every 10s for near-deadline & dueTime cutoffs)
  useEffect(() => {
    if (!projects || projects.length === 0) return;

    const checkProjectDueDates = () => {
      const now = new Date();
      const todayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
      projects.forEach(proj => {
        if (proj.archived || proj.status === 'completed' || proj.hasDeadline === false || !proj.dueDate) return;
        const leadMins = proj.nearDeadlineMinutes ?? (proj.isFreeform && proj.dueTime ? 30 : 0);
        const due = getProjectDueStatus(proj.dueDate, proj.dueTime, now, leadMins);
        if (!due.isMissed && !due.isNearDeadline && due.daysLeft > proj.reminderDays) return;

        const stateKey = due.isMissed ? 'missed' : due.isNearDeadline ? 'near' : 'upcoming';
        const key = `proj-due-${proj.id}-${todayKey}-${stateKey}`;
        if (triggeredIds.has(key)) return;

        if (soundEnabled && proj.soundAlert) {
          playSound(proj.soundType || 'executive_alert');
        }

        const subtitle =
          due.daysLeft < 0
            ? `Missed due date by ${Math.abs(due.daysLeft)}d (was ${proj.dueDate}${proj.dueTime ? ` ${proj.dueTime}` : ''})`
            : due.isMissed
            ? `Due time ${proj.dueTime} passed today (${proj.dueDate})`
            : due.isNearDeadline
            ? `Ends ${proj.dueDate}${proj.dueTime ? ` at ${proj.dueTime}` : ''} · ${due.label}`
            : due.isDueToday
            ? `Project due today${proj.dueTime ? ` at ${proj.dueTime}` : ''}`
            : `Upcoming due in ${due.daysLeft}d (${proj.dueDate}${proj.dueTime ? ` · ${proj.dueTime}` : ''})`;

        const title = due.isMissed
          ? `Missed Due Date: ${proj.name}`
          : due.isNearDeadline
          ? `Near Deadline: ${proj.name}`
          : due.isDueToday
          ? `Project Due Today: ${proj.name}`
          : `Upcoming Project Due: ${proj.name}`;

        if (
          (due.isNearDeadline || due.isMissed) &&
          typeof window !== 'undefined' &&
          'Notification' in window &&
          window.Notification.permission === 'granted'
        ) {
          try {
            new window.Notification(title, { body: subtitle, tag: key });
          } catch {
            // Ignore browser Notification restrictions in embedded frames
          }
        }

        const notif: ActiveNotification = {
          id: key,
          type: 'project',
          projectId: proj.id,
          title,
          subtitle,
          badge: due.isNearDeadline ? `Near · ${due.label}` : due.label,
          color: due.isMissed ? '#EF4444' : due.isNearDeadline ? '#F59E0B' : proj.color || '#6366F1',
          icon: 'project',
          triggeredAt: now
        };

        setActiveNotifications(prev => [
          notif,
          ...prev.filter(n => !(n.type === 'project' && n.projectId === proj.id))
        ]);
        setTriggeredIds(prev => new Set(prev).add(key));
      });
    };

    checkProjectDueDates();
    const interval = setInterval(checkProjectDueDates, 10000);
    return () => clearInterval(interval);
  }, [projects, soundEnabled, triggeredIds]);

  // Auto-remove project notifications when project is closed/completed, archived, or deleted
  useEffect(() => {
    setActiveNotifications(prev =>
      prev.filter(n => {
        if (n.type !== 'project' || !n.projectId) return true;
        const target = projects.find(p => p.id === n.projectId);
        return target ? !target.archived && target.status !== 'completed' : false;
      })
    );
  }, [projects]);

  // Check project task time-limit hits & scheduled start reminders
  useEffect(() => {
    if (!projectTasks || projectTasks.length === 0) return;

    const checkTasks = () => {
      const now = new Date();
      const nowMs = now.getTime();

      projectTasks.forEach(task => {
        if (task.status === 'done') return;
        const parentProject = projects.find(p => p.id === task.projectId);
        if (parentProject?.archived) return;

        // 1. Time Limit Hit Zero Alert
        if (task.timeLimitAlerted) {
          const limitKey = `ptsk-limit-${task.id}-${task.timeLimitMinutes}`;
          if (!triggeredIds.has(limitKey)) {
            if (soundEnabled && (!parentProject || parentProject.soundAlert)) {
              playSound(parentProject?.soundType || 'executive_alert');
            }

            const notif: ActiveNotification = {
              id: limitKey,
              type: 'project_task',
              projectId: task.projectId,
              projectTaskId: task.id,
              title: `Time Limit Reached: ${task.title}`,
              subtitle: `${task.timeLimitMinutes}m time limit hit (${parentProject?.name || 'Project'})`,
              badge: `${task.timeLimitMinutes}m Limit`,
              color: '#F59E0B',
              icon: 'hourglass',
              triggeredAt: now
            };

            setActiveNotifications(prev => [notif, ...prev.filter(n => n.projectTaskId !== task.id)]);
            setTriggeredIds(prev => new Set(prev).add(limitKey));
          }
        }

        // 2. Scheduled Start Reminder
        if (task.scheduledDate && task.scheduledTime) {
          const [y, m, d] = task.scheduledDate.split('-').map(Number);
          const [hh, mm] = task.scheduledTime.split(':').map(Number);
          const schedMs = new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0).getTime();
          const triggerMs = schedMs - (task.reminderMinutesBefore || 0) * 60000;
          const diffSec = (nowMs - triggerMs) / 1000;

          if (diffSec >= -10 && diffSec <= 60) {
            const schedKey = `ptsk-sched-${task.id}-${task.scheduledDate}-${task.scheduledTime}`;
            if (!triggeredIds.has(schedKey)) {
              if (soundEnabled && (!parentProject || parentProject.soundAlert)) {
                playSound(parentProject?.soundType || 'soft_bell');
              }

              const notif: ActiveNotification = {
                id: schedKey,
                type: 'project_task',
                projectId: task.projectId,
                projectTaskId: task.id,
                title: `Task Chunk Starting: ${task.title}`,
                subtitle: `Scheduled ${task.scheduledTime} · Limit ${task.timeLimitMinutes}m`,
                badge: `${task.timeLimitMinutes}m`,
                color: parentProject?.color || '#6366F1',
                icon: 'project',
                triggeredAt: now
              };

              setActiveNotifications(prev => [notif, ...prev.filter(n => n.id !== schedKey)]);
              setTriggeredIds(prev => new Set(prev).add(schedKey));
            }
          }
        }
      });
    };

    checkTasks();
    const interval = setInterval(checkTasks, 5000);
    return () => clearInterval(interval);
  }, [projectTasks, projects, soundEnabled, triggeredIds]);

  // Dismiss notification
  const handleDismiss = (id: string) => {
    setActiveNotifications(prev => prev.filter(n => n.id !== id));
    if (snoozeOpenId === id) setSnoozeOpenId(null);
  };

  // Mark as Done action directly from notification toast
  const handleMarkAsDone = (notif: ActiveNotification, e: React.MouseEvent) => {
    e.stopPropagation();
    if (notif.eventId && onUpdateEventStatus) {
      onUpdateEventStatus(notif.eventId, 'completed');
      playSound('crystal_pulse');
    }
    handleDismiss(notif.id);
  };

  // Snooze action from notification toast
  const handleSnooze = (notif: ActiveNotification, minutes: number, e: React.MouseEvent) => {
    e.stopPropagation();
    setSnoozeOpenId(null);

    if (notif.eventId) {
      const snoozeUntil = Date.now() + minutes * 60 * 1000;
      setSnoozedEvents(prev => {
        const next = { ...prev, [notif.eventId!]: { snoozeUntil, minutes } };
        localStorage.setItem('chronos_snoozed_events', JSON.stringify(next));
        return next;
      });

      if (onSnoozeEvent) {
        onSnoozeEvent(notif.eventId, minutes);
      }

      playSound('subtle_click');
    }

    handleDismiss(notif.id);
  };

  // Click on notification -> Opens Action Modal or directly opens target item details
  const handleClickNotification = (notif: ActiveNotification) => {
    if (notif.type === 'subscription') {
      if (onOpenSubscriptions) onOpenSubscriptions(notif.subscriptionId);
      return;
    }
    if (notif.type === 'timer') {
      if (onOpenTimer) onOpenTimer(notif.timerId);
      return;
    }
    if (notif.type === 'project' || notif.type === 'project_task') {
      if (onOpenProject) onOpenProject(notif.projectId, notif.projectTaskId);
      return;
    }
    setModalNotif(notif);
  };

  // Target event/birthday for current modalNotif
  const activeModalEvent = modalNotif?.type === 'event' ? events.find(e => e.id === modalNotif.eventId) || null : null;
  const activeModalBirthday = modalNotif?.type === 'birthday' ? birthdays.find(b => b.id === modalNotif.birthdayId) || null : null;

  return (
    <>
      {/* Interactive Toast Alerts Stack */}
      {activeNotifications.length > 0 && (
        <div className="fixed bottom-6 right-6 z-50 flex flex-col gap-3 max-w-sm w-full pointer-events-none">
          {activeNotifications.map(notif => {
            const isSnoozeMenuOpen = snoozeOpenId === notif.id;
            const targetSub = notif.type === 'subscription'
              ? subscriptions.find(s => s.id === notif.subscriptionId)
              : undefined;
            const targetTimer = notif.type === 'timer'
              ? timers.find(t => t.id === notif.timerId)
              : undefined;
            const targetProject = notif.type === 'project'
              ? projects.find(p => p.id === notif.projectId)
              : undefined;
            const targetProjectTask = notif.type === 'project_task'
              ? projectTasks.find(t => t.id === notif.projectTaskId)
              : undefined;

            return (
              <div
                key={notif.id}
                onClick={() => handleClickNotification(notif)}
                className={`pointer-events-auto p-4 rounded-2xl border shadow-2xl text-slate-100 flex flex-col gap-3 transition-all duration-200 cursor-pointer group hover:scale-[1.01] ${
                  notif.type === 'birthday'
                    ? 'bg-slate-900/95 border-pink-500/80 hover:border-pink-400 hover:bg-slate-900 shadow-pink-950/30'
                    : notif.type === 'subscription' || (notif.type === 'project' && notif.badge.startsWith('Missed'))
                    ? 'bg-slate-900/95 border-rose-500/80 hover:border-rose-400 hover:bg-slate-900 shadow-rose-950/40'
                    : notif.type === 'timer' || notif.icon === 'hourglass' || (notif.type === 'project' && notif.badge.startsWith('Near'))
                    ? 'bg-slate-900/95 border-amber-500/85 hover:border-amber-400 hover:bg-slate-900 shadow-amber-950/40'
                    : 'bg-slate-900/95 border-indigo-500/80 hover:border-indigo-400 hover:bg-slate-900 shadow-indigo-950/40 ring-1 ring-indigo-500/20'
                }`}
              >
                {/* Top row: Icon, Header, Close */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 flex-1 min-w-0">
                    <div
                      className="p-2.5 rounded-xl text-white font-bold shrink-0 shadow-sm flex items-center justify-center"
                      style={{ backgroundColor: notif.color }}
                    >
                      {notif.icon === 'cake' ? (
                        <Cake className="w-4 h-4" />
                      ) : notif.icon === 'shield' ? (
                        <ShieldAlert className="w-4 h-4" />
                      ) : notif.icon === 'alarm' ? (
                        <AlarmClock className="w-4 h-4 animate-attention-float" />
                      ) : notif.icon === 'timer' ? (
                        <Timer className="w-4 h-4 animate-attention-float" />
                      ) : notif.icon === 'hourglass' ? (
                        <Hourglass className="w-4 h-4 animate-attention-float" />
                      ) : notif.icon === 'project' ? (
                        <FolderKanban className="w-4 h-4" />
                      ) : (
                        <Bell className="w-4 h-4" />
                      )}
                    </div>

                    <div className="space-y-1 flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className="text-[10px] font-bold uppercase tracking-wider"
                          style={{ color: notif.color }}
                        >
                          {notif.type === 'birthday'
                            ? 'Birthday Alert'
                            : notif.type === 'timer'
                            ? 'Countdown Finished'
                            : notif.type === 'project'
                            ? notif.badge.startsWith('Missed')
                              ? 'Missed Project Due Date'
                              : notif.badge.startsWith('Near')
                              ? 'Project Near Deadline'
                              : 'Project Due Reminder'
                            : notif.type === 'project_task'
                            ? notif.icon === 'hourglass'
                              ? 'Task Time Limit Alert'
                              : 'Project Task Reminder'
                            : notif.type === 'subscription' && notif.icon === 'alarm'
                            ? 'Subscription Attention Alert'
                            : notif.type === 'subscription'
                            ? 'Subscription Auto-Renew Alert'
                            : notif.isSnoozed
                            ? 'Snoozed Reminder'
                            : 'Upcoming Appointment'}
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono bg-slate-800/80 px-1.5 py-0.5 rounded border border-slate-700/60 truncate max-w-[120px]">
                          {notif.badge}
                        </span>
                      </div>

                      <h4 className="text-xs font-bold text-white group-hover:text-indigo-300 transition-colors truncate">
                        {notif.title}
                      </h4>

                      <p className="text-[11px] text-slate-300 flex items-center gap-1.5">
                        <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                        <span className="truncate">{notif.subtitle}</span>
                      </p>
                    </div>
                  </div>

                  {/* Dismiss Button */}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDismiss(notif.id);
                    }}
                    title="Dismiss notification"
                    className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors shrink-0 -mt-1 -mr-1"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Direct Action Bar on Toast */}
                <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2">
                  <span className="text-[10px] text-slate-400 flex items-center gap-1 group-hover:text-indigo-300 transition-colors">
                    <Calendar className="w-3 h-3 text-indigo-400" />
                    <span>
                      {notif.type === 'subscription'
                        ? 'Click to view subscription details'
                        : notif.type === 'timer'
                        ? 'Click to view timer'
                        : notif.type === 'project_task'
                        ? 'Click to view task details'
                        : notif.type === 'project'
                        ? 'Click to view project details'
                        : 'Click to review details'}
                    </span>
                  </span>

                  {notif.type === 'project' && targetProject && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (onOpenProject) onOpenProject(targetProject.id);
                          handleDismiss(notif.id);
                        }}
                        className="px-2.5 py-1 text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg transition-colors cursor-pointer"
                      >
                        Open
                      </button>
                      {onCompleteProject && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onCompleteProject(targetProject);
                            playSound('crystal_pulse');
                            handleDismiss(notif.id);
                          }}
                          title="Close project and move to Done List"
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition-colors cursor-pointer"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Close &amp; Done</span>
                        </button>
                      )}
                    </div>
                  )}

                  {notif.type === 'project_task' && targetProjectTask && (
                    <div className="flex items-center gap-1.5">
                      {notif.icon === 'hourglass' && onExtendProjectTaskLimit && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onExtendProjectTaskLimit(targetProjectTask.id, 15);
                            playSound('subtle_click');
                            handleDismiss(notif.id);
                          }}
                          className="px-2 py-1 text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg transition-colors"
                        >
                          +15m
                        </button>
                      )}
                      {onCompleteProjectTask && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onCompleteProjectTask(targetProjectTask);
                            playSound('crystal_pulse');
                            handleDismiss(notif.id);
                          }}
                          className="px-2.5 py-1 text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition-colors"
                        >
                          Done
                        </button>
                      )}
                    </div>
                  )}

                  {notif.type === 'timer' && targetTimer && (
                    <div className="flex items-center gap-1.5">
                      {onExtendTimer && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onExtendTimer(targetTimer.id, 300);
                            playSound('subtle_click');
                            handleDismiss(notif.id);
                          }}
                          className="px-2 py-1 text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg transition-colors"
                        >
                          +5m
                        </button>
                      )}
                      {onRestartTimer && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRestartTimer(targetTimer.id);
                            playSound('subtle_click');
                            handleDismiss(notif.id);
                          }}
                          className="px-2 py-1 text-[11px] font-medium bg-indigo-950/70 hover:bg-indigo-900 text-indigo-200 border border-indigo-700/60 rounded-lg transition-colors"
                        >
                          Restart
                        </button>
                      )}
                      {onResetTimer && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onResetTimer(targetTimer.id);
                            playSound('subtle_click');
                            handleDismiss(notif.id);
                          }}
                          className="px-2.5 py-1 text-[11px] font-semibold bg-amber-600 hover:bg-amber-500 text-white rounded-lg transition-colors"
                        >
                          Acknowledge
                        </button>
                      )}
                    </div>
                  )}

                  {notif.type === 'subscription' && targetSub && (
                    <div className="flex items-center gap-1.5">
                      {notif.icon === 'alarm' && onClearSubscriptionAttention && targetSub.attentionDate && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onClearSubscriptionAttention(targetSub);
                            playSound('subtle_click');
                            handleDismiss(notif.id);
                          }}
                          className="px-2.5 py-1 text-[11px] font-medium bg-emerald-950/70 hover:bg-emerald-900 text-emerald-200 border border-emerald-700/60 rounded-lg transition-colors"
                        >
                          Handled
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (onOpenSubscriptions) onOpenSubscriptions(targetSub.id);
                          handleDismiss(notif.id);
                        }}
                        className="px-2.5 py-1 text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg transition-colors"
                      >
                        Review
                      </button>
                      {onCancelSubscription && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onCancelSubscription(targetSub);
                            playSound('subtle_click');
                            handleDismiss(notif.id);
                          }}
                          className="px-2.5 py-1 text-[11px] font-semibold bg-rose-600 hover:bg-rose-500 text-white rounded-lg transition-colors"
                        >
                          Cancel Plan
                        </button>
                      )}
                    </div>
                  )}

                  {notif.type === 'event' && notif.eventId && (
                    <div className="flex items-center gap-1.5 relative">
                      <div className="relative">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSnoozeOpenId(isSnoozeMenuOpen ? null : notif.id);
                          }}
                          title="Snooze reminder"
                          className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-slate-800 hover:bg-slate-750 hover:text-amber-300 text-slate-200 border border-slate-700 hover:border-amber-500/50 rounded-lg transition-all"
                        >
                          <Clock className="w-3 h-3 text-amber-400" />
                          <span>Snooze</span>
                          <ChevronDown className="w-2.5 h-2.5 text-slate-400" />
                        </button>

                        {isSnoozeMenuOpen && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="absolute bottom-full right-0 mb-2 w-36 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl p-1 z-50 text-slate-200 animate-fade-in text-xs font-medium space-y-0.5"
                          >
                            <div className="px-2 py-1 text-[10px] font-mono uppercase text-slate-500 border-b border-slate-800 mb-0.5">
                              Remind in:
                            </div>
                            <button
                              type="button"
                              onClick={(e) => handleSnooze(notif, 5, e)}
                              className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-slate-800 hover:text-white flex items-center justify-between transition-colors"
                            >
                              <span>5 minutes</span>
                              <span className="text-[10px] text-slate-500 font-mono">5m</span>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => handleSnooze(notif, 15, e)}
                              className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-slate-800 hover:text-white flex items-center justify-between transition-colors"
                            >
                              <span>15 minutes</span>
                              <span className="text-[10px] text-slate-500 font-mono">15m</span>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => handleSnooze(notif, 30, e)}
                              className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-slate-800 hover:text-white flex items-center justify-between transition-colors"
                            >
                              <span>30 minutes</span>
                              <span className="text-[10px] text-slate-500 font-mono">30m</span>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => handleSnooze(notif, 60, e)}
                              className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-slate-800 hover:text-white flex items-center justify-between transition-colors"
                            >
                              <span>1 hour</span>
                              <span className="text-[10px] text-slate-500 font-mono">60m</span>
                            </button>
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={(e) => handleMarkAsDone(notif, e)}
                        title="Mark appointment completed"
                        className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition-all shadow-sm shadow-emerald-950"
                      >
                        <CheckCircle2 className="w-3 h-3 text-emerald-100" />
                        <span>Done</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Notification Review Action Modal */}
      <NotificationActionModal
        isOpen={Boolean(modalNotif)}
        onClose={() => setModalNotif(null)}
        event={activeModalEvent}
        birthday={activeModalBirthday}
        tags={tags}
        contacts={contacts}
        selectedTimezone={selectedTimezone}
        onUpdateEventStatus={onUpdateEventStatus}
        onMarkBirthdayWished={onMarkBirthdayWished}
        onEditEvent={(evt) => {
          if (onOpenEvent) onOpenEvent(evt.id);
        }}
        onEditBirthday={(bday) => {
          if (onOpenBirthdays) onOpenBirthdays(bday.id);
        }}
        onSnooze={(evtId, bdayId, minutes) => {
          if (evtId) {
            const snoozeUntil = Date.now() + minutes * 60 * 1000;
            setSnoozedEvents(prev => {
              const next = { ...prev, [evtId]: { snoozeUntil, minutes } };
              localStorage.setItem('chronos_snoozed_events', JSON.stringify(next));
              return next;
            });
            if (onSnoozeEvent) onSnoozeEvent(evtId, minutes);
          }
        }}
        onDismissAlert={(evtId, bdayId) => {
          if (modalNotif) handleDismiss(modalNotif.id);
        }}
      />
    </>
  );
};
