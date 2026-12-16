import { mountSkillStrip } from '../ui/SkillStrip';
import { SkillTreeModal } from '../ui/SkillTreeModal';
import { isVillageSanctuary } from '../world/ZoneSafety';
import * as Phaser from 'phaser';
import { BALANCE_CONFIG } from '../config/BalanceConfig';
import { PlayerState } from '../state/PlayerState';
import { ZoneAtmosphere, ZoneData, TransitionZone } from '../types';
import { HDTextHelper } from '../utils/HDTextHelper';
import { focusGameCanvasSafely } from '../utils/focusHelper';
import { IDialogueView } from '../systems/DialogueSystem';
import { CraftingModal } from '../ui/CraftingModal';
import { JournalModal } from '../ui/JournalModal';
import { PauseModal } from '../ui/PauseModal';
import { GameOverModal } from '../ui/GameOverModal';
import { SubmitScoreParams } from '../services/LeaderboardService';
import { StorageChestModal } from '../ui/StorageChestModal';
import { CampfireModal } from '../ui/CampfireModal';
import { CauldronModal } from '../ui/CauldronModal';
import { EquipmentModal } from '../ui/EquipmentModal';
import { MiniMapWidget } from '../ui/MiniMapWidget';
import { ParchmentWorldMapModal } from '../ui/ParchmentWorldMapModal';
import { TornPageModal } from '../ui/TornPageModal';
import { TornPageEntry } from '../data/tornPagesData';
import { AudioManager } from '../audio/AudioManager';
import { HUDIconGenerator, HUD_ICON_WOOD, SKILL_ICON_ROOT_OATH } from '../utils/HUDIconGenerator';
import { TimePhase, TIME_CONFIG } from '../config/TimeConfig';
import itemsData from '../data/items.json';
import { EquipmentSystem } from '../systems/EquipmentSystem';
import { EquipmentSlot } from '../types';
import { ItemTooltipHelper } from '../ui/ItemTooltipHelper';
import { ItemIconHelper } from '../utils/ItemIconHelper';
import { QuickCraftSidebar } from '../ui/QuickCraftSidebar';
import { CampSanctuarySystem } from '../systems/CampSanctuarySystem';
import { QuestSystem } from '../systems/QuestSystem';
import { SettingsManager } from '../systems/SettingsManager';
import {
  GOTHIC_COLORS,
  GOTHIC_TEXT,
  drawGothicPanel,
  drawSlantedGothicBar,
  isReducedMotionEnabled
} from '../ui/GothicTheme';
import { CinematicDialoguePlayer, type CinematicDialogueConfig } from '../ui/CinematicDialoguePlayer';
import { lerpColor } from '../systems/TimeSystem';
import type { GameScene } from './GameScene';
import { BlackKnightPlayer } from '../entities/BlackKnightPlayer';

const RUNNING_LABELS = {
  normal: { text: 'Bình thường', color: '#C8CFC2' },
  sprinting: { text: 'Đang chạy', color: '#E8DFC8' },
  low_stamina: { text: 'Sắp hụt sức', color: '#feca57' },
  exhausted: { text: 'Hồi sức', color: '#ff9f75' },
} as const;

export interface QuickSlotRef {
  id: string;
  key: string;
  bg: Phaser.GameObjects.Image | Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  x: number;
}

export class UIScene extends Phaser.Scene implements IDialogueView {
  private playerState!: PlayerState;
  private hudVisible = true;

  // Khung chân dung hình thoi Gothic & lớp hào quang nguy hiểm (HW-UI-HUD-01)
  private statCardBg!: Phaser.GameObjects.Image;
  private statCardSprite?: Phaser.GameObjects.Image;
  private statCrestImg?: Phaser.GameObjects.Image;
  private statDayBadgeText?: Phaser.GameObjects.Text;
  private statDiamondDangerGfx?: Phaser.GameObjects.Graphics;
  private activeBuffBadgeText?: Phaser.GameObjects.Text;
  private lastRenderedDayBadge: number = -1;
  private trailHealthHoldMs: number = 0;
  private lastHealthRatioForHold: number = 1;

  // Tiêu đề nhân vật góc trên trái
  private playerNameText!: Phaser.GameObjects.Text;

  // Đồ họa 4 thanh chỉ số pixel và nhãn số lượng
  private statBarsGraphics!: Phaser.GameObjects.Graphics;
  private statIconImages: Phaser.GameObjects.Image[] = [];
  private healthValText!: Phaser.GameObjects.Text;
  private staminaValText!: Phaser.GameObjects.Text;
  private runningStateText!: Phaser.GameObjects.Text;
  private oilValText!: Phaser.GameObjects.Text;
  private composureValText!: Phaser.GameObjects.Text;
  private lanternStatusBg!: Phaser.GameObjects.Image;
  private lanternStatusText!: Phaser.GameObjects.Text;

  // Banner phân khu
  private zoneBannerContainer!: Phaser.GameObjects.Container;
  private zoneBannerBg!: Phaser.GameObjects.Graphics;
  private zoneTitleText!: Phaser.GameObjects.Text;
  private zoneSubtitleText!: Phaser.GameObjects.Text;
  // C4-13-19 & BUG-028: Bộ đệm thời gian chống nháy banner phân khu và hàng chờ chuyển vùng
  private lastBannerShownTime: number = 0;
  private lastBannerZoneTitle: string = '';
  private zoneBannerTween?: Phaser.Tweens.Tween;
  private pendingBannerTimer?: Phaser.Time.TimerEvent;

  // Bảng nhiệm vụ góc trên phải
  private questBg!: Phaser.GameObjects.Image;
  private questBgSprite?: Phaser.GameObjects.Image;
  private questHeaderText!: Phaser.GameObjects.Text;
  private questTitleText!: Phaser.GameObjects.Text;
  private questDividerImg?: Phaser.GameObjects.Image;
  private questTrackerText!: Phaser.GameObjects.Text;
  private questDirectionText?: Phaser.GameObjects.Text;
  private lastQuestDirectionHint: string = '';

  // V1.4: Widget Thời gian & Chu kỳ Ngày / Đêm thế giới
  private timeWidgetBg!: Phaser.GameObjects.Image;
  private timeClockDialImg?: Phaser.GameObjects.Image;
  private timeClockGfx!: Phaser.GameObjects.Graphics; // V14-P8-02: Mặt đồng hồ tròn 3 múi màu
  private timeIconText!: Phaser.GameObjects.Text;
  private timeDayText!: Phaser.GameObjects.Text;
  private timePhaseText!: Phaser.GameObjects.Text;
  private timeTimerText!: Phaser.GameObjects.Text;
  private timeProgressBar!: Phaser.GameObjects.Graphics;
  private quickActionButtonsContainer!: Phaser.GameObjects.Container; // V14-P8-02: Cụm nút nhanh góc dưới trái
  private lastRenderedPhase: string = '';
  private lastRenderedDay: number = -1;
  private lastRenderedTimeSec: number = -1;

  // V1.4: 2 Huy hiệu trạng thái phụ (Moisture & Temperature Badges)
  private moistureBadgeBg!: Phaser.GameObjects.Image;
  private moistureBadgeText!: Phaser.GameObjects.Text;
  private temperatureBadgeBg!: Phaser.GameObjects.Image;
  private temperatureBadgeText!: Phaser.GameObjects.Text;

  // V15-29: Thông báo Debug góc màn hình
  private debugToastContainer?: Phaser.GameObjects.Container;
  private debugToastBg?: Phaser.GameObjects.Graphics;
  private debugToastText?: Phaser.GameObjects.Text;
  private debugToastTween?: Phaser.Tweens.Tween;
  public cinematicPilot?: CinematicDialoguePlayer;
  private lastRenderedMoisture: number = -1;
  private lastRenderedTemperature: number = -1;

  // Thanh vật phẩm nhanh (Quick Slot)
  private quickSlotContainer!: Phaser.GameObjects.Container;
  private quickSlotRefs: QuickSlotRef[] = [];
  public selectedQuickSlotIndex: number = 0;
  private slotHighlightImg?: Phaser.GameObjects.Image;
  public poulticeCountBadge?: Phaser.GameObjects.Graphics;
  public poulticeCountText?: Phaser.GameObjects.Text;
  public oilCountBadge?: Phaser.GameObjects.Graphics;
  public oilCountText?: Phaser.GameObjects.Text;
  public lureCountBadge?: Phaser.GameObjects.Graphics;
  public lureCountText?: Phaser.GameObjects.Text;
  public emergencyCountBadge?: Phaser.GameObjects.Graphics;
  public emergencyCountText?: Phaser.GameObjects.Text;
  public lastEmergencyCount: number = -1;
  public lastEmergencyTime: number = 0;

  // V15-50: Quản lý 8 ô Túi Đồ & 4 ô Trang Bị ở đáy màn hình (Don't Starve Style)
  private inventorySlotData: Array<{ itemId: string | null; count: number }> = [];
  private inventorySlotGfx: Phaser.GameObjects.Image[] = [];
  private inventorySlotBaseImages: Phaser.GameObjects.Image[] = [];
  private inventorySlotIcons: Phaser.GameObjects.Text[] = [];
  private inventorySlotImages: Phaser.GameObjects.Image[] = [];
  private inventorySlotCounts: Phaser.GameObjects.Text[] = [];
  private inventorySlotKeyTexts: Phaser.GameObjects.Text[] = [];
  private inventorySlotZones: Phaser.GameObjects.Zone[] = [];

  private equipmentSlotGfx: Record<string, Phaser.GameObjects.Image> = {};
  private equipmentSlotBaseImages: Record<string, Phaser.GameObjects.Image> = {};
  private equipmentSlotDefaultIcons: Record<string, Phaser.GameObjects.Image> = {};
  private equipmentSlotIcons: Record<string, Phaser.GameObjects.Text> = {};
  private equipmentSlotZones: Record<string, Phaser.GameObjects.Zone> = {};

  // V15-50: Taskbar Biểu Tượng Dọc mép trái màn hình
  public verticalTaskbarContainer!: Phaser.GameObjects.Container;
  private verticalTaskbarBg!: Phaser.GameObjects.Image;
  private taskbarButtonGfx: Phaser.GameObjects.Image[] = [];
  private taskbarButtonsData: Array<{ id: string; g: Phaser.GameObjects.Image; btnY: number; btnSize: number; title: string; shortcut: string; desc: string }> = [];
  private taskbarLanternGlow?: Phaser.GameObjects.Image;
  private taskbarLanternIcon?: Phaser.GameObjects.Text;
  private taskbarTooltipContainer?: Phaser.GameObjects.Container;
  private bottomTooltipContainer?: Phaser.GameObjects.Container;
  // V15-50A: Thanh Ghim Nhanh Dọc (Pinned Pages Quick Craft Sidebar)
  public quickCraftSidebar?: QuickCraftSidebar;

  // Thu gọn / Mở rộng bảng nhiệm vụ góc trên phải (V15-24)
  public isQuestCollapsed: boolean = false;
  private questToggleBtn?: Phaser.GameObjects.Text;
  private questToggleZone?: Phaser.GameObjects.Zone;

  // V152-06A: Huy hiệu tên khu vực nhỏ gọn dưới khung Nhiệm Vụ thay thế Mini-map
  public zoneBadgeContainer?: Phaser.GameObjects.Container;
  private zoneBadgeBg?: Phaser.GameObjects.Image;
  private zoneBadgeText?: Phaser.GameObjects.Text;
  private zoneBadgeMapBtn?: Phaser.GameObjects.Text;
  private lastZoneBadgeName: string = '';
  private lastPanicRenderKey: string = '';

  // Lời nhắc tương tác bán trong suốt (C4-13-07)
  private promptContainer!: Phaser.GameObjects.Container;
  private promptBg!: Phaser.GameObjects.Graphics;
  private promptText!: Phaser.GameObjects.Text;
  private promptWorldTarget: { x: number; y: number } | null = null;

  // Khung hộp thoại chuẩn HD 1280×720 (GATE 1A + DEV03 PILOT-R3 Unified Gothic Presentation)
  private dialogueContainer!: Phaser.GameObjects.Container;
  private dialogueGradientBg?: Phaser.GameObjects.Image;
  private dialogueHitZone?: Phaser.GameObjects.Zone;
  private dialogueWayfarerPortrait?: Phaser.GameObjects.Image;
  private dialogueSpeakerText!: Phaser.GameObjects.Text;
  private dialogueSpeakerTitleText?: Phaser.GameObjects.Text;
  private dialogueNameDivider?: Phaser.GameObjects.Container;
  private dialogueContentText!: Phaser.GameObjects.Text;
  private dialogueContinuePrompt!: Phaser.GameObjects.Text;
  private dialoguePortraitSprite!: Phaser.GameObjects.Image;
  private dialogueAdvanceHandler?: () => void;
  private dialogueFadeTween?: Phaser.Tweens.Tween;
  // V1.5 - V15-16: Hộp hiển thị Lựa Chọn Hội Thoại Tương Tác
  private dialogueChoicesContainer?: Phaser.GameObjects.Container;

  // Quản lý Modal tập trung (GATE 1B & 1C - Screen Space at Zoom 1.0)
  public craftingModal!: CraftingModal;
  public journalModal!: JournalModal;
  public pauseModal!: PauseModal;
  public gameOverModal!: GameOverModal;
  public storageChestModal!: StorageChestModal;
  public campfireModal!: CampfireModal;
  public cauldronModal!: CauldronModal;
  public equipmentModal!: EquipmentModal;
  public miniMapWidget!: MiniMapWidget;
  public parchmentWorldMapModal!: ParchmentWorldMapModal;
  public tornPageModal!: TornPageModal;
  public skillTreeModal?: SkillTreeModal;
  public lastModalCloseTime: number = 0;

  // V1.4 - P6 & HW-DEV05-UIUX-01 (M2): Thanh Máu Boss Gothic + Delayed Damage Trail + Boss Seal Bar
  private bossHealthContainer!: Phaser.GameObjects.Container;
  private bossHealthPanelGfx!: Phaser.GameObjects.Graphics;
  private bossHealthBarGfx!: Phaser.GameObjects.Graphics;
  private bossHealthText!: Phaser.GameObjects.Text;
  private bossPhaseText!: Phaser.GameObjects.Text;
  private bossHealthDisplay = '';
  private bossCurrentRatio = 1;
  private bossTrailRatio = 1;
  private bossTrailHoldMs = 0;
  private bossLastName = '';
  private horseBar!: Phaser.GameObjects.Container;
  private horsePanelGfx!: Phaser.GameObjects.Graphics;
  private horseBarGfx!: Phaser.GameObjects.Graphics;
  private horseText!: Phaser.GameObjects.Text;
  private horseCurrentRatio = 1;
  private horseTrailRatio = 1;
  private horseTrailHoldMs = 0;
  private bossSealContainer!: Phaser.GameObjects.Container;
  private bossSealTitleText!: Phaser.GameObjects.Text;
  private bossSealBg!: Phaser.GameObjects.Graphics;
  private bossSealNodes: Phaser.GameObjects.Text[] = [];

  // Bộ nhớ đệm đồ họa chỉ số (Dirty Checking Cache - GATE 3B)
  private lastHealthW: number = -1;
  private lastStaminaW: number = -1;
  private lastComposureW: number = -1;
  private lastTrailHealthW: number = -1;
  private lastTrailStaminaW: number = -1;
  private lastTrailComposureW: number = -1;
  private trailHealthRatio: number = 1;
  private trailStaminaRatio: number = 1;
  private trailComposureRatio: number = 1;
  private lastPulseBucket: number = -1;
  private lastLanternState: boolean | null = null;

  // C4-13-09: Bộ nhớ đệm kiểm tra thay đổi nhãn văn bản (Text Canvas Dirty Checking)
  private lastCurH: number = -1;
  private lastMaxH: number = -1;
  private lastCurS: number = -1;
  private lastMaxS: number = -1;
  private lastCurC: number = -1;
  private lastMaxC: number = -1;
  private lastQuestTitle: string = '';
  private lastQuestTaskText: string = '';
  public lastPoulticeCount: number = -1;
  public lastOilCount: number = -1;
  public lastLureCount: number = -1;

  // C4-13-09: Bộ nhớ đệm kiểm tra thay đổi lời nhắc tương tác (Interaction Prompt Dirty Checking)
  private lastPromptText: string | null = null;
  private lastPromptAlpha: number = -1;

  // Quản lý Popup duy nhất tránh tích tụ Tween và cấp phát rác (GATE 3B, C4-13-09)
  private activePopup?: Phaser.GameObjects.Container;
  private activePopupTween?: Phaser.Tweens.Tween;
  private pooledPopupContainer?: Phaser.GameObjects.Container;
  private pooledPopupBg?: Phaser.GameObjects.Graphics;
  private pooledPopupText?: Phaser.GameObjects.Text;
  private lastPoulticeTime: number = 0;
  private lastOilTime: number = 0;

  // C4-13-18 & C4-132-07: Hiệu ứng viền tối/đỏ hoảng loạn khi cạn kiệt Bình Tâm
  private panicVignetteGraphics!: Phaser.GameObjects.Graphics;
  private redDangerGraphics!: Phaser.GameObjects.Graphics;
  private activeRedDangerTween?: Phaser.Tweens.Tween;
  private activePanicFadeTween?: Phaser.Tweens.Tween;
  private sanctuaryGlowGraphics?: Phaser.GameObjects.Graphics;
  private isPanicVignetteActive: boolean = false;
  private lastPanicWarningTime: number = 0;
  private lastDarknessWarningTime: number = 0;

  // C4-132-07: Lớp phủ hướng dẫn khi iframe mất Focus
  private focusOverlayContainer?: Phaser.GameObjects.Container;
  private boundWindowBlur?: () => void;
  private boundWindowFocus?: () => void;

  // V15-44: Chống debounce kích hoạt đúp cho World Map
  private lastWorldMapToggleTime: number = 0;

  public get paperNoteModal(): TornPageModal | null {
    return this.tornPageModal;
  }

  constructor() {
    super({ key: 'UIScene' });
  }

  private ensureBakedUITexture(
    key: string,
    width: number,
    height: number,
    draw: (g: Phaser.GameObjects.Graphics, pad: number) => void,
    pad: number = 2
  ): string {
    if (!this.textures.exists(key)) {
      const g = this.make.graphics({ x: 0, y: 0 }, false);
      draw(g, pad);
      g.generateTexture(key, Math.ceil(width + pad * 2), Math.ceil(height + pad * 2));
      g.destroy();
      if (this.textures.exists(key)) {
        this.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
      }
    }
    return key;
  }

  public create(): void {
    this.hudVisible = true;
    // Đảm bảo Camera UI luôn hiển thị ở tỉ lệ chuẩn zoom = 1.0 không bị phóng to
    this.cameras.main.setZoom(1.0);

    this.playerState = PlayerState.getInstance();

    // C4-13-18: Hiệu ứng viền tối/đỏ hoảng loạn khi Bình Tâm cạn kiệt (depth: 900)
    this.panicVignetteGraphics = this.add.graphics();
    this.panicVignetteGraphics.setDepth(900);
    this.panicVignetteGraphics.setScrollFactor(0);

    // V1.5.3 (BUG-023 FIX): Lớp đồ họa cảnh báo nguy hiểm độc lập (depth: 901) tránh xung đột vẽ với panicVignette
    this.redDangerGraphics = this.add.graphics();
    this.redDangerGraphics.setDepth(901);
    this.redDangerGraphics.setScrollFactor(0);

    // C4-14-B04: Viền hào quang vàng ấm áp khi trở về Sanctuary làng an toàn (depth: 895)
    this.sanctuaryGlowGraphics = this.add.graphics();
    this.sanctuaryGlowGraphics.setDepth(895);
    this.sanctuaryGlowGraphics.setScrollFactor(0);

    // 1. HW-UI-HUD-01: Cụm chỉ số Gothic Diamond Crest + 3 thanh vát chéo bất đối xứng (không khung hộp chữ nhật)
    const diamondTexKey = this.buildGothicDiamondCrestTexture();
    this.statCardBg = this.add.image(46, 52, diamondTexKey).setOrigin(0.5, 0.5).setDepth(8052);
    this.statDiamondDangerGfx = this.add.graphics().setDepth(8053);

    // Huy hiệu số ngày nhỏ gọn ở góc dưới khung hình thoi (cx=46, cy=89)
    const initDay = this.playerState.dayCount ?? 1;
    this.lastRenderedDayBadge = initDay;
    this.statDayBadgeText = HDTextHelper.createText(this, 46, 89, `${initDay}`, {
      fontFamily: '"Noto Serif", Georgia, serif',
      fontSize: '9.5px',
      fontStyle: 'bold',
      color: '#f6e4b8',
      stroke: '#0a0705',
      strokeThickness: 2
    }).setOrigin(0.5, 0.5).setDepth(8054);

    // Tên nhân vật đặt ngay trên thanh Sinh Lực (font Serif Gothic, giữ nguyên Canon Identity Reveal Gate)
    const identity = this.playerState.getPlayerDisplayIdentity();
    this.playerNameText = HDTextHelper.createText(this, 84, 10, identity.hudBadge, {
      fontFamily: '"Noto Serif", Georgia, serif',
      fontSize: '12px',
      fontStyle: 'bold',
      color: identity.isRevealed ? '#ffd473' : '#f4e3bd',
      stroke: identity.isRevealed ? '#3d1a04' : '#080604',
      strokeThickness: 2.5
    }).setDepth(8053);

    this.statBarsGraphics = this.add.graphics();
    this.statBarsGraphics.setDepth(8050);

    this.drawPixelIcons();

    // Giá trị HP căn giữa trực tiếp trên thanh Sinh Lực dày nhất (y=28..44, tâm y=36)
    this.healthValText = HDTextHelper.createText(this, 186, 36, '100/100', {
      fontFamily: '"Noto Serif", Georgia, serif',
      fontSize: '10.5px',
      fontStyle: 'bold',
      color: '#fff9e8',
      stroke: '#090605',
      strokeThickness: 3
    }).setOrigin(0.5, 0.5).setDepth(8053);

    // Giá trị Thể Lực & Tinh Thần gọn gàng bên đầu vát của mỗi thanh
    this.staminaValText = HDTextHelper.createText(this, 260, 53, '100/100', {
      fontSize: '8.5px',
      fontStyle: 'bold',
      color: '#ffe58f',
      stroke: '#080604',
      strokeThickness: 2
    }).setOrigin(0, 0.5).setDepth(8053);

    this.runningStateText = HDTextHelper.createText(this, 298, 12, RUNNING_LABELS.normal.text, {
      fontSize: '9px',
      fontStyle: 'bold',
      color: RUNNING_LABELS.normal.color,
      stroke: '#080605',
      strokeThickness: 2
    }).setOrigin(1, 0).setDepth(8053);
    this.fitPlayerNameText();

    this.oilValText = HDTextHelper.createText(this, -999, -999, '', {
      fontSize: '9px',
      fontStyle: 'bold',
      color: '#ff9f43',
      stroke: '#000000',
      strokeThickness: 2
    }).setVisible(false).setDepth(8053);

    this.composureValText = HDTextHelper.createText(this, 226, 66, '100/100', {
      fontSize: '8.5px',
      fontStyle: 'bold',
      color: '#d7c4ff',
      stroke: '#080604',
      strokeThickness: 2
    }).setOrigin(0, 0.5).setDepth(8053);

    // 2. Hàng huy hiệu trạng thái phụ gọn gàng bên dưới 3 thanh vát chéo (x=84, y=77, h=17)
    const lanternOffKey = this.ensureBakedUITexture('ui_hw_lantern_off_v6_gothic', 74, 17, (g, pad) => {
      g.fillStyle(GOTHIC_COLORS.bgPanel, 0.94);
      g.fillRoundedRect(pad, pad, 74, 17, 3);
      g.lineStyle(1.1, GOTHIC_COLORS.bronzeMuted, 0.9);
      g.strokeRoundedRect(pad, pad, 74, 17, 3);
    });
    this.lanternStatusBg = this.add.image(84 + 37, 77 + 8.5, lanternOffKey).setDepth(8050);
    this.lanternStatusText = HDTextHelper.createText(this, 84 + 37, 77 + 8.5, '🌑 [F] TẮT', {
      fontSize: '8.5px',
      fontStyle: 'bold',
      color: '#a89f91',
      stroke: '#000000',
      strokeThickness: 1.5
    }).setOrigin(0.5, 0.5).setDepth(8053);

    const lanternHit = this.add.zone(84 + 37, 77 + 8.5, 74, 17).setInteractive({ useHandCursor: true });
    lanternHit.on('pointerdown', () => {
      this.selectQuickSlot(4);
      this.events.emit('ui_toggle_lantern');
    });

    const initMoistKey = this.ensureBakedUITexture('ui_hw_moist_0f221c_1abc9c_v5_d', 96, 17, (g, pad) => {
      g.fillStyle(0x0d1f1a, 0.9);
      g.fillRoundedRect(pad, pad, 96, 17, 3);
      g.lineStyle(1, 0x1abc9c, 0.8);
      g.strokeRoundedRect(pad, pad, 96, 17, 3);
    });
    this.moistureBadgeBg = this.add.image(162 + 48, 77 + 8.5, initMoistKey).setDepth(8050);
    this.moistureBadgeText = HDTextHelper.createText(this, 162 + 48, 77 + 8.5, '💧 Khô (0%)', {
      fontSize: '8.5px',
      fontStyle: 'bold',
      color: '#1abc9c',
      stroke: '#000000',
      strokeThickness: 1.5
    }).setOrigin(0.5, 0.5).setDepth(8053);

    const initTempKey = this.ensureBakedUITexture('ui_hw_temp_2b1c0a_f39c12_v5_d', 96, 17, (g, pad) => {
      g.fillStyle(0x241709, 0.9);
      g.fillRoundedRect(pad, pad, 96, 17, 3);
      g.lineStyle(1, 0xf39c12, 0.8);
      g.strokeRoundedRect(pad, pad, 96, 17, 3);
    });
    this.temperatureBadgeBg = this.add.image(262 + 48, 77 + 8.5, initTempKey).setDepth(8050);
    this.temperatureBadgeText = HDTextHelper.createText(this, 262 + 48, 77 + 8.5, '🔥 Ấm (80°)', {
      fontSize: '8.5px',
      fontStyle: 'bold',
      color: '#f39c12',
      stroke: '#000000',
      strokeThickness: 1.5
    }).setOrigin(0.5, 0.5).setDepth(8053);

    // HW-DEV05-Q5 (M14): Huy hiệu buff đang kích hoạt (Lời Thề Bất Diệt / Phản Kích) — chỉ hiện khi có buff
    this.activeBuffBadgeText = HDTextHelper.createText(this, 84, 98, '', {
      fontSize: '9px',
      fontStyle: 'bold',
      color: '#e5c8ff',
      backgroundColor: '#1e132b',
      padding: { x: 5, y: 2 },
      stroke: '#08050d',
      strokeThickness: 1.5
    }).setOrigin(0, 0).setDepth(8053).setVisible(false);

    this.updateStatusBadges(0, 80);

    // 3. Khung bảng theo dõi nhiệm vụ Gothic gọn gàng góc trên phải (288px)
    const questBoxW = 288;
    const questBoxX = 1270 - questBoxW; // 982
    const questBoxY = 10;

    const initQuestKey = this.ensureBakedUITexture(`ui_hw_quest_bg_${questBoxW}x82_v5_gothic`, questBoxW, 82, (g, pad) => {
      drawGothicPanel(g, pad, pad, questBoxW, 82, {
        fillColor: GOTHIC_COLORS.bgPanel,
        fillAlpha: 0.93,
        borderColor: GOTHIC_COLORS.bronze,
        radius: 6,
        rivets: true,
        topAccent: false
      });
      g.fillStyle(GOTHIC_COLORS.bgPanelElevated, 0.95);
      g.fillRoundedRect(pad + 3, pad + 3, questBoxW - 6, 19, { tl: 4, tr: 4, bl: 0, br: 0 });
      g.lineStyle(1, GOTHIC_COLORS.bronze, 0.58);
      g.lineBetween(pad + 10, pad + 23, pad + questBoxW - 10, pad + 23);
      g.fillStyle(GOTHIC_COLORS.bronzeBright, 0.9);
      g.fillRect(pad + 2, pad + 6, 2.5, 70);
    });
    this.questBg = this.add.image(questBoxX - 2, questBoxY - 2, initQuestKey).setOrigin(0, 0).setDepth(8000);

    this.questHeaderText = HDTextHelper.createText(this, questBoxX + 11, questBoxY + 5, '✦ NHIỆM VỤ [J]', {
      fontSize: '9.5px',
      fontStyle: 'bold',
      color: '#f2ca74',
      stroke: '#0c0805',
      strokeThickness: 1.8
    }).setDepth(8002);

    this.questTitleText = HDTextHelper.createText(this, questBoxX + 11, questBoxY + 27, '', {
      fontSize: '10.5px',
      fontStyle: 'bold',
      color: '#fbf2de',
      wordWrap: { width: questBoxW - 22, useAdvancedWrap: true },
      maxLines: 2,
      stroke: '#0c0805',
      strokeThickness: 1.8
    }).setDepth(8002);

    if (this.textures.exists('ui_gothic_divider')) {
      this.questDividerImg = this.add.image(questBoxX + questBoxW / 2, questBoxY + 43, 'ui_gothic_divider')
        .setDisplaySize(questBoxW - 28, 5)
        .setAlpha(0.55)
        .setDepth(8001);
    }

    this.questTrackerText = HDTextHelper.createText(this, questBoxX + 11, questBoxY + 48, '', {
      fontSize: '10px',
      color: '#ede5d4',
      wordWrap: { width: questBoxW - 22, useAdvancedWrap: true },
      maxLines: 3,
      lineSpacing: 2.5,
      stroke: '#0a0806',
      strokeThickness: 1.4
    }).setDepth(8002);

    this.questDirectionText = HDTextHelper.createText(this, questBoxX + 11, questBoxY + 64, '', {
      fontSize: '9.5px',
      fontStyle: 'bold',
      color: '#9cdbc4',
      wordWrap: { width: questBoxW - 22, useAdvancedWrap: true },
      maxLines: 2,
      stroke: '#060c0a',
      strokeThickness: 1.5
    }).setDepth(8002);

    this.questToggleBtn = HDTextHelper.createText(this, questBoxX + questBoxW - 14, questBoxY + 11, '▲', {
      fontSize: '10px',
      fontStyle: 'bold',
      color: '#e0c692',
      stroke: '#000000',
      strokeThickness: 1.8
    }).setOrigin(0.5, 0.5).setDepth(8002);

    this.questToggleZone = this.add.zone(questBoxX + questBoxW / 2, questBoxY + 11, questBoxW, 22).setInteractive({ useHandCursor: true });
    this.questToggleZone.on('pointerover', () => this.questToggleBtn?.setColor('#ffe399'));
    this.questToggleZone.on('pointerout', () => this.questToggleBtn?.setColor(this.isQuestCollapsed ? '#f1c40f' : '#e0c692'));
    this.questToggleZone.on('pointerdown', () => {
      this.toggleQuestCollapse();
    });

    // 3A. Huy hiệu Tên Phân Khu & Nút Mở Bản Đồ [N] gọn (288x22)
    this.zoneBadgeContainer = this.add.container(questBoxX, questBoxY + 86);
    this.zoneBadgeContainer.setDepth(8000);

    const zoneBadgeTexKey = this.ensureBakedUITexture(`ui_hw_zone_badge_${questBoxW}x22_v5_gothic`, questBoxW, 22, (g, pad) => {
      drawGothicPanel(g, pad, pad, questBoxW, 22, {
        fillColor: GOTHIC_COLORS.bgPanel,
        fillAlpha: 0.94,
        borderColor: GOTHIC_COLORS.bronze,
        radius: 4,
        rivets: false,
        topAccent: false
      });
      g.fillStyle(GOTHIC_COLORS.bgSlotActive, 0.96);
      g.fillRoundedRect(pad + questBoxW - 80, pad + 2, 77, 18, 3);
      g.lineStyle(1, GOTHIC_COLORS.bronzeBright, 0.9);
      g.strokeRoundedRect(pad + questBoxW - 80, pad + 2, 77, 18, 3);
    });
    this.zoneBadgeBg = this.add.image(-2, -2, zoneBadgeTexKey).setOrigin(0, 0);

    this.zoneBadgeText = HDTextHelper.createText(this, 10, 11, '🧭 Làng Bellhollow', {
      fontSize: '9.5px',
      fontStyle: 'bold',
      color: '#f7efdc',
      stroke: '#080503',
      strokeThickness: 1.5
    }).setOrigin(0, 0.5);

    this.zoneBadgeMapBtn = HDTextHelper.createText(this, questBoxW - 41, 11, '🗺️ [N] Bản Đồ', {
      fontSize: '9px',
      fontStyle: 'bold',
      color: '#ffdb78',
      stroke: '#080503',
      strokeThickness: 1.5
    }).setOrigin(0.5, 0.5);

    const zoneBadgeHit = this.add.zone(questBoxW - 41, 11, 78, 20).setInteractive({ useHandCursor: true });
    zoneBadgeHit.on('pointerover', () => this.zoneBadgeMapBtn?.setColor('#fff5c2'));
    zoneBadgeHit.on('pointerout', () => this.zoneBadgeMapBtn?.setColor('#ffdb78'));
    zoneBadgeHit.on('pointerdown', () => {
      this.toggleWorldMap();
    });

    this.zoneBadgeContainer.add([this.zoneBadgeBg, this.zoneBadgeText, this.zoneBadgeMapBtn, zoneBadgeHit]);

    this.redrawQuestBox();

    // 3B. Widget Đồng Hồ Thiên Văn Gothic gọn (186x60 ngay bên trái bảng Nhiệm Vụ -> mở thoáng hoàn toàn trung tâm!)
    const timeBoxX = 788;
    const timeBoxY = 10;

    const timeBgTexKey = this.ensureBakedUITexture('ui_hw_time_bg_186x60_v4_gothic', 186, 60, (g, pad) => {
      drawGothicPanel(g, pad, pad, 186, 60, {
        fillColor: GOTHIC_COLORS.bgPanel,
        fillAlpha: 0.93,
        borderColor: GOTHIC_COLORS.bronze,
        radius: 6,
        rivets: true,
        topAccent: false
      });
      g.fillStyle(GOTHIC_COLORS.bgPanelElevated, 0.94);
      g.fillRoundedRect(pad + 3, pad + 3, 180, 16, { tl: 4, tr: 4, bl: 0, br: 0 });
    });
    this.timeWidgetBg = this.add.image(timeBoxX + 93, timeBoxY + 30, timeBgTexKey).setDepth(8000);

    const clockR = 19;
    const dialTexSize = (clockR + 5) * 2 + 4; // 52x52
    const dialCx = dialTexSize / 2;
    const dialCy = dialTexSize / 2;
    const dialTexKey = this.ensureBakedUITexture('ui_hw_clock_dial_v3_c', dialTexSize, dialTexSize, (g) => {
      g.fillStyle(0x090c12, 0.98);
      g.fillCircle(dialCx, dialCy, clockR + 4);
      g.lineStyle(1.8, 0xc99a45, 0.95);
      g.strokeCircle(dialCx, dialCy, clockR + 3.5);
      g.fillStyle(0xd8a63a, 0.88);
      g.beginPath();
      g.moveTo(dialCx, dialCy);
      g.arc(dialCx, dialCy, clockR, -Math.PI / 2, Math.PI / 2, false);
      g.closePath();
      g.fillPath();
      g.fillStyle(0xc9642c, 0.88);
      g.beginPath();
      g.moveTo(dialCx, dialCy);
      g.arc(dialCx, dialCy, clockR, Math.PI / 2, Math.PI, false);
      g.closePath();
      g.fillPath();
      g.fillStyle(0x473a78, 0.92);
      g.beginPath();
      g.moveTo(dialCx, dialCy);
      g.arc(dialCx, dialCy, clockR, Math.PI, (3 * Math.PI) / 2, false);
      g.closePath();
      g.fillPath();
      g.fillStyle(0x0d111a, 0.55);
      g.fillCircle(dialCx, dialCy, clockR * 0.45);
      g.lineStyle(1, 0x10141c, 0.9);
      g.lineBetween(dialCx, dialCy, dialCx, dialCy - clockR);
      g.lineBetween(dialCx, dialCy, dialCx, dialCy + clockR);
      g.lineBetween(dialCx, dialCy, dialCx - clockR, dialCy);
    }, 0);
    this.timeClockDialImg = this.add.image(timeBoxX + 29, timeBoxY + 30, dialTexKey).setDepth(8001);

    this.timeClockGfx = this.add.graphics();
    this.timeClockGfx.setDepth(8002);

    this.timeProgressBar = this.add.graphics();
    this.timeProgressBar.setDepth(8002);

    this.timeDayText = HDTextHelper.createText(this, timeBoxX + 58, timeBoxY + 4, 'Ngày 1 · Sương Lạnh', {
      fontSize: '9.5px',
      fontStyle: 'bold',
      color: '#f2ca7e',
      stroke: '#000000',
      strokeThickness: 1.5
    }).setDepth(8002);

    this.timePhaseText = HDTextHelper.createText(this, timeBoxX + 58, timeBoxY + 21, '☀️ BAN NGÀY', {
      fontSize: '10px',
      fontStyle: 'bold',
      color: '#f6d167',
      stroke: '#000000',
      strokeThickness: 1.5
    }).setDepth(8002);

    this.timeTimerText = HDTextHelper.createText(this, timeBoxX + 58, timeBoxY + 35, '⏳ 0:00 / 3:00', {
      fontSize: '9px',
      color: '#d2d8de',
      stroke: '#000000',
      strokeThickness: 1.2
    }).setDepth(8002);

    this.timeIconText = HDTextHelper.createText(this, 0, 0, '').setVisible(false);

    this.updateTimeWidget(1, 0, 'DAY', 0);

    // 4. Banner tên phân khu có nền gỗ tối viền đồng xỉn co giãn động (BUG-028: Tâm tại 640, 138 - hoàn toàn nằm dưới HUD đồng hồ Y:16-94 và tách biệt khỏi popup toast Y:205)
    this.zoneBannerContainer = this.add.container(640, 108);
    this.zoneBannerContainer.setDepth(8500);
    this.zoneBannerBg = this.add.graphics();

    this.zoneTitleText = HDTextHelper.createText(this, 0, -10, '', {
      fontSize: '22px',
      fontStyle: 'bold',
      color: '#f5eedc',
      stroke: '#0f0a06',
      strokeThickness: 3
    }).setOrigin(0.5, 0.5);

    this.zoneSubtitleText = HDTextHelper.createText(this, 0, 12, '', {
      fontSize: '13px',
      fontStyle: 'italic',
      color: '#baa892',
      wordWrap: { width: 720 },
      align: 'center'
    }).setOrigin(0.5, 0.5);

    this.zoneBannerContainer.add([this.zoneBannerBg, this.zoneTitleText, this.zoneSubtitleText]);
    this.zoneBannerContainer.setAlpha(0);

    // V1.4 - P6: Dựng Thanh Độ Ổn Định Phong Ấn tại đỉnh màn hình (640, 42)
    this.buildBossHealthBar();
    this.buildBossSealBar();

    // 5. Thanh vật phẩm nhanh dưới đáy màn hình đặt tại (640, 688)
    this.buildQuickSlots();
    mountSkillStrip(this, this.quickSlotContainer, () => this.toggleSkillTree());
    // V15-50: Taskbar Biểu Tượng Dọc mép trái phong cách Don't Starve
    this.buildVerticalTaskbar();
    // V15-50A: Thanh Ghim Nhanh Dọc (Quick Craft Pinned Pages Bar - DST Style)
    this.quickCraftSidebar = new QuickCraftSidebar(this);
    // V14-P8-02: Cụm nút chức năng nhanh ở góc dưới bên trái HUD
    this.buildQuickActionButtons();

    // 5b. Dựng khung hộp thoại HD 1280×720 tại (640, 590) (GATE 1A)
    this.buildDialogueUI();

    // 5c. Dựng Bàn Chế Tạo & Sổ Tay & Mini-map & Bản Đồ Giấy Da & Trang Giấy Cổ chuẩn HD 1280×720 tại UIScene Zoom 1.0 (GATE 1B)
    this.getCraftingModal();
    this.getJournalModal();
    this.getMiniMapWidget();
    this.getParchmentWorldMapModal();
    this.getTornPageModal();

    // 6. Lời nhắc tương tác [E] chuẩn HD bán trong suốt (C4-13-07)
    this.promptContainer = this.add.container(640, 616);
    this.promptContainer.setDepth(8200);
    this.promptContainer.setAlpha(0);

    this.promptBg = this.add.graphics();
    this.promptContainer.add(this.promptBg);

    this.promptText = HDTextHelper.createText(this, 0, 0, '', {
      fontSize: '14px',
      fontStyle: 'bold',
      color: '#ffe3a6',
      wordWrap: { width: 308, useAdvancedWrap: true },
      stroke: '#000000',
      strokeThickness: 2
    }).setOrigin(0.5, 0.5);
    this.promptContainer.add(this.promptText);

    // 7. Lắng nghe sự kiện từ PlayerState (dọn dẹp listener khi tắt scene để chống rò rỉ)
    const onStatsChanged = () => {
      this.redrawStats();
      this.updateTaskbarLanternState();
    };
    const onQuestChanged = () => {
      this.updateQuestTracker();
      if (this.journalModal?.isOpen) this.journalModal.refresh();
      this.parchmentWorldMapModal?.refreshTrackedQuest();
      AudioManager.getInstance().playQuestUpdate();
    };
    const onInventoryChanged = () => this.updateQuickSlotCounts();
    const onEquipmentChanged = () => this.updateBottomBarEquipment();
    const onLoreUnlocked = () => {
      if (this.journalModal?.isOpen) this.journalModal.refresh();
    };
    const onMemoryAwakened = () => {
      this.redrawStats();
      if (this.journalModal?.isOpen) this.journalModal.refresh();
    };
    const onIdentityRevealed = () => {
      this.redrawStats();
      if (this.journalModal?.isOpen) this.journalModal.refresh();
      this.showPopupMessage(`⚔️ KHÔI PHỤC DANH TÍNH: Bạn là ${this.playerState.getPlayerDisplayIdentity().plainName}!`);
    };

    this.playerState.on('stats_changed', onStatsChanged);
    this.playerState.on('quest_changed', onQuestChanged);
    this.playerState.on('quest_updated', onQuestChanged);
    this.playerState.on('inventory_changed', onInventoryChanged);
    this.playerState.on('equipment_changed', onEquipmentChanged);
    this.playerState.on('lore_unlocked', onLoreUnlocked);
    this.playerState.on('memory_awakening_changed', onMemoryAwakened);
    this.playerState.on('identity_revealed', onIdentityRevealed);

    this.events.once('shutdown', () => {
      this.playerState.off('stats_changed', onStatsChanged);
      this.playerState.off('quest_changed', onQuestChanged);
      this.playerState.off('quest_updated', onQuestChanged);
      this.playerState.off('inventory_changed', onInventoryChanged);
      this.playerState.off('equipment_changed', onEquipmentChanged);
      this.playerState.off('lore_unlocked', onLoreUnlocked);
      this.playerState.off('memory_awakening_changed', onMemoryAwakened);
      this.playerState.off('identity_revealed', onIdentityRevealed);
      // C4-13-09: Dọn dẹp triệt để tweens, timer events và keyboard listeners khi tắt/chuyển scene
      this.tweens.killAll();
      this.time.removeAllEvents();
      if (this.input) {
        if (this.input.keyboard) this.input.keyboard.removeAllListeners();
        this.input.removeAllListeners();
      }
      if (typeof window !== 'undefined') {
        if (this.boundWindowBlur) window.removeEventListener('blur', this.boundWindowBlur);
        if (this.boundWindowFocus) window.removeEventListener('focus', this.boundWindowFocus);
      }
      if (this.focusOverlayContainer) { this.focusOverlayContainer.destroy(); this.focusOverlayContainer = undefined as any; }
      if (this.craftingModal) { this.craftingModal.destroy(); this.craftingModal = undefined as any; }
      if (this.journalModal) { this.journalModal.destroy(); this.journalModal = undefined as any; }
      if (this.pauseModal) { this.pauseModal.destroy(); this.pauseModal = undefined as any; }
      if (this.gameOverModal) { this.gameOverModal.destroy(); this.gameOverModal = undefined as any; }
      if (this.storageChestModal) { this.storageChestModal.destroy(); this.storageChestModal = undefined as any; }
      if (this.campfireModal) { this.campfireModal.destroy(); this.campfireModal = undefined as any; }
      if (this.cauldronModal) { this.cauldronModal.destroy(); this.cauldronModal = undefined as any; }
      if (this.equipmentModal) { this.equipmentModal.destroy(); this.equipmentModal = undefined as any; }
      if (this.miniMapWidget) { this.miniMapWidget.destroy(); this.miniMapWidget = undefined as any; }
      this.zoneBadgeContainer = undefined;
      this.zoneBadgeBg = undefined;
      this.zoneBadgeText = undefined;
      this.zoneBadgeMapBtn = undefined;
      if (this.parchmentWorldMapModal) { this.parchmentWorldMapModal.destroy(); this.parchmentWorldMapModal = undefined as any; }
      if (this.cinematicPilot) { this.cinematicPilot.destroy(true); this.cinematicPilot = undefined; }
      if (this.tornPageModal) { this.tornPageModal.destroy(); this.tornPageModal = undefined as any; }
      if (this.skillTreeModal) { this.skillTreeModal.destroy(); this.skillTreeModal = undefined; }
      if (this.pooledPopupContainer) { this.pooledPopupContainer.destroy(); this.pooledPopupContainer = undefined; this.pooledPopupBg = undefined; this.pooledPopupText = undefined; }
      if (this.activePanicFadeTween) { this.activePanicFadeTween.stop(); this.activePanicFadeTween = undefined; }
      if (this.panicVignetteGraphics) { this.panicVignetteGraphics.clear(); this.panicVignetteGraphics = undefined as any; }
      if (this.activeRedDangerTween) { this.activeRedDangerTween.stop(); this.activeRedDangerTween = undefined; }
      if (this.redDangerGraphics) { this.redDangerGraphics.clear(); this.redDangerGraphics = undefined as any; }
      if (this.timeWidgetBg) { this.timeWidgetBg.destroy(); this.timeWidgetBg = undefined as any; }
      if (this.timeClockDialImg) { this.timeClockDialImg.destroy(); this.timeClockDialImg = undefined; }
      if (this.timeClockGfx) { this.timeClockGfx.destroy(); this.timeClockGfx = undefined as any; }
      if (this.quickActionButtonsContainer) { this.quickActionButtonsContainer.destroy(); this.quickActionButtonsContainer = undefined as any; }
      if (this.timeProgressBar) { this.timeProgressBar.destroy(); this.timeProgressBar = undefined as any; }
      if (this.timeIconText) { this.timeIconText.destroy(); this.timeIconText = undefined as any; }
      if (this.timeDayText) { this.timeDayText.destroy(); this.timeDayText = undefined as any; }
      if (this.timePhaseText) { this.timePhaseText.destroy(); this.timePhaseText = undefined as any; }
      if (this.timeTimerText) { this.timeTimerText.destroy(); this.timeTimerText = undefined as any; }
      if (this.moistureBadgeBg) { this.moistureBadgeBg.destroy(); this.moistureBadgeBg = undefined as any; }
      if (this.moistureBadgeText) { this.moistureBadgeText.destroy(); this.moistureBadgeText = undefined as any; }
      if (this.temperatureBadgeBg) { this.temperatureBadgeBg.destroy(); this.temperatureBadgeBg = undefined as any; }
      if (this.temperatureBadgeText) { this.temperatureBadgeText.destroy(); this.temperatureBadgeText = undefined as any; }
      if (this.dialogueContainer) { this.dialogueContainer.destroy(); this.dialogueContainer = undefined as any; }
      if (this.dialogueChoicesContainer) { this.dialogueChoicesContainer.destroy(); this.dialogueChoicesContainer = undefined as any; }
      if (this.promptContainer) { this.promptContainer.destroy(); this.promptContainer = undefined as any; }
      if (this.pendingBannerTimer) { this.pendingBannerTimer.remove(); this.pendingBannerTimer = undefined; }
      if (this.zoneBannerTween) { this.zoneBannerTween.stop(); this.zoneBannerTween = undefined; }
      if (this.activePopupTween) { this.activePopupTween.stop(); this.activePopupTween = undefined; }
      if (this.zoneBannerContainer) {
        this.tweens.killTweensOf(this.zoneBannerContainer);
        this.zoneBannerContainer.destroy();
        this.zoneBannerContainer = undefined as any;
      }
      this.bossHealthContainer?.destroy();
      this.bossHealthDisplay = '';
      if (this.bossSealContainer) { this.bossSealContainer.destroy(); this.bossSealContainer = undefined as any; }
      if (this.quickSlotContainer) { this.quickSlotContainer.destroy(); this.quickSlotContainer = undefined as any; }
      if (this.verticalTaskbarContainer) { this.verticalTaskbarContainer.destroy(); this.verticalTaskbarContainer = undefined as any; }
      if (this.quickCraftSidebar) { this.quickCraftSidebar.destroy(); this.quickCraftSidebar = undefined; }
      if (this.taskbarTooltipContainer) { this.taskbarTooltipContainer.destroy(); this.taskbarTooltipContainer = undefined; }
      if (this.bottomTooltipContainer) { this.bottomTooltipContainer.destroy(); this.bottomTooltipContainer = undefined; }
      if (this.statCrestImg) { this.statCrestImg.destroy(); this.statCrestImg = undefined; }
      if (this.statDayBadgeText) { this.statDayBadgeText.destroy(); this.statDayBadgeText = undefined; }
      if (this.statDiamondDangerGfx) { this.statDiamondDangerGfx.destroy(); this.statDiamondDangerGfx = undefined; }
      if (this.activeBuffBadgeText) { this.activeBuffBadgeText.destroy(); this.activeBuffBadgeText = undefined; }
      if (this.questDividerImg) { this.questDividerImg.destroy(); this.questDividerImg = undefined; }
      if (this.questDirectionText) { this.questDirectionText.destroy(); this.questDirectionText = undefined; }
      if (this.questToggleBtn) { this.questToggleBtn.destroy(); this.questToggleBtn = undefined as any; }
      if (this.questToggleZone) { this.questToggleZone.destroy(); this.questToggleZone = undefined as any; }
      if (this.emergencyCountBadge) { this.emergencyCountBadge.destroy(); this.emergencyCountBadge = undefined as any; }
      if (this.emergencyCountText) { this.emergencyCountText.destroy(); this.emergencyCountText = undefined as any; }
      if (this.debugToastTween) { this.debugToastTween.stop(); this.debugToastTween = undefined; }
      if (this.debugToastContainer) { this.debugToastContainer.destroy(); this.debugToastContainer = undefined; }
    });

    // C4-132-07: Lớp phủ chỉ dẫn bán trong suốt khi cửa sổ/iframe mất tiêu điểm (window.blur)
    this.focusOverlayContainer = this.add.container(640, 50).setDepth(99999).setVisible(false);
    const focusBg = this.add.graphics();
    focusBg.fillStyle(0x0a0f18, 0.88);
    focusBg.fillRoundedRect(-230, -18, 460, 36, 6);
    focusBg.lineStyle(1.5, 0xf39c12, 0.9);
    focusBg.strokeRoundedRect(-230, -18, 460, 36, 6);

    const focusText = HDTextHelper.createText(this, 0, 0, '🖱️ Nhấp chuột vào màn hình để tiếp tục điều khiển', {
      fontSize: '13px',
      fontStyle: 'bold',
      color: '#f1c40f',
      stroke: '#000000',
      strokeThickness: 2
    }).setOrigin(0.5, 0.5);

    this.focusOverlayContainer.add([focusBg, focusText]);

    this.boundWindowBlur = () => {
      this.time.delayedCall(120, () => {
        if (!this.scene || !this.scene.isActive()) return;
        const hasDocFocus = typeof document !== 'undefined' && document.hasFocus();
        if (!hasDocFocus && this.focusOverlayContainer) {
          this.focusOverlayContainer.setVisible(true);
        }
      });
    };

    this.boundWindowFocus = () => {
      if (this.focusOverlayContainer) {
        this.focusOverlayContainer.setVisible(false);
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('blur', this.boundWindowBlur);
      window.addEventListener('focus', this.boundWindowFocus);
    }

    this.input.on('pointerdown', () => {
      if (this.focusOverlayContainer && this.focusOverlayContainer.visible) {
        this.focusOverlayContainer.setVisible(false);
      }
    });
    if (this.input.keyboard) {
      this.input.keyboard.on('keydown', () => {
        if (this.focusOverlayContainer && this.focusOverlayContainer.visible) {
          this.focusOverlayContainer.setVisible(false);
        }
      });
    }

    // Cập nhật ban đầu
    this.redrawStats();
    this.updateQuestTracker();
    this.updateQuickSlotCounts();

    // Lắng nghe phím số [1]..[8], [Q], [F] và tập trung hóa toàn bộ toggle UI ([C], [I], [Tab], [J], [B], [N], [M], [ESC])
    if (this.input.keyboard) {
      const numKeyNames = ['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT'];
      const isInputBlockedByOverlay = () => Boolean(
        this.isAnyModalOpen ||
        this.isDialogueActive ||
        this.cinematicPilot?.isActive()
      );
      for (let i = 0; i < 8; i++) {
        this.input.keyboard.on(`keydown-${numKeyNames[i]}`, (event: KeyboardEvent) => {
          if (isInputBlockedByOverlay() || event.repeat) return;
          // The physical shortcuts for poultice and oil already consume one item
          // through GameScene, which also plays the use-item animation.
          if (i < 2) this.selectQuickSlot(i);
          else this.useOrSelectSlot(i);
        });
      }
      this.input.keyboard.on('keydown-Q', (event: KeyboardEvent) => {
        if (isInputBlockedByOverlay() || event.repeat) return;
        this.selectQuickSlot(3);
      });
      this.input.keyboard.on('keydown-F', (event: KeyboardEvent) => {
        if (isInputBlockedByOverlay() || event.repeat) return;
        this.selectQuickSlot(4);
      });

      const hasBlockingOverlayModal = (): boolean => Boolean(
        this.isDialogueActive ||
        this.cinematicPilot?.isActive() ||
        (this.gameOverModal && this.gameOverModal.isOpen) ||
        (this.pauseModal && this.pauseModal.isOpen) ||
        (this.tornPageModal && this.tornPageModal.isOpen) ||
        (this.storageChestModal && this.storageChestModal.isOpen) ||
        (this.campfireModal && this.campfireModal.isOpen) ||
        (this.cauldronModal && this.cauldronModal.isOpen)
      );

      const seenShortcutEvents = new WeakSet<KeyboardEvent>();
      const handleShortcut = (event: KeyboardEvent) => {
        if (seenShortcutEvents.has(event) || event.repeat) return;
        if (event.ctrlKey || event.altKey || event.metaKey) return;
        if (BlackKnightPlayer.isTextInputOrComposing(event)) return;
        const code = BlackKnightPlayer.resolvePhysicalCode(event);
        if (!code) return;

        // HW-DEV05-Q6 (M1): Khi đang gõ tìm kiếm trong CraftingModal, không để phím chữ mở modal khác
        const isCraftingSearchActive = Boolean(this.craftingModal && this.craftingModal.isOpen && this.craftingModal.searchQuery.length > 0);
        if (isCraftingSearchActive && code !== 'Escape' && code !== 'Tab') {
          return;
        }

        if (code === 'KeyC' || code === 'KeyI' || code === 'Tab') {
          seenShortcutEvents.add(event);
          if (code === 'Tab') event.preventDefault();
          if (hasBlockingOverlayModal()) return;
          if (this.craftingModal && this.craftingModal.isOpen) {
            this.craftingModal.close();
            return;
          }
          if (this.journalModal && this.journalModal.isOpen) this.journalModal.close();
          if (this.equipmentModal && this.equipmentModal.isOpen) this.equipmentModal.close();
          if (this.parchmentWorldMapModal && this.parchmentWorldMapModal.isOpen) this.parchmentWorldMapModal.close();
          if (this.skillTreeModal && this.skillTreeModal.isOpen) this.skillTreeModal.close();
          this.selectQuickSlot(5);
          this.toggleCrafting();
        } else if (code === 'KeyJ') {
          seenShortcutEvents.add(event);
          if (hasBlockingOverlayModal()) return;
          if (this.journalModal && this.journalModal.isOpen) {
            this.journalModal.close();
            return;
          }
          if (this.craftingModal && this.craftingModal.isOpen) this.craftingModal.close();
          if (this.equipmentModal && this.equipmentModal.isOpen) this.equipmentModal.close();
          if (this.parchmentWorldMapModal && this.parchmentWorldMapModal.isOpen) this.parchmentWorldMapModal.close();
          if (this.skillTreeModal && this.skillTreeModal.isOpen) this.skillTreeModal.close();
          this.selectQuickSlot(6);
          this.toggleJournal();
        } else if (code === 'Escape') {
          seenShortcutEvents.add(event);
          this.handleESC();
        } else if (code === 'KeyB') {
          seenShortcutEvents.add(event);
          if (hasBlockingOverlayModal()) return;
          if (this.craftingModal && this.craftingModal.isOpen) this.craftingModal.close();
          if (this.journalModal && this.journalModal.isOpen) this.journalModal.close();
          if (this.parchmentWorldMapModal && this.parchmentWorldMapModal.isOpen) this.parchmentWorldMapModal.close();
          if (this.skillTreeModal && this.skillTreeModal.isOpen) this.skillTreeModal.close();
          this.toggleEquipment();
        } else if (code === 'KeyN') {
          seenShortcutEvents.add(event);
          if (hasBlockingOverlayModal()) return;
          this.toggleMiniMap();
        } else if (code === 'KeyU') {
          seenShortcutEvents.add(event);
          if (hasBlockingOverlayModal()) return;
          this.toggleSkillTree();
        }
      };
      this.input.keyboard.on('keydown', handleShortcut);
    }
  }

  /**
   * HW-UI-HUD-01: Tự dựng khung chân dung hình thoi Gothic chạm khắc (Canvas 2D sắc nét)
   * cắt khung chân dung Kỵ sĩ lữ hành từ asset hợp lệ hiện có (pilot_wayfarer_bust), tuyệt đối không lộ mặt/tên thật.
   */
  private buildGothicDiamondCrestTexture(): string {
    const key = 'ui_hw_gothic_diamond_crest_v1';
    if (this.textures.exists(key)) return key;

    const size = 104;
    const cx = 52;
    const cy = 48;
    const canvasTex = this.textures.createCanvas(key, size, size);
    const ctx = canvasTex?.getContext();
    if (!canvasTex || !ctx) return key;

    ctx.clearRect(0, 0, size, size);

    const diamondPath = (r: number, ox = cx, oy = cy) => {
      ctx.beginPath();
      ctx.moveTo(ox, oy - r);
      ctx.lineTo(ox + r, oy);
      ctx.lineTo(ox, oy + r);
      ctx.lineTo(ox - r, oy);
      ctx.closePath();
    };

    // 1. Bóng đổ mềm giúp nổi bật trên cả nền sáng Bellhollow lẫn ban đêm
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 2;
    diamondPath(36);
    ctx.fillStyle = '#090b10';
    ctx.fill();
    ctx.restore();

    // 2. Tai cánh Gothic chạm khắc 2 bên & đỉnh/đáy
    ctx.save();
    ctx.fillStyle = '#252932';
    ctx.strokeStyle = '#bfa065';
    ctx.lineWidth = 1.2;
    // Cánh trái
    ctx.beginPath();
    ctx.moveTo(cx - 33, cy - 12);
    ctx.lineTo(cx - 44, cy - 17);
    ctx.lineTo(cx - 40, cy - 3);
    ctx.lineTo(cx - 45, cy + 5);
    ctx.lineTo(cx - 34, cy + 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Cánh phải
    ctx.beginPath();
    ctx.moveTo(cx + 33, cy - 12);
    ctx.lineTo(cx + 44, cy - 17);
    ctx.lineTo(cx + 40, cy - 3);
    ctx.lineTo(cx + 45, cy + 5);
    ctx.lineTo(cx + 34, cy + 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Mũi nhọn đỉnh trên
    ctx.beginPath();
    ctx.moveTo(cx, cy - 44);
    ctx.lineTo(cx + 7, cy - 34);
    ctx.lineTo(cx - 7, cy - 34);
    ctx.closePath();
    ctx.fillStyle = '#3a3228';
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 3. Khung kim loại tối / đồng cổ vát cạnh (Outer Metallic Bevel)
    const frameGrad = ctx.createLinearGradient(cx - 36, cy - 36, cx + 36, cy + 36);
    frameGrad.addColorStop(0, '#5a4b35');
    frameGrad.addColorStop(0.35, '#2b2f38');
    frameGrad.addColorStop(0.65, '#191c24');
    frameGrad.addColorStop(1, '#8c6f3e');
    diamondPath(36);
    ctx.fillStyle = frameGrad;
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = '#d4b26a';
    ctx.stroke();

    // Viền rãnh tối bên trong
    diamondPath(31);
    ctx.fillStyle = '#07090f';
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = '#4e4230';
    ctx.stroke();

    // 4. Cắt chân dung Kỵ Sĩ Lữ Hành hình thoi (asset hợp lệ pilot_wayfarer_bust)
    ctx.save();
    diamondPath(29);
    ctx.clip();
    const bgGrad = ctx.createRadialGradient(cx, cy - 4, 4, cx, cy, 32);
    bgGrad.addColorStop(0, '#27232c');
    bgGrad.addColorStop(1, '#08090d');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(cx - 30, cy - 30, 60, 60);

    const srcKey = this.textures.exists('pilot_wayfarer_bust') ? 'pilot_wayfarer_bust' : null;
    if (srcKey) {
      const srcImg = this.textures.get(srcKey).getSourceImage() as HTMLImageElement | HTMLCanvasElement | undefined;
      if (srcImg && (srcImg as any).width > 0) {
        const sw = (srcImg as any).width;
        const sh = (srcImg as any).height;
        // Crop tập trung phần mũ giáp & vai kỵ sĩ (tuyệt đối không lộ mặt)
        const cropSize = Math.min(sw, sh * 0.72);
        const sx = (sw - cropSize) * 0.5;
        const sy = sh * 0.04;
        ctx.drawImage(srcImg, sx, sy, cropSize, cropSize, cx - 29, cy - 29, 58, 58);
      }
    }
    // Vignette viền trong để chân dung hòa mượt vào khung kim loại
    const vig = ctx.createRadialGradient(cx, cy, 16, cx, cy, 30);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(5,6,10,0.68)');
    ctx.fillStyle = vig;
    ctx.fillRect(cx - 30, cy - 30, 60, 60);
    ctx.restore();

    // Viền sáng mảnh ôm chân dung
    diamondPath(29);
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = 'rgba(235, 200, 125, 0.75)';
    ctx.stroke();

    // 5. Ô huy hiệu hình thoi nhỏ ở góc dưới (cx=52, cy=85) hiển thị số Ngày
    diamondPath(12, cx, 85);
    ctx.fillStyle = '#12151e';
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = '#d9b56a';
    ctx.stroke();
    diamondPath(9, cx, 85);
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = 'rgba(255, 232, 175, 0.45)';
    ctx.stroke();

    canvasTex.refresh();
    return key;
  }

  private drawPixelIcons(): void {
    // C4-13-15: Đảm bảo các texture Pixel Art 16×16 px chuẩn Nearest-Neighbor đã được tạo
    HUDIconGenerator.generateAllHUDIcons(this);
    // V15-FIX-08: Pre-bake toàn bộ texture khung ô UI cho QuickCraft & CraftingModal
    HUDIconGenerator.generateUIFrameTextures(this);

    // HW-UI-HUD-01: Nếu không có portrait pilot_wayfarer_bust thì đặt biểu tượng Lời Thề trong tâm hình thoi
    if (!this.textures.exists('pilot_wayfarer_bust') && !this.statCrestImg && this.textures.exists(SKILL_ICON_ROOT_OATH)) {
      this.statCrestImg = this.add.image(46, 48, SKILL_ICON_ROOT_OATH)
        .setDisplaySize(28, 28)
        .setOrigin(0.5, 0.5)
        .setDepth(8053);
    }
  }

  public redrawStats(time: number = 0, delta: number = 16.67): void {
    const stats = this.playerState.stats;
    const reducedMotion = SettingsManager.getInstance().isReducedMotionEnabled();
    const barX = 74;
    const hpW = 224;
    const stW = 180;
    const coW = 146;

    const maxH = Math.max(1, Math.round(stats.maxHealth));
    const curH = Phaser.Math.Clamp(Math.round(stats.health), 0, maxH);
    const hRatio = curH / maxH;
    const sRatio = Phaser.Math.Clamp(stats.stamina / Math.max(1, stats.maxStamina), 0, 1);
    const cRatio = Phaser.Math.Clamp(stats.composure / Math.max(1, stats.maxComposure), 0, 1);

    // Delayed Damage Trail (giữ 120ms khi vừa trúng đòn rồi tụt đuổi ~0.38s cho cảm giác va chạm rõ nét)
    const dtSec = Math.min(0.1, Math.max(0.001, delta / 1000));
    if (hRatio < this.lastHealthRatioForHold - 0.002) {
      this.trailHealthHoldMs = 120;
    }
    this.lastHealthRatioForHold = hRatio;
    if (this.trailHealthHoldMs > 0) {
      this.trailHealthHoldMs = Math.max(0, this.trailHealthHoldMs - delta);
    } else {
      const hpTrailRate = 0.52 * dtSec;
      this.trailHealthRatio = hRatio < this.trailHealthRatio ? Math.max(hRatio, this.trailHealthRatio - hpTrailRate) : hRatio;
    }
    if (hRatio > this.trailHealthRatio) this.trailHealthRatio = hRatio;

    const drainTrailRate = 0.85 * dtSec;
    this.trailStaminaRatio = sRatio < this.trailStaminaRatio ? Math.max(sRatio, this.trailStaminaRatio - drainTrailRate) : sRatio;
    this.trailComposureRatio = cRatio < this.trailComposureRatio ? Math.max(cRatio, this.trailComposureRatio - drainTrailRate * 0.7) : cRatio;

    const healthW = Math.round(hpW * hRatio);
    const staminaW = Math.round(stW * sRatio);
    const composureW = Math.round(coW * cRatio);
    const trailHealthW = Math.round(hpW * this.trailHealthRatio);
    const trailStaminaW = Math.round(stW * this.trailStaminaRatio);
    const trailComposureW = Math.round(coW * this.trailComposureRatio);

    const runningState = (this.scene.get('GameScene') as GameScene | null)?.getRunningState() ?? 'normal';
    const isHpCritical = hRatio <= 0.25;
    const isStaminaExhausted = sRatio <= 0.15 || runningState === 'exhausted';
    const isSanityLow = cRatio <= 0.25;
    const hasDangerAnim = !reducedMotion && (isHpCritical || isStaminaExhausted || isSanityLow);
    const pulseBucket = hasDangerAnim ? Math.floor(time / 75) : 0;

    const isBarsDirty =
      healthW !== this.lastHealthW ||
      staminaW !== this.lastStaminaW ||
      composureW !== this.lastComposureW ||
      trailHealthW !== this.lastTrailHealthW ||
      trailStaminaW !== this.lastTrailStaminaW ||
      trailComposureW !== this.lastTrailComposureW ||
      pulseBucket !== this.lastPulseBucket;

    if (isBarsDirty) {
      this.lastHealthW = healthW;
      this.lastStaminaW = staminaW;
      this.lastComposureW = composureW;
      this.lastTrailHealthW = trailHealthW;
      this.lastTrailStaminaW = trailStaminaW;
      this.lastTrailComposureW = trailComposureW;
      this.lastPulseBucket = pulseBucket;

      const g = this.statBarsGraphics;
      g.clear();

      const hpPulse = isHpCritical ? (reducedMotion ? 0.55 : 0.35 + 0.55 * Math.abs(Math.sin(time * 0.0085))) : 0;
      const stBlink = isStaminaExhausted ? (reducedMotion ? 0.45 : 0.25 + 0.55 * Math.abs(Math.sin(time * 0.011))) : 0;
      const sanPulse = isSanityLow ? (reducedMotion ? 0.5 : 0.3 + 0.55 * Math.abs(Math.sin(time * 0.0065))) : 0;
      const sanJitterX = isSanityLow && !reducedMotion ? Math.sin(time * 0.025) * 1.1 : 0;

      // 1. Thanh Sinh Lực (HP) — dài và dày nhất (224×16, vát chéo 10px), đỏ thẫm + vệt cam tụt máu trễ
      let hDark = 0x6b0e12;
      let hLight = 0xd9262e;
      if (isHpCritical) {
        hDark = 0x54090d;
        hLight = 0xff3038;
      } else if (hRatio <= 0.5) {
        hDark = 0x7c2d0e;
        hLight = 0xe36222;
      }
      this.drawSlantedVitalBar(g, barX, 28, hpW, 16, 10, healthW, trailHealthW, hDark, hLight, 0xff9f2e, hpPulse, 0xff3b30);

      // 2. Thanh Thể Lực (Stamina) — ngắn và mảnh hơn (180×10, vát chéo 7px), vàng hổ phách/đồng
      const sDark = isStaminaExhausted ? 0x5c4209 : 0x875c08;
      const sLight = isStaminaExhausted ? 0xdba832 : 0xf2bf38;
      this.drawSlantedVitalBar(g, barX, 48, stW, 10, 7, staminaW, trailStaminaW, sDark, sLight, 0xffe896, stBlink, 0xf7b731);

      // 3. Thanh Tinh Thần (Sanity) — mảnh nhất dưới cùng (146×8, vát chéo 6px), tím trầm u ám
      let cDark = 0x351854;
      let cLight = 0x995ce0;
      if (cRatio <= 0.2) {
        cDark = 0x3c103b;
        cLight = 0xe04896;
      } else if (cRatio <= 0.5) {
        cDark = 0x30164a;
        cLight = 0x8149bd;
      }
      this.drawSlantedVitalBar(g, barX + sanJitterX, 62, coW, 8, 6, composureW, trailComposureW, cDark, cLight, 0xe0b3ff, sanPulse, 0xb56dff);

      // Phản hồi viền khung hình thoi khi HP nguy kịch hoặc Tinh Thần thấp
      if (this.statDiamondDangerGfx) {
        const dg = this.statDiamondDangerGfx;
        dg.clear();
        if (isHpCritical || isSanityLow) {
          const glowCol = isHpCritical ? 0xff3b30 : 0xb56dff;
          const glowAlpha = isHpCritical ? hpPulse * 0.85 : sanPulse * 0.78;
          const dcx = 46;
          const dcy = 48;
          const r = 36;
          dg.lineStyle(2.4, glowCol, glowAlpha);
          dg.beginPath();
          dg.moveTo(dcx, dcy - r);
          dg.lineTo(dcx + r, dcy);
          dg.lineTo(dcx, dcy + r);
          dg.lineTo(dcx - r, dcy);
          dg.closePath();
          dg.strokePath();
        }
      }
    }

    // Cập nhật số Ngày trên huy hiệu hình thoi nhỏ góc dưới & huy hiệu Buff đang kích hoạt
    const curDay = this.playerState.dayCount ?? 1;
    if (this.statDayBadgeText && this.lastRenderedDayBadge !== curDay) {
      this.lastRenderedDayBadge = curDay;
      this.statDayBadgeText.setText(`${curDay}`);
    }
    if (this.activeBuffBadgeText && this.hudVisible) {
      const gsRef = this.scene.get('GameScene') as unknown as { player?: { skills?: { oathMs: number }; counterWindowUntil?: number } } | null;
      const oathMs = gsRef?.player?.skills?.oathMs ?? 0;
      const counterMs = Math.max(0, (gsRef?.player?.counterWindowUntil ?? 0) - Date.now());
      const parts: string[] = [];
      if (oathMs > 0) parts.push(`✦ Lời Thề ${(oathMs / 1000).toFixed(1)}s`);
      if (counterMs > 0) parts.push(`⚔ Phản Kích ${(counterMs / 1000).toFixed(1)}s`);
      if (parts.length > 0) {
        this.activeBuffBadgeText.setText(parts.join('  ·  ')).setVisible(true);
      } else if (this.activeBuffBadgeText.visible) {
        this.activeBuffBadgeText.setVisible(false);
      }
    }

    if (this.healthValText && (this.lastCurH !== curH || this.lastMaxH !== maxH)) {
      this.lastCurH = curH;
      this.lastMaxH = maxH;
      this.healthValText.setText(`${curH}/${maxH}`);
      this.healthValText.setColor(curH <= maxH * 0.25 ? '#ff8a8a' : '#fff2d6');
      this.healthValText.setPosition(186, 36);
    }

    const curS = Math.round(stats.stamina);
    const maxS = Math.round(stats.maxStamina);
    if (this.staminaValText && (this.lastCurS !== curS || this.lastMaxS !== maxS)) {
      this.lastCurS = curS;
      this.lastMaxS = maxS;
      this.staminaValText.setText(`${curS}/${maxS}`);
      this.staminaValText.setPosition(260, 53);
    }
    const runningLabel = RUNNING_LABELS[runningState];
    if (this.runningStateText && this.runningStateText.text !== runningLabel.text) {
      this.runningStateText.setText(runningLabel.text).setColor(runningLabel.color);
      this.fitPlayerNameText();
    }

    const curC = Math.round(stats.composure);
    const maxC = Math.round(stats.maxComposure);
    if (this.composureValText && (this.lastCurC !== curC || this.lastMaxC !== maxC)) {
      this.lastCurC = curC;
      this.lastMaxC = maxC;
      const survCfg = BALANCE_CONFIG.survival;
      const cColor = curC < survCfg.composurePanicThreshold
        ? '#ff6b81'
        : curC < survCfg.composureFearThreshold
          ? '#ff8fb1'
          : curC <= survCfg.composureUneasyThreshold
            ? '#f3b86d'
            : '#d7c4ff';
      this.composureValText.setText(`${curC}/${maxC}`);
      this.composureValText.setColor(cColor);
      this.composureValText.setPosition(226, 66);
    }

    // Cập nhật trạng thái hào quang sáng tại Hàng micro-badges (x: 84, y: 77, w: 74, h: 17)
    const isLit = Boolean(stats.isLanternOn && stats.stamina >= 5);
    if (this.lastLanternState !== isLit) {
      this.lastLanternState = isLit;
      if (this.lanternStatusBg && this.lanternStatusText) {
        const badgeX = 84;
        const badgeY = 77;
        const badgeW = 74;
        const badgeH = 17;
        if (isLit) {
          const litKey = this.ensureBakedUITexture('ui_hw_lantern_lit_v5_d', badgeW, badgeH, (g, pad) => {
            g.fillStyle(0x281a08, 0.94);
            g.fillRoundedRect(pad, pad, badgeW, badgeH, 3);
            g.lineStyle(1.2, 0xf2be54, 0.95);
            g.strokeRoundedRect(pad, pad, badgeW, badgeH, 3);
          });
          this.lanternStatusBg.setTexture(litKey);
          this.lanternStatusText.setText('✨ [F] SÁNG');
          this.lanternStatusText.setColor('#ffe182');
        } else {
          const offKey = this.ensureBakedUITexture('ui_hw_lantern_off_v5_d', badgeW, badgeH, (g, pad) => {
            g.fillStyle(0x0b0e14, 0.9);
            g.fillRoundedRect(pad, pad, badgeW, badgeH, 3);
            g.lineStyle(1, 0x7a603a, 0.85);
            g.strokeRoundedRect(pad, pad, badgeW, badgeH, 3);
          });
          this.lanternStatusBg.setTexture(offKey);
          this.lanternStatusText.setText('🌑 [F] TẮT');
          this.lanternStatusText.setColor('#a89f91');
        }
        this.lanternStatusText.setPosition(badgeX + badgeW / 2, badgeY + badgeH / 2);
        this.lanternStatusText.setOrigin(0.5, 0.5);
      }
    }

    // V1.4: Cập nhật 2 huy hiệu trạng thái phụ (Độ Ẩm & Thân Nhiệt)
    this.updateStatusBadges(stats.moisture ?? 0, stats.temperature ?? 80);

    // HW-V16-A06 & DEC-LOCK-07: Cập nhật danh hiệu người chơi qua IdentityRevealResolver thống nhất
    if (this.playerNameText) {
      const identity = this.playerState.getPlayerDisplayIdentity();
      if (this.playerNameText.text !== identity.hudBadge) {
        this.playerNameText.setText(identity.hudBadge);
        this.playerNameText.setColor(identity.isRevealed ? '#ffc048' : '#e5a93c');
        this.playerNameText.setStroke(identity.isRevealed ? '#3d1a04' : '#000000', identity.isRevealed ? 3 : 2);
        this.fitPlayerNameText();
      }
    }
  }

  /**
   * HW-AG-FIX-09: Đảm bảo danh xưng dài không bao giờ đè lên nhãn trạng thái chạy góc phải
   */
  private fitPlayerNameText(): void {
    if (!this.playerNameText) return;
    this.playerNameText.setScale(1, 1);
    const statusWidth = this.runningStateText ? this.runningStateText.width : 58;
    const maxAllowedW = Math.max(100, 298 - statusWidth - 84 - 8);
    if (this.playerNameText.width > maxAllowedW) {
      this.playerNameText.setScale(maxAllowedW / this.playerNameText.width, 1);
    }
  }

  /**
   * HW-UI-HUD-01: Vẽ thanh chỉ số vát chéo Gothic kim loại có chiều sâu, vân nhẹ & vệt tụt máu trễ
   */
  private drawSlantedVitalBar(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    skew: number,
    fillW: number,
    trailW: number,
    darkColor: number,
    lightColor: number,
    trailColor: number,
    dangerPulseAlpha: number = 0,
    dangerColor: number = 0xff3b30
  ): void {
    const fillPoly = (bx: number, by: number, bw: number, bh: number, sk: number) => {
      if (bw <= 0) return;
      const topRight = bx + bw;
      const botRight = Math.max(bx, bx + bw - sk);
      g.beginPath();
      g.moveTo(bx, by);
      g.lineTo(topRight, by);
      g.lineTo(botRight, by + bh);
      g.lineTo(bx, by + bh);
      g.closePath();
      g.fillPath();
    };
    const strokePoly = (bx: number, by: number, bw: number, bh: number, sk: number) => {
      g.beginPath();
      g.moveTo(bx, by);
      g.lineTo(bx + bw, by);
      g.lineTo(bx + bw - sk, by + bh);
      g.lineTo(bx, by + bh);
      g.closePath();
      g.strokePath();
    };

    // Bóng đổ tối dưới thanh giúp tách biệt trên nền sáng Bellhollow
    g.fillStyle(0x000000, 0.55);
    fillPoly(x, y + 2, w + 2, h + 2, skew);

    // Khung rãnh kim loại tối vát chéo
    g.fillStyle(0x080a10, 0.96);
    fillPoly(x - 1, y - 1, w + 3, h + 2, skew);

    // Lớp vệt tụt máu/thể lực trễ (Delayed Damage Trail — cam/vàng sáng)
    const clampedTrail = Math.min(w, Math.max(fillW, trailW));
    if (clampedTrail > fillW) {
      g.fillStyle(trailColor, 0.88);
      fillPoly(x, y, clampedTrail, h, Math.min(skew, clampedTrail));
    }

    // Phần chỉ số thực tế (bevel 2 tầng + ánh kính trên + đường bóng đáy)
    const safeFill = Math.min(w, Math.max(0, fillW));
    if (safeFill > 0) {
      const sk = Math.min(skew, safeFill);
      g.fillStyle(darkColor, 1);
      fillPoly(x, y, safeFill, h, sk);
      const topH = Math.max(3, Math.floor(h * 0.62));
      g.fillStyle(lightColor, 0.96);
      fillPoly(x, y, safeFill, topH, Math.min(sk * (topH / h), safeFill));
      // Dải ánh kim sắc nét phía trên
      g.fillStyle(0xffffff, 0.28);
      fillPoly(x, y + 1, Math.max(0, safeFill - 2), 2, 1);
      // Nhịp cảnh báo khi nguy hiểm
      if (dangerPulseAlpha > 0) {
        g.fillStyle(dangerColor, dangerPulseAlpha * 0.32);
        fillPoly(x, y, safeFill, h, sk);
      }
      // Mũi sáng dẫn đầu (leading-edge highlight)
      if (safeFill < w && safeFill >= 4) {
        g.lineStyle(1.6, 0xfff4d2, 0.9);
        g.lineBetween(x + safeFill - 1, y + 1, Math.max(x, x + safeFill - sk - 1), y + h - 1);
      }
    }

    // Vạch khắc tinh tế (25% / 50% / 75%)
    g.fillStyle(0x05070c, 0.36);
    for (const frac of [0.25, 0.5, 0.75]) {
      const tx = x + Math.round(w * frac);
      g.fillRect(tx, y + 1, 1, h - 2);
    }

    // Viền kim loại Gothic đồng cổ / sắt tối + phản ứng nhịp đập khi nguy hiểm
    const borderCol = dangerPulseAlpha > 0 ? dangerColor : 0x8f7446;
    const borderAlpha = dangerPulseAlpha > 0 ? Math.min(1, 0.55 + dangerPulseAlpha * 0.45) : 0.92;
    g.lineStyle(1.6, borderCol, borderAlpha);
    strokePoly(x - 1, y - 1, w + 2, h + 2, skew);
    g.lineStyle(0.9, 0x262a34, 0.9);
    strokePoly(x, y, w, h, skew);
  }

  private buildQuickSlots(): void {
    // Thanh Túi Đồ, Trang Bị & Kỹ Năng thu gọn cân đối sát mép đáy (scale 0.82) để mở rộng tầm nhìn
    this.quickSlotContainer = this.add.container(552, 694);
    this.quickSlotContainer.setScale(0.82);
    this.quickSlotContainer.setDepth(8000);

    const totalW = 574;
    const totalH = 52;

    // 1. Nền khung gỗ tối viền đồng cổ bao trọn toàn bộ thanh đáy (Don't Starve Pixel Art)
    if (this.textures.exists('ui_pack_hotbar_bg')) {
      const hotbarBgImg = this.add.image(0, 0, 'ui_pack_hotbar_bg');
      hotbarBgImg.setDisplaySize(totalW + 16, totalH + 12);
      hotbarBgImg.setTint(0xbaa187);
      hotbarBgImg.setAlpha(0.65);
      this.quickSlotContainer.add(hotbarBgImg);
    }

    // 1. Nền khung sắt rèn Gothic viền đồng cổ + Vách ngăn chạm khắc (cache 1 Image duy nhất)
    const hotbarFrameKey = this.ensureBakedUITexture('ui_hw_hotbar_frame_v2_gothic', totalW, totalH, (g, pad) => {
      const cx = totalW / 2 + pad;
      const cy = totalH / 2 + pad;
      drawGothicPanel(g, pad, pad, totalW, totalH, {
        fillColor: GOTHIC_COLORS.bgPanel,
        fillAlpha: 0.95,
        borderColor: GOTHIC_COLORS.bronze,
        radius: 6,
        rivets: true,
        topAccent: true
      });

      // Vách sắt rèn chạm khắc phân cách cụm Túi Đồ & Trang Bị (relative x = 88..96)
      g.fillStyle(GOTHIC_COLORS.bgPanelElevated, 0.98);
      g.fillRoundedRect(cx + 88, cy - 20, 8, 40, 2);
      g.lineStyle(1.2, GOTHIC_COLORS.bronzeMuted, 0.9);
      g.strokeRoundedRect(cx + 88, cy - 20, 8, 40, 2);
      g.lineStyle(1.4, GOTHIC_COLORS.bronze, 0.85);
      g.lineBetween(cx + 92, cy - 18, cx + 92, cy + 18);
      g.lineBetween(cx + 102, cy - 14, cx + 102, cy + 14);
      g.fillStyle(GOTHIC_COLORS.bronzeGold, 0.95);
      g.fillCircle(cx + 92, cy, 2.5);
      g.fillStyle(GOTHIC_COLORS.bronzeBright, 0.9);
      g.fillRect(cx + 90, cy - 18, 4, 2);
      g.fillRect(cx + 90, cy + 16, 4, 2);
    });
    const frameImg = this.add.image(0, 0, hotbarFrameKey);
    this.quickSlotContainer.add(frameImg);

    const hlKey = this.ensureBakedUITexture('ui_hw_slot_highlight_v1', 46, 46, (g, pad) => {
      const btnW = 42;
      const btnH = 42;
      const cx = 23 + pad;
      const cy = 23 + pad;
      g.lineStyle(2, 0xf39c12, 1);
      g.strokeRoundedRect(cx - btnW / 2 - 2, cy - btnH / 2 - 2, btnW + 4, btnH + 4, 6);
      g.lineStyle(1, 0xffe082, 0.85);
      g.strokeRoundedRect(cx - btnW / 2, cy - btnH / 2, btnW, btnH, 5);
      g.fillStyle(0xf39c12, 0.22);
      g.fillRoundedRect(cx - btnW / 2, cy - btnH / 2, btnW, btnH, 5);
      g.fillStyle(0xfff3d1, 1);
      g.fillRect(cx - btnW / 2 - 1, cy - btnH / 2 - 1, 3, 3);
      g.fillRect(cx + btnW / 2 - 2, cy - btnH / 2 - 1, 3, 3);
      g.fillRect(cx - btnW / 2 - 1, cy + btnH / 2 - 2, 3, 3);
      g.fillRect(cx + btnW / 2 - 2, cy + btnH / 2 - 2, 3, 3);
    });
    this.slotHighlightImg = this.add.image(0, 0, hlKey).setVisible(false);
    this.quickSlotContainer.add(this.slotHighlightImg);

    this.quickSlotRefs = [];
    this.inventorySlotGfx = [];
    this.inventorySlotBaseImages = [];
    this.inventorySlotIcons = [];
    this.inventorySlotImages = [];
    this.inventorySlotCounts = [];
    this.inventorySlotKeyTexts = [];
    this.inventorySlotZones = [];

    const slotSize = 42;
    const gap = 4;
    const invStartX = -258;

    const invIdleKey = this.ensureBakedUITexture('ui_hw_inv_slot_idle_v1', slotSize, slotSize, (g, pad) => {
      g.fillStyle(0x18110b, 0.9);
      g.fillRoundedRect(pad, pad, slotSize, slotSize, 4);
      g.lineStyle(1.2, 0x4a3722, 0.85);
      g.strokeRoundedRect(pad, pad, slotSize, slotSize, 4);
      g.lineStyle(1, 0x6e5233, 0.25);
      g.strokeRoundedRect(pad + 1, pad + 1, slotSize - 2, slotSize - 2, 3);
      g.fillStyle(0xdfd3b6, 0.95);
      g.fillRoundedRect(pad + 2, pad + 2, slotSize - 4, slotSize - 4, 3);
      g.lineStyle(0.8, 0x8c7853, 0.4);
      g.strokeRoundedRect(pad + 2, pad + 2, slotSize - 4, slotSize - 4, 3);
      g.fillStyle(0x8c6d3b, 0.7);
      g.fillRect(pad + 1, pad + 1, 1.5, 1.5);
      g.fillRect(pad + slotSize - 2.5, pad + 1, 1.5, 1.5);
      g.fillRect(pad + 1, pad + slotSize - 2.5, 1.5, 1.5);
      g.fillRect(pad + slotSize - 2.5, pad + slotSize - 2.5, 1.5, 1.5);
    });
    const invHoverKey = this.ensureBakedUITexture('ui_hw_inv_slot_hover_v1', slotSize, slotSize, (g, pad) => {
      g.fillStyle(0x281d13, 0.98);
      g.fillRoundedRect(pad, pad, slotSize, slotSize, 4);
      g.lineStyle(1.8, 0xf1c40f, 0.98);
      g.strokeRoundedRect(pad, pad, slotSize, slotSize, 4);
      g.fillStyle(0xf7f0dd, 0.98);
      g.fillRoundedRect(pad + 2, pad + 2, slotSize - 4, slotSize - 4, 3);
    });

    // Khởi tạo 8 ô Túi Đồ bên trái
    for (let i = 0; i < 8; i++) {
      const slotX = invStartX + i * (slotSize + gap);

      // V152-06B: Khung ô Pixel Art thật từ UI Pack
      if (this.textures.exists('ui_pack_slot_idle')) {
        const slotBase = this.add.image(slotX, 0, 'ui_pack_slot_idle').setDisplaySize(slotSize, slotSize);
        this.quickSlotContainer.add(slotBase);
        this.inventorySlotBaseImages.push(slotBase);
      }

      const g = this.add.image(slotX, 0, invIdleKey);
      this.quickSlotContainer.add(g);
      this.inventorySlotGfx.push(g);

      // Nhãn phím tắt góc trên trái [1]..[8]
      const keyLabel = `[${i + 1}]`;
      const keyText = HDTextHelper.createText(this, slotX - slotSize / 2 + 2, -slotSize / 2 + 2, keyLabel, {
        fontSize: '9px',
        fontStyle: 'bold',
        color: '#baa892',
        stroke: '#000000',
        strokeThickness: 1.5
      });
      this.quickSlotContainer.add(keyText);
      this.inventorySlotKeyTexts.push(keyText);

      // Icon Sprite Pixel Art ở tâm (V152-06A: Chống ô vuông trắng □)
      const iconImg = this.add.image(slotX, 0, HUD_ICON_WOOD).setDisplaySize(22, 22).setOrigin(0.5, 0.5).setVisible(false);
      this.quickSlotContainer.add(iconImg);
      this.inventorySlotImages.push(iconImg);

      // Icon Text Unicode/Emoji ở tâm (dự phòng)
      const iconText = HDTextHelper.createText(this, slotX, 0, '', {
        fontSize: '18px'
      }).setOrigin(0.5, 0.5);
      this.quickSlotContainer.add(iconText);
      this.inventorySlotIcons.push(iconText);

      // Số lượng xếp chồng ở góc dưới phải (x2, x10)
      const countText = HDTextHelper.createText(this, slotX + slotSize / 2 - 2, slotSize / 2 - 2, '', {
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#f3eddc',
        stroke: '#000000',
        strokeThickness: 2
      }).setOrigin(1, 1);
      this.quickSlotContainer.add(countText);
      this.inventorySlotCounts.push(countText);

      // Lưu tham chiếu slot cho quickSlotRefs
      const slotId = i === 0 ? 'poultice' : (i === 1 ? 'oil' : (i === 2 ? 'emergency' : (i === 3 ? 'lure' : `slot_${i + 1}`)));
      this.quickSlotRefs.push({
        id: slotId,
        key: `[${i + 1}]`,
        bg: g,
        label: keyText,
        x: slotX
      });

      // Vùng tương tác chuột Zone
      const hitZone = this.add.zone(slotX, 0, slotSize, slotSize).setInteractive({ useHandCursor: true });
      hitZone.on('pointerdown', () => {
        this.useOrSelectSlot(i);
      });
      hitZone.on('pointerover', () => {
        if (this.inventorySlotBaseImages[i]) {
          this.inventorySlotBaseImages[i].setTexture('ui_pack_slot_hover');
        }
        g.setTexture(invHoverKey);

        const curItem = this.inventorySlotData[i];
        if (curItem && curItem.itemId) {
          ItemTooltipHelper.getInstance().show(this, 640 + slotX, 688 - 140, curItem.itemId);
        } else {
          this.showCompactBottomTooltip(640 + slotX, 688 - 60, `Ô Túi Đồ [${i + 1}]`, 'Ô đang trống', '#a0aec0');
        }
      });
      hitZone.on('pointerout', () => {
        if (this.inventorySlotBaseImages[i]) {
          this.inventorySlotBaseImages[i].setTexture(
            i === this.selectedQuickSlotIndex ? 'ui_pack_slot_selected' : 'ui_pack_slot_idle'
          );
        }
        g.setTexture(invIdleKey);

        ItemTooltipHelper.getInstance().hide();
        this.hideCompactBottomTooltip();
      });

      this.quickSlotContainer.add(hitZone);
      this.inventorySlotZones.push(hitZone);
    }

    // Gán biến tham chiếu backward compatibility
    this.poulticeCountText = this.inventorySlotCounts[0];
    this.oilCountText = this.inventorySlotCounts[1];
    this.emergencyCountText = this.inventorySlotCounts[2];
    this.lureCountText = this.inventorySlotCounts[3];

    // 3. 4 Ô Trang Bị Cá Nhân bên phải (BODY, FEET, BACK, CHARM)
    const equipSlots: Array<{ slot: EquipmentSlot; label: string; defaultIcon: string }> = [
      { slot: 'body', label: 'BODY', defaultIcon: '🧥' },
      { slot: 'feet', label: 'FEET', defaultIcon: '👢' },
      { slot: 'back', label: 'BACK', defaultIcon: '🎒' },
      { slot: 'charm', label: 'CHARM', defaultIcon: '🔔' }
    ];

    const equipStartX = 120;
    this.equipmentSlotGfx = {};
    this.equipmentSlotBaseImages = {};
    this.equipmentSlotDefaultIcons = {};
    this.equipmentSlotIcons = {};
    this.equipmentSlotZones = {};

    const eqIdleKey = this.ensureBakedUITexture('ui_hw_eq_slot_idle_v1', slotSize, slotSize, (g, pad) => {
      g.fillStyle(0x141018, 0.9);
      g.fillRoundedRect(pad, pad, slotSize, slotSize, 4);
      g.lineStyle(1.2, 0x524336, 0.85);
      g.strokeRoundedRect(pad, pad, slotSize, slotSize, 4);
    });
    const eqHoverKey = this.ensureBakedUITexture('ui_hw_eq_slot_hover_v1', slotSize, slotSize, (g, pad) => {
      g.fillStyle(0x241d28, 0.98);
      g.fillRoundedRect(pad, pad, slotSize, slotSize, 4);
      g.lineStyle(1.5, 0xf1c40f, 0.95);
      g.strokeRoundedRect(pad, pad, slotSize, slotSize, 4);
    });

    for (let i = 0; i < equipSlots.length; i++) {
      const eq = equipSlots[i];
      const slotX = equipStartX + i * (slotSize + gap);

      // V152-06B: Khung ô trang bị Pixel Art thật từ UI Pack
      if (this.textures.exists('ui_pack_slot_equip')) {
        const eqBase = this.add.image(slotX, 0, 'ui_pack_slot_equip').setDisplaySize(slotSize, slotSize);
        this.quickSlotContainer.add(eqBase);
        this.equipmentSlotBaseImages[eq.slot] = eqBase;
      }

      const g = this.add.image(slotX, 0, eqIdleKey);
      this.quickSlotContainer.add(g);
      this.equipmentSlotGfx[eq.slot] = g;

      // Nhãn loại trang bị mờ ở đỉnh ô
      const labelText = HDTextHelper.createText(this, slotX, -slotSize / 2 + 5, eq.label, {
        fontSize: '7.5px',
        fontStyle: 'bold',
        color: '#7a6855'
      }).setOrigin(0.5, 0);
      this.quickSlotContainer.add(labelText);

      // Icon trang bị ở giữa
      const iconText = HDTextHelper.createText(this, slotX, 3, eq.defaultIcon, {
        fontSize: '17px'
      }).setOrigin(0.5, 0.5);
      iconText.setAlpha(0.35);
      this.quickSlotContainer.add(iconText);
      this.equipmentSlotIcons[eq.slot] = iconText;

      // V152-06B: Icon trang bị Pixel Art thật từ UI Pack
      if (this.textures.exists(`ui_pack_equip_${eq.slot}`)) {
        const eqIcon = this.add.image(slotX, 3, `ui_pack_equip_${eq.slot}`).setDisplaySize(20, 20).setOrigin(0.5, 0.5).setAlpha(0.5);
        this.quickSlotContainer.add(eqIcon);
        this.equipmentSlotDefaultIcons[eq.slot] = eqIcon;
      }

      // Lưu tham chiếu slot
      this.quickSlotRefs.push({
        id: `equip_${eq.slot}`,
        key: eq.label,
        bg: g,
        label: labelText,
        x: slotX
      });

      // Vùng tương tác chuột
      const hitZone = this.add.zone(slotX, 0, slotSize, slotSize).setInteractive({ useHandCursor: true });
      hitZone.on('pointerdown', () => {
        AudioManager.getInstance().playInteract();
        this.toggleEquipment();
      });
      hitZone.on('pointerover', () => {
        g.setTexture(eqHoverKey);

        const equippedId = EquipmentSystem.getInstance().getEquipped(eq.slot);
        if (equippedId) {
          ItemTooltipHelper.getInstance().show(this, 640 + slotX, 688 - 140, equippedId);
        } else {
          this.showCompactBottomTooltip(
            640 + slotX,
            688 - 60,
            `Ô Trang Bị [${eq.label}]`,
            'Đang trống. Nhấp để mở Bảng Trang Bị [B]',
            '#baa892'
          );
        }
      });
      hitZone.on('pointerout', () => {
        this.updateBottomBarEquipment();
        ItemTooltipHelper.getInstance().hide();
        this.hideCompactBottomTooltip();
      });

      this.quickSlotContainer.add(hitZone);
      this.equipmentSlotZones[eq.slot] = hitZone;
    }

    this.redrawQuickSlotHighlights();
  }

  /**
   * V15-50: Taskbar Biểu Tượng Dọc mép trái màn hình (phong cách Don't Starve)
   * 6 ô biểu tượng vuông kết nối với nhau:
   * 1. [I / C] Chế Tạo (Icon búa & rìu)
   * 2. [J] Sổ Tay Lữ Khách (Icon cuốn sổ da)
   * 3. [F] Bật/Tắt Đèn Lồng (Icon đèn lồng phát sáng khi bật)
   * 4. [N] Mở Rộng La Bàn / Bản Đồ (Icon la bàn)
   * 5. [F8] Thoát Kẹt An Toàn (Icon đôi giày/mũi tên)
   * 6. [ESC] Hệ Thống & Tạm Dừng (Icon bánh răng)
   */
  private buildVerticalTaskbar(): void {
    this.verticalTaskbarContainer = this.add.container(24, 214);
    this.verticalTaskbarContainer.setScale(0.78);
    this.verticalTaskbarContainer.setDepth(8000);

    const barW = 42;
    const barH = 266;

    const btnSize = 33;
    const gap = 4;
    const startY = -barH / 2 + 5 + btnSize / 2;

    // Nền cột sắt rèn Gothic nối liền 7 ô + các khớp nối đồng cổ (cache 1 Image duy nhất)
    const vbarTexKey = this.ensureBakedUITexture('ui_hw_vbar_frame_v4_gothic', barW, barH, (g, pad) => {
      const cx = barW / 2 + pad;
      const cy = barH / 2 + pad;
      drawGothicPanel(g, pad, pad, barW, barH, {
        fillColor: GOTHIC_COLORS.bgPanel,
        fillAlpha: 0.95,
        borderColor: GOTHIC_COLORS.bronze,
        radius: 6,
        rivets: false,
        topAccent: false
      });

      g.fillStyle(GOTHIC_COLORS.bronzeBright, 0.9);
      g.fillRect(pad + 3, pad + 3, 2, 2);
      g.fillRect(pad + barW - 5, pad + 3, 2, 2);
      g.fillRect(pad + 3, pad + barH - 5, 2, 2);
      g.fillRect(pad + barW - 5, pad + barH - 5, 2, 2);

      for (let i = 0; i < 6; i++) {
        const btnY = startY + i * (btnSize + gap);
        const linkY = cy + btnY + btnSize / 2 + gap / 2;
        g.fillStyle(GOTHIC_COLORS.ironMid, 0.9);
        g.fillRect(cx - 3, linkY - 1.5, 6, 3);
        g.fillStyle(GOTHIC_COLORS.bronzeBright, 0.9);
        g.fillCircle(cx, linkY, 1.3);
      }
    });
    this.verticalTaskbarBg = this.add.image(0, 0, vbarTexKey);
    this.verticalTaskbarContainer.add(this.verticalTaskbarBg);

    // 7 nút chức năng chuẩn xác
    const taskbarButtons = [
      {
        id: 'craft',
        icon: '⚒️',
        key: 'I',
        title: '🔨 [I] Chế Tạo',
        shortcut: '[I] / [C]',
        desc: 'Bàn Chế Tạo: giã thảo dược, luyện hương trầm, mồi ném và trang bị.',
        action: () => this.toggleCrafting()
      },
      {
        id: 'skills',
        icon: '⚔️',
        key: 'U',
        title: '⚔️ [U] Cây Kỹ Năng',
        shortcut: '[U]',
        desc: 'Con Đường Lời Thề: mở khóa nội tại, xem biểu tượng và gán kỹ năng [T]/[G].',
        action: () => this.toggleSkillTree()
      },
      {
        id: 'journal',
        icon: '📖',
        key: 'J',
        title: '📖 Sổ Tay Lữ Khách',
        shortcut: '[J]',
        desc: 'Theo dõi nhiệm vụ, mảnh ký ức thức tỉnh, sinh vật rừng và bản đồ.',
        action: () => this.toggleJournal()
      },
      {
        id: 'lantern',
        icon: '✨',
        key: 'F',
        title: '✨ Hào Quang Hộ Tâm',
        shortcut: '[F]',
        desc: 'Bật/Tắt quầng sáng ấm áp để xua tan bóng tối và bảo vệ Tinh Thần (Tiêu hao Thể Lực).',
        action: () => this.events.emit('ui_toggle_lantern')
      },
      {
        id: 'map',
        icon: '🧭',
        key: 'N',
        title: '🧭 La Bàn & Bản Đồ',
        shortcut: '[N]',
        desc: 'Mở rộng la bàn định vị hoặc bản đồ giấy da thế giới.',
        action: () => this.toggleWorldMap()
      },
      {
        id: 'unstuck',
        icon: '🥾',
        key: 'F8',
        title: '🥾 Thoát Kẹt An Toàn',
        shortcut: '[F8]',
        desc: 'Dịch chuyển khẩn cấp về vị trí an toàn gần nhất nếu bị kẹt vào vật cản.',
        action: () => {
          const gameScene = this.scene.get('GameScene') as any;
          if (gameScene && typeof gameScene.emergencyUnstuckPlayer === 'function') {
            gameScene.emergencyUnstuckPlayer();
          } else {
            this.showPopupMessage('Đang kiểm tra gỡ kẹt an toàn...');
          }
        }
      },
      {
        id: 'pause',
        icon: '⚙️',
        key: 'ESC',
        title: '⚙️ Hệ Thống & Tạm Dừng',
        shortcut: '[ESC]',
        desc: 'Tạm dừng cuộc chơi, lưu dữ liệu, điều chỉnh âm lượng và đồ họa.',
        action: () => this.togglePause()
      }
    ];

    const tbBtnIdleKey = this.ensureBakedUITexture('ui_hw_tb_btn_idle_v1', btnSize, btnSize, (g, pad) => {
      g.fillStyle(0x18110b, 0.88);
      g.fillRoundedRect(pad, pad, btnSize, btnSize, 4);
      g.lineStyle(1.2, 0x5c4224, 0.85);
      g.strokeRoundedRect(pad, pad, btnSize, btnSize, 4);
    });
    const tbBtnActiveKey = this.ensureBakedUITexture('ui_hw_tb_btn_active_v1', btnSize, btnSize, (g, pad) => {
      g.fillStyle(0x281d13, 0.98);
      g.fillRoundedRect(pad, pad, btnSize, btnSize, 4);
      g.lineStyle(1.6, 0xf1c40f, 0.98);
      g.strokeRoundedRect(pad, pad, btnSize, btnSize, 4);
    });
    const tbLanternGlowKey = this.ensureBakedUITexture('ui_hw_tb_lantern_glow_v1', btnSize, btnSize, (g, pad) => {
      g.fillStyle(0xf39c12, 0.35);
      g.fillRoundedRect(pad, pad, btnSize, btnSize, 4);
      g.lineStyle(1.5, 0xf39c12, 0.95);
      g.strokeRoundedRect(pad, pad, btnSize, btnSize, 4);
    });

    this.taskbarButtonGfx = [];
    this.taskbarButtonsData = [];

    for (let i = 0; i < taskbarButtons.length; i++) {
      const btn = taskbarButtons[i];
      const btnY = startY + i * (btnSize + gap);

      const g = this.add.image(0, btnY, tbBtnIdleKey);
      this.verticalTaskbarContainer.add(g);
      this.taskbarButtonGfx.push(g);
      this.taskbarButtonsData.push({
        id: btn.id,
        g,
        btnY,
        btnSize,
        title: btn.title,
        shortcut: btn.shortcut,
        desc: btn.desc
      });

      if (btn.id === 'lantern') {
        this.taskbarLanternGlow = this.add.image(0, btnY, tbLanternGlowKey).setVisible(false);
        this.verticalTaskbarContainer.add(this.taskbarLanternGlow);
      }

      // Icon ở giữa
      const icon = HDTextHelper.createText(this, 0, btnY, btn.icon, {
        fontSize: '16px'
      }).setOrigin(0.5, 0.5);
      this.verticalTaskbarContainer.add(icon);

      if (btn.id === 'lantern') {
        this.taskbarLanternIcon = icon;
      }

      // Nhãn phím tắt góc trên phải
      const keyLabel = HDTextHelper.createText(this, btnSize / 2 - 2, btnY - btnSize / 2 + 1, btn.key, {
        fontSize: '7.5px',
        fontStyle: 'bold',
        color: '#e5a93c',
        stroke: '#000000',
        strokeThickness: 1.5
      }).setOrigin(1, 0);
      this.verticalTaskbarContainer.add(keyLabel);

      // Vùng click & hover
      const hitZone = this.add.zone(0, btnY, btnSize, btnSize).setInteractive({ useHandCursor: true });
      hitZone.on('pointerdown', () => {
        AudioManager.getInstance().playInteract();
        btn.action();
      });
      hitZone.on('pointerover', () => {
        g.setTexture(tbBtnActiveKey);

        this.showTaskbarTooltip(62, 266 + btnY - 25, btn.title, btn.shortcut, btn.desc);
      });
      hitZone.on('pointerout', () => {
        const isActive = this.isTaskbarButtonActive(btn.id);
        g.setTexture(isActive ? tbBtnActiveKey : tbBtnIdleKey);

        this.hideTaskbarTooltip();
      });

      this.verticalTaskbarContainer.add(hitZone);
    }

    this.updateTaskbarLanternState();
    this.updateVerticalTaskbarStates();
  }

  public isTaskbarButtonActive(id: string): boolean {
    switch (id) {
      case 'craft':
        return !!this.craftingModal && this.craftingModal.isOpen;
      case 'journal':
        return !!this.journalModal && this.journalModal.isOpen;
      case 'lantern':
        return !!this.playerState?.stats?.isLanternOn;
      case 'map':
        return !!this.parchmentWorldMapModal && this.parchmentWorldMapModal.isOpen;
      case 'pause':
        return !!this.pauseModal && this.pauseModal.isOpen;
      default:
        return false;
    }
  }

  public updateVerticalTaskbarStates(): void {
    if (!this.taskbarButtonsData || this.taskbarButtonsData.length === 0) return;
    for (const b of this.taskbarButtonsData) {
      const isActive = this.isTaskbarButtonActive(b.id);
      const texKey = isActive ? 'ui_hw_tb_btn_active_v1' : 'ui_hw_tb_btn_idle_v1';
      if (b.g.texture?.key !== texKey && this.textures.exists(texKey)) {
        b.g.setTexture(texKey);
      }
    }
    this.updateTaskbarLanternState();
  }

  /**
   * Cập nhật hào quang phát sáng của Đèn Lồng [F] trên Taskbar dọc khi bật/tắt
   */
  public updateTaskbarLanternState(): void {
    if (!this.taskbarLanternGlow || !this.playerState) return;
    const isLanternOn = !!this.playerState.stats.isLanternOn;
    if (this.taskbarLanternGlow.visible !== isLanternOn) {
      this.taskbarLanternGlow.setVisible(isLanternOn);
    }
    if (isLanternOn) {
      if (this.taskbarLanternIcon) this.taskbarLanternIcon.setAlpha(1.0);
    } else {
      if (this.taskbarLanternIcon) this.taskbarLanternIcon.setAlpha(0.6);
    }
  }

  /**
   * Hiển thị Tooltip thẻ gỗ nẹp đồng cho nút Taskbar dọc mép trái
   */
  public showTaskbarTooltip(x: number, y: number, title: string, shortcut: string, desc: string): void {
    this.hideTaskbarTooltip();
    const tooltipW = 230;
    const pad = 10;

    this.taskbarTooltipContainer = this.add.container(x, y);
    this.taskbarTooltipContainer.setScrollFactor(0);
    this.taskbarTooltipContainer.setDepth(9999);

    const titleText = HDTextHelper.createText(this, pad, pad, title, {
      fontSize: '12px',
      fontStyle: 'bold',
      color: '#f1c40f',
      stroke: '#000000',
      strokeThickness: 2
    });

    const keyText = HDTextHelper.createText(this, tooltipW - pad, pad, shortcut, {
      fontSize: '10px',
      fontStyle: 'bold',
      color: '#e67e22',
      stroke: '#000000',
      strokeThickness: 1.5
    }).setOrigin(1, 0);

    const descText = HDTextHelper.createText(this, pad, pad + 20, desc, {
      fontSize: '10.5px',
      color: '#d8cfbe',
      wordWrap: { width: tooltipW - pad * 2 },
      lineSpacing: 2
    });

    const tooltipH = pad + 20 + descText.height + pad;

    const bg = this.add.graphics();
    bg.fillStyle(0x100c08, 0.96);
    bg.fillRoundedRect(0, 0, tooltipW, tooltipH, 5);
    bg.lineStyle(1.5, 0x8c6d3b, 0.95);
    bg.strokeRoundedRect(0, 0, tooltipW, tooltipH, 5);
    bg.lineStyle(0.5, 0xd4af37, 0.4);
    bg.strokeRoundedRect(2, 2, tooltipW - 4, tooltipH - 4, 4);

    bg.fillStyle(0xb89058, 0.85);
    bg.fillRect(3, 3, 2, 2);
    bg.fillRect(tooltipW - 5, 3, 2, 2);
    bg.fillRect(3, tooltipH - 5, 2, 2);
    bg.fillRect(tooltipW - 5, tooltipH - 5, 2, 2);

    this.taskbarTooltipContainer.add([bg, titleText, keyText, descText]);
  }

  public hideTaskbarTooltip(): void {
    if (this.taskbarTooltipContainer) {
      this.taskbarTooltipContainer.destroy();
      this.taskbarTooltipContainer = undefined;
    }
  }

  /**
   * Hiển thị Tooltip thu gọn cho ô đáy màn hình khi ô trống
   */
  public showCompactBottomTooltip(screenX: number, screenY: number, title: string, subtitle: string, color: string = '#2ecc71'): void {
    this.hideCompactBottomTooltip();
    const tooltipW = 200;
    const pad = 8;

    this.bottomTooltipContainer = this.add.container(screenX - tooltipW / 2, screenY);
    this.bottomTooltipContainer.setScrollFactor(0);
    this.bottomTooltipContainer.setDepth(9999);

    const titleText = HDTextHelper.createText(this, tooltipW / 2, pad, title, {
      fontSize: '11.5px',
      fontStyle: 'bold',
      color: '#f1c40f',
      stroke: '#000000',
      strokeThickness: 2
    }).setOrigin(0.5, 0);

    const subText = HDTextHelper.createText(this, tooltipW / 2, pad + 18, subtitle, {
      fontSize: '10px',
      color: color,
      stroke: '#000000',
      strokeThickness: 1.5,
      wordWrap: { width: tooltipW - pad * 2 },
      align: 'center'
    }).setOrigin(0.5, 0);

    const tooltipH = pad + 18 + subText.height + pad;

    const bg = this.add.graphics();
    bg.fillStyle(0x100c08, 0.95);
    bg.fillRoundedRect(0, 0, tooltipW, tooltipH, 5);
    bg.lineStyle(1.2, 0x8c6d3b, 0.9);
    bg.strokeRoundedRect(0, 0, tooltipW, tooltipH, 5);

    this.bottomTooltipContainer.add([bg, titleText, subText]);
  }

  public hideCompactBottomTooltip(): void {
    if (this.bottomTooltipContainer) {
      this.bottomTooltipContainer.destroy();
      this.bottomTooltipContainer = undefined;
    }
  }

  /**
   * V15-50: Kích hoạt hoặc chọn ô Túi Đồ [1]..[8]
   */
  public useOrSelectSlot(index: number): void {
    this.selectQuickSlot(index);
    const slot = this.inventorySlotData[index];
    if (!slot || !slot.itemId) return;

    const itemId = slot.itemId;
    if (itemId === 'item_herbal_poultice') {
      this.tryConsumePoultice();
    } else if (itemId === 'item_lantern_oil') {
      this.tryConsumeLanternOil();
    } else if (itemId === 'food_calming_tea' || itemId === 'item_resin_flare') {
      this.tryUseEmergencySurvivalItem();
    } else if (itemId === 'item_noise_lure') {
      this.events.emit('ui_throw_lure');
    } else if (itemId === 'food_roasted_mushroom') {
      if (this.playerState.useItem('food_roasted_mushroom')) {
        AudioManager.getInstance().playPoulticeHeal();
        this.playerState.stats.health = Math.min(this.playerState.stats.maxHealth, this.playerState.stats.health + 15);
        this.playerState.stats.stamina = Math.min(this.playerState.stats.maxStamina, this.playerState.stats.stamina + 20);
        this.playerState.emit('stats_changed');
        this.showPopupMessage('✔ Đã ăn Nấm Nướng (+15 Máu, +20 Thể Lực)');
        this.updateQuickSlotCounts();
      }
    } else if (itemId === 'food_forest_root_soup') {
      if (this.playerState.useItem('food_forest_root_soup')) {
        AudioManager.getInstance().playPoulticeHeal();
        this.playerState.stats.health = Math.min(this.playerState.stats.maxHealth, this.playerState.stats.health + 30);
        this.playerState.stats.stamina = Math.min(this.playerState.stats.maxStamina, this.playerState.stats.stamina + 30);
        this.playerState.emit('stats_changed');
        this.showPopupMessage('✔ Đã dùng Súp Rễ Rừng (+30 Máu, +30 Thể Lực)');
        this.updateQuickSlotCounts();
      }
    } else if (itemId.startsWith('eqp_')) {
      const equipDef = EquipmentSystem.getInstance().getEquipmentDef(itemId);
      if (equipDef) {
        EquipmentSystem.getInstance().equip(equipDef.slot, itemId);
        this.showPopupMessage(`✔ Đã trang bị: ${equipDef.name}`);
        AudioManager.getInstance().playInteract();
        this.updateQuickSlotCounts();
      }
    } else {
      const meta = itemsData.items.find(i => i.id === itemId);
      const count = this.playerState.getItemCount(itemId);
      this.showPopupMessage(`📦 [${index + 1}] ${meta?.name || itemId} (x${count})`);
      AudioManager.getInstance().playUISelect();
    }
  }

  /**
   * V14-P8-02 / V15-24: Cụm nút nhanh đáy trái đã sáp nhập toàn diện vào thanh QuickSlot đáy duy nhất
   * Container giữ lại an toàn để tránh lỗi tham chiếu null
   */
  private buildQuickActionButtons(): void {
    this.quickActionButtonsContainer = this.add.container(0, 0);
    this.quickActionButtonsContainer.setDepth(8000);
  }

  public selectQuickSlot(target: number | string): void {
    let index = -1;
    if (typeof target === 'string') {
      index = this.quickSlotRefs.findIndex(s => s.id === target);
    } else {
      index = target;
    }
    if (index < 0 || index >= this.quickSlotRefs.length) return;
    this.selectedQuickSlotIndex = index;
    this.redrawQuickSlotHighlights();
  }

  public redrawQuickSlotHighlights(): void {
    if (!this.slotHighlightImg || this.quickSlotRefs.length === 0) return;
    const activeSlot = this.quickSlotRefs[this.selectedQuickSlotIndex];
    if (!activeSlot) {
      this.slotHighlightImg.setVisible(false);
      return;
    }

    this.slotHighlightImg.setPosition(activeSlot.x, 0).setVisible(true);

    // V152-06B: Cập nhật texture pixel art ô được chọn và ô thường
    for (let i = 0; i < this.inventorySlotBaseImages.length; i++) {
      const img = this.inventorySlotBaseImages[i];
      if (img) {
        img.setTexture(i === this.selectedQuickSlotIndex ? 'ui_pack_slot_selected' : 'ui_pack_slot_idle');
      }
    }
  }

  public update(time: number = 0, _delta: number = 0): void {
    if (this.promptWorldTarget && this.promptContainer && this.promptContainer.alpha > 0) {
      this.updatePromptPosition();
    }
    const gameScene = this.scene.get('GameScene') as any;
    const player = gameScene?.player;
    const pBody = player?.body as Phaser.Physics.Arcade.Body | undefined;
    const isPlayerMoving = Boolean(
      (player?.hasMovementInput?.()) ||
      (pBody && (Math.abs(pBody.velocity.x) > 8 || Math.abs(pBody.velocity.y) > 8))
    );
    if (isPlayerMoving || this.isAnyModalOpen || gameScene?.dialogueSystem?.isActive) {
      ItemTooltipHelper.getInstance().hide();
      this.hideCompactBottomTooltip();
    }
    this.updatePanicVignette(time);
    this.redrawStats(time, _delta); // Cập nhật mượt các thanh chỉ số & ghost trail theo thời gian thực
    this.updateBossBarTrails(_delta);
  }

  private updatePanicVignette(time: number = 0): void {
    if (!this.panicVignetteGraphics || !this.playerState) return;

    const sm = SettingsManager.getInstance();
    const isPanicEnabled = sm.isPanicEffectsEnabled();
    const isLightMotion = sm.isLightMotionEnabled();
    if (!isPanicEnabled && this.activeRedDangerTween) {
      this.activeRedDangerTween.stop();
      this.activeRedDangerTween = undefined;
      this.redDangerGraphics.clear();
    }

    const stats = this.playerState.stats;
    const composure = stats.composure;

    // V1.5.4 (HW-FIX-23 & HW-FX-31): Kiểm tra điều kiện An toàn: Làng an toàn, Fog Crossing hoặc Gần nguồn nhiệt / Lửa trại Sir Vaelen
    // Ban ngày (DAY) KHÔNG còn tự động được xem là vùng an toàn ngoài tự nhiên!
    const gameScene = this.scene.get('GameScene') as any;
    const playerX = gameScene?.player?.x ?? 0;
    const playerY = gameScene?.player?.y ?? 0;
    const currentZone = gameScene?.currentZoneId;

    const isNearWarmth = gameScene?.survivalSystem?.isNearWarmth
      ? gameScene.survivalSystem.isNearWarmth(playerX, playerY, currentZone)
      : false;
    const isSanctuaryCamp = CampSanctuarySystem.getInstance().isPlayerInSanctuary(playerX, playerY, currentZone);
    const isSafeVillageZone = isVillageSanctuary(currentZone) || (currentZone === 'fog_crossing');
    const isProtectedZone = isSafeVillageZone || isNearWarmth || isSanctuaryCamp;

    // Kiểm tra điều kiện trong trận Boss Miếu Chuông Phế Tích
    const isBossFight = gameScene?.isBossFightActive && currentZone === 'broken_bell_shrine';
    const survCfg = BALANCE_CONFIG.survival;
    const panicThreshold = isBossFight ? survCfg.composureBossCurseThreshold : survCfg.composureUneasyThreshold;
    const isSafeState = !isPanicEnabled || (!isBossFight && isProtectedZone) || composure >= panicThreshold;

    if (isSafeState) {
      this.lastPanicRenderKey = '';
      if (!isPanicEnabled || !isLightMotion) {
        if (this.isPanicVignetteActive || this.activePanicFadeTween) {
          this.activePanicFadeTween?.stop();
          this.activePanicFadeTween = undefined;
          this.panicVignetteGraphics.clear();
          this.panicVignetteGraphics.setAlpha(1);
        }
      } else if (this.isPanicVignetteActive) {
        this.activePanicFadeTween = this.tweens.add({
          targets: this.panicVignetteGraphics,
          alpha: 0,
          duration: 280,
          ease: 'Quad.easeOut',
          onComplete: () => {
            this.panicVignetteGraphics?.clear().setAlpha(1);
            this.activePanicFadeTween = undefined;
          }
        });
      }
      this.isPanicVignetteActive = false;
      return;
    }

    // Nếu quay lại trạng thái bất an khi đang trong quá trình fade-out: dừng tween và khôi phục alpha
    if (this.activePanicFadeTween) {
      this.activePanicFadeTween.stop();
      this.activePanicFadeTween = undefined;
      this.panicVignetteGraphics.setAlpha(1);
      this.lastPanicRenderKey = '';
    }

    const intensity = sm.getPanicIntensityMultiplier();
    const breath = isLightMotion ? Math.sin(time * 0.0022) * 0.5 : 0;
    const panicRenderKey = `${Math.round(composure * 100)}_${panicThreshold}_${intensity}_${isLightMotion ? Math.round(breath * 400) : 's'}`;
    if (this.isPanicVignetteActive && this.lastPanicRenderKey === panicRenderKey) {
      return;
    }
    this.lastPanicRenderKey = panicRenderKey;

    this.isPanicVignetteActive = true;
    this.panicVignetteGraphics.clear();

    // V15-06 & QA (0ceffa5): original UI palette and pulse levels, blended
    // over Sanity points at each threshold to avoid sudden changes.
    const fear = Phaser.Math.SmoothStep(30 - composure, 0, 3);
    const dread = Phaser.Math.SmoothStep(15 - composure, 0, 3);
    const pulseBase = Phaser.Math.Linear(Phaser.Math.Linear(0.10, 0.22, fear), 0.40, dread);
    const pulseAmp = Phaser.Math.Linear(Phaser.Math.Linear(0.04, 0.09, fear), 0.18, dread);
    // Bảng màu viền mép QA gốc: 0x0f040d (<45) -> 0x1c0612 (<30) -> 0x2e0610 (<15)
    const edgeColor = lerpColor(lerpColor(0x0f040d, 0x1c0612, fear), 0x2e0610, dread);

    // BUG-023: one slow phase at all Sanity levels, with half the original swing.
    const pulse = Math.max(0.04, pulseBase + pulseAmp * breath);
    const visibility = Phaser.Math.SmoothStep(panicThreshold - composure, 0, 2);
    const w = 1280;
    const h = 720;
    const g = this.panicVignetteGraphics;

    // Original five bands. The strongest band is only 14 px wide, and
    // inner bands fade toward the play area as in V15-06.
    const layers = [
      { inset: 0, thick: 14, alphaMult: 1.4 },
      { inset: 14, thick: 20, alphaMult: 1.0 },
      { inset: 34, thick: 26, alphaMult: 0.65 },
      { inset: 60, thick: 32, alphaMult: 0.35 },
      { inset: 92, thick: 38, alphaMult: 0.15 }
    ];
    for (const { inset, thick, alphaMult } of layers) {
      g.fillStyle(edgeColor, Math.min(0.72, pulse * alphaMult * intensity) * visibility);
      g.fillRect(inset, inset, w - inset * 2, thick);
      g.fillRect(inset, h - inset - thick, w - inset * 2, thick);
      g.fillRect(inset, inset + thick, thick, h - (inset + thick) * 2);
      g.fillRect(w - inset - thick, inset + thick, thick, h - (inset + thick) * 2);
    }

    // HW-TASK-2 / Classic Sanity 2.1: Phục hồi hình học ba tầng tam giác đa sắc từ QA (0ceffa5)
    // Tầng 1: Outer Crimson (0x280712)
    // Tầng 2: Mid Crimson-Black (0x18030b)
    // Tầng 3: Deep Corner Void (0x0a0105)
    // Thay thế 1 tam giác phẳng đơn sắc bằng cấu trúc 3 tầng quang học có chiều sâu,
    // kết hợp SmoothStep chống pop-in, tôn trọng Reduced Motion và Light Motion.
    if (composure < 38) {
      const tProg = Phaser.Math.Clamp((38 - composure) / 28, 0, 1);
      const tendrilFactor = Math.pow(tProg, 0.72);
      const cornerVisibility = Phaser.Math.SmoothStep(38 - composure, 0, 2);

      // Độ vươn góc tái tạo chuẩn xác QA (từ 75px lên 225px tại Sanity 11 và tối đa 245px tại Sanity 0)
      const baseCorner = Math.round(Phaser.Math.Linear(75, 245, tendrilFactor));
      const pulseCorner = isLightMotion ? baseCorner + Math.round(pulse * 18 * tendrilFactor) : baseCorner;

      // Tầng 1: Quầng đỏ thẫm ngoài cùng (Outer Crimson Glow - 0x280712)
      const c1Size = pulseCorner;
      const c1Alpha = Math.min(0.60, (0.18 + tendrilFactor * 0.36) * intensity) * cornerVisibility;
      g.fillStyle(0x280712, c1Alpha);
      g.fillTriangle(0, 0, c1Size, 0, 0, c1Size);
      g.fillTriangle(w, 0, w - c1Size, 0, w, c1Size);
      g.fillTriangle(0, h, c1Size, h, 0, h - c1Size);
      g.fillTriangle(w, h, w - c1Size, h, w, h - c1Size);

      // Tầng 2: Khối bóng tối đỏ đen thẫm (Mid Crimson-Black - 0x18030b, 72% size)
      const c2Size = Math.round(pulseCorner * 0.72);
      const c2Alpha = Math.min(0.80, (0.30 + tendrilFactor * 0.48) * intensity) * cornerVisibility;
      g.fillStyle(0x18030b, c2Alpha);
      g.fillTriangle(0, 0, c2Size, 0, 0, c2Size);
      g.fillTriangle(w, 0, w - c2Size, 0, w, c2Size);
      g.fillTriangle(0, h, c2Size, h, 0, h - c2Size);
      g.fillTriangle(w, h, w - c2Size, h, w, h - c2Size);

      // Tầng 3: Tâm điểm đen sâu thẳm ở 4 góc (Deep Corner Void - 0x0a0105, 45% size)
      const c3Size = Math.round(pulseCorner * 0.45);
      const c3Alpha = Math.min(0.96, (0.45 + tendrilFactor * 0.50) * intensity) * cornerVisibility;
      g.fillStyle(0x0a0105, c3Alpha);
      g.fillTriangle(0, 0, c3Size, 0, 0, c3Size);
      g.fillTriangle(w, 0, w - c3Size, 0, w, c3Size);
      g.fillTriangle(0, h, c3Size, h, 0, h - c3Size);
      g.fillTriangle(w, h, w - c3Size, h, w, h - c3Size);
    }

    // Cảnh báo HUD khi bước vào các ngưỡng nguy hiểm (quản lý tập trung, cooldown rõ ràng)
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (composure < survCfg.composurePanicThreshold + 5) {
      // Ngưỡng Hoảng Loạn Nguy Kịch (<15/100): Cảnh báo tâm trí rạn nứt + nhịp thở hoảng loạn
      if (now - this.lastPanicWarningTime > 16000) {
        this.lastPanicWarningTime = now;
        this.showPopupMessage('⚠️ Tâm trí đang rạn nứt... Hãy tìm ánh lửa ngay!');
        AudioManager.getInstance().playUneasyBreathing();
      }
    } else if (composure < survCfg.composureUneasyThreshold - 5) {
      // Ngưỡng Bất An & Sợ Hãi (15..34/100)
      if (now - this.lastDarknessWarningTime > 18000) {
        this.lastDarknessWarningTime = now;
        this.showPopupMessage('⚠️ Bóng tối đang gặm nhấm Tinh Thần! Hãy bật Vòng Sáng [F] hoặc tìm nguồn lửa!');
      }
    }
  }

  /**
   * V1.5 (BƯỚC V15-06): Tính toán hệ số tầm nhìn theo Bình Tâm (1.0 khi >= 50%, giảm dần về 0.45 khi chạm 0%)
   */
  public getComposureVisionFactor(): number {
    const comp = this.playerState?.stats?.composure ?? 100;
    if (comp >= 50) return 1.0;
    return Phaser.Math.Linear(0.45, 1.0, Math.max(0, comp / 50));
  }

  /**
   * V15-47 & V1.5.3 (BUG-023 FIX): Kích hoạt viền đỏ cảnh báo nguy hiểm độc lập (Red Danger Vignette Flash)
   * Sử dụng tween mượt mà trên redDangerGraphics riêng biệt, triệt tiêu hoàn toàn nhấp nháy strobe đỏ-đen.
   */
  public triggerRedDangerVignetteFlash(): void {
    const settings = SettingsManager.getInstance();
    if (!this.redDangerGraphics || !settings.isPanicEffectsEnabled()) return;
    const g = this.redDangerGraphics;
    const w = 1280;
    const h = 720;

    // Hủy tween cũ nếu có để chống chồng chéo
    if (this.activeRedDangerTween) {
      this.activeRedDangerTween.stop();
      this.activeRedDangerTween = undefined;
    }

    g.clear();
    g.setAlpha(1);

    // Vẽ viền đỏ cảnh báo dịu mắt một lần duy nhất
    const edgeThickness = 36;
    g.fillStyle(0x8b101e, 0.42);
    g.fillRect(0, 0, w, edgeThickness);
    g.fillRect(0, h - edgeThickness, w, edgeThickness);
    g.fillRect(0, edgeThickness, edgeThickness, h - edgeThickness * 2);
    g.fillRect(w - edgeThickness, edgeThickness, edgeThickness, h - edgeThickness * 2);

    // 4 góc tam giác mềm
    g.fillStyle(0x6b0a14, 0.52);
    const cSize = 110;
    g.fillTriangle(0, 0, cSize, 0, 0, cSize);
    g.fillTriangle(w, 0, w - cSize, 0, w, cSize);
    g.fillTriangle(0, h, cSize, h, 0, h - cSize);
    g.fillTriangle(w, h, w - cSize, h, w, h - cSize);

    const duration = settings.isReducedMotionPreferred() ? 180 : 380;

    this.activeRedDangerTween = this.tweens.add({
      targets: g,
      alpha: 0,
      duration: duration,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (g) g.clear();
        this.activeRedDangerTween = undefined;
      }
    });
  }

  /**
   * C4-14-B04: Hiệu ứng viền vàng ấm áp khi trở về Sanctuary làng Bellhollow an toàn
   */
  public triggerSanctuaryReliefGlow(): void {
    if (!this.sanctuaryGlowGraphics) return;
    this.sanctuaryGlowGraphics.clear();
    const w = 1280;
    const h = 720;
    this.sanctuaryGlowGraphics.lineStyle(18, 0xf39c12, 0.22);
    this.sanctuaryGlowGraphics.strokeRect(9, 9, w - 18, h - 18);
    this.sanctuaryGlowGraphics.lineStyle(8, 0xffe082, 0.35);
    this.sanctuaryGlowGraphics.strokeRect(4, 4, w - 8, h - 8);

    this.tweens.add({
      targets: this.sanctuaryGlowGraphics,
      alpha: { from: 1, to: 0 },
      duration: 1600,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (this.sanctuaryGlowGraphics) {
          this.sanctuaryGlowGraphics.clear();
        }
      }
    });
  }

  private updatePromptPosition(): void {
    if (!this.promptWorldTarget || !this.promptContainer) return;
    const gameScene = this.scene.get('GameScene') as any;
    if (gameScene && gameScene.cameras && gameScene.cameras.main) {
      const cam = gameScene.cameras.main;
      const sx = (this.promptWorldTarget.x - cam.worldView.x) * cam.zoom;
      const sy = (this.promptWorldTarget.y - cam.worldView.y) * cam.zoom - 36;
      // C4-12-30 & HW-DEV05-UIUX-01 (M2): Khoảng cách an toàn + làm tròn nguyên pixel chống rung giật
      this.promptContainer.setPosition(
        Math.round(Phaser.Math.Clamp(sx, 180, 1100)),
        Math.round(Phaser.Math.Clamp(sy, 64, 620))
      );
      if (this.promptText) {
        this.promptText.setPosition(0, 0);
      }
    }
  }

  public tryConsumePoultice(): boolean {
    const now = performance.now();
    if (now - this.lastPoulticeTime < 250) return false;
    this.lastPoulticeTime = now;

    if (this.playerState.getItemCount('item_herbal_poultice') <= 0) {
      this.showPopupMessage('⚠️ Chưa có Thuốc Đắp Thảo Mộc! Hãy giã thêm bằng [Phím I].');
      return false;
    }
    // C4-12-04: Kiểm tra nếu Máu và Tinh Thần đã đầy 100% thì không tiêu hao lãng phí
    if (
      this.playerState.stats.health >= this.playerState.stats.maxHealth &&
      this.playerState.stats.composure >= this.playerState.stats.maxComposure
    ) {
      this.showPopupMessage('💚 Máu và Tinh Thần đã đầy (100%), không cần dùng Thuốc Đắp!');
      return false;
    }
    if (this.playerState.useItem('item_herbal_poultice')) {
      AudioManager.getInstance().playPoulticeHeal();
      this.showPopupMessage('✔ Đã dùng Thuốc Đắp (+40 Máu, +25 Tinh Thần)');
      const gameScene = this.scene.get('GameScene') as any;
      if (gameScene && gameScene.player && typeof gameScene.player.playUseItem === 'function') {
        gameScene.player.playUseItem();
      }
      return true;
    }
    return false;
  }

  public tryConsumeLanternOil(): boolean {
    const now = performance.now();
    if (now - this.lastOilTime < 250) return false;
    this.lastOilTime = now;

    if (this.playerState.getItemCount('item_lantern_oil') <= 0) {
      this.showPopupMessage('⚠️ Chưa có Hương Trầm Tinh Thần! Hãy chế tạo bằng [Phím I] hoặc tại Bàn Chế Tạo.');
      return false;
    }
    // V15-54: Kiểm tra nếu Tinh Thần đã đầy 100% thì không tiêu hao lãng phí
    if (this.playerState.stats.composure >= this.playerState.stats.maxComposure) {
      this.showPopupMessage('✨ Tinh Thần đã đạt mức tối đa (100%), không cần dùng thêm!');
      return false;
    }
    if (this.playerState.useItem('item_lantern_oil')) {
      AudioManager.getInstance().playOilRefill();
      this.playerState.stats.composure = Math.min(
        this.playerState.stats.maxComposure,
        this.playerState.stats.composure + 25
      );
      this.playerState.emit('stats_changed');
      const nowC = Math.round(this.playerState.stats.composure);
      this.showPopupMessage(`✔ Đã thắp Hương Trầm Tinh Thần (+25 Tinh Thần • Hiện tại: ${nowC})`);
      this.updateQuickSlotCounts();
      const gameScene = this.scene.get('GameScene') as any;
      if (gameScene && gameScene.player && typeof gameScene.player.playUseItem === 'function') {
        gameScene.player.playUseItem();
      }
      return true;
    }
    return false;
  }

  public tryPlantResinFlare(): boolean {
    const gameScene = this.scene.get('GameScene') as any;
    if (gameScene && typeof gameScene.plantResinFlare === 'function') {
      return gameScene.plantResinFlare();
    }
    return false;
  }

  /**
   * V15-24: Sử dụng vật phẩm khẩn cấp ô số [3] (Trà Thảo Dược An Thần hoặc Đuốc Nhựa Thông)
   */
  public tryUseEmergencySurvivalItem(): boolean {
    const now = performance.now();
    if (now - this.lastEmergencyTime < 250) return false;
    this.lastEmergencyTime = now;

    const teaCount = this.playerState.getItemCount('food_calming_tea');
    const flareCount = this.playerState.getItemCount('item_resin_flare');

    if (teaCount <= 0 && flareCount <= 0) {
      this.showPopupMessage('⚠️ Chưa có Trà An Thần hoặc Đuốc Nhựa Thông!');
      return false;
    }

    // Nếu có Trà An Thần và người chơi cần hồi phục Tinh Thần (hoặc không có Đuốc)
    if (teaCount > 0 && (this.playerState.stats.composure < this.playerState.stats.maxComposure || flareCount <= 0)) {
      if (this.playerState.stats.composure >= this.playerState.stats.maxComposure) {
        this.showPopupMessage('🍵 Tinh Thần đã đầy (100%), không cần uống Trà!');
        return false;
      }
      if (this.playerState.useItem('food_calming_tea')) {
        AudioManager.getInstance().playPoulticeHeal();
        if (this.playerState.stats.temperature !== undefined) {
          this.playerState.stats.temperature = Math.min(100, (this.playerState.stats.temperature || 80) + 15);
        }
        this.showPopupMessage('🍵 Đã dùng Trà Thảo Dược (+40 Tinh Thần, +15° Thân Nhiệt)');
        const gameScene = this.scene.get('GameScene') as any;
        if (gameScene && gameScene.player && typeof gameScene.player.playUseItem === 'function') {
          gameScene.player.playUseItem();
        }
        this.redrawStats();
        this.updateQuickSlotCounts();
        return true;
      }
    }

    // Nếu có Đuốc Nhựa Thông Khẩn Cấp: cắm đuốc tạo quầng sáng cứu nạn
    if (flareCount > 0) {
      if (this.tryPlantResinFlare()) {
        this.updateQuickSlotCounts();
        return true;
      }
    }

    return false;
  }

  public updateQuickSlotCounts(): void {
    if (!this.playerState) return;

    const poulticeCount = this.playerState.getItemCount('item_herbal_poultice');
    const oilCount = this.playerState.getItemCount('item_lantern_oil');
    const lureCount = this.playerState.getItemCount('item_noise_lure');
    const teaCount = this.playerState.getItemCount('food_calming_tea');
    const flareCount = this.playerState.getItemCount('item_resin_flare');
    const emergencyTotal = teaCount + flareCount;

    // 1. Cập nhật dữ liệu 8 ô Túi Đồ
    this.inventorySlotData = this.getInventorySlotItems();

    for (let i = 0; i < 8; i++) {
      const slot = this.inventorySlotData[i];
      const iconTxt = this.inventorySlotIcons[i];
      const iconImg = this.inventorySlotImages[i];
      const countTxt = this.inventorySlotCounts[i];
      const keyTxt = this.inventorySlotKeyTexts[i];

      const baseImg = this.inventorySlotBaseImages[i];
      const slotBg = this.inventorySlotGfx[i];

      if (!slot || !slot.itemId) {
        if (iconTxt) iconTxt.setText('').setAlpha(1.0);
        if (iconImg) iconImg.clearTint().setVisible(false);
        if (countTxt) countTxt.setText('');
        if (keyTxt) keyTxt.setColor('#7a6855');
        if (baseImg) baseImg.clearTint().setAlpha(1.0);
        if (slotBg) slotBg.setAlpha(1.0);
      } else {
        const hasStock = slot.count > 0;
        // BUG-025: Hiển thị 100% biểu tượng Pixel Art sắc nét từ ItemIconHelper (chống emoji □)
        const iconRes = ItemIconHelper.resolveItemIcon(this, slot.itemId);
        if (iconImg) {
          if (iconRes.frame) {
            iconImg.setTexture(iconRes.texture, iconRes.frame);
          } else {
            iconImg.setTexture(iconRes.texture);
          }
          iconImg.setDisplaySize(22, 22);
          iconImg.setVisible(true);
          if (hasStock) {
            iconImg.clearTint();
            iconImg.setAlpha(1.0);
          } else {
            // HW-AG-FIX-08: Giữ binding ô nhưng làm mờ + xỉn màu rõ rệt khi hết đồ (x0)
            iconImg.setTint(0x5a6058);
            iconImg.setAlpha(0.24);
          }
        }
        if (baseImg) {
          if (hasStock) baseImg.clearTint().setAlpha(1.0);
          else baseImg.setTint(0x6d746b).setAlpha(0.65);
        }
        if (slotBg) {
          slotBg.setAlpha(hasStock ? 1.0 : 0.65);
        }
        if (iconTxt) iconTxt.setText('');
        if (countTxt) {
          // Ô [1] và [2] giữ binding khi hết đồ: hiển thị "—" xám thay cho "x0" gây hiểu nhầm
          if (hasStock) {
            countTxt.setText(`x${slot.count}`);
            countTxt.setColor('#2ecc71');
          } else if (i < 2) {
            countTxt.setText('—');
            countTxt.setColor('#737b71');
          } else {
            countTxt.setText('');
          }
        }
        if (keyTxt) {
          keyTxt.setColor(hasStock ? '#f1c40f' : '#6c736a');
        }
      }
    }

    // 2. Cập nhật 4 ô Trang Bị Cá Nhân
    this.updateBottomBarEquipment();

    // 3. Cập nhật trạng thái đèn lồng trên Taskbar dọc
    this.updateTaskbarLanternState();

    // 4. V15-50A: Đồng bộ lại trạng thái công thức ghim và thẻ nổi
    if (this.quickCraftSidebar) {
      this.quickCraftSidebar.refresh();
    }

    // Đồng bộ biến đếm backward compatibility
    this.lastPoulticeCount = poulticeCount;
    this.lastOilCount = oilCount;
    this.lastEmergencyCount = emergencyTotal;
    this.lastLureCount = lureCount;
  }

  /**
   * V15-50: Lấy danh sách 8 vật phẩm cho Hotbar túi đồ
   * Ưu tiên các dược phẩm sinh tồn cơ bản ở các ô đầu, các vật phẩm khác điền vào tiếp theo
   */
  private getInventorySlotItems(): Array<{ itemId: string | null; count: number }> {
    const slots: Array<{ itemId: string | null; count: number }> = [];
    if (!this.playerState) return slots;

    const invMap = this.playerState.inventory;
    const activeItems: Array<{ itemId: string; count: number }> = [];
    invMap.forEach((count, id) => {
      if (count > 0) {
        activeItems.push({ itemId: id, count });
      }
    });

    const priorityIds = [
      'item_herbal_poultice',
      'item_lantern_oil',
      'food_calming_tea',
      'item_resin_flare',
      'item_noise_lure'
    ];

    const assignedIds = new Set<string>();

    // Ô 0: Thuốc Đắp Thảo Mộc (luôn hiện diện ở ô [1])
    const poulticeCount = this.playerState.getItemCount('item_herbal_poultice');
    slots.push({ itemId: 'item_herbal_poultice', count: poulticeCount });
    assignedIds.add('item_herbal_poultice');

    // Ô 1: Hương Trầm Tinh Thần (luôn hiện diện ở ô [2])
    const oilCount = this.playerState.getItemCount('item_lantern_oil');
    slots.push({ itemId: 'item_lantern_oil', count: oilCount });
    assignedIds.add('item_lantern_oil');

    // Các vật phẩm ưu tiên khác nếu đang có trong túi đồ
    for (const pId of priorityIds) {
      if (slots.length >= 8) break;
      if (!assignedIds.has(pId)) {
        const count = this.playerState.getItemCount(pId);
        if (count > 0) {
          slots.push({ itemId: pId, count });
          assignedIds.add(pId);
        }
      }
    }

    // Điền các vật phẩm còn lại trong túi đồ vào các ô tiếp theo
    for (const item of activeItems) {
      if (slots.length >= 8) break;
      if (!assignedIds.has(item.itemId)) {
        slots.push(item);
        assignedIds.add(item.itemId);
      }
    }

    // Nếu chưa đủ 8 ô, điền ô trống
    while (slots.length < 8) {
      slots.push({ itemId: null, count: 0 });
    }

    return slots;
  }

  /**
   * V15-50: Cập nhật 4 ô Trang Bị Cá Nhân (BODY, FEET, BACK, CHARM) ở đáy màn hình
   */
  public updateBottomBarEquipment(): void {
    if (!this.equipmentSlotGfx) return;

    const equipSlots: Array<{ slot: EquipmentSlot; label: string; defaultIcon: string }> = [
      { slot: 'body', label: 'BODY', defaultIcon: '🧥' },
      { slot: 'feet', label: 'FEET', defaultIcon: '👢' },
      { slot: 'back', label: 'BACK', defaultIcon: '🎒' },
      { slot: 'charm', label: 'CHARM', defaultIcon: '🔔' }
    ];

    const slotSize = 42;
    const eqEquippedKey = this.ensureBakedUITexture('ui_hw_eq_slot_equipped_v1', slotSize, slotSize, (g, pad) => {
      g.fillStyle(0x241d15, 0.95);
      g.fillRoundedRect(pad, pad, slotSize, slotSize, 4);
      g.lineStyle(1.5, 0xd4af37, 0.95);
      g.strokeRoundedRect(pad, pad, slotSize, slotSize, 4);
    });
    const eqIdleKey = this.ensureBakedUITexture('ui_hw_eq_slot_idle_v1', slotSize, slotSize, (g, pad) => {
      g.fillStyle(0x141018, 0.9);
      g.fillRoundedRect(pad, pad, slotSize, slotSize, 4);
      g.lineStyle(1.2, 0x524336, 0.85);
      g.strokeRoundedRect(pad, pad, slotSize, slotSize, 4);
    });

    for (let i = 0; i < equipSlots.length; i++) {
      const eq = equipSlots[i];
      const g = this.equipmentSlotGfx[eq.slot];
      const iconTxt = this.equipmentSlotIcons[eq.slot];
      if (!g || !iconTxt) continue;

      const equippedId = EquipmentSystem.getInstance().getEquipped(eq.slot);
      const def = equippedId ? EquipmentSystem.getInstance().getEquipmentDef(equippedId) : undefined;

      if (def) {
        // Đang mặc trang bị: viền vàng kim hổ phách rực rỡ
        if (g.texture?.key !== eqEquippedKey) g.setTexture(eqEquippedKey);

        iconTxt.setText(eq.defaultIcon);
        iconTxt.setAlpha(1.0);
        if (this.equipmentSlotDefaultIcons[eq.slot]) {
          this.equipmentSlotDefaultIcons[eq.slot].setAlpha(1.0).setTint(0xffe082);
        }
        if (this.equipmentSlotBaseImages[eq.slot]) {
          this.equipmentSlotBaseImages[eq.slot].setTexture('ui_pack_slot_selected');
        }
      } else {
        // Ô đang trống: viền đồng tối mờ
        if (g.texture?.key !== eqIdleKey) g.setTexture(eqIdleKey);

        iconTxt.setText(eq.defaultIcon);
        iconTxt.setAlpha(0.35);
        if (this.equipmentSlotDefaultIcons[eq.slot]) {
          this.equipmentSlotDefaultIcons[eq.slot].setAlpha(0.4).clearTint();
        }
        if (this.equipmentSlotBaseImages[eq.slot]) {
          this.equipmentSlotBaseImages[eq.slot].setTexture('ui_pack_slot_equip');
        }
      }
    }
  }

  /**
   * V15-50: Bản đồ biểu tượng emoji/pixel art sắc nét cho từng vật phẩm
   */
  public getItemIconChar(itemId: string): string {
    const iconMap: Record<string, string> = {
      item_herbal_poultice: '🌿',
      item_lantern_oil: '🪔',
      food_calming_tea: '🍵',
      item_resin_flare: '🌲',
      item_noise_lure: '🔔',
      food_roasted_mushroom: '🍄',
      food_forest_root_soup: '🍲',
      res_dry_wood: '🌲',
      res_flint: '🪨',
      res_tree_resin: '💧',
      res_herbs: '🌱',
      seed_herbs: '🌰',
      seed_roots: '🌰',
      seed_mushroom: '🍄',
      seed_fiber: '🌾',
      res_forest_roots: '🥔',
      res_forest_mushroom: '🍄',
      res_tough_fiber: '🌾',
      mat_forest_rope: '🪢',
      mat_charcoal: '⬛',
      mat_runed_iron: '⚙️',
      mat_skull_fang: '🦴',
      mat_shadow_essence: '🔮',
      eqp_moss_cloak: '🧥',
      eqp_trail_boots: '👢',
      eqp_field_backpack: '🎒',
      eqp_bell_ward_charm: '🔔',
      wpn_walking_staff: '🦯',
      wpn_iron_spear: '🗡️',
      wpn_hunting_hatchet: '🪓',
      quest_bronze_clapper: '🔔',
      quest_corrupted_crest: '👑',
      lore_satyr_journal: '📜',
      item_knight_journal_page: '📜',
      relic_heart_of_roots: '💎'
    };

    if (iconMap[itemId]) return iconMap[itemId];
    const meta = itemsData.items.find((it: any) => it.id === itemId);
    if (!meta) return '📦';
    if (meta.category === 'consumable' || meta.category === 'food') return '🌿';
    if (meta.category === 'resource') return '🪵';
    if (meta.category === 'tool') return '🔧';
    if (meta.category === 'quest') return '👑';
    if (meta.category === 'lore') return '📜';
    return '📦';
  }

  /**
   * V15-24: Thu gọn hoặc mở rộng khung Nhiệm Vụ hiện tại góc trên phải
   */
  public toggleQuestCollapse(): void {
    this.isQuestCollapsed = !this.isQuestCollapsed;
    this.redrawQuestBox();
    this.updateQuestTracker();
  }

  public redrawQuestBox(): void {
    if (!this.questBg) return;
    const questBoxW = 288;
    const questBoxX = 1270 - questBoxW; // 982
    const questBoxY = 10;

    let bottomY = questBoxY + 72;
    if (this.questTrackerText && this.questTrackerText.height > 0) {
      bottomY = Math.max(bottomY, this.questTrackerText.y + this.questTrackerText.height);
    }
    if (this.questDirectionText && this.questDirectionText.text && this.questDirectionText.height > 0) {
      bottomY = Math.max(bottomY, this.questDirectionText.y + this.questDirectionText.height);
    }
    const dynamicH = Math.max(76, Math.ceil(bottomY - questBoxY + 10));
    const questBoxH = this.isQuestCollapsed ? 24 : dynamicH;

    if (this.textures.exists('ui_pack_panel_quest')) {
      if (!this.questBgSprite) {
        this.questBgSprite = this.add.image(questBoxX + questBoxW / 2, questBoxY + questBoxH / 2, 'ui_pack_panel_quest');
        this.questBgSprite.setDepth(7999);
        this.questBgSprite.setTint(0x7a6246);
        this.questBgSprite.setAlpha(0.36);
      }
      this.questBgSprite.setPosition(questBoxX + questBoxW / 2, questBoxY + questBoxH / 2);
      this.questBgSprite.setDisplaySize(questBoxW, questBoxH);
      this.questBgSprite.setVisible(this.hudVisible);
    }

    const questTexKey = this.ensureBakedUITexture(`ui_hw_quest_bg_${questBoxW}x${questBoxH}_v5_gothic`, questBoxW, questBoxH, (g, pad) => {
      drawGothicPanel(g, pad, pad, questBoxW, questBoxH, {
        fillColor: GOTHIC_COLORS.bgPanel,
        fillAlpha: 0.93,
        borderColor: GOTHIC_COLORS.bronze,
        radius: 6,
        rivets: questBoxH >= 40,
        topAccent: false
      });
      const headerH = Math.min(19, questBoxH - 6);
      if (headerH > 4) {
        g.fillStyle(GOTHIC_COLORS.bgPanelElevated, 0.95);
        g.fillRoundedRect(pad + 3, pad + 3, questBoxW - 6, headerH, { tl: 4, tr: 4, bl: 0, br: 0 });
      }
      if (questBoxH > 30) {
        g.lineStyle(1, GOTHIC_COLORS.bronze, 0.58);
        g.lineBetween(pad + 10, pad + 23, pad + questBoxW - 10, pad + 23);
      }
      g.fillStyle(GOTHIC_COLORS.bronzeBright, 0.9);
      g.fillRect(pad + 2, pad + 6, 2.5, Math.max(8, questBoxH - 12));
    });
    if (this.questBg.texture?.key !== questTexKey) {
      this.questBg.setTexture(questTexKey);
    }
    this.questBg.setPosition(questBoxX - 2, questBoxY - 2);

    if (this.questToggleBtn) {
      this.questToggleBtn.setText(this.isQuestCollapsed ? '▼' : '▲');
      this.questToggleBtn.setColor(this.isQuestCollapsed ? '#f1c40f' : '#e0c692');
    }

    if (this.zoneBadgeContainer) {
      this.zoneBadgeContainer.setPosition(questBoxX, questBoxY + questBoxH + 4);
    }

    const quest = QuestSystem.getInstance().getHUDQuestDisplay(this.playerState);
    const cleanHeader = quest.header.replace(/^📜\s*/, '').replace(/:$/, '');

    if (this.isQuestCollapsed) {
      if (this.questTitleText) this.questTitleText.setVisible(false);
      if (this.questDividerImg) this.questDividerImg.setVisible(false);
      if (this.questTrackerText) this.questTrackerText.setVisible(false);
      if (this.questDirectionText) this.questDirectionText.setVisible(false);
      if (this.questHeaderText) {
        this.questHeaderText.setText(`✦ [J] ${quest.title}`);
        this.questHeaderText.setPosition(questBoxX + 11, questBoxY + 5);
      }
    } else {
      if (this.questHeaderText) {
        this.questHeaderText.setText(`✦ ${cleanHeader}`);
        this.questHeaderText.setPosition(questBoxX + 11, questBoxY + 5);
      }
      if (this.questTitleText) this.questTitleText.setVisible(this.hudVisible);
      if (this.questDividerImg) this.questDividerImg.setVisible(this.hudVisible);
      if (this.questTrackerText) this.questTrackerText.setVisible(this.hudVisible);
      if (this.questDirectionText) this.questDirectionText.setVisible(this.hudVisible && Boolean(this.questDirectionText.text));
    }
  }

  public updateQuestTracker(): void {
    const quest = QuestSystem.getInstance().getHUDQuestDisplay(this.playerState);
    const cleanHeader = quest.header.replace(/^📜\s*/, '').replace(/:$/, '');

    if (this.isQuestCollapsed) {
      if (this.questHeaderText) {
        this.questHeaderText.setText(`✦ [J] ${quest.title}`);
      }
      return;
    }

    if (this.questHeaderText) {
      this.questHeaderText.setText(`✦ ${cleanHeader}`);
    }

    let layoutChanged = false;
    if (this.questTitleText) {
      const fullTitle = quest.title;
      if (this.lastQuestTitle !== fullTitle) {
        this.lastQuestTitle = fullTitle;
        this.questTitleText.setText(fullTitle);
        layoutChanged = true;
      }
    }

    if (this.questTrackerText) {
      const taskFormatted = quest.taskText ? quest.taskText.replace(/^☐\s*/, '◆ ') : '';
      if (this.lastQuestTaskText !== taskFormatted) {
        this.lastQuestTaskText = taskFormatted;
        this.questTrackerText.setText(taskFormatted);
        layoutChanged = true;
      }
    }

    if (this.questDirectionText) {
      const dirClean = quest.directionHint ? quest.directionHint.replace(/^[•▸↳]\s*/, '') : '';
      if (this.lastQuestDirectionHint !== dirClean) {
        this.lastQuestDirectionHint = dirClean;
        this.questDirectionText.setText(dirClean);
        this.questDirectionText.setVisible(this.hudVisible && !this.isQuestCollapsed && Boolean(dirClean));
        layoutChanged = true;
      }
    }

    if (layoutChanged && this.questTitleText && this.questTrackerText) {
      const divY = this.questTitleText.y + this.questTitleText.height + 5;
      if (this.questDividerImg) {
        this.questDividerImg.setY(divY);
      }
      this.questTrackerText.setY(divY + 6);
      if (this.questDirectionText) {
        this.questDirectionText.setY(this.questTrackerText.y + this.questTrackerText.height + 5);
      }
      this.redrawQuestBox();
    }
  }

  /**
   * V14-P8-02 / V15-24: Hoàn thiện widget Đồng Hồ Tròn 3 múi màu (DAY-NIGHT CIRCULAR CLOCK)
   * - Đặt tại (x: 704, y: 16, w: 208, h: 78) - giải phóng hoàn toàn tầm nhìn trung tâm đi lên phía Bắc
   * - 3 Múi màu: Ban Ngày 180s (Vàng hổ phách), Hoàng Hôn 90s (Cam hoàng hôn), Đêm Sương 90s (Xanh tím đêm)
   * - Kim đồng hồ xoay mượt theo thời gian thực (360s chu kỳ)
   * - Dòng nhãn trạng thái: "Ngày X — Mùa Sương Lạnh"
   */
  public updateTimeWidget(dayCount: number, timeOfDay: number, phase: TimePhase, _phaseProgress: number): void {
    if (!this.timeWidgetBg || !this.timeDayText || !this.timePhaseText || !this.timeClockGfx) return;

    const timeSec = Math.floor(timeOfDay);
    const dayChanged = dayCount !== this.lastRenderedDay;
    const phaseChanged = phase !== this.lastRenderedPhase;
    const timeChanged = timeSec !== this.lastRenderedTimeSec;

    if (!dayChanged && !phaseChanged && !timeChanged) return;

    this.lastRenderedDay = dayCount;
    this.lastRenderedPhase = phase;
    this.lastRenderedTimeSec = timeSec;

    const timeBoxX = 788;
    const timeBoxY = 10;

    const cfg = TIME_CONFIG.phases[phase] || TIME_CONFIG.phases.DAY;

    if (phaseChanged || dayChanged) {
      this.timeDayText.setText(`Ngày ${dayCount} · Sương Lạnh`);
      this.timePhaseText.setText(`${cfg.icon} ${cfg.vietnameseName.toUpperCase()}`);
      this.timePhaseText.setColor(cfg.colorHex);
    }

    const dayDur = TIME_CONFIG.phases.DAY.duration;
    const duskDur = TIME_CONFIG.phases.DUSK.duration;
    let elapsedInPhase = timeOfDay;
    if (phase === 'DUSK') elapsedInPhase = timeOfDay - dayDur;
    else if (phase === 'NIGHT') elapsedInPhase = timeOfDay - dayDur - duskDur;

    const elM = Math.floor(Math.max(0, elapsedInPhase) / 60);
    const elS = Math.floor(Math.max(0, elapsedInPhase) % 60);
    const totM = Math.floor(cfg.duration / 60);
    const totS = Math.floor(cfg.duration % 60);
    const elStr = `${elM}:${elS < 10 ? '0' : ''}${elS}`;
    const totStr = `${totM}:${totS < 10 ? '0' : ''}${totS}`;
    this.timeTimerText.setText(`⏳ ${elStr} / ${totStr}`);

    const phaseFillRatio = Phaser.Math.Clamp(elapsedInPhase / Math.max(1, cfg.duration), 0, 1);
    const phaseAccentColor = phase === 'DAY' ? 0xf2c94c : phase === 'DUSK' ? 0xe67e22 : 0x9b82f3;
    const pbX = timeBoxX + 58;
    const pbY = timeBoxY + 50;
    const pbW = 118;
    const pbH = 4;
    this.timeProgressBar.clear();
    this.timeProgressBar.fillStyle(0x06080d, 0.95);
    this.timeProgressBar.fillRoundedRect(pbX - 1, pbY - 1, pbW + 2, pbH + 2, 2);
    const pbFillW = Math.max(2, Math.round(pbW * phaseFillRatio));
    this.timeProgressBar.fillStyle(phaseAccentColor, 0.92);
    this.timeProgressBar.fillRoundedRect(pbX, pbY, pbFillW, pbH, 2);

    const clockCx = timeBoxX + 29;
    const clockCy = timeBoxY + 30;
    const clockR = 19;

    this.timeClockGfx.clear();

    const handAngle = -Math.PI / 2 + (Math.max(0, Math.min(360, timeOfDay)) / 360) * (Math.PI * 2);
    const handLen = clockR - 2.5;
    const tipX = clockCx + Math.cos(handAngle) * handLen;
    const tipY = clockCy + Math.sin(handAngle) * handLen;
    const tailX = clockCx - Math.cos(handAngle) * 4;
    const tailY = clockCy - Math.sin(handAngle) * 4;

    this.timeClockGfx.lineStyle(1.8, 0xfff6d6, 0.98);
    this.timeClockGfx.lineBetween(tailX, tailY, tipX, tipY);
    this.timeClockGfx.fillStyle(phaseAccentColor, 1.0);
    this.timeClockGfx.fillCircle(tipX, tipY, 2);
    this.timeClockGfx.fillStyle(0xd9b150, 1.0);
    this.timeClockGfx.fillCircle(clockCx, clockCy, 3);
    this.timeClockGfx.fillStyle(0x16120d, 1.0);
    this.timeClockGfx.fillCircle(clockCx, clockCy, 1.2);
  }

  /**
   * V1.4: Cập nhật 2 Huy hiệu trạng thái phụ (Độ Ẩm & Thân Nhiệt)
   * Hiển thị gọn gàng bên dưới cụm chỉ số sinh tồn (không thêm thanh đo mới)
   */
  public updateStatusBadges(moisture: number, temperature: number): void {
    if (!this.moistureBadgeBg || !this.temperatureBadgeBg) return;

    const m = Math.round(moisture);
    const t = Math.round(temperature);

    if (m === this.lastRenderedMoisture && t === this.lastRenderedTemperature) return;
    this.lastRenderedMoisture = m;
    this.lastRenderedTemperature = t;

    // 1. Huy hiệu Độ Ẩm (Moisture) tại Hàng phụ dưới khung chính (V15-54: x: 116, y: 98, w: 126, h: 22)
    // 0–29%: DRY (Khô ráo), 30–69%: DAMP (Ẩm ướt), 70–100%: SOAKED (Ướt sũng)
    const bX = 162;
    const bY = 77;
    const bW = 96;
    const bH = 17;

    let mLabel = `💧 Khô ráo (${m}%)`;
    let mColorHex = '#1abc9c';
    let mBgColor = 0x0f221c;
    let mBorderColor = 0x1abc9c;

    if (m >= 70) {
      mLabel = `🌊 Ướt sũng (${m}%)`;
      mColorHex = '#3498db';
      mBgColor = 0x12253a;
      mBorderColor = 0x2980b9;
    } else if (m >= 30) {
      mLabel = `💧 Ẩm ướt (${m}%)`;
      mColorHex = '#00cec9';
      mBgColor = 0x0e282a;
      mBorderColor = 0x00cec9;
    }

    const mTexKey = this.ensureBakedUITexture(`ui_hw_moist_${mBgColor.toString(16)}_${mBorderColor.toString(16)}_v1`, bW, bH, (g, pad) => {
      g.fillStyle(mBgColor, 0.88);
      g.fillRoundedRect(pad, pad, bW, bH, 4);
      g.lineStyle(1, mBorderColor, 0.75);
      g.strokeRoundedRect(pad, pad, bW, bH, 4);
    });
    if (this.moistureBadgeBg.texture?.key !== mTexKey) {
      this.moistureBadgeBg.setTexture(mTexKey);
    }

    if (this.moistureBadgeText) {
      this.moistureBadgeText.setText(mLabel);
      this.moistureBadgeText.setColor(mColorHex);
      this.moistureBadgeText.setPosition(bX + bW / 2, bY + bH / 2);
      this.moistureBadgeText.setOrigin(0.5, 0.5);
    }

    // 2. Huy hiệu Thân Nhiệt (Temperature) tại Hàng phụ dưới khung chính (V15-54: x: 248, y: 98, w: 142, h: 22)
    // >= 70: WARM (Ấm áp), 35–69: CHILLY (Se lạnh), <= 34: FREEZING (Lạnh cóng)
    const tX = 262;
    const tY = 77;
    const tW = 96;
    const tH = 17;

    let tLabel = `🔥 Ấm áp (${t}°)`;
    let tColorHex = '#f39c12';
    let tBgColor = 0x2b1c0a;
    let tBorderColor = 0xf39c12;

    if (t <= 34) {
      tLabel = `❄️ Cóng lạnh (${t}°)`;
      tColorHex = '#74b9ff';
      tBgColor = 0x0e1c2e;
      tBorderColor = 0x0984e3;
    } else if (t < 70) {
      tLabel = `🌡️ Se lạnh (${t}°)`;
      tColorHex = '#81ecec';
      tBgColor = 0x12242b;
      tBorderColor = 0x81ecec;
    }

    const tTexKey = this.ensureBakedUITexture(`ui_hw_temp_${tBgColor.toString(16)}_${tBorderColor.toString(16)}_v1`, tW, tH, (g, pad) => {
      g.fillStyle(tBgColor, 0.88);
      g.fillRoundedRect(pad, pad, tW, tH, 4);
      g.lineStyle(1, tBorderColor, 0.75);
      g.strokeRoundedRect(pad, pad, tW, tH, 4);
    });
    if (this.temperatureBadgeBg.texture?.key !== tTexKey) {
      this.temperatureBadgeBg.setTexture(tTexKey);
    }

    if (this.temperatureBadgeText) {
      this.temperatureBadgeText.setText(tLabel);
      this.temperatureBadgeText.setColor(tColorHex);
      this.temperatureBadgeText.setPosition(tX + tW / 2, tY + tH / 2);
      this.temperatureBadgeText.setOrigin(0.5, 0.5);
    }
  }

  public showZoneBanner(atmosphere: ZoneAtmosphere, force: boolean = false): void {
    const now = performance.now();
    // BUG-028: Chống nhấp nháy 2 banner liên tiếp khi đứng sát ranh giới (< 3500ms)
    if (!force && now - this.lastBannerShownTime < 3500) {
      if (this.lastBannerZoneTitle === atmosphere.titleVietnamese) {
        return;
      }
      // Đứng sát ranh giới đổi zone liên tục: Lên lịch hoãn để hiện banner sau khi người chơi dừng ổn định
      if (this.pendingBannerTimer) {
        this.pendingBannerTimer.remove();
      }
      const remainingCooldown = Math.max(200, 3600 - (now - this.lastBannerShownTime));
      this.pendingBannerTimer = this.time.delayedCall(remainingCooldown, () => {
        this.pendingBannerTimer = undefined;
        if (this.lastBannerZoneTitle !== atmosphere.titleVietnamese) {
          this.showZoneBanner(atmosphere);
        }
      });
      return;
    }

    if (this.pendingBannerTimer) {
      this.pendingBannerTimer.remove();
      this.pendingBannerTimer = undefined;
    }

    this.lastBannerShownTime = now;
    this.lastBannerZoneTitle = atmosphere.titleVietnamese;

    this.zoneTitleText.setText(atmosphere.titleVietnamese);
    this.zoneSubtitleText.setText(atmosphere.subTitleVietnamese);

    // V14-P8-12: Tự động tính chiều rộng khung viền dựa theo độ dài thực tế của chữ + lề an toàn >= 32px mỗi bên
    const maxTextW = Math.max(this.zoneTitleText.width, this.zoneSubtitleText.width);
    const bannerW = Math.max(420, maxTextW + 64);
    const bannerH = 54;

    this.zoneBannerBg.clear();
    // Nền gỗ tối bán trong suốt
    this.zoneBannerBg.fillStyle(0x120d09, 0.88);
    this.zoneBannerBg.fillRoundedRect(-bannerW / 2, -bannerH / 2, bannerW, bannerH, 8);
    // Viền đồng xỉn
    this.zoneBannerBg.lineStyle(1.6, 0x7a5e30, 0.95);
    this.zoneBannerBg.strokeRoundedRect(-bannerW / 2, -bannerH / 2, bannerW, bannerH, 8);
    // Đường viền bên trong ấm áp
    this.zoneBannerBg.lineStyle(1, 0x8a6d3b, 0.35);
    this.zoneBannerBg.strokeRoundedRect(-bannerW / 2 + 2, -bannerH / 2 + 2, bannerW - 4, bannerH - 4, 6);

    // 4 đinh tán đồng ở góc
    this.zoneBannerBg.fillStyle(0xb89058, 0.85);
    this.zoneBannerBg.fillRect(-bannerW / 2 + 3, -bannerH / 2 + 3, 2, 2);
    this.zoneBannerBg.fillRect(bannerW / 2 - 5, -bannerH / 2 + 3, 2, 2);
    this.zoneBannerBg.fillRect(-bannerW / 2 + 3, bannerH / 2 - 5, 2, 2);
    this.zoneBannerBg.fillRect(bannerW / 2 - 5, bannerH / 2 - 5, 2, 2);

    if (this.zoneBannerTween) {
      this.zoneBannerTween.stop();
      this.zoneBannerTween = undefined;
    }
    this.tweens.killTweensOf(this.zoneBannerContainer);
    this.zoneBannerContainer.setAlpha(0);

    this.zoneBannerTween = this.tweens.add({
      targets: this.zoneBannerContainer,
      alpha: 1,
      duration: 500,
      hold: 2400,
      yoyo: true,
      ease: 'Power2',
      onComplete: () => {
        this.zoneBannerTween = undefined;
      }
    });
    if (this.activePopup && this.activePopup.visible && this.activePopup.alpha > 0.02 && this.activePopup.y < 160) {
      this.activePopup.y = 172;
    }
  }

  public setInteractionPrompt(prompt: string | null, worldX?: number, worldY?: number, proximityAlpha: number = 1.0): void {
    if (this.isAnyModalOpen || !prompt) {
      if (this.lastPromptText !== null || (this.promptContainer && this.promptContainer.alpha > 0)) {
        this.promptWorldTarget = null;
        this.lastPromptText = null;
        this.lastPromptAlpha = 0;
        if (this.promptContainer) this.promptContainer.setAlpha(0);
        if (this.promptText) {
          this.promptText.setText('');
          this.promptText.setAlpha(0);
        }
      }
      return;
    }

    if (this.promptText && this.promptContainer && this.promptBg) {
      const clampedAlpha = Phaser.Math.Clamp(proximityAlpha, 0, 1);

      // C4-13-09: Dirty Checking - Chỉ setText và vẽ lại Graphics khi chuỗi prompt thay đổi
      if (this.lastPromptText !== prompt) {
        this.lastPromptText = prompt;
        this.promptText.setText(prompt);
        const textW = Math.ceil(this.promptText.width);
        const textH = Math.ceil(this.promptText.height);
        const padX = 18;
        const padY = 7;
        const pillW = Math.max(96, textW + padX * 2);
        const pillH = Math.max(28, textH + padY * 2);

        this.promptBg.clear();
        // HW-DEV05-UIUX-01 (M2): Khung nhãn tương tác sắt rèn Gothic chạm khắc + chấm kim cương đồng 2 đầu
        drawGothicPanel(this.promptBg, -pillW / 2, -pillH / 2, pillW, pillH, {
          fillColor: GOTHIC_COLORS.bgPanel,
          fillAlpha: 0.94,
          borderColor: GOTHIC_COLORS.bronzeBright,
          radius: 5,
          rivets: false,
          topAccent: true
        });
        // Hai hạt đồng nhỏ cân đối ở mép trái/phải
        const drawPip = (px: number) => {
          this.promptBg.fillStyle(GOTHIC_COLORS.bronzeGold, 0.92);
          this.promptBg.beginPath();
          this.promptBg.moveTo(px, -3);
          this.promptBg.lineTo(px + 3, 0);
          this.promptBg.lineTo(px, 3);
          this.promptBg.lineTo(px - 3, 0);
          this.promptBg.closePath();
          this.promptBg.fillPath();
        };
        drawPip(-pillW / 2 + 8);
        drawPip(pillW / 2 - 8);
      }

      // Chỉ cập nhật alpha khi có chênh lệch đáng kể tránh ghi đè liên tục
      if (Math.abs(this.lastPromptAlpha - clampedAlpha) > 0.015) {
        this.lastPromptAlpha = clampedAlpha;
        this.promptContainer.setAlpha(clampedAlpha);
        this.promptText.setAlpha(clampedAlpha);
      }

      if (worldX !== undefined && worldY !== undefined) {
        this.promptWorldTarget = { x: worldX, y: worldY };
        this.updatePromptPosition();
      } else {
        this.promptWorldTarget = null;
        this.promptContainer.setPosition(640, 616);
      }
    }
  }

  /**
   * Ẩn/Hiện thanh phím tắt, nhãn tương tác và HUD khi hộp thoại hoặc Modal mở/đóng (PASS T13, GATE 1B, C4-13-07)
   */
  public setDialogueActive(active: boolean): void {
    const shouldShowHUD = !active && !this.isAnyModalOpen;
    this.setHUDVisible(shouldShowHUD);
    if (this.quickSlotContainer) {
      this.quickSlotContainer.setVisible(shouldShowHUD);
    }
    if (this.verticalTaskbarContainer) {
      this.verticalTaskbarContainer.setVisible(shouldShowHUD);
    }
    if (this.quickCraftSidebar) {
      this.quickCraftSidebar.setVisible(shouldShowHUD);
    }
    if (this.quickActionButtonsContainer) {
      this.quickActionButtonsContainer.setVisible(shouldShowHUD);
    }
    if (active || this.isAnyModalOpen) {
      this.setInteractionPrompt(null);
      if (this.zoneBannerContainer) {
        this.zoneBannerContainer.setAlpha(0);
      }
    } else {
      this.redrawStats();
      this.updateQuestTracker();
      this.updateQuickSlotCounts();
      this.focusGameCanvas();
    }
  }

  /**
   * V15-48: Trả lại tiêu điểm cho canvas game khi người chơi đóng modal hoặc hội thoại
   */
  public focusGameCanvas(): void {
    focusGameCanvasSafely(this.game?.canvas);
  }

  public get isDialogueActive(): boolean {
    return !!(this.dialogueContainer && this.dialogueContainer.visible);
  }

  public get isAnyModalOpen(): boolean {
    return this.isDialogueActive ||
      Boolean(this.cinematicPilot?.isActive()) ||
      (!!this.craftingModal && this.craftingModal.isOpen) ||
      (!!this.journalModal && this.journalModal.isOpen) ||
      (!!this.pauseModal && this.pauseModal.isOpen) ||
      (!!this.gameOverModal && this.gameOverModal.isOpen) ||
      (!!this.storageChestModal && this.storageChestModal.isOpen) ||
      (!!this.campfireModal && this.campfireModal.isOpen) ||
      (!!this.cauldronModal && this.cauldronModal.isOpen) ||
      (!!this.equipmentModal && this.equipmentModal.isOpen) ||
      (!!this.parchmentWorldMapModal && this.parchmentWorldMapModal.isOpen) ||
      (!!this.tornPageModal && this.tornPageModal.isOpen) ||
      (!!this.skillTreeModal && this.skillTreeModal.isOpen);
  }

  /**
   * C4-13-03: Kích hoạt giao diện Game Over trên UIScene, ẩn toàn bộ prompt và đóng các modal khác
   */
  public showGameOverModal(reason?: string, scoreParams?: SubmitScoreParams): void {
    this.closeAllModalsForTransition();
    this.handleModalOpened();
    this.setInteractionPrompt(null);
    if (this.gameOverModal) {
      this.gameOverModal.open(reason, scoreParams);
    }
  }

  public closeAllModalsForTransition(): void {
    if (this.craftingModal && this.craftingModal.isOpen) this.craftingModal.close();
    if (this.journalModal && this.journalModal.isOpen) this.journalModal.close();
    if (this.pauseModal && this.pauseModal.isOpen) this.pauseModal.close();
    if (this.storageChestModal && this.storageChestModal.isOpen) this.storageChestModal.close();
    if (this.campfireModal && this.campfireModal.isOpen) this.campfireModal.close();
    if (this.cauldronModal && this.cauldronModal.isOpen) this.cauldronModal.close();
    if (this.equipmentModal && this.equipmentModal.isOpen) this.equipmentModal.close();
    if (this.parchmentWorldMapModal && this.parchmentWorldMapModal.isOpen) this.parchmentWorldMapModal.close();
    if (this.tornPageModal && this.tornPageModal.isOpen) this.tornPageModal.close();
    if (this.skillTreeModal && this.skillTreeModal.isOpen) this.skillTreeModal.close();
    this.hideDialogue();
    const gameScene = this.scene.get('GameScene') as any;
    if (gameScene && gameScene.player && typeof gameScene.player.resetAllInputState === 'function') {
      gameScene.player.resetAllInputState();
    }
  }

  public closeGameOverModal(): void {
    if (this.gameOverModal && this.gameOverModal.isOpen) {
      this.gameOverModal.close();
    }
    this.handleModalClosed();
  }

  /**
   * Ẩn/Hiện toàn bộ các thành phần HUD (Stat card, Stat bars, Icons, Lantern status, Quest Tracker, Quickslots, Prompt)
   * Sử dụng khi mở Modal / Hộp thoại hoặc Cutscene để triệt tiêu đè chữ (C4-13-07)
   */
  public setHUDVisible(visible: boolean): void {
    this.hudVisible = visible;
    if (!visible) this.bossHealthContainer?.setVisible(false);
    if (this.statCardSprite) this.statCardSprite.setVisible(visible);
    if (this.statCardBg) this.statCardBg.setVisible(visible);
    if (this.statCrestImg) this.statCrestImg.setVisible(visible);
    if (this.statDayBadgeText) this.statDayBadgeText.setVisible(visible);
    if (this.statDiamondDangerGfx) this.statDiamondDangerGfx.setVisible(visible);
    if (this.activeBuffBadgeText && !visible) this.activeBuffBadgeText.setVisible(false);
    if (this.playerNameText) this.playerNameText.setVisible(visible);
    if (this.statBarsGraphics) this.statBarsGraphics.setVisible(visible);
    for (const iconImg of this.statIconImages) {
      if (iconImg) iconImg.setVisible(visible);
    }
    if (this.healthValText) this.healthValText.setVisible(visible);
    if (this.staminaValText) this.staminaValText.setVisible(visible);
    if (this.runningStateText) this.runningStateText.setVisible(visible);
    if (this.oilValText) this.oilValText.setVisible(visible);
    if (this.composureValText) this.composureValText.setVisible(visible);
    if (this.lanternStatusBg) this.lanternStatusBg.setVisible(visible);
    if (this.lanternStatusText) this.lanternStatusText.setVisible(visible);
    if (this.questBg) this.questBg.setVisible(visible);
    if (this.questBgSprite) this.questBgSprite.setVisible(visible);
    if (this.questHeaderText) this.questHeaderText.setVisible(visible);
    if (this.questTitleText) this.questTitleText.setVisible(visible && !this.isQuestCollapsed);
    if (this.questDividerImg) this.questDividerImg.setVisible(visible && !this.isQuestCollapsed);
    if (this.questTrackerText) this.questTrackerText.setVisible(visible && !this.isQuestCollapsed);
    if (this.questDirectionText) this.questDirectionText.setVisible(visible && !this.isQuestCollapsed && Boolean(this.questDirectionText.text));
    if (this.questToggleBtn) this.questToggleBtn.setVisible(visible);
    if (this.questToggleZone?.input) this.questToggleZone.input.enabled = visible;
    if (this.zoneBadgeContainer) this.zoneBadgeContainer.setVisible(visible);
    if (this.quickSlotContainer) this.quickSlotContainer.setVisible(visible);
    if (this.verticalTaskbarContainer) this.verticalTaskbarContainer.setVisible(visible);
    if (this.quickCraftSidebar) this.quickCraftSidebar.setVisible(visible);
    if (this.promptContainer) this.promptContainer.setVisible(visible);
    if (this.promptText) this.promptText.setVisible(visible);
    if (this.zoneBannerContainer) this.zoneBannerContainer.setVisible(visible);
    if (this.activePopup) this.activePopup.setVisible(visible);
    // V1.4: Widget thời gian & Huy hiệu trạng thái phụ
    if (this.quickActionButtonsContainer) this.quickActionButtonsContainer.setVisible(visible);
    if (this.timeWidgetBg) this.timeWidgetBg.setVisible(visible);
    if (this.timeClockDialImg) this.timeClockDialImg.setVisible(visible);
    if (this.timeClockGfx) this.timeClockGfx.setVisible(visible);
    if (this.timeProgressBar) this.timeProgressBar.setVisible(visible);
    if (this.timeIconText) this.timeIconText.setVisible(visible);
    if (this.timeDayText) this.timeDayText.setVisible(visible);
    if (this.timePhaseText) this.timePhaseText.setVisible(visible);
    if (this.timeTimerText) this.timeTimerText.setVisible(visible);
    if (this.moistureBadgeBg) this.moistureBadgeBg.setVisible(visible);
    if (this.moistureBadgeText) this.moistureBadgeText.setVisible(visible);
    if (this.temperatureBadgeBg) this.temperatureBadgeBg.setVisible(visible);
    if (this.temperatureBadgeText) this.temperatureBadgeText.setVisible(visible);
  }

  public handleModalOpened(): void {
    const gameScene = this.scene.get('GameScene') as any;
    if (gameScene && gameScene.player && typeof gameScene.player.resetAllInputState === 'function') {
      gameScene.player.resetAllInputState();
    }
    if (this.quickCraftSidebar) this.quickCraftSidebar.hideFlyout();
    if (this.activePopupTween) {
      this.activePopupTween.stop();
      this.activePopupTween = undefined;
    }
    if (this.pooledPopupContainer) {
      this.pooledPopupContainer.setVisible(false);
    }
    this.setHUDVisible(false);
    this.setDialogueActive(true);
    this.updateVerticalTaskbarStates();
  }

  public handleModalClosed(resumeAfterReading = false): void {
    this.lastModalCloseTime = Date.now();
    this.updateVerticalTaskbarStates();
    if (!this.isAnyModalOpen) {
      this.setDialogueActive(false);
      this.setHUDVisible(true);
      this.redrawStats();
      this.updateQuestTracker();
      this.updateQuickSlotCounts();
      // C4-13-11: Luôn trả lại quyền điều khiển nhân vật sạch sẽ khi đóng bảng
      const gameScene = this.scene.get('GameScene') as any;
      this.focusGameCanvas();
      if (resumeAfterReading) gameScene?.player?.resumeHeldMovementAfterReading();
      else gameScene?.player?.resetAllInputState();
      gameScene?.player?.suppressCombatInput?.(320);
    }
  }

  public playCinematicDialogue(config: CinematicDialogueConfig): CinematicDialoguePlayer {
    if (this.cinematicPilot) {
      this.cinematicPilot.destroy(true);
      this.cinematicPilot = undefined;
    }
    if (this.activePopupTween) {
      this.activePopupTween.stop();
      this.activePopupTween = undefined;
    }
    if (this.activePopup) {
      this.activePopup.setVisible(false);
    }
    this.setDialogueActive(true);
    this.cinematicPilot = new CinematicDialoguePlayer(this, {
      ...config,
      onComplete: (wasSkipped) => {
        this.cinematicPilot = undefined;
        this.lastModalCloseTime = Date.now();
        this.setDialogueActive(false);
        config.onComplete?.(wasSkipped);
      },
    });
    this.cinematicPilot.start();
    return this.cinematicPilot;
  }

  public handleESC(): void {
    if (this.cinematicPilot?.isActive()) {
      AudioManager.getInstance().playUICancel();
      this.cinematicPilot.destroy(true);
      return;
    }
    if (this.gameOverModal && this.gameOverModal.isOpen) return;
    const gameScene = this.scene.get('GameScene') as any;
    if (gameScene && gameScene.endingSystem && gameScene.endingSystem.isEndingActive) {
      if (gameScene.endingSystem.canReturnToMenu()) {
        gameScene.endingSystem.returnToMainMenu();
      }
      return;
    }
    if (gameScene && gameScene.hitboxInspector && gameScene.hitboxInspector.isBenchmarkModalOpen()) {
      gameScene.hitboxInspector.closeBenchmarkModal();
      this.lastModalCloseTime = Date.now();
      return;
    }
    if (this.isDialogueActive) {
      if (gameScene && gameScene.dialogueSystem && gameScene.dialogueSystem.isActive) {
        gameScene.dialogueSystem.cancelDialogue();
      } else {
        this.hideDialogue();
      }
      this.lastModalCloseTime = Date.now();
      return;
    }
    if (this.craftingModal && this.craftingModal.isOpen) {
      if (this.craftingModal.clearSearchIfActive()) return;
      this.craftingModal.close();
      return;
    }
    if (this.journalModal && this.journalModal.isOpen) { this.journalModal.close(); return; }
    if (this.skillTreeModal && this.skillTreeModal.isOpen) { this.skillTreeModal.close(); return; }
    if (this.tornPageModal && this.tornPageModal.isOpen) { this.tornPageModal.close(); return; }
    if (this.equipmentModal && this.equipmentModal.isOpen) { this.equipmentModal.close(); return; }
    if (this.storageChestModal && this.storageChestModal.isOpen) { this.storageChestModal.close(); return; }
    if (this.campfireModal && this.campfireModal.isOpen) { this.campfireModal.close(); return; }
    if (this.cauldronModal && this.cauldronModal.isOpen) { this.cauldronModal.close(); return; }
    if (this.parchmentWorldMapModal && this.parchmentWorldMapModal.isOpen) { this.parchmentWorldMapModal.close(); return; }
    if (this.pauseModal && this.pauseModal.isOpen) {
      if (this.pauseModal.isGuideOpen()) {
        this.pauseModal.toggleGuideOverlay();
        return;
      }
      this.pauseModal.close();
      return;
    }

    const now = Date.now();
    if (now - (this.lastModalCloseTime || 0) < 250) return;
    if (gameScene && now - (gameScene.lastModalCloseTime || 0) < 250) return;

    this.selectQuickSlot(7);
    this.togglePause();
  }

  public toggleCrafting(): void {
    if (this.gameOverModal && this.gameOverModal.isOpen) return;
    if (this.isDialogueActive) return;
    AudioManager.getInstance().playInteract();
    if (this.pauseModal && this.pauseModal.isOpen) {
      this.pauseModal.close();
    }
    if (this.journalModal && this.journalModal.isOpen) {
      this.journalModal.close();
    }
    if (this.tornPageModal && this.tornPageModal.isOpen) {
      this.tornPageModal.close();
    }
    if (this.skillTreeModal && this.skillTreeModal.isOpen) {
      this.skillTreeModal.close();
    }
    const modal = this.getCraftingModal();
    modal.toggle();
  }

  public toggleSkillTree(): void {
    if (this.gameOverModal && this.gameOverModal.isOpen) return;
    if (this.isDialogueActive) return;
    AudioManager.getInstance().playInteract();
    if (this.pauseModal && this.pauseModal.isOpen) this.pauseModal.close();
    if (this.craftingModal && this.craftingModal.isOpen) this.craftingModal.close();
    if (this.journalModal && this.journalModal.isOpen) this.journalModal.close();
    if (this.equipmentModal && this.equipmentModal.isOpen) this.equipmentModal.close();
    if (this.parchmentWorldMapModal && this.parchmentWorldMapModal.isOpen) this.parchmentWorldMapModal.close();
    if (this.tornPageModal && this.tornPageModal.isOpen) this.tornPageModal.close();
    if (!this.skillTreeModal) {
      this.skillTreeModal = new SkillTreeModal(
        this,
        () => this.handleModalOpened(),
        () => this.handleModalClosed()
      );
    }
    this.skillTreeModal.toggle();
  }

  public openCraftingBench(): void {
    if (this.gameOverModal && this.gameOverModal.isOpen) return;
    if (this.isDialogueActive) return;
    AudioManager.getInstance().playInteract();
    if (this.pauseModal && this.pauseModal.isOpen) {
      this.pauseModal.close();
    }
    if (this.journalModal && this.journalModal.isOpen) {
      this.journalModal.close();
    }
    if (this.tornPageModal && this.tornPageModal.isOpen) {
      this.tornPageModal.close();
    }
    if (this.skillTreeModal && this.skillTreeModal.isOpen) {
      this.skillTreeModal.close();
    }
    const modal = this.getCraftingModal();
    if (!modal.isOpen) {
      modal.open();
    }
  }

  public toggleJournal(): void {
    if (this.gameOverModal && this.gameOverModal.isOpen) return;
    if (this.isDialogueActive) return;
    AudioManager.getInstance().playInteract();
    if (this.pauseModal && this.pauseModal.isOpen) {
      this.pauseModal.close();
    }
    if (this.craftingModal && this.craftingModal.isOpen) {
      this.craftingModal.close();
    }
    if (this.tornPageModal && this.tornPageModal.isOpen) {
      this.tornPageModal.close();
    }
    if (this.skillTreeModal && this.skillTreeModal.isOpen) {
      this.skillTreeModal.close();
    }
    if (this.journalModal) {
      this.journalModal.toggle();
    }
  }

  public openWorldMap(): void {
    if (this.gameOverModal && this.gameOverModal.isOpen) return;
    if (this.isDialogueActive) return;
    AudioManager.getInstance().playInteract();
    if (this.pauseModal && this.pauseModal.isOpen) {
      this.pauseModal.close();
    }
    if (this.craftingModal && this.craftingModal.isOpen) {
      this.craftingModal.close();
    }
    if (this.skillTreeModal && this.skillTreeModal.isOpen) {
      this.skillTreeModal.close();
    }
    const modal = this.getJournalModal();
    modal.openMap();
  }

  public togglePause(): void {
    if (this.gameOverModal && this.gameOverModal.isOpen) return;
    if (this.isDialogueActive) return;
    if (Date.now() - this.lastModalCloseTime < 300) return;
    AudioManager.getInstance().playInteract();
    if (this.craftingModal && this.craftingModal.isOpen) {
      this.craftingModal.close();
      return;
    }
    if (this.journalModal && this.journalModal.isOpen) {
      this.journalModal.close();
      return;
    }
    if (this.skillTreeModal && this.skillTreeModal.isOpen) {
      this.skillTreeModal.close();
      return;
    }
    if (this.equipmentModal && this.equipmentModal.isOpen) {
      this.equipmentModal.close();
      return;
    }
    if (this.storageChestModal && this.storageChestModal.isOpen) {
      this.storageChestModal.close();
      return;
    }
    if (this.campfireModal && this.campfireModal.isOpen) {
      this.campfireModal.close();
      return;
    }
    if (this.cauldronModal && this.cauldronModal.isOpen) {
      this.cauldronModal.close();
      return;
    }
    if (this.parchmentWorldMapModal && this.parchmentWorldMapModal.isOpen) {
      this.parchmentWorldMapModal.close();
      return;
    }
    if (this.tornPageModal && this.tornPageModal.isOpen) {
      this.tornPageModal.close();
      return;
    }
    if (this.pauseModal) {
      this.pauseModal.toggle();
    }
  }

  public getCraftingModal(): CraftingModal {
    if (!this.craftingModal) {
      this.craftingModal = new CraftingModal(this);
      this.craftingModal.onOpen = () => this.handleModalOpened();
      this.craftingModal.onClose = () => this.handleModalClosed();
    }
    return this.craftingModal;
  }

  public getJournalModal(): JournalModal {
    if (!this.journalModal) {
      this.journalModal = new JournalModal(this);
      this.journalModal.onOpen = () => this.handleModalOpened();
      this.journalModal.onClose = () => this.handleModalClosed();
    }
    return this.journalModal;
  }

  public getStorageChestModal(): StorageChestModal {
    if (!this.storageChestModal) {
      this.storageChestModal = new StorageChestModal(this);
      this.storageChestModal.onOpen = () => this.handleModalOpened();
      this.storageChestModal.onClose = () => this.handleModalClosed();
    }
    return this.storageChestModal;
  }

  public openStorageChest(): void {
    if (this.gameOverModal && this.gameOverModal.isOpen) return;
    if (this.pauseModal && this.pauseModal.isOpen) this.pauseModal.close();
    if (this.craftingModal && this.craftingModal.isOpen) this.craftingModal.close();
    if (this.journalModal && this.journalModal.isOpen) this.journalModal.close();
    if (this.campfireModal && this.campfireModal.isOpen) this.campfireModal.close();
    if (this.cauldronModal && this.cauldronModal.isOpen) this.cauldronModal.close();
    const modal = this.getStorageChestModal();
    modal.open();
  }

  public getCampfireModal(): CampfireModal {
    if (!this.campfireModal) {
      this.campfireModal = new CampfireModal(this);
      this.campfireModal.onOpen = () => this.handleModalOpened();
      this.campfireModal.onClose = () => this.handleModalClosed();
      this.campfireModal.onContemplate = () => {
        const gs = this.scene.get('GameScene') as any;
        gs?.playMomentOfSilence?.('bellhollow_hearth');
      };
    }
    return this.campfireModal;
  }

  public openCampfireModal(): void {
    if (this.gameOverModal && this.gameOverModal.isOpen) return;
    if (this.pauseModal && this.pauseModal.isOpen) this.pauseModal.close();
    if (this.craftingModal && this.craftingModal.isOpen) this.craftingModal.close();
    if (this.journalModal && this.journalModal.isOpen) this.journalModal.close();
    if (this.storageChestModal && this.storageChestModal.isOpen) this.storageChestModal.close();
    if (this.cauldronModal && this.cauldronModal.isOpen) this.cauldronModal.close();
    const modal = this.getCampfireModal();
    modal.open();
  }

  public getCauldronModal(): CauldronModal {
    if (!this.cauldronModal) {
      this.cauldronModal = new CauldronModal(this);
      this.cauldronModal.onOpen = () => this.handleModalOpened();
      this.cauldronModal.onClose = () => this.handleModalClosed();
    }
    return this.cauldronModal;
  }

  public openCauldronModal(): void {
    if (this.gameOverModal && this.gameOverModal.isOpen) return;
    if (this.pauseModal && this.pauseModal.isOpen) this.pauseModal.close();
    if (this.craftingModal && this.craftingModal.isOpen) this.craftingModal.close();
    if (this.journalModal && this.journalModal.isOpen) this.journalModal.close();
    if (this.storageChestModal && this.storageChestModal.isOpen) this.storageChestModal.close();
    if (this.campfireModal && this.campfireModal.isOpen) this.campfireModal.close();
    if (this.equipmentModal && this.equipmentModal.isOpen) this.equipmentModal.close();
    const modal = this.getCauldronModal();
    modal.open();
  }

  public getEquipmentModal(): EquipmentModal {
    if (!this.equipmentModal) {
      this.equipmentModal = new EquipmentModal(this);
      this.equipmentModal.onOpen = () => this.handleModalOpened();
      this.equipmentModal.onClose = () => this.handleModalClosed();
    }
    return this.equipmentModal;
  }

  public openEquipmentModal(): void {
    if (this.gameOverModal && this.gameOverModal.isOpen) return;
    if (this.pauseModal && this.pauseModal.isOpen) this.pauseModal.close();
    if (this.craftingModal && this.craftingModal.isOpen) this.craftingModal.close();
    if (this.journalModal && this.journalModal.isOpen) this.journalModal.close();
    if (this.storageChestModal && this.storageChestModal.isOpen) this.storageChestModal.close();
    if (this.campfireModal && this.campfireModal.isOpen) this.campfireModal.close();
    if (this.cauldronModal && this.cauldronModal.isOpen) this.cauldronModal.close();
    const modal = this.getEquipmentModal();
    modal.open();
  }

  public toggleEquipment(): void {
    if (this.gameOverModal && this.gameOverModal.isOpen) return;
    if (this.isDialogueActive) return;
    if (this.pauseModal && this.pauseModal.isOpen) return;
    if (this.craftingModal && this.craftingModal.isOpen) this.craftingModal.close();
    if (this.journalModal && this.journalModal.isOpen) this.journalModal.close();
    if (this.parchmentWorldMapModal && this.parchmentWorldMapModal.isOpen) this.parchmentWorldMapModal.close();
    if (this.skillTreeModal && this.skillTreeModal.isOpen) this.skillTreeModal.close();
    const modal = this.getEquipmentModal();
    modal.toggle();
  }

  public getMiniMapWidget(): MiniMapWidget {
    if (!this.miniMapWidget) {
      if (!this.playerState) {
        this.playerState = PlayerState.getInstance();
      }
      this.miniMapWidget = new MiniMapWidget(this, this.playerState);
    }
    return this.miniMapWidget;
  }

  public getParchmentWorldMapModal(): ParchmentWorldMapModal {
    if (!this.parchmentWorldMapModal) {
      if (!this.playerState) {
        this.playerState = PlayerState.getInstance();
      }
      this.parchmentWorldMapModal = new ParchmentWorldMapModal(this, this.playerState);
      this.parchmentWorldMapModal.onOpen = () => this.handleModalOpened();
      this.parchmentWorldMapModal.onClose = () => this.handleModalClosed();
    }
    return this.parchmentWorldMapModal;
  }

  public getTornPageModal(): TornPageModal {
    if (!this.tornPageModal) {
      this.tornPageModal = new TornPageModal(this);
      this.tornPageModal.onOpen = () => this.handleModalOpened();
      this.tornPageModal.onClose = () => this.handleModalClosed(true);
    }
    return this.tornPageModal;
  }

  public openTornPage(entry: TornPageEntry, onStowCallback?: () => void): void {
    if (this.gameOverModal && this.gameOverModal.isOpen) return;
    if (this.isDialogueActive) return;
    if (this.pauseModal && this.pauseModal.isOpen) this.pauseModal.close();
    if (this.craftingModal && this.craftingModal.isOpen) this.craftingModal.close();
    if (this.journalModal && this.journalModal.isOpen) this.journalModal.close();
    if (this.equipmentModal && this.equipmentModal.isOpen) this.equipmentModal.close();
    if (this.storageChestModal && this.storageChestModal.isOpen) this.storageChestModal.close();
    if (this.campfireModal && this.campfireModal.isOpen) this.campfireModal.close();
    if (this.cauldronModal && this.cauldronModal.isOpen) this.cauldronModal.close();
    if (this.parchmentWorldMapModal && this.parchmentWorldMapModal.isOpen) this.parchmentWorldMapModal.close();
    if (this.skillTreeModal && this.skillTreeModal.isOpen) this.skillTreeModal.close();

    this.setInteractionPrompt(null);

    const wasRevealedBeforeStow = this.playerState.canRevealPlayerIdentity();
    const modal = this.getTornPageModal();
    modal.onStow = (stowedEntry) => {
      const revealedNow = !wasRevealedBeforeStow && this.playerState.canRevealPlayerIdentity();
      if (stowedEntry.loreId && !revealedNow) {
        this.showPopupMessage(`📜 Đã cất vào Sổ Tay [J]: "${stowedEntry.title}"`);
      }
      if (onStowCallback) onStowCallback();
    };
    modal.open(entry);
  }

  public openPaperNote(entry: TornPageEntry, onStowCallback?: () => void): void {
    this.openTornPage(entry, onStowCallback);
  }

  public toggleMiniMap(): boolean {
    // V152-06A: Phím [N] mở trực tiếp Bản Đồ Giấy Da ParchmentWorldMapModal, không thông báo tắt mini-map
    return this.toggleWorldMap();
  }

  public toggleWorldMap(): boolean {
    if (this.isDialogueActive) return false;
    const now = performance.now();
    if (now - this.lastWorldMapToggleTime < 250) {
      return this.parchmentWorldMapModal ? this.parchmentWorldMapModal.isOpen : false;
    }
    this.lastWorldMapToggleTime = now;
    if (this.gameOverModal && this.gameOverModal.isOpen) return false;
    if (this.pauseModal && this.pauseModal.isOpen) this.pauseModal.close();
    if (this.craftingModal && this.craftingModal.isOpen) this.craftingModal.close();
    if (this.journalModal && this.journalModal.isOpen) this.journalModal.close();
    if (this.equipmentModal && this.equipmentModal.isOpen) this.equipmentModal.close();
    if (this.storageChestModal && this.storageChestModal.isOpen) this.storageChestModal.close();
    if (this.campfireModal && this.campfireModal.isOpen) this.campfireModal.close();
    if (this.cauldronModal && this.cauldronModal.isOpen) this.cauldronModal.close();
    if (this.tornPageModal && this.tornPageModal.isOpen) this.tornPageModal.close();
    if (this.skillTreeModal && this.skillTreeModal.isOpen) this.skillTreeModal.close();
    const mapModal = this.getParchmentWorldMapModal();
    return mapModal.toggle();
  }

  public updateMiniMapZone(
    zone: ZoneData,
    colliders?: { x: number; y: number; width: number; height: number }[],
    transitions?: TransitionZone[]
  ): void {
    const mm = this.getMiniMapWidget();
    mm.updateZoneTerrain(zone, colliders, transitions);
    this.updateZoneBadge(zone.titleVietnamese);
  }

  public updateZoneBadge(zoneName?: string): void {
    if (!this.zoneBadgeText) return;
    const name = zoneName || this.lastZoneBadgeName || 'Làng Bellhollow';
    this.lastZoneBadgeName = name;
    this.zoneBadgeText.setText(`🧭 ${name}`);
  }

  public updateMiniMap(
    playerX: number,
    playerY: number,
    facing: string,
    litLanterns: { x: number; y: number }[] = [],
    campfires: { x: number; y: number }[] = []
  ): void {
    if (this.miniMapWidget) {
      this.miniMapWidget.updateDynamicMarkers(playerX, playerY, facing, litLanterns, campfires);
    }
  }

  private resolvePopupSeverity(msg: string, explicit?: 'success' | 'info' | 'warning' | 'danger'): 'success' | 'info' | 'warning' | 'danger' {
    if (explicit) return explicit;
    const lower = msg.toLocaleLowerCase();
    if (
      msg.includes('💀') || msg.includes('🩸') || msg.includes('❌') || msg.includes('💔') ||
      lower.includes('nguy kịch') || lower.includes('tử vong') || lower.includes('hấp hối') ||
      lower.includes('cạn kiệt') || lower.includes('tuyệt vọng')
    ) {
      return 'danger';
    }
    if (
      msg.includes('⚠️') || msg.includes('👁️') || msg.includes('🦇') || msg.includes('🍂') ||
      lower.includes('quạ bóng tối') || lower.includes('kẻ lắng nghe') || lower.includes('tinh thần') && lower.includes('gặm nhấm') ||
      lower.includes('tâm trí đang rạn nứt') || lower.includes('rút cạn tinh thần') ||
      lower.includes('chưa có') || lower.includes('không đủ') || lower.includes('đang khóa')
    ) {
      return 'warning';
    }
    if (
      msg.includes('✔') || msg.includes('✅') || msg.includes('🎉') || msg.includes('⚔') ||
      msg.includes('👑') || msg.includes('🌿') || msg.includes('🏮') || msg.includes('🍵') ||
      msg.includes('💚') || msg.includes('✨') ||
      lower.includes('thành công') || lower.includes('đã mở') || lower.includes('nhận được') ||
      lower.includes('thu được') || lower.includes('hoàn thành') || lower.includes('xua tan') ||
      lower.includes('đã dùng') || lower.includes('đã ăn') || lower.includes('đã trang bị') || lower.includes('đã thắp')
    ) {
      return 'success';
    }
    return 'info';
  }

  public showPopupMessage(msg: string, explicitSeverity?: 'success' | 'info' | 'warning' | 'danger', preferredWidth = 580): void {
    if (this.cinematicPilot?.isActive()) return;
    if (this.activePopupTween) {
      this.activePopupTween.stop();
      this.activePopupTween = undefined;
    }

    const severity = this.resolvePopupSeverity(msg, explicitSeverity);
    const palette: Record<'success' | 'info' | 'warning' | 'danger', { text: string; border: number; bg: number }> = {
      success: { text: GOTHIC_TEXT.success, border: GOTHIC_COLORS.success, bg: GOTHIC_COLORS.successDark },
      info: { text: GOTHIC_TEXT.ivory, border: GOTHIC_COLORS.bronze, bg: GOTHIC_COLORS.bgPanel },
      warning: { text: GOTHIC_TEXT.warning, border: GOTHIC_COLORS.warning, bg: GOTHIC_COLORS.warningDark },
      danger: { text: GOTHIC_TEXT.danger, border: GOTHIC_COLORS.danger, bg: GOTHIC_COLORS.dangerDark }
    };
    const style = palette[severity];
    const inset = 24;
    const lift = 18;
    const viewW = this.scale.gameSize.width;
    const viewH = this.scale.gameSize.height;
    // HW-DEV05-UIUX-01 (M2): Khống chế maxTextW an toàn (<= 560px) chống tràn viền/cắt chữ trên mọi độ phân giải
    const maxTextW = Math.min(preferredWidth, 560, Math.max(220, viewW - 2 * inset - 52));

    // Không để popup toast đè lên các modal toàn màn hình (SkillTree, Journal, Crafting, Map, Pause)
    if (
      (this.skillTreeModal && this.skillTreeModal.isOpen) ||
      (this.journalModal && this.journalModal.isOpen) ||
      (this.craftingModal && this.craftingModal.isOpen) ||
      (this.equipmentModal && this.equipmentModal.isOpen) ||
      (this.parchmentWorldMapModal && this.parchmentWorldMapModal.isOpen) ||
      (this.pauseModal && this.pauseModal.isOpen)
    ) {
      return;
    }

    // BUG-028: Tái sử dụng Container pooled đặt tại Y=205 trôi nhẹ lên Y=195 -> Y=185, tách biệt Zone Banner
    if (!this.pooledPopupContainer || !this.pooledPopupBg || !this.pooledPopupText) {
      this.pooledPopupContainer = this.add.container(640, 205).setDepth(9200);
      this.pooledPopupBg = this.add.graphics();
      this.pooledPopupText = HDTextHelper.createText(this, 0, 0, '', {
        fontSize: '14.5px',
        fontStyle: 'bold',
        color: style.text,
        align: 'center',
        stroke: '#000000',
        strokeThickness: 2,
        wordWrap: { width: maxTextW, useAdvancedWrap: true },
        lineSpacing: 3
      }).setOrigin(0.5, 0.5);
      this.pooledPopupContainer.add([this.pooledPopupBg, this.pooledPopupText]);
    }

    const container = this.pooledPopupContainer;
    const bg = this.pooledPopupBg;
    const popup = this.pooledPopupText;

    popup.setColor(style.text);
    popup.setWordWrapWidth(maxTextW, true);
    popup.setText(msg);
    const textScale = Math.min(1, maxTextW / Math.max(1, popup.width),
      Math.max(1, viewH - 2 * inset - lift - 18) / Math.max(1, popup.height));
    popup.setScale(textScale);

    const boxW = Math.min(viewW - 2 * inset, Math.max(240, Math.ceil(popup.displayWidth) + 46));
    const boxH = Math.max(40, Math.ceil(popup.displayHeight) + 22);
    const isZoneBannerVisible = Boolean(
      this.zoneBannerContainer &&
      this.zoneBannerContainer.visible &&
      (this.zoneBannerContainer.alpha > 0.02 || this.zoneBannerTween?.isPlaying?.())
    );
    const bossPanelBottom = this.bossSealContainer?.visible ? 205 : this.bossHealthContainer?.visible ? (this.horseBar?.visible ? 208 : 162) : 0;
    const preferredY = this.bossHealthContainer?.visible && this.horseBar?.visible
      ? viewH - 86 - boxH / 2
      : Math.max(isZoneBannerVisible ? 176 : 118, bossPanelBottom > 0 ? bossPanelBottom + lift + boxH / 2 : 0);
    const startY = Math.round(Phaser.Math.Clamp(preferredY, inset + lift + boxH / 2, viewH - inset - boxH / 2));
    bg.clear();
    drawGothicPanel(bg, -boxW / 2, -boxH / 2, boxW, boxH, {
      fillColor: style.bg,
      fillAlpha: 0.96,
      borderColor: style.border,
      borderAlpha: 0.95,
      radius: 6,
      rivets: true,
      topAccent: true
    });

    container.setPosition(Math.round(viewW / 2), startY);
    container.setAlpha(1);
    container.setVisible(true);

    this.activePopup = container;

    // V152-06A: Tăng thời lượng hiển thị thông báo lên 4.5 đến 6.0 giây (+40ms/ký tự, tối đa 7.5s) kèm fade-out 0.5s
    const holdDuration = Math.min(7000, Math.max(4000, 4000 + msg.length * 40));
    const fadeDuration = 500;

    this.activePopupTween = this.tweens.add({
      targets: container,
      y: startY - lift / 2,
      duration: 250,
      ease: 'Quad.easeOut',
      onComplete: () => {
        this.activePopupTween = this.tweens.add({
          targets: container,
          alpha: 0,
          y: startY - lift,
          delay: holdDuration,
          duration: fadeDuration,
          ease: 'Quad.easeIn',
          onComplete: () => {
            container.setVisible(false);
            if (this.activePopup === container) {
              this.activePopup = undefined;
              this.activePopupTween = undefined;
            }
          }
        });
      }
    });
  }

  /**
   * V15-29: Hiển thị thông báo nhỏ góc màn hình khi bật/tắt chế độ Debug Quản trị viên [F9]
   */
  public showDebugToast(msg: string): void {
    if (this.debugToastTween) {
      this.debugToastTween.stop();
      this.debugToastTween = undefined;
    }

    const isOn = msg.includes('BẬT');
    const toastW = 340;
    const toastH = 32;
    const posX = 1260 - toastW;
    const posY = 18;

    if (!this.debugToastContainer) {
      this.debugToastContainer = this.add.container(posX, posY);
      this.debugToastContainer.setScrollFactor(0);
      this.debugToastContainer.setDepth(100005);

      this.debugToastBg = this.add.graphics();
      this.debugToastText = HDTextHelper.createText(this, toastW / 2, toastH / 2, '', {
        fontFamily: 'Consolas, "Courier New", monospace',
        fontSize: '12px',
        fontStyle: 'bold',
        color: isOn ? '#00ffcc' : '#ffaa44',
        stroke: '#000000',
        strokeThickness: 2
      }).setOrigin(0.5, 0.5);

      this.debugToastContainer.add([this.debugToastBg, this.debugToastText]);
    }

    if (this.debugToastBg && this.debugToastText) {
      this.debugToastBg.clear();
      // Nền đen bảng tối bán trong suốt
      this.debugToastBg.fillStyle(0x0b1118, 0.92);
      this.debugToastBg.fillRoundedRect(0, 0, toastW, toastH, 6);
      // Viền sáng tương phản: Xanh ngọc neon (BẬT) hoặc Vàng cam hổ phách (TẮT)
      const borderColor = isOn ? 0x00ffcc : 0xe67e22;
      this.debugToastBg.lineStyle(1.5, borderColor, 0.95);
      this.debugToastBg.strokeRoundedRect(0, 0, toastW, toastH, 6);
      this.debugToastBg.lineStyle(1, 0x000000, 0.5);
      this.debugToastBg.strokeRoundedRect(1, 1, toastW - 2, toastH - 2, 5);

      this.debugToastText.setColor(isOn ? '#00ffcc' : '#f39c12');
      this.debugToastText.setText(msg);
    }

    this.debugToastContainer.setPosition(posX, posY);
    this.debugToastContainer.setAlpha(1);
    this.debugToastContainer.setVisible(true);

    this.debugToastTween = this.tweens.add({
      targets: this.debugToastContainer,
      alpha: 0,
      duration: 2500,
      ease: 'Power2',
      delay: 1000,
      onComplete: () => {
        if (this.debugToastContainer) {
          this.debugToastContainer.setVisible(false);
        }
        this.debugToastTween = undefined;
      }
    });
  }

  /**
   * DEV03-R1 (M1): Thống nhất toàn bộ Type B Standard Portrait Dialogue theo Art Direction PILOT-R3
   * (Chân dung không khung, nền gradient tối liền mạch, Typography Serif tiếng Việt, dải phân cách Gothic).
   */
  private buildDialogueUI(): void {
    if (this.dialogueContainer) return;

    const w = 1280;
    const h = 720;
    const gothicSerif = "'Palatino Linotype', 'Book Antiqua', Georgia, 'Hollow Woods UI', serif";

    this.dialogueContainer = this.add.container(0, 0);
    this.dialogueContainer.setDepth(9000);

    // Kết cấu gradient Canvas 2D mượt mà đồng nhất PILOT-R3 (không khung hộp chữ nhật cứng)
    const gradTexKey = '__hw_typeb_ambient_grad';
    if (!this.textures.exists(gradTexKey)) {
      const canvasTex = this.textures.createCanvas(gradTexKey, w, h);
      const ctx = canvasTex?.getContext();
      if (canvasTex && ctx) {
        ctx.clearRect(0, 0, w, h);

        const leftGrad = ctx.createLinearGradient(0, 0, 260, 0);
        leftGrad.addColorStop(0, 'rgba(5, 7, 6, 0.28)');
        leftGrad.addColorStop(0.6, 'rgba(5, 7, 6, 0.08)');
        leftGrad.addColorStop(1, 'rgba(5, 7, 6, 0)');
        ctx.fillStyle = leftGrad;
        ctx.fillRect(0, 0, 260, h);

        const rightGrad = ctx.createLinearGradient(w, 0, w - 260, 0);
        rightGrad.addColorStop(0, 'rgba(5, 7, 6, 0.28)');
        rightGrad.addColorStop(0.6, 'rgba(5, 7, 6, 0.08)');
        rightGrad.addColorStop(1, 'rgba(5, 7, 6, 0)');
        ctx.fillStyle = rightGrad;
        ctx.fillRect(w - 260, 0, 260, h);

        const bottomGrad = ctx.createLinearGradient(0, 424, 0, h);
        bottomGrad.addColorStop(0, 'rgba(6, 8, 7, 0)');
        bottomGrad.addColorStop(0.28, 'rgba(6, 8, 7, 0.40)');
        bottomGrad.addColorStop(0.54, 'rgba(6, 8, 7, 0.78)');
        bottomGrad.addColorStop(0.80, 'rgba(6, 8, 7, 0.92)');
        bottomGrad.addColorStop(1, 'rgba(6, 8, 7, 0.96)');
        ctx.fillStyle = bottomGrad;
        ctx.fillRect(0, 424, w, h - 424);
        canvasTex.refresh();
      }
    }

    if (this.textures.exists(gradTexKey)) {
      this.dialogueGradientBg = this.add.image(w / 2, h / 2, gradTexKey);
    }

    // Vùng click tương tác rộng phía dưới màn hình để chuyển câu thoại thuận tiện
    this.dialogueHitZone = this.add
      .zone(w / 2, 615, w, 210)
      .setInteractive({ useHandCursor: true });
    this.dialogueHitZone.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (pointer.rightButtonDown()) return;
      if (this.dialogueAdvanceHandler) {
        this.dialogueAdvanceHandler();
      }
    });

    // Chân dung không khung bên trái: Meliodas (listener dimming nhẹ theo Speaker Focus PILOT-R3)
    const leftKey = this.textures.exists('pilot_wayfarer_bust') ? 'pilot_wayfarer_bust' : 'satyr_portrait';
    this.dialogueWayfarerPortrait = this.add.image(188, 536, leftKey);
    if (leftKey === 'pilot_wayfarer_bust') {
      this.dialogueWayfarerPortrait.setScale(0.68);
    } else {
      this.dialogueWayfarerPortrait.setScale(2.0);
      this.dialogueWayfarerPortrait.texture?.setFilter(Phaser.Textures.FilterMode.NEAREST);
    }
    this.dialogueWayfarerPortrait.setTint(0x7d817b);
    this.dialogueWayfarerPortrait.setAlpha(0.90);

    // Chân dung không khung bên phải: NPC tương tác (integer nearest-neighbor cho pixel art sắc nét)
    this.dialoguePortraitSprite = this.add.image(1088, 560, 'portrait_edda');
    this.dialoguePortraitSprite.setVisible(false);

    // Vai trò / Chức danh tinh tế ngay phía trên tên người nói
    this.dialogueSpeakerTitleText = HDTextHelper.createText(this, w / 2, 536, '', {
      fontFamily: gothicSerif,
      fontSize: '12px',
      fontStyle: 'italic',
      color: '#bfb7a5',
      stroke: '#050605',
      strokeThickness: 2.0,
      padding: { left: 6, right: 6, top: 2, bottom: 2 }
    }).setOrigin(0.5, 0.5);

    // Tên người nói màu trắng ngà PILOT-R3 (không dùng bảng tên vàng cũ)
    this.dialogueSpeakerText = HDTextHelper.createText(this, w / 2, 558, '', {
      fontFamily: gothicSerif,
      fontSize: '19px',
      fontStyle: 'bold',
      color: '#f4f0e6',
      stroke: '#050605',
      strokeThickness: 2.8,
      padding: { left: 8, right: 8, top: 2, bottom: 2 }
    }).setOrigin(0.5, 0.5);

    // Đường phân cách Gothic đồng bộ CinematicDialoguePlayer (ui_gothic_divider + kim cương trung tâm)
    this.dialogueNameDivider = this.add.container(w / 2, 581);
    const divLine = this.add.graphics();
    divLine.lineStyle(1.2, 0xb8af9a, 0.56);
    divLine.lineBetween(-228, 0, 228, 0);
    divLine.lineStyle(0.75, 0x8f8776, 0.35);
    divLine.lineBetween(-178, 3, 178, 3);
    this.dialogueNameDivider.add(divLine);

    if (this.textures.exists('ui_gothic_divider')) {
      const leftCap = this.add.image(-242, 0, 'ui_gothic_divider').setCrop(0, 0, 9, 5).setScale(2).setTint(0xcfc7b4).setAlpha(0.84);
      leftCap.texture?.setFilter(Phaser.Textures.FilterMode.NEAREST);
      const rightCap = this.add.image(242, 0, 'ui_gothic_divider').setCrop(40, 0, 9, 5).setScale(2).setTint(0xcfc7b4).setAlpha(0.84);
      rightCap.texture?.setFilter(Phaser.Textures.FilterMode.NEAREST);
      const centerOrnament = this.add.graphics();
      centerOrnament.fillStyle(0xdcd4c2, 0.85);
      centerOrnament.fillTriangle(0, -4, 4, 0, 0, 4);
      centerOrnament.fillTriangle(0, -4, -4, 0, 0, 4);
      this.dialogueNameDivider.add([leftCap, rightCap, centerOrnament]);
    } else {
      const fallbackDia = this.add.graphics();
      fallbackDia.fillStyle(0xd4ccba, 0.85);
      fallbackDia.fillRect(-3, -3, 6, 6);
      this.dialogueNameDivider.add(fallbackDia);
    }

    // Lời thoại Gothic Serif căn giữa vùng an toàn giữa hai chân dung
    this.dialogueContentText = HDTextHelper.createText(this, w / 2, 598, '', {
      fontFamily: gothicSerif,
      fontSize: '18px',
      color: '#eae4d5',
      align: 'center',
      wordWrap: { width: 620, useAdvancedWrap: true },
      lineSpacing: 7,
      stroke: '#050605',
      strokeThickness: 2.0,
      padding: { left: 6, right: 6, top: 4, bottom: 4 }
    }).setOrigin(0.5, 0);

    // Gợi ý phím tinh giản dễ đọc ở góc phải dưới
    this.dialogueContinuePrompt = HDTextHelper.createText(this, w - 34, 694, '[SPACE / CLICK] Tiếp tục', {
      fontFamily: gothicSerif,
      fontSize: '12px',
      color: '#c4bdb0',
      stroke: '#050605',
      strokeThickness: 2.0
    }).setOrigin(1, 0.5).setAlpha(0.90);

    const dialogueElements: Phaser.GameObjects.GameObject[] = [
      ...(this.dialogueGradientBg ? [this.dialogueGradientBg] : []),
      this.dialogueHitZone,
      this.dialogueWayfarerPortrait,
      this.dialoguePortraitSprite,
      this.dialogueNameDivider,
      this.dialogueSpeakerTitleText,
      this.dialogueSpeakerText,
      this.dialogueContentText,
      this.dialogueContinuePrompt
    ];
    this.dialogueContainer.add(dialogueElements);
    this.dialogueContainer.setVisible(false);
    this.dialogueContainer.setAlpha(0);

    this.tweens.add({
      targets: this.dialogueContinuePrompt,
      alpha: 0.45,
      duration: 850,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });
  }

  public showDialogue(speaker: string, portraitKey: string): void {
    if (!this.dialogueContainer) {
      this.buildDialogueUI();
    }

    const parts = speaker.split(/\s*[–—-]\s*/);
    const nameStr = parts[0] ? parts[0].trim() : speaker;
    const titleStr = parts.length > 1 ? parts.slice(1).join(' · ').trim() : '';

    if (this.dialogueSpeakerText) {
      this.dialogueSpeakerText.setText(nameStr);
    }
    if (this.dialogueSpeakerTitleText) {
      if (titleStr) {
        this.dialogueSpeakerTitleText.setText(titleStr);
        this.dialogueSpeakerTitleText.setVisible(true);
      } else {
        this.dialogueSpeakerTitleText.setText('');
        this.dialogueSpeakerTitleText.setVisible(false);
      }
    }

    // Chọn chân dung không khung theo EXISTING ASSETS ONLY (không phóng đại sprite locomotion làm portrait)
    let resolvedKey: string | null = null;
    if (speaker.includes('Edda') && this.textures.exists('pilot_edda_bust')) {
      resolvedKey = 'pilot_edda_bust';
    } else if (speaker.includes('Finn') && this.textures.exists('portrait_finn')) {
      resolvedKey = 'portrait_finn';
    } else if (speaker.includes('Neris') && this.textures.exists('portrait_neris')) {
      resolvedKey = 'portrait_neris';
    } else if (speaker.includes('Garth') && this.textures.exists('portrait_garth')) {
      resolvedKey = 'portrait_garth';
    } else if ((speaker.includes('Bram') || speaker.includes('Thợ Rèn') || speaker.includes('Blacksmith')) && this.textures.exists('portrait_blacksmith')) {
      resolvedKey = 'portrait_blacksmith';
    } else if (
      portraitKey &&
      portraitKey !== 'portrait_campfire_knight' &&
      portraitKey !== 'portrait_campfire_knight.png' &&
      !speaker.includes('Vaelen') &&
      !speaker.includes('Canh Lửa') &&
      !speaker.includes('Kỵ Sĩ Trầm Mặc') &&
      this.textures.exists(portraitKey)
    ) {
      resolvedKey = portraitKey;
    }

    const isWayfarerSpeaking =
      speaker.includes('Lữ Khách') ||
      speaker.includes('Hiệp Sĩ Đen') ||
      speaker.includes('Meliodas') ||
      speaker.includes('Ký Ức');

    if (this.dialogueWayfarerPortrait) {
      if (resolvedKey && !isWayfarerSpeaking && this.textures.exists('pilot_wayfarer_bust')) {
        this.dialogueWayfarerPortrait.setTexture('pilot_wayfarer_bust');
        this.dialogueWayfarerPortrait.setScale(0.68);
        this.dialogueWayfarerPortrait.setTint(0x787c76);
        this.dialogueWayfarerPortrait.setAlpha(0.88);
        this.dialogueWayfarerPortrait.setVisible(true);
      } else if (isWayfarerSpeaking && this.textures.exists('pilot_wayfarer_bust')) {
        this.dialogueWayfarerPortrait.setTexture('pilot_wayfarer_bust');
        this.dialogueWayfarerPortrait.setScale(0.72);
        this.dialogueWayfarerPortrait.clearTint();
        this.dialogueWayfarerPortrait.setAlpha(1);
        this.dialogueWayfarerPortrait.setVisible(true);
      } else {
        this.dialogueWayfarerPortrait.setVisible(false);
      }
    }

    if (this.dialoguePortraitSprite) {
      if (resolvedKey && !isWayfarerSpeaking && this.textures.exists(resolvedKey)) {
        this.dialoguePortraitSprite.setTexture(resolvedKey);
        this.dialoguePortraitSprite.texture?.setFilter(Phaser.Textures.FilterMode.NEAREST);
        const frame = this.dialoguePortraitSprite.frame;
        const maxDim = Math.max(frame.width, frame.height);
        if (resolvedKey === 'portrait_headless_warden') {
          this.dialoguePortraitSprite.setScale(0.72);
          this.dialoguePortraitSprite.setFlipX(true);
          this.dialoguePortraitSprite.setPosition(1084, 508);
        } else if (resolvedKey === 'pilot_edda_bust') {
          this.dialoguePortraitSprite.setScale(2.0);
          this.dialoguePortraitSprite.setFlipX(true);
          this.dialoguePortraitSprite.setPosition(1084, 514);
        } else {
          // 64x64 bust portraits: integer 2x (=128x128) tránh vỡ pixel; đặt bust cắt vai (Garth/Bram) sát nền gradient tối
          const scale = maxDim <= 64 ? 2.0 : maxDim <= 96 ? 2.0 : 128 / maxDim;
          const isFlushShoulderBust = resolvedKey === 'portrait_garth' || resolvedKey === 'portrait_blacksmith';
          this.dialoguePortraitSprite.setScale(scale);
          this.dialoguePortraitSprite.setFlipX(false);
          this.dialoguePortraitSprite.setPosition(1088, isFlushShoulderBust ? 604 : 586);
        }
        this.dialoguePortraitSprite.clearTint();
        this.dialoguePortraitSprite.setAlpha(1);
        this.dialoguePortraitSprite.setVisible(true);
      } else {
        // Thiếu chân dung bust phù hợp (vd: Sir Vaelen chỉ có sprite toàn thân) -> bố cục không chân dung PILOT-R3
        this.dialoguePortraitSprite.setVisible(false);
      }
    }

    if (this.dialogueContentText) {
      this.dialogueContentText.setText('');
    }
    if (this.dialogueContinuePrompt) {
      this.dialogueContinuePrompt.setText('[SPACE / CLICK] Tiếp tục').setColor('#c4bdb0');
    }

    this.setDialogueActive(true);
    if (this.dialogueContainer) {
      const wasHidden = !this.dialogueContainer.visible;
      this.dialogueContainer.setVisible(true);
      if (wasHidden) {
        if (this.dialogueFadeTween) {
          this.dialogueFadeTween.stop();
        }
        this.dialogueContainer.setAlpha(0);
        this.dialogueFadeTween = this.tweens.add({
          targets: this.dialogueContainer,
          alpha: 1,
          duration: 200,
          ease: 'Cubic.easeOut'
        });
      } else {
        this.dialogueContainer.setAlpha(1);
      }
    }
  }

  public updateDialogueText(text: string): void {
    if (this.dialogueContentText) {
      this.dialogueContentText.setText(text);
    }
  }

  public hideDialogue(): void {
    if (this.dialogueFadeTween) {
      this.dialogueFadeTween.stop();
      this.dialogueFadeTween = undefined;
    }
    if (this.dialogueContainer) {
      this.dialogueContainer.setVisible(false);
      this.dialogueContainer.setAlpha(0);
    }
    this.hideChoices();
    this.setDialogueActive(false);
  }

  private choiceRenderItems: Array<{ draw: (highlighted: boolean) => void }> = [];

  /**
   * V1.5 - V15-16 + DEV03-R1 (M1): Hiển thị lựa chọn hội thoại theo phong cách tối giản Gothic PILOT-R3,
   * đặt gọn trong vùng trung tâm (620px) để không che lấp hai chân dung hai bên.
   */
  public showChoices(choices: Array<{ text: string; index: number }>, onSelect: (index: number) => void, initialHighlight: number = 0): void {
    if (!this.dialogueChoicesContainer) {
      this.dialogueChoicesContainer = this.add.container(640, 514);
      this.dialogueChoicesContainer.setDepth(9100);
    }

    this.dialogueChoicesContainer.removeAll(true);
    this.dialogueChoicesContainer.setVisible(true);
    this.choiceRenderItems = [];

    const gothicSerif = "'Palatino Linotype', 'Book Antiqua', Georgia, 'Hollow Woods UI', serif";
    const btnWidth = 620;
    const spacing = 8;
    let choiceClicked = false;

    const measured = choices.map((choice) => {
      const keyBadge = HDTextHelper.createText(this, -btnWidth / 2 + 18, 0, `[${choice.index + 1}]`, {
        fontFamily: gothicSerif,
        fontSize: '13.5px',
        fontStyle: 'bold',
        color: '#dfba78',
        stroke: '#050605',
        strokeThickness: 2
      }).setOrigin(0, 0.5);

      const choiceText = HDTextHelper.createText(this, -btnWidth / 2 + 52, 0, choice.text, {
        fontFamily: gothicSerif,
        fontSize: '14.5px',
        color: '#eae4d5',
        wordWrap: { width: btnWidth - 76, useAdvancedWrap: true },
        lineSpacing: 5,
        stroke: '#050605',
        strokeThickness: 1.5,
        padding: { left: 4, right: 10, top: 3, bottom: 3 }
      }).setOrigin(0, 0.5);

      const btnHeight = Math.max(36, Math.ceil(choiceText.height) + 16);
      return { choice, keyBadge, choiceText, btnHeight };
    });

    if (this.dialogueContinuePrompt && choices.length > 0) {
      const hintLabel = choices.length > 1
        ? `[1–${choices.length} / CLICK] Chọn câu trả lời`
        : '[1 / CLICK] Chọn câu trả lời';
      this.dialogueContinuePrompt.setText(hintLabel).setColor('#dfba78');
    }

    // Xếp từ dưới lên trên sao cho không chạm chân dung và không che tên người nói
    let cursorBottomY = 0;
    for (let i = measured.length - 1; i >= 0; i--) {
      const { choice, keyBadge, choiceText, btnHeight } = measured[i];
      const centerY = cursorBottomY - btnHeight / 2;
      cursorBottomY -= btnHeight + spacing;

      const btnContainer = this.add.container(0, centerY);
      const bg = this.add.graphics();
      const drawBtn = (isHighlighted: boolean) => {
        bg.clear();
        bg.fillStyle(isHighlighted ? 0x161b18 : 0x090b0a, isHighlighted ? 0.94 : 0.84);
        bg.fillRoundedRect(-btnWidth / 2, -btnHeight / 2, btnWidth, btnHeight, 4);
        bg.lineStyle(isHighlighted ? 1.4 : 0.9, isHighlighted ? 0xdfba78 : 0x8f8776, isHighlighted ? 0.95 : 0.65);
        bg.strokeRoundedRect(-btnWidth / 2, -btnHeight / 2, btnWidth, btnHeight, 4);
        choiceText.setColor(isHighlighted ? '#fff9ea' : '#eae4d5');
      };

      this.choiceRenderItems[i] = { draw: drawBtn };

      bg.setInteractive(
        new Phaser.Geom.Rectangle(-btnWidth / 2, -btnHeight / 2, btnWidth, btnHeight),
        Phaser.Geom.Rectangle.Contains
      );
      if (bg.input) {
        bg.input.cursor = 'pointer';
      }

      bg.on('pointerover', () => this.highlightChoice(i));
      bg.on('pointerout', () => drawBtn(false));
      bg.on('pointerdown', () => {
        if (choiceClicked) return;
        choiceClicked = true;
        AudioManager.getInstance().playUISelect();
        onSelect(choice.index);
      });

      btnContainer.add([bg, keyBadge, choiceText]);
      this.dialogueChoicesContainer!.add(btnContainer);
    }

    this.highlightChoice(initialHighlight);
  }

  public highlightChoice(index: number): void {
    this.choiceRenderItems.forEach((item, idx) => {
      item.draw(idx === index);
    });
  }

  /**
   * V1.5 - V15-16: Ẩn và dọn dẹp các nút lựa chọn hội thoại
   */
  public hideChoices(): void {
    this.choiceRenderItems = [];
    if (this.dialogueChoicesContainer) {
      this.dialogueChoicesContainer.removeAll(true);
      this.dialogueChoicesContainer.setVisible(false);
    }
    if (this.dialogueContinuePrompt) {
      this.dialogueContinuePrompt.setText('[SPACE / CLICK] Tiếp tục').setColor('#c4bdb0');
    }
  }

  public setAdvanceHandler(handler: () => void): void {
    this.dialogueAdvanceHandler = handler;
  }

  // ===========================================================================
  // V1.4 - P6 & HW-DEV05-UIUX-01 (M2): THANH MÁU BOSS GOTHIC CÓ DELAYED DAMAGE TRAIL
  // ===========================================================================
  private buildBossHealthBar(): void {
    this.bossHealthContainer = this.add.container(640, 108).setDepth(8600).setVisible(false);
    this.bossHealthPanelGfx = this.add.graphics();
    this.bossHealthBarGfx = this.add.graphics();

    this.bossHealthText = HDTextHelper.createText(this, 0, -14, '', {
      fontFamily: GOTHIC_TEXT.fontSerif,
      fontSize: '14px',
      fontStyle: 'bold',
      color: GOTHIC_TEXT.ivory,
      stroke: GOTHIC_TEXT.strokeDark,
      strokeThickness: 3
    }).setOrigin(0.5, 0.5);

    this.bossPhaseText = HDTextHelper.createText(this, 0, 21, '', {
      fontSize: '10.5px',
      fontStyle: 'bold',
      color: GOTHIC_TEXT.gold,
      stroke: GOTHIC_TEXT.strokeDark,
      strokeThickness: 2
    }).setOrigin(0.5, 0.5);

    this.horseBar = this.add.container(0, 56).setVisible(false);
    this.horsePanelGfx = this.add.graphics();
    this.horseBarGfx = this.add.graphics();
    this.horseText = HDTextHelper.createText(this, 0, -11, '', {
      fontSize: '11.5px',
      fontStyle: 'bold',
      color: GOTHIC_TEXT.spectral,
      stroke: '#081412',
      strokeThickness: 2.5
    }).setOrigin(0.5, 0.5);
    this.horseBar.add([this.horsePanelGfx, this.horseBarGfx, this.horseText]);

    this.bossHealthContainer.add([
      this.bossHealthPanelGfx,
      this.bossHealthBarGfx,
      this.bossHealthText,
      this.bossPhaseText,
      this.horseBar
    ]);
  }

  private redrawBossBarGraphics(): void {
    if (!this.bossHealthPanelGfx || !this.bossHealthBarGfx) return;
    const hasPhase = !!this.bossPhaseText?.text;
    const panelW = 500;
    const panelH = hasPhase ? 60 : 48;
    const panelY = -28;

    this.bossHealthPanelGfx.clear();
    drawGothicPanel(this.bossHealthPanelGfx, -panelW / 2, panelY, panelW, panelH, {
      fillColor: GOTHIC_COLORS.bgPanel,
      fillAlpha: 0.94,
      borderColor: GOTHIC_COLORS.bronze,
      radius: 6,
      rivets: true,
      topAccent: true
    });

    this.bossHealthBarGfx.clear();
    drawSlantedGothicBar(this.bossHealthBarGfx, -226, -1, 452, 12, this.bossCurrentRatio, {
      slant: 8,
      trackColor: GOTHIC_COLORS.hpTrack,
      fillColor: GOTHIC_COLORS.hpFill,
      highlightColor: GOTHIC_COLORS.hpHighlight,
      trailRatio: this.bossTrailRatio,
      trailColor: GOTHIC_COLORS.damageTrail,
      borderColor: GOTHIC_COLORS.bronzeBright,
      endCaps: true
    });

    if (this.horseBar?.visible && this.horsePanelGfx && this.horseBarGfx) {
      this.horsePanelGfx.clear();
      drawGothicPanel(this.horsePanelGfx, -192, -23, 384, 38, {
        fillColor: 0x0d1917,
        fillAlpha: 0.94,
        borderColor: GOTHIC_COLORS.spectralFill,
        radius: 5,
        rivets: false,
        topAccent: true
      });
      this.horseBarGfx.clear();
      drawSlantedGothicBar(this.horseBarGfx, -172, 1, 344, 8, this.horseCurrentRatio, {
        slant: 6,
        trackColor: GOTHIC_COLORS.spectralTrack,
        fillColor: GOTHIC_COLORS.spectralFill,
        highlightColor: GOTHIC_COLORS.spectralHighlight,
        trailRatio: this.horseTrailRatio,
        trailColor: GOTHIC_COLORS.damageTrail,
        borderColor: GOTHIC_COLORS.spectralHighlight,
        endCaps: false
      });
    }
  }

  private updateBossBarTrails(deltaMs: number): void {
    if (!this.bossHealthContainer?.visible) return;
    const dt = Math.min(deltaMs || 16.67, 64);
    const reduced = isReducedMotionEnabled();
    let dirty = false;

    if (this.bossTrailRatio > this.bossCurrentRatio + 0.002) {
      if (reduced) {
        this.bossTrailRatio = this.bossCurrentRatio;
        dirty = true;
      } else if (this.bossTrailHoldMs > 0) {
        this.bossTrailHoldMs = Math.max(0, this.bossTrailHoldMs - dt);
      } else {
        this.bossTrailRatio = Math.max(this.bossCurrentRatio, this.bossTrailRatio - dt * 0.00075);
        dirty = true;
      }
    }

    if (this.horseBar?.visible && this.horseTrailRatio > this.horseCurrentRatio + 0.002) {
      if (reduced) {
        this.horseTrailRatio = this.horseCurrentRatio;
        dirty = true;
      } else if (this.horseTrailHoldMs > 0) {
        this.horseTrailHoldMs = Math.max(0, this.horseTrailHoldMs - dt);
      } else {
        this.horseTrailRatio = Math.max(this.horseCurrentRatio, this.horseTrailRatio - dt * 0.0008);
        dirty = true;
      }
    }

    if (dirty) {
      this.redrawBossBarGraphics();
    }
  }

  public updateBossHealth(name?: string, hp = 0, maxHp = 1, phase?: string,
    horse?: { hp:number; maxHp:number; warning:string }): void {
    if (!this.bossHealthContainer?.scene) return;
    const maximum = Math.max(1, Math.round(maxHp));
    const current = Phaser.Math.Clamp(Math.round(hp), 0, maximum);
    const wasVisible = this.bossHealthContainer.visible;
    this.bossHealthContainer.setVisible(this.hudVisible && !!name);
    if (!name) {
      this.bossHealthDisplay = '';
      this.bossLastName = '';
      return;
    }
    const showingHorse = !!horse && !this.horseBar.visible;
    if (phase && (!wasVisible || showingHorse) && this.activePopup?.visible && this.activePopup.y < (horse ? 235 : 165)) {
      this.activePopupTween?.stop();
      this.activePopup.setVisible(false);
      this.activePopup = undefined;
      this.activePopupTween = undefined;
    }
    this.zoneBannerContainer?.setVisible(false);

    const newRatio = Phaser.Math.Clamp(current / maximum, 0, 1);
    const isNewBoss = !wasVisible || this.bossLastName !== name;
    this.bossLastName = name;
    if (isNewBoss || newRatio > this.bossTrailRatio) {
      this.bossTrailRatio = newRatio;
      this.bossTrailHoldMs = 0;
    } else if (newRatio < this.bossCurrentRatio) {
      this.bossTrailHoldMs = 360;
    }
    this.bossCurrentRatio = newRatio;

    const headerLabel = `${name.toUpperCase()}   ${current} / ${maximum} HP`;
    const phaseLabel = phase ? `✦ ${phase} ✦` : '';
    const horseLabel = horse
      ? `CHIẾN MÃ U LINH   ${Math.round(horse.hp)} / ${Math.round(horse.maxHp)} HP${horse.warning ? '  ·  ' + horse.warning : ''}`
      : '';
    const cacheKey = `${headerLabel}|${phaseLabel}|${horseLabel}`;
    if (this.bossHealthDisplay === cacheKey) return;
    this.bossHealthDisplay = cacheKey;

    this.bossHealthText.setText(headerLabel);
    this.bossPhaseText.setText(phaseLabel).setVisible(!!phaseLabel);
    this.horseBar.setVisible(!!horse);
    this.horseBar.setY(phaseLabel ? 58 : 46);
    if (horse) {
      const hMax = Math.max(1, horse.maxHp);
      const hRatio = Phaser.Math.Clamp(horse.hp / hMax, 0, 1);
      if (showingHorse || hRatio > this.horseTrailRatio) {
        this.horseTrailRatio = hRatio;
        this.horseTrailHoldMs = 0;
      } else if (hRatio < this.horseCurrentRatio) {
        this.horseTrailHoldMs = 340;
      }
      this.horseCurrentRatio = hRatio;
      this.horseText.setText(horseLabel);
    }

    this.redrawBossBarGraphics();
  }

  private buildBossSealBar(): void {
    this.bossSealContainer = this.add.container(640, 161);
    this.bossSealContainer.setDepth(8600);
    this.bossSealContainer.setAlpha(0);
    this.bossSealContainer.setVisible(false);

    this.bossSealBg = this.add.graphics();
    this.bossSealContainer.add(this.bossSealBg);

    this.bossSealTitleText = HDTextHelper.createText(this, 0, -10, '᛭ PHONG ẤN MẠCH RỄ — KẺ NUỐT TIẾNG CHUÔNG ᛭', {
      fontSize: '12px',
      fontStyle: 'bold',
      color: '#d4af37',
      stroke: '#000000',
      strokeThickness: 2
    }).setOrigin(0.5, 0.5);
    this.bossSealContainer.add(this.bossSealTitleText);

    this.bossSealNodes = [];
    const nodeOffsets = [-150, 0, 150];
    const defaultLabels = ['[ 🔒 ᚱ ANH NĂNG CỔ ]', '[ 🔒 ᚦ ĐỊA MẠCH RỄ ]', '[ 🔒 ᛉ BẢO HỘ CHUÔNG ]'];
    for (let i = 0; i < 3; i++) {
      const nodeText = HDTextHelper.createText(this, nodeOffsets[i], 8, defaultLabels[i], {
        fontSize: '10.5px',
        color: '#7f8c8d',
        stroke: '#000000',
        strokeThickness: 1
      }).setOrigin(0.5, 0.5);
      this.bossSealNodes.push(nodeText);
      this.bossSealContainer.add(nodeText);
    }
  }

  public showBossSealBar(title: string = 'PHONG ẤN MẠCH RỄ — KẺ NUỐT TIẾNG CHUÔNG', currentProgress: number = 0, maxProgress: number = 3): void {
    if (!this.bossSealContainer) return;
    this.bossSealTitleText.setText(`᛭ ${title.toUpperCase()} ᛭`);
    this.updateBossSealBar(currentProgress, maxProgress);
    this.bossSealContainer.setVisible(true);
    this.tweens.add({
      targets: this.bossSealContainer,
      alpha: 1,
      duration: 400
    });
  }

  public updateBossSealBar(progress: number, _maxProgress: number = 3): void {
    if (!this.bossSealContainer || !this.bossSealBg) return;
    this.bossSealBg.clear();

    // Nền thanh gỗ sẫm cổ kính và đồng xỉn
    this.bossSealBg.fillStyle(0x120e0a, 0.94);
    this.bossSealBg.fillRoundedRect(-240, -22, 480, 44, 8);
    this.bossSealBg.lineStyle(2, 0xd4af37, 0.95);
    this.bossSealBg.strokeRoundedRect(-240, -22, 480, 44, 8);

    const labels = [
      'ᚱ ANH NĂNG CỔ',
      'ᚦ ĐỊA MẠCH RỄ',
      'ᛉ BẢO HỘ CHUÔNG'
    ];

    const startX = -150;
    const spacing = 150;

    for (let i = 0; i < 3; i++) {
      const isSealed = i < progress;
      const nodeX = startX + i * spacing;
      const nodeText = this.bossSealNodes[i];
      if (nodeText) {
        nodeText.setText(isSealed ? `[ 🌟 ${labels[i]} ]` : `[ 🔒 ${labels[i]} ]`);
        nodeText.setColor(isSealed ? '#00d2d3' : '#7f8c8d');
        nodeText.setFontStyle(isSealed ? 'bold' : 'normal');
      }

      // Vòng tròn ấn rực sáng
      if (isSealed) {
        this.bossSealBg.fillStyle(0x00d2d3, 0.25);
        this.bossSealBg.fillCircle(nodeX, 8, 14);
        this.bossSealBg.lineStyle(1.5, 0x00d2d3, 0.85);
        this.bossSealBg.strokeCircle(nodeX, 8, 14);
      } else {
        this.bossSealBg.fillStyle(0x222222, 0.5);
        this.bossSealBg.fillCircle(nodeX, 8, 12);
        this.bossSealBg.lineStyle(1, 0x555555, 0.5);
        this.bossSealBg.strokeCircle(nodeX, 8, 12);
      }
    }
  }

  public hideBossSealBar(): void {
    if (!this.bossSealContainer) return;
    this.tweens.add({
      targets: this.bossSealContainer,
      alpha: 0,
      duration: 600,
      onComplete: () => {
        this.bossSealContainer.setVisible(false);
      }
    });
  }
}
