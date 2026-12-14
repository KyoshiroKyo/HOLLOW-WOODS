import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { PNG } from 'pngjs';

const sha256 = buf => crypto.createHash('sha256').update(buf).digest('hex');
const readJson = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const writeJson = (f, obj) => fs.writeFileSync(f, JSON.stringify(obj, null, 2) + '\n', 'utf8');
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const mix = (a, b, t) => [
  Math.round(a[0] + (b[0] - a[0]) * t),
  Math.round(a[1] + (b[1] - a[1]) * t),
  Math.round(a[2] + (b[2] - a[2]) * t),
];
const hexRgb = h => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
const noise = (x, y) => {
  let q = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  q = Math.imul(q ^ (q >>> 13), 1274126177);
  return ((q ^ (q >>> 16)) >>> 0) / 4294967296;
};

const TILED_DIR = 'reference/tiled/world-reforge';
const VIGIL_DIR = 'public/assets/environment/vigil';

// ============================================================================
// M2: BUILD EXPANDED CC0 ENVIRONMENT ART ATLAS (reforge_v3_kit.png) + PROVENANCE
// ============================================================================
const kenneyPacks = [
  ['roguelike-rpg-pack', 'Sheet', 'Kenney Vleugels with Lynn Evers'],
  ['roguelike-indoors', 'Indoor', 'Kenney Vleugels'],
  ['roguelike-caves-dungeons', 'Dungeon', 'Kenney Vleugels'],
];
const provenanceSources = [];
const [sheetR, sheetI, sheetD] = kenneyPacks.map(([packName, key, author]) => {
  const dir = path.join(TILED_DIR, 'Kenney', packName);
  const licenseText = fs.readFileSync(path.join(dir, 'License.txt'), 'utf8');
  if (!licenseText.includes('CC0')) throw new Error(`Missing CC0 license for ${packName}`);
  const filePath = path.join(dir, `roguelike${key}_transparent.png`);
  const raw = fs.readFileSync(filePath);
  provenanceSources.push({
    pack: packName,
    sourceUrl: `https://kenney.nl/assets/${packName}`,
    author,
    license: 'CC0 1.0 Universal',
    localSource: filePath.replace(/\\/g, '/'),
    sha256: sha256(raw),
    importedAt: '2026-12-14',
    modifications: 'Selected 16x16 tiles upscaled nearest-neighbor 2x to 32x32, graded to Hollow Woods Dark Moss & Ember Gold palette.',
  });
  return PNG.sync.read(raw);
});

// 60 curated environment tiles (10 columns x 6 rows = 320x192 px)
// Each entry: [sheet, col, row, category, emissive]
const V3_KIT = [
  // Row 0: Cliffs, rocks, boulders, cave arch, mossy stone
  ['cliff_top',      sheetD,  1,  0, 'cliff', false],
  ['cliff_face',     sheetD,  0,  1, 'cliff', false],
  ['cliff_moss',     sheetD,  4,  2, 'cliff', false],
  ['cave_arch_l',    sheetD,  8,  0, 'cave',  false],
  ['cave_arch_c',    sheetD,  9,  0, 'cave',  false],
  ['cave_arch_r',    sheetD, 10,  0, 'cave',  false],
  ['stalagmite_a',   sheetD,  5,  0, 'cave',  false],
  ['stalagmite_b',   sheetD,  6,  0, 'cave',  false],
  ['rubble_pile',    sheetD, 13, 15, 'ruin',  false],
  ['boulder_moss',   sheetR, 52, 20, 'rock',  false],
  // Row 1: Water, cascades, bridges, docks, marsh reeds
  ['bridge_wood_h',  sheetR, 47, 23, 'bridge', false],
  ['bridge_wood_v',  sheetR, 47, 24, 'bridge', false],
  ['bridge_post',    sheetR, 48, 23, 'bridge', false],
  ['bridge_stone',   sheetD, 10,  2, 'bridge', false],
  ['pier_plank',     sheetR, 46, 23, 'bridge', false],
  ['water_lily_a',   sheetR,  1,  8, 'water',  false],
  ['water_lily_b',   sheetR,  2,  8, 'water',  false],
  ['marsh_reed_a',   sheetR,  4, 10, 'flora',  false],
  ['marsh_reed_b',   sheetR,  5, 10, 'flora',  false],
  ['waterfall_foam', sheetR,  3,  2, 'water',  true],
  // Row 2: Medieval village, cottages, roofs, carts, barrels, fences
  ['roof_slate_l',   sheetR, 36, 15, 'village', false],
  ['roof_slate_c',   sheetR, 37, 15, 'village', false],
  ['roof_slate_r',   sheetR, 38, 15, 'village', false],
  ['chimney_stone',  sheetR, 39, 15, 'village', false],
  ['timber_wall',    sheetR, 35, 16, 'village', false],
  ['market_crate',   sheetR, 28,  0, 'village', false],
  ['village_barrel', sheetR, 24,  0, 'village', false],
  ['wood_cart',      sheetR, 48, 15, 'village', false],
  ['hay_bale',       sheetR, 26,  2, 'village', false],
  ['wood_fence',     sheetR, 47, 22, 'village', false],
  // Row 3: Gothic architecture, cathedral nave, pillars, altars, banners
  ['gothic_pillar',  sheetD,  0,  5, 'gothic', false],
  ['gothic_flute',   sheetD,  1,  5, 'gothic', false],
  ['gothic_ruin',    sheetD,  3,  5, 'gothic', false],
  ['gothic_plinth',  sheetD,  4,  5, 'gothic', false],
  ['gothic_wall_a',  sheetD, 10,  1, 'gothic', false],
  ['gothic_wall_b',  sheetD,  9,  1, 'gothic', false],
  ['gothic_vault',   sheetD, 24,  4, 'gothic', false],
  ['gothic_bars',    sheetD, 25,  4, 'gothic', false],
  ['gothic_niche',   sheetD, 26,  4, 'gothic', false],
  ['stone_steps',    sheetR, 29,  4, 'gothic', false],
  // Row 4: Necropolis, crypts, graves, braziers, lanterns, bones
  ['grave_slab',     sheetR, 50, 10, 'crypt', false],
  ['grave_cross',    sheetR, 51, 10, 'crypt', false],
  ['headstone',      sheetR, 52, 10, 'crypt', false],
  ['broken_stone',   sheetR, 53, 10, 'crypt', false],
  ['sarcophagus',    sheetR, 50, 11, 'crypt', false],
  ['iron_gate',      sheetR, 36,  0, 'crypt', false],
  ['brazier_lit',    sheetD, 14, 17, 'light', true],
  ['torch_stand',    sheetD, 13, 17, 'light', true],
  ['bone_pile',      sheetD,  3,  2, 'crypt', false],
  ['urn_ancient',    sheetR, 30,  0, 'crypt', false],
  // Row 5: Interiors, foundry, cellar, veil crystals, flora
  ['foundry_fire',   sheetR, 14,  0, 'interior', true],
  ['foundry_anvil',  sheetR, 15,  0, 'interior', false],
  ['work_table',     sheetR, 17,  0, 'interior', false],
  ['bookshelf',      sheetI,  7, 14, 'interior', false],
  ['candle_cluster', sheetI, 19,  0, 'light',    true],
  ['cellar_rack',    sheetI, 19, 17, 'interior', false],
  ['crystal_vein',   sheetD, 11, 13, 'crystal',  true],
  ['ore_cluster',    sheetD, 15, 14, 'crystal',  true],
  ['garden_roses',   sheetR,  4, 10, 'flora',    false],
  ['wild_lilac',     sheetR,  1, 11, 'flora',    false],
];

const kitCols = 10;
const kitRows = Math.ceil(V3_KIT.length / kitCols);
const kitPng = new PNG({ width: kitCols * 32, height: kitRows * 32 });
const kitKeyToIndex = new Map();

V3_KIT.forEach(([name, src, u, v, category, emissive], idx) => {
  kitKeyToIndex.set(name, idx);
  const dstX0 = (idx % kitCols) * 32;
  const dstY0 = Math.floor(idx / kitCols) * 32;
  const grade = emissive
    ? [0.94, 0.88, 0.78]
    : category === 'crystal'
      ? [0.58, 0.72, 0.85]
      : category === 'water'
        ? [0.46, 0.62, 0.66]
        : [0.48, 0.53, 0.52];
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      const sx = Math.min(src.width - 1, 17 * u + (x >> 1));
      const sy = Math.min(src.height - 1, 17 * v + (y >> 1));
      const si = (sy * src.width + sx) * 4;
      const di = ((dstY0 + y) * kitPng.width + (dstX0 + x)) * 4;
      kitPng.data[di]     = Math.min(255, Math.round(src.data[si] * grade[0]));
      kitPng.data[di + 1] = Math.min(255, Math.round(src.data[si + 1] * grade[1]));
      kitPng.data[di + 2] = Math.min(255, Math.round(src.data[si + 2] * grade[2]));
      kitPng.data[di + 3] = src.data[si + 3];
    }
  }
});

const kitBuf = PNG.sync.write(kitPng);
const kitOutPath = path.join(VIGIL_DIR, 'reforge_v3_kit.png');
fs.writeFileSync(kitOutPath, kitBuf);
writeJson(path.join(VIGIL_DIR, 'REFORGE_V3_PROVENANCE.json'), {
  version: 'HW-DEV05-Q2-WorldReforgeV3',
  assetPath: kitOutPath.replace(/\\/g, '/'),
  sha256: sha256(kitBuf),
  dimensions: { width: kitPng.width, height: kitPng.height, tileSize: 32, tileCount: V3_KIT.length },
  paletteLock: ['#141712', '#1F241B', '#C8963E', '#E09F3E', '#E8DFC8', '#C8CFC2'],
  sources: provenanceSources,
  tiles: V3_KIT.map(([name, , , , category, emissive], index) => ({ index, name, category, emissive })),
});
console.log(`[M2] Built ${kitOutPath} (${V3_KIT.length} CC0 tiles, sha256=${sha256(kitBuf).slice(0, 12)})`);

// ============================================================================
// M1 & M3: WORLD REFORGE V3 — PHYSICAL EXPANSIONS & BIOME-DISTINCT GROUND/LANDMARKS
// ============================================================================
// Carefully evaluated expansions (all origin shifts are exact multiples of 32px so
// existing world coordinates, triggers, NPCs, colliders, and Save Schema 3 stay 100% valid!)
const EXPANSIONS = {
  fog_crossing:             { x: 0,    y: -128,  width: 480,  height: 488 },
  broken_bell_shrine:       { x: 4000, y: -64,   width: 1152, height: 728 },
  sub_bell_workshop:        { x: 1120, y: 1040,  width: 640,  height: 480 },
  sub_root_cellar:          { x: 352,  y: 1040,  width: 768,  height: 400 },
  whispering_grove_sanctum: { x: 480,  y: -800,  width: 1152, height: 576 },
  abyssal_chasm:            { x: 1600, y: -1344, width: 1408, height: 704 },
  drowned_mire_depths:      { x: 2880, y: 740,   width: 1280, height: 704 },
  sunken_crypt_ruins:       { x: 3350, y: -704,  width: 1280, height: 704 },
  veil_origin_cavern:       { x: 480,  y: 1440,  width: 1280, height: 704 },
};

// Biome-distinct terrain accents, secondary exploration trails, architectural plazas,
// and V3 landmark placements (in local tile coords of the NEW map dimensions).
const V3_BIOMES = {
  fog_crossing: {
    label: 'Misty Fen Trailhead & Northern Watch-Ridge',
    palette: ['21332a', '3b5230', '695234'],
    waterHex: '1d4650',
    accentBranches: [
      { kind: 't', radius: 18, pts: [[210, 305], [240, 210], [235, 110], [320, 72]] },
      { kind: 's', radius: 22, pts: [[180, 70], [320, 72], [430, 128]] },
      { kind: 'w', radius: 22, pts: [[0, 390], [115, 420], [260, 465], [400, 480]] },
    ],
    stamps: [
      ['gothic_ruin', 5, 1], ['gothic_pillar', 6, 1], ['torch_stand', 7, 1], ['gothic_pillar', 10, 1],
      ['boulder_moss', 2, 2], ['boulder_moss', 12, 2], ['cliff_moss', 3, 0], ['cliff_moss', 11, 0],
      ['water_lily_a', 3, 13], ['marsh_reed_a', 5, 13], ['wood_fence', 9, 12],
    ],
  },
  bellhollow: {
    label: 'Ember-Lit Market Village & Watchtower Square',
    palette: ['2e422a', '526134', '7b5534'],
    waterHex: '234d56',
    accentBranches: [
      { kind: 's', radius: 34, pts: [[260, 480], [420, 465], [610, 475]] },
      { kind: 't', radius: 18, pts: [[820, 470], [920, 350], [980, 240]] },
    ],
    stamps: [
      ['wood_cart', 13, 16], ['hay_bale', 28, 17], ['market_crate', 16, 16], ['village_barrel', 15, 16],
      ['garden_roses', 8, 15], ['wild_lilac', 10, 14], ['brazier_lit', 19, 15], ['stone_steps', 22, 16],
      ['wood_fence', 23, 19], ['wood_fence', 24, 19],
    ],
  },
  sanctuary_farm: {
    label: 'Irrigated Herb Terraces & Millstream Orchard',
    palette: ['3f4d28', '6a6c34', '835836'],
    waterHex: '24565e',
    accentBranches: [
      { kind: 'w', radius: 24, pts: [[510, 260], [545, 340], [565, 465]] },
      { kind: 'b', radius: 20, pts: [[485, 315], [575, 315]] },
      { kind: 't', radius: 16, pts: [[160, 200], [110, 120], [260, 95]] },
    ],
    stamps: [
      ['bridge_wood_h', 16, 9], ['bridge_post', 15, 9], ['bridge_post', 17, 9],
      ['water_lily_a', 16, 11], ['water_lily_b', 17, 13], ['hay_bale', 2, 3],
      ['wood_cart', 5, 3], ['garden_roses', 9, 4], ['wild_lilac', 13, 4],
    ],
  },
  outer_woods: {
    label: 'Rangers Brook Ford & Mossy Timber Trail',
    palette: ['203524', '364b28', '6b4c34'],
    waterHex: '1e4a52',
    accentBranches: [
      { kind: 'w', radius: 20, pts: [[315, 0], [305, 110], [342, 205], [322, 310], [358, 420], [340, 480]] },
      { kind: 'b', radius: 26, pts: [[285, 205], [385, 212]] },
      { kind: 't', radius: 15, pts: [[165, 260], [88, 340], [95, 420]] },
    ],
    stamps: [
      ['bridge_post', 9, 5], ['bridge_post', 11, 5], ['bridge_post', 9, 7], ['bridge_post', 11, 7],
      ['water_lily_a', 10, 3], ['marsh_reed_a', 11, 9], ['marsh_reed_b', 9, 11],
      ['boulder_moss', 4, 12], ['gothic_ruin', 12, 2],
    ],
  },
  crooked_path: {
    label: 'Quarry Ridge, Switchback Hollow & Creek Bend',
    palette: ['28341f', '4b4a25', '725030'],
    waterHex: '1c444c',
    accentBranches: [
      { kind: 't', radius: 18, pts: [[485, 135], [560, 260], [665, 385], [780, 245]] },
      { kind: 'w', radius: 26, pts: [[835, 560], [990, 468], [1110, 472], [1280, 432]] },
      { kind: 's', radius: 20, pts: [[560, 280], [650, 285]] },
    ],
    stamps: [
      ['cliff_top', 27, 3], ['cliff_face', 28, 3], ['cliff_moss', 29, 3], ['ore_cluster', 30, 4],
      ['rubble_pile', 26, 4], ['gothic_ruin', 17, 8], ['stone_steps', 20, 10],
      ['marsh_reed_a', 31, 15], ['water_lily_a', 34, 14], ['brazier_lit', 24, 6],
    ],
  },
  deep_forest: {
    label: 'Sir Mordric Oath Bastion & Ancient Timber Canopy',
    palette: ['142721', '2e4026', '4c3428'],
    waterHex: '183c3c',
    bossStyle: 'mordric_bastion',
    accentBranches: [
      { kind: 's', radius: 40, pts: [[1275, 225], [1470, 225], [1630, 225]] },
      { kind: 't', radius: 18, pts: [[540, 315], [750, 175], [990, 150], [1145, 295]] },
    ],
    stamps: [
      ['gothic_wall_a', 40, 2], ['gothic_wall_b', 41, 2], ['gothic_wall_a', 45, 2], ['gothic_wall_b', 46, 2],
      ['gothic_pillar', 39, 4], ['gothic_pillar', 39, 10], ['brazier_lit', 40, 4], ['brazier_lit', 40, 10],
      ['brazier_lit', 49, 4], ['brazier_lit', 49, 10], ['grave_cross', 26, 4], ['broken_stone', 28, 4],
      ['rubble_pile', 37, 13], ['boulder_moss', 19, 3],
    ],
  },
  silent_mire: {
    label: 'Shadow Behemoth Sunken Embankment & Drowned Causeway',
    palette: ['142f2a', '264431', '52432d'],
    waterHex: '113530',
    bossStyle: 'behemoth_mire',
    accentBranches: [
      { kind: 'w', radius: 42, pts: [[30, 500], [220, 415], [415, 510], [705, 515], [840, 405], [1035, 540]] },
      { kind: 'b', radius: 22, pts: [[190, 208], [350, 184], [485, 148]] },
      { kind: 'b', radius: 24, pts: [[775, 174], [910, 192]] },
    ],
    stamps: [
      ['pier_plank', 10, 6], ['pier_plank', 11, 6], ['bridge_post', 9, 5], ['bridge_post', 12, 5],
      ['gothic_ruin', 24, 3], ['gothic_ruin', 30, 8], ['brazier_lit', 26, 4], ['brazier_lit', 32, 4],
      ['water_lily_a', 5, 14], ['water_lily_b', 13, 15], ['marsh_reed_a', 17, 15], ['marsh_reed_b', 22, 14],
      ['bone_pile', 28, 13], ['broken_stone', 31, 14],
    ],
  },
  broken_bell_shrine: {
    label: 'Mire Warden Fractured Gothic Cathedral Nave (Expanded V3)',
    palette: ['212533', '31373e', '4c4340'],
    waterHex: '18313a',
    bossStyle: 'mire_warden_cathedral',
    accentBranches: [
      { kind: 's', radius: 36, pts: [[0, 344], [240, 344], [520, 344], [860, 344], [1050, 344]] },
      { kind: 's', radius: 34, pts: [[512, 110], [512, 620]] },
      { kind: 't', radius: 22, pts: [[190, 210], [320, 105], [760, 105], [990, 220], [990, 480], [760, 600], [320, 600], [190, 490]] },
    ],
    stamps: [
      ['gothic_vault', 10, 2], ['gothic_vault', 15, 2], ['gothic_vault', 20, 2], ['gothic_vault', 25, 2],
      ['gothic_pillar', 8, 5], ['gothic_pillar', 8, 16], ['gothic_pillar', 14, 4], ['gothic_pillar', 14, 17],
      ['gothic_pillar', 22, 4], ['gothic_pillar', 22, 17], ['gothic_pillar', 30, 6], ['gothic_pillar', 30, 15],
      ['brazier_lit', 9, 5], ['brazier_lit', 9, 16], ['brazier_lit', 29, 6], ['brazier_lit', 29, 15],
      ['gothic_ruin', 32, 9], ['gothic_ruin', 32, 12], ['sarcophagus', 31, 4], ['sarcophagus', 31, 17],
      ['rubble_pile', 27, 2], ['rubble_pile', 27, 19], ['stone_steps', 33, 10],
    ],
  },
  ancient_rune_puzzle: {
    label: 'Sunken Rune Archive & Mossy Monolith Court',
    palette: ['172c28', '33473d', '625d4a'],
    waterHex: '143b3c',
    accentBranches: [
      { kind: 's', radius: 26, pts: [[20, 108], [195, 122], [370, 166]] },
      { kind: 'w', radius: 16, pts: [[32, 188], [130, 245], [260, 248], [365, 205]] },
    ],
    stamps: [
      ['gothic_flute', 1, 2], ['gothic_flute', 10, 2], ['crystal_vein', 3, 5], ['crystal_vein', 8, 5],
      ['brazier_lit', 3, 1], ['brazier_lit', 8, 1],
    ],
  },
  sub_bell_workshop: {
    label: 'Ancient Bronze Bell Foundry & Casting Wing (Expanded V3)',
    palette: ['242125', '443932', '7a5036'],
    waterHex: '1c3f48',
    interiorStyle: 'foundry',
    accentBranches: [
      { kind: 's', radius: 24, pts: [[240, 20], [240, 380], [490, 380], [540, 220]] },
      { kind: 'w', radius: 24, pts: [[485, 160], [560, 160], [560, 270], [485, 270]] },
    ],
    stamps: [
      ['foundry_fire', 15, 2], ['foundry_fire', 16, 2], ['foundry_anvil', 16, 5], ['work_table', 15, 9],
      ['bookshelf', 17, 2], ['village_barrel', 17, 10], ['market_crate', 16, 11], ['brazier_lit', 14, 11],
      ['urn_ancient', 18, 11], ['gothic_pillar', 14, 2], ['gothic_pillar', 18, 2],
    ],
  },
  sub_root_cellar: {
    label: 'Subterranean Root Cistern & Western Fungal Vault (Expanded V3)',
    palette: ['182123', '303228', '5b452d'],
    waterHex: '15383e',
    interiorStyle: 'cellar',
    accentBranches: [
      { kind: 't', radius: 22, pts: [[120, 195], [260, 195], [370, 195]] },
      { kind: 'w', radius: 26, pts: [[65, 255], [135, 315], [220, 335]] },
    ],
    stamps: [
      ['cellar_rack', 2, 3], ['cellar_rack', 3, 3], ['village_barrel', 2, 5], ['village_barrel', 3, 5],
      ['stalagmite_a', 1, 2], ['stalagmite_b', 1, 9], ['crystal_vein', 4, 9], ['candle_cluster', 4, 4],
      ['boulder_moss', 5, 10], ['urn_ancient', 2, 10],
    ],
  },
  sub_whispering_clearing: {
    label: 'Pilgrim Hollow & Ancient Sanctum Threshold',
    palette: ['172525', '324234', '634f37'],
    waterHex: '163b3e',
    accentBranches: [
      { kind: 's', radius: 20, pts: [[180, 165], [260, 225], [340, 280]] },
    ],
    stamps: [
      ['gothic_flute', 2, 4], ['crystal_vein', 4, 8], ['brazier_lit', 8, 7], ['wild_lilac', 3, 8],
    ],
  },
  forgotten_sanctum: {
    label: 'Forgotten Sanctum Cascades & Vigil Necropolis',
    palette: ['193532', '2e4f39', '745f45'],
    waterHex: '126872',
    skipGroundRewrite: true, // Preserve V2 terrain + enhance vigil-necropolis blending & contrast!
    stamps: [
      ['brazier_lit', 46, 30], ['brazier_lit', 58, 30], ['gothic_pillar', 45, 31], ['gothic_pillar', 59, 31],
      ['sarcophagus', 41, 17], ['sarcophagus', 62, 17], ['grave_cross', 39, 19], ['grave_cross', 64, 19],
    ],
  },
  // 5 DRAFT MAPS (Offline Reforge V3 — strictly locked at runtime!)
  abyssal_chasm: {
    label: 'Abyssal Chasm Basalt Causeway & Twin Rift Spires (DRAFT V3)',
    palette: ['14151f', '3a3442', '645450'],
    waterHex: '0c0e1b',
    accentBranches: [
      { kind: 'v', radius: 118, pts: [[30, 96], [420, 260], [740, 270], [1020, 440], [1390, 495]] },
      { kind: 's', radius: 38, pts: [[640, 700], [620, 520], [520, 380], [630, 260], [820, 165], [1080, 145]] },
      { kind: 'b', radius: 28, pts: [[515, 388], [670, 232]] },
      { kind: 't', radius: 22, pts: [[640, 505], [910, 525], [1160, 610]] },
    ],
    stamps: [
      ['cliff_top', 10, 13], ['cliff_face', 11, 13], ['gothic_ruin', 16, 12], ['gothic_pillar', 21, 5],
      ['brazier_lit', 18, 12], ['brazier_lit', 23, 6], ['crystal_vein', 26, 4], ['crystal_vein', 32, 4],
      ['stalagmite_a', 36, 15], ['stalagmite_b', 38, 16], ['rubble_pile', 28, 16],
    ],
  },
  drowned_mire_depths: {
    label: 'Drowned Mire Reed Archipelago & Sunken Belfry (DRAFT V3)',
    palette: ['132c2f', '334c42', '544028'],
    waterHex: '0e2e33',
    accentBranches: [
      { kind: 'w', radius: 135, pts: [[45, 380], [340, 240], [760, 420], [1230, 230]] },
      { kind: 'b', radius: 26, pts: [[500, 0], [505, 185], [415, 275], [395, 470], [620, 575], [920, 535]] },
      { kind: 'b', radius: 22, pts: [[420, 285], [645, 330], [855, 225], [1110, 185]] },
    ],
    stamps: [
      ['pier_plank', 14, 9], ['pier_plank', 15, 9], ['gothic_ruin', 27, 6], ['gothic_pillar', 30, 8],
      ['water_lily_a', 6, 11], ['water_lily_b', 18, 12], ['marsh_reed_a', 24, 15], ['marsh_reed_b', 33, 12],
      ['brazier_lit', 16, 17], ['brazier_lit', 29, 16], ['sarcophagus', 34, 6],
    ],
  },
  whispering_grove_sanctum: {
    label: 'Moonlit Orchard of Echoes & Twin Spirit Streams (DRAFT V3)',
    palette: ['162a24', '3e5c35', '745c40'],
    waterHex: '1b4f54',
    accentBranches: [
      { kind: 'w', radius: 34, pts: [[260, 0], [235, 160], [140, 340], [70, 560]] },
      { kind: 'w', radius: 28, pts: [[940, 0], [970, 190], [1035, 375], [1085, 565]] },
      { kind: 't', radius: 26, pts: [[560, 565], [560, 355], [360, 270], [450, 130], [670, 125], [790, 265], [660, 380], [560, 355]] },
      { kind: 's', radius: 30, pts: [[380, 270], [575, 235], [775, 265]] },
    ],
    stamps: [
      ['gothic_pillar', 13, 4], ['gothic_pillar', 18, 3], ['gothic_pillar', 23, 4],
      ['gothic_pillar', 12, 11], ['gothic_pillar', 24, 11],
      ['garden_roses', 15, 9], ['garden_roses', 20, 9], ['wild_lilac', 14, 12], ['wild_lilac', 22, 12],
      ['brazier_lit', 17, 7], ['brazier_lit', 19, 7], ['water_lily_a', 6, 10], ['water_lily_b', 31, 9],
    ],
  },
  sunken_crypt_ruins: {
    label: 'Flooded Gothic Cloister & Ossuary Reliquary (DRAFT V3)',
    palette: ['202030', '414352', '5f4f44'],
    waterHex: '15283a',
    accentBranches: [
      { kind: 'w', radius: 48, pts: [[95, 520], [410, 445], [610, 540], [920, 380], [1260, 445]] },
      { kind: 's', radius: 38, pts: [[640, 695], [640, 155], [275, 150], [270, 385], [960, 385], [965, 160], [635, 160]] },
      { kind: 'b', radius: 28, pts: [[640, 425], [640, 595]] },
    ],
    stamps: [
      ['gothic_vault', 10, 4], ['gothic_vault', 14, 4], ['gothic_vault', 24, 4], ['gothic_vault', 28, 4],
      ['sarcophagus', 11, 7], ['sarcophagus', 13, 7], ['sarcophagus', 25, 7], ['sarcophagus', 27, 7],
      ['grave_cross', 16, 8], ['grave_cross', 22, 8], ['brazier_lit', 18, 5], ['brazier_lit', 21, 5],
      ['bone_pile', 8, 12], ['iron_gate', 19, 13], ['iron_gate', 20, 13],
    ],
  },
  veil_origin_cavern: {
    label: 'Bioluminescent Crystal Fault & Subterranean Waterfall (DRAFT V3)',
    palette: ['1c182e', '423553', '6f5c70'],
    waterHex: '14394c',
    accentBranches: [
      { kind: 'v', radius: 74, pts: [[180, 460], [430, 380], [670, 540], [920, 385], [1250, 370]] },
      { kind: 't', radius: 26, pts: [[345, 0], [330, 200], [490, 300], [720, 285], [880, 150], [1080, 220]] },
      { kind: 's', radius: 26, pts: [[485, 305], [595, 425], [785, 475], [955, 585]] },
      { kind: 'w', radius: 44, pts: [[45, 85], [175, 145], [140, 310]] },
    ],
    stamps: [
      ['stalagmite_a', 5, 9], ['stalagmite_b', 7, 9], ['stalagmite_a', 22, 4], ['stalagmite_b', 33, 5],
      ['crystal_vein', 15, 7], ['crystal_vein', 19, 6], ['crystal_vein', 24, 7], ['crystal_vein', 29, 16],
      ['ore_cluster', 17, 9], ['ore_cluster', 27, 15], ['waterfall_foam', 4, 4], ['brazier_lit', 11, 3],
    ],
  },
};

function paintBiomeLandscape(id, png, biome, oldPng, dxPx, dyPx) {
  const W = png.width;
  const H = png.height;
  const C = biome.palette.map(hexRgb);
  const waterCol = hexRgb(biome.waterHex);
  const voidCol = hexRgb('0b0d19');

  const floorStone = (x, y, base) => {
    const u = (x + (Math.floor(y / 18) % 2) * 16) % 32;
    const v = y % 18;
    const edge = u < 2 || v < 2;
    const jitter = noise((x - u) / 32, (y - v) / 18) * 0.14;
    return mix(base, edge ? [12, 15, 20] : [142, 144, 126], edge ? 0.62 : (v <= 3 ? 0.24 : 0.08) + jitter);
  };

  // Precompute branch distance field
  const branches = biome.accentBranches || [];
  const laneKind = new Uint8Array(W * H);
  const laneEdge = new Float32Array(W * H);
  const kindCode = { r: 1, t: 2, s: 3, w: 4, v: 5, b: 6 };

  for (const br of branches) {
    const code = kindCode[br.kind] || 2;
    for (let i = 1; i < br.pts.length; i++) {
      const [x1, y1] = br.pts[i - 1];
      const [x2, y2] = br.pts[i];
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len2 = dx * dx + dy * dy || 1;
      const pad = br.radius + 16;
      const yMin = Math.max(0, Math.floor(Math.min(y1, y2) - pad) & ~1);
      const yMax = Math.min(H, Math.ceil(Math.max(y1, y2) + pad));
      const xMin = Math.max(0, Math.floor(Math.min(x1, x2) - pad) & ~1);
      const xMax = Math.min(W, Math.ceil(Math.max(x1, x2) + pad));
      for (let y = yMin; y < yMax; y += 2) {
        for (let x = xMin; x < xMax; x += 2) {
          const t = clamp(((x - x1) * dx + (y - y1) * dy) / len2);
          const dist = Math.hypot(x - x1 - dx * t, y - y1 - dy * t);
          const wig = br.kind === 'b' ? 0 : Math.sin(x / 17 + y / 23) * 3 + Math.cos(y / 14 - x / 35) * 3 + (noise(x >> 2, y >> 2) - 0.5) * 6;
          const edge = br.radius - dist + wig;
          if (edge < -6) continue;
          const idx = y * W + x;
          if (laneKind[idx] === 0 || laneEdge[idx] < edge) {
            laneKind[idx] = code;
            laneEdge[idx] = edge;
          }
        }
      }
    }
  }

  // Paint full 2x2 pixel-art landscape, preserving existing core road/layout where oldPng exists
  // while seamlessly blending expanded areas and applying V3 biome richness & boss territory architecture.
  for (let y = 0; y < H; y += 2) {
    for (let x = 0; x < W; x += 2) {
      const a = noise(x >> 1, y >> 1);
      const b = noise(x >> 3, y >> 3);
      const c = noise(x >> 4, y >> 4);
      const hill = Math.sin(x / 46 + Math.cos(y / 39)) + Math.cos(y / 41 + x / 150) + 0.5 * Math.sin(x / 24 + y / 16);
      const tone = clamp(0.42 + hill * 0.14 + (b - 0.5) * 0.16 + (c - 0.5) * 0.18 + (0.5 - a) * 0.06);
      let col = mix(C[0], C[1], Math.round(tone * 8) / 8);
      let light = (a - 0.5) * 7 + (b - 0.5) * 4;

      // Blend from existing V2 ground inside the preserved region (with organic feathered edge so expansion has ZERO rectangular cut!)
      if (oldPng) {
        const ox = x - dxPx;
        const oy = y - dyPx;
        if (ox >= 0 && ox < oldPng.width && oy >= 0 && oy < oldPng.height) {
          const oi = (oy * oldPng.width + ox) * 4;
          const oldCol = [oldPng.data[oi], oldPng.data[oi + 1], oldPng.data[oi + 2]];
          const marginX = Math.min(ox, oldPng.width - 1 - ox);
          const marginY = Math.min(oy, oldPng.height - 1 - oy);
          const expandedLeft = dxPx > 0;
          const expandedTop = dyPx > 0;
          const expandedRight = dxPx + oldPng.width < W;
          const expandedBottom = dyPx + oldPng.height < H;
          let keep = 0.86;
          if (expandedLeft && ox < 32) keep *= clamp((ox + (b - 0.5) * 12) / 32);
          if (expandedTop && oy < 32) keep *= clamp((oy + (b - 0.5) * 12) / 32);
          if (expandedRight && oldPng.width - 1 - ox < 32) keep *= clamp((oldPng.width - 1 - ox + (b - 0.5) * 12) / 32);
          if (expandedBottom && oldPng.height - 1 - oy < 32) keep *= clamp((oldPng.height - 1 - oy + (b - 0.5) * 12) / 32);
          col = mix(col, oldCol, clamp(keep));
        }
      }

      // Special interior / boss architecture ground styling
      if (biome.interiorStyle === 'foundry') {
        const border = Math.min(x, y, W - x, H - y);
        if (x >= 460 || y >= 390) {
          col = floorStone(x, y, [56, 54, 50]);
          if (border < 28 || y < 50) col = floorStone(x, y, [28, 27, 29]);
        }
        // East casting pit forge glow
        const forgeDist = Math.hypot(x - 515, y - 90);
        if (forgeDist < 150) {
          const glow = clamp(1 - forgeDist / 150);
          col = mix(col, [218, 96, 28], glow * glow * 0.45);
        }
      } else if (biome.interiorStyle === 'cellar') {
        const dist = Math.min(x, W - x, y * 1.4, (H - y) * 1.4) + hill * 8 + 6 * b;
        if (x < 140 && dist < 56) {
          col = floorStone(x, y, [38, 39, 39]);
          light -= 12;
        }
        // Subtle fungal bioluminescence in western cistern alcove
        const spDist = Math.hypot(x - 115, y - 285);
        if (spDist < 120) {
          const g = clamp(1 - spDist / 120);
          col = mix(col, [62, 134, 118], g * g * 0.28);
        }
      }

      if (biome.bossStyle === 'mire_warden_cathedral') {
        // Expanded Fractured Gothic Cathedral Nave (x: 180..1040, y: 110..610)
        const inNave = x > 190 && x < 1030 && y > 118 && y < 606;
        const inTransept = x > 390 && x < 640 && y > 68 && y < 656;
        if (inNave || inTransept) {
          col = mix(col, floorStone(x, y, [62, 64, 74]), 0.72);
          // Crimson sanctuary runner carpet down nave center (y ≈ 344)
          if (x > 210 && x < 980 && Math.abs(y - 344) < 42) {
            const borderTrim = Math.abs(y - 344) > 36;
            col = mix(col, borderTrim ? [168, 128, 62] : [98, 42, 46], borderTrim ? 0.75 : 0.46);
          }
          // Eastern Apse dais glow
          const apseD = Math.hypot(x - 950, y - 344);
          if (apseD < 125) {
            col = mix(col, [186, 134, 62], clamp(1 - apseD / 125) * 0.22);
          }
        }
      } else if (biome.bossStyle === 'mordric_bastion') {
        // Oath Bastion courtyard (x: 1245..1695, y: 82..410)
        if (x > 1245 && x < 1695 && y > 82 && y < 410) {
          col = mix(col, floorStone(x, y, [56, 51, 45]), 0.55);
          if (Math.abs(x - 1472) < 34) light += 6;
        }
      } else if (biome.bossStyle === 'behemoth_mire') {
        // Sunken Embankment stone rings & bog aura around eastern mire arena
        const dArena = Math.hypot((x - 920) * 0.9, (y - 320) * 1.25);
        if (dArena < 155) {
          col = mix(col, [58, 72, 56], 0.35);
          if (Math.abs(dArena - 132) < 5 && a > 0.25) light += 10;
        }
      }

      // Overlay V3 branch roads, stone plazas, streams, chasms, bridges
      const idx = y * W + x;
      const code = laneKind[idx];
      if (code > 0) {
        const edge = laneEdge[idx];
        let v = C[2];
        if (code === 4 || code === 5) {
          v = code === 5 ? voidCol : waterCol;
          if (edge < 8) v = mix(v, C[1], 0.42);
          if (edge >= 8 && edge < 12) light += 16;
          if (edge > 12) light += code === 5 ? -8 : ((noise(x >> 4, y >> 1) > 0.94 ? 16 : -1) + 3 * Math.sin(x / 18 + y / 6));
        } else if (code === 3) {
          v = floorStone(x, y, [60, 62, 58]);
        } else if (code === 6) {
          const plank = (id === 'outer_woods' || id === 'sanctuary_farm' ? x : y) % 12;
          v = plank < 2 ? [36, 27, 23] : plank < 4 ? [132, 95, 62] : [92, 68, 46];
          if (edge < 4) v = [54, 41, 31];
        } else {
          v = mix(C[2], C[0], code === 1 ? 0.16 : 0.34);
          light += edge < 4 ? -11 : edge < 8 ? -5 : 0;
        }
        col = mix(col, v, clamp((edge + 6) / 10));
      }

      // Apply subtle lighting & write 2x2 crisp pixel-art block (100% opaque alpha=255)
      const r = clamp(Math.round(col[0] + light), 0, 255);
      const g = clamp(Math.round(col[1] + light), 0, 255);
      const bl = clamp(Math.round(col[2] + light), 0, 255);
      for (let py = 0; py < 2 && y + py < H; py++) {
        for (let px = 0; px < 2 && x + px < W; px++) {
          const di = ((y + py) * W + (x + px)) * 4;
          png.data[di] = r;
          png.data[di + 1] = g;
          png.data[di + 2] = bl;
          png.data[di + 3] = 255;
        }
      }
    }
  }
}

// ============================================================================
// M3: ENHANCE VIGIL NECROPOLIS (SMOOTH FEATHERING + HIGH-CONTRAST DUEL FLOOR)
// ============================================================================
function refineVigilNecropolis() {
  const necPath = 'public/assets/maps/forgotten-sanctum/vigil-necropolis.png';
  const png = PNG.sync.read(fs.readFileSync(necPath));
  const W = png.width;
  const H = png.height;
  // Smooth organic edge feathering so the cemetery blends cleanly into forgotten_sanctum-landscape.png
  // + subtle contrast darkening inside the central duel floor for crisp Meliodas/Warden/Telegraph readability.
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const alpha = png.data[i + 3];
      if (alpha === 0) continue;
      // Soft organic edge feather within 42px of outer sheet borders
      const edgeDist = Math.min(x, y, W - 1 - x, H - 1 - y);
      if (edgeDist < 44) {
        const organic = (Math.sin(x / 23) + Math.cos(y / 19)) * 7 + (noise(x >> 3, y >> 3) - 0.5) * 10;
        const factor = clamp((edgeDist + organic) / 42);
        png.data[i + 3] = Math.round(alpha * factor);
      }
      // Inside the central duel courtyard (avoiding outer tomb frames), gently deepen midtones
      // by ~8% so red/amber/teal telegraphs and dark iron + ember-gold silhouettes stand out crisply.
      if (x > 340 && x < W - 340 && y > 260 && y < H - 220) {
        const lum = 0.299 * png.data[i] + 0.587 * png.data[i + 1] + 0.114 * png.data[i + 2];
        if (lum > 72) {
          png.data[i]     = Math.round(png.data[i] * 0.91);
          png.data[i + 1] = Math.round(png.data[i + 1] * 0.92);
          png.data[i + 2] = Math.round(png.data[i + 2] * 0.94);
        }
      }
    }
  }
  const outBuf = PNG.sync.write(png);
  fs.writeFileSync(necPath, outBuf);
  const provPath = 'public/assets/maps/forgotten-sanctum/ASSET_PROVENANCE.json';
  const prov = readJson(provPath);
  prov.reforgeV3Polish = {
    updatedAt: '2026-12-14',
    vigilNecropolisSha256: sha256(outBuf),
    changes: 'Organic 44px feathered verge blending with Sanctum terrain + central duel floor contrast grade for combat & telegraph readability.',
  };
  writeJson(provPath, prov);
  console.log(`[M3] Refined ${necPath} (sha256=${sha256(outBuf).slice(0, 12)})`);
}

// ============================================================================
// APPLY WORLD REFORGE V3 TO ALL 18 MAPS + REGISTRIES IN LOCKSTEP
// ============================================================================
const zonesJsonPath = 'src/data/zones.json';
const tiledMapsPath = 'src/data/tiledWorldMaps.json';
const sanctumJsonPath = 'src/data/forgottenSanctum.json';
const worldPath = path.join(TILED_DIR, 'HOLLOW_WOODS.world');
const inventoryPath = path.join(TILED_DIR, 'ZONE_INVENTORY.json');

const zonesDoc = readJson(zonesJsonPath);
const tiledMaps = readJson(tiledMapsPath);
const sanctumCfg = readJson(sanctumJsonPath);
const worldDoc = readJson(worldPath);
const inventoryDoc = readJson(inventoryPath);

const sizeReport = [];

for (const zone of zonesDoc.zones) {
  const id = zone.id;
  const isDraft = zone.status === 'pending_construction';
  const isSanctum = id === sanctumCfg.id;
  const dir = isDraft
    ? path.join(TILED_DIR, 'drafts')
    : isSanctum
      ? 'public/assets/maps/forgotten-sanctum'
      : 'public/assets/maps/world-reforge';
  const tmjPath = path.join(dir, `${id}.tmj`);
  const map = readJson(tmjPath);
  const biome = V3_BIOMES[id];
  if (!biome) throw new Error(`Missing V3 biome config for ${id}`);

  const oldX = map.properties.find(p => p.name === 'worldX').value;
  const oldY = map.properties.find(p => p.name === 'worldY').value;
  const oldRenderW = map.properties.find(p => p.name === 'renderWidth').value;
  const oldRenderH = map.properties.find(p => p.name === 'renderHeight').value;
  const oldTilesW = map.width;
  const oldTilesH = map.height;

  const exp = EXPANSIONS[id];
  const newX = exp ? exp.x : oldX;
  const newY = exp ? exp.y : oldY;
  const newRenderW = exp ? exp.width : oldRenderW;
  const newRenderH = exp ? exp.height : oldRenderH;
  const dxPx = oldX - newX;
  const dyPx = oldY - newY;
  if (dxPx % 32 !== 0 || dyPx % 32 !== 0) {
    throw new Error(`Expansion offset for ${id} must be multiple of 32px (got ${dxPx}, ${dyPx})`);
  }
  const dxTile = dxPx / 32;
  const dyTile = dyPx / 32;
  const newTilesW = Math.ceil(newRenderW / 32);
  const newTilesH = Math.ceil(newRenderH / 32);

  // Update zone registry bounds (never shrink bellhollow gameplay bounds!)
  if (exp) {
    zone.bounds = { x: newX, y: newY, width: newRenderW, height: newRenderH };
    const wEntry = worldDoc.maps.find(m => path.basename(m.fileName, '.tmj') === id);
    if (wEntry) {
      wEntry.x = newX;
      wEntry.y = newY;
      wEntry.width = newRenderW;
      wEntry.height = newRenderH;
    }
    const iEntry = inventoryDoc.find(m => m.id === id);
    if (iEntry) {
      iEntry.x = newX;
      iEntry.y = newY;
      iEntry.width = newRenderW;
      iEntry.height = newRenderH;
    }
    map.width = newTilesW;
    map.height = newTilesH;
    map.properties.find(p => p.name === 'worldX').value = newX;
    map.properties.find(p => p.name === 'worldY').value = newY;
    map.properties.find(p => p.name === 'renderWidth').value = newRenderW;
    map.properties.find(p => p.name === 'renderHeight').value = newRenderH;
  }

  // Resize/shift existing layers if expanded
  if (exp) {
    for (const layer of map.layers) {
      if (layer.type === 'tilelayer' && Array.isArray(layer.data)) {
        if (layer.name === 'Ground') {
          // Ground will be reassigned sequential GIDs matching the new landscape sheet below
          layer.width = newTilesW;
          layer.height = newTilesH;
          continue;
        }
        const nextData = new Array(newTilesW * newTilesH).fill(0);
        for (let ty = 0; ty < oldTilesH; ty++) {
          for (let tx = 0; tx < oldTilesW; tx++) {
            const nx = tx + dxTile;
            const ny = ty + dyTile;
            if (nx >= 0 && nx < newTilesW && ny >= 0 && ny < newTilesH) {
              nextData[ny * newTilesW + nx] = layer.data[ty * oldTilesW + tx];
            }
          }
        }
        layer.data = nextData;
        layer.width = newTilesW;
        layer.height = newTilesH;
      } else if (layer.type === 'objectgroup' && Array.isArray(layer.objects)) {
        for (const obj of layer.objects) {
          obj.x += dxPx;
          obj.y += dyPx;
        }
      }
    }
  }

  // Repaint / expand the opaque Ground landscape PNG sheet
  const landscapeImageName = `${id}-landscape.png`;
  const landscapePath = path.join(dir, landscapeImageName);
  const oldGroundPng = fs.existsSync(landscapePath) ? PNG.sync.read(fs.readFileSync(landscapePath)) : null;

  if (!biome.skipGroundRewrite) {
    const newGroundPng = new PNG({ width: newTilesW * 32, height: newTilesH * 32 });
    paintBiomeLandscape(id, newGroundPng, biome, oldGroundPng, dxPx, dyPx);
    fs.writeFileSync(landscapePath, PNG.sync.write(newGroundPng));

    // Update the Ground tileset metadata & Ground layer GIDs cleanly
    const groundLayer = map.layers.find(l => l.name === 'Ground');
    const groundTileset = map.tilesets.find(s => s.image === landscapeImageName);
    if (!groundTileset) throw new Error(`Missing Ground tileset ${landscapeImageName} in ${id}`);
    const oldTileCount = groundTileset.tilecount;
    const newTileCount = newTilesW * newTilesH;
    const gidDelta = newTileCount - oldTileCount;

    groundTileset.imagewidth = newTilesW * 32;
    groundTileset.imageheight = newTilesH * 32;
    groundTileset.columns = newTilesW;
    groundTileset.tilecount = newTileCount;

    // If tilecount grew, shift subsequent tilesets' firstgid & any layer GIDs >= oldThreshold
    if (gidDelta !== 0) {
      const threshold = groundTileset.firstgid + oldTileCount;
      for (const ts of map.tilesets) {
        if (ts !== groundTileset && ts.firstgid >= threshold) {
          ts.firstgid += gidDelta;
        }
      }
      for (const layer of map.layers) {
        if (layer.type === 'tilelayer' && layer.name !== 'Ground' && Array.isArray(layer.data)) {
          layer.data = layer.data.map(raw => {
            const gid = raw & 0x0fffffff;
            if (gid >= threshold) return (raw & 0xf0000000) | (gid + gidDelta);
            return raw;
          });
        } else if (layer.type === 'objectgroup' && Array.isArray(layer.objects)) {
          for (const obj of layer.objects) {
            if (obj.gid && (obj.gid & 0x0fffffff) >= threshold) {
              obj.gid = (obj.gid & 0xf0000000) | ((obj.gid & 0x0fffffff) + gidDelta);
            }
          }
        }
      }
    }

    // Rewrite sequential Ground layer GIDs (triggers TiledWorldMap single-blit fast path!)
    groundLayer.data = Array.from({ length: newTileCount }, (_, idx) => groundTileset.firstgid + idx);
    groundLayer.width = newTilesW;
    groundLayer.height = newTilesH;
  }

  // Add/update the M2 Reforge V3 Landmarks tileset & tilelayer cleanly
  const relKitImage = isDraft
    ? '../../../../public/assets/environment/vigil/reforge_v3_kit.png'
    : '../../environment/vigil/reforge_v3_kit.png';
  let v3Set = map.tilesets.find(s => s.name === 'Reforge V3 Landmarks');
  if (!v3Set) {
    const maxEnd = Math.max(...map.tilesets.map(s => s.firstgid + s.tilecount));
    v3Set = {
      columns: kitCols,
      firstgid: maxEnd,
      image: relKitImage,
      imageheight: kitPng.height,
      imagewidth: kitPng.width,
      margin: 0,
      name: 'Reforge V3 Landmarks',
      spacing: 0,
      tilecount: V3_KIT.length,
      tileheight: 32,
      tilewidth: 32,
    };
    map.tilesets.push(v3Set);
  }

  let v3Layer = map.layers.find(l => l.name === 'Reforge V3 Landmarks');
  if (!v3Layer) {
    const maxLayerId = Math.max(0, ...map.layers.map(l => l.id || 0));
    v3Layer = {
      id: maxLayerId + 1,
      name: 'Reforge V3 Landmarks',
      type: 'tilelayer',
      visible: true,
      opacity: 1,
      width: newTilesW,
      height: newTilesH,
      x: 0,
      y: 0,
      data: new Array(newTilesW * newTilesH).fill(0),
    };
    // Insert right after Architecture and workstations (below object layers & necropolis)
    const archIdx = map.layers.findIndex(l => l.name === 'Architecture and workstations');
    if (archIdx >= 0) map.layers.splice(archIdx + 1, 0, v3Layer);
    else map.layers.push(v3Layer);
  } else {
    v3Layer.width = newTilesW;
    v3Layer.height = newTilesH;
    v3Layer.data = new Array(newTilesW * newTilesH).fill(0);
  }

  for (const [tileName, tx, ty] of biome.stamps || []) {
    const idx = kitKeyToIndex.get(tileName);
    if (idx === undefined) throw new Error(`Unknown V3 tile ${tileName}`);
    if (tx >= 0 && tx < newTilesW && ty >= 0 && ty < newTilesH) {
      v3Layer.data[ty * newTilesW + tx] = v3Set.firstgid + idx;
    }
  }

  // Register reforge_v3_kit.png in runtime image manifest for ACTIVE maps
  if (!isDraft) {
    const manifestEntry = isSanctum ? sanctumCfg : tiledMaps.find(m => m.id === id);
    if (manifestEntry && !manifestEntry.images.includes(relKitImage)) {
      manifestEntry.images.push(relKitImage);
    }
  }

  writeJson(tmjPath, map);
  sizeReport.push({
    id,
    status: isDraft ? 'DRAFT' : 'ACTIVE',
    before: `${oldRenderW}x${oldRenderH}`,
    after: `${newRenderW}x${newRenderH}`,
    expanded: Boolean(exp),
    biome: biome.label,
    v3Stamps: (biome.stamps || []).length,
  });
}

refineVigilNecropolis();

writeJson(zonesJsonPath, zonesDoc);
writeJson(tiledMapsPath, tiledMaps);
writeJson(sanctumJsonPath, sanctumCfg);
writeJson(worldPath, worldDoc);
writeJson(inventoryPath, inventoryDoc);

console.table(sizeReport);
console.log('[M1-M3] World Reforge V3 complete across all 18 maps.');
