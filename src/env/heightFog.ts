// Height fog for every fog-enabled material: three's fog chunks are extended once, and the extra
// uniforms are injected by reference so a single update reaches all programs.
import * as THREE from 'three'

/** lamplight baked over the whole world (scene/lampLight.ts): two sheets of weight + where it comes from, corner and scale, strength */
export const lampUniforms = {
  uLampMap: { value: new THREE.DataTexture(new Uint8Array(4), 1, 1) },
  uLampBox: { value: new THREE.Vector4(0, 0, 0, 0) },
  uLampOn: { value: 0 },
}

export const fogUniforms = {
  ...lampUniforms,
  /** x = density, y = fog floor (world y, fully dense), z = fog ceiling, w = distance build-up */
  uHeightFog: { value: new THREE.Vector4(0.15, -26, -2, 0.03) },
  uHeightFogColor: { value: new THREE.Color('#e9e3d8') },
  /** weather on every lit surface: settled snow and rain-darkened wetness, 0..1 */
  uSnow: { value: 0 },
  uWet: { value: 0 },
}

THREE.ShaderChunk.fog_pars_vertex = /* glsl */ `
#ifdef USE_FOG
  varying float vFogDepth;
  varying float vFogY;
#endif`

THREE.ShaderChunk.fog_vertex = /* glsl */ `
#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  vFogY = (cameraPosition + transpose(mat3(viewMatrix)) * mvPosition.xyz).y;
#endif`

THREE.ShaderChunk.fog_pars_fragment = /* glsl */ `
#ifdef USE_FOG
  uniform vec3 fogColor;
  uniform float fogNear;
  uniform float fogFar;
  uniform vec4 uHeightFog;
  uniform vec3 uHeightFogColor;
  varying float vFogDepth;
  varying float vFogY;
#endif`

THREE.ShaderChunk.fog_fragment = /* glsl */ `
#ifdef USE_FOG
  float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
  float hfog = uHeightFog.x * (1.0 - smoothstep(uHeightFog.y, uHeightFog.z, vFogY)) * (1.0 - exp(-vFogDepth * uHeightFog.w));
  gl_FragColor.rgb = mix( gl_FragColor.rgb, uHeightFogColor, clamp(hfog, 0.0, 1.0) );
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`

// Settled snow and wet surfaces for every lit material (Lambert / Phong / Standard), after its maps and normal are
// known and before lighting: upward faces whiten under snow, everything darkens a little when wet.
THREE.ShaderChunk.emissivemap_pars_fragment += /* glsl */ `
uniform float uSnow;
uniform float uWet;
uniform sampler2D uLampMap;
uniform vec4 uLampBox;
uniform float uLampOn;
/** light from one sheet of the lamp map on a surface at p facing n */
float lampLight(vec4 m, float y, vec3 n){
  if (m.r < 0.004) return 0.0;
  vec3 to = m.gba / m.r; to.y -= y;
  float dy = to.y;
  to.y += 0.3;
  return min(m.r, 1.15) * smoothstep(-0.4, 0.9, dot(n, normalize(to))) / (1.0 + dy * dy * 0.17);
}
float wxNoise(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  float n = dot(i, vec3(1.0, 57.0, 113.0));
  vec4 a = fract(sin(vec4(n, n+1.0, n+57.0, n+58.0)) * 43758.5453);
  vec4 b = fract(sin(vec4(n+113.0, n+114.0, n+170.0, n+171.0)) * 43758.5453);
  vec4 m = mix(a, b, f.z);
  return mix(mix(m.x, m.y, f.x), mix(m.z, m.w, f.x), f.y);
}`

THREE.ShaderChunk.emissivemap_fragment += /* glsl */ `
if (uSnow + uWet > 0.002) {
  float wxUp = dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  vec3 wxP = cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz;
  float wxN = wxNoise(wxP * 1.3) * 0.65 + wxNoise(wxP * 0.31) * 0.35;
  float wxCover = smoothstep(0.3, 0.62, wxUp + (wxN - 0.5) * 0.7 - (1.0 - uSnow) * 0.95) * smoothstep(0.0, 0.2, uSnow);
  diffuseColor.rgb *= 1.0 - uWet * (0.16 + 0.12 * max(wxUp, 0.0)) * (1.0 - wxCover);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.925, 0.97), wxCover);
  #ifdef STANDARD
    roughnessFactor *= 1.0 - uWet * 0.5 * max(wxUp, 0.0);
  #endif
}
if (uLampOn > 0.01) {
  vec3 lpP = cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz;
  vec2 lpUv = (lpP.xz - uLampBox.xy) * uLampBox.zw * vec2(1.0, 0.5);
  if (lpUv.x > 0.0 && lpUv.y > 0.001 && lpUv.x < 1.0 && lpUv.y < 0.499) {
    vec3 lpN = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
    float lp = lampLight(texture2D(uLampMap, lpUv), lpP.y, lpN) + lampLight(texture2D(uLampMap, lpUv + vec2(0.0, 0.5)), lpP.y, lpN);
    // what glows by itself is bright enough
    float own = max(totalEmissiveRadiance.r, totalEmissiveRadiance.g);
    totalEmissiveRadiance += diffuseColor.rgb * vec3(1.55, 0.86, 0.36) * (min(lp, 1.1) * uLampOn * max(0.0, 1.0 - own * 2.5));
  }
}`

/** Adds the shared fog uniforms to a shader being compiled (used by the global hook and by patches). */
export const injectFog = (shader: { uniforms: Record<string, THREE.IUniform> }) => Object.assign(shader.uniforms, fogUniforms)

// Default hook for every material that does not define its own onBeforeCompile.
THREE.Material.prototype.onBeforeCompile = function (shader) {
  injectFog(shader)
}
