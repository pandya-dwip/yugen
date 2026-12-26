// Shared stylised human anatomy: sculpted head, eyelids that blink, ears, neck, limbs with real elbows, knees,
// calves and ankles, five-fingered hands, tabi feet and traditional footwear. Faces differ entirely by FaceO.
import * as THREE from 'three'
import {
  armSkin, ball, band, block, drape, EYE, fromThree, Geo, J, legSkin, lock, mix, Prof, smoothstep, sweep, torsoSkin, tube,
  detail, type Model, type Paint, type Ring, type Skin, type SP, type SweepO, type V3,
} from './kit'

// ---------- Head ----------
/** crown height above the chin */
const HH = 0.232
//            y      half-width front  back
const SKULL: number[][] = [
  [0.0, 0.017, 0.069, 0.0], [0.01, 0.031, 0.078, 0.012], [0.028, 0.046, 0.08, 0.032], [0.05, 0.057, 0.08, 0.05], [0.075, 0.065, 0.08, 0.066], [0.1, 0.0705, 0.08, 0.08],
  [0.125, 0.0735, 0.0785, 0.091], [0.15, 0.0755, 0.08, 0.096], [0.175, 0.073, 0.0765, 0.092], [0.198, 0.062, 0.064, 0.078], [0.216, 0.044, 0.046, 0.055], [0.227, 0.024, 0.026, 0.03], [HH, 0.0005, 0.0005, 0.0005],
]
type Bump = [x: number, y: number, sx: number, sy: number, amp: number] // mirrored when x ≠ 0
type Crease = [x0: number, y0: number, x1: number, y1: number, amp: number, w: number]
export interface FaceO {
  skin: string
  /** lips / blush / shade colours */
  lip: string
  blush?: string
  blushAmt?: number
  shade: string
  brow: string
  iris: string
  /** widths relative to the base skull at jaw, cheekbone and temple */
  jaw?: number
  cheek?: number
  width?: number
  length?: number
  chin?: number
  noseW?: number
  noseL?: number
  /** upper / lower lid openness (0–1) and outward tilt */
  eyeUp?: number
  eyeLo?: number
  eyeTilt?: number
  eyeR?: number
  lash?: number
  browY?: number
  browTilt?: number
  browArch?: number
  browW?: number
  browLen?: number
  mouthW?: number
  smile?: number
  lipFull?: number
  /** 0–1: forehead lines, crow's feet, nasolabial folds, eye bags, hollow cheeks */
  age?: number
  bumps?: Bump[]
  tint?: Paint['tint']
}

export class Head {
  f: FaceO
  bumps: Bump[]
  creases: Crease[]
  prof: Prof
  constructor(f: FaceO) {
    this.f = f
    const age = f.age ?? 0, nl = f.noseL ?? 1, nw = f.noseW ?? 1, w = f.width ?? 1
    this.prof = new Prof(SKULL.map(([y, a, b, b2]) => {
      const j = 1 - smoothstep(0.03, 0.085, y), ck = Math.exp(-(((y - 0.09) / 0.022) ** 2))
      return [y, a * w * mix(1, f.jaw ?? 1, j) * mix(1, f.cheek ?? 1, ck) - age * 0.0035 * Math.exp(-(((y - 0.058) / 0.014) ** 2)), b, b2, 0]
    }).reverse(), 2.15)
    this.bumps = [
      [0, 0.118, 0.0085 * nw, 0.02, 0.0075 * nl], [0, 0.1, 0.0085 * nw, 0.016, 0.0095 * nl], [0, 0.0835, 0.0095 * nw, 0.0085, 0.0145 * nl], // bridge → tip
      [0.0115 * nw, 0.0795, 0.0058, 0.0062, 0.0075], // nostril wings
      [0.0315, 0.112, 0.016, 0.0105, -0.0075], [0.016, 0.115, 0.006, 0.01, -0.003], // sockets
      [0.03, 0.1335, 0.02, 0.0075, 0.0042], [0, 0.133, 0.012, 0.008, 0.0022], // brow ridge
      [0.046, 0.092, 0.017, 0.012, 0.0045], // cheekbones
      [0, 0.052, 0.02, 0.013, 0.0045], [0, 0.0665, 0.0035, 0.006, -0.0016], // mouth mound, philtrum
      [0, 0.036, 0.02, 0.005, -0.0035], [0, 0.016, 0.017, 0.011, 0.0065 * (f.chin ?? 1)], // chin fold, chin
      ...(age ? ([[0.03, 0.0975, 0.013, 0.0045, 0.003 * age], [0.045, 0.062, 0.014, 0.016, -0.006 * age], [0.034, 0.036, 0.011, 0.012, 0.0032 * age]] as Bump[]) : []),
      ...(f.bumps ?? []),
    ]
    this.creases = [
      [0.0165, 0.078, 0.0285, 0.05, -0.0014 - 0.0032 * age, 0.0035],
      ...(age ? ([
        [0.0285, 0.05, 0.03, 0.034, -0.0022 * age, 0.0032], [0.017, 0.1005, 0.042, 0.0955, -0.0016 * age, 0.0028],
        [0.053, 0.114, 0.066, 0.12, -0.0022 * age, 0.0028], [0.053, 0.109, 0.066, 0.107, -0.0022 * age, 0.0028], [0.052, 0.104, 0.062, 0.096, -0.0018 * age, 0.0028],
        [0, 0.156, 0.034, 0.1585, -0.002 * age, 0.0026], [0, 0.166, 0.03, 0.1675, -0.0019 * age, 0.0026], [0, 0.176, 0.024, 0.1765, -0.0014 * age, 0.0026], [0.007, 0.128, 0.0075, 0.143, -0.0018 * age, 0.0026],
      ] as Crease[]) : []),
    ]
  }
  relief(x: number, y: number) {
    const ax = Math.abs(x)
    let d = 0
    for (const [bx, by, sx, sy, a] of this.bumps) d += a * Math.exp(-(((ax - bx) / sx) ** 2) - ((y - by) / sy) ** 2)
    return d + this.creaseAt(ax, y)
  }
  creaseAt(ax: number, y: number) {
    let d = 0
    for (const [x0, y0, x1, y1, a, w] of this.creases) {
      const dx = x1 - x0, dy = y1 - y0, t = Math.max(0, Math.min(1, ((ax - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy)))
      const q = (ax - x0 - dx * t) ** 2 + (y - y0 - dy * t) ** 2
      d += a * Math.exp(-q / (w * w)) * (1 - 0.5 * Math.abs(t - 0.5))
    }
    return d
  }
  /** Head surface point at angle phi, chin-relative height y, pushed out by off. */
  at(phi: number, y: number, off = 0): THREE.Vector3 {
    const { p, n } = this.prof.pt(phi, y)
    const c = Math.cos(phi), v = new THREE.Vector3(...p)
    if (c > 0) v.z += this.relief(v.x, y) * Math.min(1, c * 2.2)
    // at the crown the offset turns straight up, so caps and hoods close
    const k = smoothstep(0.2, HH, y)
    v.x += n[0] * off * (1 - k)
    v.y += mix(n[1], 1, k) * off
    v.z += n[2] * off * (1 - k)
    v.y = J.chin + v.y * (this.f.length ?? 1)
    return v
  }
  /** Front surface at a face-plane point (x, y above chin). */
  front(x: number, y: number, off = 0): V3 {
    const { p } = this.prof.x(x, y)
    return [x, J.chin + y * (this.f.length ?? 1), p[2] + this.relief(x, y) * Math.min(1, Math.cos(Math.asin(Math.min(1, Math.abs(x) / this.prof.row(y)[1]))) * 2.2) + off]
  }
  out(phi: number, y: number): V3 { return this.prof.pt(phi, y).n }

  /** Grid over the head between y limits; used for skin, hair caps, masks and hoods. */
  shell(cols: number, ys: (phi: number, v: number) => number, rows: number, off: (phi: number, v: number) => number, bias = 0, shade?: (phi: number, v: number) => number): Geo {
    if (detail.q < 1) (cols = Math.round(cols * 0.45)), (rows = Math.max(5, Math.round(rows * 0.45)))
    const g = new Geo(), W = cols + 1
    for (let i = 0; i <= rows; i++)
      for (let j = 0; j <= cols; j++) {
        const th = -Math.PI + (j / cols) * Math.PI * 2, phi = th - bias * Math.sin(th), v = i / rows
        const p = this.at(phi, ys(phi, v), off(phi, v))
        g.vert(p, new THREE.Vector3(), phi * 0.085, p.y, j / cols, v, 0, shade?.(phi, v) ?? 1)
      }
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const a = i * W + j; g.idx.push(a, a + W, a + 1, a + W, a + W + 1, a + 1) }
    // area normals, welded at the back seam
    const N = Array.from({ length: g.n }, () => new THREE.Vector3()), P = N.map((_, i) => new THREE.Vector3().fromArray(g.pos, i * 3))
    for (let i = 0; i < g.idx.length; i += 3) {
      const [a, b, c] = g.idx.slice(i, i + 3), n = P[b].clone().sub(P[a]).cross(P[c].clone().sub(P[a]))
      N[a].add(n), N[b].add(n), N[c].add(n)
    }
    for (let i = 0; i <= rows; i++) { const a = i * W, b = a + cols; N[a].add(N[b]); N[b].copy(N[a]) }
    N.forEach((n, i) => (n.lengthSq() < 1e-16 ? n.set(0, i < W ? 1 : -1, 0) : n.normalize()).toArray(g.nor, i * 3))
    return g
  }
}

/** Face, eyes with working lids, brows, lips and ears. */
export function addHead(m: Model, h: Head, o: { ears?: boolean; mouth?: boolean } = {}) {
  const f = h.f, L = f.length ?? 1
  // rows are dense across the face, sparse over the scalp
  const ys = [HH - 0.0002, 0.23, 0.225, 0.216, 0.204, 0.192, 0.183, 0.1765, 0.171, 0.1665, 0.162, 0.1575, 0.152, 0.146, 0.141]
  for (let y = 0.1365; y > 0.044; y -= 0.0042) ys.push(y)
  ys.push(0.04, 0.0355, 0.031, 0.026, 0.021, 0.0165, 0.012, 0.0075, 0.0035, 0.0002)
  const shade = new THREE.Color(f.shade), blush = new THREE.Color(f.blush ?? f.shade), R = ys.length - 1
  const skinTint: NonNullable<Paint['tint']> = (c, x, wy, z, u, v) => {
    const y = (wy - J.chin) / L, ax = Math.abs(x)
    if (z > 0) {
      c.lerp(blush, (f.blushAmt ?? 0.25) * Math.exp(-(((ax - 0.045) / 0.017) ** 2) - ((y - 0.083) / 0.014) ** 2))
      c.lerp(blush, 0.22 * Math.exp(-((ax / 0.011) ** 2) - ((y - 0.082) / 0.009) ** 2))
      c.lerp(shade, 0.5 * Math.exp(-(((ax - 0.0315) / 0.021) ** 2) - ((y - 0.113) / 0.013) ** 2)) // socket
      c.lerp(shade, 0.4 * Math.exp(-(((ax - 0.007) / 0.007) ** 2) - ((y - 0.0735) / 0.0035) ** 2)) // under the nose
      c.lerp(shade, 0.3 * Math.exp(-((ax / 0.018) ** 2) - ((y - 0.036) / 0.005) ** 2))
      c.lerp(shade, Math.min(0.75, -h.creaseAt(ax, y) * 210))
    }
    if (y < 0.035) c.lerp(shade, 0.35 * smoothstep(0.03, 0, y) * (z < 0.055 ? 1 : 0.3))
    f.tint?.(c, x, y, z, u, v)
  }
  m.add('skin', h.shell(46, (_p, v) => ys[Math.round(v * R)], R, () => 0, 0.74), 'head', f.skin, { ao: [0.93, 1.03], tint: skinTint })

  // eyes
  const r = f.eyeR ?? 0.0158, ey = EYE[1], ez = EYE[2]
  const up = 0.5 * (f.eyeUp ?? 1), lo = 0.36 * (f.eyeLo ?? 1), tilt = f.eyeTilt ?? 0.08, span = 1.02
  const lidEdge = (s: number, u: number, top: boolean) => { const k = Math.pow(Math.max(0, 1 - u * u), 0.72); return (top ? up : -lo) * k + tilt * u * s - 0.02 }
  const onEye = (cx: number, az: number, el: number, rad: number) => new THREE.Vector3(cx + Math.sin(az) * Math.cos(el) * rad, ey + Math.sin(el) * rad * 0.98, ez + Math.cos(az) * Math.cos(el) * rad)
  for (const s of [1, -1]) {
    const cx = s * EYE[0]
    m.add('skin', ball([cx, ey, ez], r, 14), 'head', '#e9e4da', { ao: [0.95, 0.86] })
    // iris → pupil → catch-light, as caps on the eyeball
    const cap = (ang: number, k: number, dx: number, dy: number) => fromThree(new THREE.SphereGeometry(r * k, 14, 4, 0, Math.PI * 2, 0, ang)).at([0, 0, 0], [Math.PI / 2, 0, 0]).at([cx, ey, ez], [-dy, dx, 0])
    m.add('skin', cap(0.52, 1.012, -s * 0.03, 0.02), 'head', f.iris, { ao: [1.25, 0.6] })
    m.add('skin', cap(0.27, 1.022, -s * 0.03, 0.02), 'head', '#0d0a09')
    m.add('skin', cap(0.09, 1.034, 0.17, 0.2), 'head', '#ffffff', { ao: [1.6, 1.6] })
    // lids: patches hugging the eyeball whose edges meet at the corners
    for (const top of [true, false]) {
      const g = new Geo(), U = 16, V = 4, rl = r * (top ? 1.085 : 1.07)
      for (let j = 0; j <= V; j++)
        for (let i = 0; i <= U; i++) {
          const u = ((i / U) * 2 - 1) * 1.42, e0 = lidEdge(1, Math.max(-1, Math.min(1, u)) * s, top), el = mix(e0, top ? 1.35 : -1.3, j / V), p = onEye(cx, u * span, el, rl - (j === 0 ? r * 0.02 : 0))
          g.vert(p, p.clone().sub(new THREE.Vector3(cx, ey, ez)).normalize(), u * 0.01, el * 0.01, i / U, j / V, 0)
        }
      for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const a = j * (U + 1) + i, b = a + U + 1; g.idx.push(...(top ? [a, a + 1, b, b, a + 1, b + 1] : [a, b, a + 1, b, b + 1, a + 1])) }
      m.add('skin', g, top ? 'lid' : 'head', f.skin, { ao: [1, 1], tint: (c, _x, _y, _z, _u, v) => c.lerp(shade, top ? 0.5 * (1 - v) + 0.12 : 0.35 * (1 - v)) })
    }
    // lash line gives the eye its graphic read at gameplay distance
    const lash = f.lash ?? 1, pts: V3[] = [], wing = 1.12
    for (let i = 0; i <= 8; i++) { const u = ((i / 8) * 2 - 1) * wing; pts.push(onEye(cx, u * s * span, lidEdge(1, Math.max(-1, Math.min(1, u)) , true) + (Math.abs(u) > 1 ? 0.02 : 0), r * 1.1).toArray() as V3) }
    m.add('hair', tube(pts, pts.map((_, i) => 0.00125 * lash * (0.35 + 0.9 * Math.sin(Math.min(1, (i / 8) * 0.75 + 0.2) * Math.PI))), { seg: 5, sub: 2 }), 'lid', '#1a1310')
    // brow
    const bw = f.browW ?? 0.0075, by = f.browY ?? 0.1355, arch = f.browArch ?? 0.004, bt = f.browTilt ?? 0, bl = f.browLen ?? 0.041
    const bp: SP[] = []
    for (let i = 0; i <= 5; i++) { const t = i / 5, x = 0.0125 + bl * t; bp.push({ p: h.front(s * x, by + bt * (t - 0.5) * 0.02 + arch * Math.sin(Math.pow(t, 0.8) * Math.PI), 0.0012), n: [s * x * 7, 0.25, 1] }) }
    m.add('hair', band(bp, [0.45, 0.95, 1, 0.85, 0.55, 0.12].map((k) => k * bw), 0.0042, { sub: 2 }), 'head', f.brow, { ao: [0.9, 1.05] })
    if (o.ears !== false) ear(m, h, s)
  }
  if (o.mouth !== false) {
    const w = f.mouthW ?? 0.022, sm = f.smile ?? 0.2, full = f.lipFull ?? 1, my = 0.0505
    const line = (t: number, dy: number, off: number): V3 => h.front(t * w, my + dy + sm * 0.005 * Math.abs(t) ** 2.6, off)
    const T = [-1, -0.7, -0.35, 0, 0.35, 0.7, 1]
    const lip = (dy: number, th: number, off: number, bow = 0) => sweep(T.map((t) => { const k = Math.pow(1 - t * t * 0.96, 0.7); return { p: line(t, dy * k - bow * Math.exp(-((t / 0.18) ** 2)), off), a: th * k + 0.0004, b: 0.0028 * k + 0.0005, b2: 0.003 } }), { seg: 8, sub: 2, caps: 3, ref: [0, 0.1, 1] })
    m.add('skin', lip(0.0029, 0.0027 * full, 0.0004, 0.0006), 'head', f.lip, { ao: [0.82, 0.95] })
    m.add('skin', lip(-0.0033, 0.0034 * full, 0.0002), 'head', f.lip, { ao: [0.95, 1.06] })
    m.add('skin', tube(T.map((t) => line(t * 1.06, 0, 0.0024 - 0.0022 * t * t)), T.map((t) => 0.00085 * (1.15 - t * t * 0.6)), { seg: 5, sub: 2 }), 'head', '#5a2f28')
  }
}

function ear(m: Model, h: Head, s: number) {
  const y = 0.101, base = h.at(s * Math.PI * 0.545, y), g = fromThree(new THREE.SphereGeometry(1, 14, 12)), v = new THREE.Vector3()
  for (let i = 0; i < g.n; i++) {
    v.fromArray(g.pos, i * 3)
    const lobe = smoothstep(0.1, -1, v.y), rr = Math.hypot(v.y, v.z)
    v.z *= 0.0175 * (1 - 0.42 * lobe)
    v.x = v.x * 0.0068 - (v.x > 0 ? 0.0085 * Math.exp(-((rr / 0.62) ** 4)) : 0) // concha hollow inside the helix rim
    v.y *= 0.031
    v.toArray(g.pos, i * 3)
  }
  const lum = (c: THREE.Color, _x: number, _y: number, _z: number, u: number, vv: number) => { const d = Math.hypot((u - 0.5) * 3, (vv - 0.5) * 2.4); c.multiplyScalar(mix(0.8, 1.03, Math.min(1, d * 1.6))) }
  g.at([0, 0, 0], [0.12, 0, 0], [s, 1, 1]).at([base.x + s * 0.0055, base.y, base.z - 0.004], [0, s * -0.42, s * -0.1])
  m.add('skin', g, 'head', h.f.skin, { ao: [0.92, 1], tint: lum })
}

/** Neck from the collar pit up into the skull. */
export function addNeck(m: Model, skin: string, shade: string, girth = 1, chest = true) {
  const g = girth, rows: Ring[] = [
    { p: [0, 1.56, -0.02], a: 0.046 * g, b: 0.046 * g }, { p: [0, 1.525, -0.016], a: 0.048 * g, b: 0.047 * g }, { p: [0, 1.49, -0.014], a: 0.049 * g, b: 0.048 * g },
    { p: [0, 1.455, -0.014], a: 0.056 * g, b: 0.05 * g }, { p: [0, 1.43, -0.012], a: 0.082 * g, b: 0.062, b2: 0.062 },
  ]
  if (chest) rows.push({ p: [0, 1.395, -0.008], a: 0.125, b: 0.086, b2: 0.08 }, { p: [0, 1.33, 0], a: 0.13, b: 0.098, b2: 0.08 }, { p: [0, 1.25, 0], a: 0.12, b: 0.1, b2: 0.08 })
  const sh = new THREE.Color(shade)
  m.add('skin', sweep(rows, { seg: 20, sub: 2 }), torsoSkin, skin, {
    ao: [1, 0.86],
    tint: (c, x, y, z) => {
      if (z < 0) return
      c.lerp(sh, 0.4 * Math.exp(-(((Math.abs(x) - 0.012 - (y - 1.425) * 0.42) / 0.006) ** 2)) * smoothstep(1.41, 1.44, y)) // sternomastoid
      c.lerp(sh, 0.45 * Math.exp(-(((y - 1.418 + Math.abs(x) * 0.12) / 0.006) ** 2)) * smoothstep(0.01, 0.03, Math.abs(x))) // collarbones
    },
  })
}

// ---------- Arms & hands ----------
/** Arm centre-line rings at a given girth (metres added by `off`): deltoid → biceps → elbow → forearm → wrist. */
export function armRings(s: number, off = 0, y0 = 1.44, y1: number = J.wrY - 0.006, k = 1): Ring[] {
  const X = J.shX
  const R: [number, number, number, number, number, number][] = [
    [X - 0.08, 1.411, -0.008, 0.03, 0.044, 0.046], [X - 0.036, 1.394, -0.006, 0.04, 0.05, 0.051], [X - 0.008, 1.357, -0.003, 0.046, 0.052, 0.052], [X + 0.001, 1.305, 0, 0.045, 0.05, 0.048],
    [X + 0.002, 1.24, 0, 0.041, 0.047, 0.043], [X, 1.17, 0, 0.037, 0.039, 0.041], [X, J.elY, -0.002, 0.035, 0.035, 0.04], [X, 1.065, 0.001, 0.036, 0.041, 0.037],
    [X, 1.0, 0.002, 0.033, 0.038, 0.033], [X, 0.93, 0.001, 0.026, 0.029, 0.026], [X, J.wrY, 0, 0.0195, 0.0245, 0.0235], [X, J.wrY - 0.012, 0, 0.0185, 0.0255, 0.0245],
  ]
  return R.filter((r) => r[1] <= y0 && r[1] >= y1 - 0.007).map(([x, y, z, a, b, b2]) => ({ p: [s * x, y, z], a: a * k + off, b: b * k + off, b2: b2 * k + off }))
}
export type HandPose = 'relaxed' | 'grip' | 'open' | 'pluck'
/** Hand at the wrist, palm facing the thigh, thumb forward. */
export function addHand(m: Model, s: number, skin: string, shade: string, pose: HandPose = 'relaxed', k = 1, gloveCol?: string) {
  const X = s * J.shX, Y = J.wrY, M = -s, bone = s > 0 ? 'haL' : 'haR', col = gloveCol ?? skin, mat = gloveCol ? 'cloth' : 'skin'
  const sk: Skin = (_x, y) => { const t = 1 - smoothstep(Y - 0.02, Y + 0.018, y); return [[s > 0 ? 'elL' : 'elR', 1 - t], [bone, t]] }
  const at = (x: number, y: number, z: number): V3 => [X + M * x * k, Y - y * k, z * k]
  m.add(mat, sweep([
    { p: at(0, -0.012, 0), a: 0.0185 * k, b: 0.0245 * k }, { p: at(0, 0.012, 0.002), a: 0.0175 * k, b: 0.028 * k }, { p: at(0.001, 0.038, 0.002), a: 0.0165 * k, b: 0.036 * k, b2: 0.035 * k, n: 2.5 },
    { p: at(0.002, 0.066, 0), a: 0.0148 * k, b: 0.0385 * k, b2: 0.0385 * k, n: 2.8 }, { p: at(0.002, 0.086, 0), a: 0.012 * k, b: 0.0375 * k, b2: 0.037 * k, n: 2.8 }, { p: at(0.002, 0.092, 0), a: 0.006 * k, b: 0.034 * k, n: 2.8 },
  ], { seg: 14, sub: 2, caps: 2 }), sk, col, { ao: [0.95, 1], tint: (c, _x, y) => c.lerp(new THREE.Color(shade), gloveCol ? 0 : 0.25 * smoothstep(Y - 0.06, Y - 0.095, y)) })
  // thenar pad
  m.add(mat, ball(at(0.007, 0.036, 0.024), [0.0125 * k, 0.027 * k, 0.0145 * k], 8, [-0.35, 0, 0]), bone, col, { ao: [0.95, 1] })
  const curl: Record<HandPose, [number, number, number][]> = {
    relaxed: [[0.18, 0.4, 0.34], [0.27, 0.52, 0.4], [0.34, 0.6, 0.44], [0.42, 0.65, 0.46]],
    grip: [[1.0, 1.5, 1.0], [1.05, 1.52, 1.0], [1.08, 1.54, 1.0], [1.1, 1.56, 1.0]],
    open: [[0.02, 0.1, 0.1], [0.05, 0.12, 0.12], [0.09, 0.16, 0.14], [0.14, 0.2, 0.16]],
    pluck: [[0.7, 0.75, 0.4], [0.85, 0.95, 0.55], [0.95, 1.1, 0.7], [1.05, 1.2, 0.8]],
  }
  const len = [0.074, 0.082, 0.077, 0.061], zb = [0.0272, 0.0092, -0.0092, -0.0268], splay = [0.07, 0.015, -0.035, -0.1]
  for (let i = 0; i < 4; i++) {
    let a = 0, x = 0.002, y = 0.082, z = zb[i]
    const pts: V3[] = [at(x, y, z)]
    for (let q = 0; q < 3; q++) {
      a += curl[pose][i][q]
      const l = len[i] * [0.44, 0.31, 0.25][q]
      // two samples per phalanx keep knuckles readable
      for (const f of [0.5, 0.5]) { x += Math.sin(a) * l * f; y += Math.cos(a) * l * f; z += splay[i] * l * f; pts.push(at(x, y, z)) }
    }
    const R = 0.0088 * (i === 3 ? 0.86 : 1) * k
    m.add(mat, tube(pts, [1.02, 0.95, 1, 0.88, 0.93, 0.82, 0.5].map((q) => q * R), { seg: 7, sub: 1, caps: 3 }), bone, col, { ao: [0.94, 1.02], tint: (c, _x, _y, _z, _u, v) => c.lerp(new THREE.Color(shade), gloveCol ? 0 : 0.18 + 0.12 * Math.sin(v * 18)) })
  }
  const th: Record<HandPose, V3[]> = {
    relaxed: [[0.004, 0.022, 0.026], [0.012, 0.043, 0.04], [0.017, 0.064, 0.047], [0.021, 0.083, 0.048]],
    open: [[0.002, 0.022, 0.026], [0.006, 0.04, 0.045], [0.01, 0.056, 0.058], [0.013, 0.071, 0.067]],
    grip: [[0.004, 0.026, 0.026], [0.02, 0.046, 0.038], [0.039, 0.062, 0.036], [0.05, 0.078, 0.026]],
    pluck: [[0.004, 0.024, 0.026], [0.017, 0.045, 0.038], [0.029, 0.066, 0.04], [0.036, 0.086, 0.035]],
  }
  m.add(mat, tube(th[pose].map((p) => at(...p)), [0.0118, 0.0106, 0.0094, 0.0055].map((r) => r * k), { seg: 8, sub: 2 }), bone, col, { ao: [0.95, 1.02] })
}
/** Bare arm; clothing covers what it covers, nothing below is missing. */
export function addArm(m: Model, s: number, skin: string, shade: string, pose: HandPose, k = 1, y0 = 1.2) {
  m.add('skin', sweep(armRings(s, 0, y0, undefined, k), { seg: 12, sub: 2, caps: 1 }), armSkin(s), skin, { ao: [1, 0.92] })
  addHand(m, s, skin, shade, pose, mix(1, k, 0.6))
}

// ---------- Legs ----------
/** Hip → thigh → knee (patella) → calf → ankle, one continuous centre-line. */
export function legRings(s: number, off: number | ((y: number) => number) = 0, y0 = 0.93, y1 = 0.05, k = 1): Ring[] {
  const X = J.hipX
  const R: [number, number, number, number, number, number][] = [
    [X - 0.006, 0.93, -0.004, 0.084, 0.085, 0.1], [X - 0.002, 0.87, -0.002, 0.083, 0.086, 0.096], [X + 0.001, 0.78, 0.002, 0.076, 0.082, 0.082], [X + 0.001, 0.68, 0.004, 0.066, 0.073, 0.069],
    [X, 0.58, 0.004, 0.056, 0.061, 0.056], [X, 0.53, 0.004, 0.0525, 0.057, 0.051], [X, J.kneeY, 0.004, 0.0515, 0.059, 0.047], [X, 0.44, 0.001, 0.0475, 0.05, 0.048], [X + 0.001, 0.385, -0.004, 0.05, 0.046, 0.058],
    [X + 0.002, 0.32, -0.006, 0.0505, 0.043, 0.06], [X + 0.001, 0.24, -0.006, 0.042, 0.038, 0.048], [X, 0.17, -0.005, 0.0325, 0.033, 0.036], [X, 0.115, -0.006, 0.0285, 0.031, 0.0315], [X, J.ankY, -0.006, 0.0305, 0.034, 0.034], [X, 0.05, -0.004, 0.031, 0.042, 0.038],
  ]
  return R.filter((r) => r[1] <= y0 && r[1] >= y1).map(([x, y, z, a, b, b2]) => { const f = typeof off === 'number' ? off : off(y); return { p: [s * x, y, z], a: a * k + f, b: b * k + f, b2: b2 * k + f } })
}
export function addLeg(m: Model, s: number, skin: string, shade: string, k = 1, y0 = 0.93) {
  const sh = new THREE.Color(shade)
  m.add('skin', sweep(legRings(s, 0, y0, 0.05, k), { seg: 16, sub: 2 }), legSkin(s), skin, { ao: [0.96, 0.9], tint: (c, _x, y, z) => { if (z > 0) c.lerp(sh, 0.28 * Math.exp(-(((y - 0.452) / 0.012) ** 2))) } })
}
/** Loose trouser leg: one continuous tube from hip to hem with folds that gather at the knee. */
export function trouser(s: number, girth: [number, number][], y1: number, o: SweepO & { flat?: number } = {}): Geo {
  const at = (y: number) => { for (let i = 1; i < girth.length; i++) if (y >= girth[i][0]) { const [a, b] = [girth[i - 1], girth[i]]; return mix(b[1], a[1], (y - b[0]) / (a[0] - b[0])) } return girth[girth.length - 1][1] }
  // over the hips the cloth takes the shape of the seat, both legs meeting at the centre seam
  const X = J.hipX, hips: Ring[] = [[X - 0.018, 0.985, 0, 0.088, 0.1, 0.1], [X - 0.012, 0.93, -0.003, 0.098, 0.106, 0.116], [X - 0.006, 0.87, -0.003, 0.094, 0.103, 0.116], [X - 0.001, 0.79, 0, 0.084, 0.09, 0.098]].map(([x, y, z, a, b, b2]) => ({ p: [s * x, y, z] as V3, a, b, b2 }))
  const rows = [...hips, ...legRings(s, 0, 0.7, y1 + 0.02)].map((r) => { const f = at(r.p[1]); return { ...r, p: [r.p[0] + s * f * 0.25, r.p[1], r.p[2]] as V3, a: r.a + f * 0.8, b: r.b + f, b2: (r.b2 ?? r.b) + f } })
  const last = rows[rows.length - 1], f = at(y1), g = at(last.p[1])
  rows.push({ ...last, p: [last.p[0], y1, last.p[2]], a: last.a + f - g, b: last.b + f - g, b2: last.b2 + f - g })
  return sweep(rows, { seg: 20, sub: 2, thick: 0.005, lineFrom: 0.8, fold: drape(0.008, 5, 9, s * 1.3, 0.25), foldAmp: 0.009, ...o })
}

/** Cord or strap hoop around a leg. */
export function legHoop(s: number, y: number, off: number, th: number, h = th * 2): Geo {
  const R = legRings(s, 0, 0.94, 0.05)
  let i = 1
  while (i < R.length - 1 && y < R[i].p[1]) i++
  const A = R[i - 1], B = R[i], t = (A.p[1] - y) / (A.p[1] - B.p[1]), a = mix(A.a, B.a, t), b = mix(A.b, B.b, t), b2 = mix(A.b2!, B.b2!, t), x = mix(A.p[0], B.p[0], t), z = mix(A.p[2], B.p[2], t)
  return sweep([[0.5, 0], [0.32, 0.8], [-0.32, 0.8], [-0.5, 0]].map(([q, k]) => ({ p: [x, y + q * h, z] as V3, a: a + off + k * th, b: b + off + k * th, b2: b2 + off + k * th })), { seg: 18, sub: 1, linear: true })
}

// ---------- Feet ----------
/** Foot from heel to toe. 'tabi' has the split big toe; 'bare' has five toes. Sole sits at y = 0. */
export function addFoot(m: Model, s: number, kind: 'tabi' | 'bare', col: string, shade: string, k = 1) {
  const X = s * J.hipX, bone = s > 0 ? 'anL' : 'anR', mat = kind === 'bare' ? 'skin' : 'cloth', out = 0.05
  const x = (z: number) => X + s * (z > 0 ? z * out * 2 : 0)
  // rings run heel → ball with a flat sole: centre height = b2
  const ring = (z: number, a: number, top: number, dx = 0): Ring => ({ p: [x(z) + s * dx, 0.013, z], a: a * k, b: (top - 0.013) * k, b2: 0.0122, n: 2.4 })
  m.add(mat, sweep([ring(-0.0575, 0.006, 0.03), ring(-0.052, 0.02, 0.05), ring(-0.036, 0.0285, 0.078), ring(-0.012, 0.0325, 0.1), ring(0.014, 0.0335, 0.094), ring(0.042, 0.034, 0.072), ring(0.075, 0.038, 0.053, 0.002), ring(0.105, 0.0415, 0.04, 0.003), ring(0.126, 0.041, 0.031, 0.003), ring(0.136, 0.034, 0.022, 0.002)], { seg: 16, sub: 2, caps: 3, ref: [0, 1, 0] }), bone, col, { ao: [0.82, 1] })
  if (kind === 'tabi') {
    const toe = (dx: number, a: number, h: number, len: number, z0: number) => sweep([ring(z0, a * 0.95, h, dx), ring(z0 + len * 0.45, a, h * 0.94, dx), ring(z0 + len * 0.8, a * 0.82, h * 0.78, dx * 0.92), ring(z0 + len, a * 0.35, h * 0.55, dx * 0.85)], { seg: 12, sub: 2, caps: 3, ref: [0, 1, 0] })
    m.add(mat, toe(-0.0245, 0.0155, 0.034, 0.07, 0.106), bone, col, { ao: [0.82, 1] })
    m.add(mat, toe(0.0175, 0.0245, 0.031, 0.055, 0.106), bone, col, { ao: [0.82, 1] })
  } else {
    const Z = [0.168, 0.166, 0.16, 0.151, 0.139], D = [-0.026, -0.0075, 0.007, 0.0205, 0.0325], A = [0.0125, 0.0086, 0.0082, 0.0078, 0.0076]
    for (let i = 0; i < 5; i++) {
      m.add('skin', tube([[x(0.11) + s * D[i], 0.018, 0.108], [x(0.13) + s * D[i], 0.018, Z[i] - 0.02], [x(0.15) + s * D[i], 0.0125, Z[i] - 0.006], [x(0.16) + s * D[i], 0.01, Z[i]]], [A[i], A[i] * 1.02, A[i], A[i] * 0.5], { seg: 8, sub: 2 }), bone, col, { ao: [0.88, 1.02], tint: (c) => c.lerp(new THREE.Color(shade), 0.12) })
    }
  }
}
/** Footbed outline swept top → bottom. */
function sole(s: number, y0: number, h: number, grow = 0, toe = 0): Geo {
  const g = new Geo(), N = 26, X = s * J.hipX, out: [number, number][] = []
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2, c = Math.cos(a), z = 0.056 + c * (0.122 + grow + (c > 0 ? toe : 0)), t = (z + 0.066) / 0.244
    const w = mix(0.035, 0.048, smoothstep(0.1, 0.75, t)) + grow
    out.push([X + s * (Math.max(0, z) * 0.1 + 0.002) + Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), 0.62) * w, z])
  }
  const loop = (y: number, k: number, ny: number) => out.map(([x, z]) => { const cx = X + s * 0.007, n = new THREE.Vector3((x - cx) * 2.4, ny, z - 0.056).normalize(); return g.vert(new THREE.Vector3(cx + (x - cx) * k, y, 0.056 + (z - 0.056) * k), n, x, z, 0.5, 0.5, 0) })
  const b = Math.min(0.004, h * 0.25), L = [loop(y0, 0.955, 0.5), loop(y0 - b, 1, 0.1), loop(y0 - h + b, 1, -0.1), loop(y0 - h, 0.955, -0.5)]
  for (let r = 0; r < 3; r++) for (let i = 0; i < N; i++) { const j = (i + 1) % N, [a, c, d, e] = [L[r][i], L[r + 1][i], L[r + 1][j], L[r][j]]; g.idx.push(a, c, e, c, d, e) }
  for (const [y, ny] of [[y0, 1], [y0 - h, -1]]) {
    const n = new THREE.Vector3(0, ny, 0), c = g.vert(new THREE.Vector3(X + s * 0.007, y, 0.056), n, X, 0.056, 0.5, 0.5, 0)
    const r = out.map(([x, z]) => { const cx = X + s * 0.007; return g.vert(new THREE.Vector3(cx + (x - cx) * 0.955, y, 0.056 + (z - 0.056) * 0.955), n, x, z, 0.5, 0.5, 0) })
    for (let i = 0; i < N; i++) g.idx.push(...(ny > 0 ? [c, r[i], r[(i + 1) % N]] : [c, r[(i + 1) % N], r[i]]))
  }
  return g
}
/** Traditional footwear under the foot; returns how far it lifts the wearer. */
export function addShoe(m: Model, s: number, kind: 'zori' | 'geta' | 'waraji' | 'jikatabi', o: { sole: string; strap: string; bed?: string; cord?: string }): number {
  const bone = s > 0 ? 'anL' : 'anR', X = s * J.hipX, fx = (z: number) => X + s * z * 0.1
  // hanao thong: between the toes and back over the instep to each side
  const thong = (r: number, back: number, mat: 'cloth' | 'straw') => {
    for (const d of [-1, 1]) m.add(mat, tube([[fx(0.122) - s * 0.0095, 0.006, 0.122], [fx(0.115) - s * 0.0095, 0.0465, 0.112], [fx(0.08) + d * 0.026, 0.056, 0.075], [fx(0.04) + d * 0.04, 0.034, 0.04], [fx(back) + d * 0.04, 0.0, back]], [r * 0.9, r * 1.1, r * 1.15, r, r * 0.8], { seg: 8, sub: 3 }), bone, o.strap, { ao: [0.85, 1.05] })
  }
  if (kind === 'geta') {
    m.add('wood', sole(s, 0, 0.016, 0.002, 0.004), bone, o.sole, { ao: [0.8, 1.05] })
    for (const z of [-0.005, 0.088]) m.add('wood', block(0.086, 0.036, 0.021, [fx(z) + s * 0.002, -0.032, z]), bone, o.sole, { ao: [0.66, 0.86] })
    thong(0.0062, 0.018, 'cloth')
    return 0.05
  }
  if (kind === 'jikatabi') {
    // split-toed work boots: thin stitched rubber-black sole
    m.add('leather', sole(s, 0.004, 0.016, -0.001), bone, o.sole, { ao: [0.7, 0.95] })
    return 0.012
  }
  m.add('straw', sole(s, 0, 0.013, 0.002), bone, o.bed ?? o.sole, { ao: [0.86, 1.04] })
  m.add(kind === 'zori' ? 'leather' : 'straw', sole(s, -0.012, 0.008, 0.0045), bone, o.sole, { ao: [0.7, 0.9] })
  thong(kind === 'zori' ? 0.0062 : 0.0045, 0.012, kind === 'zori' ? 'cloth' : 'straw')
  if (kind === 'waraji') {
    // straw ankle ties: heel loop, side eyelets, two turns above the ankle
    const c = o.cord ?? o.strap
    m.add('straw', tube([[X + 0.041, 0.004, 0.03], [X + 0.037, 0.035, -0.02], [X + 0.02, 0.05, -0.052], [X, 0.054, -0.06], [X - 0.02, 0.05, -0.052], [X - 0.037, 0.035, -0.02], [X - 0.041, 0.004, 0.03]], 0.0038, { seg: 6, sub: 3 }), bone, c)
    for (const [y, t, r] of [[0.098, 0.12, 0.0385], [0.108, -0.1, 0.0375]]) {
      const pts: V3[] = []
      for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI * 2; pts.push([X + Math.sin(a) * r, y + Math.cos(a) * t * 0.1, -0.005 + Math.cos(a) * (r + 0.004)]) }
      m.add('straw', tube(pts, 0.0036, { seg: 6, sub: 1, caps: 0, ref: [0, 1, 0] }), bone, c)
    }
    for (const d of [-1, 1]) m.add('straw', tube([[X + d * 0.037, 0.032, -0.012], [X + d * 0.03, 0.075, 0.03], [X - d * 0.004, 0.103, 0.038]], 0.0034, { seg: 6, sub: 3 }), bone, c)
  }
  return 0.02
}

// ---------- Hair ----------
export interface CapO {
  col: string
  hi?: string
  /** hairline height above the chin at each angle */
  line: (phi: number) => number
  th?: number
  /** strand ridge count and depth */
  n?: number
  ridge?: number
  /** thickness kept at the hairline */
  edge?: number
  flow?: number
  /** colour of greying temples */
  grey?: string
}
/** Hair mass covering the scalp down to a hairline, with combed ridges. */
export function hairCap(m: Model, h: Head, o: CapO) {
  const th = o.th ?? 0.012, n = o.n ?? 26, rd = o.ridge ?? 0.0022, fl = o.flow ?? 1.2
  const wave = (p: number, v: number) => Math.sin(p * n + Math.sin(v * 3 + p * 3) * fl) * 0.65 + Math.sin(p * (n * 0.45 | 0) + 1.7 + v * 2) * 0.35
  const g = h.shell(72, (p, v) => HH - 0.0004 - (HH - o.line(p)) * v * v, 12, (p, v) => (v === 1 ? -0.003 : mix(th, o.edge ?? 0.004, smoothstep(0.55, 0.97, v)) + wave(p, v) * rd * smoothstep(0, 0.35, v)), 0.15, (p, v) => 1 + wave(p, v) * 0.2 * smoothstep(0, 0.3, v))
  const hi = new THREE.Color(o.hi ?? o.col), gr = o.grey ? new THREE.Color(o.grey) : null
  m.add('hair', g, 'head', o.col, { ao: [0.86, 1.05], tint: (c, x, y, z, u, v) => { if (gr) c.lerp(gr, (0.45 + 0.4 * Math.sin(u * 190)) * smoothstep(0.045, 0.066, Math.abs(x)) * smoothstep(J.chin + 0.185, J.chin + 0.13, y) * smoothstep(-0.07, -0.01, z)); c.lerp(hi, o.hi ? 0.5 + 0.5 * Math.sin(u * 91 + v * 4) * Math.sin(u * 37) : 0) } })
}
/** Smooth hairline from control heights at angles 0 (front) → π (nape). */
export const hairline = (pts: [number, number][]) => (phi: number) => {
  const a = Math.abs(phi)
  for (let i = 1; i < pts.length; i++) if (a <= pts[i][0]) return mix(pts[i - 1][1], pts[i][1], smoothstep(pts[i - 1][0], pts[i][0], a))
  return pts[pts.length - 1][1]
}
/** Short beard clump rooted at (phi, y) that hugs the cheek and jaw. */
export function cheekLock(h: Head, phi: number, y: number, L: number, w: number, th: number, puff = 0.004): Geo {
  const p = (t: number, off: number): V3 => { const yy = Math.max(0.002, y - L * t), v = h.at(phi * (1 - 0.05 * t), yy, off); return [v.x, v.y - Math.max(0, 0.002 - (y - L * t)), v.z] }
  return lock([p(-0.08, 0), p(0.3, puff), p(0.65, puff), p(1, puff * 0.5)], h.out(phi, y), w, th, 0.1, 0.75)
}
/** A lock lying along the head from (phi0,y0) to (phi1,y1), then optionally hanging free by `drop`. */
export function headLock(h: Head, a: [number, number], b: [number, number], w: number, th: number, o: { off?: number; lift?: number; drop?: V3; tip?: number; root?: number; steps?: number } = {}): Geo {
  const pts: V3[] = [], ns: V3[] = [], S = o.steps ?? 4
  for (let i = 0; i <= S; i++) {
    const t = i / S, phi = mix(a[0], b[0], t), y = mix(a[1], b[1], t)
    pts.push(h.at(phi, y, (o.off ?? 0.006) + (o.lift ?? 0.004) * Math.sin(t * Math.PI)).toArray() as V3)
    ns.push(h.out(phi, y))
  }
  if (o.drop) { const e = pts[S]; pts.push([e[0] + o.drop[0], e[1] + o.drop[1], e[2] + o.drop[2]]); ns.push(ns[S]) }
  return lock(pts, ns, w, th, o.tip ?? 0.08, o.root ?? 0.7)
}
