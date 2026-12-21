import React, { useState, useMemo } from 'react';
import {
  Calendar as CalendarIcon,
  Clock,
  MapPin,
  Tag,
  Plus,
  CheckCircle2,
  AlertCircle,
  Repeat,
  Volume2,
  Trash2,
  Edit,
  Filter,
  Search,
  RotateCcw,
  Sparkles,
  CalendarDays,
  CheckCircle,
  History,
  Timer,
  LayoutGrid,
  List,
  Table as TableIcon,
  ArrowUpDown,
  Users,
  Check,
  Building,
  ChevronRight,
  ChevronLeft,
  Bell,
  PanelLeft,
  PanelRight,
  Globe,
  Gift,
  Zap,
  SlidersHorizontal,
  X,
  CalendarRange,
  ChevronDown,
  FolderKanban,
  AlertTriangle,
  ArrowRight,
  CalendarClock
} from 'lucide-react';
import {
  CalendarEvent,
  CustomTag,
  EventStatus,
  ContactItem,
  ProjectItem,
  WorkChunkItem,
  ProjectTaskItem
} from '../types/index.js';
import { formatInTimezone, formatShortTime } from '../utils/timezone.js';
import { getProjectDueStatus } from './ProjectsView.js';
import { computeProjectMetrics } from '../utils/projectProgress.js';
import { SafeRichTextViewer } from '../utils/richText.js';
import {
  format,
  isToday,
  isTomorrow,
  isThisWeek,
  isSameDay,
  isSameMonth,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  addDays,
  subDays,
  addMonths,
  subMonths,
  eachDayOfInterval
} from 'date-fns';

export type AppointmentsLayoutMode = 'grid' | 'grouped' | 'table' | 'split_agenda';

interface AppointmentsViewProps {
  events: CalendarEvent[];
  tags: CustomTag[];
  contacts?: ContactItem[];
  projects?: ProjectItem[];
  workChunks?: WorkChunkItem[];
  projectTasks?: ProjectTaskItem[];
  selectedTimezone: string;
  onSelectEvent: (event: CalendarEvent) => void;
  onOpenNewEvent: () => void;
  onUpdateEventStatus: (eventId: string, newStatus: EventStatus) => void;
  onDeleteEvent: (eventId: string) => void;
  onOpenTagManager: () => void;
  onOpenProject?: (projectId?: string) => void;
  onCompleteProject?: (project: ProjectItem) => void;
}

export const AppointmentsView: React.FC<AppointmentsViewProps> = ({
  events,
  tags,
  contacts = [],
  projects = [],
  workChunks = [],
  projectTasks = [],
  selectedTimezone,
  onSelectEvent,
  onOpenNewEvent,
  onUpdateEventStatus,
  onDeleteEvent,
  onOpenTagManager,
  onOpenProject,
  onCompleteProject
}) => {
  // Layout mode & sidebar visibility persistence
  const [layoutMode, setLayoutMode] = useState<AppointmentsLayoutMode>(() => {
    return (localStorage.getItem('chronos_appointments_layout') as AppointmentsLayoutMode) || 'split_agenda';
  });

  React.useEffect(() => {
    const handleLayoutChanged = (e: any) => {
      if (e?.detail) {
        setLayoutMode(e.detail);
      }
    };
    window.addEventListener('chronos_appointments_layout_changed', handleLayoutChanged);
    return () => window.removeEventListener('chronos_appointments_layout_changed', handleLayoutChanged);
  }, []);

  const [showSidebars, setShowSidebars] = useState<boolean>(() => {
    const stored = localStorage.getItem('chronos_show_sidebars');
    return stored === null ? true : stored === 'true';
  });

  const [showLayoutDropdown, setShowLayoutDropdown] = useState<boolean>(false);
  const layoutDropdownRef = React.useRef<HTMLDivElement>(null);
  const [showHeaderDatePicker, setShowHeaderDatePicker] = useState<'header' | 'agenda' | null>(null);
  const headerDatePickerRef = React.useRef<HTMLDivElement>(null);
  const agendaDatePickerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (layoutDropdownRef.current && !layoutDropdownRef.current.contains(target)) {
        setShowLayoutDropdown(false);
      }
      const insideHeaderPicker =
        headerDatePickerRef.current && headerDatePickerRef.current.contains(target);
      const insideAgendaPicker =
        agendaDatePickerRef.current && agendaDatePickerRef.current.contains(target);
      if (!insideHeaderPicker && !insideAgendaPicker) {
        setShowHeaderDatePicker(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSetLayoutMode = (mode: AppointmentsLayoutMode) => {
    setLayoutMode(mode);
    localStorage.setItem('chronos_appointments_layout', mode);
    setShowLayoutDropdown(false);
  };

  const handleToggleSidebars = () => {
    setShowSidebars(prev => {
      const next = !prev;
      localStorage.setItem('chronos_show_sidebars', String(next));
      return next;
    });
  };

  // Active Filters State
  const [selectedTagFilter, setSelectedTagFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [timeHorizonFilter, setTimeHorizonFilter] = useState<'all' | 'today' | 'tomorrow' | 'week' | 'upcoming'>('all');
  const [sortBy, setSortBy] = useState<'time-asc' | 'time-desc' | 'title' | 'status'>('time-asc');
  const [todaySubFilter, setTodaySubFilter] = useState<'all' | 'upcoming' | 'past'>('all');
  const [selectedContactFilter, setSelectedContactFilter] = useState<string>('all');
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<Date | null>(null);

  // Mini Calendar Navigation Month State
  const [currentMonth, setCurrentMonth] = useState<Date>(new Date());

  const now = new Date();

  // Filter events
  const filteredEvents = useMemo(() => {
    return events.filter(evt => {
      if (selectedTagFilter !== 'all' && !evt.tagIds?.includes(selectedTagFilter)) return false;
      if (statusFilter !== 'all' && evt.status !== statusFilter) return false;
      if (selectedContactFilter !== 'all' && !evt.contactIds?.includes(selectedContactFilter)) return false;
      
      const evtDate = new Date(evt.startTime);

      if (selectedCalendarDate) {
        if (!isSameDay(evtDate, selectedCalendarDate)) return false;
      } else {
        if (timeHorizonFilter === 'today' && !isToday(evtDate)) return false;
        if (timeHorizonFilter === 'tomorrow' && !isTomorrow(evtDate)) return false;
        if (timeHorizonFilter === 'week' && !isThisWeek(evtDate, { weekStartsOn: 0 })) return false;
        if (timeHorizonFilter === 'upcoming' && (evtDate <= now || isToday(evtDate))) return false;
      }

      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesTitle = evt.title.toLowerCase().includes(query);
        const matchesDesc = evt.description?.toLowerCase().includes(query);
        const matchesLoc = evt.location?.toLowerCase().includes(query);
        const matchesAttendee = evt.contactIds?.some(cid => {
          const c = contacts.find(item => item.id === cid);
          return c?.name.toLowerCase().includes(query) || c?.email?.toLowerCase().includes(query);
        });
        if (!matchesTitle && !matchesDesc && !matchesLoc && !matchesAttendee) return false;
      }
      return true;
    }).sort((a, b) => {
      if (sortBy === 'time-asc') {
        return new Date(a.startTime).getTime() - new Date(b.startTime).getTime();
      }
      if (sortBy === 'time-desc') {
        return new Date(b.startTime).getTime() - new Date(a.startTime).getTime();
      }
      if (sortBy === 'title') {
        return a.title.localeCompare(b.title);
      }
      if (sortBy === 'status') {
        return a.status.localeCompare(b.status);
      }
      return 0;
    });
  }, [events, selectedTagFilter, statusFilter, timeHorizonFilter, selectedContactFilter, selectedCalendarDate, searchQuery, sortBy, contacts, now]);

  const [showPastUncompletedInAgenda, setShowPastUncompletedInAgenda] = useState<boolean>(() => {
    const stored = localStorage.getItem('chronos_show_past_uncompleted_agenda');
    return stored === 'true'; // Default is false: agenda stream starts at Today & future
  });

  const handleToggleShowPastUncompleted = () => {
    setShowPastUncompletedInAgenda(prev => {
      const next = !prev;
      localStorage.setItem('chronos_show_past_uncompleted_agenda', String(next));
      return next;
    });
  };

  // Count past active uncompleted events
  const pastUncompletedCount = useMemo(() => {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    return filteredEvents.filter(e => {
      const start = new Date(e.startTime);
      return start < todayStart && e.status !== 'completed';
    }).length;
  }, [filteredEvents]);

  // Group events by day for Outlook-style chronological agenda feed (Starts at Today & Future by default)
  const groupedAgendaByDay = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    const sorted = [...filteredEvents].sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
    
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    sorted.forEach(evt => {
      const evtDate = new Date(evt.startTime);
      const isPast = evtDate < todayStart;
      const isCompleted = evt.status === 'completed';

      // If a specific calendar date is selected on mini calendar, show that date
      if (selectedCalendarDate) {
        if (!isSameDay(evtDate, selectedCalendarDate)) return;
      } else {
        // Daily agenda stream rule: starts at Today & Future by default
        if (isPast) {
          if (isCompleted || !showPastUncompletedInAgenda) {
            return;
          }
        }
      }

      const dayKey = format(evtDate, 'yyyy-MM-dd');
      if (!map.has(dayKey)) {
        map.set(dayKey, []);
      }
      map.get(dayKey)!.push(evt);
    });

    return Array.from(map.entries()).map(([dayKey, dayEvts]) => ({
      dayKey,
      date: new Date(dayEvts[0].startTime),
      events: dayEvts
    }));
  }, [filteredEvents, selectedCalendarDate, showPastUncompletedInAgenda]);

  const hasTodayEvents = useMemo(() => {
    return filteredEvents.some(e => isToday(new Date(e.startTime)));
  }, [filteredEvents]);

  // Metrics
  const totalCount = events.length;
  const todayCount = events.filter(e => isToday(new Date(e.startTime))).length;
  const upcomingCount = events.filter(e => new Date(e.startTime) > now && e.status !== 'completed').length;
  const completedCount = events.filter(e => e.status === 'completed').length;

  // In-Progress Projects for Home page awareness & 2-day / near-deadline urgent due indicator
  const inProgressProjects = useMemo(() => {
    return projects
      .filter(p => !p.archived && p.status === 'active')
      .map(p => {
        const hasDeadline = p.hasDeadline !== false && Boolean(p.dueDate);
        const leadMins = p.nearDeadlineMinutes ?? (p.isFreeform && p.dueTime ? 30 : 0);
        const due = getProjectDueStatus(hasDeadline ? p.dueDate : undefined, p.dueTime, new Date(), leadMins);
        const metrics = computeProjectMetrics(p, workChunks, projectTasks);
        const isUrgent = due.isMissed || Boolean(due.isNearDeadline) || (hasDeadline && due.daysLeft <= 2);
        return { project: p, due, metrics, isUrgent };
      })
      .sort(
        (a, b) =>
          a.due.daysLeft - b.due.daysLeft ||
          (a.due.isMissed === b.due.isMissed ? 0 : a.due.isMissed ? -1 : 1) ||
          (a.project.dueDate || '9999-12-31').localeCompare(b.project.dueDate || '9999-12-31')
      );
  }, [projects, workChunks, projectTasks]);

  const urgentInProgressCount = useMemo(
    () => inProgressProjects.filter(item => item.isUrgent).length,
    [inProgressProjects]
  );

  const otherOpenProjectsCount = useMemo(
    () => projects.filter(p => !p.archived && (p.status === 'planning' || p.status === 'on_hold')).length,
    [projects]
  );

  const [showFocusSpotlight, setShowFocusSpotlight] = useState<boolean>(() => {
    const stored = localStorage.getItem('chronos_show_focus_spotlight');
    return stored === null ? true : stored === 'true';
  });

  const [includeBirthdaysInSpotlight, setIncludeBirthdaysInSpotlight] = useState<boolean>(() => {
    const stored = localStorage.getItem('chronos_spotlight_include_birthdays');
    return stored === null ? true : stored === 'true';
  });

  React.useEffect(() => {
    const handleSpotlightSettingsChanged = () => {
      const storedShow = localStorage.getItem('chronos_show_focus_spotlight');
      setShowFocusSpotlight(storedShow === null ? true : storedShow === 'true');

      const storedBday = localStorage.getItem('chronos_spotlight_include_birthdays');
      setIncludeBirthdaysInSpotlight(storedBday === null ? true : storedBday === 'true');
    };
    window.addEventListener('chronos_spotlight_settings_changed', handleSpotlightSettingsChanged);
    return () => window.removeEventListener('chronos_spotlight_settings_changed', handleSpotlightSettingsChanged);
  }, []);

  // Next Upcoming Event (Spotlight)
  const nextEvent = useMemo(() => {
    if (!showFocusSpotlight) return null;
    const upcoming = events
      .filter(e => {
        if (e.status === 'completed') return false;
        if (new Date(e.endTime) < now) return false;

        if (!includeBirthdaysInSpotlight) {
          const isBirthday =
            e.id.startsWith('evt-bday-') ||
            e.tagIds?.includes('tag-birthday') ||
            e.title.toLowerCase().includes('birthday');
          if (isBirthday) return false;
        }

        return true;
      })
      .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
    return upcoming[0] || null;
  }, [events, now, showFocusSpotlight, includeBirthdaysInSpotlight]);

  // Grouped mode lists
  const todayEvents: CalendarEvent[] = [];
  const tomorrowEvents: CalendarEvent[] = [];
  const thisWeekEvents: CalendarEvent[] = [];
  const upcomingEvents: CalendarEvent[] = [];

  filteredEvents.forEach(evt => {
    const evtDate = new Date(evt.startTime);
    if (isToday(evtDate)) {
      todayEvents.push(evt);
    } else if (isTomorrow(evtDate)) {
      tomorrowEvents.push(evt);
    } else if (isThisWeek(evtDate, { weekStartsOn: 0 })) {
      thisWeekEvents.push(evt);
    } else {
      upcomingEvents.push(evt);
    }
  });

  const upcomingTodayEvents: CalendarEvent[] = [];
  const pastTodayEvents: CalendarEvent[] = [];

  todayEvents.forEach(evt => {
    const end = new Date(evt.endTime);
    const isCompleted = evt.status === 'completed';
    if (isCompleted || end < now) {
      pastTodayEvents.push(evt);
    } else {
      upcomingTodayEvents.push(evt);
    }
  });

  upcomingTodayEvents.sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
  pastTodayEvents.sort((a, b) => new Date(b.endTime).getTime() - new Date(a.endTime).getTime());

  const handleResetFilters = () => {
    setSelectedTagFilter('all');
    setStatusFilter('all');
    setTimeHorizonFilter('all');
    setSelectedContactFilter('all');
    setSelectedCalendarDate(null);
    setSearchQuery('');
    setTodaySubFilter('all');
    setSortBy('time-asc');
  };

  const getDateLabel = (dateStr: string) => {
    const d = new Date(dateStr);
    if (isToday(d)) return { text: 'Today', color: 'text-emerald-400 bg-emerald-950/60 border-emerald-800/60' };
    if (isTomorrow(d)) return { text: 'Tomorrow', color: 'text-indigo-400 bg-indigo-950/60 border-indigo-800/60' };
    if (isThisWeek(d, { weekStartsOn: 0 })) return { text: format(d, 'EEE'), color: 'text-amber-400 bg-amber-950/60 border-amber-800/60' };
    return { text: format(d, 'MMM d'), color: 'text-slate-400 bg-slate-900 border-slate-800' };
  };

  // Mini Calendar Calculations
  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(monthStart);
  const calendarStartDate = startOfWeek(monthStart, { weekStartsOn: 0 });
  const calendarEndDate = endOfWeek(monthEnd, { weekStartsOn: 0 });
  const calendarDays = eachDayOfInterval({ start: calendarStartDate, end: calendarEndDate });

  const eventDatesMap = useMemo(() => {
    const map = new Map<string, CustomTag[]>();
    events.forEach(evt => {
      const key = format(new Date(evt.startTime), 'yyyy-MM-dd');
      const evtTags = tags.filter(t => evt.tagIds?.includes(t.id));
      map.set(key, evtTags);
    });
    return map;
  }, [events, tags]);

  const projectDueDatesMap = useMemo(() => {
    const map = new Map<string, { project: ProjectItem; isUrgent: boolean }[]>();
    projects
      .filter(p => !p.archived && p.status !== 'completed' && p.hasDeadline !== false && Boolean(p.dueDate))
      .forEach(p => {
        const leadMins = p.nearDeadlineMinutes ?? (p.isFreeform && p.dueTime ? 30 : 0);
        const due = getProjectDueStatus(p.dueDate, p.dueTime, new Date(), leadMins);
        const isUrgent = due.isMissed || Boolean(due.isNearDeadline) || due.daysLeft <= 2;
        const dueKey = p.dueDate!;
        const list = map.get(dueKey) || [];
        list.push({ project: p, isUrgent });
        map.set(dueKey, list);
      });
    return map;
  }, [projects]);

  // Card Renderer - Optimized for responsive grid layouts with no overlapping or clipped text
  const renderAppointmentCard = (evt: CalendarEvent) => {
    const evtTags = tags.filter(t => evt.tagIds?.includes(t.id));
    const isCompleted = evt.status === 'completed';
    const start = new Date(evt.startTime);
    const end = new Date(evt.endTime);
    const isCurrent = !isCompleted && start <= now && end >= now;
    const isPast = isCompleted || end < now;
    const dateLabel = getDateLabel(evt.startTime);

    const linkedContactsList = (evt.contactIds || [])
      .map(cid => contacts.find(c => c.id === cid))
      .filter(Boolean) as ContactItem[];

    const formattedTimeStr = formatInTimezone(evt.startTime, selectedTimezone);

    return (
      <div
        key={evt.id}
        onClick={() => onSelectEvent(evt)}
        className={`p-4 rounded-2xl border transition-all duration-200 cursor-pointer group shadow-xs hover:shadow-md flex flex-col justify-between gap-3 w-full min-w-0 ${
          isCurrent
            ? 'bg-slate-900 border-indigo-500/80 ring-1 ring-indigo-500/30 hover:border-indigo-400'
            : isCompleted
            ? 'bg-slate-900/40 border-slate-800/60 opacity-75 hover:opacity-100 hover:border-slate-700'
            : isPast
            ? 'bg-slate-900/60 border-slate-800/80 hover:border-slate-700'
            : 'bg-slate-900/90 border-slate-800/90 hover:border-indigo-500/50 hover:bg-slate-900'
        }`}
      >
        <div className="min-w-0 space-y-2.5">
          {/* Top Status & Actions Bar */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap min-w-0 flex-1">
              <span className={`text-[10px] font-mono uppercase font-bold px-2 py-0.5 rounded-full border whitespace-nowrap ${dateLabel.color}`}>
                {dateLabel.text}
              </span>

              {isCurrent ? (
                <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full font-semibold bg-indigo-950 text-indigo-300 border border-indigo-700/80 flex items-center gap-1 whitespace-nowrap">
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-pulse shrink-0" />
                  <span>Happening Now</span>
                </span>
              ) : (
                <span
                  className={`text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full font-semibold whitespace-nowrap ${
                    evt.status === 'in_progress'
                      ? 'bg-amber-950/80 text-amber-300 border border-amber-800/80'
                      : evt.status === 'completed'
                      ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-800/80'
                      : isPast
                      ? 'bg-slate-850 text-slate-400 border border-slate-700'
                      : 'bg-slate-800 text-slate-400 border border-slate-700'
                  }`}
                >
                  {evt.status === 'in_progress'
                    ? '⚡ In Progress'
                    : evt.status === 'completed'
                    ? '✓ Completed'
                    : isPast
                    ? 'Concluded'
                    : 'Scheduled'}
                </span>
              )}

              {evt.recurrence !== 'none' && (
                <span className="flex items-center gap-1 text-[10px] bg-indigo-950/80 text-indigo-300 border border-indigo-800/60 px-1.5 py-0.5 rounded font-mono whitespace-nowrap">
                  <Repeat className="w-2.5 h-2.5 shrink-0" />
                  <span>{evt.recurrence}</span>
                </span>
              )}
            </div>

            <button
              title={isCompleted ? 'Mark as Scheduled' : 'Mark Completed'}
              onClick={(e) => {
                e.stopPropagation();
                onUpdateEventStatus(evt.id, isCompleted ? 'scheduled' : 'completed');
              }}
              className={`p-1.5 rounded-lg border transition-all shrink-0 ${
                isCompleted
                  ? 'bg-emerald-950/80 text-emerald-400 border-emerald-800 hover:bg-emerald-900/60'
                  : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-white hover:bg-slate-700'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Title */}
          <h3
            className={`text-sm font-bold text-slate-100 group-hover:text-indigo-300 transition-colors line-clamp-2 leading-snug break-words ${
              isCompleted ? 'line-through text-slate-500' : ''
            }`}
          >
            {evt.title}
          </h3>

          {/* Date & Time display - Formatted cleanly without duplicating date */}
          <div className="space-y-1 text-xs text-slate-400">
            <div className="flex items-center gap-1.5 font-mono text-xs text-slate-300 min-w-0">
              <Clock className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
              <span className="font-semibold truncate">{formattedTimeStr}</span>
            </div>

            {evt.location && (
              <div className="flex items-center gap-1.5 text-slate-400 truncate pt-0.5">
                <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span className="truncate">{evt.location}</span>
              </div>
            )}
          </div>

          {/* Linked Attendees */}
          {linkedContactsList.length > 0 && (
            <div className="pt-2 border-t border-slate-800/60 flex items-center gap-1.5 flex-wrap">
              <span className="text-[10px] text-slate-500 font-mono uppercase flex items-center gap-1 shrink-0">
                <Users className="w-3 h-3 text-cyan-400 shrink-0" />
                <span>Attendees:</span>
              </span>
              <div className="flex items-center gap-1 flex-wrap min-w-0">
                {linkedContactsList.map(c => (
                  <span
                    key={c.id}
                    className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-slate-950 border border-slate-800 text-slate-300 min-w-0"
                    title={`${c.name} • ${c.role || c.company || c.category}`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: c.avatarColor || '#3B82F6' }}
                    />
                    <span className="truncate max-w-[110px]">{c.name}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Description Snippet */}
          {evt.description && (
            <div className="text-[11px] text-slate-300 bg-slate-950/60 p-2.5 rounded-xl border border-slate-800/60 max-h-20 overflow-y-auto space-y-1 leading-relaxed break-words">
              <SafeRichTextViewer html={evt.description} className="text-[11px]" />
            </div>
          )}
        </div>

        {/* Card Footer */}
        <div className="pt-2.5 border-t border-slate-800/80 flex items-center justify-between text-xs gap-2 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap min-w-0 flex-1">
            {evtTags.map(t => (
              <span
                key={t.id}
                className="text-[10px] px-2 py-0.5 rounded font-medium flex items-center gap-1 whitespace-nowrap"
                style={{ backgroundColor: `${t.color}15`, color: t.color, border: `1px solid ${t.color}35` }}
              >
                <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: t.color }} />
                <span>{t.name}</span>
                <Volume2 className="w-2.5 h-2.5 opacity-60 shrink-0" />
              </span>
            ))}
          </div>

          <div className="flex items-center gap-1 shrink-0 opacity-80 group-hover:opacity-100 transition-opacity">
            <button
              onClick={(e) => {
                e.stopPropagation();
                onSelectEvent(evt);
              }}
              className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-800 transition-colors text-[11px] flex items-center gap-1"
              title="Edit Appointment"
            >
              <Edit className="w-3 h-3 shrink-0" />
              <span className="hidden sm:inline">Edit</span>
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onDeleteEvent(evt.id);
              }}
              className="p-1 text-slate-500 hover:text-red-400 rounded hover:bg-red-950 transition-colors"
              title="Delete Appointment"
            >
              <Trash2 className="w-3 h-3 shrink-0" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  // Outlook / Google Calendar Style Agenda Feed Item Row (Matching Screenshot)
  const renderOutlookAgendaRow = (evt: CalendarEvent) => {
    const evtTags = tags.filter(t => evt.tagIds?.includes(t.id));
    const primaryColor = evtTags[0]?.color || '#3B82F6';
    const start = new Date(evt.startTime);
    const end = new Date(evt.endTime);
    const isCompleted = evt.status === 'completed';
    const isCurrent = !isCompleted && start <= now && end >= now;

    const linkedContactsList = (evt.contactIds || [])
      .map(cid => contacts.find(c => c.id === cid))
      .filter(Boolean) as ContactItem[];

    const subtitle = evt.location || (linkedContactsList.length > 0 ? linkedContactsList.map(c => c.name).join(', ') : evt.description ? evt.description.replace(/<[^>]*>?/gm, '').trim() : '');

    return (
      <div
        key={evt.id}
        onClick={() => onSelectEvent(evt)}
        className={`group px-3 py-2.5 rounded-xl transition-all cursor-pointer flex items-start gap-3 hover:bg-slate-800/80 border ${
          isCurrent
            ? 'bg-blue-950/40 border-blue-500/50 ring-1 ring-blue-500/20'
            : isCompleted
            ? 'bg-slate-900/30 border-slate-800/40 opacity-60 hover:opacity-100'
            : 'bg-slate-900/60 border-slate-800/60 hover:border-slate-700'
        }`}
      >
        {/* Left Time Label */}
        <div className="w-16 sm:w-20 shrink-0 text-right pt-0.5">
          <span className="font-mono text-[11px] sm:text-xs font-semibold text-slate-300 block leading-tight whitespace-nowrap">
            {evt.isAllDay ? 'All day' : formatShortTime(start)}
          </span>
        </div>

        {/* Vertical Accent Bar (Solid Pill) */}
        <div
          className="w-1.5 self-stretch rounded-full shrink-0 my-0.5"
          style={{ backgroundColor: primaryColor }}
        />

        {/* Title & Subtitle */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <h4 className={`text-xs font-bold text-white group-hover:text-blue-300 transition-colors truncate ${
              isCompleted ? 'line-through text-slate-500' : ''
            }`}>
              {evt.title}
            </h4>
            {isCurrent && (
              <span className="text-[9px] font-mono uppercase bg-blue-500/20 text-blue-300 px-1.5 py-0.2 rounded font-bold whitespace-nowrap">
                Happening Now
              </span>
            )}
          </div>

          {subtitle && (
            <p className="text-[11px] text-slate-400 truncate mt-0.5">
              {subtitle}
            </p>
          )}
        </div>
      </div>
    );
  };

  // Outlook Style Interactive Monthly Calendar Widget
  const renderOutlookMiniCalendar = () => {
    return (
      <div className="p-4 rounded-2xl bg-slate-900/95 border border-slate-800/90 shadow-md space-y-3">
        {/* Month Header Navigation */}
        <div className="flex items-center justify-between text-xs px-1">
          <button
            onClick={() => setCurrentMonth(prev => addMonths(prev, -1))}
            className="p-1.5 hover:text-white text-slate-400 rounded-lg hover:bg-slate-800 transition-colors"
            title="Previous Month"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-2">
            <span className="font-bold text-white text-sm font-sans tracking-tight">
              {format(currentMonth, 'MMMM yyyy')}
            </span>
            {selectedCalendarDate && (
              <button
                onClick={() => setSelectedCalendarDate(null)}
                className="text-[10px] font-mono text-blue-400 hover:underline"
              >
                Clear Date
              </button>
            )}
          </div>

          <button
            onClick={() => setCurrentMonth(prev => addMonths(prev, 1))}
            className="p-1.5 hover:text-white text-slate-400 rounded-lg hover:bg-slate-800 transition-colors"
            title="Next Month"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Weekday Abbreviations Row */}
        <div className="grid grid-cols-7 text-center text-[10px] font-bold text-slate-400 tracking-wider uppercase py-1.5 border-b border-slate-800/80">
          <span>SU</span><span>MO</span><span>TU</span><span>WE</span><span>TH</span><span>FR</span><span>SA</span>
        </div>

        {/* Day Grid matching Screenshot blue badge style */}
        <div className="grid grid-cols-7 gap-1 text-xs">
          {calendarDays.map((day, idx) => {
            const dateKey = format(day, 'yyyy-MM-dd');
            const dayTags = eventDatesMap.get(dateKey) || [];
            const dayProjects = projectDueDatesMap.get(dateKey) || [];
            const hasUrgentProject = dayProjects.some(item => item.isUrgent);
            const isCurMonth = isSameMonth(day, currentMonth);
            const isSelected = selectedCalendarDate && isSameDay(day, selectedCalendarDate);
            const isTodayDate = isToday(day);
            const dotColors = [
              ...dayProjects.map(item => (item.isUrgent ? '#F43F5E' : item.project.color || '#6366F1')),
              ...dayTags.map(t => t.color || '#3B82F6')
            ].slice(0, 3);

            return (
              <button
                key={idx}
                onClick={() => {
                  setSelectedCalendarDate(isSelected ? null : day);
                }}
                title={
                  dayProjects.length > 0
                    ? `Project Due: ${dayProjects.map(item => item.project.name).join(', ')}`
                    : undefined
                }
                className={`h-8 rounded-lg flex flex-col items-center justify-center relative transition-all font-sans cursor-pointer ${
                  !isCurMonth ? 'text-slate-600' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                } ${
                  isSelected
                    ? 'bg-blue-600 text-white font-bold shadow-md shadow-blue-600/30 ring-2 ring-blue-400/50'
                    : isTodayDate
                    ? 'bg-blue-600 text-white font-bold shadow-sm'
                    : hasUrgentProject && isCurMonth
                    ? 'ring-1 ring-rose-500/75 text-rose-200'
                    : ''
                }`}
              >
                <span className="text-[12px] leading-none font-medium">{format(day, 'd')}</span>
                {dotColors.length > 0 && !isTodayDate && !isSelected && (
                  <div className="flex items-center gap-0.5 mt-1">
                    {dotColors.map((dotColor, tidx) => (
                      <span
                        key={tidx}
                        className="w-1 h-1 rounded-full"
                        style={{ backgroundColor: dotColor }}
                      />
                    ))}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  // Compact Floating Calendar Popover for changing the selected date beside the close button
  const renderDatePickerPopover = () => {
    const shiftSelectedDay = (delta: number) => {
      const base = selectedCalendarDate || new Date();
      const next = delta > 0 ? addDays(base, delta) : subDays(base, Math.abs(delta));
      setSelectedCalendarDate(next);
      setCurrentMonth(startOfMonth(next));
    };

    return (
      <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-700/90 shadow-2xl w-72 space-y-2.5 z-50">
        <div className="flex items-center justify-between text-xs">
          <button
            type="button"
            onClick={() => setCurrentMonth(prev => subMonths(prev, 1))}
            className="p-1 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            title="Previous Month"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <span className="font-bold text-white text-xs tracking-tight">
            {format(currentMonth, 'MMMM yyyy')}
          </span>

          <button
            type="button"
            onClick={() => setCurrentMonth(prev => addMonths(prev, 1))}
            className="p-1 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            title="Next Month"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-7 text-center text-[10px] font-bold text-slate-500 uppercase py-1 border-b border-slate-800">
          <span>Su</span><span>Mo</span><span>Tu</span><span>We</span><span>Th</span><span>Fr</span><span>Sa</span>
        </div>

        <div className="grid grid-cols-7 gap-1 text-xs">
          {calendarDays.map((day, idx) => {
            const dateKey = format(day, 'yyyy-MM-dd');
            const dayTags = eventDatesMap.get(dateKey) || [];
            const dayProjects = projectDueDatesMap.get(dateKey) || [];
            const hasUrgentProject = dayProjects.some(item => item.isUrgent);
            const isCurMonth = isSameMonth(day, currentMonth);
            const isSelected = selectedCalendarDate && isSameDay(day, selectedCalendarDate);
            const isTodayDate = isToday(day);
            const dotColors = [
              ...dayProjects.map(item => (item.isUrgent ? '#F43F5E' : item.project.color || '#6366F1')),
              ...dayTags.map(t => t.color || '#3B82F6')
            ].slice(0, 3);

            return (
              <button
                key={`pop-${idx}`}
                type="button"
                onClick={() => {
                  setSelectedCalendarDate(day);
                  setCurrentMonth(startOfMonth(day));
                  setShowHeaderDatePicker(null);
                }}
                className={`h-7 rounded-lg flex flex-col items-center justify-center relative transition-colors font-sans cursor-pointer ${
                  !isCurMonth ? 'text-slate-600' : 'text-slate-200 hover:bg-slate-800 hover:text-white'
                } ${
                  isSelected
                    ? 'bg-blue-600 text-white font-bold ring-2 ring-blue-400/50'
                    : isTodayDate
                    ? 'bg-indigo-600/80 text-white font-bold'
                    : hasUrgentProject && isCurMonth
                    ? 'ring-1 ring-rose-500/75 text-rose-200'
                    : ''
                }`}
              >
                <span className="text-[11px] leading-none">{format(day, 'd')}</span>
                {dotColors.length > 0 && !isSelected && !isTodayDate && (
                  <div className="flex items-center gap-0.5 mt-0.5">
                    {dotColors.map((dotColor, tidx) => (
                      <span
                        key={tidx}
                        className="w-1 h-1 rounded-full"
                        style={{ backgroundColor: dotColor }}
                      />
                    ))}
                  </div>
                )}
              </button>
            );
          })}
        </div>

        <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => shiftSelectedDay(-1)}
              className="px-2 py-1 rounded bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 cursor-pointer"
            >
              Prev Day
            </button>
            <button
              type="button"
              onClick={() => shiftSelectedDay(1)}
              className="px-2 py-1 rounded bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 cursor-pointer"
            >
              Next Day
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              const today = new Date();
              setSelectedCalendarDate(today);
              setCurrentMonth(startOfMonth(today));
              setShowHeaderDatePicker(null);
            }}
            className="px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white font-semibold cursor-pointer"
          >
            Today
          </button>
        </div>
      </div>
    );
  };

  // Render Table View
  const renderTableView = () => {
    return (
      <div className="bg-slate-900/90 border border-slate-800/80 rounded-2xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto scrollbar-none">
          <table className="w-full text-left text-xs text-slate-300 min-w-[700px]">
            <thead className="bg-slate-950/80 text-[11px] uppercase font-mono tracking-wider text-slate-400 border-b border-slate-800">
              <tr>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Appointment & Agenda</th>
                <th className="py-3 px-4">Date & Time</th>
                <th className="py-3 px-4">Attendees</th>
                <th className="py-3 px-4">Location</th>
                <th className="py-3 px-4">Tags</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-sans">
              {filteredEvents.map(evt => {
                const isCompleted = evt.status === 'completed';
                const start = new Date(evt.startTime);
                const end = new Date(evt.endTime);
                const isCurrent = !isCompleted && start <= now && end >= now;
                const evtTags = tags.filter(t => evt.tagIds?.includes(t.id));
                const linkedContactsList = (evt.contactIds || [])
                  .map(cid => contacts.find(c => c.id === cid))
                  .filter(Boolean) as ContactItem[];

                return (
                  <tr
                    key={evt.id}
                    onClick={() => onSelectEvent(evt)}
                    className="hover:bg-slate-850/60 transition-colors cursor-pointer group"
                  >
                    <td className="py-3 px-4 whitespace-nowrap">
                      {isCurrent ? (
                        <span className="text-[10px] font-mono uppercase font-bold px-2 py-0.5 rounded-full bg-indigo-950 text-indigo-300 border border-indigo-700/80 flex items-center gap-1 w-fit">
                          <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-pulse" />
                          <span>Now</span>
                        </span>
                      ) : (
                        <span className={`text-[10px] font-mono uppercase font-bold px-2 py-0.5 rounded-full w-fit ${
                          evt.status === 'completed'
                            ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-800/80'
                            : evt.status === 'in_progress'
                            ? 'bg-amber-950/80 text-amber-300 border border-amber-800/80'
                            : 'bg-slate-800 text-slate-400 border border-slate-700'
                        }`}>
                          {evt.status}
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-4 max-w-xs">
                      <div className="font-bold text-white group-hover:text-indigo-400 transition-colors truncate">
                        {evt.title}
                      </div>
                      {evt.description && (
                        <p className="text-[11px] text-slate-400 line-clamp-1 mt-0.5">
                          {evt.description.replace(/<[^>]*>?/gm, '')}
                        </p>
                      )}
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-1.5 text-slate-200 font-mono text-[11px]">
                        <Clock className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                        <span>{formatInTimezone(evt.startTime, selectedTimezone)}</span>
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                        {format(start, 'EEE, MMM d, yyyy')}
                      </div>
                    </td>

                    <td className="py-3 px-4 max-w-[160px]">
                      {linkedContactsList.length > 0 ? (
                        <div className="flex items-center gap-1 flex-wrap">
                          {linkedContactsList.slice(0, 2).map(c => (
                            <span
                              key={c.id}
                              className="text-[10px] px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-slate-300 truncate max-w-[90px]"
                            >
                              {c.name}
                            </span>
                          ))}
                          {linkedContactsList.length > 2 && (
                            <span className="text-[10px] text-slate-500 font-mono">
                              +{linkedContactsList.length - 2}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-600 text-[11px]">—</span>
                      )}
                    </td>

                    <td className="py-3 px-4 max-w-[140px] truncate text-slate-300">
                      {evt.location || <span className="text-slate-600">—</span>}
                    </td>

                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1 flex-wrap">
                        {evtTags.map(t => (
                          <span
                            key={t.id}
                            className="text-[10px] px-1.5 py-0.5 rounded font-medium whitespace-nowrap"
                            style={{ backgroundColor: `${t.color}20`, color: t.color }}
                          >
                            {t.name}
                          </span>
                        ))}
                      </div>
                    </td>

                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          title={isCompleted ? 'Mark as Scheduled' : 'Mark Completed'}
                          onClick={(e) => {
                            e.stopPropagation();
                            onUpdateEventStatus(evt.id, isCompleted ? 'scheduled' : 'completed');
                          }}
                          className={`p-1.5 rounded-lg border transition-all ${
                            isCompleted
                              ? 'bg-emerald-950 text-emerald-400 border-emerald-800'
                              : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-white'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteEvent(evt.id);
                          }}
                          className="p-1.5 text-slate-500 hover:text-red-400 rounded hover:bg-red-950/60 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  // Render Split Calendar & Agenda View Mode (Pure Calendar & Agenda Stream)
  const renderSplitAgendaView = () => {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Side: Monthly Interactive Calendar */}
        <div className="lg:col-span-5 space-y-4">
          {renderOutlookMiniCalendar()}
        </div>

        {/* Right Side: Chronological Daily Agenda Feed Stream */}
        <div className="lg:col-span-7 space-y-4">
          <div className="p-4 sm:p-5 rounded-2xl bg-slate-900/95 border border-slate-800/90 shadow-sm space-y-4 max-h-[750px] overflow-y-auto pr-1 scrollbar-none">
            
            {/* Agenda Stream Header Bar */}
            <div className="flex items-center justify-between pb-2 border-b border-slate-800 text-xs flex-wrap gap-2">
              <div className="flex items-center gap-2 relative" ref={agendaDatePickerRef}>
                <span className="font-bold text-white font-mono flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-blue-400" />
                  <span>Daily Agenda Stream</span>
                </span>
                <div className="inline-flex items-center rounded-full bg-blue-950 border border-blue-800 text-blue-300 font-mono text-[10px]">
                  {selectedCalendarDate && (
                    <button
                      type="button"
                      onClick={() => {
                        const prev = subDays(selectedCalendarDate, 1);
                        setSelectedCalendarDate(prev);
                        setCurrentMonth(startOfMonth(prev));
                      }}
                      title="Previous day"
                      className="pl-2 pr-1 py-0.5 hover:text-white cursor-pointer"
                    >
                      <ChevronLeft className="w-3 h-3" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedCalendarDate) {
                        setCurrentMonth(startOfMonth(selectedCalendarDate));
                      }
                      setShowHeaderDatePicker(prev => (prev === 'agenda' ? null : 'agenda'));
                    }}
                    title="Click to pick a date from calendar"
                    className="px-2 py-0.5 hover:text-white flex items-center gap-1 cursor-pointer"
                  >
                    <span>{selectedCalendarDate ? format(selectedCalendarDate, 'MMM d') : 'Starts Today'}</span>
                    <ChevronDown className="w-2.5 h-2.5 opacity-80" />
                  </button>
                  {selectedCalendarDate && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          const next = addDays(selectedCalendarDate, 1);
                          setSelectedCalendarDate(next);
                          setCurrentMonth(startOfMonth(next));
                        }}
                        title="Next day"
                        className="px-1 py-0.5 hover:text-white cursor-pointer"
                      >
                        <ChevronRight className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCalendarDate(null);
                          setShowHeaderDatePicker(null);
                        }}
                        title="Clear selected date"
                        className="pr-2 pl-0.5 py-0.5 hover:text-white cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </>
                  )}
                </div>

                {showHeaderDatePicker === 'agenda' && (
                  <div className="absolute left-0 top-full mt-2 z-50">
                    {renderDatePickerPopover()}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                {pastUncompletedCount > 0 && (
                  <button
                    onClick={handleToggleShowPastUncompleted}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all flex items-center gap-1.5 ${
                      showPastUncompletedInAgenda
                        ? 'bg-amber-950/90 text-amber-300 border-amber-700 shadow-sm ring-1 ring-amber-500/30'
                        : 'bg-slate-800/90 text-slate-300 border-slate-700 hover:text-white hover:bg-slate-700'
                    }`}
                    title={showPastUncompletedInAgenda ? 'Hide past uncompleted appointments' : 'Show past uncompleted/overdue appointments'}
                  >
                    <AlertCircle className={`w-3.5 h-3.5 ${showPastUncompletedInAgenda ? 'text-amber-400' : 'text-amber-400/90'}`} />
                    <span>{showPastUncompletedInAgenda ? 'Hide Past Active' : `Show Past Active (${pastUncompletedCount})`}</span>
                  </button>
                )}

                <span className="text-[11px] text-slate-400 font-mono">
                  {groupedAgendaByDay.reduce((acc, curr) => acc + curr.events.length, 0)} items
                </span>
              </div>
            </div>

            {/* Clear Today Indicator when no appointments scheduled for today */}
            {!selectedCalendarDate && !hasTodayEvents && (
              <div className="space-y-2">
                <div className="sticky top-0 bg-slate-900/95 backdrop-blur-md py-1.5 px-2.5 rounded-xl text-xs font-bold text-emerald-400 border border-emerald-900/60 flex items-center justify-between z-10 shadow-xs">
                  <span className="flex items-center gap-2 font-mono">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    <span>Today</span>
                  </span>
                  <span className="text-[10px] text-slate-400 font-mono font-normal">
                    {format(now, 'EEEE, MMM d, yyyy')}
                  </span>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800/80 flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2.5">
                    <div className="p-1.5 rounded-lg bg-emerald-950 text-emerald-400 border border-emerald-800/60 shrink-0">
                      <CheckCircle2 className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="font-semibold text-slate-200 block">No appointments scheduled for today</span>
                      <span className="text-[11px] text-slate-400">Your agenda is clear for today.</span>
                    </div>
                  </div>
                  <button
                    onClick={onOpenNewEvent}
                    className="px-2.5 py-1 text-[11px] font-semibold bg-indigo-600/30 hover:bg-indigo-600/50 text-indigo-200 border border-indigo-500/50 rounded-lg transition-colors shrink-0 flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Book Appointment</span>
                  </button>
                </div>
              </div>
            )}

            {/* Selected Date Project Due Dates */}
            {selectedCalendarDate && (() => {
              const selKey = format(selectedCalendarDate, 'yyyy-MM-dd');
              const selProjects = projectDueDatesMap.get(selKey) || [];
              if (selProjects.length === 0) return null;
              return (
                <div className="space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-300 font-mono">
                    Project Deadlines ({selProjects.length})
                  </div>
                  {selProjects.map(({ project, isUrgent }) => (
                    <button
                      key={`sel-proj-${project.id}`}
                      type="button"
                      onClick={() => onOpenProject?.(project.id)}
                      className={`w-full text-left px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                        isUrgent
                          ? 'bg-rose-950/40 hover:bg-rose-950/70 border-rose-500/70 text-rose-100'
                          : 'bg-indigo-950/35 hover:bg-indigo-950/60 border-indigo-700/60 text-indigo-100'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {isUrgent ? (
                          <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                        ) : (
                          <FolderKanban className="w-3.5 h-3.5 shrink-0" style={{ color: project.color }} />
                        )}
                        <span className="font-semibold truncate">Due: {project.name}</span>
                      </div>
                      <span className="text-[11px] font-mono tabular-nums opacity-85 shrink-0">
                        {project.dueTime || 'Due date'}
                      </span>
                    </button>
                  ))}
                </div>
              );
            })()}

            {groupedAgendaByDay.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500 space-y-2">
                <p>No appointments for the selected date or active filters.</p>
                {selectedCalendarDate && (
                  <button
                    onClick={() => setSelectedCalendarDate(null)}
                    className="text-xs text-blue-400 hover:underline font-mono"
                  >
                    Clear selected date
                  </button>
                )}
              </div>
            ) : (
              groupedAgendaByDay.map(({ dayKey, date, events: dayEvts }) => {
                const isPastDate = date < todayStart;

                return (
                  <div key={dayKey} className="space-y-2">
                    <div className={`sticky top-0 backdrop-blur-md py-1.5 px-2.5 rounded-xl text-xs font-bold border flex items-center justify-between z-10 shadow-xs ${
                      isPastDate
                        ? 'bg-amber-950/90 text-amber-200 border-amber-800/90'
                        : 'bg-slate-900/95 text-slate-200 border-slate-800/80'
                    }`}>
                      <span className="flex items-center gap-2">
                        <span className={`w-1.5 h-1.5 rounded-full ${isPastDate ? 'bg-amber-400 animate-pulse' : 'bg-blue-400'}`} />
                        <span>
                          {isPastDate
                            ? `Past Active / Overdue (${format(date, 'MMM d')})`
                            : isToday(date)
                            ? 'Today'
                            : isTomorrow(date)
                            ? 'Tomorrow'
                            : format(date, 'EEEE')}
                        </span>
                      </span>
                      <span className="text-[10px] opacity-80 font-mono font-normal">
                        {format(date, 'EEEE, MMM d, yyyy')}
                      </span>
                    </div>

                    <div className="space-y-1.5 pt-0.5">
                      {dayEvts.map(renderOutlookAgendaRow)}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100 overflow-y-auto">
      
      {/* Top Header & Header Action Bar */}
      <div className="bg-slate-900/60 border-b border-slate-800/80 px-4 sm:px-6 lg:px-8 py-4 sm:py-5 shrink-0">
        <div className="w-full flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-400 font-mono">
              Meeting & Agenda Coordination
            </div>
            <h1 className="text-lg sm:text-xl md:text-2xl font-bold tracking-tight text-white flex items-center gap-2.5 flex-wrap">
              <span>Appointments & Scheduled Meetings</span>
              <span className="text-xs font-mono font-medium text-slate-400 bg-slate-900 border border-slate-800 px-2.5 py-0.5 rounded-full">
                {totalCount} total
              </span>
            </h1>
            <p className="text-xs text-slate-400 max-w-2xl">
              Local-first calendar management with custom tag audio chimes, meeting agendas, and multi-timezone synchronization.
            </p>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0 flex-wrap">
            <button
              onClick={handleToggleSidebars}
              title={showSidebars ? 'Collapse Left & Right Auxiliary Panels' : 'Expand Left & Right Auxiliary Panels'}
              className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl border transition-colors ${
                showSidebars
                  ? 'bg-indigo-950/80 text-indigo-300 border-indigo-700/80 hover:bg-indigo-900/80'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-400" />
              <span className="hidden xs:inline">{showSidebars ? 'Sidebars Active' : 'Expand Panels'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const target = events.find(e => e.status !== 'completed') || events[0];
                if (target) {
                  window.dispatchEvent(new CustomEvent('chronos_trigger_test_notification', { detail: { event: target } }));
                }
              }}
              title="Test notification alert with Done and Snooze actions"
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-xl text-slate-300 transition-colors whitespace-nowrap"
            >
              <Bell className="w-3.5 h-3.5 text-indigo-400" />
              <span className="hidden sm:inline">Test Alert</span>
            </button>

            <button
              onClick={onOpenTagManager}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-xl text-slate-200 transition-colors whitespace-nowrap"
            >
              <Tag className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden sm:inline">Audio Rules</span>
            </button>

            <button
              onClick={onOpenNewEvent}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl transition-all shadow-sm shadow-indigo-600/30 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Book Appointment</span>
            </button>
          </div>
        </div>

        {/* Tabular KPI Strip - Responsive Mobile-friendly padding */}
        <div className="w-full mt-4 sm:mt-5 grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 pt-3 sm:pt-4 border-t border-slate-800/60 text-xs">
          <div className="flex items-center justify-between p-2.5 sm:p-3 rounded-xl bg-slate-950/60 border border-slate-800/60">
            <span className="text-slate-400 text-[11px] sm:text-xs">Total Bookings</span>
            <span className="text-sm sm:text-base font-bold font-mono tabular-nums text-white">{totalCount}</span>
          </div>

          <div className="flex items-center justify-between p-2.5 sm:p-3 rounded-xl bg-slate-950/60 border border-slate-800/60">
            <span className="text-slate-400 text-[11px] sm:text-xs">Today</span>
            <span className="text-sm sm:text-base font-bold font-mono tabular-nums text-indigo-400">{todayCount}</span>
          </div>

          <div className="flex items-center justify-between p-2.5 sm:p-3 rounded-xl bg-slate-950/60 border border-slate-800/60">
            <span className="text-slate-400 text-[11px] sm:text-xs">Upcoming</span>
            <span className="text-sm sm:text-base font-bold font-mono tabular-nums text-amber-400">{upcomingCount}</span>
          </div>

          <div className="flex items-center justify-between p-2.5 sm:p-3 rounded-xl bg-slate-950/60 border border-slate-800/60">
            <span className="text-slate-400 text-[11px] sm:text-xs">Completed</span>
            <span className="text-sm sm:text-base font-bold font-mono tabular-nums text-emerald-400">{completedCount}</span>
          </div>
        </div>
      </div>

      {/* Filter, Search & Layout Control Bar */}
      <div className="bg-slate-900/60 border-b border-slate-800/80 px-4 sm:px-6 lg:px-8 py-3 sticky top-0 z-20 backdrop-blur-md space-y-2.5">
        <div className="w-full flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          
          <div className="relative flex-1 w-full lg:max-w-lg">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Search appointments, agendas, locations, attendees..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-8 py-1.5 text-xs bg-slate-900 border border-slate-800 rounded-xl text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 text-xs"
              >
                ✕
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 overflow-x-auto scrollbar-none pb-0.5 max-w-full justify-start lg:justify-end">
            {/* View Dropdown Selector */}
            <div className="relative shrink-0 flex items-center">
              <span className="text-slate-400 text-[11px] font-medium mr-1.5 hidden sm:inline whitespace-nowrap">View:</span>
              <div className="relative flex items-center">
                <select
                  value={layoutMode}
                  onChange={(e) => handleSetLayoutMode(e.target.value as AppointmentsLayoutMode)}
                  className="appearance-none pl-8 pr-8 py-1.5 text-xs font-semibold rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-200 hover:bg-slate-850 transition-all focus:outline-none focus:border-indigo-500 shadow-sm cursor-pointer"
                  title="Change Layout View"
                >
                  <option value="split_agenda" className="bg-slate-900 text-slate-200 font-sans py-1">
                    Calendar & Agenda
                  </option>
                  <option value="grid" className="bg-slate-900 text-slate-200 font-sans py-1">
                    Grid Cards
                  </option>
                  <option value="grouped" className="bg-slate-900 text-slate-200 font-sans py-1">
                    Grouped Schedule
                  </option>
                  <option value="table" className="bg-slate-900 text-slate-200 font-sans py-1">
                    Compact Table
                  </option>
                </select>
                
                <div className="absolute left-2.5 pointer-events-none">
                  {layoutMode === 'split_agenda' && <CalendarDays className="w-3.5 h-3.5 text-blue-400" />}
                  {layoutMode === 'grid' && <LayoutGrid className="w-3.5 h-3.5 text-indigo-400" />}
                  {layoutMode === 'grouped' && <List className="w-3.5 h-3.5 text-emerald-400" />}
                  {layoutMode === 'table' && <TableIcon className="w-3.5 h-3.5 text-amber-400" />}
                </div>

                <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 pointer-events-none" />
              </div>
            </div>

            <select
              value={timeHorizonFilter}
              onChange={(e) => {
                setTimeHorizonFilter(e.target.value as any);
                setSelectedCalendarDate(null);
              }}
              className="px-2.5 py-1.5 text-xs bg-slate-900 border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-indigo-500 cursor-pointer shrink-0"
            >
              <option value="all">All Dates</option>
              <option value="today">Today ({todayCount})</option>
              <option value="tomorrow">Tomorrow</option>
              <option value="week">This Week</option>
              <option value="upcoming">Upcoming</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-slate-900 border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-indigo-500 cursor-pointer shrink-0"
            >
              <option value="all">All Status</option>
              <option value="scheduled">Scheduled</option>
              <option value="in_progress">In Progress</option>
              <option value="completed">Completed</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="px-2.5 py-1.5 text-xs bg-slate-900 border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-indigo-500 cursor-pointer shrink-0"
            >
              <option value="time-asc">Time (Earliest)</option>
              <option value="time-desc">Time (Latest)</option>
              <option value="title">Title (A-Z)</option>
              <option value="status">Status</option>
            </select>

            {(selectedTagFilter !== 'all' || statusFilter !== 'all' || timeHorizonFilter !== 'all' || selectedContactFilter !== 'all' || selectedCalendarDate !== null || searchQuery || sortBy !== 'time-asc') && (
              <button
                onClick={handleResetFilters}
                className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-white transition-colors shrink-0 flex items-center gap-1 text-xs px-2"
                title="Reset active filters"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Reset</span>
              </button>
            )}
          </div>
        </div>

        {selectedCalendarDate && (
          <div className="flex items-center gap-2 pt-1 relative" ref={headerDatePickerRef}>
            <div className="inline-flex items-center text-xs text-blue-300 font-mono bg-blue-950/80 rounded-full border border-blue-800/80">
              <button
                type="button"
                onClick={() => {
                  const prev = subDays(selectedCalendarDate, 1);
                  setSelectedCalendarDate(prev);
                  setCurrentMonth(startOfMonth(prev));
                }}
                title="Previous day"
                className="pl-2.5 pr-1 py-1 hover:text-white text-blue-300 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setCurrentMonth(startOfMonth(selectedCalendarDate));
                  setShowHeaderDatePicker(prev => (prev === 'header' ? null : 'header'));
                }}
                title="Click to open calendar and change date"
                className="px-1.5 py-1 hover:text-white flex items-center gap-1.5 cursor-pointer"
              >
                <CalendarIcon className="w-3 h-3 text-blue-400 shrink-0" />
                <span>Showing: {format(selectedCalendarDate, 'EEEE, MMMM d, yyyy')}</span>
                <ChevronDown className="w-3 h-3 text-blue-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => {
                  const next = addDays(selectedCalendarDate, 1);
                  setSelectedCalendarDate(next);
                  setCurrentMonth(startOfMonth(next));
                }}
                title="Next day"
                className="px-1 py-1 hover:text-white text-blue-300 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedCalendarDate(null);
                  setShowHeaderDatePicker(null);
                }}
                title="Clear selected date"
                className="pl-1 pr-2.5 py-1 hover:text-white text-blue-300 border-l border-blue-800/70 ml-0.5 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>

            {showHeaderDatePicker === 'header' && (
              <div className="absolute left-0 top-full mt-2 z-50">
                {renderDatePickerPopover()}
              </div>
            )}
          </div>
        )}

        {/* Tag Filter Chips Bar */}
        <div className="w-full flex items-center gap-1.5 overflow-x-auto scrollbar-none pt-0.5 pb-0.5">
          <span className="text-[11px] font-mono uppercase text-slate-500 shrink-0 mr-1 flex items-center gap-1">
            <Tag className="w-3 h-3 text-slate-500" />
            <span>Tags:</span>
          </span>
          <button
            onClick={() => setSelectedTagFilter('all')}
            className={`px-3 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              selectedTagFilter === 'all'
                ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/30'
                : 'bg-slate-900/90 text-slate-400 hover:text-slate-200 border border-slate-800'
            }`}
          >
            All Tags
          </button>
          {tags.map(t => (
            <button
              key={t.id}
              onClick={() => setSelectedTagFilter(t.id)}
              className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                selectedTagFilter === t.id
                  ? 'bg-slate-800 text-white border border-indigo-500 shadow-sm ring-1 ring-indigo-500/30'
                  : 'bg-slate-900/90 text-slate-400 border border-slate-800 hover:text-slate-200'
              }`}
            >
              <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: t.color }} />
              <span>{t.name}</span>
            </button>
          ))}
        </div>
      </div>

      {/* ============================================================ */}
      {/* MAIN FLUID 3-COLUMN DASHBOARD AREA                           */}
      {/* ============================================================ */}
      <div className="w-full px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 lg:pt-8 pb-6 flex gap-6 items-start">
        
        {/* ------------------------------------------------------------ */}
        {/* LEFT AUXILIARY SIDEBAR PANEL (Only rendered on 2XL+ screens) */}
        {/* ------------------------------------------------------------ */}
        {showSidebars && layoutMode !== 'split_agenda' && (
          <aside className="hidden 2xl:flex flex-col w-72 2xl:w-80 shrink-0 space-y-5 sticky top-24">
            
            {/* 1. Monthly Calendar */}
            {renderOutlookMiniCalendar()}

            {/* 2. Chronological Agenda Stream Matching Screenshot */}
            <div className="p-4 rounded-2xl bg-slate-900/95 border border-slate-800/90 shadow-xs space-y-3 max-h-96 overflow-y-auto pr-1 scrollbar-none">
              <div className="flex items-center justify-between text-xs pb-1 border-b border-slate-800">
                <span className="font-bold text-white font-mono flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-blue-400" />
                  <span>Agenda Stream</span>
                </span>
                <span className="text-[10px] text-slate-400 font-mono">
                  {filteredEvents.length}
                </span>
              </div>

              {groupedAgendaByDay.length === 0 ? (
                <div className="py-4 text-center text-xs text-slate-500">
                  No agenda items.
                </div>
              ) : (
                groupedAgendaByDay.map(({ dayKey, date, events: dayEvts }) => (
                  <div key={dayKey} className="space-y-1.5">
                    <div className="text-[10px] font-bold text-slate-300 font-mono pt-1">
                      {isToday(date) ? 'Today' : isTomorrow(date) ? 'Tomorrow' : format(date, 'EEEE')}
                    </div>
                    {dayEvts.map(renderOutlookAgendaRow)}
                  </div>
                ))
              )}
            </div>

            {/* 3. Attendees / Contacts Quick Filter */}
            {contacts.length > 0 && (
              <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800/90 shadow-xs space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-white font-mono flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Filter by Attendee</span>
                  </span>
                  {selectedContactFilter !== 'all' && (
                    <button
                      onClick={() => setSelectedContactFilter('all')}
                      className="text-[10px] text-slate-400 hover:text-white"
                    >
                      Reset
                    </button>
                  )}
                </div>

                <div className="space-y-1 max-h-36 overflow-y-auto pr-1">
                  <button
                    onClick={() => setSelectedContactFilter('all')}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center justify-between transition-colors ${
                      selectedContactFilter === 'all'
                        ? 'bg-indigo-600/20 text-indigo-300 border border-indigo-800/60'
                        : 'text-slate-400 hover:bg-slate-850 hover:text-slate-200'
                    }`}
                  >
                    <span>All Attendees</span>
                    <span className="font-mono text-[10px] text-slate-500">{contacts.length}</span>
                  </button>

                  {contacts.map(c => {
                    const count = events.filter(e => e.contactIds?.includes(c.id)).length;
                    if (count === 0) return null;
                    const isSel = selectedContactFilter === c.id;

                    return (
                      <button
                        key={c.id}
                        onClick={() => setSelectedContactFilter(isSel ? 'all' : c.id)}
                        className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between transition-colors ${
                          isSel
                            ? 'bg-indigo-600 text-white font-medium shadow-xs'
                            : 'text-slate-300 hover:bg-slate-850'
                        }`}
                      >
                        <div className="flex items-center gap-2 truncate">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: c.avatarColor || '#3B82F6' }}
                          />
                          <span className="truncate">{c.name}</span>
                        </div>
                        <span className="font-mono text-[10px] opacity-75">{count}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

          </aside>
        )}

        {/* ------------------------------------------------------------ */}
        {/* CENTER STREAM                                                */}
        {/* ------------------------------------------------------------ */}
        <div className="flex-1 min-w-0 space-y-6">
          
          {filteredEvents.length === 0 ? (
            <div className="py-16 px-6 text-center border border-slate-800 rounded-2xl bg-slate-900/30 max-w-xl mx-auto space-y-4 my-8">
              <div className="w-12 h-12 rounded-xl bg-slate-800/80 border border-slate-700/60 flex items-center justify-center text-slate-400 mx-auto">
                <CalendarIcon className="w-6 h-6 text-indigo-400" />
              </div>

              <div>
                <h3 className="text-base font-semibold text-white">
                  {events.length === 0 ? 'No Appointments Scheduled' : 'No Matching Appointments'}
                </h3>
                <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                  {events.length === 0
                    ? 'Your schedule is clear. Book your first appointment or use Quick Capture.'
                    : 'No appointments match your current filter and search criteria.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                {events.length > 0 && (selectedTagFilter !== 'all' || statusFilter !== 'all' || searchQuery || timeHorizonFilter !== 'all' || selectedCalendarDate) ? (
                  <button
                    onClick={handleResetFilters}
                    className="px-4 py-2 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-white rounded-lg transition-colors inline-flex items-center gap-1.5 border border-slate-700"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Clear All Filters</span>
                  </button>
                ) : null}

                <button
                  onClick={onOpenNewEvent}
                  className="px-4 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition-all shadow-sm shadow-indigo-600/30 inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Book First Appointment</span>
                </button>
              </div>
            </div>
          ) : layoutMode === 'split_agenda' ? (
            /* ============================================================ */
            /* 1. CALENDAR & AGENDA SPLIT VIEW                             */
            /* ============================================================ */
            renderSplitAgendaView()
          ) : layoutMode === 'grid' ? (
            /* ============================================================ */
            /* 2. FLUID MULTI-COLUMN GRID (Mobile Responsive Breakpoints)    */
            /* ============================================================ */
            <div className="space-y-6">
              {/* Spotlight Hero Card on Grid View */}
              {nextEvent && (
                <div className="p-5 sm:p-6 rounded-2xl bg-gradient-to-b from-indigo-950/90 to-slate-900 border border-indigo-500/50 shadow-lg space-y-4">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <span className="text-xs font-mono uppercase font-bold tracking-wider px-2.5 py-1 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 flex items-center gap-1.5">
                      <Zap className="w-4 h-4 text-amber-400 fill-amber-400" />
                      <span>Next Focus Appointment</span>
                    </span>
                    <span className="text-xs text-indigo-300 font-mono">
                      {formatInTimezone(nextEvent.startTime, selectedTimezone)}
                    </span>
                  </div>

                  <div>
                    <h3
                      className="text-base sm:text-lg font-bold text-white hover:text-indigo-200 cursor-pointer"
                      onClick={() => onSelectEvent(nextEvent)}
                    >
                      {nextEvent.title}
                    </h3>
                    {nextEvent.location && (
                      <p className="text-xs text-slate-300 flex items-center gap-1.5 mt-1.5">
                        <MapPin className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                        <span>{nextEvent.location}</span>
                      </p>
                    )}
                  </div>

                  {nextEvent.description && (
                    <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 text-xs text-slate-300 max-h-24 overflow-y-auto">
                      <SafeRichTextViewer html={nextEvent.description} />
                    </div>
                  )}

                  <div className="pt-2 flex items-center gap-3 flex-wrap">
                    <button
                      onClick={() => onSelectEvent(nextEvent)}
                      className="px-4 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl transition-colors shadow-sm"
                    >
                      Open Appointment Details
                    </button>
                    <button
                      onClick={() => onUpdateEventStatus(nextEvent.id, 'completed')}
                      className="px-4 py-2 text-xs font-semibold bg-emerald-600/20 text-emerald-300 border border-emerald-800/80 hover:bg-emerald-600/30 rounded-xl transition-colors"
                    >
                      Mark Completed ✓
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs text-slate-400 pb-1 border-b border-slate-800/80">
                  <div className="flex items-center gap-2">
                    <LayoutGrid className="w-4 h-4 text-indigo-400" />
                    <span className="font-bold text-slate-200">Appointments Grid</span>
                    <span>({filteredEvents.length} items)</span>
                  </div>
                  <span className="text-[11px] text-slate-500 hidden sm:inline">
                    Sorted by {sortBy === 'time-asc' ? 'Earliest first' : sortBy === 'time-desc' ? 'Latest first' : sortBy}
                  </span>
                </div>

                {/* Responsive Grid Breakpoints that guarantee cards never squish vertically */}
                <div className={`grid gap-4 ${
                  showSidebars 
                    ? 'grid-cols-1 md:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-3 3xl:grid-cols-4' 
                    : 'grid-cols-1 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5'
                }`}>
                  {filteredEvents.map(renderAppointmentCard)}
                </div>
              </div>
            </div>
          ) : layoutMode === 'table' ? (
            /* ============================================================ */
            /* 3. TABLE VIEW                                                */
            /* ============================================================ */
            renderTableView()
          ) : (
            /* ============================================================ */
            /* 4. GROUPED SCHEDULE VIEW                                     */
            /* ============================================================ */
            <div className="space-y-8">
              {todayEvents.length > 0 && (
                <section className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800/80">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold uppercase tracking-wider text-emerald-400 font-mono">
                        Today's Schedule
                      </span>
                      <span className="text-xs text-slate-500 font-mono tabular-nums">
                        ({todayEvents.length})
                      </span>
                      <span className="text-slate-600 hidden sm:inline">·</span>
                      <span className="text-xs text-slate-400 font-mono hidden sm:inline">
                        {format(now, 'EEEE, MMMM d')}
                      </span>
                    </div>

                    <div className="flex items-center p-0.5 rounded-lg bg-slate-900 border border-slate-800 text-xs font-medium self-start sm:self-auto">
                      <button
                        onClick={() => setTodaySubFilter('all')}
                        className={`px-2.5 py-1 rounded transition-colors ${
                          todaySubFilter === 'all'
                            ? 'bg-indigo-600 text-white shadow-xs'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        All ({todayEvents.length})
                      </button>
                      <button
                        onClick={() => setTodaySubFilter('upcoming')}
                        className={`px-2.5 py-1 rounded transition-colors flex items-center gap-1 ${
                          todaySubFilter === 'upcoming'
                            ? 'bg-indigo-600 text-white shadow-xs'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        <Timer className="w-3 h-3" />
                        <span>Upcoming</span>
                        <span className="font-mono tabular-nums text-[10px] opacity-80">
                          ({upcomingTodayEvents.length})
                        </span>
                      </button>
                      <button
                        onClick={() => setTodaySubFilter('past')}
                        className={`px-2.5 py-1 rounded transition-colors flex items-center gap-1 ${
                          todaySubFilter === 'past'
                            ? 'bg-indigo-600 text-white shadow-xs'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        <History className="w-3 h-3" />
                        <span>Past</span>
                        <span className="font-mono tabular-nums text-[10px] opacity-80">
                          ({pastTodayEvents.length})
                        </span>
                      </button>
                    </div>
                  </div>

                  {todaySubFilter === 'all' ? (
                    <div className="space-y-6">
                      {upcomingTodayEvents.length > 0 && (
                        <div className="space-y-2.5">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400 font-mono flex items-center gap-1.5">
                            <Timer className="w-3 h-3" />
                            <span>Upcoming Today ({upcomingTodayEvents.length})</span>
                          </span>
                          <div className={`grid gap-4 ${showSidebars ? 'grid-cols-1 md:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3' : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'}`}>
                            {upcomingTodayEvents.map(renderAppointmentCard)}
                          </div>
                        </div>
                      )}

                      {pastTodayEvents.length > 0 && (
                        <div className="space-y-2.5 pt-1">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 font-mono flex items-center gap-1.5">
                            <History className="w-3 h-3" />
                            <span>Earlier Today / Concluded ({pastTodayEvents.length})</span>
                          </span>
                          <div className={`grid gap-4 ${showSidebars ? 'grid-cols-1 md:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3' : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'}`}>
                            {pastTodayEvents.map(renderAppointmentCard)}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : todaySubFilter === 'upcoming' ? (
                    upcomingTodayEvents.length > 0 ? (
                      <div className={`grid gap-4 ${showSidebars ? 'grid-cols-1 md:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3' : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'}`}>
                        {upcomingTodayEvents.map(renderAppointmentCard)}
                      </div>
                    ) : (
                      <div className="p-8 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl bg-slate-900/20">
                        No more upcoming appointments remaining for today.
                      </div>
                    )
                  ) : (
                    pastTodayEvents.length > 0 ? (
                      <div className={`grid gap-4 ${showSidebars ? 'grid-cols-1 md:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3' : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'}`}>
                        {pastTodayEvents.map(renderAppointmentCard)}
                      </div>
                    ) : (
                      <div className="p-8 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl bg-slate-900/20">
                        No appointments have concluded earlier today yet.
                      </div>
                    )
                  )}
                </section>
              )}

              {tomorrowEvents.length > 0 && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-800/80">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-indigo-400 font-mono">
                        Tomorrow
                      </span>
                      <span className="text-xs text-slate-500 font-mono tabular-nums">
                        ({tomorrowEvents.length})
                      </span>
                    </div>
                  </div>
                  <div className={`grid gap-4 ${showSidebars ? 'grid-cols-1 md:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3' : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'}`}>
                    {tomorrowEvents.map(renderAppointmentCard)}
                  </div>
                </section>
              )}

              {thisWeekEvents.length > 0 && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-800/80">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-amber-400 font-mono">
                        Later This Week
                      </span>
                      <span className="text-xs text-slate-500 font-mono tabular-nums">
                        ({thisWeekEvents.length})
                      </span>
                    </div>
                  </div>
                  <div className={`grid gap-4 ${showSidebars ? 'grid-cols-1 md:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3' : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'}`}>
                    {thisWeekEvents.map(renderAppointmentCard)}
                  </div>
                </section>
              )}

              {upcomingEvents.length > 0 && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-800/80">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-400 font-mono">
                        Upcoming Schedule
                      </span>
                      <span className="text-xs text-slate-500 font-mono tabular-nums">
                        ({upcomingEvents.length})
                      </span>
                    </div>
                  </div>
                  <div className={`grid gap-4 ${showSidebars ? 'grid-cols-1 md:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3' : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'}`}>
                    {upcomingEvents.map(renderAppointmentCard)}
                  </div>
                </section>
              )}
            </div>
          )}
        </div>

        {/* ------------------------------------------------------------ */}
        {/* RIGHT AUXILIARY SIDEBAR PANEL (Only rendered on XL+ screens) */}
        {/* ------------------------------------------------------------ */}
        {showSidebars && (
          <aside className="hidden xl:flex flex-col w-80 3xl:w-96 shrink-0 space-y-5 sticky top-24">
            
            {/* 1. Up Next / Happening Now Spotlight Card */}
            {nextEvent ? (
              <div className="p-4 rounded-2xl bg-gradient-to-b from-indigo-950/80 to-slate-900 border border-indigo-500/40 shadow-sm space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[10px] font-mono uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 flex items-center gap-1">
                    <Zap className="w-3 h-3 text-amber-400 fill-amber-400 shrink-0" />
                    <span>Focus Spotlight</span>
                  </span>
                  <span className="text-[10px] text-indigo-300 font-mono">
                    {formatInTimezone(nextEvent.startTime, selectedTimezone)}
                  </span>
                </div>

                <div>
                  <h4 className="text-sm font-bold text-white leading-snug hover:text-indigo-200 cursor-pointer" onClick={() => onSelectEvent(nextEvent)}>
                    {nextEvent.title}
                  </h4>
                  {nextEvent.location && (
                    <div className="flex items-center gap-1.5 text-xs text-slate-300 mt-1.5">
                      <MapPin className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                      <span className="truncate">{nextEvent.location}</span>
                    </div>
                  )}
                </div>

                <div className="pt-2.5 border-t border-indigo-800/40 flex items-center justify-between text-xs">
                  <button
                    onClick={() => onSelectEvent(nextEvent)}
                    className="px-3 py-1.5 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition-colors w-full text-center"
                  >
                    View Appointment Details
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800/90 text-center space-y-2">
                <CheckCircle2 className="w-6 h-6 text-emerald-400 mx-auto" />
                <h4 className="text-xs font-bold text-white">All Clear</h4>
                <p className="text-[11px] text-slate-400">No active or immediate upcoming appointments.</p>
              </div>
            )}

            {/* 2. World Timezone Radar Widget */}
            <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800/90 shadow-xs space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-white font-mono flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                  <span>World Timezones</span>
                </span>
                <span className="text-[10px] text-slate-500 font-mono">Live</span>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between p-2 rounded-xl bg-slate-950/60 border border-slate-800/60">
                  <div>
                    <span className="text-slate-300 font-semibold block">UTC / GMT</span>
                    <span className="text-[10px] text-slate-500">Universal Time</span>
                  </div>
                  <span className="font-mono text-xs font-bold text-indigo-300 tabular-nums">
                    {formatInTimezone(now.toISOString(), 'UTC')}
                  </span>
                </div>

                <div className="flex items-center justify-between p-2 rounded-xl bg-slate-950/60 border border-slate-800/60">
                  <div>
                    <span className="text-slate-300 font-semibold block">New York (EST)</span>
                    <span className="text-[10px] text-slate-500">America/New_York</span>
                  </div>
                  <span className="font-mono text-xs font-bold text-indigo-300 tabular-nums">
                    {formatInTimezone(now.toISOString(), 'America/New_York')}
                  </span>
                </div>

                <div className="flex items-center justify-between p-2 rounded-xl bg-slate-950/60 border border-slate-800/60">
                  <div>
                    <span className="text-slate-300 font-semibold block">Tokyo (JST)</span>
                    <span className="text-[10px] text-slate-500">Asia/Tokyo</span>
                  </div>
                  <span className="font-mono text-xs font-bold text-indigo-300 tabular-nums">
                    {formatInTimezone(now.toISOString(), 'Asia/Tokyo')}
                  </span>
                </div>
              </div>
            </div>

            {/* 3. Quick System Information */}
            <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800/90 shadow-xs space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-white font-mono flex items-center gap-1.5">
                  <CheckCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>System Radar</span>
                </span>
                <span className="text-[10px] text-emerald-400 font-mono">Operational</span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Local-first SQLite state active. Audio chimes & notifications running in background.
              </p>
            </div>

          </aside>
        )}

      </div>

      {/* ============================================================ */}
      {/* DEDICATED PROJECTS IN PROGRESS BLOCK BELOW CALENDAR & AGENDA */}
      {/* ============================================================ */}
      {(inProgressProjects.length > 0 || projects.length > 0 || Boolean(onOpenProject)) && (
        <div className="w-full px-4 sm:px-6 lg:px-8 pb-8 shrink-0">
          <section
            aria-label="Projects in Progress"
            className="rounded-2xl bg-slate-900/90 border border-slate-800/90 overflow-hidden"
          >
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                <FolderKanban className="w-4 h-4 text-indigo-400 shrink-0" />
                <h2 className="text-sm font-bold text-white tracking-tight">
                  Projects in Progress
                </h2>
                <span className="text-xs font-mono tabular-nums text-slate-400">
                  {inProgressProjects.length} active
                </span>
                {urgentInProgressCount > 0 && (
                  <>
                    <span className="text-slate-700" aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-400 tabular-nums">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>{urgentInProgressCount} urgent (≤ 2d left)</span>
                    </span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-3 shrink-0">
                {otherOpenProjectsCount > 0 && (
                  <span className="text-[11px] font-mono tabular-nums text-slate-400 hidden sm:inline">
                    {otherOpenProjectsCount} planning/hold
                  </span>
                )}
                {onOpenProject && (
                  <button
                    type="button"
                    onClick={() => onOpenProject()}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-300 hover:text-indigo-200 transition-colors cursor-pointer"
                  >
                    <span>All Projects</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {inProgressProjects.length === 0 ? (
              <div className="px-4 sm:px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
                <span>
                  No projects currently marked as In Progress.
                  {otherOpenProjectsCount > 0
                    ? ` You have ${otherOpenProjectsCount} project${otherOpenProjectsCount === 1 ? '' : 's'} in Planning or On Hold.`
                    : ''}
                </span>
                {onOpenProject && (
                  <button
                    type="button"
                    onClick={() => onOpenProject()}
                    className="px-3 py-1.5 text-xs font-semibold bg-slate-950 hover:bg-slate-800 text-indigo-300 border border-slate-800 rounded-lg transition-colors cursor-pointer"
                  >
                    Open Projects
                  </button>
                )}
              </div>
            ) : (
              <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3.5">
                {inProgressProjects.map(({ project, due, metrics, isUrgent }) => (
                  <div
                    key={project.id}
                    className={`rounded-xl border p-3.5 flex flex-col justify-between gap-2.5 transition-colors ${
                      isUrgent
                        ? 'bg-rose-950/35 border-rose-500/75 hover:border-rose-400'
                        : 'bg-slate-950/75 border-slate-800/90 hover:border-slate-700'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-sm shrink-0"
                            style={{ backgroundColor: isUrgent ? '#F43F5E' : project.color }}
                          />
                          <button
                            type="button"
                            onClick={() => onOpenProject?.(project.id)}
                            className="text-sm font-bold text-white hover:text-indigo-300 truncate text-left cursor-pointer"
                          >
                            {project.name}
                          </button>
                        </div>
                        <span
                          className={`text-xs font-mono font-bold tabular-nums shrink-0 ${
                            isUrgent ? 'text-rose-200' : 'text-slate-200'
                          }`}
                        >
                          {metrics.progress}%
                        </span>
                      </div>

                      <div
                        className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-mono tabular-nums ${
                          isUrgent ? 'text-rose-300 font-semibold' : 'text-slate-300'
                        }`}
                      >
                        {isUrgent ? (
                          <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                        ) : (
                          <CalendarClock className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                        )}
                        {project.hasDeadline === false || !project.dueDate ? (
                          <>
                            <span>Started {project.startDate}</span>
                            <span aria-hidden="true">·</span>
                            <span className="text-sky-300">Open-Ended Real-Time</span>
                          </>
                        ) : (
                          <>
                            <span>
                              Due {project.dueDate}
                              {project.dueTime ? ` ${project.dueTime}` : ''}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className={isUrgent ? 'text-rose-200' : 'text-slate-400'}>
                              {due.daysLeft < 0
                                ? `Overdue ${Math.abs(due.daysLeft)}d · Urgent`
                                : due.isMissed
                                ? 'Missed · Urgent'
                                : due.isNearDeadline
                                ? `Near Deadline · ${due.label}`
                                : due.isDueToday
                                ? 'Due Today · Urgent'
                                : isUrgent
                                ? `${due.daysLeft}d left · Urgent`
                                : `${due.daysLeft}d left`}
                            </span>
                          </>
                        )}
                      </div>

                      {project.hasDeadline !== false &&
                        project.dueDate &&
                        project.initialDueDate &&
                        project.initialDueDate !== project.dueDate && (
                          <div className="text-[11px] font-mono tabular-nums text-slate-400">
                            1st Due {project.initialDueDate}
                            {project.initialDueTime ? ` ${project.initialDueTime}` : ''} · Updated Due{' '}
                            {project.dueDate}
                          </div>
                        )}

                      <div className="h-1.5 w-full bg-slate-900 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-200"
                          style={{
                            width: `${metrics.progress}%`,
                            backgroundColor: isUrgent ? '#F43F5E' : project.color
                          }}
                        />
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-slate-400 font-mono tabular-nums">
                        {metrics.completedChunkCount}/{metrics.chunkCount} chunks ·{' '}
                        {metrics.completedTaskCount}/{metrics.taskCount} tasks
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {onOpenProject && (
                          <button
                            type="button"
                            onClick={() => onOpenProject(project.id)}
                            className="px-2 py-1 font-semibold bg-slate-900 hover:bg-slate-800 text-indigo-300 border border-slate-800 rounded-md transition-colors cursor-pointer"
                          >
                            Open
                          </button>
                        )}
                        {onCompleteProject && (
                          <button
                            type="button"
                            onClick={() => onCompleteProject(project)}
                            title="Close Project & Move to Done List"
                            className="inline-flex items-center gap-1 px-2 py-1 font-semibold bg-emerald-950/60 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-800/70 rounded-md transition-colors cursor-pointer"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Done</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
