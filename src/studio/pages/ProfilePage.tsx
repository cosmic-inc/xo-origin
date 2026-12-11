/**
 * ProfilePage.tsx — User Profile, Hardware Mode, API Keys & Vanilla Pack Add-on Importer
 */

import { CheckCircle2, Cpu, Github, KeyRound, PackagePlus, Sparkles, Tv, Zap } from 'lucide-react';
import { useState, type ChangeEvent } from 'react';
import { AddonLoader } from '../../engine/addons/AddonLoader';
import type { VanillaPack } from '../../engine/addons/AddonSchema';
import { HardwareProfiler, type HardwareModePreference } from '../../engine/hardware/HardwareProfiler';
import type { StudioSettings } from '../../hub/AssetSchema';

interface ProfilePageProps {
  settings: StudioSettings;
  onSaveSettings: (next: StudioSettings) => void;
  installedPacks: VanillaPack[];
  onInstallPack: (pack: VanillaPack) => void;
}

const HARDWARE_MODES: Array<{ id: HardwareModePreference; label: string; desc: string; icon: typeof Cpu }> = [
  { id: 'auto', label: 'Auto-Detect', desc: 'Adapts dynamically to device RAM & GPU', icon: Cpu },
  { id: 'tv-low', label: 'TV Low-RAM Mode', desc: '0.85x scale + CAS + Worker physics (1–2GB TVs)', icon: Tv },
  { id: 'ultra-120', label: '120 FPS Ultra', desc: 'Native DPR, 1500+ particles, 16 point lights', icon: Zap },
];

export function ProfilePage({
  settings,
  onSaveSettings,
  installedPacks,
  onInstallPack,
}: ProfilePageProps) {
  const [form, setForm] = useState<StudioSettings>(settings);
  const [savedFlag, setSavedFlag] = useState(false);
  const [addonStatus, setAddonStatus] = useState<string | null>(null);

  const updateField = <K extends keyof StudioSettings>(key: K, value: StudioSettings[K]) => {
    const next = { ...form, [key]: value };
    setForm(next);
    onSaveSettings(next);
    if (key === 'hardwareMode') {
      HardwareProfiler.setPreference(value as HardwareModePreference);
    }
    setSavedFlag(true);
    setTimeout(() => setSavedFlag(false), 1800);
  };

  const handleAddonFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const loader = new AddonLoader();
    const res = await loader.installFromJson(text);
    if (res.ok && res.pack) {
      onInstallPack(res.pack);
      setAddonStatus(`Installed Vanilla Pack "${res.pack.name}"`);
    } else {
      setAddonStatus(res.error ?? 'Failed to install pack.');
    }
  };

  const installSamplePack = async () => {
    const sample: VanillaPack = {
      format: 'xo-vanilla-pack',
      version: '1.0.0',
      id: 'neon-cyber-pack',
      name: 'Neon Cyber Overdrive Pack',
      author: 'cosmic-inc',
      description: 'Adds Neon Cyber City parallax + Low-Gravity Moon physics preset.',
      parallaxTheme: 'neon-cyber',
      physicsPreset: { gravity: 620 },
    };
    onInstallPack(sample);
    setAddonStatus(`Installed "${sample.name}"`);
  };

  return (
    <div className="w-full h-full overflow-y-auto px-4 sm:px-8 pt-6 pb-28">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-white">Architect Profile</h1>
            <p className="text-xs sm:text-sm text-slate-400">
              Hardware tuning, AI endpoints, GitHub Hub & Vanilla Packs
            </p>
          </div>
          {savedFlag && (
            <span className="xo-glass px-3 py-1 rounded-full text-xs text-emerald-300 flex items-center gap-1.5 border border-emerald-400/30">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Saved
            </span>
          )}
        </div>

        {/* Display Name */}
        <section className="xo-glass rounded-3xl p-5 space-y-4">
          <div className="flex items-center gap-4">
            <div
              style={{ backgroundColor: form.avatarColor }}
              className="w-12 h-12 rounded-2xl flex items-center justify-center text-black font-black text-lg shadow-[0_0_20px_rgba(0,240,255,0.35)]"
            >
              {(form.displayName[0] || 'X').toUpperCase()}
            </div>
            <div className="flex-1">
              <label className="block text-xs font-semibold text-slate-400 mb-1">Display Name</label>
              <input
                type="text"
                value={form.displayName}
                onChange={(e) => updateField('displayName', e.target.value)}
                className="xo-focusable w-full px-3.5 py-2 rounded-xl bg-black/60 border border-white/10 text-sm text-white outline-none focus:border-cyan-400"
              />
            </div>
          </div>
        </section>

        {/* Hardware Mode Selector */}
        <section className="xo-glass rounded-3xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Cpu className="w-4 h-4 text-[#00F0FF]" />
            Hardware Performance Tier
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {HARDWARE_MODES.map((m) => {
              const Icon = m.icon;
              const selected = form.hardwareMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => updateField('hardwareMode', m.id)}
                  className={`xo-focusable p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                    selected
                      ? 'bg-cyan-400/15 border-cyan-400 text-white'
                      : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <Icon className={`w-4 h-4 mb-1.5 ${selected ? 'text-[#00F0FF]' : 'text-slate-400'}`} />
                  <div className="text-xs font-bold">{m.label}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{m.desc}</div>
                </button>
              );
            })}
          </div>
        </section>

        {/* AI Connections */}
        <section className="xo-glass rounded-3xl p-5 space-y-4">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-violet-400" />
            AI Provider & API Keys
          </h2>
          <div className="flex flex-wrap gap-2">
            {(['local', 'gemini', 'custom'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => updateField('aiProvider', mode)}
                className={`xo-focusable px-4 py-1.5 rounded-full text-xs font-semibold border cursor-pointer ${
                  form.aiProvider === mode
                    ? 'bg-gradient-to-r from-[#00F0FF] to-[#8A2BE2] text-black border-transparent'
                    : 'bg-white/5 border-white/10 text-slate-300'
                }`}
              >
                {mode === 'local' ? 'Offline Smart Local' : mode === 'gemini' ? 'Gemini API' : 'Custom / Anti-Gravity'}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1 flex items-center gap-1">
                <KeyRound className="w-3 h-3" /> Gemini API Key
              </label>
              <input
                type="password"
                value={form.geminiApiKey}
                onChange={(e) => updateField('geminiApiKey', e.target.value)}
                placeholder="AIza..."
                className="xo-focusable w-full px-3 py-2 rounded-xl bg-black/60 border border-white/10 text-xs text-white outline-none focus:border-cyan-400"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Custom Endpoint URL</label>
              <input
                type="text"
                value={form.customEndpointUrl}
                onChange={(e) => updateField('customEndpointUrl', e.target.value)}
                placeholder="https://api.example.com/xo-ai"
                className="xo-focusable w-full px-3 py-2 rounded-xl bg-black/60 border border-white/10 text-xs text-white outline-none focus:border-cyan-400"
              />
            </div>
          </div>
        </section>

        {/* GitHub Hub Connection */}
        <section className="xo-glass rounded-3xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Github className="w-4 h-4 text-white" />
            GitHub Public Hub Connection
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Hub Repo (owner/repo)</label>
              <input
                type="text"
                value={form.githubHubRepo}
                onChange={(e) => updateField('githubHubRepo', e.target.value)}
                placeholder="cosmic-inc/xo-origin-hub"
                className="xo-focusable w-full px-3 py-2 rounded-xl bg-black/60 border border-white/10 text-xs text-white outline-none focus:border-cyan-400"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">GitHub PAT (Optional for Uploads)</label>
              <input
                type="password"
                value={form.githubPat}
                onChange={(e) => updateField('githubPat', e.target.value)}
                placeholder="ghp_..."
                className="xo-focusable w-full px-3 py-2 rounded-xl bg-black/60 border border-white/10 text-xs text-white outline-none focus:border-cyan-400"
              />
            </div>
          </div>
        </section>

        {/* Vanilla Pack / Add-on Importer */}
        <section className="xo-glass rounded-3xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <PackagePlus className="w-4 h-4 text-[#00F0FF]" />
              Vanilla Packs & Add-ons (.json / .xopack)
            </h2>
            <button
              type="button"
              onClick={() => void installSamplePack()}
              className="xo-focusable px-3 py-1.5 rounded-full text-[11px] font-semibold bg-white/10 hover:bg-cyan-400 hover:text-black text-white transition cursor-pointer"
            >
              + Load Sample Cyber Pack
            </button>
          </div>

          <label className="xo-focusable block border border-dashed border-white/20 hover:border-cyan-400/60 rounded-2xl p-5 text-center cursor-pointer transition bg-black/30">
            <input type="file" accept=".json,.xopack" onChange={(e) => void handleAddonFile(e)} className="hidden" />
            <div className="text-xs font-semibold text-slate-200">
              Tap to import a <span className="text-cyan-300">.json</span> or <span className="text-cyan-300">.xopack</span> Vanilla Pack
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              Extends skins, parallax themes, physics presets, and prefabs safely
            </div>
          </label>

          {addonStatus && <div className="text-xs text-cyan-300">{addonStatus}</div>}
          {installedPacks.length > 0 && (
            <div className="space-y-1.5">
              {installedPacks.map((p) => (
                <div
                  key={p.id}
                  className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between text-xs"
                >
                  <span className="font-semibold text-white">{p.name}</span>
                  <span className="text-slate-400 font-mono">v{p.version}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
