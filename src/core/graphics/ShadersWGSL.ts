/**
 * /core/graphics/ShadersWGSL.ts — Vulkan-Grade WGSL Shaders for WebGPU Backend
 * Supports:
 * - Instanced Quad / Sprite Rendering (16,384+ quads per draw call)
 * - Signed Distance Field (SDF) Shapes (Circles, Rounded Boxes, Beams/Pills)
 * - Normal / Height Relief Shading factor
 * - Post-Processing: 2D Point/Spot Lights, 2D Shadow Occlusion, Bloom, Chromatic Aberration,
 *   Color Grading, Vignette & ACES Filmic Tone Mapping.
 */

export const ShadersWGSL = {
  SPRITE_WGSL: /* wgsl */ `
struct SceneUniforms {
  projection: mat4x4<f32>,
  viewport: vec2<f32>,
  time: f32,
  _pad: f32,
};

struct InstanceData {
  @location(1) rect: vec4<f32>,      // x, y, w, h
  @location(2) uvRect: vec4<f32>,    // u0, v0, u1, v1
  @location(3) color: vec4<f32>,     // r, g, b, a
  @location(4) params: vec4<f32>,    // rotation, shapeType, glow, cornerRadius
  @location(5) extra: vec4<f32>,     // normalRelief, screenSpace, 0, 0
};

@group(0) @binding(0) var<uniform> u_scene: SceneUniforms;
@group(0) @binding(1) var u_atlasSampler: sampler;
@group(0) @binding(2) var u_atlasTex: texture_2d<f32>;

struct VertexOut {
  @builtin(position) position: vec4<f32>,
  @location(0) uv: vec2<f32>,
  @location(1) localUV: vec2<f32>,
  @location(2) color: vec4<f32>,
  @location(3) params: vec4<f32>,
  @location(4) extra: vec4<f32>,
  @location(5) size: vec2<f32>,
};

@vertex
fn vs_main(@builtin(vertex_index) vid: u32, inst: InstanceData) -> VertexOut {
  let corners = array<vec2<f32>, 6>(
    vec2<f32>(0.0, 0.0),
    vec2<f32>(1.0, 0.0),
    vec2<f32>(1.0, 1.0),
    vec2<f32>(0.0, 0.0),
    vec2<f32>(1.0, 1.0),
    vec2<f32>(0.0, 1.0)
  );
  let c = corners[vid];
  let center = inst.rect.xy + inst.rect.zw * 0.5;
  let local = (c - vec2<f32>(0.5, 0.5)) * inst.rect.zw;
  let rot = inst.params.x;
  let cs = cos(rot);
  let sn = sin(rot);
  let rotated = vec2<f32>(local.x * cs - local.y * sn, local.x * sn + local.y * cs) + center;

  var out: VertexOut;
  if (inst.extra.y > 0.5) {
    // Screen space 0..viewport
    let ndc = vec2<f32>(
      (rotated.x / max(u_scene.viewport.x, 1.0)) * 2.0 - 1.0,
      1.0 - (rotated.y / max(u_scene.viewport.y, 1.0)) * 2.0
    );
    out.position = vec4<f32>(ndc, 0.0, 1.0);
  } else {
    out.position = u_scene.projection * vec4<f32>(rotated, 0.0, 1.0);
  }

  out.uv = mix(inst.uvRect.xy, inst.uvRect.zw, c);
  out.localUV = c;
  out.color = inst.color;
  out.params = inst.params;
  out.extra = inst.extra;
  out.size = inst.rect.zw;
  return out;
}

@fragment
fn fs_main(in: VertexOut) -> @location(0) vec4<f32> {
  let shapeType = i32(in.params.y + 0.5);
  var alphaMask: f32 = 1.0;
  var reliefFactor: f32 = 1.0;

  if (shapeType == 1) {
    // SDF Circle (razor-sharp at any zoom)
    let p = in.localUV * 2.0 - 1.0;
    let d = length(p) - 0.96;
    let aa = max(fwidth(d), 0.02);
    alphaMask = 1.0 - smoothstep(-aa, aa, d);
    reliefFactor = 1.0 - in.extra.x * 0.32 * length(p);
  } else if (shapeType == 2 || shapeType == 3) {
    // SDF Rounded Box / Beam Pill
    let halfSize = max(in.size * 0.5, vec2<f32>(1.0, 1.0));
    let p = (in.localUV - 0.5) * in.size;
    let r = select(min(in.params.w, min(halfSize.x, halfSize.y)), min(halfSize.x, halfSize.y), shapeType == 3);
    let q = abs(p) - (halfSize - vec2<f32>(r, r));
    let d = length(max(q, vec2<f32>(0.0, 0.0))) + min(max(q.x, q.y), 0.0) - r;
    let aa = max(fwidth(d), 0.75);
    alphaMask = 1.0 - smoothstep(-aa, aa, d);
    reliefFactor = 1.0 - in.extra.x * 0.25 * clamp(p.y / max(halfSize.y, 1.0), 0.0, 1.0);
  }

  let texSample = textureSample(u_atlasTex, u_atlasSampler, in.uv);
  var col = select(texSample, vec4<f32>(1.0), shapeType > 0) * in.color;
  col.a *= alphaMask;
  if (col.a < 0.01) {
    discard;
  }

  col = vec4<f32>(col.rgb * reliefFactor * (1.0 + in.params.z * 1.45), col.a);
  return col;
}
`,

  SHADOW_WGSL: /* wgsl */ `
struct ShadowUniforms {
  projection: mat4x4<f32>,
};
@group(0) @binding(0) var<uniform> u_shadow: ShadowUniforms;

@vertex
fn vs_shadow(@location(0) pos: vec2<f32>) -> @builtin(position) vec4<f32> {
  return u_shadow.projection * vec4<f32>(pos, 0.0, 1.0);
}

@fragment
fn fs_shadow() -> @location(0) vec4<f32> {
  return vec4<f32>(0.0, 0.0, 0.0, 1.0);
}
`,

  POST_FX_WGSL: /* wgsl */ `
struct LightData {
  posRadiusIntensity: vec4<f32>, // xy = screenUV, z = radius, w = intensity
  colorAngleCone: vec4<f32>,     // rgb = color, w = packed cone/dir
};

struct PostUniforms {
  texelSize: vec2<f32>,
  bloomIntensity: f32,
  vignetteStrength: f32,
  chromaticAberration: f32,
  saturation: f32,
  contrast: f32,
  sharpenStrength: f32,
  ambientLight: vec3<f32>,
  lightCount: f32,
  lights: array<LightData, 16>,
};

@group(0) @binding(0) var<uniform> u_post: PostUniforms;
@group(0) @binding(1) var u_sampler: sampler;
@group(0) @binding(2) var u_sceneTex: texture_2d<f32>;
@group(0) @binding(3) var u_shadowTex: texture_2d<f32>;

struct PostOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vs_post(@builtin(vertex_index) vid: u32) -> PostOut {
  let pts = array<vec2<f32>, 3>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>( 3.0, -1.0),
    vec2<f32>(-1.0,  3.0)
  );
  let p = pts[vid];
  var out: PostOut;
  out.pos = vec4<f32>(p, 0.0, 1.0);
  out.uv = vec2<f32>(p.x * 0.5 + 0.5, 1.0 - (p.y * 0.5 + 0.5));
  return out;
}

fn acesToneMap(x: vec3<f32>) -> vec3<f32> {
  let a = 2.51;
  let b = 0.03;
  let c = 2.43;
  let d = 0.59;
  let e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), vec3<f32>(0.0), vec3<f32>(1.0));
}

@fragment
fn fs_post(in: PostOut) -> @location(0) vec4<f32> {
  // Chromatic Aberration
  let caOffset = (in.uv - vec2<f32>(0.5)) * u_post.chromaticAberration * 0.012;
  let rCh = textureSample(u_sceneTex, u_sampler, in.uv + caOffset).r;
  let gCh = textureSample(u_sceneTex, u_sampler, in.uv).g;
  let bCh = textureSample(u_sceneTex, u_sampler, in.uv - caOffset).b;
  var color = vec3<f32>(rCh, gCh, bCh);

  // Contrast Adaptive Sharpening (CAS)
  if (u_post.sharpenStrength > 0.001) {
    let n = textureSample(u_sceneTex, u_sampler, in.uv + vec2<f32>(0.0, -u_post.texelSize.y)).rgb;
    let s = textureSample(u_sceneTex, u_sampler, in.uv + vec2<f32>(0.0,  u_post.texelSize.y)).rgb;
    let e = textureSample(u_sceneTex, u_sampler, in.uv + vec2<f32>( u_post.texelSize.x, 0.0)).rgb;
    let w = textureSample(u_sceneTex, u_sampler, in.uv + vec2<f32>(-u_post.texelSize.x, 0.0)).rgb;
    let minC = min(color, min(min(n, s), min(e, w)));
    let maxC = max(color, max(max(n, s), max(e, w)));
    let amp = sqrt(clamp(min(minC, 2.0 - maxC) / max(maxC, vec3<f32>(0.0001)), vec3<f32>(0.0), vec3<f32>(1.0)));
    let weight = amp * (-1.0 / mix(8.0, 5.0, u_post.sharpenStrength));
    color = clamp((color + (n + s + e + w) * weight) / (1.0 + 4.0 * weight), vec3<f32>(0.0), vec3<f32>(10.0));
  }

  // 2D Dynamic Point Lighting + Raycast Shadow Mask
  let shadowOcclusion = textureSample(u_shadowTex, u_sampler, in.uv).r;
  let shadowFactor = 1.0 - shadowOcclusion * 0.72;
  var lighting = u_post.ambientLight;
  let aspect = u_post.texelSize.y / max(u_post.texelSize.x, 0.0001);
  let count = i32(u_post.lightCount + 0.5);
  for (var i: i32 = 0; i < 16; i = i + 1) {
    if (i >= count) { break; }
    let l = u_post.lights[i];
    var delta = vec2<f32>(in.uv.x - l.posRadiusIntensity.x, (1.0 - in.uv.y) - l.posRadiusIntensity.y);
    delta.x *= aspect;
    let dist = length(delta);
    let atten = clamp(1.0 - dist / max(l.posRadiusIntensity.z, 0.001), 0.0, 1.0);
    lighting += l.colorAngleCone.rgb * (atten * atten) * l.posRadiusIntensity.w * shadowFactor;
  }
  color *= lighting;

  // Fast 8-tap Neon Bloom
  if (u_post.bloomIntensity > 0.01) {
    let offsets = array<vec2<f32>, 8>(
      vec2<f32>(-1.0, -1.0), vec2<f32>(0.0, -1.0), vec2<f32>(1.0, -1.0),
      vec2<f32>(-1.0,  0.0),                       vec2<f32>(1.0,  0.0),
      vec2<f32>(-1.0,  1.0), vec2<f32>(0.0,  1.0), vec2<f32>(1.0,  1.0)
    );
    var bloom = vec3<f32>(0.0);
    for (var i: i32 = 0; i < 8; i = i + 1) {
      let s = textureSample(u_sceneTex, u_sampler, in.uv + offsets[i] * u_post.texelSize * 2.8).rgb;
      let lum = dot(s, vec3<f32>(0.2126, 0.7152, 0.0722));
      if (lum > 0.76) {
        bloom += (s - vec3<f32>(0.76)) * 0.4;
      }
    }
    color += bloom * (0.3 * u_post.bloomIntensity);
  }

  // Color Grading (Saturation & Contrast)
  let gray = dot(color, vec3<f32>(0.299, 0.587, 0.114));
  color = mix(vec3<f32>(gray), color, u_post.saturation);
  color = (color - vec3<f32>(0.5)) * u_post.contrast + vec3<f32>(0.5);

  // Vignette
  let vigUV = in.uv * (vec2<f32>(1.0) - in.uv.yx);
  let vig = pow(max(vigUV.x * vigUV.y * 15.0, 0.0001), 0.14);
  color *= mix(1.0 - u_post.vignetteStrength, 1.0, vig);

  return vec4<f32>(acesToneMap(max(color, vec3<f32>(0.0))), 1.0);
}
`,
};
