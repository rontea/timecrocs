import React from 'react';

const ALLOWED_TAGS = new Set([
  'div',
  'p',
  'span',
  'b',
  'strong',
  'i',
  'em',
  'u',
  's',
  'strike',
  'del',
  'h1',
  'h2',
  'h3',
  'h4',
  'ul',
  'ol',
  'li',
  'blockquote',
  'pre',
  'code',
  'br',
  'hr',
  'a',
  'font',
  'input'
]);

const STRIP_ENTIRELY_TAGS = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'svg',
  'math',
  'form',
  'link',
  'meta',
  'base',
  'video',
  'audio',
  'button',
  'textarea',
  'select'
]);

const ALLOWED_STYLE_PROPS = new Set([
  'color',
  'background-color',
  'text-align',
  'font-weight',
  'font-style',
  'text-decoration',
  'border-left',
  'padding-left',
  'margin',
  'margin-top',
  'margin-bottom',
  'display',
  'align-items',
  'gap',
  'width',
  'height',
  'accent-color'
]);

export function isSafeUrl(raw: string): boolean {
  const trimmed = (raw || '').trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed, 'https://example.invalid');
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:';
  } catch {
    return false;
  }
}

export function getSafeExternalUrl(raw?: string | null): string | undefined {
  const trimmed = (raw || '').trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

function sanitizeStyleString(rawStyle: string): string {
  if (!rawStyle) return '';
  const lower = rawStyle.toLowerCase();
  if (lower.includes('url(') || lower.includes('expression(') || lower.includes('@import') || lower.includes('javascript:')) {
    return '';
  }
  const safeParts: string[] = [];
  rawStyle.split(';').forEach(decl => {
    const colonIdx = decl.indexOf(':');
    if (colonIdx <= 0) return;
    const prop = decl.slice(0, colonIdx).trim().toLowerCase();
    const val = decl.slice(colonIdx + 1).trim();
    if (!ALLOWED_STYLE_PROPS.has(prop) || !val || val.length > 120) return;
    safeParts.push(`${prop}: ${val}`);
  });
  return safeParts.join('; ');
}

function parseStyleToReactCSS(rawStyle: string): React.CSSProperties | undefined {
  const clean = sanitizeStyleString(rawStyle);
  if (!clean) return undefined;
  const styleObj: Record<string, string> = {};
  clean.split(';').forEach(decl => {
    const colonIdx = decl.indexOf(':');
    if (colonIdx <= 0) return;
    const prop = decl.slice(0, colonIdx).trim().toLowerCase();
    const val = decl.slice(colonIdx + 1).trim();
    const camel = prop.replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase());
    styleObj[camel] = val;
  });
  return styleObj as React.CSSProperties;
}

export function sanitizeRichHtml(rawHtml: string): string {
  if (!rawHtml || !rawHtml.trim()) return '';
  if (typeof window === 'undefined' || typeof DOMParser === 'undefined') {
    return rawHtml.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '').slice(0, 50000);
  }

  const doc = new DOMParser().parseFromString(rawHtml, 'text/html');

  const cleanNode = (node: Node): Node | null => {
    if (node.nodeType === Node.TEXT_NODE) {
      return document.createTextNode(node.textContent || '');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
      return null;
    }

    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();

    if (STRIP_ENTIRELY_TAGS.has(tag)) {
      return null;
    }

    if (!ALLOWED_TAGS.has(tag)) {
      const frag = document.createDocumentFragment();
      el.childNodes.forEach(child => {
        const cleaned = cleanNode(child);
        if (cleaned) frag.appendChild(cleaned);
      });
      return frag;
    }

    if (tag === 'input') {
      const inputType = (el.getAttribute('type') || '').toLowerCase();
      if (inputType !== 'checkbox') return null;
      const checkbox = document.createElement('input');
      checkbox.setAttribute('type', 'checkbox');
      if (el.hasAttribute('checked')) {
        checkbox.setAttribute('checked', 'checked');
      }
      return checkbox;
    }

    const newEl = document.createElement(tag);

    if (tag === 'a') {
      const href = el.getAttribute('href') || '';
      if (isSafeUrl(href)) {
        newEl.setAttribute('href', href.trim());
        newEl.setAttribute('target', '_blank');
        newEl.setAttribute('rel', 'noopener noreferrer');
      }
    }

    if (tag === 'font') {
      const colorAttr = el.getAttribute('color');
      if (colorAttr && /^[#a-zA-Z0-9(),.\s%]+$/.test(colorAttr)) {
        newEl.setAttribute('color', colorAttr);
      }
    }

    const rawStyle = el.getAttribute('style');
    if (rawStyle) {
      const safeStyle = sanitizeStyleString(rawStyle);
      if (safeStyle) {
        newEl.setAttribute('style', safeStyle);
      }
    }

    el.childNodes.forEach(child => {
      const cleaned = cleanNode(child);
      if (cleaned) newEl.appendChild(cleaned);
    });

    return newEl;
  };

  const container = document.createElement('div');
  doc.body.childNodes.forEach(child => {
    const cleaned = cleanNode(child);
    if (cleaned) container.appendChild(cleaned);
  });

  return container.innerHTML.slice(0, 50000);
}

export function stripHtmlToText(html: string): string {
  if (!html) return '';
  if (typeof window !== 'undefined' && typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
  }
  return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

function renderNodeToReact(node: Node, key: string): React.ReactNode {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();
  if (STRIP_ENTIRELY_TAGS.has(tag)) return null;

  const children: React.ReactNode[] = [];
  el.childNodes.forEach((child, idx) => {
    const rendered = renderNodeToReact(child, `${key}-${idx}`);
    if (rendered !== null && rendered !== undefined) {
      children.push(rendered);
    }
  });

  const styleProp = parseStyleToReactCSS(el.getAttribute('style') || '');

  if (tag === 'input') {
    if ((el.getAttribute('type') || '').toLowerCase() !== 'checkbox') return null;
    return (
      <input
        key={key}
        type="checkbox"
        readOnly
        checked={el.hasAttribute('checked')}
        className="w-3.5 h-3.5 accent-indigo-500 rounded shrink-0 pointer-events-none"
      />
    );
  }

  if (tag === 'br') return <br key={key} />;
  if (tag === 'hr') return <hr key={key} className="my-2 border-slate-800" />;

  if (tag === 'a') {
    const href = el.getAttribute('href') || '';
    if (!isSafeUrl(href)) {
      return (
        <span key={key} className="text-sky-400">
          {children}
        </span>
      );
    }
    return (
      <a
        key={key}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="text-sky-400 underline hover:text-sky-300"
      >
        {children}
      </a>
    );
  }

  if (tag === 'h1') {
    return (
      <h4 key={key} style={styleProp} className="text-sm font-bold text-white mt-1.5 mb-1">
        {children}
      </h4>
    );
  }
  if (tag === 'h2') {
    return (
      <h5 key={key} style={styleProp} className="text-xs font-bold text-slate-100 mt-1.5 mb-0.5">
        {children}
      </h5>
    );
  }
  if (tag === 'h3' || tag === 'h4') {
    return (
      <h6 key={key} style={styleProp} className="text-xs font-semibold text-indigo-300 mt-1 mb-0.5">
        {children}
      </h6>
    );
  }
  if (tag === 'ul') {
    return (
      <ul key={key} style={styleProp} className="list-disc pl-4 space-y-0.5 my-1">
        {children}
      </ul>
    );
  }
  if (tag === 'ol') {
    return (
      <ol key={key} style={styleProp} className="list-decimal pl-4 space-y-0.5 my-1">
        {children}
      </ol>
    );
  }
  if (tag === 'li') {
    return (
      <li key={key} style={styleProp}>
        {children}
      </li>
    );
  }
  if (tag === 'blockquote') {
    return (
      <blockquote key={key} style={styleProp} className="pl-2.5 my-1.5 text-slate-400 italic border-l border-slate-700">
        {children}
      </blockquote>
    );
  }
  if (tag === 'pre' || tag === 'code') {
    return (
      <code key={key} style={styleProp} className="px-1.5 py-0.5 rounded bg-slate-950 text-slate-200 font-mono text-[11px]">
        {children}
      </code>
    );
  }
  if (tag === 'b' || tag === 'strong') {
    return (
      <strong key={key} style={styleProp} className="font-semibold text-slate-100">
        {children}
      </strong>
    );
  }
  if (tag === 'i' || tag === 'em') {
    return (
      <em key={key} style={styleProp}>
        {children}
      </em>
    );
  }
  if (tag === 'u') {
    return (
      <u key={key} style={styleProp}>
        {children}
      </u>
    );
  }
  if (tag === 's' || tag === 'strike' || tag === 'del') {
    return (
      <s key={key} style={styleProp}>
        {children}
      </s>
    );
  }
  if (tag === 'font') {
    const colorAttr = el.getAttribute('color') || undefined;
    return (
      <span key={key} style={{ ...styleProp, color: colorAttr || styleProp?.color }}>
        {children}
      </span>
    );
  }
  if (tag === 'p') {
    return (
      <p key={key} style={styleProp} className="my-0.5">
        {children}
      </p>
    );
  }
  if (tag === 'div') {
    return (
      <div key={key} style={styleProp} className="my-0.5">
        {children}
      </div>
    );
  }

  return (
    <span key={key} style={styleProp}>
      {children}
    </span>
  );
}

interface SafeRichTextViewerProps {
  html?: string;
  className?: string;
}

export const SafeRichTextViewer: React.FC<SafeRichTextViewerProps> = ({ html, className = '' }) => {
  if (!html || !stripHtmlToText(html)) return null;
  const clean = sanitizeRichHtml(html);

  if (typeof window === 'undefined' || typeof DOMParser === 'undefined') {
    return <p className={`text-xs text-slate-300 ${className}`}>{stripHtmlToText(clean)}</p>;
  }

  const doc = new DOMParser().parseFromString(clean, 'text/html');
  const nodes: React.ReactNode[] = [];
  doc.body.childNodes.forEach((child, idx) => {
    const rendered = renderNodeToReact(child, `rt-${idx}`);
    if (rendered !== null && rendered !== undefined) {
      nodes.push(rendered);
    }
  });

  return (
    <div className={`text-xs text-slate-300 leading-relaxed space-y-0.5 break-words ${className}`}>
      {nodes}
    </div>
  );
};
