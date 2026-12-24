// The great cherry tree and its drifting petals.
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { rng } from '../lib/noise'
import { windGust } from '../lib/wind'
import { Tree } from './Vegetation'
import type { TreeOpts } from './trees'
import { heightAt, upper } from './world'
import { SAKURA_XZ } from './placements'

export const SAKURA_POS: [number, number, number] = [SAKURA_XZ[0], heightAt(upper, ...SAKURA_XZ), SAKURA_XZ[1]]

export const SAKURA: TreeOpts = {
  species: 'sakura', seed: 12, height: 6.4, lean: [-0.6, 0.6], spread: 4.3, trunkR: 0.38, limbs: 7, fork: 0.24, leaf: 0.66, dense: 3, roots: 3.2,
  colors: ['#c67a96', '#f8d2de', '#fff4f7'], bark: '#4d3a37',
}

export function Sakura() {
  return (
    <group>
      <Tree position={SAKURA_POS} opts={SAKURA} rotation={0.6} />
      <Petals count={320} />
      <PetalBurst count={240} />
    </group>
  )
}

const petalGeo = () => {
  const g = new THREE.CircleGeometry(0.06, 5)
  g.scale(1, 0.7, 1)
  // slight cup so petals catch light as they tumble
  const p = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) p.setZ(i, (p.getX(i) ** 2 + p.getY(i) ** 2) * 4)
  g.computeVertexNormals()
  return g
}
const petalMat = new THREE.MeshLambertMaterial({ color: '#ffc2d4', emissive: '#5a2a35', side: THREE.DoubleSide })

/** A strong gust shakes a cloud of petals loose from the crown; they stream downwind and away. */
function PetalBurst({ count }: { count: number }) {
  const ref = useRef<THREE.InstancedMesh>(null!)
  const st = useMemo(() => {
    const r = rng(7)
    const seeds = Array.from({ length: count }, () => ({
      a: r() * Math.PI * 2, d: Math.sqrt(r()) * 2.6, y: 3.0 + r() * 2.4, delay: r() * 1.2,
      v: 1.0 + r() * 1.6, lift: 0.4 + r() * 1.2, spin: r() * 6, sway: 0.3 + r() * 0.6,
    }))
    return { seeds, born: -99, last: -99, prev: 0, geo: petalGeo(), m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), p: new THREE.Vector3(), s: new THREE.Vector3() }
  }, [count])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime, g = windGust.value
    // fire on the rising edge of a strong gust, at most every 12 s
    if (g > 0.85 && st.prev <= 0.85 && t - st.last > 12) st.born = st.last = t
    st.prev = g
    const age0 = t - st.born
    if (age0 > 10) {
      if (ref.current.visible) ref.current.visible = false
      return
    }
    ref.current.visible = true
    st.seeds.forEach((sd, i) => {
      const age = Math.max(0, age0 - sd.delay), k = Math.min(1, age / 7)
      const run = sd.v * age * (0.6 + 0.4 * g)
      st.p.set(
        SAKURA_POS[0] + Math.cos(sd.a) * sd.d + run * 0.82 + Math.sin(t * 1.6 + sd.spin) * sd.sway,
        SAKURA_POS[1] + sd.y + sd.lift * Math.sin(Math.min(age, 3) * 1.05) - age * age * 0.06,
        SAKURA_POS[2] + Math.sin(sd.a) * sd.d + run * 0.57 + Math.cos(t * 1.2 + sd.spin) * sd.sway * 0.6,
      )
      st.e.set(t * 2.6 + sd.spin, t * 1.8 + sd.spin, t)
      st.q.setFromEuler(st.e)
      st.s.setScalar(age > 0 ? 1.3 * Math.min(1, age * 4, (1 - k) * 5) : 0)
      st.m.compose(st.p, st.q, st.s)
      ref.current.setMatrixAt(i, st.m)
    })
    ref.current.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={ref} args={[st.geo, petalMat, count]} frustumCulled={false} visible={false} />
}

function Petals({ count }: { count: number }) {
  const ref = useRef<THREE.InstancedMesh>(null!)
  const { seeds, geo } = useMemo(() => {
    const r = rng(99)
    const seeds = Array.from({ length: count }, () => {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 3.4
      const ox = SAKURA_POS[0] + Math.cos(a) * d - 0.3, oz = SAKURA_POS[2] + Math.sin(a) * d + 0.3
      const oy = SAKURA_POS[1] + 3.2 + r() * 2.2
      const far = r() < 0.3 // some ride the breeze past the edge into the sky
      const ground = heightAt(upper, ox + 2, oz + 1.2)
      return { ox, oy, oz, fall: far ? 24 : oy - ground, far, speed: 0.04 + r() * 0.04, ph: r(), spin: r() * 6, sway: 0.3 + r() * 0.5 }
    })
    return { seeds, geo: petalGeo() }
  }, [count])
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), p: new THREE.Vector3(), s: new THREE.Vector3() }), [])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    seeds.forEach((sd, i) => {
      const life = (t * sd.speed + sd.ph) % 1
      const drop = life * sd.fall
      const drift = sd.far ? life * 14 : life * 2.4
      tmp.p.set(
        sd.ox + drift + Math.sin(t * 1.3 + sd.spin) * sd.sway,
        sd.oy - drop,
        sd.oz + drift * 0.5 + Math.cos(t * 1.1 + sd.spin) * sd.sway * 0.6,
      )
      tmp.e.set(t * 2 + sd.spin, t * 1.4 + sd.spin, t * 0.7)
      tmp.q.setFromEuler(tmp.e)
      const fade = Math.min(1, life * 10, (1 - life) * 10)
      tmp.s.setScalar(fade)
      tmp.m.compose(tmp.p, tmp.q, tmp.s)
      ref.current.setMatrixAt(i, tmp.m)
    })
    ref.current.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={ref} args={[geo, petalMat, count]} frustumCulled={false} />
  )
}
