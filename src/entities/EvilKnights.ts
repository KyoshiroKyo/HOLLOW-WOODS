/**
 * HOLLOW WOODS V1.4 — BƯỚC V14-P8-10 / BƯỚC V14-P8-14A
 * THỰC THỂ NHÓM HIỆP SĨ TÀ ÁC (EVIL KNIGHTS FACTION ENTITIES)
 * 
 * QUY TẮC TÁCH BẠCH TÀI NGUYÊN (ASSET ISOLATION CONTRACT — V14-P8-14A):
 * - Toàn bộ các thực thể thuộc phe Hiệp Sĩ Tà Ác trong rừng (FallenKnightEntity, DreadHorsemanEntity, HoodedKnightBoss)
 *   tuyệt đối CHỈ sử dụng bộ tài nguyên bóng tối/kẻ thù tha hóa (assets/characters/enemies/ và assets/characters/bosses/):
 *     + Fallen Knight: Maxime Nourry's vanishing knight
 *     + Mordric Guard: Jahnu's Knight Hero
 *     + Dread Horseman: SPRITE_DREAD_HORSEMAN ('dread_horseman_sheet' - kỵ binh hắc ám từ PixelHorse_V1.0)
 *     + Hooded Knight Boss: SPRITE_HOODED_KNIGHT ('hooded_knight_sheet' - chỉ huy trùm mũ từ Hooded Knight Sprites)
 * - TUYỆT ĐỐI KHÔNG sử dụng hay dùng chung bộ tài nguyên Giáp Bạc nguyên bản của NPC Hiệp Sĩ Canh Lửa.
 * 
 * 1. FallenKnightEntity: Hiệp Sĩ Sa Ngã (Bộ binh tàn quân bóng tối)
 * 2. DreadHorsemanEntity: Kỵ Binh Hắc Ám (Kỵ sĩ tuần tra càn quét)
 * 3. HoodedKnightBoss: Chỉ Huy Hiệp Sĩ Trùm Mũ (Trùm trấn thủ tàn tích)
 */

import * as Phaser from 'phaser';
import {
  SPRITE_FALLEN_KNIGHT,
  SPRITE_MORDRIC_GUARD,
  SPRITE_LOREON_SENTRY,
  SPRITE_DREAD_HORSEMAN,
  SPRITE_HOODED_KNIGHT,
  SPRITE_CAMPFIRE_KNIGHT_IDLE
} from '../config/Constants';
import { AudioManager } from '../audio/AudioManager';
import { PlayerState } from '../state/PlayerState';
import { SafeSpawnResolver } from '../systems/SafeSpawnResolver';
import { createSteeringTracker, steerAroundObstacles, type SteeringTracker } from './EnemyNavigationHelper';
import { BALANCE_CONFIG } from '../config/BalanceConfig';
import { EquipmentSystem } from '../systems/EquipmentSystem';

// Hợp đồng cam kết tách bạch tài nguyên giữa quái vật hiệp sĩ tà ác và NPC thân thiện
export const EVIL_KNIGHTS_ASSET_CONTRACT = {
  FACTION: 'EVIL_KNIGHTS' as const,
  IS_CORRUPTED_ENEMY: true,
  ALLOWED_SPRITES: [SPRITE_FALLEN_KNIGHT, SPRITE_MORDRIC_GUARD, SPRITE_LOREON_SENTRY, SPRITE_DREAD_HORSEMAN, SPRITE_HOODED_KNIGHT] as const,
  PROHIBITED_NPC_ASSETS: [
    'campfire_knight_pray_sheet',
    'campfire_knight_idle_sheet',
    'portrait_campfire_knight'
  ] as const
};

export interface KnightContext {
  playerX: number;
  playerY: number;
  isLanternLit: boolean;
  lightRadius: number;
  isPlayerInSafeZone: boolean;
  timePhase: 'DAY' | 'DUSK' | 'NIGHT';
  isPlayerHiding?: boolean;
}

// =========================================================================
// 1. HIỆP SĨ SA NGÃ (FALLEN KNIGHT)
// =========================================================================
export type FallenKnightState = 'pray' | 'idle' | 'chase' | 'telegraph' | 'attack' | 'vulnerable' | 'return' | 'hurt' | 'death';

export class FallenKnightEntity extends Phaser.Physics.Arcade.Sprite {
  public knightState: FallenKnightState = 'pray';
  public hp: number;
  public maxHp: number;
  public isDefeated: boolean = false;
  public isVulnerable: boolean = false;
  public hasHitPlayerInCurrentAttack: boolean = false;
  public hasRecognizedCommander: boolean = false;

  private spawnX: number;
  private spawnY: number;
  private navTracker: SteeringTracker;
  private provoked = false;
  private readonly animationPrefix: 'fallen_knight' | 'mordric_guard' | 'loreon_sentry';
  private stateTimer: number = 0;
  private attackCooldown: number = 0;
  private footShadowGfx: Phaser.GameObjects.Graphics | null = null;
  private darkAuraGfx: Phaser.GameObjects.Graphics | null = null;

  constructor(
    scene: Phaser.Scene, x: number, y: number,
    maxHp = BALANCE_CONFIG.enemies.fallen_knight.maxHp,
    private readonly guardsCommander = false,
    private readonly isLoreonSentry = false
  ) {
    super(scene, x, y, isLoreonSentry ? SPRITE_LOREON_SENTRY :
      guardsCommander ? SPRITE_MORDRIC_GUARD : SPRITE_FALLEN_KNIGHT);
    this.animationPrefix = isLoreonSentry ? 'loreon_sentry' : guardsCommander ? 'mordric_guard' : 'fallen_knight';
    this.maxHp = maxHp;
    this.hp = maxHp;
    this.spawnX = x;
    this.spawnY = y;
    this.navTracker = createSteeringTracker(x, y);

    scene.add.existing(this);
    scene.physics.add.existing(this);

    // V1.5-09: Căn chuẩn điểm neo chân origin(0.5, 1.0)
    this.setOrigin(0.5, 1.0);
    this.setDepth(Math.floor(y));

    const body = this.body as Phaser.Physics.Arcade.Body;
    if (body) {
      body.setSize(24, 28);
      body.setOffset(20, 36);
      body.setCollideWorldBounds(true);
    }

    this.footShadowGfx = scene.add.graphics();
    this.footShadowGfx.fillStyle(0x000000, 0.28);
    this.footShadowGfx.fillEllipse(0, 0, 24, 7.5);
    this.footShadowGfx.setDepth(this.depth - 1);

    // V1.5 - BƯỚC V15-08: Khói đen mờ tỏa ra quanh kiếm và giáp ban đêm
    this.darkAuraGfx = scene.add.graphics();
    this.drawDarkSmokeAura();
    this.darkAuraGfx.setVisible(false);

    this.initAnims();
    this.play(this.animationPrefix + '_pray', true);
  }

  private drawDarkSmokeAura(): void {
    if (!this.darkAuraGfx) return;
    this.darkAuraGfx.clear();
    this.darkAuraGfx.fillStyle(0x180924, 0.38);
    this.darkAuraGfx.fillCircle(0, -18, 22);
    this.darkAuraGfx.fillStyle(0x2d1240, 0.25);
    this.darkAuraGfx.fillCircle(6, -26, 16);
    this.darkAuraGfx.fillCircle(-6, -14, 18);
  }

  private initAnims(): void {
    const clips = [
      ['idle', 0, 3, 6, -1], ['run', 8, this.isLoreonSentry ? 13 : 15, 10, -1], ['attack', 16, 21, 12, 0],
      ['pray', 24, 27, 4, -1], ['hurt', 32, 34, 8, 0],
      ['death', 40, this.guardsCommander || this.isLoreonSentry ? 44 : 47, this.guardsCommander ? 8 : 11, 0]
    ] as const;
    for (const [action, start, end, frameRate, repeat] of clips) {
      const key = this.animationPrefix + '_' + action;
      if (!this.scene.anims.exists(key)) {
        this.scene.anims.create({
          key, frames: this.scene.anims.generateFrameNumbers(this.texture.key, { start, end }),
          frameRate, repeat
        });
      }
    }
  }

  public updateAI(_time: number, delta: number, ctx: KnightContext): void {
    if (this.isDefeated || !this.active) return;

    // C4-14-B03: Dynamic Depth Sorting theo trục Y chân đứng
    const targetDepth = Math.floor(this.y);
    if (this.depth !== targetDepth) {
      this.setDepth(targetDepth);
      if (this.footShadowGfx) {
        this.footShadowGfx.setDepth(targetDepth - 1);
      }
    }

    if (this.footShadowGfx) {
      this.footShadowGfx.setPosition(this.x, this.y - 2);
    }

    const isNight = ctx.timePhase === 'NIGHT';
    // V1.5 - BƯỚC V15-08: Khói đen mờ quanh kiếm và giáp ban đêm
    if (this.darkAuraGfx) {
      if (isNight && this.visible && !this.isDefeated) {
        this.darkAuraGfx.setPosition(this.x, this.y);
        this.darkAuraGfx.setDepth(targetDepth - 1);
        this.darkAuraGfx.setVisible(true);
        if (!this.isVulnerable) this.setTint(0x9988aa);
      } else {
        this.darkAuraGfx.setVisible(false);
        if (!this.isVulnerable) this.clearTint();
      }
    }

    if (this.attackCooldown > 0) {
      this.attackCooldown -= delta;
    }

    const distToPlayer = Phaser.Math.Distance.Between(this.x, this.y, ctx.playerX, ctx.playerY);

    const distToSpawn = Math.hypot(this.x - this.spawnX, this.y - this.spawnY);
    const targetDistFromPost = Math.hypot(ctx.playerX - this.spawnX, ctx.playerY - this.spawnY);
    const holdsPost = !this.guardsCommander && ctx.timePhase === 'DAY' && !this.provoked;
    const outsidePatrol = !this.guardsCommander && (distToSpawn > 280 || targetDistFromPost > 280);
    if (ctx.isPlayerInSafeZone || ctx.isPlayerHiding || outsidePatrol || (holdsPost && targetDistFromPost > 48)) {
      this.isVulnerable = false;
      if (this.knightState !== 'pray') {
        if (distToSpawn > 16) {
          this.knightState = 'return';
          steerAroundObstacles(this, this.navTracker, this.spawnX, this.spawnY, 48, delta);
          this.setFlipX(this.spawnX < this.x);
          this.play(this.animationPrefix + '_run', true);
        } else {
          this.setVelocity(0, 0);
          this.clearTint();
          this.knightState = 'pray';
          this.provoked = false;
          this.play(this.animationPrefix + '_pray', true);
        }
      }
      return;
    }

    // Ghi chép Bestiary khi nhìn thấy
    if (distToPlayer <= 260) {
      PlayerState.getInstance().observeCreature('fallen_knight');
    }

    switch (this.knightState) {
      case 'pray':
      case 'return': {
        const baseDetect = holdsPost ? 48 : isNight ? 180 : 130;
        const detectRange = ctx.isLanternLit && !holdsPost ? Math.round(baseDetect * 1.6) : baseDetect;
        if (distToPlayer <= detectRange) {
          this.knightState = 'chase';
          AudioManager.getInstance().playArmorClank();
          this.play(this.animationPrefix + '_run', true);
        } else if (this.knightState === 'return') {
          const distToSpawn = Phaser.Math.Distance.Between(this.x, this.y, this.spawnX, this.spawnY);
          if (distToSpawn > 16) {
            steerAroundObstacles(this, this.navTracker, this.spawnX, this.spawnY, 48, delta);
            this.setFlipX(this.spawnX < this.x);
            this.play(this.animationPrefix + '_run', true);
          } else {
            this.setVelocity(0, 0);
            this.knightState = 'pray';
            this.provoked = false;
            this.play(this.animationPrefix + '_pray', true);
          }
        }
        break;
      }

      case 'chase': {
        this.setFlipX(ctx.playerX < this.x);
        if (distToPlayer <= 36 && this.attackCooldown <= 0) {
          // M3: Windup telegraph 260ms trước nhát chém để người chơi kịp Parry [V] hoặc Roll [Z]
          this.knightState = 'telegraph';
          this.stateTimer = 260;
          this.setVelocity(0, 0);
          this.setTint(0xffaa44);
          this.play(this.animationPrefix + '_idle', true);
        } else if (distToPlayer > 300) {
          // Mất dấu mục tiêu -> rút về điểm canh gác gốc
          this.knightState = 'return';
        } else {
          steerAroundObstacles(this, this.navTracker, ctx.playerX, ctx.playerY, 68, delta);
          this.play(this.animationPrefix + '_run', true);
        }
        break;
      }

      case 'telegraph': {
        this.stateTimer -= delta;
        if (this.stateTimer <= 0) {
          this.clearTint();
          this.knightState = 'attack';
          this.hasHitPlayerInCurrentAttack = false;
          this.stateTimer = 580;
          this.setVelocity(0, 0);
          AudioManager.getInstance().playKnightSwordSlash();
          this.play(this.animationPrefix + '_attack', true);
        }
        break;
      }

      case 'attack': {
        this.stateTimer -= delta;
        if (this.stateTimer <= 0) {
          // Vào trạng thái thở dốc sơ hở (vulnerable)
          // V1.5 - BƯỚC V15-08: Giảm 25% thời gian nghỉ giữa các đòn vung kiếm ban đêm (1800ms -> 1350ms)
          this.knightState = 'vulnerable';
          this.isVulnerable = true;
          this.stateTimer = isNight ? Math.round(900 * 0.75) : 900;
          this.attackCooldown = isNight ? Math.round(1800 * 0.75) : 1800;
          this.setVelocity(0, 0);
          this.play(this.animationPrefix + '_idle', true);
        }
        break;
      }

      case 'vulnerable': {
        this.stateTimer -= delta;
        if (this.stateTimer <= 0) {
          this.isVulnerable = false;
          this.knightState = 'chase';
        }
        break;
      }

      case 'hurt': {
        this.stateTimer -= delta;
        if (this.stateTimer <= 0) {
          this.clearTint();
          this.knightState = 'chase';
        }
        break;
      }
    }
  }

  public takeDamage(amount: number = 1, sourceX?: number, sourceY?: number): void {
    if (this.isDefeated || this.knightState === 'death') return;
    this.provoked = true;

    const finalDamage = this.isVulnerable ? amount * 2 : amount;
    this.hp -= finalDamage;

    AudioManager.getInstance().playArmorClank();
    this.setTint(0xff4444);
    this.knightState = 'hurt';
    this.stateTimer = 400;

    if (sourceX !== undefined && sourceY !== undefined) {
      const angle = Phaser.Math.Angle.Between(sourceX, sourceY, this.x, this.y);
      const kbMult = EquipmentSystem.getInstance().getKnockbackMultiplier();
      this.setVelocity(Math.cos(angle) * 110 * kbMult, Math.sin(angle) * 110 * kbMult);
    }

    if (this.hp <= 0) {
      this.defeatKnight();
    } else {
      this.play(this.animationPrefix + '_hurt', true);
    }
  }

  private defeatKnight(): void {
    this.isDefeated = true;
    this.knightState = 'death';
    this.setVelocity(0, 0);
    if (this.body) this.body.enable = false;
    this.footShadowGfx?.setVisible(false);
    this.darkAuraGfx?.setVisible(false);
    this.emit('defeated');
    this.clearTint();

    AudioManager.getInstance().playKnightDefeat();
    this.play(this.animationPrefix + '_death', true);

    PlayerState.getInstance().observeCreature('fallen_knight');
    PlayerState.getInstance().addItem('res_dry_wood', 1);

    this.scene.events.emit('fallen_knight_defeated', {
      x: this.x,
      y: this.y,
      dropItemId: 'res_dry_wood',
      dropCount: 1
    });

    this.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
      this.scene.tweens.add({
        targets: this,
        alpha: 0,
        duration: 600,
        onComplete: () => this.destroy()
      });
    });
  }

  public destroy(fromScene?: boolean): void {
    if (this.footShadowGfx) {
      this.footShadowGfx.destroy();
      this.footShadowGfx = null;
    }
    if (this.darkAuraGfx) {
      this.darkAuraGfx.destroy();
      this.darkAuraGfx = null;
    }
    super.destroy(fromScene);
  }
}

// =========================================================================
// 2. KỴ BINH HẮC ÁM (DREAD HORSEMAN)
// =========================================================================
export type HorsemanState = 'patrol' | 'rear_prep' | 'charge' | 'cooldown' | 'hurt' | 'death';

export class DreadHorsemanEntity extends Phaser.Physics.Arcade.Sprite {
  public horseState: HorsemanState = 'patrol';
  public hp: number = BALANCE_CONFIG.enemies.dread_horseman.maxHp;
  public maxHp: number = BALANCE_CONFIG.enemies.dread_horseman.maxHp;
  public isDefeated: boolean = false;
  public isVulnerable: boolean = false;
  public hasHitPlayerInCurrentCharge: boolean = false;

  private minX: number;
  private maxX: number;
  private patrolDir: number = 1;
  private stateTimer: number = 0;
  private chargeCooldown: number = 0;
  private chargeVelX: number = 0;
  private footShadowGfx: Phaser.GameObjects.Graphics | null = null;
  private darkAuraGfx: Phaser.GameObjects.Graphics | null = null;

  constructor(scene: Phaser.Scene, x: number, y: number, patrolRange: number = 200) {
    super(scene, x, y, SPRITE_DREAD_HORSEMAN);
    this.minX = x - patrolRange;
    this.maxX = x + patrolRange;

    scene.add.existing(this);
    scene.physics.add.existing(this);

    // V1.5-09: Căn chuẩn điểm neo chân origin(0.5, 1.0)
    this.setOrigin(0.5, 1.0);
    this.setDepth(Math.floor(y));

    const body = this.body as Phaser.Physics.Arcade.Body;
    if (body) {
      body.setSize(42, 28);
      body.setOffset(11, 36);
      body.setCollideWorldBounds(true);
    }

    this.footShadowGfx = scene.add.graphics();
    this.footShadowGfx.fillStyle(0x000000, 0.32);
    this.footShadowGfx.fillEllipse(0, 0, 48, 14);
    this.footShadowGfx.setDepth(this.depth - 1);

    // V1.5 - BƯỚC V15-08: Khói đen mờ quanh kỵ sĩ và chiến mã ban đêm
    this.darkAuraGfx = scene.add.graphics();
    this.drawDarkSmokeAura();
    this.darkAuraGfx.setVisible(false);

    this.initAnims();
    this.play('dread_horseman_trot', true);
  }

  private drawDarkSmokeAura(): void {
    if (!this.darkAuraGfx) return;
    this.darkAuraGfx.clear();
    this.darkAuraGfx.fillStyle(0x180924, 0.35);
    this.darkAuraGfx.fillCircle(-6, -20, 28);
    this.darkAuraGfx.fillCircle(12, -26, 22);
    this.darkAuraGfx.fillStyle(0x2d1240, 0.22);
    this.darkAuraGfx.fillCircle(0, -12, 34);
  }

  private initAnims(): void {
    const anims = this.scene.anims;
    if (!anims.exists('dread_horseman_idle')) {
      anims.create({
        key: 'dread_horseman_idle',
        frames: anims.generateFrameNumbers(SPRITE_DREAD_HORSEMAN, { start: 0, end: 6 }),
        frameRate: 6,
        repeat: -1
      });
    }
    if (!anims.exists('dread_horseman_trot')) {
      anims.create({
        key: 'dread_horseman_trot',
        frames: anims.generateFrameNumbers(SPRITE_DREAD_HORSEMAN, { start: 7, end: 12 }),
        frameRate: 8,
        repeat: -1
      });
    }
    if (!anims.exists('dread_horseman_charge')) {
      anims.create({
        key: 'dread_horseman_charge',
        frames: anims.generateFrameNumbers(SPRITE_DREAD_HORSEMAN, { start: 21, end: 24 }),
        frameRate: 12,
        repeat: -1
      });
    }
    if (!anims.exists('dread_horseman_rear')) {
      anims.create({
        key: 'dread_horseman_rear',
        frames: anims.generateFrameNumbers(SPRITE_DREAD_HORSEMAN, { start: 28, end: 31 }),
        frameRate: 8,
        repeat: 0
      });
    }
    if (!anims.exists('dread_horseman_hurt')) {
      anims.create({
        key: 'dread_horseman_hurt',
        frames: anims.generateFrameNumbers(SPRITE_DREAD_HORSEMAN, { start: 35, end: 38 }),
        frameRate: 8,
        repeat: 0
      });
    }
  }

  public updateAI(_time: number, delta: number, ctx: KnightContext): void {
    if (this.isDefeated || !this.active) return;

    // C4-14-B03: Dynamic Depth Sorting theo trục Y chân đứng
    const targetDepth = Math.floor(this.y);
    if (this.depth !== targetDepth) {
      this.setDepth(targetDepth);
      if (this.footShadowGfx) {
        this.footShadowGfx.setDepth(targetDepth - 1);
      }
    }

    if (this.footShadowGfx) {
      this.footShadowGfx.setPosition(this.x, this.y - 2);
    }

    const isNight = ctx.timePhase === 'NIGHT';
    // V1.5 - BƯỚC V15-08: Khói đen mờ quanh kỵ sĩ và chiến mã ban đêm
    if (this.darkAuraGfx) {
      if (isNight && this.visible && !this.isDefeated) {
        this.darkAuraGfx.setPosition(this.x, this.y);
        this.darkAuraGfx.setDepth(targetDepth - 1);
        this.darkAuraGfx.setVisible(true);
        if (!this.isVulnerable) this.setTint(0x9988aa);
      } else {
        this.darkAuraGfx.setVisible(false);
        if (!this.isVulnerable) this.clearTint();
      }
    }

    if (this.chargeCooldown > 0) {
      this.chargeCooldown -= delta;
    }

    const distToPlayer = Phaser.Math.Distance.Between(this.x, this.y, ctx.playerX, ctx.playerY);

    if (distToPlayer <= 280) {
      PlayerState.getInstance().observeCreature('dread_horseman');
    }

    // Không tấn công người chơi nếu đang trong Safe Zone
    if (ctx.isPlayerInSafeZone || ctx.isPlayerHiding) {
      if (this.horseState === 'rear_prep' || this.horseState === 'charge') this.horseState = 'patrol';
      this.updatePatrol(isNight);
      return;
    }

    switch (this.horseState) {
      case 'patrol': {
        // V15-58B: Nghịch lý ánh sáng [F] - Khi vòng sáng BẬT: tăng +30% bán kính phát hiện (220 -> 286px, 55 -> 72px)
        const spotDist = ctx.timePhase === 'DAY' ? 60 : ctx.isLanternLit ? Math.round(220 * 1.3) : 220;
        const spotY = ctx.isLanternLit ? Math.round(55 * 1.3) : 55;
        const canSpot = ctx.playerX >= this.minX && ctx.playerX <= this.maxX &&
          distToPlayer <= spotDist && Math.abs(ctx.playerY - this.y) <= spotY;
        if (canSpot && this.chargeCooldown <= 0) {
          // Bắt đầu giương vó báo hiệu cú phóng
          this.horseState = 'rear_prep';
          this.stateTimer = 850;
          this.setVelocity(0, 0);
          this.patrolDir = ctx.playerX < this.x ? -1 : 1;
          this.setFlipX(this.patrolDir < 0);
          AudioManager.getInstance().playHorseCharge();
          this.play('dread_horseman_rear', true);
        } else {
          this.updatePatrol(isNight);
        }
        break;
      }

      case 'rear_prep': {
        this.stateTimer -= delta;
        if (this.stateTimer <= 0) {
          // Phóng nước đại càn quét thẳng hàng
          this.horseState = 'charge';
          this.stateTimer = 1100;
          this.hasHitPlayerInCurrentCharge = false;
          this.chargeVelX = this.patrolDir * 165;
          this.setVelocity(this.chargeVelX, 0);
          this.play('dread_horseman_charge', true);
        }
        break;
      }

      case 'charge': {
        this.stateTimer -= delta;
        this.setVelocity(this.chargeVelX, 0);
        const hBody = this.body as Phaser.Physics.Arcade.Body | undefined;
        const hitWall = Boolean(hBody && ((this.chargeVelX < 0 && hBody.blocked.left) || (this.chargeVelX > 0 && hBody.blocked.right)));
        if (this.stateTimer <= 0 || hitWall || this.x <= this.minX || this.x >= this.maxX) {
          // Kết thúc cú phóng, vào trạng thái khựng lại hồi sức
          // V1.5 - BƯỚC V15-08: Giảm 25% thời gian nghỉ giữa các đòn phóng ban đêm (2800ms -> 2100ms)
          this.horseState = 'cooldown';
          this.isVulnerable = true;
          this.stateTimer = isNight ? Math.round(1400 * 0.75) : 1400;
          this.chargeCooldown = isNight ? Math.round(2800 * 0.75) : 2800;
          this.setVelocity(0, 0);
          this.play('dread_horseman_idle', true);
        }
        break;
      }

      case 'cooldown': {
        this.stateTimer -= delta;
        if (this.stateTimer <= 0) {
          this.isVulnerable = false;
          this.horseState = 'patrol';
        }
        break;
      }

      case 'hurt': {
        this.stateTimer -= delta;
        if (this.stateTimer <= 0) {
          this.clearTint();
          this.horseState = 'patrol';
        }
        break;
      }
    }
  }

  private updatePatrol(isNight: boolean = false): void {
    const hBody = this.body as Phaser.Physics.Arcade.Body | undefined;
    if (this.x <= this.minX || (hBody && hBody.blocked.left)) {
      this.patrolDir = 1;
    } else if (this.x >= this.maxX || (hBody && hBody.blocked.right)) {
      this.patrolDir = -1;
    }
    // V1.5 - BƯỚC V15-08: Tăng tần suất và tốc độ tuần tra dọc các tuyến đường ban đêm (42 -> 62 px/s)
    const patrolSpeed = isNight ? 62 : 42;
    this.setVelocity(this.patrolDir * patrolSpeed, 0);
    this.setFlipX(this.patrolDir < 0);
    this.play('dread_horseman_trot', true);
  }

  public takeDamage(amount: number = 1, sourceX?: number, sourceY?: number): void {
    if (this.isDefeated || this.horseState === 'death') return;

    const finalDamage = this.isVulnerable ? amount * 2 : amount;
    this.hp -= finalDamage;

    AudioManager.getInstance().playArmorClank();
    this.setTint(0xff4444);
    this.horseState = 'hurt';
    this.stateTimer = 450;

    if (sourceX !== undefined && sourceY !== undefined) {
      const angle = Phaser.Math.Angle.Between(sourceX, sourceY, this.x, this.y);
      const kbMult = EquipmentSystem.getInstance().getKnockbackMultiplier();
      this.setVelocity(Math.cos(angle) * 120 * kbMult, Math.sin(angle) * 120 * kbMult);
    }

    if (this.hp <= 0) {
      this.defeatHorseman();
    } else {
      this.play('dread_horseman_hurt', true);
    }
  }

  private defeatHorseman(): void {
    this.isDefeated = true;
    this.horseState = 'death';
    this.setVelocity(0, 0);
    if (this.body) this.body.enable = false;
    this.footShadowGfx?.setVisible(false);
    this.darkAuraGfx?.setVisible(false);
    this.emit('defeated');
    this.clearTint();

    AudioManager.getInstance().playKnightDefeat();
    this.play('dread_horseman_hurt', true);

    PlayerState.getInstance().observeCreature('dread_horseman');
    PlayerState.getInstance().addItem('res_flint', 1);

    this.scene.events.emit('dread_horseman_defeated', {
      x: this.x,
      y: this.y,
      dropItemId: 'res_flint',
      dropCount: 1
    });

    this.scene.tweens.add({
      targets: this,
      alpha: 0,
      duration: 650,
      onComplete: () => this.destroy()
    });
  }

  public destroy(fromScene?: boolean): void {
    if (this.footShadowGfx) {
      this.footShadowGfx.destroy();
      this.footShadowGfx = null;
    }
    if (this.darkAuraGfx) {
      this.darkAuraGfx.destroy();
      this.darkAuraGfx = null;
    }
    super.destroy(fromScene);
  }
}

// =========================================================================
// 3. CHỈ HUY HIỆP SĨ TRÙM MŨ (HOODED KNIGHT BOSS)
// =========================================================================
export type HoodedKnightState = 'idle' | 'walk' | 'powerup' | 'attack' | 'stagger' | 'hurt' | 'death';

export class HoodedKnightBoss extends Phaser.Physics.Arcade.Sprite {
  public bossState: HoodedKnightState = 'idle';
  public readonly maxHp = BALANCE_CONFIG.enemies.hooded_knight.maxHp;
  public currentHp = this.maxHp;
  public isDefeated: boolean = false;
  public isVulnerable: boolean = false;
  public hasHitPlayerInCurrentAttack: boolean = false;
  public hasRecognizedCommander: boolean = false;

  private assistUsed = false;
  private slashPlayed = false;
  private assistSprite?: Phaser.GameObjects.Sprite;
  private assistTimer?: Phaser.Time.TimerEvent;
  private clearAssistDialogueListeners?: () => void;
  private clearDefeatDialogueListeners?: () => void;

  private stateTimer: number = 0;
  private attackCooldown: number = BALANCE_CONFIG.enemies.hooded_knight.cooldownMs;
  private spawnX: number;
  private spawnY: number;
  private navTracker: SteeringTracker;
  private footShadowGfx: Phaser.GameObjects.Graphics | null = null;
  private darkAuraGfx: Phaser.GameObjects.Graphics | null = null;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, SPRITE_HOODED_KNIGHT);
    this.spawnX = x;
    this.spawnY = y;
    this.navTracker = createSteeringTracker(x, y);

    scene.add.existing(this);
    scene.physics.add.existing(this);

    // V1.5-09: Căn chuẩn điểm neo chân origin(0.5, 1.0)
    this.setOrigin(0.5, 1.0);
    this.setDepth(Math.floor(y));

    const body = this.body as Phaser.Physics.Arcade.Body;
    if (body) {
      body.setSize(48, 46);
      body.setOffset(56, 114);
      body.setCollideWorldBounds(true);
    }

    this.footShadowGfx = scene.add.graphics();
    this.footShadowGfx.fillStyle(0x000000, 0.35);
    this.footShadowGfx.fillEllipse(0, 0, 52, 14);
    this.footShadowGfx.setDepth(this.depth - 1);

    // V1.5 - BƯỚC V15-08: Khói đen mờ tỏa ra quanh kiếm và giáp ban đêm
    this.darkAuraGfx = scene.add.graphics();
    this.drawDarkSmokeAura();
    this.darkAuraGfx.setVisible(false);

    this.initAnims();
    this.play('hooded_knight_idle', true);
  }

  private drawDarkSmokeAura(): void {
    if (!this.darkAuraGfx) return;
    this.darkAuraGfx.clear();
    this.darkAuraGfx.fillStyle(0x180924, 0.42);
    this.darkAuraGfx.fillCircle(0, -32, 38);
    this.darkAuraGfx.fillStyle(0x2d1240, 0.28);
    this.darkAuraGfx.fillCircle(12, -45, 26);
    this.darkAuraGfx.fillCircle(-12, -22, 30);
  }

  private initAnims(): void {
    const anims = this.scene.anims;
    if (!anims.exists('hooded_knight_idle')) {
      anims.create({
        key: 'hooded_knight_idle',
        frames: anims.generateFrameNumbers(SPRITE_HOODED_KNIGHT, { start: 0, end: 7 }),
        frameRate: 8,
        repeat: -1
      });
    }
    if (!anims.exists('hooded_knight_walk')) {
      anims.create({
        key: 'hooded_knight_walk',
        frames: anims.generateFrameNumbers(SPRITE_HOODED_KNIGHT, { start: 60, end: 69 }),
        frameRate: 11,
        repeat: -1
      });
    }
    if (!anims.exists('hooded_knight_kneel')) {
      anims.create({
        key: 'hooded_knight_kneel',
        frames: anims.generateFrameNumbers(SPRITE_HOODED_KNIGHT, { start: 45, end: 55 }),
        frameRate: 12,
        repeat: 0
      });
    }
    if (!anims.exists('hooded_knight_powerup')) {
      anims.create({
        key: 'hooded_knight_powerup',
        frames: anims.generateFrameNumbers(SPRITE_HOODED_KNIGHT, { start: 12, end: 25 }),
        duration: BALANCE_CONFIG.enemies.hooded_knight.windupMs,
        repeat: -1
      });
    }
    if (!anims.exists('hooded_knight_attack')) {
      anims.create({
        key: 'hooded_knight_attack',
        frames: anims.generateFrameNumbers(SPRITE_HOODED_KNIGHT, { start: 26, end: 42 }),
        duration: BALANCE_CONFIG.enemies.hooded_knight.swingMs,
        repeat: 0
      });
    }
    if (!anims.exists('hooded_knight_stagger')) {
      anims.create({
        key: 'hooded_knight_stagger',
        frames: anims.generateFrameNumbers(SPRITE_HOODED_KNIGHT, { start: 45, end: 55 }),
        frameRate: 8,
        repeat: -1
      });
    }
  }

  public updateAI(_time: number, delta: number, ctx: KnightContext): void {
    if (this.isDefeated || !this.active) return;

    // C4-14-B03: Dynamic Depth Sorting theo trục Y chân đứng
    const targetDepth = Math.floor(this.y);
    if (this.depth !== targetDepth) {
      this.setDepth(targetDepth);
      if (this.footShadowGfx) {
        this.footShadowGfx.setDepth(targetDepth - 1);
      }
    }

    if (this.footShadowGfx) {
      this.footShadowGfx.setPosition(this.x, this.y - 2);
    }

    const isNight = ctx.timePhase === 'NIGHT';
    // V1.5 - BƯỚC V15-08: Khói đen mờ quanh kiếm và giáp ban đêm
    if (this.darkAuraGfx) {
      if (isNight && this.visible && !this.isDefeated) {
        this.darkAuraGfx.setPosition(this.x, this.y);
        this.darkAuraGfx.setDepth(targetDepth - 1);
        this.darkAuraGfx.setVisible(true);
        if (!this.isVulnerable) this.setTint(0x9988aa);
      } else {
        this.darkAuraGfx.setVisible(false);
        if (!this.isVulnerable) this.clearTint();
      }
    }

    if (this.attackCooldown > 0) {
      this.attackCooldown -= delta;
    }

    const distToPlayer = Phaser.Math.Distance.Between(this.x, this.y, ctx.playerX, ctx.playerY);

    if (distToPlayer <= 320) {
      PlayerState.getInstance().observeCreature('hooded_knight');
    }

    // Tôn trọng Safe Zone tuyệt đối -> rút về bệ thờ gốc
    if (ctx.isPlayerInSafeZone || ctx.isPlayerHiding) {
      const distSpawn = Phaser.Math.Distance.Between(this.x, this.y, this.spawnX, this.spawnY);
      if (distSpawn > 18) {
        this.bossState = 'walk';
        steerAroundObstacles(this, this.navTracker, this.spawnX, this.spawnY, 44, delta);
        this.setFlipX(this.spawnX < this.x);
      } else {
        this.bossState = 'idle';
        this.setVelocity(0, 0);
      }
      this.playLocomotion();
      return;
    }

    // Không hành động khi màn hình hội thoại đang hoạt động
    const gameScene = this.scene as any;
    if (gameScene.dialogueSystem?.isActive) {
      this.setVelocity(0, 0);
      return;
    }

    // V14-P8-15B & V15-18: Kích hoạt Giai đoạn 2 của Thức Tỉnh Ký Ức và đối thoại khi chạm trán Hooded Knight Boss
    if (distToPlayer <= 220 && !this.hasRecognizedCommander) {
      this.hasRecognizedCommander = true;
      const ps = PlayerState.getInstance();
      if (ps.memoryAwakeningStage < 2) {
        ps.setMemoryAwakeningStage(2);
        this.scene.events.emit('memory_awakening_stage_changed', 2);
      }

      // Tên trùm khựng lại khi nhận thấy bộ giáp và đường kiếm quen thuộc (DEC-LOCK-07/09)
      this.bossState = 'stagger';
      this.stateTimer = 2200;
      this.attackCooldown = 2500;
      this.setVelocity(0, 0);
      this.anims.timeScale = 1;
      this.play('hooded_knight_stagger', true);

      this.scene.events.emit('hooded_knight_commander_recognition', {
        bossX: this.x,
        bossY: this.y,
        text: 'Bộ giáp ấy… thật quen thuộc. Vết chém chéo trên bao kiếm… Nhưng ngươi thực sự là ai?'
      });

      if (gameScene.dialogueSystem?.startDialogue) {
        gameScene.dialogueSystem.startDialogue('hooded_knight_encounter_intro');
      } else if (gameScene.uiScene?.showPopupMessage) {
        gameScene.uiScene.showPopupMessage('⚔️ Kỵ Sĩ Trùm Mũ khựng lại: “Bộ giáp ấy… thật quen thuộc. Nhưng ngươi thực sự là ai?”');
      }
      return;
    }

    this.setFlipX(ctx.playerX < this.x);
    if (!this.assistUsed && this.currentHp <= BALANCE_CONFIG.enemies.hooded_knight.vaelenAssistHp && distToPlayer <= 320) {
      if (this.callVaelen()) return;
    }

    switch (this.bossState) {
      case 'idle':
      case 'walk': {
        if (distToPlayer <= 220 && this.attackCooldown <= 0) {
          // Bắt đầu tụ năng lượng hắc ám (Powerup)
          this.bossState = 'powerup';
          this.anims.timeScale = 1;
          this.stateTimer = BALANCE_CONFIG.enemies.hooded_knight.windupMs;
          this.setVelocity(0, 0);
          AudioManager.getInstance().playKnightPowerup();
          this.play('hooded_knight_powerup', true);

          this.scene.events.emit('hooded_knight_powerup_start', {
            x: this.x,
            y: this.y,
            radius: 80
          });
        } else if (distToPlayer > 40 && distToPlayer <= 260) {
          const bossSpeed = isNight ? 78 : 62;
          steerAroundObstacles(this, this.navTracker, ctx.playerX, ctx.playerY, bossSpeed, delta);
          this.bossState = 'walk';
          this.playLocomotion();
        } else {
          const distSpawn = Phaser.Math.Distance.Between(this.x, this.y, this.spawnX, this.spawnY);
          if (distToPlayer > 280 && distSpawn > 20) {
            steerAroundObstacles(this, this.navTracker, this.spawnX, this.spawnY, 46, delta);
            this.bossState = 'walk';
            this.setFlipX(this.spawnX < this.x);
          } else {
            this.bossState = 'idle';
            this.setVelocity(0, 0);
          }
          this.playLocomotion();
        }
        break;
      }

      case 'powerup': {
        this.stateTimer -= delta;

        // Nếu người chơi áp sát rọi đèn lồng cực mạnh (<= 75px) hoặc ném đuốc, ngắt chiêu và Stagger
        if (ctx.isLanternLit && distToPlayer <= 75) {
          this.interruptPowerup();
          return;
        }

        if (this.stateTimer <= 0) {
          // Tụ chiêu hoàn tất -> Bung nhát chém cuồng nộ
          this.bossState = 'attack';
          this.hasHitPlayerInCurrentAttack = false;
          this.slashPlayed = false;
          this.stateTimer = BALANCE_CONFIG.enemies.hooded_knight.swingMs;
          this.setVelocity(0, 0);
          this.play('hooded_knight_attack', true);

          this.scene.events.emit('hooded_knight_attack_warning', {
            x: this.x,
            y: this.y,
            radius: 75
          });
        }
        break;
      }

      case 'attack': {
        if (!this.slashPlayed && this.isSlashActive()) {
          this.slashPlayed = true;
          AudioManager.getInstance().playKnightSwordSlash();
        }
        this.stateTimer -= delta;
        if (this.stateTimer <= 0) {
          this.bossState = 'idle';
          this.attackCooldown = isNight
            ? BALANCE_CONFIG.enemies.hooded_knight.nightCooldownMs
            : BALANCE_CONFIG.enemies.hooded_knight.cooldownMs;
          this.play('hooded_knight_idle', true);
        }
        break;
      }

      case 'stagger': {
        this.stateTimer -= delta;
        if (this.stateTimer <= 0) {
          this.isVulnerable = false;
          this.bossState = 'idle';
          this.attackCooldown = BALANCE_CONFIG.enemies.hooded_knight.staggerCooldownMs;
          this.play('hooded_knight_idle', true);
        }
        break;
      }

      case 'hurt': {
        this.stateTimer -= delta;
        if (this.stateTimer <= 0) {
          this.clearTint();
          this.bossState = 'idle';
        }
        break;
      }
    }
  }

  public interruptPowerup(): void {
    if (this.bossState !== 'powerup') return;

    this.bossState = 'stagger';
    this.isVulnerable = true;
    this.stateTimer = 2200;
    this.setVelocity(0, 0);

    AudioManager.getInstance().playArmorClank();
    this.setTint(0x88bbff);
    this.scene.time.delayedCall(300, () => {
      if (this.active) this.clearTint();
    });

    this.play('hooded_knight_stagger', true);

    this.scene.events.emit('hooded_knight_interrupted', {
      x: this.x,
      y: this.y
    });
  }

  private playLocomotion(): void {
    const speed = (this.body as Phaser.Physics.Arcade.Body | null)?.velocity.length() ?? 0;
    if (this.bossState === 'walk' && speed > 3) {
      this.play('hooded_knight_walk', true);
      this.anims.timeScale = Phaser.Math.Clamp(speed / 62, 0.8, 1.3);
    } else {
      this.anims.timeScale = 1;
      this.play('hooded_knight_idle', true);
    }
  }

  public isSlashActive(): boolean {
    const frame = Number(this.anims.currentFrame?.textureFrame);
    if (this.bossState !== 'attack' || frame < 31 || frame > 38) return false;
    return Number.isFinite(frame);
  }

  private callVaelen(): boolean {
    const scene = this.scene;
    const gameScene = scene as import('../scenes/GameScene').GameScene;
    const dialogueKey = 'hooded_knight_vaelen_assist';
    if (!gameScene.dialogueSystem || !scene.textures.exists(SPRITE_CAMPFIRE_KNIGHT_IDLE)) return false;
    const place = SafeSpawnResolver.findNearestSafePosition(scene, this.x - 52, this.y + 16, 48);
    if (!place) return false;

    const ally = scene.add.sprite(place.x, place.y, SPRITE_CAMPFIRE_KNIGHT_IDLE);
    ally.setName('vaelen_encounter_ally').setOrigin(0.5, 1).setDepth(Math.floor(place.y));
    ally.setFlipX(place.x > this.x);
    if (scene.anims.exists('anim_campfire_knight_idle')) ally.play('anim_campfire_knight_idle');
    this.assistSprite = ally;
    gameScene.dialogueSystem.startDialogue(dialogueKey);
    if (gameScene.dialogueSystem.activeDialogueKey !== dialogueKey) {
      this.clearVaelen();
      return false;
    }

    this.assistUsed = true;
    this.bossState = 'stagger';
    this.stateTimer = BALANCE_CONFIG.enemies.hooded_knight.vaelenOpeningMs;
    this.isVulnerable = true;
    this.setVelocity(0, 0);
    this.anims.timeScale = 1;
    this.play('hooded_knight_stagger', true);

    const onDialogueEnded = (payload?: { dialogueKey?: string }) => {
      if (payload?.dialogueKey !== dialogueKey) return;
      this.clearAssistDialogueListeners?.();
      AudioManager.getInstance().playKnightSwordSlash();
      scene.tweens.add({
        targets: ally, x: Phaser.Math.Linear(place.x, this.x, 0.58), duration: 220, ease: 'Cubic.Out'
      });
      this.assistTimer = scene.time.delayedCall(BALANCE_CONFIG.enemies.hooded_knight.vaelenOpeningMs, () => {
        scene.tweens.add({
          targets: ally, x: place.x, alpha: 0, duration: 360,
          onComplete: () => this.clearVaelen()
        });
      });
    };
    this.clearAssistDialogueListeners = () => {
      scene.events.off('dialogue_completed', onDialogueEnded);
      scene.events.off('dialogue_cancelled', onDialogueEnded);
      this.clearAssistDialogueListeners = undefined;
    };
    scene.events.on('dialogue_completed', onDialogueEnded);
    scene.events.on('dialogue_cancelled', onDialogueEnded);
    scene.events.emit('hooded_knight_vaelen_assist');
    return true;
  }

  private clearVaelen(): void {
    this.clearAssistDialogueListeners?.();
    this.assistTimer?.remove(false);
    this.assistTimer = undefined;
    if (this.assistSprite) this.scene?.tweens.killTweensOf(this.assistSprite);
    this.assistSprite?.destroy();
    this.assistSprite = undefined;
  }
  public takeDamage(amount: number = 1): void {
    if (!this.active || this.isDefeated || this.bossState === 'death' || !Number.isFinite(amount) || amount <= 0) return;

    // Nếu đang tụ chiêu, nhận đòn sẽ bị gián đoạn và stagger
    if (this.bossState === 'powerup') {
      this.interruptPowerup();
    }

    const effectiveDamage = this.isVulnerable ? amount * 2 : amount;
    this.currentHp = Math.max(0, this.currentHp - effectiveDamage);

    AudioManager.getInstance().playArmorClank();
    this.setTint(0xff3333);

    // A landed hit cannot restart the committed swing or cut short an opening.
    if (this.bossState === 'idle' || this.bossState === 'walk') {
      this.bossState = 'hurt';
      this.stateTimer = 180;
      this.setVelocity(0, 0);
      this.play('hooded_knight_stagger', true);
    }

    this.scene.time.delayedCall(200, () => {
      if (this.active && this.bossState !== 'stagger') this.clearTint();
    });

    if (this.currentHp <= 0) {
      this.defeatBoss();
    }
  }

  private defeatBoss(): void {
    if (!this.active || this.isDefeated || this.currentHp > 0) return;
    this.isDefeated = true;
    this.bossState = 'death';
    this.clearVaelen();
    this.setVelocity(0, 0);
    this.clearTint();

    AudioManager.getInstance().playKnightDefeat();
    this.anims.timeScale = 1;
    this.play('hooded_knight_kneel', true);

    const ps = PlayerState.getInstance();
    ps.observeCreature('hooded_knight');
    // Rơi vật phẩm nhiệm vụ cốt truyện: Huy Hiệu Hiệp Sĩ Tha Hóa
    if (ps.getItemCount('quest_corrupted_crest') <= 0) {
      ps.addItem('quest_corrupted_crest', 1);
    }
    ps.setFlag('boss_hooded_knight_defeated');

    const gameScene = this.scene as any;
    const defeatDialogue = 'hooded_knight_encounter_defeat';
    gameScene.dialogueSystem?.startDialogue(defeatDialogue);

    this.scene.events.emit('hooded_knight_defeated', {
      x: this.x,
      y: this.y,
      dropItemId: 'quest_corrupted_crest',
      dropCount: 1
    });

    let didTriggerFadeOut = false;
    const triggerFadeOut = () => {
      if (didTriggerFadeOut || !this.active) return;
      didTriggerFadeOut = true;
      this.scene.tweens.add({
        targets: this,
        alpha: 0,
        duration: 900,
        onComplete: () => this.destroy()
      });
    };

    if (gameScene.dialogueSystem?.activeDialogueKey === defeatDialogue) {
      const events = this.scene.events;
      const onDialogueEnded = (payload?: { dialogueKey?: string; onCompleteFlag?: string }) => {
        if (payload?.dialogueKey !== defeatDialogue && payload?.onCompleteFlag !== 'boss_hooded_knight_defeated') return;
        this.clearDefeatDialogueListeners?.();
        triggerFadeOut();
      };
      this.clearDefeatDialogueListeners = () => {
        events.off('dialogue_completed', onDialogueEnded);
        events.off('dialogue_cancelled', onDialogueEnded);
        this.clearDefeatDialogueListeners = undefined;
      };
      events.on('dialogue_completed', onDialogueEnded);
      events.on('dialogue_cancelled', onDialogueEnded);
    } else {
      this.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
        triggerFadeOut();
      });
      this.scene.time.delayedCall(1200, triggerFadeOut);
    }
  }

  public destroy(fromScene?: boolean): void {
    this.clearDefeatDialogueListeners?.();
    this.clearVaelen();
    if (this.footShadowGfx) {
      this.footShadowGfx.destroy();
      this.footShadowGfx = null;
    }
    if (this.darkAuraGfx) {
      this.darkAuraGfx.destroy();
      this.darkAuraGfx = null;
    }
    super.destroy(fromScene);
  }
}
