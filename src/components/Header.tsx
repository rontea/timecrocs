import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import {
  Calendar,
  Kanban,
  Sparkles,
  Settings,
  Plus,
  UserCheck,
  LogIn,
  LogOut,
  Volume2,
  VolumeX,
  Menu,
  X,
  PanelLeft,
  Mail,
  StickyNote,
  Cake,
  Users,
  Globe,
  CreditCard,
  Timer,
  FolderKanban,
  Target,
  Archive,
  GripVertical,
  ChevronsRight,
  Check,
  Bot,
  ListTodo
} from 'lucide-react';
import {
  loadNavOrder,
  saveNavOrder,
  reorderNavItems,
  normalizeNavOrder,
  NAV_ORDER_CHANGED_EVENT
} from '../utils/navOrder.js';
import { TopClock } from './TopClock.js';
import { ActiveTaskHeaderClock } from './ActiveTaskHeaderClock.js';
import { ActiveTimerHeaderClock } from './ActiveTimerHeaderClock.js';
import { NotificationBell, NotificationBellProps } from './NotificationBell.js';
import { QuickNoteTriggerButton, QuickNoteTriggerProps } from './QuickNoteManager.js';
import { QuickTodoTriggerButton, QuickTodoTriggerProps } from './QuickTodoManager.js';
import { ProjectItem, ProjectTaskItem, TimerItem } from '../types/index.js';

export type ActiveTab = 'appointments' | 'calendar' | 'todos' | 'kanban' | 'projects' | 'goals' | 'contacts' | 'prompt' | 'outlook' | 'notes' | 'birthdays' | 'subscriptions' | 'timer' | 'archive' | 'settings' | 'timezone';

interface HeaderProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  onOpenNewEvent: () => void;
  userEmail: string | null;
  userDisplayName?: string | null;
  userPhotoURL?: string | null;
  onGoogleLogin: () => void;
  onGoogleLogout: () => void;
  soundEnabled: boolean;
  setSoundEnabled: (val: boolean) => void;
  onToggleNavPosition?: () => void;
  selectedTimezone?: string;
  onSelectTimezone?: (tz: string) => void;
  onOpenSettings?: () => void;
  unreadOutlookCount?: number;
  todosCount?: number;
  notesCount?: number;
  birthdaysCount?: number;
  contactsCount?: number;
  subscriptionsDueCount?: number;
  activeTimersCount?: number;
  timerBadgeText?: string;
  projectsDueCount?: number;
  goalsCount?: number;
  archiveCount?: number;
  projectTasks?: ProjectTaskItem[];
  projects?: ProjectItem[];
  onPauseTaskTimer?: (taskId: string) => void;
  onEndTaskTimer?: (taskId: string) => void;
  onPauseProjectRealtime?: (projectId: string) => void;
  onEndProjectRealtime?: (projectId: string) => void;
  onOpenProject?: (projectId: string) => void;
  timers?: TimerItem[];
  onPauseTimer?: (id: string) => void;
  onRestartTimer?: (id: string) => void;
  onResetTimer?: (id: string) => void;
  onExtendTimer?: (id: string, extraSeconds: number) => void;
  onOpenTimer?: () => void;
  notificationBellProps?: Omit<NotificationBellProps, 'compact'>;
  quickTodoTriggerProps?: Omit<QuickTodoTriggerProps, 'compact'>;
  quickNoteTriggerProps?: Omit<QuickNoteTriggerProps, 'compact'>;
  onOpenAiScheduler?: () => void;
  isAiSchedulerOpen?: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  onOpenNewEvent,
  userEmail,
  userDisplayName,
  userPhotoURL,
  onGoogleLogin,
  onGoogleLogout,
  soundEnabled,
  setSoundEnabled,
  onToggleNavPosition,
  selectedTimezone = 'UTC',
  onSelectTimezone,
  onOpenSettings,
  unreadOutlookCount = 0,
  todosCount = 0,
  notesCount = 0,
  birthdaysCount = 0,
  contactsCount = 0,
  subscriptionsDueCount = 0,
  activeTimersCount = 0,
  timerBadgeText,
  projectsDueCount = 0,
  goalsCount = 0,
  archiveCount = 0,
  projectTasks = [],
  projects = [],
  onPauseTaskTimer,
  onEndTaskTimer,
  onPauseProjectRealtime,
  onEndProjectRealtime,
  onOpenProject,
  timers = [],
  onPauseTimer,
  onRestartTimer,
  onResetTimer,
  onExtendTimer,
  onOpenTimer,
  notificationBellProps,
  quickTodoTriggerProps,
  quickNoteTriggerProps,
  onOpenAiScheduler,
  isAiSchedulerOpen = false
}) => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const [navOrder, setNavOrder] = useState<ActiveTab[]>(loadNavOrder);
  const [draggedTabId, setDraggedTabId] = useState<ActiveTab | null>(null);
  const [dragOverTabId, setDragOverTabId] = useState<ActiveTab | null>(null);

  const navContainerRef = useRef<HTMLElement | null>(null);
  const measureItemRefs = useRef<Partial<Record<ActiveTab, HTMLButtonElement | null>>>({});
  const moreMeasureRef = useRef<HTMLButtonElement | null>(null);
  const moreDropdownRef = useRef<HTMLDivElement | null>(null);
  const [visibleNavCount, setVisibleNavCount] = useState<number>(navOrder.length);

  useEffect(() => {
    const syncOrder = (e: any) => {
      if (Array.isArray(e?.detail)) {
        setNavOrder(normalizeNavOrder(e.detail));
      } else {
        setNavOrder(loadNavOrder());
      }
    };
    window.addEventListener(NAV_ORDER_CHANGED_EVENT, syncOrder);
    window.addEventListener('storage', syncOrder);
    return () => {
      window.removeEventListener(NAV_ORDER_CHANGED_EVENT, syncOrder);
      window.removeEventListener('storage', syncOrder);
    };
  }, []);

  const baseNavItems: { id: ActiveTab; label: string; icon: React.ReactNode; badge?: number; badgeText?: string }[] = [
    { id: 'appointments', label: 'Appointments', icon: <Calendar className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'calendar', label: 'Grid Calendar', icon: <Calendar className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'todos', label: 'Todos', icon: <ListTodo className="w-3.5 h-3.5 shrink-0 text-emerald-400" />, badge: todosCount },
    { id: 'projects', label: 'Projects', icon: <FolderKanban className="w-3.5 h-3.5 shrink-0 text-indigo-400" />, badge: projectsDueCount },
    { id: 'goals', label: 'Monthly Goals', icon: <Target className="w-3.5 h-3.5 shrink-0 text-violet-400" />, badge: goalsCount },
    { id: 'kanban', label: 'Kanban Board', icon: <Kanban className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'timezone', label: 'Time Converter', icon: <Globe className="w-3.5 h-3.5 shrink-0 text-sky-400" /> },
    { id: 'timer', label: 'Timer', icon: <Timer className="w-3.5 h-3.5 shrink-0 text-amber-400" />, badge: activeTimersCount, badgeText: timerBadgeText },
    { id: 'contacts', label: 'Contacts', icon: <Users className="w-3.5 h-3.5 shrink-0 text-cyan-400" />, badge: contactsCount },
    { id: 'prompt', label: 'Prompt Studio', icon: <Sparkles className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'outlook', label: 'Outlook Monitor', icon: <Mail className="w-3.5 h-3.5 shrink-0" />, badge: unreadOutlookCount },
    { id: 'notes', label: 'Notes & Sticky', icon: <StickyNote className="w-3.5 h-3.5 shrink-0" />, badge: notesCount },
    { id: 'birthdays', label: 'Birthdays', icon: <Cake className="w-3.5 h-3.5 shrink-0 text-pink-400" />, badge: birthdaysCount },
    { id: 'subscriptions', label: 'Subscriptions', icon: <CreditCard className="w-3.5 h-3.5 shrink-0 text-emerald-400" />, badge: subscriptionsDueCount },
  ];

  const navItemMap = new Map(baseNavItems.map(item => [item.id, item]));
  const navItems = navOrder
    .map(id => navItemMap.get(id))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  const handleDragStart = (e: React.DragEvent, id: ActiveTab) => {
    setDraggedTabId(id);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', id);
  };

  const handleDragOver = (e: React.DragEvent, targetId: ActiveTab) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (draggedTabId && draggedTabId !== targetId && dragOverTabId !== targetId) {
      setDragOverTabId(targetId);
    }
  };

  const handleDrop = (e: React.DragEvent, targetId: ActiveTab) => {
    e.preventDefault();
    const sourceId = (draggedTabId || e.dataTransfer.getData('text/plain')) as ActiveTab;
    if (sourceId && sourceId !== targetId) {
      const next = reorderNavItems(navOrder, sourceId, targetId);
      setNavOrder(saveNavOrder(next));
    }
    setDraggedTabId(null);
    setDragOverTabId(null);
  };

  const handleDragEnd = () => {
    setDraggedTabId(null);
    setDragOverTabId(null);
  };

  const recomputeVisibleNavCount = useCallback(() => {
    const navEl = navContainerRef.current;
    if (!navEl) return;

    const computed = window.getComputedStyle(navEl);
    const padLeft = parseFloat(computed.paddingLeft) || 0;
    const padRight = parseFloat(computed.paddingRight) || 0;
    const availableWidth = navEl.clientWidth - padLeft - padRight;
    if (availableWidth <= 0) return;

    const gapPx = 4; // matches gap-1
    const itemWidths = navItems.map((item) => measureItemRefs.current[item.id]?.offsetWidth ?? 110);

    let totalAllWidth = 0;
    for (let i = 0; i < itemWidths.length; i++) {
      totalAllWidth += itemWidths[i] + (i > 0 ? gapPx : 0);
    }

    if (totalAllWidth <= availableWidth) {
      setVisibleNavCount(navItems.length);
      return;
    }

    const moreWidth = (moreMeasureRef.current?.offsetWidth ?? 96) + 12; // reserve More >> button + spacing
    const maxItemsWidth = Math.max(0, availableWidth - moreWidth);

    let usedWidth = 0;
    let count = 0;
    for (let i = 0; i < itemWidths.length; i++) {
      const nextWidth = itemWidths[i] + (i > 0 ? gapPx : 0);
      if (usedWidth + nextWidth <= maxItemsWidth) {
        usedWidth += nextWidth;
        count++;
      } else {
        break;
      }
    }

    setVisibleNavCount(Math.max(1, count));
  }, [navItems]);

  useLayoutEffect(() => {
    recomputeVisibleNavCount();
  }, [
    recomputeVisibleNavCount,
    navOrder,
    activeTab,
    unreadOutlookCount,
    todosCount,
    notesCount,
    birthdaysCount,
    contactsCount,
    subscriptionsDueCount,
    activeTimersCount,
    timerBadgeText,
    projectsDueCount,
    goalsCount
  ]);

  useEffect(() => {
    const navEl = navContainerRef.current;
    if (!navEl) return;

    const handleResize = () => recomputeVisibleNavCount();
    window.addEventListener('resize', handleResize);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        recomputeVisibleNavCount();
      });
      observer.observe(navEl);
    }

    return () => {
      window.removeEventListener('resize', handleResize);
      observer?.disconnect();
    };
  }, [recomputeVisibleNavCount]);

  useEffect(() => {
    if (!isMoreMenuOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (moreDropdownRef.current && !moreDropdownRef.current.contains(e.target as Node)) {
        setIsMoreMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsMoreMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMoreMenuOpen]);

  const visibleNavItems = navItems.slice(0, visibleNavCount);
  const overflowNavItems = navItems.slice(visibleNavCount);
  const isOverflowTabActive = overflowNavItems.some((item) => item.id === activeTab);

  useEffect(() => {
    if (overflowNavItems.length === 0 && isMoreMenuOpen) {
      setIsMoreMenuOpen(false);
    }
  }, [overflowNavItems.length, isMoreMenuOpen]);

  return (
    <>
      <header className="sticky top-0 z-40 w-full shrink-0 bg-slate-950/95 backdrop-blur-md border-b border-slate-800/80 text-slate-100">
        {/* Row 1: Brand + Live Clock & Actions */}
        <div className="w-full px-3 sm:px-5 lg:px-6 min-h-12 py-1.5 flex items-center justify-between gap-2 sm:gap-3">
          {/* Zone 1: Brand Wordmark */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-indigo-600 text-white shadow-sm shadow-indigo-500/20 shrink-0">
              <Calendar className="w-4 h-4 text-white" />
            </div>
            <div className="hidden xs:flex flex-col">
              <span className="text-sm sm:text-base font-bold tracking-tight text-white whitespace-nowrap">
                timecrocs
              </span>
              <span className="text-[10px] text-slate-400 font-medium leading-none hidden sm:inline">
                {userEmail ? 'Secured • Cloud Synced' : 'Sign In Required'}
              </span>
            </div>
          </div>

          {/* Zone 3: Active Task Timer, Live Clock & Utilities */}
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 justify-end">
            {/* Active Project Task Time-Spent Counter (Left of Live Clock & Date) */}
            {onPauseTaskTimer && onEndTaskTimer && onOpenProject && (
              <ActiveTaskHeaderClock
                projectTasks={projectTasks}
                projects={projects}
                onPauseTaskTimer={onPauseTaskTimer}
                onEndTaskTimer={onEndTaskTimer}
                onPauseProjectRealtime={onPauseProjectRealtime}
                onEndProjectRealtime={onEndProjectRealtime}
                onOpenProject={onOpenProject}
              />
            )}

            {/* Active Manual Countdown Timers (Left of Live Clock & Date) */}
            {onPauseTimer && onRestartTimer && onResetTimer && onExtendTimer && onOpenTimer && (
              <ActiveTimerHeaderClock
                timers={timers}
                onPauseTimer={onPauseTimer}
                onRestartTimer={onRestartTimer}
                onResetTimer={onResetTimer}
                onExtendTimer={onExtendTimer}
                onOpenTimer={onOpenTimer}
              />
            )}

            {/* Live Top Clock */}
            <TopClock
              selectedTimezone={selectedTimezone}
              onSelectTimezone={onSelectTimezone}
              onOpenSettings={onOpenSettings}
            />

            {/* Quick Audio Mute / Unmute Toggle */}
            <button
              onClick={() => setSoundEnabled(!soundEnabled)}
              title={soundEnabled ? 'Audio alerts active' : 'Audio muted'}
              className={`hidden sm:inline-flex p-2 text-xs rounded-lg border transition-colors shrink-0 ${
                soundEnabled
                  ? 'bg-slate-900 text-emerald-400 border-slate-800 hover:bg-slate-800 hover:border-slate-700'
                  : 'bg-slate-900/60 text-slate-500 border-slate-800 hover:text-slate-300'
              }`}
            >
              {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            </button>

            {/* Header Notification Bell */}
            {notificationBellProps && <NotificationBell {...notificationBellProps} />}

            {/* Quick Todo Trigger (Left of Quick Note) */}
            {quickTodoTriggerProps && <QuickTodoTriggerButton {...quickTodoTriggerProps} />}

            {/* Quick Temp Note Trigger (Right of Quick Todo) */}
            {quickNoteTriggerProps && <QuickNoteTriggerButton {...quickNoteTriggerProps} />}

            {/* Google Account Cloud Profile & Sign Out Button */}
            {userEmail ? (
              <button
                onClick={onGoogleLogout}
                title={`Signed in as ${userDisplayName || userEmail} (${userEmail}). Click to sign out.`}
                className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-emerald-950/60 text-emerald-300 border border-emerald-800/60 rounded-lg hover:bg-red-950/60 hover:text-red-200 hover:border-red-800/70 transition-colors whitespace-nowrap shrink-0 cursor-pointer group"
              >
                {userPhotoURL ? (
                  <img
                    src={userPhotoURL}
                    alt={userDisplayName || userEmail}
                    referrerPolicy="no-referrer"
                    className="w-4 h-4 rounded-full object-cover shrink-0 ring-1 ring-emerald-400/50"
                  />
                ) : (
                  <UserCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                )}
                <span className="truncate max-w-[100px]">{userDisplayName || userEmail.split('@')[0]}</span>
                <LogOut className="w-3 h-3 text-slate-400 group-hover:text-red-300 shrink-0" />
              </button>
            ) : (
              <button
                onClick={onGoogleLogin}
                title="Sign in with Google"
                className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-indigo-950/60 text-indigo-200 border border-indigo-700/60 rounded-lg hover:bg-indigo-900/70 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5 text-indigo-400" />
                <span>Sign In</span>
              </button>
            )}

            {/* Switch to Left Sidebar Navigation */}
            {onToggleNavPosition && (
              <button
                onClick={onToggleNavPosition}
                title="Move navigation to Left Sidebar"
                className="hidden md:flex p-2 rounded-lg bg-slate-900 text-slate-400 hover:text-indigo-300 border border-slate-800 hover:border-slate-700 transition-colors shrink-0 cursor-pointer"
              >
                <PanelLeft className="w-3.5 h-3.5" />
              </button>
            )}

            {/* Quick Settings Icon Button */}
            <button
              onClick={() => setActiveTab('settings')}
              title="Open Settings"
              className={`hidden sm:inline-flex p-2 rounded-lg border transition-colors shrink-0 cursor-pointer ${
                activeTab === 'settings'
                  ? 'bg-indigo-600 text-white border-indigo-500 shadow-sm shadow-indigo-600/30'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200 hover:bg-slate-800'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
            </button>

            {/* Quick Archive Icon Button */}
            <button
              onClick={() => setActiveTab('archive')}
              title="Open Archive"
              className={`hidden sm:inline-flex items-center gap-1 p-2 rounded-lg border transition-colors shrink-0 cursor-pointer ${
                activeTab === 'archive'
                  ? 'bg-indigo-600 text-white border-indigo-500 shadow-sm shadow-indigo-600/30'
                  : 'bg-slate-900 text-rose-400 border-slate-800 hover:text-rose-300 hover:bg-slate-800'
              }`}
            >
              <Archive className="w-3.5 h-3.5" />
              {archiveCount > 0 && (
                <span className="text-[10px] font-mono font-bold tabular-nums leading-none">
                  {archiveCount}
                </span>
              )}
            </button>

            {/* AI Schedule Assistant Trigger */}
            {onOpenAiScheduler && (
              <button
                type="button"
                onClick={onOpenAiScheduler}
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
            )}

            {/* Primary Action Button: New Appointment */}
            <button
              onClick={onOpenNewEvent}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition-all shadow-sm shadow-indigo-600/30 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">New Appointment</span>
              <span className="sm:hidden">New</span>
            </button>

            {/* Mobile / Tablet Menu Button */}
            <button
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="md:hidden p-2 text-slate-400 hover:text-white rounded-lg bg-slate-900 border border-slate-800 transition-colors shrink-0"
              title="Open Navigation Menu"
            >
              {isMobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Row 2: Single-Row Desktop Navigation Menu with Right Overflow Dropdown (Drag & Drop Reorderable) */}
        <nav
          ref={navContainerRef}
          aria-label="Primary navigation"
          className="relative hidden md:flex items-center justify-between gap-2 px-4 sm:px-5 lg:px-6 py-1.5 border-t border-slate-800/70 bg-slate-900/60"
        >
          {/* Hidden measurement strip for accurate responsive overflow detection */}
          <div
            aria-hidden="true"
            className="pointer-events-none invisible absolute left-0 top-0 flex items-center gap-1 whitespace-nowrap"
          >
            {navItems.map((item) => (
              <button
                key={`measure-${item.id}`}
                ref={(el) => {
                  measureItemRefs.current[item.id] = el;
                }}
                type="button"
                tabIndex={-1}
                className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg whitespace-nowrap"
              >
                <GripVertical className="w-3 h-3 shrink-0 -ml-1" />
                {item.icon}
                <span>{item.label}</span>
                {((item.badge !== undefined && item.badge > 0) || item.badgeText) && (
                  <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full font-bold tabular-nums">
                    {item.badgeText || item.badge}
                  </span>
                )}
              </button>
            ))}
            <button
              ref={moreMeasureRef}
              type="button"
              tabIndex={-1}
              className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg whitespace-nowrap"
            >
              <span>More</span>
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full font-bold tabular-nums">99</span>
              <ChevronsRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          </div>

          {/* Visible Single-Row Items */}
          <div className="flex items-center gap-1 min-w-0 flex-1">
            {visibleNavItems.map((item) => {
              const isActive = activeTab === item.id;
              const isDragging = draggedTabId === item.id;
              const isDragOver = dragOverTabId === item.id;
              return (
                <button
                  key={item.id}
                  draggable
                  onDragStart={(e) => handleDragStart(e, item.id)}
                  onDragOver={(e) => handleDragOver(e, item.id)}
                  onDragLeave={() => {
                    if (dragOverTabId === item.id) setDragOverTabId(null);
                  }}
                  onDrop={(e) => handleDrop(e, item.id)}
                  onDragEnd={handleDragEnd}
                  onClick={() => setActiveTab(item.id)}
                  title={`${item.label} (drag to reorder)`}
                  className={`group flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 cursor-grab active:cursor-grabbing ${
                    isDragging ? 'opacity-45 scale-[0.98]' : ''
                  } ${
                    isDragOver ? 'ring-1 ring-indigo-400/80 bg-indigo-950/50' : ''
                  } ${
                    isActive
                      ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/30'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/70'
                  }`}
                >
                  <GripVertical className="w-3 h-3 text-slate-500 opacity-0 group-hover:opacity-80 transition-opacity shrink-0 -ml-1" />
                  {item.icon}
                  <span>{item.label}</span>
                  {((item.badge !== undefined && item.badge > 0) || item.badgeText) && (
                    <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full font-bold tabular-nums ${
                      isActive ? 'bg-sky-500 text-white' : 'bg-sky-950 text-sky-400 border border-sky-800'
                    }`}>
                      {item.badgeText || item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Right-Section Overflow Dropdown ("More >>") */}
          {overflowNavItems.length > 0 && (
            <div ref={moreDropdownRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setIsMoreMenuOpen((prev) => !prev)}
                aria-expanded={isMoreMenuOpen}
                aria-haspopup="menu"
                title={`Show ${overflowNavItems.length} more navigation items`}
                className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg border transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  isOverflowTabActive
                    ? 'bg-indigo-600 text-white border-indigo-500 shadow-sm shadow-indigo-600/30'
                    : isMoreMenuOpen
                      ? 'bg-slate-800 text-white border-slate-700'
                      : 'bg-slate-900/90 text-slate-300 border-slate-800 hover:text-white hover:bg-slate-800 hover:border-slate-700'
                }`}
              >
                <span>More</span>
                <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full font-bold tabular-nums ${
                  isOverflowTabActive
                    ? 'bg-sky-500 text-white'
                    : 'bg-slate-800 text-slate-300 border border-slate-700'
                }`}>
                  {overflowNavItems.length}
                </span>
                <ChevronsRight
                  className={`w-3.5 h-3.5 transition-transform duration-150 shrink-0 ${
                    isMoreMenuOpen ? 'rotate-90 text-white' : 'text-slate-400'
                  }`}
                />
              </button>

              {isMoreMenuOpen && (
                <div
                  role="menu"
                  aria-label="More navigation items"
                  className="absolute right-0 top-full mt-1.5 w-64 rounded-xl bg-slate-900 border border-slate-800 shadow-2xl shadow-black/70 p-1.5 z-50 space-y-0.5"
                >
                  <div className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-slate-500 flex items-center justify-between">
                    <span>More Sections</span>
                    <span>Drag to reorder</span>
                  </div>
                  {overflowNavItems.map((item) => {
                    const isActive = activeTab === item.id;
                    const isDragging = draggedTabId === item.id;
                    const isDragOver = dragOverTabId === item.id;
                    return (
                      <button
                        key={item.id}
                        role="menuitem"
                        draggable
                        onDragStart={(e) => handleDragStart(e, item.id)}
                        onDragOver={(e) => handleDragOver(e, item.id)}
                        onDragLeave={() => {
                          if (dragOverTabId === item.id) setDragOverTabId(null);
                        }}
                        onDrop={(e) => handleDrop(e, item.id)}
                        onDragEnd={handleDragEnd}
                        onClick={() => {
                          setActiveTab(item.id);
                          setIsMoreMenuOpen(false);
                        }}
                        className={`w-full group flex items-center justify-between gap-2 px-2.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-grab active:cursor-grabbing ${
                          isDragging ? 'opacity-45' : ''
                        } ${
                          isDragOver ? 'ring-1 ring-indigo-400/80 bg-indigo-950/50' : ''
                        } ${
                          isActive
                            ? 'bg-indigo-600 text-white'
                            : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <GripVertical className="w-3 h-3 text-slate-500 opacity-60 group-hover:opacity-100 shrink-0 -ml-0.5" />
                          {item.icon}
                          <span className="truncate">{item.label}</span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {((item.badge !== undefined && item.badge > 0) || item.badgeText) && (
                            <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full font-bold tabular-nums ${
                              isActive ? 'bg-sky-500 text-white' : 'bg-sky-950 text-sky-400 border border-sky-800'
                            }`}>
                              {item.badgeText || item.badge}
                            </span>
                          )}
                          {isActive && <Check className="w-3.5 h-3.5 text-white shrink-0" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </nav>

        {/* Mobile / Tablet Horizontal Navigation Scrollbar */}
        <div className="md:hidden border-t border-slate-800/80 bg-slate-950/95 px-3 py-2 overflow-x-auto scrollbar-none flex items-center gap-1.5">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id);
                  setIsMobileMenuOpen(false);
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/30'
                    : 'text-slate-400 hover:text-slate-200 bg-slate-900 border border-slate-800'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Mobile Slide-down Utility Drawer */}
        {isMobileMenuOpen && (
          <div className="md:hidden border-t border-slate-800 bg-slate-900/95 p-4 space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Quick Shortcuts
            </div>

            <button
              onClick={() => {
                setIsMobileMenuOpen(false);
                setActiveTab('settings');
              }}
              className="w-full py-2 px-3 rounded-lg bg-slate-950 border border-slate-800 text-xs font-medium text-slate-200 flex items-center justify-between"
            >
              <span className="flex items-center gap-2">
                <Settings className="w-4 h-4 text-indigo-400" />
                <span>Open Settings Hub</span>
              </span>
              <span className="text-[10px] text-slate-500 font-mono">Timezone, Tags, Audio</span>
            </button>

            <button
              onClick={() => {
                setIsMobileMenuOpen(false);
                setActiveTab('archive');
              }}
              className="w-full py-2 px-3 rounded-lg bg-slate-950 border border-slate-800 text-xs font-medium text-slate-200 flex items-center justify-between"
            >
              <span className="flex items-center gap-2">
                <Archive className="w-4 h-4 text-rose-400" />
                <span>Archive</span>
              </span>
              {archiveCount > 0 && (
                <span className="text-[10px] text-slate-300 font-mono bg-slate-800 px-1.5 py-0.5 rounded-full">
                  {archiveCount}
                </span>
              )}
            </button>

            {userEmail ? (
              <button
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  onGoogleLogout();
                }}
                className="w-full py-2 px-3 rounded-lg bg-emerald-950 border border-emerald-800 text-xs font-medium text-emerald-300 flex items-center justify-center gap-2"
              >
                <UserCheck className="w-4 h-4 text-emerald-400" />
                <span>Sign Out ({userEmail.split('@')[0]})</span>
              </button>
            ) : (
              <button
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  onGoogleLogin();
                }}
                className="w-full py-2 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white flex items-center justify-center gap-2"
              >
                <LogIn className="w-4 h-4 text-white" />
                <span>Sign in with Google (Cloud Sync)</span>
              </button>
            )}
          </div>
        )}
      </header>
    </>
  );
};
