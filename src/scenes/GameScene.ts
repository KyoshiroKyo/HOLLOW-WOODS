import { PORTRAIT_PILOT_WAYFARER } from '../config/Constants';
import type { WardenHit } from '../entities/warden/WardenEncounter';
import { LastVigil } from '../systems/LastVigil';
import { RANGED_PARRY_DAMAGE_FACTOR, RANGED_PARRY_SANITY_FACTOR } from '../entities/warden/WardenCombatResolver';
import { isVillageSanctuary } from '../world/ZoneSafety';
import * as Phaser from 'phaser';
import { BALANCE_CONFIG } from '../config/BalanceConfig';
import { HW_NARRATIVE_001_PILOT_CONFIG, buildNarrative003Config } from '../ui/CinematicDialoguePlayer';
import {
  SCENE_GAME,
  SCENE_MAIN_MENU,
  LANTERN_RADIUS_NORMAL,
  LANTERN_RADIUS_DIM,
  SPRITE_FOG_SMOOTH,
  ATLAS_RESURRECTED_PROPS
} from '../config/Constants';
import { BlackKnightPlayer } from '../entities/BlackKnightPlayer';
import { registerBlackKnightAnimations } from '../animation/BlackKnightAnimations';
import { WorldBuilder } from '../world/WorldBuilder';
import {
  expandPriorityZones,
  isTiledWorldMapZone,
  isTiledZoneAssetsReady,
  preloadTiledWorldMaps,
  queueForgottenSanctum,
  queueRemainingTiledWorldMaps,
} from '../world/TiledWorldMap';
import {
  applyDeferredAtlasNearestFilters,
  queueDeferredBlackKnightAtlases,
  queueDeferredEnemyAssets,
} from './DeferredGameplayAssets';
import { CameraSystem } from '../systems/camera/CameraSystem';
import { DebugOverlay } from '../utils/DebugOverlay';
import { QA_BUILD, isPilotPreviewSession } from '../debug/DevSessionPolicy';
import { HitboxDebugInspector } from '../utils/HitboxDebugInspector';
import { focusGameCanvasSafely } from '../utils/focusHelper';
import { UIScene } from './UIScene';
import { PlayerState } from '../state/PlayerState';
import { SurvivalSystem } from '../systems/SurvivalSystem';
import { DialogueSystem } from '../systems/DialogueSystem';
import { InventorySystem } from '../systems/InventorySystem';
import { CraftingModal } from '../ui/CraftingModal';
import { JournalModal } from '../ui/JournalModal';
import { PauseModal } from '../ui/PauseModal';
import { GameOverModal } from '../ui/GameOverModal';
import { LeaderboardService, SubmitScoreParams } from '../services/LeaderboardService';
import { NPCEntity } from '../entities/NPCEntity';
import { MORDRIC_NPC_ID } from '../config/Constants';
import { VeilSystem } from '../systems/VeilSystem';
import { EchoSystem } from '../systems/EchoSystem';
import { TheListener } from '../entities/TheListener';
import { PuzzleSystem } from '../systems/PuzzleSystem';
import { WorldExplorationSystem } from '../systems/WorldExplorationSystem';
import { MeliodasProgression } from '../systems/MeliodasProgression';
import { EndingSystem } from '../systems/EndingSystem';
import { SaveManager, SaveData } from '../systems/SaveManager';
import { SafeSpawnResolver } from '../systems/SafeSpawnResolver';
import { bindCloudSaveLifecycle, cancelPendingGameSave, scheduleDebouncedSave } from '../services/CloudSaveService';
import { AudioManager, TerrainType } from '../audio/AudioManager';
import { ZoneConnectionRegistry } from '../world/ZoneConnectionRegistry';
import { WorldGatingSystem } from '../world/WorldGatingSystem';
import { FarmingSystem } from '../systems/FarmingSystem';
import { TimeSystem, lerpColor } from '../systems/TimeSystem';
import { WeatherSystem } from '../systems/WeatherSystem';
import { CampSystem } from '../systems/CampSystem';
import { CampSanctuarySystem } from '../systems/CampSanctuarySystem';
import { EquipmentSystem } from '../systems/EquipmentSystem';
import { WildlifeSystem } from '../systems/WildlifeSystem';
import { WorldEventSystem } from '../systems/WorldEventSystem';
import { TheEcho } from '../entities/TheEcho';
import { DevPanelOverlay } from '../debug/DevPanelOverlay';
import { MireWardenBoss, RunePillarTarget, BrazierTarget, BossMireWarden } from '../entities/BossMireWarden';
import { loadMireWardenAssets, mireWardenAssetsReady } from './MireWardenAssets';
import { BossEncounterSystem } from '../systems/BossEncounterSystem';
import { QuestSystem } from '../systems/QuestSystem';
import { ZoneId, TransitionZone, FacingDirection, WeaponDef, WildlifeSpookEvent, WORLD_INTERACTION_RADIUS } from '../types';
import { TILED_PIPELINE_CONFIG } from '../config/tiledPipelineConfig';
import { YSortingModule } from '../world/modules/YSortingModule';
import { GraphicsQualitySystem, GraphicsQualitySettings } from '../systems/GraphicsQualitySystem';
import { TORN_PAGES_REGISTRY } from '../data/tornPagesData';
import { FallenKnightApparition } from '../entities/FallenKnightApparition';
import { WhisperTrap } from '../entities/WhisperTrap';
import { DeveloperModeManager } from '../debug/DeveloperModeManager';
import { SettingsManager } from '../systems/SettingsManager';

export interface PlantedResinFlare {
  id: string;
  x: number;
  y: number;
  radius: number;
  startTime: number;
  duration: number;
  torchGfx?: Phaser.GameObjects.Graphics;
  flameGfx?: Phaser.GameObjects.Graphics;
  glowGfx?: Phaser.GameObjects.Graphics;
}

interface Firefly {
  anchorX: number;
  anchorY: number;
  x: number;
  y: number;
  color: number;
  baseAlpha: number;
  size: number;
  radius: number;
  speed: number;
  phaseX: number;
  phaseY: number;
  phaseAlpha: number;
  type?: 'firefly' | 'ember' | 'spore';
}

interface PlayerAttackHitbox {
  x: number;
  y: number;
  radius: number;
  facing: string;
  playerX: number;
  playerY: number;
  weapon?: WeaponDef;
  isHeavy?: boolean;
  isWeaponArt?: boolean;
  isAoE?: boolean;
  knockback?: number;
  stunDuration?: number;
  poiseDamage?: number;
  damageMultiplier?: number;
  skill?: string;
}

export class GameScene extends Phaser.Scene {
  private player!: BlackKnightPlayer;
  private worldBuilder!: WorldBuilder;
  private cameraSystem!: CameraSystem;
  private debugOverlay?: DebugOverlay;
  private hitboxInspector?: HitboxDebugInspector;
  private devPanel?: DevPanelOverlay;
  private devModeKeyHandler!: (event: KeyboardEvent) => void;
  private uiScene!: UIScene;

  private playerState!: PlayerState;
  private survivalSystem!: SurvivalSystem;
  public dialogueSystem!: DialogueSystem;
  private inventorySystem!: InventorySystem;
  private craftingModal!: CraftingModal;
  private journalModal!: JournalModal;
  private pauseModal!: PauseModal;
  private gameOverModal!: GameOverModal;
  private endingSystem!: EndingSystem;
  private isGameOverPending: boolean = false;

  // Hệ thống Kinh Dị & AI (PASS G3 + G4)
  private veilSystem!: VeilSystem;
  private echoSystem!: EchoSystem;
  private listenerMonster!: TheListener;
  private puzzleSystem!: PuzzleSystem;
  private worldExplorationSystem?: WorldExplorationSystem;

  private npcs: NPCEntity[] = [];
  // C4-13-17: Va chạm vật lý giữa người chơi và danh sách NPC làng Bellhollow
  private npcCollider?: Phaser.Physics.Arcade.Collider;
  private fogOfWarLayer!: Phaser.GameObjects.RenderTexture;
  private lastFowScreenX: number = -9999;
  private lastFowScreenY: number = -9999;
  private lastFowRadius: number = -9999;
  private lastFowColor: number = -9999;
  private lastFowAlpha: number = -9999;
  private currentLanternRadius: number = LANTERN_RADIUS_DIM;
  private lanternGlowGfx!: Phaser.GameObjects.Graphics;
  private lanternGlowImage!: Phaser.GameObjects.Image;
  private cachedLightMaskImage!: Phaser.GameObjects.Image;
  private cachedDarkPocketImage?: Phaser.GameObjects.Image;
  private horrorVignetteImage?: Phaser.GameObjects.Image;
  private moonlightShaftsImage?: Phaser.GameObjects.Image;
  private lastHorrorMoodZone: string = '';
  private fireflyGfx!: Phaser.GameObjects.Graphics;
  private fireflies: Firefly[] = [];
  private currentZoneId: ZoneId = 'fog_crossing';
  private previousZoneId: ZoneId = 'fog_crossing';
  private onContextMenu: ((e: MouseEvent) => void) | null = null;

  // C4-13-16: Thời điểm kích hoạt gần nhất dòng suy nghĩ kể chuyện ở rào chắn phía Tây (cooldown 6 giây)
  private lastWestBarrierThoughtTime: number = 0;
  // V14-P8-13: Thời điểm kích hoạt suy nghĩ dẫn hướng khi lại gần Cầu Đá Bị Sập chặn lối thẳng
  private lastCollapsedBridgeThoughtTime: number = 0;
  // V152-03: Cooldown nhắc nhở 3s khi tiến sát Cổng Đông chưa mở (#11)
  private lastEastGateReminderTime: number = 0;

  // V1.5 (BƯỚC V15-05 & V15-58C): Timer hiệu ứng rung camera, vi chấn tâm trí
  private panicCameraShakeTimer: number = 0;

  private keyQ!: Phaser.Input.Keyboard.Key;
  private key3!: Phaser.Input.Keyboard.Key;
  private keyESC!: Phaser.Input.Keyboard.Key;
  private keyM!: Phaser.Input.Keyboard.Key;
  private keyN!: Phaser.Input.Keyboard.Key;
  private lastESCTime: number = 0;
  private lastMuteTime: number = 0;
  private stepNoiseTimer: number = 0;

  // Hệ thống âm thanh (Web Audio API)
  private audioManager!: AudioManager;
  private footstepTimer: number = 0;
  private lastLanternState: boolean = false;

  // C4-12-16: Hệ thống nông trại thảo dược Sanctuary Farm
  private farmingSystem!: FarmingSystem;

  // Dữ liệu chuyển giao phiên & cốt truyện
  private isContinueMode: boolean = false;
  private continueSaveData: SaveData | null = null;
  private isAct0IntroPending: boolean = false;
  private act0TutorialDone: boolean = false;
  private act0EchoGfx?: Phaser.GameObjects.Graphics;
  private isAct5ChaseActive: boolean = false;
  private mordricOathProgress = 0;
  private mordricTrapPlate?: string;
  private mordricTrapReadyAt = 0;
  private pendingNarrativePilot: boolean = false;
  public isCinematicPilotActive: boolean = false;

  // C4-12-27: Quản lý chuyển vùng thế giới, chống kích hoạt lặp (debounce/cooldown) và ổn định camera
  private transitionCooldown: number = 0;
  private transitionCooldownUntil: number = 0;
  private isTransitioning: boolean = false;
  private lastTransitionId: string | null = null;
  // C4-13-19: Khống chế thời gian chờ (cooldown 4 giây) và chống nháy/chống lặp banner phân khu
  private lastZoneBannerTime: number = 0;
  private lastBannerZoneId: string = '';

  // C4-12-29: Quản lý tối ưu hóa hiệu năng (Throttled Camera Culling & Graphics Redraw guards)
  private cullingTimer: number = 0;
  private onHealthDepletedHandler?: () => void;
  private isLanternGlowDrawn: boolean = false;
  private firefliesDrawnCount: number = 0;
  private lastMonsterStaggerTime: number = 0;

  // C4-132-02: Bộ đệm phím [E] và phản hồi sưởi ấm Lửa Trại
  private lastEKeyPressTime: number = 0;
  private lastWarmthFeedbackTime: number = 0;
  private lastBellhollowHomecomingTime: number = 0;
  private lastGlobalAmbientWhisperAt: number = 0;
  private lastInDeepFog: boolean | null = null;

  // C4-14-B04: Điểm hút mở đầu 30-60s & Nhịp độ sinh tồn kinh dị
  private hasTriggeredAct0Telegraph: boolean = false;
  private unlitWildernessTimer: number = 0;
  private lastPeripheralShadowTime: number = 0;
  private wasInSanctuary: boolean = false;
  private cloudSaveCleanup?: () => void;

  // V1.4: Môi Trường, Thời Tiết & Sinh Thái Rừng
  public timeSystem!: TimeSystem;
  public weatherSystem!: WeatherSystem;
  public campSystem!: CampSystem;
  public wildlifeSystem!: WildlifeSystem;
  public worldEventSystem!: WorldEventSystem;
  private rainGfx!: Phaser.GameObjects.Graphics;
  private interactionOutlineGfx!: Phaser.GameObjects.Graphics;
  private interactionGlowSprite!: Phaser.GameObjects.Sprite;
  public isDebugBoxesVisible: boolean = false;
  private f8Key!: Phaser.Input.Keyboard.Key;
  private lastF8PressTime: number = 0;
  private lastCharmEchoVibrateTime: number = 0;
  private lastBGMCheckTime: number = 0;
  public lastModalCloseTime: number = 0;

  // V1.4 - P6: Trận Chạm Trán Đấu Trùm Kẻ Nuốt Tiếng Chuông (Mire Warden Boss)
  public mireWardenBoss: MireWardenBoss | null = null;
  public isBossFightActive: boolean = false;
  public runePillarTargets: RunePillarTarget[] = [];
  public brazierTargets: BrazierTarget[] = [];
  public bossArenaBarrier: Phaser.GameObjects.Graphics | null = null;
  public bossArenaEchoes: TheEcho[] = [];
  // V15-47: Bộ đếm thời gian hiệu ứng chiến đấu Boss Kẻ Nuốt Tiếng Chuông
  public bossResonanceTimer: number = 0;
  public bossContactCooldownTimer: number = 0;

  // V1.4 - P8-03: Cơ chế Đuốc Nhựa Thông Cắm Đất (Resin Flare)
  public plantedFlares: PlantedResinFlare[] = [];
  private batLanternFlickerTimer: number = 0;
  private readonly dynamicSortBuffer: any[] = [];
  private static readonly BASE_STATIC_LIGHT_POOLS: ReadonlyArray<{ x: number; y: number; r: number }> = [
    { x: 524, y: 155, r: 78 },
    { x: 782, y: 192, r: 78 },
    { x: 1470, y: 710, r: 105 }
  ];
  // Các cụm bóng tối cục bộ theo tỉ lệ (u, v) trong mỗi phân khu để tạo vùng tối kinh dị có chiều sâu
  private static readonly ZONE_DARK_POCKET_LAYOUT: ReadonlyArray<{ u: number; v: number; r: number; a: number }> = [
    { u: 0.14, v: 0.18, r: 155, a: 0.72 },
    { u: 0.86, v: 0.16, r: 165, a: 0.74 },
    { u: 0.16, v: 0.82, r: 165, a: 0.76 },
    { u: 0.84, v: 0.84, r: 170, a: 0.78 },
    { u: 0.48, v: 0.12, r: 140, a: 0.62 },
    { u: 0.52, v: 0.88, r: 145, a: 0.66 }
  ];

  // V15-58A: Quản lý thực thể "Ảo Ảnh Hiệp Sĩ Sa Ngã" (Fallen Knight Apparition)
  public knightApparitions: FallenKnightApparition[] = [];
  private apparitionSpawnCooldown: number = 0;

  // V15-58B: Bẫy tương tác giả "Tiếng Gọi Trong Sương" (Quy Tắc Máu Số 1)
  public whisperTrap: WhisperTrap | null = null;
  private whisperTrapSpawnTimer: number = 38.0;

  constructor() {
    super({ key: SCENE_GAME });
  }

  public preload(): void {
    const devZone = DeveloperModeManager.getInstance().canToggleWithSimpleF9() && typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('zone')
      : null;
    const targetZone = devZone || this.continueSaveData?.zoneId || (this.pendingNarrativePilot ? 'bellhollow' : 'fog_crossing');
    if (targetZone === 'forgotten_sanctum') {
      queueForgottenSanctum(this);
    } else if (isTiledWorldMapZone(targetZone) && !isTiledZoneAssetsReady(this, targetZone)) {
      preloadTiledWorldMaps(this, expandPriorityZones(targetZone));
    }
    if (targetZone && !['fog_crossing', 'bellhollow', 'sanctuary_farm'].includes(targetZone)) {
      queueDeferredEnemyAssets(this);
    }
  }

  public init(data: { isContinue?: boolean; saveData?: SaveData; playPilot?: boolean }): void {
    this.pendingNarrativePilot = Boolean(data?.playPilot);
    this.isCinematicPilotActive = false;
    if (data && data.isContinue && data.saveData) {
      this.isContinueMode = true;
      this.continueSaveData = data.saveData;
      this.isAct0IntroPending = false;
    } else {
      this.isContinueMode = false;
      this.continueSaveData = null;
      this.isAct0IntroPending = !this.pendingNarrativePilot;
      this.currentZoneId = this.pendingNarrativePilot ? 'bellhollow' : 'fog_crossing';
      this.previousZoneId = this.currentZoneId;
    }

    // C4-13-11: Tái lập trình toàn diện các biến trạng thái vòng đời GameScene để chống rò rỉ khi Restart / Reload
    this.isGameOverPending = false;
    this.isAct5ChaseActive = false;
    this.mordricOathProgress = 0;
    this.mordricTrapPlate = undefined;
    this.mordricTrapReadyAt = 0;
    this.isTransitioning = false;
    this.transitionCooldown = 0;
    this.lastTransitionId = null;
    this.lastWestBarrierThoughtTime = 0;
    this.lastCollapsedBridgeThoughtTime = 0;
    this.lastZoneBannerTime = 0;
    this.lastBannerZoneId = '';
    this.cullingTimer = 0;
    this.isLanternGlowDrawn = false;
    this.firefliesDrawnCount = 0;
    this.lastFowScreenX = -9999;
    this.batLanternFlickerTimer = 0;
    this.lastFowScreenY = -9999;
    this.lastFowRadius = -9999;
    this.lastFowColor = -9999;
    this.lastFowAlpha = -9999;
    this.currentLanternRadius = LANTERN_RADIUS_DIM;
    this.npcs = [];
    this.fireflies = [];
    this.act0TutorialDone = false;
    this.footstepTimer = 0;
    this.stepNoiseTimer = 0;
    this.lastESCTime = 0;
    this.lastMuteTime = 0;
    this.lastMonsterStaggerTime = 0;
    this.lastEKeyPressTime = 0;
    this.lastWarmthFeedbackTime = 0;
    this.hasTriggeredAct0Telegraph = false;
    this.unlitWildernessTimer = 0;
    this.lastPeripheralShadowTime = 0;
    this.wasInSanctuary = false;
    this.knightApparitions = [];
    this.apparitionSpawnCooldown = 0;
    if (this.whisperTrap) {
      this.whisperTrap.destroy();
      this.whisperTrap = null;
    }
    this.whisperTrapSpawnTimer = 38.0;

    // HW-H4-11B: Reset trạng thái đấu trùm Mire Warden khi init/restart GameScene
    if (this.mireWardenBoss) {
      this.mireWardenBoss.destroy();
      this.mireWardenBoss = null;
    }
    this.isBossFightActive = false;
    this.bossResonanceTimer = 0;
    this.bossContactCooldownTimer = 0;
    this.runePillarTargets = [];
    this.brazierTargets = [];
    this.bossArenaBarrier = null;
    this.bossArenaEchoes = [];
    BossEncounterSystem.getInstance().reset();
  }

  public create(): void {
    const devManager = DeveloperModeManager.getInstance();
    devManager.attachGameScene(this, this.isContinueMode);
    this.events.once('shutdown', () => DeveloperModeManager.getInstance().detachGameScene());
    // 1. Khởi tạo trạng thái dữ liệu & hệ thống sinh tồn
    this.playerState = PlayerState.getInstance();
    if (this.isContinueMode && this.continueSaveData) {
      SaveManager.applySaveToState(this.continueSaveData);
    } else if (!this.isContinueMode) {
      this.playerState.reset();
    }
    this.survivalSystem = new SurvivalSystem();
    this.cameraSystem = new CameraSystem(this);

    // 2. Đăng ký hoạt ảnh Satyr
    registerBlackKnightAnimations(this.anims);

    // 3. Dựng 5 phân khu thế giới kết nối
    this.worldBuilder = new WorldBuilder(this);
    this.worldBuilder.buildWorld();

    // C4-12-28: Đồng bộ toàn bộ các cổng chặn thế giới tập trung theo PlayerState
    this.worldBuilder.syncAllWorldGates(this.playerState);

    // C4-12-28: Lắng nghe sự kiện thay đổi trạng thái mở khóa thế giới tập trung
    const onWorldUnlockChanged = (data: { unlockedZones: ZoneId[]; newlyUnlocked: ZoneId[] }) => {
      this.worldBuilder.syncAllWorldGates(this.playerState);
      for (const z of data.newlyUnlocked) {
        if (z === 'crooked_path') {
          if (this.uiScene) {
            this.uiScene.showPopupMessage('🔔 Cổng Đông làng Bellhollow đã mở khóa! Lối vào Khu Rừng Rỗng (The Hollow Woods) đã thông suốt.');
          }
          this.cameraSystem?.shake(200, 0.004);
        } else if (z === 'silent_mire') {
          if (this.uiScene) {
            this.uiScene.showPopupMessage('🌫️ Lối vào Đầm Lầy Tĩnh Lặng (Silent Mire) đã khai mở!');
          }
        } else if (z === 'broken_bell_shrine') {
          if (this.uiScene) {
            this.uiScene.showPopupMessage('✨ Phong ấn Kết Giới Miếu Chuông đã tan biến! Lối vào Miếu Chuông Phế Tích đã mở.');
          }
          this.cameraSystem?.shake(250, 0.005);
        }
      }
    };
    this.playerState.on('world_unlock_changed', onWorldUnlockChanged);

    // HW-V14-CLOUDSAVE: Đăng ký các sự kiện vòng đời P2Game SDK (onBeforeUnload & auth.onChange)
    this.cloudSaveCleanup = bindCloudSaveLifecycle(() => this.captureCurrentSaveState());

    // Lắng nghe thay đổi túi đồ để gom nhóm lưu đám mây tự động (Debounce 2.5s)
    const onInventoryChanged = () => {
      this.scheduleDebouncedCloudSave();
    };
    this.playerState.on('inventory_changed', onInventoryChanged);

    this.events.once('shutdown', () => {
      this.playerState.off('world_unlock_changed', onWorldUnlockChanged);
      this.playerState.off('inventory_changed', onInventoryChanged);
      if (this.cloudSaveCleanup) {
        this.cloudSaveCleanup();
        this.cloudSaveCleanup = undefined;
      }
    });

    if (typeof window !== 'undefined') {
      (window as any).__SETTINGS_MANAGER__ = SettingsManager.getInstance();
      (window as any).__GRAPHICS_QUALITY_SYSTEM__ = GraphicsQualitySystem.getInstance();
    }

    // 4. Khởi tạo Satyr tại điểm xuất phát hoặc điểm tải lưu
    const initialZone = this.worldBuilder.getActiveZone();
    let spawnX = initialZone.defaultSpawn.x;
    let spawnY = initialZone.defaultSpawn.y;

    // Hỗ trợ tham số URL QA/Testing (?zone=bellhollow&x=780&y=310) cho phép điều hướng trực tiếp không cần savegame
    const urlParams = devManager.canToggleWithSimpleF9() ? new URLSearchParams(window.location.search) : null;
    const devZone = urlParams?.get('zone');
    const devX = urlParams?.get('x');
    const devY = urlParams?.get('y');

    if (devZone && this.worldBuilder.getZone(devZone as ZoneId) && devManager.markDevUsed()) {
      this.worldBuilder.ensureZoneRendered(devZone);
      const targetZ = this.worldBuilder.getZone(devZone as ZoneId)!;
      spawnX = devX ? Number(devX) : targetZ.defaultSpawn.x;
      spawnY = devY ? Number(devY) : targetZ.defaultSpawn.y;
      this.currentZoneId = devZone as ZoneId;
      this.previousZoneId = devZone as ZoneId;
      this.playerState.setCurrentZone(devZone as ZoneId);
      this.worldBuilder.setActiveZone(devZone as ZoneId);
      // Mở khóa phân khu kiểm thử để không bị cản bởi kết giới phong ấn nhiệm vụ
      this.playerState.setFlag('east_gate_unlocked');
      this.playerState.setFlag('entered_silent_mire');
      this.playerState.setFlag('mire_unlocked');
      this.playerState.setFlag('shrine_unlocked');
    } else if (this.isContinueMode && this.continueSaveData) {
      const savedZone = (this.continueSaveData.zoneId as ZoneId) || 'fog_crossing';
      const sanctumReady = savedZone !== 'forgotten_sanctum' || this.worldBuilder.prepareForgottenSanctum();
      const gating = WorldGatingSystem.getInstance();
      const canContinueIn = (id: ZoneId) =>
        Boolean(this.worldBuilder.getZone(id)) && gating.isZoneUnlocked(id, this.playerState);
      const unavailable = !sanctumReady || !canContinueIn(savedZone);
      const entrance = unavailable ? this.worldBuilder.transitions.find(transition =>
        transition.toZone === savedZone && canContinueIn(transition.fromZone)) : undefined;
      const initialZone = unavailable ? entrance?.fromZone ?? 'bellhollow' : savedZone;
      const savedPoint = unavailable
        ? entrance?.returnPoint ?? this.worldBuilder.getZone(initialZone)?.defaultSpawn
        : this.continueSaveData.playerPos;
      this.worldBuilder.ensureZoneRendered(initialZone);

      const allowsPoint = (x: number, y: number): boolean => {
        const actualZone = this.worldBuilder.detectCurrentZone({ x, y });
        if (!canContinueIn(actualZone)) return false;
        this.worldBuilder.ensureZoneRendered(actualZone);
        return true;
      };
      const safeSpawn = savedPoint && SafeSpawnResolver.resolveSafeSpawn(
        this, savedPoint.x, savedPoint.y, initialZone, allowsPoint
      );
      if (!safeSpawn) {
        this.scene.start(SCENE_MAIN_MENU, { spawnUnavailable: true });
        return;
      }
      spawnX = safeSpawn.x;
      spawnY = safeSpawn.y;

      // C4-13-11: Xác định chính xác phân khu thực tế từ tọa độ và cập nhật ngay lập tức cho GameScene & Camera
      const atSpawn = this.worldBuilder.detectCurrentZone({ x: spawnX, y: spawnY });
      const detectedZone = canContinueIn(atSpawn) ? atSpawn : initialZone;
      this.worldBuilder.setActiveZone(detectedZone);
      this.currentZoneId = detectedZone;
      this.previousZoneId = detectedZone;
      this.playerState.setCurrentZone(detectedZone);

      if (unavailable || safeSpawn.adjusted) {
        this.time.delayedCall(450, () => {
          if (this.uiScene) {
            this.uiScene.showPopupMessage('🛡️ Đã điều chỉnh vị trí đứng an toàn sau cập nhật bản đồ.');
          }
        });
      }
    } else {
      // V15-48 & HW-BUG-17: Trò chơi mới (New Game) hoặc Chơi lại (Restart) tại Lối Mòn Xuyên Sương (fog_crossing)
      this.currentZoneId = initialZone.id;
      this.previousZoneId = initialZone.id;
      this.playerState.setCurrentZone(initialZone.id);
      this.worldBuilder.setActiveZone(initialZone.id);
      // Đảm bảo vị trí xuất phát đặt tại lòng đường thoáng rộng (X: 120, Y: 195), không dính mép rào cản phía Tây
      if (this.currentZoneId === 'fog_crossing' && spawnX < 110) {
        spawnX = 120;
        spawnY = 195;
      }
    }

    this.player = new BlackKnightPlayer(this, spawnX, spawnY);
    this.player.stats.isLanternOn = this.playerState.stats.isLanternOn;
    // C4-13-01 & V15-34 & V15-48 & V15-FIX-09: Reset sạch toàn bộ cờ trạng thái hành động, ẩn nấp, hiển thị và mở khóa điều khiển
    this.isGameOverPending = false;
    this.isDebugBoxesVisible = false;
    this.playerState.stats.isHiding = false;
    this.player.resetAllActionAndMotionStates();
    this.player.lastSafePosition = { x: spawnX, y: spawnY };

    // V152-05 / HW-FIX-21: Chặn contextmenu mặc định của chuột phải trên canvas game để sử dụng cho Heavy Attack (lưu handler để gỡ khi shutdown)
    if (this.game && this.game.canvas) {
      if (this.onContextMenu) {
        this.game.canvas.removeEventListener('contextmenu', this.onContextMenu);
      }
      this.onContextMenu = (e: MouseEvent) => e.preventDefault();
      this.game.canvas.addEventListener('contextmenu', this.onContextMenu);
    }

    // C4-132-01: Lắng nghe sự kiện vung gậy của nhân vật để xử lý âm thanh cảnh báo và quét va chạm thực thể
    this.player.on('player_attack', (hitbox: PlayerAttackHitbox) => {
      this.handlePlayerAttackHitbox(hitbox);
    });

    // V152-05 / M2: Lắng nghe sự kiện Parry thành công từ nhân vật (phản đòn toàn diện cận chiến)
    this.player.on('lantern_ignited', (x: number, y: number) => {
      this.lastVigil?.lantern([x,y]);
      this.wildlifeSystem?.getHoodedKnight()?.interruptWithLight(x, y);
    });

    this.player.on('parry_success', (data: { x: number; y: number; source?: Phaser.GameObjects.GameObject }) => {
      this.createHitSpark(data.x, data.y);
      this.audioManager.playArmorClank();
      this.audioManager.playRunestoneResonance();
      this.cameraSystem?.shake(110, 0.004);
      if (this.lastVigil?.parry(data.source)) {
        this.uiScene?.showPopupMessage('Phản đòn · +15 Thể Lực');
        return;
      }
      if (this.uiScene) {
        this.uiScene.showPopupMessage('🛡️ PHẢN ĐÒN HOÀN HẢO! (+15 Thể Lực) Làm choáng kẻ địch cận chiến!');
      }
      if (this.wildlifeSystem) {
        const parryCfg = BALANCE_CONFIG.combat.parry;
        for (const fk of this.wildlifeSystem.getFallenKnights()) {
          if (fk.active && !fk.isDefeated && Math.hypot(fk.x - data.x, fk.y - data.y) < parryCfg.radius) {
            fk.takeDamage(parryCfg.counterDamage, this.player.x, this.player.y);
            fk.stagger(parryCfg.staggerDurationMs);
          }
        }
        for (const wolf of this.wildlifeSystem.getSkullWolves()) {
          if (wolf.active && !wolf.isDefeated && wolf.wolfState !== 'dissolve' && Math.hypot(wolf.x - data.x, wolf.y - data.y) < parryCfg.radius) {
            wolf.takeDamage(parryCfg.counterDamage, this.player.x, this.player.y);
          }
        }
        for (const dh of this.wildlifeSystem.getDreadHorsemen()) {
          if (dh.active && !dh.isDefeated && dh.horseState !== 'death' && Math.hypot(dh.x - data.x, dh.y - data.y) < parryCfg.horseRadius) {
            dh.takeDamage(parryCfg.counterDamage, this.player.x, this.player.y);
            dh.stagger(parryCfg.staggerDurationMs);
          }
        }
        const hooded = this.wildlifeSystem.getHoodedKnight();
        if (hooded && data.source === hooded && Math.hypot(hooded.x - data.x, hooded.y - data.y) < parryCfg.bossRadius) {
          hooded.takeDamage(parryCfg.bossCounterDamage, true);
        }
      }
    });

    // V1.4 - Bước 9: Lắng nghe hiệu ứng chao đảo ánh sáng đèn lồng khi bị Dơi Sương Mù phục kích
    this.events.on('lantern_flicker', (data?: { duration?: number }) => {
      this.batLanternFlickerTimer = data?.duration || 2500;
    });

    // 5. Thiết lập va chạm vật lý với thế giới & mở rộng giới hạn không gian Vùng Lõi (C4-12-17)
    this.physics.world.setBounds(0, -250, 5000, 1400);
    this.physics.add.collider(this.player, this.worldBuilder.colliderGroup, (_playerObj, obstacleObj) => {
      if (this.player && typeof this.player.applyCornerAssistWith === 'function') {
        this.player.applyCornerAssistWith(obstacleObj as Phaser.Physics.Arcade.Sprite);
      }
    });
    if (this.isContinueMode) {
      this.unstuckPlayerFromColliders();
    }

    // 6. Khởi tạo hệ thống Camera (Chuẩn HD 1280×720 & Zoom 2.2x cho thế giới pixel art, triệt tiêu rách khe tile)
    this.cameras.main.resetFX();
    this.cameras.main.setRoundPixels(false);
    this.cameras.main.setZoom(2.2);
    if (!this.cameraSystem) {
      this.cameraSystem = new CameraSystem(this);
    }
    this.cameraSystem.follow(this.player);
    this.applyCameraBoundsForZone(this.currentZoneId);
    this.cameraSystem.centerOn(this.player.x, this.player.y);

    // 7. Tạo các thực thể NPC làng Bellhollow
    this.spawnNPCs();

    // 8. Khởi tạo các hệ thống G2 & G4 (Đối thoại, Túi đồ, Chế tạo, Nhật ký, Tạm dừng, Ending)
    this.playerState.syncMordricQuestProgress();
    this.dialogueSystem = new DialogueSystem(this);
    this.dialogueSystem.onDialogueStart = () => {
      for (const npc of this.npcs) {
        npc.hideAmbientWhisper(true);
        npc.setNearby(false);
      }
      if (this.player) {
        this.player.beginCinematicInputShield(false);
      }
      if (this.uiScene) {
        this.uiScene.setDialogueActive(true);
      }
    };
    this.dialogueSystem.onDialogueEnd = () => {
      if (this.player) {
        this.player.endCinematicInputShield(450);
      }
      if (this.uiScene) {
        this.uiScene.setDialogueActive(false);
      }
      CampSanctuarySystem.getInstance().onDialogueEnd();
    };
    this.lastVigil = new LastVigil(this, this.playerState, {
      zone: () => this.currentZoneId,
      position: () => {
        const foot = this.player.getFootPosition();
        return [foot.x, foot.y];
      },
      bounds: zone => this.worldBuilder.getZone(zone)?.bounds,
      boxes: zone => this.worldBuilder.getZoneColliders(zone),
      busy: () => this.dialogueSystem.isActive || this.isTransitioning || this.isGameplayInputLocked(),
      message: text => this.uiScene?.showPopupMessage(text),
      hoofbeats: () => this.audioManager.playVigilHoofbeats(),
      dialogue: key => this.dialogueSystem.startDialogue(key),
      changed: () => this.uiScene?.updateQuestTracker(),
      sanctumPortal: returning => void this.crossForgottenSanctum(returning),
      defensePose: () => this.player.isRolling() ? 'roll' : this.player.isParrying() ? 'guard' : 'free',
      hitPlayer: hit => this.hitFromHeadlessWarden(hit),
      battleSave: (name, position) => {
        const { x, y } = position ?? this.player;
        SaveManager.saveGame(name, this.currentZoneId, x, y);
        return SaveManager.buildSaveData(name, this.currentZoneId, x, y);
      },
      savedAfterBattle: () => SaveManager.saveGame('PHIÊN GÁC · HẮC KIẾM ĐÃ HẠ', this.currentZoneId, this.player.x, this.player.y),
      battleCinematic: (beats, finished) => {
        if (!this.uiScene) { finished(); return; }
        this.uiScene.playCinematicDialogue({
          id: 'char006.wdn.battle', leftSpeakerName: 'Lữ khách', leftPortraitKey: PORTRAIT_PILOT_WAYFARER,
          rightSpeakerName: 'Kỵ Sĩ Vô Diện', rightPortraitKey: 'portrait_headless_warden', beats,
          onComplete: () => { this.player.endCinematicInputShield(300); finished(); },
        });
      },
    });
    this.events.once('shutdown', () => {
      if (this.anims) this.anims.globalTimeScale = 1;
      this.lastVigil?.destroy();
      this.lastVigil = undefined;
    });
    this.events.on('dialogue_completed', (completedPayload: any) => {
      this.lastVigil?.dialogueCompleted(completedPayload?.onCompleteFlag);
      if (completedPayload?.onCompleteFlag === 'garth_lantern_rewarded') {
        this.playerState.completeQuestTask('SQ09_BROKEN_LANTERN', 't2');
        this.playerState.completeQuestTask('SQ09_BROKEN_LANTERN', 't3');
        if (this.uiScene) {
          this.uiScene.showPopupMessage('🏮 Garth đã nhận lại kỷ vật người em trai và truyền dạy chiến thuật đối phó Kỵ Binh!');
        }
      } else if (completedPayload?.onCompleteFlag === 'neris_flower_rewarded') {
        if (this.uiScene) {
          this.uiScene.showPopupMessage('🌿 Neris đã nhận Hoa Mạch Rễ và sắc thành công Trà An Thần Thượng Hạng!');
        }
      } else if (completedPayload?.onCompleteFlag === 'talked_to_finn_rumors') {
        this.playerState.setFlag('finn_talked');
        this.playerState.completeQuestTask('SQ05_FINN_INTEL', 't1');
      } else if (completedPayload?.onCompleteFlag === 'finn_sketch_story_heard') {
        this.playerState.unlockLore('lore_finn_village_sketch');
        this.uiScene?.updateQuestTracker();
      } else if (completedPayload?.onCompleteFlag === 'campfire_knight_q3_completed') {
        const wasRevealed = this.playerState.canRevealPlayerIdentity();
        this.playerState.completeQuestTask('SQ08_PURIFY_FALLEN', 't1');
        this.playerState.completeQuestTask('SQ08_PURIFY_FALLEN', 't2');
        this.playerState.completeQuestTask('SQ08_PURIFY_FALLEN', 't3');
        const stageAdvanced = this.promoteToMemoryStage3();
        const justRevealed = !wasRevealed && this.playerState.canRevealPlayerIdentity();
        if (this.uiScene) {
          this.uiScene.redrawStats();
          if (!justRevealed && stageAdvanced && !this.playerState.hasFlag('vaelen_q3_completion_notified')) {
            this.playerState.setFlag('vaelen_q3_completion_notified');
            this.uiScene.showPopupMessage('⚔️ THỨC TỈNH KÝ ỨC: Mảnh ký ức về Quân Huy Đoàn Kỵ Sĩ Hắc Lang đã khép lại!');
          }
        }
      }
    });
    this.inventorySystem = new InventorySystem(this);
    this.endingSystem = new EndingSystem(this);

    // 9. Khởi tạo các hệ thống Kinh Dị & AI của PASS G3
    this.veilSystem = new VeilSystem(this);
    this.echoSystem = new EchoSystem(this);
    this.puzzleSystem = new PuzzleSystem(this);
    this.worldExplorationSystem = new WorldExplorationSystem(this);
    MeliodasProgression.getInstance().syncMaxStatsToPlayerState(false);
    const onEquipmentChangedSync = () => {
      MeliodasProgression.getInstance().syncMaxStatsToPlayerState(false);
    };
    this.playerState.on('equipment_changed', onEquipmentChangedSync);
    const grantExplorationExp = (amount: number, reason: string) => {
      const res = MeliodasProgression.getInstance().awardExp(amount);
      if (res.leveledUp && this.uiScene) {
        this.uiScene.showPopupMessage(`⭐ THĂNG CẤP! Cấp ${res.newLevel} (+5 HP · +3 TL · +2 Công · ${reason})`);
      }
    };
    const onPuzzleSolvedExp = () => grantExplorationExp(75, 'Giải đố');
    const onSecretFoundExp = () => grantExplorationExp(45, 'Khám phá bí mật');
    this.events.on('exploration_puzzle_solved', onPuzzleSolvedExp);
    this.events.on('secret_area_discovered', onSecretFoundExp);
    this.events.on('show_toast', (msg: string) => {
      if (this.uiScene && msg) this.uiScene.showPopupMessage(msg);
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.playerState.off('equipment_changed', onEquipmentChangedSync);
      this.events.off('exploration_puzzle_solved', onPuzzleSolvedExp);
      this.events.off('secret_area_discovered', onSecretFoundExp);
      this.events.off('show_toast');
      this.worldExplorationSystem?.destroy();
      this.worldExplorationSystem = undefined;
    });

    // Khởi tạo thực thể The Listener (Kẻ Lắng Nghe) tại khu rừng The Crooked Path
    this.spawnTheListener();

    // 10. Khởi động UIScene pixel sắc nét (Overlay)
    this.uiScene = this.scene.get('UIScene') as UIScene;
    const syncInitialMiniMap = () => this.syncMiniMapZone(this.currentZoneId);
    this.uiScene.events.once(Phaser.Scenes.Events.CREATE, syncInitialMiniMap);
    this.scene.launch('UIScene');
    this.dialogueSystem.setView(this.uiScene);
    // GATE 3C: Kết nối UIScene (Zoom 1.0) cho EndingSystem
    this.endingSystem.setUIScene(this.uiScene);

    // GATE 1B: Kết nối CraftingModal & JournalModal từ UIScene ở Zoom 1.0 cố định
    this.craftingModal = this.uiScene.getCraftingModal();
    this.journalModal = this.uiScene.getJournalModal();
    this.craftingModal.onOpen = () => {
      if (this.player) {
        this.player.resetAllInputState();
      }
      this.uiScene.handleModalOpened();
    };
    this.craftingModal.onClose = () => {
      if (this.player) {
        this.player.resetAllInputState();
      }
      this.uiScene.handleModalClosed();
    };
    this.journalModal.onOpen = () => {
      if (this.player) {
        this.player.resetAllInputState();
      }
      this.uiScene.handleModalOpened();
    };
    this.journalModal.onClose = () => {
      if (this.player) {
        this.player.resetAllInputState();
      }
      this.uiScene.handleModalClosed();
    };

    // GATE 1C: Khởi tạo PauseModal trên UIScene ở Zoom 1.0 cố định
    this.pauseModal = new PauseModal(this.uiScene, {
      onResume: () => {},
      onSaveManual: (onLocalSave) => this.handleSaveManual(onLocalSave),
      onReloadCheckpoint: () => this.handleReloadCheckpoint(),
      onEmergencyUnstuck: () => this.emergencyUnstuckPlayer()
    });
    this.pauseModal.onOpen = () => {
      if (this.player) {
        this.player.resetAllInputState();
      }
      this.audioManager.setHeartbeatActive(false);
      this.uiScene.handleModalOpened();
    };
    this.pauseModal.onClose = () => {
      if (this.player) {
        this.player.resetAllInputState();
      }
      this.uiScene.handleModalClosed();
    };
    this.uiScene.pauseModal = this.pauseModal;

    // C4-13-03: Khởi tạo GameOverModal trên UIScene ở Zoom 1.0 cố định
    this.gameOverModal = new GameOverModal(this.uiScene, {
      onLoadCheckpoint: () => this.handleLoadCheckpoint(),
      onRestart: () => this.handleRestartGame(),
      onMainMenu: () => this.handleReturnToMainMenu()
    });
    this.gameOverModal.onOpen = () => {
      if (this.player) {
        this.player.resetAllInputState();
      }
      this.audioManager.setHeartbeatActive(false);
      this.audioManager.setSanityDucking(false);
      this.uiScene.handleModalOpened();
    };
    this.gameOverModal.onClose = () => {
      if (this.player) {
        this.player.resetAllInputState();
      }
      this.uiScene.handleModalClosed();
    };
    this.uiScene.gameOverModal = this.gameOverModal;

    // C4-13-03 / V15-27: Lắng nghe sự kiện cạn kiệt sinh lực từ SurvivalSystem (lưu handler để gỡ khi shutdown)
    this.onHealthDepletedHandler = () => {
      this.triggerPlayerDeath('Sinh lực đã cạn kiệt trong màn sương mù u tối...');
    };
    this.playerState.on('player_health_depleted', this.onHealthDepletedHandler);

    // F4 is a read-only overlay in private QA builds, independent of F9.
    if (QA_BUILD) {
      this.debugOverlay = new DebugOverlay(this, this.player, this.uiScene, this.worldBuilder);
    }
    // V1.5 (BƯỚC V15-04 / V15-29): Chế độ Kiểm tra Kỹ thuật Hitbox & Performance Profiler (Phím F9)
    // Tách biệt hoàn toàn khỏi giao diện người chơi thường, mặc định TẮT hoàn toàn (false)
    if (devManager.canToggleWithSimpleF9()) {
      this.hitboxInspector = new HitboxDebugInspector(this, this.player, this.uiScene);
      this.devPanel = new DevPanelOverlay(devManager);
      this.devPanel.layerHandler = (layer, enabled) => this.hitboxInspector?.setLayerOptions({ [layer]: enabled });
      this.devPanel.getBugInfo = () => this.hitboxInspector?.getBugInfo() ?? '';
      this.devPanel.getProfilerInfo = () => this.hitboxInspector?.getProfilerInfo() ?? '';
    }

    this.devModeKeyHandler = (event: KeyboardEvent) => {
      if (event.repeat || (event.code !== 'F9' && event.code !== 'F10')) return;
      const editable = event.target instanceof Element && event.target.closest('input,select,textarea,[contenteditable]');
      if (event.code === 'F10') {
        if (!editable && !event.isComposing && this.hitboxInspector?.isDebugEnabled() && !this.uiScene?.isAnyModalOpen) {
          event.preventDefault();
          this.hitboxInspector.toggleBenchmark();
        }
        return;
      }
      const forceOff = event.ctrlKey && event.shiftKey;
      if (!forceOff && (editable || event.isComposing || !devManager.canToggleWithSimpleF9())) return;
      event.preventDefault();
      devManager.setEnabled(forceOff ? false : !devManager.isEnabled);
      this.syncDeveloperModeUI();
    };
    window.addEventListener('keydown', this.devModeKeyHandler, true);
    const disposeDevInput = () => {
      window.removeEventListener('keydown', this.devModeKeyHandler, true);
      this.events.off('shutdown', disposeDevInput);
      this.events.off('destroy', disposeDevInput);
      devManager.setEnabled(false);
      this.devPanel?.destroy();
    };
    this.events.once('shutdown', disposeDevInput);
    this.events.once('destroy', disposeDevInput);
    this.isDebugBoxesVisible = false;
    this.devManagerState = false;
    if (this.input && this.input.keyboard) {
      this.f8Key = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.F8);
      this.input.keyboard.addCapture([Phaser.Input.Keyboard.KeyCodes.F8]);
    }
    if (this.physics && this.physics.world) {
      this.physics.world.drawDebug = false;
      if (this.physics.world.debugGraphic) {
        this.physics.world.debugGraphic.clear();
        this.physics.world.debugGraphic.setVisible(false);
      }
    }

    // 12. Tạo lớp phủ Sương Mù Động (Dynamic Fog of War) & Đom Đóm Lập Lòe (PASS T17)
    this.setupFogOfWar();
    this.setupFireflies();

    // 13. Khởi tạo hệ thống Âm thanh Khí quyển (C4-12-15)
    this.audioManager = AudioManager.getInstance();
    this.audioManager.setAmbienceZone(this.currentZoneId);
    this.playerState.setCurrentZone(this.currentZoneId);
    this.applyCameraBoundsForZone(this.currentZoneId);

    // 14. Khởi tạo Hệ thống Nông trại Thảo dược Sanctuary Farm (C4-12-16)
    this.farmingSystem = new FarmingSystem(this);

    // 15. Khởi tạo các hệ thống V1.4: Thời Gian, Thời Tiết, Trại Làng & Hệ Sinh Thái
    this.campSystem = CampSystem.getInstance();
    const savedDay = (this.playerState as any).rawSaveData?.dayNumber ?? (this.continueSaveData as any)?.dayCount ?? 1;
    const savedTime = (this.playerState as any).rawSaveData?.timeOfDay ?? (this.continueSaveData as any)?.timeOfDay ?? 0;
    this.timeSystem = new TimeSystem(savedDay, savedTime);
    const listenerPhase = this.timeSystem.getCurrentPhase();
    this.listenerMonster?.setTimePhase(listenerPhase);
    if (listenerPhase !== 'NIGHT') {
      const flags = this.getListenerDaylightFlags();
      const ambushUsed = this.playerState.hasFlag(flags.ambush);
      if (ambushUsed || this.playerState.hasFlag(flags.scare)) {
        this.listenerMonster?.retreatInDaylight(ambushUsed, false);
      }
    }

    // V1.5 - BƯỚC V15-07: Lắng nghe chuyển giao chu kỳ Ngày / Đêm và kích hoạt cảnh báo đêm xuống
    this.timeSystem.on('phase_changed', (evt: any) => {
      const newPhase = evt && evt.to ? evt.to : 'DAY';
      if (this.listenerMonster) {
        this.listenerMonster.setTimePhase(newPhase);
      }
      if (newPhase === 'NIGHT') {
        // Tín hiệu cảnh báo công bằng khi đêm xuống: Chuông nứt ngân trầm + tiếng sói hú xa xăm
        this.audioManager.playNightfallWarningSound();
        if (this.uiScene) {
          this.uiScene.showPopupMessage('🌙 ĐÊM SƯƠNG BUÔNG XUỐNG! Tiếng sói hú xa xăm... Kẻ Lắng Nghe và bầy quái vật bước vào trạng thái Săn Đêm!');
        }
        this.cameraSystem?.shake(350, 0.0025);
        if (this.listenerMonster) {
          this.listenerMonster.onNightfall();
        }
      }
    });

    this.weatherSystem = new WeatherSystem();
    this.rainGfx = this.add.graphics();
    this.rainGfx.setScrollFactor(0);
    this.rainGfx.setDepth(5010);
    this.interactionOutlineGfx = this.add.graphics();
    this.interactionOutlineGfx.setDepth(999);
    const defKey = this.textures.exists('satyr_spritesheet') ? 'satyr_spritesheet' : '__DEFAULT';
    this.interactionGlowSprite = this.add.sprite(0, 0, defKey);
    this.interactionGlowSprite.setVisible(false);
    this.wildlifeSystem = new WildlifeSystem(this);
    this.wildlifeSystem.switchZone(this.currentZoneId);
    this.triggerCreatureObservationsForZone(this.currentZoneId);
    if (this.audioManager) {
      this.audioManager.preloadZoneAudio(this.currentZoneId);
    }
    this.prefetchMireWardenAssets();
    this.scheduleDeferredGameplayStreaming();
    this.worldEventSystem = new WorldEventSystem(this);

    // Lắng nghe sự kiện đàn quạ giật mình bay lên đánh động The Listener
    this.events.on('wildlife_spooked', (evt: WildlifeSpookEvent) => {
      this.playerState.observeCreature('crow');
      if (this.listenerMonster && this.listenerMonster.ai) {
        this.listenerMonster.ai.triggerSoundAlert(evt.x, evt.y, 0.75);
      }
    });

    // V1.4 - P8-08: Lắng nghe sự kiện hạ gục Sói Xương (Skull Wolf)
    this.events.on('skull_wolf_defeated', () => {
      if (this.uiScene) {
        this.uiScene.showPopupMessage('🦴 Sói Xương tan biến thành tro tàn! Nhận được Nanh Xương Cổ!');
      }
    });

    // V1.4 - P8-09: Lắng nghe các sự kiện Quái Vật Bóng Tối (Shadow Monsters)
    this.events.on('shadow_crow_alarm', () => {
      if (this.uiScene) {
        this.uiScene.showPopupMessage('⚠️ Tiếng Quạ Bóng Tối rít xé gió! Kẻ Lắng Nghe đang hướng về đây!');
      }
    });
    this.events.on('shadow_crow_defeated', () => {
      if (this.uiScene) {
        this.uiScene.showPopupMessage('💀 Quạ Bóng Tối đã bị đánh rơi!');
      }
    });
    this.events.on('shadow_eyes_drain', () => {
      if (this.uiScene) {
        this.uiScene.showPopupMessage('👁️ Cặp mắt trong sương rút cạn Tinh Thần! Bật Hào Quang [F] ngay!');
      }
    });
    this.events.on('shadow_eyes_vanished', () => {
      if (this.uiScene) {
        this.uiScene.showPopupMessage('✨ Hào quang sáng đã xua tan Bóng Mắt Sương Mù!');
      }
    });
    this.events.on('behemoth_slam_warning', () => {
      this.cameraSystem.shake(250, 0.015);
      if (this.uiScene) {
        this.uiScene.showPopupMessage('⚠️ MẶT ĐẤT CHẤN ĐỘNG! Trùm Bóng Tối đang chuẩn bị đập đất!');
      }
    });
    this.events.on('shadow_behemoth_defeated', () => {
      if (this.uiScene) {
        this.uiScene.showPopupMessage('👑 TRÙM BÓNG TỐI ĐÃ BỊ HẠ GỤC! Nhận được Mảnh Tinh Chất Bóng Tối!');
      }
    });

    // V1.4 - P8-10: Lắng nghe các sự kiện Nhóm Hiệp Sĩ Tà Ác (Evil Knights Faction)
    this.events.on('mordric_court_blocked', (stage: string) => {
      this.uiScene?.showPopupMessage(stage === 'white_watch'
        ? 'Quay về phía tây theo đường đá để vượt qua trạm gác Hiệp sĩ Trắng.'
        : 'Vượt qua Kỵ Binh và Hiệp sĩ Đỏ ở lối đá phía tây sân.');
    });
    this.events.on('mordric_court_reinforcement', (species: Array<'mordric_red_knight' | 'mordric_rider'>, hp: number) => {
      const names = species.map(kind => kind === 'mordric_rider' ? 'Kỵ Binh Hắc Ám' : 'Hiệp sĩ Đỏ').join(' và ');
      this.uiScene?.showPopupMessage(`Mordric còn ${hp} HP. ${names} tiến vào sân!`);
    });
    this.events.on('mordric_approach_dialogue', (key: string) => this.dialogueSystem.startDialogue(key));
    this.events.on('fallen_knight_defeated', (data?: { role?: 'white' | 'red' | 'guard' }) => {
      const names = { white: 'Hiệp sĩ Trắng', red: 'Hiệp sĩ Đỏ', guard: 'Hộ vệ Mordric' };
      const name = data?.role ? names[data.role] : 'Hiệp sĩ Sa Ngã';
      this.uiScene?.showPopupMessage(`⚔ ${name} đã gục ngã! Thu được Gỗ Khô!`);
    });
    this.events.on('dread_horseman_defeated', () => {
      if (this.uiScene) {
        this.uiScene.showPopupMessage('🐎 Kỵ Binh Hắc Ám đã bị đánh bại! Thu được Đá Lửa!');
      }
    });
    this.events.on('hooded_knight_powerup_start', ({ braced }: { braced: boolean }) => {
      this.uiScene?.showPopupMessage(braced
        ? 'Mordric ghì kiếm. Dùng Vòng Sáng [F] hoặc trọng kích để phá thế.'
        : 'Mordric đang tụ tà khí. Áp sát bật Vòng Sáng Hộ Tâm [F] để phá chiêu!');
    });
    this.events.on('hooded_knight_interrupted', () => {
      this.cameraSystem.shake(180, 0.01);
      if (this.uiScene) {
        this.uiScene.showPopupMessage('⚡ ĐÃ PHÁ CHIÊU! Kỵ Sĩ Trùm Mũ bị Choáng Váng (Stagger), nhận x2 sát thương!');
      }
    });
    this.events.on('hooded_knight_farewell', (position: { x: number; y: number; flipX: boolean }) => {
      this.spawnMordricNPC(position);
      this.uiScene?.showPopupMessage('Đã nhận Huy Hiệu Hiệp Sĩ Tha Hóa.');
    });

    // Lắng nghe các Sự Kiện Thế Giới (World Events)
    this.events.on('world_event_triggered', (evt: any) => {
      if (this.uiScene && evt && evt.message) {
        this.uiScene.showPopupMessage(evt.message);
      }
      if (evt && evt.type === 'event_crow_alarm' && this.listenerMonster && this.listenerMonster.ai) {
        const alertX = this.player.x + (Math.random() > 0.5 ? 240 : -240);
        const alertY = this.player.y + (Math.random() > 0.5 ? 180 : -180);
        this.listenerMonster.ai.triggerSoundAlert(alertX, alertY, 0.65);
      }
    });

    // Lắng nghe thông báo nhiệm vụ & sinh tồn từ PlayerState và Quickbar UIScene
    const onQ03ResourcesReady = () => {
      if (this.uiScene && this.playerState.getStoryQuestId() === 'Q03_PREPARE_RESOURCES') {
        this.uiScene.showPopupMessage('✔ Đã đủ Gỗ Khô & Nhựa Cây! Nhấn [I] hoặc đến Bàn Chế Tạo để pha Dầu Đèn.');
      }
    };
    const onLanternEmpty = () => {
      if (this.uiScene) {
        this.uiScene.showPopupMessage('Thể lực cạn kiệt, hào quang ấm áp vụt tắt!');
      }
    };
    const onLanternExhausted = () => {
      if (this.uiScene) {
        this.uiScene.showPopupMessage('Thể lực cạn kiệt, hào quang ấm áp vụt tắt!');
      }
    };
    const onUIToggleLantern = () => {
      if (this.isGameplayInputLocked()) return;
      this.player.toggleLantern();
      if (this.uiScene) {
        this.uiScene.selectQuickSlot(4); // this.uiScene.selectQuickSlot(3)
      }
    };
    const onUIThrowLure = () => {
      if (this.isGameplayInputLocked()) return;
      this.tryThrowNoiseLure();
      if (this.uiScene) {
        this.uiScene.selectQuickSlot(3); // this.uiScene.selectQuickSlot(2)
      }
    };

    this.playerState.on('q03_resources_ready', onQ03ResourcesReady);
    this.playerState.on('lantern_empty', onLanternEmpty);
    this.playerState.on('lantern_exhausted', onLanternExhausted);
    this.uiScene.events.on('ui_toggle_lantern', onUIToggleLantern);
    this.uiScene.events.on('ui_throw_lure', onUIThrowLure);

    // Dọn dẹp âm thanh, thực thể, đồ họa & listener khi tắt scene (C4-13-09)
    this.events.once('shutdown', () => {
      // HW-FIX-21: Gỡ listener contextmenu trên canvas khi GameScene shutdown
      if (this.game && this.game.canvas && this.onContextMenu) {
        this.game.canvas.removeEventListener('contextmenu', this.onContextMenu);
        this.onContextMenu = null;
      }
      this.audioManager.stopIntroBell();
      this.audioManager.cleanupAudioLoops();
      this.audioManager.setHeartbeatActive(false);
      this.audioManager.stopAmbience();
      this.audioManager.stopBGM(0.15);
      if (this.farmingSystem) {
        this.farmingSystem.destroy();
      }
      if (this.worldBuilder) {
        this.worldBuilder.destroy();
      }
      if (this.veilSystem) {
        this.veilSystem.destroy();
      }
      if (this.npcCollider) {
        this.npcCollider.destroy();
        this.npcCollider = undefined;
      }
      for (const npc of this.npcs) {
        npc.destroy();
      }
      this.npcs = [];
      if (this.listenerMonster) {
        this.listenerMonster.destroy();
      }
      if (this.player) {
        this.player.destroy();
      }
      if (this.fireflyGfx) {
        this.fireflyGfx.destroy();
      }
      if (this.lanternGlowGfx) {
        this.lanternGlowGfx.destroy();
      }
      if (this.lanternGlowImage) {
        this.lanternGlowImage.destroy();
      }
      if (this.fogOfWarLayer) {
        this.fogOfWarLayer.destroy();
        this.fogOfWarLayer = undefined as any;
      }
      if (this.cachedLightMaskImage) {
        this.cachedLightMaskImage.destroy();
        this.cachedLightMaskImage = undefined as any;
      }
      if (this.cachedDarkPocketImage) {
        this.cachedDarkPocketImage.destroy();
        this.cachedDarkPocketImage = undefined;
      }
      if (this.horrorVignetteImage) {
        this.horrorVignetteImage.destroy();
        this.horrorVignetteImage = undefined;
      }
      if (this.moonlightShaftsImage) {
        this.moonlightShaftsImage.destroy();
        this.moonlightShaftsImage = undefined;
      }
      if (this.pauseModal) {
        this.pauseModal = undefined as any;
      }
      if (this.gameOverModal) {
        this.gameOverModal = undefined as any;
      }
      this.craftingModal = undefined as any;
      this.journalModal = undefined as any;
      if (this.timeSystem) {
        this.timeSystem.destroy();
      }
      if (this.weatherSystem) {
        this.weatherSystem.destroy();
      }
      if (this.wildlifeSystem) {
        this.wildlifeSystem.destroy();
      }
      if (this.mireWardenBoss) {
        this.mireWardenBoss.destroy();
        this.mireWardenBoss = null;
      }
      this.isBossFightActive = false;
      this.bossResonanceTimer = 0;
      this.bossContactCooldownTimer = 0;
      if (this.bossArenaBarrier) {
        this.bossArenaBarrier.destroy();
        this.bossArenaBarrier = null;
      }
      for (const echo of this.bossArenaEchoes) {
        echo.destroy();
      }
      this.bossArenaEchoes = [];
      for (const p of this.runePillarTargets) {
        p.graphics?.destroy();
      }
      this.runePillarTargets = [];
      for (const b of this.brazierTargets) {
        b.graphics?.destroy();
      }
      this.brazierTargets = [];
      BossEncounterSystem.getInstance().reset();
      if (this.worldEventSystem) {
        this.worldEventSystem.destroy();
      }
      if (this.rainGfx) {
        this.rainGfx.destroy();
      }
      if (this.interactionOutlineGfx) {
        this.interactionOutlineGfx.destroy();
        this.interactionOutlineGfx = undefined as any;
      }
      if (this.interactionGlowSprite) {
        this.interactionGlowSprite.destroy();
        this.interactionGlowSprite = undefined as any;
      }
      if (this.f8Key) {
        this.input?.keyboard?.removeKey(Phaser.Input.Keyboard.KeyCodes.F8);
        this.f8Key = undefined as any;
      }
      if (this.onHealthDepletedHandler) {
        this.playerState.off('player_health_depleted', this.onHealthDepletedHandler);
        this.onHealthDepletedHandler = undefined;
      }
      if (this.hitboxInspector) {
        this.hitboxInspector.destroy();
        this.hitboxInspector = undefined;
      }
      this.devPanel?.hide();
      if (this.debugOverlay) {
        this.debugOverlay.destroy();
        this.debugOverlay = undefined;
      }
      this.tweens.killAll();
      this.time.removeAllEvents();
      this.playerState.off('q03_resources_ready', onQ03ResourcesReady);
      this.playerState.off('lantern_empty', onLanternEmpty);
      this.playerState.off('lantern_exhausted', onLanternExhausted);
      if (this.keyESC) this.keyESC.removeAllListeners();
      if (this.keyM) this.keyM.removeAllListeners();
      if (this.keyN) this.keyN.removeAllListeners();
      if (this.keyQ) this.keyQ.removeAllListeners();
      if (this.key3) this.key3.removeAllListeners();
      for (const flare of this.plantedFlares) {
        if (flare.torchGfx) flare.torchGfx.destroy();
        if (flare.flameGfx) flare.flameGfx.destroy();
        if (flare.glowGfx) flare.glowGfx.destroy();
      }
      this.plantedFlares = [];
      if (this.uiScene && this.uiScene.events) {
        this.uiScene.events.off(Phaser.Scenes.Events.CREATE, syncInitialMiniMap);
        this.uiScene.events.off('ui_toggle_lantern', onUIToggleLantern);
        this.uiScene.events.off('ui_throw_lure', onUIThrowLure);
      }
      // HW-H4-05: Gỡ các listener sự kiện gameplay tự đăng ký trên scene.events khi restart/load checkpoint
      const customSceneEvents = [
        'lantern_flicker',
        'wildlife_spooked',
        'skull_wolf_defeated',
        'shadow_crow_alarm',
        'shadow_crow_defeated',
        'shadow_eyes_drain',
        'shadow_eyes_vanished',
        'behemoth_slam_warning',
        'shadow_behemoth_defeated',
        'mordric_court_blocked',
        'mordric_court_reinforcement',
        'mordric_approach_dialogue',
        'fallen_knight_defeated',
        'dread_horseman_defeated',
        'hooded_knight_powerup_start',
        'hooded_knight_interrupted',
        'hooded_knight_farewell',
        'world_event_triggered',
        'dialogue_completed',
        'dialogue_cancelled',
        'memory_awakening_stage_changed',
      ];
      for (const ev of customSceneEvents) {
        this.events.removeAllListeners(ev);
      }
    });

    // Cài đặt các phím tắt
    if (this.input && this.input.keyboard) {
      this.keyQ = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.Q);
      this.key3 = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.THREE);
      this.key3.on('down', () => this.tryPlantResinFlare());

      // V15-59: Phím ENTER kích hoạt Chơi Hành Trình Mới khi đang ở màn hình kết thúc
      const keyEnter = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER);
      keyEnter.on('down', () => {
        if (this.endingSystem && this.endingSystem.isEndingActive && this.endingSystem.canStartNewJourney()) {
          this.endingSystem.startNewJourney();
        }
      });
      // BUG-036: Phím ESC, M, N được quản lý tập trung và duy nhất tại UIScene (tránh duplicate listeners)
    }

    // C4-12-24: Khôi phục trạng thái hoàn thành Câu Đố Ba Cột Đá nếu cờ đã lưu
    if (this.playerState.hasFlag('mire_pillars_solved')) {
      this.puzzleSystem.isMirePuzzleSolved = true;
      this.worldBuilder.triggerRunePuzzleSolvedCelebration();
    }

    // C4-12-29: Cập nhật culling ngay khi khởi tạo xong thế giới
    this.worldBuilder.updateCameraCulling(this.cameras.main);
    this.updateEntityCameraCulling();

    // 14. Xử lý mở đầu Act 0 hoặc hiển thị tiếp tục
    // V152-00: Đảm bảo camera chính luôn được resetFX và fadeIn rõ ràng sau khi khởi tạo xong, không bao giờ kẹt lớp phủ đen
    this.cameras.main.resetFX();
    this.cameras.main.fadeIn(450, 0, 0, 0);

    if (this.pendingNarrativePilot) {
      this.pendingNarrativePilot = false;
      this.time.delayedCall(260, () => this.playNarrativePilot001());
    } else if (this.isAct0IntroPending) {
      this.startAct0Intro();
    } else {
      this.time.delayedCall(500, () => {
        if (this.uiScene) {
          const zone = this.worldBuilder.getActiveZone();
          this.lastZoneBannerTime = performance.now();
          this.lastBannerZoneId = zone.id;
          this.uiScene.showZoneBanner(zone.atmosphere);
          this.uiScene.showPopupMessage('▶ Đã tiếp tục chuyến hành trình!');
        }
      });
    }
  }

  private handleESCPress(): void {
    if (this.uiScene) {
      this.uiScene.handleESC();
      return;
    }
    if (this.isGameOverPending || (this.gameOverModal && this.gameOverModal.isOpen) || (this.player && this.player.isDead())) {
      return;
    }
    const now = performance.now();
    if (now - this.lastESCTime < 200) return;
    this.lastESCTime = now;

    if (this.endingSystem && this.endingSystem.isEndingActive) {
      if (this.endingSystem.canReturnToMenu()) {
        this.endingSystem.returnToMainMenu();
      }
      return;
    }

    if (this.pauseModal) {
      this.pauseModal.toggle();
    }
  }

  private handleMutePress(): void {
    const now = performance.now();
    if (now - this.lastMuteTime < 200) return;
    this.lastMuteTime = now;

    const muted = SettingsManager.getInstance().toggleMute();
    if (this.uiScene) {
      this.uiScene.showPopupMessage(muted ? '🔇 Đã tắt toàn bộ âm thanh [Phím M]' : '🔊 Đã bật âm thanh [Phím M]');
    }
  }

  public captureCurrentSaveState(checkpointName?: string): SaveData {
    const retry = this.lastVigil?.checkpoint();
    if (retry) return retry;
    const zone = this.worldBuilder ? this.worldBuilder.getActiveZone() : null;
    const zoneName = zone ? zone.atmosphere.titleVietnamese : this.currentZoneId;
    const cpName = checkpointName || `TIẾN TRÌNH (${zoneName})`;
    const px = this.player ? this.player.x : 800;
    const py = this.player ? this.player.y : 700;
    return SaveManager.buildSaveData(cpName, this.currentZoneId, px, py);
  }

  public scheduleDebouncedCloudSave(): void {
    if (!this.player || this.player.isDead() || this.isGameOverPending || isPilotPreviewSession()) return;
    scheduleDebouncedSave(this.captureCurrentSaveState());
  }

  private handleSaveManual(onLocalSave?: (saved: boolean) => void): boolean {
    if (this.lastVigil?.checkpoint()) {
      this.uiScene?.showPopupMessage('Phiên gác đang diễn ra. Continue dùng mốc an toàn gần nhất của phiên gác.');
      return false;
    }
    const zone = this.worldBuilder.getActiveZone();
    const zoneName = zone ? zone.atmosphere.titleVietnamese : this.currentZoneId;
    return SaveManager.saveGame(`LƯU THỦ CÔNG (${zoneName})`, this.currentZoneId, this.player.x, this.player.y, onLocalSave);
  }

  private isGameplayInputLocked(): boolean {
    return Boolean(
      (this.player && this.player.isDead()) ||
      this.isTransitioning ||
      this.isGameOverPending ||
      (this.gameOverModal && this.gameOverModal.isOpen) ||
      (this.pauseModal && this.pauseModal.isOpen) ||
      (this.endingSystem && this.endingSystem.isEndingActive) ||
      (this.dialogueSystem && this.dialogueSystem.isActive) ||
      (this.craftingModal && this.craftingModal.isOpen) ||
      (this.journalModal && this.journalModal.isOpen) ||
      this.isCinematicPilotActive ||
      Boolean(this.uiScene?.cinematicPilot?.isActive?.()) ||
      (this.uiScene && this.uiScene.isAnyModalOpen)
    );
  }

  /**
   * HW-PHASER-DEV-03 CINEMATIC PILOT — HW-NARRATIVE-001 ("A PLACE TO RETURN — NƠI ĐỂ TRỞ VỀ")
   * Diễn ra trực tiếp tại Làng Bellhollow bên ánh lửa trung tâm, giữ nguyên bản đồ gameplay và Canon hiện hành.
   */
  public playNarrativePilot001(): void {
    if (this.isCinematicPilotActive || !this.uiScene || !this.player) return;
    this.isCinematicPilotActive = true;

    this.worldBuilder.ensureZoneRendered('bellhollow');
    this.worldBuilder.setActiveZone('bellhollow');
    this.currentZoneId = 'bellhollow';
    this.applyCameraBoundsForZone('bellhollow');
    this.audioManager.setAmbienceZone('bellhollow');

    // Đặt nhân vật tại khoảng sân đá ấm bên ánh lửa trung tâm Bellhollow (860, 310)
    this.wasInSanctuary = true;
    this.act0TutorialDone = true;
    const hearthX = 860;
    const hearthY = 310;
    this.player.beginCinematicInputShield();
    this.player.setPosition(hearthX - 38, hearthY + 10);
    if (this.player.body) (this.player.body as Phaser.Physics.Arcade.Body).reset(hearthX - 38, hearthY + 10);
    this.player.setVelocity(0, 0);
    this.player.setFacing('right');
    if (this.player.isWeaponDrawn()) {
      (this.player as any)._isWeaponDrawn = false;
    }
    this.player.playIdle();

    for (const npc of this.npcs) {
      npc.setCinematicSuppressed(true);
    }
    const eddaNpc = this.npcs.find((n) => n.spec.id === 'npc_edda');
    const eddaOrig = eddaNpc ? { x: eddaNpc.x, y: eddaNpc.y, flipX: eddaNpc.npcSprite?.flipX ?? false } : null;
    if (eddaNpc) {
      eddaNpc.setPosition(hearthX + 38, hearthY + 10);
      eddaNpc.npcSprite?.setFlipX(true); // Quay mặt nhìn Kỵ sĩ lữ hành bên kia ánh lửa
    }

    const cam = this.cameras.main;
    cam.stopFollow();
    cam.pan(hearthX, hearthY + 24, 700, 'Sine.easeInOut', true);
    cam.zoomTo(2.42, 800, 'Sine.easeInOut', true);
    this.worldBuilder.updateCameraCulling(cam);
    this.updateEntityCameraCulling();

    this.uiScene.playCinematicDialogue({
      ...HW_NARRATIVE_001_PILOT_CONFIG,
      onBeatChange: (_index, beat) => {
        if (eddaNpc?.npcSprite && beat.eddaLookEast !== undefined) {
          eddaNpc.npcSprite.setFlipX(!beat.eddaLookEast);
        }
      },
      onComplete: (wasSkipped) => {
        for (const npc of this.npcs) {
          npc.setCinematicSuppressed(false);
        }
        if (eddaNpc && eddaOrig) {
          eddaNpc.setPosition(eddaOrig.x, eddaOrig.y);
          eddaNpc.npcSprite?.setFlipX(eddaOrig.flipX);
        }
        cam.zoomTo(2.2, 420, 'Sine.easeOut', true);
        this.cameraSystem.follow(this.player);
        this.lastModalCloseTime = Date.now();
        this.player.endCinematicInputShield(650);
        this.player.playIdle();
        this.isCinematicPilotActive = false;
        this.worldBuilder.updateCameraCulling(cam);
        this.playerState.setStoryFlag('narrative_seen:hw_narrative_001');
        this.playerState.promoteNpcBond('npc_edda', 2);
        this.playerState.unlockLore('lore_bellhollow_return_promise');
        if (this.uiScene) {
          this.uiScene.showPopupMessage(
            wasSkipped
              ? '🕊️ Đã bỏ qua cảnh hội thoại. Chào mừng trở lại Làng Bellhollow.'
              : '🔥 Khoảnh khắc bên ánh lửa Bellhollow khép lại êm đềm.'
          );
        }
      },
    });
  }

  /**
   * M4 — HW-NARRATIVE-002 ("Bên Tro Tàn Lời Thề"):
   * Cảnh Type B tập trung camera bên Sir Vaelen tại Trạm Lửa Rừng Tĩnh Lặng (tôn trọng thiếu portrait high-res).
   */
  public playNarrative002Ember(): void {
    if (this.isCinematicPilotActive || this.dialogueSystem.isActive || this.uiScene?.isAnyModalOpen) return;
    this.playerState.setStoryFlag('narrative_seen:hw_narrative_002');
    const cam = this.cameras.main;
    cam.stopFollow();
    cam.pan(1455, 710, 480, 'Sine.easeInOut', true);
    CampSanctuarySystem.getInstance().onDialogueStart(this.player?.x);
    this.player?.resetAllInputState();
    for (const npc of this.npcs) {
      npc.setCinematicSuppressed(true);
    }
    this.dialogueSystem.startDialogue('hw_narrative_002_comrade_ember');
    this.playerState.unlockLore('lore_vaelen_quiet_ember');
    this.playerState.promoteNpcBond('npc_campfire_knight', 3);
    const cleanupNarrative002Focus = () => {
      this.events.off('dialogue_completed', cleanupNarrative002Focus);
      this.events.off('dialogue_cancelled', cleanupNarrative002Focus);
      for (const npc of this.npcs) {
        npc.setCinematicSuppressed(false);
      }
      if (this.player) {
        this.cameraSystem.follow(this.player);
      }
    };
    this.events.on('dialogue_completed', cleanupNarrative002Focus);
    this.events.on('dialogue_cancelled', cleanupNarrative002Focus);
  }

  /**
   * M4 — HW-NARRATIVE-003 ("Trước Giờ Ngân Chuông"):
   * Cảnh Type C chuẩn PILOT-R3 bên ánh lửa Bellhollow trước khi gắn Lưỡi Chuông Đồng (bảo toàn Identity Reveal Gate).
   */
  public playNarrative003BeforeToll(): void {
    if (this.isCinematicPilotActive || !this.uiScene || !this.player || this.dialogueSystem.isActive) return;
    this.isCinematicPilotActive = true;
    this.playerState.setStoryFlag('narrative_seen:hw_narrative_003');

    this.worldBuilder.ensureZoneRendered('bellhollow');
    this.worldBuilder.setActiveZone('bellhollow');
    this.currentZoneId = 'bellhollow';
    this.applyCameraBoundsForZone('bellhollow');

    const hearthX = 860;
    const hearthY = 310;
    this.player.beginCinematicInputShield();
    this.player.setPosition(hearthX - 38, hearthY + 10);
    if (this.player.body) (this.player.body as Phaser.Physics.Arcade.Body).reset(hearthX - 38, hearthY + 10);
    this.player.setVelocity(0, 0);
    this.player.setFacing('right');
    this.player.playIdle();

    for (const npc of this.npcs) {
      npc.setCinematicSuppressed(true);
    }
    const eddaNpc = this.npcs.find((n) => n.spec.id === 'npc_edda');
    const eddaOrig = eddaNpc ? { x: eddaNpc.x, y: eddaNpc.y, flipX: eddaNpc.npcSprite?.flipX ?? false } : null;
    if (eddaNpc) {
      eddaNpc.setPosition(hearthX + 38, hearthY + 10);
      eddaNpc.npcSprite?.setFlipX(true);
    }

    const cam = this.cameras.main;
    cam.stopFollow();
    cam.pan(hearthX, hearthY + 24, 680, 'Sine.easeInOut', true);
    cam.zoomTo(2.42, 760, 'Sine.easeInOut', true);

    const cfg = buildNarrative003Config(this.playerState.canRevealPlayerIdentity());
    this.uiScene.playCinematicDialogue({
      ...cfg,
      onBeatChange: (_idx, beat) => {
        if (eddaNpc?.npcSprite && beat.eddaLookEast !== undefined) {
          eddaNpc.npcSprite.setFlipX(!beat.eddaLookEast);
        }
      },
      onComplete: () => {
        for (const npc of this.npcs) {
          npc.setCinematicSuppressed(false);
        }
        if (eddaNpc && eddaOrig) {
          eddaNpc.setPosition(eddaOrig.x, eddaOrig.y);
          eddaNpc.npcSprite?.setFlipX(eddaOrig.flipX);
        }
        cam.zoomTo(2.2, 420, 'Sine.easeOut', true);
        this.cameraSystem.follow(this.player);
        this.lastModalCloseTime = Date.now();
        this.player.endCinematicInputShield(650);
        this.player.playIdle();
        this.isCinematicPilotActive = false;
        this.playerState.unlockLore('lore_before_the_first_toll');
        this.playerState.promoteNpcBond('npc_edda', 3);
        if (this.uiScene) {
          this.uiScene.showPopupMessage('🔔 Hãy tiến về Tháp Chuông phía Bắc quảng trường để gắn Lưỡi Chuông Đồng.');
        }
      },
    });
  }

  private evaluateCanonicalNarrativeTriggers(): void {
    if (
      !this.player ||
      !this.uiScene ||
      this.isCinematicPilotActive ||
      this.dialogueSystem.isActive ||
      this.uiScene.isAnyModalOpen ||
      this.isTransitioning ||
      this.isAct5ChaseActive ||
      this.isBossFightActive ||
      this.endingSystem?.isEndingActive
    ) {
      return;
    }

    const px = this.player.x;
    const py = this.player.y;

    // HW-NARRATIVE-003: Mang Lưỡi Chuông Đồng trở về quảng trường Bellhollow trước khi rung chuông
    if (
      this.currentZoneId === 'bellhollow' &&
      (this.playerState.getItemCount('quest_bronze_clapper') > 0 || this.playerState.hasFlag('clapper_collected')) &&
      !this.playerState.hasFlag('bell_rung') &&
      !this.playerState.hasStoryFlag('narrative_seen:hw_narrative_003') &&
      Math.hypot(px - 860, py - 310) <= 175
    ) {
      this.playNarrative003BeforeToll();
      return;
    }

    // HW-NARRATIVE-001: Tách khỏi điều kiện mở cổng OR Gate — chỉ phát khi ĐÃ gặp Edda, Cổng Đông đã mở,
    // và người chơi thực sự bước ra trục đường rời Cổng Đông (không ngắt quãng giữa quảng trường trước khi gặp Edda).
    if (
      this.currentZoneId === 'bellhollow' &&
      this.playerState.hasFlag('talked_to_edda') &&
      this.playerState.isEastGateUnlocked() &&
      !this.playerState.hasStoryFlag('narrative_seen:hw_narrative_001') &&
      px >= 1240 &&
      px <= 1520 &&
      py >= 190 &&
      py <= 380
    ) {
      this.playerState.setStoryFlag('narrative_seen:hw_narrative_001');
      this.playNarrativePilot001();
      return;
    }

    // HW-NARRATIVE-002: Gặp Sir Vaelen bên Tro Tàn Lời Thề sau khi nhận manh mối Khuôn Chuông / xong Q2
    if (
      this.currentZoneId === 'outer_woods' &&
      (this.playerState.hasFlag('vaelen_mold_quest_assigned') || this.playerState.hasFlag('campfire_knight_q2_completed')) &&
      !this.playerState.hasStoryFlag('narrative_seen:hw_narrative_002') &&
      Math.hypot(px - 1470, py - 710) <= 120
    ) {
      this.playNarrative002Ember();
    }
  }

  /**
   * M1 — Khoảnh khắc tĩnh lặng bên ánh lửa trại / tháp chuông (Moments of Silence)
   * Bảo toàn Cinematic Input Shield & NPC suppression, giúp Bellhollow thực sự là nơi để trở về.
   */
  public playMomentOfSilence(kind: 'bellhollow_hearth' | 'quiet_bonfire' | 'belltower_gaze' = 'bellhollow_hearth'): void {
    if (this.isCinematicPilotActive || !this.uiScene || !this.player || this.isAct5ChaseActive) return;
    this.isCinematicPilotActive = true;

    this.player.beginCinematicInputShield();
    if (this.player.body) {
      (this.player.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
    }
    for (const npc of this.npcs) {
      npc.setCinematicSuppressed(true);
    }

    const targets: Record<typeof kind, { x: number; y: number; titleVi: string; lines: string[]; facing: 'left' | 'right' | 'down' | 'up' }> = {
      bellhollow_hearth: {
        x: 860,
        y: 310,
        titleVi: 'KHOẢNH KHẮC BÊN ÁNH LỬA',
        facing: 'right',
        lines: [
          'Tiếng củi khô nổ khẽ giữa quảng trường đá. Ngoài kia màn sương vẫn đợi, nhưng lúc này ngọn lửa còn ấm.',
          'Hơi ấm dịu nhẹ thấm qua lớp giáp nặng nề. Ở Bellhollow, ít nhất đêm nay không có kẻ nào rình rập.',
          'Những tàn lửa bay lên rồi tan vào bầu trời lạnh. Một khoảng lặng hiếm hoi trước khi lại lên đường.',
        ],
      },
      quiet_bonfire: {
        x: 1470,
        y: 710,
        titleVi: 'TRẠM LỬA RỪNG TĨNH LẶNG',
        facing: 'right',
        lines: [
          'Ngọn lửa đá cổ lặng lẽ xua tan lớp sương lạnh quanh trạm gác. Sir Vaelen vẫn quỳ im lìm canh giữ.',
        ],
      },
      belltower_gaze: {
        x: 900,
        y: 145,
        titleVi: 'DƯỚI CHÂN THÁP CHUÔNG CÂM',
        facing: 'up',
        lines: [
          'Đại Hồng Chung treo lặng lẽ trong gió núi, chờ ngày tiếng ngân xưa đánh thức thung lũng.',
        ],
      },
    };

    const cfg = targets[kind];
    if (kind === 'bellhollow_hearth') {
      this.player.setPosition(822, 320);
      if (this.player.body) (this.player.body as Phaser.Physics.Arcade.Body).reset(822, 320);
    }
    this.player.setFacing(cfg.facing);
    this.player.playIdle();

    this.playerState.modifyComposure(12);
    if (typeof this.playerState.stats.moisture === 'number') {
      this.playerState.stats.moisture = Math.max(0, this.playerState.stats.moisture - 20);
    }
    if (typeof this.playerState.stats.temperature === 'number') {
      this.playerState.stats.temperature = Math.min(100, this.playerState.stats.temperature + 15);
    }
    this.playerState.emit('stats_changed', this.playerState.stats);

    const line = cfg.lines[Math.floor(Math.random() * cfg.lines.length)];
    const cam = this.cameras.main;
    cam.stopFollow();
    cam.pan(cfg.x, cfg.y + 18, 650, 'Sine.easeInOut', true);
    cam.zoomTo(2.40, 750, 'Sine.easeInOut', true);

    this.uiScene.playCinematicDialogue({
      id: `moment_silence_${kind}`,
      mode: 'silence',
      titleVi: cfg.titleVi,
      leftSpeakerName: '',
      leftPortraitKey: 'pilot_wayfarer_bust',
      rightSpeakerName: '',
      rightPortraitKey: 'pilot_edda_bust',
      beats: [
        {
          speaker: '',
          side: 'none',
          pauseMs: 3200,
          text: line,
        },
      ],
      onComplete: () => {
        for (const npc of this.npcs) {
          npc.setCinematicSuppressed(false);
        }
        cam.zoomTo(2.2, 420, 'Sine.easeOut', true);
        this.cameraSystem.follow(this.player);
        this.lastModalCloseTime = Date.now();
        this.player.endCinematicInputShield(650);
        this.player.playIdle();
        this.isCinematicPilotActive = false;
        this.worldBuilder.updateCameraCulling(cam);
        if (this.uiScene) {
          this.uiScene.showPopupMessage('🕊️ Hơi ấm ánh lửa giúp tâm trí bình ổn trở lại (+12 Tinh Thần).');
        }
      },
    });
  }

  /**
   * C4-13-03: Kích hoạt trạng thái Tử Vong (Death State) và Giao diện Game Over
   */
  public triggerPlayerDeath(reason?: string): void {
    if (this.isGameOverPending || (this.player && this.player.isDead())) return;
    this.isGameOverPending = true;

    // 1. Dừng ngay lập tức chuyển động và thao tác nhân vật
    if (this.player) {
      this.player.die();
      if (this.player.body) {
        (this.player.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
      }
      this.player.resetAllInputState();
    }

    // 2. Dừng ngay hành vi truy đuổi của thực thể AI xung quanh
    if (this.listenerMonster) {
      this.listenerMonster.setVelocity(0, 0);
      this.listenerMonster.ai.resetToPatrol();
    }

    // 3. Tắt nhịp tim căng thẳng, phát hiệu ứng rung giật màn hình và âm thanh tử nạn (C4-13-08)
    this.audioManager.setHeartbeatActive(false);
    this.cameraSystem.shake(350, 0.018);
    this.cameraSystem.flash(300, 160, 0, 0);
    this.audioManager.playHurt();
    this.audioManager.playPlayerDeath();
    this.audioManager.stopAmbience();

    // 4. Đóng toàn bộ các modal/dialogue đang mở
    if (this.craftingModal && this.craftingModal.isOpen) this.craftingModal.close();
    if (this.journalModal && this.journalModal.isOpen) this.journalModal.close();
    if (this.pauseModal && this.pauseModal.isOpen) this.pauseModal.close();
    if (this.dialogueSystem && this.dialogueSystem.isActive) this.dialogueSystem.cancelDialogue();

    if (this.uiScene) {
      this.uiScene.setInteractionPrompt(null);
    }

    const deathReason = reason || 'Sinh lực đã cạn kiệt trong màn sương u ám...';

    // Tính toán điểm sinh tồn và chuẩn bị tham số
    const dayCount = this.timeSystem ? this.timeSystem.getDayCount() : (this.playerState?.dayCount ?? 1);
    const composure = this.playerState ? this.playerState.stats.composure : 0;
    const unlockedLoreCount = this.playerState ? this.playerState.unlockedLore.length : 0;
    const visitedZonesCount = this.playerState ? this.playerState.visitedZones.size : 1;
    let completedQuestsCount = 0;
    if (this.playerState?.quests) {
      for (const q of this.playerState.quests.values()) {
        if (q.tasks && q.tasks.length > 0 && q.tasks.every(t => t.done)) {
          completedQuestsCount++;
        }
      }
    }
    let relicsCount = 0;
    if (this.playerState?.inventory) {
      const relicKeys = [
        'relic_heart_of_roots', 'item_runed_iron_part', 'quest_bronze_clapper',
        'item_bell_mold', 'quest_corrupted_crest', 'item_knight_journal_page'
      ];
      for (const rk of relicKeys) {
        if ((this.playerState.inventory.get(rk) ?? 0) > 0) relicsCount++;
      }
    }

    const scoreParams: SubmitScoreParams = {
      dayCount,
      composure,
      unlockedLoreCount,
      visitedZonesCount,
      completedQuestsCount,
      relicsCount,
      lastZone: this.currentZoneId,
      deathReason
    };

    const calculatedScore = LeaderboardService.getInstance().calculateSurvivalScore(scoreParams);

    // Thông báo cho P2Game SDK biết ván chơi kết thúc
    try {
      if (DeveloperModeManager.getInstance().canReportProgress() && typeof window !== 'undefined' && typeof window.p2?.gameOver === 'function') {
        window.p2.gameOver({
          score: calculatedScore,
          level: dayCount,
          day: dayCount,
          zone: this.currentZoneId,
          deathReason
        });
        console.log(`[P2Game SDK] Đã gửi gameOver (Score: ${calculatedScore})`);
      }
    } catch (sdkErr) {
      console.warn('[P2Game SDK] Lỗi khi gọi p2.gameOver:', sdkErr);
    }

    // Tự động gửi điểm lên Bảng xếp hạng P2Game (chạy ngầm không chặn giao diện)
    LeaderboardService.getInstance().submitSurvivalScore(scoreParams).catch(err => {
      console.warn('[GameScene] Gửi điểm bảng xếp hạng thất bại:', err);
    });

    // 5. Hiển thị bảng Game Over sau 800ms khi hoạt ảnh ngã xuống kết thúc
    this.time.delayedCall(800, () => {
      if (this.uiScene) {
        this.uiScene.showGameOverModal(deathReason, scoreParams);
      }
    });
  }

  /**
   * C4-13-03: Xử lý chức năng [Nạp Điểm Lưu Gần Nhất / Load Checkpoint]
   */
  public handleLoadCheckpoint(): void {
    this.isGameOverPending = false;
    if (SaveManager.hasSave()) {
      const data = SaveManager.loadGame();
      if (data) {
        // Đảm bảo chỉ số sinh lực được khôi phục nếu dữ liệu lưu bị 0 hoặc quá thấp
        if (data.stats.health <= 0) {
          data.stats.health = 100;
        }
        if (data.stats.composure <= 0) {
          data.stats.composure = 60;
        }

        // V15-42: Nếu tử trận trong phân khu Boss (broken_bell_shrine / ancient_ruins / ancient_rune_puzzle),
        // đưa nhân vật hồi sinh an toàn về Trạm Lửa Rừng Tĩnh Lặng của Sir Vaelen thay vì spawn kẹt ngay trước mặt Boss
        if (
          data.zoneId === 'broken_bell_shrine' ||
          data.zoneId === 'ancient_ruins' ||
          (data.playerPos && data.playerPos.x >= 3200 && data.playerPos.x <= 4900 && data.playerPos.y >= 50 && data.playerPos.y <= 600)
        ) {
          // HW-FIX-21: Đưa nhân vật hồi sinh chuẩn xác về Trạm Lửa Rừng Tĩnh Lặng của Sir Vaelen (1420, 710)
          data.playerPos = { x: 1420, y: 710 };
          data.zoneId = 'outer_woods';
          data.stats.health = 100;
          data.stats.stamina = 100;
        }

        this.audioManager.stopAll();
        if (this.uiScene) {
          this.uiScene.closeGameOverModal();
          this.scene.stop('UIScene');
        }
        this.scene.restart({ isContinue: true, saveData: data });
        return;
      }
    }

    // Nếu chưa có checkpoint thì hồi phục về làng Bellhollow
    this.handleRestartGame();
  }

  /**
   * C4-13-03: Xử lý chức năng [Chơi Lại / Restart]
   */
  public handleRestartGame(): void {
    this.isGameOverPending = false;
    cancelPendingGameSave();
    this.audioManager.stopAll();
    this.playerState.reset();
    if (this.uiScene) {
      this.uiScene.closeGameOverModal();
      this.scene.stop('UIScene');
    }
    this.scene.restart({ isContinue: false });
  }

  /**
   * C4-13-03: Xử lý chức năng [Về Màn Hình Chính / Main Menu]
   */
  public handleReturnToMainMenu(): void {
    this.isGameOverPending = false;
    this.audioManager.stopAll();
    if (this.uiScene) {
      this.uiScene.closeGameOverModal();
      this.scene.stop('UIScene');
    }
    this.scene.stop('GameScene');
    this.scene.start(SCENE_MAIN_MENU);
  }

  private handleReloadCheckpoint(): void {
    this.handleLoadCheckpoint();
  }

  /**
   * C4-13-01 & V15-34: Tự động gỡ kẹt cho nhân vật bằng SafeSpawnResolver
   * Quét xoắn ốc 16px - 160px theo 16 hướng phân bố đều, nếu không có ô trống thì fallback về Sanctuary Checkpoint.
   */
  public unstuckPlayerFromColliders(): boolean {
    if (!this.player || !this.player.body) return false;

    if (SafeSpawnResolver.isPositionBlocked(this, this.player.x, this.player.y)) {
      const result = SafeSpawnResolver.resolveSafeSpawn(this, this.player.x, this.player.y, this.currentZoneId);
      if (result?.adjusted) {
        this.player.setPosition(result.x, result.y);
        this.player.lastSafePosition = { x: result.x, y: result.y };
        if (this.player.body) {
          (this.player.body as Phaser.Physics.Arcade.Body).reset(result.x, result.y);
        }
        if (result.fallback && this.uiScene) {
          this.uiScene.showPopupMessage('🛡️ Đã điều chỉnh vị trí đứng an toàn sau cập nhật bản đồ.');
        }
        return true;
      }
    }
    return false;
  }

  /**
   * V15-34: Gỡ kẹt khẩn cấp về điểm an toàn [F8] hoặc từ PauseModal
   */
  public emergencyUnstuckPlayer(): void {
    const now = Date.now();
    if (now - this.lastF8PressTime < 800) return; // Debounce 800ms
    this.lastF8PressTime = now;

    if (!this.player) return;

    // 1. Reset sạch toàn bộ cờ trạng thái hành động, ẩn nấp, hiển thị và khóa điều khiển
    this.player.resetAllActionAndMotionStates();

    // 2. Tìm điểm an toàn khẩn cấp của phân khu hiện tại
    const safePos = SafeSpawnResolver.resolveEmergencySafePosition(this);
    this.player.setPosition(safePos.x, safePos.y);
    this.player.lastSafePosition = { x: safePos.x, y: safePos.y };
    if (this.player.body) {
      (this.player.body as Phaser.Physics.Arcade.Body).reset(safePos.x, safePos.y);
    }

    if (this.cameraSystem) {
      this.cameraSystem.centerOn(safePos.x, safePos.y);
    }

    // 3. Đóng PauseModal nếu đang mở
    if (this.pauseModal && this.pauseModal.isOpen) {
      this.pauseModal.close();
    }

    if (this.uiScene) {
      this.uiScene.setInteractionPrompt(null);
      this.uiScene.showPopupMessage('🛡️ Đã gỡ kẹt thành công về điểm an toàn gần nhất!');
    }
  }

  private startAct0Intro(): void {
    // Mở đầu u ám: làm mờ sương và tiếng chuông đồng vọng lại
    if (!this.cameras.main.fadeEffect.isRunning) {
      this.cameras.main.fadeIn(600, 0, 0, 0);
    }

    // Group 2: Dùng sprite fog_smooth thay cho Phaser.Graphics procedural (AI_IRON_RULES §3)
    // The Echo dẫn đường tại X:350 Y:220 — tô màu xanh sương huyền bí
    if (this.textures.exists(SPRITE_FOG_SMOOTH)) {
      this.act0EchoGfx = this.add.graphics(); // Giữ field để code destroy cũ vẫn hoạt động
      const echoSprite = this.add.image(350, 220, SPRITE_FOG_SMOOTH)
        .setAlpha(0)
        .setScale(0.08)
        .setTint(0x88ccff)
        .setDepth(230)
        .setScrollFactor(0);

      this.tweens.add({
        targets: echoSprite,
        alpha: 0.6,
        duration: 800,
        ease: 'Sine.easeInOut',
        onComplete: () => {
          this.tweens.add({
            targets: echoSprite,
            alpha: 0.2,
            y: 216,
            scaleX: 0.09,
            scaleY: 0.07,
            duration: 1200,
            yoyo: true,
            repeat: -1,
            ease: 'Sine.easeInOut'
          });
        }
      });

      // Liên kết vào act0EchoGfx để destroy cùng lúc với Graphics cũ
      this.events.once('act0_intro_cleanup', () => echoSprite.destroy());
    } else {
      // Fallback: giữ nguyên graphics gốc nếu texture chưa nạp
      this.act0EchoGfx = this.add.graphics();
      this.act0EchoGfx.fillStyle(0x7fb3d5, 0.45);
      this.act0EchoGfx.fillEllipse(350, 220, 16, 32);
      this.act0EchoGfx.fillStyle(0xebf5fb, 0.7);
      this.act0EchoGfx.fillCircle(350, 206, 6);
      this.act0EchoGfx.setDepth(230);

      this.tweens.add({
        targets: this.act0EchoGfx,
        alpha: 0.25,
        y: 216,
        duration: 1200,
        yoyo: true,
        repeat: -1
      });
    }

    this.time.delayedCall(800, () => {
      this.audioManager.playIntroBell();
      if (this.uiScene) {
        this.uiScene.showPopupMessage('🔔 Một tiếng chuông đồng mơ hồ ngân vang từ phía Đông màn sương...');
      }
      this.cameraSystem.shake(400, 0.005);
    });

    this.time.delayedCall(4200, () => {
      const zone = this.worldBuilder.getActiveZone();
      if (this.uiScene && zone) {
        this.uiScene.showZoneBanner(zone.atmosphere);
      }
    });
  }

  private spawnNPCs(): void {
    // C4-12-09: Dọn dẹp an toàn các thực thể NPC cũ nếu có (bảo đảm không sinh trùng lặp)
    for (const npc of this.npcs) {
      npc.destroy();
    }
    this.npcs = [];

    const villagers = this.worldBuilder.getZone('bellhollow')?.npcs ?? [];
    this.npcs = villagers.map(spec => new NPCEntity(this, spec));

    // 6. Sir Vaelen — Kỵ Sĩ Trầm Mặc: quỳ chống kiếm bên cạnh Bếp Lửa Hồng đá cổ tại Trạm Lửa Rừng Tĩnh Lặng (x: 1435, y: 710)
    // Nằm ở khoảng đất trống yên bình BÊN NGOÀI làng Bellhollow (điểm giao giữa Rừng Ngoài và Đường Mòn Quanh Co)
    const campfireKnight = new NPCEntity(this, {
      id: 'npc_campfire_knight',
      name: 'Sir Vaelen — Kỵ Sĩ Trầm Mặc',
      title: 'Lưỡi gươm chọn sự bình yên',
      x: 1435,
      y: 710,
      dialogueKey: 'campfire_knight_intro'
    });
    CampSanctuarySystem.getInstance().registerKnightEntity(campfireKnight);

    this.npcs.push(campfireKnight);
    this.spawnMordricNPC();

    // C4-13-17 & C4-132-03: Thiết lập va chạm vật lý giữa BlackKnightPlayer và toàn bộ 5 NPC làng Bellhollow (hộp chân gọn 22x14 px)
    if (this.npcCollider) {
      this.npcCollider.destroy();
      this.npcCollider = undefined;
    }
    if (this.player) {
      this.npcCollider = this.physics.add.collider(this.player, this.npcs, (_playerObj, npcObj) => {
        if (this.player && typeof this.player.applyCornerAssistWith === 'function') {
          this.player.applyCornerAssistWith(npcObj as Phaser.Physics.Arcade.Sprite);
        }
      });
    }
  }

  private lastVigil?: LastVigil;

  private spawnMordricNPC(position?: { x: number; y: number; flipX: boolean }): void {
    if (!this.playerState.hasFlag('boss_hooded_knight_defeated') ||
        this.npcs.some(npc => npc.spec.id === MORDRIC_NPC_ID)) return;

    const marker = this.worldBuilder.getTiledEncounterMarkers('deep_forest')?.get('mordric');
    const place = position && !SafeSpawnResolver.isPositionBlocked(this, position.x, position.y, 3) ? position : marker;
    if (!place) return;
    const npc = new NPCEntity(this, {
      id: MORDRIC_NPC_ID,
      name: 'Sir Mordric',
      title: 'Hiệp sĩ của Bellhollow',
      x: place.x,
      y: place.y,
      dialogueKey: 'mordric_memory_intro'
    });
    npc.npcSprite.setFlipX(position?.flipX ?? true);
    this.npcs.push(npc);
  }

  /**
   * V15-25: Xác định trạng thái nhiệm vụ của NPC để hiển thị biểu tượng lơ lửng khi ở xa (! hoặc ?)
   */
  private getNPCQuestStatus(npcId: string): 'none' | 'new' | 'complete' {
    if (!this.playerState) return 'none';

    if (npcId === 'npc_garth') {
      const hasBrokenLantern = this.playerState.getItemCount('item_broken_patrol_lantern') > 0 || this.playerState.hasFlag('has_broken_lantern');
      if (hasBrokenLantern && !this.playerState.hasFlag('garth_lantern_rewarded')) {
        return 'complete';
      }
      if (this.playerState.hasFlag('inspected_echo_pillar') && !this.playerState.hasFlag('garth_patrol_rewarded')) {
        return 'complete';
      }
      if (!this.playerState.hasFlag('talked_to_villagers') || !this.playerState.isEastGateUnlocked()) {
        return 'new';
      }
      return 'none';
    }

    if (npcId === 'npc_edda') {
      if (this.playerState.hasFlag('has_bell_mold') && !this.playerState.hasFlag('edda_mold_rewarded')) {
        return 'complete';
      }
      if (!this.playerState.hasFlag('talked_to_edda')) {
        return 'new';
      }
      return 'none';
    }

    if (npcId === 'npc_neris') {
      const hasRootFlower = this.playerState.getItemCount('item_root_flower') > 0 || this.playerState.hasFlag('has_root_flower');
      if (hasRootFlower && !this.playerState.hasFlag('neris_flower_rewarded')) {
        return 'complete';
      }
      if (this.playerState.hasFlag('has_rare_roots') && !this.playerState.hasFlag('neris_tea_rewarded')) {
        return 'complete';
      }
      if (!this.playerState.hasFlag('talked_to_neris')) {
        return 'new';
      }
      return 'none';
    }

    if (npcId === 'npc_bram') {
      if (this.playerState.hasFlag('has_runed_iron_part') && !this.playerState.hasFlag('bram_iron_rewarded')) {
        return 'complete';
      }
      if (!this.playerState.hasFlag('bram_iron_rewarded') && !this.playerState.hasFlag('bram_talked')) {
        return 'new';
      }
      return 'none';
    }

    if (npcId === 'npc_finn') {
      if (!this.playerState.isQuestTaskCompleted('SQ05_FINN_INTEL', 't1') && !this.playerState.hasFlag('talked_to_finn_rumors') && !this.playerState.hasFlag('finn_talked')) {
        return 'new';
      }
      return 'none';
    }

    if (npcId === 'npc_campfire_knight') {
      if (this.playerState.hasFlag('campfire_knight_q3_accepted') && !this.playerState.hasFlag('campfire_knight_q3_completed')) {
        if (this.playerState.hasFlag('boss_hooded_knight_defeated')) return 'complete';
      } else if (this.playerState.hasFlag('campfire_knight_q2_accepted') && !this.playerState.hasFlag('campfire_knight_q2_completed')) {
        const hasRunedIron = (this.playerState.getItemCount('mat_runed_iron') > 0 ||
                              this.playerState.getItemCount('item_knight_journal_page') > 0 ||
                              this.playerState.hasFlag('has_runed_iron_part') ||
                              this.playerState.hasFlag('workshop_visited'));
        if (hasRunedIron) return 'complete';
      } else if (this.playerState.hasFlag('campfire_knight_q1_accepted') && !this.playerState.hasFlag('campfire_knight_q1_completed')) {
        const hasWoodAndResin = (this.playerState.getItemCount('res_dry_wood') >= 2 && this.playerState.getItemCount('res_tree_resin') >= 2) ||
                                (this.playerState.campfireLevel >= 2) ||
                                this.playerState.hasFlag('outer_woods_scouted');
        if (hasWoodAndResin) return 'complete';
      } else if (!this.playerState.hasFlag('talked_to_campfire_knight')) {
        return 'new';
      } else if (this.playerState.hasFlag('campfire_knight_q1_completed') && !this.playerState.hasFlag('campfire_knight_q2_accepted')) {
        return 'new';
      } else if (this.playerState.hasFlag('campfire_knight_q2_completed') && !this.playerState.hasFlag('campfire_knight_q3_accepted')) {
        return 'new';
      }
      return 'none';
    }

    return 'none';
  }

  private pickLivingNpcAmbientLine(npcId: string, isDarkEvening: boolean): string | null {
    const isRevealed = this.playerState.canRevealPlayerIdentity();
    const eastOpen = this.playerState.isEastGateUnlocked();
    const bondTier = this.playerState.getNpcBondTier(npcId);
    const pool: Record<string, string[]> = {
      npc_edda: isRevealed
        ? ['"Chuông cổ dường như nhận ra bước chân cậu..."', '"Ánh lửa tối nay bình yên hơn nhiều rồi."']
        : isDarkEvening
          ? ['"Đêm xuống rồi... cậu đừng đi quá xa khỏi ánh đèn."', '"Trên tháp chuông gió thổi lạnh lắm..."']
          : ['"Ngọn lửa giữa sân vẫn cháy đều."', eastOpen ? '"Ngoài cổng Đông sương vẫn dày đặc."' : '"Khách lữ hành nhìn quen quá..."'],
      npc_garth: isDarkEvening
        ? ['"Cổng làng khóa kỹ rồi, cứ nghỉ chân đi."', '"Canh gác đêm nay yên ắng hơn mọi khi."']
        : [eastOpen ? '"Đường ra Rừng Ngoại Vi lắm bẫy rễ cây."' : '"Trời quang thế này nhưng đừng chủ quan."'],
      npc_neris: isDarkEvening
        ? ['"Sương đêm dễ nhiễm lạnh, nhớ châm dầu đèn."', '"Nồi thảo dược vừa sắc xong, thơm dịu lắm."']
        : ['"Mảnh vườn hôm nay nảy thêm vài mầm mới."', '"Có mệt thì ghé qua lấy chén trà ấm."'],
      npc_bram: isDarkEvening
        ? ['"Than lò sắp tàn, thêm thanh củi nữa thôi..."', '"Giáp trụ tốt nhất luôn nặng hơn vẻ ngoài."']
        : [bondTier >= 2 ? '"Cần mài lại giáo hay rèn gì cứ gọi ta."' : '"Tiếng búa đều nhịp giúp lòng người bớt lo."'],
      npc_finn: isDarkEvening
        ? ['"Đừng lại gần bìa rừng lúc tối muộn nhé..."', '"Nghe tiếng lá xào xạc phía Đông không?"']
        : ['"Hôm nay có vài mảnh giấy trôi gần cổng Tây."', '"Người lớn hay giấu chuyện hồi xưa lắm."'],
      npc_campfire_knight: isRevealed
        ? ['"Lời thề năm xưa... vẫn cháy trong tro tàn."', '"Đứng bên ngọn lửa này một lát đi, chiến hữu."']
        : ['"Ngọn lửa còn cháy... ta còn giữ."', '"Sương ngoài kia đặc quánh, đừng để tắt đèn."'],
    };
    const list = pool[npcId];
    if (!list || list.length === 0) return null;
    return list[Math.floor(Math.random() * list.length)];
  }

  private canTakeEncounterDamage(): boolean {
    const dev = DeveloperModeManager.getInstance();
    return !dev.isEnabled || (!dev.isGodMode && !dev.isFreezeAI);
  }

  private spawnTheListener(): void {
    // Lộ trình tuần tra mặc định của The Listener trong rừng The Crooked Path
    const waypoints = [
      { x: 1950, y: 220 },
      { x: 2280, y: 380 },
      { x: 2600, y: 240 },
      { x: 2350, y: 160 }
    ];

    this.listenerMonster = new TheListener(this, 2300, 240, waypoints);
    if (this.timeSystem) {
      this.listenerMonster.setTimePhase(this.timeSystem.getCurrentPhase());
    }

    // Va chạm giữa The Listener và thế giới
    this.physics.add.collider(this.listenerMonster, this.worldBuilder.colliderGroup);

    this.physics.add.overlap(this.player, this.listenerMonster, () => this.handleListenerContact());

    // RT-002 / V15-48: Chỉ trả tiêu điểm bàn phím cho Canvas khi có tương tác người dùng (pointerdown)
    this.input.on('pointerdown', () => {
      focusGameCanvasSafely(this.game?.canvas);
    });
  }

  private canEncounterListener(): boolean {
    return this.canTakeEncounterDamage() && !this.isGameplayInputLocked() && !this.player.stats.isHiding &&
      !isVillageSanctuary(this.currentZoneId) && this.currentZoneId !== 'fog_crossing' &&
      !CampSanctuarySystem.getInstance().isPlayerInSanctuary(this.player.x, this.player.y, this.currentZoneId);
  }

  private handleListenerContact(): void {
    const listener = this.listenerMonster;
    if (!listener?.body?.enable || listener.isDaylightRetreating() || !this.canEncounterListener()) return;
    if (this.timeSystem?.getCurrentPhase() !== 'NIGHT') {
      if (this.isAct5ChaseActive) return;
      if (listener.isDaylightStrikeActive()) {
        this.resolveListenerDaylightStrike(listener);
      } else if (!listener.isDaylightAmbushing()) {
        this.triggerListenerDaylightEncounter();
      }
      return;
    }
    if (this.player.isHurt() || !listener.canAttack()) return;
    listener.triggerAttackCooldown(1500);
    if (!this.player.playHurt(undefined, undefined, listener)) return;
    this.playerState.stats.health = Math.max(0, this.playerState.stats.health - 25);
    this.playerState.stats.composure = Math.max(5, this.playerState.stats.composure - 25);
    this.cameraSystem.shake(250, 0.015);
    this.cameraSystem.flash(200, 180, 0, 0);
    if (this.playerState.stats.health <= 0) {
      this.triggerPlayerDeath('Bị Kẻ Lắng Nghe bắt kịp và tấn công hạ gục...');
      return;
    }
    this.uiScene?.showPopupMessage('⚠️ Kẻ Lắng Nghe đã bắt kịp bạn! Hãy nấp vào Thân Cây Rỗng hoặc dùng Mồi Nhử [Q]!');
    const angle = Math.atan2(this.player.y - listener.y, this.player.x - listener.x);
    this.player.setPosition(this.player.x + Math.cos(angle) * 55, this.player.y + Math.sin(angle) * 55);
  }

  private getListenerDaylightFlags(): { scare: string; ambush: string } {
    const day = this.timeSystem?.getDayCount() ?? this.playerState.dayCount;
    return { scare: `listener_day_scare:${day}`, ambush: `listener_day_ambush:${day}` };
  }

  private triggerListenerDaylightEncounter(): void {
    const listener = this.listenerMonster;
    if (!listener || listener.isDaylightRetreating() || listener.isDaylightAmbushing()) return;
    const flags = this.getListenerDaylightFlags();
    if (this.playerState.hasFlag(flags.ambush)) {
      listener.retreatInDaylight(true, false);
      return;
    }
    if (this.playerState.hasFlag(flags.scare)) {
      if (this.player.isHurt()) return;
      this.playerState.setFlag(flags.ambush);
      listener.beginDaylightAmbush(this.player.x, this.player.y);
      this.audioManager.playListenerAlert();
      return;
    }

    this.playerState.setFlag(flags.scare);
    listener.retreatInDaylight();
    this.playerState.observeCreature('listener');
    const ratio = BALANCE_CONFIG.enemies.listener_daylight.scareComposureRatio;
    this.playerState.modifyComposure(-this.playerState.stats.maxComposure * ratio);
    this.audioManager.playListenerScare();
    this.cameraSystem.shake(250, 0.011);
    this.cameraSystem.flash(150, 96, 68, 46);
    this.uiScene?.showPopupMessage(`Kẻ Lắng Nghe dọa bạn rồi biến vào sương. Mất ${ratio * 100}% Tinh Thần tối đa.`);
  }

  private resolveListenerDaylightStrike(listener: TheListener): void {
    if (this.player.isHurt()) return;
    listener.retreatInDaylight(true);
    if (!this.player.playHurt(undefined, undefined, listener)) return;

    const stats = this.playerState.stats;
    const ratio = BALANCE_CONFIG.enemies.listener_daylight.ambushHealthRatio;
    stats.health = Math.max(0, stats.health - stats.maxHealth * ratio);
    this.audioManager.playListenerScare();
    this.cameraSystem.shake(210, 0.012);
    this.uiScene?.showPopupMessage(`Kẻ Lắng Nghe vụt tấn công rồi tan vào sương. Mất ${ratio * 100}% Sinh Lực tối đa.`);
    if (stats.health <= 0) this.triggerPlayerDeath('Gục ngã sau cú tập kích của Kẻ Lắng Nghe.');
  }

  private checkListenerDaylightSighting(): void {
    const listener = this.listenerMonster;
    const player = this.player;
    if (!listener?.visible || listener.isDaylightRetreating() || listener.isDaylightAmbushing() ||
        Phaser.Math.Distance.Between(player.x, player.y, listener.x, listener.y) > 100 || !this.canEncounterListener()) return;
    const sightLine = new Phaser.Geom.Line(player.x, player.y - 12, listener.x, listener.y - 12);
    for (const collider of this.worldBuilder.colliderGroup.getChildren()) {
      const body = (collider as Phaser.Physics.Arcade.Sprite).body;
      if (!body?.enable || body.checkCollision.none) continue;
      const bounds = new Phaser.Geom.Rectangle(body.x, body.y, body.width, body.height);
      if (Phaser.Geom.Intersects.LineToRectangle(sightLine, bounds)) return;
    }
    this.triggerListenerDaylightEncounter();
  }

  private setupFogOfWar(): void {
    const qSettings = GraphicsQualitySystem.getInstance().getSettings();
    const bufW = qSettings.bufferWidth;
    const bufH = qSettings.bufferHeight;

    // Lớp sương mù động bao phủ toàn màn hình HD 1280×720 (Hỗ trợ Half-Res Buffer 0.5x / 0.35x giảm 75%-88% tải GPU fill-rate)
    this.fogOfWarLayer = this.add.renderTexture(0, 0, bufW, bufH);
    this.fogOfWarLayer.setOrigin(0, 0); // V14-P8-01: Khắc phục lệch tâm (RenderTexture origin 0,0 khớp trọn vẹn màn hình)
    this.fogOfWarLayer.setScrollFactor(0);
    this.fogOfWarLayer.setDepth(5000);
    this.fogOfWarLayer.setDisplaySize(1280, 720);

    // C4-12-07: Tạo mặt nạ ánh sáng lưu đệm (Cached Light Mask) tối ưu hiệu năng đồ họa GPU
    if (!this.textures.exists('cached_light_mask_normal')) {
      const maskCanvas = this.textures.createCanvas('cached_light_mask_normal', 512, 512);
      if (maskCanvas) {
        const ctx = maskCanvas.getContext();
        const grad = ctx.createRadialGradient(256, 256, 0, 256, 256, 256);
        grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
        grad.addColorStop(0.40, 'rgba(255, 255, 255, 0.88)');
        grad.addColorStop(0.70, 'rgba(255, 255, 255, 0.45)');
        grad.addColorStop(0.92, 'rgba(255, 255, 255, 0.12)');
        grad.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 512, 512);
        maskCanvas.refresh();
      }
    }

    if (!this.textures.exists('cached_light_mask_dim')) {
      const maskCanvas = this.textures.createCanvas('cached_light_mask_dim', 256, 256);
      if (maskCanvas) {
        const ctx = maskCanvas.getContext();
        const grad = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
        grad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
        grad.addColorStop(0.45, 'rgba(255, 255, 255, 0.65)');
        grad.addColorStop(0.78, 'rgba(255, 255, 255, 0.22)');
        grad.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 256, 256);
        maskCanvas.refresh();
      }
    }

    // V14-P8-01 & V152-07 (#15): Quầng sáng chuyển sắc mềm dịu mắt, trần tâm maxAlpha <= 0.24, không lóa mặt đất
    if (!this.textures.exists('cached_lantern_glow_radial')) {
      const glowCanvas = this.textures.createCanvas('cached_lantern_glow_radial', 512, 512);
      if (glowCanvas) {
        const ctx = glowCanvas.getContext();
        const grad = ctx.createRadialGradient(256, 256, 0, 256, 256, 256);
        grad.addColorStop(0, 'rgba(255, 215, 125, 0.24)');   // Hổ phách trầm ấm ở tâm (maxAlpha <= 0.24)
        grad.addColorStop(0.18, 'rgba(245, 175, 75, 0.18)'); // Chuyển tiếp mịn quầng lửa ấm
        grad.addColorStop(0.40, 'rgba(220, 130, 45, 0.10)'); // Tán sắc cam ấm dịu mắt
        grad.addColorStop(0.68, 'rgba(180, 85, 20, 0.03)');  // Viền ngoài mờ dịu
        grad.addColorStop(0.88, 'rgba(120, 50, 10, 0.008)'); // Mép tản dần
        grad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');           // Hòa tan hoàn toàn 0% viền sắc cạnh
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 512, 512);
        glowCanvas.refresh();
      }
    }

    // Mặt nạ cụm bóng tối cục bộ tông xanh-đen Gothic (stamped trên fogOfWarLayer trước khi khoét đèn lồng)
    if (!this.textures.exists('cached_dark_pocket_mask')) {
      const darkCanvas = this.textures.createCanvas('cached_dark_pocket_mask', 256, 256);
      if (darkCanvas) {
        const ctx = darkCanvas.getContext();
        const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 128);
        grad.addColorStop(0, 'rgba(6, 10, 24, 0.78)');
        grad.addColorStop(0.45, 'rgba(8, 13, 28, 0.54)');
        grad.addColorStop(0.78, 'rgba(10, 16, 32, 0.22)');
        grad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 256, 256);
        darkCanvas.refresh();
      }
    }
    this.cachedDarkPocketImage = this.add.image(-9999, -9999, 'cached_dark_pocket_mask').setOrigin(0.5, 0.5).setVisible(false);

    // Lớp viền bóng tối góc màn hình tông xanh chàm kinh dị (Gothic Horror Edge Vignette)
    if (!this.textures.exists('cached_horror_vignette')) {
      const vCanvas = this.textures.createCanvas('cached_horror_vignette', 640, 360);
      if (vCanvas) {
        const ctx = vCanvas.getContext();
        // Lớp phủ sắc xanh chàm lạnh nhẹ toàn khung giúp hòa tông kinh dị (giống ảnh tham chiếu)
        ctx.fillStyle = 'rgba(10, 18, 42, 0.22)';
        ctx.fillRect(0, 0, 640, 360);
        // Viền tối sâu từ 4 góc và rìa màn hình
        const grad = ctx.createRadialGradient(320, 175, 95, 320, 180, 355);
        grad.addColorStop(0.0, 'rgba(6, 10, 26, 0.0)');
        grad.addColorStop(0.45, 'rgba(8, 14, 32, 0.18)');
        grad.addColorStop(0.75, 'rgba(6, 10, 26, 0.62)');
        grad.addColorStop(1.0, 'rgba(3, 6, 16, 0.94)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 640, 360);
        // Dải sương bóng tối bò từ mép dưới lên
        const botGrad = ctx.createLinearGradient(0, 240, 0, 360);
        botGrad.addColorStop(0, 'rgba(5, 8, 22, 0)');
        botGrad.addColorStop(1, 'rgba(4, 7, 18, 0.68)');
        ctx.fillStyle = botGrad;
        ctx.fillRect(0, 240, 640, 120);
        vCanvas.refresh();
      }
    }
    this.horrorVignetteImage = this.add.image(640, 360, 'cached_horror_vignette')
      .setDisplaySize(1280, 720)
      .setScrollFactor(0)
      .setDepth(5004)
      .setAlpha(0.45);

    // Tia ánh trăng chéo dịu từ góc trên trái tạo chiều sâu ma mị
    if (!this.textures.exists('cached_moonlight_shafts')) {
      const mCanvas = this.textures.createCanvas('cached_moonlight_shafts', 640, 360);
      if (mCanvas) {
        const ctx = mCanvas.getContext();
        ctx.clearRect(0, 0, 640, 360);
        const rays = [
          { x0: -20, y0: 0, w: 92, a: 0.42 },
          { x0: 68, y0: -10, w: 58, a: 0.30 },
          { x0: 145, y0: -15, w: 46, a: 0.22 }
        ];
        for (const r of rays) {
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(r.x0, r.y0);
          ctx.lineTo(r.x0 + r.w, r.y0);
          ctx.lineTo(r.x0 + r.w + 260, 320);
          ctx.lineTo(r.x0 + 210, 320);
          ctx.closePath();
          const rg = ctx.createLinearGradient(r.x0, r.y0, r.x0 + 220, 290);
          rg.addColorStop(0, `rgba(176, 208, 255, ${r.a})`);
          rg.addColorStop(0.55, `rgba(140, 180, 240, ${r.a * 0.42})`);
          rg.addColorStop(1, 'rgba(120, 160, 225, 0)');
          ctx.fillStyle = rg;
          ctx.fill();
          ctx.restore();
        }
        mCanvas.refresh();
      }
    }
    this.moonlightShaftsImage = this.add.image(640, 360, 'cached_moonlight_shafts')
      .setDisplaySize(1280, 720)
      .setScrollFactor(0)
      .setDepth(5003)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0.08);

    // Image GameObject trung gian để erase sương mù bằng texture lưu đệm mà không tạo mới mỗi khung hình
    this.cachedLightMaskImage = new Phaser.GameObjects.Image(this, 0, 0, 'cached_light_mask_normal');
    this.cachedLightMaskImage.setOrigin(0.5, 0.5); // V14-P8-01: Neo tâm chính xác để đục lỗ sương mù đúng tâm nguồn sáng

    // V14-P8-01: Quầng sáng ấm áp phát ra từ Đèn Lồng của Wayfarer (Texture chuyển sắc mềm dạng Image kết hợp ADD blend mode)
    this.lanternGlowImage = this.add.image(0, 0, 'cached_lantern_glow_radial');
    this.lanternGlowImage.setOrigin(0.5, 0.5);
    this.lanternGlowImage.setScrollFactor(0);
    this.lanternGlowImage.setDepth(5020);
    this.lanternGlowImage.setBlendMode(Phaser.BlendModes.ADD);
    this.lanternGlowImage.setVisible(false);

    // Graphics dự phòng
    this.lanternGlowGfx = this.add.graphics();
    this.lanternGlowGfx.setScrollFactor(0);
    this.lanternGlowGfx.setDepth(5020);
  }

  private readonly MAX_FIREFLY_POOL = 65;

  private setupFireflies(): void {
    this.fireflyGfx = this.add.graphics();
    this.fireflyGfx.setDepth(5050); // Nằm trên sương mù nhẹ để người chơi định vị trong đêm

    this.fireflies = [];

    // V15-15: Danh sách hạt không khí tinh tế (Tàn lửa, Bào tử sương, Đom đóm cổ ngữ) với Object Pooling nhẹ máy
    const clusters: Array<{ x: number; y: number; count: number; colors: number[]; radius: number; type: 'firefly' | 'ember' | 'spore' }> = [
      // 1. Tàn lửa bay nhẹ quanh Lửa Trại & Lò Rèn (Campfire & Forge Embers)
      { x: 860, y: 310, count: 5, colors: [0xff4400, 0xff7700, 0xffaa00, 0xffd700], radius: 24, type: 'ember' }, // Lửa Trại Bellhollow
      { x: 1318, y: 408, count: 4, colors: [0xff3300, 0xff6600, 0xff9900, 0xffcc33], radius: 20, type: 'ember' }, // Lò Rèn Bram (HW-FIX-21: đồng bộ vị trí xưởng mới)
      { x: 1470, y: 710, count: 5, colors: [0xff5500, 0xff8811, 0xffaa22, 0xffe066], radius: 26, type: 'ember' }, // Trạm Lửa Sir Vaelen
      { x: 800, y: 750, count: 4, colors: [0xff4400, 0xff7700, 0xffb732], radius: 20, type: 'ember' }, // Bếp Lửa Sanctuary Farm

      // 2. Bào tử sương trôi lững lờ trong Rừng Sâu & Đường Mòn Quanh Co (Deep Forest Drift Spores)
      { x: 2080, y: -80, count: 5, colors: [0x76d7c4, 0x58d68d, 0x82e0aa], radius: 55, type: 'spore' }, // Rừng Sâu Nam
      { x: 2240, y: -300, count: 5, colors: [0x58d68d, 0xa3e4d7, 0x73c6b6], radius: 60, type: 'spore' }, // Rừng Sâu Bắc
      { x: 2140, y: 150, count: 4, colors: [0x76d7c4, 0x85c1e9], radius: 45, type: 'spore' }, // Crooked Path
      { x: 2740, y: 390, count: 4, colors: [0x73c6b6, 0xa2d9ce], radius: 45, type: 'spore' }, // Cầu Gỗ Phụ
      { x: 3100, y: 380, count: 5, colors: [0x58d68d, 0x76d7c4, 0x48c9b0], radius: 55, type: 'spore' }, // Silent Mire

      // 3. Đom đóm xanh nhạt ở khu Cổ Ngữ & Điện Thờ (Ancient Rune Mystic Fireflies)
      { x: 3400, y: 220, count: 4, colors: [0x5dade2, 0x85c1e9, 0xaed6f1], radius: 36, type: 'firefly' }, // Cột Trăng
      { x: 3520, y: 360, count: 4, colors: [0x48c9b0, 0x76d7c4, 0xa3e4d7], radius: 36, type: 'firefly' }, // Cột Rễ
      { x: 3640, y: 220, count: 4, colors: [0x85c1e9, 0xaf7ac5, 0xbb8fce], radius: 36, type: 'firefly' }, // Cột Con Mắt
      { x: 3800, y: 270, count: 4, colors: [0x5dade2, 0x48c9b0, 0xaed6f1], radius: 40, type: 'firefly' }, // Đường Dẫn Miếu Chuông
      { x: 4400, y: 300, count: 4, colors: [0x85c1e9, 0x5dade2, 0xaed6f1], radius: 45, type: 'firefly' } // Điện Thờ Miếu Chuông
    ];

    let totalCreated = 0;
    for (const cluster of clusters) {
      if (totalCreated >= this.MAX_FIREFLY_POOL) break;
      const count = Math.min(cluster.count, this.MAX_FIREFLY_POOL - totalCreated);
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
        const dist = Math.random() * cluster.radius;
        const color = Phaser.Utils.Array.GetRandom(cluster.colors);

        this.fireflies.push({
          type: cluster.type,
          anchorX: cluster.x,
          anchorY: cluster.y,
          x: cluster.x + Math.cos(angle) * dist,
          y: cluster.y + Math.sin(angle) * dist,
          color,
          baseAlpha: cluster.type === 'ember' ? (0.6 + Math.random() * 0.35) : (0.45 + Math.random() * 0.4),
          size: cluster.type === 'ember' ? (1.0 + Math.random() * 0.9) : (cluster.type === 'spore' ? (1.3 + Math.random() * 1.0) : (1.6 + Math.random() * 1.2)),
          radius: cluster.radius * (0.6 + Math.random() * 0.6),
          speed: cluster.type === 'spore' ? (0.4 + Math.random() * 0.4) : (0.8 + Math.random() * 0.7),
          phaseX: Math.random() * Math.PI * 2,
          phaseY: Math.random() * Math.PI * 2,
          phaseAlpha: Math.random() * Math.PI * 2
        });
        totalCreated++;
      }
    }
  }

  private updateFireflies(time: number): void {
    if (!this.fireflyGfx) return;

    const maxAllowed = GraphicsQualitySystem.getInstance().getSettings().maxFireflies;
    if (maxAllowed <= 0) {
      if (this.firefliesDrawnCount > 0) {
        this.fireflyGfx.clear();
        this.firefliesDrawnCount = 0;
      }
      return;
    }

    const cam = this.cameras.main;
    const viewLeft = cam.worldView.x - 70;
    const viewRight = cam.worldView.right + 70;
    const viewTop = cam.worldView.y - 70;
    const viewBottom = cam.worldView.bottom + 70;

    let drawnCount = 0;
    const limit = Math.min(this.fireflies.length, maxAllowed);

    for (let i = 0; i < limit; i++) {
      const f = this.fireflies[i];

      // C4-12-29: Kiểm tra anchor sơ bộ trước khi tính toán Math.sin / Math.cos đắt đỏ
      const maxR = f.radius;
      if (
        f.anchorX + maxR < viewLeft ||
        f.anchorX - maxR > viewRight ||
        f.anchorY + maxR < viewTop ||
        f.anchorY - maxR > viewBottom
      ) {
        continue;
      }

      // V15-15: Chuyển động chuyên biệt theo từng loại hạt không khí
      if (f.type === 'ember') {
        // Tàn lửa bay lên trên từ từ và lắc lư ngang theo hình sin
        const riseCycle = f.radius * 2.2;
        const rise = (time * 0.024 * f.speed + f.phaseY * 15) % riseCycle;
        f.y = f.anchorY + 8 - rise;
        f.x = f.anchorX + Math.sin(time * 0.0035 * f.speed + f.phaseX) * (f.radius * 0.5);
      } else if (f.type === 'spore') {
        // Bào tử sương trôi lững lờ rất chậm chạp
        f.x = f.anchorX + Math.sin(time * 0.0006 * f.speed + f.phaseX) * f.radius;
        f.y = f.anchorY + Math.cos(time * 0.0008 * f.speed + f.phaseY) * (f.radius * 0.6);
      } else {
        // Đom đóm lơ lửng hình sin mềm mại
        f.x = f.anchorX + Math.sin(time * 0.001 * f.speed + f.phaseX) * f.radius;
        f.y = f.anchorY + Math.cos(time * 0.0013 * f.speed + f.phaseY) * (f.radius * 0.65);
      }

      // Bỏ qua nếu nằm ngoài tầm nhìn camera
      if (f.x < viewLeft || f.x > viewRight || f.y < viewTop || f.y > viewBottom) {
        continue;
      }

      // Chỉ clear graphics khi bắt đầu vẽ hạt đầu tiên trong khung nhìn
      if (drawnCount === 0) {
        this.fireflyGfx.clear();
      }
      drawnCount++;

      // Ánh sáng lập lòe nhịp nhàng
      const pulse = Math.sin(time * (f.type === 'ember' ? 0.006 : 0.0035) + f.phaseAlpha);
      const alpha = Math.max(0.05, Math.min(1.0, f.baseAlpha + pulse * 0.35));

      if (f.type === 'ember') {
        // Tàn lửa có lõi đỏ cam sáng nhỏ gọn
        this.fireflyGfx.fillStyle(f.color, alpha * 0.85);
        this.fireflyGfx.fillCircle(f.x, f.y, f.size);
      } else {
        // Quầng sáng mờ xung quanh đom đóm / bào tử
        this.fireflyGfx.fillStyle(f.color, alpha * (f.type === 'spore' ? 0.22 : 0.32));
        this.fireflyGfx.fillCircle(f.x, f.y, f.size * 2.8);

        // Lõi sáng rực rỡ
        this.fireflyGfx.fillStyle(f.color, alpha * (f.type === 'spore' ? 0.75 : 0.95));
        this.fireflyGfx.fillCircle(f.x, f.y, f.size);
      }
    }

    // Nếu không có hạt nào trong khung nhìn nhưng frame trước có vẽ, dọn sạch 1 lần duy nhất
    if (drawnCount === 0 && this.firefliesDrawnCount > 0) {
      this.fireflyGfx.clear();
    }
    this.firefliesDrawnCount = drawnCount;
  }

  public update(time: number, delta: number): void {
    const dt = delta / 1000;

    // C4-13-03: Khóa toàn bộ điều khiển và xử lý khi nhân vật đã tử vong hoặc Game Over đang kích hoạt
    if (this.isGameOverPending || (this.player && this.player.isDead())) {
      this.lastVigil?.death();
      if (this.player && this.player.body) {
        (this.player.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
        this.player.resetAllInputState();
      }
      if (this.listenerMonster) {
        this.listenerMonster.setVelocity(0, 0);
        this.listenerMonster.ai.resetToPatrol();
      }
      return;
    }

    // C4-13-03: Kiểm tra an toàn tức thời nếu chỉ số sinh lực chạm đáy (health <= 0)
    if (this.playerState.stats.health <= 0) {
      this.triggerPlayerDeath('Sinh lực đã cạn kiệt trong màn sương lạnh giá...');
      return;
    }

    // GATE 1C: Đóng băng toàn bộ thế giới trò chơi khi Pause Menu đang mở
    if (this.pauseModal && this.pauseModal.isOpen) {
      if (this.player && this.player.body) {
        const resumeRequested = this.player.isPauseRequested();
        (this.player.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
        this.player.playIdle();
        this.player.resetAllInputState();
        if (resumeRequested) {
          this.handleESCPress();
        }
      }
      this.debugOverlay?.update(this.currentZoneId);
      if (this.hitboxInspector) {
        this.hitboxInspector.update(this.currentZoneId);
      }
      return;
    }

    // Cập nhật chu kỳ sinh trưởng nông trại thảo dược (C4-12-16)
    if (this.farmingSystem) {
      this.farmingSystem.update();
    }

    // Khóa điều khiển nếu Ending đang chạy, Pilot điện ảnh đang phát, hoặc UI modal mở
    const isPilotActive = this.isCinematicPilotActive || Boolean(this.uiScene?.cinematicPilot?.isActive?.());
    const isUIBusy =
      isPilotActive ||
      this.endingSystem.isEndingActive ||
      this.dialogueSystem.isActive ||
      this.craftingModal.isOpen ||
      this.journalModal.isOpen ||
      (this.pauseModal && this.pauseModal.isOpen) ||
      (this.gameOverModal && this.gameOverModal.isOpen) ||
      (this.uiScene && this.uiScene.isAnyModalOpen);

    // V1.4: Cập nhật hệ thống Thời Gian & Thời Tiết
    if (this.timeSystem) {
      const dev = DeveloperModeManager.getInstance();
      const timeFrozen = isUIBusy || (dev.isEnabled && dev.freezeTime);
      this.timeSystem.setPaused(timeFrozen);
      if (!timeFrozen) {
        this.timeSystem.update(dt);
      }
    }

    if (this.weatherSystem) {
      const dev = DeveloperModeManager.getInstance();
      if (!isUIBusy) {
        this.weatherSystem.update(dt, this.currentZoneId, this.timeSystem ? this.timeSystem.getCurrentPhase() : 'DAY',
          !dev.isEnabled || dev.rainEnabled);
      }
      if (this.rainGfx) {
        this.weatherSystem.renderRainParticles(this.rainGfx);
      }
    }

    if (!isUIBusy && this.campSystem) {
      this.campSystem.update(dt);
      if (this.survivalSystem) {
        this.survivalSystem.campfireWarmthRadius = this.campSystem.getCampfireRadius();
      }
    }

    if (!isUIBusy && this.worldEventSystem) {
      this.worldEventSystem.update(dt, this.currentZoneId, this.timeSystem ? this.timeSystem.getCurrentPhase() : 'DAY');
    }

    // V1.4 - P6: Cập nhật vòng lặp Đấu Trùm Kẻ Nuốt Tiếng Chuông (Mire Warden Boss)
    if (!isUIBusy && this.isBossFightActive && !DeveloperModeManager.getInstance().isFreezeAI) {
      this.updateMireWardenBossEncounter(time, delta);
    }

    this.cameraSystem?.update(delta);

    if (!isUIBusy) {
      this.player.update(time, delta);

      // Module 1: Tự động phân lớp hiển thị trước-sau theo Y-Sorting Pipeline (Zero per-frame allocation)
      if (TILED_PIPELINE_CONFIG.enableYSortingModule) {
        const buf = this.dynamicSortBuffer;
        buf.length = 0;
        buf.push(this.player);
        for (let i = 0; i < this.npcs.length; i++) buf.push(this.npcs[i]);
        if (this.listenerMonster) buf.push(this.listenerMonster);
        if (this.mireWardenBoss) buf.push(this.mireWardenBoss);
        const wildlife = this.wildlifeSystem.getEntities();
        for (let i = 0; i < wildlife.length; i++) buf.push(wildlife[i]);
        YSortingModule.getInstance().updateDynamicEntities(buf);
      }

      // Phím tắt thao tác vật lý (tương thích UniKey / EVKey) khi không bận UI
      if (this.player) {
        if (this.player.isPauseRequested()) {
          this.handleESCPress();
        }
        if (this.player.isCraftingRequested() && this.uiScene) {
          this.uiScene.toggleCrafting();
        }
        if (this.player.isJournalRequested() && this.uiScene) {
          this.uiScene.toggleJournal();
        }
        if (this.player.isPoulticeRequested() && this.uiScene) {
          if (this.uiScene.tryConsumePoultice()) {
            this.player.playUseItem();
          }
        }
        if (this.player.isOilRequested() && this.uiScene) {
          if (this.uiScene.tryConsumeLanternOil()) {
            this.player.playUseItem();
          }
        }
        if (this.player.isEmergencyRequested() && this.uiScene) {
          if (this.uiScene.tryUseEmergencySurvivalItem()) {
            this.player.playUseItem();
          }
        }
        if (this.player.isMuteRequested()) {
          this.handleMutePress();
        }
      }
    } else {
      if (this.player) {
        this.player.forceIdleSync();

        if (isPilotActive) {
          this.player.resetAllInputState();
        } else {
        // V15-44: Xử lý phím toggle giao diện TRƯỚC KHI reset state
        const isPauseReq = this.player.isPauseRequested();
        const isCraftReq = this.player.isCraftingRequested();
        const isJournalReq = this.player.isJournalRequested();
        const isInteractReq = this.player.isInteractRequested() || this.player.consumeAction('interact');
        const isAttackReq = this.player.consumeAction('attack');

        // V15-30: Đảm bảo quái vật xung quanh tạm dừng chuyển động khi người chơi mở Modal đọc giấy hoặc UI
        if (this.listenerMonster && this.listenerMonster.body) {
          (this.listenerMonster.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
        }
        if (this.wildlifeSystem) {
          for (const creature of this.wildlifeSystem.getEntities() as any[]) {
            if (creature && creature.body && typeof creature.setVelocity === 'function') {
              creature.setVelocity(0, 0);
            }
          }
        }

        // Xử lý phím đóng UI / tiến trình hội thoại bằng phím vật lý khi UI đang mở
        if (this.dialogueSystem.isActive) {
          if (isInteractReq || isAttackReq) {
            this.dialogueSystem.handleAdvance();
          }
        }

        if (isPauseReq) {
          this.handleESCPress();
        } else if (isCraftReq) {
          if (this.craftingModal && this.craftingModal.isOpen) {
            this.craftingModal.close();
            this.player.forceUnlockActionState();
          } else if (this.uiScene) {
            if (this.journalModal && this.journalModal.isOpen) this.journalModal.close();
            if (this.uiScene.tornPageModal && this.uiScene.tornPageModal.isOpen) this.uiScene.tornPageModal.close();
            this.uiScene.toggleCrafting();
          }
        } else if (isJournalReq) {
          if (this.journalModal && this.journalModal.isOpen) {
            this.journalModal.close();
            this.player.forceUnlockActionState();
          } else if (this.uiScene) {
            if (this.craftingModal && this.craftingModal.isOpen) this.craftingModal.close();
            if (this.uiScene.tornPageModal && this.uiScene.tornPageModal.isOpen) this.uiScene.tornPageModal.close();
            this.uiScene.toggleJournal();
          }
        }

        this.player.resetAllInputState();
        }
      }
    }

    // Resolve the foot position before survival and the HUD consume the zone.
    this.checkZoneTransitions(delta);
    this.handleZoneLogic();
    this.evaluateCanonicalNarrativeTriggers();

    // Cập nhật hệ thống sinh tồn (PlayerState.stats là nguồn dữ liệu duy nhất)
    const inDeepFog = this.currentZoneId === 'fog_crossing' || this.currentZoneId === 'silent_mire' || this.currentZoneId === 'deep_forest' || this.isAct5ChaseActive;
    const isPlayerMoving = Boolean(this.player && typeof this.player.isMoving === 'function' && this.player.isMoving());
    this.survivalSystem.update(
      dt,
      this.player.x,
      this.player.y,
      inDeepFog,
      this.timeSystem ? this.timeSystem.getCurrentPhase() : undefined,
      this.weatherSystem ? this.weatherSystem.isRaining() : false,
      this.currentZoneId,
      isPlayerMoving
    );

    // C4-132-02: Thông báo phản hồi nhẹ nhàng khi người chơi đứng sưởi ấm bên lửa trại hồi phục
    if (!this.isCinematicPilotActive && this.survivalSystem.isNearWarmth(this.player.x, this.player.y)) {
      const now = Date.now();
      if (!this.lastWarmthFeedbackTime || now - this.lastWarmthFeedbackTime > 12000) {
        this.lastWarmthFeedbackTime = now;
        if (this.uiScene) {
          this.uiScene.showPopupMessage('🔥 Hơi ấm lửa trại đang xoa dịu vết thương và tâm trí...');
        }
      }
    }

    // Cập nhật The Veil (Màn Sương) và hiệu ứng tâm lý (PASS G3 & C4-12-30)
    if (!this.endingSystem || !this.endingSystem.isEndingActive) {
      this.veilSystem.update(time, delta, inDeepFog, this.currentZoneId, this.player ? this.player.x : undefined, this.timeSystem);
    }

    // Cập nhật âm thanh khí quyển & hiệu ứng lọc The Veil (PASS G5)
    this.audioManager.updateVeilFilter(inDeepFog, this.playerState.stats.composure);
    if (this.timeSystem) {
      const baseWind = this.timeSystem.getWindIntensity();
      this.audioManager.setWindIntensity(inDeepFog ? baseWind * 1.3 : baseWind);
    } else if (this.lastInDeepFog !== inDeepFog) {
      this.lastInDeepFog = inDeepFog;
      this.audioManager.setWindIntensity(inDeepFog ? 1.4 : 0.6);
    }

    // V1.4: Đồng bộ widget Thời Gian trên UIScene
    if (this.uiScene && this.timeSystem) {
      this.uiScene.updateTimeWidget(
        this.timeSystem.getDayCount(),
        this.timeSystem.getTimeOfDay(),
        this.timeSystem.getCurrentPhase(),
        this.timeSystem.getPhaseProgress()
      );
    }

    // V1.4: Cập nhật Mini-map động (mũi tên hướng nhìn, vị trí đèn lồng, lửa trại)
    if (this.uiScene && this.player) {
      const litLanterns = this.player.stats.isLanternOn ? [{ x: this.player.x, y: this.player.y }] : [];
      const campfires: { x: number; y: number }[] = [];
      if (this.campSystem) {
        const cf = this.campSystem.getCampfirePosition();
        if (cf) campfires.push(cf);
      }
      this.uiScene.updateMiniMap(
        this.player.x,
        this.player.y,
        this.player.facing || 'down',
        litLanterns,
        campfires
      );
    }

    // Xử lý âm thanh bước chân trên từng địa hình
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    if (body && (body.velocity.x !== 0 || body.velocity.y !== 0)) {
      this.footstepTimer += delta;
      const stepInterval = this.player.stats.isSprinting ? 270 : 400;
      if (this.footstepTimer >= stepInterval) {
        this.footstepTimer = 0;
        const terrain = this.detectCurrentTerrain(this.currentZoneId, this.player.x, this.player.y);
        this.audioManager.playFootstep(terrain);
      }
    } else {
      this.footstepTimer = 0;
    }

    // Xử lý âm thanh bật/tắt đèn lồng & hiệu ứng game feel (Juice)
    if (this.player.stats.isLanternOn !== this.lastLanternState) {
      this.lastLanternState = this.player.stats.isLanternOn;
      this.audioManager.playLanternToggle(this.lastLanternState);
      if (this.lastLanternState) {
        this.createLanternIgniteEffect(this.player.x, this.player.y);
      } else {
        this.createLanternExtinguishEffect(this.player.x, this.player.y);
      }
    }

    // V15-58C & V1.5.4 (HW-FIX-23): Xử lý Nhịp Tim Web Audio động, viền hoảng loạn và micro-tremor camera theo Tinh Thần
    // Ban ngày (DAY) ngoài tự nhiên KHÔNG còn tự động xem là Safe Zone. Tinh Thần thấp tạo kinh dị cả NGÀY và ĐÊM!
    const isSafeVillageZone = isVillageSanctuary(this.currentZoneId) || this.currentZoneId === 'fog_crossing';
    const isNearWarmth = Boolean(this.survivalSystem && this.survivalSystem.isNearWarmth(this.player.x, this.player.y, this.currentZoneId));
    const isSanctuaryCamp = CampSanctuarySystem.getInstance().isPlayerInSanctuary(this.player.x, this.player.y, this.currentZoneId);
    const isBossArena = this.isBossFightActive && this.currentZoneId === 'broken_bell_shrine';
    const isSafeZoneOrCampfire = !isBossArena && (isSafeVillageZone || isNearWarmth || isSanctuaryCamp);

    const comp = this.playerState.stats.composure;

    // Kiểm tra quái vật đang săn đuổi hoặc áp sát trong bán kính 220px (hoặc The Listener trong 260px)
    const distToListener = (this.listenerMonster && this.listenerMonster.active && !this.listenerMonster.isDaylightRetreating())
      ? Math.hypot(this.player.x - this.listenerMonster.x, this.player.y - this.listenerMonster.y)
      : 99999;
    const isListenerNear = distToListener <= 260 && !this.player.stats.isHiding;
    const isWildlifeMonsterNear = Boolean(this.wildlifeSystem?.isMonsterNear(this.player.x, this.player.y, 220));
    const isMonsterChasingNearby = this.isAct5ChaseActive || isBossArena || isListenerNear || isWildlifeMonsterNear;

    // Cập nhật nhịp tim Web Audio động (75 -> 135 BPM) và BGM ducking khi Tinh Thần < 20 (Cả Ngày và Đêm)
    if (!this.isAct5ChaseActive) {
      this.audioManager.updateDynamicHeartbeat(comp, isMonsterChasingNearby, isSafeZoneOrCampfire);
    }

    // Khi Tinh Thần < 15/100 ngoài khu an toàn: Thêm micro-tremor cực nhẹ cho camera (UIScene độc quyền quản lý popup HUD)
    if (!isSafeZoneOrCampfire && comp < 15) {
      this.panicCameraShakeTimer += delta;
      const currentBpm = this.audioManager.getHeartbeatBpm() || 135;
      const shakeInterval = Math.round(60000 / currentBpm);
      if (this.panicCameraShakeTimer >= shakeInterval) {
        this.panicCameraShakeTimer = 0;
        this.cameraSystem.shake(120, 0.0015); // Micro-tremor cực nhẹ, tự động tắt nếu bật Reduced Motion
      }
    } else {
      this.panicCameraShakeTimer = 0;
    }

    // C4-14-B04: Điểm hút mở đầu (30-60s) - Telegraph cành cây gãy & bóng ma thoáng qua tại Fog Crossing
    if (this.currentZoneId === 'fog_crossing' && !this.hasTriggeredAct0Telegraph && this.player && this.player.x >= 175) {
      this.triggerAct0AtmosphereTelegraph();
    }

    // Group 3 — HW-V16-COMPETITION-01: Booth Micro-Guidance hints (một lần duy nhất mỗi phiên)
    this.updateBoothMicroHints();

    // C4-14-B04: Cân bằng nhịp độ Sanctuary an toàn vs Rừng Sương Mù nguy hiểm
    this.updateSanctuaryAndWildernessAtmosphere(delta);

    // Cập nhật hiện tượng The Echo (Tiếng Vọng) (PASS G3)
    const isPlayerLanternLit = Boolean(this.player.stats.isLanternOn && this.player.stats.lanternOil > 0);
    this.echoSystem.update(
      this.player.x,
      this.player.y,
      (msg: string) => {
        if (this.uiScene) {
          this.uiScene.showPopupMessage(`✨ Tiếng Vọng thì thầm: "${msg}"`, 'info', 500);
        }
      },
      this.player.facing,
      isPlayerLanternLit,
      (gazeMsg: string) => {
        if (this.uiScene) {
          this.uiScene.showPopupMessage(gazeMsg);
        }
      }
    );

    // V1.4: Cảm biến Bùa Chuông Cổ phát hiện Ký Ức Echo gần đây
    if (EquipmentSystem.getInstance().hasEchoDetector()) {
      const activeEcho = this.echoSystem.activeEchoContainer;
      if (activeEcho && activeEcho.visible && Math.hypot(this.player.x - activeEcho.x, this.player.y - activeEcho.y) <= 220) {
        const now = Date.now();
        if (now - this.lastCharmEchoVibrateTime >= 6000) {
          this.lastCharmEchoVibrateTime = now;
          this.cameraSystem.shake(150, 0.003);
          if (this.uiScene) {
            this.uiScene.showPopupMessage('🔔 Bùa Chuông rung nhẹ... Có tàn dư Ký Ức (Echo) gần đây!');
          }
        }
      }
    }

    // V1.4 - P8-03: Cập nhật các bó Đuốc Nhựa Thông Cắm Đất (Resin Flare)
    this.updatePlantedFlares();

    // Cập nhật Act 0 tutorial / mở đầu
    this.updateAct0Progression();

    // Cập nhật AI của The Listener (PASS G3 & G4 Chase)
    if (!isUIBusy) {
      this.updateTheListenerAI(delta);
    } else if (this.listenerMonster && this.listenerMonster.body) {
      (this.listenerMonster.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
    }

    this.updateMordricPressurePlates();

    // V1.4: Cập nhật hệ sinh thái sinh vật hoang dã (Quạ Rừng & Bướm Đêm Hổ Phách)
    if (!isUIBusy && this.wildlifeSystem && !DeveloperModeManager.getInstance().isFreezeAI) {
      const isLanternLit = Boolean(this.player.stats.isLanternOn && this.player.stats.lanternOil > 0);
      const lightPos = this.player.getLanternWorldPosition();
      const playerLight = {
        x: isLanternLit && lightPos.isVisible ? lightPos.x : this.player.x,
        y: isLanternLit && lightPos.isVisible ? lightPos.y : this.player.y - 22,
        active: isLanternLit
      };
      const campfirePos = (this.campSystem && this.campSystem.getCampfireRadius() > 0)
        ? { x: 1050, y: 480, active: true }
        : undefined;
      const isSafeVillageZone = isVillageSanctuary(this.currentZoneId) || this.currentZoneId === 'fog_crossing';
      this.wildlifeSystem.update(time, delta, {
        playerX: this.player.x,
        playerY: this.player.y,
        isPlayerSprinting: Boolean(this.player.stats.isSprinting),
        isPlayerAttacking: Boolean(this.player.isAttacking && this.player.isAttacking()),
        timePhase: this.timeSystem ? this.timeSystem.getCurrentPhase() : 'DAY',
        listenerX: this.listenerMonster ? this.listenerMonster.x : undefined,
        listenerY: this.listenerMonster ? this.listenerMonster.y : undefined,
        isListenerActive: (this.currentZoneId === 'crooked_path' || this.currentZoneId === 'deep_forest') && !isSafeVillageZone,
        playerLightPos: playerLight,
        campfirePos: campfirePos,
        camera: this.cameras.main
      });

      // V1.4 - Bước 9: Đồng bộ trạng thái Thức Tỉnh Trùm (Boss Awakening) với VeilSystem & AudioManager
      const bossAwakened = this.isBossFightActive || (this.wildlifeSystem ? this.wildlifeSystem.isBossAwakened() : false);
      if (this.veilSystem) {
        this.veilSystem.setBossAwakened(bossAwakened);
      }
      this.audioManager.setBossAwakeningState(bossAwakened);
      this.updateEncounterHealthHud();

      // V14-P8-14B: Đẩy lùi quái vật nếu xâm nhập vòng bảo hộ của Sanctuary Camp
      const campSanctuary = CampSanctuarySystem.getInstance();
      const allMonsters: any[] = [
        ...this.wildlifeSystem.getSkullWolves(),
        ...this.wildlifeSystem.getShadowCrows(),
        ...this.wildlifeSystem.getFallenKnights(),
        ...this.wildlifeSystem.getDreadHorsemen(),
        ...this.wildlifeSystem.getMistBats(),
        ...this.wildlifeSystem.getWanderingShades(),
        ...this.wildlifeSystem.getGoblinScouts()
      ];
      if (this.wildlifeSystem.getShadowBehemoth()) allMonsters.push(this.wildlifeSystem.getShadowBehemoth());
      if (this.wildlifeSystem.getHoodedKnight()) allMonsters.push(this.wildlifeSystem.getHoodedKnight());
      if (this.listenerMonster) allMonsters.push(this.listenerMonster);
      campSanctuary.applySanctuaryRepulsion(allMonsters);

      const isSanctuaryProtected = campSanctuary.isPlayerInSanctuary(this.player.x, this.player.y, this.currentZoneId);

      // V1.4 - P8-08: Kiểm tra va chạm đòn vồ (Lunge) của Sói Xương với người chơi (Bảo vệ tuyệt đối khi trong Sanctuary Camp)
      if (this.canTakeEncounterDamage() && !this.isGameOverPending && !this.player.isDead() && !this.player.stats.isHiding && !isSanctuaryProtected && !isSafeVillageZone) {
        const wolves = this.wildlifeSystem.getSkullWolves();
        for (const wolf of wolves) {
          if (wolf.active && !wolf.isDefeated && wolf.wolfState === 'lunge' && !wolf.hasHitPlayerInCurrentLunge) {
            const distToPlayer = Math.hypot(this.player.x - wolf.x, this.player.y - wolf.y);
            if (distToPlayer <= 34 && !this.player.isHurt()) {
              wolf.hasHitPlayerInCurrentLunge = true;
              wolf.onLungeHitPlayer();

              // Gây 15 sát thương HP và 15 sát thương Composure
              this.playerState.stats.health = Math.max(0, this.playerState.stats.health - BALANCE_CONFIG.enemies.skull_wolf.contactHpDamage);
              this.playerState.stats.composure = Math.max(5, this.playerState.stats.composure - BALANCE_CONFIG.enemies.skull_wolf.contactComposureDamage);
              this.cameraSystem.shake(220, 0.012);
              this.cameraSystem.flash(180, 160, 20, 20);

              if (this.playerState.stats.health <= 0) {
                this.triggerPlayerDeath('Bị Sói Xương cắn xé trong bóng đêm...');
                return;
              }

              if (this.uiScene) {
                this.uiScene.showPopupMessage('⚠️ SÓI XƯƠNG VỒ TRÚNG! Bật Đèn Lồng [F] hoặc lại gần Lửa Trại để xua đuổi!');
              }

              const pushAngle = Math.atan2(this.player.y - wolf.y, this.player.x - wolf.x);
              this.player.playHurt(Math.cos(pushAngle) * 165, Math.sin(pushAngle) * 165);
            }
          }
        }

        // V1.4 - P8-09: Kiểm tra đòn sà mổ (Dive Attack) của Quạ Bóng Tối
        const shadowCrows = this.wildlifeSystem.getShadowCrows();
        for (const crow of shadowCrows) {
          if (crow.active && !crow.isDefeated && crow.crowState === 'dive_attack') {
            const dist = Math.hypot(this.player.x - crow.x, this.player.y - crow.y);
            if (dist <= 30 && !this.player.isHurt()) {
              this.playerState.stats.health = Math.max(0, this.playerState.stats.health - BALANCE_CONFIG.enemies.shadow_crow.contactHpDamage);
              this.playerState.stats.composure = Math.max(5, this.playerState.stats.composure - BALANCE_CONFIG.enemies.shadow_crow.contactComposureDamage);
              this.cameraSystem.shake(160, 0.008);
              this.player.playHurt();
              if (this.uiScene) {
                this.uiScene.showPopupMessage('⚠️ Quạ Bóng Tối sà xuống cắn xé! Bật Đèn Lồng [F] ngay để xua đuổi!');
              }
              crow.takeDamage(0);
            }
          }
        }

        // V1.4 - P8-09: Kiểm tra đòn đập địa chấn (Combo Slam) của Trùm Bóng Tối Khổng Lồ
        const behemoth = this.wildlifeSystem.getShadowBehemoth();
        if (behemoth && behemoth.active && !behemoth.isDefeated && behemoth.isSlamActive() && !behemoth.hasSlamHit) {
          const dist = Math.hypot(this.player.x - behemoth.x, this.player.y - behemoth.y);
          if (dist <= 90 && !this.player.isHurt()) {
            behemoth.hasSlamHit = true;
            this.playerState.stats.health = Math.max(0, this.playerState.stats.health - BALANCE_CONFIG.enemies.shadow_behemoth.contactHpDamage);
            if (!EquipmentSystem.getInstance().hasBossPanicImmunity()) {
              this.playerState.stats.composure = Math.max(5, this.playerState.stats.composure - BALANCE_CONFIG.enemies.shadow_behemoth.contactComposureDamage);
            }
            this.cameraSystem.shake(350, 0.02);
            this.cameraSystem.flash(200, 160, 0, 40);
            const pushAngle = Math.atan2(this.player.y - behemoth.y, this.player.x - behemoth.x);
            this.player.playHurt(Math.cos(pushAngle) * 210, Math.sin(pushAngle) * 210);
            if (this.playerState.stats.health <= 0) {
              this.triggerPlayerDeath('Bị Trùm Bóng Tối Khổng Lồ nghiền nát trong màn đêm...');
              return;
            }
            if (this.uiScene) {
              this.uiScene.showPopupMessage('⚠️ CHẤN ĐỘNG ĐỊA CHẤN TỪ TRÙM BÓNG TỐI! Hãy lùi xa khi mặt đất chấn động!');
            }
          }
        }

        // V1.4 - P8-10: Kiểm tra đòn chém kiếm của Hiệp Sĩ Sa Ngã
        const fallenKnights = this.wildlifeSystem.getFallenKnights();
        for (const fk of fallenKnights) {
          if (this.player.isHurt() || !fk.canStrike(this.player.x, this.player.y)) continue;
          fk.hasHitPlayerInCurrentAttack = true;
          if (!this.player.playHurt(undefined, undefined, fk)) continue;
          const damage = fk.strikeDamage;
          this.playerState.stats.health = Math.max(0, this.playerState.stats.health - damage.hp);
          this.playerState.stats.composure = Math.max(5, this.playerState.stats.composure - damage.composure);
          this.cameraSystem.shake(200, 0.01);
          if (this.playerState.stats.health <= 0) {
            this.triggerPlayerDeath('Bị nhát kiếm của hiệp sĩ kết liễu...');
            return;
          }
          this.uiScene?.showPopupMessage('⚠️ Hãy phản công khi hiệp sĩ hồi sức!');
        }

        // V1.4 - P8-10: Kiểm tra cú húc càn quét của Kỵ Binh Hắc Ám
        const dreadHorsemen = this.wildlifeSystem.getDreadHorsemen();
        for (const dh of dreadHorsemen) {
          if (this.player.isHurt() || !dh.canStrike(this.player.x, this.player.y)) continue;
          dh.hasHitPlayerInCurrentCharge = true;
          const heading = dh.chargeHeading;
          if (!this.player.playHurt(heading.x * 190, heading.y * 190, dh)) continue;
          const damage = dh.strikeDamage;
          this.playerState.stats.health = Math.max(0, this.playerState.stats.health - damage.hp);
          this.playerState.stats.composure = Math.max(5, this.playerState.stats.composure - damage.composure);
          this.cameraSystem.shake(260, 0.015);
          if (this.playerState.stats.health <= 0) {
            this.triggerPlayerDeath('Bị vó ngựa Kỵ Binh Hắc Ám nghiền nát trên đường mòn...');
            return;
          }
          this.uiScene?.showPopupMessage('⚠️ Kỵ Binh vừa lao tới! Hãy né khỏi đường phi của ngựa.');
        }

        // V1.4 - P8-10: Kiểm tra nhát chém cuồng nộ của Chỉ Huy Hiệp Sĩ Trùm Mũ
        const hoodedBoss = this.wildlifeSystem.getHoodedKnight();
        if (hoodedBoss?.active && !hoodedBoss.isDefeated && !this.player.isHurt() &&
            hoodedBoss.canSlashHit(this.player.x, this.player.y)) {
          hoodedBoss.hasHitPlayerInCurrentAttack = true;
          const angle = Math.atan2(this.player.y - hoodedBoss.y, this.player.x - hoodedBoss.x);
          if (this.player.playHurt(Math.cos(angle) * 155, Math.sin(angle) * 155, hoodedBoss)) {
            const balance = BALANCE_CONFIG.enemies.hooded_knight;
            this.playerState.stats.health = Math.max(0, this.playerState.stats.health - balance.slashHpDamage);
            this.playerState.stats.composure = Math.max(5, this.playerState.stats.composure - balance.slashComposureDamage);
            this.cameraSystem.shake(320, 0.018);
            this.cameraSystem.flash(180, 140, 20, 20);
            if (this.playerState.stats.health <= 0) {
              this.triggerPlayerDeath('Gục ngã trước nhát chém cuồng bạo của Kỵ Sĩ Trùm Mũ...');
              return;
            }
            if (this.uiScene) {
              this.uiScene.showPopupMessage('⚠️ NHÁT CHÉM TÀ ÁC TỪ KỴ SĨ TRÙM MŨ! Bật Vòng Sáng Hộ Tâm [F] ngắt chiêu của hắn!');
            }
          }
        }
      }
    }

    // V15-58A: Quản lý thực thể "Ảo Ảnh Hiệp Sĩ Sa Ngã" (Fallen Knight Apparition) khi Tinh Thần xuống thấp
    this.updateFallenKnightApparitions(dt, time, delta);

    // V15-58B: Quản lý bẫy tương tác giả "Tiếng Gọi Trong Sương" (Quy Tắc Máu Số 1)
    this.updateWhisperTrapLogic(dt);

    // Cập nhật logic truy đuổi Act 5 Climax
    this.updateAct5ChaseLogic();

    // Kiểm tra Câu đố 1: Chiếc Đèn Thứ Hai Trong Sương (Quy Tắc 2)
    this.puzzleSystem.checkFakeLanternProximity(this.player.x, this.player.y, (failMsg: string) => {
      this.cameraSystem.shake(300, 0.01);
      this.cameraSystem.flash(400, 26, 188, 156);
      if (this.uiScene) {
        this.uiScene.showPopupMessage(failMsg);
      }
      // Teleport Satyr trở lại đầu con đường rừng (X: 1660, Y: 280)
      this.player.setPosition(1660, 280);
    });

    // HW-DEV05-Q4 (M6-M8): Cập nhật hệ thống Giải Đố 5 loại, Cổ Vật & Khu Vực Bí Mật
    if (this.worldExplorationSystem && this.player) {
      const isNightNow = this.timeSystem?.getCurrentPhase?.() === 'NIGHT';
      const isLanternNow = Boolean(this.player.stats.isLanternOn && this.player.stats.stamina >= 5);
      this.worldExplorationSystem.update(
        this.currentZoneId,
        this.player.x,
        this.player.y,
        isLanternNow,
        isNightNow,
        time
      );
    }

    // Kiểm tra ném mồi tiếng động [Phím Q]
    this.handleNoiseLureThrow();

    // C4-12-29 / V15-27: Throttled Camera Frustum Culling (chạy mỗi 75ms thay vì mỗi frame 16ms để tiết kiệm CPU)
    this.cullingTimer += delta;
    if (this.cullingTimer >= 75) {
      this.cullingTimer = 0;
      this.worldBuilder.updateCameraCulling(this.cameras.main);
      this.updateEntityCameraCulling();
    }

    // C4-13-02 / V14-P8-11: Luôn bảo đảm thuộc tính visible và alpha của nhân vật được giữ bật khi không ẩn nấp
    if (this.player && !this.player.stats.isHiding) {
      if (!this.player.visible) this.player.setVisible(true);
      if (!this.player.active) this.player.setActive(true);
      if (!this.player.isHurt() && this.player.alpha < 1) this.player.setAlpha(1);
    }

    // C4-13-02: Tự động giảm độ đậm (alpha = 0.35) của tán cây khi nhân vật đi bên dưới
    this.worldBuilder.updateCanopyTransparency(this.player.x, this.player.y);

    // C4-13-16: Kiểm tra nếu nhân vật đi ngược kịch về rào chắn phía Tây đầu game (fog_crossing)
    if (this.currentZoneId === 'fog_crossing' && this.player) {
      const foot = this.player.getFootPosition();
      if (foot.x <= 75 && foot.y >= 120 && foot.y <= 248) {
        this.triggerWestBarrierThought(false);
      }
    }

    // V152-03: Kiểm tra Cổng Đông khi CHƯA mở (#11) - Nhắc nhở cooldown 3s, không giật lùi, không inputLocked
    if (this.currentZoneId === 'bellhollow' && this.player && !this.playerState.isEastGateUnlocked()) {
      const foot = this.player.getFootPosition();
      if (foot.x >= 1440 && foot.x <= 1500 && Math.abs(foot.y - 280) <= 45) {
        const now = Date.now();
        if (now - this.lastEastGateReminderTime >= 3000) {
          this.lastEastGateReminderTime = now;
          if (this.uiScene) {
            this.uiScene.showPopupMessage('🔒 Cổng Đông đang khóa chặt! Hãy hoàn tất hội thoại mở cổng với Garth, Edda hoặc Neris.');
          }
        }
      }
    }

    // Kiểm tra NPC và tương tác gần
    this.worldBuilder.updateSanctumAtmosphere(delta);
    this.lastVigil?.update(delta);
    this.handleInteractions(delta);

    // Cập nhật hiệu ứng sương mù động & đom đóm (PASS T17 & C4-12-29)
    this.updateFogOfWar();
    this.updateFireflies(time);

    // V1.4: Tự động kiểm tra giáng cấp đồ họa (Auto-Fallback) khi FPS < 38 trong 4 giây liên tục
    const autoFallbackResult = GraphicsQualitySystem.getInstance().updateAutoFallback(this.game.loop.actualFps, delta);
    if (autoFallbackResult.fallbackOccurred && autoFallbackResult.newLevel) {
      const newSettings = GraphicsQualitySystem.getInstance().getSettings();
      this.applyGraphicsQuality(newSettings);
      if (this.uiScene) {
        this.uiScene.showPopupMessage(
          `⚙️ TỰ ĐỘNG TỐI ƯU ĐỒ HỌA [${autoFallbackResult.newLevel}]: Đã kích hoạt bộ đệm ánh sáng ${newSettings.lightingScale}x để ổn định 60 FPS!`
        );
      }
    }

    // Cập nhật F4 & F9 Debug Overlays
    this.debugOverlay?.update(this.currentZoneId);
    this.hitboxInspector?.update(this.currentZoneId, delta);
    if (this.devManagerState !== DeveloperModeManager.getInstance().isEnabled) this.syncDeveloperModeUI();
    // V15-34: Bắt phím tắt F8 Gỡ Kẹt Về Điểm An Toàn cho người chơi
    if (!this.isDebugBoxesVisible && this.f8Key && Phaser.Input.Keyboard.JustDown(this.f8Key)) {
      this.emergencyUnstuckPlayer();
    }

    // V152-03: Chốt kẹp tọa độ nhân vật an toàn 100%, chống văng khỏi rìa đất ra khoảng đen vô tận
    this.clampPlayerToZoneBounds();

    // V15-39: Điều phối Nhạc Nền BGM nghệ thuật theo vùng và bối cảnh
    this.updateBGMState(time, delta);
  }

  /**
   * V152-03: Chốt kẹp tọa độ nhân vật an toàn 100%, chống rơi/văng khỏi rìa đất ra khoảng đen vô tận
   */
  private clampPlayerToZoneBounds(): void {
    if (!this.player || this.isTransitioning) return;

    const bounds = this.worldBuilder.getZone(this.currentZoneId)?.bounds;
    if (!bounds) return;
    let minX = bounds.x, maxX = bounds.x + bounds.width - 0.01;
    let minY = bounds.y, maxY = bounds.y + bounds.height - 0.01;

    switch (this.currentZoneId) {
      case 'fog_crossing':
        minX = 24; maxX = 480; minY = 28; maxY = 330;
        break;
      case 'bellhollow':
        minX = 480; maxX = 1599; minY = 26; maxY = 559;
        break;
      case 'sanctuary_farm':
        minX = 472; maxX = 1120; minY = 550; maxY = 1030;
        break;
      case 'outer_woods':
        minX = 1120; maxX = 1599; minY = 560; maxY = 1030;
        break;
      case 'crooked_path':
        minX = 1600; maxX = 2879; minY = 0; maxY = 620;
        break;
      case 'deep_forest':
        minX = bounds.x + 10; maxY = bounds.y + bounds.height - 1;
        break;
      case 'silent_mire':
        minX = 2880; maxX = 3999; minY = 140; maxY = 733;
        break;
      case 'ancient_rune_puzzle':
        minX = bounds.x - 1; maxX = bounds.x + bounds.width; minY = bounds.y - 30; maxY = bounds.y + bounds.height + 50;
        break;
      case 'broken_bell_shrine':
        minX = 3990; minY = bounds.y + 94; maxY = bounds.y + bounds.height - 94;
        break;
      case 'sub_bell_workshop':
        minX = bounds.x + 16; maxX = bounds.x + bounds.width - 16; minY = bounds.y + 8; maxY = bounds.y + bounds.height - 16;
        break;
    }

    const curX = this.player.x;
    const curY = this.player.y;
    const clampedX = Phaser.Math.Clamp(curX, minX, maxX);
    const clampedY = Phaser.Math.Clamp(curY, minY, maxY);

    if (clampedX !== curX || clampedY !== curY) {
      this.player.setPosition(clampedX, clampedY);
      if (this.player.body) {
        const body = this.player.body as Phaser.Physics.Arcade.Body;
        if ((curX < minX && body.velocity.x < 0) || (curX > maxX && body.velocity.x > 0)) {
          body.velocity.x = 0;
        }
        if ((curY < minY && body.velocity.y < 0) || (curY > maxY && body.velocity.y > 0)) {
          body.velocity.y = 0;
        }
      }
    }
  }

  /**
   * V15-39: Điều phối Nhạc Nền BGM tự động theo phân khu, bối cảnh và trạng thái hiểm nguy
   */
  private updateBGMState(time: number, _delta: number): void {
    if (time - this.lastBGMCheckTime < 250) return;
    this.lastBGMCheckTime = time;

    if (!this.player || !this.audioManager) return;
    const phase = this.timeSystem ? this.timeSystem.getCurrentPhase() : 'DAY';

    // 1. Kiểm tra trạng thái hiểm nguy cao (Boss thức tỉnh, Đấu trùm, Quái truy đuổi sát nút, Act 5 Chase)
    const isListenerChasing = Boolean(
      this.listenerMonster &&
      this.listenerMonster.ai &&
      (this.listenerMonster.ai as any).state === 'CHASE'
    );
    const isBossAwakened = Boolean(this.wildlifeSystem && (this.wildlifeSystem as any).isBossAwakened && (this.wildlifeSystem as any).isBossAwakened());
    const isHighDanger = Boolean(
      this.isBossFightActive ||
      isBossAwakened ||
      this.isAct5ChaseActive ||
      isListenerChasing
    );

    if (isHighDanger) {
      this.audioManager.setBGMSuppressed(true, 0.8);
      return;
    } else {
      this.audioManager.setBGMSuppressed(false, 1.5);
    }

    // 2. Khi người chơi đang mở đọc Trang Giấy Cổ / Mẩu Nhật Ký Cũ Bị Rách
    const isReadingPaper = Boolean(
      (this.uiScene && this.uiScene.tornPageModal && this.uiScene.tornPageModal.isOpen) ||
      (this.uiScene && (this.uiScene as any).paperNoteModal && (this.uiScene as any).paperNoteModal.isOpen)
    );
    if (isReadingPaper) {
      this.audioManager.playBGM('bgm_forgotten_orchard', 1.5, 0.65);
      return;
    }

    // 3. V15-37 & V152-02: Khu vực Trạm Lửa Rừng Tĩnh Lặng của Sir Vaelen (bán kính 180px quanh đốm lửa 1470, 710 & Sir Vaelen 1435, 705)
    const distToHearth = Math.hypot(this.player.x - 1470, this.player.y - 710);
    const distToVaelen = Math.hypot(this.player.x - 1435, this.player.y - 705);
    const isNearVaelenBonfire = Math.min(distToHearth, distToVaelen) <= 180 || distToVaelen <= 180;

    if (isNearVaelenBonfire) {
      // V152-02: Cô lập hoàn toàn âm thanh tại Trạm Lửa Sir Vaelen (#10), chỉ phát duy nhất bgm_knights_quiet_fire trong trẻo
      this.audioManager.setSanctuaryMusicOnly(true, 1.2);
      // Tự động chuyển êm (crossfade) sang bản nhạc bgm_knights_quiet_fire (ngày) & bgm_embervale (đêm) bên bếp lửa
      return;
    } else {
      if (this.audioManager.isSanctuaryActive()) {
        this.audioManager.setSanctuaryMusicOnly(false, 1.2);
      }
    }

    // 4. Khám phá Xưởng Chuông Bỏ Hoang & Hầm Rễ Cổ
    if (this.currentZoneId === 'sub_bell_workshop' || this.currentZoneId === 'sub_root_cellar') {
      this.audioManager.playBGM('bgm_forgotten_orchard', 1.5, 0.7);
      return;
    }

    // 5. Khám phá Khoảng Trống Thì Thầm (Whispering Clearing)
    if (this.currentZoneId === 'sub_whispering_clearing') {
      this.audioManager.playBGM('bgm_evergrove', 1.5, 0.75);
      return;
    }

    // 6. Dạo bước ban ngày tại Rừng Ngoài (Outer Woods, khi không phải ban đêm)
    if (this.currentZoneId === 'outer_woods' && phase !== 'NIGHT') {
      this.audioManager.playBGM('bgm_beyond_the_hills', 1.5, 0.7);
      return;
    }

    // 7. Các khu vực khác (Làng Bellhollow, Đầm lầy tĩnh lặng, Giao lộ sương, v.v.): Fade-out dừng BGM
    // để nhường trọn vẹn không gian cho hệ thống Ambience đặc trưng từng vùng
    this.audioManager.stopBGM(1.5);
  }

  /**
   * V15-29: Bật/Tắt Chế độ Debug Khung Tương Tác [F9] cho Quản trị viên
   */
  public toggleDebugInteractionBoxes(): void {
    const manager = DeveloperModeManager.getInstance();
    manager.setEnabled(!manager.isEnabled);
    this.syncDeveloperModeUI();
  }

  public isDebugObjectPicking(): boolean {
    return this.hitboxInspector?.isPicking() ?? false;
  }

  private devManagerState = false;
  private syncDeveloperModeUI(): void {
    const enabled = DeveloperModeManager.getInstance().isEnabled;
    this.devManagerState = enabled;
    this.isDebugBoxesVisible = enabled;
    this.hitboxInspector?.setDebugEnabled(enabled);
    if (enabled) this.devPanel?.show(); else this.devPanel?.hide();
  }

  /**
   * V1.4: Áp dụng cài đặt chất lượng đồ họa mới (HIGH / MEDIUM / LOW)
   */
  public applyGraphicsQuality(settings: GraphicsQualitySettings): void {
    if (this.fogOfWarLayer) {
      this.fogOfWarLayer.resize(settings.bufferWidth, settings.bufferHeight);
      this.fogOfWarLayer.setDisplaySize(1280, 720);
      this.lastFowScreenX = -9999; // Ép vẽ lại FOW ngay lập tức
    }
    if (this.fireflyGfx && settings.maxFireflies <= 0) {
      this.fireflyGfx.clear();
      this.firefliesDrawnCount = 0;
    }
  }

  private updateAct0Progression(): void {
    const canCompleteAct0 =
      this.currentZoneId === 'fog_crossing' &&
      !this.playerState.isQuestTaskCompleted('Q00_WAKE_UP', 't2') &&
      this.playerState.currentQuestId === 'Q01_MEET_EDDA';
    if (this.isAct0IntroPending && !this.act0TutorialDone && canCompleteAct0 && this.player.x >= 280) {
      this.act0TutorialDone = true;
      if (this.act0EchoGfx) {
        this.tweens.add({
          targets: this.act0EchoGfx,
          alpha: 0,
          duration: 900,
          onComplete: () => {
            this.act0EchoGfx?.destroy();
          }
        });
      }

      if (this.uiScene) {
        this.uiScene.showPopupMessage('Echo: “Đi theo tiếng chuông... Làng Bellhollow ở ngay phía trước...”');
      }

      // Đánh dấu hoàn thành Hồi 0
      this.playerState.completeQuestTask('Q00_WAKE_UP', 't1');
      this.playerState.completeQuestTask('Q00_WAKE_UP', 't2');
      this.playerState.setCurrentQuest('Q01_MEET_EDDA');

      // Tự động lưu checkpoint Act 0
      SaveManager.saveGame('HỒI 0 HOÀN THÀNH (CỔNG LÀNG BELLHOLLOW)', 'bellhollow', this.player.x, this.player.y);
    }
  }

  private updateTheListenerAI(delta: number): void {
    if (!this.listenerMonster) {
      if (this.veilSystem) {
        this.veilSystem.updateRainThreatVisualIndicator(9999, false);
      }
      return;
    }
    const isUIBusy = (this.uiScene && this.uiScene.isAnyModalOpen) ||
                     (this.endingSystem && this.endingSystem.isEndingActive) ||
                     (this.dialogueSystem && this.dialogueSystem.isActive);
    if (isUIBusy || (this.endingSystem && this.endingSystem.isEndingActive) || this.isGameOverPending || (this.player && this.player.isDead())) {
      this.listenerMonster.setVelocity(0, 0);
      this.listenerMonster.ai.resetToPatrol();
      if (this.veilSystem) {
        this.veilSystem.updateRainThreatVisualIndicator(9999, false);
      }
      return;
    }

    const currentPhase = this.timeSystem ? this.timeSystem.getCurrentPhase() : 'DAY';
    const isLanternLit = Boolean(this.playerState.stats.isLanternOn);
    if (currentPhase !== 'NIGHT' && this.listenerMonster.isDaylightAmbushing() && !this.canEncounterListener()) {
      this.listenerMonster.retreatInDaylight(true);
    }
    if (DeveloperModeManager.getInstance().isFreezeAI) this.listenerMonster.setVelocity(0, 0);
    else this.listenerMonster.update(delta, this.player.x, this.player.y, this.player.stats.isHiding, this.player.isDead(), currentPhase, isLanternLit);
    if (currentPhase !== 'NIGHT' && !this.isAct5ChaseActive) this.checkListenerDaylightSighting();

    // C4-13-05 & C4-132-05: Toàn bộ Làng Bellhollow và khu vực cổng làng là Khu Vực An Toàn (Safe Zone)
    const isPlayerInSafeZone = isVillageSanctuary(this.currentZoneId) || this.currentZoneId === 'fog_crossing';

    // V14-P7-01: Chỉ báo thị giác nguy hiểm (Visual Threat Accessibility Indicator) khi mưa sương át âm thanh
    if (this.veilSystem) {
      const dist = (this.listenerMonster && !isPlayerInSafeZone && !this.listenerMonster.isDaylightRetreating())
        ? Math.hypot(this.player.x - this.listenerMonster.x, this.player.y - this.listenerMonster.y)
        : 9999;
      if (dist < 380) {
        this.playerState.observeCreature('listener');
      }
      const isRaining = this.weatherSystem ? this.weatherSystem.isRaining() : false;
      this.veilSystem.updateRainThreatVisualIndicator(dist, isRaining);
    }

    // Nếu người chơi chạy nhanh (Sprint) tạo ra tiếng ồn bước chân trong khu vực rừng
    if (this.player.stats.isSprinting && !isPlayerInSafeZone) {
      this.stepNoiseTimer += delta;
      if (this.stepNoiseTimer >= 350) {
        this.stepNoiseTimer = 0;
        const rainDampening = this.weatherSystem ? this.weatherSystem.getFootstepNoiseDampening() : 1.0;
        const equipMultiplier = EquipmentSystem.getInstance().getNoiseRadiusMultiplier();
        const effectiveVolume = 1.0 * rainDampening * equipMultiplier;
        this.emitNoiseWave(this.player.x, this.player.y, effectiveVolume);
        this.listenerMonster.hearSound(this.player.x, this.player.y, effectiveVolume);
      }
    }
  }

  private emitNoiseWave(x: number, y: number, _vol: number): void {
    // C4-13-18: Tuyệt đối không phát sóng âm vòng tròn xanh dương ở các khu vực an toàn (làng Bellhollow, nông trại)
    // hoặc khi đứng gần NPC để tránh hiển thị ngoài ý muốn dưới chân nhân vật
    if (this.currentZoneId === 'bellhollow' || this.currentZoneId === 'sanctuary_farm') {
      return;
    }

    const wave = this.add.graphics();
    wave.lineStyle(1, 0x3498db, 0.7);
    wave.strokeCircle(x, y, 6);
    wave.setDepth(y);

    this.tweens.add({
      targets: wave,
      alpha: 0,
      scaleX: 2.8,
      scaleY: 2.8,
      duration: 500,
      ease: 'Quad.easeOut',
      onComplete: () => wave.destroy(),
      onStop: () => wave.destroy()
    });

    // C4-132-05: Tự hủy tối đa 800ms
    this.time.delayedCall(800, () => {
      if (wave && wave.active) {
        wave.destroy();
      }
    });
  }

  // C4-132-01: Xử lý tác động thực tế của đòn tấn công tự vệ (Satyr vung vũ khí)
  private attackReachesBoss(
    hitbox: PlayerAttackHitbox,
    boss: { x: number; y: number; body: unknown }
  ): boolean {
    const body = boss.body;
    if (!(body instanceof Phaser.Physics.Arcade.Body) || !body.enable) return false;
    if (!hitbox.isAoE) {
      const forwardX = hitbox.x - hitbox.playerX;
      const forwardY = hitbox.y - hitbox.playerY;
      if ((boss.x - hitbox.playerX) * forwardX + (boss.y - hitbox.playerY) * forwardY < 0) {
        return false;
      }
    }

    const closestX = Phaser.Math.Clamp(hitbox.x, body.left, body.right);
    const closestY = Phaser.Math.Clamp(hitbox.y, body.top, body.bottom);
    return Math.hypot(hitbox.x - closestX, hitbox.y - closestY) <= hitbox.radius;
  }

  private handlePlayerAttackHitbox(hitbox: PlayerAttackHitbox): void {
    const weaponDef = hitbox.weapon || EquipmentSystem.getInstance().getActiveWeaponDef();
    const baseDmg = weaponDef.damage || 1;
    const atkMult = hitbox.damageMultiplier ?? (hitbox.isWeaponArt ? 2.8 : hitbox.isHeavy ? 2.2 : 1.0);
    const scaledDmg = Math.max(1, Math.round(baseDmg * atkMult));
    const noiseRad = weaponDef.noiseRadius || 120;
    const soundVol = noiseRad / 120;
    let didHitAny = this.lastVigil?.strike(hitbox,scaledDmg) ?? false;
    if (didHitAny) {
      this.createHitSpark(hitbox.x, hitbox.y);
      this.triggerCombatHitFeel(Boolean(hitbox.isHeavy || hitbox.isWeaponArt || hitbox.skill));
    }
    this.createSlashArc(hitbox);

    // 1. V1.4 - P8-03: Mọi cú vung vũ khí đều phát ra sóng âm bán kính 120px báo động The Listener ở gần
    this.emitNoiseWave(hitbox.playerX, hitbox.playerY, soundVol);
    if (this.listenerMonster && typeof this.listenerMonster.hearSound === 'function') {
      this.listenerMonster.hearSound(hitbox.playerX, hitbox.playerY, soundVol, hitbox.playerX, hitbox.playerY);
    }

    // Làm kinh động đàn quạ trong phạm vi tiếng ồn của vũ khí (120px)
    if (this.wildlifeSystem) {
      this.wildlifeSystem.spookCrowsNear(hitbox.playerX, hitbox.playerY, noiseRad, 'player_attack');
    }

    // 2. Quét thực thể The Listener trong tầm quét bán kính hitbox
    if (this.listenerMonster?.active && this.listenerMonster.body?.enable && !this.listenerMonster.isDaylightRetreating()) {
      const distToListener = Math.hypot(this.listenerMonster.x - hitbox.x, this.listenerMonster.y - hitbox.y);
      if (distToListener <= hitbox.radius + 24) {
        const now = Date.now();
        // Cooldown chống spam stagger (1.0s)
        if (now - this.lastMonsterStaggerTime >= 1000) {
          this.lastMonsterStaggerTime = now;

          // Hiệu ứng tia sáng va chạm (Clash hit spark)
          this.createHitSpark(hitbox.x, hitbox.y);

          // V1.4 - P8-03: Kẻ địch phát hiệu ứng chớp đỏ (hurt flash: setTint(0xff3333) trong 160ms)
          if (typeof (this.listenerMonster as any).setTint === 'function') {
            (this.listenerMonster as any).setTint(0xff3333);
            this.time.delayedCall(160, () => {
              if (this.listenerMonster && this.listenerMonster.active) {
                if (typeof (this.listenerMonster as any).clearTint === 'function') {
                  (this.listenerMonster as any).clearTint();
                }
              }
            });
          }

          // V1.4 - P8-03: Đẩy lùi (Knockback) theo hướng đánh và làm choáng (Stagger) theo chỉ số vũ khí
          const angle = Math.atan2(this.listenerMonster.y - hitbox.playerY, this.listenerMonster.x - hitbox.playerX);
          const knockbackDist = weaponDef.knockbackDistance || weaponDef.knockback || 20;
          const knockbackSpeed = weaponDef.knockback;
          this.listenerMonster.x += Math.cos(angle) * knockbackDist;
          this.listenerMonster.y += Math.sin(angle) * knockbackDist;

          const body = this.listenerMonster.body as Phaser.Physics.Arcade.Body;
          if (body) {
            body.setVelocity(Math.cos(angle) * knockbackSpeed * 6, Math.sin(angle) * knockbackSpeed * 6);
          }

          const staggerDur = weaponDef.staggerDuration;
          didHitAny = true;
          this.listenerMonster.triggerAttackCooldown(staggerDur + 800);

          this.time.delayedCall(staggerDur, () => {
            if (this.listenerMonster && this.listenerMonster.active && this.listenerMonster.body) {
              (this.listenerMonster.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
            }
          });

          if (this.uiScene) {
            this.uiScene.showPopupMessage(`Đòn ${weaponDef.name} trúng đích! (${weaponDef.damage} sát thương) — Kẻ Lắng Nghe bị đẩy lùi!`);
          }
        }
      }
    }

    // 3. Quét The Echo nếu đang hiển thị
    if (this.echoSystem) {
      const echoContainer = (this.echoSystem as any).activeEchoContainer as Phaser.GameObjects.Container | undefined;
      if (echoContainer && echoContainer.visible) {
        const distToEcho = Math.hypot(echoContainer.x - hitbox.x, echoContainer.y - hitbox.y);
        if (distToEcho <= hitbox.radius + 20) {
          this.createHitSpark(hitbox.x, hitbox.y);
          this.tweens.add({
            targets: echoContainer,
            alpha: 0,
            duration: 300,
            onComplete: () => {
              echoContainer.setVisible(false);
            }
          });
          if (this.uiScene) {
            this.uiScene.showPopupMessage('Bóng hình Tiếng Vọng tan biến vào màn sương...');
          }
        }
      }
    }

    // V15-46: Tác động chém vũ khí trực tiếp vào 3 Trụ Phong Ấn Mạch Rễ
    if (this.isBossFightActive && this.runePillarTargets && this.runePillarTargets.length > 0) {
      for (const pillar of this.runePillarTargets) {
        if (!pillar.isShattered) {
          const distPillar = Math.hypot(pillar.x - hitbox.x, pillar.y - hitbox.y);
          if (distPillar <= hitbox.radius + 40) {
            this.createHitSpark(hitbox.x, hitbox.y);
            this.audioManager.playInteract();
            const dmg = scaledDmg;
            didHitAny = true;
            pillar.hp = Math.max(0, pillar.hp - dmg);

            // Rung giật nhẹ trụ khi trúng đòn
            if (pillar.graphics) {
              this.tweens.add({
                targets: pillar.graphics,
                x: pillar.graphics.x + 4,
                duration: 50,
                yoyo: true
              });
            }

            if (this.uiScene) {
              if (pillar.hp <= 0) {
                this.uiScene.showPopupMessage(`💥 Đòn ${weaponDef.name} đánh sập hoàn toàn ${pillar.name}!`);
              } else {
                this.uiScene.showPopupMessage(`Đòn ${weaponDef.name} đánh vào ${pillar.name}! (-${dmg} HP, còn ${pillar.hp}/${pillar.maxHp} HP)`);
              }
            }

            if (pillar.hp <= 0) {
              this.handleShatterRunePillar(pillar);
            }
          }
        }
      }
    }

    // 4. V1.4 - P6 & V15-46: Tác động lên Kẻ Nuốt Tiếng Chuông (Mire Warden Boss)
    if (this.isBossFightActive && this.mireWardenBoss && this.mireWardenBoss.active) {
      if (this.attackReachesBoss(hitbox, this.mireWardenBoss)) {
        this.createHitSpark(hitbox.x, hitbox.y);
        this.audioManager.playInteract();

        const allPillarsShattered = this.runePillarTargets.length > 0 && this.runePillarTargets.every(p => p.isShattered);
        if (this.mireWardenBoss.isShieldBroken || allPillarsShattered) {
          // V15-46: Boss đã vỡ khiên: nhận sát thương thực tế từ vũ khí!
          const dmg = scaledDmg;
          didHitAny = true;
          const hitOk = this.mireWardenBoss.takeDamage(dmg, hitbox.playerX, hitbox.playerY);
          if (hitOk && this.uiScene) {
            this.uiScene.showPopupMessage(`⚔️ Chém trúng Kẻ Nuốt Tiếng Chuông! (-${dmg} HP, Boss còn ${this.mireWardenBoss.bossHp}/${this.mireWardenBoss.maxBossHp} HP)`);
          }
          if (this.mireWardenBoss.bossHp <= 0) {
            this.finishMireWardenDefeat();
          }
        } else if (this.mireWardenBoss.isStaggered) {
          this.handleBossSealInteraction();
        } else {
          // V15-45: Hiển thị chỉ dẫn "Bất khả xâm phạm!" trên đầu Boss và popup thông báo
          this.mireWardenBoss.showInvulnerableWarning();
          if (this.uiScene) {
            this.uiScene.showPopupMessage('🛡️ Bất khả xâm phạm! Hãy phá hủy 3 Trụ Phong Ấn ở góc quảng trường trước.');
          }
        }
        this.mireWardenBoss.hearSound(hitbox.playerX, hitbox.playerY, false);
      }
    }

    // 5. V1.4 - P8-08: Tác động lên Sói Xương (Skull Wolves) khi trong tầm chém
    if (this.wildlifeSystem) {
      const wolves = this.wildlifeSystem.getSkullWolves();
      for (const wolf of wolves) {
        if (wolf.active && !wolf.isDefeated && wolf.wolfState !== 'dissolve') {
          const distToWolf = Math.hypot(wolf.x - hitbox.x, wolf.y - hitbox.y);
          if (distToWolf <= hitbox.radius + 28) {
            this.createHitSpark(hitbox.x, hitbox.y);
            const dmg = scaledDmg;
            didHitAny = true;
            wolf.takeDamage(dmg, hitbox.playerX, hitbox.playerY);
            if (this.uiScene) {
              if (wolf.currentHp <= 0) {
                this.uiScene.showPopupMessage('💀 Hạ gục Sói Xương! Thu thập được Nanh Xương Cổ!');
              } else {
                this.uiScene.showPopupMessage(`Đòn ${weaponDef.name} chém trúng Sói Xương! (-${dmg} HP)`);
              }
            }
          }
        }
      }
    }

    // 6. V1.4 - P8-09: Tác động lên Quạ Bóng Tối (Shadow Crow) khi vung chém
    if (this.wildlifeSystem) {
      const shadowCrows = this.wildlifeSystem.getShadowCrows();
      for (const crow of shadowCrows) {
        if (crow.active && !crow.isDefeated && crow.crowState !== 'dissolve') {
          const distToCrow = Math.hypot(crow.x - hitbox.x, crow.y - hitbox.y);
          if (distToCrow <= hitbox.radius + 24) {
            this.createHitSpark(hitbox.x, hitbox.y);
            didHitAny = true;
            crow.takeDamage(scaledDmg);
            if (this.uiScene) {
              this.uiScene.showPopupMessage('⚔ Đánh trúng Quạ Bóng Tối! Tiếng rít vang vọng màn sương!');
            }
          }
        }
      }
    }

    // 7. V1.4 - P8-09: Tác động lên Trùm Bóng Tối Khổng Lồ (Shadow Behemoth Boss)
    if (this.wildlifeSystem) {
      const behemoth = this.wildlifeSystem.getShadowBehemoth();
      if (behemoth && behemoth.active && !behemoth.isDefeated && behemoth.bossState !== 'death') {
        if (this.attackReachesBoss(hitbox, behemoth)) {
          this.createHitSpark(hitbox.x, hitbox.y);
          const dmg = scaledDmg;
          didHitAny = true;
          behemoth.takeDamage(dmg);
          if (this.uiScene) {
            if (behemoth.isVulnerable) {
              this.uiScene.showPopupMessage(`⚡ ĐÁNH VÀO ĐIỂM YẾU! Chí mạng x2 sát thương (-${dmg * 2} HP) lên Trùm Bóng Tối!`);
            } else if (behemoth.currentHp <= 0) {
              this.uiScene.showPopupMessage('👑 Trùm Bóng Tối Khổng Lồ đã bị tiêu diệt! Thu thập Mảnh Tinh Chất Bóng Tối!');
            } else {
              this.uiScene.showPopupMessage(`Đòn ${weaponDef.name} chém vào Trùm Bóng Tối! (-${dmg} HP)`);
            }
          }
        }
      }
    }

    // 8. V1.4 - P8-10 & V152-05: Tác động lên Hiệp Sĩ Sa Ngã (Fallen Knight) khi vung chém
    if (this.wildlifeSystem) {
      const fallenKnights = this.wildlifeSystem.getFallenKnights();
      for (const fk of fallenKnights) {
        if (fk.active && !fk.isDefeated && fk.knightState !== 'death') {
          const distToFk = Math.hypot(fk.x - hitbox.x, fk.y - hitbox.y);
          if (distToFk <= hitbox.radius + 26) {
            this.createHitSpark(hitbox.x, hitbox.y);
            didHitAny = true;
            const previousHp = fk.hp;
            const wasVulnerable = fk.isVulnerable;
            fk.takeDamage(scaledDmg, this.player.x, this.player.y);
            if (hitbox.isHeavy || hitbox.isWeaponArt) {
              fk.stagger(hitbox.stunDuration ? hitbox.stunDuration * 1000 : 1500);
            }

            if (this.uiScene && !fk.isDefeated) {
              const damage = previousHp - fk.hp;
              if (wasVulnerable) {
                this.uiScene.showPopupMessage(`⚡ Đánh trúng điểm sơ hở! (-${damage} HP)`);
              } else if (hitbox.isWeaponArt || hitbox.isHeavy) {
                this.uiScene.showPopupMessage(`💥 Đòn mạnh trúng hiệp sĩ! (-${damage} HP)`);
              } else {
                this.uiScene.showPopupMessage(`Đòn ${weaponDef.name} trúng hiệp sĩ! (-${damage} HP)`);
              }
            }
          }
        }
      }
    }

    // 9. V1.4 - P8-10: Tác động lên Kỵ Binh Hắc Ám (Dread Horseman) khi vung chém
    if (this.wildlifeSystem) {
      const dreadHorsemen = this.wildlifeSystem.getDreadHorsemen();
      for (const dh of dreadHorsemen) {
        if (dh.active && !dh.isDefeated && dh.horseState !== 'death') {
          const distToDh = Math.hypot(dh.x - hitbox.x, dh.y - hitbox.y);
          if (distToDh <= hitbox.radius + 34) {
            this.createHitSpark(hitbox.x, hitbox.y);
            didHitAny = true;
            const previousHp = dh.hp;
            dh.takeDamage(scaledDmg, this.player.x, this.player.y);
            if (this.uiScene && !dh.isDefeated) {
              const damage = previousHp - dh.hp;
              const hitMessage = dh.isVulnerable ? '⚡ Phản công trúng sườn ngựa!' : `Đòn ${weaponDef.name} đánh trúng Kỵ Binh!`;
              this.uiScene.showPopupMessage(`${hitMessage} (-${damage} HP)`);
            }
          }
        }
      }
    }

    // 10. V1.4 - P8-10: Tác động lên Chỉ Huy Hiệp Sĩ Trùm Mũ (Hooded Knight Boss)
    if (this.wildlifeSystem) {
      const hoodedBoss = this.wildlifeSystem.getHoodedKnight();
      if (hoodedBoss && hoodedBoss.active && !hoodedBoss.isDefeated && hoodedBoss.bossState !== 'death') {
        if (this.attackReachesBoss(hitbox, hoodedBoss)) {
          this.createHitSpark(hitbox.x, hitbox.y);
          const previousHp = hoodedBoss.currentHp;
          hoodedBoss.takeDamage(scaledDmg, Boolean(hitbox.isHeavy || hitbox.isWeaponArt));
          const damage = previousHp - hoodedBoss.currentHp;
          if (damage > 0) {
            didHitAny = true;
            if (hoodedBoss.currentHp > 0) {
              this.uiScene?.showPopupMessage(hoodedBoss.isVulnerable
                ? `Phản công trúng Mordric! (-${damage} HP)`
                : `Đòn ${weaponDef.name} trúng Mordric! (-${damage} HP)`);
            }
          }
        }
      }
    }

    // 11. V1.4 - Bước 9: Tác động lên Dơi Sương Mù (Mist Bat) khi vung chém
    if (this.wildlifeSystem) {
      const bats = this.wildlifeSystem.getMistBats();
      for (const bat of bats) {
        if (bat.active && !bat.isFinished && bat.batPhase !== 'retreat') {
          const distToBat = Math.hypot(bat.x - hitbox.x, bat.y - hitbox.y);
          if (distToBat <= hitbox.radius + 24) {
            this.createHitSpark(hitbox.x, hitbox.y);
            didHitAny = true;
            bat.takeDamage(scaledDmg);
            if (this.uiScene) {
              this.uiScene.showPopupMessage('🦇 Đòn đánh trúng Dơi Sương Mù! Đàn dơi thét lên rồi bay tán loạn!');
            }
          }
        }
      }
    }

    // 12. V1.4 - Bước 9: Tác động lên Hồn Ma Phiêu Bạt (Wandering Shade) khi vung chém
    if (this.wildlifeSystem) {
      const shades = this.wildlifeSystem.getWanderingShades();
      for (const shade of shades) {
        if (shade.active && !shade.isFinished) {
          const distToShade = Math.hypot(shade.x - hitbox.x, shade.y - hitbox.y);
          if (distToShade <= hitbox.radius + 24) {
            this.createHitSpark(hitbox.x, hitbox.y);
            didHitAny = true;
            shade.takeDamage(scaledDmg);
            if (this.uiScene) {
              this.uiScene.showPopupMessage('✨ Vũ khí xua tan Hồn Ma! Linh hồn bốc hơi vào làn sương!');
            }
          }
        }
      }
    }

    // 13. V1.4 - Bước 9: Tác động lên Kẻ Rình Mập Vô Diện (Goblin Scout) khi vung chém
    if (this.wildlifeSystem) {
      const scouts = this.wildlifeSystem.getGoblinScouts();
      for (const scout of scouts) {
        if (scout.active && !scout.isFinished) {
          const distToScout = Math.hypot(scout.x - hitbox.x, scout.y - hitbox.y);
          if (distToScout <= hitbox.radius + 26) {
            this.createHitSpark(hitbox.x, hitbox.y);
            didHitAny = true;
            scout.takeDamage(scaledDmg);
            if (this.uiScene) {
              this.uiScene.showPopupMessage('🗡 Kẻ Rình Mập Vô Diện trúng đòn, lập tức ném bom khói lẩn mất!');
            }
          }
        }
      }
    }

    if (didHitAny) {
      this.audioManager.playArmorClank();
      this.cameraSystem?.shake(
        hitbox.isWeaponArt ? 140 : hitbox.isHeavy ? 95 : 55,
        hitbox.isWeaponArt ? 0.005 : hitbox.isHeavy ? 0.003 : 0.0018
      );
    }
  }

  private createSlashArc(hitbox: { x: number; y: number; facing: string; playerX: number; playerY: number; isHeavy?: boolean; isWeaponArt?: boolean }): void {
    const color = hitbox.isWeaponArt ? 0xf5b041 : hitbox.isHeavy ? 0xf39c12 : 0xe8dfc8;
    const radius = hitbox.isWeaponArt ? 74 : hitbox.isHeavy ? 34 : 26;
    const cx = hitbox.isWeaponArt ? hitbox.playerX : hitbox.x;
    const cy = hitbox.isWeaponArt ? hitbox.playerY - 14 : hitbox.y - 14;
    const g = this.add.graphics({ x: cx, y: cy });
    g.setDepth(9998);
    g.lineStyle(hitbox.isWeaponArt ? 3 : 2, color, 0.72);
    if (hitbox.isWeaponArt) {
      g.strokeCircle(0, 0, radius * 0.75);
    } else {
      let startAng = -0.8;
      let endAng = 0.8;
      if (hitbox.facing === 'left') { startAng = Math.PI - 0.85; endAng = Math.PI + 0.85; }
      else if (hitbox.facing === 'up') { startAng = -Math.PI / 2 - 0.85; endAng = -Math.PI / 2 + 0.85; }
      else if (hitbox.facing === 'down') { startAng = Math.PI / 2 - 0.85; endAng = Math.PI / 2 + 0.85; }
      g.beginPath();
      g.arc(0, 0, radius, startAng, endAng, false);
      g.strokePath();
    }
    this.tweens.add({
      targets: g,
      alpha: 0,
      scaleX: 1.25,
      scaleY: 1.25,
      duration: hitbox.isWeaponArt ? 240 : 150,
      onComplete: () => g.destroy()
    });
  }

  private createHitSpark(x: number, y: number): void {
    const spark = this.add.graphics({ x, y });
    spark.setDepth(9999);
    spark.fillStyle(0xffffff, 1);
    spark.fillCircle(0, 0, 4);
    spark.lineStyle(2, 0xffd700, 1);
    spark.beginPath();
    spark.moveTo(-14, 0); spark.lineTo(14, 0);
    spark.moveTo(0, -14); spark.lineTo(0, 14);
    spark.moveTo(-10, -10); spark.lineTo(10, 10);
    spark.moveTo(-10, 10); spark.lineTo(10, -10);
    spark.strokePath();

    this.tweens.add({
      targets: spark,
      alpha: 0,
      scaleX: 1.8,
      scaleY: 1.8,
      duration: 240,
      ease: 'Quad.easeOut',
      onComplete: () => spark.destroy(),
      onStop: () => spark.destroy()
    });

    // C4-132-05: Tự hủy tối đa 800ms
    this.time.delayedCall(800, () => {
      if (spark && spark.active) {
        spark.destroy();
      }
    });
  }

  /**
   * C4-14-B04: Hiệu ứng bùng sáng hổ phách & tàn lửa khi bật Đèn Lồng (Game Feel / Juice)
   */
  private createLanternIgniteEffect(x: number, y: number): void {
    const flashGfx = this.add.graphics();
    flashGfx.setDepth(this.player.depth + 10);
    flashGfx.fillStyle(0xffb300, 0.45);
    flashGfx.fillCircle(x, y - 8, 38);
    this.tweens.add({
      targets: flashGfx,
      scaleX: 1.4,
      scaleY: 1.4,
      alpha: 0,
      duration: 320,
      ease: 'Quad.easeOut',
      onComplete: () => flashGfx.destroy()
    });

    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      const dist = 14 + Math.random() * 16;
      const spark = this.add.graphics();
      spark.setDepth(this.player.depth + 11);
      spark.fillStyle(0xffe082, 0.9);
      spark.fillRect(x - 1, y - 8, 2, 2);
      this.tweens.add({
        targets: spark,
        x: x + Math.cos(angle) * dist,
        y: y - 8 + Math.sin(angle) * dist - 8,
        alpha: 0,
        duration: 350 + Math.random() * 100,
        ease: 'Cubic.easeOut',
        onComplete: () => spark.destroy()
      });
    }
    this.cameraSystem?.shake(70, 0.002);
  }

  /**
   * C4-14-B04: Hiệu ứng tàn khói tro bay lên khi tắt Đèn Lồng
   */
  private createLanternExtinguishEffect(x: number, y: number): void {
    for (let i = 0; i < 3; i++) {
      const puff = this.add.graphics();
      puff.setDepth(this.player.depth + 10);
      puff.fillStyle(0x7f8c8d, 0.6);
      puff.fillCircle(x + (Math.random() - 0.5) * 8, y - 12, 3 + i);
      this.tweens.add({
        targets: puff,
        y: puff.y - 18,
        alpha: 0,
        scaleX: 1.8,
        scaleY: 1.8,
        duration: 450,
        onComplete: () => puff.destroy()
      });
    }
  }

  /**
   * C4-14-B04: Hiệu ứng hạt xúc giác nảy ra khi thu thập tài nguyên hoặc tương tác thế giới
   */
  public createResourcePopEffect(x: number, y: number, color: number = 0xf39c12, count: number = 6): void {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
      const dist = 12 + Math.random() * 18;
      const p = this.add.graphics();
      p.setDepth(9999);
      p.fillStyle(color, 0.95);
      const size = 2 + Math.floor(Math.random() * 2);
      p.fillRect(0, 0, size, size);
      p.setPosition(x, y - 10);

      this.tweens.add({
        targets: p,
        x: x + Math.cos(angle) * dist,
        y: y - 10 + Math.sin(angle) * dist + 10,
        alpha: 0,
        duration: 320 + Math.random() * 120,
        ease: 'Quad.easeOut',
        onComplete: () => p.destroy()
      });
    }
    this.cameraSystem?.shake(80, 0.003);
  }

  /**
   * C4-14-B04: Điểm hút mở đầu (30-60 giây đầu) — Tiếng cành cây gãy & bóng ma thoáng qua
   */
  private triggerAct0AtmosphereTelegraph(): void {
    this.hasTriggeredAct0Telegraph = true;

    // 1. Âm thanh rùng rợn: tiếng cành cây gãy giòn & tiếng động lạ
    this.audioManager?.playFootstep('wood');
    this.audioManager?.playListenerAlert();

    // 2. Rung nhẹ camera tạo cảm giác giật mình tinh tế
    this.cameraSystem?.shake(240, 0.005);

    // 3. Group 2: Bóng ma thoáng qua — dùng shadow_bush atlas thay Phaser.Graphics (AI_IRON_RULES §3)
    if (this.textures.exists(ATLAS_RESURRECTED_PROPS)) {
      const shadowWisp = this.add.image(240, 95, ATLAS_RESURRECTED_PROPS, 'shadow_bush')
        .setAlpha(0.8)
        .setTint(0x220033)
        .setScale(0.4)
        .setDepth(90);

      this.tweens.add({
        targets: shadowWisp,
        x: 275,
        alpha: 0,
        duration: 650,
        ease: 'Power2',
        onComplete: () => shadowWisp.destroy()
      });
    } else {
      // Fallback: graphics gốc nếu atlas chưa nạp
      const shadowWisp = this.add.graphics();
      shadowWisp.fillStyle(0x0a0f0d, 0.75);
      shadowWisp.fillEllipse(240, 95, 20, 36);
      shadowWisp.fillStyle(0x8e44ad, 0.4);
      shadowWisp.fillCircle(240, 85, 8);
      shadowWisp.setDepth(90);

      this.tweens.add({
        targets: shadowWisp,
        x: 275,
        alpha: 0,
        duration: 650,
        ease: 'Power2',
        onComplete: () => shadowWisp.destroy()
      });
    }

    // 4. Group 2: Toast chính xác — hướng dẫn Vòng Sáng thay cho thông điệp cũ
    if (this.uiScene) {
      this.uiScene.showPopupMessage('🍂 RĂNG RẮC! Có tiếng cành cây gãy sau lưng... [F] Bật Vòng Sáng để tìm đường trong sương!');
    }

  }

  /**
   * Group 3 — HW-V16-COMPETITION-01: Booth Micro-Guidance hints
   * Hiển thị gợi ý điều khiển bối cảnh lần đầu, một lần duy nhất mỗi phiên.
   * Dùng flags vĩnh viễn để không lặp lại khi tải save.
   */
  private updateBoothMicroHints(): void {
    if (!this.player || !this.playerState || !this.uiScene) return;

    const ps = this.playerState;
    const comp = ps.stats.composure;
    const lanternOn = Boolean(this.player.stats.isLanternOn && this.player.stats.lanternOil > 0);

    // Hint 1: Composure < 85 và đèn tắt → gợi ý [F] Vòng Sáng
    if (comp < 85 && !lanternOn && !ps.hasFlag('hint_lantern_shown')) {
      ps.setFlag('hint_lantern_shown');
      this.uiScene.showPopupMessage('🌀 [F] Bật Vòng Sáng Hộ Tâm để bảo vệ Tinh Thần trong màn sương!');
    }

    // Hint 2: Lần đầu vào Bellhollow và chưa nói chuyện với bất kỳ dân làng nào → gợi ý [E]
    if (
      this.currentZoneId === 'bellhollow' &&
      !ps.hasFlag('hint_interact_shown') &&
      !ps.hasFlag('talked_to_garth') &&
      !ps.hasFlag('talked_to_edda')
    ) {
      ps.setFlag('hint_interact_shown');
      this.uiScene.showPopupMessage('💬 [E] để trò chuyện với dân làng — họ có thông tin và vật phẩm hữu ích!');
    }

    // Hint 3: Lần đầu đến Bellhollow (khu trung tâm) → gợi ý [J] Sổ tay
    if (
      this.currentZoneId === 'bellhollow' &&
      !ps.hasFlag('hint_journal_shown')
    ) {
      ps.setFlag('hint_journal_shown');
      this.time.delayedCall(3000, () => {
        if (this.uiScene) {
          this.uiScene.showPopupMessage('📔 [J] mở Sổ Tay để xem Lộ Trình và theo dõi nhiệm vụ!');
        }
      });
    }
  }

  /**
   * C4-14-B04: Cân bằng nhịp độ Sanctuary an toàn vs Rừng Sương Mù nguy hiểm
   */
  private updateSanctuaryAndWildernessAtmosphere(delta: number): void {
    if (!this.player || !this.playerState) return;

    const isNearCampfire = Boolean(
      this.survivalSystem?.isNearWarmth(this.player.x, this.player.y, this.currentZoneId) ||
      CampSanctuarySystem.getInstance().isPlayerInSanctuary(this.player.x, this.player.y, this.currentZoneId)
    );
    const isInSanctuary =
      (this.currentZoneId === 'bellhollow' && this.player.x <= 1620) ||
      (isVillageSanctuary(this.currentZoneId) && this.currentZoneId !== 'bellhollow') ||
      isNearCampfire;

    // 1. Phản hồi thị giác khi bước vào Sanctuary / Lửa trại an toàn từ vùng nguy hiểm
    if (isInSanctuary && !this.wasInSanctuary) {
      this.wasInSanctuary = true;
      if (this.uiScene && this.currentZoneId !== 'fog_crossing') {
        this.uiScene.triggerSanctuaryReliefGlow();
        this.uiScene.showPopupMessage('🕊️ Bạn đã bước vào vùng an toàn ấm áp. Tinh Thần đang hồi phục.');
      }
    } else if (!isInSanctuary && this.wasInSanctuary) {
      this.wasInSanctuary = false;
      if (this.uiScene) {
        this.uiScene.showPopupMessage('🌫️ Bạn đã rời khỏi ranh giới an toàn. Hãy bật Hào Quang [F] để bảo vệ Tinh Thần!');
      }
    }

    // 2. Bóng quái rình rập ở rìa tầm nhìn (Peripheral Horror Flickers) khi tắt đèn lồng ngoài sương mù
    if (!isInSanctuary && !this.player.stats.isLanternOn && !this.isAct5ChaseActive) {
      this.unlitWildernessTimer += delta;
      const now = performance.now();
      if (this.unlitWildernessTimer >= 9000 && now - this.lastPeripheralShadowTime >= 14000) {
        this.lastPeripheralShadowTime = now;
        this.unlitWildernessTimer = 0;
        this.triggerPeripheralShadowFlicker();
      }
    } else {
      this.unlitWildernessTimer = 0;
    }
  }

  /**
   * C4-14-B04: Cặp mắt ma mị thoáng hiện ở rìa tầm nhìn trong sương tối
   */
  private triggerPeripheralShadowFlicker(): void {
    if (!this.player) return;
    const angle = Math.random() * Math.PI * 2;
    const dist = 140 + Math.random() * 40;
    const eyeX = this.player.x + Math.cos(angle) * dist;
    const eyeY = this.player.y + Math.sin(angle) * dist;

    const eyes = this.add.graphics();
    eyes.fillStyle(0x9b59b6, 0.85);
    eyes.fillEllipse(eyeX - 4, eyeY, 3, 2);
    eyes.fillEllipse(eyeX + 4, eyeY, 3, 2);
    eyes.fillStyle(0xecf0f1, 0.9);
    eyes.fillCircle(eyeX - 4, eyeY, 1);
    eyes.fillCircle(eyeX + 4, eyeY, 1);
    eyes.setDepth(this.player.depth + 10);

    this.tweens.add({
      targets: eyes,
      alpha: 0,
      scaleX: 1.5,
      scaleY: 1.5,
      duration: 550,
      ease: 'Sine.easeOut',
      onComplete: () => eyes.destroy()
    });

    this.cameraSystem?.shake(80, 0.002);
  }

  /**
   * V1.4 - P8-03: Cơ chế cắm Đuốc Nhựa Thông xuống đất (Resin Flare — HW-ITM-CNS-000003)
   * Cho phép người chơi cắm Đuốc Nhựa Thông (item_resin_flare) trực tiếp xuống đất tại tọa độ chân nhân vật:
   * - Tạo ngọn đuốc sáng ấm áp tồn tại trong 15 giây (15000ms), xua tan sương mù quanh bán kính 200px.
   * - Tích cực xua đuổi hiện tượng The Echo và ngăn The Listener tiếp cận (repelByFlare).
   */
  public tryPlantResinFlare(): boolean {
    return this.plantResinFlare();
  }

  public plantResinFlare(customX?: number, customY?: number): boolean {
    const px = customX !== undefined ? customX : (this.player ? this.player.x : 0);
    const py = customY !== undefined ? customY : (this.player ? this.player.y : 0);

    if (this.playerState.getItemCount('item_resin_flare') <= 0) {
      if (this.uiScene) {
        this.uiScene.showPopupMessage('⚠️ Chưa có Đuốc Nhựa Thông! Hãy chế tạo bằng [C]/[I].');
      }
      return false;
    }

    // Tiêu hao 1 đơn vị Đuốc Nhựa Thông
    this.playerState.removeItem('item_resin_flare', 1);
    if (this.player && typeof this.player.playUseItem === 'function') {
      this.player.playUseItem();
    }

    // 1. Cắm cọc gỗ xuống đất
    const torchGfx = this.add.graphics();
    torchGfx.fillStyle(0x4a2e18, 1);
    torchGfx.fillRect(px - 2, py - 18, 4, 18);
    torchGfx.fillStyle(0x27190d, 1);
    torchGfx.fillCircle(px, py - 18, 3);
    torchGfx.setDepth(py - 1);

    // 2. Ngọn lửa bập bùng ấm áp
    const flameGfx = this.add.graphics();
    flameGfx.fillStyle(0xf39c12, 0.95);
    flameGfx.fillCircle(px, py - 22, 6);
    flameGfx.fillStyle(0xfff3cd, 1);
    flameGfx.fillCircle(px, py - 23, 3);
    flameGfx.setDepth(py);

    this.tweens.add({
      targets: flameGfx,
      scaleX: 1.25,
      scaleY: 1.35,
      duration: 240,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });

    // 3. Vầng hào quang sáng ấm áp màu hổ phách (Bán kính 200px)
    const glowGfx = this.add.graphics();
    glowGfx.fillStyle(0xf39c12, 0.18);
    glowGfx.fillCircle(px, py - 20, 180);
    glowGfx.fillStyle(0xffe082, 0.22);
    glowGfx.fillCircle(px, py - 20, 100);
    glowGfx.setDepth(py - 2);

    this.tweens.add({
      targets: glowGfx,
      alpha: 0.85,
      scaleX: 1.08,
      scaleY: 1.08,
      duration: 380,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });

    const flare: PlantedResinFlare = {
      id: `flare_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      x: px,
      y: py,
      radius: 200,
      startTime: Date.now(),
      duration: 15000,
      torchGfx,
      flameGfx,
      glowGfx
    };
    this.plantedFlares.push(flare);

    // 4. Tích cực xua đuổi The Echo nếu ở trong bán kính đuốc
    if (this.echoSystem && this.echoSystem.activeEchoContainer) {
      const echo = this.echoSystem.activeEchoContainer;
      if (Math.hypot(echo.x - px, echo.y - py) <= 200) {
        echo.dissolve();
      }
    }

    // 5. Ngăn The Listener tiếp cận (repelByFlare)
    if (this.listenerMonster) {
      if (typeof (this.listenerMonster as any).repelByFlare === 'function') {
        (this.listenerMonster as any).repelByFlare(px, py, 15000);
      } else if (typeof (this.listenerMonster as any).triggerFlareRepel === 'function') {
        (this.listenerMonster as any).triggerFlareRepel(px, py, 15000);
      }
    }

    if (this.uiScene) {
      this.uiScene.showPopupMessage('🔥 Đã cắm Đuốc Nhựa Thông! Quầng sáng ấm áp bảo vệ trong 15s.');
      this.uiScene.updateQuickSlotCounts();
    }

    return true;
  }

  public updatePlantedFlares(): void {
    if (this.plantedFlares.length === 0) return;
    const now = Date.now();

    for (let i = this.plantedFlares.length - 1; i >= 0; i--) {
      const flare = this.plantedFlares[i];
      const elapsed = now - flare.startTime;

      if (elapsed >= flare.duration) {
        if (flare.flameGfx) flare.flameGfx.destroy();
        if (flare.torchGfx) flare.torchGfx.destroy();
        if (flare.glowGfx) flare.glowGfx.destroy();
        this.plantedFlares.splice(i, 1);
        if (this.uiScene) {
          this.uiScene.showPopupMessage('Đuốc Nhựa Thông đã lụi tàn.');
        }
        continue;
      }

      // Xua đuổi The Echo nếu tiếp cận quầng sáng đuốc
      if (this.echoSystem && this.echoSystem.activeEchoContainer) {
        const echo = this.echoSystem.activeEchoContainer;
        if (Math.hypot(echo.x - flare.x, echo.y - flare.y) <= flare.radius) {
          echo.dissolve();
        }
      }

      // Ngăn The Listener tiếp cận trong suốt 15s
      if (this.listenerMonster && this.listenerMonster.active) {
        const dist = Math.hypot(this.listenerMonster.x - flare.x, this.listenerMonster.y - flare.y);
        if (dist <= flare.radius + 40) {
          if (typeof (this.listenerMonster as any).repelByFlare === 'function') {
            (this.listenerMonster as any).repelByFlare(flare.x, flare.y, 4000);
          } else if (typeof (this.listenerMonster as any).triggerFlareRepel === 'function') {
            (this.listenerMonster as any).triggerFlareRepel(flare.x, flare.y, 4000);
          }
        }
      }
    }
  }

  private handleNoiseLureThrow(): void {
    const phaserQ = Boolean(this.keyQ && Phaser.Input.Keyboard.JustDown(this.keyQ));
    const physicalQ = Boolean(this.player && this.player.isLureRequested());
    if (phaserQ || physicalQ) {
      this.tryThrowNoiseLure();
    }
  }

  private tryThrowNoiseLure(): boolean {
    if (this.playerState.getItemCount('item_noise_lure') > 0) {
      this.playerState.removeItem('item_noise_lure', 1);
      this.throwNoiseLure();
      return true;
    }
    if (this.uiScene) {
      this.uiScene.showPopupMessage('Không có Mồi Tạo Tiếng Động! Hãy chế tạo bằng [Phím I]');
    }
    return false;
  }

  private throwNoiseLure(): void {
    let dirX = 0;
    let dirY = 0;
    if (this.player.facing === 'down') dirY = 1;
    else if (this.player.facing === 'up') dirY = -1;
    else if (this.player.facing === 'left') dirX = -1;
    else if (this.player.facing === 'right') dirX = 1;

    const targetX = this.player.x + dirX * 110;
    const targetY = this.player.y + dirY * 110;

    const lureG = this.add.graphics();
    lureG.fillStyle(0xe67e22, 1);
    lureG.fillCircle(0, 0, 4);
    lureG.setPosition(this.player.x, this.player.y - 10);
    lureG.setDepth(this.player.y + 10);

    this.tweens.add({
      targets: lureG,
      x: targetX,
      y: targetY,
      duration: 350,
      ease: 'Quad.easeOut',
      onComplete: () => {
        this.createLureDistraction(targetX, targetY);
        lureG.destroy();
      }
    });
  }

  private createLureDistraction(x: number, y: number): void {
    this.cameraSystem.shake(120, 0.004);

    if (this.uiScene) {
      this.uiScene.showPopupMessage('💥 Mồi nổ phát ra tiếng động lớn! Kẻ Lắng Nghe đang hướng tới vị trí đó!');
    }

    // Báo động The Listener chạy tới vị trí mồi ném (truyền kèm vị trí người chơi ném mồi)
    if (this.listenerMonster) {
      this.listenerMonster.hearSound(x, y, 2.5, this.player.x, this.player.y);
    }

    // V1.4 - P6: Kẻ Nuốt Tiếng Chuông (Mire Warden) nghe thấy mồi nổ -> lao húc CHARGING!
    if (this.isBossFightActive && this.mireWardenBoss) {
      this.mireWardenBoss.hearSound(x, y, true);
    }

    const spark = this.add.graphics();
    spark.fillStyle(0xf39c12, 1);
    spark.fillCircle(x, y, 8);
    spark.setDepth(y);

    this.tweens.add({
      targets: spark,
      alpha: 0,
      scaleX: 3.0,
      scaleY: 3.0,
      duration: 1600,
      onComplete: () => spark.destroy(),
      onStop: () => spark.destroy()
    });

    this.time.delayedCall(2000, () => {
      if (spark && spark.active) {
        spark.destroy();
      }
    });
  }

  public deployResinFlare(x: number, y: number): boolean {
    const flare = this.add.graphics();
    flare.fillStyle(0xf39c12, 0.45);
    flare.fillCircle(x, y, 260);
    flare.fillStyle(0xffe082, 0.7);
    flare.fillCircle(x, y, 140);
    flare.fillStyle(0xffffff, 0.95);
    flare.fillCircle(x, y, 30);
    flare.setDepth(y + 20);

    if (this.wildlifeSystem) {
      this.wildlifeSystem.spookCrowsNear(x, y, 220, 'flare_ignite');
    }

    this.tweens.add({
      targets: flare,
      scaleX: 1.08,
      scaleY: 1.08,
      alpha: 0.88,
      yoyo: true,
      repeat: -1,
      duration: 350
    });

    const repelTimer = this.time.addEvent({
      delay: 500,
      repeat: 30,
      callback: () => {
        if (this.listenerMonster && this.listenerMonster.active) {
          const dist = Math.hypot(this.listenerMonster.x - x, this.listenerMonster.y - y);
          if (dist <= 240) {
            this.listenerMonster.triggerFlareRepel(x, y, 3500);
          }
        }
      }
    });

    this.time.delayedCall(15000, () => {
      repelTimer.remove();
      this.tweens.add({
        targets: flare,
        alpha: 0,
        duration: 800,
        onComplete: () => flare.destroy()
      });
    });

    if (this.uiScene) {
      this.uiScene.showPopupMessage('🔥 Đuốc Nhựa Thông đã thắp sáng! Vùng an toàn khẩn cấp 15 giây!');
    }
    return true;
  }

  private startAct5EscapeChase(): void {
    this.isAct5ChaseActive = true;

    this.audioManager.playListenerAlert();
    this.audioManager.setHeartbeatActive(true, 420);

    this.cameraSystem.shake(900, 0.02);
    this.cameraSystem.flash(600, 160, 20, 20);

    if (this.uiScene) {
      this.uiScene.showPopupMessage('⚠️ TIẾNG CHUÔNG BỊ KHUẤY ĐỘNG! Kẻ Lắng Nghe đang lao tới! HÃY CHẠY VỀ LÀNG HOẶC NẤP TRONG THÂN CÂY!');
    }

    // Đưa The Listener tới gần lối thoát miếu chuông (X: 4200, Y: 260)
    if (this.listenerMonster) {
      this.listenerMonster.setPosition(4200, 260);
      this.listenerMonster.forceChase(true);
    }
  }

  /**
   * V15-58A: Quản lý thực thể "Ảo Ảnh Hiệp Sĩ Sa Ngã" (Fallen Knight Apparition)
   * Sinh ra khi Tinh Thần < 30/100 ở ngoài vùng an toàn và xử lý tan biến khi rọi sáng, tấn công hoặc áp sát.
   */
  private updateFallenKnightApparitions(dt: number, time: number, delta: number): void {
    if (!this.player || this.isGameOverPending || this.player.isDead()) return;

    if (this.apparitionSpawnCooldown > 0) {
      this.apparitionSpawnCooldown -= dt;
    }

    const composure = this.playerState.stats.composure;
    const isSafeSettlement = isVillageSanctuary(this.currentZoneId) || this.currentZoneId === 'fog_crossing';
    const isNearCampfire = this.survivalSystem.isNearWarmth(this.player.x, this.player.y, this.currentZoneId);
    const isInSanctuary = CampSanctuarySystem.getInstance().isPlayerInSanctuary(this.player.x, this.player.y, this.currentZoneId);

    // Điều kiện sinh ảo ảnh: Tinh Thần < 30/100 và không đứng trong vùng an toàn/lửa trại
    if (composure < 30 && !isSafeSettlement && !isNearCampfire && !isInSanctuary) {
      if (this.knightApparitions.length < 2 && this.apparitionSpawnCooldown <= 0) {
        // Sinh tại rìa vùng tối cách nhân vật 150–210px
        const angle = Math.random() * Math.PI * 2;
        const dist = Phaser.Math.Between(155, 205);
        const spawnX = this.player.x + Math.cos(angle) * dist;
        const spawnY = this.player.y + Math.sin(angle) * dist;

        const apparition = new FallenKnightApparition(this, spawnX, spawnY);
        this.knightApparitions.push(apparition);
        // Hồi chiêu ngẫu nhiên 10–16 giây giữa các lần sinh
        this.apparitionSpawnCooldown = Phaser.Math.Between(10, 16);
      }
    }

    const isLanternOn = Boolean(this.playerState.stats.isLanternOn);
    const isAttacking = Boolean(typeof this.player.isAttacking === 'function' && this.player.isAttacking());

    // Cập nhật và xử lý va chạm / tan biến chi tiết
    for (let i = this.knightApparitions.length - 1; i >= 0; i--) {
      const app = this.knightApparitions[i];
      if (!app || !app.active || app.getIsDissipating()) {
        if (!app.active) {
          this.knightApparitions.splice(i, 1);
        }
        continue;
      }

      const dist = Math.hypot(this.player.x - app.x, this.player.y - app.y);

      // Nhánh 2: Tự động mờ dần và dọn dẹp sạch khỏi bộ nhớ khi:
      // - Người chơi quay lưng bỏ đi xa (> 320px)
      // - Người chơi bước vào vòng lửa của Sir Vaelen / Làng Bellhollow
      // - Tinh Thần hồi phục lên trên 45/100
      if (dist > 320 || isNearCampfire || isSafeSettlement || isInSanctuary || composure >= 45) {
        app.fadeOutAndDestroy();
        this.knightApparitions.splice(i, 1);
        continue;
      }

      // Nhánh 1: Tan rã bạo phát khói đen khi:
      // - Người chơi tiến lại gần (< 85px)
      // - Bật vòng sáng [F] chiếu trúng ảo ảnh (vòng sáng rọi trúng trong cự ly 140px)
      // - Vung kiếm chém vào ảo ảnh (cự ly chém kiếm <= 95px khi đang vung kiếm)
      const hitByLantern = isLanternOn && dist <= 140;
      const hitByAttack = isAttacking && dist <= 95;
      const tooClose = dist < 85;

      if (tooClose || hitByLantern || hitByAttack) {
        app.triggerSmokeBurst();
        this.knightApparitions.splice(i, 1);

        // SFX: Tiếng rít trầm lạnh gáy
        try {
          AudioManager.getInstance().playSampled('ghost_dissipate', 0.85, 0.85, true, 2);
          AudioManager.getInstance().playSampled('ghost_scream', 0.5, 0.72, true, 2);
          AudioManager.getInstance().playUneasyBreathing();
        } catch (_e) {}

        // Rung nhẹ camera 150ms
        if (this.cameraSystem) {
          this.cameraSystem.shake(150, 0.007);
        } else if (SettingsManager.getInstance().isScreenShakeEnabled()) {
          this.cameras.main.shake(150, 0.007);
        }

        // Trừ nhẹ 4 điểm Tinh Thần (Sanity)
        this.playerState.stats.composure = Math.max(0, this.playerState.stats.composure - 4);
        this.playerState.emit('stats_changed', this.playerState.stats);
        this.playerState.emit('apparition_dissipated', {
          reason: hitByAttack ? 'attack' : (hitByLantern ? 'lantern' : 'proximity')
        });

        if (this.uiScene) {
          this.uiScene.showPopupMessage('⚠️ Ảo ảnh tan rã trong sương đêm! Tinh Thần -4');
        }
        continue;
      }

      // Ảo ảnh luôn xoay mặt đứng bất động nhìn chằm chằm về phía người chơi
      app.update(time, delta, this.player.x, this.player.y);
    }
  }

  /**
   * V15-58A: Phương thức hỗ trợ kiểm thử đơn vị & tích hợp
   */
  public getKnightApparitions(): FallenKnightApparition[] {
    return this.knightApparitions;
  }

  public spawnTestKnightApparition(x: number, y: number): FallenKnightApparition {
    const app = new FallenKnightApparition(this, x, y);
    this.knightApparitions.push(app);
    return app;
  }

  /**
   * V15-58B: Quản lý bẫy tương tác giả "Tiếng Gọi Trong Sương" (Quy Tắc Máu Số 1)
   */
  private updateWhisperTrapLogic(dt: number): void {
    if (!this.player || this.isGameOverPending || this.player.isDead()) return;

    if (this.whisperTrap) {
      const isAlive = this.whisperTrap.update(dt);
      if (!isAlive || !this.whisperTrap.active) {
        this.whisperTrap = null;
        this.whisperTrapSpawnTimer = 35 + Math.random() * 15; // 35–50 giây
      } else if (this.currentZoneId === 'bellhollow') {
        this.whisperTrap.fadeOutAndDestroy();
        this.whisperTrap = null;
        this.whisperTrapSpawnTimer = 35 + Math.random() * 15;
      }
      return;
    }

    const composure = this.playerState.stats.composure;
    const isSafeSettlement = isVillageSanctuary(this.currentZoneId);
    const isNearCampfire = this.survivalSystem.isNearWarmth(this.player.x, this.player.y, this.currentZoneId);
    const isInSanctuary = CampSanctuarySystem.getInstance().isPlayerInSanctuary(this.player.x, this.player.y, this.currentZoneId);

    // Điều kiện sinh bẫy: Tinh Thần < 60/100, ở ngoài Làng Bellhollow và không đứng trong lửa trại/sanctuary
    if (composure < 60 && !isSafeSettlement && !isNearCampfire && !isInSanctuary) {
      this.whisperTrapSpawnTimer -= dt;
      if (this.whisperTrapSpawnTimer <= 0) {
        this.whisperTrapSpawnTimer = 35 + Math.random() * 15; // 35–50 giây

        // Sinh đốm sáng lập lòe yếu ớt lệch khỏi đường mòn 110–165px
        const angle = Math.random() * Math.PI * 2;
        const dist = Phaser.Math.Between(110, 165);
        const trapX = this.player.x + Math.cos(angle) * dist;
        const trapY = this.player.y + Math.sin(angle) * dist;

        this.whisperTrap = new WhisperTrap(this, trapX, trapY);
      }
    }
  }

  /**
   * V15-58B: Kích hoạt khi người chơi bị mắc bẫy "Tiếng Gọi Trong Sương" (Nhấn phím [E])
   */
  public triggerWhisperTrapSpring(): void {
    if (!this.whisperTrap || !this.whisperTrap.active) return;

    const trapX = this.whisperTrap.x;
    const trapY = this.whisperTrap.y;
    this.whisperTrap.destroy();
    this.whisperTrap = null;
    this.whisperTrapSpawnTimer = 35 + Math.random() * 15;

    // 1. Chớp tối màn hình trong 0.35 giây (350ms) & Rung mạnh camera
    if (this.cameraSystem) {
      this.cameraSystem.flash(350, 8, 4, 12);
      this.cameraSystem.shake(350, 0.018);
    } else {
      if (SettingsManager.getInstance().isScreenFlashEnabled()) this.cameras.main.flash(350, 8, 4, 12);
      if (SettingsManager.getInstance().isScreenShakeEnabled()) this.cameras.main.shake(350, 0.018);
    }

    // 2. Phát âm thanh thì thầm méo mó rùng rợn & jumpscare stinger
    try {
      this.audioManager.playSampled('ghost_scream', 0.88, 0.65, true, 2);
      this.audioManager.playSampled('ghost_whisper', 0.95, 0.55, true, 2);
      this.audioManager.playSampled('jumpscare_stinger', 0.75, 0.85, true, 2);
      this.audioManager.playCrackedBellToll();
      this.audioManager.playUneasyBreathing();
    } catch (_e) {}

    // 3. Hiển thị cảnh báo nổi bật phá vỡ Quy Tắc số 1
    if (this.uiScene) {
      this.uiScene.setInteractionPrompt(null);
      this.uiScene.showPopupMessage('⚠️ BẠN ĐÃ PHÁ VỠ QUY TẮC SỐ 1! Khu rừng đang mượn giọng người quen...');
    }

    // 4. Trừ ngay 15 điểm Tinh Thần (Sanity)
    this.playerState.stats.composure = Math.max(0, this.playerState.stats.composure - 15);
    this.playerState.emit('stats_changed', this.playerState.stats);
    this.playerState.emit('whisper_trap_triggered', { x: trapX, y: trapY });

    // 5. Phát sóng chấn động bán kính 360px kéo quái vật lân cận tới
    this.triggerShockwaveAndAlertNearbyMonsters(trapX, trapY, 360);
  }

  /**
   * V15-58B: Phát sóng chấn động và kéo các quái vật lân cận (The Listener, Quạ, Hiệp Sĩ) tới điều tra
   */
  public triggerShockwaveAndAlertNearbyMonsters(x: number, y: number, radius: number = 360): void {
    // Hiệu ứng sóng chấn động tỏa tròn méo mó
    const shockGfx = this.add.graphics();
    shockGfx.setDepth(Math.floor(y) + 60);
    shockGfx.setPosition(x, y);

    this.tweens.addCounter({
      from: 12,
      to: radius,
      duration: 550,
      ease: 'Quad.easeOut',
      onUpdate: (tween) => {
        const curR = Number(tween.getValue() || 0);
        const alpha = Math.max(0, (1 - curR / radius) * 0.75);
        shockGfx.clear();
        shockGfx.lineStyle(2.5, 0x8e44ad, alpha);
        shockGfx.strokeCircle(0, 0, curR);
        shockGfx.lineStyle(1.5, 0xe74c3c, alpha * 0.65);
        shockGfx.strokeCircle(0, 0, Math.max(0, curR - 10));
      },
      onComplete: () => {
        shockGfx.destroy();
      }
    });

    // 1. Kéo The Listener nếu ở trong bán kính 360px
    if (this.listenerMonster && this.listenerMonster.active) {
      const distListener = Math.hypot(this.listenerMonster.x - x, this.listenerMonster.y - y);
      if (distListener <= radius) {
        this.listenerMonster.hearSound(x, y, 3.0, undefined, undefined, true);
      }
    }

    // 2. Kích động bầy Quạ Bóng Tối nếu ở trong bán kính
    if (this.wildlifeSystem) {
      const crows = this.wildlifeSystem.getShadowCrows();
      for (const crow of crows) {
        if (crow.active && !crow.isDefeated) {
          const distCrow = Math.hypot(crow.x - x, crow.y - y);
          if (distCrow <= radius) {
            crow.crowState = 'caw_alarm';
            crow.play('shadow_crow_jump', true);
            try {
              AudioManager.getInstance().playShadowCrowCaw();
            } catch (_e) {}
          }
        }
      }

      // 3. Đánh động Hiệp Sĩ Sa Ngã
      const knights = this.wildlifeSystem.getFallenKnights();
      for (const fk of knights) {
        if (fk.active && !fk.isDefeated && fk.knightState === 'pray') {
          const distK = Math.hypot(fk.x - x, fk.y - y);
          if (distK <= radius) {
            fk.knightState = 'chase';
            fk.play('fallen_knight_run', true);
          }
        }
      }
    }
  }

  /**
   * V15-58B: Các phương thức hỗ trợ kiểm thử tự động
   */
  public spawnTestWhisperTrap(x: number, y: number): WhisperTrap {
    if (this.whisperTrap) {
      this.whisperTrap.destroy();
    }
    this.whisperTrap = new WhisperTrap(this, x, y);
    return this.whisperTrap;
  }

  public getWhisperTrap(): WhisperTrap | null {
    return this.whisperTrap;
  }

  public setWhisperTrapTimer(val: number): void {
    this.whisperTrapSpawnTimer = val;
  }

  private updateAct5ChaseLogic(): void {
    if (!this.isAct5ChaseActive) return;

    // Nếu Satyr đã chạy trốn thành công về làng Bellhollow (X <= 1400)
    if (this.player.x <= 1400 || this.currentZoneId === 'bellhollow') {
      this.isAct5ChaseActive = false;
      this.audioManager.setHeartbeatActive(false);

      // The Listener dừng lại ở bìa rừng phía đông làng
      if (this.listenerMonster) {
        this.listenerMonster.resetToPatrol(1550, 280);
      }

      this.cameraSystem.shake(300, 0.006);
      if (this.uiScene) {
        this.uiScene.showPopupMessage('✔ BẠN ĐÃ THOÁT VỀ LÀNG AN TOÀN! Vòng phong ấn chuông ngăn cản Kẻ Lắng Nghe!');
      }

      this.playerState.completeQuestTask('Q06_RETRIEVE_CLAPPER', 't2');
      SaveManager.saveGame('HỒI 5: THOÁT THÀNH CÔNG VỀ LÀNG', 'bellhollow', this.player.x, this.player.y);
    }
  }

  /**
   * C4-12-27: Cập nhật giới hạn camera và physics bounds theo phân khu đích
   */
  public applyCameraBoundsForZone(zoneId: ZoneId): void {
    const zoneBounds = this.worldBuilder.getZone(zoneId)?.bounds;
    if (zoneBounds) {
      // The starter regions share one continuous ground plane and one camera clamp.
      const starterZone = zoneId === 'fog_crossing' || zoneId === 'bellhollow' ||
        zoneId === 'sanctuary_farm' || zoneId === 'outer_woods';
      const parentZone = zoneId === 'ancient_rune_puzzle' ? 'silent_mire'
        : zoneId === 'sub_whispering_clearing' ? 'deep_forest' : zoneId;
      const cameraBounds = starterZone ? { x: 0, y: -200, width: 1600, height: 1240 }
        : this.worldBuilder.getZone(parentZone)?.bounds ?? zoneBounds;
      this.cameraSystem.setWorldBounds(cameraBounds);
      const top = Math.min(-250, zoneBounds.y - 60);
      const bottom = Math.max(1150, zoneBounds.y + zoneBounds.height + 60);
      if (zoneId === 'forgotten_sanctum') {
        this.physics.world.setBounds(zoneBounds.x, zoneBounds.y, zoneBounds.width, zoneBounds.height);
      } else {
        this.physics.world.setBounds(0, top, 5200, bottom - top);
      }
    }

    if (zoneId === 'deep_forest' && this.worldBuilder) {
      const isAbyssalOpen = WorldGatingSystem.getInstance().isZoneUnlocked('abyssal_chasm', this.playerState);
      const isMireOpen = WorldGatingSystem.getInstance().isZoneUnlocked('silent_mire', this.playerState);
      this.worldBuilder.updateDeepForestBarriers(isAbyssalOpen, isMireOpen);
    }

    this.syncMiniMapZone(zoneId);
  }

  private syncMiniMapZone(zoneId: ZoneId): void {
    // A queued UI launch can still refer to the previous, destroyed HUD.
    if (!this.uiScene?.sys.isActive()) return;
    const zone = this.worldBuilder.getZone(zoneId) || this.worldBuilder.getActiveZone();
    if (zone) {
      const colliders = this.worldBuilder.getZoneColliders(zoneId);
      this.uiScene.updateMiniMapZone(zone, colliders, this.worldBuilder.transitions);
    }
  }

  /**
   * C4-12-27: Xác định hướng nhìn chuẩn mực tại vùng đích
   */
  public resolveTransitionFacing(trans: TransitionZone): FacingDirection {
    switch (trans.id) {
      case 'to_forgotten_sanctum': return 'up';
      case 'from_forgotten_sanctum': return 'down';
      case 'to_bellhollow':
      case 'to_outer_woods_from_farm':
      case 'to_crooked_path':
      case 'to_crooked_path_from_ow':
      case 'to_silent_mire':
      case 'to_silent_mire_from_df':
      case 'to_rune_puzzle':
      case 'to_shrine':
        return 'right';

      case 'to_fog_crossing':
      case 'to_bellhollow_from_cp':
      case 'to_outer_woods_from_cp':
      case 'to_crooked_path_from_sm':
      case 'to_deep_forest_from_sm':
      case 'to_silent_mire_from_puzzle':
      case 'to_silent_mire_from_shrine':
      case 'to_farm_from_ow':
        return 'left';

      case 'to_sanctuary_farm':
      case 'to_outer_woods':
      case 'to_crooked_path_from_df':
        return 'down';

      case 'to_bellhollow_from_farm':
      case 'to_bellhollow_from_ow':
      case 'to_deep_forest':
        return 'up';
    }

    const retPoint = trans.returnPoint || { x: trans.triggerRect.x, y: trans.triggerRect.y };
    const dx = trans.targetSpawn.x - retPoint.x;
    const dy = trans.targetSpawn.y - retPoint.y;
    if (Math.abs(dx) >= Math.abs(dy)) {
      return dx >= 0 ? 'right' : 'left';
    } else {
      return dy >= 0 ? 'down' : 'up';
    }
  }

  /**
   * C4-12-27: Lấy mã ID của điểm chuyển tiếp vừa kích hoạt
   */
  public getLastTransitionId(): string | null {
    return this.lastTransitionId;
  }

  /**
   * C4-134-01: Kiểm tra xem 2 phân khu có phải là cặp liền kề liên tục trên bản đồ thế giới hay không
   */
  private isSeamlessAdjacentTransition(fromZone: string, toZone: string): boolean {
    const seamlessPairs = new Set([
      'fog_crossing:bellhollow',
      'bellhollow:fog_crossing',
      'bellhollow:sanctuary_farm',
      'sanctuary_farm:bellhollow',
      'bellhollow:outer_woods',
      'outer_woods:bellhollow',
      'sanctuary_farm:outer_woods',
      'outer_woods:sanctuary_farm',
      'bellhollow:crooked_path',
      'crooked_path:bellhollow',
      'crooked_path:silent_mire',
      'silent_mire:crooked_path',
      'silent_mire:ancient_rune_puzzle',
      'ancient_rune_puzzle:silent_mire',
      'ancient_rune_puzzle:broken_bell_shrine',
      'broken_bell_shrine:ancient_rune_puzzle',
      'silent_mire:broken_bell_shrine',
      'broken_bell_shrine:silent_mire',
      // V15-43: Kết nối liền mạch liên tục giữa Rừng Sâu và nửa dưới bản đồ
      'crooked_path:deep_forest',
      'deep_forest:crooked_path',
      'deep_forest:sub_whispering_clearing',
      'sub_whispering_clearing:deep_forest',
      'crooked_path:sub_whispering_clearing',
      'sub_whispering_clearing:crooked_path'
    ]);
    return seamlessPairs.has(`${fromZone}:${toZone}`);
  }

  /**
   * C4-12-27 & C4-134-01: Kiểm tra va chạm với các Trigger chuyển vùng (có cơ chế Debounce/Cooldown & Lockout)
   */
  public checkZoneTransitions(delta: number): void {
    if (this.transitionCooldown > 0) {
      this.transitionCooldown -= delta;
    }

    const now = performance.now();
    if (this.isTransitioning || this.transitionCooldown > 0 || now < this.transitionCooldownUntil) {
      return;
    }

    const isUIBusy =
      this.endingSystem.isEndingActive ||
      this.dialogueSystem.isActive ||
      this.craftingModal.isOpen ||
      this.journalModal.isOpen;

    if (isUIBusy) return;

    const footPos = this.player.getFootPosition();

    // Duyệt qua tất cả các transitions đã nạp trong WorldBuilder
    for (const trans of this.worldBuilder.transitions) {
      // Chỉ kích hoạt trigger thuộc về phân khu người chơi đang đứng
      if (trans.fromZone !== this.currentZoneId || trans.id === 'to_forgotten_sanctum' || trans.id === 'from_forgotten_sanctum') continue;

      const trig = trans.triggerRect;
      if (
        footPos.x >= trig.x &&
        footPos.x <= trig.x + trig.width &&
        footPos.y >= trig.y &&
        footPos.y <= trig.y + trig.height
      ) {
        // A walkable seam changes zone only once the player's foot has crossed it.
        if (trans.status !== 'pending_construction' &&
            this.isSeamlessAdjacentTransition(trans.fromZone, trans.toZone) &&
            WorldGatingSystem.getInstance().isZoneUnlocked(trans.toZone, this.playerState)) continue;
        this.executeTransition(trans);
        return;
      }
    }
  }

  /**
   * C4-12-27 & C4-134-01: Thực thi chuyển vùng an toàn hoặc đẩy lùi nếu đang khóa
   */
  private async crossForgottenSanctum(returning: boolean): Promise<void> {
    if (this.isTransitioning || this.transitionCooldown > 0 || this.lastVigil?.inBattle) return;
    const route = this.worldBuilder.getTransitionById(returning ? 'from_forgotten_sanctum' : 'to_forgotten_sanctum');
    if (!route || route.fromZone !== this.currentZoneId ||
      !WorldGatingSystem.getInstance().isZoneUnlocked(route.toZone, this.playerState)) return;
    const world = this.worldBuilder;
    const camera = this.cameras.main;
    this.isTransitioning = true;
    this.player.forceIdleSync();
    this.player.resetAllInputState();
    this.audioManager.playVigilHoofbeats();
    this.veilSystem.triggerZoneTransitionMist(820);
    camera.fadeOut(630, 20, 37, 33);
    const fade = new Promise<void>(resolve => this.time.delayedCall(660, resolve));
    if (!returning && queueForgottenSanctum(this)) {
      await new Promise<void>(resolve => {
        this.load.once(Phaser.Loader.Events.COMPLETE, () => resolve());
        this.load.start();
      });
    }
    await fade;
    if (this.worldBuilder !== world || !this.sys.isActive()) return;
    this.isTransitioning = false;
    if (!returning && !world.prepareForgottenSanctum()) {
      camera.fadeIn(420, 20, 37, 33);
      this.uiScene?.showPopupMessage('Lối sương chưa ổn định. Hãy thử lại.');
      return;
    }
    this.executeTransition(route, false, true);
    camera.fadeIn(760, 20, 37, 33);
  }

  public executeTransition(trans: TransitionZone, crossedOnFoot = false, throughMist = false): void {
    if (this.isTransitioning || (!crossedOnFoot &&
        (this.transitionCooldown > 0 || performance.now() < this.transitionCooldownUntil))) return;

    const gating = WorldGatingSystem.getInstance();
    // The fallen trunk has a local latch. Unlocking the destination alone cannot lower it.
    const trunkLocked = (trans.id === 'to_outer_woods_via_shortcut' || trans.id === 'to_silent_mire_via_shortcut') &&
      !this.playerState.hasFlag('titan_trunk_shortcut_unlocked');
    const isUnlocked = !trunkLocked && gating.isZoneUnlocked(trans.toZone, this.playerState);
    const evaluation = gating.evaluateTransition(trans.fromZone, trans.toZone, this.playerState);

    // TRƯỜNG HỢP 1: VÙNG ĐÍCH ĐANG KHÓA HOẶC CHỜ HOÀN THIỆN
    if (!isUnlocked || trans.status === 'pending_construction') {
      this.transitionCooldown = 1200; // 1.2s cooldown chống spam
      this.transitionCooldownUntil = performance.now() + 1200;

      // V15-41: Với các vùng liền kề (seamless), dừng di chuyển tự nhiên chứ không snapback về returnPoint xa xôi
      if (!this.isSeamlessAdjacentTransition(trans.fromZone, trans.toZone)) {
        const retPoint = trans.returnPoint || { x: this.player.x, y: this.player.y };
        this.player.setPosition(retPoint.x, retPoint.y);
      }
      this.player.forceIdleSync();

      const reason = trunkLocked
        ? (trans.fromZone === 'silent_mire' ? 'Nhấn [E] để hạ thân cây làm cầu.' : 'Hãy mở chốt cầu từ phía Đầm Lầy Tĩnh Lặng.')
        : evaluation.reason || 'Khu vực này hiện đang bị phong ấn hoặc chưa hoàn thiện lối đi!';
      const hint = !trunkLocked && evaluation.hint ? `\n💡 ${evaluation.hint}` : '';
      if (this.uiScene) {
        this.uiScene.showPopupMessage(`🔒 ${reason} ${hint}`);
      }
      this.audioManager.playInteract();
      return;
    }

    // TRƯỜNG HỢP 2A: PHÂN KHU LIỀN KỀ LIÊN TỤC (SEAMLESS ADJACENT ZONES)
    // Giữ nguyên vị trí và vận tốc di chuyển tự nhiên của người chơi (TUYỆT ĐỐI KHÔNG setPosition/reset velocity)
    if (this.isSeamlessAdjacentTransition(trans.fromZone, trans.toZone)) {
      this.lastTransitionId = trans.id;

      // V14-P7-01: Thu dọn audio loops và VFX overlay trước khi chuyển cảnh
      this.audioManager.cleanupAudioLoops();
      if (this.veilSystem) {
        this.veilSystem.cleanupTransitionVFX();
        this.veilSystem.triggerZoneTransitionMist(350);
      }
      this.worldBuilder.ensureZoneRendered(trans.toZone);
      this.worldBuilder.hibernateDistantZoneObjects(trans.toZone);

      // V14-P8-11: Tự động thoát trạng thái ẩn nấp và tái xác nhận hiển thị nhân vật 100% khi chuyển sang phân khu mới
      if (this.player.stats.isHiding) {
        this.player.exitHiding();
      }
      this.player.setVisible(true);
      this.player.setActive(true);
      this.player.setAlpha(1);

      this.worldBuilder.setActiveZone(trans.toZone);
      this.currentZoneId = trans.toZone;
      this.triggerCreatureObservationsForZone(this.currentZoneId);

      // V1.4 - P6: Tự động kích hoạt trận đấu trùm Miếu Chuông khi bước vào phân khu sau khi giải Cổ Ngữ
      if (trans.toZone === 'broken_bell_shrine' && !this.playerState.hasFlag('boss_mire_warden_defeated') && (this.playerState.hasFlag('mire_root_seal_broken') || this.playerState.hasFlag('shrine_bridge_lowered') || this.playerState.hasFlag('mire_pillars_solved') || this.playerState.hasFlag('mire_puzzle_solved'))) {
        this.time.delayedCall(800, () => {
          this.triggerMireWardenBossEncounter();
        });
      }

      // V14-P8-15A: Tự động nâng memoryAwakeningStage lên 1 khi khám phá Xưởng Chuông Bỏ Hoang
      if (trans.toZone === 'sub_bell_workshop' && this.playerState.memoryAwakeningStage < 1) {
        this.playerState.setMemoryAwakeningStage(1);
        this.audioManager.playWorldInteractSFX('bell');
        this.events.emit('memory_awakening_stage_changed', 1);
        if (this.uiScene) {
          this.uiScene.showPopupMessage('🗡️ [THỨC TỈNH KÝ ỨC - GIAI ĐOẠN 1]: Khám phá Xưởng Chuông Bỏ Hoang gợi lại dư ảnh về một lời thề cổ xưa!');
        }
      }

      return;
    }

    this.worldBuilder.ensureZoneRendered(trans.toZone);
    const destination = SafeSpawnResolver.resolveSafeSpawn(this, trans.targetSpawn.x, trans.targetSpawn.y, trans.toZone);
    if (!destination) {
      this.transitionCooldownUntil = performance.now() + 1500;
      this.uiScene?.showPopupMessage('Lối đi chưa có điểm đến an toàn.');
      return;
    }

    // TRƯỜNG HỢP 2B: CỔNG DỊCH CHUYỂN / PHÂN KHU ĐẶC BIỆT (PORTAL / GATEWAY)
    this.isTransitioning = true;
    this.transitionCooldown = 1500; // 1.5s cooldown chống kích hoạt lặp liên tục
    this.transitionCooldownUntil = performance.now() + 1500;
    this.lastTransitionId = trans.id;
    this.dialogueSystem?.cancelDialogue?.();
    this.uiScene?.closeAllModalsForTransition?.();

    // V14-P7-01: Thu dọn audio loops và VFX overlay trước khi chuyển cảnh
    this.audioManager.cleanupAudioLoops();
    if (this.veilSystem) {
      this.veilSystem.cleanupTransitionVFX();
      this.veilSystem.triggerZoneTransitionMist(350);
    }

    // C4-13-20 & V152-07 (#13): Đảm bảo vùng đích đã dựng và ngủ đông các vùng xa
    this.worldBuilder.hibernateDistantZoneObjects(trans.toZone);

    // Hiệu ứng flash nhẹ camera tạo cảm giác chuyển tiếp tự nhiên
    if (!throughMist) this.cameraSystem.flash(180, 10, 15, 20);

    // Cập nhật camera bounds & physics bounds TRƯỚC khi setPosition/body.reset để không bị kẹp vào bounds cũ
    this.applyCameraBoundsForZone(trans.toZone);

    // Đặt vị trí và hướng nhìn chuẩn xác tại vùng đích
    this.player.setPosition(destination.x, destination.y);
    if (this.player.body) {
      (this.player.body as Phaser.Physics.Arcade.Body).reset(destination.x, destination.y);
    }
    const targetFacing = this.resolveTransitionFacing(trans);
    this.player.setFacing(targetFacing);
    this.player.forceIdleSync();

    // C4-13-02: Canh giữa camera ngay lập tức vào vị trí nhân vật tại vùng mới
    this.cameraSystem.centerOn(destination.x, destination.y);
    // C4-12-29: Cập nhật culling ngay lập tức cho vùng đích mới
    this.worldBuilder.updateCameraCulling(this.cameras.main);

    // C4-13-02 / V14-P8-11: Bảo đảm nhân vật thoát trạng thái ẩn nấp và luôn hiển thị rõ ràng khi qua ranh giới cổng dịch chuyển
    if (this.player.stats.isHiding) {
      this.player.exitHiding();
    }
    this.player.setVisible(true);
    this.player.setActive(true);
    this.player.setAlpha(1);

    // Cập nhật âm thanh & phân khu
    this.worldBuilder.setActiveZone(trans.toZone);
    this.currentZoneId = trans.toZone;
    this.previousZoneId = trans.toZone;
    if (this.wildlifeSystem) {
      this.wildlifeSystem.switchZone(this.currentZoneId);
    }
    this.triggerCreatureObservationsForZone(this.currentZoneId);
    this.playerState.setCurrentZone(trans.toZone);
    if (trans.toZone === 'forgotten_sanctum') {
      this.playerState.setFlag('wdn06_sanctum_entered');
      this.uiScene?.updateQuestTracker();
    }
    this.audioManager.setAmbienceZone(trans.toZone);
    this.audioManager.preloadZoneAudio(trans.toZone);

    // Hiển thị banner khu vực mới
    const targetZoneData = this.worldBuilder.getZone(trans.toZone);
    if (targetZoneData && this.uiScene) {
      this.lastZoneBannerTime = performance.now();
      this.lastBannerZoneId = trans.toZone;
      this.uiScene.showZoneBanner(targetZoneData.atmosphere);
      this.cameraSystem.shake(120, 0.003);
    }

    // Tự động lưu checkpoint nếu không trong cuộc rượt đuổi
    if (!this.isAct5ChaseActive) {
      const title = targetZoneData?.atmosphere.titleVietnamese || trans.toZone;
      SaveManager.saveGame(`KHU VỰC: ${title}`, trans.toZone, this.player.x, this.player.y);
    }

    // V1.4 - P6: Tự động kích hoạt trận đấu trùm Miếu Chuông khi bước vào phân khu sau khi giải Cổ Ngữ
    if (trans.toZone === 'broken_bell_shrine' && !this.playerState.hasFlag('boss_mire_warden_defeated') && (this.playerState.hasFlag('mire_root_seal_broken') || this.playerState.hasFlag('shrine_bridge_lowered') || this.playerState.hasFlag('mire_pillars_solved') || this.playerState.hasFlag('mire_puzzle_solved'))) {
      this.time.delayedCall(800, () => {
        this.triggerMireWardenBossEncounter();
      });
    }

    // V14-P8-15A: Tự động nâng memoryAwakeningStage lên 1 khi khám phá Xưởng Chuông Bỏ Hoang
    if (trans.toZone === 'sub_bell_workshop' && this.playerState.memoryAwakeningStage < 1) {
      this.playerState.setMemoryAwakeningStage(1);
      this.audioManager.playWorldInteractSFX('bell');
      this.events.emit('memory_awakening_stage_changed', 1);
      if (this.uiScene) {
        this.uiScene.showPopupMessage('🗡️ [THỨC TỈNH KÝ ỨC - GIAI ĐOẠN 1]: Khám phá Xưởng Chuông Bỏ Hoang gợi lại dư ảnh về một lời thề cổ xưa!');
      }
    }

    // Mở cờ trạng thái sau một nhịp ngắn
    this.time.delayedCall(throughMist ? 640 : 200, () => {
      this.isTransitioning = false;
    });
  }

  public teleportForDeveloper(zoneId: ZoneId, x: number, y: number): void {
    const dev = DeveloperModeManager.getInstance();
    const zone = this.worldBuilder.getZone(zoneId);
    if (!dev.isEnabled || this.player.isDead()) return;
    if (!zone || WorldGatingSystem.isZonePending(zoneId)) {
      this.uiScene?.showPopupMessage('Phân khu này chưa có điểm đến cho QA.');
      return;
    }

    const insideZone = (atX: number, atY: number) => {
      const foot = SafeSpawnResolver.getFootBoundingBox(atX, atY);
      const bounds = zone.bounds;
      return foot.left >= bounds.x && foot.right <= bounds.x + bounds.width &&
        foot.top >= bounds.y && foot.bottom <= bounds.y + bounds.height;
    };
    if (!insideZone(x, y)) {
      this.uiScene?.showPopupMessage('Tọa độ nằm ngoài phân khu đã chọn.');
      return;
    }

    if (!dev.markDevUsed()) return;

    if (isTiledWorldMapZone(zoneId) && !isTiledZoneAssetsReady(this, zoneId)) {
      void this.worldBuilder.ensureZoneTiledLoaded(zoneId).then(() => {
        if (!this.sys.isActive()) return;
        this.finishDeveloperTeleport(zoneId, x, y, insideZone);
      });
      return;
    }

    this.finishDeveloperTeleport(zoneId, x, y, insideZone);
  }

  private finishDeveloperTeleport(zoneId: ZoneId, x: number, y: number, insideZone: (atX: number, atY: number) => boolean): void {
    this.worldBuilder.ensureZoneRendered(zoneId);
    const spawn = SafeSpawnResolver.resolveSafeSpawn(this, x, y, zoneId);
    if (!spawn || !insideZone(spawn.x, spawn.y)) {
      this.uiScene?.showPopupMessage('Không tìm được vị trí an toàn để dịch chuyển.');
      return;
    }
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    body.reset(spawn.x, spawn.y);
    body.updateFromGameObject();
    this.player.resetAllInputState();

    this.currentZoneId = zoneId;
    this.previousZoneId = zoneId;
    this.playerState.setCurrentZone(zoneId);
    this.worldBuilder.setActiveZone(zoneId);
    this.worldBuilder.hibernateDistantZoneObjects(zoneId);
    this.wildlifeSystem.switchZone(zoneId);
    this.applyCameraBoundsForZone(zoneId);
    this.cameraSystem.centerOn(spawn.x, spawn.y);
    this.audioManager.setAmbienceZone(zoneId);
    this.audioManager.preloadZoneAudio(zoneId);
    this.transitionCooldown = 1000;
    this.transitionCooldownUntil = performance.now() + 1000;
  }

  private handleZoneLogic(): void {
    const footPos = this.player.getFootPosition();
    const detectedZone = this.worldBuilder.detectCurrentZone(footPos);

    if (detectedZone !== this.currentZoneId && !this.isTransitioning &&
        this.isSeamlessAdjacentTransition(this.currentZoneId, detectedZone)) {
      const route = this.worldBuilder.transitions.find(t =>
        t.fromZone === this.currentZoneId && t.toZone === detectedZone);
      const gating = WorldGatingSystem.getInstance();
      if (route && route.status !== 'pending_construction' && gating.isZoneUnlocked(detectedZone, this.playerState)) {
        this.executeTransition(route, true);
      } else if (!route && gating.isZoneUnlocked(detectedZone, this.playerState)) {
        this.worldBuilder.ensureZoneRendered(detectedZone);
        this.worldBuilder.setActiveZone(detectedZone);
        this.currentZoneId = detectedZone;
      }
    }

    this.playerState.setCurrentZone(this.currentZoneId);

    // C4-12-03: Kiểm tra bước qua Cổng Đông làng Bellhollow (gateX = 1485, khi x >= 1500)
    if (this.currentZoneId === 'bellhollow' && footPos.x >= 1500 && this.playerState.isEastGateUnlocked()) {
      this.playerState.advanceStoryQuest('Q04_ANCIENT_RUNES');
      const q04 = this.playerState.quests.get('Q04_ANCIENT_RUNES');
      const t1 = q04?.tasks.find(t => t.id === 't1');
      if (t1 && !t1.done) {
        this.playerState.completeQuestTask('Q04_ANCIENT_RUNES', 't1');
        if (this.uiScene) {
          this.uiScene.showPopupMessage('✔ Nhiệm vụ: Đã bước qua Cổng Đông của làng Bellhollow!');
        }
      }
    }

    if (this.currentZoneId === 'crooked_path') {
      if (this.playerState.isEastGateUnlocked()) {
        this.playerState.advanceStoryQuest('Q04_ANCIENT_RUNES');
        this.playerState.completeQuestTask('Q04_ANCIENT_RUNES', 't1');
      }
    } else if (this.currentZoneId === 'silent_mire') {
      this.playerState.completeQuestTask('Q04_ANCIENT_RUNES', 't1');
      this.playerState.completeQuestTask('Q04_ANCIENT_RUNES', 't2');
      this.playerState.advanceStoryQuest('Q05_SOLVE_MIRE');
    }

    if (this.currentZoneId !== this.previousZoneId) {
      // Điều chỉnh lộ trình tuần tra của The Listener khi chuyển giữa các phân khu rừng Frontier
      if (this.listenerMonster && this.currentZoneId === 'deep_forest' && this.previousZoneId !== 'deep_forest') {
        const dfWaypoints = [
          { x: 2080, y: -140 },
          { x: 1820, y: -230 },
          { x: 2160, y: -320 },
          { x: 2380, y: -480 },
          { x: 2620, y: -280 }
        ];
        this.listenerMonster.ai.setWaypoints(dfWaypoints);
        if (this.listenerMonster.y >= 0) {
          this.listenerMonster.setPosition(2380, -480);
          this.listenerMonster.setVelocity(0, 0);
        }
      } else if (this.listenerMonster && this.currentZoneId === 'crooked_path' && this.previousZoneId === 'deep_forest') {
        const cpWaypoints = [
          { x: 1950, y: 220 },
          { x: 2280, y: 380 },
          { x: 2600, y: 240 },
          { x: 2350, y: 160 }
        ];
        this.listenerMonster.ai.setWaypoints(cpWaypoints);
        if (this.listenerMonster.y < 0) {
          this.listenerMonster.setPosition(2280, 380);
          this.listenerMonster.setVelocity(0, 0);
        }
      }

      const dangerousZones = new Set(['outer_woods', 'crooked_path', 'silent_mire', 'deep_forest', 'sub_bell_workshop', 'broken_bell_shrine']);
      if (this.currentZoneId === 'bellhollow' && dangerousZones.has(this.previousZoneId)) {
        const nowHome = Date.now();
        if (nowHome - this.lastBellhollowHomecomingTime > 90000) {
          this.lastBellhollowHomecomingTime = nowHome;
          this.playerState.modifyComposure(5);
          this.playerState.emit('stats_changed', this.playerState.stats);
          if (this.uiScene && !this.isCinematicPilotActive) {
            this.uiScene.showPopupMessage('🔥 Ánh lửa Bellhollow đón bạn trở về. Nhịp thở dần lắng lại sau màn sương ngoài kia (+5 Tinh Thần).');
          }
        }
      }

      this.previousZoneId = this.currentZoneId;
      if (this.wildlifeSystem) {
        this.wildlifeSystem.switchZone(this.currentZoneId);
      }

      // C4-12-22 & C4-12-27: Tự động mở rộng giới hạn thế giới và góc nhìn camera khi tiến vào Rừng Sâu
      this.applyCameraBoundsForZone(this.currentZoneId);

      // C4-12-15: Chuyển đổi nhạc nền êm ái theo vùng mới (Crossfade không chồng lặp)
      this.audioManager.setAmbienceZone(this.currentZoneId);
      this.audioManager.preloadZoneAudio(this.currentZoneId);
      this.prefetchMireWardenAssets();
      // C4-12-10: Ghi nhận phân khu đã khám phá vào PlayerState
      this.playerState.markZoneVisited(this.currentZoneId);

      const zoneData = this.worldBuilder.getActiveZone();
      // C4-13-19: Khống chế thời gian chờ (cooldown 4 giây) và chống lặp zone cho bảng thông báo tên phân khu
      const now = performance.now();
      const isCooldownElapsed = now - this.lastZoneBannerTime >= 4000;
      const isDifferentBannerZone = this.currentZoneId !== this.lastBannerZoneId;

      if (zoneData && this.uiScene && isCooldownElapsed && isDifferentBannerZone) {
        this.lastZoneBannerTime = now;
        this.lastBannerZoneId = this.currentZoneId;
        this.uiScene.showZoneBanner(zoneData.atmosphere);
        this.cameraSystem.shake(150, 0.003);
      }

      // Auto-save checkpoint khi chuyển zone (nếu không đang trong cuộc rượt đuổi)
      if (!this.isAct5ChaseActive) {
        const title = zoneData?.atmosphere.titleVietnamese || this.currentZoneId;
        SaveManager.saveGame(`KHU VỰC: ${title}`, this.currentZoneId, this.player.x, this.player.y);
      }
    }
  }

  /**
   * C4-12-15: Xác định chất liệu bề mặt dưới chân người chơi để phát âm bước chân sống động
   */
  private detectCurrentTerrain(zoneId: ZoneId, x: number, y: number): TerrainType {
    if (zoneId === 'silent_mire') {
      // Ván gỗ lát trên đầm lầy
      if (y >= 470 && y <= 535) return 'wood';
      return 'mud';
    }
    if (zoneId === 'drowned_mire_depths') {
      // Cầu ván gỗ mục nát đầm lầy chìm
      if (x >= 3340 && x <= 3460) return 'wood';
      return 'mud';
    }
    if (zoneId === 'broken_bell_shrine' || zoneId === 'ancient_rune_puzzle' || zoneId === 'sunken_crypt_ruins' || zoneId === 'veil_origin_cavern') {
      if (zoneId === 'broken_bell_shrine' && (x < 800 || x > 1120 || y < 320 || y > 500)) return 'dirt';
      return 'stone';
    }
    if (zoneId === 'sub_root_cellar' || zoneId === 'sub_bell_workshop') {
      return 'wood';
    }
    if (zoneId === 'bellhollow') {
      // Đá lát quảng trường trung tâm, quanh giếng làng và chân tháp chuông
      if (x >= 640 && x <= 1040 && y >= 250 && y <= 450) {
        return 'stone';
      }
      // Các thềm gỗ / hiên nhà
      if (y <= 240 && ((x >= 660 && x <= 750) || (x >= 930 && x <= 1020))) {
        return 'wood';
      }
      // Vùng thảm cỏ ven vườn / rào làng
      if (y >= 520 || x <= 500) {
        return 'grass';
      }
      return 'dirt';
    }
    if (zoneId === 'crooked_path' || zoneId === 'outer_woods' || zoneId === 'deep_forest' || zoneId === 'abyssal_chasm') {
      return 'dirt';
    }
    return 'grass';
  }

  private handleInteractions(delta: number = 16): void {
    // PASS T13, T15, T16 & C4-13-11: Khi hộp thoại đang mở hoặc Modal (Chế tạo, Sổ tay, Tạm dừng) mở, BẮT BUỘC ẩn ngay lập tức nhãn gợi ý và nhãn NPC
    if (
      this.dialogueSystem.isActive ||
      this.lastVigil?.inBattle ||
      this.craftingModal.isOpen ||
      this.journalModal.isOpen ||
      this.pauseModal.isOpen ||
      (this.uiScene && this.uiScene.isAnyModalOpen) ||
      this.isGameplayInputLocked()
    ) {
      if (this.uiScene) {
        this.uiScene.setInteractionPrompt(null);
      }
      this.clearInteractionOutline();
      for (const npc of this.npcs) {
        npc.setNearby(false);
      }
      return;
    }

    // C4-13-01 & V15-34: Ưu tiên tối thượng cho trạng thái ẩn nấp (Hiding & Stealth Stance)
    // Khi đang núp, người chơi bấm [E] hoặc phím di chuyển WASD/Mũi tên (sau 150ms) sẽ thoát ra ngay lập tức
    if (this.player.stats.isHiding) {
      this.clearInteractionOutline();

      // V15-34 Sanity Check: Nếu không đứng gần bất kỳ hiding spot nào trong bán kính 96px, tự động dọn dẹp trạng thái ẩn nấp bị kẹt
      const isNearAnyHidingSpot = this.worldBuilder && this.worldBuilder.interactables && this.worldBuilder.interactables.some(
        i => (i.actionId === 'hide_player' || i.type === 'hiding_spot') &&
             Math.hypot(this.player.x - i.x, this.player.y - i.y) <= 96
      );

      if (!isNearAnyHidingSpot) {
        this.player.resetAllActionAndMotionStates();
        if (this.uiScene) {
          this.uiScene.setInteractionPrompt(null);
        }
        return;
      }

      if (this.uiScene) {
        this.uiScene.setInteractionPrompt('[E] Rời chỗ ẩn nấp', this.player.x, this.player.y - 36);
      }
      for (const npc of this.npcs) {
        npc.setNearby(false);
      }
      const timeInHiding = Date.now() - this.player.hidingTimestamp;
      const isExitRequested = this.player.isInteractRequested() || (timeInHiding >= 150 && this.player.hasMovementInput());
      if (isExitRequested) {
        this.executeMapInteraction('hide_player', 'chỗ trốn');
      }
      return;
    }

    const px = this.player.x;
    const py = this.player.y;

    // C4-132-02: Ghi nhận thời điểm bấm [E] với bộ đệm (input buffer) 150ms để vừa chạy tới vừa bấm là kích hoạt ngay
    if (this.player.isInteractRequested()) {
      this.lastEKeyPressTime = Date.now();
    }
    const isEBuffered = (Date.now() - this.lastEKeyPressTime) <= 150;

    const footPos = this.player.getFootPosition();
    const fx = footPos.x;
    const fy = footPos.y;
    const playerFacing = this.player.facing || 'down';
    const faceVecX = playerFacing === 'left' ? -1 : playerFacing === 'right' ? 1 : 0;
    const faceVecY = playerFacing === 'up' ? -1 : playerFacing === 'down' ? 1 : 0;

    type CandidateKind = 'boss' | 'npc' | 'vigil' | 'station' | 'prop' | 'gather' | 'hiding';
    interface InteractionCandidate {
      kind: CandidateKind;
      dist: number;
      triggerDist: number;
      promptText: string;
      x: number;
      y: number;
      promptX?: number;
      promptY?: number;
      outlineFootY?: number;
      width?: number;
      height?: number;
      proximityAlpha: number;
      hasQuestPriority?: boolean;
      targetRef?: any;
      targetSprite?: Phaser.GameObjects.Sprite;
      depth?: number;
      isAlreadyRead?: boolean;
      action: () => void;
    }

    const candidates: InteractionCandidate[] = [];
    const vigil = this.lastVigil?.candidate();
    if (vigil) candidates.push({
      ...vigil, kind: 'vigil', triggerDist: 52, proximityAlpha: 1,
      promptY: vigil.y - 20, depth: vigil.y, width: 18, height: 10,
    });

    // 1. Kiểm tra NPC gần (V15-25: quét nhãn tên <= 95px; đồng bộ nhất quán khoảng cách tương tác = 62px)
    let closestNPC: NPCEntity | null = null;
    let minNpcDist = 999999;
    for (const npc of this.npcs) {
      npc.update(delta);
      const dist = Math.min(Math.hypot(px - npc.x, py - npc.y), Math.hypot(fx - npc.x, fy - npc.y));
      npc.setQuestStatus(this.getNPCQuestStatus(npc.spec.id));
      if (dist <= 95 && dist < minNpcDist) {
        minNpcDist = dist;
        closestNPC = npc;
      }
    }

    if (closestNPC && minNpcDist <= 62) {
      const npc = closestNPC;
      const dist = minNpcDist;
      const triggerDist = 62;
      const npcQuest = this.getNPCQuestStatus(npc.spec.id);
      const hasQuestPriority = npcQuest === 'new' || npcQuest === 'complete';
      let baseName = `Trò chuyện với ${npc.spec.name}`;
      if (npc.spec.id === 'npc_campfire_knight') {
        baseName = 'Trò chuyện với Kỵ Sĩ Vaelen';
      }
      const promptText = `[E] ${baseName}`;
      candidates.push({
        kind: 'npc',
        dist,
        triggerDist,
        promptText,
        hasQuestPriority,
        x: npc.x,
        y: npc.y - 16,
        promptX: npc.x,
        promptY: npc.y - 48,
        outlineFootY: npc.y,
        width: 24,
        height: 34,
        proximityAlpha: 0.95,
        targetRef: npc,
        targetSprite: npc.npcSprite,
        depth: npc.depth,
        action: () => {
          this.player.playInteract();
          let dKey = npc.spec.dialogueKey;
          if (npc.spec.id === 'npc_garth') {
              const hasBrokenLantern = this.playerState.getItemCount('item_broken_patrol_lantern') > 0 || this.playerState.hasFlag('has_broken_lantern');
              if (hasBrokenLantern && !this.playerState.hasFlag('garth_lantern_rewarded')) {
                dKey = 'garth_broken_lantern_complete';
              } else if (this.playerState.hasFlag('inspected_echo_pillar') && !this.playerState.hasFlag('garth_patrol_rewarded')) {
                dKey = 'garth_quest_clearing_patrol';
                this.playerState.setFlag('garth_patrol_rewarded');
                this.playerState.addItem('eqp_trail_boots', 1);
                this.playerState.completeQuestTask('SQ04_CLEARING_PATROL', 't3');
                if (this.uiScene) {
                  this.uiScene.showPopupMessage('🎁 Garth đã tặng bạn: Ủng Đi Rừng (Trail Boots)! Giảm 30% tiếng ồn bước chân.');
                }
              } else if (this.playerState.canRevealPlayerIdentity() && this.playerState.isEastGateUnlocked()) {
                dKey = 'garth_black_knight_reverence';
              } else if (!this.playerState.hasFlag('talked_to_villagers')) {
                if (this.playerState.hasFlag('talked_to_edda') && this.playerState.isEastGateUnlocked()) {
                  this.playerState.setFlag('talked_to_villagers');
                  dKey = QuestSystem.getInstance().getCurrentStageNumber(this.playerState) === 1
                    ? 'garth_guide_to_mire'
                    : 'garth_east_gate_open';
                } else {
                  dKey = 'garth_warning';
                }
              } else if (!this.playerState.hasFlag('talked_to_edda')) {
                dKey = 'garth_reminder_edda';
              } else if (!this.playerState.isEastGateUnlocked()) {
                dKey = 'garth_reminder_gate_locked';
              } else {
                if (QuestSystem.getInstance().getCurrentStageNumber(this.playerState) === 1) {
                  dKey = 'garth_guide_to_mire';
                } else {
                  dKey = 'garth_east_gate_open';
                }
              }
            } else if (npc.spec.id === 'npc_edda') {
              if (this.playerState.hasFlag('has_bell_mold') && !this.playerState.hasFlag('edda_mold_rewarded')) {
                dKey = 'edda_quest_bell_memory';
                this.playerState.setFlag('edda_mold_rewarded');
                this.playerState.completeQuestTask('SQ02_BELL_MEMORY', 't2');
              } else if (this.playerState.canRevealPlayerIdentity() && this.playerState.isEastGateUnlocked()) {
                dKey = 'edda_black_knight_reverence';
              } else if (!this.playerState.hasFlag('talked_to_edda')) {
                dKey = 'edda_intro';
              } else if (!this.playerState.isEastGateUnlocked()) {
                dKey = 'edda_reminder_locked';
              } else {
                if (QuestSystem.getInstance().getCurrentStageNumber(this.playerState) === 1) {
                  dKey = 'edda_guide_to_mire';
                } else {
                  dKey = 'edda_reminder_open';
                }
              }
            } else if (npc.spec.id === 'npc_neris') {
              // C4-132-05: Kích hoạt cơ chế cứu trợ hạt giống khi trò chuyện với Neris
              if (this.farmingSystem) {
                this.farmingSystem.checkAndGrantEmergencySeeds((msg) => {
                  if (this.uiScene) this.uiScene.showPopupMessage(msg);
                });
              }
              const hasRootFlower = this.playerState.getItemCount('item_root_flower') > 0 || this.playerState.hasFlag('has_root_flower');
              if (hasRootFlower && !this.playerState.hasFlag('neris_flower_rewarded')) {
                dKey = 'neris_root_flower_complete';
              } else if (this.playerState.hasFlag('has_rare_roots') && !this.playerState.hasFlag('neris_tea_rewarded')) {
                dKey = 'neris_quest_cellar_tea';
                this.playerState.setFlag('neris_tea_rewarded');
                this.playerState.completeQuestTask('SQ03_CELLAR_TEA', 't3');
              } else if (this.playerState.canRevealPlayerIdentity() && this.playerState.isEastGateUnlocked()) {
                dKey = 'neris_black_knight_reverence';
              } else if (!this.playerState.hasFlag('talked_to_neris')) {
                dKey = 'neris_intro';
              } else if (!this.playerState.isEastGateUnlocked()) {
                dKey = 'neris_heal_locked';
              } else {
                dKey = 'neris_heal_open';
              }
            } else if (npc.spec.id === 'npc_bram') {
              const hasMold = this.playerState.getItemCount('item_bell_mold') > 0 || this.playerState.hasFlag('has_bell_mold');
              const hasRune = this.playerState.getItemCount('quest_rune_fragment') > 0 || this.playerState.hasFlag('has_rune_fragment');
              const hasKey = this.playerState.getItemCount('quest_purification_key') > 0 || this.playerState.hasFlag('has_purification_key');
              const isSealAlreadyBroken = this.playerState.hasFlag('mire_root_seal_broken') || this.playerState.hasFlag('shrine_bridge_lowered');
              const isKeyAlreadyCrafted = isSealAlreadyBroken || this.playerState.hasFlag('purification_key_crafted') || this.playerState.hasFlag('purification_key_received');
              if (!hasKey && !isKeyAlreadyCrafted && hasMold && hasRune) {
                dKey = 'bram_help_forge_purification_key';
                QuestSystem.getInstance().craftPurificationKey(this.playerState);
                if (this.uiScene) {
                  this.uiScene.showPopupMessage('🔑 Bram đã rèn thành công: [Chìa Khóa Thanh Tẩy]!');
                  this.uiScene.updateQuestTracker();
                }
              } else if (this.playerState.hasFlag('has_runed_iron_part') && !this.playerState.hasFlag('bram_iron_rewarded')) {
                dKey = 'bram_quest_runed_iron';
                this.playerState.setFlag('bram_iron_rewarded');
                this.playerState.completeQuestTask('SQ01_RUNED_IRON', 't2');
              } else if (this.playerState.canRevealPlayerIdentity()) {
                dKey = 'bram_black_knight_reverence';
              } else {
                dKey = 'bram_chat';
              }
            } else if (npc.spec.id === 'npc_finn') {
              if (this.playerState.canRevealPlayerIdentity()) {
                dKey = 'finn_black_knight_reverence';
              } else if (!this.playerState.hasFlag('talked_to_finn_rumors')) {
                dKey = 'finn_rumors';
              } else {
                dKey = 'finn_chat';
              }
            } else if (npc.spec.id === MORDRIC_NPC_ID && this.playerState.hasFlag('mordric_memory_intro_heard')) {
              dKey = this.lastVigil?.mordric() ?? 'mordric_memory_wait';
            } else if (npc.spec.id === 'npc_campfire_knight') {
              CampSanctuarySystem.getInstance().onDialogueStart(this.player.x);
              const hasPurificationKey = this.playerState.getItemCount('quest_purification_key') > 0 || this.playerState.hasFlag('has_purification_key');
              const hasMold = this.playerState.getItemCount('item_bell_mold') > 0 || this.playerState.hasFlag('has_bell_mold');
              const hasRune = this.playerState.getItemCount('quest_rune_fragment') > 0 || this.playerState.hasFlag('has_rune_fragment');
              const hasCrest = this.playerState.getItemCount('quest_corrupted_crest') > 0 ||
                               this.playerState.hasFlag('corrupted_crest_obtained');
              const isSealAlreadyBroken = this.playerState.hasFlag('mire_root_seal_broken') || this.playerState.hasFlag('shrine_bridge_lowered');
              const isKeyAlreadyCrafted = isSealAlreadyBroken || this.playerState.hasFlag('purification_key_crafted') || this.playerState.hasFlag('purification_key_received');

              const vigilOath = this.lastVigil?.vaelen() ?? false;
              if (hasPurificationKey && !isSealAlreadyBroken && !vigilOath) {
                dKey = 'vaelen_reminder_use_purification_key';
              } else if (!isKeyAlreadyCrafted && hasMold && hasRune) {
                dKey = 'vaelen_forge_purification_key';
                const wasRevealed = this.playerState.canRevealPlayerIdentity();
                const crafted = QuestSystem.getInstance().craftPurificationKey(this.playerState);
                if (crafted) {
                  this.promoteToMemoryStage3();
                }
                const justRevealed = !wasRevealed && this.playerState.canRevealPlayerIdentity();
                if (this.uiScene) {
                  if (!justRevealed) {
                    this.uiScene.showPopupMessage('🔑 Sir Vaelen đã tôi luyện thành công: [Chìa Khóa Thanh Tẩy]!');
                  }
                  this.uiScene.updateQuestTracker();
                }
              } else if (vigilOath) {
                dKey = 'wdn05_vaelen_oath';
              } else if (!isKeyAlreadyCrafted && hasMold) {
                dKey = 'vaelen_mold_reminder';
              } else if (!isKeyAlreadyCrafted && hasCrest && !this.playerState.hasFlag('vaelen_mold_quest_assigned')) {
                dKey = 'vaelen_examine_crest_and_seek_mold';
              } else if (!isKeyAlreadyCrafted && hasCrest && !hasMold) {
                dKey = 'vaelen_mold_reminder';
              } else if (this.playerState.hasFlag('campfire_knight_q3_completed')) {
                dKey = 'campfire_knight_idle_talk';
              } else if (this.playerState.hasFlag('campfire_knight_q3_accepted')) {
                const hasDefeatedMordric = this.playerState.hasFlag('boss_hooded_knight_defeated');
                if (hasDefeatedMordric) {
                  dKey = 'campfire_knight_q3_complete';
                } else {
                  dKey = 'campfire_knight_q3_reminder';
                }
              } else if (this.playerState.hasFlag('campfire_knight_q2_accepted')) {
                const hasRunedIron = (this.playerState.getItemCount('mat_runed_iron') > 0 ||
                                      this.playerState.getItemCount('item_knight_journal_page') > 0 ||
                                      this.playerState.hasFlag('has_runed_iron_part') ||
                                      this.playerState.hasFlag('workshop_visited'));
                if (hasRunedIron) {
                  dKey = 'campfire_knight_q2_complete';
                  this.playerState.completeQuestTask('SQ07_LOST_COMRADES', 't1');
                  this.playerState.completeQuestTask('SQ07_LOST_COMRADES', 't2');
                  this.playerState.completeQuestTask('SQ07_LOST_COMRADES', 't3');
                  this.playerState.setFlag('campfire_knight_q2_completed');
                  if (this.uiScene) {
                    this.uiScene.showPopupMessage('📜 Sir Vaelen — Kỵ Sĩ Trầm Mặc đã nhận lại kỷ vật đồng đội và mở khóa Nhiệm Vụ 3!');
                  }
                } else {
                  dKey = 'campfire_knight_q2_reminder';
                }
              } else if (this.playerState.hasFlag('campfire_knight_q1_accepted')) {
                const hasWoodAndResin = (this.playerState.getItemCount('res_dry_wood') >= 2 && this.playerState.getItemCount('res_tree_resin') >= 2) ||
                                        (this.playerState.campfireLevel >= 2) ||
                                        this.playerState.hasFlag('outer_woods_scouted');
                if (hasWoodAndResin) {
                  dKey = 'campfire_knight_q1_complete';
                  this.playerState.completeQuestTask('SQ06_KEEP_FIRE', 't1');
                  this.playerState.completeQuestTask('SQ06_KEEP_FIRE', 't2');
                  this.playerState.completeQuestTask('SQ06_KEEP_FIRE', 't3');
                  this.playerState.setFlag('campfire_knight_q1_completed');
                  if (this.playerState.memoryAwakeningStage < 1) {
                    this.playerState.setMemoryAwakeningStage(1);
                    this.events.emit('memory_awakening_stage_changed', 1);
                  }
                  if (this.playerState.campfireLevel < 2) {
                    this.playerState.campfireLevel = 2;
                  }
                  if (this.uiScene) {
                    this.uiScene.showPopupMessage('🔥 Hoàn thành: Giữ Lửa Trong Sương! Bếp Lửa Hồng nâng lên Cấp 2.');
                  }
                } else {
                  dKey = 'campfire_knight_q1_reminder';
                }
              } else {
                dKey = 'campfire_knight_intro';
                this.playerState.setFlag('talked_to_campfire_knight');
              }
            }
            this.audioManager.playInteract();
            this.dialogueSystem.startDialogue(dKey);
          }
        });
    }

    // 2. Kiểm tra mỏ tài nguyên gần (triggerDist: 52px thống nhất theo footPos)
    const nearbyResources = this.inventorySystem.getNearbyAvailableNodes(fx, fy, 60);
    for (const nearbyResource of nearbyResources) {
      const resDist = Math.min(
        nearbyResource.distance,
        Math.hypot(px - nearbyResource.x, py - nearbyResource.y)
      );
      const resTriggerDist = 52;
      if (resDist > resTriggerDist) continue;
      const baseName = `Thu thập ${nearbyResource.itemName} (x${nearbyResource.count})`;
      candidates.push({
        kind: 'gather',
        dist: resDist,
        triggerDist: resTriggerDist,
        promptText: `[E] ${baseName}`,
        x: nearbyResource.x,
        y: nearbyResource.y,
        promptX: nearbyResource.x,
        promptY: nearbyResource.y - 20,
        outlineFootY: nearbyResource.y,
        width: 22,
        height: 22,
        proximityAlpha: 0.95,
        targetRef: nearbyResource,
        depth: nearbyResource.y,
        action: () => {
          const wasQ03T1Done =
            this.playerState.quests.get('Q03_PREPARE_RESOURCES')?.tasks.find(t => t.id === 't1')?.done ?? false;
          const harvestResult = this.inventorySystem.checkHarvestNearby(
            nearbyResource.x,
            nearbyResource.y,
            24
          );
          const nowQ03T1Done =
            this.playerState.quests.get('Q03_PREPARE_RESOURCES')?.tasks.find(t => t.id === 't1')?.done ?? false;

          if (harvestResult && this.uiScene) {
            this.audioManager.playResourceGather(harvestResult.itemId);
            this.player.playGather();
            this.uiScene.setInteractionPrompt(null);
            this.clearInteractionOutline();
            const milestoneJustFired =
              !wasQ03T1Done && nowQ03T1Done && this.playerState.getStoryQuestId() === 'Q03_PREPARE_RESOURCES';
            if (!milestoneJustFired) {
              this.uiScene.showPopupMessage(`✔ Đã thu thập: +${harvestResult.count} ${harvestResult.itemName}`);
            }
          }
        }
      });
    }

    // 2.5. Kiểm tra các ô đất trồng thảo dược tại Sanctuary Farm (triggerDist: 52px, quét gợi ý: 65px)
    if (this.currentZoneId === 'bellhollow' || this.currentZoneId === 'sanctuary_farm') {
      const nearbyPlot = this.farmingSystem.checkNearbyPlot(px, py, 65);
      if (nearbyPlot) {
        const plotDist = Math.hypot(fx - nearbyPlot.x, fy - nearbyPlot.y);
        const plotTriggerDist = 52;
        const isWithinPlotRange = plotDist <= plotTriggerDist;

        // C4-132-05: Kiểm tra cơ chế cứu trợ hạt giống khi người chơi đứng tại khu vực ô đất trồng ở Sanctuary Farm
        if (this.currentZoneId === 'sanctuary_farm' && isWithinPlotRange) {
          this.farmingSystem.checkAndGrantEmergencySeeds((msg) => {
            if (this.uiScene) this.uiScene.showPopupMessage(msg);
          });
        }

        if (isWithinPlotRange) {
          const rawPrompt = this.farmingSystem.getPlotPrompt(nearbyPlot);
          const basePlotName = rawPrompt.replace(/^\[E\]\s*/, '');
          candidates.push({
            kind: 'gather',
            dist: plotDist,
            triggerDist: plotTriggerDist,
            promptText: `[E] ${basePlotName}`,
            x: nearbyPlot.x,
            y: nearbyPlot.y,
            promptX: nearbyPlot.x,
            promptY: nearbyPlot.y - 20,
            outlineFootY: nearbyPlot.y,
            proximityAlpha: 0.95,
            targetRef: nearbyPlot,
            depth: nearbyPlot.y,
            action: () => {
              this.player.playGather();
              this.farmingSystem.interactWithPlot(nearbyPlot.id, (feedbackMsg: string) => {
                if (this.uiScene) {
                  this.uiScene.showPopupMessage(feedbackMsg);
                }
              });
            }
          });
        }
      }
    }

    // 3. Kiểm tra các vật thể, Bàn Chế Tạo và câu đố trên bản đồ (chỉ đưa vào ứng viên khi thực sự trong tầm [E])
    const nearbyList = this.worldBuilder.getNearbyInteractables(footPos, 68);
    for (const { item: nearby, dist } of nearbyList) {
      const worldTriggerDist = nearby.triggerRadius ?? WORLD_INTERACTION_RADIUS;
      if (dist > worldTriggerDist) continue;
      const isHidingSpot = nearby.type === 'hiding_spot' || nearby.actionId === 'hide_player';
      const isStation = nearby.actionId === 'open_herbal_cauldron' ||
        nearby.actionId === 'open_crafting_bench' ||
        nearby.actionId === 'open_camp_chest' ||
        nearby.actionId === 'interact_camp_fire';
      let rawPrompt = isHidingSpot ? 'Ẩn nấp' : nearby.promptText;

      // V15-30 / V15-33: Kiểm tra nếu là mẩu nhật ký / biển báo / văn bia trong TORN_PAGES_REGISTRY
      let isAlreadyRead = false;
      const tornPageEntry = TORN_PAGES_REGISTRY[nearby.actionId];
      if (tornPageEntry) {
        const isCollected = this.playerState.hasFlag('collected_note_' + nearby.actionId) ||
                            (Boolean(tornPageEntry.loreId) && this.playerState.unlockedLore.some(l => l.id === tornPageEntry.loreId));
        if (isCollected) {
          rawPrompt = 'Đã đọc (Xem lại)';
          isAlreadyRead = true;
        }
      }

      // V14-P8-01: Loại bỏ triệt để tiền tố lặp từ như "[E] Nhấn [E] ..." thành chuẩn gọn "[E] <Hành động>"
      const baseWorldName = rawPrompt
        .replace(/^(nhấn\s+)?\[e\]\s*/i, '')
        .replace(/^(nhấn\s+)?\[e\]\s*/i, '')
        .replace(/^nhấn\s+/i, '')
        .trim();
      const cleanPrompt = baseWorldName.charAt(0).toUpperCase() + baseWorldName.slice(1);
      const promptText = `[E] ${cleanPrompt}`;
      // InteractableSpec uses the same world anchor for distance and outline.
      const propW = nearby.width || 28;
      const propH = nearby.height || 24;

      candidates.push({
        kind: isHidingSpot ? 'hiding' : (isStation ? 'station' : 'prop'),
        dist,
        triggerDist: worldTriggerDist,
        promptText,
        x: nearby.x,
        y: nearby.y,
        promptX: nearby.x,
        promptY: nearby.y - (nearby.triggerRadius === undefined ? 14 : propH + 4),
        outlineFootY: nearby.y,
        width: propW,
        height: propH,
        proximityAlpha: 0.95,
        targetRef: nearby,
        depth: nearby.y,
        isAlreadyRead,
        action: () => {
          this.executeMapInteraction(isHidingSpot ? 'hide_player' : nearby.actionId, nearby.name);
        }
      });
    }

    // V1.4 - P6: Tương tác với Kẻ Nuốt Tiếng Chuông (Mire Warden Boss) trong trận đấu trùm
    if (this.isBossFightActive && this.mireWardenBoss) {
      // V15-46: Tương tác [E] Phá Giải Phong Ấn Mạch Rễ khi chạy lại gần các Cột Đá ở các góc
      if (this.runePillarTargets && this.runePillarTargets.length > 0) {
        for (const pillar of this.runePillarTargets) {
          if (!pillar.isShattered) {
            const distPillar = Math.hypot(px - pillar.x, py - pillar.y);
            if (distPillar <= 75) {
              candidates.push({
                kind: 'boss',
                dist: distPillar,
                triggerDist: 75,
                promptText: `[E] Phá Giải Phong Ấn Mạch Rễ (${pillar.name})`,
                x: pillar.x,
                y: pillar.y,
                promptY: pillar.y - 48,
                width: 56,
                height: 56,
                proximityAlpha: distPillar <= 75 ? 1.0 : 0.7,
                targetRef: pillar,
                depth: pillar.y + 10,
                action: () => {
                  this.handleShatterRunePillar(pillar);
                }
              });
            }
          }
        }
      }

      if (this.mireWardenBoss.isStaggered) {
        const distBoss = Math.hypot(px - this.mireWardenBoss.x, py - this.mireWardenBoss.y);
        if (distBoss <= 70) {
          candidates.push({
            kind: 'boss',
            dist: distBoss,
            triggerDist: 70,
            promptText: '[E] KÍCH HOẠT ẤN PHONG ẤN!',
            x: this.mireWardenBoss.x,
            y: this.mireWardenBoss.y,
            width: 64,
            height: 64,
            proximityAlpha: distBoss <= 70 ? 1.0 : 0.5,
            targetRef: this.mireWardenBoss,
            depth: this.mireWardenBoss.y,
            action: () => {
              this.handleBossSealInteraction();
            }
          });
        }
      }

      // Pha 2: Thắp sáng các Đài Cổ Ngữ
      if (this.mireWardenBoss.phase === 2) {
        for (const b of this.brazierTargets) {
          if (!b.isLit) {
            const distB = Math.hypot(px - b.x, py - b.y);
            if (distB <= 52) {
              const isLanternOn = this.playerState.stats.isLanternOn;
              candidates.push({
                kind: 'boss',
                dist: distB,
                triggerDist: 52,
                promptText: isLanternOn ? '[E] Thắp sáng Đài Cổ Ngữ (Đèn Lồng [F])' : '[E] Thắp sáng Đài Cổ Ngữ (Cần bật Đèn Lồng [F])',
                x: b.x,
                y: b.y,
                width: 32,
                height: 32,
                proximityAlpha: distB <= 52 ? 1.0 : 0.5,
                targetRef: b,
                depth: b.y,
                action: () => {
                  this.handleRelightBrazier(b);
                }
              });
            }
          }
        }

        // Nếu cả 3 đài đã sáng và Boss đang choáng ở Tế Đàn Trung Tâm
        const allLit = this.brazierTargets.length > 0 && this.brazierTargets.every(b => b.isLit);
        if (allLit && this.mireWardenBoss.isStaggered) {
          const distAltar = Math.hypot(px - 4500, py - 250);
          if (distAltar <= 70) {
            candidates.push({
              kind: 'boss',
              dist: distAltar,
              triggerDist: 70,
              promptText: '[E] HOÀN TẤT KHÓA ẤN MẠCH RỄ TỐI HẬU!',
              x: 4500,
              y: 250,
              width: 80,
              height: 50,
              proximityAlpha: distAltar <= 70 ? 1.0 : 0.6,
              depth: 250,
              action: () => {
                this.handleBossFinalSeal();
              }
            });
          }
        }
      }
    }

    // V15-58B: Bẫy tương tác giả "Tiếng Gọi Trong Sương" (Quy Tắc Máu Số 1)
    if (this.whisperTrap && this.whisperTrap.active) {
      const distTrap = Math.hypot(px - this.whisperTrap.x, py - this.whisperTrap.y);
      if (distTrap <= 55) {
        candidates.push({
          kind: 'prop',
          dist: distTrap,
          triggerDist: 55,
          promptText: this.whisperTrap.promptText,
          promptX: this.whisperTrap.x,
          promptY: this.whisperTrap.y - 25,
          x: this.whisperTrap.x,
          y: this.whisperTrap.y,
          width: 32,
          height: 32,
          proximityAlpha: distTrap <= 55 ? 1.0 : 0.6,
          targetRef: this.whisperTrap,
          depth: this.whisperTrap.y,
          action: () => {
            this.triggerWhisperTrapSpring();
          }
        });
      }
    }

    const nowAmbient = Date.now();
    const timePhase = this.timeSystem ? this.timeSystem.getCurrentPhase() : 'DAY';
    const isDarkEvening = timePhase === 'DUSK' || timePhase === 'NIGHT';

    const syncNpcNameplatesAndWhispers = (suppressedNpc: NPCEntity | null) => {
      for (const npc of this.npcs) {
        npc.updateBondLabel(this.playerState.getNpcBondLabel(npc.spec.id));
        const dist = Math.min(Math.hypot(px - npc.x, py - npc.y), Math.hypot(fx - npc.x, fy - npc.y));
        const isClosestIn95 = (npc === closestNPC && dist <= 95);
        npc.setTargeted(false);
        npc.setNamePlateSuppressed(npc === suppressedNpc);
        npc.setNearby(isClosestIn95, px, py, dist, isClosestIn95);

        if (
          !isClosestIn95 &&
          dist >= 100 &&
          dist <= 205 &&
          nowAmbient - this.lastGlobalAmbientWhisperAt > 11000 &&
          npc.canShowAmbientWhisper(nowAmbient, 34000)
        ) {
          const line = this.pickLivingNpcAmbientLine(npc.spec.id, isDarkEvening);
          if (line) {
            this.lastGlobalAmbientWhisperAt = nowAmbient;
            npc.showAmbientWhisper(line);
          }
        }
      }
    };

    // HW-DEV05-Q4: Đưa điểm tương tác Giải Đố / Cổ Vật / Bia Manh Mối vào cùng hệ thống ưu tiên thống nhất
    if (this.worldExplorationSystem) {
      const isLanternNow = Boolean(this.player.stats.isLanternOn && this.player.stats.stamina >= 5);
      const expPrompt = this.worldExplorationSystem.getNearestPrompt(this.currentZoneId, px, py, isLanternNow);
      if (expPrompt) {
        candidates.push({
          kind: 'station',
          dist: expPrompt.dist,
          triggerDist: 62,
          proximityAlpha: 1,
          x: expPrompt.x,
          y: expPrompt.y,
          promptText: expPrompt.label,
          promptX: expPrompt.x,
          promptY: expPrompt.y,
          action: () => {
            this.worldExplorationSystem?.tryInteract(this.currentZoneId, px, py, isLanternNow);
          },
        });
      }
    }

    if (candidates.length === 0) {
      if (this.uiScene) {
        this.uiScene.setInteractionPrompt(null);
      }
      this.clearInteractionOutline();
      syncNpcNameplatesAndWhispers(null);
      return;
    }

    // Thống nhất bộ chấm điểm mục tiêu tương tác (khoảng cách + hướng nhìn + ưu tiên NPC trước prop/hiding)
    const scoreCandidate = (c: InteractionCandidate): number => {
      let score = c.dist;
      const dx = c.x - fx;
      const dy = c.y - fy;
      const len = Math.hypot(dx, dy);
      if (len > 4) {
        const dot = (dx / len) * faceVecX + (dy / len) * faceVecY;
        if (dot > 0.35) score -= 10;
        else if (dot < -0.45) score += 8;
      }
      if (c.kind === 'boss') score -= 60;
      else if (c.kind === 'npc') score -= (c.hasQuestPriority ? 28 : 22);
      else if (c.kind === 'vigil') score -= c.hasQuestPriority ? 100 : c.dist < 28 ? 25 : 2;
      else if (c.kind === 'station') score -= 2;
      else if (c.kind === 'gather') score += 6;
      else if (c.kind === 'hiding') score += 18;
      if (c.isAlreadyRead) score += 12;
      return score;
    };

    candidates.sort((a, b) => {
      const aActionable = a.dist <= a.triggerDist;
      const bActionable = b.dist <= b.triggerDist;
      if (aActionable !== bActionable) {
        return aActionable ? -1 : 1;
      }
      const diff = scoreCandidate(a) - scoreCandidate(b);
      if (Math.abs(diff) > 0.01) return diff;
      return a.dist - b.dist;
    });
    const best = candidates[0];
    const isWithinActionRange = best.dist <= best.triggerDist;
    const isWithinOutlineRange = best.dist <= Math.min(Math.max(WORLD_INTERACTION_RADIUS, best.triggerDist), best.triggerDist);

    const activeNPC = (best.targetRef instanceof NPCEntity && isWithinActionRange) ? best.targetRef : null;
    syncNpcNameplatesAndWhispers(activeNPC);

    if (this.uiScene) {
      this.uiScene.setInteractionPrompt(
        isWithinActionRange ? best.promptText : null,
        best.promptX ?? best.x,
        best.promptY ?? best.y,
        best.proximityAlpha
      );
    }

    if (isWithinOutlineRange) {
      this.renderInteractionOutline(best);
    } else {
      this.clearInteractionOutline();
    }

    if (isWithinActionRange && isEBuffered && !this.dialogueSystem.isActive) {
      this.lastEKeyPressTime = 0;
      best.action();
    }
  }

  public renderInteractionOutline(target: {
    x: number;
    y: number;
    width?: number;
    height?: number;
    dist?: number;
    triggerDist?: number;
    targetRef?: any;
    targetSprite?: Phaser.GameObjects.Sprite;
    depth?: number;
    outlineFootY?: number;
  }): void {
    if (!this.interactionOutlineGfx) return;
    this.interactionOutlineGfx.clear();

    const time = this.time ? this.time.now : Date.now();
    const pulseAlpha = 0.55 + 0.15 * Math.sin(time * 0.005);
    const targetDepth = target.depth ?? target.y;

    // V15-29: 1. Chế độ Chơi Bình Thường (Normal Gameplay): Viền Sáng Tương Tác tinh tế ôm sát sprite & vòng elip chân
    if (!this.isDebugBoxesVisible) {
      // Đặt depth ngay dưới vật thể để không bao giờ che mặt nhân vật
      this.interactionOutlineGfx.setDepth(Math.max(1, targetDepth - 1));

      // Vòng elip sáng mảnh dưới chân vật thể (HW-BUG-#6: dùng chuẩn outlineFootY hoặc target.y, không cộng lệch height hai lần)
      const footX = target.x;
      const footY = target.outlineFootY ?? target.y;
      const rx = Math.max(16, (target.width || 32) * 0.55);
      const ry = Math.max(7, rx * 0.42);

      // Quầng sáng mờ mịn bên trong elip
      this.interactionOutlineGfx.fillStyle(0xfde087, 0.18 * pulseAlpha);
      this.interactionOutlineGfx.fillEllipse(footX, footY, rx * 2, ry * 2);

      // Viền elip vàng hổ phách / trắng kem ấm thanh mảnh
      this.interactionOutlineGfx.lineStyle(1.5, 0xfff0b3, 0.65 * pulseAlpha);
      this.interactionOutlineGfx.strokeEllipse(footX, footY, rx * 2, ry * 2);

      // Vòng hào quang mờ mở rộng nhẹ bên ngoài
      this.interactionOutlineGfx.lineStyle(1.0, 0xd4af37, 0.28 * pulseAlpha);
      this.interactionOutlineGfx.strokeEllipse(footX, footY, (rx + 3) * 2, (ry + 2) * 2);

      // Lớp sprite phụ phóng nhẹ 1–2px có tint trắng kem / vàng hổ phách thở nhịp nhàng
      if (target.targetSprite && this.interactionGlowSprite) {
        const spr = target.targetSprite;
        const parentContainer = spr.parentContainer;
        const worldX = parentContainer ? parentContainer.x + spr.x : spr.x;
        const worldY = parentContainer ? parentContainer.y + spr.y : spr.y;

        this.interactionGlowSprite.setTexture(spr.texture.key, spr.frame.name);
        this.interactionGlowSprite.setPosition(worldX, worldY);
        this.interactionGlowSprite.setOrigin(spr.originX, spr.originY);
        this.interactionGlowSprite.setFlipX(spr.flipX);
        this.interactionGlowSprite.setFlipY(spr.flipY);
        // Phóng nhẹ 1–2px (khoảng 1.06x)
        const scaleX = (spr.scaleX || 1) * 1.06;
        const scaleY = (spr.scaleY || 1) * 1.06;
        this.interactionGlowSprite.setScale(scaleX, scaleY);
        // Tint trắng kem / vàng hổ phách ấm (0xfff0b3)
        this.interactionGlowSprite.setTint(0xfff0b3);
        this.interactionGlowSprite.setAlpha(pulseAlpha);
        // Ngay dưới depth của vật thể
        this.interactionGlowSprite.setDepth(Math.max(1, targetDepth - 0.5));
        this.interactionGlowSprite.setVisible(true);
      } else if (this.interactionGlowSprite) {
        this.interactionGlowSprite.setVisible(false);
      }
      return;
    }

    // V15-29: 2. Chế độ Debug Quản Trị Viên [F9] (Admin Debug Mode):
    // Giữ nguyên đoạn code vẽ khung chữ nhật trắng kèm 4 góc vuông (debug bounding/interaction box)
    if (this.interactionGlowSprite) {
      this.interactionGlowSprite.setVisible(false);
    }
    this.interactionOutlineGfx.setDepth(999999);

    const w = target.width || 36;
    const h = target.height || 36;
    const left = target.x - w / 2;
    const top = target.y - h / 2;
    const debugPulseAlpha = 0.75 + 0.18 * Math.sin(time * 0.005);

    // Đường viền trắng kem cổ điển 0xfaf8ef nét mảnh 1.5px
    this.interactionOutlineGfx.lineStyle(1.5, 0xfaf8ef, debugPulseAlpha);
    this.interactionOutlineGfx.strokeRoundedRect(left - 2, top - 2, w + 4, h + 4, 4);

    // Góc nhọn đính kèm
    this.interactionOutlineGfx.lineStyle(2, 0xffffff, Math.min(1.0, debugPulseAlpha + 0.15));
    const cornerSize = Math.min(6, Math.floor(w / 4));
    this.interactionOutlineGfx.lineBetween(left - 2, top - 2, left - 2 + cornerSize, top - 2);
    this.interactionOutlineGfx.lineBetween(left - 2, top - 2, left - 2, top - 2 + cornerSize);
    this.interactionOutlineGfx.lineBetween(left + w + 2 - cornerSize, top - 2, left + w + 2, top - 2);
    this.interactionOutlineGfx.lineBetween(left + w + 2, top - 2, left + w + 2, top - 2 + cornerSize);
    this.interactionOutlineGfx.lineBetween(left - 2, top + h + 2 - cornerSize, left - 2, top + h + 2);
    this.interactionOutlineGfx.lineBetween(left - 2, top + h + 2, left - 2 + cornerSize, top + h + 2);
    this.interactionOutlineGfx.lineBetween(left + w + 2 - cornerSize, top + h + 2, left + w + 2, top + h + 2);
    this.interactionOutlineGfx.lineBetween(left + w + 2, top + h + 2 - cornerSize, left + w + 2, top + h + 2);

    // Hộp va chạm / tầm tương tác vòng tròn cyan trong chế độ Debug
    this.interactionOutlineGfx.lineStyle(1, 0x00ffcc, 0.45);
    this.interactionOutlineGfx.strokeCircle(target.x, target.y, target.triggerDist || 52);
  }

  public clearInteractionOutline(): void {
    if (this.interactionOutlineGfx) {
      this.interactionOutlineGfx.clear();
    }
    if (this.interactionGlowSprite) {
      this.interactionGlowSprite.setVisible(false);
    }
  }

  public triggerInteractionFromUI(): void {
    this.lastEKeyPressTime = Date.now();
  }

  private updateMordricPressurePlates(): void {
    const markers = this.currentZoneId === 'deep_forest' ? this.worldBuilder.getTiledEncounterMarkers('deep_forest') : undefined;
    if (!markers) {
      this.mordricTrapPlate = undefined;
      return;
    }
    if (this.isGameplayInputLocked()) return;
    const plate = ['pressure_watch', 'pressure_pass'].find(name => {
      const area = markers.get(name);
      return area && this.player.x >= area.x && this.player.x <= area.x + area.width &&
        this.player.y >= area.y && this.player.y <= area.y + area.height;
    });
    if (plate && plate !== this.mordricTrapPlate) {
      const area = markers.get(plate)!;
      this.armMordricTrap(area.x + area.width / 2, area.y + area.height / 2, Math.max(area.width, area.height) / 2 + 8);
    }
    this.mordricTrapPlate = plate;
  }

  private armMordricTrap(x: number, y: number, radius: number): void {
    if (!this.canTakeEncounterDamage() || this.time.now < this.mordricTrapReadyAt) return;
    this.mordricTrapReadyAt = this.time.now + 1100;
    this.audioManager.playRunestoneError();
    const ring = this.add.graphics().setDepth(y + 2);
    ring.fillStyle(0x9a411d, 0.38).fillCircle(x, y, radius);
    ring.lineStyle(2, 0xf5b261, 0.95).strokeCircle(x, y, radius);
    this.time.delayedCall(430, () => {
      ring.destroy();
      if (this.currentZoneId !== 'deep_forest' || this.isGameplayInputLocked() || !this.canTakeEncounterDamage() ||
          this.player.isHurt() || Math.hypot(this.player.x - x, this.player.y - y) > radius ||
          !this.player.playHurt()) return;
      const stats = this.playerState.stats;
      stats.health = Math.max(0, stats.health - 12);
      this.cameraSystem.shake(120, 0.008);
      this.uiScene?.showPopupMessage('Phiến đá phóng gai. Mất 12 Sinh Lực.');
      if (stats.health <= 0) this.triggerPlayerDeath('Gục ngã trước bẫy đá ở Rừng Sâu.');
    });
  }

  private interactWithMordricOath(altar: string): void {
    if (altar === 'oath_clue') {
      this.audioManager.playInteract();
      this.dialogueSystem.startDialogue('mordric_oath_inscription');
      return;
    }
    if (this.playerState.hasFlag('mordric_oath_gate_open') || this.playerState.hasFlag('mordric_arena_open')) return;
    if (!this.wildlifeSystem.hasClearedMordricApproach()) {
      this.uiScene?.showPopupMessage('Vượt qua những nhóm hiệp sĩ trước khi đánh thức ba ấn.');
      return;
    }

    const order = ['oath_root', 'oath_flame', 'oath_bell'];
    if (altar !== order[this.mordricOathProgress]) {
      this.mordricOathProgress = 0;
      this.uiScene?.showPopupMessage('Ấn vừa chạm đã tắt. Vòng gai đang lên. Hãy lùi ra rồi đọc lại bia.');
      this.armMordricTrap(this.player.x, this.player.y, 31);
      return;
    }

    this.audioManager.playRunestoneResonance(this.mordricOathProgress);
    this.mordricOathProgress++;
    if (this.mordricOathProgress < order.length) {
      this.uiScene?.showPopupMessage(`Đã đánh thức ${this.mordricOathProgress}/3 ấn đá.`);
      return;
    }
    this.playerState.setFlag('mordric_oath_gate_open');
    this.worldBuilder.syncMordricOathGate();
    this.audioManager.playRunestoneChord();
    this.uiScene?.showPopupMessage('Ba ấn cộng hưởng. Lối vào sân phế tích đã mở.');
  }

  private collectMireRuneFragment(): void {
    if (this.playerState.hasFlag('has_rune_fragment') || this.playerState.getItemCount('quest_rune_fragment') > 0) return;
    this.playerState.addItem('quest_rune_fragment', 1);
    this.playerState.setFlag('has_rune_fragment');
    this.uiScene?.showPopupMessage('📜 Đã thu thập: [Mảnh Cổ Ngữ Khai Mở]! Hãy mang Khuôn Đúc và Mảnh Cổ Ngữ gặp Sir Vaelen hoặc Bram để đúc Chìa Khóa Thanh Tẩy.');
    this.uiScene?.updateQuestTracker();
  }

  private executeMapInteraction(actionId: string, name: string): void {
    if (actionId === 'oath_clue' || actionId === 'oath_root' || actionId === 'oath_flame' || actionId === 'oath_bell') {
      this.interactWithMordricOath(actionId);
      return;
    }
    this.audioManager.playInteract();
    if (actionId === 'collect_bell_tongue') {
      this.player.playGather();
    } else if (actionId !== 'hide_player') {
      this.player.playInteract();
    }

    // C4-14-B04: Juice & Game Feel - Rung nhẹ camera và hiệu ứng hạt xúc giác nảy ra
    let burstColor = 0xf39c12;
    if (actionId.includes('wood')) burstColor = 0x8e5830;
    else if (actionId.includes('resin')) burstColor = 0xf59e0b;
    else if (actionId.includes('herb')) burstColor = 0x48bb78;
    else if (actionId.includes('flint') || actionId.includes('stone') || actionId.includes('rock')) burstColor = 0xbdc3c7;
    else if (actionId.includes('echo')) burstColor = 0x88ccff;
    else if (actionId.includes('stele') || actionId.includes('chessboard')) burstColor = 0xbdc3c7;
    else if (actionId.includes('journal') || actionId.includes('clue') || actionId.includes('sign')) burstColor = 0xfdebd0;
    this.createResourcePopEffect(this.player.x, this.player.y, burstColor, 6);

    // =========================================================================
    // V15-30: MỞ TRANG GIẤY CỔ TƯƠNG TÁC (TORN PAGE MODAL) CHO MẨU NHẬT KÝ & CỔ THƯ
    // =========================================================================
    if (TORN_PAGES_REGISTRY[actionId]) {
      const tornEntry = TORN_PAGES_REGISTRY[actionId];
      if (tornEntry.loreId) {
        this.audioManager.playWorldInteractSFX('rune');
      }
      if (this.uiScene) {
        this.uiScene.openTornPage(tornEntry, () => {
          if (actionId === 'read_rune_clue_stele') {
            this.collectMireRuneFragment();
          } else if (actionId === 'inspect_knights_memorial_stele') {
            this.playerState.setFlag('inspected_knights_memorial_stele');
          } else if (actionId === 'inspect_bellmaker_dew_journal') {
            this.playerState.setFlag('inspected_bellmaker_dew_journal');
          } else if (actionId === 'inspect_elian_unsent_letter') {
            this.playerState.setFlag('inspected_elian_unsent_letter');
            this.playerState.setFlag('lore_elian_letter_found');
          } else if (actionId === 'inspect_root_cellar_alchemy') {
            this.playerState.setFlag('inspected_root_cellar_alchemy');
          } else if (actionId === 'inspect_shrine_parchment_map') {
            if (!this.playerState.hasFlag('inspected_shrine_parchment_map')) {
              this.playerState.setFlag('inspected_shrine_parchment_map');
              this.playerState.stats.lanternOil = Math.min(this.playerState.stats.maxLanternOil, this.playerState.stats.lanternOil + 90);
            }
          }
        });
      }
      return;
    }

    // =========================================================================
    // V1.5 - BƯỚC V15-19: 10 ĐIỂM TƯƠNG TÁC KỂ CHUYỆN MÔI TRƯỜNG (ENVIRONMENTAL STORYTELLING)
    // =========================================================================
    if (actionId === 'warm_quiet_bonfire') {
      if (!this.playerState.hasStoryFlag('moment_silence_quiet_bonfire_seen')) {
        this.playerState.setStoryFlag('moment_silence_quiet_bonfire_seen');
        this.playMomentOfSilence('quiet_bonfire');
        return;
      }
      this.audioManager.playInteract();
      this.playerState.modifyComposure(15);
      if (typeof this.playerState.stats.moisture === 'number') {
        this.playerState.stats.moisture = Math.max(0, this.playerState.stats.moisture - 20);
      }
      if (typeof this.playerState.stats.temperature === 'number') {
        this.playerState.stats.temperature = Math.min(100, this.playerState.stats.temperature + 15);
      }
      if (this.uiScene) {
        this.uiScene.showPopupMessage('🔥 [TRẠM LỬA RỪNG TĨNH LẶNG]: Ngọn lửa hồng đá cổ xua tan giá buốt và tà khí The Veil. Bạn được sưởi ấm và phục hồi tinh thần bên Kỵ Sĩ Vaelen (+15 Tinh Thần).');
      }
      return;
    }

    if (actionId === 'inspect_knights_memorial_stele') {
      this.audioManager.playInteract();
      this.playerState.unlockLore('lore_knights_memorial_stele');
      const isFirstTime = !this.playerState.hasFlag('inspected_knights_memorial_stele');
      if (isFirstTime) {
        this.audioManager.playWorldInteractSFX('rune');
        this.playerState.setFlag('inspected_knights_memorial_stele');
        this.playerState.modifyComposure(15);
        this.uiScene?.showPopupMessage('⚔️ [BIA ĐÁ ĐOÀN KỴ SĨ]: Nơi an nghỉ của 12 hiệp sĩ danh dự... Nhìn vết chém sâu cào mòn tên thủ lĩnh trên đầu văn bia, lòng quả cảm bừng sáng (+15 Tinh Thần)!');
      } else {
        this.uiScene?.showPopupMessage('⚔️ [BIA ĐÁ ĐOÀN KỴ SĨ]: "Dù thân xác chôn vùi trong sương lạnh, lời thề giữ ngọn lửa sẽ mãi trường tồn."');
      }
      return;
    }

    if (actionId === 'inspect_bellmaker_dew_journal') {
      this.audioManager.playInteract();
      this.playerState.unlockLore('lore_bellmaker_dew_journal');
      const isFirstTime = !this.playerState.hasFlag('inspected_bellmaker_dew_journal');
      if (isFirstTime) {
        this.audioManager.playWorldInteractSFX('rune');
        this.playerState.setFlag('inspected_bellmaker_dew_journal');
        this.playerState.addItem('res_tree_resin', 1);
        this.playerState.modifyComposure(10);
        this.uiScene?.showPopupMessage('📜 [NHẬT KÝ THỢ ĐÚC CHUÔNG]: Ghi chép về hợp kim đồng cổ xua tan The Veil! Nhận 1 Nhựa Thông Cổ Thụ (+10 Bình Tâm).');
      } else {
        this.uiScene?.showPopupMessage('📜 [NHẬT KÝ THỢ ĐÚC CHUÔNG]: Ghi chép về tỷ lệ tôi luyện hợp kim đồng cổ xua tan tà khí.');
      }
      return;
    }

    if (actionId === 'inspect_broken_sword_mire') {
      this.audioManager.playInteract();
      this.playerState.unlockLore('lore_broken_sword_mire');
      const isFirstTime = !this.playerState.hasFlag('inspected_broken_sword_mire');
      if (isFirstTime) {
        this.audioManager.playWorldInteractSFX('rune');
        this.playerState.setFlag('inspected_broken_sword_mire');
        this.playerState.addItem('mat_runed_iron', 1);
        this.playerState.modifyComposure(15);
        this.uiScene?.showPopupMessage('🗡️ [THANH KIẾM GÃY BÊN BỜ ĐẦM]: Lưỡi kiếm bạc chặn đứng quái vật cứu đoàn tản cư. Nhặt được 1 Mảnh Sắt Cổ Ngữ (+15 Bình Tâm)!');
      } else {
        this.uiScene?.showPopupMessage('🗡️ [THANH KIẾM GÃY]: Lưỡi đại kiếm bạc cắm sâu trong bùn lầy rêu phong.');
      }
      return;
    }

    if (actionId === 'inspect_elian_unsent_letter') {
      this.audioManager.playInteract();
      this.playerState.unlockLore('lore_elian_unsent_letter');
      const isFirstTime = !this.playerState.hasFlag('inspected_elian_unsent_letter');
      if (isFirstTime) {
        this.playerState.setFlag('inspected_elian_unsent_letter');
        this.playerState.setFlag('lore_elian_letter_found');
        this.playerState.modifyComposure(15);
        this.uiScene?.showPopupMessage('✉️ [BỨC THƯ CỦA ELIAN]: "Anh Garth, đừng phái người tìm em... Hãy khóa chặt cổng làng!" Nỗi đau thắt lại (+15 Bình Tâm).');
      } else {
        this.uiScene?.showPopupMessage('✉️ [BỨC THƯ CỦA ELIAN]: Lá thư gửi anh trai Garth giấu kín trong hốc cây khô.');
      }
      return;
    }

    if (actionId === 'inspect_ancient_oak_hollow') {
      this.audioManager.playInteract();
      this.playerState.unlockLore('lore_ancient_oak_hollow');
      const isFirstTime = !this.playerState.hasFlag('inspected_ancient_oak_hollow');
      if (isFirstTime) {
        this.playerState.setFlag('inspected_ancient_oak_hollow');
        this.playerState.addItem('res_tree_resin', 2);
        this.playerState.modifyComposure(20);
        this.uiScene?.showPopupMessage('🌳 [GỐC SỒI NGÀN NĂM]: Hốc cây rỗng đập nhẹ nhịp sống của đại ngàn. Bạn tìm thấy 2 Nhựa Cây Tinh Khiết (+20 Bình Tâm)!');
      } else {
        this.uiScene?.showPopupMessage('🌳 [GỐC SỒI NGÀN NĂM]: Hơi ấm bình yên của đại ngàn xoa dịu tâm hồn.');
      }
      return;
    }

    if (actionId === 'inspect_root_cellar_alchemy') {
      this.audioManager.playInteract();
      this.playerState.unlockLore('lore_root_cellar_alchemy');
      const isFirstTime = !this.playerState.hasFlag('inspected_root_cellar_alchemy');
      if (isFirstTime) {
        this.playerState.setFlag('inspected_root_cellar_alchemy');
        this.playerState.addItem('res_herbs', 2);
        this.playerState.modifyComposure(20);
        this.uiScene?.showPopupMessage('🌿 [BÀN THẢO MỘC HẦM RỄ]: Công thức ổn định tinh thần từ Nấm Dạ Quang. Nhận 2 Thảo Dược Bạc (+20 Bình Tâm)!');
      } else {
        this.uiScene?.showPopupMessage('🌿 [BÀN THẢO MỘC HẦM RỄ]: Những ghi chép tiền nhân về đặc tính kỳ diệu của Hoa Mạch Rễ.');
      }
      return;
    }

    if (actionId === 'inspect_echo_ruins_prayer') {
      this.audioManager.playInteract();
      this.playerState.unlockLore('lore_echo_ruins_prayer');
      const isFirstTime = !this.playerState.hasFlag('inspected_echo_ruins_prayer');
      if (isFirstTime) {
        this.playerState.setFlag('inspected_echo_ruins_prayer');
        this.playerState.modifyComposure(25);
        this.uiScene?.showPopupMessage('✨ [TIẾNG VỌNG KÝ ỨC]: Hình bóng hiệp sĩ giáp bạc cầu nguyện giữ lửa cho Bellhollow. Vọng âm xoa dịu tâm trí (+25 Bình Tâm)!');
      } else {
        this.uiScene?.showPopupMessage('✨ [TIẾNG VỌNG KÝ ỨC]: Những hạt lân tinh lung linh lưu giữ lời nguyện thề trung trinh.');
      }
      return;
    }

    if (actionId === 'inspect_echo_mire_path') {
      this.audioManager.playInteract();
      this.playerState.unlockLore('lore_echo_mire_path');
      const isFirstTime = !this.playerState.hasFlag('inspected_echo_mire_path');
      if (isFirstTime) {
        this.playerState.setFlag('inspected_echo_mire_path');
        this.playerState.modifyComposure(20);
        this.uiScene?.showPopupMessage('✨ [TIẾNG VỌNG KÝ ỨC]: Vọng âm hé lộ thứ tự giải đố Ba Cột Đá: Cột Nước -> Cột Băng -> Cột Mộc (+20 Bình Tâm)!');
      } else {
        this.uiScene?.showPopupMessage('✨ [TIẾNG VỌNG KÝ ỨC]: "Kích hoạt Cột Nước Rad trước... Kế đó Cột Băng Isa... Cuối cùng Cột Mộc Algiz!"');
      }
      return;
    }

    if (actionId === 'inspect_stone_chessboard') {
      this.audioManager.playInteract();
      this.playerState.unlockLore('lore_stone_chessboard');
      const isFirstTime = !this.playerState.hasFlag('inspected_stone_chessboard');
      if (isFirstTime) {
        this.playerState.setFlag('inspected_stone_chessboard');
        this.playerState.addItem('res_dry_wood', 2);
        this.playerState.modifyComposure(15);
        this.uiScene?.showPopupMessage('♟️ [BÀN CỜ ĐÁ CỦA HAI KỴ SĨ]: Kỷ vật tình bạn giữa Sir Vaelen và Sir Mordric năm xưa. Nhặt 2 Gỗ Khô (+15 Bình Tâm)!');
      } else {
        this.uiScene?.showPopupMessage('♟️ [BÀN CỜ ĐÁ]: Ván cờ thứ 142 dang dở của hai người đồng đội trước giờ xuất chinh.');
      }
      return;
    }

    if (actionId === 'inspect_shrine_parchment_map') {
      this.audioManager.playInteract();
      this.playerState.unlockLore('lore_shrine_parchment_map');
      const isFirstTime = !this.playerState.hasFlag('inspected_shrine_parchment_map');
      if (isFirstTime) {
        this.playerState.setFlag('inspected_shrine_parchment_map');
        this.playerState.modifyComposure(25);
        this.playerState.stats.lanternOil = Math.min(this.playerState.stats.maxLanternOil, this.playerState.stats.lanternOil + 90);
        this.uiScene?.showPopupMessage('🗺️ [BẢN ĐỒ MẠCH RỄ]: Bản vẽ chỉ rõ tiếng chuông Đại Hồng Chung sẽ phá tan The Veil. Hồi phục Dầu Đèn (+90s) & (+25 Bình Tâm)!');
      } else {
        this.uiScene?.showPopupMessage('🗺️ [BẢN ĐỒ MẠCH RỄ]: Sơ đồ mạng lưới cội rễ kết nối từ Đầm Lầy tới đỉnh Tháp Chuông.');
      }
      return;
    }

    // C4-14-B04: Điểm hút mở đầu - Mẩu Nhật Ký Rách #1 tại Fog Crossing
    if (actionId === 'inspect_fog_journal_1') {
      if (this.uiScene && TORN_PAGES_REGISTRY[actionId]) {
        this.uiScene.openTornPage(TORN_PAGES_REGISTRY[actionId]);
      }
      return;
    }

    // V1.4 Blueprint: Bảng Tin Dị Thường (The Anomaly Notice Board) tại Bellhollow
    if (actionId === 'read_bellhollow_notice_board') {
      if (this.uiScene && TORN_PAGES_REGISTRY[actionId]) {
        this.uiScene.openTornPage(TORN_PAGES_REGISTRY[actionId]);
      }
      return;
    }

    // V1.4 Blueprint: Khảo sát Trạm Kiểm Lâm Bỏ Hoang tại Rừng Ngoài
    if (actionId === 'inspect_ranger_outpost') {
      if (this.uiScene) {
        this.uiScene.showPopupMessage('🏚️ [TRẠM KIỂM LÂM BỎ HOANG]: Vết cào sâu trên vách gỗ mục. Mùi tro lạnh và nhựa thông... Người kiểm lâm đã vội vã tháo chạy vào rừng.');
      }
      return;
    }

    // V1.4 Blueprint: Rương Tiếp Tế Kiểm Lâm
    if (actionId === 'open_ranger_outpost_chest') {
      if (!this.playerState.hasFlag('opened_ranger_chest')) {
        this.playerState.setFlag('opened_ranger_chest');
        this.playerState.addItem('flint', 3);
        this.playerState.addItem('dry_wood', 5);
        this.playerState.stats.lanternOil = Math.min(this.playerState.stats.maxLanternOil, this.playerState.stats.lanternOil + 60);
        if (this.uiScene) {
          this.uiScene.showPopupMessage('🎁 Rương Kiểm Lâm: Nhận Dầu Đèn (+60s), 3 Đá Lửa và 5 Cành Gỗ Sồi Khô!');
        }
      } else {
        if (this.uiScene) {
          this.uiScene.showPopupMessage('📦 Rương trống không. Tài nguyên kiểm lâm đã được thu thập.');
        }
      }
      return;
    }

    // V15-43: Rương Gỗ Rừng Sâu (x=1984, y=-80)
    if (actionId === 'open_deep_forest_chest') {
      if (!this.playerState.hasFlag('opened_deep_forest_chest')) {
        this.playerState.setFlag('opened_deep_forest_chest');
        this.playerState.addItem('dry_wood', 3);
        this.playerState.addItem('res_herbs', 2);
        this.playerState.stats.lanternOil = Math.min(this.playerState.stats.maxLanternOil, this.playerState.stats.lanternOil + 45);
        if (this.uiScene) {
          this.uiScene.showPopupMessage('🎁 Rương Gỗ Rừng Sâu: Nhận 3 Gỗ Khô, 2 Thảo Dược và Dầu Đèn (+45s)!');
        }
      } else {
        if (this.uiScene) {
          this.uiScene.showPopupMessage('📦 Rương trống không. Đồ tiếp tế đã được thu thập.');
        }
      }
      return;
    }

    // V1.4 Blueprint: Cột Vật Tổ Thì Thầm tại Rừng Sâu
    if (actionId === 'listen_whispering_totem') {
      if (this.uiScene) {
        this.uiScene.showPopupMessage('🗿 [VẬT TỔ THÌ THẦM]: "Tiếng gió rít qua hốc đá... Tiếng bước chân rón rén của Kẻ Lắng Nghe và Goblin phục kích. Hãy giữ vững ánh đèn lồng [F]!"');
      }
      return;
    }

    // V1.4 Blueprint: Miếu Thờ Chìm tại Đầm Lầy Sương Mù
    if (actionId === 'inspect_sunken_mire_shrine') {
      if (this.uiScene) {
        this.uiScene.showPopupMessage('🏛️ [MIẾU THỜ CHÌM]: Bệ đá cổ ngập trong làn nước lầy rêu phong. Nơi phong ấn và cất giữ Cổ Vật Chuông Đồng Chìm.');
      }
      return;
    }

    // V1.4 Blueprint: Thu nhận Cổ Vật Chuông Đồng Chìm
    if (actionId === 'collect_sunken_talisman') {
      if (!this.playerState.hasFlag('has_sunken_bell_talisman')) {
        this.playerState.setFlag('has_sunken_bell_talisman');
        this.playerState.addItem('art_sunken_bell_talisman', 1);
        if (this.uiScene) {
          this.uiScene.showPopupMessage('🔔 [CỔ VẬT THU ĐƯỢC]: Bạn nhận được CHUÔNG ĐỒNG CHÌM! Chuông cổ giúp giải trừ sương độc dẫn vào Hầm Mộ Phế Tích phía Bắc!');
        }
      } else {
        if (this.uiScene) {
          this.uiScene.showPopupMessage('Bệ đá đã trống. Quả chuông đồng chìm đã nằm trong hành trang của bạn.');
        }
      }
      return;
    }

    // V1.4 Blueprint: Kích hoạt & Khảo sát Cầu Thân Cây Đổ (Metroidvania-lite Shortcut)
    if (actionId === 'activate_titan_trunk_shortcut') {
      this.playerState.setFlag('titan_trunk_shortcut_unlocked');
      if (this.uiScene) {
        this.uiScene.showPopupMessage('🪵 [MỞ ĐƯỜNG TẮT]: Bạn đã gạt chốt gỗ đẩy đổ Thân Cây Cổ Thụ bắc qua khe vực! Lối tắt nối liền Đầm Lầy và Rừng Ngoài đã mở thông suốt!');
      }
      return;
    }
    if (actionId === 'inspect_titan_trunk_shortcut_outer') {
      const isUnlocked = this.playerState.hasFlag('titan_trunk_shortcut_unlocked');
      if (this.uiScene) {
        this.uiScene.showPopupMessage(isUnlocked
          ? '🪵 Cầu Thân Cây Đổ đã mở thông suốt sang Đầm Lầy Sương Mù (Tuyến đường tắt an toàn rút ngắn thời gian về làng).'
          : '🔒 Thân cây cổ thụ bên kia bờ vực bị xích chặt. Phải mở khóa từ bờ phía Đầm Lầy Sương Mù.');
      }
      return;
    }

    if (actionId === 'open_crafting_bench') {
      if (this.uiScene) {
        this.uiScene.openCraftingBench();
      }
      return;
    }

    if (actionId === 'read_fog_sign') {
      if (this.uiScene && TORN_PAGES_REGISTRY[actionId]) {
        this.uiScene.openTornPage(TORN_PAGES_REGISTRY[actionId]);
      }
      return;
    }

    // C4-13-16: Tương tác kiểm tra rào chắn sương mù phía Tây đầu game (fog_crossing)
    if (actionId === 'inspect_west_barrier') {
      this.triggerWestBarrierThought(true);
      return;
    }

    // V14-P8-13: Khảo sát chướng ngại vật Cầu Đá Cổ Bị Sập chặn lối thẳng tới Tháp Chuông
    if (actionId === 'inspect_collapsed_bridge') {
      this.triggerCollapsedBridgeThought(true);
      return;
    }

    // V14-P8-13 / V15-33: Đọc Biển Chỉ Đường Tuyến Vòng (Winding Detour Sign)
    if (actionId === 'read_detour_sign') {
      if (this.uiScene && TORN_PAGES_REGISTRY[actionId]) {
        this.uiScene.openTornPage(TORN_PAGES_REGISTRY[actionId]);
      }
      return;
    }

    // V14-P8-13 & V15-14: Thu thập nguyên liệu sinh tồn theo quy luật sinh thái (Gỗ Khô, Nhựa Thông, Thảo Dược, Phôi Sắt, Nấm)
    if (actionId.startsWith('gather_wood_')) {
      const flag = `gathered_${actionId}`;
      if (this.playerState.hasFlag(flag)) {
        this.uiScene?.showPopupMessage('Cành gỗ này đã được nhặt hết.');
      } else {
        this.playerState.setFlag(flag);
        this.playerState.addItem('res_dry_wood', 2);
        this.audioManager?.playInteract();
        this.uiScene?.showPopupMessage('🪵 Thu nhặt được 2 Gỗ Khô từ cành cây ven đường.');
      }
      return;
    }

    if (actionId.startsWith('gather_resin_')) {
      const flag = `gathered_${actionId}`;
      if (this.playerState.hasFlag(flag)) {
        this.uiScene?.showPopupMessage('Vết nứt trên thân cây đã cạn nhựa.');
      } else {
        this.playerState.setFlag(flag);
        this.playerState.addItem('res_tree_resin', 2);
        this.audioManager?.playInteract();
        this.uiScene?.showPopupMessage('🍯 Thu thập được 2 Nhựa Thông từ thân cổ thụ già.');
      }
      return;
    }

    if (actionId.startsWith('gather_herbs_')) {
      const flag = `gathered_${actionId}`;
      if (this.playerState.hasFlag(flag)) {
        this.uiScene?.showPopupMessage('Bụi thảo dược này đã được hái sạch.');
      } else {
        this.playerState.setFlag(flag);
        this.playerState.addItem('res_herbs', 2);
        this.audioManager?.playInteract();
        this.uiScene?.showPopupMessage('🌿 Hái được 2 Thảo Dược Bạc tươi mát ven suối ẩm.');
      }
      return;
    }

    if (actionId.startsWith('gather_iron_')) {
      const flag = `gathered_${actionId}`;
      if (this.playerState.hasFlag(flag)) {
        this.uiScene?.showPopupMessage('Mảnh phôi sắt này đã được thu nhặt.');
      } else {
        this.playerState.setFlag(flag);
        this.playerState.addItem('mat_runed_iron', 1);
        this.audioManager?.playInteract();
        this.uiScene?.showPopupMessage('⚙️ Thu nhặt được 1 Phôi Sắt Cổ Cổ Ngữ từ tàn tích kim loại.');
      }
      return;
    }

    if (actionId.startsWith('gather_mushroom_')) {
      const flag = `gathered_${actionId}`;
      if (this.playerState.hasFlag(flag)) {
        this.uiScene?.showPopupMessage('Tai nấm trên thân mục đã được hái hết.');
      } else {
        this.playerState.setFlag(flag);
        this.playerState.addItem('res_forest_mushroom', 2);
        this.audioManager?.playInteract();
        this.uiScene?.showPopupMessage('🍄 Hái được 2 Nấm Rừng thơm ngát cạnh thân gỗ mục.');
      }
      return;
    }

    // C4-12-03 & C4-12-10 & C4-12-11: Tương tác kiểm tra Cổng Đông làng Bellhollow qua ZoneConnectionRegistry / WorldGatingSystem
    if (actionId === 'inspect_east_gate') {
      const evaluation = WorldGatingSystem.getInstance().evaluateTransition('bellhollow', 'crooked_path', this.playerState);
      const traversal = ZoneConnectionRegistry.getInstance().evaluateConnectionTraversal('conn_bellhollow_to_crooked_path', this.playerState);
      if (!traversal.allowed || !evaluation.allowed) {
        if (this.uiScene) {
          this.uiScene.showPopupMessage(`🔒 ${traversal.reason || evaluation.reason} ${traversal.hint || evaluation.hint || ''}`);
        }
      } else {
        if (this.uiScene) {
          this.uiScene.showPopupMessage('✔ Cổng Đông đã mở! Cây cầu đá dẫn thẳng tới Tháp Chuông đã sập nát... Mình buộc phải tìm đường vòng qua Rừng Ngoài và Đường Mòn Quanh Co.');
        }
      }
      return;
    }

    // C4-12-11 & C4-12-17: Tương tác kiểm tra các lối rẽ ranh giới phân khu Vùng Lõi
    if (actionId === 'inspect_farm_gate') {
      const traversal = ZoneConnectionRegistry.getInstance().evaluateConnectionTraversal('conn_bellhollow_to_farm', this.playerState);
      if (this.uiScene) {
        if (traversal.allowed) {
          this.uiScene.showPopupMessage('🌱 Lối Nam mở rộng: Dẫn xuống Nông Trại Trú Ẩn (Sanctuary Farm).');
        } else {
          this.uiScene.showPopupMessage(traversal.notice || traversal.reason || 'Khu vực Nông Trại đang được thi công.');
        }
      }
      return;
    }

    if (actionId === 'inspect_outer_woods_gate') {
      const traversal = ZoneConnectionRegistry.getInstance().evaluateConnectionTraversal('conn_bellhollow_to_outer_woods', this.playerState);
      if (this.uiScene) {
        if (traversal.allowed) {
          this.uiScene.showPopupMessage('🌲 Lối Đông Nam mở rộng: Dẫn ra vành đai Rừng Ngoại Vi (Outer Woods).');
        } else {
          this.uiScene.showPopupMessage(traversal.notice || traversal.reason || 'Khu vực Rừng Ngoại Vi đang được phát quang.');
        }
      }
      return;
    }

    if (actionId === 'interact_camp_fire') {
      if (this.uiScene) {
        this.uiScene.openCampfireModal();
      }
      return;
    }

    if (actionId === 'open_camp_chest') {
      if (this.uiScene) {
        this.uiScene.openStorageChest();
      }
      return;
    }

    if (actionId === 'open_herbal_cauldron') {
      if (this.uiScene) {
        this.uiScene.openCauldronModal();
      }
      return;
    }

    if (actionId === 'rest_in_tent') {
      const isDangerous = this.isAct5ChaseActive || Boolean(this.listenerMonster && this.listenerMonster.ai.state === 'CHASE');
      const res = this.campSystem.restInShelter(this.timeSystem, isDangerous);
      if (this.uiScene) {
        this.uiScene.showPopupMessage(res.message);
      }
      if (res.success) {
        this.audioManager.playInteract();
        this.player.playGather();
      }
      return;
    }

    if (actionId === 'open_storage') {
      if (this.uiScene) {
        this.uiScene.openStorageChest();
      }
      return;
    }

    if (actionId === 'inspect_farm_well') {
      if (this.uiScene) {
        this.uiScene.showPopupMessage('💧 Giếng Nước Nông Trại: Nguồn nước trong lành mát lạnh dùng để tưới 4 luống thảo dược.');
      }
      return;
    }

    if (actionId === 'read_farm_sign') {
      if (this.uiScene && TORN_PAGES_REGISTRY[actionId]) {
        this.uiScene.openTornPage(TORN_PAGES_REGISTRY[actionId]);
      }
      return;
    }

    if (actionId === 'read_herb_terrace_sign') {
      if (this.uiScene && TORN_PAGES_REGISTRY[actionId]) {
        this.uiScene.openTornPage(TORN_PAGES_REGISTRY[actionId]);
      }
      return;
    }

    if (actionId === 'read_ow_sign') {
      if (this.uiScene && TORN_PAGES_REGISTRY[actionId]) {
        this.uiScene.openTornPage(TORN_PAGES_REGISTRY[actionId]);
      }
      return;
    }

    if (actionId === 'inspect_ow_fallen_tree') {
      if (this.uiScene) {
        this.uiScene.showPopupMessage('🪵 Thân Cây Cổ Thụ Đổ: Một cây sồi đại ngàn bị quật ngã, rêu ẩm phủ đầy thân cây và nhựa rỉ ra từ kẽ nứt.');
      }
      return;
    }

    if (actionId === 'inspect_ow_willow') {
      if (this.uiScene) {
        this.uiScene.showPopupMessage('🌿 Cây Liễu Cổ Thụ: Tán lá rủ dài chạm đất che chắn cho bãi đất thưa yên bình, rải rác khóm Thảo Dược Bạc hoang dã.');
      }
      return;
    }

    if (actionId === 'inspect_deep_forest_gate') {
      const traversal = ZoneConnectionRegistry.getInstance().evaluateConnectionTraversal('conn_crooked_path_to_deep_forest', this.playerState);
      if (this.uiScene) {
        this.uiScene.showPopupMessage(traversal.notice || traversal.reason || 'Khu vực Rừng Sâu đầy hiểm nguy.');
      }
      return;
    }

    // V1.4 - P6: Tương tác Xưởng Chuông Bỏ Hoang (Abandoned Bell Workshop)
    if (actionId === 'collect_runed_iron_part') {
      if (this.playerState.hasFlag('has_runed_iron_part')) return;
      this.playerState.setFlag('has_runed_iron_part');
      this.worldBuilder.removeRunedIronPickup();
      this.uiScene?.setInteractionPrompt(null);
      this.audioManager.playInteract();
      this.player.playGather();
      this.playerState.addItem('mat_runed_iron', 1);
      this.playerState.completeQuestTask('SQ01_RUNED_IRON', 't1');
      if (this.uiScene) {
        this.uiScene.showPopupMessage('⚙️ Đã thu thập: Phụ Kiện Sắt Rèn Cổ Ngữ! Hãy mang về cho Bram tại lò rèn Bellhollow.');
      }
      return;
    }

    if (actionId === 'inspect_bell_mold') {
      if (this.playerState.hasFlag('has_bell_mold')) return;
      this.playerState.setFlag('has_bell_mold');
      this.worldBuilder.interactables = this.worldBuilder.interactables.filter(item => item.actionId !== 'inspect_bell_mold');
      this.uiScene?.setInteractionPrompt(null);
      this.clearInteractionOutline();
      this.audioManager.playInteract();
      this.player.playGather();
      this.playerState.addItem('item_bell_mold', 1);
      this.playerState.completeQuestTask('SQ02_BELL_MEMORY', 't1');
      if (this.uiScene) {
        this.uiScene.showPopupMessage('🔔 Đã tìm thấy: [Khuôn Đúc Đồng Cổ]! Hãy tiến sâu lên Rừng Sâu & Khu Cổ Ngữ (F) (hướng Bắc) để tìm Mảnh Cổ Ngữ Khai Mở.');
        this.uiScene.updateQuestTracker();
      }
      return;
    }

    if (actionId === 'read_black_knight_stele') {
      if (this.uiScene && TORN_PAGES_REGISTRY[actionId]) {
        this.uiScene.openTornPage(TORN_PAGES_REGISTRY[actionId]);
      }
      return;
    }

    if (actionId === 'read_blacksmith_journal') {
      if (this.uiScene && TORN_PAGES_REGISTRY[actionId]) {
        this.uiScene.openTornPage(TORN_PAGES_REGISTRY[actionId]);
      }
      return;
    }

    if (actionId === 'inspect_ancient_workbench') {
      this.audioManager.playInteract();
      this.player.playGather();
      if (!this.playerState.hasFlag('has_runed_iron_part')) {
        this.playerState.addItem('mat_runed_iron', 1);
        this.playerState.setFlag('has_runed_iron_part');
        this.worldBuilder.removeRunedIronPickup();
        this.playerState.completeQuestTask('SQ01_RUNED_IRON', 't2');
      }
      if (this.uiScene) {
        this.uiScene.showPopupMessage('🔨 [BÀN THAO TÁC CỔ]: Bàn rèn phủ rêu phong của thợ đúc chuông, nơi tìm thấy Phôi Sắt Cổ Ngữ!');
      }
      return;
    }

    // V1.4 - P6: Tương tác Hầm Rễ Cổ (Root Cellar)
    if (actionId === 'collect_rare_mushrooms') {
      this.audioManager.playInteract();
      this.player.playGather();
      this.playerState.addItem('res_forest_mushroom', 3);
      this.playerState.addItem('seed_mushroom', 1);
      if (this.uiScene) {
        this.uiScene.showPopupMessage('🍄 Đã thu hoạch Nấm Rừng Quý Hiếm (+3) & Bào Tử Nấm (+1) từ vách đá hầm rễ ẩm ướt!');
      }
      return;
    }

    if (actionId === 'collect_pure_spring') {
      this.audioManager.playInteract();
      this.player.playGather();
      this.player.stats.composure = Math.min(this.player.stats.maxComposure, this.player.stats.composure + 15);
      const currentTemp = this.player.stats.temperature ?? 80;
      this.player.stats.temperature = Math.min(100, currentTemp + 10);
      if (this.uiScene) {
        this.uiScene.showPopupMessage('💧 Dòng nước ngầm thanh khiết len qua vách đá, tinh sạch để nấu Trà An Thần (+15 Bình Tâm)!');
      }
      return;
    }

    if (actionId === 'collect_rare_roots') {
      if (this.playerState.hasFlag('has_rare_roots')) return;
      this.playerState.setFlag('has_rare_roots');
      this.worldBuilder.interactables = this.worldBuilder.interactables.filter(item => item.actionId !== 'collect_rare_roots');
      this.uiScene?.setInteractionPrompt(null);
      this.clearInteractionOutline();
      this.audioManager.playInteract();
      this.player.playGather();
      this.playerState.addItem('item_medicinal_roots', 2);
      this.playerState.completeQuestTask('SQ03_CELLAR_TEA', 't2');
      if (this.uiScene) {
        this.uiScene.showPopupMessage('🌿 Đã thu hoạch: Rễ Thuốc Cổ Quý Hiếm (+2)! Thảo dược ngàn năm dùng để nấu Trà An Thần.');
      }
      return;
    }

    if (actionId === 'solve_cellar_lock') {
      this.audioManager.playInteract();
      if (!this.player.stats.isLanternOn && this.player.stats.lanternOil <= 0) {
        if (this.uiScene) {
          this.uiScene.showPopupMessage('🔒 Ổ khóa cổ ngữ rễ cây cần ánh sáng đèn lồng [Phím F] để kích hoạt các quang thể!');
        }
        return;
      }
      if (this.playerState.hasFlag('cellar_lock_solved')) {
        if (this.uiScene) {
          this.uiScene.showPopupMessage('✨ Cơ quan ánh sáng đã mở, dòng nhựa cổ thụ đang tỏa ánh sáng dịu xua tan ẩm lạnh.');
        }
        return;
      }
      this.playerState.setFlag('cellar_lock_solved');
      this.playerState.addItem('food_calming_tea', 1);
      this.player.stats.composure = Math.min(this.player.stats.maxComposure, this.player.stats.composure + 25);
      if (this.uiScene) {
        this.uiScene.showPopupMessage('✨ Ánh đèn soi rọi rãnh rễ cây! Cơ quan mở khóa hé lộ bình Trà An Thần cổ, hồi 25 Bình Tâm!');
      }
      return;
    }

    if (actionId === 'read_fog_origin_mural') {
      if (this.uiScene && TORN_PAGES_REGISTRY[actionId]) {
        this.uiScene.openTornPage(TORN_PAGES_REGISTRY[actionId]);
      }
      return;
    }

    // V1.4 - P6: Tương tác Khoảng Trống Thì Thầm (Whispering Clearing)
    if (actionId === 'inspect_echo_pillar_1' || actionId === 'inspect_echo_pillar_2' || actionId === 'inspect_echo_pillar_3') {
      this.audioManager.playInteract();
      this.playerState.observeCreature('echo');
      this.audioManager.playFalseFootsteps();
      this.playerState.setFlag('inspected_echo_pillar');
      this.playerState.completeQuestTask('SQ04_CLEARING_PATROL', 't2');
      if (this.uiScene) {
        this.uiScene.showPopupMessage('🔊 Cột Vọng Âm rung lên tiếng thì thầm: "Đó chỉ là ảo ảnh Ký Ức The Echo... Phân biệt tiếng bước chân giả với tiếng rít của The Listener!"');
      }
      return;
    }

    if (actionId === 'read_cp_frontier_sign') {
      if (this.uiScene && TORN_PAGES_REGISTRY[actionId]) {
        this.uiScene.openTornPage(TORN_PAGES_REGISTRY[actionId]);
      }
      return;
    }

    if (actionId === 'inspect_cp_sentinel_rock') {
      if (this.uiScene) {
        this.uiScene.showPopupMessage('🗿 Khối Đá Canh Gác: Vết cào móng vuốt sâu hoắm của Kẻ Lắng Nghe (The Listener) hằn trên mặt đá cổ phủ rêu phong...');
      }
      return;
    }

    if (actionId === 'inspect_cp_hunter_cache') {
      if (this.uiScene) {
        this.uiScene.showPopupMessage('🎒 Bọc Hành Trang Cũ: Bọc da của một thợ rừng đã rách nát, bên trong còn vương lại cành củi khô và vụn đá lửa.');
      }
      return;
    }

    if (actionId === 'inspect_df_entry_sign') {
      if (this.uiScene && TORN_PAGES_REGISTRY[actionId]) {
        this.uiScene.openTornPage(TORN_PAGES_REGISTRY[actionId]);
      }
      return;
    }

    if (actionId === 'inspect_df_listener_nest') {
      if (this.uiScene) {
        this.uiScene.showPopupMessage('🦴 Ổ Đá Kẻ Lắng Nghe: Khối đá lớn với những vết móng vuốt cào xé dữ tợn, rải rác xương thú và mùi ẩm mốc lạnh lẽo.');
      }
      return;
    }

    if (actionId === 'inspect_df_bioluminescent_fungus') {
      if (this.uiScene) {
        this.uiScene.showPopupMessage('🍄 Nấm Phát Quang: Loài nấm rừng sâu phát ra ánh sáng lam lục kỳ dị trong bóng tối. Tinh chất của chúng chứa nguồn dược liệu quý giá.');
      }
      return;
    }

    if (actionId === 'inspect_df_mire_boundary_gate') {
      const isMireUnlocked = this.playerState.isSilentMireUnlocked();
      if (this.uiScene) {
        if (isMireUnlocked) {
          this.uiScene.showPopupMessage('🌲 Lối sang Đầm Lầy Tĩnh Lặng đã thông suốt! Tiến về phía Đông để xuống đầm lầy.');
        } else {
          const evalResult = WorldGatingSystem.getInstance().evaluateTransition('deep_forest', 'silent_mire', this.playerState);
          this.uiScene.showPopupMessage(`🔒 ${evalResult.reason} ${evalResult.hint || ''}`);
        }
      }
      return;
    }

    // C4-12-23: Tương tác các điểm chỉ dẫn môi trường Đầm Lầy Tĩnh Lặng (Silent Mire)
    if (actionId === 'read_sm_entry_sign') {
      if (this.uiScene && TORN_PAGES_REGISTRY[actionId]) {
        this.uiScene.openTornPage(TORN_PAGES_REGISTRY[actionId]);
      }
      return;
    }

    if (actionId === 'inspect_sm_boardwalk_pier') {
      if (this.uiScene) {
        this.uiScene.showPopupMessage('🪵 Cầu Ván Gỗ Mục: Những tấm ván gỗ sồi xám xịt phủ đầy rêu ướt được đóng cọc cẩn thận qua vũng nước đen thẳm, dẫn thẳng đến Trận Địa Cổ Ngữ.');
      }
      return;
    }

    if (actionId === 'inspect_sm_sunken_ruins') {
      if (this.uiScene) {
        this.uiScene.showPopupMessage('🏛️ Khối Đá Chìm Cổ Xưa: Khối cự thạch hình lập phương chìm một nửa trong bùn lầy sâu, trên bề mặt phủ đầy rêu phong và những vết khắc hình học bí ẩn của nền văn minh cổ sơ.');
      }
      return;
    }

    if (actionId === 'inspect_sm_dead_willow') {
      if (this.uiScene) {
        this.uiScene.showPopupMessage('🥀 Gốc Cổ Thụ Liễu Héo Tàn: Cây liễu khổng lồ trơ trọi cành khẳng khiu vươn lên giữa đầm lầy, các nhánh cây như những cánh tay đen kịt đang vươn lên khẩn cầu bầu trời u ám.');
      }
      return;
    }

    if (actionId === 'inspect_sm_shrine_gate_ward' || actionId === 'interact_ancient_root_bridge') {
      const questSys = QuestSystem.getInstance();
      const sealState = questSys.getBridgeSealState(this.playerState);

      if (sealState.isBroken || this.playerState.isShrineUnlocked()) {
        if (this.uiScene) {
          this.uiScene.showPopupMessage('✨ Thân cây cổ thụ đã hạ xuống làm cầu vượt vực! Lối vào Miếu Chuông Phế Tích (C) đã thông suốt.');
        }
        return;
      }

      if (sealState.canBreak) {
        const wasRevealed = this.playerState.canRevealPlayerIdentity();
        const prevStage = this.playerState.memoryAwakeningStage;
        questSys.unlockBridge(this.playerState);
        if (prevStage < 3 && this.playerState.memoryAwakeningStage >= 3) {
          this.events.emit('memory_awakening_stage_changed', 3);
          this.events.emit('memory_awakening_completed');
        }
        if (this.cameraSystem) {
          this.cameraSystem.shake(450, 0.015);
        } else if (SettingsManager.getInstance().isScreenShakeEnabled()) {
          this.cameras.main.shake(450, 0.015);
        }
        this.audioManager.playBronzeBellToll();
        const justRevealed = !wasRevealed && this.playerState.canRevealPlayerIdentity();
        if (this.uiScene) {
          this.uiScene.redrawStats();
          if (!justRevealed) {
            this.uiScene.showPopupMessage('🌟 CHÌA KHÓA THANH TẨY PHÁ BỎ PHONG ẤN RỄ CỔ!\nThân cây cổ thụ khổng lồ rền vang hạ xuống làm cầu vượt vực, thông lối sang Miếu Chuông Phế Tích (C)!');
          }
          this.uiScene.updateQuestTracker();
        }
        return;
      }

      // Chưa có Chìa Khóa Thanh Tẩy
      const hasCrest = this.playerState.getItemCount('quest_corrupted_crest') > 0 ||
                       this.playerState.hasFlag('corrupted_crest_obtained');

      if (!hasCrest) {
        this.playerState.addItem('quest_corrupted_crest', 1);
        this.playerState.setFlag('corrupted_crest_obtained');
        this.playerState.setFlag('mire_root_seal_inspected');
        if (this.cameraSystem) {
          this.cameraSystem.shake(200, 0.008);
        } else if (SettingsManager.getInstance().isScreenShakeEnabled()) {
          this.cameras.main.shake(200, 0.008);
        }
        this.audioManager.playInteract();
        if (this.uiScene) {
          this.uiScene.showPopupMessage('⚔️ Bạn nhặt được [Huy Hiệu Kỵ Sĩ Sa Ngã] kẹt trong rễ cây cổ!\n🔒 Cây cầu bị khóa bởi Phong Ấn Rễ Cổ. Hãy tìm Sir Vaelen tại Trạm Lửa Rừng Tĩnh Lặng (hướng Tây) để tìm cách hóa giải.');
          this.uiScene.updateQuestTracker();
        }
      } else {
        this.audioManager.playInteract();
        if (this.uiScene) {
          this.uiScene.showPopupMessage('🔒 Cây cầu bị khóa bởi Phong Ấn Rễ Cổ. Hãy tìm Sir Vaelen tại Trạm Lửa Rừng Tĩnh Lặng (hướng Tây) để tìm cách hóa giải.');
        }
      }
      return;
    }

    // Tương tác Bệ Thờ Trung Tâm Trận Địa Cổ Ngữ (C4-12-24)
    if (actionId === 'inspect_rune_altar') {
      this.collectMireRuneFragment();
      if (this.playerState.hasFlag('mire_pillars_solved')) {
        if (this.uiScene) {
          this.uiScene.showPopupMessage('✨ Bệ Thờ Trung Tâm: Ba dòng năng lượng cổ ngữ đang hội tụ rực rỡ, chiếu rọi phong ấn Miếu Chuông đã được giải phóng hoàn toàn!');
        }
      } else {
        const litCount = this.puzzleSystem.getLitPillarsCount();
        if (this.uiScene) {
          this.uiScene.showPopupMessage(`🏛️ Bệ Thờ Trung Tâm: Khắc ba rãnh dẫn năng lượng về Trăng Khuyết (TB), Rễ Rừng (Nam), Con Mắt (ĐB). Tiến trình: ${litCount}/3 cột đá đã kích hoạt.`);
        }
      }
      return;
    }



    // Tương tác Bia Đá Cổ Miếu Chuông (C4-12-25)
    if (actionId === 'read_shrine_stele') {
      if (this.uiScene && TORN_PAGES_REGISTRY[actionId]) {
        this.uiScene.openTornPage(TORN_PAGES_REGISTRY[actionId]);
      }
      return;
    }

    // Tương tác Quả Chuông Cổ Khổng Lồ (C4-12-25)
    if (actionId === 'inspect_cracked_bell') {
      this.audioManager.playInteract();
      if (!this.playerState.hasFlag('boss_mire_warden_defeated') && (this.playerState.hasFlag('mire_root_seal_broken') || this.playerState.hasFlag('shrine_bridge_lowered') || this.playerState.hasFlag('mire_pillars_solved') || this.playerState.hasFlag('mire_puzzle_solved'))) {
        this.triggerMireWardenBossEncounter();
        return;
      }
      if (this.uiScene) {
        this.uiScene.showPopupMessage('🔔 Quả Chuông Cổ Khổng Lồ: Thân chuông đồng đen sứt mẻ với những vết nứt sâu hoắm do búa tạ và thời gian tàn phá. Lưỡi chuông đã bị tháo rời đặt ngay trên Bệ Thờ Đá bên dưới.');
      }
      return;
    }

    this.cameraSystem.shake(100, 0.005);

    // Xử lý 3 Cột Đá Cổ Ngữ tại Silent Mire (Câu đố 2)
    if (actionId === 'touch_pillar_1') {
      this.handlePillarInteraction('pillar_moon');
    } else if (actionId === 'touch_pillar_2') {
      this.handlePillarInteraction('pillar_root');
    } else if (actionId === 'touch_pillar_3') {
      this.handlePillarInteraction('pillar_eye');
    } else if (actionId === 'collect_bell_tongue') {
      if (!this.playerState.hasFlag('boss_mire_warden_defeated') && (this.playerState.hasFlag('mire_root_seal_broken') || this.playerState.hasFlag('shrine_bridge_lowered') || this.playerState.hasFlag('mire_pillars_solved') || this.playerState.hasFlag('mire_puzzle_solved'))) {
        this.triggerMireWardenBossEncounter();
        return;
      }
      if (!this.playerState.hasFlag('clapper_collected')) {
        this.audioManager.playBronzeBellToll();
        if (this.playerState.getItemCount('quest_bronze_clapper') === 0) {
          this.playerState.addItem('quest_bronze_clapper', 1);
        }
        this.playerState.setFlag('clapper_collected');
        this.worldBuilder.interactables = this.worldBuilder.interactables.filter(item => item.actionId !== 'collect_bell_tongue');
        this.uiScene?.setInteractionPrompt(null);
        this.clearInteractionOutline();
        this.startAct5EscapeChase();
      } else {
        if (this.uiScene) {
          this.uiScene.showPopupMessage('Bệ đá cổ chỉ còn lại vết bụi đồng hoen rỉ.');
        }
      }
    } else if (actionId === 'inspect_bell') {
      if (this.playerState.hasFlag('bell_rung')) {
        let endingTitle = 'Đại Hồng Chung';
        if (this.playerState.hasStoryFlag('ending_true_achieved')) {
          endingTitle = 'Hồi Kết: Bình Minh Của Tiếng Chuông (True Ending)';
        } else if (this.playerState.hasStoryFlag('ending_sacrifice_achieved')) {
          endingTitle = 'Hồi Kết: Người Canh Gác Vĩnh Hằng (Sacrifice Ending)';
        } else if (this.playerState.hasStoryFlag('ending_fog_loop_achieved')) {
          endingTitle = 'Hồi Kết: Vòng Lặp Của Sương Mù (Fog Loop Ending)';
        }
        if (this.uiScene) {
          this.uiScene.showPopupMessage(`🔔 Quả chuông đồng đã ngân vang [${endingTitle}], ghi dấu hành trình của Lữ Khách.`);
        }
      } else if (this.playerState.getItemCount('quest_bronze_clapper') > 0) {
        if (this.uiScene) {
          this.uiScene.showPopupMessage('🔔 Gắn Lưỡi Chuông Đồng vào quả chuông cổ làng Bellhollow...');
        }
        this.endingSystem.triggerTheFirstTollFinale();
      } else {
        if (!this.playerState.hasStoryFlag('moment_silence_belltower_seen')) {
          this.playerState.setStoryFlag('moment_silence_belltower_seen');
          this.playerState.unlockLore('lore_belltower_silent_vow');
          this.playMomentOfSilence('belltower_gaze');
        } else if (this.uiScene) {
          this.uiScene.showPopupMessage('Quả chuông làng câm lặng vì thiếu Lưỡi Chuông Đồng!');
        }
      }
    } else if (actionId === 'hide_player') {
      if (!this.player.stats.isHiding) {
        // C4-13-01: Bắt đầu ẩn nấp — Lưu lại tọa độ an toàn trước khi vào chỗ trốn
        this.player.enterHiding({ x: this.player.x, y: this.player.y });
        this.playerState.completeQuestTask('Q04_ANCIENT_RUNES', 't2');
        if (this.uiScene) {
          this.uiScene.showPopupMessage('🌿 Đang ẩn nấp an toàn trong Thân Cây / Bụi Rậm! Kẻ Lắng Nghe sẽ không thể nghe thấy bạn.');
          this.uiScene.setInteractionPrompt('[E] Rời chỗ ẩn nấp', this.player.x, this.player.y - 36);
        }
      } else {
        // C4-13-01 & V15-34: Thoát ẩn nấp — Tìm vector thoát an toàn hướng về mặt đường thông thoáng, tránh xa cổng sắt/tường đá
        const wasHiding = this.player.stats.isHiding && this.player.hidingTimestamp > 0;
        const moveDir = this.player.getMovementInputDirection();
        const safeExitPos = SafeSpawnResolver.findSafeExitFromHiding(this, this.player.x, this.player.y, moveDir);
        this.player.exitHiding(safeExitPos);
        this.unstuckPlayerFromColliders();
        if (wasHiding && this.uiScene) {
          this.uiScene.showPopupMessage('Đã bước ra khỏi chỗ trốn.');
          this.uiScene.setInteractionPrompt(null);
        }
      }
    } else {
      if (this.uiScene) {
        this.uiScene.showPopupMessage(`Đã tương tác với: ${name}`);
      }
    }
  }

  /**
   * V1.4 - P6: Tự động ghi chép Sổ Tay Sinh Vật (Bestiary) khi lữ khách đặt chân tới vùng sinh thái
   */
  public triggerCreatureObservationsForZone(zoneId: string): void {
    if (zoneId === 'outer_woods' || zoneId === 'crooked_path' || zoneId === 'bellhollow') {
      this.playerState.observeCreature('crow');
    }
    if (zoneId === 'sanctuary_farm' || zoneId === 'outer_woods' || zoneId === 'bellhollow') {
      this.playerState.observeCreature('lantern_moth');
    }
    if (zoneId === 'sub_whispering_clearing') {
      this.playerState.observeCreature('echo');
    }
    if (zoneId === 'deep_forest' || zoneId === 'crooked_path') {
      this.playerState.observeCreature('listener');
    }
    if (zoneId === 'broken_bell_shrine') {
      this.playerState.observeCreature('mire_warden');
    }
    const currentPhase = this.timeSystem ? this.timeSystem.getCurrentPhase() : 'DAY';
    if ((zoneId === 'crooked_path' || zoneId === 'deep_forest' || zoneId === 'silent_mire') && (currentPhase === 'DUSK' || currentPhase === 'NIGHT')) {
      this.playerState.observeCreature('skull_wolf');
    }
    // V1.4 - P8-09: Tự động ghi chép Bestiary cho các Quái Vật Bóng Tối
    if ((zoneId === 'outer_woods' || zoneId === 'deep_forest') && (currentPhase === 'DUSK' || currentPhase === 'NIGHT')) {
      this.playerState.observeCreature('shadow_crow');
    }
    if ((zoneId === 'deep_forest' || zoneId === 'silent_mire') && (currentPhase === 'DUSK' || currentPhase === 'NIGHT')) {
      this.playerState.observeCreature('shadow_eyes');
    }
    if (zoneId === 'silent_mire' || zoneId === 'broken_bell_shrine') {
      this.playerState.observeCreature('shadow_behemoth');
    }
  }

  /**
   * C4-13-16: Hiển thị dòng suy nghĩ ngắn kể chuyện của nhân vật khi đi ngược kịch về rào chắn phía Tây hoặc nhấn [E] kiểm tra.
   * Cooldown 6 giây (6000ms) để không hiện lặp liên tục khi di chuyển va chạm vào rào chắn.
   */
  public triggerWestBarrierThought(isManualInspect: boolean = false): boolean {
    const now = Date.now();
    if (!isManualInspect && now - this.lastWestBarrierThoughtTime < 6000) {
      return false;
    }
    this.lastWestBarrierThoughtTime = now;
    if (this.uiScene) {
      this.uiScene.showPopupMessage('Lối mòn phía sau đã bị sương mù đặc quánh nuốt chửng... Không thể quay lại được nữa. Chỉ còn cách tiến sâu vào Bellhollow.');
    }
    return true;
  }

  /**
   * V14-P8-13: Dẫn hướng nhân vật khi lại gần lối tắt cầu đá bị sập hoặc nhấn [E] kiểm tra.
   * Cooldown 6 giây (6000ms) để không spam popup khi người chơi đứng gần bờ vực.
   */
  public triggerCollapsedBridgeThought(isManualInspect: boolean = false): boolean {
    const now = Date.now();
    if (!isManualInspect && now - this.lastCollapsedBridgeThoughtTime < 6000) {
      return false;
    }
    this.lastCollapsedBridgeThoughtTime = now;
    if (this.uiScene) {
      this.uiScene.showPopupMessage('Cây cầu đá dẫn thẳng tới Tháp Chuông đã sập nát... Mình buộc phải tìm đường vòng qua Rừng Ngoài và Đường Mòn Quanh Co.');
    }
    return true;
  }

  private handlePillarInteraction(pillarId: string): void {
    let noteIdx = 0;
    if (pillarId === 'pillar_root') noteIdx = 1;
    else if (pillarId === 'pillar_eye') noteIdx = 2;

    const res = this.puzzleSystem.interactPillar(pillarId);
    if (this.uiScene) {
      this.uiScene.showPopupMessage(res.msg);
    }

    // 1. Chống lặp thao tác/nhận thưởng khi đã giải đố thành công
    if (res.alreadySolved) {
      this.audioManager.playInteract();
      return;
    }

    // 2. Cột đá đã được kích hoạt trong lượt này
    if (res.alreadyLit) {
      this.audioManager.playRunestoneResonance(noteIdx);
      return;
    }

    // 3. Kích hoạt sai thứ tự: âm thanh lỗi, rung chấn, hoàn tác chuỗi và báo động quái vật
    if (res.failed) {
      this.audioManager.playRunestoneError();
      this.worldBuilder.setPillarLit(pillarId, false, true);
      this.worldBuilder.resetAllPillars();
      this.playerState.resetQuestTasks('Q05_SOLVE_MIRE');
      if (this.listenerMonster) {
        this.listenerMonster.hearSound(3520, 280, 2.5);
      }
      this.cameraSystem.shake(250, 0.012);
      return;
    }

    // 4. Hoàn thành toàn bộ câu đố (cả 3 cột): hợp âm khải hoàn, hào quang bệ thờ, flash màn hình, lưu game
    if (res.solved) {
      this.audioManager.playRunestoneChord();
      this.worldBuilder.setPillarLit(pillarId, true, false);
      this.worldBuilder.triggerRunePuzzleSolvedCelebration();
      this.cameraSystem.flash(500, 56, 216, 162);
      this.playerState.setFlag('mire_drained');
      this.playerState.completeQuestTask('Q05_SOLVE_MIRE', 't1');
      this.playerState.completeQuestTask('Q05_SOLVE_MIRE', 't2');
      this.playerState.completeQuestTask('Q05_SOLVE_MIRE', 't3');
      if (this.playerState.hasFlag('mire_root_seal_broken') || this.playerState.hasFlag('shrine_bridge_lowered')) {
        this.playerState.setCurrentQuest('Q06_RETRIEVE_CLAPPER');
      }
      SaveManager.saveGame('HỒI 4: ĐẦM LẦY TĨNH LẶNG (ĐÃ GIẢI MÃ CỘT ĐÁ)', 'ancient_rune_puzzle', this.player.x, this.player.y);
      return;
    }

    // 5. Kích hoạt đúng cột đá kế tiếp (bước 1 hoặc bước 2)
    this.audioManager.playRunestoneResonance(noteIdx);
    this.worldBuilder.setPillarLit(pillarId, true, false);
    if (res.stepIndex === 1) {
      this.playerState.completeQuestTask('Q05_SOLVE_MIRE', 't1');
    } else if (res.stepIndex === 2) {
      this.playerState.completeQuestTask('Q05_SOLVE_MIRE', 't2');
    }
  }

  private updateFogOfWar(): void {
    const activeZone = this.worldBuilder.getActiveZone();
    let fogAlpha = activeZone.atmosphere.fogAlpha;
    let fogColor = activeZone.atmosphere.fogColor;

    // V1.4 & V152-07 (#16): Hòa trộn màu sắc sương mù Dark Shadow theo chu kỳ Ngày / Hoàng Hôn / Đêm
    if (this.timeSystem) {
      const timeColor = this.timeSystem.getFogColor();
      const alphaMult = this.timeSystem.getFogAlphaMultiplier();
      fogColor = lerpColor(fogColor, timeColor, 0.65);

      const currentPhase = this.timeSystem.getCurrentPhase();
      if (currentPhase === 'DAY') {
        // Ban ngày: âm u nhiều mây rợp bóng (overcast dark shadow nhẹ tông xanh xám lạnh), làm nổi bật ánh lửa và nấm dạ quang
        fogAlpha = Phaser.Math.Clamp(fogAlpha * alphaMult, 0.32, 0.55);
      } else if (currentPhase === 'DUSK') {
        // Hoàng hôn: tối sậm nhanh, tăng chiều sâu bóng đổ
        fogAlpha = Phaser.Math.Clamp(fogAlpha * alphaMult, 0.62, 0.82);
      } else {
        // Đêm sương: bóng tối sâu bao trùm xung quanh
        fogAlpha = Phaser.Math.Clamp(fogAlpha * alphaMult, 0.86, 0.94);
      }
    }

    // Trong cuộc rượt đuổi Act 5, Màn Sương chuyển sang sắc tím đậm hung bạo
    const isHorrorZone = (
      this.currentZoneId === 'deep_forest' ||
      this.currentZoneId === 'silent_mire' ||
      this.currentZoneId === 'ancient_rune_puzzle' ||
      this.currentZoneId === 'broken_bell_shrine' ||
      this.currentZoneId === 'crooked_path' ||
      this.currentZoneId === 'sub_whispering_clearing' ||
      this.currentZoneId === 'sub_bell_workshop' ||
      this.currentZoneId === 'sub_root_cellar'
    );
    const isThresholdZone = this.currentZoneId === 'outer_woods' || this.currentZoneId === 'fog_crossing';

    if (this.isAct5ChaseActive) {
      fogAlpha = 0.88;
      fogColor = 0x2d122b;
    } else if (isHorrorZone) {
      // Vùng kinh dị & tàn tích: sắc xanh chàm đêm ma mị (0x0a1226) kết hợp bóng tối sâu hơn ở vùng xa ánh đèn
      fogColor = lerpColor(fogColor, 0x0a1226, 0.72);
      fogAlpha = Math.max(fogAlpha, 0.68);
    } else if (isThresholdZone) {
      // Rừng Ngoại Vi & Lối Mòn Xuyên Sương: chuyển sắc xanh chàm lạnh rùng rợn ngay khi rời làng
      fogColor = lerpColor(fogColor, 0x0d172e, 0.62);
      fogAlpha = Math.max(fogAlpha, 0.50);
    } else {
      // Làng Bellhollow & Nông Trại: vẫn giữ cảm giác ấm áp nhưng mép rừng & bóng tối có sắc chàm trầm Gothic
      fogColor = lerpColor(fogColor, 0x10192e, 0.42);
      fogAlpha = Math.max(fogAlpha, 0.34);
    }

    // Cập nhật cường độ viền tối Gothic & tia trăng chéo theo từng khu vực và tỷ lệ zoom camera
    const invW = Math.ceil(1280 / Math.max(0.5, this.cameras.main.zoom)) + 6;
    const invH = Math.ceil(720 / Math.max(0.5, this.cameras.main.zoom)) + 6;
    if (this.horrorVignetteImage) {
      if (Math.abs(this.horrorVignetteImage.displayWidth - invW) > 2) {
        this.horrorVignetteImage.setDisplaySize(invW, invH);
      }
    }
    if (this.moonlightShaftsImage) {
      if (Math.abs(this.moonlightShaftsImage.displayWidth - invW) > 2) {
        this.moonlightShaftsImage.setDisplaySize(invW, invH);
      }
    }
    if (this.lastHorrorMoodZone !== this.currentZoneId) {
      this.lastHorrorMoodZone = this.currentZoneId;
      if (this.horrorVignetteImage) {
        this.horrorVignetteImage.setAlpha(isHorrorZone ? 0.88 : isThresholdZone ? 0.68 : 0.44);
      }
      if (this.moonlightShaftsImage) {
        const isIndoor = this.currentZoneId === 'sub_bell_workshop' || this.currentZoneId === 'sub_root_cellar';
        this.moonlightShaftsImage.setAlpha(isIndoor ? 0.05 : isHorrorZone ? 0.24 : isThresholdZone ? 0.18 : 0.09);
      }
    }

    const cam = this.cameras.main;
    const isLanternLit = Boolean(this.player.stats.isLanternOn && this.player.stats.lanternOil > 0);
    let targetBaseRadius = isLanternLit ? LANTERN_RADIUS_NORMAL : LANTERN_RADIUS_DIM;
    if (this.timeSystem) {
      targetBaseRadius = this.timeSystem.getVisionRadius(isLanternLit);
    }
    if (this.worldEventSystem) {
      targetBaseRadius = Math.max(40, targetBaseRadius - this.worldEventSystem.getFogVisionReduction());
    }

    // V1.4 - Bước 9: Biến đổi môi trường khi Boss Thức Tỉnh (Veil Density, Light Radius 0.55x, Tint 0x2a141e)
    const isBossAwakened = this.isBossFightActive || (this.wildlifeSystem ? this.wildlifeSystem.isBossAwakened() : false);
    if (isBossAwakened) {
      targetBaseRadius = Math.max(50, targetBaseRadius * 0.55);
      fogColor = 0x2a141e;
      fogAlpha = Math.max(fogAlpha, 0.85);
    }

    // V1.5 (BƯỚC V15-06 & V15-47): Liên kết trực tiếp chỉ số Bình Tâm vào bán kính chiếu sáng và tầm nhìn
    const composure = this.playerState.stats.composure;
    let compScale = this.veilSystem
      ? this.veilSystem.getComposureVisionScale(composure)
      : (composure >= 50 ? 1.0 : Phaser.Math.Linear(0.45, 1.0, Math.max(0, composure / 50)));

    // V15-47: Trong trận Boss Miếu Chuông Phế Tích, khi Bình Tâm < 50%, tầm nhìn thu hẹp sâu và sương mù ép sát
    if (this.isBossFightActive && this.currentZoneId === 'broken_bell_shrine' && composure < 50) {
      const bossPanicRatio = Math.max(0, composure / 50);
      const bossVisionScale = Phaser.Math.Linear(0.35, 1.0, bossPanicRatio);
      compScale *= bossVisionScale;
      fogAlpha = Math.min(0.96, fogAlpha + (1 - bossPanicRatio) * 0.12);
    }
    targetBaseRadius *= compScale;

    // V1.5.4 (HW-FIX-23 & HW-FX-31): Khôi phục nhịp thở chậm rãi, êm dịu của quầng sáng khi Tinh Thần suy giảm
    // Tần số 0.25 Hz (chu kỳ 4 giây), sóng sin thuần túy không giật cục, triệt tiêu strobe
    let sanityRadiusMod = 1.0;
    let sanityGlowMod = 1.0;
    const isReducedMotion = SettingsManager.getInstance().isReducedMotionPreferred();
    const isLightMotion = SettingsManager.getInstance().isLightMotionEnabled();

    const isSafeVillageZoneFow = isVillageSanctuary(this.currentZoneId) || this.currentZoneId === 'fog_crossing';
    const isNearWarmthFow = Boolean(this.survivalSystem && this.survivalSystem.isNearWarmth(this.player.x, this.player.y, this.currentZoneId));
    const isSanctuaryCampFow = CampSanctuarySystem.getInstance().isPlayerInSanctuary(this.player.x, this.player.y, this.currentZoneId);
    const isFowSafe = isSafeVillageZoneFow || isNearWarmthFow || isSanctuaryCampFow;

    // HW-FX-31: Chỉ kích hoạt dao động quầng sáng khi Tinh Thần < 40 và người chơi bật Light Motion (và không bật Reduced Motion)
    if (!isReducedMotion && isLightMotion && !isFowSafe && composure < 40) {
      const breathPhase = Math.sin(this.time.now * 0.00157); // 0.25 Hz = 2*PI*0.25/1000 rad/ms
      if (composure >= 25) {
        // 25..39: radius tối đa ±1% (0.01), glow alpha tối đa ±4% (0.04)
        const t = (40 - composure) / 15;
        sanityRadiusMod = 1.0 + breathPhase * (0.01 * t);
        sanityGlowMod = 1.0 + breathPhase * (0.04 * t);
      } else {
        // <25: radius tối đa ±2% (0.02), glow alpha tối đa ±7% (0.07)
        const t = Math.min(1.0, (25 - Math.max(0, composure)) / 25);
        const maxRadiusOsc = 0.01 + 0.01 * t; // 0.01 -> 0.02
        const maxGlowOsc = 0.04 + 0.03 * t;   // 0.04 -> 0.07
        sanityRadiusMod = 1.0 + breathPhase * maxRadiusOsc;
        sanityGlowMod = 1.0 + breathPhase * maxGlowOsc;
      }
    }

    targetBaseRadius *= sanityRadiusMod;

    // Hiệu ứng chao đảo ánh sáng khi dơi phục kích cắn trúng (tần số thấp êm dịu, giới hạn biên độ)
    if (this.batLanternFlickerTimer > 0) {
      this.batLanternFlickerTimer -= 16.6;
      targetBaseRadius *= isReducedMotion ? 0.82 : (0.82 + Math.sin(Date.now() * 0.008) * 0.18);
    }

    // V1.5 (BƯỚC V15-06): Đảm bảo chuyển tiếp êm dịu: Khi người chơi bật đèn, uống thuốc/trà
    // hoặc bước vào vùng Lửa Trại làm Bình Tâm tăng trở lại (targetBaseRadius > currentLanternRadius),
    // vùng nhìn mở rộng mượt mà trong 1.5 giây (lerp factor 0.045) thay vì giật cục.
    const isExpanding = targetBaseRadius > this.currentLanternRadius;
    const lerpFactor = isExpanding ? 0.045 : 0.14;
    this.currentLanternRadius = Phaser.Math.Linear(this.currentLanternRadius, targetBaseRadius, lerpFactor);
    if (Math.abs(this.currentLanternRadius - targetBaseRadius) < 0.4) {
      this.currentLanternRadius = targetBaseRadius;
    }

    // Bán kính ánh sáng chuẩn HD 1280×720 zoom 2.2x
    const radius = this.currentLanternRadius * cam.zoom * 0.82;

    const lanternWorld = this.player.getLanternWorldPosition();
    const lightWorldX = (isLanternLit && lanternWorld.isVisible) ? lanternWorld.x : this.player.x;
    const lightWorldY = (isLanternLit && lanternWorld.isVisible) ? lanternWorld.y : (this.player.y - 20);

    // V14-P8-01: Tính toán tọa độ chiếu chuẩn xác tuyệt đối trên màn hình dựa trực tiếp trên camera scroll và zoom
    // Đảm bảo quầng sáng và lỗ sương mù bám khít tuyệt đối theo vị trí đầu đèn lồng ở mọi vị trí camera
    const camCenterX = cam.width * 0.5;
    const camCenterY = cam.height * 0.5;
    const camWorldCenterX = cam.scrollX + camCenterX;
    const camWorldCenterY = cam.scrollY + camCenterY;
    // C4-13-04: Mathematical projection from world to screen uses (cam.scrollX + cam.width * 0.5)) * cam.zoom directly
    const screenX = camCenterX + (lightWorldX - camWorldCenterX) * cam.zoom;
    const screenY = camCenterY + (lightWorldY - camWorldCenterY) * cam.zoom;

    // Kiểm tra thay đổi (Dirty Checking) để tránh clear/fill/erase RenderTexture 1280×720 liên tục khi đứng yên
    const isFowDirty =
      this.plantedFlares.length > 0 ||
      Math.abs(screenX - this.lastFowScreenX) > 0.1 ||
      Math.abs(screenY - this.lastFowScreenY) > 0.1 ||
      Math.abs(radius - this.lastFowRadius) > 0.4 ||
      fogColor !== this.lastFowColor ||
      fogAlpha !== this.lastFowAlpha;

    if (isFowDirty) {
      this.lastFowScreenX = screenX;
      this.lastFowScreenY = screenY;
      this.lastFowRadius = radius;
      this.lastFowColor = fogColor;
      this.lastFowAlpha = fogAlpha;

      const qSettings = GraphicsQualitySystem.getInstance().getSettings();
      const lightingScale = qSettings.lightingScale;

      this.fogOfWarLayer.clear();
      this.fogOfWarLayer.fill(fogColor, fogAlpha);

      // Vẽ các cụm bóng tối cục bộ (tối sâu ở các góc rừng/tàn tích) trước khi khoét ánh sáng nhân vật & lửa trại
      if (this.cachedDarkPocketImage && activeZone.bounds) {
        const zb = activeZone.bounds;
        const pocketBoost = isHorrorZone ? 1.0 : isThresholdZone ? 0.82 : 0.55;
        const pMargin = 220;
        const pLeft = cam.worldView.x - pMargin;
        const pRight = cam.worldView.right + pMargin;
        const pTop = cam.worldView.y - pMargin;
        const pBot = cam.worldView.bottom + pMargin;
        const pockets = GameScene.ZONE_DARK_POCKET_LAYOUT;
        for (let i = 0; i < pockets.length; i++) {
          const pk = pockets[i];
          const wx = zb.x + zb.width * pk.u;
          const wy = zb.y + zb.height * pk.v;
          if (wx < pLeft || wx > pRight || wy < pTop || wy > pBot) continue;
          const sx = (camCenterX + (wx - camWorldCenterX) * cam.zoom) * lightingScale;
          const sy = (camCenterY + (wy - camWorldCenterY) * cam.zoom) * lightingScale;
          const sc = ((pk.r * cam.zoom * 2.2) / 256) * lightingScale;
          this.cachedDarkPocketImage.setScale(sc);
          this.cachedDarkPocketImage.setAlpha(pk.a * pocketBoost);
          this.fogOfWarLayer.draw(this.cachedDarkPocketImage, sx, sy);
        }
      }

      // C4-12-07 / C4-13-04: Tối ưu hiệu năng bằng mặt nạ ánh sáng lưu đệm (Cached Light Mask - GPU Stamp)
      const maskKey = isLanternLit ? 'cached_light_mask_normal' : 'cached_light_mask_dim';
      if (this.cachedLightMaskImage.texture.key !== maskKey) {
        this.cachedLightMaskImage.setTexture(maskKey);
      }
      this.cachedLightMaskImage.setOrigin(0.5, 0.5);
      const maskBaseSize = isLanternLit ? 512 : 256;
      const targetScale = ((radius * 2.8) / maskBaseSize) * lightingScale;
      this.cachedLightMaskImage.setScale(targetScale);
      this.cachedLightMaskImage.setPosition(screenX * lightingScale, screenY * lightingScale);

      this.fogOfWarLayer.erase(this.cachedLightMaskImage);

      // V1.4 - P8-03: Xua tan sương mù quanh bán kính các Đuốc Nhựa Thông đang cắm
      // M4: Xua tan màn sương quanh Lửa Trại & Cột Đèn Làng Bellhollow / Trạm Lửa Ngoại Vi trong khung nhìn
      const campSys = CampSystem.getInstance();
      if (this.cachedLightMaskImage.texture.key !== 'cached_light_mask_normal') {
        this.cachedLightMaskImage.setTexture('cached_light_mask_normal');
      }
      const staticMargin = 160;
      const sLeft = cam.worldView.x - staticMargin;
      const sRight = cam.worldView.right + staticMargin;
      const sTop = cam.worldView.y - staticMargin;
      const sBot = cam.worldView.bottom + staticMargin;
      const basePools = GameScene.BASE_STATIC_LIGHT_POOLS;
      for (let i = 0; i < basePools.length; i++) {
        const pool = basePools[i];
        if (pool.x < sLeft || pool.x > sRight || pool.y < sTop || pool.y > sBot) continue;
        const pScreenX = (camCenterX + (pool.x - camWorldCenterX) * cam.zoom) * lightingScale;
        const pScreenY = (camCenterY + (pool.y - camWorldCenterY) * cam.zoom) * lightingScale;
        const pScale = ((pool.r * cam.zoom * 2.4) / 512) * lightingScale;
        this.cachedLightMaskImage.setScale(pScale);
        this.cachedLightMaskImage.setPosition(pScreenX, pScreenY);
        this.fogOfWarLayer.erase(this.cachedLightMaskImage);
      }
      if (campSys.isCampfireLit() && 860 >= sLeft && 860 <= sRight && 310 >= sTop && 310 <= sBot) {
        const lvl = campSys.getCampfireLevel();
        const cr = lvl >= 3 ? 145 : lvl === 2 ? 120 : 98;
        const pScreenX = (camCenterX + (860 - camWorldCenterX) * cam.zoom) * lightingScale;
        const pScreenY = (camCenterY + (310 - camWorldCenterY) * cam.zoom) * lightingScale;
        const pScale = ((cr * cam.zoom * 2.4) / 512) * lightingScale;
        this.cachedLightMaskImage.setScale(pScale);
        this.cachedLightMaskImage.setPosition(pScreenX, pScreenY);
        this.fogOfWarLayer.erase(this.cachedLightMaskImage);
      }

      if (this.plantedFlares.length > 0) {
        if (this.cachedLightMaskImage.texture.key !== 'cached_light_mask_normal') {
          this.cachedLightMaskImage.setTexture('cached_light_mask_normal');
        }
        // Kỹ thuật 2: Light Frustum Culling - Cắt tỉa nguồn sáng ngoài camera (Lề 120px)
        const cullingMargin = 120;
        const viewLeft = cam.worldView.x - cullingMargin;
        const viewRight = cam.worldView.right + cullingMargin;
        const viewTop = cam.worldView.y - cullingMargin;
        const viewBottom = cam.worldView.bottom + cullingMargin;

        for (const flare of this.plantedFlares) {
          if (
            flare.x + flare.radius < viewLeft ||
            flare.x - flare.radius > viewRight ||
            flare.y + flare.radius < viewTop ||
            flare.y - flare.radius > viewBottom
          ) {
            continue;
          }

          const fScreenX = (camCenterX + (flare.x - camWorldCenterX) * cam.zoom) * lightingScale;
          const fScreenY = (camCenterY + (flare.y - 18 - camWorldCenterY) * cam.zoom) * lightingScale;
          const flareScale = ((flare.radius * cam.zoom * 2.6) / 512) * lightingScale;
          this.cachedLightMaskImage.setScale(flareScale);
          this.cachedLightMaskImage.setPosition(fScreenX, fScreenY);
          this.fogOfWarLayer.erase(this.cachedLightMaskImage);
        }
      }
    }

    // V14-P8-01 & V152-07 (#15): Hiệu ứng ánh sáng đèn lồng hổ phách trầm ấm, nhịp thở nhẹ, dịu mắt
    if (isLanternLit && this.currentLanternRadius > LANTERN_RADIUS_DIM + 3) {
      const qSettings = GraphicsQualitySystem.getInstance().getSettings();
      // Nhịp thở nhẹ nhàng (breathing subtle pulsation)
      const breathing = (!isReducedMotion && isLightMotion && qSettings.enableAmberFlicker)
        ? (Math.sin(this.time.now * 0.0035) * 0.012 + Math.cos(this.time.now * 0.006) * 0.008)
        : 0;
      const glowFactor = (this.currentLanternRadius - LANTERN_RADIUS_DIM) / (LANTERN_RADIUS_NORMAL - LANTERN_RADIUS_DIM);
      // Giới hạn độ sáng trần dịu mắt maxAlpha <= 0.24, tan biến mượt mà, không lóa mặt đất (điều chế nhẹ bởi nhịp thở Tinh Thần)
      const glowAlpha = Math.max(0.06, Math.min(0.24, (0.20 + breathing) * glowFactor * sanityGlowMod));

      const targetGlowScale = (radius * 2.0) / 512;

      this.lanternGlowImage.setPosition(screenX, screenY);
      this.lanternGlowImage.setScale(targetGlowScale * (1 + breathing * 0.2));
      this.lanternGlowImage.setAlpha(glowAlpha);
      this.lanternGlowImage.setVisible(true);

      // C4-13-04 & C4-13-06: Quầng sáng ấm chuyển sắc mịn (radius * 0.82, radius * 0.50, radius * 0.24)
      if (this.isLanternGlowDrawn) {
        this.lanternGlowGfx.clear();
        this.isLanternGlowDrawn = false;
      }
    } else {
      if (this.lanternGlowImage && this.lanternGlowImage.visible) {
        this.lanternGlowImage.setVisible(false);
      }
      if (this.isLanternGlowDrawn) {
        this.lanternGlowGfx.clear();
        this.isLanternGlowDrawn = false;
      }
    }
  }

  /**
   * V1.5 (BƯỚC V15-27): Tối ưu hóa hiệu năng render bằng cơ chế Camera Frustum Culling
   * Tự động tạm ẩn hiển thị cho NPC, Quái vật và Đuốc cắm nằm ngoài khung nhìn Camera (biên an toàn 160px)
   * nhằm giữ tốc độ khung hình ổn định quanh mức 60 FPS.
   */
  private updateEntityCameraCulling(): void {
    const cam = this.cameras.main;
    if (!cam || !cam.worldView) return;

    const margin = 160;
    const viewLeft = cam.worldView.x - margin;
    const viewRight = cam.worldView.right + margin;
    const viewTop = cam.worldView.y - margin;
    const viewBottom = cam.worldView.bottom + margin;

    // 1. Tạm ẩn hiển thị NPC khi nằm ngoài khung nhìn camera (+160px)
    if (this.npcs && this.npcs.length > 0) {
      for (let i = 0; i < this.npcs.length; i++) {
        const npc = this.npcs[i];
        if (!npc) continue;
        const isInside = (
          npc.x >= viewLeft - 40 &&
          npc.x <= viewRight + 40 &&
          npc.y >= viewTop - 40 &&
          npc.y <= viewBottom + 40
        );
        if (npc.visible !== isInside) {
          npc.setVisible(isInside);
        }
      }
    }

    // 2. Tạm ẩn hiển thị The Listener nếu ở ngoài tầm nhìn và không trong trạng thái săn đuổi cận cảnh
    if (this.listenerMonster && this.listenerMonster.active) {
      const isChase = this.listenerMonster.ai?.state === 'CHASE';
      const isInside = (
        this.listenerMonster.x >= viewLeft - 60 &&
        this.listenerMonster.x <= viewRight + 60 &&
        this.listenerMonster.y >= viewTop - 60 &&
        this.listenerMonster.y <= viewBottom + 60
      );
      const shouldBeVisible = (isChase || isInside) && this.listenerMonster.shouldRenderDuringRetreat();
      if (this.listenerMonster.visible !== shouldBeVisible) {
        this.listenerMonster.setWorldVisibility(shouldBeVisible);
      }
    }

    // 3. Tạm ẩn hiển thị đồ họa Đuốc Nhựa Thông cắm ngoài khung nhìn
    if (this.plantedFlares && this.plantedFlares.length > 0) {
      for (let i = 0; i < this.plantedFlares.length; i++) {
        const flare = this.plantedFlares[i];
        const isInside = (
          flare.x + flare.radius >= viewLeft &&
          flare.x - flare.radius <= viewRight &&
          flare.y + flare.radius >= viewTop &&
          flare.y - flare.radius <= viewBottom
        );
        if (flare.torchGfx && flare.torchGfx.visible !== isInside) flare.torchGfx.setVisible(isInside);
        if (flare.flameGfx && flare.flameGfx.visible !== isInside) flare.flameGfx.setVisible(isInside);
        if (flare.glowGfx && flare.glowGfx.visible !== isInside) flare.glowGfx.setVisible(isInside);
      }
    }

    // 4. Tạm ẩn hiển thị & tạm dừng tween của node tài nguyên ngoài khung nhìn camera
    if (this.inventorySystem) {
      this.inventorySystem.updateCameraCulling(cam, margin);
    }
  }

  // ===========================================================================
  // V1.4 - P6: TRẬN CHIẾN ĐẤU TRÙM GIẢI ĐỐ — KẺ NUỐT TIẾNG CHUÔNG (MIRE WARDEN)
  // ===========================================================================

  /**
   * Kích hoạt trận đấu trùm Miếu Chuông / Mạch Rễ
   */
  private triggerCombatHitFeel(heavy: boolean): void {
    this.cameraSystem?.shake(heavy ? 80 : 42, heavy ? 0.0032 : 0.0014);
    if (heavy) {
      this.anims.globalTimeScale = 0.24;
      this.time.delayedCall(38, () => {
        if (this.sys?.isActive()) this.anims.globalTimeScale = 1;
      });
    }
  }

  private hitFromHeadlessWarden(hit:WardenHit):boolean {
    if(this.isGameplayInputLocked()||this.dialogueSystem.isActive||this.uiScene?.cinematicPilot?.isActive()||
       this.isTransitioning||this.player.isHurt()||this.player.isDead())return false;
    const theta=Math.atan2(this.player.y-hit.origin[1],this.player.x-hit.origin[0]);
    const parryable=hit.parryable!==false;
    const broken=Boolean(hit.guardBreak&&this.player.isParrying());
    const rangedMitigated=Boolean(!broken&&!parryable&&this.player.isParrying());
    if(!this.player.playHurt(Math.cos(theta)*132,Math.sin(theta)*132,hit.source,hit.guardBreak,parryable))return false;
    if(broken){
      this.audioManager.playArmorClank();
      this.uiScene?.showPopupMessage('Vỡ thế đỡ · Né khỏi vệt đỏ');
    } else if(rangedMitigated){
      this.audioManager.playArmorClank();
      this.createHitSpark(this.player.x,this.player.y);
      this.uiScene?.showPopupMessage('Đỡ phép · Không thể phản đòn tầm xa');
    }
    const finalHp=broken?10:rangedMitigated?Math.max(1,Math.round(hit.hp*RANGED_PARRY_DAMAGE_FACTOR)):hit.hp;
    const finalSanity=rangedMitigated?Math.max(1,Math.round(hit.sanity*RANGED_PARRY_SANITY_FACTOR)):hit.sanity;
    this.playerState.stats.health=Math.max(0,this.playerState.stats.health-finalHp);
    this.playerState.stats.composure=Math.max(5,this.playerState.stats.composure-finalSanity);
    this.cameraSystem.shake(rangedMitigated?105:190,rangedMitigated?.004:.009);
    if(this.playerState.stats.health<=0)this.triggerPlayerDeath('Ngã xuống tại phiên gác cổ…');
    return true;
  }

  private updateEncounterHealthHud(): void {
    if (!this.uiScene) return;
    const vigil=this.lastVigil?.hud();
    if(vigil){
      this.uiScene.updateBossHealth(vigil.name,vigil.hp,vigil.maxHp,vigil.phase,vigil.horse);
      return;
    }
    const warden = this.mireWardenBoss;
    const inRange = (boss: { x: number; y: number }) =>
      Math.hypot(boss.x - this.player.x, boss.y - this.player.y) <= 300;
    const mordric = this.wildlifeSystem.getHoodedKnight();
    const behemoth = this.wildlifeSystem.getShadowBehemoth();
    if (this.isBossFightActive && warden?.active) {
      this.uiScene.updateBossHealth('Kẻ Nuốt Tiếng Chuông', warden.bossHp, warden.maxBossHp);
    } else if (mordric?.active && !mordric.isDefeated && inRange(mordric)) {
      this.uiScene.updateBossHealth('Sir Mordric', mordric.currentHp, mordric.maxHp);
    } else if (behemoth?.active && !behemoth.isDefeated && inRange(behemoth)) {
      this.uiScene.updateBossHealth('Shadow Behemoth', behemoth.currentHp, behemoth.maxHp);
    } else {
      this.uiScene.updateBossHealth();
    }
  }

  private scheduleDeferredGameplayStreaming(): void {
    this.time.delayedCall(60, () => {
      if (!this.sys.isActive()) return;
      this.audioManager?.preloadGameplayCoreAudio();
      const queuedMaps = queueRemainingTiledWorldMaps(this);
      const queuedAtlases = queueDeferredBlackKnightAtlases(this);
      const queuedEnemies = queueDeferredEnemyAssets(this);
      if (!queuedMaps && !queuedAtlases && !queuedEnemies) {
        this.worldBuilder.syncLoadedTiledMaps();
        return;
      }
      const onComplete = () => {
        if (!this.sys.isActive()) return;
        applyDeferredAtlasNearestFilters(this);
        registerBlackKnightAnimations(this.anims);
        this.worldBuilder.syncLoadedTiledMaps();
      };
      this.load.once(Phaser.Loader.Events.COMPLETE, onComplete);
      this.events.once('shutdown', () => {
        this.load.off(Phaser.Loader.Events.COMPLETE, onComplete);
      });
      if (!this.load.isLoading()) {
        this.load.start();
      }
    });
  }

  private prefetchMireWardenAssets(): void {
    if (this.playerState.hasFlag('boss_mire_warden_defeated')) return;
    if (this.currentZoneId === 'silent_mire' || this.currentZoneId === 'ancient_rune_puzzle' || this.currentZoneId === 'broken_bell_shrine') {
      void loadMireWardenAssets(this);
    }
  }

  public triggerMireWardenBossEncounter(): void {
    if (this.isBossFightActive || this.playerState.hasFlag('boss_mire_warden_defeated')) {
      return;
    }

    if (!mireWardenAssetsReady(this)) {
      void loadMireWardenAssets(this).then(loaded => {
        if (!this.scene.isActive() || this.currentZoneId !== 'broken_bell_shrine') return;
        if (loaded) this.triggerMireWardenBossEncounter();
        else this.uiScene?.showPopupMessage('Không tải được hình ảnh Kẻ Nuốt Tiếng Chuông. Hãy thử tương tác lại.');
      });
      return;
    }

    this.isBossFightActive = true;
    this.audioManager.setBossAwakeningState(true);

    // 1. Checkpoint lưu an toàn tự động ngay trước trận đấu
    SaveManager.saveGame('TRƯỚC MIẾU CHUÔNG — ĐIỂM HỒI SINH AN TOÀN', 'broken_bell_shrine', 4120, 280);
    if (this.uiScene) {
      this.uiScene.showPopupMessage('💾 ĐÃ TỰ ĐỘNG LƯU ĐIỂM HỒI SINH AN TOÀN TRƯỚC MIẾU CHUÔNG!');
    }

    // 2. Dựng rào chắn rễ cây cổ thụ phong tỏa cổng phía Tây (4000..4025, 210..350)
    if (!this.bossArenaBarrier) {
      this.bossArenaBarrier = this.add.graphics();
      this.bossArenaBarrier.setDepth(1500);
      this.bossArenaBarrier.fillStyle(0x1a120c, 0.95);
      this.bossArenaBarrier.fillRect(3995, 210, 30, 140);
      this.bossArenaBarrier.lineStyle(2, 0x4a235a, 0.9);
      this.bossArenaBarrier.strokeRect(3995, 210, 30, 140);

      // Cành gai chằng chịt
      this.bossArenaBarrier.lineStyle(1.5, 0x2e1a2f, 0.8);
      this.bossArenaBarrier.lineBetween(3995, 210, 4025, 350);
      this.bossArenaBarrier.lineBetween(3995, 350, 4025, 210);
      this.bossArenaBarrier.lineBetween(3995, 280, 4025, 280);
    }

    // 3. Khởi tạo thực thể Boss Kẻ Nuốt Tiếng Chuông tại trung tâm tế đàn
    if (!this.mireWardenBoss) {
      this.mireWardenBoss = new BossMireWarden(this, 4500, 240);
    }
    this.mireWardenBoss.setDepth(Math.floor(this.mireWardenBoss.y + 20));
    this.mireWardenBoss.startBossFight();
    this.playerState.observeCreature('mire_warden');
    BossEncounterSystem.getInstance().initArena(this, this.mireWardenBoss as BossMireWarden);

    // V15-47: Kích hoạt áp lực sinh tồn trận Boss và reset bộ đếm cộng hưởng
    this.bossResonanceTimer = 0;
    this.bossContactCooldownTimer = 0;
    if (this.survivalSystem) {
      this.survivalSystem.setBossFightActive(true);
    }

    // V15-45: Lắng nghe kích hoạt đòn gầm sóng âm (Sonic Roar) từ Boss
    this.mireWardenBoss.removeAllListeners('boss_request_sonic_roar');
    this.mireWardenBoss.on('boss_request_sonic_roar', () => {
      this.handleBossSonicRoar();
    });

    // 4. V15-46: Khởi tạo 3 Trụ Cổ Ngữ Phong Ấn Mạch Rễ mở tự do cả 3 góc (Tây Bắc, Đông Bắc, Đông Nam)
    this.runePillarTargets.forEach(p => p.graphics?.destroy());
    this.runePillarTargets = [
      { id: 'pillar_nw', name: 'Rãnh Vang Cổ', x: 4350, y: 180, radius: 45, isLit: true, isShattered: false, hp: 30, maxHp: 30 },
      { id: 'pillar_ne', name: 'Đá Mạch Rễ', x: 4650, y: 180, radius: 45, isLit: true, isShattered: false, hp: 30, maxHp: 30 },
      { id: 'pillar_se', name: 'Bảo Hộ Chuông', x: 4680, y: 380, radius: 45, isLit: true, isShattered: false, hp: 30, maxHp: 30 }
    ];
    this.runePillarTargets.forEach(p => this.renderRunePillarGlow(p));

    // 5. Hiển thị Thanh Độ Ổn Định Phong Ấn trên HUD
    if (this.uiScene) {
      this.uiScene.showBossSealBar('PHONG ẤN MẠCH RỄ — KẺ NUỐT TIẾNG CHUÔNG', 0, 3);
    }

    // 6. Rung chuyển đất trời và âm thanh thức tỉnh
    this.cameraSystem.shake(1200, 0.02);
    this.audioManager.playListenerAlert();

    this.time.delayedCall(1200, () => {
      if (this.uiScene) {
        this.uiScene.showPopupMessage('⚠️ KẺ NUỐT TIẾNG CHUÔNG ĐÃ THỨC TỈNH! Nhấn [E] hoặc chém vũ khí phá hủy 3 Trụ Phong Ấn ở các góc!');
      }
    });
  }

  /**
   * Cập nhật logic trận đấu trùm theo từng frame
   */
  public updateMireWardenBossEncounter(time: number, delta: number): void {
    if (!this.isBossFightActive || !this.mireWardenBoss) return;

    this.mireWardenBoss.update(time, delta);

    if (this.bossContactCooldownTimer > 0) {
      this.bossContactCooldownTimer = Math.max(0, this.bossContactCooldownTimer - delta);
    }

    // Người chơi chạy nước rút ồn ào sẽ thu hút Boss
    if (this.player) {
      const pSpeed = Math.hypot(
        (this.player.body as Phaser.Physics.Arcade.Body)?.velocity.x || 0,
        (this.player.body as Phaser.Physics.Arcade.Body)?.velocity.y || 0
      );
      const distToBoss = Math.hypot(this.mireWardenBoss.x - this.player.x, this.mireWardenBoss.y - this.player.y);

      if (pSpeed > 130 && distToBoss < 260) {
        this.mireWardenBoss.hearSound(this.player.x, this.player.y, false);
      }

      // V15-47: Vùng cộng hưởng bóng tối (Dark Resonance Aura) của Boss bào mòn Bình Tâm
      if (this.mireWardenBoss.active && !this.mireWardenBoss.isStaggered && this.mireWardenBoss.currentState !== 'DEFEATED') {
        if (distToBoss <= this.mireWardenBoss.darkResonanceRadius) {
          this.bossResonanceTimer = (this.bossResonanceTimer || 0) + delta;
          if (this.bossResonanceTimer >= 1800) {
            this.bossResonanceTimer = 0;
            const drainComp = 20;
            this.playerState.stats.composure = Math.max(0, this.playerState.stats.composure - drainComp);
            this.cameraSystem.shake(280, 0.014);
            this.audioManager.playBronzeBellToll();
            this.mireWardenBoss.triggerDarkResonancePulse();
            this.player.setTint(0x9b59b6);
            this.time.delayedCall(220, () => {
              if (this.player) this.player.clearTint();
            });
            if (this.uiScene) {
              this.uiScene.showPopupMessage('⚠️ VÙNG CỘNG HƯỞNG BÓNG TỐI! Kẻ Nuốt Tiếng Chuông bào mòn tinh thần (-20 Bình Tâm)!');
            }
          }
        } else {
          this.bossResonanceTimer = Math.max(0, (this.bossResonanceTimer || 0) - delta * 0.6);
        }
      }

      // Ngăn người chơi trốn thoát qua cổng rào chắn rễ cây
      if (this.bossArenaBarrier && this.player.x < 4040) {
        this.player.x = 4045;
        if (this.uiScene) {
          this.uiScene.showPopupMessage('⚠️ Mạch rễ cổ thụ phong tỏa lối thoát! Phải hoàn tất phong ấn!');
        }
      }
    }

    // Kiểm tra va chạm khi Boss đang lao húc (CHARGING)
    if (this.mireWardenBoss.currentState === 'CHARGING') {
      for (const pillar of this.runePillarTargets) {
        if (pillar.isLit && !pillar.isShattered) {
          const dist = Math.hypot(this.mireWardenBoss.x - pillar.x, this.mireWardenBoss.y - pillar.y);
          if (dist <= 65) {
            // V15-45: Boss húc vỡ Trụ Cổ Ngữ phát sáng -> phá giải trụ và làm choáng Boss
            this.handleShatterRunePillar(pillar);
            break;
          }
        }
      }

      // V15-45 & V15-47: Va chạm trúng người chơi khi Boss lao húc -> Đẩy lùi, gây sát thương
      if (this.player) {
        const distP = Math.hypot(this.mireWardenBoss.x - this.player.x, this.mireWardenBoss.y - this.player.y);
        if (distP <= 65 && !this.mireWardenBoss.isStaggered && this.canTakeEncounterDamage()) {
          const isCompZero = this.playerState.stats.composure <= 0;
          if (isCompZero) {
            // V15-47: Bình Tâm chạm 0 -> Lớp bảo vệ tinh thần sụp đổ hoàn toàn: Boss xé toạc Sinh Lực!
            const dmg = 35;
            this.playerState.stats.health = Math.max(0, this.playerState.stats.health - dmg);
            this.playerState.stats.stamina = Math.max(0, this.playerState.stats.stamina - 30);
            this.cameraSystem.shake(520, 0.032);
            this.cameraSystem.flash(300, 255, 0, 0);
            if (this.uiScene) {
              this.uiScene.triggerRedDangerVignetteFlash();
              this.uiScene.showPopupMessage('🚨 CẢNH BÁO: Tinh thần sụp đổ! Đòn đánh của Boss đang xé toạc Sinh Lực!');
            }
            this.audioManager.playHurt();
            this.audioManager.playListenerAlert();
            this.audioManager.setHeartbeatActive(true, 380);
          } else {
            // Bình Tâm > 0: Sát thương thường + trừ Bình Tâm
            this.playerState.stats.health = Math.max(0, this.playerState.stats.health - 18);
            this.playerState.stats.stamina = Math.max(0, this.playerState.stats.stamina - 20);
            this.playerState.stats.composure = Math.max(0, this.playerState.stats.composure - 20);
            this.cameraSystem.shake(360, 0.022);
            this.cameraSystem.flash(200, 220, 0, 0); // Nháy đỏ toàn màn hình
            this.audioManager.playHurt();
            this.audioManager.playBronzeBellToll();
            if (this.uiScene) {
              this.uiScene.showPopupMessage('⚠️ CÚ TÔNG DỮ DỘI TỪ KẺ NUỐT TIẾNG CHUÔNG! (-18 HP, -20 Bình Tâm)');
            }
          }

          // Nháy đỏ trên thân nhân vật người chơi
          this.player.setTint(0xff3333);
          this.time.delayedCall(220, () => {
            if (this.player) this.player.clearTint();
          });

          // Đẩy lùi mạnh mẽ theo vật lý Arcade
          const angle = Math.atan2(this.player.y - this.mireWardenBoss.y, this.player.x - this.mireWardenBoss.x);
          const pBody = this.player.body as Phaser.Physics.Arcade.Body;
          if (pBody) {
            pBody.setVelocity(Math.cos(angle) * 360, Math.sin(angle) * 360);
          }
          this.player.x += Math.cos(angle) * 40;
          this.player.y += Math.sin(angle) * 40;

          if (typeof (this.player as any).playHurt === 'function') {
            (this.player as any).playHurt();
          }

          // V15-42: Kiểm tra tử trận tức thì trong phòng Boss khi Sinh Lực chạm 0/100
          if (this.playerState.stats.health <= 0) {
            this.triggerPlayerDeath('Gục ngã trước cú lao húc cuồng nộ của Kẻ Nuốt Tiếng Chuông...');
            return;
          }
        }
      }
    }

    // V15-47: Va chạm trực tiếp với thân Boss khi không trong trạng thái lao húc (STALK / INVESTIGATING / ENSHROUDED)
    if (this.player && this.mireWardenBoss.currentState !== 'CHARGING' && !this.mireWardenBoss.isStaggered && this.mireWardenBoss.currentState !== 'DEFEATED') {
      const distContact = Math.hypot(this.mireWardenBoss.x - this.player.x, this.mireWardenBoss.y - this.player.y);
      if (distContact <= 54 && (this.bossContactCooldownTimer || 0) <= 0) {
        this.bossContactCooldownTimer = 1000;
        const isCompZero = this.playerState.stats.composure <= 0;
        if (isCompZero) {
          const dmg = 30;
          this.playerState.stats.health = Math.max(0, this.playerState.stats.health - dmg);
          this.cameraSystem.shake(500, 0.03);
          this.cameraSystem.flash(280, 255, 0, 0);
          if (this.uiScene) {
            this.uiScene.triggerRedDangerVignetteFlash();
            this.uiScene.showPopupMessage('🚨 CẢNH BÁO: Tinh thần sụp đổ! Đòn đánh của Boss đang xé toạc Sinh Lực!');
          }
          this.audioManager.playHurt();
          this.audioManager.playListenerAlert();
          this.audioManager.setHeartbeatActive(true, 380);
        } else {
          this.playerState.stats.health = Math.max(0, this.playerState.stats.health - 8);
          this.playerState.stats.composure = Math.max(0, this.playerState.stats.composure - 15);
          this.cameraSystem.shake(220, 0.012);
          this.audioManager.playHurt();
          this.audioManager.playBronzeBellToll();
          if (this.uiScene) {
            this.uiScene.showPopupMessage('⚠️ Móng vuốt bóng tối của Boss sượt qua! (-8 HP, -15 Bình Tâm)');
          }
        }

        const angle = Math.atan2(this.player.y - this.mireWardenBoss.y, this.player.x - this.mireWardenBoss.x);
        const pBody = this.player.body as Phaser.Physics.Arcade.Body;
        if (pBody) {
          pBody.setVelocity(Math.cos(angle) * 320, Math.sin(angle) * 320);
        }
        this.player.x += Math.cos(angle) * 32;
        this.player.y += Math.sin(angle) * 32;

        this.player.setTint(0xff3333);
        this.time.delayedCall(220, () => {
          if (this.player) this.player.clearTint();
        });

        if (typeof (this.player as any).playHurt === 'function') {
          (this.player as any).playHurt();
        }

        if (this.playerState.stats.health <= 0) {
          this.triggerPlayerDeath('Gục ngã khi tinh thần sụp đổ trước móng vuốt của Kẻ Nuốt Tiếng Chuông...');
          return;
        }
      }
    }
  }

  /**
   * V15-46: Xử lý phá giải Trụ Phong Ấn Mạch Rễ (phá tự do cả 3 trụ bằng phím [E], chém vũ khí hoặc Boss húc)
   */
  public handleShatterRunePillar(pillar: RunePillarTarget): void {
    if (pillar.isShattered || !this.mireWardenBoss) return;

    pillar.hp = 0;
    pillar.isLit = false;
    pillar.isShattered = true;
    if (pillar.graphics) {
      pillar.graphics.clear();
      // Vẽ hiệu ứng mảnh vỡ nứt màu đá xám tro
      pillar.graphics.fillStyle(0x1a252c, 0.85);
      pillar.graphics.fillCircle(pillar.x, pillar.y, 24);
      pillar.graphics.lineStyle(1.5, 0x5a6268, 0.7);
      pillar.graphics.strokeCircle(pillar.x, pillar.y, 24);
    }

    this.createHitSpark(pillar.x, pillar.y);
    this.cameraSystem.shake(700, 0.022);
    this.audioManager.playBronzeBellToll();

    // Làm choáng Boss ngay lập tức 3.5s
    this.mireWardenBoss.stagger();

    // Đếm số trụ đã bị phá hủy
    const shatteredCount = this.runePillarTargets.filter(p => p.isShattered).length;
    if (this.uiScene) {
      this.uiScene.updateBossSealBar(shatteredCount, 3);
    }

    if (shatteredCount < 3) {
      if (this.uiScene) {
        this.uiScene.showPopupMessage(`💥 ĐÃ PHÁ HỦY ${pillar.name} (${shatteredCount}/3)! Kẻ Nuốt Tiếng Chuông bị CHOÁNG 3.5s!`);
      }
    } else {
      // V15-46: Cả 3 trụ đã bị phá hủy hoàn toàn -> Làm khiên Boss vỡ tan vĩnh viễn!
      this.mireWardenBoss.breakShield();
      this.cameraSystem.shake(1200, 0.025);
      this.cameraSystem.flash(800, 0, 210, 211);
      this.audioManager.playBronzeBellToll();
      if (this.uiScene) {
        this.uiScene.showPopupMessage('⚡ Phong ấn đã vỡ! Hãy tấn công kết liễu Boss hoặc khảo sát Chuông Cổ!');
      }
    }
  }

  /**
   * V15-45: Xử lý đòn gầm sóng âm (Sonic Roar) từ Boss
   */
  private handleBossSonicRoar(): void {
    if (!this.mireWardenBoss || !this.isBossFightActive) return;

    this.audioManager.playBehemothRoar();
    this.cameraSystem.shake(500, 0.015);

    this.mireWardenBoss.triggerSonicRoar(() => {
      if (!this.player || !this.mireWardenBoss) return;
      const dist = Math.hypot(this.player.x - this.mireWardenBoss.x, this.player.y - this.mireWardenBoss.y);
      if (dist <= 155 && this.canTakeEncounterDamage()) {
        const isRolling = typeof this.player.isRolling === 'function' ? this.player.isRolling() : Boolean((this.player as any).isRolling);
        if (!isRolling) {
          const isCompZero = this.playerState.stats.composure <= 0;
          if (isCompZero) {
            // V15-47: Bình Tâm chạm 0 -> Đòn sóng âm xé toạc Sinh Lực!
            const dmg = 32;
            this.playerState.stats.health = Math.max(0, this.playerState.stats.health - dmg);
            this.cameraSystem.shake(520, 0.032);
            this.cameraSystem.flash(300, 255, 0, 0);
            if (this.uiScene) {
              this.uiScene.triggerRedDangerVignetteFlash();
              this.uiScene.showPopupMessage('🚨 CẢNH BÁO: Tinh thần sụp đổ! Đòn đánh của Boss đang xé toạc Sinh Lực!');
            }
            this.audioManager.playHurt();
            this.audioManager.playListenerAlert();
            this.audioManager.setHeartbeatActive(true, 380);
          } else {
            // V15-47: Sóng Chuông Trầm (Sonic Dread Pulse) trừ trực tiếp 20 Bình Tâm và 12 Sinh Lực
            this.playerState.stats.health = Math.max(0, this.playerState.stats.health - 12);
            if (!EquipmentSystem.getInstance().hasBossPanicImmunity()) {
              this.playerState.stats.composure = Math.max(0, this.playerState.stats.composure - 20);
            }
            this.cameraSystem.shake(450, 0.018);
            this.cameraSystem.flash(200, 180, 0, 50);
            this.audioManager.playBronzeBellToll();
            this.audioManager.playHurt();
            if (this.uiScene) {
              this.uiScene.showPopupMessage('⚠️ SÓNG CHUÔNG TRẦM TỪ KẺ NUỐT TIẾNG CHUÔNG! (-20 Bình Tâm, -12 HP) [SPACE] Lăn né!');
            }
          }

          this.player.setTint(0xff3333);
          this.time.delayedCall(220, () => {
            if (this.player) this.player.clearTint();
          });

          // Đẩy lùi nhẹ người chơi ra xa tâm sóng âm
          const angle = Math.atan2(this.player.y - this.mireWardenBoss.y, this.player.x - this.mireWardenBoss.x);
          const pBody = this.player.body as Phaser.Physics.Arcade.Body;
          if (pBody) {
            pBody.setVelocity(Math.cos(angle) * 260, Math.sin(angle) * 260);
          }

          if (typeof (this.player as any).playHurt === 'function') {
            (this.player as any).playHurt();
          }

          if (this.playerState.stats.health <= 0) {
            this.triggerPlayerDeath('Gục ngã trước làn sóng âm rền vang chấn động của Kẻ Nuốt Tiếng Chuông...');
          }
        }
      }
    });
  }

  /**
   * Vẽ quầng sáng rực rỡ quanh Trụ Cổ Ngữ kích hoạt
   */
  public renderRunePillarGlow(pillar: RunePillarTarget): void {
    if (!pillar.graphics) {
      pillar.graphics = this.add.graphics();
      pillar.graphics.setDepth(pillar.y - 10);
    }
    pillar.graphics.clear();
    if (!pillar.isLit || pillar.isShattered) return;

    pillar.graphics.fillStyle(0x00d2d3, 0.24);
    pillar.graphics.fillCircle(pillar.x, pillar.y, 54);
    pillar.graphics.lineStyle(2.5, 0x00d2d3, 0.95);
    pillar.graphics.strokeCircle(pillar.x, pillar.y, 54);
    pillar.graphics.lineStyle(1.8, 0xd4af37, 1);
    pillar.graphics.strokeCircle(pillar.x, pillar.y, 30);
  }

  /**
   * Người chơi nhấn [E] hoặc tấn công vũ khí khi Boss đang bị choáng
   */
  public handleBossSealInteraction(): void {
    if (!this.isBossFightActive || !this.mireWardenBoss || !this.mireWardenBoss.isStaggered) {
      return;
    }

    const newProgress = this.mireWardenBoss.applySeal();
    if (this.uiScene) {
      this.uiScene.updateBossSealBar(newProgress, 3);
    }
    this.audioManager.playBronzeBellToll();
    this.cameraSystem.flash(500, 0, 210, 211);

    if (newProgress === 1) {
      // Mở khóa Trụ Đông Bắc
      const nePillar = this.runePillarTargets.find(p => p.id === 'pillar_ne');
      if (nePillar) {
        nePillar.isLit = true;
        this.renderRunePillarGlow(nePillar);
      }
      if (this.uiScene) {
        this.uiScene.showPopupMessage('✨ ĐÃ PHONG ẤN NẤC 1 [ᚱ ANH NĂNG CỔ]! Trụ Cổ Ngữ Đông Bắc đã bừng sáng!');
      }
    } else if (newProgress === 2) {
      const sPillar = this.runePillarTargets.find(p => p.id === 'pillar_s');
      if (sPillar) {
        sPillar.isLit = true;
        this.renderRunePillarGlow(sPillar);
      }
      this.startMireWardenPhase2();
    } else if (newProgress >= 3) {
      this.finishMireWardenDefeat();
    }
  }

  /**
   * Kích hoạt Pha 2 — Bóng Tối & Thắp Sáng Lại
   */
  public startMireWardenPhase2(): void {
    if (this.uiScene) {
      this.uiScene.showPopupMessage('⚠️ PHA 2: BÓNG TỐI & SƯƠNG ĐẶC! Dùng Đèn Lồng [F] hoặc Đuốc thắp sáng lại 3 Đài Cổ Ngữ!');
    }
    this.cameraSystem.shake(1000, 0.02);

    // Màn sương dày đặc bao trùm
    if (this.veilSystem) {
      this.veilSystem.triggerZoneTransitionMist(800);
    }

    // Triệu hồi 2 ảo ảnh The Echo
    this.bossArenaEchoes.forEach(e => e.destroy());
    const echo1 = new TheEcho(this, {
      id: 'boss_echo_1',
      x: 4320,
      y: 260,
      message: '...tiếng chuông... đã bị nuốt chửng...'
    });
    const echo2 = new TheEcho(this, {
      id: 'boss_echo_2',
      x: 4680,
      y: 260,
      message: '...sương mù... không có lối thoát...'
    });
    this.bossArenaEchoes = [echo1, echo2];

    // Dựng 3 Đài Cổ Ngữ bị dập tắt (Tây, Nam, Đông)
    this.brazierTargets.forEach(b => b.graphics?.destroy());
    this.brazierTargets = [
      { id: 'brazier_w', x: 4280, y: 310, isLit: false },
      { id: 'brazier_s', x: 4500, y: 390, isLit: false },
      { id: 'brazier_e', x: 4720, y: 310, isLit: false }
    ];

    for (const b of this.brazierTargets) {
      b.graphics = this.add.graphics();
      b.graphics.setDepth(b.y - 10);
      b.graphics.fillStyle(0x1a1512, 0.95);
      b.graphics.fillCircle(b.x, b.y, 16);
      b.graphics.lineStyle(1.5, 0x4a3c22, 0.8);
      b.graphics.strokeCircle(b.x, b.y, 16);
    }
  }

  /**
   * Vẽ ngọn lửa bừng sáng trên Đài Cổ Ngữ
   */
  public renderBrazierFlame(brazier: BrazierTarget): void {
    if (!brazier.graphics) return;
    brazier.graphics.clear();
    brazier.graphics.fillStyle(0x1a1512, 0.95);
    brazier.graphics.fillCircle(brazier.x, brazier.y, 16);
    brazier.graphics.lineStyle(1.5, 0xd4af37, 0.9);
    brazier.graphics.strokeCircle(brazier.x, brazier.y, 16);

    // Ngọn lửa hổ phách ấm áp
    brazier.graphics.fillStyle(0xe67e22, 0.95);
    brazier.graphics.fillCircle(brazier.x, brazier.y - 6, 10);
    brazier.graphics.fillStyle(0xf1c40f, 1);
    brazier.graphics.fillCircle(brazier.x, brazier.y - 8, 6);

    // Hào quang tỏa sáng
    brazier.graphics.fillStyle(0xf39c12, 0.25);
    brazier.graphics.fillCircle(brazier.x, brazier.y - 6, 40);
  }

  /**
   * Người chơi thắp sáng lại Đài Cổ Ngữ bằng Đèn Lồng [F] hoặc Đuốc
   */
  public handleRelightBrazier(brazier: BrazierTarget): void {
    if (brazier.isLit) return;
    if (!this.playerState.stats.isLanternOn) {
      if (this.uiScene) {
        this.uiScene.showPopupMessage('⚠️ Cần bật Hào Quang Sáng [F] hoặc dùng Đuốc Nhựa Thông để thắp sáng đài lửa!');
      }
      return;
    }

    brazier.isLit = true;
    this.renderBrazierFlame(brazier);
    this.audioManager.playInteract();
    this.cameraSystem.shake(150, 0.005);

    const litCount = this.brazierTargets.filter(b => b.isLit).length;
    if (litCount < 3) {
      if (this.uiScene) {
        this.uiScene.showPopupMessage(`🔥 Đã thắp sáng Đài Cổ Ngữ (${litCount}/3)!`);
      }
    } else {
      // Đã thắp đủ 3 đài -> Hóa giải ảo ảnh, làm mù Boss và chiếu rọi Tế Đàn Trung Tâm
      this.bossArenaEchoes.forEach(e => {
        this.tweens.add({
          targets: e,
          alpha: 0,
          duration: 400,
          onComplete: () => e.destroy()
        });
      });
      this.bossArenaEchoes = [];

      this.audioManager.playBronzeBellToll();
      this.cameraSystem.flash(600, 241, 196, 15);

      if (this.mireWardenBoss) {
        this.mireWardenBoss.x = 4500;
        this.mireWardenBoss.y = 250;
        this.mireWardenBoss.stagger();
      }

      if (this.uiScene) {
        this.uiScene.showPopupMessage('🌟 TẾ ĐÀN MẠCH RỄ ĐÃ BỪNG SÁNG! Hãy tiến lại Bệ Thờ Trung Tâm hoàn tất khóa ấn tối hậu!');
      }
    }
  }

  /**
   * Khóa nấc phong ấn thứ 3 tối hậu
   */
  public handleBossFinalSeal(): void {
    if (!this.isBossFightActive || !this.mireWardenBoss) return;

    const finalProgress = this.mireWardenBoss.applySeal();
    if (this.uiScene) {
      this.uiScene.updateBossSealBar(finalProgress, 3);
    }
    if (finalProgress >= this.mireWardenBoss.maxSealProgress) {
      this.finishMireWardenDefeat();
    }
  }

  /**
   * Kết thúc nghi thức phong ấn và trao phần thưởng di vật cốt truyện
   */
  public finishMireWardenDefeat(): void {
    if (!this.isBossFightActive || !BossEncounterSystem.getInstance().completeEncounter()) return;
    this.isBossFightActive = false;
    this.audioManager.setBossAwakeningState(false);
    this.audioManager.setHeartbeatActive(false);
    if (this.survivalSystem) {
      this.survivalSystem.setBossFightActive(false);
    }

    // Dọn dẹp rào chắn và các đối tượng tạm thời
    if (this.bossArenaBarrier) {
      this.bossArenaBarrier.destroy();
      this.bossArenaBarrier = null;
    }
    this.bossArenaEchoes.forEach(e => e.destroy());
    this.bossArenaEchoes = [];
    this.runePillarTargets.forEach(p => p.graphics?.destroy());
    this.brazierTargets.forEach(b => b.graphics?.destroy());

    this.audioManager.playBronzeBellToll();
    this.cameraSystem.flash(1500, 255, 240, 200);

    // Lưu checkpoint an toàn vĩnh viễn
    SaveManager.saveGame('CHIẾN THẮNG MIẾU CHUÔNG — PHONG ẤN HOÀN TẤT', 'broken_bell_shrine', 4500, 260);

    this.time.delayedCall(1500, () => {
      if (this.uiScene) {
        this.uiScene.hideBossSealBar();
      }
    });

    if (this.uiScene) {
      this.uiScene.showPopupMessage('✨ PHONG ẤN HOÀN TẤT! Kẻ Nuốt Tiếng Chuông đã yên nghỉ. Bạn nhận được [Trái Tim Mạch Rễ Cổ] — Hãy nhấn [E] tại Bệ Thờ Miếu Chuông để thu hồi [Lưỡi Chuông Đồng]!');
    }
  }

  private promoteToMemoryStage3(): boolean {
    const prevStage = this.playerState.memoryAwakeningStage;
    this.playerState.setMemoryAwakeningStage(3);
    const advanced = prevStage < 3 && this.playerState.memoryAwakeningStage >= 3;
    if (advanced) {
      this.audioManager.playWorldInteractSFX('bell');
      this.events.emit('memory_awakening_stage_changed', 3);
      this.events.emit('memory_awakening_completed');
    }
    this.uiScene?.redrawStats();
    return advanced;
  }

  public getCurrentZoneId(): ZoneId {
    return this.currentZoneId;
  }

  public getLastSurvivalComposureSource(): string {
    return this.survivalSystem.getLastComposureSource();
  }

  public getPlayerState(): PlayerState {
    return this.playerState;
  }

  public getMapPlayerPosition(): { x: number; y: number } | undefined {
    return this.player?.getFootPosition();
  }

  public getRunningState() {
    return this.player?.getRunningState() ?? 'normal';
  }
}
