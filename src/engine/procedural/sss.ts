import * as THREE from 'three';

/**
 * Shared lighting uniforms updated dynamically by StageManager when Mood changes,
 * so every petal & leaf's subsurface backlighting stays synced with the room sunlight!
 */
export const sharedSssUniforms = {
  uSunDir: { value: new THREE.Vector3(4.6, 5.8, 3.6).normalize() },
  uSunColor: { value: new THREE.Color('#fff4e0') },
};

export interface BotanicalSssOptions {
  /** Subsurface scatter tint (warm peach/rose/cream for petals, luminous yellow-green for leaves) */
  tint: string | THREE.Color;
  /** Backlit translucency intensity (e.g. 0.48 for thin petals, 0.28 for leaves) */
  strength: number;
  /** Forward scatter exponent sharpness (lower = softer broader glow) */
  power?: number;
}

/**
 * Injects a fast, physically inspired botanical Subsurface Scattering (SSS) backlit translucency
 * term into MeshPhysicalMaterial via onBeforeCompile. Zero extra render passes, 60fps-friendly.
 */
export function applyBotanicalSSS(
  material: THREE.MeshPhysicalMaterial,
  options: BotanicalSssOptions
): THREE.MeshPhysicalMaterial {
  const tintColor =
    options.tint instanceof THREE.Color ? options.tint.clone() : new THREE.Color(options.tint);
  const strength = options.strength;
  const power = options.power ?? 2.3;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSssSunDir = sharedSssUniforms.uSunDir;
    shader.uniforms.uSssSunColor = sharedSssUniforms.uSunColor;
    shader.uniforms.uSssTint = { value: tintColor };
    shader.uniforms.uSssStrength = { value: strength };
    shader.uniforms.uSssPower = { value: power };

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>
      uniform vec3 uSssSunDir;
      uniform vec3 uSssSunColor;
      uniform vec3 uSssTint;
      uniform float uSssStrength;
      uniform float uSssPower;`
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
      {
        vec3 sssLightView = normalize((viewMatrix * vec4(uSssSunDir, 0.0)).xyz);
        vec3 sssViewDir = normalize(vViewPosition);
        // Backlit thin-tissue transmission + soft wrap light through petal/leaf lamina
        vec3 sssHalf = normalize(sssLightView + normal * 0.42);
        float sssBack = pow(clamp(dot(sssViewDir, -sssHalf), 0.0, 1.0), uSssPower);
        float sssWrap = clamp((dot(normal, sssLightView) + 0.55) / 1.55, 0.0, 1.0);
        float sssTrans = (sssBack * 0.82 + sssWrap * 0.26) * uSssStrength;
        reflectedLight.directDiffuse += diffuseColor.rgb * uSssTint * uSssSunColor * sssTrans;
      }`
    );
  };

  material.customProgramCacheKey = () =>
    `botanical-sss-v1-${Math.round(strength * 100)}-${Math.round(power * 10)}`;

  return material;
}
