import * as Phaser from 'phaser';
import { CORE_COMBAT_CLIPS, CORE_COMBAT_FRAMES, EXTENDED_SKILL_CLIPS, type CoreCombatAction, type DefenseAction } from '../animation/BlackKnightAnimations';
import { DeveloperModeManager } from '../debug/DeveloperModeManager';
import { BALANCE_CONFIG } from '../config/BalanceConfig';
import { 
  MELIODAS_LOCOMOTION_KEY,
  BLACK_KNIGHT_CONVERSION_MOTION_KEY,
  BLACK_KNIGHT_CORE_COMBAT_KEY,
  BLACK_KNIGHT_DEFENSE_KEY,
  BLACK_KNIGHT_EXTENDED_SKILLS_KEY,
  BLACK_KNIGHT_CONVERSION_ACTIONS_KEY,
  WAYFARER_FRAME_WIDTH,
  WAYFARER_FRAME_HEIGHT,
  WAYFARER_ORIGIN_X,
  WAYFARER_ORIGIN_Y,
  WAYFARER_BASE_SCALE,
  WAYFARER_ARMED_RUN_SCALE_RATIO,
  WAYFARER_UNARMED_RUN_PASS1_SCALE_RATIO,
  WAYFARER_UNARMED_RUN_PASS2_SCALE_RATIO,
  WAYFARER_CONVERSION_ROLL_SCALE_RATIO,
  WAYFARER_BODY_WIDTH,
  WAYFARER_BODY_HEIGHT,
  WAYFARER_BODY_OFFSET_X,
  WAYFARER_BODY_OFFSET_Y,
  LANTERN_OFFSET_DOWN,
  LANTERN_OFFSET_UP,
  LANTERN_OFFSET_LEFT,
  LANTERN_OFFSET_RIGHT,
  PLAYER_WALK_SPEED,
  PLAYER_SPRINT_SPEED
} from '../config/Constants';
import { PlayerState } from '../state/PlayerState';
import { EquipmentSystem } from '../systems/EquipmentSystem';
import { FacingDirection, PlayerStats, type WeaponDef } from '../types';
import { AudioManager } from '../audio/AudioManager';

import { MeliodasSkills, arts, type Art } from '../systems/MeliodasSkills';
import { MeliodasProgression } from '../systems/MeliodasProgression';
import { SettingsManager } from '../systems/SettingsManager';

type LocomotionGait = 'idle' | 'walk' | 'run';

export type OneShotAction =
  | 'skill_t' | 'skill_g' | 'skill_cycle'
  | 'interact'
  | 'lantern'
  | 'attack'
  | 'heavy_attack'
  | 'weapon_art'
  | 'parry'
  | 'roll'
  | 'weapon_toggle'
  | 'throw_lure'
  | 'craft'
  | 'journal'
  | 'pause'
  | 'poultice'
  | 'oil'
  | 'emergency'
  | 'mute';

export class BlackKnightPlayer extends Phaser.Physics.Arcade.Sprite {
  private static activeDOMListenerOwner: BlackKnightPlayer | null = null;

  public facing: FacingDirection = 'down';
  
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keyW!: Phaser.Input.Keyboard.Key;
  private keyA!: Phaser.Input.Keyboard.Key;
  private keyS!: Phaser.Input.Keyboard.Key;
  private keyD!: Phaser.Input.Keyboard.Key;
  private keyShift!: Phaser.Input.Keyboard.Key;
  private keyE!: Phaser.Input.Keyboard.Key;
  private keyF!: Phaser.Input.Keyboard.Key;
  private keySpace!: Phaser.Input.Keyboard.Key;
  private keyK!: Phaser.Input.Keyboard.Key;
  private keyR!: Phaser.Input.Keyboard.Key;
  private keyV!: Phaser.Input.Keyboard.Key;
  private keyZ!: Phaser.Input.Keyboard.Key;
  private keyX!: Phaser.Input.Keyboard.Key;
  
  private eKeyJustPressed: boolean = false;

  // Trạng thái đầu vào vật lý (Physical KeyCode + Tương thích bộ gõ Tiếng Việt UniKey / EVKey / OS IME)
  private activePhysicalCodes: Set<string> = new Set();
  private physicalKeyHeldForOneShot: Set<string> = new Set();
  private pendingOneShotActions: Set<OneShotAction> = new Set();
  private readonly movementHolds = new Map<string, { expiresAt: number; confirmed: boolean }>();
  private rawHeldPhysicalCodes: Set<string> = new Set();
  private heldCodesDuringCinematicExit: Set<string> = new Set();
  private cinematicInputShieldActive: boolean = false;
  private postCinematicSuppressUntil: number = 0;
  private lastWindowFocusTime: number = 0;
  private lastExhaustPopupTime: number = 0;
  private isComposingInTextInput: boolean = false;
  private isTextInputFocused: boolean = false;
  private domListenersAttached: boolean = false;
  public isPhysicalShiftHeld: boolean = false;
  public shiftExpiresAt: number = 0;
  public lastModifierShift: boolean = false;
  private lastPostPhysicsX: number = Number.NaN;
  private lastPostPhysicsY: number = Number.NaN;
  private steppedDist: number = 0;
  private justStartedMove: boolean = false;
  private currentMoveVx: number = 0;
  private currentMoveVy: number = 0;
  private prevRawMoveX: number = 0;
  private prevRawMoveY: number = 0;
  private hasResolvedMovement = false;
  private nextPhysicsGait: LocomotionGait = 'idle';
  private steppedGait: LocomotionGait | null = null;
  private steppedFacing: FacingDirection = 'down';
  private static readonly SHIFT_WATCHDOG_TIMEOUT_MS = 600;
  private static readonly MIN_MOVEMENT_DELTA = 0.15;

  private readonly boundKeyDown = (e: KeyboardEvent) => this.handleDOMKeyDown(e);
  private readonly boundKeyUp = (e: KeyboardEvent) => this.handleDOMKeyUp(e);
  private readonly boundPreventDefaultBubble = (e: KeyboardEvent) => this.handleBubblePreventDefault(e);
  private readonly boundCompositionStart = (e: CompositionEvent) => this.handleDOMCompositionStart(e);
  private readonly boundCompositionEnd = (e: CompositionEvent) => this.handleDOMCompositionEnd(e);
  private readonly boundWindowBlur = () => {
    this.isComposingInTextInput = false;
    this.rawHeldPhysicalCodes.clear();
    this.heldCodesDuringCinematicExit.clear();
    this.resetAllInputState();
    this.forceIdleSync();
  };
  private readonly boundWindowFocus = () => {
    this.lastWindowFocusTime = Date.now();
    this.syncTextInputFocusState();
    this.rawHeldPhysicalCodes.clear();
    this.heldCodesDuringCinematicExit.clear();
    this.resetAllInputState();
  };
  private readonly boundVisibilityChange = () => {
    if (typeof document !== 'undefined' && document.hidden) {
      this.boundWindowBlur();
    }
  };
  private readonly boundFocusChange = () => this.syncTextInputFocusState();
  private readonly boundFocusOut = (event: FocusEvent) => {
    if (BlackKnightPlayer.isEditableElement(event.target)) {
      this.isComposingInTextInput = false;
    }
    this.syncTextInputFocusState(event.relatedTarget);
  };
  private readonly boundPointerDown = (pointer: Phaser.Input.Pointer) => {
    if (this.isCinematicInputBlocked() || this.isPostCinematicSuppressActive()) {
      return;
    }
    if (pointer.leftButtonDown()) {
      // C4-132-01: Bỏ qua click chuột khi vừa lấy lại focus trong 350ms đầu
      if (Date.now() - this.lastWindowFocusTime < 350) {
        return;
      }
      // C4-132-01: Bỏ qua khi con trỏ chuột nằm trên vùng HUD góc trên trái hoặc thanh phím tắt dưới đáy
      if (pointer.y > 640 || (pointer.x < 340 && pointer.y < 160)) {
        return;
      }
      const uiScene = this.scene.scene.get('UIScene') as any;
      if (uiScene && (uiScene.isAnyModalOpen || uiScene.cinematicPilot?.isActive?.() || Date.now() - (uiScene.lastModalCloseTime || 0) < 250)) {
        return;
      }
      const gameScene = this.scene as any;
      if (gameScene && (gameScene.isGameplayInputLocked?.() || Date.now() - (gameScene.lastModalCloseTime || 0) < 250)) {
        return;
      }
      if (gameScene.isDebugObjectPicking?.()) return;
      if (gameScene.dialogueSystem && gameScene.dialogueSystem.isActive) {
        return;
      }
      if (!this.isActionLocked()) {
        this.pendingOneShotActions.add('attack');
      }
    } else if (pointer.rightButtonDown()) {
      if (Date.now() - this.lastWindowFocusTime < 350) return;
      if (pointer.y > 640 || (pointer.x < 340 && pointer.y < 160)) return;
      const uiScene = this.scene.scene.get('UIScene') as any;
      if (uiScene && (uiScene.isAnyModalOpen || uiScene.cinematicPilot?.isActive?.() || Date.now() - (uiScene.lastModalCloseTime || 0) < 250)) return;
      const gameScene = this.scene as any;
      if (gameScene && (gameScene.isGameplayInputLocked?.() || Date.now() - (gameScene.lastModalCloseTime || 0) < 250)) return;
      if (gameScene.dialogueSystem && gameScene.dialogueSystem.isActive) return;
      if (!this.isActionLocked()) {
        this.pendingOneShotActions.add('heavy_attack');
      }
    }
  };

  // Trạng thái hành động độc quyền (Exclusive Action States)
  readonly skills = new MeliodasSkills();
  private lunging = false;
  private _isAttacking: boolean = false;
  private _isHeavyAttacking: boolean = false;
  private _isWeaponArting: boolean = false;
  private _isParrying: boolean = false;
  private _isRolling: boolean = false;
  private _isTogglingWeapon: boolean = false;
  private _isInvulnerable: boolean = false;
  public counterWindowUntil: number = 0;
  private lastRollEndTime: number = 0;
  private _isWeaponDrawn: boolean = true;
  private _isHurt: boolean = false;
  private _isDead: boolean = false;
  private _isGathering: boolean = false;
  private _isInteracting: boolean = false;
  private _isUsingItem: boolean = false;
  private _isStaminaExhausted: boolean = false;
  private _lastAttackTime: number = 0;
  private _lastHeavyAttackTime: number = 0;
  private cancelAttackAnimation?: () => void;
  private defenseTimer?: Phaser.Time.TimerEvent;
  private attackCombo?: { facing: FacingDirection; remainingMs: number };
  private _lastWeaponArtTime: number = 0;
  private _lastParryTime: number = 0;
  private _lastRollTime: number = 0;
  private _lastAutoZoneCheckTime: number = 0;

  // V1.5 (BƯỚC V15-02): Bộ đếm bảo hiểm tự giải phóng khóa hành động (Safety Watchdog Timeout tối đa 600ms)
  public static readonly ACTION_SAFETY_TIMEOUT_MS: number = 600;
  private _actionLockTimestamp: number = 0;

  // V1.5 (BƯỚC V15-02): Bộ đệm chuyển hướng 40ms (Direction Buffer) chống giật hoạt ảnh khi nhấp nhả phím
  public static readonly DIRECTION_BUFFER_MS: number = 40;
  private desiredDirection: FacingDirection | null = null;
  private directionBufferStartTime: number = 0;
  private _wasMoving: boolean = false;

  // Lớp hiển thị đồ họa trực quan của chiếc đèn lồng hổ phách (C4-12-07 Lantern Overlay)
  private lanternOverlayImg: Phaser.GameObjects.Image | null = null;
  private footShadowGfx: Phaser.GameObjects.Graphics | null = null;
  private bufferedCombatAction: {
    kind: 'attack' | 'heavy_attack' | 'weapon_art' | 'parry' | 'roll' | 'skill_t' | 'skill_g';
    expiresAt: number;
  } | null = null;
  private lastLanternToggleTime: number = 0;

  // C4-13-01: Quản lý trạng thái ẩn nấp an toàn (Hiding & Stealth Stance)
  public lastSafePosition: { x: number; y: number } = { x: 0, y: 0 };
  public hidingTimestamp: number = 0;

  // C4-12-29: Tái sử dụng đối tượng Vector2 & Lantern Position tránh cấp phát rác (Zero-Allocation Pool)
  private cachedFootPos: Phaser.Math.Vector2 = new Phaser.Math.Vector2(0, 0);
  private cachedLanternPos: { x: number; y: number; isVisible: boolean } = { x: 0, y: 0, isVisible: true };

  /**
   * Nguồn trạng thái sinh tồn duy nhất (Single Authoritative Survival State từ PlayerState)
   */
  public get stats(): PlayerStats {
    return PlayerState.getInstance().stats;
  }

  public set stats(value: PlayerStats) {
    Object.assign(PlayerState.getInstance().stats, value);
  }

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, MELIODAS_LOCOMOTION_KEY, 'armed_idle_down_0');

    // Thêm sprite vào Scene và bật Arcade Physics
    scene.add.existing(this);
    scene.physics.add.existing(this);

    // The sprite origin is the world anchor. Atlas pivots place artwork around it.
    this.setOrigin(WAYFARER_ORIGIN_X, WAYFARER_ORIGIN_Y);
    this.setFlipX(false);

    // Cấu hình vùng va chạm vật lý nhỏ ở bàn chân (14×8 px, offset 25, 50)
    const body = this.body as Phaser.Physics.Arcade.Body;
    if (body) {
      body.setSize(WAYFARER_BODY_WIDTH, WAYFARER_BODY_HEIGHT);
      body.setOffset(WAYFARER_BODY_OFFSET_X, WAYFARER_BODY_OFFSET_Y);
      body.setCollideWorldBounds(true);
      this.on(Phaser.Animations.Events.ANIMATION_START, this.syncBodyFootAnchor, this);
      this.on(Phaser.Animations.Events.ANIMATION_UPDATE, this.syncBodyFootAnchor, this);
      this.on(Phaser.Animations.Events.ANIMATION_REPEAT, this.syncBodyFootAnchor, this);
    }

    // Khởi tạo phím điều khiển
    this.on(Phaser.Animations.Events.ANIMATION_START, () => { this.anims.timeScale = 1; });
    this.setupInput();

    // V1.5-09: Bóng đổ elip mềm ôm sát chân nhân vật theo chiều rộng vai (18px)
    this.footShadowGfx = scene.add.graphics();
    this.footShadowGfx.fillStyle(0x000000, 0.28);
    this.footShadowGfx.fillEllipse(0, 0, 18, 6);
    this.syncFootShadow();
    scene.physics.world.on(Phaser.Physics.Arcade.Events.WORLD_STEP, this.captureSteppedLocomotion, this);
    scene.events.on(Phaser.Scenes.Events.POST_UPDATE, this.syncAfterPhysics, this);

    // Khởi tạo lớp đồ họa đèn lồng trực quan gắn trên nhân vật (cached texture -> zero per-frame clear/fillCircle)
    const lanternTexKey = 'hw_lantern_aura_soft_v1';
    if (!scene.textures.exists(lanternTexKey)) {
      const g = scene.make.graphics({ x: 0, y: 0 }, false);
      g.fillStyle(0xf39c12, 0.02);
      g.fillCircle(66, 66, 64);
      g.fillStyle(0xf1c40f, 0.038);
      g.fillCircle(66, 66, 44);
      g.fillStyle(0xffe082, 0.065);
      g.fillCircle(66, 66, 26);
      g.generateTexture(lanternTexKey, 132, 132);
      g.destroy();
    }
    this.lanternOverlayImg = scene.add.image(x, y - 10, lanternTexKey);
    this.lanternOverlayImg.setOrigin(0.5, 0.5);
    this.lanternOverlayImg.setDepth(this.depth - 1);
    this.lanternOverlayImg.setVisible(false);

    // Hoạt ảnh mặc định ban đầu: The Mossbound Wayfarer đứng thở nhẹ hướng DOWN
    this.playIdleAnim();
    this.syncBodyFootAnchor();
  }

  private syncBodyFootAnchor(): void {
    const body = this.body as Phaser.Physics.Arcade.Body;
    if (!body) return;
    // Restore the standard origin when leaving an atlas with a custom VFX pivot.
    if (!this.frame.customPivot && (this.originX !== WAYFARER_ORIGIN_X || this.originY !== WAYFARER_ORIGIN_Y)) {
      this.setOrigin(WAYFARER_ORIGIN_X, WAYFARER_ORIGIN_Y);
    }
    const scale = this.getLocomotionArtworkScale();
    if (this.scaleX !== scale || this.scaleY !== scale) {
      this.setScale(scale);
      // The Arcade Body uses source units. Compensate so its world dimensions
      // and its position remain unchanged when only the artwork scale changes.
      body.setSize(WAYFARER_BODY_WIDTH / scale, WAYFARER_BODY_HEIGHT / scale, false);
      body.updateBounds();
    }

    // Wide VFX frames and scaled locomotion share the same world foot box.
    const localX = WAYFARER_BODY_OFFSET_X - WAYFARER_FRAME_WIDTH * WAYFARER_ORIGIN_X;
    const localY = WAYFARER_BODY_OFFSET_Y - WAYFARER_FRAME_HEIGHT * WAYFARER_ORIGIN_Y;
    const targetOffsetX = this.displayOriginX + localX / scale;
    const targetOffsetY = this.displayOriginY + localY / scale;
    if (Math.abs(body.offset.x - targetOffsetX) > 0.01 || Math.abs(body.offset.y - targetOffsetY) > 0.01) {
      body.setOffset(targetOffsetX, targetOffsetY);
    }
  }

  private getLocomotionArtworkScale(): number {
    const base = WAYFARER_BASE_SCALE;
    if (this.texture.key !== BLACK_KNIGHT_CONVERSION_MOTION_KEY) return base;
    const frameName = this.frame?.name ?? '';
    if (frameName.startsWith('armed_run_sequence_')) {
      return base * WAYFARER_ARMED_RUN_SCALE_RATIO;
    }
    if (frameName.startsWith('unarmed_run_sequence_')) {
      // The two six-frame unarmed passes were authored at different sizes; match both to walk/idle height.
      const frameIndex = Number(frameName.slice(frameName.lastIndexOf('_') + 1));
      return frameIndex < 6
        ? base * WAYFARER_UNARMED_RUN_PASS1_SCALE_RATIO
        : base * WAYFARER_UNARMED_RUN_PASS2_SCALE_RATIO;
    }
    if (frameName.startsWith('armed_roll_sequence_') || frameName.startsWith('unarmed_roll_sequence_')) {
      return base * WAYFARER_CONVERSION_ROLL_SCALE_RATIO;
    }
    return base;
  }

  private setupInput(): void {
    if (!this.scene.input || !this.scene.input.keyboard) return;

    this.cursors = this.scene.input.keyboard.createCursorKeys();
    this.keyW = this.scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W);
    this.keyA = this.scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A);
    this.keyS = this.scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S);
    this.keyD = this.scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D);
    this.keyShift = this.scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT);
    this.keyE = this.scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.E);
    this.keyF = this.scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.F);
    this.keySpace = this.scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.keyK = this.scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.K);
    this.keyR = this.scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.R);
    this.keyV = this.scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.V);
    this.keyZ = this.scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.Z);
    this.keyX = this.scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.X);

    this.attachDOMInputListeners();
    this.scene.input.on('pointerdown', this.boundPointerDown);
  }

  public static isEditableElement(target: EventTarget | Element | null | undefined): boolean {
    if (!target || typeof target !== 'object') return false;
    const el = target as HTMLElement;
    const tag = el.tagName ? el.tagName.toUpperCase() : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
      return true;
    }
    if (el.isContentEditable) {
      return true;
    }
    if (typeof el.getAttribute === 'function') {
      const ce = el.getAttribute('contenteditable');
      if (ce === 'true' || ce === '') return true;
    }
    if (typeof el.closest === 'function') {
      const parentCe = el.closest('[contenteditable="true"], [contenteditable=""], input, textarea, select');
      if (parentCe) return true;
    }
    return false;
  }

  public static isTextInputOrComposing(event?: KeyboardEvent | CompositionEvent | null): boolean {
    if (event) {
      if (BlackKnightPlayer.isEditableElement(event.target)) return true;
      if ('isComposing' in event && event.isComposing && BlackKnightPlayer.isEditableElement(document?.activeElement)) {
        return true;
      }
    }
    if (typeof document !== 'undefined' && BlackKnightPlayer.isEditableElement(document.activeElement)) {
      return true;
    }
    return false;
  }

  public static resolvePhysicalCode(event: KeyboardEvent): string | null {
    const rawCode = event.code || '';
    switch (rawCode) {
      case 'KeyW':
      case 'KeyA':
      case 'KeyS':
      case 'KeyD':
      case 'ArrowUp':
      case 'ArrowDown':
      case 'ArrowLeft':
      case 'ArrowRight':
      case 'ShiftLeft':
      case 'ShiftRight':
      case 'Space':
      case 'Enter':
      case 'NumpadEnter':
      case 'Escape':
      case 'Tab':
      case 'KeyE':
      case 'KeyF':
      case 'KeyQ':
      case 'KeyC':
      case 'KeyI':
      case 'KeyJ':
      case 'KeyB':
      case 'KeyN':
      case 'KeyM':
      case 'KeyK':
      case 'KeyT': case 'KeyG': case 'KeyY': case 'KeyU':
      case 'KeyR':
      case 'KeyV':
      case 'KeyZ':
      case 'KeyX':
      case 'ControlLeft':
      case 'ControlRight':
      case 'Digit1':
      case 'Digit2':
      case 'Numpad1':
      case 'Numpad2':
        return rawCode === 'NumpadEnter' ? 'Enter' : rawCode === 'Numpad1' ? 'Digit1' : rawCode === 'Numpad2' ? 'Digit2' : rawCode;
      default:
        break;
    }

    // Hỗ trợ gói ký tự Unicode (VK_PACKET keyCode=231 / IME keyCode=229) từ UniKey & EVKey (Telex / VNI)
    const rawKey = (event.key || '').toLowerCase();
    switch (rawKey) {
      case 'w':
      case 'ư':
      case 'ừ':
      case 'ứ':
      case 'ử':
      case 'ữ':
      case 'ự':
      case 'ă':
      case 'ằ':
      case 'ắ':
      case 'ẳ':
      case 'ẵ':
      case 'ặ':
      case 'ơ':
      case 'ờ':
      case 'ớ':
      case 'ở':
      case 'ỡ':
      case 'ợ':
        return 'KeyW';
      case 'a':
      case 'â':
      case 'ầ':
      case 'ấ':
      case 'ẩ':
      case 'ẫ':
      case 'ậ':
      case 'á':
      case 'à':
      case 'ả':
      case 'ã':
      case 'ạ':
        return 'KeyA';
      case 's':
        return 'KeyS';
      case 'd':
      case 'đ':
        return 'KeyD';
      case 'e':
      case 'ê':
      case 'ề':
      case 'ế':
      case 'ể':
      case 'ễ':
      case 'ệ':
      case 'é':
      case 'è':
      case 'ẻ':
      case 'ẽ':
      case 'ẹ':
        return 'KeyE';
      case 'f':
        return 'KeyF';
      case 'q':
        return 'KeyQ';
      case 'c':
        return 'KeyC';
      case 'b':
        return 'KeyB';
      case 'n':
        return 'KeyN';
      case 'i':
      case 'í':
      case 'ì':
      case 'ỉ':
      case 'ĩ':
      case 'ị':
        return 'KeyI';
      case 'j':
        return 'KeyJ';
      case 'm':
        return 'KeyM';
      case 'u':
      case 'ú':
      case 'ù':
      case 'ủ':
      case 'ũ':
      case 'ụ':
        return 'KeyU';
      case 't':
        return 'KeyT';
      case 'g':
        return 'KeyG';
      case 'y':
      case 'ý':
      case 'ỳ':
      case 'ỷ':
      case 'ỹ':
      case 'ỵ':
        return 'KeyY';
      case '1':
        return 'Digit1';
      case '2':
        return 'Digit2';
      case 'escape':
      case 'esc':
        return 'Escape';
      case 'enter':
        return 'Enter';
      case 'tab':
        return 'Tab';
      case ' ':
        return 'Space';
      case 'shift':
        return 'ShiftLeft';
      case 'arrowup':
        return 'ArrowUp';
      case 'arrowdown':
        return 'ArrowDown';
      case 'arrowleft':
        return 'ArrowLeft';
      case 'arrowright':
        return 'ArrowRight';
      default:
        break;
    }

    switch (event.keyCode) {
      case 87:
        return 'KeyW';
      case 65:
        return 'KeyA';
      case 83:
        return 'KeyS';
      case 68:
        return 'KeyD';
      case 69:
        return 'KeyE';
      case 70:
        return 'KeyF';
      case 81:
        return 'KeyQ';
      case 67:
        return 'KeyC';
      case 66:
        return 'KeyB';
      case 78:
        return 'KeyN';
      case 73:
        return 'KeyI';
      case 74:
        return 'KeyJ';
      case 77:
        return 'KeyM';
      case 49:
      case 97:
        return 'Digit1';
      case 50:
      case 98:
        return 'Digit2';
      case 27:
        return 'Escape';
      case 13:
        return 'Enter';
      case 9:
        return 'Tab';
      case 32:
        return 'Space';
      case 16:
        return 'ShiftLeft';
      case 38:
        return 'ArrowUp';
      case 40:
        return 'ArrowDown';
      case 37:
        return 'ArrowLeft';
      case 39:
        return 'ArrowRight';
      default:
        return null;
    }
  }

  public static isGameControlCode(code: string | null): boolean {
    if (!code) return false;
    switch (code) {
      case 'KeyW':
      case 'KeyA':
      case 'KeyS':
      case 'KeyD':
      case 'ArrowUp':
      case 'ArrowDown':
      case 'ArrowLeft':
      case 'ArrowRight':
      case 'ShiftLeft':
      case 'ShiftRight':
      case 'Space':
      case 'KeyE':
      case 'KeyF':
      case 'KeyQ':
      case 'KeyC':
      case 'KeyI':
      case 'KeyJ':
      case 'KeyB':
      case 'KeyN':
      case 'KeyM':
      case 'KeyK':
      case 'KeyT': case 'KeyG': case 'KeyY': case 'KeyU':
      case 'KeyR':
      case 'KeyV':
      case 'KeyZ':
      case 'KeyX':
      case 'ControlLeft':
      case 'ControlRight':
      case 'Digit1':
      case 'Digit2':
      case 'Tab':
      case 'Escape':
        return true;
      default:
        return false;
    }
  }

  private isEditableTextContext(eventTarget?: EventTarget | null): boolean {
    if (BlackKnightPlayer.isEditableElement(eventTarget)) return true;
    if (typeof document !== 'undefined' && BlackKnightPlayer.isEditableElement(document.activeElement)) {
      return true;
    }
    return false;
  }

  private setPhaserKeyboardsEnabled(enabled: boolean): void {
    if (!this.scene || !this.scene.game || !this.scene.game.scene) return;
    // Scene plugins can be disabled while Phaser's global DOM capture still
    // calls preventDefault. Release that capture while the player types.
    const keyboard = this.scene.input.keyboard;
    if (enabled) keyboard?.enableGlobalCapture();
    else keyboard?.disableGlobalCapture();
    for (const sc of this.scene.game.scene.scenes) {
      if (sc && sc.input && sc.input.keyboard) {
        sc.input.keyboard.enabled = enabled;
        if (!enabled) {
          sc.input.keyboard.resetKeys();
        }
      }
    }
  }

  private syncTextInputFocusState(eventTarget?: EventTarget | null): void {
    const focused = this.isEditableTextContext(eventTarget);
    this.isTextInputFocused = focused;
    if (focused || this.isComposingInTextInput) {
      this.rawHeldPhysicalCodes.clear();
      this.setPhaserKeyboardsEnabled(false);
      this.resetAllInputState();
    } else {
      this.setPhaserKeyboardsEnabled(true);
    }
  }

  private attachDOMInputListeners(): void {
    if (typeof window === 'undefined') return;

    if (BlackKnightPlayer.activeDOMListenerOwner && BlackKnightPlayer.activeDOMListenerOwner !== this) {
      BlackKnightPlayer.activeDOMListenerOwner.cleanupDOMListeners();
    }
    if (this.domListenersAttached) {
      this.cleanupDOMListeners();
    }

    window.addEventListener('keydown', this.boundKeyDown, { capture: true, passive: false });
    window.addEventListener('keydown', this.boundPreventDefaultBubble, { capture: false, passive: false });
    window.addEventListener('keyup', this.boundKeyUp, { capture: true, passive: false });
    window.addEventListener('compositionstart', this.boundCompositionStart, { capture: true });
    window.addEventListener('compositionend', this.boundCompositionEnd, { capture: true });
    window.addEventListener('blur', this.boundWindowBlur);
    window.addEventListener('pagehide', this.boundWindowBlur);
    this.scene.game.canvas.addEventListener('blur', this.boundWindowBlur);
    this.scene.game.canvas.addEventListener('pointercancel', this.boundWindowBlur);
    window.addEventListener('focus', this.boundWindowFocus);
    window.addEventListener('focusin', this.boundFocusChange, { capture: true });
    window.addEventListener('focusout', this.boundFocusOut, { capture: true });
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.boundVisibilityChange);
    }

    this.domListenersAttached = true;
    BlackKnightPlayer.activeDOMListenerOwner = this;

    this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanupDOMListeners());
    this.once(Phaser.GameObjects.Events.DESTROY, () => this.cleanupDOMListeners());
  }

  public cleanupDOMListeners(): void {
    if (typeof window !== 'undefined' && this.domListenersAttached) {
      window.removeEventListener('keydown', this.boundKeyDown, { capture: true });
      window.removeEventListener('keydown', this.boundPreventDefaultBubble, { capture: false });
      window.removeEventListener('keyup', this.boundKeyUp, { capture: true });
      window.removeEventListener('compositionstart', this.boundCompositionStart, { capture: true });
      window.removeEventListener('compositionend', this.boundCompositionEnd, { capture: true });
      window.removeEventListener('blur', this.boundWindowBlur);
      window.removeEventListener('pagehide', this.boundWindowBlur);
      this.scene?.game?.canvas?.removeEventListener('blur', this.boundWindowBlur);
      this.scene?.game?.canvas?.removeEventListener('pointercancel', this.boundWindowBlur);
      window.removeEventListener('focus', this.boundWindowFocus);
      window.removeEventListener('focusin', this.boundFocusChange, { capture: true });
      window.removeEventListener('focusout', this.boundFocusOut, { capture: true });
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', this.boundVisibilityChange);
      }
    }
    this.domListenersAttached = false;
    if (BlackKnightPlayer.activeDOMListenerOwner === this) {
      BlackKnightPlayer.activeDOMListenerOwner = null;
    }
    this.resetAllInputState();
  }

  private isMovementOrSprintCode(code: string): boolean {
    return (
      code === 'KeyW' ||
      code === 'KeyA' ||
      code === 'KeyS' ||
      code === 'KeyD' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'ShiftLeft' ||
      code === 'ShiftRight'
    );
  }

  private static hasHardwarePhysicalCode(event: KeyboardEvent, resolvedCode: string | null): boolean {
    if (!resolvedCode || !event.code) return false;
    if (event.code === resolvedCode) return true;
    return (
      (event.code === 'NumpadEnter' && resolvedCode === 'Enter') ||
      (event.code === 'Numpad1' && resolvedCode === 'Digit1') ||
      (event.code === 'Numpad2' && resolvedCode === 'Digit2')
    );
  }

  private static isImeMovementPacket(event: KeyboardEvent): boolean {
    return event.keyCode === 229 || event.keyCode === 231 || event.key === 'Process' ||
      (!event.code && event.keyCode === 0) ||
      (event.isComposing && (!event.code || event.keyCode === 0));
  }

  private syncPhysicalShift(event: KeyboardEvent, code: string | null, pressed: boolean, isSyntheticPacket: boolean): void {
    if (isSyntheticPacket) {
      // Chỉ bỏ qua gói ký tự tổng hợp (VK_PACKET không có event.code), vẫn cho phép event.code thật dưới IME 229 đồng bộ Shift
      return;
    }

    const modifierShift = event.getModifierState('Shift');
    this.lastModifierShift = modifierShift;
    const isShift = code === 'ShiftLeft' || code === 'ShiftRight';
    if (isShift && pressed) this.activePhysicalCodes.add(code);
    if (isShift && !pressed) this.activePhysicalCodes.delete(code);

    const otherShift = code === 'ShiftLeft' ? 'ShiftRight' : 'ShiftLeft';
    this.isPhysicalShiftHeld = isShift
      ? pressed || this.isPhysicalCodeDown(otherShift)
      : modifierShift;
    if (this.isPhysicalShiftHeld) {
      this.shiftExpiresAt = performance.now() + BlackKnightPlayer.SHIFT_WATCHDOG_TIMEOUT_MS;
    } else {
      this.shiftExpiresAt = 0;
      this.releasePhysicalCode('ShiftLeft');
      this.releasePhysicalCode('ShiftRight');
    }
  }

  private resetPhaserKeyForCode(code: string): void {
    switch (code) {
      case 'KeyW':
        this.keyW?.reset();
        break;
      case 'KeyA':
        this.keyA?.reset();
        break;
      case 'KeyS':
        this.keyS?.reset();
        break;
      case 'KeyD':
        this.keyD?.reset();
        break;
      case 'ArrowUp':
        this.cursors?.up?.reset();
        break;
      case 'ArrowDown':
        this.cursors?.down?.reset();
        break;
      case 'ArrowLeft':
        this.cursors?.left?.reset();
        break;
      case 'ArrowRight':
        this.cursors?.right?.reset();
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        this.keyShift?.reset();
        this.cursors?.shift?.reset();
        break;
      case 'KeyE':
        this.keyE?.reset();
        break;
      case 'KeyF':
        this.keyF?.reset();
        break;
      case 'Space':
        this.keySpace?.reset();
        break;
    }
  }

  private releasePhysicalCode(code: string): void {
    this.activePhysicalCodes.delete(code);
    this.movementHolds.delete(code);
    this.physicalKeyHeldForOneShot.delete(code);
    this.resetPhaserKeyForCode(code);
    if ((code === 'ShiftLeft' || code === 'ShiftRight') &&
        !this.isPhysicalCodeDown('ShiftLeft') && !this.isPhysicalCodeDown('ShiftRight')) {
      this.isPhysicalShiftHeld = false;
      this.shiftExpiresAt = 0;
    }
  }

  public resetAllInputState(): void {
    // V1.5: Giải phóng cưỡng bức trạng thái khóa hành động nếu không tử vong, chống đơ nhân vật
    if (!this._isDead) {
      this.forceUnlockActionState();
    }
    this.desiredDirection = null;
    this.directionBufferStartTime = 0;
    this._wasMoving = false;

    this.isPhysicalShiftHeld = false;
    this.shiftExpiresAt = 0;
    this.lastModifierShift = false;
    this.hasResolvedMovement = false;
    this.stats.isSprinting = false;
    this.nextPhysicsGait = 'idle';
    this.steppedGait = null;
    this.activePhysicalCodes.clear();
    this.movementHolds.clear();
    this.physicalKeyHeldForOneShot.clear();
    this.pendingOneShotActions.clear();
    this.eKeyJustPressed = false;

    this.keyW?.reset();
    this.keyA?.reset();
    this.keyS?.reset();
    this.keyD?.reset();
    this.keyShift?.reset();
    this.keyE?.reset();
    this.keyF?.reset();
    this.keySpace?.reset();
    this.cursors?.up?.reset();
    this.cursors?.down?.reset();
    this.cursors?.left?.reset();
    this.cursors?.right?.reset();
    this.cursors?.shift?.reset();

    if (this.scene && this.scene.input && this.scene.input.keyboard) {
      this.scene.input.keyboard.resetKeys();
    }

    const body = this.body as Phaser.Physics.Arcade.Body | undefined;
    if (body && typeof body.setVelocity === 'function') {
      body.setVelocity(0, 0);
    }
  }

  public resumeHeldMovementAfterReading(): void {
    this.resetAllInputState();
    if (this.isCinematicInputBlocked() || this.isEditableTextContext() || this.isPostCinematicSuppressActive()) return;
    this.forceIdleSync();

    const expiresAt = performance.now() + 2000;
    for (const code of this.rawHeldPhysicalCodes) {
      if (!this.isMovementOrSprintCode(code)) continue;
      this.activePhysicalCodes.add(code);
      if (code === 'ShiftLeft' || code === 'ShiftRight') {
        this.isPhysicalShiftHeld = true;
      } else {
        this.movementHolds.set(code, { confirmed: true, expiresAt });
      }
    }
  }

  public isCinematicInputBlocked(): boolean {
    if (this.cinematicInputShieldActive) return true;
    const gameScene = this.scene as any;
    const uiScene = this.scene?.scene ? (this.scene.scene.get('UIScene') as any) : null;
    return Boolean(gameScene?.isGameplayInputLocked?.() || uiScene?.cinematicPilot?.isActive?.());
  }

  public isPostCinematicSuppressActive(): boolean {
    return Date.now() < this.postCinematicSuppressUntil || this.heldCodesDuringCinematicExit.size > 0;
  }

  public beginCinematicInputShield(stowWeapon: boolean = true): void {
    this.cinematicInputShieldActive = true;
    this.postCinematicSuppressUntil = 0;
    this.heldCodesDuringCinematicExit.clear();
    this.resetAllInputState();
    if (stowWeapon) {
      this._isWeaponDrawn = false;
    }
    this._isTogglingWeapon = false;
    this._isAttacking = false;
    this._isHeavyAttacking = false;
    this._isWeaponArting = false;
    this._isParrying = false;
    this._isRolling = false;
    this._actionLockTimestamp = 0;
    this.attackCombo = undefined;
    this.forceIdleSync();
  }

  /**
   * M2: Đưa vận tốc, trạng thái khóa ngắn và hoạt ảnh về Idle ổn định ngay lập tức
   * để tránh tiếp tục phát Walk/Run hoặc trượt trên mặt đất khi bắt đầu/thoát hội thoại hoặc mất focus.
   */
  public forceIdleSync(): void {
    if (!this.anims || !this.scene || !this.active || this._isDead) return;
    this.setVelocity(0, 0);
    const body = this.body as Phaser.Physics.Arcade.Body | undefined;
    if (body && typeof body.setVelocity === 'function') {
      body.setVelocity(0, 0);
    }
    this.stats.isSprinting = false;
    this._wasMoving = false;
    this.hasResolvedMovement = false;
    this.justStartedMove = false;
    this.steppedDist = 0;
    this.substepTime = 0;
    this.currentMoveVx = 0;
    this.currentMoveVy = 0;
    this.prevRawMoveX = 0;
    this.prevRawMoveY = 0;
    this.nextPhysicsGait = 'idle';
    this.steppedGait = null;
    this.lastPostPhysicsX = this.x;
    this.lastPostPhysicsY = this.y;
    if (!this.isActionLocked() || (this.anims.currentAnim?.key && /_(walk|run)_/.test(this.anims.currentAnim.key))) {
      this.forceUnlockActionState();
      const idleKey = this.getIdleAnimationKey();
      if (idleKey && (this.anims.currentAnim?.key !== idleKey || !this.anims.isPlaying)) {
        this.safePlayAnim(idleKey, true);
      }
    }
  }

  public endCinematicInputShield(suppressMs: number = 650): void {
    this.cinematicInputShieldActive = false;
    this.postCinematicSuppressUntil = Math.max(this.postCinematicSuppressUntil, Date.now() + suppressMs);
    for (const c of this.rawHeldPhysicalCodes) {
      this.heldCodesDuringCinematicExit.add(c);
    }
    for (const c of this.activePhysicalCodes) {
      this.heldCodesDuringCinematicExit.add(c);
    }
    for (const c of this.physicalKeyHeldForOneShot) {
      this.heldCodesDuringCinematicExit.add(c);
    }
    this.resetAllInputState();
    this.forceIdleSync();
  }

  /**
   * HW-DEV05-Q6 (M1): Khóa tạm thời hành động chiến đấu/kỹ năng sau khi đóng modal để tránh click/phím rò rỉ.
   */
  public suppressCombatInput(durationMs: number = 320): void {
    this.postCinematicSuppressUntil = Math.max(this.postCinematicSuppressUntil, Date.now() + durationMs);
    this.pendingOneShotActions.clear();
  }

  private static isCombatOrDialogueSuppressCode(code: string): boolean {
    return (
      code === 'Space' ||
      code === 'Enter' ||
      code === 'NumpadEnter' ||
      code === 'Escape' ||
      code === 'KeyE' ||
      code === 'KeyK' ||
      code === 'KeyT' || code === 'KeyG' || code === 'KeyY' ||
      code === 'KeyR' ||
      code === 'KeyV' ||
      code === 'KeyZ' ||
      code === 'KeyX' ||
      code === 'KeyC' ||
      code === 'KeyI' ||
      code === 'KeyJ' ||
      code === 'Tab' ||
      code === 'ControlLeft' ||
      code === 'ControlRight'
    );
  }

  private handleDOMCompositionStart(event: CompositionEvent): void {
    if (this.isEditableTextContext(event.target)) {
      this.isComposingInTextInput = true;
      this.setPhaserKeyboardsEnabled(false);
      this.resetAllInputState();
    }
  }

  private handleDOMCompositionEnd(event: CompositionEvent): void {
    this.isComposingInTextInput = false;
    if (this.isEditableTextContext(event.target)) {
      this.resetAllInputState();
      return;
    }
    this.setPhaserKeyboardsEnabled(true);
    this.physicalKeyHeldForOneShot.clear();
  }

  private handleDOMKeyDown(event: KeyboardEvent): void {
    if (this.isEditableTextContext(event.target) || this.isComposingInTextInput) {
      this.isTextInputFocused = true;
      this.setPhaserKeyboardsEnabled(false);
      this.resetAllInputState();
      return;
    }

    if (this.isTextInputFocused) {
      this.isTextInputFocused = false;
      this.setPhaserKeyboardsEnabled(true);
    }

    // B04-07A: Khi bất kỳ Modal nào đang mở hoặc Gameplay Input bị khóa, chặn hoàn toàn input rơi xuống gameplay
    const gameScene = this.scene as any;
    const uiScene = this.scene.scene ? (this.scene.scene.get('UIScene') as any) : null;
    const isCinematicBlocked = this.isCinematicInputBlocked();
    const isUIBusy = Boolean(
      isCinematicBlocked ||
      (uiScene && (uiScene.isAnyModalOpen || uiScene.cinematicPilot?.isActive?.())) ||
      (gameScene && gameScene.dialogueSystem && gameScene.dialogueSystem.isActive)
    );

    const code = BlackKnightPlayer.resolvePhysicalCode(event);
    const hasHardwareCode = BlackKnightPlayer.hasHardwarePhysicalCode(event, code);
    if (code && (hasHardwareCode || !this.isMovementOrSprintCode(code))) {
      this.rawHeldPhysicalCodes.add(code);
    }

    if (gameScene.isTransitioning) {
      event.stopImmediatePropagation();
      return;
    }

    if (isUIBusy) {
      if (code && this.isMovementOrSprintCode(code)) {
        this.releasePhysicalCode(code);
      }
      this.pendingOneShotActions.clear();
      return;
    }

    if (code && (this.heldCodesDuringCinematicExit.has(code) || (Date.now() < this.postCinematicSuppressUntil && BlackKnightPlayer.isCombatOrDialogueSuppressCode(code)))) {
      this.pendingOneShotActions.clear();
      return;
    }

    // A repeat can maintain a current movement hold, but cannot recreate one
    // cleared by blur, a modal or a zone transition. Keep Phaser in sync.
    const switchingShift = (code === 'ShiftLeft' && this.isPhysicalCodeDown('ShiftRight')) ||
      (code === 'ShiftRight' && this.isPhysicalCodeDown('ShiftLeft'));
    if (event.repeat && code && !switchingShift &&
        (!this.isMovementOrSprintCode(code) || !this.activePhysicalCodes.has(code))) {
      event.stopImmediatePropagation();
      return;
    }

    const isImePacket = BlackKnightPlayer.isImeMovementPacket(event);
    const isSyntheticPacket = isImePacket && !hasHardwareCode;
    const isShift = code === 'ShiftLeft' || code === 'ShiftRight';
    this.syncPhysicalShift(event, code, true, isSyntheticPacket);
    if (!code) return;

    if (this.isMovementOrSprintCode(code)) {
      if (isShift) {
        if (isSyntheticPacket) event.stopImmediatePropagation();
        return;
      }

      // Preserve hardware confirmation when event.code is present even if Windows IME wraps keyCode=229.
      // Pure synthetic VK_PACKET/codeless packets get a finite 450ms hold so they cannot stick forever.
      const confirmed = hasHardwareCode || !isImePacket || this.movementHolds.get(code)?.confirmed === true;
      const expiresAt = performance.now() + (confirmed ? 2000 : 450);
      this.movementHolds.set(code, { confirmed, expiresAt });
      this.activePhysicalCodes.add(code);
      return;
    }

    // Các hành động 1 lần (One-shot) — Chống lặp khi giữ phím
    if (this.physicalKeyHeldForOneShot.has(code)) {
      return;
    }

    this.physicalKeyHeldForOneShot.add(code);
    if (code === 'KeyE') {
      this.pendingOneShotActions.add('interact');
    } else if (code === 'KeyF') {
      this.pendingOneShotActions.add('lantern');
    } else if (code === 'Space') {
      this.pendingOneShotActions.add('attack');
    } else if (code === 'KeyK') {
      this.pendingOneShotActions.add('heavy_attack');
    } else if (code === 'KeyT' || code === 'KeyG' || code === 'KeyY') {
      if (!event.repeat && !event.ctrlKey && !event.altKey && !event.metaKey) {
        this.pendingOneShotActions.add(code === 'KeyT' ? 'skill_t' : code === 'KeyG' ? 'skill_g' : 'skill_cycle');
      }
    } else if (code === 'KeyR') {
      this.pendingOneShotActions.add('weapon_art');
    } else if (code === 'KeyV') {
      this.pendingOneShotActions.add('parry');
    } else if (code === 'KeyZ' || code === 'ControlLeft' || code === 'ControlRight') {
      this.pendingOneShotActions.add('roll');
    } else if (code === 'KeyX') {
      this.pendingOneShotActions.add('weapon_toggle');
    } else if (code === 'KeyQ') {
      this.pendingOneShotActions.add('throw_lure');
    } else if (code === 'Digit1') {
      this.pendingOneShotActions.add('poultice');
    } else if (code === 'Digit2') {
      this.pendingOneShotActions.add('oil');
    } else if (code === 'Digit3') {
      this.pendingOneShotActions.add('emergency');
    } else if (code === 'KeyM') {
      this.pendingOneShotActions.add('mute');
    }

    if ((isSyntheticPacket || event.isComposing || !hasHardwareCode) && typeof window !== 'undefined') {
      window.setTimeout(() => {
        this.physicalKeyHeldForOneShot.delete(code);
      }, 180);
    }
  }

  private handleBubblePreventDefault(event: KeyboardEvent): void {
    if (this.isEditableTextContext(event.target) || this.isComposingInTextInput) return;
    const code = BlackKnightPlayer.resolvePhysicalCode(event);
    if (
      code === 'Tab' ||
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      // Thực hiện preventDefault ở pha bubble sau Phaser KeyboardManager để không làm rơi phím UI/Dialogue mà vẫn chặn cuộn trang/chuyển focus Tab
      event.preventDefault();
    }
  }

  private handleDOMKeyUp(event: KeyboardEvent): void {
    if (this.isEditableTextContext(event.target) || this.isComposingInTextInput) {
      this.resetAllInputState();
      return;
    }

    const code = BlackKnightPlayer.resolvePhysicalCode(event);
    const hasHardwareCode = BlackKnightPlayer.hasHardwarePhysicalCode(event, code);
    const isImePacket = BlackKnightPlayer.isImeMovementPacket(event);
    const isSyntheticPacket = isImePacket && !hasHardwareCode;
    if (code && (!isSyntheticPacket || !this.isMovementOrSprintCode(code))) {
      this.rawHeldPhysicalCodes.delete(code);
      this.heldCodesDuringCinematicExit.delete(code);
    }
    if ((this.scene as { isTransitioning?: boolean }).isTransitioning) {
      if (code) this.releasePhysicalCode(code);
      return;
    }
    this.syncPhysicalShift(event, code, false, isSyntheticPacket);
    if (!code) return;

    if (
      isSyntheticPacket &&
      this.isMovementOrSprintCode(code) &&
      code !== 'ShiftLeft' &&
      code !== 'ShiftRight' &&
      this.movementHolds.get(code)?.confirmed === true
    ) {
      // Only skip synthetic VK_PACKET keyup when a confirmed physical hold is active.
      // When event.code IS present (even under Windows IME keyCode=229) or hold is unconfirmed, release cleanly!
      event.stopImmediatePropagation();
      return;
    }
    this.releasePhysicalCode(code);
  }

  public consumeAction(action: OneShotAction): boolean {
    if (this._isDead) return false;
    return this.consumeOneShotAction(action);
  }

  private consumeOneShotAction(action: OneShotAction): boolean {
    if (this._isDead) {
      this.pendingOneShotActions.clear();
      return false;
    }
    if (this.pendingOneShotActions.has(action)) {
      this.pendingOneShotActions.delete(action);
      return true;
    }
    return false;
  }

  public isLureRequested(): boolean {
    if (this._isDead) return false;
    return this.consumeOneShotAction('throw_lure');
  }

  public isCraftingRequested(): boolean {
    if (this._isDead) return false;
    return this.consumeOneShotAction('craft');
  }

  public isJournalRequested(): boolean {
    if (this._isDead) return false;
    return this.consumeOneShotAction('journal');
  }

  public isPauseRequested(): boolean {
    if (this._isDead) return false;
    return this.consumeOneShotAction('pause');
  }

  public isPoulticeRequested(): boolean {
    if (this._isDead) return false;
    return this.consumeOneShotAction('poultice');
  }

  public isOilRequested(): boolean {
    if (this._isDead) return false;
    return this.consumeOneShotAction('oil');
  }

  public isEmergencyRequested(): boolean {
    if (this._isDead) return false;
    return this.consumeOneShotAction('emergency');
  }

  public isMuteRequested(): boolean {
    if (this._isDead) return false;
    return this.consumeOneShotAction('mute');
  }

  public isPhysicalCodeDown(code: string): boolean {
    return this.activePhysicalCodes.has(code);
  }

  public update(time: number, delta: number): void {
    super.update(time, delta);
    this.skills.tick(delta);
    this.nextPhysicsGait = 'idle';
    if (this.attackCombo) {
      this.attackCombo.remainingMs -= delta;
      if (this.attackCombo.remainingMs <= 0) this.attackCombo = undefined;
    }

    if (this._isDead) {
      this.setVelocity(0, 0);
      return;
    }

    if (this.isCinematicInputBlocked()) {
      this.pendingOneShotActions.clear();
      this.forceIdleSync();
      return;
    }

    // V1.5 (BƯỚC V15-02): BỘ ĐẾM BẢO HIỂM TỰ GIẢI PHÓNG HÀNH ĐỘNG (SAFETY WATCHDOG TIMEOUT 600ms)
    // Nếu nhân vật bị kẹt ở bất kỳ trạng thái khóa hành động nào (tấn công, nhặt đồ [E], dùng vật phẩm, trúng đòn)
    // vượt quá 600ms mà animation không tự hoàn tất (do frame drop, timer trôi, đóng hộp thoại hoặc chuyển cảnh),
    // tự động cưỡng bức giải phóng trạng thái khóa để người chơi không bao giờ bị đơ phím hay đứng im.
    if (this.isActionLocked() && !this._isDead) {
      const now = performance.now();
      if (this._actionLockTimestamp > 0 && now - this._actionLockTimestamp > BlackKnightPlayer.ACTION_SAFETY_TIMEOUT_MS) {
        this.forceUnlockActionState();
        this.playIdleAnim();
      }
    }

    // C4-13-01: Ưu tiên xử lý phím tương tác [E] trước các lệnh khóa di chuyển/ẩn nấp
    const phaserE = this.keyE ? Phaser.Input.Keyboard.JustDown(this.keyE) : false;
    const physicalE = this.consumeOneShotAction('interact');
    this.eKeyJustPressed = phaserE || physicalE;

    // Khi đang ẩn nấp: triệt tiêu vận tốc di chuyển vật lý nhưng bảo toàn khả năng nhận diện phím [E] và phím di chuyển
    if (this.stats.isHiding) {
      this.setVelocity(0, 0);
      if (this.body) {
        (this.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
      }
      return;
    }

    // Không kích hoạt điều khiển nhân vật khi đang gõ văn bản hoặc đang ghép chữ trong ô nhập liệu
    if (this.isTextInputFocused || this.isComposingInTextInput || this.isEditableTextContext()) {
      this.setVelocity(0, 0);
      this.playIdleAnim();
      return;
    }

    // Xử lý bật/tắt đèn lồng [F] (tiêu thụ đồng thời cả Phaser KeyF và Physical KeyF để tránh bật/tắt kép)
    const phaserF = this.keyF ? Phaser.Input.Keyboard.JustDown(this.keyF) : false;
    const physicalF = this.consumeOneShotAction('lantern');
    if (phaserF || physicalF) {
      this.toggleLantern();
    }

    const suppressCombatAfterCinematic = this.isPostCinematicSuppressActive();
    const nowInputMs = performance.now();
    const castT = this.consumeOneShotAction('skill_t');
    const castG = this.consumeOneShotAction('skill_g');
    const cycle = this.consumeOneShotAction('skill_cycle');
    const phaserSpace = this.keySpace ? Phaser.Input.Keyboard.JustDown(this.keySpace) : false;
    const physicalSpace = this.consumeOneShotAction('attack');
    const phaserK = this.keyK ? Phaser.Input.Keyboard.JustDown(this.keyK) : false;
    const physicalK = this.consumeOneShotAction('heavy_attack');
    const phaserR = this.keyR ? Phaser.Input.Keyboard.JustDown(this.keyR) : false;
    const physicalR = this.consumeOneShotAction('weapon_art');
    const phaserV = this.keyV ? Phaser.Input.Keyboard.JustDown(this.keyV) : false;
    const physicalV = this.consumeOneShotAction('parry');
    const phaserZ = this.keyZ ? Phaser.Input.Keyboard.JustDown(this.keyZ) : false;
    const physicalRoll = this.consumeOneShotAction('roll');
    const phaserX = this.keyX ? Phaser.Input.Keyboard.JustDown(this.keyX) : false;
    const physicalX = this.consumeOneShotAction('weapon_toggle');

    if (suppressCombatAfterCinematic) {
      this.bufferedCombatAction = null;
    } else if (this.isActionLocked() && !this._isDead && !this._isHurt) {
      const BUFFER_MS = 150;
      if (phaserZ || physicalRoll) this.bufferedCombatAction = { kind: 'roll', expiresAt: nowInputMs + BUFFER_MS };
      else if (phaserV || physicalV) this.bufferedCombatAction = { kind: 'parry', expiresAt: nowInputMs + BUFFER_MS };
      else if (phaserR || physicalR) this.bufferedCombatAction = { kind: 'weapon_art', expiresAt: nowInputMs + BUFFER_MS };
      else if (phaserK || physicalK) this.bufferedCombatAction = { kind: 'heavy_attack', expiresAt: nowInputMs + BUFFER_MS };
      else if (castT) this.bufferedCombatAction = { kind: 'skill_t', expiresAt: nowInputMs + BUFFER_MS };
      else if (castG) this.bufferedCombatAction = { kind: 'skill_g', expiresAt: nowInputMs + BUFFER_MS };
      else if (phaserSpace || physicalSpace) this.bufferedCombatAction = { kind: 'attack', expiresAt: nowInputMs + BUFFER_MS };
    }

    if (!suppressCombatAfterCinematic && !this.isActionLocked()) {
      let triggered = false;
      if (!this.eKeyJustPressed) {
        if (cycle) { this.skills.cycle(); triggered = true; }
        else if (castT || castG) { this.castArt(arts[this.skills.equipped[castT ? 0 : 1]]); triggered = true; }
      }
      if (!triggered && (phaserSpace || physicalSpace)) triggered = this.attack();
      if (!triggered && (phaserK || physicalK)) triggered = this.heavyAttack();
      if (!triggered && (phaserR || physicalR)) triggered = this.weaponArt();
      if (!triggered && (phaserV || physicalV)) triggered = this.parry();
      if (!triggered && (phaserZ || physicalRoll)) triggered = this.roll();
      if (!triggered && (phaserX || physicalX)) triggered = this.toggleWeapon();

      if (!triggered && this.bufferedCombatAction) {
        const queued = this.bufferedCombatAction;
        this.bufferedCombatAction = null;
        if (nowInputMs <= queued.expiresAt) {
          if (queued.kind === 'roll') this.roll();
          else if (queued.kind === 'parry') this.parry();
          else if (queued.kind === 'weapon_art') this.weaponArt();
          else if (queued.kind === 'heavy_attack') this.heavyAttack();
          else if (queued.kind === 'skill_t') this.castArt(arts[this.skills.equipped[0]]);
          else if (queued.kind === 'skill_g') this.castArt(arts[this.skills.equipped[1]]);
          else if (queued.kind === 'attack') this.attack();
        }
      }
    }

    // Tự động rút / tra kiếm theo phân khu an toàn & nguy hiểm
    const nowPerf = performance.now();
    const gameScene = this.scene as any;
    if (gameScene.currentZoneId && nowPerf - this._lastAutoZoneCheckTime > 600) {
      this._lastAutoZoneCheckTime = nowPerf;
      this.checkZoneWeaponAutoState(gameScene.currentZoneId, this.x, this.y);
    }
    for (const [code, hold] of this.movementHolds) {
      if (nowPerf < hold.expiresAt) continue;
      this.releasePhysicalCode(code);
    }
    // A Shift inferred from a modifier packet expires. A physical hold ends on release or focus reset.
    const confirmedShift = this.isPhysicalCodeDown('ShiftLeft') || this.isPhysicalCodeDown('ShiftRight');
    if (!confirmedShift && this.shiftExpiresAt > 0 && nowPerf >= this.shiftExpiresAt) {
      this.shiftExpiresAt = 0;
      this.isPhysicalShiftHeld = false;
      this.releasePhysicalCode('ShiftLeft');
      this.releasePhysicalCode('ShiftRight');
    }

    // Xử lý di chuyển nếu không đang bị khóa hành động
    if (!this.isActionLocked()) {
      this.handleMovement(delta);
    } else {
      this.currentMoveVx = 0;
      this.currentMoveVy = 0;
      this.justStartedMove = false;
      this.prevRawMoveX = 0;
      this.prevRawMoveY = 0;
      this.stats.isSprinting = false;
      if (!this._isRolling && !this.lunging) this.setVelocity(0, 0);
    }

    // C4-14-11 Display Guardrail: Bảo đảm nhân vật chính luôn hiển thị đầy đủ Sprite (visible = true, alpha = 1)
    // khi không ẩn nấp và không chết, chống tàng hình hoặc mờ đục ngoài ý muốn khi chuyển phân khu
    if (!this.stats.isHiding && !this._isDead) {
      if (!this.visible) {
        this.setVisible(true);
      }
      if (!this._isHurt && this.alpha < 1) {
        this.setAlpha(1);
      }
      if (!this._isHurt && this.isTinted) {
        this.clearTint();
      }
    }

    // Cập nhật độ sâu đồ họa theo trục trời (Y-sorting) chỉ khi thay đổi integer Y
    const targetDepth = Math.floor(this.y);
    if (this.depth !== targetDepth) {
      this.setDepth(targetDepth);
    }

    // Cập nhật lớp hiển thị đèn lồng hổ phách theo tư thế và nhịp chuyển động (C4-12-07)
    // Lantern follows the resolved frame in POST_UPDATE.

  }

  private resolvedStepSpeed = 0;
  private substepTime = 0;
  private captureSteppedLocomotion(seconds: number): void {
    // Arcade steps before GameScene.update selects the next velocity and gait.
    const body = this.body as Phaser.Physics.Arcade.Body | null;
    if (!body?.enable) return;
    // Accumulate full displacement & time across all substeps since the last POST_UPDATE.
    const stepD = Math.hypot(body.x - body.prevFrame.x, body.y - body.prevFrame.y);
    this.substepTime += seconds;
    this.steppedDist += stepD;
    if (this.substepTime > 0) this.resolvedStepSpeed = this.steppedDist / this.substepTime;
    this.steppedGait = this.nextPhysicsGait;
    this.steppedFacing = this.facing;
    this.hasResolvedMovement = this.steppedDist >= BlackKnightPlayer.MIN_MOVEMENT_DELTA;
    this.stats.isSprinting = this.steppedGait === 'run' && this.hasResolvedMovement;
  }

  private syncAfterPhysics(): void {
    const actualDx = Number.isFinite(this.lastPostPhysicsX) ? (this.x - this.lastPostPhysicsX) : 0;
    const actualDy = Number.isFinite(this.lastPostPhysicsY) ? (this.y - this.lastPostPhysicsY) : 0;
    this.lastPostPhysicsX = this.x;
    this.lastPostPhysicsY = this.y;

    const totalSteppedDist = this.steppedDist;
    this.steppedDist = 0;
    this.substepTime = 0;
    const steppedGait = this.steppedGait;
    this.steppedGait = null;
    const startingStep = this.justStartedMove;
    this.justStartedMove = false;
    if (
      this.body &&
      this.active &&
      !this.stats.isHiding &&
      !this.isActionLocked() &&
      !this.isCinematicInputBlocked()
    ) {
      const actualDisp = Math.hypot(actualDx, actualDy);
      if ((steppedGait === 'walk' || steppedGait === 'run') && this.hasResolvedMovement &&
          totalSteppedDist >= BlackKnightPlayer.MIN_MOVEMENT_DELTA &&
          actualDisp >= BlackKnightPlayer.MIN_MOVEMENT_DELTA && actualDisp < 36) {
        // A wall can redirect a diagonal input into a step along one axis.
        const absX = Math.abs(actualDx);
        const absY = Math.abs(actualDy);
        let facing = this.steppedFacing;
        if (absX > 2 * absY) facing = actualDx < 0 ? 'left' : 'right';
        else if (absY > 2 * absX) facing = actualDy < 0 ? 'up' : 'down';
        // Display and combat must agree on the axis that actually cleared a corner.
        this.facing = facing;
        this.playLocomotion(steppedGait, facing);
        const reference = steppedGait === 'run' ? PLAYER_SPRINT_SPEED : PLAYER_WALK_SPEED;
        this.anims.timeScale = Phaser.Math.Clamp(this.resolvedStepSpeed / reference, 0.65, 1.35);
      } else if (startingStep && (this.nextPhysicsGait === 'walk' || this.nextPhysicsGait === 'run')) {
        // Bridge the 1-frame gap when initiating movement after Physics.World already ran with v=0.
        this.playLocomotion(this.nextPhysicsGait, this.facing);
        this.anims.timeScale = 1;
      } else if (steppedGait !== null || this.nextPhysicsGait === 'idle') {
        this.playIdleAnim();
      }
    }
    this.syncFootShadow();
    if (this.active && !this._isDead) this.updateLanternVisual();
  }

  private syncFootShadow(): void {
    if (this.footShadowGfx) {
      this.footShadowGfx.setPosition(this.x, this.y + 1);
      const targetShadowDepth = this.depth - 1;
      if (this.footShadowGfx.depth !== targetShadowDepth) {
        this.footShadowGfx.setDepth(targetShadowDepth);
      }
      const shadowScale = this._isRolling ? 0.85 : 1;
      const shadowAlpha = this._isRolling ? 0.72 : 1;
      if (this.footShadowGfx.scaleX !== shadowScale) this.footShadowGfx.setScale(shadowScale, 1);
      if (this.footShadowGfx.alpha !== shadowAlpha) this.footShadowGfx.setAlpha(shadowAlpha);
      const shouldBeVisible = this.visible && !this.stats.isHiding && !this._isDead;
      if (this.footShadowGfx.visible !== shouldBeVisible) {
        this.footShadowGfx.setVisible(shouldBeVisible);
      }
    }
  }

  private handleMovement(delta: number = 16.6667): void {
    const dev = DeveloperModeManager.getInstance();
    let moveX = 0;
    let moveY = 0;

    // Kiểm tra đầu vào từ Physical KeyboardEvent.code (tương thích UniKey/EVKey Telex & VNI) hoặc Phaser Key
    const left =
      this.isPhysicalCodeDown('KeyA') ||
      this.isPhysicalCodeDown('ArrowLeft') ||
      Boolean(this.keyA && this.keyA.isDown) ||
      Boolean(this.cursors && this.cursors.left && this.cursors.left.isDown);
    const right =
      this.isPhysicalCodeDown('KeyD') ||
      this.isPhysicalCodeDown('ArrowRight') ||
      Boolean(this.keyD && this.keyD.isDown) ||
      Boolean(this.cursors && this.cursors.right && this.cursors.right.isDown);
    const up =
      this.isPhysicalCodeDown('KeyW') ||
      this.isPhysicalCodeDown('ArrowUp') ||
      Boolean(this.keyW && this.keyW.isDown) ||
      Boolean(this.cursors && this.cursors.up && this.cursors.up.isDown);
    const down =
      this.isPhysicalCodeDown('KeyS') ||
      this.isPhysicalCodeDown('ArrowDown') ||
      Boolean(this.keyS && this.keyS.isDown) ||
      Boolean(this.cursors && this.cursors.down && this.cursors.down.isDown);

    if (left) moveX -= 1;
    if (right) moveX += 1;
    if (up) moveY -= 1;
    if (down) moveY += 1;

    const isMoving = moveX !== 0 || moveY !== 0;

    // HW-BUG-26B & HW-STAB-32: Shift consensus & watchdog verification
    const nowPerf = performance.now();
    const shiftDown = this.isPhysicalShiftHeld;

    const body = this.body as Phaser.Physics.Arcade.Body;
    const isBlockedX = (moveX < 0 && (body.blocked.left || body.touching.left)) ||
                       (moveX > 0 && (body.blocked.right || body.touching.right));
    const isBlockedY = (moveY < 0 && (body.blocked.up || body.touching.up)) ||
                       (moveY > 0 && (body.blocked.down || body.touching.down));
    const isCompletelyBlocked = (moveX === 0 || isBlockedX) && (moveY === 0 || isBlockedY);

    const wantsToSprint = shiftDown && isMoving;

    if (this.stats.stamina <= 0) {
      if (!this._isStaminaExhausted) {
        this._isStaminaExhausted = true;
        const now = Date.now();
        if (now - this.lastExhaustPopupTime >= 4000) {
          this.lastExhaustPopupTime = now;
          const uiScene = this.scene.scene.get('UIScene') as any;
          if (uiScene && typeof uiScene.showPopupMessage === 'function') {
            uiScene.showPopupMessage('Kiệt sức! Cần nghỉ lấy hơi...');
          }
        }
      }
    } else if (this._isStaminaExhausted && this.stats.stamina >= 25) {
      // C4-132-01 & C4-135-01: Khi thể lực hồi phục đủ (>= 30/100), tự động mở khóa kiệt sức để người chơi duy trì giữ Shift chạy tiếp
      if (this.stats.stamina >= 30) {
        this._isStaminaExhausted = false;
      }
    }

    const canSprint = wantsToSprint && !this._isStaminaExhausted && this.stats.stamina > 0 && !isCompletelyBlocked;

    // HW-STAB-34: Khi đang di chuyển liên tục, gia hạn hold timer cho các phím di chuyển phần cứng đã xác nhận
    if (isMoving) {
      for (const hold of this.movementHolds.values()) {
        if (hold.confirmed) {
          hold.expiresAt = nowPerf + 2000;
        }
      }
    }

    const equipSys = EquipmentSystem.getInstance();
    const sprintSpeed = PLAYER_SPRINT_SPEED * equipSys.getSprintSpeedMultiplier();
    const baseSpeed = canSprint ? sprintSpeed : PLAYER_WALK_SPEED;

    // V1.5 (BƯỚC V15-05): Tác động của 3 cấp độ suy giảm Bình Tâm + địa hình bùn lầy lên tốc độ di chuyển
    let speedMultiplier = 1.0;
    const zoneId = (this.scene as any)?.currentZoneId;
    if ((zoneId === 'silent_mire' || zoneId === 'drowned_mire_depths') && !equipSys.hasMireSlowImmunity()) {
      speedMultiplier *= 0.85;
    }
    if (this.stats.composure < 10) {
      // Ngưỡng Hoảng Loạn Cực Độ (<10/100): Di chuyển lảo đảo, giảm mạnh tốc độ di chuyển (-20%)
      speedMultiplier *= 0.80;
    } else if (this.stats.composure < 25) {
      // Ngưỡng Sợ Hãi (10 đến 24/100): Giảm 10% tốc độ di chuyển
      speedMultiplier *= 0.90;
    }
    // Ngưỡng Bất An (25 đến 40/100): Tốc độ di chuyển bình thường (100%)
    const currentSpeed = baseSpeed * speedMultiplier * (dev.isEnabled ? dev.speedMultiplier : 1);

    // Keep sending movement into Arcade so a released world collider or NPC can unblock a held key.
    let targetVx = moveX * currentSpeed;
    let targetVy = moveY * currentSpeed;
    let facingX = moveX;
    let facingY = moveY;
    if (dev.isEnabled) body.checkCollision.none = dev.isNoclip;
    if (moveX !== 0 && moveY !== 0) {
      if (isBlockedX !== isBlockedY) {
        // Preserve almost all of the tangential speed while retaining contact on the blocked axis.
        const probeRatio = 0.125;
        const slideRatio = Math.sqrt(1 - probeRatio * probeRatio);
        targetVx *= isBlockedX ? probeRatio : slideRatio;
        targetVy *= isBlockedY ? probeRatio : slideRatio;
        if (isBlockedX) facingX = 0;
        else facingY = 0;
      } else {
        targetVx *= Math.SQRT1_2;
        targetVy *= Math.SQRT1_2;
      }
    }

    const dtSec = Math.min(Math.max(delta, 1), 50) / 1000;
    const prevWasStopped = Math.hypot(this.currentMoveVx, this.currentMoveVy) < 10;
    if (isMoving && !isCompletelyBlocked) {
      const reversing = (targetVx * this.currentMoveVx + targetVy * this.currentMoveVy) < 0;
      const tau = reversing ? 0.013 : 0.022;
      const alpha = 1 - Math.exp(-dtSec / tau);
      this.currentMoveVx += (targetVx - this.currentMoveVx) * alpha;
      this.currentMoveVy += (targetVy - this.currentMoveVy) * alpha;
      if (Math.hypot(targetVx - this.currentMoveVx, targetVy - this.currentMoveVy) < 2) {
        this.currentMoveVx = targetVx;
        this.currentMoveVy = targetVy;
      }
    } else if (!isMoving) {
      const decelAlpha = 1 - Math.exp(-dtSec / 0.018);
      this.currentMoveVx *= (1 - decelAlpha);
      this.currentMoveVy *= (1 - decelAlpha);
      if (Math.hypot(this.currentMoveVx, this.currentMoveVy) < 12) {
        this.currentMoveVx = 0;
        this.currentMoveVy = 0;
      }
    } else {
      // Blocked flush against obstacle: probe cleanly at targetVx/targetVy without residual drift
      this.currentMoveVx = 0;
      this.currentMoveVy = 0;
    }

    const outVx = isBlockedX ? targetVx : this.currentMoveVx;
    const outVy = isBlockedY ? targetVy : this.currentMoveVy;
    body.setVelocity(outVx, outVy);

    this.justStartedMove = isMoving && !isCompletelyBlocked && (prevWasStopped || !this.hasResolvedMovement);
    this.updateFacingDirection(facingX, facingY);
    this.prevRawMoveX = moveX;
    this.prevRawMoveY = moveY;

    const movingNow = isMoving || Math.hypot(this.currentMoveVx, this.currentMoveVy) >= 12;
    this.nextPhysicsGait = !movingNow ? 'idle' : canSprint ? 'run' : 'walk';
  }

  /**
   * Cập nhật hướng nhìn với NGUYÊN TẮC DUY TRÌ HƯỚNG NHÌN (Direction Persistence Rule)
   * kết hợp DIRECTION BUFFER cho pha nhả phím chéo: đổi/nhấn hướng mới phản hồi tức thì, không bị trượt ngược.
   */
  public updateFacingDirection(moveX: number, moveY: number): void {
    if (moveX === 0 && moveY === 0) {
      this._wasMoving = false;
      this.desiredDirection = null;
      this.directionBufferStartTime = 0;
      return;
    }

    const absX = Math.abs(moveX);
    const absY = Math.abs(moveY);

    let targetDir: FacingDirection;

    if (absX > absY) {
      targetDir = moveX < 0 ? 'left' : 'right';
    } else if (absY > absX) {
      targetDir = moveY < 0 ? 'up' : 'down';
    } else {
      const isCurrentFacingMoving =
        (this.facing === 'left' && moveX < 0) ||
        (this.facing === 'right' && moveX > 0) ||
        (this.facing === 'up' && moveY < 0) ||
        (this.facing === 'down' && moveY > 0);

      if (isCurrentFacingMoving) {
        targetDir = this.facing;
      } else {
        targetDir = moveX < 0 ? 'left' : 'right';
      }
    }

    const axisActivatedOrReversed =
      (moveX !== 0 && moveX !== this.prevRawMoveX) ||
      (moveY !== 0 && moveY !== this.prevRawMoveY);

    if (!this._wasMoving || moveX === 0 || moveY === 0 || axisActivatedOrReversed) {
      this._wasMoving = true;
      this.facing = targetDir;
      this.desiredDirection = null;
      this.directionBufferStartTime = 0;
    } else if (targetDir !== this.facing) {
      const now = performance.now();
      if (this.desiredDirection !== targetDir) {
        this.desiredDirection = targetDir;
        this.directionBufferStartTime = now;
      } else if (now - this.directionBufferStartTime >= BlackKnightPlayer.DIRECTION_BUFFER_MS) {
        this.facing = targetDir;
        this.desiredDirection = null;
        this.directionBufferStartTime = 0;
      }
    } else {
      this.desiredDirection = null;
      this.directionBufferStartTime = 0;
    }

    // Both Wayfarer keys and Satyr aliases use authored directional frames.
    this.setFlipX(false);
  }

  /**
   * C4-12-20: Thiết lập hướng nhìn nhân vật và kích hoạt hoạt ảnh nghỉ (idle) tương ứng.
   */
  public setFacing(direction: FacingDirection): void {
    this.facing = direction;
    this.setFlipX(false);
    this.playIdleAnim();
  }

  private safePlayAnim(key: string, ignoreIfPlaying: boolean = true): boolean {
    const anim = this.scene.anims.get(key);
    if (!anim || !anim.frames || anim.frames.length === 0) {
      // V14-P8-11: Nếu animation đích không tồn tại hoặc rỗng, bảo đảm sprite luôn có frame hoạt ảnh hiển thị
      const fallbackIdle = this.getIdleAnimationKey();
      if (fallbackIdle && key !== fallbackIdle) {
        this.play(fallbackIdle, true);
        this.syncBodyFootAnchor();
      }
      return false;
    }
    this.play(key, ignoreIfPlaying);
    this.syncBodyFootAnchor();
    return true;
  }

  /**
   * Hiển thị Walk hoặc Run theo bước mà vật lý vừa xử lý.
   * Chọn clip theo đúng tư thế vũ khí và hướng trong atlas Meliodas.
   * Giữ pha bước khi đổi tốc độ hoặc hướng giữa các clip di chuyển,
   * kể cả khi hai clip có số frame khác nhau.
   */
  private playLocomotion(gait: 'walk' | 'run', facing: FacingDirection): void {
    const action = this._isWeaponDrawn ? gait : `unarmed_${gait}`;
    const targetKey = 'wayfarer_' + action + '_' + facing;

    const state = this.anims;
    if (state.currentAnim?.key === targetKey && state.isPlaying) {
      return;
    }

    const targetAnim = this.scene.anims.get(targetKey);
    const texture = targetAnim?.frames[0]?.textureKey;
    if (!targetAnim || texture !== MELIODAS_LOCOMOTION_KEY) {
      // Keep physical movement when a clip is missing. An idle pose of the
      // matching weapon state avoids displaying a different character mid-step.
      this.playIdleAnim();
      return;
    }

    this.attackCombo = undefined;
    const previousAnim = state.currentAnim;
    const previousFrame = state.currentFrame;
    if (state.isPlaying && previousAnim && previousFrame && /_(walk|run)_/.test(previousAnim.key)) {
      // Phaser play() resets its clock even with startFrame. Transfer the elapsed
      // cycle phase cleanly between 6-frame Walk and 6-frame Run cycles.
      let previousCycleMs = 0;
      let previousElapsedMs = Math.min(state.accumulator, state.nextTick);
      for (const frame of previousAnim.frames) {
        const frameMs = state.frameRate === previousAnim.frameRate
          ? frame.duration || state.msPerFrame
          : state.msPerFrame;
        previousCycleMs += frameMs;
        if (frame.index < previousFrame.index) previousElapsedMs += frameMs;
      }

      const targetFrameTimes = targetAnim.frames.map(frame => frame.duration || targetAnim.msPerFrame);
      const targetCycleMs = targetFrameTimes.reduce((sum, frameMs) => sum + frameMs, 0);
      const phase = (previousElapsedMs % previousCycleMs) / previousCycleMs;
      let elapsedInFrame = phase * targetCycleMs;
      let startFrame = 0;
      while (startFrame < targetFrameTimes.length - 1 && elapsedInFrame >= targetFrameTimes[startFrame]) {
        elapsedInFrame -= targetFrameTimes[startFrame];
        startFrame++;
      }

      this.play({ key: targetKey, startFrame });
      state.accumulator = elapsedInFrame;
    } else {
      this.play(targetKey, true);
    }
    this.syncBodyFootAnchor();
  }

  public playIdle(): void {
    this.playIdleAnim();
  }

  private getIdleAnimationKey(): string | undefined {
    const action = this._isWeaponDrawn ? 'idle' : 'unarmed_idle';
    const directional = 'wayfarer_' + action + '_' + this.facing;
    const clip = this.scene.anims.get(directional);
    return clip?.frames[0]?.textureKey === MELIODAS_LOCOMOTION_KEY ? directional : undefined;
  }

  private playIdleAnim(): void {
    if (!this.anims || !this.scene || !this.active) return;
    // The gameplay window ends on scene time. Let the remaining defensive
    // artwork finish at rest even if rendering fell behind.
    if (this.isActionLocked() || (this.anims.isPlaying &&
      (this.texture?.key === BLACK_KNIGHT_DEFENSE_KEY || this.texture?.key === BLACK_KNIGHT_CONVERSION_ACTIONS_KEY))) return;

    const key = this.getIdleAnimationKey();
    if (key && (this.anims.currentAnim?.key !== key || !this.anims.isPlaying)) {
      this.safePlayAnim(key, true);
    }
    this.anims.timeScale = 1;
  }

  // =========================================================================
  // CÁC HÀNH ĐỘNG CHIẾN ĐẤU & PHẢN ỨNG SÁT THƯƠNG (ATTACK, HURT, DEATH)
  // =========================================================================

  public getRunningState(): 'normal' | 'sprinting' | 'low_stamina' | 'exhausted' {
    const { stamina, maxStamina, isSprinting } = this.stats;
    if (this._isStaminaExhausted || stamina <= 0) return 'exhausted';
    if (stamina <= maxStamina * 0.25) return 'low_stamina';
    return isSprinting ? 'sprinting' : 'normal';
  }

  public isAttacking(): boolean {
    return this._isAttacking;
  }

  public isMoving(): boolean {
    return this.hasResolvedMovement;
  }

  public isHurt(): boolean {
    return this._isHurt;
  }

  public isDead(): boolean {
    return this._isDead;
  }

  public isGathering(): boolean {
    return this._isGathering;
  }

  public isInteracting(): boolean {
    return this._isInteracting;
  }

  public isUsingItem(): boolean {
    return this._isUsingItem;
  }

  /**
   * V1.5 (BƯỚC V15-03 & V15-43): THUẬT TOÁN TRƯỢT GÓC (CORNER SLIDING / EDGE SLIP ASSIST)
   * Khi nhân vật đi sượt qua góc của một collider (chỉ chạm nhẹ < 8px ở rìa hộp va chạm chân),
   * tự động đẩy trượt nhẹ sang bên cạnh theo hướng di chuyển thay vì khựng cứng lại tại chỗ.
   */
  public applyCornerAssistWith(obstacle: Phaser.Physics.Arcade.Sprite): void {
    if (!obstacle || !obstacle.body || !this.body || this._isDead) return;

    const pBody = this.body as Phaser.Physics.Arcade.Body;
    const oBody = obstacle.body as Phaser.Physics.Arcade.Body | Phaser.Physics.Arcade.StaticBody;

    const CORNER_THRESHOLD = 10; // Ngưỡng sai số góc lệch tâm CORNER_THRESHOLD = 10px
    const SLIDE_NUDGE = 1.5;    // Trượt góc mượt, không gây giật velocity

    const pLeft = pBody.x;
    const pRight = pBody.right;
    const pTop = pBody.y;
    const pBottom = pBody.bottom;

    const oLeft = oBody.x;
    const oRight = oBody.right;
    const oTop = oBody.y;
    const oBottom = oBody.bottom;

    let nudgeX = 0;
    let nudgeY = 0;

    // 1. Trượt góc khi bị chặn hướng LÊN (Blocked/Touching UP): Chạm đáy vật cản
    if (pBody.velocity.y < 0 && (pBody.blocked.up || pBody.touching.up || Math.abs(pTop - oBottom) <= 4)) {
      const overlapLeft = oRight - pLeft;   // Mép phải vật cản quẹt vào mép trái chân nhân vật
      const overlapRight = pRight - oLeft;  // Mép trái vật cản quẹt vào mép phải chân nhân vật

      if (overlapLeft > 0 && overlapLeft <= CORNER_THRESHOLD) {
        // Chỉ quẹt nhẹ mép trái: Lướt sang PHẢI để vòng qua góc
        nudgeX = Math.min(overlapLeft, SLIDE_NUDGE);
      } else if (overlapRight > 0 && overlapRight <= CORNER_THRESHOLD) {
        // Chỉ quẹt nhẹ mép phải: Lướt sang TRÁI để vòng qua góc
        nudgeX = -Math.min(overlapRight, SLIDE_NUDGE);
      }
    }

    // 2. Trượt góc khi bị chặn hướng XUỐNG (Blocked/Touching DOWN): Chạm đỉnh vật cản
    if (pBody.velocity.y > 0 && (pBody.blocked.down || pBody.touching.down || Math.abs(pBottom - oTop) <= 4)) {
      const overlapLeft = oRight - pLeft;
      const overlapRight = pRight - oLeft;

      if (overlapLeft > 0 && overlapLeft <= CORNER_THRESHOLD) {
        nudgeX = Math.min(overlapLeft, SLIDE_NUDGE);
      } else if (overlapRight > 0 && overlapRight <= CORNER_THRESHOLD) {
        nudgeX = -Math.min(overlapRight, SLIDE_NUDGE);
      }
    }

    // 3. Trượt góc khi bị chặn hướng TRÁI (Blocked/Touching LEFT): Chạm sườn phải vật cản
    if (pBody.velocity.x < 0 && (pBody.blocked.left || pBody.touching.left || Math.abs(pLeft - oRight) <= 4)) {
      const overlapTop = oBottom - pTop;    // Mép đáy vật cản quẹt vào mép trên chân nhân vật
      const overlapBottom = pBottom - oTop; // Mép đỉnh vật cản quẹt vào mép dưới chân nhân vật

      if (overlapTop > 0 && overlapTop <= CORNER_THRESHOLD) {
        // Chỉ quẹt nhẹ mép trên: Lướt XUỐNG để vòng qua góc
        nudgeY = Math.min(overlapTop, SLIDE_NUDGE);
      } else if (overlapBottom > 0 && overlapBottom <= CORNER_THRESHOLD) {
        // Chỉ quẹt nhẹ mép dưới: Lướt LÊN để vòng qua góc
        nudgeY = -Math.min(overlapBottom, SLIDE_NUDGE);
      }
    }

    // 4. Trượt góc khi bị chặn hướng PHẢI (Blocked/Touching RIGHT): Chạm sườn trái vật cản
    if (pBody.velocity.x > 0 && (pBody.blocked.right || pBody.touching.right || Math.abs(pRight - oLeft) <= 4)) {
      const overlapTop = oBottom - pTop;
      const overlapBottom = pBottom - oTop;

      if (overlapTop > 0 && overlapTop <= CORNER_THRESHOLD) {
        nudgeY = Math.min(overlapTop, SLIDE_NUDGE);
      } else if (overlapBottom > 0 && overlapBottom <= CORNER_THRESHOLD) {
        nudgeY = -Math.min(overlapBottom, SLIDE_NUDGE);
      }
    }

    // Arcade postUpdate applies the body displacement to the sprite.
    if (nudgeX !== 0 && Math.abs(pBody.velocity.x) < 1) {
      pBody.x += nudgeX;
    }
    if (nudgeY !== 0 && Math.abs(pBody.velocity.y) < 1) {
      pBody.y += nudgeY;
    }
  }

  /**
   * V1.5 (BƯỚC V15-02 & V152-05): Giải phóng cưỡng bức toàn bộ trạng thái khóa hành động.
   * Đảm bảo sau khi tấn công, thu thập [E], bật tắt đèn [F] hoặc đóng hộp thoại,
   * nhân vật không bao giờ bị đơ phím hay đứng im vô thời hạn.
   */
  public forceUnlockActionState(): void {
    if (this._isDead) return;
    this.cancelAttackAnimation?.();
    this.clearDefenseTimer();
    if (this.anims?.isPlaying && this.texture?.key === BLACK_KNIGHT_DEFENSE_KEY) this.anims.stop();
    if (this._isRolling && this.body) this.setVelocity(0, 0);
    this.attackCombo = undefined;
    this.bufferedCombatAction = null;
    this._isAttacking = false;
    this._isHeavyAttacking = false;
    this._isWeaponArting = false;
    this._isParrying = false;
    this._isRolling = false;
    this._isTogglingWeapon = false;
    this._isInvulnerable = false;
    this._isHurt = false;
    this._isGathering = false;
    this._isInteracting = false;
    this._isUsingItem = false;
    this.stats.isSprinting = false;
    this._actionLockTimestamp = 0;
    if (this.active && this.scene) this.clearTint();
  }

  public isActionLocked(): boolean {
    return (
      this._isAttacking ||
      this._isHeavyAttacking ||
      this._isWeaponArting ||
      this._isParrying ||
      this._isRolling ||
      this._isTogglingWeapon ||
      this._isHurt ||
      this._isDead ||
      this._isGathering ||
      this._isInteracting ||
      this._isUsingItem
    );
  }

  public isWeaponDrawn(): boolean {
    return this._isWeaponDrawn;
  }

  public isParrying(): boolean {
    return this._isParrying;
  }

  public isRolling(): boolean {
    return this._isRolling;
  }

  private cancelAutoWeaponToggleIfBusy(): void {
    if (this._isTogglingWeapon) {
      this.clearDefenseTimer();
      this._isTogglingWeapon = false;
    }
  }

  /**
   * Đòn đánh nhanh (Light Attack) — Chuột trái / Space
   * Tiêu hao 8 Thể Lực, cooldown 0.35s
   */
  public attack(): boolean {
    if (this.isCinematicInputBlocked() || this.isPostCinematicSuppressActive()) return false;
    this.cancelAutoWeaponToggleIfBusy();
    if (this.isActionLocked()) return false;

    const equipSys = EquipmentSystem.getInstance();
    const weaponDef = equipSys.getActiveWeaponDef();

    const now = Date.now();
    const lightCfg = BALANCE_CONFIG.combat.light;
    const attackCd = Math.max(lightCfg.cooldownMs, weaponDef.attackCooldown || lightCfg.cooldownMs) / DeveloperModeManager.getInstance().getCombatSpeedMultiplier();
    if (now - this._lastAttackTime < attackCd) {
      return false;
    }

    const combo = this.attackCombo;
    const action = combo?.facing === this.facing
      ? 'attack_combo' : 'attack';
    if (!this.hasValidAttackClip(action)) {
      return false;
    }

    const staminaCost = weaponDef.staminaCost || lightCfg.staminaCost;
    const dev = DeveloperModeManager.getInstance();
    if (!dev.isEnabled || !dev.isInfiniteStamina) {
      if (this.stats.stamina < staminaCost) return false;
      this.stats.stamina = Math.max(0, this.stats.stamina - staminaCost);
    }
    this._lastAttackTime = now;

    this.playAttackAnimation(action, weaponDef);
    return true;
  }

  /**
   * Đòn Trọng Kích (Heavy Attack) — Chuột phải / K
   * Tiêu hao 20 Thể Lực, cooldown 1.2s, phá poise Hiệp Sĩ Sa Ngã
   */
  public heavyAttack(): boolean {
    if (this.isCinematicInputBlocked() || this.isPostCinematicSuppressActive()) return false;
    this.cancelAutoWeaponToggleIfBusy();
    if (this.isActionLocked()) return false;

    const equipSys = EquipmentSystem.getInstance();
    const weaponDef = equipSys.getActiveWeaponDef();

    const now = Date.now();
    const heavyCfg = BALANCE_CONFIG.combat.heavy;
    if (now - this._lastHeavyAttackTime < heavyCfg.cooldownMs / DeveloperModeManager.getInstance().getCombatSpeedMultiplier()) {
      return false;
    }

    if (!this.hasValidAttackClip('heavy_attack')) {
      return false;
    }

    const staminaCost = heavyCfg.staminaCost;
    const dev = DeveloperModeManager.getInstance();
    if (!dev.isEnabled || !dev.isInfiniteStamina) {
      if (this.stats.stamina < staminaCost) return false;
      this.stats.stamina = Math.max(0, this.stats.stamina - staminaCost);
    }
    this._lastHeavyAttackTime = now;

    this.playAttackAnimation('heavy_attack', weaponDef);
    return true;
  }

  private hasValidAttackClip(action: CoreCombatAction | 'weapon_art', art?: Art): boolean {
    const input = this.getMovementInputDirection();
    const targetFacing = (!!input.x !== !!input.y)
      ? (input.x < 0 ? 'left' : input.x > 0 ? 'right' : input.y < 0 ? 'up' : 'down')
      : this.facing;
    const weaponArt = action === 'weapon_art';
    const atlas = weaponArt || (art && art.id !== 'crescent') ? BLACK_KNIGHT_EXTENDED_SKILLS_KEY : BLACK_KNIGHT_CORE_COMBAT_KEY;
    const key = `wayfarer_${art?.action ?? action}_${targetFacing}`;
    const animation = this.scene.anims.get(key);
    return animation?.frames.length === CORE_COMBAT_FRAMES &&
      animation.frames.every(frame => frame.textureKey === atlas);
  }

  private castArt(art: Art): void {
    if (this.isCinematicInputBlocked() || this.isPostCinematicSuppressActive() || this.isActionLocked()) return;
    const ui = this.scene.scene.get('UIScene') as Phaser.Scene & { showPopupMessage?(text:string):void };
    if (!this.skills.unlocked(art)) { ui.showPopupMessage?.(art.name + ' · ' + art.requires); return; }
    if (this.skills.remaining(art)) return;
    if (!this.hasValidAttackClip('attack_combo', art)) return;
    if (!this.skills.spend(art)) { ui.showPopupMessage?.('Thiếu thể lực · ' + this.skills.getEffectiveCost(art)); return; }
    this.playAttackAnimation('attack_combo', EquipmentSystem.getInstance().getActiveWeaponDef(), art);
  }

  private playAttackAnimation(action: CoreCombatAction | 'weapon_art', weapon: WeaponDef, art?: Art): void {
    // A same-tick cardinal press wins over the last completed physics step.
    const input = this.getMovementInputDirection();
    if (!!input.x !== !!input.y) this.updateFacingDirection(input.x, input.y);
    const heavy = action === 'heavy_attack';
    const weaponArt = action === 'weapon_art';
    const facing = this.facing;
    const clip = art ?? (weaponArt ? EXTENDED_SKILL_CLIPS.weapon_art : CORE_COMBAT_CLIPS[action]);
    const atlas = weaponArt || (art && art.id !== 'crescent') ? BLACK_KNIGHT_EXTENDED_SKILLS_KEY : BLACK_KNIGHT_CORE_COMBAT_KEY;
    const key = `wayfarer_${art?.action ?? action}_${facing}`;
    const animation = this.scene.anims.get(key);
    const useAttackClip = animation?.frames.length === CORE_COMBAT_FRAMES &&
      animation.frames.every(frame => frame.textureKey === atlas);
    const events = Phaser.Animations.Events;
    if (!useAttackClip) {
      // P1-09: Never emit invisible attack damage from an Idle fallback animation.
      this.playIdleAnim();
      return;
    }

    this.attackCombo = undefined;
    this._isWeaponDrawn = true;
    this._isAttacking = !heavy && !weaponArt;
    this._isHeavyAttacking = heavy;
    this._isWeaponArting = weaponArt;
    this.stats.isSprinting = false;
    // Attacks use a scene-time watchdog, which pauses with their frames.
    this._actionLockTimestamp = 0;
    this.currentMoveVx = 0;
    this.currentMoveVy = 0;
    this.setVelocity(0, 0);

    const dx = facing === 'right' ? 1 : facing === 'left' ? -1 : 0;
    const dy = facing === 'down' ? 1 : facing === 'up' ? -1 : 0;
    const angle = Math.atan2(dy,dx);
    const stopLunge = () => {
      if (this.lunging) this.setVelocity(0,0);
      this.lunging = false;
    };
    if (art) {
      this.skills.cue(this.scene, this.x, this.y, art, angle);
      if (art.id === 'fang') {
        this.lunging = true;
        this.setVelocity(dx * 230, dy * 230);
      } else if (art.id === 'shadow_step') {
        // HW-DEV05-Q5 (M7) & Q6 (M3): Ảnh Bộ — lướt ảnh bất tử ngắn kèm chuỗi tàn ảnh sắc nét (tôn trọng Reduced Motion)
        this.lunging = true;
        this._isInvulnerable = true;
        this.setVelocity(dx * 270, dy * 270);
        const reduced = SettingsManager.getInstance().getSettings().reducedMotionEnabled;
        const spawnShadowGhost = (alphaStart: number, tintColor: number) => {
          if (!this.active || !this.scene) return;
          const ghost = this.scene.add.sprite(Math.round(this.x), Math.round(this.y), this.texture.key, this.frame.name)
            .setOrigin(this.originX, this.originY)
            .setScale(this.scaleX, this.scaleY)
            .setTint(tintColor)
            .setAlpha(alphaStart)
            .setDepth(Math.round(this.depth) - 1);
          this.scene.tweens.add({ targets: ghost, alpha: 0, duration: reduced ? 180 : 280, onComplete: () => ghost.destroy() });
        };
        spawnShadowGhost(0.62, 0xffc86b);
        if (!reduced) {
          this.scene.time.delayedCall(65, () => spawnShadowGhost(0.48, 0xe8a84a));
          this.scene.time.delayedCall(130, () => spawnShadowGhost(0.36, 0x9c7440));
        }
        this.scene.time.delayedCall(240, () => {
          if (this.active && !this._isRolling) this._isInvulnerable = false;
        });
      }
    }
    let impactTimer: Phaser.Time.TimerEvent | undefined;
    let endTimer: Phaser.Time.TimerEvent | undefined;
    let struck = false;
    const strike = () => {
      if (struck) return;
      struck = true;
      AudioManager.getInstance().playAttackSwing();
      const rpg = MeliodasProgression.getInstance().computeAttackMultiplier();
      if (art) {
        stopLunge();
        this.skills.cue(this.scene, this.x, this.y, art, angle, true);
        if (art.id === 'oath') {
          this.skills.empower();
        } else {
          const emitSkillHit = (dmgScale = 1.0) => {
            this.emit('player_attack', {
              skill: art.id, x: this.x + dx * art.reach, y: this.y + dy * art.reach,
              radius: this.skills.getEffectiveRadius(art), reach: art.reach, facing, weapon, playerX: this.x, playerY: this.y,
              damageMultiplier: +(this.skills.getEffectiveDamage(art) * rpg.mult * dmgScale).toFixed(3),
              poiseDamage: this.skills.getEffectivePoise(art) + Math.round(rpg.poiseBonus * 0.5),
              isCrit: rpg.isCrit,
            });
          };
          emitSkillHit(1.0);
          // Liên Hoàn Trảm: nhịp chém sóng kiếm thứ 2 sau 165ms (không khóa cứng boss)
          if (art.id === 'flurry') {
            this.scene.time.delayedCall(165, () => {
              if (!this.active || this._isDead || this._isHurt) return;
              this.skills.cue(this.scene, this.x, this.y, art, angle + 0.18, true);
              emitSkillHit(0.95);
            });
          } else if (art.id === 'armor_pierce') {
            if (SettingsManager.getInstance().isScreenShakeEnabled()) {
              this.scene.cameras.main?.shake(110, 0.004);
            }
          }
        }
      } else if (weaponArt) {
        const artCfg = BALANCE_CONFIG.combat.weaponArt;
        this.emit('player_attack', {
          x: this.x,
          y: this.y,
          radius: artCfg.aoeRadius,
          reach: 0,
          facing,
          playerX: this.x,
          playerY: this.y,
          weapon,
          isWeaponArt: true,
          isAoE: true,
          knockback: artCfg.knockback,
          stunDuration: artCfg.stunDurationSec,
          poiseDamage: artCfg.poiseDamage,
          damageMultiplier: artCfg.damageMultiplier
        });
      } else {
        this.emitCoreAttackHit(facing, weapon, heavy);
      }
    };
    const clear = () => {
      stopLunge();
      this.off(events.ANIMATION_UPDATE, onFrame);
      this.off(events.ANIMATION_COMPLETE, onComplete);
      this.off(events.ANIMATION_STOP, onStop);
      impactTimer?.remove();
      endTimer?.remove();
      this.cancelAttackAnimation = undefined;
      this._isAttacking = false;
      this._isHeavyAttacking = false;
      this._isWeaponArting = false;
      if (this.active && !this._isHurt && !this._isDead) {
        this.clearTint();
        this.syncBodyFootAnchor();
      }
    };
    const resolve = (completed: boolean) => {
      clear();
      // An already admissible second light press only changes the pose.
      // Recovery-window inputs still obey the existing action lock.
      if (completed && action === 'attack' && this.scene.anims.exists(`wayfarer_attack_combo_${facing}`)) {
        this.attackCombo = { facing, remainingMs: 250 };
      }
      this.playIdleAnim();
    };
    const watchdog = { delay: 1000, callback: () => resolve(false) };
    const onFrame = (anim: Phaser.Animations.Animation, frame: Phaser.Animations.AnimationFrame) => {
      if (anim.key !== key) return;
      // Low frame rates can extend a clip that must display every phase.
      // Release the lock only if its playback actually stops progressing.
      endTimer?.reset(watchdog);
      if (frame.index === clip.impactFrame + 1) strike();
    };
    const onComplete = (anim: Phaser.Animations.Animation) => {
      if (anim.key === key) resolve(true);
    };
    const onStop = (anim: Phaser.Animations.Animation) => {
      if (anim.key === key) clear();
    };
    this.cancelAttackAnimation = clear;

    this.on(events.ANIMATION_UPDATE, onFrame);
    this.on(events.ANIMATION_COMPLETE, onComplete);
    this.on(events.ANIMATION_STOP, onStop);
    endTimer = this.scene.time.addEvent(watchdog);
    this.play(key);
    // Weapon Art already hits on input. Start on its authored impact frame.
    if (clip.impactFrame === 0) strike();
  }

  private emitCoreAttackHit(facing: FacingDirection, weapon: WeaponDef, heavy: boolean): void {
    const strikeCfg = heavy ? BALANCE_CONFIG.combat.heavy : BALANCE_CONFIG.combat.light;
    const reach = (weapon.reach || 42) + strikeCfg.reachBonus;
    let x = this.x;
    let y = this.y;
    switch (facing) {
      case 'left': x -= reach; break;
      case 'right': x += reach; break;
      case 'up': y -= reach; break;
      case 'down': y += reach; break;
    }

    const nowMs = Date.now();
    const rpg = MeliodasProgression.getInstance().computeAttackMultiplier();
    const isCounter = nowMs <= this.counterWindowUntil;
    if (isCounter) this.counterWindowUntil = 0;
    const isDodgeAttack = !isCounter && !heavy && (nowMs - this.lastRollEndTime <= 340);
    const tacticalMult = isCounter ? 1.45 : isDodgeAttack ? 1.18 : 1.0;
    const tacticalPoise = isCounter ? 15 : isDodgeAttack ? 4 : 0;

    this.emit('player_attack', {
      x, y, reach, facing, weapon,
      radius: (weapon.radius || 42) + strikeCfg.radiusBonus,
      playerX: this.x,
      playerY: this.y,
      isHeavy: heavy,
      isCounter,
      isDodgeAttack,
      isCrit: rpg.isCrit,
      poiseDamage: strikeCfg.poiseDamage + tacticalPoise + Math.round(rpg.poiseBonus * 0.4),
      damageMultiplier: +(strikeCfg.damageMultiplier * (this.skills.oathMs > 0 ? 1.15 : 1) * rpg.mult * tacticalMult).toFixed(3),
      ...(heavy ? {} : { isLight: true }),
    });
  }

  /**
   * Tuyệt Kỹ Kiếm Khí (Weapon Art) — Phím R
   * AoE knockback + stun, tiêu hao 35 Thể Lực, cooldown 5.0s
   */
  public weaponArt(): boolean {
    if (this.isCinematicInputBlocked() || this.isPostCinematicSuppressActive()) return false;
    this.cancelAutoWeaponToggleIfBusy();
    if (this.isActionLocked()) return false;

    const equipSys = EquipmentSystem.getInstance();
    const weaponDef = equipSys.getActiveWeaponDef();

    const now = Date.now();
    const artCfg = BALANCE_CONFIG.combat.weaponArt;
    if (now - this._lastWeaponArtTime < artCfg.cooldownMs / DeveloperModeManager.getInstance().getCombatSpeedMultiplier()) {
      return false;
    }

    if (!this.hasValidAttackClip('weapon_art')) return false;

    const staminaCost = artCfg.staminaCost;
    const dev = DeveloperModeManager.getInstance();
    if (!dev.isEnabled || !dev.isInfiniteStamina) {
      if (this.stats.stamina < staminaCost) return false;
      this.stats.stamina = Math.max(0, this.stats.stamina - staminaCost);
    }
    this._lastWeaponArtTime = now;

    this.playAttackAnimation('weapon_art', weaponDef);
    return true;
  }

  /**
   * Đỡ Đòn Phản Công (Parry) — Phím V
   * Tiêu hao 12 Thể Lực, cooldown 1.5s, i-frame parry window 0.45s làm choáng quái cận chiến
   */
  public parry(): boolean {
    if (this.isCinematicInputBlocked() || this.isPostCinematicSuppressActive()) return false;
    this.cancelAutoWeaponToggleIfBusy();
    if (this.isActionLocked()) return false;

    const now = Date.now();
    const parryCfg = BALANCE_CONFIG.combat.parry;
    if (now - this._lastParryTime < parryCfg.cooldownMs) {
      return false;
    }

    const staminaCost = parryCfg.staminaCost;
    const dev = DeveloperModeManager.getInstance();
    if (!dev.isEnabled || !dev.isInfiniteStamina) {
      if (this.stats.stamina < staminaCost) return false;
      this.stats.stamina = Math.max(0, this.stats.stamina - staminaCost);
    }
    this._lastParryTime = now;

    this._isWeaponDrawn = true;
    this._isParrying = true;
    this.stats.isSprinting = false;
    this._actionLockTimestamp = 0;
    this.currentMoveVx = 0;
    this.currentMoveVy = 0;
    (this.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);

    this.playDefenseOrStance('parry');
    this.endDefenseAfter(parryCfg.windowMs, () => {
      this._isParrying = false;
    });

    return true;
  }

  /**
   * Xử lý phản đòn thành công khi đỡ trúng đòn cận chiến của quái
   */
  public handleParrySuccess(source?: Phaser.GameObjects.GameObject): void {
    if (!this._isParrying) return;
    this.clearDefenseTimer();
    this._isParrying = false;
    this._isInvulnerable = true;
    this.counterWindowUntil = Date.now() + 1400; // HW-DEV05-Q5 (M5): Cửa sổ Phản Kích 1.4s sau Parry thành công
    this._actionLockTimestamp = 0;
    this.clearTint();
    // HW-DEV05-Q6 (M3): Phản hồi Parry sắc nét (tia lửa kim loại vàng đồng + âm thanh va chạm có lực)
    try {
      AudioManager.getInstance().playArmorClank();
    } catch { /* ignored */ }
    const reduced = SettingsManager.getInstance().getSettings().reducedMotionEnabled;
    if (this.scene && this.active) {
      const spark = this.scene.add.graphics({ x: Math.round(this.x), y: Math.round(this.y - 12) }).setDepth(Math.round(this.depth) + 4);
      spark.lineStyle(2.4, 0xffdf7a, 0.96);
      spark.strokeCircle(0, 0, 14);
      spark.lineStyle(1.4, 0xffffff, 0.95);
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI * 2 * i) / 6 + 0.25;
        spark.lineBetween(Math.cos(a) * 6, Math.sin(a) * 6, Math.cos(a) * 20, Math.sin(a) * 20);
      }
      this.scene.tweens.add({
        targets: spark,
        alpha: 0,
        scaleX: reduced ? 1.05 : 1.45,
        scaleY: reduced ? 1.05 : 1.45,
        duration: reduced ? 140 : 210,
        ease: 'Quad.easeOut',
        onComplete: () => spark.destroy()
      });
      if (!reduced && SettingsManager.getInstance().isScreenShakeEnabled()) {
        this.scene.cameras.main?.shake(75, 0.0028);
      }
    }
    // Thưởng Thể Lực & khung bất tử ngắn sau phản đòn chuẩn xác
    this.stats.stamina = Math.min(this.stats.maxStamina, this.stats.stamina + BALANCE_CONFIG.combat.parry.rewardStamina);
    this.scene.time.delayedCall(BALANCE_CONFIG.combat.parry.iFrameAfterSuccessMs, () => {
      if (this.active && !this._isRolling) this._isInvulnerable = false;
    });
    this.emit('parry_success', { x: this.x, y: this.y, facing: this.facing, source });
    if (!this.playDefenseClip('parry_success')) this.playIdleAnim();
  }

  /**
   * Lăn Né (Roll) — Phím Ctrl / Z (hỗ trợ 8 hướng từ phím đang giữ)
   * Tiêu hao 16 Thể Lực, cooldown 0.75s, i-frame 0.35s né 100% sát thương
   */
  public roll(): boolean {
    if (this.isCinematicInputBlocked() || this.isPostCinematicSuppressActive()) return false;
    this.cancelAutoWeaponToggleIfBusy();
    if (this.isActionLocked()) return false;

    const now = Date.now();
    const rollCfg = BALANCE_CONFIG.combat.roll;
    if (now - this._lastRollTime < rollCfg.cooldownMs) {
      return false;
    }

    const staminaCost = rollCfg.staminaCost;
    const dev = DeveloperModeManager.getInstance();
    if (!dev.isEnabled || !dev.isInfiniteStamina) {
      if (this.stats.stamina < staminaCost) return false;
      this.stats.stamina = Math.max(0, this.stats.stamina - staminaCost);
    }
    this._lastRollTime = now;

    this._isRolling = true;
    this._isInvulnerable = true;
    this.stats.isSprinting = false;
    this._actionLockTimestamp = 0;
    this.currentMoveVx = 0;
    this.currentMoveVy = 0;

    // Lướt 8 hướng mượt mà theo phím đang giữ (hoặc theo hướng nhìn nếu đứng yên)
    let rx = 0, ry = 0;
    const left = this.isPhysicalCodeDown('KeyA') || this.isPhysicalCodeDown('ArrowLeft') || Boolean(this.keyA?.isDown) || Boolean(this.cursors?.left?.isDown);
    const right = this.isPhysicalCodeDown('KeyD') || this.isPhysicalCodeDown('ArrowRight') || Boolean(this.keyD?.isDown) || Boolean(this.cursors?.right?.isDown);
    const up = this.isPhysicalCodeDown('KeyW') || this.isPhysicalCodeDown('ArrowUp') || Boolean(this.keyW?.isDown) || Boolean(this.cursors?.up?.isDown);
    const down = this.isPhysicalCodeDown('KeyS') || this.isPhysicalCodeDown('ArrowDown') || Boolean(this.keyS?.isDown) || Boolean(this.cursors?.down?.isDown);
    if (left) rx -= 1;
    if (right) rx += 1;
    if (up) ry -= 1;
    if (down) ry += 1;

    if (rx === 0 && ry === 0) {
      switch (this.facing) {
        case 'left': rx = -1; break;
        case 'right': rx = 1; break;
        case 'up': ry = -1; break;
        case 'down': ry = 1; break;
      }
    } else {
      const isCurrentFacingMatchesRoll =
        (this.facing === 'left' && rx < 0) ||
        (this.facing === 'right' && rx > 0) ||
        (this.facing === 'up' && ry < 0) ||
        (this.facing === 'down' && ry > 0);
      if (!isCurrentFacingMatchesRoll) {
        if (Math.abs(rx) >= Math.abs(ry)) this.facing = rx < 0 ? 'left' : 'right';
        else this.facing = ry < 0 ? 'up' : 'down';
      }
    }

    const body = this.body as Phaser.Physics.Arcade.Body;
    const rollSpeed = rollCfg.speed;
    const norm = rx !== 0 && ry !== 0 ? Math.SQRT1_2 : 1;
    body.setVelocity(rx * norm * rollSpeed, ry * norm * rollSpeed);

    this.playDefenseOrStance(this._isWeaponDrawn ? 'roll' : 'unarmed_roll');
    this.endDefenseAfter(rollCfg.durationMs, () => {
      this._isInvulnerable = false;
      this._isRolling = false;
      this.lastRollEndTime = Date.now(); // HW-DEV05-Q5 (M5): Cho phép Dodge Attack trong 340ms sau né đòn
      if (this.body) this.setVelocity(0, 0);
    });

    return true;
  }

  /**
   * Rút hoặc tra kiếm — Phím X hoặc tự động theo vùng
   */
  public toggleWeapon(forceState?: boolean, passiveAuto: boolean = false): boolean {
    if (this.isCinematicInputBlocked() || this.isPostCinematicSuppressActive()) return false;
    if (this.isActionLocked() && !this._isTogglingWeapon) return false;

    const target = forceState !== undefined ? forceState : !this._isWeaponDrawn;
    if (target === this._isWeaponDrawn) return false;

    this._isWeaponDrawn = target;
    this.stats.isSprinting = false;
    this._actionLockTimestamp = 0;

    if (passiveAuto && this.hasMovementInput()) {
      // M2: Chuyển tư thế thụ động ở ngưỡng vùng an toàn không khựng bước chạy của người chơi
      return true;
    }

    this._isTogglingWeapon = true;
    this.currentMoveVx = 0;
    this.currentMoveVy = 0;
    (this.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);

    this.playDefenseOrStance(target ? 'weapon_on' : 'weapon_off');
    this.endDefenseAfter(360, () => { this._isTogglingWeapon = false; });

    return true;
  }

  /**
   * Kiểm tra và tự động rút/tra kiếm theo phân khu an toàn và nguy hiểm
   */
  public checkZoneWeaponAutoState(zoneId: string, currentX: number, currentY: number): void {
    if (this.isActionLocked() || (this.anims.isPlaying &&
      this.texture.key === BLACK_KNIGHT_DEFENSE_KEY && this.anims.currentAnim?.key.startsWith('wayfarer_weapon_'))) return;
    const distToBonfire = Math.hypot(currentX - 1435, currentY - 710);
    const isSafe = zoneId === 'bellhollow' || zoneId === 'sanctuary_farm' || distToBonfire <= 160;

    if (isSafe && this._isWeaponDrawn) {
      this.toggleWeapon(false, true);
    } else if (!isSafe && !this._isWeaponDrawn) {
      this.toggleWeapon(true, true);
    }
  }

  public playHurt(knockbackVx?: number, knockbackVy?: number, source?: Phaser.GameObjects.GameObject,
    guardBreak = false, parryable = true): boolean {
    const dev = DeveloperModeManager.getInstance();
    if (dev.isEnabled && dev.isGodMode) return false;
    if (this._isDead) return false;
    if (this._isInvulnerable || this._isRolling) return false; // V152-05: i-frame Roll né 100% sát thương
    if (this._isParrying && guardBreak) {
      this.clearDefenseTimer();
      this._isParrying = false;
      if (!dev.isEnabled || !dev.isInfiniteStamina) this.stats.stamina = Math.max(0, this.stats.stamina - 18);
    } else if (this._isParrying && !parryable) {
      // P1-01: Ranged/AoE spells cannot be melee-parried or reflected onto the boss.
      // Instead, end parry stance cleanly, consume guard stamina, and take mitigated damage.
      this.clearDefenseTimer();
      this._isParrying = false;
      this.bufferedCombatAction = null;
      if (!dev.isEnabled || !dev.isInfiniteStamina) this.stats.stamina = Math.max(0, this.stats.stamina - 10);
      const body = this.body as Phaser.Physics.Arcade.Body;
      if (body && knockbackVx !== undefined && knockbackVy !== undefined) {
        body.setVelocity(knockbackVx * 0.45, knockbackVy * 0.45);
      }
      this.setTint(0xffe0a0);
      this.scene.time.delayedCall(150, () => {
        if (this.active && !this._isHurt && !this._isDead) this.clearTint();
      });
      return true;
    }
    if (this._isParrying) {
      // V152-05: Đỡ đòn phản công thành công (chỉ cho đòn cận chiến)
      this.handleParrySuccess(source);
      return false;
    }

    this.cancelAttackAnimation?.();
    this._isTogglingWeapon = false;
    this.attackCombo = undefined;
    this.bufferedCombatAction = null;
    this._isHurt = true;
    this._actionLockTimestamp = 0;
    this._isAttacking = false;
    this._isGathering = false;
    this._isInteracting = false;
    this._isUsingItem = false;
    this.stats.isSprinting = false;

    const body = this.body as Phaser.Physics.Arcade.Body;
    if (knockbackVx !== undefined && knockbackVy !== undefined) {
      body.setVelocity(knockbackVx, knockbackVy);
    } else {
      body.setVelocity(0, 0);
    }

    // Hiệu ứng màu đỏ khi trúng đòn
    this.setTint(0xff6666);

    this.playDefenseOrStance(this._isWeaponDrawn ? 'hurt' : 'unarmed_hurt');
    this.endDefenseAfter(375, () => {
      this.clearTint();
      this._isHurt = false;
    });

    return true;
  }

  public die(): void {
    if (this._isDead) return;

    this.cancelAttackAnimation?.();
    this.clearDefenseTimer();
    this._isRolling = this._isInvulnerable = this._isTogglingWeapon = this._isParrying = false;
    this.attackCombo = undefined;
    this.skills.clearEffect();
    this._isDead = true;
    this._isAttacking = false;
    this._isHurt = false;
    this._isGathering = false;
    this._isInteracting = false;
    this._isUsingItem = false;
    this.stats.isSprinting = false;

    if (this.body) {
      (this.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
    }
    this.clearTint();
    this.resetAllInputState();

    // A non-looping death ends on the last particle frame.
    if (!this.playDefenseClip('death')) {
      this.anims.stop();
      this.setVisible(false);
    }
  }

  private playDefenseClip(action: DefenseAction): boolean {
    const key = `wayfarer_${action}_${this.facing}`;
    const animation = this.scene.anims.get(key);
    if (!animation?.frames.length ||
      animation.frames[0].textureKey !== BLACK_KNIGHT_DEFENSE_KEY) return false;
    return this.safePlayAnim(key, false);
  }

  private playDefenseOrStance(action: DefenseAction): void {
    if (this.playDefenseClip(action)) return;
    const key = this.getIdleAnimationKey();
    if (key) this.safePlayAnim(key, true);
  }

  private clearDefenseTimer(): void {
    this.defenseTimer?.remove();
    this.defenseTimer = undefined;
  }

  private endDefenseAfter(ms: number, release: () => void): void {
    this.clearDefenseTimer();
    this.defenseTimer = this.scene.time.delayedCall(ms, () => {
      this.defenseTimer = undefined;
      release();
      this._actionLockTimestamp = 0;
      this.playIdleAnim();
    });
  }

  /**
   * C4-13-03: Khôi phục trạng thái nhân vật sau khi nạp điểm lưu hoặc chơi lại.
   * Giải phóng cờ tử vong, mở khóa điều khiển, đưa về tọa độ chỉ định và phát idle.
   */
  public respawn(x: number, y: number): void {
    this._isDead = false;
    this._isAttacking = false;
    this._isHurt = false;
    this._isGathering = false;
    this._isInteracting = false;
    this._isUsingItem = false;
    this.stats.isHiding = false;
    this.stats.isSprinting = false;

    this.clearTint();
    this.setPosition(x, y);
    if (this.body) {
      const body = this.body as Phaser.Physics.Arcade.Body;
      body.setVelocity(0, 0);
      if (body.reset) {
        body.reset(x, y);
      }
    }
    this.setVisible(true);
    this.setActive(true);
    this.lastSafePosition = { x, y };
    this.resetAllInputState();
    this.playIdle();
  }

  /**
   * Kích hoạt hoạt ảnh tương tác (nói chuyện với NPC, bàn chế tạo, kiểm tra cổng Đông).
   * Khóa di chuyển tạm thời ~500ms rồi tự động trở về Idle.
   */
  public playInteract(): boolean {
    return this.playUtilityAction('interact', '_isInteracting');
  }

  /** Play the existing gathering action with the current weapon posture. */
  public playGather(): boolean {
    return this.playUtilityAction('gather', '_isGathering');
  }

  /** Display use of an already accepted item. Inventory remains Scene-owned. */
  public playUseItem(): boolean {
    return this.playUtilityAction('use_item', '_isUsingItem');
  }

  private playUtilityAction(
    action: 'interact' | 'gather' | 'use_item',
    state: '_isInteracting' | '_isGathering' | '_isUsingItem'
  ): boolean {
    if (this.isActionLocked()) return false;

    this[state] = true;
    this.stats.isSprinting = false;
    this._actionLockTimestamp = 0;
    this.setVelocity(0, 0);
    const posture = this._isWeaponDrawn ? 'armed' : 'unarmed';
    this.safePlayAnim(`wayfarer_${posture}_${action}_${this.facing}`, false);
    this.endDefenseAfter(500, () => { this[state] = false; });
    return true;
  }

  public toggleLantern(): void {
    const now = performance.now();
    if (now - this.lastLanternToggleTime < 180) {
      return; // Chống dội phím [F] (180ms debounce) ngăn ngừa giật lag và nhấp nháy ánh sáng
    }
    this.lastLanternToggleTime = now;

    // V1.5: Đảm bảo sau khi bật tắt đèn lồng [F], nếu có trạng thái khóa hành động nào bị kẹt, tự động giải phóng
    if (this.isActionLocked() && !this._isDead) {
      if (this._actionLockTimestamp > 0 && now - this._actionLockTimestamp > 300) {
        this.forceUnlockActionState();
        this.playIdleAnim();
      }
    }

    const state = PlayerState.getInstance();
    
    // V15-54: Chi phí cân bằng bật sáng [F]:
    // - Mỗi khi nhấn [F] kích hoạt vòng sáng tiêu tốn ngay 10 điểm Thể Lực (Stamina) để nhóm lửa hộ tâm.
    // - Nếu Thể Lực < 10, không thể bật và hiện thông báo nhắc nhở.
    if (!this.stats.isLanternOn) {
      const dev = DeveloperModeManager.getInstance();
      if ((!dev.isEnabled || !dev.isInfiniteStamina) && this.stats.stamina < 10) {
        (this.scene as any).uiScene?.showPopupMessage?.('⚠️ Không đủ Thể Lực để nhóm lửa hộ tâm! (Cần 10 Thể Lực)');
        return;
      }
      if (!dev.isEnabled || !dev.isInfiniteStamina) this.stats.stamina = Math.max(0, this.stats.stamina - 10);
      this.stats.isLanternOn = true;
      this.emit('lantern_ignited', this.x, this.y);
      (this.scene as any).audioManager?.playSfx?.('lantern_ignite');
    } else {
      this.stats.isLanternOn = false;
      (this.scene as any).audioManager?.playSfx?.('lantern_extinguish');
    }

    state.emit('stats_changed', this.stats);
    this.updateLanternVisual();
  }

  // Bảng tọa độ cung vung gậy chính xác theo từng frame của hoạt ảnh Attack (C4-13-04)
  private static readonly ATTACK_LANTERN_OFFSETS: Record<'down' | 'up' | 'left' | 'right', Array<{ x: number; y: number }>> = {
    down: [
      { x: -7, y: -17 }, // Frame 0: Giương gậy lấy đà
      { x: -8, y: -18 }, // Frame 1: Đỉnh cung vung
      { x: -1, y: -6 },  // Frame 2: Gậy bổ xuống phía trước
      { x: 2, y: -6 },   // Frame 3: Điểm chạm va đập
      { x: -5, y: -15 }, // Frame 4: Quán tính lùi
      { x: -5, y: -16 }  // Frame 5: Hồi thế ban đầu
    ],
    up: [
      { x: 18, y: -20 }, // Frame 0: Rút gậy sau lưng
      { x: 20, y: -17 }, // Frame 1: Giương cao
      { x: 0, y: -37 },  // Frame 2: Vung thẳng lên cao
      { x: -1, y: -36 }, // Frame 3: Điểm phóng lực
      { x: 13, y: -22 }, // Frame 4: Hạ gậy
      { x: 13, y: -20 }  // Frame 5: Hồi thế
    ],
    left: [
      { x: -6, y: -25 }, // Frame 0: Giương gậy chếch trên
      { x: -2, y: -27 }, // Frame 1: Cung vung cực đại
      { x: -22, y: -14 },// Frame 2: Chém quét ngang mạnh mẽ
      { x: -22, y: -18 },// Frame 3: Strike release
      { x: -17, y: -20 },// Frame 4: Thu gậy
      { x: -13, y: -20 } // Frame 5: Hồi thế
    ],
    right: [
      { x: 5, y: -25 },  // Frame 0: Giương gậy chếch trên
      { x: 1, y: -27 },  // Frame 1: Cung vung cực đại
      { x: 21, y: -14 }, // Frame 2: Chém quét ngang mạnh mẽ
      { x: 21, y: -17 }, // Frame 3: Strike release
      { x: 16, y: -20 }, // Frame 4: Thu gậy
      { x: 12, y: -20 }  // Frame 5: Hồi thế
    ]
  };

  /**
   * Tính toán vị trí thực tế của chiếc đèn lồng treo trên cây gậy gỗ trong tọa độ thế giới.
   * Đồng bộ 100% theo 4 hướng nhìn (DOWN, UP, LEFT, RIGHT) và chuẩn hóa từng frame hoạt ảnh (C4-13-04).
   * C4-12-29: Sử dụng cached object tái sử dụng để triệt tiêu 100% việc cấp phát rác trên heap mỗi frame.
   */
  public getLanternWorldPosition(): { x: number; y: number; isVisible: boolean } {
    if (!this.visible || this.stats.isHiding) {
      this.cachedLanternPos.x = this.x;
      this.cachedLanternPos.y = this.y - 20;
      this.cachedLanternPos.isVisible = false;
      return this.cachedLanternPos;
    }

    let offsetX = LANTERN_OFFSET_DOWN.x;
    let offsetY = LANTERN_OFFSET_DOWN.y;
    if (this.facing === 'up') {
      offsetX = LANTERN_OFFSET_UP.x;
      offsetY = LANTERN_OFFSET_UP.y;
    } else if (this.facing === 'left') {
      offsetX = LANTERN_OFFSET_LEFT.x;
      offsetY = LANTERN_OFFSET_LEFT.y;
    } else if (this.facing === 'right') {
      offsetX = LANTERN_OFFSET_RIGHT.x;
      offsetY = LANTERN_OFFSET_RIGHT.y;
    }

    let animBobX = 0;
    let animBobY = 0;
    const currentAnimKey = this.anims.currentAnim?.key ?? '';
    // Phaser AnimationFrame index là 1-based (1..N) nên trừ 1 để quy về 0-based
    const frameIdx = Math.max(0, (this.anims.currentFrame?.index ?? 1) - 1);

    if (currentAnimKey.includes('_attack_')) {
      // Hoạt ảnh vung gậy tấn công: theo dõi sát sao cung vung gậy gỗ 6 frame theo bảng tọa độ
      const attackFrames = BlackKnightPlayer.ATTACK_LANTERN_OFFSETS[this.facing] ?? BlackKnightPlayer.ATTACK_LANTERN_OFFSETS.down;
      const targetFrame = attackFrames[Math.min(frameIdx, attackFrames.length - 1)];
      offsetX = targetFrame.x;
      offsetY = targetFrame.y;
    } else if (currentAnimKey.includes('_walk_')) {
      // Nhịp bước đi bộ 6 frames: gậy nhấp nhô nhịp nhàng theo bước chân chuẩn pixel art
      const bobWalkY = [1, 2, 0, 1, 2, 0];
      animBobY = bobWalkY[frameIdx % bobWalkY.length];
      if (this.facing === 'left') {
        const bobWalkX = [1, 1, 0, 0, 0, 0];
        animBobX = bobWalkX[frameIdx % bobWalkX.length];
      } else if (this.facing === 'right') {
        const bobWalkX = [-1, -1, 0, 0, 0, 0];
        animBobX = bobWalkX[frameIdx % bobWalkX.length];
      }
    } else if (currentAnimKey.includes('_run_')) {
      // Nhịp chạy nhanh 6 frames: gậy chúi và dao động biên độ lớn hơn
      const runFrame = this.texture.key === BLACK_KNIGHT_CONVERSION_MOTION_KEY ? Math.floor(frameIdx / 2) : frameIdx;
      const bobRunY = [0, 2, -1, 0, 2, -1];
      animBobY = bobRunY[runFrame % bobRunY.length];
      if (this.facing === 'left') {
        const bobRunX = [1, 0, -1, -2, -1, -1];
        animBobX = bobRunX[runFrame % bobRunX.length];
      } else if (this.facing === 'right') {
        const bobRunX = [-1, 0, 1, 2, 1, 1];
        animBobX = bobRunX[runFrame % bobRunX.length];
      }
    } else if (currentAnimKey.includes('_gather_')) {
      // Cúi người thu hoạch tài nguyên: hạ thấp gậy theo tay
      animBobY = 3;
    } else if (currentAnimKey.includes('_interact_')) {
      // Đưa tay tương tác
      animBobY = -1;
    } else if (currentAnimKey.includes('_use_item_')) {
      // Nâng cao tay dùng vật phẩm
      animBobY = -2;
    } else if (currentAnimKey.includes('_hurt_')) {
      // Giật người khi trúng đòn
      animBobX = (this.facing === 'left' ? 2 : -2);
      animBobY = -2;
    } else if (currentAnimKey.includes('_death_')) {
      // Gục ngã trên mặt đất
      animBobY = 16;
      animBobX = (this.facing === 'left' ? -2 : 2);
    } else {
      // Đứng nghỉ (Idle): nhịp thở cực kỳ nhẹ nhàng
      animBobY = Math.sin(this.scene.time.now * 0.003) * 0.4;
    }

    this.cachedLanternPos.x = Math.round(this.x + offsetX + animBobX);
    this.cachedLanternPos.y = Math.round(this.y + offsetY + animBobY);
    this.cachedLanternPos.isVisible = true;
    return this.cachedLanternPos;
  }

  /**
   * Cập nhật hiển thị trực quan chiếc đèn lồng hổ phách (C4-13-04):
   * - Trạng thái TẮT (OFF / hết dầu): Tuyệt đối KHÔNG vẽ khối hộp màu nâu giả lập tách rời. Xóa sạch graphics.
   * - Trạng thái BẬT (ON): Đốm lửa sống động bập bùng và quầng sáng hổ phách đồng tâm chính xác trên đầu gậy.
   */
  public updateLanternVisual(): void {
    if (!this.lanternOverlayImg) return;

    // V15-54: Tự động tắt và xóa quầng sáng nếu không bật, Thể Lực < 5, nhân vật đã chết hoặc đang ẩn nấp
    if (!this.stats.isLanternOn || this.stats.stamina < 5 || this._isDead || this.stats.isHiding) {
      if (this.lanternOverlayImg.visible) {
        this.lanternOverlayImg.setVisible(false);
      }
      return;
    }

    const lx = Math.round(this.x);
    const ly = Math.round(this.y - 10);

    // V15-54: Quầng sáng Vòng Sáng Ấm Dịu dựng từ texture cache sẵn (zero clear/fillCircle mỗi frame)
    if (!this.lanternOverlayImg.visible) {
      this.lanternOverlayImg.setVisible(true);
    }
    this.lanternOverlayImg.setPosition(lx, ly);
    const targetOverlayDepth = this.depth - 1;
    if (this.lanternOverlayImg.depth !== targetOverlayDepth) {
      this.lanternOverlayImg.setDepth(targetOverlayDepth); // Chỉ gọi setDepth khi đổi tầng Y để tránh ép sort cả DisplayList
    }

    const time = this.scene.time ? this.scene.time.now : performance.now();
    this.lanternOverlayImg.setAlpha(0.88 + Math.sin(time * 0.005) * 0.12);
  }

  public destroy(fromScene?: boolean): void {
    this.cancelAttackAnimation?.();
    this.clearDefenseTimer();
    this.scene?.physics?.world?.off(Phaser.Physics.Arcade.Events.WORLD_STEP, this.captureSteppedLocomotion, this);
    this.scene?.events.off(Phaser.Scenes.Events.POST_UPDATE, this.syncAfterPhysics, this);
    if (this.scene && this.scene.input) {
      this.scene.input.off('pointerdown', this.boundPointerDown);
    }
    if (this.lanternOverlayImg) {
      this.lanternOverlayImg.destroy();
      this.lanternOverlayImg = null;
    }
    if (this.footShadowGfx) {
      this.footShadowGfx.destroy();
      this.footShadowGfx = null;
    }
    super.destroy(fromScene);
  }

  public isInteractRequested(): boolean {
    const requested = this.eKeyJustPressed;
    this.eKeyJustPressed = false;
    return requested;
  }

  /**
   * C4-12-29: Tái sử dụng cached Vector2 đối với vị trí chân Satyr để loại bỏ hoàn toàn việc cấp phát new Vector2 mỗi frame
   */
  public getFootPosition(): Phaser.Math.Vector2 {
    return this.cachedFootPos.set(this.x, this.y);
  }

  /**
   * C4-13-01: Kiểm tra xem có phím di chuyển nào (WASD hoặc Phím mũi tên) đang được nhấn không
   */
  public hasMovementInput(): boolean {
    return (
      this.isPhysicalCodeDown('KeyA') ||
      this.isPhysicalCodeDown('ArrowLeft') ||
      this.isPhysicalCodeDown('KeyD') ||
      this.isPhysicalCodeDown('ArrowRight') ||
      this.isPhysicalCodeDown('KeyW') ||
      this.isPhysicalCodeDown('ArrowUp') ||
      this.isPhysicalCodeDown('KeyS') ||
      this.isPhysicalCodeDown('ArrowDown') ||
      Boolean(this.keyA && this.keyA.isDown) ||
      Boolean(this.keyD && this.keyD.isDown) ||
      Boolean(this.keyW && this.keyW.isDown) ||
      Boolean(this.keyS && this.keyS.isDown) ||
      Boolean(this.cursors && (
        (this.cursors.left && this.cursors.left.isDown) ||
        (this.cursors.right && this.cursors.right.isDown) ||
        (this.cursors.up && this.cursors.up.isDown) ||
        (this.cursors.down && this.cursors.down.isDown)
      ))
    );
  }

  /**
   * V15-34: Lấy vector hướng phím di chuyển người chơi đang ấn để xác định hướng bước ra an toàn
   */
  public getMovementInputDirection(): { x: number; y: number } {
    let dx = 0;
    let dy = 0;
    if (this.isPhysicalCodeDown('KeyA') || this.isPhysicalCodeDown('ArrowLeft') || Boolean(this.keyA && this.keyA.isDown) || Boolean(this.cursors && this.cursors.left && this.cursors.left.isDown)) {
      dx -= 1;
    }
    if (this.isPhysicalCodeDown('KeyD') || this.isPhysicalCodeDown('ArrowRight') || Boolean(this.keyD && this.keyD.isDown) || Boolean(this.cursors && this.cursors.right && this.cursors.right.isDown)) {
      dx += 1;
    }
    if (this.isPhysicalCodeDown('KeyW') || this.isPhysicalCodeDown('ArrowUp') || Boolean(this.keyW && this.keyW.isDown) || Boolean(this.cursors && this.cursors.up && this.cursors.up.isDown)) {
      dy -= 1;
    }
    if (this.isPhysicalCodeDown('KeyS') || this.isPhysicalCodeDown('ArrowDown') || Boolean(this.keyS && this.keyS.isDown) || Boolean(this.cursors && this.cursors.down && this.cursors.down.isDown)) {
      dy += 1;
    }
    return { x: dx, y: dy };
  }

  /**
   * V15-34: Reset sạch toàn bộ cờ trạng thái, khóa hành động và chuyển động khi nạp Save / Gỡ kẹt.
   * Đảm bảo sprite luôn hiển thị visible=true, alpha=1, body.enable=true và không dính trạng thái ẩn nấp.
   */
  public resetAllActionAndMotionStates(): void {
    this.stats.isHiding = false;
    this.hidingTimestamp = 0;
    this.setVisible(true);
    this.setAlpha(1);
    if (this.body) {
      const b = this.body as Phaser.Physics.Arcade.Body;
      b.enable = true;
      b.setVelocity(0, 0);
    }
    this.forceUnlockActionState();
    this.resetAllInputState();
    this.playIdleAnim();
  }

  /**
   * C4-13-01: Kích hoạt trạng thái ẩn nấp và lưu lại tọa độ đứng an toàn trước khi vào chỗ trốn
   */
  public enterHiding(safePos?: { x: number; y: number }): void {
    this.lastSafePosition = safePos ? { x: safePos.x, y: safePos.y } : { x: this.x, y: this.y };
    this.stats.isHiding = true;
    this.hidingTimestamp = Date.now();
    this.setVisible(false);
    this.setVelocity(0, 0);
    if (this.body) {
      (this.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
    }
    // C4-13-08: Phát tiếng lá xào xạc khi bước vào bụi rậm
    try {
      AudioManager.getInstance().playBushRustle(true);
    } catch {
      // Ignored
    }
  }

  /**
   * C4-13-01 / V15-34: Thoát khỏi trạng thái ẩn nấp, đưa nhân vật về vị trí an toàn ngoài rìa collider, bật hiển thị và mở khóa điều khiển
   */
  public exitHiding(targetExitPos?: { x: number; y: number }): void {
    if (!this.stats.isHiding) return;
    this.stats.isHiding = false;
    this.hidingTimestamp = 0;
    this.setVisible(true);
    this.setAlpha(1);
    if (this.body) {
      (this.body as Phaser.Physics.Arcade.Body).enable = true;
    }
    const exitX = targetExitPos ? targetExitPos.x : (this.lastSafePosition.x !== 0 ? this.lastSafePosition.x : this.x);
    const exitY = targetExitPos ? targetExitPos.y : (this.lastSafePosition.y !== 0 ? this.lastSafePosition.y : this.y);
    this.setPosition(exitX, exitY);
    if (this.body) {
      (this.body as Phaser.Physics.Arcade.Body).reset(exitX, exitY);
      (this.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
    }
    this.lastSafePosition = { x: exitX, y: exitY };
    this.forceUnlockActionState();
    this.resetAllInputState();
    this.playIdleAnim();
    // C4-13-08: Phát tiếng lá xào xạc khi bước ra khỏi bụi rậm
    try {
      AudioManager.getInstance().playBushRustle(false);
    } catch {
      // Ignored
    }
  }
}

// V15-43: Alias xuất chuẩn WayfarerPlayer (The Mossbound Wayfarer)
export { BlackKnightPlayer as WayfarerPlayer };
