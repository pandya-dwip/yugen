// Firelight on Dragon Hail without a single real light: every flame and lantern of the island is baked once into a small
// map seen from above (how much light reaches a spot, and where it comes from); the dark stone, iron, ground and the
// dragon's hide read it with one texture lookup, and one uniform dims it by day and lets it flicker by night.
import * as THREE from 'three'
import { dragonHail } from './world'

const N = 160, SIZE = 116
const data = new Uint16Array(N * N * 4)
const map = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.HalfFloatType)
map.minFilter = map.magFilter = THREE.LinearFilter
export const fireU = {
  uFireMap: { value: map },
  uFireBox: { value: new THREE.Vector3(dragonHail.cx - SIZE / 2, dragonHail.cz - SIZE / 2, 1 / SIZE) },
  uFireOn: { value: 0 },
}

/** lights: x, y, z, size in world metres, as the kit lists its glows */
export function bakeFireLight(lights: ArrayLike<number>) {
  const sum = new Float32Array(N * N * 4), cell = SIZE / N, x0 = dragonHail.cx - SIZE / 2, z0 = dragonHail.cz - SIZE / 2
  for (let i = 0; i < lights.length; i += 4) {
    const x = lights[i] - x0, y = lights[i + 1], z = lights[i + 2] - z0, s = Math.min(2.6, lights[i + 3]), R = 3 + s * 4
    for (let b = Math.max(0, Math.floor((z - R) / cell)); b <= Math.min(N - 1, (z + R) / cell); b++) for (let a = Math.max(0, Math.floor((x - R) / cell)); a <= Math.min(N - 1, (x + R) / cell); a++) {
      const px = (a + 0.5) * cell, pz = (b + 0.5) * cell, d = Math.hypot(px - x, pz - z)
      if (d >= R) continue
      const w = (s * (1 - d / R) ** 2) / (1 + d * d * 0.09), o = (b * N + a) * 4
      sum[o] += w
      sum[o + 1] += w * (x - px)
      sum[o + 2] += w * (y - dragonHail.topY)
      sum[o + 3] += w * (z - pz)
    }
  }
  // premultiplied by the weight, so blending between texels stays right
  for (let i = 0; i < sum.length; i++) data[i] = THREE.DataUtils.toHalfFloat(sum[i])
  map.needsUpdate = true
}

const PARS = /* glsl */ `
uniform sampler2D uFireMap; uniform vec3 uFireBox; uniform float uFireOn;
`
const LIT = /* glsl */ `
if (uFireOn > 0.01) {
  vec3 fwP = cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz;
  vec2 fwUv = (fwP.xz - uFireBox.xy) * uFireBox.z;
  if (fwUv.x > 0.0 && fwUv.y > 0.0 && fwUv.x < 1.0 && fwUv.y < 1.0) {
    vec4 fw = texture2D(uFireMap, fwUv);
    if (fw.r > 0.004) {
      vec3 to = fw.gba / fw.r - vec3(0.0, fwP.y - (${dragonHail.topY.toFixed(1)}), 0.0);
      float dy = to.y; to.y += 0.25;
      float face = dot(normalize((vec4(normal, 0.0) * viewMatrix).xyz), normalize(to));
      outgoingLight += diffuseColor.rgb * vec3(3.4, 1.55, 0.5) * uFireOn * min(fw.r, 1.8) * smoothstep(-0.35, 0.9, face) / (1.0 + dy * dy * 0.09);
    }
  }
}
#include <opaque_fragment>`

/** let a material catch the island's firelight, on top of whatever patch it already has */
export function fireLit<T extends THREE.Material>(mat: T): T {
  const before = mat.onBeforeCompile, key = mat.customProgramCacheKey
  const own = Object.prototype.hasOwnProperty.call(mat, 'customProgramCacheKey') ? key.call(mat) : 'plain'
  mat.onBeforeCompile = function (s, r) {
    before.call(this, s, r)
    Object.assign(s.uniforms, fireU)
    s.fragmentShader = PARS + s.fragmentShader.replace('#include <opaque_fragment>', LIT)
  }
  mat.customProgramCacheKey = () => own + '-fire'
  return mat
}
