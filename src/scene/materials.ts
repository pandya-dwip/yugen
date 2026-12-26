// Shared materials — created once and reused across every component.
import * as THREE from 'three'
import { barkTexture, flagTexture, marbleTexture, plasterTexture, roofTexture, thatchTexture, woodTexture } from '../lib/textures'
import { patchIron, patchRock } from '../lib/rockShader'
import { fireLit } from './fireLight'
import { addWind } from '../lib/wind'
import { leafMaterial } from '../lib/foliage'

let cache: ReturnType<typeof make> | undefined
export const TREE_WEIGHT = 'pow(max(position.y, 0.0) * 0.3, 2.0)'

// Timber, tile, plaster, cloth and stone are matte: Lambert lit by the same sky irradiance looks alike at a fraction of the
// per-pixel cost. Only lacquer, metal and still water keep the full physical model.
function make() {
  const wood = woodTexture()
  // the grain doubles as a bump map: warm hand-planed wood keeps its look but catches light along the grain
  const woodMat = (color: string) => new THREE.MeshLambertMaterial({ map: wood, bumpMap: wood, bumpScale: 1.6, color })
  const tile = roofTexture()
  const tileMat = (color: string) => new THREE.MeshLambertMaterial({ map: tile, bumpMap: tile, bumpScale: 2.2, color, side: THREE.DoubleSide })
  /** a textured material whose uvs the kit lays out in world metres (one texture tile = `m` metres) */
  const metric = (map: THREE.Texture, color: string, m: number) => { const t = new THREE.MeshLambertMaterial({ map, color }); t.userData.uvm = m; return t }
  return {
    woodDark: woodMat('#6b4a32'),
    woodWarm: woodMat('#b98a5c'),
    woodPale: woodMat('#d9b98c'),
    woodAged: woodMat('#8a6a4c'),
    lacquer: new THREE.MeshStandardMaterial({ color: '#b3332a', roughness: 0.55 }),
    lacquerDark: new THREE.MeshStandardMaterial({ color: '#2a1b16', roughness: 0.6 }),
    stone: patchRock(new THREE.MeshLambertMaterial({ color: '#a8a398', flatShading: true }), { mode: 'object', disp: 0, scale: 0.9, moss: 0.35, normal: 0.7 }),
    stoneMoss: patchRock(new THREE.MeshLambertMaterial({ color: '#9a9c84', flatShading: true }), { mode: 'object', disp: 0, scale: 0.9, moss: 0.75, normal: 0.7 }),
    /** stones lying on or in the ground: they never throw a visible shadow */
    paving: patchRock(new THREE.MeshLambertMaterial({ color: '#a19d8e', flatShading: true }), { mode: 'object', disp: 0, scale: 0.9, moss: 0.35, normal: 0.7 }),
    plaster: new THREE.MeshLambertMaterial({ color: '#efe6d2' }),
    /** plain rice paper; its lattice is modelled */
    washi: new THREE.MeshLambertMaterial({ color: '#efe3c8', emissive: '#ffb860', emissiveIntensity: 0.05 }),
    /** kawara: slate for most houses, weathered brown for the village, verdigris copper for the shrines */
    roof: tileMat('#7c7874'),
    roofBrown: tileMat('#86705f'),
    roofGreen: tileMat('#6f9486'),
    roofEdge: new THREE.MeshLambertMaterial({ color: '#3e3c3b' }),
    roofEdgeBrown: new THREE.MeshLambertMaterial({ color: '#473a32' }),
    roofEdgeGreen: new THREE.MeshLambertMaterial({ color: '#3f5c53' }),
    thatch: new THREE.MeshLambertMaterial({ color: '#a59c8e', map: thatchTexture(), bumpMap: thatchTexture(), bumpScale: 3, side: THREE.DoubleSide }),
    rafter: new THREE.MeshLambertMaterial({ map: wood, color: '#7a5a3e', side: THREE.DoubleSide }),
    rope: new THREE.MeshLambertMaterial({ color: '#b5a071' }),
    paper: new THREE.MeshLambertMaterial({ color: '#fff4dc', emissive: '#ffcf80', emissiveIntensity: 0.8 }),
    glowPaper: new THREE.MeshLambertMaterial({ color: '#e0502e', emissive: '#ff7a3a', emissiveIntensity: 0.9 }),
    flame: new THREE.MeshBasicMaterial({ color: '#ffd38a' }),
    cloth: new THREE.MeshLambertMaterial({ color: '#2d3d6b', side: THREE.DoubleSide }),
    dark: new THREE.MeshLambertMaterial({ color: '#1c1410' }),
    interior: new THREE.MeshLambertMaterial({ color: '#1c1410', emissive: '#ff9a4a', emissiveIntensity: 0 }),
    /** trunks & branches bend with the canopy (same weight curve) */
    treeWood: addWind(new THREE.MeshLambertMaterial({ map: barkTexture(), bumpMap: barkTexture(), bumpScale: 3, vertexColors: true }), 0.06, TREE_WEIGHT, 0),
    metal: new THREE.MeshStandardMaterial({ color: '#c9ccd2', roughness: 0.25, metalness: 0.9 }),
    vertex: new THREE.MeshLambertMaterial({ vertexColors: true }),
    // ---- village ----
    charred: woodMat('#3b3735'),
    earthWall: new THREE.MeshLambertMaterial({ color: '#cfae80' }),
    hedge: patchRock(new THREE.MeshLambertMaterial({ color: '#38501f', flatShading: true }), { mode: 'object', disp: 0.05, scale: 2.2, moss: 0, normal: 0.9 }),
    bamboo: new THREE.MeshLambertMaterial({ color: '#a19a62' }),
    clothRed: new THREE.MeshLambertMaterial({ color: '#8e2a2e', side: THREE.DoubleSide }),
    clothOchre: new THREE.MeshLambertMaterial({ color: '#b98a34', side: THREE.DoubleSide }),
    clothGreen: new THREE.MeshLambertMaterial({ color: '#41603d', side: THREE.DoubleSide }),
    /** clipped leaves for hedges, pots and vegetable rows (merged with the buildings, so no vertex colour) */
    leaf: (() => { const m = leafMaterial(0, '0.0', 0, false); m.color.set('#5f7d3a'); return m })(),
    leafDark: new THREE.MeshLambertMaterial({ color: '#4d6a34' }),
    soil: new THREE.MeshLambertMaterial({ color: '#5a4030' }),
    basinWater: new THREE.MeshStandardMaterial({ color: '#3f8a86', roughness: 0.1, metalness: 0.2 }),
    gold: new THREE.MeshStandardMaterial({ color: '#d6a842', roughness: 0.3, metalness: 0.85 }),
    // ---- arenas: dressed and polished stone, coloured plaster, glazed tiles, glass ----
    flag: metric(flagTexture(), '#ece6da', 4),
    flagWarm: metric(flagTexture(), '#e8d6bd', 4),
    marble: metric(marbleTexture(), '#ffffff', 2),
    redWall: metric(plasterTexture(), '#a3322a', 4),
    navy: metric(plasterTexture(), '#26324f', 4),
    whiteWall: metric(plasterTexture(), '#f2ece0', 4),
    roofGold: tileMat('#ffb847'),
    /** engraved lines in pale stone */
    inlay: new THREE.MeshLambertMaterial({ color: '#6f6a62' }),
    roofTeal: (() => { const t = tileMat('#4f7a76'); t.userData.uvm = 1.2; return t })(),
    trim: new THREE.MeshLambertMaterial({ color: '#c8682c' }),
    glassGreen: new THREE.MeshLambertMaterial({ color: '#3f9a5a', emissive: '#58d27a', emissiveIntensity: 0.35 }),
    glassBlue: new THREE.MeshLambertMaterial({ color: '#3f62b0', emissive: '#6f9cff', emissiveIntensity: 0.35 }),
    // ---- Dragon Hail: fitted black stone, near-black tiles, old iron ----
    roofDark: tileMat('#5b5c6b'),
    jailWall: fireLit(metric(flagTexture(), '#7d7a88', 4)),
    jailBase: fireLit(metric(flagTexture(), '#625f6c', 5)),
    jailFloor: fireLit(metric(flagTexture(), '#746f78', 4)),
    jailPlaster: fireLit(metric(plasterTexture(), '#a59c96', 4)),
    iron: fireLit(patchIron(new THREE.MeshStandardMaterial({ color: '#565358', roughness: 0.55, metalness: 0.45 }))),
    vertexFlat: patchRock(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), { mode: 'object', disp: 0.07, scale: 0.9, moss: 0.6 }),
  }
}

export const mats = () => (cache ??= make())

/** surfaces hidden under eaves, set in walls or flat on the ground are left out of the shadow map */
export const casts = (m: THREE.Material) => {
  const M = mats()
  return m !== M.paving && m !== M.flag && m !== M.flagWarm && m !== M.jailFloor && m !== M.marble && m !== M.inlay && m !== M.washi && m !== M.rafter && m !== M.soil && m !== M.roofEdge && m !== M.roofEdgeBrown && m !== M.roofEdgeGreen
}

/** Emissive materials driven by the lighting controller: [material, day intensity, night intensity]. */
export const emissives = (): [THREE.MeshLambertMaterial, number, number][] => {
  const M = mats()
  return [
    [M.washi, 0.04, 1.15],
    [M.paper, 0.04, 2.0],
    [M.glowPaper, 0.08, 2.2],
    [M.interior, 0, 1.6],
    [M.glassGreen, 0.35, 1.6],
    [M.glassBlue, 0.35, 1.6],
  ]
}

/** Shared unit geometries; scale them per mesh. */
export const geo = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 12),
  cyl6: new THREE.CylinderGeometry(0.5, 0.5, 1, 6),
  sphere: new THREE.SphereGeometry(0.5, 16, 12),
}
