// Shared wind: one clock, a slowly breathing gust envelope and travelling gust fronts.
// Materials are patched so vertices sway in a coherent world-space breeze.
import type * as THREE from 'three'
import { injectFog } from '../env/heightFog'
import { noise2 } from './noise'

export const windTime = { value: 0 }
/** 0.35 (calm) … ~1.3 (gust); updated every frame by tickWind */
export const windGust = { value: 0.6 }
/** whoever walks through the ground cover: place, and how strongly it parts */
export const walker = { value: { x: 0, y: -99, z: 0, w: 0 } }
/** weather's multiplier on the gusts (1 = fair weather) */
export const windScale = { value: 1 }
const WIND_DIR = [0.82, 0.57] // blows toward +x / +z (off the front-right edge)

/** CPU mirror of the gust envelope so other systems (petal bursts) stay in sync. */
export function gustAt(t: number) {
  const slow = noise2(t * 0.07, 3.1) // long swells
  const fast = noise2(t * 0.35, 8.7) // short puffs
  return 0.35 + Math.pow(slow, 2.2) * 0.8 + fast * 0.25
}

export function tickWind(dt: number) {
  windTime.value += dt
  windGust.value = gustAt(windTime.value) * windScale.value
}

/**
 * Patch a built-in material so vertices sway.
 * @param amp     response of this plant type (grass sways a lot, bamboo little)
 * @param weight  GLSL float expression using `position` (object space) — how much each vertex bends
 * @param flutter extra high-frequency leaf flutter
 */
/** `far` > 0: instances further than that from the camera collapse to a point, so distant ground cover costs no pixels */
export function addWind<T extends THREE.Material>(mat: T, amp: number, weight = 'max(position.y, 0.0) * max(position.y, 0.0)', flutter = 0.35, far = 0): T {
  mat.onBeforeCompile = (s) => {
    injectFog(s)
    s.uniforms.uTime = windTime
    s.uniforms.uGust = windGust
    s.uniforms.uWalker = walker
    s.vertexShader =
      'uniform float uTime;\nuniform float uGust;\nuniform vec4 uWalker;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          mat4 wm = modelMatrix * instanceMatrix;
          vec3 wp = wm[3].xyz;
        #else
          mat4 wm = modelMatrix;
          vec3 wp = (wm * vec4(position, 1.0)).xyz;
        #endif
        vec2 wdir = vec2(${WIND_DIR[0]}, ${WIND_DIR[1]});
        // gust fronts roll across the island; idle sway never fully stops
        float front = sin(dot(wp.xz, wdir) * 0.32 - uTime * 1.7) * 0.5 + 0.5;
        float gust = uGust * (0.35 + 0.65 * front * front);
        float ph = uTime * 1.3 + wp.x * 0.31 + wp.z * 0.23;
        float sway = sin(ph) * 0.35 + sin(ph * 2.3 + wp.z) * 0.15;
        float flut = sin(uTime * 6.3 + wp.x * 3.1 + wp.z * 2.7 + dot(position, vec3(2.3, 4.0, 1.9))) * ${flutter.toFixed(3)} * uGust;
        vec3 wv = vec3(wdir.x, 0.0, wdir.y) * (gust + sway * 0.5) + vec3(-wdir.y, 0.0, wdir.x) * (sway * 0.4 + flut);
        transformed += inverse(mat3(wm)) * wv * (${amp.toFixed(4)} * (${weight}));${far ? `
        vec2 aside = wp.xz - uWalker.xz;
        float part = max(0.0, 1.0 - length(aside) / 0.8) * uWalker.w * step(abs(wp.y - uWalker.y), 0.8);
        transformed += inverse(mat3(wm)) * (vec3(aside.x, -0.12, aside.y) * part * 1.5 * clamp(position.y * 2.0, 0.0, 0.7));
        if (distance(wp, cameraPosition) > ${far.toFixed(1)}) transformed = vec3(0.0);` : ''}`,
      )
  }
  mat.customProgramCacheKey = () => `wind-${amp}-${weight}-${flutter}-${far}`
  return mat
}

if (import.meta.env.DEV) Object.assign(window, { wind: { windTime, windGust } })
