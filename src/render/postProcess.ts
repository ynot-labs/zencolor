import * as THREE from 'three';

/**
 * Configure Three.js WebGLRenderer with Khronos PBR Neutral tone mapping
 * (`THREE.NeutralToneMapping`) so vivid pigments, ceramic glazes, brushed brass,
 * and glass render with zero ACES desaturation or grey wash.
 */
export function configureRenderer(
  renderer: THREE.WebGLRenderer,
  pixelRatio: number
): void {
  renderer.setPixelRatio(pixelRatio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
}

/**
 * Generates a high-contrast Kyoto Gallery / Studio Softbox HDRI environment map
 * via PMREMGenerator.
 *
 * Dark studio surrounds contrasted with crisp high-luminance light strips are
 * essential for authentic brushed brass reflections, clear borosilicate glass
 * tube highlights, and luminous ceramic clearcoat glaze.
 */
export function createWarmStudioEnvironment(
  renderer: THREE.WebGLRenderer
): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  // Deep warm charcoal studio surround gives metallic brass & glass crisp dark-to-bright contrast
  envScene.background = new THREE.Color('#2b2520');

  const addPanel = (
    w: number,
    h: number,
    color: [number, number, number],
    pos: [number, number, number],
    rot: [number, number, number]
  ): { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial } => {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color[0], color[1], color[2]),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.rotation.set(rot[0], rot[1], rot[2]);
    envScene.add(mesh);
    return { mesh, mat };
  };

  const panels = [
    // Primary overhead Kyoto silk softbox (bright crisp specular reflection on glaze & brass)
    addPanel(5.2, 2.2, [4.6, 4.35, 3.95], [-1.0, 4.4, 1.2], [Math.PI / 2, 0, 0.15]),
    // Left vertical shoji window strip (creates razor-sharp vertical reflections down glass tubes!)
    addPanel(1.6, 5.2, [4.0, 3.8, 3.45], [-4.5, 2.1, 1.8], [0, Math.PI / 2.4, 0]),
    // Right thin studio accent strip (gives brass end-caps and glass tubes a gleaming second edge!)
    addPanel(0.9, 4.6, [3.2, 2.95, 2.55], [4.6, 2.0, 1.1], [0, -Math.PI / 2.3, 0]),
    // Subtle warm back kicker strip for vessel rim separation
    addPanel(4.2, 1.2, [2.1, 1.98, 1.82], [0, 3.2, -4.4], [0.25, 0, 0]),
    // Warm hinoki table bounce underneath (keeps brass undersides warm instead of black)
    addPanel(14, 14, [0.58, 0.50, 0.40], [0, -2.2, 0], [-Math.PI / 2, 0, 0]),
  ];

  const renderTarget = pmrem.fromScene(envScene, 0.025);

  for (const p of panels) {
    p.mesh.geometry.dispose();
    p.mat.dispose();
  }
  pmrem.dispose();

  return renderTarget.texture;
}
