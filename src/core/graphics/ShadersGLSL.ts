/**
 * /core/graphics/ShadersGLSL.ts — High-Speed Instanced GLSL ES 3.00 Shaders (WebGL 2 Fallback)
 * Mirrors the exact feature set of ShadersWGSL:
 * - Instanced Sprite / Quad Batching (16,384+ quads per draw call)
 * - SDF Circle, Rounded Box & Beam/Pill rendering
 * - Normal / Height Relief shading
 * - 2D Dynamic Point/Spot Lights + Raycast Shadow Occlusion
 * - Bloom, Chromatic Aberration, CAS Sharpening, Color Grading, Vignette & ACES
 */

export const ShadersGLSL = {
  INSTANCED_VERT: `#version 300 es
    precision highp float;

    layout(location = 0) in vec2 a_corner;      // (0,0)..(1,1)
    layout(location = 1) in vec4 a_rect;        // x, y, w, h
    layout(location = 2) in vec4 a_uvRect;      // u0, v0, u1, v1
    layout(location = 3) in vec4 a_color;       // r, g, b, a
    layout(location = 4) in vec4 a_params;      // rotation, shapeType, glow, cornerRadius
    layout(location = 5) in vec2 a_extra;       // normalRelief, screenSpace

    uniform mat4 u_projection;
    uniform vec2 u_viewport;

    out vec2 v_uv;
    out vec2 v_localUV;
    out vec4 v_color;
    out vec4 v_params;
    out vec2 v_extra;
    out vec2 v_size;

    void main() {
      vec2 center = a_rect.xy + a_rect.zw * 0.5;
      vec2 local = (a_corner - vec2(0.5)) * a_rect.zw;
      float rot = a_params.x;
      float cs = cos(rot);
      float sn = sin(rot);
      vec2 rotated = vec2(local.x * cs - local.y * sn, local.x * sn + local.y * cs) + center;

      if (a_extra.y > 0.5) {
        vec2 ndc = vec2(
          (rotated.x / max(u_viewport.x, 1.0)) * 2.0 - 1.0,
          1.0 - (rotated.y / max(u_viewport.y, 1.0)) * 2.0
        );
        gl_Position = vec4(ndc, 0.0, 1.0);
      } else {
        gl_Position = u_projection * vec4(rotated, 0.0, 1.0);
      }

      v_uv = mix(a_uvRect.xy, a_uvRect.zw, a_corner);
      v_localUV = a_corner;
      v_color = a_color;
      v_params = a_params;
      v_extra = a_extra;
      v_size = a_rect.zw;
    }
  `,

  INSTANCED_FRAG: `#version 300 es
    precision highp float;

    in vec2 v_uv;
    in vec2 v_localUV;
    in vec4 v_color;
    in vec4 v_params;
    in vec2 v_extra;
    in vec2 v_size;

    uniform sampler2D u_atlasTex;

    out vec4 outColor;

    void main() {
      int shapeType = int(v_params.y + 0.5);
      float alphaMask = 1.0;
      float reliefFactor = 1.0;

      if (shapeType == 1) {
        vec2 p = v_localUV * 2.0 - 1.0;
        float d = length(p) - 0.96;
        float aa = max(fwidth(d), 0.02);
        alphaMask = 1.0 - smoothstep(-aa, aa, d);
        reliefFactor = 1.0 - v_extra.x * 0.32 * length(p);
      } else if (shapeType == 2 || shapeType == 3) {
        vec2 halfSize = max(v_size * 0.5, vec2(1.0));
        vec2 p = (v_localUV - 0.5) * v_size;
        float r = (shapeType == 3) ? min(halfSize.x, halfSize.y) : min(v_params.w, min(halfSize.x, halfSize.y));
        vec2 q = abs(p) - (halfSize - vec2(r));
        float d = length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - r;
        float aa = max(fwidth(d), 0.75);
        alphaMask = 1.0 - smoothstep(-aa, aa, d);
        reliefFactor = 1.0 - v_extra.x * 0.25 * clamp(p.y / max(halfSize.y, 1.0), 0.0, 1.0);
      }

      vec4 texSample = (shapeType > 0) ? vec4(1.0) : texture(u_atlasTex, v_uv);
      vec4 col = texSample * v_color;
      col.a *= alphaMask;
      if (col.a < 0.01) discard;

      col.rgb *= reliefFactor * (1.0 + v_params.z * 1.45);
      outColor = col;
    }
  `,

  SHADOW_VERT: `#version 300 es
    precision highp float;
    layout(location = 0) in vec2 a_pos;
    uniform mat4 u_projection;
    void main() {
      gl_Position = u_projection * vec4(a_pos, 0.0, 1.0);
    }
  `,

  SHADOW_FRAG: `#version 300 es
    precision highp float;
    out vec4 outShadow;
    void main() {
      outShadow = vec4(1.0, 0.0, 0.0, 1.0);
    }
  `,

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

  POST_FRAG: `#version 300 es
    precision highp float;

    in vec2 v_uv;

    uniform sampler2D u_sceneTex;
    uniform sampler2D u_shadowTex;
    uniform vec2 u_texelSize;
    uniform float u_bloomIntensity;
    uniform float u_vignetteStrength;
    uniform float u_chromaticAberration;
    uniform float u_saturation;
    uniform float u_contrast;
    uniform float u_sharpenStrength;
    uniform vec3 u_ambientLight;
    uniform int u_lightCount;
    uniform vec4 u_lightPosRadInt[16];
    uniform vec4 u_lightColDirCone[16]; // rgb, w = coneHalfAngle (PI = omni)
    uniform float u_lightDir[16];

    out vec4 fragColor;

    vec3 acesToneMap(vec3 x) {
      const float a = 2.51;
      const float b = 0.03;
      const float c = 2.43;
      const float d = 0.59;
      const float e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
    }

    void main() {
      vec2 ca = (v_uv - vec2(0.5)) * u_chromaticAberration * 0.012;
      float rCh = texture(u_sceneTex, v_uv + ca).r;
      float gCh = texture(u_sceneTex, v_uv).g;
      float bCh = texture(u_sceneTex, v_uv - ca).b;
      vec3 color = vec3(rCh, gCh, bCh);

      if (u_sharpenStrength > 0.001) {
        vec3 n = texture(u_sceneTex, v_uv + vec2(0.0, -u_texelSize.y)).rgb;
        vec3 s = texture(u_sceneTex, v_uv + vec2(0.0,  u_texelSize.y)).rgb;
        vec3 e = texture(u_sceneTex, v_uv + vec2( u_texelSize.x, 0.0)).rgb;
        vec3 w = texture(u_sceneTex, v_uv + vec2(-u_texelSize.x, 0.0)).rgb;
        vec3 minC = min(color, min(min(n, s), min(e, w)));
        vec3 maxC = max(color, max(max(n, s), max(e, w)));
        vec3 amp = sqrt(clamp(min(minC, 2.0 - maxC) / max(maxC, vec3(0.0001)), 0.0, 1.0));
        vec3 weight = amp * (-1.0 / mix(8.0, 5.0, u_sharpenStrength));
        color = clamp((color + (n + s + e + w) * weight) / (1.0 + 4.0 * weight), 0.0, 10.0);
      }

      float shadowMask = texture(u_shadowTex, v_uv).r;
      float shadowFactor = 1.0 - shadowMask * 0.72;

      vec3 lighting = u_ambientLight;
      float aspect = u_texelSize.y / max(u_texelSize.x, 0.0001);
      for (int i = 0; i < 16; i++) {
        if (i >= u_lightCount) break;
        vec2 delta = v_uv - u_lightPosRadInt[i].xy;
        delta.x *= aspect;
        float dist = length(delta);
        float radius = max(u_lightPosRadInt[i].z, 0.001);
        float atten = clamp(1.0 - dist / radius, 0.0, 1.0);
        atten = atten * atten;

        // Spot cone attenuation if cone < 3.1
        float cone = u_lightColDirCone[i].w;
        float spot = 1.0;
        if (cone < 3.05 && dist > 0.0001) {
          vec2 dir = vec2(cos(u_lightDir[i]), -sin(u_lightDir[i]));
          float cosTheta = dot(normalize(delta), dir);
          spot = smoothstep(cos(cone), cos(cone * 0.65), cosTheta);
        }

        lighting += u_lightColDirCone[i].rgb * atten * spot * u_lightPosRadInt[i].w * shadowFactor;
      }
      color *= lighting;

      if (u_bloomIntensity > 0.01) {
        vec2 offsets[8] = vec2[8](
          vec2(-1.0, -1.0), vec2(0.0, -1.0), vec2(1.0, -1.0),
          vec2(-1.0,  0.0),                  vec2(1.0,  0.0),
          vec2(-1.0,  1.0), vec2(0.0,  1.0), vec2(1.0,  1.0)
        );
        vec3 bloom = vec3(0.0);
        for (int i = 0; i < 8; i++) {
          vec3 s = texture(u_sceneTex, v_uv + offsets[i] * u_texelSize * 2.8).rgb;
          float lum = dot(s, vec3(0.2126, 0.7152, 0.0722));
          if (lum > 0.76) bloom += (s - vec3(0.76)) * 0.4;
        }
        color += bloom * (0.3 * u_bloomIntensity);
      }

      float gray = dot(color, vec3(0.299, 0.587, 0.114));
      color = mix(vec3(gray), color, u_saturation);
      color = (color - 0.5) * u_contrast + 0.5;

      vec2 vigUV = v_uv * (1.0 - v_uv.yx);
      float vig = pow(max(vigUV.x * vigUV.y * 15.0, 0.0001), 0.14);
      color *= mix(1.0 - u_vignetteStrength, 1.0, vig);

      fragColor = vec4(acesToneMap(max(color, vec3(0.0))), 1.0);
    }
  `,
};
