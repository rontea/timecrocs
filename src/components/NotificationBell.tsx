import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  Cake,
  Calendar,
  CheckCircle2,
  Clock,
  FolderKanban,
  Hourglass,
  ShieldAlert,
  Sparkles,
  Timer,
  AlarmClock,
  Volume2,
  VolumeX,
  X
} from 'lucide-react';
import {
  BirthdayItem,
  CalendarEvent,
  ProjectItem,
  ProjectTaskItem,
  SubscriptionItem,
  TimerItem
} from '../types/index.js';
import type { ActiveNotification } from './NotificationToast.js';
import { formatInTimezone } from '../utils/timezone.js';
import { getBirthdayDetails } from './BirthdaysView.js';
import { getDaysUntilBilling, getDaysUntilDate } from './SubscriptionsView.js';
import { formatCountdown } from './TimerView.js';
import { getProjectDueStatus } from './ProjectsView.js';
import { playSound } from '../utils/sound.js';

interface RadarItem {
  id: string;
  kind: 'event' | 'birthday' | 'subscription' | 'timer' | 'project';
  title: string;
  subtitle: string;
  badge: string;
  color: string;
  urgent: boolean;
  sortKey: number;
  eventId?: string;
  birthdayId?: string;
  subscriptionId?: string;
  timerId?: string;
  projectId?: string;
}

export interface NotificationBellProps {
  activeNotifications: ActiveNotification[];
  onDismissNotification: (id: string) => void;
  onClearAllNotifications: () => void;
  onSelectNotification: (notif: ActiveNotification) => void;
  onMarkEventDone?: (eventId: string) => void;
  onSnoozeEvent?: (eventId: string, minutes: number) => void;
  events?: CalendarEvent[];
  birthdays?: BirthdayItem[];
  subscriptions?: SubscriptionItem[];
  timers?: TimerItem[];
  projects?: ProjectItem[];
  projectTasks?: ProjectTaskItem[];
  selectedTimezone?: string;
  soundEnabled?: boolean;
  onToggleSound?: () => void;
  onOpenEvent?: (eventId: string) => void;
  onOpenBirthdays?: (birthdayId?: string) => void;
  onOpenSubscriptions?: (subscriptionId?: string) => void;
  onOpenTimer?: (timerId?: string) => void;
  onOpenProject?: (projectId?: string, projectTaskId?: string) => void;
  onCompleteProject?: (project: ProjectItem) => void;
  compact?: boolean;
}

export const NotificationBell: React.FC<NotificationBellProps> = ({
  activeNotifications,
  onDismissNotification,
  onClearAllNotifications,
  onSelectNotification,
  onMarkEventDone,
  onSnoozeEvent,
  events = [],
  birthdays = [],
  subscriptions = [],
  timers = [],
  projects = [],
  selectedTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  soundEnabled = true,
  onToggleSound,
  onOpenEvent,
  onOpenBirthdays,
  onOpenSubscriptions,
  onOpenTimer,
  onOpenProject,
  onCompleteProject,
  compact = false
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Close on outside click or Escape key
  useEffect(() => {
    if (!isOpen) return;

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
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  // Compute Upcoming & Attention Radar excluding items already in activeNotifications
  const radarItems = useMemo<RadarItem[]>(() => {
    const items: RadarItem[] = [];
    const nowMs = Date.now();
    const next24hMs = nowMs + 24 * 60 * 60 * 1000;

    const activeEventIds = new Set(activeNotifications.map(n => n.eventId).filter(Boolean));
    const activeBirthdayIds = new Set(activeNotifications.map(n => n.birthdayId).filter(Boolean));
    const activeSubIds = new Set(activeNotifications.map(n => n.subscriptionId).filter(Boolean));
    const activeTimerIds = new Set(activeNotifications.map(n => n.timerId).filter(Boolean));
    const activeProjectIds = new Set(
      activeNotifications.filter(n => n.type === 'project').map(n => n.projectId).filter(Boolean)
    );

    // 1. Completed timers
    timers.forEach(t => {
      if (t.status === 'completed' && !activeTimerIds.has(t.id)) {
        items.push({
          id: `radar-timer-${t.id}`,
          kind: 'timer',
          timerId: t.id,
          title: t.label,
          subtitle: `Countdown completed (${formatCountdown(t.durationSeconds)})`,
          badge: '00:00',
          color: '#F59E0B',
          urgent: true,
          sortKey: 0
        });
      }
    });

    // 2. Subscriptions needing attention or renewing soon (<= 3 days)
    subscriptions.forEach(sub => {
      if (sub.status === 'cancelled' || activeSubIds.has(sub.id)) return;
      const attDays = sub.attentionDate ? getDaysUntilDate(sub.attentionDate) : null;
      const billDays = getDaysUntilBilling(sub.nextBillingDate);

      if (attDays !== null && attDays <= 0) {
        items.push({
          id: `radar-sub-att-${sub.id}`,
          kind: 'subscription',
          subscriptionId: sub.id,
          title: sub.name,
          subtitle: sub.attentionNote || `Attention date ${sub.attentionDate}`,
          badge: attDays === 0 ? 'Attention Today' : `Overdue ${Math.abs(attDays)}d`,
          color: '#E11D48',
          urgent: true,
          sortKey: 1
        });
      } else if ((sub.cancelBeforeRenewal || sub.autoRenew) && billDays <= 3) {
        items.push({
          id: `radar-sub-bill-${sub.id}`,
          kind: 'subscription',
          subscriptionId: sub.id,
          title: sub.name,
          subtitle: `Renews ${billDays <= 0 ? 'today' : `in ${billDays}d`} · ${sub.currency} ${sub.cost.toFixed(2)}`,
          badge: billDays <= 1 ? (billDays <= 0 ? 'Renews Today' : '1d Left') : `In ${billDays}d`,
          color: '#EF4444',
          urgent: billDays <= 1,
          sortKey: 2 + Math.max(0, billDays)
        });
      }
    });

    // 3. Projects due within reminderDays, near deadline, or missed due date
    projects.forEach(proj => {
      if (proj.archived || proj.status === 'completed' || activeProjectIds.has(proj.id) || proj.hasDeadline === false || !proj.dueDate) return;
      const leadMins = proj.nearDeadlineMinutes ?? (proj.isFreeform && proj.dueTime ? 30 : 0);
      const due = getProjectDueStatus(proj.dueDate, proj.dueTime, new Date(), leadMins);
      if (due.isMissed || due.isNearDeadline || due.daysLeft <= proj.reminderDays) {
        items.push({
          id: `radar-proj-${proj.id}`,
          kind: 'project',
          projectId: proj.id,
          title: proj.name,
          subtitle:
            due.daysLeft < 0
              ? `Missed due date by ${Math.abs(due.daysLeft)}d (${proj.dueDate})`
              : due.isMissed
              ? `Missed due time today (${proj.dueTime})`
              : due.isNearDeadline
              ? `Near deadline (${due.label}) · Ends ${proj.dueDate}${proj.dueTime ? ` ${proj.dueTime}` : ''}`
              : due.isDueToday
              ? `Due today${proj.dueTime ? ` at ${proj.dueTime}` : ''}`
              : `Upcoming due in ${due.daysLeft}d (${proj.dueDate})`,
          badge: due.isNearDeadline ? `Near · ${due.label}` : due.label,
          color: due.isMissed ? '#EF4444' : due.isNearDeadline ? '#F59E0B' : proj.color || '#6366F1',
          urgent: due.isMissed || Boolean(due.isNearDeadline) || due.daysLeft <= 0,
          sortKey: due.isMissed || due.isNearDeadline ? 1 : 3 + Math.max(-1, due.daysLeft)
        });
      }
    });

    // 4. Birthdays within leadDays
    birthdays.forEach(b => {
      if (activeBirthdayIds.has(b.id)) return;
      const details = getBirthdayDetails(b);
      if (details.daysUntil >= 0 && details.daysUntil <= b.leadDays) {
        items.push({
          id: `radar-bday-${b.id}`,
          kind: 'birthday',
          birthdayId: b.id,
          title: `${b.name}'s Birthday`,
          subtitle: details.isToday
            ? 'Celebrating today'
            : details.isTomorrow
            ? 'Tomorrow'
            : `In ${details.daysUntil} days`,
          badge: details.isToday ? 'Today' : `In ${details.daysUntil}d`,
          color: '#EC4899',
          urgent: details.isToday,
          sortKey: 4 + details.daysUntil
        });
      }
    });

    // 5. Upcoming events within the next 24h
    const upcomingEvents = events
      .filter(evt => {
        if (evt.status === 'completed' || activeEventIds.has(evt.id)) return false;
        const startMs = new Date(evt.startTime).getTime();
        return startMs >= nowMs - 15 * 60 * 1000 && startMs <= next24hMs;
      })
      .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime())
      .slice(0, 6);

    upcomingEvents.forEach((evt, idx) => {
      const startMs = new Date(evt.startTime).getTime();
      const minsAway = Math.round((startMs - nowMs) / 60000);
      items.push({
        id: `radar-evt-${evt.id}`,
        kind: 'event',
        eventId: evt.id,
        title: evt.title,
        subtitle: `${formatInTimezone(evt.startTime, evt.timezone || selectedTimezone)}${evt.location ? ` · ${evt.location}` : ''}`,
        badge: minsAway <= 0 ? 'Now' : minsAway < 60 ? `In ${minsAway}m` : `In ${Math.round(minsAway / 60)}h`,
        color: '#6366F1',
        urgent: minsAway <= 15,
        sortKey: 10 + idx
      });
    });

    return items.sort((a, b) => a.sortKey - b.sortKey);
  }, [activeNotifications, birthdays, events, projects, selectedTimezone, subscriptions, timers]);

  const activeCount = activeNotifications.length;
  const urgentRadarCount = radarItems.filter(item => item.urgent).length;
  const hasUnreadBadge = activeCount > 0;
  const hasUrgentRadarDot = activeCount === 0 && urgentRadarCount > 0;

  const renderNotifIcon = (icon: ActiveNotification['icon']) => {
    switch (icon) {
      case 'cake':
        return <Cake className="w-3.5 h-3.5" />;
      case 'shield':
        return <ShieldAlert className="w-3.5 h-3.5" />;
      case 'alarm':
        return <AlarmClock className="w-3.5 h-3.5" />;
      case 'timer':
        return <Timer className="w-3.5 h-3.5" />;
      case 'hourglass':
        return <Hourglass className="w-3.5 h-3.5" />;
      case 'project':
        return <FolderKanban className="w-3.5 h-3.5" />;
      default:
        return <Bell className="w-3.5 h-3.5" />;
    }
  };

  const renderRadarIcon = (kind: RadarItem['kind']) => {
    switch (kind) {
      case 'birthday':
        return <Cake className="w-3.5 h-3.5" />;
      case 'subscription':
        return <ShieldAlert className="w-3.5 h-3.5" />;
      case 'timer':
        return <Timer className="w-3.5 h-3.5" />;
      case 'project':
        return <FolderKanban className="w-3.5 h-3.5" />;
      default:
        return <Calendar className="w-3.5 h-3.5" />;
    }
  };

  const handleRadarClick = (item: RadarItem) => {
    setIsOpen(false);
    if (item.kind === 'event' && item.eventId && onOpenEvent) {
      onOpenEvent(item.eventId);
    } else if (item.kind === 'birthday' && onOpenBirthdays) {
      onOpenBirthdays(item.birthdayId);
    } else if (item.kind === 'subscription' && onOpenSubscriptions) {
      onOpenSubscriptions(item.subscriptionId);
    } else if (item.kind === 'timer' && onOpenTimer) {
      onOpenTimer(item.timerId);
    } else if (item.kind === 'project' && onOpenProject) {
      onOpenProject(item.projectId);
    }
  };

  const handleTriggerPreview = () => {
    window.dispatchEvent(new CustomEvent('chronos_trigger_test_notification'));
  };

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setIsOpen(prev => !prev)}
        aria-label="Open notifications"
        aria-expanded={isOpen}
        title={
          activeCount > 0
            ? `${activeCount} active notification${activeCount === 1 ? '' : 's'}`
            : radarItems.length > 0
            ? `${radarItems.length} upcoming item${radarItems.length === 1 ? '' : 's'} on radar`
            : 'Notifications'
        }
        className={`relative inline-flex items-center justify-center rounded-lg border transition-colors cursor-pointer shrink-0 ${
          compact ? 'p-1.5' : 'p-2'
        } ${
          isOpen
            ? 'bg-indigo-600 text-white border-indigo-500 shadow-sm shadow-indigo-600/30'
            : activeCount > 0
            ? 'bg-indigo-950/70 text-indigo-300 border-indigo-700/70 hover:bg-indigo-900/70 hover:text-white'
            : 'bg-slate-900 text-slate-300 border-slate-800 hover:text-white hover:bg-slate-800 hover:border-slate-700'
        }`}
      >
        {activeCount > 0 ? (
          <BellRing className={`${compact ? 'w-3.5 h-3.5' : 'w-3.5 h-3.5'} animate-pulse`} />
        ) : (
          <Bell className="w-3.5 h-3.5" />
        )}

        {hasUnreadBadge && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold font-mono tabular-nums flex items-center justify-center shadow-sm ring-2 ring-slate-950">
            {activeCount > 9 ? '9+' : activeCount}
          </span>
        )}

        {hasUrgentRadarDot && (
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-amber-400 ring-2 ring-slate-950"
          />
        )}
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label="Notification Center"
          className="fixed inset-x-3 top-14 sm:inset-x-auto sm:top-full sm:absolute sm:right-0 sm:mt-2 sm:w-96 max-h-[75vh] flex flex-col bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden z-50 text-slate-100"
        >
          {/* Popover Header */}
          <div className="px-4 py-3 border-b border-slate-800 bg-slate-950/70 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Bell className="w-4 h-4 text-indigo-400 shrink-0" />
              <h3 className="text-xs font-bold text-white tracking-tight truncate">
                Notifications
              </h3>
              {activeCount > 0 && (
                <span className="text-[10px] font-mono font-bold tabular-nums px-1.5 py-0.5 rounded bg-rose-950 text-rose-300 border border-rose-800/70">
                  {activeCount} active
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {onToggleSound && (
                <button
                  type="button"
                  onClick={onToggleSound}
                  title={soundEnabled ? 'Mute notification sounds' : 'Enable notification sounds'}
                  className={`p-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                    soundEnabled
                      ? 'bg-slate-900 text-emerald-400 border-slate-800 hover:bg-slate-800'
                      : 'bg-slate-900 text-slate-500 border-slate-800 hover:text-slate-300'
                  }`}
                >
                  {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                </button>
              )}

              {events.length > 0 && (
                <button
                  type="button"
                  onClick={handleTriggerPreview}
                  title="Send a preview notification for an upcoming appointment"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Sparkles className="w-3 h-3 text-indigo-400" />
                  <span>Test</span>
                </button>
              )}

              {activeCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    playSound('subtle_click');
                    onClearAllNotifications();
                  }}
                  className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Clear all
                </button>
              )}
            </div>
          </div>

          {/* Popover Body */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-800/80">
            {/* Active Triggered Alerts */}
            {activeNotifications.length > 0 && (
              <div className="p-3 space-y-2">
                <div className="px-1 flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-rose-300 font-bold">
                  <span>Active Alerts</span>
                  <span className="tabular-nums">{activeNotifications.length}</span>
                </div>

                <div className="space-y-2">
                  {activeNotifications.map(notif => (
                    <div
                      key={notif.id}
                      onClick={() => {
                        setIsOpen(false);
                        onSelectNotification(notif);
                      }}
                      className="p-2.5 rounded-xl bg-slate-950/90 hover:bg-slate-800/80 border border-slate-800 hover:border-indigo-500/60 transition-colors cursor-pointer space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                          <div
                            className="w-7 h-7 rounded-lg text-white flex items-center justify-center shrink-0 mt-0.5"
                            style={{ backgroundColor: notif.color }}
                          >
                            {renderNotifIcon(notif.icon)}
                          </div>
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`text-[10px] font-mono font-semibold ${
                                  notif.badge.startsWith('Missed')
                                    ? 'text-rose-300'
                                    : notif.badge.startsWith('Near')
                                    ? 'text-amber-300'
                                    : 'text-slate-400'
                                }`}
                              >
                                {notif.badge}
                              </span>
                            </div>
                            <p className="text-xs font-semibold text-white truncate">
                              {notif.title}
                            </p>
                            <p className="text-[11px] text-slate-400 truncate">
                              {notif.subtitle}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            onDismissNotification(notif.id);
                          }}
                          title="Dismiss notification"
                          className="p-1 text-slate-500 hover:text-white rounded-md hover:bg-slate-800 shrink-0 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {notif.type === 'event' && notif.eventId && (
                        <div className="flex items-center justify-end gap-1.5 pt-1.5 border-t border-slate-800/80">
                          {onSnoozeEvent && (
                            <button
                              type="button"
                              onClick={e => {
                                e.stopPropagation();
                                onSnoozeEvent(notif.eventId!, 15);
                                onDismissNotification(notif.id);
                              }}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] text-amber-300 font-medium cursor-pointer"
                            >
                              <Clock className="w-3 h-3" />
                              <span>Snooze 15m</span>
                            </button>
                          )}
                          {onMarkEventDone && (
                            <button
                              type="button"
                              onClick={e => {
                                e.stopPropagation();
                                onMarkEventDone(notif.eventId!);
                                onDismissNotification(notif.id);
                              }}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-[11px] text-white font-semibold cursor-pointer"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Done</span>
                            </button>
                          )}
                        </div>
                      )}
                      {notif.type === 'project' && notif.projectId && (
                        <div className="flex items-center justify-end gap-1.5 pt-1.5 border-t border-slate-800/80">
                          {onOpenProject && (
                            <button
                              type="button"
                              onClick={e => {
                                e.stopPropagation();
                                setIsOpen(false);
                                onOpenProject(notif.projectId);
                              }}
                              className="px-2 py-0.5 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] text-slate-200 font-medium cursor-pointer"
                            >
                              Open
                            </button>
                          )}
                          {onCompleteProject && (() => {
                            const targetProj = projects.find(p => p.id === notif.projectId);
                            if (!targetProj) return null;
                            return (
                              <button
                                type="button"
                                onClick={e => {
                                  e.stopPropagation();
                                  onCompleteProject(targetProj);
                                  playSound('crystal_pulse');
                                  onDismissNotification(notif.id);
                                }}
                                title="Close project and move to Done List"
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-[11px] text-white font-semibold cursor-pointer"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Close &amp; Done</span>
                              </button>
                            );
                          })()}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Upcoming & Attention Radar */}
            {radarItems.length > 0 && (
              <div className="p-3 space-y-2">
                <div className="px-1 flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-slate-400 font-bold">
                  <span>Upcoming & Attention Radar</span>
                  <span className="tabular-nums">{radarItems.length}</span>
                </div>

                <div className="space-y-1.5">
                  {radarItems.map(item => {
                    const targetProj =
                      item.kind === 'project' && item.projectId
                        ? projects.find(p => p.id === item.projectId)
                        : undefined;

                    return (
                      <div
                        key={item.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => handleRadarClick(item)}
                        onKeyDown={e => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleRadarClick(item);
                          }
                        }}
                        className="w-full text-left p-2.5 rounded-xl bg-slate-950/60 hover:bg-slate-800/80 border border-slate-800/80 hover:border-slate-700 transition-colors space-y-2 cursor-pointer"
                      >
                        <div className="flex items-start gap-2.5">
                          <div
                            className="w-7 h-7 rounded-lg text-white flex items-center justify-center shrink-0 mt-0.5"
                            style={{ backgroundColor: item.color }}
                          >
                            {renderRadarIcon(item.kind)}
                          </div>
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-slate-100 truncate">
                                {item.title}
                              </span>
                              <span
                                className={`text-[10px] font-mono font-bold tabular-nums shrink-0 ${
                                  item.badge.startsWith('Missed')
                                    ? 'text-rose-300'
                                    : item.urgent
                                    ? 'text-amber-300'
                                    : 'text-slate-400'
                                }`}
                              >
                                {item.badge}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-400 truncate">
                              {item.subtitle}
                            </p>
                          </div>
                        </div>

                        {targetProj && onCompleteProject && (
                          <div className="flex items-center justify-end gap-1.5 pt-1.5 border-t border-slate-800/70">
                            <button
                              type="button"
                              onClick={e => {
                                e.stopPropagation();
                                onCompleteProject(targetProj);
                                playSound('crystal_pulse');
                              }}
                              title="Close project and move to Done List"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-[11px] text-white font-semibold cursor-pointer"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Close &amp; Done</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Empty State */}
            {activeNotifications.length === 0 && radarItems.length === 0 && (
              <div className="px-6 py-10 text-center space-y-2">
                <div className="w-10 h-10 rounded-xl bg-slate-800/80 border border-slate-700/60 text-slate-400 flex items-center justify-center mx-auto">
                  <BellOff className="w-5 h-5" />
                </div>
                <p className="text-xs font-semibold text-slate-200">
                  You&apos;re all caught up
                </p>
                <p className="text-[11px] text-slate-400">
                  No active notifications or upcoming 24-hour reminders right now.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
