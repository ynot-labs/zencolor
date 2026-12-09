/**
 * Zen Pigment — Subtractive Pigment Color Engine (Kubelka-Munk 6-band approximation)
 *
 * Lossless TypeScript migration from verified `chroma-atelier/src/colorEngine.js`.
 * Produces realistic subtractive paint mixing (e.g., Blue + Yellow = vibrant Green,
 * never muddy grey), perceptual CIELAB Delta-E scoring, and directional / exact-ml
 * guidance calibrated to all 30 campaign recipes.
 */

export type PigmentKey = 'red' | 'yellow' | 'blue' | 'white' | 'black';

export type RGBTuple = [number, number, number];
export type LabTuple = [number, number, number];
export type SpectralBands = [number, number, number, number, number, number];

export interface PigmentDefinition {
  readonly name: string;
  readonly key: string;
  readonly hex: string;
  readonly rgb: Readonly<RGBTuple>;
  /** Reflectance across 6 spectral bands: [Deep Red, Orange-Red, Yellow-Green, Green-Cyan, Blue, Violet] */
  readonly R: Readonly<SpectralBands>;
  /** Relative optical tinting strength (Black is ~3x White) */
  readonly strength: number;
}

export type PigmentVolumes = Record<PigmentKey, number>;

export interface AccuracyResult {
  readonly score: number;
  readonly deltaE: number;
}

export type RadarTipAction = 'add' | 'excess' | 'ok';

export interface RadarTip {
  readonly key: PigmentKey;
  readonly name: string;
  readonly deltaMl: number;
  readonly action: Exclude<RadarTipAction, 'ok'>;
}

export interface ColorGuidance {
  readonly shortHint: string;
  readonly radarTips: RadarTip[];
}

// 6 spectral bands: [Deep Red, Orange-Red, Yellow-Green, Green-Cyan, Blue, Violet]
// Calibrated reflectance curves for artist acrylics: Red, Yellow, Blue, White, Black
export const PIGMENTS: Readonly<Record<PigmentKey, PigmentDefinition>> = {
  red: {
    name: 'Red',
    key: '1',
    hex: '#DF2935',
    rgb: [223, 41, 53],
    R: [0.86, 0.72, 0.08, 0.04, 0.05, 0.09],
    strength: 1.15,
  },
  yellow: {
    name: 'Yellow',
    key: '2',
    hex: '#F6D32D',
    rgb: [246, 211, 45],
    R: [0.94, 0.93, 0.90, 0.42, 0.05, 0.04],
    strength: 0.92,
  },
  blue: {
    name: 'Blue',
    key: '3',
    hex: '#1956D6',
    rgb: [25, 86, 214],
    R: [0.03, 0.04, 0.14, 0.48, 0.84, 0.76],
    strength: 1.25,
  },
  white: {
    name: 'White',
    key: '4',
    hex: '#F7F7F5',
    rgb: [247, 247, 245],
    R: [0.96, 0.96, 0.96, 0.96, 0.96, 0.96],
    strength: 0.78,
  },
  black: {
    name: 'Black',
    key: '5',
    hex: '#1C1D21',
    rgb: [28, 29, 33],
    R: [0.025, 0.025, 0.025, 0.025, 0.025, 0.025],
    strength: 2.35,
  },
};

export const PIGMENT_KEYS: readonly PigmentKey[] = [
  'red',
  'yellow',
  'blue',
  'white',
  'black',
];

export function createEmptyVolumes(): PigmentVolumes {
  return { red: 0, yellow: 0, blue: 0, white: 0, black: 0 };
}

// Convert reflectance R to Kubelka-Munk K/S ratio: (1 - R)^2 / (2R)
function rToKS(r: number): number {
  const clamped = Math.max(0.005, Math.min(0.995, r));
  return ((1 - clamped) * (1 - clamped)) / (2 * clamped);
}

// Convert K/S back to reflectance R: 1 + KS - sqrt(KS^2 + 2*KS)
function ksToR(ks: number): number {
  return Math.max(0, Math.min(1, 1 + ks - Math.sqrt(ks * ks + 2 * ks)));
}

// Precompute K/S vectors for each pigment
const PIGMENT_KS: Record<PigmentKey, SpectralBands> = {
  red: PIGMENTS.red.R.map(rToKS) as SpectralBands,
  yellow: PIGMENTS.yellow.R.map(rToKS) as SpectralBands,
  blue: PIGMENTS.blue.R.map(rToKS) as SpectralBands,
  white: PIGMENTS.white.R.map(rToKS) as SpectralBands,
  black: PIGMENTS.black.R.map(rToKS) as SpectralBands,
};

// Spectral 6-band reflectance -> linear sRGB matrix (calibrated for vivid artist pigments)
function spectrumToRGB(R: Readonly<SpectralBands>): RGBTuple {
  const linR = Math.max(
    0,
    Math.min(1, 0.62 * R[0] + 0.42 * R[1] - 0.06 * R[3] + 0.04 * R[5])
  );
  const linG = Math.max(
    0,
    Math.min(1, 0.04 * R[1] + 0.56 * R[2] + 0.44 * R[3] - 0.04 * R[5])
  );
  const linB = Math.max(
    0,
    Math.min(1, -0.02 * R[0] + 0.14 * R[3] + 0.62 * R[4] + 0.28 * R[5])
  );

  const toSRGB = (c: number): number => {
    const v = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
    return Math.round(Math.max(0, Math.min(1, v)) * 255);
  };
  return [toSRGB(linR), toSRGB(linG), toSRGB(linB)];
}

/**
 * Mixes pigment volumes (in ml) using Kubelka-Munk 6-band subtractive optics.
 */
export function mixPigments(volumes: Partial<PigmentVolumes>): RGBTuple {
  let totalWeight = 0;
  const ksMix: SpectralBands = [0, 0, 0, 0, 0, 0];

  for (const key of PIGMENT_KEYS) {
    const ml = Math.max(0, volumes[key] ?? 0);
    if (ml <= 0) continue;
    const w = ml * PIGMENTS[key].strength;
    totalWeight += w;
    const ks = PIGMENT_KS[key];
    ksMix[0] += ks[0] * w;
    ksMix[1] += ks[1] * w;
    ksMix[2] += ks[2] * w;
    ksMix[3] += ks[3] * w;
    ksMix[4] += ks[4] * w;
    ksMix[5] += ks[5] * w;
  }

  if (totalWeight <= 1e-6) {
    return [212, 216, 222]; // Empty ceramic base fallback tone
  }

  const R: SpectralBands = [
    ksToR(ksMix[0] / totalWeight),
    ksToR(ksMix[1] / totalWeight),
    ksToR(ksMix[2] / totalWeight),
    ksToR(ksMix[3] / totalWeight),
    ksToR(ksMix[4] / totalWeight),
    ksToR(ksMix[5] / totalWeight),
  ];
  return spectrumToRGB(R);
}

export function rgbToHex([r, g, b]: Readonly<RGBTuple>): string {
  return (
    '#' +
    [r, g, b]
      .map((v) =>
        Math.max(0, Math.min(255, Math.round(v)))
          .toString(16)
          .padStart(2, '0')
      )
      .join('')
      .toUpperCase()
  );
}

export function hexToRgb(hex: string): RGBTuple {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

// sRGB [0..255] -> CIE Lab (D65)
export function rgbToLab([r, g, b]: Readonly<RGBTuple>): LabTuple {
  let lr = r / 255;
  let lg = g / 255;
  let lb = b / 255;

  lr = lr > 0.04045 ? Math.pow((lr + 0.055) / 1.055, 2.4) : lr / 12.92;
  lg = lg > 0.04045 ? Math.pow((lg + 0.055) / 1.055, 2.4) : lg / 12.92;
  lb = lb > 0.04045 ? Math.pow((lb + 0.055) / 1.055, 2.4) : lb / 12.92;

  const x = (lr * 0.4124564 + lg * 0.3575761 + lb * 0.1804375) / 0.95047;
  const y = (lr * 0.2126729 + lg * 0.7151522 + lb * 0.0721750) / 1.0;
  const z = (lr * 0.0193339 + lg * 0.1191920 + lb * 0.9503041) / 1.08883;

  const f = (t: number): number =>
    t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);

  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

/**
 * Perceptual color difference (CIE76 weighted for paint matching).
 */
export function deltaE(
  rgb1: Readonly<RGBTuple>,
  rgb2: Readonly<RGBTuple>
): number {
  const [L1, a1, b1] = rgbToLab(rgb1);
  const [L2, a2, b2] = rgbToLab(rgb2);
  const dL = L1 - L2;
  const da = a1 - a2;
  const db = b1 - b2;
  return Math.sqrt(dL * dL * 1.15 + da * da + db * db);
}

/**
 * Converts perceptual Delta-E into a satisfying 0-100 Accuracy score.
 * ΔE <= 1.2 -> 100%, ΔE ~ 5 -> 92%, ΔE ~ 12 -> 78%, ΔE ~ 25 -> 52%
 */
export function computeAccuracy(
  mixedRgb: Readonly<RGBTuple>,
  targetRgb: Readonly<RGBTuple>
): AccuracyResult {
  const dE = deltaE(mixedRgb, targetRgb);
  let score: number;
  if (dE <= 1.2) {
    score = 100;
  } else {
    score = Math.round(100 * Math.exp(-Math.pow((dE - 1.2) / 36, 1.18)));
  }
  return {
    score: Math.max(0, Math.min(100, score)),
    deltaE: Number(dE.toFixed(1)),
  };
}

/**
 * Generates both a free directional hint and a Precision Radar exact ml recommendation
 * by comparing current cup ratios against the target recipe.
 */
export function getColorGuidance(
  currentVolumes: Partial<PigmentVolumes>,
  targetRecipe: Readonly<PigmentVolumes>
): ColorGuidance {
  const currTotal = PIGMENT_KEYS.reduce(
    (s, k) => s + (currentVolumes[k] ?? 0),
    0
  );
  const targTotal = PIGMENT_KEYS.reduce(
    (s, k) => s + (targetRecipe[k] ?? 0),
    0
  );

  if (currTotal < 0.1 || targTotal <= 1e-6) {
    const topKey = PIGMENT_KEYS.reduce<PigmentKey>(
      (best, k) => ((targetRecipe[k] ?? 0) > (targetRecipe[best] ?? 0) ? k : best),
      'red'
    );
    return {
      shortHint: `Start with ${PIGMENTS[topKey].name}`,
      radarTips: PIGMENT_KEYS.filter((k) => (targetRecipe[k] ?? 0) > 0).map(
        (k) => ({
          key: k,
          name: PIGMENTS[k].name,
          deltaMl: Number(targetRecipe[k].toFixed(1)),
          action: 'add' as const,
        })
      ),
    };
  }

  // Scale target recipe to match current total volume (or target total, whichever is larger)
  const scaleBase = Math.max(currTotal, targTotal);
  const diffs = PIGMENT_KEYS.map((k) => {
    const idealMl = (targetRecipe[k] / targTotal) * scaleBase;
    const actualMl = currentVolumes[k] ?? 0;
    return {
      key: k,
      name: PIGMENTS[k].name,
      diff: idealMl - actualMl,
      ratioDiff: targetRecipe[k] / targTotal - actualMl / currTotal,
    };
  });

  // Sort by biggest absolute ratio mismatch
  const sorted = [...diffs].sort(
    (a, b) => Math.abs(b.ratioDiff) - Math.abs(a.ratioDiff)
  );
  const worst = sorted[0];

  let shortHint = 'Spot on! Almost identical.';
  if (worst && Math.abs(worst.ratioDiff) > 0.04) {
    shortHint =
      worst.ratioDiff > 0
        ? `Needed more ${worst.name}`
        : `Needed less ${worst.name}`;
  }

  // Compute exact additive ml recommendations (keeping already-poured paint in cup)
  // Find minimum scale factor s >= 1 such that s * targetRecipe[k] >= currentVolumes[k] for most colors
  let bestScale = 1.0;
  for (const k of PIGMENT_KEYS) {
    const t = targetRecipe[k] ?? 0;
    const c = currentVolumes[k] ?? 0;
    if (t > 0.05 && c > 0) {
      bestScale = Math.max(bestScale, c / t);
    }
  }
  // Cap scale so radar doesn't suggest pouring 90ml
  bestScale = Math.min(bestScale, 2.2);

  const radarTips: RadarTip[] = [];
  for (const k of PIGMENT_KEYS) {
    const needed = (targetRecipe[k] ?? 0) * bestScale - (currentVolumes[k] ?? 0);
    const action: RadarTipAction =
      needed >= 0.25 ? 'add' : needed <= -0.4 ? 'excess' : 'ok';
    if (action !== 'ok') {
      radarTips.push({
        key: k,
        name: PIGMENTS[k].name,
        deltaMl: Number(Math.abs(needed).toFixed(1)),
        action,
      });
    }
  }

  return { shortHint, radarTips };
}
