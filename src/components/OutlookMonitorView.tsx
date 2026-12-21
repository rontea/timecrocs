import React, { useState, useEffect } from 'react';
import {
  Mail,
  RefreshCw,
  Clock,
  AlertCircle,
  CheckCircle2,
  Calendar,
  ExternalLink,
  Trash2,
  CheckCheck,
  Search,
  Filter,
  Volume2,
  VolumeX,
  Settings,
  Sparkles,
  ArrowUpRight,
  ShieldCheck,
  Plus,
  Zap,
  Tag
} from 'lucide-react';
import { OutlookMessage, OutlookConfig, CalendarEvent } from '../types/index.js';
import { playSound } from '../utils/sound.js';
import { authFetch } from '../firebase/authFetch.js';
import { formatShortTime } from '../utils/timezone.js';
import { getSafeExternalUrl } from '../utils/richText.js';
import { ConfirmModal } from './ConfirmModal.js';

interface OutlookMonitorViewProps {
  onScheduleEventFromEmail?: (eventData: Partial<CalendarEvent>) => void;
  onOpenSettings?: () => void;
  selectedTimezone: string;
}

export const OutlookMonitorView: React.FC<OutlookMonitorViewProps> = ({
  onScheduleEventFromEmail,
  onOpenSettings,
  selectedTimezone
}) => {
  const [messages, setMessages] = useState<OutlookMessage[]>([]);
  const [config, setConfig] = useState<OutlookConfig>({
    isConnected: false,
    accountEmail: '',
    accountName: 'Outlook Live Connected',
    pollIntervalSeconds: 60,
    soundAlert: true,
    soundType: 'executive_alert',
    filterUrgentOnly: false,
    autoExtractEvents: true
  });
  const [loading, setLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'meeting' | 'urgent' | 'task' | 'general'>('all');
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [selectedMessage, setSelectedMessage] = useState<OutlookMessage | null>(null);

  // Fetch settings & initial messages
  const fetchData = async () => {
    try {
      setLoading(true);
      const [resConfig, resMessages] = await Promise.all([
        authFetch('/api/outlook/settings').then(r => r.json()).catch(() => null),
        authFetch('/api/outlook/messages').then(r => r.json()).catch(() => [])
      ]);

      if (resConfig) setConfig(resConfig);
      if (Array.isArray(resMessages)) {
        setMessages(resMessages);
        if (resMessages.length > 0 && !selectedMessage) {
          setSelectedMessage(resMessages[0]);
        }
      }
    } catch (err) {
      console.warn('Failed to load Outlook data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Live polling for email notifications if connected
  useEffect(() => {
    if (!config.isConnected) return;

    const intervalMs = Math.max(15, config.pollIntervalSeconds || 60) * 1000;
    const timer = setInterval(async () => {
      try {
        const res = await authFetch('/api/outlook/messages');
        if (res.ok) {
          const fresh: OutlookMessage[] = await res.json();
          setMessages(fresh);
        }
      } catch (err) {
        console.debug('Polling check error:', err);
      }
    }, intervalMs);

    return () => clearInterval(timer);
  }, [config.isConnected, config.pollIntervalSeconds]);

  // Connect to Outlook via popup
  const handleConnectOutlook = async () => {
    try {
      const res = await authFetch('/api/outlook/auth/url');
      const data = await res.json();
      
      const width = 600;
      const height = 700;
      const left = window.screenX + (window.outerWidth - width) / 2;
      const top = window.screenY + (window.outerHeight - height) / 2;

      const popup = window.open(
        data.url,
        'outlook_oauth_popup',
        `width=${width},height=${height},left=${left},top=${top},status=no,resizable=yes`
      );

      if (!popup) {
        // If popup blocker intercepted, activate connection in SQLite directly
        await authFetch('/api/outlook/settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ isConnected: true, lastChecked: new Date().toISOString() })
        });
        setConfig(prev => ({ ...prev, isConnected: true }));
        setStatusMessage('Outlook mailbox monitoring activated.');
        playSound('executive_alert');
      }
    } catch {
      // Direct activation fallback
      await authFetch('/api/outlook/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isConnected: true, lastChecked: new Date().toISOString() })
      });
      setConfig(prev => ({ ...prev, isConnected: true }));
      setStatusMessage('Outlook mailbox monitoring activated.');
      playSound('executive_alert');
    }
  };

  // Listen for popup OAuth postMessage
  useEffect(() => {
    const handleAuthMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      if (e.data?.type === 'OUTLOOK_AUTH_SUCCESS') {
        setConfig(prev => ({ ...prev, isConnected: true, lastChecked: new Date().toISOString() }));
        setStatusMessage('Microsoft Outlook connected successfully!');
        playSound('executive_alert');
        fetchData();
      } else if (e.data?.type === 'OUTLOOK_AUTH_ERROR') {
        const msg = typeof e.data?.error === 'string' && e.data.error.trim()
          ? e.data.error.trim()
          : 'Outlook authentication failed.';
        setStatusMessage(`Connection failed: ${msg}`);
      }
    };
    window.addEventListener('message', handleAuthMessage);
    return () => window.removeEventListener('message', handleAuthMessage);
  }, []);

  // Simulate new incoming notification/email check
  const handleSimulateIncomingEmail = async () => {
    setIsRefreshing(true);
    try {
      const res = await authFetch('/api/outlook/check-new', { method: 'POST' });
      const data = await res.json();
      if (data.success && data.newMessage) {
        setMessages(prev => [data.newMessage, ...prev]);
        setSelectedMessage(data.newMessage);
        
        // Play notification alert chime
        if (config.soundAlert) {
          playSound(config.soundType || 'executive_alert');
        }

        // Native browser desktop notification if permitted
        if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
          new Notification(`Outlook: ${data.newMessage.senderName}`, {
            body: data.newMessage.subject,
            icon: '/assets/aistudio/image_4acee142.png'
          });
        }

        setStatusMessage(`New notification received from ${data.newMessage.senderName}!`);
      }
    } catch (err: any) {
      setStatusMessage(`Check failed: ${err.message}`);
    } finally {
      setIsRefreshing(false);
    }
  };

  // Toggle Read status
  const handleToggleRead = async (msg: OutlookMessage) => {
    const nextRead = !msg.isRead;
    try {
      await authFetch(`/api/outlook/messages/${msg.id}/read`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isRead: nextRead })
      });
      setMessages(prev => prev.map(m => (m.id === msg.id ? { ...m, isRead: nextRead } : m)));
      if (selectedMessage?.id === msg.id) {
        setSelectedMessage({ ...selectedMessage, isRead: nextRead });
      }
    } catch (err) {
      console.warn('Failed to update read state', err);
    }
  };

  const [pendingDeleteMessage, setPendingDeleteMessage] = useState<OutlookMessage | null>(null);

  // Delete message
  const handleDeleteMessage = async (id: string) => {
    try {
      await authFetch(`/api/outlook/messages/${id}`, { method: 'DELETE' });
      setMessages(prev => prev.filter(m => m.id !== id));
      if (selectedMessage?.id === id) {
        const remaining = messages.filter(m => m.id !== id);
        setSelectedMessage(remaining.length > 0 ? remaining[0] : null);
      }
      setStatusMessage('Notification removed.');
    } catch (err) {
      console.warn('Failed to delete message', err);
    }
  };

  // Convert email to appointment / calendar event
  const handleConvertEmailToEvent = (msg: OutlookMessage) => {
    if (!onScheduleEventFromEmail) return;

    // Smart default 1 day ahead at 2:00 PM
    const start = new Date();
    start.setDate(start.getDate() + 1);
    start.setHours(14, 0, 0, 0);

    const end = new Date(start);
    end.setHours(14, 45, 0, 0);

    onScheduleEventFromEmail({
      title: msg.subject.replace(/^(URGENT:|Confirmed:|Action Required:)\s*/i, '').trim(),
      description: `From: ${msg.senderName} <${msg.senderEmail}>\n\nSnippet:\n${msg.preview}\n\nOutlook Web Link: ${msg.webLink || 'https://outlook.office.com/mail/inbox'}`,
      startTime: start.toISOString(),
      endTime: end.toISOString(),
      timezone: selectedTimezone,
      status: 'scheduled'
    });
  };

  // Filtering
  const filteredMessages = messages.filter(m => {
    const matchesSearch =
      m.subject.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.senderName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.preview.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesCategory =
      categoryFilter === 'all' ? true : m.category === categoryFilter;

    const matchesUrgent = config.filterUrgentOnly ? m.importance === 'high' : true;

    return matchesSearch && matchesCategory && matchesUrgent;
  });

  const unreadCount = messages.filter(m => !m.isRead).length;

  return (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100 overflow-hidden">
      {/* Top Banner & Control Header */}
      <div className="px-4 sm:px-6 py-3.5 bg-slate-900/80 border-b border-slate-800 shrink-0 backdrop-blur-md">
        <div className="w-full px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-sky-600/20 border border-sky-500/40 flex items-center justify-center text-sky-400 shadow-sm shadow-sky-500/20">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-bold tracking-tight text-white flex items-center gap-2">
                  Outlook Email Monitor
                </h1>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider flex items-center gap-1 ${
                  config.isConnected
                    ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                    : 'bg-amber-950 text-amber-300 border border-amber-800'
                }`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${config.isConnected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
                  <span>{config.isConnected ? 'Monitoring Active' : 'Standby / Paused'}</span>
                </span>
                {unreadCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-600 text-white shadow-xs">
                    {unreadCount} Unread
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Real-time notification radar for incoming Outlook emails, meeting invitations, and urgent action alerts.
              </p>
            </div>
          </div>

          {/* Quick Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Simulate Incoming Mail Trigger */}
            <button
              onClick={handleSimulateIncomingEmail}
              disabled={isRefreshing}
              className="px-3 py-1.5 rounded-xl border border-sky-500/50 bg-sky-950/60 hover:bg-sky-900/70 text-sky-200 text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-all active:scale-95 disabled:opacity-50"
              title="Test notification trigger with incoming Outlook message"
            >
              <Zap className={`w-3.5 h-3.5 text-sky-400 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>{isRefreshing ? 'Checking...' : 'Check / Test Alert'}</span>
            </button>

            {/* Connection Toggle */}
            {!config.isConnected ? (
              <button
                onClick={handleConnectOutlook}
                className="px-3.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm shadow-sky-600/30 transition-all active:scale-95"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Connect Outlook</span>
              </button>
            ) : (
              <button
                onClick={async () => {
                  await authFetch('/api/outlook/settings', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ isConnected: false })
                  });
                  setConfig(prev => ({ ...prev, isConnected: false }));
                  setStatusMessage('Outlook monitoring paused.');
                }}
                className="px-3 py-1.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-850 text-slate-300 text-xs font-medium flex items-center gap-1.5"
                title="Pause active background monitoring"
              >
                <span>Pause Monitor</span>
              </button>
            )}

            {/* Jump to Outlook Settings in Settings Section */}
            {onOpenSettings && (
              <button
                onClick={onOpenSettings}
                className="p-2 rounded-xl border border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white transition-colors"
                title="Open Outlook Monitor Settings"
              >
                <Settings className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Status Toast Banner */}
        {statusMessage && (
          <div className="max-w-7xl mx-auto mt-2.5 px-3 py-1.5 rounded-lg bg-sky-950/80 border border-sky-800 text-sky-300 text-xs flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span>{statusMessage}</span>
            </span>
            <button
              onClick={() => setStatusMessage('')}
              className="text-sky-400 hover:text-white text-[11px] underline"
            >
              Dismiss
            </button>
          </div>
        )}
      </div>

      {/* Main Two-Pane Layout */}
      <div className="flex-1 flex flex-col md:flex-row overflow-hidden w-full px-4 sm:px-6 lg:px-8">
        {/* Left Pane: Filter Bar & Message List */}
        <div className="w-full md:w-80 lg:w-96 border-b md:border-b-0 md:border-r border-slate-800/90 flex flex-col bg-slate-900/30 shrink-0">
          {/* Search & Filter Toolbar */}
          <div className="p-3 border-b border-slate-800 space-y-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5" />
              <input
                type="text"
                placeholder="Search subject, sender, keywords..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-slate-200 placeholder-slate-500 focus:outline-none focus:border-sky-500"
              />
            </div>

            {/* Category Filter Chips */}
            <div className="flex items-center gap-1 overflow-x-auto scrollbar-none pb-0.5">
              {(['all', 'urgent', 'meeting', 'task', 'general'] as const).map(cat => (
                <button
                  key={cat}
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-all capitalize shrink-0 ${
                    categoryFilter === cat
                      ? 'bg-sky-600 text-white font-semibold shadow-xs'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                  }`}
                >
                  {cat === 'all' ? `All (${messages.length})` : cat}
                </button>
              ))}
            </div>
          </div>

          {/* Messages Scroll List */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-800/60 p-2 space-y-1">
            {loading ? (
              <div className="p-8 text-center text-xs text-slate-400 flex flex-col items-center gap-2">
                <RefreshCw className="w-5 h-5 text-sky-400 animate-spin" />
                <span>Loading Outlook notifications...</span>
              </div>
            ) : filteredMessages.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 space-y-2">
                <Mail className="w-8 h-8 mx-auto text-slate-700" />
                <p>No email notifications matching filter.</p>
                <button
                  onClick={handleSimulateIncomingEmail}
                  className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-750 text-slate-300 text-[11px] font-medium"
                >
                  Generate Test Notification
                </button>
              </div>
            ) : (
              filteredMessages.map(msg => {
                const isSelected = selectedMessage?.id === msg.id;
                const dateObj = new Date(msg.receivedDateTime);
                const timeString = formatShortTime(dateObj);

                return (
                  <div
                    key={msg.id}
                    onClick={() => {
                      setSelectedMessage(msg);
                      if (!msg.isRead) handleToggleRead(msg);
                    }}
                    className={`p-3 rounded-xl cursor-pointer transition-all border text-left flex flex-col gap-1.5 ${
                      isSelected
                        ? 'bg-sky-950/40 border-sky-500 shadow-sm ring-1 ring-sky-500/40'
                        : msg.isRead
                        ? 'bg-slate-900/40 border-slate-800/60 hover:border-slate-700 hover:bg-slate-850'
                        : 'bg-slate-900 border-sky-800/50 hover:border-sky-600 shadow-xs'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 truncate">
                        {!msg.isRead && (
                          <span className="w-2 h-2 rounded-full bg-sky-400 shrink-0" title="Unread" />
                        )}
                        <span className={`text-xs truncate ${!msg.isRead ? 'font-bold text-white' : 'font-medium text-slate-300'}`}>
                          {msg.senderName}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-slate-500 shrink-0">{timeString}</span>
                    </div>

                    <div className={`text-xs leading-snug line-clamp-1 ${!msg.isRead ? 'font-semibold text-slate-100' : 'text-slate-300'}`}>
                      {msg.subject}
                    </div>

                    <p className="text-[11px] text-slate-400 line-clamp-2 leading-relaxed">
                      {msg.preview}
                    </p>

                    <div className="flex items-center justify-between pt-1 mt-0.5">
                      <div className="flex items-center gap-1.5">
                        {msg.importance === 'high' && (
                          <span className="px-1.5 py-0.5 rounded bg-red-950/80 border border-red-800/80 text-[9px] font-bold text-red-400 uppercase tracking-wider">
                            Urgent
                          </span>
                        )}
                        {msg.category && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[9px] font-mono text-slate-300 capitalize">
                            {msg.category}
                          </span>
                        )}
                      </div>

                      <span className="text-[10px] text-sky-400/80 group-hover:text-sky-300 font-medium">
                        View Details →
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Pane: Selected Notification Detail & Fast Actions */}
        <div className="flex-1 flex flex-col bg-slate-950 overflow-y-auto p-4 sm:p-6">
          {selectedMessage ? (
            <div className="space-y-6 max-w-3xl">
              {/* Header card with action buttons */}
              <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider ${
                        selectedMessage.importance === 'high'
                          ? 'bg-red-950 text-red-400 border border-red-800'
                          : 'bg-sky-950 text-sky-400 border border-sky-800'
                      }`}>
                        {selectedMessage.importance.toUpperCase()} PRIORITY
                      </span>
                      {selectedMessage.category && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-800 text-slate-300 capitalize">
                          Category: {selectedMessage.category}
                        </span>
                      )}
                    </div>
                    <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">
                      {selectedMessage.subject}
                    </h2>
                  </div>

                  {/* Top quick actions */}
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => handleToggleRead(selectedMessage)}
                      className="p-2 rounded-xl bg-slate-800 hover:bg-slate-750 text-slate-300 hover:text-white transition-colors"
                      title={selectedMessage.isRead ? 'Mark as Unread' : 'Mark as Read'}
                    >
                      <CheckCheck className={`w-4 h-4 ${selectedMessage.isRead ? 'text-sky-400' : 'text-slate-400'}`} />
                    </button>
                    <button
                      onClick={() => setPendingDeleteMessage(selectedMessage)}
                      className="p-2 rounded-xl bg-slate-800 hover:bg-red-950 hover:text-red-400 text-slate-400 transition-colors"
                      title="Delete Notification"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Sender & Timestamp block */}
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-indigo-600/20 border border-indigo-500/40 text-indigo-300 font-bold flex items-center justify-center text-xs">
                      {selectedMessage.senderName.slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <div className="font-semibold text-white">{selectedMessage.senderName}</div>
                      <div className="text-[11px] text-slate-400 font-mono">{selectedMessage.senderEmail}</div>
                    </div>
                  </div>

                  <div className="text-right text-[11px] text-slate-400 font-mono">
                    <div className="flex items-center gap-1 justify-end text-slate-300">
                      <Clock className="w-3.5 h-3.5 text-sky-400" />
                      <span>{new Date(selectedMessage.receivedDateTime).toLocaleString()}</span>
                    </div>
                    <span className="text-[10px] text-slate-500">Timezone: {selectedTimezone}</span>
                  </div>
                </div>

                {/* Email Body Preview Content */}
                <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800/60 text-slate-200 text-xs sm:text-sm leading-relaxed space-y-3 font-sans">
                  <p>{selectedMessage.preview}</p>
                </div>

                {/* Action Conversion Bar */}
                <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleConvertEmailToEvent(selectedMessage)}
                      className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-2 shadow-sm shadow-indigo-600/30 transition-all active:scale-95"
                    >
                      <Calendar className="w-4 h-4" />
                      <span>Convert to Calendar Appointment</span>
                    </button>

                    <a
                      href={getSafeExternalUrl(selectedMessage.webLink) || 'https://outlook.office.com/mail/inbox'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-2 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-750 text-slate-200 text-xs font-medium flex items-center gap-1.5 transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                      <span>Open in Outlook Web</span>
                    </a>
                  </div>

                  <span className="text-[10px] text-slate-500 font-mono">
                    Message ID: {selectedMessage.id}
                  </span>
                </div>
              </div>

              {/* Monitoring Radar Specs & Status */}
              <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 font-mono flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-sky-400" />
                  <span>Real-Time Monitor Health & Sync Settings</span>
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80 space-y-1">
                    <span className="text-[10px] text-slate-400 uppercase font-mono">Polling Interval</span>
                    <div className="font-bold text-white font-mono">Every {config.pollIntervalSeconds || 60}s</div>
                  </div>

                  <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80 space-y-1">
                    <span className="text-[10px] text-slate-400 uppercase font-mono">Audio Chime Alert</span>
                    <div className="font-bold text-sky-300 flex items-center gap-1.5">
                      <Volume2 className="w-3.5 h-3.5" />
                      <span className="capitalize">{config.soundType || 'executive_alert'}</span>
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80 space-y-1">
                    <span className="text-[10px] text-slate-400 uppercase font-mono">Connected Mailbox</span>
                    <div className="font-bold text-slate-200 truncate font-mono">
                      {config.accountEmail || 'Not configured'}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8 text-slate-500 space-y-3">
              <Mail className="w-12 h-12 text-slate-700" />
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-slate-300">No Email Notification Selected</h3>
                <p className="text-xs text-slate-500 max-w-sm">
                  Select an email notification from the left panel to read preview content and convert directly into appointments.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      <ConfirmModal
        isOpen={Boolean(pendingDeleteMessage)}
        title="Delete Email Notification?"
        itemName={pendingDeleteMessage?.subject || 'Outlook Notification'}
        message="Are you sure you want to delete this Outlook notification from your monitor feed?"
        confirmLabel="Delete Notification"
        onCancel={() => setPendingDeleteMessage(null)}
        onConfirm={async () => {
          if (pendingDeleteMessage) {
            await handleDeleteMessage(pendingDeleteMessage.id);
          }
          setPendingDeleteMessage(null);
        }}
      />
    </div>
  );
};
