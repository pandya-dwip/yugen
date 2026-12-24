// Leaf-cluster foliage: one procedurally drawn atlas of leaf sprays, a card builder and the material every
// leafy plant shares. Cards carry bent ("volume") normals, so a crown is lit as one soft mass while its outline
// stays made of leaves; the tint is per vertex, so a single texture serves every species.
import * as THREE from 'three'
import { env } from '../env/environment'
import { rng } from './noise'
import { addWind } from './wind'

const COLS = 4, ROWS = 3, S = 256
export const TILE = { sakura: 0, maple: 1, broad: 2, pine: 3, fern: 4, bamboo: 5, ivy: 6, strand: 7, cedar: 8, azalea: 9, grass: 10, pad: 11 } as const
export type Tile = keyof typeof TILE

let atlas: THREE.DataTexture | undefined
export function leafAtlas() {
  if (atlas) return atlas
  const c = document.createElement('canvas')
  c.width = COLS * S
  c.height = ROWS * S
  const g = c.getContext('2d', { willReadFrequently: true })!
  const r = rng(2024)
  const lum = (v: number, warm = 0) => `rgb(${255 * Math.min(1, v + warm * 0.04)},${255 * v},${255 * Math.max(0, v - warm * 0.05)})`
  /** pointed leaf from (x, y) along `a` */
  const leaf = (x: number, y: number, len: number, wid: number, a: number, v: number) => {
    g.save()
    g.translate(x, y)
    g.rotate(a)
    g.fillStyle = lum(v)
    g.beginPath()
    g.moveTo(0, 0)
    g.quadraticCurveTo(wid, len * 0.4, 0, len)
    g.quadraticCurveTo(-wid, len * 0.4, 0, 0)
    g.fill()
    g.strokeStyle = lum(v * 0.78)
    g.lineWidth = 1
    g.beginPath()
    g.moveTo(0, 0)
    g.lineTo(0, len * 0.9)
    g.stroke()
    g.restore()
  }
  const line = (x0: number, y0: number, x1: number, y1: number, w: number, v: number) => {
    g.strokeStyle = lum(v)
    g.lineWidth = w
    g.beginPath()
    g.moveTo(x0, y0)
    g.lineTo(x1, y1)
    g.stroke()
  }
  const blossom = (x: number, y: number, R: number, v: number) => {
    const a0 = r() * 6.3, sq = 0.6 + r() * 0.4
    g.save()
    g.translate(x, y)
    g.rotate(a0)
    g.scale(1, sq)
    for (let i = 0; i < 5; i++) {
      g.rotate((Math.PI * 2) / 5)
      g.fillStyle = lum(v * (0.93 + r() * 0.07))
      g.beginPath()
      g.ellipse(0, R * 0.55, R * 0.38, R * 0.52, 0, 0, 7)
      g.fill()
    }
    g.fillStyle = `rgb(${255 * v * 0.92},${255 * v * 0.55},${255 * v * 0.62})`
    g.beginPath()
    g.arc(0, 0, R * 0.2, 0, 7)
    g.fill()
    g.restore()
  }
  const maple = (x: number, y: number, R: number, a: number, v: number) => {
    g.save()
    g.translate(x, y)
    g.rotate(a)
    g.scale(1, 0.75 + r() * 0.25)
    g.fillStyle = lum(v)
    g.beginPath()
    for (let i = 0; i < 7; i++) {
      const t = -2.1 + i * 0.7, L = R * [0.55, 0.8, 0.95, 1.05, 0.95, 0.8, 0.55][i]
      g.lineTo(Math.sin(t - 0.33) * R * 0.26, -Math.cos(t - 0.33) * R * 0.26)
      g.lineTo(Math.sin(t) * L, -Math.cos(t) * L)
    }
    g.lineTo(0, R * 0.2)
    g.closePath()
    g.fill()
    g.restore()
  }
  /** centre-weighted spot inside an irregular lobe outline */
  const spot = (max: number, ph: number) => {
    const a = r() * Math.PI * 2, R = max * (0.78 + 0.22 * Math.sin(a * 3 + ph)), d = Math.pow(r(), 0.62) * R
    return [Math.cos(a) * d, Math.sin(a) * d, d / max] as const
  }
  const tile = (t: number, f: () => void) => {
    g.save()
    g.beginPath()
    g.rect((t % COLS) * S + 2, Math.floor(t / COLS) * S + 2, S - 4, S - 4)
    g.clip()
    g.translate((t % COLS) * S + S / 2, Math.floor(t / COLS) * S + S / 2)
    f()
    g.restore()
  }

  tile(TILE.sakura, () => {
    for (let i = 0; i < 9; i++) { const [x, y] = spot(100, 1); line(0, 20, x, y, 3, 0.32) }
    for (let i = 0; i < 74; i++) { const [x, y] = spot(108, 1); blossom(x, y, 14 + r() * 7, 0.62 + (i / 74) * 0.38) }
  })
  tile(TILE.maple, () => {
    for (let i = 0; i < 8; i++) { const [x, y] = spot(100, 2); line(0, 10, x, y, 2.5, 0.35) }
    for (let i = 0; i < 58; i++) { const [x, y] = spot(100, 2); maple(x, y, 20 + r() * 11, r() * 6.3, 0.5 + (i / 58) * 0.5) }
  })
  tile(TILE.broad, () => {
    for (let i = 0; i < 9; i++) { const [x, y] = spot(100, 3); line(0, 10, x, y, 3, 0.35) }
    for (let i = 0; i < 110; i++) { const [x, y] = spot(100, 3); leaf(x, y, 24 + r() * 12, 9 + r() * 4, Math.atan2(y, x) - Math.PI / 2 + (r() - 0.5) * 2, 0.45 + (i / 110) * 0.55) }
  })
  tile(TILE.pine, () => {
    // upward fans of needles rising from a few shoots along the bottom
    for (let s = 0; s < 7; s++) {
      const x0 = -84 + s * 28 + (r() - 0.5) * 12, y0 = 112 - r() * 26 - (1 - Math.abs(s - 3) / 4) * 34
      line(x0 * 0.6, 126, x0, y0, 4, 0.35)
      for (let i = 0; i < 34; i++) {
        const a = -Math.PI / 2 + (r() - 0.5) * 2.7, L = 48 + r() * 42
        line(x0, y0, x0 + Math.cos(a) * L, y0 + Math.sin(a) * L, 2.1, 0.45 + r() * 0.55)
      }
    }
  })
  tile(TILE.fern, () => {
    line(0, 126, 0, -118, 3, 0.55)
    for (let i = 0; i < 24; i++) {
      const y = 112 - i * 9.6, w = Math.sin(Math.PI * Math.min(1, 0.16 + (i / 24) * 0.86)) * 78 + 5
      for (const sd of [-1, 1]) leaf(0, y, w, 7.5, sd * -1.25, 0.6 + (i / 24) * 0.35 + (sd > 0 ? 0.05 : 0))
    }
  })
  tile(TILE.bamboo, () => {
    line(0, -126, 0, -30, 3, 0.6)
    for (let i = 0; i < 26; i++) {
      const y = -118 + r() * 110, a = (r() - 0.5) * 2.5
      leaf((r() - 0.5) * 12, y, 74 + r() * 50, 9.5, a, 0.5 + (i / 26) * 0.5)
    }
  })
  const strand = (each: (x: number, y: number, k: number) => void, n: number) => {
    for (let s = 0; s < 5; s++) {
      const x0 = -78 + s * 39 + (r() - 0.5) * 14, len = 150 + r() * 98
      let px = x0, py = -127
      for (let i = 1; i <= n; i++) {
        const y = -127 + (i / n) * len, x = x0 + Math.sin(i * 0.5 + s) * 6
        line(px, py, x, y, 2, 0.4)
        each(x, y, i / n)
        px = x
        py = y
      }
    }
  }
  tile(TILE.ivy, () => strand((x, y, k) => { for (const sd of [-1, 1]) leaf(x, y, 21 * (1.1 - k * 0.5) + r() * 5, 11 * (1.1 - k * 0.5), sd * (0.9 + r() * 0.6), 0.5 + r() * 0.5) }, 17))
  tile(TILE.strand, () => strand((x, y, k) => { for (let q = 0; q < 2; q++) blossom(x + (r() - 0.5) * 20, y + (r() - 0.5) * 8, 12.5 * (1.12 - k * 0.45), 0.66 + r() * 0.34) }, 15))
  tile(TILE.cedar, () => {
    line(0, -126, 0, 100, 4, 0.4)
    for (let i = 0; i < 30; i++) {
      const y = -120 + i * 7.6, w = (0.42 + 0.58 * Math.sin(Math.PI * Math.min(1, 0.2 + (i / 30) * 0.85))) * 104
      for (const sd of [-1, 1]) {
        const a = 0.55 + r() * 0.25, x1 = Math.cos(a) * w * sd, y1 = y + Math.sin(a) * w * 0.62
        line(0, y, x1, y1, 2.4, 0.45)
        for (let q = 1; q <= 9; q++) { const t = q / 9; line(x1 * t, y + (y1 - y) * t, x1 * t + sd * (5 + r() * 6), y + (y1 - y) * t + 13 + r() * 5, 2.6, 0.48 + r() * 0.5) }
      }
    }
  })
  tile(TILE.azalea, () => {
    for (let i = 0; i < 90; i++) { const [x, y] = spot(108, 4); leaf(x, y, 17 + r() * 7, 7, r() * 6.3, 0.36 + (i / 90) * 0.3) }
    for (let i = 0; i < 20; i++) { const [x, y] = spot(100, 4); blossom(x, y, 14 + r() * 5, 0.86 + r() * 0.14) }
  })
  tile(TILE.grass, () => {
    for (let i = 0; i < 26; i++) { const x = (r() - 0.5) * 120; leaf(x, 126, 110 + r() * 130, 7 + r() * 4, Math.PI + (r() - 0.5) * 0.7 + x * 0.003, 0.55 + r() * 0.45) }
  })
  tile(TILE.pad, () => {
    g.fillStyle = lum(0.82)
    g.beginPath()
    g.moveTo(0, 0)
    g.arc(0, 0, 112, 0.22, Math.PI * 2 - 0.22)
    g.closePath()
    g.fill()
    for (let i = 0; i < 13; i++) { const a = 0.3 + (i / 12) * (Math.PI * 2 - 0.6); line(0, 0, Math.cos(a) * 104, Math.sin(a) * 104, 2, 0.66) }
  })

  // copy out as raw bytes: transparent texels take their tile's mean colour, so mip levels get no dark fringe
  const img = g.getImageData(0, 0, c.width, c.height), d = img.data
  for (let t = 0; t < COLS * ROWS; t++) {
    const x0 = (t % COLS) * S, y0 = Math.floor(t / COLS) * S
    let n = 0, R = 0, G = 0, B = 0
    for (let y = y0; y < y0 + S; y += 2) for (let x = x0; x < x0 + S; x += 2) {
      const i = (y * c.width + x) * 4
      if (d[i + 3] > 200) n++, (R += d[i]), (G += d[i + 1]), (B += d[i + 2])
    }
    if (n) for (let y = y0; y < y0 + S; y++) for (let x = x0; x < x0 + S; x++) {
      const i = (y * c.width + x) * 4
      if (d[i + 3] < 60) (d[i] = R / n), (d[i + 1] = G / n), (d[i + 2] = B / n)
    }
  }
  atlas = new THREE.DataTexture(new Uint8Array(d.buffer), c.width, c.height, THREE.RGBAFormat)
  atlas.colorSpace = THREE.SRGBColorSpace
  atlas.generateMipmaps = true
  atlas.minFilter = THREE.LinearMipmapLinearFilter
  atlas.magFilter = THREE.LinearFilter
  atlas.anisotropy = 4
  atlas.needsUpdate = true
  return atlas
}

/** Leafy material: atlas × vertex colour, volume normals on both faces, sun glowing through from behind, wind. */
export function leafMaterial(amp: number, weight: string, flutter: number, vertexColors = true) {
  const m = addWind(new THREE.MeshLambertMaterial({ map: leafAtlas(), vertexColors, side: THREE.DoubleSide, alphaTest: 0.42 }), amp, weight, flutter)
  const wind = m.onBeforeCompile, key = m.customProgramCacheKey()
  m.onBeforeCompile = (s, gl) => {
    wind.call(m, s, gl)
    s.uniforms.uKeyDir = env.u.uKeyDir
    s.uniforms.uKeyColor = env.u.uKeyColor
    s.fragmentShader = 'uniform vec3 uKeyDir, uKeyColor;\n' + s.fragmentShader
      // keep leaf coverage as the texture shrinks into its mip levels, or distant crowns go bald
      .replace('#include <map_fragment>', `#include <map_fragment>
        { vec2 dx = dFdx(vMapUv * vec2(${COLS * S}.0, ${ROWS * S}.0)), dy = dFdy(vMapUv * vec2(${COLS * S}.0, ${ROWS * S}.0));
          diffuseColor.a *= 1.0 + 0.28 * max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy)))); }`)
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\nvec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec3 vd = normalize((vec4(-vViewPosition, 0.0) * viewMatrix).xyz);
          float through = max(dot(vd, uKeyDir), 0.0);
          totalEmissiveRadiance += diffuseColor.rgb * uKeyColor * (0.035 + 0.13 * through * through); }`)
  }
  m.customProgramCacheKey = () => key + '-leaf'
  return m
}

const X = new THREE.Vector3(), Y = new THREE.Vector3(), N = new THREE.Vector3(), Q = new THREE.Quaternion(), Eu = new THREE.Euler()
/** Collects textured leaf cards (and plain ribbons) into one geometry. */
export class Cards {
  pos: number[] = []
  nor: number[] = []
  uv: number[] = []
  col: number[] = []
  idx: number[] = []
  /** strip of cross-sections; each row = centre, half-width vector, normal, v (0 top of the tile … 1 bottom), colour */
  strip(tile: Tile, rows: { c: THREE.Vector3; h: THREE.Vector3; n: THREE.Vector3; v: number; col: THREE.Color }[], flip = false) {
    const t = TILE[tile], e = 0.012, u0 = ((t % COLS) + e) / COLS, u1 = ((t % COLS) + 1 - e) / COLS
    rows.forEach((q, i) => {
      const v = (Math.floor(t / COLS) + e + (1 - 2 * e) * q.v) / ROWS, b = this.pos.length / 3
      this.pos.push(q.c.x - q.h.x, q.c.y - q.h.y, q.c.z - q.h.z, q.c.x + q.h.x, q.c.y + q.h.y, q.c.z + q.h.z)
      this.nor.push(q.n.x, q.n.y, q.n.z, q.n.x, q.n.y, q.n.z)
      this.uv.push(flip ? u1 : u0, v, flip ? u0 : u1, v)
      this.col.push(q.col.r, q.col.g, q.col.b, q.col.r, q.col.g, q.col.b)
      if (i) this.idx.push(b - 2, b, b - 1, b - 1, b, b + 1)
    })
  }
  /** one card centred at `c`; the euler angles orient it, `n` is the volume normal */
  card(tile: Tile, c: THREE.Vector3, w: number, h: number, rx: number, ry: number, rz: number, n: THREE.Vector3, top: THREE.Color, bottom = top, flip = false) {
    Q.setFromEuler(Eu.set(rx, ry, rz, 'YXZ'))
    X.set(w / 2, 0, 0).applyQuaternion(Q)
    Y.set(0, h / 2, 0).applyQuaternion(Q)
    this.strip(tile, [
      { c: c.clone().add(Y), h: X.clone(), n, v: 0, col: top },
      { c: c.clone().sub(Y), h: X.clone(), n, v: 1, col: bottom },
    ], flip)
  }
  geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.setIndex(this.idx)
    return g
  }
}
/** normal pointing out of a crown centred at `o`, leaning up so tops catch the light */
export const crownNormal = (p: THREE.Vector3, o: THREE.Vector3, up = 0.45) => N.copy(p).sub(o).normalize().add(X.set(0, up, 0)).normalize().clone()
