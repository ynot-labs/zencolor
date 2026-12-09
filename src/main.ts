import './styles/tokens.css';
import './styles/atelier.css';
import { AudioEngine } from './core/audioEngine.ts';
import { PIGMENTS, type PigmentKey } from './core/colorEngine.ts';
import { GameStateManager } from './core/gameState.ts';
import { CAMPAIGN_LEVELS } from './core/levels.ts';
import { FluidSim } from './render/fluidSim.ts';
import { SceneManager, type CameraMode } from './render/sceneManager.ts';
import { VesselRig, type VesselSkinId } from './render/vesselRig.ts';
import { DrawerController } from './ui/drawerController.ts';
import { HudController } from './ui/hudController.ts';
import {
  downloadWashiShareCard,
  showWatercolorBloomOverlay,
} from './ui/masterpieceArt.ts';
import { ResultSheet } from './ui/resultSheet.ts';
import { platform } from './platform/crazygames.ts';

/**
 * Maximum clamped delta-time (seconds) for frame-rate independent physics
 * across 60Hz / 120Hz / 144Hz / 165Hz displays (Doc 01 §4.1).
 */
export const MAX_DT_SECONDS = 0.05;

const SPLAT_INTERVAL_SEC = 0.075;

export interface TickCallback {
  (dt: number, elapsed: number): void;
}

class AppRuntime {
  private rafId = 0;
  private lastTimestamp = 0;
  private elapsed = 0;
  private readonly listeners = new Set<TickCallback>();

  public addTickListener(cb: TickCallback): () => void {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  public start(): void {
    if (this.rafId !== 0) return;
    this.lastTimestamp = performance.now();
    const frame = (now: number): void => {
      const rawDelta = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(MAX_DT_SECONDS, Math.max(0, rawDelta));
      this.elapsed += dt;

      for (const listener of this.listeners) {
        listener(dt, this.elapsed);
      }
      this.rafId = requestAnimationFrame(frame);
    };
    this.rafId = requestAnimationFrame(frame);
  }

  public stop(): void {
    if (this.rafId !== 0) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }
}

export const runtime = new AppRuntime();
export const audio = new AudioEngine();

/**
 * Resolve safe WebGL pixel ratio cap for Safari / 4GB RAM Chromebooks (Doc 01 §4.5).
 */
export function getSafePixelRatio(): number {
  const nav = navigator as Navigator & { deviceMemory?: number };
  if (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4) {
    return 1;
  }
  return Math.min(window.devicePixelRatio || 1, 2);
}

async function bootstrap(): Promise<void> {
  platform.loadingStart();
  await platform.init();

  const appRootEl = document.getElementById('app');
  if (!appRootEl) return;
  const appRoot: HTMLElement = appRootEl;
  appRoot.addEventListener('contextmenu', (e) => e.preventDefault());

  const game = new GameStateManager(platform);
  audio.setMuted(platform.isMuted());

  let activePourKey: PigmentKey | null = null;
  let splatAccumulator = 0;
  let cameraMode: CameraMode = 'pour';
  let isDraggingStir = false;
  let isAutoStirring = false;
  let isStickLifting = false;
  let isBloomPlaying = false;
  let stickU = 0.5;
  let stickV = 0.5;
  let prevStickU = 0.5;
  let prevStickV = 0.5;
  let autoAngle = 0;

  let fluid!: FluidSim;
  let sceneManager!: SceneManager;
  let vesselRig!: VesselRig;
  let hud!: HudController;
  let resultSheet!: ResultSheet;
  let drawer!: DrawerController;

  function setCamera(mode: CameraMode): void {
    cameraMode = mode;
    sceneManager.setCameraMode(mode);
    vesselRig.setCameraMode(mode);
  }

  function syncUi(): void {
    hud.sync({
      isStirring: isAutoStirring || isDraggingStir,
      isStickLifting,
      isRevealSplit: cameraMode === 'reveal' && resultSheet.isOpen(),
    });
  }

  function syncVesselToBase(): void {
    fluid.clear();
    vesselRig.hideStirStickImmediate();

    const lvl = game.getCurrentLevel();
    const totalMl = game.getTotalMl();
    const fillRatio = Math.min(1, totalMl / lvl.maxMl);
    vesselRig.setFillRatio(fillRatio);
    vesselRig.setStickPaintColor(game.mixedRgb);

    if (lvl.type === 'rescue' && totalMl > 0.1) {
      // Visually pre-fill the ceramic bowl with the ruined waste base paint
      fluid.splat(0.5, 0.5, game.mixedRgb, 0.44, 0.01);
    }
  }

  function stopPour(key?: PigmentKey): void {
    if (key && activePourKey !== key) return;
    if (!activePourKey) return;
    vesselRig.setPouring(activePourKey, false);
    hud.setPouringVisual(activePourKey, false);
    activePourKey = null;
  }

  function depositPigment(
    key: PigmentKey,
    requestedMl: number,
    triggerSplash: boolean
  ): void {
    const added = game.addPigment(key, requestedMl);
    if (added <= 0) {
      stopPour(key);
      return;
    }

    const lvl = game.getCurrentLevel();
    const fillRatio = Math.min(1, game.getTotalMl() / lvl.maxMl);
    vesselRig.setFillRatio(fillRatio);
    vesselRig.setStickPaintColor(game.mixedRgb);

    if (triggerSplash) {
      const [baseU, baseV] = vesselRig.getNozzleImpactUv(key);
      const ju = (Math.random() - 0.5) * 0.024;
      const jv = (Math.random() - 0.5) * 0.024;
      const radius = 0.078 + Math.min(0.06, added * 0.07);

      fluid.splat(baseU + ju, baseV + jv, PIGMENTS[key].rgb, radius, 0.028);
      vesselRig.triggerDropImpact(key, PIGMENTS[key].rgb);
      audio.playDrip(fillRatio);
      platform.haptic('pour_drip');
    }

    syncUi();
  }

  function startPour(key: PigmentKey): void {
    if (isStickLifting || isBloomPlaying || drawer.isOpen()) return;
    if (resultSheet.isOpen()) return;
    if (!game.isPigmentAllowed(key) || game.isPigmentBroken(key)) return;

    audio.unlock();
    platform.gameplayStart();

    if (cameraMode !== 'pour') {
      setCamera('pour');
    }
    isAutoStirring = false;
    isDraggingStir = false;
    vesselRig.hideStirStickImmediate();

    if (activePourKey && activePourKey !== key) {
      vesselRig.setPouring(activePourKey, false);
      hud.setPouringVisual(activePourKey, false);
    }

    activePourKey = key;
    splatAccumulator = SPLAT_INTERVAL_SEC;
    vesselRig.setPouring(key, true);
    hud.setPouringVisual(key, true);
  }

  function handleDropTap(key: PigmentKey): void {
    if (isStickLifting || isBloomPlaying || drawer.isOpen() || resultSheet.isOpen()) return;
    audio.unlock();
    platform.gameplayStart();
    if (cameraMode !== 'pour') setCamera('pour');

    depositPigment(key, 1.5, true);
    vesselRig.setPouring(key, true);
    hud.setPouringVisual(key, true);
    window.setTimeout(() => {
      vesselRig.setPouring(key, false);
      hud.setPouringVisual(key, false);
    }, 110);
  }

  function beginStirMode(): void {
    if (
      game.getTotalMl() < 0.2 ||
      isStickLifting ||
      isBloomPlaying ||
      resultSheet.isOpen() ||
      game.rushExpired
    ) {
      return;
    }
    stopPour();
    hud.notifyFirstStir();
    if (cameraMode !== 'stir') {
      setCamera('stir');
    }
    if (game.mixProgress >= 1) {
      game.mixProgress = 0;
    }
  }

  function evaluateAfterStir(): void {
    isAutoStirring = false;
    isDraggingStir = false;
    isStickLifting = true;
    hud.canvasHost.classList.remove('is-stirring');
    audio.updateStir(0);
    syncUi();

    const evalResult = game.evaluateCurrentMix();
    if (evalResult.score >= 90) {
      platform.happytime();
      platform.haptic('seal_stamp');
    }

    // Doc 05 §1.3: 0.55s vertical stickLift + hanging drip -> smooth Reveal 35° camera
    vesselRig.playStickLift(evalResult.mixedRgb, () => {
      isStickLifting = false;
      setCamera('reveal');
      resultSheet.show(evalResult, game);
      syncUi();
    });
  }

  function loadActiveLevelIntoScene(): void {
    stopPour();
    isAutoStirring = false;
    isDraggingStir = false;
    isStickLifting = false;
    audio.updateStir(0);
    resultSheet.hide();
    const lvl = game.getCurrentLevel();
    vesselRig.setVisibleChannels(lvl.allowed, lvl.brokenNozzles);
    syncVesselToBase();
    setCamera('pour');
    syncUi();
  }

  async function handleNextLevelAction(): Promise<void> {
    const evalRes = game.lastEvaluation;
    const lvl = game.getCurrentLevel();

    // Doc 05 §3: 1.2s Watercolor Bloom into Chapter Masterpiece when clearing a campaign level
    if (
      game.mode === 'campaign' &&
      evalRes &&
      evalRes.passed &&
      evalRes.isFinalStage
    ) {
      isBloomPlaying = true;
      const regionIdx = (lvl.levelNum - 1) % 10;
      await showWatercolorBloomOverlay(
        appRoot,
        lvl.chapter,
        regionIdx,
        lvl.regionLabel,
        evalRes.mixedHex,
        game.save.levelRecords
      );
      isBloomPlaying = false;
    }

    if (game.mode === 'daily') {
      if (game.dailySlot < 2) {
        game.startDailyChallenge(game.dailySlot + 1);
      } else {
        game.startCampaignLevel(game.levelIndex);
      }
    } else {
      const nextIdx =
        game.levelIndex + 1 < CAMPAIGN_LEVELS.length ? game.levelIndex + 1 : 0;
      game.startCampaignLevel(nextIdx);
    }

    loadActiveLevelIntoScene();
  }

  // Mount HUD, Result Sheet & Atelier Drawer
  hud = new HudController(appRoot, game, platform, {
    onPourStart: (key) => startPour(key),
    onPourStop: (key) => stopPour(key),
    onDropTap: (key) => handleDropTap(key),
    onStirPress: () => {
      if (game.getTotalMl() < 0.2 || isStickLifting || resultSheet.isOpen()) return;
      audio.unlock();
      platform.gameplayStart();
      beginStirMode();
      isAutoStirring = true;
      prevStickU = stickU;
      prevStickV = stickV;
    },
    onStirRelease: () => {
      if (!isAutoStirring) return;
      isAutoStirring = false;
      audio.updateStir(0);
      if (game.mixProgress < 1 && !isStickLifting) {
        vesselRig.hideStirStickImmediate();
        setCamera('pour');
        syncUi();
      }
    },
    onReset: () => {
      if (isStickLifting || resultSheet.isOpen()) return;
      stopPour();
      isAutoStirring = false;
      isDraggingStir = false;
      audio.updateStir(0);
      game.resetCupToBase();
      syncVesselToBase();
      setCamera('pour');
      syncUi();
    },
    onToggleSpeed: () => {
      game.togglePourSpeed();
      syncUi();
    },
    onPeekMemory: () => {
      if (game.triggerMemoryPeek()) {
        syncUi();
      }
    },
    onOpenDrawer: (tab) => {
      stopPour();
      isAutoStirring = false;
      isDraggingStir = false;
      audio.updateStir(0);
      platform.gameplayStop();
      drawer.open(tab);
    },
    onToggleMute: () => {
      platform.setMuted(!platform.isMuted());
    },
  });

  resultSheet = new ResultSheet(appRoot, audio, {
    onTweakBatch: () => {
      game.mixProgress = 0;
      setCamera('pour');
      syncUi();
    },
    onRetryLevel: () => {
      if (game.mode === 'daily') {
        game.startDailyChallenge(game.dailySlot);
      } else {
        game.startCampaignLevel(game.levelIndex, true);
      }
      loadActiveLevelIntoScene();
    },
    onNextStage: () => {
      game.advanceToNextStage();
      loadActiveLevelIntoScene();
    },
    onNextLevel: () => {
      void handleNextLevelAction();
    },
    onSaveDailyCard: () => {
      const daily = game.getOrCreateTodayDaily();
      const levels = game.dailyLevels;
      void downloadWashiShareCard({
        kind: 'daily',
        daily,
        titles: [
          levels[0]?.title ?? 'Color 1',
          levels[1]?.title ?? 'Color 2',
          levels[2]?.title ?? 'Color 3',
        ],
        streak: game.save.dailyStreak,
      });
    },
  });

  drawer = new DrawerController(appRoot, game, {
    onSelectCampaignLevel: (idx) => {
      game.startCampaignLevel(idx);
      loadActiveLevelIntoScene();
      platform.gameplayStart();
    },
    onStartDaily: (slot) => {
      game.startDailyChallenge(slot);
      loadActiveLevelIntoScene();
      platform.gameplayStart();
    },
    onSelectVessel: (skin: VesselSkinId) => {
      if (game.setSelectedSkin(skin)) {
        void vesselRig.setVesselSkin(skin);
      }
    },
    onClose: () => {
      platform.gameplayStart();
    },
  });

  platform.onMuteChange((muted) => {
    audio.setMuted(muted);
    hud.updateMuteIcon();
  });

  const unlockOnce = (): void => {
    audio.unlock();
    platform.gameplayStart();
    window.removeEventListener('pointerdown', unlockOnce);
    window.removeEventListener('keydown', unlockOnce);
  };
  window.addEventListener('pointerdown', unlockOnce, { passive: true });
  window.addEventListener('keydown', unlockOnce, { passive: true });

  // Initialize WebGL2 FluidSim + Three.js SceneManager + VesselRig
  fluid = new FluidSim();
  sceneManager = new SceneManager({
    container: hud.canvasHost,
    pixelRatio: getSafePixelRatio(),
  });
  vesselRig = new VesselRig(sceneManager.scene, fluid);

  await vesselRig.loadAssets();
  await vesselRig.setVesselSkin(game.save.selectedSkin);

  platform.track('session_start', {
    deviceType: platform.getDeviceType(),
    viewport: `${window.innerWidth}x${window.innerHeight}`,
    skin: game.save.selectedSkin,
  });

  // Land directly in playable Lv 1 (or player's saved level) with zero title/modal gate
  game.startCampaignLevel(game.levelIndex);
  loadActiveLevelIntoScene();

  // Bind 3D Bowl Pointer Raycast Stirring
  const pointerToNdc = (e: PointerEvent): [number, number] => {
    const rect = hud.canvasHost.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    return [nx, ny];
  };

  hud.canvasHost.addEventListener('pointerdown', (e) => {
    if (
      game.getTotalMl() < 0.2 ||
      isStickLifting ||
      resultSheet.isOpen() ||
      drawer.isOpen() ||
      game.rushExpired
    ) {
      return;
    }
    const [nx, ny] = pointerToNdc(e);
    const hit = vesselRig.raycastLiquidUv(nx, ny, sceneManager.camera);
    if (!hit) return;

    audio.unlock();
    beginStirMode();
    isDraggingStir = true;
    isAutoStirring = false;
    stickU = hit.u;
    stickV = hit.v;
    prevStickU = hit.u;
    prevStickV = hit.v;
    vesselRig.setStirStickUv(hit.u, hit.v, true);
    hud.canvasHost.classList.add('is-stirring');
    hud.canvasHost.setPointerCapture(e.pointerId);
  });

  hud.canvasHost.addEventListener('pointermove', (e) => {
    if (!isDraggingStir) return;
    const [nx, ny] = pointerToNdc(e);
    const hit = vesselRig.raycastLiquidUv(nx, ny, sceneManager.camera);
    if (!hit) return;
    stickU = hit.u;
    stickV = hit.v;
    vesselRig.setStirStickUv(hit.u, hit.v, true);
  });

  const endDragStir = (): void => {
    if (!isDraggingStir) return;
    isDraggingStir = false;
    hud.canvasHost.classList.remove('is-stirring');
    audio.updateStir(0);
    if (game.mixProgress < 1 && !isStickLifting) {
      vesselRig.hideStirStickImmediate();
      setCamera('pour');
      syncUi();
    }
  };
  hud.canvasHost.addEventListener('pointerup', endDragStir);
  hud.canvasHost.addEventListener('pointercancel', endDragStir);

  // Desktop Keyboard Bindings: 1-5 Pour/Tap, Space Stir, F Fine/Normal, M Mute, Esc Drawer
  const KEY_TO_PIGMENT: Readonly<Record<string, PigmentKey>> = {
    '1': 'red',
    '2': 'yellow',
    '3': 'blue',
    '4': 'white',
    '5': 'black',
  };

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (e.key === 'm' || e.key === 'M' || e.code === 'KeyM') {
      platform.setMuted(!platform.isMuted());
      return;
    }
    if (e.key === 'Escape' && drawer.isOpen()) {
      drawer.close();
      return;
    }
    if (drawer.isOpen()) return;

    const pigment = KEY_TO_PIGMENT[e.key];
    if (pigment) {
      if (game.getCurrentLevel().type === 'drop_budget') {
        handleDropTap(pigment);
      } else {
        startPour(pigment);
      }
      return;
    }
    if (e.code === 'Space') {
      e.preventDefault();
      if (game.getTotalMl() >= 0.2 && !isStickLifting && !resultSheet.isOpen()) {
        beginStirMode();
        isAutoStirring = true;
      }
      return;
    }
    if (e.key === 'f' || e.key === 'F' || e.code === 'KeyF') {
      if (game.getCurrentLevel().type !== 'drop_budget') {
        game.togglePourSpeed();
        syncUi();
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    const pigment = KEY_TO_PIGMENT[e.key];
    if (pigment) {
      stopPour(pigment);
      return;
    }
    if (e.code === 'Space' && isAutoStirring) {
      isAutoStirring = false;
      audio.updateStir(0);
      if (game.mixProgress < 1 && !isStickLifting) {
        vesselRig.hideStirStickImmediate();
        setCamera('pour');
        syncUi();
      }
    }
  });

  // Main frame-rate independent simulation & render tick
  let timerUiAccum = 0;
  runtime.addTickListener((dt) => {
    // 0. Timers (Flash Memory curtain & Boss Rush countdown, strictly dt-driven)
    const { rushJustExpired, memoryChanged } = game.tickTimers(
      dt,
      resultSheet.isOpen() || drawer.isOpen() || isBloomPlaying
    );
    timerUiAccum += dt;
    if (
      memoryChanged ||
      (timerUiAccum >= 0.1 &&
        (game.memoryPhase === 'showing' ||
          game.memoryPhase === 'peeking' ||
          game.getCurrentLevel().type === 'boss_rush'))
    ) {
      timerUiAccum = 0;
      syncUi();
    }
    if (rushJustExpired) {
      stopPour();
      isAutoStirring = false;
      isDraggingStir = false;
      audio.updateStir(0);
      vesselRig.hideStirStickImmediate();
      const evalRes = game.evaluateCurrentMix();
      setCamera('reveal');
      resultSheet.show(evalRes, game);
      syncUi();
    }

    // 1. Continuous Pouring (Normal 4.4 ml/s vs Fine 2.1 ml/s, strictly dt-integrated)
    if (activePourKey) {
      const key = activePourKey;
      hud.notifyPourElapsed(dt);
      const mlDelta = game.getPourRateMlPerSec() * dt;
      splatAccumulator += dt;
      const shouldSplat = splatAccumulator >= SPLAT_INTERVAL_SEC;
      if (shouldSplat) {
        splatAccumulator = 0;
      }
      depositPigment(key, mlDelta, shouldSplat);
    }

    // 2. Stirring (Auto-orbit or Raycast pointer drag, strictly dt-scaled)
    const lvl = game.getCurrentLevel();
    const speedBoost = lvl.type === 'boss_rush' ? 1.35 : 1.0;

    if (isAutoStirring) {
      prevStickU = stickU;
      prevStickV = stickV;
      autoAngle += dt * 5.8 * speedBoost;
      const orbitR = 0.22 + Math.sin(autoAngle * 0.45) * 0.07;
      stickU = 0.5 + Math.cos(autoAngle) * orbitR;
      stickV = 0.5 + Math.sin(autoAngle) * orbitR;
      vesselRig.setStirStickUv(stickU, stickV, true);

      game.mixProgress = Math.min(1, game.mixProgress + dt * 0.6 * speedBoost);
      audio.updateStir(0.76);

      const converge =
        game.mixProgress < 0.45
          ? 0.008
          : 0.025 + (game.mixProgress - 0.45) * 0.14;
      fluid.stepSwirl({
        stickX: stickU,
        stickY: stickV,
        velX: (stickU - prevStickU) * 1.5,
        velY: (stickV - prevStickV) * 1.5,
        strength: 0.095 * (dt * 60),
        targetRgb: game.mixedRgb,
        converge: converge * (dt * 60) * speedBoost,
        diffuse: game.mixProgress < 0.45 ? 0.04 : 0.14,
      });

      syncUi();
      if (game.mixProgress >= 1) {
        evaluateAfterStir();
      }
    } else if (isDraggingStir) {
      const vx = stickU - prevStickU;
      const vy = stickV - prevStickV;
      const dist = Math.hypot(vx, vy);
      prevStickU = stickU;
      prevStickV = stickV;

      const safeDt = Math.max(dt, 0.004);
      const speedPerSec = dist / safeDt;

      // Frame-rate independent threshold (velocity-based, identical at 60Hz and 144Hz+)
      if (speedPerSec > 0.072) {
        const dtScale = Math.min(2.0, dt * 60);
        game.mixProgress = Math.min(1, game.mixProgress + dist * 0.56 * speedBoost);
        audio.updateStir(Math.min(1, speedPerSec * 0.45));

        const converge =
          game.mixProgress < 0.45
            ? 0.01
            : 0.04 + (game.mixProgress - 0.45) * 0.16;
        fluid.stepSwirl({
          stickX: stickU,
          stickY: stickV,
          velX: vx * 1.9,
          velY: vy * 1.9,
          strength: Math.min(0.11, dist * 1.7),
          targetRgb: game.mixedRgb,
          converge: Math.min(0.45, converge * dtScale * speedBoost),
          diffuse: Math.min(0.35, (game.mixProgress < 0.45 ? 0.04 : 0.12) * dtScale),
        });

        syncUi();
        if (game.mixProgress >= 1) {
          evaluateAfterStir();
        }
      } else {
        audio.updateStir(0);
      }
    }

    // 3. Render WebGL2 FluidSim -> on-demand CanvasTexture upload -> Three.js render
    const fluidUpdated = fluid.render(dt, isAutoStirring || isDraggingStir);
    vesselRig.update(dt, fluidUpdated);
    sceneManager.update(dt);
    sceneManager.render();
  });

  runtime.start();
  platform.loadingStop();
}

void bootstrap();
