import { PlayerState } from '../state/PlayerState';
import type { ZoneId } from '../types';
import { saveGameNow } from '../services/CloudSaveService';
import { SafeSpawnResolver } from './SafeSpawnResolver';
import type { SafeSpawnResult } from './SafeSpawnResolver';
import { SaveStorage, EquippedSlotsData, SaveData } from './SaveStorage';
export { SafeSpawnResolver, SaveStorage };
export type { SafeSpawnResult, EquippedSlotsData, SaveData };

export class SaveManager {
  public static readonly CURRENT_SCHEMA_VERSION = SaveStorage.CURRENT_SCHEMA_VERSION;
  public static readonly SAVE_KEY = SaveStorage.SAVE_KEY;
  public static readonly LEGACY_SAVE_KEY = SaveStorage.LEGACY_SAVE_KEY;
  public static readonly V13_BACKUP_KEY = SaveStorage.V13_BACKUP_KEY;
  public static readonly V13_BACKUP_KEY_V1_3 = SaveStorage.V13_BACKUP_KEY_V1_3;

  public static getRawSaveData(opts?: { promoteLegacy?: boolean }): string | null {
    return SaveStorage.getRawSaveData(opts);
  }

  public static backupV13Save(rawString: string): void {
    SaveStorage.backupV13Save(rawString);
  }

  public static restoreV13Backup(): boolean {
    return SaveStorage.restoreV13Backup();
  }

  public static sanitizeAndMigrateSaveData(rawObj: any): SaveData | null {
    return SaveStorage.sanitizeAndMigrateSaveData(rawObj);
  }

  public static hasSave(): boolean {
    return SaveStorage.hasSave();
  }

  public static getSaveSummary(): { checkpoint: string; date: string; zoneId?: string } | null {
    return SaveStorage.getSaveSummary();
  }

  /**
   * Tạo đối tượng SaveData từ trạng thái hiện tại của PlayerState
   */
  public static buildSaveData(checkpointName: string, zoneId: string, playerX: number, playerY: number): SaveData {
    const state = PlayerState.getInstance();

    const questData = Array.from(state.quests.values()).map(q => ({
      id: q.id,
      tasks: q.tasks.map(t => ({ id: t.id, done: t.done }))
    }));

    const statsSnapshot = {
      health: state.stats.health,
      stamina: state.stats.stamina,
      lanternOil: state.stats.lanternOil,
      composure: state.stats.composure,
      isLanternOn: state.stats.isLanternOn,
      isHiding: false,
      isSprinting: false,
      moisture: state.stats.moisture ?? 0,
      temperature: state.stats.temperature ?? 80
    };

    return {
      saveVersion: SaveManager.CURRENT_SCHEMA_VERSION,
      saveSchemaVersion: SaveManager.CURRENT_SCHEMA_VERSION,
      version: '1.6.0',
      timestamp: Date.now(),
      checkpointName,
      zoneId,
      playerPos: { x: playerX, y: playerY },
      stats: statsSnapshot,
      inventory: Array.from(state.inventory.entries()),
      flags: Array.from(state.flags),
      questFlags: Array.from(state.flags),
      currentQuestId: state.currentQuestId,
      quests: questData,
      unlockedLoreIds: state.unlockedLore.map(l => l.id),
      visitedZones: state.getVisitedZones(),
      unlockedZones: state.getUnlockedZones(),
      herbPlots: state.getHerbPlots().map(({ id, stage, plantedAt, cropType, isPrepared }) => ({
        id, stage, plantedAt, cropType, isPrepared
      })),
      dayCount: state.dayCount ?? 1,
      timeOfDay: state.timeOfDay ?? 0,
      equippedSlots: state.equippedSlots ?? { body: null, feet: null, back: null, charm: null },
      storageChest: Array.from(state.storageChest.entries()),
      storageChestInventory: Array.from(state.storageChest.entries()),
      campfireLevel: state.campfireLevel ?? 1,
      campfireFuel: state.campfireFuel ?? 180,
      unlockedBestiary: Array.from(state.bestiary.values()).filter(b => b.observed).map(b => b.species),
      observedCreatures: Array.from(state.bestiary.values()).filter(b => b.observed).map(b => b.species),
      memoryAwakeningStage: state.memoryAwakeningStage ?? 0,
      villageTrustScore: state.getVillageTrustScore(),
      storyFlags: state.getStoryFlags(),
      activeWeapon: state.getActiveWeapon(),
      legacyExtraData: state.legacyExtraData ? { ...state.legacyExtraData } : undefined
    };
  }

  /**
   * V152-08: Lưu nhanh tiến trình khi nhận sự kiện p2.onBeforeUnload hoặc đóng tab
   */
  public static quickSaveOnUnload(): boolean {
    return SaveStorage.quickSaveOnUnload();
  }

  /**
   * Returns whether the save was accepted for dispatch.
   * onLocalSave reports whether the primary local checkpoint was written.
   */
  public static saveGame(checkpointName: string, zoneId: string, playerX: number, playerY: number, onLocalSave?: (saved: boolean) => void): boolean {
    try {
      const candidateSaveData = SaveManager.buildSaveData(checkpointName, zoneId, playerX, playerY);

      // BƯỚC VALIDATION TRƯỚC KHI GHI
      const validated = SaveManager.sanitizeAndMigrateSaveData(candidateSaveData);
      if (!validated) {
        console.error('[SaveManager] Dữ liệu lưu không vượt qua bước kiểm tra tính hợp lệ. Hủy thao tác ghi.');
        return false;
      }

      // Tạo backup chuỗi cũ nếu có trước khi ghi đè
      const oldRaw = SaveManager.getRawSaveData();
      if (oldRaw) {
        SaveManager.backupV13Save(oldRaw);
      }

      // Lưu qua CloudSaveService (Lưu kép: LocalStorage + p2.storage đám mây)
      saveGameNow(validated, onLocalSave);
      return true;
    } catch (e) {
      console.error('[SaveManager] Lỗi lưu game:', e);
      return false;
    }
  }

  /**
   * Phục hồi dữ liệu SaveData vào thực thể PlayerState
   */
  public static applySaveToState(data: SaveData): SaveData {
    const state = PlayerState.getInstance();

    // Phục hồi chỉ số
    state.stats.health = data.stats.health;
    state.stats.stamina = data.stats.stamina;
    state.stats.lanternOil = data.stats.lanternOil;
    state.stats.composure = data.stats.composure;
    state.stats.isLanternOn = data.stats.isLanternOn;
    state.stats.isHiding = false;
    state.stats.isSprinting = false;
    state.stats.moisture = data.stats.moisture ?? 0;
    state.stats.temperature = data.stats.temperature ?? 80;

    // Phục hồi túi đồ
    state.inventory.clear();
    for (const [id, count] of data.inventory) {
      state.inventory.set(id, count);
    }

    // Phục hồi cờ
    state.flags.clear();
    for (const f of data.flags) {
      state.flags.add(f);
    }

    // Phục hồi nhiệm vụ
    state.currentQuestId = state.quests.has(data.currentQuestId) ? data.currentQuestId : 'Q01_MEET_EDDA';
    for (const qSave of data.quests) {
      const qLive = state.quests.get(qSave.id);
      if (qLive) {
        for (const tSave of qSave.tasks) {
          const tLive = qLive.tasks.find(t => t.id === tSave.id);
          if (tLive) tLive.done = tSave.done;
        }
      }
    }

    // Phục hồi phân khu đã khám phá và vị trí
    state.visitedZones.clear();
    if (data.visitedZones && Array.isArray(data.visitedZones)) {
      for (const z of data.visitedZones) {
        state.visitedZones.add(z);
      }
    } else {
      state.visitedZones.add('fog_crossing');
      state.visitedZones.add('bellhollow');
    }
    if (data.zoneId) {
      state.setCurrentZone(data.zoneId as ZoneId);
    }

    // Phục hồi nông trại thảo mộc Sanctuary Farm
    if (data.herbPlots && Array.isArray(data.herbPlots)) {
      const savedPlots = new Map(data.herbPlots.map(plot => [plot.id, plot]));
      state.setHerbPlots(state.getHerbPlots().map(plot => {
        const saved = savedPlots.get(plot.id);
        if (!saved) return plot;
        return {
          ...plot,
          stage: saved.stage,
          plantedAt: saved.plantedAt,
          cropType: saved.cropType,
          isPrepared: saved.isPrepared
        };
      }));
    }

    // Phục hồi trạng thái mở khóa phân khu
    const legacyEastGateOpen = data.unlockedZones?.includes('crooked_path') ||
      ['talked_to_garth', 'talked_to_edda', 'talked_to_neris'].every(flag => state.hasFlag(flag)) ||
      ['Q04_ANCIENT_RUNES', 'Q05_SOLVE_MIRE', 'Q06_RETRIEVE_CLAPPER'].includes(state.getStoryQuestId());
    if (legacyEastGateOpen) state.flags.add('east_gate_unlocked');
    state.restoreUnlockedZones(data.unlockedZones);

    // Phục hồi các trường mới V1.4
    state.dayCount = data.dayCount ?? 1;
    state.timeOfDay = data.timeOfDay ?? 0;
    if (data.equippedSlots) {
      state.equippedSlots = {
        body: data.equippedSlots.body ?? null,
        feet: data.equippedSlots.feet ?? null,
        back: data.equippedSlots.back ?? null,
        charm: data.equippedSlots.charm ?? null
      };
    }
    state.storageChest.clear();
    const loadedChest = (data.storageChestInventory && Array.isArray(data.storageChestInventory))
      ? data.storageChestInventory
      : data.storageChest;
    if (loadedChest && Array.isArray(loadedChest)) {
      for (const [itemId, count] of loadedChest) {
        state.storageChest.set(itemId, count);
      }
    } else if (loadedChest && typeof loadedChest === 'object') {
      for (const [itemId, count] of Object.entries(loadedChest)) {
        state.storageChest.set(itemId, Number(count));
      }
    }
    state.campfireLevel = data.campfireLevel ?? 1;
    state.campfireFuel = data.campfireFuel ?? 180;
    state.memoryAwakeningStage = data.memoryAwakeningStage ?? 0;

    // V1.5 - V15-16: Phục hồi Điểm Tin Cậy Dân Làng & Cờ Quyết Định Cốt Truyện
    state.setVillageTrustScore(data.villageTrustScore ?? 50);
    state.restoreStoryFlags(data.storyFlags);

    // V1.5 - BƯỚC V15-27: Phục hồi Vũ khí tự vệ kích hoạt
    if (data.activeWeapon) {
      state.setActiveWeapon(data.activeWeapon);
    }

    // Phục hồi Sổ Tay Sinh Vật (Bestiary)
    const bestiaryList = data.unlockedBestiary || data.observedCreatures;
    if (bestiaryList && Array.isArray(bestiaryList)) {
      for (const sp of bestiaryList) {
        state.observeCreature(sp as any);
      }
    }

    // HW-H4-08: Khôi phục đầy đủ các bản ghi ký ức (unlockedLoreIds) đã mở từ SaveData
    state.restoreUnlockedLore(data.unlockedLoreIds);

    // V1.4 - P8-04: Phục hồi vùng lưu dự phòng an toàn legacyExtraData
    state.legacyExtraData = data.legacyExtraData ? { ...data.legacyExtraData } : undefined;

    // HW-V16-A06-R1: Đồng bộ Nhật ký & Danh tính cho save đã đủ Stage 3 + Approved Evidence mà không nâng Stage hay phát popup lặp
    state.reconcileIdentityRevealState({ emitEvent: false });

    state.emit('stats_changed', state.stats);
    state.emit('inventory_changed', {});
    state.emit('quest_changed', state.getCurrentQuest());
    return data;
  }

  /**
   * Tải game đồng bộ với quy trình chuyển đổi không phá hủy
   */
  public static loadGame(): SaveData | null {
    const data = SaveStorage.loadGameData();
    return data ? SaveManager.applySaveToState(data) : null;
  }

  public static async loadGameAsync(): Promise<SaveData | null> {
    const data = await SaveStorage.loadGameDataAsync();
    return data ? SaveManager.applySaveToState(data) : null;
  }

  public static async syncFromStandaloneBridge(): Promise<boolean> {
    return SaveStorage.syncFromStandaloneBridge();
  }

  public static clearSave(): void {
    SaveStorage.clearSave();
  }
}
