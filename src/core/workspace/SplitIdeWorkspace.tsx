/**
 * /core/workspace/SplitIdeWorkspace.tsx — Mobile-First 50/50 Split-Screen Direct-Coding IDE
 * - Supports HTML5 Full Document Iframe Sandbox (`<!DOCTYPE html>`) + Pure JS Engine API + Rust/C++ Wasm
 * - CodeMirror 6 editor with HTML/JS/Rust/C++ highlighting, Paste/Clear/Copy, and error markers
 * - Fullscreen Preview toggle + Touch/Scroll lock + Collapsible Telemetry Pill
 */

import { GripHorizontal, GripVertical } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { assetVault } from '../assets/AssetVault';
import { buildSandboxedHtmlSrcDoc, isHtmlDocument } from '../languages/HtmlDocumentDetector';
import type { EngineLanguage } from '../languages/LanguageTypes';
import { STARTER_CODE_BY_LANGUAGE } from '../languages/StarterTemplates';
import { EngineRuntime } from '../runtime/EngineRuntime';
import type { RuntimeLogEntry, RuntimeTelemetry } from '../runtime/EventBus';
import { AssetHubModal } from './AssetHubModal';
import { BottomActionBar } from './BottomActionBar';
import { CodeEditorPane, type CodeEditorHandle } from './CodeEditorPane';
import { GitHubPushModal } from './GitHubPushModal';
import { LivePreviewPane } from './LivePreviewPane';
import type { WorkspaceProject } from './ProjectExporter';
import { ToolsDrawer } from './ToolsDrawer';

const PROJECT_STORAGE_KEY = 'xo_origin_ide_project_v2';
const PAT_STORAGE_KEY = 'xo_origin_github_pat_v2';

function loadInitialProject(): WorkspaceProject {
  try {
    const raw = localStorage.getItem(PROJECT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as WorkspaceProject;
      if (parsed && parsed.codeByLanguage) return parsed;
    }
  } catch {
    // fallback
  }
  return {
    id: 'xo_direct_project',
    name: 'XO Origin Game',
    language: 'html-js',
    codeByLanguage: { ...STARTER_CODE_BY_LANGUAGE },
    updatedAt: Date.now(),
  };
}

export function SplitIdeWorkspace() {
  const [project, setProject] = useState<WorkspaceProject>(() => loadInitialProject());
  const [splitPercent, setSplitPercent] = useState(50);
  const [isLandscape, setIsLandscape] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 820 : true
  );
  const [fullscreen, setFullscreen] = useState(false);

  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const splitAreaRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<CodeEditorHandle | null>(null);
  const runtimeRef = useRef<EngineRuntime | null>(null);
  const draggingRef = useRef(false);

  const [runtimeInstance, setRuntimeInstance] = useState<EngineRuntime | null>(null);
  const [iframeSrcDoc, setIframeSrcDoc] = useState<string | null>(null);
  const [iframeRunId, setIframeRunId] = useState(0);
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [logs, setLogs] = useState<RuntimeLogEntry[]>([]);
  const [activeError, setActiveError] = useState<RuntimeLogEntry | null>(null);

  const [toolsOpen, setToolsOpen] = useState(false);
  const [assetsOpen, setAssetsOpen] = useState(false);
  const [githubOpen, setGithubOpen] = useState(false);
  const [savedPat, setSavedPat] = useState(() => {
    try {
      return localStorage.getItem(PAT_STORAGE_KEY) ?? '';
    } catch {
      return '';
    }
  });

  const [telemetry, setTelemetry] = useState<RuntimeTelemetry>({
    fps: 60,
    frameTimeMs: 16.6,
    drawCalls: 1,
    quadCount: 0,
    entityCount: 0,
    particleCount: 0,
    memoryMB: 38,
    backend: 'webgl2',
    inputMode: 'keyboard',
  });

  useEffect(() => {
    try {
      localStorage.setItem(PROJECT_STORAGE_KEY, JSON.stringify(project));
    } catch {
      // ignore
    }
  }, [project]);

  useEffect(() => {
    const onResize = () => setIsLandscape(window.innerWidth >= 820);
    const onFsChange = () => {
      if (!document.fullscreenElement) setFullscreen(false);
    };
    window.addEventListener('resize', onResize);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      window.removeEventListener('resize', onResize);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, []);

  // Listen to Sandboxed HTML5 Iframe Bridge messages (errors, console logs, FPS)
  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      const data = ev.data as {
        __xoIframeBridge?: boolean;
        type?: 'error' | 'log' | 'telemetry';
        payload?: {
          message?: string;
          line?: number;
          column?: number;
          level?: 'info' | 'warn' | 'error';
          fps?: number;
          frameTimeMs?: number;
        };
      } | null;

      if (!data || !data.__xoIframeBridge || !data.payload) return;

      if (data.type === 'telemetry') {
        setTelemetry((prev) => ({
          ...prev,
          fps: data.payload?.fps ?? prev.fps,
          frameTimeMs: data.payload?.frameTimeMs ?? prev.frameTimeMs,
        }));
      } else if (data.type === 'error') {
        const entry: RuntimeLogEntry = {
          level: 'error',
          source: 'HTML5 Sandbox',
          message: data.payload.message ?? 'Runtime error',
          line: data.payload.line,
          column: data.payload.column,
          timestamp: Date.now(),
        };
        setActiveError(entry);
        setLogs((prev) => [entry, ...prev].slice(0, 100));
      } else if (data.type === 'log') {
        const lvl = data.payload.level ?? 'info';
        const entry: RuntimeLogEntry = {
          level: lvl,
          source: 'HTML5 Console',
          message: data.payload.message ?? '',
          timestamp: Date.now(),
        };
        if (lvl === 'error') setActiveError(entry);
        setLogs((prev) => [entry, ...prev].slice(0, 100));
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  // Boot EngineRuntime cleanly (WebGPU primary -> WebGL2 fallback)
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = previewContainerRef.current;
    if (!canvas || !container) return;

    let disposed = false;
    let ro: ResizeObserver | null = null;
    let unsubTelemetry = () => {};
    let unsubLog = () => {};
    let unsubErr = () => {};
    let unsubState = () => {};

    void EngineRuntime.create(canvas, container).then(async (rt) => {
      if (disposed) {
        rt.destroy();
        return;
      }
      runtimeRef.current = rt;
      setRuntimeInstance(rt);

      unsubTelemetry = rt.events.on('runtime:telemetry', (t) => {
        setTelemetry(t);
      });
      unsubLog = rt.events.on('runtime:log', (entry) => {
        setLogs((prev) => [entry, ...prev].slice(0, 100));
      });
      unsubErr = rt.events.on('runtime:error', (err) => {
        setActiveError(err);
      });
      unsubState = rt.events.on('runtime:state', (st) => {
        setRunning(st.running);
        setPaused(st.paused);
      });

      ro = new ResizeObserver((entries) => {
        const rect = entries[0]?.contentRect;
        if (rect) rt.resize(rect.width, rect.height);
      });
      ro.observe(container);

      const initialCode = project.codeByLanguage[project.language];
      if (project.language === 'html-js' && isHtmlDocument(initialCode)) {
        setIframeSrcDoc(buildSandboxedHtmlSrcDoc(initialCode));
        setIframeRunId((n) => n + 1);
        setRunning(true);
      } else {
        await rt.runCode(project.language, initialCode);
      }
    });

    return () => {
      disposed = true;
      ro?.disconnect();
      unsubTelemetry();
      unsubLog();
      unsubErr();
      unsubState();
      runtimeRef.current?.destroy();
      runtimeRef.current = null;
    };
  }, []);

  // Re-attach ResizeObserver cleanly whenever canvas mounts back from iframe mode
  useEffect(() => {
    if (iframeSrcDoc === null && runtimeRef.current && previewContainerRef.current) {
      const rect = previewContainerRef.current.getBoundingClientRect();
      runtimeRef.current.resize(rect.width, rect.height);
    }
  }, [iframeSrcDoc, fullscreen, splitPercent, isLandscape]);

  // Draggable Split Divider
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!draggingRef.current || !splitAreaRef.current) return;
      const rect = splitAreaRef.current.getBoundingClientRect();
      const rawPct = isLandscape
        ? ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100
        : ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100;
      setSplitPercent(Math.max(25, Math.min(75, rawPct)));
    };
    const onUp = () => {
      draggingRef.current = false;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [isLandscape]);

  const executeActiveCode = async (
    lang = project.language,
    code = project.codeByLanguage[project.language]
  ) => {
    const rt = runtimeRef.current;
    setActiveError(null);

    if (lang === 'html-js' && isHtmlDocument(code)) {
      rt?.stop();
      setIframeSrcDoc(buildSandboxedHtmlSrcDoc(code));
      setIframeRunId((n) => n + 1);
      setRunning(true);
      setPaused(false);
      const entry: RuntimeLogEntry = {
        level: 'info',
        source: 'HTML5 Sandbox',
        message: 'Loaded full HTML5 document in sandboxed iframe.',
        timestamp: Date.now(),
      };
      setLogs((prev) => [entry, ...prev].slice(0, 100));
      return;
    }

    setIframeSrcDoc(null);
    if (!rt) return;
    await rt.runCode(lang, code);
  };

  const handleToggleRun = () => {
    if (running) {
      runtimeRef.current?.stop();
      if (iframeSrcDoc !== null) {
        setIframeSrcDoc(null);
      }
      setRunning(false);
    } else {
      void executeActiveCode();
    }
  };

  const handleSwitchLanguage = (nextLang: EngineLanguage) => {
    setProject((prev) => ({
      ...prev,
      language: nextLang,
      updatedAt: Date.now(),
    }));
    setActiveError(null);
    void executeActiveCode(nextLang, project.codeByLanguage[nextLang]);
  };

  const handleCodeChange = (nextCode: string) => {
    setProject((prev) => ({
      ...prev,
      codeByLanguage: {
        ...prev.codeByLanguage,
        [prev.language]: nextCode,
      },
      updatedAt: Date.now(),
    }));
  };

  const handleToggleFullscreen = () => {
    setFullscreen((prev) => {
      const next = !prev;
      const el = previewContainerRef.current;
      if (next && el && typeof el.requestFullscreen === 'function') {
        void el.requestFullscreen().catch(() => {});
      } else if (!next && typeof document !== 'undefined' && document.fullscreenElement) {
        void document.exitFullscreen().catch(() => {});
      }
      return next;
    });
  };

  const errorCount = logs.filter((l) => l.level === 'error').length;

  return (
    <div className="w-full h-full bg-black text-white flex flex-col overflow-hidden overscroll-none">
      {/* Compact Top Brand Strip */}
      <header className="shrink-0 h-10 px-3 border-b border-white/10 bg-[#05060A] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <img src="./default-assets/xo-logo.svg" alt="XO Origin" className="w-6 h-6 rounded-lg shrink-0" />
          <input
            type="text"
            value={project.name}
            onChange={(e) => setProject((p) => ({ ...p, name: e.target.value, updatedAt: Date.now() }))}
            aria-label="Project Name"
            className="bg-transparent text-xs sm:text-sm font-bold text-white outline-none border-b border-transparent focus:border-cyan-400 truncate max-w-[160px] sm:max-w-xs"
          />
          {project.githubRepo && (
            <span className="hidden sm:inline text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-400/30">
              {project.githubRepo}
            </span>
          )}
        </div>

        <div className="text-[10px] font-mono text-slate-400 flex items-center gap-2 shrink-0">
          <span className="hidden sm:inline">6-Core Direct IDE</span>
          <span className="px-2 py-0.5 rounded-full bg-cyan-400/15 text-cyan-300 font-bold uppercase">
            {iframeSrcDoc !== null ? 'HTML5' : telemetry.backend}
          </span>
        </div>
      </header>

      {/* 50/50 Split-Screen Area */}
      <div
        ref={splitAreaRef}
        className={`flex-1 min-h-0 flex ${isLandscape ? 'flex-row' : 'flex-col'} overflow-hidden`}
      >
        {/* 50% Live Game Preview */}
        <div
          style={isLandscape ? { width: `${splitPercent}%` } : { height: `${splitPercent}%` }}
          className="min-w-0 min-h-0 overflow-hidden"
        >
          <LivePreviewPane
            runtime={runtimeInstance}
            containerRef={previewContainerRef}
            canvasRef={canvasRef}
            iframeSrcDoc={iframeSrcDoc}
            iframeRunId={iframeRunId}
            telemetry={telemetry}
            paused={paused}
            fullscreen={fullscreen}
            onToggleFullscreen={handleToggleFullscreen}
            onTogglePause={() => runtimeRef.current?.setPaused(!paused)}
            onHotReload={() => void executeActiveCode()}
          />
        </div>

        {/* Draggable Split Divider */}
        <div
          role="separator"
          aria-orientation={isLandscape ? 'vertical' : 'horizontal'}
          onPointerDown={() => {
            draggingRef.current = true;
          }}
          className={`shrink-0 bg-white/10 hover:bg-cyan-400/50 transition flex items-center justify-center touch-none ${
            isLandscape ? 'w-2 cursor-col-resize' : 'h-2 cursor-row-resize'
          }`}
        >
          {isLandscape ? (
            <GripVertical className="w-3 h-3 text-slate-400" />
          ) : (
            <GripHorizontal className="w-3 h-3 text-slate-400" />
          )}
        </div>

        {/* 50% Direct-Coding Editor (CodeMirror 6) */}
        <div className="flex-1 min-w-0 min-h-0 overflow-hidden">
          <CodeEditorPane
            ref={editorRef}
            language={project.language}
            code={project.codeByLanguage[project.language]}
            errorLine={activeError?.line}
            errorMessage={activeError?.message}
            onChangeLanguage={handleSwitchLanguage}
            onChangeCode={handleCodeChange}
          />
        </div>
      </div>

      {/* Compact Mobile-Safe Bottom Action Bar */}
      <BottomActionBar
        running={running}
        errorCount={errorCount}
        onToggleRun={handleToggleRun}
        onOpenTools={() => setToolsOpen(true)}
        onOpenAssets={() => setAssetsOpen(true)}
        onOpenGitHub={() => setGithubOpen(true)}
      />

      {/* Modals & Drawers */}
      {toolsOpen && (
        <ToolsDrawer
          telemetry={telemetry}
          entities={runtimeRef.current?.getEntities() ?? []}
          logs={logs}
          atlasUsedPercent={runtimeRef.current?.atlas.getUsedPercent() ?? 0}
          onJumpToLine={(ln) => editorRef.current?.focusLine(ln)}
          onClearLogs={() => {
            setLogs([]);
            setActiveError(null);
          }}
          onClose={() => setToolsOpen(false)}
        />
      )}

      {assetsOpen && (
        <AssetHubModal
          runtime={runtimeInstance}
          language={project.language}
          onInsertSnippet={(snippet) => editorRef.current?.insertAtCursor(`\n${snippet}\n`)}
          onClose={() => setAssetsOpen(false)}
        />
      )}

      {githubOpen && (
        <GitHubPushModal
          project={project}
          assets={assetVault.list()}
          savedPat={savedPat}
          onSavePat={(p) => {
            setSavedPat(p);
            try {
              localStorage.setItem(PAT_STORAGE_KEY, p);
            } catch {
              // ignore
            }
          }}
          onUpdateRepo={(repo) => setProject((p) => ({ ...p, githubRepo: repo }))}
          onClose={() => setGithubOpen(false)}
        />
      )}
    </div>
  );
}
