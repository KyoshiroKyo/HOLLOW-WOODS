# HW-DEV05-Q3 — GLOBAL BUG FIX & MOVEMENT STABILIZATION REPORT

**Project:** HOLLOW WOODS (Phaser Engine)  
**Branch:** `main` (consolidated from `704c896`)  
**Scope:** M0 → M8 Global Stabilization, Smooth Meliodas Locomotion, Entity Sync, 13-Map Audit, Combat & Frame Pacing Optimization  

---

## 1. Movement Root Cause & Fix (M1 / M2)
- **Root Causes Identified:**
  1. `roundPixels: true` across `GameConfig.ts`, `CameraSystem.ts`, and `GameScene.ts` quantized sprite and camera coordinates separately before `2.2x` zoom, producing `±2.2` screen-pixel oscillation (`16` reversals in walk, `28/61` frames in steady run).
  2. `Physics.World.step()` executing before `Scene.update()` produced 1-frame `idle` flashes on move start (`idleWhileMoving: 19`).
  3. `resolvedStepSpeed` divided one substep's displacement by total multi-substep `substepTime` (halving `anims.timeScale` to `0.5x`), `DIRECTION_BUFFER_MS` caused `40 ms` opposite-axis moonwalking, and Arcade `fixedStep: true` caused step aliasing at varied refresh rates.
- **Fixes Applied:**
  - Disabled `roundPixels` counter-quantization while preserving `pixelArt: true` and `antialias: false`; enabled `fixedStep: false`; added frame-rate-independent `CameraSystem.update(delta)` verified across `30 / 60 / 120 / 144 FPS`.
  - Accumulated full `steppedDist` across substeps, added `justStartedMove` 1-frame bridge (`idleMidMoveFrames: 0`), added crisp velocity smoothing without idle sliding, and cleared `anims.timeScale = 1` on `playIdleAnim()`.

## 2. Global Entity, Map, Combat & Frame Pacing Fixes (M3 → M7)
- **Entities & Bosses (M3):** Removed residual sliding/knockback drift in `ShadowMonsters.ts`, `SkullWolfEntity.ts`, `EvilKnights.ts`; reset `bossSprite.anims.timeScale = 1` in `MireWardenBoss.ts`; updated `NPCEntity.ts` to `play(animKey, true)`.
- **13 Active Maps & HUD (M4):** Fixed pre-Reforge zone clamps in `GameScene.ts` (`broken_bell_shrine`, `sub_bell_workshop`, `ancient_rune_puzzle`) and fixed `ZoneBanner` / `PopupToast` vertical overlap in `UIScene.ts`. All `13` ACTIVE maps loaded with `0` console/page errors (`5` DRAFT zones preserved locked).
- **Combat & Warden AI (M5):** Added full lock guards to `castArt()` and zeroed `currentMoveVx/Vy` on attack/parry/roll/weapon toggle in `BlackKnightPlayer.ts`. Preserved `Lang Nha`, `Nguyệt Trảm`, `Lời Thề Bất Diệt`, and `CHAR-006 V3.2 Original` (`2400 / 1200 / 800 HP`, `ONE MAP — ONE BOSS`).
- **Frame Pacing (M6):** Removed per-frame spread/object allocations in `YSortingModule` & `updateFogOfWar()` (`GameScene.ts`), stopped rebuilding existing animations in `BlackKnightAnimations.ts`, and staggered `syncLoadedTiledMaps()` (`24 ms` ticks) in `WorldBuilder.ts`.
  - Steady gameplay (after deferred streaming): **`59.95 FPS`**, mean `16.68 ms`, P95 `17.3 ms`, P99 `19.6 ms`, max `20.2 ms`, `0` stutters `>100 ms`.
  - Recording mode (`1280x720`): **`59.27 FPS`**, mean `16.87 ms`, P95 `18.4 ms`, P99 `26.9 ms`.

## 3. Verification Summary (M8)
- `npm run check` (`tsc --noEmit`): PASS (exit `0`)
- `npm run verify:data`: PASS (`15/15`)
- `npm run build` (`vite build`): PASS (`147` modules)
- `node scripts/verify_zero_404_assets.mjs`: PASS (`176` valid, `0` missing)
- `node scripts/test_v153_save_schema3.mjs`: PASS (Save Schema 3 preserved)
- `node tests/verify_content_registry.mjs`: PASS (`92` entries, `0` duplicates/broken refs)
- `node scripts/validate_p2game_build.mjs`: PASS (`23/23` checks, `578` files, `129.68 MB`)
- `scripts/warden/verify-*.mjs` (7 suites: combat resolver, horse motion, warhorse, posture, spells, tactics, necropolis): ALL PASS (exit `0`)
- Tiled `.tmj` validation: `14/14` `.tmj` files parsed cleanly; `ZONE_INVENTORY.json` `17` entries (`12` active + `5` draft) + `forgotten_sanctum` (`13` active total)
- `npm run dev`: Verified HTTP `200`
- Windows Standalone Save Bridge (`WINDOWS\PLAY_HOLLOW_WOODS.bat` / `server.ps1`): Verified Boot 1 New Game -> Save (`bridgeAck: true`, `.hw_standalone_saves.json` persisted, `schemaVersion: 1.6.0`) -> Restart -> Boot 2 Continue (`continue_enabled: true`, `loaded_zone: fog_crossing`, `0` page errors).
