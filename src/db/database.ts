import crypto from 'crypto';
import fs from 'fs';
import Database from 'better-sqlite3';
import path from 'path';
import { CalendarEvent, CustomTag, PromptItem, TaskItem, TodoItem, TodoSubtaskItem, SyncDataPayload, BirthdayItem, ContactItem, SubscriptionItem, ProjectItem, WorkChunkItem, ProjectSubtaskItem, ProjectTaskItem, MonthlyGoalItem, RatingScaleItem, GoalDefinitionItem, ArchivedItem, ArchiveEntityType, MaintenanceConfig, MobileClientPlatform, TimerItem } from '../types/index.js';

const configuredDbPath = process.env.SQLITE_DB_PATH?.trim();
const dbPath = configuredDbPath
  ? path.resolve(configuredDbPath)
  : path.resolve(process.cwd(), 'chronos_app.sqlite');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
const db = new Database(dbPath);

// Enable WAL mode for performance
db.pragma('journal_mode = WAL');

export const DEFAULT_TAGS: CustomTag[] = [
  { id: 'tag-personal', name: 'Personal', color: '#10B981', soundType: 'soft_bell', notificationLeadMinutes: 15, priority: 'medium' },
  { id: 'tag-birthday', name: 'Birthday 🎂', color: '#EC4899', soundType: 'celestial_harp', notificationLeadMinutes: 0, priority: 'high' },
  { id: 'tag-1', name: 'Urgent Meeting', color: '#EF4444', soundType: 'metallic_ding', notificationLeadMinutes: 15, priority: 'urgent' },
  { id: 'tag-2', name: 'Deep Work', color: '#3B82F6', soundType: 'soft_bell', notificationLeadMinutes: 5, priority: 'high' },
  { id: 'tag-3', name: 'Personal & Health', color: '#06B6D4', soundType: 'crystal_pulse', notificationLeadMinutes: 30, priority: 'medium' },
  { id: 'tag-4', name: 'Client Call', color: '#F59E0B', soundType: 'executive_alert', notificationLeadMinutes: 10, priority: 'high' },
  { id: 'tag-5', name: 'Quick Task', color: '#8B5CF6', soundType: 'subtle_click', notificationLeadMinutes: 0, priority: 'low' },
];

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS tags (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      color TEXT NOT NULL,
      sound_type TEXT NOT NULL,
      notification_lead_minutes INTEGER NOT NULL,
      priority TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      timezone TEXT NOT NULL,
      is_all_day INTEGER NOT NULL DEFAULT 0,
      recurrence TEXT NOT NULL DEFAULT 'none',
      recur_until TEXT,
      status TEXT NOT NULL DEFAULT 'scheduled',
      location TEXT,
      kanban_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS event_tags (
      event_id TEXT NOT NULL,
      tag_id TEXT NOT NULL,
      PRIMARY KEY (event_id, tag_id),
      FOREIGN KEY (event_id) REFERENCES events (id) ON DELETE CASCADE,
      FOREIGN KEY (tag_id) REFERENCES tags (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS prompts (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      system_prompt TEXT NOT NULL,
      user_test TEXT NOT NULL,
      category TEXT NOT NULL,
      tags TEXT NOT NULL, -- JSON array
      usage_count INTEGER NOT NULL DEFAULT 0,
      favorite INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      due_date TEXT,
      status TEXT NOT NULL DEFAULT 'todo',
      tag_id TEXT,
      priority TEXT NOT NULL DEFAULT 'medium',
      notes TEXT,
      recurrence TEXT DEFAULT 'none',
      completed_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS todos (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      details TEXT,
      todo_type TEXT NOT NULL DEFAULT 'quick',
      completed INTEGER NOT NULL DEFAULT 0,
      priority TEXT NOT NULL DEFAULT 'medium',
      due_date TEXT,
      due_time TEXT,
      pinned INTEGER NOT NULL DEFAULT 0,
      tags TEXT NOT NULL DEFAULT '[]',
      subtasks TEXT NOT NULL DEFAULT '[]',
      completed_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS outlook_messages (
      id TEXT PRIMARY KEY,
      subject TEXT NOT NULL,
      sender_name TEXT NOT NULL,
      sender_email TEXT NOT NULL,
      preview TEXT NOT NULL,
      received_date_time TEXT NOT NULL,
      importance TEXT NOT NULL DEFAULT 'normal',
      is_read INTEGER NOT NULL DEFAULT 0,
      has_attachments INTEGER NOT NULL DEFAULT 0,
      web_link TEXT,
      category TEXT DEFAULT 'general'
    );

    CREATE TABLE IF NOT EXISTS outlook_settings (
      id TEXT PRIMARY KEY DEFAULT 'config',
      is_connected INTEGER NOT NULL DEFAULT 0,
      account_email TEXT,
      account_name TEXT,
      poll_interval_seconds INTEGER NOT NULL DEFAULT 60,
      sound_alert INTEGER NOT NULL DEFAULT 1,
      sound_type TEXT NOT NULL DEFAULT 'executive_alert',
      filter_urgent_only INTEGER NOT NULL DEFAULT 0,
      auto_extract_events INTEGER NOT NULL DEFAULT 1,
      last_checked TEXT
    );

    CREATE TABLE IF NOT EXISTS notes (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'sticky', -- 'sticky' or 'document'
      color TEXT NOT NULL DEFAULT 'yellow',
      pinned INTEGER NOT NULL DEFAULT 0,
      tags TEXT NOT NULL DEFAULT '[]', -- JSON array
      archived INTEGER NOT NULL DEFAULT 0,
      pos_x INTEGER DEFAULT 0,
      pos_y INTEGER DEFAULT 0,
      width INTEGER DEFAULT 260,
      height INTEGER DEFAULT 260,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS birthdays (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      birth_date TEXT NOT NULL,
      birth_year INTEGER,
      relationship TEXT NOT NULL DEFAULT 'friend',
      notes TEXT,
      lead_days INTEGER NOT NULL DEFAULT 1,
      sound_alert INTEGER NOT NULL DEFAULT 1,
      sound_type TEXT DEFAULT 'celestial_harp',
      calendar_event_id TEXT,
      contact_id TEXT,
      wished_year INTEGER,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS contacts (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT,
      phone TEXT,
      company TEXT,
      role TEXT,
      category TEXT NOT NULL DEFAULT 'other',
      birthday TEXT,
      birth_year INTEGER,
      address TEXT,
      notes TEXT,
      avatar_color TEXT,
      tags TEXT NOT NULL DEFAULT '[]',
      favorite INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS event_contacts (
      event_id TEXT NOT NULL,
      contact_id TEXT NOT NULL,
      PRIMARY KEY (event_id, contact_id)
    );

    CREATE TABLE IF NOT EXISTS note_contacts (
      note_id TEXT NOT NULL,
      contact_id TEXT NOT NULL,
      PRIMARY KEY (note_id, contact_id)
    );

    CREATE TABLE IF NOT EXISTS subscriptions (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      vendor TEXT,
      cost REAL NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'USD',
      billing_cycle TEXT NOT NULL DEFAULT 'monthly',
      next_billing_date TEXT NOT NULL,
      start_date TEXT,
      status TEXT NOT NULL DEFAULT 'active',
      category TEXT NOT NULL DEFAULT 'software',
      auto_renew INTEGER NOT NULL DEFAULT 1,
      cancel_before_renewal INTEGER NOT NULL DEFAULT 0,
      attention_date TEXT,
      attention_note TEXT,
      reminder_days INTEGER NOT NULL DEFAULT 3,
      payment_method TEXT,
      url TEXT,
      notes TEXT,
      color TEXT,
      calendar_event_id TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      objectives TEXT DEFAULT '[]',
      color TEXT NOT NULL DEFAULT '#6366F1',
      status TEXT NOT NULL DEFAULT 'active',
      priority TEXT NOT NULL DEFAULT 'medium',
      is_freeform INTEGER NOT NULL DEFAULT 0,
      has_deadline INTEGER NOT NULL DEFAULT 1,
      start_date TEXT NOT NULL,
      initial_due_date TEXT,
      initial_due_time TEXT,
      due_date TEXT NOT NULL,
      due_time TEXT,
      reminder_days INTEGER NOT NULL DEFAULT 2,
      near_deadline_minutes INTEGER,
      sound_alert INTEGER NOT NULL DEFAULT 1,
      sound_type TEXT NOT NULL DEFAULT 'executive_alert',
      actual_start_at TEXT,
      elapsed_seconds INTEGER NOT NULL DEFAULT 0,
      timer_started_at_ms INTEGER,
      archived INTEGER NOT NULL DEFAULT 0,
      archived_at TEXT,
      completed_at TEXT,
      reopened_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS work_chunks (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      status TEXT NOT NULL DEFAULT 'todo',
      priority TEXT NOT NULL DEFAULT 'medium',
      start_date TEXT NOT NULL,
      target_end_date TEXT NOT NULL,
      dependencies TEXT NOT NULL DEFAULT '[]',
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS project_tasks (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      work_chunk_id TEXT,
      title TEXT NOT NULL,
      description TEXT,
      phase TEXT NOT NULL DEFAULT 'General',
      status TEXT NOT NULL DEFAULT 'todo',
      priority TEXT NOT NULL DEFAULT 'medium',
      scheduled_date TEXT NOT NULL,
      scheduled_time TEXT NOT NULL DEFAULT '09:00',
      due_date TEXT,
      due_time TEXT,
      time_limit_minutes INTEGER NOT NULL DEFAULT 30,
      elapsed_seconds INTEGER NOT NULL DEFAULT 0,
      timer_started_at_ms INTEGER,
      time_limit_alerted INTEGER NOT NULL DEFAULT 0,
      reminder_minutes_before INTEGER NOT NULL DEFAULT 15,
      order_index INTEGER NOT NULL DEFAULT 0,
      subtasks TEXT NOT NULL DEFAULT '[]',
      actual_start_at TEXT,
      completed_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS allowed_users (
      email TEXT PRIMARY KEY,
      enabled INTEGER NOT NULL DEFAULT 1,
      role TEXT NOT NULL DEFAULT 'user',
      notes TEXT,
      added_by TEXT,
      firebase_uid TEXT,
      last_seen_at TEXT,
      created_at TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS mobile_clients (
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      platform TEXT NOT NULL DEFAULT 'flutter',
      bundle_id TEXT,
      user_email TEXT NOT NULL,
      firebase_uid TEXT,
      key_prefix TEXT NOT NULL,
      key_hash TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      notes TEXT,
      created_by TEXT NOT NULL,
      last_used_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS super_admin_auth (
      id TEXT PRIMARY KEY DEFAULT 'super_admin',
      username TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      password_salt TEXT NOT NULL,
      initialized INTEGER NOT NULL DEFAULT 1,
      password_changed_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS system_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS monthly_goals (
      id TEXT PRIMARY KEY,
      year INTEGER NOT NULL,
      month INTEGER NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      rich_description TEXT,
      source_goal_id TEXT,
      category TEXT NOT NULL DEFAULT 'personal',
      priority TEXT NOT NULL DEFAULT 'medium',
      status TEXT NOT NULL DEFAULT 'not_started',
      progress INTEGER NOT NULL DEFAULT 0,
      target_value REAL,
      current_value REAL,
      unit TEXT,
      milestones TEXT DEFAULT '[]',
      color TEXT DEFAULT '#6366F1',
      company TEXT,
      series_id TEXT,
      span_label TEXT,
      rating_scale_id TEXT,
      rating_scale_name TEXT,
      rating_mode TEXT,
      rating_max INTEGER,
      rating_levels TEXT,
      rating_value REAL,
      rating_label TEXT,
      completed_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS rating_scales (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      mode TEXT NOT NULL DEFAULT 'stars',
      max_value INTEGER NOT NULL DEFAULT 5,
      levels TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS goal_definitions (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      rich_content TEXT NOT NULL DEFAULT '',
      company TEXT,
      category TEXT NOT NULL DEFAULT 'personal',
      priority TEXT NOT NULL DEFAULT 'medium',
      rating_scale_id TEXT,
      rating_scale_name TEXT,
      rating_mode TEXT,
      rating_max INTEGER,
      rating_levels TEXT,
      rating_value REAL,
      rating_label TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS archived_items (
      id TEXT PRIMARY KEY,
      entity_type TEXT NOT NULL,
      original_id TEXT NOT NULL,
      title TEXT NOT NULL,
      summary TEXT,
      archived_at TEXT NOT NULL,
      item_data TEXT NOT NULL,
      related_tasks TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS timers (
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      duration_seconds INTEGER NOT NULL DEFAULT 0,
      remaining_seconds INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'idle',
      end_time_ms INTEGER,
      sound_type TEXT NOT NULL DEFAULT 'soft_bell',
      repeat_alarm INTEGER NOT NULL DEFAULT 0,
      completed_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS mobile_sync_deletions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      collection_name TEXT NOT NULL,
      item_id TEXT NOT NULL,
      deleted_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_mobile_sync_deletions_deleted_at
      ON mobile_sync_deletions (deleted_at);
  `);

  // Migration: Ensure extended columns exist on monthly_goals table
  try {
    const mgCols = db.prepare('PRAGMA table_info(monthly_goals)').all() as Array<{ name: string }>;
    const neededCols: Array<[string, string]> = [
      ['company', 'TEXT'],
      ['series_id', 'TEXT'],
      ['span_label', 'TEXT'],
      ['source_goal_id', 'TEXT'],
      ['rich_description', 'TEXT'],
      ['rating_scale_id', 'TEXT'],
      ['rating_scale_name', 'TEXT'],
      ['rating_mode', 'TEXT'],
      ['rating_max', 'INTEGER'],
      ['rating_levels', 'TEXT'],
      ['rating_value', 'REAL'],
      ['rating_label', 'TEXT']
    ];
    for (const [colName, colType] of neededCols) {
      if (!mgCols.some(c => c.name === colName)) {
        db.prepare(`ALTER TABLE monthly_goals ADD COLUMN ${colName} ${colType}`).run();
      }
    }
  } catch (migErr) {
    console.warn('monthly_goals migration note:', migErr);
  }

  // Migration: Ensure project_tasks allows NULL due_date (for real-time open-ended tasks) and has actual_start_at
  try {
    const ptCols = db.prepare('PRAGMA table_info(project_tasks)').all() as any[];
    const dueCol = ptCols.find(c => c.name === 'due_date');
    const hasActualStart = ptCols.some(c => c.name === 'actual_start_at');
    const hasWorkChunkId = ptCols.some(c => c.name === 'work_chunk_id');
    const hasSubtasks = ptCols.some(c => c.name === 'subtasks');
    if ((dueCol && dueCol.notnull === 1) || !hasActualStart) {
      db.exec(`
        PRAGMA foreign_keys = OFF;
        CREATE TABLE project_tasks_migrated (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL,
          title TEXT NOT NULL,
          description TEXT,
          phase TEXT NOT NULL DEFAULT 'General',
          status TEXT NOT NULL DEFAULT 'todo',
          priority TEXT NOT NULL DEFAULT 'medium',
          scheduled_date TEXT NOT NULL,
          scheduled_time TEXT NOT NULL DEFAULT '09:00',
          due_date TEXT,
          due_time TEXT,
          time_limit_minutes INTEGER NOT NULL DEFAULT 30,
          elapsed_seconds INTEGER NOT NULL DEFAULT 0,
          timer_started_at_ms INTEGER,
          time_limit_alerted INTEGER NOT NULL DEFAULT 0,
          reminder_minutes_before INTEGER NOT NULL DEFAULT 15,
          order_index INTEGER NOT NULL DEFAULT 0,
          actual_start_at TEXT,
          completed_at TEXT,
          work_chunk_id TEXT,
          subtasks TEXT NOT NULL DEFAULT '[]',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE
        );
        INSERT INTO project_tasks_migrated (
          id, project_id, title, description, phase, status, priority,
          scheduled_date, scheduled_time, due_date, due_time,
          time_limit_minutes, elapsed_seconds, timer_started_at_ms, time_limit_alerted,
          reminder_minutes_before, order_index, actual_start_at, completed_at,
          work_chunk_id, subtasks, created_at, updated_at
        )
        SELECT
          id, project_id, title, description, phase, status, priority,
          scheduled_date, scheduled_time, due_date, due_time,
          time_limit_minutes, elapsed_seconds, timer_started_at_ms, time_limit_alerted,
          reminder_minutes_before, order_index, ${hasActualStart ? 'actual_start_at' : 'NULL'}, completed_at,
          ${hasWorkChunkId ? 'work_chunk_id' : 'NULL'}, ${hasSubtasks ? "COALESCE(subtasks, '[]')" : "'[]'"}, created_at, updated_at
        FROM project_tasks;
        DROP TABLE project_tasks;
        ALTER TABLE project_tasks_migrated RENAME TO project_tasks;
        PRAGMA foreign_keys = ON;
      `);
    }
  } catch (migErr) {
    console.warn('project_tasks migration note:', migErr);
  }

  // Migration: Ensure contact_id column exists on birthdays table
  try {
    db.prepare('ALTER TABLE birthdays ADD COLUMN contact_id TEXT').run();
  } catch {}

  // Migration: Ensure cancel_before_renewal column exists on subscriptions table
  try {
    db.prepare('ALTER TABLE subscriptions ADD COLUMN cancel_before_renewal INTEGER NOT NULL DEFAULT 0').run();
  } catch {}

  // Migration: Ensure attention_date and attention_note columns exist on subscriptions table
  try {
    db.prepare('ALTER TABLE subscriptions ADD COLUMN attention_date TEXT').run();
  } catch {}
  try {
    db.prepare('ALTER TABLE subscriptions ADD COLUMN attention_note TEXT').run();
  } catch {}

  // Migration: Ensure notes, added_by, created_at, firebase_uid, last_seen_at columns exist on allowed_users table
  try {
    db.prepare('ALTER TABLE allowed_users ADD COLUMN notes TEXT').run();
  } catch {}
  try {
    db.prepare('ALTER TABLE allowed_users ADD COLUMN added_by TEXT').run();
  } catch {}
  try {
    db.prepare('ALTER TABLE allowed_users ADD COLUMN created_at TEXT').run();
  } catch {}
  try {
    db.prepare('ALTER TABLE allowed_users ADD COLUMN firebase_uid TEXT').run();
  } catch {}
  try {
    db.prepare('ALTER TABLE allowed_users ADD COLUMN last_seen_at TEXT').run();
  } catch {}

  // Migration: Ensure objectives, archived, archived_at exist on projects table
  try {
    db.prepare("ALTER TABLE projects ADD COLUMN objectives TEXT DEFAULT '[]'").run();
  } catch {}
  try {
    db.prepare('ALTER TABLE projects ADD COLUMN archived INTEGER NOT NULL DEFAULT 0').run();
  } catch {}
  try {
    db.prepare('ALTER TABLE projects ADD COLUMN archived_at TEXT').run();
  } catch {}
  try {
    db.prepare('ALTER TABLE projects ADD COLUMN completed_at TEXT').run();
  } catch {}
  try {
    db.prepare('ALTER TABLE projects ADD COLUMN initial_due_date TEXT').run();
  } catch {}
  try {
    db.prepare('ALTER TABLE projects ADD COLUMN initial_due_time TEXT').run();
  } catch {}
  try {
    db.prepare('ALTER TABLE projects ADD COLUMN reopened_at TEXT').run();
  } catch {}
  try {
    db.prepare('ALTER TABLE projects ADD COLUMN is_freeform INTEGER NOT NULL DEFAULT 0').run();
  } catch {}
  try {
    db.prepare('ALTER TABLE projects ADD COLUMN has_deadline INTEGER NOT NULL DEFAULT 1').run();
  } catch {}
  try {
    db.prepare('ALTER TABLE projects ADD COLUMN near_deadline_minutes INTEGER').run();
  } catch {}
  try {
    db.prepare('ALTER TABLE projects ADD COLUMN actual_start_at TEXT').run();
  } catch {}
  try {
    db.prepare('ALTER TABLE projects ADD COLUMN elapsed_seconds INTEGER NOT NULL DEFAULT 0').run();
  } catch {}
  try {
    db.prepare('ALTER TABLE projects ADD COLUMN timer_started_at_ms INTEGER').run();
  } catch {}

  // Migration: Ensure work_chunk_id and subtasks exist on project_tasks table
  try {
    db.prepare('ALTER TABLE project_tasks ADD COLUMN work_chunk_id TEXT').run();
  } catch {}
  try {
    db.prepare("ALTER TABLE project_tasks ADD COLUMN subtasks TEXT NOT NULL DEFAULT '[]'").run();
  } catch {}

  // Migration: Ensure related_chunks exists on archived_items table
  try {
    db.prepare('ALTER TABLE archived_items ADD COLUMN related_chunks TEXT').run();
  } catch {}

  // Seed default tags if empty
  const tagCount = db.prepare('SELECT count(*) as count FROM tags').get() as { count: number };
  if (tagCount.count === 0) {
    const insertTag = db.prepare(`
      INSERT INTO tags (id, name, color, sound_type, notification_lead_minutes, priority)
      VALUES (@id, @name, @color, @soundType, @notificationLeadMinutes, @priority)
    `);

    for (const tag of DEFAULT_TAGS) {
      insertTag.run(tag);
    }
  }

  // Ensure default 'Personal' and 'Birthday' tags exist in all existing and future databases
  const personalTagCheck = db.prepare("SELECT count(*) as count FROM tags WHERE lower(name) = 'personal'").get() as { count: number };
  if (personalTagCheck.count === 0) {
    db.prepare(`
      INSERT OR IGNORE INTO tags (id, name, color, sound_type, notification_lead_minutes, priority)
      VALUES ('tag-personal', 'Personal', '#10B981', 'soft_bell', 15, 'medium')
    `).run();
  }

  const birthdayTagCheck = db.prepare("SELECT count(*) as count FROM tags WHERE id = 'tag-birthday' OR lower(name) LIKE '%birthday%'").get() as { count: number };
  if (birthdayTagCheck.count === 0) {
    db.prepare(`
      INSERT OR IGNORE INTO tags (id, name, color, sound_type, notification_lead_minutes, priority)
      VALUES ('tag-birthday', 'Birthday 🎂', '#EC4899', 'celestial_harp', 0, 'high')
    `).run();
  }

  // Seed sample events if empty
  const eventCount = db.prepare('SELECT count(*) as count FROM events').get() as { count: number };
  if (eventCount.count === 0) {
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];

    const seedEvents: Array<CalendarEvent & { tagIds: string[] }> = [
      {
        id: 'evt-1',
        title: 'Quarterly Product Strategy Review',
        description: '## Agenda\n- Q3 Performance Metrics\n- Roadmap Alignment\n- Resource Allocation\n\n- [ ] Review slide deck\n- [ ] Prepare Q4 budget proposal',
        startTime: `${todayStr}T10:00:00.000Z`,
        endTime: `${todayStr}T11:30:00.000Z`,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        isAllDay: false,
        recurrence: 'weekly',
        status: 'in_progress',
        location: 'Google Meet / Room 4A',
        kanbanOrder: 1,
        tagIds: ['tag-1', 'tag-4'],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        id: 'evt-2',
        title: 'Architecture & System Design Deep Dive',
        description: 'Focus block for refactoring local-first SQLite sync protocol and offline conflict handling.',
        startTime: `${todayStr}T14:00:00.000Z`,
        endTime: `${todayStr}T16:00:00.000Z`,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        isAllDay: false,
        recurrence: 'none',
        status: 'scheduled',
        location: 'Focus Station',
        kanbanOrder: 2,
        tagIds: ['tag-2'],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        id: 'evt-3',
        title: 'Daily Mindfulness & Health Catch-up',
        description: 'Stretch, hydrate, and outline top 3 focus priorities for tomorrow.',
        startTime: `${todayStr}T17:30:00.000Z`,
        endTime: `${todayStr}T18:00:00.000Z`,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        isAllDay: false,
        recurrence: 'daily',
        status: 'todo',
        location: 'Home Workspace',
        kanbanOrder: 3,
        tagIds: ['tag-3'],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }
    ];

    saveEventBatch(seedEvents);
  }

  // Seed sample prompts if empty
  const promptCount = db.prepare('SELECT count(*) as count FROM prompts').get() as { count: number };
  if (promptCount.count === 0) {
    const seedPrompts: PromptItem[] = [
      {
        id: 'prm-1',
        title: 'Calendar Event & Agenda Synthesizer',
        systemPrompt: 'You are an executive calendar assistant. Summarize raw event notes into clear action items, decision logs, and follow-up reminders with bullet points and realistic time estimates.',
        userTest: 'Event: Product Strategy sync on Thursday 2pm.\nNotes: Discussed launch timeline delay by 2 days due to QA regression testing. Marketing requested revised copy for landing page. Assigned Alex to complete end-to-end load testing by Friday noon.',
        category: 'Productivity',
        tags: ['Calendar', 'Executive', 'Summary'],
        usageCount: 14,
        favorite: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        id: 'prm-2',
        title: 'Kanban Task Breakdown & Estimation',
        systemPrompt: 'You are an agile project lead. Deconstruct the user feature request into 3 to 5 discrete Kanban user stories with acceptance criteria, priority level, and estimated hours.',
        userTest: 'Feature Request: Implement local-first peer-to-peer encrypted data sync for calendar events without relying on a central web server.',
        category: 'Engineering',
        tags: ['Kanban', 'Agile', 'Engineering'],
        usageCount: 22,
        favorite: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        id: 'prm-3',
        title: 'Cross-Timezone Meeting Coordinator',
        systemPrompt: 'You are a global Operations Manager. Given participant cities/timezones and proposed time windows, output 3 optimal meeting slots with converted times in all relevant timezones.',
        userTest: 'Participants: Tokyo (JST), London (GMT), San Francisco (PST).\nProposed Window: Next Tuesday during standard working overlaps.',
        category: 'Scheduling',
        tags: ['Timezone', 'Meetings', 'Global'],
        usageCount: 9,
        favorite: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }
    ];

    const insertPrompt = db.prepare(`
      INSERT INTO prompts (id, title, system_prompt, user_test, category, tags, usage_count, favorite, created_at, updated_at)
      VALUES (@id, @title, @systemPrompt, @userTest, @category, @tagsJson, @usageCount, @favoriteInt, @createdAt, @updatedAt)
    `);

    for (const p of seedPrompts) {
      insertPrompt.run({
        ...p,
        tagsJson: JSON.stringify(p.tags),
        favoriteInt: p.favorite ? 1 : 0
      });
    }
  }

  // Seed sample tasks if empty
  const taskCount = db.prepare('SELECT count(*) as count FROM tasks').get() as { count: number };
  if (taskCount.count === 0) {
    const seedTasks: TaskItem[] = [
      {
        id: 'tsk-1',
        title: 'Setup automated Google Drive encrypted backup schedule',
        dueDate: new Date(Date.now() + 86400000).toISOString(),
        status: 'todo',
        tagId: 'tag-2',
        priority: 'high',
        notes: 'Test sync restore on second device using local encryption passphrase.',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'tsk-2',
        title: 'Test tag audio notifications with custom bell chime',
        dueDate: new Date().toISOString(),
        status: 'in_progress',
        tagId: 'tag-1',
        priority: 'urgent',
        notes: 'Verify browser audio context resumes on user click.',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'tsk-3',
        title: 'Review prompt library for executive weekly status report',
        dueDate: new Date(Date.now() + 172800000).toISOString(),
        status: 'scheduled',
        tagId: 'tag-5',
        priority: 'low',
        notes: 'Add prompt template for auto-generating weekly highlights.',
        createdAt: new Date().toISOString(),
      }
    ];

    const insertTask = db.prepare(`
      INSERT INTO tasks (id, title, due_date, status, tag_id, priority, notes, recurrence, completed_at, created_at)
      VALUES (@id, @title, @dueDate, @status, @tagId, @priority, @notes, @recurrence, @completedAt, @createdAt)
    `);

    for (const t of seedTasks) {
      insertTask.run({
        ...t,
        dueDate: t.dueDate || null,
        tagId: t.tagId || null,
        notes: t.notes || null,
        recurrence: t.recurrence || 'none',
        completedAt: t.completedAt || null,
      });
    }
  }

  // Seed sample birthdays if empty
  const bdayCount = db.prepare('SELECT count(*) as count FROM birthdays').get() as { count: number };
  if (bdayCount.count === 0) {
    const sampleBirthdays: BirthdayItem[] = [
      {
        id: 'bday-1',
        name: 'Sophia Vance',
        birthDate: '1997-11-04',
        birthYear: 1997,
        relationship: 'friend',
        contactId: 'cont-1',
        notes: 'Loves lavender matcha latte and design books',
        leadDays: 0,
        soundAlert: true,
        soundType: 'celestial_harp',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      },
      {
        id: 'bday-2',
        name: 'Marcus Chen',
        birthDate: '1992-11-07',
        birthYear: 1992,
        relationship: 'colleague',
        contactId: 'cont-2',
        notes: 'Mechanical keyboard enthusiast and specialty coffee lover',
        leadDays: 1,
        soundAlert: true,
        soundType: 'soft_bell',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      },
      {
        id: 'bday-3',
        name: 'Mom',
        birthDate: '1968-11-18',
        birthYear: 1968,
        relationship: 'family',
        contactId: 'cont-4',
        notes: 'Call in the morning! Favorite flowers: Peonies',
        leadDays: 3,
        soundAlert: true,
        soundType: 'marimba',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }
    ];

    for (const b of sampleBirthdays) {
      saveBirthday(b);
    }
  }

  // Seed sample contacts if empty
  const contactCount = db.prepare('SELECT count(*) as count FROM contacts').get() as { count: number };
  if (contactCount.count === 0) {
    const seedContacts: ContactItem[] = [
      {
        id: 'cont-1',
        name: 'Sophia Vance',
        email: 'sophia.vance@designstudio.io',
        phone: '+1 (415) 890-2341',
        company: 'Vance Design Studio',
        role: 'Lead Product Designer',
        category: 'friend',
        birthday: '1997-11-04',
        birthYear: 1997,
        address: '742 Montgomery St, San Francisco, CA',
        notes: 'Design review partner. Loves Figma plugins, typography, and lavender matcha.',
        avatarColor: '#EC4899',
        tags: ['Design', 'VIP', 'Creative'],
        favorite: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        id: 'cont-2',
        name: 'Marcus Chen',
        email: 'marcus.chen@techcorp.dev',
        phone: '+1 (650) 412-9856',
        company: 'TechCorp Engineering',
        role: 'Staff Systems Architect',
        category: 'colleague',
        birthday: '1992-11-07',
        birthYear: 1992,
        address: '500 Howard St, Suite 400, San Francisco, CA',
        notes: 'Co-lead on distributed sync engine. Prefers asynchronous code reviews.',
        avatarColor: '#3B82F6',
        tags: ['Architecture', 'Engineering', 'Sync'],
        favorite: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        id: 'cont-3',
        name: 'Sarah Connor',
        email: 'sarah.connor@cyberdyne-sec.com',
        phone: '+1 (310) 555-0199',
        company: 'Cyberdyne Security',
        role: 'Director of Infosec & Compliance',
        category: 'client',
        address: '100 Wilshire Blvd, Santa Monica, CA',
        notes: 'Enterprise account lead for cybersecurity compliance and audit logs.',
        avatarColor: '#10B981',
        tags: ['Security', 'Enterprise', 'Client'],
        favorite: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        id: 'cont-4',
        name: 'Mom',
        email: 'mom.family@gmail.com',
        phone: '+1 (408) 555-8833',
        company: 'Family',
        role: 'Chief Supporter',
        category: 'family',
        birthday: '1968-11-18',
        birthYear: 1968,
        address: 'San Jose, CA',
        notes: 'Always call on Sunday mornings and on her birthday. Favorite flowers: Peonies.',
        avatarColor: '#F59E0B',
        tags: ['Family', 'VIP'],
        favorite: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }
    ];

    for (const c of seedContacts) {
      saveContact(c, false);
    }

    // Connect seed contacts to events and notes
    try {
      db.prepare('INSERT OR IGNORE INTO event_contacts (event_id, contact_id) VALUES (?, ?)').run('evt-1', 'cont-2');
      db.prepare('INSERT OR IGNORE INTO event_contacts (event_id, contact_id) VALUES (?, ?)').run('evt-1', 'cont-3');
      db.prepare('INSERT OR IGNORE INTO event_contacts (event_id, contact_id) VALUES (?, ?)').run('evt-2', 'cont-2');
      db.prepare('INSERT OR IGNORE INTO note_contacts (note_id, contact_id) VALUES (?, ?)').run('note-sticky-1', 'cont-2');
      db.prepare('INSERT OR IGNORE INTO note_contacts (note_id, contact_id) VALUES (?, ?)').run('note-sticky-3', 'cont-4');
    } catch {}
  }

  // Seed sample subscriptions if empty
  const subCount = db.prepare('SELECT count(*) as count FROM subscriptions').get() as { count: number };
  if (subCount.count === 0) {
    const addDaysStr = (days: number) => {
      const d = new Date();
      d.setDate(d.getDate() + days);
      return d.toISOString().split('T')[0];
    };
    const nowIso = new Date().toISOString();

    const seedSubs: SubscriptionItem[] = [
      {
        id: 'sub-1',
        name: 'GitHub Pro & Copilot',
        vendor: 'GitHub Inc.',
        cost: 19.00,
        currency: 'USD',
        billingCycle: 'monthly',
        nextBillingDate: addDaysStr(3),
        startDate: '2025-01-16',
        status: 'active',
        category: 'software',
        autoRenew: true,
        reminderDays: 5,
        paymentMethod: 'Visa •••• 4242',
        url: 'https://github.com/settings/billing',
        notes: 'Developer workspace & AI code completion license.',
        color: '#6366F1',
        createdAt: nowIso,
        updatedAt: nowIso
      },
      {
        id: 'sub-2',
        name: 'Cloudflare Workers Paid',
        vendor: 'Cloudflare',
        cost: 5.00,
        currency: 'USD',
        billingCycle: 'monthly',
        nextBillingDate: addDaysStr(11),
        startDate: '2025-03-24',
        status: 'active',
        category: 'cloud',
        autoRenew: true,
        reminderDays: 3,
        paymentMethod: 'Corporate Amex •••• 8810',
        url: 'https://dash.cloudflare.com',
        notes: 'Edge routing and DNS tunnel hosting.',
        color: '#F59E0B',
        createdAt: nowIso,
        updatedAt: nowIso
      },
      {
        id: 'sub-3',
        name: 'Figma Professional',
        vendor: 'Figma Inc.',
        cost: 144.00,
        currency: 'USD',
        billingCycle: 'yearly',
        nextBillingDate: addDaysStr(28),
        startDate: '2025-12-11',
        status: 'active',
        category: 'productivity',
        autoRenew: true,
        reminderDays: 14,
        paymentMethod: 'Corporate Amex •••• 8810',
        url: 'https://www.figma.com/settings',
        notes: 'Annual design seat billed once per year.',
        color: '#EC4899',
        createdAt: nowIso,
        updatedAt: nowIso
      },
      {
        id: 'sub-4',
        name: '1Password Families',
        vendor: '1Password',
        cost: 59.88,
        currency: 'USD',
        billingCycle: 'yearly',
        nextBillingDate: addDaysStr(64),
        startDate: '2024-01-16',
        status: 'active',
        category: 'security',
        autoRenew: true,
        reminderDays: 7,
        paymentMethod: 'Visa •••• 4242',
        url: 'https://1password.com',
        notes: 'Shared family vault and passkey backup.',
        color: '#06B6D4',
        createdAt: nowIso,
        updatedAt: nowIso
      },
      {
        id: 'sub-5',
        name: 'Linear Plus Workspace',
        vendor: 'Linear Orbit',
        cost: 10.00,
        currency: 'USD',
        billingCycle: 'monthly',
        nextBillingDate: addDaysStr(2),
        startDate: addDaysStr(-12),
        status: 'trial',
        category: 'productivity',
        autoRenew: false,
        reminderDays: 3,
        paymentMethod: 'PayPal',
        url: 'https://linear.app/settings/billing',
        notes: '14-day evaluation trial — decide before conversion.',
        color: '#8B5CF6',
        createdAt: nowIso,
        updatedAt: nowIso
      },
      {
        id: 'sub-6',
        name: 'Spotify Duo',
        vendor: 'Spotify AB',
        cost: 16.99,
        currency: 'USD',
        billingCycle: 'monthly',
        nextBillingDate: addDaysStr(18),
        startDate: '2024-06-01',
        status: 'paused',
        category: 'media',
        autoRenew: false,
        reminderDays: 3,
        paymentMethod: 'Visa •••• 4242',
        url: 'https://www.spotify.com/account',
        notes: 'Paused while testing lossless alternative.',
        color: '#10B981',
        createdAt: nowIso,
        updatedAt: nowIso
      }
    ];

    for (const s of seedSubs) {
      saveSubscription(s);
    }
  }

  // Seed sample projects and chunked tasks if empty
  const projCount = db.prepare('SELECT count(*) as count FROM projects').get() as { count: number };
  if (projCount.count === 0) {
    const addDaysIso = (days: number) => {
      const d = new Date();
      d.setDate(d.getDate() + days);
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      return `${yyyy}-${mm}-${dd}`;
    };
    const nowIso = new Date().toISOString();

    const seedProjects: ProjectItem[] = [
      {
        id: 'proj-1',
        name: 'Q4 Product Release & Documentation',
        description: 'Break down the upcoming release into focused implementation, QA, and launch chunks with strict time limits.',
        color: '#6366F1',
        status: 'active',
        priority: 'high',
        startDate: addDaysIso(-2),
        dueDate: addDaysIso(5),
        dueTime: '17:00',
        reminderDays: 3,
        soundAlert: true,
        soundType: 'executive_alert',
        createdAt: nowIso,
        updatedAt: nowIso
      },
      {
        id: 'proj-2',
        name: 'Client Portal Security & Perf Audit',
        description: 'Timed security verification checklist, auth hardening, and latency benchmark before client handoff.',
        color: '#10B981',
        status: 'active',
        priority: 'urgent',
        startDate: addDaysIso(0),
        dueDate: addDaysIso(2),
        dueTime: '15:00',
        reminderDays: 2,
        soundAlert: true,
        soundType: 'metallic_ding',
        createdAt: nowIso,
        updatedAt: nowIso
      }
    ];

    for (const p of seedProjects) {
      saveProject(p);
    }

    const seedProjectTasks: ProjectTaskItem[] = [
      {
        id: 'ptsk-1',
        projectId: 'proj-1',
        title: 'Finalize API contract & changelog notes',
        description: 'Document breaking changes and migration steps in release guide.',
        phase: 'Phase 1 · Discovery & Spec',
        status: 'done',
        priority: 'medium',
        scheduledDate: addDaysIso(-2),
        scheduledTime: '09:30',
        dueDate: addDaysIso(-1),
        dueTime: '16:00',
        timeLimitMinutes: 45,
        elapsedSeconds: 2100,
        reminderMinutesBefore: 15,
        orderIndex: 1,
        completedAt: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso
      },
      {
        id: 'ptsk-2',
        projectId: 'proj-1',
        title: 'Run end-to-end regression suite',
        description: 'Verify core user workflows and dark-mode contrast checks.',
        phase: 'Phase 2 · QA & Verification',
        status: 'in_progress',
        priority: 'high',
        scheduledDate: addDaysIso(0),
        scheduledTime: '10:30',
        dueDate: addDaysIso(1),
        dueTime: '14:00',
        timeLimitMinutes: 60,
        elapsedSeconds: 900,
        reminderMinutesBefore: 15,
        orderIndex: 2,
        createdAt: nowIso,
        updatedAt: nowIso
      },
      {
        id: 'ptsk-3',
        projectId: 'proj-1',
        title: 'Publish release announcement & deck',
        description: 'Prepare stakeholder briefing slides and release blog draft.',
        phase: 'Phase 3 · Launch',
        status: 'todo',
        priority: 'high',
        scheduledDate: addDaysIso(2),
        scheduledTime: '13:00',
        dueDate: addDaysIso(4),
        dueTime: '17:00',
        timeLimitMinutes: 40,
        elapsedSeconds: 0,
        reminderMinutesBefore: 30,
        orderIndex: 3,
        createdAt: nowIso,
        updatedAt: nowIso
      },
      {
        id: 'ptsk-4',
        projectId: 'proj-1',
        title: 'Post-launch telemetry check',
        description: 'Monitor error rates and response latencies for 30 minutes.',
        phase: 'Phase 3 · Launch',
        status: 'todo',
        priority: 'medium',
        scheduledDate: addDaysIso(5),
        scheduledTime: '11:00',
        dueDate: addDaysIso(5),
        dueTime: '16:30',
        timeLimitMinutes: 30,
        elapsedSeconds: 0,
        reminderMinutesBefore: 15,
        orderIndex: 4,
        createdAt: nowIso,
        updatedAt: nowIso
      },
      {
        id: 'ptsk-5',
        projectId: 'proj-2',
        title: 'Audit session cookie & CORS policy',
        description: 'Confirm SameSite and origin headers across staging routes.',
        phase: 'Phase 1 · Security Sweep',
        status: 'done',
        priority: 'urgent',
        scheduledDate: addDaysIso(0),
        scheduledTime: '09:00',
        dueDate: addDaysIso(0),
        dueTime: '12:00',
        timeLimitMinutes: 25,
        elapsedSeconds: 1320,
        reminderMinutesBefore: 10,
        orderIndex: 1,
        completedAt: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso
      },
      {
        id: 'ptsk-6',
        projectId: 'proj-2',
        title: 'Database query latency profiling',
        description: 'Benchmark indexed SQLite lookups under concurrent load.',
        phase: 'Phase 2 · Performance & Sign-off',
        status: 'todo',
        priority: 'high',
        scheduledDate: addDaysIso(1),
        scheduledTime: '14:00',
        dueDate: addDaysIso(2),
        dueTime: '15:00',
        timeLimitMinutes: 45,
        elapsedSeconds: 0,
        reminderMinutesBefore: 15,
        orderIndex: 2,
        createdAt: nowIso,
        updatedAt: nowIso
      }
    ];

    for (const pt of seedProjectTasks) {
      saveProjectTask(pt);
    }
  }
}

// Data Access Object Methods
export function getTags(): CustomTag[] {
  const rows = db.prepare('SELECT * FROM tags ORDER BY name ASC').all() as any[];
  return rows.map(r => ({
    id: r.id,
    name: r.name,
    color: r.color,
    soundType: r.sound_type as any,
    notificationLeadMinutes: r.notification_lead_minutes,
    priority: r.priority as any
  }));
}

export function saveTag(tag: CustomTag): CustomTag {
  const stmt = db.prepare(`
    INSERT INTO tags (id, name, color, sound_type, notification_lead_minutes, priority)
    VALUES (@id, @name, @color, @soundType, @notificationLeadMinutes, @priority)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      color = excluded.color,
      sound_type = excluded.sound_type,
      notification_lead_minutes = excluded.notification_lead_minutes,
      priority = excluded.priority
  `);
  stmt.run(tag);
  return tag;
}

export function deleteTag(id: string) {
  db.prepare('DELETE FROM tags WHERE id = ?').run(id);
}

export function resetTagsToDefault(): CustomTag[] {
  const deleteTags = db.prepare('DELETE FROM tags');
  const insertTag = db.prepare(`
    INSERT INTO tags (id, name, color, sound_type, notification_lead_minutes, priority)
    VALUES (@id, @name, @color, @soundType, @notificationLeadMinutes, @priority)
  `);

  const tx = db.transaction(() => {
    deleteTags.run();
    for (const tag of DEFAULT_TAGS) {
      insertTag.run(tag);
    }
  });
  tx();

  return getTags();
}

export function getEvents(): CalendarEvent[] {
  const eventRows = db.prepare('SELECT * FROM events ORDER BY start_time ASC').all() as any[];
  const tagRelRows = db.prepare('SELECT * FROM event_tags').all() as any[];
  const contactRelRows = db.prepare('SELECT * FROM event_contacts').all() as any[];

  const tagMap = new Map<string, string[]>();
  for (const rel of tagRelRows) {
    if (!tagMap.has(rel.event_id)) {
      tagMap.set(rel.event_id, []);
    }
    tagMap.get(rel.event_id)!.push(rel.tag_id);
  }

  const contactMap = new Map<string, string[]>();
  for (const rel of contactRelRows) {
    if (!contactMap.has(rel.event_id)) {
      contactMap.set(rel.event_id, []);
    }
    contactMap.get(rel.event_id)!.push(rel.contact_id);
  }

  return eventRows.map(r => ({
    id: r.id,
    title: r.title,
    description: r.description || '',
    startTime: r.start_time,
    endTime: r.end_time,
    timezone: r.timezone,
    isAllDay: Boolean(r.is_all_day),
    recurrence: r.recurrence as any,
    recurUntil: r.recur_until || undefined,
    status: r.status as any,
    location: r.location || undefined,
    kanbanOrder: r.kanban_order,
    tagIds: tagMap.get(r.id) || [],
    contactIds: contactMap.get(r.id) || [],
    createdAt: r.created_at,
    updatedAt: r.updated_at
  }));
}

export function saveEventBatch(events: Array<CalendarEvent & { tagIds: string[]; contactIds?: string[] }>) {
  const insertEvent = db.prepare(`
    INSERT INTO events (id, title, description, start_time, end_time, timezone, is_all_day, recurrence, recur_until, status, location, kanban_order, created_at, updated_at)
    VALUES (@id, @title, @description, @startTime, @endTime, @timezone, @isAllDayInt, @recurrence, @recurUntil, @status, @location, @kanbanOrder, @createdAt, @updatedAt)
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      description = excluded.description,
      start_time = excluded.start_time,
      end_time = excluded.end_time,
      timezone = excluded.timezone,
      is_all_day = excluded.is_all_day,
      recurrence = excluded.recurrence,
      recur_until = excluded.recur_until,
      status = excluded.status,
      location = excluded.location,
      kanban_order = excluded.kanban_order,
      updated_at = excluded.updated_at
  `);

  const deleteTagsForEvent = db.prepare('DELETE FROM event_tags WHERE event_id = ?');
  const insertEventTag = db.prepare('INSERT INTO event_tags (event_id, tag_id) VALUES (?, ?)');
  const deleteContactsForEvent = db.prepare('DELETE FROM event_contacts WHERE event_id = ?');
  const insertEventContact = db.prepare('INSERT INTO event_contacts (event_id, contact_id) VALUES (?, ?)');

  const transaction = db.transaction((evts) => {
    for (const evt of evts) {
      const nowIso = new Date().toISOString();
      const eventId = evt.id || `evt-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
      insertEvent.run({
        id: eventId,
        title: evt.title || 'Untitled Event',
        description: evt.description ?? '',
        startTime: evt.startTime || nowIso,
        endTime: evt.endTime || evt.startTime || nowIso,
        timezone: evt.timezone || 'UTC',
        isAllDayInt: evt.isAllDay ? 1 : 0,
        recurrence: evt.recurrence || 'none',
        recurUntil: evt.recurUntil || null,
        status: evt.status || 'scheduled',
        location: evt.location || null,
        kanbanOrder: evt.kanbanOrder ?? 0,
        createdAt: evt.createdAt || nowIso,
        updatedAt: evt.updatedAt || nowIso
      });

      deleteTagsForEvent.run(eventId);
      if (evt.tagIds && Array.isArray(evt.tagIds)) {
        for (const tagId of evt.tagIds) {
          if (tagId) insertEventTag.run(eventId, tagId);
        }
      }

      deleteContactsForEvent.run(eventId);
      if (evt.contactIds && Array.isArray(evt.contactIds)) {
        for (const cid of evt.contactIds) {
          if (cid) insertEventContact.run(eventId, cid);
        }
      }
    }
  });

  transaction(events);
}

export function saveEvent(evt: CalendarEvent): CalendarEvent {
  saveEventBatch([evt]);
  return evt;
}

export function deleteEvent(id: string) {
  db.prepare('DELETE FROM events WHERE id = ?').run(id);
}

export function getPrompts(): PromptItem[] {
  const rows = db.prepare('SELECT * FROM prompts ORDER BY favorite DESC, usage_count DESC').all() as any[];
  return rows.map(r => ({
    id: r.id,
    title: r.title,
    systemPrompt: r.system_prompt,
    userTest: r.user_test,
    category: r.category,
    tags: JSON.parse(r.tags || '[]'),
    usageCount: r.usage_count,
    favorite: Boolean(r.favorite),
    createdAt: r.created_at,
    updatedAt: r.updated_at
  }));
}

export function savePrompt(prompt: PromptItem): PromptItem {
  const stmt = db.prepare(`
    INSERT INTO prompts (id, title, system_prompt, user_test, category, tags, usage_count, favorite, created_at, updated_at)
    VALUES (@id, @title, @systemPrompt, @userTest, @category, @tagsJson, @usageCount, @favoriteInt, @createdAt, @updatedAt)
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      system_prompt = excluded.system_prompt,
      user_test = excluded.user_test,
      category = excluded.category,
      tags = excluded.tags,
      usage_count = excluded.usage_count,
      favorite = excluded.favorite,
      updated_at = excluded.updated_at
  `);

  stmt.run({
    ...prompt,
    tagsJson: JSON.stringify(prompt.tags),
    favoriteInt: prompt.favorite ? 1 : 0
  });

  return prompt;
}

export function deletePrompt(id: string) {
  db.prepare('DELETE FROM prompts WHERE id = ?').run(id);
}

export function getTasks(): TaskItem[] {
  const rows = db.prepare('SELECT * FROM tasks ORDER BY created_at DESC').all() as any[];
  return rows.map(r => ({
    id: r.id,
    title: r.title,
    dueDate: r.due_date || undefined,
    status: r.status as any,
    tagId: r.tag_id || undefined,
    priority: r.priority as any,
    notes: r.notes || undefined,
    recurrence: r.recurrence as any,
    completedAt: r.completed_at || undefined,
    createdAt: r.created_at
  }));
}

export function saveTask(task: TaskItem): TaskItem {
  const stmt = db.prepare(`
    INSERT INTO tasks (id, title, due_date, status, tag_id, priority, notes, recurrence, completed_at, created_at)
    VALUES (@id, @title, @dueDate, @status, @tagId, @priority, @notes, @recurrence, @completedAt, @createdAt)
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      due_date = excluded.due_date,
      status = excluded.status,
      tag_id = excluded.tag_id,
      priority = excluded.priority,
      notes = excluded.notes,
      recurrence = excluded.recurrence,
      completed_at = excluded.completed_at
  `);

  const nowIso = new Date().toISOString();
  const taskId = task.id || `tsk-${Date.now()}`;
  const resolvedTask: TaskItem = {
    ...task,
    id: taskId,
    title: task.title || 'Untitled Task',
    status: task.status || 'todo',
    priority: task.priority || 'medium',
    recurrence: task.recurrence || 'none',
    createdAt: task.createdAt || nowIso
  };

  stmt.run({
    id: resolvedTask.id,
    title: resolvedTask.title,
    dueDate: task.dueDate || null,
    status: resolvedTask.status,
    tagId: task.tagId || null,
    priority: resolvedTask.priority,
    notes: task.notes || null,
    recurrence: resolvedTask.recurrence,
    completedAt: task.completedAt || null,
    createdAt: resolvedTask.createdAt
  });

  return resolvedTask;
}

export function deleteTask(id: string) {
  db.prepare('DELETE FROM tasks WHERE id = ?').run(id);
}

export function getTodos(): TodoItem[] {
  const rows = db.prepare('SELECT * FROM todos ORDER BY pinned DESC, completed ASC, updated_at DESC').all() as any[];
  return rows.map(r => {
    let tags: string[] = [];
    let subtasks: TodoSubtaskItem[] = [];
    try {
      const parsed = r.tags ? JSON.parse(r.tags) : [];
      if (Array.isArray(parsed)) tags = parsed.filter((x): x is string => typeof x === 'string');
    } catch {}
    try {
      const parsed = r.subtasks ? JSON.parse(r.subtasks) : [];
      if (Array.isArray(parsed)) {
        subtasks = parsed
          .filter(s => s && typeof s === 'object' && typeof s.title === 'string')
          .map((s, idx) => ({
            id: typeof s.id === 'string' && s.id ? s.id : `sub-${idx + 1}`,
            title: String(s.title).slice(0, 300),
            completed: Boolean(s.completed)
          }));
      }
    } catch {}

    return {
      id: r.id,
      title: r.title,
      details: r.details || undefined,
      todoType: r.todo_type === 'long' ? 'long' : 'quick',
      completed: Boolean(r.completed),
      priority: (['low', 'medium', 'high', 'urgent'].includes(r.priority) ? r.priority : 'medium') as TodoItem['priority'],
      dueDate: r.due_date || undefined,
      dueTime: r.due_time || undefined,
      pinned: Boolean(r.pinned),
      tags,
      subtasks,
      completedAt: r.completed_at || undefined,
      createdAt: r.created_at,
      updatedAt: r.updated_at
    };
  });
}

export function saveTodo(todo: Partial<TodoItem>): TodoItem {
  const nowIso = new Date().toISOString();
  const id = (todo.id || `todo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`).slice(0, 128);
  const completed = Boolean(todo.completed);
  const cleanTags = Array.isArray(todo.tags)
    ? todo.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0).slice(0, 30)
    : [];
  const cleanSubtasks: TodoSubtaskItem[] = Array.isArray(todo.subtasks)
    ? todo.subtasks
        .filter(s => s && typeof s === 'object' && typeof s.title === 'string' && s.title.trim().length > 0)
        .slice(0, 100)
        .map((s, idx) => ({
          id: (typeof s.id === 'string' && s.id.trim() ? s.id.trim() : `sub-${idx + 1}`).slice(0, 128),
          title: s.title.trim().slice(0, 300),
          completed: Boolean(s.completed)
        }))
    : [];

  const resolved: TodoItem = {
    id,
    title: (todo.title || 'Untitled Todo').trim().slice(0, 300) || 'Untitled Todo',
    details: typeof todo.details === 'string' && todo.details.trim() ? todo.details.slice(0, 50000) : undefined,
    todoType: todo.todoType === 'long' ? 'long' : 'quick',
    completed,
    priority: (['low', 'medium', 'high', 'urgent'].includes(String(todo.priority)) ? todo.priority : 'medium') as TodoItem['priority'],
    dueDate: typeof todo.dueDate === 'string' && todo.dueDate.trim() ? todo.dueDate.trim().slice(0, 32) : undefined,
    dueTime: typeof todo.dueTime === 'string' && todo.dueTime.trim() ? todo.dueTime.trim().slice(0, 16) : undefined,
    pinned: Boolean(todo.pinned),
    tags: cleanTags,
    subtasks: cleanSubtasks,
    completedAt: completed ? (todo.completedAt || nowIso) : undefined,
    createdAt: todo.createdAt || nowIso,
    updatedAt: nowIso
  };

  db.prepare(`
    INSERT INTO todos (id, title, details, todo_type, completed, priority, due_date, due_time, pinned, tags, subtasks, completed_at, created_at, updated_at)
    VALUES (@id, @title, @details, @todoType, @completed, @priority, @dueDate, @dueTime, @pinned, @tagsJson, @subtasksJson, @completedAt, @createdAt, @updatedAt)
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      details = excluded.details,
      todo_type = excluded.todo_type,
      completed = excluded.completed,
      priority = excluded.priority,
      due_date = excluded.due_date,
      due_time = excluded.due_time,
      pinned = excluded.pinned,
      tags = excluded.tags,
      subtasks = excluded.subtasks,
      completed_at = excluded.completed_at,
      updated_at = excluded.updated_at
  `).run({
    id: resolved.id,
    title: resolved.title,
    details: resolved.details || null,
    todoType: resolved.todoType,
    completed: resolved.completed ? 1 : 0,
    priority: resolved.priority,
    dueDate: resolved.dueDate || null,
    dueTime: resolved.dueTime || null,
    pinned: resolved.pinned ? 1 : 0,
    tagsJson: JSON.stringify(resolved.tags),
    subtasksJson: JSON.stringify(resolved.subtasks),
    completedAt: resolved.completedAt || null,
    createdAt: resolved.createdAt,
    updatedAt: resolved.updatedAt
  });

  return resolved;
}

export function deleteTodo(id: string): void {
  db.prepare('DELETE FROM todos WHERE id = ?').run(id);
}

export function getFullExportPayload(): SyncDataPayload {
  return {
    version: 1,
    timestamp: new Date().toISOString(),
    deviceId: 'sqlite-server-local',
    events: getEvents(),
    tags: getTags(),
    prompts: getPrompts(),
    tasks: getTasks(),
    birthdays: getBirthdays(),
    contacts: getContacts(),
    subscriptions: getSubscriptions(),
    projects: getProjects(),
    workChunks: getWorkChunks(),
    projectTasks: getProjectTasks(),
    monthlyGoals: getMonthlyGoals(),
    goalDefinitions: getGoalDefinitions(),
    ratingScales: getRatingScales(),
    todos: getTodos(),
    archive: getArchivedItems()
  };
}

export function importFullPayload(payload: SyncDataPayload) {
  if (!payload || !Array.isArray(payload.tags)) return;

  const transaction = db.transaction(() => {
    // Import tags
    if (payload.tags.length > 0) {
      for (const t of payload.tags) {
        saveTag(t);
      }
    }
    // Import events
    if (Array.isArray(payload.events) && payload.events.length > 0) {
      saveEventBatch(payload.events);
    }
    // Import prompts
    if (Array.isArray(payload.prompts) && payload.prompts.length > 0) {
      for (const p of payload.prompts) {
        savePrompt(p);
      }
    }
    // Import tasks
    if (Array.isArray(payload.tasks) && payload.tasks.length > 0) {
      for (const tk of payload.tasks) {
        saveTask(tk);
      }
    }
    // Import birthdays
    if (Array.isArray(payload.birthdays) && payload.birthdays.length > 0) {
      for (const b of payload.birthdays) {
        saveBirthday(b);
      }
    }
    // Import contacts
    if (Array.isArray(payload.contacts) && payload.contacts.length > 0) {
      for (const c of payload.contacts) {
        saveContact(c, false);
      }
    }
    // Import subscriptions
    if (Array.isArray(payload.subscriptions) && payload.subscriptions.length > 0) {
      for (const s of payload.subscriptions) {
        saveSubscription(s);
      }
    }
    // Import projects
    if (Array.isArray(payload.projects) && payload.projects.length > 0) {
      for (const p of payload.projects) {
        saveProject(p);
      }
    }
    // Import work chunks
    if (Array.isArray(payload.workChunks) && payload.workChunks.length > 0) {
      for (const wc of payload.workChunks) {
        saveWorkChunk(wc);
      }
    }
    // Import project tasks
    if (Array.isArray(payload.projectTasks) && payload.projectTasks.length > 0) {
      for (const pt of payload.projectTasks) {
        saveProjectTask(pt);
      }
    }
    // Import monthly goals
    if (Array.isArray(payload.monthlyGoals) && payload.monthlyGoals.length > 0) {
      for (const g of payload.monthlyGoals) {
        saveMonthlyGoal(g);
      }
    }
    // Import rating scales
    if (Array.isArray(payload.ratingScales) && payload.ratingScales.length > 0) {
      for (const rs of payload.ratingScales) {
        saveRatingScale(rs);
      }
    }
    // Import goal definitions
    if (Array.isArray(payload.goalDefinitions) && payload.goalDefinitions.length > 0) {
      for (const gd of payload.goalDefinitions) {
        saveGoalDefinition(gd);
      }
    }
    // Import todos
    if (Array.isArray(payload.todos) && payload.todos.length > 0) {
      for (const td of payload.todos) {
        saveTodo(td);
      }
    }
    // Import archived items
    if (Array.isArray(payload.archive) && payload.archive.length > 0) {
      for (const arc of payload.archive) {
        saveArchivedItem(arc);
      }
    }
  });

  transaction();
}

// Admin Database & Storage Utilities
export interface DatabaseAdminStats {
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
}

export function getDatabaseAdminStats(): DatabaseAdminStats {
  const eventCount = (db.prepare('SELECT count(*) as count FROM events').get() as any)?.count || 0;
  const taskCount = (db.prepare('SELECT count(*) as count FROM tasks').get() as any)?.count || 0;
  const tagCount = (db.prepare('SELECT count(*) as count FROM tags').get() as any)?.count || 0;
  const promptCount = (db.prepare('SELECT count(*) as count FROM prompts').get() as any)?.count || 0;
  const eventTagsCount = (db.prepare('SELECT count(*) as count FROM event_tags').get() as any)?.count || 0;
  const completedEventsCount = (db.prepare("SELECT count(*) as count FROM events WHERE status = 'completed'").get() as any)?.count || 0;

  let integrity = 'ok';
  try {
    const res = db.prepare('PRAGMA integrity_check').get() as any;
    integrity = res?.integrity_check || 'ok';
  } catch {}

  let pageCount = 0;
  let pageSize = 4096;
  try {
    pageCount = (db.prepare('PRAGMA page_count').get() as any)?.page_count || 0;
    pageSize = (db.prepare('PRAGMA page_size').get() as any)?.page_size || 4096;
  } catch {}

  return {
    eventCount,
    taskCount,
    tagCount,
    promptCount,
    eventTagsCount,
    completedEventsCount,
    integrity,
    walMode: true,
    pageCount,
    pageSize,
    fileSizeBytes: pageCount * pageSize
  };
}

export function optimizeDatabase(): { success: boolean; message: string; timestamp: string } {
  db.exec('PRAGMA optimize;');
  db.exec('VACUUM;');
  return {
    success: true,
    message: 'SQLite database vacuumed and index pages optimized successfully.',
    timestamp: new Date().toISOString()
  };
}

export function purgeCompletedAppointments(): { deletedCount: number } {
  const countRow = db.prepare("SELECT count(*) as count FROM events WHERE status = 'completed'").get() as any;
  const deletedCount = countRow?.count || 0;
  if (deletedCount > 0) {
    db.prepare("DELETE FROM events WHERE status = 'completed'").run();
  }
  return { deletedCount };
}

// --- Outlook Monitoring Operations ---

export function getOutlookSettings(): any {
  const row = db.prepare('SELECT * FROM outlook_settings WHERE id = "config"').get() as any;
  if (!row) {
    const defaultSettings = {
      id: 'config',
      is_connected: 0,
      account_email: 'executive.user@outlook.com',
      account_name: 'Executive Outlook Monitor',
      poll_interval_seconds: 60,
      sound_alert: 1,
      sound_type: 'executive_alert',
      filter_urgent_only: 0,
      auto_extract_events: 1,
      last_checked: new Date().toISOString()
    };
    db.prepare(`
      INSERT INTO outlook_settings (id, is_connected, account_email, account_name, poll_interval_seconds, sound_alert, sound_type, filter_urgent_only, auto_extract_events, last_checked)
      VALUES (@id, @is_connected, @account_email, @account_name, @poll_interval_seconds, @sound_alert, @sound_type, @filter_urgent_only, @auto_extract_events, @last_checked)
    `).run(defaultSettings);
    return {
      isConnected: false,
      accountEmail: defaultSettings.account_email,
      accountName: defaultSettings.account_name,
      pollIntervalSeconds: defaultSettings.poll_interval_seconds,
      soundAlert: Boolean(defaultSettings.sound_alert),
      soundType: defaultSettings.sound_type,
      filterUrgentOnly: Boolean(defaultSettings.filter_urgent_only),
      autoExtractEvents: Boolean(defaultSettings.auto_extract_events),
      lastChecked: defaultSettings.last_checked
    };
  }

  return {
    isConnected: Boolean(row.is_connected),
    accountEmail: row.account_email,
    accountName: row.account_name,
    pollIntervalSeconds: row.poll_interval_seconds,
    soundAlert: Boolean(row.sound_alert),
    soundType: row.sound_type,
    filterUrgentOnly: Boolean(row.filter_urgent_only),
    autoExtractEvents: Boolean(row.auto_extract_events),
    lastChecked: row.last_checked
  };
}

export function updateOutlookSettings(settings: any): any {
  const current = getOutlookSettings();
  const updated = {
    id: 'config',
    is_connected: (settings.isConnected !== undefined ? settings.isConnected : current.isConnected) ? 1 : 0,
    account_email: settings.accountEmail !== undefined ? settings.accountEmail : current.accountEmail,
    account_name: settings.accountName !== undefined ? settings.accountName : current.accountName,
    poll_interval_seconds: settings.pollIntervalSeconds !== undefined ? settings.pollIntervalSeconds : current.pollIntervalSeconds,
    sound_alert: (settings.soundAlert !== undefined ? settings.soundAlert : current.soundAlert) ? 1 : 0,
    sound_type: settings.soundType !== undefined ? settings.soundType : current.soundType,
    filter_urgent_only: (settings.filterUrgentOnly !== undefined ? settings.filterUrgentOnly : current.filterUrgentOnly) ? 1 : 0,
    auto_extract_events: (settings.autoExtractEvents !== undefined ? settings.autoExtractEvents : current.autoExtractEvents) ? 1 : 0,
    last_checked: settings.lastChecked !== undefined ? settings.lastChecked : new Date().toISOString()
  };

  db.prepare(`
    INSERT INTO outlook_settings (id, is_connected, account_email, account_name, poll_interval_seconds, sound_alert, sound_type, filter_urgent_only, auto_extract_events, last_checked)
    VALUES (@id, @is_connected, @account_email, @account_name, @poll_interval_seconds, @sound_alert, @sound_type, @filter_urgent_only, @auto_extract_events, @last_checked)
    ON CONFLICT(id) DO UPDATE SET
      is_connected = excluded.is_connected,
      account_email = excluded.account_email,
      account_name = excluded.account_name,
      poll_interval_seconds = excluded.poll_interval_seconds,
      sound_alert = excluded.sound_alert,
      sound_type = excluded.sound_type,
      filter_urgent_only = excluded.filter_urgent_only,
      auto_extract_events = excluded.auto_extract_events,
      last_checked = excluded.last_checked
  `).run(updated);

  return getOutlookSettings();
}

export function getOutlookMessages(): any[] {
  // Check if messages table is empty; if so, populate with realistic initial monitoring messages
  const count = (db.prepare('SELECT count(*) as count FROM outlook_messages').get() as any)?.count || 0;
  if (count === 0) {
    const seedMessages = [
      {
        id: 'msg-out-1',
        subject: 'URGENT: Executive Leadership Sync & Q4 Roadmap Review',
        sender_name: 'Victoria Vance',
        sender_email: 'victoria.vance@company-corp.com',
        preview: 'Hi Team, Please confirm your availability for tomorrow at 2:00 PM EST for the final Q4 roadmap signoff. All department heads required.',
        received_date_time: new Date(Date.now() - 12 * 60 * 1000).toISOString(),
        importance: 'high',
        is_read: 0,
        has_attachments: 1,
        web_link: 'https://outlook.office.com/mail/inbox',
        category: 'meeting'
      },
      {
        id: 'msg-out-2',
        subject: 'Client Onboarding: Alpha Systems Architecture Approval',
        sender_name: 'David Chen',
        sender_email: 'david.chen@alphasystems.io',
        preview: 'Following up on our sprint demo, the security team approved the deployment specification. Let us schedule a 30-min setup call this Friday.',
        received_date_time: new Date(Date.now() - 48 * 60 * 1000).toISOString(),
        importance: 'normal',
        is_read: 0,
        has_attachments: 0,
        web_link: 'https://outlook.office.com/mail/inbox',
        category: 'task'
      },
      {
        id: 'msg-out-3',
        subject: 'Action Required: Automated Database Backup Verification',
        sender_name: 'DevOps Alert System',
        sender_email: 'devops-alerts@cloud-platform.internal',
        preview: 'Scheduled integrity check passed with zero errors. SQLite WAL compaction completed across all nodes.',
        received_date_time: new Date(Date.now() - 3 * 3600 * 1000).toISOString(),
        importance: 'normal',
        is_read: 1,
        has_attachments: 0,
        web_link: 'https://outlook.office.com/mail/inbox',
        category: 'general'
      }
    ];

    const insertMsg = db.prepare(`
      INSERT INTO outlook_messages (id, subject, sender_name, sender_email, preview, received_date_time, importance, is_read, has_attachments, web_link, category)
      VALUES (@id, @subject, @sender_name, @sender_email, @preview, @received_date_time, @importance, @is_read, @has_attachments, @web_link, @category)
    `);

    for (const msg of seedMessages) {
      insertMsg.run(msg);
    }
  }

  const rows = db.prepare('SELECT * FROM outlook_messages ORDER BY received_date_time DESC').all() as any[];
  return rows.map(r => ({
    id: r.id,
    subject: r.subject,
    senderName: r.sender_name,
    senderEmail: r.sender_email,
    preview: r.preview,
    receivedDateTime: r.received_date_time,
    importance: r.importance,
    isRead: Boolean(r.is_read),
    hasAttachments: Boolean(r.has_attachments),
    webLink: r.web_link,
    category: r.category
  }));
}

export function saveOutlookMessage(msg: any): any {
  const statement = db.prepare(`
    INSERT INTO outlook_messages (id, subject, sender_name, sender_email, preview, received_date_time, importance, is_read, has_attachments, web_link, category)
    VALUES (@id, @subject, @senderName, @senderEmail, @preview, @receivedDateTime, @importance, @isRead, @hasAttachments, @webLink, @category)
    ON CONFLICT(id) DO UPDATE SET
      subject = excluded.subject,
      sender_name = excluded.sender_name,
      sender_email = excluded.sender_email,
      preview = excluded.preview,
      received_date_time = excluded.received_date_time,
      importance = excluded.importance,
      is_read = excluded.is_read,
      has_attachments = excluded.has_attachments,
      web_link = excluded.web_link,
      category = excluded.category
  `);

  statement.run({
    id: msg.id || `msg-${Date.now()}`,
    subject: msg.subject,
    senderName: msg.senderName,
    senderEmail: msg.senderEmail,
    preview: msg.preview,
    receivedDateTime: msg.receivedDateTime || new Date().toISOString(),
    importance: msg.importance || 'normal',
    isRead: msg.isRead ? 1 : 0,
    hasAttachments: msg.hasAttachments ? 1 : 0,
    webLink: msg.webLink || 'https://outlook.office.com/mail/inbox',
    category: msg.category || 'general'
  });

  return msg;
}

export function markOutlookMessageRead(id: string, isRead = true): void {
  db.prepare('UPDATE outlook_messages SET is_read = ? WHERE id = ?').run(isRead ? 1 : 0, id);
}

export function deleteOutlookMessage(id: string): void {
  db.prepare('DELETE FROM outlook_messages WHERE id = ?').run(id);
}

export function clearAllOutlookMessages(): void {
  db.prepare('DELETE FROM outlook_messages').run();
}

// --- Notes & Sticky Notes Operations ---

export function getNotes(): any[] {
  // Check if empty, seed with initial welcome notes and sticky cards
  const count = (db.prepare('SELECT count(*) as count FROM notes').get() as any)?.count || 0;
  if (count === 0) {
    const seedNotes = [
      {
        id: 'note-sticky-1',
        title: 'Weekly Standup Agenda',
        content: '• Review sprint metrics & burn-down chart\n• Discuss database vacuum schedule\n• Prepare client demo for Friday afternoon',
        type: 'sticky',
        color: 'yellow',
        pinned: 1,
        tags: JSON.stringify(['Work', 'Meeting']),
        archived: 0,
        pos_x: 20,
        pos_y: 20,
        width: 260,
        height: 260,
        created_at: new Date(Date.now() - 3600000).toISOString(),
        updated_at: new Date(Date.now() - 3600000).toISOString()
      },
      {
        id: 'note-sticky-2',
        title: 'Quick Ideas & Brainstorm 💡',
        content: 'Auto-categorize meeting invites by attendee domain.\nExplore local audio synthesizer custom harmonic pitches.',
        type: 'sticky',
        color: 'pink',
        pinned: 1,
        tags: JSON.stringify(['Ideas', 'UX']),
        archived: 0,
        pos_x: 300,
        pos_y: 20,
        width: 260,
        height: 260,
        created_at: new Date(Date.now() - 7200000).toISOString(),
        updated_at: new Date(Date.now() - 7200000).toISOString()
      },
      {
        id: 'note-sticky-3',
        title: 'Personal Reminder',
        content: 'Pick up organic roast coffee after 5:00 PM.\nBook dental appointment for mid-month checkup.',
        type: 'sticky',
        color: 'green',
        pinned: 0,
        tags: JSON.stringify(['Personal']),
        archived: 0,
        pos_x: 580,
        pos_y: 20,
        width: 260,
        height: 260,
        created_at: new Date(Date.now() - 14400000).toISOString(),
        updated_at: new Date(Date.now() - 14400000).toISOString()
      },
      {
        id: 'note-doc-1',
        title: 'Executive Architecture Specification',
        content: '<h1>timecrocs Architecture & Resiliency</h1><p>The application employs a <strong>local-first SQLite database</strong> backed by Write-Ahead Logging (WAL) for sub-millisecond query execution.</p><h3>Key System Pillars</h3><ul><li><strong>Data Privacy:</strong> Zero telemetry, instant offline persistence.</li><li><strong>Audio Synthesizer:</strong> Procedural Web Audio API oscillator bells.</li><li><strong>Outlook Live Monitor:</strong> Background email notification radar with meeting conversion.</li></ul>',
        type: 'document',
        color: 'blue',
        pinned: 1,
        tags: JSON.stringify(['Documentation', 'Architecture']),
        archived: 0,
        pos_x: 0,
        pos_y: 0,
        width: 400,
        height: 300,
        created_at: new Date(Date.now() - 86400000).toISOString(),
        updated_at: new Date(Date.now() - 86400000).toISOString()
      }
    ];

    const insertNote = db.prepare(`
      INSERT INTO notes (id, title, content, type, color, pinned, tags, archived, pos_x, pos_y, width, height, created_at, updated_at)
      VALUES (@id, @title, @content, @type, @color, @pinned, @tags, @archived, @pos_x, @pos_y, @width, @height, @created_at, @updated_at)
    `);

    for (const n of seedNotes) {
      insertNote.run(n);
    }
  }

  const rows = db.prepare('SELECT * FROM notes WHERE archived = 0 ORDER BY pinned DESC, updated_at DESC').all() as any[];
  const contactRelRows = db.prepare('SELECT * FROM note_contacts').all() as any[];
  const contactMap = new Map<string, string[]>();
  for (const rel of contactRelRows) {
    if (!contactMap.has(rel.note_id)) {
      contactMap.set(rel.note_id, []);
    }
    contactMap.get(rel.note_id)!.push(rel.contact_id);
  }

  return rows.map(r => ({
    id: r.id,
    title: r.title,
    content: r.content,
    type: r.type,
    color: r.color,
    pinned: Boolean(r.pinned),
    tags: JSON.parse(r.tags || '[]'),
    contactIds: contactMap.get(r.id) || [],
    archived: Boolean(r.archived),
    posX: r.pos_x,
    posY: r.pos_y,
    width: r.width,
    height: r.height,
    createdAt: r.created_at,
    updatedAt: r.updated_at
  }));
}

export function saveNote(note: any): any {
  const statement = db.prepare(`
    INSERT INTO notes (id, title, content, type, color, pinned, tags, archived, pos_x, pos_y, width, height, created_at, updated_at)
    VALUES (@id, @title, @content, @type, @color, @pinned, @tags, @archived, @posX, @posY, @width, @height, @createdAt, @updatedAt)
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      content = excluded.content,
      type = excluded.type,
      color = excluded.color,
      pinned = excluded.pinned,
      tags = excluded.tags,
      archived = excluded.archived,
      pos_x = excluded.pos_x,
      pos_y = excluded.pos_y,
      width = excluded.width,
      height = excluded.height,
      updated_at = excluded.updated_at
  `);

  const now = new Date().toISOString();
  const noteId = note.id || `note-${Date.now()}`;
  statement.run({
    id: noteId,
    title: note.title || 'Untitled Note',
    content: note.content || '',
    type: note.type || 'sticky',
    color: note.color || 'yellow',
    pinned: note.pinned ? 1 : 0,
    tags: JSON.stringify(note.tags || []),
    archived: note.archived ? 1 : 0,
    posX: note.posX ?? 0,
    posY: note.posY ?? 0,
    width: note.width ?? 260,
    height: note.height ?? 260,
    createdAt: note.createdAt || now,
    updatedAt: now
  });

  // Update note contacts relation
  const deleteContactsForNote = db.prepare('DELETE FROM note_contacts WHERE note_id = ?');
  const insertNoteContact = db.prepare('INSERT INTO note_contacts (note_id, contact_id) VALUES (?, ?)');
  deleteContactsForNote.run(noteId);
  if (note.contactIds && Array.isArray(note.contactIds)) {
    for (const cid of note.contactIds) {
      if (cid) insertNoteContact.run(noteId, cid);
    }
  }

  return {
    ...note,
    id: noteId,
    tags: note.tags || [],
    contactIds: note.contactIds || [],
    updatedAt: now
  };
}

export function deleteNote(id: string): void {
  db.prepare('DELETE FROM note_contacts WHERE note_id = ?').run(id);
  db.prepare('DELETE FROM notes WHERE id = ?').run(id);
}

export function togglePinNote(id: string): boolean {
  const current = db.prepare('SELECT pinned FROM notes WHERE id = ?').get(id) as any;
  const next = current?.pinned ? 0 : 1;
  db.prepare('UPDATE notes SET pinned = ?, updated_at = ? WHERE id = ?').run(next, new Date().toISOString(), id);
  return Boolean(next);
}

// --- Birthday Reminder DAO Operations ---
export function getBirthdays(): BirthdayItem[] {
  const rows = db.prepare('SELECT * FROM birthdays ORDER BY birth_date ASC').all() as any[];
  return rows.map(r => ({
    id: r.id,
    name: r.name,
    birthDate: r.birth_date,
    birthYear: r.birth_year ? Number(r.birth_year) : undefined,
    relationship: r.relationship,
    notes: r.notes || '',
    leadDays: Number(r.lead_days ?? 1),
    soundAlert: Boolean(r.sound_alert),
    soundType: r.sound_type || 'celestial_harp',
    calendarEventId: r.calendar_event_id || undefined,
    contactId: r.contact_id || undefined,
    wishedYear: r.wished_year ? Number(r.wished_year) : undefined,
    createdAt: r.created_at,
    updatedAt: r.updated_at
  }));
}

export function saveBirthday(b: BirthdayItem): BirthdayItem {
  const now = new Date().toISOString();
  const id = b.id || `bday-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
  const calendarEventId = b.calendarEventId || `evt-bday-${id}`;

  const stmt = db.prepare(`
    INSERT INTO birthdays (id, name, birth_date, birth_year, relationship, notes, lead_days, sound_alert, sound_type, calendar_event_id, contact_id, wished_year, created_at, updated_at)
    VALUES (@id, @name, @birthDate, @birthYear, @relationship, @notes, @leadDays, @soundAlert, @soundType, @calendarEventId, @contactId, @wishedYear, @createdAt, @updatedAt)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      birth_date = excluded.birth_date,
      birth_year = excluded.birth_year,
      relationship = excluded.relationship,
      notes = excluded.notes,
      lead_days = excluded.lead_days,
      sound_alert = excluded.sound_alert,
      sound_type = excluded.sound_type,
      calendar_event_id = excluded.calendar_event_id,
      contact_id = excluded.contact_id,
      wished_year = excluded.wished_year,
      updated_at = excluded.updated_at
  `);

  stmt.run({
    id,
    name: b.name,
    birthDate: b.birthDate,
    birthYear: b.birthYear || null,
    relationship: b.relationship || 'friend',
    notes: b.notes || '',
    leadDays: b.leadDays ?? 1,
    soundAlert: b.soundAlert ? 1 : 0,
    soundType: b.soundType || 'celestial_harp',
    calendarEventId,
    contactId: b.contactId || null,
    wishedYear: b.wishedYear || null,
    createdAt: b.createdAt || now,
    updatedAt: now
  });

  // Automatically sync to events table as yearly recurring event with tag-birthday
  try {
    const parts = b.birthDate.split('-');
    const month = parts.length === 3 ? parts[1] : parts[0];
    const day = parts.length === 3 ? parts[2] : parts[1];
    const currentYear = new Date().getFullYear();

    const currentYearIsoDate = `${currentYear}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
    const startTime = `${currentYearIsoDate}T09:00:00.000Z`;
    const endTime = `${currentYearIsoDate}T10:00:00.000Z`;

    const turningAge = b.birthYear ? currentYear - b.birthYear : null;
    const title = turningAge ? `🎂 ${b.name}'s Birthday (${turningAge})` : `🎂 ${b.name}'s Birthday`;
    const desc = `Birthday celebration for ${b.name} (${b.relationship}).\n${b.notes ? `Notes & Gift Ideas: ${b.notes}` : ''}`;

    saveEvent({
      id: calendarEventId,
      title,
      description: desc,
      startTime,
      endTime,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      isAllDay: true,
      recurrence: 'yearly',
      status: 'scheduled',
      location: 'Celebration 🎈',
      kanbanOrder: 0,
      tagIds: ['tag-birthday'],
      contactIds: b.contactId ? [b.contactId] : [],
      createdAt: b.createdAt || now,
      updatedAt: now
    });
  } catch (err) {
    console.warn('Failed to auto-create calendar event for birthday:', err);
  }

  return {
    ...b,
    id,
    calendarEventId,
    updatedAt: now
  };
}

export function deleteBirthday(id: string) {
  const bday = db.prepare('SELECT calendar_event_id FROM birthdays WHERE id = ?').get(id) as any;
  if (bday?.calendar_event_id) {
    db.prepare('DELETE FROM events WHERE id = ?').run(bday.calendar_event_id);
  }
  db.prepare('DELETE FROM events WHERE id = ?').run(`evt-bday-${id}`);
  db.prepare('DELETE FROM birthdays WHERE id = ?').run(id);
}

export function markBirthdayWished(id: string, year: number) {
  db.prepare('UPDATE birthdays SET wished_year = ?, updated_at = ? WHERE id = ?').run(year, new Date().toISOString(), id);
}

// --- Contacts DAO Operations ---

export function getContacts(): ContactItem[] {
  const rows = db.prepare('SELECT * FROM contacts ORDER BY favorite DESC, name ASC').all() as any[];
  return rows.map(r => ({
    id: r.id,
    name: r.name,
    email: r.email || undefined,
    phone: r.phone || undefined,
    company: r.company || undefined,
    role: r.role || undefined,
    category: r.category as any,
    birthday: r.birthday || undefined,
    birthYear: r.birth_year ? Number(r.birth_year) : undefined,
    address: r.address || undefined,
    notes: r.notes || undefined,
    avatarColor: r.avatar_color || undefined,
    tags: JSON.parse(r.tags || '[]'),
    favorite: Boolean(r.favorite),
    createdAt: r.created_at,
    updatedAt: r.updated_at
  }));
}

export function saveContact(c: ContactItem, syncBirthday = true): ContactItem {
  const now = new Date().toISOString();
  const id = c.id || `cont-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;

  const stmt = db.prepare(`
    INSERT INTO contacts (id, name, email, phone, company, role, category, birthday, birth_year, address, notes, avatar_color, tags, favorite, created_at, updated_at)
    VALUES (@id, @name, @email, @phone, @company, @role, @category, @birthday, @birthYear, @address, @notes, @avatarColor, @tagsJson, @favoriteInt, @createdAt, @updatedAt)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      email = excluded.email,
      phone = excluded.phone,
      company = excluded.company,
      role = excluded.role,
      category = excluded.category,
      birthday = excluded.birthday,
      birth_year = excluded.birth_year,
      address = excluded.address,
      notes = excluded.notes,
      avatar_color = excluded.avatar_color,
      tags = excluded.tags,
      favorite = excluded.favorite,
      updated_at = excluded.updated_at
  `);

  stmt.run({
    id,
    name: c.name || 'Unnamed Contact',
    email: c.email || null,
    phone: c.phone || null,
    company: c.company || null,
    role: c.role || null,
    category: c.category || 'other',
    birthday: c.birthday || null,
    birthYear: c.birthYear || null,
    address: c.address || null,
    notes: c.notes || null,
    avatarColor: c.avatarColor || '#3B82F6',
    tagsJson: JSON.stringify(c.tags || []),
    favoriteInt: c.favorite ? 1 : 0,
    createdAt: c.createdAt || now,
    updatedAt: now
  });

  // If birthday provided and syncBirthday is enabled, sync to birthdays table
  if (syncBirthday && c.birthday) {
    try {
      const existingBday = db.prepare('SELECT id FROM birthdays WHERE contact_id = ?').get(id) as any;
      const bdayId = existingBday?.id || `bday-c-${id}`;
      saveBirthday({
        id: bdayId,
        name: c.name,
        birthDate: c.birthday,
        birthYear: c.birthYear,
        relationship: (c.category === 'family' || c.category === 'friend' || c.category === 'colleague') ? c.category : 'friend',
        contactId: id,
        notes: `Linked Contact: ${c.name}${c.phone ? ` • Tel: ${c.phone}` : ''}${c.email ? ` • Email: ${c.email}` : ''}`,
        leadDays: 1,
        soundAlert: true,
        soundType: 'celestial_harp',
        createdAt: now,
        updatedAt: now
      });
    } catch (err) {
      console.warn('Could not auto-sync contact birthday:', err);
    }
  }

  return {
    ...c,
    id,
    tags: c.tags || [],
    updatedAt: now
  };
}

export function deleteContact(id: string): void {
  db.prepare('DELETE FROM event_contacts WHERE contact_id = ?').run(id);
  db.prepare('DELETE FROM note_contacts WHERE contact_id = ?').run(id);
  db.prepare('UPDATE birthdays SET contact_id = NULL WHERE contact_id = ?').run(id);
  db.prepare('DELETE FROM contacts WHERE id = ?').run(id);
}

export function toggleFavoriteContact(id: string): boolean {
  const current = db.prepare('SELECT favorite FROM contacts WHERE id = ?').get(id) as any;
  const next = current?.favorite ? 0 : 1;
  db.prepare('UPDATE contacts SET favorite = ?, updated_at = ? WHERE id = ?').run(next, new Date().toISOString(), id);
  return Boolean(next);
}

export function getContactRelations(contactId: string): {
  events: CalendarEvent[];
  notes: any[];
  birthday?: BirthdayItem;
} {
  // Find events linked to contact
  const eventIds = (db.prepare('SELECT event_id FROM event_contacts WHERE contact_id = ?').all(contactId) as any[]).map(r => r.event_id);
  const allEvents = getEvents();
  const linkedEvents = allEvents.filter(e => eventIds.includes(e.id));

  // Find notes linked to contact
  const noteIds = (db.prepare('SELECT note_id FROM note_contacts WHERE contact_id = ?').all(contactId) as any[]).map(r => r.note_id);
  const allNotes = getNotes();
  const linkedNotes = allNotes.filter(n => noteIds.includes(n.id));

  // Find linked birthday
  const bdayRow = db.prepare('SELECT * FROM birthdays WHERE contact_id = ?').get(contactId) as any;
  let linkedBirthday: BirthdayItem | undefined = undefined;
  if (bdayRow) {
    linkedBirthday = {
      id: bdayRow.id,
      name: bdayRow.name,
      birthDate: bdayRow.birth_date,
      birthYear: bdayRow.birth_year ? Number(bdayRow.birth_year) : undefined,
      relationship: bdayRow.relationship,
      notes: bdayRow.notes || '',
      leadDays: Number(bdayRow.lead_days ?? 1),
      soundAlert: Boolean(bdayRow.sound_alert),
      soundType: bdayRow.sound_type || 'celestial_harp',
      calendarEventId: bdayRow.calendar_event_id || undefined,
      contactId: bdayRow.contact_id || undefined,
      wishedYear: bdayRow.wished_year ? Number(bdayRow.wished_year) : undefined,
      createdAt: bdayRow.created_at,
      updatedAt: bdayRow.updated_at
    };
  }

  return {
    events: linkedEvents,
    notes: linkedNotes,
    birthday: linkedBirthday
  };
}

// --- Subscriptions DAO Operations ---

export function getSubscriptions(): SubscriptionItem[] {
  const rows = db.prepare('SELECT * FROM subscriptions ORDER BY next_billing_date ASC, name ASC').all() as any[];
  return rows.map(r => ({
    id: r.id,
    name: r.name,
    vendor: r.vendor || undefined,
    cost: Number(r.cost || 0),
    currency: r.currency || 'USD',
    billingCycle: r.billing_cycle as any,
    nextBillingDate: r.next_billing_date,
    startDate: r.start_date || undefined,
    status: r.status as any,
    category: r.category as any,
    autoRenew: Boolean(r.auto_renew),
    cancelBeforeRenewal: Boolean(r.cancel_before_renewal),
    attentionDate: r.attention_date || undefined,
    attentionNote: r.attention_note || undefined,
    reminderDays: Number(r.reminder_days ?? 3),
    paymentMethod: r.payment_method || undefined,
    url: r.url || undefined,
    notes: r.notes || undefined,
    color: r.color || '#6366F1',
    calendarEventId: r.calendar_event_id || undefined,
    createdAt: r.created_at,
    updatedAt: r.updated_at
  }));
}

export function saveSubscription(sub: SubscriptionItem): SubscriptionItem {
  const now = new Date().toISOString();
  const id = sub.id || `sub-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;

  const stmt = db.prepare(`
    INSERT INTO subscriptions (
      id, name, vendor, cost, currency, billing_cycle, next_billing_date, start_date,
      status, category, auto_renew, cancel_before_renewal, attention_date, attention_note,
      reminder_days, payment_method, url, notes, color,
      calendar_event_id, created_at, updated_at
    )
    VALUES (
      @id, @name, @vendor, @cost, @currency, @billingCycle, @nextBillingDate, @startDate,
      @status, @category, @autoRenewInt, @cancelBeforeRenewalInt, @attentionDate, @attentionNote,
      @reminderDays, @paymentMethod, @url, @notes, @color,
      @calendarEventId, @createdAt, @updatedAt
    )
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      vendor = excluded.vendor,
      cost = excluded.cost,
      currency = excluded.currency,
      billing_cycle = excluded.billing_cycle,
      next_billing_date = excluded.next_billing_date,
      start_date = excluded.start_date,
      status = excluded.status,
      category = excluded.category,
      auto_renew = excluded.auto_renew,
      cancel_before_renewal = excluded.cancel_before_renewal,
      attention_date = excluded.attention_date,
      attention_note = excluded.attention_note,
      reminder_days = excluded.reminder_days,
      payment_method = excluded.payment_method,
      url = excluded.url,
      notes = excluded.notes,
      color = excluded.color,
      calendar_event_id = excluded.calendar_event_id,
      updated_at = excluded.updated_at
  `);

  const resolved: SubscriptionItem = {
    ...sub,
    id,
    name: sub.name || 'Untitled Subscription',
    cost: Number(sub.cost || 0),
    currency: sub.currency || 'USD',
    billingCycle: sub.billingCycle || 'monthly',
    nextBillingDate: sub.nextBillingDate || now.split('T')[0],
    status: sub.status || 'active',
    category: sub.category || 'software',
    autoRenew: sub.autoRenew !== undefined ? Boolean(sub.autoRenew) : true,
    cancelBeforeRenewal: Boolean(sub.cancelBeforeRenewal),
    attentionDate: sub.attentionDate?.trim() ? sub.attentionDate.trim() : undefined,
    attentionNote: sub.attentionNote?.trim() ? sub.attentionNote.trim() : undefined,
    reminderDays: sub.reminderDays !== undefined ? Number(sub.reminderDays) : 3,
    color: sub.color || '#6366F1',
    createdAt: sub.createdAt || now,
    updatedAt: now
  };

  stmt.run({
    id: resolved.id,
    name: resolved.name,
    vendor: resolved.vendor || null,
    cost: resolved.cost,
    currency: resolved.currency,
    billingCycle: resolved.billingCycle,
    nextBillingDate: resolved.nextBillingDate,
    startDate: resolved.startDate || null,
    status: resolved.status,
    category: resolved.category,
    autoRenewInt: resolved.autoRenew ? 1 : 0,
    cancelBeforeRenewalInt: resolved.cancelBeforeRenewal ? 1 : 0,
    attentionDate: resolved.attentionDate || null,
    attentionNote: resolved.attentionNote || null,
    reminderDays: resolved.reminderDays,
    paymentMethod: resolved.paymentMethod || null,
    url: resolved.url || null,
    notes: resolved.notes || null,
    color: resolved.color || '#6366F1',
    calendarEventId: resolved.calendarEventId || null,
    createdAt: resolved.createdAt,
    updatedAt: resolved.updatedAt
  });

  return resolved;
}

export function deleteSubscription(id: string): void {
  db.prepare('DELETE FROM subscriptions WHERE id = ?').run(id);
}

export function renewSubscription(id: string): SubscriptionItem | null {
  const existing = getSubscriptions().find(s => s.id === id);
  if (!existing) return null;

  const [y, m, d] = existing.nextBillingDate.split('-').map(Number);
  const nextDate = new Date(y, (m || 1) - 1, d || 1);

  if (existing.billingCycle === 'weekly') {
    nextDate.setDate(nextDate.getDate() + 7);
  } else if (existing.billingCycle === 'monthly') {
    nextDate.setMonth(nextDate.getMonth() + 1);
  } else if (existing.billingCycle === 'quarterly') {
    nextDate.setMonth(nextDate.getMonth() + 3);
  } else if (existing.billingCycle === 'yearly') {
    nextDate.setFullYear(nextDate.getFullYear() + 1);
  }

  const yyyy = nextDate.getFullYear();
  const mm = String(nextDate.getMonth() + 1).padStart(2, '0');
  const dd = String(nextDate.getDate()).padStart(2, '0');

  return saveSubscription({
    ...existing,
    status: existing.status === 'trial' ? 'active' : existing.status,
    nextBillingDate: `${yyyy}-${mm}-${dd}`
  });
}

// --- Projects, Work Chunks & Chunked Project Tasks DAO Operations ---

export function getProjects(): ProjectItem[] {
  const rows = db.prepare('SELECT * FROM projects ORDER BY due_date ASC, name ASC').all() as any[];
  return rows.map(r => {
    let parsedObjectives: string[] | undefined;
    try {
      const obj = r.objectives ? JSON.parse(r.objectives) : [];
      if (Array.isArray(obj) && obj.length > 0) {
        parsedObjectives = obj.map((s: unknown) => String(s)).filter(Boolean);
      }
    } catch {}
    const hasDeadline =
      r.has_deadline === undefined || r.has_deadline === null
        ? Boolean(r.due_date)
        : Boolean(r.has_deadline);
    return {
      id: r.id,
      name: r.name,
      description: r.description || undefined,
      objectives: parsedObjectives,
      color: r.color || '#6366F1',
      status: r.status as any,
      priority: r.priority as any,
      isFreeform: r.is_freeform !== undefined && r.is_freeform !== null ? Boolean(r.is_freeform) : undefined,
      hasDeadline,
      startDate: r.start_date,
      initialDueDate: r.initial_due_date || undefined,
      initialDueTime: r.initial_due_time || undefined,
      dueDate: hasDeadline && r.due_date ? r.due_date : undefined,
      dueTime: hasDeadline && r.due_time ? r.due_time : undefined,
      reminderDays: Number(r.reminder_days ?? 2),
      nearDeadlineMinutes:
        r.near_deadline_minutes !== null && r.near_deadline_minutes !== undefined
          ? Number(r.near_deadline_minutes)
          : undefined,
      soundAlert: Boolean(r.sound_alert),
      soundType: (r.sound_type || 'executive_alert') as any,
      actualStartAt: r.actual_start_at || undefined,
      elapsedSeconds:
        r.elapsed_seconds !== null && r.elapsed_seconds !== undefined
          ? Math.max(0, Number(r.elapsed_seconds))
          : undefined,
      timerStartedAtMs:
        r.timer_started_at_ms !== null && r.timer_started_at_ms !== undefined
          ? Number(r.timer_started_at_ms)
          : undefined,
      archived: Boolean(r.archived),
      archivedAt: r.archived_at || undefined,
      completedAt: r.completed_at || undefined,
      reopenedAt: r.reopened_at || undefined,
      createdAt: r.created_at,
      updatedAt: r.updated_at
    };
  });
}

export function saveProject(proj: ProjectItem): ProjectItem {
  const now = new Date().toISOString();
  const id = proj.id || `proj-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
  const todayStr = now.split('T')[0];
  const cleanObjectives =
    Array.isArray(proj.objectives) && proj.objectives.length > 0
      ? proj.objectives.slice(0, 20).map(s => String(s).trim().slice(0, 300)).filter(Boolean)
      : undefined;

  const isArchived = Boolean(proj.archived);
  const nextStatus = proj.status || 'active';
  const hasDeadline =
    proj.hasDeadline !== undefined ? Boolean(proj.hasDeadline) : Boolean(proj.dueDate);
  const resolvedDueDate = hasDeadline ? (proj.dueDate?.trim() || todayStr) : undefined;
  const resolvedDueTime = hasDeadline ? (proj.dueTime?.trim() || undefined) : undefined;
  const resolvedTimerStart =
    nextStatus !== 'completed' && !isArchived && proj.timerStartedAtMs !== undefined
      ? Math.round(Number(proj.timerStartedAtMs))
      : undefined;

  const resolved: ProjectItem = {
    ...proj,
    id,
    name: proj.name?.trim() || 'Untitled Project',
    description: proj.description?.trim() || undefined,
    objectives: cleanObjectives,
    color: proj.color || '#6366F1',
    status: nextStatus,
    priority: proj.priority || 'medium',
    isFreeform: proj.isFreeform !== undefined ? Boolean(proj.isFreeform) : undefined,
    hasDeadline,
    startDate: proj.startDate || todayStr,
    initialDueDate: proj.initialDueDate?.trim() || undefined,
    initialDueTime: proj.initialDueTime?.trim() || undefined,
    dueDate: resolvedDueDate,
    dueTime: resolvedDueTime,
    reminderDays: proj.reminderDays !== undefined ? Number(proj.reminderDays) : 2,
    nearDeadlineMinutes:
      hasDeadline && proj.nearDeadlineMinutes !== undefined && Number.isFinite(proj.nearDeadlineMinutes)
        ? Math.max(0, Math.round(Number(proj.nearDeadlineMinutes)))
        : undefined,
    soundAlert: proj.soundAlert !== undefined ? Boolean(proj.soundAlert) : true,
    soundType: proj.soundType || 'executive_alert',
    actualStartAt: proj.actualStartAt?.trim() || undefined,
    elapsedSeconds:
      proj.elapsedSeconds !== undefined && Number.isFinite(proj.elapsedSeconds)
        ? Math.max(0, Math.round(Number(proj.elapsedSeconds)))
        : undefined,
    timerStartedAtMs: resolvedTimerStart,
    archived: isArchived,
    archivedAt: isArchived ? (proj.archivedAt || now) : undefined,
    completedAt: nextStatus === 'completed' ? (proj.completedAt || now) : undefined,
    reopenedAt: proj.reopenedAt?.trim() || undefined,
    createdAt: proj.createdAt || now,
    updatedAt: now
  };

  db.prepare(`
    INSERT INTO projects (
      id, name, description, objectives, color, status, priority, is_freeform, has_deadline, start_date,
      initial_due_date, initial_due_time, due_date, due_time,
      reminder_days, near_deadline_minutes, sound_alert, sound_type,
      actual_start_at, elapsed_seconds, timer_started_at_ms,
      archived, archived_at, completed_at, reopened_at, created_at, updated_at
    )
    VALUES (
      @id, @name, @description, @objectives, @color, @status, @priority, @isFreeformInt, @hasDeadlineInt, @startDate,
      @initialDueDate, @initialDueTime, @dueDate, @dueTime,
      @reminderDays, @nearDeadlineMinutes, @soundAlertInt, @soundType,
      @actualStartAt, @elapsedSeconds, @timerStartedAtMs,
      @archivedInt, @archivedAt, @completedAt, @reopenedAt, @createdAt, @updatedAt
    )
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      description = excluded.description,
      objectives = excluded.objectives,
      color = excluded.color,
      status = excluded.status,
      priority = excluded.priority,
      is_freeform = excluded.is_freeform,
      has_deadline = excluded.has_deadline,
      start_date = excluded.start_date,
      initial_due_date = excluded.initial_due_date,
      initial_due_time = excluded.initial_due_time,
      due_date = excluded.due_date,
      due_time = excluded.due_time,
      reminder_days = excluded.reminder_days,
      near_deadline_minutes = excluded.near_deadline_minutes,
      sound_alert = excluded.sound_alert,
      sound_type = excluded.sound_type,
      actual_start_at = excluded.actual_start_at,
      elapsed_seconds = excluded.elapsed_seconds,
      timer_started_at_ms = excluded.timer_started_at_ms,
      archived = excluded.archived,
      archived_at = excluded.archived_at,
      completed_at = excluded.completed_at,
      reopened_at = excluded.reopened_at,
      updated_at = excluded.updated_at
  `).run({
    id: resolved.id,
    name: resolved.name,
    description: resolved.description || null,
    objectives: JSON.stringify(resolved.objectives || []),
    color: resolved.color,
    status: resolved.status,
    priority: resolved.priority,
    isFreeformInt: resolved.isFreeform ? 1 : 0,
    hasDeadlineInt: resolved.hasDeadline !== false ? 1 : 0,
    startDate: resolved.startDate,
    initialDueDate: resolved.initialDueDate || null,
    initialDueTime: resolved.initialDueTime || null,
    dueDate: resolved.dueDate || '',
    dueTime: resolved.dueTime || null,
    reminderDays: resolved.reminderDays,
    nearDeadlineMinutes: resolved.nearDeadlineMinutes ?? null,
    soundAlertInt: resolved.soundAlert ? 1 : 0,
    soundType: resolved.soundType,
    actualStartAt: resolved.actualStartAt || null,
    elapsedSeconds: resolved.elapsedSeconds ?? 0,
    timerStartedAtMs: resolved.timerStartedAtMs ?? null,
    archivedInt: resolved.archived ? 1 : 0,
    archivedAt: resolved.archivedAt || null,
    completedAt: resolved.completedAt || null,
    reopenedAt: resolved.reopenedAt || null,
    createdAt: resolved.createdAt,
    updatedAt: resolved.updatedAt
  });

  return resolved;
}

export function deleteProject(id: string): void {
  db.prepare('DELETE FROM project_tasks WHERE project_id = ?').run(id);
  db.prepare('DELETE FROM work_chunks WHERE project_id = ?').run(id);
  db.prepare('DELETE FROM projects WHERE id = ?').run(id);
}

export function getWorkChunks(projectId?: string): WorkChunkItem[] {
  const rows = projectId
    ? (db.prepare('SELECT * FROM work_chunks WHERE project_id = ? ORDER BY sort_order ASC, start_date ASC, created_at ASC').all(projectId) as any[])
    : (db.prepare('SELECT * FROM work_chunks ORDER BY sort_order ASC, start_date ASC, created_at ASC').all() as any[]);

  return rows.map(r => {
    let dependencies: string[] | undefined;
    try {
      const parsed = r.dependencies ? JSON.parse(r.dependencies) : [];
      if (Array.isArray(parsed) && parsed.length > 0) {
        dependencies = parsed.map((d: unknown) => String(d)).filter(Boolean);
      }
    } catch {}
    return {
      id: r.id,
      projectId: r.project_id,
      title: r.title,
      description: r.description || undefined,
      status: (r.status || 'todo') as any,
      priority: (r.priority || 'medium') as any,
      startDate: r.start_date,
      targetEndDate: r.target_end_date,
      dependencies,
      sortOrder: Number(r.sort_order ?? 0),
      createdAt: r.created_at,
      updatedAt: r.updated_at
    };
  });
}

export function saveWorkChunk(chunk: WorkChunkItem): WorkChunkItem {
  const now = new Date().toISOString();
  const id = chunk.id || `wchk-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
  const todayStr = now.split('T')[0];
  const cleanDeps =
    Array.isArray(chunk.dependencies) && chunk.dependencies.length > 0
      ? Array.from(new Set(chunk.dependencies.map(d => String(d).trim()).filter(d => d && d !== id))).slice(0, 30)
      : undefined;

  const resolved: WorkChunkItem = {
    ...chunk,
    id,
    projectId: chunk.projectId,
    title: chunk.title?.trim().slice(0, 200) || 'Untitled Work Chunk',
    description: chunk.description?.trim().slice(0, 5000) || undefined,
    status: chunk.status || 'todo',
    priority: chunk.priority || 'medium',
    startDate: chunk.startDate || todayStr,
    targetEndDate: chunk.targetEndDate || chunk.startDate || todayStr,
    dependencies: cleanDeps,
    sortOrder: Number.isFinite(Number(chunk.sortOrder)) ? Math.round(Number(chunk.sortOrder)) : 0,
    createdAt: chunk.createdAt || now,
    updatedAt: now
  };

  db.prepare(`
    INSERT INTO work_chunks (
      id, project_id, title, description, status, priority, start_date, target_end_date,
      dependencies, sort_order, created_at, updated_at
    )
    VALUES (
      @id, @projectId, @title, @description, @status, @priority, @startDate, @targetEndDate,
      @dependencies, @sortOrder, @createdAt, @updatedAt
    )
    ON CONFLICT(id) DO UPDATE SET
      project_id = excluded.project_id,
      title = excluded.title,
      description = excluded.description,
      status = excluded.status,
      priority = excluded.priority,
      start_date = excluded.start_date,
      target_end_date = excluded.target_end_date,
      dependencies = excluded.dependencies,
      sort_order = excluded.sort_order,
      updated_at = excluded.updated_at
  `).run({
    id: resolved.id,
    projectId: resolved.projectId,
    title: resolved.title,
    description: resolved.description || null,
    status: resolved.status,
    priority: resolved.priority,
    startDate: resolved.startDate,
    targetEndDate: resolved.targetEndDate,
    dependencies: JSON.stringify(resolved.dependencies || []),
    sortOrder: resolved.sortOrder,
    createdAt: resolved.createdAt,
    updatedAt: resolved.updatedAt
  });

  return resolved;
}

export function reorderWorkChunksSqlite(items: Array<{ id: string; sortOrder: number }>): void {
  const now = new Date().toISOString();
  const stmt = db.prepare('UPDATE work_chunks SET sort_order = ?, updated_at = ? WHERE id = ?');
  const tx = db.transaction((list: Array<{ id: string; sortOrder: number }>) => {
    for (const item of list) {
      stmt.run(Math.round(Number(item.sortOrder || 0)), now, item.id);
    }
  });
  tx(items);
}

export function deleteWorkChunk(id: string): void {
  const tx = db.transaction(() => {
    db.prepare('DELETE FROM project_tasks WHERE work_chunk_id = ?').run(id);
    db.prepare('DELETE FROM work_chunks WHERE id = ?').run(id);
  });
  tx();
}

export function getProjectTasks(projectId?: string): ProjectTaskItem[] {
  const rows = projectId
    ? (db.prepare('SELECT * FROM project_tasks WHERE project_id = ? ORDER BY order_index ASC, scheduled_date ASC, scheduled_time ASC').all(projectId) as any[])
    : (db.prepare('SELECT * FROM project_tasks ORDER BY order_index ASC, scheduled_date ASC, scheduled_time ASC').all() as any[]);

  return rows.map(r => {
    let subtasks: ProjectSubtaskItem[] | undefined;
    try {
      const parsed = r.subtasks ? JSON.parse(r.subtasks) : [];
      if (Array.isArray(parsed) && parsed.length > 0) {
        subtasks = parsed
          .filter((s: any) => s && typeof s === 'object' && typeof s.title === 'string' && s.title.trim())
          .map((s: any, idx: number) => ({
            id: typeof s.id === 'string' && s.id ? s.id : `sub-${idx}-${r.id}`,
            title: String(s.title).trim().slice(0, 300),
            completed: Boolean(s.completed)
          }));
      }
    } catch {}
    return {
      id: r.id,
      projectId: r.project_id,
      workChunkId: r.work_chunk_id || undefined,
      title: r.title,
      description: r.description || undefined,
      phase: r.phase || 'General',
      status: r.status as any,
      priority: r.priority as any,
      scheduledDate: r.scheduled_date,
      scheduledTime: r.scheduled_time || '09:00',
      dueDate: r.due_date || undefined,
      dueTime: r.due_time || undefined,
      timeLimitMinutes: Number(r.time_limit_minutes ?? 30),
      elapsedSeconds: Number(r.elapsed_seconds ?? 0),
      timerStartedAtMs: r.timer_started_at_ms !== null && r.timer_started_at_ms !== undefined ? Number(r.timer_started_at_ms) : undefined,
      timeLimitAlerted: Boolean(r.time_limit_alerted),
      reminderMinutesBefore: Number(r.reminder_minutes_before ?? 15),
      orderIndex: Number(r.order_index ?? 0),
      subtasks,
      actualStartAt: r.actual_start_at || undefined,
      completedAt: r.completed_at || undefined,
      createdAt: r.created_at,
      updatedAt: r.updated_at
    };
  });
}

export function saveProjectTask(task: ProjectTaskItem): ProjectTaskItem {
  const now = new Date().toISOString();
  const id = task.id || `ptsk-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
  const todayStr = now.split('T')[0];
  const cleanSubtasks: ProjectSubtaskItem[] | undefined =
    Array.isArray(task.subtasks) && task.subtasks.length > 0
      ? task.subtasks
          .slice(0, 50)
          .filter(s => s && typeof s.title === 'string' && s.title.trim())
          .map((s, idx) => ({
            id: (s.id || `stsk-${idx}-${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128),
            title: s.title.trim().slice(0, 300),
            completed: Boolean(s.completed)
          }))
      : undefined;

  const resolved: ProjectTaskItem = {
    ...task,
    id,
    projectId: task.projectId,
    workChunkId: task.workChunkId?.trim() || undefined,
    title: task.title?.trim() || 'Untitled Task Chunk',
    description: task.description?.trim() || undefined,
    phase: task.phase?.trim() || 'Phase 1 · Execution',
    status: task.status || 'todo',
    priority: task.priority || 'medium',
    scheduledDate: task.scheduledDate || todayStr,
    scheduledTime: task.scheduledTime || '09:00',
    dueDate: task.dueDate?.trim() ? task.dueDate.trim() : undefined,
    dueTime: task.dueDate?.trim() && task.dueTime?.trim() ? task.dueTime.trim() : undefined,
    timeLimitMinutes: Math.max(1, Number(task.timeLimitMinutes ?? 30)),
    elapsedSeconds: Math.max(0, Number(task.elapsedSeconds ?? 0)),
    timerStartedAtMs: task.timerStartedAtMs,
    timeLimitAlerted: Boolean(task.timeLimitAlerted),
    reminderMinutesBefore: Math.max(0, Number(task.reminderMinutesBefore ?? 15)),
    orderIndex: Number(task.orderIndex ?? 0),
    subtasks: cleanSubtasks,
    actualStartAt: task.actualStartAt?.trim() ? task.actualStartAt.trim() : undefined,
    completedAt: task.status === 'done' ? (task.completedAt || now) : undefined,
    createdAt: task.createdAt || now,
    updatedAt: now
  };

  db.prepare(`
    INSERT INTO project_tasks (
      id, project_id, work_chunk_id, title, description, phase, status, priority,
      scheduled_date, scheduled_time, due_date, due_time,
      time_limit_minutes, elapsed_seconds, timer_started_at_ms, time_limit_alerted,
      reminder_minutes_before, order_index, subtasks, actual_start_at, completed_at, created_at, updated_at
    )
    VALUES (
      @id, @projectId, @workChunkId, @title, @description, @phase, @status, @priority,
      @scheduledDate, @scheduledTime, @dueDate, @dueTime,
      @timeLimitMinutes, @elapsedSeconds, @timerStartedAtMs, @timeLimitAlertedInt,
      @reminderMinutesBefore, @orderIndex, @subtasksJson, @actualStartAt, @completedAt, @createdAt, @updatedAt
    )
    ON CONFLICT(id) DO UPDATE SET
      project_id = excluded.project_id,
      work_chunk_id = excluded.work_chunk_id,
      title = excluded.title,
      description = excluded.description,
      phase = excluded.phase,
      status = excluded.status,
      priority = excluded.priority,
      scheduled_date = excluded.scheduled_date,
      scheduled_time = excluded.scheduled_time,
      due_date = excluded.due_date,
      due_time = excluded.due_time,
      time_limit_minutes = excluded.time_limit_minutes,
      elapsed_seconds = excluded.elapsed_seconds,
      timer_started_at_ms = excluded.timer_started_at_ms,
      time_limit_alerted = excluded.time_limit_alerted,
      reminder_minutes_before = excluded.reminder_minutes_before,
      order_index = excluded.order_index,
      subtasks = excluded.subtasks,
      actual_start_at = excluded.actual_start_at,
      completed_at = excluded.completed_at,
      updated_at = excluded.updated_at
  `).run({
    id: resolved.id,
    projectId: resolved.projectId,
    workChunkId: resolved.workChunkId || null,
    title: resolved.title,
    description: resolved.description || null,
    phase: resolved.phase,
    status: resolved.status,
    priority: resolved.priority,
    scheduledDate: resolved.scheduledDate,
    scheduledTime: resolved.scheduledTime,
    dueDate: resolved.dueDate || null,
    dueTime: resolved.dueTime || null,
    timeLimitMinutes: resolved.timeLimitMinutes,
    elapsedSeconds: resolved.elapsedSeconds,
    timerStartedAtMs: resolved.timerStartedAtMs ?? null,
    timeLimitAlertedInt: resolved.timeLimitAlerted ? 1 : 0,
    reminderMinutesBefore: resolved.reminderMinutesBefore,
    orderIndex: resolved.orderIndex,
    subtasksJson: JSON.stringify(resolved.subtasks || []),
    actualStartAt: resolved.actualStartAt || null,
    completedAt: resolved.completedAt || null,
    createdAt: resolved.createdAt,
    updatedAt: resolved.updatedAt
  });

  return resolved;
}

export function deleteProjectTask(id: string): void {
  db.prepare('DELETE FROM project_tasks WHERE id = ?').run(id);
}

export function syncAllowedUsersSqlite(
  entries: Array<{ email: string; enabled: boolean; role?: string }>
): void {
  const now = new Date().toISOString();
  const tx = db.transaction((items: Array<{ email: string; enabled: boolean; role?: string }>) => {
    db.prepare('DELETE FROM allowed_users').run();
    const insert = db.prepare(
      'INSERT INTO allowed_users (email, enabled, role, updated_at) VALUES (?, ?, ?, ?)'
    );
    for (const item of items) {
      const normalized = (item.email || '').trim().toLowerCase();
      if (!normalized) continue;
      insert.run(
        normalized,
        item.enabled ? 1 : 0,
        item.role === 'super_admin' ? 'super_admin' : 'user',
        now
      );
    }
    db.prepare(
      "INSERT INTO system_meta (key, value) VALUES ('allowlist_synced', '1') ON CONFLICT(key) DO UPDATE SET value = '1'"
    ).run();
  });
  tx(entries);
}

export function hasSyncedAllowlistSqlite(): boolean {
  const row = db.prepare("SELECT value FROM system_meta WHERE key = 'allowlist_synced'").get() as
    | { value?: string }
    | undefined;
  return row?.value === '1';
}

export function isEmailAllowedSqlite(email: string): boolean {
  const normalized = (email || '').trim().toLowerCase();
  if (!normalized) return false;
  const row = db
    .prepare('SELECT enabled FROM allowed_users WHERE email = ?')
    .get(normalized) as { enabled?: number } | undefined;
  return row?.enabled === 1;
}

export function clearAllowedUsersSqlite(): void {
  const tx = db.transaction(() => {
    db.prepare('DELETE FROM allowed_users').run();
    db.prepare("DELETE FROM system_meta WHERE key = 'allowlist_synced'").run();
  });
  tx();
}

export interface SqliteSuperAdminAuthRecord {
  username: string;
  passwordHash: string;
  passwordSalt: string;
  initialized: boolean;
  passwordChangedAt: string;
  createdAt: string;
  updatedAt: string;
}

export function getSuperAdminAuthRecord(): SqliteSuperAdminAuthRecord | null {
  const row = db
    .prepare(
      'SELECT username, password_hash, password_salt, initialized, password_changed_at, created_at, updated_at FROM super_admin_auth WHERE id = ?'
    )
    .get('super_admin') as
    | {
        username: string;
        password_hash: string;
        password_salt: string;
        initialized: number;
        password_changed_at: string;
        created_at: string;
        updated_at: string;
      }
    | undefined;

  if (!row) return null;
  return {
    username: row.username,
    passwordHash: row.password_hash,
    passwordSalt: row.password_salt,
    initialized: row.initialized === 1,
    passwordChangedAt: row.password_changed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export function bootstrapSuperAdminAuth(
  username: string,
  passwordHash: string,
  passwordSalt: string
): SqliteSuperAdminAuthRecord {
  const now = new Date().toISOString();
  const cleanUser = username.trim().slice(0, 64) || 'superadmin';
  const tx = db.transaction(() => {
    const existing = db
      .prepare('SELECT COUNT(*) as cnt FROM super_admin_auth')
      .get() as { cnt: number };
    if (existing.cnt > 0) {
      throw new Error('ALREADY_INITIALIZED');
    }
    db.prepare(
      `INSERT INTO super_admin_auth (
        id, username, password_hash, password_salt, initialized, password_changed_at, created_at, updated_at
      ) VALUES ('super_admin', ?, ?, ?, 1, ?, ?, ?)`
    ).run(cleanUser, passwordHash, passwordSalt, now, now, now);
  });
  tx();
  return {
    username: cleanUser,
    passwordHash,
    passwordSalt,
    initialized: true,
    passwordChangedAt: now,
    createdAt: now,
    updatedAt: now
  };
}

export function saveSuperAdminAuth(
  username: string,
  passwordHash: string,
  passwordSalt: string
): SqliteSuperAdminAuthRecord {
  const now = new Date().toISOString();
  const cleanUser = username.trim().slice(0, 64) || 'superadmin';
  const existing = getSuperAdminAuthRecord();
  const createdAt = existing?.createdAt || now;

  db.prepare(
    `INSERT INTO super_admin_auth (
      id, username, password_hash, password_salt, initialized, password_changed_at, created_at, updated_at
    ) VALUES ('super_admin', ?, ?, ?, 1, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      username = excluded.username,
      password_hash = excluded.password_hash,
      password_salt = excluded.password_salt,
      initialized = 1,
      password_changed_at = excluded.password_changed_at,
      updated_at = excluded.updated_at`
  ).run(cleanUser, passwordHash, passwordSalt, now, createdAt, now);

  return {
    username: cleanUser,
    passwordHash,
    passwordSalt,
    initialized: true,
    passwordChangedAt: now,
    createdAt,
    updatedAt: now
  };
}

export function resetSuperAdminAuth(clearAllowlist = false): void {
  const tx = db.transaction(() => {
    db.prepare('DELETE FROM super_admin_auth').run();
    db.prepare("DELETE FROM system_meta WHERE key = 'maintenance_mode'").run();
    if (clearAllowlist) {
      db.prepare('DELETE FROM allowed_users').run();
      db.prepare("DELETE FROM system_meta WHERE key = 'allowlist_synced'").run();
    }
  });
  tx();
}

export interface SqliteAllowedUserRecord {
  id: string;
  ownerId: string;
  email: string;
  role: 'user' | 'super_admin';
  enabled: boolean;
  notes?: string;
  addedBy: string;
  firebaseUid?: string;
  lastSeenAt?: string;
  createdAt: string;
  updatedAt: string;
}

export function getAllowedUsersSqlite(): SqliteAllowedUserRecord[] {
  const rows = db
    .prepare('SELECT email, enabled, role, notes, added_by, firebase_uid, last_seen_at, created_at, updated_at FROM allowed_users ORDER BY role DESC, email ASC')
    .all() as Array<{
    email: string;
    enabled: number;
    role: string;
    notes: string | null;
    added_by: string | null;
    firebase_uid: string | null;
    last_seen_at: string | null;
    created_at: string | null;
    updated_at: string;
  }>;

  return rows.map(r => ({
    id: r.email,
    ownerId: 'super_admin',
    email: r.email,
    role: r.role === 'super_admin' ? 'super_admin' : 'user',
    enabled: r.enabled === 1,
    notes: r.notes || undefined,
    addedBy: r.added_by || 'superadmin',
    firebaseUid: r.firebase_uid || undefined,
    lastSeenAt: r.last_seen_at || undefined,
    createdAt: r.created_at || r.updated_at,
    updatedAt: r.updated_at
  }));
}

export function upsertAllowedUserSqlite(input: {
  email: string;
  role?: 'user' | 'super_admin';
  enabled?: boolean;
  notes?: string;
  addedBy?: string;
  firebaseUid?: string;
}): SqliteAllowedUserRecord {
  const normalized = input.email.trim().toLowerCase();
  const role: 'user' | 'super_admin' = input.role === 'super_admin' ? 'super_admin' : 'user';
  const enabled = input.enabled !== undefined ? Boolean(input.enabled) : true;
  const cleanNotes = input.notes ? input.notes.trim().slice(0, 500) : null;
  const cleanAddedBy = (input.addedBy || 'superadmin').trim().slice(0, 320) || 'superadmin';
  const cleanUid = input.firebaseUid ? input.firebaseUid.trim().slice(0, 128) : null;
  const now = new Date().toISOString();

  const tx = db.transaction(() => {
    const existing = db
      .prepare('SELECT created_at, firebase_uid, last_seen_at FROM allowed_users WHERE email = ?')
      .get(normalized) as { created_at?: string | null; firebase_uid?: string | null; last_seen_at?: string | null } | undefined;
    const createdAt = existing?.created_at || now;
    const resolvedUid = cleanUid || existing?.firebase_uid || null;

    db.prepare(
      `INSERT INTO allowed_users (email, enabled, role, notes, added_by, firebase_uid, last_seen_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(email) DO UPDATE SET
         enabled = excluded.enabled,
         role = excluded.role,
         notes = COALESCE(excluded.notes, allowed_users.notes),
         firebase_uid = COALESCE(excluded.firebase_uid, allowed_users.firebase_uid),
         updated_at = excluded.updated_at`
    ).run(normalized, enabled ? 1 : 0, role, cleanNotes, cleanAddedBy, resolvedUid, existing?.last_seen_at || null, createdAt, now);

    db.prepare(
      "INSERT INTO system_meta (key, value) VALUES ('allowlist_synced', '1') ON CONFLICT(key) DO UPDATE SET value = '1'"
    ).run();

    return { createdAt, resolvedUid, lastSeenAt: existing?.last_seen_at || undefined };
  });

  const result = tx();
  return {
    id: normalized,
    ownerId: 'super_admin',
    email: normalized,
    role,
    enabled,
    notes: cleanNotes || undefined,
    addedBy: cleanAddedBy,
    firebaseUid: result.resolvedUid || undefined,
    lastSeenAt: result.lastSeenAt,
    createdAt: result.createdAt,
    updatedAt: now
  };
}

export function recordUserFirebaseUidSqlite(email: string, firebaseUid: string): void {
  const normalized = email.trim().toLowerCase();
  const cleanUid = firebaseUid.trim().slice(0, 128);
  if (!normalized || !cleanUid) return;
  const now = new Date().toISOString();

  const tx = db.transaction(() => {
    db.prepare(
      'UPDATE allowed_users SET firebase_uid = ?, last_seen_at = ?, updated_at = ? WHERE email = ?'
    ).run(cleanUid, now, now, normalized);

    db.prepare(
      "UPDATE mobile_clients SET firebase_uid = COALESCE(NULLIF(firebase_uid, ''), ?), updated_at = ? WHERE user_email = ?"
    ).run(cleanUid, now, normalized);
  });
  tx();
}

export function toggleAllowedUserSqlite(email: string, enabled: boolean): SqliteAllowedUserRecord | null {
  const normalized = email.trim().toLowerCase();
  const now = new Date().toISOString();
  const res = db
    .prepare('UPDATE allowed_users SET enabled = ?, updated_at = ? WHERE email = ?')
    .run(enabled ? 1 : 0, now, normalized);
  if (res.changes === 0) return null;
  const rows = getAllowedUsersSqlite();
  return rows.find(r => r.email === normalized) || null;
}

export function deleteAllowedUserSqlite(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  const tx = db.transaction(() => {
    const res = db.prepare('DELETE FROM allowed_users WHERE email = ?').run(normalized);
    db.prepare(
      "INSERT INTO system_meta (key, value) VALUES ('allowlist_synced', '1') ON CONFLICT(key) DO UPDATE SET value = '1'"
    ).run();
    return res.changes > 0;
  });
  return tx();
}

export interface SqliteMobileClientRecord {
  id: string;
  label: string;
  platform: MobileClientPlatform;
  bundleId?: string;
  userEmail: string;
  firebaseUid?: string;
  keyPrefix: string;
  enabled: boolean;
  notes?: string;
  createdBy: string;
  lastUsedAt?: string;
  createdAt: string;
  updatedAt: string;
}

function hashMobileApiKey(rawKey: string): string {
  return crypto.createHash('sha256').update(rawKey, 'utf8').digest('hex');
}

function generateMobileApiKey(): { rawKey: string; keyPrefix: string; keyHash: string } {
  const rawKey = `tc_mob_${crypto.randomBytes(24).toString('hex')}`;
  const keyPrefix = rawKey.slice(0, 15);
  const keyHash = hashMobileApiKey(rawKey);
  return { rawKey, keyPrefix, keyHash };
}

function normalizePlatform(raw: unknown): MobileClientPlatform {
  if (raw === 'ios' || raw === 'android' || raw === 'flutter' || raw === 'react-native' || raw === 'other') {
    return raw;
  }
  return 'flutter';
}

export function getMobileClientsSqlite(): SqliteMobileClientRecord[] {
  const rows = db
    .prepare(
      `SELECT m.id, m.label, m.platform, m.bundle_id, m.user_email,
              COALESCE(NULLIF(m.firebase_uid, ''), a.firebase_uid) AS resolved_uid,
              m.key_prefix, m.enabled, m.notes, m.created_by, m.last_used_at, m.created_at, m.updated_at
       FROM mobile_clients m
       LEFT JOIN allowed_users a ON a.email = m.user_email
       ORDER BY m.created_at DESC`
    )
    .all() as Array<{
    id: string;
    label: string;
    platform: string;
    bundle_id: string | null;
    user_email: string;
    resolved_uid: string | null;
    key_prefix: string;
    enabled: number;
    notes: string | null;
    created_by: string;
    last_used_at: string | null;
    created_at: string;
    updated_at: string;
  }>;

  return rows.map(r => ({
    id: r.id,
    label: r.label,
    platform: normalizePlatform(r.platform),
    bundleId: r.bundle_id || undefined,
    userEmail: r.user_email,
    firebaseUid: r.resolved_uid || undefined,
    keyPrefix: r.key_prefix,
    enabled: r.enabled === 1,
    notes: r.notes || undefined,
    createdBy: r.created_by,
    lastUsedAt: r.last_used_at || undefined,
    createdAt: r.created_at,
    updatedAt: r.updated_at
  }));
}

export function createMobileClientSqlite(input: {
  label: string;
  platform?: MobileClientPlatform;
  bundleId?: string;
  userEmail: string;
  firebaseUid?: string;
  notes?: string;
  createdBy?: string;
}): { client: SqliteMobileClientRecord; apiKey: string } {
  const id = `mob-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  const label = input.label.trim().slice(0, 100);
  const platform = normalizePlatform(input.platform);
  const bundleId = input.bundleId ? input.bundleId.trim().slice(0, 200) : null;
  const userEmail = input.userEmail.trim().toLowerCase().slice(0, 320);
  const cleanNotes = input.notes ? input.notes.trim().slice(0, 500) : null;
  const createdBy = (input.createdBy || 'superadmin').trim().slice(0, 128) || 'superadmin';
  const now = new Date().toISOString();

  const knownUser = db
    .prepare('SELECT firebase_uid FROM allowed_users WHERE email = ?')
    .get(userEmail) as { firebase_uid?: string | null } | undefined;
  const resolvedUid = (input.firebaseUid ? input.firebaseUid.trim().slice(0, 128) : '') || knownUser?.firebase_uid || null;

  const { rawKey, keyPrefix, keyHash } = generateMobileApiKey();

  db.prepare(
    `INSERT INTO mobile_clients (
      id, label, platform, bundle_id, user_email, firebase_uid, key_prefix, key_hash, enabled, notes, created_by, last_used_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, NULL, ?, ?)`
  ).run(id, label, platform, bundleId, userEmail, resolvedUid, keyPrefix, keyHash, cleanNotes, createdBy, now, now);

  return {
    client: {
      id,
      label,
      platform,
      bundleId: bundleId || undefined,
      userEmail,
      firebaseUid: resolvedUid || undefined,
      keyPrefix,
      enabled: true,
      notes: cleanNotes || undefined,
      createdBy,
      createdAt: now,
      updatedAt: now
    },
    apiKey: rawKey
  };
}

export function updateMobileClientSqlite(
  id: string,
  patch: {
    enabled?: boolean;
    label?: string;
    platform?: MobileClientPlatform;
    bundleId?: string;
    userEmail?: string;
    firebaseUid?: string;
    notes?: string;
  }
): SqliteMobileClientRecord | null {
  const existing = db.prepare('SELECT * FROM mobile_clients WHERE id = ?').get(id) as {
    id: string;
    label: string;
    platform: string;
    bundle_id: string | null;
    user_email: string;
    firebase_uid: string | null;
    key_prefix: string;
    enabled: number;
    notes: string | null;
    created_by: string;
    last_used_at: string | null;
    created_at: string;
    updated_at: string;
  } | undefined;
  if (!existing) return null;

  const now = new Date().toISOString();
  const nextLabel = patch.label !== undefined ? patch.label.trim().slice(0, 100) || existing.label : existing.label;
  const nextPlatform = patch.platform !== undefined ? normalizePlatform(patch.platform) : normalizePlatform(existing.platform);
  const nextBundleId = patch.bundleId !== undefined ? (patch.bundleId.trim().slice(0, 200) || null) : existing.bundle_id;
  const nextEmail = patch.userEmail !== undefined ? patch.userEmail.trim().toLowerCase().slice(0, 320) : existing.user_email;
  const nextUid = patch.firebaseUid !== undefined ? (patch.firebaseUid.trim().slice(0, 128) || null) : existing.firebase_uid;
  const nextEnabled = patch.enabled !== undefined ? (patch.enabled ? 1 : 0) : existing.enabled;
  const nextNotes = patch.notes !== undefined ? (patch.notes.trim().slice(0, 500) || null) : existing.notes;

  db.prepare(
    `UPDATE mobile_clients
     SET label = ?, platform = ?, bundle_id = ?, user_email = ?, firebase_uid = ?, enabled = ?, notes = ?, updated_at = ?
     WHERE id = ?`
  ).run(nextLabel, nextPlatform, nextBundleId, nextEmail, nextUid, nextEnabled, nextNotes, now, id);

  return getMobileClientsSqlite().find(c => c.id === id) || null;
}

export function rotateMobileClientKeySqlite(id: string): { client: SqliteMobileClientRecord; apiKey: string } | null {
  const existing = getMobileClientsSqlite().find(c => c.id === id);
  if (!existing) return null;

  const { rawKey, keyPrefix, keyHash } = generateMobileApiKey();
  const now = new Date().toISOString();

  db.prepare(
    'UPDATE mobile_clients SET key_prefix = ?, key_hash = ?, updated_at = ? WHERE id = ?'
  ).run(keyPrefix, keyHash, now, id);

  const updated = getMobileClientsSqlite().find(c => c.id === id)!;
  return { client: updated, apiKey: rawKey };
}

export function deleteMobileClientSqlite(id: string): boolean {
  const res = db.prepare('DELETE FROM mobile_clients WHERE id = ?').run(id);
  return res.changes > 0;
}

export function verifyMobileClientKeySqlite(rawKey: string): SqliteMobileClientRecord | null {
  const trimmed = rawKey.trim();
  if (!trimmed || trimmed.length < 20 || trimmed.length > 256 || !trimmed.startsWith('tc_mob_')) {
    return null;
  }

  const candidateHash = hashMobileApiKey(trimmed);
  const candidatePrefix = trimmed.slice(0, 15);
  const rows = db
    .prepare(
      `SELECT m.id, m.label, m.platform, m.bundle_id, m.user_email,
              COALESCE(NULLIF(m.firebase_uid, ''), a.firebase_uid) AS resolved_uid,
              m.key_prefix, m.key_hash, m.enabled, m.notes, m.created_by, m.last_used_at, m.created_at, m.updated_at
       FROM mobile_clients m
       LEFT JOIN allowed_users a ON a.email = m.user_email
       WHERE m.key_prefix = ?`
    )
    .all(candidatePrefix) as Array<{
    id: string;
    label: string;
    platform: string;
    bundle_id: string | null;
    user_email: string;
    resolved_uid: string | null;
    key_prefix: string;
    key_hash: string;
    enabled: number;
    notes: string | null;
    created_by: string;
    last_used_at: string | null;
    created_at: string;
    updated_at: string;
  }>;

  const candBuf = Buffer.from(candidateHash, 'utf8');
  for (const r of rows) {
    const storedBuf = Buffer.from(r.key_hash, 'utf8');
    if (candBuf.length === storedBuf.length && crypto.timingSafeEqual(candBuf, storedBuf)) {
      const now = new Date().toISOString();
      db.prepare('UPDATE mobile_clients SET last_used_at = ? WHERE id = ?').run(now, r.id);
      return {
        id: r.id,
        label: r.label,
        platform: normalizePlatform(r.platform),
        bundleId: r.bundle_id || undefined,
        userEmail: r.user_email,
        firebaseUid: r.resolved_uid || undefined,
        keyPrefix: r.key_prefix,
        enabled: r.enabled === 1,
        notes: r.notes || undefined,
        createdBy: r.created_by,
        lastUsedAt: now,
        createdAt: r.created_at,
        updatedAt: r.updated_at
      };
    }
  }
  return null;
}

const DEFAULT_MAINTENANCE_MESSAGE =
  'timecrocs is currently undergoing scheduled maintenance. Please check back shortly.';

export function getMaintenanceConfigSqlite(): MaintenanceConfig {
  const row = db
    .prepare("SELECT value FROM system_meta WHERE key = 'maintenance_mode'")
    .get() as { value?: string } | undefined;

  if (!row?.value) {
    return {
      enabled: false,
      message: DEFAULT_MAINTENANCE_MESSAGE,
      updatedAt: new Date(0).toISOString()
    };
  }

  try {
    const parsed = JSON.parse(row.value) as Partial<MaintenanceConfig>;
    return {
      enabled: Boolean(parsed.enabled),
      message:
        typeof parsed.message === 'string' && parsed.message.trim()
          ? parsed.message.trim().slice(0, 500)
          : DEFAULT_MAINTENANCE_MESSAGE,
      estimatedReturn:
        typeof parsed.estimatedReturn === 'string' && parsed.estimatedReturn.trim()
          ? parsed.estimatedReturn.trim().slice(0, 120)
          : undefined,
      updatedAt: typeof parsed.updatedAt === 'string' && parsed.updatedAt ? parsed.updatedAt : new Date().toISOString(),
      updatedBy:
        typeof parsed.updatedBy === 'string' && parsed.updatedBy.trim()
          ? parsed.updatedBy.trim().slice(0, 64)
          : undefined
    };
  } catch {
    return {
      enabled: false,
      message: DEFAULT_MAINTENANCE_MESSAGE,
      updatedAt: new Date(0).toISOString()
    };
  }
}

export function saveMaintenanceConfigSqlite(input: {
  enabled: boolean;
  message?: string;
  estimatedReturn?: string;
  updatedBy?: string;
}): MaintenanceConfig {
  const now = new Date().toISOString();
  const existing = getMaintenanceConfigSqlite();
  const cleanMessage =
    typeof input.message === 'string'
      ? (input.message.trim().slice(0, 500) || DEFAULT_MAINTENANCE_MESSAGE)
      : existing.message;
  const cleanEstimated =
    typeof input.estimatedReturn === 'string'
      ? (input.estimatedReturn.trim().slice(0, 120) || undefined)
      : existing.estimatedReturn;
  const config: MaintenanceConfig = {
    enabled: Boolean(input.enabled),
    message: cleanMessage,
    estimatedReturn: cleanEstimated,
    updatedAt: now,
    updatedBy: input.updatedBy ? input.updatedBy.trim().slice(0, 64) : existing.updatedBy
  };

  db.prepare(
    "INSERT INTO system_meta (key, value) VALUES ('maintenance_mode', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  ).run(JSON.stringify(config));

  return config;
}

// --- Monthly Goals DAO Operations ---

export function getMonthlyGoals(): MonthlyGoalItem[] {
  const rows = db.prepare('SELECT * FROM monthly_goals ORDER BY year DESC, month ASC, created_at ASC').all() as any[];
  return rows.map(r => {
    let parsedMilestones: string[] | undefined;
    try {
      const m = r.milestones ? JSON.parse(r.milestones) : [];
      if (Array.isArray(m) && m.length > 0) parsedMilestones = m;
    } catch {}
    let parsedRatingLevels: string[] | undefined;
    try {
      const rl = r.rating_levels ? JSON.parse(r.rating_levels) : [];
      if (Array.isArray(rl) && rl.length > 0) parsedRatingLevels = rl;
    } catch {}
    return {
      id: r.id,
      year: Number(r.year),
      month: Number(r.month),
      title: r.title,
      description: r.description || undefined,
      richDescription: r.rich_description || undefined,
      sourceGoalId: r.source_goal_id || undefined,
      category: r.category as any,
      priority: r.priority as any,
      status: r.status as any,
      progress: Number(r.progress ?? 0),
      targetValue: r.target_value !== null && r.target_value !== undefined ? Number(r.target_value) : undefined,
      currentValue: r.current_value !== null && r.current_value !== undefined ? Number(r.current_value) : undefined,
      unit: r.unit || undefined,
      milestones: parsedMilestones,
      color: r.color || '#6366F1',
      company: r.company || undefined,
      seriesId: r.series_id || undefined,
      spanLabel: r.span_label || undefined,
      ratingScaleId: r.rating_scale_id || undefined,
      ratingScaleName: r.rating_scale_name || undefined,
      ratingMode: r.rating_mode || undefined,
      ratingMax: r.rating_max !== null && r.rating_max !== undefined ? Number(r.rating_max) : undefined,
      ratingLevels: parsedRatingLevels,
      ratingValue: r.rating_value !== null && r.rating_value !== undefined ? Number(r.rating_value) : undefined,
      ratingLabel: r.rating_label || undefined,
      completedAt: r.completed_at || undefined,
      createdAt: r.created_at,
      updatedAt: r.updated_at
    };
  });
}

export function saveMonthlyGoal(goal: MonthlyGoalItem): MonthlyGoalItem {
  const now = new Date().toISOString();
  const id = goal.id || `goal-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
  const status = goal.status || 'not_started';
  const progress = status === 'completed' ? 100 : Math.min(100, Math.max(0, Math.round(Number(goal.progress ?? 0))));
  const cleanLevels =
    Array.isArray(goal.ratingLevels) && goal.ratingLevels.length > 0
      ? goal.ratingLevels.slice(0, 20).map(s => String(s).trim().slice(0, 60)).filter(Boolean)
      : undefined;
  const resolved: MonthlyGoalItem = {
    ...goal,
    id,
    year: Math.min(2100, Math.max(2000, Math.round(Number(goal.year || new Date().getFullYear())))),
    month: Math.min(12, Math.max(1, Math.round(Number(goal.month || 1)))),
    title: goal.title?.trim() || 'Untitled Goal',
    description: goal.description?.trim() || undefined,
    richDescription: goal.richDescription?.trim() ? goal.richDescription.slice(0, 50000) : undefined,
    sourceGoalId: goal.sourceGoalId?.trim().slice(0, 128) || undefined,
    category: goal.category || 'personal',
    priority: goal.priority || 'medium',
    status,
    progress,
    targetValue: goal.targetValue !== undefined && goal.targetValue !== null ? Number(goal.targetValue) : undefined,
    currentValue: goal.currentValue !== undefined && goal.currentValue !== null ? Number(goal.currentValue) : undefined,
    unit: goal.unit?.trim() || undefined,
    milestones: Array.isArray(goal.milestones) && goal.milestones.length > 0 ? goal.milestones : undefined,
    color: goal.color || '#6366F1',
    company: goal.company?.trim().slice(0, 120) || undefined,
    seriesId: goal.seriesId?.trim().slice(0, 128) || undefined,
    spanLabel: goal.spanLabel?.trim().slice(0, 80) || undefined,
    ratingScaleId: goal.ratingScaleId?.trim().slice(0, 128) || undefined,
    ratingScaleName: goal.ratingScaleName?.trim().slice(0, 100) || undefined,
    ratingMode: goal.ratingMode || undefined,
    ratingMax:
      goal.ratingMax !== undefined && goal.ratingMax !== null
        ? Math.min(100, Math.max(2, Math.round(Number(goal.ratingMax))))
        : undefined,
    ratingLevels: cleanLevels,
    ratingValue:
      goal.ratingValue !== undefined && goal.ratingValue !== null
        ? Math.min(100, Math.max(0, Number(goal.ratingValue)))
        : undefined,
    ratingLabel: goal.ratingLabel?.trim().slice(0, 60) || undefined,
    completedAt: status === 'completed' ? (goal.completedAt || now) : undefined,
    createdAt: goal.createdAt || now,
    updatedAt: now
  };

  db.prepare(`
    INSERT INTO monthly_goals (
      id, year, month, title, description, rich_description, source_goal_id,
      category, priority, status, progress,
      target_value, current_value, unit, milestones, color, company, series_id, span_label,
      rating_scale_id, rating_scale_name, rating_mode, rating_max, rating_levels, rating_value, rating_label,
      completed_at, created_at, updated_at
    )
    VALUES (
      @id, @year, @month, @title, @description, @richDescription, @sourceGoalId,
      @category, @priority, @status, @progress,
      @targetValue, @currentValue, @unit, @milestones, @color, @company, @seriesId, @spanLabel,
      @ratingScaleId, @ratingScaleName, @ratingMode, @ratingMax, @ratingLevels, @ratingValue, @ratingLabel,
      @completedAt, @createdAt, @updatedAt
    )
    ON CONFLICT(id) DO UPDATE SET
      year = excluded.year,
      month = excluded.month,
      title = excluded.title,
      description = excluded.description,
      rich_description = excluded.rich_description,
      source_goal_id = excluded.source_goal_id,
      category = excluded.category,
      priority = excluded.priority,
      status = excluded.status,
      progress = excluded.progress,
      target_value = excluded.target_value,
      current_value = excluded.current_value,
      unit = excluded.unit,
      milestones = excluded.milestones,
      color = excluded.color,
      company = excluded.company,
      series_id = excluded.series_id,
      span_label = excluded.span_label,
      rating_scale_id = excluded.rating_scale_id,
      rating_scale_name = excluded.rating_scale_name,
      rating_mode = excluded.rating_mode,
      rating_max = excluded.rating_max,
      rating_levels = excluded.rating_levels,
      rating_value = excluded.rating_value,
      rating_label = excluded.rating_label,
      completed_at = excluded.completed_at,
      updated_at = excluded.updated_at
  `).run({
    id: resolved.id,
    year: resolved.year,
    month: resolved.month,
    title: resolved.title,
    description: resolved.description || null,
    richDescription: resolved.richDescription || null,
    sourceGoalId: resolved.sourceGoalId || null,
    category: resolved.category,
    priority: resolved.priority,
    status: resolved.status,
    progress: resolved.progress,
    targetValue: resolved.targetValue ?? null,
    currentValue: resolved.currentValue ?? null,
    unit: resolved.unit || null,
    milestones: JSON.stringify(resolved.milestones || []),
    color: resolved.color || '#6366F1',
    company: resolved.company || null,
    seriesId: resolved.seriesId || null,
    spanLabel: resolved.spanLabel || null,
    ratingScaleId: resolved.ratingScaleId || null,
    ratingScaleName: resolved.ratingScaleName || null,
    ratingMode: resolved.ratingMode || null,
    ratingMax: resolved.ratingMax ?? null,
    ratingLevels: resolved.ratingLevels ? JSON.stringify(resolved.ratingLevels) : null,
    ratingValue: resolved.ratingValue ?? null,
    ratingLabel: resolved.ratingLabel || null,
    completedAt: resolved.completedAt || null,
    createdAt: resolved.createdAt,
    updatedAt: resolved.updatedAt
  });

  return resolved;
}

export function deleteMonthlyGoal(id: string): void {
  db.prepare('DELETE FROM monthly_goals WHERE id = ?').run(id);
}

// --- Custom Rating Scales DAO Operations ---

export function getRatingScales(): RatingScaleItem[] {
  const rows = db.prepare('SELECT * FROM rating_scales ORDER BY created_at ASC').all() as any[];
  return rows.map(r => {
    let levels: string[] = [];
    try {
      const parsed = r.levels ? JSON.parse(r.levels) : [];
      if (Array.isArray(parsed)) levels = parsed.map((x: unknown) => String(x));
    } catch {}
    return {
      id: r.id,
      name: r.name,
      mode: (r.mode as any) || 'stars',
      maxValue: Number(r.max_value ?? 5),
      levels,
      createdAt: r.created_at,
      updatedAt: r.updated_at
    };
  });
}

export function saveRatingScale(scale: RatingScaleItem): RatingScaleItem {
  const now = new Date().toISOString();
  const id = scale.id || `rscale-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
  const cleanLevels = Array.isArray(scale.levels)
    ? scale.levels.slice(0, 20).map(s => String(s).trim().slice(0, 60)).filter(Boolean)
    : [];
  const resolved: RatingScaleItem = {
    id,
    name: scale.name?.trim().slice(0, 100) || 'Custom Scale',
    mode: scale.mode || 'stars',
    maxValue: Math.min(100, Math.max(2, Math.round(Number(scale.maxValue || 5)))),
    levels: cleanLevels,
    createdAt: scale.createdAt || now,
    updatedAt: now
  };

  db.prepare(`
    INSERT INTO rating_scales (id, name, mode, max_value, levels, created_at, updated_at)
    VALUES (@id, @name, @mode, @maxValue, @levels, @createdAt, @updatedAt)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      mode = excluded.mode,
      max_value = excluded.max_value,
      levels = excluded.levels,
      updated_at = excluded.updated_at
  `).run({
    id: resolved.id,
    name: resolved.name,
    mode: resolved.mode,
    maxValue: resolved.maxValue,
    levels: JSON.stringify(resolved.levels),
    createdAt: resolved.createdAt,
    updatedAt: resolved.updatedAt
  });

  return resolved;
}

export function deleteRatingScale(id: string): void {
  db.prepare('DELETE FROM rating_scales WHERE id = ?').run(id);
}

// --- Goal Library Definitions DAO Operations ---

export function getGoalDefinitions(): GoalDefinitionItem[] {
  const rows = db.prepare('SELECT * FROM goal_definitions ORDER BY updated_at DESC, created_at DESC').all() as any[];
  return rows.map(r => {
    let parsedLevels: string[] | undefined;
    try {
      const rl = r.rating_levels ? JSON.parse(r.rating_levels) : [];
      if (Array.isArray(rl) && rl.length > 0) parsedLevels = rl;
    } catch {}
    return {
      id: r.id,
      title: r.title,
      richContent: r.rich_content || '',
      company: r.company || undefined,
      category: r.category as any,
      priority: r.priority as any,
      ratingScaleId: r.rating_scale_id || undefined,
      ratingScaleName: r.rating_scale_name || undefined,
      ratingMode: r.rating_mode || undefined,
      ratingMax: r.rating_max !== null && r.rating_max !== undefined ? Number(r.rating_max) : undefined,
      ratingLevels: parsedLevels,
      ratingValue: r.rating_value !== null && r.rating_value !== undefined ? Number(r.rating_value) : undefined,
      ratingLabel: r.rating_label || undefined,
      createdAt: r.created_at,
      updatedAt: r.updated_at
    };
  });
}

export function saveGoalDefinition(def: GoalDefinitionItem): GoalDefinitionItem {
  const now = new Date().toISOString();
  const id = def.id || `gdef-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
  const cleanLevels =
    Array.isArray(def.ratingLevels) && def.ratingLevels.length > 0
      ? def.ratingLevels.slice(0, 20).map(s => String(s).trim().slice(0, 60)).filter(Boolean)
      : undefined;
  const resolved: GoalDefinitionItem = {
    id,
    title: def.title?.trim().slice(0, 300) || 'Untitled Goal',
    richContent: typeof def.richContent === 'string' ? def.richContent.slice(0, 50000) : '',
    company: def.company?.trim().slice(0, 120) || undefined,
    category: def.category || 'personal',
    priority: def.priority || 'medium',
    ratingScaleId: def.ratingScaleId?.trim().slice(0, 128) || undefined,
    ratingScaleName: def.ratingScaleName?.trim().slice(0, 100) || undefined,
    ratingMode: def.ratingMode || undefined,
    ratingMax:
      def.ratingMax !== undefined && def.ratingMax !== null
        ? Math.min(100, Math.max(2, Math.round(Number(def.ratingMax))))
        : undefined,
    ratingLevels: cleanLevels,
    ratingValue:
      def.ratingValue !== undefined && def.ratingValue !== null
        ? Math.min(100, Math.max(0, Number(def.ratingValue)))
        : undefined,
    ratingLabel: def.ratingLabel?.trim().slice(0, 60) || undefined,
    createdAt: def.createdAt || now,
    updatedAt: now
  };

  db.prepare(`
    INSERT INTO goal_definitions (
      id, title, rich_content, company, category, priority,
      rating_scale_id, rating_scale_name, rating_mode, rating_max, rating_levels, rating_value, rating_label,
      created_at, updated_at
    )
    VALUES (
      @id, @title, @richContent, @company, @category, @priority,
      @ratingScaleId, @ratingScaleName, @ratingMode, @ratingMax, @ratingLevels, @ratingValue, @ratingLabel,
      @createdAt, @updatedAt
    )
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      rich_content = excluded.rich_content,
      company = excluded.company,
      category = excluded.category,
      priority = excluded.priority,
      rating_scale_id = excluded.rating_scale_id,
      rating_scale_name = excluded.rating_scale_name,
      rating_mode = excluded.rating_mode,
      rating_max = excluded.rating_max,
      rating_levels = excluded.rating_levels,
      rating_value = excluded.rating_value,
      rating_label = excluded.rating_label,
      updated_at = excluded.updated_at
  `).run({
    id: resolved.id,
    title: resolved.title,
    richContent: resolved.richContent,
    company: resolved.company || null,
    category: resolved.category,
    priority: resolved.priority,
    ratingScaleId: resolved.ratingScaleId || null,
    ratingScaleName: resolved.ratingScaleName || null,
    ratingMode: resolved.ratingMode || null,
    ratingMax: resolved.ratingMax ?? null,
    ratingLevels: resolved.ratingLevels ? JSON.stringify(resolved.ratingLevels) : null,
    ratingValue: resolved.ratingValue ?? null,
    ratingLabel: resolved.ratingLabel || null,
    createdAt: resolved.createdAt,
    updatedAt: resolved.updatedAt
  });

  return resolved;
}

export function deleteGoalDefinition(id: string): void {
  db.prepare('DELETE FROM goal_definitions WHERE id = ?').run(id);
}

// --- Archive (Soft-Deleted Items) DAO Operations ---

const VALID_ARCHIVE_TYPES = new Set<ArchiveEntityType>([
  'event',
  'task',
  'note',
  'tag',
  'prompt',
  'birthday',
  'contact',
  'subscription',
  'project',
  'work_chunk',
  'project_task',
  'monthly_goal',
  'goal_definition',
  'rating_scale',
  'timer',
  'todo'
]);

export function getArchivedItems(): ArchivedItem[] {
  const rows = db.prepare('SELECT * FROM archived_items ORDER BY archived_at DESC').all() as any[];
  return rows.map(r => {
    let itemData: Record<string, unknown> = { id: r.original_id };
    let relatedChunks: WorkChunkItem[] | undefined;
    let relatedTasks: ProjectTaskItem[] | undefined;
    try {
      const parsed = JSON.parse(r.item_data);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        itemData = parsed;
      }
    } catch {}
    try {
      if (r.related_chunks) {
        const parsedChunks = JSON.parse(r.related_chunks);
        if (Array.isArray(parsedChunks) && parsedChunks.length > 0) {
          relatedChunks = parsedChunks;
        }
      }
    } catch {}
    try {
      if (r.related_tasks) {
        const parsedTasks = JSON.parse(r.related_tasks);
        if (Array.isArray(parsedTasks) && parsedTasks.length > 0) {
          relatedTasks = parsedTasks;
        }
      }
    } catch {}
    const entityType: ArchiveEntityType = VALID_ARCHIVE_TYPES.has(r.entity_type)
      ? r.entity_type
      : 'event';

    return {
      id: r.id,
      entityType,
      originalId: r.original_id,
      title: r.title,
      summary: r.summary || undefined,
      archivedAt: r.archived_at,
      itemData,
      relatedChunks,
      relatedTasks,
      createdAt: r.created_at,
      updatedAt: r.updated_at
    };
  });
}

export function saveArchivedItem(item: ArchivedItem): ArchivedItem {
  const now = new Date().toISOString();
  const id = item.id || `arc-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
  const entityType: ArchiveEntityType = VALID_ARCHIVE_TYPES.has(item.entityType)
    ? item.entityType
    : 'event';
  const originalId = String(item.originalId || id).trim().slice(0, 128);
  const title = String(item.title || 'Archived Item').trim().slice(0, 300) || 'Archived Item';
  const summary = item.summary ? String(item.summary).trim().slice(0, 500) : undefined;
  const archivedAt = item.archivedAt || now;
  const itemData =
    item.itemData && typeof item.itemData === 'object' && !Array.isArray(item.itemData)
      ? item.itemData
      : { id: originalId };
  const relatedChunks =
    Array.isArray(item.relatedChunks) && item.relatedChunks.length > 0
      ? item.relatedChunks.slice(0, 100)
      : undefined;
  const relatedTasks =
    Array.isArray(item.relatedTasks) && item.relatedTasks.length > 0
      ? item.relatedTasks.slice(0, 200)
      : undefined;

  const resolved: ArchivedItem = {
    id,
    entityType,
    originalId,
    title,
    summary,
    archivedAt,
    itemData,
    relatedChunks,
    relatedTasks,
    createdAt: item.createdAt || now,
    updatedAt: now
  };

  db.prepare(`
    INSERT INTO archived_items (
      id, entity_type, original_id, title, summary, archived_at, item_data, related_chunks, related_tasks, created_at, updated_at
    )
    VALUES (
      @id, @entityType, @originalId, @title, @summary, @archivedAt, @itemDataJson, @relatedChunksJson, @relatedTasksJson, @createdAt, @updatedAt
    )
    ON CONFLICT(id) DO UPDATE SET
      entity_type = excluded.entity_type,
      original_id = excluded.original_id,
      title = excluded.title,
      summary = excluded.summary,
      archived_at = excluded.archived_at,
      item_data = excluded.item_data,
      related_chunks = excluded.related_chunks,
      related_tasks = excluded.related_tasks,
      updated_at = excluded.updated_at
  `).run({
    id: resolved.id,
    entityType: resolved.entityType,
    originalId: resolved.originalId,
    title: resolved.title,
    summary: resolved.summary || null,
    archivedAt: resolved.archivedAt,
    itemDataJson: JSON.stringify(resolved.itemData),
    relatedChunksJson: resolved.relatedChunks ? JSON.stringify(resolved.relatedChunks) : null,
    relatedTasksJson: resolved.relatedTasks ? JSON.stringify(resolved.relatedTasks) : null,
    createdAt: resolved.createdAt,
    updatedAt: resolved.updatedAt
  });

  return resolved;
}

export function deleteArchivedItem(id: string): void {
  db.prepare('DELETE FROM archived_items WHERE id = ?').run(id);
}

export function clearArchivedItems(): void {
  db.prepare('DELETE FROM archived_items').run();
}

// --- Timers (Mobile & Instance API) ---
export function getTimers(): Array<TimerItem & { updatedAt: string }> {
  const rows = db.prepare('SELECT * FROM timers ORDER BY created_at DESC').all() as Array<{
    id: string;
    label: string;
    duration_seconds: number;
    remaining_seconds: number;
    status: string;
    end_time_ms: number | null;
    sound_type: string;
    repeat_alarm: number;
    completed_at: string | null;
    created_at: string;
    updated_at: string;
  }>;

  return rows.map(r => ({
    id: r.id,
    label: r.label,
    durationSeconds: r.duration_seconds,
    remainingSeconds: r.remaining_seconds,
    status: (r.status === 'running' || r.status === 'paused' || r.status === 'completed'
      ? r.status
      : 'idle') as TimerItem['status'],
    endTimeMs: r.end_time_ms !== null ? r.end_time_ms : undefined,
    soundType: (r.sound_type || 'soft_bell') as TimerItem['soundType'],
    repeatAlarm: r.repeat_alarm === 1,
    completedAt: r.completed_at || undefined,
    createdAt: r.created_at,
    updatedAt: r.updated_at
  }));
}

export function saveTimer(timer: Partial<TimerItem> & { updatedAt?: string }): TimerItem & { updatedAt: string } {
  const now = new Date().toISOString();
  const id = String(timer.id || `tmr-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`).trim();
  const label = String(timer.label || 'Timer').trim().slice(0, 200) || 'Timer';
  const durationSeconds = Math.max(0, Number(timer.durationSeconds ?? 0) || 0);
  const remainingSeconds = Math.max(0, Number(timer.remainingSeconds ?? durationSeconds) || 0);
  const status: TimerItem['status'] =
    timer.status === 'running' || timer.status === 'paused' || timer.status === 'completed'
      ? timer.status
      : 'idle';
  const endTimeMs =
    typeof timer.endTimeMs === 'number' && Number.isFinite(timer.endTimeMs)
      ? timer.endTimeMs
      : undefined;
  const soundType = String(timer.soundType || 'soft_bell').slice(0, 40) as TimerItem['soundType'];
  const repeatAlarm = Boolean(timer.repeatAlarm);
  const completedAt = timer.completedAt ? String(timer.completedAt).slice(0, 64) : undefined;
  const createdAt = timer.createdAt ? String(timer.createdAt) : now;

  const resolved: TimerItem & { updatedAt: string } = {
    id,
    label,
    durationSeconds,
    remainingSeconds,
    status,
    endTimeMs,
    soundType,
    repeatAlarm,
    completedAt,
    createdAt,
    updatedAt: now
  };

  db.prepare(`
    INSERT INTO timers (
      id, label, duration_seconds, remaining_seconds, status, end_time_ms, sound_type, repeat_alarm, completed_at, created_at, updated_at
    ) VALUES (
      @id, @label, @durationSeconds, @remainingSeconds, @status, @endTimeMs, @soundType, @repeatAlarmInt, @completedAt, @createdAt, @updatedAt
    )
    ON CONFLICT(id) DO UPDATE SET
      label = excluded.label,
      duration_seconds = excluded.duration_seconds,
      remaining_seconds = excluded.remaining_seconds,
      status = excluded.status,
      end_time_ms = excluded.end_time_ms,
      sound_type = excluded.sound_type,
      repeat_alarm = excluded.repeat_alarm,
      completed_at = excluded.completed_at,
      updated_at = excluded.updated_at
  `).run({
    id: resolved.id,
    label: resolved.label,
    durationSeconds: resolved.durationSeconds,
    remainingSeconds: resolved.remainingSeconds,
    status: resolved.status,
    endTimeMs: resolved.endTimeMs ?? null,
    soundType: resolved.soundType,
    repeatAlarmInt: resolved.repeatAlarm ? 1 : 0,
    completedAt: resolved.completedAt ?? null,
    createdAt: resolved.createdAt,
    updatedAt: resolved.updatedAt
  });

  return resolved;
}

export function deleteTimer(id: string): void {
  db.prepare('DELETE FROM timers WHERE id = ?').run(id);
}

// --- Mobile Sync Deletion Tombstones ---
export function recordMobileDeletion(collectionName: string, itemId: string): void {
  const now = new Date().toISOString();
  db.prepare(
    'INSERT INTO mobile_sync_deletions (collection_name, item_id, deleted_at) VALUES (?, ?, ?)'
  ).run(collectionName, itemId, now);
}

export function getMobileDeletionsSince(
  sinceIso?: string,
  collectionName?: string
): Array<{ collection: string; id: string; deletedAt: string }> {
  let rows: Array<{ collection_name: string; item_id: string; deleted_at: string }>;
  if (sinceIso && collectionName) {
    rows = db
      .prepare(
        `SELECT collection_name, item_id, deleted_at
         FROM mobile_sync_deletions
         WHERE deleted_at > ? AND collection_name = ?
         ORDER BY deleted_at ASC
         LIMIT 1000`
      )
      .all(sinceIso, collectionName) as typeof rows;
  } else if (sinceIso) {
    rows = db
      .prepare(
        `SELECT collection_name, item_id, deleted_at
         FROM mobile_sync_deletions
         WHERE deleted_at > ?
         ORDER BY deleted_at ASC
         LIMIT 1000`
      )
      .all(sinceIso) as typeof rows;
  } else if (collectionName) {
    rows = db
      .prepare(
        `SELECT collection_name, item_id, deleted_at
         FROM mobile_sync_deletions
         WHERE collection_name = ?
         ORDER BY deleted_at DESC
         LIMIT 500`
      )
      .all(collectionName) as typeof rows;
  } else {
    rows = db
      .prepare(
        `SELECT collection_name, item_id, deleted_at
         FROM mobile_sync_deletions
         ORDER BY deleted_at DESC
         LIMIT 500`
      )
      .all() as typeof rows;
  }

  return rows.map(r => ({
    collection: r.collection_name,
    id: r.item_id,
    deletedAt: r.deleted_at
  }));
}


