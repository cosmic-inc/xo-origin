/**
 * /core/languages/JSSandboxRunner.ts — Direct HTML/JS Code Compiler & Sandbox Runner
 */

import type { Sandbox } from '../runtime/Sandbox';

export interface JSGameHooks {
  onInit?: (engine: unknown) => void;
  onUpdate?: (engine: unknown, dt: number) => void;
  onRender?: (engine: unknown, alpha: number) => void;
}

export class JSSandboxRunner {
  public static compile(code: string, sandbox: Sandbox): JSGameHooks | null {
    // Inject loop watchdog guard into while/for loops
    const guarded = code
      .replace(/(while\s*\([^)]*\)\s*\{)/g, '$1 __xoGuard();')
      .replace(/(for\s*\([^)]*\)\s*\{)/g, '$1 __xoGuard();');

    const wrapped = `
      "use strict";
      ${guarded}
      return {
        onInit: typeof onInit === 'function' ? onInit : (typeof init === 'function' ? init : undefined),
        onUpdate: typeof onUpdate === 'function' ? onUpdate : (typeof update === 'function' ? update : undefined),
        onRender: typeof onRender === 'function' ? onRender : (typeof render === 'function' ? render : undefined),
      };
    `;

    let hooks: JSGameHooks | null = null;
    const ok = sandbox.runSafe(
      'JS Compiler',
      () => {
        const fn = new Function('__xoGuard', wrapped) as (guard: () => void) => JSGameHooks;
        hooks = fn(() => sandbox.guardLoop());
      },
      2
    );

    const compiledHooks = hooks as JSGameHooks | null;
    if (!ok || !compiledHooks) return null;
    if (!compiledHooks.onInit && !compiledHooks.onUpdate && !compiledHooks.onRender) {
      sandbox.reportExternalError(
        'JS Compiler',
        'Define at least one lifecycle function: function onInit(engine) or function onUpdate(engine, dt).',
        1
      );
      return null;
    }
    return compiledHooks;
  }
}
