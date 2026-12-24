// Height fog for every fog-enabled material: three's fog chunks are extended once, and the extra
// uniforms are injected by reference so a single update reaches all programs.
import * as THREE from 'three'

export const fogUniforms = {
  /** x = density, y = fog floor (world y, fully dense), z = fog ceiling, w = distance build-up */
  uHeightFog: { value: new THREE.Vector4(0.15, -26, -2, 0.03) },
  uHeightFogColor: { value: new THREE.Color('#e9e3d8') },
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

/** Adds the shared fog uniforms to a shader being compiled (used by the global hook and by patches). */
export const injectFog = (shader: { uniforms: Record<string, THREE.IUniform> }) => Object.assign(shader.uniforms, fogUniforms)

// Default hook for every material that does not define its own onBeforeCompile.
THREE.Material.prototype.onBeforeCompile = function (shader) {
  injectFog(shader)
}
