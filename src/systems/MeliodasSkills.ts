import * as Phaser from 'phaser';
import { PlayerState } from '../state/PlayerState';
import { EXTENDED_SKILL_CLIPS, CORE_COMBAT_CLIPS } from '../animation/BlackKnightAnimations';
import { MeliodasProgression } from './MeliodasProgression';
import {
  SKILL_ICON_ROOT_OATH,
  SKILL_ICON_FANG,
  SKILL_ICON_FANG_SWIFT,
  SKILL_ICON_FANG_REND,
  SKILL_ICON_CRESCENT,
  SKILL_ICON_CRESCENT_ARC,
  SKILL_ICON_CRESCENT_FLOW,
  SKILL_ICON_OATH,
  SKILL_ICON_OATH_RESOLVE,
  SKILL_ICON_OATH_VIGIL,
  SKILL_ICON_SHADOW_STEP,
  SKILL_ICON_FLURRY,
  SKILL_ICON_ARMOR_PIERCE,
  SKILL_ICON_CANON_SEAL,
} from '../utils/HUDIconGenerator';

// Shared runtime & HUD definitions. Marker indices are zero based in the six-frame strips.
export const arts = [
  {
    id: 'fang', name: 'Lang Nha', branch: 'Bản năng', hint: 'Lao tới và đâm nhanh', requires: 'Gặp Neris',
    flag: 'talked_to_neris', iconKey: SKILL_ICON_FANG,
    action: 'thrust', cost: 17, cooldown: 3600, frameMs: EXTENDED_SKILL_CLIPS.thrust.frameMs, impactFrame: 2,
    reach: 36, radius: 28, damage: 1.45, poise: 12, color: 0xf5b75c
  },
  {
    id: 'crescent', name: 'Nguyệt Trảm', branch: 'Kiếm thuật', hint: 'Chém rộng phía trước', requires: 'Mở cổng Đông',
    flag: 'east_gate_unlocked', iconKey: SKILL_ICON_CRESCENT,
    action: 'attack_combo', cost: 22, cooldown: 5100, frameMs: CORE_COMBAT_CLIPS.attack_combo.frameMs, impactFrame: 2,
    reach: 43, radius: 54, damage: 1.65, poise: 16, color: 0x8ddedb
  },
  {
    id: 'oath', name: 'Lời Thề Bất Diệt', branch: 'Ý chí', hint: 'Đòn thường & trọng kích +15% trong 8 giây', requires: 'Vượt qua Mordric',
    flag: 'boss_hooded_knight_defeated', iconKey: SKILL_ICON_OATH,
    action: 'armed_buff', cost: 24, cooldown: 24000, frameMs: EXTENDED_SKILL_CLIPS.armed_buff.frameMs, impactFrame: 3,
    reach: 0, radius: 0, damage: 0, poise: 0, color: 0xd7b3fa
  },
  // HW-DEV05-Q5 (M7): 3 kỹ năng chủ động mới với vai trò chiến thuật tách biệt, dùng clip 6-frame thật
  {
    id: 'shadow_step', name: 'Ảnh Bộ', branch: 'Bản năng', hint: 'Lướt ảnh bất tử ngắn rồi chém xuyên', requires: 'Mở trên Cây Kỹ Năng (1 ĐKN)',
    flag: 'skill_node_art_shadow_step', iconKey: SKILL_ICON_SHADOW_STEP,
    action: 'aerial_somersault', cost: 20, cooldown: 5800, frameMs: EXTENDED_SKILL_CLIPS.aerial_somersault.frameMs, impactFrame: 2,
    reach: 46, radius: 34, damage: 1.35, poise: 10, color: 0xffc86b
  },
  {
    id: 'flurry', name: 'Liên Hoàn Trảm', branch: 'Kiếm thuật', hint: 'Tung hai nhịp sóng kiếm quét liên hoàn', requires: 'Mở trên Cây Kỹ Năng (1 ĐKN)',
    flag: 'skill_node_art_flurry', iconKey: SKILL_ICON_FLURRY,
    action: 'fire_wave', cost: 26, cooldown: 6800, frameMs: EXTENDED_SKILL_CLIPS.fire_wave.frameMs, impactFrame: 2,
    reach: 48, radius: 52, damage: 1.15, poise: 11, color: 0x66e8f2
  },
  {
    id: 'armor_pierce', name: 'Xuyên Phá', branch: 'Ý chí', hint: 'Nện kiếm phá thủ cực mạnh (Poise cực đại)', requires: 'Mở trên Cây Kỹ Năng (1 ĐKN)',
    flag: 'skill_node_art_armor_pierce', iconKey: SKILL_ICON_ARMOR_PIERCE,
    action: 'ground_slam', cost: 28, cooldown: 7600, frameMs: EXTENDED_SKILL_CLIPS.ground_slam.frameMs, impactFrame: 3,
    reach: 38, radius: 48, damage: 1.80, poise: 30, color: 0xc996ff
  },
] as const;

export type Art = typeof arts[number];
export type SkillBranchId = 'root' | 'instinct' | 'sword' | 'oath' | 'canon';

export interface SkillTreeNodeDef {
  id: string;
  name: string;
  branchId: SkillBranchId;
  branchLabel: string;
  color: number;
  colorHex: string;
  tier: 0 | 1 | 2 | 3 | 4;
  col: number; // -1 left, 0 center, 1 right
  parentId: string | null;
  kind: 'root' | 'active' | 'passive' | 'canon_locked';
  artIndex?: 0 | 1 | 2 | 3 | 4 | 5;
  iconKey: string;
  summary: string;
  effectText: string;
  beforeAfterText?: string;
  unlockHint: string;
  costPoints: number;
}

export const SKILL_TREE_NODES: readonly SkillTreeNodeDef[] = [
  {
    id: 'root_oath',
    name: 'Huyết Thệ Lữ Khách',
    branchId: 'root',
    branchLabel: 'Cội Nguồn',
    color: 0xe5b85c,
    colorHex: '#f5d287',
    tier: 0,
    col: 0,
    parentId: null,
    kind: 'root',
    iconKey: SKILL_ICON_ROOT_OATH,
    summary: 'Cội nguồn kiếm đạo của Kỵ Sĩ Lữ Hành — mở ra ba nhánh Bản Năng, Kiếm Thuật và Ý Chí.',
    effectText: 'Mở khóa Cây Kỹ Năng · Tích Điểm Kỹ Năng qua Cấp Độ & Cột Mốc.',
    unlockHint: 'Đã thức tỉnh từ khởi đầu',
    costPoints: 0
  },
  // === BRANCH 1: BẢN NĂNG (WOLF INSTINCT) ===
  {
    id: 'art_fang',
    name: 'Lang Nha',
    branchId: 'instinct',
    branchLabel: 'Bản Năng',
    color: 0xf5b75c,
    colorHex: '#f5b75c',
    tier: 1,
    col: -1,
    parentId: 'root_oath',
    kind: 'active',
    artIndex: 0,
    iconKey: SKILL_ICON_FANG,
    summary: 'Kỹ năng chủ động · Lao tới và đâm xuyên mục tiêu phía trước.',
    effectText: '1.45× sát thương · 12 phá giáp · 17 TL · Hồi 3.6s',
    unlockHint: 'Gặp gỡ Neris tại Bellhollow',
    costPoints: 0
  },
  {
    id: 'fang_swift',
    name: 'Bộ Pháp Sói Rừng',
    branchId: 'instinct',
    branchLabel: 'Bản Năng',
    color: 0xf5b75c,
    colorHex: '#f5b75c',
    tier: 2,
    col: -1,
    parentId: 'art_fang',
    kind: 'passive',
    iconKey: SKILL_ICON_FANG_SWIFT,
    summary: 'Tinh giản bước phóng của Lang Nha & tăng độ linh hoạt cơ thể.',
    effectText: 'Lang Nha tốn ít TL hơn (-20%) · +6 Thể Lực Tối Đa · +4% Tốc Độ.',
    beforeAfterText: 'Trước: 17 TL, +0 TL tối đa → Sau: 14 TL, +6 TL tối đa, +4% Tốc độ',
    unlockHint: 'Cần mở khóa Lang Nha & 1 Điểm Kỹ Năng',
    costPoints: 1
  },
  {
    id: 'fang_rend',
    name: 'Nanh Xé Sương',
    branchId: 'instinct',
    branchLabel: 'Bản Năng',
    color: 0xf5b75c,
    colorHex: '#f5b75c',
    tier: 3,
    col: -1,
    parentId: 'fang_swift',
    kind: 'passive',
    iconKey: SKILL_ICON_FANG_REND,
    summary: 'Dồn trọng lực vào mũi kiếm, tăng sức công kích và phá thế thủ.',
    effectText: 'Lang Nha +15% ST & +25% Poise · Vĩnh viễn +4 Công Kích & +5 Phá Giáp.',
    beforeAfterText: 'Trước: 1.45× ST, 12 Poise → Sau: 1.67× ST, 15 Poise (+4 ATK)',
    unlockHint: 'Cần Bộ Pháp Sói Rừng & 1 Điểm Kỹ Năng',
    costPoints: 1
  },
  {
    id: 'art_shadow_step',
    name: 'Ảnh Bộ',
    branchId: 'instinct',
    branchLabel: 'Bản Năng',
    color: 0xffc86b,
    colorHex: '#ffc86b',
    tier: 4,
    col: -1,
    parentId: 'fang_rend',
    kind: 'active',
    artIndex: 3,
    iconKey: SKILL_ICON_SHADOW_STEP,
    summary: 'Kỹ năng chủ động · Lướt ảnh có khung bất tử ngắn để né đòn và chém phản kích.',
    effectText: '1.35× sát thương · Lướt xuyên kèm ảnh tàn dư · 20 TL · Hồi 5.8s',
    beforeAfterText: 'Mở khóa kỹ năng chủ động Ảnh Bộ (gắn vào ô [T] hoặc [G])',
    unlockHint: 'Cần Nanh Xé Sương & 1 Điểm Kỹ Năng',
    costPoints: 1
  },
  // === BRANCH 2: KIẾM THUẬT (SWORD MASTERY) ===
  {
    id: 'art_crescent',
    name: 'Nguyệt Trảm',
    branchId: 'sword',
    branchLabel: 'Kiếm Thuật',
    color: 0x8ddedb,
    colorHex: '#8ddedb',
    tier: 1,
    col: 0,
    parentId: 'root_oath',
    kind: 'active',
    artIndex: 1,
    iconKey: SKILL_ICON_CRESCENT,
    summary: 'Kỹ năng chủ động · Vung đường kiếm lưỡi liềm quét rộng phía trước.',
    effectText: '1.65× sát thương · 16 phá giáp · 22 TL · Hồi 5.1s',
    unlockHint: 'Mở khóa Cổng Đông Bellhollow',
    costPoints: 0
  },
  {
    id: 'crescent_arc',
    name: 'Trăng Khuyết Rộng Mở',
    branchId: 'sword',
    branchLabel: 'Kiếm Thuật',
    color: 0x8ddedb,
    colorHex: '#8ddedb',
    tier: 2,
    col: 0,
    parentId: 'art_crescent',
    kind: 'passive',
    iconKey: SKILL_ICON_CRESCENT_ARC,
    summary: 'Mở rộng vòng cung kiếm khí và tăng độ sắc bén của từng đường chém.',
    effectText: 'Nguyệt Trảm +14 px bán kính quét · Vĩnh viễn +4% Chí Mạng.',
    beforeAfterText: 'Trước: Bán kính 54px, +0% Crit → Sau: 68px, +4% Crit',
    unlockHint: 'Cần mở khóa Nguyệt Trảm & 1 Điểm Kỹ Năng',
    costPoints: 1
  },
  {
    id: 'crescent_flow',
    name: 'Kiếm Thuật Tinh Thông',
    branchId: 'sword',
    branchLabel: 'Kiếm Thuật',
    color: 0x8ddedb,
    colorHex: '#8ddedb',
    tier: 3,
    col: 0,
    parentId: 'crescent_arc',
    kind: 'passive',
    iconKey: SKILL_ICON_CRESCENT_FLOW,
    summary: 'Rút gọn nhịp thu kiếm và tối ưu sức đánh cho toàn bộ chuỗi kiếm thuật.',
    effectText: 'Nguyệt Trảm -15% hồi chiêu · Vĩnh viễn +3 Công Kích & +8 Thể Lực Tối Đa.',
    beforeAfterText: 'Trước: Hồi 5.1s → Sau: Hồi 4.3s (+3 ATK, +8 Max TL)',
    unlockHint: 'Cần Trăng Khuyết Rộng Mở & 1 Điểm Kỹ Năng',
    costPoints: 1
  },
  {
    id: 'art_flurry',
    name: 'Liên Hoàn Trảm',
    branchId: 'sword',
    branchLabel: 'Kiếm Thuật',
    color: 0x66e8f2,
    colorHex: '#66e8f2',
    tier: 4,
    col: 0,
    parentId: 'crescent_flow',
    kind: 'active',
    artIndex: 4,
    iconKey: SKILL_ICON_FLURRY,
    summary: 'Kỹ năng chủ động · Tung 2 nhịp sóng kiếm liên hoàn tạo áp lực phá giáp liên tục.',
    effectText: '2× (1.15× sát thương · 11 Poise) · 26 TL · Hồi 6.8s',
    beforeAfterText: 'Mở khóa kỹ năng chủ động Liên Hoàn Trảm (gắn vào ô [T] hoặc [G])',
    unlockHint: 'Cần Kiếm Thuật Tinh Thông & 1 Điểm Kỹ Năng',
    costPoints: 1
  },
  // === BRANCH 3: Ý CHÍ (UNBROKEN WILL) ===
  {
    id: 'art_oath',
    name: 'Lời Thề Bất Diệt',
    branchId: 'oath',
    branchLabel: 'Ý Chí',
    color: 0xd7b3fa,
    colorHex: '#d7b3fa',
    tier: 1,
    col: 1,
    parentId: 'root_oath',
    kind: 'active',
    artIndex: 2,
    iconKey: SKILL_ICON_OATH,
    summary: 'Kỹ năng chủ động · Khơi dậy lời thề cũ, cường hóa mọi đòn đánh.',
    effectText: '+15% sát thương đòn thường & trọng kích trong 8s · Hồi 24s',
    unlockHint: 'Đánh bại Sir Mordric',
    costPoints: 0
  },
  {
    id: 'oath_resolve',
    name: 'Ý Chí Kiên Định',
    branchId: 'oath',
    branchLabel: 'Ý Chí',
    color: 0xd7b3fa,
    colorHex: '#d7b3fa',
    tier: 2,
    col: 1,
    parentId: 'art_oath',
    kind: 'passive',
    iconKey: SKILL_ICON_OATH_RESOLVE,
    summary: 'Giữ vững ngọn lửa lời thề lâu hơn và gia cố thể chất trước đòn hiểm.',
    effectText: 'Lời Thề Bất Diệt +3s (8s → 11s) · Vĩnh viễn +15 Sinh Lực & +3 Phòng Thủ.',
    beforeAfterText: 'Trước: 8s buff → Sau: 11s buff (+15 Max HP, +3 DEF)',
    unlockHint: 'Cần mở khóa Lời Thề Bất Diệt & 1 Điểm Kỹ Năng',
    costPoints: 1
  },
  {
    id: 'oath_vigil',
    name: 'Ngọn Lửa Hộ Thân',
    branchId: 'oath',
    branchLabel: 'Ý Chí',
    color: 0xd7b3fa,
    colorHex: '#d7b3fa',
    tier: 3,
    col: 1,
    parentId: 'oath_resolve',
    kind: 'passive',
    iconKey: SKILL_ICON_OATH_VIGIL,
    summary: 'Hào quang lời thề xua tan nỗi kinh hoàng mỗi khi được triệu hồi.',
    effectText: 'Hồi +12 Tinh Thần khi dùng Lời Thề · Vĩnh viễn +10% Kháng Điên & +6 Poise.',
    beforeAfterText: 'Trước: +0 Tinh Thần → Sau: +12 Tinh Thần (+10% Kháng Điên)',
    unlockHint: 'Cần Ý Chí Kiên Định & 1 Điểm Kỹ Năng',
    costPoints: 1
  },
  {
    id: 'art_armor_pierce',
    name: 'Xuyên Phá',
    branchId: 'oath',
    branchLabel: 'Ý Chí',
    color: 0xc996ff,
    colorHex: '#c996ff',
    tier: 4,
    col: 1,
    parentId: 'oath_vigil',
    kind: 'active',
    artIndex: 5,
    iconKey: SKILL_ICON_ARMOR_PIERCE,
    summary: 'Kỹ năng chủ động · Cú nện kiếm trọng lực phá vỡ phòng thủ và giáp nặng.',
    effectText: '1.80× sát thương · 30 Poise cực đại · 28 TL · Hồi 7.6s',
    beforeAfterText: 'Mở khóa kỹ năng chủ động Xuyên Phá (gắn vào ô [T] hoặc [G])',
    unlockHint: 'Cần Ngọn Lửa Hộ Thân & 1 Điểm Kỹ Năng',
    costPoints: 1
  },
  // === CANON LOCKED SEAL (STRICTLY REDACTED BEFORE IDENTITY REVEAL GATE) ===
  {
    id: 'canon_sealed_oath',
    name: '??? — Ấn Ký Bị Niêm Phong',
    branchId: 'canon',
    branchLabel: 'Niêm Phong',
    color: 0x6f687a,
    colorHex: '#8d8699',
    tier: 0,
    col: 1,
    parentId: null,
    kind: 'canon_locked',
    iconKey: SKILL_ICON_CANON_SEAL,
    summary: 'Một ký ức kiếm đạo xa xưa bị màn sương The Veil niêm phong tuyệt đối.',
    effectText: 'Chưa thể khai mở trong giai đoạn hành trình hiện tại.',
    unlockHint: 'Bị khóa bởi Cổng Ký Ức (Canon Gate)',
    costPoints: 99
  }
];

const legacyLayouts = [[0, 1], [1, 0], [0, 2], [2, 0], [1, 2], [2, 1]];
const legacyPrefix = 'meliodas_arts_';
const SLOT_T_PREFIX = 'meliodas_slot_t_';
const SLOT_G_PREFIX = 'meliodas_slot_g_';
const NODE_FLAG_PREFIX = 'skill_node_';
const SKILL_POINT_MILESTONE_FLAGS = [
  'talked_to_neris',
  'east_gate_unlocked',
  'boss_hooded_knight_defeated',
  'boss_shadow_behemoth_defeated',
  'boss_mire_warden_defeated',
  'q01_completed',
  'q02_completed',
  'q03_completed',
  'q4_puzzle_outer_cairn_solved',
  'q4_puzzle_workshop_bells_solved',
  'q4_puzzle_cellar_levers_solved',
];

export class MeliodasSkills {
  private clock = 0;
  private readonly ready = new Map<Art, number>();
  private effectEnd = 0;
  private hydratedBuff = false;

  private get state() { return PlayerState.getInstance(); }

  private ensureBuffHydrated(): void {
    if (this.hydratedBuff) return;
    this.hydratedBuff = true;
    const savedMs = MeliodasProgression.getInstance().getOathRemainingMs();
    if (savedMs > 0) {
      this.effectEnd = this.clock + savedMs;
    }
  }

  tick(delta: number) {
    this.ensureBuffHydrated();
    this.clock += delta;
    // Sync remaining buff ms for Save/Continue persistence
    const rem = this.oathMs;
    if (rem > 0 || MeliodasProgression.getInstance().getOathRemainingMs() > 0) {
      MeliodasProgression.getInstance().setOathRemainingMs(rem);
    }
  }

  get oathMs() {
    this.ensureBuffHydrated();
    return Math.max(0, this.effectEnd - this.clock);
  }

  empower() {
    this.ensureBuffHydrated();
    const bonusMs = this.isNodeUnlocked('oath_resolve') ? 3000 : 0;
    this.effectEnd = this.clock + 8000 + bonusMs;
    MeliodasProgression.getInstance().setOathRemainingMs(8000 + bonusMs);
    if (this.isNodeUnlocked('oath_vigil')) {
      this.state.stats.composure = Math.min(this.state.stats.maxComposure, this.state.stats.composure + 12);
    }
  }

  clearEffect() {
    this.effectEnd = 0;
    MeliodasProgression.getInstance().setOathRemainingMs(0);
  }

  private getLegacyPreset(): number {
    for (let i = 1; i < legacyLayouts.length; i++) if (this.state.hasFlag(legacyPrefix + i)) return i;
    return 0;
  }

  private readSlotFlag(prefix: string): number | null {
    for (let i = 0; i < arts.length; i++) {
      if (this.state.hasFlag(prefix + arts[i].id)) return i;
    }
    return null;
  }

  get equipped(): [number, number] {
    const tFlag = this.readSlotFlag(SLOT_T_PREFIX);
    const gFlag = this.readSlotFlag(SLOT_G_PREFIX);
    if (tFlag !== null && gFlag !== null && tFlag !== gFlag) {
      return [tFlag, gFlag];
    }
    const base = legacyLayouts[this.getLegacyPreset()];
    return [tFlag ?? base[0], gFlag ?? base[1]];
  }

  private persistSlots(tIdx: number, gIdx: number): void {
    for (const art of arts) {
      this.state.flags.delete(SLOT_T_PREFIX + art.id);
      this.state.flags.delete(SLOT_G_PREFIX + art.id);
    }
    this.state.flags.add(SLOT_T_PREFIX + arts[tIdx].id);
    this.state.flags.add(SLOT_G_PREFIX + arts[gIdx].id);
  }

  cycle() {
    const unlockedIndices = arts.map((a, idx) => (this.unlocked(a) ? idx : -1)).filter(i => i >= 0);
    if (unlockedIndices.length <= 2) {
      const [a, b] = this.equipped;
      this.persistSlots(b, a);
      return;
    }
    const [curT, curG] = this.equipped;
    const nextPos = (unlockedIndices.indexOf(curG) + 1) % unlockedIndices.length;
    const nextG = unlockedIndices[nextPos] === curT
      ? unlockedIndices[(nextPos + 1) % unlockedIndices.length]
      : unlockedIndices[nextPos];
    this.persistSlots(curT, nextG);
  }

  equipArtToSlot(artIndex: number, slotIndex: 0 | 1): void {
    if (artIndex < 0 || artIndex >= arts.length) return;
    const cur = this.equipped;
    const otherSlot = slotIndex === 0 ? 1 : 0;
    let otherArt = cur[otherSlot];
    if (otherArt === artIndex) otherArt = cur[slotIndex];
    const nextT = slotIndex === 0 ? artIndex : otherArt;
    const nextG = slotIndex === 1 ? artIndex : otherArt;
    this.persistSlots(nextT, nextG);
  }

  unlocked(art: Art) { return this.state.hasFlag(art.flag); }

  isNodeUnlocked(nodeId: string): boolean {
    if (nodeId === 'root_oath') return true;
    const node = SKILL_TREE_NODES.find(n => n.id === nodeId);
    if (!node || node.kind === 'canon_locked') return false;
    if (node.kind === 'active' && node.artIndex !== undefined) {
      return this.unlocked(arts[node.artIndex]);
    }
    return this.state.hasFlag(NODE_FLAG_PREFIX + nodeId);
  }

  getTotalSkillPoints(): number {
    let total = 1 + MeliodasProgression.getInstance().getBonusSkillPointsFromLevel();
    for (const f of SKILL_POINT_MILESTONE_FLAGS) {
      if (this.state.hasFlag(f)) total += 1;
    }
    return total;
  }

  getSpentSkillPoints(): number {
    let spent = 0;
    for (const node of SKILL_TREE_NODES) {
      if (node.costPoints > 0 && node.kind !== 'canon_locked' && this.state.hasFlag(NODE_FLAG_PREFIX + node.id)) {
        spent += node.costPoints;
      }
    }
    return spent;
  }

  getAvailableSkillPoints(): number {
    return Math.max(0, this.getTotalSkillPoints() - this.getSpentSkillPoints());
  }

  canUnlockNode(nodeId: string): boolean {
    const node = SKILL_TREE_NODES.find(n => n.id === nodeId);
    if (!node || node.kind === 'root' || node.kind === 'canon_locked' || node.costPoints <= 0) return false;
    if (this.isNodeUnlocked(nodeId)) return false;
    if (node.parentId && !this.isNodeUnlocked(node.parentId)) return false;
    return this.getAvailableSkillPoints() >= node.costPoints;
  }

  unlockNode(nodeId: string): boolean {
    if (!this.canUnlockNode(nodeId)) return false;
    this.state.flags.add(NODE_FLAG_PREFIX + nodeId);
    MeliodasProgression.getInstance().syncMaxStatsToPlayerState(false);
    return true;
  }

  getEffectiveCost(art: Art): number {
    if (art.id === 'fang' && this.isNodeUnlocked('fang_swift')) return Math.max(1, Math.round(art.cost * 0.8));
    return art.cost;
  }

  getEffectiveCooldown(art: Art): number {
    if (art.id === 'crescent' && this.isNodeUnlocked('crescent_flow')) return Math.round(art.cooldown * 0.85);
    return art.cooldown;
  }

  getEffectiveDamage(art: Art): number {
    if (art.id === 'fang' && this.isNodeUnlocked('fang_rend')) return +(art.damage * 1.15).toFixed(2);
    return art.damage;
  }

  getEffectivePoise(art: Art): number {
    if (art.id === 'fang' && this.isNodeUnlocked('fang_rend')) return Math.round(art.poise * 1.25);
    return art.poise;
  }

  getEffectiveRadius(art: Art): number {
    if (art.id === 'crescent' && this.isNodeUnlocked('crescent_arc')) return art.radius + 14;
    return art.radius;
  }

  remaining(art: Art) { return Math.max(0, (this.ready.get(art) ?? 0) - this.clock); }

  spend(art: Art) {
    const cost = this.getEffectiveCost(art);
    const cd = this.getEffectiveCooldown(art);
    if (!this.unlocked(art) || this.remaining(art) > 0 || this.state.stats.stamina < cost) return false;
    this.state.stats.stamina -= cost;
    this.ready.set(art, this.clock + cd);
    return true;
  }

  cue(scene: Phaser.Scene, x: number, y: number, art: Art, angle: number, impact = false) {
    const rx = Math.round(x);
    const ry = Math.round(y - 8);
    const fx = scene.add.graphics({ x: rx, y: ry }).setDepth(Math.round(y) + 2);
    // Lớp hào quang màu sắc đặc trưng của kỹ năng
    fx.lineStyle(impact ? 3.4 : 1.6, art.color, impact ? 0.96 : 0.72);
    if (art.id === 'oath') {
      fx.strokeEllipse(0, 0, 56, 20);
      for (let i = -2; i <= 2; i++) fx.lineBetween(i * 10, 0, i * 10, -12 - (2 - Math.abs(i)) * 7);
      if (impact) {
        fx.lineStyle(1.4, 0xfff4d4, 0.9);
        fx.strokeEllipse(0, 0, 42, 14);
      }
    } else if (art.id === 'fang') {
      fx.setRotation(angle);
      for (const off of [-4, 4]) fx.lineBetween(8, off, art.reach + art.radius, 0);
      if (impact) {
        fx.lineStyle(1.5, 0xfff8e2, 0.95);
        fx.lineBetween(10, 0, art.reach + art.radius + 6, 0);
      }
    } else if (art.id === 'shadow_step') {
      fx.setRotation(angle);
      fx.lineStyle(impact ? 3.2 : 2.0, art.color, 0.94);
      fx.lineBetween(-16, -6, art.reach + 20, 0);
      fx.lineBetween(-16, 6, art.reach + 20, 0);
      fx.strokeCircle(0, 0, impact ? 28 : 16);
      if (impact) {
        fx.lineStyle(1.4, 0xfff6dc, 0.95);
        fx.lineBetween(-10, 0, art.reach + 24, 0);
      }
    } else if (art.id === 'flurry') {
      fx.beginPath().arc(0, 0, impact ? 72 : 54, angle - 1.4, angle + 1.4, false).strokePath();
      fx.beginPath().arc(0, 0, impact ? 52 : 38, angle - 1.1, angle + 1.1, false).strokePath();
      if (impact) {
        fx.lineStyle(1.5, 0xe8ffff, 0.92);
        fx.beginPath().arc(0, 0, 62, angle - 1.25, angle + 1.25, false).strokePath();
      }
    } else if (art.id === 'armor_pierce') {
      const ix = Math.cos(angle) * art.reach;
      const iy = Math.sin(angle) * art.reach;
      fx.strokeCircle(ix, iy, impact ? 48 : 26);
      fx.strokeCircle(ix, iy, impact ? 30 : 14);
      if (impact) {
        fx.lineStyle(1.6, 0xf6ebff, 0.95);
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI * 2 * i) / 6;
          fx.lineBetween(ix + Math.cos(a) * 10, iy + Math.sin(a) * 10, ix + Math.cos(a) * 44, iy + Math.sin(a) * 44);
        }
      }
    } else {
      fx.beginPath().arc(0, 0, impact ? 78 : 62, angle - 1.26, angle + 1.26, false).strokePath();
      if (impact) {
        fx.lineStyle(1.6, 0xeaffff, 0.95);
        fx.beginPath().arc(0, 0, 72, angle - 1.15, angle + 1.15, false).strokePath();
      }
    }
    scene.tweens.add({
      targets: fx, alpha: 0, y: fx.y - (art.id === 'oath' ? 28 : 0),
      duration: impact ? 235 : art.frameMs * art.impactFrame,
      onComplete: () => fx.destroy()
    });
  }
}
