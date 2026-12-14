// Run from repo root: node scripts/warden/verify-combat-resolver.mjs
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const bundle = await build({
  stdin: {
    contents: `
      export * from './src/entities/warden/WardenCombatResolver';
      export * from './src/entities/warden/WardenArenaNavigation';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
});

const {
  classifyWardenMove,
  classifyHorseMove,
  isWardenMoveParryable,
  isHorseMoveParryable,
  countOpenEscapeCorridors,
  hasSafeEscapeLane,
  pickSafeIntercept,
  resolveWardenPoise,
  POST_STAGGER_RESILIENCE_MS,
} = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));

// 1. P1-01: Only melee non-guard-break strikes are parryable.
for (const melee of ['spearI', 'spearII', 'swordI', 'swordII', 'swordIII', 'counter', 'charge', 'hoof']) {
  assert.deepEqual(classifyWardenMove(melee, false), { kind: 'melee', parryable: true }, melee);
  assert.equal(isWardenMoveParryable(melee, false), true, melee);
  assert.equal(isWardenMoveParryable(melee, true), false, melee + ' guard break');
}
for (const spell of ['veil', 'march', 'prison', 'trident', 'resonance', 'wisp', 'rift', 'cross']) {
  const c = classifyWardenMove(spell, false);
  assert.equal(c.parryable, false, spell + ' must not be parryable');
  assert.ok(c.kind === 'ranged' || c.kind === 'aoe', spell + ' kind');
  assert.equal(isWardenMoveParryable(spell, false), false);
}
assert.deepEqual(classifyHorseMove('ram'), { kind: 'melee', parryable: true });
assert.equal(isHorseMoveParryable('ram'), true);
for (const move of ['bolt', 'breath', 'shades', 'stomp']) {
  assert.equal(isHorseMoveParryable(move), false, 'horse ' + move + ' must not be parryable');
}

// 2. P1-02: Super Armor, light-attack anti-interrupt, and post-stagger hyper-resilience.
assert.equal(POST_STAGGER_RESILIENCE_MS >= 2400, true);
assert.equal(
  resolveWardenPoise({
    meter: 5000, resilientUntil: 0, distractUntil: 0, inAwakening: false,
    inActiveAttack: true, hasSuperArmor: true, isHeavyOrArt: false, isSkill: false,
    poiseForce: 15, armorCracked: false, currentPoise: 85, poiseThreshold: 96,
  }).kind,
  'armor_held'
);
assert.equal(
  resolveWardenPoise({
    meter: 5000, resilientUntil: 0, distractUntil: 0, inAwakening: false,
    inActiveAttack: true, hasSuperArmor: true, isHeavyOrArt: true, isSkill: false,
    poiseForce: 50, armorCracked: true, currentPoise: 0, poiseThreshold: 96,
  }).kind,
  'armor_broken'
);
assert.equal(
  resolveWardenPoise({
    meter: 5000, resilientUntil: 7200, distractUntil: 0, inAwakening: false,
    inActiveAttack: false, hasSuperArmor: false, isHeavyOrArt: true, isSkill: false,
    poiseForce: 60, armorCracked: false, currentPoise: 80, poiseThreshold: 96,
  }).kind,
  'resilient'
);
const lightSwingHit = resolveWardenPoise({
  meter: 8000, resilientUntil: 0, distractUntil: 0, inAwakening: false,
  inActiveAttack: true, hasSuperArmor: false, isHeavyOrArt: false, isSkill: false,
  poiseForce: 15, armorCracked: false, currentPoise: 88, poiseThreshold: 96,
});
assert.equal(lightSwingHit.kind, 'accumulate');
assert.equal(lightSwingHit.allowFlinch, false, 'light hit must not flinch-cancel active swing');

// 3. P1-04: Escape-corridor guarantee in cornered arena geometry.
const nav = new (await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'))).ArenaNavigation(
  { x: 0, y: 0, width: 320, height: 240 },
  []
);
const cornerPlayer = [24, 24];
// Player in top-left corner has East/SE/South corridors open.
const openBefore = countOpenEscapeCorridors(nav, cornerPlayer, []);
assert.ok(openBefore >= 3, 'corner should have at least 3 open corridors');
// If threats cover East, SE, and South, 0 escape corridors remain!
const smotherThreats = [
  { center: [76, 24], radius: 44 },
  { center: [60, 60], radius: 44 },
  { center: [24, 76], radius: 44 },
];
assert.equal(hasSafeEscapeLane(nav, cornerPlayer, smotherThreats, 1), false);
// pickSafeIntercept must avoid sealing the last lane when horse covers East+SE.
const horseThreats = [
  { center: [76, 24], radius: 42 },
  { center: [60, 60], radius: 42 },
];
const safeExit = pickSafeIntercept(nav, [24, 68], cornerPlayer, [180, 120], horseThreats);
assert.notDeepEqual(safeExit, [24, 68], 'intercept must yield when it would seal the last exit');

console.log('WardenCombatResolver OK. P1-01 melee/ranged parry, P1-02 Super Armor/resilience, P1-04 escape-corridor director.');
