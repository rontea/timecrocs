import React, { useState, useEffect } from 'react';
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
  LayoutTemplate,
  PanelLeftClose,
  PanelLeft,
  Globe,
  Clock,
  Menu,
  X,
  Mail,
  StickyNote,
  Cake,
  Users,
  CreditCard,
  Timer,
  FolderKanban,
  Target,
  Archive,
  GripVertical,
  Bot,
  ListTodo
} from 'lucide-react';
import { ActiveTab } from './Header.js';
import { MAJOR_TIMEZONES, getTimezoneOffsetString } from '../utils/timezone.js';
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

interface SidebarProps {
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
  onToggleNavPosition: () => void;
  selectedTimezone: string;
  todayCount?: number;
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

export const Sidebar: React.FC<SidebarProps> = ({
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
  selectedTimezone,
  todayCount = 0,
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
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [navOrder, setNavOrder] = useState<ActiveTab[]>(loadNavOrder);
  const [draggedTabId, setDraggedTabId] = useState<ActiveTab | null>(null);
  const [dragOverTabId, setDragOverTabId] = useState<ActiveTab | null>(null);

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
    { id: 'appointments', label: 'Appointments', icon: <Calendar className="w-4 h-4 shrink-0" />, badge: todayCount },
    { id: 'calendar', label: 'Grid Calendar', icon: <Calendar className="w-4 h-4 shrink-0" /> },
    { id: 'todos', label: 'Todos', icon: <ListTodo className="w-4 h-4 shrink-0 text-emerald-400" />, badge: todosCount },
    { id: 'projects', label: 'Projects', icon: <FolderKanban className="w-4 h-4 shrink-0 text-indigo-400" />, badge: projectsDueCount },
    { id: 'goals', label: 'Monthly Goals', icon: <Target className="w-4 h-4 shrink-0 text-violet-400" />, badge: goalsCount },
    { id: 'kanban', label: 'Kanban Board', icon: <Kanban className="w-4 h-4 shrink-0" /> },
    { id: 'timezone', label: 'Time Converter', icon: <Globe className="w-4 h-4 shrink-0 text-sky-400" /> },
    { id: 'timer', label: 'Timer', icon: <Timer className="w-4 h-4 shrink-0 text-amber-400" />, badge: activeTimersCount, badgeText: timerBadgeText },
    { id: 'contacts', label: 'Contacts', icon: <Users className="w-4 h-4 shrink-0 text-cyan-400" />, badge: contactsCount },
    { id: 'prompt', label: 'Prompt Studio', icon: <Sparkles className="w-4 h-4 shrink-0" /> },
    { id: 'outlook', label: 'Outlook Monitor', icon: <Mail className="w-4 h-4 shrink-0" />, badge: unreadOutlookCount },
    { id: 'notes', label: 'Notes & Sticky', icon: <StickyNote className="w-4 h-4 shrink-0" />, badge: notesCount },
    { id: 'birthdays', label: 'Birthdays', icon: <Cake className="w-4 h-4 shrink-0 text-pink-400" />, badge: birthdaysCount },
    { id: 'subscriptions', label: 'Subscriptions', icon: <CreditCard className="w-4 h-4 shrink-0 text-emerald-400" />, badge: subscriptionsDueCount },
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

  const tzObj = MAJOR_TIMEZONES.find(t => t.code === selectedTimezone);
  const city = tzObj?.city?.split(',')[0] || selectedTimezone.split('/')[1]?.replace(/_/g, ' ') || selectedTimezone;
  const shortCode = tzObj?.shortCode || getTimezoneOffsetString(selectedTimezone) || 'UTC';

  const sidebarContent = (
    <div className="flex flex-col h-full justify-between min-h-0">
      {/* Top Part: Brand + CTA + Nav */}
      <div className="flex-1 min-h-0 flex flex-col gap-3">
        {/* Brand Header */}
        <div className={`flex items-center ${isCollapsed ? 'justify-center' : 'justify-between'} p-3.5 border-b border-slate-800/80`}>
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-indigo-600 text-white shadow-sm shadow-indigo-600/30 shrink-0">
              <Calendar className="w-4 h-4 text-white" />
            </div>
            {!isCollapsed && (
              <div className="flex flex-col min-w-0">
                <span className="text-sm font-bold tracking-tight text-white truncate">
                  timecrocs
                </span>
                <span className="text-[10px] text-slate-400 font-medium leading-none">
                  {userEmail ? 'Secured • Cloud Synced' : 'Sign In Required'}
                </span>
              </div>
            )}
          </div>

          {!isCollapsed && (
            <button
              onClick={() => setIsCollapsed(true)}
              title="Collapse sidebar"
              className="hidden md:flex p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-850 transition-colors"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Primary Action CTAs */}
        <div className="px-3 space-y-1.5">
          <button
            onClick={onOpenNewEvent}
            className={`w-full flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl transition-all shadow-sm shadow-indigo-600/30 whitespace-nowrap cursor-pointer ${
              isCollapsed ? 'px-2' : ''
            }`}
            title="Book New Appointment"
          >
            <Plus className="w-4 h-4 shrink-0" />
            {!isCollapsed && <span>New Appointment</span>}
          </button>

          {onOpenAiScheduler && (
            <button
              type="button"
              onClick={() => {
                onOpenAiScheduler();
                setIsMobileOpen(false);
              }}
              className={`w-full flex items-center justify-center gap-2 py-2 px-3 text-xs font-medium rounded-xl border transition-colors whitespace-nowrap cursor-pointer ${
                isAiSchedulerOpen
                  ? 'bg-indigo-950/80 text-indigo-200 border-indigo-500/60'
                  : 'bg-slate-900 hover:bg-slate-800 text-indigo-300 hover:text-white border-slate-800 hover:border-slate-700'
              } ${isCollapsed ? 'px-2' : ''}`}
              title="Open AI Schedule Assistant (Ctrl/Cmd + J)"
            >
              <Bot className="w-4 h-4 shrink-0" />
              {!isCollapsed && <span>AI Schedule Chat</span>}
            </button>
          )}
        </div>

        {/* Navigation Items (Drag & Drop Reorderable) */}
        <nav className="flex-1 min-h-0 overflow-y-auto px-3 pb-2 space-y-1 scrollbar-none">
          {navItems.map((item) => {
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
                onClick={() => {
                  setActiveTab(item.id);
                  setIsMobileOpen(false);
                }}
                title={`${item.label} (drag to reorder)`}
                className={`group w-full flex items-center ${isCollapsed ? 'justify-center px-2' : 'justify-between px-3'} py-2.5 text-xs font-medium rounded-xl transition-all cursor-grab active:cursor-grabbing ${
                  isDragging ? 'opacity-45 scale-[0.98]' : ''
                } ${
                  isDragOver ? 'ring-1 ring-indigo-400/80 bg-indigo-950/50' : ''
                } ${
                  isActive
                    ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/30'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                }`}
              >
                <div className="flex items-center gap-2 truncate">
                  {!isCollapsed && (
                    <GripVertical className={`w-3 h-3 shrink-0 transition-opacity ${
                      isActive ? 'text-indigo-200/70 opacity-60' : 'text-slate-600 opacity-0 group-hover:opacity-100'
                    }`} />
                  )}
                  {item.icon}
                  {!isCollapsed && <span className="truncate">{item.label}</span>}
                </div>

                {!isCollapsed && ((item.badge !== undefined && item.badge > 0) || item.badgeText) && (
                  <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full font-bold tabular-nums ${
                    isActive ? 'bg-indigo-700 text-white' : 'bg-slate-800 text-slate-300'
                  }`}>
                    {item.badgeText || item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Part: Quick System Controls & Switcher */}
      <div className="p-3 border-t border-slate-800/80 space-y-2 shrink-0">
        {/* Timezone badge */}
        {!isCollapsed && (
          <button
            onClick={() => {
              setActiveTab('timezone');
              setIsMobileOpen(false);
            }}
            title={`Active Timezone: ${selectedTimezone} (${city}). Click to view World Time Converter.`}
            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-850 border border-slate-800/80 text-[11px] text-slate-300 font-mono transition-colors group cursor-pointer"
          >
            <span className="flex items-center gap-1.5 truncate">
              <Globe className="w-3.5 h-3.5 text-indigo-400 group-hover:text-indigo-300 shrink-0" />
              <span className="truncate font-semibold text-slate-200">{city}</span>
            </span>
            <span className="text-[10px] font-bold text-sky-400 bg-sky-950/80 border border-sky-800/80 px-1.5 py-0.2 rounded shrink-0 ml-1">
              {shortCode}
            </span>
          </button>
        )}

        {/* Settings */}
        <button
          onClick={() => {
            setActiveTab('settings');
            setIsMobileOpen(false);
          }}
          title="Settings"
          className={`w-full flex items-center ${
            isCollapsed ? 'justify-center px-2' : 'justify-between px-3'
          } py-2 text-xs font-medium rounded-xl transition-all ${
            activeTab === 'settings'
              ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/30'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900 border border-slate-800/70'
          }`}
        >
          <div className="flex items-center gap-2.5 truncate">
            <Settings className="w-4 h-4 shrink-0" />
            {!isCollapsed && <span className="truncate">Settings</span>}
          </div>
        </button>

        {/* Archive: Positioned directly under Settings, above User controls */}
        <button
          onClick={() => {
            setActiveTab('archive');
            setIsMobileOpen(false);
          }}
          title="Archive"
          className={`w-full flex items-center ${
            isCollapsed ? 'justify-center px-2' : 'justify-between px-3'
          } py-2 text-xs font-medium rounded-xl transition-all ${
            activeTab === 'archive'
              ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/30'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900 border border-slate-800/70'
          }`}
        >
          <div className="flex items-center gap-2.5 truncate">
            <Archive className={`w-4 h-4 shrink-0 ${activeTab === 'archive' ? 'text-white' : 'text-rose-400'}`} />
            {!isCollapsed && <span className="truncate">Archive</span>}
          </div>
          {!isCollapsed && archiveCount > 0 && (
            <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full font-bold tabular-nums ${
              activeTab === 'archive' ? 'bg-indigo-700 text-white' : 'bg-slate-800 text-slate-300'
            }`}>
              {archiveCount}
            </span>
          )}
        </button>

        {/* Controls row */}
        <div className={`flex items-center ${isCollapsed ? 'flex-col gap-2' : 'justify-between gap-1'}`}>
          {/* Audio toggle */}
          <button
            onClick={() => setSoundEnabled(!soundEnabled)}
            title={soundEnabled ? 'Audio alerts active' : 'Audio muted'}
            className={`p-2 rounded-lg border transition-colors ${
              soundEnabled
                ? 'bg-slate-900 text-emerald-400 border-slate-800 hover:bg-slate-850'
                : 'bg-slate-900/60 text-slate-500 border-slate-800 hover:text-slate-300'
            }`}
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          </button>

          {/* Switch to Top Nav */}
          <button
            onClick={onToggleNavPosition}
            title="Switch navigation to Top Bar"
            className="p-2 rounded-lg bg-slate-900 text-slate-400 hover:text-indigo-300 border border-slate-800 hover:border-slate-700 transition-colors"
          >
            <LayoutTemplate className="w-3.5 h-3.5" />
          </button>

          {/* Expand toggle when collapsed */}
          {isCollapsed && (
            <button
              onClick={() => setIsCollapsed(false)}
              title="Expand sidebar"
              className="p-2 rounded-lg bg-slate-900 text-slate-400 hover:text-white border border-slate-800 transition-colors"
            >
              <PanelLeft className="w-3.5 h-3.5" />
            </button>
          )}

          {/* Account Login / Profile button */}
          {isCollapsed ? (
            userEmail && (
              <button
                onClick={onGoogleLogout}
                title={`Signed in as ${userEmail}. Click to sign out.`}
                className="p-2 rounded-lg bg-emerald-950/60 text-emerald-300 border border-emerald-800/60 hover:bg-red-950/60 hover:text-red-300 hover:border-red-800/70 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            )
          ) : (
            userEmail ? (
              <button
                onClick={onGoogleLogout}
                title={`Signed in as ${userDisplayName || userEmail} (${userEmail}). Click to sign out.`}
                className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-emerald-950/60 text-emerald-300 border border-emerald-800/60 rounded-lg hover:bg-red-950/60 hover:text-red-200 hover:border-red-800/70 transition-colors truncate max-w-[125px] cursor-pointer group"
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
                <span className="truncate">{userDisplayName || userEmail.split('@')[0]}</span>
                <LogOut className="w-3 h-3 text-slate-400 group-hover:text-red-300 shrink-0" />
              </button>
            ) : (
              <button
                onClick={onGoogleLogin}
                title="Sign in with Google"
                className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-indigo-950/60 text-indigo-200 border border-indigo-700/60 rounded-lg hover:bg-indigo-900/70 transition-colors cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                <span>Sign In</span>
              </button>
            )
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile Top Header (Shows hamburger menu, Live Top Clock, and New button) */}
      <div className="md:hidden relative z-40 flex items-center justify-between px-3 sm:px-4 py-2 bg-slate-950/95 border-b border-slate-800 shrink-0 gap-2">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsMobileOpen(true)}
            className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300"
            title="Open navigation menu"
          >
            <Menu className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-1.5">
            <div className="w-6 h-6 rounded bg-indigo-600 flex items-center justify-center text-white shrink-0">
              <Calendar className="w-3.5 h-3.5" />
            </div>
            <span className="text-xs font-bold text-white hidden xs:inline">Chronos</span>
          </div>
        </div>

        {/* Live Task Timer + Top Clock in Mobile Header */}
        <div className="flex-1 flex items-center justify-center gap-1.5 min-w-0">
          {onPauseTaskTimer && onEndTaskTimer && onOpenProject && (
            <ActiveTaskHeaderClock
              compact={true}
              projectTasks={projectTasks}
              projects={projects}
              onPauseTaskTimer={onPauseTaskTimer}
              onEndTaskTimer={onEndTaskTimer}
              onPauseProjectRealtime={onPauseProjectRealtime}
              onEndProjectRealtime={onEndProjectRealtime}
              onOpenProject={onOpenProject}
            />
          )}
          {onPauseTimer && onRestartTimer && onResetTimer && onExtendTimer && onOpenTimer && (
            <ActiveTimerHeaderClock
              compact={true}
              timers={timers}
              onPauseTimer={onPauseTimer}
              onRestartTimer={onRestartTimer}
              onResetTimer={onResetTimer}
              onExtendTimer={onExtendTimer}
              onOpenTimer={onOpenTimer}
            />
          )}
          <TopClock
            compact={true}
            selectedTimezone={selectedTimezone}
          />
        </div>

        <div className="flex items-center gap-1.5">
          {notificationBellProps && <NotificationBell {...notificationBellProps} compact={true} />}
          {quickTodoTriggerProps && <QuickTodoTriggerButton {...quickTodoTriggerProps} compact={true} />}
          {quickNoteTriggerProps && <QuickNoteTriggerButton {...quickNoteTriggerProps} compact={true} />}
          {onOpenAiScheduler && (
            <button
              type="button"
              onClick={onOpenAiScheduler}
              title="AI Schedule Assistant"
              className={`p-1.5 rounded-lg border transition-colors ${
                isAiSchedulerOpen
                  ? 'bg-indigo-600 text-white border-indigo-500'
                  : 'bg-slate-900 text-indigo-300 border-slate-800 hover:text-white'
              }`}
            >
              <Bot className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            onClick={onOpenNewEvent}
            className="flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-indigo-600 text-white rounded-lg shadow-sm shadow-indigo-600/30"
          >
            <Plus className="w-3 h-3" />
            <span>New</span>
          </button>
        </div>
      </div>

      {/* Mobile Drawer Overlay */}
      {isMobileOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs"
            onClick={() => setIsMobileOpen(false)}
          />
          <div className="relative w-64 max-w-[80vw] h-full bg-slate-950 border-r border-slate-800 shadow-2xl z-10 flex flex-col">
            <div className="p-3 border-b border-slate-800 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-400 font-mono">MENU</span>
              <button
                onClick={() => setIsMobileOpen(false)}
                className="p-1 text-slate-400 hover:text-white rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              {sidebarContent}
            </div>
          </div>
        </div>
      )}

      {/* Desktop / Tablet Sidebar */}
      <aside
        className={`hidden md:flex flex-col h-full bg-slate-950/95 border-r border-slate-800/80 transition-all duration-200 shrink-0 ${
          isCollapsed ? 'w-16' : 'w-56 lg:w-60'
        }`}
      >
        {sidebarContent}
      </aside>
    </>
  );
};
