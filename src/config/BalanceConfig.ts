/**
 * HOLLOW WOODS — CENTRAL GAMEPLAY BALANCE CONFIG (PHASER-DEV02 M4)
 * Single source of truth for Player, Combat, Weapons, Enemies, and Survival tuning.
 * All combat damage scales cleanly against weapon power (12-25 base, 2.2x heavy, 2.8x art).
 */

export const BALANCE_CONFIG = {
  player: {
    walkSpeed: 86,
    sprintSpeed: 142,
    staminaDrainPerSec: 20,
    staminaRecoveryPerSec: 18,
    sprintRecoveryDelaySec: 0.9,
    soakedStaminaRecoveryMult: 0.75,
    uneasyStaminaRecoveryMult: 0.85,
    lanternWarmthStaminaDrainPerSec: 1.0,
    lanternTurnOffMinStamina: 5,
  },
  combat: {
    light: {
      staminaCost: 8,
      cooldownMs: 350,
      damageMultiplier: 1.0,
      poiseDamage: 15,
      reachBonus: 0,
      radiusBonus: 0,
    },
    heavy: {
      staminaCost: 20,
      cooldownMs: 1200,
      damageMultiplier: 2.2,
      poiseDamage: 50,
      reachBonus: 12,
      radiusBonus: 8,
    },
    weaponArt: {
      staminaCost: 32,
      cooldownMs: 4500,
      damageMultiplier: 2.8,
      poiseDamage: 65,
      aoeRadius: 96,
      knockback: 220,
      stunDurationSec: 2.0,
    },
    parry: {
      staminaCost: 10,
      cooldownMs: 1200,
      windowMs: 450,
      rewardStamina: 15,
      iFrameAfterSuccessMs: 350,
      counterDamage: 24,
      bossCounterDamage: 30,
      staggerDurationMs: 2000,
      radius: 95,
      horseRadius: 105,
      bossRadius: 110,
    },
    roll: {
      staminaCost: 16,
      cooldownMs: 750,
      speed: 225,
      durationMs: 380,
    },
  },
  weapons: {
    wpn_walking_staff: {
      reach: 42,
      radius: 42,
      knockback: 22,
      damage: 12,
      staggerDuration: 500,
      attackCooldown: 550,
      staminaCost: 12,
      noiseRadius: 120,
    },
    wpn_hunting_hatchet: {
      reach: 38,
      radius: 40,
      knockback: 26,
      damage: 18,
      staggerDuration: 600,
      attackCooldown: 500,
      staminaCost: 14,
      noiseRadius: 150,
    },
    wpn_iron_spear: {
      reach: 72,
      radius: 54,
      knockback: 45,
      damage: 25,
      staggerDuration: 850,
      attackCooldown: 850,
      staminaCost: 22,
      noiseRadius: 160,
    },
  },
  enemies: {
    skull_wolf: {
      maxHp: 35,
      contactHpDamage: 14,
      contactComposureDamage: 15,
    },
    shadow_crow: {
      maxHp: 12,
      contactHpDamage: 8,
      contactComposureDamage: 10,
    },
    shadow_behemoth: {
      maxHp: 160,
      contactHpDamage: 24,
      contactComposureDamage: 20,
    },
    fallen_knight: {
      maxHp: 45,
      contactHpDamage: 14,
      contactComposureDamage: 8,
    },
    dread_horseman: {
      maxHp: 75,
      contactHpDamage: 18,
      contactComposureDamage: 12,
    },
    hooded_knight: {
      maxHp: 300, // Canon BOSS-TEAM-RELEASE-01: Sir Mordric
      guardMaxHp: 100, // Canon BOSS-TEAM-RELEASE-01: Mordric's Guards
    },
    mire_warden: {
      maxHp: 500, // Canon BOSS-TEAM-RELEASE-01: Mire Warden
    },
  },
  survival: {
    lanternOilDrainPerSec: 0.7,
    lanternRadiusNormal: 125,
    lanternRadiusDim: 45,
    composureDrainDarkPerSec: 1.1,
    composureRecoveryLightPerSec: 2.2,
    campfireHpRecoveryPerSec: 4.5,
    campfireComposureBasePerSec: 4.0,
    safeZoneComposureRecoveryPerSec: 1.8,
    deepFogComposureMultiplier: 2.1,
    composureUneasyThreshold: 40,
    composureFearThreshold: 25,
    composurePanicThreshold: 10,
    composureBossCurseThreshold: 50,
    bossCurseHpDrainPerSec: 3.5 / 1.5,
    panicHpDrainPerSec: 3.5 / 1.5,
    fearHpDrainPerSec: 1.5 / 2.0,
    hypothermiaColdComposureDrainPerSec: 0.4,
  },
};
