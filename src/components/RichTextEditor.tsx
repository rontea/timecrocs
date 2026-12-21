import React, { useRef, useEffect, useState } from 'react';
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  List,
  ListOrdered,
  ListTodo,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  Heading1,
  Heading2,
  Heading3,
  Quote,
  Code,
  Link as LinkIcon,
  Minus,
  Palette,
  Highlighter,
  Undo,
  Redo,
  Eraser,
  Sparkles,
  CheckSquare
} from 'lucide-react';
import { sanitizeRichHtml } from '../utils/richText.js';

interface RichTextEditorProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  minHeight?: string;
}

const COLOR_PRESETS = [
  { name: 'Default', value: '#e2e8f0' },
  { name: 'Indigo', value: '#818cf8' },
  { name: 'Emerald', value: '#34d399' },
  { name: 'Amber', value: '#fbbf24' },
  { name: 'Rose', value: '#f43f5e' },
  { name: 'Sky', value: '#38bdf8' },
  { name: 'Purple', value: '#c084fc' }
];

const HIGHLIGHT_PRESETS = [
  { name: 'None', value: 'transparent' },
  { name: 'Yellow', value: 'rgba(250, 204, 21, 0.25)' },
  { name: 'Indigo', value: 'rgba(99, 102, 241, 0.25)' },
  { name: 'Emerald', value: 'rgba(16, 185, 129, 0.25)' },
  { name: 'Rose', value: 'rgba(244, 63, 94, 0.25)' },
  { name: 'Sky', value: 'rgba(56, 189, 248, 0.25)' }
];

export const RichTextEditor: React.FC<RichTextEditorProps> = ({
  value,
  onChange,
  placeholder = 'Add detailed notes, meeting agenda, or checklist items...',
  minHeight = '140px'
}) => {
  const editorRef = useRef<HTMLDivElement>(null);
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [showHighlightPicker, setShowHighlightPicker] = useState(false);
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [linkUrlDraft, setLinkUrlDraft] = useState('https://');
  const [wordCount, setWordCount] = useState(0);
  const [charCount, setCharCount] = useState(0);

  // Sync value into contentEditable when initialized or updated externally
  useEffect(() => {
    if (editorRef.current) {
      const sanitizedIncoming = sanitizeRichHtml(value || '');
      if (editorRef.current.innerHTML !== sanitizedIncoming && editorRef.current.innerHTML !== value) {
        editorRef.current.innerHTML = sanitizedIncoming;
      }
      updateCounts(editorRef.current.innerText || '');
    }
  }, [value]);

  const updateCounts = (text: string) => {
    const trimmed = text.trim();
    setCharCount(trimmed.length);
    setWordCount(trimmed ? trimmed.split(/\s+/).length : 0);
  };

  const DEFAULT_STARTER_PHRASE = 'Start typing rich notes, meeting agendas, or action items...';

  // Check if content is effectively empty or contains only the placeholder phrase
  const isContentEmpty = (html: string | undefined): boolean => {
    if (!html) return true;
    const cleanText = html.replace(/<[^>]*>/g, '').trim();
    return cleanText === '' || cleanText === DEFAULT_STARTER_PHRASE;
  };

  const handleFocus = () => {
    if (editorRef.current) {
      const text = editorRef.current.innerText?.trim();
      if (text === DEFAULT_STARTER_PHRASE) {
        editorRef.current.innerHTML = '';
        onChange('');
        updateCounts('');
      }
    }
  };

  const handleInput = () => {
    if (editorRef.current) {
      const rawHtml = editorRef.current.innerHTML;
      const cleanHtml = sanitizeRichHtml(rawHtml);
      const text = editorRef.current.innerText || '';
      updateCounts(text);
      onChange(cleanHtml);
    }
  };

  const execCmd = (command: string, val: string | undefined = undefined) => {
    document.execCommand(command, false, val);
    if (editorRef.current) {
      editorRef.current.focus();
    }
    handleInput();
  };

  const handleFormatBlock = (blockType: string) => {
    execCmd('formatBlock', blockType);
  };

  const handleTextColor = (color: string) => {
    execCmd('foreColor', color);
    setShowColorPicker(false);
  };

  const handleHighlightColor = (color: string) => {
    execCmd('hiliteColor', color);
    setShowHighlightPicker(false);
  };

  const insertLink = () => {
    setShowLinkInput(prev => !prev);
    setShowColorPicker(false);
    setShowHighlightPicker(false);
  };

  const applyInlineLink = () => {
    const trimmed = linkUrlDraft.trim();
    if (/^https?:\/\//i.test(trimmed) || /^mailto:/i.test(trimmed)) {
      execCmd('createLink', trimmed);
    }
    setShowLinkInput(false);
    setLinkUrlDraft('https://');
  };

  const insertChecklist = () => {
    if (editorRef.current) {
      editorRef.current.focus();
      const checklistHtml = `
        <div style="display: flex; align-items: center; gap: 8px; margin: 4px 0;">
          <input type="checkbox" style="width: 14px; height: 14px; cursor: pointer; accent-color: #6366f1;" />
          <span contenteditable="true">Checklist item...</span>
        </div>
      `;
      execCmd('insertHTML', checklistHtml);
    }
  };

  const insertTemplate = (type: 'agenda' | 'checklist' | 'summary') => {
    if (!editorRef.current) return;
    editorRef.current.focus();

    let templateHtml = '';
    if (type === 'agenda') {
      templateHtml = `
        <h3 style="color: #818cf8; margin-bottom: 6px; font-weight: bold;">📋 Meeting Agenda</h3>
        <ul>
          <li><b>Objective:</b> Outline primary goals for this session.</li>
          <li><b>Discussion Topics:</b>
            <ul>
              <li>Key milestone review</li>
              <li>Resource allocations & timeline</li>
            </ul>
          </li>
        </ul>
        <h3 style="color: #34d399; margin-top: 10px; margin-bottom: 6px; font-weight: bold;">⚡ Action Items Checklist</h3>
        <div style="display: flex; align-items: center; gap: 8px; margin: 4px 0;">
          <input type="checkbox" style="accent-color: #6366f1;" /> <span>Review deliverables with team</span>
        </div>
        <div style="display: flex; align-items: center; gap: 8px; margin: 4px 0;">
          <input type="checkbox" style="accent-color: #6366f1;" /> <span>Confirm next follow-up date</span>
        </div>
      `;
    } else if (type === 'checklist') {
      templateHtml = `
        <h3 style="color: #fbbf24; margin-bottom: 6px; font-weight: bold;">✅ Action Checklist</h3>
        <div style="display: flex; align-items: center; gap: 8px; margin: 4px 0;">
          <input type="checkbox" style="accent-color: #6366f1;" /> <span>Prepare documentation & slide deck</span>
        </div>
        <div style="display: flex; align-items: center; gap: 8px; margin: 4px 0;">
          <input type="checkbox" style="accent-color: #6366f1;" /> <span>Send calendar invite to stakeholders</span>
        </div>
        <div style="display: flex; align-items: center; gap: 8px; margin: 4px 0;">
          <input type="checkbox" style="accent-color: #6366f1;" /> <span>Verify setup in staging environment</span>
        </div>
      `;
    } else if (type === 'summary') {
      templateHtml = `
        <h3 style="color: #38bdf8; margin-bottom: 6px; font-weight: bold;">📄 Executive Notes & Summary</h3>
        <blockquote style="border-left: 3px solid #818cf8; padding-left: 10px; color: #94a3b8; margin: 8px 0; font-style: italic;">
          Key takeaway summary statement goes here.
        </blockquote>
        <p><b>Next Steps:</b> Follow up with project lead before end of week.</p>
      `;
    }

    execCmd('insertHTML', templateHtml);
  };

  return (
    <div className="border border-slate-700/80 rounded-xl overflow-hidden bg-slate-900 shadow-inner flex flex-col">
      {/* WYSIWYG Word-style Toolbar */}
      <div className="flex flex-wrap items-center gap-1 p-2 bg-slate-800/90 border-b border-slate-700/80 text-slate-300">
        {/* Undo / Redo */}
        <div className="flex items-center border-r border-slate-700 pr-1.5 mr-0.5">
          <button
            type="button"
            onClick={() => execCmd('undo')}
            title="Undo (Ctrl+Z)"
            className="p-1.5 hover:bg-slate-700 hover:text-white rounded transition-colors"
          >
            <Undo className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => execCmd('redo')}
            title="Redo (Ctrl+Y)"
            className="p-1.5 hover:bg-slate-700 hover:text-white rounded transition-colors"
          >
            <Redo className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Text Style Selector */}
        <div className="flex items-center border-r border-slate-700 pr-1.5 mr-0.5">
          <select
            onChange={(e) => handleFormatBlock(e.target.value)}
            className="bg-slate-900 border border-slate-700 text-xs text-slate-200 rounded px-2 py-1 focus:outline-none focus:border-indigo-500"
            defaultValue="<p>"
            title="Text Style / Heading"
          >
            <option value="<p>">Normal Text</option>
            <option value="<h1>">Heading 1</option>
            <option value="<h2>">Heading 2</option>
            <option value="<h3>">Heading 3</option>
            <option value="<blockquote>">Quote Block</option>
            <option value="<pre>">Code Block</option>
          </select>
        </div>

        {/* Basic Formatting: Bold, Italic, Underline, Strikethrough */}
        <div className="flex items-center border-r border-slate-700 pr-1.5 mr-0.5 gap-0.5">
          <button
            type="button"
            onClick={() => execCmd('bold')}
            title="Bold (Ctrl+B)"
            className="p-1.5 hover:bg-slate-700 hover:text-white rounded transition-colors font-bold"
          >
            <Bold className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => execCmd('italic')}
            title="Italic (Ctrl+I)"
            className="p-1.5 hover:bg-slate-700 hover:text-white rounded transition-colors italic"
          >
            <Italic className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => execCmd('underline')}
            title="Underline (Ctrl+U)"
            className="p-1.5 hover:bg-slate-700 hover:text-white rounded transition-colors underline"
          >
            <Underline className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => execCmd('strikeThrough')}
            title="Strikethrough"
            className="p-1.5 hover:bg-slate-700 hover:text-white rounded transition-colors line-through"
          >
            <Strikethrough className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Text Colors & Highlighting */}
        <div className="flex items-center border-r border-slate-700 pr-1.5 mr-0.5 gap-1 relative">
          <button
            type="button"
            onClick={() => {
              setShowColorPicker(!showColorPicker);
              setShowHighlightPicker(false);
            }}
            title="Text Color"
            className="p-1.5 hover:bg-slate-700 hover:text-white rounded transition-colors flex items-center gap-1"
          >
            <Palette className="w-3.5 h-3.5 text-indigo-400" />
          </button>

          {showColorPicker && (
            <div className="absolute top-full left-0 mt-1 p-2 bg-slate-800 border border-slate-700 rounded-lg shadow-xl z-20 flex gap-1.5">
              {COLOR_PRESETS.map((c) => (
                <button
                  key={c.name}
                  type="button"
                  onClick={() => handleTextColor(c.value)}
                  title={c.name}
                  className="w-5 h-5 rounded-full border border-slate-600 hover:scale-110 transition-transform"
                  style={{ backgroundColor: c.value }}
                />
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setShowHighlightPicker(!showHighlightPicker);
              setShowColorPicker(false);
            }}
            title="Highlight Color"
            className="p-1.5 hover:bg-slate-700 hover:text-white rounded transition-colors flex items-center gap-1"
          >
            <Highlighter className="w-3.5 h-3.5 text-amber-400" />
          </button>

          {showHighlightPicker && (
            <div className="absolute top-full left-8 mt-1 p-2 bg-slate-800 border border-slate-700 rounded-lg shadow-xl z-20 flex gap-1.5">
              {HIGHLIGHT_PRESETS.map((h) => (
                <button
                  key={h.name}
                  type="button"
                  onClick={() => handleHighlightColor(h.value)}
                  title={h.name}
                  className="w-5 h-5 rounded border border-slate-600 hover:scale-110 transition-transform flex items-center justify-center text-[9px]"
                  style={{ backgroundColor: h.value }}
                >
                  {h.name === 'None' && '✕'}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Alignment */}
        <div className="flex items-center border-r border-slate-700 pr-1.5 mr-0.5 gap-0.5">
          <button
            type="button"
            onClick={() => execCmd('justifyLeft')}
            title="Align Left"
            className="p-1.5 hover:bg-slate-700 hover:text-white rounded transition-colors"
          >
            <AlignLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => execCmd('justifyCenter')}
            title="Align Center"
            className="p-1.5 hover:bg-slate-700 hover:text-white rounded transition-colors"
          >
            <AlignCenter className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => execCmd('justifyRight')}
            title="Align Right"
            className="p-1.5 hover:bg-slate-700 hover:text-white rounded transition-colors"
          >
            <AlignRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Lists & Checklists */}
        <div className="flex items-center border-r border-slate-700 pr-1.5 mr-0.5 gap-0.5">
          <button
            type="button"
            onClick={() => execCmd('insertUnorderedList')}
            title="Bulleted List"
            className="p-1.5 hover:bg-slate-700 hover:text-white rounded transition-colors"
          >
            <List className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => execCmd('insertOrderedList')}
            title="Numbered List"
            className="p-1.5 hover:bg-slate-700 hover:text-white rounded transition-colors"
          >
            <ListOrdered className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={insertChecklist}
            title="Insert Agenda Checklist Box"
            className="p-1.5 hover:bg-slate-700 hover:text-indigo-300 bg-indigo-950/60 border border-indigo-800/80 rounded transition-colors flex items-center gap-1 text-xs text-indigo-300"
          >
            <ListTodo className="w-3.5 h-3.5 text-indigo-400" />
            <span className="text-[10px] font-semibold">Checklist</span>
          </button>
        </div>

        {/* Links & Horizontal Line */}
        <div className="flex items-center border-r border-slate-700 pr-1.5 mr-0.5 gap-0.5">
          <button
            type="button"
            onClick={insertLink}
            title="Insert Link"
            className="p-1.5 hover:bg-slate-700 hover:text-white rounded transition-colors"
          >
            <LinkIcon className="w-3.5 h-3.5 text-sky-400" />
          </button>
          <button
            type="button"
            onClick={() => execCmd('insertHorizontalRule')}
            title="Insert Line Divider"
            className="p-1.5 hover:bg-slate-700 hover:text-white rounded transition-colors"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => execCmd('removeFormat')}
            title="Clear Formatting"
            className="p-1.5 hover:bg-slate-700 hover:text-white rounded transition-colors"
          >
            <Eraser className="w-3.5 h-3.5 text-rose-400" />
          </button>
        </div>

        {/* Agenda & Notes Preset Templates */}
        <div className="flex items-center gap-1 ml-auto">
          <span className="text-[10px] text-slate-400 font-medium hidden sm:inline">Templates:</span>
          <button
            type="button"
            onClick={() => insertTemplate('agenda')}
            title="Insert Agenda Template"
            className="px-2 py-0.5 text-[10px] bg-slate-800 hover:bg-slate-700 border border-slate-700 text-indigo-300 rounded font-medium transition-colors flex items-center gap-1"
          >
            <Sparkles className="w-2.5 h-2.5 text-indigo-400" />
            <span>Agenda</span>
          </button>
          <button
            type="button"
            onClick={() => insertTemplate('checklist')}
            title="Insert Checklist Template"
            className="px-2 py-0.5 text-[10px] bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 rounded font-medium transition-colors flex items-center gap-1"
          >
            <CheckSquare className="w-2.5 h-2.5 text-amber-400" />
            <span>Checklist</span>
          </button>
        </div>
      </div>

      {/* Inline URL Link Bar (avoids window.prompt inside iframe) */}
      {showLinkInput && (
        <div className="px-3 py-2 bg-slate-900 border-b border-slate-700/80 flex items-center gap-2">
          <input
            type="url"
            value={linkUrlDraft}
            onChange={e => setLinkUrlDraft(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') {
                e.preventDefault();
                applyInlineLink();
              } else if (e.key === 'Escape') {
                setShowLinkInput(false);
              }
            }}
            placeholder="https://example.com"
            className="flex-1 px-2.5 py-1 text-xs bg-slate-950 border border-slate-700 rounded text-white focus:outline-none focus:border-indigo-500"
          />
          <button
            type="button"
            onClick={applyInlineLink}
            className="px-2.5 py-1 text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded cursor-pointer"
          >
            Apply Link
          </button>
          <button
            type="button"
            onClick={() => setShowLinkInput(false)}
            className="px-2 py-1 text-xs text-slate-400 hover:text-white cursor-pointer"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Editable Content Canvas */}
      <div className="relative flex-1">
        {isContentEmpty(value) && (
          <div className="absolute top-3 left-3 pointer-events-none text-xs text-slate-500 font-sans select-none">
            {placeholder}
          </div>
        )}
        <div
          ref={editorRef}
          contentEditable
          onFocus={handleFocus}
          onInput={handleInput}
          onBlur={handleInput}
          className="p-3 text-xs text-slate-100 focus:outline-none overflow-y-auto font-sans leading-relaxed transition-colors selection:bg-indigo-500/30 min-h-[140px] max-h-[300px]"
          style={{ minHeight }}
        />
      </div>

      {/* Editor Footer Status Bar */}
      <div className="px-3 py-1.5 bg-slate-950/80 border-t border-slate-800 flex items-center justify-between text-[10px] text-slate-500 font-mono">
        <div className="flex items-center gap-3">
          <span>{wordCount} {wordCount === 1 ? 'word' : 'words'}</span>
          <span>•</span>
          <span>{charCount} characters</span>
        </div>
        <div className="text-slate-600">
          WYSIWYG Word-style Editor Enabled
        </div>
      </div>
    </div>
  );
};
