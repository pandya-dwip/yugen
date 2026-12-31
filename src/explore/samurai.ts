// Playable Samurai character — richly layered Sengoku-period procedural armour, kimono/hakama,
// sculpted face + menpō + multi-tier kabuto, daishō (curved katana + sheathed saya + wakizashi),
// procedural PBR canvas maps (normal/roughness), baked vertex AO, and articulated secondary motion.
// Preserves the existing rig interface, gait phase, and controller integration.
import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { injectFog } from '../env/heightFog'
import { env } from '../env/environment'
import { fbm2, rng } from '../lib/noise'

// ---------- Palette (cohesive charcoal, dark crimson, antique gold, natural leather, bronze) ----------
const PAL = {
  // Armour lacquer
  lacquer: '#1e2027',
  lacquerMid: '#292c35',
  lacquerEdge: '#363945',
  lacquerRed: '#5d161d',
  lacquerRedDark: '#3f0e13',
  // Metals
  gold: '#c89b3c',
  goldBright: '#d9b458',
  bronze: '#8d683b',
  bronzeDark: '#5b4228',
  iron: '#454a54',
  steel: '#cfd6de',
  steelEdge: '#eef3f8',
  steelSpine: '#89939e',
  // Fabric
  kimono: '#202634',
  kimonoDeep: '#161b26',
  juban: '#dfd7c8',
  hakama: '#272a33',
  hakamaDeep: '#181a21',
  crimson: '#731b23',
  crimsonLit: '#90252f',
  crimsonDark: '#4a1016',
  cordGold: '#ad8232',
  tabi: '#dfd7c6',
  straw: '#9a8252',
  // Leather
  leather: '#4d3221',
  leatherDark: '#332014',
  leatherWarm: '#65422a',
  // Skin & Hair
  skin: '#d4a37d',
  skinShade: '#ae7f5e',
  hair: '#171412',
  eyeWhite: '#dcd6cb',
  eyeDark: '#161210',
  samegawa: '#d3cab7',
}

type G = THREE.BufferGeometry
type MatKey = 'lacquer' | 'metal' | 'fabric' | 'leather' | 'skin'
type Bucket = Record<MatKey, G[]>
const MAT_KEYS: MatKey[] = ['lacquer', 'metal', 'fabric', 'leather', 'skin']

const makeBucket = (): Bucket => ({ lacquer: [], metal: [], fabric: [], leather: [], skin: [] })

// ---------- Procedural seamless PBR textures (generated once, zero external assets) ----------
function makeCanvas(size = 256) {
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  return [c, c.getContext('2d')!] as const
}

function makeTex(c: HTMLCanvasElement, repeat = 1) {
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(repeat, repeat)
  t.anisotropy = 4
  return t
}

function tileNoise(size: number, seed: number, base: number, octaves: number) {
  const out = new Float32Array(size * size)
  const r = rng(seed)
  const lat: Float32Array[] = []
  for (let o = 0; o < octaves; o++) {
    const p = base << o
    const g = new Float32Array(p * p)
    for (let i = 0; i < g.length; i++) g[i] = r()
    lat.push(g)
  }
  const sm = (t: number) => t * t * (3 - 2 * t)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let v = 0, amp = 0.5, norm = 0
      for (let o = 0; o < octaves; o++) {
        const p = base << o, g = lat[o]
        const fx = (x / size) * p, fy = (y / size) * p
        const xi = Math.floor(fx), yi = Math.floor(fy)
        const u = sm(fx - xi), w = sm(fy - yi)
        const at = (a: number, b: number) => g[((b + p) % p) * p + ((a + p) % p)]
        const n = (at(xi, yi) * (1 - u) + at(xi + 1, yi) * u) * (1 - w) + (at(xi, yi + 1) * (1 - u) + at(xi + 1, yi + 1) * u) * w
        v += n * amp
        norm += amp
        amp *= 0.5
      }
      out[y * size + x] = v / norm
    }
  return out
}

function heightToNormal(h: Float32Array, size: number, strength: number, repeat = 1) {
  const [c, g] = makeCanvas(size)
  const img = g.createImageData(size, size)
  const at = (x: number, y: number) => h[((y + size) % size) * size + ((x + size) % size)]
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength
      const len = Math.hypot(dx, dy, 1)
      const i = (y * size + x) * 4
      img.data[i] = ((-dx / len) * 0.5 + 0.5) * 255
      img.data[i + 1] = ((-dy / len) * 0.5 + 0.5) * 255
      img.data[i + 2] = ((1 / len) * 0.5 + 0.5) * 255
      img.data[i + 3] = 255
    }
  g.putImageData(img, 0, 0)
  return makeTex(c, repeat)
}

function heightToRoughness(h: Float32Array, size: number, lo: number, hi: number, repeat = 1) {
  const [c, g] = makeCanvas(size)
  const img = g.createImageData(size, size)
  for (let i = 0; i < h.length; i++) {
    const v = Math.max(0, Math.min(255, (lo + (hi - lo) * h[i]) * 255))
    const p = i * 4
    img.data[p] = img.data[p + 1] = img.data[p + 2] = v
    img.data[p + 3] = 255
  }
  g.putImageData(img, 0, 0)
  return makeTex(c, repeat)
}

interface SamuraiTextures {
  fabricN: THREE.CanvasTexture; fabricR: THREE.CanvasTexture
  lacquerN: THREE.CanvasTexture; lacquerR: THREE.CanvasTexture
  leatherN: THREE.CanvasTexture; leatherR: THREE.CanvasTexture
  metalN: THREE.CanvasTexture; metalR: THREE.CanvasTexture
}

let texCache: SamuraiTextures | undefined
function getTextures(): SamuraiTextures {
  if (texCache) return texCache
  const S = 128

  // 1. Diagonal twill silk/cotton weave
  const fabH = new Float32Array(S * S)
  const fabMicro = tileNoise(S, 11, 16, 2)
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const warp = Math.sin((x / S) * Math.PI * 2 * 32) * 0.5 + 0.5
      const weft = Math.sin((y / S) * Math.PI * 2 * 32) * 0.5 + 0.5
      const twill = ((x + y) % 8) < 4 ? warp : weft
      const slub = Math.sin(((y / S) * 12 + fbm2(x * 0.05, y * 0.05, 2) * 0.4) * Math.PI * 2) * 0.12
      fabH[y * S + x] = twill * 0.65 + fabMicro[y * S + x] * 0.25 + slub + 0.1
    }

  // 2. Subtle hammered / brushed urushi lacquer
  const lacH = tileNoise(S, 23, 8, 4)
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const brush = Math.sin((y / S) * Math.PI * 2 * 40 + lacH[y * S + x] * 2) * 0.06
      lacH[y * S + x] = lacH[y * S + x] * 0.8 + brush + 0.1
    }

  // 3. Pebbled natural leather grain
  const leaBase = tileNoise(S, 37, 16, 3)
  const leaCell = tileNoise(S, 41, 32, 2)
  const leaH = leaBase.map((v, i) => v * 0.45 + Math.pow(leaCell[i], 0.65) * 0.55)

  // 4. Fine brushed antique metal
  const metBase = tileNoise(S, 53, 8, 3)
  const metH = new Float32Array(S * S)
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const streak = Math.sin((y / S) * Math.PI * 2 * 64 + metBase[y * S + x] * 1.4) * 0.18
      metH[y * S + x] = metBase[y * S + x] * 0.55 + streak + 0.25
    }

  texCache = {
    fabricN: heightToNormal(fabH, S, 2.2, 2),
    fabricR: heightToRoughness(fabH, S, 0.78, 0.96, 2),
    lacquerN: heightToNormal(lacH, S, 1.3, 1.5),
    lacquerR: heightToRoughness(lacH, S, 0.28, 0.48, 1.5),
    leatherN: heightToNormal(leaH, S, 3.0, 2),
    leatherR: heightToRoughness(leaH, S, 0.56, 0.82, 2),
    metalN: heightToNormal(metH, S, 1.6, 1.5),
    metalR: heightToRoughness(metH, S, 0.18, 0.38, 1.5),
  }
  return texCache
}

// ---------- Material builder (shared fog + sky/lantern rim light for night readability) ----------
interface SamuraiMats {
  lacquer: THREE.MeshPhysicalMaterial
  metal: THREE.MeshStandardMaterial
  fabric: THREE.MeshStandardMaterial
  leather: THREE.MeshStandardMaterial
  skin: THREE.MeshStandardMaterial
  all: THREE.Material[]
  uRim: { value: THREE.Color }
}

function patchRim(mat: THREE.Material, uRim: { value: THREE.Color }, strength: number, key: string) {
  mat.onBeforeCompile = (s) => {
    injectFog(s)
    s.uniforms.uRim = uRim
    s.uniforms.uRimStr = { value: strength }
    s.fragmentShader =
      'uniform vec3 uRim;\nuniform float uRimStr;\n' +
      s.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float rimF = 1.0 - saturate(dot(normalize(vViewPosition), normal));
        totalEmissiveRadiance += uRim * (rimF * rimF * rimF * uRimStr);`,
      )
  }
  mat.customProgramCacheKey = () => key
}

function createMaterials(): SamuraiMats {
  const tx = getTextures()
  const uRim = { value: new THREE.Color() }

  const lacquer = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 0.44,
    metalness: 0.28,
    clearcoat: 0.68,
    clearcoatRoughness: 0.24,
    normalMap: tx.lacquerN,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughnessMap: tx.lacquerR,
    side: THREE.DoubleSide,
  })
  const metal = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.28,
    metalness: 0.88,
    normalMap: tx.metalN,
    normalScale: new THREE.Vector2(0.22, 0.22),
    roughnessMap: tx.metalR,
    side: THREE.DoubleSide,
  })
  const fabric = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.02,
    normalMap: tx.fabricN,
    normalScale: new THREE.Vector2(0.38, 0.38),
    roughnessMap: tx.fabricR,
    side: THREE.DoubleSide,
  })
  const leather = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.7,
    metalness: 0.06,
    normalMap: tx.leatherN,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughnessMap: tx.leatherR,
    side: THREE.DoubleSide,
  })
  const skin = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.62,
    metalness: 0.02,
  })

  patchRim(lacquer, uRim, 1.15, 'samurai-rim-lacquer')
  patchRim(metal, uRim, 1.25, 'samurai-rim-metal')
  patchRim(fabric, uRim, 0.95, 'samurai-rim-fabric')
  patchRim(leather, uRim, 0.85, 'samurai-rim-leather')
  patchRim(skin, uRim, 0.7, 'samurai-rim-skin')

  return { lacquer, metal, fabric, leather, skin, all: [lacquer, metal, fabric, leather, skin], uRim }
}

// ---------- Geometry utilities (normalized attributes, AO vertex coloring, custom builders) ----------
const _cA = new THREE.Color()
const _cB = new THREE.Color()
const _m4 = new THREE.Matrix4()
const _v3 = new THREE.Vector3()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()

/** Ensure non-indexed geometry with position, normal, uv, and vertex color (with vertical AO gradient). */
function prepGeo(g: G, color: string, aoBot = 1, aoTop = 1, tintTop?: string): G {
  const geo = g.index ? g.toNonIndexed() : g
  if (!geo.attributes.normal) geo.computeVertexNormals()
  const pos = geo.attributes.position as THREE.BufferAttribute
  if (!geo.attributes.uv) {
    const uv = new Float32Array(pos.count * 2)
    for (let i = 0; i < pos.count; i++) {
      uv[i * 2] = pos.getX(i) * 3.0 + pos.getZ(i) * 2.0
      uv[i * 2 + 1] = pos.getY(i) * 3.0
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  }
  geo.computeBoundingBox()
  const bb = geo.boundingBox!
  const span = Math.max(1e-4, bb.max.y - bb.min.y)
  const cols = new Float32Array(pos.count * 3)
  _cA.set(color)
  _cB.set(tintTop ?? color)
  const nrm = geo.attributes.normal as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const t = Math.max(0, Math.min(1, (pos.getY(i) - bb.min.y) / span))
    const ao = aoBot + (aoTop - aoBot) * t
    // slight top-vs-underside shading cue baked into vertex color
    const ny = nrm.getY(i)
    const upAO = 0.88 + Math.max(-0.15, Math.min(0.14, ny * 0.14))
    const k = ao * upAO
    cols[i * 3] = (_cA.r + (_cB.r - _cA.r) * t) * k
    cols[i * 3 + 1] = (_cA.g + (_cB.g - _cA.g) * t) * k
    cols[i * 3 + 2] = (_cA.b + (_cB.b - _cA.b) * t) * k
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3))
  return geo
}

function tf(g: G, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx): G {
  _m4.compose(_v3.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), new THREE.Vector3(sx, sy, sz))
  return g.applyMatrix4(_m4)
}

function push(b: Bucket, mat: MatKey, g: G, color: string, aoBot = 0.9, aoTop = 1.0, tintTop?: string) {
  b[mat].push(prepGeo(g, color, aoBot, aoTop, tintTop))
}

function smoothGeo(g: G) {
  g.deleteAttribute('normal')
  const m = mergeVertices(g, 1e-4)
  m.computeVertexNormals()
  return m
}

/**
 * Watertight curved arc-plate (for kabuto shikoro, dō tiers, sode, kusazuri, suneate, yodarekake).
 * Centered along angle `centerA` (0 = +z front, Math.PI = -z back, +Math.PI/2 = +x left).
 */
function curvedPlate(
  arcRad: number,
  centerA: number,
  rTop: number,
  rBot: number,
  h: number,
  thick: number,
  segs = 14,
  ovalZ = 1,
  bulge = 0,
): G {
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  const cols = segs + 1
  const addQuad = (a: number, b: number, c: number, d: number) => idx.push(a, b, c, a, c, d)

  // 4 rings: outer top (0), outer bot (1), inner bot (2), inner top (3)
  const rings = [
    { y: h * 0.5, r: rTop, off: thick * 0.5, v: 0 },
    { y: -h * 0.5, r: rBot, off: thick * 0.5, v: 1 },
    { y: -h * 0.5, r: rBot, off: -thick * 0.5, v: 1 },
    { y: h * 0.5, r: rTop, off: -thick * 0.5, v: 0 },
  ]
  for (let ri = 0; ri < 4; ri++) {
    const rg = rings[ri]
    for (let i = 0; i <= segs; i++) {
      const u = i / segs
      const a = centerA + (u - 0.5) * arcRad
      const arch = bulge * Math.sin(u * Math.PI)
      const rad = rg.r + rg.off + arch
      pos.push(Math.sin(a) * rad, rg.y, Math.cos(a) * rad * ovalZ)
      uv.push(u * Math.max(0.5, arcRad * 0.7), rg.v * Math.max(0.25, h * 3))
    }
  }
  const off = (r: number, i: number) => r * cols + i
  for (let i = 0; i < segs; i++) {
    addQuad(off(0, i), off(1, i), off(1, i + 1), off(0, i + 1)) // outer
    addQuad(off(2, i), off(3, i), off(3, i + 1), off(2, i + 1)) // inner
    addQuad(off(3, i), off(0, i), off(0, i + 1), off(3, i + 1)) // top bevel
    addQuad(off(1, i), off(2, i), off(2, i + 1), off(1, i + 1)) // bottom bevel
  }
  // end caps
  addQuad(off(0, 0), off(3, 0), off(2, 0), off(1, 0))
  addQuad(off(0, segs), off(1, segs), off(2, segs), off(3, segs))

  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/**
 * Watertight flat-ish arched plate (used for sode shields and kusazuri hanging tassets).
 * Spans local X `[-wTop/2, wTop/2]` -> `[-wBot/2, wBot/2]`, vertical Y `[0, -h]`, curving around Z.
 */
function archPanel(wTop: number, wBot: number, h: number, thick: number, curveZ: number, segs = 6): G {
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  const cols = segs + 1
  const addQuad = (a: number, b: number, c: number, d: number) => idx.push(a, b, c, a, c, d)

  const rings = [
    { y: 0, w: wTop, zOff: thick * 0.5, v: 0 },
    { y: -h, w: wBot, zOff: thick * 0.5, v: 1 },
    { y: -h, w: wBot, zOff: -thick * 0.5, v: 1 },
    { y: 0, w: wTop, zOff: -thick * 0.5, v: 0 },
  ]
  for (let r = 0; r < 4; r++) {
    const rg = rings[r]
    for (let i = 0; i <= segs; i++) {
      const u = i / segs
      const t = u * 2 - 1
      const z = curveZ * (1 - t * t) + rg.zOff
      pos.push(t * rg.w * 0.5, rg.y, z)
      uv.push(u, rg.v * 0.4)
    }
  }
  const off = (r: number, i: number) => r * cols + i
  for (let i = 0; i < segs; i++) {
    addQuad(off(0, i), off(1, i), off(1, i + 1), off(0, i + 1)) // front
    addQuad(off(2, i), off(3, i), off(3, i + 1), off(2, i + 1)) // back
    addQuad(off(3, i), off(0, i), off(0, i + 1), off(3, i + 1)) // top
    addQuad(off(1, i), off(2, i), off(2, i + 1), off(1, i + 1)) // bot
  }
  addQuad(off(0, 0), off(3, 0), off(2, 0), off(1, 0))
  addQuad(off(0, segs), off(1, segs), off(2, segs), off(3, segs))

  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/**
 * Multi-tier lamellar plate shield with crimson odoshi lacing cords and gold bottom trim.
 * Used for both sode (shoulder armour) and kusazuri (skirt tassets). Local Y goes from 0 downward.
 */
function addLamellarPanel(
  b: Bucket,
  tiers: number,
  wTop: number,
  wBot: number,
  totalH: number,
  curveZ: number,
  lacingCols: number,
  drop: number,
  ry = 0,
  rx = 0,
  x = 0,
  y = 0,
  z = 0,
  capGold = true,
  accentRed = false,
) {
  const tierH = totalH / tiers
  const overlap = tierH * 0.28
  const wrap = (g: G) => tf(g, x, y, z, rx, ry, 0)

  for (let i = 0; i < tiers; i++) {
    const t0 = i / tiers
    const t1 = (i + 1) / tiers
    const wt = wTop + (wBot - wTop) * t0
    const wb = wTop + (wBot - wTop) * t1
    const py = -i * tierH
    const pz = i * drop
    const isLast = i === tiers - 1
    const col = i === 0 && accentRed ? PAL.lacquerRed : isLast ? PAL.lacquerMid : PAL.lacquer
    const ao = 0.78 + (1 - t0) * 0.14
    push(b, 'lacquer', wrap(tf(archPanel(wt, wb, tierH + overlap, 0.017, curveZ, 6), 0, py, pz, -0.05)), col, ao * 0.85, ao + 0.12)

    // gold trim strip along bottom edge of bottom tier (and top cap plate)
    if (isLast) {
      push(b, 'metal', wrap(tf(archPanel(wb * 0.99, wb * 1.01, 0.016, 0.02, curveZ, 6), 0, py - tierH - overlap * 0.5 + 0.008, pz + 0.003, -0.05)), PAL.gold, 0.85, 1.08)
    } else if (i === 0 && capGold) {
      push(b, 'metal', wrap(tf(archPanel(wt * 1.01, wt * 1.01, 0.014, 0.021, curveZ, 6), 0, py + 0.004, pz + 0.002)), PAL.gold, 0.9, 1.1)
    }

    // crimson odoshi lacing cords bridging each overlapping plate row
    if (i < tiers - 1) {
      const laceW = Math.min(0.018, (wb / (lacingCols + 1)) * 0.42)
      for (let c = 0; c < lacingCols; c++) {
        const u = lacingCols === 1 ? 0 : (c / (lacingCols - 1)) * 2 - 1
        const lx = u * wb * 0.37
        const lz = curveZ * (1 - u * u * 0.7) + pz + 0.012
        const lc = c === 0 || c === lacingCols - 1 ? PAL.crimsonLit : PAL.crimson
        push(
          b,
          'fabric',
          wrap(tf(new THREE.BoxGeometry(laceW, tierH * 0.92, 0.01), lx, py - tierH * 0.72, lz, -0.08)),
          lc,
          0.78,
          1.05,
        )
      }
    }
  }
  // leather backing suspension straps
  for (const s of [-0.3, 0.3]) {
    push(b, 'leather', wrap(tf(new THREE.BoxGeometry(0.022, totalH * 0.92, 0.008), s * wTop, -totalH * 0.48, -0.012)), PAL.leatherDark, 0.7, 0.85)
  }
}

/** Sculpted pleated hakama cloth tube with real triangular folds around the entire circumference. */
function pleatedTube(rTop: number, rBot: number, h: number, pleats: number, depth: number, ovalZ = 0.88): G {
  const segs = pleats * 4
  const rows = 4
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  for (let r = 0; r <= rows; r++) {
    const v = r / rows
    const y = -v * h
    const baseR = rTop + (rBot - rTop) * Math.pow(v, 0.88)
    const pleatScale = 0.45 + 0.55 * v
    for (let i = 0; i <= segs; i++) {
      const u = i / segs
      const a = u * Math.PI * 2
      const ph = ((i % 4) / 4) * Math.PI * 2
      // crisp knife-pleat fold profile
      const fold = Math.sin(ph) * depth * pleatScale + Math.cos(ph * 2) * depth * 0.16 * pleatScale
      const rad = baseR + fold
      pos.push(Math.sin(a) * rad, y, Math.cos(a) * rad * ovalZ)
      uv.push(u * 2.5, v * 1.4)
    }
  }
  const cols = segs + 1
  for (let r = 0; r < rows; r++)
    for (let i = 0; i < segs; i++) {
      const a = r * cols + i, b = a + cols
      idx.push(a, b, a + 1, b, b + 1, a + 1)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/**
 * Curved hanging silk ribbon with thickness (used for flowing waist sash tails and kabuto ribbons).
 * Local Y extends from 0 down to `-len`.
 */
function ribbonStrip(wTop: number, wBot: number, len: number, curveBack: number, waveAmp: number, segs = 10, thick = 0.008): G {
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  const cols = 3
  const rows = segs + 1
  // front + back faces with tiny ridge down the middle
  for (let side = 0; side < 2; side++) {
    const zSign = side === 0 ? 1 : -1
    for (let r = 0; r <= segs; r++) {
      const v = r / segs
      const w = wTop + (wBot - wTop) * v
      const y = -v * len
      const zMid = -curveBack * Math.pow(v, 1.45) + Math.sin(v * Math.PI * 2.1) * waveAmp * v
      for (let c = 0; c < cols; c++) {
        const u = c / (cols - 1)
        const x = (u - 0.5) * w
        const pleat = c === 1 ? thick * 0.65 * zSign : 0
        pos.push(x, y, zMid + zSign * thick * 0.5 + pleat)
        uv.push(u * 0.5, v * 1.8)
      }
    }
    const base = side * rows * cols
    for (let r = 0; r < segs; r++)
      for (let c = 0; c < cols - 1; c++) {
        const a = base + r * cols + c, b = a + cols
        if (side === 0) idx.push(a, b, a + 1, b, b + 1, a + 1)
        else idx.push(a, a + 1, b, b, a + 1, b + 1)
      }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/**
 * Custom BufferGeometry for an authentic curved katana blade (shinogi-zukuri cross-section).
 * Extends along local +Z from 0 (habaki collar) to `len` (sharp kissaki tip), curving UP along +Y (sori).
 */
function katanaBladeGeo(len: number, baseW: number, tipW: number, thick: number, sori: number): G {
  const segs = 16
  // Cross section around each station: 0=edge(+y sharp), 1=shinogi+x, 2=mune+x(back), 3=mune-x, 4=shinogi-x
  const pos: number[] = []
  const uv: number[] = []
  const cols: number[] = []
  const idx: number[] = []
  const edgeC = new THREE.Color(PAL.steelEdge)
  const midC = new THREE.Color(PAL.steel)
  const spineC = new THREE.Color(PAL.steelSpine)

  const ringPts = 5
  for (let i = 0; i <= segs; i++) {
    const t = i / segs
    const z = t * len
    const kissaki = t > 0.88 ? (t - 0.88) / 0.12 : 0
    const w = (baseW + (tipW - baseW) * t) * (1 - Math.pow(kissaki, 1.8) * 0.92)
    const th = thick * (1 - t * 0.35) * (1 - kissaki * 0.85)
    // graceful upward curve (sori)
    const cy = sori * t * t
    const pts: Array<[number, number, number, THREE.Color]> = [
      [0, cy + w * 0.56, z, edgeC], // sharp cutting edge (ha) facing +y
      [th * 0.52, cy - w * 0.08, z, midC], // right shinogi ridge
      [th * 0.34, cy - w * 0.48, z, spineC], // right mune spine
      [-th * 0.34, cy - w * 0.48, z, spineC], // left mune spine
      [-th * 0.52, cy - w * 0.08, z, midC], // left shinogi ridge
    ]
    for (let k = 0; k < ringPts; k++) {
      pos.push(pts[k][0], pts[k][1], pts[k][2])
      uv.push(k / (ringPts - 1), t * 2)
      cols.push(pts[k][3].r, pts[k][3].g, pts[k][3].b)
    }
  }
  for (let i = 0; i < segs; i++)
    for (let k = 0; k < ringPts; k++) {
      const k2 = (k + 1) % ringPts
      const a = i * ringPts + k, b = i * ringPts + k2
      const c = (i + 1) * ringPts + k, d = (i + 1) * ringPts + k2
      idx.push(a, c, b, b, c, d)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3))
  g.setIndex(idx)
  const ni = g.toNonIndexed()
  ni.computeVertexNormals()
  return ni
}

/** Curved flattened-oval tube along +Z with upward sori curve (for saya scabbard and curved tsuka hilt). */
function curvedOvalTube(z0: number, z1: number, rx0: number, ry0: number, rx1: number, ry1: number, sori: number, segs = 12, radial = 10): G {
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  const len = z1 - z0
  for (let i = 0; i <= segs; i++) {
    const t = i / segs
    const z = z0 + len * t
    const rx = rx0 + (rx1 - rx0) * t
    const ry = ry0 + (ry1 - ry0) * t
    const normZ = z / Math.max(0.01, Math.abs(len))
    const cy = sori * normZ * normZ
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2
      pos.push(Math.cos(a) * rx, cy + Math.sin(a) * ry, z)
      uv.push(j / radial, t * 2.5)
    }
  }
  const cols = radial + 1
  for (let i = 0; i < segs; i++)
    for (let j = 0; j < radial; j++) {
      const a = i * cols + j, b = a + cols
      idx.push(a, a + 1, b, b, a + 1, b + 1)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** Sculpted tsuba (hand guard) with raised gold outer rim and recessed dark iron/bronze center disk. */
function addTsuba(b: Bucket, wrap: (g: G) => G, r = 0.045) {
  // outer raised gold mimi rim
  push(b, 'metal', wrap(tf(new THREE.TorusGeometry(r, 0.0068, 8, 22), 0, 0, 0, 0, 0, 0, 0.92, 1.08, 1)), PAL.gold, 0.86, 1.12)
  // recessed dark bronze disk
  push(b, 'metal', wrap(tf(new THREE.CylinderGeometry(r * 0.95, r * 0.95, 0.0065, 20), 0, 0, 0, Math.PI / 2, 0, 0, 0.92, 1, 1.08)), PAL.bronzeDark, 0.72, 0.96)
  // subtle sukashi cutout accent studs on four quadrants
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4
    push(b, 'metal', wrap(tf(new THREE.SphereGeometry(0.0055, 6, 5), Math.cos(a) * r * 0.56, Math.sin(a) * r * 0.64, 0)), PAL.goldBright, 0.9, 1.1)
  }
}

/** Wrapped tsuka hilt with pale samegawa ray-skin core and raised crimson diamond tsuka-ito wrapping. */
function addTsuka(b: Bucket, wrap: (g: G) => G, len: number, sori: number) {
  // fuchi collar behind tsuba
  push(b, 'metal', wrap(tf(new THREE.CylinderGeometry(0.017, 0.018, 0.022, 12), 0, 0, -0.014, Math.PI / 2, 0, 0, 0.78, 1, 1.18)), PAL.bronze, 0.8, 1.08)
  // core samegawa (slightly curved backward along -z)
  push(b, 'leather', wrap(curvedOvalTube(-0.022, -len, 0.013, 0.019, 0.0115, 0.0175, sori * 0.45, 8, 10)), PAL.samegawa, 0.88, 1.02)
  // crisscrossing crimson silk tsuka-ito diamond bindings
  const bands = Math.max(6, Math.round(len / 0.026))
  for (let i = 0; i < bands; i++) {
    const t = (i + 0.5) / bands
    const z = -0.028 - t * (len - 0.044)
    const cy = sori * 0.45 * (z / len) * (z / len)
    for (const s of [-1, 1]) {
      push(
        b,
        'fabric',
        wrap(tf(new THREE.BoxGeometry(0.031, 0.011, 0.014), 0, cy, z, 0, 0, s * 0.65)),
        i % 2 === 0 ? PAL.crimson : PAL.crimsonDark,
        0.78,
        1.05,
      )
    }
  }
  // menuki gold ornament peeking under the wrap
  push(b, 'metal', wrap(tf(new THREE.SphereGeometry(0.006, 6, 5), 0.0135, 0.002, -len * 0.35, 0, 0, 0, 0.5, 0.9, 1.8)), PAL.goldBright, 0.9, 1.12)
  // kashira pommel cap
  push(b, 'metal', wrap(tf(new THREE.CylinderGeometry(0.014, 0.015, 0.02, 12), 0, sori * 0.45, -len - 0.004, Math.PI / 2, 0, 0, 0.78, 1, 1.18)), PAL.bronze, 0.8, 1.1)
}

/** Add a complete sheathed sword (saya + sageo + tsuba + tsuka) using a transform wrapper. */
function addSheathedSword(b: Bucket, wrap: (g: G) => G, bladeLen: number, tsukaLen: number, sori: number, tsubaR: number, isKatana: boolean) {
  // curved lacquered saya extending +z from tsuba (0)
  push(b, 'lacquer', wrap(curvedOvalTube(0.012, bladeLen, 0.016, 0.0225, 0.012, 0.018, sori, 14, 10)), isKatana ? PAL.lacquer : PAL.lacquerRedDark, 0.76, 1.04)
  // koiguchi bronze mouth collar
  push(b, 'metal', wrap(tf(new THREE.CylinderGeometry(0.02, 0.02, 0.022, 12), 0, 0, 0.016, Math.PI / 2, 0, 0, 0.82, 1, 1.18)), PAL.bronze, 0.8, 1.08)
  // hollow dark slot inside koiguchi mouth (visible when empty katana saya is worn)
  push(b, 'lacquer', wrap(tf(new THREE.BoxGeometry(0.006, 0.028, 0.008), 0, 0, 0.003)), '#09090b', 0.5, 0.5)
  // kojiri bronze end cap
  const endY = sori * 1.0
  push(b, 'metal', wrap(tf(new THREE.CylinderGeometry(0.013, 0.014, 0.032, 10), 0, endY, bladeLen, Math.PI / 2, 0, 0, 0.82, 1, 1.18)), PAL.bronze, 0.78, 1.05)
  // kurikata cord knob + braided crimson sageo wrapped neatly around upper saya
  push(b, 'lacquer', wrap(tf(new THREE.BoxGeometry(0.016, 0.016, 0.032), 0.017, sori * 0.06, bladeLen * 0.22)), PAL.lacquerEdge, 0.8, 1.0)
  for (let i = 0; i < 4; i++) {
    const z = bladeLen * 0.16 + i * 0.016
    const cy = sori * (z / bladeLen) * (z / bladeLen)
    push(b, 'fabric', wrap(tf(new THREE.TorusGeometry(0.022, 0.0048, 6, 14), 0, cy, z, 0, 0, 0, 0.82, 1.12, 1)), PAL.crimsonLit, 0.78, 1.05)
  }
  if (tsukaLen > 0) {
    addTsuba(b, wrap, tsubaR)
    addTsuka(b, wrap, tsukaLen, sori)
  }
}

/**
 * Add the bare gleaming katana held in the right hand!
 * Origin = grip center inside the palm; blade sweeps along local +Z, curving upward (+Y).
 */
function addHeldKatana(b: Bucket, wrap: (g: G) => G) {
  const bladeLen = 0.76
  const tsukaLen = 0.27
  const sori = 0.036
  // shift so palm grabs ~0.09 behind tsuba (tsuba sits at local z = +0.09)
  const w = (g: G) => wrap(tf(g, 0, 0, 0.09))
  // curved steel blade (shinogi-zukuri)
  const blade = katanaBladeGeo(bladeLen, 0.034, 0.023, 0.009, sori)
  // blade already has vertex colors (hamon edge bright, spine darker), so apply directly!
  b.metal.push(w(tf(blade, 0, 0, 0.026)))
  // gold habaki blade collar
  push(b, 'metal', w(tf(new THREE.BoxGeometry(0.014, 0.036, 0.03), 0, 0, 0.015)), PAL.goldBright, 0.88, 1.15)
  // sculpted tsuba hand guard
  addTsuba(b, w, 0.047)
  // diamond-wrapped tsuka hilt
  addTsuka(b, w, tsukaLen, sori)
}

// ---------- Component Builders ----------

function buildHead(): { head: Bucket; tails: Bucket } {
  const b = makeBucket()

  // 1. Anatomically shaped head base (tapered jaw, flat temples, defined brow & cheekbones)
  const skull = new THREE.SphereGeometry(0.104, 18, 14)
  const sp = skull.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < sp.count; i++) {
    let x = sp.getX(i), y = sp.getY(i), z = sp.getZ(i)
    x *= 0.88
    y *= 1.12
    z *= 0.96
    // taper lower half smoothly into a realistic jaw/chin
    if (y < 0.0) {
      const k = Math.min(1, -y / 0.11)
      x *= 1 - k * 0.32
      z *= 1 - k * 0.14
      if (z > 0) z += k * 0.012 * (1 - Math.abs(x) * 6)
    }
    // flatten temples slightly and carve subtle eye socket recesses
    if (z > 0.055 && y > 0.005 && y < 0.048 && Math.abs(x) > 0.015 && Math.abs(x) < 0.068) {
      z -= 0.008
    }
    // subtle brow ridge
    if (z > 0.06 && y > 0.04 && y < 0.065) {
      z += 0.005
    }
    sp.setXYZ(i, x, y + 0.095, z + 0.006)
  }
  push(b, 'skin', smoothGeo(skull), PAL.skin, 0.78, 1.0, PAL.skin)

  // sculpted ears
  for (const s of [-1, 1]) {
    push(b, 'skin', tf(new THREE.SphereGeometry(0.022, 8, 6), s * 0.092, 0.092, -0.004, 0, s * 0.25, 0, 0.35, 1.25, 0.8), PAL.skinShade, 0.8, 0.95)
  }
  // nose bridge (visible above menpō rim)
  push(b, 'skin', tf(new THREE.BoxGeometry(0.02, 0.042, 0.026), 0, 0.092, 0.104, -0.18), PAL.skin, 0.82, 1.02)

  // stern eyes & brows (partially visible between kabuto visor & menpō)
  for (const s of [-1, 1]) {
    push(b, 'skin', tf(new THREE.BoxGeometry(0.028, 0.01, 0.01), s * 0.036, 0.11, 0.092, 0, s * 0.16, s * 0.06), PAL.eyeWhite, 0.9, 1.0)
    push(b, 'skin', tf(new THREE.BoxGeometry(0.013, 0.01, 0.012), s * 0.036, 0.11, 0.095, 0, s * 0.16, s * 0.06), PAL.eyeDark, 0.8, 1.0)
    push(b, 'skin', tf(new THREE.BoxGeometry(0.036, 0.0085, 0.014), s * 0.036, 0.128, 0.096, 0.08, s * 0.15, s * -0.19), PAL.hair, 0.75, 0.95)
  }

  // dark hair cap under kabuto + temple wisps & nape hair
  push(b, 'skin', tf(new THREE.SphereGeometry(0.108, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), 0, 0.108, -0.004, -0.35, 0, 0, 0.9, 1.04, 0.98), PAL.hair, 0.7, 0.92)
  for (const s of [-1, 1]) {
    push(b, 'skin', tf(new THREE.BoxGeometry(0.018, 0.072, 0.028), s * 0.084, 0.082, 0.036, 0.1, 0, s * 0.12), PAL.hair, 0.7, 0.9)
  }
  push(b, 'skin', tf(new THREE.CylinderGeometry(0.048, 0.036, 0.08, 8), 0, 0.045, -0.068, 0.35), PAL.hair, 0.65, 0.88)

  // 2. Menpō (Half-face samurai mask) + 4-tier yodarekake throat guard
  // cheek & jaw contoured mask shell (tightly hugs jaw so nose/lip/mustache details sit proudly outside)
  push(b, 'lacquer', tf(curvedPlate(Math.PI * 0.92, 0, 0.084, 0.068, 0.072, 0.012, 14, 1.02, 0.012), 0, 0.044, 0.008, 0.1), PAL.lacquer, 0.72, 1.0)
  // nose guard bridge (contoured dark iron + crimson rim)
  push(b, 'lacquer', tf(new THREE.CylinderGeometry(0.015, 0.022, 0.046, 8), 0, 0.078, 0.104, -0.22, 0, 0, 0.95, 1, 0.85), PAL.lacquerMid, 0.78, 1.0)
  push(b, 'lacquer', tf(new THREE.BoxGeometry(0.048, 0.011, 0.016), 0, 0.056, 0.115, 0.1), PAL.lacquerRed, 0.78, 1.04)
  // sculpted fierce cheek/chin ridge + crimson lips accent
  push(b, 'lacquer', tf(new THREE.BoxGeometry(0.042, 0.009, 0.014), 0, 0.032, 0.111, -0.05), PAL.lacquerRed, 0.76, 1.02)
  push(b, 'metal', tf(new THREE.BoxGeometry(0.022, 0.01, 0.016), 0, 0.012, 0.103), PAL.bronze, 0.82, 1.05)
  // stern stylized mustache tuft across upper menpō lip
  for (const s of [-1, 1]) {
    push(b, 'skin', tf(new THREE.BoxGeometry(0.036, 0.007, 0.01), s * 0.024, 0.044, 0.116, 0, s * 0.25, s * -0.18), PAL.hair, 0.7, 0.9)
    // leather tie straps running back toward helmet ears
    push(b, 'leather', tf(new THREE.BoxGeometry(0.01, 0.014, 0.11), s * 0.086, 0.06, -0.01, -0.28, s * 0.18), PAL.leather, 0.75, 0.95)
  }
  // 4-tier curved yodarekake (throat guard hanging cleanly from menpō chin)
  for (let i = 0; i < 4; i++) {
    const r = 0.08 + i * 0.014
    const y = -0.004 - i * 0.024
    const isLast = i === 3
    push(b, 'lacquer', tf(curvedPlate(Math.PI * 0.72, 0, r, r + 0.014, 0.03, 0.012, 10, 1.05, 0.008), 0, y, 0.018, 0.2), isLast ? PAL.lacquerRed : PAL.lacquer, 0.75, 0.98)
    for (let c = -2; c <= 2; c++) {
      const a = c * 0.26
      push(b, 'fabric', tf(new THREE.BoxGeometry(0.009, 0.02, 0.008), Math.sin(a) * (r + 0.014), y - 0.012, 0.018 + Math.cos(a) * (r + 0.014) * 1.05, 0.2, a), PAL.crimsonLit, 0.8, 1.05)
    }
  }

  // 3. Kabuto (multi-layered suji-bachi helmet)
  // deep dome bowl (hachi)
  const hachi = new THREE.SphereGeometry(0.128, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.54)
  push(b, 'lacquer', tf(hachi, 0, 0.145, -0.005, -0.14, 0, 0, 0.96, 0.92, 1.08), PAL.lacquer, 0.76, 1.04, PAL.lacquerEdge)
  // 12 raised suji vertical ridge ribs curving over the dome
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    const rib = new THREE.TorusGeometry(0.129, 0.0046, 5, 14, Math.PI * 0.48)
    tf(rib, 0, 0, 0, 0, a, 0)
    push(b, 'metal', tf(rib, 0, 0.145, -0.005, -0.14, 0, 0, 0.96, 0.92, 1.08), i % 3 === 0 ? PAL.bronze : PAL.iron, 0.8, 1.08)
  }
  // tehen-kanamono (ornate multi-tier crown finial ring)
  push(b, 'metal', tf(new THREE.CylinderGeometry(0.032, 0.04, 0.018, 12), 0, 0.262, -0.02, -0.14), PAL.bronze, 0.85, 1.1)
  push(b, 'metal', tf(new THREE.TorusGeometry(0.022, 0.007, 6, 14), 0, 0.273, -0.022, Math.PI / 2 - 0.14), PAL.goldBright, 0.9, 1.15)
  push(b, 'lacquer', tf(new THREE.CylinderGeometry(0.016, 0.016, 0.014, 10), 0, 0.272, -0.022, -0.14), PAL.lacquerRedDark, 0.7, 0.9)

  // lower brow band (koshimaki) in antique gold/bronze
  push(b, 'metal', tf(curvedPlate(Math.PI * 1.98, 0, 0.124, 0.13, 0.026, 0.012, 22, 1.08), 0, 0.146, -0.005, -0.14), PAL.bronzeDark, 0.78, 1.02)

  // curved front visor (mabizashi) with gold fukurin trim and bronze studs
  push(b, 'lacquer', tf(curvedPlate(Math.PI * 0.72, 0, 0.124, 0.172, 0.014, 0.048, 14, 1.08), 0, 0.138, 0.012, 0.15), PAL.lacquer, 0.76, 1.02)
  push(b, 'metal', tf(curvedPlate(Math.PI * 0.74, 0, 0.168, 0.176, 0.01, 0.014, 14, 1.08), 0, 0.135, 0.015, 0.15), PAL.gold, 0.88, 1.12)
  for (const s of [-0.45, 0, 0.45]) {
    push(b, 'metal', tf(new THREE.SphereGeometry(0.0065, 6, 5), Math.sin(s) * 0.13, 0.15, 0.138 - Math.abs(s) * 0.02), PAL.goldBright, 0.9, 1.12)
  }

  // swept-back ear guards (fukigaeshi) with gold trim and crimson kamon medallion (flaring outward!)
  for (const s of [-1, 1]) {
    const fuki = tf(archPanel(0.068, 0.088, 0.092, 0.016, 0.015, 5), s * 0.125, 0.145, 0.036, -0.16, s * 1.18, s * 0.45)
    push(b, 'lacquer', fuki, PAL.lacquerMid, 0.76, 1.0)
    const rim = tf(archPanel(0.072, 0.092, 0.012, 0.02, 0.016, 5), s * 0.125, 0.145, 0.036, -0.16, s * 1.18, s * 0.45)
    push(b, 'metal', rim, PAL.gold, 0.88, 1.12)
    // tiny circular gold kamon emblem on each fukigaeshi
    push(b, 'metal', tf(new THREE.CylinderGeometry(0.018, 0.018, 0.012, 12), s * 0.148, 0.114, 0.024, 0.12, 0, s * 1.25), PAL.goldBright, 0.9, 1.1)
    push(b, 'lacquer', tf(new THREE.CylinderGeometry(0.012, 0.012, 0.014, 10), s * 0.149, 0.114, 0.024, 0.12, 0, s * 1.25), PAL.lacquerRed, 0.8, 1.0)
  }

  // 5-tier sweeping horseshoe shikoro (neck guard — hero detail from back & side views!)
  for (let i = 0; i < 5; i++) {
    const rT = 0.126 + i * 0.024
    const rB = rT + 0.032
    const y = 0.116 - i * 0.044
    const isLast = i === 4
    const arc = Math.PI * (1.28 + i * 0.06)
    push(b, 'lacquer', tf(curvedPlate(arc, Math.PI, rT, rB, 0.056, 0.014, 18, 1.05), 0, y, -0.018, -0.08), isLast ? PAL.lacquerMid : PAL.lacquer, 0.72, 0.98)
    if (isLast) {
      push(b, 'metal', tf(curvedPlate(arc + 0.02, Math.PI, rB - 0.004, rB + 0.004, 0.014, 0.017, 18, 1.05), 0, y - 0.026, -0.018, -0.08), PAL.gold, 0.85, 1.1)
    }
    // rhythmic crimson odoshi lacing cords cascading across the entire back/sides
    const cols = 10 + i * 2
    for (let c = 0; c < cols; c++) {
      const a = Math.PI + ((c / (cols - 1)) - 0.5) * arc * 0.9
      const rad = (rT + rB) * 0.5 + 0.008
      push(b, 'fabric', tf(new THREE.BoxGeometry(0.013, 0.036, 0.01), Math.sin(a) * rad, y - 0.016, -0.018 + Math.cos(a) * rad * 1.05, -0.08, a), c % 3 === 0 ? PAL.crimsonLit : PAL.crimson, 0.78, 1.04)
    }
  }

  // Iconic golden Maedate (swept kuwagata crescent horns + central solar/lunar disc)
  push(b, 'metal', tf(new THREE.BoxGeometry(0.044, 0.052, 0.022), 0, 0.19, 0.125, -0.22), PAL.bronze, 0.85, 1.08)
  for (const s of [-1, 1]) {
    // beveled flattened horn blade + aligned ridge tube sharing the exact same transform
    const hornShape = new THREE.Shape()
    hornShape.moveTo(0, 0)
    hornShape.quadraticCurveTo(s * 0.095, 0.06, s * 0.19, 0.22)
    hornShape.quadraticCurveTo(s * 0.225, 0.295, s * 0.155, 0.355)
    hornShape.quadraticCurveTo(s * 0.165, 0.275, s * 0.12, 0.19)
    hornShape.quadraticCurveTo(s * 0.058, 0.095, 0, 0.055)
    hornShape.closePath()
    const horn = new THREE.ExtrudeGeometry(hornShape, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.0035, bevelSize: 0.0035, bevelSegments: 2 })
    push(b, 'metal', tf(horn, s * 0.012, 0.175, 0.132, -0.22, s * -0.14), PAL.goldBright, 0.9, 1.15)
    const ridgeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.028, 0.004),
      new THREE.Vector3(s * 0.062, 0.095, 0.005),
      new THREE.Vector3(s * 0.132, 0.195, 0.005),
      new THREE.Vector3(s * 0.172, 0.285, 0.004),
      new THREE.Vector3(s * 0.155, 0.348, 0.004),
    ])
    push(b, 'metal', tf(new THREE.TubeGeometry(ridgeCurve, 14, 0.0055, 5, false), s * 0.012, 0.175, 0.132, -0.22, s * -0.14), PAL.gold, 0.85, 1.12)
  }
  // central sun crest disk + crescent accent
  push(b, 'metal', tf(new THREE.CylinderGeometry(0.036, 0.036, 0.014, 18), 0, 0.242, 0.136, Math.PI / 2 - 0.22), PAL.goldBright, 0.92, 1.15)
  push(b, 'lacquer', tf(new THREE.CylinderGeometry(0.022, 0.022, 0.017, 16), 0, 0.242, 0.137, Math.PI / 2 - 0.22), PAL.lacquerRed, 0.84, 1.05)

  // shinobi-o (crimson chin cord knotted cleanly under the jaw)
  push(b, 'fabric', tf(new THREE.TorusGeometry(0.096, 0.007, 6, 16, Math.PI * 1.1), 0, 0.055, 0.012, 0.85, 0, Math.PI * 1.45), PAL.crimsonLit, 0.78, 1.04)

  // Flowing trailing helmet ribbons (separate pivot at back of kabuto)
  const tails = makeBucket()
  push(tails, 'fabric', tf(ribbonStrip(0.034, 0.052, 0.34, 0.08, 0.024, 10, 0.006), 0.028, 0, 0, 0, 0.08, 0.09), PAL.crimson, 0.75, 1.05)
  push(tails, 'fabric', tf(ribbonStrip(0.03, 0.044, 0.28, 0.07, -0.02, 10, 0.006), -0.024, 0, -0.008, 0, -0.1, -0.11), PAL.crimsonDark, 0.75, 1.02)
  // thin gold border tag near bottom of main ribbon
  push(tails, 'metal', tf(new THREE.BoxGeometry(0.048, 0.014, 0.009), 0.052, -0.305, -0.072, 0.3, 0.08, 0.09), PAL.gold, 0.85, 1.08)

  return { head: b, tails }
}

function buildTorso(): Bucket {
  const b = makeBucket()

  // 1. Under-kimono base + sculpted athletic shoulders + neck
  push(b, 'fabric', tf(new THREE.CylinderGeometry(0.185, 0.162, 0.44, 16), 0, 0.24, 0, 0, 0, 0, 1.06, 1, 0.74), PAL.kimono, 0.75, 0.96)
  push(b, 'fabric', tf(new THREE.SphereGeometry(0.195, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), 0, 0.42, 0, 0, 0, 0, 1.18, 0.46, 0.76), PAL.kimono, 0.82, 0.98)
  // crisp overlapping V-collar: white juban under indigo kimono with crimson edge trim
  for (const s of [-1, 1]) {
    push(b, 'fabric', tf(new THREE.BoxGeometry(0.038, 0.24, 0.022), s * 0.034, 0.41, 0.132, 0.18, 0, s * -0.46), PAL.juban, 0.88, 1.04)
    push(b, 'fabric', tf(new THREE.BoxGeometry(0.052, 0.27, 0.024), s * 0.064, 0.39, 0.134, 0.18, 0, s * -0.48), PAL.kimonoDeep, 0.8, 0.96)
    push(b, 'fabric', tf(new THREE.BoxGeometry(0.012, 0.27, 0.026), s * 0.088, 0.39, 0.135, 0.18, 0, s * -0.48), PAL.crimson, 0.8, 1.04)
  }
  // neck cylinder
  push(b, 'skin', tf(new THREE.CylinderGeometry(0.056, 0.065, 0.14, 12), 0, 0.515, 0.004), PAL.skinShade, 0.78, 0.96)

  // 2. Crimson draped neck-scarf / collar mantle sitting under the chest armour
  push(b, 'fabric', tf(new THREE.TorusGeometry(0.118, 0.034, 10, 20), 0, 0.458, -0.005, Math.PI / 2 - 0.12, 0, 0, 1.18, 1.05, 0.9), PAL.crimson, 0.74, 1.06)
  push(b, 'fabric', tf(new THREE.TorusGeometry(0.128, 0.018, 8, 20), 0, 0.436, -0.012, Math.PI / 2 - 0.18, 0, 0, 1.24, 1.08, 0.85), PAL.crimsonDark, 0.72, 0.96)

  // 3. Dō (anatomical layered okegawa-dō cuirass — front, sides, and back!)
  // inner charcoal shell giving watertight silhouette behind lamellar ridges
  const core = new THREE.CylinderGeometry(0.205, 0.175, 0.39, 20)
  push(b, 'lacquer', tf(core, 0, 0.23, 0, 0, 0, 0, 1.08, 1, 0.76), PAL.lacquer, 0.72, 0.98)

  // 5 overlapping stepped horizontal lamellar tiers wrapping 360° around front & back
  for (let i = 0; i < 5; i++) {
    const t = i / 4
    const r = 0.214 - t * 0.026
    const y = 0.365 - i * 0.068
    const isTop = i === 0
    const col = i === 1 || i === 3 ? PAL.lacquerMid : PAL.lacquer
    push(b, 'lacquer', tf(curvedPlate(Math.PI * 1.98, 0, r - 0.003, r + 0.008, 0.072, 0.018, 26, 0.76, 0.0), 0, y, 0), col, 0.74 + (1 - t) * 0.1, 1.02)
    // odoshi lacing cords bridging each tier all the way around (front AND back!)
    if (i < 4) {
      const laceN = 18
      for (let c = 0; c < laceN; c++) {
        const a = (c / laceN) * Math.PI * 2
        const rad = r + 0.012
        push(
          b,
          'fabric',
          tf(new THREE.BoxGeometry(0.015, 0.044, 0.01), Math.sin(a) * rad, y - 0.032, Math.cos(a) * rad * 0.76, 0, a),
          c % 2 === 0 ? PAL.crimson : PAL.crimsonLit,
          0.76,
          1.04,
        )
      }
    }
    if (isTop) {
      // munaita upper chest trim rim (front) + oshitsuke rim (back)
      push(b, 'metal', tf(curvedPlate(Math.PI * 0.85, 0, r + 0.006, r + 0.006, 0.018, 0.022, 16, 0.76), 0, y + 0.032, 0), PAL.gold, 0.88, 1.14)
      push(b, 'metal', tf(curvedPlate(Math.PI * 0.85, Math.PI, r + 0.006, r + 0.006, 0.018, 0.022, 16, 0.76), 0, y + 0.032, 0), PAL.gold, 0.88, 1.12)
    }
  }

  // raised munaita breastplate panel + central antique gold kamon crest
  push(b, 'lacquer', tf(archPanel(0.27, 0.25, 0.1, 0.022, 0.026, 8), 0, 0.415, 0.156, -0.06), PAL.lacquerRedDark, 0.78, 1.04)
  push(b, 'metal', tf(new THREE.TorusGeometry(0.048, 0.007, 8, 22), 0, 0.308, 0.172, -0.05), PAL.goldBright, 0.9, 1.16)
  push(b, 'lacquer', tf(new THREE.CylinderGeometry(0.046, 0.046, 0.014, 18), 0, 0.308, 0.168, Math.PI / 2 - 0.05), PAL.lacquerRed, 0.8, 1.02)
  // minimalist 3-petal crest inside gold ring
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 2
    push(b, 'metal', tf(new THREE.SphereGeometry(0.013, 8, 6), Math.cos(a) * 0.018, 0.308 + Math.sin(a) * 0.018, 0.177, 0, 0, a, 1.15, 0.7, 0.35), PAL.goldBright, 0.92, 1.14)
  }

  // watagami (arched leather + lacquer shoulder straps connecting front munaita to back plate)
  for (const s of [-1, 1]) {
    const strap = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.105, 0.39, 0.155),
      new THREE.Vector3(s * 0.128, 0.49, 0.075),
      new THREE.Vector3(s * 0.132, 0.505, -0.04),
      new THREE.Vector3(s * 0.11, 0.40, -0.158),
    ])
    push(b, 'leather', new THREE.TubeGeometry(strap, 12, 0.025, 8, false), PAL.leather, 0.76, 1.0)
    // lacquer cap strip & bronze front buckles
    push(b, 'lacquer', tf(new THREE.BoxGeometry(0.056, 0.02, 0.16), s * 0.128, 0.508, 0.016, 0.08, 0, s * -0.12), PAL.lacquerMid, 0.8, 1.04)
    push(b, 'metal', tf(new THREE.CylinderGeometry(0.018, 0.018, 0.016, 12), s * 0.105, 0.388, 0.164, Math.PI / 2), PAL.gold, 0.88, 1.12)
    push(b, 'fabric', tf(new THREE.TorusGeometry(0.015, 0.006, 6, 12), s * 0.105, 0.388, 0.172), PAL.crimsonLit, 0.8, 1.05)
    // side bronze hinges (chōtsugai)
    for (const hy of [0.16, 0.3]) {
      push(b, 'metal', tf(new THREE.BoxGeometry(0.016, 0.042, 0.03), s * 0.215, hy, 0), PAL.bronze, 0.78, 1.06)
    }
  }

  // Hero Back Detail: Crimson silk Agemaki bow knot mounted on the upper back ring!
  push(b, 'metal', tf(new THREE.TorusGeometry(0.022, 0.006, 6, 14), 0, 0.38, -0.172), PAL.gold, 0.86, 1.1)
  for (const s of [-1, 1]) {
    // left/right braided loops of the agemaki bow
    push(b, 'fabric', tf(new THREE.TorusGeometry(0.032, 0.01, 8, 16), s * 0.048, 0.355, -0.184, 0.18, s * 0.28, s * -0.35, 1.25, 0.78, 0.7), PAL.crimsonLit, 0.78, 1.06)
    // hanging agemaki cord tassel drops
    push(b, 'fabric', tf(new THREE.CylinderGeometry(0.009, 0.014, 0.14, 8), s * 0.026, 0.272, -0.186, -0.06, 0, s * 0.1), PAL.crimson, 0.76, 1.04)
    push(b, 'metal', tf(new THREE.CylinderGeometry(0.012, 0.012, 0.014, 8), s * 0.032, 0.214, -0.188), PAL.gold, 0.86, 1.1)
  }
  push(b, 'fabric', tf(new THREE.SphereGeometry(0.02, 8, 6), 0, 0.362, -0.184, 0, 0, 0, 1.2, 0.9, 0.75), PAL.crimsonLit, 0.8, 1.08)

  return b
}

/** Articulated shoulder armour shield (sode). Local origin = upper strap pivot outside the shoulder. */
function buildSode(side: number): Bucket {
  const b = makeBucket()
  // orient outer face toward +x (left) or -x (right)
  const ry = side * (Math.PI / 2)
  addLamellarPanel(b, 6, 0.185, 0.24, 0.32, 0.042, 4, 0.016, ry, 0, 0, 0, 0, true, true)
  // decorative gold boss stud on upper cap plate
  push(b, 'metal', tf(new THREE.CylinderGeometry(0.018, 0.018, 0.016, 12), side * 0.048, -0.026, 0, 0, 0, side * Math.PI / 2), PAL.goldBright, 0.9, 1.14)
  // crimson silk fastening cord tying sode top to shoulder strap
  push(b, 'fabric', tf(new THREE.TorusGeometry(0.022, 0.006, 6, 12), side * -0.01, 0.006, 0, Math.PI / 2, 0, 0), PAL.crimsonLit, 0.8, 1.05)
  return b
}

/** elbow to wrist */
export const WRIST = 0.25
function buildArm(): { sh: Bucket; el: Bucket; ha: Bucket } {
  const sh = makeBucket()
  const el = makeBucket()
  const ha = makeBucket()

  // Upper arm: rounded deltoid + gently flared kimono sleeve with dark crimson inner cuff lining
  push(sh, 'fabric', tf(new THREE.SphereGeometry(0.072, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), 0, 0.01, 0), PAL.kimono, 0.82, 0.98)
  push(sh, 'fabric', tf(new THREE.CylinderGeometry(0.068, 0.098, 0.31, 14, 1, true), 0, -0.145, 0), PAL.kimono, 0.72, 0.96)
  push(sh, 'fabric', tf(new THREE.CylinderGeometry(0.097, 0.097, 0.022, 14, 1, true), 0, -0.295, 0), PAL.crimson, 0.76, 1.02)
  // leather sleeve tie gathering near elbow
  push(sh, 'leather', tf(new THREE.TorusGeometry(0.064, 0.008, 6, 14), 0, -0.27, 0, Math.PI / 2), PAL.leather, 0.76, 0.96)

  // Forearm: kote armored sleeve + elbow dome (hiji-gane) + lacquer splints (shino) + tekkō hand guard
  // hiji-gane elbow cap dome
  push(el, 'lacquer', tf(new THREE.SphereGeometry(0.052, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.65), 0, 0.004, -0.018, -Math.PI * 0.58), PAL.lacquerMid, 0.76, 1.02)
  push(el, 'metal', tf(new THREE.TorusGeometry(0.044, 0.006, 6, 14), 0, 0.004, -0.016, 0.3), PAL.gold, 0.85, 1.1)
  // quilted fabric forearm base
  push(el, 'fabric', tf(new THREE.CylinderGeometry(0.048, 0.036, 0.25, 12), 0, -0.125, 0), PAL.kimonoDeep, 0.74, 0.96)
  // 3 vertical curved charcoal-lacquer shino splints along the outer forearm
  for (let i = -1; i <= 1; i++) {
    const a = i * 0.72 + Math.PI
    push(el, 'lacquer', tf(new THREE.BoxGeometry(0.024, 0.195, 0.012), Math.sin(a) * 0.043, -0.125, Math.cos(a) * 0.043, 0, a), PAL.lacquer, 0.78, 1.02)
  }
  // twin leather wrist & forearm straps with bronze buckles
  for (const sy of [-0.068, -0.21]) {
    const rad = sy < -0.15 ? 0.041 : 0.048
    push(el, 'leather', tf(new THREE.TorusGeometry(rad, 0.0075, 6, 14), 0, sy, 0, Math.PI / 2), PAL.leatherWarm, 0.78, 1.0)
    push(el, 'metal', tf(new THREE.BoxGeometry(0.016, 0.014, 0.012), 0, sy, rad + 0.005), PAL.bronze, 0.86, 1.1)
  }

  // Sculpted hand: armored tekkō back plate, palm, thumb, and articulated finger cluster
  // palm
  push(ha, 'skin', tf(new THREE.BoxGeometry(0.034, 0.068, 0.056), 0, -0.282, 0.008), PAL.skin, 0.82, 0.98)
  // curved tekkō armored back-of-hand plate
  push(ha, 'lacquer', tf(archPanel(0.052, 0.046, 0.064, 0.01, 0.008, 4), 0, -0.252, -0.024, -0.18, Math.PI), PAL.lacquerMid, 0.78, 1.04)
  push(ha, 'metal', tf(new THREE.BoxGeometry(0.044, 0.008, 0.012), 0, -0.314, -0.022), PAL.gold, 0.86, 1.1)
  // opposable thumb
  push(ha, 'skin', tf(new THREE.CylinderGeometry(0.009, 0.011, 0.044, 6), 0, -0.292, 0.046, 0.78, 0, 0), PAL.skinShade, 0.82, 0.98)
  // 4 distinct gently-curled fingers (martial grip silhouette!)
  for (let i = 0; i < 4; i++) {
    const fz = -0.012 + i * 0.0145
    const flen = i === 1 || i === 2 ? 0.048 : 0.041
    push(ha, 'skin', tf(new THREE.CylinderGeometry(0.0065, 0.008, flen, 6), 0.008, -0.332, fz, 0, 0, 0.36), PAL.skin, 0.8, 0.98)
  }

  // modelled along the forearm, hung from the wrist
  for (const list of Object.values(ha)) for (const g of list) g.translate(0, WRIST, 0)
  return { sh, el, ha }
}

function buildPelvis(): { pelvis: Bucket; kusazuri: Array<{ x: number; y: number; z: number; ry: number; rx: number; b: Bucket }>; cloth: Bucket } {
  const b = makeBucket()

  // 1. Wide crimson silk obi sash with layered folds and central braided gold/crimson uwobi cord
  push(b, 'fabric', tf(new THREE.CylinderGeometry(0.194, 0.205, 0.145, 20), 0, 0.045, 0, 0, 0, 0, 1.07, 1, 0.78), PAL.crimson, 0.74, 1.04)
  push(b, 'fabric', tf(new THREE.TorusGeometry(0.198, 0.016, 8, 22), 0, 0.078, 0, Math.PI / 2, 0, 0, 1.06, 0.79, 1), PAL.crimsonLit, 0.8, 1.08)
  push(b, 'fabric', tf(new THREE.TorusGeometry(0.204, 0.015, 8, 22), 0, 0.014, 0, Math.PI / 2, 0, 0, 1.06, 0.79, 1), PAL.crimsonDark, 0.72, 0.96)
  // braided uwobi armour belt cord + front knot
  push(b, 'fabric', tf(new THREE.TorusGeometry(0.21, 0.012, 8, 22), 0, 0.048, 0, Math.PI / 2, 0, 0, 1.07, 0.8, 1), PAL.cordGold, 0.84, 1.1)
  push(b, 'fabric', tf(new THREE.SphereGeometry(0.026, 8, 6), 0, 0.046, 0.172, 0, 0, 0, 1.35, 0.85, 0.75), PAL.crimsonLit, 0.8, 1.06)
  // back obi musubi knot
  push(b, 'fabric', tf(new THREE.BoxGeometry(0.17, 0.095, 0.058), 0, 0.05, -0.176, 0.08), PAL.crimson, 0.75, 1.0)
  push(b, 'fabric', tf(new THREE.BoxGeometry(0.05, 0.11, 0.068), 0, 0.05, -0.184, 0.08), PAL.crimsonDark, 0.72, 0.98)

  // 2. Sculpted pleated upper hakama waist-skirt + koshi-ita rigid back panel
  push(b, 'fabric', tf(pleatedTube(0.195, 0.258, 0.22, 10, 0.018, 0.82), 0, -0.005, 0), PAL.hakama, 0.7, 0.96, PAL.hakama)
  push(b, 'fabric', tf(new THREE.BoxGeometry(0.24, 0.125, 0.032), 0, 0.018, -0.172, -0.06), PAL.hakamaDeep, 0.74, 0.96)

  // 3. Daishō Waist Attachments on the LEFT hip (+x):
  //    - Empty curved lacquered katana SAYA (katana blade itself is wielded in the right hand!)
  //    - Full sheathed companion WAKIZASHI tucked beside/below it
  addSheathedSword(
    b,
    (g) => tf(g, 0.23, 0.015, 0.04, -0.44, Math.PI - 0.14, 0),
    0.78,
    0,
    0.036,
    0.047,
    true,
  )
  addSheathedSword(
    b,
    (g) => tf(g, 0.198, 0.06, 0.085, -0.34, Math.PI - 0.2, 0),
    0.5,
    0.19,
    0.022,
    0.036,
    false,
  )
  // leather sword-frog straps securing both saya cleanly to the obi
  push(b, 'leather', tf(new THREE.BoxGeometry(0.03, 0.12, 0.05), 0.215, 0.02, 0.05, 0, 0, -0.16), PAL.leather, 0.75, 0.95)
  push(b, 'metal', tf(new THREE.TorusGeometry(0.016, 0.004, 6, 12), 0.226, 0.052, 0.05, 0, Math.PI / 2), PAL.bronze, 0.85, 1.08)

  // 4. Small traditional accessories on the right-back hip (-x, -z):
  //    lacquered Inrō medicine box + braided crimson cord + small leather pouch
  push(b, 'lacquer', tf(new THREE.BoxGeometry(0.044, 0.072, 0.026), -0.195, -0.065, -0.072, 0.08, -0.5, 0.15), PAL.lacquerRedDark, 0.78, 1.04)
  push(b, 'metal', tf(new THREE.BoxGeometry(0.047, 0.008, 0.028), -0.195, -0.046, -0.072, 0.08, -0.5, 0.15), PAL.gold, 0.88, 1.1)
  push(b, 'metal', tf(new THREE.BoxGeometry(0.047, 0.008, 0.028), -0.195, -0.082, -0.072, 0.08, -0.5, 0.15), PAL.gold, 0.88, 1.1)
  push(b, 'leather', tf(new THREE.SphereGeometry(0.038, 10, 8), -0.205, -0.032, 0.035, 0, 0, 0, 0.75, 1.05, 1.15), PAL.leatherWarm, 0.76, 0.98)

  // 5. Six articulated kusazuri tasset skirt panels (flare dynamically during stride!)
  const kusazuri: Array<{ x: number; y: number; z: number; ry: number; rx: number; b: Bucket }> = []
  const specs: Array<[number, number, number, number, number, number]> = [
    // [x, y, z, ry, rx, widthTop]
    [0.095, -0.012, 0.168, 0.24, -0.14, 0.165], // front-left
    [-0.095, -0.012, 0.168, -0.24, -0.14, 0.165], // front-right
    [0.21, -0.01, 0.0, Math.PI * 0.5, -0.22, 0.175], // left hip (sits cleanly beneath swords)
    [-0.21, -0.01, 0.0, -Math.PI * 0.5, -0.22, 0.175], // right hip
    [0.095, -0.012, -0.168, Math.PI - 0.24, -0.14, 0.175], // back-left
    [-0.095, -0.012, -0.168, -Math.PI + 0.24, -0.14, 0.175], // back-right
  ]
  for (let i = 0; i < specs.length; i++) {
    const [x, y, z, ry, rx, wt] = specs[i]
    const kb = makeBucket()
    addLamellarPanel(kb, 4, wt, wt + 0.068, 0.34, 0.022, 3, 0.015, 0, 0, 0, 0, 0, false, i === 2 || i === 3)
    kusazuri.push({ x, y, z, ry, rx, b: kb })
  }

  // 6. Subtle flowing crimson waist-sash ribbons behind the obi (hero secondary motion!)
  const cloth = makeBucket()
  push(cloth, 'fabric', tf(ribbonStrip(0.088, 0.118, 0.66, 0.12, 0.032, 12, 0.008), 0.048, 0, 0, 0, 0.08, 0.08), PAL.crimson, 0.72, 1.04)
  push(cloth, 'fabric', tf(ribbonStrip(0.072, 0.098, 0.56, 0.11, -0.026, 12, 0.008), -0.048, 0, -0.012, 0, -0.08, -0.1), PAL.crimsonDark, 0.72, 1.0)
  // muted gold hem emblem bars near ribbon ends
  push(cloth, 'metal', tf(new THREE.BoxGeometry(0.106, 0.018, 0.01), 0.092, -0.59, -0.102, 0.26, 0.08, 0.08), PAL.gold, 0.85, 1.1)
  push(cloth, 'metal', tf(new THREE.BoxGeometry(0.088, 0.016, 0.01), -0.098, -0.5, -0.094, 0.24, -0.08, -0.1), PAL.gold, 0.82, 1.08)

  return { pelvis: b, kusazuri, cloth }
}

/** knee to ankle */
export const ANKLE = 0.38
function buildLeg(side: number): { hip: Bucket; knee: Bucket; an: Bucket } {
  const hip = makeBucket()
  const knee = makeBucket()
  const an = makeBucket()

  // Thigh: sculpted pleated wide hakama leg
  push(hip, 'fabric', tf(pleatedTube(0.118, 0.148, 0.45, 7, 0.018, 1.04), 0, 0.0, 0), PAL.hakama, 0.7, 0.96)
  // Haidate (layered thigh guard plates strapped over the front of the hakama thigh!)
  for (let row = 0; row < 3; row++) {
    const py = -0.21 - row * 0.068
    push(hip, 'leather', tf(archPanel(0.145, 0.15, 0.066, 0.012, 0.028, 5), side * 0.01, py, 0.128, -0.08, side * 0.08), PAL.leatherDark, 0.74, 0.94)
    for (let col = -1; col <= 1; col++) {
      push(hip, 'lacquer', tf(new THREE.BoxGeometry(0.036, 0.052, 0.014), side * 0.01 + col * 0.044, py - 0.03, 0.15 - Math.abs(col) * 0.008, -0.08, col * 0.18 + side * 0.08), row === 2 ? PAL.lacquerMid : PAL.lacquer, 0.78, 1.02)
    }
  }

  // Shin: gathered lower hakama tucking into kyahan cloth wrap + suneate shin armour + knee guard
  push(knee, 'fabric', tf(pleatedTube(0.145, 0.072, 0.2, 7, 0.016, 1.0), 0, 0.0, 0), PAL.hakamaDeep, 0.68, 0.94)
  push(knee, 'fabric', tf(new THREE.CylinderGeometry(0.066, 0.056, 0.22, 12), 0, -0.27, 0), PAL.kimonoDeep, 0.74, 0.96)

  // Tateage (sculpted knee guard plate)
  push(knee, 'lacquer', tf(archPanel(0.108, 0.094, 0.105, 0.018, 0.03, 6), 0, 0.035, 0.092, -0.1), PAL.lacquerMid, 0.78, 1.04)
  push(knee, 'metal', tf(archPanel(0.112, 0.11, 0.014, 0.021, 0.031, 6), 0, 0.038, 0.094, -0.1), PAL.gold, 0.88, 1.12)
  push(knee, 'metal', tf(new THREE.SphereGeometry(0.011, 6, 5), 0, -0.018, 0.125), PAL.bronze, 0.84, 1.1)

  // Suneate: 5 vertical curved charcoal-lacquer shino splints around front & outer shin
  for (let i = -2; i <= 2; i++) {
    const a = i * 0.48
    const r = 0.068
    push(knee, 'lacquer', tf(new THREE.BoxGeometry(0.022, 0.28, 0.014), Math.sin(a) * r, -0.205, Math.cos(a) * r, 0.04, a), i === 0 ? PAL.lacquerMid : PAL.lacquer, 0.76, 1.02)
  }
  // natural leather shin straps + bronze buckles
  for (const sy of [-0.11, -0.29]) {
    push(knee, 'leather', tf(new THREE.TorusGeometry(0.066, 0.0085, 6, 16), 0, sy, 0.002, Math.PI / 2), PAL.leatherWarm, 0.78, 1.0)
    push(knee, 'metal', tf(new THREE.BoxGeometry(0.018, 0.016, 0.012), side * 0.066, sy, 0.018, 0, side * 1.2), PAL.bronze, 0.86, 1.1)
  }

  // Foot: contoured ivory tabi sock + woven straw waraji sandal + crimson straps (flat sole at y = -0.45)
  push(an, 'fabric', tf(new THREE.CylinderGeometry(0.048, 0.052, 0.085, 10), 0, -0.378, 0), PAL.tabi, 0.82, 0.98)
  // tabi heel + split-toe front contour
  push(an, 'fabric', tf(new THREE.BoxGeometry(0.086, 0.046, 0.135), 0, -0.412, 0.016), PAL.tabi, 0.8, 0.98)
  push(an, 'fabric', tf(new THREE.SphereGeometry(0.024, 8, 6), 0.022, -0.418, 0.104, 0, 0, 0, 0.95, 0.78, 1.25), PAL.tabi, 0.84, 0.98) // big toe
  push(an, 'fabric', tf(new THREE.SphereGeometry(0.032, 8, 6), -0.014, -0.418, 0.1, 0, 0, 0, 1.05, 0.74, 1.25), PAL.tabi, 0.84, 0.98) // outer toes
  // braided straw waraji sole resting precisely at y = -0.45
  push(an, 'leather', tf(new THREE.BoxGeometry(0.104, 0.02, 0.228), 0, -0.44, 0.044), PAL.straw, 0.72, 0.96)
  // crimson sandal ankle ties
  push(an, 'fabric', tf(new THREE.TorusGeometry(0.052, 0.006, 5, 12), 0, -0.398, -0.004, Math.PI / 2), PAL.crimson, 0.78, 1.02)
  push(an, 'fabric', tf(new THREE.BoxGeometry(0.012, 0.012, 0.125), 0, -0.408, 0.095, 0.36), PAL.crimson, 0.8, 1.02)

  for (const list of Object.values(an)) for (const g of list) g.translate(0, ANKLE, 0)
  return { hip, knee, an }
}

// ---------- Rig assembly ----------
function materialize(b: Bucket, mats: SamuraiMats): THREE.Group {
  const grp = new THREE.Group()
  for (const key of MAT_KEYS) {
    const list = b[key]
    if (!list.length) continue
    const merged = mergeGeometries(list, false)!
    const m = new THREE.Mesh(merged, mats[key])
    m.castShadow = true
    m.receiveShadow = true
    grp.add(m)
  }
  return grp
}

export type SamuraiRig = ReturnType<typeof buildSamurai>

export function buildSamurai() {
  const mats = createMaterials()
  const root = new THREE.Group()

  const addGrp = (parent: THREE.Object3D, x: number, y: number, z: number, bucket?: Bucket) => {
    const o = new THREE.Group()
    o.position.set(x, y, z)
    if (bucket) o.add(materialize(bucket, mats))
    parent.add(o)
    return o
  }

  const body = addGrp(root, 0, 0, 0)

  // Pelvis, articulated kusazuri tassets, flowing waist sash ribbons
  const pBuilt = buildPelvis()
  const pelvis = addGrp(body, 0, 0.96, 0, pBuilt.pelvis)
  const kusazuri = pBuilt.kusazuri.map((k) => {
    const g = addGrp(pelvis, k.x, k.y, k.z, k.b)
    g.rotation.set(k.rx, k.ry, 0)
    return { g, baseRx: k.rx, baseRy: k.ry }
  })
  const cloth = addGrp(pelvis, 0, 0.05, -0.222, pBuilt.cloth)

  // Torso, head, kabuto trailing ribbons
  const torso = addGrp(body, 0, 0.98, 0, buildTorso())
  const hBuilt = buildHead()
  const head = addGrp(torso, 0, 0.56, 0, hBuilt.head)
  const tails = addGrp(head, 0, 0.095, -0.175, hBuilt.tails)

  // Articulated shoulders (sode)
  const sodeL = addGrp(torso, 0.252, 0.485, 0, buildSode(1))
  const sodeR = addGrp(torso, -0.252, 0.485, 0, buildSode(-1))

  // Arms (left = +x, right = -x); bare curved katana mounted naturally in right hand!
  const makeArm = (s: number) => {
    const built = buildArm()
    const sh = addGrp(torso, s * 0.242, 0.415, 0, built.sh)
    const el = addGrp(sh, 0, -0.295, 0, built.el)
    const ha = addGrp(el, 0, -WRIST, 0, built.ha)
    return { sh, el, ha }
  }
  const armL = makeArm(1)
  const armR = makeArm(-1)

  // Mount the detailed bare katana in the right hand (swept backward/downward cleanly clear of leg & ground)
  const katanaBucket = makeBucket()
  addHeldKatana(katanaBucket, (g) => tf(g, 0.006, -0.312, 0.016, 0.16, Math.PI + 0.16, 0.05))
  const katana = addGrp(armR.el, 0, 0, 0, katanaBucket)

  // Legs (hip at y = 0.92, knee at -0.47, sole bottom at -0.45 -> exact ground contact at y = 0.00!)
  const makeLeg = (s: number) => {
    const built = buildLeg(s)
    const hip = addGrp(body, s * 0.102, 0.92, 0, built.hip)
    const knee = addGrp(hip, 0, -0.47, 0, built.knee)
    const an = addGrp(knee, 0, -ANKLE, 0, built.an)
    return { hip, knee, an }
  }
  const legL = makeLeg(1)
  const legR = makeLeg(-1)

  return {
    root,
    body,
    pelvis,
    torso,
    head,
    tails,
    cloth,
    sodeL,
    sodeR,
    kusazuri,
    katana,
    armL,
    armR,
    legL,
    legR,
    mats,
    mat: mats.lacquer, // kept for backward compatibility if referenced
    uRim: mats.uRim,
    phase: 0,
    land: 0,
    air: 0,
    turn: 0,
  }
}

// ---------- Animation (preserves existing gait phase & physics coupling) ----------
export interface MotionState {
  /** horizontal speed actually achieved this frame (m/s) */
  speed: number
  grounded: boolean
  vy: number
  /** yaw change rate (rad/s) — the body banks into turns */
  yawRate: number
  t: number
  /** 0–1: how much of the air-dash pose shows */
  dash?: number
}

export const WALK = 2.4
export const RUN = 7.2
/** Past a natural run the steps get longer rather than ever quicker. */
export const lunge = (speed: number) => Math.max(1, speed / 4.8) ** 0.6
const ease = (a: number, b: number, k: number) => a + (b - a) * k

/** Pose the rig for this frame. Pure procedural blend of idle / gait / airborne / landing layers. */
export function animateSamurai(r: SamuraiRig, s: MotionState, dt: number) {
  const k = (rate: number) => 1 - Math.exp(-rate * dt)
  const runW = THREE.MathUtils.smoothstep(s.speed, 2.3, 4.4)
  const stride = ease(1.45, 2.5, runW) * lunge(s.speed)
  if (s.grounded) r.phase += (s.speed / stride) * Math.PI * 2 * dt
  const moveW = THREE.MathUtils.smoothstep(s.speed, 0.05, 0.9)
  r.air = ease(r.air, s.grounded ? 0 : 1, k(s.grounded ? 18 : 10))
  r.land *= Math.exp(-dt * 6)
  r.turn = ease(r.turn, THREE.MathUtils.clamp(-s.yawRate * 0.035 * Math.min(s.speed, 5), -0.22, 0.22), k(6))
  const ph = r.phase, sn = Math.sin(ph), t = s.t

  const thighA = ease(0.42, 0.85, runW) * moveW, kneeA = ease(0.75, 1.45, runW) * moveW
  const armA = ease(0.28, 0.7, runW) * moveW, elbow = ease(0.28, 1.15, runW)
  const bob = ease(0.03, 0.072, runW) * moveW, lean = ease(0.05, 0.28, runW) * moveW, twist = ease(0.08, 0.14, runW) * moveW
  const breathe = Math.sin(t * 1.65)
  const idleW = 1 - moveW

  // legs (distance-coupled stride — feet never skate)
  const legPose = (l: { hip: THREE.Group; knee: THREE.Group }, p: number) => {
    const sp = Math.sin(p), cp = Math.cos(p)
    l.hip.rotation.x = -thighA * sp
    l.knee.rotation.x = 0.05 + kneeA * Math.max(0, Math.cos(p - 0.35)) * (0.55 + 0.45 * Math.max(0, cp))
  }
  legPose(r.legL, ph)
  legPose(r.legR, ph + Math.PI)

  // body: bob, lean, turn bank; composed breathing & weight shift when idle
  r.body.position.y = -bob * (1 - Math.cos(2 * ph)) * 0.5 - r.land * 0.24 + idleW * breathe * 0.004
  r.body.position.x = idleW * Math.sin(t * 0.42) * 0.012
  r.body.rotation.z = r.turn + idleW * Math.sin(t * 0.42) * 0.01
  r.torso.rotation.x = lean + r.land * 0.38 + idleW * 0.018
  r.torso.rotation.y = twist * sn
  r.pelvis.rotation.y = -twist * 0.48 * sn
  r.torso.scale.set(1 + breathe * 0.007 * idleW, 1 + breathe * 0.01, 1 + breathe * 0.01)

  // head stays level and scans calmly when idle
  r.head.rotation.y = -twist * sn * 0.78 + idleW * Math.sin(t * 0.32) * 0.24
  r.head.rotation.x = -lean * 0.55 + idleW * Math.sin(t * 0.23 + 1) * 0.05

  // flowing kabuto ribbons & crimson waist sash stream BACKWARD (+rx tilts -y toward -z!)
  const wind = Math.sin(t * 3.1) * 0.05 + Math.sin(t * 6.8 + ph) * 0.045 * (0.35 + moveW)
  r.tails.rotation.x = 0.5 + Math.min(0.85, s.speed * 0.18 + r.air * 0.45) + wind * 1.15
  r.tails.rotation.z = THREE.MathUtils.clamp(s.yawRate * 0.06, -0.22, 0.22) + Math.sin(t * 2.2) * 0.04
  r.cloth.rotation.x = 0.1 + Math.min(0.88, s.speed * 0.15 + r.air * 0.42) + wind
  r.cloth.rotation.z = THREE.MathUtils.clamp(s.yawRate * 0.05, -0.2, 0.2) + Math.sin(t * 1.9 + 0.8) * 0.035

  // right arm holds katana poised low-and-back; left hand rests near the empty saya mouth & wakizashi hilt
  r.armR.sh.rotation.x = -armA * 0.65 * sn - 0.08 + idleW * breathe * 0.012
  r.armR.sh.rotation.z = -0.16 - 0.04 * runW - idleW * breathe * 0.01
  r.armR.el.rotation.x = -(0.28 + elbow * (0.28 + 0.35 * moveW))
  r.armR.el.rotation.y = 0.08
  r.armL.sh.rotation.x = 0.16 - 0.06 * sn * moveW
  r.armL.sh.rotation.z = 0.15
  r.armL.el.rotation.x = -1.16 - 0.08 * runW
  r.armL.el.rotation.z = -0.22

  // articulated sode shoulder shields track arms outward smoothly to prevent dō clipping
  r.sodeL.rotation.z = 0.12 + r.armL.sh.rotation.z * 0.45 + breathe * 0.012 * idleW
  r.sodeL.rotation.x = r.armL.sh.rotation.x * 0.35
  r.sodeR.rotation.z = -0.12 + r.armR.sh.rotation.z * 0.45 - breathe * 0.012 * idleW
  r.sodeR.rotation.x = r.armR.sh.rotation.x * 0.35

  // airborne: rising tuck -> falling reach
  if (r.air > 0.01) {
    const fall = THREE.MathUtils.smoothstep(-s.vy, -1, 5)
    const a = r.air
    r.legL.hip.rotation.x = ease(r.legL.hip.rotation.x, ease(-0.72, -0.32, fall), a)
    r.legR.hip.rotation.x = ease(r.legR.hip.rotation.x, ease(-0.14, 0.1, fall), a)
    r.legL.knee.rotation.x = ease(r.legL.knee.rotation.x, ease(1.18, 0.45, fall), a)
    r.legR.knee.rotation.x = ease(r.legR.knee.rotation.x, ease(0.55, 0.35, fall), a)
    r.armR.sh.rotation.x = ease(r.armR.sh.rotation.x, ease(-0.42, -0.68, fall), a)
    r.armR.sh.rotation.z = ease(r.armR.sh.rotation.z, ease(-0.32, -0.68, fall), a)
    r.armL.sh.rotation.z = ease(r.armL.sh.rotation.z, ease(0.22, 0.52, fall), a)
    r.torso.rotation.x = ease(r.torso.rotation.x, ease(0.1, -0.05, fall), a)
  }

  // landing impact cushion
  if (r.land > 0.01) {
    for (const l of [r.legL, r.legR]) {
      l.hip.rotation.x -= r.land * 0.8
      l.knee.rotation.x += r.land * 1.38
    }
    r.armR.sh.rotation.z -= r.land * 0.25
  }

  // air dash: thrown forward, one knee drawn up, the other leg and the blade streaming behind
  const d = s.dash ?? 0
  r.body.rotation.x = 0.36 * d
  r.body.position.z = -0.26 * d
  if (d > 0.01) {
    r.legL.hip.rotation.x = ease(r.legL.hip.rotation.x, -0.95, d)
    r.legL.knee.rotation.x = ease(r.legL.knee.rotation.x, 1.5, d)
    r.legR.hip.rotation.x = ease(r.legR.hip.rotation.x, 0.5, d)
    r.legR.knee.rotation.x = ease(r.legR.knee.rotation.x, 0.4, d)
    r.torso.rotation.x = ease(r.torso.rotation.x, 0.32, d)
    r.torso.rotation.y = ease(r.torso.rotation.y, 0.16, d)
    r.head.rotation.x = ease(r.head.rotation.x, -0.5, d)
    r.head.rotation.y = ease(r.head.rotation.y, -0.14, d)
    r.armR.sh.rotation.x = ease(r.armR.sh.rotation.x, 0.75, d)
    r.armR.sh.rotation.z = ease(r.armR.sh.rotation.z, -0.34, d)
    r.armR.el.rotation.x = ease(r.armR.el.rotation.x, -0.2, d)
    r.sodeR.rotation.x = r.armR.sh.rotation.x * 0.35
  }

  // dynamic kusazuri tasset flare — responds directly to hip swing so thighs never clip plates!
  const lSwing = r.legL.hip.rotation.x
  const rSwing = r.legR.hip.rotation.x
  const liftOut = (kVal: number) => Math.max(0, kVal) * 0.85
  // 0: front-left, 1: front-right, 2: left-hip, 3: right-hip, 4: back-left, 5: back-right
  r.kusazuri[0].g.rotation.x = r.kusazuri[0].baseRx - liftOut(-lSwing) - r.land * 0.35
  r.kusazuri[1].g.rotation.x = r.kusazuri[1].baseRx - liftOut(-rSwing) - r.land * 0.35
  r.kusazuri[2].g.rotation.x = r.kusazuri[2].baseRx - (moveW * 0.06 + r.air * 0.16)
  r.kusazuri[3].g.rotation.x = r.kusazuri[3].baseRx - (moveW * 0.06 + r.air * 0.16)
  r.kusazuri[4].g.rotation.x = r.kusazuri[4].baseRx - liftOut(lSwing) - r.land * 0.2
  r.kusazuri[5].g.rotation.x = r.kusazuri[5].baseRx - liftOut(rSwing) - r.land * 0.2
}

/** Night sky/lantern rim light + first-person hiding (colour off, shadow kept). */
export function updateSamuraiLook(r: SamuraiRig, hidden: boolean) {
  r.uRim.value.copy(env.c.hemiSky).multiplyScalar(0.08 + env.u.uLamps.value * 0.34)
  if (r.mats.lacquer.colorWrite === hidden) {
    for (const m of r.mats.all) {
      m.colorWrite = !hidden
      m.depthWrite = !hidden
    }
  }
}
