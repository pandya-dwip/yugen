// Shared materials — created once and reused across every component.
import * as THREE from 'three'
import { roofTexture, shojiTexture, thatchTexture, woodTexture } from '../lib/textures'
import { patchRock } from '../lib/rockShader'
import { addWind } from '../lib/wind'

let cache: ReturnType<typeof make> | undefined
export const TREE_WEIGHT = 'pow(max(position.y, 0.0) * 0.3, 2.0)'

function make() {
  const wood = woodTexture()
  // the grain doubles as a bump map: warm hand-planed wood keeps its look but catches light along the grain
  const woodMat = (color: string, rough = 0.85) => new THREE.MeshStandardMaterial({ map: wood, bumpMap: wood, bumpScale: 1.6, color, roughness: rough })
  return {
    woodDark: woodMat('#6b4a32'),
    woodWarm: woodMat('#b98a5c'),
    woodPale: woodMat('#d9b98c'),
    woodAged: woodMat('#8a6a4c'),
    lacquer: new THREE.MeshStandardMaterial({ color: '#b3332a', roughness: 0.55 }),
    lacquerDark: new THREE.MeshStandardMaterial({ color: '#2a1b16', roughness: 0.6 }),
    stone: patchRock(new THREE.MeshStandardMaterial({ color: '#a8a398', roughness: 0.95, flatShading: true }), { mode: 'object', disp: 0, scale: 0.9, moss: 0.35, normal: 0.7 }),
    stoneMoss: patchRock(new THREE.MeshStandardMaterial({ color: '#9a9c84', roughness: 0.95, flatShading: true }), { mode: 'object', disp: 0, scale: 0.9, moss: 0.75, normal: 0.7 }),
    plaster: new THREE.MeshStandardMaterial({ color: '#efe6d2', roughness: 0.95 }),
    shoji: new THREE.MeshStandardMaterial({
      map: shojiTexture(),
      emissive: new THREE.Color('#ffb860'),
      emissiveMap: shojiTexture(),
      emissiveIntensity: 0.06,
      roughness: 0.9,
    }),
    roof: (() => {
      const t = roofTexture()
      return new THREE.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: 2.5, roughness: 0.6, metalness: 0.1, side: THREE.DoubleSide })
    })(),
    roofEdge: new THREE.MeshStandardMaterial({ color: '#2c353f', roughness: 0.55, metalness: 0.15 }),
    thatch: new THREE.MeshStandardMaterial({ map: thatchTexture(), bumpMap: thatchTexture(), bumpScale: 3, roughness: 1, side: THREE.DoubleSide }),
    rafter: new THREE.MeshStandardMaterial({ map: wood, color: '#7a5a3e', roughness: 0.9, side: THREE.DoubleSide }),
    rope: new THREE.MeshStandardMaterial({ color: '#d8c79a', roughness: 1 }),
    paper: new THREE.MeshStandardMaterial({ color: '#fff4dc', emissive: '#ffcf80', emissiveIntensity: 0.8, roughness: 1 }),
    glowPaper: new THREE.MeshStandardMaterial({ color: '#e0502e', emissive: '#ff7a3a', emissiveIntensity: 0.9, roughness: 0.8 }),
    flame: new THREE.MeshBasicMaterial({ color: '#ffd38a' }),
    cloth: new THREE.MeshStandardMaterial({ color: '#2d3d6b', roughness: 0.95, side: THREE.DoubleSide }),
    dark: new THREE.MeshStandardMaterial({ color: '#1c1410', roughness: 1 }),
    interior: new THREE.MeshStandardMaterial({ color: '#1c1410', emissive: '#ff9a4a', emissiveIntensity: 0, roughness: 1 }),
    /** trunks & branches bend with the canopy (same weight curve) */
    treeWood: addWind(new THREE.MeshStandardMaterial({ map: wood, bumpMap: wood, bumpScale: 2, color: '#5e4330', roughness: 0.9 }), 0.06, TREE_WEIGHT, 0),
    metal: new THREE.MeshStandardMaterial({ color: '#c9ccd2', roughness: 0.25, metalness: 0.9 }),
    vertex: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
    // ---- village ----
    concrete: new THREE.MeshStandardMaterial({ color: '#e2dbcc', roughness: 0.92 }),
    concreteDark: new THREE.MeshStandardMaterial({ color: '#9c968c', roughness: 0.9 }),
    /** window glass: cool by day, warm lit rooms after dusk */
    glass: new THREE.MeshStandardMaterial({ color: '#33414c', roughness: 0.12, metalness: 0.4, emissive: '#ffbf76', emissiveIntensity: 0 }),
    siding: woodMat('#b4c1bd', 0.8),
    charred: woodMat('#3b3735', 0.9),
    metalRoof: new THREE.MeshStandardMaterial({ color: '#566870', roughness: 0.45, metalness: 0.35, side: THREE.DoubleSide }),
    earthWall: new THREE.MeshStandardMaterial({ color: '#cfae80', roughness: 1 }),
    hedge: patchRock(new THREE.MeshStandardMaterial({ color: '#557f3c', roughness: 0.95, flatShading: true }), { mode: 'object', disp: 0.05, scale: 2.2, moss: 0, normal: 0.9 }),
    bamboo: new THREE.MeshStandardMaterial({ color: '#93ad58', roughness: 0.6 }),
    clothRed: new THREE.MeshStandardMaterial({ color: '#8e2a2e', roughness: 0.95, side: THREE.DoubleSide }),
    clothOchre: new THREE.MeshStandardMaterial({ color: '#b98a34', roughness: 0.95, side: THREE.DoubleSide }),
    clothGreen: new THREE.MeshStandardMaterial({ color: '#41603d', roughness: 0.95, side: THREE.DoubleSide }),
    soil: new THREE.MeshStandardMaterial({ color: '#5a4030', roughness: 1 }),
    basinWater: new THREE.MeshStandardMaterial({ color: '#3f8a86', roughness: 0.1, metalness: 0.2 }),
    gold: new THREE.MeshStandardMaterial({ color: '#d6a842', roughness: 0.3, metalness: 0.85 }),
    vend: new THREE.MeshStandardMaterial({ color: '#f4f1e8', emissive: '#fff2d6', emissiveIntensity: 0.3, roughness: 0.5 }),
    vertexFlat: patchRock(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }), { mode: 'object', disp: 0.07, scale: 0.9, moss: 0.6 }),
  }
}

export const mats = () => (cache ??= make())

/** Emissive materials driven by the lighting controller: [material, day intensity, night intensity]. */
export const emissives = (): [THREE.MeshStandardMaterial, number, number][] => {
  const M = mats()
  return [
    [M.shoji, 0.05, 1.45],
    [M.paper, 0.04, 2.0],
    [M.glowPaper, 0.08, 2.2],
    [M.interior, 0, 1.6],
    [M.glass, 0, 1.15],
    [M.vend, 0.25, 1.4],
  ]
}

/** Shared unit geometries; scale them per mesh. */
export const geo = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 12),
  cyl6: new THREE.CylinderGeometry(0.5, 0.5, 1, 6),
  sphere: new THREE.SphereGeometry(0.5, 16, 12),
}
