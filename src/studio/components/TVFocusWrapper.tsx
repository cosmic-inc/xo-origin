/**
 * TVFocusWrapper.tsx — Spatial D-Pad Focus Ring & ArrowKey Navigation for Android TV
 */

import type { ReactNode } from 'react';

interface TVFocusWrapperProps {
  children: ReactNode;
  className?: string;
}

export function TVFocusWrapper({ children, className = '' }: TVFocusWrapperProps) {
  return (
    <div
      className={`xo-focus-root ${className}`}
      onKeyDown={(e) => {
        const target = e.target as HTMLElement | null;
        if (!target) return;
        const tag = target.tagName.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'canvas') return;

        if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
          const focusables = Array.from(
            document.querySelectorAll<HTMLElement>(
              'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
            )
          ).filter((el) => el.offsetParent !== null);

          const idx = focusables.indexOf(target);
          if (idx === -1) return;

          const dir = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
          const next = focusables[(idx + dir + focusables.length) % focusables.length];
          if (next) {
            e.preventDefault();
            next.focus();
          }
        }
      }}
    >
      {children}
    </div>
  );
}
