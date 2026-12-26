// Materials of every unit: one set per team, sharing their uniforms.
import * as THREE from 'three';
import { STRIKES, VISUALS } from '../../config/index.js';
import { patchUnit } from './shader.js';

const VM = VISUALS.material;

/**
 * Lit + glow (+ shadow depth) materials for one team. o: {rim, rimDist [near, far, gainFar, gainNear], anim, fog, time,
 * wet (clearcoat), far ([distance, share of what lies beyond it] that the fog counts), weak, grime and grimeScale (this team's own in place of VISUALS.material's),
 * detail (VISUALS.material.detail entry or null), texture (library entry or null)}.
 */
function createTeamMaterials(o) {
  const W = o.weak ?? VM.weak, D = o.detail;
  const shared = {
    uTime: o.time,
    uRim: { value: new THREE.Color(o.rim) },
    uRimDist: { value: new THREE.Vector4(...o.rimDist) },
    uFlashShape: { value: new THREE.Vector3(...VM.flashShape) },
    uFlash: { value: new THREE.Color(VISUALS.team.flash).multiplyScalar(VM.flashEmissive) },
    uStun: { value: new THREE.Color(VISUALS.team.stunTint) },
    uEmber: { value: new THREE.Color(VM.ember).multiplyScalar(VM.emberGain) },
    uWeak: { value: new THREE.Color(W.color) }, uWeakGlow: { value: new THREE.Color(W.glow).multiplyScalar(W.gain) },
    uBurning: { value: new THREE.Color(VM.burning.color).multiplyScalar(VM.burning.gain) }, uFlicker: { value: VM.burning.flicker },
    uBare: { value: new THREE.Color(STRIKES.resonance.color).multiplyScalar(VM.bare.gain) },
    uWeakMix: { value: W.mix }, uWeakPulse: { value: W.pulse },
    uFar: { value: new THREE.Vector2(...(o.far ?? [1e6, 1])) },
    uRimPow: { value: VM.rimPower }, uStunMix: { value: VM.stunMix },
    uGrime: { value: o.grime ?? VM.grime }, uGrimeScale: { value: o.grimeScale ?? VM.grimeScale }, uChar: { value: VM.char },
    uDetail: { value: new THREE.Vector4(o.texture ? 1 / (o.texture.size * D.stretch) : D?.scale ?? 0, D?.color ?? 0, D?.rough ?? 0, D?.bump ?? 0) },
    uDetailMap: { value: o.texture?.aoMap ?? null },
  };
  const opts = { vertexColors: true, fog: o.fog };
  const body = o.wet ? new THREE.MeshPhysicalMaterial({ ...opts, clearcoat: 1, clearcoatRoughness: VM.clearcoatRoughness })
    : new THREE.MeshStandardMaterial(opts);
  body.defines = { ...body.defines, ...(D ? { UNIT_DETAIL: '' } : {}), ...(D && o.texture?.aoMap ? { UNIT_DETAIL_TEX: '' } : {}) };
  return {
    body: patchUnit(body, 'lit', o.anim, shared),
    glow: patchUnit(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: o.fog && VM.glowFog }), 'glow', o.anim, shared),
    depth: o.anim ? patchUnit(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), 'depth', o.anim, shared) : null,
    shared,
  };
}

/** Every unit material set: the swarm, its giants of rock and iron, the machines of the player's side, the player's own mech (view: on the camera, own: its legs), and its shadow-only body. */
export function createUnitMaterials(ctx, Q) {
  const time = { value: 0 };
  const T = VISUALS.team, D = VM.detail;
  const texture = (d) => (Q.detail && d ? ctx.textures?.get?.(d.texture) ?? null : null);
  const detail = (d) => (Q.detail ? d : null);
  const ER = VM.enemyRim, AR = VM.allyRim;
  const enemyRim = { rim: new THREE.Color(T.enemyRim).multiplyScalar(ER.strength), rimDist: [ER.near, ER.to, ER.far, 1] };
  const allyRim = { rim: new THREE.Color(T.allyRim).multiplyScalar(AR.strength), rimDist: [AR.near, AR.to, 1, AR.from] };
  const team = (o, d) => createTeamMaterials({ fog: true, time, detail: detail(d), texture: texture(d), ...o });
  const giantRim = { ...enemyRim, rim: enemyRim.rim.clone().multiplyScalar(ER.giant) };
  const ownRim = { rim: new THREE.Color(T.allyRim).multiplyScalar(VM.viewRimStrength), rimDist: [0, 1, 1, 1] };
  const sets = {
    time,
    enemy: team({ ...enemyRim, anim: 'swarm', wet: Q.wet }, D.enemy),
    giant: team({ ...giantRim, anim: 'swarm', wet: Q.wet, weak: VM.giantWeak, far: VM.giantFar, grimeScale: VM.giantGrimeScale }, D.giant), // the programs of the swarm's
    ally: team({ ...allyRim, anim: 'ally' }, D.ally),
    view: createTeamMaterials({ ...ownRim, anim: null, fog: false, time, grime: 0, detail: detail(D.own), texture: texture(D.own) }),
    own: team({ ...ownRim, anim: 'ally', grime: 0 }, D.own), // the programs of the allies'
  };
  sets.shadow = { body: new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), glow: null, depth: sets.ally.depth, shared: sets.ally.shared };
  return sets;
}
