// Small animals drawn as instances: one mesh for all of a kind, each posed by twelve numbers that turn its parts in the
// vertex shader. Birds share the joints below; the turtle brings its own.
import * as THREE from 'three'
import { injectFog } from '../env/heightFog'
import type { Skin, V3 } from './beast'

/** parts of a bird: the bone numbers its Skin is built with. FOLD is the wing laid along the body, shown when not flying */
export const TRUNK = 0, NECK1 = 1, NECK2 = 2, SKULL = 3, WING = 4, HAND = 5, WINGR = 6, HANDR = 7, THIGH = 8, SHIN = 9, THIGHR = 10, SHINR = 11, FAN = 12, FOLD = 13

/**
 * A: neck, upper neck and head pitch, head yaw · B: wing up, wing tip up, folded 0-1, swept back ·
 * C: left leg, right leg, legs put away 0-1, tail
 */
const BIRD = `
  void joint(float b, inout vec3 p, inout vec3 n) {
    if (b < 0.5) return;
    if (b < 3.5) {
      if (b > 2.5) { mat3 R = ry(pA.w) * rx(pA.z); p = uPiv[3] + R * (p - uPiv[3]); n = R * n; }
      if (b > 1.5) { mat3 R = ry(pA.w * 0.35) * rx(pA.y); p = uPiv[2] + R * (p - uPiv[2]); n = R * n; }
      mat3 R = rx(pA.x); p = uPiv[1] + R * (p - uPiv[1]); n = R * n;
    } else if (b < 7.5) {
      float s = b < 5.5 ? 1.0 : -1.0; vec3 S = vec3(s, 1.0, 1.0), q = p * S, m = n * S;
      if (mod(b, 2.0) > 0.5) { mat3 R = rz(pB.y); q = uPiv[5] + R * (q - uPiv[5]); m = R * m; }
      mat3 R = rz(pB.x) * ry(pB.w); q = uPiv[4] + R * (q - uPiv[4]) * (1.0 - pB.z); m = R * m;
      p = q * S; n = m * S;
    } else if (b < 11.5) {
      float s = b < 9.5 ? 1.0 : -1.0, a = s > 0.0 ? pC.x : pC.y; vec3 S = vec3(s, 1.0, 1.0), q = p * S;
      if (mod(b, 2.0) > 0.5) { mat3 R = rx(max(0.0, -a) * 1.6 + pC.z * 0.12); q = uPiv[9] + R * (q - uPiv[9]); n = R * n; }
      mat3 R = rx(a + pC.z * 1.45); q = uPiv[8] + R * (q - uPiv[8]) * (1.0 - uTuck * pC.z); n = R * n;
      p = q * S;
    } else if (b < 12.5) { mat3 R = rx(pC.w); p = uPiv[12] + R * (p - uPiv[12]); n = R * n; }
    else p = mix(vec3(p.x * 0.4, (p.y - uPiv[4].y) * 0.5 + uPiv[4].y * 0.92, p.z * 0.5), p, pB.z);
  }`
const HEAD = (joints: string) => `
  attribute vec4 pA, pB, pC, rig; uniform vec3 uPiv[14]; uniform float uTuck;
  mat3 rx(float a){ float c = cos(a), s = sin(a); return mat3(1.0,0.0,0.0, 0.0,c,s, 0.0,-s,c); }
  mat3 ry(float a){ float c = cos(a), s = sin(a); return mat3(c,0.0,-s, 0.0,1.0,0.0, s,0.0,c); }
  mat3 rz(float a){ float c = cos(a), s = sin(a); return mat3(c,s,0.0, -s,c,0.0, 0.0,0.0,1.0); }
  ${joints}
  void posed(inout vec3 p, inout vec3 n) {
    vec3 a = p, b = p, na = n, nb = n;
    joint(rig.x, a, na);
    if (rig.z > 0.001) { joint(rig.y, b, nb); p = mix(a, b, rig.z); n = normalize(mix(na, nb, rig.z)); }
    else { p = a; n = na; }
  }\n`

export interface PuppetKind {
  /** the same shape in up to three colourings; `kind` picks one */
  skins: Skin[]
  /** where each part turns, for the left side: x is mirrored for the right */
  pivots: Partial<Record<number, V3>>
  joints?: string
  /** legs vanish into the feathers instead of trailing */
  tuck?: boolean
  /** seen through water where it is below pC.w (its own height under the surface) */
  wet?: boolean
  /** extra colouring in the fragment shader: `vRest` is the resting shape, `col` the colour, `vMark` the skin's mark */
  paint?: string
  shadow?: boolean
}

export class Puppets {
  mesh: THREE.InstancedMesh
  n = 0
  private at: THREE.InstancedBufferAttribute[]
  constructor(k: PuppetKind, max: number) {
    const g = k.skins[0].geometry(), more = k.skins.slice(1).map((s) => s.geometry())
    if (import.meta.env.DEV && more.some((o) => o.attributes.color.count !== g.attributes.position.count)) console.error('puppet skins differ in shape')
    more.forEach((o, i) => g.setAttribute('color' + (i + 2), o.attributes.color))
    // parts, weight and mark in one attribute: a program may have sixteen, and the instance matrix alone takes four
    const { skinIndex: I, skinWeight: S, mark: K } = g.attributes, rig = new Float32Array(I.count * 4)
    for (let i = 0; i < I.count; i++) rig.set([I.getX(i), I.getY(i), S.getY(i), K.getX(i)], i * 4)
    g.setAttribute('rig', new THREE.BufferAttribute(rig, 4))
    for (const n of ['skinIndex', 'skinWeight', 'mark']) g.deleteAttribute(n)
    const inst = (n: number) => new THREE.InstancedBufferAttribute(new Float32Array(max * n), n).setUsage(THREE.DynamicDrawUsage)
    const pose = [inst(4), inst(4), inst(4)], kind = inst(1)
    ;['pA', 'pB', 'pC'].forEach((s, i) => g.setAttribute(s, pose[i]))
    g.setAttribute('kind', kind)
    const uniforms = { uPiv: { value: Array.from({ length: 14 }, (_, i) => new THREE.Vector3(...(k.pivots[i] ?? [0, 0, 0]))) }, uTuck: { value: k.tuck ? 1 : 0 } }
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: !!k.wet, forceSinglePass: true }), head = HEAD(k.joints ?? BIRD), id = Math.random().toString(36)
    mat.onBeforeCompile = (s) => {
      injectFog(s)
      Object.assign(s.uniforms, uniforms, k.wet ? { uSnow: { value: 0 } } : {}) // no snow settles under water
      s.vertexShader = `${head} attribute float kind; ${more.map((_, i) => `attribute vec3 color${i + 2};`).join('')} varying float vMark, vKind, vUnder; varying vec3 vRest;\n` + s.vertexShader
        .replace('#include <color_vertex>', `#include <color_vertex>
          vMark = rig.w; vKind = kind; vRest = position;
          ${more.map((_, i) => `if (kind > ${i}.5) vColor.rgb = color${i + 2};`).join('')}`)
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 posedP = position; posed(posedP, objectNormal);')
        .replace('#include <begin_vertex>', `vec3 transformed = posedP; vUnder = ${k.wet ? 'pC.w - (mat3(instanceMatrix) * transformed).y' : '0.0'};`)
      s.fragmentShader = `varying float vMark, vKind, vUnder; varying vec3 vRest;
        float bh(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
        float bn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(bh(i), bh(i+vec2(1,0)), f.x), mix(bh(i+vec2(0,1)), bh(i+vec2(1,1)), f.x), f.y); }\n` +
        s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
          { vec3 col = diffuseColor.rgb; ${k.paint ?? ''} diffuseColor.rgb = col; }
          ${k.wet ? `if (vUnder > 0.0) {
            // drawn over the water, so the water in front is taken off here (as for the koi)
            float deep = vUnder / max(0.25, abs((vec4(normalize(vViewPosition), 0.0) * viewMatrix).y));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.16, 0.14), 1.0 - exp(-deep * 2.2)); diffuseColor.a = 0.97 * exp(-deep * 1.9);
          }` : ''}`)
    }
    mat.customProgramCacheKey = () => 'puppet' + id
    this.mesh = new THREE.InstancedMesh(g, mat, max)
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.mesh.frustumCulled = false
    this.mesh.receiveShadow = true
    this.mesh.count = 0
    if (k.wet) this.mesh.renderOrder = 1
    if (k.shadow) {
      const depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide })
      depth.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, uniforms)
        s.vertexShader = head + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position, posedN = vec3(0.0, 1.0, 0.0); posed(transformed, posedN);')
      }
      depth.customProgramCacheKey = () => 'puppetDepth' + id
      this.mesh.customDepthMaterial = depth
      this.mesh.castShadow = true
    }
    this.at = [this.mesh.instanceMatrix, ...pose, kind]
  }
  /** start a frame; then `put` everyone in sight and `end` it */
  begin() { this.n = 0 }
  put(x: number, y: number, z: number, yaw: number, pitch: number, roll: number, size: number, kind: number, a0: number, a1: number, a2: number, a3: number, b0: number, b1: number, b2: number, b3: number, c0: number, c1: number, c2: number, c3: number) {
    const k = this.n++, o = k * 16, M = this.at[0].array, A = this.at[1].array, B = this.at[2].array, C = this.at[3].array, q = k * 4
    // yaw · pitch · roll, scaled
    const sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch), sr = Math.sin(roll), cr = Math.cos(roll)
    M[o] = (cy * cr + sy * sp * sr) * size; M[o + 1] = cp * sr * size; M[o + 2] = (-sy * cr + cy * sp * sr) * size
    M[o + 4] = (-cy * sr + sy * sp * cr) * size; M[o + 5] = cp * cr * size; M[o + 6] = (sy * sr + cy * sp * cr) * size
    M[o + 8] = sy * cp * size; M[o + 9] = -sp * size; M[o + 10] = cy * cp * size
    M[o + 12] = x; M[o + 13] = y; M[o + 14] = z; M[o + 15] = 1
    A[q] = a0; A[q + 1] = a1; A[q + 2] = a2; A[q + 3] = a3
    B[q] = b0; B[q + 1] = b1; B[q + 2] = b2; B[q + 3] = b3
    C[q] = c0; C[q + 1] = c1; C[q + 2] = c2; C[q + 3] = c3
    this.at[4].array[k] = kind
  }
  end() {
    this.mesh.count = this.n
    this.mesh.visible = this.n > 0
    if (this.n) for (const a of this.at) a.clearUpdateRanges(), a.addUpdateRange(0, this.n * a.itemSize), (a.needsUpdate = true)
  }
  dispose() {
    this.mesh.geometry.dispose()
    ;(this.mesh.material as THREE.Material).dispose()
    this.mesh.customDepthMaterial?.dispose()
    this.mesh.dispose()
  }
}

/** a pair of spread wings: chord sections from the shoulder out — [x, y, z of the leading edge, chord, colours front to back] */
export function wings(s: Skin, sections: [number, number, number, number, THREE.Color[]][], elbow: number) {
  for (const q of [1, -1]) {
    const a = q > 0 ? WING : WINGR
    s.sheet(sections.map(([x, y, z, chord, c]) => c.map((col, j) => {
      const t = j / (c.length - 1)
      return { p: [x * q, y + Math.sin(t * Math.PI) * chord * 0.09 - t * chord * 0.05, z - t * chord] as V3, c: col, b: [a, a + 1, Math.max(0, Math.min(1, (x - elbow) / (elbow * 0.25) + 0.5))] as [number, number, number] }
    })))
  }
}
