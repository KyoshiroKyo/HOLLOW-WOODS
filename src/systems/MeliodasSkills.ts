import * as Phaser from 'phaser';
import { PlayerState } from '../state/PlayerState';
import { EXTENDED_SKILL_CLIPS, CORE_COMBAT_CLIPS } from '../animation/BlackKnightAnimations';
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
  SKILL_ICON_OATH_VIGIL
} from '../utils/HUDIconGenerator';

// Shared runtime & HUD definitions. Marker indices are zero based in the six-frame strips.
export const arts = [
  { id:'fang', name:'Lang Nha', branch:'Bản năng', hint:'Lao tới và đâm nhanh', requires:'Gặp Neris', flag:'talked_to_neris',
    iconKey: SKILL_ICON_FANG,
    action:'thrust', cost:17, cooldown:3600, frameMs:EXTENDED_SKILL_CLIPS.thrust.frameMs, impactFrame:2,
    reach:36, radius:28, damage:1.45, poise:12, color:0xf5b75c },
  { id:'crescent', name:'Nguyệt Trảm', branch:'Kiếm thuật', hint:'Chém rộng phía trước', requires:'Mở cổng Đông', flag:'east_gate_unlocked',
    iconKey: SKILL_ICON_CRESCENT,
    action:'attack_combo', cost:22, cooldown:5100, frameMs:CORE_COMBAT_CLIPS.attack_combo.frameMs, impactFrame:2,
    reach:43, radius:54, damage:1.65, poise:16, color:0x8ddedb },
  { id:'oath', name:'Lời Thề Bất Diệt', branch:'Lời thề', hint:'Đòn thường và trọng kích +15% trong 8 giây', requires:'Vượt qua Mordric', flag:'boss_hooded_knight_defeated',
    iconKey: SKILL_ICON_OATH,
    action:'armed_buff', cost:24, cooldown:24000, frameMs:EXTENDED_SKILL_CLIPS.armed_buff.frameMs, impactFrame:3,
    reach:0, radius:0, damage:0, poise:0, color:0xd7b3fa }
] as const;
export type Art = typeof arts[number];
export type SkillBranchId = 'root' | 'instinct' | 'sword' | 'oath';

export interface SkillTreeNodeDef {
  id: string;
  name: string;
  branchId: SkillBranchId;
  branchLabel: string;
  color: number;
  colorHex: string;
  tier: 0 | 1 | 2 | 3;
  col: number; // -1 left, 0 center, 1 right
  parentId: string | null;
  kind: 'root' | 'active' | 'passive';
  artIndex?: 0 | 1 | 2;
  iconKey: string;
  summary: string;
  effectText: string;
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
    summary: 'Cội nguồn kiếm đạo của Kỵ Sĩ Lữ Hành — mở ra ba nhánh chiến đấu giữa Rừng Sương.',
    effectText: 'Mở khóa Cây Kỹ Năng · Tích lũy Điểm Kỹ Năng qua cột mốc hành trình.',
    unlockHint: 'Đã thức tỉnh từ khởi đầu',
    costPoints: 0
  },
  // Branch 1: Bản năng (Instinct)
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
    effectText: '1.45× sát thương · 12 phá giáp · 17 Thể Lực · Hồi 3.6s',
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
    summary: 'Tinh giản bước phóng của Lang Nha giúp tiết kiệm sức bền khi truy kích.',
    effectText: 'Giảm 20% tiêu hao Thể Lực của Lang Nha (17 → 14 TL).',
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
    summary: 'Dồn trọng lực vào mũi kiếm, xé toạc thế thủ của kẻ địch.',
    effectText: 'Lang Nha +15% sát thương & +25% phá giáp (Poise).',
    unlockHint: 'Cần Bộ Pháp Sói Rừng & 1 Điểm Kỹ Năng',
    costPoints: 1
  },
  // Branch 2: Kiếm thuật (Swordsmanship)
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
    summary: 'Kỹ năng chủ động · Vung đường kiếm hình lưỡi liềm quét rộng phía trước.',
    effectText: '1.65× sát thương · 16 phá giáp · 22 Thể Lực · Hồi 5.1s',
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
    summary: 'Mở rộng vòng cung kiếm khí để kiểm soát nhiều kẻ địch cùng lúc.',
    effectText: 'Tăng bán kính quét của Nguyệt Trảm thêm +14 px.',
    unlockHint: 'Cần mở khóa Nguyệt Trảm & 1 Điểm Kỹ Năng',
    costPoints: 1
  },
  {
    id: 'crescent_flow',
    name: 'Nguyệt Ảnh Liên Hoàn',
    branchId: 'sword',
    branchLabel: 'Kiếm Thuật',
    color: 0x8ddedb,
    colorHex: '#8ddedb',
    tier: 3,
    col: 0,
    parentId: 'crescent_arc',
    kind: 'passive',
    iconKey: SKILL_ICON_CRESCENT_FLOW,
    summary: 'Rút gọn nhịp thu kiếm giúp thi triển Nguyệt Trảm linh hoạt hơn.',
    effectText: 'Giảm 15% thời gian hồi chiêu Nguyệt Trảm (5.1s → 4.3s).',
    unlockHint: 'Cần Trăng Khuyết Rộng Mở & 1 Điểm Kỹ Năng',
    costPoints: 1
  },
  // Branch 3: Lời thề (Oath)
  {
    id: 'art_oath',
    name: 'Lời Thề Bất Diệt',
    branchId: 'oath',
    branchLabel: 'Lời Thề',
    color: 0xd7b3fa,
    colorHex: '#d7b3fa',
    tier: 1,
    col: 1,
    parentId: 'root_oath',
    kind: 'active',
    artIndex: 2,
    iconKey: SKILL_ICON_OATH,
    summary: 'Kỹ năng chủ động · Khơi dậy lời thề cũ, cường hóa mọi đòn đánh.',
    effectText: '+15% sát thương đòn thường & trọng kích trong 8 giây · Hồi 24s',
    unlockHint: 'Đánh bại Sir Mordric',
    costPoints: 0
  },
  {
    id: 'oath_resolve',
    name: 'Ý Chí Không Lùi',
    branchId: 'oath',
    branchLabel: 'Lời Thề',
    color: 0xd7b3fa,
    colorHex: '#d7b3fa',
    tier: 2,
    col: 1,
    parentId: 'art_oath',
    kind: 'passive',
    iconKey: SKILL_ICON_OATH_RESOLVE,
    summary: 'Giữ vững ngọn lửa lời thề lâu hơn trong những trận tử chiến.',
    effectText: 'Kéo dài thời lượng Lời Thề Bất Diệt thêm +3 giây (8s → 11s).',
    unlockHint: 'Cần mở khóa Lời Thề Bất Diệt & 1 Điểm Kỹ Năng',
    costPoints: 1
  },
  {
    id: 'oath_vigil',
    name: 'Ngọn Lửa Hộ Thân',
    branchId: 'oath',
    branchLabel: 'Lời Thề',
    color: 0xd7b3fa,
    colorHex: '#d7b3fa',
    tier: 3,
    col: 1,
    parentId: 'oath_resolve',
    kind: 'passive',
    iconKey: SKILL_ICON_OATH_VIGIL,
    summary: 'Hào quang lời thề xua tan nỗi kinh hoàng mỗi khi được triệu hồi.',
    effectText: 'Khi kích hoạt Lời Thề Bất Diệt, hồi ngay +12 Tinh Thần.',
    unlockHint: 'Cần Ý Chí Không Lùi & 1 Điểm Kỹ Năng',
    costPoints: 1
  }
];

const layouts = [[0,1],[1,0],[0,2],[2,0],[1,2],[2,1]];
const prefix = 'meliodas_arts_';
const NODE_FLAG_PREFIX = 'skill_node_';
const SKILL_POINT_MILESTONE_FLAGS = [
  'talked_to_neris',
  'east_gate_unlocked',
  'boss_hooded_knight_defeated',
  'boss_shadow_behemoth_defeated',
  'boss_mire_warden_defeated',
  'q01_completed',
  'q02_completed',
  'q03_completed'
];

export class MeliodasSkills {
  private clock = 0;
  private readonly ready = new Map<Art, number>();
  private effectEnd = 0;
  private get state() { return PlayerState.getInstance(); }
  private get preset() {
    for (let i=1;i<layouts.length;i++) if(this.state.hasFlag(prefix+i)) return i;
    return 0;
  }
  tick(delta:number) { this.clock += delta; }
  get oathMs() { return Math.max(0,this.effectEnd-this.clock); }
  empower() {
    const bonusMs = this.isNodeUnlocked('oath_resolve') ? 3000 : 0;
    this.effectEnd = this.clock + 8000 + bonusMs;
    if (this.isNodeUnlocked('oath_vigil')) {
      this.state.stats.composure = Math.min(this.state.stats.maxComposure, this.state.stats.composure + 12);
    }
  }
  clearEffect() { this.effectEnd = 0; }
  get equipped() { return layouts[this.preset]; }
  cycle() {
    const next = (this.preset+1)%layouts.length;
    // Persist only loadout preference in the existing serialised set. No story events.
    for(let i=1;i<layouts.length;i++) this.state.flags.delete(prefix+i);
    if(next) this.state.flags.add(prefix+next);
  }
  equipArtToSlot(artIndex: number, slotIndex: 0 | 1): void {
    const cur = this.equipped;
    const otherSlot = slotIndex === 0 ? 1 : 0;
    let otherArt = cur[otherSlot];
    if (otherArt === artIndex) otherArt = cur[slotIndex];
    const target: [number, number] = slotIndex === 0 ? [artIndex, otherArt] : [otherArt, artIndex];
    const idx = layouts.findIndex(([a, b]) => a === target[0] && b === target[1]);
    if (idx < 0) return;
    for (let i = 1; i < layouts.length; i++) this.state.flags.delete(prefix + i);
    if (idx > 0) this.state.flags.add(prefix + idx);
  }
  unlocked(art:Art) { return this.state.hasFlag(art.flag); }
  isNodeUnlocked(nodeId: string): boolean {
    if (nodeId === 'root_oath') return true;
    const node = SKILL_TREE_NODES.find(n => n.id === nodeId);
    if (!node) return false;
    if (node.kind === 'active' && node.artIndex !== undefined) {
      return this.unlocked(arts[node.artIndex]);
    }
    return this.state.hasFlag(NODE_FLAG_PREFIX + nodeId);
  }
  getTotalSkillPoints(): number {
    let total = 1;
    for (const f of SKILL_POINT_MILESTONE_FLAGS) {
      if (this.state.hasFlag(f)) total += 1;
    }
    return total;
  }
  getSpentSkillPoints(): number {
    let spent = 0;
    for (const node of SKILL_TREE_NODES) {
      if (node.kind === 'passive' && this.state.hasFlag(NODE_FLAG_PREFIX + node.id)) {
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
    if (!node || node.kind !== 'passive') return false;
    if (this.isNodeUnlocked(nodeId)) return false;
    if (node.parentId && !this.isNodeUnlocked(node.parentId)) return false;
    return this.getAvailableSkillPoints() >= node.costPoints;
  }
  unlockNode(nodeId: string): boolean {
    if (!this.canUnlockNode(nodeId)) return false;
    this.state.flags.add(NODE_FLAG_PREFIX + nodeId);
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
  remaining(art:Art) { return Math.max(0,(this.ready.get(art)??0)-this.clock); }
  spend(art:Art) {
    const cost = this.getEffectiveCost(art);
    const cd = this.getEffectiveCooldown(art);
    if(!this.unlocked(art)||this.remaining(art)>0||this.state.stats.stamina<cost) return false;
    this.state.stats.stamina -= cost;
    this.ready.set(art,this.clock+cd);
    return true;
  }

  cue(scene:Phaser.Scene, x:number, y:number, art:Art, angle:number, impact=false) {
    const fx=scene.add.graphics({x,y:y-8}).setDepth(y+1);
    fx.lineStyle(impact?3:1,art.color,impact?.95:.64);
    if(art.id==='oath') {
      fx.strokeEllipse(0,0,52,19);
      for(let i=-2;i<=2;i++) fx.lineBetween(i*10,0,i*10,-10-(2-Math.abs(i))*7);
    } else if(art.id==='fang') {
      fx.setRotation(angle);
      for(const off of [-4,4]) fx.lineBetween(8,off,art.reach+art.radius,0);
    } else {
      fx.beginPath().arc(0,0,impact?78:62,angle-1.26,angle+1.26,false).strokePath();
    }
    scene.tweens.add({targets:fx,alpha:0,y:fx.y-(art.id==='oath'?28:0),
      duration:impact?215:art.frameMs*art.impactFrame,onComplete:()=>fx.destroy()});
  }
}
