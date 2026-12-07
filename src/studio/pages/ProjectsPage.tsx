/**
 * ProjectsPage.tsx — Project Cards + Minimal "+ New Project" Modal
 */

import { Code2, Cpu, Gamepad2, Mountain, Plus, Sparkles, Trash2, Waves, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { CodeGenerator } from '../../ai/CodeGenerator';
import type { ProjectLanguage, ProjectRecord, ProjectTemplate } from '../../hub/AssetSchema';

interface ProjectsPageProps {
  projects: ProjectRecord[];
  onOpenProject: (project: ProjectRecord) => void;
  onCreateProject: (project: ProjectRecord) => void;
  onDeleteProject: (id: string) => void;
}

const TEMPLATES: Array<{
  id: ProjectTemplate;
  title: string;
  subtitle: string;
  icon: typeof Mountain;
  accent: string;
}> = [
  {
    id: 'mountain-platformer',
    title: 'Mountain Platformer',
    subtitle: '4-layer parallax, 2D lighting, Coyote Time & Jump SFX',
    icon: Mountain,
    accent: 'from-cyan-400/20 to-amber-500/20 border-cyan-400/30',
  },
  {
    id: 'neon-worms',
    title: 'Neon Worms Arena',
    subtitle: 'Segmented glow worm, AI rivals, boost trail & smooth cam',
    icon: Waves,
    accent: 'from-violet-500/20 to-cyan-400/20 border-violet-400/30',
  },
  {
    id: 'blank-canvas',
    title: 'Blank 2D Canvas',
    subtitle: 'Clean WebGL2 sandbox ready for AI scripting & prefabs',
    icon: Code2,
    accent: 'from-slate-500/20 to-cyan-500/10 border-white/15',
  },
];

export function ProjectsPage({
  projects,
  onOpenProject,
  onCreateProject,
  onDeleteProject,
}: ProjectsPageProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [language, setLanguage] = useState<ProjectLanguage>('ts-webgl2');
  const [template, setTemplate] = useState<ProjectTemplate>('mountain-platformer');

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    if (language === 'rust-wasm') return;
    const cleanName = name.trim() || 'Untitled Origin Game';
    const now = Date.now();
    const project: ProjectRecord = {
      id: `proj_${now}_${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      language,
      template,
      code: CodeGenerator.generateStarterCode(cleanName, template),
      assets: [],
      createdAt: now,
      updatedAt: now,
    };
    setModalOpen(false);
    setName('');
    onCreateProject(project);
  };

  return (
    <div className="w-full h-full overflow-y-auto px-4 sm:px-8 pt-6 pb-28">
      <div className="max-w-5xl mx-auto">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 mb-8">
          <div className="flex items-center gap-3">
            <img
              src="./default-assets/xo-logo.svg"
              alt="XO Origin"
              className="w-11 h-11 rounded-2xl shadow-[0_0_24px_rgba(0,240,255,0.28)]"
            />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">
                  XO Origin
                </h1>
                <span className="text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full bg-cyan-400/15 text-cyan-300 border border-cyan-400/30">
                  WebGL2 Engine
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-400">
                Zero-crash 2D Studio for Mobile Touch & Android TV
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="xo-focusable flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-bold bg-gradient-to-r from-[#00F0FF] to-[#8A2BE2] text-black shadow-[0_0_24px_rgba(0,240,255,0.4)] hover:scale-[1.02] transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New Project
          </button>
        </header>

        {/* Saved Projects Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {projects.map((proj) => {
            const tpl = TEMPLATES.find((t) => t.id === proj.template) ?? TEMPLATES[0]!;
            const Icon = tpl.icon;
            return (
              <div
                key={proj.id}
                className="xo-glass rounded-3xl p-4 flex flex-col justify-between gap-4 hover:border-cyan-400/35 transition group"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div
                      className={`w-11 h-11 rounded-2xl bg-gradient-to-br ${tpl.accent} border flex items-center justify-center`}
                    >
                      <Icon className="w-5 h-5 text-cyan-300" />
                    </div>
                    <button
                      type="button"
                      aria-label={`Delete ${proj.name}`}
                      onClick={() => onDeleteProject(proj.id)}
                      className="xo-focusable p-2 rounded-full text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <h2 className="mt-3 text-base font-bold text-white truncate">{proj.name}</h2>
                  <p className="mt-1 text-xs text-slate-400 line-clamp-2">{tpl.subtitle}</p>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-white/5">
                  <span className="text-[11px] font-mono text-slate-400 flex items-center gap-1">
                    <Cpu className="w-3.5 h-3.5 text-cyan-400" />
                    TS + WebGL2
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenProject(proj)}
                    className="xo-focusable flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold bg-white/10 hover:bg-cyan-400 hover:text-black text-white transition cursor-pointer"
                  >
                    <Gamepad2 className="w-3.5 h-3.5" />
                    Launch
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Minimal "+ New Project" Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
          <form
            onSubmit={handleCreate}
            className="xo-glass-strong w-full max-w-lg rounded-3xl p-6 border border-white/15 shadow-2xl space-y-5"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#00F0FF]" />
                <h2 className="text-lg font-bold text-white">New XO Origin Project</h2>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="xo-focusable p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* 1. Project Name */}
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Project Name
              </label>
              <input
                type="text"
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Cyber Mountain Quest"
                className="xo-focusable w-full px-4 py-2.5 rounded-2xl bg-black/60 border border-white/10 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 outline-none"
              />
            </div>

            {/* 2. Core Language */}
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Core Language
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setLanguage('ts-webgl2')}
                  className={`xo-focusable p-3 rounded-2xl border text-left transition cursor-pointer ${
                    language === 'ts-webgl2'
                      ? 'bg-cyan-400/15 border-cyan-400 text-white'
                      : 'bg-white/5 border-white/10 text-slate-400'
                  }`}
                >
                  <div className="text-xs font-bold">HTML5 / TS + WebGL2</div>
                  <div className="text-[10px] text-cyan-300 mt-0.5">Active • 60–120 FPS</div>
                </button>
                <button
                  type="button"
                  disabled
                  className="p-3 rounded-2xl border bg-white/[0.02] border-white/5 text-left opacity-50 cursor-not-allowed"
                >
                  <div className="text-xs font-bold text-slate-300">Rust + WASM</div>
                  <div className="text-[10px] text-slate-500 mt-0.5">Coming Soon</div>
                </button>
              </div>
            </div>

            {/* 3. Starter Template */}
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Starter Template
              </label>
              <div className="space-y-2">
                {TEMPLATES.map((t) => {
                  const Icon = t.icon;
                  const selected = template === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTemplate(t.id)}
                      className={`xo-focusable w-full p-3 rounded-2xl border flex items-center gap-3 text-left transition cursor-pointer ${
                        selected
                          ? 'bg-gradient-to-r from-cyan-400/15 to-violet-500/15 border-cyan-400/60 text-white'
                          : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <Icon className={`w-5 h-5 shrink-0 ${selected ? 'text-[#00F0FF]' : 'text-slate-400'}`} />
                      <div className="min-w-0">
                        <div className="text-xs font-bold">{t.title}</div>
                        <div className="text-[11px] text-slate-400 truncate">{t.subtitle}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="xo-focusable px-4 py-2 rounded-full text-xs font-semibold bg-white/10 text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="xo-focusable px-5 py-2 rounded-full text-xs font-bold bg-gradient-to-r from-[#00F0FF] to-[#8A2BE2] text-black shadow-[0_0_20px_rgba(0,240,255,0.4)] cursor-pointer"
              >
                Create & Launch
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
