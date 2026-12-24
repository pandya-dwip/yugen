// The hero's house (upper sanctuary) and the thatched hut (lower garden).
import { useMemo } from 'react'
import * as THREE from 'three'
import { roofGeometry } from '../lib/geometry'
import { heightAt, lower, upper, type Level } from './world'
import { geo, mats } from './materials'

type M = THREE.Material
const Box = ({ p, s, m, r = 0, shadow = true }: { p: [number, number, number]; s: [number, number, number]; m: M; r?: number; shadow?: boolean }) => (
  <mesh geometry={geo.box} position={p} scale={s} rotation-y={r} material={m} castShadow={shadow} receiveShadow />
)

export function groundMax(L: Level, x: number, z: number, hw: number, hd: number) {
  let h = -Infinity
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) h = Math.max(h, heightAt(L, x + (i / 2) * hw, z + (j / 2) * hd))
  return h
}

function Roof({ o, y, tiles, under }: { o: Parameters<typeof roofGeometry>[0]; y: number; tiles: M; under: M }) {
  const r = useMemo(() => roofGeometry(o), [o])
  const M = mats()
  return (
    <group position-y={y}>
      <mesh geometry={r.surface} material={tiles} castShadow receiveShadow />
      {/* rafters underneath the eaves */}
      <mesh geometry={r.surface} material={under} position-y={-0.09} scale={[0.995, 1, 0.995]} receiveShadow />
      <mesh geometry={r.fascia} material={M.woodDark} castShadow />
      <mesh geometry={r.hips} material={M.roofEdge} castShadow />
      {r.ridgeHalf > 0 && (
        <>
          <Box p={[0, o.h + 0.08, 0]} s={[r.ridgeHalf * 2 + 0.2, 0.2, 0.2]} m={M.roofEdge} />
          <Box p={[0, o.h + 0.2, 0]} s={[r.ridgeHalf * 2 + 0.05, 0.08, 0.12]} m={M.roofEdge} />
          {[-1, 1].map((s) => (
            <group key={s} position={[s * (r.ridgeHalf + 0.12), o.h + 0.14, 0]} rotation-z={-s * 0.35}>
              <Box p={[0, 0.16, 0]} s={[0.14, 0.42, 0.22]} m={M.roofEdge} />
              <Box p={[s * 0.06, 0.38, 0]} s={[0.1, 0.12, 0.16]} m={M.roofEdge} />
            </group>
          ))}
        </>
      )}
    </group>
  )
}

/** Red paper lantern hanging from the eave. */
export function Chochin({ p }: { p: [number, number, number] }) {
  const M = mats()
  return (
    <group position={p}>
      <mesh geometry={geo.cyl6} scale={[0.01, 0.3, 0.01]} position-y={0.15} material={M.dark} />
      <mesh geometry={geo.sphere} scale={[0.32, 0.42, 0.32]} position-y={-0.18} material={M.glowPaper} />
      <mesh geometry={geo.cyl} scale={[0.2, 0.05, 0.2]} position-y={0.03} material={M.lacquerDark} />
      <mesh geometry={geo.cyl} scale={[0.2, 0.05, 0.2]} position-y={-0.4} material={M.lacquerDark} />
    </group>
  )
}

export const HOUSE = { x: -3.2, z: -3.7 }
/** Shared with the explore collision proxies: inner room, veranda platform, eave footprint. */
export const HOUSE_DIM = { W: 5.4, D: 3.6, WH: 2.1, VW: 7.0, VD: 5.2, roofHW: 4.25, roofHD: 3.25, roofH: 2.0 }
export const houseBase = () => groundMax(upper, HOUSE.x, HOUSE.z, 3.6, 2.8)

export function House() {
  const M = mats()
  const base = useMemo(houseBase, [])
  const floor = base + 0.62
  const { W, D, WH, VW, VD } = HOUSE_DIM // inner room, veranda platform
  const roofO = useMemo(() => ({ hw: HOUSE_DIM.roofHW, hd: HOUSE_DIM.roofHD, h: HOUSE_DIM.roofH, curve: 1.9, lift: 0.42, tile: 0.75 }), [])
  const porchO = useMemo(() => ({ hw: 1.15, hd: 0.8, h: 0.55, curve: 1.6, lift: 0.18, tile: 0.5 }), [])

  const posts: [number, number][] = []
  for (let i = 0; i <= 4; i++) posts.push([-W / 2 + (i / 4) * W, D / 2], [-W / 2 + (i / 4) * W, -D / 2])
  for (let j = 1; j < 3; j++) posts.push([-W / 2, -D / 2 + (j / 3) * D], [W / 2, -D / 2 + (j / 3) * D])
  const outer: [number, number][] = [[-VW / 2 + 0.1, VD / 2 - 0.1], [VW / 2 - 0.1, VD / 2 - 0.1], [-VW / 2 + 0.1, -VD / 2 + 0.1], [VW / 2 - 0.1, -VD / 2 + 0.1]]

  // shoji panels: front has an open centre bay for the noren entrance
  const panels: { p: [number, number, number]; r: number; w: number }[] = []
  const bay = W / 4
  for (let i = 0; i < 4; i++) {
    const cx = -W / 2 + bay * (i + 0.5)
    if (i !== 1) panels.push({ p: [cx, floor + WH / 2, D / 2 - 0.02], r: 0, w: bay - 0.14 })
  }
  for (let j = 0; j < 3; j++) {
    const cz = -D / 2 + (D / 3) * (j + 0.5)
    panels.push({ p: [W / 2 - 0.02, floor + WH / 2, cz], r: Math.PI / 2, w: D / 3 - 0.14 })
    panels.push({ p: [-W / 2 + 0.02, floor + WH / 2, cz], r: -Math.PI / 2, w: D / 3 - 0.14 })
  }
  const entranceX = -W / 2 + bay * 1.5

  return (
    <group position={[HOUSE.x, 0, HOUSE.z]}>
      {/* stone plinth */}
      <mesh geometry={geo.box} position={[0, base - 0.35, 0]} scale={[VW + 0.5, 1.3, VD + 0.5]} material={M.stone} castShadow receiveShadow />
      <mesh geometry={geo.box} position={[0, base + 0.33, 0]} scale={[VW + 0.6, 0.08, VD + 0.6]} material={M.stoneMoss} receiveShadow />
      {/* support stubs under the floor */}
      {outer.concat(posts).map(([x, z], i) => (
        <mesh key={'f' + i} geometry={geo.cyl6} position={[x, base + 0.48, z]} scale={[0.22, 0.25, 0.22]} material={M.stone} castShadow />
      ))}
      {/* floor deck with engawa */}
      <Box p={[0, floor - 0.05, 0]} s={[VW, 0.12, VD]} m={M.woodWarm} />
      <Box p={[0, floor - 0.16, VD / 2 - 0.05]} s={[VW, 0.12, 0.1]} m={M.woodDark} />
      <Box p={[0, floor - 0.16, -VD / 2 + 0.05]} s={[VW, 0.12, 0.1]} m={M.woodDark} />
      {/* posts */}
      {posts.map(([x, z], i) => (
        <Box key={'p' + i} p={[x, floor + WH / 2 + 0.2, z]} s={[0.16, WH + 0.4, 0.16]} m={M.woodDark} />
      ))}
      {outer.map(([x, z], i) => (
        <Box key={'o' + i} p={[x, floor + 1.25, z]} s={[0.15, 2.5, 0.15]} m={M.woodDark} />
      ))}
      {/* tie beams (nageshi) and lintels */}
      {[WH + 0.02, WH + 0.38].map((h, k) => (
        <group key={k}>
          <Box p={[0, floor + h, D / 2]} s={[W + 0.3, 0.14, 0.18]} m={M.woodDark} />
          <Box p={[0, floor + h, -D / 2]} s={[W + 0.3, 0.14, 0.18]} m={M.woodDark} />
          <Box p={[W / 2, floor + h, 0]} s={[0.18, 0.14, D + 0.3]} m={M.woodDark} />
          <Box p={[-W / 2, floor + h, 0]} s={[0.18, 0.14, D + 0.3]} m={M.woodDark} />
        </group>
      ))}
      <Box p={[0, floor + 2.5, VD / 2 - 0.1]} s={[VW + 0.2, 0.16, 0.16]} m={M.woodDark} />
      <Box p={[0, floor + 2.5, -VD / 2 + 0.1]} s={[VW + 0.2, 0.16, 0.16]} m={M.woodDark} />
      <Box p={[VW / 2 - 0.1, floor + 2.5, 0]} s={[0.16, 0.16, VD]} m={M.woodDark} />
      <Box p={[-VW / 2 + 0.1, floor + 2.5, 0]} s={[0.16, 0.16, VD]} m={M.woodDark} />
      {/* plaster band above the lintel (ranma) and solid back wall */}
      <Box p={[0, floor + WH + 0.2, 0]} s={[W - 0.05, 0.3, D - 0.05]} m={M.plaster} />
      <Box p={[0, floor + WH / 2, -D / 2 + 0.03]} s={[W - 0.1, WH, 0.08]} m={M.woodAged} />
      {/* shoji */}
      {panels.map((pn, i) => (
        <mesh key={'s' + i} geometry={geo.box} position={pn.p} rotation-y={pn.r} scale={[pn.w, WH - 0.06, 0.05]} material={M.shoji} castShadow receiveShadow />
      ))}
      {/* entrance: dark interior + indigo noren */}
      <Box p={[entranceX, floor + WH / 2, D / 2 - 0.3]} s={[bay - 0.1, WH, 0.05]} m={M.interior} shadow={false} />
      {[-1, 0, 1].map((k) => (
        <mesh key={k} position={[entranceX + k * 0.42, floor + WH - 0.42, D / 2 + 0.01]} material={M.cloth}>
          <planeGeometry args={[0.39, 0.8]} />
        </mesh>
      ))}
      <mesh position={[entranceX, floor + WH - 0.38, D / 2 + 0.02]}>
        <circleGeometry args={[0.15, 20]} />
        <meshStandardMaterial color="#f3ead6" roughness={1} />
      </mesh>
      {/* front steps */}
      {[0, 1, 2].map((k) => (
        <Box key={'st' + k} p={[entranceX, base + 0.42 + k * 0.08 - 0.1, VD / 2 + 0.75 - k * 0.3]} s={[1.6 - k * 0.1, 0.2 + k * 0.16, 0.35]} m={k === 0 ? M.stone : M.woodWarm} />
      ))}
      {/* low railing on the engawa sides */}
      {[-1, 1].map((s) => (
        <group key={'rail' + s}>
          <Box p={[s * (VW / 2 - 0.1), floor + 0.45, 0]} s={[0.07, 0.07, VD - 0.3]} m={M.woodDark} />
          {[-1.6, -0.6, 0.4, 1.4].map((z) => (
            <Box key={z} p={[s * (VW / 2 - 0.1), floor + 0.22, z]} s={[0.07, 0.45, 0.07]} m={M.woodDark} />
          ))}
        </group>
      ))}
      {/* roofs */}
      <Roof o={roofO} y={floor + 2.56} tiles={M.roof} under={M.rafter} />
      <group position={[entranceX, 0, VD / 2 + 0.35]}>
        <Roof o={porchO} y={floor + 1.86} tiles={M.roof} under={M.rafter} />
        <Box p={[-1.0, floor + 0.92, 0.4]} s={[0.12, 1.85, 0.12]} m={M.woodDark} />
        <Box p={[1.0, floor + 0.92, 0.4]} s={[0.12, 1.85, 0.12]} m={M.woodDark} />
      </group>
      <Chochin p={[-VW / 2 + 0.4, floor + 2.25, VD / 2 + 0.05]} />
      <Chochin p={[VW / 2 - 0.4, floor + 2.25, VD / 2 + 0.05]} />
      <SwordRack p={[entranceX + 1.6, floor, VD / 2 - 0.45]} />
      {/* wooden name plaque over the entrance */}
      <Box p={[entranceX, floor + 2.35, VD / 2 + 0.78]} s={[0.9, 0.3, 0.05]} m={M.woodPale} />
      <Box p={[entranceX, floor + 2.35, VD / 2 + 0.76]} s={[1.0, 0.38, 0.03]} m={M.woodDark} />
    </group>
  )
}

/** Katana-kake: lacquered stand holding two swords. */
function SwordRack({ p }: { p: [number, number, number] }) {
  const M = mats()
  return (
    <group position={p}>
      <Box p={[0, 0.03, 0]} s={[0.9, 0.06, 0.3]} m={M.lacquerDark} />
      {[-0.38, 0.38].map((x) => (
        <Box key={x} p={[x, 0.32, 0]} s={[0.07, 0.6, 0.12]} m={M.lacquerDark} />
      ))}
      {[0.32, 0.52].map((y, i) => (
        <group key={y} position={[0, y, 0.04]} rotation-z={0.04 - i * 0.02}>
          <mesh geometry={geo.cyl} rotation-z={Math.PI / 2} scale={[0.045, 1.0, 0.03]} material={i ? M.lacquerDark : M.lacquer} castShadow />
          <mesh geometry={geo.cyl} rotation-z={Math.PI / 2} position-x={-0.55} scale={[0.04, 0.26, 0.04]} material={M.cloth} />
          <mesh geometry={geo.cyl} rotation-z={Math.PI / 2} position-x={-0.41} scale={[0.07, 0.02, 0.07]} material={M.metal} />
        </group>
      ))}
    </group>
  )
}

export const HUT = { x: -0.7, z: 14.3, rot: -0.35 }
export const HUT_DIM = { W: 2.4, D: 1.9, WH: 1.55, roofHW: 1.85, roofHD: 1.55, roofH: 1.55 }
export const hutBase = () => groundMax(lower, HUT.x, HUT.z, 1.4, 1.2)

export function Hut() {
  const M = mats()
  const base = useMemo(hutBase, [])
  const floor = base + 0.45
  const { W, D, WH } = HUT_DIM
  const roofO = useMemo(() => ({ hw: HUT_DIM.roofHW, hd: HUT_DIM.roofHD, h: HUT_DIM.roofH, curve: 1.15, lift: 0.08, tile: 0.6 }), [])
  return (
    <group position={[HUT.x, 0, HUT.z]} rotation-y={HUT.rot}>
      <mesh geometry={geo.box} position={[0, base - 0.2, 0]} scale={[W + 0.7, 0.8, D + 0.9]} material={M.stoneMoss} castShadow receiveShadow />
      <Box p={[0, floor - 0.04, 0.2]} s={[W + 0.6, 0.1, D + 0.8]} m={M.woodAged} />
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz], i) => (
        <Box key={i} p={[sx * W / 2, floor + WH / 2, sz * D / 2]} s={[0.13, WH + 0.2, 0.13]} m={M.woodDark} />
      ))}
      {/* plank walls */}
      <Box p={[0, floor + WH / 2, -D / 2]} s={[W, WH, 0.07]} m={M.woodAged} />
      <Box p={[W / 2, floor + WH / 2, 0]} s={[0.07, WH, D]} m={M.woodAged} />
      <Box p={[-W / 2, floor + WH / 2, 0]} s={[0.07, WH, D]} m={M.woodAged} />
      <Box p={[0.55, floor + WH / 2, D / 2]} s={[1.3, WH, 0.07]} m={M.woodAged} />
      {/* sliding door + glowing window */}
      <mesh geometry={geo.box} position={[-0.6, floor + WH / 2, D / 2 + 0.01]} scale={[0.85, WH - 0.05, 0.04]} material={M.shoji} />
      <mesh position={[W / 2 + 0.05, floor + WH * 0.6, 0]} rotation-y={Math.PI / 2}>
        <circleGeometry args={[0.32, 20]} />
        <primitive object={M.paper} attach="material" />
      </mesh>
      <Box p={[0, floor + WH + 0.06, 0]} s={[W + 0.2, 0.12, D + 0.2]} m={M.woodDark} />
      <Roof o={roofO} y={floor + WH + 0.1} tiles={M.thatch} under={M.rafter} />
      {/* firewood stack */}
      <group position={[-W / 2 - 0.45, floor - 0.1, -0.2]}>
        {Array.from({ length: 9 }, (_, i) => (
          <mesh key={i} geometry={geo.cyl6} rotation-x={Math.PI / 2} position={[((i % 3) - 1) * 0.16, 0.08 + Math.floor(i / 3) * 0.14, 0]} scale={[0.14, 0.8, 0.14]} material={M.woodWarm} castShadow />
        ))}
      </group>
      {/* water barrel */}
      <group position={[W / 2 + 0.4, floor - 0.08, D / 2 + 0.1]}>
        <mesh geometry={geo.cyl} scale={[0.42, 0.55, 0.42]} position-y={0.27} material={M.woodWarm} castShadow />
        {[0.08, 0.45].map((y) => (
          <mesh key={y} geometry={geo.cyl} scale={[0.44, 0.05, 0.44]} position-y={y} material={M.dark} />
        ))}
      </group>
      <Chochin p={[-0.6, floor + WH - 0.05, D / 2 + 0.55]} />
    </group>
  )
}
