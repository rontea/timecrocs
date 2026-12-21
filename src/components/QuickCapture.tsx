import React, { useState, useEffect, useRef } from 'react';
import { Sparkles, Plus, CornerDownLeft, Tag as TagIcon, ChevronDown, Check, Bot } from 'lucide-react';
import { parseNaturalLanguageInput } from '../utils/naturalLanguage.js';
import { CustomTag, CalendarEvent, TaskItem } from '../types/index.js';

interface QuickCaptureProps {
  tags: CustomTag[];
  onAddEvent: (event: Partial<CalendarEvent>) => void;
  onAddTask: (task: Partial<TaskItem>) => void;
  onOpenAiScheduler?: (prefillText?: string) => void;
}

function loadHiddenQuickTagIds(): string[] {
  try {
    const raw = localStorage.getItem('chronos_hidden_quick_tag_ids');
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const QuickCapture: React.FC<QuickCaptureProps> = ({ tags, onAddEvent, onAddTask, onOpenAiScheduler }) => {
  const [input, setInput] = useState('');
  const [isTagMenuOpen, setIsTagMenuOpen] = useState(false);
  const [hiddenTagIds, setHiddenTagIds] = useState<string[]>(loadHiddenQuickTagIds);
  const tagMenuRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleSync = (e: any) => {
      if (Array.isArray(e?.detail)) {
        setHiddenTagIds(e.detail);
      } else {
        setHiddenTagIds(loadHiddenQuickTagIds());
      }
    };
    window.addEventListener('chronos_quick_tags_changed', handleSync);
    window.addEventListener('storage', handleSync);
    return () => {
      window.removeEventListener('chronos_quick_tags_changed', handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, []);

  useEffect(() => {
    if (!isTagMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (tagMenuRef.current && !tagMenuRef.current.contains(e.target as Node)) {
        setIsTagMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsTagMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isTagMenuOpen]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;

    const availableTagNames = tags.map(t => t.name);
    const parsed = parseNaturalLanguageInput(input, availableTagNames);

    // Find all matching tag IDs
    const matchedTagIds: string[] = [];
    const queries = parsed.tagQueries && parsed.tagQueries.length > 0 
      ? parsed.tagQueries 
      : (parsed.tagQuery ? [parsed.tagQuery] : []);

    for (const q of queries) {
      const qLower = q.toLowerCase().trim();
      // 1. Exact match (case-insensitive)
      let matchedTag = tags.find(t => t.name.toLowerCase() === qLower);
      // 2. Starts with (e.g., "personal" matching "Personal")
      if (!matchedTag) {
        matchedTag = tags.find(t => t.name.toLowerCase().startsWith(qLower));
      }
      // 3. Substring match
      if (!matchedTag) {
        matchedTag = tags.find(t => t.name.toLowerCase().includes(qLower));
      }

      if (matchedTag && !matchedTagIds.includes(matchedTag.id)) {
        matchedTagIds.push(matchedTag.id);
      }
    }

    // Determine primary priority from matched tags if available
    const primaryTag = matchedTagIds.length > 0 ? tags.find(t => t.id === matchedTagIds[0]) : undefined;
    const determinedPriority = primaryTag?.priority || 'medium';

    if (parsed.isTask) {
      onAddTask({
        title: parsed.title,
        dueDate: parsed.startTime.toISOString(),
        tagId: matchedTagIds[0] || undefined,
        priority: determinedPriority,
        status: 'todo'
      });
    } else {
      onAddEvent({
        title: parsed.title,
        startTime: parsed.startTime.toISOString(),
        endTime: parsed.endTime.toISOString(),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        status: 'scheduled',
        tagIds: matchedTagIds
      });
    }

    setInput('');
  };

  const isTagIncluded = (tagName: string) =>
    input.toLowerCase().includes(`#${tagName.toLowerCase()}`);

  const handleTagSelect = (tagName: string) => {
    setInput(prev => {
      if (prev.toLowerCase().includes(`#${tagName.toLowerCase()}`)) {
        const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return prev.replace(new RegExp(`\\s*#${escaped}`, 'gi'), '').trim();
      }
      return prev ? `${prev.trim()} #${tagName} ` : `#${tagName} `;
    });
    setIsTagMenuOpen(false);
    setTimeout(() => inputRef.current?.focus(), 20);
  };

  // Sort tags so 'Personal' is first and filter out any tags hidden from Quick Bar in Settings
  const displayTags = [...tags]
    .filter(t => !hiddenTagIds.includes(t.id))
    .sort((a, b) => {
      if (a.name.toLowerCase() === 'personal') return -1;
      if (b.name.toLowerCase() === 'personal') return 1;
      return 0;
    });

  const activeTagsInInput = displayTags.filter(t => isTagIncluded(t.name));

  return (
    <div className="w-full bg-slate-900/60 border-b border-slate-800/80 px-4 sm:px-6 py-2.5 transition-colors">
      <div className="w-full px-4 sm:px-6 lg:px-8 flex items-center gap-2.5">
        <form onSubmit={handleSubmit} className="flex-1 flex items-center gap-2 min-w-0">
          <div className="flex items-center justify-center w-7 h-7 rounded-lg bg-indigo-950/70 border border-indigo-800/60 text-indigo-400 shrink-0">
            <Sparkles className="w-3.5 h-3.5" />
          </div>

          <div className="relative flex-1 min-w-0">
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Quick Capture: type appointment or task (e.g. 'Gym workout tomorrow at 7am #Personal' or 'Buy groceries #personal')"
              className="w-full pl-3 pr-16 py-1.5 text-xs bg-slate-900/90 text-slate-100 placeholder-slate-500 rounded-lg border border-slate-800 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/50 transition-all font-sans"
            />
            {input.trim() && (
              <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1 text-[10px] text-slate-400 bg-slate-800 px-1.5 py-0.5 rounded border border-slate-700 pointer-events-none">
                <span>Enter</span>
                <CornerDownLeft className="w-2.5 h-2.5" />
              </div>
            )}
          </div>

          {/* Quick Tag Dropdown */}
          {displayTags.length > 0 && (
            <div className="relative shrink-0" ref={tagMenuRef}>
              <button
                type="button"
                onClick={() => setIsTagMenuOpen(prev => !prev)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  activeTagsInInput.length > 0 || isTagMenuOpen
                    ? 'bg-indigo-950/70 border-indigo-500/60 text-indigo-200'
                    : 'bg-slate-900/90 hover:bg-slate-800 border-slate-800 hover:border-slate-700 text-slate-300'
                }`}
                title="Insert a Quick Tag into Quick Capture"
                aria-expanded={isTagMenuOpen}
                aria-haspopup="listbox"
              >
                {activeTagsInInput.length === 1 ? (
                  <>
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: activeTagsInInput[0].color }}
                    />
                    <span className="max-w-[110px] truncate">#{activeTagsInInput[0].name}</span>
                  </>
                ) : (
                  <>
                    <TagIcon className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                    <span className="hidden sm:inline">
                      {activeTagsInInput.length > 1
                        ? `Quick Tags (${activeTagsInInput.length})`
                        : 'Quick Tag'}
                    </span>
                  </>
                )}
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                    isTagMenuOpen ? 'rotate-180 text-indigo-300' : ''
                  }`}
                />
              </button>

              {isTagMenuOpen && (
                <div
                  role="listbox"
                  className="absolute right-0 top-full mt-1.5 w-64 rounded-xl bg-slate-900 border border-slate-800 shadow-2xl shadow-black/70 py-1.5 z-50"
                >
                  <div className="px-3 py-1.5 border-b border-slate-800/80 flex items-center justify-between">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400">
                      Quick Tags ({displayTags.length})
                    </span>
                    <span className="text-[10px] text-slate-500">Click to toggle</span>
                  </div>

                  <div className="max-h-64 overflow-y-auto py-1">
                    {displayTags.map(t => {
                      const selected = isTagIncluded(t.name);
                      return (
                        <button
                          key={t.id}
                          type="button"
                          role="option"
                          aria-selected={selected}
                          onClick={() => handleTagSelect(t.name)}
                          className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                            selected
                              ? 'bg-indigo-600/20 text-indigo-200'
                              : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: t.color }}
                            />
                            <span className="font-medium truncate">#{t.name}</span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-[10px] font-mono uppercase text-slate-500">
                              {t.priority}
                            </span>
                            {selected && <Check className="w-3.5 h-3.5 text-indigo-400" />}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={!input.trim()}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 shadow-sm cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Capture</span>
          </button>

          {onOpenAiScheduler && (
            <button
              type="button"
              onClick={() => {
                const text = input.trim();
                onOpenAiScheduler(text || undefined);
                if (text) setInput('');
              }}
              title="Open AI Schedule Assistant (Ctrl/Cmd + J)"
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-indigo-300 hover:text-white border border-slate-800 hover:border-indigo-500/50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Bot className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Ask AI</span>
            </button>
          )}
        </form>
      </div>
    </div>
  );
};
