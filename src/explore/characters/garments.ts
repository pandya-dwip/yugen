// Pattern-cut garments built over the shared anatomy: crossed collars, wrapped robes, jackets, sleeves with
// hanging pockets, sashes and knots. Every character combines and proportions these differently.
import { band, coatSkin, drape, mix, Prof, rope, sleeveSkin, smoothstep, sweep, torsoSkin, tube, ball, type Geo, type MatKey, type Model, type Paint, type Ring, type Skin, type SP, type SweepO, type V3 } from './kit'
import { armRings } from './anatomy'

/** Clothed torso silhouette from collar to seat. */
export function bodyProf(o: { chest?: number; waist?: number; hip?: number; depth?: number; belly?: number; bust?: number; shoulder?: number } = {}): Prof {
  const { chest: c = 1, waist: w = 1, hip: h = 1, depth: d = 1, belly: be = 0, bust: bu = 0, shoulder: s = 1 } = o
  return new Prof([
    [1.475, 0.052, 0.05, 0.058, -0.014], [1.452, 0.078, 0.056, 0.068, -0.014], [1.428, 0.122 * s, 0.071 * d, 0.083 * d, -0.012], [1.395, 0.16 * s, 0.09 * d, 0.099 * d, -0.01],
    [1.33, 0.168 * c, 0.107 * d + bu * 0.4, 0.108 * d, -0.004], [1.25, 0.164 * c, 0.112 * d + bu, 0.106 * d, 0], [1.15, mix(0.15 * c, 0.15 * w, 0.5), 0.106 * d + bu * 0.3 + be * 0.6, 0.098 * d, 0], [1.06, 0.143 * w, 0.103 * d + be, 0.096 * d, 0],
    [0.98, 0.152 * mix(w, h, 0.5), 0.107 * d + be * 0.8, 0.106 * d, -0.002], [0.9, 0.167 * h, 0.111 * d + be * 0.3, 0.122 * d, -0.004], [0.8, 0.167 * h, 0.108 * d, 0.119 * d, -0.004],
  ])
}

export interface CollarO {
  /** collar line on the chest: x at y = 1.415 and where it ends */
  x0?: number
  end?: [number, number]
  off?: number
  w?: number
  /** pulls the layer toward the neck (inner layers) */
  inset?: number
  rise?: number
}
/** Centre line of one collar half: nape → side of the neck → crossing the chest (s = side it comes from). */
export function collarPath(pr: Prof, s: number, o: CollarO = {}): SP[] {
  const i = o.inset ?? 0, off = o.off ?? 0.006, up = o.rise ?? 0, x0 = (o.x0 ?? 0.058) - i, [ex, ey] = o.end ?? [-0.085, 1.03]
  const neck: [V3, V3][] = [[[0, 1.468 + up, -0.08 + i], [0, 0.3, -1]], [[0.04, 1.472 + up, -0.066 + i * 0.8], [0.6, 0.35, -0.8]], [[0.0685 - i, 1.468 + up, -0.02], [1, 0.45, -0.05]], [[0.07 - i, 1.447 + up * 0.5, 0.024], [0.8, 0.5, 0.6]]]
  const out: SP[] = neck.map(([p, n]) => ({ p: [p[0] * s + n[0] * s * off * 0.6, p[1], p[2] + n[2] * off * 0.6], n: [n[0] * s, n[1], n[2]] }))
  for (let k = 0; k <= 6; k++) { const t = k / 6; out.push(pr.x(s * mix(x0, ex, t), mix(1.415, ey, t), off)) }
  return out
}
export interface TopO {
  col: string
  mat?: MatKey
  off?: number
  pat?: [number, string]
  lin?: string
  ao?: [number, number]
  /** inner → outer collar layers */
  collars: { col: string; mat?: MatKey; w?: number; inset?: number; off?: number; rise?: number; edge?: string; pat?: [number, string] }[]
  x0?: number
  end?: [number, number]
  fold?: SweepO['fold']
  bottom?: number
}
/** Wrapped kimono body: left panel over right, open V neckline showing the layers beneath. */
export function kimonoTop(m: Model, pr: Prof, o: TopO) {
  const off = o.off ?? 0.004, x0 = o.x0 ?? 0.058, end = o.end ?? [-0.085, 1.03], slope = (x0 - end[0]) / (1.415 - end[1]), yC = 1.415 - x0 / slope
  const g = sweep(pr.rings([1.468, 1.45, 1.43, 1.4, 1.35, 1.28, 1.2, 1.12, 1.05, o.bottom ?? 0.97], off), {
    seg: 36, sub: 2, foldAmp: 0.007,
    fold: o.fold ?? ((p, v) => 0.0035 * Math.sin(p * 5 + v * 9) * smoothstep(0.35, 0.8, v) + 0.003 * Math.sin(p * 9 - v * 13) * smoothstep(0.5, 1, v)),
  })
  m.add(o.mat ?? 'cloth', g, torsoSkin, o.col, { ao: o.ao ?? [0.86, 1.03], pat: o.pat, lin: o.lin, face: (_u, _v, x, y, z) => (z > 0 && y > yC && Math.abs(x) < (y - yC) * slope + (y > 1.42 ? 0.02 : -0.002) ? 'cut' : undefined) })
  o.collars.forEach((c, i) => {
    for (const s of [-1, 1]) {
      const path = collarPath(pr, s, { x0, end, off: off + (c.off ?? 0.002 + i * 0.0045) + (s > 0 ? 0.0035 : 0), inset: c.inset ?? (o.collars.length - 1 - i) * 0.014, rise: c.rise ?? (o.collars.length - 1 - i) * 0.006 })
      m.add(c.mat ?? 'cloth', band(path, c.w ?? 0.034, 0.0075, { sub: 3 }), torsoSkin, c.col, { ao: [0.92, 1.05], pat: c.pat, face: c.edge ? (u) => (Math.abs(u - 0.25) < 0.05 || Math.abs(u - 0.75) < 0.05 ? c.edge : undefined) : undefined })
    }
  })
}

const lin = (t: [number, number][], y: number) => {
  if (y >= t[0][0]) return t[0][1]
  for (let i = 1; i < t.length; i++) if (y >= t[i][0]) return mix(t[i][1], t[i - 1][1], (y - t[i][0]) / (t[i - 1][0] - t[i][0]))
  return t[t.length - 1][1]
}
export interface SleeveO {
  /** ease around the arm by height */
  off: [number, number][]
  y1: number
  /** depth of the hanging pocket behind the forearm by height */
  bag?: [number, number][]
  fold?: SweepO['fold']
  foldAmp?: number
  y0?: number
  seg?: number
}
export function sleeve(s: number, o: SleeveO): Geo {
  const ys = armRings(s, 0, o.y0).filter((r) => r.p[1] > o.y1 + 0.02)
  const src = armRings(s, 0), last = src.reduce((a, b) => (Math.abs(b.p[1] - o.y1) < Math.abs(a.p[1] - o.y1) ? b : a))
  const rows = [...ys, { ...last, p: [last.p[0], o.y1, last.p[2]] as V3 }].map((r): Ring => {
    const f = lin(o.off, r.p[1]), b = o.bag ? lin(o.bag, r.p[1]) : 0
    return { p: r.p, a: r.a + f, b: r.b + f, b2: (r.b2 ?? r.b) + f + b, n: 2 + Math.min(0.7, b * 5) }
  })
  return sweep(rows, { seg: o.seg ?? 20, sub: 2, thick: 0.004, lineFrom: 0.55, fold: o.fold ?? drape(0.006, 4, 7, s, 0.2), foldAmp: o.foldAmp ?? 0.008 })
}
export const addSleeve = (m: Model, s: number, o: SleeveO, mat: MatKey, col: string, p: Paint = {}, soft?: number) => m.add(mat, sleeve(s, o), sleeveSkin(s, soft), col, { ao: [0.88, 1.03], ...p })

export interface RobeO {
  y0?: number
  y1: number
  /** ease at waist → hem over the hips, and how much the hem opens */
  off?: number
  flare: number
  depth?: number
  overlap?: number
  fold?: SweepO['fold']
  foldAmp?: number
  open?: number
  thick?: number
  seg?: number
}
/** Ankle- or knee-length wrap: a single cloth that overlaps itself at the front, left over right. */
export function robe(pr: Prof, o: RobeO): Geo {
  const y0 = o.y0 ?? 1.04, off = o.off ?? 0.012, N = 7, rows: Ring[] = []
  for (let i = 0; i <= N; i++) {
    const t = i / N, y = mix(y0, o.y1, t), [, a, b, b2, cz] = pr.row(Math.max(0.86, y)), k = smoothstep(0.92, o.y1, y) * o.flare
    rows.push({ p: [0, y, cz], a: a + off + k, b: b + off + k * (o.depth ?? 0.8), b2: b2 + off + k * (o.depth ?? 0.8), n: 2.3 })
  }
  const ov = o.overlap ?? 0.55, open = o.open
  // the wrap spirals outward so the left panel lies on top of the right
  const arc: [number, number] = open !== undefined ? [open, Math.PI * 2 - open] : [-ov * 0.35, Math.PI * 2 + ov * 0.65]
  return sweep(rows, { seg: o.seg ?? 56, sub: 2, lineFrom: o.open !== undefined ? 0 : 0.6, arc, spiral: open !== undefined ? 0 : -0.012, thick: o.thick ?? 0.005, fold: o.fold ?? drape(0.011, 7, 13, 0.4, 0.08), foldAmp: o.foldAmp ?? 0.011 })
}
export interface CoatO {
  y1: number
  off: number
  /** half-angle of the front opening by height */
  gap: (y: number) => number
  flare?: number
  mat?: MatKey
  col: string
  lin?: string
  pat?: [number, string]
  fold?: SweepO['fold']
  /** how far the skirt of the coat follows the thighs */
  follow?: number
  ao?: [number, number]
  /** front band (eri) running hem → nape → hem */
  band?: { col: string; w: number; mat?: MatKey; pat?: [number, string]; edge?: string }
  hem?: { col: string; h: number }
}
/** Open-fronted coat (haori, hanten, travel coat) hung from the shoulders, finished with a front band and hem. */
export function coat(m: Model, pr: Prof, o: CoatO): Geo {
  const ys = [1.452, 1.44, 1.425, 1.395, 1.34, 1.27, 1.19, 1.1, 1.01, 0.93].filter((y) => y > o.y1 + 0.03 + (o.hem?.h ?? 0))
  const foot = o.y1 + (o.hem?.h ?? 0), from = ys[ys.length - 1], extra = Math.floor((from - foot) / 0.11)
  for (let i = 1; i <= extra; i++) ys.push(mix(from, foot, i / (extra + 1)))
  if (o.hem) ys.push(foot)
  ys.push(o.y1)
  const fl = o.flare ?? 0.03, sk = coatSkin(o.follow)
  const rows = ys.map((y): Ring => {
    const [, a, b, b2, cz] = pr.row(Math.max(0.86, y)), k = o.off * smoothstep(1.475, 1.4, y) + 0.004 + fl * smoothstep(1.15, o.y1, y)
    return { p: [0, y, cz], a: a + k, b: b + k, b2: b2 + k, n: 2.3 }
  })
  const g = sweep(rows, { seg: 44, sub: 2, gap: o.gap, thick: 0.006, fold: o.fold ?? drape(0.007, 5, 11, 1, 0), foldAmp: 0.009 })
  const h = o.hem
  m.add(o.mat ?? 'cloth', g, sk, o.col, { lin: o.lin, rim: h?.col, pat: o.pat, ao: o.ao ?? [0.86, 1.04], face: h ? (_u, _v, _x, y) => (y < o.y1 + h.h * 0.9 ? h.col : undefined) : undefined })
  if (o.band) {
    const b = o.band, e = b.edge
    for (const j of [0, 44]) {
      const s = j ? -1 : 1, col = g.column(j).filter((_, i) => i % 2 === 0).map(({ p, n }): SP => ({ p: [p[0] + n[0] * 0.005, p[1], p[2] + n[2] * 0.005], n }))
      const neck: SP[] = [{ p: [0, 1.474, -0.078 - o.off * 0.5], n: [0, 0.3, -1] }, { p: [s * 0.05, 1.476, -0.056 - o.off * 0.3], n: [s * 0.7, 0.35, -0.7] }, { p: [s * 0.0745, 1.468, -0.008], n: [s, 0.5, 0.1] }, { p: [s * 0.084, 1.456, 0.034], n: [s * 0.8, 0.55, 0.55] }]
      const path = [...neck, ...col.filter(({ p }) => p[1] < 1.415)]
      m.add(b.mat ?? 'cloth', band(path, b.w, 0.009, { sub: 2 }), sk, b.col, { pat: b.pat, ao: [0.88, 1.05], face: e ? (u) => (Math.abs(u - 0.25) < 0.05 || Math.abs(u - 0.75) < 0.05 ? e : undefined) : undefined })
    }
  }
  return g
}

/** Layered sash: overlapping wraps with slight slants, optional cord and front/back knot added separately. */
export function sash(m: Model, pr: Prof, y: number, h: number, off: number, cols: string[], o: { mat?: MatKey; pat?: [number, string]; th?: number; tilt?: number } = {}) {
  const n = cols.length, th = o.th ?? 0.008
  cols.forEach((c, i) => {
    const t = n > 1 ? i / (n - 1) - 0.5 : 0
    m.add(o.mat ?? 'cloth', pr.hoop(y - t * h * 0.62, n > 1 ? h * 0.5 : h, off + (i % 2) * 0.003, th, { tilt: (o.tilt ?? 0.03) * (i % 2 ? 1 : -1), fold: (p, v) => 0.0018 * Math.sin(p * 11 + i * 2 + v * 5) }), torsoSkin, c, { ao: [0.82, 1.04], pat: o.pat })
  })
}
/** Flat tied knot with two short tails, lying on a surface point. */
export function knot(m: Model, at: SP, size: number, col: string, skin: Skin | string, o: { mat?: MatKey; tails?: [number, number]; pat?: [number, string]; spread?: number } = {}) {
  const { p, n } = at, k = size, mat = o.mat ?? 'cloth', sp = o.spread ?? 0.4
  const w = (x: number, y: number, z: number): V3 => [p[0] + (n[2] * x + n[0] * z), p[1] + y, p[2] + (-n[0] * x + n[2] * z)]
  m.add(mat, ball(w(0, 0, 0.012 * k), [0.017 * k, 0.015 * k, 0.012 * k], 10), skin, col, { ao: [0.86, 1.06] })
  for (const s of [-1, 1]) m.add(mat, band([[0.006, 0, 0.012], [0.03, 0.012, 0.013], [0.048, 0.003, 0.008]].map(([x, y, z]) => ({ p: w(s * x * k, y * k, z * k), n })), [0.016 * k, 0.03 * k, 0.026 * k], 0.01 * k, { sub: 2 }), skin, col, { ao: [0.88, 1.04] })
  ;(o.tails ?? [0.09, 0.11]).forEach((L, i) => {
    const s = i ? 1 : -1
    m.add(mat, band([0, 0.35, 0.7, 1].map((t) => ({ p: w(s * (0.006 + sp * L * t) * k, -(0.008 + L * t) * k, (0.012 + 0.004 * Math.sin(t * 5)) * k), n })), [0.016 * k, 0.026 * k, 0.029 * k, 0.031 * k], 0.006, { sub: 2 }), skin, col, { ao: [0.84, 1.02], pat: o.pat })
  })
}
/** Free-hanging cloth tail on its own bone(s); local x across, authored straight down from `top`. */
export function tail(m: Model, top: V3, len: number, w: [number, number], n: V3, skin: Skin | string, col: string, o: { mat?: MatKey; pat?: [number, string]; end?: string; fringe?: string; wave?: number; thick?: number; lean?: number } = {}) {
  const N = 6, pts: SP[] = [], ws: number[] = []
  for (let i = 0; i <= N; i++) { const t = i / N, q = (o.wave ?? 0.012) * Math.sin(t * 5.2) * t, l = (o.lean ?? 0) * t; pts.push({ p: [top[0] + n[0] * q + l, top[1] - len * t, top[2] + n[2] * q], n }); ws.push(mix(w[0], w[1], t)) }
  m.add(o.mat ?? 'cloth', band(pts, ws, o.thick ?? 0.006, { sub: 2, seg: 8 }), skin, col, { pat: o.pat, ao: [0.84, 1.03], face: o.end ? (_u, v) => ((v > 0.86 && v < 0.93) ? o.end : undefined) : undefined })
  if (o.fringe) for (let i = 0; i < 6; i++) { const x = top[0] + (o.lean ?? 0) + (i / 5 - 0.5) * w[1] * 0.86, e = pts[N].p; m.add('cloth', tube([[x, e[1] + 0.004, e[2]], [x + 0.002, e[1] - 0.02, e[2] + 0.002], [x, e[1] - 0.034, e[2]]], [0.0028, 0.003, 0.0012], { seg: 5, sub: 1 }), skin, o.fringe) }
}
/** String of round beads along a path. */
export function beads(m: Model, pts: V3[], r: number, skin: Skin | string, cols: string[], mat: MatKey = 'wood') {
  // resample at bead spacing so neighbours touch
  let acc = 0, k = 0
  const step = r * 1.92
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    for (; acc < L; acc += step) { const t = acc / L, p: V3 = [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]; m.add(mat, ball(p, k % 9 === 4 ? r * 1.28 : r, 7), skin, cols[k++ % 9 === 4 ? cols.length - 1 : 0]) }
    acc -= L
  }
}
/** Smooth polyline through control points (for beads and cords draped over a surface). */
export function curve(pts: V3[], n = 40): V3[] {
  const out: V3[] = [], S = pts.length - 1
  for (let i = 0; i <= n; i++) {
    const u = (i / n) * S, k = Math.min(S - 1, Math.floor(u)), t = u - k, g = (j: number) => pts[Math.max(0, Math.min(S, j))]
    out.push([0, 1, 2].map((c) => { const [a, b, d, e] = [g(k - 1)[c], g(k)[c], g(k + 1)[c], g(k + 2)[c]]; return 0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t ** 3) }) as V3)
  }
  return out
}
/** Shoulder-to-hip strap lying on the garment, front and back. from/to: [x, y] pairs on the front; mirrored to the back. */
export function crossStrap(m: Model, pr: Prof, off: number, from: [number, number], to: [number, number], w: number, mat: MatKey, col: string, th = 0.007, edge?: string) {
  const side = Math.sign(from[0]), run = (back: boolean): SP[] => Array.from({ length: 7 }, (_, i) => { const t = i / 6; return pr.x(mix(from[0], to[0], t), mix(from[1], to[1], t), off * mix(0.5, 1, smoothstep(1.45, 1.34, mix(from[1], to[1], t))), back) })
  const top: SP = { p: [from[0] * 1.02, 1.45 + off * 0.5, -0.012], n: [side * 0.45, 1, 0] }
  const pts = [...run(false).reverse(), top, ...run(true)]
  m.add(mat, band(pts, w, th, { sub: 3 }), torsoSkin, col, { ao: [0.86, 1.05], face: edge ? (u) => (Math.abs(u - 0.25) < 0.05 || Math.abs(u - 0.75) < 0.05 ? edge : undefined) : undefined })
}
export { rope }
