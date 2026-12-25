// Observation points on the island rims and the festival market on the Battle Island approach. Everything is
// built into the island's own Kit (merged per material: no extra draw calls); shops register for the explore UI.
import * as THREE from 'three'
import { andon, railing } from './carpentry'
import { azumaya, hangLantern, nobori } from './districts'
import { mats } from './materials'
import { BOX, CONE, PLOTS, bench, kasuga, Kit, pw } from './village'
import { battle, grandVillage, greatTree, heightAt, hollow, mountain, rimPoint, village, type Level } from './world'

type Mat = THREE.Material
type Item = [name: string, note: string, price: string]
export interface Shop { id: string; name: string; jp: string; blurb: string; items: Item[]; x: number; y: number; z: number }

const CATALOGUE: Record<string, Omit<Shop, 'x' | 'y' | 'z'>> = {
  yakitori: { id: 'yakitori', name: 'Ember Skewers', jp: '焼き鳥', blurb: 'Charcoal-grilled skewers brushed with sweet tare.', items: [['Negima', 'chicken and leek', '80 mon'], ['Tsukune', 'glazed meatball', '90 mon'], ['Shiitake', 'mushroom, sea salt', '60 mon'], ['Yaki onigiri', 'toasted rice ball', '70 mon']] },
  tea: { id: 'tea', name: 'Riverside Tea Stall', jp: '茶屋台', blurb: 'Whisked and steeped leaves from the mountain terraces.', items: [['Matcha', 'whisked, with a sweet', '120 mon'], ['Sencha', 'first-flush green', '60 mon'], ['Hōjicha', 'roasted, warming', '50 mon'], ['Genmaicha', 'with toasted rice', '50 mon']] },
  dango: { id: 'dango', name: 'Three-Colour Dango', jp: '団子', blurb: 'Rice dumplings on bamboo, made at dawn.', items: [['Hanami dango', 'pink, white, green', '40 mon'], ['Mitarashi', 'soy-caramel glaze', '40 mon'], ['Taiyaki', 'red-bean fish cake', '70 mon'], ['Warabi mochi', 'kinako dusted', '90 mon']] },
  masks: { id: 'masks', name: 'Festival Masks', jp: 'お面', blurb: 'Hand-painted papier-mâché faces for the festival night.', items: [['Kitsune', 'white fox spirit', '300 mon'], ['Hyottoko', 'the comic fire-blower', '260 mon'], ['Oni', 'red mountain demon', '320 mon'], ['Tengu', 'long-nosed guardian', '340 mon']] },
  charms: { id: 'charms', name: 'Charms & Fans', jp: 'お守り', blurb: 'Omamori, folding fans and little bells.', items: [['Omamori', 'safe travels', '150 mon'], ['Uchiwa', 'paper fan, koi print', '90 mon'], ['Suzu', 'brass shrine bell', '110 mon'], ['Ema', 'wooden wish plaque', '100 mon']] },
  shoka: { id: 'shoka', name: 'Kuraya Merchant House', jp: '商家', blurb: 'Rice, sake and dry goods from across the islands.', items: [['Sake', 'one tokkuri, local brew', '200 mon'], ['Miso', 'barrel-aged, by the scoop', '80 mon'], ['Rice', 'one shō, new crop', '150 mon'], ['Soy sauce', 'aged two winters', '120 mon']] },
  chaya: { id: 'chaya', name: 'Willow Tea House', jp: '茶屋', blurb: 'Rest on the bench under the noren; the kettle is always on.', items: [['Sencha & wagashi', 'seasonal sweet', '100 mon'], ['Kuzumochi', 'cool arrowroot cake', '80 mon'], ['Amazake', 'warm sweet rice drink', '60 mon'], ['Sakura-yu', 'salted blossom tea', '70 mon']] },
}
/** shops the explorer can browse; market stalls add themselves when their island is built */
export const SHOPS: Shop[] = []
const register = (id: string, x: number, y: number, z: number) => SHOPS.some((s) => s.id === id) || SHOPS.push({ ...CATALOGUE[id], x, y, z })
for (const [id, front] of [['shoka', 2.6], ['chaya', 1.7]] as const) {
  const [x, z] = pw(PLOTS[id], 0, front)
  register(id, x, heightAt(village, x, z), z)
}

const onFloor = (k: Kit, y: number, f: () => void) => { const g = k.ground; k.ground = () => y; f(); k.ground = g }

// ---------- observation points: a frame on the rim at world angle `deg`, local +z straight out over the edge ----------
function rim(k: Kit, L: Level, deg: number, hw: number, back: number) {
  const a = (deg * Math.PI) / 180, [x, z] = rimPoint(L, a)
  k.at(x, 0, z, Math.atan2(Math.cos(a), Math.sin(a)))
  let h = -Infinity
  for (let i = -2; i <= 2; i++) for (let j = 0; j <= 4; j++) h = Math.max(h, k.gy((i / 2) * hw, (-j / 4) * back))
  return h
}
/** plank (or slab) deck from z0 to z1, walkable at y, with a step board where it meets the ground */
function deck(k: Kit, mat: Mat, hw: number, z0: number, z1: number, y: number, plank = 0.26, step = true) {
  for (let z = z0; z < z1 - 1e-3; z += plank) k.box(mat, 0, y - 0.09, Math.min(z + plank / 2, z1 - plank / 2), hw * 2, 0.09, plank - 0.015)
  k.box(mats().woodDark, 0, y - 0.3, (z0 + z1) / 2, hw * 2 - 0.1, 0.22, z1 - z0 - 0.1)
  k.flat('lookout', 0, (z0 + z1) / 2, hw, (z1 - z0) / 2, y)
  k.clearBox(0, (z0 + z1) / 2 - 0.4, hw + 0.4, (z1 - z0) / 2 + 0.6)
  const g = k.gy(0, z0 - 0.35)
  if (step && y - g > 0.12) {
    k.box(mats().stone, 0, g - 0.1, z0 - 0.28, hw * 1.4, (y - g) / 2 + 0.1, 0.5)
    k.flat('lookout', 0, z0 - 0.28, hw * 0.7, 0.25, (y + g) / 2)
  }
}
/** rails on the two sides and the outer edge */
function rails(k: Kit, hw: number, z0: number, z1: number, y: number, mat: Mat, h = 0.92) {
  railing(k, -hw, z0, -hw, z1, y, h, mat)
  railing(k, hw, z0, hw, z1, y, h, mat)
  railing(k, -hw, z1, hw, z1, y, h, mat)
}
/** a corner post with a paper lantern on top */
function lanternPost(k: Kit, x: number, z: number, y: number) {
  const M = mats()
  k.box(M.woodDark, x, y - 0.1, z, 0.12, 1.3, 0.12)
  andon(k, x, y + 1.2, z, 0.5)
  k.glow(x, y + 1.45, z, 0.9)
}

/** 1 · Hollow: a kakezukuri stage, the hinoki deck held out over the drop on a lattice of stilts and ties */
function stage(k: Kit) {
  const M = mats(), hw = 2.6, out = 4.2, y = rim(k, hollow, 96, hw, 2) + 0.12
  deck(k, M.woodPale, hw, -2, out, y)
  for (const x of [-2.45, -0.8, 0.8, 2.45]) for (const z of [0.7, 2.4, 4.0]) k.box(M.woodAged, x, y - 7.5, z, 0.2, 7.2, 0.2)
  for (const dy of [1.4, 3.6, 5.8]) {
    for (const z of [0.7, 2.4, 4.0]) k.box(M.woodAged, 0, y - dy, z, hw * 2 + 0.2, 0.16, 0.1)
    for (const x of [-2.45, 2.45]) k.box(M.woodAged, x, y - dy - 0.3, 2.35, 0.1, 0.16, 3.6)
  }
  rails(k, hw, -0.4, out, y, M.woodWarm)
  lanternPost(k, -hw, out, y)
  lanternPost(k, hw, out, y)
  onFloor(k, y, () => { bench(k, -hw + 0.4, 1.8, Math.PI / 2, 1.6); bench(k, hw - 0.4, 1.8, -Math.PI / 2, 1.6) })
}

/** 2 · Mountain: a stone terrace corbelled out from the cliff, stone balustrade, a lantern and a stone bench */
function terrace(k: Kit) {
  const M = mats(), hw = 2.3, out = 2.8, y = rim(k, mountain, 133, hw, 1.6) + 0.1
  deck(k, M.stone, hw, -1.6, out, y, 0.7)
  for (let i = 0; i < 3; i++) k.box(i % 2 ? M.stoneMoss : M.stone, 0, y - 0.95 - i * 0.7, out / 2 - 0.35 * i - 0.2, hw * 2 - i * 0.5, 0.7, out - 0.6 * i)
  for (const [ax, az, bx, bz] of [[-hw, -0.3, -hw, out], [hw, -0.3, hw, out], [-hw, out, hw, out]]) {
    const len = Math.hypot(bx - ax, bz - az), n = Math.round(len / 0.55)
    for (let i = 0; i <= n; i++) k.box(M.stone, ax + ((bx - ax) * i) / n, y, az + ((bz - az) * i) / n, 0.16, 0.72, 0.16)
    k.box(M.stoneMoss, (ax + bx) / 2, y + 0.72, (az + bz) / 2, ax === bx ? 0.26 : len + 0.26, 0.12, ax === bx ? len + 0.26 : 0.26)
    k.solidSeg(ax, az, bx, bz, 0.13, y - 0.3, y + 0.84)
  }
  onFloor(k, y, () => {
    kasuga(k, hw - 0.5, out - 0.5, 0.62)
    bench(k, -hw + 0.45, 1.3, Math.PI / 2, 1.5, true)
  })
}

/** 3 · Great Tree: a hanami deck with a red mōsen bench under a nodate-gasa parasol */
function hanami(k: Kit) {
  const M = mats(), hw = 2.4, out = 3.0, y = rim(k, greatTree, 172, hw, 1.8) + 0.12
  deck(k, M.woodWarm, hw, -1.8, out, y)
  rails(k, hw, -0.3, out, y, M.lacquer, 0.8)
  // the bench: lacquered frame, red felt
  k.push(-hw + 0.6, y, 1.3, Math.PI / 2)
  for (const s of [-1, 1]) k.box(M.lacquerDark, s * 0.75, 0, 0, 0.08, 0.42, 0.6)
  k.box(M.woodDark, 0, 0.42, 0, 1.75, 0.05, 0.7)
  k.box(M.clothRed, 0, 0.47, 0, 1.85, 0.02, 0.85)
  k.box(M.clothRed, 0, 0.2, 0.43, 1.85, 0.28, 0.01)
  k.solidBox(0, 0, 0.9, 0.38, -0.3, 0.5, 0, false)
  k.pop()
  // the parasol: bamboo pole, wide red canopy, a dark crown
  const px = -hw + 1.2, pz = 2.5
  k.cyl(M.bamboo, px, y, pz, 0.035, 2.5, true)
  k.add(M.clothRed, CONE, px, y + 2.55, pz, 0, 1.55, 0.5, 1.55)
  k.add(M.lacquerDark, CONE, px, y + 2.86, pz, 0, 0.18, 0.14, 0.18)
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; k.add(M.woodDark, BOX, px + Math.cos(a) * 0.75, y + 2.42, pz + Math.sin(a) * 0.75, Math.PI / 2 - a, 0.015, 0.015, 1.5) }
  k.solidCirc(px, pz, 0.08, y - 0.2, y + 2.5)
  hangLantern(k, -hw + 0.1, y + 0.9, out)
  hangLantern(k, hw - 0.1, y + 0.9, out)
  k.box(M.woodDark, -hw + 0.1, y, out, 0.09, 1.45, 0.09)
  k.box(M.woodDark, hw - 0.1, y, out, 0.09, 1.45, 0.09)
}

/** 4 · Grand Village: a raised watch platform, up a timber stair, banners at its corners */
function platform(k: Kit) {
  const M = mats(), hw = 2.2, out = 2.6, g = rim(k, grandVillage, 325, hw, 1.4), y = g + 1.05
  deck(k, M.woodAged, hw, -1.4, out, y, 0.26, false)
  // nobody walks under it: the middle from just past the stair head, the sides all the way
  k.solidBox(0, -0.5, 1.0, 0.5, g - 1, y - 0.08)
  for (const s of [-1, 1]) k.solidBox(s * (hw + 1.0) / 2, -0.7, (hw - 1.0) / 2, 0.7, g - 1, y - 0.08)
  for (const x of [-hw + 0.1, hw - 0.1]) for (const z of [-1.3, 0.6, out - 0.1]) k.box(M.woodDark, x, g - 4, z, 0.18, y - g + 3.9, 0.18)
  for (const z of [-1.3, 0.6]) k.box(M.woodDark, 0, g - 0.2, z, hw * 2, 0.14, 0.1)
  // the stair down to the street side
  const z0 = -1.4 - 2.4, gs = k.gy(0, z0), n = 7
  for (let i = 0; i < n; i++) {
    const t = (i + 1) / n, z = z0 + 2.4 * ((i + 0.5) / n)
    k.box(M.woodWarm, 0, gs + (y - gs) * t - 0.07, z, 1.9, 0.07, 2.4 / n + 0.02)
  }
  for (const s of [-1, 1]) {
    k.add(M.woodDark, BOX, s * 0.98, (gs + y) / 2 - 0.1, z0 + 1.2, 0, 0.08, 0.24, Math.hypot(2.4, y - gs), Math.atan2(y - gs, 2.4), 0)
    railing(k, s * 1.0, z0 + 0.3, s * 1.0, -1.4, (gs + y) / 2 + 0.1, 0.85, M.woodDark, false)
    k.solidSeg(s * 1.0, z0 + 0.3, s * 1.0, -1.4, 0.07, gs - 0.3, y + 0.9)
  }
  k.ramp('stairs', 0, 0.9, z0, gs, -1.4, y)
  rails(k, hw, -1.4, out, y, M.woodDark)
  railing(k, -hw, -1.4, -1.0, -1.4, y, 0.92, M.woodDark)
  railing(k, 1.0, -1.4, hw, -1.4, y, 0.92, M.woodDark)
  onFloor(k, y, () => { nobori(k, -hw + 0.25, out - 0.25, M.clothRed); nobori(k, hw - 0.25, out - 0.25, M.cloth) })
  lanternPost(k, -hw, -1.4, y)
  lanternPost(k, hw, -1.4, y)
}

/** 5 · Battle Island: an azumaya on the rim facing the archipelago, with a slab terrace past it */
function pavilion(k: Kit) {
  const M = mats(), s = 2.6
  rim(k, battle, 158, 1.6, 3.4)
  azumaya(k, -0.6, -1.8, 0, s, 'lookout', M.roofGreen)
  let site = -Infinity
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) site = Math.max(site, k.gy(-0.6 + (i / 2) * (s / 2), -1.8 + (j / 2) * (s / 2)))
  const y = site + 0.14
  deck(k, M.stone, 1.9, -0.5, 1.9, y, 0.6, false)
  for (let i = 0; i < 2; i++) k.box(M.stoneMoss, 0, y - 0.9 - i * 0.6, 0.7 - 0.3 * i, 3.6 - i * 0.6, 0.6, 2.4 - 0.5 * i)
  rails(k, 1.9, -0.5, 1.9, y, M.woodDark, 0.85)
  onFloor(k, y, () => kasuga(k, -1.45, 1.45, 0.55))
}

// ---------- the festival market: yatai stalls along the Battle Island's bridge approach ----------
const GOODS = { yakitori: 0, tea: 1, dango: 2, masks: 3, charms: 4 } as const
/** a yatai at (x, z), counter toward local +z after ry */
function yatai(k: Kit, x: number, z: number, ry: number, id: keyof typeof GOODS, cloth: Mat) {
  const M = mats(), W = 2.3, D = 1.3
  let y = -Infinity
  for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) {
    const c = Math.cos(ry), s = Math.sin(ry), lx = (sx * W) / 2, lz = (sz * D) / 2
    y = Math.max(y, k.gy(x + lx * c + lz * s, z - lx * s + lz * c))
  }
  k.push(x, y, z, ry)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(M.woodAged, sx * (W / 2 - 0.06), -0.3, sz * (D / 2 - 0.06), 0.09, sz > 0 ? 2.42 : 2.78, 0.09)
  k.box(M.woodWarm, 0, -0.3, D / 2 - 0.3, W - 0.1, 1.12, 0.5)
  k.box(M.woodPale, 0, 0.82, D / 2 - 0.27, W + 0.05, 0.05, 0.66)
  k.box(M.woodAged, 0, -0.3, -D / 2 + 0.18, W - 0.1, 1.55, 0.28)
  k.box(M.woodDark, 0, 2.28, 0.05, W + 0.45, 0.05, D + 0.65, 0, 0.2)
  k.box(cloth, 0, 1.72, D / 2 + 0.21, W + 0.3, 0.42, 0.015, 0, 0.2)
  k.box(M.woodPale, 0, 2.38, -D / 2 + 0.05, 1.05, 0.34, 0.04)
  for (const s of [-1, 1]) hangLantern(k, s * (W / 2 + 0.02), 1.32, D / 2 + 0.16)
  // wares on the counter (top at 0.87) and the back shelf (top at 1.25)
  const top = 0.87, g = GOODS[id]
  for (let i = 0; i < 5; i++) {
    const u = -0.85 + i * 0.42
    if (g === 0) { k.box(M.dark, u, top, 0.18, 0.36, 0.12, 0.3); for (let j = 0; j < 3; j++) k.box(M.woodPale, u - 0.1 + j * 0.1, top + 0.13, 0.18, 0.02, 0.015, 0.34) }
    else if (g === 1) { k.ball(M.lacquerDark, u, top + 0.09, 0.2, 0.09); k.cyl(M.plaster, u + 0.15, top, 0.32, 0.035, 0.06) }
    else if (g === 2) for (let j = 0; j < 3; j++) k.ball([M.clothRed, M.plaster, M.clothGreen][j], u, top + 0.05, 0.1 + j * 0.07, 0.035)
    else if (g === 3) k.ball([M.plaster, M.lacquer, M.clothOchre, M.plaster, M.lacquer][i], u, 1.0, -D / 2 + 0.34, 0.13, 0.17)
    else { k.box([M.clothRed, M.cloth, M.clothOchre, M.clothGreen, M.clothRed][i], u, top, 0.2, 0.08, 0.12, 0.03); k.box(M.woodPale, u + 0.15, top, 0.3, 0.2, 0.02, 0.12) }
    if (g !== 3) k.box(i % 2 ? M.earthWall : M.woodPale, u, 1.25, -D / 2 + 0.18, 0.22, 0.16, 0.18)
  }
  k.solidBox(0, -0.02, W / 2 + 0.05, D / 2 + 0.07, -0.3, 2.6)
  k.clearBox(0, 0.4, W / 2 + 0.4, D / 2 + 0.9)
  k.pop()
  const [wx, wz] = k.w(x + Math.sin(ry) * (D / 2 + 0.6), z + Math.cos(ry) * (D / 2 + 0.6))
  register(id, wx, k.oy + y, wz)
}

function market(k: Kit) {
  const M = mats()
  k.at(battle.cx, 0, battle.cz, Math.PI)
  const E = -Math.PI / 2, Wf = Math.PI / 2
  yatai(k, 10.2, 23.8, E, 'yakitori', M.clothRed)
  yatai(k, 10.2, 26.4, E, 'tea', M.clothGreen)
  yatai(k, 10.2, 29.0, E, 'charms', M.cloth)
  yatai(k, -8.4, 27.8, Wf, 'dango', M.clothOchre)
  yatai(k, -8.4, 30.4, Wf, 'masks', M.clothRed)
  for (const [x, z, c] of [[8.9, 22.4, M.clothRed], [-7.1, 26.4, M.clothOchre]] as const) nobori(k, x, z, c)
}

/** called by each island's assembly with its finished Kit */
export function addFeatures(k: Kit, L: Level) {
  k.ground = undefined
  if (L === hollow) stage(k)
  else if (L === mountain) terrace(k)
  else if (L === greatTree) hanami(k)
  else if (L === grandVillage) platform(k)
  else if (L === battle) { pavilion(k); market(k) }
}
