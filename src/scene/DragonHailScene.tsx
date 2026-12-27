// What lives and hangs on Dragon Hail beside its buildings: the chains between the islands (instanced links), the dragon
// with its idle motion, the open fires, the haze round the island's foot, and the odd far-off stroke of lightning.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries, share } from '../lib/geometry'
import { rng } from '../lib/noise'
import { puffTexture } from '../lib/textures'
import { windTime } from '../lib/wind'
import { env } from '../env/environment'
import { distantBolt, weather } from '../env/weather'
import { explore, player } from '../explore/store'
import { DH, dragonHail } from './world'
import { mats } from './materials'
import { bakeFireLight, fireLit, fireU } from './fireLight'
import { DECK, dragonBuilds, FIRES, LINK, links, YARD } from './dragonHail'
import { lampsBuild } from './lamps'
import { dragonBody, dragonHead, du, EYE, HEAD, skin, skinDepth } from './dragon'

const TAU = Math.PI * 2
const CENTRE = new THREE.Vector3(dragonHail.cx, YARD, dragonHail.cz)

// ---------- chains ----------
/** an oval link lying in the x–z plane, long along z */
function linkGeometry(segs: number, rad: number) {
  const { L, W, r } = LINK, pos: number[] = [], idx: number[] = [], a = W / 2 - r, s = L / 2 - W / 2
  for (let i = 0; i <= segs; i++) {
    const t = (i / segs) * TAU, c = Math.cos(t), sn = Math.sin(t), cx = a * c, cz = a * sn + Math.sign(Math.round(sn * 1e6)) * s
    for (let j = 0; j <= rad; j++) {
      const p = (j / rad) * TAU, q = r * Math.cos(p)
      pos.push(cx + c * q, r * Math.sin(p), cz + sn * q)
    }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < rad; j++) { const p = i * (rad + 1) + j, q = p + rad + 1; idx.push(p, p + 1, q, q, p + 1, q + 1) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
/** a broad link of the walkable chain: a forged frame filled with riveted plates, its top at y = 0, pinned to the next */
function deckGeometry(fine: boolean) {
  const parts: THREE.BufferGeometry[] = [], P = DECK.pitch, box = (x: number, y: number, z: number, w: number, h: number, d: number) => parts.push(new THREE.BoxGeometry(w, h, d).toNonIndexed().translate(x, y, z))
  for (const s of [-1, 1]) box(s * 1.62, -0.13, 0, 0.3, 0.3, P + 0.1)
  for (const s of [-1, 1]) box(0, -0.14, s * (P / 2 - 0.2), 3.0, 0.26, 0.24)
  for (let i = -2; i <= 2; i++) box(i * 0.59, -0.06 - (i % 2 ? 0.015 : 0), 0, 0.54, 0.12, P + 0.02)
  // the pin through both links, its heads outside the frame
  const pin = (l: number, r: number, x = 0) => parts.push(new THREE.CylinderGeometry(r, r, l, fine ? 12 : 6).rotateZ(Math.PI / 2).translate(x, -0.2, P / 2).toNonIndexed())
  pin(4.3, 0.15)
  for (const s of [-1, 1]) { pin(0.16, 0.27, s * 1.86); box(s * 1.62, -0.11, P / 2, 0.36, 0.34, 0.62) }
  if (fine) {
    for (let i = -2; i <= 2; i++) for (const z of [-P / 2 + 0.2, P / 2 - 0.2]) for (const q of [-0.16, 0.16]) parts.push(new THREE.SphereGeometry(0.045, 6, 3, 0, TAU, 0, Math.PI / 2).scale(1, 0.55, 1).toNonIndexed().translate(i * 0.59 + q, 0, z))
    for (let k = 0; k < 7; k++) for (let i = -2; i <= 2; i++) box(i * 0.59, 0.004, -0.8 + k * 0.27, 0.34, 0.018, 0.05) // treads
  }
  const g = mergeGeometries(parts)!
  g.computeVertexNormals()
  return share(g)
}
function chainMesh(near: THREE.BufferGeometry, far: THREE.BufferGeometry, at: THREE.Matrix4[], swap: number) {
  const make = (g: THREE.BufferGeometry) => {
    const m = new THREE.InstancedMesh(g, mats().iron, at.length)
    at.forEach((M, i) => m.setMatrixAt(i, M))
    m.computeBoundingSphere()
    m.receiveShadow = true
    m.matrixAutoUpdate = false
    return m
  }
  return { near: make(near), far: make(far), swap }
}
function Chains() {
  const sets = useMemo(() => {
    dragonBuilds() // lists the links
    const big = linkGeometry(28, 10), mid = linkGeometry(16, 6), low = linkGeometry(12, 4), half = Math.ceil(links.deck.length / 2)
    const cut = <T,>(l: T[], n: number) => Array.from({ length: n }, (_, i) => l.slice(Math.floor((i * l.length) / n), Math.floor(((i + 1) * l.length) / n)))
    const deck = deckGeometry(true), deckFar = deckGeometry(false)
    // long chains are cut in stretches, so the part behind the camera costs nothing
    return [
      ...links.giant.map((l) => chainMesh(big, low, l, 45)),
      ...[links.deck.slice(0, half), links.deck.slice(half)].map((l) => chainMesh(deck, deckFar, l, 22)),
      ...cut(links.curb, 4).map((l) => chainMesh(mid, low, l, 20)),
      chainMesh(mid, low, links.small, 25),
    ]
  }, [])
  useFrame(({ camera }) => {
    for (const s of sets) {
      const b = s.near.boundingSphere!, near = camera.position.distanceTo(b.center) - b.radius < s.swap
      s.near.visible = near
      s.far.visible = !near
    }
  })
  return <group>{sets.flatMap((s, i) => [<primitive key={`n${i}`} object={s.near} />, <primitive key={`f${i}`} object={s.far} />])}</group>
}

// ---------- the dragon ----------
const FULL = 75, STILL = 230
function buildDragon() {
  const root = new THREE.Group()
  root.position.copy(CENTRE)
  root.rotation.y = DH.yaw
  const hide = fireLit(skin(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0 }))), depth = skinDepth()
  const mesh = (g: THREE.BufferGeometry, to: THREE.Object3D) => {
    const m = new THREE.Mesh(share(g), hide)
    m.customDepthMaterial = depth
    m.castShadow = m.receiveShadow = true
    m.geometry.computeBoundingSphere()
    m.geometry.boundingSphere!.radius += 1.5
    to.add(m)
    return m
  }
  const body = dragonBody(), near = mesh(body.near, root), far = mesh(body.far, root)
  const head = new THREE.Group(), parts = dragonHead()
  head.rotation.order = 'YXZ'
  head.scale.setScalar(HEAD.size)
  root.add(head)
  mesh(parts.head, head)
  const jaw = mesh(parts.jaw, head)
  jaw.position.set(0, -0.62, 0.95)
  // eyes: molten gold round a slit, lids of the dragon's own hide
  const iris = new THREE.ShaderMaterial({
    uniforms: { uT: du.uT },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `uniform float uT; varying vec3 vP;
      void main(){
        float r = length(vP.xy); float slit = smoothstep(0.035, 0.1, abs(vP.x) + max(0.0, abs(vP.y) - 0.42) * 0.8);
        vec3 c = mix(vec3(2.6, 0.5, 0.05), vec3(3.0, 1.9, 0.35), smoothstep(0.75, 0.1, r)) * (0.9 + 0.1 * sin(uT * 1.7));
        gl_FragColor = vec4(mix(vec3(0.02, 0.0, 0.0), c, slit), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const globe = new THREE.SphereGeometry(1, 18, 12), lidGeo = new THREE.SphereGeometry(1.1, 16, 7, 0, TAU, 0, Math.PI / 2)
  const lidMat = new THREE.MeshStandardMaterial({ color: '#141415', roughness: 0.6, side: THREE.DoubleSide }), lids: THREE.Object3D[] = []
  for (const s of [-1, 1]) {
    const eye = new THREE.Group()
    eye.position.set(s * EYE.x, EYE.y, EYE.z)
    eye.rotation.set(0.05, s * 0.86, -s * 0.38, 'YXZ') // slanted under the brow
    eye.scale.setScalar(0.29)
    eye.add(new THREE.Mesh(globe, iris))
    for (const u of [1, -1]) {
      const lid = new THREE.Mesh(lidGeo, lidMat)
      lid.userData.up = u
      eye.add(lid)
      lids.push(lid)
    }
    head.add(eye)
  }
  return { root, near, far, head, jaw, lids }
}
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
function Dragon() {
  const d = useMemo(buildDragon, [])
  const st = useRef({ t: 0, yaw: 0, pitch: 0, blinkAt: 3, blink: 0, first: true })
  useFrame(({ camera }, delta) => {
    const s = st.current, dist = camera.position.distanceTo(CENTRE), dt = Math.min(delta, 0.05)
    d.near.visible = dist < FULL
    d.far.visible = !d.near.visible
    if (dist > STILL && !s.first) return // too far to see it breathe
    s.first = false
    const t = (s.t += dt)
    du.uT.value = t
    const breath = Math.sin(t * 0.95 - 6.5)
    // the head drifts slowly; with someone on the island it turns to keep them in sight
    let yaw = 0.2 * Math.sin(t * 0.17) + 0.08 * Math.sin(t * 0.41 + 1), pitch = 0.07 * Math.sin(t * 0.23 + 2)
    if (explore.mode !== 'free') {
      const dx = player.pos.x - CENTRE.x, dz = player.pos.z - CENTRE.z, c = Math.cos(DH.yaw), sn = Math.sin(DH.yaw), lx = dx * c - dz * sn, lz = dx * sn + dz * c - HEAD.at.z
      if (Math.hypot(lx, lz) < 60 && lz > 2) { yaw = yaw * 0.35 + THREE.MathUtils.clamp(wrap(Math.atan2(lx, lz)), -0.55, 0.55); pitch += THREE.MathUtils.clamp(0.32 - Math.hypot(lx, lz) * 0.012, -0.15, 0.25) }
    }
    const k = 1 - Math.exp(-dt * 0.7)
    s.yaw += (yaw - s.yaw) * k
    s.pitch += (pitch - s.pitch) * k
    const h = du.uHead.value.set(Math.sin(t * 0.19) * 0.7 + s.yaw * 1.3, 0.22 * breath + 0.3 * Math.sin(t * 0.13 + 1), 0.45 * Math.sin(t * 0.16 + 2))
    d.head.position.copy(HEAD.at).add(h)
    d.head.rotation.set(HEAD.pitch + s.pitch + breath * 0.012, s.yaw, 0.05 * Math.sin(t * 0.21))
    d.jaw.rotation.x = 0.27 + 0.035 * breath
    // a slow blink every few seconds, now and then a double one
    if ((s.blinkAt -= dt) < 0) { s.blink = 0.42; s.blinkAt = Math.random() < 0.2 ? 0.6 : 3.5 + Math.random() * 6 }
    s.blink = Math.max(0, s.blink - dt)
    const shut = s.blink > 0 ? Math.sin((1 - s.blink / 0.42) * Math.PI) : 0
    for (const l of d.lids) l.rotation.x = l.userData.up > 0 ? -0.62 + shut * 1.05 + 0.35 : Math.PI + 0.75 - shut * 0.62
  })
  return <primitive object={d.root} />
}

// ---------- open fires and the sparks above them ----------
function Fires() {
  const { geo, mat } = useMemo(() => {
    const r = rng(9), pos: number[] = [], sd: number[] = []
    for (const [x, y, z, s] of FIRES) {
      const n = s > 0.9 ? 7 : 3, sparks = s > 0.9 ? 4 : 1
      for (let i = 0; i < n + sparks; i++) { pos.push(x, y, z); sd.push(r(), r(), s, i < n ? 0 : 1) }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setAttribute('seed', new THREE.Float32BufferAttribute(sd, 4))
    geo.computeBoundingSphere()
    geo.boundingSphere!.radius += 6
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: windTime, uMap: { value: puffTexture() }, uLamps: env.u.uLamps, uH: { value: 700 } },
      vertexShader: /* glsl */ `
        uniform float uTime, uH; attribute vec4 seed; varying float vA; varying float vK;
        void main(){
          float life = fract(uTime * (seed.w > 0.5 ? 0.22 : 0.85) * (0.8 + seed.x * 0.5) + seed.y), s = seed.z, a = seed.x * 40.0;
          vec3 p = position;
          if (seed.w > 0.5) { p += vec3(sin(a + life * 5.0) * 0.5 * life, life * 4.2, cos(a * 1.3 + life * 4.0) * 0.5 * life) * s; vA = (1.0 - life) * step(0.15, fract(life * 9.0 + seed.x)); }
          else { p += vec3(sin(a + uTime * 3.0) * 0.12, life * 1.05, cos(a * 1.7 + uTime * 2.6) * 0.12) * s; vA = sin(3.14159 * min(1.0, life * 1.15 + 0.1)); }
          vK = life;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float d = seed.w > 0.5 ? 0.09 : (1.0 - life * 0.62) * 0.95 * s;
          gl_PointSize = d * uH * projectionMatrix[1][1] / max(0.1, -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap; uniform float uLamps; varying float vA; varying float vK;
        void main(){
          float m = texture2D(uMap, gl_PointCoord).a;
          vec3 c = mix(vec3(1.7, 0.95, 0.34), vec3(1.2, 0.24, 0.05), vK);
          gl_FragColor = vec4(c * (0.55 + 0.35 * uLamps), m * vA * 0.75);
        }`,
    })
    return { geo, mat }
  }, [])
  const ref = useRef<THREE.Points>(null!)
  useMemo(() => bakeFireLight(lampsBuild().dragon), [])
  useFrame(({ camera, size, gl }) => {
    const t = windTime.value
    fireU.uFireOn.value = Math.max(0.28, env.u.uLamps.value) * (0.92 + 0.05 * Math.sin(t * 7.3) + 0.04 * Math.sin(t * 11.9 + 1))
    ref.current.visible = camera.position.distanceTo(geo.boundingSphere!.center) < 260
    mat.uniforms.uH.value = (size.height * gl.getPixelRatio()) / 2
  })
  return <points ref={ref} geometry={geo} material={mat} renderOrder={4} />
}

// ---------- haze round the island's foot ----------
function Haze() {
  const { mesh, mat } = useMemo(() => {
    const r = rng(41), N = 24, mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: windTime, uMap: { value: puffTexture() }, uTint: env.u.uCloudShade, uLit: env.u.uCloudLit, uGone: { value: 1 } },
      vertexShader: /* glsl */ `
        uniform float uTime; attribute vec2 seed; varying vec2 vUv; varying float vA;
        void main(){
          vUv = uv;
          vec3 c = instanceMatrix[3].xyz; float s = instanceMatrix[0].x;
          c.x += sin(uTime * 0.05 + seed.x * 6.28) * 5.0; c.z += cos(uTime * 0.043 + seed.y * 6.28) * 5.0;
          vec4 mv = viewMatrix * vec4(c, 1.0);
          vA = smoothstep(9.0, 34.0, -mv.z) * (0.75 + 0.25 * sin(uTime * 0.11 + seed.x * 20.0));
          mv.xy += position.xy * vec2(s, s * 0.42);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap; uniform vec3 uTint, uLit; uniform float uGone; varying vec2 vUv; varying float vA;
        void main(){
          gl_FragColor = vec4(mix(uTint, uLit, 0.35 + vUv.y * 0.4), texture2D(uMap, vUv).a * vA * 0.42 * uGone);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
    const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, N), m = new THREE.Matrix4(), seed = new Float32Array(N * 2)
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU + r() * 0.2, R = dragonHail.radius(a) + 4 + r() * 12, s = 24 + r() * 20
      m.makeScale(s, s, s).setPosition(dragonHail.cx + Math.cos(a) * R, dragonHail.topY - 9 - r() * 9, dragonHail.cz + Math.sin(a) * R)
      mesh.setMatrixAt(i, m)
      seed.set([r(), r()], i * 2)
    }
    mesh.geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 2))
    mesh.computeBoundingSphere()
    mesh.renderOrder = 3
    return { mesh, mat }
  }, [])
  useFrame(({ camera }) => {
    const d = camera.position.distanceTo(CENTRE)
    mat.uniforms.uGone.value = THREE.MathUtils.smoothstep(260 - d, 0, 60)
    mesh.visible = d < 260
  })
  return <primitive object={mesh} />
}

/** under a covered or a dark sky, someone near the island sees lightning far out over the clouds now and then */
function FarLightning() {
  const next = useRef(9)
  useFrame(({ camera }, dt) => {
    if (weather.cur.storm > 0.3 || camera.position.distanceTo(CENTRE) > 150) return
    if (weather.cur.cloud < 0.3 && env.u.uLamps.value < 0.5) return
    if ((next.current -= dt) > 0) return
    next.current = 14 + Math.random() * 22
    const e = camera.matrixWorld.elements
    distantBolt(Math.atan2(-e[10], -e[8]) + (Math.random() - 0.5) * 1.3)
  })
  return null
}

export function DragonHail() {
  const ref = useRef<THREE.Group>(null!)
  useEffect(() => { if (import.meta.env.DEV) Object.assign(window, { dragon: ref.current }) }, [])
  return (
    <group ref={ref}>
      <Chains />
      <Dragon />
      <Fires />
      <Haze />
      <FarLightning />
    </group>
  )
}
