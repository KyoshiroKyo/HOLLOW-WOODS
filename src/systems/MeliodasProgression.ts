import { PlayerState } from '../state/PlayerState';
import { EquipmentSystem } from './EquipmentSystem';

export type EnhanceCategory = 'blade' | 'armor';

export interface EnhancementRecipe {
  tier: number;
  label: string;
  materials: Array<{ itemId: string; qty: number; label: string }>;
  effectSummary: string;
}

export interface PersistedQ5Progression {
  level: number;
  exp: number;
  bladeTier: number;
  armorTier: number;
  oathRemainingMs?: number;
}

export interface ComputedMeliodasAttributes {
  level: number;
  exp: number;
  nextLevelExp: number;
  maxHp: number;
  maxStamina: number;
  attackPower: number;
  defense: number;
  poise: number;
  critChancePct: number;
  sanityResistPct: number;
  moveSpeedPct: number;
  bladeTier: number;
  armorTier: number;
  bonusSkillPointsFromLevel: number;
}

export const MAX_MELIODAS_LEVEL = 15;
export const MAX_ENHANCEMENT_TIER = 3;

export const BLADE_ENHANCEMENTS: readonly EnhancementRecipe[] = [
  {
    tier: 1,
    label: 'Tôi Kiếm +1 (Đá Lửa)',
    materials: [{ itemId: 'res_flint', qty: 2, label: 'Đá Lửa' }],
    effectSummary: '+4 Công Kích · +3 Phá Giáp (Poise)',
  },
  {
    tier: 2,
    label: 'Tôi Kiếm +2 (Nanh Sói)',
    materials: [
      { itemId: 'res_flint', qty: 2, label: 'Đá Lửa' },
      { itemId: 'mat_skull_fang', qty: 2, label: 'Nanh Sói Xương' },
    ],
    effectSummary: '+8 Công Kích · +6 Phá Giáp · +3% Chí Mạng',
  },
  {
    tier: 3,
    label: 'Tôi Kiếm +3 (Hổ Phách Cổ Thụ)',
    materials: [
      { itemId: 'relic_verdant_amber', qty: 2, label: 'Hổ Phách Cổ Thụ' },
      { itemId: 'mat_shadow_essence', qty: 1, label: 'Tinh Chất Bóng Tối' },
    ],
    effectSummary: '+13 Công Kích · +10 Phá Giáp · +6% Chí Mạng',
  },
];

export const ARMOR_ENHANCEMENTS: readonly EnhancementRecipe[] = [
  {
    tier: 1,
    label: 'Gia Cố Giáp +1 (Sợi Bền)',
    materials: [{ itemId: 'res_tough_fiber', qty: 2, label: 'Sợi Bền' }],
    effectSummary: '+10 Sinh Lực Tối Đa · +3 Phòng Thủ',
  },
  {
    tier: 2,
    label: 'Gia Cố Giáp +2 (Nhựa Cổ Thụ)',
    materials: [
      { itemId: 'res_tough_fiber', qty: 2, label: 'Sợi Bền' },
      { itemId: 'res_tree_resin', qty: 2, label: 'Nhựa Cây Dính' },
    ],
    effectSummary: '+22 Sinh Lực Tối Đa · +6 Phòng Thủ · +4% Kháng Điên',
  },
  {
    tier: 3,
    label: 'Gia Cố Giáp +3 (Hổ Phách & Bóng Tối)',
    materials: [
      { itemId: 'relic_verdant_amber', qty: 2, label: 'Hổ Phách Cổ Thụ' },
      { itemId: 'mat_shadow_essence', qty: 2, label: 'Tinh Chất Bóng Tối' },
    ],
    effectSummary: '+36 Sinh Lực Tối Đa · +10 Phòng Thủ · +8% Kháng Điên',
  },
];

/**
 * HW-DEV05-Q5 (M9–M11): Hệ thống Chỉ Số RPG, Cấp Độ / EXP & Cường Hóa Trang Bị thống nhất
 * - Lưu tương thích ngược trong Save Schema 3 (`PlayerState.legacyExtraData.q5Progression`)
 * - Một công thức tổng hợp duy nhất: không bao giờ cộng dồn sai khi trang bị / tháo trang bị / Save-Continue.
 */
export class MeliodasProgression {
  private static instance: MeliodasProgression | null = null;

  public static getInstance(): MeliodasProgression {
    if (!MeliodasProgression.instance) {
      MeliodasProgression.instance = new MeliodasProgression();
    }
    return MeliodasProgression.instance;
  }

  private get state(): PlayerState {
    return PlayerState.getInstance();
  }

  public getPersisted(): PersistedQ5Progression {
    const extra = (this.state.legacyExtraData ??= {});
    const raw = extra.q5Progression as Partial<PersistedQ5Progression> | undefined;
    if (!raw || typeof raw !== 'object') {
      const fresh: PersistedQ5Progression = { level: 1, exp: 0, bladeTier: 0, armorTier: 0, oathRemainingMs: 0 };
      extra.q5Progression = fresh;
      return fresh;
    }
    raw.level = Math.max(1, Math.min(MAX_MELIODAS_LEVEL, Math.floor(Number(raw.level) || 1)));
    raw.exp = Math.max(0, Math.floor(Number(raw.exp) || 0));
    raw.bladeTier = Math.max(0, Math.min(MAX_ENHANCEMENT_TIER, Math.floor(Number(raw.bladeTier) || 0)));
    raw.armorTier = Math.max(0, Math.min(MAX_ENHANCEMENT_TIER, Math.floor(Number(raw.armorTier) || 0)));
    raw.oathRemainingMs = Math.max(0, Math.floor(Number(raw.oathRemainingMs) || 0));
    return raw as PersistedQ5Progression;
  }

  public expForNextLevel(level: number): number {
    if (level >= MAX_MELIODAS_LEVEL) return 0;
    return Math.round(90 * Math.pow(level, 1.38));
  }

  /**
   * Thêm EXP và tự động nâng cấp (trả về số cấp vừa tăng để UI hiện thông báo).
   */
  public awardExp(amount: number): { leveledUp: boolean; newLevel: number; levelsGained: number } {
    const prog = this.getPersisted();
    const gain = Math.max(0, Math.round(amount));
    if (gain <= 0 || prog.level >= MAX_MELIODAS_LEVEL) {
      return { leveledUp: false, newLevel: prog.level, levelsGained: 0 };
    }
    prog.exp += gain;
    let levelsGained = 0;
    while (prog.level < MAX_MELIODAS_LEVEL) {
      const req = this.expForNextLevel(prog.level);
      if (req <= 0 || prog.exp < req) break;
      prog.exp -= req;
      prog.level += 1;
      levelsGained += 1;
    }
    if (prog.level >= MAX_MELIODAS_LEVEL) prog.exp = 0;

    this.syncMaxStatsToPlayerState(levelsGained > 0);
    return { leveledUp: levelsGained > 0, newLevel: prog.level, levelsGained };
  }

  public getBonusSkillPointsFromLevel(): number {
    const level = this.getPersisted().level;
    return Math.floor(level / 2); // +1 SP at Lv 2, 4, 6, 8, 10, 12, 14
  }

  public setOathRemainingMs(ms: number): void {
    this.getPersisted().oathRemainingMs = Math.max(0, Math.round(ms));
  }

  public getOathRemainingMs(): number {
    return this.getPersisted().oathRemainingMs ?? 0;
  }

  /**
   * Công thức chỉ số RPG tổng hợp duy nhất (Base + Level + Skill Tree Passives + Equipment + Enhancement)
   */
  public getComputedAttributes(): ComputedMeliodasAttributes {
    const prog = this.getPersisted();
    const lv = prog.level;
    const lvDelta = lv - 1;
    const flags = this.state.flags;
    const eqpSys = EquipmentSystem.getInstance();
    const equipped = eqpSys.getAllEquipped();

    // Base stats (matching PlayerState initial 100 HP / 100 Stamina)
    let maxHp = 100 + lvDelta * 5;
    let maxStamina = 100 + lvDelta * 3;
    let attackPower = 20 + lvDelta * 2;
    let defense = 4 + lvDelta * 1;
    let poise = 14 + lvDelta * 2;
    let critChancePct = 5 + Math.floor(lvDelta / 3);
    let sanityResistPct = lvDelta * 1;
    let moveSpeedPct = 100;

    // Blade & Armor Blacksmith Enhancement bonuses
    if (prog.bladeTier === 1) { attackPower += 4; poise += 3; }
    else if (prog.bladeTier === 2) { attackPower += 8; poise += 6; critChancePct += 3; }
    else if (prog.bladeTier >= 3) { attackPower += 13; poise += 10; critChancePct += 6; }

    if (prog.armorTier === 1) { maxHp += 10; defense += 3; }
    else if (prog.armorTier === 2) { maxHp += 22; defense += 6; sanityResistPct += 4; }
    else if (prog.armorTier >= 3) { maxHp += 36; defense += 10; sanityResistPct += 8; }

    // Skill Tree passive bonuses (single-check flags — never double-counted)
    if (flags.has('skill_node_fang_swift')) { moveSpeedPct += 4; maxStamina += 6; }
    if (flags.has('skill_node_fang_rend')) { attackPower += 4; poise += 5; }
    if (flags.has('skill_node_crescent_arc')) { critChancePct += 4; }
    if (flags.has('skill_node_crescent_flow')) { attackPower += 3; maxStamina += 8; }
    if (flags.has('skill_node_oath_resolve')) { maxHp += 15; defense += 3; }
    if (flags.has('skill_node_oath_vigil')) { sanityResistPct += 10; poise += 6; }
    if (flags.has('skill_node_sword_mastery_1')) { attackPower += 5; critChancePct += 4; }
    if (flags.has('skill_node_will_fortitude_1')) { maxHp += 20; defense += 5; sanityResistPct += 8; }

    // Equipment modifiers (deterministic summation across 4 slots)
    for (const slot of ['body', 'feet', 'back', 'charm'] as const) {
      const id = equipped[slot];
      if (!id) continue;
      const def = eqpSys.getEquipmentDef(id);
      if (!def) continue;
      if (def.maxHpBonus) maxHp += def.maxHpBonus;
      if (def.maxStaminaBonus) maxStamina += def.maxStaminaBonus;
      if (def.attackBonus) attackPower += def.attackBonus;
      if (def.defenseBonus) defense += def.defenseBonus;
      if (def.poiseBonus) poise += def.poiseBonus;
      if (def.critBonus) critChancePct += def.critBonus;
      if (def.composureDrainMod && def.composureDrainMod < 1) {
        sanityResistPct += Math.round((1 - def.composureDrainMod) * 100);
      }
      if (def.sprintSpeedMod && def.sprintSpeedMod !== 1) {
        moveSpeedPct += Math.round((def.sprintSpeedMod - 1) * 100);
      }
    }

    return {
      level: lv,
      exp: prog.exp,
      nextLevelExp: this.expForNextLevel(lv),
      maxHp,
      maxStamina,
      attackPower,
      defense,
      poise,
      critChancePct: Math.min(45, critChancePct),
      sanityResistPct: Math.min(60, sanityResistPct),
      moveSpeedPct: Math.max(85, Math.min(125, moveSpeedPct)),
      bladeTier: prog.bladeTier,
      armorTier: prog.armorTier,
      bonusSkillPointsFromLevel: this.getBonusSkillPointsFromLevel(),
    };
  }

  /**
   * Đồng bộ Max HP & Max Stamina vào PlayerState mà không bao giờ làm giảm HP/Stamina hiện tại bất thường.
   */
  public syncMaxStatsToPlayerState(healOnLevelUp = false): ComputedMeliodasAttributes {
    const attrs = this.getComputedAttributes();
    const stats = this.state.stats;
    const prevMaxHp = stats.maxHealth;
    const prevMaxSt = stats.maxStamina;
    stats.maxHealth = attrs.maxHp;
    stats.maxStamina = attrs.maxStamina;
    if (healOnLevelUp) {
      stats.health = Math.min(stats.maxHealth, stats.health + Math.max(15, attrs.maxHp - prevMaxHp));
      stats.stamina = stats.maxStamina;
    } else {
      if (attrs.maxHp > prevMaxHp) {
        stats.health = Math.min(stats.maxHealth, stats.health + (attrs.maxHp - prevMaxHp));
      } else {
        stats.health = Math.min(stats.maxHealth, stats.health);
      }
      if (attrs.maxStamina > prevMaxSt) {
        stats.stamina = Math.min(stats.maxStamina, stats.stamina + (attrs.maxStamina - prevMaxSt));
      } else {
        stats.stamina = Math.min(stats.maxStamina, stats.stamina);
      }
    }
    this.state.emit('stats_changed', stats);
    return attrs;
  }

  /**
   * Hệ số sát thương tấn công (từ Attack Power chuẩn hóa quanh base 20) + chí mạng
   */
  public computeAttackMultiplier(): { mult: number; isCrit: boolean; poiseBonus: number } {
    const attrs = this.getComputedAttributes();
    const baseMult = attrs.attackPower / 20;
    const isCrit = Math.random() * 100 < attrs.critChancePct;
    return {
      mult: +(baseMult * (isCrit ? 1.35 : 1.0)).toFixed(3),
      isCrit,
      poiseBonus: Math.max(0, attrs.poise - 14),
    };
  }

  /**
   * Giảm sát thương nhận vào theo Defense (mềm, có trần 42% để boss vẫn nguy hiểm)
   */
  public mitigateIncomingDamage(rawDamage: number): number {
    if (rawDamage <= 0) return 0;
    const def = this.getComputedAttributes().defense;
    const reduction = Math.min(0.42, def / (def + 48));
    return Math.max(1, Math.round(rawDamage * (1 - reduction)));
  }

  public getNextEnhancementRecipe(category: EnhanceCategory): EnhancementRecipe | null {
    const prog = this.getPersisted();
    const curTier = category === 'blade' ? prog.bladeTier : prog.armorTier;
    if (curTier >= MAX_ENHANCEMENT_TIER) return null;
    const list = category === 'blade' ? BLADE_ENHANCEMENTS : ARMOR_ENHANCEMENTS;
    return list[curTier] ?? null;
  }

  public canEnhance(category: EnhanceCategory): boolean {
    const recipe = this.getNextEnhancementRecipe(category);
    if (!recipe) return false;
    return recipe.materials.every(m => this.state.getItemCount(m.itemId) >= m.qty);
  }

  public performEnhance(category: EnhanceCategory): { ok: boolean; msg: string; newTier: number } {
    const prog = this.getPersisted();
    const recipe = this.getNextEnhancementRecipe(category);
    if (!recipe) {
      return { ok: false, msg: 'Đã đạt cấp cường hóa tối đa (+3)!', newTier: MAX_ENHANCEMENT_TIER };
    }
    if (!this.canEnhance(category)) {
      const missing = recipe.materials
        .filter(m => this.state.getItemCount(m.itemId) < m.qty)
        .map(m => `${m.label} (${this.state.getItemCount(m.itemId)}/${m.qty})`)
        .join(', ');
      return { ok: false, msg: `Thiếu nguyên liệu rèn: ${missing}`, newTier: category === 'blade' ? prog.bladeTier : prog.armorTier };
    }
    for (const m of recipe.materials) {
      this.state.removeItem(m.itemId, m.qty);
    }
    if (category === 'blade') prog.bladeTier += 1;
    else prog.armorTier += 1;
    this.syncMaxStatsToPlayerState(false);
    const newTier = category === 'blade' ? prog.bladeTier : prog.armorTier;
    return { ok: true, msg: `🔨 ${recipe.label} thành công! (${recipe.effectSummary})`, newTier };
  }
}
