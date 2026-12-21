import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Globe,
  Plus,
  ArrowUpDown,
  X,
  Home,
  Calendar,
  Clock,
  Copy,
  Check,
  ChevronLeft,
  ChevronRight,
  Settings,
  Star,
  Share2,
  Trash2,
  Search,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { MAJOR_TIMEZONES, getTimezoneOffsetMinutes } from '../utils/timezone.js';
import { TimezoneInfo, CalendarEvent, CustomTag } from '../types/index.js';
import { format, addDays, subDays, isSameDay } from 'date-fns';
import { ConfirmModal } from './ConfirmModal.js';
import { DatePickerField } from './DateTimePickerFields.js';

interface LocationItem {
  id: string;
  code: string;
  city: string;
  country: string;
  shortCode: string;
  isHome: boolean;
}

interface TimezoneConverterProps {
  defaultTimezone: string;
  events?: CalendarEvent[];
  tags?: CustomTag[];
  onSetDefaultTimezone: (tz: string) => void;
  onScheduleInTimezone: (dateIso: string, timezone: string, detailsText?: string) => void;
  onSelectEvent?: (event: CalendarEvent) => void;
}

export const TimezoneConverter: React.FC<TimezoneConverterProps> = ({
  defaultTimezone,
  events = [],
  tags = [],
  onSetDefaultTimezone,
  onScheduleInTimezone,
  onSelectEvent
}) => {
  // Base selected date (defaults to today)
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  
  // Format preference: 12-hour vs 24-hour synced with Settings
  const [use24Hour, setUse24Hour] = useState<boolean>(
    () => localStorage.getItem('chronos_clock_format') === '24h'
  );

  const handleToggleClockFormat = (next24h: boolean) => {
    setUse24Hour(next24h);
    const fmt = next24h ? '24h' : '12h';
    localStorage.setItem('chronos_clock_format', fmt);
    window.dispatchEvent(new CustomEvent('chronos_clock_format_changed', { detail: fmt }));
  };

  useEffect(() => {
    const syncFormat = (e: any) => {
      const fmt = e?.detail || localStorage.getItem('chronos_clock_format') || '12h';
      setUse24Hour(fmt === '24h');
    };
    window.addEventListener('chronos_clock_format_changed', syncFormat);
    window.addEventListener('chronos_settings_reset', syncFormat);
    return () => {
      window.removeEventListener('chronos_clock_format_changed', syncFormat);
      window.removeEventListener('chronos_settings_reset', syncFormat);
    };
  }, []);

  // Search query for adding location
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);

  // Hovered hour column (0 to 23)
  const [hoveredHour, setHoveredHour] = useState<number | null>(null);

  // Selected (locked) hour column (0 to 23)
  const [lockedHour, setLockedHour] = useState<number | null>(9); // default to 9 AM

  // Copy success notification state
  const [copiedText, setCopiedText] = useState<boolean>(false);

  // Initial location items list
  const [locations, setLocations] = useState<LocationItem[]>(() => {
    const defaultCity = MAJOR_TIMEZONES.find(t => t.code === defaultTimezone);
    const initial: LocationItem[] = [
      {
        id: 'loc-1',
        code: defaultCity ? defaultCity.code : 'Asia/Manila',
        city: defaultCity ? defaultCity.city.split(',')[0] : 'Manila',
        country: defaultCity?.country || 'Philippines',
        shortCode: defaultCity?.shortCode || 'PST',
        isHome: true
      },
      {
        id: 'loc-2',
        code: 'Europe/Moscow',
        city: 'Moscow',
        country: 'Russia',
        shortCode: 'MSK',
        isHome: false
      },
      {
        id: 'loc-3',
        code: 'Africa/Cairo',
        city: 'Cairo',
        country: 'Egypt',
        shortCode: 'EET',
        isHome: false
      }
    ];
    return initial;
  });

  const searchRef = useRef<HTMLDivElement>(null);

  // Close search popup on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setIsSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Home location
  const homeLocation = useMemo(() => {
    return locations.find(l => l.isHome) || locations[0];
  }, [locations]);

  // Filter events scheduled on selectedDate
  const eventsOnSelectedDate = useMemo(() => {
    if (!events || events.length === 0) return [];
    return events.filter(evt => {
      const evtDate = new Date(evt.startTime);
      return isSameDay(evtDate, selectedDate);
    }).sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
  }, [events, selectedDate]);

  // Handle setting a new home location
  const handleSetHome = (id: string) => {
    setLocations(prev =>
      prev.map(loc => {
        const isTarget = loc.id === id;
        if (isTarget) {
          onSetDefaultTimezone(loc.code);
        }
        return { ...loc, isHome: isTarget };
      })
    );
  };

  // Move location up/down
  const handleMoveLocation = (index: number, direction: 'up' | 'down') => {
    const newIdx = direction === 'up' ? index - 1 : index + 1;
    if (newIdx < 0 || newIdx >= locations.length) return;
    setLocations(prev => {
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[newIdx];
      copy[newIdx] = temp;
      return copy;
    });
  };

  const [pendingRemoveLocation, setPendingRemoveLocation] = useState<LocationItem | null>(null);

  // Remove location
  const handleRemoveLocation = (id: string) => {
    if (locations.length <= 1) return;
    setLocations(prev => prev.filter(l => l.id !== id));
  };

  // Add location from search
  const handleAddLocation = (tz: TimezoneInfo) => {
    if (locations.some(l => l.code === tz.code)) {
      setSearchQuery('');
      setIsSearchOpen(false);
      return;
    }
    const newLoc: LocationItem = {
      id: `loc-${Date.now()}`,
      code: tz.code,
      city: tz.city.split(',')[0],
      country: tz.country || 'Global',
      shortCode: tz.shortCode || 'TZ',
      isHome: false
    };
    setLocations(prev => [...prev, newLoc]);
    setSearchQuery('');
    setIsSearchOpen(false);
  };

  // Date strip days (-2 to +4 days around selectedDate)
  const dateStrip = useMemo(() => {
    return [-2, -1, 0, 1, 2, 3, 4].map(offset => addDays(selectedDate, offset));
  }, [selectedDate]);

  // Calculate relative offset string in hours between a location and home location
  const getRelativeOffset = (locCode: string) => {
    if (!homeLocation) return '';
    if (locCode === homeLocation.code) return 'Home';

    const homeOffset = getTimezoneOffsetMinutes(homeLocation.code, selectedDate);
    const locOffset = getTimezoneOffsetMinutes(locCode, selectedDate);
    const diffHours = (locOffset - homeOffset) / 60;

    if (diffHours === 0) return '0';
    return diffHours > 0 ? `+${diffHours}` : `${diffHours}`;
  };

  // Compute exact Date object and details for a specific hour index (0..23) in home timezone on selectedDate
  const getConvertedHourDetails = (locCode: string, hourIdx: number) => {
    const homeTz = homeLocation ? homeLocation.code : defaultTimezone;
    const year = selectedDate.getFullYear();
    const month = selectedDate.getMonth();
    const day = selectedDate.getDate();

    // 1. UTC timestamp representing year-month-day hourIdx:00 in homeTz
    const approxUtc = new Date(Date.UTC(year, month, day, hourIdx, 0, 0));
    const homeOffsetMin = getTimezoneOffsetMinutes(homeTz, approxUtc);
    
    // Exact UTC epoch for (year, month, day, hourIdx) in homeTz
    const epochMs = approxUtc.getTime() - (homeOffsetMin * 60 * 1000);
    const targetDate = new Date(epochMs);

    // Format in target location timezone
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: locCode,
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: use24Hour ? '2-digit' : 'numeric',
      minute: '2-digit',
      hour12: !use24Hour,
      ...(use24Hour ? { hourCycle: 'h23' as const } : {})
    });

    const parts = formatter.formatToParts(targetDate);
    const getPart = (type: string) => parts.find(p => p.type === type)?.value || '';

    const hourNum = parseInt(getPart('hour'), 10);
    const dayPeriod = getPart('dayPeriod').toLowerCase();
    const dayName = getPart('weekday');
    const monthName = getPart('month');
    const dayNum = getPart('day');

    return {
      hourNum,
      dayPeriod,
      dayName,
      monthName,
      dayNum,
      formattedTime: `${getPart('hour')}:${getPart('minute')} ${dayPeriod}`.trim(),
      fullFormatted: formatter.format(targetDate),
      isoString: targetDate.toISOString()
    };
  };

  // Helper to get events matching a specific home hour index
  const getEventsForHour = (hourIdx: number) => {
    if (!eventsOnSelectedDate.length) return [];
    const homeTz = homeLocation ? homeLocation.code : defaultTimezone;
    return eventsOnSelectedDate.filter(evt => {
      const start = new Date(evt.startTime);
      const startHourInHome = parseInt(new Intl.DateTimeFormat('en-US', {
        timeZone: homeTz,
        hour: 'numeric',
        hour12: false
      }).format(start), 10);
      return startHourInHome % 24 === hourIdx;
    });
  };

  // Search filtering
  const filteredSearchTimezones = useMemo(() => {
    if (!searchQuery.trim()) return MAJOR_TIMEZONES;
    const q = searchQuery.toLowerCase();
    return MAJOR_TIMEZONES.filter(
      tz =>
        tz.city.toLowerCase().includes(q) ||
        tz.name.toLowerCase().includes(q) ||
        tz.code.toLowerCase().includes(q) ||
        (tz.country && tz.country.toLowerCase().includes(q))
    );
  }, [searchQuery]);

  // Format active selection copy text
  const getSelectedConversionSummaryText = () => {
    if (lockedHour === null) return '';
    return locations
      .map(loc => {
        const details = getConvertedHourDetails(loc.code, lockedHour);
        return `${loc.city}: ${details.formattedTime} (${details.dayName}, ${details.monthName} ${details.dayNum})`;
      })
      .join('  |  ');
  };

  const handleCopySummary = () => {
    const text = getSelectedConversionSummaryText();
    navigator.clipboard.writeText(text);
    setCopiedText(true);
    setTimeout(() => setCopiedText(false), 2000);
  };

  const handleScheduleFromConverter = () => {
    if (lockedHour === null || !homeLocation) return;
    const details = getConvertedHourDetails(homeLocation.code, lockedHour);
    const summaryText = getSelectedConversionSummaryText();
    onScheduleInTimezone(details.isoString, homeLocation.code, `Converted Times:\n${summaryText.replace(/ \| /g, '\n')}`);
  };

  const activeFocusHour = hoveredHour !== null ? hoveredHour : lockedHour;

  return (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100 overflow-y-auto selection:bg-indigo-500 selection:text-white">
      {/* 1. Header Bar with Search & Date Controls */}
      <div className="bg-slate-900 border-b border-slate-800 p-3 sm:p-4 sticky top-0 z-30 shadow-md">
        <div className="max-w-7xl mx-auto flex flex-col gap-3">
          
          {/* Top Row: Title + Tools */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500 to-sky-500 flex items-center justify-center text-white shadow-md shadow-indigo-500/20">
                <Globe className="w-4 h-4" />
              </div>
              <div>
                <h1 className="text-base sm:text-lg font-bold text-white flex items-center gap-2 font-sans tracking-tight">
                  <span className="text-sky-400">worldtime</span>buddy
                  <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 border border-slate-700 font-mono font-normal">
                    Interactive Grid
                  </span>
                </h1>
                <p className="text-[11px] text-slate-400 hidden sm:block">
                  Visual world clock & timezone converter. Pick any date or hour to inspect & schedule across locations.
                </p>
              </div>
            </div>

            {/* Top Right Controls */}
            <div className="flex items-center gap-2">
              {/* 12h / 24h Toggle */}
              <div className="flex items-center rounded-lg bg-slate-950 p-0.5 border border-slate-800 text-xs">
                <button
                  onClick={() => handleToggleClockFormat(false)}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-all ${
                    !use24Hour ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  12h (AM/PM)
                </button>
                <button
                  onClick={() => handleToggleClockFormat(true)}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-all ${
                    use24Hour ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  24h (Military)
                </button>
              </div>

              {/* Reset to Today */}
              <button
                onClick={() => {
                  setSelectedDate(new Date());
                  setLockedHour(9);
                }}
                className="px-2.5 py-1 text-xs font-semibold bg-slate-800 hover:bg-slate-750 text-slate-200 rounded-lg border border-slate-700 transition-colors"
                title="Reset to Today"
              >
                Today
              </button>

              {/* Copy Share Link */}
              <button
                onClick={handleCopySummary}
                className="flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-slate-800 hover:bg-slate-750 text-indigo-300 rounded-lg border border-slate-700 transition-colors"
                title="Copy Timezone Breakdown"
              >
                {copiedText ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">{copiedText ? 'Copied!' : 'Copy View'}</span>
              </button>
            </div>
          </div>

          {/* Controls Bar: Search Location + Date Selector Strip */}
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
            
            {/* Search Input (+ Place or timezone) */}
            <div className="relative flex-1 max-w-md" ref={searchRef}>
              <div className="relative">
                <Plus className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="+ Place or timezone (e.g. San Francisco, Tokyo, London, Manila...)"
                  value={searchQuery}
                  onFocus={() => setIsSearchOpen(true)}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setIsSearchOpen(true);
                  }}
                  className="w-full pl-9 pr-8 py-2 text-xs bg-slate-950 border border-slate-800 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition-colors shadow-inner"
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

              {/* Search Suggestions Popup */}
              {isSearchOpen && (
                <div className="absolute left-0 right-0 mt-1.5 max-h-64 overflow-y-auto rounded-xl bg-slate-900 border border-slate-800 shadow-2xl z-50 py-1 divide-y divide-slate-800/60">
                  {filteredSearchTimezones.length === 0 ? (
                    <div className="p-3 text-xs text-slate-400 text-center">No matching city found</div>
                  ) : (
                    filteredSearchTimezones.map(tz => {
                      const isAdded = locations.some(l => l.code === tz.code);
                      return (
                        <button
                          key={tz.code}
                          onClick={() => handleAddLocation(tz)}
                          disabled={isAdded}
                          className={`w-full flex items-center justify-between px-3.5 py-2 text-xs text-left transition-colors ${
                            isAdded ? 'opacity-50 cursor-not-allowed bg-slate-950/40' : 'hover:bg-indigo-600/20 hover:text-white'
                          }`}
                        >
                          <div>
                            <span className="font-bold text-slate-200">{tz.city}</span>
                            {tz.country && <span className="text-slate-400 text-[11px] ml-1.5">({tz.country})</span>}
                            <div className="text-[10px] text-slate-500">{tz.name}</div>
                          </div>
                          <span className="text-[10px] font-mono bg-slate-950 text-slate-400 px-2 py-0.5 rounded border border-slate-800">
                            {tz.offset} {isAdded ? '• Added' : ''}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            {/* Date Picker & Scrubber Controls */}
            <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none py-0.5">
              
              {/* Full Calendar Date Picker Input */}
              <DatePickerField
                inline
                value={format(selectedDate, 'yyyy-MM-dd')}
                onChange={(iso) => {
                  if (iso) {
                    const [y, m, d] = iso.split('-').map(Number);
                    setSelectedDate(new Date(y, m - 1, d));
                  }
                }}
                ariaLabel="Pick date from calendar"
                title="Click to pick any date from calendar"
                className="px-2.5 py-1 text-xs font-semibold bg-slate-950 text-indigo-200 border border-indigo-700/60 hover:border-indigo-500 rounded-xl shadow-sm hover:bg-slate-900 transition-colors font-mono"
              />

              {/* Jump -1 Week */}
              <button
                onClick={() => setSelectedDate(prev => subDays(prev, 7))}
                className="px-2 py-1 bg-slate-950 hover:bg-slate-800 text-slate-400 hover:text-slate-200 rounded-xl border border-slate-800 text-[11px] font-semibold font-mono shrink-0"
                title="Jump -1 Week"
              >
                -1 Wk
              </button>

              <button
                onClick={() => setSelectedDate(prev => subDays(prev, 1))}
                className="p-1.5 bg-slate-950 hover:bg-slate-800 text-slate-400 hover:text-slate-200 rounded-xl border border-slate-800 shrink-0"
                title="Previous Day"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              {/* Day Scrubber Strip */}
              {dateStrip.map(d => {
                const isSelected = isSameDay(d, selectedDate);
                const dayNum = format(d, 'd');
                const monthStr = format(d, 'MMM');
                const dayName = format(d, 'EEE');

                return (
                  <button
                    key={d.toISOString()}
                    onClick={() => setSelectedDate(d)}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-xs font-semibold transition-all shrink-0 ${
                      isSelected
                        ? 'bg-indigo-600 text-white border-indigo-500 shadow-md shadow-indigo-600/30 ring-1 ring-indigo-400'
                        : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700 hover:bg-slate-850'
                    }`}
                  >
                    <span className="font-mono">{dayNum}</span>
                    <span className="text-[11px] opacity-80">{monthStr}</span>
                    <span className="text-[10px] opacity-60 uppercase font-mono">({dayName})</span>
                  </button>
                );
              })}

              <button
                onClick={() => setSelectedDate(prev => addDays(prev, 1))}
                className="p-1.5 bg-slate-950 hover:bg-slate-800 text-slate-400 hover:text-slate-200 rounded-xl border border-slate-800 shrink-0"
                title="Next Day"
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              {/* Jump +1 Week */}
              <button
                onClick={() => setSelectedDate(prev => addDays(prev, 7))}
                className="px-2 py-1 bg-slate-950 hover:bg-slate-800 text-slate-400 hover:text-slate-200 rounded-xl border border-slate-800 text-[11px] font-semibold font-mono shrink-0"
                title="Jump +1 Week"
              >
                +1 Wk
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Primary World Time Buddy Main Interactive Table Grid */}
      <div className="flex-1 p-3 sm:p-6 max-w-7xl w-full mx-auto space-y-4">

        {/* Selected Hour Action Summary Banner */}
        {lockedHour !== null && homeLocation && (
          <div className="p-3.5 bg-gradient-to-r from-indigo-950/90 via-slate-900 to-sky-950/90 border border-indigo-500/40 rounded-2xl shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-3 animate-in fade-in duration-200">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider font-mono text-indigo-300 bg-indigo-900/60 border border-indigo-700/60 px-2 py-0.5 rounded-full">
                  Focused Conversion Hour ({format(selectedDate, 'EEEE, MMM d, yyyy')})
                </span>
                <span className="text-xs text-slate-400">Click any hour box to change time focus</span>
              </div>
              
              <div className="text-sm sm:text-base font-bold text-white flex flex-wrap items-center gap-x-3 gap-y-1 font-mono">
                {locations.map((loc, idx) => {
                  const details = getConvertedHourDetails(loc.code, lockedHour);
                  return (
                    <div key={loc.id} className="flex items-center gap-1">
                      <span className="text-sky-300 font-semibold">{loc.city}:</span>
                      <span className="text-white">{details.formattedTime}</span>
                      <span className="text-slate-400 text-xs">({details.dayName}, {details.monthName} {details.dayNum})</span>
                      {idx < locations.length - 1 && <span className="text-slate-600 mx-1">•</span>}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 w-full md:w-auto">
              <button
                onClick={handleScheduleFromConverter}
                className="flex-1 md:flex-none flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl shadow-md shadow-indigo-600/30 transition-all cursor-pointer"
              >
                <Calendar className="w-4 h-4" />
                <span>Schedule Meeting</span>
              </button>

              <button
                onClick={handleCopySummary}
                className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl border border-slate-700 transition-colors"
                title="Copy converted list"
              >
                {copiedText ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                <span className="hidden sm:inline">{copiedText ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>
        )}

        {/* The World Time Buddy Table Container */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-x-auto relative">
          <table className="w-full border-collapse text-left min-w-[900px]">
            
            {/* Table Header: Hours Column (12am, 1am ... 11pm) */}
            <thead>
              <tr className="bg-slate-950/80 border-b border-slate-800 text-[11px] font-mono text-slate-400">
                <th className="p-3 w-64 shrink-0 font-semibold uppercase tracking-wider sticky left-0 bg-slate-950/95 z-20 border-r border-slate-800">
                  <div className="flex items-center justify-between">
                    <span>Locations ({locations.length})</span>
                    <span className="text-[10px] text-slate-500 font-normal">Home: {homeLocation?.city}</span>
                  </div>
                </th>
                
                {/* 24 Hourly Headers */}
                <th className="p-0 font-normal">
                  <div className="grid grid-cols-24 w-full">
                    {Array.from({ length: 24 }).map((_, hIdx) => {
                      const isHovered = activeFocusHour === hIdx;
                      const isLocked = lockedHour === hIdx;
                      const hourEvts = getEventsForHour(hIdx);

                      // Display label
                      let label = '';
                      if (use24Hour) {
                        label = `${hIdx.toString().padStart(2, '0')}`;
                      } else {
                        if (hIdx === 0) label = '12 am';
                        else if (hIdx === 12) label = '12 pm';
                        else if (hIdx < 12) label = `${hIdx} am`;
                        else label = `${hIdx - 12} pm`;
                      }

                      return (
                        <div
                          key={hIdx}
                          onMouseEnter={() => setHoveredHour(hIdx)}
                          onMouseLeave={() => setHoveredHour(null)}
                          onClick={() => setLockedHour(hIdx)}
                          className={`py-2 text-center border-r border-slate-800/60 cursor-pointer select-none transition-colors relative ${
                            isLocked
                              ? 'bg-indigo-600/30 text-white font-bold border-indigo-500/80'
                              : isHovered
                              ? 'bg-indigo-500/15 text-indigo-200'
                              : 'hover:bg-slate-800/40 text-slate-400'
                          }`}
                        >
                          <span className="text-[10px]">{label}</span>
                          {hourEvts.length > 0 && (
                            <span className="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-emerald-400 shadow-xs" title={`${hourEvts.length} event(s) at this hour`} />
                          )}
                          {isLocked && (
                            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-400" />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </th>
              </tr>
            </thead>

            {/* Table Body: Location Rows */}
            <tbody className="divide-y divide-slate-800/80">
              {locations.map((loc, locIdx) => {
                const relativeOffset = getRelativeOffset(loc.code);
                
                // Location date readout reflecting selected date and active focused hour
                const focusHour = activeFocusHour !== null ? activeFocusHour : 9;
                const locFocusDetails = getConvertedHourDetails(loc.code, focusHour);

                return (
                  <tr key={loc.id} className="group hover:bg-slate-850/40 transition-colors">
                    
                    {/* Left Sticky Location Info Column */}
                    <td className="p-3 sticky left-0 bg-slate-900 group-hover:bg-slate-850/90 transition-colors z-10 border-r border-slate-800/90 shadow-md">
                      <div className="flex items-center justify-between gap-2">
                        
                        {/* Row Management Controls (Move / Home / Remove) */}
                        <div className="flex items-center gap-1 opacity-60 group-hover:opacity-100 transition-opacity">
                          <button
                            onClick={() => handleSetHome(loc.id)}
                            title={loc.isHome ? 'Primary Home Location' : 'Set as Home Location'}
                            className={`p-1 rounded hover:bg-slate-800 transition-colors ${
                              loc.isHome ? 'text-amber-400' : 'text-slate-500 hover:text-slate-300'
                            }`}
                          >
                            <Home className="w-3.5 h-3.5 fill-current" />
                          </button>
                          
                          <div className="flex flex-col">
                            <button
                              onClick={() => handleMoveLocation(locIdx, 'up')}
                              disabled={locIdx === 0}
                              className="text-slate-500 hover:text-slate-200 disabled:opacity-20 text-[9px] leading-none"
                            >
                              ▲
                            </button>
                            <button
                              onClick={() => handleMoveLocation(locIdx, 'down')}
                              disabled={locIdx === locations.length - 1}
                              className="text-slate-500 hover:text-slate-200 disabled:opacity-20 text-[9px] leading-none"
                            >
                              ▼
                            </button>
                          </div>

                          {locations.length > 1 && (
                            <button
                              onClick={() => setPendingRemoveLocation(loc)}
                              className="p-1 text-slate-500 hover:text-rose-400 rounded hover:bg-slate-800 transition-colors"
                              title="Remove Location"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {/* Location Details & Dynamic Date/Time readout reflecting selectedDate */}
                        <div className="flex-1 min-w-0 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {relativeOffset && relativeOffset !== 'Home' && (
                              <span className="text-[10px] font-mono text-slate-400 bg-slate-950 px-1.5 py-0.2 rounded border border-slate-800">
                                {relativeOffset}
                              </span>
                            )}
                            <h3 className="text-xs font-bold text-white truncate max-w-[110px]">
                              {loc.city}
                            </h3>
                            <span className="text-[9px] font-mono uppercase bg-indigo-950 text-indigo-300 border border-indigo-800/80 px-1 py-0.2 rounded font-semibold shrink-0">
                              {loc.shortCode}
                            </span>
                          </div>

                          <div className="flex items-center justify-end gap-1.5 mt-0.5">
                            <span className="text-[10px] text-slate-400 truncate max-w-[90px]">
                              {loc.country}
                            </span>
                            <span className="text-[10px] font-mono font-semibold text-sky-400 tabular-nums" title={`Converted time for ${loc.city} on ${format(selectedDate, 'MMM d, yyyy')}`}>
                              {locFocusDetails.dayName}, {locFocusDetails.monthName} {locFocusDetails.dayNum} • {locFocusDetails.formattedTime}
                            </span>
                          </div>
                        </div>

                      </div>
                    </td>

                    {/* Right 24-Hour Timeline Grid Strip */}
                    <td className="p-0">
                      <div className="grid grid-cols-24 w-full h-full">
                        {Array.from({ length: 24 }).map((_, hIdx) => {
                          const converted = getConvertedHourDetails(loc.code, hIdx);
                          const isHovered = activeFocusHour === hIdx;
                          const isLocked = lockedHour === hIdx;
                          const hourEvts = getEventsForHour(hIdx);

                          // Classify day/night/working hours for classic World Time Buddy visual coding
                          const hourNum = converted.hourNum;
                          const isPm = converted.dayPeriod === 'pm';

                          // 24-hour equivalent hour
                          let h24 = hourNum;
                          if (isPm && hourNum < 12) h24 = hourNum + 12;
                          if (!isPm && hourNum === 12) h24 = 0;

                          const isBusinessHours = h24 >= 8 && h24 <= 17; // 8am to 5pm
                          const isEvening = h24 >= 18 && h24 <= 22; // 6pm to 10pm
                          const isNight = h24 < 7 || h24 === 23; // 11pm to 6am

                          // Midnight / Date boundary check
                          const isMidnight = h24 === 0;

                          // Colors matching World Time Buddy interface
                          let tileBg = 'bg-slate-900 border-slate-800/60 text-slate-300';
                          if (isNight) {
                            tileBg = 'bg-slate-950/90 text-slate-500 border-slate-800/60';
                          } else if (isBusinessHours) {
                            tileBg = 'bg-sky-900/35 text-sky-100 font-semibold border-sky-700/40';
                          } else if (isEvening) {
                            tileBg = 'bg-indigo-950/60 text-indigo-200 border-indigo-800/50';
                          }

                          if (isLocked) {
                            tileBg = 'bg-indigo-600 text-white font-bold border-indigo-400 ring-2 ring-indigo-400/50 z-10';
                          } else if (isHovered) {
                            tileBg = 'bg-sky-500/30 text-white border-sky-400 z-10';
                          }

                          return (
                            <div
                              key={hIdx}
                              onMouseEnter={() => setHoveredHour(hIdx)}
                              onMouseLeave={() => setHoveredHour(null)}
                              onClick={() => setLockedHour(hIdx)}
                              className={`h-14 sm:h-16 border-r flex flex-col items-center justify-center p-0.5 cursor-pointer select-none transition-all relative ${tileBg}`}
                              title={`${loc.city}: ${converted.formattedTime} (${converted.dayName}, ${converted.monthName} ${converted.dayNum})${
                                hourEvts.length > 0 ? ` • ${hourEvts.length} scheduled event(s)` : ''
                              }`}
                            >
                              {/* Date rollover pill (e.g. WED NOV 11) */}
                              {isMidnight && (
                                <div className="absolute top-0.5 left-0.5 right-0.5 bg-blue-600 text-white text-[8px] font-bold font-mono px-1 py-0.2 rounded text-center truncate shadow-sm z-10 uppercase">
                                  {converted.dayName} {converted.monthName} {converted.dayNum}
                                </div>
                              )}

                              {/* Scheduled Event Indicator dot */}
                              {hourEvts.length > 0 && !isMidnight && (
                                <div className="absolute top-1 left-1 w-2 h-2 rounded-full bg-emerald-400 shadow-sm" />
                              )}

                              <span className={`text-[11px] font-mono ${isMidnight ? 'mt-3' : ''}`}>
                                {use24Hour
                                  ? h24.toString().padStart(2, '0')
                                  : hourNum}
                              </span>

                              <span className="text-[9px] font-mono opacity-60 uppercase">
                                {use24Hour ? '' : converted.dayPeriod}
                              </span>

                              {/* Selected Column Highlight Outline */}
                              {isLocked && (
                                <div className="absolute inset-0 border-2 border-dashed border-indigo-200 pointer-events-none" />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </td>

                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* 3. Scheduled Items for Selected Date */}
        <div className="p-4 bg-slate-900 border border-slate-800 rounded-2xl space-y-3 shadow-xl">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-indigo-400" />
              <h3 className="text-xs sm:text-sm font-bold text-white font-sans">
                Scheduled Events on {format(selectedDate, 'EEEE, MMMM d, yyyy')}
              </h3>
              <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-indigo-300 font-mono font-semibold border border-slate-700">
                {eventsOnSelectedDate.length} {eventsOnSelectedDate.length === 1 ? 'item' : 'items'}
              </span>
            </div>
            {eventsOnSelectedDate.length > 0 && (
              <span className="text-[11px] text-slate-400 hidden sm:inline font-mono">
                Converted times across active World Time Buddy locations
              </span>
            )}
          </div>

          {eventsOnSelectedDate.length === 0 ? (
            <div className="p-4 text-center text-xs text-slate-500 bg-slate-950/50 rounded-xl border border-slate-800/60">
              No appointments or events scheduled for {format(selectedDate, 'MMM d, yyyy')}. Click any hour above to schedule a meeting.
            </div>
          ) : (
            <div className="space-y-2">
              {eventsOnSelectedDate.map(evt => {
                const evtStart = new Date(evt.startTime);
                const homeTz = homeLocation ? homeLocation.code : defaultTimezone;
                const evtHourInHome = parseInt(new Intl.DateTimeFormat('en-US', {
                  timeZone: homeTz,
                  hour: 'numeric',
                  hour12: false
                }).format(evtStart), 10) % 24;

                const evtTags = (tags || []).filter(t => evt.tagIds?.includes(t.id));

                return (
                  <div
                    key={evt.id}
                    onClick={() => onSelectEvent && onSelectEvent(evt)}
                    className="p-3 bg-slate-950/80 hover:bg-slate-850/80 border border-slate-800/80 hover:border-indigo-500/50 rounded-xl transition-all cursor-pointer flex flex-col md:flex-row md:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-white hover:text-indigo-300 transition-colors">
                          {evt.title}
                        </span>
                        {evt.status && (
                          <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-400 font-semibold">
                            {evt.status}
                          </span>
                        )}
                        {evtTags.map(t => (
                          <span key={t.id} className="text-[10px] px-1.5 py-0.2 rounded font-medium" style={{ backgroundColor: `${t.color}20`, color: t.color }}>
                            {t.name}
                          </span>
                        ))}
                      </div>
                      {evt.description && (
                        <p className="text-[11px] text-slate-400 line-clamp-1">
                          {evt.description.replace(/<[^>]*>?/gm, '')}
                        </p>
                      )}
                    </div>

                    {/* Cross Timezone Breakdown for this event */}
                    <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-300 bg-slate-900 px-3 py-1.5 rounded-lg border border-slate-800/80 shrink-0">
                      {locations.map((loc, idx) => {
                        const locDetails = getConvertedHourDetails(loc.code, evtHourInHome);
                        return (
                          <div key={loc.id} className="flex items-center gap-1">
                            <span className="text-sky-400 font-semibold">{loc.city}:</span>
                            <span className="text-white">{locDetails.formattedTime}</span>
                            <span className="text-slate-400 text-[10px]">({locDetails.dayName})</span>
                            {idx < locations.length - 1 && <span className="text-slate-600 ml-1">•</span>}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 4. WTB Quick User Guide & Tips Footer */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
          <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-1.5">
            <h4 className="text-xs font-bold text-sky-400 font-mono uppercase tracking-wider flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" />
              1. Add & Reorder Locations
            </h4>
            <p className="text-xs text-slate-400">
              Type any city or country in the top search box to add timezones to your personal converter strip. Drag or click home to set primary timezone.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-1.5">
            <h4 className="text-xs font-bold text-indigo-400 font-mono uppercase tracking-wider flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              2. Hover & Lock Hours
            </h4>
            <p className="text-xs text-slate-400">
              Hover across any hour tile to inspect real-time conversions in every city simultaneously. Click an hour to lock focus and schedule.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-1.5">
            <h4 className="text-xs font-bold text-emerald-400 font-mono uppercase tracking-wider flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" />
              3. 1-Click Chronos Calendar Sync
            </h4>
            <p className="text-xs text-slate-400">
              Click "Schedule Meeting" to pre-fill an event directly into your local SQLite calendar with formatted cross-timezone descriptions.
            </p>
          </div>
        </div>

      </div>

      <ConfirmModal
        isOpen={Boolean(pendingRemoveLocation)}
        title="Remove Timezone Location?"
        itemName={
          pendingRemoveLocation
            ? `${pendingRemoveLocation.city} (${pendingRemoveLocation.shortCode})`
            : undefined
        }
        message="Are you sure you want to remove this timezone from your converter grid?"
        confirmLabel="Remove Location"
        onCancel={() => setPendingRemoveLocation(null)}
        onConfirm={() => {
          if (pendingRemoveLocation) {
            handleRemoveLocation(pendingRemoveLocation.id);
          }
          setPendingRemoveLocation(null);
        }}
      />
    </div>
  );
};
