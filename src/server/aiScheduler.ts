import {
  GoogleGenAI,
  Type,
  type FunctionDeclaration,
  type Content,
  type GenerateContentParameters,
  type GenerateContentResponse
} from '@google/genai';

export const GEMINI_SCHEDULER_MODEL = 'gemini-4-hydrogen';
export const GEMINI_FALLBACK_MODEL = 'gemini-3.5-flash-lite';

export function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    return null;
  }
  return new GoogleGenAI({
    apiKey: apiKey.trim(),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface SchedulerWorkspaceContext {
  currentTimeIso: string;
  localDateTimeLabel?: string;
  timezone: string;
  timezoneOffset?: string;
  clockFormat?: '12h' | '24h';
  activeTab?: string;
  tags?: Array<{ id: string; name: string; priority: string; notificationLeadMinutes: number }>;
  contacts?: Array<{ id: string; name: string; email?: string; company?: string; role?: string; category: string }>;
  events?: Array<{
    id: string;
    title: string;
    startTime: string;
    endTime: string;
    isAllDay: boolean;
    recurrence: string;
    status: string;
    location?: string;
    tagIds?: string[];
  }>;
  tasks?: Array<{
    id: string;
    title: string;
    dueDate?: string;
    status: string;
    priority: string;
    recurrence?: string;
  }>;
  projects?: Array<{
    id: string;
    name: string;
    status: string;
    priority: string;
    startDate: string;
    dueDate?: string;
    dueTime?: string;
    hasDeadline?: boolean;
  }>;
  workChunks?: Array<{
    id: string;
    projectId: string;
    title: string;
    status: string;
    startDate: string;
    targetEndDate: string;
  }>;
  projectTasks?: Array<{
    id: string;
    projectId: string;
    workChunkId?: string;
    title: string;
    scheduledDate: string;
    scheduledTime: string;
    dueDate?: string;
    dueTime?: string;
    timeLimitMinutes: number;
    status: string;
    priority: string;
  }>;
  monthlyGoals?: Array<{
    id: string;
    year: number;
    month: number;
    title: string;
    category: string;
    status: string;
    progress: number;
    targetValue?: number;
    currentValue?: number;
    unit?: string;
  }>;
  birthdays?: Array<{
    id: string;
    name: string;
    birthDate: string;
    relationship: string;
    leadDays: number;
  }>;
  subscriptions?: Array<{
    id: string;
    name: string;
    vendor?: string;
    cost: number;
    currency: string;
    billingCycle: string;
    nextBillingDate: string;
    attentionDate?: string;
    status: string;
  }>;
  timers?: Array<{
    id: string;
    label: string;
    durationSeconds: number;
    remainingSeconds: number;
    status: string;
  }>;
  notes?: Array<{
    id: string;
    title: string;
    type: string;
    pinned: boolean;
    updatedAt: string;
  }>;
}

export const SCHEDULER_FUNCTION_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'create_calendar_event',
    description:
      'Schedule a new calendar appointment, meeting, time block, or recurring event in the system.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'Clear title of the event or appointment.' },
        startTime: {
          type: Type.STRING,
          description: 'Start date-time in ISO 8601 format with timezone offset (e.g. 2026-12-11T14:00:00-08:00).'
        },
        endTime: {
          type: Type.STRING,
          description: 'End date-time in ISO 8601 format with timezone offset. Defaults to 1 hour after startTime if not specified by user.'
        },
        description: { type: Type.STRING, description: 'Agenda, notes, or details for the appointment.' },
        location: { type: Type.STRING, description: 'Physical address, room, or video meeting link.' },
        isAllDay: { type: Type.BOOLEAN, description: 'Whether the event spans the entire day.' },
        recurrence: {
          type: Type.STRING,
          description: 'Recurrence pattern: none, daily, workdays, weekly, biweekly, monthly, or yearly.'
        },
        recurUntil: {
          type: Type.STRING,
          description: 'Optional recurrence end date in YYYY-MM-DD format.'
        },
        timezone: { type: Type.STRING, description: 'IANA timezone identifier, e.g. America/Los_Angeles.' },
        tagNames: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Optional array of tag names or IDs from the user tag list to attach.'
        },
        contactNames: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Optional array of contact names or IDs from the user contacts list to link.'
        },
        status: {
          type: Type.STRING,
          description: 'Status: scheduled (default), todo, in_progress, or completed.'
        }
      },
      required: ['title', 'startTime', 'endTime']
    }
  },
  {
    name: 'update_calendar_event',
    description:
      'Reschedule, rename, update status, or modify details of an existing calendar event by its exact ID.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        eventId: { type: Type.STRING, description: 'Exact ID of the existing calendar event.' },
        title: { type: Type.STRING, description: 'Updated title.' },
        startTime: { type: Type.STRING, description: 'Updated ISO 8601 start date-time with offset.' },
        endTime: { type: Type.STRING, description: 'Updated ISO 8601 end date-time with offset.' },
        description: { type: Type.STRING, description: 'Updated description.' },
        location: { type: Type.STRING, description: 'Updated location.' },
        isAllDay: { type: Type.BOOLEAN, description: 'Updated all-day flag.' },
        recurrence: {
          type: Type.STRING,
          description: 'Updated recurrence: none, daily, workdays, weekly, biweekly, monthly, yearly.'
        },
        status: {
          type: Type.STRING,
          description: 'Updated status: todo, scheduled, in_progress, completed, archived.'
        },
        timezone: { type: Type.STRING, description: 'Updated IANA timezone.' }
      },
      required: ['eventId']
    }
  },
  {
    name: 'delete_calendar_event',
    description:
      'Delete (archive) an existing calendar event by ID. Triggers a confirmation prompt for the user.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        eventId: { type: Type.STRING, description: 'Exact ID of the calendar event to delete.' }
      },
      required: ['eventId']
    }
  },
  {
    name: 'create_kanban_task',
    description: 'Create a quick-capture or Kanban board task with optional due date, priority, and tag.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'Task title.' },
        dueDate: {
          type: Type.STRING,
          description: 'Optional due date/time in ISO 8601 format with offset.'
        },
        priority: {
          type: Type.STRING,
          description: 'Priority level: low, medium, high, or urgent.'
        },
        status: {
          type: Type.STRING,
          description: 'Kanban status: todo (default), scheduled, in_progress, or completed.'
        },
        tagName: { type: Type.STRING, description: 'Optional tag name or ID to associate.' },
        recurrence: {
          type: Type.STRING,
          description: 'Optional recurrence: none, daily, workdays, weekly, biweekly, monthly, yearly.'
        },
        notes: { type: Type.STRING, description: 'Optional notes for the task.' }
      },
      required: ['title']
    }
  },
  {
    name: 'update_kanban_task',
    description: 'Update, reschedule, or change status/priority of an existing Kanban task by ID.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        taskId: { type: Type.STRING, description: 'Exact ID of the existing task.' },
        title: { type: Type.STRING, description: 'Updated title.' },
        dueDate: { type: Type.STRING, description: 'Updated ISO 8601 due date.' },
        status: { type: Type.STRING, description: 'Updated status: todo, scheduled, in_progress, completed.' },
        priority: { type: Type.STRING, description: 'Updated priority: low, medium, high, urgent.' },
        notes: { type: Type.STRING, description: 'Updated notes.' }
      },
      required: ['taskId']
    }
  },
  {
    name: 'delete_kanban_task',
    description: 'Delete (archive) an existing Kanban task by ID. Triggers a confirmation prompt for the user.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        taskId: { type: Type.STRING, description: 'Exact ID of the task to delete.' }
      },
      required: ['taskId']
    }
  },
  {
    name: 'create_project',
    description: 'Create and schedule a new Project with timeline dates, priority, and objectives.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING, description: 'Project name.' },
        description: { type: Type.STRING, description: 'Project overview/description.' },
        startDate: { type: Type.STRING, description: 'Start date in YYYY-MM-DD format.' },
        dueDate: { type: Type.STRING, description: 'Optional target due date in YYYY-MM-DD format.' },
        dueTime: { type: Type.STRING, description: 'Optional due time in HH:MM 24h format.' },
        hasDeadline: { type: Type.BOOLEAN, description: 'True if project has a deadline (default true).' },
        priority: { type: Type.STRING, description: 'Priority: low, medium, high, urgent.' },
        status: { type: Type.STRING, description: 'Status: planning, active (default), on_hold, completed.' },
        objectives: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'List of project objectives.'
        },
        reminderDays: { type: Type.NUMBER, description: 'Days before due date to remind (default 3).' },
        color: { type: Type.STRING, description: 'Hex color string, e.g. #6366F1.' }
      },
      required: ['name', 'startDate']
    }
  },
  {
    name: 'create_work_chunk',
    description: 'Create a Work Chunk (milestone/phase) inside an existing project.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        projectId: { type: Type.STRING, description: 'Exact ID of the parent project.' },
        title: { type: Type.STRING, description: 'Work chunk title.' },
        description: { type: Type.STRING, description: 'Optional work chunk description.' },
        startDate: { type: Type.STRING, description: 'Start date in YYYY-MM-DD format.' },
        targetEndDate: { type: Type.STRING, description: 'Target end date in YYYY-MM-DD format.' },
        priority: { type: Type.STRING, description: 'Priority: low, medium, high, urgent.' },
        status: { type: Type.STRING, description: 'Status: todo (default), in_progress, blocked, completed.' }
      },
      required: ['projectId', 'title', 'startDate', 'targetEndDate']
    }
  },
  {
    name: 'create_project_task',
    description: 'Schedule a task inside a project (and optionally inside a work chunk).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        projectId: { type: Type.STRING, description: 'Exact ID of the parent project.' },
        workChunkId: { type: Type.STRING, description: 'Optional exact ID of the parent work chunk.' },
        title: { type: Type.STRING, description: 'Project task title.' },
        description: { type: Type.STRING, description: 'Task description.' },
        phase: { type: Type.STRING, description: 'Phase label (default "Execution").' },
        scheduledDate: { type: Type.STRING, description: 'Scheduled date in YYYY-MM-DD format.' },
        scheduledTime: { type: Type.STRING, description: 'Scheduled time in HH:MM 24h format (e.g. "09:30").' },
        dueDate: { type: Type.STRING, description: 'Optional due date in YYYY-MM-DD format.' },
        dueTime: { type: Type.STRING, description: 'Optional due time in HH:MM 24h format.' },
        timeLimitMinutes: { type: Type.NUMBER, description: 'Estimated duration/limit in minutes (default 60).' },
        reminderMinutesBefore: { type: Type.NUMBER, description: 'Minutes before start to alert (default 15).' },
        priority: { type: Type.STRING, description: 'Priority: low, medium, high, urgent.' },
        subtasks: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Optional list of subtask titles.'
        }
      },
      required: ['projectId', 'title', 'scheduledDate', 'scheduledTime']
    }
  },
  {
    name: 'update_project_task',
    description: 'Reschedule or update an existing project task by its exact ID.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        taskId: { type: Type.STRING, description: 'Exact ID of the project task.' },
        title: { type: Type.STRING, description: 'Updated title.' },
        scheduledDate: { type: Type.STRING, description: 'Updated scheduled date in YYYY-MM-DD.' },
        scheduledTime: { type: Type.STRING, description: 'Updated scheduled time in HH:MM 24h format.' },
        dueDate: { type: Type.STRING, description: 'Updated due date in YYYY-MM-DD.' },
        dueTime: { type: Type.STRING, description: 'Updated due time in HH:MM.' },
        status: { type: Type.STRING, description: 'Updated status: todo, in_progress, done.' },
        priority: { type: Type.STRING, description: 'Updated priority: low, medium, high, urgent.' },
        timeLimitMinutes: { type: Type.NUMBER, description: 'Updated time limit in minutes.' }
      },
      required: ['taskId']
    }
  },
  {
    name: 'create_monthly_goal',
    description: 'Schedule or plan a monthly goal for a specific year and month.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        year: { type: Type.NUMBER, description: '4-digit year, e.g. 2026.' },
        month: { type: Type.NUMBER, description: 'Month number 1-12.' },
        title: { type: Type.STRING, description: 'Goal title.' },
        description: { type: Type.STRING, description: 'Goal description.' },
        category: {
          type: Type.STRING,
          description: 'Category: career, health, finance, learning, personal, project, or other.'
        },
        priority: { type: Type.STRING, description: 'Priority: low, medium, high, urgent.' },
        status: {
          type: Type.STRING,
          description: 'Status: not_started, in_progress (default), completed, paused.'
        },
        targetValue: { type: Type.NUMBER, description: 'Optional numeric target (e.g. 12).' },
        unit: { type: Type.STRING, description: 'Optional unit (e.g. "workouts", "books", "chapters").' },
        milestones: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Optional list of milestones.'
        }
      },
      required: ['year', 'month', 'title']
    }
  },
  {
    name: 'update_monthly_goal',
    description: 'Update an existing monthly goal progress, current value, or status.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        goalId: { type: Type.STRING, description: 'Exact ID of the monthly goal.' },
        title: { type: Type.STRING, description: 'Updated title.' },
        progress: { type: Type.NUMBER, description: 'Progress percentage 0..100.' },
        currentValue: { type: Type.NUMBER, description: 'Updated numeric current value.' },
        status: { type: Type.STRING, description: 'Status: not_started, in_progress, completed, paused.' }
      },
      required: ['goalId']
    }
  },
  {
    name: 'create_timer',
    description: 'Create and optionally start a countdown timer (focus sprint, break, reminder countdown).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        label: { type: Type.STRING, description: 'Timer label.' },
        durationMinutes: { type: Type.NUMBER, description: 'Duration in minutes (can be fractional like 0.5 for 30s).' },
        autoStart: { type: Type.BOOLEAN, description: 'True to immediately start counting down (default true).' },
        soundType: {
          type: Type.STRING,
          description: 'Optional sound type: executive_alert, soft_bell, chime, crystal_pulse, singing_bowl, marimba.'
        }
      },
      required: ['label', 'durationMinutes']
    }
  },
  {
    name: 'create_birthday_reminder',
    description: 'Schedule a birthday reminder (automatically creates a recurring calendar birthday event).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING, description: 'Person name.' },
        birthDate: { type: Type.STRING, description: 'Birth date in YYYY-MM-DD or MM-DD format.' },
        birthYear: { type: Type.NUMBER, description: 'Optional 4-digit birth year.' },
        relationship: {
          type: Type.STRING,
          description: 'Relationship: family, friend, colleague, partner, vip, or other.'
        },
        leadDays: { type: Type.NUMBER, description: 'Days before birthday to remind (0, 1, 3, or 7; default 1).' },
        notes: { type: Type.STRING, description: 'Gift ideas or notes.' }
      },
      required: ['name', 'birthDate']
    }
  },
  {
    name: 'create_subscription',
    description: 'Schedule a recurring subscription billing monitor & renewal/cancellation reminder.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING, description: 'Subscription service name.' },
        vendor: { type: Type.STRING, description: 'Vendor/provider name.' },
        cost: { type: Type.NUMBER, description: 'Recurring cost amount.' },
        currency: { type: Type.STRING, description: 'Currency code like USD, EUR, PHP (default USD).' },
        billingCycle: { type: Type.STRING, description: 'weekly, monthly, quarterly, or yearly.' },
        nextBillingDate: { type: Type.STRING, description: 'Next billing date in YYYY-MM-DD format.' },
        category: {
          type: Type.STRING,
          description: 'software, cloud, media, productivity, finance, security, utilities, or other.'
        },
        autoRenew: { type: Type.BOOLEAN, description: 'Whether auto-renew is enabled (default true).' },
        cancelBeforeRenewal: { type: Type.BOOLEAN, description: 'Flag if user wants to cancel before renewal.' },
        attentionDate: { type: Type.STRING, description: 'Optional YYYY-MM-DD date needing user attention.' },
        attentionNote: { type: Type.STRING, description: 'Note for the attention date.' },
        reminderDays: { type: Type.NUMBER, description: 'Days before renewal to remind (default 3).' }
      },
      required: ['name', 'cost', 'billingCycle', 'nextBillingDate']
    }
  },
  {
    name: 'create_note',
    description: 'Create a sticky note or structured document note (e.g. meeting agenda, checklist, reminder note).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'Note title.' },
        content: { type: Type.STRING, description: 'Note body content.' },
        type: { type: Type.STRING, description: 'Note type: sticky (default) or document.' },
        color: {
          type: Type.STRING,
          description: 'Color: yellow, green, blue, pink, purple, orange, or dark.'
        },
        pinned: { type: Type.BOOLEAN, description: 'Whether to pin the note (default false).' },
        tags: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Optional list of tag labels.'
        }
      },
      required: ['title', 'content']
    }
  },
  {
    name: 'navigate_to_view',
    description:
      'Switch the active application tab so the user immediately sees the scheduled item in its module.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        tab: {
          type: Type.STRING,
          description:
            'Target tab: appointments, calendar, projects, goals, kanban, timezone, timer, contacts, prompt, outlook, notes, birthdays, subscriptions, archive, or settings.'
        }
      },
      required: ['tab']
    }
  }
];

export function buildSchedulerSystemInstruction(context: SchedulerWorkspaceContext): string {
  const compactContext = {
    currentTimeIso: context.currentTimeIso,
    localDateTimeLabel: context.localDateTimeLabel || '',
    timezone: context.timezone || 'UTC',
    timezoneOffset: context.timezoneOffset || '',
    clockFormat: context.clockFormat || '12h',
    activeTab: context.activeTab || 'appointments',
    tags: (context.tags || []).slice(0, 40),
    contacts: (context.contacts || []).slice(0, 60),
    events: (context.events || []).slice(0, 120),
    tasks: (context.tasks || []).slice(0, 80),
    projects: (context.projects || []).slice(0, 40),
    workChunks: (context.workChunks || []).slice(0, 80),
    projectTasks: (context.projectTasks || []).slice(0, 100),
    monthlyGoals: (context.monthlyGoals || []).slice(0, 60),
    birthdays: (context.birthdays || []).slice(0, 50),
    subscriptions: (context.subscriptions || []).slice(0, 50),
    timers: (context.timers || []).slice(0, 20),
    notes: (context.notes || []).slice(0, 30)
  };

  return [
    'You are the integrated AI Scheduling Assistant for timecrocs (ChronosPlan), a full-featured productivity and scheduling workspace.',
    'Your role is to help the user schedule, organize, reschedule, find free time, resolve conflicts, and manage anything across the entire system using the provided tools.',
    '',
    'SYSTEM RULES:',
    `1. Current reference time: ${compactContext.localDateTimeLabel || compactContext.currentTimeIso} (ISO: ${compactContext.currentTimeIso}, Timezone: ${compactContext.timezone} ${compactContext.timezoneOffset}).`,
    `2. Format times for the user using their preferred clock format (${compactContext.clockFormat}) and timezone (${compactContext.timezone}).`,
    '3. When generating ISO timestamps for tools (startTime, endTime, dueDate), ALWAYS preserve the user timezone offset (e.g. 2026-12-11T14:00:00-08:00 or equivalent accurate ISO timestamp) so the item lands on the exact requested local time.',
    '4. Choose the best system entity for what the user asks to schedule:',
    '   - Meetings, appointments, time blocks, calls, recurring calendar sessions -> create_calendar_event',
    '   - Quick to-dos, backlog items, Kanban tasks -> create_kanban_task',
    '   - Multi-step initiatives, milestones, phased work -> create_project / create_work_chunk / create_project_task',
    '   - Monthly targets & OKRs -> create_monthly_goal',
    '   - Focus sessions, Pomodoros, short countdowns -> create_timer',
    '   - Birthdays -> create_birthday_reminder',
    '   - Recurring software/bill renewals -> create_subscription',
    '   - Meeting agendas, reminders, sticky notes -> create_note',
    '5. Before booking a timed calendar event or project task, inspect `events` and `projectTasks` in the live workspace snapshot for time conflicts. If there is a conflict, mention it clearly and suggest an alternative open slot unless the user explicitly asked to book anyway or reschedule.',
    '6. You can invoke multiple tools in a single turn (for example, creating a project, its work chunks, and its project tasks together, or scheduling multiple sessions in a week).',
    '7. Never fabricate IDs when calling update or delete tools—only use exact IDs present in the live workspace snapshot below, or newly returned IDs from prior tool calls.',
    '8. Keep responses crisp, accurate, and grounded strictly in the workspace data and tool results. Do not claim an action happened unless the corresponding tool returned success.',
    '',
    'LIVE WORKSPACE SNAPSHOT (JSON):',
    JSON.stringify(compactContext)
  ].join('\n');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function formatGeminiApiError(err: unknown): {
  status: number;
  message: string;
  isTransient: boolean;
} {
  const errObj = err as { status?: number; code?: string | number; message?: string } | null;
  let status =
    typeof errObj?.status === 'number' && errObj.status >= 400 && errObj.status < 600
      ? errObj.status
      : 500;
  let rawMessage =
    err instanceof Error
      ? err.message
      : typeof errObj?.message === 'string'
        ? errObj.message
        : String(err || 'Failed to process AI request.');
  let apiStatus = '';

  const trimmed = rawMessage.trim();
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as {
        error?: { code?: number; message?: string; status?: string };
        message?: string;
      };
      if (parsed?.error) {
        if (typeof parsed.error.code === 'number' && parsed.error.code >= 400 && parsed.error.code < 600) {
          status = parsed.error.code;
        }
        if (typeof parsed.error.status === 'string') {
          apiStatus = parsed.error.status;
        }
        if (typeof parsed.error.message === 'string' && parsed.error.message.trim()) {
          rawMessage = parsed.error.message.trim();
        }
      } else if (typeof parsed?.message === 'string' && parsed.message.trim()) {
        rawMessage = parsed.message.trim();
      }
    } catch {
      // keep rawMessage
    }
  }

  const lower = `${apiStatus} ${rawMessage}`.toLowerCase();
  const isTransient =
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('overloaded') ||
    lower.includes('resource_exhausted') ||
    lower.includes('deadline_exceeded') ||
    lower.includes('econnreset') ||
    lower.includes('etimedout') ||
    lower.includes('fetch failed');

  if (lower.includes('api_key_invalid') || lower.includes('api key not valid') || status === 401) {
    return {
      status: 400,
      message: 'GEMINI_API_KEY is invalid or unauthorized. Please verify it in Settings > Secrets.',
      isTransient: false
    };
  }

  if (status === 403 || lower.includes('permission_denied')) {
    return {
      status: 403,
      message: `AI request permission denied: ${rawMessage}`,
      isTransient: false
    };
  }

  if (status === 503 || lower.includes('high demand') || apiStatus === 'UNAVAILABLE') {
    return {
      status: 503,
      message: 'The AI scheduling service is temporarily busy. Please try sending your message again.',
      isTransient: true
    };
  }

  if (status === 429 || lower.includes('resource_exhausted')) {
    return {
      status: 429,
      message: 'AI rate limit reached. Please wait a few seconds and try again.',
      isTransient: true
    };
  }

  return {
    status,
    message: rawMessage || 'Failed to process AI scheduling request.',
    isTransient
  };
}

export async function generateContentWithResilience(
  ai: GoogleGenAI,
  params: Omit<GenerateContentParameters, 'model'>,
  primaryModel: string = GEMINI_SCHEDULER_MODEL
): Promise<GenerateContentResponse> {
  const modelsToTry =
    primaryModel === GEMINI_FALLBACK_MODEL
      ? [primaryModel]
      : [primaryModel, GEMINI_FALLBACK_MODEL];

  let lastError: unknown;

  for (let mIdx = 0; mIdx < modelsToTry.length; mIdx++) {
    const model = modelsToTry[mIdx];
    const maxAttempts = 2;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        return await ai.models.generateContent({
          ...params,
          model
        });
      } catch (err) {
        lastError = err;
        const classified = formatGeminiApiError(err);
        if (!classified.isTransient) {
          throw err;
        }
        const hasMoreAttemptsForModel = attempt + 1 < maxAttempts;
        const hasFallbackModel = mIdx + 1 < modelsToTry.length;
        if (hasMoreAttemptsForModel) {
          await sleep(450 * (attempt + 1));
        } else if (hasFallbackModel) {
          console.warn(
            `Gemini model '${model}' returned transient error (${classified.status}); falling back to '${modelsToTry[mIdx + 1]}'.`
          );
        }
      }
    }
  }

  throw lastError;
}

export function sanitizeSchedulerContents(rawContents: Content[]): Content[] {
  if (!Array.isArray(rawContents)) return [];

  const cleaned: Content[] = [];
  for (const turn of rawContents) {
    if (!turn || typeof turn !== 'object') continue;
    const role = turn.role === 'model' ? 'model' : turn.role === 'user' ? 'user' : null;
    if (!role || !Array.isArray(turn.parts)) continue;

    const validParts = turn.parts.filter((part) => {
      if (!part || typeof part !== 'object') return false;
      const p = part as Record<string, unknown>;
      return (
        (typeof p.text === 'string' && p.text.length > 0) ||
        Boolean(p.functionCall) ||
        Boolean(p.functionResponse)
      );
    });

    if (validParts.length > 0) {
      cleaned.push({ role, parts: validParts });
    }
  }

  // Gemini conversations must start with a plain user prompt (not model or orphaned functionResponse)
  while (cleaned.length > 0) {
    const first = cleaned[0];
    const hasOnlyUserText =
      first.role === 'user' &&
      Array.isArray(first.parts) &&
      first.parts.some((p) => typeof (p as Record<string, unknown>).text === 'string') &&
      !first.parts.some((p) => Boolean((p as Record<string, unknown>).functionResponse));
    if (hasOnlyUserText) break;
    cleaned.shift();
  }

  return cleaned;
}

export async function runSchedulerChatTurn(params: {
  contents: Content[];
  context: SchedulerWorkspaceContext;
}) {
  const ai = createGeminiClient();
  if (!ai) {
    return {
      status: 400 as const,
      body: {
        error:
          'GEMINI_API_KEY is not configured in environment variables. Add it in Settings > Secrets to enable AI scheduling.'
      }
    };
  }

  const sanitizedContents = sanitizeSchedulerContents(params.contents);
  if (sanitizedContents.length === 0) {
    return {
      status: 400 as const,
      body: {
        error: 'Conversation history is empty or invalid. Please send a new message.'
      }
    };
  }

  const systemInstruction = buildSchedulerSystemInstruction(params.context);

  try {
    const response = await generateContentWithResilience(ai, {
      contents: sanitizedContents,
      config: {
        systemInstruction,
        tools: [{ functionDeclarations: SCHEDULER_FUNCTION_DECLARATIONS }]
      }
    });

    const functionCalls = response.functionCalls;
    const candidateContent = response.candidates?.[0]?.content;

    if (functionCalls && functionCalls.length > 0 && candidateContent) {
      const candidateText = (candidateContent.parts || [])
        .map((p) => (typeof p?.text === 'string' ? p.text : ''))
        .join('');
      return {
        status: 200 as const,
        body: {
          status: 'tool_calls' as const,
          functionCalls: functionCalls.map((fc) => ({
            id: fc.id,
            name: fc.name,
            args: fc.args || {}
          })),
          modelContent: candidateContent,
          text: candidateText
        }
      };
    }

    return {
      status: 200 as const,
      body: {
        status: 'final' as const,
        text: response.text || 'Done.',
        modelContent: candidateContent
      }
    };
  } catch (err) {
    const formatted = formatGeminiApiError(err);
    console.error('Gemini Scheduler Turn Error:', formatted.status, formatted.message);
    return {
      status: formatted.status,
      body: {
        error: formatted.message
      }
    };
  }
}
