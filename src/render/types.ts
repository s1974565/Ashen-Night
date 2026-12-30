// Contracts shared by the renderer, content builders and HUD. All imports here are erased.
import type { Pose, JumpLook } from '../core/flight/ship.ts';
import type { Departure } from '../core/flight/opening.ts';
import type { RENDER } from '../config/index.ts';
import type { GameEvent, World } from '../sim/types.ts';
import type { Point } from '../core/math.ts';
import type { createGpu } from './gpu.ts';
import type { createLights } from './lights.ts';
import type { resolveLook } from './look.ts';
import type { createMaterials } from './materials.ts';
import type { createTextureLibrary } from './textures.ts';
import type { restingGuns } from './effects/gundeck.ts';
import type * as THREE from 'three';

export type Base = World['bases'][number];
export type Gate = World['barriers'][number];
export type Disc = Point & { r: number };
export type GroundUniforms = RenderEnv['uniforms'];
export type GroundSet = ReturnType<TextureLibrary['ground']>;
export type Ev<Name extends RenderEvent['type']> = RenderEvent & { type: Name };

export type QualityName = keyof typeof RENDER.quality;
export type RenderQuality = (typeof RENDER.quality)[QualityName] & { name: QualityName };
export type HeightAt = (posX: number, posY: number) => number;
export type Gpu = ReturnType<typeof createGpu>;
export type MaterialLibrary = ReturnType<typeof createMaterials>;
export type TextureLibrary = ReturnType<typeof createTextureLibrary>;
export type ResolvedLook = ReturnType<typeof resolveLook>;
export interface RenderView { yaw: number; pitch: number; fov?: number; reduceShake?: boolean }
export interface ProjectedPoint extends Point { w: number; h: number; visible: boolean; inFront: boolean }
export interface WeatherFlash { light: number; sky: number; dust: number; dir: THREE.Vector3; at: THREE.Vector3 }

export type PoseEvent =
  | (Point & { type: 'footfall' | 'giantDown'; r: number; enemy: string })
  | (Point & { type: 'crumble'; r: number; height: number; time: number });
export type RenderEvent = GameEvent | PoseEvent;
export type Position = Point & { z: number };
type ShipPose = Pose;
interface ShipState {
  now: (ShipPose & { swing: { v: number }; clear?: number }) | null;
  guns: ReturnType<typeof restingGuns>;
  fire: number;
  charge: number;
  clear: number;
  berth: ShipPose & Departure & Partial<JumpLook>;
  drawn: THREE.IUniform<THREE.Vector2>;
}

interface ArkState {
  now: ShipPose & { pitch: number; stretch?: number };
  shot: number;
  gun?: Position;
  lamp?: Position;
  mark?: Point | null;
  was?: Point | null;
  left?: number;
  clear?: number;
  power?: number;
  seen?: number;
  charge?: number;
  cast?: number;
  behind?: number;
  reach?: number;
  veil?: number;
  phase?: number;
}

/** Live state while drawing a map. Ship positions are in Three.js space. */
export interface RenderEnv {
  look: ResolvedLook;
  wind: THREE.Vector3;
  wet: number;
  snow: number;
  flash: WeatherFlash;
  ark: ArkState | null;
  arkDrawn: THREE.IUniform<THREE.Vector2>;
  ship: ShipState;
  fleet: { ships: ShipState[]; drawn: THREE.IUniform<THREE.Vector2>; at: number };
  seat: { falling: boolean; eye: THREE.Vector3; yaw: number; thrust: number; height: number; t: number };
  apart: boolean;
  stir: { share: number; color: readonly number[] };
  keyDir: THREE.Vector3;
  keyColor: THREE.Color;
  far: number;
  lights: ReturnType<typeof createLights>;
  aimPoint: () => Point | null;
  uniforms: {
    gEnv: THREE.IUniform<THREE.Vector4>;
    gSnowCol: THREE.IUniform<THREE.Color>;
    gSkyRefl: THREE.IUniform<THREE.Color>;
    gAsh: THREE.IUniform<number>;
  };
}

export interface RenderContext {
  THREE: typeof THREE;
  scene: THREE.Scene & { fog: THREE.FogExp2; background: THREE.Color };
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  materials: MaterialLibrary;
  textures: TextureLibrary;
  heightAt: HeightAt;
  quality: RenderQuality;
  env: RenderEnv;
}
