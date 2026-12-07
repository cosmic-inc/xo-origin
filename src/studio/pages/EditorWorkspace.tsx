/**
 * EditorWorkspace.tsx — Minimalist Full-Screen Game Viewport + Floating HUD + AI Chat Bar
 */

import {
  ArrowLeft,
  Code2,
  Download,
  FileArchive,
  FileCode2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { aiProvider } from '../../ai/AIProvider';
import { CodeGenerator } from '../../ai/CodeGenerator';
import { SmartAssetImporter } from '../../ai/SmartAssetImporter';
import type { Engine } from '../../engine/core/Engine';
import type { SandboxError } from '../../engine/core/Sandbox';
import { ProjectExporter } from '../../exporter/ProjectExporter';
import type { AssetRecord, ProjectRecord, StudioSettings } from '../../hub/AssetSchema';
import { ChatCommandBar } from '../components/ChatCommandBar';
import { LiveViewport, type EngineTelemetry } from '../components/LiveViewport';

interface EditorWorkspaceProps {
  project: ProjectRecord;
  settings: StudioSettings;
  pendingAssetToUse: AssetRecord | null;
  onConsumePendingAsset: () => void;
  onUpdateProject: (updated: ProjectRecord) => void;
  onBackToProjects: () => void;
}

export function EditorWorkspace({
  project,
  settings,
  pendingAssetToUse,
  onConsumePendingAsset,
  onUpdateProject,
  onBackToProjects,
}: EditorWorkspaceProps) {
  const engineRef = useRef<Engine | null>(null);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [busyAI, setBusyAI] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [codeModalOpen, setCodeModalOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [telemetry, setTelemetry] = useState<EngineTelemetry>({
    fps: 60,
    frameTimeMs: 16.6,
    drawCalls: 2,
    entities: 0,
    ramMB: 48,
    backend: 'webgl2',
    tierLabel: 'Auto',
    inputMode: 'keyboard',
    score: 0,
  });

  const handleEngineReady = useCallback(
    (engine: Engine) => {
      engineRef.current = engine;
      engine.events.on('scene:message', (msg) => {
        setStatusNote(msg.text);
        setTimeout(() => setStatusNote(null), 3500);
      });

      if (pendingAssetToUse) {
        void SmartAssetImporter.spawnSmartPrefab(
          engine,
          pendingAssetToUse.name,
          engine.camera.x,
          engine.camera.y - 60,
          pendingAssetToUse.type !== 'sfx' ? pendingAssetToUse.dataUrlOrJson : undefined
        );
        onConsumePendingAsset();
      }
    },
    [pendingAssetToUse, onConsumePendingAsset]
  );

  useEffect(() => {
    const engine = engineRef.current;
    if (engine && pendingAssetToUse) {
      void SmartAssetImporter.spawnSmartPrefab(
        engine,
        pendingAssetToUse.name,
        engine.camera.x,
        engine.camera.y - 60,
        pendingAssetToUse.type !== 'sfx' ? pendingAssetToUse.dataUrlOrJson : undefined
      );
      onConsumePendingAsset();
    }
  }, [pendingAssetToUse, onConsumePendingAsset]);

  const handleTogglePause = () => {
    const engine = engineRef.current;
    if (!engine) return;
    const next = !engine.isPaused();
    engine.setPaused(next);
    setPaused(next);
  };

  const handleReset = () => {
    setPaused(false);
    void engineRef.current?.reset();
  };

  const handleToggleMute = () => {
    const engine = engineRef.current;
    if (!engine) return;
    const next = !muted;
    engine.audio.setMuted(next);
    setMuted(next);
  };

  const handleCommand = async (cmd: string) => {
    const engine = engineRef.current;
    if (!engine) return;
    setBusyAI(true);
    try {
      const plan = await aiProvider.interpretCommand(cmd, settings);
      const snippets = await CodeGenerator.applyActionPlan(engine, plan, async (newTemplate) => {
        onUpdateProject({
          ...project,
          template: newTemplate,
          code: CodeGenerator.generateStarterCode(project.name, newTemplate),
          updatedAt: Date.now(),
        });
      });

      if (snippets.length > 0) {
        onUpdateProject({
          ...project,
          code: `${project.code.trimEnd()}\n\n// AI Command: ${cmd}\n${snippets.join('\n')}\n`,
          updatedAt: Date.now(),
        });
      }
      setStatusNote(plan.reply);
      setTimeout(() => setStatusNote(null), 4000);
    } finally {
      setBusyAI(false);
    }
  };

  const handleAskAIToFix = (err: SandboxError) => {
    const patch = CodeGenerator.buildAutoFixSuggestion(err.message);
    onUpdateProject({
      ...project,
      code: `${project.code.trimEnd()}\n\n${patch}\n`,
      updatedAt: Date.now(),
    });
    setStatusNote('AI Sandbox Recovery patched script & reset scene.');
    setTimeout(() => setStatusNote(null), 4000);
  };

  return (
    <div className="relative w-full h-full bg-black overflow-hidden">
      {/* Live Engine Canvas (100% Full Viewport) */}
      <LiveViewport
        template={project.template}
        onEngineReady={handleEngineReady}
        onTelemetry={setTelemetry}
        onAskAIToFix={handleAskAIToFix}
      />

      {/* Top-Left Minimal Project Pill + Score */}
      <div className="absolute top-3 left-3 z-20 flex items-center gap-2">
        <button
          type="button"
          onClick={onBackToProjects}
          className="xo-focusable xo-glass px-3.5 py-2 rounded-full flex items-center gap-2 text-xs font-semibold text-white hover:border-cyan-400/40 transition cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 text-[#00F0FF]" />
          <span className="max-w-[120px] sm:max-w-[180px] truncate">{project.name}</span>
        </button>

        <div className="xo-glass px-3 py-2 rounded-full text-xs font-mono text-cyan-300 hidden sm:flex items-center gap-2">
          <span>Score: {telemetry.score}</span>
          <span className="text-white/20">|</span>
          <span className="uppercase text-[10px] text-slate-300">{telemetry.inputMode}</span>
        </div>
      </div>

      {/* Top-Right Minimal Floating Controls */}
      <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5 sm:gap-2">
        <div className="xo-glass px-3 py-1.5 rounded-full text-[11px] font-mono text-slate-200 hidden md:flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
          <span>{telemetry.fps} FPS</span>
          <span className="text-white/20">•</span>
          <span>{telemetry.ramMB} MB</span>
          <span className="text-white/20">•</span>
          <span className="uppercase text-cyan-300">{telemetry.backend}</span>
        </div>

        <button
          type="button"
          aria-label={paused ? 'Play' : 'Pause'}
          onClick={handleTogglePause}
          className="xo-focusable xo-glass p-2.5 rounded-full text-white hover:text-[#00F0FF] transition cursor-pointer"
        >
          {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
        </button>

        <button
          type="button"
          aria-label="Reset Scene"
          onClick={handleReset}
          className="xo-focusable xo-glass p-2.5 rounded-full text-white hover:text-[#00F0FF] transition cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
        </button>

        <button
          type="button"
          aria-label={muted ? 'Unmute' : 'Mute'}
          onClick={handleToggleMute}
          className="xo-focusable xo-glass p-2.5 rounded-full text-white hover:text-[#00F0FF] transition cursor-pointer"
        >
          {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={() => setCodeModalOpen(true)}
          className="xo-focusable xo-glass px-3 py-2 rounded-full text-xs font-semibold text-white hover:border-cyan-400/40 flex items-center gap-1.5 transition cursor-pointer"
        >
          <Code2 className="w-4 h-4 text-violet-400" />
          <span className="hidden sm:inline">View Code</span>
        </button>

        <button
          type="button"
          onClick={() => setExportModalOpen(true)}
          className="xo-focusable px-3.5 py-2 rounded-full text-xs font-bold bg-gradient-to-r from-[#00F0FF] to-[#8A2BE2] text-black flex items-center gap-1.5 shadow-[0_0_18px_rgba(0,240,255,0.4)] cursor-pointer"
        >
          <Download className="w-4 h-4" />
          <span className="hidden sm:inline">Export</span>
        </button>
      </div>

      {/* Bottom Floating Pill Chat Command Bar */}
      <div className="absolute bottom-4 left-0 right-0 z-20 pointer-events-none">
        <div className="pointer-events-auto">
          <ChatCommandBar
            busy={busyAI}
            statusNote={statusNote}
            onSubmitCommand={(cmd) => void handleCommand(cmd)}
          />
        </div>
      </div>

      {/* View Code Modal */}
      {codeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
          <div className="xo-glass-strong w-full max-w-3xl max-h-[82vh] rounded-3xl p-5 flex flex-col border border-white/15">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div className="flex items-center gap-2">
                <FileCode2 className="w-5 h-5 text-[#00F0FF]" />
                <h3 className="text-sm font-bold text-white">Clean TypeScript Game Script</h3>
              </div>
              <button
                type="button"
                onClick={() => setCodeModalOpen(false)}
                className="xo-focusable p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <pre className="mt-3 flex-1 overflow-auto rounded-2xl bg-black/80 p-4 text-xs font-mono text-cyan-200 leading-relaxed border border-white/5">
              {project.code}
            </pre>
          </div>
        </div>
      )}

      {/* Clean Export Modal */}
      {exportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
          <div className="xo-glass-strong w-full max-w-md rounded-3xl p-6 border border-white/15 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Export Clean Bundle</h3>
              <button
                type="button"
                onClick={() => setExportModalOpen(false)}
                className="xo-focusable p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-400">
              Export standalone playable builds or a clean GitHub-ready repository bundle with zero Studio overhead.
            </p>

            <button
              type="button"
              onClick={() => {
                const html = ProjectExporter.buildPlayableHTML(project);
                ProjectExporter.triggerDownload(
                  new Blob([html], { type: 'text/html' }),
                  `${project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.html`
                );
              }}
              className="xo-focusable w-full p-4 rounded-2xl xo-glass hover:border-cyan-400/50 flex items-center gap-3 text-left transition cursor-pointer"
            >
              <FileCode2 className="w-6 h-6 text-[#00F0FF] shrink-0" />
              <div>
                <div className="text-sm font-bold text-white">Single-File Playable HTML5</div>
                <div className="text-xs text-slate-400">100% offline playable on Mobile & Smart TV</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                const zip = ProjectExporter.buildGitHubZip(project);
                ProjectExporter.triggerDownload(
                  zip,
                  `${project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-github.zip`
                );
              }}
              className="xo-focusable w-full p-4 rounded-2xl xo-glass hover:border-violet-400/50 flex items-center gap-3 text-left transition cursor-pointer"
            >
              <FileArchive className="w-6 h-6 text-violet-400 shrink-0" />
              <div>
                <div className="text-sm font-bold text-white">Clean GitHub Project ZIP</div>
                <div className="text-xs text-slate-400">
                  Includes game.ts, assets.json, package.json & deploy.yml
                </div>
              </div>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
