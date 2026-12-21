import { TimezoneInfo } from '../types/index.js';

export const MAJOR_TIMEZONES: TimezoneInfo[] = [
  { code: 'UTC', name: 'Coordinated Universal Time', offset: '+00:00', city: 'UTC / Universal', country: 'Universal', shortCode: 'UTC' },
  { code: 'Asia/Manila', name: 'Philippine Standard Time', offset: '+08:00', city: 'Manila', country: 'Philippines', shortCode: 'PST' },
  { code: 'Europe/Moscow', name: 'Moscow Standard Time', offset: '+03:00', city: 'Moscow', country: 'Russia', shortCode: 'MSK' },
  { code: 'Africa/Cairo', name: 'Egypt Eastern Time', offset: '+02:00', city: 'Cairo', country: 'Egypt', shortCode: 'EET' },
  { code: 'America/Los_Angeles', name: 'Pacific Time (US & Canada)', offset: '-07:00 / -08:00', city: 'San Francisco', country: 'United States', shortCode: 'PST' },
  { code: 'America/Denver', name: 'Mountain Time (US & Canada)', offset: '-06:00 / -07:00', city: 'Denver', country: 'United States', shortCode: 'MST' },
  { code: 'America/Chicago', name: 'Central Time (US & Canada)', offset: '-05:00 / -06:00', city: 'Chicago', country: 'United States', shortCode: 'CST' },
  { code: 'America/New_York', name: 'Eastern Time (US & Canada)', offset: '-04:00 / -05:00', city: 'New York', country: 'United States', shortCode: 'EST' },
  { code: 'America/Toronto', name: 'Eastern Time (Canada)', offset: '-04:00 / -05:00', city: 'Toronto', country: 'Canada', shortCode: 'EST' },
  { code: 'America/Sao_Paulo', name: 'Brasilia Time', offset: '-03:00', city: 'São Paulo', country: 'Brazil', shortCode: 'BRT' },
  { code: 'Europe/London', name: 'Greenwich Mean Time / BST', offset: '+00:00 / +01:00', city: 'London', country: 'United Kingdom', shortCode: 'BST' },
  { code: 'Europe/Paris', name: 'Central European Time', offset: '+01:00 / +02:00', city: 'Paris', country: 'France', shortCode: 'CET' },
  { code: 'Europe/Berlin', name: 'Central European Time', offset: '+01:00 / +02:00', city: 'Berlin', country: 'Germany', shortCode: 'CET' },
  { code: 'Europe/Rome', name: 'Central European Time', offset: '+01:00 / +02:00', city: 'Rome', country: 'Italy', shortCode: 'CET' },
  { code: 'Europe/Madrid', name: 'Central European Time', offset: '+01:00 / +02:00', city: 'Madrid / Valencia', country: 'Spain', shortCode: 'CET' },
  { code: 'Europe/Athens', name: 'Eastern European Time', offset: '+02:00 / +03:00', city: 'Athens', country: 'Greece', shortCode: 'EET' },
  { code: 'Africa/Johannesburg', name: 'South Africa Standard Time', offset: '+02:00', city: 'Johannesburg', country: 'South Africa', shortCode: 'SAST' },
  { code: 'Asia/Dubai', name: 'Gulf Standard Time', offset: '+04:00', city: 'Dubai', country: 'United Arab Emirates', shortCode: 'GST' },
  { code: 'Asia/Kolkata', name: 'India Standard Time', offset: '+05:30', city: 'New Delhi', country: 'India', shortCode: 'IST' },
  { code: 'Asia/Bangkok', name: 'Indochina Time', offset: '+07:00', city: 'Bangkok', country: 'Thailand', shortCode: 'ICT' },
  { code: 'Asia/Singapore', name: 'Singapore Standard Time', offset: '+08:00', city: 'Singapore', country: 'Singapore', shortCode: 'SGT' },
  { code: 'Asia/Shanghai', name: 'China Standard Time', offset: '+08:00', city: 'Shanghai', country: 'China', shortCode: 'CST' },
  { code: 'Asia/Tokyo', name: 'Japan Standard Time', offset: '+09:00', city: 'Tokyo', country: 'Japan', shortCode: 'JST' },
  { code: 'Asia/Seoul', name: 'Korea Standard Time', offset: '+09:00', city: 'Seoul', country: 'South Korea', shortCode: 'KST' },
  { code: 'Australia/Sydney', name: 'Australian Eastern Time', offset: '+10:00 / +11:00', city: 'Sydney', country: 'Australia', shortCode: 'AEST' },
  { code: 'Pacific/Auckland', name: 'New Zealand Time', offset: '+12:00 / +13:00', city: 'Auckland', country: 'New Zealand', shortCode: 'NZST' },
  { code: 'Pacific/Honolulu', name: 'Hawaii-Aleutian Time', offset: '-10:00', city: 'Honolulu', country: 'United States', shortCode: 'HST' },
];

export type ClockFormat = '12h' | '24h';

export function getClockFormatPreference(): ClockFormat {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem('chronos_clock_format') === '24h' ? '24h' : '12h';
    }
  } catch {
    // ignore storage access errors
  }
  return '12h';
}

export function formatInTimezone(dateIso: string, targetTz: string, clockFormat?: ClockFormat): string {
  try {
    const date = new Date(dateIso);
    const fmt = clockFormat ?? getClockFormatPreference();
    const is24h = fmt === '24h';
    return new Intl.DateTimeFormat('en-US', {
      timeZone: targetTz,
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: !is24h,
      ...(is24h ? { hourCycle: 'h23' as const } : {})
    }).format(date);
  } catch {
    return new Date(dateIso).toLocaleString();
  }
}

export function formatShortTime(
  dateOrIso: Date | string,
  clockFormat?: ClockFormat,
  timeZone?: string
): string {
  try {
    const date = typeof dateOrIso === 'string' ? new Date(dateOrIso) : dateOrIso;
    const fmt = clockFormat ?? getClockFormatPreference();
    const is24h = fmt === '24h';
    return new Intl.DateTimeFormat('en-US', {
      ...(timeZone ? { timeZone } : {}),
      hour: is24h ? '2-digit' : 'numeric',
      minute: '2-digit',
      hour12: !is24h,
      ...(is24h ? { hourCycle: 'h23' as const } : {})
    }).format(date);
  } catch {
    return '';
  }
}

export function getTimezoneOffsetString(tz: string, date: Date = new Date()): string {
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      timeZoneName: 'shortOffset'
    });
    const parts = formatter.formatToParts(date);
    const tzPart = parts.find(p => p.type === 'timeZoneName');
    return tzPart ? tzPart.value : tz;
  } catch {
    return tz;
  }
}

export function getTimezoneOffsetMinutes(tz: string, date: Date = new Date()): number {
  try {
    const format = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hour12: false,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
    const parts = format.formatToParts(date);
    const getPart = (type: string) => parseInt(parts.find(p => p.type === type)?.value || '0', 10);
    const tzDate = new Date(Date.UTC(
      getPart('year'),
      getPart('month') - 1,
      getPart('day'),
      getPart('hour'),
      getPart('minute'),
      getPart('second')
    ));
    return Math.round((tzDate.getTime() - date.getTime()) / (60 * 1000));
  } catch {
    return 0;
  }
}

export interface TimezoneDstStatus {
  isDst: boolean;
  observesDst: boolean;
  shortName: string;
  longName: string;
  offsetLabel: string;
  offsetMinutes: number;
  dstShiftMinutes: number;
}

export function getTimezoneDstStatus(tz: string, date: Date = new Date()): TimezoneDstStatus {
  try {
    const year = date.getUTCFullYear();
    const janOffset = getTimezoneOffsetMinutes(tz, new Date(Date.UTC(year, 0, 1, 12, 0, 0)));
    const julOffset = getTimezoneOffsetMinutes(tz, new Date(Date.UTC(year, 6, 1, 12, 0, 0)));
    const nowOffset = getTimezoneOffsetMinutes(tz, date);
    const standardOffset = Math.min(janOffset, julOffset);
    const observesDst = janOffset !== julOffset;
    const isDst = observesDst && nowOffset > standardOffset;
    const dstShiftMinutes = isDst ? nowOffset - standardOffset : 0;

    const shortParts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      timeZoneName: 'short'
    }).formatToParts(date);
    const shortName = shortParts.find(p => p.type === 'timeZoneName')?.value || tz;

    const longParts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      timeZoneName: 'long'
    }).formatToParts(date);
    const longName = longParts.find(p => p.type === 'timeZoneName')?.value || tz;

    const offsetLabel = getTimezoneOffsetString(tz, date);

    return {
      isDst,
      observesDst,
      shortName,
      longName,
      offsetLabel,
      offsetMinutes: nowOffset,
      dstShiftMinutes
    };
  } catch {
    return {
      isDst: false,
      observesDst: false,
      shortName: tz,
      longName: tz,
      offsetLabel: tz,
      offsetMinutes: 0,
      dstShiftMinutes: 0
    };
  }
}
