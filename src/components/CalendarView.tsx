import React, { useState, useEffect, useRef } from 'react';
import {
  format,
  addDays,
  subDays,
  addWeeks,
  subWeeks,
  addMonths,
  subMonths,
  addYears,
  subYears,
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
  startOfYear,
  endOfYear,
  eachDayOfInterval,
  isSameDay,
  isSameMonth,
  isSameYear,
  isToday,
  setHours,
  setMinutes,
  getHours,
  getMinutes
} from 'date-fns';
import {
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  Clock,
  MapPin,
  Tag,
  Repeat,
  List,
  Grid3X3,
  CalendarDays,
  CalendarRange,
  LayoutGrid,
  Plus,
  ArrowRight,
  Sparkles,
  Cake,
  Users,
  FolderKanban,
  AlertTriangle
} from 'lucide-react';
import { CalendarEvent, CustomTag, BirthdayItem, ContactItem, ProjectItem } from '../types/index.js';
import { formatInTimezone, formatShortTime } from '../utils/timezone.js';
import { getProjectDueStatus } from './ProjectsView.js';

export type CalendarViewMode = 'day' | 'week' | 'month' | 'year' | 'agenda';

interface CalendarViewProps {
  events: CalendarEvent[];
  tags: CustomTag[];
  onSelectEvent: (event: CalendarEvent) => void;
  onSelectDate: (date: Date) => void;
  selectedTimezone: string;
  birthdays?: BirthdayItem[];
  contacts?: ContactItem[];
  projects?: ProjectItem[];
  onOpenBirthdays?: () => void;
  onOpenProject?: (projectId?: string) => void;
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  events,
  tags,
  onSelectEvent,
  onSelectDate,
  selectedTimezone,
  birthdays = [],
  contacts = [],
  projects = [],
  onOpenBirthdays,
  onOpenProject
}) => {
  const [currentDate, setCurrentDate] = useState<Date>(new Date());
  const [viewMode, setViewMode] = useState<CalendarViewMode>(() => {
    return (localStorage.getItem('chronos_calendar_view') as CalendarViewMode) || 'month';
  });

  const [weekStartDay, setWeekStartDay] = useState<'sunday' | 'monday'>(() => {
    return (localStorage.getItem('chronos_week_start') as 'sunday' | 'monday') || 'sunday';
  });

  const [showProjectDeadlines, setShowProjectDeadlines] = useState<boolean>(() => {
    const stored = localStorage.getItem('chronos_calendar_show_projects');
    return stored === null ? true : stored === 'true';
  });

  const toggleShowProjectDeadlines = () => {
    setShowProjectDeadlines(prev => {
      const next = !prev;
      localStorage.setItem('chronos_calendar_show_projects', String(next));
      return next;
    });
  };

  const timelineScrollRef = useRef<HTMLDivElement>(null);

  // Sync settings when modified elsewhere
  useEffect(() => {
    const handleReset = () => {
      setWeekStartDay((localStorage.getItem('chronos_week_start') as 'sunday' | 'monday') || 'sunday');
    };
    window.addEventListener('chronos_settings_reset', handleReset);
    window.addEventListener('storage', handleReset);
    return () => {
      window.removeEventListener('chronos_settings_reset', handleReset);
      window.removeEventListener('storage', handleReset);
    };
  }, []);

  // Save viewMode preference to localStorage
  const handleViewModeChange = (mode: CalendarViewMode) => {
    setViewMode(mode);
    localStorage.setItem('chronos_calendar_view', mode);
  };

  // Scroll to roughly 8:00 AM on day and week view load
  useEffect(() => {
    if ((viewMode === 'day' || viewMode === 'week') && timelineScrollRef.current) {
      // 8 AM * 56px per hour = ~448px
      timelineScrollRef.current.scrollTop = 420;
    }
  }, [viewMode]);

  const weekStartsOn = weekStartDay === 'monday' ? 1 : 0;

  // Navigation handlers based on active view mode
  const handlePrevious = () => {
    if (viewMode === 'day') setCurrentDate(prev => subDays(prev, 1));
    else if (viewMode === 'week') setCurrentDate(prev => subWeeks(prev, 1));
    else if (viewMode === 'month') setCurrentDate(prev => subMonths(prev, 1));
    else if (viewMode === 'year') setCurrentDate(prev => subYears(prev, 1));
    else setCurrentDate(prev => subMonths(prev, 1));
  };

  const handleNext = () => {
    if (viewMode === 'day') setCurrentDate(prev => addDays(prev, 1));
    else if (viewMode === 'week') setCurrentDate(prev => addWeeks(prev, 1));
    else if (viewMode === 'month') setCurrentDate(prev => addMonths(prev, 1));
    else if (viewMode === 'year') setCurrentDate(prev => addYears(prev, 1));
    else setCurrentDate(prev => addMonths(prev, 1));
  };

  const handleToday = () => {
    setCurrentDate(new Date());
  };

  // Check if an event occurs on a specific day (including recurrence)
  const getEventsForDay = (day: Date) => {
    return events.filter(evt => {
      const evtStart = new Date(evt.startTime);

      // Simple same day match
      if (isSameDay(evtStart, day)) return true;

      // Handle recurrence patterns
      if (evt.recurrence !== 'none' && evtStart <= day) {
        if (evt.recurUntil && new Date(evt.recurUntil) < day) return false;

        if (evt.recurrence === 'daily') return true;
        if (evt.recurrence === 'workdays') {
          const dayOfWeek = day.getDay();
          return dayOfWeek >= 1 && dayOfWeek <= 5;
        }
        if (evt.recurrence === 'weekly') {
          return evtStart.getDay() === day.getDay();
        }
        if (evt.recurrence === 'biweekly') {
          const diffInDays = Math.floor((day.getTime() - evtStart.getTime()) / (24 * 60 * 60 * 1000));
          const diffInWeeks = Math.floor(diffInDays / 7);
          return evtStart.getDay() === day.getDay() && diffInWeeks % 2 === 0;
        }
        if (evt.recurrence === 'monthly') {
          return evtStart.getDate() === day.getDate();
        }
        if (evt.recurrence === 'yearly') {
          return evtStart.getDate() === day.getDate() && evtStart.getMonth() === day.getMonth();
        }
      }

      return false;
    });
  };

  // Check if event is a birthday celebration
  const isBirthdayEvent = (evt: CalendarEvent) => {
    return evt.tagIds?.includes('tag-birthday') || evt.title.includes('🎂') || evt.title.toLowerCase().includes('birthday');
  };

  // Get primary tag color helper
  const getEventTagColor = (evt: CalendarEvent) => {
    if (isBirthdayEvent(evt)) return '#EC4899';
    const tag = tags.find(t => evt.tagIds?.includes(t.id));
    return tag?.color || '#6366F1';
  };

  const openProjects = React.useMemo(
    () =>
      projects
        .filter(p => !p.archived && p.status !== 'completed' && p.hasDeadline !== false && Boolean(p.dueDate))
        .sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || '')),
    [projects]
  );

  const getProjectDeadlinesForDay = (day: Date) => {
    if (!showProjectDeadlines) return [];
    const ymd = format(day, 'yyyy-MM-dd');
    return openProjects
      .filter(p => p.dueDate === ymd)
      .map(p => {
        const leadMins = p.nearDeadlineMinutes ?? (p.isFreeform && p.dueTime ? 30 : 0);
        const due = getProjectDueStatus(p.dueDate, p.dueTime, new Date(), leadMins);
        const isUrgent = due.isMissed || Boolean(due.isNearDeadline) || due.daysLeft <= 2;
        return { project: p, due, isUrgent };
      });
  };

  // Dynamic header title according to viewMode
  const getHeaderTitle = () => {
    if (viewMode === 'day') {
      return format(currentDate, 'EEEE, MMMM d, yyyy');
    }
    if (viewMode === 'week') {
      const start = startOfWeek(currentDate, { weekStartsOn });
      const end = endOfWeek(currentDate, { weekStartsOn });
      if (isSameMonth(start, end)) {
        return `${format(start, 'MMM d')} – ${format(end, 'd, yyyy')}`;
      }
      if (isSameYear(start, end)) {
        return `${format(start, 'MMM d')} – ${format(end, 'MMM d, yyyy')}`;
      }
      return `${format(start, 'MMM d, yyyy')} – ${format(end, 'MMM d, yyyy')}`;
    }
    if (viewMode === 'month') {
      return format(currentDate, 'MMMM yyyy');
    }
    if (viewMode === 'year') {
      return format(currentDate, 'yyyy');
    }
    return `${format(currentDate, 'MMMM yyyy')} (Agenda)`;
  };

  // -------------------------------------------------------------
  // 1. DAY VIEW
  // -------------------------------------------------------------
  const renderDayView = () => {
    const dayEvents = getEventsForDay(currentDate);
    const allDayEvents = dayEvents.filter(e => e.isAllDay);
    const timedEvents = dayEvents.filter(e => !e.isAllDay);
    const dayDeadlines = getProjectDeadlinesForDay(currentDate);
    const isCurrentDay = isToday(currentDate);
    const now = new Date();
    const currentHour = now.getHours();
    const currentMinute = now.getMinutes();

    const hours = Array.from({ length: 24 }, (_, i) => i);

    return (
      <div className="flex flex-col h-full overflow-hidden bg-slate-950">
        {/* Day Header Banner */}
        <div className="px-4 sm:px-6 py-3 bg-slate-900/70 border-b border-slate-800 flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <div
              className={`w-12 h-12 rounded-xl flex flex-col items-center justify-center font-bold border ${
                isCurrentDay
                  ? 'bg-indigo-600 border-indigo-500 text-white shadow-md shadow-indigo-600/30'
                  : 'bg-slate-800 border-slate-700 text-slate-200'
              }`}
            >
              <span className="text-[10px] uppercase tracking-wider leading-none">
                {format(currentDate, 'EEE')}
              </span>
              <span className="text-lg leading-tight tabular-nums">
                {format(currentDate, 'd')}
              </span>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-white">
                  {format(currentDate, 'EEEE, MMMM d')}
                </h3>
                {isCurrentDay && (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                    Today
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400">
                {dayEvents.length === 0 && dayDeadlines.length === 0
                  ? 'No events scheduled'
                  : [
                      dayEvents.length > 0
                        ? `${dayEvents.length} event${dayEvents.length > 1 ? 's' : ''}`
                        : null,
                      dayDeadlines.length > 0
                        ? `${dayDeadlines.length} project due`
                        : null
                    ]
                      .filter(Boolean)
                      .join(' · ')}
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              const newSlot = new Date(currentDate);
              newSlot.setHours(9, 0, 0, 0);
              onSelectDate(newSlot);
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium shadow-sm transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Event</span>
          </button>
        </div>

        {/* All Day Events & Project Deadlines Section */}
        {(allDayEvents.length > 0 || dayDeadlines.length > 0) && (
          <div className="px-4 sm:px-6 py-2 bg-slate-900/40 border-b border-slate-800 flex items-start gap-3">
            <span className="text-[11px] font-mono text-slate-400 uppercase tracking-wider py-1 shrink-0 w-20">
              All Day / Due
            </span>
            <div className="flex flex-wrap gap-2 flex-1">
              {dayDeadlines.map(({ project, due, isUrgent }) => (
                <button
                  key={`day-proj-${project.id}`}
                  type="button"
                  onClick={() => onOpenProject?.(project.id)}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs cursor-pointer transition-colors ${
                    isUrgent
                      ? 'bg-rose-950/60 hover:bg-rose-950/90 border-rose-500/70 text-rose-200'
                      : 'bg-indigo-950/50 hover:bg-indigo-950/80 border-indigo-700/60 text-indigo-100'
                  }`}
                >
                  {isUrgent ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  ) : (
                    <FolderKanban className="w-3.5 h-3.5 shrink-0" style={{ color: project.color }} />
                  )}
                  <span className="font-semibold">Due: {project.name}</span>
                  {project.dueTime && (
                    <span className="text-[11px] font-mono opacity-80">{project.dueTime}</span>
                  )}
                  {isUrgent && (
                    <span className="text-[10px] font-mono text-rose-300">
                      · {due.isMissed ? 'Overdue' : due.isDueToday ? 'Today' : `${due.daysLeft}d`}
                    </span>
                  )}
                </button>
              ))}
              {allDayEvents.map(evt => {
                const color = getEventTagColor(evt);
                return (
                  <div
                    key={evt.id}
                    onClick={() => onSelectEvent(evt)}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-200 cursor-pointer transition-colors"
                  >
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: color }} />
                    <span className="font-medium">{evt.title}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 24-Hour Timeline */}
        <div ref={timelineScrollRef} className="flex-1 overflow-y-auto relative divide-y divide-slate-800/80">
          {hours.map(hour => {
            const slotDate = new Date(currentDate);
            slotDate.setHours(hour, 0, 0, 0);

            // Events that fall in this hour
            const eventsInHour = timedEvents.filter(evt => {
              const start = new Date(evt.startTime);
              return start.getHours() === hour;
            });

            const hourLabel = formatShortTime(slotDate);

            return (
              <div
                key={hour}
                className="flex min-h-[64px] group hover:bg-slate-900/30 transition-colors relative"
              >
                {/* Time Label Column */}
                <div className="w-20 sm:w-24 px-3 py-2 text-right shrink-0 select-none border-r border-slate-800">
                  <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                    {hourLabel}
                  </span>
                </div>

                {/* Hour Slot Content Area */}
                <div
                  onClick={() => onSelectDate(slotDate)}
                  className="flex-1 p-1.5 sm:p-2 cursor-pointer relative flex flex-col gap-1.5"
                >
                  {/* Current Time Indicator line if this is today and current hour */}
                  {isCurrentDay && currentHour === hour && (
                    <div
                      className="absolute left-0 right-0 z-10 pointer-events-none flex items-center"
                      style={{ top: `${(currentMinute / 60) * 100}%` }}
                    >
                      <div className="w-2.5 h-2.5 rounded-full bg-rose-500 -ml-1.5 shadow-sm shadow-rose-500/50" />
                      <div className="h-0.5 bg-rose-500/80 flex-1" />
                    </div>
                  )}

                  {eventsInHour.map(evt => {
                    const color = getEventTagColor(evt);
                    const evtTags = tags.filter(t => evt.tagIds?.includes(t.id));

                    return (
                      <div
                        key={evt.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectEvent(evt);
                        }}
                        className="p-2 sm:p-2.5 rounded-lg bg-slate-900 hover:bg-slate-850 border border-slate-800 transition-all flex items-start justify-between gap-3 shadow-xs group/card hover:border-slate-700"
                        style={{ borderLeftColor: color, borderLeftWidth: 4 }}
                      >
                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs sm:text-sm font-semibold text-white group-hover/card:text-indigo-300 transition-colors truncate">
                              {evt.title}
                            </span>
                            {evt.recurrence !== 'none' && (
                              <span className="flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-indigo-950/80 text-indigo-300 border border-indigo-800/60 font-mono">
                                <Repeat className="w-2.5 h-2.5" />
                                <span>{evt.recurrence}</span>
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-3 text-[11px] text-slate-400 flex-wrap">
                            <span className="flex items-center gap-1 font-mono text-slate-300">
                              <Clock className="w-3 h-3 text-indigo-400" />
                              {formatShortTime(evt.startTime)} – {formatShortTime(evt.endTime)}
                            </span>
                            {evt.location && (
                              <span className="flex items-center gap-1 truncate text-slate-400">
                                <MapPin className="w-3 h-3 text-slate-500 shrink-0" />
                                <span>{evt.location}</span>
                              </span>
                            )}
                            {evt.description && (
                              <span className="text-slate-500 text-[11px] line-clamp-1 hidden sm:inline">
                                {evt.description.replace(/<[^>]*>?/gm, '')}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Tag Pills */}
                        <div className="flex items-center gap-1 shrink-0 flex-wrap">
                          {evtTags.map(t => (
                            <span
                              key={t.id}
                              className="text-[10px] px-1.5 py-0.5 rounded font-medium"
                              style={{
                                backgroundColor: `${t.color}20`,
                                color: t.color,
                                border: `1px solid ${t.color}40`
                              }}
                            >
                              {t.name}
                            </span>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  // -------------------------------------------------------------
  // 2. WEEK VIEW
  // -------------------------------------------------------------
  const renderWeekView = () => {
    const weekStart = startOfWeek(currentDate, { weekStartsOn });
    const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
    const hours = Array.from({ length: 24 }, (_, i) => i);
    const now = new Date();
    const currentHour = now.getHours();
    const currentMinute = now.getMinutes();

    return (
      <div className="flex flex-col h-full overflow-hidden bg-slate-950">
        {/* Sticky Week Days Header */}
        <div className="grid grid-cols-8 border-b border-slate-800 bg-slate-900/90 text-center sticky top-0 z-20">
          {/* Hour label spacer */}
          <div className="p-2 sm:p-3 text-[10px] font-mono text-slate-500 border-r border-slate-800 flex items-center justify-center">
            GMT/Time
          </div>

          {weekDays.map(day => {
            const isDayToday = isToday(day);
            const dayEvts = getEventsForDay(day);
            const dayDeadlines = getProjectDeadlinesForDay(day);

            return (
              <div
                key={day.toISOString()}
                onClick={() => {
                  setCurrentDate(day);
                  handleViewModeChange('day');
                }}
                className={`p-2 sm:p-2.5 border-r border-slate-800 cursor-pointer hover:bg-slate-850/80 transition-colors flex flex-col items-center justify-center gap-0.5 ${
                  isDayToday ? 'bg-indigo-950/30' : ''
                }`}
                title="Click to view day"
              >
                <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                  {format(day, 'EEE')}
                </span>
                <div
                  className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center text-xs font-bold tabular-nums ${
                    isDayToday
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-200'
                  }`}
                >
                  {format(day, 'd')}
                </div>
                {(dayEvts.length > 0 || dayDeadlines.length > 0) && (
                  <span className="text-[9px] font-mono text-indigo-400 tabular-nums">
                    {[
                      dayEvts.length > 0 ? `${dayEvts.length} evt` : null,
                      dayDeadlines.length > 0 ? `${dayDeadlines.length} due` : null
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {/* Week Project Deadlines Row (when any day in the visible week has a due project) */}
        {showProjectDeadlines && weekDays.some(d => getProjectDeadlinesForDay(d).length > 0) && (
          <div className="grid grid-cols-8 border-b border-slate-800 bg-slate-900/50 shrink-0">
            <div className="p-1.5 text-right border-r border-slate-800 flex items-center justify-end">
              <span className="text-[10px] font-mono text-indigo-300 uppercase">Due</span>
            </div>
            {weekDays.map(day => {
              const dayDeadlines = getProjectDeadlinesForDay(day);
              return (
                <div
                  key={`wk-due-${day.toISOString()}`}
                  className="p-1 border-r border-slate-800 flex flex-col gap-1 min-h-[30px]"
                >
                  {dayDeadlines.map(({ project, isUrgent }) => (
                    <button
                      key={`wk-proj-${project.id}`}
                      type="button"
                      onClick={() => onOpenProject?.(project.id)}
                      title={`Project Due: ${project.name}${project.dueTime ? ` (${project.dueTime})` : ''}`}
                      className={`w-full text-left px-1.5 py-0.5 rounded text-[10px] border flex items-center gap-1 truncate cursor-pointer ${
                        isUrgent
                          ? 'bg-rose-950/60 hover:bg-rose-950/90 border-rose-500/70 text-rose-200'
                          : 'bg-indigo-950/50 hover:bg-indigo-950/80 border-indigo-700/60 text-indigo-100'
                      }`}
                    >
                      {isUrgent ? (
                        <AlertTriangle className="w-2.5 h-2.5 text-rose-400 shrink-0" />
                      ) : (
                        <FolderKanban className="w-2.5 h-2.5 shrink-0" style={{ color: project.color }} />
                      )}
                      <span className="truncate font-semibold">{project.name}</span>
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
        )}

        {/* Scrollable Hourly Week Grid */}
        <div ref={timelineScrollRef} className="flex-1 overflow-y-auto divide-y divide-slate-800/70">
          {hours.map(hour => {
            const hourLabel = format(setHours(new Date(), hour), 'HH:00');

            return (
              <div key={hour} className="grid grid-cols-8 min-h-[58px]">
                {/* Time Column */}
                <div className="p-1.5 text-right border-r border-slate-800 select-none bg-slate-900/40 flex items-start justify-end">
                  <span className="text-[10px] font-mono text-slate-400 tabular-nums">
                    {hourLabel}
                  </span>
                </div>

                {/* 7 Day Columns */}
                {weekDays.map(day => {
                  const isDayToday = isToday(day);
                  const slotDate = new Date(day);
                  slotDate.setHours(hour, 0, 0, 0);

                  const dayEvents = getEventsForDay(day);
                  const hourEvents = dayEvents.filter(evt => {
                    if (evt.isAllDay) return false;
                    const st = new Date(evt.startTime);
                    return st.getHours() === hour;
                  });

                  return (
                    <div
                      key={day.toISOString()}
                      onClick={() => onSelectDate(slotDate)}
                      className={`border-r border-slate-800 p-1 cursor-pointer transition-colors relative hover:bg-slate-900/50 flex flex-col gap-1 ${
                        isDayToday ? 'bg-indigo-950/10' : ''
                      }`}
                    >
                      {/* Current minute indicator bar if today & current hour */}
                      {isDayToday && currentHour === hour && (
                        <div
                          className="absolute left-0 right-0 z-10 pointer-events-none flex items-center"
                          style={{ top: `${(currentMinute / 60) * 100}%` }}
                        >
                          <div className="w-2 h-2 rounded-full bg-rose-500 -ml-1" />
                          <div className="h-0.5 bg-rose-500/80 flex-1" />
                        </div>
                      )}

                      {hourEvents.map(evt => {
                        const color = getEventTagColor(evt);
                        return (
                          <div
                            key={evt.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectEvent(evt);
                            }}
                            className="p-1 rounded text-[10px] bg-slate-900 hover:bg-slate-800 border border-slate-700/70 transition-all cursor-pointer flex flex-col gap-0.5 shadow-2xs group"
                            style={{ borderLeftColor: color, borderLeftWidth: 3 }}
                            title={`${evt.title} (${formatShortTime(evt.startTime)} - ${formatShortTime(evt.endTime)})`}
                          >
                            <span className="font-semibold text-slate-200 truncate group-hover:text-indigo-300">
                              {evt.title}
                            </span>
                            <span className="text-[9px] text-slate-400 font-mono tabular-nums">
                              {formatShortTime(evt.startTime)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  // -------------------------------------------------------------
  // 3. MONTH VIEW
  // -------------------------------------------------------------
  const renderMonthView = () => {
    const monthStart = startOfMonth(currentDate);
    const monthEnd = endOfMonth(monthStart);
    const startDate = startOfWeek(monthStart, { weekStartsOn });
    const endDate = endOfWeek(monthEnd, { weekStartsOn });

    const rows = [];
    let days = [];
    let day = startDate;

    while (day <= endDate) {
      for (let i = 0; i < 7; i++) {
        const formattedDate = format(day, 'd');
        const cloneDay = new Date(day);
        const dayEvents = getEventsForDay(cloneDay);
        const dayDeadlines = getProjectDeadlinesForDay(cloneDay);
        const totalDayItems = dayDeadlines.length + dayEvents.length;
        const visibleDeadlines = dayDeadlines.slice(0, 3);
        const visibleEvents = dayEvents.slice(0, Math.max(0, 3 - visibleDeadlines.length));
        const isCurrentMonth = isSameMonth(day, monthStart);
        const isTodayDate = isToday(day);

        days.push(
          <div
            key={day.toISOString()}
            onClick={() => onSelectDate(cloneDay)}
            className={`min-h-[85px] sm:min-h-[120px] p-1.5 sm:p-2 border-b border-r border-slate-800 transition-colors flex flex-col justify-between cursor-pointer group ${
              !isCurrentMonth ? 'bg-slate-950/60 text-slate-600' : 'bg-slate-900/60 text-slate-200 hover:bg-slate-850'
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setCurrentDate(cloneDay);
                  handleViewModeChange('day');
                }}
                title="View full day"
                className={`text-[11px] sm:text-xs font-semibold tabular-nums px-1.5 py-0.5 rounded transition-transform hover:scale-105 ${
                  isTodayDate
                    ? 'bg-indigo-600 text-white font-bold shadow-xs'
                    : isCurrentMonth
                    ? 'text-slate-300 hover:bg-slate-800'
                    : 'text-slate-600'
                }`}
              >
                {formattedDate}
              </button>
              {totalDayItems > 0 && (
                <span className="text-[10px] text-slate-500 font-mono tabular-nums hidden sm:inline">
                  {dayDeadlines.length > 0 && dayEvents.length > 0
                    ? `${dayDeadlines.length} due · ${dayEvents.length} evt`
                    : dayDeadlines.length > 0
                    ? `${dayDeadlines.length} due`
                    : `${dayEvents.length} ${dayEvents.length === 1 ? 'evt' : 'evts'}`}
                </span>
              )}
            </div>

            {/* Mobile Compact Dots */}
            <div className="sm:hidden flex items-center gap-1 flex-wrap my-1">
              {visibleDeadlines.map(({ project, isUrgent }) => (
                <span
                  key={`m-proj-${project.id}`}
                  className="w-1.5 h-1.5 rounded-xs"
                  style={{ backgroundColor: isUrgent ? '#F43F5E' : project.color }}
                />
              ))}
              {visibleEvents.map(evt => {
                const color = getEventTagColor(evt);
                return (
                  <span
                    key={evt.id}
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ backgroundColor: color }}
                  />
                );
              })}
              {totalDayItems > 3 && (
                <span className="text-[9px] text-slate-500 font-mono">+{totalDayItems - 3}</span>
              )}
            </div>

            {/* Desktop Project Deadlines & Event Cards */}
            <div className="hidden sm:block flex-1 my-1 space-y-1 overflow-y-auto max-h-[82px] scrollbar-none">
              {visibleDeadlines.map(({ project, isUrgent }) => (
                <div
                  key={`proj-due-${project.id}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenProject?.(project.id);
                  }}
                  title={`Project Due: ${project.name}${project.dueTime ? ` (${project.dueTime})` : ''}`}
                  className={`p-1 px-1.5 rounded text-[10px] border transition-all flex items-center justify-between gap-1 shadow-2xs cursor-pointer ${
                    isUrgent
                      ? 'bg-rose-950/60 hover:bg-rose-950/90 border-rose-500/70 text-rose-200'
                      : 'bg-indigo-950/45 hover:bg-indigo-950/75 border-indigo-700/60 text-indigo-100'
                  }`}
                >
                  <div className="flex items-center gap-1 truncate">
                    {isUrgent ? (
                      <AlertTriangle className="w-2.5 h-2.5 text-rose-400 shrink-0" />
                    ) : (
                      <FolderKanban className="w-2.5 h-2.5 shrink-0" style={{ color: project.color }} />
                    )}
                    <span className="font-semibold truncate">Due: {project.name}</span>
                  </div>
                  {project.dueTime && (
                    <span className="text-[9px] font-mono tabular-nums opacity-80 shrink-0">
                      {project.dueTime}
                    </span>
                  )}
                </div>
              ))}
              {visibleEvents.map(evt => {
                const color = getEventTagColor(evt);

                return (
                  <div
                    key={evt.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectEvent(evt);
                    }}
                    className="p-1 px-1.5 rounded text-[10px] bg-slate-800 hover:bg-slate-700 border border-slate-700/60 transition-all flex items-center justify-between gap-1 shadow-2xs"
                  >
                    <div className="flex items-center gap-1.5 truncate">
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: color }}
                      />
                      <span className="font-medium text-slate-200 truncate">{evt.title}</span>
                    </div>

                    <span className="text-[9px] text-slate-400 font-mono tabular-nums shrink-0">
                      {formatShortTime(evt.startTime)}
                    </span>
                  </div>
                );
              })}
              {totalDayItems > 3 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setCurrentDate(cloneDay);
                    handleViewModeChange('day');
                  }}
                  className="w-full text-[10px] text-indigo-400 hover:text-indigo-300 font-medium text-center py-0.5 hover:underline"
                >
                  +{totalDayItems - 3} more
                </button>
              )}
            </div>
          </div>
        );
        day = addDays(day, 1);
      }
      rows.push(
        <div className="grid grid-cols-7" key={day.toISOString()}>
          {days}
        </div>
      );
      days = [];
    }

    return (
      <div className="border-t border-l border-slate-800">
        {/* Days of Week Header */}
        <div className="grid grid-cols-7 border-b border-slate-800 bg-slate-900/90 text-center text-[10px] sm:text-xs font-semibold text-slate-400 py-2">
          {weekStartDay === 'monday' ? (
            <>
              <span>MON</span>
              <span>TUE</span>
              <span>WED</span>
              <span>THU</span>
              <span>FRI</span>
              <span>SAT</span>
              <span>SUN</span>
            </>
          ) : (
            <>
              <span>SUN</span>
              <span>MON</span>
              <span>TUE</span>
              <span>WED</span>
              <span>THU</span>
              <span>FRI</span>
              <span>SAT</span>
            </>
          )}
        </div>
        {rows}
      </div>
    );
  };

  // -------------------------------------------------------------
  // 4. YEAR VIEW (12-Month Interactive Grid)
  // -------------------------------------------------------------
  const renderYearView = () => {
    const yearStart = startOfYear(currentDate);
    const months = Array.from({ length: 12 }, (_, i) => addMonths(yearStart, i));

    // Calculate total events in this year
    const yearEvents = events.filter(evt => {
      const start = new Date(evt.startTime);
      return start.getFullYear() === currentDate.getFullYear();
    });

    return (
      <div className="p-4 sm:p-6 space-y-6 w-full px-4 sm:px-6 lg:px-8">
        {/* Year Summary Bar */}
        <div className="p-4 sm:p-5 rounded-2xl bg-slate-900/80 border border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-xl sm:text-2xl font-bold font-mono text-white">
                {format(currentDate, 'yyyy')}
              </span>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 font-semibold border border-indigo-500/30">
                Annual Overview
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Total {yearEvents.length} event{yearEvents.length === 1 ? '' : 's'} recorded across 12 months. Click any month or day to inspect.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setCurrentDate(new Date());
                handleViewModeChange('month');
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 transition-colors"
            >
              <span>Current Month</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* 12 Months Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {months.map(m => {
            const mStart = startOfMonth(m);
            const mEnd = endOfMonth(mStart);
            const startDay = startOfWeek(mStart, { weekStartsOn });
            const endDay = endOfWeek(mEnd, { weekStartsOn });
            const daysInGrid = eachDayOfInterval({ start: startDay, end: endDay });
            const isThisCurrentMonth = isSameMonth(m, new Date());

            // Count events in this month
            const mEvents = events.filter(evt => {
              const d = new Date(evt.startTime);
              return isSameMonth(d, m) && isSameYear(d, m);
            });

            return (
              <div
                key={m.toISOString()}
                className={`p-3.5 rounded-xl border transition-all bg-slate-900/60 flex flex-col justify-between gap-3 ${
                  isThisCurrentMonth
                    ? 'border-indigo-500/70 shadow-md shadow-indigo-500/10'
                    : 'border-slate-800 hover:border-slate-700'
                }`}
              >
                {/* Month Card Header */}
                <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                  <button
                    onClick={() => {
                      setCurrentDate(m);
                      handleViewModeChange('month');
                    }}
                    className="font-bold text-sm text-white hover:text-indigo-400 transition-colors flex items-center gap-1.5"
                  >
                    <span>{format(m, 'MMMM')}</span>
                    {isThisCurrentMonth && (
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
                    )}
                  </button>

                  <div className="flex items-center gap-1.5">
                    {mEvents.length > 0 && (
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-indigo-950 text-indigo-300 border border-indigo-800/50">
                        {mEvents.length}
                      </span>
                    )}
                    <button
                      onClick={() => {
                        setCurrentDate(m);
                        handleViewModeChange('month');
                      }}
                      title="Open Month"
                      className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Mini Calendar Header */}
                <div className="grid grid-cols-7 text-center text-[9px] font-semibold text-slate-500">
                  {weekStartDay === 'monday' ? (
                    <>
                      <span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span><span>S</span>
                    </>
                  ) : (
                    <>
                      <span>S</span><span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span>
                    </>
                  )}
                </div>

                {/* Mini Calendar Days Grid */}
                <div className="grid grid-cols-7 gap-y-1 text-center">
                  {daysInGrid.map(d => {
                    const isM = isSameMonth(d, m);
                    const isTodayDate = isToday(d);
                    const dayEvts = getEventsForDay(d);
                    const dayDeadlines = getProjectDeadlinesForDay(d);
                    const hasEvts = dayEvts.length > 0;
                    const hasDeadlines = dayDeadlines.length > 0;
                    const hasUrgentDeadline = dayDeadlines.some(item => item.isUrgent);

                    return (
                      <div
                        key={d.toISOString()}
                        onClick={() => {
                          setCurrentDate(d);
                          handleViewModeChange('day');
                        }}
                        className={`h-6 flex items-center justify-center relative rounded text-[10px] tabular-nums font-mono cursor-pointer transition-colors ${
                          !isM
                            ? 'text-slate-700 pointer-events-none'
                            : isTodayDate
                            ? 'bg-indigo-600 text-white font-bold shadow-xs'
                            : hasUrgentDeadline
                            ? 'text-rose-200 font-semibold hover:bg-slate-800'
                            : hasEvts || hasDeadlines
                            ? 'text-indigo-200 font-semibold hover:bg-slate-800'
                            : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                        }`}
                        title={
                          [
                            format(d, 'MMM d'),
                            hasEvts ? `${dayEvts.length} event(s)` : null,
                            hasDeadlines
                              ? `Due: ${dayDeadlines.map(item => item.project.name).join(', ')}`
                              : null
                          ]
                            .filter(Boolean)
                            .join(' · ')
                        }
                      >
                        {format(d, 'd')}
                        {/* Event / Project Deadline Dot Marker */}
                        {isM && (hasEvts || hasDeadlines) && !isTodayDate && (
                          <div className="absolute bottom-0.5 flex items-center gap-0.5">
                            {hasEvts && <span className="w-1 h-1 rounded-full bg-indigo-400" />}
                            {hasDeadlines && (
                              <span
                                className={`w-1 h-1 rounded-full ${
                                  hasUrgentDeadline ? 'bg-rose-400' : 'bg-emerald-400'
                                }`}
                              />
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  // -------------------------------------------------------------
  // 5. AGENDA VIEW
  // -------------------------------------------------------------
  const renderAgendaView = () => {
    return (
      <div className="p-4 sm:p-6 max-w-4xl mx-auto space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-slate-800">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 font-mono">
            Upcoming Agenda ({events.length} Events
            {showProjectDeadlines && openProjects.length > 0
              ? ` · ${openProjects.length} Project Due`
              : ''}
            )
          </h3>
          <span className="text-xs text-slate-500 font-mono">Timezone: {selectedTimezone}</span>
        </div>

        {showProjectDeadlines && openProjects.length > 0 && (
          <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-200 flex items-center gap-1.5">
                <FolderKanban className="w-3.5 h-3.5 text-indigo-400" />
                <span>Project Due Dates</span>
              </span>
              <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                {openProjects.length} open
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {openProjects.map(p => {
                const leadMins = p.nearDeadlineMinutes ?? (p.isFreeform && p.dueTime ? 30 : 0);
                const due = getProjectDueStatus(p.dueDate, p.dueTime, new Date(), leadMins);
                const isUrgent = due.isMissed || Boolean(due.isNearDeadline) || due.daysLeft <= 2;
                return (
                  <button
                    key={`ag-proj-${p.id}`}
                    type="button"
                    onClick={() => onOpenProject?.(p.id)}
                    className={`p-2.5 rounded-lg border text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      isUrgent
                        ? 'bg-rose-950/40 hover:bg-rose-950/65 border-rose-500/70 text-rose-100'
                        : 'bg-slate-950/70 hover:bg-slate-800/80 border-slate-800 text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {isUrgent ? (
                        <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                      ) : (
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: p.color }}
                        />
                      )}
                      <span className="text-xs font-semibold truncate">{p.name}</span>
                    </div>
                    <span
                      className={`text-[11px] font-mono tabular-nums shrink-0 ${
                        isUrgent ? 'text-rose-300 font-semibold' : 'text-slate-400'
                      }`}
                    >
                      {p.dueDate}
                      {p.dueTime ? ` ${p.dueTime}` : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {events.length === 0 ? (
          <div className="p-8 text-center text-slate-500 border border-dashed border-slate-800 rounded-xl">
            No scheduled appointments. Use Quick Capture or click Add Event.
          </div>
        ) : (
          events.map(evt => {
            const evtTags = tags.filter(t => evt.tagIds?.includes(t.id));
            const primaryColor = getEventTagColor(evt);

            return (
              <div
                key={evt.id}
                onClick={() => onSelectEvent(evt)}
                className="p-4 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 group"
                style={{ borderLeftColor: primaryColor, borderLeftWidth: 4 }}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="text-sm font-semibold text-white group-hover:text-indigo-300 transition-colors">
                      {evt.title}
                    </h4>
                    {evt.recurrence !== 'none' && (
                      <span className="text-[10px] bg-indigo-950 text-indigo-300 border border-indigo-800/60 px-2 py-0.5 rounded font-mono">
                        {evt.recurrence}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 text-xs text-slate-400 flex-wrap">
                    <span className="flex items-center gap-1 font-mono tabular-nums text-slate-300">
                      <Clock className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                      {formatInTimezone(evt.startTime, selectedTimezone)}
                    </span>
                    {evt.location && (
                      <span className="flex items-center gap-1 text-slate-400">
                        <MapPin className="w-3 h-3 text-slate-500 shrink-0" />
                        <span>{evt.location}</span>
                      </span>
                    )}
                    {evt.contactIds && evt.contactIds.length > 0 && (
                      <div className="flex items-center -space-x-1" title="Attendees">
                        {evt.contactIds.map(cid => {
                          const c = contacts.find(item => item.id === cid);
                          if (!c) return null;
                          return (
                            <div
                              key={cid}
                              className="w-4 h-4 rounded-full flex items-center justify-center text-[8px] font-bold text-white ring-1 ring-slate-900 shrink-0"
                              style={{ backgroundColor: c.avatarColor || '#3B82F6' }}
                              title={c.name}
                            >
                              {c.name[0]?.toUpperCase()}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                  {evtTags.map(t => (
                    <span
                      key={t.id}
                      className="text-[10px] px-2 py-0.5 rounded font-medium"
                      style={{
                        backgroundColor: `${t.color}20`,
                        color: t.color,
                        border: `1px solid ${t.color}40`
                      }}
                    >
                      {t.name}
                    </span>
                  ))}
                </div>
              </div>
            );
          })
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100 overflow-hidden">
      {/* Calendar View Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3 border-b border-slate-800 bg-slate-900/70 shrink-0">
        {/* Navigation & Current Title */}
        <div className="flex items-center gap-3 sm:gap-4 flex-wrap">
          <h2 className="text-base sm:text-lg font-bold tracking-tight text-white font-mono tabular-nums">
            {getHeaderTitle()}
          </h2>

          <div className="flex items-center gap-1 bg-slate-900 rounded-lg p-0.5 border border-slate-800">
            <button
              onClick={handlePrevious}
              title="Previous"
              className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={handleToday}
              className="px-2.5 py-1 text-xs font-semibold text-slate-300 hover:text-white transition-colors"
            >
              Today
            </button>
            <button
              onClick={handleNext}
              title="Next"
              className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800 transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* View Mode Toggle: Day, Week, Month, Year, Agenda + Project & Birthdays Shortcuts */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={toggleShowProjectDeadlines}
            title={
              showProjectDeadlines
                ? 'Hide project due dates on calendar'
                : 'Show project due dates on calendar'
            }
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
              showProjectDeadlines
                ? 'bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-200 border-indigo-500/45'
                : 'bg-slate-900 hover:bg-slate-800 text-slate-400 border-slate-800'
            }`}
          >
            <FolderKanban className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
            <span>Project Due Dates</span>
          </button>

          {onOpenBirthdays && (
            <button
              onClick={onOpenBirthdays}
              title="View Birthday Reminders"
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-pink-500/10 hover:bg-pink-500/20 text-pink-300 border border-pink-500/30 transition-colors cursor-pointer shadow-2xs"
            >
              <Cake className="w-3.5 h-3.5 text-pink-400" />
              <span>Birthdays 🎂</span>
              {birthdays.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-pink-600 text-white font-mono">
                  {birthdays.length}
                </span>
              )}
            </button>
          )}

          <div className="flex items-center gap-0.5 bg-slate-900 rounded-lg p-1 border border-slate-800 overflow-x-auto">
            {/* Day */}
            <button
              onClick={() => handleViewModeChange('day')}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1 text-xs font-medium rounded transition-colors ${
                viewMode === 'day'
                  ? 'bg-indigo-600 text-white shadow-sm font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5 shrink-0" />
              <span>Day</span>
            </button>

            {/* Week */}
            <button
              onClick={() => handleViewModeChange('week')}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1 text-xs font-medium rounded transition-colors ${
                viewMode === 'week'
                  ? 'bg-indigo-600 text-white shadow-sm font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <CalendarRange className="w-3.5 h-3.5 shrink-0" />
              <span>Week</span>
            </button>

            {/* Month */}
            <button
              onClick={() => handleViewModeChange('month')}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1 text-xs font-medium rounded transition-colors ${
                viewMode === 'month'
                  ? 'bg-indigo-600 text-white shadow-sm font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Grid3X3 className="w-3.5 h-3.5 shrink-0" />
              <span>Month</span>
            </button>

            {/* Year */}
            <button
              onClick={() => handleViewModeChange('year')}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1 text-xs font-medium rounded transition-colors ${
                viewMode === 'year'
                  ? 'bg-indigo-600 text-white shadow-sm font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
              <span>Year</span>
            </button>

            {/* Agenda */}
            <button
              onClick={() => handleViewModeChange('agenda')}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1 text-xs font-medium rounded transition-colors ${
                viewMode === 'agenda'
                  ? 'bg-indigo-600 text-white shadow-sm font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <List className="w-3.5 h-3.5 shrink-0" />
              <span>Agenda</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto">
        {viewMode === 'day' && renderDayView()}
        {viewMode === 'week' && renderWeekView()}
        {viewMode === 'month' && renderMonthView()}
        {viewMode === 'year' && renderYearView()}
        {viewMode === 'agenda' && renderAgendaView()}
      </div>
    </div>
  );
};
