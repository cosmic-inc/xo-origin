/**
 * /core/workspace/CodeEditorPane.tsx — CodeMirror 6 Direct-Coding Editor
 * - Zero regex HTML corruption: Powered by CodeMirror 6 with HTML, JavaScript, Rust & C++ packs
 * - Smooth mobile touch scrolling, proper line numbers, tab/auto-indent, error line markers
 * - Compact Paste / Clear / Copy utility buttons in editor header
 */

import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { cpp } from '@codemirror/lang-cpp';
import { html } from '@codemirror/lang-html';
import { javascript } from '@codemirror/lang-javascript';
import { rust } from '@codemirror/lang-rust';
import { bracketMatching, indentOnInput } from '@codemirror/language';
import { Compartment, EditorState, StateEffect, StateField } from '@codemirror/state';
import { oneDark } from '@codemirror/theme-one-dark';
import { Decoration, type DecorationSet, EditorView, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers } from '@codemirror/view';
import { Check, ClipboardPaste, Copy, Eraser } from 'lucide-react';
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { isHtmlDocument } from '../languages/HtmlDocumentDetector';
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

const setErrorLineEffect = StateEffect.define<number | null>();

const errorLineField = StateField.define<DecorationSet>({
  create() {
    return Decoration.none;
  },
  update(deco, tr) {
    for (const eff of tr.effects) {
      if (eff.is(setErrorLineEffect)) {
        const ln = eff.value;
        if (!ln || ln < 1 || ln > tr.state.doc.lines) {
          return Decoration.none;
        }
        const lineInfo = tr.state.doc.line(ln);
        return Decoration.set([
          Decoration.line({ attributes: { class: 'cm-xo-error-line' } }).range(lineInfo.from),
        ]);
      }
    }
    return deco.map(tr.changes);
  },
  provide: (f) => EditorView.decorations.from(f),
});

function resolveLanguageExtension(language: EngineLanguage, code: string) {
  if (language === 'rust-wasm') return rust();
  if (language === 'cpp-wasm') return cpp();
  return isHtmlDocument(code) ? html() : javascript();
}

export const CodeEditorPane = forwardRef<CodeEditorHandle, CodeEditorPaneProps>(
  function CodeEditorPane({ language, code, errorLine, errorMessage, onChangeLanguage, onChangeCode }, ref) {
    const hostRef = useRef<HTMLDivElement | null>(null);
    const viewRef = useRef<EditorView | null>(null);
    const langCompartmentRef = useRef(new Compartment());
    const onChangeRef = useRef(onChangeCode);
    onChangeRef.current = onChangeCode;

    const [flashAction, setFlashAction] = useState<'copied' | 'pasted' | 'cleared' | null>(null);

    const flash = (kind: 'copied' | 'pasted' | 'cleared') => {
      setFlashAction(kind);
      setTimeout(() => setFlashAction(null), 1400);
    };

    // Mount CodeMirror 6 once
    useEffect(() => {
      const host = hostRef.current;
      if (!host) return;

      const langComp = langCompartmentRef.current;
      const state = EditorState.create({
        doc: code,
        extensions: [
          lineNumbers(),
          highlightActiveLineGutter(),
          highlightActiveLine(),
          history(),
          indentOnInput(),
          bracketMatching(),
          oneDark,
          errorLineField,
          langComp.of(resolveLanguageExtension(language, code)),
          keymap.of([indentWithTab, ...defaultKeymap, ...historyKeymap]),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) {
              onChangeRef.current(update.state.doc.toString());
            }
          }),
        ],
      });

      const view = new EditorView({ state, parent: host });
      viewRef.current = view;

      return () => {
        view.destroy();
        viewRef.current = null;
      };
    }, []);

    // Sync external code changes (language switch, paste, clear) without resetting cursor on normal typing
    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      const current = view.state.doc.toString();
      if (current !== code) {
        view.dispatch({
          changes: { from: 0, to: current.length, insert: code },
        });
      }
      view.dispatch({
        effects: langCompartmentRef.current.reconfigure(resolveLanguageExtension(language, code)),
      });
    }, [code, language]);

    // Sync error line marker
    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      view.dispatch({
        effects: setErrorLineEffect.of(errorLine ?? null),
      });
    }, [errorLine]);

    useImperativeHandle(ref, () => ({
      focusLine(line: number) {
        const view = viewRef.current;
        if (!view) return;
        const clamped = Math.max(1, Math.min(view.state.doc.lines, line));
        const info = view.state.doc.line(clamped);
        view.dispatch({
          selection: { anchor: info.from, head: info.to },
          effects: EditorView.scrollIntoView(info.from, { y: 'center' }),
        });
        view.focus();
      },
      insertAtCursor(snippet: string) {
        const view = viewRef.current;
        if (!view) {
          onChangeRef.current(`${code.trimEnd()}\n\n${snippet}\n`);
          return;
        }
        const sel = view.state.selection.main;
        view.dispatch({
          changes: { from: sel.from, to: sel.to, insert: snippet },
          selection: { anchor: sel.from + snippet.length },
        });
        view.focus();
      },
    }));

    const handleCopy = async () => {
      const text = viewRef.current?.state.doc.toString() ?? code;
      try {
        await navigator.clipboard.writeText(text);
        flash('copied');
      } catch {
        // Fallback selection copy
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        flash('copied');
      }
    };

    const handlePaste = async () => {
      try {
        const clip = await navigator.clipboard.readText();
        if (clip !== undefined) {
          onChangeCode(clip);
          flash('pasted');
        }
      } catch {
        viewRef.current?.focus();
      }
    };

    const handleClear = () => {
      onChangeCode('');
      flash('cleared');
      viewRef.current?.focus();
    };

    const activeMeta = SUPPORTED_LANGUAGES.find((l) => l.id === language)!;
    const htmlDetected = language === 'html-js' && isHtmlDocument(code);

    return (
      <div className="w-full h-full flex flex-col bg-[#06070B] overflow-hidden">
        {/* Editor Header: Strictly 3 Languages + Paste / Clear / Copy */}
        <div className="shrink-0 px-2 py-1.5 border-b border-white/10 bg-black/80 flex flex-wrap items-center justify-between gap-1.5">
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
                      ? 'bg-gradient-to-r from-[#00F0FF] to-[#8A2BE2] text-black shadow-[0_0_10px_rgba(0,240,255,0.3)]'
                      : 'text-slate-300 bg-white/5 hover:bg-white/10'
                  }`}
                >
                  {lang.shortLabel}
                </button>
              );
            })}
            <span className="hidden md:inline-block ml-1 px-2 py-0.5 rounded bg-white/5 text-[10px] font-mono text-cyan-300">
              {htmlDetected ? 'index.html' : `main.${activeMeta.fileExt}`}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => void handlePaste()}
              title="Paste from Clipboard"
              className="xo-focusable flex items-center gap-1 px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-[11px] font-semibold text-slate-200 cursor-pointer"
            >
              {flashAction === 'pasted' ? <Check className="w-3 h-3 text-emerald-400" /> : <ClipboardPaste className="w-3 h-3 text-cyan-300" />}
              <span>{flashAction === 'pasted' ? 'Pasted' : 'Paste'}</span>
            </button>
            <button
              type="button"
              onClick={handleClear}
              title="Clear Editor"
              className="xo-focusable flex items-center gap-1 px-2 py-1 rounded-lg bg-white/5 hover:bg-rose-500/20 text-[11px] font-semibold text-slate-200 cursor-pointer"
            >
              <Eraser className="w-3 h-3 text-rose-300" />
              <span>{flashAction === 'cleared' ? 'Cleared' : 'Clear'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopy()}
              title="Copy All Code"
              className="xo-focusable flex items-center gap-1 px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-[11px] font-semibold text-slate-200 cursor-pointer"
            >
              {flashAction === 'copied' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3 text-violet-300" />}
              <span>{flashAction === 'copied' ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        </div>

        {/* Inline Runtime / Compiler Error Banner */}
        {errorMessage && (
          <div className="shrink-0 px-3 py-1.5 bg-rose-500/15 border-b border-rose-500/35 text-[11px] font-mono text-rose-200 truncate">
            {errorLine ? `Line ${errorLine}: ` : ''}
            {errorMessage}
          </div>
        )}

        {/* CodeMirror 6 Mount Container */}
        <div ref={hostRef} className="flex-1 min-h-0 overflow-hidden" />
      </div>
    );
  }
);
