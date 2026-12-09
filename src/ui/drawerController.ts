/**
 * Zen Pigment — Atelier Drawer (Chapters + One Chapter One Masterpiece,
 * Daily 3-Color + Share Card, Swatch Book Gallery, Star-Unlocked Ceramic Vessels).
 */

import {
  CAMPAIGN_LEVELS,
  CHAPTERS,
  VESSEL_SKIN_LIST,
  getLevelChapterLevels,
} from '../core/levels.ts';
import type { GameStateManager } from '../core/gameState.ts';
import type { VesselSkinId } from '../render/vesselRig.ts';
import {
  downloadWashiShareCard,
  renderChapterMasterpieceSvg,
} from './masterpieceArt.ts';

export type DrawerTab = 'chapters' | 'daily' | 'swatches' | 'vessels';

export interface DrawerCallbacks {
  onSelectCampaignLevel: (index: number) => void;
  onStartDaily: (slot: number) => void;
  onSelectVessel: (skin: VesselSkinId) => void;
  onClose?: () => void;
}

export class DrawerController {
  private readonly backdrop: HTMLDivElement;
  private readonly bodyEl: HTMLDivElement;
  private readonly tabButtons = new Map<DrawerTab, HTMLButtonElement>();
  private readonly state: GameStateManager;
  private readonly callbacks: DrawerCallbacks;

  private activeTab: DrawerTab = 'chapters';
  private openState = false;

  constructor(
    mountRoot: HTMLElement,
    state: GameStateManager,
    callbacks: DrawerCallbacks
  ) {
    this.state = state;
    this.callbacks = callbacks;

    this.backdrop = document.createElement('div');
    this.backdrop.className = 'drawer-backdrop';
    this.backdrop.innerHTML = `
      <aside class="drawer-panel" role="dialog" aria-modal="true" aria-label="Atelier Collection">
        <div class="drawer-header">
          <div class="drawer-tabs" role="tablist">
            <button type="button" class="drawer-tab" data-tab="chapters">Chapters</button>
            <button type="button" class="drawer-tab" data-tab="daily">Daily</button>
            <button type="button" class="drawer-tab" data-tab="swatches">Swatches</button>
            <button type="button" class="drawer-tab" data-tab="vessels">Vessels</button>
          </div>
          <button type="button" id="drawerCloseBtn" class="icon-btn" aria-label="Close">×</button>
        </div>
        <div id="drawerBody" class="drawer-body"></div>
      </aside>
    `;
    mountRoot.appendChild(this.backdrop);

    this.bodyEl = this.backdrop.querySelector('#drawerBody') as HTMLDivElement;

    for (const btn of this.backdrop.querySelectorAll<HTMLButtonElement>('[data-tab]')) {
      const tab = btn.dataset.tab as DrawerTab;
      this.tabButtons.set(tab, btn);
      btn.addEventListener('click', () => {
        this.activeTab = tab;
        this.render();
      });
    }

    const closeBtn = this.backdrop.querySelector('#drawerCloseBtn') as HTMLButtonElement;
    closeBtn.addEventListener('click', () => this.close());

    this.backdrop.addEventListener('click', (e) => {
      if (e.target === this.backdrop) {
        this.close();
      }
    });
  }

  public isOpen(): boolean {
    return this.openState;
  }

  public open(tab: DrawerTab = 'chapters'): void {
    this.activeTab = tab;
    this.openState = true;
    this.render();
    requestAnimationFrame(() => {
      this.backdrop.classList.add('is-open');
    });
  }

  public close(): void {
    if (!this.openState) return;
    this.openState = false;
    this.backdrop.classList.remove('is-open');
    this.callbacks.onClose?.();
  }

  private render(): void {
    for (const [tab, btn] of this.tabButtons.entries()) {
      btn.classList.toggle('is-active', tab === this.activeTab);
    }

    if (this.activeTab === 'chapters') {
      this.renderChapters();
    } else if (this.activeTab === 'daily') {
      this.renderDaily();
    } else if (this.activeTab === 'swatches') {
      this.renderSwatches();
    } else {
      this.renderVessels();
    }
  }

  private renderChapters(): void {
    const records = this.state.save.levelRecords;
    const totalStars = this.state.getTotalStars();

    this.bodyEl.innerHTML = `
      <div class="drawer-summary">
        <span>30-Level Atelier Campaign</span>
        <strong>${totalStars} / 90 ★</strong>
      </div>
      ${CHAPTERS.map((ch) => {
        const levels = getLevelChapterLevels(ch.id);
        const cleared = this.state.getChapterCompletedCount(ch.id);
        return `
          <div class="chapter-block">
            <div class="chapter-head">
              <div>
                <div class="chapter-title">Chapter ${ch.id}: ${ch.title}</div>
                <div class="chapter-sub">${ch.masterpieceTitle} · ${cleared}/10 painted</div>
              </div>
              <button type="button" class="zen-btn zen-btn-subtle" data-save-chapter="${ch.id}">
                Save Card
              </button>
            </div>
            <div class="chapter-art-wrap">
              ${renderChapterMasterpieceSvg(ch.id, records)}
            </div>
            <div class="level-grid">
              ${levels
                .map((lvl) => {
                  const idx = lvl.levelNum - 1;
                  const rec = records[lvl.id];
                  const unlocked = idx <= this.state.save.highestUnlockedIndex;
                  const current =
                    this.state.mode === 'campaign' && this.state.levelIndex === idx;
                  const starsStr = rec ? '★'.repeat(rec.stars) + '☆'.repeat(3 - rec.stars) : '☆☆☆';
                  return `
                    <button
                      type="button"
                      class="level-tile${current ? ' is-current' : ''}${
                        !unlocked ? ' is-locked' : ''
                      }"
                      data-level-idx="${idx}"
                      ${!unlocked ? 'disabled' : ''}
                    >
                      <span class="tile-swatch" style="background:${
                        rec ? rec.mixedHex : unlocked ? lvl.targetHex : '#ddd5c7'
                      }"></span>
                      <span class="tile-num">Lv ${lvl.levelNum}</span>
                      <span class="tile-name">${lvl.title}</span>
                      <span class="tile-stars">${unlocked ? starsStr : 'Locked'}</span>
                    </button>
                  `;
                })
                .join('')}
            </div>
          </div>
        `;
      }).join('')}
    `;

    for (const btn of this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-level-idx]')) {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.levelIdx);
        this.close();
        this.callbacks.onSelectCampaignLevel(idx);
      });
    }

    for (const btn of this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-save-chapter]')) {
      btn.addEventListener('click', () => {
        const chapter = Number(btn.dataset.saveChapter) as 1 | 2 | 3;
        void downloadWashiShareCard({
          kind: 'chapter',
          chapter,
          records: this.state.save.levelRecords,
          totalStars: this.state.getTotalStars(),
        });
      });
    }
  }

  private renderDaily(): void {
    const daily = this.state.getOrCreateTodayDaily();
    const levels = this.state.dailyLevels;

    this.bodyEl.innerHTML = `
      <div class="drawer-summary">
        <span>Global Daily 3-Color · ${this.state.dailyDateUtc}</span>
        <strong>Streak ${this.state.save.dailyStreak}d · ${daily.total}/300</strong>
      </div>
      <div class="daily-grid">
        ${levels
          .map((lvl, idx) => {
            const sc = daily.scores[idx] ?? 0;
            const mixed = daily.hexes[idx] ?? '#D8D1C4';
            return `
              <div class="daily-card">
                <div class="daily-swatches">
                  <div class="daily-chip" style="background:${lvl.targetHex}" title="Target"></div>
                  <div class="daily-chip" style="background:${
                    sc > 0 ? mixed : '#ece5d8'
                  }" title="Yours"></div>
                </div>
                <div class="daily-name">${lvl.title}</div>
                <div class="daily-score">${sc > 0 ? `${sc}%` : 'Unmixed'}</div>
                <button type="button" class="zen-btn zen-btn-primary" data-daily-slot="${idx}">
                  ${sc > 0 ? 'Remix' : 'Mix'}
                </button>
              </div>
            `;
          })
          .join('')}
      </div>
      <div class="daily-footer">
        <button
          type="button"
          id="saveDailyCardBtn"
          class="zen-btn"
          ${daily.total === 0 ? 'disabled' : ''}
        >
          Save 4:5 Washi Share Card
        </button>
      </div>
    `;

    for (const btn of this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-daily-slot]')) {
      btn.addEventListener('click', () => {
        const slot = Number(btn.dataset.dailySlot);
        this.close();
        this.callbacks.onStartDaily(slot);
      });
    }

    const saveBtn = this.bodyEl.querySelector<HTMLButtonElement>('#saveDailyCardBtn');
    saveBtn?.addEventListener('click', () => {
      void downloadWashiShareCard({
        kind: 'daily',
        daily,
        titles: [
          levels[0]?.title ?? 'Color 1',
          levels[1]?.title ?? 'Color 2',
          levels[2]?.title ?? 'Color 3',
        ],
        streak: this.state.save.dailyStreak,
      });
    });
  }

  private renderSwatches(): void {
    const records = this.state.save.levelRecords;
    const collected = CAMPAIGN_LEVELS.filter((l) => Boolean(records[l.id]));

    if (collected.length === 0) {
      this.bodyEl.innerHTML = `
        <div class="empty-gallery">
          <div class="empty-seal">彩</div>
          <div class="empty-title">Your Swatch Book is Blank</div>
          <div class="empty-sub">Clear your first level to preserve your hand-mixed pigment swatch here.</div>
        </div>
      `;
      return;
    }

    this.bodyEl.innerHTML = `
      <div class="drawer-summary">
        <span>Collected Washi Swatches</span>
        <strong>${collected.length} / 30</strong>
      </div>
      <div class="swatch-wall">
        ${collected
          .map((lvl) => {
            const rec = records[lvl.id]!;
            return `
              <div class="wall-card">
                <div class="wall-color" style="background:${rec.mixedHex}">
                  <span class="wall-target-dot" style="background:${rec.targetHex}" title="Target ${rec.targetHex}"></span>
                </div>
                <div class="wall-name">${lvl.title}</div>
                <div class="wall-meta">${rec.mixedHex} · ${rec.bestScore}%</div>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
  }

  private renderVessels(): void {
    const totalStars = this.state.getTotalStars();
    const selected = this.state.save.selectedSkin;

    this.bodyEl.innerHTML = `
      <div class="drawer-summary">
        <span>Hand-Thrown Ceramic Vessels (Unlock with Stars)</span>
        <strong>${totalStars} ★</strong>
      </div>
      <div class="vessel-list">
        ${VESSEL_SKIN_LIST.map((skin) => {
          const unlocked = totalStars >= skin.starsRequired;
          const active = selected === skin.id;
          return `
            <button
              type="button"
              class="vessel-card${active ? ' is-active' : ''}${
                !unlocked ? ' is-locked' : ''
              }"
              data-vessel="${skin.id}"
              ${!unlocked ? 'disabled' : ''}
            >
              <span class="vessel-orb" style="background:${skin.swatchCss}"></span>
              <span class="vessel-info">
                <span class="vessel-title">${skin.name} · ${skin.jpName}</span>
                <span class="vessel-desc">${skin.description}</span>
              </span>
              <span class="vessel-badge">
                ${
                  active
                    ? 'Active'
                    : unlocked
                      ? 'Equip'
                      : `${skin.starsRequired} ★`
                }
              </span>
            </button>
          `;
        }).join('')}
      </div>
    `;

    for (const btn of this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-vessel]')) {
      btn.addEventListener('click', () => {
        const skin = btn.dataset.vessel as VesselSkinId;
        this.callbacks.onSelectVessel(skin);
        this.render();
      });
    }
  }
}
