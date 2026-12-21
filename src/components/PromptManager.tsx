import React, { useState } from 'react';
import {
  Sparkles,
  Copy,
  Check,
  Plus,
  Play,
  Trash2,
  Tag,
  Terminal,
  Send,
  BookOpen,
  Layers,
  ExternalLink,
  Bot,
  Zap,
  Globe,
  Share2,
  HelpCircle,
  CheckCircle2
} from 'lucide-react';
import { PromptItem } from '../types/index.js';
import { playSound } from '../utils/sound.js';
import { authFetch } from '../firebase/authFetch.js';

interface PromptManagerProps {
  prompts: PromptItem[];
  onSavePrompt: (prompt: PromptItem) => void;
  onDeletePrompt: (id: string) => void;
}

export const PromptManager: React.FC<PromptManagerProps> = ({
  prompts,
  onSavePrompt,
  onDeletePrompt
}) => {
  const [selectedPrompt, setSelectedPrompt] = useState<PromptItem | null>(prompts[0] || null);
  const [systemPrompt, setSystemPrompt] = useState<string>(
    prompts[0]?.systemPrompt || 'You are an executive assistant specializing in calendar scheduling, agenda synthesis, and action-item tracking.'
  );
  const [userTest, setUserTest] = useState<string>(
    prompts[0]?.userTest || 'Event: Q3 Review Meeting\nNotes: Discussed launch delays and marketing budget adjustments.'
  );
  const [resultOutput, setResultOutput] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [titleInput, setTitleInput] = useState<string>(prompts[0]?.title || 'Custom Prompt Workflow');
  const [categoryInput, setCategoryInput] = useState<string>(prompts[0]?.category || 'Productivity');
  const [mobileTab, setMobileTab] = useState<'editor' | 'library'>('editor');

  // Copilot Free User Connection State
  const [executionEngine, setExecutionEngine] = useState<'copilot' | 'gemini'>('copilot');
  const [copilotUrl] = useState<string>('https://copilot.microsoft.com');
  const [copilotFormat, setCopilotFormat] = useState<'combined' | 'system_first'>('combined');
  const [statusMessage, setStatusMessage] = useState<string>('');

  const handleSelectPrompt = (p: PromptItem) => {
    setSelectedPrompt(p);
    setSystemPrompt(p.systemPrompt);
    setUserTest(p.userTest);
    setTitleInput(p.title);
    setCategoryInput(p.category);
    setResultOutput('');
    setMobileTab('editor');
  };

  // Build ready-to-paste prompt formatted for Microsoft Copilot (Free)
  const getCopilotFormattedPrompt = (): string => {
    if (copilotFormat === 'combined') {
      return `[SYSTEM INSTRUCTIONS / ROLE]:\n${systemPrompt.trim()}\n\n[USER TASK & INPUT]:\n${userTest.trim()}\n\nPlease execute the task following the guidelines and instructions provided above.`;
    }
    return `${systemPrompt.trim()}\n\nTask: ${userTest.trim()}`;
  };

  // Launch Copilot in popup or new tab with prompt ready on clipboard
  const handleOpenInCopilot = () => {
    const fullPrompt = getCopilotFormattedPrompt();
    navigator.clipboard.writeText(fullPrompt);
    setCopiedId('copilot-launched');
    playSound('executive_alert');

    // Encode text as URL param for Copilot Web if supported
    const copilotTarget = `https://copilot.microsoft.com/?q=${encodeURIComponent(fullPrompt.slice(0, 1000))}`;

    const width = 640;
    const height = 750;
    const left = window.screenX + (window.outerWidth - width) / 2;
    const top = window.screenY + (window.outerHeight - height) / 2;

    const popup = window.open(
      copilotTarget,
      'copilot_free_window',
      `width=${width},height=${height},left=${left},top=${top},status=no,resizable=yes`
    );

    if (!popup) {
      window.open('https://copilot.microsoft.com', '_blank');
    }

    setStatusMessage('Prompt copied to clipboard! Copilot Free opened in window.');
    setTimeout(() => setCopiedId(null), 3000);
  };

  const handleRunTest = async () => {
    if (executionEngine === 'copilot') {
      handleOpenInCopilot();
      return;
    }

    if (!systemPrompt.trim() && !userTest.trim()) return;

    setIsLoading(true);
    setResultOutput('');

    try {
      const response = await authFetch('/api/prompt/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ systemPrompt, userTest })
      });

      const data = await response.json();
      if (data.error) {
        setResultOutput(`Error: ${data.error}`);
      } else {
        setResultOutput(data.result);
        playSound('soft_bell');
      }
    } catch (err: any) {
      setResultOutput(`Execution failed: ${err.message}`);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyText = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    playSound('subtle_click');
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleSaveToLibrary = () => {
    const newPrompt: PromptItem = {
      id: selectedPrompt ? selectedPrompt.id : `prm-${Date.now()}`,
      title: titleInput || 'Untitled Prompt',
      systemPrompt,
      userTest,
      category: categoryInput || 'General',
      tags: ['Custom', categoryInput || 'General', executionEngine === 'copilot' ? 'Copilot' : 'Gemini'],
      usageCount: selectedPrompt ? selectedPrompt.usageCount + 1 : 1,
      favorite: selectedPrompt ? selectedPrompt.favorite : false,
      createdAt: selectedPrompt ? selectedPrompt.createdAt : new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    onSavePrompt(newPrompt);
    setSelectedPrompt(newPrompt);
    playSound('subtle_click');
    setStatusMessage('Prompt saved to template library.');
    setTimeout(() => setStatusMessage(''), 2500);
  };

  const filteredPrompts = prompts.filter(p =>
    p.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    p.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
    p.tags.some(t => t.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  return (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100 overflow-hidden">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 bg-slate-900/80 border-b border-slate-800 shrink-0 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500/20 via-sky-500/20 to-purple-500/20 border border-indigo-500/40 flex items-center justify-center text-indigo-400 shadow-sm shrink-0">
            <Bot className="w-5 h-5 text-sky-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm sm:text-base font-bold text-white">Prompt Studio & Template Library</h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-sky-950 text-sky-300 border border-sky-800 flex items-center gap-1">
                <Globe className="w-2.5 h-2.5 text-sky-400" />
                <span>Copilot Connected (Free)</span>
              </span>
            </div>
            <p className="text-[11px] text-slate-400 hidden sm:block">
              Craft, format, and execute prompts seamlessly with Microsoft Copilot (Free Web) and Gemini AI.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Mobile Tab Switcher */}
          <div className="lg:hidden flex items-center p-0.5 rounded-lg bg-slate-900 border border-slate-800">
            <button
              onClick={() => setMobileTab('editor')}
              className={`px-2.5 py-1 text-xs font-medium rounded ${mobileTab === 'editor' ? 'bg-indigo-600 text-white' : 'text-slate-400'}`}
            >
              Studio
            </button>
            <button
              onClick={() => setMobileTab('library')}
              className={`px-2.5 py-1 text-xs font-medium rounded ${mobileTab === 'library' ? 'bg-indigo-600 text-white' : 'text-slate-400'}`}
            >
              Templates ({prompts.length})
            </button>
          </div>

          {/* Quick 1-Click Launch into Copilot Free */}
          <button
            onClick={handleOpenInCopilot}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white rounded-xl transition-all shadow-sm shadow-sky-600/30 whitespace-nowrap active:scale-95"
            title="Copies full prompt to clipboard and opens Microsoft Copilot in browser"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Send to Copilot (Free)</span>
            <span className="sm:hidden">Copilot</span>
          </button>

          <button
            onClick={handleSaveToLibrary}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl transition-colors shadow-sm whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Save Template</span>
            <span className="sm:hidden">Save</span>
          </button>
        </div>
      </div>

      {/* Copilot Connection Status Notification */}
      {statusMessage && (
        <div className="px-4 py-2 bg-sky-950/90 border-b border-sky-800 text-sky-200 text-xs flex items-center justify-between animate-fade-in shrink-0">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span>{statusMessage}</span>
          </span>
          <button
            onClick={() => setStatusMessage('')}
            className="text-sky-400 hover:text-white text-[11px] underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Studio Grid */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-0 overflow-hidden">
        {/* Left Column: Quick Retrieval Library (Visible on desktop or when mobileTab === 'library') */}
        <div className={`${mobileTab === 'library' ? 'flex' : 'hidden lg:flex'} lg:col-span-4 border-r border-slate-800 bg-slate-900/40 flex-col h-full overflow-hidden`}>
          <div className="p-3.5 border-b border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 font-mono">
                Templates ({filteredPrompts.length})
              </h3>
            </div>
            <input
              type="text"
              placeholder="Search prompt templates..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full px-3 py-1.5 text-xs bg-slate-900 border border-slate-800 rounded-lg text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
            {filteredPrompts.map(p => {
              const isSelected = selectedPrompt?.id === p.id;

              return (
                <div
                  key={p.id}
                  onClick={() => handleSelectPrompt(p)}
                  className={`p-3 rounded-xl border transition-all cursor-pointer space-y-2 group ${
                    isSelected
                      ? 'bg-indigo-950/40 border-indigo-600/80 shadow-sm'
                      : 'bg-slate-900 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-xs font-semibold text-white group-hover:text-indigo-300 transition-colors truncate">
                      {p.title}
                    </h4>

                    {/* Quick Copy Button */}
                    <button
                      title="Copy System Prompt"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCopyText(p.systemPrompt, p.id);
                      }}
                      className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors shrink-0"
                    >
                      {copiedId === p.id ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    </button>
                  </div>

                  <p className="text-[11px] text-slate-400 line-clamp-2 font-mono">
                    {p.systemPrompt}
                  </p>

                  <div className="flex items-center justify-between pt-1 border-t border-slate-800/80 text-[10px]">
                    <span className="text-slate-500 font-medium">{p.category}</span>
                    <div className="flex items-center gap-1">
                      {p.tags.slice(0, 2).map(t => (
                        <span key={t} className="bg-slate-800 text-slate-400 px-1.5 py-0.2 rounded">
                          #{t}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Column: Prompt Main, Test, Result Output */}
        <div className={`${mobileTab === 'editor' ? 'flex' : 'hidden lg:flex'} lg:col-span-8 flex-col h-full overflow-y-auto p-4 sm:p-6 space-y-4 bg-slate-950`}>
          {/* Metadata Title Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 bg-slate-900/60 rounded-xl border border-slate-800">
            <div>
              <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block mb-1">
                Prompt Title
              </label>
              <input
                type="text"
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                className="w-full px-3 py-1.5 text-xs bg-slate-900 border border-slate-800 rounded-lg text-white font-semibold focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block mb-1">
                Category
              </label>
              <input
                type="text"
                value={categoryInput}
                onChange={(e) => setCategoryInput(e.target.value)}
                className="w-full px-3 py-1.5 text-xs bg-slate-900 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          {/* AI Execution Engine Selector Bar */}
          <div className="p-3.5 bg-slate-900/90 rounded-2xl border border-slate-800 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Bot className="w-4 h-4 text-sky-400" />
                  <span>Prompt Execution Engine:</span>
                </span>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Choose between Microsoft Copilot (Free Web User) and Built-in Gemini AI.
                </p>
              </div>

              {/* Engine Toggle Buttons */}
              <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
                <button
                  type="button"
                  onClick={() => setExecutionEngine('copilot')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
                    executionEngine === 'copilot'
                      ? 'bg-sky-600 text-white shadow-sm shadow-sky-600/30'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>Microsoft Copilot (Free)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setExecutionEngine('gemini')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
                    executionEngine === 'gemini'
                      ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/30'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Gemini API</span>
                </button>
              </div>
            </div>

            {/* Copilot Free Mode Tips */}
            {executionEngine === 'copilot' && (
              <div className="p-3 rounded-xl bg-sky-950/40 border border-sky-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="space-y-0.5">
                  <span className="font-semibold text-sky-300 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-sky-400" />
                    <span>Copilot Free Connection Ready</span>
                  </span>
                  <p className="text-[11px] text-slate-400">
                    Clicking "Send to Copilot" formats your system prompt + user scenario and opens Microsoft Copilot Web directly in a side window with zero API key required.
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const fullPrompt = getCopilotFormattedPrompt();
                      navigator.clipboard.writeText(fullPrompt);
                      setCopiedId('copilot-clip');
                      playSound('subtle_click');
                      setTimeout(() => setCopiedId(null), 2000);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1.5"
                  >
                    {copiedId === 'copilot-clip' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedId === 'copilot-clip' ? 'Copied!' : 'Copy Copilot Payload'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleOpenInCopilot}
                    className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm shadow-sky-600/30"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Launch Copilot</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 1. System Prompt Area */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold uppercase tracking-wider text-indigo-400 flex items-center gap-1.5 font-mono">
                <Terminal className="w-3.5 h-3.5" />
                <span>System Instructions & Persona</span>
              </label>
              <button
                onClick={() => handleCopyText(systemPrompt, 'main-copy')}
                className="flex items-center gap-1 text-[11px] text-slate-400 hover:text-white transition-colors"
              >
                {copiedId === 'main-copy' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                <span>Copy</span>
              </button>
            </div>
            <textarea
              rows={4}
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              placeholder="Enter system prompt guidelines, context, and persona..."
              className="w-full p-3 text-xs bg-slate-900/80 border border-slate-800 rounded-xl text-slate-100 font-mono placeholder-slate-600 focus:outline-none focus:border-indigo-500"
            />
          </div>

          {/* 2. Test Input Parameters */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold uppercase tracking-wider text-amber-400 flex items-center gap-1.5 font-mono">
                <Send className="w-3.5 h-3.5" />
                <span>Test Input / Scenario</span>
              </label>
              
              <div className="flex items-center gap-2">
                {executionEngine === 'copilot' ? (
                  <button
                    onClick={handleOpenInCopilot}
                    className="flex items-center gap-1.5 px-3 py-1 text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white rounded-lg transition-colors shadow-sm"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Run in Copilot Free</span>
                  </button>
                ) : (
                  <button
                    onClick={handleRunTest}
                    disabled={isLoading}
                    className="flex items-center gap-1.5 px-3 py-1 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-lg transition-colors shadow-sm"
                  >
                    <Play className="w-3 h-3" />
                    <span>{isLoading ? 'Running...' : 'Run with Gemini'}</span>
                  </button>
                )}
              </div>
            </div>
            <textarea
              rows={3}
              value={userTest}
              onChange={(e) => setUserTest(e.target.value)}
              placeholder="Enter test inputs, sample agenda, or text to process..."
              className="w-full p-3 text-xs bg-slate-900/80 border border-slate-800 rounded-xl text-slate-100 font-mono placeholder-slate-600 focus:outline-none focus:border-amber-500"
            />
          </div>

          {/* 3. Result Output / Copilot Live Output Preview */}
          <div className="space-y-1.5 flex-1">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5 font-mono">
                <Sparkles className="w-3.5 h-3.5" />
                <span>{executionEngine === 'copilot' ? 'Copilot Web Integration Payload' : 'Output Synthesis'}</span>
              </label>
              <div className="flex items-center gap-2">
                {executionEngine === 'copilot' && (
                  <button
                    onClick={handleOpenInCopilot}
                    className="flex items-center gap-1 text-[11px] text-sky-400 hover:text-sky-300 font-semibold transition-colors"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Launch in Copilot</span>
                  </button>
                )}
                {resultOutput && (
                  <button
                    onClick={() => handleCopyText(resultOutput, 'result-copy')}
                    className="flex items-center gap-1 text-[11px] text-slate-400 hover:text-white transition-colors"
                  >
                    {copiedId === 'result-copy' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>Copy Result</span>
                  </button>
                )}
              </div>
            </div>
            
            {executionEngine === 'copilot' ? (
              <div className="w-full p-4 bg-slate-900/90 border border-slate-800 rounded-xl font-mono text-xs text-slate-200 space-y-2">
                <div className="flex items-center justify-between text-[11px] text-slate-400 border-b border-slate-800/80 pb-2">
                  <span className="font-semibold text-sky-300">Formatted Copilot Prompt Payload:</span>
                  <span className="text-[10px] text-slate-500">Free Copilot Web Ready</span>
                </div>
                <pre className="whitespace-pre-wrap text-slate-300 leading-relaxed font-mono text-xs max-h-48 overflow-y-auto">
                  {getCopilotFormattedPrompt()}
                </pre>
                <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between">
                  <span className="text-[10px] text-slate-500">Works with any free Microsoft account at copilot.microsoft.com</span>
                  <button
                    onClick={handleOpenInCopilot}
                    className="px-3 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Open & Auto-Paste</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="w-full min-h-[120px] p-3.5 bg-slate-900/90 border border-slate-800 rounded-xl font-mono text-xs text-slate-200 overflow-x-auto whitespace-pre-wrap leading-relaxed">
                {isLoading ? (
                  <div className="flex items-center gap-2 text-indigo-400 animate-pulse">
                    <Sparkles className="w-4 h-4 animate-spin" />
                    <span>Processing prompt with Gemini model...</span>
                  </div>
                ) : resultOutput ? (
                  resultOutput
                ) : (
                  <span className="text-slate-600 italic">
                    Run test above to view synthesized output.
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
