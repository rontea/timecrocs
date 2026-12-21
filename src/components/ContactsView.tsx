import React, { useState, useMemo } from 'react';
import {
  Users,
  Search,
  Plus,
  Star,
  Mail,
  Phone,
  Building,
  Briefcase,
  MapPin,
  Calendar,
  Cake,
  StickyNote,
  Tag,
  Edit2,
  Trash2,
  ExternalLink,
  Filter,
  ArrowUpDown,
  Check,
  X,
  UserPlus,
  Sparkles,
  Clock,
  MoreVertical,
  CalendarPlus,
  FilePlus,
  ChevronRight,
  LayoutGrid,
  List
} from 'lucide-react';
import { ContactItem, ContactCategory, CalendarEvent, NoteItem, BirthdayItem } from '../types/index.js';
import { format, differenceInDays } from 'date-fns';

interface ContactsViewProps {
  contacts: ContactItem[];
  events: CalendarEvent[];
  notes: NoteItem[];
  birthdays: BirthdayItem[];
  onSaveContact: (contact: ContactItem) => Promise<void>;
  onDeleteContact: (id: string) => Promise<boolean | void> | void;
  onToggleFavorite: (id: string) => Promise<void>;
  onOpenNewEventWithContact?: (contact: ContactItem) => void;
  onOpenNewNoteWithContact?: (contact: ContactItem) => void;
  onNavigateToBirthday?: (birthdayId?: string) => void;
}

const CATEGORIES: { id: ContactCategory | 'all' | 'starred'; label: string; icon?: string }[] = [
  { id: 'all', label: 'All Contacts' },
  { id: 'starred', label: 'Starred ★' },
  { id: 'client', label: 'Clients' },
  { id: 'colleague', label: 'Colleagues' },
  { id: 'friend', label: 'Friends' },
  { id: 'family', label: 'Family' },
  { id: 'vip', label: 'VIP' },
  { id: 'vendor', label: 'Vendors' },
  { id: 'partner', label: 'Partners' },
];

const CATEGORY_STYLES: Record<ContactCategory, { bg: string; text: string; border: string }> = {
  client: { bg: 'bg-emerald-950/60', text: 'text-emerald-400', border: 'border-emerald-800/60' },
  colleague: { bg: 'bg-blue-950/60', text: 'text-blue-400', border: 'border-blue-800/60' },
  friend: { bg: 'bg-pink-950/60', text: 'text-pink-400', border: 'border-pink-800/60' },
  family: { bg: 'bg-amber-950/60', text: 'text-amber-400', border: 'border-amber-800/60' },
  vip: { bg: 'bg-purple-950/60', text: 'text-purple-400', border: 'border-purple-800/60' },
  vendor: { bg: 'bg-cyan-950/60', text: 'text-cyan-400', border: 'border-cyan-800/60' },
  partner: { bg: 'bg-indigo-950/60', text: 'text-indigo-400', border: 'border-indigo-800/60' },
  other: { bg: 'bg-slate-900', text: 'text-slate-400', border: 'border-slate-800' }
};

const AVATAR_PALETTE = [
  '#3B82F6', // Blue
  '#10B981', // Emerald
  '#EC4899', // Pink
  '#F59E0B', // Amber
  '#8B5CF6', // Purple
  '#06B6D4', // Cyan
  '#EF4444', // Red
  '#6366F1', // Indigo
];

export const ContactsView: React.FC<ContactsViewProps> = ({
  contacts,
  events,
  notes,
  birthdays,
  onSaveContact,
  onDeleteContact,
  onToggleFavorite,
  onOpenNewEventWithContact,
  onOpenNewNoteWithContact,
  onNavigateToBirthday
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [activeCategory, setActiveCategory] = useState<ContactCategory | 'all' | 'starred'>('all');
  const [sortBy, setSortBy] = useState<'name' | 'company' | 'category' | 'recent'>('name');
  
  // Selection & Details Modal
  const [selectedContact, setSelectedContact] = useState<ContactItem | null>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>(() => {
    try {
      const saved = localStorage.getItem('chronos_contacts_view_mode');
      return saved === 'list' ? 'list' : 'grid';
    } catch {
      return 'grid';
    }
  });

  const handleSetViewMode = (mode: 'grid' | 'list') => {
    setViewMode(mode);
    try {
      localStorage.setItem('chronos_contacts_view_mode', mode);
    } catch {
      // ignore storage errors
    }
  };

  // Form Modal (Add / Edit)
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<Partial<ContactItem> | null>(null);
  const [tagInput, setTagInput] = useState('');
  const [syncBirthdayToggle, setSyncBirthdayToggle] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  // Filter & Sort Logic
  const filteredContacts = useMemo(() => {
    return contacts.filter(contact => {
      // Category filter
      if (activeCategory === 'starred') {
        if (!contact.favorite) return false;
      } else if (activeCategory !== 'all') {
        if (contact.category !== activeCategory) return false;
      }

      // Search filter
      if (searchTerm.trim()) {
        const query = searchTerm.toLowerCase();
        const matchesName = contact.name.toLowerCase().includes(query);
        const matchesEmail = contact.email?.toLowerCase().includes(query);
        const matchesPhone = contact.phone?.toLowerCase().includes(query);
        const matchesCompany = contact.company?.toLowerCase().includes(query);
        const matchesRole = contact.role?.toLowerCase().includes(query);
        const matchesTags = contact.tags?.some(t => t.toLowerCase().includes(query));
        return Boolean(matchesName || matchesEmail || matchesPhone || matchesCompany || matchesRole || matchesTags);
      }

      return true;
    }).sort((a, b) => {
      // Always prioritize favorites if sorting by name
      if (sortBy === 'name') {
        if (a.favorite && !b.favorite) return -1;
        if (!a.favorite && b.favorite) return 1;
        return a.name.localeCompare(b.name);
      }
      if (sortBy === 'company') {
        return (a.company || '').localeCompare(b.company || '');
      }
      if (sortBy === 'category') {
        return a.category.localeCompare(b.category);
      }
      if (sortBy === 'recent') {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      return 0;
    });
  }, [contacts, activeCategory, searchTerm, sortBy]);

  // Statistics
  const stats = useMemo(() => {
    const total = contacts.length;
    const starred = contacts.filter(c => c.favorite).length;
    const clients = contacts.filter(c => c.category === 'client').length;
    const withBirthday = contacts.filter(c => c.birthday).length;
    return { total, starred, clients, withBirthday };
  }, [contacts]);

  // Handle open add modal
  const handleOpenAdd = () => {
    const randomColor = AVATAR_PALETTE[Math.floor(Math.random() * AVATAR_PALETTE.length)];
    setEditingContact({
      name: '',
      email: '',
      phone: '',
      company: '',
      role: '',
      category: 'colleague',
      birthday: '',
      birthYear: undefined,
      address: '',
      notes: '',
      avatarColor: randomColor,
      tags: [],
      favorite: false
    });
    setTagInput('');
    setSyncBirthdayToggle(true);
    setIsFormOpen(true);
  };

  // Handle open edit modal
  const handleOpenEdit = (contact: ContactItem) => {
    setEditingContact({ ...contact });
    setTagInput('');
    setSyncBirthdayToggle(true);
    setIsFormOpen(true);
  };

  // Save Contact Submit
  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingContact || !editingContact.name?.trim()) return;

    try {
      setIsSaving(true);
      const contactToSave: ContactItem = {
        id: editingContact.id || `cont-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        name: editingContact.name.trim(),
        email: editingContact.email?.trim() || undefined,
        phone: editingContact.phone?.trim() || undefined,
        company: editingContact.company?.trim() || undefined,
        role: editingContact.role?.trim() || undefined,
        category: editingContact.category || 'other',
        birthday: editingContact.birthday || undefined,
        birthYear: editingContact.birthYear ? Number(editingContact.birthYear) : undefined,
        address: editingContact.address?.trim() || undefined,
        notes: editingContact.notes?.trim() || undefined,
        avatarColor: editingContact.avatarColor || '#3B82F6',
        tags: editingContact.tags || [],
        favorite: Boolean(editingContact.favorite),
        createdAt: editingContact.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      await onSaveContact(contactToSave);
      setIsFormOpen(false);
      setEditingContact(null);

      // If this contact was open in drawer, update view
      if (selectedContact?.id === contactToSave.id) {
        setSelectedContact(contactToSave);
      }
    } finally {
      setIsSaving(false);
    }
  };

  // Tag management in modal
  const handleAddTag = () => {
    if (!tagInput.trim() || !editingContact) return;
    const currentTags = editingContact.tags || [];
    if (!currentTags.includes(tagInput.trim())) {
      setEditingContact({
        ...editingContact,
        tags: [...currentTags, tagInput.trim()]
      });
    }
    setTagInput('');
  };

  const handleRemoveTag = (tagToRemove: string) => {
    if (!editingContact) return;
    setEditingContact({
      ...editingContact,
      tags: (editingContact.tags || []).filter(t => t !== tagToRemove)
    });
  };

  // Helper: Get Initials
  const getInitials = (name: string) => {
    const parts = name.trim().split(' ');
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    }
    return (name[0] || 'C').toUpperCase();
  };

  // Relations calculation for any contact
  const getContactRelationsSummary = (contactId: string) => {
    const linkedEvents = events.filter(e => e.contactIds?.includes(contactId));
    const linkedNotes = notes.filter(n => n.contactIds?.includes(contactId));
    const linkedBday = birthdays.find(b => b.contactId === contactId);
    return {
      eventsCount: linkedEvents.length,
      notesCount: linkedNotes.length,
      birthday: linkedBday
    };
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-slate-950 overflow-hidden">
      {/* Top Header */}
      <div className="p-4 sm:p-5 border-b border-slate-800/80 bg-slate-950 shrink-0">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-cyan-600/20 text-cyan-400 border border-cyan-500/30">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2">
                Contacts Directory
                <span className="text-xs font-mono font-medium text-slate-400 bg-slate-900 border border-slate-800 px-2 py-0.5 rounded-full">
                  {contacts.length} total
                </span>
              </h1>
              <p className="text-xs text-slate-400">
                Connect contacts with Calendar appointments, Birthday alerts, and Notes.
              </p>
            </div>
          </div>

          {/* Quick Stats & Action */}
          <div className="flex items-center gap-2.5">
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-300">
              <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
              <span>{stats.starred} Starred</span>
              <span className="text-slate-600">•</span>
              <Building className="w-3.5 h-3.5 text-blue-400" />
              <span>{stats.clients} Clients</span>
            </div>

            <button
              onClick={handleOpenAdd}
              className="flex items-center gap-2 px-3.5 py-2 text-xs font-semibold bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl shadow-sm shadow-cyan-600/20 transition-all shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Add Contact</span>
            </button>
          </div>
        </div>

        {/* Search, Filter Tabs & Sort Controls */}
        <div className="mt-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          {/* Search Input */}
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by name, email, phone, company, or tags..."
              className="w-full pl-9 pr-8 py-1.5 text-xs bg-slate-900 border border-slate-800 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Sort Selector & View Mode Toggle */}
          <div className="flex items-center gap-2 self-end sm:self-auto flex-wrap">
            <span className="text-[11px] text-slate-500 flex items-center gap-1">
              <ArrowUpDown className="w-3 h-3" /> Sort:
            </span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="px-2.5 py-1 text-xs bg-slate-900 border border-slate-800 rounded-lg text-slate-300 focus:outline-none focus:border-cyan-500"
            >
              <option value="name">Name (A-Z)</option>
              <option value="company">Company</option>
              <option value="category">Category</option>
              <option value="recent">Recently Added</option>
            </select>

            <div
              className="flex items-center gap-0.5 bg-slate-900 p-1 rounded-lg border border-slate-800 shrink-0"
              role="group"
              aria-label="Contacts layout view"
            >
              <button
                type="button"
                onClick={() => handleSetViewMode('grid')}
                title="Grid view"
                className={`px-2.5 py-0.5 rounded text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all ${
                  viewMode === 'grid'
                    ? 'bg-cyan-600 text-white font-semibold shadow-xs'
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
                    ? 'bg-cyan-600 text-white font-semibold shadow-xs'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>List</span>
              </button>
            </div>
          </div>
        </div>

        {/* Category Pills Bar */}
        <div className="mt-3 flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          {CATEGORIES.map(cat => {
            const isActive = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                onClick={() => setActiveCategory(cat.id)}
                className={`px-3 py-1 text-xs font-medium rounded-lg transition-all whitespace-nowrap flex items-center gap-1.5 ${
                  isActive
                    ? 'bg-cyan-600 text-white shadow-sm shadow-cyan-600/30'
                    : 'bg-slate-900/80 text-slate-400 hover:text-slate-200 hover:bg-slate-850 border border-slate-800/80'
                }`}
              >
                {cat.id === 'starred' && <Star className="w-3 h-3 text-amber-400 fill-amber-400" />}
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Contact Grid */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-5">
        {filteredContacts.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-8 border border-dashed border-slate-800 rounded-2xl">
            <div className="w-14 h-14 rounded-full bg-slate-900 flex items-center justify-center text-slate-600 mb-3">
              <Users className="w-7 h-7" />
            </div>
            <h3 className="text-sm font-semibold text-slate-300">No contacts found</h3>
            <p className="text-xs text-slate-500 max-w-xs mt-1">
              {searchTerm || activeCategory !== 'all'
                ? 'Try adjusting your search query or category filter.'
                : 'Build your address book to link contacts with events, birthdays, and notes.'}
            </p>
            {searchTerm || activeCategory !== 'all' ? (
              <button
                onClick={() => { setSearchTerm(''); setActiveCategory('all'); }}
                className="mt-4 px-3 py-1.5 text-xs font-medium text-cyan-400 hover:text-cyan-300 bg-slate-900 border border-slate-800 rounded-lg"
              >
                Reset filters
              </button>
            ) : (
              <button
                onClick={handleOpenAdd}
                className="mt-4 flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-cyan-600 text-white rounded-xl shadow"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add first contact</span>
              </button>
            )}
          </div>
        ) : viewMode === 'list' ? (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 divide-y divide-slate-800/80 overflow-hidden">
            {/* Desktop Column Header */}
            <div className="hidden lg:grid lg:grid-cols-12 gap-3 px-4 py-2.5 bg-slate-950/60 text-[10px] font-mono uppercase tracking-wider text-slate-500">
              <div className="col-span-4">Contact</div>
              <div className="col-span-2">Category & Tags</div>
              <div className="col-span-3">Channels</div>
              <div className="col-span-2">Linked</div>
              <div className="col-span-1 text-right">Actions</div>
            </div>

            {filteredContacts.map(contact => {
              const relations = getContactRelationsSummary(contact.id);
              const catStyle = CATEGORY_STYLES[contact.category] || CATEGORY_STYLES.other;

              return (
                <div
                  key={contact.id}
                  onClick={() => setSelectedContact(contact)}
                  className="group grid grid-cols-1 lg:grid-cols-12 lg:items-center gap-3 px-4 py-3 hover:bg-slate-900/95 transition-colors cursor-pointer"
                >
                  {/* Contact Column */}
                  <div className="lg:col-span-4 flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavorite(contact.id);
                      }}
                      className="p-1 rounded-lg hover:bg-slate-800 text-slate-500 hover:text-amber-400 transition-colors shrink-0"
                      title={contact.favorite ? 'Unstar contact' : 'Star contact'}
                    >
                      <Star
                        className={`w-3.5 h-3.5 ${
                          contact.favorite ? 'text-amber-400 fill-amber-400' : ''
                        }`}
                      />
                    </button>

                    <div
                      className="w-9 h-9 rounded-xl flex items-center justify-center text-white font-bold text-xs shadow-sm shrink-0"
                      style={{ backgroundColor: contact.avatarColor || '#3B82F6' }}
                    >
                      {getInitials(contact.name)}
                    </div>

                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-white group-hover:text-cyan-400 transition-colors truncate">
                        {contact.name}
                      </h3>
                      {(contact.role || contact.company) && (
                        <p className="text-[11px] text-slate-400 truncate">
                          {contact.role}
                          {contact.role && contact.company ? ' • ' : ''}
                          {contact.company}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Category & Tags Column */}
                  <div className="lg:col-span-2 flex flex-wrap items-center gap-1.5 pl-9 lg:pl-0">
                    <span
                      className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full border ${catStyle.bg} ${catStyle.text} ${catStyle.border}`}
                    >
                      {contact.category}
                    </span>
                    {contact.tags?.slice(0, 1).map((t, idx) => (
                      <span
                        key={idx}
                        className="text-[10px] px-1.5 py-0.5 rounded-md bg-slate-800/80 text-slate-400 border border-slate-700/60 truncate max-w-[90px]"
                      >
                        #{t}
                      </span>
                    ))}
                    {(contact.tags?.length || 0) > 1 && (
                      <span className="text-[10px] text-slate-500 tabular-nums">
                        +{(contact.tags?.length || 0) - 1}
                      </span>
                    )}
                  </div>

                  {/* Contact Channels Column */}
                  <div className="lg:col-span-3 flex flex-col gap-1 text-xs text-slate-300 min-w-0 pl-9 lg:pl-0">
                    {contact.email ? (
                      <a
                        href={`mailto:${contact.email}`}
                        onClick={(e) => e.stopPropagation()}
                        className="flex items-center gap-1.5 hover:text-cyan-400 truncate"
                        title={contact.email}
                      >
                        <Mail className="w-3 h-3 text-slate-500 shrink-0" />
                        <span className="truncate">{contact.email}</span>
                      </a>
                    ) : null}
                    {contact.phone ? (
                      <a
                        href={`tel:${contact.phone}`}
                        onClick={(e) => e.stopPropagation()}
                        className="flex items-center gap-1.5 hover:text-cyan-400 truncate font-mono text-[11px]"
                        title={contact.phone}
                      >
                        <Phone className="w-3 h-3 text-slate-500 shrink-0" />
                        <span className="truncate">{contact.phone}</span>
                      </a>
                    ) : null}
                    {!contact.email && !contact.phone && (
                      <span className="text-[11px] text-slate-600">—</span>
                    )}
                  </div>

                  {/* Linked Stats Column */}
                  <div className="lg:col-span-2 flex items-center gap-3 text-[11px] text-slate-400 pl-9 lg:pl-0">
                    {relations.eventsCount > 0 && (
                      <span
                        className="flex items-center gap-1 text-indigo-400 font-medium tabular-nums"
                        title={`${relations.eventsCount} scheduled appointments`}
                      >
                        <Calendar className="w-3 h-3" />
                        <span>{relations.eventsCount}</span>
                      </span>
                    )}
                    {contact.birthday && (
                      <span
                        className="flex items-center gap-1 text-pink-400 font-medium tabular-nums"
                        title={`Birthday: ${contact.birthday}`}
                      >
                        <Cake className="w-3 h-3" />
                        <span>{contact.birthday.substring(5)}</span>
                      </span>
                    )}
                    {relations.notesCount > 0 && (
                      <span
                        className="flex items-center gap-1 text-emerald-400 font-medium tabular-nums"
                        title={`${relations.notesCount} notes`}
                      >
                        <StickyNote className="w-3 h-3" />
                        <span>{relations.notesCount}</span>
                      </span>
                    )}
                    {relations.eventsCount === 0 && !contact.birthday && relations.notesCount === 0 && (
                      <span className="text-slate-600 text-[11px]">—</span>
                    )}
                  </div>

                  {/* Actions Column */}
                  <div
                    className="lg:col-span-1 flex items-center justify-end gap-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(contact)}
                      className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition-colors"
                      title="Edit contact"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteContact(contact.id)}
                      className="p-1.5 rounded-lg hover:bg-rose-950/60 text-slate-400 hover:text-rose-400 transition-colors"
                      title="Delete contact (moves to Archive)"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
            {filteredContacts.map(contact => {
              const relations = getContactRelationsSummary(contact.id);
              const catStyle = CATEGORY_STYLES[contact.category] || CATEGORY_STYLES.other;

              return (
                <div
                  key={contact.id}
                  onClick={() => setSelectedContact(contact)}
                  className="group relative bg-slate-900/90 hover:bg-slate-900 border border-slate-800/80 hover:border-cyan-500/50 rounded-2xl p-4 transition-all duration-200 cursor-pointer shadow-sm hover:shadow-md flex flex-col justify-between"
                >
                  {/* Top Row: Avatar + Name + Star */}
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {/* Avatar */}
                        <div
                          className="w-11 h-11 rounded-xl flex items-center justify-center text-white font-bold text-sm shadow-sm shrink-0"
                          style={{ backgroundColor: contact.avatarColor || '#3B82F6' }}
                        >
                          {getInitials(contact.name)}
                        </div>

                        {/* Name & Role */}
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-white group-hover:text-cyan-400 transition-colors truncate">
                            {contact.name}
                          </h3>
                          {contact.role && (
                            <p className="text-[11px] text-slate-400 truncate">
                              {contact.role}
                            </p>
                          )}
                          {contact.company && (
                            <p className="text-[11px] text-slate-500 truncate flex items-center gap-1">
                              <Building className="w-3 h-3 shrink-0" />
                              <span className="truncate">{contact.company}</span>
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Favorite Button */}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFavorite(contact.id);
                        }}
                        className="p-1 rounded-lg hover:bg-slate-800 text-slate-500 hover:text-amber-400 transition-colors"
                        title={contact.favorite ? 'Unstar contact' : 'Star contact'}
                      >
                        <Star
                          className={`w-4 h-4 ${
                            contact.favorite ? 'text-amber-400 fill-amber-400' : ''
                          }`}
                        />
                      </button>
                    </div>

                    {/* Category & Tags */}
                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      <span
                        className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full border ${catStyle.bg} ${catStyle.text} ${catStyle.border}`}
                      >
                        {contact.category}
                      </span>
                      {contact.tags?.slice(0, 2).map((t, idx) => (
                        <span
                          key={idx}
                          className="text-[10px] px-1.5 py-0.5 rounded-md bg-slate-800/80 text-slate-400 border border-slate-700/60"
                        >
                          #{t}
                        </span>
                      ))}
                      {(contact.tags?.length || 0) > 2 && (
                        <span className="text-[10px] text-slate-500">
                          +{contact.tags.length - 2}
                        </span>
                      )}
                    </div>

                    {/* Contact Channels (Email / Phone) */}
                    <div className="mt-3 pt-2.5 border-t border-slate-800/60 space-y-1.5 text-xs text-slate-300">
                      {contact.email && (
                        <a
                          href={`mailto:${contact.email}`}
                          onClick={(e) => e.stopPropagation()}
                          className="flex items-center gap-2 hover:text-cyan-400 truncate"
                          title={contact.email}
                        >
                          <Mail className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          <span className="truncate">{contact.email}</span>
                        </a>
                      )}
                      {contact.phone && (
                        <a
                          href={`tel:${contact.phone}`}
                          onClick={(e) => e.stopPropagation()}
                          className="flex items-center gap-2 hover:text-cyan-400 truncate"
                          title={contact.phone}
                        >
                          <Phone className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          <span className="truncate">{contact.phone}</span>
                        </a>
                      )}
                    </div>
                  </div>

                  {/* Bottom: Linked App Badges */}
                  <div className="mt-3.5 pt-2.5 border-t border-slate-800/60 flex items-center justify-between text-[11px] text-slate-400">
                    <div className="flex items-center gap-2">
                      {relations.eventsCount > 0 && (
                        <span
                          className="flex items-center gap-1 text-indigo-400 font-medium"
                          title={`${relations.eventsCount} scheduled appointments`}
                        >
                          <Calendar className="w-3 h-3" />
                          <span>{relations.eventsCount}</span>
                        </span>
                      )}
                      {contact.birthday && (
                        <span
                          className="flex items-center gap-1 text-pink-400 font-medium"
                          title={`Birthday: ${contact.birthday}`}
                        >
                          <Cake className="w-3 h-3" />
                          <span>{contact.birthday.substring(5)}</span>
                        </span>
                      )}
                      {relations.notesCount > 0 && (
                        <span
                          className="flex items-center gap-1 text-emerald-400 font-medium"
                          title={`${relations.notesCount} notes`}
                        >
                          <StickyNote className="w-3 h-3" />
                          <span>{relations.notesCount}</span>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenEdit(contact);
                        }}
                        className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white"
                        title="Edit contact"
                      >
                        <Edit2 className="w-3 h-3" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          void onDeleteContact(contact.id);
                        }}
                        className="p-1 rounded hover:bg-rose-950/60 text-slate-400 hover:text-rose-400"
                        title="Delete contact (moves to Archive)"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Contact Details & Links Drawer / Modal */}
      {selectedContact && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="relative w-full max-w-2xl max-h-[90vh] bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col">
            {/* Drawer Header */}
            <div className="p-4 sm:p-5 border-b border-slate-800 bg-slate-950/90 flex items-center justify-between">
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className="w-12 h-12 rounded-2xl flex items-center justify-center text-white font-bold text-base shadow-sm shrink-0"
                  style={{ backgroundColor: selectedContact.avatarColor || '#3B82F6' }}
                >
                  {getInitials(selectedContact.name)}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-base sm:text-lg font-bold text-white truncate">
                      {selectedContact.name}
                    </h2>
                    <button
                      onClick={() => onToggleFavorite(selectedContact.id)}
                      className="text-slate-500 hover:text-amber-400"
                    >
                      <Star
                        className={`w-4 h-4 ${
                          selectedContact.favorite ? 'text-amber-400 fill-amber-400' : ''
                        }`}
                      />
                    </button>
                  </div>
                  <div className="flex items-center gap-2 mt-0.5 text-xs text-slate-400 truncate">
                    {selectedContact.role && <span>{selectedContact.role}</span>}
                    {selectedContact.company && (
                      <>
                        <span>•</span>
                        <span>{selectedContact.company}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    handleOpenEdit(selectedContact);
                  }}
                  className="p-2 text-xs font-medium text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-800 rounded-xl transition-colors flex items-center gap-1.5"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Edit</span>
                </button>
                <button
                  onClick={() => setSelectedContact(null)}
                  className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Drawer Body (Scrollable) */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
              {/* Quick Actions (Call, Email, Schedule Meeting, Add Note) */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {selectedContact.email && (
                  <a
                    href={`mailto:${selectedContact.email}`}
                    className="flex flex-col items-center justify-center p-3 rounded-xl bg-slate-850 hover:bg-slate-800 border border-slate-800 text-cyan-400 transition-colors"
                  >
                    <Mail className="w-4 h-4 mb-1" />
                    <span className="text-xs font-semibold text-slate-200">Email</span>
                  </a>
                )}
                {selectedContact.phone && (
                  <a
                    href={`tel:${selectedContact.phone}`}
                    className="flex flex-col items-center justify-center p-3 rounded-xl bg-slate-850 hover:bg-slate-800 border border-slate-800 text-emerald-400 transition-colors"
                  >
                    <Phone className="w-4 h-4 mb-1" />
                    <span className="text-xs font-semibold text-slate-200">Call</span>
                  </a>
                )}
                <button
                  onClick={() => {
                    if (onOpenNewEventWithContact) {
                      onOpenNewEventWithContact(selectedContact);
                      setSelectedContact(null);
                    }
                  }}
                  className="flex flex-col items-center justify-center p-3 rounded-xl bg-slate-850 hover:bg-slate-800 border border-slate-800 text-indigo-400 transition-colors"
                >
                  <CalendarPlus className="w-4 h-4 mb-1" />
                  <span className="text-xs font-semibold text-slate-200">Schedule</span>
                </button>
                <button
                  onClick={() => {
                    if (onOpenNewNoteWithContact) {
                      onOpenNewNoteWithContact(selectedContact);
                      setSelectedContact(null);
                    }
                  }}
                  className="flex flex-col items-center justify-center p-3 rounded-xl bg-slate-850 hover:bg-slate-800 border border-slate-800 text-amber-400 transition-colors"
                >
                  <FilePlus className="w-4 h-4 mb-1" />
                  <span className="text-xs font-semibold text-slate-200">Add Note</span>
                </button>
              </div>

              {/* Contact Information Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800/80 space-y-1.5 text-xs">
                  <span className="text-[10px] font-mono text-slate-500 uppercase tracking-wider">
                    Communication
                  </span>
                  <div className="text-slate-300">
                    <span className="text-slate-500">Email: </span>
                    {selectedContact.email || 'Not provided'}
                  </div>
                  <div className="text-slate-300">
                    <span className="text-slate-500">Phone: </span>
                    {selectedContact.phone || 'Not provided'}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800/80 space-y-1.5 text-xs">
                  <span className="text-[10px] font-mono text-slate-500 uppercase tracking-wider">
                    Location & Category
                  </span>
                  <div className="text-slate-300">
                    <span className="text-slate-500">Category: </span>
                    <span className="capitalize font-semibold text-cyan-400">{selectedContact.category}</span>
                  </div>
                  <div className="text-slate-300">
                    <span className="text-slate-500">Address: </span>
                    {selectedContact.address || 'Not provided'}
                  </div>
                </div>
              </div>

              {/* Bio & Notes */}
              {selectedContact.notes && (
                <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800/80 space-y-1">
                  <span className="text-[10px] font-mono text-slate-500 uppercase tracking-wider">
                    Notes & Bio
                  </span>
                  <p className="text-xs text-slate-300 whitespace-pre-wrap leading-relaxed">
                    {selectedContact.notes}
                  </p>
                </div>
              )}

              {/* --- LINKED SECTION 1: Calendar Appointments --- */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-indigo-400" />
                    <span>Linked Calendar Appointments</span>
                  </h4>
                  <button
                    onClick={() => {
                      if (onOpenNewEventWithContact) {
                        onOpenNewEventWithContact(selectedContact);
                        setSelectedContact(null);
                      }
                    }}
                    className="text-[11px] text-indigo-400 hover:text-indigo-300 flex items-center gap-1 font-medium"
                  >
                    <Plus className="w-3 h-3" />
                    <span>New Meeting</span>
                  </button>
                </div>

                {events.filter(e => e.contactIds?.includes(selectedContact.id)).length === 0 ? (
                  <div className="p-3 rounded-xl bg-slate-950/40 border border-slate-800/60 text-center text-xs text-slate-500">
                    No appointments scheduled with {selectedContact.name} yet.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {events
                      .filter(e => e.contactIds?.includes(selectedContact.id))
                      .map(evt => (
                        <div
                          key={evt.id}
                          className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between text-xs"
                        >
                          <div>
                            <p className="font-semibold text-white">{evt.title}</p>
                            <p className="text-[11px] text-slate-400 flex items-center gap-1.5 mt-0.5">
                              <Clock className="w-3 h-3 text-slate-500" />
                              <span>{format(new Date(evt.startTime), 'MMM d, yyyy • h:mm a')}</span>
                              {evt.location && <span>• {evt.location}</span>}
                            </p>
                          </div>
                          <span className={`text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded-full ${
                            evt.status === 'completed'
                              ? 'bg-emerald-950/60 text-emerald-400 border border-emerald-800/60'
                              : 'bg-indigo-950/60 text-indigo-400 border border-indigo-800/60'
                          }`}>
                            {evt.status}
                          </span>
                        </div>
                      ))}
                  </div>
                )}
              </div>

              {/* --- LINKED SECTION 2: Birthday Celebration --- */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Cake className="w-4 h-4 text-pink-400" />
                    <span>Birthday Alert</span>
                  </h4>
                  {onNavigateToBirthday && (
                    <button
                      onClick={() => {
                        const bday = birthdays.find(b => b.contactId === selectedContact.id);
                        onNavigateToBirthday(bday?.id);
                        setSelectedContact(null);
                      }}
                      className="text-[11px] text-pink-400 hover:text-pink-300 flex items-center gap-1 font-medium"
                    >
                      <span>View in Birthdays</span>
                      <ChevronRight className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {selectedContact.birthday ? (
                  <div className="p-3.5 rounded-xl bg-pink-950/30 border border-pink-900/40 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-semibold text-pink-200">
                        🎂 Birthday: {selectedContact.birthday}
                        {selectedContact.birthYear && (
                          <span className="text-pink-400 font-normal ml-1">
                            (Turning {new Date().getFullYear() - selectedContact.birthYear})
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-pink-300/80 mt-0.5">
                        Synchronized with yearly recurring calendar reminder & celestial harp chime.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="p-3 rounded-xl bg-slate-950/40 border border-slate-800/60 text-center text-xs text-slate-500">
                    No birthday configured for {selectedContact.name}. Click Edit to add.
                  </div>
                )}
              </div>

              {/* --- LINKED SECTION 3: Linked Notes --- */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                    <StickyNote className="w-4 h-4 text-emerald-400" />
                    <span>Linked Notes & Documentation</span>
                  </h4>
                  <button
                    onClick={() => {
                      if (onOpenNewNoteWithContact) {
                        onOpenNewNoteWithContact(selectedContact);
                        setSelectedContact(null);
                      }
                    }}
                    className="text-[11px] text-emerald-400 hover:text-emerald-300 flex items-center gap-1 font-medium"
                  >
                    <Plus className="w-3 h-3" />
                    <span>New Note</span>
                  </button>
                </div>

                {notes.filter(n => n.contactIds?.includes(selectedContact.id)).length === 0 ? (
                  <div className="p-3 rounded-xl bg-slate-950/40 border border-slate-800/60 text-center text-xs text-slate-500">
                    No notes tagged with {selectedContact.name} yet.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {notes
                      .filter(n => n.contactIds?.includes(selectedContact.id))
                      .map(note => (
                        <div
                          key={note.id}
                          className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-white truncate">{note.title}</span>
                            <span className="text-[10px] text-slate-500 font-mono capitalize">
                              {note.type}
                            </span>
                          </div>
                          <p className="text-slate-400 text-[11px] line-clamp-2">
                            {note.content.replace(/<[^>]*>?/gm, '')}
                          </p>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </div>

            {/* Drawer Footer */}
            <div className="p-3 sm:p-4 border-t border-slate-800 bg-slate-950 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={async () => {
                  const deleted = await onDeleteContact(selectedContact.id);
                  if (deleted !== false) {
                    setSelectedContact(null);
                  }
                }}
                className="text-xs font-medium text-rose-400 hover:text-rose-300 flex items-center gap-1.5 px-3 py-1.5 rounded-lg hover:bg-rose-950/50 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Contact</span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedContact(null)}
                className="px-4 py-1.5 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-white rounded-xl cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Contact Modal */}
      {isFormOpen && editingContact && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="relative w-full max-w-lg max-h-[92vh] bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col">
            <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-cyan-400" />
                <span>{editingContact.id ? 'Edit Contact' : 'New Contact'}</span>
              </h3>
              <button
                onClick={() => setIsFormOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
              {/* Name & Category */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-semibold text-slate-300">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={editingContact.name || ''}
                    onChange={(e) => setEditingContact({ ...editingContact, name: e.target.value })}
                    placeholder="e.g. Alex Morgan"
                    className="w-full px-3 py-2 text-xs bg-slate-950 border border-slate-800 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-300">Category</label>
                  <select
                    value={editingContact.category || 'other'}
                    onChange={(e) => setEditingContact({ ...editingContact, category: e.target.value as any })}
                    className="w-full px-3 py-2 text-xs bg-slate-950 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-cyan-500 capitalize"
                  >
                    <option value="client">Client</option>
                    <option value="colleague">Colleague</option>
                    <option value="friend">Friend</option>
                    <option value="family">Family</option>
                    <option value="vip">VIP</option>
                    <option value="vendor">Vendor</option>
                    <option value="partner">Partner</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>

              {/* Email & Phone */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-slate-400" />
                    <span>Email Address</span>
                  </label>
                  <input
                    type="email"
                    value={editingContact.email || ''}
                    onChange={(e) => setEditingContact({ ...editingContact, email: e.target.value })}
                    placeholder="alex@company.com"
                    className="w-full px-3 py-2 text-xs bg-slate-950 border border-slate-800 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    <span>Phone Number</span>
                  </label>
                  <input
                    type="tel"
                    value={editingContact.phone || ''}
                    onChange={(e) => setEditingContact({ ...editingContact, phone: e.target.value })}
                    placeholder="+1 (555) 000-0000"
                    className="w-full px-3 py-2 text-xs bg-slate-950 border border-slate-800 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              {/* Company & Role */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                    <Building className="w-3.5 h-3.5 text-slate-400" />
                    <span>Company / Organization</span>
                  </label>
                  <input
                    type="text"
                    value={editingContact.company || ''}
                    onChange={(e) => setEditingContact({ ...editingContact, company: e.target.value })}
                    placeholder="e.g. Acme Corp"
                    className="w-full px-3 py-2 text-xs bg-slate-950 border border-slate-800 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                    <Briefcase className="w-3.5 h-3.5 text-slate-400" />
                    <span>Job Title / Role</span>
                  </label>
                  <input
                    type="text"
                    value={editingContact.role || ''}
                    onChange={(e) => setEditingContact({ ...editingContact, role: e.target.value })}
                    placeholder="e.g. VP of Product"
                    className="w-full px-3 py-2 text-xs bg-slate-950 border border-slate-800 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              {/* Birthday & Auto-Sync Link */}
              <div className="p-3.5 rounded-xl bg-pink-950/20 border border-pink-900/40 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-pink-300 flex items-center gap-1.5">
                    <Cake className="w-3.5 h-3.5 text-pink-400" />
                    <span>Birthday Information</span>
                  </label>
                  <span className="text-[10px] text-pink-400 font-mono">Auto-links to Birthdays</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] text-slate-400">Date (YYYY-MM-DD or MM-DD)</label>
                    <input
                      type="text"
                      value={editingContact.birthday || ''}
                      onChange={(e) => setEditingContact({ ...editingContact, birthday: e.target.value })}
                      placeholder="1995-10-14"
                      className="w-full px-3 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-pink-500"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-400">Birth Year (Optional for age)</label>
                    <input
                      type="number"
                      value={editingContact.birthYear || ''}
                      onChange={(e) => setEditingContact({ ...editingContact, birthYear: e.target.value ? Number(e.target.value) : undefined })}
                      placeholder="1995"
                      className="w-full px-3 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-pink-500"
                    />
                  </div>
                </div>
              </div>

              {/* Address */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" />
                  <span>Address / Office Location</span>
                </label>
                <input
                  type="text"
                  value={editingContact.address || ''}
                  onChange={(e) => setEditingContact({ ...editingContact, address: e.target.value })}
                  placeholder="e.g. 500 Howard St, San Francisco, CA"
                  className="w-full px-3 py-2 text-xs bg-slate-950 border border-slate-800 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                />
              </div>

              {/* Notes / Bio */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">Personal Notes & Gift Ideas</label>
                <textarea
                  rows={2}
                  value={editingContact.notes || ''}
                  onChange={(e) => setEditingContact({ ...editingContact, notes: e.target.value })}
                  placeholder="Preferences, coffee orders, discussion points, key interests..."
                  className="w-full px-3 py-2 text-xs bg-slate-950 border border-slate-800 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500 resize-none"
                />
              </div>

              {/* Tags & Avatar Color */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Tags */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-slate-400" />
                    <span>Tags</span>
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={tagInput}
                      onChange={(e) => setTagInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddTag();
                        }
                      }}
                      placeholder="Add tag + Enter"
                      className="flex-1 px-3 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                    />
                    <button
                      type="button"
                      onClick={handleAddTag}
                      className="px-2.5 py-1.5 text-xs bg-slate-800 text-slate-200 rounded-lg hover:bg-slate-700"
                    >
                      Add
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {(editingContact.tags || []).map((t, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 border border-slate-700"
                      >
                        #{t}
                        <button
                          type="button"
                          onClick={() => handleRemoveTag(t)}
                          className="hover:text-rose-400"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>

                {/* Avatar Color */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300">Avatar Ring Color</label>
                  <div className="flex items-center gap-2 flex-wrap pt-1">
                    {AVATAR_PALETTE.map(col => (
                      <button
                        type="button"
                        key={col}
                        onClick={() => setEditingContact({ ...editingContact, avatarColor: col })}
                        className={`w-6 h-6 rounded-full transition-transform ${
                          editingContact.avatarColor === col ? 'scale-125 ring-2 ring-white ring-offset-2 ring-offset-slate-900' : ''
                        }`}
                        style={{ backgroundColor: col }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* Starred Favorite Toggle */}
              <div className="pt-2 flex items-center justify-between border-t border-slate-800/80">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-300">
                  <input
                    type="checkbox"
                    checked={editingContact.favorite || false}
                    onChange={(e) => setEditingContact({ ...editingContact, favorite: e.target.checked })}
                    className="w-4 h-4 rounded text-amber-500 bg-slate-950 border-slate-800 focus:ring-0"
                  />
                  <span>Mark as Starred / Favorite Contact</span>
                </label>
              </div>

              {/* Footer Actions */}
              <div className="pt-4 flex items-center justify-end gap-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="px-4 py-2 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 text-xs font-semibold bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl shadow-sm shadow-cyan-600/30 disabled:opacity-50"
                >
                  {isSaving ? 'Saving...' : editingContact.id ? 'Save Changes' : 'Create Contact'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
