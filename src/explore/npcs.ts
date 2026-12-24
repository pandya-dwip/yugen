// Yūgen Playable Character Roster — 7 completely distinct procedural characters (separate from the Samurai).
// Each character has its OWN body proportions, posture, sculpted face, hairstyle, layered clothing silhouette,
// custom accessories, material palette, idle personality, and articulated walk/run/jump locomotion.
// Shares just 5 cached PBR materials across all 7 characters (cloned per player rig for isolated FP hiding).
import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { injectFog } from '../env/heightFog'
import { env } from '../env/environment'
import { fbm2, rng } from '../lib/noise'

type G = THREE.BufferGeometry
type MatKey = 'fabric' | 'lacquer' | 'metal' | 'leather' | 'skin'
type Bucket = Record<MatKey, G[]>
const MAT_KEYS: MatKey[] = ['fabric', 'lacquer', 'metal', 'leather', 'skin']
const bucket = (): Bucket => ({ fabric: [], lacquer: [], metal: [], leather: [], skin: [] })

// ---------- Shared procedural PBR textures & 5 materials ----------
function makeCanvas(s = 128) {
  const c = document.createElement('canvas')
  c.width = c.height = s
  return [c, c.getContext('2d')!] as const
}
function makeTex(c: HTMLCanvasElement, repeat = 1.5) {
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(repeat, repeat)
  t.anisotropy = 4
  return t
}
function tileNoise(size: number, seed: number, base: number, oct: number) {
  const out = new Float32Array(size * size), r = rng(seed)
  const lat = Array.from({ length: oct }, (_, o) => {
    const p = base << o, g = new Float32Array(p * p)
    for (let i = 0; i < g.length; i++) g[i] = r()
    return g
  })
  const sm = (t: number) => t * t * (3 - 2 * t)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let v = 0, a = 0.5, norm = 0
      for (let o = 0; o < oct; o++) {
        const p = base << o, g = lat[o]
        const fx = (x / size) * p, fy = (y / size) * p
        const xi = Math.floor(fx), yi = Math.floor(fy), u = sm(fx - xi), w = sm(fy - yi)
        const at = (i: number, j: number) => g[((j + p) % p) * p + ((i + p) % p)]
        v += ((at(xi, yi) * (1 - u) + at(xi + 1, yi) * u) * (1 - w) + (at(xi, yi + 1) * (1 - u) + at(xi + 1, yi + 1) * u) * w) * a
        norm += a; a *= 0.5
      }
      out[y * size + x] = v / norm
    }
  return out
}
function toNormal(h: Float32Array, s: number, str: number, rep = 2) {
  const [c, g] = makeCanvas(s), img = g.createImageData(s, s)
  const at = (x: number, y: number) => h[((y + s) % s) * s + ((x + s) % s)]
  for (let y = 0; y < s; y++)
    for (let x = 0; x < s; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * str, dy = (at(x, y + 1) - at(x, y - 1)) * str
      const l = Math.hypot(dx, dy, 1), i = (y * s + x) * 4
      img.data[i] = ((-dx / l) * 0.5 + 0.5) * 255
      img.data[i + 1] = ((-dy / l) * 0.5 + 0.5) * 255
      img.data[i + 2] = ((1 / l) * 0.5 + 0.5) * 255
      img.data[i + 3] = 255
    }
  g.putImageData(img, 0, 0)
  return makeTex(c, rep)
}
function toRough(h: Float32Array, s: number, lo: number, hi: number, rep = 2) {
  const [c, g] = makeCanvas(s), img = g.createImageData(s, s)
  for (let i = 0; i < h.length; i++) {
    const v = Math.max(0, Math.min(255, (lo + (hi - lo) * h[i]) * 255)), p = i * 4
    img.data[p] = img.data[p + 1] = img.data[p + 2] = v
    img.data[p + 3] = 255
  }
  g.putImageData(img, 0, 0)
  return makeTex(c, rep)
}

export interface NpcMaterials {
  fabric: THREE.MeshStandardMaterial
  lacquer: THREE.MeshPhysicalMaterial
  metal: THREE.MeshStandardMaterial
  leather: THREE.MeshStandardMaterial
  skin: THREE.MeshStandardMaterial
  uRim: { value: THREE.Color }
}

let matCache: NpcMaterials | undefined
export function getNpcMaterials(): NpcMaterials {
  if (matCache) return matCache
  const S = 128
  const fabH = new Float32Array(S * S), fabM = tileNoise(S, 101, 16, 2)
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const twill = ((x + y) % 8) < 4 ? Math.sin((x / S) * Math.PI * 64) * 0.5 + 0.5 : Math.sin((y / S) * Math.PI * 64) * 0.5 + 0.5
      fabH[y * S + x] = twill * 0.62 + fabM[y * S + x] * 0.28 + Math.sin(((y / S) * 10 + fbm2(x * 0.05, y * 0.05, 2) * 0.4) * Math.PI * 2) * 0.1
    }
  const leaBase = tileNoise(S, 113, 16, 3)
  const leaCell = tileNoise(S, 127, 32, 2)
  const leaH = leaBase.map((v, i) => v * 0.45 + Math.pow(leaCell[i], 0.7) * 0.55)
  const lacH = tileNoise(S, 137, 8, 3)

  const uRim = { value: new THREE.Color() }
  const patch = (m: THREE.Material, str: number, key: string) => {
    m.onBeforeCompile = (s) => {
      injectFog(s)
      s.uniforms.uRim = uRim
      s.uniforms.uRimStr = { value: str }
      s.fragmentShader = 'uniform vec3 uRim;\nuniform float uRimStr;\n' + s.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float rimF = 1.0 - saturate(dot(normalize(vViewPosition), normal));
        totalEmissiveRadiance += uRim * (rimF * rimF * rimF * uRimStr);`,
      )
    }
    m.customProgramCacheKey = () => key
  }

  const fabric = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.02, normalMap: toNormal(fabH, S, 2.0, 2), normalScale: new THREE.Vector2(0.35, 0.35), roughnessMap: toRough(fabH, S, 0.76, 0.96, 2), side: THREE.DoubleSide })
  const lacquer = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.26, clearcoat: 0.62, clearcoatRoughness: 0.26, normalMap: toNormal(lacH, S, 1.2, 1.5), normalScale: new THREE.Vector2(0.24, 0.24), side: THREE.DoubleSide })
  const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.26, metalness: 0.88, side: THREE.DoubleSide })
  const leather = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.05, normalMap: toNormal(leaH, S, 2.8, 2), normalScale: new THREE.Vector2(0.38, 0.38), roughnessMap: toRough(leaH, S, 0.58, 0.84, 2), side: THREE.DoubleSide })
  const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.02 })

  patch(fabric, 0.85, 'npc-rim-fab')
  patch(lacquer, 1.05, 'npc-rim-lac')
  patch(metal, 1.15, 'npc-rim-met')
  patch(leather, 0.75, 'npc-rim-lea')
  patch(skin, 0.65, 'npc-rim-skn')

  return (matCache = { fabric, lacquer, metal, leather, skin, uRim })
}

export function updateNpcRim() {
  getNpcMaterials().uRim.value.copy(env.c.hemiSky).multiplyScalar(0.08 + env.u.uLamps.value * 0.32)
}

// ---------- Geometry utilities ----------
const _cA = new THREE.Color(), _cB = new THREE.Color(), _m4 = new THREE.Matrix4(), _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler()

function prep(g: G, color: string, aoBot = 0.86, aoTop = 1.0, topTint?: string): G {
  const geo = g.index ? g.toNonIndexed() : g
  if (!geo.attributes.normal) geo.computeVertexNormals()
  const pos = geo.attributes.position as THREE.BufferAttribute
  if (!geo.attributes.uv) {
    const uv = new Float32Array(pos.count * 2)
    for (let i = 0; i < pos.count; i++) {
      uv[i * 2] = pos.getX(i) * 2.8 + pos.getZ(i) * 2.0
      uv[i * 2 + 1] = pos.getY(i) * 2.8
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  }
  geo.computeBoundingBox()
  const bb = geo.boundingBox!, span = Math.max(1e-4, bb.max.y - bb.min.y)
  const cols = new Float32Array(pos.count * 3)
  _cA.set(color); _cB.set(topTint ?? color)
  const nrm = geo.attributes.normal as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const t = Math.max(0, Math.min(1, (pos.getY(i) - bb.min.y) / span))
    const k = (aoBot + (aoTop - aoBot) * t) * (0.9 + Math.max(-0.12, Math.min(0.12, nrm.getY(i) * 0.12)))
    cols[i * 3] = (_cA.r + (_cB.r - _cA.r) * t) * k
    cols[i * 3 + 1] = (_cA.g + (_cB.g - _cA.g) * t) * k
    cols[i * 3 + 2] = (_cA.b + (_cB.b - _cA.b) * t) * k
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3))
  return geo
}
const tf = (g: G, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx): G =>
  g.applyMatrix4(_m4.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)))
const put = (b: Bucket, mat: MatKey, g: G, color: string, aoBot = 0.85, aoTop = 1.0, topTint?: string) =>
  b[mat].push(prep(g, color, aoBot, aoTop, topTint))
const smoothG = (g: G) => { g.deleteAttribute('normal'); const m = mergeVertices(g, 1e-4); m.computeVertexNormals(); return m }

/** Sculpted pleated cloth skirt/hakama/robe tube extending downward from y=0 to y=-h. */
function pleated(rTop: number, rBot: number, h: number, pleats: number, depth: number, ovalZ = 0.86, arc = Math.PI * 2, centerA = 0): G {
  const segs = pleats * 4, rows = 5, pos: number[] = [], uv: number[] = [], idx: number[] = []
  for (let r = 0; r <= rows; r++) {
    const v = r / rows, y = -v * h, radB = rTop + (rBot - rTop) * Math.pow(v, 0.88), pd = depth * (0.38 + 0.62 * v)
    for (let i = 0; i <= segs; i++) {
      const u = i / segs, a = centerA + (u - 0.5) * arc, ph = ((i % 4) / 4) * Math.PI * 2
      const rad = radB + Math.sin(ph) * pd + Math.cos(ph * 2) * pd * 0.14
      pos.push(Math.sin(a) * rad, y, Math.cos(a) * rad * ovalZ)
      uv.push(u * 2.2, v * 1.4)
    }
  }
  const cols = segs + 1
  for (let r = 0; r < rows; r++)
    for (let i = 0; i < segs; i++) { const a = r * cols + i, b = a + cols; idx.push(a, b, a + 1, b, b + 1, a + 1) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx); g.computeVertexNormals()
  return g
}

/** Curved draping cloth ribbon / cloak panel / hair sheet. */
function ribbon(w0: number, w1: number, len: number, curveZ: number, wave = 0.02, segs = 10, thick = 0.008): G {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], cols = 3, rows = segs + 1
  for (let side = 0; side < 2; side++) {
    const zs = side === 0 ? 1 : -1
    for (let r = 0; r <= segs; r++) {
      const v = r / segs, w = w0 + (w1 - w0) * v, y = -v * len, zc = -curveZ * Math.pow(v, 1.35) + Math.sin(v * Math.PI * 2.1) * wave * v
      for (let c = 0; c < cols; c++) {
        pos.push((c / 2 - 0.5) * w, y, zc + zs * thick * 0.5 + (c === 1 ? thick * 0.4 * zs : 0))
        uv.push(c * 0.3, v * 1.6)
      }
    }
    const base = side * rows * cols
    for (let r = 0; r < segs; r++)
      for (let c = 0; c < 2; c++) {
        const a = base + r * cols + c, b = a + cols
        if (side === 0) idx.push(a, b, a + 1, b, b + 1, a + 1)
        else idx.push(a, a + 1, b, b, a + 1, b + 1)
      }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx); g.computeVertexNormals()
  return g
}

/** Custom sculpted draping sleeve (narrow shoulder flaring into a hanging Japanese kimono pocket sleeve!). */
function sleevePocket(len: number, rTop: number, rBot: number, drop = 0.16, col: string, trimCol?: string): Bucket {
  const b = bucket()
  put(b, 'fabric', tf(new THREE.SphereGeometry(rTop * 1.05, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.58), 0, 0.01, 0), col, 0.82, 1.0)
  put(b, 'fabric', tf(new THREE.CylinderGeometry(rTop, rBot, len, 12, 1, true), 0, -len * 0.5, 0), col, 0.74, 0.98)
  // hanging draped fabric pocket (sode-tamarai) extending below/behind forearm
  put(b, 'fabric', tf(new THREE.BoxGeometry(rBot * 1.45, len * 0.85, drop), 0, -len * 0.62, -drop * 0.55, 0.1), col, 0.72, 0.98)
  if (trimCol) put(b, 'fabric', tf(new THREE.CylinderGeometry(rBot * 0.99, rBot * 1.01, 0.025, 12, 1, true), 0, -len + 0.01, 0), trimCol, 0.84, 1.08)
  return b
}

/** Sculpted individual head with character-specific jaw, cheekbones, brow, eyes, nose, ears & expression. */
function addHead(
  b: Bucket,
  skinCol: string,
  shadeCol: string,
  browCol: string,
  o: { jaw?: number; browTilt?: number; browThick?: number; width?: number; height?: number; smile?: boolean; noseLen?: number; cheeks?: string; mouthCol?: string; eyeSize?: number; eyeTilt?: number; maskCol?: string; wrinkles?: boolean } = {},
) {
  const wS = o.width ?? 0.88, hS = o.height ?? 1.1, jawT = o.jaw ?? 0.3
  const skull = new THREE.SphereGeometry(0.102, 18, 14), sp = skull.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < sp.count; i++) {
    let x = sp.getX(i) * wS, y = sp.getY(i) * hS, z = sp.getZ(i) * 0.96
    if (y < 0) { const k = Math.min(1, -y / 0.11); x *= 1 - k * jawT; z *= 1 - k * 0.14; if (z > 0) z += k * 0.012 }
    if (z > 0.05 && y > 0.005 && y < 0.045 && Math.abs(x) > 0.014 && Math.abs(x) < 0.065) z -= 0.007
    if (z > 0.058 && y > 0.04 && y < 0.062) z += 0.004
    sp.setXYZ(i, x, y + 0.095, z + 0.005)
  }
  put(b, 'skin', smoothG(skull), skinCol, 0.82, 1.0)
  for (const s of [-1, 1]) put(b, 'skin', tf(new THREE.SphereGeometry(0.019, 7, 5), s * (0.098 * wS), 0.092, -0.004, 0, s * 0.25, 0, 0.35, 1.2, 0.78), shadeCol, 0.82, 0.95)
  put(b, 'skin', tf(new THREE.BoxGeometry(0.018, o.noseLen ?? 0.036, 0.024), 0, 0.088, 0.102, -0.18), skinCol, 0.86, 1.02)
  if (o.cheeks) for (const s of [-1, 1]) put(b, 'skin', tf(new THREE.SphereGeometry(0.02, 6, 5), s * 0.046, 0.072, 0.082, 0, 0, 0, 1.1, 0.68, 0.35), o.cheeks, 0.9, 1.0)
  const eW = o.eyeSize ?? 0.026, eTilt = o.eyeTilt ?? (o.smile ? 0.08 : 0.04), bThick = o.browThick ?? 0.008
  for (const s of [-1, 1]) {
    put(b, 'skin', tf(new THREE.BoxGeometry(eW, 0.0095, 0.01), s * 0.035, 0.106, 0.09, 0, s * 0.16, s * eTilt), '#ebe5d8', 0.9, 1.0)
    put(b, 'skin', tf(new THREE.BoxGeometry(eW * 0.48, 0.0095, 0.012), s * 0.035, 0.106, 0.093, 0, s * 0.16, s * eTilt), '#181412', 0.82, 1.0)
    put(b, 'skin', tf(new THREE.BoxGeometry(eW * 1.32, bThick, 0.014), s * 0.035, 0.125, 0.095, 0.06, s * 0.14, s * -(o.browTilt ?? 0.08)), browCol, 0.78, 0.96)
  }
  if (o.wrinkles) {
    put(b, 'skin', tf(new THREE.BoxGeometry(0.048, 0.003, 0.006), 0, 0.144, 0.096), shadeCol, 0.75, 0.9)
    put(b, 'skin', tf(new THREE.BoxGeometry(0.036, 0.003, 0.006), 0, 0.155, 0.092), shadeCol, 0.75, 0.9)
  }
  if (o.maskCol) {
    put(b, 'fabric', tf(new THREE.CylinderGeometry(0.088, 0.072, 0.082, 16), 0, 0.048, 0.018, 0.08, 0, 0, 0.95, 1, 1.08), o.maskCol, 0.76, 1.0)
  } else if (o.mouthCol) {
    put(b, 'skin', tf(new THREE.BoxGeometry(0.032, 0.006, 0.01), 0, 0.044, 0.098, o.smile ? 0.12 : 0), o.mouthCol, 0.82, 1.0)
  }
}

/** Sculpted hand with palm, thumb, and 4 curled fingers. */
function addHand(b: Bucket, skinCol: string, shadeCol: string, y = -0.25, curl = 0.35) {
  put(b, 'skin', tf(new THREE.BoxGeometry(0.032, 0.064, 0.052), 0, y, 0.006), skinCol, 0.84, 0.98)
  put(b, 'skin', tf(new THREE.CylinderGeometry(0.008, 0.01, 0.04, 6), 0, y - 0.01, 0.042, 0.75), shadeCol, 0.82, 0.98)
  for (let i = 0; i < 4; i++) put(b, 'skin', tf(new THREE.CylinderGeometry(0.006, 0.0075, i === 1 || i === 2 ? 0.044 : 0.038, 6), 0.007, y - 0.046, -0.012 + i * 0.013, 0, 0, curl), skinCol, 0.82, 0.98)
}

function addCollar(b: Bucket, inner: string, outer: string, trim: string, y = 0.39, z = 0.126) {
  for (const s of [-1, 1]) {
    put(b, 'fabric', tf(new THREE.BoxGeometry(0.038, 0.23, 0.02), s * 0.032, y, z, 0.16, 0, s * -0.45), inner, 0.88, 1.02)
    put(b, 'fabric', tf(new THREE.BoxGeometry(0.054, 0.27, 0.022), s * 0.064, y - 0.02, z + 0.004, 0.16, 0, s * -0.47), outer, 0.8, 0.98)
    put(b, 'fabric', tf(new THREE.BoxGeometry(0.012, 0.27, 0.024), s * 0.088, y - 0.02, z + 0.006, 0.16, 0, s * -0.47), trim, 0.82, 1.04)
  }
}

function addSheathedBlade(b: Bucket, x: number, y: number, z: number, rx: number, ry: number, bladeLen: number, tsukaLen: number, sayaCol: string, cordCol: string, goldCol: string, rz = 0) {
  const w = (g: G) => tf(g, x, y, z, rx, ry, rz)
  put(b, 'lacquer', w(tf(new THREE.CylinderGeometry(0.016, 0.012, bladeLen, 10), 0, 0, bladeLen * 0.5, Math.PI / 2, 0, 0, 0.78, 1, 1.25)), sayaCol, 0.78, 1.04)
  put(b, 'metal', w(tf(new THREE.CylinderGeometry(0.019, 0.019, 0.022, 10), 0, 0, 0.014, Math.PI / 2, 0, 0, 0.8, 1, 1.2)), goldCol, 0.84, 1.1)
  put(b, 'metal', w(tf(new THREE.CylinderGeometry(0.04, 0.04, 0.009, 14), 0, 0, 0, Math.PI / 2, 0, 0, 0.9, 1, 1.08)), goldCol, 0.86, 1.12)
  put(b, 'fabric', w(tf(new THREE.CylinderGeometry(0.013, 0.014, tsukaLen, 10), 0, 0, -tsukaLen * 0.5, Math.PI / 2, 0, 0, 0.76, 1, 1.18)), cordCol, 0.78, 1.02)
  put(b, 'metal', w(tf(new THREE.CylinderGeometry(0.013, 0.014, 0.02, 10), 0, 0, -tsukaLen, Math.PI / 2, 0, 0, 0.76, 1, 1.18)), goldCol, 0.84, 1.1)
}

/** Articulated leg parts (sole rests precisely at knee - 0.44 = ground y = 0.00). */
function buildLegParts(legCol: string, sockCol: string, soleCol: string, strapCol: string, style: 'wide' | 'fitted' | 'balloon' | 'skirt', wrapCol?: string) {
  const thigh = bucket(), shin = bucket()
  if (style === 'wide') {
    put(thigh, 'fabric', tf(pleated(0.11, 0.135, 0.44, 6, 0.016, 1.0), 0, 0, 0), legCol, 0.72, 0.96)
    put(shin, 'fabric', tf(pleated(0.132, 0.072, 0.37, 6, 0.014, 1.0), 0, -0.18, 0), legCol, 0.7, 0.95)
  } else if (style === 'balloon') {
    // playful baggy balloon trousers gathered tightly into boots!
    put(thigh, 'fabric', tf(new THREE.SphereGeometry(0.138, 12, 8), 0, -0.22, 0, 0, 0, 0, 0.98, 1.72, 0.98), legCol, 0.74, 1.02)
    put(shin, 'fabric', tf(new THREE.SphereGeometry(0.12, 12, 8), 0, -0.12, 0, 0, 0, 0, 0.95, 1.35, 0.95), legCol, 0.74, 1.02)
  } else if (style === 'skirt') {
    put(thigh, 'fabric', tf(new THREE.CylinderGeometry(0.088, 0.095, 0.42, 10), 0, -0.2, 0), legCol, 0.68, 0.9)
    put(shin, 'fabric', tf(new THREE.CylinderGeometry(0.075, 0.062, 0.36, 10), 0, -0.18, 0), legCol, 0.68, 0.9)
  } else {
    // sleek fitted shinobi trousers
    put(thigh, 'fabric', tf(new THREE.CylinderGeometry(0.082, 0.066, 0.44, 10), 0, -0.21, 0), legCol, 0.72, 0.95)
    put(shin, 'fabric', tf(new THREE.CylinderGeometry(0.064, 0.048, 0.37, 10), 0, -0.18, 0), legCol, 0.72, 0.95)
  }
  if (wrapCol) {
    put(shin, 'leather', tf(new THREE.CylinderGeometry(0.056, 0.048, 0.24, 10), 0, -0.23, 0), wrapCol, 0.74, 0.98)
    for (const wy of [-0.14, -0.27]) put(shin, 'fabric', tf(new THREE.TorusGeometry(0.055, 0.008, 5, 12), 0, wy, 0, Math.PI / 2), strapCol, 0.82, 1.06)
  }
  put(shin, 'fabric', tf(new THREE.CylinderGeometry(0.044, 0.048, 0.08, 10), 0, -0.384, 0), sockCol, 0.82, 0.98)
  put(shin, 'fabric', tf(new THREE.BoxGeometry(0.082, 0.044, 0.16), 0, -0.412, 0.026), sockCol, 0.8, 0.98)
  put(shin, 'leather', tf(new THREE.BoxGeometry(0.098, 0.02, 0.215), 0, -0.43, 0.038), soleCol, 0.74, 0.96)
  put(shin, 'fabric', tf(new THREE.BoxGeometry(0.012, 0.012, 0.115), 0, -0.408, 0.088, 0.34), strapCol, 0.8, 1.02)
  return { thigh, shin }
}

// ---------- Shared rig & locomotion ----------
export interface NpcMotion { speed: number; grounded: boolean; vy: number; yawRate: number; t: number }
export interface NpcRig {
  id: string
  root: THREE.Group; body: THREE.Group; pelvis: THREE.Group; torso: THREE.Group; head: THREE.Group
  armL: { sh: THREE.Group; el: THREE.Group }; armR: { sh: THREE.Group; el: THREE.Group }
  legL: { hip: THREE.Group; knee: THREE.Group }; legR: { hip: THREE.Group; knee: THREE.Group }
  extra?: THREE.Group; mats?: THREE.Material[]
  phaseOffset: number; phase: number; land: number; air: number; turn: number
  animate: (r: NpcRig, t: number) => void
}

function makeRig(
  id: string,
  parts: { pelvis?: Bucket; torso: Bucket; head: Bucket; armLSh?: Bucket; armLEl?: Bucket; armRSh?: Bucket; armREl?: Bucket; thigh?: Bucket; shin?: Bucket; extra?: Bucket },
  cfg: { pelvisY?: number; torsoY?: number; headY?: number; shX?: number; shY?: number; elY?: number; hipX?: number; hipY?: number; kneeY?: number; extraPos?: [number, number, number]; extraParent?: 'body' | 'torso' | 'head' | 'pelvis'; phaseOffset: number; animate: (r: NpcRig, t: number) => void },
): NpcRig {
  const mats = getNpcMaterials()
  const grp = (parent: THREE.Object3D, x: number, y: number, z: number, b?: Bucket) => {
    const o = new THREE.Group(); o.position.set(x, y, z)
    if (b) {
      for (const k of MAT_KEYS) {
        if (!b[k].length) continue
        const m = new THREE.Mesh(mergeGeometries(b[k], false)!, mats[k])
        m.castShadow = m.receiveShadow = true
        o.add(m)
      }
    }
    parent.add(o)
    return o
  }
  const root = new THREE.Group(), body = grp(root, 0, 0, 0)
  const pelvis = grp(body, 0, cfg.pelvisY ?? 0.92, 0, parts.pelvis)
  const torso = grp(body, 0, cfg.torsoY ?? 0.94, 0, parts.torso)
  const head = grp(torso, 0, cfg.headY ?? 0.54, 0, parts.head)
  const shX = cfg.shX ?? 0.22, shY = cfg.shY ?? 0.4, elY = cfg.elY ?? -0.27
  const armL = { sh: grp(torso, shX, shY, 0, parts.armLSh), el: undefined as unknown as THREE.Group }
  armL.el = grp(armL.sh, 0, elY, 0, parts.armLEl)
  const armR = { sh: grp(torso, -shX, shY, 0, parts.armRSh), el: undefined as unknown as THREE.Group }
  armR.el = grp(armR.sh, 0, elY, 0, parts.armREl)
  const hipX = cfg.hipX ?? 0.095, hipY = cfg.hipY ?? 0.88, kneeY = cfg.kneeY ?? -0.44
  const makeLeg = (s: number) => {
    const hip = grp(body, s * hipX, hipY, 0, parts.thigh)
    return { hip, knee: grp(hip, 0, kneeY, 0, parts.shin) }
  }
  let extra: THREE.Group | undefined
  if (parts.extra) {
    const parent = cfg.extraParent === 'head' ? head : cfg.extraParent === 'pelvis' ? pelvis : cfg.extraParent === 'body' ? body : torso
    const [ex, ey, ez] = cfg.extraPos ?? [0, 0, 0]
    extra = grp(parent, ex, ey, ez, parts.extra)
  }
  return { id, root, body, pelvis, torso, head, armL, armR, legL: makeLeg(1), legR: makeLeg(-1), extra, phaseOffset: cfg.phaseOffset, phase: 0, land: 0, air: 0, turn: 0, animate: cfg.animate }
}

export function isolateNpcMaterials(r: NpcRig) {
  const map = new Map<THREE.Material, THREE.Material>(), list: THREE.Material[] = []
  r.root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.material instanceof THREE.Material) {
      let c = map.get(obj.material)
      if (!c) { c = obj.material.clone(); c.onBeforeCompile = obj.material.onBeforeCompile; c.customProgramCacheKey = obj.material.customProgramCacheKey; map.set(obj.material, c); list.push(c) }
      obj.material = c
    }
  })
  r.mats = list
  return r
}

export function setNpcHidden(r: NpcRig, hidden: boolean) {
  if (!r.mats) return
  if (r.mats[0]?.colorWrite === hidden) for (const m of r.mats) { m.colorWrite = !hidden; m.depthWrite = !hidden }
}

const lerp = (a: number, b: number, k: number) => a + (b - a) * k
export function animateNpcMotion(r: NpcRig, s: NpcMotion, dt: number) {
  const k = (rate: number) => 1 - Math.exp(-rate * dt)
  const runW = THREE.MathUtils.smoothstep(s.speed, 2.3, 4.4)
  const stride = lerp(1.42, 2.45, runW)
  if (s.grounded) r.phase += (s.speed / stride) * Math.PI * 2 * dt
  const moveW = THREE.MathUtils.smoothstep(s.speed, 0.05, 0.85)
  r.air = lerp(r.air, s.grounded ? 0 : 1, k(s.grounded ? 18 : 10))
  r.land *= Math.exp(-dt * 6)
  r.turn = lerp(r.turn, THREE.MathUtils.clamp(-s.yawRate * 0.032 * Math.min(s.speed, 5), -0.2, 0.2), k(6))

  r.body.position.set(0, 0, 0); r.body.rotation.set(0, 0, 0); r.pelvis.rotation.set(0, 0, 0)
  r.torso.rotation.set(0, 0, 0); r.torso.scale.set(1, 1, 1); r.head.rotation.set(0, 0, 0)
  r.armL.sh.rotation.set(0, 0, 0); r.armL.el.rotation.set(0, 0, 0)
  r.armR.sh.rotation.set(0, 0, 0); r.armR.el.rotation.set(0, 0, 0)
  r.legL.hip.rotation.set(0, 0, 0); r.legL.knee.rotation.set(0, 0, 0)
  r.legR.hip.rotation.set(0, 0, 0); r.legR.knee.rotation.set(0, 0, 0)

  r.animate(r, s.t + r.phaseOffset)

  const ph = r.phase, sn = Math.sin(ph)
  const thighA = lerp(0.4, 0.82, runW) * moveW, kneeA = lerp(0.7, 1.4, runW) * moveW, armA = lerp(0.32, 0.72, runW) * moveW
  const bob = lerp(0.028, 0.068, runW) * moveW, lean = lerp(0.05, 0.26, runW) * moveW, twist = lerp(0.07, 0.13, runW) * moveW
  const legPose = (l: { hip: THREE.Group; knee: THREE.Group }, p: number) => {
    const sp = Math.sin(p), cp = Math.cos(p)
    l.hip.rotation.x = lerp(l.hip.rotation.x, -thighA * sp, moveW)
    l.knee.rotation.x = lerp(l.knee.rotation.x, 0.05 + kneeA * Math.max(0, Math.cos(p - 0.35)) * (0.55 + 0.45 * Math.max(0, cp)), moveW)
  }
  legPose(r.legL, ph); legPose(r.legR, ph + Math.PI)

  if (moveW > 0.01) {
    r.body.position.y = lerp(r.body.position.y, -bob * (1 - Math.cos(2 * ph)) * 0.5, moveW) - r.land * 0.22
    r.body.rotation.z = lerp(r.body.rotation.z, r.turn, moveW)
    r.torso.rotation.x = lerp(r.torso.rotation.x, lean, moveW) + r.land * 0.35
    r.torso.rotation.y = lerp(r.torso.rotation.y, twist * sn, moveW)
    r.pelvis.rotation.y = -twist * 0.48 * sn * moveW
    r.head.rotation.y = lerp(r.head.rotation.y, -twist * sn * 0.75, moveW)
    r.head.rotation.x = lerp(r.head.rotation.x, -lean * 0.5, moveW)
    const keepsProps = r.id === 'musician' || r.id === 'caretaker'
    if (!keepsProps) {
      r.armL.sh.rotation.x = lerp(r.armL.sh.rotation.x, armA * sn, moveW)
      r.armL.el.rotation.x = lerp(r.armL.el.rotation.x, -(0.22 + 0.75 * runW), moveW)
      const keepRight = r.id === 'oldMaster' || r.id === 'mountainKeeper'
      r.armR.sh.rotation.x = lerp(r.armR.sh.rotation.x, keepRight ? -0.35 - armA * 0.22 * sn : -armA * sn, moveW)
      r.armR.el.rotation.x = lerp(r.armR.el.rotation.x, keepRight ? -0.6 : -(0.22 + 0.75 * runW), moveW)
    }
  } else {
    r.body.position.y -= r.land * 0.22; r.torso.rotation.x += r.land * 0.35
  }
  if (r.air > 0.01) {
    const fall = THREE.MathUtils.smoothstep(-s.vy, -1, 5), a = r.air
    r.legL.hip.rotation.x = lerp(r.legL.hip.rotation.x, lerp(-0.7, -0.3, fall), a)
    r.legR.hip.rotation.x = lerp(r.legR.hip.rotation.x, lerp(-0.15, 0.1, fall), a)
    r.legL.knee.rotation.x = lerp(r.legL.knee.rotation.x, lerp(1.15, 0.45, fall), a)
    r.legR.knee.rotation.x = lerp(r.legR.knee.rotation.x, lerp(0.55, 0.35, fall), a)
    r.armR.sh.rotation.z = lerp(r.armR.sh.rotation.z, lerp(-0.3, -0.65, fall), a)
    r.armL.sh.rotation.z = lerp(r.armL.sh.rotation.z, lerp(0.25, 0.55, fall), a)
  }
  if (r.land > 0.01) for (const l of [r.legL, r.legR]) { l.hip.rotation.x -= r.land * 0.75; l.knee.rotation.x += r.land * 1.3 }
}

// =================================================================================================
// 1. GRAND MANSION — THE OLD MASTER (slender stooped elder, flowing white haori, long white beard, gnarled staff)
// =================================================================================================
export function buildOldMaster(): NpcRig {
  const pelvis = bucket(), torso = bucket(), head = bucket(), extra = bucket()
  const { thigh, shin } = buildLegParts('#e5e0d4', '#f2eee4', '#a89262', '#8f7236', 'wide')
  const armLSh = sleevePocket(0.32, 0.068, 0.118, 0.2, '#f1ede4', '#c5a14a')
  const armRSh = sleevePocket(0.32, 0.068, 0.118, 0.2, '#f1ede4', '#c5a14a')
  const armLEl = bucket(), armREl = bucket()

  // Flowing pleated white/ivory robes + split open cream outer haori drape panels (completely unique cloak silhouette!)
  put(pelvis, 'fabric', tf(pleated(0.19, 0.3, 0.66, 12, 0.022, 0.84), 0, 0.04, 0), '#e8e3d6', 0.76, 1.0)
  put(pelvis, 'fabric', tf(pleated(0.22, 0.34, 0.72, 9, 0.02, 0.88, Math.PI * 1.45, Math.PI), 0, 0.06, -0.02), '#dcd6c6', 0.74, 0.98)
  put(pelvis, 'fabric', tf(new THREE.CylinderGeometry(0.188, 0.198, 0.13, 18), 0, 0.06, 0, 0, 0, 0, 1.05, 1, 0.78), '#d6cdb9', 0.78, 1.02)
  put(pelvis, 'fabric', tf(new THREE.TorusGeometry(0.2, 0.011, 6, 20), 0, 0.06, 0, Math.PI / 2, 0, 0, 1.05, 0.79, 1), '#c5a14a', 0.88, 1.12)
  // wooden prayer beads hanging gently at left hip
  for (let i = 0; i < 8; i++) put(pelvis, 'leather', tf(new THREE.SphereGeometry(0.015, 6, 5), 0.19, 0.02 - i * 0.026, 0.08 + Math.sin(i * 0.5) * 0.02), i % 3 === 0 ? '#c5a14a' : '#6b4728', 0.8, 1.04)

  // Slender noble upper robes + wide open layered white haori shoulders
  put(torso, 'fabric', tf(new THREE.CylinderGeometry(0.172, 0.158, 0.43, 16), 0, 0.23, 0, 0, 0, 0, 1.06, 1, 0.74), '#f4f1ea', 0.82, 1.02)
  put(torso, 'fabric', tf(new THREE.SphereGeometry(0.18, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), 0, 0.42, 0, 0, 0, 0, 1.16, 0.42, 0.76), '#e4dfd2', 0.82, 1.0)
  addCollar(torso, '#fbf9f4', '#e8e3d6', '#c5a14a', 0.39, 0.125)
  put(torso, 'fabric', tf(new THREE.TorusGeometry(0.115, 0.024, 6, 18), 0, 0.43, -0.01, Math.PI / 2 - 0.1, 0, 0, 1.18, 1.0, 0.88), '#d6d0c0', 0.8, 1.0)
  put(torso, 'skin', tf(new THREE.CylinderGeometry(0.05, 0.058, 0.12, 10), 0, 0.5, 0.008), '#c79b78', 0.8, 0.96)

  // Genuinely elderly face + wrinkles + huge drooping white brows + very long silver-white beard + flowing back hair!
  addHead(head, '#cba07c', '#a67b5c', '#e8e6e0', { jaw: 0.38, width: 0.86, browThick: 0.014, browTilt: -0.04, eyeSize: 0.022, smile: true, wrinkles: true })
  put(head, 'skin', tf(new THREE.SphereGeometry(0.106, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.58), 0, 0.108, -0.006, -0.35, 0, 0, 0.9, 1.02, 0.98), '#dedcd6', 0.8, 1.0)
  put(head, 'skin', tf(ribbon(0.16, 0.18, 0.42, 0.06, 0.022, 8), 0, 0.06, -0.095), '#dfddd7', 0.82, 1.04) // flowing long white hair!
  put(head, 'skin', tf(new THREE.CylinderGeometry(0.02, 0.025, 0.085, 8), 0, 0.2, -0.035, Math.PI / 2 - 0.28), '#e6e4de', 0.84, 1.04)
  put(head, 'fabric', tf(new THREE.TorusGeometry(0.022, 0.005, 5, 12), 0, 0.19, -0.02, Math.PI / 2 - 0.28), '#c5a14a', 0.88, 1.1)
  // long sculpted multi-tier flowing white beard!
  put(head, 'skin', tf(new THREE.ConeGeometry(0.072, 0.34, 12), 0, -0.125, 0.092, 0.22, 0, Math.PI), '#efede8', 0.84, 1.06)
  for (const s of [-1, 1]) {
    put(head, 'skin', tf(new THREE.ConeGeometry(0.026, 0.2, 8), s * 0.044, -0.055, 0.086, 0.16, 0, Math.PI + s * 0.12), '#e8e6e0', 0.82, 1.04)
    put(head, 'skin', tf(new THREE.BoxGeometry(0.046, 0.012, 0.014), s * 0.03, 0.046, 0.106, 0, s * 0.2, s * -0.34), '#eceae5', 0.84, 1.04)
  }

  for (const [el, curl] of [[armLEl, 0.22], [armREl, 0.5]] as const) {
    put(el, 'skin', tf(new THREE.CylinderGeometry(0.032, 0.028, 0.21, 8), 0, -0.105, 0), '#cba07c', 0.82, 0.98)
    addHand(el, '#cba07c', '#a67b5c', -0.235, curl)
  }
  // Gnarled crooked tall walking staff (NO katana — pure master sage silhouette!)
  const staffCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.02, 0.55, 0.01), new THREE.Vector3(-0.02, 1.15, -0.01),
    new THREE.Vector3(0.04, 1.62, 0.02), new THREE.Vector3(0.11, 1.84, 0.05), new THREE.Vector3(0.04, 1.94, 0.02),
  ])
  put(extra, 'leather', new THREE.TubeGeometry(staffCurve, 20, 0.024, 8, false), '#5c3c24', 0.74, 1.04)
  put(extra, 'metal', tf(new THREE.SphereGeometry(0.036, 8, 6), 0.04, 1.94, 0.02), '#c5a14a', 0.88, 1.15)
  put(extra, 'fabric', tf(new THREE.CylinderGeometry(0.026, 0.026, 0.08, 8), 0.02, 1.56, 0.01), '#ece8df', 0.82, 1.02)

  return makeRig('oldMaster', { pelvis, torso, head, thigh, shin, armLSh, armLEl, armRSh, armREl, extra }, {
    extraParent: 'body', extraPos: [-0.36, 0.0, 0.26], phaseOffset: 0.4,
    animate: (r, t) => {
      const b = Math.sin(t * 1.1)
      r.torso.scale.set(1 + b * 0.009, 1 + b * 0.011, 1 + b * 0.009)
      r.torso.rotation.x = 0.09 + b * 0.012 // dignified elder stoop
      r.head.rotation.y = Math.sin(t * 0.28) * 0.22
      r.head.rotation.x = -0.04 + Math.sin(t * 0.22 + 1) * 0.04
      r.armR.sh.rotation.x = -0.36 + b * 0.014; r.armR.sh.rotation.z = -0.18; r.armR.el.rotation.x = -0.58
      r.armL.sh.rotation.x = 0.14; r.armL.sh.rotation.z = 0.16; r.armL.el.rotation.x = -1.04
      if (r.extra) r.extra.rotation.z = Math.sin(t * 0.55) * 0.018
    },
  })
}

// =================================================================================================
// 2. SAMURAI TRAINING ISLAND — THE ROGUE NINJA (sleek fitted shinobi, hood + scarf mask, dual short blades)
// =================================================================================================
export function buildRogueNinja(): NpcRig {
  const pelvis = bucket(), torso = bucket(), head = bucket(), extra = bucket()
  const { thigh, shin } = buildLegParts('#171a22', '#13151b', '#2b1e16', '#7d1b24', 'fitted', '#382419')
  const armLSh = bucket(), armLEl = bucket(), armRSh = bucket(), armREl = bucket()

  // Sleek tapered waist belt with pouches & leather thigh strap (NO flared hakama skirt!)
  put(pelvis, 'fabric', tf(new THREE.CylinderGeometry(0.162, 0.168, 0.105, 16), 0, 0.04, 0, 0, 0, 0, 1.04, 1, 0.74), '#721820', 0.72, 1.02)
  put(pelvis, 'leather', tf(new THREE.TorusGeometry(0.17, 0.012, 6, 18), 0, 0.04, 0, Math.PI / 2, 0, 0, 1.04, 0.74, 1), '#352216', 0.74, 0.98)
  for (const s of [-1, 1]) put(pelvis, 'leather', tf(new THREE.BoxGeometry(0.052, 0.09, 0.072), s * 0.18, -0.01, 0.02), '#482f1f', 0.76, 1.0)
  // asymmetrical ninja side-tab cloth flap on left hip only
  put(pelvis, 'fabric', tf(ribbon(0.15, 0.12, 0.34, 0.04, 0.012, 6), 0.17, 0.0, 0, 0, Math.PI / 2, 0.08), '#1c2029', 0.72, 0.96)

  // Lean V-tapered shinobi torso + asymmetrical crimson shoulder wrap + crossed leather harness
  put(torso, 'fabric', tf(new THREE.CylinderGeometry(0.172, 0.14, 0.43, 14), 0, 0.23, 0, 0, 0, 0, 1.04, 1, 0.7), '#1b1f28', 0.72, 0.96)
  put(torso, 'leather', tf(new THREE.BoxGeometry(0.24, 0.2, 0.19), 0, 0.3, 0.01), '#282c36', 0.76, 1.04)
  put(torso, 'leather', tf(new THREE.BoxGeometry(0.036, 0.4, 0.018), -0.02, 0.27, 0.114, 0, 0, 0.56), '#4c3120', 0.76, 1.0)
  put(torso, 'fabric', tf(new THREE.BoxGeometry(0.14, 0.16, 0.18), -0.15, 0.38, 0.0, 0, 0, 0.4), '#7d1b24', 0.76, 1.04) // asymmetrical crimson shoulder scarf drape!
  put(torso, 'fabric', tf(new THREE.TorusGeometry(0.105, 0.034, 8, 18), 0, 0.45, 0, Math.PI / 2 - 0.1, 0, 0, 1.15, 1.02, 0.9), '#7d1b24', 0.74, 1.06)
  // diagonal sheathed ninjatō across the back + second short blade held in hand
  addSheathedBlade(torso, 0.07, 0.34, -0.145, Math.PI * 0.42, 0.0, 0.54, 0.19, '#121318', '#7d1b24', '#8f6c38', -0.56)
  put(torso, 'skin', tf(new THREE.CylinderGeometry(0.05, 0.056, 0.12, 10), 0, 0.5, 0.004), '#c99874', 0.8, 0.96)

  // Sleek fitted hood + crimson face mask + sharp exposed eyes + iron headband plate (NO helmet!)
  addHead(head, '#cc9b76', '#a47758', '#151211', { jaw: 0.36, browTilt: 0.26, eyeSize: 0.025, maskCol: '#721820' })
  put(head, 'fabric', tf(new THREE.SphereGeometry(0.114, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), 0, 0.106, -0.006, -0.22, 0, 0, 0.93, 1.06, 1.04), '#171a22', 0.72, 0.96)
  put(head, 'metal', tf(new THREE.BoxGeometry(0.105, 0.024, 0.014), 0, 0.145, 0.098, -0.14), '#59606c', 0.84, 1.12)
  for (const s of [-1, 1]) put(head, 'skin', tf(new THREE.ConeGeometry(0.022, 0.08, 5), s * 0.088, 0.11, 0.04, 0.25, 0, s * 0.45), '#171412', 0.7, 0.9)

  // Long dramatic twin trailing crimson shinobi scarf tails
  put(extra, 'fabric', tf(ribbon(0.058, 0.082, 0.68, 0.16, 0.036, 11), 0.03, 0, 0, 0, 0.08, 0.08), '#7d1b24', 0.74, 1.06)
  put(extra, 'fabric', tf(ribbon(0.044, 0.062, 0.54, 0.13, -0.03, 10), -0.028, 0, -0.01, 0, -0.1, -0.1), '#4d1016', 0.72, 1.02)

  // Sleek fitted wrapped sleeves + forearm bracers + bare reverse-grip short blade in right hand
  for (const [sh, el] of [[armLSh, armLEl], [armRSh, armREl]]) {
    put(sh, 'fabric', tf(new THREE.SphereGeometry(0.058, 10, 6), 0, 0, 0), '#1b1f28', 0.78, 0.96)
    put(sh, 'fabric', tf(new THREE.CylinderGeometry(0.052, 0.046, 0.28, 10), 0, -0.14, 0), '#1b1f28', 0.72, 0.95)
    put(el, 'leather', tf(new THREE.CylinderGeometry(0.043, 0.033, 0.23, 10), 0, -0.11, 0), '#282c36', 0.76, 1.02)
    for (const wy of [-0.07, -0.19]) put(el, 'fabric', tf(new THREE.TorusGeometry(0.04, 0.006, 5, 12), 0, wy, 0, Math.PI / 2), '#7d1b24', 0.8, 1.04)
    addHand(el, '#cc9b76', '#a47758', -0.245, 0.45)
  }
  put(armREl, 'metal', tf(new THREE.BoxGeometry(0.009, 0.026, 0.52), 0.01, -0.265, -0.24, 0.08), '#d6dee6', 0.9, 1.15)
  put(armREl, 'metal', tf(new THREE.CylinderGeometry(0.032, 0.032, 0.009, 10), 0.01, -0.255, 0.02, Math.PI / 2), '#8f6c38', 0.85, 1.1)
  put(armREl, 'fabric', tf(new THREE.CylinderGeometry(0.014, 0.014, 0.16, 8), 0.01, -0.25, 0.1, Math.PI / 2), '#7d1b24', 0.78, 1.02)

  return makeRig('rogueNinja', { pelvis, torso, head, thigh, shin, armLSh, armLEl, armRSh, armREl, extra }, {
    extraParent: 'torso', extraPos: [0, 0.44, -0.14], shX: 0.205, phaseOffset: 1.7,
    animate: (r, t) => {
      const b = Math.sin(t * 2.2)
      r.body.position.y = -0.06 + b * 0.008 // low poised crouched shinobi stance
      r.torso.rotation.x = 0.16 + b * 0.014
      r.head.rotation.y = Math.sin(t * 0.58) * 0.34
      r.head.rotation.x = -0.08
      r.armR.sh.rotation.x = -0.22; r.armR.sh.rotation.z = -0.24; r.armR.el.rotation.x = -0.68
      r.armL.sh.rotation.x = 0.2; r.armL.sh.rotation.z = 0.24; r.armL.el.rotation.x = -0.96
      if (r.extra) r.extra.rotation.x = 0.42 + Math.sin(t * 3.8) * 0.13
    },
  })
}

// =================================================================================================
// 3. ORIGINAL RESIDENTIAL VILLAGE — THE ORDINARY VILLAGER (casual hanten coat, short hair, messenger bag)
// =================================================================================================
export function buildResident(): NpcRig {
  const pelvis = bucket(), torso = bucket(), head = bucket()
  const { thigh, shin } = buildLegParts('#6c6458', '#e5dfd2', '#a89060', '#5a422c', 'wide')
  const armLSh = bucket(), armLEl = bucket(), armRSh = bucket(), armREl = bucket()

  // Simple everyday beige loose trousers + muted olive fabric waist belt + cloth pouch
  put(pelvis, 'fabric', tf(pleated(0.188, 0.265, 0.44, 10, 0.014, 0.85), 0, 0.04, 0), '#7a7060', 0.74, 0.98)
  put(pelvis, 'fabric', tf(new THREE.CylinderGeometry(0.188, 0.194, 0.115, 16), 0, 0.06, 0, 0, 0, 0, 1.05, 1, 0.78), '#5f5236', 0.76, 1.0)
  put(pelvis, 'fabric', tf(new THREE.BoxGeometry(0.12, 0.075, 0.048), 0, 0.06, -0.168), '#4d422c', 0.76, 0.98)
  // Crossbody everyday leather/canvas messenger bag with wooden scroll peeking out!
  put(pelvis, 'leather', tf(new THREE.BoxGeometry(0.095, 0.21, 0.23), 0.225, -0.05, 0.02, 0, 0, -0.06), '#855a37', 0.78, 1.02)
  put(pelvis, 'fabric', tf(new THREE.BoxGeometry(0.102, 0.08, 0.24), 0.228, 0.032, 0.02, 0, 0, -0.06), '#c9bc9f', 0.84, 1.02)
  put(pelvis, 'leather', tf(new THREE.CylinderGeometry(0.02, 0.02, 0.22, 8), 0.235, 0.07, -0.04, 0.4, 0, -0.2), '#d8caa6', 0.86, 1.04)

  // Everyday muted-blue kimono topped with a casual open earthy-brown hanten short coat!
  put(torso, 'fabric', tf(new THREE.CylinderGeometry(0.182, 0.17, 0.42, 16), 0, 0.23, 0, 0, 0, 0, 1.05, 1, 0.76), '#465e78', 0.78, 1.0)
  put(torso, 'fabric', tf(pleated(0.202, 0.225, 0.42, 8, 0.012, 0.84, Math.PI * 1.4, Math.PI), 0, 0.42, -0.01), '#705840', 0.76, 1.0) // casual hanten coat!
  put(torso, 'fabric', tf(new THREE.SphereGeometry(0.19, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), 0, 0.42, 0, 0, 0, 0, 1.14, 0.42, 0.76), '#705840', 0.8, 1.0)
  addCollar(torso, '#ede6d8', '#3c5269', '#d6c8ad', 0.39, 0.128)
  put(torso, 'leather', tf(new THREE.BoxGeometry(0.034, 0.45, 0.016), 0.04, 0.25, 0.132, 0, 0, -0.6), '#5c3c24', 0.76, 0.98)
  put(torso, 'leather', tf(new THREE.BoxGeometry(0.034, 0.45, 0.016), 0.04, 0.25, -0.132, 0, 0, -0.6), '#5c3c24', 0.76, 0.98)
  put(torso, 'skin', tf(new THREE.CylinderGeometry(0.054, 0.062, 0.12, 10), 0, 0.5, 0.004), '#d2a27c', 0.8, 0.96)

  // Friendly clean-shaven everyday face + SHORT natural textured townsman hair (NO topknot!)
  addHead(head, '#d6a680', '#b28462', '#261e1a', { jaw: 0.26, browTilt: -0.02, smile: true, cheeks: '#d49a86', mouthCol: '#9e6850' })
  put(head, 'skin', tf(new THREE.SphereGeometry(0.108, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.58), 0, 0.108, -0.004, -0.25, 0, 0, 0.92, 1.04, 1.0), '#261e1a', 0.74, 0.96)
  // soft casual hair fringe & nape volume
  put(head, 'skin', tf(new THREE.BoxGeometry(0.13, 0.036, 0.032), 0.01, 0.158, 0.095, 0.2, 0, -0.1), '#261e1a', 0.76, 0.98)
  put(head, 'skin', tf(new THREE.CylinderGeometry(0.068, 0.052, 0.075, 10), 0, 0.055, -0.068, 0.2), '#261e1a', 0.74, 0.94)

  // Rolled-up casual work sleeves (forearms clearly exposed!)
  for (const [sh, el] of [[armLSh, armLEl], [armRSh, armREl]]) {
    put(sh, 'fabric', tf(new THREE.SphereGeometry(0.064, 10, 6), 0, 0, 0), '#705840', 0.8, 1.0)
    put(sh, 'fabric', tf(new THREE.CylinderGeometry(0.062, 0.074, 0.24, 10, 1, true), 0, -0.12, 0), '#705840', 0.76, 0.98)
    put(sh, 'fabric', tf(new THREE.TorusGeometry(0.062, 0.014, 6, 12), 0, -0.23, 0, Math.PI / 2), '#ede6d8', 0.86, 1.02)
    put(el, 'skin', tf(new THREE.CylinderGeometry(0.035, 0.031, 0.22, 8), 0, -0.11, 0), '#d6a680', 0.82, 0.98)
    addHand(el, '#d6a680', '#b28462', -0.245, 0.22)
  }

  return makeRig('resident', { pelvis, torso, head, thigh, shin, armLSh, armLEl, armRSh, armREl }, {
    phaseOffset: 2.8,
    animate: (r, t) => {
      const b = Math.sin(t * 1.4)
      r.torso.scale.set(1 + b * 0.008, 1 + b * 0.01, 1 + b * 0.008)
      r.head.rotation.y = Math.sin(t * 0.36) * 0.32
      r.head.rotation.x = Math.sin(t * 0.27) * 0.05
      r.armL.sh.rotation.z = 0.12 + b * 0.015; r.armL.el.rotation.x = -0.32
      r.armR.sh.rotation.z = -0.12 - b * 0.015; r.armR.el.rotation.x = -0.28
    },
  })
}

// =================================================================================================
// 4. GREAT TREE VILLAGE — THE PLAYFUL WANDERER (youthful, balloon pants, asymmetrical teal/mustard, oversized hat & pack!)
// =================================================================================================
export function buildPlayfulWanderer(): NpcRig {
  const pelvis = bucket(), torso = bucket(), head = bucket(), extra = bucket()
  const { thigh, shin } = buildLegParts('#264c56', '#f2eadb', '#6d472c', '#df764d', 'balloon', '#6d472c')
  const armLSh = bucket(), armLEl = bucket(), armRSh = bucket(), armREl = bucket()

  // Layered asymmetrical waist sashes in mustard, coral & teal + dangling brass bell!
  put(pelvis, 'fabric', tf(new THREE.CylinderGeometry(0.176, 0.188, 0.13, 16), 0, 0.05, 0, 0, 0, 0, 1.06, 1, 0.78), '#dca034', 0.8, 1.08)
  put(pelvis, 'fabric', tf(ribbon(0.18, 0.22, 0.34, 0.04, 0.015, 6), -0.1, 0.01, 0.15, -0.16, -0.3, 0.22), '#1e8a8a', 0.82, 1.08)
  put(pelvis, 'fabric', tf(ribbon(0.14, 0.16, 0.28, 0.03, -0.012, 6), 0.12, 0.01, 0.14, -0.14, 0.28, -0.18), '#e06c4e', 0.84, 1.08)
  put(pelvis, 'metal', tf(new THREE.SphereGeometry(0.028, 8, 6), 0.15, -0.04, 0.15), '#f0c450', 0.92, 1.18)

  // Cropped asymmetrical teal & mustard-yellow jacket over cream shirt + oversized coral neck scarf!
  put(torso, 'fabric', tf(new THREE.CylinderGeometry(0.168, 0.152, 0.38, 14), 0, 0.22, 0, 0, 0, 0, 1.04, 1, 0.74), '#f4ede0', 0.84, 1.04)
  put(torso, 'fabric', tf(new THREE.BoxGeometry(0.2, 0.34, 0.25), 0.09, 0.23, 0.0, 0, 0, -0.06), '#1e8a8a', 0.8, 1.08)
  put(torso, 'fabric', tf(new THREE.BoxGeometry(0.2, 0.3, 0.26), -0.09, 0.25, 0.0, 0, 0, 0.08), '#dca034', 0.82, 1.08)
  put(torso, 'fabric', tf(new THREE.TorusGeometry(0.118, 0.042, 8, 18), 0, 0.41, 0, Math.PI / 2 - 0.12, 0, 0, 1.18, 1.05, 0.92), '#e06246', 0.82, 1.1)
  // Chunky wooden explorer backpack + rolled sage bedroll + gourd flask + bamboo flute!
  put(torso, 'leather', tf(new THREE.BoxGeometry(0.29, 0.34, 0.17), 0, 0.26, -0.2), '#7d5430', 0.78, 1.04)
  put(torso, 'fabric', tf(new THREE.CylinderGeometry(0.068, 0.068, 0.34, 10), 0, 0.47, -0.21, 0, 0, Math.PI / 2), '#6f9c5c', 0.82, 1.06)
  put(torso, 'leather', tf(new THREE.SphereGeometry(0.05, 8, 6), 0.17, 0.19, -0.2, 0, 0, 0, 0.9, 1.28, 0.9), '#cf9642', 0.86, 1.08)
  put(torso, 'leather', tf(new THREE.CylinderGeometry(0.015, 0.015, 0.42, 8), -0.17, 0.36, -0.21, 0, 0, -0.35), '#d4b472', 0.86, 1.08) // bamboo flute!
  put(torso, 'skin', tf(new THREE.CylinderGeometry(0.052, 0.058, 0.1, 10), 0, 0.46, 0.004), '#e2ae88', 0.86, 1.0)

  // Youthful expressive face (larger lively eyes, warm rosy cheeks) + spiky auburn hair + HUGE jaunty tilted sandogasa hat!
  addHead(head, '#e4b089', '#bc8864', '#4a291c', { jaw: 0.24, width: 0.92, height: 1.08, browTilt: -0.06, eyeSize: 0.03, smile: true, cheeks: '#e89684', mouthCol: '#b06452' })
  put(head, 'skin', tf(new THREE.SphereGeometry(0.11, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), 0, 0.105, -0.004, -0.28, 0, 0, 0.95, 1.02, 1.0), '#4a291c', 0.78, 1.0)
  for (const s of [-1, 1]) {
    put(head, 'skin', tf(new THREE.ConeGeometry(0.028, 0.125, 5), s * 0.098, 0.072, 0.025, 0.2, 0, s * 0.28), '#4a291c', 0.78, 1.0)
    put(head, 'skin', tf(new THREE.ConeGeometry(0.022, 0.09, 5), s * 0.06, 0.15, 0.095, 0.5, 0, s * 0.2), '#4a291c', 0.8, 1.02)
  }
  // oversized jaunty tilted traveller hat with turquoise band & hanging gold bead tassel
  put(head, 'leather', tf(new THREE.ConeGeometry(0.35, 0.15, 18), 0, 0.245, -0.02, -0.26, 0, 0.16), '#d6b66c', 0.84, 1.1)
  put(head, 'fabric', tf(new THREE.TorusGeometry(0.135, 0.017, 5, 16), 0, 0.21, -0.01, Math.PI / 2 - 0.26, 0, 0.16), '#1e8a8a', 0.84, 1.08)
  put(head, 'metal', tf(new THREE.SphereGeometry(0.02, 7, 5), 0.31, 0.16, 0.04), '#f0c450', 0.92, 1.18)

  put(extra, 'fabric', tf(ribbon(0.056, 0.078, 0.54, 0.16, 0.036), 0.024, 0, 0, 0, 0.1, 0.08), '#e06246', 0.82, 1.1)
  put(extra, 'fabric', tf(ribbon(0.04, 0.058, 0.4, 0.12, -0.028), -0.024, 0, -0.008, 0, -0.08, -0.1), '#dca034', 0.84, 1.08)

  // Asymmetrical sleeves: LEFT long flared teal pocket sleeve, RIGHT short rolled cream sleeve + coral wrist wrap
  put(armLSh, 'fabric', tf(new THREE.SphereGeometry(0.06, 10, 6), 0, 0, 0), '#1e8a8a', 0.8, 1.04)
  put(armLSh, 'fabric', tf(new THREE.CylinderGeometry(0.058, 0.095, 0.28, 10, 1, true), 0, -0.14, 0), '#1e8a8a', 0.78, 1.04)
  put(armLEl, 'skin', tf(new THREE.CylinderGeometry(0.032, 0.028, 0.2, 8), 0, -0.1, 0), '#e4b089', 0.84, 1.0)
  addHand(armLEl, '#e4b089', '#bc8864', -0.22, 0.2)

  put(armRSh, 'fabric', tf(new THREE.SphereGeometry(0.06, 10, 6), 0, 0, 0), '#dca034', 0.82, 1.06)
  put(armRSh, 'fabric', tf(new THREE.CylinderGeometry(0.056, 0.068, 0.2, 10, 1, true), 0, -0.1, 0), '#f4ede0', 0.84, 1.04)
  put(armREl, 'skin', tf(new THREE.CylinderGeometry(0.032, 0.028, 0.2, 8), 0, -0.1, 0), '#e4b089', 0.84, 1.0)
  put(armREl, 'fabric', tf(new THREE.CylinderGeometry(0.036, 0.036, 0.045, 8), 0, -0.17, 0), '#e06246', 0.84, 1.08)
  addHand(armREl, '#e4b089', '#bc8864', -0.22, 0.25)

  const rig = makeRig('playfulWanderer', { pelvis, torso, head, thigh, shin, armLSh, armLEl, armRSh, armREl, extra }, {
    pelvisY: 0.86, torsoY: 0.87, headY: 0.49, shX: 0.2, shY: 0.36, elY: -0.24,
    extraParent: 'torso', extraPos: [0, 0.4, -0.14], phaseOffset: 0.9,
    animate: (r, t) => {
      const bounce = Math.abs(Math.sin(t * 2.3))
      r.body.position.y = bounce * 0.024
      r.torso.rotation.z = Math.sin(t * 1.15) * 0.05
      r.head.rotation.y = Math.sin(t * 0.65) * 0.32
      r.head.rotation.z = Math.sin(t * 1.15) * 0.08
      const wave = Math.max(0, Math.sin(t * 0.55 - 0.8))
      r.armR.sh.rotation.z = -0.2 - wave * 0.98
      r.armR.el.rotation.x = -0.35 - wave * 0.55
      r.armR.el.rotation.z = wave * Math.sin(t * 7.8) * 0.28
      r.armL.sh.rotation.z = 0.2; r.armL.el.rotation.x = -0.45
      if (r.extra) r.extra.rotation.x = 0.46 + Math.sin(t * 4.4) * 0.14 + bounce * 0.08
    },
  })
  rig.root.scale.setScalar(0.89) // unmistakably youthful compact proportions!
  return rig
}

// =================================================================================================
// 5. MOUNTAIN RIVER VILLAGE — THE MOUNTAIN KEEPER (broad rugged hermit, layered moss cloak, rugged beard & cedar staff)
// =================================================================================================
export function buildMountainKeeper(): NpcRig {
  const pelvis = bucket(), torso = bucket(), head = bucket(), extra = bucket()
  const { thigh, shin } = buildLegParts('#3c4532', '#dfd8c7', '#4e3b26', '#7a623c', 'wide', '#5c462e')
  const armLSh = bucket(), armLEl = bucket(), armRSh = bucket(), armREl = bucket()

  put(pelvis, 'fabric', tf(pleated(0.205, 0.3, 0.58, 10, 0.02, 0.86), 0, 0.04, 0), '#4a5c42', 0.72, 0.96)
  put(pelvis, 'fabric', tf(new THREE.CylinderGeometry(0.204, 0.212, 0.135, 16), 0, 0.06, 0, 0, 0, 0, 1.08, 1, 0.79), '#5e4630', 0.76, 1.0)
  // coiled hemp mountain climbing rope + leather travel satchel at left hip!
  put(pelvis, 'leather', tf(new THREE.TorusGeometry(0.082, 0.018, 6, 14), 0.23, 0.01, -0.02, 0, Math.PI / 2), '#b89f6e', 0.8, 1.02)
  put(pelvis, 'leather', tf(new THREE.BoxGeometry(0.09, 0.18, 0.18), -0.225, -0.04, -0.02), '#523824', 0.76, 0.98)

  // Broad-shouldered forest-green robes + heavy layered mossy/straw traveller's shoulder cape (mino-inspired!)
  put(torso, 'fabric', tf(new THREE.CylinderGeometry(0.206, 0.182, 0.45, 16), 0, 0.23, 0, 0, 0, 0, 1.1, 1, 0.78), '#4d6044', 0.76, 0.98)
  addCollar(torso, '#e2dac9', '#3a4a33', '#7a5d3b', 0.4, 0.136)
  // dramatic broad layered mountain traveller cape wrapping shoulders & back
  put(torso, 'leather', tf(new THREE.CylinderGeometry(0.145, 0.34, 0.3, 18, 1, true), 0, 0.34, -0.02, 0, 0, 0, 1.08, 1, 0.92), '#7a6846', 0.76, 1.0)
  put(torso, 'fabric', tf(new THREE.CylinderGeometry(0.16, 0.36, 0.14, 18, 1, true), 0, 0.24, -0.02, 0, 0, 0, 1.08, 1, 0.92), '#485a3f', 0.74, 0.98)
  // thick wooden prayer beads (juzu) across chest
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2
    put(torso, 'leather', tf(new THREE.SphereGeometry(0.019, 7, 5), Math.sin(a) * 0.118, 0.33 - Math.cos(a) * 0.088, 0.155 + Math.cos(a) * 0.02), i % 3 === 0 ? '#b2863e' : '#5e3c24', 0.8, 1.04)
  }
  put(torso, 'skin', tf(new THREE.CylinderGeometry(0.06, 0.068, 0.12, 10), 0, 0.51, 0.004), '#c49470', 0.8, 0.96)

  // Mature rugged weathered face + medium-length shaggy dark-and-grey hair + thick trimmed beard!
  addHead(head, '#c69570', '#a07554', '#403d3a', { jaw: 0.22, width: 0.94, browThick: 0.012, browTilt: 0.06, mouthCol: '#8c5e44' })
  put(head, 'skin', tf(new THREE.SphereGeometry(0.109, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.56), 0, 0.108, -0.006, -0.28, 0, 0, 0.95, 1.04, 1.02), '#33302d', 0.74, 0.96)
  // shaggy medium-length hair falling around neck + grey temple streaks + hemp headband
  put(head, 'skin', tf(ribbon(0.18, 0.21, 0.24, 0.04, 0.018, 6), 0, 0.07, -0.098), '#3b3835', 0.74, 0.96)
  for (const s of [-1, 1]) put(head, 'skin', tf(new THREE.BoxGeometry(0.024, 0.12, 0.028), s * 0.094, 0.07, 0.015), '#8c8882', 0.78, 0.98)
  put(head, 'leather', tf(new THREE.TorusGeometry(0.112, 0.013, 5, 16), 0, 0.132, 0, Math.PI / 2 - 0.16, 0, 0, 0.94, 1.02, 1), '#8c744e', 0.8, 1.02)
  put(head, 'skin', tf(new THREE.ConeGeometry(0.072, 0.145, 10), 0, -0.018, 0.088, 0.24, 0, Math.PI), '#4a4642', 0.76, 0.98)

  for (const [sh, el, side] of [[armLSh, armLEl, 1], [armRSh, armREl, -1]] as const) {
    put(sh, 'fabric', tf(new THREE.SphereGeometry(0.074, 10, 6), 0, 0, 0), '#4d6044', 0.8, 0.98)
    put(sh, 'fabric', tf(new THREE.CylinderGeometry(0.068, 0.086, 0.29, 12, 1, true), 0, -0.14, 0), '#4d6044', 0.74, 0.96)
    put(el, 'leather', tf(new THREE.CylinderGeometry(0.044, 0.036, 0.22, 8), 0, -0.11, 0), '#624730', 0.76, 0.98)
    addHand(el, '#c69570', '#a07554', -0.24, side < 0 ? 0.5 : 0.25)
  }
  // Tall sturdy mountain cedar walking staff + ringed brass finial + hanging charm!
  put(extra, 'leather', tf(new THREE.CylinderGeometry(0.024, 0.028, 1.78, 8), 0, 0.89, 0), '#4f3522', 0.74, 1.0)
  put(extra, 'metal', tf(new THREE.TorusGeometry(0.088, 0.013, 7, 18), 0, 1.85, 0), '#b48d44', 0.88, 1.15)
  for (const s of [-1, 1]) put(extra, 'metal', tf(new THREE.TorusGeometry(0.028, 0.005, 5, 10), s * 0.074, 1.81, 0.01), '#d6b25e', 0.9, 1.15)

  const rig = makeRig('mountainKeeper', { pelvis, torso, head, thigh, shin, armLSh, armLEl, armRSh, armREl, extra }, {
    shX: 0.245, extraParent: 'body', extraPos: [-0.38, 0.0, 0.22], phaseOffset: 3.5,
    animate: (r, t) => {
      const b = Math.sin(t * 1.05)
      r.torso.scale.set(1 + b * 0.01, 1 + b * 0.012, 1 + b * 0.01)
      r.torso.rotation.x = 0.04 + b * 0.01
      r.head.rotation.y = Math.sin(t * 0.24) * 0.18
      r.armR.sh.rotation.x = -0.34; r.armR.sh.rotation.z = -0.2; r.armR.el.rotation.x = -0.6
      r.armL.sh.rotation.x = 0.16; r.armL.sh.rotation.z = 0.18; r.armL.el.rotation.x = -0.94
      if (r.extra) r.extra.rotation.z = Math.sin(t * 0.55) * 0.016
    },
  })
  rig.root.scale.setScalar(1.04) // sturdy towering mountain wanderer!
  return rig
}

// =================================================================================================
// 6. TRADITIONAL HAMLET — THE VILLAGE CARETAKER (elderly woman, lavender/dusty-pink kimono, apron, kerchief bun & harvest basket!)
// =================================================================================================
export function buildCaretaker(): NpcRig {
  const pelvis = bucket(), torso = bucket(), head = bucket(), extra = bucket()
  const { thigh, shin } = buildLegParts('#7d6887', '#efe9dc', '#a89060', '#c27b88', 'skirt')
  const armLSh = bucket(), armLEl = bucket(), armRSh = bucket(), armREl = bucket()

  // Full floor-sweeping traditional women's kimono skirt in muted lavender & dusty-pink hem + wide cream apron!
  put(pelvis, 'fabric', tf(pleated(0.185, 0.305, 0.72, 12, 0.015, 0.88), 0, 0.05, 0), '#8c7498', 0.78, 1.02)
  put(pelvis, 'fabric', tf(new THREE.CylinderGeometry(0.295, 0.306, 0.085, 20, 1, true), 0, -0.62, 0, 0, 0, 0, 1, 1, 0.88), '#c78c98', 0.82, 1.06)
  // broad traditional cream-linen gardening apron (maedare) + small hand trowel tucked into sash!
  put(pelvis, 'fabric', tf(new THREE.BoxGeometry(0.29, 0.5, 0.036), 0, -0.18, 0.182, -0.12), '#efe6d5', 0.86, 1.04)
  put(pelvis, 'metal', tf(new THREE.BoxGeometry(0.03, 0.12, 0.01), -0.13, -0.02, 0.185, 0, 0, 0.25), '#b8bec6', 0.86, 1.1)
  put(pelvis, 'fabric', tf(new THREE.CylinderGeometry(0.194, 0.205, 0.14, 18), 0, 0.06, 0, 0, 0, 0, 1.06, 1, 0.82), '#c78c98', 0.82, 1.06)
  // generous traditional rounded taiko-musubi obi bow on back!
  put(pelvis, 'fabric', tf(new THREE.BoxGeometry(0.2, 0.17, 0.085), 0, 0.06, -0.195), '#b87a87', 0.8, 1.04)
  put(pelvis, 'fabric', tf(new THREE.BoxGeometry(0.06, 0.19, 0.095), 0, 0.06, -0.205), '#efe6d5', 0.86, 1.02)

  // Soft narrower feminine shoulders, muted lavender kimono + cream apron chest bib + crimson work cords
  put(torso, 'fabric', tf(new THREE.CylinderGeometry(0.158, 0.165, 0.39, 14), 0, 0.21, 0, 0, 0, 0, 1.04, 1, 0.8), '#8c7498', 0.8, 1.02)
  put(torso, 'fabric', tf(new THREE.SphereGeometry(0.164, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), 0, 0.38, 0, 0, 0, 0, 1.1, 0.4, 0.78), '#8c7498', 0.84, 1.02)
  put(torso, 'fabric', tf(new THREE.BoxGeometry(0.18, 0.24, 0.025), 0, 0.24, 0.135), '#efe6d5', 0.86, 1.04) // apron chest bib!
  addCollar(torso, '#f5efe2', '#735e7e', '#c78c98', 0.35, 0.118)
  for (const s of [-1, 1]) put(torso, 'fabric', tf(new THREE.BoxGeometry(0.02, 0.38, 0.014), 0, 0.21, -0.138, 0, 0, s * 0.55), '#a84e58', 0.82, 1.04)
  put(torso, 'skin', tf(new THREE.CylinderGeometry(0.044, 0.052, 0.11, 10), 0, 0.45, 0.004), '#d2a688', 0.84, 0.98)

  // Distinctly feminine warm elderly face + grey hair bun wrapped in dusty-pink cloth kerchief + blossom pin!
  addHead(head, '#d8ac8e', '#b68a6e', '#cfccc8', { jaw: 0.36, width: 0.82, height: 1.06, browTilt: -0.06, browThick: 0.006, eyeSize: 0.024, smile: true, cheeks: '#de9692', mouthCol: '#aa6c66', wrinkles: true })
  put(head, 'skin', tf(new THREE.SphereGeometry(0.104, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.58), 0, 0.106, -0.006, -0.35, 0, 0, 0.9, 1.04, 1.02), '#d2cfcb', 0.8, 1.02)
  put(head, 'skin', tf(new THREE.SphereGeometry(0.062, 10, 8), 0, 0.09, -0.118), '#c7c4c0', 0.78, 1.0)
  // dusty-pink head kerchief band + flower hairpin
  put(head, 'fabric', tf(new THREE.TorusGeometry(0.108, 0.022, 6, 16, Math.PI * 1.4), 0, 0.135, -0.015, Math.PI / 2 - 0.35, 0, -Math.PI * 0.2, 0.92, 1.05, 1), '#d69ba6', 0.84, 1.08)
  put(head, 'fabric', tf(new THREE.SphereGeometry(0.024, 8, 6), 0.058, 0.112, -0.105), '#f5c2cd', 0.88, 1.1)

  for (const [sh, el] of [[armLSh, armLEl], [armRSh, armREl]]) {
    put(sh, 'fabric', tf(new THREE.SphereGeometry(0.056, 10, 6), 0, 0, 0), '#8c7498', 0.82, 1.02)
    put(sh, 'fabric', tf(new THREE.CylinderGeometry(0.054, 0.076, 0.24, 10, 1, true), 0, -0.12, 0), '#8c7498', 0.78, 1.0)
    put(el, 'skin', tf(new THREE.CylinderGeometry(0.03, 0.026, 0.2, 8), 0, -0.1, 0), '#d8ac8e', 0.84, 1.0)
    addHand(el, '#d8ac8e', '#b68a6e', -0.22, 0.3)
  }

  // Wide shallow woven bamboo gardening basket brimming with greens, daikon radish & pink blossoms!
  put(extra, 'leather', tf(new THREE.CylinderGeometry(0.195, 0.135, 0.14, 14, 1, true), 0, 0, 0), '#bc9656', 0.78, 1.04)
  put(extra, 'leather', tf(new THREE.CylinderGeometry(0.135, 0.135, 0.02, 12), 0, -0.065, 0), '#94723b', 0.76, 0.96)
  put(extra, 'leather', tf(new THREE.TorusGeometry(0.19, 0.015, 5, 16, Math.PI), 0, 0.07, 0), '#a07c44', 0.82, 1.06)
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2
    put(extra, 'fabric', tf(new THREE.SphereGeometry(0.06, 7, 5), Math.cos(a) * 0.085, 0.068, Math.sin(a) * 0.085, 0, 0, 0, 1.1, 0.72, 1.1), i % 2 ? '#5d9644' : '#79b252', 0.82, 1.06)
  }
  put(extra, 'fabric', tf(new THREE.CylinderGeometry(0.024, 0.012, 0.16, 7), -0.03, 0.1, 0.03, 0.4, 0, -0.8), '#f2ece0', 0.86, 1.06) // daikon radish!
  put(extra, 'fabric', tf(new THREE.SphereGeometry(0.036, 6, 5), 0.06, 0.1, 0.04), '#ef9fb2', 0.88, 1.1)

  const rig = makeRig('caretaker', { pelvis, torso, head, thigh, shin, armLSh, armLEl, armRSh, armREl, extra }, {
    pelvisY: 0.85, torsoY: 0.86, headY: 0.48, shX: 0.19, shY: 0.35, elY: -0.24,
    extraParent: 'torso', extraPos: [0.15, 0.15, 0.25], phaseOffset: 4.1,
    animate: (r, t) => {
      const b = Math.sin(t * 1.25)
      r.torso.rotation.x = 0.09 + b * 0.016
      r.torso.rotation.y = Math.sin(t * 0.45) * 0.08
      r.head.rotation.y = Math.sin(t * 0.38 + 0.5) * 0.18
      r.head.rotation.x = 0.08 + Math.sin(t * 0.9) * 0.04
      r.armL.sh.rotation.x = -0.35; r.armL.sh.rotation.z = 0.18; r.armL.el.rotation.x = -1.04
      r.armR.sh.rotation.x = -0.45 + Math.sin(t * 1.8) * 0.06; r.armR.sh.rotation.z = -0.3; r.armR.el.rotation.x = -0.92 + Math.sin(t * 1.8) * 0.12
    },
  })
  rig.root.scale.setScalar(0.88) // gentle shorter elderly female stature!
  return rig
}

// =================================================================================================
// 7. NATURAL SANCTUARY — THE WANDERING MUSICIAN (tall slender artist, sweeping sleeves, long hair & shamisen!)
// =================================================================================================
export function buildMusician(): NpcRig {
  const pelvis = bucket(), torso = bucket(), head = bucket(), extra = bucket()
  const { thigh, shin } = buildLegParts('#1f2c52', '#f2ede2', '#705032', '#bcc2cc', 'wide')
  const armLSh = sleevePocket(0.36, 0.06, 0.122, 0.24, '#22335e', '#c6ccd6')
  const armRSh = sleevePocket(0.36, 0.06, 0.122, 0.24, '#22335e', '#c6ccd6')
  const armLEl = bucket(), armREl = bucket()

  // Flowing navy/indigo kimono + cream under-hem + muted silver decorative sash & obi
  put(pelvis, 'fabric', tf(pleated(0.18, 0.295, 0.72, 12, 0.018, 0.85), 0, 0.04, 0), '#1f2e57', 0.74, 1.0)
  put(pelvis, 'fabric', tf(new THREE.CylinderGeometry(0.285, 0.296, 0.055, 20, 1, true), 0, -0.62, 0, 0, 0, 0, 1, 1, 0.85), '#c2c8d4', 0.84, 1.1)
  put(pelvis, 'fabric', tf(new THREE.CylinderGeometry(0.184, 0.192, 0.145, 18), 0, 0.06, 0, 0, 0, 0, 1.05, 1, 0.78), '#ece5d6', 0.84, 1.04)
  put(pelvis, 'fabric', tf(new THREE.TorusGeometry(0.195, 0.011, 6, 20), 0, 0.06, 0, Math.PI / 2, 0, 0, 1.05, 0.79, 1), '#aeb6c4', 0.88, 1.12)
  put(pelvis, 'fabric', tf(ribbon(0.12, 0.16, 0.42, 0.05, 0.018, 8), 0, 0.04, -0.185), '#2e4170', 0.76, 1.02)

  // Slender refined indigo & cream upper kimono + instrument carrying strap
  put(torso, 'fabric', tf(new THREE.CylinderGeometry(0.168, 0.155, 0.44, 16), 0, 0.23, 0, 0, 0, 0, 1.02, 1, 0.72), '#22335e', 0.78, 1.02)
  put(torso, 'fabric', tf(new THREE.SphereGeometry(0.174, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), 0, 0.43, 0, 0, 0, 0, 1.1, 0.42, 0.72), '#f2ece0', 0.86, 1.04)
  addCollar(torso, '#f7f2e6', '#1c2a4d', '#c2c8d4', 0.39, 0.12)
  put(torso, 'fabric', tf(new THREE.BoxGeometry(0.024, 0.42, 0.012), -0.02, 0.28, 0.126, 0, 0, -0.58), '#c2c8d4', 0.84, 1.06) // shamisen strap
  put(torso, 'skin', tf(new THREE.CylinderGeometry(0.048, 0.054, 0.13, 10), 0, 0.51, 0.004), '#dcb294', 0.84, 0.98)

  // Refined slender face + LONG straight flowing blue-black hair past mid-back + silver silk ribbon!
  addHead(head, '#deb496', '#ba9074', '#161b2a', { jaw: 0.34, width: 0.84, height: 1.1, browTilt: -0.03, browThick: 0.006, smile: true, mouthCol: '#aa6d62' })
  put(head, 'skin', tf(new THREE.SphereGeometry(0.105, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.58), 0, 0.108, -0.006, -0.35, 0, 0, 0.9, 1.04, 1.0), '#151a2b', 0.72, 0.96)
  put(head, 'skin', tf(ribbon(0.15, 0.19, 0.52, 0.05, 0.02, 9), 0, 0.07, -0.095), '#151a2b', 0.72, 0.98)
  for (const s of [-1, 1]) put(head, 'skin', tf(new THREE.BoxGeometry(0.02, 0.22, 0.024), s * 0.086, 0.01, 0.022), '#151a2b', 0.74, 0.96)
  put(head, 'fabric', tf(new THREE.TorusGeometry(0.042, 0.011, 5, 12), 0, 0.085, -0.106), '#c2c8d4', 0.88, 1.14)

  for (const el of [armLEl, armREl]) {
    put(el, 'skin', tf(new THREE.CylinderGeometry(0.031, 0.027, 0.21, 8), 0, -0.105, 0), '#deb496', 0.84, 0.98)
    addHand(el, '#deb496', '#ba9074', -0.23, 0.32)
  }
  put(armREl, 'leather', tf(new THREE.ConeGeometry(0.04, 0.13, 6), 0.01, -0.24, 0.058, Math.PI * 0.48, 0, 0, 1.0, 1, 0.25), '#efe8d8', 0.88, 1.06)

  // Showpiece procedural SHAMISEN (lacquered dō, cream drum skin, sao neck, curved tenjin headstock, 3 pegs, bridge & 3 taut strings!)
  const shWrap = (g: G) => tf(g, 0.02, 0.0, 0.0, 0.08, -0.14, 0.62)
  put(extra, 'lacquer', shWrap(tf(new THREE.BoxGeometry(0.22, 0.22, 0.092), -0.14, -0.02, 0)), '#382016', 0.78, 1.04)
  put(extra, 'fabric', shWrap(tf(new THREE.BoxGeometry(0.19, 0.19, 0.098), -0.14, -0.02, 0)), '#f2ecde', 0.86, 1.04)
  put(extra, 'lacquer', shWrap(tf(new THREE.BoxGeometry(0.72, 0.032, 0.028), 0.26, -0.02, 0)), '#281810', 0.78, 1.02)
  put(extra, 'lacquer', shWrap(tf(new THREE.BoxGeometry(0.14, 0.046, 0.03), 0.66, -0.035, 0, 0, 0, -0.35)), '#281810', 0.78, 1.02)
  for (let i = 0; i < 3; i++) put(extra, 'leather', shWrap(tf(new THREE.CylinderGeometry(0.0085, 0.006, 0.12, 6), 0.62 + i * 0.032, -0.02 - i * 0.01, i === 1 ? -0.048 : 0.048, Math.PI / 2)), '#ece4d4', 0.84, 1.04)
  put(extra, 'leather', shWrap(tf(new THREE.BoxGeometry(0.012, 0.058, 0.024), -0.15, -0.02, 0.054)), '#e8dfd0', 0.86, 1.06)
  for (let i = -1; i <= 1; i++) put(extra, 'metal', shWrap(tf(new THREE.BoxGeometry(0.8, 0.0032, 0.0032), 0.23, -0.02 + i * 0.009, 0.054)), '#e8e2ce', 0.92, 1.15)

  const rig = makeRig('musician', { pelvis, torso, head, thigh, shin, armLSh, armLEl, armRSh, armREl, extra }, {
    shX: 0.205, extraParent: 'torso', extraPos: [0.06, 0.18, 0.19], phaseOffset: 5.2,
    animate: (r, t) => {
      const sway = Math.sin(t * 1.15)
      r.torso.rotation.z = sway * 0.04
      r.torso.rotation.x = 0.05 + Math.sin(t * 2.3) * 0.014
      r.head.rotation.y = Math.sin(t * 0.55) * 0.18
      r.head.rotation.x = 0.1 + Math.sin(t * 2.3) * 0.045
      r.armL.sh.rotation.x = -0.38; r.armL.sh.rotation.z = 0.36; r.armL.el.rotation.x = -1.05 + Math.sin(t * 0.85) * 0.08
      const strum = Math.sin(t * 4.4) * Math.max(0.25, Math.sin(t * 0.7) * 0.5 + 0.5)
      r.armR.sh.rotation.x = -0.36; r.armR.sh.rotation.z = -0.26; r.armR.el.rotation.x = -1.08 + strum * 0.16
    },
  })
  rig.root.scale.setScalar(1.01)
  return rig
}
