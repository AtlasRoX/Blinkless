import * as THREE from 'three';

/**
 * Art-direction layer: material weathering, the film finish, and particle
 * sprites. Rendering only. Nothing here changes geometry, light ranges or any
 * value the observation rules read.
 */

export type Weathering = {
  /** Strength of large-scale grime that breaks up texture tiling (0..1). */
  grime: number;
  /** Height in metres that rising damp reaches from the floor (0 disables it). */
  dampHeight?: number;
  /** Green-grey moss tint in damp, dirty areas (0..1). */
  moss?: number;
  /** Wet, reflective patches on horizontal ground (0..1). */
  puddles?: number;
};

const NOISE = /* glsl */ `
varying vec3 vWeatherPos;
float wHash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float wNoise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
  return mix(mix(mix(wHash(i),wHash(i+vec3(1,0,0)),f.x),mix(wHash(i+vec3(0,1,0)),wHash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(wHash(i+vec3(0,0,1)),wHash(i+vec3(1,0,1)),f.x),mix(wHash(i+vec3(0,1,1)),wHash(i+vec3(1,1,1)),f.x),f.y),f.z);}
float wFbm(vec3 p){return wNoise(p*.45)*.55+wNoise(p*1.7)*.3+wNoise(p*6.3)*.15;}
`;

/**
 * Patches a standard material with world-space grime, damp, moss and puddles.
 * The amounts are uniforms, so weathered materials with the same maps share
 * one compiled shader instead of compiling one per weathering recipe.
 */
export function weather(material: THREE.MeshStandardMaterial, w: Weathering): THREE.MeshStandardMaterial {
  const uniforms = {
    wGrime: { value: w.grime },
    wDampHeight: { value: w.dampHeight ?? 0 },
    wMoss: { value: w.moss ?? 0 },
    wPuddles: { value: w.puddles ?? 0 },
  };
  material.userData.weathering = w;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWeatherPos;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 weatherLocal = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          weatherLocal = instanceMatrix * weatherLocal;
        #endif
        vWeatherPos = (modelMatrix * weatherLocal).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${NOISE}\nuniform float wGrime, wDampHeight, wMoss, wPuddles;`)
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float wN = wFbm(vWeatherPos);
        float wDamp = wDampHeight > 0.0 ? 1.0 - smoothstep(0.0, wDampHeight, vWeatherPos.y + (wN - .5) * wDampHeight * .5) : 0.0;
        float wPuddle = wPuddles > 0.0 ? smoothstep(.56, .7, wNoise(vWeatherPos * vec3(.7, 0., .7) + 3.1)) * wPuddles : 0.0;
        diffuseColor.rgb *= mix(1.0 - wGrime, 1.0 + wGrime * .3, wN);
        diffuseColor.rgb *= 1.0 - wDamp * .4 - wPuddle * .28;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.78, .9, .74), wDamp * wMoss * smoothstep(.4, .7, wN));`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor * mix(.86, 1.08, wN) - wDamp * .1 - wPuddle * .62, .08, 1.0);`,
      );
  };
  material.customProgramCacheKey = () => 'weather';
  material.needsUpdate = true;
  return material;
}

/** Turns a material's recorded weathering off (plain PBR) or back on. */
export function setWeathered(material: THREE.MeshStandardMaterial, on: boolean): void {
  const w = material.userData.weathering as Weathering | undefined;
  if (!w) return;
  if (on) {
    weather(material, w);
  } else {
    material.onBeforeCompile = () => {};
    material.customProgramCacheKey = () => 'weather:off';
    material.needsUpdate = true;
  }
}

/**
 * Display-space finish after OutputPass: edge fringing, a restrained
 * cool-shadow / warm-highlight split tone, a soft S-curve, a smooth vignette,
 * and luminance-weighted grain. `stress` tightens the frame under fear.
 */
/**
 * The whole end of the frame in one full-screen pass: tone mapping (ACES filmic and sRGB,
 * as three's OutputPass), FXAA on the tone-mapped image, then the grade, vignette, lens
 * fringe and grain. Three passes would each read and write every pixel of the screen;
 * on an integrated GPU that costs more than all of their arithmetic.
 */
export const FinishShader = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, stress: { value: 0 }, exposure: { value: 1 }, texel: { value: new THREE.Vector2(1 / 1600, 1 / 900) } },
  vertexShader: /* glsl */ `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float time, stress, exposure; uniform vec2 texel; varying vec2 vUv;
    float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    vec3 rrtOdt(vec3 v){vec3 a=v*(v+.0245786)-.000090537;vec3 b=v*(.983729*v+.4329510)+.238081;return a/b;}
    vec3 ldr(vec2 uv){
      vec3 c=texture2D(tDiffuse,uv).rgb*exposure/.6;
      c=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*c;
      c=clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*rrtOdt(c),0.,1.);
      return mix(pow(c,vec3(.41666))*1.055-.055,c*12.92,vec3(lessThanEqual(c,vec3(.0031308))));
    }
    vec3 fxaa(vec2 uv){
      const vec3 W=vec3(.299,.587,.114);
      vec3 m=ldr(uv);
      float nw=dot(ldr(uv+vec2(-1.,-1.)*texel),W),ne=dot(ldr(uv+vec2(1.,-1.)*texel),W),sw=dot(ldr(uv+vec2(-1.,1.)*texel),W),se=dot(ldr(uv+vec2(1.,1.)*texel),W),lm=dot(m,W);
      float lo=min(lm,min(min(nw,ne),min(sw,se))),hi=max(lm,max(max(nw,ne),max(sw,se)));
      if(hi-lo<max(.0312,hi*.125))return m;
      vec2 dir=vec2(-((nw+ne)-(sw+se)),(nw+sw)-(ne+se));
      float reduce=max((nw+ne+sw+se)*.03125,1./128.);
      dir=clamp(dir/(min(abs(dir.x),abs(dir.y))+reduce),-8.,8.)*texel;
      vec3 a=.5*(ldr(uv+dir*(1./3.-.5))+ldr(uv+dir*(2./3.-.5)));
      vec3 b=a*.5+.25*(ldr(uv-dir*.5)+ldr(uv+dir*.5));
      float lb=dot(b,W);
      return (lb<lo||lb>hi)?a:b;
    }
    void main(){
      vec2 d = vUv - .5;
      float r2 = dot(d, d);
      float ca = (.0016 + stress * .003) * r2 * 4.;
      vec3 c = fxaa(vUv);
      // The lens fringe only where it is wider than half a pixel: toward the corners.
      if (length(d * ca) > .5 * texel.x) { c.r = ldr(vUv + d * ca).r; c.b = ldr(vUv - d * ca).b; }
      float l = dot(c, vec3(.2126, .7152, .0722));
      c = mix(vec3(l), c, .8);
      c *= mix(vec3(.88, .97, 1.07), vec3(1.06, 1., .9), smoothstep(.04, .55, l));
      c = clamp(c, 0., 1.);
      c = mix(c, c * c * (3. - 2. * c), .32);
      c = c * .985 + .01;
      float v = smoothstep(.95, .28, length(d * vec2(1., 1.18)));
      c *= mix(.5 - stress * .2, 1., v);
      float g = hash(gl_FragCoord.xy * .5 + fract(time * 7.13) * vec2(97., 41.)) - .5;
      c += g * (.03 * (1. - l) + .008);
      gl_FragColor = vec4(c, 1.);
    }`,
};

/** A soft round sprite for dust motes, so particles never read as squares. */
export function softDot(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Frame-rate independent damping factor. */
export const damp = (k: number, dt: number) => 1 - Math.exp(-k * dt);
