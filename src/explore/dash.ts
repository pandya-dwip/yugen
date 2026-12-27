// The look of the air dash: a silhouette left standing where it began and another on the way, a few brush-thin streaks
// along the path, and a circle of ink on the ground at either end. Five small meshes, made once and hidden between dashes.
import * as THREE from 'three'
import { env } from '../env/environment'
import { figureOf, type NpcRig } from './characters/rig'
import type { SamuraiRig } from './samurai'

type Rig = SamuraiRig | NpcRig
interface Body { geo: THREE.BufferGeometry; from: THREE.Object3D[]; inverses: THREE.Matrix4[] }

const bodies = new WeakMap<Rig, Body>()
/** a character as one mesh hung on its own joints: the roster has such a figure already, the Samurai's parts are joined here */
function bodyOf(r: Rig): Body {
  let b = bodies.get(r)
  if (b) return b
  const geo = new THREE.BufferGeometry()
  if ('def' in r) {
    const far = figureOf(r), sk = r.near[0].skeleton
    for (const k of ['position', 'normal', 'skinIndex', 'skinWeight']) geo.setAttribute(k, far.getAttribute(k)) // shared, but with a draw range of its own
    geo.setIndex(far.index)
    b = { geo, from: sk.bones, inverses: sk.boneInverses }
  } else {
    const from: THREE.Object3D[] = [], parts: THREE.Mesh[] = []
    r.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) parts.push(o as THREE.Mesh) })
    const n = parts.reduce((s, m) => s + m.geometry.attributes.position.count, 0), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), bone = new Uint16Array(n * 4), w = new Float32Array(n * 4), index: number[] = []
    let at = 0
    for (const m of parts) {
      const p = m.geometry.attributes.position, ix = m.geometry.index
      let j = from.indexOf(m.parent!)
      if (j < 0) j = from.push(m.parent!) - 1
      pos.set(p.array as Float32Array, at * 3)
      nor.set(m.geometry.attributes.normal.array as Float32Array, at * 3)
      for (let i = 0; i < p.count; i++) (bone[(at + i) * 4] = j), (w[(at + i) * 4] = 1)
      for (let i = 0, c = ix ? ix.count : p.count; i < c; i++) index.push(at + (ix ? ix.getX(i) : i))
      at += p.count
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(bone, 4))
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4))
    geo.setIndex(index)
    b = { geo, from, inverses: from.map(() => new THREE.Matrix4()) }
  }
  bodies.set(r, b)
  return b
}

const uLight = { value: 1 }
/** draw a mesh once while its opacity is still 0, so the graphics card has it before the first dash */
function prime(m: THREE.Mesh, idle: () => boolean) {
  m.frustumCulled = false
  m.visible = true
  m.onAfterRender = () => {
    m.onAfterRender = () => {}
    if (idle()) m.visible = false
  }
}
const NOISE = /* glsl */ `
float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }`

const ghostMat = () => new THREE.ShaderMaterial({
  transparent: true,
  uniforms: { uA: { value: 0 }, uAge: { value: 0 }, uLight },
  vertexShader: /* glsl */ `
    #include <skinning_pars_vertex>
    varying vec3 vN, vV, vP;
    void main(){
      #include <beginnormal_vertex>
      #include <skinbase_vertex>
      #include <skinnormal_vertex>
      #include <begin_vertex>
      #include <skinning_vertex>
      vP = transformed;
      vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
      vN = normalMatrix * objectNormal; vV = -mv.xyz;
      gl_Position = projectionMatrix * mv;
    }`,
  // ink inside, moonlight along the outline; it wears away in flecks rather than only fading
  fragmentShader: /* glsl */ `
    uniform float uA, uAge, uLight; varying vec3 vN, vV, vP; ${NOISE}
    void main(){
      float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.6);
      float worn = n2(vec2(vP.x + vP.z, vP.y * 0.6) * 9.0 + vec2(0.0, uAge * 2.0));
      float a = uA * (0.48 + 0.52 * rim) * smoothstep(uAge * 1.15 - 0.25, uAge * 1.15, worn);
      if (a < 0.01) discard;
      gl_FragColor = vec4(mix(vec3(0.09, 0.13, 0.27), vec3(0.72, 0.87, 1.08), rim) * uLight, a);
    }`,
})

class Ghost {
  mesh: THREE.SkinnedMesh
  mat = ghostMat()
  private life = 0
  private left = 0
  private strength = 0
  private bones: THREE.Bone[] = []
  constructor() {
    const g = new THREE.BufferGeometry() // a stand-in until the first dash, so the shader is compiled with the world
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(9), 3))
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(12), 4))
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Float32Array(12), 4))
    this.mesh = new THREE.SkinnedMesh(g, this.mat)
    this.mesh.bind(new THREE.Skeleton([new THREE.Bone()]), new THREE.Matrix4())
    this.mesh.frustumCulled = false
    this.mesh.visible = false
    this.mesh.renderOrder = 3
  }
  wear(b: Body) {
    if (this.mesh.geometry === b.geo) return
    this.mesh.geometry = b.geo
    this.mesh.skeleton.dispose()
    this.bones = b.from.map(() => new THREE.Bone())
    this.mesh.bind(new THREE.Skeleton(this.bones, b.inverses), new THREE.Matrix4())
    this.mat.uniforms.uA.value = 0
    prime(this.mesh, () => this.left <= 0)
  }
  /** freeze the character as it stands now */
  leave(b: Body, life: number, strength: number) {
    this.wear(b)
    for (let i = 0; i < this.bones.length; i++) this.bones[i].matrixWorld.copy(b.from[i].matrixWorld)
    this.life = this.left = life
    this.strength = strength
    this.mesh.visible = true
  }
  drop() {
    this.left = Math.min(this.left, 0.06)
  }
  update(dt: number) {
    if (this.left <= 0) return
    this.left -= dt
    const k = Math.max(0, this.left / this.life)
    this.mat.uniforms.uA.value = this.strength * k
    this.mat.uniforms.uAge.value = 1 - k
    this.mesh.visible = this.left > 0
  }
}

/** a brushed circle opening on the ground */
class Ring {
  mesh: THREE.Mesh
  private life = 1
  private left = 0
  private mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uT: { value: 0 }, uA: { value: 0 }, uSeed: { value: 0 }, uLight },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform float uT, uA, uSeed, uLight; varying vec2 vUv; ${NOISE}
      void main(){
        float r = length(vUv), a = atan(vUv.y, vUv.x) / 6.2832 + 0.5, R = 0.86 * (1.0 - pow(1.0 - uT, 3.0));
        float dry = n2(vec2(a * 34.0 + uSeed, r * 13.0)), width = (0.16 - 0.1 * uT) * (0.45 + 0.75 * a); // the brush lifts along the stroke
        float ring = smoothstep(width, width * 0.35, abs(r - R)) * smoothstep(0.0, 0.05, a) * smoothstep(1.0, 0.93, a) * smoothstep(uT * 0.8 - 0.1, uT * 0.8 + 0.25, dry);
        float breath = smoothstep(R, 0.0, r) * 0.22 * (1.0 - uT);
        float k = (ring + breath) * uA * (1.0 - uT);
        if (k < 0.01) discard;
        gl_FragColor = vec4(mix(vec3(0.5, 0.68, 0.98), vec3(1.0, 1.06, 1.15), ring) * uLight, k);
      }`,
  })
  constructor() {
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), this.mat)
    prime(this.mesh, () => this.left <= 0)
    this.mesh.renderOrder = 3
  }
  open(x: number, y: number, z: number, up: THREE.Vector3, size: number, life: number, strength: number) {
    this.mesh.position.set(x, y, z).addScaledVector(up, 0.07)
    this.mesh.quaternion.setFromUnitVectors(UP, up)
    this.mesh.scale.setScalar(size)
    this.mat.uniforms.uA.value = strength
    this.mat.uniforms.uSeed.value = x * 7.3 + z * 3.1
    this.life = this.left = life
    this.mesh.visible = true
  }
  update(dt: number) {
    if (this.left <= 0) return
    this.left -= dt
    this.mat.uniforms.uT.value = 1 - Math.max(0, this.left / this.life)
    this.mesh.visible = this.left > 0
  }
}
const UP = new THREE.Vector3(0, 1, 0)

const LINES = 13
/** thin strokes between two points, turned to the camera */
function streaks() {
  const pos: number[] = [], seed: number[] = [], idx: number[] = []
  for (let i = 0; i < LINES; i++) {
    const a = i * 2.39996, f = (x: number) => (Math.sin(x * 91.7 + 4.1) * 4375.85) % 1, s = [a, Math.abs(f(i + 1)), Math.abs(f(i + 2.5)), Math.abs(f(i + 4.2))]
    for (const u of [0, 0.5, 1]) for (const v of [-1, 1]) (pos.push(u, v, 0), seed.push(...s))
    const o = i * 6
    idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3, o + 2, o + 4, o + 3, o + 3, o + 4, o + 5)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 4))
  g.setIndex(idx)
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uFrom: { value: new THREE.Vector3() }, uTo: { value: new THREE.Vector3() }, uA: { value: 0 }, uFirst: { value: 0 }, uLight },
    vertexShader: /* glsl */ `
      uniform vec3 uFrom, uTo; uniform float uFirst; attribute vec4 seed; varying vec2 vU; varying float vS;
      void main(){
        vec3 way = uTo - uFrom; float len = max(length(way), 0.001); vec3 d = way / len;
        vec3 s = normalize(cross(d, vec3(0.0, 1.0, 0.0)) + 1e-4), t = cross(s, d);
        // round the body in third person, a wide tunnel round the eye in first
        float R = mix(0.12 + 0.3 * seed.y, 0.75 + 0.8 * seed.y, uFirst);
        vec3 off = s * cos(seed.x) * R + t * sin(seed.x) * R * mix(1.9, 1.0, uFirst);
        float a = seed.z * 0.45, b = 1.0 - seed.w * 0.22;
        vec3 p = uFrom + way * mix(a, b, position.x) + off;
        vec3 side = normalize(cross(d, cameraPosition - p) + 1e-5);
        p += side * position.y * (0.008 + 0.022 * seed.w) * (1.0 - 0.45 * uFirst);
        vU = vec2(position.x, position.y); vS = seed.z;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uA, uLight; varying vec2 vU; varying float vS;
      void main(){
        float k = uA * smoothstep(0.0, 0.75, vU.x) * smoothstep(1.0, 0.9, vU.x) * (1.0 - vU.y * vU.y) * (0.4 + 0.5 * vS);
        gl_FragColor = vec4(mix(vec3(0.55, 0.74, 1.05), vec3(1.05, 1.08, 1.12), vU.x) * uLight, k);
      }`,
  })
  const mesh = new THREE.Mesh(g, mat)
  mesh.renderOrder = 4
  return { mesh, u: mat.uniforms }
}

export class DashFx {
  group = new THREE.Group()
  private ghosts = [new Ghost(), new Ghost()]
  private rings = [new Ring(), new Ring()]
  private lines = streaks()
  private from = new THREE.Vector3()
  private glow = 0
  private busy = false
  constructor() {
    prime(this.lines.mesh, () => this.glow <= 0)
    this.group.add(...this.ghosts.map((g) => g.mesh), ...this.rings.map((r) => r.mesh), this.lines.mesh)
  }
  /** join up a character's silhouette before it is needed */
  ready(rig: Rig) {
    const b = bodyOf(rig)
    for (const g of this.ghosts) if (!g.mesh.visible) g.wear(b)
  }
  ghost(rig: Rig, i: 0 | 1) {
    rig.root.updateWorldMatrix(true, true)
    this.ghosts[i].leave(bodyOf(rig), i ? 0.3 : 0.42, i ? 0.6 : 0.8)
    this.busy = true
  }
  start(x: number, y: number, z: number) {
    this.from.set(x, y + 0.95, z)
    this.glow = 1
    this.busy = this.lines.mesh.visible = true
  }
  ring(i: 0 | 1, x: number, y: number, z: number, up: THREE.Vector3) {
    this.rings[i].open(x, y, z, up, i ? 0.85 : 1.25, i ? 0.34 : 0.42, i ? 0.55 : 0.9)
    this.busy = true
  }
  /** `short`: it hardly got anywhere, so nothing was left behind */
  stop(short: boolean) {
    this.glow = Math.min(this.glow, 0.25)
    if (short) for (const g of this.ghosts) g.drop()
  }
  /** `x, y, z`: the character's feet; the streaks' tail catches up with them */
  update(dt: number, x: number, y: number, z: number, dx: number, dz: number, active: boolean, first: boolean) {
    if (!this.busy) return
    uLight.value = 0.5 + 0.5 * env.n.glow
    let on = false
    for (const g of this.ghosts) (g.update(dt), (on ||= g.mesh.visible))
    for (const r of this.rings) (r.update(dt), (on ||= r.mesh.visible))
    const { mesh, u } = this.lines
    if (!active) this.glow -= dt / 0.2
    mesh.visible = this.glow > 0
    if (mesh.visible) {
      on = true
      u.uA.value = this.glow * (first ? 0.5 : 0.85)
      u.uFirst.value = first ? 1 : 0
      if (first) {
        u.uFrom.value.set(x + dx * 0.6, y + 1.6, z + dz * 0.6)
        u.uTo.value.set(x + dx * 7, y + 1.6, z + dz * 7)
      } else {
        u.uTo.value.set(x + dx * 0.1, y + 0.95, z + dz * 0.1)
        this.from.lerp(u.uTo.value, 1 - Math.exp(-(active ? 5 : 14) * dt))
        u.uFrom.value.copy(this.from)
      }
    }
    this.busy = on
  }
}
