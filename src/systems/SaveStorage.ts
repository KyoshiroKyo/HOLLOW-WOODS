import type { CropType, HerbPlotData, HerbPlotStage } from '../types';
import { QA_BUILD, QA_SAVE_KEY, PILOT_SAVE_KEY, isPilotPreviewSession } from '../debug/DevSessionPolicy';
import { saveGameNow, loadGameProgress, cancelPendingGameSave, LOCAL_PREFIX } from '../services/CloudSaveService';
import { collectLegacyExtraData, isSaveRecord } from '../services/LegacySaveData';
import { hydrateStandaloneSaveToLocalStorage, pushStandaloneSave } from '../services/standaloneSaveBridge';

export interface EquippedSlotsData {
  body: string | null;
  feet: string | null;
  back: string | null;
  charm: string | null;
}

type SavedHerbPlot = Pick<HerbPlotData, 'id' | 'stage' | 'plantedAt' | 'cropType' | 'isPrepared'>;
const VALID_CROPS: readonly CropType[] = ['herbs', 'roots', 'mushroom', 'fiber'];

export interface SaveData {
  saveVersion?: number | string; // V1.3: 1, 2, '1.3' hoặc undefined; V1.4: 3
  saveSchemaVersion?: number;    // 3 cho V1.4 (bản V1.3 là 2 hoặc undefined)
  version: string;
  timestamp: number;
  checkpointName: string;
  zoneId: string;
  playerPos: { x: number; y: number };
  stats: {
    health: number;
    stamina: number;
    lanternOil: number;
    composure: number;
    isLanternOn: boolean;
    isHiding?: boolean;
    isSprinting?: boolean;
    moisture?: number;     // V1.4: 0-100 (mặc định 0 = DRY)
    temperature?: number;  // V1.4: 0-100 (mặc định 80 = WARM)
  };
  inventory: [string, number][];
  flags: string[];
  questFlags?: string[]; // Bảo toàn trường lưu trữ nhiệm vụ cũ của V1.3
  currentQuestId: string;
  quests: { id: string; tasks: { id: string; done: boolean }[] }[];
  unlockedLoreIds: string[];
  visitedZones?: string[];
  unlockedZones?: string[];
  herbPlots?: SavedHerbPlot[];

  // V1.4 Mở Rộng:
  dayCount?: number;          // Mặc định: 1
  timeOfDay?: number;         // Mặc định: 0 (giây trong chu kỳ 360s)
  equippedSlots?: EquippedSlotsData; // Mặc định: { body: null, feet: null, back: null, charm: null }
  storageChest?: [string, number][]; // Mặc định: []
  storageChestInventory?: [string, number][]; // V14-P8-02: Trường Rương lưu trữ 12 ô
  campfireLevel?: number;     // Cấp độ Lửa Trại Bellhollow (1, 2, 3)
  campfireFuel?: number;      // Nhiên liệu còn lại (giây)
  unlockedBestiary?: string[]; // V1.4 Mặc định: []
  observedCreatures?: string[]; // Danh sách sinh vật đã quan sát (Bestiary)
  memoryAwakeningStage?: number; // V1.4 - P8-15A: Giai đoạn Thức Tỉnh Ký Ức (0 -> 1 -> 2 -> 3)
  // V1.5 - V15-16: Điểm Tin Cậy Dân Làng (0 - 100) & Cờ Quyết Định Cốt Truyện Tương Tác
  villageTrustScore?: number;    // Mặc định: 50
  storyFlags?: string[];         // Mặc định: []
  activeWeapon?: string;         // V1.5: Vũ khí tự vệ đang kích hoạt (Mặc định: 'wpn_walking_staff')
  legacyExtraData?: Record<string, any>; // Lưu trữ an toàn các trường không xác định
}

/**
 * Lightweight save storage & schema migration layer that does not pull PlayerState
 * or heavy gameplay JSON tables into the Main Menu startup chunk.
 */
export class SaveStorage {
  public static readonly CURRENT_SCHEMA_VERSION = 3;
  public static readonly SAVE_KEY = 'hollow_woods_v1_savegame';
  public static readonly LEGACY_SAVE_KEY = 'hollow_woods_v3_savegame';
  public static readonly V13_BACKUP_KEY = 'hollow_woods_save_backup_v13';
  public static readonly V13_BACKUP_KEY_V1_3 = 'hollow_woods_save_backup_v1_3';

  private static readonly KNOWN_ITEM_KEYS = new Set<string>([
    'res_dry_wood', 'res_flint', 'res_tree_resin', 'res_herbs', 'seed_herbs',
    'item_lantern_oil', 'item_herbal_poultice', 'item_noise_lure',
    'quest_bronze_clapper', 'lore_satyr_journal',
    'mat_forest_rope', 'mat_charcoal', 'mat_runed_iron', 'item_runed_iron_part',
    'item_bell_mold', 'item_medicinal_roots', 'relic_heart_of_roots',
    'item_broken_patrol_lantern', 'item_root_flower',
    'food_calming_tea', 'food_roasted_mushroom', 'food_root_soup', 'item_resin_flare',
    'wpn_walking_staff', 'wpn_iron_spear', 'wpn_hunting_hatchet',
    'eqp_moss_cloak', 'eqp_trail_boots', 'eqp_field_backpack', 'eqp_bell_ward_charm',
    'quest_corrupted_crest', 'item_knight_journal_page',
    'food_forest_root_soup', 'res_forest_roots', 'res_forest_mushroom', 'res_tough_fiber',
    'seed_roots', 'seed_mushroom', 'seed_fiber',
    'mat_skull_fang', 'mat_shadow_essence',
    'quest_rune_fragment', 'quest_purification_key',
    'eqp_skull_fang_charm', 'eqp_abyssal_ward_charm',
    'relic_bronze_chime_shard', 'relic_oathkeeper_sigil',
    'relic_soulfire_ember', 'relic_verdant_amber',
    'eqp_amber_ward_charm', 'food_amber_elixir'
  ]);

  public static getRawSaveData({ promoteLegacy = true } = {}): string | null {
    try {
      if (QA_BUILD) return localStorage.getItem(QA_SAVE_KEY);
      if (isPilotPreviewSession()) return localStorage.getItem(PILOT_SAVE_KEY);
      let raw = localStorage.getItem(`${LOCAL_PREFIX}slot_1`) || localStorage.getItem(SaveStorage.SAVE_KEY);
      if (!raw) {
        const legacyRaw = localStorage.getItem(SaveStorage.LEGACY_SAVE_KEY);
        if (legacyRaw) {
          try {
            JSON.parse(legacyRaw);
            raw = legacyRaw;
            if (promoteLegacy) localStorage.setItem(SaveStorage.SAVE_KEY, legacyRaw);
          } catch {
            // legacy save bị hỏng
          }
        }
      }
      return raw;
    } catch {
      return null;
    }
  }

  public static backupV13Save(rawString: string): void {
    if (QA_BUILD) return;
    try {
      if (!rawString) return;
      const existingBackup = localStorage.getItem(SaveStorage.V13_BACKUP_KEY) || localStorage.getItem(SaveStorage.V13_BACKUP_KEY_V1_3);
      if (!existingBackup) {
        localStorage.setItem(SaveStorage.V13_BACKUP_KEY, rawString);
        localStorage.setItem(SaveStorage.V13_BACKUP_KEY_V1_3, rawString);
        console.log('[SaveManager] Đã tạo bản sao lưu an toàn V1.3 tại:', SaveStorage.V13_BACKUP_KEY, SaveStorage.V13_BACKUP_KEY_V1_3);
      }
    } catch (e) {
      console.warn('[SaveManager] Không thể tạo bản sao lưu V1.3:', e);
    }
  }

  public static restoreV13Backup(): boolean {
    if (QA_BUILD) return false;
    try {
      const backup = localStorage.getItem(SaveStorage.V13_BACKUP_KEY_V1_3) || localStorage.getItem(SaveStorage.V13_BACKUP_KEY);
      if (backup) {
        localStorage.setItem(SaveStorage.SAVE_KEY, backup);
        console.log('[SaveManager] Đã phục hồi thành công dữ liệu từ bản sao lưu V1.3.');
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  public static sanitizeAndMigrateSaveData(rawObj: any): SaveData | null {
    if (!isSaveRecord(rawObj)) {
      return null;
    }

    try {
      const rawSaveVersion = rawObj.saveVersion ?? rawObj.saveSchemaVersion;
      const isLegacy = rawSaveVersion === undefined ||
                       rawSaveVersion === null ||
                       rawSaveVersion === 1 ||
                       rawSaveVersion === 2 ||
                       rawSaveVersion === '1.3' ||
                       rawSaveVersion === '1.3.0' ||
                       (typeof rawObj.saveSchemaVersion === 'number' && rawObj.saveSchemaVersion < SaveStorage.CURRENT_SCHEMA_VERSION);

      if (isLegacy) {
        console.log(`[SaveManager] Nhận diện file lưu Legacy V1.3 Save (saveVersion: ${rawSaveVersion}). Khởi chạy bộ di trú an toàn không phá hủy...`);
      }

      const saveSchemaVersion = SaveStorage.CURRENT_SCHEMA_VERSION;
      const saveVersion = SaveStorage.CURRENT_SCHEMA_VERSION;
      const version = isLegacy ? '1.4.0' : (typeof rawObj.version === 'string' ? rawObj.version : '1.5.0');
      const timestamp = typeof rawObj.timestamp === 'number' && !isNaN(rawObj.timestamp) ? rawObj.timestamp : Date.now();
      const checkpointName = typeof rawObj.checkpointName === 'string' && rawObj.checkpointName.trim().length > 0
        ? rawObj.checkpointName
        : 'Điểm lưu Bellhollow';
      const zoneId = typeof rawObj.zoneId === 'string' && rawObj.zoneId.trim().length > 0
        ? rawObj.zoneId
        : 'bellhollow';

      let playerPos = { x: 800, y: 700 };
      if (rawObj.playerPos && typeof rawObj.playerPos === 'object') {
        const x = Number(rawObj.playerPos.x);
        const y = Number(rawObj.playerPos.y);
        if (!isNaN(x) && !isNaN(y) && isFinite(x) && isFinite(y)) {
          // HW-DEV05-Q4 (M12): Giữ nguyên tọa độ thế giới của save cũ DEV04/DEV05 trong vùng mở rộng
          // và kẹp an toàn bên trong biên giới hợp lệ nếu tọa độ bị rơi ra ngoài rìa bản đồ.
          const Q4_SAFE_ZONE_BOUNDS: Record<string, { minX: number; maxX: number; minY: number; maxY: number }> = {
            fog_crossing: { minX: -160, maxX: 460, minY: -80, maxY: 344 },
            sanctuary_farm: { minX: 292, maxX: 1096, minY: 596, maxY: 1004 },
            outer_woods: { minX: 1144, maxX: 1884, minY: 604, maxY: 1004 },
            sub_bell_workshop: { minX: 1156, maxX: 2044, minY: 1084, maxY: 1476 },
            sub_root_cellar: { minX: 200, maxX: 1084, minY: 1080, maxY: 1416 },
          };
          const clampBox = Q4_SAFE_ZONE_BOUNDS[zoneId];
          playerPos = clampBox
            ? {
                x: Math.max(clampBox.minX, Math.min(clampBox.maxX, x)),
                y: Math.max(clampBox.minY, Math.min(clampBox.maxY, y)),
              }
            : { x, y };
        }
      }

      const rawStats = rawObj.stats || {};
      const numOr = (val: any, fallback: number) => {
        const n = Number(val);
        return isNaN(n) || !isFinite(n) ? fallback : Math.max(0, Math.min(100, n));
      };

      const stats = {
        health: numOr(rawStats.health, 100),
        stamina: numOr(rawStats.stamina, 100),
        lanternOil: numOr(rawStats.lanternOil, 100),
        composure: numOr(rawStats.composure, 100),
        isLanternOn: typeof rawStats.isLanternOn === 'boolean' ? rawStats.isLanternOn : true,
        isHiding: false,
        isSprinting: false,
        moisture: numOr(rawStats.moisture, 0),
        temperature: numOr(rawStats.temperature, 80)
      };

      const inventory: [string, number][] = [];
      if (Array.isArray(rawObj.inventory)) {
        for (const item of rawObj.inventory) {
          if (Array.isArray(item) && item.length >= 2 && typeof item[0] === 'string') {
            let key = item[0].trim();
            if (key === 'quest_corrupted_knight_crest') {
              key = 'quest_corrupted_crest';
            }
            const count = Number(item[1]);
            if (key.length > 0 && !isNaN(count) && count > 0) {
              inventory.push([key, Math.floor(count)]);
              if (!SaveStorage.KNOWN_ITEM_KEYS.has(key)) {
                console.warn(`[SaveManager Warning] Nhận diện runtimeKey lạ trong túi đồ: "${key}". Dữ liệu được bảo toàn nguyên vẹn.`);
              }
            }
          }
        }
      }

      const flags: string[] = [];
      if (Array.isArray(rawObj.flags)) {
        for (const f of rawObj.flags) {
          if (typeof f === 'string' && f.trim().length > 0 && !flags.includes(f.trim())) {
            flags.push(f.trim());
          }
        }
      }
      if (Array.isArray(rawObj.questFlags)) {
        for (const qf of rawObj.questFlags) {
          if (typeof qf === 'string' && qf.trim().length > 0 && !flags.includes(qf.trim())) {
            flags.push(qf.trim());
          }
        }
      } else if (rawObj.questFlags && typeof rawObj.questFlags === 'object') {
        for (const [k, v] of Object.entries(rawObj.questFlags)) {
          if (v && typeof k === 'string' && k.trim().length > 0 && !flags.includes(k.trim())) {
            flags.push(k.trim());
          }
        }
      }

      const currentQuestId = typeof rawObj.currentQuestId === 'string' && rawObj.currentQuestId.trim().length > 0
        ? rawObj.currentQuestId
        : 'Q01_MEET_EDDA';

      const quests: { id: string; tasks: { id: string; done: boolean }[] }[] = [];
      if (Array.isArray(rawObj.quests)) {
        for (const q of rawObj.quests) {
          if (q && typeof q === 'object' && typeof q.id === 'string') {
            const tasks: { id: string; done: boolean }[] = [];
            if (Array.isArray(q.tasks)) {
              for (const t of q.tasks) {
                if (t && typeof t === 'object' && typeof t.id === 'string') {
                  tasks.push({ id: t.id, done: Boolean(t.done) });
                }
              }
            }
            quests.push({ id: q.id, tasks });
          }
        }
      }

      const unlockedLoreIds: string[] = [];
      if (Array.isArray(rawObj.unlockedLoreIds)) {
        for (const lore of rawObj.unlockedLoreIds) {
          if (typeof lore === 'string' && lore.trim().length > 0) {
            unlockedLoreIds.push(lore.trim());
          }
        }
      }

      let visitedZones: string[] = ['fog_crossing', 'bellhollow'];
      if (Array.isArray(rawObj.visitedZones) && rawObj.visitedZones.length > 0) {
        visitedZones = rawObj.visitedZones.filter((z: any) => typeof z === 'string');
      } else if (rawObj.exploredZones && typeof rawObj.exploredZones === 'object') {
        visitedZones = Object.keys(rawObj.exploredZones).filter(k => (rawObj.exploredZones as any)[k]);
      }
      if (!visitedZones.includes('fog_crossing')) visitedZones.push('fog_crossing');
      if (!visitedZones.includes('bellhollow')) visitedZones.push('bellhollow');

      let unlockedZones: string[] = ['fog_crossing', 'bellhollow', 'sanctuary_farm', 'outer_woods'];
      if (Array.isArray(rawObj.unlockedZones) && rawObj.unlockedZones.length > 0) {
        unlockedZones = rawObj.unlockedZones.filter((z: any) => typeof z === 'string');
        for (const defZone of ['fog_crossing', 'bellhollow', 'sanctuary_farm', 'outer_woods']) {
          if (!unlockedZones.includes(defZone)) unlockedZones.push(defZone);
        }
      }

      const herbPlots: SavedHerbPlot[] = [];
      if (Array.isArray(rawObj.herbPlots)) {
        for (const p of rawObj.herbPlots) {
          if (p && typeof p === 'object' && typeof p.id === 'string') {
            const validStages: HerbPlotStage[] = ['empty', 'planted', 'growing', 'harvest_ready'];
            const stage: HerbPlotStage = validStages.includes(p.stage) ? p.stage : 'empty';
            const plantedAt = typeof p.plantedAt === 'number' && !isNaN(p.plantedAt) ? p.plantedAt : 0;
            const cropType = VALID_CROPS.includes(p.cropType) ? p.cropType : undefined;
            const isPrepared = typeof p.isPrepared === 'boolean' ? p.isPrepared : undefined;
            herbPlots.push({ id: p.id, stage, plantedAt, cropType, isPrepared });
          }
        }
      }

      const dayCount = typeof rawObj.dayCount === 'number' && !isNaN(rawObj.dayCount) && rawObj.dayCount >= 1
        ? Math.floor(rawObj.dayCount)
        : 1;

      const timeOfDay = typeof rawObj.timeOfDay === 'number' && !isNaN(rawObj.timeOfDay) && rawObj.timeOfDay >= 0
        ? Math.max(0, Math.min(360, Number(rawObj.timeOfDay)))
        : 0;

      const rawEquipped = (rawObj.equippedSlots && typeof rawObj.equippedSlots === 'object') ? rawObj.equippedSlots : {};
      const equippedSlots: EquippedSlotsData = {
        body: typeof rawEquipped.body === 'string' ? rawEquipped.body : null,
        feet: typeof rawEquipped.feet === 'string' ? rawEquipped.feet : null,
        back: typeof rawEquipped.back === 'string' ? rawEquipped.back : null,
        charm: typeof rawEquipped.charm === 'string' ? rawEquipped.charm : null
      };

      const storageChest: [string, number][] = [];
      const rawChest = rawObj.storageChestInventory ?? rawObj.storageChest;
      if (Array.isArray(rawChest)) {
        for (const item of rawChest) {
          if (Array.isArray(item) && item.length >= 2 && typeof item[0] === 'string') {
            let key = item[0].trim();
            if (key === 'quest_corrupted_knight_crest') {
              key = 'quest_corrupted_crest';
            }
            const count = Number(item[1]);
            if (key.length > 0 && !isNaN(count) && count > 0) {
              storageChest.push([key, Math.floor(count)]);
            }
          }
        }
      } else if (rawChest && typeof rawChest === 'object') {
        for (const [key, val] of Object.entries(rawChest)) {
          const count = Number(val);
          if (key.trim().length > 0 && !isNaN(count) && count > 0) {
            storageChest.push([key.trim(), Math.floor(count)]);
          }
        }
      }

      const observedCreatures: string[] = [];
      const rawBestiary = rawObj.unlockedBestiary ?? rawObj.observedCreatures;
      if (Array.isArray(rawBestiary)) {
        for (const c of rawBestiary) {
          if (typeof c === 'string' && c.trim()) observedCreatures.push(c.trim());
        }
      }

      const rawTrust = rawObj.villageTrustScore ?? rawObj.player?.villageTrustScore;
      const villageTrustScore = typeof rawTrust === 'number' && Number.isFinite(rawTrust)
        ? Math.max(0, Math.min(100, Math.round(rawTrust)))
        : 50;

      const storyFlags: string[] = [];
      const rawStoryFlags = rawObj.storyFlags ?? rawObj.player?.storyFlags;
      if (Array.isArray(rawStoryFlags)) {
        for (const sf of rawStoryFlags) {
          if (typeof sf === 'string' && sf.trim().length > 0 && !storyFlags.includes(sf.trim())) {
            storyFlags.push(sf.trim());
          }
        }
      }

      const rawWeapon = rawObj.activeWeapon ?? rawObj.player?.activeWeapon;
      const activeWeapon = typeof rawWeapon === 'string' && rawWeapon.trim().length > 0
        ? rawWeapon.trim()
        : 'wpn_walking_staff';

      const legacyExtraData = collectLegacyExtraData(rawObj, 'sync');

      return {
        saveVersion,
        saveSchemaVersion,
        version,
        timestamp,
        checkpointName,
        zoneId,
        playerPos,
        stats,
        inventory,
        flags,
        questFlags: Array.isArray(rawObj.questFlags)
          ? [...rawObj.questFlags]
          : (rawObj.questFlags && typeof rawObj.questFlags === 'object'
            ? Object.keys(rawObj.questFlags)
            : [...flags]),
        currentQuestId,
        quests,
        unlockedLoreIds,
        visitedZones,
        unlockedZones,
        herbPlots,
        dayCount,
        timeOfDay,
        equippedSlots,
        storageChest,
        storageChestInventory: storageChest,
        campfireLevel: typeof rawObj.campfireLevel === 'number' ? Math.max(1, Math.min(3, Math.floor(rawObj.campfireLevel))) : 1,
        campfireFuel: typeof rawObj.campfireFuel === 'number' ? Math.max(0, rawObj.campfireFuel) : 180,
        unlockedBestiary: observedCreatures,
        observedCreatures,
        memoryAwakeningStage: typeof rawObj.memoryAwakeningStage === 'number' ? Math.max(0, Math.min(3, Math.floor(rawObj.memoryAwakeningStage))) : 0,
        villageTrustScore,
        storyFlags,
        activeWeapon,
        legacyExtraData: Object.keys(legacyExtraData).length > 0 ? legacyExtraData : undefined
      };
    } catch (e) {
      console.error('[SaveManager] Lỗi kiểm tra và chuyển đổi dữ liệu lưu:', e);
      return null;
    }
  }

  public static hasSave(): boolean {
    return SaveStorage.getRawSaveData({ promoteLegacy: false }) !== null;
  }

  public static getSaveSummary(): { checkpoint: string; date: string; zoneId?: string } | null {
    try {
      const raw = SaveStorage.getRawSaveData({ promoteLegacy: false });
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      const data = SaveStorage.sanitizeAndMigrateSaveData(parsed);
      if (!data) return null;
      return {
        checkpoint: data.checkpointName,
        date: new Date(data.timestamp).toLocaleDateString('vi-VN'),
        zoneId: data.zoneId
      };
    } catch {
      return null;
    }
  }

  public static quickSaveOnUnload(): boolean {
    try {
      if (typeof window === 'undefined') return false;
      const game = (window as any).__PHASER_GAME__;
      if (!game || !game.scene) return false;
      const gameScene = game.scene.getScene('GameScene') as any;
      if (gameScene && gameScene.player && !gameScene.player.isDead() && typeof gameScene.captureCurrentSaveState === 'function') {
        const state = gameScene.captureCurrentSaveState();
        if (state) {
          saveGameNow(state);
          console.log('[SaveManager] quickSaveOnUnload: Đã lưu nhanh tiến trình GameScene.');
          return true;
        }
      }
      return false;
    } catch (e) {
      console.warn('[SaveManager] quickSaveOnUnload warning:', e);
      return false;
    }
  }

  public static loadGameData(): SaveData | null {
    try {
      const raw = SaveStorage.getRawSaveData();
      if (!raw) return null;
      SaveStorage.backupV13Save(raw);
      const parsed = JSON.parse(raw);
      return SaveStorage.sanitizeAndMigrateSaveData(parsed);
    } catch (e) {
      console.error('[SaveManager] Lỗi tải game:', e);
      return null;
    }
  }

  public static async loadGameDataAsync(): Promise<SaveData | null> {
    try {
      const cloudData = await loadGameProgress();
      if (cloudData) {
        const validated = SaveStorage.sanitizeAndMigrateSaveData(cloudData);
        if (validated) return validated;
      }
      return SaveStorage.loadGameData();
    } catch (e) {
      console.warn('[SaveManager] Lỗi tải Cloud Save bất đồng bộ, dùng bản lưu cục bộ:', e);
      return SaveStorage.loadGameData();
    }
  }

  public static async syncFromStandaloneBridge(): Promise<boolean> {
    return hydrateStandaloneSaveToLocalStorage((rawObj) => SaveStorage.sanitizeAndMigrateSaveData(rawObj));
  }

  public static clearSave(): void {
    try {
      cancelPendingGameSave();
      if (isPilotPreviewSession()) {
        localStorage.removeItem(PILOT_SAVE_KEY);
        void pushStandaloneSave(null);
        return;
      }
      if (QA_BUILD) {
        localStorage.removeItem(QA_SAVE_KEY);
        return;
      }
      localStorage.removeItem(SaveStorage.SAVE_KEY);
      localStorage.removeItem(SaveStorage.LEGACY_SAVE_KEY);
      localStorage.removeItem(`${LOCAL_PREFIX}slot_1`);
      void pushStandaloneSave(null);
      if (typeof window !== 'undefined' && (window as any).p2?.storage) {
        (window as any).p2.storage.set('hw_save_slot_1', null).catch(() => {});
        (window as any).p2.storage.set('hw_save_meta', null).catch(() => {});
      }
    } catch {
      // Ignored
    }
  }
}
