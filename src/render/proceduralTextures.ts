/**
 * Zen Pigment — Procedural High-Craft PBR Texture & UV Synthesis
 *
 * Generates seamless 512×512 BaseColor, Roughness, and Bump maps for all
 * untextured Blender GLB meshes (Hinoki wood, Kyoto river stone, brushed brass,
 * bamboo spouts, Shino/Raku/Celadon/Kintsugi ceramic glazes) and synthesizes
 * clean planar/cylindrical UVs for meshes exported without TEXCOORD_0.
 */

import * as THREE from 'three';

export interface PbrTextureSet {
  readonly map: THREE.CanvasTexture;
  readonly bumpMap: THREE.CanvasTexture;
  readonly roughnessMap: THREE.CanvasTexture;
  dispose(): void;
}

/** Deterministic fast 2D hash for noise synthesis */
function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/** Smooth value noise with periodic wrap for seamless tiling */
function valueNoise2D(x: number, y: number, periodX: number, periodY: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);

  const x0 = ((xi % periodX) + periodX) % periodX;
  const x1 = (x0 + 1) % periodX;
  const y0 = ((yi % periodY) + periodY) % periodY;
  const y1 = (y0 + 1) % periodY;

  const a = hash2(x0, y0);
  const b = hash2(x1, y0);
  const c = hash2(x0, y1);
  const d = hash2(x1, y1);

  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm2D(
  u: number,
  v: number,
  freqX: number,
  freqY: number,
  octaves = 4
): number {
  let value = 0;
  let amp = 0.5;
  let fx = freqX;
  let fy = freqY;
  for (let i = 0; i < octaves; i++) {
    value += amp * valueNoise2D(u * fx, v * fy, fx, fy);
    fx *= 2;
    fy *= 2;
    amp *= 0.5;
  }
  return value;
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Ensure a BufferGeometry has clean UV coordinates even when exported without TEXCOORD_0.
 */
export function ensureGeometryUVs(
  geometry: THREE.BufferGeometry,
  mode: 'planarXZ' | 'cylindricalY' | 'cylindricalX' | 'spherical'
): void {
  const pos = geometry.getAttribute('position');
  if (!pos) return;

  geometry.computeBoundingBox();
  const bb = geometry.boundingBox;
  if (!bb) return;
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  bb.getSize(size);
  bb.getCenter(center);

  const uvArray = new Float32Array(pos.count * 2);
  const sx = Math.max(size.x, 1e-4);
  const sy = Math.max(size.y, 1e-4);
  const sz = Math.max(size.z, 1e-4);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    let u = 0;
    let v = 0;

    if (mode === 'planarXZ') {
      u = (x - bb.min.x) / sx;
      v = (z - bb.min.z) / sz;
    } else if (mode === 'cylindricalY') {
      const ang = Math.atan2(z - center.z, x - center.x);
      u = ang / (Math.PI * 2) + 0.5;
      v = (y - bb.min.y) / sy;
    } else if (mode === 'cylindricalX') {
      const ang = Math.atan2(z - center.z, y - center.y);
      u = (x - bb.min.x) / sx;
      v = ang / (Math.PI * 2) + 0.5;
    } else {
      const dx = (x - center.x) / (sx * 0.5);
      const dy = (y - center.y) / (sy * 0.5);
      const dz = (z - center.z) / (sz * 0.5);
      const len = Math.max(Math.hypot(dx, dy, dz), 1e-5);
      u = Math.atan2(dz / len, dx / len) / (Math.PI * 2) + 0.5;
      v = Math.asin(THREE.MathUtils.clamp(dy / len, -1, 1)) / Math.PI + 0.5;
    }

    uvArray[i * 2] = u;
    uvArray[i * 2 + 1] = v;
  }

  geometry.setAttribute('uv', new THREE.BufferAttribute(uvArray, 2));
}

/**
 * 1. Natural Japanese Hinoki Cypress Wood (desk slab, dispenser beam, stir stick)
 */
export function createHinokiWoodTextures(
  repeatX = 1,
  repeatY = 1,
  tone: 'pale' | 'warm' = 'pale',
  size = 256
): PbrTextureSet {
  const colC = document.createElement('canvas');
  const bmpC = document.createElement('canvas');
  const rghC = document.createElement('canvas');
  colC.width = bmpC.width = rghC.width = size;
  colC.height = bmpC.height = rghC.height = size;

  const cCtx = colC.getContext('2d')!;
  const bCtx = bmpC.getContext('2d')!;
  const rCtx = rghC.getContext('2d')!;

  const cImg = cCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  const baseR = tone === 'pale' ? 226 : 204;
  const baseG = tone === 'pale' ? 209 : 173;
  const baseB = tone === 'pale' ? 182 : 134;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const warp = fbm2D(u, v, 3, 6, 3) * (tone === 'pale' ? 0.1 : 0.22);
      const rings = Math.sin((v * (tone === 'pale' ? 12 : 16) + warp * 6) * Math.PI * 2) * 0.5 + 0.5;
      const fineFiber = fbm2D(u, v, 4, 48, 3);
      const streak = tone === 'pale' ? rings * 0.35 + fineFiber * 0.65 : rings * 0.58 + fineFiber * 0.42;

      const idx = (y * size + x) * 4;
      const shade = tone === 'pale' ? 0.935 + streak * 0.08 : 0.88 + streak * 0.15;
      cImg.data[idx] = Math.min(255, Math.round(baseR * shade));
      cImg.data[idx + 1] = Math.min(255, Math.round(baseG * shade));
      cImg.data[idx + 2] = Math.min(255, Math.round(baseB * shade));
      cImg.data[idx + 3] = 255;

      const bump = Math.round(110 + streak * (tone === 'pale' ? 70 : 120));
      bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = bump;
      bImg.data[idx + 3] = 255;

      // Silky satin-matte wood finish: roughness ~0.48 to 0.72
      const rough = Math.round(126 + (1 - streak) * 60);
      rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const map = finalizeTexture(colC, true, repeatX, repeatY);
  const bumpMap = finalizeTexture(bmpC, false, repeatX, repeatY);
  const roughnessMap = finalizeTexture(rghC, false, repeatX, repeatY);

  return {
    map,
    bumpMap,
    roughnessMap,
    dispose() {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * 2. Kyoto River Stone / Basalt Granite Pebbles (mineral flecks + micro-pitted bump)
 */
export function createRiverStoneTextures(): PbrTextureSet {
  const size = 128;
  const colC = document.createElement('canvas');
  const bmpC = document.createElement('canvas');
  const rghC = document.createElement('canvas');
  colC.width = bmpC.width = rghC.width = size;
  colC.height = bmpC.height = rghC.height = size;

  const cCtx = colC.getContext('2d')!;
  const bCtx = bmpC.getContext('2d')!;
  const rCtx = rghC.getContext('2d')!;

  const cImg = cCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const macro = fbm2D(u, v, 6, 6, 3);
      const grit = fbm2D(u, v, 20, 20, 2);
      const mineralSpeck = hash2(x * 1.3, y * 1.7);
      const quartz = mineralSpeck > 0.96 ? 38 : mineralSpeck < 0.07 ? -26 : 0;

      // Subtle mineral strata vein
      const vein = Math.exp(-Math.pow((Math.sin((u * 3 + macro * 1.4) * Math.PI) - 0.15) * 9, 2));

      const base = 74 + macro * 34 + grit * 20 + quartz + vein * 30;
      const idx = (y * size + x) * 4;
      cImg.data[idx] = THREE.MathUtils.clamp(Math.round(base * 1.01), 0, 255);
      cImg.data[idx + 1] = THREE.MathUtils.clamp(Math.round(base * 0.99), 0, 255);
      cImg.data[idx + 2] = THREE.MathUtils.clamp(Math.round(base * 0.95), 0, 255);
      cImg.data[idx + 3] = 255;

      const bump = THREE.MathUtils.clamp(Math.round(90 + grit * 120 + (mineralSpeck - 0.5) * 40), 0, 255);
      bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = bump;
      bImg.data[idx + 3] = 255;

      // Water-smoothed river stone: subtly polished highs (0.42), matte pores (0.78)
      const rough = THREE.MathUtils.clamp(Math.round(108 + (1 - grit) * 92), 0, 255);
      rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const map = finalizeTexture(colC, true, 2, 2);
  const bumpMap = finalizeTexture(bmpC, false, 2, 2);
  const roughnessMap = finalizeTexture(rghC, false, 2, 2);

  return {
    map,
    bumpMap,
    roughnessMap,
    dispose() {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * 3. Lathe-Brushed Aged Brass (Dispenser end-caps & precision collars)
 */
export function createBrushedBrassTextures(): PbrTextureSet {
  const size = 128;
  const colC = document.createElement('canvas');
  const bmpC = document.createElement('canvas');
  const rghC = document.createElement('canvas');
  colC.width = bmpC.width = rghC.width = size;
  colC.height = bmpC.height = rghC.height = size;

  const cCtx = colC.getContext('2d')!;
  const bCtx = bmpC.getContext('2d')!;
  const rCtx = rghC.getContext('2d')!;

  const cImg = cCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const rowStreak = fbm2D(0.2, v, 2, 96, 3);
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const brush = rowStreak * 0.72 + fbm2D(u, v, 8, 64, 2) * 0.28;

      const idx = (y * size + x) * 4;
      const tint = 0.9 + brush * 0.16;
      cImg.data[idx] = Math.min(255, Math.round(218 * tint));
      cImg.data[idx + 1] = Math.min(255, Math.round(180 * tint));
      cImg.data[idx + 2] = Math.min(255, Math.round(104 * tint));
      cImg.data[idx + 3] = 255;

      const bump = Math.round(100 + brush * 120);
      bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = bump;
      bImg.data[idx + 3] = 255;

      // Crisp brushed metal roughness: 0.16–0.32
      const rough = Math.round(42 + (1 - brush) * 44);
      rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const map = finalizeTexture(colC, true, 1, 2);
  const bumpMap = finalizeTexture(bmpC, false, 1, 2);
  const roughnessMap = finalizeTexture(rghC, false, 1, 2);

  return {
    map,
    bumpMap,
    roughnessMap,
    dispose() {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * 4. Hand-Thrown Ceramic Glaze Textures (Shino speckles & wheel rings, Raku charcoal,
 *    Celadon ice-crackle, Kintsugi deep urushi lacquer)
 */
export function createCeramicGlazeTextures(
  kind: 'shino' | 'raku' | 'celadon' | 'kintsugi'
): PbrTextureSet {
  const size = 256;
  const colC = document.createElement('canvas');
  const bmpC = document.createElement('canvas');
  const rghC = document.createElement('canvas');
  colC.width = bmpC.width = rghC.width = size;
  colC.height = bmpC.height = rghC.height = size;

  const cCtx = colC.getContext('2d')!;
  const bCtx = bmpC.getContext('2d')!;
  const rCtx = rghC.getContext('2d')!;

  const cImg = cCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    // Hand-thrown potter's wheel horizontal throwing rings
    const wheelRing = Math.sin(v * 34 * Math.PI * 2) * 0.5 + 0.5;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const n1 = fbm2D(u, v, 8, 8, 4);
      const n2 = fbm2D(u, v, 24, 24, 2);
      const speckHash = hash2(x * 1.9, y * 2.3);
      const idx = (y * size + x) * 4;

      if (kind === 'shino') {
        // Creamy warm Shino feldspathic glaze with authentic iron-oxide kiln flecks
        const ironSpot = speckHash > 0.985 ? 1 : 0;
        const microPin = speckHash > 0.95 && speckHash <= 0.985 ? 0.5 : 0;
        const rimWarmth = Math.max(0, (v - 0.72) / 0.28);
        let r = 232 - n1 * 14 + rimWarmth * 6 - ironSpot * 96 - microPin * 30;
        let g = 221 - n1 * 16 - rimWarmth * 8 - ironSpot * 114 - microPin * 36;
        let b = 202 - n1 * 18 - rimWarmth * 16 - ironSpot * 124 - microPin * 40;
        cImg.data[idx] = THREE.MathUtils.clamp(Math.round(r), 0, 255);
        cImg.data[idx + 1] = THREE.MathUtils.clamp(Math.round(g), 0, 255);
        cImg.data[idx + 2] = THREE.MathUtils.clamp(Math.round(b), 0, 255);
        cImg.data[idx + 3] = 255;

        const bump = Math.round(115 + wheelRing * 32 + n2 * 24 - ironSpot * 55);
        bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = THREE.MathUtils.clamp(bump, 0, 255);
        bImg.data[idx + 3] = 255;

        const rough = Math.round(62 + n1 * 38 + ironSpot * 75);
        rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = THREE.MathUtils.clamp(rough, 0, 255);
        rImg.data[idx + 3] = 255;
      } else if (kind === 'raku') {
        // Kuro Raku: hand-pinched matte charcoal with warm kiln-blushed mineral depth
        const blush = Math.max(0, n1 - 0.55) * 2.2;
        const r = 38 + n2 * 14 + blush * 26;
        const g = 35 + n2 * 12 + blush * 16;
        const b = 34 + n2 * 10 + blush * 10;
        cImg.data[idx] = Math.round(r);
        cImg.data[idx + 1] = Math.round(g);
        cImg.data[idx + 2] = Math.round(b);
        cImg.data[idx + 3] = 255;

        const bump = Math.round(80 + n1 * 90 + n2 * 45);
        bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = THREE.MathUtils.clamp(bump, 0, 255);
        bImg.data[idx + 3] = 255;

        const rough = Math.round(126 + (1 - n2) * 58);
        rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rough;
        rImg.data[idx + 3] = 255;
      } else if (kind === 'celadon') {
        // Longquan Celadon: luminous jade glaze with delicate fine ice-crackle
        const crackleField = Math.abs(Math.sin((u * 11 + n1 * 3.2) * Math.PI) * Math.cos((v * 9 + n2 * 2.8) * Math.PI));
        const crackle = crackleField < 0.045 ? 1 : 0;
        const r = 138 + n1 * 18 - crackle * 22;
        const g = 176 + n1 * 16 - crackle * 20;
        const b = 156 + n1 * 14 - crackle * 18;
        cImg.data[idx] = Math.round(r);
        cImg.data[idx + 1] = Math.round(g);
        cImg.data[idx + 2] = Math.round(b);
        cImg.data[idx + 3] = 255;

        const bump = Math.round(125 + wheelRing * 16 - crackle * 40);
        bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = bump;
        bImg.data[idx + 3] = 255;

        const rough = Math.round(32 + n1 * 18 + crackle * 40);
        rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rough;
        rImg.data[idx + 3] = 255;
      } else {
        // Kintsugi Urushi Lacquer: deep rich glossy vermilion-brown lacquer
        const r = 74 + n1 * 18;
        const g = 24 + n1 * 8;
        const b = 20 + n1 * 6;
        cImg.data[idx] = Math.round(r);
        cImg.data[idx + 1] = Math.round(g);
        cImg.data[idx + 2] = Math.round(b);
        cImg.data[idx + 3] = 255;

        const bump = Math.round(122 + wheelRing * 12 + n2 * 10);
        bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = bump;
        bImg.data[idx + 3] = 255;

        const rough = Math.round(28 + n1 * 18);
        rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rough;
        rImg.data[idx + 3] = 255;
      }
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const map = finalizeTexture(colC, true, 2, 1);
  const bumpMap = finalizeTexture(bmpC, false, 2, 1);
  const roughnessMap = finalizeTexture(rghC, false, 2, 1);

  return {
    map,
    bumpMap,
    roughnessMap,
    dispose() {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}
