import {
  BASIC_LAUNCH_FLAGS,
  type AnalyticsEventName,
  type AnalyticsPayloadMap,
  type DeviceType,
  type FeatureFlags,
  type HapticType,
  type MuteListener,
  type PlatformAdapter,
  type RewardedAdPlacement,
} from './adapter.ts';

/**
 * Minimal ambient type definitions for CrazyGames SDK v3 (`window.CrazyGames.SDK`).
 * Avoids pulling any external script at build time; safe when absent on localhost.
 */
interface CrazyGamesSystemInfo {
  device?: {
    type?: 'desktop' | 'tablet' | 'mobile';
  };
}

interface CrazyGamesSDKv3 {
  environment?: 'crazygames' | 'local' | 'disabled';
  init?: () => Promise<void>;
  game?: {
    loadingStart?: () => void;
    loadingStop?: () => void;
    gameplayStart?: () => void;
    gameplayStop?: () => void;
    happytime?: () => void;
    settings?: {
      muteAudio?: boolean;
    };
    addSettingsChangeListener?: (
      listener: (settings: { muteAudio?: boolean }) => void
    ) => void;
  };
  user?: {
    systemInfo?: CrazyGamesSystemInfo;
  };
  data?: {
    getItem?: (key: string) => string | null;
    setItem?: (key: string, value: string) => void;
    removeItem?: (key: string) => void;
  };
  ad?: {
    requestAd?: (
      type: 'midgame' | 'rewarded',
      callbacks?: {
        adStarted?: () => void;
        adFinished?: () => void;
        adError?: (error: unknown) => void;
      }
    ) => void;
  };
}

declare global {
  interface Window {
    CrazyGames?: {
      SDK?: CrazyGamesSDKv3;
    };
  }
}

const STORAGE_PREFIX = 'zen_pigment_v1_';
const LEGACY_STORAGE_PREFIX = 'iroha_zen_v1_';

/**
 * CrazyGames SDK v3 Adapter with seamless localhost mock fallback.
 *
 * Hard constraints enforced:
 * - Basic Launch: `featureFlags` defaults to `BASIC_LAUNCH_FLAGS` (no ads/IAP).
 * - Device type: strictly reads `sdk.user.systemInfo.device.type` when available;
 *   local fallback uses CSS media query `(pointer: coarse) and (hover: none)`
 *   and NEVER uses `ontouchstart`.
 */
export class CrazyGamesAdapter implements PlatformAdapter {
  public readonly featureFlags: FeatureFlags;
  public platformName: 'crazygames' | 'web_mock' = 'web_mock';

  private sdk: CrazyGamesSDKv3 | null = null;
  private initialized = false;
  private userMuted = false;
  private systemMuted = false;
  private visibilityMuted = false;
  private readonly muteListeners = new Set<MuteListener>();
  private gameplayActive = false;

  constructor(flags: FeatureFlags = BASIC_LAUNCH_FLAGS) {
    this.featureFlags = Object.freeze({ ...flags });
  }

  public async init(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;

    await this.ensureSdkScriptIfOnCrazyGames();

    const cgSdk = window.CrazyGames?.SDK ?? null;
    if (cgSdk) {
      try {
        if (typeof cgSdk.init === 'function') {
          await cgSdk.init();
        }
        this.sdk = cgSdk;
        this.platformName =
          cgSdk.environment === 'crazygames' ? 'crazygames' : 'web_mock';

        if (cgSdk.game?.settings?.muteAudio) {
          this.systemMuted = true;
        }

        cgSdk.game?.addSettingsChangeListener?.((settings) => {
          if (typeof settings.muteAudio === 'boolean') {
            this.systemMuted = settings.muteAudio;
            this.emitMuteState();
          }
        });
      } catch {
        // Graceful fallback on localhost or preview sandboxes without SDK script
        this.sdk = null;
        this.platformName = 'web_mock';
      }
    }

    this.bindVisibilityListeners();
  }

  private ensureSdkScriptIfOnCrazyGames(): Promise<void> {
    if (typeof window === 'undefined' || window.CrazyGames?.SDK) {
      return Promise.resolve();
    }
    const host = window.location.hostname.toLowerCase();
    const isCrazyHost =
      host.endsWith('crazygames.com') ||
      host.endsWith('crazygames.dev') ||
      host.endsWith('1001juegos.com');
    if (!isCrazyHost) {
      return Promise.resolve();
    }

    return new Promise<void>((resolve) => {
      const script = document.createElement('script');
      script.src = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => resolve();
      document.head.appendChild(script);
    });
  }

  public getDeviceType(): DeviceType {
    const sdkType = this.sdk?.user?.systemInfo?.device?.type;
    if (sdkType === 'desktop' || sdkType === 'tablet' || sdkType === 'mobile') {
      return sdkType;
    }

    // Standalone/localhost fallback WITHOUT `ontouchstart` (avoids false positives on
    // touchscreen Windows laptops per CrazyGames Technical Requirements).
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const coarseOnly = window.matchMedia('(pointer: coarse) and (hover: none)').matches;
      if (coarseOnly) {
        const minDim = Math.min(window.innerWidth, window.innerHeight);
        return minDim >= 640 ? 'tablet' : 'mobile';
      }
    }
    return 'desktop';
  }

  public isDesktopKeyboardEnabled(): boolean {
    return this.getDeviceType() === 'desktop';
  }

  public loadingStart(): void {
    try {
      this.sdk?.game?.loadingStart?.();
    } catch {
      // ignore in mock mode
    }
  }

  public loadingStop(): void {
    try {
      this.sdk?.game?.loadingStop?.();
    } catch {
      // ignore in mock mode
    }
  }

  public gameplayStart(): void {
    if (this.gameplayActive) return;
    this.gameplayActive = true;
    try {
      this.sdk?.game?.gameplayStart?.();
    } catch {
      // ignore in mock mode
    }
  }

  public gameplayStop(): void {
    if (!this.gameplayActive) return;
    this.gameplayActive = false;
    try {
      this.sdk?.game?.gameplayStop?.();
    } catch {
      // ignore in mock mode
    }
  }

  public happytime(): void {
    try {
      this.sdk?.game?.happytime?.();
    } catch {
      // ignore in mock mode
    }
  }

  public loadData(key: string): string | null {
    const readKey = (prefix: string): string | null => {
      const fullKey = `${prefix}${key}`;
      try {
        const sdkVal = this.sdk?.data?.getItem?.(fullKey);
        if (typeof sdkVal === 'string') return sdkVal;
      } catch {
        // fall through to localStorage
      }
      try {
        return window.localStorage.getItem(fullKey);
      } catch {
        return null;
      }
    };

    const current = readKey(STORAGE_PREFIX);
    if (current !== null) return current;
    return readKey(LEGACY_STORAGE_PREFIX);
  }

  public saveData(key: string, value: string): void {
    const fullKey = `${STORAGE_PREFIX}${key}`;
    try {
      this.sdk?.data?.setItem?.(fullKey, value);
    } catch {
      // ignore SDK storage failures in mock mode
    }
    try {
      window.localStorage.setItem(fullKey, value);
    } catch {
      // ignore quota / private mode errors
    }
  }

  public removeData(key: string): void {
    const fullKey = `${STORAGE_PREFIX}${key}`;
    try {
      this.sdk?.data?.removeItem?.(fullKey);
    } catch {
      // ignore
    }
    try {
      window.localStorage.removeItem(fullKey);
    } catch {
      // ignore
    }
  }

  public isMuted(): boolean {
    return this.userMuted || this.systemMuted || this.visibilityMuted;
  }

  public setMuted(muted: boolean): void {
    this.userMuted = muted;
    if (!muted && typeof document !== 'undefined') {
      this.visibilityMuted = document.hidden;
    }
    this.emitMuteState();
  }

  public onMuteChange(listener: MuteListener): () => void {
    this.muteListeners.add(listener);
    return () => {
      this.muteListeners.delete(listener);
    };
  }

  public haptic(_type: HapticType): void {
    // No-op on Web; wired to Capacitor Haptics in Phase 3.
  }

  public track<K extends AnalyticsEventName>(
    eventName: K,
    payload: AnalyticsPayloadMap[K]
  ): void {
    if (import.meta.env.DEV) {
      console.info(`[ZenPigment:track] ${eventName}`, payload);
    }
  }

  public async requestRewardedAd(_placement: RewardedAdPlacement): Promise<boolean> {
    if (!this.featureFlags.adsEnabled) {
      return false;
    }
    return this.invokeCrazyGamesAd('rewarded');
  }

  public async requestMidrollAd(): Promise<boolean> {
    if (!this.featureFlags.adsEnabled) {
      return false;
    }
    return this.invokeCrazyGamesAd('midgame');
  }

  public async requestPurchase(_productId: string): Promise<boolean> {
    if (!this.featureFlags.iapEnabled) {
      return false;
    }
    return false;
  }

  private invokeCrazyGamesAd(type: 'midgame' | 'rewarded'): Promise<boolean> {
    const requestAd = this.sdk?.ad?.requestAd;
    if (!requestAd) return Promise.resolve(false);

    return new Promise<boolean>((resolve) => {
      this.gameplayStop();
      this.systemMuted = true;
      this.emitMuteState();

      requestAd(type, {
        adStarted: () => {
          // Audio already muted above
        },
        adFinished: () => {
          this.systemMuted = Boolean(this.sdk?.game?.settings?.muteAudio);
          this.emitMuteState();
          resolve(true);
        },
        adError: () => {
          this.systemMuted = Boolean(this.sdk?.game?.settings?.muteAudio);
          this.emitMuteState();
          resolve(false);
        },
      });
    });
  }

  private bindVisibilityListeners(): void {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;

    const handleVisibility = (): void => {
      this.visibilityMuted = document.hidden;
      this.emitMuteState();
    };

    const handleBlur = (): void => {
      this.visibilityMuted = true;
      this.emitMuteState();
    };

    const handleFocus = (): void => {
      this.visibilityMuted = document.hidden;
      this.emitMuteState();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);
  }

  private emitMuteState(): void {
    const muted = this.isMuted();
    for (const listener of this.muteListeners) {
      listener(muted);
    }
  }
}

export const platform: PlatformAdapter = new CrazyGamesAdapter(BASIC_LAUNCH_FLAGS);
