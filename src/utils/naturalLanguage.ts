import { addDays, setHours, setMinutes } from 'date-fns';

export interface ParsedQuickCapture {
  title: string;
  startTime: Date;
  endTime: Date;
  tagQuery?: string;
  tagQueries: string[];
  isTask: boolean;
}

/**
 * Parses natural language input for Quick Capture.
 * Handles:
 * - Hashtags e.g. `#personal`, `#Personal`, `#Deep Work`, `#urgent`
 * - Untagged keyword tags e.g. `personal`, `urgent`
 * - Relative and named dates e.g. `today`, `tomorrow`, `next monday`, etc.
 * - Times e.g. `at 2pm`, `at 14:30`, `3pm`, `10:30am`
 */
export function parseNaturalLanguageInput(input: string, availableTagNames: string[] = []): ParsedQuickCapture {
  let text = input.trim();
  const tagQueries: string[] = [];

  // 1. First, match against known tag names prefixed by # (sorted desc by length to match multi-word tags first)
  const sortedKnownTags = [...availableTagNames].sort((a, b) => b.length - a.length);
  for (const tagName of sortedKnownTags) {
    const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // Match #tag or # tag
    const hashRegex = new RegExp(`#\\s*${escaped}\\b`, 'i');
    if (hashRegex.test(text)) {
      if (!tagQueries.includes(tagName)) {
        tagQueries.push(tagName);
      }
      text = text.replace(hashRegex, ' ').trim();
    }
  }

  // 2. Also match any standard single-word or hyphenated hashtag: #personal, #gym, #errands
  const genericHashRegex = /#([a-zA-Z0-9_\-]+)/gi;
  let match: RegExpExecArray | null;
  while ((match = genericHashRegex.exec(text)) !== null) {
    const captured = match[1].trim();
    if (captured && !tagQueries.some(t => t.toLowerCase() === captured.toLowerCase())) {
      tagQueries.push(captured);
    }
  }
  text = text.replace(/#([a-zA-Z0-9_\-]+)/gi, ' ').trim();

  // 3. Fallback: if no tag matched via hashtag, check for standalone keyword tag mentions
  if (tagQueries.length === 0) {
    // Specifically support "personal" as a primary default tag keyword
    if (/\bpersonal\b/i.test(text)) {
      tagQueries.push('Personal');
      // Remove "personal" cleanly if used as a marker (e.g. "Doctor visit personal", "Call mom (personal)", "- personal")
      text = text.replace(/(?:[-–—\(\[\{]\s*)?\bpersonal\b(?:\s*[\)\]\}])?/i, ' ').trim();
    } else {
      // Check if any other single-word known tag name was mentioned as a standalone keyword
      for (const tagName of sortedKnownTags) {
        if (!tagName.includes(' ') && tagName.length > 2) {
          const kwRegex = new RegExp(`(?:[-–—\\(\\[\\{]\\s*)?\\b${tagName}\\b(?:\\s*[\\)\\]\\}])?`, 'i');
          if (kwRegex.test(text)) {
            tagQueries.push(tagName);
            text = text.replace(kwRegex, ' ').trim();
            break;
          }
        }
      }
    }
  }

  const now = new Date();
  let targetDate = new Date(now);
  let isTask = true;
  let hasExplicitTime = false;
  let hasExplicitDate = false;
  let targetHour = 10;
  let targetMinute = 0;

  const lower = text.toLowerCase();

  // 4. Date parsing
  if (/\btomorrow\b/i.test(text)) {
    targetDate = addDays(now, 1);
    text = text.replace(/\btomorrow\b/i, ' ').trim();
    isTask = false;
    hasExplicitDate = true;
  } else if (/\btoday\b/i.test(text)) {
    targetDate = new Date(now);
    text = text.replace(/\btoday\b/i, ' ').trim();
    isTask = false;
    hasExplicitDate = true;
  } else {
    const daysOfWeek = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    for (let dayIndex = 0; dayIndex < daysOfWeek.length; dayIndex++) {
      const dayName = daysOfWeek[dayIndex];
      const nextDayRegex = new RegExp(`\\bnext\\s+${dayName}\\b`, 'i');
      const onDayRegex = new RegExp(`\\b(?:on\\s+)?${dayName}\\b`, 'i');

      if (nextDayRegex.test(text)) {
        const currentDay = now.getDay();
        const diff = ((dayIndex + 7 - currentDay) % 7) || 7;
        targetDate = addDays(now, diff);
        text = text.replace(nextDayRegex, ' ').trim();
        isTask = false;
        hasExplicitDate = true;
        break;
      } else if (onDayRegex.test(text)) {
        const currentDay = now.getDay();
        const diff = ((dayIndex + 7 - currentDay) % 7) || 7;
        targetDate = addDays(now, diff);
        text = text.replace(onDayRegex, ' ').trim();
        isTask = false;
        hasExplicitDate = true;
        break;
      }
    }
  }

  // 5. Time parsing (e.g., "at 3pm", "at 14:00", "at 10:30am", "3pm", "10:30am")
  // Require "at" prefix OR explicit am/pm OR 24h colon notation to avoid matching digits in titles like "Sprint 2"
  const timeRegex = /(?:\bat\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b)|(?:\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b)|(?:\b(\d{1,2}):(\d{2})\b)/i;
  const timeMatch = text.match(timeRegex);

  if (timeMatch) {
    let hour = 10;
    let minute = 0;

    if (timeMatch[1]) {
      // Case 1: "at 3pm", "at 14:00", "at 4"
      hour = parseInt(timeMatch[1], 10);
      minute = timeMatch[2] ? parseInt(timeMatch[2], 10) : 0;
      const meridian = timeMatch[3]?.toLowerCase();
      if (meridian === 'pm' && hour < 12) hour += 12;
      if (meridian === 'am' && hour === 12) hour = 0;
    } else if (timeMatch[4]) {
      // Case 2: "3pm", "10:30am"
      hour = parseInt(timeMatch[4], 10);
      minute = timeMatch[5] ? parseInt(timeMatch[5], 10) : 0;
      const meridian = timeMatch[6]?.toLowerCase();
      if (meridian === 'pm' && hour < 12) hour += 12;
      if (meridian === 'am' && hour === 12) hour = 0;
    } else if (timeMatch[7]) {
      // Case 3: "14:30"
      hour = parseInt(timeMatch[7], 10);
      minute = timeMatch[8] ? parseInt(timeMatch[8], 10) : 0;
    }

    if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) {
      targetHour = hour;
      targetMinute = minute;
      text = text.replace(timeMatch[0], ' ').trim();
      isTask = false;
      hasExplicitTime = true;
    }
  }

  // If time was specified but no date, default date to today (or tomorrow if time is already past today)
  if (hasExplicitTime && !hasExplicitDate) {
    const candidate = setMinutes(setHours(new Date(now), targetHour), targetMinute);
    if (candidate < now) {
      targetDate = addDays(now, 1);
    }
  }

  targetDate = setHours(targetDate, targetHour);
  targetDate = setMinutes(targetDate, targetMinute);
  targetDate.setSeconds(0);
  targetDate.setMilliseconds(0);

  const startTime = targetDate;
  const endTime = new Date(startTime.getTime() + 60 * 60 * 1000); // 1-hour appointment duration default

  // Clean title: remove leftover trailing words like "at", "on", "for", commas, dashes
  let cleanTitle = text
    .replace(/\s+/g, ' ')
    .replace(/^(?:at|on|for|with|-|–)\s+/i, '')
    .replace(/\s+(?:at|on|for|with|-|–)$/i, '')
    .trim();

  if (!cleanTitle) {
    cleanTitle = tagQueries.length > 0 ? `${tagQueries[0]} Item` : 'Untitled Item';
  }

  return {
    title: cleanTitle,
    startTime,
    endTime,
    tagQuery: tagQueries[0],
    tagQueries,
    isTask
  };
}
