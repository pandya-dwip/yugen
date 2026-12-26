// Triplanar rock detail + subtle vertex displacement, patched into a Lambert (or standard) material.
// Works with flat shading: the world normal is rebuilt from the (face) normal in the fragment shader.
import * as THREE from 'three'
import { injectFog } from '../env/heightFog'
import { rockDetail } from './textures'

interface RockOpts {
  /** 'radial': displace away from a vertical axis at `center` (island bodies); 'object': away from the object origin (rocks) */
  mode: 'radial' | 'object'
  center?: [number, number]
  disp?: number
  scale?: number // texture repeats per world unit
  moss?: number
  normal?: number
}

const NOISE3 = /* glsl */ `
float rh(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float rn(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(rh(i), rh(i+vec3(1,0,0)), f.x), mix(rh(i+vec3(0,1,0)), rh(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(rh(i+vec3(0,0,1)), rh(i+vec3(1,0,1)), f.x), mix(rh(i+vec3(0,1,1)), rh(i+vec3(1,1,1)), f.x), f.y), f.z);
}`

/** Old iron: dark metal pitted and streaked with rust, by world position, so no two links or plates look alike. */
export function patchIron(mat: THREE.MeshStandardMaterial) {
  mat.onBeforeCompile = (s) => {
    injectFog(s)
    s.uniforms.uRockH = { value: rockDetail().height }
    s.vertexShader = 'varying vec3 vIronW;\n' + s.vertexShader.replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
      #ifdef USE_INSTANCING
        vIronW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
      #else
        vIronW = (modelMatrix * vec4(transformed, 1.0)).xyz;
      #endif`)
    s.fragmentShader = 'uniform sampler2D uRockH;\nvarying vec3 vIronW;\n' + s.fragmentShader.replace('#include <roughnessmap_fragment>', `
      vec3 iw = vIronW;
      float ia = texture2D(uRockH, iw.xz * 0.21 + iw.y * 0.13).r, ib = texture2D(uRockH, vec2(iw.x + iw.z, iw.y * 0.35) * 0.9).r;
      float rust = smoothstep(0.49, 0.68, ia * 0.6 + ib * 0.4);
      diffuseColor.rgb = mix(diffuseColor.rgb * (0.7 + ib * 0.6), vec3(0.135, 0.064, 0.038) * (0.5 + ib * 0.9), rust * 0.8);
      #include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor, 0.95, rust);`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - rust * 0.85;')
  }
  mat.customProgramCacheKey = () => 'iron'
  return mat
}

export function patchRock<T extends THREE.MeshLambertMaterial | THREE.MeshStandardMaterial>(mat: T, o: RockOpts): T {
  const { height, normal } = rockDetail()
  const disp = o.disp ?? 0.12
  mat.userData.moss = o.moss ?? 0.6
  mat.onBeforeCompile = (s) => {
    injectFog(s)
    s.uniforms.uRockH = { value: height }
    s.uniforms.uRockN = { value: normal }
    s.uniforms.uCenter = { value: new THREE.Vector2(...(o.center ?? [0, 0])) }
    s.vertexShader =
      'uniform vec2 uCenter;\nvarying vec3 vRockWP;\n' + NOISE3 + '\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          #ifdef USE_INSTANCING
            vec3 wq = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
          #else
            vec3 wq = (modelMatrix * vec4(position, 1.0)).xyz;
          #endif
          float dn = (rn(wq * 1.1) * 0.65 + rn(wq * 2.7) * 0.35 - 0.5) * ${disp.toFixed(3)};
          ${o.mode === 'radial'
            ? 'vec2 rd = wq.xz - uCenter; float rl = length(rd); if (rl > 0.01) transformed.xz += rd / rl * dn;'
            : 'float pl = length(position); if (pl > 0.01) transformed += position / pl * dn;'}
        }`,
      ).replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        #ifdef USE_INSTANCING
          vRockWP = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        #else
          vRockWP = (modelMatrix * vec4(transformed, 1.0)).xyz;
        #endif`,
      )
    s.fragmentShader =
      'uniform sampler2D uRockH;\nuniform sampler2D uRockN;\nvarying vec3 vRockWP;\n' +
      s.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        {
          vec3 wn = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
          vec3 bw = pow(abs(wn), vec3(4.0)); bw /= (bw.x + bw.y + bw.z);
          vec3 p = vRockWP * ${(o.scale ?? 0.35).toFixed(3)};
          // two scales to break tiling
          float hx = texture2D(uRockH, p.zy).r * 0.65 + texture2D(uRockH, p.zy * 3.1 + 0.3).r * 0.35;
          float hy = texture2D(uRockH, p.xz).r * 0.65 + texture2D(uRockH, p.xz * 3.1 + 0.3).r * 0.35;
          float hz = texture2D(uRockH, p.xy).r * 0.65 + texture2D(uRockH, p.xy * 3.1 + 0.3).r * 0.35;
          float h = hx * bw.x + hy * bw.y + hz * bw.z;
          // whiteout-blended triplanar normal
          float ns = ${(o.normal ?? 0.9).toFixed(3)};
          vec3 tx = texture2D(uRockN, p.zy).xyz * 2.0 - 1.0; tx.xy *= ns;
          vec3 ty = texture2D(uRockN, p.xz).xyz * 2.0 - 1.0; ty.xy *= ns;
          vec3 tz = texture2D(uRockN, p.xy).xyz * 2.0 - 1.0; tz.xy *= ns;
          tx = vec3(tx.xy + wn.zy, abs(tx.z) * wn.x);
          ty = vec3(ty.xy + wn.xz, abs(ty.z) * wn.y);
          tz = vec3(tz.xy + wn.xy, abs(tz.z) * wn.z);
          vec3 dn = normalize(tx.zyx * bw.x + ty.xzy * bw.y + tz.xyz * bw.z);
          normal = normalize((viewMatrix * vec4(dn, 0.0)).xyz);
          // albedo: cavity darkening, mineral tint, moss collecting on up-facing ledges
          float cavity = smoothstep(0.15, 0.6, h);
          diffuseColor.rgb *= 0.62 + cavity * 0.5;
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.08, 0.98, 0.9), smoothstep(0.55, 0.8, hx));
          float moss = smoothstep(0.45, 0.8, dn.y + (h - 0.5) * 0.8) * ${(o.moss ?? 0.6).toFixed(3)};
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.105, 0.150, 0.045) * (0.75 + h * 0.5), moss);
        }`,
      )
  }
  mat.customProgramCacheKey = () => `rock-${o.mode}-${disp}-${o.scale}-${o.moss}-${o.normal}`
  return mat
}
