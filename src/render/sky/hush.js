// A sound that the swarm listens to (world.trance) as the eye sees it: a light where it is made, and from there spheres of thin violet light that grow in all directions, over the eye and the whole field.
// Where the first of them cuts the ground, and what it leaves of the colours behind it until the sound is over, is drawn by the haze that every material shares (haze.js).
import { RENDER, TRANCE } from '../../config/index.js';
import { smoothstep } from '../../core/math.js';
import { reachOf } from '../../sim/enemies.js';
import { HAZE, f4 } from './haze.js';

const { shells: S, source: L, veil } = RENDER.atmosphere.hush;

/** How much of it is left `t` s after it set out: it goes as the swarm comes to. */
const shareOf = ({ t, until }) => smoothstep(0, veil.in, t) * (1 - smoothstep(until, until + TRANCE.stir + TRANCE.wake, t));
/** The light at its source: it gathers before the sound sets out, bursts, and breathes on for as long as it lasts. */
const lightOf = ({ t, until }) => smoothstep(-L.gathers, 0, t) * (Math.exp(-Math.max(0, t) / L.fades) + L.stays * (1 + 0.25 * Math.sin(t * L.breath))) * (1 - smoothstep(until, until + TRANCE.stir, t));

const BEYOND = 'gl_Position.z = min(gl_Position.z, gl_Position.w * 0.99999);'; // it may lie beyond the far plane
const ADDS = (THREE) => ({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });

function shellMaterial(THREE) {
  return new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(S.color) }, gain: { value: 0 }, density: { value: 0 } },
    vertexShader: `varying vec3 vN; varying vec3 vView;
      void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vView = -p.xyz; gl_Position = projectionMatrix * p; ${BEYOND} }`,
    fragmentShader: `uniform vec3 color; uniform float gain, density; varying vec3 vN; varying vec3 vView;
      void main() {
        float far = max(length(vView), 1.0), facing = abs(dot(vN, vView)) / (far * max(length(vN), 1e-4));
        float keep = max(exp(-density * density * far * far), ${f4(S.through)});
        gl_FragColor = vec4(color * (gain * keep * (${f4(S.fill)} + pow(clamp(1.0 - facing, 0.0, 1.0), ${f4(S.rim)}))), 1.0);
      }`,
    ...ADDS(THREE),
  });
}

function sourceMaterial(THREE) {
  return new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(S.color) }, gain: { value: 0 }, size: { value: 1 } },
    vertexShader: `uniform float size; varying vec2 vAt;
      void main() { vAt = position.xy; vec4 p = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); p.xy += position.xy * size * length(p.xyz); gl_Position = projectionMatrix * p; ${BEYOND} }`,
    fragmentShader: `uniform vec3 color; uniform float gain; varying vec2 vAt;
      void main() { float d = min(length(vAt), 1.0), k = 1.0 - d; gl_FragColor = vec4((color * k * k + vec3(pow(k, 8.0))) * gain, 1.0); }`,
    ...ADDS(THREE),
  });
}

export function createHush({ THREE, scene, camera }) {
  const ball = new THREE.SphereGeometry(1, S.parts, S.parts / 2), square = new THREE.PlaneGeometry(2, 2);
  const shells = S.behind.map(() => new THREE.Mesh(ball, shellMaterial(THREE))), source = new THREE.Mesh(square, sourceMaterial(THREE));
  const all = [...shells, source];
  for (const mesh of all) {
    mesh.frustumCulled = mesh.visible = false;
    mesh.renderOrder = 6;
    scene.add(mesh);
  }

  return {
    update({ trance }) {
      const { hzHush: { value: u }, hzHushAt: { value: at } } = HAZE, share = trance ? shareOf(trance) : 0;
      u.w = share;
      for (const mesh of all) mesh.visible = false;
      if (!trance) return;
      const r = reachOf(trance), { t, speed } = trance, y = trance.z;
      Object.assign(at, { x: trance.x, y, z: trance.y });
      u.x = r;
      const eye = Math.hypot(camera.position.x - trance.x, camera.position.y - y, camera.position.z - trance.y); // how far off one looks at it from
      shells.forEach((mesh, i) => {
        const [late, gain] = S.behind[i], radius = r - late * speed;
        mesh.visible = radius > 0 && t < TRANCE.over + S.goes + late;
        mesh.position.set(trance.x, y, trance.y);
        mesh.scale.setScalar(Math.max(radius, 1));
        mesh.material.uniforms.gain.value = S.gain * gain * (1 - (1 - S.inside) * smoothstep(0, S.passes, (radius - eye) / speed)) * (1 - smoothstep(TRANCE.over, TRANCE.over + S.goes, t - late));
        mesh.material.uniforms.density.value = scene.fog.density;
      });
      const light = lightOf(trance);
      source.visible = light > 0.002;
      source.position.set(trance.x, y, trance.y);
      source.material.uniforms.gain.value = light * L.gain;
      source.material.uniforms.size.value = L.size * (0.6 + 0.4 * Math.min(1, light));
    },
    dispose() {
      for (const mesh of all) { scene.remove(mesh); mesh.material.dispose(); }
      ball.dispose();
      square.dispose();
    },
  };
}
