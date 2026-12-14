import type { Point } from './WardenData';
import { ArenaNavigation, distance } from './WardenArenaNavigation';

export type AttackKind = 'melee' | 'ranged' | 'aoe' | 'hazard';

export interface AttackClassification {
  kind: AttackKind;
  parryable: boolean;
}

export interface ThreatVolume {
  center: Point;
  radius: number;
}

export const POST_STAGGER_RESILIENCE_MS = 2600;
export const OVERLAP_DEFER_MS = 650;
export const ESCAPE_CORRIDOR_DISTANCE = 56;
export const RANGED_PARRY_DAMAGE_FACTOR = 0.55;
export const RANGED_PARRY_SANITY_FACTOR = 0.6;
export const RANGED_PARRY_STAMINA_COST = 10;

const WARDEN_MELEE_MOVES = new Set([
  'spearI',
  'spearII',
  'swordI',
  'swordII',
  'swordIII',
  'counter',
  'charge',
  'hoof',
]);

const WARDEN_AOE_MOVES = new Set([
  'veil',
  'prison',
  'resonance',
  'cross',
]);

const HORSE_MELEE_MOVES = new Set(['ram']);
const HORSE_AOE_MOVES = new Set(['breath', 'stomp']);

export function classifyWardenMove(move: string, guardBreak = false): AttackClassification {
  if (WARDEN_MELEE_MOVES.has(move)) {
    return { kind: 'melee', parryable: !guardBreak };
  }
  if (WARDEN_AOE_MOVES.has(move)) {
    return { kind: 'aoe', parryable: false };
  }
  return { kind: 'ranged', parryable: false };
}

export function classifyHorseMove(move: string): AttackClassification {
  if (HORSE_MELEE_MOVES.has(move)) {
    return { kind: 'melee', parryable: true };
  }
  if (HORSE_AOE_MOVES.has(move)) {
    return { kind: 'aoe', parryable: false };
  }
  return { kind: 'ranged', parryable: false };
}

export function isWardenMoveParryable(move?: string, guardBreak = false): boolean {
  if (!move) return false;
  return classifyWardenMove(move, guardBreak).parryable;
}

export function isHorseMoveParryable(move?: string): boolean {
  if (!move) return false;
  return classifyHorseMove(move).parryable;
}

const ESCAPE_DIRECTIONS: readonly Point[] = [
  [1, 0],
  [Math.SQRT1_2, Math.SQRT1_2],
  [0, 1],
  [-Math.SQRT1_2, Math.SQRT1_2],
  [-1, 0],
  [-Math.SQRT1_2, -Math.SQRT1_2],
  [0, -1],
  [Math.SQRT1_2, -Math.SQRT1_2],
];

/**
 * Counts how many 8-way dodge corridors of `probeDist` px around the player
 * remain unobstructed by arena obstacles AND outside all active threat volumes.
 */
export function countOpenEscapeCorridors(
  nav: ArenaNavigation,
  player: Point,
  threats: readonly ThreatVolume[],
  probeDist = ESCAPE_CORRIDOR_DISTANCE
): number {
  let open = 0;
  const minStep = probeDist * 0.78;
  for (const dir of ESCAPE_DIRECTIONS) {
    const end = nav.move(player, dir, probeDist, 'dismounted');
    if (distance(player, end) < minStep) continue;
    const mid: Point = [(player[0] + end[0]) * 0.5, (player[1] + end[1]) * 0.5];
    let blocked = false;
    for (const threat of threats) {
      if (distance(end, threat.center) <= threat.radius || distance(mid, threat.center) <= threat.radius * 0.85) {
        blocked = true;
        break;
      }
    }
    if (!blocked) open++;
  }
  return open;
}

export function hasSafeEscapeLane(
  nav: ArenaNavigation,
  player: Point,
  threats: readonly ThreatVolume[],
  minCorridors = 1
): boolean {
  return countOpenEscapeCorridors(nav, player, threats) >= minCorridors;
}

/**
 * Ensures the Warden's cooperative intercept during a Warhorse attack does not
 * seal off the player's last unobstructed escape corridor.
 */
export function pickSafeIntercept(
  nav: ArenaNavigation,
  candidate: Point,
  player: Point,
  rider: Point,
  activeThreats: readonly ThreatVolume[]
): Point {
  const riderThreat: ThreatVolume = { center: candidate, radius: 36 };
  if (hasSafeEscapeLane(nav, player, [...activeThreats, riderThreat], 1)) {
    return candidate;
  }
  // Keep a wider lateral berth so the player always has at least one clean dodge vector.
  const dx = candidate[0] - player[0];
  const dy = candidate[1] - player[1];
  const len = Math.hypot(dx, dy) || 1;
  const widened: Point = [player[0] + (dx / len) * 78, player[1] + (dy / len) * 78];
  const safe = nav.nearest(widened, 'dismounted');
  if (safe && hasSafeEscapeLane(nav, player, [...activeThreats, { center: safe, radius: 34 }], 1)) {
    return safe;
  }
  return rider;
}

export interface PoiseResolutionInput {
  meter: number;
  resilientUntil: number;
  distractUntil: number;
  inAwakening: boolean;
  inActiveAttack: boolean;
  hasSuperArmor: boolean;
  isHeavyOrArt: boolean;
  isSkill: boolean;
  poiseForce: number;
  armorCracked: boolean;
  currentPoise: number;
  poiseThreshold: number;
}

export type PoiseOutcome =
  | { kind: 'armor_broken' }
  | { kind: 'armor_held' }
  | { kind: 'resilient' }
  | { kind: 'stagger' }
  | { kind: 'accumulate'; nextPoise: number; allowFlinch: boolean };

/**
 * Resolves Super Armor, poise accumulation, and anti-interrupt rules cleanly.
 * Health damage is always applied separately by the encounter; this governs
 * only interruption, armor breaking, and stagger prevention.
 */
export function resolveWardenPoise(input: PoiseResolutionInput): PoiseOutcome {
  if (input.hasSuperArmor && input.inActiveAttack) {
    return input.armorCracked ? { kind: 'armor_broken' } : { kind: 'armor_held' };
  }
  if (input.meter < input.resilientUntil || input.distractUntil > input.meter || input.inAwakening) {
    return { kind: 'resilient' };
  }
  // Light attacks mid-swing deal scaled poise so rapid spam cannot interrupt every cast.
  const effectiveForce =
    !input.isHeavyOrArt && !input.isSkill && input.inActiveAttack
      ? Math.max(6, Math.round(input.poiseForce * 0.6))
      : input.poiseForce;
  const nextPoise = input.currentPoise + effectiveForce;
  if (nextPoise >= input.poiseThreshold) {
    // Only committed hits or full threshold break can interrupt an active swing.
    if (input.inActiveAttack && !input.isHeavyOrArt && !input.isSkill && nextPoise < input.poiseThreshold + 18) {
      return { kind: 'accumulate', nextPoise: input.poiseThreshold - 6, allowFlinch: false };
    }
    return { kind: 'stagger' };
  }
  return {
    kind: 'accumulate',
    nextPoise,
    allowFlinch: !input.inActiveAttack,
  };
}
