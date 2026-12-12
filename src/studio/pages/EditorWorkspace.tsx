/**
 * EditorWorkspace.tsx — Minimalist Full-Screen Game Viewport + Floating HUD + AI Chat Bar
 */

import {
  ArrowLeft,
  Code2,
  Download,
  FileArchive,
  FileCode2,
  Github,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Smartphone,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { aiProvider } from '../../ai/AIProvider';
import { CodeGenerator } from '../../ai/CodeGenerator';
import { ProceduralArtGen } from '../../ai/ProceduralArtGen';
import { SmartAssetImporter } from '../../ai/SmartAssetImporter';
import { SoundPromptGen } from '../../ai/SoundPromptGen';
import type { Engine } from '../../engine/core/Engine';
import type { Entity } from '../../engine/core/Entity';
import type { SandboxError } from '../../engine/core/Sandbox';
import { ScriptRunner } from '../../engine/core/ScriptRunner';
import { CodeFormatter } from '../../exporter/CodeFormatter';
import { GitHubPublisher, type GitHubPublishResult } from '../../exporter/GitHubPublisher';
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
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [inspectorEntities, setInspectorEntities] = useState<Entity[]>([]);
  const [draftCode, setDraftCode] = useState(project.code);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [repoName, setRepoName] = useState(() => CodeFormatter.slugify(project.name));
  const [repoPrivate, setRepoPrivate] = useState(false);
  const [inlinePat, setInlinePat] = useState(settings.githubPat);
  const [publishing, setPublishing] = useState(false);
  const [publishProgress, setPublishProgress] = useState<string | null>(null);
  const [publishResult, setPublishResult] = useState<GitHubPublishResult | null>(null);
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
    setDraftCode(project.code);
  }, [project.code]);

  useEffect(() => {
    if (!inspectorOpen) return;
    const refresh = () => {
      const eng = engineRef.current;
      if (eng) setInspectorEntities([...eng.scene.getAll()]);
    };
    refresh();
    const id = setInterval(refresh, 400);
    return () => clearInterval(id);
  }, [inspectorOpen]);

  const handleRunLiveScript = async () => {
    const engine = engineRef.current;
    if (!engine) return;
    onUpdateProject({ ...project, code: draftCode, updatedAt: Date.now() });
    const ok = await ScriptRunner.runInEngine(engine, project.id, project.name, draftCode, {
      ProceduralArtGen,
      SmartAssetImporter,
      SoundPromptGen,
    });
    if (ok) {
      setCodeModalOpen(false);
      setStatusNote('Live script hot-reloaded in Sandbox');
      setTimeout(() => setStatusNote(null), 3500);
    }
  };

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
          onClick={() => setInspectorOpen((v) => !v)}
          className={`xo-focusable xo-glass px-3 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
            inspectorOpen ? 'border-cyan-400/60 text-[#00F0FF]' : 'text-white hover:border-cyan-400/40'
          }`}
        >
          <Layers className="w-4 h-4 text-[#00F0FF]" />
          <span className="hidden sm:inline">Inspector</span>
        </button>

        <button
          type="button"
          onClick={() => setCodeModalOpen(true)}
          className="xo-focusable xo-glass px-3 py-2 rounded-full text-xs font-semibold text-white hover:border-cyan-400/40 flex items-center gap-1.5 transition cursor-pointer"
        >
          <Code2 className="w-4 h-4 text-violet-400" />
          <span className="hidden sm:inline">Code</span>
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

      {/* Toggleable Scene Entity Inspector Drawer */}
      {inspectorOpen && (
        <aside className="absolute top-16 right-3 z-20 w-72 max-h-[62vh] xo-glass-strong rounded-3xl p-4 flex flex-col border border-white/15 shadow-2xl">
          <div className="flex items-center justify-between pb-2.5 border-b border-white/10">
            <div>
              <h3 className="text-xs font-bold text-white uppercase tracking-wider">Scene Inspector</h3>
              <p className="text-[10px] text-cyan-300 font-mono">MCP Bridge: window.__XO_ORIGIN_MCP__</p>
            </div>
            <button
              type="button"
              onClick={() => setInspectorOpen(false)}
              className="xo-focusable p-1 rounded-full text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="mt-2.5 flex-1 overflow-y-auto space-y-2 pr-1">
            {inspectorEntities.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">No entities in scene.</p>
            ) : (
              inspectorEntities.map((ent) => (
                <div
                  key={ent.id}
                  className="p-2.5 rounded-2xl bg-black/50 border border-white/10 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">{ent.name}</div>
                    <div className="text-[10px] font-mono text-slate-400">
                      #{ent.tag} • ({Math.round(ent.x)}, {Math.round(ent.y)}) • glow {ent.glow.toFixed(1)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      title="Boost Glow"
                      onClick={() => {
                        ent.glow = ent.glow > 1.2 ? 0.4 : 1.6;
                      }}
                      className="xo-focusable px-2 py-1 rounded-full bg-cyan-400/15 text-cyan-300 text-[10px] font-bold cursor-pointer"
                    >
                      Glow
                    </button>
                    <button
                      type="button"
                      title="Remove Entity"
                      onClick={() => {
                        engineRef.current?.scene.remove(ent.id);
                        setInspectorEntities((prev) => prev.filter((x) => x.id !== ent.id));
                      }}
                      className="xo-focusable p-1 rounded-full text-slate-400 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </aside>
      )}

      {/* Live Code Editor & Sandbox Runner Modal */}
      {codeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
          <div className="xo-glass-strong w-full max-w-3xl h-[82vh] rounded-3xl p-5 flex flex-col border border-white/15">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div className="flex items-center gap-2">
                <FileCode2 className="w-5 h-5 text-[#00F0FF]" />
                <h3 className="text-sm font-bold text-white">Live Game Script (Sandbox Protected)</h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleRunLiveScript()}
                  className="xo-focusable px-4 py-1.5 rounded-full text-xs font-bold bg-gradient-to-r from-[#00F0FF] to-[#8A2BE2] text-black flex items-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  Run Live Script
                </button>
                <button
                  type="button"
                  onClick={() => setCodeModalOpen(false)}
                  className="xo-focusable p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <textarea
              value={draftCode}
              onChange={(e) => setDraftCode(e.target.value)}
              spellCheck={false}
              className="mt-3 flex-1 w-full resize-none rounded-2xl bg-black/85 p-4 text-xs font-mono text-cyan-200 leading-relaxed border border-white/10 focus:border-cyan-400 outline-none"
            />
          </div>
        </div>
      )}

      {/* Clean Export & Direct GitHub Publish Modal */}
      {exportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
          <div className="xo-glass-strong w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl p-6 border border-white/15 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Export & Publish Game</h3>
              <button
                type="button"
                onClick={() => setExportModalOpen(false)}
                className="xo-focusable p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Push Directly to GitHub (Pages + Android/TV APK) */}
            <div className="p-4 rounded-2xl bg-black/55 border border-cyan-400/30 space-y-3">
              <div className="flex items-center gap-2">
                <Github className="w-5 h-5 text-[#00F0FF]" />
                <div>
                  <div className="text-sm font-bold text-white">Push Directly to GitHub</div>
                  <div className="text-[11px] text-slate-400">
                    No download needed — pushes full source + Pages & Android/TV APK workflows
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={repoName}
                  onChange={(e) => setRepoName(e.target.value)}
                  placeholder="new-game-repo"
                  className="xo-focusable px-3 py-2 rounded-xl bg-black/70 border border-white/10 text-xs text-white outline-none focus:border-cyan-400"
                />
                <input
                  type="password"
                  value={inlinePat}
                  onChange={(e) => setInlinePat(e.target.value)}
                  placeholder="GitHub PAT (ghp_...)"
                  className="xo-focusable px-3 py-2 rounded-xl bg-black/70 border border-white/10 text-xs text-white outline-none focus:border-cyan-400"
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={repoPrivate}
                    onChange={(e) => setRepoPrivate(e.target.checked)}
                    className="accent-cyan-400"
                  />
                  Private Repo
                </label>
                <button
                  type="button"
                  disabled={publishing}
                  onClick={async () => {
                    setPublishing(true);
                    setPublishResult(null);
                    const res = await GitHubPublisher.publish({
                      project,
                      repoName,
                      isPrivate: repoPrivate,
                      githubPat: inlinePat || settings.githubPat,
                      onProgress: setPublishProgress,
                    });
                    setPublishResult(res);
                    setPublishProgress(null);
                    setPublishing(false);
                    if (res.ok && res.repoFullName) {
                      onUpdateProject({ ...project, githubRepo: res.repoFullName, updatedAt: Date.now() });
                    }
                  }}
                  className="xo-focusable px-4 py-2 rounded-full text-xs font-bold bg-gradient-to-r from-[#00F0FF] to-[#8A2BE2] text-black disabled:opacity-50 cursor-pointer"
                >
                  {publishing ? 'Publishing...' : 'Create Repo & Push'}
                </button>
              </div>

              {publishProgress && <div className="text-[11px] text-cyan-300 font-mono">{publishProgress}</div>}
              {publishResult && (
                <div
                  className={`p-3 rounded-xl text-xs space-y-1 ${
                    publishResult.ok
                      ? 'bg-emerald-500/15 border border-emerald-400/30 text-emerald-200'
                      : 'bg-rose-500/15 border border-rose-400/30 text-rose-200'
                  }`}
                >
                  <div className="font-semibold">{publishResult.message}</div>
                  {publishResult.repoUrl && (
                    <div className="flex flex-wrap gap-3 pt-1 text-[11px]">
                      <a href={publishResult.repoUrl} target="_blank" rel="noreferrer" className="underline text-cyan-300">
                        GitHub Repo
                      </a>
                      {publishResult.pagesUrl && (
                        <a href={publishResult.pagesUrl} target="_blank" rel="noreferrer" className="underline text-cyan-300">
                          Live Pages URL
                        </a>
                      )}
                      {publishResult.actionsUrl && (
                        <a href={publishResult.actionsUrl} target="_blank" rel="noreferrer" className="underline text-violet-300">
                          APK & Deploy Actions
                        </a>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                const html = ProjectExporter.buildPlayableHTML(project);
                ProjectExporter.triggerDownload(
                  new Blob([html], { type: 'text/html' }),
                  `${project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.html`
                );
              }}
              className="xo-focusable w-full p-3.5 rounded-2xl xo-glass hover:border-cyan-400/50 flex items-center gap-3 text-left transition cursor-pointer"
            >
              <FileCode2 className="w-5 h-5 text-[#00F0FF] shrink-0" />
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
              className="xo-focusable w-full p-3.5 rounded-2xl xo-glass hover:border-violet-400/50 flex items-center gap-3 text-left transition cursor-pointer"
            >
              <FileArchive className="w-5 h-5 text-violet-400 shrink-0" />
              <div className="flex-1">
                <div className="text-sm font-bold text-white flex items-center gap-1.5">
                  Clean GitHub Project ZIP
                  <Smartphone className="w-3.5 h-3.5 text-emerald-400" />
                </div>
                <div className="text-xs text-slate-400">
                  Includes /src/engine, game script, deploy.yml & build-apk.yml
                </div>
              </div>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
