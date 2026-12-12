/**
 * /core/languages/SharedMemoryBridge.ts — Zero-Copy TypedArray / Wasm Linear Memory Bridge
 * Allows HTML/JS, Rust+Wasm, and C+++Wasm to push draw quads, SDF shapes, dynamic lights,
 * shadow occluders, particles, and audio triggers directly to GraphicsDevice with ZERO JSON/GC.
 */

import type { Camera2D } from '../graphics/Camera2D';
import type { GraphicsDevice } from '../graphics/GraphicsDevice';
import type { ParticleGPU } from '../graphics/ParticleGPU';
import type { TextureAtlasPacker } from '../graphics/TextureAtlasPacker';
import type { AudioCore } from '../runtime/AudioCore';

export const CMD_STRIDE_FLOATS = 16;
export const MAX_CMDS = 4096;

export const enum CmdOpcode {
  NOP = 0,
  DRAW_QUAD = 1,
  DRAW_SDF_CIRCLE = 2,
  DRAW_SDF_BOX = 3,
  ADD_LIGHT = 4,
  ADD_SHADOW_BOX = 5,
  EMIT_PARTICLE = 6,
  SET_CAMERA = 7,
  PLAY_SFX = 8,
  DRAW_ASSET = 9,
}

export class SharedMemoryBridge {
  public readonly buffer: ArrayBuffer;
  public readonly inputView: Float32Array;
  public readonly cmdView: Float32Array;
  public readonly maxSlots: number;
  public cmdCount = 0;

  // Input block: 16 floats at byte offset 0 (64 bytes)
  // Command buffer: up to MAX_CMDS * 16 floats starting at byte offset 64
  private externalMemory: WebAssembly.Memory | null = null;
  private cmdOffsetFloats = 16;

  constructor(wasmMemory?: WebAssembly.Memory) {
    if (wasmMemory) {
      this.externalMemory = wasmMemory;
      this.buffer = wasmMemory.buffer;
      this.inputView = new Float32Array(this.buffer, 0, 16);
      const availFloats = Math.max(0, Math.floor((this.buffer.byteLength - 64) / 4));
      this.maxSlots = Math.min(MAX_CMDS, Math.floor(availFloats / CMD_STRIDE_FLOATS));
      this.cmdView = new Float32Array(this.buffer, 64, this.maxSlots * CMD_STRIDE_FLOATS);
    } else {
      this.maxSlots = MAX_CMDS;
      this.buffer = new ArrayBuffer(64 + MAX_CMDS * CMD_STRIDE_FLOATS * 4);
      this.inputView = new Float32Array(this.buffer, 0, 16);
      this.cmdView = new Float32Array(this.buffer, 64, MAX_CMDS * CMD_STRIDE_FLOATS);
    }
  }

  public bindWasmBuffer(memory: WebAssembly.Memory, inputByteOffset = 0, cmdByteOffset = 64): void {
    this.externalMemory = memory;
    this.cmdOffsetFloats = cmdByteOffset / 4;
    this.inputView.set(new Float32Array(memory.buffer, inputByteOffset, 16));
  }

  private getActiveCmdView(cmdByteOffset = 64): Float32Array {
    if (this.externalMemory) {
      const availFloats = Math.max(0, Math.floor((this.externalMemory.buffer.byteLength - cmdByteOffset) / 4));
      const slots = Math.min(this.maxSlots, Math.floor(availFloats / CMD_STRIDE_FLOATS));
      return new Float32Array(this.externalMemory.buffer, cmdByteOffset, slots * CMD_STRIDE_FLOATS);
    }
    return this.cmdView;
  }

  public writeInputState(
    moveX: number,
    moveY: number,
    actionA: boolean,
    actionB: boolean,
    justA: boolean,
    justB: boolean,
    vw: number,
    vh: number,
    elapsed: number,
    frame: number,
    inputByteOffset = 0
  ): void {
    const view = this.externalMemory
      ? new Float32Array(this.externalMemory.buffer, inputByteOffset, 16)
      : this.inputView;
    view[0] = moveX;
    view[1] = moveY;
    view[2] = actionA ? 1 : 0;
    view[3] = actionB ? 1 : 0;
    view[4] = justA ? 1 : 0;
    view[5] = justB ? 1 : 0;
    view[6] = vw;
    view[7] = vh;
    view[8] = elapsed;
    view[9] = frame;
  }

  public resetCommands(): void {
    this.cmdCount = 0;
  }

  public pushCommand(
    opcode: CmdOpcode,
    f1 = 0,
    f2 = 0,
    f3 = 0,
    f4 = 0,
    f5 = 0,
    f6 = 0,
    f7 = 1,
    f8 = 1,
    f9 = 1,
    f10 = 1,
    f11 = 0,
    f12 = 0,
    f13 = 0,
    f14 = 0
  ): void {
    if (this.cmdCount >= this.maxSlots) return;
    const view = this.getActiveCmdView(this.cmdOffsetFloats * 4);
    const o = this.cmdCount * CMD_STRIDE_FLOATS;
    view[o] = opcode;
    view[o + 1] = f1;
    view[o + 2] = f2;
    view[o + 3] = f3;
    view[o + 4] = f4;
    view[o + 5] = f5;
    view[o + 6] = f6;
    view[o + 7] = f7;
    view[o + 8] = f8;
    view[o + 9] = f9;
    view[o + 10] = f10;
    view[o + 11] = f11;
    view[o + 12] = f12;
    view[o + 13] = f13;
    view[o + 14] = f14;
    this.cmdCount++;
  }

  public flush(
    device: GraphicsDevice,
    atlas: TextureAtlasPacker,
    camera: Camera2D,
    particles: ParticleGPU,
    audio: AudioCore,
    assetSlotIds: string[],
    countOverride?: number,
    cmdByteOffset = 64
  ): void {
    const view = this.getActiveCmdView(cmdByteOffset);
    const count = Math.min(MAX_CMDS, countOverride ?? this.cmdCount);

    for (let i = 0; i < count; i++) {
      const o = i * CMD_STRIDE_FLOATS;
      const op = view[o]!;

      switch (op) {
        case CmdOpcode.DRAW_QUAD:
          device.submitQuad({
            x: view[o + 1]!,
            y: view[o + 2]!,
            w: view[o + 3]!,
            h: view[o + 4]!,
            rotation: view[o + 5]!,
            uv: atlas.get('__white')?.uv,
            r: view[o + 7]!,
            g: view[o + 8]!,
            b: view[o + 9]!,
            a: view[o + 10]!,
            glow: view[o + 11]!,
            normalRelief: view[o + 12]!,
            screenSpace: (view[o + 13] ?? 0) > 0.5,
          });
          break;

        case CmdOpcode.DRAW_SDF_CIRCLE:
          device.submitQuad({
            x: view[o + 1]! - view[o + 3]!,
            y: view[o + 2]! - view[o + 3]!,
            w: view[o + 3]! * 2,
            h: view[o + 3]! * 2,
            shapeType: 1,
            r: view[o + 7]!,
            g: view[o + 8]!,
            b: view[o + 9]!,
            a: view[o + 10]!,
            glow: view[o + 11]!,
            normalRelief: view[o + 12]!,
          });
          break;

        case CmdOpcode.DRAW_SDF_BOX:
          device.submitQuad({
            x: view[o + 1]!,
            y: view[o + 2]!,
            w: view[o + 3]!,
            h: view[o + 4]!,
            rotation: view[o + 5]!,
            cornerRadius: view[o + 6]!,
            shapeType: 2,
            r: view[o + 7]!,
            g: view[o + 8]!,
            b: view[o + 9]!,
            a: view[o + 10]!,
            glow: view[o + 11]!,
            normalRelief: view[o + 12]!,
          });
          break;

        case CmdOpcode.ADD_LIGHT:
          device.submitLight({
            x: view[o + 1]!,
            y: view[o + 2]!,
            radius: view[o + 3]!,
            intensity: view[o + 4]!,
            r: view[o + 7]!,
            g: view[o + 8]!,
            b: view[o + 9]!,
            castShadows: (view[o + 11] ?? 0) > 0.5,
            dirAngle: view[o + 12] ?? 0,
            coneHalfAngle: (view[o + 13] ?? 0) > 0 ? view[o + 13]! : Math.PI,
            worldSpace: true,
          });
          break;

        case CmdOpcode.ADD_SHADOW_BOX:
          device.submitShadowOccluder({
            x: view[o + 1]!,
            y: view[o + 2]!,
            w: view[o + 3]!,
            h: view[o + 4]!,
          });
          break;

        case CmdOpcode.EMIT_PARTICLE:
          particles.emit({
            x: view[o + 1]!,
            y: view[o + 2]!,
            count: 1,
            speedMin: Math.hypot(view[o + 3]!, view[o + 4]!) || 60,
            speedMax: (Math.hypot(view[o + 3]!, view[o + 4]!) || 60) * 1.15,
            angleMin: Math.atan2(view[o + 4]!, view[o + 3]!) - 0.25,
            angleMax: Math.atan2(view[o + 4]!, view[o + 3]!) + 0.25,
            sizeMin: view[o + 5]! || 5,
            sizeMax: (view[o + 5]! || 5) * 1.2,
            lifeMin: view[o + 6]! || 0.4,
            lifeMax: (view[o + 6]! || 0.4) * 1.2,
            r: view[o + 7]!,
            g: view[o + 8]!,
            b: view[o + 9]!,
            a: view[o + 10]!,
            glow: view[o + 11]!,
            gravity: view[o + 12] ?? 0,
          });
          break;

        case CmdOpcode.SET_CAMERA:
          camera.x = view[o + 1]!;
          camera.y = view[o + 2]!;
          if (view[o + 3]! > 0.1) camera.zoom = view[o + 3]!;
          if (view[o + 4]! > 0) camera.shake(view[o + 4]!);
          if ((view[o + 7]! + view[o + 8]! + view[o + 9]!) > 0) {
            device.postFX.ambientLight = [view[o + 7]!, view[o + 8]!, view[o + 9]!];
          }
          break;

        case CmdOpcode.PLAY_SFX: {
          const idx = Math.round(view[o + 1]!);
          const presets: Array<'laser' | 'explosion' | 'jump' | 'hit' | 'coin' | 'bass'> = [
            'laser',
            'explosion',
            'jump',
            'hit',
            'coin',
            'bass',
          ];
          audio.playPreset(presets[idx] ?? 'laser', view[o + 6] ?? 0);
          break;
        }

        case CmdOpcode.DRAW_ASSET: {
          const slot = Math.round(view[o + 6]!);
          const assetId = assetSlotIds[slot] ?? '__white';
          const region = atlas.get(assetId) ?? atlas.get('__white');
          device.submitQuad({
            x: view[o + 1]!,
            y: view[o + 2]!,
            w: view[o + 3]!,
            h: view[o + 4]!,
            rotation: view[o + 5]!,
            uv: region?.uv,
            r: view[o + 7]!,
            g: view[o + 8]!,
            b: view[o + 9]!,
            a: view[o + 10]!,
            glow: view[o + 11]!,
            normalRelief: view[o + 12]!,
          });
          break;
        }
      }
    }
  }
}
