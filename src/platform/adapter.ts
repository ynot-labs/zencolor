/**
 * PlatformAdapter — Unified Cross-Platform Abstraction Layer
 *
 * Phase 1 (CrazyGames Basic Launch):
 *   adsEnabled = false, iapEnabled = false.
 *   NO ad buttons, fake RV popups, or IAP entrypoints may be rendered or triggered.
 *
 * Phase 2 (CrazyGames Full Launch):
 *   Flip adsEnabled = true to enable CrazyGames SDK v3 Rewarded & Midroll hooks.
 *
 * Phase 3 (Capacitor iOS / Android):
 *   Implement CapacitorAdapter with Haptics, AdMob/MAX, and StoreKit/Play Billing.
 */

export type DeviceType = 'desktop' | 'tablet' | 'mobile';

export type HapticType = 'pour_drip' | 'stir_tick' | 'seal_stamp';

export type RewardedAdPlacement = 'formula_radar' | 'undo_pour' | 'extra_mix';

export interface FeatureFlags {
  readonly adsEnabled: boolean;
  readonly iapEnabled: boolean;
  readonly hapticsEnabled: boolean;
}

/**
 * Basic Launch default flags — strictly zero monetization UI or calls.
 */
export const BASIC_LAUNCH_FLAGS: FeatureFlags = Object.freeze({
  adsEnabled: false,
  iapEnabled: false,
  hapticsEnabled: false,
});

export interface AnalyticsPayloadMap {
  session_start: {
    deviceType: DeviceType;
    viewport: string;
    skin: string;
  };
  level_start: {
    levelId: number | string;
    mechanicType: string;
    attemptNum: number;
  };
  mix_evaluated: {
    levelId: number | string;
    score: number;
    deltaE: number;
    mixesUsed: number;
    totalMl: number;
    passed: boolean;
  };
  level_complete: {
    levelId: number | string;
    finalScore: number;
    stars: number;
    durationSec: number;
  };
  level_abandon: {
    levelId: number | string;
    mixesUsed: number;
    durationSec: number;
  };
  daily_complete: {
    dateUtc: string;
    totalScore300: number;
    streakDays: number;
  };
}

export type AnalyticsEventName = keyof AnalyticsPayloadMap;

export type MuteListener = (muted: boolean) => void;

export interface PlatformAdapter {
  readonly platformName: 'crazygames' | 'web_mock' | 'capacitor';
  readonly featureFlags: FeatureFlags;

  /** Initialize underlying SDK (safe on localhost without network). */
  init(): Promise<void>;

  /**
   * Device classification strictly via SDK systemInfo (never `ontouchstart`).
   * Used to decide whether desktop keyboard hints (1-5 / Space / M) are shown.
   */
  getDeviceType(): DeviceType;
  isDesktopKeyboardEnabled(): boolean;

  /** CrazyGames SDK v3 lifecycle signals. */
  loadingStart(): void;
  loadingStop(): void;
  gameplayStart(): void;
  gameplayStop(): void;
  happytime(): void;

  /** Persistent storage (CrazyGames Data Module + LocalStorage fallback). */
  loadData(key: string): string | null;
  saveData(key: string, value: string): void;
  removeData(key: string): void;

  /** Audio focus & global mute hooks. */
  isMuted(): boolean;
  setMuted(muted: boolean): void;
  onMuteChange(listener: MuteListener): () => void;

  /** Tactile feedback stub (no-op on Web; Capacitor Haptics in Phase 3). */
  haptic(type: HapticType): void;

  /** Lightweight funnel analytics (Doc 05). */
  track<K extends AnalyticsEventName>(
    eventName: K,
    payload: AnalyticsPayloadMap[K]
  ): void;

  /**
   * Reserved monetization hooks for Phase 2 / Phase 3.
   * Always resolve to `false` when `featureFlags.adsEnabled` / `iapEnabled` is false.
   */
  requestRewardedAd(placement: RewardedAdPlacement): Promise<boolean>;
  requestMidrollAd(): Promise<boolean>;
  requestPurchase(productId: string): Promise<boolean>;
}
