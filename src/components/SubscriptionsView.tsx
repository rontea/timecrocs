import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  CreditCard,
  Plus,
  Search,
  RefreshCw,
  Calendar,
  ExternalLink,
  Pause,
  Play,
  Edit3,
  Trash2,
  X,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ArrowUpDown,
  DollarSign,
  ShieldCheck,
  ShieldAlert,
  Ban,
  Bell,
  AlarmClock,
  AlarmClockPlus
} from 'lucide-react';
import {
  SubscriptionItem,
  SubscriptionCycle,
  SubscriptionStatus,
  SubscriptionCategory
} from '../types/index.js';
import { format, differenceInCalendarDays, parseISO, subDays } from 'date-fns';
import { DatePickerField } from './DateTimePickerFields.js';
import { getSafeExternalUrl } from '../utils/richText.js';

interface SubscriptionsViewProps {
  subscriptions: SubscriptionItem[];
  requestedEditSubscription?: { subscriptionId: string; nonce: number } | null;
  onSaveSubscription: (sub: SubscriptionItem) => Promise<void> | void;
  onDeleteSubscription: (id: string) => Promise<boolean | void> | void;
  onRenewSubscription: (id: string) => Promise<void> | void;
  onScheduleRenewalEvent: (sub: SubscriptionItem) => void;
}

const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: '$',
  EUR: '€',
  GBP: '£',
  JPY: '¥',
  PHP: '₱',
  SGD: 'S$',
  CAD: 'CA$',
  AUD: 'A$',
  CHF: 'CHF ',
  CNY: '¥',
  HKD: 'HK$',
  INR: '₹',
  KRW: '₩',
  MYR: 'RM ',
  THB: '฿',
  IDR: 'Rp ',
  VND: '₫',
  NZD: 'NZ$',
  SEK: 'kr ',
  NOK: 'kr ',
  DKK: 'kr ',
  BRL: 'R$',
  MXN: 'MX$',
  AED: 'AED ',
  SAR: 'SAR ',
  ZAR: 'R ',
  TWD: 'NT$',
  PLN: 'zł '
};

const ZERO_DECIMAL_CURRENCIES = new Set(['JPY', 'KRW', 'VND', 'IDR']);

const CATEGORY_LABELS: Record<SubscriptionCategory, string> = {
  software: 'Software & Dev',
  cloud: 'Cloud & Infra',
  productivity: 'Productivity',
  media: 'Media & Streaming',
  security: 'Security & Privacy',
  finance: 'Finance & Billing',
  utilities: 'Utilities',
  other: 'Other'
};

const CYCLE_LABELS: Record<SubscriptionCycle, string> = {
  weekly: 'Weekly',
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  yearly: 'Yearly'
};

const COLOR_OPTIONS = [
  '#6366F1',
  '#0EA5E9',
  '#10B981',
  '#F59E0B',
  '#EC4899',
  '#8B5CF6',
  '#06B6D4',
  '#EF4444'
];

export function getMonthlyEquivalent(cost: number, cycle: SubscriptionCycle): number {
  switch (cycle) {
    case 'weekly':
      return (cost * 52) / 12;
    case 'monthly':
      return cost;
    case 'quarterly':
      return cost / 3;
    case 'yearly':
      return cost / 12;
    default:
      return cost;
  }
}

export function getAnnualEquivalent(cost: number, cycle: SubscriptionCycle): number {
  switch (cycle) {
    case 'weekly':
      return cost * 52;
    case 'monthly':
      return cost * 12;
    case 'quarterly':
      return cost * 4;
    case 'yearly':
      return cost;
    default:
      return cost * 12;
  }
}

export function getDaysUntilBilling(nextBillingDate: string): number {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const [y, m, d] = nextBillingDate.split('-').map(Number);
    const target = new Date(y, (m || 1) - 1, d || 1);
    target.setHours(0, 0, 0, 0);
    return differenceInCalendarDays(target, today);
  } catch {
    return 0;
  }
}

export function getCancelDeadlineDate(nextBillingDate: string): Date | null {
  try {
    const [y, m, d] = nextBillingDate.split('-').map(Number);
    const target = new Date(y, (m || 1) - 1, d || 1);
    return subDays(target, 1);
  } catch {
    return null;
  }
}

export function getDaysUntilDate(dateStr?: string): number | null {
  if (!dateStr) return null;
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const [y, m, d] = dateStr.split('-').map(Number);
    if (!y || !m || !d) return null;
    const target = new Date(y, m - 1, d);
    target.setHours(0, 0, 0, 0);
    return differenceInCalendarDays(target, today);
  } catch {
    return null;
  }
}

export function formatLocalDateYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatMoney(amount: number, currency = 'USD'): string {
  const code = (currency || 'USD').toUpperCase();
  const sym = CURRENCY_SYMBOLS[code] || `${code} `;
  const decimals = ZERO_DECIMAL_CURRENCIES.has(code) ? 0 : 2;
  return `${sym}${amount.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  })}`;
}

function formatPlanCost(cost: number, currency = 'USD'): string {
  if (cost === 0) {
    return `Free (${(currency || 'USD').toUpperCase()})`;
  }
  return formatMoney(cost, currency);
}

export const SubscriptionsView: React.FC<SubscriptionsViewProps> = ({
  subscriptions,
  requestedEditSubscription,
  onSaveSubscription,
  onDeleteSubscription,
  onRenewSubscription,
  onScheduleRenewalEvent
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | SubscriptionStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | SubscriptionCategory>('all');
  const [currencyFilter, setCurrencyFilter] = useState<'all' | string>('all');
  const [sortBy, setSortBy] = useState<'renewal' | 'cost-desc' | 'cost-asc' | 'name'>('renewal');

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSub, setEditingSub] = useState<SubscriptionItem | null>(null);

  // Form fields
  const [formName, setFormName] = useState('');
  const [formVendor, setFormVendor] = useState('');
  const [formCost, setFormCost] = useState('');
  const [formCurrency, setFormCurrency] = useState('USD');
  const [formCustomCurrency, setFormCustomCurrency] = useState('');
  const [formCycle, setFormCycle] = useState<SubscriptionCycle>('monthly');
  const [formNextDate, setFormNextDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [formStatus, setFormStatus] = useState<SubscriptionStatus>('active');
  const [formCategory, setFormCategory] = useState<SubscriptionCategory>('software');
  const [formAutoRenew, setFormAutoRenew] = useState(true);
  const [formCancelBeforeRenewal, setFormCancelBeforeRenewal] = useState(false);
  const [formAttentionDate, setFormAttentionDate] = useState('');
  const [formAttentionNote, setFormAttentionNote] = useState('');
  const [formReminderDays, setFormReminderDays] = useState(3);
  const [formPaymentMethod, setFormPaymentMethod] = useState('');
  const [formUrl, setFormUrl] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formColor, setFormColor] = useState('#6366F1');
  const [formError, setFormError] = useState<string | null>(null);

  // Quick Attention Day Picker state (triggered by Alarm / "+" right of subscription name)
  const [attentionModalSub, setAttentionModalSub] = useState<SubscriptionItem | null>(null);
  const [quickAttentionDate, setQuickAttentionDate] = useState('');
  const [quickAttentionNote, setQuickAttentionNote] = useState('');

  const openNewModal = () => {
    setEditingSub(null);
    setFormName('');
    setFormVendor('');
    setFormCost('15.00');
    setFormCurrency('USD');
    setFormCustomCurrency('');
    setFormCycle('monthly');
    const nextMonth = new Date();
    nextMonth.setMonth(nextMonth.getMonth() + 1);
    setFormNextDate(nextMonth.toISOString().split('T')[0]);
    setFormStatus('active');
    setFormCategory('software');
    setFormAutoRenew(true);
    setFormCancelBeforeRenewal(false);
    setFormAttentionDate('');
    setFormAttentionNote('');
    setFormReminderDays(3);
    setFormPaymentMethod('');
    setFormUrl('');
    setFormNotes('');
    setFormColor('#6366F1');
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (sub: SubscriptionItem) => {
    const code = (sub.currency || 'USD').toUpperCase();
    const isKnown = Object.prototype.hasOwnProperty.call(CURRENCY_SYMBOLS, code);
    setEditingSub(sub);
    setFormName(sub.name);
    setFormVendor(sub.vendor || '');
    setFormCost(String(sub.cost));
    setFormCurrency(isKnown ? code : '__CUSTOM__');
    setFormCustomCurrency(isKnown ? '' : code);
    setFormCycle(sub.billingCycle);
    setFormNextDate(sub.nextBillingDate);
    setFormStatus(sub.status);
    setFormCategory(sub.category);
    setFormAutoRenew(sub.autoRenew);
    setFormCancelBeforeRenewal(Boolean(sub.cancelBeforeRenewal));
    setFormAttentionDate(sub.attentionDate || '');
    setFormAttentionNote(sub.attentionNote || '');
    setFormReminderDays(sub.reminderDays ?? 3);
    setFormPaymentMethod(sub.paymentMethod || '');
    setFormUrl(sub.url || '');
    setFormNotes(sub.notes || '');
    setFormColor(sub.color || '#6366F1');
    setFormError(null);
    setIsModalOpen(true);
  };

  const lastHandledEditNonceRef = useRef<number | null>(null);
  useEffect(() => {
    if (!requestedEditSubscription?.subscriptionId) return;
    if (lastHandledEditNonceRef.current === requestedEditSubscription.nonce) return;
    const target = subscriptions.find(s => s.id === requestedEditSubscription.subscriptionId);
    if (!target) return;
    lastHandledEditNonceRef.current = requestedEditSubscription.nonce;
    openEditModal(target);
  }, [requestedEditSubscription, subscriptions]);

  const openAttentionPicker = (sub: SubscriptionItem) => {
    setAttentionModalSub(sub);
    setQuickAttentionDate(sub.attentionDate || formatLocalDateYmd(new Date()));
    setQuickAttentionNote(sub.attentionNote || '');
  };

  const handleSaveQuickAttention = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!attentionModalSub) return;
    await onSaveSubscription({
      ...attentionModalSub,
      attentionDate: quickAttentionDate.trim() || undefined,
      attentionNote: quickAttentionNote.trim() || undefined,
      updatedAt: new Date().toISOString()
    });
    setAttentionModalSub(null);
  };

  const handleClearAttention = async (sub: SubscriptionItem) => {
    await onSaveSubscription({
      ...sub,
      attentionDate: undefined,
      attentionNote: undefined,
      updatedAt: new Date().toISOString()
    });
    if (attentionModalSub?.id === sub.id) {
      setAttentionModalSub(null);
    }
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) {
      setFormError('Service name is required.');
      return;
    }
    const trimmedCost = formCost.trim();
    const parsedCost =
      trimmedCost === '' && formStatus === 'trial' ? 0 : parseFloat(trimmedCost);
    if (isNaN(parsedCost) || parsedCost < 0) {
      setFormError('Please enter a valid non-negative cost (use 0 for a free trial).');
      return;
    }

    const resolvedCurrency =
      formCurrency === '__CUSTOM__'
        ? formCustomCurrency.trim().toUpperCase()
        : formCurrency.toUpperCase();
    if (!/^[A-Z]{2,5}$/.test(resolvedCurrency)) {
      setFormError('Please enter a valid currency code (e.g. USD, EUR, SGD, PHP).');
      return;
    }

    if (!formNextDate) {
      setFormError('Next billing date is required.');
      return;
    }

    const now = new Date().toISOString();
    const payload: SubscriptionItem = {
      id: editingSub?.id || `sub-${Date.now()}`,
      name: formName.trim(),
      vendor: formVendor.trim() || undefined,
      cost: parsedCost,
      currency: resolvedCurrency,
      billingCycle: formCycle,
      nextBillingDate: formNextDate,
      startDate: editingSub?.startDate || now.split('T')[0],
      status: formStatus,
      category: formCategory,
      autoRenew: formAutoRenew,
      cancelBeforeRenewal: formCancelBeforeRenewal,
      attentionDate: formAttentionDate.trim() || undefined,
      attentionNote: formAttentionNote.trim() || undefined,
      reminderDays: Number(formReminderDays),
      paymentMethod: formPaymentMethod.trim() || undefined,
      url: formUrl.trim() || undefined,
      notes: formNotes.trim() || undefined,
      color: formColor,
      calendarEventId: editingSub?.calendarEventId,
      createdAt: editingSub?.createdAt || now,
      updatedAt: now
    };

    await onSaveSubscription(payload);
    setIsModalOpen(false);
  };

  const handleTogglePause = async (sub: SubscriptionItem) => {
    const nextStatus: SubscriptionStatus = sub.status === 'paused' ? 'active' : 'paused';
    await onSaveSubscription({
      ...sub,
      status: nextStatus,
      updatedAt: new Date().toISOString()
    });
  };

  const handleCancelSubscription = async (sub: SubscriptionItem) => {
    await onSaveSubscription({
      ...sub,
      status: 'cancelled',
      autoRenew: false,
      cancelBeforeRenewal: false,
      updatedAt: new Date().toISOString()
    });
  };

  const handleDisableAutoRenew = async (sub: SubscriptionItem) => {
    await onSaveSubscription({
      ...sub,
      autoRenew: false,
      cancelBeforeRenewal: false,
      updatedAt: new Date().toISOString()
    });
  };

  const handleToggleCancelAlert = async (sub: SubscriptionItem) => {
    await onSaveSubscription({
      ...sub,
      cancelBeforeRenewal: !sub.cancelBeforeRenewal,
      updatedAt: new Date().toISOString()
    });
  };

  // Distinct currencies across all subscriptions
  const availableCurrencies = useMemo(() => {
    const set = new Set<string>();
    subscriptions.forEach(s => {
      if (s.currency) set.add(s.currency.toUpperCase());
    });
    return Array.from(set).sort();
  }, [subscriptions]);

  // Summary metrics (grouped accurately per currency)
  const metrics = useMemo(() => {
    const scopedSubs =
      currencyFilter === 'all'
        ? subscriptions
        : subscriptions.filter(s => (s.currency || 'USD').toUpperCase() === currencyFilter);

    const activeSubs = scopedSubs.filter(s => s.status === 'active');
    const trialSubs = scopedSubs.filter(s => s.status === 'trial');
    const pausedSubs = scopedSubs.filter(s => s.status === 'paused');

    const monthlyMap = new Map<string, number>();
    const annualMap = new Map<string, number>();
    activeSubs.forEach(s => {
      const curr = (s.currency || 'USD').toUpperCase();
      monthlyMap.set(curr, (monthlyMap.get(curr) || 0) + getMonthlyEquivalent(s.cost, s.billingCycle));
      annualMap.set(curr, (annualMap.get(curr) || 0) + getAnnualEquivalent(s.cost, s.billingCycle));
    });

    const monthlyByCurrency = Array.from(monthlyMap.entries()).sort((a, b) => b[1] - a[1]);
    const annualByCurrency = Array.from(annualMap.entries()).sort((a, b) => b[1] - a[1]);

    const primaryCurrency =
      monthlyByCurrency[0]?.[0] ||
      (currencyFilter !== 'all' ? currencyFilter : scopedSubs[0]?.currency?.toUpperCase()) ||
      'USD';

    const monthlyActive = monthlyMap.get(primaryCurrency) || 0;
    const annualActive = annualMap.get(primaryCurrency) || 0;

    const upcoming7Days = scopedSubs.filter(s => {
      if (s.status !== 'active' && s.status !== 'trial') return false;
      const days = getDaysUntilBilling(s.nextBillingDate);
      return days <= 7;
    });

    const upcomingMap = new Map<string, number>();
    upcoming7Days.forEach(s => {
      const curr = (s.currency || 'USD').toUpperCase();
      upcomingMap.set(curr, (upcomingMap.get(curr) || 0) + s.cost);
    });
    const upcomingByCurrency = Array.from(upcomingMap.entries()).sort((a, b) => b[1] - a[1]);
    const upcomingPrimaryCurrency = upcomingByCurrency[0]?.[0] || primaryCurrency;
    const upcoming7DaysTotal = upcomingMap.get(upcomingPrimaryCurrency) || 0;

    const attentionAlerts = subscriptions
      .filter(s => {
        if (s.status !== 'active' && s.status !== 'trial') return false;
        const days = getDaysUntilBilling(s.nextBillingDate);
        const attDays = getDaysUntilDate(s.attentionDate);
        return (
          days <= Math.max(s.reminderDays ?? 3, 7) ||
          Boolean(s.cancelBeforeRenewal) ||
          (attDays !== null && attDays <= 0)
        );
      })
      .sort((a, b) => getDaysUntilBilling(a.nextBillingDate) - getDaysUntilBilling(b.nextBillingDate));

    // Scheduled user-set attention day notifications (due today or overdue)
    const scheduledAttentionAlerts = subscriptions
      .filter(s => {
        if (s.status === 'cancelled') return false;
        const attDays = getDaysUntilDate(s.attentionDate);
        return attDays !== null && attDays <= 0;
      })
      .sort((a, b) => (a.attentionDate || '').localeCompare(b.attentionDate || ''));

    // Urgent 1-day-prior cancellation alerts (to stop auto-renewal before charge)
    const cancelPriorAlerts = subscriptions
      .filter(s => {
        if (s.status !== 'active' && s.status !== 'trial') return false;
        const days = getDaysUntilBilling(s.nextBillingDate);
        if (days > 1) return false;
        return Boolean(s.cancelBeforeRenewal) || s.autoRenew;
      })
      .sort((a, b) => getDaysUntilBilling(a.nextBillingDate) - getDaysUntilBilling(b.nextBillingDate));

    return {
      scopedCount: scopedSubs.length,
      activeCount: activeSubs.length,
      trialCount: trialSubs.length,
      pausedCount: pausedSubs.length,
      monthlyActive,
      annualActive,
      primaryCurrency,
      monthlyByCurrency,
      annualByCurrency,
      upcoming7DaysCount: upcoming7Days.length,
      upcoming7DaysTotal,
      upcomingPrimaryCurrency,
      upcomingByCurrency,
      attentionAlerts,
      scheduledAttentionAlerts,
      cancelPriorAlerts
    };
  }, [subscriptions, currencyFilter]);

  // Category spend breakdown (monthly equivalent for active subscriptions, separated cleanly per currency)
  const categoryBreakdown = useMemo(() => {
    const activeScoped = subscriptions.filter(s => {
      if (s.status !== 'active') return false;
      if (currencyFilter !== 'all' && (s.currency || 'USD').toUpperCase() !== currencyFilter) {
        return false;
      }
      return true;
    });

    const currencyTotals = new Map<string, number>();
    const map = new Map<string, { category: SubscriptionCategory; currency: string; amount: number }>();

    activeScoped.forEach(s => {
      const curr = (s.currency || 'USD').toUpperCase();
      const monthly = getMonthlyEquivalent(s.cost, s.billingCycle);
      currencyTotals.set(curr, (currencyTotals.get(curr) || 0) + monthly);
      const key = `${s.category}::${curr}`;
      const existing = map.get(key);
      if (existing) {
        existing.amount += monthly;
      } else {
        map.set(key, { category: s.category, currency: curr, amount: monthly });
      }
    });

    const isMultiCurrency = currencyTotals.size > 1;

    return Array.from(map.values())
      .map(entry => {
        const currTotal = currencyTotals.get(entry.currency) || 0;
        const baseLabel = CATEGORY_LABELS[entry.category] || entry.category;
        return {
          key: `${entry.category}-${entry.currency}`,
          category: entry.category,
          currency: entry.currency,
          label: isMultiCurrency ? `${baseLabel} · ${entry.currency}` : baseLabel,
          amount: entry.amount,
          pct: currTotal > 0 ? Math.round((entry.amount / currTotal) * 100) : 0
        };
      })
      .sort((a, b) => b.amount - a.amount);
  }, [subscriptions, currencyFilter]);

  // Filtered and sorted subscriptions
  const filteredSubscriptions = useMemo(() => {
    return subscriptions
      .filter(sub => {
        if (statusFilter !== 'all' && sub.status !== statusFilter) return false;
        if (categoryFilter !== 'all' && sub.category !== categoryFilter) return false;
        if (currencyFilter !== 'all' && (sub.currency || 'USD').toUpperCase() !== currencyFilter) {
          return false;
        }
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const matchName = sub.name.toLowerCase().includes(q);
          const matchVendor = sub.vendor?.toLowerCase().includes(q);
          const matchPayment = sub.paymentMethod?.toLowerCase().includes(q);
          const matchNotes = sub.notes?.toLowerCase().includes(q);
          const matchCurrency = sub.currency?.toLowerCase().includes(q);
          if (!matchName && !matchVendor && !matchPayment && !matchNotes && !matchCurrency) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'renewal') {
          return a.nextBillingDate.localeCompare(b.nextBillingDate);
        }
        if (sortBy === 'cost-desc') {
          return (
            getMonthlyEquivalent(b.cost, b.billingCycle) -
            getMonthlyEquivalent(a.cost, a.billingCycle)
          );
        }
        if (sortBy === 'cost-asc') {
          return (
            getMonthlyEquivalent(a.cost, a.billingCycle) -
            getMonthlyEquivalent(b.cost, b.billingCycle)
          );
        }
        return a.name.localeCompare(b.name);
      });
  }, [subscriptions, statusFilter, categoryFilter, currencyFilter, searchQuery, sortBy]);

  const renderStatusText = (status: SubscriptionStatus) => {
    if (status === 'active') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>Active</span>
        </span>
      );
    }
    if (status === 'trial') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400">
          <Clock className="w-3.5 h-3.5 shrink-0" />
          <span>Trial</span>
        </span>
      );
    }
    if (status === 'paused') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400">
          <Pause className="w-3.5 h-3.5 shrink-0" />
          <span>Paused</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-400">
        <X className="w-3.5 h-3.5 shrink-0" />
        <span>Cancelled</span>
      </span>
    );
  };

  const renderDueText = (sub: SubscriptionItem) => {
    if (sub.status === 'cancelled' || sub.status === 'paused') {
      return <span className="text-xs text-slate-500 font-mono tabular-nums">{sub.nextBillingDate}</span>;
    }

    const days = getDaysUntilBilling(sub.nextBillingDate);
    let formattedDate = sub.nextBillingDate;
    try {
      formattedDate = format(parseISO(sub.nextBillingDate), 'MMM d, yyyy');
    } catch {}

    if (days < 0) {
      return (
        <div className="flex flex-col">
          <span className="text-xs font-mono font-semibold text-rose-400 tabular-nums">
            {formattedDate}
          </span>
          <span className="text-[11px] text-rose-400 font-medium tabular-nums">
            Overdue by {Math.abs(days)}d
          </span>
        </div>
      );
    }
    if (days === 0) {
      return (
        <div className="flex flex-col">
          <span className="text-xs font-mono font-semibold text-amber-300 tabular-nums">
            {formattedDate}
          </span>
          <span className="text-[11px] text-amber-400 font-medium">Due today</span>
        </div>
      );
    }
    if (days <= (sub.reminderDays ?? 3)) {
      return (
        <div className="flex flex-col">
          <span className="text-xs font-mono font-semibold text-amber-300 tabular-nums">
            {formattedDate}
          </span>
          <span className="text-[11px] text-amber-400 font-medium tabular-nums">
            In {days} {days === 1 ? 'day' : 'days'}
          </span>
        </div>
      );
    }
    return (
      <div className="flex flex-col">
        <span className="text-xs font-mono text-slate-200 tabular-nums">{formattedDate}</span>
        <span className="text-[11px] text-slate-500 tabular-nums">In {days} days</span>
      </div>
    );
  };

  return (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100 overflow-y-auto">
      <div className="max-w-7xl w-full mx-auto p-4 sm:p-6 space-y-6">
        {/* Top Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800/80 pb-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              Subscription Monitor
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Track recurring SaaS licenses, trial expirations, renewal dates, and monthly run rate.
            </p>
          </div>

          <button
            onClick={openNewModal}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Add Subscription</span>
          </button>
        </div>

        {/* Scheduled Attention Day Banner (User-Set Date Due Today or Overdue) */}
        {metrics.scheduledAttentionAlerts.length > 0 && (
          <div className="p-4 rounded-xl bg-rose-950/40 border border-rose-500/60 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlarmClock className="w-4 h-4 text-rose-400 shrink-0 animate-attention-float" />
                <h2 className="text-sm font-semibold text-white">
                  Attention Notification — Action Day Reached
                </h2>
              </div>
              <span className="text-xs font-mono text-rose-300 tabular-nums">
                {metrics.scheduledAttentionAlerts.length}{' '}
                {metrics.scheduledAttentionAlerts.length === 1 ? 'subscription' : 'subscriptions'} flagged for today
              </span>
            </div>

            <div className="divide-y divide-rose-500/20">
              {metrics.scheduledAttentionAlerts.map(sub => {
                const attDays = getDaysUntilDate(sub.attentionDate) ?? 0;
                const attLabel =
                  attDays === 0
                    ? `Attention scheduled for today (${sub.attentionDate})`
                    : `Attention overdue by ${Math.abs(attDays)}d (was ${sub.attentionDate})`;

                return (
                  <div
                    key={`att-${sub.id}`}
                    className="py-2.5 first:pt-1 last:pb-0 flex flex-col md:flex-row md:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-white">{sub.name}</span>
                        <AlarmClock className="w-3.5 h-3.5 text-rose-400 shrink-0 animate-attention-float" />
                        <span className="text-xs font-mono font-semibold text-rose-300 tabular-nums">
                          {sub.cost === 0 ? formatPlanCost(0, sub.currency) : `${formatMoney(sub.cost, sub.currency)}/${sub.billingCycle}`}
                        </span>
                      </div>
                      <p className="text-xs text-rose-200/90">
                        {attLabel}
                        {sub.attentionNote ? ` · ${sub.attentionNote}` : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        onClick={() => openAttentionPicker(sub)}
                        className="px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:text-white bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-lg transition-colors whitespace-nowrap"
                      >
                        Reschedule
                      </button>
                      <button
                        onClick={() => handleClearAttention(sub)}
                        className="px-2.5 py-1.5 text-xs font-medium text-emerald-200 hover:text-white bg-emerald-950/70 hover:bg-emerald-900/80 border border-emerald-700/60 rounded-lg transition-colors whitespace-nowrap"
                      >
                        Mark Handled
                      </button>
                      {(sub.status === 'active' || sub.status === 'trial') && (
                        <button
                          onClick={() => handleCancelSubscription(sub)}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded-lg transition-colors whitespace-nowrap"
                        >
                          Cancel Plan
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Urgent 1-Day Prior Cancel Alert Banner (Prevent Auto-Renew) */}
        {metrics.cancelPriorAlerts.length > 0 && (
          <div className="p-4 rounded-xl bg-rose-950/35 border border-rose-500/50 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
                <h2 className="text-sm font-semibold text-white">
                  Cancel Before Auto-Renew — Action Needed (1 Day Prior Alert)
                </h2>
              </div>
              <span className="text-xs font-mono text-rose-300 tabular-nums">
                {metrics.cancelPriorAlerts.length} {metrics.cancelPriorAlerts.length === 1 ? 'subscription' : 'subscriptions'} due tomorrow or today
              </span>
            </div>

            <div className="divide-y divide-rose-500/20">
              {metrics.cancelPriorAlerts.map(sub => {
                const days = getDaysUntilBilling(sub.nextBillingDate);
                const deadlineText =
                  days === 1
                    ? 'Auto-renews tomorrow — cancel today (1 day prior) to avoid charge'
                    : days === 0
                    ? 'Auto-renews today — cancel immediately before billing runs'
                    : `Billing date passed ${Math.abs(days)}d ago — verify cancellation status`;

                return (
                  <div
                    key={sub.id}
                    className="py-2.5 first:pt-1 last:pb-0 flex flex-col md:flex-row md:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-white">{sub.name}</span>
                        <span className="text-xs font-mono font-semibold text-rose-300 tabular-nums">
                          {sub.cost === 0 ? formatPlanCost(0, sub.currency) : `${formatMoney(sub.cost, sub.currency)}/${sub.billingCycle}`}
                        </span>
                        {sub.cancelBeforeRenewal && (
                          <span className="text-[11px] font-medium text-amber-300">
                            · Flagged for cancellation
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-rose-200/90">
                        {deadlineText} · Billing date: <span className="font-mono tabular-nums">{sub.nextBillingDate}</span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {getSafeExternalUrl(sub.url) && (
                        <a
                          href={getSafeExternalUrl(sub.url)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:text-white bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-lg transition-colors whitespace-nowrap"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Billing Portal</span>
                        </a>
                      )}
                      {sub.autoRenew && (
                        <button
                          onClick={() => handleDisableAutoRenew(sub)}
                          className="px-2.5 py-1.5 text-xs font-medium text-amber-200 hover:text-white bg-amber-950/70 hover:bg-amber-900/80 border border-amber-700/60 rounded-lg transition-colors whitespace-nowrap"
                        >
                          Turn Off Auto-Renew
                        </button>
                      )}
                      <button
                        onClick={() => handleCancelSubscription(sub)}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded-lg transition-colors whitespace-nowrap"
                      >
                        Cancel Subscription
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 4-Column KPI Summary Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-1">
            <span className="text-xs font-medium text-slate-400">Monthly Run Rate</span>
            <div className="text-2xl font-bold text-white font-mono tabular-nums">
              {formatMoney(metrics.monthlyActive, metrics.primaryCurrency)}
            </div>
            {metrics.monthlyByCurrency.length > 1 ? (
              <p className="text-xs text-slate-400 font-mono tabular-nums truncate">
                {metrics.monthlyByCurrency
                  .slice(1)
                  .map(([curr, amt]) => `+ ${formatMoney(amt, curr)}`)
                  .join(' · ')}
              </p>
            ) : (
              <p className="text-xs text-slate-500 tabular-nums">
                Across {metrics.activeCount} active subscriptions
              </p>
            )}
          </div>

          <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-1">
            <span className="text-xs font-medium text-slate-400">Annualized Spend</span>
            <div className="text-2xl font-bold text-white font-mono tabular-nums">
              {formatMoney(metrics.annualActive, metrics.primaryCurrency)}
            </div>
            {metrics.annualByCurrency.length > 1 ? (
              <p className="text-xs text-slate-400 font-mono tabular-nums truncate">
                {metrics.annualByCurrency
                  .slice(1)
                  .map(([curr, amt]) => `+ ${formatMoney(amt, curr)}`)
                  .join(' · ')}
              </p>
            ) : (
              <p className="text-xs text-slate-500">Projected 12-month total</p>
            )}
          </div>

          <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-1">
            <span className="text-xs font-medium text-slate-400">Plan Portfolio</span>
            <div className="text-2xl font-bold text-white font-mono tabular-nums">
              {metrics.scopedCount}
            </div>
            <p className="text-xs text-slate-400 tabular-nums">
              {metrics.activeCount} active · {metrics.trialCount} trial · {metrics.pausedCount} paused
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-1">
            <span className="text-xs font-medium text-slate-400">Due Within 7 Days</span>
            <div className="text-2xl font-bold text-amber-400 font-mono tabular-nums">
              {formatMoney(metrics.upcoming7DaysTotal, metrics.upcomingPrimaryCurrency)}
            </div>
            {metrics.upcomingByCurrency.length > 1 ? (
              <p className="text-xs text-slate-400 font-mono tabular-nums truncate">
                {metrics.upcomingByCurrency
                  .slice(1)
                  .map(([curr, amt]) => `+ ${formatMoney(amt, curr)}`)
                  .join(' · ')}
              </p>
            ) : (
              <p className="text-xs text-slate-500 tabular-nums">
                {metrics.upcoming7DaysCount} upcoming {metrics.upcoming7DaysCount === 1 ? 'renewal' : 'renewals'}
              </p>
            )}
          </div>
        </div>

        {/* Upcoming Renewals & Category Spend Split */}
        {subscriptions.length > 0 && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* Attention / Upcoming Renewals Panel */}
            <div className="lg:col-span-7 p-4 rounded-xl bg-slate-900 border border-slate-800 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-2.5">
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-amber-400 shrink-0" />
                  <h2 className="text-sm font-semibold text-white">
                    Upcoming Renewals & Trial Alerts
                  </h2>
                </div>
                <span className="text-xs text-slate-400 font-mono tabular-nums">
                  {metrics.attentionAlerts.length} requiring attention
                </span>
              </div>

              {metrics.attentionAlerts.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-400">
                  No renewals or trial expirations due within your alert windows.
                </div>
              ) : (
                <div className="divide-y divide-slate-800/70">
                  {metrics.attentionAlerts.slice(0, 4).map(sub => {
                    const days = getDaysUntilBilling(sub.nextBillingDate);
                    const isOverdue = days < 0;
                    const cancelDeadline = getCancelDeadlineDate(sub.nextBillingDate);
                    const cancelByStr = cancelDeadline ? format(cancelDeadline, 'MMM d') : '';
                    const attDays = getDaysUntilDate(sub.attentionDate);
                    const isAttentionDue = sub.status !== 'cancelled' && attDays !== null && attDays <= 0;
                    return (
                      <div
                        key={sub.id}
                        className="py-2.5 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-semibold text-white truncate">
                              {sub.name}
                            </span>
                            {isAttentionDue && (
                              <button
                                type="button"
                                onClick={() => openAttentionPicker(sub)}
                                title={`Attention needed (${sub.attentionDate})${sub.attentionNote ? `: ${sub.attentionNote}` : ''}`}
                                className="inline-flex items-center justify-center p-1 rounded-md text-rose-400 bg-rose-500/15 border border-rose-500/45 hover:bg-rose-500/25 hover:scale-110 transition-all animate-attention-float shrink-0"
                              >
                                <AlarmClock className="w-3.5 h-3.5 text-rose-400" />
                              </button>
                            )}
                            {sub.cancelBeforeRenewal && (
                              <span className="text-[11px] font-medium text-rose-400">
                                · Cancel 1d prior ({cancelByStr})
                              </span>
                            )}
                            {sub.status === 'trial' && (
                              <span className="text-[11px] font-medium text-amber-400">
                                · Trial ending
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-400 font-mono tabular-nums mt-0.5">
                            {formatPlanCost(sub.cost, sub.currency)} ·{' '}
                            <span className={isOverdue || days <= 1 ? 'text-rose-400 font-semibold' : 'text-amber-300'}>
                              {isOverdue
                                ? `Overdue ${Math.abs(days)}d`
                                : days === 0
                                ? 'Due today'
                                : days === 1
                                ? 'Due tomorrow (Cancel today!)'
                                : `Due in ${days}d`}
                            </span>{' '}
                            · {sub.autoRenew ? 'Auto-renew on' : 'Manual renewal'}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {(sub.cancelBeforeRenewal || (sub.autoRenew && days <= 1)) && (
                            <button
                              onClick={() => handleCancelSubscription(sub)}
                              title="Mark subscription as cancelled so it does not auto-renew"
                              className="px-2.5 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded-lg transition-colors whitespace-nowrap"
                            >
                              Cancel Plan
                            </button>
                          )}
                          <button
                            onClick={() => onScheduleRenewalEvent(sub)}
                            title="Add reminder to Calendar"
                            className="px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:text-white bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-lg transition-colors whitespace-nowrap"
                          >
                            Remind in Calendar
                          </button>
                          <button
                            onClick={() => onRenewSubscription(sub.id)}
                            title="Advance next billing date by one cycle"
                            className="px-2.5 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition-colors whitespace-nowrap"
                          >
                            Mark Renewed
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Category Spend Breakdown */}
            <div className="lg:col-span-5 p-4 rounded-xl bg-slate-900 border border-slate-800 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-2.5">
                <div className="flex items-center gap-2">
                  <DollarSign className="w-4 h-4 text-sky-400 shrink-0" />
                  <h2 className="text-sm font-semibold text-white">Monthly Spend by Category</h2>
                </div>
                <span className="text-xs text-slate-400 font-mono tabular-nums">
                  {metrics.monthlyByCurrency.length > 1
                    ? `${metrics.monthlyByCurrency.length} currencies`
                    : `${formatMoney(metrics.monthlyActive, metrics.primaryCurrency)}/mo`}
                </span>
              </div>

              {categoryBreakdown.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-400">
                  Activate a subscription to view category allocation.
                </div>
              ) : (
                <div className="space-y-3">
                  {categoryBreakdown.slice(0, 5).map(item => (
                    <div key={item.key} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-300 font-medium">{item.label}</span>
                        <span className="text-slate-200 font-mono tabular-nums">
                          {formatMoney(item.amount, item.currency)} · {item.pct}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-slate-950 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-indigo-500 rounded-full transition-all duration-200"
                          style={{ width: `${Math.max(item.pct, 4)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Filter & Search Toolbar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-900 border border-slate-800 p-3 rounded-xl">
          {/* Status Filter Tabs */}
          <div className="flex items-center gap-1 p-1 bg-slate-950 rounded-lg border border-slate-800/80 overflow-x-auto scrollbar-none">
            {(['all', 'active', 'trial', 'paused', 'cancelled'] as const).map(status => (
              <button
                key={status}
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 capitalize ${
                  statusFilter === status
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {status}
              </button>
            ))}
          </div>

          {/* Search, Category & Sort Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search service, vendor, or card..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={e => setCategoryFilter(e.target.value as any)}
              aria-label="Filter by category"
              className="px-3 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-indigo-500"
            >
              <option value="all">All Categories</option>
              {(Object.keys(CATEGORY_LABELS) as SubscriptionCategory[]).map(cat => (
                <option key={cat} value={cat}>
                  {CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>

            {availableCurrencies.length > 1 && (
              <select
                value={currencyFilter}
                onChange={e => setCurrencyFilter(e.target.value)}
                aria-label="Filter by currency"
                className="px-3 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-slate-200 font-mono focus:outline-none focus:border-indigo-500"
              >
                <option value="all">All Currencies ({availableCurrencies.length})</option>
                {availableCurrencies.map(curr => (
                  <option key={curr} value={curr}>
                    {curr} ({CURRENCY_SYMBOLS[curr]?.trim() || curr})
                  </option>
                ))}
              </select>
            )}

            <div className="flex items-center gap-1.5">
              <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <select
                value={sortBy}
                onChange={e => setSortBy(e.target.value as any)}
                aria-label="Sort subscriptions"
                className="px-3 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-indigo-500"
              >
                <option value="renewal">Sort: Next Renewal</option>
                <option value="cost-desc">Sort: Highest Monthly Cost</option>
                <option value="cost-asc">Sort: Lowest Monthly Cost</option>
                <option value="name">Sort: Name (A–Z)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Subscriptions Ledger Table */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
          {filteredSubscriptions.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <CreditCard className="w-8 h-8 text-slate-600 mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-white">
                  {subscriptions.length === 0
                    ? 'No subscriptions tracked yet'
                    : 'No subscriptions match your filters'}
                </p>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  {subscriptions.length === 0
                    ? 'Add your software tools, cloud hosting, or media memberships to track upcoming renewals and monthly spending.'
                    : 'Try clearing your search term or selecting a different status or category.'}
                </p>
              </div>
              {subscriptions.length === 0 ? (
                <button
                  onClick={openNewModal}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add First Subscription</span>
                </button>
              ) : (
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setStatusFilter('all');
                    setCategoryFilter('all');
                    setCurrencyFilter('all');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition-colors"
                >
                  Reset Filters
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[820px]">
                <thead>
                  <tr className="bg-slate-950/80 border-b border-slate-800 text-xs font-medium text-slate-400">
                    <th className="py-3 px-4">Service</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                    <th className="py-3 px-4">Cycle</th>
                    <th className="py-3 px-4">Next Billing</th>
                    <th className="py-3 px-4">Payment</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {filteredSubscriptions.map(sub => {
                    const monthlyEq = getMonthlyEquivalent(sub.cost, sub.billingCycle);
                    const attDays = getDaysUntilDate(sub.attentionDate);
                    const isAttentionDue = sub.status !== 'cancelled' && attDays !== null && attDays <= 0;
                    let formattedAttentionDate = sub.attentionDate || '';
                    if (sub.attentionDate) {
                      try {
                        formattedAttentionDate = format(parseISO(sub.attentionDate), 'MMM d');
                      } catch {}
                    }

                    return (
                      <tr
                        key={sub.id}
                        className={`hover:bg-slate-800/35 transition-colors group ${
                          isAttentionDue ? 'bg-rose-950/15' : ''
                        }`}
                      >
                        {/* Service & Vendor */}
                        <td className="py-3 px-4 max-w-[270px]">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className="w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold text-white shrink-0"
                              style={{ backgroundColor: sub.color || '#6366F1' }}
                            >
                              {sub.name.slice(0, 2).toUpperCase()}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <button
                                  onClick={() => openEditModal(sub)}
                                  className="text-xs font-semibold text-white hover:text-indigo-300 truncate text-left"
                                >
                                  {sub.name}
                                </button>

                                {/* Red hovering notification alarm icon when user's attention day is reached */}
                                {isAttentionDue && (
                                  <button
                                    type="button"
                                    onClick={() => openAttentionPicker(sub)}
                                    title={`Attention needed (${sub.attentionDate})${sub.attentionNote ? `: ${sub.attentionNote}` : ''} — click to manage`}
                                    aria-label={`Attention notification alarm for ${sub.name}`}
                                    className="inline-flex items-center justify-center p-1 rounded-md text-rose-400 bg-rose-500/20 border border-rose-500/50 hover:bg-rose-500/30 hover:text-rose-300 hover:scale-110 transition-all shrink-0 cursor-pointer animate-attention-float shadow-sm shadow-rose-950/60"
                                  >
                                    <AlarmClock className="w-3.5 h-3.5 text-rose-400" />
                                  </button>
                                )}

                                {/* Scheduled future attention alarm indicator */}
                                {!isAttentionDue && sub.attentionDate && sub.status !== 'cancelled' && (
                                  <button
                                    type="button"
                                    onClick={() => openAttentionPicker(sub)}
                                    title={`Attention scheduled for ${sub.attentionDate}${sub.attentionNote ? `: ${sub.attentionNote}` : ''} — click to edit`}
                                    aria-label={`Scheduled attention alarm for ${sub.name}`}
                                    className="inline-flex items-center justify-center p-1 rounded-md text-amber-400/90 hover:text-rose-400 hover:bg-rose-500/10 transition-colors shrink-0 cursor-pointer"
                                  >
                                    <AlarmClock className="w-3.5 h-3.5" />
                                  </button>
                                )}

                                {/* "+" icon button right of subscription name to add/set attention day */}
                                {sub.status !== 'cancelled' && (
                                  <button
                                    type="button"
                                    onClick={() => openAttentionPicker(sub)}
                                    title={
                                      sub.attentionDate
                                        ? `Update attention day (${sub.attentionDate})`
                                        : 'Set attention notification day'
                                    }
                                    aria-label={`Add attention day for ${sub.name}`}
                                    className={`inline-flex items-center justify-center gap-0.5 px-1 py-0.5 rounded-md border transition-all shrink-0 cursor-pointer ${
                                      isAttentionDue
                                        ? 'text-rose-300 bg-rose-500/15 border-rose-500/40 hover:bg-rose-500/30'
                                        : 'text-slate-400 hover:text-rose-300 bg-slate-950/60 hover:bg-rose-500/15 border-slate-800 hover:border-rose-500/40'
                                    }`}
                                  >
                                    {!sub.attentionDate && <AlarmClockPlus className="w-3 h-3 text-rose-400/80" />}
                                    <Plus className="w-3 h-3" />
                                  </button>
                                )}

                                {getSafeExternalUrl(sub.url) && (
                                  <a
                                    href={getSafeExternalUrl(sub.url)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title="Open billing portal"
                                    className="text-slate-500 hover:text-sky-400 shrink-0"
                                  >
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-400 truncate">
                                {sub.vendor || 'Direct'} · {sub.autoRenew ? 'Auto-renew' : 'Manual'}
                                {sub.cancelBeforeRenewal && (
                                  <span className="text-amber-400 font-medium"> · Cancel 1d prior</span>
                                )}
                                {sub.attentionDate && sub.status !== 'cancelled' && (
                                  <span className={isAttentionDue ? 'text-rose-400 font-semibold' : 'text-amber-300/90'}>
                                    {' '}
                                    · {isAttentionDue ? `Attention today (${formattedAttentionDate})` : `Alert ${formattedAttentionDate}`}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Category */}
                        <td className="py-3 px-4 text-xs text-slate-300 whitespace-nowrap">
                          {CATEGORY_LABELS[sub.category] || sub.category}
                        </td>

                        {/* Amount */}
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {sub.cost === 0 ? (
                            <>
                              <div className="text-xs font-semibold text-emerald-400">
                                {sub.status === 'trial' ? 'Free Trial' : 'Free'}
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                                {formatMoney(0, sub.currency)} · {sub.currency}
                              </div>
                            </>
                          ) : (
                            <>
                              <div className="text-xs font-semibold text-white font-mono tabular-nums">
                                {formatMoney(sub.cost, sub.currency)}
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                                {sub.billingCycle !== 'monthly'
                                  ? `${formatMoney(monthlyEq, sub.currency)}/mo`
                                  : sub.currency}
                              </div>
                            </>
                          )}
                        </td>

                        {/* Billing Cycle */}
                        <td className="py-3 px-4 text-xs text-slate-300 whitespace-nowrap">
                          {CYCLE_LABELS[sub.billingCycle]}
                        </td>

                        {/* Next Billing Date */}
                        <td className="py-3 px-4 whitespace-nowrap">
                          {renderDueText(sub)}
                        </td>

                        {/* Payment Method */}
                        <td className="py-3 px-4 text-xs text-slate-400 font-mono whitespace-nowrap max-w-[150px] truncate">
                          {sub.paymentMethod || '—'}
                        </td>

                        {/* Status */}
                        <td className="py-3 px-4 whitespace-nowrap">
                          {renderStatusText(sub.status)}
                        </td>

                        {/* Actions */}
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1">
                            {(sub.status === 'active' || sub.status === 'trial') && (
                              <>
                                <button
                                  onClick={() => handleToggleCancelAlert(sub)}
                                  title={
                                    sub.cancelBeforeRenewal
                                      ? '1-day prior cancel alert armed (click to disable)'
                                      : 'Arm 1-day prior cancel alert (prevent auto-renew)'
                                  }
                                  className={`p-1.5 rounded-lg transition-colors ${
                                    sub.cancelBeforeRenewal
                                      ? 'text-amber-400 bg-amber-950/60 hover:bg-amber-900/60'
                                      : 'text-slate-400 hover:text-amber-400 hover:bg-slate-800'
                                  }`}
                                >
                                  <ShieldAlert className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => onRenewSubscription(sub.id)}
                                  title="Mark paid & advance to next billing date"
                                  className="p-1.5 text-slate-400 hover:text-emerald-400 hover:bg-slate-800 rounded-lg transition-colors"
                                >
                                  <RefreshCw className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => handleCancelSubscription(sub)}
                                  title="Cancel subscription (stops auto-renew)"
                                  className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-slate-800 rounded-lg transition-colors"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}

                            {sub.status !== 'cancelled' && (
                              <button
                                onClick={() => handleTogglePause(sub)}
                                title={sub.status === 'paused' ? 'Resume subscription' : 'Pause subscription'}
                                className="p-1.5 text-slate-400 hover:text-amber-400 hover:bg-slate-800 rounded-lg transition-colors"
                              >
                                {sub.status === 'paused' ? (
                                  <Play className="w-3.5 h-3.5" />
                                ) : (
                                  <Pause className="w-3.5 h-3.5" />
                                )}
                              </button>
                            )}

                            <button
                              onClick={() => onScheduleRenewalEvent(sub)}
                              title="Create calendar reminder for renewal"
                              className="p-1.5 text-slate-400 hover:text-sky-400 hover:bg-slate-800 rounded-lg transition-colors"
                            >
                              <Calendar className="w-3.5 h-3.5" />
                            </button>

                            <button
                              onClick={() => openEditModal(sub)}
                              title="Edit subscription"
                              className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>

                            <button
                              onClick={() => void onDeleteSubscription(sub.id)}
                              title="Delete subscription"
                              className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-slate-800 rounded-lg transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Add / Edit Subscription Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-indigo-400" />
                <h3 className="text-sm font-bold text-white">
                  {editingSub ? 'Edit Subscription' : 'Add Subscription'}
                </h3>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="p-5 space-y-4 text-xs">
              {formError && (
                <div className="p-2.5 rounded-lg bg-rose-950/60 border border-rose-800 text-rose-300 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block font-medium text-slate-300">Service Name *</label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={e => setFormName(e.target.value)}
                    placeholder="e.g. GitHub Copilot, Netflix"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block font-medium text-slate-300">Vendor / Provider</label>
                  <input
                    type="text"
                    value={formVendor}
                    onChange={e => setFormVendor(e.target.value)}
                    placeholder="e.g. GitHub Inc."
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block font-medium text-slate-300">Cost *</label>
                    <button
                      type="button"
                      onClick={() => {
                        setFormCost('0');
                        setFormStatus('trial');
                      }}
                      className="text-[11px] font-medium text-emerald-400 hover:text-emerald-300 transition-colors"
                    >
                      Set 0 (Free Trial)
                    </button>
                  </div>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    required={formStatus !== 'trial'}
                    value={formCost}
                    onChange={e => setFormCost(e.target.value)}
                    placeholder="0 for free trial"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-white font-mono tabular-nums focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block font-medium text-slate-300">Currency</label>
                  <select
                    value={formCurrency}
                    onChange={e => setFormCurrency(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                  >
                    {Object.keys(CURRENCY_SYMBOLS).map(curr => (
                      <option key={curr} value={curr}>
                        {curr} ({CURRENCY_SYMBOLS[curr].trim()})
                      </option>
                    ))}
                    <option value="__CUSTOM__">Custom currency code...</option>
                  </select>
                  {formCurrency === '__CUSTOM__' && (
                    <input
                      type="text"
                      maxLength={5}
                      value={formCustomCurrency}
                      onChange={e => setFormCustomCurrency(e.target.value.toUpperCase())}
                      placeholder="e.g. TRY, CZK, COP"
                      className="mt-1.5 w-full px-3 py-1.5 bg-slate-950 border border-indigo-500/60 rounded-lg text-white font-mono uppercase focus:outline-none focus:border-indigo-400"
                    />
                  )}
                </div>

                <div className="space-y-1">
                  <label className="block font-medium text-slate-300">Billing Cycle</label>
                  <select
                    value={formCycle}
                    onChange={e => setFormCycle(e.target.value as SubscriptionCycle)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                  >
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                    <option value="quarterly">Quarterly</option>
                    <option value="yearly">Yearly</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="block font-medium text-slate-300">Next Billing Date *</label>
                  <DatePickerField
                    required
                    value={formNextDate}
                    onChange={setFormNextDate}
                    ariaLabel="Next billing date"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block font-medium text-slate-300">Status</label>
                  <select
                    value={formStatus}
                    onChange={e => setFormStatus(e.target.value as SubscriptionStatus)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                  >
                    <option value="active">Active</option>
                    <option value="trial">Trial</option>
                    <option value="paused">Paused</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block font-medium text-slate-300">Category</label>
                  <select
                    value={formCategory}
                    onChange={e => setFormCategory(e.target.value as SubscriptionCategory)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                  >
                    {(Object.keys(CATEGORY_LABELS) as SubscriptionCategory[]).map(cat => (
                      <option key={cat} value={cat}>
                        {CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block font-medium text-slate-300">Payment Method</label>
                  <input
                    type="text"
                    value={formPaymentMethod}
                    onChange={e => setFormPaymentMethod(e.target.value)}
                    placeholder="e.g. Visa •••• 4242, PayPal"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block font-medium text-slate-300">Alert Lead Time</label>
                  <select
                    value={formReminderDays}
                    onChange={e => setFormReminderDays(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                  >
                    <option value={0}>On renewal day</option>
                    <option value={1}>1 day before</option>
                    <option value={3}>3 days before</option>
                    <option value={5}>5 days before</option>
                    <option value={7}>7 days before</option>
                    <option value={14}>14 days before</option>
                    <option value={30}>30 days before</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="block font-medium text-slate-300">Billing Portal URL</label>
                <input
                  type="url"
                  value={formUrl}
                  onChange={e => setFormUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="space-y-3 pt-1">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <label className="inline-flex items-center gap-2 cursor-pointer text-slate-300">
                    <input
                      type="checkbox"
                      checked={formAutoRenew}
                      onChange={e => setFormAutoRenew(e.target.checked)}
                      className="rounded border-slate-700 bg-slate-950 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>Auto-renewal enabled</span>
                  </label>

                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-400 mr-1">Color:</span>
                    {COLOR_OPTIONS.map(color => (
                      <button
                        type="button"
                        key={color}
                        onClick={() => setFormColor(color)}
                        className={`w-4 h-4 rounded-full transition-transform ${
                          formColor === color ? 'ring-2 ring-white scale-110' : 'opacity-70 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: color }}
                        aria-label={`Select color ${color}`}
                      />
                    ))}
                  </div>
                </div>

                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer hover:border-amber-500/40 transition-colors">
                  <input
                    type="checkbox"
                    checked={formCancelBeforeRenewal}
                    onChange={e => setFormCancelBeforeRenewal(e.target.checked)}
                    className="mt-0.5 rounded border-slate-700 bg-slate-900 text-amber-500 focus:ring-amber-500"
                  />
                  <div className="space-y-0.5">
                    <span className="font-semibold text-amber-300 block">
                      Alert me 1 day prior to cancel (prevent auto-renew)
                    </span>
                    <span className="text-[11px] text-slate-400 block">
                      Triggers an urgent reminder on{' '}
                      <span className="font-mono text-slate-200">
                        {(() => {
                          const d = getCancelDeadlineDate(formNextDate);
                          return d ? format(d, 'MMM d, yyyy') : '1 day before billing';
                        })()}
                      </span>{' '}
                      so you can cancel before the next charge.
                    </span>
                  </div>
                </label>

                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <AlarmClock className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                      <span className="font-semibold text-rose-300">
                        Attention Notification Day
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setFormAttentionDate(formatLocalDateYmd(new Date()))}
                        className="px-2 py-0.5 text-[11px] font-medium text-rose-300 hover:text-white bg-rose-500/15 hover:bg-rose-500/30 border border-rose-500/30 rounded-md transition-colors"
                      >
                        Set Today
                      </button>
                      {formAttentionDate && (
                        <button
                          type="button"
                          onClick={() => {
                            setFormAttentionDate('');
                            setFormAttentionNote('');
                          }}
                          className="px-2 py-0.5 text-[11px] font-medium text-slate-400 hover:text-white bg-slate-900 border border-slate-800 rounded-md transition-colors"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <DatePickerField
                      value={formAttentionDate}
                      onChange={setFormAttentionDate}
                      allowClear
                      accent="rose"
                      placeholder="Select attention date..."
                      ariaLabel="Attention notification date"
                      className="w-full px-3 py-1.5 bg-slate-900 border border-slate-800 rounded-lg text-white font-mono text-xs hover:border-slate-700"
                    />
                    <input
                      type="text"
                      value={formAttentionNote}
                      onChange={e => setFormAttentionNote(e.target.value)}
                      placeholder="Reason (e.g. Decide to keep or cancel)"
                      className="w-full px-3 py-1.5 bg-slate-900 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-rose-500"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <label className="block font-medium text-slate-300">Notes</label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={e => setFormNotes(e.target.value)}
                  placeholder="Account email, seat count, cancellation instructions..."
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500 resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition-colors"
                >
                  {editingSub ? 'Save Changes' : 'Add Subscription'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Attention Notification Day Popover Modal */}
      {attentionModalSub && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs"
          onClick={() => setAttentionModalSub(null)}
        >
          <div
            className="bg-slate-900 border border-rose-500/40 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-rose-950/25">
              <div className="flex items-center gap-2 min-w-0">
                <AlarmClock className="w-4 h-4 text-rose-400 shrink-0 animate-attention-float" />
                <h3 className="text-sm font-bold text-white truncate">
                  Attention Day · {attentionModalSub.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAttentionModalSub(null)}
                className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveQuickAttention} className="p-5 space-y-4 text-xs">
              <p className="text-slate-400">
                Pick the exact day this subscription needs your attention. On that day, a red notification alarm icon will hover beside{' '}
                <span className="text-white font-semibold">{attentionModalSub.name}</span> and trigger a reminder alert.
              </p>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setQuickAttentionDate(formatLocalDateYmd(new Date()))}
                  className="px-2.5 py-1 text-[11px] font-medium bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40 rounded-lg transition-colors"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const d = new Date();
                    d.setDate(d.getDate() + 1);
                    setQuickAttentionDate(formatLocalDateYmd(d));
                  }}
                  className="px-2.5 py-1 text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition-colors"
                >
                  Tomorrow
                </button>
                {(() => {
                  const cancelDay = getCancelDeadlineDate(attentionModalSub.nextBillingDate);
                  if (!cancelDay) return null;
                  return (
                    <button
                      type="button"
                      onClick={() => setQuickAttentionDate(formatLocalDateYmd(cancelDay))}
                      className="px-2.5 py-1 text-[11px] font-medium bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/35 rounded-lg transition-colors"
                    >
                      1d Before Billing ({format(cancelDay, 'MMM d')})
                    </button>
                  );
                })()}
              </div>

              <div className="space-y-1">
                <label className="block font-medium text-slate-300">Attention Date</label>
                <DatePickerField
                  required
                  accent="rose"
                  value={quickAttentionDate}
                  onChange={setQuickAttentionDate}
                  ariaLabel="Quick attention date"
                />
              </div>

              <div className="space-y-1">
                <label className="block font-medium text-slate-300">Attention Note (optional)</label>
                <input
                  type="text"
                  value={quickAttentionNote}
                  onChange={e => setQuickAttentionNote(e.target.value)}
                  placeholder="e.g. Cancel before auto-renew or downgrade tier"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-rose-500"
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-800">
                {attentionModalSub.attentionDate ? (
                  <button
                    type="button"
                    onClick={() => handleClearAttention(attentionModalSub)}
                    className="px-3 py-2 text-xs font-medium text-rose-300 hover:text-white bg-rose-950/60 hover:bg-rose-900/70 border border-rose-800/70 rounded-lg transition-colors"
                  >
                    Clear Attention
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAttentionModalSub(null)}
                    className="px-3 py-2 text-xs font-medium text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded-lg transition-colors"
                  >
                    Save Attention Day
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
