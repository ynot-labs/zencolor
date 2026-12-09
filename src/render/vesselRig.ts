import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  PIGMENTS,
  PIGMENT_KEYS,
  type PigmentKey,
  type RGBTuple,
} from '../core/colorEngine.ts';
import type { FluidSim } from './fluidSim.ts';
import type { CameraMode } from './sceneManager.ts';

export type VesselSkinId = 'shino' | 'raku' | 'celadon' | 'kintsugi';

interface VesselSkinConfig {
  readonly modelUrl: string;
  readonly ceramicFloorRgb: readonly [number, number, number];
}

const VESSEL_SKINS: Readonly<Record<VesselSkinId, VesselSkinConfig>> = {
  shino: {
    modelUrl: './models/bowl_shino.glb',
    ceramicFloorRgb: [0.84, 0.8, 0.73],
  },
  raku: {
    modelUrl: './models/bowl_raku.glb',
    ceramicFloorRgb: [0.16, 0.145, 0.135],
  },
  celadon: {
    modelUrl: './models/bowl_celadon.glb',
    ceramicFloorRgb: [0.62, 0.74, 0.67],
  },
  kintsugi: {
    modelUrl: './models/bowl_kintsugi.glb',
    ceramicFloorRgb: [0.22, 0.095, 0.085],
  },
};

/** Exact Blender X coordinates of the 5 bamboo nozzles in `dispenser_rig.glb` */
const NOZZLE_X: Readonly<Record<PigmentKey, number>> = {
  red: -0.072,
  yellow: -0.036,
  blue: 0.0,
  white: 0.036,
  black: 0.072,
};

/** Corresponding normalized UV drop coordinates on the 512×512 WebGL2 liquid disc */
export const NOZZLE_UV: Readonly<Record<PigmentKey, readonly [number, number]>> = {
  red: [0.26, 0.48],
  yellow: [0.38, 0.54],
  blue: [0.5, 0.5],
  white: [0.62, 0.54],
  black: [0.74, 0.48],
};

const DISPENSER_REST_Y = 0.215;
const DISPENSER_HIDDEN_Y = 0.36;
const SPOUT_TIP_LOCAL_Y = -0.067; // -0.056 (node) - 0.011 (mesh min.y)
const LIQUID_BASE_BAKED_Y = 0.058;
const LIQUID_MIN_WORLD_Y = 0.038;
const LIQUID_MAX_WORLD_Y = 0.084;
const LIQUID_DISC_RADIUS = 0.097;
const STIR_MAX_RADIUS = 0.076;

interface PourStreamVisual {
  readonly bead: THREE.Mesh;
  readonly stream: THREE.Mesh;
  readonly mat: THREE.MeshPhysicalMaterial;
  active: boolean;
  pourElapsed: number;
  releaseFade: number;
}

interface SplashDroplet {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  scale: number;
  color: THREE.Color;
}

interface RippleUniforms {
  uImpactPos: { value: THREE.Vector2 };
  uImpactTime: { value: number };
  uImpactStrength: { value: number };
}

/**
 * VesselRig — Owns all 3D ceramic atelier models, live WebGL2 FluidSim -> CanvasTexture
 * binding, vertex-displaced surface ripples, Teardrop Necking pour streams, 6-instance
 * splash droplets, 3D hinoki stir stick kinematics & `stickLift` hang-drip micro-juice.
 */
export class VesselRig {
  public readonly root = new THREE.Group();

  private readonly loader = new GLTFLoader();
  private readonly fluidSim: FluidSim;
  private readonly fluidTexture: THREE.CanvasTexture;

  private readonly bowlRoot = new THREE.Group();
  private readonly bowlModels = new Map<VesselSkinId, THREE.Group>();
  private currentSkin: VesselSkinId = 'shino';

  private dispenserPivot: THREE.Object3D | null = null;
  private readonly dispenserMats: THREE.Material[] = [];
  private readonly pigmentColumns = new Map<PigmentKey, THREE.Object3D>();
  private readonly channelParts = new Map<PigmentKey, THREE.Object3D[]>();

  private liquidMesh: THREE.Mesh | null = null;
  private liquidWallScaleXZ = 0.895;
  private liquidUniforms: RippleUniforms = {
    uImpactPos: { value: new THREE.Vector2(0.5, 0.5) },
    uImpactTime: { value: 10.0 },
    uImpactStrength: { value: 0.0 },
  };

  private stirStickRoot = new THREE.Group();
  private stickTipMat: THREE.MeshPhysicalMaterial | null = null;
  private stickDipSleeveMat: THREE.MeshPhysicalMaterial | null = null;

  private readonly streams = new Map<PigmentKey, PourStreamVisual>();
  private readonly splashMesh: THREE.InstancedMesh;
  private readonly droplets: SplashDroplet[] = [];
  private readonly hangDropMesh: THREE.Mesh;
  private readonly hangDropMat: THREE.MeshPhysicalMaterial;

  // Dynamic rig states (all updated strictly via dt)
  private targetFillRatio = 0.0;
  private currentFillRatio = 0.0;
  private dispenserVisibility = 1.0;
  private desiredDispenserVisibility = 1.0;
  private microShakeOffset = 0.0;
  private microShakeVel = 0.0;

  // Stir stick kinematics
  private stickActive = false;
  private stickVisible = false;
  private stickTargetWorld = new THREE.Vector3(0, LIQUID_MIN_WORLD_Y, 0);
  private stickCurrentWorld = new THREE.Vector3(0, LIQUID_MIN_WORLD_Y + 0.14, 0);
  private stickPrevWorld = new THREE.Vector3(0, LIQUID_MIN_WORLD_Y, 0);
  private stickTiltX = 0;
  private stickTiltZ = 0;

  // StickLift exit micro-juice (Doc 05 §1.3: 0.55s vertical lift, drip at t=0.35s)
  private stickLiftTimer = -1;
  private stickLiftStartY = LIQUID_MIN_WORLD_Y;
  private stickLiftDropReleased = false;
  private stickLiftOnComplete: (() => void) | null = null;
  private hangDropActive = false;
  private hangDropY = 0;
  private hangDropVelY = 0;
  private hangDropX = 0;
  private hangDropZ = 0;

  private readonly raycaster = new THREE.Raycaster();
  private readonly liquidPlane = new THREE.Plane(
    new THREE.Vector3(0, 1, 0),
    -LIQUID_MIN_WORLD_Y
  );
  private readonly tmpVec3 = new THREE.Vector3();
  private readonly tmpMat4 = new THREE.Matrix4();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpScale = new THREE.Vector3();

  constructor(scene: THREE.Scene, fluidSim: FluidSim) {
    this.fluidSim = fluidSim;

    this.fluidTexture = new THREE.CanvasTexture(fluidSim.getCanvas());
    this.fluidTexture.colorSpace = THREE.SRGBColorSpace;
    // WebGL2 FluidSim vUv.y=1 is canvas top; flipY=true maps it directly to liquid_disc UV.y=1
    this.fluidTexture.flipY = true;
    this.fluidTexture.minFilter = THREE.LinearFilter;
    this.fluidTexture.magFilter = THREE.LinearFilter;
    this.fluidTexture.generateMipmaps = false;

    this.root.add(this.bowlRoot);
    this.root.add(this.stirStickRoot);
    this.stirStickRoot.visible = false;

    // 6-instance micro-splash droplet pool (Doc 05 §1.2)
    const dropletGeo = new THREE.SphereGeometry(0.0032, 10, 8);
    const dropletMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    });
    this.splashMesh = new THREE.InstancedMesh(dropletGeo, dropletMat, 6);
    this.splashMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.splashMesh.frustumCulled = false;
    this.root.add(this.splashMesh);

    for (let i = 0; i < 6; i++) {
      this.droplets.push({
        active: false,
        pos: new THREE.Vector3(0, -10, 0),
        vel: new THREE.Vector3(),
        scale: 0,
        color: new THREE.Color('#ffffff'),
      });
      this.tmpMat4.makeScale(0, 0, 0);
      this.splashMesh.setMatrixAt(i, this.tmpMat4);
      this.splashMesh.setColorAt(i, new THREE.Color('#ffffff'));
    }
    this.splashMesh.instanceMatrix.needsUpdate = true;

    // Hanging drop released from stir stick tip during `stickLift`
    this.hangDropMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#67A16D'),
      roughness: 0.1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    });
    this.hangDropMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.0038, 12, 10),
      this.hangDropMat
    );
    this.hangDropMesh.visible = false;
    this.root.add(this.hangDropMesh);

    this.initPourStreams();
    scene.add(this.root);
  }

  /**
   * Load all core Blender GLB assets concurrently (Shino bowl first; other 3 skins
   * preloaded quietly in parallel — total 684 KB across all 8 GLBs).
   */
  public async loadAssets(): Promise<void> {
    const [desk, shino, dispenser, disc, stick] = await Promise.all([
      this.loadGlb('./models/zen_desk.glb'),
      this.loadGlb(VESSEL_SKINS.shino.modelUrl),
      this.loadGlb('./models/dispenser_rig.glb'),
      this.loadGlb('./models/liquid_disc.glb'),
      this.loadGlb('./models/stir_stick.glb'),
    ]);

    this.mountDesk(desk);
    this.registerBowl('shino', shino);
    this.mountDispenser(dispenser);
    this.mountLiquidDisc(disc);
    this.mountStirStick(stick);

    this.setVesselSkin('shino');
    this.applyLiquidTransform();

    // Background-preload the remaining 3 unlockable ceramic vessels
    void Promise.all([
      this.loadGlb(VESSEL_SKINS.raku.modelUrl).then((g) => this.registerBowl('raku', g)),
      this.loadGlb(VESSEL_SKINS.celadon.modelUrl).then((g) => this.registerBowl('celadon', g)),
      this.loadGlb(VESSEL_SKINS.kintsugi.modelUrl).then((g) => this.registerBowl('kintsugi', g)),
    ]).catch((err) => {
      console.warn('[VesselRig] Optional bowl preload warning:', err);
    });
  }

  public async setVesselSkin(skin: VesselSkinId): Promise<void> {
    this.currentSkin = skin;
    if (!this.bowlModels.has(skin)) {
      const loaded = await this.loadGlb(VESSEL_SKINS[skin].modelUrl);
      this.registerBowl(skin, loaded);
    }

    for (const [id, group] of this.bowlModels.entries()) {
      group.visible = id === skin;
    }

    const [r, g, b] = VESSEL_SKINS[skin].ceramicFloorRgb;
    this.fluidSim.setCeramicBase(r, g, b);
  }

  public getVesselSkin(): VesselSkinId {
    return this.currentSkin;
  }

  public setCameraMode(mode: CameraMode): void {
    this.desiredDispenserVisibility = mode === 'pour' ? 1.0 : 0.0;
  }

  public setFillRatio(ratio01: number): void {
    this.targetFillRatio = THREE.MathUtils.clamp(ratio01, 0, 1);
  }

  public getLiquidWorldY(): number {
    return THREE.MathUtils.lerp(
      LIQUID_MIN_WORLD_Y,
      LIQUID_MAX_WORLD_Y,
      this.currentFillRatio
    );
  }

  public setPouring(key: PigmentKey, active: boolean): void {
    const visual = this.streams.get(key);
    if (!visual) return;
    if (active && !visual.active) {
      visual.pourElapsed = 0;
    }
    visual.active = active;
  }

  public stopAllPours(): void {
    for (const key of PIGMENT_KEYS) {
      this.setPouring(key, false);
    }
  }

  /**
   * Compute exact FluidSim UV (0..1) corresponding to a nozzle's 3D world impact point.
   */
  public getNozzleImpactUv(key: PigmentKey): [number, number] {
    const wx = NOZZLE_X[key];
    return this.worldToFluidUv(wx, 0);
  }

  /**
   * Trigger physical liquid impact: vertex ripple wave, 1–2 glossy micro-splash
   * droplets, and subtle ceramic vessel micro-vibration (Doc 05 §1.2).
   */
  public triggerDropImpact(key: PigmentKey, rgb: Readonly<RGBTuple>): void {
    const [u, v] = this.getNozzleImpactUv(key);
    this.triggerSurfaceWave(u, v, 0.0022);

    const worldX = NOZZLE_X[key] + (Math.random() - 0.5) * 0.006;
    const worldZ = (Math.random() - 0.5) * 0.008;
    const worldY = this.getLiquidWorldY();
    this.spawnSplashDroplets(worldX, worldY, worldZ, rgb, 2);

    // Subtle tactile micro-vibration impulse
    this.microShakeVel -= 0.012;
  }

  public triggerSurfaceWave(u: number, v: number, strength = 0.0022): void {
    this.liquidUniforms.uImpactPos.value.set(u, v);
    this.liquidUniforms.uImpactTime.value = 0.0;
    this.liquidUniforms.uImpactStrength.value = strength;
  }

  /**
   * Update the dipped bottom 20% paint color on the 3D hinoki stir stick.
   */
  public setStickPaintColor(rgb: Readonly<RGBTuple>): void {
    const col = new THREE.Color(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255);
    this.stickTipMat?.color.copy(col);
    this.stickDipSleeveMat?.color.copy(col);
    this.hangDropMat.color.copy(col);
  }

  /**
   * Convert normalized client pointer coordinates (-1..1 NDC) into normalized fluid UV
   * by raycasting onto the 3D liquid disc plane. Returns null if outside the bowl mouth.
   */
  public raycastLiquidUv(
    ndcX: number,
    ndcY: number,
    camera: THREE.Camera
  ): { u: number; v: number; worldX: number; worldZ: number } | null {
    const liquidY = this.getLiquidWorldY();
    this.liquidPlane.constant = -liquidY;
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);

    const hit = this.raycaster.ray.intersectPlane(this.liquidPlane, this.tmpVec3);
    if (!hit) return null;

    const effRadius = LIQUID_DISC_RADIUS * this.liquidWallScaleXZ;
    const r = Math.hypot(hit.x, hit.z);
    if (r > effRadius * 1.15) return null;

    const maxR = Math.min(STIR_MAX_RADIUS, effRadius * 0.82);
    const clampedR = Math.min(r, maxR);
    const scale = r > 1e-5 ? clampedR / r : 1;
    const wx = hit.x * scale;
    const wz = hit.z * scale;

    const [u, v] = this.worldToFluidUv(wx, wz);
    return { u, v, worldX: wx, worldZ: wz };
  }

  /**
   * Position the 3D hinoki stir stick over fluid UV `(u, v)` during active stirring.
   */
  public setStirStickUv(u: number, v: number, active: boolean): void {
    this.stickActive = active;
    if (active) {
      this.stickLiftTimer = -1;
      this.stickVisible = true;
      this.stirStickRoot.visible = true;
      const effRadius = LIQUID_DISC_RADIUS * this.liquidWallScaleXZ;
      const wx = (u - 0.5) * effRadius * 2;
      const wz = (v - 0.5) * effRadius * 2;
      const maxR = Math.min(STIR_MAX_RADIUS, effRadius * 0.82);
      const r = Math.hypot(wx, wz);
      const clampScale = r > maxR ? maxR / r : 1;
      this.stickTargetWorld.set(
        wx * clampScale,
        this.getLiquidWorldY() - 0.008,
        wz * clampScale
      );
    }
  }

  /**
   * Doc 05 §1.3 — Play `0.55s` vertical `stickLift` exit animation when stirring
   * reaches 100%, releasing 1 glossy finished-color drip at `t = 0.35s` that lands
   * on the liquid surface and triggers a soft `ripple = 0.35`.
   */
  public playStickLift(
    finishedRgb: Readonly<RGBTuple>,
    onComplete?: () => void
  ): void {
    this.setStickPaintColor(finishedRgb);
    this.stickActive = false;
    this.stickVisible = true;
    this.stirStickRoot.visible = true;
    this.stickLiftTimer = 0;
    this.stickLiftStartY = this.stickCurrentWorld.y;
    this.stickLiftDropReleased = false;
    this.stickLiftOnComplete = onComplete ?? null;
  }

  public hideStirStickImmediate(): void {
    this.stickActive = false;
    this.stickVisible = false;
    this.stickLiftTimer = -1;
    this.stirStickRoot.visible = false;
    this.hangDropActive = false;
    this.hangDropMesh.visible = false;
  }

  /**
   * Frame-rate independent update of all 3D physical animations and on-demand CanvasTexture upload.
   */
  public update(dt: number, fluidUpdated = true): void {
    // 1. Upload fresh WebGL2 FluidSim pixels into Three.js CanvasTexture only when changed
    if (fluidUpdated) {
      this.fluidTexture.needsUpdate = true;
    }

    // 2. Smooth liquid level rise & wall-conforming scale
    const fillDamp = 1 - Math.exp(-7.5 * dt);
    this.currentFillRatio += (this.targetFillRatio - this.currentFillRatio) * fillDamp;
    this.applyLiquidTransform();

    // 3. Vertex ripple clock
    this.liquidUniforms.uImpactTime.value += dt;

    // 4. Bowl damped spring micro-vibration
    const kSpring = 220;
    const cDamp = 18;
    const acc = -kSpring * this.microShakeOffset - cDamp * this.microShakeVel;
    this.microShakeVel += acc * dt;
    this.microShakeOffset += this.microShakeVel * dt;
    this.bowlRoot.position.y = this.microShakeOffset;

    // 5. Hinoki dispenser smooth rise & fade during Stir mode
    const dispDamp = 1 - Math.exp(-8.5 * dt);
    this.dispenserVisibility +=
      (this.desiredDispenserVisibility - this.dispenserVisibility) * dispDamp;
    if (this.dispenserPivot) {
      this.dispenserPivot.position.y = THREE.MathUtils.lerp(
        DISPENSER_HIDDEN_Y,
        DISPENSER_REST_Y,
        this.dispenserVisibility
      );
      this.dispenserPivot.visible = this.dispenserVisibility > 0.02;
    }
    for (const mat of this.dispenserMats) {
      if ('opacity' in mat && typeof mat.opacity === 'number') {
        const baseOpacity = (mat.userData.baseOpacity as number | undefined) ?? 1.0;
        mat.opacity = baseOpacity * this.dispenserVisibility;
        mat.transparent = mat.opacity < 0.99 || baseOpacity < 0.99;
      }
    }

    // 6. Teardrop Necking & 3D liquid pour streams
    this.updatePourStreams(dt);

    // 7. 6-instance micro-splash droplets
    this.updateSplashDroplets(dt);

    // 8. 3D Stir Stick kinematics & `stickLift` hang-drip
    this.updateStirStick(dt);
  }

  public dispose(): void {
    this.fluidTexture.dispose();
    this.splashMesh.geometry.dispose();
    (this.splashMesh.material as THREE.Material).dispose();
    this.hangDropMesh.geometry.dispose();
    this.hangDropMat.dispose();
    for (const s of this.streams.values()) {
      s.bead.geometry.dispose();
      s.stream.geometry.dispose();
      s.mat.dispose();
    }
  }

  private worldToFluidUv(wx: number, wz: number): [number, number] {
    const effRadius = LIQUID_DISC_RADIUS * this.liquidWallScaleXZ;
    const u = THREE.MathUtils.clamp(wx / (effRadius * 2) + 0.5, 0.08, 0.92);
    const v = THREE.MathUtils.clamp(wz / (effRadius * 2) + 0.5, 0.08, 0.92);
    return [u, v];
  }

  private async loadGlb(url: string): Promise<THREE.Group> {
    const gltf = await this.loader.loadAsync(url);
    return gltf.scene;
  }

  private mountDesk(desk: THREE.Group): void {
    desk.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.receiveShadow = true;
        // Pebbles cast contact shadows; skip 12k-vert background Hanko box shadow pass for Chromebook FPS
        const lower = obj.name.toLowerCase();
        obj.castShadow = lower.includes('pebble');
      }
    });
    this.root.add(desk);
  }

  private registerBowl(skin: VesselSkinId, group: THREE.Group): void {
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = false;
        if (skin === 'kintsugi' && obj.name.toLowerCase().includes('vein')) {
          // Seat Blender gold vein curve flush against the lacquer curvature
          obj.scale.set(0.984, 0.992, 0.984);
        }
      }
    });
    group.visible = skin === this.currentSkin;
    this.bowlModels.set(skin, group);
    this.bowlRoot.add(group);
  }

  private mountDispenser(dispenser: THREE.Group): void {
    const pivot = dispenser.getObjectByName('Dispenser_Rig') ?? dispenser;
    this.dispenserPivot = pivot;

    dispenser.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = false;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m instanceof THREE.Material) {
            if (m.name === 'Glass_Cylinder') {
              m.transparent = true;
              m.opacity = 0.34;
              m.depthWrite = false;
            }
            m.userData.baseOpacity = m.opacity;
            this.dispenserMats.push(m);
          }
        }
      }
    });

    const suffixByKey: Record<PigmentKey, string> = {
      red: 'Red',
      yellow: 'Yellow',
      blue: 'Blue',
      white: 'White',
      black: 'Black',
    };
    for (const key of PIGMENT_KEYS) {
      const suf = suffixByKey[key];
      const parts: THREE.Object3D[] = [];
      const glass = dispenser.getObjectByName(`Glass_${suf}`);
      const col = dispenser.getObjectByName(`PigmentCol_${suf}`);
      const spout = dispenser.getObjectByName(`Spout_${suf}`);
      if (glass) parts.push(glass);
      if (col) {
        parts.push(col);
        this.pigmentColumns.set(key, col);
      }
      if (spout) parts.push(spout);
      this.channelParts.set(key, parts);
    }

    this.root.add(dispenser);
  }

  public setVisibleChannels(
    allowed: readonly PigmentKey[],
    broken?: readonly PigmentKey[]
  ): void {
    for (const key of PIGMENT_KEYS) {
      const visible = allowed.includes(key) || Boolean(broken?.includes(key));
      const parts = this.channelParts.get(key);
      if (!parts) continue;
      for (const obj of parts) {
        obj.visible = visible;
      }
    }
  }

  private mountLiquidDisc(discGroup: THREE.Group): void {
    let foundMesh: THREE.Mesh | null = null;
    discGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh && !foundMesh) {
        foundMesh = obj;
      }
    });

    if (!foundMesh) return;
    const mesh: THREE.Mesh = foundMesh;

    const liquidMat = new THREE.MeshPhysicalMaterial({
      map: this.fluidTexture,
      roughness: 0.14,
      metalness: 0.0,
      clearcoat: 0.85,
      clearcoatRoughness: 0.08,
      transparent: true,
    });

    // Doc 05 §1.2: Inject damped radial sine wave vertex ripple on drop impact
    const uniforms = this.liquidUniforms;
    liquidMat.onBeforeCompile = (shader) => {
      shader.uniforms.uImpactPos = uniforms.uImpactPos;
      shader.uniforms.uImpactTime = uniforms.uImpactTime;
      shader.uniforms.uImpactStrength = uniforms.uImpactStrength;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform vec2 uImpactPos;
          uniform float uImpactTime;
          uniform float uImpactStrength;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float dImpact = length(uv - uImpactPos);
          float rippleEnv = exp(-uImpactTime * 3.8) * exp(-dImpact * 7.5);
          float rippleWave = sin(dImpact * 44.0 - uImpactTime * 22.0) * rippleEnv * uImpactStrength;
          transformed.y += rippleWave;`
        );
    };

    mesh.material = liquidMat;
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    this.liquidMesh = mesh;
    this.bowlRoot.add(discGroup);
  }

  private mountStirStick(stickGroup: THREE.Group): void {
    stickGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m instanceof THREE.MeshStandardMaterial && m.name === 'Stick_Paint_Tip') {
            const tipMat = new THREE.MeshPhysicalMaterial({
              color: m.color.clone(),
              roughness: 0.14,
              clearcoat: 0.9,
              clearcoatRoughness: 0.06,
            });
            this.stickTipMat = tipMat;
            if (!Array.isArray(obj.material)) {
              obj.material = tipMat;
            }
          }
        }
      }
    });

    // Subtle wet-paint dipped sleeve covering bottom 18% of the hinoki stick (Doc 03 §3)
    const dipGeo = new THREE.CylinderGeometry(0.0046, 0.0036, 0.036, 14);
    dipGeo.scale(1.22, 1, 0.68);
    dipGeo.translate(0, 0.0185, 0);
    this.stickDipSleeveMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#67A16D'),
      roughness: 0.13,
      clearcoat: 0.92,
      clearcoatRoughness: 0.05,
    });
    const dipSleeve = new THREE.Mesh(dipGeo, this.stickDipSleeveMat);
    dipSleeve.castShadow = true;
    stickGroup.add(dipSleeve);

    this.stirStickRoot.add(stickGroup);
  }

  private initPourStreams(): void {
    const beadGeo = new THREE.SphereGeometry(0.0042, 12, 10);
    // Tapered glossy cylinder anchored at top (y = 0 -> y = -1) for clean downward stretch
    const streamGeo = new THREE.CylinderGeometry(0.0024, 0.0019, 1.0, 10, 1);
    streamGeo.translate(0, -0.5, 0);

    for (const key of PIGMENT_KEYS) {
      const [r, g, b] = PIGMENTS[key].rgb;
      const mat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(r / 255, g / 255, b / 255),
        roughness: 0.12,
        clearcoat: 0.95,
        clearcoatRoughness: 0.04,
      });

      const bead = new THREE.Mesh(beadGeo, mat);
      bead.visible = false;
      bead.castShadow = true;

      const stream = new THREE.Mesh(streamGeo, mat);
      stream.visible = false;
      stream.castShadow = true;

      this.root.add(bead);
      this.root.add(stream);

      this.streams.set(key, {
        bead,
        stream,
        mat,
        active: false,
        pourElapsed: 0,
        releaseFade: 0,
      });
    }
  }

  private applyLiquidTransform(): void {
    if (!this.liquidMesh) return;
    const worldY = this.getLiquidWorldY();
    this.liquidMesh.position.y = worldY - LIQUID_BASE_BAKED_Y;

    // Conform smoothly to the hand-thrown inner bowl wall curvature (measured from bowl_shino.glb)
    this.liquidWallScaleXZ = 0.895 + this.currentFillRatio * 0.175;
    this.liquidMesh.scale.set(this.liquidWallScaleXZ, 1, this.liquidWallScaleXZ);
  }

  private updatePourStreams(dt: number): void {
    const spoutBaseY =
      (this.dispenserPivot?.position.y ?? DISPENSER_REST_Y) + SPOUT_TIP_LOCAL_Y;
    const liquidY = this.getLiquidWorldY();

    for (const key of PIGMENT_KEYS) {
      const visual = this.streams.get(key);
      if (!visual) continue;

      const x = NOZZLE_X[key];
      const col = this.pigmentColumns.get(key);

      if (visual.active && this.dispenserVisibility > 0.4) {
        visual.pourElapsed += dt;
        visual.releaseFade = 1.0;

        // Doc 05 §1.1: 80ms bulbous teardrop necking before continuous stream
        const neckT = THREE.MathUtils.clamp(visual.pourElapsed / 0.08, 0, 1);
        const beadPulse = 0.85 + Math.sin(visual.pourElapsed * 26) * 0.15;
        visual.bead.visible = true;
        visual.bead.position.set(x, spoutBaseY - 0.002 - neckT * 0.004, 0);
        visual.bead.scale.set(
          neckT * beadPulse,
          neckT * (1.1 + neckT * 0.25),
          neckT * beadPulse
        );

        const streamT = THREE.MathUtils.clamp((visual.pourElapsed - 0.045) / 0.075, 0, 1);
        if (streamT > 0.01) {
          const fullLen = Math.max(0.01, spoutBaseY - liquidY);
          const len = fullLen * streamT;
          const wobble = 1.0 + Math.sin(visual.pourElapsed * 34) * 0.1;
          visual.stream.visible = true;
          visual.stream.position.set(x, spoutBaseY - 0.002, 0);
          visual.stream.scale.set(wobble, len, wobble);
        } else {
          visual.stream.visible = false;
        }

        // Subtle glass pigment column pulse while dispensing
        if (col) {
          col.scale.y = 0.95 + Math.sin(visual.pourElapsed * 12) * 0.02;
        }
      } else {
        if (visual.releaseFade > 0) {
          // Natural pinch-off falling cleanly from spout tip down to the liquid surface
          visual.releaseFade = Math.max(0, visual.releaseFade - dt * 9.5);
          const fullLen = Math.max(0.01, spoutBaseY - liquidY);
          const pinchOffset = (1 - visual.releaseFade) * fullLen;
          const remainingLen = Math.max(0.004, fullLen - pinchOffset);
          const thin = Math.max(0.15, visual.releaseFade);

          visual.bead.visible = visual.releaseFade > 0.5;
          visual.bead.scale.setScalar(visual.releaseFade * 0.65);

          visual.stream.visible = visual.releaseFade > 0.02;
          visual.stream.position.set(x, spoutBaseY - pinchOffset, 0);
          visual.stream.scale.set(thin, remainingLen, thin);
        } else {
          visual.bead.visible = false;
          visual.stream.visible = false;
        }
        if (col) {
          col.scale.y = THREE.MathUtils.lerp(col.scale.y, 1.0, 1 - Math.exp(-10 * dt));
        }
      }
    }
  }

  private spawnSplashDroplets(
    x: number,
    y: number,
    z: number,
    rgb: Readonly<RGBTuple>,
    count: number
  ): void {
    let spawned = 0;
    for (let i = 0; i < this.droplets.length && spawned < count; i++) {
      const d = this.droplets[i];
      if (!d || d.active) continue;
      const angle = Math.random() * Math.PI * 2;
      const horizSpeed = 0.04 + Math.random() * 0.055;
      d.active = true;
      d.pos.set(x, y + 0.003, z);
      d.vel.set(
        Math.cos(angle) * horizSpeed,
        0.16 + Math.random() * 0.09,
        Math.sin(angle) * horizSpeed
      );
      d.scale = 0.65 + Math.random() * 0.45;
      d.color.setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255);
      this.splashMesh.setColorAt(i, d.color);
      spawned++;
    }
    if (spawned > 0 && this.splashMesh.instanceColor) {
      this.splashMesh.instanceColor.needsUpdate = true;
    }
  }

  private updateSplashDroplets(dt: number): void {
    const floorY = this.getLiquidWorldY();
    let anyChanged = false;

    for (let i = 0; i < this.droplets.length; i++) {
      const d = this.droplets[i];
      if (!d || !d.active) continue;
      anyChanged = true;

      d.vel.y -= 1.65 * dt;
      d.pos.addScaledVector(d.vel, dt);

      if (d.pos.y <= floorY) {
        d.active = false;
        this.tmpMat4.makeScale(0, 0, 0);
      } else {
        this.tmpScale.set(d.scale, d.scale * 1.15, d.scale);
        this.tmpMat4.compose(d.pos, this.tmpQuat, this.tmpScale);
      }
      this.splashMesh.setMatrixAt(i, this.tmpMat4);
    }

    if (anyChanged) {
      this.splashMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private updateStirStick(dt: number): void {
    const liquidY = this.getLiquidWorldY();

    if (this.stickLiftTimer >= 0) {
      // Doc 05 §1.3: 0.55s vertical lift + hanging drop released at t = 0.35s
      this.stickLiftTimer += dt;
      const tNorm = THREE.MathUtils.clamp(this.stickLiftTimer / 0.55, 0, 1);
      // Smooth cubic ease-out lift
      const ease = 1 - Math.pow(1 - tNorm, 3);

      this.stickCurrentWorld.x = THREE.MathUtils.lerp(
        this.stickCurrentWorld.x,
        0,
        1 - Math.exp(-6 * dt)
      );
      this.stickCurrentWorld.z = THREE.MathUtils.lerp(
        this.stickCurrentWorld.z,
        0,
        1 - Math.exp(-6 * dt)
      );
      this.stickCurrentWorld.y = this.stickLiftStartY + ease * 0.19;

      this.stickTiltX = THREE.MathUtils.lerp(this.stickTiltX, 0.08, 1 - Math.exp(-7 * dt));
      this.stickTiltZ = THREE.MathUtils.lerp(this.stickTiltZ, -0.1, 1 - Math.exp(-7 * dt));

      this.stirStickRoot.position.copy(this.stickCurrentWorld);
      this.stirStickRoot.rotation.set(this.stickTiltX, 0, this.stickTiltZ);

      if (!this.stickLiftDropReleased && this.stickLiftTimer >= 0.35) {
        this.stickLiftDropReleased = true;
        this.hangDropActive = true;
        this.hangDropX = this.stickCurrentWorld.x;
        this.hangDropZ = this.stickCurrentWorld.z;
        this.hangDropY = this.stickCurrentWorld.y;
        this.hangDropVelY = -0.05;
        this.hangDropMesh.position.set(this.hangDropX, this.hangDropY, this.hangDropZ);
        this.hangDropMesh.visible = true;
      }

      if (tNorm >= 1) {
        this.stickLiftTimer = -1;
        this.stickVisible = false;
        this.stirStickRoot.visible = false;
        const cb = this.stickLiftOnComplete;
        this.stickLiftOnComplete = null;
        cb?.();
      }
    } else if (this.stickActive && this.stickVisible) {
      this.stickPrevWorld.copy(this.stickCurrentWorld);
      const damp = 1 - Math.exp(-18 * dt);
      this.stickCurrentWorld.lerp(this.stickTargetWorld, damp);

      // 18° natural ergonomic inclination leaning gently away from bowl center + velocity lag
      const baseTiltRad = THREE.MathUtils.degToRad(18);
      const vx = (this.stickCurrentWorld.x - this.stickPrevWorld.x) / Math.max(dt, 0.008);
      const vz = (this.stickCurrentWorld.z - this.stickPrevWorld.z) / Math.max(dt, 0.008);

      const goalTiltZ = -baseTiltRad * 0.72 - THREE.MathUtils.clamp(vx * 0.16, -0.14, 0.14);
      const goalTiltX = baseTiltRad * 0.55 + THREE.MathUtils.clamp(vz * 0.16, -0.14, 0.14);

      const rotDamp = 1 - Math.exp(-12 * dt);
      this.stickTiltX = THREE.MathUtils.lerp(this.stickTiltX, goalTiltX, rotDamp);
      this.stickTiltZ = THREE.MathUtils.lerp(this.stickTiltZ, goalTiltZ, rotDamp);

      this.stirStickRoot.position.copy(this.stickCurrentWorld);
      this.stirStickRoot.rotation.set(this.stickTiltX, 0, this.stickTiltZ);
    }

    // Update falling hanging drop from `stickLift`
    if (this.hangDropActive) {
      this.hangDropVelY -= 2.4 * dt;
      this.hangDropY += this.hangDropVelY * dt;
      this.hangDropMesh.position.set(this.hangDropX, this.hangDropY, this.hangDropZ);
      this.hangDropMesh.scale.set(0.85, 1.35, 0.85);

      if (this.hangDropY <= liquidY) {
        this.hangDropActive = false;
        this.hangDropMesh.visible = false;
        const u = THREE.MathUtils.clamp(
          this.hangDropX / (LIQUID_DISC_RADIUS * 2) + 0.5,
          0.1,
          0.9
        );
        const v = THREE.MathUtils.clamp(
          this.hangDropZ / (LIQUID_DISC_RADIUS * 2) + 0.5,
          0.1,
          0.9
        );
        // Doc 05 §1.3: soft ripple = 0.35 on final drop impact
        this.fluidSim.triggerRipple(u, v, 0.35);
        this.triggerSurfaceWave(u, v, 0.0018);
      }
    }
  }
}
