import React, { useState, useEffect, useRef } from 'react';
import { Clock, Globe, ChevronDown, Check, Settings2, Sparkles } from 'lucide-react';
import { MAJOR_TIMEZONES, getTimezoneOffsetString, getTimezoneDstStatus } from '../utils/timezone.js';

interface TopClockProps {
  selectedTimezone: string;
  onSelectTimezone?: (tz: string) => void;
  onOpenSettings?: () => void;
  className?: string;
  compact?: boolean;
}

export const TopClock: React.FC<TopClockProps> = ({
  selectedTimezone,
  onSelectTimezone,
  onOpenSettings,
  className = '',
  compact = false
}) => {
  const [currentTime, setCurrentTime] = useState<Date>(new Date());
  const [isOpen, setIsOpen] = useState(false);
  const [clockFormat, setClockFormat] = useState<'12h' | '24h'>(() => {
    return (localStorage.getItem('chronos_clock_format') as '12h' | '24h') || '12h';
  });
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Tick every second with accurate time
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  // Listen for clock format changes or global settings reset
  useEffect(() => {
    const handleFormatChange = (e: any) => {
      const newFmt = e?.detail || (localStorage.getItem('chronos_clock_format') as '12h' | '24h') || '12h';
      setClockFormat(newFmt);
    };
    window.addEventListener('chronos_clock_format_changed', handleFormatChange);
    window.addEventListener('chronos_settings_reset', handleFormatChange);
    window.addEventListener('storage', handleFormatChange);
    return () => {
      window.removeEventListener('chronos_clock_format_changed', handleFormatChange);
      window.removeEventListener('chronos_settings_reset', handleFormatChange);
      window.removeEventListener('storage', handleFormatChange);
    };
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const toggleClockFormat = () => {
    const nextFmt = clockFormat === '12h' ? '24h' : '12h';
    setClockFormat(nextFmt);
    localStorage.setItem('chronos_clock_format', nextFmt);
    window.dispatchEvent(new CustomEvent('chronos_clock_format_changed', { detail: nextFmt }));
  };

  // Format time parts safely in the selected timezone
  const getFormattedParts = () => {
    try {
      const options: Intl.DateTimeFormatOptions = {
        timeZone: selectedTimezone,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: clockFormat === '12h',
        ...(clockFormat === '24h' ? { hourCycle: 'h23' as const } : {})
      };

      const formatter = new Intl.DateTimeFormat('en-US', options);
      const parts = formatter.formatToParts(currentTime);

      const hour = parts.find(p => p.type === 'hour')?.value || '12';
      const minute = parts.find(p => p.type === 'minute')?.value || '00';
      const second = parts.find(p => p.type === 'second')?.value || '00';
      const dayPeriod = parts.find(p => p.type === 'dayPeriod')?.value || '';

      const dateStr = new Intl.DateTimeFormat('en-US', {
        timeZone: selectedTimezone,
        weekday: 'short',
        month: 'short',
        day: 'numeric'
      }).format(currentTime);

      return { hour, minute, second, dayPeriod, dateStr };
    } catch {
      // Fallback
      const d = currentTime;
      const hour = String(d.getHours()).padStart(2, '0');
      const minute = String(d.getMinutes()).padStart(2, '0');
      const second = String(d.getSeconds()).padStart(2, '0');
      return {
        hour,
        minute,
        second,
        dayPeriod: '',
        dateStr: d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
      };
    }
  };

  const { hour, minute, second, dayPeriod, dateStr } = getFormattedParts();
  const tzOffset = getTimezoneOffsetString(selectedTimezone, currentTime);
  const dstStatus = getTimezoneDstStatus(selectedTimezone, currentTime);
  const tzLabel = MAJOR_TIMEZONES.find(t => t.code === selectedTimezone)?.code?.split('/').pop()?.replace(/_/g, ' ') || selectedTimezone;

  // Selected popular hubs for world time preview in popover
  const worldCities = [
    { name: 'UTC', code: 'UTC' },
    { name: 'New York', code: 'America/New_York' },
    { name: 'London', code: 'Europe/London' },
    { name: 'Tokyo', code: 'Asia/Tokyo' },
    { name: 'Singapore', code: 'Asia/Singapore' }
  ];

  return (
    <div className={`relative ${className}`} ref={dropdownRef}>
      {/* Main Top Clock Trigger Pill */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        title={`Live Clock: ${dateStr} • Timezone: ${selectedTimezone} (${tzOffset}). Click for clock details & timezones.`}
        className="group flex items-center gap-2 px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-lg bg-slate-900/90 hover:bg-slate-850 text-slate-200 border border-slate-800 hover:border-slate-700 shadow-sm transition-all text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500/50"
      >
        {/* Pulsing Live Tick Indicator */}
        <div className="relative flex items-center justify-center w-2 h-2 shrink-0">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60" />
          <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500" />
        </div>

        {/* Digital Clock Display */}
        <div className="flex items-center gap-1 font-mono font-semibold tracking-tight text-slate-100">
          <span className="text-slate-100 text-xs sm:text-[13px]">{hour}:{minute}</span>
          <span className="hidden sm:inline text-indigo-400 text-[11px] font-normal opacity-85">
            :{second}
          </span>
          {clockFormat === '12h' && dayPeriod && (
            <span className="text-[10px] font-sans font-medium text-slate-400 uppercase tracking-wider ml-0.5">
              {dayPeriod}
            </span>
          )}
        </div>

        {/* Date Stamp (Hidden on ultra-small screens) */}
        {!compact && (
          <span className="hidden lg:inline text-[11px] font-medium text-slate-400 border-l border-slate-800 pl-2">
            {dateStr}
          </span>
        )}

        {/* Timezone Badge */}
        <div className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-950/80 border border-slate-800/80 text-[10px] font-mono text-slate-300">
          <Globe className="w-2.5 h-2.5 text-indigo-400 hidden xs:inline" />
          <span className="max-w-[55px] truncate">{tzLabel}</span>
        </div>

        <ChevronDown className={`w-3 h-3 text-slate-400 transition-transform duration-200 ${isOpen ? 'rotate-180 text-indigo-400' : 'group-hover:text-slate-200'}`} />
      </button>

      {/* Dropdown Popover */}
      {isOpen && (
        <div className="absolute top-full mt-1.5 right-0 sm:left-auto z-50 w-72 sm:w-80 rounded-xl bg-slate-900 border border-slate-800 shadow-2xl shadow-black/60 p-3.5 space-y-3 animate-in fade-in zoom-in-95 duration-150 text-xs">
          {/* Header Summary */}
          <div className="flex items-center justify-between pb-2.5 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-indigo-950/80 border border-indigo-800/60 text-indigo-400">
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <div className="font-semibold text-white tracking-tight">Active Clock</div>
                <div className="text-[10px] text-slate-400">
                  {dateStr} • {tzOffset} •{' '}
                  <span className={dstStatus.isDst ? 'text-amber-300' : 'text-slate-300'}>
                    {dstStatus.isDst ? 'DST Active' : 'Standard Time'}
                  </span>
                </div>
              </div>
            </div>

            {/* 12h / 24h Toggle */}
            <button
              onClick={toggleClockFormat}
              className="px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-750 text-slate-300 border border-slate-700/80 text-[11px] font-mono font-medium transition-colors"
              title="Toggle between AM / PM (12h) and Military (24h) formats"
            >
              {clockFormat === '24h' ? '24h Military' : '12h AM/PM'}
            </button>
          </div>

          {/* Timezone Quick Selection Hub */}
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5 flex items-center justify-between">
              <span>World Time Clocks</span>
              <span className="text-[9px] text-slate-500 font-normal">Click to switch</span>
            </div>

            <div className="space-y-1">
              {worldCities.map((city) => {
                const isSelected = selectedTimezone === city.code;
                let cityTime = '--:--';
                let cityPeriod = '';
                try {
                  const parts = new Intl.DateTimeFormat('en-US', {
                    timeZone: city.code,
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: clockFormat === '12h',
                    ...(clockFormat === '24h' ? { hourCycle: 'h23' as const } : {})
                  }).formatToParts(currentTime);
                  const h = parts.find(p => p.type === 'hour')?.value || '';
                  const m = parts.find(p => p.type === 'minute')?.value || '';
                  cityPeriod = parts.find(p => p.type === 'dayPeriod')?.value || '';
                  cityTime = `${h}:${m}`;
                } catch {
                  // ignore
                }

                return (
                  <button
                    key={city.code}
                    onClick={() => {
                      if (onSelectTimezone) {
                        onSelectTimezone(city.code);
                      }
                      setIsOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg transition-colors text-left ${
                      isSelected
                        ? 'bg-indigo-600/20 border border-indigo-500/50 text-indigo-200'
                        : 'bg-slate-950/60 hover:bg-slate-800/80 border border-slate-800/60 text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className={`w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-indigo-400' : 'bg-slate-600'}`} />
                      <span className="font-medium text-xs text-slate-200">{city.name}</span>
                    </div>

                    <div className="flex items-center gap-2 font-mono text-xs">
                      <span className="font-semibold">{cityTime}</span>
                      {clockFormat === '12h' && cityPeriod && (
                        <span className="text-[10px] text-slate-400 font-sans uppercase">{cityPeriod}</span>
                      )}
                      {isSelected && <Check className="w-3.5 h-3.5 text-indigo-400 ml-1 shrink-0" />}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Footer Action: Jump to Settings */}
          {onOpenSettings && (
            <div className="pt-2 border-t border-slate-800 flex items-center justify-between">
              <span className="text-[10px] text-slate-400">Want all regional timezones?</span>
              <button
                onClick={() => {
                  setIsOpen(false);
                  onOpenSettings();
                }}
                className="flex items-center gap-1 text-[11px] font-medium text-indigo-400 hover:text-indigo-300 hover:underline"
              >
                <Settings2 className="w-3 h-3" />
                <span>Timezone Settings</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
