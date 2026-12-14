# HOLLOW WOODS DEV05 — HW-DEV05-Q2 GLOBAL QUALITY & WORLD REFORGE REPORT

- **Branch:** `hw_dev05_takeover`
- **Protected Codex Baseline:** `806e952cdafd340aaf9fa9aa9800079d4c51bb71`
- **Delivery Output:** `G:\HOLLOW_WOODS_AUDIT\PHASER_DEV05\GLOBAL_QUALITY_REFORGE`
- **Windows Package:** `HOLLOW_WOODS_DEV05_GLOBAL_QUALITY_REFORGE_WINDOWS.zip`

## Milestone Summary (M0 → M11)
- **Startup Optimization (`8b97912`):** Entry bundle `338.02 kB` → `179.88 kB` (`-46.8%`), removed `188.67 kB` `game-data` menu preload, Main Menu `403 ms` median (`16` reqs, `0` CHAR-006 downloads), New Game `2,179 ms`, Continue `2,164 ms`.
- **M1–M3 World Reforge V3, CC0 Art Expansion & Boss Territories (`e1a9c40`):** Reforged all 18 Tiled maps (13 ACTIVE + 5 DRAFT locked), physically expanded 9 cramped zones (`fog_crossing`, `broken_bell_shrine`, `sub_bell_workshop`, `sub_root_cellar`, plus all 5 DRAFTs offline) with 32px integer origin shifts preserving Save Schema 3 coordinates; curated 60-tile CC0 `reforge_v3_kit.png` with full SHA-256 & provenance; upgraded Sir Mordric, Shadow Behemoth, Mire Warden & Necropolis (`vigil-necropolis.png` 44px feathering + duel floor contrast).
- **M4–M8 Combat Intelligence, Meliodas Quality, Animation Polish, Performance & Bug Register (`11f6950`):**
  - Created `WardenCombatResolver.ts`: P1-01 melee vs ranged/AoE parry classification (ranged parry mitigates to 55% HP / 60% composure without reflecting damage or staggering boss), P1-02 Super Armor + `2600 ms` post-stagger resilience + light-attack anti-interrupt, P1-03 rushdown adaptation, P1-04 8-direction Escape-Corridor Guarantee (`director_escape_preserved`), P1-05 dismount stall fallback.
  - Meliodas M5/M6: Removed P1-09 invisible idle-fallback damage, fixed P1-10 weapon cadence/stamina balance (`wpn_walking_staff` / `wpn_hunting_hatchet` / `wpn_iron_spear`), added 150 ms combat input buffer & non-blocking 38 ms hit-stop, grounded roll & Warhorse leap shadows, synced `EquipmentModal.ts` tooltips.
  - M7 Performance (`HIGH` / `MEDIUM` / `LOW`): **~58.8 FPS**, **P95 16.8 ms**, **P99 ≤ 33.4 ms**, **0 frames >50 ms** (down from 109), atlas requests **57–58.5** in Phase II / **75** across full Phase I+Dismount+Phase II (down from **671**), post-exit menu residency **0**.
- **M9 Save Regression:** **25/25 PASS** (Save Schema 3 preserved, DEV04 legacy, all 13 ACTIVE maps, P1-11 legacy collider rescue, all 5 DRAFT locked, Phase I/II 2400/1200/800 Continue & victory states).
- **M10 Full Game QA:** Real keyboard/mouse runs with **0 errors / 0 404s**, **3 `.webm` videos** recorded, combat telemetry exported. Chapter VIII / WDN-07 Canon boundary preserved untouched.
- **M11 Windows Delivery:** Complete playable Windows standalone build, launcher (`PLAY_HOLLOW_WOODS.bat` + `server.ps1`), clean source archive, Tiled project, 18-map Before/After gallery, CC0 asset pack & licenses, reports, videos, SHA-256 manifest, and verified zip archive.
