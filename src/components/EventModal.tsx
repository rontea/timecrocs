import React, { useEffect, useState } from 'react';
import { X, Calendar, Clock, Tag, Repeat, MapPin, AlignLeft, Volume2, Trash2, Globe, RefreshCw, Users, Check, CheckCircle2, ChevronDown, Bell } from 'lucide-react';
import { CalendarEvent, CustomTag, RecurrencePattern, EventStatus, ContactItem } from '../types/index.js';
import { MAJOR_TIMEZONES } from '../utils/timezone.js';
import { playSound } from '../utils/sound.js';
import { format } from 'date-fns';
import { RichTextEditor } from './RichTextEditor.js';
import { DatePickerField, TimePickerField } from './DateTimePickerFields.js';

interface EventModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (event: CalendarEvent) => void;
  onDelete?: (id: string) => void;
  initialEvent?: CalendarEvent | null;
  tags: CustomTag[];
  contacts?: ContactItem[];
  defaultDate?: Date;
  initialContactId?: string;
  onSnoozeAlert?: (eventId: string, minutes: number) => void;
}

// Ultra-smart Auto-Correction for typed Date inputs
function autoCorrectTypedDate(inputStr: string): { display: string; iso: string } {
  if (!inputStr || !inputStr.trim()) {
    const now = new Date();
    return { display: format(now, 'EEE MM/dd/yyyy'), iso: format(now, 'yyyy-MM-dd') };
  }

  const str = inputStr.trim().toLowerCase();
  const now = new Date();

  if (str === 'tomorrow') {
    const d = new Date(now);
    d.setDate(d.getDate() + 1);
    return { display: format(d, 'EEE MM/dd/yyyy'), iso: format(d, 'yyyy-MM-dd') };
  }
  if (str === 'today') {
    return { display: format(now, 'EEE MM/dd/yyyy'), iso: format(now, 'yyyy-MM-dd') };
  }

  // Handle digits only e.g. "1029", "102926", "10292026"
  const digitsMatch = str.match(/^(\d{2})(\d{2})(\d{2,4})?$/);
  if (digitsMatch) {
    const month = digitsMatch[1];
    const day = digitsMatch[2];
    let year = digitsMatch[3] || now.getFullYear().toString();
    if (year.length === 2) year = `20${year}`;

    const parsedD = new Date(`${year}-${month}-${day}T00:00:00`);
    if (!isNaN(parsedD.getTime())) {
      return { display: format(parsedD, 'EEE MM/dd/yyyy'), iso: `${year}-${month}-${day}` };
    }
  }

  // Handle "10/29" or "10-29" without year
  const monthDayMatch = str.match(/^(\d{1,2})[\/\-](\d{1,2})$/);
  if (monthDayMatch) {
    const m = monthDayMatch[1].padStart(2, '0');
    const d = monthDayMatch[2].padStart(2, '0');
    const y = now.getFullYear();
    const parsedD = new Date(`${y}-${m}-${d}T00:00:00`);
    if (!isNaN(parsedD.getTime())) {
      return { display: format(parsedD, 'EEE MM/dd/yyyy'), iso: `${y}-${m}-${d}` };
    }
  }

  // Handle "10/29/2026", "10/29/26", "Thu 10/29/2026"
  const fullMatch = str.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
  if (fullMatch) {
    const m = fullMatch[1].padStart(2, '0');
    const d = fullMatch[2].padStart(2, '0');
    let y = fullMatch[3];
    if (y.length === 2) y = `20${y}`;
    const parsedD = new Date(`${y}-${m}-${d}T00:00:00`);
    if (!isNaN(parsedD.getTime())) {
      return { display: format(parsedD, 'EEE MM/dd/yyyy'), iso: `${y}-${m}-${d}` };
    }
  }

  // Fallback
  const parsed = new Date(inputStr);
  if (!isNaN(parsed.getTime())) {
    return { display: format(parsed, 'EEE MM/dd/yyyy'), iso: format(parsed, 'yyyy-MM-dd') };
  }

  return { display: format(now, 'EEE MM/dd/yyyy'), iso: format(now, 'yyyy-MM-dd') };
}

// Ultra-smart Auto-Correction for typed Time inputs (e.g. "1025", "1025am", "1025p", "230p", "1430", "9")
function autoCorrectTypedTime(inputStr: string): string {
  if (!inputStr || !inputStr.trim()) return '10:00 AM';

  const str = inputStr.trim().toLowerCase().replace(/[\.,]/g, ':');

  // Check digits e.g. "1025", "1430", "930", "9"
  const digitsMatch = str.match(/^(\d{1,4})\s*(a|p|am|pm)?$/);
  if (digitsMatch) {
    const digits = digitsMatch[1];
    const meridian = digitsMatch[2];
    let hour = 10;
    let minute = 0;

    if (digits.length === 1 || digits.length === 2) {
      hour = parseInt(digits, 10);
      minute = 0;
    } else if (digits.length === 3) {
      hour = parseInt(digits.substring(0, 1), 10);
      minute = parseInt(digits.substring(1), 10);
    } else if (digits.length === 4) {
      hour = parseInt(digits.substring(0, 2), 10);
      minute = parseInt(digits.substring(2), 10);
    }

    if (meridian?.startsWith('p') && hour < 12) hour += 12;
    if (meridian?.startsWith('a') && hour === 12) hour = 0;

    if (hour > 23) hour = 23;
    if (minute > 59) minute = 59;

    const period = hour >= 12 ? 'PM' : 'AM';
    const displayH = hour % 12 === 0 ? 12 : hour % 12;
    return `${displayH}:${minute.toString().padStart(2, '0')} ${period}`;
  }

  // Standard "10:25", "10:25a", "2:30pm"
  const colonMatch = str.match(/^(\d{1,2}):(\d{1,2})\s*(a|p|am|pm)?$/);
  if (colonMatch) {
    let hour = parseInt(colonMatch[1], 10);
    let minute = parseInt(colonMatch[2], 10);
    const meridian = colonMatch[3];

    if (meridian?.startsWith('p') && hour < 12) hour += 12;
    if (meridian?.startsWith('a') && hour === 12) hour = 0;

    if (hour > 23) hour = 23;
    if (minute > 59) minute = 59;

    const period = hour >= 12 ? 'PM' : 'AM';
    const displayH = hour % 12 === 0 ? 12 : hour % 12;
    return `${displayH}:${minute.toString().padStart(2, '0')} ${period}`;
  }

  return '10:00 AM';
}

function parseDisplayTimeTo24H(displayStr: string): string {
  const corrected = autoCorrectTypedTime(displayStr);
  const match = corrected.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (match) {
    let hour = parseInt(match[1], 10);
    const minute = match[2];
    const period = match[3].toUpperCase();

    if (period === 'PM' && hour < 12) hour += 12;
    if (period === 'AM' && hour === 12) hour = 0;

    return `${hour.toString().padStart(2, '0')}:${minute}`;
  }
  return '10:00';
}

export const EventModal: React.FC<EventModalProps> = ({
  isOpen,
  onClose,
  onSave,
  onDelete,
  initialEvent,
  tags,
  contacts = [],
  defaultDate,
  initialContactId,
  onSnoozeAlert
}) => {
  const hasSpecificTime = Boolean(defaultDate && (defaultDate.getHours() !== 0 || defaultDate.getMinutes() !== 0));
  const startDt = initialEvent
    ? new Date(initialEvent.startTime)
    : defaultDate
    ? (hasSpecificTime ? new Date(defaultDate.getTime()) : new Date(new Date(defaultDate).setHours(10, 0, 0, 0)))
    : new Date();

  const endDt = initialEvent
    ? new Date(initialEvent.endTime)
    : defaultDate
    ? (hasSpecificTime ? new Date(defaultDate.getTime() + 30 * 60000) : new Date(new Date(defaultDate).setHours(10, 30, 0, 0)))
    : new Date(Date.now() + 30 * 60000);

  const now = new Date();
  const isPastOrCurrent = startDt <= now || endDt <= now;

  const [title, setTitle] = useState(initialEvent?.title || '');
  const [startDateDisplay, setStartDateDisplay] = useState(format(startDt, 'EEE MM/dd/yyyy'));
  const [startTimeDisplay, setStartTimeDisplay] = useState(format(startDt, 'h:mm a'));

  const [endDateDisplay, setEndDateDisplay] = useState(format(endDt, 'EEE MM/dd/yyyy'));
  const [endTimeDisplay, setEndTimeDisplay] = useState(format(endDt, 'h:mm a'));

  const [isAllDay, setIsAllDay] = useState<boolean>(initialEvent?.isAllDay || false);
  const [showTimezones, setShowTimezones] = useState<boolean>(Boolean(initialEvent?.timezone));
  const [timezone, setTimezone] = useState<string>(
    initialEvent?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  );

  const [showRecurring, setShowRecurring] = useState<boolean>(initialEvent?.recurrence !== 'none' && Boolean(initialEvent?.recurrence));
  const [recurrence, setRecurrence] = useState<RecurrencePattern>(initialEvent?.recurrence || 'none');

  const [description, setDescription] = useState(initialEvent?.description || '');
  const [location, setLocation] = useState(initialEvent?.location || '');
  const [status, setStatus] = useState<EventStatus>(initialEvent?.status || 'scheduled');
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>(initialEvent?.tagIds || []);
  
  const initialSelectedContacts = initialEvent?.contactIds || (initialContactId ? [initialContactId] : []);
  const [selectedContactIds, setSelectedContactIds] = useState<string[]>(initialSelectedContacts);

  // Snooze and quick status controls
  const [showSnoozeMenu, setShowSnoozeMenu] = useState(false);
  const [snoozeFeedback, setSnoozeFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const nextHasSpecificTime = Boolean(defaultDate && (defaultDate.getHours() !== 0 || defaultDate.getMinutes() !== 0));
    const nextStartDt = initialEvent
      ? new Date(initialEvent.startTime)
      : defaultDate
      ? (nextHasSpecificTime ? new Date(defaultDate.getTime()) : new Date(new Date(defaultDate).setHours(10, 0, 0, 0)))
      : new Date();
    const nextEndDt = initialEvent
      ? new Date(initialEvent.endTime)
      : defaultDate
      ? (nextHasSpecificTime ? new Date(defaultDate.getTime() + 30 * 60000) : new Date(new Date(defaultDate).setHours(10, 30, 0, 0)))
      : new Date(Date.now() + 30 * 60000);

    setTitle(initialEvent?.title || '');
    setStartDateDisplay(format(nextStartDt, 'EEE MM/dd/yyyy'));
    setStartTimeDisplay(format(nextStartDt, 'h:mm a'));
    setEndDateDisplay(format(nextEndDt, 'EEE MM/dd/yyyy'));
    setEndTimeDisplay(format(nextEndDt, 'h:mm a'));
    setIsAllDay(initialEvent?.isAllDay || false);
    setShowTimezones(Boolean(initialEvent?.timezone));
    setTimezone(initialEvent?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
    setShowRecurring(initialEvent?.recurrence !== 'none' && Boolean(initialEvent?.recurrence));
    setRecurrence(initialEvent?.recurrence || 'none');
    setDescription(initialEvent?.description || '');
    setLocation(initialEvent?.location || '');
    setStatus(initialEvent?.status || 'scheduled');
    setSelectedTagIds(initialEvent?.tagIds || []);
    setSelectedContactIds(initialEvent?.contactIds || (initialContactId ? [initialContactId] : []));
    setShowSnoozeMenu(false);
    setSnoozeFeedback(null);
  }, [isOpen, initialEvent, defaultDate, initialContactId]);

  if (!isOpen) return null;

  const toggleTag = (tagId: string) => {
    if (selectedTagIds.includes(tagId)) {
      setSelectedTagIds(selectedTagIds.filter(id => id !== tagId));
    } else {
      setSelectedTagIds([...selectedTagIds, tagId]);
      const tagObj = tags.find(t => t.id === tagId);
      if (tagObj) playSound(tagObj.soundType);
    }
  };

  const toggleContact = (contactId: string) => {
    if (selectedContactIds.includes(contactId)) {
      setSelectedContactIds(selectedContactIds.filter(id => id !== contactId));
    } else {
      setSelectedContactIds([...selectedContactIds, contactId]);
    }
  };

  // Immediate "Mark as Done" action
  const handleMarkAsDoneNow = () => {
    setStatus('completed');
    if (initialEvent) {
      const updated: CalendarEvent = {
        ...initialEvent,
        title: title.trim() || initialEvent.title,
        status: 'completed',
        updatedAt: new Date().toISOString()
      };
      onSave(updated);
      playSound('crystal_pulse');
      onClose();
    }
  };

  // Immediate "Re-open Appointment" action
  const handleReopenAppointment = () => {
    setStatus('scheduled');
    if (initialEvent) {
      const updated: CalendarEvent = {
        ...initialEvent,
        title: title.trim() || initialEvent.title,
        status: 'scheduled',
        updatedAt: new Date().toISOString()
      };
      onSave(updated);
      playSound('soft_bell');
      setSnoozeFeedback('Appointment marked as scheduled.');
      setTimeout(() => setSnoozeFeedback(null), 3000);
    }
  };

  // Snooze audio reminder alert
  const handleSnoozeAlert = (mins: number) => {
    const evtId = initialEvent?.id;
    if (evtId) {
      const snoozeUntil = Date.now() + mins * 60 * 1000;
      try {
        const stored = JSON.parse(localStorage.getItem('chronos_snoozed_events') || '{}');
        stored[evtId] = { snoozeUntil, minutes: mins };
        localStorage.setItem('chronos_snoozed_events', JSON.stringify(stored));
        window.dispatchEvent(new CustomEvent('chronos_snooze_event', { detail: { eventId: evtId, snoozeUntil, minutes: mins } }));
      } catch {}

      if (onSnoozeAlert) {
        onSnoozeAlert(evtId, mins);
      }
      playSound('subtle_click');
      setSnoozeFeedback(`Reminder alert snoozed for ${mins} minutes. Notification will alert at ${format(new Date(snoozeUntil), 'h:mm a')}.`);
      setTimeout(() => setSnoozeFeedback(null), 5000);
    } else {
      setSnoozeFeedback(`Reminder will snooze after appointment is saved.`);
      setTimeout(() => setSnoozeFeedback(null), 3000);
    }
    setShowSnoozeMenu(false);
  };

  // Postpone appointment meeting time
  const handlePostponeMeeting = (mins: number) => {
    try {
      const startCorrected = autoCorrectTypedDate(startDateDisplay);
      const start24 = parseDisplayTimeTo24H(startTimeDisplay);
      const currentStart = new Date(`${startCorrected.iso}T${start24}:00`);

      const endCorrected = autoCorrectTypedDate(endDateDisplay);
      const end24 = parseDisplayTimeTo24H(endTimeDisplay);
      const currentEnd = new Date(`${endCorrected.iso}T${end24}:00`);

      const newStart = new Date(currentStart.getTime() + mins * 60000);
      const newEnd = new Date(currentEnd.getTime() + mins * 60000);

      setStartDateDisplay(format(newStart, 'EEE MM/dd/yyyy'));
      setStartTimeDisplay(format(newStart, 'h:mm a'));
      setEndDateDisplay(format(newEnd, 'EEE MM/dd/yyyy'));
      setEndTimeDisplay(format(newEnd, 'h:mm a'));

      const displayTxt = mins >= 60 ? `${mins / 60} hour` : `${mins} minutes`;
      setSnoozeFeedback(`Meeting postponed by +${displayTxt} to ${format(newStart, 'h:mm a')}. Click 'Save Appointment' to confirm.`);
      playSound('subtle_click');
      setTimeout(() => setSnoozeFeedback(null), 5000);
    } catch (e) {
      console.warn('Error postponing meeting:', e);
    }
    setShowSnoozeMenu(false);
  };

  // Move appointment to tomorrow
  const handleMoveToTomorrow = () => {
    try {
      const startCorrected = autoCorrectTypedDate(startDateDisplay);
      const start24 = parseDisplayTimeTo24H(startTimeDisplay);
      const currentStart = new Date(`${startCorrected.iso}T${start24}:00`);
      currentStart.setDate(currentStart.getDate() + 1);

      const endCorrected = autoCorrectTypedDate(endDateDisplay);
      const end24 = parseDisplayTimeTo24H(endTimeDisplay);
      const currentEnd = new Date(`${endCorrected.iso}T${end24}:00`);
      currentEnd.setDate(currentEnd.getDate() + 1);

      setStartDateDisplay(format(currentStart, 'EEE MM/dd/yyyy'));
      setEndDateDisplay(format(currentEnd, 'EEE MM/dd/yyyy'));

      setSnoozeFeedback(`Meeting moved to tomorrow (${format(currentStart, 'EEE MM/dd')}). Click 'Save Appointment' to confirm.`);
      playSound('subtle_click');
      setTimeout(() => setSnoozeFeedback(null), 5000);
    } catch (e) {
      console.warn('Error moving meeting to tomorrow:', e);
    }
    setShowSnoozeMenu(false);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const startCorrected = autoCorrectTypedDate(startDateDisplay);
    const endCorrected = autoCorrectTypedDate(endDateDisplay);

    const start24 = parseDisplayTimeTo24H(startTimeDisplay);
    const end24 = parseDisplayTimeTo24H(endTimeDisplay);

    const startISO = new Date(`${startCorrected.iso}T${start24}:00`).toISOString();
    const endISO = new Date(`${endCorrected.iso}T${end24}:00`).toISOString();

    const savedEvent: CalendarEvent = {
      id: initialEvent ? initialEvent.id : `evt-${Date.now()}`,
      title,
      description,
      startTime: startISO,
      endTime: endISO,
      timezone,
      isAllDay,
      recurrence: showRecurring ? recurrence : 'none',
      status,
      location,
      kanbanOrder: initialEvent ? initialEvent.kanbanOrder : 1,
      tagIds: selectedTagIds,
      contactIds: selectedContactIds,
      createdAt: initialEvent ? initialEvent.createdAt : new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    onSave(savedEvent);
    onClose();
  };

  // Generate 15-min autocomplete options for dropdown choosing
  const timeDisplayOptions: string[] = [];
  for (let h = 0; h < 24; h++) {
    for (let m = 0; m < 60; m += 15) {
      const period = h >= 12 ? 'PM' : 'AM';
      const displayH = h % 12 === 0 ? 12 : h % 12;
      const mm = m.toString().padStart(2, '0');
      timeDisplayOptions.push(`${displayH}:${mm} ${period}`);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in">
      <div className="bg-slate-900 border border-slate-800 rounded-xl sm:rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col max-h-[94vh]">
        {/* Modal Top Bar */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-slate-800 bg-slate-900/90 shrink-0">
          <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
            <Calendar className="w-4 h-4 text-indigo-400" />
            <span>{initialEvent ? 'Edit Appointment' : 'New Appointment'}</span>
          </h2>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Form Body */}
        <form onSubmit={handleSave} className="p-4 sm:p-6 space-y-4 sm:space-y-5 overflow-y-auto flex-1">
          {/* Quick Action Strip: Done & Snooze */}
          <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
            {/* Status / Done Section */}
            <div className="flex items-center gap-2">
              {status === 'completed' ? (
                <div className="flex items-center gap-2">
                  <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-950/90 text-emerald-300 border border-emerald-800">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Completed</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleReopenAppointment}
                    className="px-2.5 py-1.5 text-xs text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-750 rounded-xl border border-slate-700 transition-colors"
                  >
                    Re-open
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleMarkAsDoneNow}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-all shadow-sm shadow-emerald-950 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-100" />
                  <span>Mark as Done</span>
                </button>
              )}

              {status !== 'completed' && (
                <span className="text-[11px] font-mono uppercase text-slate-400 bg-slate-900 border border-slate-800 px-2.5 py-1 rounded-lg">
                  {status}
                </span>
              )}
            </div>

            {/* Snooze & Postpone Section */}
            <div className="relative flex items-center gap-2 flex-wrap">
              {status !== 'completed' && (isPastOrCurrent || initialEvent) && (
                <button
                  type="button"
                  onClick={handleMarkAsDoneNow}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-all shadow-sm shadow-emerald-950 cursor-pointer whitespace-nowrap"
                  title="Quick Complete: Mark appointment completed immediately"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-100" />
                  <span>Quick Complete</span>
                </button>
              )}

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowSnoozeMenu(!showSnoozeMenu)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-750 text-amber-300 border border-amber-500/30 hover:border-amber-500/60 transition-all cursor-pointer shadow-sm"
                >
                  <Clock className="w-3.5 h-3.5 text-amber-400" />
                  <span>Snooze / Postpone</span>
                  <ChevronDown className="w-3 h-3 text-amber-400" />
                </button>

                {showSnoozeMenu && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="absolute top-full right-0 mt-2 w-56 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl p-1.5 z-50 text-slate-200 animate-fade-in text-xs font-medium space-y-0.5"
                  >
                    {/* Section 1: Snooze Audio Alert */}
                    <div className="px-2 py-1 text-[10px] font-mono uppercase tracking-wider text-amber-400 flex items-center gap-1 border-b border-slate-800/80 mb-1">
                      <Bell className="w-3 h-3" />
                      <span>Snooze Alert Reminder</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSnoozeAlert(5)}
                      className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-slate-800 hover:text-white flex items-center justify-between transition-colors"
                    >
                      <span>Remind in 5 minutes</span>
                      <span className="text-[10px] text-slate-500 font-mono">5m</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSnoozeAlert(10)}
                      className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-slate-800 hover:text-white flex items-center justify-between transition-colors"
                    >
                      <span>Remind in 10 minutes</span>
                      <span className="text-[10px] text-slate-500 font-mono">10m</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSnoozeAlert(15)}
                      className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-slate-800 hover:text-white flex items-center justify-between transition-colors"
                    >
                      <span>Remind in 15 minutes</span>
                      <span className="text-[10px] text-slate-500 font-mono">15m</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSnoozeAlert(30)}
                      className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-slate-800 hover:text-white flex items-center justify-between transition-colors"
                    >
                      <span>Remind in 30 minutes</span>
                      <span className="text-[10px] text-slate-500 font-mono">30m</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSnoozeAlert(60)}
                      className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-slate-800 hover:text-white flex items-center justify-between transition-colors"
                    >
                      <span>Remind in 1 hour</span>
                      <span className="text-[10px] text-slate-500 font-mono">60m</span>
                    </button>

                    <div className="border-t border-slate-800 my-1 pt-1" />

                    {/* Section 2: Postpone Meeting Time */}
                    <div className="px-2 py-1 text-[10px] font-mono uppercase tracking-wider text-indigo-400 flex items-center gap-1 border-b border-slate-800/80 mb-1">
                      <Clock className="w-3 h-3" />
                      <span>Postpone Meeting Time</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handlePostponeMeeting(15)}
                      className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-slate-800 hover:text-white flex items-center justify-between transition-colors"
                    >
                      <span>Delay +15 minutes</span>
                      <span className="text-[10px] text-slate-500 font-mono">+15m</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePostponeMeeting(30)}
                      className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-slate-800 hover:text-white flex items-center justify-between transition-colors"
                    >
                      <span>Delay +30 minutes</span>
                      <span className="text-[10px] text-slate-500 font-mono">+30m</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePostponeMeeting(60)}
                      className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-slate-800 hover:text-white flex items-center justify-between transition-colors"
                    >
                      <span>Delay +1 hour</span>
                      <span className="text-[10px] text-slate-500 font-mono">+1h</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleMoveToTomorrow}
                      className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-slate-800 hover:text-white flex items-center justify-between transition-colors"
                    >
                      <span>Postpone to Tomorrow</span>
                      <span className="text-[10px] text-slate-500 font-mono">+1d</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Feedback message banner if snooze or postponed */}
          {snoozeFeedback && (
            <div className="p-2.5 rounded-xl bg-amber-950/70 border border-amber-800/80 text-amber-200 text-xs flex items-center justify-between gap-2 animate-fade-in">
              <span className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>{snoozeFeedback}</span>
              </span>
              <button
                type="button"
                onClick={() => setSnoozeFeedback(null)}
                className="text-amber-400 hover:text-amber-200 text-xs px-1"
              >
                ✕
              </button>
            </div>
          )}

          {/* Title Row */}
          <div>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Title"
              className="w-full text-lg font-medium bg-transparent border-b border-slate-800 pb-2 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition-colors"
            />
          </div>

          {/* Start and End Rows */}
          <div className="space-y-3 pt-2">
            {/* Start Time Row */}
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs font-medium text-slate-400 w-20 shrink-0">
                Start time
              </span>

              {/* Click to open Calendar Picker or Type directly */}
              <DatePickerField
                inline
                editableText
                required
                value={autoCorrectTypedDate(startDateDisplay).iso}
                displayText={startDateDisplay}
                onTextChange={setStartDateDisplay}
                onTextBlur={() => {
                  const corrected = autoCorrectTypedDate(startDateDisplay);
                  setStartDateDisplay(corrected.display);
                }}
                onChange={(iso) => {
                  if (iso) {
                    const d = new Date(`${iso}T00:00:00`);
                    setStartDateDisplay(format(d, 'EEE MM/dd/yyyy'));
                  }
                }}
                placeholder="Thu 10/29/2026"
                ariaLabel="Start date"
                title="Click to select date from calendar or type directly (e.g. 1029, tomorrow)"
                className="w-38 px-3 py-1.5 text-xs bg-slate-800/90 border border-slate-700 rounded-lg text-slate-100 font-mono focus:outline-none focus:border-indigo-500"
              />

              {/* Click to open Time Picker or Type directly */}
              {!isAllDay && (
                <TimePickerField
                  inline
                  editableText
                  clockFormat="12h"
                  value={parseDisplayTimeTo24H(startTimeDisplay)}
                  displayText={startTimeDisplay}
                  onTextChange={setStartTimeDisplay}
                  onTextBlur={() => {
                    setStartTimeDisplay(autoCorrectTypedTime(startTimeDisplay));
                  }}
                  onChange={(hhmm) => {
                    setStartTimeDisplay(autoCorrectTypedTime(hhmm));
                  }}
                  placeholder="10:00 AM"
                  ariaLabel="Start time"
                  title="Click to select time or type directly (e.g. 230p)"
                  className="w-30 px-2.5 py-1.5 text-xs bg-slate-800/90 border border-slate-700 rounded-lg text-slate-100 font-mono focus:outline-none focus:border-indigo-500"
                />
              )}

              {/* Checkboxes on right */}
              <div className="flex items-center gap-4 ml-auto text-xs text-slate-300">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isAllDay}
                    onChange={(e) => setIsAllDay(e.target.checked)}
                    className="w-3.5 h-3.5 rounded border-slate-700 bg-slate-800 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>All day</span>
                </label>

                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showTimezones}
                    onChange={(e) => setShowTimezones(e.target.checked)}
                    className="w-3.5 h-3.5 rounded border-slate-700 bg-slate-800 text-indigo-600 focus:ring-indigo-500"
                  />
                  <Globe className="w-3.5 h-3.5 text-indigo-400" />
                  <span>Time zones</span>
                </label>
              </div>
            </div>

            {/* Timezones Dropdown */}
            {showTimezones && (
              <div className="flex items-center gap-3 pl-23 py-1">
                <span className="text-xs text-slate-400 font-medium shrink-0">Timezone:</span>
                <select
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="px-3 py-1.5 text-xs bg-slate-800 border border-slate-700 rounded-lg text-slate-200 font-mono focus:outline-none"
                >
                  {MAJOR_TIMEZONES.map(tz => (
                    <option key={tz.code} value={tz.code}>
                      {tz.name} ({tz.city})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* End Time Row */}
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs font-medium text-slate-400 w-20 shrink-0">
                End time
              </span>

              {/* Click to open Calendar Picker or Type directly */}
              <DatePickerField
                inline
                editableText
                required
                value={autoCorrectTypedDate(endDateDisplay).iso}
                displayText={endDateDisplay}
                onTextChange={setEndDateDisplay}
                onTextBlur={() => {
                  const corrected = autoCorrectTypedDate(endDateDisplay);
                  setEndDateDisplay(corrected.display);
                }}
                onChange={(iso) => {
                  if (iso) {
                    const d = new Date(`${iso}T00:00:00`);
                    setEndDateDisplay(format(d, 'EEE MM/dd/yyyy'));
                  }
                }}
                placeholder="Thu 10/29/2026"
                ariaLabel="End date"
                title="Click to select date from calendar or type directly (e.g. 1029, tomorrow)"
                className="w-38 px-3 py-1.5 text-xs bg-slate-800/90 border border-slate-700 rounded-lg text-slate-100 font-mono focus:outline-none focus:border-indigo-500"
              />

              {/* Click to open Time Picker or Type directly */}
              {!isAllDay && (
                <TimePickerField
                  inline
                  editableText
                  clockFormat="12h"
                  value={parseDisplayTimeTo24H(endTimeDisplay)}
                  displayText={endTimeDisplay}
                  onTextChange={setEndTimeDisplay}
                  onTextBlur={() => {
                    setEndTimeDisplay(autoCorrectTypedTime(endTimeDisplay));
                  }}
                  onChange={(hhmm) => {
                    setEndTimeDisplay(autoCorrectTypedTime(hhmm));
                  }}
                  placeholder="10:25 AM"
                  ariaLabel="End time"
                  title="Click to select time or type directly (e.g. 230p)"
                  className="w-30 px-2.5 py-1.5 text-xs bg-slate-800/90 border border-slate-700 rounded-lg text-slate-100 font-mono focus:outline-none focus:border-indigo-500"
                />
              )}

              {/* Action Link on Right: Make Recurring */}
              <div className="ml-auto">
                <button
                  type="button"
                  onClick={() => setShowRecurring(!showRecurring)}
                  className="flex items-center gap-1.5 text-xs font-medium text-sky-400 hover:text-sky-300 transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{showRecurring ? 'Recurring Options' : 'Make Recurring'}</span>
                </button>
              </div>
            </div>

            {/* Recurring Selector */}
            {showRecurring && (
              <div className="flex items-center gap-3 pl-23 py-1">
                <span className="text-xs text-slate-400 font-medium shrink-0">Recurrence:</span>
                <select
                  value={recurrence}
                  onChange={(e) => setRecurrence(e.target.value as RecurrencePattern)}
                  className="px-3 py-1.5 text-xs bg-slate-800 border border-slate-700 rounded-lg text-slate-200 focus:outline-none"
                >
                  <option value="none">Does not repeat</option>
                  <option value="daily">Every Day</option>
                  <option value="workdays">Every Workday (Mon-Fri)</option>
                  <option value="weekly">Every Week</option>
                  <option value="biweekly">Every 2 Weeks</option>
                  <option value="monthly">Every Month</option>
                  <option value="yearly">Every Year</option>
                </select>
              </div>
            )}
          </div>

          <hr className="border-slate-800 my-2" />

          {/* Location Row */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="px-3.5 py-1.5 text-xs font-medium text-slate-200 border border-slate-700 rounded-lg hover:bg-slate-800 transition-colors shrink-0"
            >
              Location
            </button>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Add location, room, or meeting link..."
              className="flex-1 px-3.5 py-1.5 text-xs bg-slate-800/80 border border-slate-700/80 rounded-lg text-white focus:outline-none focus:border-indigo-500"
            />
          </div>

          {/* Attendees & Linked Contacts */}
          {contacts.length > 0 && (
            <div className="pt-1">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-400 block mb-2 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Attendees & Linked Contacts</span>
                </span>
                <span className="text-[10px] text-slate-500 font-normal">
                  {selectedContactIds.length} selected
                </span>
              </label>
              <div className="flex flex-wrap gap-2 max-h-28 overflow-y-auto p-1 border border-slate-800/60 rounded-xl bg-slate-950/40">
                {contacts.map(c => {
                  const isSelected = selectedContactIds.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => toggleContact(c.id)}
                      className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-all ${
                        isSelected
                          ? 'bg-cyan-950/60 text-cyan-300 border-cyan-500/80 ring-1 ring-cyan-500/40 shadow-sm'
                          : 'bg-slate-900/90 text-slate-400 border-slate-800 hover:border-slate-700 hover:text-slate-200'
                      }`}
                    >
                      <div
                        className="w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold text-white shrink-0"
                        style={{ backgroundColor: c.avatarColor || '#3B82F6' }}
                      >
                        {c.name[0]?.toUpperCase() || 'C'}
                      </div>
                      <span className="truncate max-w-[120px]">{c.name}</span>
                      {isSelected && <Check className="w-3 h-3 text-cyan-400" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <hr className="border-slate-800 my-2" />

          {/* Custom Tags & Audio Notification Alerts */}
          <div>
            <label className="text-xs font-bold uppercase tracking-wider text-slate-400 block mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-amber-400" />
                <span>Custom Tags & Audio Alerts</span>
              </span>
              <span className="text-[10px] text-slate-500 font-normal">Click tag to play audio preview</span>
            </label>
            <div className="flex flex-wrap gap-2">
              {tags.map(t => {
                const isSelected = selectedTagIds.includes(t.id);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => toggleTag(t.id)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-all ${
                      isSelected
                        ? 'bg-slate-800 text-white border-indigo-500 ring-1 ring-indigo-500'
                        : 'bg-slate-900 text-slate-400 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: t.color }}
                    />
                    <span>{t.name}</span>
                    <Volume2 className="w-3 h-3 text-slate-500 hover:text-white" />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Detailed Notes & Agenda Checklists (WYSIWYG Word-style Editor) */}
          <div>
            <label className="text-xs font-bold uppercase tracking-wider text-slate-400 block mb-1.5 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <AlignLeft className="w-3.5 h-3.5 text-indigo-400" />
                <span>Detailed Notes & Agenda Checklists</span>
              </span>
              <span className="text-[10px] text-indigo-400 font-mono">Word-style WYSIWYG Formatting</span>
            </label>
            <RichTextEditor
              value={description}
              onChange={setDescription}
              placeholder="Format your meeting agenda, detailed notes, or checklist items..."
              minHeight="140px"
            />
          </div>

          {/* Form Actions */}
          <div className="flex items-center justify-between pt-4 border-t border-slate-800">
            {initialEvent && onDelete ? (
              <button
                type="button"
                onClick={() => {
                  onDelete(initialEvent.id);
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-400 hover:text-red-300 hover:bg-red-950/60 rounded-xl transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Event</span>
              </button>
            ) : <div />}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl transition-colors shadow-sm"
              >
                Save Appointment
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
