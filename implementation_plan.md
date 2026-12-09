# Zen PigmentImplementation Plan (Sprint 0 – Sprint 3)

> Target Milestone: **CrazyGames Basic Launch** (Pure gameplay loop, Mobile ≤ 20 MB ceiling / target 6–8 MB, zero ads/IAP UI).
> Reference Specs: Google Drive Design Docs `01`–`05` (`Zen Pigment - 游戏开发全套文档`).

---

## Global Hard Constraints (Non-Negotiable Across All Sprints)

1. **CrazyGames Basic Launch Compliance**: Zero ad buttons, zero fake Rewarded Video popups, zero IAP entrypoints anywhere in DOM/Canvas. Monetization switches live strictly in `PlatformAdapter.featureFlags` (`adsEnabled: false`, `iapEnabled: false`) for Phase 2/3 activation.
2. **Japanese Wabi-Sabi Ceramic Visual Identity**:
   - Design tokens: Washi Light `#F6F1E7`, Washi Warm `#E8DFD0`, Paper Card `#FBF8F1`, Sumi Ink `#24211C`, Ash Gray `#787064`, Vermilion Seal `#C23B2B`, Matcha Moss `#5F7A52`, Kintsugi Gold `#C89F53`.
   - **Strictly forbidden**: radial sunburst / rising sun ray patterns (e.g., `repeating-conic-gradient`), cartoon emojis, neon glowing borders, or popup banners. All celebration effects use vermilion hanko seal stamping (`極`), ink ripples, or slow-rising gold dust.
3. **Lossless Core Physics & Fluid Fidelity**:
   - Preserve the verified `colorEngine` (Kubelka-Munk 6-band subtractive reflectance + CIELAB $\Delta E$ scoring + directional recipe hint solver) and `fluidSim` (WebGL2 Ping-Pong GLSL marbling shader with ceramic glaze speckles). Never simplify into RGB blending or 2D flat circles.
4. **Cross-Device Technical Contracts**:
   - Frame-rate independent physics: all pour rates (`ml/s`), fluid advection, stir convergence, camera damping, and timers multiply by clamped `dt = Math.min(0.05, delta)`.
   - 100% relative asset paths (`vite.config.ts` `base: './'`, zero external CDN runtime dependencies).
   - Never use `ontouchstart` for mobile detection; rely strictly on CrazyGames SDK `user.systemInfo.device.type` (with CSS `(pointer: coarse) and (hover: none)` fallback outside CrazyGames).

---

## Sprint 0: Project Scaffold & Core Module Migration (Completed)

- [x] Initialized Vite 6 + TypeScript 5.7 (Strict Mode) + Three.js (`package.json`, `tsconfig.json`, `vite.config.ts` with `base: './'`, `index.html`).
- [x] Established Doc 01 repository layout (`public/models`, `public/env`, `src/core`, `src/render`, `src/ui`, `src/platform`, `src/styles`).
- [x] Added Wabi-Sabi CSS design tokens and 4% micro-fiber washi paper grain overlay (`src/styles/tokens.css`).
- [x] Built `PlatformAdapter` (`src/platform/adapter.ts`) and `CrazyGamesAdapter` (`src/platform/crazygames.ts`) with Basic Launch flags (`adsEnabled: false`, `iapEnabled: false`), SDK v3 lifecycle (`loadingStart/Stop`, `gameplayStart/Stop`, `happytime`, `data`), non-`ontouchstart` device detection, `visibilitychange`/`blur` auto-mute hooks, Haptics stub, and Doc 05 funnel tracking (`track`).
- [x] Losslessly migrated core modules from `chroma-atelier` (`play-zen.html` + `src/*.js`) to Strict TypeScript:
  - `src/core/colorEngine.ts` (Kubelka-Munk 6-band subtractive engine, calibrated 5-pigment K/S curves, CIELAB $\Delta E$ accuracy scorer, directional & exact-ml radar guidance).
  - `src/render/fluidSim.ts` (WebGL2 512×512 Ping-Pong FBO `SPLAT`/`SWIRL`/`DISPLAY` shaders with warm speckled Shino ceramic glaze, impasto normals, meniscus curvature, ripple & softbox reflection, offscreen `getCanvas()` ready for `THREE.CanvasTexture`, cached uniform locations, and `dispose()`).
  - `src/core/audioEngine.ts` (Zero-asset procedural Web Audio ASMR: ceramic drip plop, viscous brown-noise bandpass stir, score ticks, Japanese D-E-G-A-D pentatonic 90%+ chime, Safari unlock & platform mute sync).
- [x] Staged all 8 Blender 3D GLB assets from `chroma-atelier/models/` into `public/models/` (`bowl_shino.glb`, `bowl_raku.glb`, `bowl_celadon.glb`, `bowl_kintsugi.glb`, `dispenser_rig.glb`, `liquid_disc.glb`, `stir_stick.glb`, `zen_desk.glb` — total **~665 KB**, well under the 4.0 MB 3D budget).
- [x] Built `dt`-clamped runtime loop (`MAX_DT_SECONDS = 0.05`) and Chromebook/Safari `getSafePixelRatio()` helper (`src/main.ts`), verified with `tsc --noEmit && vite build` and color parity test against original `chroma-atelier/src/colorEngine.js`.

---

## Sprint 1: 3D Ceramic Atelier, Fluid-to-Mesh Pipeline & Micro-Juice (Completed)

### 1.1 3D Scene, Lighting & Atmosphere (`src/render/sceneManager.ts`, `src/render/postProcess.ts`)
- [x] Configured `THREE.WebGLRenderer` with `ACESFilmicToneMapping`, `PCFSoftShadowMap`, `getSafePixelRatio()`, automatic software-GPU/low-RAM shadow tiering (`512px` vs `1024px`), and responsive framing across desktop/windowed/portrait viewports.
- [x] Generated zero-KB procedural warm Kyoto studio HDRI via `PMREMGenerator` (`environmentIntensity: 0.85`).
- [x] Placed warm daylight Key Light (`#FFF7E8`, intensity `1.45`, upper-left 45°), hemisphere bounce, subtle rim light, and animated **Komorebi (木漏れ日)** bamboo-frond shadow plane (`opacity: 0.08`, `dt`-driven multi-harmonic sway).

### 1.2 3D Assets (`public/models/`, `src/render/vesselRig.ts`)
- [x] Loaded all 8 Blender GLBs via relative `./models/*.glb` (total 684 KB, zero external WASM/Draco overhead):
  - 4 ceramic bowls (`bowl_shino.glb`, `bowl_raku.glb`, `bowl_celadon.glb`, `bowl_kintsugi.glb`) with instant skin switching, flush Kintsugi veins, and synced inner ceramic glaze floor tint.
  - `dispenser_rig.glb` (hinoki beam, 5 translucent glass cylinders with per-channel dispensing pulse, 5 bamboo nozzles; lifts & fades cleanly in `Stir` and `Reveal` modes).
  - `stir_stick.glb` (hand-carved hinoki stick with live-tinted wet-paint dipped bottom sleeve).
  - `zen_desk.glb` (hinoki slab, river pebbles, vermilion hanko box).
  - `liquid_disc.glb` (planar `[0,1]` UV concentric mesh).

### 1.3 WebGL2 Fluid Binding, Camera State Machine & Physical Micro-Juice
- [x] Bound `FluidSim`'s 512×512 WebGL2 canvas as an on-demand `THREE.CanvasTexture` (`flipY: true`, dirty-flagged to eliminate idle cross-context `texImage2D` readbacks) onto `liquid_disc`, with wall-conforming XZ scaling and smooth Y liquid level rise.
- [x] **Teardrop Necking (蓄滴与坠落)**: 80ms bulbous droplet formation at bamboo tip -> tapered glossy stream -> clean top-down pinch-off on release.
- [x] **Surface Ripple & Micro-Splash**: Injected `uImpactPos/uImpactTime/uImpactStrength` damped radial sine vertex ripple on `liquid_disc` + 6-instance `InstancedMesh` splash droplets + bowl damped-spring micro-vibration.
- [x] **3-State Camera Rig (`lerpFactor ≈ 6 * dt`)**: `Pour` (35°) ↔ `Stir` (78° top-down closeup) ↔ `Reveal` (35° hero shot with dispenser cleanly hidden).
- [x] **3D Stir Stick Kinematics**: Raycast pointer drag onto liquid disc plane + `Space`/button auto-orbit, 18° inclined hinoki stick tracking velocity, and `0.55s` vertical `stickLift` releasing 1 hanging finished-color drop at `t = 0.35s` (`ripple = 0.35`).

---

## Sprint 2: 30-Level Campaign, 8 Mechanics, Gallery Meta & Audio Upgrade (Completed)

### 2.1 Level Data & Daily Seed (`src/core/levels.ts`, `src/core/gameState.ts`)
- [x] Authored all 3 chapters (30 levels, 90★ total) with Kubelka-Munk calibrated recipes (100% mathematically verified solvable), pass thresholds (`75%–84%`), mix counts, and available pigment channels:
  - Chapter 1: Kyoto Botanical (Lv 1–10)
  - Chapter 2: Ukiyo-e Mineral (Lv 11–20)
  - Chapter 3: Karesansui Ink (Lv 21–30)
- [x] Implemented UTC-date deterministic **Daily 3-Color** generator (Mulberry32 seeded by `YYYY-MM-DD`, global identical daily palette + 300-point total + streak tracking).
- [x] Implemented all **8 gameplay mechanics**:
  1. `Classic` (Normal `4.4 ml/s` & Fine `2.1 ml/s` toggle, `F`)
  2. `Drop Budget` (single tap = exact `1.5 ml`, strict drop cap)
  3. `Color Rescue` (pre-loaded ruined base + `Reset Base`)
  4. `Black Unlocked` (Lv 5+, high-concentration black `3×` white tinting strength; 5th dish & 3D spout hidden on Lv 1–4)
  5. `Dual-Tone` (2 sequential batches, dual progress dots, averaged star rating)
  6. `Broken Nozzle` (locked/dimmed pigment channel)
  7. `Flash Memory` (4s/3.5s/3s target reveal -> dark washi `?` curtain + 1× `Peek 1.5s`)
  8. `Boss Rush` (Lv 10/20/30: 60s/65s 3-color sprint with `+12s`/`+10s` per pass)
- [x] Persisted progress, star totals, vessel unlocks (`0★ Shino`, `12★ Raku`, `30★ Celadon`, `55★ Kintsugi`), swatch collection, and daily streak via `PlatformAdapter.saveData/loadData`.

### 2.2 Washi UI, Silent Onboarding & One Chapter One Masterpiece (`src/ui/`)
- [x] `hudController.ts`: Top washi swatch card (`Target` / split `Target | Yours` in Reveal), bottom rock-pigment dishes, desktop keyboard bindings (`1–5`, `Space`, `F`, `M`) gated strictly by `platform.isDesktopKeyboardEnabled()`, persistent top-right SVG Mute button.
- [x] **Silent Onboarding (Lv 1, zero tutorial modals)**: 0–3s breathing Kintsugi gold rim on `Yellow` and `White` dishes (fades after 0.4s press) + 120° dashed swirl arc at `≥ 4.0 ml` (dismissed permanently on first stir).
- [x] `resultSheet.ts`: Frosted washi bottom sheet, 480ms score roll with tick SFX, directional K-M hint, `Tweak Batch` vs `Next Level`. On ≥ 90% (3★), vermilion 「極」 hanko stamp (`mix-blend-mode: multiply`, 2px press bounce + `playHankoStamp()` + 14 slow-rising gold dust motes + `platform.happytime()` — ZERO sunburst rays).
- [x] `drawerController.ts` & `masterpieceArt.ts`: 4-tab Atelier Drawer (Chapters + 3 `<5 KB` SVG woodblock illustrations with `1.2s` watercolor bloom using the player's actual mixed color, Daily 3-Color, Swatch Book wall, Star-unlocked Ceramic Vessels) + `1080×1350` offscreen-Canvas **Save Card** PNG exporter.

---

## Sprint 3: CrazyGames Basic Launch QA, Responsive Matrix & Release (Completed)

### 3.1 Launch Funnel & Compliance Audit
- [x] Verified **Land Directly in Gameplay**: boots directly into playable Lv 1 (`Chalk Mustard`) with zero splash/menu/login blockers; `gameplayStart()` / `gameplayStop()` wired to gameplay and drawer transitions; browser long-press `contextmenu` suppressed.
- [x] Verified **Zero Monetization Surface**: automated QA (`npm run qa`) & live DOM audit confirm `BASIC_LAUNCH_FLAGS` (`adsEnabled: false`, `iapEnabled: false`) and 0 ad/RV/IAP buttons or popups.
- [x] Verified **Localization & Global Mute**: native English default UI across all HUD/Result/Drawer copy; persistent top-right SVG Mute button + global `M` shortcut (`e.key` + `e.code === 'KeyM'`) + `visibilitychange`/`blur` auto-suspend.
- [x] Verified **CrazyGames SDK v3 Host Loader**: dynamically loads `crazygames-sdk-v3.js` only on `crazygames.com` / `crazygames.dev` hosts while making zero external requests on standalone / GitHub Pages builds.
- [x] Verified all 6 Doc 05 analytics events (`session_start`, `level_start`, `mix_evaluated`, `level_complete`, `level_abandon`, `daily_complete`).

### 3.2 Resolution, Refresh-Rate, Visual Craft & Performance Matrix
- [x] Passed live geometry & visual audit across all **11 CrazyGames resolutions** (`907×510`, `1216×684`, `1077×606`, `821×462`, `1366×768`, `1920×1080`, `1536×864`, `1280×720`, `800×450`, `1080×607`, and `390×844` 9:16 portrait): 0 scrollbars, 0 clipped controls, 0 HUD overlap, tuned 9:16 portrait camera framing.
- [x] Verified **60Hz / 120Hz / 144Hz** physics & timer parity via `npm run qa` (`< 0.02` drift across pour, auto-stir, manual drag-stir, Flash Memory, and Boss Rush).
- [x] Verified **Art & Color Fidelity**: Khronos PBR `NeutralToneMapping`, color-true `toneMapped: false` liquid disc matching top swatch cards 1:1, procedural PBR textures (Hinoki wood, Kyoto river stone, brushed brass + precision collars, Fresnel glass tubes, speckled Shino/Raku/Celadon/Kintsugi ceramic glazes), and 3 museum-grade `960×540` generated WebP chapter masterpieces with progressive feathered watercolor reveal.
- [x] Verified bundle budget: **1.60 MB across 15 files** (well below 20 MB CrazyGames mobile cap & 1500-file ceiling), 100% relative `./` paths, CI-gated `npm run qa` in `.github/workflows/deploy.yml`, live deployed on GitHub Pages.

---

## Post-Launch Roadmap (After 7–21 Day Basic Launch Data Validation)
- **Go / No-Go Thresholds (Doc 04)**: Avg Playtime ≥ 8 min (hit ≥ 12–15 min), D1 Retention ≥ 20% (hit ≥ 28–35%), Gameplay Conversion ≥ 80% (hit ≥ 90%).
- **Phase 2 (CrazyGames Full Launch — IAA)**: Flip `adsEnabled: true` in `PlatformAdapter` for Formula Radar RV, Undo Pour RV, +1 Mix RV, and non-intrusive Midroll between levels (every 2–3 clears).
- **Phase 3 (Capacitor iOS / Google Play — IAA + IAP)**: Implement `CapacitorAdapter` (`hapticsEnabled: true`, AdMob/MAX, No-Ads Pack, Zen Master Pass, Ukiyo-e Masterpiece Expansion Packs).
