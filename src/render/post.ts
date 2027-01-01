// Post-processing: scene -> [GTAO] -> sanitize (+ AO) -> god rays -> bloom -> output (tone map, sRGB) -> grade.
import type { RenderQuality, Gpu } from './types.ts';
import type * as Three from 'three';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputShader } from 'three/examples/jsm/shaders/OutputShader.js';
import { RENDER } from '../config/index.ts';
import { smoothstep } from '../core/math.ts';
import { screenTriangle } from './geometry.ts';

const FULLSCREEN_VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

const CLEAN_HDR = `
  uniform float uMax;
  vec4 cleanHdr(vec4 color) {
    // One non-finite pixel can spread through the entire bloom blur.
    if (any(notEqual(color, color)) || any(greaterThan(color.rgb, vec3(1e4)))) return vec4(0.0, 0.0, 0.0, 1.0);
    return clamp(color, vec4(0.0), vec4(vec3(uMax), 1.0));
  }`;

/** Keep the sky mask in alpha for light shafts. Bright emitters keep their glow even under ambient occlusion. */
const SANITIZE = {
  defines: {},
  uniforms: { tScene: { value: null }, tAO: { value: null }, tDepth: { value: null }, uMax: { value: RENDER.post.maxRadiance }, uAO: { value: 0 },
    uAOKeep: { value: new THREE.Vector2(...RENDER.post.ao.keepBright) }, uAOFade: { value: new THREE.Vector2(...RENDER.post.ao.fade) },
    uNearFar: { value: new THREE.Vector2(1, 1000) } },
  vertexShader: FULLSCREEN_VERT,
  fragmentShader: `uniform sampler2D tScene, tAO, tDepth; uniform float uAO; uniform vec2 uAOKeep, uAOFade, uNearFar; varying vec2 vUv;
    ${CLEAN_HDR}
    void main() {
      vec4 c = cleanHdr(texture2D(tScene, vUv));
      vec3 rgb = c.rgb;
      #ifdef AO
        float ao = texture2D(tAO, vUv).r;
        ao = ao == ao ? clamp(ao, 0.0, 1.0) : 1.0;
        ao = mix(ao, 1.0, smoothstep(uAOKeep.x, uAOKeep.y, dot(rgb, vec3(0.2126, 0.7152, 0.0722))));
        // far away depth precision turns AO into banding (and its radius is sub-pixel there): fade it out with view depth
        float zn = texture2D(tDepth, vUv).r * 2.0 - 1.0;
        float viewZ = 2.0 * uNearFar.x * uNearFar.y / (uNearFar.y + uNearFar.x - zn * (uNearFar.y - uNearFar.x));
        ao = mix(ao, 1.0, smoothstep(uAOFade.x, uAOFade.y, viewZ));
        rgb *= mix(1.0, ao, uAO);
      #endif
      gl_FragColor = vec4(rgb, c.a);
    }`,
};

/** Renders the scene into its own HDR target (MSAA, depth texture) that the AO and sanitize passes read. */
class ScenePass extends Pass {
  scene: Three.Scene;
  camera: Three.Camera;
  target: Three.WebGLRenderTarget;
  constructor(scene: Three.Scene, camera: Three.PerspectiveCamera, target: Three.WebGLRenderTarget) {
    super();
    this.scene = scene;
    this.camera = camera;
    this.target = target;
    this.needsSwap = false;
  }

  render(renderer: Three.WebGLRenderer) {
    renderer.setRenderTarget(this.target);
    renderer.render(this.scene, this.camera);
  }

  setSize(width: number, height: number) { this.target.setSize(width, height); }
}

/** Radial blur toward the key light's screen position, fed only by bright open sky (alpha 0). */
const GOD_RAYS = {
  defines: { SAMPLES: 24 },
  uniforms: { tDiffuse: { value: null }, uLight: { value: new THREE.Vector2(0.5, 0.5) }, uStrength: { value: 0 },
    uDecay: { value: RENDER.post.godRays.decay }, uDensity: { value: RENDER.post.godRays.density }, uThreshold: { value: RENDER.post.godRays.threshold } },
  vertexShader: FULLSCREEN_VERT,
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uLight; uniform float uStrength, uDecay, uDensity, uThreshold; varying vec2 vUv;
    void main() {
      vec4 base = texture2D(tDiffuse, vUv);
      vec2 delta = (vUv - uLight) * (uDensity / float(SAMPLES));
      vec2 uv = vUv;
      float w = 1.0;
      vec3 acc = vec3(0.0);
      for (int i = 0; i < SAMPLES; i++) {
        uv -= delta;
        vec4 s = textureLod(tDiffuse, clamp(uv, 0.0, 1.0), 0.0); // gradients would make D3D unroll the loop
        acc += max(s.rgb - uThreshold, 0.0) * (1.0 - s.a) * w;
        w *= uDecay;
      }
      gl_FragColor = vec4(base.rgb + acc * (uStrength / float(SAMPLES)), 1.0);
    }`,
};

const gradeLook = RENDER.post.grade;
/** Display-space grade after tone mapping: edge colour fringe, split tone, pivoted S-curve, saturation, vignette, grain. */
const GRADE = {
  defines: {},
  uniforms: {
    tDiffuse: { value: null }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) },
    uShadow: { value: new THREE.Vector3(...gradeLook.shadowTint) }, uHigh: { value: new THREE.Vector3(...gradeLook.highlightTint) },
    uPivot: { value: gradeLook.pivot }, uContrast: { value: gradeLook.contrast }, uSat: { value: gradeLook.saturation }, uLift: { value: gradeLook.lift },
    uVig: { value: gradeLook.vignette }, uVigStart: { value: gradeLook.vignetteStart }, uVigEnd: { value: gradeLook.vignetteEnd },
    uGrain: { value: gradeLook.grain }, uCA: { value: gradeLook.aberration },
  },
  vertexShader: FULLSCREEN_VERT,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uPivot, uContrast, uSat, uLift, uVig, uVigStart, uVigEnd, uGrain, uCA;
    uniform vec2 uRes; uniform vec3 uShadow, uHigh; varying vec2 vUv;
    #ifdef DIRECT_OUTPUT
      #include <tonemapping_pars_fragment>
      ${CLEAN_HDR}
    #endif
    vec3 curve(vec3 x) {
      vec3 lo = uPivot * pow(x / uPivot, vec3(1.0 + uContrast));
      vec3 hi = 1.0 - (1.0 - uPivot) * pow((1.0 - x) / (1.0 - uPivot), vec3(1.0 + uContrast));
      return mix(lo, hi, step(uPivot, x));
    }
    void main() {
      vec2 cd = vUv - 0.5;
      float r2 = dot(cd, cd);
      #ifdef DIRECT_OUTPUT
        vec3 hdr = cleanHdr(texture2D(tDiffuse, vUv)).rgb;
        vec3 c = sRGBTransferOETF(vec4(AgXToneMapping(hdr), 1.0)).rgb;
      #elif defined(ABERRATION)
        vec2 off = cd * (r2 * uCA * 4.0);
        vec3 c = vec3(texture2D(tDiffuse, vUv - off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv + off).b);
      #else
        vec3 c = texture2D(tDiffuse, vUv).rgb;
      #endif
      c = clamp(c, 0.0, 1.0);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = clamp(c * mix(uShadow, uHigh, smoothstep(0.04, 0.7, l)), 0.0, 1.0);
      c = curve(c);
      c = max(mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, uSat), 0.0);
      c = c * (1.0 - uLift) + uLift;
      c *= 1.0 - uVig * smoothstep(uVigStart, uVigEnd, r2 * 2.0);
      #ifdef GRAIN
        vec2 p = floor(vUv * uRes) + fract(uTime * vec2(13.7, 7.3)) * 311.0;
        float n = fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
        c += n * uGrain * (1.0 - 0.6 * l);
      #endif
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`,
};

/** Tone mapping and sRGB: three's OutputPass, with its defines there from the start instead of set by the first frame. */
const outputPass = () => new ShaderPass(new THREE.RawShaderMaterial({
  ...OutputShader, defines: { [RENDER.post.toneMapping]: '', SRGB_TRANSFER: '' },
  uniforms: { tDiffuse: { value: null }, toneMappingExposure: { value: RENDER.post.exposure } },
}));

/** Skip both full-size composer buffers when all colour operations can run in one draw. */
function directOutput(renderer: Three.WebGLRenderer, scene: Three.Scene, camera: Three.PerspectiveCamera, sceneTarget: Three.WebGLRenderTarget) {
  const material = new THREE.ShaderMaterial({
    ...GRADE, defines: { DIRECT_OUTPUT: '' }, toneMapped: false, depthTest: false, depthWrite: false,
    uniforms: {
      ...GRADE.uniforms, tDiffuse: { value: sceneTarget.texture },
      uMax: { value: RENDER.post.maxRadiance }, toneMappingExposure: { value: RENDER.post.exposure },
    },
  });
  const quad = new FullScreenQuad(material);
  return {
    sceneTarget,
    * link(gpu: Gpu) {
      yield* gpu.linkAll([new THREE.Mesh(screenTriangle(THREE), material)], { camera });
    },
    render() {
      renderer.setRenderTarget(sceneTarget);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      quad.render(renderer);
    },
    setSize(width: number, height: number) {
      sceneTarget.setSize(width, height);
    },
    dispose() { material.dispose(); quad.dispose(); sceneTarget.dispose(); },
  };
}

/** Creates the passes of a quality preset. */
export function createPost(renderer: Three.WebGLRenderer, scene: Three.Scene, camera: Three.PerspectiveCamera, quality: RenderQuality) {
  const depthTexture = quality.ao ? new THREE.DepthTexture(1, 1) : null;
  const sceneTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: quality.msaa, depthTexture });
  if (!quality.ao && !quality.bloom && !quality.godRays && !quality.aberration && !quality.grain && RENDER.post.toneMapping === 'AGX_TONE_MAPPING') {
    return directOutput(renderer, scene, camera, sceneTarget);
  }
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }));
  composer.setPixelRatio(1); // setSize receives the canvas dimensions in physical pixels.
  composer.addPass(new ScenePass(scene, camera, sceneTarget));
  const sanitize = new ShaderPass({ ...SANITIZE, defines: quality.ao ? { AO: '' } : {} });
  sanitize.uniforms.tScene.value = sceneTarget.texture; // independent of the composer's read buffer
  let gtao = null;
  if (depthTexture) {
    const aoLook = RENDER.post.ao;
    gtao = new GTAOPass(scene, camera, 1, 1, { depthTexture });
    gtao.updateGtaoMaterial({
      radius: aoLook.radius, distanceExponent: aoLook.distanceExponent, thickness: aoLook.thickness,
      distanceFallOff: aoLook.distanceFallOff, scale: aoLook.scale, samples: quality.ao,
    });
    gtao.updatePdMaterial(aoLook.denoise);
    gtao.output = GTAOPass.OUTPUT.Off; // computes AO only; sanitize applies it
    gtao.needsSwap = false;
    const full = gtao.setSize.bind(gtao);
    gtao.setSize = (width: number, height: number) => full(Math.max(1, Math.round(width * aoLook.resolution)), Math.max(1, Math.round(height * aoLook.resolution)));
    composer.addPass(gtao);
    sanitize.uniforms.tAO.value = gtao.pdRenderTarget.texture;
    sanitize.uniforms.tDepth.value = sceneTarget.depthTexture;
    sanitize.uniforms.uAO.value = aoLook.strength;
  }
  composer.addPass(sanitize);
  const rays = quality.godRays ? new ShaderPass({ ...GOD_RAYS, defines: { SAMPLES: quality.godRays } }) : null;
  if (rays) composer.addPass(rays);
  const bloomLook = RENDER.post.bloom;
  const bloom = quality.bloom ? new UnrealBloomPass(new THREE.Vector2(1, 1), bloomLook.strength, bloomLook.radius, bloomLook.threshold) : null;
  if (bloom) composer.addPass(bloom);
  const output = outputPass();
  composer.addPass(output);
  const defines: Record<string, string> = {};
  if (quality.aberration) defines.ABERRATION = '';
  if (quality.grain) defines.GRAIN = '';
  const grade = new ShaderPass({ ...GRADE, defines });
  composer.addPass(grade);

  const inHdr = [sanitize.material, output.material];
  if (rays) inHdr.push(rays.material);
  if (gtao) inHdr.push(gtao.gtaoMaterial, gtao.pdMaterial);
  if (bloom) inHdr.push(bloom.materialHighPassFilter, ...bloom.separableBlurMaterials, bloom.compositeMaterial, bloom.blendMaterial);

  const GR = RENDER.post.godRays;
  const sun = new THREE.Vector3(), fwd = new THREE.Vector3();
  return {
    /** The HDR target the scene is drawn into. */
    sceneTarget,
    /** Steps that link the programs of every pass. */
    * link(gpu: Gpu) {
      const triangle = screenTriangle(THREE), mesh = (material: Three.Material) => new THREE.Mesh(triangle, material);
      yield* gpu.linkAll(inHdr.map(mesh), { camera, target: sceneTarget });
      yield* gpu.linkAll([mesh(grade.material)], { camera });
    },
    /** Shafts follow the key light's (sun or moon) screen position and fade as it leaves the view. */
    render(dt: number, time: number, { direction: keyDir, strength }: { direction: Three.Vector3; strength: number }) {
      if (gtao) sanitize.uniforms.uNearFar.value.set(camera.near, camera.far);
      if (rays) {
        camera.getWorldDirection(fwd);
        const facing = fwd.dot(keyDir);
        sun.copy(camera.position).addScaledVector(keyDir, camera.far * 0.5).project(camera);
        const out = Math.max(Math.abs(sun.x), Math.abs(sun.y)) - 1;
        const gain = facing > 0 ? strength * smoothstep(GR.edge, 0, out) * smoothstep(0, GR.facing, facing) : 0;
        rays.enabled = gain > GR.min;
        rays.uniforms.uLight.value.set(sun.x * 0.5 + 0.5, sun.y * 0.5 + 0.5);
        rays.uniforms.uStrength.value = GR.strength * gain;
      }
      grade.uniforms.uTime.value = time;
      composer.render(dt);
    },
    setSize(width: number, height: number) {
      composer.setSize(width, height);
      grade.uniforms.uRes.value.set(width, height);
    },
    dispose() {
      for (const pass of [sanitize, gtao, rays, bloom, output, grade]) pass?.dispose();
      // These two materials are linked above but omitted by the passes' own disposal.
      gtao?.gtaoMaterial.dispose();
      bloom?.materialHighPassFilter.dispose();
      sceneTarget.depthTexture?.dispose();
      sceneTarget.dispose();
      composer.dispose();
    },
  };
}
