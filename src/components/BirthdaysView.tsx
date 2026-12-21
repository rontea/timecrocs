import React, { useState, useEffect, useRef } from 'react';
import {
  Cake,
  Plus,
  Search,
  Bell,
  Calendar,
  Gift,
  Heart,
  Users,
  Briefcase,
  Star,
  Trash2,
  Edit2,
  Copy,
  Check,
  Volume2,
  Clock,
  Sparkles,
  PartyPopper,
  AlertCircle,
  ExternalLink,
  Phone,
  Mail,
  LayoutGrid,
  List
} from 'lucide-react';
import { BirthdayItem, BirthdayRelationship, SoundType, ContactItem } from '../types/index.js';
import { playSound } from '../utils/sound.js';
import { format } from 'date-fns';
import { DatePickerField } from './DateTimePickerFields.js';

interface BirthdaysViewProps {
  birthdays: BirthdayItem[];
  requestedEditBirthday?: { birthdayId: string; nonce: number } | null;
  onSaveBirthday: (birthday: BirthdayItem) => Promise<void>;
  onDeleteBirthday: (id: string) => Promise<boolean | void> | void;
  onMarkWished: (id: string, year: number) => Promise<void>;
  onNavigateToCalendarDate?: (date: Date) => void;
  soundEnabled: boolean;
  contacts?: ContactItem[];
  onNavigateToContact?: (contactId: string) => void;
}

export function getBirthdayDetails(b: BirthdayItem) {
  const now = new Date();
  const currentYear = now.getFullYear();

  const parts = b.birthDate.split('-');
  let month = 1;
  let day = 1;

  if (parts.length === 3) {
    month = parseInt(parts[1], 10);
    day = parseInt(parts[2], 10);
  } else if (parts.length === 2) {
    month = parseInt(parts[0], 10);
    day = parseInt(parts[1], 10);
  }

  // Next birthday date
  let nextBday = new Date(currentYear, month - 1, day);
  const todayStart = new Date(currentYear, now.getMonth(), now.getDate());

  // If birthday already passed this year, next is next year
  if (nextBday < todayStart) {
    nextBday = new Date(currentYear + 1, month - 1, day);
  }

  const diffMs = nextBday.getTime() - todayStart.getTime();
  const daysUntil = Math.round(diffMs / (1000 * 60 * 60 * 24));
  const isToday = daysUntil === 0;
  const isTomorrow = daysUntil === 1;

  // Turning age
  const turningAge = b.birthYear ? nextBday.getFullYear() - b.birthYear : null;

  return {
    month,
    day,
    nextBday,
    daysUntil,
    isToday,
    isTomorrow,
    turningAge,
    isWishedThisYear: b.wishedYear === currentYear
  };
}

const RELATIONSHIP_CONFIG: Record<
  BirthdayRelationship,
  { label: string; color: string; bg: string; border: string; icon: any }
> = {
  family: { label: 'Family', color: '#EC4899', bg: 'bg-pink-500/10', border: 'border-pink-500/30', icon: Heart },
  friend: { label: 'Friend', color: '#6366F1', bg: 'bg-indigo-500/10', border: 'border-indigo-500/30', icon: Users },
  colleague: { label: 'Colleague', color: '#F59E0B', bg: 'bg-amber-500/10', border: 'border-amber-500/30', icon: Briefcase },
  partner: { label: 'Partner', color: '#EF4444', bg: 'bg-rose-500/10', border: 'border-rose-500/30', icon: Heart },
  vip: { label: 'VIP', color: '#8B5CF6', bg: 'bg-purple-500/10', border: 'border-purple-500/30', icon: Star },
  other: { label: 'Other', color: '#94A3B8', bg: 'bg-slate-500/10', border: 'border-slate-500/30', icon: Cake }
};

const SOUND_OPTIONS: { id: SoundType; name: string }[] = [
  { id: 'celestial_harp', name: 'Celestial Harp (Festive)' },
  { id: 'marimba', name: 'Marimba' },
  { id: 'soft_bell', name: 'Soft Bell' },
  { id: 'chime', name: 'Gentle Chime' },
  { id: 'crystal_pulse', name: 'Crystal Pulse' },
  { id: 'retro_synth', name: 'Retro Synth' }
];

export const BirthdaysView: React.FC<BirthdaysViewProps> = ({
  birthdays,
  requestedEditBirthday,
  onSaveBirthday,
  onDeleteBirthday,
  onMarkWished,
  onNavigateToCalendarDate,
  soundEnabled,
  contacts = [],
  onNavigateToContact
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterRelationship, setFilterRelationship] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'upcoming' | 'alphabetical' | 'age'>('upcoming');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBirthday, setEditingBirthday] = useState<BirthdayItem | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>(() => {
    try {
      const saved = localStorage.getItem('chronos_birthdays_view_mode');
      return saved === 'list' ? 'list' : 'grid';
    } catch {
      return 'grid';
    }
  });

  const handleSetViewMode = (mode: 'grid' | 'list') => {
    setViewMode(mode);
    try {
      localStorage.setItem('chronos_birthdays_view_mode', mode);
    } catch {
      // ignore storage errors
    }
  };

  // Form State
  const [formName, setFormName] = useState('');
  const [formBirthDate, setFormBirthDate] = useState('1995-01-01');
  const [formBirthYear, setFormBirthYear] = useState<number | undefined>(1995);
  const [formHasYear, setFormHasYear] = useState(true);
  const [formRelationship, setFormRelationship] = useState<BirthdayRelationship>('friend');
  const [formNotes, setFormNotes] = useState('');
  const [formLeadDays, setFormLeadDays] = useState<number>(1);
  const [formSoundAlert, setFormSoundAlert] = useState(true);
  const [formSoundType, setFormSoundType] = useState<SoundType>('celestial_harp');

  const now = new Date();
  const currentYear = now.getFullYear();

  // Open modal for new
  const handleOpenNew = () => {
    setEditingBirthday(null);
    setFormName('');
    setFormBirthDate(format(now, 'yyyy-MM-dd'));
    setFormBirthYear(now.getFullYear() - 25);
    setFormHasYear(true);
    setFormRelationship('friend');
    setFormNotes('');
    setFormLeadDays(1);
    setFormSoundAlert(true);
    setFormSoundType('celestial_harp');
    setIsModalOpen(true);
  };

  // Open modal for edit
  const handleOpenEdit = (b: BirthdayItem) => {
    setEditingBirthday(b);
    setFormName(b.name);
    setFormBirthDate(b.birthDate.length === 5 ? `2000-${b.birthDate}` : b.birthDate);
    setFormBirthYear(b.birthYear);
    setFormHasYear(Boolean(b.birthYear));
    setFormRelationship(b.relationship);
    setFormNotes(b.notes || '');
    setFormLeadDays(b.leadDays);
    setFormSoundAlert(b.soundAlert);
    setFormSoundType(b.soundType);
    setIsModalOpen(true);
  };

  const lastHandledEditNonceRef = useRef<number | null>(null);
  useEffect(() => {
    if (!requestedEditBirthday?.birthdayId) return;
    if (lastHandledEditNonceRef.current === requestedEditBirthday.nonce) return;
    const target = birthdays.find(b => b.id === requestedEditBirthday.birthdayId);
    if (!target) return;
    lastHandledEditNonceRef.current = requestedEditBirthday.nonce;
    handleOpenEdit(target);
  }, [requestedEditBirthday, birthdays]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;

    let finalBirthDate = formBirthDate;
    if (!formHasYear) {
      // Store as MM-DD
      const parts = formBirthDate.split('-');
      if (parts.length === 3) {
        finalBirthDate = `${parts[1]}-${parts[2]}`;
      }
    }

    const item: BirthdayItem = {
      id: editingBirthday?.id || `bday-${Date.now()}`,
      name: formName.trim(),
      birthDate: finalBirthDate,
      birthYear: formHasYear ? formBirthYear : undefined,
      relationship: formRelationship,
      notes: formNotes.trim(),
      leadDays: formLeadDays,
      soundAlert: formSoundAlert,
      soundType: formSoundType,
      wishedYear: editingBirthday?.wishedYear,
      calendarEventId: editingBirthday?.calendarEventId,
      createdAt: editingBirthday?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    await onSaveBirthday(item);
    setIsModalOpen(false);
  };

  // Copy birthday message template
  const handleCopyGreeting = (b: BirthdayItem) => {
    const details = getBirthdayDetails(b);
    const greeting = details.turningAge
      ? `Happy ${details.turningAge}th Birthday, ${b.name}! 🎉🎂 Wishing you an amazing year ahead filled with joy, success, and good health! 🎈✨`
      : `Happy Birthday, ${b.name}! 🎉🎂 Wishing you a wonderful celebration and a fantastic year ahead! 🎈✨`;

    navigator.clipboard.writeText(greeting);
    setCopiedId(b.id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  // Filter & Sort
  const processedBirthdays = birthdays
    .map(b => ({
      ...b,
      details: getBirthdayDetails(b)
    }))
    .filter(item => {
      if (searchQuery && !item.name.toLowerCase().includes(searchQuery.toLowerCase())) {
        return false;
      }
      if (filterRelationship !== 'all' && item.relationship !== filterRelationship) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'upcoming') {
        return a.details.daysUntil - b.details.daysUntil;
      }
      if (sortBy === 'alphabetical') {
        return a.name.localeCompare(b.name);
      }
      if (sortBy === 'age') {
        const ageA = a.details.turningAge || 0;
        const ageB = b.details.turningAge || 0;
        return ageB - ageA;
      }
      return 0;
    });

  // Calculate stats
  const todayBirthdays = birthdays.filter(b => getBirthdayDetails(b).isToday);
  const thisMonthBirthdays = birthdays.filter(b => {
    const d = getBirthdayDetails(b);
    return d.month === now.getMonth() + 1;
  });

  return (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100 overflow-y-auto">
      {/* Header Bar */}
      <div className="px-4 sm:px-6 py-4 border-b border-slate-800 bg-slate-900/60 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-pink-500/20 text-pink-400 border border-pink-500/30 flex items-center justify-center shadow-xs">
              <Cake className="w-4 h-4" />
            </div>
            <h1 className="text-lg font-bold text-white tracking-tight">
              Birthday Reminders
            </h1>
            <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-pink-500/20 text-pink-300 border border-pink-500/30">
              {birthdays.length} Tracked
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Never forget a special day. Synced to your Grid Calendar with custom sound chimes.
          </p>
        </div>

        <button
          onClick={handleOpenNew}
          className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-pink-600 hover:bg-pink-500 text-white text-xs font-semibold shadow-md shadow-pink-600/25 transition-all cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add Birthday</span>
        </button>
      </div>

      <div className="p-4 sm:p-6 w-full px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Today's Celebratory Banner (if someone has a birthday today) */}
        {todayBirthdays.length > 0 && (
          <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-pink-950/80 via-purple-950/70 to-slate-900 border border-pink-500/50 shadow-xl shadow-pink-950/40 relative overflow-hidden flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 z-10">
              <div className="w-12 h-12 rounded-2xl bg-pink-500 text-white flex items-center justify-center shrink-0 shadow-lg shadow-pink-500/40 animate-pulse">
                <PartyPopper className="w-6 h-6" />
              </div>
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-pink-400">
                    Celebration Alert! 🎉
                  </span>
                </div>
                <h2 className="text-base sm:text-lg font-bold text-white">
                  Today is{' '}
                  <span className="text-pink-300 underline decoration-pink-500 underline-offset-4">
                    {todayBirthdays.map(b => b.name).join(' and ')}
                  </span>
                  's Birthday!
                </h2>
                <p className="text-xs text-slate-300">
                  {todayBirthdays.map(b => {
                    const details = getBirthdayDetails(b);
                    return details.turningAge ? `${b.name} turns ${details.turningAge} today` : b.name;
                  }).join(', ')}. Don't forget to send warm wishes!
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 z-10 w-full sm:w-auto">
              {todayBirthdays.map(b => {
                const details = getBirthdayDetails(b);
                return (
                  <div key={b.id} className="flex items-center gap-2">
                    <button
                      onClick={() => handleCopyGreeting(b)}
                      className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-pink-600 hover:bg-pink-500 text-white text-xs font-medium shadow-sm transition-colors"
                    >
                      {copiedId === b.id ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Wishes</span>
                        </>
                      )}
                    </button>

                    {!details.isWishedThisYear && (
                      <button
                        onClick={() => onMarkWished(b.id, currentYear)}
                        className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 transition-colors"
                      >
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Mark Wished</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Stats Summary Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800 flex items-center justify-between">
            <div className="space-y-0.5">
              <span className="text-[11px] font-mono uppercase text-slate-400">Today's Birthdays</span>
              <p className="text-xl font-bold font-mono text-pink-400 tabular-nums">
                {todayBirthdays.length}
              </p>
            </div>
            <div className="w-9 h-9 rounded-lg bg-pink-500/10 text-pink-400 flex items-center justify-center">
              <Cake className="w-4 h-4" />
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800 flex items-center justify-between">
            <div className="space-y-0.5">
              <span className="text-[11px] font-mono uppercase text-slate-400">This Month ({format(now, 'MMMM')})</span>
              <p className="text-xl font-bold font-mono text-indigo-400 tabular-nums">
                {thisMonthBirthdays.length}
              </p>
            </div>
            <div className="w-9 h-9 rounded-lg bg-indigo-500/10 text-indigo-400 flex items-center justify-center">
              <Calendar className="w-4 h-4" />
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800 flex items-center justify-between">
            <div className="space-y-0.5">
              <span className="text-[11px] font-mono uppercase text-slate-400">Total Tracked</span>
              <p className="text-xl font-bold font-mono text-emerald-400 tabular-nums">
                {birthdays.length}
              </p>
            </div>
            <div className="w-9 h-9 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
          </div>
        </div>

        {/* Search & Filter Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-slate-900/40 border border-slate-800">
          <div className="flex items-center gap-2 flex-1 min-w-[220px]">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search birthdays by name..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full bg-slate-900 border border-slate-800 focus:border-pink-500 rounded-lg pl-9 pr-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 outline-none transition-colors"
              />
            </div>

            {/* Relationship Filter */}
            <select
              value={filterRelationship}
              onChange={e => setFilterRelationship(e.target.value)}
              className="bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-300 outline-none focus:border-pink-500 cursor-pointer"
            >
              <option value="all">All Relationships</option>
              <option value="family">Family</option>
              <option value="friend">Friends</option>
              <option value="colleague">Colleagues</option>
              <option value="partner">Partner</option>
              <option value="vip">VIP</option>
              <option value="other">Other</option>
            </select>
          </div>

          {/* Sort Selector & View Mode Toggle */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-slate-900 rounded-lg p-1 border border-slate-800 text-xs text-slate-400">
              <span className="px-2 text-[10px] uppercase font-mono text-slate-500">Sort:</span>
              <button
                onClick={() => setSortBy('upcoming')}
                className={`px-2 py-0.5 rounded whitespace-nowrap shrink-0 ${sortBy === 'upcoming' ? 'bg-pink-600 text-white font-medium' : 'hover:text-white'}`}
              >
                Upcoming
              </button>
              <button
                onClick={() => setSortBy('alphabetical')}
                className={`px-2 py-0.5 rounded whitespace-nowrap shrink-0 ${sortBy === 'alphabetical' ? 'bg-pink-600 text-white font-medium' : 'hover:text-white'}`}
              >
                A-Z
              </button>
              <button
                onClick={() => setSortBy('age')}
                className={`px-2 py-0.5 rounded whitespace-nowrap shrink-0 ${sortBy === 'age' ? 'bg-pink-600 text-white font-medium' : 'hover:text-white'}`}
              >
                Age
              </button>
            </div>

            <div
              className="flex items-center gap-0.5 bg-slate-900 p-1 rounded-lg border border-slate-800 shrink-0"
              role="group"
              aria-label="Birthdays layout view"
            >
              <button
                type="button"
                onClick={() => handleSetViewMode('grid')}
                title="Grid view"
                className={`px-2.5 py-0.5 rounded text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all ${
                  viewMode === 'grid'
                    ? 'bg-pink-600 text-white font-semibold shadow-xs'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Grid</span>
              </button>
              <button
                type="button"
                onClick={() => handleSetViewMode('list')}
                title="List view"
                className={`px-2.5 py-0.5 rounded text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all ${
                  viewMode === 'list'
                    ? 'bg-pink-600 text-white font-semibold shadow-xs'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>List</span>
              </button>
            </div>
          </div>
        </div>

        {/* Birthdays Grid / List */}
        {processedBirthdays.length === 0 ? (
          <div className="p-12 text-center border border-dashed border-slate-800 rounded-2xl space-y-3">
            <div className="w-12 h-12 rounded-full bg-slate-900 flex items-center justify-center mx-auto text-slate-500">
              <Cake className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-semibold text-slate-300">No birthdays found</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              {searchQuery || filterRelationship !== 'all'
                ? 'Try adjusting your search query or relationship filter.'
                : 'Add friends, colleagues, or loved ones to receive timely alerts.'}
            </p>
            <button
              onClick={handleOpenNew}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-pink-600 hover:bg-pink-500 text-white text-xs font-semibold transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add First Birthday</span>
            </button>
          </div>
        ) : viewMode === 'list' ? (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/50 divide-y divide-slate-800/80 overflow-hidden">
            {processedBirthdays.map(item => {
              const rel = RELATIONSHIP_CONFIG[item.relationship] || RELATIONSHIP_CONFIG.other;
              const RelIcon = rel.icon;
              const { isToday, isTomorrow, daysUntil, turningAge, nextBday, isWishedThisYear } = item.details;
              const linked = contacts.find(
                c => c.id === item.contactId || c.name.toLowerCase() === item.name.toLowerCase()
              );

              return (
                <div
                  key={item.id}
                  className={`group px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 transition-colors ${
                    isToday ? 'bg-pink-950/25 hover:bg-pink-950/35' : 'hover:bg-slate-900/90'
                  }`}
                >
                  {/* Left: Avatar, Name, Relationship & Gift Notes */}
                  <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                    <div
                      className="w-9 h-9 rounded-xl flex items-center justify-center text-white font-bold text-xs shadow-xs shrink-0"
                      style={{ backgroundColor: rel.color }}
                    >
                      {item.name.charAt(0).toUpperCase()}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-bold text-white group-hover:text-pink-300 transition-colors truncate">
                          {item.name}
                        </h3>
                        {turningAge && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded font-mono font-bold bg-slate-800 text-slate-300 border border-slate-700 tabular-nums">
                            {turningAge} yo
                          </span>
                        )}
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded font-medium ${rel.bg} ${rel.border} border`}
                          style={{ color: rel.color }}
                        >
                          <RelIcon className="w-2.5 h-2.5" />
                          <span>{rel.label}</span>
                        </span>
                      </div>

                      {item.notes && (
                        <p className="text-[11px] text-slate-400 truncate mt-0.5 flex items-center gap-1.5 max-w-xl">
                          <Gift className="w-3 h-3 text-pink-400 shrink-0" />
                          <span className="truncate">{item.notes}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Right: Date/Countdown, Alert, Linked Contact & Actions */}
                  <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3 pl-12 lg:pl-0 shrink-0">
                    {/* Date & Countdown */}
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-xs text-slate-300 tabular-nums whitespace-nowrap">
                        {format(nextBday, 'MMM d')}
                      </span>

                      {isToday ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-pink-500 text-white shadow-xs">
                          <Sparkles className="w-3 h-3" />
                          <span>Today!</span>
                        </span>
                      ) : isTomorrow ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                          Tomorrow!
                        </span>
                      ) : (
                        <span className="text-[11px] font-mono text-slate-400 tabular-nums whitespace-nowrap min-w-[64px] text-right">
                          in <strong className="text-slate-200">{daysUntil}</strong>d
                        </span>
                      )}
                    </div>

                    {/* Alert & Chime */}
                    <div className="hidden sm:flex items-center gap-2 text-[10px] text-slate-400 font-mono border-l border-slate-800 pl-3">
                      <span className="flex items-center gap-1 whitespace-nowrap">
                        <Bell className="w-3 h-3 text-indigo-400" />
                        <span>
                          {item.leadDays === 0 ? 'On day' : `${item.leadDays}d prior`}
                        </span>
                      </span>
                      {item.soundAlert && (
                        <button
                          type="button"
                          onClick={() => playSound(item.soundType)}
                          title="Click to preview chime sound"
                          className="p-1 rounded hover:bg-slate-800 text-pink-400 hover:text-pink-300 transition-colors"
                        >
                          <Volume2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>

                    {/* Linked contact quick call/email */}
                    {linked && (linked.phone || linked.email) && (
                      <div className="flex items-center gap-1 border-l border-slate-800 pl-2">
                        {linked.phone && (
                          <a
                            href={`tel:${linked.phone}`}
                            title={`Call ${linked.name}`}
                            className="p-1.5 rounded-lg text-cyan-400 hover:text-cyan-300 hover:bg-cyan-950/60"
                          >
                            <Phone className="w-3.5 h-3.5" />
                          </a>
                        )}
                        {linked.email && (
                          <a
                            href={`mailto:${linked.email}`}
                            title={`Email ${linked.name}`}
                            className="p-1.5 rounded-lg text-cyan-400 hover:text-cyan-300 hover:bg-cyan-950/60"
                          >
                            <Mail className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    )}

                    {/* Row Actions */}
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleCopyGreeting(item)}
                        title="Copy birthday wish template"
                        className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0"
                      >
                        {copiedId === item.id ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-400" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3 text-slate-400" />
                            <span>Wishes</span>
                          </>
                        )}
                      </button>

                      {isToday && (
                        <button
                          onClick={() => onMarkWished(item.id, currentYear)}
                          className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                            isWishedThisYear
                              ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-800/60'
                              : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                          }`}
                        >
                          <Check className="w-3 h-3 text-emerald-400" />
                          <span>{isWishedThisYear ? 'Wished' : 'Mark Wished'}</span>
                        </button>
                      )}

                      {onNavigateToCalendarDate && (
                        <button
                          onClick={() => onNavigateToCalendarDate(nextBday)}
                          title="View on calendar"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                        >
                          <Calendar className="w-3.5 h-3.5" />
                        </button>
                      )}

                      <button
                        onClick={() => handleOpenEdit(item)}
                        className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
                        title="Edit Birthday"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => onDeleteBirthday(item.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-400 rounded-lg hover:bg-slate-800 transition-colors"
                        title="Delete Birthday"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {processedBirthdays.map(item => {
              const rel = RELATIONSHIP_CONFIG[item.relationship] || RELATIONSHIP_CONFIG.other;
              const RelIcon = rel.icon;
              const { isToday, isTomorrow, daysUntil, turningAge, nextBday, isWishedThisYear } = item.details;

              return (
                <div
                  key={item.id}
                  className={`p-4 rounded-xl border transition-all flex flex-col justify-between gap-3 relative group ${
                    isToday
                      ? 'bg-pink-950/30 border-pink-500 shadow-md shadow-pink-500/10'
                      : 'bg-slate-900/70 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  {/* Top Header of Card */}
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div
                          className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold text-sm shadow-xs shrink-0"
                          style={{ backgroundColor: rel.color }}
                        >
                          {item.name.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <h3 className="text-sm font-bold text-white group-hover:text-pink-300 transition-colors">
                              {item.name}
                            </h3>
                            {turningAge && (
                              <span className="text-[10px] px-1.5 py-0.2 rounded font-mono font-bold bg-slate-800 text-slate-300 border border-slate-700">
                                {turningAge} yo
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 text-xs text-slate-400 mt-0.5">
                            <span
                              className={`inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded font-medium ${rel.bg} ${rel.border} border`}
                              style={{ color: rel.color }}
                            >
                              <RelIcon className="w-2.5 h-2.5" />
                              <span>{rel.label}</span>
                            </span>
                            <span className="font-mono text-[11px] text-slate-400">
                              {format(nextBday, 'MMM d')}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Days until badge */}
                      <div className="shrink-0 text-right">
                        {isToday ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-pink-500 text-white shadow-xs animate-bounce">
                            <Sparkles className="w-3 h-3" />
                            <span>Today!</span>
                          </span>
                        ) : isTomorrow ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                            Tomorrow!
                          </span>
                        ) : (
                          <span className="text-[11px] font-mono text-slate-400">
                            in <strong className="text-slate-200">{daysUntil}</strong> days
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Notes / Gift ideas */}
                    {item.notes && (
                      <div className="p-2 rounded-lg bg-slate-950/60 border border-slate-800/80 text-xs text-slate-300 flex items-start gap-2">
                        <Gift className="w-3.5 h-3.5 text-pink-400 shrink-0 mt-0.5" />
                        <span className="line-clamp-2 leading-relaxed text-[11px]">{item.notes}</span>
                      </div>
                    )}

                    {/* Linked Contact Strip */}
                    {(() => {
                      const linked = contacts.find(c => c.id === item.contactId || c.name.toLowerCase() === item.name.toLowerCase());
                      if (!linked) return null;
                      return (
                        <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-cyan-950/30 border border-cyan-800/40 text-xs">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Users className="w-3 h-3 text-cyan-400 shrink-0" />
                            <span className="text-[11px] text-cyan-200 truncate font-medium">
                              {linked.role || linked.company || linked.category}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {linked.phone && (
                              <a
                                href={`tel:${linked.phone}`}
                                title={`Call ${linked.name}`}
                                className="p-1 rounded text-cyan-400 hover:text-cyan-300 hover:bg-cyan-900/40"
                              >
                                <Phone className="w-3 h-3" />
                              </a>
                            )}
                            {linked.email && (
                              <a
                                href={`mailto:${linked.email}`}
                                title={`Email ${linked.name}`}
                                className="p-1 rounded text-cyan-400 hover:text-cyan-300 hover:bg-cyan-900/40"
                              >
                                <Mail className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    })()}

                    {/* Reminders & Sound info */}
                    <div className="flex items-center gap-3 text-[10px] text-slate-400 font-mono flex-wrap pt-1">
                      <span className="flex items-center gap-1">
                        <Bell className="w-3 h-3 text-indigo-400" />
                        <span>
                          {item.leadDays === 0
                            ? 'Alert: on the day'
                            : `Alert: ${item.leadDays} day${item.leadDays > 1 ? 's' : ''} prior`}
                        </span>
                      </span>

                      {item.soundAlert && (
                        <button
                          type="button"
                          onClick={() => playSound(item.soundType)}
                          title="Click to preview chime sound"
                          className="flex items-center gap-1 text-slate-400 hover:text-pink-400 transition-colors"
                        >
                          <Volume2 className="w-3 h-3 text-pink-400" />
                          <span>{SOUND_OPTIONS.find(s => s.id === item.soundType)?.name.split(' ')[0]}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Card Actions Footer */}
                  <div className="pt-2.5 border-t border-slate-800 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => handleCopyGreeting(item)}
                        title="Copy birthday wish template"
                        className="flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition-colors"
                      >
                        {copiedId === item.id ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-400" />
                            <span className="text-[11px]">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3 text-slate-400" />
                            <span className="text-[11px]">Wishes</span>
                          </>
                        )}
                      </button>

                      {isToday && (
                        <button
                          onClick={() => onMarkWished(item.id, currentYear)}
                          className={`flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                            isWishedThisYear
                              ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-800/60'
                              : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                          }`}
                        >
                          <Check className="w-3 h-3 text-emerald-400" />
                          <span>{isWishedThisYear ? 'Wished' : 'Mark Wished'}</span>
                        </button>
                      )}

                      {onNavigateToCalendarDate && (
                        <button
                          onClick={() => onNavigateToCalendarDate(nextBday)}
                          title="View on calendar"
                          className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                        >
                          <Calendar className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleOpenEdit(item)}
                        className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-800 transition-colors"
                        title="Edit Birthday"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => onDeleteBirthday(item.id)}
                        className="p-1 text-slate-400 hover:text-rose-400 rounded hover:bg-slate-800 transition-colors"
                        title="Delete Birthday"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add / Edit Birthday Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full shadow-2xl p-5 space-y-4 animate-scale-up">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-pink-500/20 text-pink-400 flex items-center justify-center">
                  <Cake className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-bold text-white">
                  {editingBirthday ? 'Edit Birthday Reminder' : 'Add Birthday Reminder'}
                </h3>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-white text-xs px-2 py-1 rounded hover:bg-slate-800"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3.5 text-xs">
              {/* Person Name */}
              <div>
                <label className="block text-slate-300 font-semibold mb-1">Person's Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Sophia Martinez, Mom, Alex"
                  value={formName}
                  onChange={e => setFormName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 focus:border-pink-500 rounded-lg px-3 py-2 text-slate-100 outline-none"
                />
              </div>

              {/* Birth Date & Year */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Birth Date *</label>
                  <DatePickerField
                    required
                    accent="pink"
                    value={formBirthDate}
                    onChange={setFormBirthDate}
                    ariaLabel="Birth date"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1 flex items-center justify-between">
                    <span>Include Birth Year</span>
                    <input
                      type="checkbox"
                      checked={formHasYear}
                      onChange={e => setFormHasYear(e.target.checked)}
                      className="accent-pink-500 cursor-pointer"
                    />
                  </label>
                  <input
                    type="number"
                    disabled={!formHasYear}
                    min="1920"
                    max={currentYear}
                    placeholder="e.g. 1995"
                    value={formBirthYear || ''}
                    onChange={e => setFormBirthYear(parseInt(e.target.value, 10) || undefined)}
                    className="w-full bg-slate-950 border border-slate-800 focus:border-pink-500 rounded-lg px-3 py-2 text-slate-100 outline-none disabled:opacity-40"
                  />
                </div>
              </div>

              {/* Relationship */}
              <div>
                <label className="block text-slate-300 font-semibold mb-1">Relationship</label>
                <select
                  value={formRelationship}
                  onChange={e => setFormRelationship(e.target.value as BirthdayRelationship)}
                  className="w-full bg-slate-950 border border-slate-800 focus:border-pink-500 rounded-lg px-3 py-2 text-slate-100 outline-none cursor-pointer"
                >
                  <option value="friend">Friend</option>
                  <option value="family">Family</option>
                  <option value="colleague">Colleague</option>
                  <option value="partner">Partner</option>
                  <option value="vip">VIP</option>
                  <option value="other">Other</option>
                </select>
              </div>

              {/* Reminder Lead Days */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Alert Notification</label>
                  <select
                    value={formLeadDays}
                    onChange={e => setFormLeadDays(parseInt(e.target.value, 10))}
                    className="w-full bg-slate-950 border border-slate-800 focus:border-pink-500 rounded-lg px-3 py-2 text-slate-100 outline-none cursor-pointer"
                  >
                    <option value={0}>On the day (0 days before)</option>
                    <option value={1}>1 day before</option>
                    <option value={3}>3 days before</option>
                    <option value={7}>1 week before (7 days)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1 flex items-center justify-between">
                    <span>Sound Chime</span>
                    <button
                      type="button"
                      onClick={() => playSound(formSoundType)}
                      className="text-[10px] text-pink-400 hover:underline flex items-center gap-1"
                    >
                      <Volume2 className="w-2.5 h-2.5" />
                      <span>Test</span>
                    </button>
                  </label>
                  <select
                    value={formSoundType}
                    onChange={e => setFormSoundType(e.target.value as SoundType)}
                    className="w-full bg-slate-950 border border-slate-800 focus:border-pink-500 rounded-lg px-3 py-2 text-slate-100 outline-none cursor-pointer"
                  >
                    {SOUND_OPTIONS.map(s => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Gift Ideas & Notes */}
              <div>
                <label className="block text-slate-300 font-semibold mb-1">Gift Ideas & Personal Notes</label>
                <textarea
                  rows={2}
                  placeholder="e.g. Loves sci-fi books, matcha latte, favorite size: Medium"
                  value={formNotes}
                  onChange={e => setFormNotes(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 focus:border-pink-500 rounded-lg px-3 py-2 text-slate-100 outline-none resize-none"
                />
              </div>

              {/* Modal Actions */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-pink-600 hover:bg-pink-500 text-white font-semibold shadow-md shadow-pink-600/20 transition-colors"
                >
                  {editingBirthday ? 'Update Birthday' : 'Save Birthday'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
