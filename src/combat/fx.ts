// A few sparks where weapons meet, and a puff where a blow lands. One small instanced mesh, not drawn when nothing flies.
import * as THREE from 'three'
import type { Outcome } from './fighter'

const MAX = 28
const LOOK: Partial<Record<Outcome, [number, number, number, string]>> = { // how many, speed, size, colour
  hit: [6, 2.2, 0.7, '#ffe9c4'], heavy: [11, 3.2, 1, '#ffdca0'], down: [12, 3.2, 1, '#ffdca0'],
  block: [8, 3.4, 0.7, '#ffb45a'], break: [16, 4, 1.1, '#ff8a4a'], parry: [18, 4.6, 1.1, '#cfe6ff'],
}
const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), p = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), c = new THREE.Color()

export class Sparks {
  mesh: THREE.InstancedMesh
  private pos = new Float32Array(MAX * 3)
  private vel = new Float32Array(MAX * 3)
  private life = new Float32Array(MAX)
  private size = new Float32Array(MAX)
  private next = 0
  constructor() {
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.012, 1, 0.012), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), MAX)
    this.mesh.frustumCulled = false
    this.mesh.setColorAt(0, c.set('#fff')) // the colour buffer exists before the shader is compiled
    for (let i = 0; i < MAX; i++) this.mesh.setMatrixAt(i, m.makeScale(0, 0, 0))
    this.mesh.visible = false
  }
  /** at (x, y, z), thrown mostly along (dx, dz) */
  burst(o: Outcome, x: number, y: number, z: number, dx: number, dz: number) {
    const look = LOOK[o]
    if (!look) return
    for (let n = 0; n < look[0]; n++) {
      const i = (this.next = (this.next + 1) % MAX), a = Math.random() * Math.PI * 2, u = Math.random() * 1.6 - 0.5, k = look[1] * (0.4 + 0.7 * Math.random())
      this.pos.set([x, y, z], i * 3)
      this.vel.set([(Math.cos(a) + dx * 0.7) * k, u * k, (Math.sin(a) + dz * 0.7) * k], i * 3)
      this.life[i] = 1
      this.size[i] = look[2]
      this.mesh.setColorAt(i, c.set(look[3]))
    }
    this.mesh.instanceColor!.needsUpdate = true
    this.mesh.visible = true
  }
  update(dt: number) {
    if (!this.mesh.visible) return
    let on = false
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) continue
      this.life[i] -= dt / 0.28
      this.vel[i * 3 + 1] -= 9 * dt
      v.fromArray(this.vel, i * 3)
      p.fromArray(this.pos, i * 3).addScaledVector(v, dt).toArray(this.pos, i * 3)
      const l = Math.max(0, this.life[i])
      on ||= l > 0
      q.setFromUnitVectors(UP, v.normalize())
      this.mesh.setMatrixAt(i, m.compose(p, q, s.set(l * this.size[i], 0.13 * l * this.size[i], l * this.size[i])))
    }
    this.mesh.instanceMatrix.needsUpdate = true
    this.mesh.visible = on
  }
}
