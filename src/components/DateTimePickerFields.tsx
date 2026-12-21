import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, Clock, ChevronLeft, ChevronRight, X } from 'lucide-react';
import {
  format,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  addMonths,
  subMonths,
  isSameMonth,
  isSameDay,
  parseISO,
  isValid
} from 'date-fns';

export type PickerAccent = 'indigo' | 'rose' | 'pink' | 'emerald';

const ACCENT_STYLES: Record<
  PickerAccent,
  {
    activeDay: string;
    todayRing: string;
    focusBorder: string;
    activeSlot: string;
    button: string;
    icon: string;
  }
> = {
  indigo: {
    activeDay: 'bg-indigo-600 text-white font-bold shadow-sm',
    todayRing: 'ring-1 ring-indigo-400/70 text-indigo-300',
    focusBorder: 'border-indigo-500 ring-1 ring-indigo-500/30',
    activeSlot: 'bg-indigo-600 text-white font-semibold',
    button: 'text-indigo-400 hover:text-indigo-300',
    icon: 'text-indigo-400'
  },
  rose: {
    activeDay: 'bg-rose-600 text-white font-bold shadow-sm',
    todayRing: 'ring-1 ring-rose-400/70 text-rose-300',
    focusBorder: 'border-rose-500 ring-1 ring-rose-500/30',
    activeSlot: 'bg-rose-600 text-white font-semibold',
    button: 'text-rose-400 hover:text-rose-300',
    icon: 'text-rose-400'
  },
  pink: {
    activeDay: 'bg-pink-600 text-white font-bold shadow-sm',
    todayRing: 'ring-1 ring-pink-400/70 text-pink-300',
    focusBorder: 'border-pink-500 ring-1 ring-pink-500/30',
    activeSlot: 'bg-pink-600 text-white font-semibold',
    button: 'text-pink-400 hover:text-pink-300',
    icon: 'text-pink-400'
  },
  emerald: {
    activeDay: 'bg-emerald-600 text-white font-bold shadow-sm',
    todayRing: 'ring-1 ring-emerald-400/70 text-emerald-300',
    focusBorder: 'border-emerald-500 ring-1 ring-emerald-500/30',
    activeSlot: 'bg-emerald-600 text-white font-semibold',
    button: 'text-emerald-400 hover:text-emerald-300',
    icon: 'text-emerald-400'
  }
};

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December'
];

function getPreferredClockFormat(): '12h' | '24h' {
  try {
    return localStorage.getItem('chronos_clock_format') === '24h' ? '24h' : '12h';
  } catch {
    return '12h';
  }
}

function parseIsoYmd(iso?: string): Date | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const parsed = parseISO(`${iso}T00:00:00`);
  return isValid(parsed) ? parsed : null;
}

function formatHmDisplay(hhmm: string, clockFormat: '12h' | '24h'): string {
  const m = hhmm.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return hhmm;
  const h24 = Math.min(23, Math.max(0, parseInt(m[1], 10)));
  const min = Math.min(59, Math.max(0, parseInt(m[2], 10)));
  if (clockFormat === '24h') {
    return `${String(h24).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
  }
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(min).padStart(2, '0')} ${period}`;
}

const MONTH_LOOKUP: Record<string, number> = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12
};

function buildValidIso(year: number, month: number, day: number): string | null {
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return null;
  if (year < 1900 || year > 2199 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const dt = new Date(year, month - 1, day);
  if (dt.getFullYear() !== year || dt.getMonth() !== month - 1 || dt.getDate() !== day) {
    return null;
  }
  return format(dt, 'yyyy-MM-dd');
}

function expandShortYear(y: number): number {
  if (y >= 100) return y;
  return y <= 69 ? 2000 + y : 1900 + y;
}

export function parseManualDateInput(raw: string, referenceIso?: string): string | null {
  let text = raw.trim();
  if (!text) return null;

  const refDate = parseIsoYmd(referenceIso) || new Date();
  const refYear = refDate.getFullYear();

  const lower = text.toLowerCase();
  if (lower === 'today' || lower === 'tod') {
    return format(new Date(), 'yyyy-MM-dd');
  }
  if (lower === 'tomorrow' || lower === 'tom' || lower === 'tmr') {
    const dt = new Date();
    dt.setDate(dt.getDate() + 1);
    return format(dt, 'yyyy-MM-dd');
  }
  if (lower === 'yesterday' || lower === 'yest') {
    const dt = new Date();
    dt.setDate(dt.getDate() - 1);
    return format(dt, 'yyyy-MM-dd');
  }

  // Strip optional leading weekday name like "Thu 12/10/2026"
  text = text.replace(/^(sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)[a-z]*,?\s+/i, '').trim();

  // YYYY-MM-DD / YYYY/MM/DD / YYYY.MM.DD
  let m = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (m) {
    return buildValidIso(parseInt(m[1], 10), parseInt(m[2], 10), parseInt(m[3], 10));
  }

  // MM/DD/YYYY or MM-DD-YYYY or MM/DD/YY
  m = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/);
  if (m) {
    return buildValidIso(
      expandShortYear(parseInt(m[3], 10)),
      parseInt(m[1], 10),
      parseInt(m[2], 10)
    );
  }

  // MM/DD or MM-DD (defaults to reference/current year)
  m = text.match(/^(\d{1,2})[-/.](\d{1,2})$/);
  if (m) {
    return buildValidIso(refYear, parseInt(m[1], 10), parseInt(m[2], 10));
  }

  // Month name first: "Dec 10, 2026" | "Dec 10 2026" | "Dec 10"
  m = text.match(/^([a-zA-Z]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:[\s,]+(\d{2}|\d{4}))?$/);
  if (m) {
    const monthNum = MONTH_LOOKUP[m[1].toLowerCase()];
    if (monthNum) {
      const yearNum = m[3] ? expandShortYear(parseInt(m[3], 10)) : refYear;
      return buildValidIso(yearNum, monthNum, parseInt(m[2], 10));
    }
  }

  // Day first: "10 Dec 2026" | "10 Dec"
  m = text.match(/^(\d{1,2})(?:st|nd|rd|th)?[\s-]+([a-zA-Z]+)\.?(?:[\s,]+(\d{2}|\d{4}))?$/);
  if (m) {
    const monthNum = MONTH_LOOKUP[m[2].toLowerCase()];
    if (monthNum) {
      const yearNum = m[3] ? expandShortYear(parseInt(m[3], 10)) : refYear;
      return buildValidIso(yearNum, monthNum, parseInt(m[1], 10));
    }
  }

  // Compact digits: YYYYMMDD, MMDDYYYY, MMDDYY, MMDD
  if (/^\d+$/.test(text)) {
    if (text.length === 8) {
      if (text.startsWith('19') || text.startsWith('20')) {
        return buildValidIso(
          parseInt(text.slice(0, 4), 10),
          parseInt(text.slice(4, 6), 10),
          parseInt(text.slice(6, 8), 10)
        );
      }
      return buildValidIso(
        parseInt(text.slice(4, 8), 10),
        parseInt(text.slice(0, 2), 10),
        parseInt(text.slice(2, 4), 10)
      );
    }
    if (text.length === 6) {
      return buildValidIso(
        expandShortYear(parseInt(text.slice(4, 6), 10)),
        parseInt(text.slice(0, 2), 10),
        parseInt(text.slice(2, 4), 10)
      );
    }
    if (text.length === 4) {
      return buildValidIso(
        refYear,
        parseInt(text.slice(0, 2), 10),
        parseInt(text.slice(2, 4), 10)
      );
    }
  }

  return null;
}

export function parseManualTimeInput(raw: string): string | null {
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) return null;

  if (cleaned === 'now') {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  }
  if (cleaned === 'noon') return '12:00';
  if (cleaned === 'midnight') return '00:00';

  const compact = cleaned.replace(/\s+/g, '');
  const periodMatch = compact.match(/(am|pm|a|p)$/);
  const meridiem = periodMatch ? (periodMatch[1].startsWith('p') ? 'pm' : 'am') : null;
  const numPart = periodMatch ? compact.slice(0, -periodMatch[1].length) : compact;

  let hour = NaN;
  let minute = NaN;

  const colonMatch = numPart.match(/^(\d{1,2})[:.](\d{1,2})$/);
  if (colonMatch) {
    hour = parseInt(colonMatch[1], 10);
    minute = parseInt(colonMatch[2], 10);
  } else if (/^\d{1,4}$/.test(numPart)) {
    if (numPart.length <= 2) {
      hour = parseInt(numPart, 10);
      minute = 0;
    } else if (numPart.length === 3) {
      hour = parseInt(numPart.slice(0, 1), 10);
      minute = parseInt(numPart.slice(1, 3), 10);
    } else {
      hour = parseInt(numPart.slice(0, 2), 10);
      minute = parseInt(numPart.slice(2, 4), 10);
    }
  } else {
    return null;
  }

  if (!Number.isFinite(hour) || !Number.isFinite(minute) || minute < 0 || minute > 59) {
    return null;
  }

  if (meridiem) {
    if (hour < 1 || hour > 12) return null;
    if (meridiem === 'am') {
      hour = hour === 12 ? 0 : hour;
    } else {
      hour = hour === 12 ? 12 : hour + 12;
    }
  } else if (hour < 0 || hour > 23) {
    return null;
  }

  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function parseManualDateTimeInput(
  raw: string,
  currentValue: string
): { date: string; time: string } | null {
  const text = raw.trim();
  if (!text) return null;

  const [curDate, curTime] = currentValue && currentValue.includes('T')
    ? [currentValue.split('T')[0] || '', (currentValue.split('T')[1] || '').slice(0, 5)]
    : ['', ''];
  const fallbackDate = parseIsoYmd(curDate) ? curDate : format(new Date(), 'yyyy-MM-dd');
  const fallbackTime = curTime && /^\d{2}:\d{2}$/.test(curTime) ? curTime : format(new Date(), 'HH:mm');

  if (text.toLowerCase() === 'now') {
    const now = new Date();
    return {
      date: format(now, 'yyyy-MM-dd'),
      time: format(now, 'HH:mm')
    };
  }

  // ISO with T or space: "2026-12-10T14:30" or "2026-12-10 14:30"
  const isoMatch = text.match(/^(\d{4}[-/.]\d{1,2}[-/.]\d{1,2})[T\s]+(.+)$/);
  if (isoMatch) {
    const d = parseManualDateInput(isoMatch[1], fallbackDate);
    const t = parseManualTimeInput(isoMatch[2]);
    if (d && t) return { date: d, time: t };
  }

  // Delimited with middle dot or @: "Dec 10, 2026 · 2:30 PM" or "Dec 10 @ 14:30"
  const sepParts = text.split(/\s*[·@]\s*/);
  if (sepParts.length === 2) {
    const d = parseManualDateInput(sepParts[0], fallbackDate);
    const t = parseManualTimeInput(sepParts[1]);
    if (d && t) return { date: d, time: t };
  }

  // Space-separated date + trailing time token: "Dec 10, 2026 2:30 PM" or "12/10/2026 14:30"
  const tailTimeMatch = text.match(/^(.+?)[,\s]+((?:\d{1,2}(?:[:.]\d{1,2})?\s*(?:am|pm|a|p)?)|noon|midnight|now)$/i);
  if (tailTimeMatch) {
    const d = parseManualDateInput(tailTimeMatch[1], fallbackDate);
    const t = parseManualTimeInput(tailTimeMatch[2]);
    if (d && t) return { date: d, time: t };
  }

  // Date-only typed
  const dateOnly = parseManualDateInput(text, fallbackDate);
  if (dateOnly) {
    return { date: dateOnly, time: fallbackTime };
  }

  // Time-only typed
  const timeOnly = parseManualTimeInput(text);
  if (timeOnly) {
    return { date: fallbackDate, time: timeOnly };
  }

  return null;
}

function usePopoverPosition(
  isOpen: boolean,
  triggerRef: React.RefObject<HTMLElement | null>,
  popoverWidth: number,
  estimatedHeight: number
) {
  const [coords, setCoords] = useState<{ top: number; left: number; ready: boolean }>({
    top: 0,
    left: 0,
    ready: false
  });

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 10;

    const clampedWidth = Math.min(popoverWidth, vw - margin * 2);
    let left = rect.left;
    if (left + clampedWidth > vw - margin) {
      left = vw - clampedWidth - margin;
    }
    if (left < margin) left = margin;

    const spaceBelow = vh - rect.bottom - margin;
    const spaceAbove = rect.top - margin;

    let top = rect.bottom + 6;
    if (spaceBelow < estimatedHeight && spaceAbove > spaceBelow) {
      top = Math.max(margin, rect.top - estimatedHeight - 6);
    } else if (top + estimatedHeight > vh - margin) {
      top = Math.max(margin, vh - estimatedHeight - margin);
    }

    setCoords({ top, left, ready: true });
  }, [triggerRef, popoverWidth, estimatedHeight]);

  useEffect(() => {
    if (!isOpen) {
      setCoords(prev => (prev.ready ? { ...prev, ready: false } : prev));
      return;
    }
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isOpen, updatePosition]);

  return coords;
}

function useDismissOnOutsideAndEscape(
  isOpen: boolean,
  onClose: () => void,
  triggerRef: React.RefObject<HTMLElement | null>,
  popoverRef: React.RefObject<HTMLElement | null>
) {
  useEffect(() => {
    if (!isOpen) return;
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      onClose();
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose, triggerRef, popoverRef]);
}

interface CalendarGridPanelProps {
  selectedIso: string;
  onSelectIso: (iso: string) => void;
  min?: string;
  max?: string;
  accent: PickerAccent;
  allowClear?: boolean;
  onClear?: () => void;
}

const CalendarGridPanel: React.FC<CalendarGridPanelProps> = ({
  selectedIso,
  onSelectIso,
  min,
  max,
  accent,
  allowClear = false,
  onClear
}) => {
  const styles = ACCENT_STYLES[accent];
  const today = useMemo(() => new Date(), []);
  const selectedDate = useMemo(() => parseIsoYmd(selectedIso), [selectedIso]);

  const [viewMonth, setViewMonth] = useState<Date>(() => {
    const initial = parseIsoYmd(selectedIso) || new Date();
    return startOfMonth(initial);
  });

  useEffect(() => {
    const parsed = parseIsoYmd(selectedIso);
    if (parsed) {
      setViewMonth(startOfMonth(parsed));
    }
  }, [selectedIso]);

  const yearOptions = useMemo(() => {
    const currentYear = new Date().getFullYear();
    const minYear = Math.min(1920, viewMonth.getFullYear() - 5);
    const maxYear = Math.max(currentYear + 20, viewMonth.getFullYear() + 5);
    const list: number[] = [];
    for (let y = minYear; y <= maxYear; y++) list.push(y);
    return list;
  }, [viewMonth]);

  const days = useMemo(() => {
    const start = startOfWeek(startOfMonth(viewMonth), { weekStartsOn: 0 });
    const end = endOfWeek(endOfMonth(viewMonth), { weekStartsOn: 0 });
    return eachDayOfInterval({ start, end });
  }, [viewMonth]);

  const todayIso = format(today, 'yyyy-MM-dd');
  const isTodayDisabled = Boolean((min && todayIso < min) || (max && todayIso > max));

  return (
    <div className="space-y-2.5 select-none">
      {/* Month / Year Navigation Header */}
      <div className="flex items-center justify-between gap-1.5">
        <button
          type="button"
          onClick={() => setViewMonth(prev => subMonths(prev, 1))}
          aria-label="Previous month"
          className="p-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 transition-colors cursor-pointer shrink-0"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>

        <div className="flex items-center gap-1 flex-1 justify-center">
          <select
            value={viewMonth.getMonth()}
            onChange={e => {
              const next = new Date(viewMonth.getFullYear(), parseInt(e.target.value, 10), 1);
              setViewMonth(next);
            }}
            aria-label="Select month"
            className="px-2 py-1 text-xs font-semibold bg-slate-950 border border-slate-800 rounded-md text-slate-100 focus:outline-none focus:border-indigo-500 cursor-pointer"
          >
            {MONTH_NAMES.map((name, idx) => (
              <option key={name} value={idx}>
                {name}
              </option>
            ))}
          </select>

          <select
            value={viewMonth.getFullYear()}
            onChange={e => {
              const next = new Date(parseInt(e.target.value, 10), viewMonth.getMonth(), 1);
              setViewMonth(next);
            }}
            aria-label="Select year"
            className="px-2 py-1 text-xs font-mono font-semibold bg-slate-950 border border-slate-800 rounded-md text-slate-100 tabular-nums focus:outline-none focus:border-indigo-500 cursor-pointer"
          >
            {yearOptions.map(y => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => setViewMonth(prev => addMonths(prev, 1))}
          aria-label="Next month"
          className="p-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 transition-colors cursor-pointer shrink-0"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Weekday Labels */}
      <div className="grid grid-cols-7 gap-0.5 text-center text-[10px] font-mono font-semibold text-slate-500">
        {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(d => (
          <div key={d} className="py-1">
            {d}
          </div>
        ))}
      </div>

      {/* Days Grid */}
      <div className="grid grid-cols-7 gap-0.5">
        {days.map(day => {
          const iso = format(day, 'yyyy-MM-dd');
          const inMonth = isSameMonth(day, viewMonth);
          const isSelected = Boolean(selectedDate && isSameDay(day, selectedDate));
          const isToday = isSameDay(day, today);
          const isDisabled = Boolean((min && iso < min) || (max && iso > max));

          return (
            <button
              key={iso}
              type="button"
              disabled={isDisabled}
              onClick={() => onSelectIso(iso)}
              className={`h-8 w-full rounded-lg text-xs font-mono tabular-nums flex items-center justify-center transition-colors ${
                isDisabled
                  ? 'text-slate-700 cursor-not-allowed'
                  : isSelected
                  ? `${styles.activeDay} cursor-pointer`
                  : isToday
                  ? `${styles.todayRing} bg-slate-950 hover:bg-slate-800 font-semibold cursor-pointer`
                  : inMonth
                  ? 'text-slate-200 hover:bg-slate-800 hover:text-white cursor-pointer'
                  : 'text-slate-600 hover:bg-slate-800/60 hover:text-slate-400 cursor-pointer'
              }`}
            >
              {day.getDate()}
            </button>
          );
        })}
      </div>

      {/* Quick Footer Actions */}
      <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-2 text-[11px]">
        <button
          type="button"
          disabled={isTodayDisabled}
          onClick={() => onSelectIso(todayIso)}
          className={`px-2 py-1 rounded-md font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${styles.button} bg-slate-950 hover:bg-slate-800 border border-slate-800`}
        >
          Today ({format(today, 'MMM d')})
        </button>
        {allowClear && onClear && (
          <button
            type="button"
            onClick={onClear}
            className="px-2 py-1 rounded-md font-medium text-slate-400 hover:text-white bg-slate-950 hover:bg-slate-800 border border-slate-800 transition-colors cursor-pointer"
          >
            Clear
          </button>
        )}
      </div>
    </div>
  );
};

interface TimePanelProps {
  valueHm: string; // 'HH:MM' 24h
  onChangeHm: (hhmm: string) => void;
  onClose: () => void;
  accent: PickerAccent;
  clockFormat?: '12h' | '24h';
}

const TimeSelectionPanel: React.FC<TimePanelProps> = ({
  valueHm,
  onChangeHm,
  onClose,
  accent,
  clockFormat = getPreferredClockFormat()
}) => {
  const styles = ACCENT_STYLES[accent];
  const activeSlotRef = useRef<HTMLButtonElement | null>(null);

  const parsedParts = useMemo(() => {
    const m = (valueHm || '').match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return { h24: 9, min: 0 };
    return {
      h24: Math.min(23, Math.max(0, parseInt(m[1], 10))),
      min: Math.min(59, Math.max(0, parseInt(m[2], 10)))
    };
  }, [valueHm]);

  const period: 'AM' | 'PM' = parsedParts.h24 >= 12 ? 'PM' : 'AM';
  const h12 = parsedParts.h24 % 12 === 0 ? 12 : parsedParts.h24 % 12;

  const setHourMinute = (nextH24: number, nextMin: number) => {
    const h = ((nextH24 % 24) + 24) % 24;
    const m = ((nextMin % 60) + 60) % 60;
    onChangeHm(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
  };

  const quickSlots = useMemo(() => {
    const list: { hhmm: string; label: string }[] = [];
    for (let h = 0; h < 24; h++) {
      for (let m = 0; m < 60; m += 15) {
        const hhmm = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
        list.push({ hhmm, label: formatHmDisplay(hhmm, clockFormat) });
      }
    }
    return list;
  }, [clockFormat]);

  // Nearest 15-min slot for auto-scroll
  const nearestSlotHm = useMemo(() => {
    const total = parsedParts.h24 * 60 + parsedParts.min;
    const rounded = Math.round(total / 15) * 15;
    const clamped = Math.min(23 * 60 + 45, Math.max(0, rounded));
    const h = Math.floor(clamped / 60);
    const m = clamped % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }, [parsedParts]);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      activeSlotRef.current?.scrollIntoView({ block: 'center' });
    });
    return () => cancelAnimationFrame(id);
  }, []);

  const handleSetNow = () => {
    const now = new Date();
    setHourMinute(now.getHours(), now.getMinutes());
    onClose();
  };

  return (
    <div className="space-y-2.5 select-none">
      {/* Precision Hour / Minute / AM-PM Controls */}
      <div className="p-2 rounded-lg bg-slate-950 border border-slate-800 space-y-2">
        <div className="flex items-center justify-between gap-1.5 text-[11px] text-slate-400">
          <span className="font-medium">Exact Time</span>
          <button
            type="button"
            onClick={handleSetNow}
            className={`font-medium cursor-pointer ${styles.button}`}
          >
            Set Now
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {clockFormat === '24h' ? (
            <select
              value={parsedParts.h24}
              onChange={e => setHourMinute(parseInt(e.target.value, 10), parsedParts.min)}
              aria-label="Hour"
              className="flex-1 px-2 py-1.5 text-xs font-mono tabular-nums bg-slate-900 border border-slate-800 rounded-md text-white focus:outline-none focus:border-indigo-500 cursor-pointer"
            >
              {Array.from({ length: 24 }, (_, h) => (
                <option key={h} value={h}>
                  {String(h).padStart(2, '0')}
                </option>
              ))}
            </select>
          ) : (
            <select
              value={h12}
              onChange={e => {
                const chosen = parseInt(e.target.value, 10);
                let h24 = chosen % 12;
                if (period === 'PM') h24 += 12;
                setHourMinute(h24, parsedParts.min);
              }}
              aria-label="Hour"
              className="flex-1 px-2 py-1.5 text-xs font-mono tabular-nums bg-slate-900 border border-slate-800 rounded-md text-white focus:outline-none focus:border-indigo-500 cursor-pointer"
            >
              {[12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(h => (
                <option key={h} value={h}>
                  {String(h).padStart(2, '0')}
                </option>
              ))}
            </select>
          )}

          <span className="text-slate-500 font-mono font-bold">:</span>

          <select
            value={parsedParts.min}
            onChange={e => setHourMinute(parsedParts.h24, parseInt(e.target.value, 10))}
            aria-label="Minute"
            className="flex-1 px-2 py-1.5 text-xs font-mono tabular-nums bg-slate-900 border border-slate-800 rounded-md text-white focus:outline-none focus:border-indigo-500 cursor-pointer"
          >
            {Array.from({ length: 60 }, (_, m) => (
              <option key={m} value={m}>
                {String(m).padStart(2, '0')}
              </option>
            ))}
          </select>

          {clockFormat === '12h' && (
            <div className="flex rounded-md border border-slate-800 overflow-hidden shrink-0">
              {(['AM', 'PM'] as const).map(p => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    if (p === period) return;
                    const nextH24 = p === 'PM' ? parsedParts.h24 + 12 : parsedParts.h24 - 12;
                    setHourMinute(nextH24, parsedParts.min);
                  }}
                  className={`px-2 py-1.5 text-[11px] font-mono font-semibold transition-colors cursor-pointer ${
                    period === p
                      ? styles.activeSlot
                      : 'bg-slate-900 text-slate-400 hover:text-white'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Quick 15-Minute Slots List */}
      <div className="space-y-1">
        <div className="text-[11px] text-slate-400 font-medium px-0.5">Quick Pick</div>
        <div className="max-h-48 overflow-y-auto pr-1 space-y-0.5 border border-slate-800/80 rounded-lg bg-slate-950 p-1">
          {quickSlots.map(slot => {
            const isExact = slot.hhmm === valueHm;
            const isScrollTarget = slot.hhmm === nearestSlotHm;
            return (
              <button
                key={slot.hhmm}
                ref={isScrollTarget ? activeSlotRef : undefined}
                type="button"
                onClick={() => {
                  onChangeHm(slot.hhmm);
                  onClose();
                }}
                className={`w-full text-left px-2.5 py-1.5 rounded-md text-xs font-mono tabular-nums transition-colors cursor-pointer ${
                  isExact
                    ? styles.activeSlot
                    : 'text-slate-200 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {slot.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="pt-1 flex justify-end">
        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1 text-[11px] font-semibold bg-slate-800 hover:bg-slate-700 text-white rounded-md transition-colors cursor-pointer"
        >
          Done
        </button>
      </div>
    </div>
  );
};

export interface DatePickerFieldProps {
  value: string; // 'YYYY-MM-DD' or ''
  onChange: (isoDate: string) => void;
  min?: string;
  max?: string;
  placeholder?: string;
  required?: boolean;
  ariaLabel?: string;
  className?: string;
  accent?: PickerAccent;
  allowClear?: boolean;
  /** Controlled text override (e.g. EventModal) while still popping open calendar on click */
  editableText?: boolean;
  inline?: boolean;
  displayText?: string;
  onTextChange?: (text: string) => void;
  onTextBlur?: () => void;
  title?: string;
}

export const DatePickerField: React.FC<DatePickerFieldProps> = ({
  value,
  onChange,
  min,
  max,
  placeholder = 'Select date...',
  required = false,
  ariaLabel,
  className = '',
  accent = 'indigo',
  allowClear = false,
  editableText = false,
  inline = false,
  displayText,
  onTextChange,
  onTextBlur,
  title
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const hasEditedRef = useRef(false);
  const interactingWithPopoverRef = useRef(false);
  const styles = ACCENT_STYLES[accent];

  const formattedLabel = useMemo(() => {
    const parsed = parseIsoYmd(value);
    if (!parsed) return '';
    return format(parsed, 'MMM d, yyyy');
  }, [value]);

  const [draftText, setDraftText] = useState<string>(formattedLabel);

  useEffect(() => {
    if (!hasEditedRef.current) {
      setDraftText(formattedLabel);
    }
  }, [formattedLabel]);

  const commitDraftText = useCallback(() => {
    if (editableText) {
      onTextBlur?.();
      return;
    }
    if (!hasEditedRef.current) {
      setDraftText(formattedLabel);
      return;
    }
    hasEditedRef.current = false;
    const trimmed = draftText.trim();
    if (!trimmed) {
      if (allowClear || !required) {
        onChange('');
        setDraftText('');
      } else {
        setDraftText(formattedLabel);
      }
      return;
    }
    const parsedIso = parseManualDateInput(trimmed, value);
    if (!parsedIso) {
      setDraftText(formattedLabel);
      return;
    }
    if ((min && parsedIso < min) || (max && parsedIso > max)) {
      setDraftText(formattedLabel);
      return;
    }
    onChange(parsedIso);
    const parsedDate = parseIsoYmd(parsedIso);
    setDraftText(parsedDate ? format(parsedDate, 'MMM d, yyyy') : parsedIso);
  }, [editableText, onTextBlur, draftText, formattedLabel, allowClear, required, onChange, value, min, max]);

  const closePopover = useCallback(() => {
    if (!editableText && hasEditedRef.current) {
      commitDraftText();
    }
    setIsOpen(false);
  }, [editableText, commitDraftText]);

  useDismissOnOutsideAndEscape(isOpen, closePopover, triggerRef, popoverRef);
  const coords = usePopoverPosition(isOpen, triggerRef, 288, 325);

  const showClearBtn = !editableText && allowClear && Boolean(value);
  const baseClass =
    className ||
    'w-full pl-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-white font-mono tabular-nums text-xs hover:border-slate-700 focus:outline-none transition-colors';
  const inlineWidthClass = inline && !/\bw-\S+/.test(baseClass) ? (showClearBtn ? 'w-40' : 'w-36') : '';
  const rightPaddingClass = showClearBtn ? 'pr-12' : 'pr-7';

  return (
    <div ref={triggerRef} className={`relative flex items-center ${inline ? 'w-auto shrink-0' : 'w-full'}`}>
      <div className="relative flex items-center w-full">
        <input
          ref={inputRef}
          type="text"
          required={required}
          value={editableText ? (displayText ?? value) : draftText}
          onClick={() => setIsOpen(true)}
          onChange={e => {
            const nextVal = e.target.value;
            if (editableText) {
              onTextChange?.(nextVal);
            } else {
              hasEditedRef.current = true;
              setDraftText(nextVal);
            }
          }}
          onBlur={e => {
            const related = e.relatedTarget as Node | null;
            if (
              interactingWithPopoverRef.current ||
              (related && popoverRef.current?.contains(related))
            ) {
              return;
            }
            commitDraftText();
          }}
          onKeyDown={e => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitDraftText();
              setIsOpen(false);
            } else if (e.key === 'Tab') {
              commitDraftText();
              setIsOpen(false);
            } else if (e.key === 'Escape') {
              hasEditedRef.current = false;
              setDraftText(formattedLabel);
              setIsOpen(false);
            } else if (e.key === 'ArrowDown' && !isOpen) {
              e.preventDefault();
              setIsOpen(true);
            }
          }}
          placeholder={placeholder}
          aria-label={ariaLabel || placeholder}
          aria-expanded={isOpen}
          title={title || 'Click to choose from calendar or type date (e.g. Dec 15, 2026, 12/15, tomorrow)'}
          className={`${baseClass} ${inlineWidthClass} ${rightPaddingClass} focus:outline-none ${isOpen ? styles.focusBorder : ''}`}
        />
        {showClearBtn && (
          <button
            type="button"
            tabIndex={-1}
            aria-label="Clear date"
            onClick={e => {
              e.stopPropagation();
              hasEditedRef.current = false;
              setDraftText('');
              onChange('');
              setIsOpen(false);
            }}
            className="absolute right-7 p-0.5 text-slate-500 hover:text-white rounded hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        )}
        <button
          type="button"
          tabIndex={-1}
          onClick={() => {
            setIsOpen(prev => {
              const next = !prev;
              if (next) inputRef.current?.focus();
              return next;
            });
          }}
          aria-label="Toggle calendar"
          title="Open calendar picker"
          className={`absolute right-2 p-0.5 transition-colors cursor-pointer ${styles.icon} hover:text-white`}
        >
          <Calendar className="w-3.5 h-3.5" />
        </button>
      </div>

      {isOpen &&
        createPortal(
          <div
            ref={popoverRef}
            onMouseDown={() => {
              interactingWithPopoverRef.current = true;
              window.setTimeout(() => {
                interactingWithPopoverRef.current = false;
              }, 0);
            }}
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: 288,
              visibility: coords.ready ? 'visible' : 'hidden'
            }}
            className="z-[90] bg-slate-900 border border-slate-700 rounded-xl shadow-2xl p-3 text-slate-100"
          >
            <CalendarGridPanel
              selectedIso={value}
              min={min}
              max={max}
              accent={accent}
              allowClear={allowClear || !required}
              onClear={() => {
                hasEditedRef.current = false;
                setDraftText('');
                onChange('');
                setIsOpen(false);
              }}
              onSelectIso={iso => {
                hasEditedRef.current = false;
                const parsed = parseIsoYmd(iso);
                setDraftText(parsed ? format(parsed, 'MMM d, yyyy') : iso);
                onChange(iso);
                setIsOpen(false);
              }}
            />
          </div>,
          document.body
        )}
    </div>
  );
};

export interface TimePickerFieldProps {
  value: string; // 'HH:MM' 24h
  onChange: (hhmm: string) => void;
  placeholder?: string;
  required?: boolean;
  ariaLabel?: string;
  className?: string;
  accent?: PickerAccent;
  /** Controlled text override (e.g. EventModal) while popping open picker on click */
  editableText?: boolean;
  inline?: boolean;
  displayText?: string;
  onTextChange?: (text: string) => void;
  onTextBlur?: () => void;
  title?: string;
  clockFormat?: '12h' | '24h';
}

export const TimePickerField: React.FC<TimePickerFieldProps> = ({
  value,
  onChange,
  placeholder = 'Select time...',
  required = false,
  ariaLabel,
  className = '',
  accent = 'indigo',
  editableText = false,
  inline = false,
  displayText,
  onTextChange,
  onTextBlur,
  title,
  clockFormat
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const hasEditedRef = useRef(false);
  const interactingWithPopoverRef = useRef(false);
  const styles = ACCENT_STYLES[accent];
  const resolvedFormat = clockFormat || getPreferredClockFormat();

  const formattedLabel = value ? formatHmDisplay(value, resolvedFormat) : '';
  const [draftText, setDraftText] = useState<string>(formattedLabel);

  useEffect(() => {
    if (!hasEditedRef.current) {
      setDraftText(formattedLabel);
    }
  }, [formattedLabel]);

  const commitDraftText = useCallback(() => {
    if (editableText) {
      onTextBlur?.();
      return;
    }
    if (!hasEditedRef.current) {
      setDraftText(formattedLabel);
      return;
    }
    hasEditedRef.current = false;
    const trimmed = draftText.trim();
    if (!trimmed) {
      if (!required) {
        onChange('');
        setDraftText('');
      } else {
        setDraftText(formattedLabel);
      }
      return;
    }
    const parsedHm = parseManualTimeInput(trimmed);
    if (!parsedHm) {
      setDraftText(formattedLabel);
      return;
    }
    onChange(parsedHm);
    setDraftText(formatHmDisplay(parsedHm, resolvedFormat));
  }, [editableText, onTextBlur, draftText, formattedLabel, required, onChange, resolvedFormat]);

  const closePopover = useCallback(() => {
    if (!editableText && hasEditedRef.current) {
      commitDraftText();
    }
    setIsOpen(false);
  }, [editableText, commitDraftText]);

  useDismissOnOutsideAndEscape(isOpen, closePopover, triggerRef, popoverRef);
  const coords = usePopoverPosition(isOpen, triggerRef, 256, 335);

  const baseClass =
    className ||
    'w-full pl-2.5 py-2 bg-slate-950 border border-slate-800 rounded-lg text-white font-mono tabular-nums text-xs hover:border-slate-700 focus:outline-none transition-colors';
  const inlineWidthClass = inline && !/\bw-\S+/.test(baseClass) ? 'w-28' : '';

  return (
    <div ref={triggerRef} className={`relative flex items-center ${inline ? 'w-auto shrink-0' : 'w-full'}`}>
      <div className="relative flex items-center w-full">
        <input
          ref={inputRef}
          type="text"
          required={required}
          value={editableText ? (displayText ?? formattedLabel) : draftText}
          onClick={() => setIsOpen(true)}
          onChange={e => {
            const nextVal = e.target.value;
            if (editableText) {
              onTextChange?.(nextVal);
            } else {
              hasEditedRef.current = true;
              setDraftText(nextVal);
            }
          }}
          onBlur={e => {
            const related = e.relatedTarget as Node | null;
            if (
              interactingWithPopoverRef.current ||
              (related && popoverRef.current?.contains(related))
            ) {
              return;
            }
            commitDraftText();
          }}
          onKeyDown={e => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitDraftText();
              setIsOpen(false);
            } else if (e.key === 'Tab') {
              commitDraftText();
              setIsOpen(false);
            } else if (e.key === 'Escape') {
              hasEditedRef.current = false;
              setDraftText(formattedLabel);
              setIsOpen(false);
            } else if (e.key === 'ArrowDown' && !isOpen) {
              e.preventDefault();
              setIsOpen(true);
            }
          }}
          placeholder={placeholder}
          aria-label={ariaLabel || placeholder}
          aria-expanded={isOpen}
          title={title || 'Click to choose time or type directly (e.g. 2:30 PM, 14:30, 230p)'}
          className={`${baseClass} ${inlineWidthClass} pr-7 focus:outline-none ${isOpen ? styles.focusBorder : ''}`}
        />
        <button
          type="button"
          tabIndex={-1}
          onClick={() => {
            setIsOpen(prev => {
              const next = !prev;
              if (next) inputRef.current?.focus();
              return next;
            });
          }}
          aria-label="Toggle time picker"
          title="Open time picker"
          className={`absolute right-2 p-0.5 transition-colors cursor-pointer ${styles.icon} hover:text-white`}
        >
          <Clock className="w-3.5 h-3.5" />
        </button>
      </div>

      {isOpen &&
        createPortal(
          <div
            ref={popoverRef}
            onMouseDown={() => {
              interactingWithPopoverRef.current = true;
              window.setTimeout(() => {
                interactingWithPopoverRef.current = false;
              }, 0);
            }}
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: 256,
              visibility: coords.ready ? 'visible' : 'hidden'
            }}
            className="z-[90] bg-slate-900 border border-slate-700 rounded-xl shadow-2xl p-3 text-slate-100"
          >
            <TimeSelectionPanel
              valueHm={value || '09:00'}
              onChangeHm={hhmm => {
                hasEditedRef.current = false;
                setDraftText(formatHmDisplay(hhmm, resolvedFormat));
                onChange(hhmm);
              }}
              onClose={() => setIsOpen(false)}
              accent={accent}
              clockFormat={resolvedFormat}
            />
          </div>,
          document.body
        )}
    </div>
  );
};

export interface DateTimePickerFieldProps {
  value: string; // 'YYYY-MM-DDTHH:MM' or ''
  onChange: (dateTimeLocal: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  accent?: PickerAccent;
  allowClear?: boolean;
}

export const DateTimePickerField: React.FC<DateTimePickerFieldProps> = ({
  value,
  onChange,
  placeholder = 'Select date & time...',
  ariaLabel,
  className = '',
  accent = 'indigo',
  allowClear = true
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const hasEditedRef = useRef(false);
  const interactingWithPopoverRef = useRef(false);
  const styles = ACCENT_STYLES[accent];
  const clockFormat = getPreferredClockFormat();

  const [datePart, timePart] = useMemo(() => {
    if (!value || !value.includes('T')) return ['', ''];
    const [d, t] = value.split('T');
    return [d || '', (t || '').slice(0, 5)];
  }, [value]);

  const formatDateTimeLabel = useCallback(
    (dStr: string, tStr: string) => {
      const parsed = parseIsoYmd(dStr);
      if (!parsed) return '';
      const formattedD = format(parsed, 'MMM d, yyyy');
      const formattedT = tStr ? formatHmDisplay(tStr, clockFormat) : '';
      return formattedT ? `${formattedD} · ${formattedT}` : formattedD;
    },
    [clockFormat]
  );

  const formattedLabel = useMemo(
    () => formatDateTimeLabel(datePart, timePart),
    [datePart, timePart, formatDateTimeLabel]
  );

  const [draftText, setDraftText] = useState<string>(formattedLabel);

  useEffect(() => {
    if (!hasEditedRef.current) {
      setDraftText(formattedLabel);
    }
  }, [formattedLabel]);

  const commitDraftText = useCallback(() => {
    if (!hasEditedRef.current) {
      setDraftText(formattedLabel);
      return;
    }
    hasEditedRef.current = false;
    const trimmed = draftText.trim();
    if (!trimmed) {
      if (allowClear) {
        onChange('');
        setDraftText('');
      } else {
        setDraftText(formattedLabel);
      }
      return;
    }
    const parsed = parseManualDateTimeInput(trimmed, value);
    if (!parsed) {
      setDraftText(formattedLabel);
      return;
    }
    const nextVal = `${parsed.date}T${parsed.time}`;
    onChange(nextVal);
    setDraftText(formatDateTimeLabel(parsed.date, parsed.time));
  }, [draftText, formattedLabel, allowClear, onChange, value, formatDateTimeLabel]);

  const closePopover = useCallback(() => {
    if (hasEditedRef.current) {
      commitDraftText();
    }
    setIsOpen(false);
  }, [commitDraftText]);

  useDismissOnOutsideAndEscape(isOpen, closePopover, triggerRef, popoverRef);
  const coords = usePopoverPosition(isOpen, triggerRef, 320, 415);

  const handleSelectDate = (nextDate: string) => {
    hasEditedRef.current = false;
    if (!nextDate) {
      setDraftText('');
      onChange('');
      return;
    }
    const fallbackTime = timePart || format(new Date(), 'HH:mm');
    onChange(`${nextDate}T${fallbackTime}`);
    setDraftText(formatDateTimeLabel(nextDate, fallbackTime));
  };

  const handleSelectTime = (nextTime: string) => {
    hasEditedRef.current = false;
    const fallbackDate = datePart || format(new Date(), 'yyyy-MM-dd');
    onChange(`${fallbackDate}T${nextTime}`);
    setDraftText(formatDateTimeLabel(fallbackDate, nextTime));
  };

  const handleSetNow = () => {
    hasEditedRef.current = false;
    const now = new Date();
    const d = format(now, 'yyyy-MM-dd');
    const t = format(now, 'HH:mm');
    onChange(`${d}T${t}`);
    setDraftText(formatDateTimeLabel(d, t));
    setIsOpen(false);
  };

  const showClearBtn = allowClear && Boolean(value);
  const baseClass =
    className ||
    'w-full pl-2.5 py-1.5 bg-slate-900 border border-slate-800 rounded-lg text-white font-mono tabular-nums text-[11px] hover:border-slate-700 focus:outline-none transition-colors';
  const rightPaddingClass = showClearBtn ? 'pr-12' : 'pr-7';

  return (
    <div ref={triggerRef} className="relative flex items-center w-full">
      <div className="relative flex items-center w-full">
        <input
          ref={inputRef}
          type="text"
          value={draftText}
          onClick={() => setIsOpen(true)}
          onChange={e => {
            hasEditedRef.current = true;
            setDraftText(e.target.value);
          }}
          onBlur={e => {
            const related = e.relatedTarget as Node | null;
            if (
              interactingWithPopoverRef.current ||
              (related && popoverRef.current?.contains(related))
            ) {
              return;
            }
            commitDraftText();
          }}
          onKeyDown={e => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitDraftText();
              setIsOpen(false);
            } else if (e.key === 'Tab') {
              commitDraftText();
              setIsOpen(false);
            } else if (e.key === 'Escape') {
              hasEditedRef.current = false;
              setDraftText(formattedLabel);
              setIsOpen(false);
            } else if (e.key === 'ArrowDown' && !isOpen) {
              e.preventDefault();
              setIsOpen(true);
            }
          }}
          placeholder={placeholder}
          aria-label={ariaLabel || placeholder}
          aria-expanded={isOpen}
          title="Click to select date & time or type directly (e.g. Dec 10, 2026 2:30 PM, 2026-12-10 14:30)"
          className={`${baseClass} ${rightPaddingClass} focus:outline-none ${isOpen ? styles.focusBorder : ''}`}
        />
        {showClearBtn && (
          <button
            type="button"
            tabIndex={-1}
            aria-label="Clear date and time"
            onClick={e => {
              e.stopPropagation();
              hasEditedRef.current = false;
              setDraftText('');
              onChange('');
              setIsOpen(false);
            }}
            className="absolute right-7 p-0.5 text-slate-500 hover:text-white rounded hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        )}
        <button
          type="button"
          tabIndex={-1}
          onClick={() => {
            setIsOpen(prev => {
              const next = !prev;
              if (next) inputRef.current?.focus();
              return next;
            });
          }}
          aria-label="Toggle date and time picker"
          title="Open date & time picker"
          className={`absolute right-2 p-0.5 transition-colors cursor-pointer ${styles.icon} hover:text-white`}
        >
          <Calendar className="w-3.5 h-3.5" />
        </button>
      </div>

      {isOpen &&
        createPortal(
          <div
            ref={popoverRef}
            onMouseDown={() => {
              interactingWithPopoverRef.current = true;
              window.setTimeout(() => {
                interactingWithPopoverRef.current = false;
              }, 0);
            }}
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: 320,
              visibility: coords.ready ? 'visible' : 'hidden'
            }}
            className="z-[90] bg-slate-900 border border-slate-700 rounded-xl shadow-2xl p-3 text-slate-100 space-y-3"
          >
            <CalendarGridPanel
              selectedIso={datePart}
              accent={accent}
              allowClear={false}
              onSelectIso={handleSelectDate}
            />

            <div className="pt-2.5 border-t border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium text-slate-300 inline-flex items-center gap-1.5">
                  <Clock className={`w-3.5 h-3.5 ${styles.icon}`} />
                  <span>Time</span>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSetNow}
                    className={`font-medium cursor-pointer ${styles.button}`}
                  >
                    Set Now
                  </button>
                  {allowClear && (
                    <button
                      type="button"
                      onClick={() => {
                        hasEditedRef.current = false;
                        setDraftText('');
                        onChange('');
                        setIsOpen(false);
                      }}
                      className="text-slate-400 hover:text-white cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                {(() => {
                  const m = (timePart || '09:00').match(/^(\d{1,2}):(\d{2})$/);
                  const h24 = m ? Math.min(23, Math.max(0, parseInt(m[1], 10))) : 9;
                  const min = m ? Math.min(59, Math.max(0, parseInt(m[2], 10))) : 0;
                  const period: 'AM' | 'PM' = h24 >= 12 ? 'PM' : 'AM';
                  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;

                  const applyHm = (nextH24: number, nextMin: number) => {
                    handleSelectTime(
                      `${String(((nextH24 % 24) + 24) % 24).padStart(2, '0')}:${String(
                        ((nextMin % 60) + 60) % 60
                      ).padStart(2, '0')}`
                    );
                  };

                  return (
                    <>
                      {clockFormat === '24h' ? (
                        <select
                          value={h24}
                          onChange={e => applyHm(parseInt(e.target.value, 10), min)}
                          aria-label="Hour"
                          className="flex-1 px-2 py-1.5 text-xs font-mono tabular-nums bg-slate-950 border border-slate-800 rounded-md text-white focus:outline-none focus:border-indigo-500 cursor-pointer"
                        >
                          {Array.from({ length: 24 }, (_, h) => (
                            <option key={h} value={h}>
                              {String(h).padStart(2, '0')}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <select
                          value={h12}
                          onChange={e => {
                            const chosen = parseInt(e.target.value, 10);
                            let nextH24 = chosen % 12;
                            if (period === 'PM') nextH24 += 12;
                            applyHm(nextH24, min);
                          }}
                          aria-label="Hour"
                          className="flex-1 px-2 py-1.5 text-xs font-mono tabular-nums bg-slate-950 border border-slate-800 rounded-md text-white focus:outline-none focus:border-indigo-500 cursor-pointer"
                        >
                          {[12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(h => (
                            <option key={h} value={h}>
                              {String(h).padStart(2, '0')}
                            </option>
                          ))}
                        </select>
                      )}
                      <span className="text-slate-500 font-mono font-bold">:</span>
                      <select
                        value={min}
                        onChange={e => applyHm(h24, parseInt(e.target.value, 10))}
                        aria-label="Minute"
                        className="flex-1 px-2 py-1.5 text-xs font-mono tabular-nums bg-slate-950 border border-slate-800 rounded-md text-white focus:outline-none focus:border-indigo-500 cursor-pointer"
                      >
                        {Array.from({ length: 60 }, (_, mm) => (
                          <option key={mm} value={mm}>
                            {String(mm).padStart(2, '0')}
                          </option>
                        ))}
                      </select>
                      {clockFormat === '12h' && (
                        <div className="flex rounded-md border border-slate-800 overflow-hidden shrink-0">
                          {(['AM', 'PM'] as const).map(p => (
                            <button
                              key={p}
                              type="button"
                              onClick={() => {
                                if (p === period) return;
                                applyHm(p === 'PM' ? h24 + 12 : h24 - 12, min);
                              }}
                              className={`px-2 py-1.5 text-[11px] font-mono font-semibold cursor-pointer ${
                                period === p
                                  ? styles.activeSlot
                                  : 'bg-slate-950 text-slate-400 hover:text-white'
                              }`}
                            >
                              {p}
                            </button>
                          ))}
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => setIsOpen(false)}
                        className="px-2.5 py-1.5 text-[11px] font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-md cursor-pointer shrink-0"
                      >
                        Done
                      </button>
                    </>
                  );
                })()}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
