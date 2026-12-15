/**
 * HOLLOW WOODS V1.4 — BƯỚC V14-P8-10 / BƯỚC V14-P8-14A
 * THỰC THỂ NHÓM HIỆP SĨ TÀ ÁC (EVIL KNIGHTS FACTION ENTITIES)
 * 
 * QUY TẮC TÁCH BẠCH TÀI NGUYÊN (ASSET ISOLATION CONTRACT — V14-P8-14A):
 * - Toàn bộ các thực thể thuộc phe Hiệp Sĩ Tà Ác trong rừng (FallenKnightEntity, DreadHorsemanEntity, HoodedKnightBoss)
 *   tuyệt đối CHỈ sử dụng bộ tài nguyên bóng tối/kẻ thù tha hóa (assets/characters/enemies/ và assets/characters/bosses/):
 *     + Fallen Knight: Maxime Nourry's vanishing knight
 *     + Mordric Guard: Jahnu's Knight Hero
 *     + Crimson Knight: teamgriffin's Fantasy Pixel Art Asset Pack (Owner-provided Assets.zip)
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
  SPRITE_CRIMSON_KNIGHT,
  SPRITE_DREAD_HORSEMAN,
  SPRITE_HOODED_KNIGHT,
  MORDRIC_REST_FRAME,
  SPRITE_CAMPFIRE_KNIGHT_IDLE,
  SPRITE_VAELEN_ASSIST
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
  ALLOWED_SPRITES: [SPRITE_FALLEN_KNIGHT, SPRITE_MORDRIC_GUARD, SPRITE_LOREON_SENTRY, SPRITE_CRIMSON_KNIGHT, SPRITE_DREAD_HORSEMAN, SPRITE_HOODED_KNIGHT] as const,
  PROHIBITED_NPC_ASSETS: [
    'campfire_knight_pray_sheet',
    'campfire_knight_idle_sheet',
    SPRITE_VAELEN_ASSIST,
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
  isPlayerAttacking?: boolean;
  canStartCommanderAttack?: boolean;
  deployCommanderReinforcements?: () => boolean;
  findCommanderEscort?: (x: number, y: number) => CommanderEscort | undefined;
  canRideAt?: (x: number, y: number) => boolean;
  tryStartMordricAttack?: (knight: FallenKnightEntity | DreadHorsemanEntity) => boolean;
}

const MORDRIC_FOOT_SPRITES = {
  white: SPRITE_LOREON_SENTRY,
  red: SPRITE_CRIMSON_KNIGHT,
  guard: SPRITE_MORDRIC_GUARD
} as const;

type MordricFootRole = keyof typeof MORDRIC_FOOT_SPRITES;
const MORDRIC_ARMOR_DAMAGE_FACTOR = 0.85;
const MORDRIC_HEAVY_HIT_THRESHOLD = 32;
const CRIMSON_KNIGHT = BALANCE_CONFIG.enemies.mordric_knights.red;

// =========================================================================
// 1. HIỆP SĨ SA NGÃ (FALLEN KNIGHT)
// =========================================================================
export type FallenKnightState = 'pray' | 'idle' | 'chase' | 'telegraph' | 'attack' | 'sidestep' | 'vulnerable' | 'return' | 'hurt' | 'death';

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
  public readonly guardsCommander: boolean;
  private readonly animationPrefix: string;
  private readonly tactics?: (typeof BALANCE_CONFIG.enemies.mordric_knights)[MordricFootRole];
  private aimAngle = 0;
  private sidestepCooldown = 0;
  private stateTimer: number = 0;
  private attackCooldown: number = 0;
  private footShadowGfx: Phaser.GameObjects.Graphics | null = null;
  private darkAuraGfx: Phaser.GameObjects.Graphics | null = null;

  constructor(
    scene: Phaser.Scene, x: number, y: number,
    public readonly mordricRole?: MordricFootRole,
    private readonly flankSide: -1 | 1 = 1,
    courtEscort = false,
    private readonly patrolRadius = 280
  ) {
    super(scene, x, y, mordricRole ? MORDRIC_FOOT_SPRITES[mordricRole] : SPRITE_FALLEN_KNIGHT);
    this.guardsCommander = mordricRole === 'guard' || courtEscort;
    this.animationPrefix = this.texture.key.replace(/_sheet$/, '');
    this.tactics = mordricRole ? BALANCE_CONFIG.enemies.mordric_knights[mordricRole] : undefined;
    this.maxHp = this.guardsCommander
      ? BALANCE_CONFIG.enemies.mordric_knights.guard.maxHp
      : this.tactics?.maxHp ?? BALANCE_CONFIG.enemies.fallen_knight.maxHp;
    this.hp = this.maxHp;
    this.spawnX = x;
    this.spawnY = y;
    this.navTracker = createSteeringTracker(x, y);

    scene.add.existing(this);
    scene.physics.add.existing(this);

    // V1.5-09: Căn chuẩn điểm neo chân origin(0.5, 1.0) & đồng bộ kích thước cơ thể theo Meliodas (~45px)
    const visualScale = this.mordricRole === 'guard'
      ? 1.42
      : this.mordricRole === 'white'
        ? 1.52
        : this.mordricRole === 'red'
          ? 0.96
          : 1.12;
    this.setOrigin(0.5, 1.0);
    this.setScale(visualScale);
    this.setDepth(Math.floor(y));

    const body = this.body as Phaser.Physics.Arcade.Body;
    if (body) {
      const bw = 24 / visualScale;
      const bh = 28 / visualScale;
      body.setSize(bw, bh);
      body.setOffset((this.width - bw) / 2, this.height - bh);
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
    const clips = this.mordricRole === 'red' ? [
      ['idle', 0, 3, 6, -1], ['run', 8, 15, 15, -1],
      ['windup', 16, 19, 4000 / CRIMSON_KNIGHT.windupMs, 0],
      ['attack', 20, 22, 3000 / CRIMSON_KNIGHT.swingMs, 0],
      ['pray', 0, 3, 5, -1], ['hurt', 3, 3, 5, 0], ['death', 3, 3, 3, 0]
    ] as const : [
      ['idle', 0, 3, 6, -1], ['run', 8, this.mordricRole === 'white' ? 13 : 15, 10, -1],
      ['attack', 16, 21, this.tactics ? 16 : 12, 0],
      ['pray', 24, 27, 4, -1], ['hurt', 32, 34, 8, 0],
      ['death', 40, this.mordricRole ? 44 : 47, this.guardsCommander ? 8 : 11, 0]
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
        if (!this.isVulnerable && this.knightState !== 'telegraph' && this.knightState !== 'hurt') this.setTint(0x9988aa);
      } else {
        this.darkAuraGfx.setVisible(false);
        if (!this.isVulnerable && this.knightState !== 'telegraph' && this.knightState !== 'hurt') this.clearTint();
      }
    }

    this.attackCooldown = Math.max(0, this.attackCooldown - delta);
    this.sidestepCooldown = Math.max(0, this.sidestepCooldown - delta);

    const distToPlayer = Phaser.Math.Distance.Between(this.x, this.y, ctx.playerX, ctx.playerY);

    const distToSpawn = Math.hypot(this.x - this.spawnX, this.y - this.spawnY);
    const targetDistFromPost = Math.hypot(ctx.playerX - this.spawnX, ctx.playerY - this.spawnY);
    const holdsPost = !this.mordricRole && ctx.timePhase === 'DAY' && !this.provoked;
    const outsidePatrol = !this.guardsCommander && (distToSpawn > this.patrolRadius || targetDistFromPost > this.patrolRadius);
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
        const baseDetect = this.tactics ? 184 : holdsPost ? 48 : isNight ? 180 : 130;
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
        const isCrimson = this.mordricRole === 'red';
        const strikeRange = isCrimson ? 47 : this.tactics ? 43 : 36;
        const targetAngle = Math.atan2(ctx.playerY - this.y, ctx.playerX - this.x);
        if (distToPlayer > 300) {
          this.knightState = 'return';
        } else if (this.tactics && ctx.isPlayerAttacking && distToPlayer < (isCrimson ? 68 : 59) &&
          this.sidestepCooldown === 0 && this.trySidestep(targetAngle, isCrimson)) {
          break;
        } else if (distToPlayer <= strikeRange && this.attackCooldown === 0 &&
          (!this.tactics || ctx.tryStartMordricAttack?.(this))) {
          this.aimAngle = targetAngle;
          this.knightState = 'telegraph';
          this.stateTimer = this.tactics?.windupMs ?? 260;
          this.setVelocity(0, 0);
          this.setTint(0xffaa44);
          this.play(this.animationPrefix + (isCrimson ? '_windup' : '_idle'), true);
        } else if (this.tactics && distToPlayer <= strikeRange) {
          // Make room for the committed attacker while staying close enough to take the next turn.
          const flankAngle = targetAngle + this.flankSide * Math.PI * 0.58;
          this.setVelocity(Math.cos(flankAngle) * 46, Math.sin(flankAngle) * 46);
          this.play(this.animationPrefix + '_run', true);
        } else {
          steerAroundObstacles(this, this.navTracker, ctx.playerX, ctx.playerY, this.tactics?.chaseSpeed ?? 68, delta);
          this.play(this.animationPrefix + '_run', true);
        }
        break;
      }

      case 'sidestep': {
        this.stateTimer -= delta;
        if (this.stateTimer <= 0) this.knightState = 'chase';
        break;
      }

      case 'telegraph': {
        const isCrimson = this.mordricRole === 'red';
        if (isCrimson && this.stateTimer > CRIMSON_KNIGHT.windupMs - CRIMSON_KNIGHT.trackingMs) {
          const targetAngle = Math.atan2(ctx.playerY - this.y, ctx.playerX - this.x);
          this.aimAngle = Phaser.Math.Angle.RotateTo(this.aimAngle, targetAngle, delta * 0.006);
          this.setFlipX(Math.cos(this.aimAngle) < 0);
        }
        this.stateTimer -= delta;
        if (this.stateTimer <= 0) {
          this.clearTint();
          this.knightState = 'attack';
          this.hasHitPlayerInCurrentAttack = false;
          this.stateTimer = isCrimson ? CRIMSON_KNIGHT.swingMs : this.tactics ? 375 : 580;
          if (isCrimson) {
            this.setVelocity(Math.cos(this.aimAngle) * CRIMSON_KNIGHT.lungeSpeed,
              Math.sin(this.aimAngle) * CRIMSON_KNIGHT.lungeSpeed);
          } else {
            this.setVelocity(0, 0);
          }
          AudioManager.getInstance().playKnightSwordSlash();
          this.play(this.animationPrefix + '_attack', true);
        }
        break;
      }

      case 'attack': {
        this.stateTimer -= delta;
        if (this.mordricRole === 'red' && this.stateTimer <= CRIMSON_KNIGHT.swingMs / 2) this.setVelocity(0, 0);
        if (this.stateTimer <= 0) {
          // Vào trạng thái thở dốc sơ hở (vulnerable)
          // V1.5 - BƯỚC V15-08: Giảm 25% thời gian nghỉ giữa các đòn vung kiếm ban đêm (1800ms -> 1350ms)
          this.knightState = 'vulnerable';
          this.isVulnerable = true;
          this.stateTimer = this.tactics?.recoveryMs ?? (isNight ? 675 : 900);
          this.attackCooldown = this.tactics?.cooldownMs ?? (isNight ? 1350 : 1800);
          this.setVelocity(0, 0);
          this.play(this.animationPrefix + '_idle', true);
        }
        break;
      }

      case 'vulnerable': {
        this.stateTimer -= delta;
        if (this.stateTimer <= 0) {
          this.isVulnerable = false;
          this.clearTint();
          this.knightState = 'chase';
        }
        break;
      }

      case 'hurt': {
        this.stateTimer -= delta;
        if (this.body) {
          this.setVelocity(this.body.velocity.x * 0.85, this.body.velocity.y * 0.85);
        }
        if (this.stateTimer <= 0) {
          this.clearTint();
          this.setVelocity(0, 0);
          this.knightState = 'chase';
        }
        break;
      }
    }
  }

  private trySidestep(targetAngle: number, isCrimson: boolean): boolean {
    const offset = this.flankSide * Math.PI * 0.63;
    let angle = targetAngle + offset;
    if (isCrimson && this.isSidestepBlocked(angle)) {
      angle = targetAngle - offset;
      if (this.isSidestepBlocked(angle)) return false;
    }
    this.knightState = 'sidestep';
    this.stateTimer = isCrimson ? 200 : 235;
    this.sidestepCooldown = isCrimson ? 1600 : 2500;
    const speed = isCrimson ? 156 : 122;
    this.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
    this.play(this.animationPrefix + '_run', true);
    return true;
  }

  private isSidestepBlocked(angle: number): boolean {
    return SafeSpawnResolver.isPositionBlocked(this.scene, this.x + Math.cos(angle) * 31,
      this.y + Math.sin(angle) * 31, 7);
  }

  public get strikeDamage(): { hp: number; composure: number } {
    return {
      hp: this.tactics?.hpDamage ?? BALANCE_CONFIG.enemies.fallen_knight.contactHpDamage,
      composure: this.tactics?.composureDamage ?? BALANCE_CONFIG.enemies.fallen_knight.contactComposureDamage
    };
  }

  public get isAttackCommitted(): boolean {
    return this.knightState === 'telegraph' || this.knightState === 'attack';
  }

  public canStrike(x: number, y: number): boolean {
    if (!this.active || this.isDefeated || this.knightState !== 'attack' || this.hasHitPlayerInCurrentAttack) return false;
    const dx = x - this.x;
    const dy = y - this.y;
    const distance = Math.hypot(dx, dy);
    if (!this.tactics) return distance <= 36;
    const frameIndex = this.anims.currentFrame?.index ?? 0;
    const forward = dx * Math.cos(this.aimAngle) + dy * Math.sin(this.aimAngle);
    if (this.mordricRole === 'red') {
      return frameIndex >= 1 && frameIndex <= 2 && distance <= 50 && (distance <= 10 || forward >= distance * 0.55);
    }
    return frameIndex >= 3 && frameIndex <= 5 && distance <= 45 && (distance <= 10 || forward >= distance * 0.40);
  }

  public stagger(duration: number): void {
    if (!this.tactics || this.isDefeated) return;
    this.knightState = 'vulnerable';
    this.isVulnerable = true;
    this.attackCooldown = Math.max(this.attackCooldown, duration);
    this.stateTimer = duration;
    this.setVelocity(0, 0);
    this.setTint(0xaaccff);
    this.play(this.animationPrefix + '_idle', true);
  }

  public takeDamage(amount: number = 1, sourceX?: number, sourceY?: number): void {
    if (this.isDefeated || this.knightState === 'death' || amount <= 0) return;
    this.provoked = true;

    const armor = this.mordricRole === 'red' ? CRIMSON_KNIGHT.armorFactor : this.tactics ? MORDRIC_ARMOR_DAMAGE_FACTOR : 1;
    this.hp = Math.max(0, this.hp - (this.isVulnerable ? amount * 2 : Math.max(1, Math.round(amount * armor))));
    AudioManager.getInstance().playArmorClank();
    if (this.hp === 0) {
      this.defeatKnight();
      return;
    }
    if (this.tactics && (this.isVulnerable || (this.isAttackCommitted && amount < MORDRIC_HEAVY_HIT_THRESHOLD))) return;

    this.setTint(0xff4444);
    this.knightState = 'hurt';
    this.stateTimer = this.tactics ? 250 : 400;

    if (sourceX !== undefined && sourceY !== undefined) {
      const angle = Phaser.Math.Angle.Between(sourceX, sourceY, this.x, this.y);
      const kbMult = EquipmentSystem.getInstance().getKnockbackMultiplier();
      this.setVelocity(Math.cos(angle) * 110 * kbMult, Math.sin(angle) * 110 * kbMult);
    }

    this.play(this.animationPrefix + '_hurt', true);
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
      role: this.mordricRole,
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
  public hp: number;
  public readonly maxHp: number;
  public isDefeated: boolean = false;
  public isVulnerable: boolean = false;
  public hasHitPlayerInCurrentCharge: boolean = false;

  private minX: number;
  private maxX: number;
  private patrolDir: number = 1;
  private stateTimer: number = 0;
  private chargeCooldown: number = 0;
  private chargeAngle = 0;
  private chargeTravel = 0;
  private engaged = false;
  private nextLaneSearch = 0;
  private lane?: { x: number; y: number };
  private readonly chargeDirection = new Phaser.Math.Vector2(1, 0);
  private readonly chargeWarning: Phaser.GameObjects.Graphics;
  private readonly route = new Phaser.Geom.Line();
  private readonly obstacleBounds = new Phaser.Geom.Rectangle();
  private footShadowGfx: Phaser.GameObjects.Graphics | null = null;
  private darkAuraGfx: Phaser.GameObjects.Graphics | null = null;

  private readonly tactics?: typeof BALANCE_CONFIG.enemies.mordric_knights.mounted;
  private readonly navTracker: SteeringTracker;

  constructor(
    scene: Phaser.Scene, x: number, private readonly postY: number, patrolRange = 200,
    public readonly isMordricRider = false, private readonly laneSide: -1 | 1 = 1,
    public readonly guardsCommander = false,
    private readonly obstacles?: Phaser.Physics.Arcade.StaticGroup
  ) {
    super(scene, x, postY, SPRITE_DREAD_HORSEMAN);
    this.tactics = isMordricRider ? BALANCE_CONFIG.enemies.mordric_knights.mounted : undefined;
    this.maxHp = this.guardsCommander
      ? BALANCE_CONFIG.enemies.mordric_knights.guard.maxHp
      : this.tactics?.maxHp ?? BALANCE_CONFIG.enemies.dread_horseman.maxHp;
    this.hp = this.maxHp;
    this.navTracker = createSteeringTracker(x, postY);
    this.minX = x - patrolRange;
    this.maxX = x + patrolRange;
    this.chargeWarning = scene.add.graphics().setDepth(-38).setVisible(false);

    scene.add.existing(this);
    scene.physics.add.existing(this);

    // V1.5-09: Căn chuẩn điểm neo chân origin(0.5, 1.0) & đồng bộ kích thước kỵ binh cưỡi ngựa (~55px)
    const horseScale = 1.35;
    this.setOrigin(0.5, 1.0);
    this.setScale(horseScale);
    this.setDepth(Math.floor(postY));

    const body = this.body as Phaser.Physics.Arcade.Body;
    if (body) {
      const bw = 42 / horseScale;
      const bh = 28 / horseScale;
      body.setSize(bw, bh);
      body.setOffset((this.width - bw) / 2, this.height - bh);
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
        if (!this.isVulnerable && this.horseState !== 'rear_prep' && this.horseState !== 'hurt') this.setTint(0x9988aa);
      } else {
        this.darkAuraGfx.setVisible(false);
        if (!this.isVulnerable && this.horseState !== 'rear_prep' && this.horseState !== 'hurt') this.clearTint();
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
      this.horseState = 'patrol';
      this.isVulnerable = false;
      this.engaged = false;
      this.lane = undefined;
      this.chargeWarning.setVisible(false);
      this.updatePatrol(isNight, delta);
      return;
    }

    switch (this.horseState) {
      case 'patrol': {
        this.hunt(ctx, delta, distToPlayer, isNight);
        break;
      }

      case 'rear_prep': {
        if (this.stateTimer > this.windupMs - 160) this.trackChargeTarget(ctx);
        this.stateTimer -= delta;
        if (this.stateTimer > 0) break;

        const endX = this.x + this.chargeDirection.x * this.chargeTravel;
        const endY = this.y + this.chargeDirection.y * this.chargeTravel;
        this.chargeWarning.setVisible(false);
        if (!this.rideRouteOpen(this.x, this.y, endX, endY, ctx.canRideAt)) {
          this.horseState = 'patrol';
          this.chargeCooldown = 260;
          this.nextLaneSearch = 0;
          this.clearTint();
          break;
        }

        this.horseState = 'charge';
        this.stateTimer = this.chargeTravel * 1000 / this.chargeSpeed;
        this.hasHitPlayerInCurrentCharge = false;
        this.clearTint();
        this.setVelocity(this.chargeDirection.x * this.chargeSpeed, this.chargeDirection.y * this.chargeSpeed);
        this.play('dread_horseman_charge', true);
        break;
      }

      case 'charge': {
        this.stateTimer -= delta;
        const direction = this.chargeDirection;
        const body = this.body as Phaser.Physics.Arcade.Body;
        const hitWall = (direction.x < 0 && body.blocked.left) || (direction.x > 0 && body.blocked.right) ||
          (direction.y < -0.1 && body.blocked.up) || (direction.y > 0.1 && body.blocked.down);
        if (this.stateTimer <= 0 || hitWall) {
          this.recover(
            this.tactics?.recoveryMs ?? (isNight ? 1050 : 1400),
            this.tactics?.cooldownMs ?? (isNight ? 2100 : 2800)
          );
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

  private get windupMs(): number {
    return this.tactics?.windupMs ?? 850;
  }

  private get chargeSpeed(): number {
    return this.tactics?.chargeSpeed ?? 165;
  }

  private hunt(ctx: KnightContext, delta: number, distance: number, isNight: boolean): void {
    const detected = this.tactics ? distance <= 232 : distance <= (ctx.timePhase === 'DAY' ? 60 : ctx.isLanternLit ? 286 : 220) &&
      Math.abs(ctx.playerY - this.y) <= (ctx.isLanternLit ? 72 : 55);
    if (!this.inPatrolArea(ctx.playerX, ctx.playerY) || distance > 260 || (!detected && !this.engaged)) {
      this.engaged = false;
      this.lane = undefined;
      this.nextLaneSearch = 0;
      this.updatePatrol(isNight, delta);
      return;
    }
    this.engaged = true;

    if (this.scene.time.now >= this.nextLaneSearch) {
      this.nextLaneSearch = this.scene.time.now + 140;
      const angle = Math.atan2(ctx.playerY - this.y, ctx.playerX - this.x);
      const travel = this.chargeCooldown <= 0 && distance >= 44 && distance <= 151
        ? this.findChargeTravel(angle, distance, ctx.canRideAt) : 0;
      if (travel > 0 && (!this.tactics || ctx.tryStartMordricAttack?.(this))) {
        this.horseState = 'rear_prep';
        this.stateTimer = this.windupMs;
        this.setVelocity(0, 0);
        this.setChargeAim(angle, travel);
        this.setTint(0xffaa44);
        AudioManager.getInstance().playHorseCharge();
        this.play('dread_horseman_rear', true);
        return;
      }
      this.lane = this.findRunUp(ctx);
    }

    const lane = this.lane;
    if (!lane || Math.hypot(lane.x - this.x, lane.y - this.y) < 9) {
      this.setVelocity(0, 0);
      this.setFlipX(ctx.playerX < this.x);
      this.play('dread_horseman_idle', true);
      return;
    }
    steerAroundObstacles(this, this.navTracker, lane.x, lane.y, this.tactics ? 105 : 84, delta);
    if (Math.abs(this.body?.velocity.x ?? 0) > 3) this.setFlipX((this.body?.velocity.x ?? 0) < 0);
    this.play('dread_horseman_trot', true);
  }

  private findRunUp(ctx: KnightContext): { x: number; y: number } | undefined {
    let lane: { x: number; y: number } | undefined;
    let bestScore = Infinity;
    for (const side of [this.laneSide, -this.laneSide]) {
      for (const rowOffset of [0, 72, -72]) {
        const x = Phaser.Math.Clamp(ctx.playerX + side * 100, this.minX + 15, this.maxX - 15);
        const y = Phaser.Math.Clamp(ctx.playerY + rowOffset, this.postY - 116, this.postY + 116);
        const horizontal = Math.abs(ctx.playerX - x);
        if (horizontal < 48 || horizontal < Math.abs(ctx.playerY - y) * 0.65) continue;
        if (!this.rideRouteOpen(x, y, ctx.playerX, ctx.playerY, ctx.canRideAt)) continue;
        const score = Math.hypot(x - this.x, y - this.y) + (side === this.laneSide ? 0 : 14);
        if (score < bestScore) {
          lane = { x, y };
          bestScore = score;
        }
      }
    }

    if (lane) return lane;
    // If terrain splits the lane, move towards open ground and check again from there.
    const x = Phaser.Math.Clamp(ctx.playerX, this.minX + 16, this.maxX - 16);
    const y = Phaser.Math.Clamp(ctx.playerY, this.postY - 100, this.postY + 100);
    return ctx.canRideAt?.(x, y) === false ? undefined : { x, y };
  }

  private findChargeTravel(angle: number, distance: number, canRideAt?: KnightContext['canRideAt']): number {
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    if (Math.abs(dx) < 0.52) return 0;

    const maxTravel = this.chargeSpeed * (this.tactics?.chargeMs ?? 1100) / 1000;
    const towardTarget = Math.min(distance, maxTravel);
    if (!this.rideRouteOpen(this.x, this.y, this.x + dx * towardTarget, this.y + dy * towardTarget, canRideAt)) return 0;

    const followThrough = Math.min(distance + 24, maxTravel);
    return this.rideRouteOpen(this.x, this.y, this.x + dx * followThrough, this.y + dy * followThrough, canRideAt)
      ? followThrough : towardTarget;
  }

  private trackChargeTarget(ctx: KnightContext): void {
    const dx = ctx.playerX - this.x;
    const dy = ctx.playerY - this.y;
    if (dx * this.chargeDirection.x <= 0) return;
    const angle = Math.atan2(dy, dx);
    const travel = this.findChargeTravel(angle, Math.hypot(dx, dy), ctx.canRideAt);
    if (travel > 0) this.setChargeAim(angle, travel);
  }

  private setChargeAim(angle: number, travel: number): void {
    if (Math.abs(angle - this.chargeAngle) < 0.015 && Math.abs(travel - this.chargeTravel) < 2 &&
        this.chargeWarning.visible) return;
    this.chargeAngle = angle;
    this.chargeTravel = travel;
    const direction = this.chargeDirection.set(Math.cos(angle), Math.sin(angle));
    this.setFlipX(direction.x < 0);

    const tipX = this.x + direction.x * (travel + 17);
    const tipY = this.y + direction.y * (travel + 17);
    const sideX = -direction.y * 22;
    const sideY = direction.x * 22;
    const warning = this.chargeWarning;
    warning.clear().setVisible(true);
    warning.fillStyle(0xb56c26, 0.27).lineStyle(2, 0xf9bd73, 0.82).beginPath();
    warning.moveTo(this.x + sideX, this.y + sideY);
    warning.lineTo(tipX + sideX, tipY + sideY);
    warning.lineTo(tipX - sideX, tipY - sideY);
    warning.lineTo(this.x - sideX, this.y - sideY);
    warning.closePath().fillPath().strokePath();
  }

  private inPatrolArea(x: number, y: number): boolean {
    return x >= this.minX && x <= this.maxX && Math.abs(y - this.postY) <= 130;
  }

  private rideRouteOpen(x: number, y: number, endX: number, endY: number, canRideAt?: KnightContext['canRideAt']): boolean {
    if (!this.inPatrolArea(endX, endY) || canRideAt?.(x, y) === false || canRideAt?.(endX, endY) === false ||
        canRideAt?.((x + endX) / 2, (y + endY) / 2) === false) return false;

    const body = this.body as Phaser.Physics.Arcade.Body;
    const halfWidth = body.halfWidth - 0.5;
    const halfHeight = body.halfHeight - 0.5;
    this.route.setTo(x, y - body.halfHeight, endX, endY - body.halfHeight);
    for (const obstacle of this.obstacles?.getChildren() ?? []) {
      const collider = (obstacle as Phaser.Physics.Arcade.Sprite).body;
      if (!collider?.enable || collider.checkCollision.none) continue;
      this.obstacleBounds.setTo(collider.x - halfWidth, collider.y - halfHeight,
        collider.width + halfWidth * 2, collider.height + halfHeight * 2);
      if (Phaser.Geom.Intersects.LineToRectangle(this.route, this.obstacleBounds)) return false;
    }
    return true;
  }

  private updatePatrol(isNight: boolean, delta: number): void {
    if (Math.abs(this.y - this.postY) > 12) {
      steerAroundObstacles(this, this.navTracker, this.x, this.postY, 46, delta);
      this.play('dread_horseman_trot', true);
      return;
    }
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

  private recover(duration: number, cooldown: number): void {
    this.horseState = 'cooldown';
    this.chargeWarning.setVisible(false);
    this.isVulnerable = true;
    this.clearTint();
    this.stateTimer = duration;
    this.chargeCooldown = cooldown;
    this.setVelocity(0, 0);
    this.play('dread_horseman_idle', true);
  }

  public get strikeDamage(): { hp: number; composure: number } {
    return {
      hp: this.tactics?.hpDamage ?? BALANCE_CONFIG.enemies.dread_horseman.contactHpDamage,
      composure: this.tactics?.composureDamage ?? BALANCE_CONFIG.enemies.dread_horseman.contactComposureDamage
    };
  }

  public get isAttackCommitted(): boolean {
    return this.horseState === 'rear_prep' || this.horseState === 'charge';
  }

  public canStrike(x: number, y: number): boolean {
    if (!this.active || this.isDefeated || this.horseState !== 'charge' || this.hasHitPlayerInCurrentCharge) return false;
    const dx = x - this.x;
    const dy = y - this.y;
    const forward = dx * this.chargeDirection.x + dy * this.chargeDirection.y;
    const lateral = dx * this.chargeDirection.y - dy * this.chargeDirection.x;
    return Math.abs(lateral) <= 22 && forward >= -8 && forward <= 36;
  }

  public get chargeHeading(): Readonly<Phaser.Math.Vector2> {
    return this.chargeDirection;
  }

  public stagger(duration: number): void {
    if (!this.tactics || this.isDefeated) return;
    this.recover(duration, duration + 350);
  }

  public takeDamage(amount: number = 1, sourceX?: number, sourceY?: number): void {
    if (this.isDefeated || this.horseState === 'death' || amount <= 0) return;

    const armor = this.tactics ? MORDRIC_ARMOR_DAMAGE_FACTOR : 1;
    this.hp = Math.max(0, this.hp - (this.isVulnerable ? amount * 2 : Math.max(1, Math.round(amount * armor))));
    AudioManager.getInstance().playArmorClank();
    if (this.hp === 0) {
      this.defeatHorseman();
      return;
    }
    if (this.tactics && (this.isVulnerable || (this.isAttackCommitted && amount < MORDRIC_HEAVY_HIT_THRESHOLD))) return;

    this.chargeWarning.setVisible(false);
    this.setTint(0xff4444);
    this.horseState = 'hurt';
    this.stateTimer = this.tactics ? 290 : 450;

    if (sourceX !== undefined && sourceY !== undefined) {
      const angle = Phaser.Math.Angle.Between(sourceX, sourceY, this.x, this.y);
      const kbMult = EquipmentSystem.getInstance().getKnockbackMultiplier();
      this.setVelocity(Math.cos(angle) * 120 * kbMult, Math.sin(angle) * 120 * kbMult);
    }

    this.play('dread_horseman_hurt', true);
  }

  private defeatHorseman(): void {
    this.isDefeated = true;
    this.horseState = 'death';
    this.chargeWarning.setVisible(false);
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
    this.chargeWarning.destroy();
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
export type CommanderEscort = FallenKnightEntity | DreadHorsemanEntity;

class VaelenEncounterAlly extends Phaser.Physics.Arcade.Sprite {
  private readonly navigation: SteeringTracker;
  private target?: CommanderEscort;
  private attackCooldown = 0;
  private readonly strikeAnimation = 'anim_vaelen_assist_strike';

  constructor(scene: Phaser.Scene, x: number, y: number, obstacles?: Phaser.Physics.Arcade.StaticGroup) {
    super(scene, x, y, SPRITE_CAMPFIRE_KNIGHT_IDLE);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setName('vaelen_encounter_ally').setOrigin(0.5, 1).setScale(0.96).setDepth(Math.floor(y));
    this.setPose('anim_campfire_knight_idle');
    if (obstacles) {
      const collider = scene.physics.add.collider(this, obstacles);
      this.once(Phaser.GameObjects.Events.DESTROY, () => {
        if (collider.active) collider.destroy();
      });
    }
    this.navigation = createSteeringTracker(x, y);
    this.on(Phaser.Animations.Events.ANIMATION_UPDATE, (animation: Phaser.Animations.Animation,
      frame: Phaser.Animations.AnimationFrame) => {
      if (animation.key === this.strikeAnimation && frame.textureFrame === 11) this.hitEscort();
    });
  }

  public get engagedEscort(): CommanderEscort | undefined {
    const escort = this.target;
    if (escort?.active && !escort.isDefeated && Math.hypot(escort.x - this.x, escort.y - this.y) <= 82) return escort;
    return undefined;
  }

  public updateCombat(delta: number, findEscort: KnightContext['findCommanderEscort']): void {
    this.setDepth(Math.floor(this.y));
    this.attackCooldown = Math.max(0, this.attackCooldown - delta);
    if (this.anims.currentAnim?.key === this.strikeAnimation && this.anims.isPlaying) return;

    if (!this.target?.active || this.target.isDefeated || Math.hypot(this.target.x - this.x, this.target.y - this.y) > 330) {
      this.target = findEscort?.(this.x, this.y);
    }
    const escort = this.target;
    if (!escort) {
      this.setVelocity(0, 0);
      this.setPose('anim_campfire_knight_idle');
      return;
    }

    this.setFlipX(escort.x < this.x);
    if (Math.hypot(escort.x - this.x, escort.y - this.y) > 42) {
      steerAroundObstacles(this, this.navigation, escort.x, escort.y, 122, delta);
      this.setPose('anim_vaelen_assist_run');
      return;
    }
    this.setVelocity(0, 0);
    if (this.attackCooldown === 0) {
      this.attackCooldown = BALANCE_CONFIG.enemies.hooded_knight.vaelenAttackIntervalMs;
      this.setPose(this.strikeAnimation);
    } else {
      this.setPose('anim_campfire_knight_idle');
    }
  }

  private hitEscort(): void {
    const escort = this.target;
    if (!escort?.active || escort.isDefeated || !escort.guardsCommander ||
        Math.hypot(escort.x - this.x, escort.y - this.y) > 57) return;

    const balance = BALANCE_CONFIG.enemies.hooded_knight;
    const previousHp = escort.hp;
    AudioManager.getInstance().playKnightSwordSlash();
    escort.takeDamage(balance.vaelenEscortDamage, this.x, this.y);
    escort.stagger(balance.vaelenEscortStaggerMs);
    this.scene.events.emit('hooded_knight_vaelen_impact', escort, previousHp - escort.hp);
  }

  public kneelBeside(x: number, y: number): void {
    this.target = undefined;
    this.setVelocity(0, 0);
    if (this.body) this.body.enable = false;
    this.setPose('anim_campfire_knight_idle');
    const side = this.x < x ? -1 : 1;
    const spot = SafeSpawnResolver.findNearestSafePosition(this.scene, x + side * 42, y + 9, 60, 12,
      (spotX, spotY) => Math.hypot(spotX - x, spotY - y) >= 26 &&
        !SafeSpawnResolver.isPositionBlocked(this.scene, spotX, spotY, 5));
    const kneel = () => {
      this.setFlipX(x < this.x);
      this.setPose('anim_campfire_knight_pray');
    };
    if (!spot || Math.hypot(spot.x - this.x, spot.y - this.y) < 10) {
      kneel();
      return;
    }
    this.setFlipX(spot.x < this.x);
    this.setPose('anim_vaelen_assist_run');
    this.scene.tweens.add({
      targets: this, x: spot.x, y: spot.y, duration: 480,
      onUpdate: () => this.setDepth(Math.floor(this.y)),
      onComplete: kneel
    });
  }

  private setPose(key: string): void {
    if (this.anims.isPlaying && this.anims.currentAnim?.key === key) return;
    this.play(key);
    const body = this.body as Phaser.Physics.Arcade.Body | null;
    body?.setSize(20, 24, false).setOffset(this.width / 2 - 10, 40);
  }
}

export type HoodedKnightState = 'idle' | 'walk' | 'powerup' | 'attack' | 'assist' | 'stagger' | 'hurt' | 'death';

const MORDRIC_SLASH_RADIUS = 75;
const MORDRIC_SLASH_HALF_ANGLE = Math.PI * 0.41;

export class HoodedKnightBoss extends Phaser.Physics.Arcade.Sprite {
  public bossState: HoodedKnightState = 'idle';
  public readonly maxHp = BALANCE_CONFIG.enemies.hooded_knight.maxHp;
  public currentHp = this.maxHp;
  public isDefeated: boolean = false;
  public isVulnerable: boolean = false;
  public hasHitPlayerInCurrentAttack: boolean = false;
  public hasRecognizedCommander: boolean = false;

  private assistUsed = false;
  private reinforcementsDeployed = false;
  private bracesNextAttack = false;
  private braceActive = false;
  private slashPlayed = false;
  private slashAngle = 0;
  private readonly slashTelegraph: Phaser.GameObjects.Graphics;
  private assistSprite?: VaelenEncounterAlly;
  private clearAssistDialogueListeners?: () => void;
  private clearDefeatDialogueListeners?: () => void;

  private stateTimer: number = 0;
  private attackCooldown: number = BALANCE_CONFIG.enemies.hooded_knight.cooldownMs;
  private spawnX: number;
  private spawnY: number;
  private navTracker: SteeringTracker;
  private footShadowGfx: Phaser.GameObjects.Graphics | null = null;
  private darkAuraGfx: Phaser.GameObjects.Graphics | null = null;

  constructor(scene: Phaser.Scene, x: number, y: number, private readonly obstacles?: Phaser.Physics.Arcade.StaticGroup) {
    super(scene, x, y, SPRITE_HOODED_KNIGHT);
    this.spawnX = x;
    this.spawnY = y;
    this.navTracker = createSteeringTracker(x, y);
    const state = PlayerState.getInstance();
    this.hasRecognizedCommander = state.hasFlag('mordric_intro_seen') ||
      state.hasFlag('choice_hooded_knight_resolve') || state.hasFlag('choice_hooded_knight_plea');
    this.slashTelegraph = scene.add.graphics().setDepth(-40).setVisible(false);

    scene.add.existing(this);
    scene.physics.add.existing(this);

    // V1.5-09: Căn chuẩn điểm neo chân origin(0.5, 1.0) & đồng bộ với NPC Mordric (0.90)
    const bossScale = 0.90;
    this.setOrigin(0.5, 1.0);
    this.setScale(bossScale);
    this.setDepth(Math.floor(y));

    const body = this.body as Phaser.Physics.Arcade.Body;
    if (body) {
      const bw = 48 / bossScale;
      const bh = 46 / bossScale;
      body.setSize(bw, bh);
      body.setOffset((this.width - bw) / 2, this.height - bh);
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
    if (!anims.exists('hooded_knight_farewell_pose')) {
      anims.create({
        key: 'hooded_knight_farewell_pose',
        frames: anims.generateFrameNumbers(SPRITE_HOODED_KNIGHT, { frames: [45, 43, 44, 70, MORDRIC_REST_FRAME] }),
        frameRate: 8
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

    if (this.bossState === 'assist') return;

    // Tôn trọng Safe Zone tuyệt đối -> rút về bệ thờ gốc
    if (ctx.isPlayerInSafeZone || ctx.isPlayerHiding) {
      this.slashTelegraph.setVisible(false);
      this.isVulnerable = false;
      this.assistSprite?.setVelocity(0, 0);
      this.assistSprite?.anims.stop();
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

    if (this.bossState !== 'powerup' && this.bossState !== 'attack') this.setFlipX(ctx.playerX < this.x);
    if (!this.assistUsed && this.currentHp <= BALANCE_CONFIG.enemies.hooded_knight.vaelenAssistHp && distToPlayer <= 320) {
      this.reinforcementsDeployed ||= ctx.deployCommanderReinforcements?.() ?? false;
      if (this.reinforcementsDeployed && this.callVaelen(ctx.playerX, ctx.playerY)) return;
    }
    this.assistSprite?.updateCombat(delta, ctx.findCommanderEscort);

    switch (this.bossState) {
      case 'idle':
      case 'walk': {
        if (distToPlayer <= 104 && this.attackCooldown <= 0 && ctx.canStartCommanderAttack !== false) {
          this.braceActive = this.bracesNextAttack;
          this.bracesNextAttack = false;
          this.slashAngle = Math.atan2(ctx.playerY - this.y, ctx.playerX - this.x);
          this.drawSlashTelegraph();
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
            radius: 80,
            braced: this.isBracing
          });
        } else if (distToPlayer > 40 && distToPlayer <= 260) {
          const bossSpeed = (isNight ? 78 : 62) + (distToPlayer > 108 ? 12 : 0);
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

        if (this.stateTimer <= 0) {
          // Tụ chiêu hoàn tất -> Bung nhát chém cuồng nộ
          this.bossState = 'attack';
          this.slashTelegraph.setVisible(false);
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
        this.setVelocity(0, 0);
        if (this.stateTimer <= 0) {
          this.clearTint();
          this.bossState = 'idle';
          this.play('hooded_knight_idle', true);
        }
        break;
      }
    }
  }

  private drawSlashTelegraph(): void {
    const g = this.slashTelegraph;
    g.clear().setVisible(true);
    if (this.braceActive) {
      g.fillStyle(0xb87412, 0.36).lineStyle(3, 0xffd064, 0.9);
    } else {
      g.fillStyle(0x923b36, 0.28).lineStyle(2, 0xd5935c, 0.74);
    }
    g.beginPath();
    g.moveTo(this.x, this.y);
    g.arc(this.x, this.y, MORDRIC_SLASH_RADIUS,
      this.slashAngle - MORDRIC_SLASH_HALF_ANGLE, this.slashAngle + MORDRIC_SLASH_HALF_ANGLE);
    g.closePath();
    g.fillPath();
    g.strokePath();
  }

  public get isBracing(): boolean {
    return this.bossState === 'powerup' && this.braceActive;
  }

  public get blocksEscortAttacks(): boolean {
    return this.bossState === 'powerup' || this.bossState === 'attack' || this.bossState === 'assist';
  }

  public interruptWithLight(x: number, y: number): void {
    if (Math.hypot(x - this.x, y - this.y) <= MORDRIC_SLASH_RADIUS) this.interruptPowerup();
  }

  public interruptPowerup(): void {
    if (this.bossState !== 'powerup') return;

    this.bracesNextAttack = !this.braceActive;
    this.braceActive = false;
    this.slashTelegraph.setVisible(false);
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

  public canSlashHit(x: number, y: number): boolean {
    if (!this.isSlashActive() || this.hasHitPlayerInCurrentAttack) return false;
    const dx = x - this.x;
    const dy = y - this.y;
    const distance = Math.hypot(dx, dy);
    if (distance > MORDRIC_SLASH_RADIUS) return false;
    const forward = dx * Math.cos(this.slashAngle) + dy * Math.sin(this.slashAngle);
    return distance <= 10 || forward >= distance * Math.cos(MORDRIC_SLASH_HALF_ANGLE);
  }

  private callVaelen(playerX: number, playerY: number): boolean {
    const scene = this.scene;
    const gameScene = scene as import('../scenes/GameScene').GameScene;
    const dialogueKey = 'hooded_knight_vaelen_assist';
    if (!gameScene.dialogueSystem || !scene.anims.exists('anim_vaelen_assist_strike')) return false;
    // Enter from the open flank so his silhouette stays clear of the player.
    const flank = playerX <= this.x ? 1 : -1;
    const place = SafeSpawnResolver.findNearestSafePosition(scene, this.x + flank * 56, this.y + 21, 72, 12,
      (x, y) => Math.hypot(x - playerX, y - playerY) >= 36 &&
        Math.hypot(x - this.x, y - this.y) >= 29 && !SafeSpawnResolver.isPositionBlocked(scene, x, y, 3));
    if (!place) return false;

    const ally = new VaelenEncounterAlly(scene, place.x, place.y, this.obstacles);
    ally.setFlipX(place.x > this.x);
    this.assistSprite = ally;
    gameScene.dialogueSystem.startDialogue(dialogueKey);
    if (gameScene.dialogueSystem.activeDialogueKey !== dialogueKey) {
      this.clearVaelen();
      return false;
    }

    this.assistUsed = true;
    this.slashTelegraph.setVisible(false);
    this.bossState = 'assist';
    this.isVulnerable = false;
    this.setVelocity(0, 0);
    this.anims.timeScale = 1;
    this.play('hooded_knight_idle', true);

    const onDialogueEnded = (payload?: { dialogueKey?: string }) => {
      if (payload?.dialogueKey !== dialogueKey) return;
      this.clearAssistDialogueListeners?.();
      this.bossState = 'idle';
      this.attackCooldown = BALANCE_CONFIG.enemies.hooded_knight.staggerCooldownMs;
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

  public get vaelenDuel(): VaelenEncounterAlly | undefined {
    return this.assistSprite?.engagedEscort ? this.assistSprite : undefined;
  }

  private clearVaelen(): void {
    this.clearAssistDialogueListeners?.();
    if (this.assistSprite) this.scene?.tweens.killTweensOf(this.assistSprite);
    this.assistSprite?.destroy();
    this.assistSprite = undefined;
  }

  public takeDamage(amount: number = 1, breaksBrace = false): void {
    if (!this.active || this.isDefeated || this.bossState === 'assist' || !Number.isFinite(amount) || amount <= 0) return;

    // The player gets the whole second half once the encounter has reached 500 HP.
    const hpFloor = this.assistUsed ? 0 : Math.min(this.currentHp, BALANCE_CONFIG.enemies.hooded_knight.vaelenAssistHp);
    if (this.currentHp <= hpFloor) return;
    if (this.bossState === 'powerup' && (!this.isBracing || breaksBrace)) {
      this.interruptPowerup();
    }

    const effectiveDamage = this.isVulnerable ? amount * 2 : amount;
    this.currentHp = Math.max(hpFloor, this.currentHp - effectiveDamage);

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
    this.isVulnerable = false;
    this.slashTelegraph.setVisible(false);
    this.assistSprite?.kneelBeside(this.x, this.y);
    this.setVelocity(0, 0);
    this.clearTint();

    AudioManager.getInstance().playKnightDefeat();
    this.anims.timeScale = 1;
    this.darkAuraGfx?.setVisible(false);
    this.play('hooded_knight_farewell_pose', true);

    const ps = PlayerState.getInstance();
    ps.observeCreature('hooded_knight');
    // Rơi vật phẩm nhiệm vụ cốt truyện: Huy Hiệu Hiệp Sĩ Tha Hóa
    if (ps.getItemCount('quest_corrupted_crest') <= 0) {
      ps.addItem('quest_corrupted_crest', 1);
    }
    ps.setFlag('boss_hooded_knight_defeated');

    const gameScene = this.scene as any;
    const defeatDialogue = 'hooded_knight_encounter_defeat';
    const farewellDialogue = 'hooded_knight_vaelen_farewell';
    gameScene.dialogueSystem?.startDialogue(defeatDialogue);

    this.scene.events.emit('hooded_knight_defeated', {
      x: this.x,
      y: this.y,
      dropItemId: 'quest_corrupted_crest',
      dropCount: 1
    });

    const finishFarewell = () => {
      if (!this.active) return;
      const scene = this.scene;
      const position = { x: this.x, y: this.y, flipX: this.flipX };
      const ally = this.assistSprite;
      this.assistSprite = undefined;
      if (ally?.active) {
        scene.tweens.add({ targets: ally, alpha: 0, delay: 320, duration: 1300, onComplete: () => ally.destroy() });
      }
      this.destroy();
      scene.events.emit('hooded_knight_farewell', position);
    };

    if (gameScene.dialogueSystem?.activeDialogueKey === defeatDialogue) {
      const events = this.scene.events;
      const onDialogueEnded = (payload?: { dialogueKey?: string }) => {
        if (payload?.dialogueKey !== defeatDialogue && payload?.dialogueKey !== farewellDialogue) return;
        finishFarewell();
      };
      this.clearDefeatDialogueListeners = () => {
        events.off('dialogue_completed', onDialogueEnded);
        events.off('dialogue_cancelled', onDialogueEnded);
        this.clearDefeatDialogueListeners = undefined;
      };
      events.on('dialogue_completed', onDialogueEnded);
      events.on('dialogue_cancelled', onDialogueEnded);
    } else {
      this.once(Phaser.Animations.Events.ANIMATION_COMPLETE, finishFarewell);
    }
  }

  public destroy(fromScene?: boolean): void {
    this.slashTelegraph.destroy();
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
