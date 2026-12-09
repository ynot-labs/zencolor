import * as THREE from 'three';
import { configureRenderer, createWarmStudioEnvironment } from './postProcess.ts';

export type CameraMode = 'pour' | 'stir' | 'reveal';

interface CameraPreset {
  readonly elevationDeg: number;
  readonly azimuthDeg: number;
  readonly distance: number;
  readonly targetY: number;
}

/**
 * 3-state sculptural camera presets (Doc 01 §4.3, Doc 03 §4.2):
 * - pour:   35° elevation showing hinoki dispenser rack, 5 streams, ceramic glaze & desk
 * - stir:   78° near-top-down closeup maximizing WebGL2 marble swirl & stir stick
 * - reveal: 35° sculptural hero framing showcasing finished glossy paint inside the bowl
 */
const CAMERA_PRESETS: Readonly<Record<CameraMode, CameraPreset>> = {
  pour: {
    elevationDeg: 35,
    azimuthDeg: 0,
    distance: 0.56,
    targetY: 0.115,
  },
  stir: {
    elevationDeg: 78,
    azimuthDeg: 0,
    distance: 0.38,
    targetY: 0.062,
  },
  reveal: {
    elevationDeg: 35,
    azimuthDeg: 4,
    distance: 0.47,
    targetY: 0.068,
  },
};

export interface SceneManagerOptions {
  readonly container: HTMLElement;
  readonly pixelRatio: number;
}

/**
 * Generates an organic soft bamboo/pine frond silhouette texture for Komorebi (木漏れ日)
 * dappled afternoon sunlight across the hinoki desk (Doc 03 §4.1).
 * Strictly organic leaf silhouettes — never radial sunburst rays.
 */
function createKomorebiTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    ctx.filter = 'blur(12px)';
    ctx.fillStyle = '#24211C';

    // Graceful diagonal bamboo twigs & soft lance-shaped leaves entering from upper-left
    const drawLeaf = (
      x: number,
      y: number,
      len: number,
      wid: number,
      angle: number,
      alpha: number
    ): void => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(len * 0.45, -wid, len, 0);
      ctx.quadraticCurveTo(len * 0.45, wid, 0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    // Branch 1 (upper-left canopy)
    drawLeaf(30, 50, 210, 26, 0.35, 0.85);
    drawLeaf(70, 95, 195, 22, 0.62, 0.78);
    drawLeaf(115, 40, 220, 24, 0.18, 0.72);
    drawLeaf(15, 130, 185, 22, 0.82, 0.65);

    // Branch 2 (mid-right soft cluster)
    drawLeaf(290, 25, 200, 22, 0.55, 0.68);
    drawLeaf(325, 78, 175, 20, 0.88, 0.62);
    drawLeaf(245, 70, 185, 21, 0.42, 0.58);

    // Branch 3 (lower-right subtle edge fronds)
    drawLeaf(340, 310, 170, 20, 0.28, 0.55);
    drawLeaf(370, 360, 160, 19, 0.52, 0.48);

    // Subtle twig stems
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#24211C';
    ctx.beginPath();
    ctx.moveTo(-10, 20);
    ctx.quadraticCurveTo(110, 80, 250, 135);
    ctx.moveTo(260, -10);
    ctx.quadraticCurveTo(335, 80, 440, 145);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

export class SceneManager {
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;

  private readonly container: HTMLElement;
  private readonly envMap: THREE.Texture;
  private readonly komorebiMesh: THREE.Mesh;
  private readonly komorebiTex: THREE.CanvasTexture;
  private readonly resizeObserver: ResizeObserver;

  private mode: CameraMode = 'pour';
  private currentPos = new THREE.Vector3();
  private currentTarget = new THREE.Vector3();
  private desiredPos = new THREE.Vector3();
  private desiredTarget = new THREE.Vector3();
  private elapsed = 0;
  private aspect = 16 / 9;

  constructor({ container, pixelRatio }: SceneManagerOptions) {
    this.container = container;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#f4eee3');

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.aspect = width / height;

    this.camera = new THREE.PerspectiveCamera(34, this.aspect, 0.04, 10);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    const isSoftwareGpu = this.detectSoftwareRenderer();
    configureRenderer(this.renderer, isSoftwareGpu ? 1 : pixelRatio);
    this.renderer.setSize(width, height, false);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // High-contrast studio softbox HDRI for authentic brushed brass, clear glass & ceramic glaze
    this.envMap = createWarmStudioEnvironment(this.renderer);
    this.scene.environment = this.envMap;
    this.scene.environmentIntensity = 1.0;

    this.setupLights(isSoftwareGpu ? 512 : 1024);

    // Komorebi dappled bamboo shadow overlay floating subtly above the hinoki desk
    this.komorebiTex = createKomorebiTexture();
    const komorebiMat = new THREE.MeshBasicMaterial({
      map: this.komorebiTex,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
      color: new THREE.Color('#2c241b'),
    });
    this.komorebiMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.18, 0.84),
      komorebiMat
    );
    this.komorebiMesh.rotation.x = -Math.PI / 2;
    this.komorebiMesh.position.set(0, 0.0018, 0);
    this.komorebiMesh.renderOrder = 2;
    this.scene.add(this.komorebiMesh);

    // Snap camera immediately to initial Pour state
    this.computeCameraGoal('pour', this.currentPos, this.currentTarget);
    this.desiredPos.copy(this.currentPos);
    this.desiredTarget.copy(this.currentTarget);
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentTarget);

    this.resizeObserver = new ResizeObserver(() => {
      this.handleResize();
    });
    this.resizeObserver.observe(container);
  }

  public getCameraMode(): CameraMode {
    return this.mode;
  }

  public setCameraMode(mode: CameraMode): void {
    this.mode = mode;
    this.computeCameraGoal(mode, this.desiredPos, this.desiredTarget);
  }

  /**
   * Frame-rate independent update for 3-state camera damping (`lerpFactor ≈ 6 * dt`)
   * and Komorebi bamboo shadow drift.
   */
  public update(dt: number): void {
    this.elapsed += dt;

    // Exponential damping equivalent to Doc 03 §4.2 lerpFactor = 6 * dt (stable at 60-165Hz)
    const damp = 1 - Math.exp(-6.2 * dt);
    this.currentPos.lerp(this.desiredPos, damp);
    this.currentTarget.lerp(this.desiredTarget, damp);

    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentTarget);

    // Gentle afternoon Kyoto breeze swaying the Komorebi bamboo leaf shadows
    this.komorebiMesh.position.x =
      Math.sin(this.elapsed * 0.42) * 0.022 + Math.sin(this.elapsed * 0.19) * 0.01;
    this.komorebiMesh.position.z =
      Math.cos(this.elapsed * 0.31) * 0.014;
    this.komorebiMesh.rotation.z = Math.sin(this.elapsed * 0.27) * 0.028;
  }

  public render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  public handleResize(): void {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.aspect = width / height;
    this.camera.aspect = this.aspect;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    this.computeCameraGoal(this.mode, this.desiredPos, this.desiredTarget);
  }

  public dispose(): void {
    this.resizeObserver.disconnect();
    this.komorebiMesh.geometry.dispose();
    (this.komorebiMesh.material as THREE.Material).dispose();
    this.komorebiTex.dispose();
    this.envMap.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  private detectSoftwareRenderer(): boolean {
    try {
      const gl = this.renderer.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) {
        const name = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) ?? '');
        if (/swiftshader|llvmpipe|software|mesa offscreen/i.test(name)) {
          return true;
        }
      }
    } catch {
      // ignore extension lookup issues
    }
    return false;
  }

  private setupLights(shadowMapSize: number): void {
    // Controlled hemisphere fill so shadowed recesses stay rich and never wash out grey
    const hemi = new THREE.HemisphereLight('#fffaf0', '#9c866d', 0.34);
    this.scene.add(hemi);

    // Key Light: Crisp warm Kyoto afternoon sunlight from upper-left 45°
    const keyLight = new THREE.DirectionalLight('#fff5e4', 1.75);
    keyLight.position.set(-0.65, 0.92, 0.65);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(shadowMapSize, shadowMapSize);
    keyLight.shadow.camera.near = 0.2;
    keyLight.shadow.camera.far = 2.6;
    const frustum = 0.42;
    keyLight.shadow.camera.left = -frustum;
    keyLight.shadow.camera.right = frustum;
    keyLight.shadow.camera.top = frustum;
    keyLight.shadow.camera.bottom = -frustum;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.008;
    this.scene.add(keyLight);

    // Crisp warm-white rim light to sculpt ceramic lip, glass tubes & brass caps
    const rimLight = new THREE.DirectionalLight('#fffdf8', 0.62);
    rimLight.position.set(0.6, 0.58, -0.78);
    this.scene.add(rimLight);
  }

  private computeCameraGoal(
    mode: CameraMode,
    outPos: THREE.Vector3,
    outTarget: THREE.Vector3
  ): void {
    const preset = CAMERA_PRESETS[mode];

    // Responsive distance scaling so portrait (9:16) and tight iframe aspect ratios
    // keep the entire bowl + both brushed-brass dispenser end-caps comfortably framed.
    const portraitBoost =
      this.aspect < 1.0
        ? Math.min(2.05, 0.92 / Math.max(this.aspect, 0.42))
        : 1.0;
    const wideTrim = this.aspect > 1.7 ? 0.96 : 1.0;
    const dist = preset.distance * portraitBoost * wideTrim;

    const elevRad = THREE.MathUtils.degToRad(preset.elevationDeg);
    const azimRad = THREE.MathUtils.degToRad(preset.azimuthDeg);

    const horiz = Math.cos(elevRad) * dist;
    const y = preset.targetY + Math.sin(elevRad) * dist;
    const x = Math.sin(azimRad) * horiz;
    const z = Math.cos(azimRad) * horiz;

    outPos.set(x, y, z);
    outTarget.set(0, preset.targetY, 0);
  }
}
