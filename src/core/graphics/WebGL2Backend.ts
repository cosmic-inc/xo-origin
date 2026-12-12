/**
 * /core/graphics/WebGL2Backend.ts — High-Speed Instanced WebGL 2 Backend
 * Automatic fallback when WebGPU is unavailable; supports 16,384+ instanced quads/SDFs,
 * 2D Raycast Shadows, Point/Spot Lights, Bloom, Chromatic Aberration, CAS & ACES.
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
import { ShadersGLSL } from './ShadersGLSL';

const MAX_INSTANCES = 16384;
const FLOATS_PER_INSTANCE = 18; // rect(4), uv(4), color(4), params(4), extra(2)

export class WebGL2Backend implements GraphicsDevice {
  public readonly backend = 'webgl2' as const;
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

  private canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext;
  private camera: Camera2D | null = null;
  private contextLost = false;

  private spriteProg!: WebGLProgram;
  private shadowProg!: WebGLProgram;
  private postProg!: WebGLProgram;

  private spriteVao!: WebGLVertexArrayObject;
  private cornerVbo!: WebGLBuffer;
  private instanceVbo!: WebGLBuffer;
  private instanceData = new Float32Array(MAX_INSTANCES * FLOATS_PER_INSTANCE);
  private instanceCount = 0;

  private shadowVao!: WebGLVertexArrayObject;
  private shadowVbo!: WebGLBuffer;
  private shadowVertData = new Float32Array(4096 * 2);
  private shadowVertCount = 0;

  private atlasTex!: WebGLTexture;
  private sceneFbo: WebGLFramebuffer | null = null;
  private sceneTex: WebGLTexture | null = null;
  private shadowFbo: WebGLFramebuffer | null = null;
  private shadowTex: WebGLTexture | null = null;

  private lights: Light2DCmd[] = [];
  private occluders: ShadowOccluderRect[] = [];
  private lightPosRadInt = new Float32Array(16 * 4);
  private lightColDirCone = new Float32Array(16 * 4);
  private lightDir = new Float32Array(16);

  private clearColor: [number, number, number] = [0.02, 0.03, 0.06];
  private drawCalls = 0;

  private onContextLostCb?: () => void;
  private onContextRestoredCb?: () => void;

  constructor(
    canvas: HTMLCanvasElement,
    onContextLost?: () => void,
    onContextRestored?: () => void
  ) {
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    if (!gl) {
      throw new Error('XO Origin: Neither WebGPU nor WebGL2 is supported on this browser.');
    }

    this.canvas = canvas;
    this.gl = gl;
    this.onContextLostCb = onContextLost;
    this.onContextRestoredCb = onContextRestored;

    this.initPipeline();
    this.resize(canvas.clientWidth || 1280, canvas.clientHeight || 720, 2);

    canvas.addEventListener('webglcontextlost', this.handleLost);
    canvas.addEventListener('webglcontextrestored', this.handleRestored);
  }

  private handleLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    this.onContextLostCb?.();
  };

  private handleRestored = (): void => {
    this.contextLost = false;
    this.initPipeline();
    this.resize(this.canvas.clientWidth || 1280, this.canvas.clientHeight || 720, 2);
    this.onContextRestoredCb?.();
  };

  private compileShader(type: number, src: string): WebGLShader {
    const gl = this.gl;
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const msg = gl.getShaderInfoLog(sh);
      gl.deleteShader(sh);
      throw new Error(`GLSL Compile Error: ${msg}`);
    }
    return sh;
  }

  private linkProgram(vsSrc: string, fsSrc: string): WebGLProgram {
    const gl = this.gl;
    const vs = this.compileShader(gl.VERTEX_SHADER, vsSrc);
    const fs = this.compileShader(gl.FRAGMENT_SHADER, fsSrc);
    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const msg = gl.getProgramInfoLog(prog);
      gl.deleteProgram(prog);
      throw new Error(`GLSL Link Error: ${msg}`);
    }
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return prog;
  }

  private initPipeline(): void {
    const gl = this.gl;
    this.spriteProg = this.linkProgram(ShadersGLSL.INSTANCED_VERT, ShadersGLSL.INSTANCED_FRAG);
    this.shadowProg = this.linkProgram(ShadersGLSL.SHADOW_VERT, ShadersGLSL.SHADOW_FRAG);
    this.postProg = this.linkProgram(ShadersGLSL.POST_VERT, ShadersGLSL.POST_FRAG);

    // Instanced Sprite VAO
    this.spriteVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.spriteVao);

    const corners = new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]);
    this.cornerVbo = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.cornerVbo);
    gl.bufferData(gl.ARRAY_BUFFER, corners, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);

    this.instanceVbo = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceVbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.instanceData.byteLength, gl.DYNAMIC_DRAW);

    const stride = FLOATS_PER_INSTANCE * 4;
    const attribs: Array<[number, number, number]> = [
      [1, 4, 0],
      [2, 4, 16],
      [3, 4, 32],
      [4, 4, 48],
      [5, 2, 64],
    ];
    for (const [loc, size, offset] of attribs) {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, offset);
      gl.vertexAttribDivisor(loc, 1);
    }
    gl.bindVertexArray(null);

    // Shadow Geometry VAO
    this.shadowVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.shadowVao);
    this.shadowVbo = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.shadowVbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.shadowVertData.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
    gl.bindVertexArray(null);

    // Atlas Texture (2x2 white default)
    this.atlasTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      2,
      2,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255])
    );
  }

  public setCamera(camera: Camera2D): void {
    this.camera = camera;
  }

  public resize(clientWidth: number, clientHeight: number, dprCap = 2): void {
    if (this.contextLost) return;
    const gl = this.gl;
    const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, dprCap);
    this.width = Math.max(2, Math.floor(clientWidth * dpr));
    this.height = Math.max(2, Math.floor(clientHeight * dpr));
    this.canvas.width = this.width;
    this.canvas.height = this.height;

    const rebuildTarget = (
      oldFbo: WebGLFramebuffer | null,
      oldTex: WebGLTexture | null
    ): [WebGLFramebuffer, WebGLTexture] => {
      if (oldFbo) gl.deleteFramebuffer(oldFbo);
      if (oldTex) gl.deleteTexture(oldTex);
      const fbo = gl.createFramebuffer()!;
      const tex = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, this.width, this.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return [fbo, tex];
    };

    [this.sceneFbo, this.sceneTex] = rebuildTarget(this.sceneFbo, this.sceneTex);
    [this.shadowFbo, this.shadowTex] = rebuildTarget(this.shadowFbo, this.shadowTex);
  }

  public uploadAtlasCanvas(canvas: HTMLCanvasElement): void {
    if (this.contextLost) return;
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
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
    if (this.contextLost) return;
    const gl = this.gl;
    const proj = this.camera
      ? this.camera.getProjectionMatrix()
      : new Float32Array([2 / this.width, 0, 0, 0, 0, -2 / this.height, 0, 0, 0, 0, -1, 0, -1, 1, 0, 1]);

    // Pass 1: Scene FBO (Instanced Quads + SDFs)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneFbo);
    gl.viewport(0, 0, this.width, this.height);
    gl.clearColor(this.clearColor[0], this.clearColor[1], this.clearColor[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    if (this.instanceCount > 0) {
      gl.useProgram(this.spriteProg);
      gl.uniformMatrix4fv(gl.getUniformLocation(this.spriteProg, 'u_projection'), false, proj);
      gl.uniform2f(gl.getUniformLocation(this.spriteProg, 'u_viewport'), this.width, this.height);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
      gl.uniform1i(gl.getUniformLocation(this.spriteProg, 'u_atlasTex'), 0);

      gl.bindVertexArray(this.spriteVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceVbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.instanceData.subarray(0, this.instanceCount * FLOATS_PER_INSTANCE));
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.instanceCount);
      gl.bindVertexArray(null);
      this.drawCalls++;
    }

    // Pass 2: 2D Raycast Shadows FBO
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.BLEND);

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
        gl.useProgram(this.shadowProg);
        gl.uniformMatrix4fv(gl.getUniformLocation(this.shadowProg, 'u_projection'), false, proj);
        gl.bindVertexArray(this.shadowVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.shadowVbo);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.shadowVertData.subarray(0, this.shadowVertCount * 2));
        gl.drawArrays(gl.TRIANGLES, 0, this.shadowVertCount);
        gl.bindVertexArray(null);
        this.drawCalls++;
      }
    }

    // Pass 3: Post-Processing -> Screen
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.width, this.height);
    gl.useProgram(this.postProg);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.sceneTex);
    gl.uniform1i(gl.getUniformLocation(this.postProg, 'u_sceneTex'), 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.uniform1i(gl.getUniformLocation(this.postProg, 'u_shadowTex'), 1);

    gl.uniform2f(gl.getUniformLocation(this.postProg, 'u_texelSize'), 1 / this.width, 1 / this.height);
    gl.uniform1f(gl.getUniformLocation(this.postProg, 'u_bloomIntensity'), this.postFX.bloomIntensity);
    gl.uniform1f(gl.getUniformLocation(this.postProg, 'u_vignetteStrength'), this.postFX.vignetteStrength);
    gl.uniform1f(gl.getUniformLocation(this.postProg, 'u_chromaticAberration'), this.postFX.chromaticAberration);
    gl.uniform1f(gl.getUniformLocation(this.postProg, 'u_saturation'), this.postFX.saturation);
    gl.uniform1f(gl.getUniformLocation(this.postProg, 'u_contrast'), this.postFX.contrast);
    gl.uniform1f(gl.getUniformLocation(this.postProg, 'u_sharpenStrength'), this.postFX.sharpenStrength);
    gl.uniform3f(
      gl.getUniformLocation(this.postProg, 'u_ambientLight'),
      this.postFX.ambientLight[0],
      this.postFX.ambientLight[1],
      this.postFX.ambientLight[2]
    );

    const lc = Math.min(16, this.lights.length);
    gl.uniform1i(gl.getUniformLocation(this.postProg, 'u_lightCount'), lc);
    for (let i = 0; i < lc; i++) {
      const l = this.lights[i]!;
      this.lightPosRadInt[i * 4] = l.x;
      this.lightPosRadInt[i * 4 + 1] = l.y;
      this.lightPosRadInt[i * 4 + 2] = l.radius;
      this.lightPosRadInt[i * 4 + 3] = l.intensity;
      this.lightColDirCone[i * 4] = l.r;
      this.lightColDirCone[i * 4 + 1] = l.g;
      this.lightColDirCone[i * 4 + 2] = l.b;
      this.lightColDirCone[i * 4 + 3] = l.coneHalfAngle ?? Math.PI;
      this.lightDir[i] = l.dirAngle ?? 0;
    }
    if (lc > 0) {
      gl.uniform4fv(gl.getUniformLocation(this.postProg, 'u_lightPosRadInt'), this.lightPosRadInt);
      gl.uniform4fv(gl.getUniformLocation(this.postProg, 'u_lightColDirCone'), this.lightColDirCone);
      gl.uniform1fv(gl.getUniformLocation(this.postProg, 'u_lightDir'), this.lightDir);
    }

    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.drawCalls++;
  }

  public getStats(): GraphicsStats {
    return {
      backend: 'webgl2',
      drawCalls: this.drawCalls,
      quadCount: this.instanceCount,
      atlasUsedPercent: 0,
    };
  }

  public destroy(): void {
    this.canvas.removeEventListener('webglcontextlost', this.handleLost);
    this.canvas.removeEventListener('webglcontextrestored', this.handleRestored);
    const gl = this.gl;
    if (this.sceneFbo) gl.deleteFramebuffer(this.sceneFbo);
    if (this.sceneTex) gl.deleteTexture(this.sceneTex);
    if (this.shadowFbo) gl.deleteFramebuffer(this.shadowFbo);
    if (this.shadowTex) gl.deleteTexture(this.shadowTex);
    if (this.atlasTex) gl.deleteTexture(this.atlasTex);
    if (this.cornerVbo) gl.deleteBuffer(this.cornerVbo);
    if (this.instanceVbo) gl.deleteBuffer(this.instanceVbo);
    if (this.shadowVbo) gl.deleteBuffer(this.shadowVbo);
    if (this.spriteVao) gl.deleteVertexArray(this.spriteVao);
    if (this.shadowVao) gl.deleteVertexArray(this.shadowVao);
    if (this.spriteProg) gl.deleteProgram(this.spriteProg);
    if (this.shadowProg) gl.deleteProgram(this.shadowProg);
    if (this.postProg) gl.deleteProgram(this.postProg);
  }
}
