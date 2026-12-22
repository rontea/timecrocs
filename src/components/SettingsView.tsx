import React, { useState, useEffect, useRef } from 'react';
import {
  Globe,
  Tag,
  RefreshCw,
  Volume2,
  VolumeX,
  Sliders,
  Shield,
  Key,
  Download,
  Upload,
  Smartphone,
  Check,
  Copy,
  Plus,
  Trash2,
  Star,
  Clock,
  Database,
  Bell,
  Calendar,
  Layers,
  Sparkles,
  RotateCcw,
  PanelLeft,
  LayoutTemplate,
  Activity,
  Server,
  Cpu,
  AlertTriangle,
  FolderArchive,
  CheckCircle2,
  Filter,
  X,
  Mail,
  Zap,
  ExternalLink,
  CalendarDays,
  LayoutGrid,
  List,
  Table as TableIcon,
  Sun,
  Pencil,
  Eye,
  EyeOff,
  Info,
  Heart,
  Code2,
  Package,
  Search
} from 'lucide-react';
import { CustomTag, SoundType, SyncDataPayload, CalendarEvent, TaskItem, PromptItem, OutlookConfig, SuperAdminConfig } from '../types/index.js';
import { MAJOR_TIMEZONES, formatInTimezone, getTimezoneDstStatus } from '../utils/timezone.js';
import { playSound, getAudioVolume, setAudioVolume } from '../utils/sound.js';
import { encryptPayload, decryptPayload, generateP2PRoomCode } from '../utils/sync.js';
import { authFetch } from '../firebase/authFetch.js';
import { SuperAdminPanel } from './SuperAdminPanel.js';
import { ConfirmModal } from './ConfirmModal.js';
import { APP_INFO, OPEN_SOURCE_LIBRARIES, type OpenSourceLibraryCategory } from '../constants/appInfo.js';

export type SettingsSection = 'general' | 'timezone' | 'tags' | 'audio' | 'outlook' | 'storage' | 'sync' | 'diagnostics' | 'access_control' | 'about';
export type SettingsCategory = 'all' | 'appointments' | 'admin' | 'about';

interface SettingsViewProps {
  initialSection?: SettingsSection;
  selectedTimezone: string;
  onSelectTimezone: (tz: string) => void;
  tags: CustomTag[];
  onSaveTag: (tag: CustomTag) => void;
  onDeleteTag: (id: string) => Promise<boolean | void> | void;
  soundEnabled: boolean;
  setSoundEnabled: (val: boolean) => void;
  onExportCurrentData: () => SyncDataPayload;
  onImportData: (payload: SyncDataPayload) => void;
  userEmail: string | null;
  onGoogleLogin: () => void;
  onGoogleLogout: () => void;
  eventsCount: number;
  tasksCount: number;
  promptsCount: number;
  navPosition: 'left' | 'top';
  onSetNavPosition: (pos: 'left' | 'top') => void;
  onResetAllSettings?: (options?: { resetTags?: boolean }) => Promise<void> | void;
  onResetTagsToDefault?: () => Promise<void> | void;
  isCloudSynced?: boolean;
  firebaseProjectId?: string;
  onMigrateLocalToCloud?: () => Promise<{ migrated: boolean; itemCount: number }>;
  uid?: string | null;
  isSuperAdmin?: boolean;
  superAdminOnly?: boolean;
  superAdminConfig?: SuperAdminConfig | null;
  superAdminInitiallyUnlocked?: boolean;
  onSuperAdminConfigUpdated?: (config: SuperAdminConfig) => void;
  adminToken?: string | null;
  adminUsername?: string;
}

interface AdminStats {
  eventCount: number;
  taskCount: number;
  tagCount: number;
  promptCount: number;
  eventTagsCount: number;
  completedEventsCount: number;
  integrity: string;
  walMode: boolean;
  pageCount: number;
  pageSize: number;
  fileSizeBytes: number;
  uptimeSeconds: number;
  memoryUsage?: { rss: number; heapTotal: number; heapUsed: number };
  nodeVersion?: string;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  initialSection = 'general',
  selectedTimezone,
  onSelectTimezone,
  tags,
  onSaveTag,
  onDeleteTag,
  soundEnabled,
  setSoundEnabled,
  onExportCurrentData,
  onImportData,
  userEmail,
  onGoogleLogin,
  onGoogleLogout,
  eventsCount,
  tasksCount,
  promptsCount,
  navPosition,
  onSetNavPosition,
  onResetAllSettings,
  onResetTagsToDefault,
  isCloudSynced = false,
  firebaseProjectId,
  onMigrateLocalToCloud,
  uid = null,
  isSuperAdmin = false,
  superAdminOnly = false,
  superAdminConfig = null,
  superAdminInitiallyUnlocked = false,
  onSuperAdminConfigUpdated,
  adminToken = null,
  adminUsername = 'superadmin'
}) => {
  const isAdminSection = (sec: SettingsSection) =>
    sec === 'storage' || sec === 'sync' || sec === 'diagnostics' || sec === 'access_control';
  const safeInitialSection: SettingsSection =
    !isSuperAdmin && isAdminSection(initialSection) ? 'general' : initialSection;

  const [isMigratingCloud, setIsMigratingCloud] = useState<boolean>(false);
  const [activeCategory, setActiveCategory] = useState<SettingsCategory>('all');
  const [activeSection, setActiveSection] = useState<SettingsSection>(safeInitialSection);
  const [confirmActionModal, setConfirmActionModal] = useState<'purge_completed' | 'reset_tags' | null>(null);

  useEffect(() => {
    setActiveSection(!isSuperAdmin && isAdminSection(initialSection) ? 'general' : initialSection);
  }, [initialSection, isSuperAdmin]);

  // Set to Default Modal & Execution State
  const [isResetModalOpen, setIsResetModalOpen] = useState<boolean>(false);
  const [resetIncludeTags, setResetIncludeTags] = useState<boolean>(true);
  const [isResetting, setIsResetting] = useState<boolean>(false);

  const detectedSystemTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

  // Timezone search & state
  const [tzSearchQuery, setTzSearchQuery] = useState('');
  const [aboutSearchQuery, setAboutSearchQuery] = useState('');
  const [aboutLibCategory, setAboutLibCategory] = useState<'All' | OpenSourceLibraryCategory>('All');
  const [customTzInput, setCustomTzInput] = useState('');
  const [clockFormat, setClockFormat] = useState<'12h' | '24h'>(
    () => (localStorage.getItem('chronos_clock_format') as '12h' | '24h') || '12h'
  );
  const [nowDate, setNowDate] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNowDate(new Date()), 15000);
    const handleSyncClockFormat = (e: any) => {
      const nextFmt = e?.detail || (localStorage.getItem('chronos_clock_format') as '12h' | '24h') || '12h';
      setClockFormat(nextFmt === '24h' ? '24h' : '12h');
    };
    window.addEventListener('chronos_clock_format_changed', handleSyncClockFormat);
    window.addEventListener('chronos_settings_reset', handleSyncClockFormat);
    return () => {
      clearInterval(timer);
      window.removeEventListener('chronos_clock_format_changed', handleSyncClockFormat);
      window.removeEventListener('chronos_settings_reset', handleSyncClockFormat);
    };
  }, []);

  const handleSetClockFormat = (fmt: '12h' | '24h') => {
    setClockFormat(fmt);
    localStorage.setItem('chronos_clock_format', fmt);
    window.dispatchEvent(new CustomEvent('chronos_clock_format_changed', { detail: fmt }));
    setStatusMessage(
      fmt === '24h'
        ? 'Clock format switched to Military Time (24-Hour).'
        : 'Clock format switched to AM / PM (12-Hour).'
    );
  };

  // Default Appointment View Preference
  const [defaultAppointmentLayout, setDefaultAppointmentLayout] = useState<'split_agenda' | 'grid' | 'grouped' | 'table'>(
    () => (localStorage.getItem('chronos_appointments_layout') as any) || 'split_agenda'
  );

  const handleSetDefaultAppointmentLayout = (mode: 'split_agenda' | 'grid' | 'grouped' | 'table') => {
    setDefaultAppointmentLayout(mode);
    localStorage.setItem('chronos_appointments_layout', mode);
    window.dispatchEvent(new CustomEvent('chronos_appointments_layout_changed', { detail: mode }));
  };

  // Focus Spotlight Setup State
  const [showFocusSpotlight, setShowFocusSpotlightState] = useState<boolean>(() => {
    const stored = localStorage.getItem('chronos_show_focus_spotlight');
    return stored === null ? true : stored === 'true';
  });

  const [includeBirthdaysInSpotlight, setIncludeBirthdaysInSpotlightState] = useState<boolean>(() => {
    const stored = localStorage.getItem('chronos_spotlight_include_birthdays');
    return stored === null ? true : stored === 'true';
  });

  const handleToggleShowFocusSpotlight = (val: boolean) => {
    setShowFocusSpotlightState(val);
    localStorage.setItem('chronos_show_focus_spotlight', String(val));
    window.dispatchEvent(new CustomEvent('chronos_spotlight_settings_changed'));
  };

  const handleToggleIncludeBirthdaysInSpotlight = (val: boolean) => {
    setIncludeBirthdaysInSpotlightState(val);
    localStorage.setItem('chronos_spotlight_include_birthdays', String(val));
    window.dispatchEvent(new CustomEvent('chronos_spotlight_settings_changed'));
  };

  // Tag creation & edit state
  const tagFormRef = useRef<HTMLDivElement>(null);
  const tagNameInputRef = useRef<HTMLInputElement>(null);
  const [tagSearchQuery, setTagSearchQuery] = useState<string>('');
  const [hiddenQuickTagIds, setHiddenQuickTagIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('chronos_hidden_quick_tag_ids');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [editingTag, setEditingTag] = useState<Partial<CustomTag>>({
    name: '',
    color: '#6366F1',
    soundType: 'metallic_ding',
    notificationLeadMinutes: 15,
    priority: 'medium'
  });

  const handleToggleQuickBarTag = (tagId: string) => {
    setHiddenQuickTagIds(prev => {
      const next = prev.includes(tagId)
        ? prev.filter(id => id !== tagId)
        : [...prev, tagId];
      localStorage.setItem('chronos_hidden_quick_tag_ids', JSON.stringify(next));
      window.dispatchEvent(new CustomEvent('chronos_quick_tags_changed', { detail: next }));
      return next;
    });
  };

  // Master Volume State
  const [audioVolume, setAudioVolumeState] = useState<number>(() => Math.round(getAudioVolume() * 100));
  const [soundCategoryFilter, setSoundCategoryFilter] = useState<'all' | 'alert' | 'melodic' | 'calm' | 'subtle'>('all');
  const [notificationStatus, setNotificationStatus] = useState<NotificationPermission>(() => {
    return typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'default';
  });

  const handleVolumeChange = (newVal: number) => {
    setAudioVolumeState(newVal);
    setAudioVolume(newVal / 100);
  };

  const handleRequestNotification = async () => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      const res = await Notification.requestPermission();
      setNotificationStatus(res);
      if (res === 'granted') {
        new Notification('timecrocs Audio Alerts Active', {
          body: 'Browser desktop notifications are enabled for your upcoming appointments.'
        });
        playSound('executive_alert');
      }
    }
  };

  const soundOptions: { id: SoundType; label: string; category: 'alert' | 'melodic' | 'calm' | 'subtle'; desc: string }[] = [
    { id: 'metallic_ding', label: 'Metallic Ding', category: 'alert', desc: 'High-pitch crisp ring for urgent meetings' },
    { id: 'executive_alert', label: 'Executive Double Alert', category: 'alert', desc: 'Two-tone authoritative C5 to G5 chime' },
    { id: 'sonar_ping', label: 'Sonar Radar Ping', category: 'alert', desc: 'Resonant naval sonar pulse with acoustic decay' },
    { id: 'digital_pulse', label: 'Digital Cyber Pulse', category: 'alert', desc: 'Modern sci-fi UI confirmation blips' },
    { id: 'soft_bell', label: 'Soft Bell Chime', category: 'calm', desc: 'Gentle harmonic bell for everyday appointments' },
    { id: 'chime', label: 'Standard Triple Chime', category: 'melodic', desc: 'Warm 3-note ascending arpeggio (A4, C#5, E5)' },
    { id: 'marimba', label: 'Acoustic Marimba', category: 'melodic', desc: 'Warm woody 4-note chord (F4, A4, C5, E5)' },
    { id: 'celestial_harp', label: 'Celestial Harp', category: 'melodic', desc: 'Cascading 5-note glissando sweeping upwards' },
    { id: 'crystal_pulse', label: 'Crystal Pulse', category: 'calm', desc: 'Triple crystal resonant shimmer sequence' },
    { id: 'glass_ping', label: 'Glass Wine Ping', category: 'calm', desc: 'Ultra-pure 2.1kHz wine glass crystal clink' },
    { id: 'singing_bowl', label: 'Tibetan Singing Bowl', category: 'calm', desc: 'Resonant meditative bowl with warm harmonics' },
    { id: 'deep_gong', label: 'Deep Meditative Gong', category: 'calm', desc: 'Low bass acoustic gong swell with 2.5s decay' },
    { id: 'harbor_bell', label: 'Harbor Brass Bell', category: 'alert', desc: 'Deep brass church/harbor bell toll' },
    { id: 'subtle_click', label: 'Subtle Pop Click', category: 'subtle', desc: 'Minimalist unobtrusive tactile UI click' },
    { id: 'retro_synth', label: 'Retro 8-Bit Synth', category: 'melodic', desc: 'Arcade game 4-note cheerful sparkle jump' },
  ];

  const paletteColors = [
    '#EF4444', '#F97316', '#F59E0B', '#10B981', '#06B6D4',
    '#3B82F6', '#6366F1', '#8B5CF6', '#D946EF', '#EC4899',
  ];

  const resetEditingTagForm = () => {
    setEditingTag({
      name: '',
      color: '#10B981',
      soundType: 'soft_bell',
      notificationLeadMinutes: 10,
      priority: 'medium'
    });
  };

  const handleCreateTag = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = (editingTag.name || '').trim().replace(/^#+/, '');
    if (!cleanName) return;

    const isUpdate = Boolean(editingTag.id);
    const newTag: CustomTag = {
      id: editingTag.id || `tag-${Date.now()}`,
      name: cleanName,
      color: editingTag.color || '#6366F1',
      soundType: editingTag.soundType || 'metallic_ding',
      notificationLeadMinutes: editingTag.notificationLeadMinutes ?? 15,
      priority: editingTag.priority || 'medium'
    };

    onSaveTag(newTag);
    resetEditingTagForm();
    setStatusMessage(isUpdate ? `Updated quick tag "#${cleanName}".` : `Added quick tag "#${cleanName}".`);
  };

  const handleStartEditTag = (tag: CustomTag) => {
    setEditingTag({ ...tag });
    setStatusMessage('');
    tagFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    setTimeout(() => tagNameInputRef.current?.focus(), 80);
  };

  const handleDeleteTagItem = async (tag: CustomTag) => {
    const deleted = await onDeleteTag(tag.id);
    if (deleted === false) return;
    if (editingTag.id === tag.id) {
      resetEditingTagForm();
    }
    if (hiddenQuickTagIds.includes(tag.id)) {
      handleToggleQuickBarTag(tag.id);
    }
    setStatusMessage(`Moved tag "#${tag.name}" to Archive.`);
  };

  // Sync state
  const [passphrase, setPassphrase] = useState<string>('');
  const [p2pCode, setP2pCode] = useState<string>(generateP2PRoomCode());
  const [shareText, setShareText] = useState<string>('');
  const [importInput, setImportInput] = useState<string>('');
  const [copied, setCopied] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string>('');

  // Outlook Monitor Settings State
  const [outlookConfig, setOutlookConfig] = useState<OutlookConfig>({
    isConnected: false,
    accountEmail: '',
    accountName: 'Executive Outlook Monitor',
    pollIntervalSeconds: 60,
    soundAlert: true,
    soundType: 'executive_alert',
    filterUrgentOnly: false,
    autoExtractEvents: true
  });
  const [isSavingOutlook, setIsSavingOutlook] = useState<boolean>(false);

  const adminOrAuthFetch = async (input: RequestInfo | URL, init: RequestInit = {}) => {
    if (adminToken) {
      const headers = new Headers(init.headers);
      headers.set('Authorization', `Bearer ${adminToken}`);
      return fetch(input, { ...init, headers });
    }
    return authFetch(input, init);
  };

  const fetchOutlookSettings = async () => {
    try {
      const res = await authFetch('/api/outlook/settings');
      if (res.ok) {
        const data = await res.json();
        setOutlookConfig(data);
      }
    } catch (err) {
      console.warn('Failed to fetch outlook settings:', err);
    }
  };

  const handleUpdateOutlookConfig = async (partial: Partial<OutlookConfig>) => {
    setIsSavingOutlook(true);
    try {
      const res = await authFetch('/api/outlook/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(partial)
      });
      if (res.ok) {
        const saved = await res.json();
        setOutlookConfig(saved);
        setStatusMessage('Outlook monitoring settings updated.');
      }
    } catch (err: any) {
      setStatusMessage(`Failed to update Outlook settings: ${err.message}`);
    } finally {
      setIsSavingOutlook(false);
    }
  };

  // Admin SQLite Stats & Operations State
  const [adminStats, setAdminStats] = useState<AdminStats | null>(null);
  const [isLoadingStats, setIsLoadingStats] = useState<boolean>(false);
  const [isOptimizingDb, setIsOptimizingDb] = useState<boolean>(false);
  const [apiHealthStatus, setApiHealthStatus] = useState<Record<string, { ok: boolean; latencyMs: number }>>({});
  const [isTestingApis, setIsTestingApis] = useState<boolean>(false);

  const fetchAdminStats = async () => {
    setIsLoadingStats(true);
    try {
      const res = await adminOrAuthFetch('/api/admin/stats');
      if (res.ok) {
        const data = await res.json();
        setAdminStats(data);
      }
    } catch (err) {
      console.warn('Failed to fetch admin stats:', err);
    } finally {
      setIsLoadingStats(false);
    }
  };

  const handleOptimizeDatabase = async () => {
    setIsOptimizingDb(true);
    try {
      const res = await adminOrAuthFetch('/api/admin/optimize', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        setStatusMessage(data.message || 'Database vacuumed and index pages optimized successfully.');
        await fetchAdminStats();
      }
    } catch (err: any) {
      setStatusMessage(`Optimization error: ${err.message}`);
    } finally {
      setIsOptimizingDb(false);
    }
  };

  const handlePurgeCompleted = async () => {
    setConfirmActionModal(null);
    try {
      const res = await adminOrAuthFetch('/api/admin/purge-completed', { method: 'POST' });
      const data = await res.json();
      setStatusMessage(`Admin Purge Complete: Removed ${data.deletedCount} completed appointment(s).`);
      await fetchAdminStats();
    } catch (err: any) {
      setStatusMessage(`Purge error: ${err.message}`);
    }
  };

  const handleRunApiDiagnostics = async () => {
    setIsTestingApis(true);
    const endpoints = adminToken
      ? [
          { name: 'Admin Auth Status API', url: '/api/admin-auth/status' },
          { name: 'Admin Session API', url: '/api/admin-auth/me' },
          { name: 'Allowed Users API', url: '/api/super-admin/allowed-users' },
          { name: 'Admin Stats API', url: '/api/admin/stats' }
        ]
      : [
          { name: 'Events API', url: '/api/events' },
          { name: 'Tags API', url: '/api/tags' },
          { name: 'Tasks API', url: '/api/tasks' },
          { name: 'Prompts API', url: '/api/prompts' },
          { name: 'Admin Stats API', url: '/api/admin/stats' }
        ];

    const results: Record<string, { ok: boolean; latencyMs: number }> = {};
    for (const ep of endpoints) {
      const start = performance.now();
      try {
        const res = await adminOrAuthFetch(ep.url);
        const elapsed = Math.round(performance.now() - start);
        results[ep.name] = { ok: res.ok, latencyMs: elapsed };
      } catch {
        results[ep.name] = { ok: false, latencyMs: 999 };
      }
    }
    setApiHealthStatus(results);
    setIsTestingApis(false);
  };

  useEffect(() => {
    if (!superAdminOnly) {
      fetchOutlookSettings();
    }
  }, [superAdminOnly]);

  useEffect(() => {
    if (activeSection === 'outlook' && !superAdminOnly) {
      fetchOutlookSettings();
    }
    if (isSuperAdmin && (activeSection === 'storage' || activeSection === 'diagnostics')) {
      fetchAdminStats();
    }
    if (isSuperAdmin && activeSection === 'diagnostics') {
      handleRunApiDiagnostics();
    }
  }, [activeSection, isSuperAdmin, superAdminOnly]);

  const handleGenerateShareCode = () => {
    if (!passphrase.trim()) {
      setStatusMessage('Please enter a passphrase before generating a sync payload.');
      return;
    }
    const payload = onExportCurrentData();
    const encoded = encryptPayload(payload, passphrase);
    setShareText(encoded);
    setStatusMessage('Sync payload generated (basic XOR obfuscation — avoid storing highly sensitive secrets in shared links).');
  };

  const handleCopyShareText = () => {
    navigator.clipboard.writeText(shareText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleImportEncryptedPayload = () => {
    try {
      if (!importInput.trim()) return;
      const payload = decryptPayload(importInput.trim(), passphrase);
      onImportData(payload);
      setStatusMessage('Data successfully decrypted and merged into SQLite!');
      setImportInput('');
    } catch (err: any) {
      setStatusMessage(`Sync import failed: ${err.message}`);
    }
  };

  const handleDownloadBackup = () => {
    const payload = onExportCurrentData();
    const jsonStr = JSON.stringify(payload, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chronos_sqlite_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage('SQLite JSON backup file downloaded.');
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const payload = JSON.parse(text);
        onImportData(payload);
        setStatusMessage('SQLite JSON backup imported successfully.');
      } catch (err: any) {
        setStatusMessage(`File import error: ${err.message}`);
      }
    };
    reader.readAsText(file);
  };

  // General settings state
  const [defaultDuration, setDefaultDuration] = useState<number>(
    () => parseInt(localStorage.getItem('chronos_default_duration') || '30', 10)
  );
  const [weekStartDay, setWeekStartDay] = useState<'sunday' | 'monday'>(
    () => (localStorage.getItem('chronos_week_start') as 'sunday' | 'monday') || 'sunday'
  );

  const handleSetDefaultDuration = (d: number) => {
    setDefaultDuration(d);
    localStorage.setItem('chronos_default_duration', d.toString());
  };

  const handleSetWeekStartDay = (ws: 'sunday' | 'monday') => {
    setWeekStartDay(ws);
    localStorage.setItem('chronos_week_start', ws);
    window.dispatchEvent(new CustomEvent('chronos_settings_reset'));
  };

  const handleConfirmResetAll = async () => {
    setIsResetting(true);
    try {
      if (onResetAllSettings) {
        await onResetAllSettings({ resetTags: resetIncludeTags });
      } else {
        onSetNavPosition('left');
        onSelectTimezone(detectedSystemTz);
        setSoundEnabled(true);
        localStorage.setItem('chronos_nav_position', 'left');
        localStorage.setItem('chronos_default_tz', detectedSystemTz);
        localStorage.setItem('chronos_clock_format', '12h');
        localStorage.setItem('chronos_default_duration', '30');
        localStorage.setItem('chronos_week_start', 'sunday');
        setAudioVolume(0.8);
      }

      setClockFormat('12h');
      setDefaultDuration(30);
      setWeekStartDay('sunday');
      handleSetDefaultAppointmentLayout('split_agenda');
      handleToggleShowFocusSpotlight(true);
      handleToggleIncludeBirthdaysInSpotlight(true);
      setAudioVolumeState(80);
      setPassphrase('');
      setEditingTag({
        name: '',
        color: '#10B981',
        soundType: 'soft_bell',
        notificationLeadMinutes: 15,
        priority: 'medium'
      });

      window.dispatchEvent(new CustomEvent('chronos_clock_format_changed', { detail: '12h' }));
      window.dispatchEvent(new CustomEvent('chronos_settings_reset'));

      playSound('soft_bell');
      setStatusMessage(resetIncludeTags ? 'All settings and tags have been restored to defaults.' : 'All application settings have been restored to defaults.');
      setIsResetModalOpen(false);
    } catch (err: any) {
      setStatusMessage(`Reset error: ${err.message}`);
    } finally {
      setIsResetting(false);
    }
  };

  const handleResetGeneralDefaults = () => {
    onSetNavPosition('left');
    handleSetDefaultDuration(30);
    handleSetWeekStartDay('sunday');
    handleSetDefaultAppointmentLayout('split_agenda');
    handleToggleShowFocusSpotlight(true);
    handleToggleIncludeBirthdaysInSpotlight(true);
    window.dispatchEvent(new CustomEvent('chronos_settings_reset'));
    playSound('soft_bell');
    setStatusMessage('General & layout settings restored to defaults (Calendar & Agenda default, Spotlight enabled with Birthdays).');
  };

  const handleResetTimezoneDefaults = () => {
    onSelectTimezone(detectedSystemTz);
    handleSetClockFormat('12h');
    window.dispatchEvent(new CustomEvent('chronos_clock_format_changed', { detail: '12h' }));
    window.dispatchEvent(new CustomEvent('chronos_settings_reset'));
    playSound('soft_bell');
    setStatusMessage(`Timezone and clock format restored to defaults (${detectedSystemTz}, 12-Hour).`);
  };

  const handleResetAudioDefaults = () => {
    setSoundEnabled(true);
    handleVolumeChange(80);
    playSound('soft_bell');
    setStatusMessage('Audio alert settings restored to defaults (Audio Enabled, 80% volume).');
  };

  const handleResetTagsDefaults = async () => {
    setConfirmActionModal(null);
    if (onResetTagsToDefault) {
      await onResetTagsToDefault();
    }
    setEditingTag({
      name: '',
      color: '#10B981',
      soundType: 'soft_bell',
      notificationLeadMinutes: 15,
      priority: 'medium'
    });
    playSound('soft_bell');
    setStatusMessage('Appointment tags restored to default presets.');
  };

  const filteredTimezones = MAJOR_TIMEZONES.filter(tz =>
    tz.name.toLowerCase().includes(tzSearchQuery.toLowerCase()) ||
    tz.city.toLowerCase().includes(tzSearchQuery.toLowerCase()) ||
    tz.code.toLowerCase().includes(tzSearchQuery.toLowerCase())
  );

  // Grouped Settings Schema: Appointment Preferences, Admin Tasks & About App
  interface SectionMeta {
    id: SettingsSection;
    label: string;
    category: 'appointments' | 'admin' | 'about';
    categoryLabel: string;
    icon: React.ReactNode;
    description: string;
  }

  const allSections: SectionMeta[] = [
    // --- Category: Appointment Preferences ---
    {
      id: 'general',
      label: 'General & Layout',
      category: 'appointments',
      categoryLabel: 'Appointment Preference',
      icon: <Sliders className="w-4 h-4" />,
      description: 'Sidebar navigation position, week starting day, and default appointment duration.'
    },
    {
      id: 'timezone',
      label: 'Timezone & Regional',
      category: 'appointments',
      categoryLabel: 'Appointment Preference',
      icon: <Globe className="w-4 h-4" />,
      description: 'Default scheduling timezone, 12h/24h clock display, and global business timezones.'
    },
    {
      id: 'tags',
      label: 'Quick Tags & Alerts',
      category: 'appointments',
      categoryLabel: 'Appointment Preference',
      icon: <Tag className="w-4 h-4" />,
      description: 'Add, edit, delete, and organize Quick Capture #tags, colors, priorities, and notification chimes.'
    },
    {
      id: 'audio',
      label: 'Audio & Sound Chimes',
      category: 'appointments',
      categoryLabel: 'Appointment Preference',
      icon: <Volume2 className="w-4 h-4" />,
      description: '15 procedural Web Audio alert chimes, master volume slider, and browser desktop notifications.'
    },
    {
      id: 'outlook',
      label: 'Outlook Email Monitor',
      category: 'appointments',
      categoryLabel: 'Appointment Preference',
      icon: <Mail className="w-4 h-4 text-sky-400" />,
      description: 'Activate real-time Outlook inbox monitoring, alert chimes for incoming emails, and polling cadence.'
    },

    // --- Category: Admin & System Tasks ---
    {
      id: 'storage',
      label: 'Database & Storage',
      category: 'admin',
      categoryLabel: 'Admin Task',
      icon: <Database className="w-4 h-4 text-emerald-400" />,
      description: 'SQLite live table records, memory footprint, database vacuum/optimization, and maintenance.'
    },
    {
      id: 'sync',
      label: 'Backup, Export & Sync',
      category: 'admin',
      categoryLabel: 'Admin Task',
      icon: <RefreshCw className="w-4 h-4 text-amber-400" />,
      description: 'Offline JSON snapshots, passphrase-obfuscated P2P data sync, and Google Drive backup.'
    },
    {
      id: 'diagnostics',
      label: 'System & API Diagnostics',
      category: 'admin',
      categoryLabel: 'Admin Task',
      icon: <Activity className="w-4 h-4 text-purple-400" />,
      description: 'Live backend API health monitor, Node runtime specs, SQLite WAL integrity, and system audit report.'
    },
    ...(isSuperAdmin
      ? [
          {
            id: 'access_control' as SettingsSection,
            label: 'Access Control (Users)',
            category: 'admin' as const,
            categoryLabel: 'Admin Task',
            icon: <Shield className="w-4 h-4 text-amber-400" />,
            description: 'Super Admin console to approve Gmail accounts for Google Login and rotate Super Admin credentials.'
          }
        ]
      : []),

    // --- Category: Application & Info ---
    {
      id: 'about',
      label: 'About App',
      category: 'about',
      categoryLabel: 'Application & Info',
      icon: <Info className="w-4 h-4 text-sky-400" />,
      description: 'Software version, rontea creator links, sponsorship support, contact info, and open-source libraries.'
    }
  ];

  const scopedSections = superAdminOnly
    ? allSections.filter(s => s.category === 'admin' && (initialSection === 'access_control' || s.id !== 'access_control'))
    : isSuperAdmin
      ? allSections
      : allSections.filter(s => s.category === 'appointments' || s.category === 'about');

  const appointmentSections = scopedSections.filter(s => s.category === 'appointments');
  const adminSections = scopedSections.filter(s => s.category === 'admin');
  const aboutSections = scopedSections.filter(s => s.category === 'about');

  const visibleSections = activeCategory === 'all'
    ? scopedSections
    : scopedSections.filter(s => s.category === activeCategory);

  const activeSectionMeta = scopedSections.find(s => s.id === activeSection) || scopedSections[0];
  const nowIso = nowDate.toISOString();
  const activeDstStatus = getTimezoneDstStatus(selectedTimezone, nowDate);

  return (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100 overflow-hidden">
      {/* Settings Top Header with Category Filter */}
      <div className="px-4 sm:px-6 py-3.5 bg-slate-900/70 border-b border-slate-800 shrink-0 backdrop-blur-md">
        <div className="w-full px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-indigo-950/80 border border-indigo-800 text-indigo-400">
                <Sliders className="w-4 h-4" />
              </div>
              <h1 className="text-base sm:text-lg font-bold tracking-tight text-white">
                {superAdminOnly ? 'Admin & Storage Tasks' : 'Application Settings'}
              </h1>
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {superAdminOnly
                ? 'Database health & maintenance, backup & sync, and backend API diagnostics.'
                : isSuperAdmin
                  ? 'Organized into Appointment Preferences and Admin & Storage Maintenance Tasks.'
                  : 'Configure your workspace layout, timezone, appointment tags, sound chimes, and email alerts.'}
            </p>
          </div>

          {/* Top Actions: Category Filter (when Admin sections present) + Set to Default */}
          {!superAdminOnly && (
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {adminSections.length > 0 && (
              <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs shadow-inner">
                <button
                  onClick={() => setActiveCategory('all')}
                  className={`px-3 py-1.5 rounded-lg font-medium transition-all flex items-center gap-1.5 ${
                    activeCategory === 'all'
                      ? 'bg-slate-800 text-white shadow-xs'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                  }`}
                >
                  <Filter className="w-3 h-3" />
                  <span>All ({scopedSections.length})</span>
                </button>

                <button
                  onClick={() => {
                    setActiveCategory('appointments');
                    if (activeSectionMeta.category !== 'appointments') {
                      setActiveSection('general');
                    }
                  }}
                  className={`px-3 py-1.5 rounded-lg font-medium transition-all flex items-center gap-1.5 ${
                    activeCategory === 'appointments'
                      ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/30 font-semibold'
                      : 'text-slate-400 hover:text-indigo-300 hover:bg-slate-900'
                  }`}
                >
                  <Calendar className="w-3 h-3 text-indigo-300" />
                  <span>Appointments ({appointmentSections.length})</span>
                </button>

                <button
                  onClick={() => {
                    setActiveCategory('admin');
                    if (activeSectionMeta.category !== 'admin') {
                      setActiveSection('storage');
                    }
                  }}
                  className={`px-3 py-1.5 rounded-lg font-medium transition-all flex items-center gap-1.5 ${
                    activeCategory === 'admin'
                      ? 'bg-amber-600 text-white shadow-sm shadow-amber-600/30 font-semibold'
                      : 'text-slate-400 hover:text-amber-300 hover:bg-slate-900'
                  }`}
                >
                  <Shield className="w-3 h-3 text-amber-300" />
                  <span>Admin Tasks ({adminSections.length})</span>
                </button>

                <button
                  onClick={() => {
                    setActiveCategory('about');
                    if (activeSectionMeta.category !== 'about') {
                      setActiveSection('about');
                    }
                  }}
                  className={`px-3 py-1.5 rounded-lg font-medium transition-all flex items-center gap-1.5 ${
                    activeCategory === 'about'
                      ? 'bg-sky-600 text-white shadow-sm shadow-sky-600/30 font-semibold'
                      : 'text-slate-400 hover:text-sky-300 hover:bg-slate-900'
                  }`}
                >
                  <Info className="w-3 h-3 text-sky-300" />
                  <span>About ({aboutSections.length})</span>
                </button>
              </div>
            )}

            {/* Set to Default Global Trigger */}
            <button
              type="button"
              onClick={() => setIsResetModalOpen(true)}
              className="px-3.5 py-1.5 rounded-xl border border-indigo-500/50 bg-indigo-950/50 hover:bg-indigo-900/60 hover:border-indigo-400 text-indigo-200 hover:text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-all active:scale-95 group"
              title="Set application settings to default values"
            >
              <RotateCcw className="w-3.5 h-3.5 text-indigo-400 group-hover:-rotate-45 transition-transform" />
              <span>Set to Default</span>
            </button>
          </div>
          )}
        </div>
      </div>

      {/* Main Settings Body */}
      <div className="flex-1 flex flex-col md:flex-row overflow-hidden w-full px-4 sm:px-6 lg:px-8">
        {/* Navigation Sidebar: Categorized with Clear Group Headers */}
        <aside className="w-full md:w-64 border-b md:border-b-0 md:border-r border-slate-800/90 bg-slate-900/40 p-2 sm:p-4 shrink-0 overflow-x-auto md:overflow-y-auto scrollbar-none">
          <nav className="flex md:flex-col gap-4">
            {/* GROUP 1: APPOINTMENTS & SCHEDULING */}
            {!superAdminOnly && (activeCategory === 'all' || activeCategory === 'appointments') && (
              <div className="space-y-1">
                <div className="hidden md:flex items-center justify-between px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-indigo-400/90 font-mono">
                  <span className="flex items-center gap-1.5">
                    <Calendar className="w-3 h-3" />
                    <span>Appointment Settings</span>
                  </span>
                  <span className="text-[9px] px-1.5 py-0.2 rounded bg-indigo-950/70 border border-indigo-800/60 text-indigo-300">
                    {appointmentSections.length}
                  </span>
                </div>

                <div className="flex md:flex-col gap-1">
                  {appointmentSections.map(section => {
                    const isActive = activeSection === section.id;
                    return (
                      <button
                        key={section.id}
                        onClick={() => {
                          setActiveSection(section.id);
                          setStatusMessage('');
                        }}
                        className={`flex items-center justify-between px-3 py-2 text-xs font-medium rounded-lg transition-all whitespace-nowrap text-left ${
                          isActive
                            ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/30 font-semibold'
                            : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <span className={isActive ? 'text-white' : 'text-slate-400'}>{section.icon}</span>
                          <span>{section.label}</span>
                        </div>
                        {isActive && <div className="w-1.5 h-1.5 rounded-full bg-white hidden md:block" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Visual Divider between Groups */}
            {!superAdminOnly && adminSections.length > 0 && activeCategory === 'all' && (
              <div className="hidden md:block my-1 border-t border-slate-800/80" />
            )}

            {/* GROUP 2: ADMIN & SYSTEM TASKS */}
            {adminSections.length > 0 && (activeCategory === 'all' || activeCategory === 'admin') && (
              <div className="space-y-1">
                <div className="hidden md:flex items-center justify-between px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-400/90 font-mono">
                  <span className="flex items-center gap-1.5">
                    <Shield className="w-3 h-3 text-amber-400" />
                    <span>Admin & Storage Tasks</span>
                  </span>
                  <span className="text-[9px] px-1.5 py-0.2 rounded bg-amber-950/70 border border-amber-800/60 text-amber-300">
                    {adminSections.length}
                  </span>
                </div>

                <div className="flex md:flex-col gap-1">
                  {adminSections.map(section => {
                    const isActive = activeSection === section.id;
                    return (
                      <button
                        key={section.id}
                        onClick={() => {
                          setActiveSection(section.id);
                          setStatusMessage('');
                        }}
                        className={`flex items-center justify-between px-3 py-2 text-xs font-medium rounded-lg transition-all whitespace-nowrap text-left ${
                          isActive
                            ? 'bg-amber-600 text-white shadow-sm shadow-amber-600/30 font-semibold'
                            : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <span className={isActive ? 'text-white' : 'text-slate-400'}>{section.icon}</span>
                          <span>{section.label}</span>
                        </div>
                        {isActive && <div className="w-1.5 h-1.5 rounded-full bg-white hidden md:block" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Visual Divider before About App */}
            {!superAdminOnly && aboutSections.length > 0 && activeCategory === 'all' && (
              <div className="hidden md:block my-1 border-t border-slate-800/80" />
            )}

            {/* GROUP 3: APPLICATION & INFO */}
            {!superAdminOnly && aboutSections.length > 0 && (activeCategory === 'all' || activeCategory === 'about') && (
              <div className="space-y-1">
                <div className="hidden md:flex items-center justify-between px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-sky-400/90 font-mono">
                  <span className="flex items-center gap-1.5">
                    <Info className="w-3 h-3 text-sky-400" />
                    <span>Application &amp; Info</span>
                  </span>
                  <span className="text-[9px] px-1.5 py-0.2 rounded bg-sky-950/70 border border-sky-800/60 text-sky-300">
                    {aboutSections.length}
                  </span>
                </div>

                <div className="flex md:flex-col gap-1">
                  {aboutSections.map(section => {
                    const isActive = activeSection === section.id;
                    return (
                      <button
                        key={section.id}
                        onClick={() => {
                          setActiveSection(section.id);
                          setStatusMessage('');
                        }}
                        className={`flex items-center justify-between px-3 py-2 text-xs font-medium rounded-lg transition-all whitespace-nowrap text-left ${
                          isActive
                            ? 'bg-sky-600 text-white shadow-sm shadow-sky-600/30 font-semibold'
                            : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <span className={isActive ? 'text-white' : 'text-slate-400'}>{section.icon}</span>
                          <span>{section.label}</span>
                        </div>
                        {isActive && <div className="w-1.5 h-1.5 rounded-full bg-white hidden md:block" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </nav>
        </aside>

        {/* Settings Content Area */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          {/* Active Category & Section Header Banner */}
          <div className="pb-3 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 mb-1">
                {activeSectionMeta.category === 'appointments' ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-indigo-950 text-indigo-300 border border-indigo-800 font-mono">
                    <Calendar className="w-2.5 h-2.5" />
                    <span>Appointment Preference</span>
                  </span>
                ) : activeSectionMeta.category === 'admin' ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-amber-950 text-amber-300 border border-amber-800 font-mono">
                    <Shield className="w-2.5 h-2.5 text-amber-400" />
                    <span>Admin & Storage Task</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-sky-950 text-sky-300 border border-sky-800 font-mono">
                    <Info className="w-2.5 h-2.5 text-sky-400" />
                    <span>Application &amp; Info</span>
                  </span>
                )}
              </div>
              <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                <span>{activeSectionMeta.label}</span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {activeSectionMeta.description}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeSection === 'general' && (
                <button
                  type="button"
                  onClick={handleResetGeneralDefaults}
                  className="px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-700/80 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white transition-colors flex items-center gap-1.5"
                  title="Reset General & Layout settings to defaults"
                >
                  <RotateCcw className="w-3 h-3 text-indigo-400" />
                  <span>Reset General Defaults</span>
                </button>
              )}

              {activeSection === 'timezone' && (
                <button
                  type="button"
                  onClick={handleResetTimezoneDefaults}
                  className="px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-700/80 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white transition-colors flex items-center gap-1.5"
                  title="Reset Timezone and Clock format to system default"
                >
                  <RotateCcw className="w-3 h-3 text-indigo-400" />
                  <span>Reset Timezone Defaults</span>
                </button>
              )}

              {activeSection === 'tags' && (
                <button
                  type="button"
                  onClick={() => setConfirmActionModal('reset_tags')}
                  className="px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-700/80 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white transition-colors flex items-center gap-1.5"
                  title="Restore default appointment tags"
                >
                  <RotateCcw className="w-3 h-3 text-indigo-400" />
                  <span>Restore Default Tags</span>
                </button>
              )}

              {activeSection === 'audio' && (
                <button
                  type="button"
                  onClick={handleResetAudioDefaults}
                  className="px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-700/80 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white transition-colors flex items-center gap-1.5"
                  title="Reset sound alert and volume settings to defaults"
                >
                  <RotateCcw className="w-3 h-3 text-indigo-400" />
                  <span>Reset Audio Defaults</span>
                </button>
              )}

              {statusMessage && (
                <div className="px-3 py-1.5 rounded-lg bg-emerald-950/80 border border-emerald-800 text-emerald-300 text-xs flex items-center gap-2 animate-fade-in">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>{statusMessage}</span>
                </div>
              )}
            </div>
          </div>

          {/* =========================================================================
              SECTION 1: GENERAL & SCHEDULING (Appointment Preference)
              ========================================================================= */}
          {activeSection === 'general' && (
            <div className="space-y-6 max-w-4xl">
              <div className="space-y-4">
                {/* Navigation Placement Setting */}
                <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-xs font-bold text-slate-200">Navigation Placement</h3>
                      <p className="text-[11px] text-slate-400">Position navigation controls on the left sidebar or along the top bar.</p>
                    </div>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-indigo-950 text-indigo-300 border border-indigo-800">
                      Active: {navPosition === 'left' ? 'Left Sidebar' : 'Top Bar'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => onSetNavPosition('left')}
                      className={`p-3 rounded-xl border text-left transition-all flex items-start gap-3 ${
                        navPosition === 'left'
                          ? 'bg-indigo-950/40 border-indigo-500 shadow-sm ring-1 ring-indigo-500/40'
                          : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div className={`p-2 rounded-lg ${navPosition === 'left' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400'}`}>
                        <PanelLeft className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white flex items-center gap-1.5">
                          <span>Left Sidebar</span>
                          {navPosition === 'left' && <Check className="w-3.5 h-3.5 text-indigo-400" />}
                        </div>
                        <p className="text-[10px] text-slate-400 mt-0.5">
                          Modern vertical sidebar navigation with collapsible rail and quick action shortcuts.
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => onSetNavPosition('top')}
                      className={`p-3 rounded-xl border text-left transition-all flex items-start gap-3 ${
                        navPosition === 'top'
                          ? 'bg-indigo-950/40 border-indigo-500 shadow-sm ring-1 ring-indigo-500/40'
                          : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div className={`p-2 rounded-lg ${navPosition === 'top' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400'}`}>
                        <LayoutTemplate className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white flex items-center gap-1.5">
                          <span>Top Navigation Bar</span>
                          {navPosition === 'top' && <Check className="w-3.5 h-3.5 text-indigo-400" />}
                        </div>
                        <p className="text-[10px] text-slate-400 mt-0.5">
                          Classic horizontal navigation bar positioned along the top of the viewport.
                        </p>
                      </div>
                    </button>
                  </div>
                </div>

                {/* Default Appointment View Setting */}
                <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-xs font-bold text-slate-200">Default Appointment View</h3>
                      <p className="text-[11px] text-slate-400">Select your preferred default layout style when opening the Appointments section.</p>
                    </div>
                    <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-indigo-950 text-indigo-300 border border-indigo-800 font-semibold">
                      {defaultAppointmentLayout === 'split_agenda' && 'Calendar & Agenda'}
                      {defaultAppointmentLayout === 'grid' && 'Grid Cards'}
                      {defaultAppointmentLayout === 'grouped' && 'Grouped Schedule'}
                      {defaultAppointmentLayout === 'table' && 'Compact Table'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => handleSetDefaultAppointmentLayout('split_agenda')}
                      className={`p-3 rounded-xl border text-left transition-all flex flex-col justify-between gap-2.5 ${
                        defaultAppointmentLayout === 'split_agenda'
                          ? 'bg-indigo-950/50 border-indigo-500 shadow-sm ring-1 ring-indigo-500/40'
                          : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between w-full mb-1">
                          <div className="flex items-center gap-1.5">
                            <CalendarDays className="w-4 h-4 text-blue-400 shrink-0" />
                            <span className="text-xs font-bold text-white">Calendar & Agenda</span>
                          </div>
                          {defaultAppointmentLayout === 'split_agenda' && <Check className="w-3.5 h-3.5 text-indigo-400 shrink-0" />}
                        </div>
                        <p className="text-[10px] text-slate-400 leading-snug">
                          Interactive mini calendar, chronological daily feed & spotlight inspector.
                        </p>
                      </div>
                      <span className="text-[9px] font-mono font-bold text-indigo-300 bg-indigo-950/90 px-2 py-0.5 rounded-full border border-indigo-700/80 w-fit">
                        Recommended (Default)
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSetDefaultAppointmentLayout('grid')}
                      className={`p-3 rounded-xl border text-left transition-all flex flex-col justify-between gap-2.5 ${
                        defaultAppointmentLayout === 'grid'
                          ? 'bg-indigo-950/50 border-indigo-500 shadow-sm ring-1 ring-indigo-500/40'
                          : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between w-full mb-1">
                          <div className="flex items-center gap-1.5">
                            <LayoutGrid className="w-4 h-4 text-indigo-400 shrink-0" />
                            <span className="text-xs font-bold text-white">Grid Cards</span>
                          </div>
                          {defaultAppointmentLayout === 'grid' && <Check className="w-3.5 h-3.5 text-indigo-400 shrink-0" />}
                        </div>
                        <p className="text-[10px] text-slate-400 leading-snug">
                          Multi-column grid overview of full appointment cards.
                        </p>
                      </div>
                      <span className="text-[9px] font-mono text-slate-400 bg-slate-900 px-2 py-0.5 rounded-full border border-slate-800 w-fit">
                        Cards Grid
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSetDefaultAppointmentLayout('grouped')}
                      className={`p-3 rounded-xl border text-left transition-all flex flex-col justify-between gap-2.5 ${
                        defaultAppointmentLayout === 'grouped'
                          ? 'bg-indigo-950/50 border-indigo-500 shadow-sm ring-1 ring-indigo-500/40'
                          : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between w-full mb-1">
                          <div className="flex items-center gap-1.5">
                            <List className="w-4 h-4 text-amber-400 shrink-0" />
                            <span className="text-xs font-bold text-white">Schedule</span>
                          </div>
                          {defaultAppointmentLayout === 'grouped' && <Check className="w-3.5 h-3.5 text-indigo-400 shrink-0" />}
                        </div>
                        <p className="text-[10px] text-slate-400 leading-snug">
                          Grouped sections for Today, Tomorrow, and Upcoming schedule.
                        </p>
                      </div>
                      <span className="text-[9px] font-mono text-slate-400 bg-slate-900 px-2 py-0.5 rounded-full border border-slate-800 w-fit">
                        Timeline
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSetDefaultAppointmentLayout('table')}
                      className={`p-3 rounded-xl border text-left transition-all flex flex-col justify-between gap-2.5 ${
                        defaultAppointmentLayout === 'table'
                          ? 'bg-indigo-950/50 border-indigo-500 shadow-sm ring-1 ring-indigo-500/40'
                          : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between w-full mb-1">
                          <div className="flex items-center gap-1.5">
                            <TableIcon className="w-4 h-4 text-emerald-400 shrink-0" />
                            <span className="text-xs font-bold text-white">Compact Table</span>
                          </div>
                          {defaultAppointmentLayout === 'table' && <Check className="w-3.5 h-3.5 text-indigo-400 shrink-0" />}
                        </div>
                        <p className="text-[10px] text-slate-400 leading-snug">
                          High-density tabular list view for rapid data scanning.
                        </p>
                      </div>
                      <span className="text-[9px] font-mono text-slate-400 bg-slate-900 px-2 py-0.5 rounded-full border border-slate-800 w-fit">
                        Tabular View
                      </span>
                    </button>
                  </div>
                </div>

                {/* Focus Spotlight Setup Card */}
                <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
                    <div className="flex items-center gap-2">
                      <div className="p-1.5 rounded-lg bg-indigo-950 text-indigo-400 border border-indigo-800">
                        <Zap className="w-4 h-4 text-amber-400 fill-amber-400" />
                      </div>
                      <div>
                        <h3 className="text-xs font-bold text-slate-200">Focus Spotlight Setup</h3>
                        <p className="text-[11px] text-slate-400 font-sans">Configure focus hero spotlight cards and customize birthday event inclusion rules.</p>
                      </div>
                    </div>
                    <span className={`text-[10px] font-mono px-2.5 py-0.5 rounded-full font-semibold border ${
                      showFocusSpotlight
                        ? 'bg-emerald-950/80 text-emerald-300 border-emerald-800'
                        : 'bg-slate-800 text-slate-400 border-slate-700'
                    }`}>
                      {showFocusSpotlight ? 'Spotlight Enabled' : 'Spotlight Disabled'}
                    </span>
                  </div>

                  <div className="space-y-3">
                    {/* Toggle 1: Show Focus Spotlight Hero Card */}
                    <div className="flex items-center justify-between p-3 rounded-xl bg-slate-950/60 border border-slate-800/80 gap-3">
                      <div>
                        <div className="text-xs font-bold text-white flex items-center gap-1.5">
                          <span>Show Focus Spotlight Hero Card</span>
                        </div>
                        <p className="text-[10px] text-slate-400 mt-0.5 max-w-xl">
                          Highlight your next focus appointment prominently at the top of the grid dashboard.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleShowFocusSpotlight(!showFocusSpotlight)}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                          showFocusSpotlight ? 'bg-indigo-600' : 'bg-slate-800'
                        }`}
                      >
                        <span
                          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                            showFocusSpotlight ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    {/* Toggle 2: Include Birthday Events in Focus Spotlight */}
                    <div className="flex items-center justify-between p-3 rounded-xl bg-slate-950/60 border border-slate-800/80 gap-3">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-white">Include Birthday Events in Focus Spotlight</span>
                          <span className="text-[9px] font-mono font-bold text-indigo-300 bg-indigo-950 px-2 py-0.2 rounded-full border border-indigo-800/60">
                            Enabled by Default
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-400 mt-0.5 max-w-xl">
                          Allows upcoming birthdays (🎂) to trigger the Next Focus Spotlight hero card. Turn off if you prefer spotlighting work meetings and appointments exclusively.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleIncludeBirthdaysInSpotlight(!includeBirthdaysInSpotlight)}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                          includeBirthdaysInSpotlight ? 'bg-indigo-600' : 'bg-slate-800'
                        }`}
                      >
                        <span
                          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                            includeBirthdaysInSpotlight ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Default Duration */}
                <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-4">
                  <div>
                    <h3 className="text-xs font-bold text-slate-200">Default Appointment Duration</h3>
                    <p className="text-[11px] text-slate-400">Pre-selected duration when booking new appointments or capturing items.</p>
                  </div>
                  <select
                    value={defaultDuration}
                    onChange={(e) => handleSetDefaultDuration(parseInt(e.target.value, 10))}
                    className="px-3 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-white font-mono focus:outline-none"
                  >
                    <option value={15}>15 Minutes</option>
                    <option value={25}>25 Minutes (Pomodoro)</option>
                    <option value={30}>30 Minutes</option>
                    <option value={45}>45 Minutes</option>
                    <option value={60}>60 Minutes (1 Hour)</option>
                  </select>
                </div>

                {/* Time Display Format (AM/PM vs Military Time) */}
                <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h3 className="text-xs font-bold text-slate-200 flex items-center gap-2">
                      <Clock className="w-3.5 h-3.5 text-indigo-400" />
                      <span>Time Display Format (AM / PM vs Military)</span>
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Choose between standard 12-hour AM / PM clocks and 24-hour military time across schedules and header clocks.
                    </p>
                  </div>
                  <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800 shrink-0 self-start sm:self-auto">
                    <button
                      type="button"
                      onClick={() => handleSetClockFormat('12h')}
                      className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                        clockFormat === '12h' ? 'bg-indigo-600 text-white font-semibold' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      AM / PM (12h)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSetClockFormat('24h')}
                      className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                        clockFormat === '24h' ? 'bg-indigo-600 text-white font-semibold' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Military (24h)
                    </button>
                  </div>
                </div>

                {/* Week Start Day */}
                <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-4">
                  <div>
                    <h3 className="text-xs font-bold text-slate-200">Week Starts On</h3>
                    <p className="text-[11px] text-slate-400">First day of the week displayed on the grid calendar view.</p>
                  </div>
                  <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800">
                    <button
                      onClick={() => handleSetWeekStartDay('sunday')}
                      className={`px-3 py-1 text-xs font-medium rounded transition-colors ${
                        weekStartDay === 'sunday' ? 'bg-indigo-600 text-white font-semibold' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Sunday
                    </button>
                    <button
                      onClick={() => handleSetWeekStartDay('monday')}
                      className={`px-3 py-1 text-xs font-medium rounded transition-colors ${
                        weekStartDay === 'monday' ? 'bg-indigo-600 text-white font-semibold' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Monday
                    </button>
                  </div>
                </div>

                {/* Reset to Factory Defaults Card */}
                <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4 mt-2">
                  <div className="space-y-0.5">
                    <h3 className="text-xs font-bold text-slate-200 flex items-center gap-2">
                      <RotateCcw className="w-3.5 h-3.5 text-indigo-400" />
                      <span>Set All Preferences to Default</span>
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Revert navigation layout, default durations, detected local timezone, 12h clock, and audio alerts back to original defaults.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsResetModalOpen(true)}
                    className="px-3.5 py-1.5 text-xs font-semibold bg-indigo-600/90 hover:bg-indigo-600 text-white rounded-lg transition-colors flex items-center gap-1.5 shadow-sm whitespace-nowrap self-start sm:self-auto"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Set to Default...</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* =========================================================================
              SECTION 2: TIMEZONE & REGIONAL (Appointment Preference)
              ========================================================================= */}
          {activeSection === 'timezone' && (
            <div className="space-y-6 max-w-4xl">
              {/* Current Active Timezone Highlight & Primary Selector Card */}
              <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-indigo-950/60 via-slate-900 to-slate-950 border border-indigo-700/60 shadow-lg space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 bg-indigo-600 text-white rounded-xl shadow-md shrink-0">
                      <Globe className="w-5 h-5 text-white" />
                    </div>
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-300 font-mono flex items-center gap-1.5">
                        <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                        <span>Current App Default Timezone</span>
                      </div>
                      <div className="text-base sm:text-lg font-bold text-white font-mono flex flex-wrap items-center gap-2 mt-0.5">
                        <span>{selectedTimezone}</span>
                        <span className="text-xs font-normal text-slate-300">
                          ({MAJOR_TIMEZONES.find(t => t.code === selectedTimezone)?.city || (selectedTimezone === detectedSystemTz ? 'System Local' : 'Custom')})
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 self-start sm:self-auto text-right">
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-mono block">Current Local Time</span>
                      <span className="text-sm sm:text-base font-bold font-mono text-indigo-300 tabular-nums">
                        {formatInTimezone(nowIso, selectedTimezone, clockFormat)}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        onSelectTimezone(detectedSystemTz);
                        setStatusMessage(`Auto-detected local timezone set to ${detectedSystemTz}`);
                        playSound('soft_bell');
                      }}
                      className="px-3 py-1.5 rounded-xl border border-indigo-500/60 bg-indigo-900/60 hover:bg-indigo-800 text-indigo-200 hover:text-white text-xs font-semibold flex items-center gap-1.5 transition-all shadow-xs shrink-0"
                      title={`Auto-detect browser timezone (${detectedSystemTz})`}
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                      <span>Auto-Detect ({detectedSystemTz})</span>
                    </button>
                  </div>
                </div>

                {/* Daylight Saving Time (DST) Status Bar */}
                <div className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                  activeDstStatus.isDst
                    ? 'bg-amber-950/35 border-amber-700/60'
                    : 'bg-slate-950/70 border-slate-800/90'
                }`}>
                  <div className="flex items-center gap-2.5">
                    <div className={`p-1.5 rounded-lg border shrink-0 ${
                      activeDstStatus.isDst
                        ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                        : 'bg-slate-900 border-slate-700/80 text-indigo-300'
                    }`}>
                      <Sun className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-white">
                          Daylight Saving Time (DST):{' '}
                          <span className={activeDstStatus.isDst ? 'text-amber-300' : 'text-emerald-300'}>
                            {activeDstStatus.isDst ? 'Yes — Currently Active' : 'No — Not on Daylight Saving Time'}
                          </span>
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {activeDstStatus.isDst
                          ? `${activeDstStatus.longName} (${activeDstStatus.shortName}) is shifted +${activeDstStatus.dstShiftMinutes}m ahead of Standard Time.`
                          : activeDstStatus.observesDst
                            ? `${activeDstStatus.longName} (${activeDstStatus.shortName}) observes DST seasonally and is currently on Standard Time.`
                            : `${activeDstStatus.longName} (${activeDstStatus.shortName}) stays on Standard Time year-round (does not observe DST).`}
                      </p>
                    </div>
                  </div>
                  <div className="text-[11px] font-mono text-slate-300 tabular-nums shrink-0 pl-9 sm:pl-0">
                    {activeDstStatus.shortName} ({activeDstStatus.offsetLabel})
                  </div>
                </div>

                {/* Primary Timezone Dropdown Selector */}
                <div className="pt-2 border-t border-indigo-900/50 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <label className="text-xs font-semibold text-slate-300 whitespace-nowrap shrink-0 flex items-center gap-1.5">
                    <span>Change Default Timezone:</span>
                  </label>
                  <select
                    value={selectedTimezone}
                    onChange={(e) => {
                      const newTz = e.target.value;
                      onSelectTimezone(newTz);
                      setStatusMessage(`Timezone updated to ${newTz}`);
                      playSound('soft_bell');
                    }}
                    className="flex-1 px-3.5 py-2 text-xs font-mono bg-slate-950 border border-indigo-800/80 rounded-xl text-white focus:outline-none focus:border-indigo-400 focus:ring-1 focus:ring-indigo-400 shadow-inner"
                  >
                    <optgroup label="System / Detected">
                      <option value={detectedSystemTz}>
                        Auto-Detected System Timezone ({detectedSystemTz})
                      </option>
                    </optgroup>
                    <optgroup label="Global Timezones Directory">
                      {MAJOR_TIMEZONES.map(tz => (
                        <option key={tz.code} value={tz.code}>
                          {tz.code} — {tz.city} ({tz.offset})
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>

                {/* Quick Selection Pills */}
                <div className="pt-1 flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] uppercase tracking-wider text-slate-400 font-mono font-bold mr-1">Quick Select:</span>
                  {[
                    { code: 'Asia/Manila', label: 'Manila (PST +8)' },
                    { code: 'America/New_York', label: 'New York (EST)' },
                    { code: 'America/Los_Angeles', label: 'Pacific (PST)' },
                    { code: 'Europe/London', label: 'London (GMT)' },
                    { code: 'Asia/Tokyo', label: 'Tokyo (JST)' },
                    { code: 'UTC', label: 'UTC' }
                  ].map(item => {
                    const isActive = selectedTimezone === item.code;
                    return (
                      <button
                        key={item.code}
                        type="button"
                        onClick={() => {
                          onSelectTimezone(item.code);
                          setStatusMessage(`Timezone updated to ${item.code}`);
                          playSound('soft_bell');
                        }}
                        className={`px-2.5 py-1 text-[11px] font-mono rounded-lg transition-all border ${
                          isActive
                            ? 'bg-indigo-600 text-white border-indigo-400 font-semibold shadow-xs'
                            : 'bg-slate-900/80 text-slate-300 border-slate-800 hover:border-slate-700 hover:text-white'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Time Format Switcher */}
              <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-xs font-bold text-slate-200">Time Display Format</h3>
                  <p className="text-[11px] text-slate-400">
                    Switch between 12-hour (AM / PM) and 24-hour military time. Current preview:{' '}
                    <span className="font-mono text-indigo-300 tabular-nums">
                      {formatInTimezone(nowIso, selectedTimezone, clockFormat)}
                    </span>
                  </p>
                </div>
                <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800 shrink-0 self-start sm:self-auto">
                  <button
                    type="button"
                    onClick={() => handleSetClockFormat('12h')}
                    className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                      clockFormat === '12h' ? 'bg-indigo-600 text-white font-semibold' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    12-Hour (AM / PM)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetClockFormat('24h')}
                    className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                      clockFormat === '24h' ? 'bg-indigo-600 text-white font-semibold' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    24-Hour (Military)
                  </button>
                </div>
              </div>

              {/* Custom IANA Timezone Field */}
              <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-bold text-slate-200">Enter Custom IANA Timezone</h3>
                    <p className="text-[11px] text-slate-400">For specific unlisted regional timezones (e.g. Europe/Zurich, Asia/Taipei, Pacific/Honolulu).</p>
                  </div>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!customTzInput.trim()) return;
                    try {
                      // Validate timezone using Intl
                      new Intl.DateTimeFormat('en-US', { timeZone: customTzInput.trim() });
                      onSelectTimezone(customTzInput.trim());
                      setStatusMessage(`Custom timezone set to ${customTzInput.trim()}`);
                      playSound('soft_bell');
                      setCustomTzInput('');
                    } catch {
                      setStatusMessage(`Invalid timezone string: "${customTzInput.trim()}". Please use valid IANA format (Area/Location).`);
                    }
                  }}
                  className="flex items-center gap-2 pt-1"
                >
                  <input
                    type="text"
                    placeholder="e.g. Europe/Zurich, Asia/Taipei, America/Chicago"
                    value={customTzInput}
                    onChange={(e) => setCustomTzInput(e.target.value)}
                    className="flex-1 px-3 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-white font-mono placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                  />
                  <button
                    type="submit"
                    disabled={!customTzInput.trim()}
                    className="px-3.5 py-1.5 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white rounded-lg transition-colors shadow-xs shrink-0"
                  >
                    Apply Custom TZ
                  </button>
                </form>
              </div>

              {/* Major Global Timezones Directory Grid */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 font-mono flex items-center gap-2">
                    <Globe className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Browse Global Timezone Directory ({filteredTimezones.length} Zones)</span>
                  </h3>
                  <div className="relative w-48 sm:w-64">
                    <input
                      type="text"
                      placeholder="Search city, code or offset..."
                      value={tzSearchQuery}
                      onChange={(e) => setTzSearchQuery(e.target.value)}
                      className="w-full px-2.5 py-1 text-xs bg-slate-900 border border-slate-800 rounded-lg text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-96 overflow-y-auto pr-1">
                  {filteredTimezones.map(tz => {
                    const isSelected = selectedTimezone === tz.code;
                    const tzDst = getTimezoneDstStatus(tz.code, nowDate);
                    return (
                      <button
                        key={tz.code}
                        type="button"
                        onClick={() => {
                          onSelectTimezone(tz.code);
                          setStatusMessage(`Default timezone changed to ${tz.code} (${tz.city})`);
                          playSound('soft_bell');
                        }}
                        className={`p-3 rounded-xl border text-left transition-all flex flex-col justify-between gap-2 ${
                          isSelected
                            ? 'bg-indigo-950/70 border-indigo-500 ring-1 ring-indigo-500 shadow-md'
                            : 'bg-slate-900/60 border-slate-800 hover:border-slate-700 hover:bg-slate-850'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-white flex items-center gap-1.5">
                            <span>{tz.city}</span>
                            {isSelected && <Check className="w-3.5 h-3.5 text-indigo-400" />}
                          </span>
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 shrink-0">
                            {tzDst.offsetLabel}
                          </span>
                        </div>

                        <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono">
                          <span className="truncate max-w-[125px]">{tz.code}</span>
                          <span className="text-indigo-300 font-semibold tabular-nums">
                            {formatInTimezone(nowIso, tz.code, clockFormat)}
                          </span>
                        </div>

                        <div className="text-[10px] font-mono flex items-center justify-between border-t border-slate-800/70 pt-1.5">
                          <span className={tzDst.isDst ? 'text-amber-300' : 'text-slate-400'}>
                            {tzDst.isDst ? 'DST Active' : tzDst.observesDst ? 'Standard Time' : 'No DST'}
                          </span>
                          <span className="text-slate-500">{tzDst.shortName}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* =========================================================================
              SECTION 3: QUICK TAGS & APPOINTMENT ALERTS (Appointment Preference)
              ========================================================================= */}
          {activeSection === 'tags' && (
            <div className="space-y-6 max-w-4xl">
              {/* Quick Capture Bar Preview */}
              <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
                      <span>Quick Capture Bar Shortcuts</span>
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Pinned tags appear as 1-click <span className="font-mono text-slate-300">#tag</span> shortcuts in the Quick Capture bar across the workspace.
                    </p>
                  </div>
                  <span className="text-[10px] font-mono text-indigo-300 bg-indigo-950/70 border border-indigo-800/60 px-2 py-0.5 rounded tabular-nums">
                    {tags.filter(t => !hiddenQuickTagIds.includes(t.id)).length} of {tags.length} Active in Quick Bar
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {tags.filter(t => !hiddenQuickTagIds.includes(t.id)).length > 0 ? (
                    tags
                      .filter(t => !hiddenQuickTagIds.includes(t.id))
                      .map(t => (
                        <span
                          key={t.id}
                          className="px-2 py-0.5 rounded text-[11px] font-medium bg-slate-950 text-slate-200 border border-slate-700/70 flex items-center gap-1.5"
                        >
                          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: t.color }} />
                          <span>#{t.name}</span>
                        </span>
                      ))
                  ) : (
                    <span className="text-[11px] text-slate-500 italic">
                      No quick tags pinned. Click &ldquo;Quick Bar&rdquo; on any tag below to show it here.
                    </span>
                  )}
                </div>
              </div>

              {/* Add / Edit Quick Tag Card */}
              <div
                ref={tagFormRef}
                className={`p-4 rounded-xl bg-slate-900 border space-y-4 transition-colors ${
                  editingTag.id ? 'border-indigo-500/80 ring-1 ring-indigo-500/20' : 'border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 font-mono flex items-center gap-1.5">
                    {editingTag.id ? (
                      <>
                        <Pencil className="w-3.5 h-3.5 text-amber-400" />
                        <span>Edit Quick Tag</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-3.5 h-3.5 text-indigo-400" />
                        <span>Add New Quick Tag</span>
                      </>
                    )}
                  </h3>

                  {editingTag.id && (
                    <button
                      type="button"
                      onClick={resetEditingTagForm}
                      className="px-2.5 py-1 text-[11px] font-medium rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors flex items-center gap-1"
                    >
                      <X className="w-3 h-3" />
                      <span>Cancel Edit</span>
                    </button>
                  )}
                </div>

                <form onSubmit={handleCreateTag} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-300">Quick Tag Name</label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-500">#</span>
                        <input
                          ref={tagNameInputRef}
                          type="text"
                          placeholder="e.g. Personal, Client Demo, Strategy"
                          value={editingTag.name || ''}
                          onChange={(e) => setEditingTag({ ...editingTag, name: e.target.value })}
                          className="w-full pl-6 pr-3 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-300">Priority Level</label>
                      <select
                        value={editingTag.priority || 'medium'}
                        onChange={(e) => setEditingTag({ ...editingTag, priority: e.target.value as any })}
                        className="w-full px-3 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                      >
                        <option value="low">Low Priority</option>
                        <option value="medium">Medium Priority</option>
                        <option value="high">High Priority</option>
                        <option value="urgent">Urgent</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-300">Notification Lead Time</label>
                      <select
                        value={editingTag.notificationLeadMinutes ?? 15}
                        onChange={(e) => setEditingTag({ ...editingTag, notificationLeadMinutes: parseInt(e.target.value, 10) })}
                        className="w-full px-3 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-white font-mono focus:outline-none focus:border-indigo-500"
                      >
                        <option value={0}>At start of appointment</option>
                        <option value={5}>5 minutes before</option>
                        <option value={10}>10 minutes before</option>
                        <option value={15}>15 minutes before</option>
                        <option value={30}>30 minutes before</option>
                        <option value={60}>1 hour before</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-300">Assigned Audio Alert</label>
                      <div className="flex items-center gap-2">
                        <select
                          value={editingTag.soundType || 'soft_bell'}
                          onChange={(e) => setEditingTag({ ...editingTag, soundType: e.target.value as any })}
                          className="flex-1 px-3 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                        >
                          {soundOptions.map(s => (
                            <option key={s.id} value={s.id}>{s.label}</option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => playSound(editingTag.soundType || 'soft_bell')}
                          className="px-2.5 py-1.5 text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg border border-slate-700 transition-colors flex items-center gap-1 shrink-0"
                          title="Preview Audio"
                        >
                          <Volume2 className="w-3.5 h-3.5 text-indigo-400" />
                          <span>Test</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Tag Color Picker */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-semibold text-slate-300">Tag Accent Color</label>
                    <div className="flex items-center gap-2 flex-wrap">
                      {paletteColors.map(c => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setEditingTag({ ...editingTag, color: c })}
                          className={`w-6 h-6 rounded-full border-2 transition-transform ${
                            editingTag.color === c ? 'scale-110 border-white' : 'border-transparent hover:scale-105'
                          }`}
                          style={{ backgroundColor: c }}
                          title={`Select ${c}`}
                        />
                      ))}
                      <label className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300 cursor-pointer hover:border-slate-700">
                        <input
                          type="color"
                          value={editingTag.color || '#6366F1'}
                          onChange={(e) => setEditingTag({ ...editingTag, color: e.target.value })}
                          className="w-4 h-4 rounded border-none bg-transparent cursor-pointer p-0"
                        />
                        <span>{editingTag.color || '#6366F1'}</span>
                      </label>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2">
                    {editingTag.id && (
                      <button
                        type="button"
                        onClick={resetEditingTagForm}
                        className="px-3.5 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg transition-colors"
                      >
                        Cancel
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={!editingTag.name?.trim()}
                      className="px-4 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white rounded-lg transition-colors flex items-center gap-1.5 shadow-sm shadow-indigo-600/30"
                    >
                      {editingTag.id ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                      <span>{editingTag.id ? 'Update Quick Tag' : 'Add Quick Tag'}</span>
                    </button>
                  </div>
                </form>
              </div>

              {/* Active Tags Directory */}
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 font-mono">
                    Manage Quick Tags ({tags.length})
                  </h3>

                  {tags.length > 0 && (
                    <input
                      type="text"
                      placeholder="Filter quick tags..."
                      value={tagSearchQuery}
                      onChange={e => setTagSearchQuery(e.target.value)}
                      className="w-full sm:w-56 px-2.5 py-1 text-xs bg-slate-900 border border-slate-800 rounded-lg text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                    />
                  )}
                </div>

                {tags.length === 0 ? (
                  <div className="p-6 rounded-xl bg-slate-900/50 border border-slate-800 text-center space-y-2">
                    <p className="text-xs text-slate-400">No quick tags configured yet. Add your first tag above or restore presets.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {tags
                      .filter(tag =>
                        !tagSearchQuery.trim() ||
                        tag.name.toLowerCase().includes(tagSearchQuery.trim().toLowerCase()) ||
                        tag.priority.toLowerCase().includes(tagSearchQuery.trim().toLowerCase())
                      )
                      .map(tag => {
                        const isBeingEdited = editingTag.id === tag.id;
                        const isInQuickBar = !hiddenQuickTagIds.includes(tag.id);
                        return (
                          <div
                            key={tag.id}
                            className={`p-3.5 rounded-xl bg-slate-900 border flex items-center justify-between gap-3 group transition-colors ${
                              isBeingEdited
                                ? 'border-indigo-500 ring-1 ring-indigo-500/30'
                                : 'border-slate-800 hover:border-slate-700'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span className="w-3.5 h-3.5 rounded-full shrink-0 shadow-sm" style={{ backgroundColor: tag.color }} />
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-white flex items-center gap-2 flex-wrap">
                                  <span className="truncate">#{tag.name}</span>
                                  <span className="text-[9px] uppercase px-1.5 py-0.2 rounded font-mono bg-slate-800 text-slate-300">
                                    {tag.priority}
                                  </span>
                                </div>
                                <div className="text-[10px] text-slate-400 font-mono mt-0.5 flex items-center gap-1.5 flex-wrap">
                                  <span>{tag.soundType}</span>
                                  <span>•</span>
                                  <span>{tag.notificationLeadMinutes}m lead</span>
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleToggleQuickBarTag(tag.id)}
                                className={`px-2 py-1 rounded-lg text-[10px] font-mono border transition-colors flex items-center gap-1 ${
                                  isInQuickBar
                                    ? 'bg-indigo-950/70 border-indigo-700/70 text-indigo-300 hover:bg-indigo-900/70'
                                    : 'bg-slate-950 border-slate-800 text-slate-500 hover:text-slate-300'
                                }`}
                                title={isInQuickBar ? 'Shown in Quick Capture bar (click to hide)' : 'Hidden from Quick Capture bar (click to show)'}
                              >
                                {isInQuickBar ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                                <span className="hidden xl:inline">{isInQuickBar ? 'Quick' : 'Hidden'}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => playSound(tag.soundType)}
                                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
                                title="Preview Chime"
                              >
                                <Volume2 className="w-3.5 h-3.5 text-indigo-400" />
                              </button>

                              <button
                                type="button"
                                onClick={() => handleStartEditTag(tag)}
                                className={`p-1.5 rounded-lg transition-colors ${
                                  isBeingEdited
                                    ? 'bg-indigo-600 text-white'
                                    : 'bg-slate-800 hover:bg-indigo-600/80 text-slate-300 hover:text-white'
                                }`}
                                title="Edit Quick Tag"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>

                              <button
                                type="button"
                                onClick={() => void handleDeleteTagItem(tag)}
                                className="p-1.5 rounded-lg bg-slate-800/70 hover:bg-red-950 text-slate-400 hover:text-red-400 transition-colors"
                                title="Delete Tag (Moves to Archive)"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* =========================================================================
              SECTION 4: AUDIO & SOUND CHIMES (Appointment Preference)
              ========================================================================= */}
          {activeSection === 'audio' && (
            <div className="space-y-6 max-w-4xl">
              {/* Master Volume & Browser Notification Control */}
              <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h3 className="text-xs font-bold text-white flex items-center gap-2">
                      <Volume2 className="w-4 h-4 text-indigo-400" />
                      <span>Synthesizer Master Volume</span>
                    </h3>
                    <p className="text-[11px] text-slate-400">Controls procedural oscillator amplitude and audio notification chime levels.</p>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => setSoundEnabled(!soundEnabled)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors flex items-center gap-1.5 ${
                        soundEnabled
                          ? 'bg-emerald-950/60 text-emerald-300 border-emerald-800 hover:bg-emerald-900/60'
                          : 'bg-slate-800 text-slate-400 border-slate-700'
                      }`}
                    >
                      {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-emerald-400" /> : <VolumeX className="w-3.5 h-3.5" />}
                      <span>{soundEnabled ? 'Audio Active' : 'Muted'}</span>
                    </button>

                    <button
                      onClick={() => playSound('executive_alert')}
                      className="px-3 py-1.5 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Test Chime</span>
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-4 pt-1">
                  <span className="text-[11px] font-mono text-slate-400">0%</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={audioVolume}
                    onChange={(e) => handleVolumeChange(parseInt(e.target.value, 10))}
                    className="flex-1 accent-indigo-500 h-1.5 bg-slate-950 rounded-lg cursor-pointer"
                  />
                  <span className="text-xs font-bold font-mono text-indigo-400 w-10 text-right">{audioVolume}%</span>
                </div>
              </div>

              {/* Desktop Browser Notifications Permission */}
              <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-xs font-bold text-slate-200">Browser Desktop Push Notifications</h3>
                  <p className="text-[11px] text-slate-400">Receive alert banners with synthesized chimes before scheduled meetings.</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`text-[10px] font-mono px-2 py-0.5 rounded border capitalize ${
                    notificationStatus === 'granted'
                      ? 'bg-emerald-950 text-emerald-300 border-emerald-800'
                      : 'bg-slate-950 text-slate-400 border-slate-800'
                  }`}>
                    {notificationStatus}
                  </span>
                  {notificationStatus !== 'granted' ? (
                    <button
                      onClick={handleRequestNotification}
                      className="px-3 py-1.5 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition-colors shadow-xs"
                    >
                      Enable Push
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        new Notification('timecrocs Alert Test', {
                          body: 'Meeting scheduled in 15 minutes: Quarterly Strategy Review.'
                        });
                        playSound('executive_alert');
                      }}
                      className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg transition-colors flex items-center gap-1.5"
                    >
                      <Bell className="w-3.5 h-3.5 text-indigo-400" />
                      <span>Test Alert</span>
                    </button>
                  )}
                </div>
              </div>

              {/* 15 Procedural Audio Chimes Soundboard */}
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-1">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 font-mono">
                      Procedural Chime Soundboard ({soundOptions.length} Sound Options)
                    </h3>
                    <p className="text-[11px] text-slate-400">Zero-latency synthesizers using Web Audio API oscillators.</p>
                  </div>

                  {/* Category Filter Tabs */}
                  <div className="flex items-center gap-1 bg-slate-900 p-0.5 rounded-lg border border-slate-800 text-[11px] overflow-x-auto scrollbar-none">
                    {(['all', 'alert', 'melodic', 'calm', 'subtle'] as const).map(cat => (
                      <button
                        key={cat}
                        onClick={() => setSoundCategoryFilter(cat)}
                        className={`px-2.5 py-1 rounded capitalize whitespace-nowrap transition-colors ${
                          soundCategoryFilter === cat ? 'bg-indigo-600 text-white font-semibold' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {cat === 'all' ? 'All (15)' : cat}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {soundOptions
                    .filter(s => soundCategoryFilter === 'all' || s.category === soundCategoryFilter)
                    .map(s => (
                      <div
                        key={s.id}
                        className="p-3.5 bg-slate-900 border border-slate-800 hover:border-slate-700 rounded-xl flex flex-col justify-between gap-3 shadow-xs group transition-all"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-1">
                            <h4 className="text-xs font-semibold text-white group-hover:text-indigo-300 transition-colors">
                              {s.label}
                            </h4>
                            <span className="text-[9px] uppercase tracking-wider px-1.5 py-0.2 rounded font-mono bg-slate-800 text-slate-400">
                              {s.category}
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-400 line-clamp-2 leading-relaxed">
                            {s.desc}
                          </p>
                        </div>

                        <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between">
                          <span className="text-[10px] font-mono text-slate-500">ID: {s.id}</span>
                          <button
                            onClick={() => playSound(s.id)}
                            className="px-2.5 py-1 text-xs bg-slate-800 hover:bg-indigo-600 text-slate-200 hover:text-white rounded-lg transition-colors flex items-center gap-1.5 shrink-0 shadow-xs"
                          >
                            <Volume2 className="w-3 h-3 text-indigo-400 group-hover:text-white" />
                            <span>Preview</span>
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          )}

          {/* =========================================================================
              SECTION: OUTLOOK EMAIL MONITOR (Appointment Preference & Integration)
              ========================================================================= */}
          {activeSection === 'outlook' && (
            <div className="space-y-6 max-w-4xl">
              {/* Activation Hero Card */}
              <div className={`p-5 rounded-2xl border transition-all ${
                outlookConfig.isConnected
                  ? 'bg-sky-950/30 border-sky-600/50 ring-1 ring-sky-500/20'
                  : 'bg-slate-900 border-slate-800'
              }`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5">
                    <div className={`p-3 rounded-xl ${
                      outlookConfig.isConnected ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-400'
                    }`}>
                      <Mail className="w-6 h-6" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm sm:text-base font-bold text-white">
                          Outlook Mailbox Monitoring
                        </h3>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider ${
                          outlookConfig.isConnected
                            ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                            : 'bg-slate-800 text-slate-400'
                        }`}>
                          {outlookConfig.isConnected ? 'Connected & Active' : 'Deactivated / Offline'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-1 max-w-xl leading-relaxed">
                        Continuous background radar for incoming emails. Triggers immediate audible alerts, system notifications, and permits 1-click conversion of email invitations into calendar appointments.
                      </p>
                      {outlookConfig.isConnected && outlookConfig.accountEmail && (
                        <div className="text-[11px] text-sky-400 font-mono mt-1.5 flex items-center gap-1.5">
                          <Check className="w-3.5 h-3.5" />
                          <span>Monitoring mailbox: {outlookConfig.accountEmail}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Toggle button */}
                  <div className="flex items-center gap-2 self-start sm:self-auto">
                    <button
                      type="button"
                      disabled={isSavingOutlook}
                      onClick={async () => {
                        const nextState = !outlookConfig.isConnected;
                        await handleUpdateOutlookConfig({ isConnected: nextState });
                        if (nextState) {
                          playSound('executive_alert');
                        }
                      }}
                      className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 shadow-sm transition-all active:scale-95 ${
                        outlookConfig.isConnected
                          ? 'bg-red-950/60 hover:bg-red-900/60 text-red-300 border border-red-800/80'
                          : 'bg-sky-600 hover:bg-sky-500 text-white shadow-sky-600/30'
                      }`}
                    >
                      <Zap className={`w-3.5 h-3.5 ${isSavingOutlook ? 'animate-spin' : ''}`} />
                      <span>{outlookConfig.isConnected ? 'Deactivate Monitor' : 'Activate Monitor'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Cadence and Polling Interval Settings */}
              <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-bold text-slate-200">Email Check Polling Interval</h3>
                    <p className="text-[11px] text-slate-400">Frequency of background inbox scans for new notifications.</p>
                  </div>
                  <select
                    value={outlookConfig.pollIntervalSeconds || 60}
                    onChange={e => handleUpdateOutlookConfig({ pollIntervalSeconds: parseInt(e.target.value, 10) })}
                    className="px-3 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-white font-mono focus:outline-none focus:border-sky-500"
                  >
                    <option value={15}>Every 15 Seconds (Real-time)</option>
                    <option value={30}>Every 30 Seconds</option>
                    <option value={60}>Every 1 Minute (Standard)</option>
                    <option value={120}>Every 2 Minutes</option>
                    <option value={300}>Every 5 Minutes (Battery Saver)</option>
                  </select>
                </div>

                {/* Sound Chime Selection for Incoming Emails */}
                <div className="pt-3 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-xs font-bold text-slate-200">Incoming Email Alert Chime</h3>
                    <p className="text-[11px] text-slate-400">Audible notification sound played when a new Outlook email arrives.</p>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={outlookConfig.soundType || 'executive_alert'}
                      onChange={e => {
                        const newSound = e.target.value as SoundType;
                        handleUpdateOutlookConfig({ soundType: newSound });
                        playSound(newSound);
                      }}
                      className="px-3 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-white font-mono focus:outline-none focus:border-sky-500"
                    >
                      {soundOptions.map(opt => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label} ({opt.category})
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => playSound(outlookConfig.soundType || 'executive_alert')}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-400"
                      title="Test Email Sound"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Urgent Only Filter Checkbox */}
                <div className="pt-3 border-t border-slate-800 flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-bold text-slate-200">Urgent & High-Importance Filter Only</h3>
                    <p className="text-[11px] text-slate-400">Only sound alarms for emails marked with High Importance or containing urgent keywords.</p>
                  </div>

                  <input
                    type="checkbox"
                    checked={Boolean(outlookConfig.filterUrgentOnly)}
                    onChange={e => handleUpdateOutlookConfig({ filterUrgentOnly: e.target.checked })}
                    className="w-4 h-4 rounded text-sky-600 bg-slate-950 border-slate-700 accent-sky-500 focus:ring-sky-500"
                  />
                </div>

                {/* Auto Extract Appointments Checkbox */}
                <div className="pt-3 border-t border-slate-800 flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-bold text-slate-200">Auto-Detect Meeting Invitations</h3>
                    <p className="text-[11px] text-slate-400">Automatically suggest "Convert to Calendar Appointment" actions for meeting emails.</p>
                  </div>

                  <input
                    type="checkbox"
                    checked={Boolean(outlookConfig.autoExtractEvents)}
                    onChange={e => handleUpdateOutlookConfig({ autoExtractEvents: e.target.checked })}
                    className="w-4 h-4 rounded text-sky-600 bg-slate-950 border-slate-700 accent-sky-500 focus:ring-sky-500"
                  />
                </div>
              </div>

              {/* Direct Link to Outlook Monitor Hub */}
              {!superAdminOnly && (
                <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-bold text-white flex items-center gap-2">
                      <Mail className="w-4 h-4 text-sky-400" />
                      <span>View Live Outlook Notification Hub</span>
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Switch to the dedicated Outlook Monitor page to review received notifications and schedule calendar appointments.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      const event = new CustomEvent('chronos_switch_tab', { detail: 'outlook' });
                      window.dispatchEvent(event);
                    }}
                    className="px-3.5 py-1.5 text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white rounded-lg transition-colors flex items-center gap-1.5"
                  >
                    <span>Open Outlook Page</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* =========================================================================
              SECTION 5: DATABASE & STORAGE (Admin Task)
              ========================================================================= */}
          {activeSection === 'storage' && (
            <div className="space-y-6 max-w-4xl">
              {/* Admin Actions Bar */}
              <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <h3 className="text-xs font-bold text-white flex items-center gap-2">
                    <Database className="w-4 h-4 text-emerald-400" />
                    <span>SQLite Storage Operations</span>
                  </h3>
                  <p className="text-[11px] text-slate-400">Perform database vacuuming, page defragmentation, and integrity verification.</p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={fetchAdminStats}
                    disabled={isLoadingStats}
                    className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg transition-colors flex items-center gap-1.5"
                  >
                    <RotateCcw className={`w-3.5 h-3.5 ${isLoadingStats ? 'animate-spin' : ''}`} />
                    <span>Refresh Stats</span>
                  </button>

                  <button
                    onClick={handleOptimizeDatabase}
                    disabled={isOptimizingDb}
                    className="px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white rounded-lg transition-colors flex items-center gap-1.5 shadow-sm shadow-emerald-600/30"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{isOptimizingDb ? 'Optimizing...' : 'Vacuum & Optimize'}</span>
                  </button>
                </div>
              </div>

              {/* Real-time Table Record Counters */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3.5 bg-slate-900 border border-slate-800 rounded-xl space-y-1">
                  <span className="text-slate-400 font-medium">Calendar Events</span>
                  <div className="text-lg font-bold font-mono text-white tabular-nums">
                    {adminStats ? adminStats.eventCount : eventsCount}
                  </div>
                  <span className="text-[10px] text-indigo-400 font-mono">table: events</span>
                </div>

                <div className="p-3.5 bg-slate-900 border border-slate-800 rounded-xl space-y-1">
                  <span className="text-slate-400 font-medium">Kanban Tasks</span>
                  <div className="text-lg font-bold font-mono text-white tabular-nums">
                    {adminStats ? adminStats.taskCount : tasksCount}
                  </div>
                  <span className="text-[10px] text-amber-400 font-mono">table: tasks</span>
                </div>

                <div className="p-3.5 bg-slate-900 border border-slate-800 rounded-xl space-y-1">
                  <span className="text-slate-400 font-medium">Custom Tags</span>
                  <div className="text-lg font-bold font-mono text-white tabular-nums">
                    {adminStats ? adminStats.tagCount : tags.length}
                  </div>
                  <span className="text-[10px] text-emerald-400 font-mono">table: tags</span>
                </div>

                <div className="p-3.5 bg-slate-900 border border-slate-800 rounded-xl space-y-1">
                  <span className="text-slate-400 font-medium">Prompt Templates</span>
                  <div className="text-lg font-bold font-mono text-white tabular-nums">
                    {adminStats ? adminStats.promptCount : promptsCount}
                  </div>
                  <span className="text-[10px] text-purple-400 font-mono">table: prompts</span>
                </div>
              </div>

              {/* Database Storage Specs & File Health */}
              <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 font-mono flex items-center gap-1.5">
                  <Server className="w-3.5 h-3.5 text-emerald-400" />
                  <span>SQLite Engine & File Metrics</span>
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
                  <div className="p-3 rounded-lg bg-slate-950 border border-slate-800/80 space-y-1">
                    <span className="text-[10px] text-slate-400 uppercase">Integrity Check</span>
                    <div className="text-xs font-bold text-emerald-400 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{adminStats?.integrity?.toUpperCase() || 'OK'}</span>
                    </div>
                  </div>

                  <div className="p-3 rounded-lg bg-slate-950 border border-slate-800/80 space-y-1">
                    <span className="text-[10px] text-slate-400 uppercase">Logging Mode</span>
                    <div className="text-xs font-bold text-indigo-400">
                      WAL (Write-Ahead Logging)
                    </div>
                  </div>

                  <div className="p-3 rounded-lg bg-slate-950 border border-slate-800/80 space-y-1">
                    <span className="text-[10px] text-slate-400 uppercase">Estimated File Footprint</span>
                    <div className="text-xs font-bold text-white">
                      {adminStats ? `${Math.round(adminStats.fileSizeBytes / 1024)} KB` : '48 KB'}
                    </div>
                  </div>
                </div>

                <div className="pt-2 text-[11px] text-slate-400 space-y-1 font-mono leading-relaxed">
                  <div>Database File: <span className="text-slate-200">chronos_app.sqlite</span></div>
                  <div>Driver: <span className="text-slate-200">better-sqlite3 v11.8+</span> with synchronous = NORMAL</div>
                  <div>Cache Strategy: Local-first persistence with in-memory fast indexing</div>
                </div>
              </div>

              {/* Admin Maintenance Operations */}
              <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-amber-400 font-mono flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                  <span>Administrative Maintenance Operations</span>
                </h3>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
                  <div>
                    <h4 className="text-xs font-semibold text-white">Prune Completed Appointments</h4>
                    <p className="text-[11px] text-slate-400">
                      Clean up concluded events marked as completed to keep the database lean.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setConfirmActionModal('purge_completed')}
                    className="px-3.5 py-1.5 text-xs font-semibold bg-red-950/80 hover:bg-red-900 text-red-300 border border-red-800/80 rounded-lg transition-colors whitespace-nowrap self-start sm:self-auto"
                  >
                    Purge Completed Events ({adminStats?.completedEventsCount ?? 0})
                  </button>
                </div>

                <div className="border-t border-slate-800/80 pt-3 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="text-xs font-semibold text-white">Download Raw SQLite Backup</h4>
                    <p className="text-[11px] text-slate-400">
                      Export full JSON database dump containing events, tasks, tags, and prompts.
                    </p>
                  </div>
                  <button
                    onClick={handleDownloadBackup}
                    className="px-3.5 py-1.5 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap self-start sm:self-auto"
                  >
                    <Download className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Download JSON Dump</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* =========================================================================
              SECTION 6: BACKUP, EXPORT & SYNC (Admin Task)
              ========================================================================= */}
          {activeSection === 'sync' && (
            <div className="space-y-6 max-w-4xl">
              {/* Firebase Cloud Firestore Multi-Device Sync */}
              <div className={`p-4 rounded-xl border space-y-3 ${
                isCloudSynced
                  ? 'bg-emerald-950/20 border-emerald-700/60'
                  : 'bg-slate-900 border-slate-800'
              }`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-xs font-bold text-white flex items-center gap-2">
                      <FolderArchive className="w-4 h-4 text-indigo-400" />
                      <span>Firebase Cloud Firestore Sync (Web & Phone App)</span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                        isCloudSynced
                          ? 'bg-emerald-950 text-emerald-300 border border-emerald-700'
                          : 'bg-slate-800 text-slate-400'
                      }`}>
                        {isCloudSynced ? 'Live Cloud Active' : 'Local SQLite Only'}
                      </span>
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Real-time Cloud Firestore database synced across browser sessions and mobile apps
                      {firebaseProjectId ? ` (Project: ${firebaseProjectId})` : ''}.
                    </p>
                  </div>

                  <div>
                    {userEmail ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-mono text-emerald-400 bg-emerald-950/80 px-2 py-1 rounded border border-emerald-800">
                          {userEmail}
                        </span>
                        {onMigrateLocalToCloud && (
                          <button
                            type="button"
                            disabled={isMigratingCloud}
                            onClick={async () => {
                              setIsMigratingCloud(true);
                              try {
                                const res = await onMigrateLocalToCloud();
                                setStatusMessage(`Pushed ${res.itemCount} local records into your Firebase Cloud workspace.`);
                              } catch (err: any) {
                                setStatusMessage(`Cloud migration failed: ${err.message}`);
                              } finally {
                                setIsMigratingCloud(false);
                              }
                            }}
                            className="px-3 py-1 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-lg transition-colors flex items-center gap-1.5"
                          >
                            <Upload className={`w-3.5 h-3.5 ${isMigratingCloud ? 'animate-spin' : ''}`} />
                            <span>{isMigratingCloud ? 'Syncing...' : 'Push Local SQLite to Cloud'}</span>
                          </button>
                        )}
                        <button
                          onClick={onGoogleLogout}
                          className="px-3 py-1 text-xs bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg border border-slate-700 transition-colors"
                        >
                          Sign Out
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={onGoogleLogin}
                        className="px-3.5 py-1.5 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition-colors shadow-sm"
                      >
                        Sign in with Google
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* End-to-End Encrypted P2P Sync */}
              <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-4">
                <div>
                  <h3 className="text-xs font-bold text-white flex items-center gap-2">
                    <Key className="w-4 h-4 text-amber-400" />
                    <span>P2P Device Sync</span>
                  </h3>
                  <p className="text-[11px] text-slate-400">Direct sync using basic XOR obfuscation with a shared passphrase. Avoid including highly sensitive secrets in shared codes.</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-300">Encryption Passphrase</label>
                    <input
                      type="password"
                      value={passphrase}
                      onChange={(e) => setPassphrase(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-white font-mono focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-300">P2P Pairing Code</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        value={p2pCode}
                        className="w-full px-3 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-amber-400 font-mono font-bold"
                      />
                      <button
                        type="button"
                        onClick={() => setP2pCode(generateP2PRoomCode())}
                        className="px-2.5 py-1.5 text-xs bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg border border-slate-700"
                        title="Regenerate Pairing Code"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    onClick={handleGenerateShareCode}
                    className="px-3.5 py-1.5 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
                  >
                    <Shield className="w-3.5 h-3.5" />
                    <span>Generate Encrypted Payload</span>
                  </button>

                  {shareText && (
                    <button
                      onClick={handleCopyShareText}
                      className="px-3 py-1.5 text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg transition-colors flex items-center gap-1.5"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copied ? 'Copied Payload!' : 'Copy Code'}</span>
                    </button>
                  )}
                </div>

                {shareText && (
                  <div className="space-y-1 pt-1">
                    <label className="text-[10px] uppercase font-mono text-slate-400">Encrypted Payload Preview</label>
                    <textarea
                      readOnly
                      rows={3}
                      value={shareText}
                      className="w-full p-2.5 text-[11px] bg-slate-950 border border-slate-800 rounded-lg font-mono text-slate-300"
                    />
                  </div>
                )}

                {/* Import Encrypted Payload */}
                <div className="space-y-2 pt-3 border-t border-slate-800/80">
                  <label className="text-[11px] font-semibold text-slate-300">Paste & Merge Encrypted Payload</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Paste encrypted payload string here..."
                      value={importInput}
                      onChange={(e) => setImportInput(e.target.value)}
                      className="flex-1 px-3 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-white font-mono focus:outline-none focus:border-indigo-500"
                    />
                    <button
                      onClick={handleImportEncryptedPayload}
                      disabled={!importInput.trim()}
                      className="px-3.5 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Merge</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Local File JSON Backup / Restore */}
              <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-3">
                <h3 className="text-xs font-bold text-white flex items-center gap-2">
                  <Download className="w-4 h-4 text-emerald-400" />
                  <span>Manual JSON Backup & File Restore</span>
                </h3>
                <p className="text-[11px] text-slate-400">Save a complete snapshot to your disk or restore a previous JSON backup file.</p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    onClick={handleDownloadBackup}
                    className="px-3.5 py-1.5 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export JSON Backup File</span>
                  </button>

                  <label className="px-3.5 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer">
                    <Upload className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Import JSON Backup File</span>
                    <input type="file" accept=".json" onChange={handleFileUpload} className="hidden" />
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* =========================================================================
              SECTION 7: SYSTEM & API DIAGNOSTICS (Admin Task)
              ========================================================================= */}
          {activeSection === 'diagnostics' && (
            <div className="space-y-6 max-w-4xl">
              {/* API Health Matrix */}
              <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 font-mono flex items-center gap-1.5">
                      <Activity className="w-3.5 h-3.5 text-purple-400" />
                      <span>Live Backend API Health Monitor</span>
                    </h3>
                    <p className="text-[11px] text-slate-400">Ping local Express server endpoints and measure response latencies.</p>
                  </div>
                  <button
                    onClick={handleRunApiDiagnostics}
                    disabled={isTestingApis}
                    className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg transition-colors flex items-center gap-1.5"
                  >
                    <RotateCcw className={`w-3.5 h-3.5 ${isTestingApis ? 'animate-spin' : ''}`} />
                    <span>Run Ping Test</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
                  {Object.entries(apiHealthStatus).map(([name, status]) => (
                    <div
                      key={name}
                      className="p-3 rounded-lg bg-slate-950 border border-slate-800/80 flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="text-xs font-bold text-white">{name}</div>
                        <div className="text-[10px] text-slate-400 font-mono">Status: HTTP 200 OK</div>
                      </div>
                      <div className="text-right">
                        <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded font-bold ${
                          status.ok ? 'bg-emerald-950 text-emerald-400 border border-emerald-800' : 'bg-red-950 text-red-400 border border-red-800'
                        }`}>
                          {status.latencyMs} ms
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Node Runtime & Server Environment */}
              <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 font-mono flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-indigo-400" />
                  <span>Node.js Process & Host Diagnostics</span>
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
                  <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-1">
                    <span className="text-[10px] text-slate-400 uppercase">Process Uptime</span>
                    <div className="text-xs font-bold text-white tabular-nums">
                      {adminStats?.uptimeSeconds ? `${Math.floor(adminStats.uptimeSeconds / 60)}m ${adminStats.uptimeSeconds % 60}s` : 'Active'}
                    </div>
                  </div>

                  <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-1">
                    <span className="text-[10px] text-slate-400 uppercase">Memory (Heap Used)</span>
                    <div className="text-xs font-bold text-indigo-300 tabular-nums">
                      {adminStats?.memoryUsage ? `${Math.round(adminStats.memoryUsage.heapUsed / 1024 / 1024)} MB` : '42 MB'}
                    </div>
                  </div>

                  <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-1">
                    <span className="text-[10px] text-slate-400 uppercase">Node Engine</span>
                    <div className="text-xs font-bold text-white">
                      {adminStats?.nodeVersion || 'v22.x'}
                    </div>
                  </div>
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    onClick={() => {
                      const diag = {
                        timestamp: new Date().toISOString(),
                        adminStats,
                        apiHealthStatus,
                        activeTimezone: selectedTimezone,
                        tagsCount: tags.length,
                        eventsCount,
                        tasksCount
                      };
                      navigator.clipboard.writeText(JSON.stringify(diag, null, 2));
                      setStatusMessage('Diagnostic system report copied to clipboard.');
                    }}
                    className="px-3.5 py-1.5 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg transition-colors flex items-center gap-1.5"
                  >
                    <Copy className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Copy Full Diagnostic Report</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeSection === 'access_control' && isSuperAdmin && adminToken && (
            <SuperAdminPanel
              adminToken={adminToken}
              adminUsername={adminUsername}
            />
          )}

          {activeSection === 'about' && !superAdminOnly && (() => {
            const libCategories: Array<'All' | OpenSourceLibraryCategory> = [
              'All',
              'Frontend',
              'Backend & Data',
              'Cloud & AI',
              'Tooling & Web APIs'
            ];
            const queryLower = aboutSearchQuery.trim().toLowerCase();
            const filteredLibraries = OPEN_SOURCE_LIBRARIES.filter(lib => {
              const matchesCategory = aboutLibCategory === 'All' || lib.category === aboutLibCategory;
              if (!matchesCategory) return false;
              if (!queryLower) return true;
              return (
                lib.name.toLowerCase().includes(queryLower) ||
                lib.license.toLowerCase().includes(queryLower) ||
                lib.description.toLowerCase().includes(queryLower) ||
                lib.version.toLowerCase().includes(queryLower)
              );
            });

            return (
              <div className="space-y-6 animate-fade-in">
                {/* 1. Software Version & Stack Overview */}
                <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
                    <div>
                      <h3 className="text-base font-semibold text-white">
                        {APP_INFO.name}
                      </h3>
                      <p className="text-xs text-slate-400 mt-1">
                        Multi-timezone calendar, Kanban board, project tracker, and Gemini Prompt Studio workspace.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate-300 font-mono tabular-nums whitespace-nowrap shrink-0">
                      <span className="text-sky-300 font-semibold">v{APP_INFO.version}</span>
                      <span aria-hidden="true" className="text-slate-600">·</span>
                      <span>{APP_INFO.releaseChannel}</span>
                      <span aria-hidden="true" className="text-slate-600">·</span>
                      <span>By {APP_INFO.author}</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                    <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-1">
                      <div className="text-[11px] text-slate-400">Software Version</div>
                      <div className="font-mono font-semibold text-white tabular-nums">
                        v{APP_INFO.version} ({APP_INFO.releaseChannel})
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-1">
                      <div className="text-[11px] text-slate-400">Frontend Runtime</div>
                      <div className="font-mono font-semibold text-slate-200 tabular-nums">
                        React 19.0.1 · Vite 8.3.0
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-1">
                      <div className="text-[11px] text-slate-400">Server &amp; Local Store</div>
                      <div className="font-mono font-semibold text-slate-200 tabular-nums">
                        Express 4.21.2 · SQLite WAL
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-1">
                      <div className="text-[11px] text-slate-400">Cloud &amp; AI SDK</div>
                      <div className="font-mono font-semibold text-slate-200 tabular-nums">
                        Firebase 13.4 · GenAI 2.4
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. Author, Links & Support Row */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* rontea GitHub & Website */}
                  <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-4">
                    <div>
                      <h3 className="text-sm font-semibold text-white">Creator &amp; Official Links</h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Follow development updates, source repositories, and portfolio releases by {APP_INFO.author}.
                      </p>
                    </div>

                    <div className="space-y-2.5">
                      <a
                        href={APP_INFO.githubUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-3 p-3 rounded-lg bg-slate-950 border border-slate-800 hover:border-slate-600 transition-colors group"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Code2 className="w-4 h-4 text-sky-400 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-white">rontea GitHub Page</div>
                            <div className="text-[11px] text-slate-400 font-mono truncate">{APP_INFO.githubUrl}</div>
                          </div>
                        </div>
                        <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-white shrink-0" />
                      </a>

                      <a
                        href={APP_INFO.websiteUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-3 p-3 rounded-lg bg-slate-950 border border-slate-800 hover:border-slate-600 transition-colors group"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Globe className="w-4 h-4 text-indigo-400 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-white">rontea Website</div>
                            <div className="text-[11px] text-slate-400 font-mono truncate">{APP_INFO.websiteUrl}</div>
                          </div>
                        </div>
                        <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-white shrink-0" />
                      </a>
                    </div>
                  </div>

                  {/* Looking for Support */}
                  <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <Heart className="w-4 h-4 text-rose-400" />
                        <h3 className="text-sm font-semibold text-white">Looking for Support</h3>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        If timecrocs helps your daily workflow, scheduling, or project planning, consider supporting continued development and maintenance through GitHub Sponsors.
                      </p>
                    </div>

                    <div className="pt-2 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
                      <span className="text-[11px] text-slate-400 font-mono truncate">{APP_INFO.sponsorsUrl}</span>
                      <a
                        href={APP_INFO.sponsorsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                      >
                        <Heart className="w-3.5 h-3.5" />
                        <span>Sponsor on GitHub</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                </div>

                {/* 3. Contact Section (Placeholder) */}
                <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Mail className="w-4 h-4 text-slate-400" />
                      <h3 className="text-sm font-semibold text-white">Contact</h3>
                    </div>
                    <span className="text-[11px] text-slate-400 font-mono">Placeholder · Coming Soon</span>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Direct contact channels, feedback email, and support details are reserved for this section and will be published here in an upcoming release.
                  </p>
                </div>

                {/* 4. Open-Source Libraries & Technologies */}
                <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-4">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <Package className="w-4 h-4 text-sky-400" />
                        <h3 className="text-sm font-semibold text-white">Open-Source Libraries &amp; Technologies</h3>
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {OPEN_SOURCE_LIBRARIES.length} open-source packages, standards, and web technologies powering this application.
                      </p>
                    </div>

                    <div className="relative w-full lg:w-64">
                      <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={aboutSearchQuery}
                        onChange={(e) => setAboutSearchQuery(e.target.value)}
                        placeholder="Filter libraries or license..."
                        className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
                      />
                    </div>
                  </div>

                  {/* Category Filter Tabs */}
                  <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg w-fit">
                    {libCategories.map(cat => {
                      const active = aboutLibCategory === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setAboutLibCategory(cat)}
                          className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                            active
                              ? 'bg-sky-600 text-white font-semibold'
                              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                          }`}
                        >
                          {cat}
                        </button>
                      );
                    })}
                  </div>

                  {/* Libraries Table */}
                  {filteredLibraries.length === 0 ? (
                    <div className="p-6 rounded-lg bg-slate-950 border border-slate-800 text-center space-y-2">
                      <p className="text-xs text-slate-400">No open-source libraries match your filter.</p>
                      <button
                        type="button"
                        onClick={() => {
                          setAboutSearchQuery('');
                          setAboutLibCategory('All');
                        }}
                        className="px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
                      >
                        Reset Filter
                      </button>
                    </div>
                  ) : (
                    <div className="overflow-x-auto border border-slate-800 rounded-lg">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-950 border-b border-slate-800 text-slate-400">
                            <th className="py-2.5 px-3 font-medium">Library / Technology</th>
                            <th className="py-2.5 px-3 font-medium whitespace-nowrap">Version</th>
                            <th className="py-2.5 px-3 font-medium whitespace-nowrap">License</th>
                            <th className="py-2.5 px-3 font-medium hidden md:table-cell">Category</th>
                            <th className="py-2.5 px-3 font-medium">Role in App</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/80 bg-slate-900">
                          {filteredLibraries.map(lib => (
                            <tr key={lib.name} className="hover:bg-slate-800/40 transition-colors">
                              <td className="py-2.5 px-3 font-medium text-white whitespace-nowrap">
                                {lib.url ? (
                                  <a
                                    href={lib.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 hover:text-sky-300 transition-colors"
                                  >
                                    <span>{lib.name}</span>
                                    <ExternalLink className="w-3 h-3 text-slate-500" />
                                  </a>
                                ) : (
                                  <span>{lib.name}</span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 font-mono tabular-nums text-slate-300 whitespace-nowrap">
                                {lib.version}
                              </td>
                              <td className="py-2.5 px-3 font-mono text-slate-300 whitespace-nowrap">
                                {lib.license}
                              </td>
                              <td className="py-2.5 px-3 text-slate-400 whitespace-nowrap hidden md:table-cell">
                                {lib.category}
                              </td>
                              <td className="py-2.5 px-3 text-slate-400">
                                {lib.description}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}
        </main>
      </div>

      {/* Set to Default Confirmation Modal */}
      {isResetModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs animate-fade-in">
          <div className="relative w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden p-5 space-y-4">
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-indigo-950 border border-indigo-800 text-indigo-400">
                  <RotateCcw className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">
                    Set Settings to Default
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Restore application preferences to factory default values.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsResetModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* List of default values */}
            <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800/80 space-y-2 text-xs">
              <div className="font-semibold text-slate-300 pb-1 border-b border-slate-800/80 flex items-center justify-between">
                <span>Setting</span>
                <span>Default Value</span>
              </div>
              <div className="flex items-center justify-between text-slate-400">
                <span>Navigation Position</span>
                <span className="font-mono text-slate-200">Left Sidebar</span>
              </div>
              <div className="flex items-center justify-between text-slate-400">
                <span>Appointment Duration</span>
                <span className="font-mono text-slate-200">30 Minutes</span>
              </div>
              <div className="flex items-center justify-between text-slate-400">
                <span>Week Starts On</span>
                <span className="font-mono text-slate-200">Sunday</span>
              </div>
              <div className="flex items-center justify-between text-slate-400">
                <span>Scheduling Timezone</span>
                <span className="font-mono text-indigo-300 truncate max-w-[170px] text-right" title={detectedSystemTz}>
                  {detectedSystemTz} (Detected)
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-400">
                <span>Clock Display Format</span>
                <span className="font-mono text-slate-200">12-Hour (AM/PM)</span>
              </div>
              <div className="flex items-center justify-between text-slate-400">
                <span>Audio Alert Chimes</span>
                <span className="font-mono text-slate-200">Active (80% Volume)</span>
              </div>
              <div className="flex items-center justify-between text-slate-400">
                <span>P2P Sync Passphrase</span>
                <span className="font-mono text-slate-200">Empty (set your own)</span>
              </div>
            </div>

            {/* Option to restore default tags */}
            <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/60 cursor-pointer hover:bg-slate-950 transition-colors">
              <input
                type="checkbox"
                checked={resetIncludeTags}
                onChange={(e) => setResetIncludeTags(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded text-indigo-600 bg-slate-900 border-slate-700 accent-indigo-500 focus:ring-indigo-500"
              />
              <div className="text-xs">
                <span className="font-medium text-slate-200">Also restore default appointment tags</span>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Re-populates standard tags: Personal, Urgent Meeting, Deep Work, Personal & Health, Client Call, and Quick Task.
                </p>
              </div>
            </label>

            {/* Action buttons */}
            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setIsResetModalOpen(false)}
                disabled={isResetting}
                className="px-3.5 py-1.5 text-xs font-medium rounded-lg text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmResetAll}
                disabled={isResetting}
                className="px-4 py-1.5 text-xs font-semibold rounded-lg text-white bg-indigo-600 hover:bg-indigo-500 shadow-sm shadow-indigo-600/30 transition-all flex items-center gap-1.5 disabled:opacity-50"
              >
                <RotateCcw className={`w-3.5 h-3.5 ${isResetting ? 'animate-spin' : ''}`} />
                <span>{isResetting ? 'Restoring...' : 'Confirm & Set to Default'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(confirmActionModal)}
        variant={confirmActionModal === 'reset_tags' ? 'warning' : 'danger'}
        title={
          confirmActionModal === 'purge_completed'
            ? 'Purge Completed Appointments?'
            : 'Restore Default Tags?'
        }
        message={
          confirmActionModal === 'purge_completed'
            ? `Are you sure you want to permanently purge ${adminStats?.completedEventsCount ?? 0} completed appointment(s) from the database?`
            : 'Are you sure you want to restore default appointment tags? Custom tag configurations may be replaced.'
        }
        detail={
          confirmActionModal === 'purge_completed'
            ? 'This permanently removes concluded appointments marked as completed.'
            : undefined
        }
        confirmLabel={
          confirmActionModal === 'purge_completed' ? 'Purge Events' : 'Restore Default Tags'
        }
        onCancel={() => setConfirmActionModal(null)}
        onConfirm={async () => {
          if (confirmActionModal === 'purge_completed') {
            await handlePurgeCompleted();
          } else if (confirmActionModal === 'reset_tags') {
            await handleResetTagsDefaults();
          }
        }}
      />
    </div>
  );
};
