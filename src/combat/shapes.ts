// The shapes force takes: pressed air, spirals, thrown spikes, split ground, stone chips and dust. Each is one small
// instanced mesh with soft edges and its own fade, reused for every blow and hidden when nothing shows.
import * as THREE from 'three'

const m = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), v = new THREE.Vector3(), c = new THREE.Color(), Z = new THREE.Vector3(0, 0, 1)
const R = Math.random

function geometry(at: number[], alpha: number[], idx: number[]) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(alpha.flatMap((a) => [1, 1, 1, a]), 4))
  g.setIndex(idx)
  return g
}
/** a band from angle a0 to a1 about +x, bright toward its leading edge and melting away behind and at both ends */
function band(a0: number, a1: number, n: number, at: (u: number) => [number, number, number]) {
  const pos: number[] = [], al: number[] = [], idx: number[] = []
  for (let i = 0; i <= n; i++) {
    const u = i / n, a = a0 + (a1 - a0) * u, [r, thick, up] = at(u), end = Math.sin(Math.PI * u) ** 0.7
    ;[[1 - thick, 0], [1 - thick * 0.3, 0.5], [0.985, 1], [1.03, 0]].forEach(([k, o]) => (pos.push(Math.cos(a) * r * k, Math.sin(a) * r * k, up), al.push(o * end)))
    if (i) for (let j = 0; j < 3; j++) {
      const o = i * 4 + j
      idx.push(o - 4, o - 3, o, o - 3, o + 1, o)
    }
  }
  return geometry(pos, al, idx)
}
/** ragged spikes thrown within ±wide of +x */
function spikes(n: number, wide: number) {
  const pos: number[] = [], al: number[] = [], idx: number[] = []
  for (let i = 0; i < n; i++) {
    const a = (i / (n - 1) - 0.5) * 2 * wide + ((i * 7) % 5) * 0.05, far = 0.5 + ((i * 37) % 11) / 20, e = 0.035 + ((i * 13) % 4) * 0.012
    pos.push(Math.cos(a - e * 2) * 0.12, Math.sin(a - e * 2) * 0.12, 0, Math.cos(a + e * 2) * 0.12, Math.sin(a + e * 2) * 0.12, 0, Math.cos(a) * far * 0.45 - Math.sin(a) * e, Math.sin(a) * far * 0.45 + Math.cos(a) * e, 0, Math.cos(a) * far, Math.sin(a) * far, 0)
    al.push(0.1, 0.1, 0.95, 0)
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2)
  }
  return geometry(pos, al, idx)
}
/** a split running out along +x, with side branches */
function rift() {
  const pos: number[] = [], al: number[] = [], idx: number[] = []
  const run = (x: number, y: number, a: number, len: number, wide: number, n: number) => {
    const off: [number, number, number][] = []
    for (let i = 0; i <= n; i++) {
      const u = i / n, b = a + (i % 2 ? 0.34 : -0.3) * (i ? 1 : 0), e = wide * (1 - u) ** 0.8 * (i % 3 === 1 ? 1.35 : 0.9), o = pos.length / 3
      if (i) (x += Math.cos(b) * (len / n)), (y += Math.sin(b) * (len / n))
      pos.push(x - Math.sin(a) * e, y + Math.cos(a) * e, 0, x + Math.sin(a) * e, y - Math.cos(a) * e, 0)
      al.push(1 - u * 0.5, 1 - u * 0.5)
      if (i) idx.push(o - 2, o - 1, o, o - 1, o + 1, o)
      if (n > 5 && (i === 2 || i === 4 || i === 6)) off.push([x, y, a + (i === 4 ? -0.85 : 0.75)])
    }
    for (const [bx, by, b] of off) run(bx, by, b, len * 0.26, wide * 0.55, 3)
  }
  run(0, 0, 0, 1, 0.034, 9)
  return geometry(pos, al, idx)
}
function puff() {
  const k = document.createElement('canvas')
  k.width = k.height = 64
  const g = k.getContext('2d')!
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, r = i ? 13 : 0, x = 32 + Math.cos(a) * r, y = 32 + Math.sin(a) * r, f = g.createRadialGradient(x, y, 0, x, y, 18)
    f.addColorStop(0, 'rgba(255,255,255,0.32)')
    f.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = f
    g.fillRect(0, 0, 64, 64)
  }
  return new THREE.CanvasTexture(k)
}

/** One kind of shape. Eighteen numbers each: place, turn, velocity, life, seconds, size from → to, width, gravity, spin, floor. */
class Kind {
  mesh: THREE.InstancedMesh
  private d: Float32Array
  private a: Float32Array
  private fade: THREE.InstancedBufferAttribute
  private at = 0
  private n: number
  private face: boolean
  constructor(g: THREE.BufferGeometry, mat: THREE.MeshBasicMaterialParameters, n: number, face = false) {
    const mt = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexColors: !!g.attributes.color, ...mat })
    mt.onBeforeCompile = (o) => {
      o.vertexShader = 'attribute float fade;\nvarying float vFade;\n' + o.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = fade;')
      o.fragmentShader = 'varying float vFade;\n' + o.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vFade;')
    }
    this.n = n
    this.face = face
    this.d = new Float32Array(n * 18)
    this.a = new Float32Array(n)
    this.fade = new THREE.InstancedBufferAttribute(new Float32Array(n), 1)
    g.setAttribute('fade', this.fade)
    this.mesh = new THREE.InstancedMesh(g, mt, n)
    this.mesh.frustumCulled = false
    this.mesh.setColorAt(0, c.set('#fff'))
    for (let i = 0; i < n; i++) this.mesh.setMatrixAt(i, m.makeScale(0, 0, 0))
    this.mesh.visible = false
    this.mesh.renderOrder = 4
  }
  add(x: number, y: number, z: number, turn: THREE.Quaternion, col: string, alpha: number, sec: number, from: number, to: number, wide = 1, vx = 0, vy = 0, vz = 0, g = 0, spin = 0, floor = -1e9) {
    const i = (this.at = (this.at + 1) % this.n), o = i * 18, d = this.d
    d[o] = x; d[o + 1] = y; d[o + 2] = z
    turn.toArray(d, o + 3)
    d[o + 7] = vx; d[o + 8] = vy; d[o + 9] = vz; d[o + 10] = 1; d[o + 11] = sec; d[o + 12] = from; d[o + 13] = to; d[o + 14] = wide; d[o + 15] = g; d[o + 16] = spin; d[o + 17] = floor
    this.a[i] = alpha
    this.mesh.setColorAt(i, c.set(col))
    this.mesh.instanceColor!.needsUpdate = true
    this.mesh.visible = true
  }
  update(dt: number, camera: THREE.Camera) {
    if (!this.mesh.visible) return
    const d = this.d
    let any = false
    for (let i = 0; i < this.n; i++) {
      const o = i * 18
      if (d[o + 10] <= 0) continue
      const k = (d[o + 10] -= dt / d[o + 11])
      if (k <= 0) {
        this.mesh.setMatrixAt(i, m.makeScale(0, 0, 0))
        continue
      }
      any = true
      d[o + 8] -= d[o + 15] * dt
      const slow = Math.exp((d[o + 15] ? -0.4 : -3.2) * dt)
      for (let e = 0; e < 3; e++) (d[o + 7 + e] *= slow), (d[o + e] += d[o + 7 + e] * dt)
      if (d[o + 1] < d[o + 17]) { // chips bounce once or twice and lie still
        d[o + 1] = d[o + 17]
        d[o + 8] *= -0.35
        d[o + 7] *= 0.55
        d[o + 9] *= 0.55
        d[o + 16] *= 0.4
      }
      const z = d[o + 13] + (d[o + 12] - d[o + 13]) * k * k * k
      q.fromArray(d, o + 3)
      if (d[o + 16]) q.multiply(q2.setFromAxisAngle(this.face ? Z : v.set(0.6, 0.64, 0.48), d[o + 16] * dt)).normalize().toArray(d, o + 3)
      if (this.face) q.premultiply(camera.quaternion)
      this.mesh.setMatrixAt(i, m.compose(p.fromArray(d, o), q, s.set(z, z * d[o + 14], z)))
      this.fade.array[i] = this.a[i] * Math.min(1, k * 1.7)
    }
    this.mesh.instanceMatrix.needsUpdate = this.fade.needsUpdate = true
    this.mesh.visible = any
  }
}

const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), t0 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0)
/** +x along the bearing `yaw`, lying flat and then rolled about that line: π/2 stands it on edge */
export const along = (yaw: number, roll = 0) => {
  A.set(Math.sin(yaw), 0, Math.cos(yaw))
  B.set(A.z, 0, -A.x).multiplyScalar(Math.cos(roll)).addScaledVector(UP, Math.sin(roll))
  return t0.setFromRotationMatrix(m.makeBasis(A, B, C.crossVectors(A, B)))
}
/** in the picture plane, rolled */
export const facing = (roll: number) => t0.setFromAxisAngle(Z, roll)

const STONE = '#c9b99a'
export class Shapes {
  crescent = new Kind(band(-1.2, 1.2, 30, (u) => [1, 0.1 + 0.42 * Math.sin(Math.PI * u), 0]), { toneMapped: false, fog: false }, 12)
  spiral = new Kind(band(0, 11, 64, (u) => [0.42 + 0.58 * u, 0.3, 0.5 * u]), { toneMapped: false, fog: false }, 6)
  spike = new Kind(spikes(15, 1.15), { toneMapped: false, fog: false, depthTest: false }, 12, true)
  rift = new Kind(rift(), {}, 18)
  chip = new Kind(new THREE.DodecahedronGeometry(0.05, 0), { depthWrite: true }, 44)
  dust = new Kind(new THREE.PlaneGeometry(1, 1), { map: puff() }, 46, true)
  all = [this.rift, this.dust, this.chip, this.spiral, this.crescent, this.spike]
  update(dt: number, camera: THREE.Camera) { for (const k of this.all) k.update(dt, camera) }

  /** dust driven out along the ground: all round, or fanned `wide` either side of `yaw` */
  blow(x: number, y: number, z: number, n: number, speed: number, size: number, yaw = 0, wide = Math.PI) {
    for (let i = 0; i < n; i++) {
      const w = yaw + ((i + R() * 0.8) / n - 0.5) * 2 * wide, k = speed * (0.6 + 0.6 * R())
      this.dust.add(x + Math.sin(w) * 0.25, y + 0.1 + 0.1 * R(), z + Math.cos(w) * 0.25, facing(R() * 6), STONE, 0.4, 0.55 + 0.4 * R(), size * 0.35, size * (0.9 + 0.5 * R()), 1, Math.sin(w) * k, 0.5 + 0.7 * R(), Math.cos(w) * k, 0, (R() - 0.5) * 2)
    }
  }
  chips(x: number, y: number, z: number, n: number, force: number, yaw = 0, wide = Math.PI, col = '#8f8676') {
    for (let i = 0; i < n; i++) {
      const w = yaw + (R() - 0.5) * 2 * wide, k = force * (0.3 + 0.7 * R()), z0 = 0.45 + 1.3 * R() * R()
      this.chip.add(x, y + 0.08, z, facing(R() * 6), col, 1, 0.8 + 0.5 * R(), z0, z0 * 0.8, 0.7, Math.sin(w) * k, force * (0.7 + 0.8 * R()), Math.cos(w) * k, 15, 9 + 9 * R(), y + 0.03)
    }
  }
  /** the ground splits: `n` cracks fanned about `yaw`, the middle one longest */
  split(x: number, y: number, z: number, yaw: number, n: number, len: number, wide: number) {
    for (let i = 0; i < n; i++) {
      const u = n > 1 ? i / (n - 1) - 0.5 : 0, k = len * (wide > 3 ? 0.7 + 0.5 * R() : 1 - 0.9 * Math.abs(u)) * (0.9 + 0.2 * R())
      this.rift.add(x, y + 0.02 + i * 0.002, z, along(yaw + u * 2 * wide + (R() - 0.5) * 0.2), '#241c17', 0.85, 1.9, k * 0.25, k)
    }
  }
}
