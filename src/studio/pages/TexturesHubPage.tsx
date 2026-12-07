/**
 * TexturesHubPage.tsx — AI Asset Creator Chat + Public GitHub Hub & Private IndexedDB Vault
 */

import { Copy, Globe, Lock, Play, Send, Sparkles, Trash2, UploadCloud, Volume2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { SmartAssetImporter } from '../../ai/SmartAssetImporter';
import { AudioEngine } from '../../engine/audio/AudioEngine';
import { ProceduralSFX, type SynthParams } from '../../engine/audio/ProceduralSFX';
import type { AssetRecord, StudioSettings } from '../../hub/AssetSchema';
import { hubClient } from '../../hub/HubClient';
import { localVault } from '../../hub/LocalVault';

interface TexturesHubPageProps {
  settings: StudioSettings;
  onUseInGame: (asset: AssetRecord) => void;
}

export function TexturesHubPage({ settings, onUseInGame }: TexturesHubPageProps) {
  const [tab, setTab] = useState<'public' | 'private'>('public');
  const [prompt, setPrompt] = useState('');
  const [generating, setGenerating] = useState(false);
  const [publicAssets, setPublicAssets] = useState<AssetRecord[]>([]);
  const [privateAssets, setPrivateAssets] = useState<AssetRecord[]>([]);
  const [hubSource, setHubSource] = useState<'github' | 'starter'>('starter');
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    void hubClient.fetchPublicAssets(settings.githubHubRepo).then((res) => {
      setPublicAssets(res.assets);
      setHubSource(res.source);
    });
    void localVault.listPrivateAssets().then(setPrivateAssets);
  }, [settings.githubHubRepo]);

  const handleGenerateAsset = async (e: FormEvent) => {
    e.preventDefault();
    const q = prompt.trim();
    if (!q || generating) return;
    setGenerating(true);
    try {
      const record = await SmartAssetImporter.createAssetRecord(q, settings.displayName);
      await localVault.savePrivateAsset(record);
      setPrivateAssets((prev) => [record, ...prev]);
      setTab('private');
      setPrompt('');
      showToast(`Created "${record.name}" in Private Vault`);
    } finally {
      setGenerating(false);
    }
  };

  const handleUploadPublic = async (asset: AssetRecord) => {
    const res = await hubClient.publishAssetToGitHub(settings.githubHubRepo, settings.githubPat, asset);
    if (res.ok) {
      setPublicAssets((prev) => [{ ...asset, visibility: 'public' }, ...prev]);
      showToast(res.message);
    } else {
      try {
        await navigator.clipboard.writeText(JSON.stringify({ ...asset, visibility: 'public' }, null, 2));
        showToast(`${res.message} Copied JSON to clipboard!`);
      } catch {
        showToast(res.message);
      }
    }
  };

  const handlePlaySfx = (jsonStr: string) => {
    try {
      const audio = new AudioEngine();
      const sfx = new ProceduralSFX(audio);
      sfx.playSynth(JSON.parse(jsonStr) as SynthParams);
    } catch {
      showToast('Invalid SFX JSON parameters.');
    }
  };

  const visibleList = tab === 'public' ? publicAssets : privateAssets;

  return (
    <div className="w-full h-full overflow-y-auto px-4 sm:px-8 pt-6 pb-28">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header & AI Asset Creator Bar */}
        <div className="flex flex-col items-center text-center gap-3">
          <h1 className="text-xl sm:text-2xl font-extrabold text-white">Textures & Assets Hub</h1>
          <p className="text-xs sm:text-sm text-slate-400 max-w-xl">
            Generate high-detail vector sprites & WebAudio SFX with AI, or import community assets from GitHub.
          </p>

          <form
            onSubmit={handleGenerateAsset}
            className="w-full max-w-2xl xo-glass-strong rounded-full p-1.5 pl-4 flex items-center gap-2 xo-neon-shadow"
          >
            <Sparkles className="w-4 h-4 text-[#00F0FF] shrink-0" />
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder='Try: "Create a glowing dragon boss" or "Import bomb with explosion sound"'
              className="flex-1 bg-transparent text-xs sm:text-sm text-white placeholder:text-slate-400 focus:outline-none min-w-0"
            />
            <button
              type="submit"
              disabled={generating || !prompt.trim()}
              className="xo-focusable px-4 py-2 rounded-full text-xs font-bold bg-gradient-to-r from-[#00F0FF] to-[#8A2BE2] text-black flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{generating ? 'Creating...' : 'Create'}</span>
            </button>
          </form>

          {toast && (
            <div className="xo-glass px-4 py-1.5 rounded-full text-xs text-cyan-300 border border-cyan-400/30">
              {toast}
            </div>
          )}
        </div>

        {/* Public vs Private Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="xo-glass rounded-full p-1 inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => setTab('public')}
              className={`xo-focusable flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                tab === 'public' ? 'bg-cyan-400 text-black' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              Public Hub (GitHub)
            </button>
            <button
              type="button"
              onClick={() => setTab('private')}
              className={`xo-focusable flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                tab === 'private' ? 'bg-violet-500 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Lock className="w-3.5 h-3.5" />
              My Private Vault ({privateAssets.length})
            </button>
          </div>

          <span className="text-[11px] font-mono text-slate-400">
            {tab === 'public'
              ? `Source: ${hubSource === 'github' ? settings.githubHubRepo : 'Curated Starter Registry'}`
              : 'Stored locally in IndexedDB'}
          </span>
        </div>

        {/* Assets Grid */}
        {visibleList.length === 0 ? (
          <div className="xo-glass rounded-3xl p-10 text-center text-sm text-slate-400">
            Your Private Vault is empty. Use the AI Asset Creator bar above to generate your first sprite!
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleList.map((asset) => (
              <div
                key={asset.id}
                className="xo-glass rounded-3xl p-4 flex flex-col justify-between gap-4 hover:border-cyan-400/35 transition"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-16 h-16 rounded-2xl bg-black/60 border border-white/10 flex items-center justify-center overflow-hidden shrink-0">
                    {asset.type === 'sfx' ? (
                      <button
                        type="button"
                        onClick={() => handlePlaySfx(asset.dataUrlOrJson)}
                        aria-label={`Play ${asset.name}`}
                        className="xo-focusable w-full h-full flex items-center justify-center text-cyan-300 hover:bg-cyan-400/15 cursor-pointer"
                      >
                        <Volume2 className="w-7 h-7" />
                      </button>
                    ) : (
                      <img
                        src={asset.dataUrlOrJson}
                        alt={asset.name}
                        className="w-12 h-12 object-contain"
                      />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-bold text-white truncate">{asset.name}</h3>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      by <span className="text-cyan-300">{asset.author}</span> • {asset.type}
                    </div>
                    <div className="flex flex-wrap gap-1 mt-2">
                      {asset.tags.slice(0, 3).map((tag) => (
                        <span
                          key={tag}
                          className="text-[10px] px-2 py-0.5 rounded-full bg-white/5 text-slate-300 border border-white/5"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/5">
                  <button
                    type="button"
                    onClick={() => onUseInGame(asset)}
                    className="xo-focusable flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-full text-xs font-bold bg-gradient-to-r from-[#00F0FF] to-[#8A2BE2] text-black cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Use in Game
                  </button>

                  {tab === 'private' ? (
                    <>
                      <button
                        type="button"
                        title="Upload to Public GitHub Hub"
                        onClick={() => void handleUploadPublic(asset)}
                        className="xo-focusable p-2 rounded-full xo-glass text-slate-300 hover:text-cyan-300 cursor-pointer"
                      >
                        <UploadCloud className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        title="Delete from Vault"
                        onClick={() => {
                          void localVault.deletePrivateAsset(asset.id);
                          setPrivateAssets((prev) => prev.filter((a) => a.id !== asset.id));
                        }}
                        className="xo-focusable p-2 rounded-full xo-glass text-slate-400 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      title="Copy Asset JSON"
                      onClick={() => {
                        void navigator.clipboard?.writeText(JSON.stringify(asset, null, 2));
                        showToast(`Copied "${asset.name}" JSON`);
                      }}
                      className="xo-focusable p-2 rounded-full xo-glass text-slate-300 hover:text-cyan-300 cursor-pointer"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
