import React, { useState, useEffect } from 'react';
import {
  X,
  CheckCircle2,
  Clock,
  Edit,
  Bell,
  Cake,
  MapPin,
  Users,
  AlertCircle,
  ChevronRight,
  Gift,
  Volume2,
  Calendar,
  Sparkles,
  RotateCcw,
  Check,
  BellOff
} from 'lucide-react';
import { CalendarEvent, CustomTag, BirthdayItem, ContactItem, EventStatus } from '../types/index.js';
import { formatInTimezone } from '../utils/timezone.js';
import { format } from 'date-fns';
import { playSound } from '../utils/sound.js';
import { getBirthdayDetails } from './BirthdaysView.js';
import { SafeRichTextViewer } from '../utils/richText.js';

export interface NotificationActionModalProps {
  isOpen: boolean;
  onClose: () => void;
  event: CalendarEvent | null;
  birthday: BirthdayItem | null;
  tags: CustomTag[];
  contacts?: ContactItem[];
  selectedTimezone: string;
  onUpdateEventStatus?: (eventId: string, newStatus: EventStatus) => void;
  onMarkBirthdayWished?: (birthdayId: string, year: number) => void;
  onEditEvent?: (event: CalendarEvent) => void;
  onEditBirthday?: (birthday: BirthdayItem) => void;
  onSnooze?: (eventId: string | null, birthdayId: string | null, minutes: number) => void;
  onDismissAlert?: (eventId: string | null, birthdayId: string | null) => void;
}

export const NotificationActionModal: React.FC<NotificationActionModalProps> = ({
  isOpen,
  onClose,
  event,
  birthday,
  tags,
  contacts = [],
  selectedTimezone,
  onUpdateEventStatus,
  onMarkBirthdayWished,
  onEditEvent,
  onEditBirthday,
  onSnooze,
  onDismissAlert
}) => {
  const [hasActionBeenTaken, setHasActionBeenTaken] = useState<boolean>(false);
  const [selectedSnoozeMinutes, setSelectedSnoozeMinutes] = useState<number>(5);
  const [feedbackToast, setFeedbackToast] = useState<string>('');

  useEffect(() => {
    if (isOpen) {
      setHasActionBeenTaken(false);
      setFeedbackToast('');
    }
  }, [isOpen, event, birthday]);

  if (!isOpen || (!event && !birthday)) return null;

  const isEvent = Boolean(event);
  const isBirthday = Boolean(birthday);

  // Derived Event Details
  const evtTag = isEvent ? tags.find(t => event?.tagIds?.includes(t.id)) : null;
  const linkedContactsList = isEvent
    ? (event?.contactIds || []).map(cid => contacts.find(c => c.id === cid)).filter(Boolean) as ContactItem[]
    : [];

  // Derived Birthday Details
  const bdayDetails = isBirthday && birthday ? getBirthdayDetails(birthday) : null;

  // Handle Mark Done / Complete Action
  const handleMarkDone = () => {
    setHasActionBeenTaken(true);
    if (isEvent && event && onUpdateEventStatus) {
      onUpdateEventStatus(event.id, 'completed');
      playSound('crystal_pulse');
    } else if (isBirthday && birthday && onMarkBirthdayWished) {
      onMarkBirthdayWished(birthday.id, new Date().getFullYear());
      playSound('celestial_harp');
    }

    if (onDismissAlert) {
      onDismissAlert(event?.id || null, birthday?.id || null);
    }

    onClose();
  };

  // Handle Edit Action
  const handleEdit = () => {
    setHasActionBeenTaken(true);
    if (isEvent && event && onEditEvent) {
      onEditEvent(event);
    } else if (isBirthday && birthday && onEditBirthday) {
      onEditBirthday(birthday);
    }

    if (onDismissAlert) {
      onDismissAlert(event?.id || null, birthday?.id || null);
    }

    onClose();
  };

  // Handle Explicit Dismiss Action
  const handleDismiss = () => {
    setHasActionBeenTaken(true);
    playSound('subtle_click');
    if (onDismissAlert) {
      onDismissAlert(event?.id || null, birthday?.id || null);
    }
    onClose();
  };

  // Handle Explicit Snooze Action
  const handleSnooze = (minutes: number) => {
    setHasActionBeenTaken(true);
    playSound('subtle_click');
    if (onSnooze) {
      onSnooze(event?.id || null, birthday?.id || null, minutes);
    }
    if (onDismissAlert) {
      onDismissAlert(event?.id || null, birthday?.id || null);
    }
    onClose();
  };

  // Handle Modal Backdrop / X Close - Auto Snooze Safety Net!
  const handleSafetyClose = () => {
    if (!hasActionBeenTaken) {
      // Auto-Snooze safety catch: If user closes without checking, auto-snooze for 5 minutes (or 60 mins for birthday)
      const defaultSnooze = isBirthday ? 60 : 5;
      if (onSnooze) {
        onSnooze(event?.id || null, birthday?.id || null, defaultSnooze);
      }
      if (onDismissAlert) {
        onDismissAlert(event?.id || null, birthday?.id || null);
      }
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
      {/* Modal Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/80 backdrop-blur-md transition-opacity animate-fade-in"
        onClick={handleSafetyClose}
      />

      {/* Modal Container */}
      <div className="relative w-full max-w-lg bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden z-10 animate-scale-up space-y-0">
        
        {/* Top Glowing Header Bar */}
        <div className={`p-5 sm:p-6 border-b border-slate-800 flex items-start justify-between gap-4 ${
          isBirthday 
            ? 'bg-gradient-to-r from-pink-950/80 via-slate-900 to-purple-950/80 border-pink-500/30' 
            : 'bg-gradient-to-r from-indigo-950/80 via-slate-900 to-slate-900 border-indigo-500/30'
        }`}>
          <div className="flex items-start gap-3.5 min-w-0">
            <div
              className={`w-12 h-12 rounded-2xl text-white flex items-center justify-center shrink-0 shadow-lg ${
                isBirthday 
                  ? 'bg-pink-600 shadow-pink-600/30' 
                  : 'bg-indigo-600 shadow-indigo-600/30'
              }`}
            >
              {isBirthday ? <Cake className="w-6 h-6 text-white" /> : <Bell className="w-6 h-6 text-white" />}
            </div>

            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`text-[10px] font-mono uppercase font-bold tracking-wider px-2 py-0.5 rounded-full border ${
                  isBirthday 
                    ? 'bg-pink-950 text-pink-300 border-pink-700/80' 
                    : 'bg-indigo-950 text-indigo-300 border-indigo-700/80'
                }`}>
                  {isBirthday ? 'Birthday Alert' : evtTag?.name || 'Upcoming Appointment'}
                </span>

                <span className="text-[10px] font-mono text-slate-400 bg-slate-950 px-2 py-0.5 rounded border border-slate-800">
                  {isBirthday ? (bdayDetails?.isToday ? 'Today! 🎂' : `In ${bdayDetails?.daysUntil} days`) : 'Requires Review'}
                </span>
              </div>

              <h2 className="text-base sm:text-lg font-bold text-white leading-snug truncate">
                {isEvent ? event?.title : birthday?.name ? `${birthday.name}'s Birthday` : 'Birthday Alert'}
              </h2>
            </div>
          </div>

          {/* Close Safety Button */}
          <button
            onClick={handleSafetyClose}
            title="Close (Auto-snoozes if not checked)"
            className="p-1.5 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-5 sm:p-6 space-y-5 bg-slate-900/90 text-xs text-slate-300">
          
          {/* Time & Location Information Card */}
          <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
            {isEvent && event && (
              <>
                <div className="flex items-center gap-2 text-slate-200 font-mono text-xs">
                  <Clock className="w-4 h-4 text-indigo-400 shrink-0" />
                  <span className="font-bold">{formatInTimezone(event.startTime, selectedTimezone)}</span>
                  <span className="text-slate-600">·</span>
                  <span className="text-slate-400">{format(new Date(event.startTime), 'EEEE, MMMM d, yyyy')}</span>
                </div>

                {event.location && (
                  <div className="flex items-center gap-2 text-slate-300">
                    <MapPin className="w-4 h-4 text-slate-500 shrink-0" />
                    <span>{event.location}</span>
                  </div>
                )}
              </>
            )}

            {isBirthday && bdayDetails && (
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-pink-300 font-bold">
                  <Gift className="w-4 h-4 text-pink-400" />
                  <span>{bdayDetails.isToday ? "Today is their special day!" : bdayDetails.isTomorrow ? "Tomorrow!" : `Coming up on ${birthday?.birthDate}`}</span>
                </div>
                {bdayDetails.turningAge && (
                  <p className="text-slate-400 pl-6">Turning {bdayDetails.turningAge} years old.</p>
                )}
              </div>
            )}
          </div>

          {/* Linked Attendees */}
          {isEvent && linkedContactsList.length > 0 && (
            <div className="space-y-1.5">
              <span className="text-[10px] font-mono uppercase text-slate-400 font-bold flex items-center gap-1">
                <Users className="w-3.5 h-3.5 text-cyan-400" />
                <span>Attendees ({linkedContactsList.length})</span>
              </span>
              <div className="flex items-center gap-1.5 flex-wrap">
                {linkedContactsList.map(c => (
                  <span
                    key={c.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-200"
                  >
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: c.avatarColor || '#3B82F6' }}
                    />
                    <span>{c.name}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Agenda / Description Preview */}
          {isEvent && event?.description && (
            <div className="space-y-1.5">
              <span className="text-[10px] font-mono uppercase text-slate-400 font-bold">Agenda Notes</span>
              <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 text-slate-300 max-h-28 overflow-y-auto leading-relaxed">
                <SafeRichTextViewer html={event.description} />
              </div>
            </div>
          )}

          {/* Safety Warning Banner */}
          <div className="p-3 rounded-xl bg-indigo-950/40 border border-indigo-800/60 text-indigo-300 text-[11px] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-indigo-400 shrink-0" />
            <span>Select an action below to complete or snooze this notification. If closed without checking, it auto-snoozes for 5 minutes.</span>
          </div>

          {/* Primary Action Buttons Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
            {/* Mark Done / Complete Button */}
            <button
              type="button"
              onClick={handleMarkDone}
              className="px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition-all shadow-md shadow-emerald-950 active:scale-95 whitespace-nowrap"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-100 shrink-0" />
              <span>{isEvent ? 'Mark Completed' : 'Mark Wished 🎂'}</span>
            </button>

            {/* Edit Button */}
            <button
              type="button"
              onClick={handleEdit}
              className="px-3.5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition-all shadow-md shadow-indigo-950 active:scale-95 whitespace-nowrap"
            >
              <Edit className="w-4 h-4 text-indigo-100 shrink-0" />
              <span>Edit Details</span>
            </button>

            {/* Prominent Acknowledge & Dismiss Button */}
            <button
              type="button"
              onClick={handleDismiss}
              className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white font-semibold text-xs flex items-center justify-center gap-1.5 border border-slate-700 transition-all shadow-xs active:scale-95 whitespace-nowrap"
            >
              <BellOff className="w-4 h-4 text-slate-400 shrink-0" />
              <span>Acknowledge & Dismiss</span>
            </button>
          </div>

          {/* Quick Snooze Options Strip */}
          <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-3">
            <span className="text-[11px] text-slate-400 font-mono flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>Quick Snooze:</span>
            </span>
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => handleSnooze(5)}
                className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-amber-300 text-xs font-mono transition-colors"
              >
                5m
              </button>
              <button
                type="button"
                onClick={() => handleSnooze(15)}
                className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-amber-300 text-xs font-mono transition-colors"
              >
                15m
              </button>
              <button
                type="button"
                onClick={() => handleSnooze(30)}
                className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-amber-300 text-xs font-mono transition-colors"
              >
                30m
              </button>
              <button
                type="button"
                onClick={() => handleSnooze(60)}
                className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-amber-300 text-xs font-mono transition-colors"
              >
                1h
              </button>
            </div>
          </div>

        </div>

      </div>
    </div>
  );
};
