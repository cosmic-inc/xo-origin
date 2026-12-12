/**
 * /core/graphics/Lighting2D.ts — 2D Raycast Shadow & Visibility Computation
 * Computes real-time 2D shadow occlusion triangles/segments against wall occluders
 * so dynamic point & spot lights cast crisp real-time 2D shadows.
 */

import type { ShadowOccluderRect } from './GraphicsDevice';

export interface RayShadowVertex {
  x: number;
  y: number;
}

export class Lighting2D {
  /**
   * Computes a lightweight 2D raycast visibility polygon (or shadow quad vertices)
   * around a light origin against nearby AABB occluders.
   */
  public static castShadowPolygons(
    lightX: number,
    lightY: number,
    radius: number,
    occluders: ShadowOccluderRect[]
  ): Array<[number, number, number, number, number, number]> {
    const shadowQuads: Array<[number, number, number, number, number, number]> = [];
    const shadowReach = radius * 1.4;

    for (let i = 0; i < occluders.length; i++) {
      const box = occluders[i]!;
      const cx = box.x + box.w * 0.5;
      const cy = box.y + box.h * 0.5;
      const dist = Math.hypot(cx - lightX, cy - lightY);
      if (dist > radius + Math.max(box.w, box.h)) continue;

      const corners: Array<[number, number]> = [
        [box.x, box.y],
        [box.x + box.w, box.y],
        [box.x + box.w, box.y + box.h],
        [box.x, box.y + box.h],
      ];

      // Find the two silhouette corners with widest angular span from light
      let minAngle = Infinity;
      let maxAngle = -Infinity;
      let pA: [number, number] = corners[0]!;
      let pB: [number, number] = corners[2]!;
      const baseAngle = Math.atan2(cy - lightY, cx - lightX);

      for (const c of corners) {
        let diff = Math.atan2(c[1] - lightY, c[0] - lightX) - baseAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (diff < minAngle) {
          minAngle = diff;
          pA = c;
        }
        if (diff > maxAngle) {
          maxAngle = diff;
          pB = c;
        }
      }

      const dA = Math.hypot(pA[0] - lightX, pA[1] - lightY) || 1;
      const dB = Math.hypot(pB[0] - lightX, pB[1] - lightY) || 1;
      const extAx = pA[0] + ((pA[0] - lightX) / dA) * shadowReach;
      const extAy = pA[1] + ((pA[1] - lightY) / dA) * shadowReach;
      const extBx = pB[0] + ((pB[0] - lightX) / dB) * shadowReach;
      const extBy = pB[1] + ((pB[1] - lightY) / dB) * shadowReach;

      // Two triangles forming the shadow frustum behind the occluder
      shadowQuads.push(
        [pA[0], pA[1], extAx, extAy, extBx, extBy],
        [pA[0], pA[1], extBx, extBy, pB[0], pB[1]]
      );
    }

    return shadowQuads;
  }
}
