/**
 * Zen Pigment — Washi Gameplay HUD Controller & Lv 1 Silent Onboarding (Doc 01 §3, Doc 05 §4)
 *
 * Strictly English-first localization, zero tutorial popups, zero ad/RV/IAP buttons,
 * desktop keyboard hints (1-5 / Space / F / M) gated solely on `platform.isDesktopKeyboardEnabled()`.
 */

import { PIGMENTS, PIGMENT_KEYS, rgbToHex, type PigmentKey } from '../core/colorEngine.ts';
import type { GameStateManager } from '../core/gameState.ts';
import type { PlatformAdapter } from '../platform/adapter.ts';

export interface HudCallbacks {
  onPourStart: (key: PigmentKey) => void;
  onPourStop: (key: PigmentKey) => void;
  onDropTap: (key: PigmentKey) => void;
  onStirPress: () => void;
  onStirRelease: () => void;
  onReset: () => void;
  onToggleSpeed: () => void;
  onPeekMemory: () => void;
  onOpenDrawer: (tab: 'chapters' | 'daily' | 'swatches' | 'vessels') => void;
  onToggleMute: () => void;
}

const ICON_SOUND_ON = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`;
const ICON_SOUND_OFF = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/></svg>`;

export class HudController {
  public readonly canvasHost: HTMLDivElement;

  private readonly state: GameStateManager;
  private readonly platform: PlatformAdapter;
  private readonly callbacks: HudCallbacks;
  private readonly showDesktopKeys: boolean;

  private readonly levelPillBtn: HTMLButtonElement;
  private readonly swatchCard: HTMLDivElement;
  private readonly targetSwatch: HTMLDivElement;
  private readonly yoursSwatch: HTMLDivElement;
  private readonly swatchTitle: HTMLDivElement;
  private readonly swatchMeta: HTMLDivElement;
  private readonly mechanicBadge: HTMLSpanElement;
  private readonly stageDotsEl: HTMLDivElement;
  private readonly memoryCurtain: HTMLDivElement;
  private readonly peekBtn: HTMLButtonElement;
  private readonly timerPill: HTMLDivElement;
  private readonly dailyBtn: HTMLButtonElement;
  private readonly galleryBtn: HTMLButtonElement;
  private readonly muteBtn: HTMLButtonElement;

  private readonly stirGuide: HTMLDivElement;
  private readonly stirStatus: HTMLDivElement;
  private readonly stirBarFill: HTMLDivElement;
  private readonly stirPct: HTMLSpanElement;

  private readonly dropCounter: HTMLDivElement;
  private readonly speedBtn: HTMLButtonElement;
  private readonly stirBtn: HTMLButtonElement;
  private readonly resetBtn: HTMLButtonElement;
  private readonly pigmentButtons = new Map<PigmentKey, HTMLButtonElement>();

  // Doc 05 §4 Silent Onboarding flags (Lv 1 only, zero text modals)
  private onboardingPourHeldSec = 0;
  private onboardingDishGlowDismissed = false;
  private onboardingSwirlDismissed = false;

  constructor(
    mountRoot: HTMLElement,
    state: GameStateManager,
    platform: PlatformAdapter,
    callbacks: HudCallbacks
  ) {
    this.state = state;
    this.platform = platform;
    this.callbacks = callbacks;
    this.showDesktopKeys = platform.isDesktopKeyboardEnabled();

    if (state.save.onboardingCompleted) {
      this.onboardingDishGlowDismissed = true;
      this.onboardingSwirlDismissed = true;
    }

    mountRoot.innerHTML = `
      <div class="atelier-root">
        <div id="canvasHost" class="atelier-canvas-host"></div>

        <header class="hud-top">
          <div class="brand-cluster">
            <button id="levelPillBtn" type="button" class="level-pill" aria-label="Open Chapters">
              <span class="hanko-mini" aria-hidden="true">彩</span>
              <span class="level-pill-text">
                <span class="brand-title">Zen Pigment</span>
                <span id="levelSubLabel" class="brand-sub">Lv 1 · Ch 1</span>
              </span>
            </button>
          </div>

          <div id="swatchCard" class="swatch-card" aria-live="polite">
            <div class="swatch-visual-wrap">
              <div id="targetSwatch" class="swatch-chip swatch-target">
                <div id="memoryCurtain" class="memory-curtain" hidden>
                  <span class="curtain-label">?</span>
                </div>
              </div>
              <div id="yoursSwatch" class="swatch-chip swatch-yours" hidden></div>
            </div>

            <div class="swatch-meta">
              <div class="swatch-title-row">
                <div id="swatchTitle" class="swatch-name">Chalk Mustard</div>
                <span id="mechanicBadge" class="mechanic-badge">Classic</span>
              </div>
              <div id="swatchMeta" class="swatch-stats">Mixes 3/3 · 0.0 ml</div>
              <div id="stageDots" class="stage-dots" hidden></div>
            </div>

            <button id="peekBtn" type="button" class="peek-btn" hidden>Peek 1.5s</button>
            <div id="timerPill" class="timer-pill" hidden>60s</div>
          </div>

          <div class="hud-actions">
            <button id="dailyBtn" type="button" class="pill-btn" title="Daily 3-Color Challenge">
              <span class="pill-dot"></span>
              <span id="dailyBtnLabel">Daily</span>
            </button>
            <button id="galleryBtn" type="button" class="pill-btn" title="Chapters, Gallery & Vessels">
              <span id="starsLabel">0 ★</span>
            </button>
            <button
              id="muteBtn"
              type="button"
              class="icon-btn"
              aria-label="Toggle Sound"
              title="${this.showDesktopKeys ? 'Mute (M)' : 'Mute'}"
            ></button>
          </div>
        </header>

        <!-- Lv 1 Silent Onboarding 120° Dashed Swirl Hint (Zero Text Modal) -->
        <div id="stirGuide" class="stir-guide">
          <svg width="118" height="118" viewBox="0 0 120 120" fill="none">
            <path
              d="M 28 32 A 46 46 0 0 1 102 68"
              stroke="#24211C"
              stroke-width="2.6"
              stroke-linecap="round"
              stroke-dasharray="7 6"
              opacity="0.72"
            />
            <path
              d="M 95 61 L 103 70 L 109 59"
              stroke="#24211C"
              stroke-width="2.6"
              stroke-linecap="round"
              stroke-linejoin="round"
              opacity="0.82"
            />
          </svg>
          ${this.showDesktopKeys ? '<span class="guide-space-pill">Space</span>' : ''}
        </div>

        <div id="stirStatus" class="stir-status">
          <span>Mixing</span>
          <div class="stir-bar-track">
            <div id="stirBarFill" class="stir-bar-fill"></div>
          </div>
          <span id="stirPct">0%</span>
        </div>

        <footer class="hud-bottom">
          <div id="dropCounter" class="drop-counter" hidden>8 drops left</div>

          <div id="pigmentGroup" class="pigment-group">
            ${PIGMENT_KEYS.map((key) => {
              const p = PIGMENTS[key];
              return `
                <button
                  type="button"
                  class="pigment-dish"
                  data-pigment="${key}"
                  aria-label="Pour ${p.name}"
                >
                  <span class="pigment-well" style="background:${p.hex}"></span>
                  <span class="broken-mark" aria-hidden="true">×</span>
                  ${this.showDesktopKeys ? `<span class="key-badge">${p.key}</span>` : ''}
                </button>
              `;
            }).join('')}
          </div>

          <div class="dock-divider" aria-hidden="true"></div>

          <div class="action-group">
            <button id="speedBtn" type="button" class="zen-btn zen-btn-subtle" title="Toggle Pour Speed">
              <span id="speedLabel">Normal</span>
              ${this.showDesktopKeys ? '<span class="inline-key">F</span>' : ''}
            </button>
            <button id="stirBtn" type="button" class="zen-btn zen-btn-primary" disabled>
              <span>Stir</span>
              ${this.showDesktopKeys ? '<span class="inline-key">Space</span>' : ''}
            </button>
            <button id="resetBtn" type="button" class="zen-btn" disabled>Clear</button>
          </div>
        </footer>
      </div>
    `;

    this.canvasHost = mountRoot.querySelector('#canvasHost') as HTMLDivElement;
    this.levelPillBtn = mountRoot.querySelector('#levelPillBtn') as HTMLButtonElement;
    this.swatchCard = mountRoot.querySelector('#swatchCard') as HTMLDivElement;
    this.targetSwatch = mountRoot.querySelector('#targetSwatch') as HTMLDivElement;
    this.yoursSwatch = mountRoot.querySelector('#yoursSwatch') as HTMLDivElement;
    this.swatchTitle = mountRoot.querySelector('#swatchTitle') as HTMLDivElement;
    this.swatchMeta = mountRoot.querySelector('#swatchMeta') as HTMLDivElement;
    this.mechanicBadge = mountRoot.querySelector('#mechanicBadge') as HTMLSpanElement;
    this.stageDotsEl = mountRoot.querySelector('#stageDots') as HTMLDivElement;
    this.memoryCurtain = mountRoot.querySelector('#memoryCurtain') as HTMLDivElement;
    this.peekBtn = mountRoot.querySelector('#peekBtn') as HTMLButtonElement;
    this.timerPill = mountRoot.querySelector('#timerPill') as HTMLDivElement;
    this.dailyBtn = mountRoot.querySelector('#dailyBtn') as HTMLButtonElement;
    this.galleryBtn = mountRoot.querySelector('#galleryBtn') as HTMLButtonElement;
    this.muteBtn = mountRoot.querySelector('#muteBtn') as HTMLButtonElement;

    this.stirGuide = mountRoot.querySelector('#stirGuide') as HTMLDivElement;
    this.stirStatus = mountRoot.querySelector('#stirStatus') as HTMLDivElement;
    this.stirBarFill = mountRoot.querySelector('#stirBarFill') as HTMLDivElement;
    this.stirPct = mountRoot.querySelector('#stirPct') as HTMLSpanElement;

    this.dropCounter = mountRoot.querySelector('#dropCounter') as HTMLDivElement;
    this.speedBtn = mountRoot.querySelector('#speedBtn') as HTMLButtonElement;
    this.stirBtn = mountRoot.querySelector('#stirBtn') as HTMLButtonElement;
    this.resetBtn = mountRoot.querySelector('#resetBtn') as HTMLButtonElement;

    for (const key of PIGMENT_KEYS) {
      const btn = mountRoot.querySelector<HTMLButtonElement>(`[data-pigment="${key}"]`);
      if (btn) this.pigmentButtons.set(key, btn);
    }

    this.bindEvents();
    this.updateMuteIcon();
  }

  public setPouringVisual(key: PigmentKey, active: boolean): void {
    this.pigmentButtons.get(key)?.classList.toggle('is-pouring', active);
  }

  public clearAllPourVisuals(): void {
    for (const btn of this.pigmentButtons.values()) {
      btn.classList.remove('is-pouring');
    }
  }

  public notifyPourElapsed(dt: number): void {
    if (!this.onboardingDishGlowDismissed) {
      this.onboardingPourHeldSec += dt;
      if (this.onboardingPourHeldSec >= 0.4) {
        this.onboardingDishGlowDismissed = true;
      }
    }
  }

  public notifyFirstStir(): void {
    if (!this.onboardingSwirlDismissed) {
      this.onboardingSwirlDismissed = true;
      this.onboardingDishGlowDismissed = true;
      this.state.markOnboardingCompleted();
    }
  }

  public updateMuteIcon(): void {
    const muted = this.platform.isMuted();
    this.muteBtn.classList.toggle('is-muted', muted);
    this.muteBtn.innerHTML = muted ? ICON_SOUND_OFF : ICON_SOUND_ON;
    this.muteBtn.setAttribute('aria-pressed', String(muted));
  }

  public sync(opts: {
    isStirring: boolean;
    isStickLifting: boolean;
    isRevealSplit: boolean;
  }): void {
    const lvl = this.state.getCurrentLevel();
    const stage = this.state.getActiveStage();
    const totalMl = this.state.getTotalMl();
    const hasPaint = totalMl >= 0.2;
    const mixesLeft = Math.max(0, lvl.maxMixes - this.state.mixesUsed);

    // Top-left Level Pill
    const subLabel = this.levelPillBtn.querySelector('#levelSubLabel');
    if (subLabel) {
      subLabel.textContent =
        this.state.mode === 'daily'
          ? `Daily ${this.state.dailySlot + 1}/3`
          : `Lv ${lvl.levelNum} · Ch ${lvl.chapter}`;
    }

    // Center Swatch Card
    this.targetSwatch.style.backgroundColor = stage.targetHex;
    this.swatchTitle.textContent = stage.title;
    this.mechanicBadge.textContent = lvl.tag;
    this.mechanicBadge.classList.toggle('is-special', lvl.type !== 'standard');

    // Split Reveal Comparison (Target vs Yours)
    this.swatchCard.classList.toggle('is-split', opts.isRevealSplit);
    this.yoursSwatch.hidden = !opts.isRevealSplit;
    if (opts.isRevealSplit) {
      this.yoursSwatch.style.backgroundColor = rgbToHex(this.state.mixedRgb);
    }

    // Flash Memory Curtain + Peek button
    const curtainHidden = this.state.memoryPhase === 'hidden' && !opts.isRevealSplit;
    this.memoryCurtain.hidden = !curtainHidden;
    this.peekBtn.hidden = !(curtainHidden && this.state.peeksLeft > 0);

    // Boss Rush Timer
    if (lvl.type === 'boss_rush') {
      this.timerPill.hidden = false;
      const secs = Math.ceil(this.state.rushTimer);
      this.timerPill.textContent = `${secs}s`;
      this.timerPill.classList.toggle('is-urgent', secs <= 12);
    } else {
      this.timerPill.hidden = true;
    }

    // Dual-Tone / Boss Rush stage dots
    if (stage.stageCount > 1) {
      this.stageDotsEl.hidden = false;
      this.stageDotsEl.innerHTML = Array.from({ length: stage.stageCount }, (_, i) => {
        const done = i < this.state.stageIndex;
        const active = i === this.state.stageIndex;
        return `<span class="stage-dot${done ? ' is-done' : active ? ' is-active' : ''}"></span>`;
      }).join('');
    } else {
      this.stageDotsEl.hidden = true;
    }

    // Subtitle metadata
    if (lvl.type === 'memory' && this.state.memoryPhase === 'showing') {
      this.swatchMeta.textContent = `Memorize · ${this.state.memoryTimer.toFixed(1)}s`;
    } else if (lvl.type === 'memory' && this.state.memoryPhase === 'peeking') {
      this.swatchMeta.textContent = `Peeking · ${this.state.memoryTimer.toFixed(1)}s`;
    } else {
      this.swatchMeta.textContent = `Mix ${mixesLeft}/${lvl.maxMixes} · ${totalMl.toFixed(1)} ml · Pass ${lvl.passMin}%`;
    }

    // Top-right Daily & Stars
    const dailyLabel = this.dailyBtn.querySelector('#dailyBtnLabel');
    if (dailyLabel) {
      dailyLabel.textContent =
        this.state.save.dailyStreak > 0
          ? `Daily · ${this.state.save.dailyStreak}d`
          : 'Daily';
    }
    this.dailyBtn.classList.toggle('is-active', this.state.mode === 'daily');

    const starsLabel = this.galleryBtn.querySelector('#starsLabel');
    if (starsLabel) {
      starsLabel.textContent = `${this.state.getTotalStars()} ★`;
    }

    // Drop Budget counter vs Normal/Fine pour toggle
    const dropsLeft = this.state.getDropsRemaining();
    if (dropsLeft !== null) {
      this.dropCounter.hidden = false;
      this.dropCounter.textContent = `${dropsLeft} / ${lvl.dropBudget ?? 8} drops`;
      this.dropCounter.classList.toggle('is-empty', dropsLeft === 0);
      this.speedBtn.hidden = true;
    } else {
      this.dropCounter.hidden = true;
      this.speedBtn.hidden = false;
      const speedLabel = this.speedBtn.querySelector('#speedLabel');
      if (speedLabel) {
        speedLabel.textContent = this.state.pourSpeed === 'fine' ? 'Fine' : 'Normal';
      }
      this.speedBtn.classList.toggle('is-fine', this.state.pourSpeed === 'fine');
    }

    // Pigment dishes availability, broken nozzles & Lv 1 Silent Onboarding breathing rings
    const isLv1Onboarding =
      this.state.mode === 'campaign' &&
      lvl.levelNum === 1 &&
      !this.onboardingDishGlowDismissed;

    for (const key of PIGMENT_KEYS) {
      const btn = this.pigmentButtons.get(key);
      if (!btn) continue;

      const broken = this.state.isPigmentBroken(key);
      const allowed = this.state.isPigmentAllowed(key);

      // Hide locked Black on Lv 1-4 (unless broken_nozzle which stays visible with lock)
      btn.hidden = !allowed && !broken;
      btn.classList.toggle('is-broken', broken);
      btn.disabled = broken || opts.isStickLifting || (dropsLeft !== null && dropsLeft <= 0);

      const shouldPulse =
        isLv1Onboarding && (key === 'yellow' || key === 'white');
      btn.classList.toggle('is-onboard-glow', shouldPulse);
    }

    // Lv 1 Silent Onboarding 120° swirl arc (shows once >= 4.0 ml until first stir)
    const showSwirlArc =
      this.state.mode === 'campaign' &&
      lvl.levelNum === 1 &&
      !this.onboardingSwirlDismissed &&
      totalMl >= 4.0 &&
      !opts.isStirring &&
      !opts.isRevealSplit;
    this.stirGuide.classList.toggle('is-visible', showSwirlArc);

    // Stir progress bar
    const showStirBar =
      (opts.isStirring || this.state.mixProgress > 0.01) &&
      this.state.mixProgress < 1;
    this.stirStatus.classList.toggle('is-visible', showStirBar);
    const pct = Math.round(this.state.mixProgress * 100);
    this.stirBarFill.style.width = `${pct}%`;
    this.stirPct.textContent = `${pct}%`;

    // Bottom action buttons
    this.stirBtn.disabled = !hasPaint || opts.isStickLifting || this.state.rushExpired;
    this.resetBtn.textContent = lvl.type === 'rescue' ? 'Reset Base' : 'Clear';
    this.resetBtn.disabled =
      opts.isStickLifting ||
      (lvl.type !== 'rescue' && !hasPaint && this.state.mixProgress === 0);
  }

  private bindEvents(): void {
    this.levelPillBtn.addEventListener('click', () => {
      this.callbacks.onOpenDrawer('chapters');
    });

    this.dailyBtn.addEventListener('click', () => {
      this.callbacks.onOpenDrawer('daily');
    });

    this.galleryBtn.addEventListener('click', () => {
      this.callbacks.onOpenDrawer('swatches');
    });

    this.muteBtn.addEventListener('click', () => {
      this.callbacks.onToggleMute();
    });

    this.peekBtn.addEventListener('click', () => {
      this.callbacks.onPeekMemory();
    });

    this.speedBtn.addEventListener('click', () => {
      this.callbacks.onToggleSpeed();
    });

    this.resetBtn.addEventListener('click', () => {
      this.callbacks.onReset();
    });

    this.stirBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.callbacks.onStirPress();
    });
    const releaseStir = (): void => {
      this.callbacks.onStirRelease();
    };
    this.stirBtn.addEventListener('pointerup', releaseStir);
    this.stirBtn.addEventListener('pointercancel', releaseStir);

    for (const key of PIGMENT_KEYS) {
      const btn = this.pigmentButtons.get(key);
      if (!btn) continue;

      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (btn.disabled) return;
        if (this.state.getCurrentLevel().type === 'drop_budget') {
          this.callbacks.onDropTap(key);
          return;
        }
        btn.setPointerCapture(e.pointerId);
        this.callbacks.onPourStart(key);
      });

      const endPour = (): void => {
        this.callbacks.onPourStop(key);
      };
      btn.addEventListener('pointerup', endPour);
      btn.addEventListener('pointercancel', endPour);
      btn.addEventListener('lostpointercapture', endPour);
    }
  }
}
