// Fur for the smaller animals: vertex colours with a grain, or a cat's coat painted on the resting shape (where `mark` is 1).
import * as THREE from 'three'
import { injectFog } from '../env/heightFog'
import type { Ring, V3 } from './beast'

export const C = (h: string) => new THREE.Color(h)
export type Tone = Ring['c']
type Bones = Ring['b']
/** shorthand for a loft: rows of [y, z, half width, up, down, colours, bones, x, mark] */
export type Row = [number, number, number, number, number, Tone, Bones, number?, number?]
export const rings = (rows: Row[]): Ring[] => rows.map(([y, z, w, u, d, c, b, x = 0, m = 0]) => ({ p: [x, y, z] as V3, r: [w, u, d] as V3, c, b, m }))
export const same = (c: THREE.Color): Tone => [c, c, c]

export const COATS = ['plain', 'tabby', 'calico', 'black', 'white', 'ginger'] as const
/** `s`: how fine the grain is, in hairs per metre */
export function furMaterial(coat: (typeof COATS)[number] = 'plain', s = 90, tint = '#ffffff') {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, color: tint }), kind = { value: COATS.indexOf(coat) }, grain = { value: s }
  m.onBeforeCompile = (s) => {
    injectFog(s)
    s.uniforms.uCoat = kind
    s.uniforms.uGrain = grain
    s.vertexShader = 'attribute float mark;\nvarying float vMark;\nvarying vec3 vRest, vRestN;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvMark = mark; vRest = position; vRestN = normal;')
    s.fragmentShader = `uniform int uCoat; uniform float uGrain;\nvarying float vMark;\nvarying vec3 vRest, vRestN;
      float bh(vec3 p){ return fract(sin(dot(p, vec3(41.3, 289.1, 113.7))) * 43758.5453); }
      float bn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(mix(bh(i), bh(i+vec3(1,0,0)), f.x), mix(bh(i+vec3(0,1,0)), bh(i+vec3(1,1,0)), f.x), f.y), mix(mix(bh(i+vec3(0,0,1)), bh(i+vec3(1,0,1)), f.x), mix(bh(i+vec3(0,1,1)), bh(i+vec3(1,1,1)), f.x), f.y), f.z); }\n` +
      s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        if (uCoat > 0 && vMark > 0.5) {
          vec3 q = vRest, col; float pale = smoothstep(-0.35, -0.8, vRestN.y) * step(0.12, q.y);
          float wob = bn(q * 26.0) * 0.9 + bn(q * 60.0) * 0.4;
          if (uCoat == 1 || uCoat == 5) {
            // bands round body, legs and tail, a dark line down the back, an M on the brow
            bool leg = q.y < 0.17 && q.z > -0.2 && q.z < 0.14, head = q.z > 0.14 && q.y > 0.25;
            float w = leg ? q.y * 190.0 : head ? abs(q.x) * 330.0 : q.z * 165.0 + q.y * 22.0;
            float line = smoothstep(0.15, 0.75, sin(w + wob * 3.4)) * (head ? smoothstep(0.313, 0.33, q.y) : 1.0);
            line = max(line * 0.85, (head ? 0.0 : 1.0) * smoothstep(0.9, 0.99, vRestN.y) * smoothstep(0.016, 0.006, abs(q.x)));
            col = uCoat == 1 ? mix(vec3(0.30, 0.225, 0.155), vec3(0.055, 0.043, 0.036), line) : mix(vec3(0.72, 0.36, 0.12), vec3(0.46, 0.165, 0.04), line);
            col = mix(col, uCoat == 1 ? vec3(0.55, 0.47, 0.37) : vec3(0.86, 0.72, 0.52), max(pale, head ? smoothstep(0.295, 0.285, q.y) : 0.0) * 0.85);
          } else if (uCoat == 2) {
            float a = bn(q * 13.0 + 7.3), b = bn(q * 11.0 + 31.7);
            col = vec3(0.84, 0.80, 0.73);
            col = mix(col, vec3(0.70, 0.30, 0.07), smoothstep(0.53, 0.57, a) * step(0.13, q.y));
            col = mix(col, vec3(0.03, 0.027, 0.026), smoothstep(0.55, 0.59, b) * step(0.13, q.y));
            col = mix(col, vec3(0.84, 0.80, 0.73), pale);
          } else if (uCoat == 3) col = mix(vec3(0.020, 0.018, 0.019), vec3(0.05, 0.036, 0.028), wob * 0.35);
          else col = vec3(0.84, 0.81, 0.75);
          diffuseColor.rgb = mix(diffuseColor.rgb, col, smoothstep(0.5, 0.9, vMark));
        }
        vec3 fq = vec3(vRest.x, vRest.y * 0.9, vRest.z * 0.45) * uGrain;
        diffuseColor.rgb *= 0.78 + 0.27 * bn(fq) + 0.17 * bn(vRest * uGrain * 0.22);
        // light catches the outer hairs, so the outline is soft instead of clay-hard
        float rim = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition)));
        diffuseColor.rgb *= 1.0 + 0.55 * rim * rim;`)
  }
  m.customProgramCacheKey = () => 'fur'
  return m
}
