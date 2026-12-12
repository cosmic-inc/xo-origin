/**
 * /core/workspace/AssetHubModal.tsx — 100% Code-Driven Procedural Asset Hub
 * ZERO image uploads (PNG/JPG). Every sprite, pixel matrix, shader texture, and sound
 * is generated purely in code, auto-baked into the GPU Texture Atlas, and inserted with 1 tap.
 */

import { Code2, Play, Plus, Save, Trash2, Volume2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AudioSynthBank } from '../assets/AudioSynthBank';
import type { CodeAsset, CodeAssetKind } from '../assets/AssetTypes';
import { assetVault, AssetVault } from '../assets/AssetVault';
import { ProceduralBaker } from '../assets/ProceduralBaker';
import type { EngineLanguage } from '../languages/LanguageTypes';
import type { EngineRuntime } from '../runtime/EngineRuntime';

interface AssetHubModalProps {
  runtime: EngineRuntime | null;
  language: EngineLanguage;
  onInsertSnippet: (snippet: string) => void;
  onClose: () => void;
}

const DEFAULT_SNIPPETS: Record<CodeAssetKind, string> = {
  'sprite-script': `// Draw with Canvas2D (ctx, w, h)
const g = ctx.createRadialGradient(w*0.5, h*0.5, 4, w*0.5, h*0.5, w*0.45);
g.addColorStop(0, '#FFFFFF');
g.addColorStop(0.4, '#00F0FF');
g.addColorStop(1, '#8A2BE2');
ctx.fillStyle = g;
ctx.beginPath();
ctx.arc(w*0.5, h*0.5, w*0.42, 0, Math.PI*2);
ctx.fill();`,
  'pixel-matrix': `{
  palette: { '.': null, 'c': '#00F0FF', 'w': '#FFFFFF', 'd': '#1E293B' },
  rows: [
    '..cccc..',
    '.cwwwwc.',
    'cwddddwc',
    'cwddddwc',
    '.cwwwwc.',
    '..cccc..'
  ]
}`,
  'shader-tex': `// Return [r, g, b, a] for (u, v) in 0..1
const d = Math.hypot(u - 0.5, v - 0.5) * 2.0;
if (d > 1.0) return [0, 0, 0, 0];
return [0.2, 0.9 * (1.0 - d), 1.0, 1.0 - d];`,
  'synth-sfx': `{
  wave: 'triangle',
  startFreq: 320,
  endFreq: 960,
  duration: 0.22,
  gain: 0.3,
  noise: 0.1
}`,
};

export function AssetHubModal({ runtime, language, onInsertSnippet, onClose }: AssetHubModalProps) {
  const [assets, setAssets] = useState<CodeAsset[]>(() => assetVault.list());
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('Custom Plasma Core');
  const [kind, setKind] = useState<CodeAssetKind>('sprite-script');
  const [code, setCode] = useState(DEFAULT_SNIPPETS['sprite-script']);
  const [previewUrl, setPreviewUrl] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!creating) return;
    if (kind === 'synth-sfx') {
      setPreviewUrl('');
      setErrorMsg(null);
      return;
    }
    try {
      const temp: CodeAsset = {
        id: 'preview',
        name,
        kind,
        width: 64,
        height: 64,
        code,
        tags: [kind],
        createdAt: Date.now(),
      };
      setPreviewUrl(ProceduralBaker.renderPreviewDataUrl(temp));
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  }, [creating, kind, code, name]);

  const handleSaveAsset = () => {
    const id = `${name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'asset'}_${Date.now().toString(36)}`;
    const record: CodeAsset = {
      id,
      name: name.trim() || 'Procedural Asset',
      kind,
      width: 64,
      height: 64,
      code,
      tags: [kind, 'procedural'],
      createdAt: Date.now(),
    };
    const next = assetVault.save(record);
    setAssets(next);
    runtime?.bakeAllAssets(next);
    setCreating(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-md">
      <div className="xo-glass-strong w-full sm:max-w-3xl h-[82vh] sm:h-[600px] rounded-t-3xl sm:rounded-3xl border border-white/15 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="shrink-0 px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-white">
              Code-Driven Procedural Asset Hub
            </h2>
            <p className="text-[11px] text-slate-400">
              100% pure code sprites, pixel matrices, shaders & Web Audio synths (auto-baked to GPU Atlas)
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCreating((v) => !v)}
              className="xo-focusable flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold bg-gradient-to-r from-[#00F0FF] to-[#8A2BE2] text-black cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {creating ? 'Back to Hub' : 'Create New Asset'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="xo-focusable p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4">
          {creating ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Asset Name"
                  className="xo-focusable px-3.5 py-2 rounded-xl bg-black/60 border border-white/10 text-xs text-white outline-none focus:border-cyan-400"
                />
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ['sprite-script', 'Sprite Script'],
                      ['pixel-matrix', 'Pixel Matrix'],
                      ['shader-tex', 'Shader Tex'],
                      ['synth-sfx', 'Synth SFX'],
                    ] as const
                  ).map(([k, label]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => {
                        setKind(k);
                        setCode(DEFAULT_SNIPPETS[k]);
                      }}
                      className={`xo-focusable px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                        kind === k ? 'bg-cyan-400 text-black' : 'bg-white/5 text-slate-300'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <textarea
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    spellCheck={false}
                    className="w-full h-56 p-3 rounded-2xl bg-black/80 border border-white/10 font-mono text-xs text-cyan-200 outline-none focus:border-cyan-400 resize-none"
                  />
                </div>
                <div className="rounded-2xl bg-black/60 border border-white/10 p-4 flex flex-col items-center justify-center gap-3">
                  {kind === 'synth-sfx' ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (!runtime) return;
                        try {
                          AudioSynthBank.playAsset(
                            { id: 'test', name, kind, width: 64, height: 64, code, tags: [], createdAt: 0 },
                            runtime.audio
                          );
                          setErrorMsg(null);
                        } catch (err) {
                          setErrorMsg(err instanceof Error ? err.message : String(err));
                        }
                      }}
                      className="xo-focusable px-4 py-2 rounded-full bg-cyan-400/20 border border-cyan-400 text-cyan-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" /> Test Synth
                    </button>
                  ) : previewUrl ? (
                    <img src={previewUrl} alt="Preview" className="w-28 h-28 object-contain" />
                  ) : (
                    <span className="text-xs text-slate-500">No preview</span>
                  )}
                  {errorMsg && <div className="text-[11px] text-rose-300 text-center">{errorMsg}</div>}
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={Boolean(errorMsg)}
                  onClick={handleSaveAsset}
                  className="xo-focusable flex items-center gap-1.5 px-5 py-2 rounded-full text-xs font-bold bg-gradient-to-r from-[#00F0FF] to-[#8A2BE2] text-black disabled:opacity-40 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  Bake to GPU Atlas & Save
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {assets.map((asset) => {
                const preview =
                  asset.kind !== 'synth-sfx' ? ProceduralBaker.renderPreviewDataUrl(asset) : '';
                return (
                  <div
                    key={asset.id}
                    className="p-3.5 rounded-2xl bg-black/50 border border-white/10 flex items-center gap-3"
                  >
                    <div className="w-14 h-14 rounded-xl bg-black/70 border border-white/10 flex items-center justify-center shrink-0 overflow-hidden">
                      {asset.kind === 'synth-sfx' ? (
                        <button
                          type="button"
                          onClick={() => runtime && AudioSynthBank.playAsset(asset, runtime.audio)}
                          className="xo-focusable w-full h-full flex items-center justify-center text-cyan-300 hover:bg-cyan-400/15 cursor-pointer"
                        >
                          <Volume2 className="w-6 h-6" />
                        </button>
                      ) : (
                        <img src={preview} alt={asset.name} className="w-11 h-11 object-contain" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-white truncate">{asset.name}</div>
                      <div className="text-[10px] font-mono text-cyan-300">{asset.kind}</div>
                      <div className="mt-2 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onInsertSnippet(AssetVault.buildInsertSnippet(asset, language));
                            onClose();
                          }}
                          className="xo-focusable px-2.5 py-1 rounded-full text-[11px] font-bold bg-cyan-400/20 border border-cyan-400/40 text-cyan-200 hover:bg-cyan-400 hover:text-black flex items-center gap-1 transition cursor-pointer"
                        >
                          <Code2 className="w-3 h-3" />
                          Insert into Code
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const next = assetVault.remove(asset.id);
                            setAssets(next);
                            runtime?.bakeAllAssets(next);
                          }}
                          className="xo-focusable p-1 rounded-full text-slate-500 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
