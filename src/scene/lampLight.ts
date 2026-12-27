// Lamplight on every island without real lights: each lantern is baked once into a map of the world seen from above (how
// much light reaches a spot and where it comes from), and every lit material reads it (env/heightFog.ts). Two sheets lie
// side by side in one texture, because islands overlap in plan: a lamp high over another goes to the second sheet.
// Dragon Hail has its own firelight (fireLight.ts) and is left out here.
import * as THREE from 'three'
import { lampUniforms } from '../env/heightFog'
import { WORLD_BOUNDS } from './world'

const CELL = 0.6, X0 = WORLD_BOUNDS.min[0], Z0 = WORLD_BOUNDS.min[2]
const W = Math.ceil((WORLD_BOUNDS.max[0] - X0) / CELL), H = Math.ceil((WORLD_BOUNDS.max[2] - Z0) / CELL)

/** lights: x, y, z, size in world metres, as the kit lists its glows */
export function bakeLampLight(lights: ArrayLike<number>) {
  const sum = new Float32Array(W * H * 2 * 4), low: number[] = []
  const order = Array.from({ length: lights.length / 4 }, (_, i) => i * 4).sort((a, b) => lights[a + 1] - lights[b + 1])
  for (const i of order) {
    const x = lights[i], y = lights[i + 1], z = lights[i + 2], s = Math.min(1.5, lights[i + 3]), R = 3.4 + s * 3.4
    const sheet = low.some((j) => y - lights[j + 1] > 4.5 && Math.hypot(x - lights[j], z - lights[j + 2]) < 13) ? 1 : 0
    if (!sheet) low.push(i)
    const u = (x - X0) / CELL, v = (z - Z0) / CELL, r = R / CELL
    for (let b = Math.max(0, Math.floor(v - r)); b <= Math.min(H - 1, v + r); b++) for (let a = Math.max(0, Math.floor(u - r)); a <= Math.min(W - 1, u + r); a++) {
      const dx = (u - a - 0.5) * CELL, dz = (v - b - 0.5) * CELL, d = Math.hypot(dx, dz)
      if (d >= R) continue
      const w = (s * (1 - d / R) ** 2) / (1 + d * d * 0.07), o = ((b + sheet * H) * W + a) * 4
      // premultiplied by the weight, so blending between texels stays right
      sum[o] += w
      sum[o + 1] += w * dx
      sum[o + 2] += w * y
      sum[o + 3] += w * dz
    }
  }
  const half = new Uint16Array(sum.length)
  for (let i = 0; i < sum.length; i++) if (sum[i]) half[i] = THREE.DataUtils.toHalfFloat(sum[i])
  const map = new THREE.DataTexture(half, W, H * 2, THREE.RGBAFormat, THREE.HalfFloatType)
  map.minFilter = map.magFilter = THREE.LinearFilter
  map.needsUpdate = true
  lampUniforms.uLampMap.value.dispose()
  lampUniforms.uLampMap.value = map
  lampUniforms.uLampBox.value.set(X0, Z0, 1 / (W * CELL), 1 / (H * CELL))
}
