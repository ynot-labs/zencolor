import * as THREE from 'three';

/**
 * Configure Three.js WebGLRenderer with Wabi-Sabi studio filmic tone mapping
 * and Safari / 4GB RAM Chromebook safe pixel-ratio caps (Doc 01 §4.5, Doc 03 §4.1).
 */
export function configureRenderer(
  renderer: THREE.WebGLRenderer,
  pixelRatio: number
): void {
  renderer.setPixelRatio(pixelRatio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
}

/**
 * Generates a lightweight procedural warm Kyoto studio HDRI environment map
 * via PMREMGenerator (0 KB asset weight, instant boot).
 * Provides soft silk-diffuser reflections for Shino, Celadon, Kuro Raku,
 * Kintsugi metallic gold veins, and glossy wet acrylic paint.
 */
export function createWarmStudioEnvironment(
  renderer: THREE.WebGLRenderer
): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#ebe2d3');

  // Overhead warm silk softbox (primary glossy highlight on liquid & bowl rim)
  const overheadMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.4, 2.32, 2.15),
    side: THREE.DoubleSide,
  });
  const overhead = new THREE.Mesh(new THREE.PlaneGeometry(6, 5), overheadMat);
  overhead.position.set(-1.2, 4.5, 1.4);
  overhead.rotation.x = Math.PI / 2;
  envScene.add(overhead);

  // Left shoji-paper window diffuser (soft warm daylight fill)
  const shojiMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.9, 1.82, 1.66),
    side: THREE.DoubleSide,
  });
  const shojiLeft = new THREE.Mesh(new THREE.PlaneGeometry(5, 4), shojiMat);
  shojiLeft.position.set(-4.8, 2.2, 1.5);
  shojiLeft.rotation.y = Math.PI / 2;
  envScene.add(shojiLeft);

  // Right gentle warm bounce card (sculpts ceramic curvature & kintsugi gold edge)
  const bounceMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.15, 1.08, 0.96),
    side: THREE.DoubleSide,
  });
  const bounceRight = new THREE.Mesh(new THREE.PlaneGeometry(5, 3.5), bounceMat);
  bounceRight.position.set(4.8, 1.6, -0.5);
  bounceRight.rotation.y = -Math.PI / 2;
  envScene.add(bounceRight);

  // Warm hinoki table bounce underneath
  const floorMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.68, 0.61, 0.52),
    side: THREE.DoubleSide,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), floorMat);
  floor.position.set(0, -2.5, 0);
  floor.rotation.x = -Math.PI / 2;
  envScene.add(floor);

  const renderTarget = pmrem.fromScene(envScene, 0.04);

  // Clean up temporary studio box resources
  overhead.geometry.dispose();
  overheadMat.dispose();
  shojiLeft.geometry.dispose();
  shojiMat.dispose();
  bounceRight.geometry.dispose();
  bounceMat.dispose();
  floor.geometry.dispose();
  floorMat.dispose();
  pmrem.dispose();

  return renderTarget.texture;
}
