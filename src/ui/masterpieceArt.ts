/**
 * Zen Pigment — "One Chapter, One Masterpiece" (一章一画)
 *
 * Uses gallery-grade generated Japanese woodblock/ink-wash illustrations (`./art/chapter_1..3.webp`)
 * with progressive feathered watercolor reveal masks as each of the 10 chapter levels is cleared,
 * paired with a live 10-color Washi ribbon of the player's actual hand-mixed pigments.
 * Also powers the 1.2s Watercolor Bloom transition & 1080×1350 4:5 Viral Share Card exporter.
 */

import { CHAPTERS, getLevelChapterLevels } from '../core/levels.ts';
import type { DailyRecord, LevelRecord } from '../core/gameState.ts';

const UNPAINTED_FILL = '#efe8da';

const CHAPTER_ART_URL: Readonly<Record<1 | 2 | 3, string>> = {
  1: './art/chapter_1.webp',
  2: './art/chapter_2.webp',
  3: './art/chapter_3.webp',
};

/** 10 organic feathered reveal ellipses [cx, cy, rx, ry] in 160×90 (16:9) coordinates per chapter */
const CHAPTER_REGIONS: Readonly<
  Record<1 | 2 | 3, readonly (readonly [number, number, number, number])[]>
> = {
  1: [
    [50, 34, 24, 24],
    [88, 72, 20, 18],
    [42, 34, 18, 18],
    [58, 34, 18, 24],
    [22, 36, 22, 28],
    [118, 34, 22, 26],
    [48, 76, 38, 20],
    [108, 74, 22, 20],
    [78, 34, 22, 26],
    [136, 56, 28, 34],
  ],
  2: [
    [118, 74, 34, 22],
    [36, 24, 28, 22],
    [36, 70, 28, 22],
    [138, 44, 28, 28],
    [82, 16, 46, 20],
    [18, 46, 24, 22],
    [22, 62, 26, 20],
    [88, 56, 40, 22],
    [68, 74, 28, 20],
    [102, 26, 32, 24],
  ],
  3: [
    [82, 66, 38, 26],
    [20, 48, 24, 36],
    [42, 74, 30, 22],
    [62, 38, 44, 18],
    [74, 18, 44, 20],
    [62, 58, 28, 18],
    [62, 48, 20, 20],
    [120, 24, 38, 24],
    [126, 66, 32, 24],
    [136, 44, 28, 24],
  ],
};

/**
 * Render one of the 3 chapter masterpieces with razor-sharp native HTML <img> layers:
 * - Base layer: full 960×540 artwork rendered as a delicate warm sumi-ink woodblock proof
 * - Color layer: full 960×540 full-color artwork revealed via smooth feathered CSS radial-gradient masks
 *   as each of the 10 chapter levels is cleared (zero SVG filter downsampling!).
 */
export function renderChapterMasterpieceSvg(
  chapter: 1 | 2 | 3,
  records: Readonly<Record<string, LevelRecord>>,
  highlightRegionIndex = -1
): string {
  const ch = CHAPTERS.find((c) => c.id === chapter) ?? CHAPTERS[0]!;
  const levels = getLevelChapterLevels(chapter);
  const artUrl = CHAPTER_ART_URL[chapter];
  const regions = CHAPTER_REGIONS[chapter];

  const clearedIndices: number[] = [];
  levels.forEach((lvl, idx) => {
    if (records[lvl.id] || idx === highlightRegionIndex) {
      clearedIndices.push(idx);
    }
  });
  const allCleared = clearedIndices.length >= 10;

  let maskCss = '';
  if (!allCleared && clearedIndices.length > 0) {
    const gradients = clearedIndices.map((idx) => {
      const r = regions[idx] ?? [80, 45, 24, 24];
      const cxPct = ((r[0] / 160) * 100).toFixed(1);
      const cyPct = ((r[1] / 90) * 100).toFixed(1);
      const rxPct = ((r[2] / 160) * 100).toFixed(1);
      const ryPct = ((r[3] / 90) * 100).toFixed(1);
      return `radial-gradient(ellipse ${rxPct}% ${ryPct}% at ${cxPct}% ${cyPct}%, #000 45%, transparent 100%)`;
    });
    const combined = gradients.join(', ');
    maskCss = `mask-image:${combined};-webkit-mask-image:${combined};`;
  }

  const swatchRibbon = levels
    .map((lvl) => {
      const rec = records[lvl.id];
      const bg = rec ? rec.mixedHex : UNPAINTED_FILL;
      const title = rec
        ? `${lvl.title} · Your ${rec.mixedHex} (${rec.bestScore}%)`
        : `${lvl.title} · Unmixed`;
      return `<span class="mp-ribbon-chip${rec ? ' is-painted' : ''}" style="background:${bg}" title="${title}"></span>`;
    })
    .join('');

  return `
    <div class="masterpiece-gallery-box">
      <div class="mp-stage${highlightRegionIndex >= 0 ? ' is-blooming-stage' : ''}">
        <img
          class="mp-img mp-img-base"
          src="${artUrl}"
          alt="${ch.masterpieceTitle}"
          loading="lazy"
          decoding="async"
        />
        ${
          clearedIndices.length > 0
            ? `<img
                class="mp-img mp-img-color"
                src="${artUrl}"
                alt=""
                aria-hidden="true"
                style="${maskCss}"
                loading="lazy"
                decoding="async"
              />`
            : ''
        }
      </div>
      <div class="mp-ribbon" aria-label="Chapter Mixed Pigments">
        ${swatchRibbon}
      </div>
    </div>
  `;
}

/**
 * Play Doc 05 §3's 1.2s watercolor bloom modal when advancing after clearing a campaign level,
 * revealing the newly painted region of the chapter woodblock illustration.
 */
export function showWatercolorBloomOverlay(
  host: HTMLElement,
  chapter: 1 | 2 | 3,
  regionIndex: number,
  regionLabel: string,
  mixedHex: string,
  records: Readonly<Record<string, LevelRecord>>
): Promise<void> {
  return new Promise((resolve) => {
    const ch = CHAPTERS.find((c) => c.id === chapter) ?? CHAPTERS[0]!;
    const overlay = document.createElement('div');
    overlay.className = 'bloom-overlay';
    overlay.innerHTML = `
      <div class="bloom-card">
        <div class="bloom-kicker">${ch.title} · ${ch.jpTitle}</div>
        <div class="bloom-title">${ch.masterpieceTitle}</div>
        <div class="bloom-frame">
          ${renderChapterMasterpieceSvg(chapter, records, regionIndex)}
        </div>
        <div class="bloom-caption">
          <span class="bloom-dot" style="background:${mixedHex}"></span>
          <span>${regionLabel} tinted with your ${mixedHex}</span>
        </div>
      </div>
    `;
    host.appendChild(overlay);

    requestAnimationFrame(() => {
      overlay.classList.add('is-open');
    });

    window.setTimeout(() => {
      overlay.classList.remove('is-open');
      window.setTimeout(() => {
        overlay.remove();
        resolve();
      }, 240);
    }, 1350);
  });
}

export interface ShareCardDailyInput {
  readonly kind: 'daily';
  readonly daily: DailyRecord;
  readonly titles: readonly [string, string, string];
  readonly streak: number;
}

export interface ShareCardChapterInput {
  readonly kind: 'chapter';
  readonly chapter: 1 | 2 | 3;
  readonly records: Readonly<Record<string, LevelRecord>>;
  readonly totalStars: number;
}

export type ShareCardInput = ShareCardDailyInput | ShareCardChapterInput;

/**
 * Doc 05 §5.2 — Render a crisp 1080×1350 (4:5 vertical) luxury Washi swatch share card
 * on an offscreen Canvas and trigger clean PNG download.
 */
export async function downloadWashiShareCard(input: ShareCardInput): Promise<void> {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // 1. Warm Washi paper gradient background (zero sunburst rays)
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, '#F6F1E7');
  bgGrad.addColorStop(1, '#E8DFD0');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle horizontal washi fiber lines
  ctx.strokeStyle = 'rgba(36, 33, 28, 0.035)';
  ctx.lineWidth = 1;
  for (let y = 12; y < H; y += 9) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  // Outer fine ink frame
  ctx.strokeStyle = 'rgba(36, 33, 28, 0.16)';
  ctx.lineWidth = 2;
  ctx.strokeRect(48, 48, W - 96, H - 96);

  // Header brand
  ctx.fillStyle = '#24211C';
  ctx.font = '600 48px Georgia, serif';
  ctx.fillText('Zen Pigment', 96, 138);
  ctx.fillStyle = '#787064';
  ctx.font = '500 22px -apple-system, sans-serif';
  ctx.fillText('WABI-SABI CERAMIC COLOR ATELIER', 96, 174);

  // Vermilion Hanko Seal top-right
  const drawSeal = (x: number, y: number, size: number, char: string): void => {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = '#C23B2B';
    ctx.lineWidth = 5;
    ctx.strokeRect(0, 0, size, size);
    ctx.fillStyle = '#C23B2B';
    ctx.font = `700 ${Math.round(size * 0.58)}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(char, size / 2, size / 2 + 3);
    ctx.restore();
  };

  if (input.kind === 'daily') {
    const { daily, titles, streak } = input;
    drawSeal(W - 186, 86, 90, daily.total >= 270 ? '極' : '彩');

    ctx.fillStyle = '#24211C';
    ctx.font = '600 34px Georgia, serif';
    ctx.fillText(`Daily 3-Color · ${daily.dateUtc}`, 96, 268);

    const cardW = 276;
    const cardH = 440;
    const gap = 30;
    const startX = (W - (cardW * 3 + gap * 2)) / 2;

    for (let i = 0; i < 3; i++) {
      const cx = startX + i * (cardW + gap);
      const cy = 324;
      const hex = daily.hexes[i] ?? '#D8D1C4';
      const sc = daily.scores[i] ?? 0;

      ctx.fillStyle = '#FBF8F1';
      ctx.fillRect(cx, cy, cardW, cardH);
      ctx.strokeStyle = 'rgba(36, 33, 28, 0.14)';
      ctx.lineWidth = 2;
      ctx.strokeRect(cx, cy, cardW, cardH);

      ctx.fillStyle = hex;
      ctx.fillRect(cx + 16, cy + 16, cardW - 32, 286);

      ctx.fillStyle = '#24211C';
      ctx.font = '600 24px Georgia, serif';
      ctx.fillText(titles[i] ?? `Color ${i + 1}`, cx + 18, cy + 344);

      ctx.fillStyle = '#787064';
      ctx.font = '500 20px -apple-system, sans-serif';
      ctx.fillText(`${hex}  ·  ${sc}%`, cx + 18, cy + 382);
    }

    ctx.fillStyle = '#24211C';
    ctx.font = '700 96px Georgia, serif';
    ctx.fillText(`${daily.total}`, 96, 940);
    ctx.fillStyle = '#787064';
    ctx.font = '400 44px Georgia, serif';
    ctx.fillText('/ 300', 292, 940);

    ctx.fillStyle = '#5F7A52';
    ctx.font = '600 26px -apple-system, sans-serif';
    ctx.fillText(`Daily Streak: ${streak} day${streak === 1 ? '' : 's'}`, 96, 1002);
  } else {
    const ch = CHAPTERS.find((c) => c.id === input.chapter) ?? CHAPTERS[0]!;
    drawSeal(W - 186, 86, 90, '極');

    ctx.fillStyle = '#24211C';
    ctx.font = '600 38px Georgia, serif';
    ctx.fillText(ch.masterpieceTitle, 96, 268);
    ctx.fillStyle = '#787064';
    ctx.font = '500 24px -apple-system, sans-serif';
    ctx.fillText(`Chapter ${ch.id}: ${ch.title} · ${ch.jpTitle}`, 96, 308);

    // Draw generated high-resolution woodblock artwork onto the share poster
    const artUrl = CHAPTER_ART_URL[input.chapter];
    await new Promise<void>((res) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        ctx.fillStyle = '#FBF8F1';
        ctx.fillRect(88, 356, 904, 528);
        ctx.drawImage(img, 104, 372, 872, 491);
        ctx.strokeStyle = 'rgba(36, 33, 28, 0.16)';
        ctx.lineWidth = 2;
        ctx.strokeRect(88, 356, 904, 528);
        res();
      };
      img.onerror = () => res();
      img.src = artUrl;
    });

    // Swatch strip of the 10 chapter colors
    const levels = getLevelChapterLevels(input.chapter);
    const swW = 78;
    const swGap = 12;
    const swStartX = (W - (swW * 10 + swGap * 9)) / 2;
    levels.forEach((lvl, i) => {
      const hex = input.records[lvl.id]?.mixedHex ?? UNPAINTED_FILL;
      ctx.fillStyle = hex;
      ctx.fillRect(swStartX + i * (swW + swGap), 936, swW, 78);
      ctx.strokeStyle = 'rgba(36, 33, 28, 0.15)';
      ctx.strokeRect(swStartX + i * (swW + swGap), 936, swW, 78);
    });

    ctx.fillStyle = '#24211C';
    ctx.font = '600 32px Georgia, serif';
    ctx.fillText(`Collection Stars: ${input.totalStars} ★`, 96, 1106);
  }

  // Watermark bottom
  ctx.fillStyle = '#787064';
  ctx.font = '500 20px -apple-system, sans-serif';
  ctx.fillText('Hand-mixed with Kubelka-Munk Subtractive Pigments · Zen Pigment', 96, H - 88);

  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download =
    input.kind === 'daily'
      ? `zen-pigment-daily-${input.daily.dateUtc}.png`
      : `zen-pigment-chapter-${input.chapter}.png`;
  document.body.appendChild(link);
  link.click();
  link.remove();
}
