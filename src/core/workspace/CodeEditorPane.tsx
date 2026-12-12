/**
 * /core/workspace/CodeEditorPane.tsx — Fast Direct-Coding Editor
 * Features:
 * - Strictly 3 Languages Selector: HTML / JavaScript, Rust + Wasm, C++ + Wasm
 * - Synchronized Line Numbers + Error Gutter Markers
 * - Lightweight Syntax-Colored Overlay (zero heavy Monaco lag on mid-range mobile!)
 * - Auto-Indent on Enter & Tab, Smooth Mobile Touch Scrolling
 */

import { forwardRef, useImperativeHandle, useMemo, useRef, type KeyboardEvent } from 'react';
import { SUPPORTED_LANGUAGES, type EngineLanguage } from '../languages/LanguageTypes';

export interface CodeEditorHandle {
  focusLine(line: number): void;
  insertAtCursor(snippet: string): void;
}

interface CodeEditorPaneProps {
  language: EngineLanguage;
  code: string;
  errorLine?: number;
  errorMessage?: string;
  onChangeLanguage: (lang: EngineLanguage) => void;
  onChangeCode: (nextCode: string) => void;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function highlightLine(line: string, lang: EngineLanguage): string {
  const commentIdx = line.indexOf('//');
  const codePart = commentIdx >= 0 ? line.slice(0, commentIdx) : line;
  const commentPart = commentIdx >= 0 ? line.slice(commentIdx) : '';

  let html = escapeHtml(codePart)
    .replace(/('[^']*'|"[^"]*"|`[^`]*`)/g, '<span class="text-amber-300">$1</span>')
    .replace(/\b(\d+(?:\.\d+)?f?)\b/g, '<span class="text-fuchsia-300">$1</span>');

  const kwRegex =
    lang === 'rust-wasm'
      ? /\b(fn|let|mut|pub|extern|const|static|unsafe|struct|impl|use|return|if|else|for|while|loop|as|in)\b/g
      : lang === 'cpp-wasm'
        ? /\b(void|int32_t|uint32_t|float|double|bool|struct|class|const|constexpr|static|extern|return|if|else|for|while|include|using)\b/g
        : /\b(function|const|let|var|return|if|else|for|while|new|typeof|true|false|null|undefined)\b/g;

  html = html.replace(kwRegex, '<span class="text-cyan-300 font-semibold">$1</span>');
  html = html.replace(/\b(engine|xo_init|xo_update|onInit|onUpdate|onRender)\b/g, '<span class="text-emerald-300">$1</span>');

  if (commentPart) {
    html += `<span class="text-slate-500 italic">${escapeHtml(commentPart)}</span>`;
  }
  return html || '&nbsp;';
}

export const CodeEditorPane = forwardRef<CodeEditorHandle, CodeEditorPaneProps>(
  function CodeEditorPane({ language, code, errorLine, errorMessage, onChangeLanguage, onChangeCode }, ref) {
    const textareaRef = useRef<HTMLTextAreaElement | null>(null);
    const gutterRef = useRef<HTMLDivElement | null>(null);
    const highlightRef = useRef<HTMLPreElement | null>(null);

    const lines = useMemo(() => code.split('\n'), [code]);
    const highlightedLines = useMemo(
      () => lines.map((ln) => highlightLine(ln, language)),
      [lines, language]
    );

    useImperativeHandle(ref, () => ({
      focusLine(line: number) {
        const ta = textareaRef.current;
        if (!ta) return;
        const targetLine = Math.max(1, Math.min(lines.length, line));
        let offset = 0;
        for (let i = 0; i < targetLine - 1; i++) {
          offset += (lines[i]?.length ?? 0) + 1;
        }
        ta.focus();
        ta.setSelectionRange(offset, offset + (lines[targetLine - 1]?.length ?? 0));
        const lineHeight = 20;
        ta.scrollTop = Math.max(0, (targetLine - 4) * lineHeight);
      },
      insertAtCursor(snippet: string) {
        const ta = textareaRef.current;
        if (!ta) {
          onChangeCode(`${code.trimEnd()}\n\n${snippet}\n`);
          return;
        }
        const start = ta.selectionStart ?? code.length;
        const end = ta.selectionEnd ?? code.length;
        const next = `${code.slice(0, start)}${snippet}${code.slice(end)}`;
        onChangeCode(next);
        requestAnimationFrame(() => {
          ta.focus();
          const pos = start + snippet.length;
          ta.setSelectionRange(pos, pos);
        });
      },
    }));

    const syncScroll = () => {
      const ta = textareaRef.current;
      if (!ta) return;
      if (gutterRef.current) gutterRef.current.scrollTop = ta.scrollTop;
      if (highlightRef.current) {
        highlightRef.current.scrollTop = ta.scrollTop;
        highlightRef.current.scrollLeft = ta.scrollLeft;
      }
    };

    const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
      const ta = e.currentTarget;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;

      if (e.key === 'Tab') {
        e.preventDefault();
        const next = `${code.slice(0, start)}  ${code.slice(end)}`;
        onChangeCode(next);
        requestAnimationFrame(() => ta.setSelectionRange(start + 2, start + 2));
        return;
      }

      if (e.key === 'Enter') {
        e.preventDefault();
        const lineStart = code.lastIndexOf('\n', start - 1) + 1;
        const currentLine = code.slice(lineStart, start);
        const indentMatch = currentLine.match(/^\s*/);
        let indent = indentMatch ? indentMatch[0] : '';
        if (currentLine.trimEnd().endsWith('{')) indent += '  ';
        const next = `${code.slice(0, start)}\n${indent}${code.slice(end)}`;
        onChangeCode(next);
        requestAnimationFrame(() => {
          const pos = start + 1 + indent.length;
          ta.setSelectionRange(pos, pos);
        });
      }
    };

    const activeMeta = SUPPORTED_LANGUAGES.find((l) => l.id === language)!;

    return (
      <div className="w-full h-full flex flex-col bg-[#06070B] overflow-hidden">
        {/* Top Editor Header: Strictly 3 Language Tabs */}
        <div className="shrink-0 px-2.5 py-1.5 border-b border-white/10 bg-black/70 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1" role="tablist" aria-label="Engine Language">
            {SUPPORTED_LANGUAGES.map((lang) => {
              const selected = lang.id === language;
              return (
                <button
                  key={lang.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => onChangeLanguage(lang.id)}
                  className={`xo-focusable px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    selected
                      ? 'bg-gradient-to-r from-[#00F0FF] to-[#8A2BE2] text-black shadow-[0_0_12px_rgba(0,240,255,0.35)]'
                      : 'text-slate-300 bg-white/5 hover:bg-white/10'
                  }`}
                >
                  {lang.shortLabel}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-[10px] font-mono text-slate-400">
            <span className="hidden sm:inline">{activeMeta.compilerLabel}</span>
            <span className="px-2 py-0.5 rounded bg-white/5 text-cyan-300">
              main.{activeMeta.fileExt}
            </span>
          </div>
        </div>

        {/* Inline Error Banner if Compiler/Sandbox reported an error */}
        {errorMessage && (
          <div className="shrink-0 px-3 py-1.5 bg-rose-500/15 border-b border-rose-500/35 text-[11px] font-mono text-rose-200 truncate">
            {errorLine ? `Line ${errorLine}: ` : ''}
            {errorMessage}
          </div>
        )}

        {/* Code Area: Gutter + Syntax Highlight Overlay + Transparent Textarea */}
        <div className="relative flex-1 flex overflow-hidden font-mono text-[12px] leading-[20px]">
          {/* Line Numbers + Error Gutter */}
          <div
            ref={gutterRef}
            className="w-11 shrink-0 bg-black/50 border-r border-white/10 py-3 px-1.5 text-right select-none overflow-hidden text-slate-500"
          >
            {lines.map((_, idx) => {
              const ln = idx + 1;
              const isErr = errorLine === ln;
              return (
                <div
                  key={ln}
                  className={`h-[20px] pr-1 flex items-center justify-end gap-1 ${
                    isErr ? 'bg-rose-500/25 text-rose-300 font-bold rounded' : ''
                  }`}
                >
                  {isErr && <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />}
                  <span>{ln}</span>
                </div>
              );
            })}
          </div>

          {/* Editor Scroll Surface */}
          <div className="relative flex-1 overflow-hidden">
            <pre
              ref={highlightRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 m-0 p-3 overflow-hidden whitespace-pre font-mono text-[12px] leading-[20px]"
              dangerouslySetInnerHTML={{ __html: highlightedLines.join('\n') }}
            />
            <textarea
              ref={textareaRef}
              value={code}
              onChange={(e) => onChangeCode(e.target.value)}
              onScroll={syncScroll}
              onKeyDown={handleKeyDown}
              spellCheck={false}
              autoCapitalize="off"
              autoComplete="off"
              autoCorrect="off"
              aria-label="Direct Game Code Editor"
              className="relative z-10 w-full h-full m-0 p-3 bg-transparent text-transparent caret-[#00F0FF] resize-none outline-none overflow-auto whitespace-pre font-mono text-[12px] leading-[20px] selection:bg-cyan-400/25"
            />
          </div>
        </div>
      </div>
    );
  }
);
