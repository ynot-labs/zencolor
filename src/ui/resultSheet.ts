/**
 * Zen Pigment — Frosted Washi Result Sheet & 90%+ 「極」 Hanko Stamp Ceremony
 * (Doc 01 §3, Doc 04 §1, Doc 05 §1.4).
 *
 * Strictly zero radial sunburst rays, zero ad/RV buttons, zero IAP prompts.
 * Celebration uses authentic vermilion hanko stamping (`mix-blend-mode: multiply`,
 * 2px tactile press bounce) + 14 slow-rising Kintsugi gold dust motes.
 */

import type { AudioEngine } from '../core/audioEngine.ts';
import type { GameStateManager, MixEvaluation } from '../core/gameState.ts';

export interface ResultSheetCallbacks {
  onTweakBatch: () => void;
  onRetryLevel: () => void;
  onNextStage: () => void;
  onNextLevel: () => void;
  onSaveDailyCard: () => void;
}

export class ResultSheet {
  private readonly root: HTMLElement;
  private readonly goldMotesLayer: HTMLDivElement;
  private readonly scoreEl: HTMLDivElement;
  private readonly starsEl: HTMLDivElement;
  private readonly verdictEl: HTMLDivElement;
  private readonly hintEl: HTMLDivElement;
  private readonly deltaEl: HTMLSpanElement;
  private readonly hankoStamp: HTMLDivElement;
  private readonly actionsEl: HTMLDivElement;

  private readonly audio: AudioEngine;
  private readonly callbacks: ResultSheetCallbacks;

  private isOpenState = false;
  private rollRafId = 0;

  constructor(
    mountRoot: HTMLElement,
    audio: AudioEngine,
    callbacks: ResultSheetCallbacks
  ) {
    this.audio = audio;
    this.callbacks = callbacks;

    this.goldMotesLayer = document.createElement('div');
    this.goldMotesLayer.className = 'gold-motes-layer';
    mountRoot.appendChild(this.goldMotesLayer);

    this.root = document.createElement('section');
    this.root.className = 'result-sheet';
    this.root.setAttribute('aria-live', 'polite');
    this.root.innerHTML = `
      <div class="result-card">
        <div id="hankoStamp" class="hanko-stamp" aria-hidden="true">極</div>

        <div class="result-header">
          <div class="result-score-block">
            <div id="resultScore" class="result-score">0%</div>
            <div class="result-sub-row">
              <div id="resultStars" class="result-stars"></div>
              <span id="resultDelta" class="result-delta">ΔE 0.0</span>
            </div>
          </div>
          <div class="result-copy">
            <div id="resultVerdict" class="result-verdict">Refined Match</div>
            <div id="resultHint" class="result-hint">Spot on!</div>
          </div>
        </div>

        <div id="resultActions" class="result-actions"></div>
      </div>
    `;
    mountRoot.appendChild(this.root);

    this.scoreEl = this.root.querySelector('#resultScore') as HTMLDivElement;
    this.starsEl = this.root.querySelector('#resultStars') as HTMLDivElement;
    this.verdictEl = this.root.querySelector('#resultVerdict') as HTMLDivElement;
    this.hintEl = this.root.querySelector('#resultHint') as HTMLDivElement;
    this.deltaEl = this.root.querySelector('#resultDelta') as HTMLSpanElement;
    this.hankoStamp = this.root.querySelector('#hankoStamp') as HTMLDivElement;
    this.actionsEl = this.root.querySelector('#resultActions') as HTMLDivElement;
  }

  public isOpen(): boolean {
    return this.isOpenState;
  }

  public hide(): void {
    this.isOpenState = false;
    if (this.rollRafId !== 0) {
      cancelAnimationFrame(this.rollRafId);
      this.rollRafId = 0;
    }
    this.root.classList.remove('is-open');
    this.hankoStamp.classList.remove('is-stamped');
    this.goldMotesLayer.innerHTML = '';
  }

  public show(evalResult: MixEvaluation, state: GameStateManager): void {
    this.hide();
    this.isOpenState = true;

    const lvl = state.getCurrentLevel();
    const isFinalMultiStage =
      evalResult.passed &&
      evalResult.isFinalStage &&
      evalResult.stageScores.length > 1;
    const displayScore = isFinalMultiStage
      ? evalResult.finalAverageScore
      : evalResult.score;
    const displayStars = isFinalMultiStage
      ? evalResult.finalStars
      : evalResult.stars;

    // Verdict copy (strictly native English, concise zen tone)
    if (displayScore >= 90) {
      this.verdictEl.textContent = 'Masterful Harmony';
    } else if (displayScore >= 82) {
      this.verdictEl.textContent = 'Graceful Balance';
    } else if (evalResult.passed) {
      this.verdictEl.textContent = 'Harmony Achieved';
    } else if (state.rushExpired) {
      this.verdictEl.textContent = 'Time Elapsed';
    } else {
      this.verdictEl.textContent = 'Almost There';
    }

    this.deltaEl.textContent = `ΔE ${evalResult.deltaE.toFixed(1)}`;
    this.hintEl.textContent =
      displayScore >= 96
        ? 'Indistinguishable to the naked eye.'
        : evalResult.guidance.shortHint;

    this.starsEl.innerHTML = [1, 2, 3]
      .map(
        (n) =>
          `<span class="star-glyph${n <= displayStars ? ' is-lit' : ''}">★</span>`
      )
      .join('');

    // Build Basic-Launch-compliant action buttons (zero RV/ad buttons)
    this.actionsEl.innerHTML = '';

    const canTweak =
      evalResult.mixesLeft > 0 &&
      displayScore < 100 &&
      !state.rushExpired &&
      !(evalResult.passed && !evalResult.isFinalStage);

    if (canTweak) {
      const tweakBtn = document.createElement('button');
      tweakBtn.type = 'button';
      tweakBtn.className = 'zen-btn';
      tweakBtn.textContent = `Tweak Batch (${evalResult.mixesLeft} left)`;
      tweakBtn.addEventListener('click', () => {
        this.hide();
        this.callbacks.onTweakBatch();
      });
      this.actionsEl.appendChild(tweakBtn);
    }

    if (evalResult.passed) {
      if (!evalResult.isFinalStage) {
        const nextStageBtn = document.createElement('button');
        nextStageBtn.type = 'button';
        nextStageBtn.className = 'zen-btn zen-btn-primary';
        nextStageBtn.textContent =
          lvl.type === 'boss_rush'
            ? `Next Color (+${lvl.rushBonusSeconds ?? 12}s)`
            : 'Next Tone';
        nextStageBtn.addEventListener('click', () => {
          this.hide();
          this.callbacks.onNextStage();
        });
        this.actionsEl.appendChild(nextStageBtn);
      } else {
        if (state.mode === 'daily' && state.dailySlot === 2) {
          const saveBtn = document.createElement('button');
          saveBtn.type = 'button';
          saveBtn.className = 'zen-btn';
          saveBtn.textContent = 'Save Card';
          saveBtn.addEventListener('click', () => {
            this.callbacks.onSaveDailyCard();
          });
          this.actionsEl.appendChild(saveBtn);
        }

        const nextBtn = document.createElement('button');
        nextBtn.type = 'button';
        nextBtn.className = 'zen-btn zen-btn-primary';
        if (state.mode === 'daily') {
          nextBtn.textContent =
            state.dailySlot < 2 ? `Next Daily (${state.dailySlot + 2}/3)` : 'Back to Atelier';
        } else {
          nextBtn.textContent =
            state.levelIndex + 1 < 30 ? 'Next Level' : 'Atelier Complete';
        }
        nextBtn.addEventListener('click', () => {
          this.hide();
          this.callbacks.onNextLevel();
        });
        this.actionsEl.appendChild(nextBtn);
      }
    } else if (evalResult.mixesLeft === 0 || state.rushExpired) {
      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'zen-btn zen-btn-primary';
      retryBtn.textContent = 'Try Again';
      retryBtn.addEventListener('click', () => {
        this.hide();
        this.callbacks.onRetryLevel();
      });
      this.actionsEl.appendChild(retryBtn);
    }

    requestAnimationFrame(() => {
      this.root.classList.add('is-open');
    });

    // 480ms score roll-up with crisp ticks every ~7 points (Doc 04 §1)
    this.animateScoreRoll(displayScore);
  }

  private animateScoreRoll(targetScore: number): void {
    const durationMs = 480;
    const start = performance.now();
    let lastTickScore = -10;

    const step = (now: number): void => {
      if (!this.isOpenState) return;
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = Math.round(eased * targetScore);
      this.scoreEl.textContent = `${current}%`;

      if (current - lastTickScore >= 7 && current > 0) {
        lastTickScore = current;
        this.audio.playScoreTick(t);
      }

      if (t < 1) {
        this.rollRafId = requestAnimationFrame(step);
      } else {
        this.rollRafId = 0;
        this.scoreEl.textContent = `${targetScore}%`;
        this.audio.playResult(targetScore);

        // Doc 05 §1.4: 90%+ Vermilion 「極」 Hanko Stamp + 14 rising Kintsugi gold motes
        if (targetScore >= 90) {
          this.hankoStamp.classList.add('is-stamped');
          this.audio.playHankoStamp();
          this.spawnGoldMotes(14);
        }
      }
    };

    this.rollRafId = requestAnimationFrame(step);
  }

  private spawnGoldMotes(count: number): void {
    this.goldMotesLayer.innerHTML = '';
    for (let i = 0; i < count; i++) {
      const mote = document.createElement('span');
      mote.className = 'gold-mote';
      const xPct = 36 + Math.random() * 28;
      const delayMs = Math.round(Math.random() * 420);
      const sizePx = 3 + Math.random() * 3.5;
      const driftX = (Math.random() - 0.5) * 34;
      mote.style.left = `${xPct}%`;
      mote.style.width = `${sizePx}px`;
      mote.style.height = `${sizePx}px`;
      mote.style.animationDelay = `${delayMs}ms`;
      mote.style.setProperty('--drift-x', `${driftX.toFixed(1)}px`);
      this.goldMotesLayer.appendChild(mote);
    }
  }
}
