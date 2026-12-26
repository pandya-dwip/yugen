// Koi 錦鯉: one mesh for every fish in the world. The swimming is a wave down the body in the vertex shader; the colours
// (kohaku, sanke, showa, ogon, black) are painted in the fragment shader, so no two fish are alike.
import * as THREE from 'three'
import { injectFog } from '../env/heightFog'
import { rng } from '../lib/noise'
import { Pool } from './habitat'

const TAU = Math.PI * 2
/** body along +z, one unit long; `mark`: 0 body, 1 fin, 2 eye */
function koiGeometry() {
  const pos: number[] = [], mark: number[] = [], idx: number[] = []
  const add = (x: number, y: number, z: number, m: number) => (pos.push(x, y, z), mark.push(m), mark.length - 1)
  // z, half width, height above and below the midline
  const R = [[0.5, 0.012, 0.01, 0.012], [0.475, 0.042, 0.03, 0.034], [0.42, 0.07, 0.056, 0.056], [0.32, 0.091, 0.082, 0.078], [0.2, 0.1, 0.097, 0.09], [0.06, 0.095, 0.098, 0.088], [-0.08, 0.077, 0.082, 0.072], [-0.21, 0.052, 0.058, 0.05], [-0.31, 0.03, 0.04, 0.036], [-0.37, 0.016, 0.036, 0.034]], S = 10
  R.forEach(([z, w, u, d], i) => {
    for (let j = 0; j < S; j++) { const a = (j / S) * TAU, h = Math.cos(a); add(Math.sin(a) * w, h * (h > 0 ? u : d), z, 0) }
    if (i) for (let j = 0; j < S; j++) { const a = (i - 1) * S + j, b = (i - 1) * S + ((j + 1) % S); idx.push(a, a + S, b, b, a + S, b + S) }
  })
  const nose = add(0, 0, 0.507, 0)
  for (let j = 0; j < S; j++) idx.push(nose, j, (j + 1) % S)
  const fin = (p: number[][]) => { const o = p.map(([x, y, z]) => add(x, y, z, 1)); for (let i = 1; i < o.length - 1; i++) idx.push(o[0], o[i], o[i + 1]) }
  // forked tail, long back fin, then the paired fins
  fin([[0, 0, -0.34], [0, 0.04, -0.39], [0, 0.115, -0.53], [0, 0.1, -0.56], [0, 0.02, -0.475], [0, -0.09, -0.55], [0, -0.1, -0.52], [0, -0.036, -0.39]])
  fin([[0, 0.07, 0.02], [0, 0.092, 0.14], [0, 0.152, 0.11], [0, 0.138, 0.02], [0, 0.112, -0.1], [0, 0.082, -0.16], [0, 0.07, -0.1]])
  for (const s of [1, -1]) {
    fin([[s * 0.075, -0.04, 0.29], [s * 0.15, -0.06, 0.285], [s * 0.21, -0.075, 0.22], [s * 0.19, -0.075, 0.165], [s * 0.125, -0.062, 0.18], [s * 0.08, -0.05, 0.24]])
    fin([[s * 0.05, -0.07, 0.02], [s * 0.11, -0.095, -0.01], [s * 0.115, -0.098, -0.06], [s * 0.05, -0.068, -0.04]])
    // barbels and eyes
    fin([[s * 0.032, -0.012, 0.478], [s * 0.05, -0.028, 0.5], [s * 0.036, -0.016, 0.468]])
    const e: number[] = [], c = add(s * 0.076, 0.018, 0.428, 2)
    for (let j = 0; j < 6; j++) { const a = (j / 6) * TAU; e.push(add(s * (0.066 + (Math.sin(a) > 0 ? -0.003 : 0.002)), 0.017 + Math.sin(a) * 0.012, 0.427 + Math.cos(a) * 0.012, 2)) }
    for (let j = 0; j < 6; j++) idx.push(...(s > 0 ? [c, e[(j + 1) % 6], e[j]] : [c, e[j], e[(j + 1) % 6]]))
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('mark', new THREE.Float32BufferAttribute(mark, 1))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

function koiMaterial() {
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, transparent: true, forceSinglePass: true }) // two passes would look the program up again every frame
  m.onBeforeCompile = (s) => {
    injectFog(s)
    Object.assign(s.uniforms, { uSnow: { value: 0 }, uWet: { value: 0 } }) // no snow settles under water
    s.vertexShader = `attribute float mark; attribute vec4 swim; attribute vec2 kind;
      varying float vMark, vUnder; varying vec3 vRest; varying vec2 vKind;\n` + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vMark = mark; vRest = position; vKind = kind;
        // swim: stroke phase, stroke size, bend of a turn, depth of the midline
        float back = 0.5 - position.z;
        transformed.x += sin(swim.x - back * 5.2) * swim.y * (0.12 + back * back) + swim.z * (position.z * position.z) * sign(-position.z) * 0.9;
        if (mark > 0.5 && mark < 1.5 && abs(position.x) > 0.1) transformed.y += sin(swim.x * 0.6 + position.z * 9.0) * 0.022;
        vUnder = swim.w - (mat3(instanceMatrix) * transformed).y;`)
    s.fragmentShader = `varying float vMark, vUnder; varying vec3 vRest; varying vec2 vKind;
      float kh(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
      float kn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(kh(i), kh(i+vec2(1,0)), f.x), mix(kh(i+vec2(0,1)), kh(i+vec2(1,1)), f.x), f.y); }\n` +
      s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        vec2 q = vec2(vRest.z * 5.0 + vKind.y * 37.0, vRest.x * 7.0 + vKind.y * 11.0);
        float a = kn(q) * 0.7 + kn(q * 2.3 + 5.0) * 0.3, b = kn(q * 1.7 + 19.0) * 0.75 + kn(q * 4.0 + 3.0) * 0.25;
        vec3 white = vec3(0.86, 0.82, 0.74), red = vec3(0.80, 0.115, 0.02), ink = vec3(0.022, 0.022, 0.03), gold = vec3(0.86, 0.40, 0.045), col;
        float hi = smoothstep(0.47, 0.51, a), sumi = smoothstep(0.62, 0.66, b);
        if (vKind.x < 0.5) col = mix(white, red, hi);
        else if (vKind.x < 1.5) col = mix(mix(white, red, hi), ink, sumi * step(vRest.z, 0.34));
        else if (vKind.x < 2.5) col = mix(ink, mix(red, white, smoothstep(0.55, 0.6, b)), smoothstep(0.42, 0.46, a));
        else if (vKind.x < 3.5) col = gold * (0.82 + 0.3 * a);
        else if (vKind.x < 4.5) col = mix(ink * 1.8, vec3(0.16, 0.13, 0.10), smoothstep(0.0, -0.06, vRest.y));
        else col = mix(red * vec3(1.0, 1.7, 1.2), white, smoothstep(0.02, -0.05, vRest.y));
        // the belly is pale, scales catch the light in a net
        if (vKind.x < 3.5) col = mix(col, white, smoothstep(-0.02, -0.07, vRest.y) * 0.8);
        vec2 sc = vec2(vRest.z * 30.0, (vRest.y + abs(vRest.x) * 0.6) * 34.0); sc.y += 0.5 * mod(floor(sc.x), 2.0);
        col *= 0.9 + 0.16 * smoothstep(0.55, 0.15, length(fract(sc) - 0.5)) * step(vRest.z, 0.3);
        if (vMark > 0.5) col = vMark > 1.5 ? vec3(0.01) : mix(col, white, vKind.x > 2.5 ? 0.1 : 0.55);
        // drawn over the water, so the water in front is taken off here: green depth, and less to see at a shallow angle
        float deep = max(vUnder, 0.0) / max(0.25, abs((vec4(normalize(vViewPosition), 0.0) * viewMatrix).y));
        diffuseColor.rgb = mix(col, vec3(0.05, 0.16, 0.14), 1.0 - exp(-deep * 2.2));
        diffuseColor.a = (vMark > 0.5 && vMark < 1.5 ? 0.62 : 0.97) * exp(-deep * 1.9);`)
  }
  m.customProgramCacheKey = () => 'koi'
  return m
}

interface Fish { x: number; z: number; y: number; yaw: number; v: number; phase: number; bend: number; tx: number; tz: number; left: number; size: number; swimY: number; fear: number }
export interface Shoal { pool: Pool; fish: Fish[]; kinds: number[]; x: number; z: number }
const SIGHT = 42

export class Koi {
  mesh: THREE.InstancedMesh
  shoals: Shoal[] = []
  private swim: THREE.InstancedBufferAttribute
  private kind: THREE.InstancedBufferAttribute
  private r = rng(4021)
  constructor(max: number) {
    const g = koiGeometry()
    this.swim = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage)
    this.kind = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2).setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('swim', this.swim)
    g.setAttribute('kind', this.kind)
    this.mesh = new THREE.InstancedMesh(g, koiMaterial(), max)
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 1 // after the water, which hides nothing but would paint over them
    this.mesh.count = 0
  }
  add(pool: Pool, n: number) {
    const { r } = this
    if (pool.spots.length < 12) return
    const s: Shoal = { pool, fish: [], kinds: [], x: pool.L.pond.x, z: pool.L.pond.z }
    for (let i = 0; i < n; i++) {
      const [x, z] = pool.spots[Math.floor(r() * pool.spots.length)]
      s.fish.push({ x, z, y: 0, yaw: r() * TAU, v: 0.1, phase: r() * TAU, bend: 0, tx: x, tz: z, left: r() * 3, size: 0.36 + r() * 0.2, swimY: 0.3 + r() * 0.5, fear: 0 })
      s.kinds.push([0, 0, 1, 2, 3, 4, 5, 0][(i + Math.floor(r() * 2)) % 8], r())
    }
    this.shoals.push(s)
  }
  /** px, pz: whoever is walking about (NaN for nobody); calm: 0-1, how sluggish the hour makes them */
  update(dt: number, cam: THREE.Vector3, px: number, pz: number, calm: number) {
    const { r } = this, M = this.mesh.instanceMatrix.array as Float32Array, W = this.swim.array as Float32Array, K = this.kind.array as Float32Array
    let k = 0
    for (const s of this.shoals) {
      if (Math.hypot(cam.x - s.x, cam.y - s.pool.y, cam.z - s.z) > SIGHT) continue
      for (let i = 0; i < s.fish.length; i++, k++) {
        const f = s.fish[i], away = Math.hypot(f.x - px, f.z - pz)
        if (away < 1.7 && f.fear < 0.4) {
          // startled: the far side of the pond, at once
          let best = -1
          for (let q = 0; q < 6; q++) {
            const [x, z] = s.pool.spots[Math.floor(r() * s.pool.spots.length)], d = Math.hypot(x - px, z - pz)
            if (d > best) (best = d), (f.tx = x), (f.tz = z)
          }
          f.fear = 1.6; f.left = 5
        }
        f.fear = Math.max(0, f.fear - dt)
        f.left -= dt
        const dx = f.tx - f.x, dz = f.tz - f.z, far = Math.hypot(dx, dz)
        if (f.left < 0 || (far < 0.25 && f.fear <= 0 && f.left < 3)) {
          // one in three follows another fish; now and then they simply hang in the water
          const o = s.fish[Math.floor(r() * s.fish.length)], t = r() < 0.35 && o !== f ? [o.tx + (r() - 0.5) * 0.5, o.tz + (r() - 0.5) * 0.5] : s.pool.spots[Math.floor(r() * s.pool.spots.length)]
          if (s.pool.at(t[0], t[1]) > 0.2) (f.tx = t[0]), (f.tz = t[1])
          f.left = 4 + r() * 7
          f.swimY = 0.2 + r() * 0.65
        }
        // water ahead too thin: turn for the middle
        const ahead = s.pool.at(f.x + Math.sin(f.yaw) * f.size * 0.75, f.z + Math.cos(f.yaw) * f.size * 0.75), shy = ahead < 0.15
        const want = Math.atan2((shy ? s.pool.L.pond.x : f.tx) - f.x, (shy ? s.pool.L.pond.z : f.tz) - f.z)
        const off = Math.atan2(Math.sin(want - f.yaw), Math.cos(want - f.yaw)), rate = f.fear > 0 ? 5 : shy ? 2.6 : 1.3
        const turn = THREE.MathUtils.clamp(off * 2, -rate, rate) * (far > 0.12 || shy ? 1 : 0)
        f.yaw += turn * dt
        const speed = f.fear > 0 ? 1.5 : shy ? 0.1 : (0.1 + Math.min(0.2, far * 0.16)) * (1 - calm * 0.55)
        f.v += (speed - f.v) * Math.min(1, dt * (f.fear > 0 ? 9 : 1.6))
        const nx = f.x + Math.sin(f.yaw) * f.v * dt, nz = f.z + Math.cos(f.yaw) * f.v * dt
        if (s.pool.at(nx, nz) > 0.12) (f.x = nx), (f.z = nz)
        else f.v *= 0.5
        f.phase = (f.phase + dt * (2.2 + f.v * 17 + Math.abs(turn) * 1.5)) % (TAU * 10)
        f.bend += (THREE.MathUtils.clamp(turn, -1.6, 1.6) * 0.34 - f.bend) * Math.min(1, dt * 5)
        const depth = s.pool.at(f.x, f.z), body = f.size * 0.11, y = -Math.min(depth - body, Math.max(body * 1.2, Math.min(0.26, depth * f.swimY)))
        f.y += (y - f.y) * Math.min(1, dt * 1.5)
        const c = Math.cos(f.yaw) * f.size, n = Math.sin(f.yaw) * f.size, o = k * 16
        M[o] = c; M[o + 2] = -n; M[o + 5] = f.size; M[o + 8] = n; M[o + 10] = c; M[o + 15] = 1
        M[o + 12] = f.x; M[o + 13] = s.pool.y + f.y; M[o + 14] = f.z
        W[k * 4] = f.phase; W[k * 4 + 1] = 0.05 + Math.min(0.09, f.v * 0.1); W[k * 4 + 2] = f.bend; W[k * 4 + 3] = -f.y
        K[k * 2] = s.kinds[i * 2]; K[k * 2 + 1] = s.kinds[i * 2 + 1]
      }
    }
    this.mesh.count = k
    this.mesh.visible = k > 0
    if (k) for (const a of [this.mesh.instanceMatrix, this.swim, this.kind]) a.clearUpdateRanges(), a.addUpdateRange(0, k * a.itemSize), (a.needsUpdate = true)
  }
  dispose() {
    this.mesh.geometry.dispose()
    ;(this.mesh.material as THREE.Material).dispose()
    this.mesh.dispose()
  }
}
