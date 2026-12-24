// Shared procedural PBR materials for the playable roster. Eight finishes (cloth, silk, leather, wood, straw,
// metal, skin, hair); every colour lives in vertex colours, so each character is at most one draw per finish.
import * as THREE from 'three'
import { injectFog } from '../../env/heightFog'
import { env } from '../../env/environment'
import { rng } from '../../lib/noise'

export const MAT_KEYS = ['cloth', 'silk', 'leather', 'wood', 'straw', 'metal', 'skin', 'hair'] as const
export type MatKey = (typeof MAT_KEYS)[number]

const S = 128
type Field = Float32Array

function noiseTile(seed: number, px: number, py: number, oct: number): Field {
  const out = new Float32Array(S * S), r = rng(seed)
  let amp = 0.5, norm = 0
  for (let o = 0; o < oct; o++) {
    const nx = px << o, ny = py << o, g = Float32Array.from({ length: nx * ny }, () => r())
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const fx = (x / S) * nx, fy = (y / S) * ny, xi = Math.floor(fx), yi = Math.floor(fy)
        const sm = (t: number) => t * t * (3 - 2 * t), u = sm(fx - xi), w = sm(fy - yi)
        const at = (a: number, b: number) => g[(b % ny) * nx + (a % nx)]
        out[y * S + x] += amp * ((at(xi, yi) * (1 - u) + at(xi + 1, yi) * u) * (1 - w) + (at(xi, yi + 1) * (1 - u) + at(xi + 1, yi + 1) * u) * w)
      }
    norm += amp
    amp *= 0.5
  }
  return out.map((v) => v / norm)
}
const field = (f: (x: number, y: number, i: number) => number): Field => {
  const out = new Float32Array(S * S)
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) out[y * S + x] = f(x / S, y / S, y * S + x)
  return out
}
/** tile = world size (m) covered by one repeat — garment UVs are authored in metres. */
function texture(px: (i: number, x: number, y: number) => [number, number, number], tile: number) {
  const c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d')!, img = g.createImageData(S, S)
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const i = y * S + x, v = px(i, x, y)
      for (let k = 0; k < 3; k++) img.data[i * 4 + k] = v[k] * 255
      img.data[i * 4 + 3] = 255
    }
  g.putImageData(img, 0, 0)
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(1 / tile, 1 / tile)
  t.anisotropy = 4
  return t
}
const normalTex = (h: Field, k: number, tile: number) =>
  texture((_, x, y) => {
    const at = (a: number, b: number) => h[((b + S) % S) * S + ((a + S) % S)]
    const dx = (at(x + 1, y) - at(x - 1, y)) * k, dy = (at(x, y + 1) - at(x, y - 1)) * k, l = Math.hypot(dx, dy, 1)
    return [0.5 - dx / l / 2, 0.5 + dy / l / 2, 0.5 + 0.5 / l]
  }, tile)
const greyTex = (h: Field, lo: number, hi: number, tile: number) => texture((i) => { const v = lo + (hi - lo) * h[i]; return [v, v, v] }, tile)

/** Woven / dyed Japanese patterns drawn analytically in the fragment shader (crisp up close, fades at distance). */
const PATTERN_GLSL = /* glsl */ `
varying vec4 vPat; varying vec2 vPUv;
float pLine(float d, float w, float aa){ return 1.0 - smoothstep(w - aa, w + aa, d); }
float pattern(int id, vec2 p){
  if (id == 1) { p *= 30.0; float aa = fwidth(p.x); return mix(pLine(abs(fract(p.x) - .5), .13, aa), .26, smoothstep(.35, .9, aa)); }          // shima stripes
  if (id == 2) { p *= 25.0; p.x += .5 * mod(floor(p.y), 2.0); vec2 q = abs(fract(p) - .5); float aa = fwidth(p.y);                              // kasuri crosses
    return mix(max(pLine(q.x, .05, aa) * step(q.y, .2), pLine(q.y, .05, aa) * step(q.x, .2)), .07, smoothstep(.3, .8, aa)); }
  if (id == 3) { p *= 13.0; float aa = fwidth(p.y) * 1.2, j0 = ceil((p.y - .5) / .25), v = 0.0;                                                 // seigaiha waves
    for (int k = 0; k < 3; k++) { float j = j0 + float(k); vec2 c = vec2(floor(p.x - .5 * mod(j, 2.0)) + .5 + .5 * mod(j, 2.0), j * .25);
      float d = distance(p, c); if (d < .5) { v = max(max(pLine(abs(d - .46), .025, aa), pLine(abs(d - .32), .02, aa)), pLine(abs(d - .18), .02, aa)); break; } }
    return mix(v, .22, smoothstep(.15, .45, aa)); }
  if (id == 4) { p *= 13.0; vec2 q = abs(fract(p) - .5); float aa = fwidth(p.y) * 1.4, d = q.x + q.y;                                          // hishi lattice
    return mix(max(pLine(abs(d - .5), .035, aa), pLine(d, .13, aa)), .14, smoothstep(.3, .8, aa)); }
  if (id == 5) { p *= 8.5; p.x += .5 * mod(floor(p.y), 2.0); vec2 q = fract(p) - .5; float aa = fwidth(p.y) * 1.2, r = length(q), a = atan(q.y, q.x); // scattered blossoms
    float f = pLine(r, .2 * (.68 + .32 * abs(cos(a * 2.5))), aa) - pLine(r, .045, aa); return mix(f, .08, smoothstep(.3, .8, aa)); }
  if (id == 6) { p *= 17.0; float aa = fwidth(p.y); vec2 q = abs(fract(p) - .5); return mix(.5 * (pLine(q.x, .16, aa) + pLine(q.y, .16, aa)), .32, smoothstep(.35, .9, aa)); } // koshi check
  if (id == 7) { p *= vec2(55.0, 34.0); p.x += .5 * mod(floor(p.y), 2.0); float aa = fwidth(p.y); vec2 q = abs(fract(p) - .5);                   // sashiko running stitch
    return mix(pLine(q.y, .1, aa) * pLine(q.x, .3, aa), .12, smoothstep(.35, .9, aa)); }
  return 0.0;
}
`
export const PAT = { none: 0, stripe: 1, kasuri: 2, waves: 3, lattice: 4, blossom: 5, check: 6, sashiko: 7 } as const

interface Mats { all: Record<MatKey, THREE.MeshStandardMaterial>; uRim: { value: THREE.Color } }
let cache: Mats | undefined
export function getMaterials(): Mats {
  if (cache) return cache
  const uRim = { value: new THREE.Color(0, 0, 0) }
  const patch = <M extends THREE.MeshStandardMaterial>(m: M, rim: number, key: string, patterned = false) => {
    m.vertexColors = true
    m.onBeforeCompile = (s) => {
      injectFog(s)
      s.uniforms.uRim = uRim
      s.fragmentShader =
        'uniform vec3 uRim;\n' +
        s.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          float rimF = 1.0 - saturate(dot(normalize(vViewPosition), normal));
          totalEmissiveRadiance += uRim * (rimF * rimF * rimF * ${rim.toFixed(2)});`,
        )
      // stretched cloth and thin hair locks: trust the real surface where the smooth normal has turned away from it
      if (patterned || key === 'hair') s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          vec3 faceN = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
          faceN *= sign(dot(faceN, vViewPosition));
          normal = normalize(mix(faceN, normal, smoothstep(0.25, 0.8, dot(faceN, normal))));`)
      if (!patterned) return
      s.vertexShader = 'attribute vec4 aPat; varying vec4 vPat; varying vec2 vPUv;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPat = aPat; vPUv = uv;')
      s.fragmentShader = PATTERN_GLSL + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
          int pid = int(vPat.w + .5);
          if (pid > 0) diffuseColor.rgb = mix(diffuseColor.rgb, vPat.rgb, pattern(pid, vPUv) * .85);`)
    }
    m.customProgramCacheKey = () => 'roster-' + key
    return m
  }
  const wear = noiseTile(5, 4, 4, 4)
  const micro = noiseTile(9, 32, 32, 2)
  const TAU = Math.PI * 2
  const weave = field((x, y, i) => {
    const over = (Math.floor(x * 16) + Math.floor(y * 16)) % 2 ? Math.abs(Math.sin(x * 16 * Math.PI)) : Math.abs(Math.sin(y * 16 * Math.PI))
    return over * 0.7 + micro[i] * 0.4
  })
  const satin = field((x, y, i) => Math.sin((x * 24 + y * 24) * TAU) * 0.16 + micro[i] * 0.3)
  const hide = noiseTile(37, 24, 24, 3)
  const grainN = noiseTile(61, 24, 2, 3)
  const grain = field((x, _y, i) => Math.pow(Math.abs(Math.sin((x * 5 + grainN[i] * 1.4) * Math.PI)), 0.5) * 0.6 + grainN[i] * 0.4)
  const strands = noiseTile(71, 48, 2, 2)
  const braid = field((x, y) => {
    const cx = x * 8, k = Math.floor(cx) % 2 ? 1 : -1
    return Math.abs(Math.sin((y * 8 + k * (cx % 1) * 0.8) * Math.PI)) * 0.7 + Math.sin((cx % 1) * Math.PI) * 0.4
  })
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o)
  const D = THREE.DoubleSide, N = (k: number) => new THREE.Vector2(k, k)
  const all: Mats['all'] = {
    cloth: patch(std({ roughness: 1, normalMap: normalTex(weave, 1.6, 0.075), normalScale: N(0.4), roughnessMap: greyTex(micro, 0.82, 1, 0.2), map: greyTex(wear, 0.8, 1.1, 0.55), side: D }), 0.8, 'cloth', true),
    silk: patch(std({ roughness: 1, metalness: 0.04, normalMap: normalTex(satin, 1.0, 0.06), normalScale: N(0.22), roughnessMap: greyTex(micro, 0.6, 0.76, 0.2), side: D }), 1, 'silk', true),
    leather: patch(std({ roughness: 1, metalness: 0.03, normalMap: normalTex(hide, 3, 0.12), normalScale: N(0.5), roughnessMap: greyTex(hide, 0.45, 0.85, 0.12), map: greyTex(wear, 0.72, 1.15, 0.2), side: D }), 0.7, 'leather'),
    wood: patch(std({ roughness: 0.68, normalMap: normalTex(grain, 1.6, 0.12), normalScale: N(0.4), map: greyTex(grain, 0.7, 1.08, 0.12), side: D }), 0.7, 'wood'),
    straw: patch(std({ roughness: 0.94, normalMap: normalTex(braid, 2.6, 0.07), normalScale: N(0.8), map: greyTex(braid, 0.62, 1.1, 0.07), side: D }), 0.7, 'straw'),
    metal: patch(std({ roughness: 0.36, metalness: 0.88, normalMap: normalTex(micro, 0.8, 0.1), normalScale: N(0.2), side: D }), 1.1, 'metal'),
    skin: patch(std({ roughness: 0.6, metalness: 0 }), 0.55, 'skin'),
    hair: patch(std({ roughness: 0.84, normalMap: normalTex(strands, 2.6, 0.07), normalScale: N(0.6), map: greyTex(strands, 0.62, 1.15, 0.07), side: D }), 0.8, 'hair'),
  }
  return (cache = { all, uRim })
}

export function updateNpcRim() {
  getMaterials().uRim.value.copy(env.c.hemiSky).multiplyScalar(0.08 + env.u.uLamps.value * 0.32)
}
