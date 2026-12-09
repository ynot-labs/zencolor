/**
 * Zen Pigment — Campaign & Daily Game State Machine + Cloud/Local Persistence
 *
 * Implements all 8 gameplay mechanics (Doc 02 §2.2), star thresholds (3★ ≥90,
 * 2★ 82–89, 1★ ≥passMin), vessel skin unlocks (0★/12★/30★/55★), Daily 3-Color
 * streak tracking, and Doc 05 funnel telemetry via PlatformAdapter.
 */

import {
  computeAccuracy,
  createEmptyVolumes,
  getColorGuidance,
  mixPigments,
  rgbToHex,
  type ColorGuidance,
  type PigmentKey,
  type PigmentVolumes,
  type RGBTuple,
} from './colorEngine.ts';
import {
  CAMPAIGN_LEVELS,
  DROP_ML,
  VESSEL_SKIN_LIST,
  getDailyLevels,
  getUtcDateKey,
  type LevelConfig,
  type LevelStage,
} from './levels.ts';
import type { VesselSkinId } from '../render/vesselRig.ts';
import type { PlatformAdapter } from '../platform/adapter.ts';

export type PlayMode = 'campaign' | 'daily';
export type PourSpeedMode = 'normal' | 'fine';
export type MemoryCurtainPhase = 'none' | 'showing' | 'hidden' | 'peeking';

export interface LevelRecord {
  bestScore: number;
  stars: number;
  mixedHex: string;
  targetHex: string;
  title: string;
}

export interface DailyRecord {
  dateUtc: string;
  scores: [number, number, number];
  hexes: [string, string, string];
  total: number;
  completed: boolean;
}

export interface SaveData {
  currentLevelIndex: number;
  highestUnlockedIndex: number;
  selectedSkin: VesselSkinId;
  levelRecords: Record<string, LevelRecord>;
  dailyHistory: Record<string, DailyRecord>;
  dailyStreak: number;
  lastCompletedDailyDate: string | null;
  onboardingCompleted: boolean;
}

export interface MixEvaluation {
  readonly score: number;
  readonly deltaE: number;
  readonly stars: number;
  readonly passed: boolean;
  readonly mixedRgb: RGBTuple;
  readonly mixedHex: string;
  readonly targetRgb: RGBTuple;
  readonly targetHex: string;
  readonly guidance: ColorGuidance;
  readonly mixesLeft: number;
  readonly isFinalStage: boolean;
  readonly stageScores: readonly number[];
  readonly finalAverageScore: number;
  readonly finalStars: number;
  readonly isNewClearOrImproved: boolean;
  readonly dailyJustCompleted: boolean;
  readonly dailyTotal300: number;
}

const SAVE_KEY = 'progress_v1';

function createDefaultSave(): SaveData {
  return {
    currentLevelIndex: 0,
    highestUnlockedIndex: 0,
    selectedSkin: 'shino',
    levelRecords: {},
    dailyHistory: {},
    dailyStreak: 0,
    lastCompletedDailyDate: null,
    onboardingCompleted: false,
  };
}

export function computeStars(score: number, passMin: number): number {
  if (score >= 90) return 3;
  if (score >= 82) return 2;
  if (score >= passMin) return 1;
  return 0;
}

function getPreviousUtcDateKey(dateUtc: string): string {
  const parts = dateUtc.split('-').map(Number);
  const d = new Date(Date.UTC(parts[0] ?? 2026, (parts[1] ?? 1) - 1, parts[2] ?? 1));
  d.setUTCDate(d.getUTCDate() - 1);
  return getUtcDateKey(d);
}

export class GameStateManager {
  public save: SaveData;

  public mode: PlayMode = 'campaign';
  public levelIndex = 0;
  public dailySlot = 0;
  public dailyDateUtc = getUtcDateKey();
  public dailyLevels: readonly LevelConfig[] = getDailyLevels(this.dailyDateUtc);

  // Active run state
  public volumes: PigmentVolumes = createEmptyVolumes();
  public mixedRgb: RGBTuple = [212, 216, 222];
  public mixProgress = 0;
  public mixesUsed = 0;
  public dropsUsed = 0;
  public pourSpeed: PourSpeedMode = 'normal';

  // Multi-stage (Dual-Tone & Boss Rush)
  public stageIndex = 0;
  public stageScores: number[] = [];

  // Flash Memory state
  public memoryPhase: MemoryCurtainPhase = 'none';
  public memoryTimer = 0;
  public peeksLeft = 0;

  // Boss Rush timer state
  public rushTimer = 0;
  public rushExpired = false;

  // Telemetry / session helpers
  public attemptNum = 1;
  public levelElapsedSec = 0;
  public hasEvaluatedStage = false;
  public lastEvaluation: MixEvaluation | null = null;

  private readonly platform: PlatformAdapter;

  constructor(platform: PlatformAdapter) {
    this.platform = platform;
    this.save = this.loadSave();
    this.levelIndex = Math.max(
      0,
      Math.min(CAMPAIGN_LEVELS.length - 1, this.save.currentLevelIndex)
    );
  }

  public getTotalStars(): number {
    let sum = 0;
    for (const rec of Object.values(this.save.levelRecords)) {
      sum += rec.stars;
    }
    return sum;
  }

  public isSkinUnlocked(skin: VesselSkinId): boolean {
    const meta = VESSEL_SKIN_LIST.find((s) => s.id === skin);
    if (!meta) return false;
    return this.getTotalStars() >= meta.starsRequired;
  }

  public setSelectedSkin(skin: VesselSkinId): boolean {
    if (!this.isSkinUnlocked(skin)) return false;
    this.save.selectedSkin = skin;
    this.persist();
    return true;
  }

  public markOnboardingCompleted(): void {
    if (!this.save.onboardingCompleted) {
      this.save.onboardingCompleted = true;
      this.persist();
    }
  }

  public getCurrentLevel(): LevelConfig {
    if (this.mode === 'daily') {
      return this.dailyLevels[this.dailySlot] ?? this.dailyLevels[0]!;
    }
    return CAMPAIGN_LEVELS[this.levelIndex] ?? CAMPAIGN_LEVELS[0]!;
  }

  public getActiveStage(): {
    title: string;
    recipe: PigmentVolumes;
    targetRgb: RGBTuple;
    targetHex: string;
    stageCount: number;
    stageNum: number;
  } {
    const lvl = this.getCurrentLevel();
    if (lvl.stages && lvl.stages.length > 0) {
      const st: LevelStage = lvl.stages[this.stageIndex] ?? lvl.stages[0]!;
      return {
        title: st.title,
        recipe: st.recipe,
        targetRgb: st.targetRgb,
        targetHex: st.targetHex,
        stageCount: lvl.stages.length,
        stageNum: this.stageIndex + 1,
      };
    }
    return {
      title: lvl.title,
      recipe: lvl.recipe ?? createEmptyVolumes(),
      targetRgb: lvl.targetRgb,
      targetHex: lvl.targetHex,
      stageCount: 1,
      stageNum: 1,
    };
  }

  public getPourRateMlPerSec(): number {
    return this.pourSpeed === 'fine' ? 2.1 : 4.4;
  }

  public togglePourSpeed(): PourSpeedMode {
    this.pourSpeed = this.pourSpeed === 'normal' ? 'fine' : 'normal';
    return this.pourSpeed;
  }

  public getTotalMl(): number {
    return (
      this.volumes.red +
      this.volumes.yellow +
      this.volumes.blue +
      this.volumes.white +
      this.volumes.black
    );
  }

  public getDropsRemaining(): number | null {
    const lvl = this.getCurrentLevel();
    if (lvl.type !== 'drop_budget' || !lvl.dropBudget) return null;
    return Math.max(0, lvl.dropBudget - this.dropsUsed);
  }

  public isPigmentAllowed(key: PigmentKey): boolean {
    const lvl = this.getCurrentLevel();
    return lvl.allowed.includes(key);
  }

  public isPigmentBroken(key: PigmentKey): boolean {
    const lvl = this.getCurrentLevel();
    return Boolean(lvl.brokenNozzles?.includes(key));
  }

  public startCampaignLevel(index: number, isRetry = false): void {
    const clamped = Math.max(0, Math.min(CAMPAIGN_LEVELS.length - 1, index));
    if (
      !isRetry &&
      this.mode === 'campaign' &&
      this.levelIndex !== clamped &&
      !this.hasEvaluatedStage &&
      this.levelElapsedSec > 3
    ) {
      this.platform.track('level_abandon', {
        levelId: this.getCurrentLevel().id,
        mixesUsed: this.mixesUsed,
        durationSec: Math.round(this.levelElapsedSec),
      });
    }

    this.mode = 'campaign';
    this.levelIndex = clamped;
    this.save.currentLevelIndex = clamped;
    this.persist();

    this.attemptNum = isRetry ? this.attemptNum + 1 : 1;
    this.initLevelRun();
  }

  public startDailyChallenge(slot = 0): void {
    this.dailyDateUtc = getUtcDateKey();
    this.dailyLevels = getDailyLevels(this.dailyDateUtc);
    this.mode = 'daily';
    this.dailySlot = Math.max(0, Math.min(2, slot));
    this.attemptNum = 1;
    this.initLevelRun();
  }

  public advanceToNextStage(): void {
    const lvl = this.getCurrentLevel();
    const stageCount = lvl.stages?.length ?? 1;
    if (this.stageIndex + 1 < stageCount) {
      this.stageIndex++;
      this.mixesUsed = 0;
      this.hasEvaluatedStage = false;
      this.lastEvaluation = null;
      this.resetCupToBase();
    }
  }

  public resetCupToBase(): void {
    const lvl = this.getCurrentLevel();
    this.dropsUsed = 0;
    this.mixProgress = 0;
    this.hasEvaluatedStage = false;
    this.lastEvaluation = null;

    if (lvl.type === 'rescue' && lvl.initialVolumes) {
      this.volumes = { ...lvl.initialVolumes };
      this.mixedRgb = mixPigments(this.volumes);
    } else {
      this.volumes = createEmptyVolumes();
      this.mixedRgb = [212, 216, 222];
    }
  }

  /**
   * Add continuous ml (Normal/Fine) or exact 1.5 ml drop (`drop_budget`).
   * Returns actual ml added (0 if full, broken, disallowed, or out of drops).
   */
  public addPigment(key: PigmentKey, requestedMl: number): number {
    const lvl = this.getCurrentLevel();
    if (!this.isPigmentAllowed(key) || this.isPigmentBroken(key)) return 0;
    if (lvl.type === 'boss_rush' && this.rushExpired) return 0;

    if (lvl.type === 'drop_budget') {
      const budget = lvl.dropBudget ?? 8;
      if (this.dropsUsed >= budget) return 0;
      const dropAmt = lvl.dropMl ?? DROP_ML;
      this.dropsUsed++;
      this.volumes[key] += dropAmt;
      this.mixedRgb = mixPigments(this.volumes);
      this.mixProgress = Math.max(0, this.mixProgress * 0.4);
      return dropAmt;
    }

    const remaining = Math.max(0, lvl.maxMl - this.getTotalMl());
    const added = Math.min(requestedMl, remaining);
    if (added <= 0) return 0;

    this.volumes[key] += added;
    this.mixedRgb = mixPigments(this.volumes);
    this.mixProgress = Math.max(0, this.mixProgress * 0.4);
    return added;
  }

  /**
   * Trigger the single 1.5s Peek on Flash Memory levels (Doc 02 §2.2).
   */
  public triggerMemoryPeek(): boolean {
    if (this.memoryPhase !== 'hidden' || this.peeksLeft <= 0) return false;
    this.peeksLeft--;
    this.memoryPhase = 'peeking';
    this.memoryTimer = 1.5;
    return true;
  }

  /**
   * Frame-rate independent timer update (Flash Memory curtain + Boss Rush clock).
   * Returns `{ rushJustExpired, memoryChanged }`.
   */
  public tickTimers(
    dt: number,
    isResultOpen: boolean
  ): { rushJustExpired: boolean; memoryChanged: boolean } {
    let rushJustExpired = false;
    let memoryChanged = false;

    if (!isResultOpen) {
      this.levelElapsedSec += dt;
    }

    if (this.memoryPhase === 'showing' || this.memoryPhase === 'peeking') {
      this.memoryTimer = Math.max(0, this.memoryTimer - dt);
      if (this.memoryTimer <= 0) {
        this.memoryPhase = 'hidden';
        memoryChanged = true;
      }
    }

    const lvl = this.getCurrentLevel();
    if (lvl.type === 'boss_rush' && !isResultOpen && !this.rushExpired) {
      this.rushTimer = Math.max(0, this.rushTimer - dt);
      if (this.rushTimer <= 0) {
        this.rushExpired = true;
        rushJustExpired = true;
      }
    }

    return { rushJustExpired, memoryChanged };
  }

  /**
   * Evaluate the mixed color using Kubelka-Munk + CIELAB ΔE and update progression.
   */
  public evaluateCurrentMix(): MixEvaluation {
    const lvl = this.getCurrentLevel();
    const stage = this.getActiveStage();

    this.mixesUsed++;
    this.hasEvaluatedStage = true;

    const { score, deltaE } = computeAccuracy(this.mixedRgb, stage.targetRgb);
    const stars = computeStars(score, lvl.passMin);
    const passed = score >= lvl.passMin;
    const mixedHex = rgbToHex(this.mixedRgb);
    const guidance = getColorGuidance(this.volumes, stage.recipe);
    const mixesLeft = Math.max(0, lvl.maxMixes - this.mixesUsed);

    this.platform.track('mix_evaluated', {
      levelId: lvl.id,
      score,
      deltaE,
      mixesUsed: this.mixesUsed,
      totalMl: Number(this.getTotalMl().toFixed(1)),
      passed,
    });

    const stageCount = stage.stageCount;
    const isFinalStage = this.stageIndex + 1 >= stageCount;

    let finalAverageScore = score;
    let finalStars = stars;
    let isNewClearOrImproved = false;
    let dailyJustCompleted = false;
    let dailyTotal300 = 0;

    if (passed) {
      this.stageScores[this.stageIndex] = score;

      // Boss Rush time bonus on non-final stage pass
      if (lvl.type === 'boss_rush' && !isFinalStage) {
        this.rushTimer += lvl.rushBonusSeconds ?? 12;
      }

      if (isFinalStage) {
        const scoresToAvg =
          stageCount > 1
            ? this.stageScores.slice(0, stageCount)
            : [score];
        finalAverageScore = Math.round(
          scoresToAvg.reduce((a, b) => a + b, 0) / scoresToAvg.length
        );
        finalStars = computeStars(finalAverageScore, lvl.passMin);

        if (this.mode === 'campaign') {
          const prev = this.save.levelRecords[lvl.id];
          if (!prev || finalAverageScore > prev.bestScore) {
            isNewClearOrImproved = true;
            this.save.levelRecords[lvl.id] = {
              bestScore: finalAverageScore,
              stars: Math.max(prev?.stars ?? 0, finalStars),
              mixedHex,
              targetHex: stage.targetHex,
              title: lvl.title,
            };
          } else if (finalStars > prev.stars) {
            prev.stars = finalStars;
          }

          if (this.levelIndex + 1 < CAMPAIGN_LEVELS.length) {
            this.save.highestUnlockedIndex = Math.max(
              this.save.highestUnlockedIndex,
              this.levelIndex + 1
            );
          }

          this.platform.track('level_complete', {
            levelId: lvl.id,
            finalScore: finalAverageScore,
            stars: finalStars,
            durationSec: Math.round(this.levelElapsedSec),
          });
          this.persist();
        } else {
          // Daily 3-Color recording
          const existing = this.getOrCreateTodayDaily();
          if (score > existing.scores[this.dailySlot]!) {
            existing.scores[this.dailySlot] = score;
            existing.hexes[this.dailySlot] = mixedHex;
          }
          existing.total =
            existing.scores[0] + existing.scores[1] + existing.scores[2];
          dailyTotal300 = existing.total;

          const allDone =
            existing.scores[0] > 0 &&
            existing.scores[1] > 0 &&
            existing.scores[2] > 0;
          if (allDone && !existing.completed) {
            existing.completed = true;
            dailyJustCompleted = true;

            const prevDay = getPreviousUtcDateKey(this.dailyDateUtc);
            if (this.save.lastCompletedDailyDate === prevDay) {
              this.save.dailyStreak += 1;
            } else if (this.save.lastCompletedDailyDate !== this.dailyDateUtc) {
              this.save.dailyStreak = 1;
            }
            this.save.lastCompletedDailyDate = this.dailyDateUtc;

            this.platform.track('daily_complete', {
              dateUtc: this.dailyDateUtc,
              totalScore300: existing.total,
              streakDays: this.save.dailyStreak,
            });
          }
          this.persist();
        }
      }
    }

    const evalResult: MixEvaluation = {
      score,
      deltaE,
      stars,
      passed,
      mixedRgb: [...this.mixedRgb] as RGBTuple,
      mixedHex,
      targetRgb: stage.targetRgb,
      targetHex: stage.targetHex,
      guidance,
      mixesLeft,
      isFinalStage,
      stageScores: [...this.stageScores],
      finalAverageScore,
      finalStars,
      isNewClearOrImproved,
      dailyJustCompleted,
      dailyTotal300,
    };

    this.lastEvaluation = evalResult;
    return evalResult;
  }

  public getOrCreateTodayDaily(): DailyRecord {
    const key = this.dailyDateUtc;
    let rec = this.save.dailyHistory[key];
    if (!rec) {
      rec = {
        dateUtc: key,
        scores: [0, 0, 0],
        hexes: ['#D8D1C4', '#D8D1C4', '#D8D1C4'],
        total: 0,
        completed: false,
      };
      this.save.dailyHistory[key] = rec;
    }
    return rec;
  }

  public getChapterCompletedCount(chapter: 1 | 2 | 3): number {
    let count = 0;
    for (const lvl of CAMPAIGN_LEVELS) {
      if (lvl.chapter === chapter && this.save.levelRecords[lvl.id]) {
        count++;
      }
    }
    return count;
  }

  private initLevelRun(): void {
    const lvl = this.getCurrentLevel();
    this.stageIndex = 0;
    this.stageScores = [];
    this.mixesUsed = 0;
    this.levelElapsedSec = 0;
    this.rushExpired = false;
    this.rushTimer = lvl.rushSeconds ?? 0;

    if (lvl.type === 'memory') {
      this.memoryPhase = 'showing';
      this.memoryTimer = lvl.peekSeconds ?? 4;
      this.peeksLeft = 1;
    } else {
      this.memoryPhase = 'none';
      this.memoryTimer = 0;
      this.peeksLeft = 0;
    }

    this.resetCupToBase();

    this.platform.track('level_start', {
      levelId: lvl.id,
      mechanicType: lvl.type,
      attemptNum: this.attemptNum,
    });
  }

  private loadSave(): SaveData {
    const raw = this.platform.loadData(SAVE_KEY);
    if (!raw) return createDefaultSave();
    try {
      const parsed = JSON.parse(raw) as Partial<SaveData>;
      return {
        ...createDefaultSave(),
        ...parsed,
        levelRecords: parsed.levelRecords ?? {},
        dailyHistory: parsed.dailyHistory ?? {},
      };
    } catch {
      return createDefaultSave();
    }
  }

  private persist(): void {
    try {
      this.platform.saveData(SAVE_KEY, JSON.stringify(this.save));
    } catch {
      // ignore storage serialization issues
    }
  }
}
