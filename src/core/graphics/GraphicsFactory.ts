/**
 * /core/graphics/GraphicsFactory.ts — WebGPU Primary + Automatic WebGL 2 Fallback
 */

import type { GraphicsDevice } from './GraphicsDevice';
import { WebGL2Backend } from './WebGL2Backend';
import { WebGPUBackend } from './WebGPUBackend';

export async function createGraphicsDevice(
  canvas: HTMLCanvasElement,
  onContextLost?: () => void,
  onContextRestored?: () => void
): Promise<GraphicsDevice> {
  const gpu = await WebGPUBackend.tryCreate(canvas);
  if (gpu) {
    return gpu;
  }
  return new WebGL2Backend(canvas, onContextLost, onContextRestored);
}
