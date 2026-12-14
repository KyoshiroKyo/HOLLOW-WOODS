import * as Phaser from 'phaser';
import {
  BLACK_KNIGHT_CONVERSION_ACTIONS_KEY,
  BLACK_KNIGHT_CONVERSION_AIR_KEY,
  BLACK_KNIGHT_CONVERSION_COMBAT_KEY,
  BLACK_KNIGHT_CONVERSION_STATES_KEY,
  BLACK_KNIGHT_CONVERSION_MOTION_KEY,
  SPRITE_SKULL_WOLF,
  PORTRAIT_SKULL_WOLF,
  SPRITE_SHADOW_CROW,
  SPRITE_SHADOW_EYES,
  SPRITE_SHADOW_BIG_BOSS,
  PORTRAIT_SHADOW_BIG_BOSS,
  SPRITE_MIST_BAT,
  SPRITE_WANDERING_SHADE,
  SPRITE_GOBLIN_SCOUT,
  SPRITE_FALLEN_KNIGHT,
  PORTRAIT_FALLEN_KNIGHT,
  SPRITE_MORDRIC_GUARD,
  SPRITE_LOREON_SENTRY,
  SPRITE_CRIMSON_KNIGHT,
  SPRITE_DREAD_HORSEMAN,
  PORTRAIT_DREAD_HORSEMAN,
  SPRITE_HOODED_KNIGHT,
  PORTRAIT_HOODED_KNIGHT,
} from '../config/Constants';

export const DEFERRED_BLACK_KNIGHT_ATLASES = [
  {
    key: BLACK_KNIGHT_CONVERSION_ACTIONS_KEY,
    png: 'assets/characters/black_knight/black_knight_conversion_actions.png',
    json: 'assets/characters/black_knight/black_knight_conversion_actions.json',
  },
  {
    key: BLACK_KNIGHT_CONVERSION_AIR_KEY,
    png: 'assets/characters/black_knight/black_knight_conversion_air.png',
    json: 'assets/characters/black_knight/black_knight_conversion_air.json',
  },
  {
    key: BLACK_KNIGHT_CONVERSION_COMBAT_KEY,
    png: 'assets/characters/black_knight/black_knight_conversion_combat.png',
    json: 'assets/characters/black_knight/black_knight_conversion_combat.json',
  },
  {
    key: BLACK_KNIGHT_CONVERSION_STATES_KEY,
    png: 'assets/characters/black_knight/black_knight_conversion_states.png',
    json: 'assets/characters/black_knight/black_knight_conversion_states.json',
  },
  {
    key: BLACK_KNIGHT_CONVERSION_MOTION_KEY,
    png: 'assets/characters/black_knight/black_knight_conversion_motion.png',
    json: 'assets/characters/black_knight/black_knight_conversion_motion.json',
  },
] as const;

const DEFERRED_ENEMY_IMAGES = [
  { key: PORTRAIT_SKULL_WOLF, url: 'assets/characters/monsters/portrait_skull_wolf.png' },
  { key: PORTRAIT_SHADOW_BIG_BOSS, url: 'assets/characters/bosses/portrait_shadow_big_boss.png' },
  { key: PORTRAIT_FALLEN_KNIGHT, url: 'assets/characters/enemies/portrait_fallen_knight.png' },
  { key: 'portrait_mordric_white', url: 'assets/characters/enemies/portrait_mordric_white.png' },
  { key: 'portrait_mordric_red', url: 'assets/characters/enemies/portrait_mordric_red.png' },
  { key: PORTRAIT_DREAD_HORSEMAN, url: 'assets/characters/enemies/portrait_dread_horseman.png' },
  { key: PORTRAIT_HOODED_KNIGHT, url: 'assets/characters/bosses/portrait_hooded_knight.png' },
] as const;

const DEFERRED_ENEMY_SHEETS = [
  { key: SPRITE_SKULL_WOLF, url: 'assets/characters/monsters/skull_wolf_sheet.png', frameWidth: 64, frameHeight: 64 },
  { key: SPRITE_SHADOW_CROW, url: 'assets/characters/monsters/shadow_crow_sheet.png', frameWidth: 64, frameHeight: 64 },
  { key: SPRITE_SHADOW_EYES, url: 'assets/characters/monsters/shadow_eyes_sheet.png', frameWidth: 48, frameHeight: 48 },
  { key: SPRITE_SHADOW_BIG_BOSS, url: 'assets/characters/bosses/shadow_big_boss_sheet.png', frameWidth: 80, frameHeight: 80 },
  { key: SPRITE_MIST_BAT, url: 'assets/characters/monsters/bat_sheet.png', frameWidth: 32, frameHeight: 32 },
  { key: SPRITE_WANDERING_SHADE, url: 'assets/characters/monsters/ghost_sheet.png', frameWidth: 32, frameHeight: 32 },
  { key: SPRITE_GOBLIN_SCOUT, url: 'assets/characters/monsters/goblin_scout_dagger_sheet.png', frameWidth: 64, frameHeight: 64 },
  { key: SPRITE_FALLEN_KNIGHT, url: 'assets/characters/enemies/fallen_knight_sheet.png', frameWidth: 64, frameHeight: 64 },
  { key: SPRITE_MORDRIC_GUARD, url: 'assets/characters/enemies/mordric_guard_sheet.png', frameWidth: 64, frameHeight: 64 },
  { key: SPRITE_LOREON_SENTRY, url: 'assets/characters/enemies/loreon_sentry_sheet.png', frameWidth: 64, frameHeight: 64 },
  { key: SPRITE_CRIMSON_KNIGHT, url: 'assets/characters/enemies/crimson_knight_sheet.png', frameWidth: 80, frameHeight: 80 },
  { key: SPRITE_DREAD_HORSEMAN, url: 'assets/characters/enemies/dread_horseman_sheet.png', frameWidth: 64, frameHeight: 64 },
  { key: SPRITE_HOODED_KNIGHT, url: 'assets/characters/bosses/hooded_knight_sheet.png', frameWidth: 160, frameHeight: 160 },
] as const;

export function queueDeferredBlackKnightAtlases(scene: Phaser.Scene): boolean {
  let queued = false;
  for (const atlas of DEFERRED_BLACK_KNIGHT_ATLASES) {
    if (scene.textures.exists(atlas.key)) continue;
    scene.load.atlas(atlas.key, atlas.png, atlas.json);
    queued = true;
  }
  return queued;
}

export function queueDeferredEnemyAssets(scene: Phaser.Scene): boolean {
  let queued = false;
  for (const img of DEFERRED_ENEMY_IMAGES) {
    if (scene.textures.exists(img.key)) continue;
    scene.load.image(img.key, img.url);
    queued = true;
  }
  for (const sheet of DEFERRED_ENEMY_SHEETS) {
    if (scene.textures.exists(sheet.key)) continue;
    scene.load.spritesheet(sheet.key, sheet.url, {
      frameWidth: sheet.frameWidth,
      frameHeight: sheet.frameHeight,
    });
    queued = true;
  }
  return queued;
}

export function applyDeferredAtlasNearestFilters(scene: Phaser.Scene): void {
  for (const atlas of DEFERRED_BLACK_KNIGHT_ATLASES) {
    if (scene.textures.exists(atlas.key)) {
      scene.textures.get(atlas.key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    }
  }
}
