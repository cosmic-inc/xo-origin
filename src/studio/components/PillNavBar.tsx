/**
 * PillNavBar.tsx — Floating Bottom Pill-Shaped Navigation Bar
 * Centered 16px above bottom edge with EXACTLY 3 clean tabs:
 * Projects | Hub | Profile
 */

import { FolderKanban, Sparkles, UserCircle2 } from 'lucide-react';

export type StudioTab = 'projects' | 'hub' | 'profile';

interface PillNavBarProps {
  activeTab: StudioTab;
  onSelectTab: (tab: StudioTab) => void;
}

const TABS: Array<{ id: StudioTab; label: string; icon: typeof FolderKanban }> = [
  { id: 'projects', label: 'Projects', icon: FolderKanban },
  { id: 'hub', label: 'Textures Hub', icon: Sparkles },
  { id: 'profile', label: 'Profile', icon: UserCircle2 },
];

export function PillNavBar({ activeTab, onSelectTab }: PillNavBarProps) {
  return (
    <nav
      aria-label="Primary Studio Navigation"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 xo-glass-strong rounded-full p-1.5 flex items-center gap-1 xo-neon-shadow"
    >
      {TABS.map((tab) => {
        const Icon = tab.icon;
        const active = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onSelectTab(tab.id)}
            className={`xo-focusable flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-full text-xs sm:text-sm font-semibold transition-all duration-200 cursor-pointer ${
              active
                ? 'bg-gradient-to-r from-[#00F0FF] to-[#8A2BE2] text-black shadow-[0_0_18px_rgba(0,240,255,0.45)]'
                : 'text-slate-300 hover:text-white hover:bg-white/5'
            }`}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span>{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
