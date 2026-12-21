import React, { useMemo, useState } from 'react';
import {
  Target,
  Plus,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Circle,
  PauseCircle,
  Clock,
  Edit3,
  Trash2,
  Search,
  Check,
  X,
  ListChecks,
  LayoutGrid,
  Rows3,
  Focus,
  ChevronDown,
  ChevronUp,
  Building2,
  CalendarRange,
  Star,
  SlidersHorizontal,
  Link2,
  BookmarkPlus,
  Sparkles
} from 'lucide-react';
import {
  MonthlyGoalItem,
  MonthlyGoalCategory,
  MonthlyGoalPriority,
  MonthlyGoalStatus,
  RatingScaleItem,
  RatingScaleMode,
  GoalDefinitionItem
} from '../types/index.js';
import { RichTextEditor } from './RichTextEditor.js';
import { SafeRichTextViewer, sanitizeRichHtml, stripHtmlToText } from '../utils/richText.js';

interface MonthlyGoalsViewProps {
  goals: MonthlyGoalItem[];
  goalDefinitions: GoalDefinitionItem[];
  ratingScales: RatingScaleItem[];
  onSaveGoal: (goal: MonthlyGoalItem) => Promise<void> | void;
  onDeleteGoal: (id: string) => Promise<boolean | void> | void;
  onDeleteGoalSeries?: (ids: string[], seriesTitle: string) => Promise<boolean | void> | void;
  onSaveGoalDefinition: (def: GoalDefinitionItem) => Promise<void> | void;
  onDeleteGoalDefinition: (id: string) => Promise<boolean | void> | void;
  onSaveRatingScale: (scale: RatingScaleItem) => Promise<void> | void;
  onDeleteRatingScale: (id: string) => Promise<boolean | void> | void;
}

const MONTHS = [
  { num: 1, name: 'January', short: 'Jan' },
  { num: 2, name: 'February', short: 'Feb' },
  { num: 3, name: 'March', short: 'Mar' },
  { num: 4, name: 'April', short: 'Apr' },
  { num: 5, name: 'May', short: 'May' },
  { num: 6, name: 'June', short: 'Jun' },
  { num: 7, name: 'July', short: 'Jul' },
  { num: 8, name: 'August', short: 'Aug' },
  { num: 9, name: 'September', short: 'Sep' },
  { num: 10, name: 'October', short: 'Oct' },
  { num: 11, name: 'November', short: 'Nov' },
  { num: 12, name: 'December', short: 'Dec' }
] as const;

const CATEGORY_META: Record<MonthlyGoalCategory, { label: string; color: string }> = {
  career: { label: 'Career', color: '#6366F1' },
  health: { label: 'Health', color: '#10B981' },
  finance: { label: 'Finance', color: '#F59E0B' },
  learning: { label: 'Learning', color: '#06B6D4' },
  personal: { label: 'Personal', color: '#EC4899' },
  project: { label: 'Project', color: '#8B5CF6' },
  other: { label: 'Other', color: '#64748B' }
};

const PRIORITY_META: Record<MonthlyGoalPriority, { label: string; textClass: string }> = {
  urgent: { label: 'Urgent', textClass: 'text-rose-400' },
  high: { label: 'High', textClass: 'text-amber-400' },
  medium: { label: 'Medium', textClass: 'text-sky-400' },
  low: { label: 'Low', textClass: 'text-slate-400' }
};

const STATUS_META: Record<MonthlyGoalStatus, { label: string; textClass: string }> = {
  not_started: { label: 'Not Started', textClass: 'text-slate-400' },
  in_progress: { label: 'In Progress', textClass: 'text-indigo-400' },
  completed: { label: 'Completed', textClass: 'text-emerald-400' },
  paused: { label: 'Paused', textClass: 'text-amber-400' }
};

interface BuiltinRatingScale extends RatingScaleItem {
  isBuiltIn: true;
}

const BUILTIN_RATING_SCALES: BuiltinRatingScale[] = [
  {
    id: 'builtin-stars-5',
    name: '5-Star Rating',
    mode: 'stars',
    maxValue: 5,
    levels: [],
    createdAt: '',
    updatedAt: '',
    isBuiltIn: true
  },
  {
    id: 'builtin-score-10',
    name: '10-Point Score',
    mode: 'numeric',
    maxValue: 10,
    levels: [],
    createdAt: '',
    updatedAt: '',
    isBuiltIn: true
  },
  {
    id: 'builtin-performance-5',
    name: 'Performance Tiers',
    mode: 'labels',
    maxValue: 5,
    levels: ['Needs Work', 'Developing', 'On Track', 'Exceeds', 'Exceptional'],
    createdAt: '',
    updatedAt: '',
    isBuiltIn: true
  },
  {
    id: 'builtin-confidence-4',
    name: 'Confidence Level',
    mode: 'labels',
    maxValue: 4,
    levels: ['Low', 'Moderate', 'High', 'Certain'],
    createdAt: '',
    updatedAt: '',
    isBuiltIn: true
  }
];

function escapePlainToHtml(text: string): string {
  const trimmed = (text || '').trim();
  if (!trimmed) return '';
  const escaped = trimmed
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return escaped
    .split(/\n{2,}/)
    .map(p => `<p>${p.replace(/\n/g, '<br>')}</p>`)
    .join('');
}

function resolveRatingLabelForValue(scale: RatingScaleItem, val: number): string | undefined {
  if (scale.mode === 'labels' && scale.levels.length > 0) {
    const idx = Math.min(scale.levels.length - 1, Math.max(0, Math.round(val) - 1));
    return scale.levels[idx]?.slice(0, 60);
  }
  return `${val}/${scale.maxValue}`.slice(0, 60);
}

function formatRatingSummary(
  mode?: RatingScaleMode,
  value?: number,
  max?: number,
  label?: string,
  scaleName?: string
): string | null {
  if (value === undefined || value === null) return null;
  if (mode === 'labels') {
    return `${label || value}${max ? ` (${value}/${max})` : ''}${scaleName ? ` · ${scaleName}` : ''}`;
  }
  if (mode === 'stars') {
    return `★ ${value}/${max || 5}${scaleName ? ` · ${scaleName}` : ''}`;
  }
  return `${value}/${max || 10}${scaleName ? ` · ${scaleName}` : ''}`;
}

type MultiSpanPreset = 'full_year' | 'h1_6m' | 'h2_6m' | 'rolling_6m' | 'rolling_3m' | 'custom_months';
type TargetAllocationMode = 'per_month' | 'split_total';

interface YearMonthSlot {
  year: number;
  month: number;
}

interface MultiMonthSeriesGroup {
  key: string;
  seriesId?: string;
  title: string;
  company?: string;
  category: MonthlyGoalCategory;
  priority: MonthlyGoalPriority;
  spanLabel: string;
  items: MonthlyGoalItem[];
  completedCount: number;
  avgProgress: number;
}

interface BatchRowDraft {
  title: string;
  company: string;
  category: MonthlyGoalCategory;
  priority: MonthlyGoalPriority;
  targetValue: string;
  unit: string;
  description: string;
}

function createEmptyBatchDrafts(): Record<number, BatchRowDraft> {
  const drafts: Record<number, BatchRowDraft> = {};
  for (let m = 1; m <= 12; m++) {
    drafts[m] = {
      title: '',
      company: '',
      category: 'personal',
      priority: 'medium',
      targetValue: '',
      unit: '',
      description: ''
    };
  }
  return drafts;
}

function parseMilestoneLine(raw: string): { done: boolean; text: string } {
  if (raw.startsWith('[x] ')) return { done: true, text: raw.slice(4) };
  if (raw.startsWith('[ ] ')) return { done: false, text: raw.slice(4) };
  return { done: false, text: raw };
}

function formatMilestoneLine(done: boolean, text: string): string {
  const clean = text.trim().slice(0, 195);
  return `${done ? '[x] ' : '[ ] '}${clean}`;
}

function buildSpanLabel(slots: YearMonthSlot[]): string {
  if (slots.length === 0) return '';
  if (slots.length === 1) {
    const s = slots[0];
    return `${MONTHS[s.month - 1].short} ${s.year}`;
  }
  const sorted = [...slots].sort((a, b) => (a.year !== b.year ? a.year - b.year : a.month - b.month));
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const sameYear = first.year === last.year;

  if (sameYear && sorted.length === 12 && first.month === 1 && last.month === 12) {
    return `12 Months · Full Year ${first.year}`;
  }
  if (sameYear && sorted.length === 6 && first.month === 1 && last.month === 6) {
    return `6 Months · H1 ${first.year}`;
  }
  if (sameYear && sorted.length === 6 && first.month === 7 && last.month === 12) {
    return `6 Months · H2 ${first.year}`;
  }

  let isContiguous = true;
  for (let i = 1; i < sorted.length; i++) {
    const prevIdx = sorted[i - 1].year * 12 + (sorted[i - 1].month - 1);
    const curIdx = sorted[i].year * 12 + (sorted[i].month - 1);
    if (curIdx - prevIdx !== 1) {
      isContiguous = false;
      break;
    }
  }

  if (!isContiguous) {
    return `${sorted.length} Months · ${first.year}${sameYear ? '' : `–${last.year}`}`;
  }

  if (sameYear) {
    return `${sorted.length} Months · ${MONTHS[first.month - 1].short}–${MONTHS[last.month - 1].short} ${first.year}`;
  }
  return `${sorted.length} Months · ${MONTHS[first.month - 1].short} ${first.year}–${MONTHS[last.month - 1].short} ${last.year}`;
}

export const MonthlyGoalsView: React.FC<MonthlyGoalsViewProps> = ({
  goals,
  goalDefinitions,
  ratingScales,
  onSaveGoal,
  onDeleteGoal,
  onDeleteGoalSeries,
  onSaveGoalDefinition,
  onDeleteGoalDefinition,
  onSaveRatingScale,
  onDeleteRatingScale
}) => {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [viewMode, setViewMode] = useState<'grid' | 'planner' | 'focus'>('grid');
  const [focusedMonth, setFocusedMonth] = useState<number>(currentMonth);

  // Section expansion toggles
  const [isLibrarySectionOpen, setIsLibrarySectionOpen] = useState<boolean>(true);
  const [isMultiSectionOpen, setIsMultiSectionOpen] = useState<boolean>(false);
  const [isCreatorOpen, setIsCreatorOpen] = useState<boolean>(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | MonthlyGoalStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | MonthlyGoalCategory>('all');
  const [companyFilter, setCompanyFilter] = useState<string>('all');

  // Expanded goal details
  const [expandedGoalIds, setExpandedGoalIds] = useState<Record<string, boolean>>({});
  const [expandedDefIds, setExpandedDefIds] = useState<Record<string, boolean>>({});

  // =========================================================================
  // Goal Library & Custom Rating Definitions State
  // =========================================================================
  const allRatingScales = useMemo<RatingScaleItem[]>(
    () => [...BUILTIN_RATING_SCALES, ...ratingScales],
    [ratingScales]
  );

  // Custom Rating Scale Builder state
  const [isScaleBuilderOpen, setIsScaleBuilderOpen] = useState<boolean>(false);
  const [newScaleName, setNewScaleName] = useState<string>('');
  const [newScaleMode, setNewScaleMode] = useState<RatingScaleMode>('stars');
  const [newScaleMax, setNewScaleMax] = useState<number>(5);
  const [newScaleLevels, setNewScaleLevels] = useState<string[]>(['Needs Work', 'On Track', 'Exceeds']);
  const [newScaleLevelInput, setNewScaleLevelInput] = useState<string>('');
  const [scaleFeedback, setScaleFeedback] = useState<string | null>(null);

  // Goal Definition Editor (Create / Edit standalone goal with WYSIWYG + Rating)
  const [editingDefId, setEditingDefId] = useState<string | null>(null);
  const [defTitle, setDefTitle] = useState<string>('');
  const [defCompany, setDefCompany] = useState<string>('');
  const [defCategory, setDefCategory] = useState<MonthlyGoalCategory>('project');
  const [defPriority, setDefPriority] = useState<MonthlyGoalPriority>('high');
  const [defRichContent, setDefRichContent] = useState<string>('');
  const [defScaleId, setDefScaleId] = useState<string>('builtin-stars-5');
  const [defRatingValue, setDefRatingValue] = useState<number | undefined>(undefined);
  const [defAssociateOnSave, setDefAssociateOnSave] = useState<boolean>(false);
  const [defInitialMonths, setDefInitialMonths] = useState<number[]>([currentMonth]);
  const [defFeedback, setDefFeedback] = useState<string | null>(null);

  // Associate Library Goal to Month(s) Modal state
  const [associatingDef, setAssociatingDef] = useState<GoalDefinitionItem | null>(null);
  const [assocYear, setAssocYear] = useState<number>(currentYear);
  const [assocMonths, setAssocMonths] = useState<number[]>([currentMonth]);
  const [assocTargetValue, setAssocTargetValue] = useState<string>('');
  const [assocUnit, setAssocUnit] = useState<string>('');

  // =========================================================================
  // Multi-Month & Company Period Goal Creator state
  // =========================================================================
  const [multiPreset, setMultiPreset] = useState<MultiSpanPreset>('rolling_6m');
  const [multiStartYear, setMultiStartYear] = useState<number>(currentYear);
  const [multiStartMonth, setMultiStartMonth] = useState<number>(currentMonth);
  const [multiDurationMonths, setMultiDurationMonths] = useState<number>(6);
  const [multiCustomMonths, setMultiCustomMonths] = useState<number[]>([1, 2, 3, 4, 5, 6]);
  const [multiCompany, setMultiCompany] = useState<string>('');
  const [multiTitle, setMultiTitle] = useState<string>('');
  const [multiCategory, setMultiCategory] = useState<MonthlyGoalCategory>('project');
  const [multiPriority, setMultiPriority] = useState<MonthlyGoalPriority>('high');
  const [multiStatus, setMultiStatus] = useState<MonthlyGoalStatus>('not_started');
  const [multiTargetValue, setMultiTargetValue] = useState<string>('');
  const [multiTargetMode, setMultiTargetMode] = useState<TargetAllocationMode>('per_month');
  const [multiUnit, setMultiUnit] = useState<string>('');
  const [multiDescription, setMultiDescription] = useState<string>('');
  const [multiMilestones, setMultiMilestones] = useState<string[]>([]);
  const [multiMilestoneDraft, setMultiMilestoneDraft] = useState<string>('');
  const [multiFeedback, setMultiFeedback] = useState<string | null>(null);

  // =========================================================================
  // Quick Single/Month Goal Creation Section state
  // =========================================================================
  const [createMonths, setCreateMonths] = useState<number[]>([currentMonth]);
  const [createCompany, setCreateCompany] = useState('');
  const [createTitle, setCreateTitle] = useState('');
  const [createDescription, setCreateDescription] = useState('');
  const [createCategory, setCreateCategory] = useState<MonthlyGoalCategory>('career');
  const [createPriority, setCreatePriority] = useState<MonthlyGoalPriority>('medium');
  const [createStatus, setCreateStatus] = useState<MonthlyGoalStatus>('not_started');
  const [createTargetValue, setCreateTargetValue] = useState('');
  const [createUnit, setCreateUnit] = useState('');
  const [createMilestones, setCreateMilestones] = useState<string[]>([]);
  const [createMilestoneDraft, setCreateMilestoneDraft] = useState('');
  const [createFeedback, setCreateFeedback] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // 12-Month Batch Planner state (1 row per month Jan–Dec)
  const [batchDrafts, setBatchDrafts] = useState<Record<number, BatchRowDraft>>(() => createEmptyBatchDrafts());
  const [batchFeedback, setBatchFeedback] = useState<string | null>(null);

  // Edit Modal state
  const [editingGoal, setEditingGoal] = useState<MonthlyGoalItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCompany, setEditCompany] = useState('');
  const [editMonth, setEditMonth] = useState<number>(1);
  const [editYear, setEditYear] = useState<number>(currentYear);
  const [editDescription, setEditDescription] = useState('');
  const [editRichDescription, setEditRichDescription] = useState('');
  const [editCategory, setEditCategory] = useState<MonthlyGoalCategory>('personal');
  const [editPriority, setEditPriority] = useState<MonthlyGoalPriority>('medium');
  const [editStatus, setEditStatus] = useState<MonthlyGoalStatus>('not_started');
  const [editProgress, setEditProgress] = useState<number>(0);
  const [editTargetValue, setEditTargetValue] = useState('');
  const [editCurrentValue, setEditCurrentValue] = useState('');
  const [editUnit, setEditUnit] = useState('');
  const [editMilestones, setEditMilestones] = useState<string[]>([]);
  const [editMilestoneDraft, setEditMilestoneDraft] = useState('');
  const [editRatingScaleId, setEditRatingScaleId] = useState<string>('');
  const [editRatingValue, setEditRatingValue] = useState<number | undefined>(undefined);

  const handleYearChange = (nextYear: number) => {
    const clamped = Math.min(2100, Math.max(2000, nextYear));
    setSelectedYear(clamped);
    setMultiStartYear(clamped);
  };

  // Unique companies across all goals & goal definitions
  const availableCompanies = useMemo(() => {
    const set = new Set<string>();
    goals.forEach(g => {
      const c = g.company?.trim();
      if (c) set.add(c);
    });
    goalDefinitions.forEach(d => {
      const c = d.company?.trim();
      if (c) set.add(c);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [goals, goalDefinitions]);

  // Map each GoalDefinitionItem id -> linked monthly goal occurrences
  const linkedGoalsByDefId = useMemo(() => {
    const map = new Map<string, MonthlyGoalItem[]>();
    goals.forEach(g => {
      if (!g.sourceGoalId) return;
      const arr = map.get(g.sourceGoalId) || [];
      arr.push(g);
      map.set(g.sourceGoalId, arr);
    });
    map.forEach(arr => {
      arr.sort((a, b) => (a.year !== b.year ? a.year - b.year : a.month - b.month));
    });
    return map;
  }, [goals]);

  const activeDefScale = useMemo(
    () => allRatingScales.find(s => s.id === defScaleId) || null,
    [allRatingScales, defScaleId]
  );

  const activeEditScale = useMemo(() => {
    if (!editRatingScaleId) return null;
    const found = allRatingScales.find(s => s.id === editRatingScaleId);
    if (found) return found;
    if (editingGoal?.ratingMode) {
      return {
        id: editRatingScaleId,
        name: editingGoal.ratingScaleName || 'Custom Scale',
        mode: editingGoal.ratingMode,
        maxValue: editingGoal.ratingMax || 5,
        levels: editingGoal.ratingLevels || [],
        createdAt: '',
        updatedAt: ''
      };
    }
    return null;
  }, [allRatingScales, editRatingScaleId, editingGoal]);

  // Resolved slots for Multi-Month & Company Period Creator
  const multiTargetSlots = useMemo<YearMonthSlot[]>(() => {
    if (multiPreset === 'full_year') {
      return MONTHS.map(m => ({ year: multiStartYear, month: m.num }));
    }
    if (multiPreset === 'h1_6m') {
      return [1, 2, 3, 4, 5, 6].map(m => ({ year: multiStartYear, month: m }));
    }
    if (multiPreset === 'h2_6m') {
      return [7, 8, 9, 10, 11, 12].map(m => ({ year: multiStartYear, month: m }));
    }
    if (multiPreset === 'custom_months') {
      return [...multiCustomMonths]
        .sort((a, b) => a - b)
        .map(m => ({ year: multiStartYear, month: m }));
    }
    const duration = Math.min(24, Math.max(1, multiDurationMonths));
    const slots: YearMonthSlot[] = [];
    for (let i = 0; i < duration; i++) {
      const zeroIdx = (multiStartMonth - 1) + i;
      const y = multiStartYear + Math.floor(zeroIdx / 12);
      const m = (zeroIdx % 12) + 1;
      if (y <= 2100) {
        slots.push({ year: y, month: m });
      }
    }
    return slots;
  }, [multiPreset, multiStartYear, multiStartMonth, multiDurationMonths, multiCustomMonths]);

  const multiComputedSpanLabel = useMemo(
    () => buildSpanLabel(multiTargetSlots).slice(0, 80),
    [multiTargetSlots]
  );

  const multiPerMonthTarget = useMemo(() => {
    if (multiTargetValue.trim() === '' || !Number.isFinite(Number(multiTargetValue))) return undefined;
    const raw = Math.max(0, Number(multiTargetValue));
    if (multiTargetMode === 'split_total' && multiTargetSlots.length > 0) {
      return Math.round((raw / multiTargetSlots.length) * 100) / 100;
    }
    return raw;
  }, [multiTargetValue, multiTargetMode, multiTargetSlots.length]);

  // Multi-Month & Company Roadmaps Rollup (groups spanning 2+ months touching selectedYear)
  const multiMonthSeries = useMemo<MultiMonthSeriesGroup[]>(() => {
    const groups = new Map<string, MonthlyGoalItem[]>();
    goals.forEach(g => {
      if (g.seriesId) {
        const key = `series:${g.seriesId}`;
        const arr = groups.get(key) || [];
        arr.push(g);
        groups.set(key, arr);
      } else if (g.company || g.spanLabel) {
        const key = `combo:${(g.company || '').toLowerCase()}::${g.title.trim().toLowerCase()}::${g.year}`;
        const arr = groups.get(key) || [];
        arr.push(g);
        groups.set(key, arr);
      }
    });

    const result: MultiMonthSeriesGroup[] = [];
    groups.forEach((items, key) => {
      // Only treat as a multi-month series if it covers at least 2 months or has an explicit seriesId
      if (items.length < 2 && !key.startsWith('series:')) return;
      // Show series that touch selectedYear
      if (!items.some(i => i.year === selectedYear)) return;

      const sorted = [...items].sort((a, b) => (a.year !== b.year ? a.year - b.year : a.month - b.month));
      const head = sorted[0];
      const completedCount = sorted.filter(i => i.status === 'completed').length;
      const avgProgress = Math.round(sorted.reduce((s, i) => s + (i.progress || 0), 0) / sorted.length);
      const computedSpan =
        head.spanLabel ||
        buildSpanLabel(sorted.map(i => ({ year: i.year, month: i.month })));

      result.push({
        key,
        seriesId: head.seriesId,
        title: head.title,
        company: head.company,
        category: head.category,
        priority: head.priority,
        spanLabel: computedSpan,
        items: sorted,
        completedCount,
        avgProgress
      });
    });

    return result.sort((a, b) => {
      const aComp = a.company || '';
      const bComp = b.company || '';
      if (aComp !== bComp) return aComp.localeCompare(bComp);
      return a.title.localeCompare(b.title);
    });
  }, [goals, selectedYear]);

  // Year goals + filtered goals
  const yearGoals = useMemo(
    () => goals.filter(g => g.year === selectedYear),
    [goals, selectedYear]
  );

  const filteredYearGoals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return yearGoals.filter(g => {
      if (statusFilter !== 'all' && g.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && g.category !== categoryFilter) return false;
      if (companyFilter !== 'all' && (g.company || '') !== companyFilter) return false;
      if (q) {
        const matchTitle = g.title.toLowerCase().includes(q);
        const matchCompany = (g.company || '').toLowerCase().includes(q);
        const matchSpan = (g.spanLabel || '').toLowerCase().includes(q);
        const matchDesc = (g.description || '').toLowerCase().includes(q);
        const matchRich = stripHtmlToText(g.richDescription || '').toLowerCase().includes(q);
        const matchRating = `${g.ratingScaleName || ''} ${g.ratingLabel || ''}`.toLowerCase().includes(q);
        const matchUnit = (g.unit || '').toLowerCase().includes(q);
        const matchMs = (g.milestones || []).some(m => m.toLowerCase().includes(q));
        if (!matchTitle && !matchCompany && !matchSpan && !matchDesc && !matchRich && !matchRating && !matchUnit && !matchMs) return false;
      }
      return true;
    });
  }, [yearGoals, statusFilter, categoryFilter, companyFilter, searchQuery]);

  const goalsByMonth = useMemo(() => {
    const map: Record<number, MonthlyGoalItem[]> = {};
    for (let m = 1; m <= 12; m++) map[m] = [];
    filteredYearGoals.forEach(g => {
      if (g.month >= 1 && g.month <= 12) {
        map[g.month].push(g);
      }
    });
    return map;
  }, [filteredYearGoals]);

  const unfilteredGoalsByMonth = useMemo(() => {
    const map: Record<number, MonthlyGoalItem[]> = {};
    for (let m = 1; m <= 12; m++) map[m] = [];
    yearGoals.forEach(g => {
      if (g.month >= 1 && g.month <= 12) {
        map[g.month].push(g);
      }
    });
    return map;
  }, [yearGoals]);

  // Annual Stats
  const annualStats = useMemo(() => {
    const total = yearGoals.length;
    const completed = yearGoals.filter(g => g.status === 'completed').length;
    const inProgress = yearGoals.filter(g => g.status === 'in_progress').length;
    const avgProgress =
      total > 0 ? Math.round(yearGoals.reduce((acc, g) => acc + (g.progress || 0), 0) / total) : 0;
    const activeMonths = new Set(yearGoals.map(g => g.month)).size;
    return { total, completed, inProgress, avgProgress, activeMonths };
  }, [yearGoals]);

  const applyMultiPreset = (preset: MultiSpanPreset) => {
    setMultiPreset(preset);
    if (preset === 'full_year') {
      setMultiStartMonth(1);
      setMultiDurationMonths(12);
    } else if (preset === 'h1_6m') {
      setMultiStartMonth(1);
      setMultiDurationMonths(6);
    } else if (preset === 'h2_6m') {
      setMultiStartMonth(7);
      setMultiDurationMonths(6);
    } else if (preset === 'rolling_6m') {
      setMultiDurationMonths(6);
    } else if (preset === 'rolling_3m') {
      setMultiDurationMonths(3);
    }
  };

  const toggleMultiCustomMonth = (monthNum: number) => {
    setMultiCustomMonths(prev => {
      if (prev.includes(monthNum)) {
        return prev.length === 1 ? prev : prev.filter(m => m !== monthNum);
      }
      return [...prev, monthNum].sort((a, b) => a - b);
    });
  };

  const handleAddMultiMilestone = () => {
    const clean = multiMilestoneDraft.trim();
    if (!clean || multiMilestones.length >= 20) return;
    setMultiMilestones(prev => [...prev, formatMilestoneLine(false, clean)]);
    setMultiMilestoneDraft('');
  };

  const handleCreateMultiMonthGoalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = multiTitle.trim().slice(0, 300);
    if (!title || multiTargetSlots.length === 0 || isSaving) return;

    setIsSaving(true);
    setMultiFeedback(null);
    const nowIso = new Date().toISOString();
    const seriesId = `series-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const cleanCompany = multiCompany.trim().slice(0, 120) || undefined;
    const cleanSpan = multiComputedSpanLabel || undefined;
    const cleanUnit = multiUnit.trim().slice(0, 40) || undefined;
    const cleanDesc = multiDescription.trim().slice(0, 5000) || undefined;
    const catColor = CATEGORY_META[multiCategory].color;
    const progress = multiStatus === 'completed' ? 100 : 0;

    try {
      for (const slot of multiTargetSlots) {
        const goal: MonthlyGoalItem = {
          id: `goal-${slot.year}-${String(slot.month).padStart(2, '0')}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          year: slot.year,
          month: slot.month,
          title,
          description: cleanDesc,
          category: multiCategory,
          priority: multiPriority,
          status: multiStatus,
          progress,
          targetValue: multiPerMonthTarget,
          currentValue: multiPerMonthTarget !== undefined ? 0 : undefined,
          unit: cleanUnit,
          milestones: multiMilestones.length > 0 ? multiMilestones : undefined,
          color: catColor,
          company: cleanCompany,
          seriesId,
          spanLabel: cleanSpan,
          completedAt: multiStatus === 'completed' ? nowIso : undefined,
          createdAt: nowIso,
          updatedAt: nowIso
        };
        await onSaveGoal(goal);
      }

      setMultiFeedback(
        `Created ${multiTargetSlots.length} linked monthly goal${multiTargetSlots.length === 1 ? '' : 's'}${
          cleanCompany ? ` for ${cleanCompany}` : ''
        } (${cleanSpan}).`
      );
      setMultiTitle('');
      setMultiDescription('');
      setMultiTargetValue('');
      setMultiUnit('');
      setMultiMilestones([]);
      setMultiMilestoneDraft('');
      setTimeout(() => setMultiFeedback(null), 6000);
    } finally {
      setIsSaving(false);
    }
  };

  const handleExtendSeries = async (series: MultiMonthSeriesGroup) => {
    if (series.items.length === 0 || isSaving) return;
    setIsSaving(true);
    try {
      const last = series.items[series.items.length - 1];
      const nextMonth = last.month === 12 ? 1 : last.month + 1;
      const nextYear = last.month === 12 ? last.year + 1 : last.year;
      if (nextYear > 2100) return;

      const nowIso = new Date().toISOString();
      const sid = series.seriesId || `series-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const updatedSpan = buildSpanLabel([
        ...series.items.map(i => ({ year: i.year, month: i.month })),
        { year: nextYear, month: nextMonth }
      ]).slice(0, 80);

      // Update spanLabel & seriesId on existing items in the series so the range stays accurate
      for (const existingItem of series.items) {
        if (existingItem.spanLabel !== updatedSpan || existingItem.seriesId !== sid) {
          await onSaveGoal({
            ...existingItem,
            seriesId: sid,
            spanLabel: updatedSpan,
            updatedAt: nowIso
          });
        }
      }

      const resetMilestones = last.milestones?.map(line =>
        formatMilestoneLine(false, parseMilestoneLine(line).text)
      );

      await onSaveGoal({
        id: `goal-${nextYear}-${String(nextMonth).padStart(2, '0')}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        year: nextYear,
        month: nextMonth,
        title: last.title,
        description: last.description,
        category: last.category,
        priority: last.priority,
        status: 'not_started',
        progress: 0,
        targetValue: last.targetValue,
        currentValue: last.targetValue !== undefined ? 0 : undefined,
        unit: last.unit,
        milestones: resetMilestones,
        color: last.color || CATEGORY_META[last.category].color,
        company: last.company,
        seriesId: sid,
        spanLabel: updatedSpan,
        createdAt: nowIso,
        updatedAt: nowIso
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteSeries = async (series: MultiMonthSeriesGroup) => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const ids = series.items.map(i => i.id);
      if (onDeleteGoalSeries) {
        await onDeleteGoalSeries(ids, series.title);
      } else {
        for (const item of series.items) {
          await onDeleteGoal(item.id);
        }
      }
    } finally {
      setIsSaving(false);
    }
  };

  const toggleCreateMonth = (monthNum: number) => {
    setCreateMonths(prev => {
      if (prev.includes(monthNum)) {
        return prev.length === 1 ? prev : prev.filter(m => m !== monthNum);
      }
      return [...prev, monthNum].sort((a, b) => a - b);
    });
  };

  const selectMonthPreset = (preset: 'current' | 'all' | 'q1' | 'q2' | 'q3' | 'q4') => {
    if (preset === 'current') setCreateMonths([currentMonth]);
    else if (preset === 'all') setCreateMonths([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    else if (preset === 'q1') setCreateMonths([1, 2, 3]);
    else if (preset === 'q2') setCreateMonths([4, 5, 6]);
    else if (preset === 'q3') setCreateMonths([7, 8, 9]);
    else if (preset === 'q4') setCreateMonths([10, 11, 12]);
  };

  const handleAddCreateMilestone = () => {
    const clean = createMilestoneDraft.trim();
    if (!clean || createMilestones.length >= 20) return;
    setCreateMilestones(prev => [...prev, formatMilestoneLine(false, clean)]);
    setCreateMilestoneDraft('');
  };

  const handleCreateGoalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = createTitle.trim().slice(0, 300);
    if (!title || createMonths.length === 0 || isSaving) return;

    setIsSaving(true);
    setCreateFeedback(null);
    const nowIso = new Date().toISOString();
    const parsedTarget = createTargetValue.trim() !== '' && Number.isFinite(Number(createTargetValue))
      ? Math.max(0, Number(createTargetValue))
      : undefined;
    const cleanUnit = createUnit.trim().slice(0, 40) || undefined;
    const cleanDesc = createDescription.trim().slice(0, 5000) || undefined;
    const cleanCompany = createCompany.trim().slice(0, 120) || undefined;
    const catColor = CATEGORY_META[createCategory].color;
    const progress = createStatus === 'completed' ? 100 : 0;

    const targetMonths = [...createMonths].sort((a, b) => a - b);
    const seriesId = targetMonths.length > 1
      ? `series-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      : undefined;
    const spanLabel = targetMonths.length > 1
      ? buildSpanLabel(targetMonths.map(m => ({ year: selectedYear, month: m }))).slice(0, 80)
      : undefined;

    try {
      for (const m of targetMonths) {
        const goal: MonthlyGoalItem = {
          id: `goal-${selectedYear}-${String(m).padStart(2, '0')}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          year: selectedYear,
          month: m,
          title,
          description: cleanDesc,
          category: createCategory,
          priority: createPriority,
          status: createStatus,
          progress,
          targetValue: parsedTarget,
          currentValue: parsedTarget !== undefined ? 0 : undefined,
          unit: cleanUnit,
          milestones: createMilestones.length > 0 ? createMilestones : undefined,
          color: catColor,
          company: cleanCompany,
          seriesId,
          spanLabel,
          completedAt: createStatus === 'completed' ? nowIso : undefined,
          createdAt: nowIso,
          updatedAt: nowIso
        };
        await onSaveGoal(goal);
      }

      const monthNames = targetMonths.map(m => MONTHS[m - 1].short).join(', ');
      setCreateFeedback(
        targetMonths.length === 1
          ? `Added "${title}" to ${MONTHS[targetMonths[0] - 1].name} ${selectedYear}.`
          : `Added "${title}" across ${targetMonths.length} months (${monthNames}).`
      );
      setCreateTitle('');
      setCreateDescription('');
      setCreateTargetValue('');
      setCreateUnit('');
      setCreateMilestones([]);
      setCreateMilestoneDraft('');
      setTimeout(() => setCreateFeedback(null), 5000);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveBatchRow = async (monthNum: number) => {
    const draft = batchDrafts[monthNum];
    const title = draft?.title.trim().slice(0, 300);
    if (!title || isSaving) return;

    setIsSaving(true);
    const nowIso = new Date().toISOString();
    const parsedTarget =
      draft.targetValue.trim() !== '' && Number.isFinite(Number(draft.targetValue))
        ? Math.max(0, Number(draft.targetValue))
        : undefined;
    try {
      await onSaveGoal({
        id: `goal-${selectedYear}-${String(monthNum).padStart(2, '0')}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        year: selectedYear,
        month: monthNum,
        title,
        description: draft.description.trim().slice(0, 5000) || undefined,
        category: draft.category,
        priority: draft.priority,
        status: 'not_started',
        progress: 0,
        targetValue: parsedTarget,
        currentValue: parsedTarget !== undefined ? 0 : undefined,
        unit: draft.unit.trim().slice(0, 40) || undefined,
        color: CATEGORY_META[draft.category].color,
        company: draft.company.trim().slice(0, 120) || undefined,
        createdAt: nowIso,
        updatedAt: nowIso
      });
      setBatchDrafts(prev => ({
        ...prev,
        [monthNum]: {
          ...prev[monthNum],
          title: '',
          targetValue: '',
          unit: '',
          description: ''
        }
      }));
      setBatchFeedback(`Saved goal for ${MONTHS[monthNum - 1].name} ${selectedYear}.`);
      setTimeout(() => setBatchFeedback(null), 4000);
    } finally {
      setIsSaving(false);
    }
  };

  const filledBatchMonthsCount = useMemo(
    () => Object.values(batchDrafts).filter(d => d.title.trim().length > 0).length,
    [batchDrafts]
  );

  const handleSaveAllBatchRows = async () => {
    if (filledBatchMonthsCount === 0 || isSaving) return;
    setIsSaving(true);
    const nowIso = new Date().toISOString();
    let createdCount = 0;

    try {
      for (let m = 1; m <= 12; m++) {
        const draft = batchDrafts[m];
        const title = draft?.title.trim().slice(0, 300);
        if (!title) continue;
        const parsedTarget =
          draft.targetValue.trim() !== '' && Number.isFinite(Number(draft.targetValue))
            ? Math.max(0, Number(draft.targetValue))
            : undefined;
        await onSaveGoal({
          id: `goal-${selectedYear}-${String(m).padStart(2, '0')}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          year: selectedYear,
          month: m,
          title,
          description: draft.description.trim().slice(0, 5000) || undefined,
          category: draft.category,
          priority: draft.priority,
          status: 'not_started',
          progress: 0,
          targetValue: parsedTarget,
          currentValue: parsedTarget !== undefined ? 0 : undefined,
          unit: draft.unit.trim().slice(0, 40) || undefined,
          color: CATEGORY_META[draft.category].color,
          company: draft.company.trim().slice(0, 120) || undefined,
          createdAt: nowIso,
          updatedAt: nowIso
        });
        createdCount++;
      }

      setBatchDrafts(createEmptyBatchDrafts());
      setBatchFeedback(`Created ${createdCount} monthly goal${createdCount === 1 ? '' : 's'} for ${selectedYear}.`);
      setTimeout(() => setBatchFeedback(null), 5000);
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleGoalComplete = async (goal: MonthlyGoalItem) => {
    const nowIso = new Date().toISOString();
    const isCompleted = goal.status === 'completed';
    const nextStatus: MonthlyGoalStatus = isCompleted ? 'in_progress' : 'completed';
    const nextProgress = isCompleted ? Math.min(90, Math.max(25, goal.progress === 100 ? 50 : goal.progress)) : 100;
    const nextCurrentValue =
      !isCompleted && goal.targetValue !== undefined
        ? goal.targetValue
        : goal.currentValue;

    await onSaveGoal({
      ...goal,
      status: nextStatus,
      progress: nextProgress,
      currentValue: nextCurrentValue,
      completedAt: nextStatus === 'completed' ? nowIso : undefined,
      updatedAt: nowIso
    });
  };

  const handleStepProgress = async (goal: MonthlyGoalItem, deltaPct: number) => {
    const nowIso = new Date().toISOString();
    const nextProgress = Math.min(100, Math.max(0, (goal.progress || 0) + deltaPct));
    const nextStatus: MonthlyGoalStatus =
      nextProgress >= 100 ? 'completed' : nextProgress > 0 ? 'in_progress' : 'not_started';

    await onSaveGoal({
      ...goal,
      progress: nextProgress,
      status: nextStatus,
      completedAt: nextStatus === 'completed' ? (goal.completedAt || nowIso) : undefined,
      updatedAt: nowIso
    });
  };

  const handleStepMetric = async (goal: MonthlyGoalItem, delta: number) => {
    if (goal.targetValue === undefined || goal.targetValue <= 0) return;
    const nowIso = new Date().toISOString();
    const nextVal = Math.max(0, (goal.currentValue ?? 0) + delta);
    const nextProgress = Math.min(100, Math.max(0, Math.round((nextVal / goal.targetValue) * 100)));
    const nextStatus: MonthlyGoalStatus =
      nextProgress >= 100 ? 'completed' : nextVal > 0 ? 'in_progress' : 'not_started';

    await onSaveGoal({
      ...goal,
      currentValue: nextVal,
      progress: nextProgress,
      status: nextStatus,
      completedAt: nextStatus === 'completed' ? (goal.completedAt || nowIso) : undefined,
      updatedAt: nowIso
    });
  };

  const handleToggleMilestone = async (goal: MonthlyGoalItem, idx: number) => {
    if (!goal.milestones || idx < 0 || idx >= goal.milestones.length) return;
    const nowIso = new Date().toISOString();
    const nextMilestones = goal.milestones.map((line, i) => {
      if (i !== idx) return line;
      const parsed = parseMilestoneLine(line);
      return formatMilestoneLine(!parsed.done, parsed.text);
    });
    const doneCount = nextMilestones.filter(line => parseMilestoneLine(line).done).length;
    const nextProgress = Math.round((doneCount / nextMilestones.length) * 100);
    const nextStatus: MonthlyGoalStatus =
      nextProgress >= 100 ? 'completed' : doneCount > 0 ? 'in_progress' : 'not_started';

    await onSaveGoal({
      ...goal,
      milestones: nextMilestones,
      progress: nextProgress,
      status: nextStatus,
      completedAt: nextStatus === 'completed' ? (goal.completedAt || nowIso) : undefined,
      updatedAt: nowIso
    });
  };

  // =========================================================================
  // Custom Rating Scale & Goal Library Handlers
  // =========================================================================
  const handleAddNewScaleLevel = () => {
    const clean = newScaleLevelInput.trim().slice(0, 60);
    if (!clean || newScaleLevels.length >= 20) return;
    setNewScaleLevels(prev => [...prev, clean]);
    setNewScaleLevelInput('');
  };

  const handleSaveCustomRatingScale = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newScaleName.trim().slice(0, 100);
    if (!cleanName || isSaving) return;

    const cleanLevels =
      newScaleMode === 'labels'
        ? newScaleLevels.map(l => l.trim().slice(0, 60)).filter(Boolean).slice(0, 20)
        : [];
    if (newScaleMode === 'labels' && cleanLevels.length < 2) {
      setScaleFeedback('Add at least 2 rating tier labels.');
      return;
    }

    setIsSaving(true);
    setScaleFeedback(null);
    const nowIso = new Date().toISOString();
    const maxVal =
      newScaleMode === 'labels'
        ? Math.min(20, Math.max(2, cleanLevels.length))
        : Math.min(100, Math.max(2, Math.round(newScaleMax || 5)));

    const scaleId = `rscale-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    try {
      await onSaveRatingScale({
        id: scaleId,
        name: cleanName,
        mode: newScaleMode,
        maxValue: maxVal,
        levels: cleanLevels,
        createdAt: nowIso,
        updatedAt: nowIso
      });
      setDefScaleId(scaleId);
      setDefRatingValue(undefined);
      setNewScaleName('');
      setScaleFeedback(`Saved custom rating "${cleanName}".`);
      setIsScaleBuilderOpen(false);
      setTimeout(() => setScaleFeedback(null), 5000);
    } finally {
      setIsSaving(false);
    }
  };

  const resetGoalDefinitionForm = () => {
    setEditingDefId(null);
    setDefTitle('');
    setDefCompany('');
    setDefCategory('project');
    setDefPriority('high');
    setDefRichContent('');
    setDefScaleId('builtin-stars-5');
    setDefRatingValue(undefined);
    setDefAssociateOnSave(false);
    setDefInitialMonths([currentMonth]);
  };

  const loadDefIntoForm = (def: GoalDefinitionItem) => {
    setEditingDefId(def.id);
    setDefTitle(def.title);
    setDefCompany(def.company || '');
    setDefCategory(def.category);
    setDefPriority(def.priority);
    setDefRichContent(def.richContent || '');
    setDefScaleId(def.ratingScaleId || '');
    setDefRatingValue(def.ratingValue);
    setDefAssociateOnSave(false);
    setIsLibrarySectionOpen(true);
    const el = document.getElementById('goal-library-section');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const associateGoalDefToMonths = async (
    def: GoalDefinitionItem,
    targetYear: number,
    targetMonths: number[],
    targetVal?: number,
    unit?: string
  ): Promise<number> => {
    const sortedMonths = Array.from(new Set(targetMonths))
      .filter(m => m >= 1 && m <= 12)
      .sort((a, b) => a - b);
    if (sortedMonths.length === 0) return 0;

    const nowIso = new Date().toISOString();
    const cleanRich = sanitizeRichHtml(def.richContent || '').slice(0, 50000) || undefined;
    const plainDesc = stripHtmlToText(def.richContent || '').slice(0, 5000) || undefined;
    const seriesId =
      sortedMonths.length > 1
        ? `series-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
        : undefined;
    const spanLabel =
      sortedMonths.length > 1
        ? buildSpanLabel(sortedMonths.map(m => ({ year: targetYear, month: m }))).slice(0, 80)
        : undefined;

    for (const m of sortedMonths) {
      await onSaveGoal({
        id: `goal-${targetYear}-${String(m).padStart(2, '0')}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        year: targetYear,
        month: m,
        title: def.title,
        description: plainDesc,
        richDescription: cleanRich,
        sourceGoalId: def.id,
        category: def.category,
        priority: def.priority,
        status: 'not_started',
        progress: 0,
        targetValue: targetVal,
        currentValue: targetVal !== undefined ? 0 : undefined,
        unit: unit?.trim().slice(0, 40) || undefined,
        color: CATEGORY_META[def.category].color,
        company: def.company,
        seriesId,
        spanLabel,
        ratingScaleId: def.ratingScaleId,
        ratingScaleName: def.ratingScaleName,
        ratingMode: def.ratingMode,
        ratingMax: def.ratingMax,
        ratingLevels: def.ratingLevels,
        ratingValue: def.ratingValue,
        ratingLabel: def.ratingLabel,
        createdAt: nowIso,
        updatedAt: nowIso
      });
    }
    return sortedMonths.length;
  };

  const handleSaveGoalDefinitionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = defTitle.trim().slice(0, 300);
    if (!cleanTitle || isSaving) return;

    setIsSaving(true);
    setDefFeedback(null);
    const nowIso = new Date().toISOString();
    const existing = editingDefId ? goalDefinitions.find(d => d.id === editingDefId) : undefined;
    const defId = existing?.id || `gdef-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const cleanRich = sanitizeRichHtml(defRichContent).slice(0, 50000);
    const scale = activeDefScale;
    const hasRatingVal = defRatingValue !== undefined && scale !== null;

    const payload: GoalDefinitionItem = {
      id: defId,
      title: cleanTitle,
      richContent: cleanRich,
      company: defCompany.trim().slice(0, 120) || undefined,
      category: defCategory,
      priority: defPriority,
      ratingScaleId: scale?.id,
      ratingScaleName: scale?.name.slice(0, 100),
      ratingMode: scale?.mode,
      ratingMax: scale?.maxValue,
      ratingLevels: scale?.levels && scale.levels.length > 0 ? scale.levels : undefined,
      ratingValue: hasRatingVal ? defRatingValue : undefined,
      ratingLabel:
        hasRatingVal && scale ? resolveRatingLabelForValue(scale, defRatingValue!) : undefined,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso
    };

    try {
      await onSaveGoalDefinition(payload);
      let linkedCount = 0;
      if (!existing && defAssociateOnSave && defInitialMonths.length > 0) {
        linkedCount = await associateGoalDefToMonths(payload, selectedYear, defInitialMonths);
      }

      setDefFeedback(
        existing
          ? `Updated "${cleanTitle}" in Goal Library.`
          : linkedCount > 0
          ? `Saved "${cleanTitle}" and associated to ${linkedCount} month${linkedCount === 1 ? '' : 's'} in ${selectedYear}.`
          : `Saved "${cleanTitle}" to Goal Library. Use "Associate to Month(s)" anytime to assign it.`
      );
      resetGoalDefinitionForm();
      setTimeout(() => setDefFeedback(null), 6000);
    } finally {
      setIsSaving(false);
    }
  };

  const handleQuickRateDefinition = async (def: GoalDefinitionItem, nextVal: number | undefined) => {
    const scale =
      (def.ratingScaleId ? allRatingScales.find(s => s.id === def.ratingScaleId) : null) ||
      (def.ratingMode
        ? {
            id: def.ratingScaleId || 'custom',
            name: def.ratingScaleName || 'Rating',
            mode: def.ratingMode,
            maxValue: def.ratingMax || 5,
            levels: def.ratingLevels || [],
            createdAt: '',
            updatedAt: ''
          }
        : BUILTIN_RATING_SCALES[0]);

    const nowIso = new Date().toISOString();
    await onSaveGoalDefinition({
      ...def,
      ratingScaleId: scale.id,
      ratingScaleName: scale.name,
      ratingMode: scale.mode,
      ratingMax: scale.maxValue,
      ratingLevels: scale.levels.length > 0 ? scale.levels : undefined,
      ratingValue: nextVal,
      ratingLabel: nextVal !== undefined ? resolveRatingLabelForValue(scale, nextVal) : undefined,
      updatedAt: nowIso
    });
  };

  const openAssociateModal = (def: GoalDefinitionItem) => {
    setAssociatingDef(def);
    setAssocYear(selectedYear);
    setAssocMonths([currentMonth]);
    setAssocTargetValue('');
    setAssocUnit('');
  };

  const handleConfirmAssociateModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!associatingDef || assocMonths.length === 0 || isSaving) return;

    setIsSaving(true);
    try {
      const parsedTarget =
        assocTargetValue.trim() !== '' && Number.isFinite(Number(assocTargetValue))
          ? Math.max(0, Number(assocTargetValue))
          : undefined;
      const count = await associateGoalDefToMonths(
        associatingDef,
        assocYear,
        assocMonths,
        parsedTarget,
        assocUnit
      );
      setDefFeedback(
        `Associated "${associatingDef.title}" to ${count} month${count === 1 ? '' : 's'} in ${assocYear}.`
      );
      setAssociatingDef(null);
      setTimeout(() => setDefFeedback(null), 6000);
    } finally {
      setIsSaving(false);
    }
  };

  const renderInteractiveRatingControl = (
    scale: RatingScaleItem | null,
    value: number | undefined,
    onChange: (nextVal: number | undefined) => void,
    compact = false
  ) => {
    if (!scale) return null;

    if (scale.mode === 'stars') {
      const count = Math.min(12, Math.max(2, scale.maxValue));
      return (
        <div className="flex flex-wrap items-center gap-1">
          {Array.from({ length: count }, (_, idx) => idx + 1).map(starNum => {
            const active = value !== undefined && starNum <= value;
            return (
              <button
                key={starNum}
                type="button"
                onClick={() => onChange(value === starNum ? undefined : starNum)}
                title={`${starNum} of ${count}`}
                className={`p-0.5 rounded transition-transform hover:scale-110 cursor-pointer ${
                  active ? 'text-amber-400' : 'text-slate-600 hover:text-amber-300'
                }`}
              >
                <Star className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} ${active ? 'fill-amber-400' : ''}`} />
              </button>
            );
          })}
          {value !== undefined && (
            <>
              <span className="ml-1 text-[11px] font-mono tabular-nums text-amber-300">
                {value}/{scale.maxValue}
              </span>
              <button
                type="button"
                onClick={() => onChange(undefined)}
                className="ml-1 text-[10px] text-slate-500 hover:text-slate-200 cursor-pointer"
              >
                Clear
              </button>
            </>
          )}
        </div>
      );
    }

    if (scale.mode === 'labels' && scale.levels.length > 0) {
      return (
        <div className="flex flex-wrap items-center gap-1.5">
          {scale.levels.map((lbl, idx) => {
            const num = idx + 1;
            const active = value === num;
            return (
              <button
                key={`${lbl}-${idx}`}
                type="button"
                onClick={() => onChange(active ? undefined : num)}
                className={`px-2 py-1 rounded border text-[11px] font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white hover:border-slate-700'
                }`}
              >
                {num}. {lbl}
              </button>
            );
          })}
        </div>
      );
    }

    // Numeric mode
    if (scale.maxValue <= 12) {
      return (
        <div className="flex flex-wrap items-center gap-1">
          {Array.from({ length: scale.maxValue }, (_, idx) => idx + 1).map(n => {
            const active = value === n;
            return (
              <button
                key={n}
                type="button"
                onClick={() => onChange(active ? undefined : n)}
                className={`w-7 h-7 rounded border text-xs font-mono tabular-nums transition-colors cursor-pointer ${
                  active
                    ? 'bg-amber-500 border-amber-400 text-slate-950 font-bold'
                    : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                }`}
              >
                {n}
              </button>
            );
          })}
          {value !== undefined && (
            <button
              type="button"
              onClick={() => onChange(undefined)}
              className="ml-1 text-[10px] text-slate-500 hover:text-slate-200 cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>
      );
    }

    return (
      <div className="flex items-center gap-2.5">
        <input
          type="range"
          min={1}
          max={scale.maxValue}
          value={value ?? Math.ceil(scale.maxValue / 2)}
          onChange={e => onChange(Number(e.target.value))}
          className="flex-1 accent-amber-400"
        />
        <input
          type="number"
          min={0}
          max={scale.maxValue}
          value={value ?? ''}
          onChange={e => {
            const raw = e.target.value.trim();
            if (!raw) onChange(undefined);
            else onChange(Math.min(scale.maxValue, Math.max(0, Number(raw))));
          }}
          placeholder="—"
          className="w-16 px-2 py-1 text-xs font-mono tabular-nums bg-slate-950 border border-slate-800 rounded text-white"
        />
        <span className="text-[11px] font-mono tabular-nums text-slate-400">
          / {scale.maxValue}
        </span>
      </div>
    );
  };

  const openEditModal = (goal: MonthlyGoalItem) => {
    setEditingGoal(goal);
    setEditTitle(goal.title);
    setEditCompany(goal.company || '');
    setEditMonth(goal.month);
    setEditYear(goal.year);
    setEditDescription(goal.description || '');
    setEditRichDescription(goal.richDescription || escapePlainToHtml(goal.description || ''));
    setEditCategory(goal.category);
    setEditPriority(goal.priority);
    setEditStatus(goal.status);
    setEditProgress(goal.progress);
    setEditTargetValue(goal.targetValue !== undefined ? String(goal.targetValue) : '');
    setEditCurrentValue(goal.currentValue !== undefined ? String(goal.currentValue) : '');
    setEditUnit(goal.unit || '');
    setEditMilestones(goal.milestones ? [...goal.milestones] : []);
    setEditMilestoneDraft('');
    setEditRatingScaleId(goal.ratingScaleId || '');
    setEditRatingValue(goal.ratingValue);
  };

  const handleSaveEditModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGoal) return;
    const cleanTitle = editTitle.trim().slice(0, 300);
    if (!cleanTitle) return;

    const nowIso = new Date().toISOString();
    const parsedTarget =
      editTargetValue.trim() !== '' && Number.isFinite(Number(editTargetValue))
        ? Math.max(0, Number(editTargetValue))
        : undefined;
    const parsedCurrent =
      editCurrentValue.trim() !== '' && Number.isFinite(Number(editCurrentValue))
        ? Math.max(0, Number(editCurrentValue))
        : undefined;
    const computedProgress =
      editStatus === 'completed'
        ? 100
        : Math.min(100, Math.max(0, Math.round(editProgress)));
    const cleanRich = sanitizeRichHtml(editRichDescription).slice(0, 50000);
    const plainFromRich = stripHtmlToText(cleanRich).slice(0, 5000);
    const scale = activeEditScale;
    const hasRating = editRatingValue !== undefined && scale !== null;

    await onSaveGoal({
      ...editingGoal,
      year: Math.min(2100, Math.max(2000, editYear)),
      month: Math.min(12, Math.max(1, editMonth)),
      title: cleanTitle,
      company: editCompany.trim().slice(0, 120) || undefined,
      description: plainFromRich || editDescription.trim().slice(0, 5000) || undefined,
      richDescription: cleanRich || undefined,
      category: editCategory,
      priority: editPriority,
      status: editStatus,
      progress: computedProgress,
      targetValue: parsedTarget,
      currentValue: parsedCurrent,
      unit: editUnit.trim().slice(0, 40) || undefined,
      milestones: editMilestones.length > 0 ? editMilestones : undefined,
      color: CATEGORY_META[editCategory].color,
      ratingScaleId: scale?.id,
      ratingScaleName: scale?.name.slice(0, 100),
      ratingMode: scale?.mode,
      ratingMax: scale?.maxValue,
      ratingLevels: scale?.levels && scale.levels.length > 0 ? scale.levels : undefined,
      ratingValue: hasRating ? editRatingValue : undefined,
      ratingLabel: hasRating && scale ? resolveRatingLabelForValue(scale, editRatingValue!) : undefined,
      completedAt: editStatus === 'completed' ? (editingGoal.completedAt || nowIso) : undefined,
      updatedAt: nowIso
    });
    setEditingGoal(null);
  };

  const jumpToCreateForMonth = (monthNum: number) => {
    setCreateMonths([monthNum]);
    setIsCreatorOpen(true);
    if (viewMode === 'planner') {
      setViewMode('grid');
    }
    const el = document.getElementById('monthly-goal-creator-section');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const renderStatusIcon = (status: MonthlyGoalStatus) => {
    if (status === 'completed') return <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />;
    if (status === 'in_progress') return <Clock className="w-4 h-4 text-indigo-400 shrink-0" />;
    if (status === 'paused') return <PauseCircle className="w-4 h-4 text-amber-400 shrink-0" />;
    return <Circle className="w-4 h-4 text-slate-500 shrink-0" />;
  };

  const renderGoalRow = (goal: MonthlyGoalItem, compact = false) => {
    const isExpanded = Boolean(expandedGoalIds[goal.id]);
    const catMeta = CATEGORY_META[goal.category];
    const priMeta = PRIORITY_META[goal.priority];
    const hasMilestones = Boolean(goal.milestones && goal.milestones.length > 0);
    const doneMilestones = hasMilestones
      ? goal.milestones!.filter(m => parseMilestoneLine(m).done).length
      : 0;

    const ratingSummary = formatRatingSummary(
      goal.ratingMode,
      goal.ratingValue,
      goal.ratingMax,
      goal.ratingLabel,
      goal.ratingScaleName
    );
    const hasRichDetails = Boolean(goal.richDescription && stripHtmlToText(goal.richDescription));
    const hasDetails = hasRichDetails || Boolean(goal.description) || hasMilestones;

    return (
      <div
        key={goal.id}
        className={`py-2.5 border-b border-slate-800/80 last:border-b-0 transition-colors ${
          goal.status === 'completed' ? 'opacity-75' : ''
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => handleToggleGoalComplete(goal)}
              title={goal.status === 'completed' ? 'Mark as In Progress' : 'Mark as Completed'}
              className="mt-0.5 rounded hover:bg-slate-800 p-0.5 transition-colors shrink-0 cursor-pointer"
            >
              {renderStatusIcon(goal.status)}
            </button>

            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() =>
                    setExpandedGoalIds(prev => ({ ...prev, [goal.id]: !prev[goal.id] }))
                  }
                  className={`text-left text-xs font-semibold leading-snug hover:text-indigo-300 transition-colors cursor-pointer ${
                    goal.status === 'completed' ? 'line-through text-slate-400' : 'text-slate-100'
                  }`}
                >
                  {goal.title}
                </button>
              </div>

              {/* Clean Unboxed Metadata */}
              <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-400">
                {goal.company && (
                  <>
                    <span className="font-medium text-sky-300">{goal.company}</span>
                    <span aria-hidden="true">·</span>
                  </>
                )}
                {goal.spanLabel && (
                  <>
                    <span className="text-slate-400 font-mono tabular-nums">{goal.spanLabel}</span>
                    <span aria-hidden="true">·</span>
                  </>
                )}
                {ratingSummary && (
                  <>
                    <span className="font-medium text-amber-300 font-mono tabular-nums">{ratingSummary}</span>
                    <span aria-hidden="true">·</span>
                  </>
                )}
                <span style={{ color: catMeta.color }} className="font-medium">
                  {catMeta.label}
                </span>
                <span aria-hidden="true">·</span>
                <span className={priMeta.textClass}>{priMeta.label}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-slate-300">{goal.progress}%</span>
                {goal.targetValue !== undefined && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-slate-300">
                      {goal.currentValue ?? 0}/{goal.targetValue}
                      {goal.unit ? ` ${goal.unit}` : ''}
                    </span>
                  </>
                )}
                {hasMilestones && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-slate-400">
                      {doneMilestones}/{goal.milestones!.length} steps
                    </span>
                  </>
                )}
              </div>

              {/* Progress Bar */}
              <div className="mt-1.5 h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full transition-all duration-200 rounded-full"
                  style={{
                    width: `${Math.min(100, Math.max(0, goal.progress))}%`,
                    backgroundColor: goal.status === 'completed' ? '#10B981' : catMeta.color
                  }}
                />
              </div>
            </div>
          </div>

          {/* Row Actions */}
          <div className="flex items-center gap-1 shrink-0">
            {goal.targetValue !== undefined ? (
              <button
                type="button"
                onClick={() => handleStepMetric(goal, 1)}
                title={`Increment${goal.unit ? ` ${goal.unit}` : ''}`}
                className="px-1.5 py-1 text-[10px] font-mono tabular-nums text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-700 rounded transition-colors cursor-pointer"
              >
                +1
              </button>
            ) : (
              goal.status !== 'completed' && (
                <button
                  type="button"
                  onClick={() => handleStepProgress(goal, 25)}
                  title="Advance progress by 25%"
                  className="px-1.5 py-1 text-[10px] font-mono tabular-nums text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-700 rounded transition-colors cursor-pointer"
                >
                  +25%
                </button>
              )
            )}

            <button
              type="button"
              onClick={() => openEditModal(goal)}
              title="Edit goal"
              className="p-1 text-slate-400 hover:text-indigo-300 hover:bg-slate-800 rounded transition-colors cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => void onDeleteGoal(goal.id)}
              title="Delete goal"
              className="p-1 text-slate-500 hover:text-rose-400 hover:bg-slate-800 rounded transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Expanded Details & Milestones */}
        {(isExpanded || !compact) && hasDetails && (
          <div className="mt-2 pl-6 space-y-2">
            {hasRichDetails ? (
              <SafeRichTextViewer html={goal.richDescription} />
            ) : (
              goal.description && (
                <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-wrap">
                  {goal.description}
                </p>
              )
            )}

            {hasMilestones && (
              <div className="space-y-1">
                {goal.milestones!.map((rawLine, idx) => {
                  const parsed = parseMilestoneLine(rawLine);
                  return (
                    <button
                      key={`${goal.id}-ms-${idx}`}
                      type="button"
                      onClick={() => handleToggleMilestone(goal, idx)}
                      className="w-full flex items-center gap-2 text-left text-xs py-0.5 text-slate-300 hover:text-white transition-colors cursor-pointer"
                    >
                      {parsed.done ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      ) : (
                        <Circle className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      )}
                      <span className={parsed.done ? 'line-through text-slate-500' : ''}>
                        {parsed.text}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="h-full overflow-y-auto bg-slate-950 text-slate-100">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-5 space-y-6">
        {/* Top Header & Year Controls */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400 shrink-0">
                <Target className="w-4 h-4" />
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                Monthly Goals
              </h1>
            </div>
            <p className="text-xs sm:text-sm text-slate-400">
              Set, track, and review goals across every month or multi-month company periods.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {/* Year Selector */}
            <div className="flex items-center bg-slate-900 border border-slate-800 rounded-lg p-0.5">
              <button
                type="button"
                onClick={() => handleYearChange(selectedYear - 1)}
                title="Previous Year"
                className="p-1.5 text-slate-400 hover:text-white rounded-md hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-3 text-xs sm:text-sm font-mono font-bold tabular-nums text-white whitespace-nowrap">
                {selectedYear}
              </span>
              <button
                type="button"
                onClick={() => handleYearChange(selectedYear + 1)}
                title="Next Year"
                className="p-1.5 text-slate-400 hover:text-white rounded-md hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {selectedYear !== currentYear && (
              <button
                type="button"
                onClick={() => handleYearChange(currentYear)}
                className="px-3 py-1.5 text-xs font-medium text-indigo-300 bg-indigo-950/60 border border-indigo-800/70 hover:bg-indigo-900/60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Jump to {currentYear}
              </button>
            )}

            {/* View Mode Segmented Control */}
            <div className="flex items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'grid'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>12-Month Grid</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('planner')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'planner'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Rows3 className="w-3.5 h-3.5" />
                <span>12-Month Builder</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('focus')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'focus'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Focus className="w-3.5 h-3.5" />
                <span>Month Focus</span>
              </button>
            </div>
          </div>
        </div>

        {/* Annual Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 bg-slate-900/60 border border-slate-800 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-800">
          <div className="px-4 py-3.5">
            <div className="text-xs text-slate-400">Annual Goals ({selectedYear})</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-xl font-bold font-mono tabular-nums text-white">
                {annualStats.total}
              </span>
              <span className="text-xs text-slate-400 font-mono tabular-nums">
                across {annualStats.activeMonths}/12 months
              </span>
            </div>
          </div>

          <div className="px-4 py-3.5">
            <div className="text-xs text-slate-400">Completed</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-xl font-bold font-mono tabular-nums text-emerald-400">
                {annualStats.completed}
              </span>
              <span className="text-xs text-slate-400 font-mono tabular-nums">
                of {annualStats.total} goals
              </span>
            </div>
          </div>

          <div className="px-4 py-3.5">
            <div className="text-xs text-slate-400">Multi-Month Series</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-xl font-bold font-mono tabular-nums text-sky-400">
                {multiMonthSeries.length}
              </span>
              <span className="text-xs text-slate-400 font-mono tabular-nums">
                {availableCompanies.length > 0
                  ? `· ${availableCompanies.length} ${availableCompanies.length === 1 ? 'company' : 'companies'}`
                  : 'active campaigns'}
              </span>
            </div>
          </div>

          <div className="px-4 py-3.5">
            <div className="text-xs text-slate-400">Overall Completion</div>
            <div className="mt-1 flex items-center gap-3">
              <span className="text-xl font-bold font-mono tabular-nums text-white">
                {annualStats.avgProgress}%
              </span>
              <div className="flex-1 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-indigo-500 rounded-full transition-all duration-200"
                  style={{ width: `${annualStats.avgProgress}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Goal Library & Custom Ratings (Create Standalone Goals & Associate to Months) */}
        <section
          id="goal-library-section"
          className="bg-slate-900/70 border border-slate-800 rounded-xl overflow-hidden"
        >
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-800/80 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <BookmarkPlus className="w-4 h-4 text-amber-400 shrink-0" />
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-white">
                  Goal Library &amp; Custom Ratings (Associate to Months)
                </h2>
                <p className="text-xs text-slate-400 truncate">
                  Author goals with Title, WYSIWYG rich notes, and custom-defined ratings — then associate them to any month(s).
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setIsLibrarySectionOpen(true);
                  setIsScaleBuilderOpen(v => !v);
                }}
                className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isScaleBuilderOpen
                    ? 'bg-amber-600/20 border-amber-500/60 text-amber-300'
                    : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:text-white'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>{isScaleBuilderOpen ? 'Close Rating Builder' : 'Define Custom Rating'}</span>
              </button>

              <button
                type="button"
                onClick={() => setIsLibrarySectionOpen(v => !v)}
                className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-300 hover:text-white bg-slate-800/70 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{isLibrarySectionOpen ? 'Hide' : 'Expand'}</span>
                {isLibrarySectionOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {isLibrarySectionOpen && (
            <div className="divide-y divide-slate-800/80">
              {/* Custom Rating Scale Builder Panel */}
              {isScaleBuilderOpen && (
                <form onSubmit={handleSaveCustomRatingScale} className="p-4 sm:p-5 bg-slate-950/50 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-amber-400" />
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                        Define a Custom Rating Scale
                      </h3>
                    </div>
                    {scaleFeedback && (
                      <span className="text-xs text-emerald-400 font-medium">{scaleFeedback}</span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                    <div className="md:col-span-5">
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Rating Scale Name
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={100}
                        value={newScaleName}
                        onChange={e => setNewScaleName(e.target.value)}
                        placeholder="e.g., Executive Impact, OKR Tier, Health Score..."
                        className="w-full px-3 py-2 text-xs bg-slate-950 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                      />
                    </div>

                    <div className="md:col-span-4">
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Rating Style
                      </label>
                      <div className="grid grid-cols-3 gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg">
                        {(
                          [
                            { id: 'stars', label: 'Stars ★' },
                            { id: 'numeric', label: '1 – N' },
                            { id: 'labels', label: 'Labels' }
                          ] as Array<{ id: RatingScaleMode; label: string }>
                        ).map(opt => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setNewScaleMode(opt.id)}
                            className={`py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                              newScaleMode === opt.id
                                ? 'bg-amber-600 text-white'
                                : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {newScaleMode !== 'labels' && (
                      <div className="md:col-span-3">
                        <label className="block text-xs font-medium text-slate-300 mb-1">
                          Max Value ({newScaleMode === 'stars' ? '2–12' : '2–100'})
                        </label>
                        <input
                          type="number"
                          min={2}
                          max={newScaleMode === 'stars' ? 12 : 100}
                          value={newScaleMax}
                          onChange={e =>
                            setNewScaleMax(
                              Math.min(
                                newScaleMode === 'stars' ? 12 : 100,
                                Math.max(2, Number(e.target.value) || 5)
                              )
                            )
                          }
                          className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-amber-500"
                        />
                      </div>
                    )}
                  </div>

                  {newScaleMode === 'labels' && (
                    <div className="space-y-2">
                      <label className="block text-xs font-medium text-slate-300">
                        Custom Tier Labels (Ordered Low → High)
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          maxLength={60}
                          value={newScaleLevelInput}
                          onChange={e => setNewScaleLevelInput(e.target.value)}
                          onKeyDown={e => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddNewScaleLevel();
                            }
                          }}
                          placeholder="Add tier label (e.g. Bronze, Silver, Gold, Platinum)..."
                          className="flex-1 px-3 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                        />
                        <button
                          type="button"
                          onClick={handleAddNewScaleLevel}
                          className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg cursor-pointer"
                        >
                          Add Tier
                        </button>
                      </div>
                      {newScaleLevels.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {newScaleLevels.map((lbl, idx) => (
                            <span
                              key={`${lbl}-${idx}`}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs bg-slate-900 border border-slate-700 rounded text-slate-200"
                            >
                              <span className="font-mono text-amber-400">{idx + 1}.</span>
                              <span>{lbl}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  setNewScaleLevels(prev => prev.filter((_, i) => i !== idx))
                                }
                                className="text-slate-500 hover:text-rose-400 cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="text-[11px] text-slate-400">
                      {ratingScales.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2">
                          <span>Your custom scales:</span>
                          {ratingScales.map(rs => (
                            <span
                              key={rs.id}
                              className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-slate-900 border border-slate-800 rounded text-slate-300"
                            >
                              <span>{rs.name}</span>
                              <button
                                type="button"
                                onClick={async () => {
                                  const deleted = await onDeleteRatingScale(rs.id);
                                  if (deleted !== false && defScaleId === rs.id) {
                                    setDefScaleId('builtin-stars-5');
                                  }
                                }}
                                title="Delete custom rating scale"
                                className="text-slate-500 hover:text-rose-400 cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={!newScaleName.trim() || isSaving}
                      className="px-4 py-1.5 text-xs font-semibold bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Save Custom Rating Scale
                    </button>
                  </div>
                </form>
              )}

              {/* Create / Edit Standalone Goal Form (Title + WYSIWYG + Rating) */}
              <form onSubmit={handleSaveGoalDefinitionSubmit} className="p-4 sm:p-5 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                  <div className="md:col-span-5">
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Goal Title
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={300}
                      value={defTitle}
                      onChange={e => setDefTitle(e.target.value)}
                      placeholder="e.g., Expand Enterprise Pipeline, Complete Leadership Track..."
                      className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div className="md:col-span-3">
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Company / Team (Opt.)
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={defCompany}
                      onChange={e => setDefCompany(e.target.value)}
                      placeholder="e.g., Acme Corp..."
                      className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-xs font-medium text-slate-300 mb-1">Category</label>
                    <select
                      value={defCategory}
                      onChange={e => setDefCategory(e.target.value as MonthlyGoalCategory)}
                      className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-amber-500"
                    >
                      {Object.entries(CATEGORY_META).map(([key, meta]) => (
                        <option key={key} value={key}>
                          {meta.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-xs font-medium text-slate-300 mb-1">Priority</label>
                    <select
                      value={defPriority}
                      onChange={e => setDefPriority(e.target.value as MonthlyGoalPriority)}
                      className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-amber-500"
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                      <option value="urgent">Urgent</option>
                    </select>
                  </div>
                </div>

                {/* Rating Scale Picker & Interactive Rating */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center px-3.5 py-3 bg-slate-950/60 border border-slate-800/80 rounded-lg">
                  <div className="lg:col-span-4 space-y-1">
                    <label className="block text-xs font-medium text-slate-300">
                      Rating Scale Definition
                    </label>
                    <select
                      value={defScaleId}
                      onChange={e => {
                        setDefScaleId(e.target.value);
                        setDefRatingValue(undefined);
                      }}
                      className="w-full px-2.5 py-1.5 text-xs bg-slate-900 border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:border-amber-500"
                    >
                      <option value="">No Rating Scale</option>
                      <optgroup label="Built-in Rating Scales">
                        {BUILTIN_RATING_SCALES.map(rs => (
                          <option key={rs.id} value={rs.id}>
                            {rs.name}
                          </option>
                        ))}
                      </optgroup>
                      {ratingScales.length > 0 && (
                        <optgroup label="Your Custom Rating Scales">
                          {ratingScales.map(rs => (
                            <option key={rs.id} value={rs.id}>
                              {rs.name} ({rs.mode === 'labels' ? `${rs.levels.length} tiers` : `1–${rs.maxValue}`})
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  </div>

                  <div className="lg:col-span-8 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-medium text-slate-300">
                        {activeDefScale ? `Set Rating (${activeDefScale.name})` : 'Rating'}
                      </label>
                      {!isScaleBuilderOpen && (
                        <button
                          type="button"
                          onClick={() => setIsScaleBuilderOpen(true)}
                          className="text-[11px] font-medium text-amber-300 hover:text-amber-200 cursor-pointer"
                        >
                          + Define New Rating
                        </button>
                      )}
                    </div>
                    {activeDefScale ? (
                      renderInteractiveRatingControl(activeDefScale, defRatingValue, setDefRatingValue)
                    ) : (
                      <p className="text-xs text-slate-500">
                        Select a rating scale or define your own custom scale.
                      </p>
                    )}
                  </div>
                </div>

                {/* WYSIWYG Rich Text Box */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-300">
                    Goal Details &amp; Action Plan (WYSIWYG Rich Text)
                  </label>
                  <RichTextEditor
                    value={defRichContent}
                    onChange={setDefRichContent}
                    placeholder="Write formatted goal objectives, checklists, KPIs, or executive notes..."
                    minHeight="150px"
                  />
                </div>

                {/* Optional Instant Month Association (Create Mode Only) */}
                {!editingDefId && (
                  <div className="space-y-2 px-3.5 py-2.5 bg-slate-950/60 border border-slate-800/80 rounded-lg">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="flex items-center gap-2 text-xs font-medium text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={defAssociateOnSave}
                          onChange={e => setDefAssociateOnSave(e.target.checked)}
                          className="w-3.5 h-3.5 accent-amber-500 rounded"
                        />
                        <span>Also associate immediately to month(s) in {selectedYear}</span>
                      </label>
                      {defAssociateOnSave && (
                        <div className="flex items-center gap-1.5 text-[11px]">
                          <button
                            type="button"
                            onClick={() => setDefInitialMonths([currentMonth])}
                            className="px-2 py-0.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded cursor-pointer"
                          >
                            This Month
                          </button>
                          <button
                            type="button"
                            onClick={() => setDefInitialMonths([1, 2, 3, 4, 5, 6])}
                            className="px-2 py-0.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded cursor-pointer"
                          >
                            H1
                          </button>
                          <button
                            type="button"
                            onClick={() => setDefInitialMonths([7, 8, 9, 10, 11, 12])}
                            className="px-2 py-0.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded cursor-pointer"
                          >
                            H2
                          </button>
                          <button
                            type="button"
                            onClick={() => setDefInitialMonths([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])}
                            className="px-2 py-0.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded cursor-pointer"
                          >
                            All 12
                          </button>
                        </div>
                      )}
                    </div>

                    {defAssociateOnSave && (
                      <div className="grid grid-cols-6 sm:grid-cols-12 gap-1.5 pt-1">
                        {MONTHS.map(m => {
                          const active = defInitialMonths.includes(m.num);
                          return (
                            <button
                              key={m.num}
                              type="button"
                              onClick={() =>
                                setDefInitialMonths(prev =>
                                  prev.includes(m.num)
                                    ? prev.length === 1
                                      ? prev
                                      : prev.filter(x => x !== m.num)
                                    : [...prev, m.num].sort((a, b) => a - b)
                                )
                              }
                              className={`py-1 px-1 rounded border text-xs transition-colors cursor-pointer ${
                                active
                                  ? 'bg-amber-600 border-amber-500 text-white font-semibold'
                                  : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                              }`}
                            >
                              {m.short}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div>
                    {defFeedback && (
                      <span className="text-xs text-emerald-400 font-medium">{defFeedback}</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {editingDefId && (
                      <button
                        type="button"
                        onClick={resetGoalDefinitionForm}
                        className="px-3 py-2 text-xs font-medium text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
                      >
                        Cancel Edit
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={!defTitle.trim() || isSaving}
                      className="flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <BookmarkPlus className="w-4 h-4" />
                      <span>
                        {editingDefId
                          ? 'Update Goal in Library'
                          : defAssociateOnSave
                          ? `Save & Associate (${defInitialMonths.length} mo)`
                          : 'Save Goal to Library'}
                      </span>
                    </button>
                  </div>
                </div>
              </form>

              {/* Saved Goal Library List */}
              {goalDefinitions.length > 0 && (
                <div className="px-4 sm:px-5 py-4 bg-slate-950/35 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Saved Goal Library ({goalDefinitions.length})
                    </h3>
                    <span className="text-[11px] text-slate-500">
                      Rate goals anytime or click &ldquo;Associate to Month(s)&rdquo; to attach them to your monthly roadmap.
                    </span>
                  </div>

                  <div className="divide-y divide-slate-800/80 border border-slate-800 rounded-lg bg-slate-900/50">
                    {goalDefinitions.map(def => {
                      const catMeta = CATEGORY_META[def.category];
                      const priMeta = PRIORITY_META[def.priority];
                      const linkedList = linkedGoalsByDefId.get(def.id) || [];
                      const isExpanded = Boolean(expandedDefIds[def.id]);
                      const hasRich = Boolean(stripHtmlToText(def.richContent));
                      const ratingText = formatRatingSummary(
                        def.ratingMode,
                        def.ratingValue,
                        def.ratingMax,
                        def.ratingLabel,
                        def.ratingScaleName
                      );
                      const defScaleObj =
                        (def.ratingScaleId ? allRatingScales.find(s => s.id === def.ratingScaleId) : null) ||
                        (def.ratingMode
                          ? {
                              id: def.ratingScaleId || 'custom',
                              name: def.ratingScaleName || 'Rating',
                              mode: def.ratingMode,
                              maxValue: def.ratingMax || 5,
                              levels: def.ratingLevels || [],
                              createdAt: '',
                              updatedAt: ''
                            }
                          : BUILTIN_RATING_SCALES[0]);

                      return (
                        <div key={def.id} className="p-3.5 space-y-2">
                          <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-baseline flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedDefIds(prev => ({ ...prev, [def.id]: !prev[def.id] }))
                                  }
                                  className="text-left text-xs sm:text-sm font-semibold text-white hover:text-amber-300 transition-colors cursor-pointer"
                                >
                                  {def.title}
                                </button>
                              </div>

                              {/* Unboxed Metadata */}
                              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-400">
                                {def.company && (
                                  <>
                                    <span className="font-medium text-sky-300">{def.company}</span>
                                    <span aria-hidden="true">·</span>
                                  </>
                                )}
                                <span style={{ color: catMeta.color }} className="font-medium">
                                  {catMeta.label}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className={priMeta.textClass}>{priMeta.label}</span>
                                {ratingText && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-medium text-amber-300 font-mono tabular-nums">
                                      {ratingText}
                                    </span>
                                  </>
                                )}
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums text-slate-300">
                                  {linkedList.length === 0
                                    ? 'Not assigned to any month yet'
                                    : `Associated to ${linkedList.length} month${linkedList.length === 1 ? '' : 's'} (${linkedList
                                        .slice(0, 6)
                                        .map(g => `${MONTHS[g.month - 1].short} '${String(g.year).slice(-2)}`)
                                        .join(', ')}${linkedList.length > 6 ? ` +${linkedList.length - 6}` : ''})`}
                                </span>
                              </div>

                              {/* Inline Interactive Quick Rating */}
                              <div className="pt-1 flex flex-wrap items-center gap-2">
                                <span className="text-[10px] uppercase tracking-wider text-slate-500">
                                  {defScaleObj.name}:
                                </span>
                                {renderInteractiveRatingControl(
                                  defScaleObj,
                                  def.ratingValue,
                                  val => handleQuickRateDefinition(def, val),
                                  true
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => openAssociateModal(def)}
                                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <Link2 className="w-3.5 h-3.5" />
                                <span>Associate to Month(s)</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => loadDefIntoForm(def)}
                                title="Edit goal"
                                className="p-1.5 text-slate-400 hover:text-amber-300 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>

                              <button
                                type="button"
                                onClick={() => void onDeleteGoalDefinition(def.id)}
                                title="Delete goal from library"
                                className="p-1.5 text-slate-500 hover:text-rose-400 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {hasRich && (
                            <div
                              className={`pt-1 pl-2 border-l border-slate-800 ${
                                isExpanded ? '' : 'max-h-24 overflow-hidden'
                              }`}
                            >
                              <SafeRichTextViewer html={def.richContent} />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Dedicated Multi-Month & Company Period Goals Section */}
        <section
          id="multi-month-company-section"
          className="bg-slate-900/70 border border-slate-800 rounded-xl overflow-hidden"
        >
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-800/80 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <CalendarRange className="w-4 h-4 text-sky-400 shrink-0" />
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-white">
                  Multi-Month &amp; Company Period Goals
                </h2>
                <p className="text-xs text-slate-400 truncate">
                  Set one recurring goal across 6 months, a full 12-month year, or a rolling company cycle — even spanning across years.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsMultiSectionOpen(v => !v)}
              className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-300 hover:text-white bg-slate-800/70 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{isMultiSectionOpen ? 'Hide' : 'Expand'}</span>
              {isMultiSectionOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>

          {isMultiSectionOpen && (
            <div>
              <form onSubmit={handleCreateMultiMonthGoalSubmit} className="p-4 sm:p-5 space-y-4">
                {/* Company / Organization + Span Presets */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                  <div className="lg:col-span-4 space-y-1.5">
                    <label className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                      <Building2 className="w-3.5 h-3.5 text-sky-400" />
                      <span>Company / Client / Team (Optional)</span>
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={multiCompany}
                      onChange={e => setMultiCompany(e.target.value)}
                      placeholder="e.g., Acme Corp, Client Beta, Internal..."
                      className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
                    />
                    {availableCompanies.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        <span className="text-[11px] text-slate-500">Quick pick:</span>
                        {availableCompanies.slice(0, 6).map(comp => (
                          <button
                            key={comp}
                            type="button"
                            onClick={() => setMultiCompany(comp)}
                            className={`px-2 py-0.5 text-[11px] rounded border transition-colors cursor-pointer ${
                              multiCompany === comp
                                ? 'bg-sky-600/20 border-sky-500/60 text-sky-300'
                                : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                            }`}
                          >
                            {comp}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="lg:col-span-8 space-y-2">
                    <label className="block text-xs font-medium text-slate-300">
                      Company Period / Multi-Month Span
                    </label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { id: 'full_year', label: `Full Year (12 Months · ${multiStartYear})` },
                          { id: 'h1_6m', label: '6 Months · H1 (Jan–Jun)' },
                          { id: 'h2_6m', label: '6 Months · H2 (Jul–Dec)' },
                          { id: 'rolling_6m', label: '6 Months · Rolling' },
                          { id: 'rolling_3m', label: '3 Months · Rolling' },
                          { id: 'custom_months', label: 'Custom Months' }
                        ] as Array<{ id: MultiSpanPreset; label: string }>
                      ).map(opt => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => applyMultiPreset(opt.id)}
                          className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            multiPreset === opt.id
                              ? 'bg-sky-600 border-sky-500 text-white'
                              : 'bg-slate-950 border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    {/* Rolling / Year / Duration Controls */}
                    {(multiPreset === 'rolling_6m' || multiPreset === 'rolling_3m') && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                        <div>
                          <label className="block text-[11px] text-slate-400 mb-1">Start Month</label>
                          <select
                            value={multiStartMonth}
                            onChange={e => setMultiStartMonth(Number(e.target.value))}
                            className="w-full px-2.5 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-sky-500"
                          >
                            {MONTHS.map(m => (
                              <option key={m.num} value={m.num}>
                                {m.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-400 mb-1">Start Year</label>
                          <input
                            type="number"
                            min={2000}
                            max={2100}
                            value={multiStartYear}
                            onChange={e =>
                              setMultiStartYear(Math.min(2100, Math.max(2000, Number(e.target.value) || currentYear)))
                            }
                            className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-sky-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-400 mb-1">Duration (Months)</label>
                          <select
                            value={multiDurationMonths}
                            onChange={e => setMultiDurationMonths(Number(e.target.value))}
                            className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-sky-500"
                          >
                            {[2, 3, 4, 5, 6, 8, 9, 10, 12, 18, 24].map(n => (
                              <option key={n} value={n}>
                                {n} months
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}

                    {(multiPreset === 'full_year' || multiPreset === 'h1_6m' || multiPreset === 'h2_6m') && (
                      <div className="flex items-center gap-2 pt-1">
                        <label className="text-[11px] text-slate-400">Applies to Year:</label>
                        <input
                          type="number"
                          min={2000}
                          max={2100}
                          value={multiStartYear}
                          onChange={e =>
                            setMultiStartYear(Math.min(2100, Math.max(2000, Number(e.target.value) || currentYear)))
                          }
                          className="w-24 px-2.5 py-1 text-xs font-mono tabular-nums bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-sky-500"
                        />
                      </div>
                    )}

                    {multiPreset === 'custom_months' && (
                      <div className="space-y-1.5 pt-1">
                        <div className="flex items-center gap-2">
                          <label className="text-[11px] text-slate-400">Year:</label>
                          <input
                            type="number"
                            min={2000}
                            max={2100}
                            value={multiStartYear}
                            onChange={e =>
                              setMultiStartYear(Math.min(2100, Math.max(2000, Number(e.target.value) || currentYear)))
                            }
                            className="w-24 px-2.5 py-1 text-xs font-mono tabular-nums bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-sky-500"
                          />
                        </div>
                        <div className="grid grid-cols-6 sm:grid-cols-12 gap-1.5">
                          {MONTHS.map(m => {
                            const active = multiCustomMonths.includes(m.num);
                            return (
                              <button
                                key={m.num}
                                type="button"
                                onClick={() => toggleMultiCustomMonth(m.num)}
                                className={`py-1.5 px-1 rounded-md border text-xs transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-sky-600 border-sky-500 text-white font-semibold'
                                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                                }`}
                              >
                                {m.short}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Live Multi-Month Schedule Preview */}
                    <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-slate-300 bg-slate-950/70 border border-slate-800/80 rounded-lg px-3 py-2">
                      <span className="font-semibold text-sky-300 font-mono tabular-nums">
                        {multiComputedSpanLabel}
                      </span>
                      <span aria-hidden="true" className="text-slate-600">·</span>
                      <span className="text-slate-400 font-mono tabular-nums">
                        {multiTargetSlots
                          .slice(0, 12)
                          .map(s => `${MONTHS[s.month - 1].short} '${String(s.year).slice(-2)}`)
                          .join(', ')}
                        {multiTargetSlots.length > 12 ? ` +${multiTargetSlots.length - 12} more` : ''}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Shared Goal Fields */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                  <div className="md:col-span-5">
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Shared Goal Title
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={300}
                      value={multiTitle}
                      onChange={e => setMultiTitle(e.target.value)}
                      placeholder="e.g., Maintain 99.9% SLA, Close $50k MRR, Publish 4 reports..."
                      className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-xs font-medium text-slate-300 mb-1">Category</label>
                    <select
                      value={multiCategory}
                      onChange={e => setMultiCategory(e.target.value as MonthlyGoalCategory)}
                      className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-sky-500"
                    >
                      {Object.entries(CATEGORY_META).map(([key, meta]) => (
                        <option key={key} value={key}>
                          {meta.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-xs font-medium text-slate-300 mb-1">Priority</label>
                    <select
                      value={multiPriority}
                      onChange={e => setMultiPriority(e.target.value as MonthlyGoalPriority)}
                      className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-sky-500"
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                      <option value="urgent">Urgent</option>
                    </select>
                  </div>

                  <div className="md:col-span-3 grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Target (Optional)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={multiTargetValue}
                        onChange={e => setMultiTargetValue(e.target.value)}
                        placeholder="e.g. 600"
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-950 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">Unit</label>
                      <input
                        type="text"
                        maxLength={40}
                        value={multiUnit}
                        onChange={e => setMultiUnit(e.target.value)}
                        placeholder="k USD, demos..."
                        className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
                      />
                    </div>
                  </div>
                </div>

                {/* Target Allocation Mode when numeric target entered */}
                {multiPerMonthTarget !== undefined && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-950/70 border border-slate-800/80 rounded-lg text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-slate-400">Target allocation:</span>
                      <button
                        type="button"
                        onClick={() => setMultiTargetMode('per_month')}
                        className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                          multiTargetMode === 'per_month'
                            ? 'bg-sky-600 text-white'
                            : 'bg-slate-900 text-slate-400 hover:text-white'
                        }`}
                      >
                        Same Target Every Month
                      </button>
                      <button
                        type="button"
                        onClick={() => setMultiTargetMode('split_total')}
                        className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                          multiTargetMode === 'split_total'
                            ? 'bg-sky-600 text-white'
                            : 'bg-slate-900 text-slate-400 hover:text-white'
                        }`}
                      >
                        Split Total Evenly Across {multiTargetSlots.length} Months
                      </button>
                    </div>
                    <span className="font-mono tabular-nums text-sky-300">
                      → {multiPerMonthTarget}
                      {multiUnit.trim() ? ` ${multiUnit.trim()}` : ''} / month
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                  <div className="md:col-span-6">
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Company Context / Notes (Optional)
                    </label>
                    <textarea
                      rows={2}
                      maxLength={5000}
                      value={multiDescription}
                      onChange={e => setMultiDescription(e.target.value)}
                      placeholder="Applies to every month in this company goal period..."
                      className="w-full px-3 py-2 text-xs bg-slate-950 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-sky-500 resize-none"
                    />
                  </div>

                  <div className="md:col-span-6 space-y-1.5">
                    <label className="block text-xs font-medium text-slate-300">
                      Recurring Monthly Checkpoints (Optional)
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        maxLength={190}
                        value={multiMilestoneDraft}
                        onChange={e => setMultiMilestoneDraft(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddMultiMilestone();
                          }
                        }}
                        placeholder="Add checkpoint repeated each month..."
                        className="flex-1 px-3 py-2 text-xs bg-slate-950 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
                      />
                      <button
                        type="button"
                        onClick={handleAddMultiMilestone}
                        className="px-3 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Add Step
                      </button>
                    </div>
                    {multiMilestones.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {multiMilestones.map((line, i) => (
                          <span
                            key={i}
                            className="inline-flex items-center gap-1.5 px-2 py-1 text-xs bg-slate-950 border border-slate-800 rounded text-slate-300"
                          >
                            <ListChecks className="w-3 h-3 text-sky-400 shrink-0" />
                            <span className="max-w-[200px] truncate">{parseMilestoneLine(line).text}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setMultiMilestones(prev => prev.filter((_, idx) => idx !== i))
                              }
                              className="text-slate-500 hover:text-rose-400 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex items-center gap-3">
                    <label className="text-xs text-slate-400">Initial Status:</label>
                    <select
                      value={multiStatus}
                      onChange={e => setMultiStatus(e.target.value as MonthlyGoalStatus)}
                      className="px-2.5 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-sky-500"
                    >
                      <option value="not_started">Not Started</option>
                      <option value="in_progress">In Progress</option>
                      <option value="completed">Completed</option>
                      <option value="paused">Paused</option>
                    </select>
                    {multiFeedback && (
                      <span className="text-xs text-emerald-400 font-medium">{multiFeedback}</span>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={!multiTitle.trim() || multiTargetSlots.length === 0 || isSaving}
                    className="flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <CalendarRange className="w-4 h-4" />
                    <span>
                      Create {multiTargetSlots.length} Linked Monthly Goal{multiTargetSlots.length === 1 ? '' : 's'}
                    </span>
                  </button>
                </div>
              </form>

              {/* Active Multi-Month & Company Roadmaps Rollup */}
              {multiMonthSeries.length > 0 && (
                <div className="border-t border-slate-800 px-4 sm:px-5 py-4 space-y-3 bg-slate-950/35">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Active Multi-Month &amp; Company Roadmaps ({multiMonthSeries.length})
                    </h3>
                    <span className="text-[11px] text-slate-500">
                      Click any month check to toggle completion, or click the month label to edit.
                    </span>
                  </div>

                  <div className="divide-y divide-slate-800/80 border border-slate-800 rounded-lg bg-slate-900/50">
                    {multiMonthSeries.map(series => {
                      const catMeta = CATEGORY_META[series.category];
                      return (
                        <div key={series.key} className="p-3.5 space-y-2.5">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex items-baseline flex-wrap gap-x-2 gap-y-0.5">
                                <span className="text-xs sm:text-sm font-semibold text-white">
                                  {series.title}
                                </span>
                                {series.company && (
                                  <span className="text-xs font-medium text-sky-300">
                                    · {series.company}
                                  </span>
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-x-1.5 text-[11px] text-slate-400">
                                <span className="font-mono tabular-nums text-slate-300">
                                  {series.spanLabel}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span style={{ color: catMeta.color }}>{catMeta.label}</span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums text-emerald-400">
                                  {series.completedCount}/{series.items.length} months completed ({series.avgProgress}%)
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                disabled={isSaving}
                                onClick={() => handleExtendSeries(series)}
                                title="Clone last month into next consecutive month"
                                className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:text-white bg-slate-800 hover:bg-slate-700 disabled:opacity-50 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                                <span>+1 Month</span>
                              </button>

                              <button
                                type="button"
                                disabled={isSaving}
                                onClick={() => void handleDeleteSeries(series)}
                                title="Delete entire multi-month series"
                                className="px-2 py-1 text-[11px] text-slate-400 hover:text-rose-400 hover:bg-slate-800 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                              >
                                Delete Series
                              </button>
                            </div>
                          </div>

                          {/* Series Month Strip */}
                          <div className="flex flex-wrap gap-1.5">
                            {series.items.map(item => {
                              const done = item.status === 'completed';
                              return (
                                <div
                                  key={item.id}
                                  className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] transition-colors ${
                                    done
                                      ? 'bg-emerald-950/40 border-emerald-700/50 text-emerald-300'
                                      : item.status === 'in_progress'
                                      ? 'bg-indigo-950/40 border-indigo-700/50 text-indigo-200'
                                      : 'bg-slate-950 border-slate-800 text-slate-300'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => handleToggleGoalComplete(item)}
                                    title={done ? 'Mark incomplete' : 'Mark month completed'}
                                    className="hover:scale-110 transition-transform cursor-pointer"
                                  >
                                    {renderStatusIcon(item.status)}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(item)}
                                    className="font-mono tabular-nums hover:underline cursor-pointer"
                                  >
                                    {MONTHS[item.month - 1].short} '{String(item.year).slice(-2)}
                                  </button>
                                  <span className="font-mono tabular-nums text-[10px] opacity-75">
                                    {item.progress}%
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Quick Single-Month / Selected-Month Goal Creation Section */}
        <section
          id="monthly-goal-creator-section"
          className="bg-slate-900/70 border border-slate-800 rounded-xl overflow-hidden"
        >
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-800/80 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Plus className="w-4 h-4 text-indigo-400 shrink-0" />
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-white">
                  Create Monthly Goal ({selectedYear} · Month-by-Month)
                </h2>
                <p className="text-xs text-slate-400 truncate">
                  Quickly add a goal to specific month(s) within {selectedYear}.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsCreatorOpen(v => !v)}
              className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-300 hover:text-white bg-slate-800/70 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{isCreatorOpen ? 'Hide' : 'Expand'}</span>
              {isCreatorOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>

          {isCreatorOpen && (
            <form onSubmit={handleCreateGoalSubmit} className="p-4 sm:p-5 space-y-4">
              {/* 12-Month Picker */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-medium text-slate-300">
                    Target Month(s) in {selectedYear}
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => selectMonthPreset('current')}
                      className="px-2 py-1 text-[11px] font-medium text-slate-300 hover:text-white bg-slate-800/70 hover:bg-slate-800 rounded transition-colors cursor-pointer"
                    >
                      This Month
                    </button>
                    <button
                      type="button"
                      onClick={() => selectMonthPreset('q1')}
                      className="px-2 py-1 text-[11px] font-medium text-slate-300 hover:text-white bg-slate-800/70 hover:bg-slate-800 rounded transition-colors cursor-pointer"
                    >
                      Q1
                    </button>
                    <button
                      type="button"
                      onClick={() => selectMonthPreset('q2')}
                      className="px-2 py-1 text-[11px] font-medium text-slate-300 hover:text-white bg-slate-800/70 hover:bg-slate-800 rounded transition-colors cursor-pointer"
                    >
                      Q2
                    </button>
                    <button
                      type="button"
                      onClick={() => selectMonthPreset('q3')}
                      className="px-2 py-1 text-[11px] font-medium text-slate-300 hover:text-white bg-slate-800/70 hover:bg-slate-800 rounded transition-colors cursor-pointer"
                    >
                      Q3
                    </button>
                    <button
                      type="button"
                      onClick={() => selectMonthPreset('q4')}
                      className="px-2 py-1 text-[11px] font-medium text-slate-300 hover:text-white bg-slate-800/70 hover:bg-slate-800 rounded transition-colors cursor-pointer"
                    >
                      Q4
                    </button>
                    <button
                      type="button"
                      onClick={() => selectMonthPreset('all')}
                      className="px-2 py-1 text-[11px] font-medium text-indigo-300 hover:text-white bg-indigo-950/70 hover:bg-indigo-900/70 border border-indigo-800/60 rounded transition-colors cursor-pointer"
                    >
                      All 12 Months
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-12 gap-1.5">
                  {MONTHS.map(m => {
                    const isSelected = createMonths.includes(m.num);
                    const countInMonth = unfilteredGoalsByMonth[m.num]?.length || 0;
                    return (
                      <button
                        key={m.num}
                        type="button"
                        onClick={() => toggleCreateMonth(m.num)}
                        className={`flex flex-col items-center justify-center py-2 px-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-indigo-600 border-indigo-500 text-white font-semibold'
                            : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                        }`}
                      >
                        <span className="whitespace-nowrap">{m.short}</span>
                        <span
                          className={`text-[10px] font-mono tabular-nums ${
                            isSelected ? 'text-indigo-100' : 'text-slate-500'
                          }`}
                        >
                          {countInMonth} {countInMonth === 1 ? 'goal' : 'goals'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Goal Form Inputs */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                <div className="md:col-span-4">
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Goal Title
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={300}
                    value={createTitle}
                    onChange={e => setCreateTitle(e.target.value)}
                    placeholder="e.g., Ship v2 billing engine, Read 2 books..."
                    className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Company (Opt.)
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={createCompany}
                    onChange={e => setCreateCompany(e.target.value)}
                    placeholder="Company name..."
                    className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Category
                  </label>
                  <select
                    value={createCategory}
                    onChange={e => setCreateCategory(e.target.value as MonthlyGoalCategory)}
                    className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                  >
                    {Object.entries(CATEGORY_META).map(([key, meta]) => (
                      <option key={key} value={key}>
                        {meta.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-1">
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Priority
                  </label>
                  <select
                    value={createPriority}
                    onChange={e => setCreatePriority(e.target.value as MonthlyGoalPriority)}
                    className="w-full px-2 py-2 text-sm bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Med</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>

                <div className="md:col-span-3 grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Target (Opt.)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={createTargetValue}
                      onChange={e => setCreateTargetValue(e.target.value)}
                      placeholder="e.g. 10"
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-950 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Unit
                    </label>
                    <input
                      type="text"
                      maxLength={40}
                      value={createUnit}
                      onChange={e => setCreateUnit(e.target.value)}
                      placeholder="books, km..."
                      className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                <div className="md:col-span-6">
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Notes / Success Criteria (Optional)
                  </label>
                  <textarea
                    rows={2}
                    maxLength={5000}
                    value={createDescription}
                    onChange={e => setCreateDescription(e.target.value)}
                    placeholder="What does completing this month's goal look like?"
                    className="w-full px-3 py-2 text-xs bg-slate-950 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 resize-none"
                  />
                </div>

                <div className="md:col-span-6 space-y-1.5">
                  <label className="block text-xs font-medium text-slate-300">
                    Milestones / Action Steps (Optional)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={190}
                      value={createMilestoneDraft}
                      onChange={e => setCreateMilestoneDraft(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCreateMilestone();
                        }
                      }}
                      placeholder="Add a step and press Enter..."
                      className="flex-1 px-3 py-2 text-xs bg-slate-950 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={handleAddCreateMilestone}
                      className="px-3 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Add Step
                    </button>
                  </div>
                  {createMilestones.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {createMilestones.map((line, i) => (
                        <span
                          key={i}
                          className="inline-flex items-center gap-1.5 px-2 py-1 text-xs bg-slate-950 border border-slate-800 rounded text-slate-300"
                        >
                          <ListChecks className="w-3 h-3 text-indigo-400 shrink-0" />
                          <span className="max-w-[200px] truncate">{parseMilestoneLine(line).text}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setCreateMilestones(prev => prev.filter((_, idx) => idx !== i))
                            }
                            className="text-slate-500 hover:text-rose-400 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-3">
                  <label className="text-xs text-slate-400">Initial Status:</label>
                  <select
                    value={createStatus}
                    onChange={e => setCreateStatus(e.target.value as MonthlyGoalStatus)}
                    className="px-2.5 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-indigo-500"
                  >
                    <option value="not_started">Not Started</option>
                    <option value="in_progress">In Progress</option>
                    <option value="completed">Completed</option>
                    <option value="paused">Paused</option>
                  </select>
                  {createFeedback && (
                    <span className="text-xs text-emerald-400 font-medium">{createFeedback}</span>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={!createTitle.trim() || isSaving}
                  className="flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    {createMonths.length === 1
                      ? `Save Goal for ${MONTHS[createMonths[0] - 1].name}`
                      : `Save Goal for ${createMonths.length} Months`}
                  </span>
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Search & Filter Toolbar */}
        {viewMode !== 'planner' && (
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search monthly goals, companies, units, or milestones..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-slate-900 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-lg overflow-x-auto">
                {(['all', 'not_started', 'in_progress', 'completed', 'paused'] as const).map(st => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      statusFilter === st
                        ? 'bg-slate-800 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {st === 'all' ? 'All Statuses' : STATUS_META[st].label}
                  </button>
                ))}
              </div>

              {availableCompanies.length > 0 && (
                <select
                  value={companyFilter}
                  onChange={e => setCompanyFilter(e.target.value)}
                  className="px-3 py-1.5 text-xs bg-slate-900 border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-indigo-500"
                >
                  <option value="all">All Companies</option>
                  {availableCompanies.map(comp => (
                    <option key={comp} value={comp}>
                      {comp}
                    </option>
                  ))}
                </select>
              )}

              <select
                value={categoryFilter}
                onChange={e => setCategoryFilter(e.target.value as 'all' | MonthlyGoalCategory)}
                className="px-3 py-1.5 text-xs bg-slate-900 border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-indigo-500"
              >
                <option value="all">All Categories</option>
                {Object.entries(CATEGORY_META).map(([key, meta]) => (
                  <option key={key} value={key}>
                    {meta.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* VIEW 1: 12-Month Grid (January – December) */}
        {viewMode === 'grid' && (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
            {MONTHS.map(monthObj => {
              const monthGoals = goalsByMonth[monthObj.num] || [];
              const isCurrent = selectedYear === currentYear && monthObj.num === currentMonth;
              const completedInMonth = monthGoals.filter(g => g.status === 'completed').length;
              const avgMonthProgress =
                monthGoals.length > 0
                  ? Math.round(monthGoals.reduce((s, g) => s + (g.progress || 0), 0) / monthGoals.length)
                  : 0;

              return (
                <div
                  key={monthObj.num}
                  className={`flex flex-col bg-slate-900/60 border rounded-xl overflow-hidden ${
                    isCurrent ? 'border-indigo-500/70' : 'border-slate-800/90'
                  }`}
                >
                  {/* Month Card Header */}
                  <div className="px-4 py-3 border-b border-slate-800/80 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono tabular-nums text-slate-500">
                          {String(monthObj.num).padStart(2, '0')}
                        </span>
                        <h3 className="text-sm font-semibold text-white truncate">
                          {monthObj.name}
                        </h3>
                        {isCurrent && (
                          <span className="text-[11px] font-medium text-indigo-400">
                            · Current
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400 font-mono tabular-nums">
                        {monthGoals.length === 0
                          ? 'No goals set'
                          : `${completedInMonth}/${monthGoals.length} completed · ${avgMonthProgress}%`}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setFocusedMonth(monthObj.num);
                        setViewMode('focus');
                      }}
                      title={`Open ${monthObj.name} focus view`}
                      className="px-2 py-1 text-[11px] font-medium text-slate-400 hover:text-white hover:bg-slate-800 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Focus
                    </button>
                  </div>

                  {/* Month Hairline Progress */}
                  <div className="h-0.5 w-full bg-slate-800">
                    <div
                      className="h-full bg-indigo-500 transition-all duration-200"
                      style={{ width: `${avgMonthProgress}%` }}
                    />
                  </div>

                  {/* Month Goals List */}
                  <div className="flex-1 px-4 py-2 min-h-[150px] flex flex-col justify-between">
                    {monthGoals.length === 0 ? (
                      <div className="py-6 text-center space-y-2">
                        <p className="text-xs text-slate-500">
                          No goals scheduled for {monthObj.name} {selectedYear}.
                        </p>
                      </div>
                    ) : (
                      <div>{monthGoals.map(g => renderGoalRow(g, true))}</div>
                    )}

                    <div className="pt-2 mt-2 border-t border-slate-800/60">
                      <button
                        type="button"
                        onClick={() => jumpToCreateForMonth(monthObj.num)}
                        className="w-full flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium text-slate-400 hover:text-indigo-300 hover:bg-slate-800/60 rounded-lg transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Goal for {monthObj.short}</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* VIEW 2: 12-Month Dedicated Goal Builder */}
        {viewMode === 'planner' && (
          <section className="bg-slate-900/60 border border-slate-800 rounded-xl overflow-hidden">
            <div className="px-4 sm:px-5 py-4 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-white">
                  12-Month Goal Builder ({selectedYear})
                </h2>
                <p className="text-xs text-slate-400">
                  Create goals month-by-month across all 12 months in one unified planning sheet.
                </p>
              </div>

              <div className="flex items-center gap-3">
                {batchFeedback && (
                  <span className="text-xs text-emerald-400 font-medium">{batchFeedback}</span>
                )}
                <button
                  type="button"
                  disabled={filledBatchMonthsCount === 0 || isSaving}
                  onClick={handleSaveAllBatchRows}
                  className="flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>
                    Create {filledBatchMonthsCount > 0 ? `${filledBatchMonthsCount} ` : ''}Filled Goals
                  </span>
                </button>
              </div>
            </div>

            <div className="divide-y divide-slate-800/80">
              {MONTHS.map(m => {
                const draft = batchDrafts[m.num];
                const existingInMonth = unfilteredGoalsByMonth[m.num] || [];
                const isCurrent = selectedYear === currentYear && m.num === currentMonth;

                return (
                  <div
                    key={m.num}
                    className={`p-4 space-y-2.5 ${isCurrent ? 'bg-indigo-950/15' : ''}`}
                  >
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-center">
                      {/* Month Label */}
                      <div className="lg:col-span-2 flex items-center justify-between lg:justify-start gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-mono tabular-nums text-slate-500">
                            {String(m.num).padStart(2, '0')}
                          </span>
                          <span className="text-sm font-semibold text-white">{m.name}</span>
                          {isCurrent && (
                            <span className="text-[11px] font-medium text-indigo-400">Now</span>
                          )}
                        </div>
                        <span className="text-[11px] font-mono tabular-nums text-slate-400">
                          {existingInMonth.length} saved
                        </span>
                      </div>

                      {/* Goal Title */}
                      <div className="lg:col-span-3">
                        <input
                          type="text"
                          maxLength={300}
                          value={draft.title}
                          onChange={e =>
                            setBatchDrafts(prev => ({
                              ...prev,
                              [m.num]: { ...prev[m.num], title: e.target.value }
                            }))
                          }
                          placeholder={`Set goal for ${m.name} ${selectedYear}...`}
                          className="w-full px-3 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                        />
                      </div>

                      {/* Company */}
                      <div className="lg:col-span-2">
                        <input
                          type="text"
                          maxLength={120}
                          value={draft.company}
                          onChange={e =>
                            setBatchDrafts(prev => ({
                              ...prev,
                              [m.num]: { ...prev[m.num], company: e.target.value }
                            }))
                          }
                          placeholder="Company (opt.)"
                          className="w-full px-2.5 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                        />
                      </div>

                      {/* Category */}
                      <div className="lg:col-span-1">
                        <select
                          value={draft.category}
                          onChange={e =>
                            setBatchDrafts(prev => ({
                              ...prev,
                              [m.num]: {
                                ...prev[m.num],
                                category: e.target.value as MonthlyGoalCategory
                              }
                            }))
                          }
                          className="w-full px-2 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-indigo-500"
                        >
                          {Object.entries(CATEGORY_META).map(([key, meta]) => (
                            <option key={key} value={key}>
                              {meta.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Priority */}
                      <div className="lg:col-span-1">
                        <select
                          value={draft.priority}
                          onChange={e =>
                            setBatchDrafts(prev => ({
                              ...prev,
                              [m.num]: {
                                ...prev[m.num],
                                priority: e.target.value as MonthlyGoalPriority
                              }
                            }))
                          }
                          className="w-full px-2 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-indigo-500"
                        >
                          <option value="low">Low</option>
                          <option value="medium">Med</option>
                          <option value="high">High</option>
                          <option value="urgent">Urgent</option>
                        </select>
                      </div>

                      {/* Target & Unit */}
                      <div className="lg:col-span-2 grid grid-cols-2 gap-1.5">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={draft.targetValue}
                          onChange={e =>
                            setBatchDrafts(prev => ({
                              ...prev,
                              [m.num]: { ...prev[m.num], targetValue: e.target.value }
                            }))
                          }
                          placeholder="Target"
                          className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-slate-950 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                        />
                        <input
                          type="text"
                          maxLength={40}
                          value={draft.unit}
                          onChange={e =>
                            setBatchDrafts(prev => ({
                              ...prev,
                              [m.num]: { ...prev[m.num], unit: e.target.value }
                            }))
                          }
                          placeholder="Unit"
                          className="w-full px-2.5 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                        />
                      </div>

                      {/* Save Row Button */}
                      <div className="lg:col-span-1 flex justify-end">
                        <button
                          type="button"
                          disabled={!draft.title.trim() || isSaving}
                          onClick={() => handleSaveBatchRow(m.num)}
                          className="w-full lg:w-auto px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-indigo-600 disabled:opacity-40 text-slate-200 hover:text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Add
                        </button>
                      </div>
                    </div>

                    {/* Existing goals preview for this month */}
                    {existingInMonth.length > 0 && (
                      <div className="lg:pl-[16.666%] flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
                        {existingInMonth.map(g => (
                          <button
                            key={g.id}
                            type="button"
                            onClick={() => openEditModal(g)}
                            className="inline-flex items-center gap-1.5 hover:text-white transition-colors cursor-pointer"
                          >
                            {renderStatusIcon(g.status)}
                            <span className={g.status === 'completed' ? 'line-through text-slate-500' : 'text-slate-300'}>
                              {g.company ? `${g.company}: ` : ''}{g.title}
                            </span>
                            <span className="font-mono tabular-nums text-slate-500">
                              ({g.progress}%)
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* VIEW 3: Selected Month Focus */}
        {viewMode === 'focus' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left Month Rail */}
            <div className="lg:col-span-3 bg-slate-900/60 border border-slate-800 rounded-xl overflow-hidden divide-y divide-slate-800/70 self-start">
              {MONTHS.map(m => {
                const list = goalsByMonth[m.num] || [];
                const active = focusedMonth === m.num;
                const avg =
                  list.length > 0
                    ? Math.round(list.reduce((s, g) => s + (g.progress || 0), 0) / list.length)
                    : 0;
                return (
                  <button
                    key={m.num}
                    type="button"
                    onClick={() => setFocusedMonth(m.num)}
                    className={`w-full px-4 py-2.5 flex items-center justify-between text-left transition-colors cursor-pointer ${
                      active ? 'bg-indigo-600/20 text-white' : 'text-slate-300 hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-xs font-mono tabular-nums text-slate-500">
                        {String(m.num).padStart(2, '0')}
                      </span>
                      <span className="text-xs font-semibold truncate">{m.name}</span>
                    </div>
                    <span className="text-xs font-mono tabular-nums text-slate-400 shrink-0">
                      {list.length} · {avg}%
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Right Month Detail Panel */}
            <div className="lg:col-span-9 bg-slate-900/60 border border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
                <div>
                  <h2 className="text-lg font-bold text-white">
                    {MONTHS[focusedMonth - 1].name} {selectedYear}
                  </h2>
                  <p className="text-xs text-slate-400">
                    Detailed view of all goals, milestones, and target progress for{' '}
                    {MONTHS[focusedMonth - 1].name}.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => jumpToCreateForMonth(focusedMonth)}
                  className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New {MONTHS[focusedMonth - 1].short} Goal</span>
                </button>
              </div>

              {(goalsByMonth[focusedMonth] || []).length === 0 ? (
                <div className="py-12 text-center space-y-3">
                  <p className="text-sm text-slate-400">
                    No goals match your filters for {MONTHS[focusedMonth - 1].name} {selectedYear}.
                  </p>
                  <button
                    type="button"
                    onClick={() => jumpToCreateForMonth(focusedMonth)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Create Goal for {MONTHS[focusedMonth - 1].name}</span>
                  </button>
                </div>
              ) : (
                <div>{(goalsByMonth[focusedMonth] || []).map(g => renderGoalRow(g, false))}</div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Edit Goal Modal */}
      {editingGoal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs">
          <div className="w-full max-w-xl bg-slate-900 border border-slate-800 rounded-xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-white">Edit Monthly Goal</h3>
                {editingGoal.spanLabel && (
                  <p className="text-[11px] text-sky-300 font-mono tabular-nums">
                    Series Span: {editingGoal.spanLabel}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setEditingGoal(null)}
                className="p-1 text-slate-400 hover:text-white rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditModal} className="p-5 space-y-4 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-300 mb-1">Goal Title</label>
                  <input
                    type="text"
                    required
                    maxLength={300}
                    value={editTitle}
                    onChange={e => setEditTitle(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Company (Opt.)</label>
                  <input
                    type="text"
                    maxLength={120}
                    value={editCompany}
                    onChange={e => setEditCompany(e.target.value)}
                    placeholder="Company / Client..."
                    className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Month</label>
                  <select
                    value={editMonth}
                    onChange={e => setEditMonth(Number(e.target.value))}
                    className="w-full px-2.5 py-2 text-xs bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                  >
                    {MONTHS.map(m => (
                      <option key={m.num} value={m.num}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Year</label>
                  <input
                    type="number"
                    min={2000}
                    max={2100}
                    value={editYear}
                    onChange={e => setEditYear(Number(e.target.value))}
                    className="w-full px-2.5 py-2 text-xs font-mono tabular-nums bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Category</label>
                  <select
                    value={editCategory}
                    onChange={e => setEditCategory(e.target.value as MonthlyGoalCategory)}
                    className="w-full px-2.5 py-2 text-xs bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                  >
                    {Object.entries(CATEGORY_META).map(([key, meta]) => (
                      <option key={key} value={key}>
                        {meta.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Priority</label>
                  <select
                    value={editPriority}
                    onChange={e => setEditPriority(e.target.value as MonthlyGoalPriority)}
                    className="w-full px-2.5 py-2 text-xs bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Status</label>
                  <select
                    value={editStatus}
                    onChange={e => {
                      const st = e.target.value as MonthlyGoalStatus;
                      setEditStatus(st);
                      if (st === 'completed') setEditProgress(100);
                    }}
                    className="w-full px-3 py-2 text-xs bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                  >
                    <option value="not_started">Not Started</option>
                    <option value="in_progress">In Progress</option>
                    <option value="completed">Completed</option>
                    <option value="paused">Paused</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Progress (<span className="font-mono tabular-nums">{editProgress}%</span>)
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={editProgress}
                    onChange={e => {
                      const val = Number(e.target.value);
                      setEditProgress(val);
                      if (val >= 100) setEditStatus('completed');
                      else if (val > 0 && editStatus === 'not_started') setEditStatus('in_progress');
                    }}
                    className="w-full accent-indigo-500 mt-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Current</label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={editCurrentValue}
                    onChange={e => {
                      const val = e.target.value;
                      setEditCurrentValue(val);
                      const numCur = Number(val);
                      const numTgt = Number(editTargetValue);
                      if (val !== '' && editTargetValue !== '' && numTgt > 0 && Number.isFinite(numCur)) {
                        const pct = Math.min(100, Math.max(0, Math.round((numCur / numTgt) * 100)));
                        setEditProgress(pct);
                        if (pct >= 100) setEditStatus('completed');
                      }
                    }}
                    placeholder="0"
                    className="w-full px-2.5 py-2 text-xs font-mono tabular-nums bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Target</label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={editTargetValue}
                    onChange={e => setEditTargetValue(e.target.value)}
                    placeholder="Optional"
                    className="w-full px-2.5 py-2 text-xs font-mono tabular-nums bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Unit</label>
                  <input
                    type="text"
                    maxLength={40}
                    value={editUnit}
                    onChange={e => setEditUnit(e.target.value)}
                    placeholder="books, hrs..."
                    className="w-full px-2.5 py-2 text-xs bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              {/* Goal Rating Definition & Value */}
              <div className="px-3.5 py-3 bg-slate-950/60 border border-slate-800/80 rounded-lg space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-medium text-slate-300">Goal Rating</label>
                  <select
                    value={editRatingScaleId}
                    onChange={e => {
                      setEditRatingScaleId(e.target.value);
                      setEditRatingValue(undefined);
                    }}
                    className="px-2.5 py-1 text-xs bg-slate-900 border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:border-amber-500"
                  >
                    <option value="">No Rating</option>
                    <optgroup label="Built-in Rating Scales">
                      {BUILTIN_RATING_SCALES.map(rs => (
                        <option key={rs.id} value={rs.id}>
                          {rs.name}
                        </option>
                      ))}
                    </optgroup>
                    {ratingScales.length > 0 && (
                      <optgroup label="Your Custom Rating Scales">
                        {ratingScales.map(rs => (
                          <option key={rs.id} value={rs.id}>
                            {rs.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>
                {activeEditScale &&
                  renderInteractiveRatingControl(
                    activeEditScale,
                    editRatingValue,
                    setEditRatingValue
                  )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Goal Notes (WYSIWYG Rich Text)
                </label>
                <RichTextEditor
                  value={editRichDescription}
                  onChange={setEditRichDescription}
                  placeholder="Write formatted monthly notes, checklists, or milestones..."
                  minHeight="130px"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-slate-300">Milestones</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={190}
                    value={editMilestoneDraft}
                    onChange={e => setEditMilestoneDraft(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        const clean = editMilestoneDraft.trim();
                        if (clean && editMilestones.length < 20) {
                          setEditMilestones(prev => [...prev, formatMilestoneLine(false, clean)]);
                          setEditMilestoneDraft('');
                        }
                      }
                    }}
                    placeholder="Add milestone step..."
                    className="flex-1 px-3 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const clean = editMilestoneDraft.trim();
                      if (clean && editMilestones.length < 20) {
                        setEditMilestones(prev => [...prev, formatMilestoneLine(false, clean)]);
                        setEditMilestoneDraft('');
                      }
                    }}
                    className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg cursor-pointer"
                  >
                    Add
                  </button>
                </div>

                {editMilestones.length > 0 && (
                  <div className="space-y-1 max-h-36 overflow-y-auto pr-1">
                    {editMilestones.map((line, idx) => {
                      const parsed = parseMilestoneLine(line);
                      return (
                        <div
                          key={idx}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setEditMilestones(prev =>
                                prev.map((l, i) =>
                                  i === idx ? formatMilestoneLine(!parsed.done, parsed.text) : l
                                )
                              )
                            }
                            className="flex items-center gap-2 text-left min-w-0 flex-1 cursor-pointer"
                          >
                            {parsed.done ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            ) : (
                              <Circle className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                            )}
                            <span className={`truncate ${parsed.done ? 'line-through text-slate-500' : 'text-slate-200'}`}>
                              {parsed.text}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setEditMilestones(prev => prev.filter((_, i) => i !== idx))
                            }
                            className="text-slate-500 hover:text-rose-400 shrink-0 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingGoal(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition-colors cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Associate Library Goal to Month(s) Modal */}
      {associatingDef && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-white truncate">
                  Associate Goal to Month(s)
                </h3>
                <p className="text-xs text-amber-300 truncate">{associatingDef.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setAssociatingDef(null)}
                className="p-1 text-slate-400 hover:text-white rounded cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmAssociateModal} className="p-5 space-y-4 overflow-y-auto">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <label className="text-xs font-medium text-slate-300">Target Year:</label>
                  <input
                    type="number"
                    min={2000}
                    max={2100}
                    value={assocYear}
                    onChange={e =>
                      setAssocYear(Math.min(2100, Math.max(2000, Number(e.target.value) || selectedYear)))
                    }
                    className="w-24 px-2.5 py-1 text-xs font-mono tabular-nums bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAssocMonths([currentMonth])}
                    className="px-2 py-1 text-[11px] bg-slate-800 hover:bg-slate-700 text-slate-200 rounded cursor-pointer"
                  >
                    This Month
                  </button>
                  <button
                    type="button"
                    onClick={() => setAssocMonths([1, 2, 3, 4, 5, 6])}
                    className="px-2 py-1 text-[11px] bg-slate-800 hover:bg-slate-700 text-slate-200 rounded cursor-pointer"
                  >
                    H1 (6M)
                  </button>
                  <button
                    type="button"
                    onClick={() => setAssocMonths([7, 8, 9, 10, 11, 12])}
                    className="px-2 py-1 text-[11px] bg-slate-800 hover:bg-slate-700 text-slate-200 rounded cursor-pointer"
                  >
                    H2 (6M)
                  </button>
                  <button
                    type="button"
                    onClick={() => setAssocMonths([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])}
                    className="px-2 py-1 text-[11px] bg-slate-800 hover:bg-slate-700 text-slate-200 rounded cursor-pointer"
                  >
                    All 12
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-300">
                  Select Month(s) to Associate ({assocMonths.length} selected)
                </label>
                <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                  {MONTHS.map(m => {
                    const active = assocMonths.includes(m.num);
                    const alreadyLinked = (linkedGoalsByDefId.get(associatingDef.id) || []).some(
                      g => g.year === assocYear && g.month === m.num
                    );
                    return (
                      <button
                        key={m.num}
                        type="button"
                        onClick={() =>
                          setAssocMonths(prev =>
                            prev.includes(m.num)
                              ? prev.length === 1
                                ? prev
                                : prev.filter(x => x !== m.num)
                              : [...prev, m.num].sort((a, b) => a - b)
                          )
                        }
                        className={`py-2 px-2 rounded-lg border text-xs transition-colors cursor-pointer text-center ${
                          active
                            ? 'bg-indigo-600 border-indigo-500 text-white font-semibold'
                            : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <div>{m.short}</div>
                        {alreadyLinked && (
                          <div className="text-[9px] text-emerald-300 font-normal">Linked</div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Monthly Target (Optional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={assocTargetValue}
                    onChange={e => setAssocTargetValue(e.target.value)}
                    placeholder="e.g. 10"
                    className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Unit (Optional)
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={assocUnit}
                    onChange={e => setAssocUnit(e.target.value)}
                    placeholder="deals, hrs, %..."
                    className="w-full px-3 py-2 text-xs bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setAssociatingDef(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={assocMonths.length === 0 || isSaving}
                  className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-lg transition-colors cursor-pointer"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>
                    Associate to {assocMonths.length} Month{assocMonths.length === 1 ? '' : 's'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
