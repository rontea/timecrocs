import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Send,
  RotateCcw,
  Calendar,
  Kanban,
  FolderKanban,
  Target,
  Timer,
  Cake,
  CreditCard,
  StickyNote,
  ArrowUpRight,
  Loader2,
  Bot,
  AlertCircle
} from 'lucide-react';
import {
  ChatUiMessage,
  ExecutedSchedulingAction,
  GeminiContent,
  SchedulerActionHandlers,
  WorkspaceSnapshotInput,
  sendSchedulerMessage
} from '../utils/aiSchedulerClient.js';
import type { ActiveTab } from './Header.js';
import { playSound } from '../utils/sound.js';

interface AiSchedulerChatProps {
  isOpen: boolean;
  onClose: () => void;
  userUid: string | null;
  selectedTimezone: string;
  soundEnabled: boolean;
  prefillPrompt?: string | null;
  onClearPrefillPrompt?: () => void;
  getLatestSnapshot: () => WorkspaceSnapshotInput;
  handlers: SchedulerActionHandlers;
}

const STARTER_PROMPTS = [
  {
    label: "Check today's & tomorrow's schedule",
    prompt: "What is on my schedule for today and tomorrow, and when am I free?"
  },
  {
    label: 'Book a meeting in an open slot',
    prompt: 'Find a free 45-minute slot tomorrow afternoon and schedule a Project Sync meeting.'
  },
  {
    label: 'Plan a project with tasks',
    prompt: 'Create a new project starting today due in 2 weeks with 2 work chunks and initial scheduled tasks.'
  },
  {
    label: 'Start a focus timer & Kanban task',
    prompt: 'Start a 25-minute focus timer and add a high-priority Kanban task to review my inbox today.'
  }
];

function getEntityIcon(entityType: ExecutedSchedulingAction['entityType']) {
  switch (entityType) {
    case 'event':
      return <Calendar className="w-3.5 h-3.5 text-indigo-400 shrink-0" />;
    case 'task':
      return <Kanban className="w-3.5 h-3.5 text-sky-400 shrink-0" />;
    case 'project':
    case 'work_chunk':
    case 'project_task':
      return <FolderKanban className="w-3.5 h-3.5 text-violet-400 shrink-0" />;
    case 'monthly_goal':
      return <Target className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;
    case 'timer':
      return <Timer className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
    case 'birthday':
      return <Cake className="w-3.5 h-3.5 text-pink-400 shrink-0" />;
    case 'subscription':
      return <CreditCard className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;
    case 'note':
      return <StickyNote className="w-3.5 h-3.5 text-yellow-400 shrink-0" />;
    default:
      return <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />;
  }
}

function getActionVerbLabel(action: ExecutedSchedulingAction['action']): string {
  switch (action) {
    case 'created':
      return 'Scheduled';
    case 'updated':
      return 'Updated';
    case 'deleted':
      return 'Archived';
    case 'navigated':
      return 'Opened';
    case 'cancelled':
      return 'Cancelled';
  }
}

function renderFormattedText(text: string): React.ReactNode {
  const lines = text.split('\n');
  const elements: React.ReactNode[] = [];

  const renderInline = (line: string, keyPrefix: string): React.ReactNode[] => {
    const tokens = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return tokens.map((tok, i) => {
      if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
        return (
          <strong key={`${keyPrefix}-b-${i}`} className="font-semibold text-white">
            {tok.slice(2, -2)}
          </strong>
        );
      }
      if (tok.startsWith('`') && tok.endsWith('`') && tok.length > 2) {
        return (
          <code
            key={`${keyPrefix}-c-${i}`}
            className="px-1 py-0.5 rounded bg-slate-800 text-indigo-200 font-mono text-[11px]"
          >
            {tok.slice(1, -1)}
          </code>
        );
      }
      return <React.Fragment key={`${keyPrefix}-t-${i}`}>{tok}</React.Fragment>;
    });
  };

  lines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      elements.push(<div key={`sp-${idx}`} className="h-2" />);
      return;
    }

    if (trimmed.startsWith('### ') || trimmed.startsWith('## ')) {
      const heading = trimmed.replace(/^#{2,3}\s+/, '');
      elements.push(
        <div key={`h-${idx}`} className="font-semibold text-slate-100 mt-1.5 mb-0.5">
          {renderInline(heading, `h-${idx}`)}
        </div>
      );
      return;
    }

    const bulletMatch = trimmed.match(/^[-*]\s+(.*)$/);
    if (bulletMatch) {
      elements.push(
        <div key={`li-${idx}`} className="flex items-start gap-2 pl-1">
          <span className="text-indigo-400 select-none mt-0.5">•</span>
          <span className="flex-1">{renderInline(bulletMatch[1], `li-${idx}`)}</span>
        </div>
      );
      return;
    }

    const numMatch = trimmed.match(/^(\d+\.)\s+(.*)$/);
    if (numMatch) {
      elements.push(
        <div key={`ol-${idx}`} className="flex items-start gap-2 pl-1">
          <span className="text-indigo-300 font-mono text-[11px] tabular-nums mt-0.5">
            {numMatch[1]}
          </span>
          <span className="flex-1">{renderInline(numMatch[2], `ol-${idx}`)}</span>
        </div>
      );
      return;
    }

    elements.push(
      <p key={`p-${idx}`} className="leading-relaxed">
        {renderInline(rawLine, `p-${idx}`)}
      </p>
    );
  });

  return <div className="space-y-1 text-[13px] text-slate-200">{elements}</div>;
}

function getStorageKey(uid: string | null): string {
  return `chronos_ai_scheduler_chat_v1_${uid || 'anon'}`;
}

function isPlainUserTurn(turn: GeminiContent | undefined): boolean {
  if (!turn || turn.role !== 'user' || !Array.isArray(turn.parts) || turn.parts.length === 0) {
    return false;
  }
  const hasText = turn.parts.some((p) => typeof p?.text === 'string' && p.text.trim().length > 0);
  const hasFuncResp = turn.parts.some((p) => Boolean(p?.functionResponse));
  return hasText && !hasFuncResp;
}

function trimGeminiHistory(raw: unknown, maxItems = 40): GeminiContent[] {
  if (!Array.isArray(raw)) return [];
  const valid = raw.filter(
    (item): item is GeminiContent =>
      Boolean(item) &&
      typeof item === 'object' &&
      ((item as GeminiContent).role === 'user' || (item as GeminiContent).role === 'model') &&
      Array.isArray((item as GeminiContent).parts) &&
      (item as GeminiContent).parts.length > 0
  );
  const sliced = valid.length > maxItems ? valid.slice(-maxItems) : [...valid];
  while (sliced.length > 0 && !isPlainUserTurn(sliced[0])) {
    sliced.shift();
  }
  return sliced;
}

export const AiSchedulerChat: React.FC<AiSchedulerChatProps> = ({
  isOpen,
  onClose,
  userUid,
  selectedTimezone,
  soundEnabled,
  prefillPrompt,
  onClearPrefillPrompt,
  getLatestSnapshot,
  handlers
}) => {
  const [messages, setMessages] = useState<ChatUiMessage[]>([]);
  const [geminiContents, setGeminiContents] = useState<GeminiContent[]>([]);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);

  const hydratedUidRef = useRef<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const handlersRef = useRef<SchedulerActionHandlers>(handlers);
  handlersRef.current = handlers;
  const getLatestSnapshotRef = useRef(getLatestSnapshot);
  getLatestSnapshotRef.current = getLatestSnapshot;

  // Hydrate persisted conversation per authenticated user
  useEffect(() => {
    const key = getStorageKey(userUid);
    if (hydratedUidRef.current === key) return;
    hydratedUidRef.current = key;
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          messages?: ChatUiMessage[];
          geminiContents?: GeminiContent[];
        };
        if (Array.isArray(parsed.messages)) setMessages(parsed.messages);
        if (Array.isArray(parsed.geminiContents)) {
          setGeminiContents(trimGeminiHistory(parsed.geminiContents));
        }
      } else {
        setMessages([]);
        setGeminiContents([]);
      }
    } catch {
      setMessages([]);
      setGeminiContents([]);
    }
  }, [userUid]);

  // Save conversation updates to localStorage
  useEffect(() => {
    const key = getStorageKey(userUid);
    try {
      const trimmedMsgs = messages.slice(-40);
      const trimmedContents = trimGeminiHistory(geminiContents, 40);
      localStorage.setItem(
        key,
        JSON.stringify({ messages: trimmedMsgs, geminiContents: trimmedContents })
      );
    } catch {
      // ignore quota errors
    }
  }, [messages, geminiContents, userUid]);

  // Focus input when opened
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [isOpen]);

  // Apply prefilled prompt from QuickCapture or other entry points
  useEffect(() => {
    if (isOpen && prefillPrompt && prefillPrompt.trim()) {
      setInput(prefillPrompt);
      onClearPrefillPrompt?.();
      setTimeout(() => inputRef.current?.focus(), 80);
    }
  }, [isOpen, prefillPrompt, onClearPrefillPrompt]);

  // Auto-scroll to latest message
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isSending, isOpen]);

  // Escape key closes drawer
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const handleSend = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || isSending) return;

    const userMsg: ChatUiMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      text,
      timestamp: new Date().toISOString()
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!overrideText) {
      setInput('');
    }
    setIsSending(true);

    try {
      const result = await sendSchedulerMessage({
        userText: text,
        priorContents: trimGeminiHistory(geminiContents, 40),
        getLatestSnapshot: () => getLatestSnapshotRef.current(),
        handlers: handlersRef.current,
        getHandlers: () => handlersRef.current
      });

      const assistantMsg: ChatUiMessage = {
        id: `msg-a-${Date.now()}`,
        role: 'assistant',
        text: result.assistantText,
        timestamp: new Date().toISOString(),
        actions: result.actions.length > 0 ? result.actions : undefined
      };

      setMessages((prev) => [...prev, assistantMsg]);
      setGeminiContents(trimGeminiHistory(result.updatedContents, 40));

      if (soundEnabled && result.actions.length > 0) {
        playSound('crystal_pulse');
      }
    } catch (err) {
      const errorText = err instanceof Error ? err.message : 'Unable to reach AI Scheduler.';
      setMessages((prev) => [
        ...prev,
        {
          id: `msg-e-${Date.now()}`,
          role: 'error',
          text: errorText,
          timestamp: new Date().toISOString()
        }
      ]);
    } finally {
      setIsSending(false);
    }
  };

  const handleClearChat = () => {
    setMessages([]);
    setGeminiContents([]);
    try {
      localStorage.removeItem(getStorageKey(userUid));
    } catch {}
    setTimeout(() => inputRef.current?.focus(), 40);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="AI Schedule Assistant"
    >
      {/* Subtle backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
      />

      {/* Slide-over drawer */}
      <aside className="relative z-10 w-full sm:w-[440px] lg:w-[480px] h-full bg-slate-950 border-l border-slate-800 shadow-2xl shadow-black/70 flex flex-col">
        {/* Drawer Header */}
        <div className="px-4 py-3.5 border-b border-slate-800/80 flex items-center justify-between gap-3 shrink-0 bg-slate-950">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center text-indigo-400 shrink-0">
              <Bot className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-white truncate">
                AI Schedule Assistant
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                <span>{selectedTimezone}</span>
                <span aria-hidden="true"> · </span>
                <span>Calendar, Tasks, Projects &amp; Timers</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleClearChat}
                disabled={isSending}
                title="Start new conversation"
                className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:text-white bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>New Chat</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              title="Close assistant (Esc)"
              className="p-2 text-slate-400 hover:text-white bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Message Stream */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col justify-between py-2 space-y-6">
              <div className="space-y-3">
                <p className="text-sm font-medium text-slate-200">
                  Schedule anything across your workspace with natural language.
                </p>
                <p className="text-xs text-slate-400 leading-relaxed">
                  I can inspect your live calendar for conflicts, book or reschedule appointments, add Kanban tasks, scaffold projects with work chunks, set monthly goals, start timers, or track birthdays and subscriptions.
                </p>
              </div>

              <div className="space-y-2">
                <div className="text-[11px] font-medium text-slate-400">
                  Try asking
                </div>
                <div className="space-y-2">
                  {STARTER_PROMPTS.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => void handleSend(item.prompt)}
                      className="w-full text-left px-3.5 py-2.5 rounded-xl bg-slate-900/90 hover:bg-slate-900 border border-slate-800 hover:border-indigo-500/50 transition-colors cursor-pointer group"
                    >
                      <div className="text-xs font-medium text-slate-200 group-hover:text-white">
                        {item.label}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">
                        {item.prompt}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <>
              {messages.map((msg) => {
                if (msg.role === 'user') {
                  return (
                    <div key={msg.id} className="flex justify-end">
                      <div className="max-w-[85%] rounded-xl bg-indigo-600 text-white px-3.5 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap">
                        {msg.text}
                      </div>
                    </div>
                  );
                }

                if (msg.role === 'error') {
                  return (
                    <div key={msg.id} className="flex justify-start">
                      <div className="max-w-[92%] rounded-xl bg-red-950/60 border border-red-800/70 px-3.5 py-2.5 text-xs text-red-200 flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                        <div className="space-y-1">
                          <div className="font-semibold text-red-100">Scheduling request failed</div>
                          <div className="text-red-200/90 leading-relaxed">{msg.text}</div>
                        </div>
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={msg.id} className="flex justify-start">
                    <div className="max-w-[92%] space-y-2">
                      <div className="rounded-xl bg-slate-900 border border-slate-800 px-3.5 py-2.5">
                        {renderFormattedText(msg.text)}
                      </div>

                      {msg.actions && msg.actions.length > 0 && (
                        <div className="space-y-1.5">
                          {msg.actions.map((act) => (
                            <div
                              key={act.id}
                              className="flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg bg-slate-900/70 border border-slate-800/90"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                {getEntityIcon(act.entityType)}
                                <div className="min-w-0">
                                  <div className="text-xs font-medium text-slate-100 truncate">
                                    {act.title}
                                  </div>
                                  <div className="text-[11px] text-slate-400 truncate">
                                    <span>{getActionVerbLabel(act.action)}</span>
                                    <span aria-hidden="true"> · </span>
                                    <span>{act.summary}</span>
                                  </div>
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() => handlers.onNavigateTab(act.targetTab as ActiveTab)}
                                className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-indigo-300 hover:text-white bg-slate-800 hover:bg-indigo-600 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <span>View</span>
                                <ArrowUpRight className="w-3 h-3" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {isSending && (
                <div className="flex justify-start">
                  <div className="rounded-xl bg-slate-900 border border-slate-800 px-3.5 py-2.5 flex items-center gap-2 text-xs text-slate-300">
                    <Loader2 className="w-3.5 h-3.5 text-indigo-400 animate-spin shrink-0" />
                    <span>Checking schedule and updating workspace...</span>
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </>
          )}
        </div>

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend();
          }}
          className="p-3.5 border-t border-slate-800/80 bg-slate-950 shrink-0 space-y-2"
        >
          <div className="flex items-end gap-2">
            <textarea
              ref={inputRef}
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={isSending}
              placeholder="Ask to schedule an event, task, project, goal, or timer..."
              className="flex-1 resize-none rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/40 disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={isSending || !input.trim()}
              className="flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isSending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>Send</span>
            </button>
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-500 px-0.5">
            <span>Enter to send · Shift+Enter for new line</span>
            <span>Esc to close</span>
          </div>
        </form>
      </aside>
    </div>
  );
};
