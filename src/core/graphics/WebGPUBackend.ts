/**
 * /core/graphics/WebGPUBackend.ts — Primary Vulkan-Grade WebGPU Backend
 * Maps directly to Vulkan (Android/Linux), Metal (Apple), and DX12 (Windows).
 * - Single-call Instanced Rendering up to 16,384 quads/SDF shapes per frame
 * - Offscreen Scene + Shadow Mask render passes -> Post-Processing Pass
 */

import type { Camera2D } from './Camera2D';
import type {
  GraphicsDevice,
  GraphicsStats,
  Light2DCmd,
  PostFXSettings,
  QuadInstanceCmd,
  ShadowOccluderRect,
} from './GraphicsDevice';
import { Lighting2D } from './Lighting2D';
import { ShadersWGSL } from './ShadersWGSL';

/* Minimal WebGPU type declarations so TypeScript strict builds without extra @webgpu/types pkg */
interface GPUCanvasCtx {
  configure(cfg: { device: GPUDev; format: string; alphaMode: string }): void;
  getCurrentTexture(): GPUTex;
}
interface GPUTex {
  createView(): GPUTexView;
  destroy(): void;
}
interface GPUTexView {}
interface GPUBuf {
  destroy(): void;
}
interface GPUDev {
  queue: {
    writeBuffer(buf: GPUBuf, offset: number, data: ArrayBufferView): void;
    copyExternalImageToTexture(
      src: { source: HTMLCanvasElement },
      dst: { texture: GPUTex },
      size: [number, number]
    ): void;
    submit(cmds: unknown[]): void;
  };
  createShaderModule(desc: { code: string }): unknown;
  createBuffer(desc: { size: number; usage: number }): GPUBuf;
  createTexture(desc: { size: [number, number]; format: string; usage: number }): GPUTex;
  createSampler(desc: { magFilter: string; minFilter: string }): unknown;
  createRenderPipeline(desc: unknown): { getBindGroupLayout(i: number): unknown };
  createBindGroup(desc: unknown): unknown;
  createCommandEncoder(): {
    beginRenderPass(desc: unknown): {
      setPipeline(p: unknown): void;
      setBindGroup(i: number, g: unknown): void;
      setVertexBuffer(slot: number, buf: GPUBuf): void;
      draw(vertexCount: number, instanceCount?: number): void;
      end(): void;
    };
    finish(): unknown;
  };
  destroy(): void;
}

const MAX_INSTANCES = 16384;
const FLOATS_PER_INSTANCE = 18; // rect(4) + uv(4) + color(4) + params(4) + extra(2)

export class WebGPUBackend implements GraphicsDevice {
  public readonly backend = 'webgpu' as const;
  public width = 1280;
  public height = 720;
  public postFX: PostFXSettings = {
    ambientLight: [0.78, 0.82, 0.94],
    bloomIntensity: 1.0,
    vignetteStrength: 0.22,
    chromaticAberration: 0.15,
    saturation: 1.08,
    contrast: 1.04,
    sharpenStrength: 0.45,
  };

  private device: GPUDev;
  private ctx: GPUCanvasCtx;
  private swapFormat: string;
  private camera: Camera2D | null = null;

  private instanceBuffer: GPUBuf;
  private instanceData = new Float32Array(MAX_INSTANCES * FLOATS_PER_INSTANCE);
  private instanceCount = 0;

  private sceneUniformBuf: GPUBuf;
  private postUniformBuf: GPUBuf;
  private shadowUniformBuf: GPUBuf;
  private shadowVertBuf: GPUBuf;
  private shadowVertData = new Float32Array(4096 * 2);
  private shadowVertCount = 0;

  private atlasTex: GPUTex;
  private sceneTex!: GPUTex;
  private shadowTex!: GPUTex;
  private sampler: unknown;

  private spritePipeline: { getBindGroupLayout(i: number): unknown };
  private shadowPipeline: { getBindGroupLayout(i: number): unknown };
  private postPipeline: { getBindGroupLayout(i: number): unknown };
  private spriteBindGroup: unknown;
  private shadowBindGroup: unknown;
  private postBindGroup: unknown;

  private lights: Light2DCmd[] = [];
  private occluders: ShadowOccluderRect[] = [];
  private clearColor: [number, number, number] = [0.02, 0.03, 0.06];
  private drawCalls = 0;
  private atlasUsedPercent = 0;

  public static async tryCreate(canvas: HTMLCanvasElement): Promise<WebGPUBackend | null> {
    if (typeof navigator === 'undefined') return null;
    const navGpu = (navigator as unknown as { gpu?: { requestAdapter(): Promise<{ requestDevice(): Promise<GPUDev> } | null>; getPreferredCanvasFormat(): string } }).gpu;
    if (!navGpu) return null;

    try {
      const adapter = await navGpu.requestAdapter();
      if (!adapter) return null;
      const device = await adapter.requestDevice();
      const ctx = canvas.getContext('webgpu') as unknown as GPUCanvasCtx | null;
      if (!ctx) return null;
      const format = navGpu.getPreferredCanvasFormat();
      ctx.configure({ device, format, alphaMode: 'opaque' });
      return new WebGPUBackend(canvas, device, ctx, format);
    } catch {
      return null;
    }
  }

  private constructor(canvas: HTMLCanvasElement, device: GPUDev, ctx: GPUCanvasCtx, format: string) {
    this.device = device;
    this.ctx = ctx;
    this.swapFormat = format;

    // Buffer usage flags: VERTEX=0x20, UNIFORM=0x40, COPY_DST=0x08
    this.instanceBuffer = device.createBuffer({
      size: this.instanceData.byteLength,
      usage: 0x20 | 0x08,
    });
    this.sceneUniformBuf = device.createBuffer({ size: 96, usage: 0x40 | 0x08 });
    this.shadowUniformBuf = device.createBuffer({ size: 64, usage: 0x40 | 0x08 });
    this.shadowVertBuf = device.createBuffer({ size: this.shadowVertData.byteLength, usage: 0x20 | 0x08 });
    this.postUniformBuf = device.createBuffer({ size: 640, usage: 0x40 | 0x08 });

    this.sampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
    this.atlasTex = device.createTexture({
      size: [2048, 2048],
      format: 'rgba8unorm',
      usage: 0x04 | 0x02 | 0x10, // TEXTURE_BINDING | COPY_DST | RENDER_ATTACHMENT
    });

    const spriteMod = device.createShaderModule({ code: ShadersWGSL.SPRITE_WGSL });
    this.spritePipeline = device.createRenderPipeline({
      layout: 'auto',
      vertex: {
        module: spriteMod,
        entryPoint: 'vs_main',
        buffers: [
          {
            arrayStride: FLOATS_PER_INSTANCE * 4,
            stepMode: 'instance',
            attributes: [
              { shaderLocation: 1, offset: 0, format: 'float32x4' },
              { shaderLocation: 2, offset: 16, format: 'float32x4' },
              { shaderLocation: 3, offset: 32, format: 'float32x4' },
              { shaderLocation: 4, offset: 48, format: 'float32x4' },
              { shaderLocation: 5, offset: 64, format: 'float32x2' },
            ],
          },
        ],
      },
      fragment: {
        module: spriteMod,
        entryPoint: 'fs_main',
        targets: [
          {
            format: 'rgba8unorm',
            blend: {
              color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha', operation: 'add' },
              alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' },
            },
          },
        ],
      },
      primitive: { topology: 'triangle-list' },
    });

    const shadowMod = device.createShaderModule({ code: ShadersWGSL.SHADOW_WGSL });
    this.shadowPipeline = device.createRenderPipeline({
      layout: 'auto',
      vertex: {
        module: shadowMod,
        entryPoint: 'vs_shadow',
        buffers: [{ arrayStride: 8, stepMode: 'vertex', attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x2' }] }],
      },
      fragment: {
        module: shadowMod,
        entryPoint: 'fs_shadow',
        targets: [{ format: 'rgba8unorm' }],
      },
      primitive: { topology: 'triangle-list' },
    });

    const postMod = device.createShaderModule({ code: ShadersWGSL.POST_FX_WGSL });
    this.postPipeline = device.createRenderPipeline({
      layout: 'auto',
      vertex: { module: postMod, entryPoint: 'vs_post' },
      fragment: { module: postMod, entryPoint: 'fs_post', targets: [{ format: this.swapFormat }] },
      primitive: { topology: 'triangle-list' },
    });

    this.spriteBindGroup = device.createBindGroup({
      layout: this.spritePipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: this.sceneUniformBuf } },
        { binding: 1, resource: this.sampler },
        { binding: 2, resource: this.atlasTex.createView() },
      ],
    });

    this.shadowBindGroup = device.createBindGroup({
      layout: this.shadowPipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer: this.shadowUniformBuf } }],
    });

    this.resize(canvas.clientWidth || 1280, canvas.clientHeight || 720, 2);
  }

  public setCamera(camera: Camera2D): void {
    this.camera = camera;
  }

  public resize(clientWidth: number, clientHeight: number, dprCap = 2): void {
    const scale = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, dprCap);
    this.width = Math.max(2, Math.floor(clientWidth * scale));
    this.height = Math.max(2, Math.floor(clientHeight * scale));

    if (this.sceneTex) this.sceneTex.destroy();
    if (this.shadowTex) this.shadowTex.destroy();

    this.sceneTex = this.device.createTexture({
      size: [this.width, this.height],
      format: 'rgba8unorm',
      usage: 0x04 | 0x10,
    });
    this.shadowTex = this.device.createTexture({
      size: [this.width, this.height],
      format: 'rgba8unorm',
      usage: 0x04 | 0x10,
    });

    this.postBindGroup = this.device.createBindGroup({
      layout: this.postPipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: this.postUniformBuf } },
        { binding: 1, resource: this.sampler },
        { binding: 2, resource: this.sceneTex.createView() },
        { binding: 3, resource: this.shadowTex.createView() },
      ],
    });
  }

  public uploadAtlasCanvas(canvas: HTMLCanvasElement): void {
    try {
      this.device.queue.copyExternalImageToTexture(
        { source: canvas },
        { texture: this.atlasTex },
        [canvas.width, canvas.height]
      );
    } catch {
      // ignore during resize
    }
  }

  public beginCommandPass(clearR = 0.02, clearG = 0.03, clearB = 0.06): void {
    this.clearColor = [clearR, clearG, clearB];
    this.instanceCount = 0;
    this.shadowVertCount = 0;
    this.lights.length = 0;
    this.occluders.length = 0;
    this.drawCalls = 0;
  }

  public submitQuad(cmd: QuadInstanceCmd): void {
    if (this.instanceCount >= MAX_INSTANCES) return;
    let o = this.instanceCount * FLOATS_PER_INSTANCE;
    const d = this.instanceData;
    const uv = cmd.uv ?? [0, 0, 1, 1];
    d[o++] = cmd.x; d[o++] = cmd.y; d[o++] = cmd.w; d[o++] = cmd.h;
    d[o++] = uv[0]; d[o++] = uv[1]; d[o++] = uv[2]; d[o++] = uv[3];
    d[o++] = cmd.r ?? 1; d[o++] = cmd.g ?? 1; d[o++] = cmd.b ?? 1; d[o++] = cmd.a ?? 1;
    d[o++] = cmd.rotation ?? 0;
    d[o++] = cmd.shapeType ?? 0;
    d[o++] = cmd.glow ?? 0;
    d[o++] = cmd.cornerRadius ?? 8;
    d[o++] = cmd.normalRelief ?? 0;
    d[o++] = cmd.screenSpace ? 1 : 0;
    this.instanceCount++;
  }

  public submitLight(light: Light2DCmd): void {
    if (this.lights.length >= 16) return;
    if (light.worldSpace && this.camera) {
      const [u, v] = this.camera.worldToScreenUV(light.x, light.y);
      this.lights.push({
        ...light,
        x: u,
        y: v,
        radius: light.radius / Math.max(1, this.camera.viewportHeight / this.camera.zoom),
        worldSpace: false,
      });
    } else {
      this.lights.push(light);
    }
  }

  public submitShadowOccluder(rect: ShadowOccluderRect): void {
    if (this.occluders.length < 128) {
      this.occluders.push(rect);
    }
  }

  public endCommandPass(): void {
    const proj = this.camera ? this.camera.getProjectionMatrix() : new Float32Array([
      2 / this.width, 0, 0, 0,
      0, -2 / this.height, 0, 0,
      0, 0, -1, 0,
      -1, 1, 0, 1,
    ]);

    const sceneUni = new Float32Array(20);
    sceneUni.set(proj, 0);
    sceneUni[16] = this.width;
    sceneUni[17] = this.height;
    sceneUni[18] = performance.now() * 0.001;
    this.device.queue.writeBuffer(this.sceneUniformBuf, 0, sceneUni);
    this.device.queue.writeBuffer(this.shadowUniformBuf, 0, proj);

    if (this.instanceCount > 0) {
      this.device.queue.writeBuffer(
        this.instanceBuffer,
        0,
        this.instanceData.subarray(0, this.instanceCount * FLOATS_PER_INSTANCE)
      );
    }

    // Build shadow triangles from occluders + shadow-casting lights
    this.shadowVertCount = 0;
    if (this.occluders.length > 0 && this.lights.length > 0 && this.camera) {
      for (const l of this.lights) {
        if (!l.castShadows) continue;
        const wx = this.camera.renderX + (l.x - 0.5) * (this.camera.viewportWidth / this.camera.zoom);
        const wy = this.camera.renderY + ((1 - l.y) - 0.5) * (this.camera.viewportHeight / this.camera.zoom);
        const tris = Lighting2D.castShadowPolygons(wx, wy, l.radius * this.camera.viewportHeight, this.occluders);
        for (const t of tris) {
          if (this.shadowVertCount + 3 >= 4096) break;
          let so = this.shadowVertCount * 2;
          this.shadowVertData[so++] = t[0]; this.shadowVertData[so++] = t[1];
          this.shadowVertData[so++] = t[2]; this.shadowVertData[so++] = t[3];
          this.shadowVertData[so++] = t[4]; this.shadowVertData[so++] = t[5];
          this.shadowVertCount += 3;
        }
      }
      if (this.shadowVertCount > 0) {
        this.device.queue.writeBuffer(
          this.shadowVertBuf,
          0,
          this.shadowVertData.subarray(0, this.shadowVertCount * 2)
        );
      }
    }

    // Upload PostFX Uniforms
    const postUni = new Float32Array(160);
    postUni[0] = 1 / this.width;
    postUni[1] = 1 / this.height;
    postUni[2] = this.postFX.bloomIntensity;
    postUni[3] = this.postFX.vignetteStrength;
    postUni[4] = this.postFX.chromaticAberration;
    postUni[5] = this.postFX.saturation;
    postUni[6] = this.postFX.contrast;
    postUni[7] = this.postFX.sharpenStrength;
    postUni[8] = this.postFX.ambientLight[0];
    postUni[9] = this.postFX.ambientLight[1];
    postUni[10] = this.postFX.ambientLight[2];
    postUni[11] = this.lights.length;
    for (let i = 0; i < this.lights.length; i++) {
      const l = this.lights[i]!;
      const base = 12 + i * 8;
      postUni[base] = l.x;
      postUni[base + 1] = l.y;
      postUni[base + 2] = l.radius;
      postUni[base + 3] = l.intensity;
      postUni[base + 4] = l.r;
      postUni[base + 5] = l.g;
      postUni[base + 6] = l.b;
      postUni[base + 7] = l.coneHalfAngle ?? Math.PI;
    }
    this.device.queue.writeBuffer(this.postUniformBuf, 0, postUni);

    const encoder = this.device.createCommandEncoder();

    // Pass 1: Sprites & SDF into Offscreen Scene Texture
    const scenePass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: this.sceneTex.createView(),
          clearValue: { r: this.clearColor[0], g: this.clearColor[1], b: this.clearColor[2], a: 1 },
          loadOp: 'clear',
          storeOp: 'store',
        },
      ],
    });
    if (this.instanceCount > 0) {
      scenePass.setPipeline(this.spritePipeline);
      scenePass.setBindGroup(0, this.spriteBindGroup);
      scenePass.setVertexBuffer(0, this.instanceBuffer);
      scenePass.draw(6, this.instanceCount);
      this.drawCalls++;
    }
    scenePass.end();

    // Pass 2: Shadow Mask Pass
    const shadowPass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: this.shadowTex.createView(),
          clearValue: { r: 0, g: 0, b: 0, a: 1 },
          loadOp: 'clear',
          storeOp: 'store',
        },
      ],
    });
    if (this.shadowVertCount > 0) {
      shadowPass.setPipeline(this.shadowPipeline);
      shadowPass.setBindGroup(0, this.shadowBindGroup);
      shadowPass.setVertexBuffer(0, this.shadowVertBuf);
      shadowPass.draw(this.shadowVertCount, 1);
      this.drawCalls++;
    }
    shadowPass.end();

    // Pass 3: Post-Processing -> Swapchain
    const swapView = this.ctx.getCurrentTexture().createView();
    const postPass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: swapView,
          clearValue: { r: 0, g: 0, b: 0, a: 1 },
          loadOp: 'clear',
          storeOp: 'store',
        },
      ],
    });
    postPass.setPipeline(this.postPipeline);
    postPass.setBindGroup(0, this.postBindGroup);
    postPass.draw(3, 1);
    this.drawCalls++;
    postPass.end();

    this.device.queue.submit([encoder.finish()]);
  }

  public getStats(): GraphicsStats {
    return {
      backend: 'webgpu',
      drawCalls: this.drawCalls,
      quadCount: this.instanceCount,
      atlasUsedPercent: this.atlasUsedPercent,
    };
  }

  public destroy(): void {
    this.instanceBuffer.destroy();
    this.sceneUniformBuf.destroy();
    this.shadowUniformBuf.destroy();
    this.shadowVertBuf.destroy();
    this.postUniformBuf.destroy();
    this.atlasTex.destroy();
    if (this.sceneTex) this.sceneTex.destroy();
    if (this.shadowTex) this.shadowTex.destroy();
    this.device.destroy();
  }
}
