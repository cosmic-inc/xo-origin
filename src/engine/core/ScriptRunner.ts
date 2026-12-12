/**
 * ScriptRunner.ts — Live Sandbox Script Compiler & Executor
 * Safely compiles user/AI-edited JS/TS-lite game scripts and executes them
 * inside the Engine's Anti-Crash Sandbox with loop-watchdog protection.
 */

import type { Engine, GameModule } from './Engine';
import { createEntity } from './Entity';
import { RigidBody2D } from '../physics/RigidBody2D';
import { SpriteAnimator } from '../graphics/SpriteAnimator';
import { Tilemap } from '../graphics/Tilemap';

export interface ScriptExecutionContext {
  createEntity: typeof createEntity;
  RigidBody2D: typeof RigidBody2D;
  SpriteAnimator: typeof SpriteAnimator;
  Tilemap: typeof Tilemap;
  guardLoop: () => void;
  [extra: string]: unknown;
}

export class ScriptRunner {
  /**
   * Strips simple TypeScript annotations & ESM import/export wrappers so both
   * clean JavaScript and starter TypeScript snippets run directly in-browser.
   */
  public static transpileLite(source: string): string {
    let code = source
      .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
      .replace(/^\s*export\s+default\s+/gm, 'return ')
      .replace(/^\s*export\s+(?=(async\s+)?function\b|const\b|let\b|class\b)/gm, '');

    // Strip TypeScript interface/type declarations if present
    code = code.replace(/^\s*(?:export\s+)?interface\s+\w+\s*\{[\s\S]*?\}\s*$/gm, '');
    code = code.replace(/^\s*(?:export\s+)?type\s+\w+\s*=[^;]+;\s*$/gm, '');

    // Strip parameter type annotations like `(engine: Engine, dt: number)` -> `(engine, dt)`
    code = code.replace(/(\b[a-zA-Z_$][\w$]*)\s*:\s*(?:Engine|Entity|Renderer|Camera2D|number|string|boolean|void|unknown|any)(?:\[\])?/g, '$1');
    // Strip return type annotations like `): void {` or `): Promise<void> {`
    code = code.replace(/\)\s*:\s*[A-Za-z0-9_<>\[\]|&\s]+\s*\{/g, ') {');

    // Inject loop watchdog inside while/for loops to stop accidental infinite loops
    code = code.replace(/(while\s*\([^)]*\)\s*\{)/g, '$1 __xoGuard();');
    code = code.replace(/(for\s*\([^)]*\)\s*\{)/g, '$1 __xoGuard();');

    return code;
  }

  public static compileToModule(
    id: string,
    name: string,
    rawCode: string,
    engine: Engine,
    extras: Record<string, unknown> = {}
  ): GameModule {
    const jsCode = this.transpileLite(rawCode);
    const wrapped = `
      "use strict";
      const { createEntity, RigidBody2D, SpriteAnimator, Tilemap, guardLoop, ...rest } = __sdk;
      const __xoGuard = guardLoop;
      ${jsCode}
      if (typeof createGameModule === 'function') {
        return createGameModule();
      }
      return {
        id: ${JSON.stringify(id)},
        name: ${JSON.stringify(name)},
        onInit: typeof onInit === 'function' ? onInit : () => {},
        onUpdate: typeof onUpdate === 'function' ? onUpdate : undefined,
        onRender: typeof onRender === 'function' ? onRender : undefined,
        onDestroy: typeof onDestroy === 'function' ? onDestroy : undefined,
      };
    `;

    const sdk: ScriptExecutionContext = {
      createEntity,
      RigidBody2D,
      SpriteAnimator,
      Tilemap,
      guardLoop: () => engine.sandbox.guardLoop(),
      ...extras,
    };

    const factory = new Function('__sdk', wrapped) as (ctx: ScriptExecutionContext) => GameModule;
    const mod = factory(sdk);
    if (!mod || typeof mod.onInit !== 'function') {
      throw new Error('Script must export createGameModule() or define onInit(engine).');
    }
    return mod;
  }

  public static async runInEngine(
    engine: Engine,
    id: string,
    name: string,
    rawCode: string,
    extras: Record<string, unknown> = {}
  ): Promise<boolean> {
    let compiled: GameModule | null = null;
    const ok = engine.sandbox.runSafe('ScriptRunner:compile', () => {
      compiled = this.compileToModule(id, name, rawCode, engine, extras);
    });
    if (!ok || !compiled) return false;
    await engine.loadModule(compiled);
    engine.start();
    return true;
  }
}
