// Materials of the grown-up styles: painted pictures with shine and a two-coloured rim ("legends") or flat inked tones ("comic").
import * as THREE from 'three';
import { shared } from './look.js';

export const mood = { // set by the place, shared by all materials
  uKey: { value: new THREE.Color(1, 0.8, 0.55) }, uCool: { value: new THREE.Color(0.35, 0.5, 1) }, uInk: { value: new THREE.Color(0x120a1e) }, uShade: { value: new THREE.Color(0.4, 0.36, 0.74) },
};

const LEGENDS = `
  float shineAt = max(0.0, paintAlpha * 2.0 - 1.0);
  vec3 toEye = normalize(vViewPosition), sun = directionalLights[0].direction;
  float gloss = pow(max(dot(normal, normalize(sun + toEye)), 0.0), mix(12.0, 60.0, shineAt)) * shineAt * shineAt * uShine;
  float litNow = reflectedLight.directDiffuse.g / max(diffuseColor.g * directionalLights[0].color.g * 0.3183, 1e-4);
  outgoingLight += gloss * directionalLights[0].color * (0.3 + diffuseColor.rgb) * (0.25 + litNow);
  float fres = pow(1.0 - clamp(dot(toEye, normal), 0.0, 1.0), 3.0);
  outgoingLight += fres * uRim * (uCool * clamp(0.55 - normal.x, 0.0, 1.2) * 0.9 + uKey * clamp(normal.x + 0.35, 0.0, 1.0) * 1.2) * (0.3 + diffuseColor.rgb);
  outgoingLight += diffuseColor.rgb * uLift;`;
const COMIC = `
  float lit = reflectedLight.directDiffuse.g / max(diffuseColor.g * directionalLights[0].color.g * 0.3183, 1e-4);
  vec2 dotAt = mat2(0.707, -0.707, 0.707, 0.707) * gl_FragCoord.xy / uDot;
  float dots = length(fract(dotAt) - 0.5);
  float band = smoothstep(0.42, 0.46, lit), low = 1.0 - smoothstep(0.0, 0.42, lit);
  float printed = 1.0 - smoothstep(0.16 + low * 0.26, 0.22 + low * 0.26, dots);
  vec3 flatTone = diffuseColor.rgb * (1.0 + uLift);
  outgoingLight = mix(flatTone * mix(vec3(1.0), uShade, 0.5 + 0.4 * printed), flatTone, band);
  float edgeLight = step(0.62, 1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0)) * step(0.25, normal.y + normal.x * 0.4);
  outgoingLight += edgeLight * band * uRim * (0.12 + flatTone * 0.6);`;

export function painted({ map = null, look = 'legends', hero = false, lift = 0, rim = hero ? 1 : 0.25, shine = 1, cut = 0, sway = 0, snow = 0, soft = false, tint = null, ...rest } = {}) {
  if (look === 'edge') return ink();
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, map, alphaTest: cut, ...rest });
  if (tint) m.color.copy(tint);
  const comic = look === 'comic';
  const u = { ...mood, uTime: shared.time, uRim: { value: rim }, uLift: { value: lift }, uShine: { value: shine * 2.2 }, uDot: shared.dot, uSnow: { value: snow }, uFlash: { value: 0 }, uFlashColor: { value: new THREE.Color(1, 1, 1) } };
  m.userData.uniforms = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    if (sway) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec2 rootAt = instanceMatrix[3].xz;
      #else
        vec2 rootAt = vec2(0.0);
      #endif
      transformed.x += sin(uTime * 1.3 + rootAt.x + rootAt.y * 0.7 + position.y) * ${sway.toFixed(3)} * max(position.y, 0.0);`);
    if (soft) { // leaves are lit like a ball, whichever side is seen
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vUpN;').replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\n  vUpN = inverseTransformDirection(transformedNormal, viewMatrix);');
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
        .replace('#include <color_fragment>', '#include <color_fragment>\n  float snowAt = smoothstep(0.35, 0.8, normalize(vUpN).y) * uSnow * step(diffuseColor.r, diffuseColor.b * 6.0); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.66, 0.74, 0.86), snowAt);')
        .replace('#include <common>', '#include <common>\nvarying vec3 vUpN; uniform float uSnow;');
    }
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uKey, uCool, uInk, uShade, uFlashColor; uniform float uRim, uLift, uShine, uFlash, uDot; float paintAlpha;')
      .replace('#include <map_fragment>', `
        #ifdef USE_MAP
          vec4 paint = texture2D(map, vMapUv${comic && !cut ? ', 1.6' : ''});
          ${cut ? `if (paint.a < ${cut.toFixed(2)}) discard; paintAlpha = paint.a;` : 'paintAlpha = paint.a;'}
          ${comic ? 'float tone = max(paint.r, max(paint.g, paint.b)); paint.rgb = pow(max(mix(vec3(dot(paint.rgb, vec3(0.33))), paint.rgb, 1.35), 0.0), vec3(0.8)) * 1.15; paint.rgb *= (floor(sqrt(tone) * 5.0 + 0.5) / 5.0) * (floor(sqrt(tone) * 5.0 + 0.5) / 5.0) / max(tone, 0.001);' : ''}
          diffuseColor.rgb *= max(paint.rgb, 0.0);
        #else
          paintAlpha = 0.6;
        #endif`)
      .replace('#include <opaque_fragment>', `${comic ? COMIC : LEGENDS}
        outgoingLight = mix(outgoingLight, uFlashColor, uFlash);
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => ['paint', look, cut, sway, soft].join();
  return m;
}

// Ink line: the back faces, pushed out along the normals by a width that stays even on the screen.
export function ink(width = 0.018) {
  const m = new THREE.MeshBasicMaterial({ side: THREE.BackSide, color: 0xffffff });
  m.onBeforeCompile = (s) => {
    s.uniforms.uInk = mood.uInk;
    s.uniforms.uWidth = { value: width };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWidth;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed += normalize(normal) * uWidth;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uInk;').replace('#include <opaque_fragment>', 'outgoingLight = uInk;\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'ink' + width;
  return m;
}
