/**
 * Iroha 禅彩 — "One Chapter, One Masterpiece" (一章一画) SVG Woodblock Illustrations
 * + 1.2s Watercolor Bloom Transition + 1080×1350 Washi Viral Share Card Generator (Doc 05 §3 & §5.2).
 *
 * Strictly Japanese Wabi-Sabi aesthetic: sumi ink linework (#24211C), warm washi paper (#F6F1E7),
 * vermilion hanko seal (#C23B2B). ZERO radial sunburst rays.
 */

import { CHAPTERS, getLevelChapterLevels } from '../core/levels.ts';
import type { DailyRecord, LevelRecord } from '../core/gameState.ts';

const UNPAINTED_FILL = '#efe8da';

function getRegionColors(
  chapter: 1 | 2 | 3,
  records: Readonly<Record<string, LevelRecord>>
): string[] {
  const levels = getLevelChapterLevels(chapter);
  return levels.map((lvl) => records[lvl.id]?.mixedHex ?? UNPAINTED_FILL);
}

/**
 * Render one of the 3 chapter woodblock illustrations as crisp inline SVG (< 5 KB each),
 * filling each of the 10 regions with the player's actual custom-mixed color.
 */
export function renderChapterMasterpieceSvg(
  chapter: 1 | 2 | 3,
  records: Readonly<Record<string, LevelRecord>>,
  highlightRegionIndex = -1
): string {
  const c = getRegionColors(chapter, records);
  const f = (idx: number): string => c[idx] ?? UNPAINTED_FILL;
  const cls = (idx: number): string =>
    idx === highlightRegionIndex ? 'mp-region is-blooming' : 'mp-region';

  if (chapter === 1) {
    // Chapter 1: Arashiyama Bamboo Tea Room (岚山竹韵茶室)
    // 0:Shoji Sunlight, 1:Matcha Bowl tea, 2:Autumn Maple, 3:Bamboo Stalks, 4:Garden Pond,
    // 5:Hanging Scroll, 6:Tatami Border, 7:Tea Caddy, 8:Ceramic Vessel, 9:Cedar Alcove
    return `
      <svg class="masterpiece-svg" viewBox="0 0 400 240" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Arashiyama Bamboo Tea Room">
        <rect x="0" y="0" width="400" height="240" fill="#f7f2e8"/>
        <!-- 9: Cedar Alcove backdrop -->
        <rect class="${cls(9)}" x="14" y="14" width="372" height="156" rx="4" fill="${f(9)}" stroke="#24211C" stroke-width="1.6"/>
        <!-- 0: Shoji Window Sunlight -->
        <rect class="${cls(0)}" x="28" y="26" width="142" height="114" fill="${f(0)}" stroke="#24211C" stroke-width="1.5"/>
        <!-- 4: Garden Pond visible through lower shoji -->
        <path class="${cls(4)}" d="M28 112 Q98 100 170 116 L170 140 L28 140 Z" fill="${f(4)}" stroke="#24211C" stroke-width="1.2"/>
        <!-- 3: Bamboo Stalks -->
        <g class="${cls(3)}" fill="${f(3)}" stroke="#24211C" stroke-width="1.3">
          <rect x="48" y="26" width="11" height="114"/>
          <rect x="74" y="26" width="9" height="114"/>
          <path d="M59 56 Q72 48 82 52 Q70 60 59 56 Z"/>
          <path d="M83 78 Q98 70 108 74 Q95 82 83 78 Z"/>
        </g>
        <!-- 2: Autumn Maple foliage outside shoji -->
        <g class="${cls(2)}" fill="${f(2)}" stroke="#24211C" stroke-width="1.3">
          <circle cx="136" cy="54" r="16"/>
          <circle cx="152" cy="66" r="14"/>
          <circle cx="124" cy="68" r="13"/>
        </g>
        <!-- Shoji Lattice Ink Lines -->
        <g stroke="#24211C" stroke-width="1.1" opacity="0.72">
          <line x1="75" y1="26" x2="75" y2="140"/>
          <line x1="123" y1="26" x2="123" y2="140"/>
          <line x1="28" y1="64" x2="170" y2="64"/>
          <line x1="28" y1="102" x2="170" y2="102"/>
        </g>
        <!-- 5: Hanging Tokonoma Scroll -->
        <g class="${cls(5)}">
          <rect x="218" y="24" width="66" height="98" fill="${f(5)}" stroke="#24211C" stroke-width="1.5"/>
          <line x1="212" y1="24" x2="290" y2="24" stroke="#24211C" stroke-width="3" stroke-linecap="round"/>
          <line x1="212" y1="122" x2="290" y2="122" stroke="#24211C" stroke-width="3" stroke-linecap="round"/>
          <circle cx="251" cy="66" r="17" fill="none" stroke="#24211C" stroke-width="2.2" stroke-dasharray="92 14"/>
        </g>
        <!-- 6: Tatami Floor & Border -->
        <rect class="${cls(6)}" x="14" y="170" width="372" height="56" fill="${f(6)}" stroke="#24211C" stroke-width="1.6"/>
        <line x1="14" y1="184" x2="386" y2="184" stroke="#24211C" stroke-width="1.3"/>
        <!-- 7: Tea Caddy (Natsume) -->
        <g class="${cls(7)}">
          <rect x="304" y="146" width="40" height="44" rx="12" fill="${f(7)}" stroke="#24211C" stroke-width="1.6"/>
          <path d="M304 160 H344" stroke="#24211C" stroke-width="1.3"/>
        </g>
        <!-- 8: Ceramic Chawan Vessel -->
        <path class="${cls(8)}" d="M168 156 Q168 206 206 208 L236 208 Q274 206 274 156 Z" fill="${f(8)}" stroke="#24211C" stroke-width="1.7"/>
        <rect x="196" y="208" width="50" height="6" rx="2" fill="#d9cbb7" stroke="#24211C" stroke-width="1.4"/>
        <!-- 1: Matcha Tea Surface -->
        <ellipse class="${cls(1)}" cx="221" cy="156" rx="52" ry="11" fill="${f(1)}" stroke="#24211C" stroke-width="1.5"/>
      </svg>
    `;
  }

  if (chapter === 2) {
    // Chapter 2: Edo Wave & Wagasa (江户沧浪和伞)
    // 0:Edo Wave, 1:Drifting Petals, 2:Wagasa Canopy, 3:Distant Pine, 4:Evening Mist,
    // 5:Silk Lantern, 6:Sea Foam Crest, 7:Lacquer Bridge, 8:Bamboo Ribs, 9:Distant Fuji
    return `
      <svg class="masterpiece-svg" viewBox="0 0 400 240" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Edo Wave and Wagasa">
        <rect x="0" y="0" width="400" height="240" fill="#f7f2e8"/>
        <!-- 4: Evening Mist Sky -->
        <rect class="${cls(4)}" x="14" y="14" width="372" height="142" fill="${f(4)}" stroke="#24211C" stroke-width="1.6"/>
        <!-- 9: Distant Mount Fuji -->
        <path class="${cls(9)}" d="M226 142 Q266 108 286 64 L304 64 Q324 108 368 142 Z" fill="${f(9)}" stroke="#24211C" stroke-width="1.6"/>
        <path d="M276 86 L286 64 L304 64 L314 86 Q304 79 295 86 Q286 79 276 86 Z" fill="#fbf8f1" stroke="#24211C" stroke-width="1.2"/>
        <!-- 3: Distant Pine Shore -->
        <path class="${cls(3)}" d="M14 134 Q68 112 126 132 Q160 120 206 142 L14 142 Z" fill="${f(3)}" stroke="#24211C" stroke-width="1.4"/>
        <!-- 0: Edo Indigo Sea -->
        <path class="${cls(0)}" d="M14 142 L386 142 L386 226 L14 226 Z" fill="${f(0)}" stroke="#24211C" stroke-width="1.6"/>
        <!-- 6: Great Wave Foam Crest -->
        <path class="${cls(6)}" d="M14 188 Q74 148 134 176 Q178 140 236 176 Q296 146 386 184 L386 206 Q292 174 236 198 Q174 168 128 198 Q66 176 14 208 Z" fill="${f(6)}" stroke="#24211C" stroke-width="1.5"/>
        <!-- 7: Vermilion Lacquer Bridge -->
        <path class="${cls(7)}" d="M188 158 Q284 122 386 158 L386 172 Q284 138 188 172 Z" fill="${f(7)}" stroke="#24211C" stroke-width="1.6"/>
        <!-- 2: Wagasa Paper Umbrella Canopy -->
        <path class="${cls(2)}" d="M44 124 Q112 36 198 112 Q122 132 44 124 Z" fill="${f(2)}" stroke="#24211C" stroke-width="1.7"/>
        <!-- 8: Wagasa Bamboo Ribs & Handle -->
        <g class="${cls(8)}" stroke="#24211C" stroke-width="1.5" fill="${f(8)}">
          <path d="M116 74 L76 125 L98 126 Z"/>
          <path d="M116 74 L132 124 L156 121 Z"/>
          <line x1="116" y1="74" x2="104" y2="216" stroke="#24211C" stroke-width="3.2" stroke-linecap="round"/>
        </g>
        <!-- 5: Silk Hanging Lantern -->
        <ellipse class="${cls(5)}" cx="334" cy="68" rx="18" ry="26" fill="${f(5)}" stroke="#24211C" stroke-width="1.6"/>
        <rect x="325" y="40" width="18" height="5" fill="#24211C"/>
        <rect x="325" y="93" width="18" height="5" fill="#24211C"/>
        <!-- 1: Drifting Sakura Petals -->
        <g class="${cls(1)}" fill="${f(1)}" stroke="#24211C" stroke-width="1.1">
          <ellipse cx="216" cy="46" rx="7" ry="4" transform="rotate(-24 216 46)"/>
          <ellipse cx="244" cy="66" rx="6" ry="3.5" transform="rotate(18 244 66)"/>
          <ellipse cx="192" cy="78" rx="6.5" ry="3.8" transform="rotate(-12 192 78)"/>
          <ellipse cx="258" cy="106" rx="5.5" ry="3.2" transform="rotate(32 258 106)"/>
        </g>
      </svg>
    `;
  }

  // Chapter 3: Ryoan-ji Dry Landscape Screen (龙安寺枯山水屏风)
  // 0:Raked Gravel, 1:Cedar Pillar, 2:Gravel Ripples, 3:Garden Wall, 4:Washi Sky,
  // 5:Moss Island, 6:Reclining Stone, 7:Pine Canopy, 8:Shadow Rock, 9:Hanko Accent
  return `
    <svg class="masterpiece-svg" viewBox="0 0 400 240" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Ryoan-ji Dry Landscape Screen">
      <rect x="0" y="0" width="400" height="240" fill="#f7f2e8"/>
      <!-- 4: Ancient Washi Sky -->
      <rect class="${cls(4)}" x="14" y="14" width="372" height="92" fill="${f(4)}" stroke="#24211C" stroke-width="1.6"/>
      <!-- 7: Distant Pine Canopy -->
      <path class="${cls(7)}" d="M52 106 Q74 62 114 70 Q138 46 178 68 Q210 56 238 106 Z" fill="${f(7)}" stroke="#24211C" stroke-width="1.5"/>
      <!-- 3: Earthen Temple Wall -->
      <rect class="${cls(3)}" x="14" y="96" width="372" height="34" fill="${f(3)}" stroke="#24211C" stroke-width="1.6"/>
      <line x1="14" y1="103" x2="386" y2="103" stroke="#24211C" stroke-width="1.3"/>
      <!-- 0: Raked White Gravel Garden -->
      <rect class="${cls(0)}" x="14" y="130" width="372" height="96" fill="${f(0)}" stroke="#24211C" stroke-width="1.6"/>
      <!-- 2: Raked Gravel Ripple Bands -->
      <g class="${cls(2)}" fill="${f(2)}" stroke="#24211C" stroke-width="1.1">
        <rect x="16" y="146" width="368" height="10"/>
        <rect x="16" y="170" width="368" height="10"/>
        <rect x="16" y="196" width="368" height="10"/>
      </g>
      <!-- 5: Moss Islands -->
      <g class="${cls(5)}" fill="${f(5)}" stroke="#24211C" stroke-width="1.4">
        <ellipse cx="136" cy="182" rx="48" ry="15"/>
        <ellipse cx="288" cy="174" rx="38" ry="13"/>
      </g>
      <!-- 6: Reclining Zen Stone -->
      <path class="${cls(6)}" d="M104 182 Q112 142 144 146 Q168 150 174 180 Z" fill="${f(6)}" stroke="#24211C" stroke-width="1.7"/>
      <!-- 8: Secondary Shadow Rock -->
      <path class="${cls(8)}" d="M266 175 Q274 146 296 152 Q314 158 314 176 Z" fill="${f(8)}" stroke="#24211C" stroke-width="1.7"/>
      <!-- 1: Aged Cedar Screen Pillars -->
      <g class="${cls(1)}" fill="${f(1)}" stroke="#24211C" stroke-width="1.5">
        <rect x="14" y="14" width="18" height="212"/>
        <rect x="368" y="14" width="18" height="212"/>
      </g>
      <!-- 9: Artist Ink Seal Accent -->
      <rect class="${cls(9)}" x="328" y="34" width="24" height="24" rx="3" fill="${f(9)}" stroke="#24211C" stroke-width="1.5"/>
    </svg>
  `;
}

/**
 * Play Doc 05 §3's 1.2s watercolor bloom modal when advancing after clearing a campaign level,
 * showing the player's actual mixed color blooming into its region of the chapter painting.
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
          <span>${regionLabel} painted with your ${mixedHex}</span>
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
    }, 1200);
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
  ctx.fillText('Iroha', 96, 138);
  ctx.fillStyle = '#787064';
  ctx.font = '500 22px -apple-system, sans-serif';
  ctx.fillText('ZEN CERAMIC COLOR ATELIER · 禅彩', 96, 174);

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

    // 3 large swatch cards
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

    // Score footer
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

    // Draw chapter SVG onto canvas via data URI image
    const svgStr = renderChapterMasterpieceSvg(input.chapter, input.records);
    const svgUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgStr)}`;
    await new Promise<void>((res) => {
      const img = new Image();
      img.onload = () => {
        ctx.fillStyle = '#FBF8F1';
        ctx.fillRect(88, 356, 904, 558);
        ctx.drawImage(img, 104, 372, 872, 524);
        ctx.strokeStyle = 'rgba(36, 33, 28, 0.16)';
        ctx.lineWidth = 2;
        ctx.strokeRect(88, 356, 904, 558);
        res();
      };
      img.onerror = () => res();
      img.src = svgUrl;
    });

    // Swatch strip of the 10 chapter colors
    const levels = getLevelChapterLevels(input.chapter);
    const swW = 78;
    const swGap = 12;
    const swStartX = (W - (swW * 10 + swGap * 9)) / 2;
    levels.forEach((lvl, i) => {
      const hex = input.records[lvl.id]?.mixedHex ?? UNPAINTED_FILL;
      ctx.fillStyle = hex;
      ctx.fillRect(swStartX + i * (swW + swGap), 958, swW, 78);
      ctx.strokeStyle = 'rgba(36, 33, 28, 0.15)';
      ctx.strokeRect(swStartX + i * (swW + swGap), 958, swW, 78);
    });

    ctx.fillStyle = '#24211C';
    ctx.font = '600 32px Georgia, serif';
    ctx.fillText(`Collection Stars: ${input.totalStars} ★`, 96, 1118);
  }

  // Watermark bottom
  ctx.fillStyle = '#787064';
  ctx.font = '500 20px -apple-system, sans-serif';
  ctx.fillText('Hand-mixed with Kubelka-Munk Subtractive Pigments · Iroha 禅彩', 96, H - 88);

  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download =
    input.kind === 'daily'
      ? `iroha-daily-${input.daily.dateUtc}.png`
      : `iroha-chapter-${input.chapter}.png`;
  document.body.appendChild(link);
  link.click();
  link.remove();
}
