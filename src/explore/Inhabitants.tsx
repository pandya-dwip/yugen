// Places and animates everyone who lives on Yūgen's islands.
// Each character stands on its true surface (terrain or elevated wooden deck) with collision proxies
// exported to collision.ts so the playable Samurai walks naturally around them. What they do all day is in routines.ts.
import * as THREE from 'three'
import { useLayoutEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { bil, dl, gtl, gvl, heightAt, hl, hml, ml, mnl, sl, sml, vl, greatTree, mountain } from '../scene/world'
import {
  buildApprentice, buildArtist, buildFisherman, buildHerbalist, buildMaiden, buildMerchant, buildMonk, buildStoryteller, buildWarrior,
  animateNpcMotion,
  buildCaretaker,
  buildMountainKeeper,
  buildOldMaster,
  buildPrisoner,
  buildPlayfulWanderer,
  buildResident,
  buildRogueNinja,
  buildMusician,
  setNpcDetail,
  updateNpcRim,
  type NpcRig,
} from './npcs'
import { prisonPlacements } from './prison'
import { npcSolid, surfaceAt } from './collision'
import { talk } from './people'
import { isLow, live, makeLife, pinFurniture, type Life } from './routines'
import { explore, player } from './store'

export interface NpcPlacement {
  id: string
  x: number
  z: number
  /** exact world Y (undefined = sample highest surface below yMax) */
  y?: number
  yMax?: number
  yaw: number
  r: number
  build: (islander?: boolean) => NpcRig
}

const at = ([x, z]: number[], p: Omit<NpcPlacement, 'x' | 'z'>): NpcPlacement => ({ x, z, ...p })

/** Canonical placements — verified clear of buildings, lanterns, ponds, bridges, and paths. */
export const NPC_PLACEMENTS: NpcPlacement[] = [
  // A. Grand Mansion — Old Master inside the stone-paved private training courtyard, facing the pond & court
  { id: 'oldMaster', x: ml(5.0, 5.8)[0], z: ml(5.0, 5.8)[1], yMax: 2, yaw: -2.4, r: 0.36, build: buildOldMaster },
  // B. Samurai Training Island — Rogue Ninja in secluded side practice area, watching the yard
  { id: 'rogueNinja', x: dl(-5.6, 7.2)[0], z: dl(-5.6, 7.2)[1], yMax: 4, yaw: 1.9, r: 0.34, build: buildRogueNinja },
  // C. Original Residential Village — Friendly Resident right beside the main road & ikodate house
  { id: 'resident', x: vl(-3.6, 4.1)[0], z: vl(-3.6, 4.1)[1], yMax: 2, yaw: 2.6, r: 0.34, build: buildResident },
  // D. Great Tree Village — Playful Wanderer on the elevated Elder Heart Tree Tier-1 wooden deck
  {
    id: 'playfulWanderer',
    x: gtl(1.9, 0.3)[0],
    z: gtl(1.9, 0.3)[1],
    y: heightAt(greatTree, gtl(0.0, -2.2)[0], gtl(0.0, -2.2)[1]) + 3.8,
    yaw: -0.9,
    r: 0.32,
    build: buildPlayfulWanderer,
  },
  // E. Mountain River Village — Mountain Keeper on the Waterfall Viewing Lookout Deck overlooking the falls
  {
    id: 'mountainKeeper',
    x: mnl(-0.3, -6.1)[0],
    z: mnl(-0.3, -6.1)[1],
    y: heightAt(mountain, mnl(-0.8, -6.6)[0], mnl(-0.8, -6.6)[1]) + 0.35,
    yaw: -2.35,
    r: 0.36,
    build: buildMountainKeeper,
  },
  // F. Traditional Hamlet — Elderly Caretaker tending her fenced vegetable garden
  { id: 'caretaker', x: hl(-5.6, 7.8)[0], z: hl(-5.6, 7.8)[1], yMax: 0, yaw: -2.8, r: 0.32, build: buildCaretaker },
  // G. Natural Sanctuary — Wandering Musician playing shamisen beside the grand sakura & pond
  { id: 'musician', x: sl(-2.0, -4.4)[0], z: sl(-2.0, -4.4)[1], yMax: 2, yaw: 0.55, r: 0.34, build: buildMusician },
  // ---- townsfolk (met, not played)
  // Upper Sanctuary — monk on the lawn beside the path, near the sakura
  at([-4.3, 4.3], { id: 'monk', yMax: 2, yaw: 0.9, r: 0.42, build: buildMonk }),
  // Grand Battle Island — merchant at the end of the market row, facing the road
  at(bil(8.0, 30.9), { id: 'merchant', yMax: 1, yaw: 1.57, r: 0.42, build: buildMerchant }),
  // Grand Village — shrine maiden beside the torii
  at(gvl(-18.4, 1.9), { id: 'maiden', yMax: 0, yaw: 1.2, r: 0.32, build: buildMaiden }),
  // Training Island — apprentice drilling in the sand yard
  at(dl(-0.6, 1.6), { id: 'apprentice', yMax: 4, yaw: 0.3, r: 0.36, build: buildApprentice }),
  // Great Tree Village — herbalist among the ground growth
  at(gtl(5.4, 10.5), { id: 'herbalist', yMax: 1, yaw: 0.2, r: 0.36, build: buildHerbalist }),
  // Hollow Mountain City — storyteller on his stool by the fountain
  at(hml(-0.61, 2.95), { id: 'storyteller', yMax: 1, yaw: -1.2, r: 0.5, build: buildStoryteller }),
  // Lower Island — fisherman at the waterfall pool
  at([4.97, 12.01], { id: 'fisherman', yMax: -4, yaw: -1.34, r: 0.5, build: buildFisherman }),
  // Celestial Arena — the reigning champion on the summit paving
  at(sml(4.6, 14.6), { id: 'warrior', yMax: 14, yaw: 0.3, r: 0.36, build: buildWarrior }),
  // Mountain River — painter on the observation terrace (deck height, past the rim), easel toward the view
  at([-70.0, -24.41], { id: 'artist', y: -0.01, yaw: -0.8, r: 0.5, build: buildArtist }),
  // Dragon Hail — the inmates, each in a cell of their own
  ...prisonPlacements(buildPrisoner),
]

/** The rigs standing on the islands (the dialogue panel measures distance to them). */
export const islanders: NpcRig[] = []

const NEAR2 = 14 * 14, MOVE2 = 34 * 34, HIDE2 = 75 * 75
const NOTICE2 = 2.4 * 2.4 // just inside the reach of a conversation
const PATIENCE = 9 // seconds before work goes on under a silent visitor's eyes
const PORTRAIT = 9 // layer seen only by the portrait camera
const turnTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from))

export function Inhabitants() {
  const npcs = useMemo(() => {
    return NPC_PLACEMENTS.map((p) => {
      const rig = p.build(true), y = p.y ?? surfaceAt(p.x, p.z, p.yMax ?? 10).h
      rig.root.position.set(p.x, Number.isFinite(y) ? y : 0, p.z)
      rig.root.rotation.y = p.yaw
      for (const o of rig.near) o.layers.enable(PORTRAIT)
      return rig
    })
  }, [])
  useLayoutEffect(() => {
    islanders.splice(0, Infinity, ...npcs)
    if (import.meta.env.DEV) Object.assign(window, { islanders })
  }, [npcs])
  const lives = useMemo(() => npcs.map((r) => ({ ...makeLife(r, r.root.position.y), waited: 0, skipped: 0 })), [npcs])
  useLayoutEffect(() => { if (import.meta.env.DEV) Object.assign(window, { lives }) }, [lives])
  const view = useMemo(() => ({ m: new THREE.Matrix4(), f: new THREE.Frustum(), s: new THREE.Sphere(), frame: 0 }), [])

  useFrame(({ clock, camera, gl, scene }, dt) => {
    const t = clock.elapsedTime, frame = ++view.frame
    updateNpcRim()
    view.f.setFromProjectionMatrix(view.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    npcs.forEach((r, i) => {
      if (!(r.root.visible = explore.character !== r.id)) return
      const l = lives[i], pos = r.root.position, d2 = camera.position.distanceToSquared(pos), talking = talk.id === r.id
      view.s.center.copy(pos)
      view.s.radius = 3
      const seen = d2 < HIDE2 && view.f.intersectsSphere(view.s)
      const px = player.pos.x - pos.x, pz = player.pos.z - pos.z
      const close = talking || (explore.mode !== 'free' && px * px + pz * pz < NOTICE2 && Math.abs(player.pos.y - pos.y) < 1.5)
      l.waited = close && !talking ? l.waited + dt : 0
      const heed = talking || (close && (l.waited < PATIENCE || l.doing !== 'spot'))
      live(l, Math.min(dt, 0.1), !seen && d2 > MOVE2, close)
      follow(l)
      if (!(r.root.visible = d2 < HIDE2)) return
      setNpcDetail(r, talking || d2 < NEAR2 * (r.near[0].visible ? 1.15 : 1))
      // turn to whoever comes up, and back to work afterwards
      if (heed || r.talk > 0) {
        r.talk = THREE.MathUtils.damp(r.talk, heed ? 1 : 0, 5, dt)
        if (!heed && r.talk < 0.01) r.talk = 0
        const toPlayer = Math.atan2(px, pz)
        if (isLow(l)) r.look = THREE.MathUtils.clamp(turnTo(r.root.rotation.y, toPlayer), -1.05, 1.05)
        else {
          r.look = 0
          if (heed || l.doing === 'spot') r.root.rotation.y = r.talk ? r.root.rotation.y + turnTo(r.root.rotation.y, heed ? toPlayer : l.yaw) * (1 - Math.exp(-5 * dt)) : l.yaw
        }
      }
      // off screen nobody sees it; far off a breath is under a pixel, and a stride reads well at a third of the frames
      l.skipped += dt
      const busy = l.speed > 0 || r.fade > 0
      if (l.stale || (seen && (d2 < MOVE2 || (busy && (frame + i) % 3 === 0)))) {
        animateNpcMotion(r, { speed: l.speed, grounded: true, vy: 0, yawRate: l.yawRate, t }, Math.min(l.skipped, 0.1))
        pinFurniture(l)
        l.skipped = 0
        l.stale = false
      }
      if (talking && talk.portrait && r.talk > 0.6) {
        portrait(gl, scene, r, talk.portrait)
        talk.portrait = null
      }
    })
  })

  return (
    <group name="inhabitants">
      {npcs.map((r) => (
        <primitive key={r.id} object={r.root} />
      ))}
    </group>
  )
}

/** Keep the collision cylinder under its owner. */
function follow(l: Life) {
  const s = (l.solid ??= npcSolid(l.rig.id)), p = l.rig.root.position
  s.x = p.x
  s.z = p.z
  s.y0 = p.y - 0.3
  s.y1 = p.y + 1.8
}

/** One still of the speaker for the dialogue panel, drawn with the world's own lights so no shader is compiled for it. */
function portrait(gl: THREE.WebGLRenderer, scene: THREE.Scene, r: NpcRig, out: HTMLCanvasElement) {
  const W = out.width, H = out.height, cam = new THREE.PerspectiveCamera(24, W / H, 0.1, 6)
  const target = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType })
  r.root.updateMatrixWorld(true)
  const head = r.bones.head.getWorldPosition(new THREE.Vector3()), k = r.def.scale ?? 1, a = r.root.rotation.y + r.look * r.talk + 0.32
  head.y += 0.06 * k
  cam.position.set(head.x + Math.sin(a) * 1.35 * k, head.y + 0.05 * k, head.z + Math.cos(a) * 1.35 * k)
  cam.lookAt(head)
  cam.layers.set(PORTRAIT)
  scene.traverse((o) => { if ((o as THREE.Light).isLight) o.layers.enable(PORTRAIT) })
  const bg = scene.background, auto = gl.shadowMap.autoUpdate, due = gl.shadowMap.needsUpdate, was = gl.getRenderTarget(), clear = gl.getClearColor(new THREE.Color()), alpha = gl.getClearAlpha()
  scene.background = null
  gl.shadowMap.autoUpdate = gl.shadowMap.needsUpdate = false
  gl.setRenderTarget(target)
  gl.setClearColor(0, 0)
  gl.clear()
  gl.render(scene, cam)
  const px = new Uint16Array(W * H * 4), img = new ImageData(W, H)
  gl.readRenderTargetPixels(target, 0, 0, W, H, px)
  gl.setRenderTarget(was)
  gl.setClearColor(clear, alpha)
  gl.shadowMap.autoUpdate = auto
  gl.shadowMap.needsUpdate = due
  scene.background = bg
  target.dispose()
  // expose for the sitter, so faces read the same at noon and at midnight
  const v = Float32Array.from(px, THREE.DataUtils.fromHalfFloat)
  let sum = 0, n = 0
  for (let i = 0; i < v.length; i += 4) if (v[i + 3] > 0.5) (sum += v[i] * 0.3 + v[i + 1] * 0.6 + v[i + 2] * 0.1), n++
  const e = 0.3 / Math.max(1e-4, sum / Math.max(1, n))
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const s = ((H - 1 - y) * W + x) * 4, d = (y * W + x) * 4
    for (let c = 0; c < 3; c++) img.data[d + c] = 255 * Math.pow(1 - Math.exp(-1.25 * e * v[s + c]), 1 / 2.2)
    img.data[d + 3] = 255 * v[s + 3]
  }
  out.getContext('2d')!.putImageData(img, 0, 0)
}
