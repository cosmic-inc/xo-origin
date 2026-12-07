/**
 * ShaderLibrary.ts — GLSL ES 3.00 High-Graphics Shader Suite
 * Includes:
 * - Batched 2D Sprite Shader (Multi-Texture, Color Tint, Emissive Glow Mask)
 * - Post-Processing Shader: Contrast Adaptive Sharpening (CAS), Fast 9-Tap Bloom,
 *   2D Dynamic Point Lighting, Vignette, and ACES Filmic Tone Mapping.
 */

export const ShaderLibrary = {
  // --- PASS 1: BATCHED 2D SPRITE VERTEX SHADER ---
  SPRITE_VERT: `#version 300 es
    precision highp float;

    layout(location = 0) in vec2 a_position;
    layout(location = 1) in vec2 a_texCoord;
    layout(location = 2) in vec4 a_color;
    layout(location = 3) in float a_texIndex;
    layout(location = 4) in float a_glow;

    uniform mat4 u_projection;

    out vec2 v_texCoord;
    out vec4 v_color;
    out float v_texIndex;
    out float v_glow;

    void main() {
      gl_Position = u_projection * vec4(a_position, 0.0, 1.0);
      v_texCoord = a_texCoord;
      v_color = a_color;
      v_texIndex = a_texIndex;
      v_glow = a_glow;
    }
  `,

  // --- PASS 1: BATCHED 2D SPRITE FRAGMENT SHADER ---
  SPRITE_FRAG: `#version 300 es
    precision highp float;

    in vec2 v_texCoord;
    in vec4 v_color;
    in float v_texIndex;
    in float v_glow;

    uniform sampler2D u_textures[8];

    out vec4 outColor;

    vec4 sampleTexture(int idx, vec2 uv) {
      if (idx == 0) return texture(u_textures[0], uv);
      if (idx == 1) return texture(u_textures[1], uv);
      if (idx == 2) return texture(u_textures[2], uv);
      if (idx == 3) return texture(u_textures[3], uv);
      if (idx == 4) return texture(u_textures[4], uv);
      if (idx == 5) return texture(u_textures[5], uv);
      if (idx == 6) return texture(u_textures[6], uv);
      return texture(u_textures[7], uv);
    }

    void main() {
      int idx = int(v_texIndex + 0.5);
      vec4 texColor = (idx < 0) ? vec4(1.0) : sampleTexture(idx, v_texCoord);
      vec4 finalColor = texColor * v_color;

      if (finalColor.a < 0.01) discard;

      // Boost RGB for emissive/glowing sprites so Post-Process Bloom picks them up
      finalColor.rgb *= (1.0 + v_glow * 1.5);
      outColor = finalColor;
    }
  `,

  // --- PASS 2: FULLSCREEN POST-PROCESS VERTEX SHADER ---
  POST_VERT: `#version 300 es
    precision highp float;
    const vec2 POS[3] = vec2[3](
      vec2(-1.0, -1.0),
      vec2( 3.0, -1.0),
      vec2(-1.0,  3.0)
    );
    out vec2 v_uv;
    void main() {
      vec2 p = POS[gl_VertexID];
      v_uv = p * 0.5 + 0.5;
      gl_Position = vec4(p, 0.0, 1.0);
    }
  `,

  // --- PASS 2: HIGH-GRAPHICS POST-PROCESSING FRAGMENT SHADER ---
  POST_FRAG: `#version 300 es
    precision highp float;

    in vec2 v_uv;

    uniform sampler2D u_sceneTex;
    uniform vec2 u_texelSize;
    uniform float u_sharpenStrength;
    uniform int u_enableBloom;
    uniform int u_enableLights;
    uniform vec3 u_ambientLight;
    uniform int u_lightCount;
    uniform vec4 u_lightPosRadius[16];
    uniform vec3 u_lightColor[16];

    out vec4 fragColor;

    // 1. Contrast Adaptive Sharpening (CAS) — Razor-sharp art on TV & Mobile
    vec3 applyCAS(sampler2D tex, vec2 uv, vec2 texel, float strength) {
      vec3 c = texture(tex, uv).rgb;
      if (strength <= 0.001) return c;

      vec3 n = texture(tex, uv + vec2(0.0, -texel.y)).rgb;
      vec3 s = texture(tex, uv + vec2(0.0,  texel.y)).rgb;
      vec3 e = texture(tex, uv + vec2( texel.x, 0.0)).rgb;
      vec3 w = texture(tex, uv + vec2(-texel.x, 0.0)).rgb;

      vec3 minRGB = min(c, min(min(n, s), min(e, w)));
      vec3 maxRGB = max(c, max(max(n, s), max(e, w)));

      vec3 rcpMax = 1.0 / max(maxRGB, vec3(0.0001));
      vec3 amp = clamp(min(minRGB, 2.0 - maxRGB) * rcpMax, 0.0, 1.0);
      amp = sqrt(amp);

      float peak = -1.0 / mix(8.0, 5.0, strength);
      vec3 weight = amp * peak;
      vec3 rcpWeight = 1.0 / (1.0 + 4.0 * weight);

      return clamp((c + (n + s + e + w) * weight) * rcpWeight, 0.0, 10.0);
    }

    // 2. Fast Single-Pass 9-Tap Neon Bloom (TV-Friendly)
    vec3 computeFastBloom(sampler2D tex, vec2 uv, vec2 texel) {
      vec3 bloom = vec3(0.0);
      float spread = 2.6;
      vec2 offsets[8] = vec2[8](
        vec2(-1.0, -1.0), vec2(0.0, -1.0), vec2(1.0, -1.0),
        vec2(-1.0,  0.0),                  vec2(1.0,  0.0),
        vec2(-1.0,  1.0), vec2(0.0,  1.0), vec2(1.0,  1.0)
      );

      for (int i = 0; i < 8; i++) {
        vec3 s = texture(tex, uv + offsets[i] * texel * spread).rgb;
        float lum = dot(s, vec3(0.2126, 0.7152, 0.0722));
        if (lum > 0.78) {
          bloom += (s - vec3(0.78)) * 0.42;
        }
      }
      return bloom * 0.28;
    }

    // 3. ACES Filmic Tone Mapping
    vec3 acesToneMap(vec3 x) {
      const float a = 2.51;
      const float b = 0.03;
      const float c = 2.43;
      const float d = 0.59;
      const float e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
    }

    void main() {
      vec3 color = applyCAS(u_sceneTex, v_uv, u_texelSize, u_sharpenStrength);

      if (u_enableLights == 1) {
        vec3 lighting = u_ambientLight;
        float aspect = u_texelSize.y / max(u_texelSize.x, 0.0001);
        for (int i = 0; i < 16; i++) {
          if (i >= u_lightCount) break;
          vec2 delta = v_uv - u_lightPosRadius[i].xy;
          delta.x *= aspect;
          float dist = length(delta);
          float radius = max(u_lightPosRadius[i].z, 0.001);
          float atten = clamp(1.0 - (dist / radius), 0.0, 1.0);
          atten = atten * atten;
          lighting += u_lightColor[i] * atten * u_lightPosRadius[i].w;
        }
        color *= lighting;
      }

      if (u_enableBloom == 1) {
        color += computeFastBloom(u_sceneTex, v_uv, u_texelSize);
      }

      vec2 vigUV = v_uv * (1.0 - v_uv.yx);
      float vig = pow(max(vigUV.x * vigUV.y * 15.0, 0.0001), 0.12);
      color *= mix(0.84, 1.0, vig);

      color = acesToneMap(color);

      fragColor = vec4(color, 1.0);
    }
  `,
};
