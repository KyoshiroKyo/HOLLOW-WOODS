import * as Phaser from 'phaser';
import { AudioManager } from '../audio/AudioManager';
import {
  PORTRAIT_PILOT_EDDA,
  PORTRAIT_PILOT_WAYFARER,
  UI_GOTHIC_DIVIDER,
} from '../config/Constants';

const GOTHIC_SERIF_FONT = "'Palatino Linotype', 'Book Antiqua', Georgia, 'Hollow Woods UI', serif";
import { SettingsManager } from '../systems/SettingsManager';
import { HDTextHelper } from '../utils/HDTextHelper';
import { focusGameCanvasSafely } from '../utils/focusHelper';

export type CinematicSpeakerSide = 'left' | 'right' | 'none';

export interface CinematicDialogueBeat {
  speaker: string;
  side: CinematicSpeakerSide;
  text: string;
  isStageNote?: boolean;
  pauseMs?: number;
  eddaLookEast?: boolean;
}

export interface CinematicDialogueConfig {
  id: string;
  titleEn?: string;
  titleVi?: string;
  leftSpeakerName: string;
  leftPortraitKey: string;
  rightSpeakerName: string;
  rightPortraitKey: string;
  rightPortraitIsPixelArt?: boolean;
  beats: CinematicDialogueBeat[];
  onBeatChange?: (beatIndex: number, beat: CinematicDialogueBeat) => void;
  onComplete?: (wasSkipped: boolean) => void;
}

/**
 * Trình phát Hội Thoại Điện Ảnh (Type C Cinematic Portrait Dialogue — HW-PHASER-DEV-03 PILOT)
 * Giữ nguyên thế giới gameplay sống phía sau; đặt 2 chân dung bên sườn trái/phải hướng về nhau,
 * tiêu điểm người nói, khung Gothic thanh mảnh dưới đáy màn hình và khôi phục hoàn toàn HUD/Camera.
 */
export class CinematicDialoguePlayer {
  private scene: Phaser.Scene;
  private config: CinematicDialogueConfig;

  private rootContainer?: Phaser.GameObjects.Container;
  private screenBlocker?: Phaser.GameObjects.Zone;
  private ambientGfx?: Phaser.GameObjects.Graphics;
  private titleGroup?: Phaser.GameObjects.Container;

  private leftCard?: Phaser.GameObjects.Container;
  private leftImg?: Phaser.GameObjects.Image;

  private rightCard?: Phaser.GameObjects.Container;
  private rightImg?: Phaser.GameObjects.Image;

  private boxGroup?: Phaser.GameObjects.Container;
  private dividerGroup?: Phaser.GameObjects.Container;
  private speakerText?: Phaser.GameObjects.Text;
  private bodyText?: Phaser.GameObjects.Text;
  private continueHint?: Phaser.GameObjects.Text;
  private skipBtn?: Phaser.GameObjects.Text;

  private currentBeatIndex = 0;
  private isTyping = false;
  private currentTargetText = '';
  private displayedChars = 0;
  private typeTimer?: Phaser.Time.TimerEvent;
  private pauseTimer?: Phaser.Time.TimerEvent;
  private titleFadeTimer?: Phaser.Time.TimerEvent;
  private floatTweenLeft?: Phaser.Tweens.Tween;
  private floatTweenRight?: Phaser.Tweens.Tween;
  private isClosed = false;
  private lastBlipAt = 0;
  private lastAdvanceAt = 0;

  private keyAdvanceHandlers: Array<{ event: string; fn: (e: KeyboardEvent) => void }> = [];

  constructor(scene: Phaser.Scene, config: CinematicDialogueConfig) {
    this.scene = scene;
    this.config = config;
  }

  public start(): void {
    if (this.rootContainer) return;
    this.isClosed = false;
    this.currentBeatIndex = 0;

    this.buildUI();
    this.bindInputs();
    this.playEntranceAnimation();
    this.showBeat(0);
  }

  public getCurrentBeatIndex(): number {
    return this.currentBeatIndex;
  }

  public isActive(): boolean {
    return !this.isClosed && Boolean(this.rootContainer);
  }

  public destroy(wasSkipped: boolean = false): void {
    if (this.isClosed) return;
    this.isClosed = true;

    this.clearTimers(true);
    this.unbindInputs();

    this.floatTweenLeft?.stop();
    this.floatTweenRight?.stop();
    this.floatTweenLeft = undefined;
    this.floatTweenRight = undefined;

    for (const target of [this.leftImg, this.rightImg, this.leftCard, this.rightCard, this.titleGroup, this.dividerGroup]) {
      if (target) this.scene.tweens.killTweensOf(target);
    }

    const container = this.rootContainer;
    this.rootContainer = undefined;
    if (container) {
      this.scene.tweens.killTweensOf(container);
      container.destroy(true);
    }

    focusGameCanvasSafely(this.scene.game?.canvas);
    this.config.onComplete?.(wasSkipped);
  }

  private buildUI(): void {
    const w = 1280;
    const h = 720;

    this.rootContainer = this.scene.add.container(0, 0).setDepth(9200);

    // Lớp chặn chuột toàn màn hình ngăn click rơi xuống gameplay (đồng thời click ngoài khung vẫn tiếp tục thoại)
    this.screenBlocker = this.scene.add
      .zone(w / 2, h / 2, w, h)
      .setInteractive({ useHandCursor: false });
    this.screenBlocker.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event?.stopPropagation?.();
      if (pointer.rightButtonDown()) return;
      this.handleAdvanceInput();
    });
    this.rootContainer.add(this.screenBlocker);

    // Lớp ánh sáng & gradient tối giản: chuyển sắc mượt không vệt gãy, giữ trung tâm lửa trại ấm áp
    this.ambientGfx = this.scene.add.graphics();
    for (let i = 0; i < 8; i++) {
      const alpha = 0.54 * Math.pow(1 - i / 8, 1.35);
      this.ambientGfx.fillStyle(0x050706, alpha);
      this.ambientGfx.fillRect(0, i * 14, w, 15);
    }
    // Dải vignette rìa trái/phải mảnh mịn (16 bước) tạo chiều sâu trước cảnh Bellhollow
    const sideSteps = 16;
    const bandW = 18;
    for (let i = 0; i < sideSteps; i++) {
      const alpha = 0.28 * Math.pow(1 - i / sideSteps, 1.5);
      this.ambientGfx.fillStyle(0x050706, alpha);
      this.ambientGfx.fillRect(i * bandW, 0, bandW + 1, h);
      this.ambientGfx.fillRect(w - (i + 1) * bandW, 0, bandW + 1, h);
    }
    // Vòng hắt ấm nhẹ quanh ánh lửa trung tâm
    this.ambientGfx.fillStyle(0xff9a38, 0.032);
    this.ambientGfx.fillCircle(w / 2, 290, 185);
    this.ambientGfx.fillStyle(0xffa94d, 0.045);
    this.ambientGfx.fillCircle(w / 2, 290, 98);

    // Gradient tối mượt ở phần dưới màn hình (12 bước liên tục) thay cho hộp thoại chữ nhật
    const gradStart = 432;
    const gradSteps = 12;
    const gradSlice = 16;
    for (let i = 0; i < gradSteps; i++) {
      const alpha = 0.89 * Math.pow((i + 1) / gradSteps, 1.2);
      this.ambientGfx.fillStyle(0x060807, alpha);
      this.ambientGfx.fillRect(0, gradStart + i * gradSlice, w, gradSlice + 1);
    }
    this.ambientGfx.fillStyle(0x060807, 0.90);
    this.ambientGfx.fillRect(0, gradStart + gradSteps * gradSlice, w, h - (gradStart + gradSteps * gradSlice));
    this.rootContainer.add(this.ambientGfx);

    // Tiêu đề cảnh tối giản — chỉ hiện lúc mở cảnh rồi fade out nhẹ nhàng
    if (this.config.titleVi) {
      this.titleGroup = this.scene.add.container(w / 2, 34).setAlpha(0);
      const titleLabel = this.config.titleEn
        ? `${this.config.titleEn}  ·  ${this.config.titleVi}`
        : this.config.titleVi;
      const tText = HDTextHelper.createText(this.scene, 0, 0, titleLabel, {
        fontFamily: GOTHIC_SERIF_FONT,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#e5dfd0',
        stroke: '#050605',
        strokeThickness: 2.2,
      }).setOrigin(0.5);
      const tLine = this.scene.add.graphics();
      tLine.lineStyle(1, 0xbab19d, 0.48);
      tLine.lineBetween(-110, 14, 110, 14);
      tLine.fillStyle(0xd8d0be, 0.65);
      tLine.fillRect(-2, 12, 4, 4);
      this.titleGroup.add([tText, tLine]);
      this.rootContainer.add(this.titleGroup);
    }

    // 2 Chân dung nền trong suốt hòa trực tiếp vào cảnh (không khung chữ nhật)
    // Meliodas bên trái (438x268 native -> ~315x193 sắc nét, chừa thoáng đường phân cách)
    const leftBuilt = this.createBorderlessPortrait(
      188,
      518,
      this.config.leftPortraitKey,
      0.72,
      true,
      false
    );
    this.leftCard = leftBuilt.card;
    this.leftImg = leftBuilt.img;

    // Edda bên phải (96x96 original pixel art -> integer 2x = 192x192, không phóng đại vỡ nét)
    const rightBuilt = this.createBorderlessPortrait(
      1084,
      504,
      this.config.rightPortraitKey,
      this.config.rightPortraitIsPixelArt ? 2.0 : 0.72,
      true,
      true // Edda ban đầu hướng mắt sang trái nhìn Meliodas
    );
    this.rightCard = rightBuilt.card;
    this.rightImg = rightBuilt.img;

    this.rootContainer.add([this.leftCard, this.rightCard]);

    // Bố cục thoại Gothic tối giản trên nền gradient tối đáy màn hình
    this.boxGroup = this.scene.add.container(w / 2, 0);

    // Đường phân cách Gothic sử dụng họa tiết UI Asset Pack (ui_gothic_divider)
    this.dividerGroup = this.scene.add.container(0, 581);
    const divLine = this.scene.add.graphics();
    divLine.lineStyle(1.2, 0xb8af9a, 0.56);
    divLine.lineBetween(-228, 0, 228, 0);
    divLine.lineStyle(0.75, 0x8f8776, 0.35);
    divLine.lineBetween(-178, 3, 178, 3);
    this.dividerGroup.add(divLine);

    if (this.scene.textures.exists(UI_GOTHIC_DIVIDER)) {
      const leftCap = this.scene.add.image(-242, 0, UI_GOTHIC_DIVIDER).setCrop(0, 0, 9, 5).setScale(2).setTint(0xcfc7b4).setAlpha(0.84);
      leftCap.texture?.setFilter(Phaser.Textures.FilterMode.NEAREST);
      const rightCap = this.scene.add.image(242, 0, UI_GOTHIC_DIVIDER).setCrop(40, 0, 9, 5).setScale(2).setTint(0xcfc7b4).setAlpha(0.84);
      rightCap.texture?.setFilter(Phaser.Textures.FilterMode.NEAREST);
      const centerOrnament = this.scene.add.graphics();
      centerOrnament.fillStyle(0xdcd4c2, 0.85);
      centerOrnament.fillTriangle(0, -4, 4, 0, 0, 4);
      centerOrnament.fillTriangle(0, -4, -4, 0, 0, 4);
      this.dividerGroup.add([leftCap, rightCap, centerOrnament]);
    } else {
      const fallbackDia = this.scene.add.graphics();
      fallbackDia.fillStyle(0xd4ccba, 0.8);
      fallbackDia.fillRect(-3, -3, 6, 6);
      this.dividerGroup.add(fallbackDia);
    }

    const hitZone = this.scene.add
      .zone(0, 636, 940, 148)
      .setInteractive({ useHandCursor: true });
    hitZone.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event?.stopPropagation?.();
      if (pointer.rightButtonDown()) return;
      this.handleAdvanceInput();
    });

    this.speakerText = HDTextHelper.createText(this.scene, 0, 560, '', {
      fontFamily: GOTHIC_SERIF_FONT,
      fontSize: '19px',
      fontStyle: 'bold',
      color: '#f4f0e6',
      stroke: '#050605',
      strokeThickness: 2.8,
      padding: { left: 8, right: 8, top: 2, bottom: 2 },
    }).setOrigin(0.5, 0.5);

    this.bodyText = HDTextHelper.createText(this.scene, 0, 602, '', {
      fontFamily: GOTHIC_SERIF_FONT,
      fontSize: '18px',
      color: '#eae4d5',
      align: 'center',
      wordWrap: { width: 650, useAdvancedWrap: true },
      lineSpacing: 7,
      stroke: '#050605',
      strokeThickness: 2.0,
      padding: { left: 6, right: 6, top: 4, bottom: 4 },
    }).setOrigin(0.5, 0);

    // Gợi ý phím tinh giản, kín đáo ở góc dưới phải
    this.continueHint = HDTextHelper.createText(
      this.scene,
      w / 2 - 118,
      696,
      '[SPACE / CLICK] Tiếp tục',
      {
        fontFamily: GOTHIC_SERIF_FONT,
        fontSize: '11px',
        color: '#8f897d',
        stroke: '#050605',
        strokeThickness: 1.5,
      }
    )
      .setOrigin(1, 0.5)
      .setAlpha(0.78);

    this.skipBtn = HDTextHelper.createText(
      this.scene,
      w / 2 - 28,
      696,
      '[ESC] Bỏ qua',
      {
        fontFamily: GOTHIC_SERIF_FONT,
        fontSize: '11px',
        color: '#8f897d',
        stroke: '#050605',
        strokeThickness: 1.5,
      }
    )
      .setOrigin(1, 0.5)
      .setAlpha(0.78)
      .setInteractive({ useHandCursor: true });
    this.skipBtn.on('pointerover', () => this.skipBtn?.setColor('#ece6d8').setAlpha(0.95));
    this.skipBtn.on('pointerout', () => this.skipBtn?.setColor('#8f897d').setAlpha(0.78));
    this.skipBtn.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event?.stopPropagation?.();
      AudioManager.getInstance().playUICancel();
      this.destroy(true);
    });

    this.boxGroup.add([
      hitZone,
      this.dividerGroup,
      this.speakerText,
      this.bodyText,
      this.continueHint,
      this.skipBtn,
    ]);
    this.rootContainer.add(this.boxGroup);
  }

  private createBorderlessPortrait(
    x: number,
    y: number,
    portraitKey: string,
    baseScale: number,
    pixelArtMode: boolean,
    flipX: boolean
  ): {
    card: Phaser.GameObjects.Container;
    img: Phaser.GameObjects.Image;
    baseScale: number;
  } {
    const card = this.scene.add.container(x, y).setAlpha(0);
    const img = this.scene.add.image(0, 0, portraitKey);
    if (pixelArtMode) {
      img.texture?.setFilter(Phaser.Textures.FilterMode.NEAREST);
    }
    img.setScale(baseScale);
    img.setFlipX(flipX);
    card.add(img);
    return { card, img, baseScale };
  }

  private playEntranceAnimation(): void {
    const reduced = SettingsManager.getInstance().isReducedMotionPreferred();
    const fadeMs = reduced ? 120 : 420;

    if (this.titleGroup) {
      this.scene.tweens.add({
        targets: this.titleGroup,
        alpha: 0.92,
        duration: fadeMs + 140,
        ease: 'Sine.easeOut',
      });
      this.titleFadeTimer = this.scene.time.delayedCall(2600, () => {
        if (!this.isClosed && this.titleGroup) {
          this.scene.tweens.add({
            targets: this.titleGroup,
            alpha: 0,
            duration: reduced ? 160 : 850,
            ease: 'Sine.easeInOut',
          });
        }
      });
    }

    if (this.leftCard) {
      this.leftCard.x = 166;
      this.scene.tweens.add({
        targets: this.leftCard,
        x: 188,
        alpha: 1,
        duration: fadeMs,
        ease: 'Cubic.easeOut',
      });
    }
    if (this.rightCard) {
      this.rightCard.x = 1106;
      this.scene.tweens.add({
        targets: this.rightCard,
        x: 1084,
        alpha: 1,
        duration: fadeMs,
        ease: 'Cubic.easeOut',
      });
    }

    if (!reduced && this.leftImg && this.rightImg) {
      this.floatTweenLeft = this.scene.tweens.add({
        targets: this.leftImg,
        y: { from: -2, to: 3 },
        duration: 3000,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
      this.floatTweenRight = this.scene.tweens.add({
        targets: this.rightImg,
        y: { from: 3, to: -2 },
        duration: 3300,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
  }

  private showBeat(index: number): void {
    if (this.isClosed) return;
    if (index >= this.config.beats.length) {
      this.destroy(false);
      return;
    }

    this.clearTimers();
    this.currentBeatIndex = index;
    const beat = this.config.beats[index];
    this.config.onBeatChange?.(index, beat);

    // Chuyển hướng nhìn của Edda theo nhịp kể chuyện (nhìn cổng làng vs nhìn lữ khách)
    if (this.rightImg && beat.eddaLookEast !== undefined) {
      const targetFlipX = !beat.eddaLookEast; // true = nhìn sang trái (về phía lữ khách), false = nhìn sang phải (cổng làng)
      if (this.rightImg.flipX !== targetFlipX) {
        this.rightImg.setFlipX(targetFlipX);
      }
    }

    this.applySpeakerFocus(beat.side, Boolean(beat.isStageNote));
    this.renderSpeakerPlate(beat);

    this.currentTargetText = beat.text;
    this.displayedChars = 0;
    this.isTyping = true;

    if (this.bodyText) {
      this.bodyText.setText('');
      this.bodyText.setFontStyle(beat.isStageNote ? 'italic' : 'normal');
      this.bodyText.setColor(beat.isStageNote ? '#c2baa8' : '#eae4d5');
    }
    if (this.continueHint) {
      this.continueHint.setText(
        index === this.config.beats.length - 1 ? '[SPACE / CLICK] Kết thúc' : '[SPACE / CLICK] Tiếp tục'
      );
    }

    const charDelay = beat.isStageNote ? 22 : 27;
    this.typeTimer = this.scene.time.addEvent({
      delay: charDelay,
      loop: true,
      callback: () => this.stepTypewriter(beat),
    });
  }

  private stepTypewriter(beat: CinematicDialogueBeat): void {
    if (this.isClosed || !this.isTyping) return;
    this.displayedChars++;
    const snippet = this.currentTargetText.slice(0, this.displayedChars);
    this.bodyText?.setText(snippet);

    if (!beat.isStageNote) {
      const now = performance.now();
      if (now - this.lastBlipAt > 75) {
        this.lastBlipAt = now;
        AudioManager.getInstance().playDialogueBlip();
      }
    }

    if (this.displayedChars >= this.currentTargetText.length) {
      this.finishTypingCurrentBeat(beat);
    }
  }

  private finishTypingCurrentBeat(beat: CinematicDialogueBeat): void {
    this.isTyping = false;
    if (this.typeTimer) {
      this.typeTimer.remove(false);
      this.typeTimer = undefined;
    }
    this.bodyText?.setText(this.currentTargetText);

    // Nếu là khoảng lặng điện ảnh, tạm giữ yên 900ms để cảm nhận không khí trước khi chuyển tiếp tự do
    if (beat.pauseMs && beat.pauseMs > 0) {
      this.pauseTimer = this.scene.time.delayedCall(beat.pauseMs, () => {
        this.pauseTimer = undefined;
      });
    }
  }

  private applySpeakerFocus(side: CinematicSpeakerSide, isStageNote: boolean): void {
    const reduced = SettingsManager.getInstance().isReducedMotionPreferred();
    const dur = reduced ? 80 : 240;

    const leftActive = side === 'left';
    const rightActive = side === 'right';

    if (this.leftCard && this.leftImg) {
      const imgAlpha = isStageNote ? 0.92 : leftActive ? 1.0 : 0.86;
      const scaleMul = isStageNote ? 0.99 : leftActive ? 1.03 : 0.985;
      const targetY = isStageNote ? 520 : leftActive ? 514 : 522;
      this.leftImg.setTint(leftActive || isStageNote ? 0xffffff : 0xd8dadf);
      this.scene.tweens.add({ targets: this.leftCard, scale: scaleMul, y: targetY, duration: dur, ease: 'Sine.easeOut' });
      this.scene.tweens.add({ targets: this.leftImg, alpha: imgAlpha, duration: dur, ease: 'Sine.easeOut' });
    }

    if (this.rightCard && this.rightImg) {
      const imgAlpha = isStageNote ? 0.92 : rightActive ? 1.0 : 0.86;
      const scaleMul = isStageNote ? 0.99 : rightActive ? 1.03 : 0.985;
      const targetY = isStageNote ? 506 : rightActive ? 500 : 508;
      this.rightImg.setTint(rightActive || isStageNote ? 0xffffff : 0xd4d7e0);
      this.scene.tweens.add({ targets: this.rightCard, scale: scaleMul, y: targetY, duration: dur, ease: 'Sine.easeOut' });
      this.scene.tweens.add({ targets: this.rightImg, alpha: imgAlpha, duration: dur, ease: 'Sine.easeOut' });
    }
  }

  private renderSpeakerPlate(beat: CinematicDialogueBeat): void {
    if (!this.speakerText) return;

    if (beat.isStageNote || !beat.speaker) {
      this.speakerText.setVisible(false);
      if (this.dividerGroup) this.dividerGroup.setAlpha(0.32);
      return;
    }

    if (this.dividerGroup) this.dividerGroup.setAlpha(1);
    this.speakerText.setText(beat.speaker);
    this.speakerText.setVisible(true);
    this.speakerText.setOrigin(0.5, 0.5);
    this.speakerText.setPosition(0, 560);
  }

  public handleAdvanceInput(): void {
    if (this.isClosed) return;
    const now = performance.now();
    if (now - this.lastAdvanceAt < 90) return;
    this.lastAdvanceAt = now;

    const beat = this.config.beats[this.currentBeatIndex];
    if (this.isTyping && beat) {
      this.finishTypingCurrentBeat(beat);
      return;
    }

    AudioManager.getInstance().playUISelect();
    this.showBeat(this.currentBeatIndex + 1);
  }

  private bindInputs(): void {
    const kb = this.scene.input?.keyboard;
    if (!kb) return;

    const onAdvance = (e: KeyboardEvent) => {
      if (e.repeat) return;
      e.preventDefault?.();
      e.stopPropagation?.();
      this.handleAdvanceInput();
    };
    const onSkip = (e: KeyboardEvent) => {
      if (e.repeat) return;
      e.preventDefault?.();
      e.stopPropagation?.();
      AudioManager.getInstance().playUICancel();
      this.destroy(true);
    };

    const bindings: Array<[string, (e: KeyboardEvent) => void]> = [
      ['keydown-SPACE', onAdvance],
      ['keydown-ENTER', onAdvance],
      ['keydown-E', onAdvance],
      ['keydown-S', onSkip],
    ];
    for (const [ev, fn] of bindings) {
      kb.on(ev, fn);
      this.keyAdvanceHandlers.push({ event: ev, fn });
    }
  }

  private unbindInputs(): void {
    const kb = this.scene.input?.keyboard;
    if (!kb) return;
    for (const { event, fn } of this.keyAdvanceHandlers) {
      kb.off(event, fn);
    }
    this.keyAdvanceHandlers = [];
  }

  private clearTimers(includeTitleFade: boolean = false): void {
    if (this.typeTimer) {
      this.typeTimer.remove(false);
      this.typeTimer = undefined;
    }
    if (this.pauseTimer) {
      this.pauseTimer.remove(false);
      this.pauseTimer = undefined;
    }
    if (includeTitleFade && this.titleFadeTimer) {
      this.titleFadeTimer.remove(false);
      this.titleFadeTimer = undefined;
    }
  }
}

export const HW_NARRATIVE_001_PILOT_CONFIG: Omit<CinematicDialogueConfig, 'onBeatChange' | 'onComplete'> = {
  id: 'hw_narrative_001',
  titleEn: 'A PLACE TO RETURN',
  titleVi: 'NƠI ĐỂ TRỞ VỀ',
  leftSpeakerName: 'Kỵ sĩ lữ hành',
  leftPortraitKey: PORTRAIT_PILOT_WAYFARER,
  rightSpeakerName: 'Edda',
  rightPortraitKey: PORTRAIT_PILOT_EDDA,
  rightPortraitIsPixelArt: true,
  beats: [
    { speaker: 'Edda', side: 'right', text: 'Cậu định lại vào rừng sao?', eddaLookEast: false },
    { speaker: 'Kỵ sĩ lữ hành', side: 'left', text: 'Tôi vẫn còn việc phải làm.', eddaLookEast: false },
    { speaker: 'Edda', side: 'right', text: 'Ta biết.', eddaLookEast: false },
    {
      speaker: '',
      side: 'none',
      isStageNote: true,
      pauseMs: 900,
      eddaLookEast: true,
      text: '[Khoảng lặng. Edda nhìn về phía cổng làng.]',
    },
    { speaker: 'Edda', side: 'right', text: 'Nhưng lần tới khi trở về, hãy ghé qua đây trước.', eddaLookEast: true },
    { speaker: 'Kỵ sĩ lữ hành', side: 'left', text: 'Có chuyện gì sao?', eddaLookEast: false },
    { speaker: 'Edda', side: 'right', text: 'Không có gì cả. Ta chỉ muốn biết cậu vẫn bình an.', eddaLookEast: false },
  ],
};
