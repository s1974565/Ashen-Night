// Post-processing: scene -> [GTAO] -> sanitize (+ AO) -> god rays -> bloom -> output (tone map, sRGB) -> grade.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputShader } from 'three/examples/jsm/shaders/OutputShader.js';
import { RENDER } from '../config/index.js';
import { smoothstep } from '../core/math.js';
import { screenTriangle } from './geometry.js';

const FULLSCREEN_VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

/**
 * First pass after the scene render: scrubs NaN/Inf (one bad pixel would be spread over the whole screen by the bloom blur and
 * turn it black) and, with AO defined, multiplies in the ambient occlusion (itself scrubbed; bright emitters keep their glow).
 */
const SANITIZE = {
  defines: {},
  uniforms: { tDiffuse: { value: null }, tAO: { value: null }, tDepth: { value: null }, uMax: { value: RENDER.post.maxRadiance }, uAO: { value: 0 },
    uAOKeep: { value: new THREE.Vector2(...RENDER.post.ao.keepBright) }, uAOFade: { value: new THREE.Vector2(...RENDER.post.ao.fade) },
    uNearFar: { value: new THREE.Vector2(1, 1000) } },
  vertexShader: FULLSCREEN_VERT,
  fragmentShader: `uniform sampler2D tDiffuse, tAO, tDepth; uniform float uMax, uAO; uniform vec2 uAOKeep, uAOFade, uNearFar; varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      // NaN fails every comparison; Inf exceeds uMax. Alpha (0 = open sky) is kept for the god-ray pass.
      bool bad = !(c.r == c.r && c.g == c.g && c.b == c.b && c.a == c.a) || c.r > 1e4 || c.g > 1e4 || c.b > 1e4;
      vec3 rgb = min(max(c.rgb, 0.0), vec3(uMax));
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
      gl_FragColor = bad ? vec4(0.0, 0.0, 0.0, 1.0) : vec4(rgb, clamp(c.a, 0.0, 1.0));
    }`,
};

/** Renders the scene into its own HDR target (MSAA, depth texture) that the AO and sanitize passes read. */
class ScenePass extends Pass {
  constructor(scene, camera, target) {
    super();
    Object.assign(this, { scene, camera, target, needsSwap: false });
  }

  render(renderer) {
    renderer.setRenderTarget(this.target);
    renderer.render(this.scene, this.camera);
  }

  setSize(w, h) { this.target.setSize(w, h); }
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

const G = RENDER.post.grade;
/** Display-space grade after tone mapping: edge colour fringe, split tone, pivoted S-curve, saturation, vignette, grain. */
const GRADE = {
  defines: {},
  uniforms: {
    tDiffuse: { value: null }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) },
    uShadow: { value: new THREE.Vector3(...G.shadowTint) }, uHigh: { value: new THREE.Vector3(...G.highlightTint) },
    uPivot: { value: G.pivot }, uContrast: { value: G.contrast }, uSat: { value: G.saturation }, uLift: { value: G.lift },
    uVig: { value: G.vignette }, uVigStart: { value: G.vignetteStart }, uVigEnd: { value: G.vignetteEnd },
    uGrain: { value: G.grain }, uCA: { value: G.aberration },
  },
  vertexShader: FULLSCREEN_VERT,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uPivot, uContrast, uSat, uLift, uVig, uVigStart, uVigEnd, uGrain, uCA;
    uniform vec2 uRes; uniform vec3 uShadow, uHigh; varying vec2 vUv;
    vec3 curve(vec3 x) {
      vec3 lo = uPivot * pow(x / uPivot, vec3(1.0 + uContrast));
      vec3 hi = 1.0 - (1.0 - uPivot) * pow((1.0 - x) / (1.0 - uPivot), vec3(1.0 + uContrast));
      return mix(lo, hi, step(uPivot, x));
    }
    void main() {
      vec2 cd = vUv - 0.5;
      float r2 = dot(cd, cd);
      #ifdef ABERRATION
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

/** Creates the passes of a quality preset. */
export function createPost(renderer, scene, camera, Q) {
  const sceneTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: Q.msaa,
    depthTexture: Q.ao ? new THREE.DepthTexture(1, 1) : null });
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }));
  composer.addPass(new ScenePass(scene, camera, sceneTarget));
  const sanitize = new ShaderPass({ ...SANITIZE, defines: Q.ao ? { AO: '' } : {} });
  sanitize.textureID = null; // reads the scene target, not the composer's read buffer
  sanitize.uniforms.tDiffuse.value = sceneTarget.texture;
  let gtao = null;
  if (Q.ao) {
    const A = RENDER.post.ao;
    gtao = new GTAOPass(scene, camera, 1, 1, { depthTexture: sceneTarget.depthTexture },
      { radius: A.radius, distanceExponent: A.distanceExponent, thickness: A.thickness, distanceFallOff: A.distanceFallOff, scale: A.scale, samples: Q.ao },
      { lumaPhi: A.denoise.lumaPhi, depthPhi: A.denoise.depthPhi, normalPhi: A.denoise.normalPhi, radius: A.denoise.radius, samples: A.denoise.samples });
    gtao.output = GTAOPass.OUTPUT.Off; // computes AO only; sanitize applies it
    gtao.needsSwap = false;
    const full = gtao.setSize.bind(gtao);
    gtao.setSize = (w, h) => full(Math.max(1, Math.round(w * A.resolution)), Math.max(1, Math.round(h * A.resolution)));
    composer.addPass(gtao);
    sanitize.uniforms.tAO.value = gtao.pdRenderTarget.texture;
    sanitize.uniforms.tDepth.value = sceneTarget.depthTexture;
    sanitize.uniforms.uAO.value = A.strength;
  }
  composer.addPass(sanitize);
  const rays = new ShaderPass({ ...GOD_RAYS, defines: { SAMPLES: Math.max(1, Q.godRays) } });
  rays.enabled = false;
  if (Q.godRays) composer.addPass(rays);
  const B = RENDER.post.bloom;
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), B.strength, B.radius, B.threshold);
  bloom.enabled = Q.bloom;
  composer.addPass(bloom);
  const output = outputPass();
  composer.addPass(output);
  const defines = {};
  if (Q.aberration) defines.ABERRATION = '';
  if (Q.grain) defines.GRAIN = '';
  const grade = new ShaderPass({ ...GRADE, defines });
  composer.addPass(grade);

  const inHdr = [sanitize, output, ...(Q.godRays ? [rays] : [])].map((p) => p.material);
  if (gtao) inHdr.push(gtao.gtaoMaterial, gtao.pdMaterial);
  if (Q.bloom) inHdr.push(bloom.materialHighPassFilter, ...bloom.separableBlurMaterials, bloom.compositeMaterial, bloom.blendMaterial);

  const GR = RENDER.post.godRays;
  const sun = new THREE.Vector3(), fwd = new THREE.Vector3();
  return {
    /** The HDR target the scene is drawn into. */
    sceneTarget,
    /** Steps that link the programs of every pass. */
    * link(gpu) {
      const triangle = screenTriangle(THREE), mesh = (m) => new THREE.Mesh(triangle, m);
      yield* gpu.linkAll(inHdr.map(mesh), { camera, target: sceneTarget });
      yield* gpu.linkAll([mesh(grade.material)], { camera });
    },
    /** Shafts follow the key light's (sun or moon) screen position and fade as it leaves the view. */
    render(dt, time, keyDir) {
      sanitize.uniforms.uNearFar.value.set(camera.near, camera.far);
      if (Q.godRays) {
        camera.getWorldDirection(fwd);
        const facing = fwd.dot(keyDir);
        sun.copy(camera.position).addScaledVector(keyDir, camera.far * 0.5).project(camera);
        const out = Math.max(Math.abs(sun.x), Math.abs(sun.y)) - 1;
        const k = facing > 0 ? smoothstep(GR.edge, 0, out) * smoothstep(0, GR.facing, facing) : 0;
        rays.enabled = k > GR.min;
        rays.uniforms.uLight.value.set(sun.x * 0.5 + 0.5, sun.y * 0.5 + 0.5);
        rays.uniforms.uStrength.value = GR.strength * k;
      }
      grade.uniforms.uTime.value = time;
      composer.render(dt);
    },
    setSize(w, h, pr) {
      composer.setPixelRatio(pr);
      composer.setSize(w, h);
      grade.uniforms.uRes.value.set(w * pr, h * pr);
    },
    dispose() {
      for (const pass of [sanitize, gtao, rays, bloom, output, grade]) pass?.dispose();
      sceneTarget.depthTexture?.dispose();
      sceneTarget.dispose();
      composer.dispose();
    },
  };
}
