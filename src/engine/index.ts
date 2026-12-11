/**
 * index.ts — Pure TypeScript Barrel Export for XO Origin Engine Core
 */

export { Engine, type GameModule } from './core/Engine';
export { Scene } from './core/Scene';
export { createEntity, type Entity } from './core/Entity';
export { EventBus, type EngineEvents } from './core/EventBus';
export { Sandbox, type SandboxError } from './core/Sandbox';
export { ScriptRunner } from './core/ScriptRunner';
export {
  ObjectPool,
  PooledFloatingText,
  PooledProjectile,
  PooledVector2,
  type Poolable,
} from './core/ObjectPool';

export { Camera2D, type CameraBounds } from './graphics/Camera2D';
export { WebGL2Renderer } from './graphics/WebGL2Renderer';
export { Canvas2DFallback } from './graphics/Canvas2DFallback';
export { ParallaxSystem, type ParallaxLayer, type ParallaxTheme } from './graphics/ParallaxSystem';
export { ParticleSystem, Particle, type ParticleEmitConfig } from './graphics/ParticleSystem';
export { SpriteAnimator, type AnimationClip } from './graphics/SpriteAnimator';
export { Tilemap, type TileDefinition } from './graphics/Tilemap';
export { TextureAtlas, type ManagedTexture } from './graphics/TextureAtlas';
export { ShaderLibrary } from './graphics/ShaderLibrary';
export type { LineDrawOptions, PointLight2D, Renderer, SpriteDrawOptions, TextDrawOptions } from './graphics/Renderer';

export { PhysicsWorld, type RaycastHit } from './physics/PhysicsWorld';
export { RigidBody2D, type ColliderShape, type RigidBodyConfig } from './physics/RigidBody2D';
export { PhysicsWorkerBridge, type WorkerBodyState } from './physics/PhysicsWorker';

export { InputManager, type ActionName, type InputMode, type MoveVector } from './input/InputManager';
export { VirtualJoystick, type ActionButtonState, type JoystickState } from './input/VirtualJoystick';
export { TVRemoteAdapter, type TVRemoteState } from './input/TVRemoteAdapter';

export { AudioEngine } from './audio/AudioEngine';
export { ProceduralSFX, type SynthParams } from './audio/ProceduralSFX';

export { AddonLoader } from './addons/AddonLoader';
export { validateVanillaPack, type VanillaPack, type VanillaPackPrefab, type VanillaPackSkin } from './addons/AddonSchema';

export {
  HardwareProfiler,
  type GraphicsConfig,
  type HardwareModePreference,
  type HardwareTier,
} from './hardware/HardwareProfiler';
