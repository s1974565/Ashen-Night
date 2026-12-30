// Materials of every unit: one set per team, sharing their uniforms.
import type { RenderContext } from '../types.ts';
import type { UnitQuality } from '../units.ts';
import * as THREE from 'three';
import { ENEMIES, GIANT, STRIKES, VISUALS } from '../../config/index.ts';
import { patchUnit } from './shader.ts';

export type ViewMaterials = UnitMaterials['view'];
type Detail = typeof VM.detail[keyof typeof VM.detail];
interface TeamStyle {
  rim: THREE.Color; rimDist: number[]; anim: 'ally' | 'swarm' | null;
  wet?: boolean; weak?: typeof VM.weak; far?: readonly number[];
  grime?: number; grimeScale?: number; emberGain?: number; banked?: number;
}
interface TeamOptions extends TeamStyle {
  fog: boolean; shadows: boolean; time: THREE.IUniform<number>; detail: Detail | null;
  texture: ReturnType<RenderContext['textures']['get']>;
}

export type UnitMaterials = ReturnType<typeof createUnitMaterials>;

const VM = VISUALS.material;
/** Where the giant glows, and where its slabs break off, in the units of its model; w of a wound: how black its hull is by then (VISUALS.enemies.massif.scorched). */
const { top, wounds } = VISUALS.giants[GIANT.enemy], { band, shut } = ENEMIES[GIANT.enemy].weak;
const BELT = new THREE.Vector4(...[...shut, ...band].map((share) => share * top));
const WOUNDS = wounds.at.map((at, index) => new THREE.Vector4(...at, VISUALS.enemies[GIANT.enemy].scorched![index]));
const BELT_GLOW = new THREE.Color(VM.belt.color).multiplyScalar(VM.belt.gain);

/**
 * Lit + glow (+ shadow depth) materials for one team. o: {rim, rimDist [near, far, gainFar, gainNear], anim, fog, time,
 * wet (clearcoat), far ([distance, share of what lies beyond it] that the fog counts), weak, grime, grimeScale and emberGain (this team's own in place of VISUALS.material's), banked (what is left of the light of its fires where a shut mouth covers them),
 * detail (VISUALS.material.detail entry or null), texture (library entry or null)}.
 */
function createTeamMaterials(options: TeamOptions) {
  const weakSpot = options.weak ?? VM.weak, detailLook = options.detail;
  const shared = {
    uTime: options.time,
    uRim: { value: new THREE.Color(options.rim) },
    uRimDist: { value: new THREE.Vector4(...options.rimDist) },
    uFlashShape: { value: new THREE.Vector3(...VM.flashShape) },
    uFlash: { value: new THREE.Color(VISUALS.team.flash).multiplyScalar(VM.flashEmissive) },
    uStun: { value: new THREE.Color(VISUALS.team.stunTint) },
    uEmber: { value: new THREE.Color(VM.ember).multiplyScalar(options.emberGain ?? VM.emberGain) },
    uWeak: { value: new THREE.Color(weakSpot.color) }, uWeakGlow: { value: new THREE.Color(weakSpot.glow).multiplyScalar(weakSpot.gain) },
    uBare: { value: new THREE.Color(STRIKES.emp.color).multiplyScalar(VM.bare.gain) },
    uRaptGlow: { value: new THREE.Color(VISUALS.enemyAnim.listen.color).multiplyScalar(VISUALS.enemyAnim.listen.gain) },
    uRapt: { value: new THREE.Color(VISUALS.enemyAnim.listen.color).multiplyScalar(VISUALS.enemyAnim.listen.hull) },
    uBelt: { value: BELT }, uBeltEdge: { value: VM.belt.edge }, uBanked: { value: options.banked ?? 1 }, uBeltGlow: { value: BELT_GLOW },
    uWounds: { value: WOUNDS }, uWoundEdge: { value: new THREE.Vector2(wounds.r, VM.torn.edge) }, uTorn: { value: new THREE.Color(VM.torn.color) }, uTornGlow: { value: new THREE.Color(VM.torn.glow).multiplyScalar(VM.torn.gain) },
    uWeakMix: { value: weakSpot.mix }, uWeakPulse: { value: weakSpot.pulse },
    uFar: { value: new THREE.Vector2(...(options.far ?? [1e6, 1])) },
    uRimPow: { value: VM.rimPower }, uStunMix: { value: VM.stunMix },
    uGrime: { value: options.grime ?? VM.grime }, uGrimeScale: { value: options.grimeScale ?? VM.grimeScale }, uChar: { value: VM.char },
    uDetail: { value: new THREE.Vector4(
      options.texture && detailLook ? 1 / (options.texture.size * detailLook.stretch) : detailLook?.scale ?? 0,
      detailLook?.color ?? 0, detailLook?.rough ?? 0, detailLook?.bump ?? 0
    ) },
    uDetailMap: { value: options.texture?.aoMap ?? null },
  };
  const opts = { vertexColors: true, fog: options.fog };
  const body = options.wet ? new THREE.MeshPhysicalMaterial({ ...opts, clearcoat: 1, clearcoatRoughness: VM.clearcoatRoughness })
    : new THREE.MeshStandardMaterial(opts);
  body.defines = { ...body.defines, ...(detailLook ? { UNIT_DETAIL: '' } : {}), ...(detailLook && options.texture?.aoMap ? { UNIT_DETAIL_TEX: '' } : {}) };
  return {
    body: patchUnit(body, 'lit', options.anim, shared),
    glow: patchUnit(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: options.fog && VM.glowFog }), 'glow', options.anim, shared),
    depth: options.shadows && options.anim ? patchUnit(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), 'depth', options.anim, shared) : null,
    shared,
  };
}

/** Every unit material set: the swarm, its giants of rock and iron, the machines of the player's side, the guns people have mounted, the player's own mech (view: on the camera, own: its legs), and its shadow-only body. */
export function createUnitMaterials(ctx: RenderContext, quality: UnitQuality) {
  const time = { value: 0 };
  const teamLook = VISUALS.team, detailLook = VM.detail;
  const texture = (detailMap: Detail) => (quality.detail && detailMap ? ctx.textures?.get?.(detailMap.texture) ?? null : null);
  const detail = (detailMap: Detail) => (quality.detail ? detailMap : null);
  const ER = VM.enemyRim, AR = VM.allyRim;
  const enemyRim = { rim: new THREE.Color(teamLook.enemyRim).multiplyScalar(ER.strength), rimDist: [ER.near, ER.to, ER.far, 1] };
  const allyRim = { rim: new THREE.Color(teamLook.allyRim).multiplyScalar(AR.strength), rimDist: [AR.near, AR.to, 1, AR.from] };
  const team = (style: TeamStyle, detailMap: Detail, shadows = quality.shadows) =>
    createTeamMaterials({ fog: true, shadows, time, detail: detail(detailMap), texture: texture(detailMap), ...style });
  const giantRim = { ...enemyRim, rim: enemyRim.rim.clone().multiplyScalar(ER.giant) };
  const ownRim = { rim: new THREE.Color(teamLook.allyRim).multiplyScalar(VM.viewRimStrength), rimDist: [0, 1, 1, 1] };
  const sets = {
    time,
    enemy: team({ ...enemyRim, anim: 'swarm', wet: quality.wet }, detailLook.enemy),
    giant: team(
      { ...giantRim, anim: 'swarm', wet: quality.wet, weak: VM.giantWeak, far: VM.giantFar, grimeScale: VM.giantGrimeScale, emberGain: VM.belt.ember, banked: VM.belt.banked },
      detailLook.giant
    ), // the programs of the swarm's
    ally: team({ ...allyRim, anim: 'ally' }, detailLook.ally),
    gun: team({ ...allyRim, anim: 'ally', emberGain: 0 }, detailLook.ally), // mounted ones go black by and by, without a glow in it; the programs of the allies'
    view: createTeamMaterials({ ...ownRim, anim: null, fog: false, shadows: false, time, grime: 0, detail: detail(detailLook.own), texture: texture(detailLook.own) }),
    own: team({ ...ownRim, anim: 'ally', grime: 0 }, detailLook.own, false), // legs under the cockpit
  };
  const shadow = quality.selfShadow && quality.shadows
    ? { body: new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), glow: null, depth: sets.ally.depth }
    : null;
  return { ...sets, shadow };
}
