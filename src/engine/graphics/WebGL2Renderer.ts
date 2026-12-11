/**
 * WebGL2Renderer.ts — High-Speed Batched Sprite & Glow Renderer
 * - 2,000 Quads per Draw Call (interleaved Float32Array vertex buffer)
 * - Offscreen FBO Post-Processing: Contrast Adaptive Sharpening (CAS),
 *   Fast 9-Tap Bloom, 2D Dynamic Point Lighting, Vignette, and ACES Tone Mapping.
 * - Automatic RAM Garbage Collection for idle textures on Low-RAM TVs.
 */

import { HardwareProfiler, type GraphicsConfig } from '../hardware/HardwareProfiler';
import type { Camera2D } from './Camera2D';
import type { LineDrawOptions, PointLight2D, Renderer, SpriteDrawOptions, TextDrawOptions } from './Renderer';
import { ShaderLibrary } from './ShaderLibrary';
import { TextureAtlas, type ManagedTexture } from './TextureAtlas';

export class WebGL2Renderer implements Renderer {
  public readonly backendName = 'webgl2' as const;
  public readonly config: GraphicsConfig;
  public readonly textures: TextureAtlas;
  public ambientLight: [number, number, number] = [0.85, 0.88, 0.96];

  private gl: WebGL2RenderingContext;
  private spriteProgram!: WebGLProgram;
  private postProgram!: WebGLProgram;

  private readonly MAX_QUADS = 2000;
  private readonly FLOATS_PER_VERTEX = 10; // x, y, u, v, r, g, b, a, texIdx, glow
  private vertexData: Float32Array;
  private vao!: WebGLVertexArrayObject;
  private vbo!: WebGLBuffer;
  private ebo!: WebGLBuffer;
  private quadCount = 0;
  private drawCallsThisFrame = 0;
  private currentScreenSpace = false;

  private boundTextures: WebGLTexture[] = [];
  private fbo: WebGLFramebuffer | null = null;
  private fboTexture: WebGLTexture | null = null;

  public width = 1280;
  public height = 720;
  private frameCounter = 0;
  private camera: Camera2D | null = null;
  private screenProjection = new Float32Array(16);
  private lights: PointLight2D[] = [];
  private lightPosRadiusBuf = new Float32Array(16 * 4);
  private lightColorBuf = new Float32Array(16 * 3);
  private textTextureKeys = new Map<string, string>();
  private radialGlowTex: ManagedTexture;
  private contextLost = false;
  private canvasElement: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement) {
    this.canvasElement = canvas;
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    if (!gl) {
      throw new Error('XO Origin: WebGL2 context unavailable.');
    }

    this.gl = gl;
    this.config = HardwareProfiler.detect(gl);
    this.textures = new TextureAtlas(gl);
    this.vertexData = new Float32Array(this.MAX_QUADS * 4 * this.FLOATS_PER_VERTEX);

    this.initShaders();
    this.initBatchBuffers();
    this.radialGlowTex = this.textures.createRadialGlowTexture('__xo_radial_glow', 64);
    this.resize(canvas.clientWidth || 1280, canvas.clientHeight || 720);

    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
  };

  private handleContextRestored = (): void => {
    this.contextLost = false;
    this.initShaders();
    this.initBatchBuffers();
    this.textures.clear();
    this.radialGlowTex = this.textures.createRadialGlowTexture('__xo_radial_glow', 64);
    this.resize(this.canvasElement.clientWidth || 1280, this.canvasElement.clientHeight || 720);
  };

  public setCamera(camera: Camera2D): void {
    this.camera = camera;
  }

  private compileShader(type: number, source: string): WebGLShader {
    const gl = this.gl;
    const shader = gl.createShader(type);
    if (!shader) throw new Error('Failed to create WebGLShader.');
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const err = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error(`Shader Compile Error: ${err}`);
    }
    return shader;
  }

  private createProgram(vsSource: string, fsSource: string): WebGLProgram {
    const gl = this.gl;
    const vs = this.compileShader(gl.VERTEX_SHADER, vsSource);
    const fs = this.compileShader(gl.FRAGMENT_SHADER, fsSource);
    const prog = gl.createProgram();
    if (!prog) throw new Error('Failed to create WebGLProgram.');
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const err = gl.getProgramInfoLog(prog);
      gl.deleteProgram(prog);
      throw new Error(`Program Link Error: ${err}`);
    }
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return prog;
  }

  private initShaders(): void {
    this.spriteProgram = this.createProgram(ShaderLibrary.SPRITE_VERT, ShaderLibrary.SPRITE_FRAG);
    this.postProgram = this.createProgram(ShaderLibrary.POST_VERT, ShaderLibrary.POST_FRAG);

    const gl = this.gl;
    gl.useProgram(this.spriteProgram);
    const samplers = new Int32Array([0, 1, 2, 3, 4, 5, 6, 7]);
    gl.uniform1iv(gl.getUniformLocation(this.spriteProgram, 'u_textures'), samplers);
  }

  private initBatchBuffers(): void {
    const gl = this.gl;
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);

    this.vbo = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.vertexData.byteLength, gl.DYNAMIC_DRAW);

    const stride = this.FLOATS_PER_VERTEX * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, stride, 8);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, stride, 16);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 1, gl.FLOAT, false, stride, 32);
    gl.enableVertexAttribArray(4);
    gl.vertexAttribPointer(4, 1, gl.FLOAT, false, stride, 36);

    const indices = new Uint16Array(this.MAX_QUADS * 6);
    for (let i = 0, v = 0; i < this.MAX_QUADS * 6; i += 6, v += 4) {
      indices[i] = v;
      indices[i + 1] = v + 1;
      indices[i + 2] = v + 2;
      indices[i + 3] = v + 2;
      indices[i + 4] = v + 3;
      indices[i + 5] = v;
    }

    this.ebo = gl.createBuffer()!;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ebo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
  }

  public resize(clientWidth: number, clientHeight: number): void {
    const gl = this.gl;
    const scale = this.config.resolutionScale;
    this.width = Math.max(2, Math.floor(clientWidth * scale));
    this.height = Math.max(2, Math.floor(clientHeight * scale));

    gl.canvas.width = this.width;
    gl.canvas.height = this.height;

    this.updateScreenProjection();

    if (this.fbo) gl.deleteFramebuffer(this.fbo);
    if (this.fboTexture) gl.deleteTexture(this.fboTexture);

    this.fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);

    this.fboTexture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.fboTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, this.width, this.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.fboTexture, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  private updateScreenProjection(): void {
    const m = this.screenProjection;
    m.fill(0);
    m[0] = 2 / this.width;
    m[5] = -2 / this.height;
    m[10] = -1;
    m[12] = -1;
    m[13] = 1;
    m[15] = 1;
  }

  public beginFrame(clearR = 0.03, clearG = 0.04, clearB = 0.08): void {
    if (this.contextLost) return;
    const gl = this.gl;
    this.frameCounter++;
    this.lights.length = 0;
    this.drawCallsThisFrame = 0;
    this.quadCount = 0;
    this.boundTextures.length = 0;
    this.currentScreenSpace = false;

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, this.width, this.height);
    gl.clearColor(clearR, clearG, clearB, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }

  public addLight(light: PointLight2D): void {
    if (this.lights.length >= this.config.maxLights) return;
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

  public drawSprite(opts: SpriteDrawOptions): void {
    if (this.contextLost) return;
    const screenSpace = Boolean(opts.screenSpace);
    if (screenSpace !== this.currentScreenSpace) {
      this.flushBatch();
      this.currentScreenSpace = screenSpace;
    }

    if (this.quadCount >= this.MAX_QUADS) {
      this.flushBatch();
    }

    let glTex: WebGLTexture | null = null;
    if (opts.textureId) {
      const managed = this.textures.get(opts.textureId, this.frameCounter);
      if (managed?.glTexture) {
        glTex = managed.glTexture;
      }
    }

    let texIndex = -1;
    if (glTex) {
      texIndex = this.boundTextures.indexOf(glTex);
      if (texIndex === -1) {
        if (this.boundTextures.length >= 8) {
          this.flushBatch();
        }
        texIndex = this.boundTextures.length;
        this.boundTextures.push(glTex);
      }
    }

    const r = opts.r ?? 1;
    const g = opts.g ?? 1;
    const b = opts.b ?? 1;
    const a = opts.a ?? 1;
    const glow = opts.glow ?? 0;
    const uvRect = opts.uv ?? [0, 0, 1, 1];
    const u0 = opts.flipX ? uvRect[2] : uvRect[0];
    const u1 = opts.flipX ? uvRect[0] : uvRect[2];
    const v0 = uvRect[1];
    const v1 = uvRect[3];

    const x = opts.x;
    const y = opts.y;
    const w = opts.w;
    const h = opts.h;
    const rot = opts.rotation ?? 0;

    let x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, x3: number, y3: number;

    if (Math.abs(rot) < 0.0001) {
      x0 = x;     y0 = y;
      x1 = x + w; y1 = y;
      x2 = x + w; y2 = y + h;
      x3 = x;     y3 = y + h;
    } else {
      const cx = x + w * 0.5;
      const cy = y + h * 0.5;
      const hw = w * 0.5;
      const hh = h * 0.5;
      const cos = Math.cos(rot);
      const sin = Math.sin(rot);

      x0 = cx + (-hw * cos - -hh * sin); y0 = cy + (-hw * sin + -hh * cos);
      x1 = cx + ( hw * cos - -hh * sin); y1 = cy + ( hw * sin + -hh * cos);
      x2 = cx + ( hw * cos -  hh * sin); y2 = cy + ( hw * sin +  hh * cos);
      x3 = cx + (-hw * cos -  hh * sin); y3 = cy + (-hw * sin +  hh * cos);
    }

    let offset = this.quadCount * 4 * this.FLOATS_PER_VERTEX;
    const vd = this.vertexData;

    vd[offset++] = x0; vd[offset++] = y0; vd[offset++] = u0; vd[offset++] = v0;
    vd[offset++] = r;  vd[offset++] = g;  vd[offset++] = b;  vd[offset++] = a;
    vd[offset++] = texIndex; vd[offset++] = glow;

    vd[offset++] = x1; vd[offset++] = y1; vd[offset++] = u1; vd[offset++] = v0;
    vd[offset++] = r;  vd[offset++] = g;  vd[offset++] = b;  vd[offset++] = a;
    vd[offset++] = texIndex; vd[offset++] = glow;

    vd[offset++] = x2; vd[offset++] = y2; vd[offset++] = u1; vd[offset++] = v1;
    vd[offset++] = r;  vd[offset++] = g;  vd[offset++] = b;  vd[offset++] = a;
    vd[offset++] = texIndex; vd[offset++] = glow;

    vd[offset++] = x3; vd[offset++] = y3; vd[offset++] = u0; vd[offset++] = v1;
    vd[offset++] = r;  vd[offset++] = g;  vd[offset++] = b;  vd[offset++] = a;
    vd[offset++] = texIndex; vd[offset++] = glow;

    this.quadCount++;
  }

  public drawLine(opts: LineDrawOptions): void {
    const dx = opts.x2 - opts.x1;
    const dy = opts.y2 - opts.y1;
    const len = Math.hypot(dx, dy);
    if (len < 0.001) return;
    const thickness = opts.thickness ?? 3;
    const cx = (opts.x1 + opts.x2) * 0.5;
    const cy = (opts.y1 + opts.y2) * 0.5;
    this.drawSprite({
      x: cx - len * 0.5,
      y: cy - thickness * 0.5,
      w: len,
      h: thickness,
      rotation: Math.atan2(dy, dx),
      r: opts.r ?? 0,
      g: opts.g ?? 0.94,
      b: opts.b ?? 1,
      a: opts.a ?? 1,
      glow: opts.glow ?? 1.0,
      screenSpace: opts.screenSpace,
    });
  }

  public drawCircle(
    x: number,
    y: number,
    radius: number,
    r: number,
    g: number,
    b: number,
    a = 1,
    glow = 0
  ): void {
    this.drawSprite({
      x: x - radius,
      y: y - radius,
      w: radius * 2,
      h: radius * 2,
      textureId: this.radialGlowTex.id,
      r,
      g,
      b,
      a,
      glow,
    });
  }

  public drawText(opts: TextDrawOptions): void {
    const size = opts.size ?? 16;
    const color = opts.color ?? '#FFFFFF';
    const key = `__txt:${size}:${color}:${opts.text}`;
    let texId = this.textTextureKeys.get(key);

    if (!texId || !this.textures.has(texId)) {
      const c = document.createElement('canvas');
      const ctx = c.getContext('2d');
      if (!ctx) return;
      ctx.font = `700 ${size}px Inter, system-ui, sans-serif`;
      const metrics = ctx.measureText(opts.text);
      c.width = Math.max(8, Math.ceil(metrics.width + 12));
      c.height = Math.max(8, Math.ceil(size * 1.45));
      ctx.font = `700 ${size}px Inter, system-ui, sans-serif`;
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillText(opts.text, 7, c.height / 2 + 1);
      ctx.fillStyle = color;
      ctx.fillText(opts.text, 6, c.height / 2);
      texId = key;
      this.textTextureKeys.set(key, texId);
      this.textures.createFromSource(texId, c, false, false);
    }

    const managed = this.textures.get(texId, this.frameCounter);
    if (!managed) return;
    let drawX = opts.x;
    if (opts.align === 'center') drawX -= managed.width * 0.5;
    else if (opts.align === 'right') drawX -= managed.width;

    this.drawSprite({
      x: drawX,
      y: opts.y - managed.height * 0.5,
      w: managed.width,
      h: managed.height,
      textureId: texId,
      glow: 0.25,
      screenSpace: opts.screenSpace,
    });
  }

  private flushBatch(): void {
    if (this.quadCount === 0) return;
    const gl = this.gl;

    gl.useProgram(this.spriteProgram);
    const proj =
      this.currentScreenSpace || !this.camera
        ? this.screenProjection
        : this.camera.getProjectionMatrix();
    gl.uniformMatrix4fv(gl.getUniformLocation(this.spriteProgram, 'u_projection'), false, proj);

    for (let i = 0; i < this.boundTextures.length; i++) {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, this.boundTextures[i]!);
    }

    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferSubData(
      gl.ARRAY_BUFFER,
      0,
      this.vertexData.subarray(0, this.quadCount * 4 * this.FLOATS_PER_VERTEX)
    );
    gl.drawElements(gl.TRIANGLES, this.quadCount * 6, gl.UNSIGNED_SHORT, 0);
    gl.bindVertexArray(null);

    this.drawCallsThisFrame++;
    this.quadCount = 0;
    this.boundTextures.length = 0;
  }

  public endFrame(): void {
    this.flushBatch();

    const gl = this.gl;
    // Pass 2: Offscreen FBO -> Fullscreen Post-Process (CAS + Bloom + Lighting + ACES)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.width, this.height);
    gl.disable(gl.BLEND);

    gl.useProgram(this.postProgram);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.fboTexture);

    gl.uniform1i(gl.getUniformLocation(this.postProgram, 'u_sceneTex'), 0);
    gl.uniform2f(gl.getUniformLocation(this.postProgram, 'u_texelSize'), 1 / this.width, 1 / this.height);
    gl.uniform1f(
      gl.getUniformLocation(this.postProgram, 'u_sharpenStrength'),
      this.config.enableSharpening ? this.config.sharpenStrength : 0
    );
    gl.uniform1i(gl.getUniformLocation(this.postProgram, 'u_enableBloom'), this.config.enableBloom ? 1 : 0);
    gl.uniform1i(
      gl.getUniformLocation(this.postProgram, 'u_enableLights'),
      this.config.enableDynamicLights ? 1 : 0
    );
    gl.uniform3f(
      gl.getUniformLocation(this.postProgram, 'u_ambientLight'),
      this.ambientLight[0],
      this.ambientLight[1],
      this.ambientLight[2]
    );

    const lightCount = Math.min(16, this.lights.length);
    gl.uniform1i(gl.getUniformLocation(this.postProgram, 'u_lightCount'), lightCount);

    for (let i = 0; i < lightCount; i++) {
      const l = this.lights[i]!;
      this.lightPosRadiusBuf[i * 4] = l.x;
      this.lightPosRadiusBuf[i * 4 + 1] = l.y;
      this.lightPosRadiusBuf[i * 4 + 2] = l.radius;
      this.lightPosRadiusBuf[i * 4 + 3] = l.intensity;

      this.lightColorBuf[i * 3] = l.r;
      this.lightColorBuf[i * 3 + 1] = l.g;
      this.lightColorBuf[i * 3 + 2] = l.b;
    }

    if (lightCount > 0) {
      gl.uniform4fv(gl.getUniformLocation(this.postProgram, 'u_lightPosRadius'), this.lightPosRadiusBuf);
      gl.uniform3fv(gl.getUniformLocation(this.postProgram, 'u_lightColor'), this.lightColorBuf);
    }

    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.drawCallsThisFrame++;

    // Periodic RAM Auto-Unload for Smart TVs
    if (this.frameCounter % 180 === 0) {
      this.textures.garbageCollect(this.frameCounter, this.config.textureIdleFrames);
    }
  }

  public createTextureFromSource(
    id: string,
    source: HTMLImageElement | HTMLCanvasElement,
    pixelArt = false,
    pinned = false
  ): ManagedTexture {
    return this.textures.createFromSource(id, source, pixelArt, pinned);
  }

  public loadTexture(
    id: string,
    url: string,
    pixelArt = false,
    pinned = false
  ): Promise<ManagedTexture | null> {
    return this.textures.loadFromUrl(id, url, pixelArt, pinned);
  }

  public getDrawCallCount(): number {
    return this.drawCallsThisFrame;
  }

  public destroy(): void {
    const gl = this.gl;
    this.textures.clear();
    if (this.fbo) gl.deleteFramebuffer(this.fbo);
    if (this.fboTexture) gl.deleteTexture(this.fboTexture);
    if (this.vbo) gl.deleteBuffer(this.vbo);
    if (this.ebo) gl.deleteBuffer(this.ebo);
    if (this.vao) gl.deleteVertexArray(this.vao);
    if (this.spriteProgram) gl.deleteProgram(this.spriteProgram);
    if (this.postProgram) gl.deleteProgram(this.postProgram);
  }
}
