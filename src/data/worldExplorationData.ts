import type { ZoneId } from '../types';

export type ExplorationPuzzleType =
  | 'rune'
  | 'bell'
  | 'mechanism'
  | 'soulfire'
  | 'environmental';

export interface PuzzleNodeSpec {
  id: string;
  label: string;
  x: number;
  y: number;
  /** Visual symbol / numeral cue (also serves muted players on Bell puzzles) */
  symbol: string;
  /** Ring count (1-3) for Bell visual pulse or target state (0-3: N/E/S/W) for Mechanism */
  cueValue: number;
  color: number;
}

export interface ExplorationPuzzleSpec {
  id: string;
  type: ExplorationPuzzleType;
  zoneId: ZoneId;
  name: string;
  solvedFlag: string;
  /** World-space clue plaque position near the puzzle */
  cluePos: { x: number; y: number };
  clueTitle: string;
  clueText: string;
  journalHint: string;
  /** Sequence of node IDs for rune/bell/soulfire/environmental; for mechanism, each node checks state === cueValue */
  nodes: PuzzleNodeSpec[];
  expectedSequence?: string[];
  requiresLantern?: boolean;
  rewardItemId: string;
  rewardQty: number;
  rewardLoreId?: string;
  rewardSummary: string;
}

export interface ExplorationCollectibleSpec {
  id: string;
  zoneId: ZoneId;
  name: string;
  category: 'herb' | 'mineral' | 'relic' | 'memory' | 'document' | 'rune' | 'treasure';
  x: number;
  y: number;
  itemId: string;
  qty: number;
  loreId?: string;
  flag: string;
  color: number;
  nightOnlyGlow?: boolean;
}

export interface SecretAreaSpec {
  id: string;
  zoneId: ZoneId;
  name: string;
  subtitle: string;
  x: number;
  y: number;
  radius: number;
  flag: string;
  hint: string;
  nightOnlySign?: boolean;
  rewardLoreId?: string;
}

export const Q4_EXPLORATION_PUZZLES: readonly ExplorationPuzzleSpec[] = [
  // 1. ENVIRONMENTAL PUZZLE — Expanded Outer Woods Eastern Glade
  {
    id: 'puzzle_q4_outer_cairn',
    type: 'environmental',
    zoneId: 'outer_woods',
    name: 'Vòng Đá Cổ Rừng Đông',
    solvedFlag: 'q4_puzzle_outer_cairn_solved',
    cluePos: { x: 1742, y: 786 },
    clueTitle: 'Bia Đá Rừng Ngoại Vi',
    clueText: 'Dấu chân thợ săn cổ dẫn từ Bụi Bạc (Bắc) → Khúc Cây Đổ (Trung Tâm) → Vòng Đá Cổ (Nam). Hãy lần theo đúng dấu vết ấy.',
    journalHint: 'Outer Woods (Đông): Lần theo 3 dấu tích thợ săn từ Bắc → Trung Tâm → Vòng Đá Cổ Nam.',
    nodes: [
      { id: 'ow_env_north', label: 'Dấu Tích Bụi Bạc', x: 1796, y: 678, symbol: 'I', cueValue: 1, color: 0x7bd88f },
      { id: 'ow_env_mid', label: 'Khắc Dấu Thân Cây', x: 1680, y: 882, symbol: 'II', cueValue: 2, color: 0xe6b85c },
      { id: 'ow_env_cairn', label: 'Vòng Đá Cổ Nam', x: 1808, y: 932, symbol: 'III', cueValue: 3, color: 0x8cc8ff },
    ],
    expectedSequence: ['ow_env_north', 'ow_env_mid', 'ow_env_cairn'],
    rewardItemId: 'relic_verdant_amber',
    rewardQty: 2,
    rewardSummary: '2× Hổ Phách Cổ Thụ',
  },

  // 2. BELL PUZZLE (Audio + Visual Rings) — Expanded Bell Workshop East Foundry
  {
    id: 'puzzle_q4_workshop_bells',
    type: 'bell',
    zoneId: 'sub_bell_workshop',
    name: 'Hòa Âm Lò Đúc Chuông',
    solvedFlag: 'q4_puzzle_workshop_bells_solved',
    cluePos: { x: 1836, y: 1212 },
    clueTitle: 'Sổ Chỉnh Âm Lò Đúc',
    clueText: 'Gõ ba quả chuông đồng theo nhịp: Trầm (I vòng) → Thanh (III vòng) → Vang (II vòng). Mỗi hồi chuông tỏa vòng sáng tương ứng.',
    journalHint: 'Bell Workshop (Đông): Gõ 3 chuông theo thứ tự I (Trầm) → III (Thanh) → II (Vang).',
    nodes: [
      { id: 'bw_bell_1', label: 'Chuông Trầm [I]', x: 1852, y: 1344, symbol: 'I', cueValue: 1, color: 0xe09f3e },
      { id: 'bw_bell_2', label: 'Chuông Vang [II]', x: 1916, y: 1318, symbol: 'II', cueValue: 2, color: 0xf4d35e },
      { id: 'bw_bell_3', label: 'Chuông Thanh [III]', x: 1980, y: 1344, symbol: 'III', cueValue: 3, color: 0x9be7ff },
    ],
    expectedSequence: ['bw_bell_1', 'bw_bell_3', 'bw_bell_2'],
    rewardItemId: 'relic_bronze_chime_shard',
    rewardQty: 1,
    rewardLoreId: 'lore_q4_workshop_tuning',
    rewardSummary: 'Mảnh Chuông Đồng Cổ + Ghi Chép Lò Đúc',
  },

  // 3. ANCIENT MECHANISM (Rotatable Stone Dials) — Expanded Root Cellar West Vault
  {
    id: 'puzzle_q4_cellar_levers',
    type: 'mechanism',
    zoneId: 'sub_root_cellar',
    name: 'Cơ Quan Mật Thất Hầm Rễ',
    solvedFlag: 'q4_puzzle_cellar_levers_solved',
    cluePos: { x: 356, y: 1184 },
    clueTitle: 'Khắc Đá Kỵ Sĩ Canh Đêm',
    clueText: 'Xoay 3 chốt đá cổ trên bệ phía Tây theo đúng hướng lời thề: Chốt Trái [BẮC ↑] · Chốt Giữa [ĐÔNG →] · Chốt Phải [BẮC ↑].',
    journalHint: 'Root Cellar (Tây): Xoay 3 chốt cơ quan đá về hướng Bắc — Đông — Bắc.',
    nodes: [
      { id: 'rc_mech_1', label: 'Chốt Đá Trái', x: 244, y: 1246, symbol: '↑', cueValue: 0, color: 0x90caf9 },
      { id: 'rc_mech_2', label: 'Chốt Đá Giữa', x: 274, y: 1216, symbol: '→', cueValue: 1, color: 0xffcc80 },
      { id: 'rc_mech_3', label: 'Chốt Đá Phải', x: 304, y: 1246, symbol: '↑', cueValue: 0, color: 0x90caf9 },
    ],
    rewardItemId: 'relic_oathkeeper_sigil',
    rewardQty: 1,
    rewardLoreId: 'lore_q4_cellar_oath',
    rewardSummary: 'Ấn Ký Kỵ Sĩ Vô Danh + Di Văn Hầm Rễ',
  },

  // 4. ANCIENT MECHANISM — Crooked Path Ruined Dais
  {
    id: 'puzzle_q4_crooked_statues',
    type: 'mechanism',
    zoneId: 'crooked_path',
    name: 'Tượng Đá Lối Mòn Cổ',
    solvedFlag: 'q4_puzzle_crooked_statues_solved',
    cluePos: { x: 2420, y: 506 },
    clueTitle: 'Bia Đá Khuất Sương',
    clueText: 'Hai bức tượng cổ nhìn về phía nhau để mở khóa rương đá: Tượng Tây xoay [ĐÔNG →], Tượng Đông xoay [TÂY ←].',
    journalHint: 'Crooked Path (Nam): Xoay Tượng Tây hướng Đông (→) và Tượng Đông hướng Tây (←).',
    nodes: [
      { id: 'cp_statue_w', label: 'Tượng Cổ Tây', x: 2446, y: 536, symbol: '→', cueValue: 1, color: 0xc5a3ff },
      { id: 'cp_statue_e', label: 'Tượng Cổ Đông', x: 2514, y: 536, symbol: '←', cueValue: 3, color: 0xc5a3ff },
    ],
    rewardItemId: 'mat_shadow_essence',
    rewardQty: 2,
    rewardSummary: '2× Tinh Chất Bóng Tối',
  },

  // 5. RUNE PUZZLE — Deep Forest Ancient Runestones (well clear of Mordric arena)
  {
    id: 'puzzle_q4_deep_runestones',
    type: 'rune',
    zoneId: 'deep_forest',
    name: 'Cổ Ngữ Ba Thời Khắc',
    solvedFlag: 'q4_puzzle_deep_runestones_solved',
    cluePos: { x: 1940, y: -158 },
    clueTitle: 'Bia Cổ Ngữ Rừng Sâu',
    clueText: 'Chạm vào 3 phiến cổ ngữ theo vòng tuần hoàn bầu trời: Bình Minh [☀] → Hoàng Hôn [◐] → Nguyệt Thực [☾].',
    journalHint: 'Deep Forest (Tây): Kích hoạt 3 phiến cổ ngữ theo thứ tự Bình Minh → Hoàng Hôn → Nguyệt Thực.',
    nodes: [
      { id: 'df_rune_dawn', label: 'Cổ Ngữ Bình Minh [☀]', x: 1894, y: -120, symbol: '☀', cueValue: 1, color: 0xffd54f },
      { id: 'df_rune_dusk', label: 'Cổ Ngữ Hoàng Hôn [◐]', x: 1954, y: -96, symbol: '◐', cueValue: 2, color: 0xff8a65 },
      { id: 'df_rune_moon', label: 'Cổ Ngữ Nguyệt Thực [☾]', x: 2014, y: -120, symbol: '☾', cueValue: 3, color: 0x9575cd },
    ],
    expectedSequence: ['df_rune_dawn', 'df_rune_dusk', 'df_rune_moon'],
    rewardItemId: 'quest_rune_fragment',
    rewardQty: 1,
    rewardSummary: '1× Mảnh Cổ Ngữ Rừng Sâu',
  },

  // 6. BELL PUZZLE — Broken Bell Shrine Gothic Belfry
  {
    id: 'puzzle_q4_shrine_bells',
    type: 'bell',
    zoneId: 'broken_bell_shrine',
    name: 'Hồi Chuông Vọng Thánh Điện',
    solvedFlag: 'q4_puzzle_shrine_bells_solved',
    cluePos: { x: 4820, y: 510 },
    clueTitle: 'Ký Hiệu Hầm Chuông',
    clueText: 'Gõ theo hồi chuông cầu nguyện xưa: Vang [II] → Trầm [I] → Thanh [III]. Quan sát số vòng sáng lan ra khi gõ.',
    journalHint: 'Broken Bell Shrine (Đông Nam): Gõ 3 chuông theo thứ tự II → I → III.',
    nodes: [
      { id: 'bs_bell_1', label: 'Chuông Trầm [I]', x: 4844, y: 556, symbol: 'I', cueValue: 1, color: 0xe09f3e },
      { id: 'bs_bell_2', label: 'Chuông Vang [II]', x: 4892, y: 530, symbol: 'II', cueValue: 2, color: 0xf4d35e },
      { id: 'bs_bell_3', label: 'Chuông Thanh [III]', x: 4940, y: 556, symbol: 'III', cueValue: 3, color: 0x9be7ff },
    ],
    expectedSequence: ['bs_bell_2', 'bs_bell_1', 'bs_bell_3'],
    rewardItemId: 'relic_verdant_amber',
    rewardQty: 2,
    rewardSummary: '2× Hổ Phách Cổ Thụ',
  },

  // 7. SOULFIRE PUZZLE — Whispering Clearing (requires [F] Lantern / Soulfire light)
  {
    id: 'puzzle_q4_clearing_soulfire',
    type: 'soulfire',
    zoneId: 'sub_whispering_clearing',
    name: 'Ấn Ký Linh Hỏa Thì Thầm',
    solvedFlag: 'q4_puzzle_clearing_soulfire_solved',
    cluePos: { x: 1786, y: -138 },
    clueTitle: 'Đá Linh Hỏa Cổ',
    clueText: 'Bật Vòng Sáng Hộ Tâm [F] để soi hiện 3 ấn ký Linh Hỏa ẩn trong sương và thắp sáng cả ba đài lửa.',
    journalHint: 'Whispering Clearing: Bật [F] soi hiện và thắp sáng 3 đài Linh Hỏa ẩn.',
    requiresLantern: true,
    nodes: [
      { id: 'wc_sf_1', label: 'Đài Linh Hỏa Tây', x: 1712, y: -182, symbol: '✦', cueValue: 1, color: 0x66d9ef },
      { id: 'wc_sf_2', label: 'Đài Linh Hỏa Bắc', x: 1786, y: -286, symbol: '✦', cueValue: 2, color: 0x66d9ef },
      { id: 'wc_sf_3', label: 'Đài Linh Hỏa Đông', x: 1862, y: -182, symbol: '✦', cueValue: 3, color: 0x66d9ef },
    ],
    rewardItemId: 'relic_soulfire_ember',
    rewardQty: 1,
    rewardLoreId: 'lore_q4_soulfire_garden',
    rewardSummary: 'Tàn Tro Linh Hỏa + Ký Ức Vườn Linh Hỏa',
  },
];

export const Q4_COLLECTIBLES: readonly ExplorationCollectibleSpec[] = [
  { id: 'col_fog_herbs', zoneId: 'fog_crossing', name: 'Bó Thảo Dược Miếu Sương', category: 'herb', x: -80, y: 8, itemId: 'res_herbs', qty: 2, loreId: 'lore_q4_fog_shrine', flag: 'q4_col_fog_herbs', color: 0x81c784 },
  { id: 'col_bell_cache', zoneId: 'bellhollow', name: 'Rương Dự Trữ Quảng Trường', category: 'treasure', x: 1090, y: 126, itemId: 'res_tree_resin', qty: 2, flag: 'q4_col_bell_cache', color: 0xffb74d },
  { id: 'col_farm_seeds', zoneId: 'sanctuary_farm', name: 'Túi Hạt Giống Cổ Vườn Tây', category: 'herb', x: 362, y: 916, itemId: 'seed_herbs', qty: 3, flag: 'q4_col_farm_seeds', color: 0x8bc34a },
  { id: 'col_outer_mush', zoneId: 'outer_woods', name: 'Nấm Phát Sáng Rừng Đông', category: 'herb', x: 1836, y: 786, itemId: 'res_forest_mushroom', qty: 2, flag: 'q4_col_outer_mush', color: 0x4dd0e1 },
  { id: 'col_workshop_flint', zoneId: 'sub_bell_workshop', name: 'Kho Đá Lửa Lò Đúc', category: 'mineral', x: 1998, y: 1188, itemId: 'res_flint', qty: 3, flag: 'q4_col_workshop_flint', color: 0xb0bec5 },
  { id: 'col_cellar_roots', zoneId: 'sub_root_cellar', name: 'Rễ Dược Cổ Hầm Tây', category: 'herb', x: 248, y: 1368, itemId: 'item_medicinal_roots', qty: 1, flag: 'q4_col_cellar_roots', color: 0xa5d6a7 },
  { id: 'col_crooked_amber', zoneId: 'crooked_path', name: 'Hổ Phách Dưới Cầu Đá', category: 'mineral', x: 2140, y: 528, itemId: 'relic_verdant_amber', qty: 1, flag: 'q4_col_crooked_amber', color: 0xf39c12, nightOnlyGlow: true },
  { id: 'col_deep_fang', zoneId: 'deep_forest', name: 'Nanh Sói Xương Cổ', category: 'relic', x: 1756, y: -492, itemId: 'mat_skull_fang', qty: 2, flag: 'q4_col_deep_fang', color: 0xe0e0e0 },
  { id: 'col_mire_fiber', zoneId: 'silent_mire', name: 'Sợi Bền Bờ Đầm', category: 'herb', x: 3040, y: 612, itemId: 'res_tough_fiber', qty: 3, flag: 'q4_col_mire_fiber', color: 0x80cbc4 },
  { id: 'col_rune_shard', zoneId: 'ancient_rune_puzzle', name: 'Mảnh Ký Ức Cổ Ngữ', category: 'rune', x: 3630, y: 366, itemId: 'mat_shadow_essence', qty: 1, flag: 'q4_col_rune_shard', color: 0xba68c8 },
  { id: 'col_shrine_resin', zoneId: 'broken_bell_shrine', name: 'Nhựa Thơm Thánh Điện', category: 'treasure', x: 4220, y: 548, itemId: 'item_resin_flare', qty: 2, flag: 'q4_col_shrine_resin', color: 0xffd54f },
  { id: 'col_sanctum_amber', zoneId: 'forgotten_sanctum', name: 'Di Vật Vườn Linh Hỏa', category: 'memory', x: 7240, y: -1120, itemId: 'relic_verdant_amber', qty: 2, flag: 'q4_col_sanctum_amber', color: 0x66d9ef, nightOnlyGlow: true },
];

export const Q4_SECRET_AREAS: readonly SecretAreaSpec[] = [
  { id: 'secret_fog_shrine', zoneId: 'fog_crossing', name: 'Miếu Đá Bên Đường Sương', subtitle: 'Nơi lữ khách xưa đặt thảo dược cầu bình an', x: -80, y: 8, radius: 64, flag: 'q4_secret_fog_shrine', hint: 'Lối rẽ Tây Bắc trên đường mòn sương mù.', rewardLoreId: 'lore_q4_fog_shrine' },
  { id: 'secret_farm_watchstone', zoneId: 'sanctuary_farm', name: 'Tảng Đá Canh Gác Cổ', subtitle: 'Vườn cây yên tĩnh phía Tây Nông Trại', x: 362, y: 916, radius: 68, flag: 'q4_secret_farm_watchstone', hint: 'Theo lối mòn phía Tây rời khỏi luống thảo dược.' },
  { id: 'secret_outer_hollow', zoneId: 'outer_woods', name: 'Vòng Đá Cổ Rừng Đông', subtitle: 'Khoảng trống ẩn sau cây cầu gỗ Rừng Ngoại Vi', x: 1808, y: 932, radius: 72, flag: 'q4_secret_outer_hollow', hint: 'Vượt cầu gỗ phía Đông Rừng Ngoại Vi rồi rẽ xuống Nam.' },
  { id: 'secret_workshop_foundry', zoneId: 'sub_bell_workshop', name: 'Lò Đúc Chuông Phía Đông', subtitle: 'Sảnh chỉnh âm bị bỏ quên sau bức tường xưởng', x: 1916, y: 1324, radius: 80, flag: 'q4_secret_workshop_foundry', hint: 'Tiến sâu sang cánh Đông của Xưởng Chuông.' },
  { id: 'secret_cellar_vault', zoneId: 'sub_root_cellar', name: 'Mật Thất Rễ Sâu Phía Tây', subtitle: 'Căn hầm cổ bị rễ rừng che lấp suốt nhiều thập kỷ', x: 274, y: 1246, radius: 76, flag: 'q4_secret_cellar_vault', hint: 'Men theo đường hầm đất phía Tây dưới Hầm Rễ.' },
  { id: 'secret_crooked_ruin', zoneId: 'crooked_path', name: 'Đài Đá Khuất Sương', subtitle: 'Hai bức tượng cổ canh giữ lối mòn cũ', x: 2480, y: 530, radius: 72, flag: 'q4_secret_crooked_ruin', hint: 'Rẽ xuống rìa Nam của Đường Mòn Quanh Co.', nightOnlySign: true },
  { id: 'secret_shrine_belfry', zoneId: 'broken_bell_shrine', name: 'Hầm Chuông Thánh Điện', subtitle: 'Góc khuất nơi tiếng chuông cổ vẫn còn vang vọng', x: 4892, y: 544, radius: 78, flag: 'q4_secret_shrine_belfry', hint: 'Khám phá góc Đông Nam phế tích Miếu Chuông.' },
  { id: 'secret_sanctum_reliquary', zoneId: 'forgotten_sanctum', name: 'Vườn Linh Hỏa Lãng Quên', subtitle: 'Hồ nước cổ bên ngoài bức tường Nghĩa Trang', x: 7240, y: -1120, radius: 88, flag: 'q4_secret_sanctum_reliquary', hint: 'Rẽ về phía Tây Vườn Linh Hỏa trong Thánh Địa.' },
];
