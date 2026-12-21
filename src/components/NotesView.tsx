import React, { useState, useEffect } from 'react';
import {
  StickyNote,
  FileText,
  Plus,
  Pin,
  Trash2,
  Search,
  Filter,
  Check,
  Calendar,
  Sparkles,
  Palette,
  LayoutGrid,
  List,
  Maximize2,
  Copy,
  Clock,
  Tag,
  Users,
  X
} from 'lucide-react';
import { NoteItem, StickyColor, CalendarEvent, ContactItem } from '../types/index.js';
import { RichTextEditor } from './RichTextEditor.js';
import { playSound } from '../utils/sound.js';
import { authFetch } from '../firebase/authFetch.js';
import { ConfirmModal } from './ConfirmModal.js';
import { SafeRichTextViewer } from '../utils/richText.js';

interface NotesViewProps {
  onScheduleEventFromNote?: (eventData: Partial<CalendarEvent>) => void;
  selectedTimezone: string;
  contacts?: ContactItem[];
  notes?: NoteItem[];
  isCloudSynced?: boolean;
  onSaveNote?: (note: Partial<NoteItem>) => Promise<NoteItem | void>;
  onDeleteNote?: (id: string) => Promise<boolean | void> | void;
  onTogglePinNote?: (id: string) => Promise<void>;
}

const STICKY_PALETTE: { id: StickyColor; name: string; bg: string; border: string; header: string; text: string; dot: string }[] = [
  {
    id: 'yellow',
    name: 'Canary Yellow',
    bg: 'bg-amber-100/95 dark:bg-amber-950/40',
    border: 'border-amber-400/50 dark:border-amber-600/50',
    header: 'bg-amber-200/80 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200',
    text: 'text-amber-950 dark:text-amber-100',
    dot: 'bg-amber-400'
  },
  {
    id: 'green',
    name: 'Mint Lime',
    bg: 'bg-emerald-100/95 dark:bg-emerald-950/40',
    border: 'border-emerald-400/50 dark:border-emerald-600/50',
    header: 'bg-emerald-200/80 dark:bg-emerald-900/60 text-emerald-900 dark:text-emerald-200',
    text: 'text-emerald-950 dark:text-emerald-100',
    dot: 'bg-emerald-400'
  },
  {
    id: 'blue',
    name: 'Sky Blue',
    bg: 'bg-sky-100/95 dark:bg-sky-950/40',
    border: 'border-sky-400/50 dark:border-sky-600/50',
    header: 'bg-sky-200/80 dark:bg-sky-900/60 text-sky-900 dark:text-sky-200',
    text: 'text-sky-950 dark:text-sky-100',
    dot: 'bg-sky-400'
  },
  {
    id: 'pink',
    name: 'Neon Rose',
    bg: 'bg-rose-100/95 dark:bg-rose-950/40',
    border: 'border-rose-400/50 dark:border-rose-600/50',
    header: 'bg-rose-200/80 dark:bg-rose-900/60 text-rose-900 dark:text-rose-200',
    text: 'text-rose-950 dark:text-rose-100',
    dot: 'bg-rose-400'
  },
  {
    id: 'purple',
    name: 'Lavender Purple',
    bg: 'bg-purple-100/95 dark:bg-purple-950/40',
    border: 'border-purple-400/50 dark:border-purple-600/50',
    header: 'bg-purple-200/80 dark:bg-purple-900/60 text-purple-900 dark:text-purple-200',
    text: 'text-purple-950 dark:text-purple-100',
    dot: 'bg-purple-400'
  },
  {
    id: 'orange',
    name: 'Warm Tangerine',
    bg: 'bg-orange-100/95 dark:bg-orange-950/40',
    border: 'border-orange-400/50 dark:border-orange-600/50',
    header: 'bg-orange-200/80 dark:bg-orange-900/60 text-orange-900 dark:text-orange-200',
    text: 'text-orange-950 dark:text-orange-100',
    dot: 'bg-orange-400'
  },
  {
    id: 'dark',
    name: 'Slate Minimal',
    bg: 'bg-slate-900',
    border: 'border-slate-800',
    header: 'bg-slate-850 text-slate-200',
    text: 'text-slate-100',
    dot: 'bg-slate-400'
  }
];

export const NotesView: React.FC<NotesViewProps> = ({
  onScheduleEventFromNote,
  selectedTimezone,
  contacts = [],
  notes: propNotes,
  isCloudSynced = false,
  onSaveNote: propOnSaveNote,
  onDeleteNote: propOnDeleteNote,
  onTogglePinNote: propOnTogglePinNote
}) => {
  const [localNotes, setLocalNotes] = useState<NoteItem[]>([]);
  const [loading, setLoading] = useState<boolean>(!propNotes);
  const [filterType, setFilterType] = useState<'all' | 'sticky' | 'document'>('all');
  const [colorFilter, setColorFilter] = useState<StickyColor | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>(() => {
    try {
      const saved = localStorage.getItem('chronos_notes_view_mode');
      return saved === 'list' ? 'list' : 'grid';
    } catch {
      return 'grid';
    }
  });

  const handleSetViewMode = (mode: 'grid' | 'list') => {
    setViewMode(mode);
    try {
      localStorage.setItem('chronos_notes_view_mode', mode);
    } catch {
      // ignore storage errors
    }
  };

  const notes = propNotes ?? localNotes;

  // Editing / Full Document Modal State
  const [activeEditorNote, setActiveEditorNote] = useState<NoteItem | null>(null);
  const [isEditorOpen, setIsEditorOpen] = useState<boolean>(false);
  const [pendingLocalDeleteNote, setPendingLocalDeleteNote] = useState<NoteItem | null>(null);

  // New Sticky creation inline input
  const [newStickyText, setNewStickyText] = useState<string>('');
  const [newStickyColor, setNewStickyColor] = useState<StickyColor>('yellow');
  const [newStickyTag, setNewStickyTag] = useState<string>('');

  const fetchNotes = async () => {
    if (propNotes) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const res = await authFetch('/api/notes');
      if (res.ok) {
        const data = await res.json();
        setLocalNotes(data);
      }
    } catch (err) {
      console.warn('Failed to load notes:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!propNotes) {
      fetchNotes();
    } else {
      setLoading(false);
    }
  }, [Boolean(propNotes)]);

  // Quick Create Sticky Note
  const handleCreateQuickSticky = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!newStickyText.trim()) return;

    const firstLine = newStickyText.trim().split('\n')[0].slice(0, 45);
    const title = firstLine.length < newStickyText.trim().length ? `${firstLine}...` : firstLine;

    const newNote: Partial<NoteItem> = {
      id: `note-sticky-${Date.now()}`,
      title,
      content: newStickyText.trim(),
      type: 'sticky',
      color: newStickyColor,
      pinned: true,
      tags: newStickyTag.trim() ? [newStickyTag.trim()] : ['Idea'],
      archived: false,
      createdAt: new Date().toISOString()
    };

    try {
      if (propOnSaveNote) {
        await propOnSaveNote(newNote);
        setNewStickyText('');
        setNewStickyTag('');
        playSound('subtle_click');
        setStatusMessage(isCloudSynced ? 'Sticky note pinned & synced to Cloud.' : 'Sticky note pinned to board.');
        return;
      }

      const res = await authFetch('/api/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newNote)
      });
      if (res.ok) {
        const saved = await res.json();
        setLocalNotes(prev => [saved, ...prev]);
        setNewStickyText('');
        setNewStickyTag('');
        playSound('subtle_click');
        setStatusMessage('Sticky note pinned to board.');
      }
    } catch (err: any) {
      setStatusMessage(`Error creating sticky: ${err.message}`);
    }
  };

  // Create new rich text document
  const handleCreateDocument = async () => {
    const nowIso = new Date().toISOString();
    const newDoc: NoteItem = {
      id: `note-doc-${Date.now()}`,
      title: 'Untitled Executive Document',
      content: '',
      type: 'document',
      color: 'blue',
      pinned: false,
      tags: ['Work'],
      archived: false,
      createdAt: nowIso,
      updatedAt: nowIso
    };

    try {
      if (propOnSaveNote) {
        const saved = (await propOnSaveNote(newDoc)) || newDoc;
        setActiveEditorNote(saved);
        setIsEditorOpen(true);
        playSound('soft_bell');
        return;
      }

      const res = await authFetch('/api/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newDoc)
      });
      if (res.ok) {
        const saved = await res.json();
        setLocalNotes(prev => [saved, ...prev]);
        setActiveEditorNote(saved);
        setIsEditorOpen(true);
        playSound('soft_bell');
      }
    } catch (err: any) {
      console.warn('Error creating document:', err);
    }
  };

  // Save changes from editor or inline
  const handleSaveNote = async (note: NoteItem) => {
    try {
      if (propOnSaveNote) {
        const saved = (await propOnSaveNote(note)) || note;
        if (activeEditorNote?.id === saved.id) {
          setActiveEditorNote(saved);
        }
        setStatusMessage(isCloudSynced ? 'Note synced to Cloud Firestore.' : 'Note saved.');
        return;
      }

      const res = await authFetch('/api/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(note)
      });
      if (res.ok) {
        const saved = await res.json();
        setLocalNotes(prev => prev.map(n => (n.id === saved.id ? saved : n)));
        if (activeEditorNote?.id === saved.id) {
          setActiveEditorNote(saved);
        }
        setStatusMessage('Note saved to SQLite.');
      }
    } catch (err: any) {
      console.warn('Error updating note:', err);
    }
  };

  // Toggle Pin
  const handleTogglePin = async (id: string) => {
    try {
      if (propOnTogglePinNote) {
        await propOnTogglePinNote(id);
        playSound('subtle_click');
        return;
      }

      const res = await authFetch(`/api/notes/${id}/pin`, { method: 'PATCH' });
      if (res.ok) {
        const data = await res.json();
        setLocalNotes(prev =>
          prev.map(n => (n.id === id ? { ...n, pinned: data.pinned } : n))
        );
        playSound('subtle_click');
      }
    } catch (err) {
      console.warn('Error toggling pin:', err);
    }
  };

  // Delete note
  const handleDeleteNote = async (id: string) => {
    try {
      if (propOnDeleteNote) {
        const deleted = await propOnDeleteNote(id);
        if (deleted === false) return;
        if (activeEditorNote?.id === id) {
          setIsEditorOpen(false);
          setActiveEditorNote(null);
        }
        setStatusMessage('Note moved to Archive.');
        return;
      }

      const target = notes.find(n => n.id === id) || null;
      setPendingLocalDeleteNote(target);
    } catch (err) {
      console.warn('Error deleting note:', err);
    }
  };

  const executeLocalDeleteNote = async (id: string) => {
    try {
      await authFetch(`/api/notes/${id}`, { method: 'DELETE' });
      setLocalNotes(prev => prev.filter(n => n.id !== id));
      if (activeEditorNote?.id === id) {
        setIsEditorOpen(false);
        setActiveEditorNote(null);
      }
      setStatusMessage('Note removed.');
    } catch (err) {
      console.warn('Error deleting note:', err);
    }
  };

  // Convert note to appointment
  const handleConvertNoteToAppointment = (note: NoteItem) => {
    if (!onScheduleEventFromNote) return;

    const start = new Date();
    start.setDate(start.getDate() + 1);
    start.setHours(10, 0, 0, 0);

    const end = new Date(start);
    end.setHours(10, 45, 0, 0);

    // Strip HTML tags for clean description preview
    const cleanText = note.content.replace(/<[^>]*>/g, '').trim();

    onScheduleEventFromNote({
      title: note.title,
      description: `Note Content:\n${cleanText}\n\nTags: ${note.tags.join(', ')}`,
      startTime: start.toISOString(),
      endTime: end.toISOString(),
      timezone: selectedTimezone,
      status: 'scheduled'
    });
  };

  // Filter notes
  const filteredNotes = notes.filter(n => {
    const matchesSearch =
      n.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      n.content.toLowerCase().includes(searchQuery.toLowerCase()) ||
      n.tags.some(t => t.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesType = filterType === 'all' ? true : n.type === filterType;
    const matchesColor = colorFilter === 'all' ? true : n.color === colorFilter;

    return matchesSearch && matchesType && matchesColor;
  });

  const stickyCount = notes.filter(n => n.type === 'sticky').length;
  const docCount = notes.filter(n => n.type === 'document').length;
  const pinnedCount = notes.filter(n => n.pinned).length;

  return (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100 overflow-hidden">
      {/* Top Header & Fast Action Bar */}
      <div className="px-4 sm:px-6 py-3.5 bg-slate-900/80 border-b border-slate-800 shrink-0 backdrop-blur-md">
        <div className="w-full px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shadow-sm shadow-amber-500/20">
              <StickyNote className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-bold tracking-tight text-white flex items-center gap-2">
                  Notes & Sticky Board
                </h1>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-950 text-amber-300 border border-amber-800 uppercase tracking-wider">
                  {notes.length} Total Notes
                </span>
                {pinnedCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-950 text-indigo-300 border border-indigo-800 flex items-center gap-1">
                    <Pin className="w-2.5 h-2.5" />
                    <span>{pinnedCount} Pinned</span>
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Quick capture canvas for color-coded sticky reminders, rich meeting notes, and agenda scratchpads.
              </p>
            </div>
          </div>

          {/* Action CTAs */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => {
                const element = document.getElementById('sticky-quick-input');
                element?.focus();
              }}
              className="px-3 py-1.5 rounded-xl border border-amber-500/50 bg-amber-950/60 hover:bg-amber-900/70 text-amber-200 text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-all active:scale-95"
            >
              <StickyNote className="w-3.5 h-3.5 text-amber-400" />
              <span>+ Quick Sticky</span>
            </button>

            <button
              onClick={handleCreateDocument}
              className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm shadow-indigo-600/30 transition-all active:scale-95"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>New Rich Document</span>
            </button>
          </div>
        </div>

        {/* Status Toast Banner */}
        {statusMessage && (
          <div className="max-w-7xl mx-auto mt-2.5 px-3 py-1.5 rounded-lg bg-emerald-950/80 border border-emerald-800 text-emerald-300 text-xs flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <span>{statusMessage}</span>
            </span>
            <button
              onClick={() => setStatusMessage('')}
              className="text-emerald-400 hover:text-white text-[11px] underline"
            >
              Dismiss
            </button>
          </div>
        )}
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 w-full px-4 sm:px-6 lg:px-8">
        {/* Quick Add Sticky Note Card */}
        <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 shadow-xl space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 font-mono flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>Quick Sticky Pad (Instant Capture)</span>
            </h3>

            {/* Color Selector */}
            <div className="flex items-center gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800">
              {STICKY_PALETTE.map(p => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setNewStickyColor(p.id)}
                  title={p.name}
                  className={`w-5 h-5 rounded-full transition-transform flex items-center justify-center ${p.dot} ${
                    newStickyColor === p.id ? 'ring-2 ring-white scale-110 shadow-sm' : 'opacity-80 hover:opacity-100'
                  }`}
                >
                  {newStickyColor === p.id && <Check className="w-2.5 h-2.5 text-slate-900 stroke-[3]" />}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleCreateQuickSticky} className="space-y-2.5">
            <textarea
              id="sticky-quick-input"
              rows={2}
              placeholder="Jot down a quick thought, task reminder, meeting takeaways, or paste text..."
              value={newStickyText}
              onChange={e => setNewStickyText(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                  handleCreateQuickSticky();
                }
              }}
              className="w-full px-3 py-2 text-xs bg-slate-950 border border-slate-800 rounded-xl text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500 resize-none font-sans"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder="Optional Tag (e.g. Work, Ideas)"
                  value={newStickyTag}
                  onChange={e => setNewStickyTag(e.target.value)}
                  className="px-2.5 py-1 text-xs bg-slate-950 border border-slate-800 rounded-lg text-slate-200 placeholder-slate-500 focus:outline-none focus:border-amber-500 w-44"
                />
                <span className="text-[10px] text-slate-500 hidden sm:inline font-mono">
                  Press Ctrl+Enter to pin
                </span>
              </div>

              <button
                type="submit"
                disabled={!newStickyText.trim()}
                className="px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>Pin Sticky</span>
              </button>
            </div>
          </form>
        </div>

        {/* Filter & Search Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          {/* Type filters */}
          <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800 text-xs">
            <button
              onClick={() => setFilterType('all')}
              className={`px-3 py-1.5 rounded-lg font-medium transition-all ${
                filterType === 'all'
                  ? 'bg-indigo-600 text-white font-semibold shadow-xs'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              All Notes ({notes.length})
            </button>
            <button
              onClick={() => setFilterType('sticky')}
              className={`px-3 py-1.5 rounded-lg font-medium transition-all flex items-center gap-1.5 ${
                filterType === 'sticky'
                  ? 'bg-amber-500 text-slate-950 font-bold shadow-xs'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <StickyNote className="w-3.5 h-3.5" />
              <span>Sticky Notes ({stickyCount})</span>
            </button>
            <button
              onClick={() => setFilterType('document')}
              className={`px-3 py-1.5 rounded-lg font-medium transition-all flex items-center gap-1.5 ${
                filterType === 'document'
                  ? 'bg-indigo-600 text-white font-semibold shadow-xs'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Documents ({docCount})</span>
            </button>
          </div>

          {/* Search bar, Color filter & View Mode toggle */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-48 sm:w-60">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5" />
              <input
                type="text"
                placeholder="Search notes & tags..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-900 border border-slate-800 rounded-xl text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
              />
            </div>

            {/* Color Filter Dropdown */}
            <select
              value={colorFilter}
              onChange={e => setColorFilter(e.target.value as any)}
              className="px-2.5 py-1.5 text-xs bg-slate-900 border border-slate-800 rounded-xl text-slate-300 font-mono focus:outline-none"
            >
              <option value="all">All Colors</option>
              {STICKY_PALETTE.map(p => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>

            {/* Grid / List View Toggle */}
            <div
              className="flex items-center gap-0.5 bg-slate-900 p-1 rounded-xl border border-slate-800 shrink-0"
              role="group"
              aria-label="Notes layout view"
            >
              <button
                type="button"
                onClick={() => handleSetViewMode('grid')}
                title="Grid view"
                className={`px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all ${
                  viewMode === 'grid'
                    ? 'bg-indigo-600 text-white font-semibold shadow-xs'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Grid</span>
              </button>
              <button
                type="button"
                onClick={() => handleSetViewMode('list')}
                title="List view"
                className={`px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all ${
                  viewMode === 'list'
                    ? 'bg-indigo-600 text-white font-semibold shadow-xs'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>List</span>
              </button>
            </div>
          </div>
        </div>

        {/* Notes Grid Display */}
        {loading ? (
          <div className="p-12 text-center text-xs text-slate-400 flex flex-col items-center gap-2">
            <div className="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
            <span>Loading notes canvas...</span>
          </div>
        ) : filteredNotes.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-500 space-y-2 border border-dashed border-slate-800 rounded-2xl">
            <StickyNote className="w-10 h-10 mx-auto text-slate-700" />
            <p className="text-sm font-semibold text-slate-400">No notes found</p>
            <p className="max-w-xs mx-auto text-[11px] text-slate-500">
              Create a quick sticky note above or start a full rich-text document to capture agendas, thoughts, and tasks.
            </p>
          </div>
        ) : viewMode === 'list' ? (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/50 divide-y divide-slate-800/80 overflow-hidden">
            {filteredNotes.map(note => {
              const palette = STICKY_PALETTE.find(p => p.id === note.color) || STICKY_PALETTE[0];
              const isDoc = note.type === 'document';
              const plainPreview = note.content
                .replace(/<[^>]*>/g, ' ')
                .replace(/\s+/g, ' ')
                .trim();
              const dateLabel = (() => {
                const raw = note.updatedAt || note.createdAt;
                if (!raw) return '';
                const d = new Date(raw);
                return Number.isNaN(d.getTime())
                  ? ''
                  : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
              })();

              return (
                <div
                  key={note.id}
                  onClick={() => {
                    setActiveEditorNote(note);
                    setIsEditorOpen(true);
                  }}
                  className={`group px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-900/90 transition-colors cursor-pointer ${
                    note.pinned ? 'bg-amber-950/10' : ''
                  }`}
                >
                  {/* Left: Color dot, Icon, Title & Snippet */}
                  <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                    <div className="flex items-center gap-2 shrink-0 mt-0.5 sm:mt-0">
                      <span className={`w-2.5 h-2.5 rounded-full ${palette.dot}`} title={palette.name} />
                      <div
                        className={`w-7 h-7 rounded-lg flex items-center justify-center border ${palette.border} ${palette.bg} ${palette.text}`}
                      >
                        {isDoc ? (
                          <FileText className="w-3.5 h-3.5" />
                        ) : (
                          <StickyNote className="w-3.5 h-3.5" />
                        )}
                      </div>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-xs sm:text-sm font-semibold text-white group-hover:text-indigo-300 transition-colors truncate max-w-[260px] sm:max-w-sm">
                          {note.title || 'Untitled Note'}
                        </h3>
                        {note.pinned && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] font-semibold">
                            <Pin className="w-2.5 h-2.5 fill-current" />
                            <span>Pinned</span>
                          </span>
                        )}
                        <span className="text-[10px] font-mono uppercase text-slate-500">
                          {isDoc ? 'Doc' : 'Sticky'}
                        </span>
                      </div>

                      {plainPreview && (
                        <p className="text-xs text-slate-400 truncate mt-0.5 max-w-2xl">
                          {plainPreview}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Right: Linked contacts, tags, date & actions */}
                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pl-11 sm:pl-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {note.contactIds && note.contactIds.length > 0 && (
                        <div className="flex items-center -space-x-1 mr-1" title="Linked Contacts">
                          {note.contactIds.slice(0, 3).map(cid => {
                            const c = contacts.find(item => item.id === cid);
                            if (!c) return null;
                            return (
                              <div
                                key={cid}
                                className="w-4 h-4 rounded-full flex items-center justify-center text-[8px] font-bold text-white ring-1 ring-slate-900 shrink-0"
                                style={{ backgroundColor: c.avatarColor || '#3B82F6' }}
                                title={`${c.name} (${c.company || c.category})`}
                              >
                                {c.name[0]?.toUpperCase()}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {note.tags.slice(0, 2).map((tag, idx) => (
                        <span
                          key={idx}
                          className="px-1.5 py-0.5 rounded bg-slate-800/80 border border-slate-700/70 text-[10px] font-mono text-slate-300 truncate max-w-[90px]"
                        >
                          #{tag}
                        </span>
                      ))}
                      {note.tags.length > 2 && (
                        <span className="text-[10px] font-mono text-slate-500 tabular-nums">
                          +{note.tags.length - 2}
                        </span>
                      )}
                    </div>

                    {dateLabel && (
                      <span className="hidden md:inline text-[11px] font-mono text-slate-500 tabular-nums whitespace-nowrap">
                        {dateLabel}
                      </span>
                    )}

                    <div
                      className="flex items-center gap-1"
                      onClick={e => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => handleTogglePin(note.id)}
                        className={`p-1.5 rounded-lg transition-colors ${
                          note.pinned
                            ? 'text-amber-400 bg-amber-500/10'
                            : 'text-slate-400 hover:text-amber-400 hover:bg-slate-800'
                        }`}
                        title={note.pinned ? 'Unpin Note' : 'Pin Note to Top'}
                      >
                        <Pin className="w-3.5 h-3.5 fill-current" />
                      </button>

                      {onScheduleEventFromNote && (
                        <button
                          type="button"
                          onClick={() => handleConvertNoteToAppointment(note)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-300 hover:bg-slate-800 transition-colors"
                          title="Convert note into a scheduled calendar appointment"
                        >
                          <Calendar className="w-3.5 h-3.5" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setActiveEditorNote(note);
                          setIsEditorOpen(true);
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                        title="Open full editor"
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteNote(note.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800 transition-colors"
                        title="Delete Note"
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
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {filteredNotes.map(note => {
              const palette = STICKY_PALETTE.find(p => p.id === note.color) || STICKY_PALETTE[0];
              const isDoc = note.type === 'document';

              return (
                <div
                  key={note.id}
                  className={`group relative rounded-2xl border transition-all duration-200 flex flex-col justify-between overflow-hidden shadow-sm hover:shadow-lg ${
                    palette.bg
                  } ${palette.border} ${
                    note.pinned ? 'ring-1 ring-amber-400/60 dark:ring-amber-400/40' : ''
                  }`}
                  style={{ minHeight: isDoc ? '240px' : '200px' }}
                >
                  {/* Card Header */}
                  <div className={`px-3.5 py-2.5 flex items-center justify-between border-b ${palette.border} ${palette.header}`}>
                    <div className="flex items-center gap-2 truncate">
                      {isDoc ? (
                        <FileText className="w-3.5 h-3.5 shrink-0 opacity-80" />
                      ) : (
                        <StickyNote className="w-3.5 h-3.5 shrink-0 opacity-80" />
                      )}
                      <span className="text-xs font-bold truncate max-w-[140px]">
                        {note.title}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleTogglePin(note.id)}
                        className={`p-1 rounded-lg transition-colors ${
                          note.pinned
                            ? 'text-amber-500 dark:text-amber-300'
                            : 'opacity-40 hover:opacity-100 hover:text-amber-400'
                        }`}
                        title={note.pinned ? 'Unpin Note' : 'Pin Note to Top'}
                      >
                        <Pin className="w-3.5 h-3.5 fill-current" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteNote(note.id)}
                        className="p-1 rounded-lg opacity-40 hover:opacity-100 hover:text-red-500 transition-colors"
                        title="Delete Note"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Body Content */}
                  <div
                    onClick={() => {
                      setActiveEditorNote(note);
                      setIsEditorOpen(true);
                    }}
                    className={`p-3.5 flex-1 cursor-pointer overflow-hidden text-xs leading-relaxed ${palette.text}`}
                  >
                    {isDoc ? (
                      <div className="line-clamp-6 font-sans text-xs max-w-none">
                        <SafeRichTextViewer html={note.content} className="text-inherit" />
                      </div>
                    ) : (
                      <p className="whitespace-pre-wrap font-sans text-xs line-clamp-6">
                        {note.content}
                      </p>
                    )}
                  </div>

                  {/* Card Footer Toolbar */}
                  <div className={`px-3.5 py-2 border-t ${palette.border} bg-black/10 flex items-center justify-between gap-2 text-[10px]`}>
                    <div className="flex items-center gap-1 overflow-hidden">
                      {note.contactIds && note.contactIds.length > 0 && (
                        <div className="flex items-center -space-x-1 mr-1" title="Linked Contacts">
                          {note.contactIds.slice(0, 3).map(cid => {
                            const c = contacts.find(item => item.id === cid);
                            if (!c) return null;
                            return (
                              <div
                                key={cid}
                                className="w-4 h-4 rounded-full flex items-center justify-center text-[8px] font-bold text-white ring-1 ring-slate-900 shrink-0"
                                style={{ backgroundColor: c.avatarColor || '#3B82F6' }}
                                title={`${c.name} (${c.company || c.category})`}
                              >
                                {c.name[0]?.toUpperCase()}
                              </div>
                            );
                          })}
                        </div>
                      )}
                      {note.tags.map((tag, idx) => (
                        <span
                          key={idx}
                          className="px-1.5 py-0.2 rounded bg-black/20 text-[9px] font-mono truncate max-w-[80px]"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {/* Schedule as Calendar Appointment */}
                      {onScheduleEventFromNote && (
                        <button
                          type="button"
                          onClick={() => handleConvertNoteToAppointment(note)}
                          className="p-1 rounded-md bg-black/20 hover:bg-indigo-600 hover:text-white transition-colors"
                          title="Convert note into a scheduled calendar appointment"
                        >
                          <Calendar className="w-3 h-3" />
                        </button>
                      )}

                      {/* Open Full Screen / Edit */}
                      <button
                        type="button"
                        onClick={() => {
                          setActiveEditorNote(note);
                          setIsEditorOpen(true);
                        }}
                        className="p-1 rounded-md bg-black/20 hover:bg-black/40 transition-colors"
                        title="Open full editor"
                      >
                        <Maximize2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Full Modal Note / Sticky Editor */}
      {isEditorOpen && activeEditorNote && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-xs animate-fade-in">
          <div className="relative w-full max-w-3xl bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between gap-3 bg-slate-950/60">
              <div className="flex items-center gap-2.5 flex-1 min-w-0">
                {activeEditorNote.type === 'document' ? (
                  <FileText className="w-4 h-4 text-indigo-400 shrink-0" />
                ) : (
                  <StickyNote className="w-4 h-4 text-amber-400 shrink-0" />
                )}
                <input
                  type="text"
                  value={activeEditorNote.title}
                  onChange={e =>
                    setActiveEditorNote({ ...activeEditorNote, title: e.target.value })
                  }
                  className="bg-transparent text-sm sm:text-base font-bold text-white border-b border-transparent hover:border-slate-700 focus:border-indigo-500 focus:outline-none w-full"
                  placeholder="Note Title"
                />
              </div>

              {/* Color picker */}
              <div className="flex items-center gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800">
                {STICKY_PALETTE.map(p => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() =>
                      setActiveEditorNote({ ...activeEditorNote, color: p.id })
                    }
                    title={p.name}
                    className={`w-4 h-4 rounded-full transition-transform ${p.dot} ${
                      activeEditorNote.color === p.id ? 'ring-2 ring-white scale-110' : 'opacity-70 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  handleSaveNote(activeEditorNote);
                  setIsEditorOpen(false);
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Editor Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
              {activeEditorNote.type === 'document' ? (
                <RichTextEditor
                  value={activeEditorNote.content}
                  onChange={val =>
                    setActiveEditorNote({ ...activeEditorNote, content: val })
                  }
                  placeholder="Draft rich agenda, decisions, notes..."
                  minHeight="350px"
                />
              ) : (
                <textarea
                  rows={12}
                  value={activeEditorNote.content}
                  onChange={e =>
                    setActiveEditorNote({ ...activeEditorNote, content: e.target.value })
                  }
                  placeholder="Type note content..."
                  className="w-full p-4 text-sm bg-slate-950 border border-slate-800 rounded-xl text-slate-100 focus:outline-none focus:border-amber-500 font-sans leading-relaxed resize-none"
                />
              )}

              {/* Tags Editor */}
              <div className="flex items-center gap-2 pt-2 border-t border-slate-800">
                <Tag className="w-3.5 h-3.5 text-slate-500" />
                <span className="text-xs text-slate-400">Tags (comma-separated):</span>
                <input
                  type="text"
                  value={activeEditorNote.tags.join(', ')}
                  onChange={e => {
                    const parsed = e.target.value
                      .split(',')
                      .map(t => t.trim())
                      .filter(Boolean);
                    setActiveEditorNote({ ...activeEditorNote, tags: parsed });
                  }}
                  className="flex-1 px-3 py-1 text-xs bg-slate-950 border border-slate-800 rounded-lg text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                  placeholder="Meeting, Work, Personal"
                />
              </div>

              {/* Linked Contacts Selector */}
              {contacts.length > 0 && (
                <div className="pt-2 border-t border-slate-800 space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span className="flex items-center gap-1.5 font-medium">
                      <Users className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Linked Contacts</span>
                    </span>
                    <span className="text-[10px] text-slate-500">
                      {activeEditorNote.contactIds?.length || 0} linked
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto p-1.5 bg-slate-950/60 rounded-xl border border-slate-800">
                    {contacts.map(c => {
                      const isLinked = activeEditorNote.contactIds?.includes(c.id);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            const current = activeEditorNote.contactIds || [];
                            const next = isLinked
                              ? current.filter(id => id !== c.id)
                              : [...current, c.id];
                            setActiveEditorNote({ ...activeEditorNote, contactIds: next });
                          }}
                          className={`flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs font-medium border transition-all ${
                            isLinked
                              ? 'bg-cyan-950/60 text-cyan-300 border-cyan-500/80 ring-1 ring-cyan-500/30'
                              : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
                          }`}
                        >
                          <div
                            className="w-3.5 h-3.5 rounded-full flex items-center justify-center text-[8px] font-bold text-white shrink-0"
                            style={{ backgroundColor: c.avatarColor || '#3B82F6' }}
                          >
                            {c.name[0]?.toUpperCase()}
                          </div>
                          <span>{c.name}</span>
                          {isLinked && <Check className="w-3 h-3 text-cyan-400" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer Bar */}
            <div className="px-5 py-3 border-t border-slate-800 bg-slate-950/60 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const nextType = activeEditorNote.type === 'sticky' ? 'document' : 'sticky';
                    setActiveEditorNote({ ...activeEditorNote, type: nextType });
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-750 text-slate-300 font-medium"
                >
                  Convert to {activeEditorNote.type === 'sticky' ? 'Rich Document' : 'Sticky Note'}
                </button>

                {onScheduleEventFromNote && (
                  <button
                    type="button"
                    onClick={() => {
                      handleConvertNoteToAppointment(activeEditorNote);
                      setIsEditorOpen(false);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-indigo-600/30 hover:bg-indigo-600 text-indigo-200 hover:text-white border border-indigo-500/50 flex items-center gap-1.5"
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Create Calendar Appointment</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditorOpen(false)}
                  className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleSaveNote(activeEditorNote);
                    setIsEditorOpen(false);
                  }}
                  className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold shadow-sm"
                >
                  Save & Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(pendingLocalDeleteNote)}
        title="Delete Note?"
        itemName={pendingLocalDeleteNote?.title || 'Untitled Note'}
        message="Are you sure you want to delete this note?"
        confirmLabel="Delete Note"
        onCancel={() => setPendingLocalDeleteNote(null)}
        onConfirm={async () => {
          if (pendingLocalDeleteNote) {
            await executeLocalDeleteNote(pendingLocalDeleteNote.id);
          }
          setPendingLocalDeleteNote(null);
        }}
      />
    </div>
  );
};
