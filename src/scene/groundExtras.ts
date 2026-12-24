// Hand-placed ground paint that depends on the layout (gravel garden, soil beds, worn earth).
import { rng } from '../lib/noise'
import { aoSpots } from './placements'
import { lower, upper, village, type Level } from './world'
import { villageBuild } from './village'
import { districtOf } from './districts'
import { expansionOf } from './expansion'

type ToPx = (x: number, z: number) => [number, number]

/** Baked ambient occlusion: soft contact darkening where objects meet the ground. */
function paintAO(g: CanvasRenderingContext2D, toPx: ToPx, s: number, L: Level) {
  g.save()
  g.globalCompositeOperation = 'multiply'
  for (const [x, z, r, k] of aoSpots(L)) {
    const [px, pz] = toPx(x, z)
    const grd = g.createRadialGradient(px, pz, 0, px, pz, r * s)
    grd.addColorStop(0, `rgba(${110 - k * 60},${115 - k * 55},${90 - k * 50},1)`)
    grd.addColorStop(0.55, `rgba(${200 - k * 50},${205 - k * 45},${190 - k * 40},1)`)
    grd.addColorStop(1, 'rgba(255,255,255,1)')
    g.fillStyle = grd
    g.beginPath()
    g.arc(px, pz, r * s, 0, 7)
    g.fill()
  }
  // buildings: soft skirt around each footprint
  for (const r of L.rects) {
    const [cx, cz] = toPx(r.x, r.z)
    g.filter = 'blur(10px)'
    g.fillStyle = 'rgba(120,118,100,1)'
    g.fillRect(cx - r.hw * s, cz - r.hd * s, r.hw * 2 * s, r.hd * 2 * s)
    g.filter = 'none'
  }
  g.restore()
}

export function paintUpperExtras(g: CanvasRenderingContext2D, toPx: ToPx, s: number) {
  paintAO(g, toPx, s, upper)
  // packed earth under the house and veranda
  const [hx, hz] = toPx(-3.2, -3.7)
  g.fillStyle = 'rgba(120,98,66,0.85)'
  g.beginPath()
  g.ellipse(hx, hz, 4.3 * s, 3.3 * s, 0, 0, 7)
  g.fill()

  // karesansui: raked gravel around a central stone
  const [gx, gz] = toPx(1.1, -6.9)
  g.fillStyle = '#d9d2c2'
  g.beginPath()
  g.ellipse(gx, gz, 1.95 * s, 1.6 * s, 0.3, 0, 7)
  g.fill()
  g.strokeStyle = 'rgba(140,130,115,0.75)'
  g.lineWidth = 2
  for (let k = 0; k < 9; k++) {
    g.beginPath()
    g.ellipse(gx, gz, (0.5 + k * 0.16) * s, (0.4 + k * 0.13) * s, 0.3, 0, 7)
    g.stroke()
  }
  g.strokeStyle = 'rgba(110,100,85,0.8)'
  g.lineWidth = 5
  g.beginPath()
  g.ellipse(gx, gz, 1.95 * s, 1.6 * s, 0.3, 0, 7)
  g.stroke()

  // worn ground around the training post
  const [tx, tz] = toPx(-7.3, 0.7)
  g.fillStyle = 'rgba(150,125,85,0.7)'
  g.beginPath()
  g.ellipse(tx, tz, 1.2 * s, 1.0 * s, 0, 0, 7)
  g.fill()

  // fallen petals under the sakura
  const r = rng(8)
  for (let i = 0; i < 1600; i++) {
    const a = r() * 7, d = Math.pow(r(), 0.7) * 4.2
    const [px, pz] = toPx(4.6 + Math.cos(a) * d, -2.2 + Math.sin(a) * d)
    g.fillStyle = r() < 0.5 ? '#f7c5d4' : '#fbe0e8'
    g.beginPath()
    g.ellipse(px, pz, 2.5, 1.6, r() * 3, 0, 7)
    g.fill()
  }
}

export function paintLowerExtras(g: CanvasRenderingContext2D, toPx: ToPx, s: number) {
  paintAO(g, toPx, s, lower)
  // tilled soil for the vegetable beds
  const [bx, bz] = toPx(3.9, 16.2)
  g.save()
  g.translate(bx, bz)
  g.rotate(-0.25)
  g.fillStyle = '#5a4030'
  g.fillRect(-1.6 * s, -1.25 * s, 3.2 * s, 2.5 * s)
  g.strokeStyle = 'rgba(40,26,16,0.6)'
  g.lineWidth = 3
  for (let k = -5; k <= 5; k++) {
    g.beginPath()
    g.moveTo(-1.5 * s, k * 0.22 * s)
    g.lineTo(1.5 * s, k * 0.22 * s)
    g.stroke()
  }
  g.restore()
  // swept earth around the hut
  const [hx, hz] = toPx(-0.7, 14.3)
  g.fillStyle = 'rgba(130,108,75,0.8)'
  g.beginPath()
  g.ellipse(hx, hz, 2.1 * s, 1.9 * s, 0, 0, 7)
  g.fill()
}

export function paintVillageExtras(g: CanvasRenderingContext2D, toPx: ToPx, s: number) {
  paintAO(g, toPx, s, village)
  // yards, forecourts, stepping stones and building skirts recorded by the village builder
  for (const p of villageBuild().paints) p(g, toPx, s)
}

/** a district or expansion island: baked AO plus the yards, gravel and paving its builder recorded */
export const paintDistrictExtras = (L: Level) => (g: CanvasRenderingContext2D, toPx: ToPx, s: number) => {
  paintAO(g, toPx, s, L)
  for (const p of districtOf(L)?.paints ?? expansionOf(L)?.paints ?? []) p(g, toPx, s)
}
