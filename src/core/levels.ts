/**
 * Zen Pigment — Complete 3-Chapter / 30-Level Campaign + UTC Deterministic Daily 3-Color
 * + 4 Traditional Ceramic Vessel Skins (Doc 02 §1–§3).
 *
 * Every target color is hydrated directly through `mixPigments()` (Kubelka-Munk 6-band)
 * so 100/100 accuracy is always physically achievable on every mechanic.
 */

import {
  mixPigments,
  rgbToHex,
  type PigmentKey,
  type PigmentVolumes,
  type RGBTuple,
} from './colorEngine.ts';
import type { VesselSkinId } from '../render/vesselRig.ts';

export type LevelMechanic =
  | 'standard'
  | 'drop_budget'
  | 'rescue'
  | 'dual'
  | 'broken_nozzle'
  | 'memory'
  | 'boss_rush';

export interface LevelStageRaw {
  readonly title: string;
  readonly recipe: PigmentVolumes;
}

export interface LevelStage extends LevelStageRaw {
  readonly stageIndex: number;
  readonly targetRgb: RGBTuple;
  readonly targetHex: string;
}

export interface LevelConfigRaw {
  readonly id: string;
  readonly chapter: 1 | 2 | 3;
  readonly levelNum: number;
  readonly title: string;
  readonly jpTitle: string;
  readonly type: LevelMechanic;
  readonly tag: string;
  readonly subtitle: string;
  readonly passMin: number;
  readonly maxMixes: number;
  readonly maxMl: number;
  readonly allowed: readonly PigmentKey[];
  readonly recipe?: PigmentVolumes;
  readonly stages?: readonly LevelStageRaw[];
  readonly dropBudget?: number;
  readonly dropMl?: number;
  readonly initialVolumes?: PigmentVolumes;
  readonly brokenNozzles?: readonly PigmentKey[];
  readonly peekSeconds?: number;
  readonly rushSeconds?: number;
  readonly rushBonusSeconds?: number;
  readonly regionLabel: string;
}

export interface LevelConfig extends Omit<LevelConfigRaw, 'stages'> {
  readonly stages?: readonly LevelStage[];
  readonly targetRgb: RGBTuple;
  readonly targetHex: string;
}

export interface ChapterMeta {
  readonly id: 1 | 2 | 3;
  readonly title: string;
  readonly jpTitle: string;
  readonly masterpieceTitle: string;
  readonly subtitle: string;
}

export interface VesselSkinMeta {
  readonly id: VesselSkinId;
  readonly name: string;
  readonly jpName: string;
  readonly starsRequired: number;
  readonly swatchCss: string;
  readonly description: string;
}

export const DROP_ML = 1.5;

export const CHAPTERS: readonly ChapterMeta[] = [
  {
    id: 1,
    title: 'Kyoto Botanical',
    jpTitle: '京都草木',
    masterpieceTitle: 'Arashiyama Bamboo Tea Room',
    subtitle: 'Warm natural tones & core craft',
  },
  {
    id: 2,
    title: 'Ukiyo-e Mineral',
    jpTitle: '浮世绘岩彩',
    masterpieceTitle: 'Edo Wave & Wagasa',
    subtitle: 'Traditional mineral pigments & dual nuance',
  },
  {
    id: 3,
    title: 'Karesansui Ink',
    jpTitle: '枯山水墨韵',
    masterpieceTitle: 'Ryoan-ji Dry Landscape Screen',
    subtitle: 'Mastery of muted greys & deep sumi ink',
  },
];

export const VESSEL_SKIN_LIST: readonly VesselSkinMeta[] = [
  {
    id: 'shino',
    name: 'Shino Ceramic',
    jpName: '志野焼',
    starsRequired: 0,
    swatchCss: 'linear-gradient(135deg, #efe8dc, #c4b59f)',
    description: 'Hand-thrown stoneware with warm milky feldspathic glaze',
  },
  {
    id: 'raku',
    name: 'Kuro Raku',
    jpName: '黒楽焼',
    starsRequired: 12,
    swatchCss: 'linear-gradient(135deg, #4b453f, #181614)',
    description: 'Matte charcoal tea bowl with subtle kiln-fired warmth',
  },
  {
    id: 'celadon',
    name: 'Celadon Jade',
    jpName: '龍泉青磁',
    starsRequired: 30,
    swatchCss: 'linear-gradient(135deg, #a8c7b6, #5f8672)',
    description: 'Translucent jade-green clearcoat glaze over fine porcelain',
  },
  {
    id: 'kintsugi',
    name: 'Kintsugi Gold',
    jpName: '金継ぎ漆',
    starsRequired: 55,
    swatchCss: 'linear-gradient(135deg, #63271e 40%, #d8ae58 52%, #421914 64%)',
    description: 'Deep urushi lacquer mended with luminous metallic gold veins',
  },
];

const ALL_FIVE: readonly PigmentKey[] = ['red', 'yellow', 'blue', 'white', 'black'];
const FOUR_NO_BLACK: readonly PigmentKey[] = ['red', 'yellow', 'blue', 'white'];

function hydrateLevel(raw: LevelConfigRaw): LevelConfig {
  if (raw.stages && raw.stages.length > 0) {
    const stages: LevelStage[] = raw.stages.map((st, idx) => {
      const rgb = mixPigments(st.recipe);
      return {
        ...st,
        stageIndex: idx + 1,
        targetRgb: rgb,
        targetHex: rgbToHex(rgb),
      };
    });
    const first = stages[0]!;
    return {
      ...raw,
      stages,
      targetRgb: first.targetRgb,
      targetHex: first.targetHex,
    };
  }

  const recipe = raw.recipe ?? { red: 0, yellow: 0, blue: 0, white: 0, black: 0 };
  const rgb = mixPigments(recipe);
  return {
    ...raw,
    stages: undefined,
    targetRgb: rgb,
    targetHex: rgbToHex(rgb),
  };
}

const RAW_CAMPAIGN: readonly LevelConfigRaw[] = [
  // =========================================================================
  // CHAPTER 1: Kyoto Botanical (Lv 1–10)
  // =========================================================================
  {
    id: 'c1-1',
    chapter: 1,
    levelNum: 1,
    title: 'Chalk Mustard',
    jpTitle: '辛子色',
    type: 'standard',
    tag: 'Classic',
    subtitle: 'Pour Yellow & White, then swirl in the bowl',
    passMin: 75,
    maxMixes: 3,
    maxMl: 30,
    allowed: FOUR_NO_BLACK,
    recipe: { red: 0.7, yellow: 7.4, blue: 0, white: 6.8, black: 0 },
    regionLabel: 'Shoji Sunlight',
  },
  {
    id: 'c1-2',
    chapter: 1,
    levelNum: 2,
    title: 'Sunlit Matcha',
    jpTitle: '抹茶',
    type: 'standard',
    tag: 'Classic',
    subtitle: 'Blend Yellow, Blue & White for fresh tea green',
    passMin: 75,
    maxMixes: 3,
    maxMl: 30,
    allowed: FOUR_NO_BLACK,
    recipe: { red: 0.4, yellow: 5.5, blue: 2.2, white: 9.0, black: 0 },
    regionLabel: 'Matcha Bowl',
  },
  {
    id: 'c1-3',
    chapter: 1,
    levelNum: 3,
    title: 'Tangerine Fizz',
    jpTitle: '蜜柑',
    type: 'drop_budget',
    tag: '8-Drop Puzzle',
    subtitle: 'Tap exact 1.5 ml drops · 8 drops max',
    passMin: 78,
    maxMixes: 3,
    maxMl: 30,
    dropBudget: 8,
    dropMl: DROP_ML,
    allowed: FOUR_NO_BLACK,
    // 2R + 3Y + 3W
    recipe: { red: 3.0, yellow: 4.5, blue: 0, white: 4.5, black: 0 },
    regionLabel: 'Autumn Maple',
  },
  {
    id: 'c1-4',
    chapter: 1,
    levelNum: 4,
    title: 'Sage Mint',
    jpTitle: '若竹',
    type: 'rescue',
    tag: 'Color Rescue',
    subtitle: 'Over-blued base in bowl · Rescue it with warmth',
    passMin: 76,
    maxMixes: 3,
    maxMl: 32,
    allowed: FOUR_NO_BLACK,
    initialVolumes: { red: 0, yellow: 0, blue: 4.0, white: 2.0, black: 0 },
    recipe: { red: 0, yellow: 5.5, blue: 4.0, white: 10.0, black: 0 },
    regionLabel: 'Bamboo Stalks',
  },
  {
    id: 'c1-5',
    chapter: 1,
    levelNum: 5,
    title: 'Petrol Teal',
    jpTitle: '深青',
    type: 'standard',
    tag: 'Sumi Ink',
    subtitle: 'Black unlocked · A tiny touch goes 3× as far',
    passMin: 78,
    maxMixes: 3,
    maxMl: 30,
    allowed: ALL_FIVE,
    recipe: { red: 0, yellow: 3.0, blue: 5.4, white: 4.8, black: 1.0 },
    regionLabel: 'Garden Pond',
  },
  {
    id: 'c1-6',
    chapter: 1,
    levelNum: 6,
    title: 'Sunset Duo',
    jpTitle: '暮色双彩',
    type: 'dual',
    tag: 'Dual-Tone',
    subtitle: 'Match two harmonious batches in sequence',
    passMin: 75,
    maxMixes: 3,
    maxMl: 30,
    allowed: ALL_FIVE,
    stages: [
      {
        title: 'Coral Glow',
        recipe: { red: 4.4, yellow: 4.6, blue: 0, white: 7.2, black: 0 },
      },
      {
        title: 'Dusk Violet',
        recipe: { red: 3.2, yellow: 0, blue: 4.0, white: 9.0, black: 0.3 },
      },
    ],
    regionLabel: 'Hanging Scroll',
  },
  {
    id: 'c1-7',
    chapter: 1,
    levelNum: 7,
    title: 'Golden Ochre',
    jpTitle: '黄金赭',
    type: 'broken_nozzle',
    tag: 'No White',
    subtitle: 'White spout sealed · Brighten with Yellow',
    passMin: 78,
    maxMixes: 3,
    maxMl: 30,
    brokenNozzles: ['white'],
    allowed: ['red', 'yellow', 'blue', 'black'],
    recipe: { red: 2.2, yellow: 8.6, blue: 0.4, white: 0, black: 0.3 },
    regionLabel: 'Tatami Border',
  },
  {
    id: 'c1-8',
    chapter: 1,
    levelNum: 8,
    title: 'Terracotta Clay',
    jpTitle: '赤陶土',
    type: 'memory',
    tag: 'Memory 4s',
    subtitle: 'Washi curtain drops after 4s · 1 Peek available',
    passMin: 76,
    maxMixes: 3,
    maxMl: 30,
    peekSeconds: 4,
    allowed: ALL_FIVE,
    recipe: { red: 5.0, yellow: 3.6, blue: 0.6, white: 4.5, black: 0.5 },
    regionLabel: 'Tea Caddy',
  },
  {
    id: 'c1-9',
    chapter: 1,
    levelNum: 9,
    title: 'Dusty Rose',
    jpTitle: '灰桜',
    type: 'rescue',
    tag: 'Pro Rescue',
    subtitle: 'Dark plum waste base · Only 2 mixes',
    passMin: 78,
    maxMixes: 2,
    maxMl: 34,
    allowed: ALL_FIVE,
    initialVolumes: { red: 2.0, yellow: 0, blue: 2.2, white: 0, black: 0.3 },
    recipe: { red: 6.4, yellow: 1.4, blue: 2.2, white: 9.6, black: 0.3 },
    regionLabel: 'Ceramic Vessel',
  },
  {
    id: 'c1-10',
    chapter: 1,
    levelNum: 10,
    title: 'Botanical Blitz',
    jpTitle: '草木試練',
    type: 'boss_rush',
    tag: 'Chapter Boss',
    subtitle: '60s rush · Clear 3 rapid shades (+12s each)',
    passMin: 75,
    maxMixes: 3,
    maxMl: 30,
    rushSeconds: 60,
    rushBonusSeconds: 12,
    allowed: FOUR_NO_BLACK,
    stages: [
      {
        title: 'Lime Zest',
        recipe: { red: 0, yellow: 7.2, blue: 1.8, white: 5.0, black: 0 },
      },
      {
        title: 'Sky Ceramic',
        recipe: { red: 0, yellow: 0.4, blue: 3.6, white: 11.5, black: 0 },
      },
      {
        title: 'Peach Sorbet',
        recipe: { red: 3.2, yellow: 4.8, blue: 0, white: 9.5, black: 0 },
      },
    ],
    regionLabel: 'Cedar Alcove',
  },

  // =========================================================================
  // CHAPTER 2: Ukiyo-e Mineral (Lv 11–20)
  // =========================================================================
  {
    id: 'c2-1',
    chapter: 2,
    levelNum: 11,
    title: 'Edo Indigo',
    jpTitle: '広重藍',
    type: 'standard',
    tag: 'Classic',
    subtitle: 'Cool woodblock indigo toned with soft ink',
    passMin: 78,
    maxMixes: 3,
    maxMl: 30,
    allowed: ALL_FIVE,
    recipe: { red: 0.4, yellow: 0.6, blue: 6.2, white: 5.8, black: 0.8 },
    regionLabel: 'Edo Wave',
  },
  {
    id: 'c2-2',
    chapter: 2,
    levelNum: 12,
    title: 'Sakura Ash',
    jpTitle: '桜灰',
    type: 'drop_budget',
    tag: '10-Drop Puzzle',
    subtitle: 'Tap exact 1.5 ml drops · 10 drops max',
    passMin: 80,
    maxMixes: 3,
    maxMl: 30,
    dropBudget: 10,
    dropMl: DROP_ML,
    allowed: ALL_FIVE,
    // 1R + 8W + 1K
    recipe: { red: 1.5, yellow: 0, blue: 0, white: 12.0, black: 1.5 },
    regionLabel: 'Drifting Petals',
  },
  {
    id: 'c2-3',
    chapter: 2,
    levelNum: 13,
    title: 'Persimmon',
    jpTitle: '柿朱',
    type: 'broken_nozzle',
    tag: 'No Blue',
    subtitle: 'Blue spout sealed · Balance warm vermilion',
    passMin: 80,
    maxMixes: 3,
    maxMl: 30,
    brokenNozzles: ['blue'],
    allowed: ['red', 'yellow', 'white', 'black'],
    // Calibrated without Blue so 100/100 is physically achievable with Blue broken
    recipe: { red: 6.2, yellow: 4.8, blue: 0, white: 2.4, black: 0.4 },
    regionLabel: 'Wagasa Canopy',
  },
  {
    id: 'c2-4',
    chapter: 2,
    levelNum: 14,
    title: 'Bamboo Moss',
    jpTitle: '竹苔',
    type: 'rescue',
    tag: 'Color Rescue',
    subtitle: 'Deep purple-ink base · Shift into woodland moss',
    passMin: 78,
    maxMixes: 3,
    maxMl: 32,
    allowed: ALL_FIVE,
    initialVolumes: { red: 1.2, yellow: 0, blue: 3.4, white: 0, black: 0.8 },
    recipe: { red: 1.2, yellow: 6.8, blue: 3.4, white: 3.2, black: 0.8 },
    regionLabel: 'Distant Pine',
  },
  {
    id: 'c2-5',
    chapter: 2,
    levelNum: 15,
    title: 'Wisteria Silk',
    jpTitle: '藤紫',
    type: 'memory',
    tag: 'Memory 3.5s',
    subtitle: 'Curtain drops in 3.5s · Delicate lilac tint',
    passMin: 80,
    maxMixes: 3,
    maxMl: 30,
    peekSeconds: 3.5,
    allowed: ALL_FIVE,
    recipe: { red: 2.6, yellow: 0, blue: 3.6, white: 12.5, black: 0.2 },
    regionLabel: 'Evening Mist',
  },
  {
    id: 'c2-6',
    chapter: 2,
    levelNum: 16,
    title: 'Kyoto Autumn',
    jpTitle: '嵐山秋韻',
    type: 'dual',
    tag: 'Dual-Tone',
    subtitle: 'Crimson maple paired with sunlit ginkgo',
    passMin: 78,
    maxMixes: 3,
    maxMl: 30,
    allowed: ALL_FIVE,
    stages: [
      {
        title: 'Maple Crimson',
        recipe: { red: 6.8, yellow: 2.4, blue: 0, white: 1.8, black: 0.5 },
      },
      {
        title: 'Ginkgo Gold',
        recipe: { red: 1.0, yellow: 8.4, blue: 0, white: 3.2, black: 0.2 },
      },
    ],
    regionLabel: 'Silk Lantern',
  },
  {
    id: 'c2-7',
    chapter: 2,
    levelNum: 17,
    title: 'Celadon Glaze',
    jpTitle: '龍泉青磁',
    type: 'standard',
    tag: '2-Mix Focus',
    subtitle: 'Only 2 mixes · Delicate porcelain green',
    passMin: 82,
    maxMixes: 2,
    maxMl: 30,
    allowed: ALL_FIVE,
    recipe: { red: 0, yellow: 2.4, blue: 3.2, white: 12.8, black: 0.4 },
    regionLabel: 'Sea Foam Crest',
  },
  {
    id: 'c2-8',
    chapter: 2,
    levelNum: 18,
    title: 'Vermilion Lacquer',
    jpTitle: '朱漆',
    type: 'drop_budget',
    tag: '8-Drop Puzzle',
    subtitle: '8 exact drops · Only 2 mixes allowed',
    passMin: 80,
    maxMixes: 2,
    maxMl: 30,
    dropBudget: 8,
    dropMl: DROP_ML,
    allowed: ALL_FIVE,
    // 5R + 2Y + 1W
    recipe: { red: 7.5, yellow: 3.0, blue: 0, white: 1.5, black: 0 },
    regionLabel: 'Lacquer Bridge',
  },
  {
    id: 'c2-9',
    chapter: 2,
    levelNum: 19,
    title: 'Ochre Rescue',
    jpTitle: '枯黄還魂',
    type: 'rescue',
    tag: 'Color Rescue',
    subtitle: 'Muted crimson waste · Rescue to warm ochre',
    passMin: 80,
    maxMixes: 2,
    maxMl: 34,
    allowed: ALL_FIVE,
    initialVolumes: { red: 3.0, yellow: 0, blue: 1.2, white: 0, black: 0.5 },
    recipe: { red: 3.0, yellow: 7.5, blue: 1.2, white: 6.0, black: 0.5 },
    regionLabel: 'Bamboo Ribs',
  },
  {
    id: 'c2-10',
    chapter: 2,
    levelNum: 20,
    title: 'Ukiyo-e Rush',
    jpTitle: '浮世絵急単',
    type: 'boss_rush',
    tag: 'Chapter Boss',
    subtitle: '60s rush · 3 mineral tones (+10s each)',
    passMin: 78,
    maxMixes: 3,
    maxMl: 30,
    rushSeconds: 60,
    rushBonusSeconds: 10,
    allowed: ALL_FIVE,
    stages: [
      {
        title: 'Seaweed Pine',
        recipe: { red: 0.4, yellow: 5.0, blue: 3.8, white: 2.2, black: 0.8 },
      },
      {
        title: 'Madder Red',
        recipe: { red: 7.8, yellow: 1.6, blue: 0.6, white: 2.8, black: 0.4 },
      },
      {
        title: 'Asagi Blue',
        recipe: { red: 0, yellow: 1.8, blue: 5.6, white: 7.4, black: 0.2 },
      },
    ],
    regionLabel: 'Distant Fuji',
  },

  // =========================================================================
  // CHAPTER 3: Karesansui Ink (Lv 21–30)
  // =========================================================================
  {
    id: 'c3-1',
    chapter: 3,
    levelNum: 21,
    title: 'Gravel Stone',
    jpTitle: '枯山石灰',
    type: 'standard',
    tag: 'Classic',
    subtitle: 'Subtle warm-grey stone balance',
    passMin: 80,
    maxMixes: 3,
    maxMl: 30,
    allowed: ALL_FIVE,
    recipe: { red: 0.6, yellow: 1.0, blue: 0.8, white: 11.0, black: 1.6 },
    regionLabel: 'Raked Gravel',
  },
  {
    id: 'c3-2',
    chapter: 3,
    levelNum: 22,
    title: 'Smoked Cedar',
    jpTitle: '燻杉褐',
    type: 'broken_nozzle',
    tag: 'No White',
    subtitle: 'White sealed · 2 mixes for aged timber',
    passMin: 80,
    maxMixes: 2,
    maxMl: 30,
    brokenNozzles: ['white'],
    allowed: ['red', 'yellow', 'blue', 'black'],
    recipe: { red: 3.8, yellow: 3.2, blue: 1.6, white: 0, black: 1.4 },
    regionLabel: 'Cedar Pillar',
  },
  {
    id: 'c3-3',
    chapter: 3,
    levelNum: 23,
    title: 'Mist Slate',
    jpTitle: '霧嵐青灰',
    type: 'drop_budget',
    tag: '10-Drop Puzzle',
    subtitle: '10 exact drops · Only 2 mixes',
    passMin: 82,
    maxMixes: 2,
    maxMl: 30,
    dropBudget: 10,
    dropMl: DROP_ML,
    allowed: ALL_FIVE,
    // 1Y + 2B + 6W + 1K
    recipe: { red: 0, yellow: 1.5, blue: 3.0, white: 9.0, black: 1.5 },
    regionLabel: 'Gravel Ripples',
  },
  {
    id: 'c3-4',
    chapter: 3,
    levelNum: 24,
    title: 'Plum Shadow',
    jpTitle: '暗梅紫',
    type: 'rescue',
    tag: 'Color Rescue',
    subtitle: 'Cold indigo waste · Warm into shadow plum',
    passMin: 80,
    maxMixes: 2,
    maxMl: 34,
    allowed: ALL_FIVE,
    initialVolumes: { red: 0, yellow: 0.4, blue: 3.8, white: 0, black: 1.6 },
    recipe: { red: 4.6, yellow: 0.4, blue: 3.8, white: 3.4, black: 1.6 },
    regionLabel: 'Garden Wall',
  },
  {
    id: 'c3-5',
    chapter: 3,
    levelNum: 25,
    title: 'Warm Parchment',
    jpTitle: '古和紙',
    type: 'memory',
    tag: 'Memory 3s',
    subtitle: 'High-key cream · Curtain drops after 3s',
    passMin: 82,
    maxMixes: 2,
    maxMl: 30,
    peekSeconds: 3,
    allowed: ALL_FIVE,
    recipe: { red: 1.0, yellow: 2.6, blue: 0.2, white: 14.5, black: 0.3 },
    regionLabel: 'Washi Sky',
  },
  {
    id: 'c3-6',
    chapter: 3,
    levelNum: 26,
    title: 'Zen Garden',
    jpTitle: '苔石双境',
    type: 'dual',
    tag: 'Dual-Tone',
    subtitle: 'Temple moss paired with pale raked sand',
    passMin: 80,
    maxMixes: 2,
    maxMl: 30,
    allowed: ALL_FIVE,
    stages: [
      {
        title: 'Temple Moss',
        recipe: { red: 0.6, yellow: 5.2, blue: 2.8, white: 4.2, black: 1.0 },
      },
      {
        title: 'Raked Sand',
        recipe: { red: 0.4, yellow: 1.2, blue: 0.4, white: 15.0, black: 0.5 },
      },
    ],
    regionLabel: 'Moss Island',
  },
  {
    id: 'c3-7',
    chapter: 3,
    levelNum: 27,
    title: 'Iron Glaze',
    jpTitle: '鉄釉黒褐',
    type: 'standard',
    tag: '2-Mix Master',
    subtitle: 'Precision sumi ink control in deep brown',
    passMin: 82,
    maxMixes: 2,
    maxMl: 30,
    allowed: ALL_FIVE,
    recipe: { red: 3.2, yellow: 2.0, blue: 1.0, white: 1.8, black: 2.8 },
    regionLabel: 'Reclining Stone',
  },
  {
    id: 'c3-8',
    chapter: 3,
    levelNum: 28,
    title: 'Jade Rescue',
    jpTitle: '青玉還魂',
    type: 'rescue',
    tag: 'Color Rescue',
    subtitle: 'Dark blue-violet base · Rescue to misty jade',
    passMin: 82,
    maxMixes: 2,
    maxMl: 34,
    allowed: ALL_FIVE,
    initialVolumes: { red: 0.8, yellow: 0, blue: 4.6, white: 0, black: 0.6 },
    recipe: { red: 0.8, yellow: 4.2, blue: 4.6, white: 7.8, black: 0.6 },
    regionLabel: 'Pine Canopy',
  },
  {
    id: 'c3-9',
    chapter: 3,
    levelNum: 29,
    title: 'Midnight Ink',
    jpTitle: '濃墨幽藍',
    type: 'memory',
    tag: 'Memory 3s',
    subtitle: '84% pass bar · Remember deep indigo ink',
    passMin: 84,
    maxMixes: 2,
    maxMl: 30,
    peekSeconds: 3,
    allowed: ALL_FIVE,
    recipe: { red: 0.6, yellow: 0, blue: 5.4, white: 2.0, black: 2.6 },
    regionLabel: 'Shadow Rock',
  },
  {
    id: 'c3-10',
    chapter: 3,
    levelNum: 30,
    title: 'Grand Master',
    jpTitle: '宗師試練',
    type: 'boss_rush',
    tag: 'Final Boss',
    subtitle: '65s rush · 3 master pigments (+10s each)',
    passMin: 80,
    maxMixes: 2,
    maxMl: 30,
    rushSeconds: 65,
    rushBonusSeconds: 10,
    allowed: ALL_FIVE,
    stages: [
      {
        title: 'Prussian Navy',
        recipe: { red: 0.4, yellow: 0, blue: 6.8, white: 2.0, black: 1.6 },
      },
      {
        title: 'Rikyu Tea',
        recipe: { red: 1.6, yellow: 5.4, blue: 2.4, white: 4.2, black: 1.2 },
      },
      {
        title: 'Cinnabar Seal',
        recipe: { red: 7.6, yellow: 3.2, blue: 0, white: 1.8, black: 0.2 },
      },
    ],
    regionLabel: 'Hanko Accent',
  },
];

export const CAMPAIGN_LEVELS: readonly LevelConfig[] = RAW_CAMPAIGN.map(hydrateLevel);

/**
 * Curated daily palette pool for deterministic UTC Daily 3-Color generation.
 * Mulberry32 picks 3 harmonious distinct colors per UTC day worldwide.
 */
const DAILY_POOL: readonly { title: string; jpTitle: string; recipe: PigmentVolumes }[] = [
  { title: 'Kyoto Matcha', jpTitle: '抹茶', recipe: { red: 0.4, yellow: 5.5, blue: 2.2, white: 9.0, black: 0 } },
  { title: 'Apricot Cream', jpTitle: '杏色', recipe: { red: 2.6, yellow: 5.2, blue: 0, white: 11.0, black: 0 } },
  { title: 'Slate Cobalt', jpTitle: '藍鼠', recipe: { red: 0.3, yellow: 0, blue: 4.8, white: 6.5, black: 0.9 } },
  { title: 'Kamakura Clay', jpTitle: '鎌倉土', recipe: { red: 4.6, yellow: 3.4, blue: 0.4, white: 5.2, black: 0.6 } },
  { title: 'Uji Moss', jpTitle: '宇治苔', recipe: { red: 0.5, yellow: 6.0, blue: 3.0, white: 3.8, black: 0.7 } },
  { title: 'Wisteria Mist', jpTitle: '薄藤', recipe: { red: 2.4, yellow: 0, blue: 3.2, white: 13.0, black: 0.2 } },
  { title: 'Hojicha Roast', jpTitle: '焙茶', recipe: { red: 3.6, yellow: 3.0, blue: 1.2, white: 4.0, black: 1.2 } },
  { title: 'Nara Celadon', jpTitle: '青磁', recipe: { red: 0, yellow: 2.2, blue: 3.0, white: 11.8, black: 0.3 } },
  { title: 'Coral Torii', jpTitle: '朱鳥居', recipe: { red: 6.8, yellow: 3.4, blue: 0, white: 2.6, black: 0.2 } },
  { title: 'Rikyu Grey', jpTitle: '利休鼠', recipe: { red: 0.8, yellow: 1.6, blue: 1.2, white: 10.5, black: 1.4 } },
  { title: 'Indigo Silk', jpTitle: '納戸', recipe: { red: 0, yellow: 1.4, blue: 5.8, white: 5.0, black: 0.7 } },
  { title: 'Persimmon Dusk', jpTitle: '柿渋', recipe: { red: 5.4, yellow: 4.2, blue: 0.3, white: 2.8, black: 0.5 } },
  { title: 'Plum Blossom', jpTitle: '梅染', recipe: { red: 5.6, yellow: 0.6, blue: 2.6, white: 7.4, black: 0.3 } },
  { title: 'Cedar Smoke', jpTitle: '煤竹', recipe: { red: 2.8, yellow: 2.2, blue: 1.0, white: 3.2, black: 1.9 } },
  { title: 'Morning Dew', jpTitle: '浅葱', recipe: { red: 0, yellow: 1.6, blue: 4.6, white: 9.2, black: 0.1 } },
];

export function getUtcDateKey(date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function hashSeed(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates 3 globally identical Daily Challenge levels for a given UTC date.
 */
export function getDailyLevels(dateUtc = getUtcDateKey()): readonly LevelConfig[] {
  const rng = mulberry32(hashSeed(`zen-pigment-daily-${dateUtc}`));
  const poolIndices = DAILY_POOL.map((_, i) => i);

  // Deterministic Fisher-Yates shuffle
  for (let i = poolIndices.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = poolIndices[i]!;
    poolIndices[i] = poolIndices[j]!;
    poolIndices[j] = tmp;
  }

  return [0, 1, 2].map((slot) => {
    const entry = DAILY_POOL[poolIndices[slot]!]!;
    return hydrateLevel({
      id: `daily-${dateUtc}-${slot + 1}`,
      chapter: 1,
      levelNum: slot + 1,
      title: entry.title,
      jpTitle: entry.jpTitle,
      type: 'standard',
      tag: `Daily ${slot + 1}/3`,
      subtitle: `Global Daily · ${dateUtc}`,
      passMin: 75,
      maxMixes: 3,
      maxMl: 30,
      allowed: ALL_FIVE,
      recipe: entry.recipe,
      regionLabel: `Daily ${slot + 1}`,
    });
  });
}

export function getLevelChapterLevels(chapter: 1 | 2 | 3): readonly LevelConfig[] {
  return CAMPAIGN_LEVELS.filter((l) => l.chapter === chapter);
}
