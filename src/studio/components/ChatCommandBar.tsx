/**
 * ChatCommandBar.tsx — Minimal Pill-Shaped AI Prompt Bar inside Editor Workspace
 */

import { Send, Sparkles } from 'lucide-react';
import { useState, type FormEvent } from 'react';

interface ChatCommandBarProps {
  busy?: boolean;
  statusNote?: string | null;
  onSubmitCommand: (command: string) => void;
}

const QUICK_PROMPTS = [
  'Import a bomb',
  'Add mountains in background',
  'Make player glow neon blue',
  'Switch to worms mode',
];

export function ChatCommandBar({ busy = false, statusNote, onSubmitCommand }: ChatCommandBarProps) {
  const [value, setValue] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = value.trim();
    if (!trimmed || busy) return;
    onSubmitCommand(trimmed);
    setValue('');
  };

  return (
    <div className="w-full max-w-2xl mx-auto flex flex-col items-center gap-2 px-3">
      {statusNote && (
        <div className="xo-glass px-3.5 py-1 rounded-full text-[11px] font-medium text-cyan-300 border border-cyan-400/25 shadow-lg">
          {statusNote}
        </div>
      )}

      <div className="flex items-center gap-1.5 overflow-x-auto max-w-full pb-0.5 no-scrollbar">
        {QUICK_PROMPTS.map((chip) => (
          <button
            key={chip}
            type="button"
            disabled={busy}
            onClick={() => onSubmitCommand(chip)}
            className="xo-focusable shrink-0 px-2.5 py-1 rounded-full text-[11px] font-medium xo-glass text-slate-300 hover:text-cyan-300 hover:border-cyan-400/35 transition cursor-pointer"
          >
            + {chip}
          </button>
        ))}
      </div>

      <form
        onSubmit={handleSubmit}
        className="w-full xo-glass-strong rounded-full p-1.5 pl-4 flex items-center gap-2 xo-neon-shadow"
      >
        <Sparkles className="w-4 h-4 text-[#00F0FF] shrink-0" />
        <input
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Command AI: 'Spawn 3 bombs', 'Add neon cyber background'..."
          className="flex-1 bg-transparent text-xs sm:text-sm text-white placeholder:text-slate-400 focus:outline-none min-w-0"
        />
        <button
          type="submit"
          disabled={busy || !value.trim()}
          aria-label="Run AI Command"
          className="xo-focusable w-9 h-9 rounded-full bg-gradient-to-r from-[#00F0FF] to-[#8A2BE2] text-black flex items-center justify-center shrink-0 disabled:opacity-40 transition hover:scale-105 cursor-pointer"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
