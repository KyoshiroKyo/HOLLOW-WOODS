import * as Phaser from 'phaser';
import { AudioManager } from '../audio/AudioManager';
import {
  PORTRAIT_PILOT_EDDA,
  PORTRAIT_PILOT_WAYFARER,
  UI_PACK_PANEL_DIALOGUE,
} from '../config/Constants';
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
  private topBar?: Phaser.GameObjects.Rectangle;
  private bottomBar?: Phaser.GameObjects.Rectangle;
  private titleGroup?: Phaser.GameObjects.Container;

  private leftCard?: Phaser.GameObjects.Container;
  private leftHalo?: Phaser.GameObjects.Graphics;
  private leftImg?: Phaser.GameObjects.Image;

  private rightCard?: Phaser.GameObjects.Container;
  private rightHalo?: Phaser.GameObjects.Graphics;
  private rightImg?: Phaser.GameObjects.Image;

  private boxGroup?: Phaser.GameObjects.Container;
  private speakerBadgeGfx?: Phaser.GameObjects.Graphics;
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

    this.clearTimers();
    this.unbindInputs();

    this.floatTweenLeft?.stop();
    this.floatTweenRight?.stop();
    this.floatTweenLeft = undefined;
    this.floatTweenRight = undefined;

    for (const target of [this.leftImg, this.rightImg, this.leftCard, this.rightCard, this.leftHalo, this.rightHalo, this.titleGroup]) {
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

    // Dải khung điện ảnh thanh mảnh (30px trên / 24px dưới, ôm trọn góc màn hình không che Bellhollow)
    this.topBar = this.scene.add.rectangle(w / 2, 15, w, 30, 0x080a08, 0.90);
    this.bottomBar = this.scene.add.rectangle(w / 2, h - 12, w, 24, 0x080a08, 0.90);
    this.rootContainer.add([this.topBar, this.bottomBar]);

    // Nhãn chương mờ dịu ở mép trên
    if (this.config.titleVi) {
      this.titleGroup = this.scene.add.container(w / 2, 44).setAlpha(0);
      const pill = this.scene.add.graphics();
      pill.fillStyle(0x10130f, 0.72);
      pill.fillRoundedRect(-190, -16, 380, 32, 4);
      pill.lineStyle(1, 0xc8963e, 0.55);
      pill.strokeRoundedRect(-190, -16, 380, 32, 4);
      const tText = HDTextHelper.createText(
        this.scene,
        0,
        0,
        this.config.titleEn ? `${this.config.titleEn}  •  ${this.config.titleVi}` : this.config.titleVi,
        {
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#dfba78',
          stroke: '#060806',
          strokeThickness: 2,
        }
      ).setOrigin(0.5);
      this.titleGroup.add([pill, tText]);
      this.rootContainer.add(this.titleGroup);
    }

    // 2 Khung Chân Dung Gothic Lớn ở hai sườn Trái & Phải, hướng về nhau qua ánh lửa trung tâm
    const leftBuilt = this.createPortraitCard(
      188,
      418,
      this.config.leftPortraitKey,
      false,
      false
    );
    this.leftCard = leftBuilt.card;
    this.leftHalo = leftBuilt.halo;
    this.leftImg = leftBuilt.img;

    const rightBuilt = this.createPortraitCard(
      1092,
      418,
      this.config.rightPortraitKey,
      Boolean(this.config.rightPortraitIsPixelArt),
      true // Edda ban đầu hướng mắt sang trái nhìn Kỵ sĩ lữ hành
    );
    this.rightCard = rightBuilt.card;
    this.rightHalo = rightBuilt.halo;
    this.rightImg = rightBuilt.img;

    this.rootContainer.add([this.leftCard, this.rightCard]);

    // Hộp thoại Gothic thanh mảnh (880x132 ở đáy màn hình, chừa thoáng cảnh vật & lửa trại giữa màn hình)
    const boxW = 880;
    const boxH = 132;
    this.boxGroup = this.scene.add.container(w / 2, 632);

    const frameGfx = this.scene.add.graphics();
    frameGfx.fillStyle(0x0f120e, 0.93);
    frameGfx.fillRoundedRect(-boxW / 2, -boxH / 2, boxW, boxH, 6);

    // Tận dụng asset UI gốc (ui_pack_panel_dialogue) tạo chất liệu giấy da sẫm + hoa văn góc
    let textureOverlay: Phaser.GameObjects.Image | undefined;
    if (this.scene.textures.exists(UI_PACK_PANEL_DIALOGUE)) {
      textureOverlay = this.scene.add
        .image(0, 0, UI_PACK_PANEL_DIALOGUE)
        .setDisplaySize(boxW - 8, boxH - 8)
        .setTint(0x20231b)
        .setAlpha(0.32);
    }

    // Viền đôi Gothic Aged Gold thanh mảnh & họa tiết kim cương 4 góc
    frameGfx.lineStyle(1.6, 0x8c6d3b, 0.95);
    frameGfx.strokeRoundedRect(-boxW / 2, -boxH / 2, boxW, boxH, 6);
    frameGfx.lineStyle(0.8, 0xc8963e, 0.52);
    frameGfx.strokeRoundedRect(-boxW / 2 + 4, -boxH / 2 + 4, boxW - 8, boxH - 8, 4);

    // Điểm nhấn kim cương trang trí 4 góc khung thoại
    const cornerOffsets = [
      [-boxW / 2 + 10, -boxH / 2 + 10],
      [boxW / 2 - 10, -boxH / 2 + 10],
      [-boxW / 2 + 10, boxH / 2 - 10],
      [boxW / 2 - 10, boxH / 2 - 10],
    ];
    frameGfx.fillStyle(0xc8963e, 0.78);
    for (const [cx, cy] of cornerOffsets) {
      frameGfx.fillTriangle(cx, cy - 3.5, cx + 3.5, cy, cx, cy + 3.5);
      frameGfx.fillTriangle(cx, cy - 3.5, cx - 3.5, cy, cx, cy + 3.5);
    }

    // Vùng bấm chuột để hiện hết câu thoại / chuyển lời kế tiếp
    const hitZone = this.scene.add
      .zone(0, 0, boxW, boxH)
      .setInteractive({ useHandCursor: true });
    hitZone.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event?.stopPropagation?.();
      if (pointer.rightButtonDown()) return;
      this.handleAdvanceInput();
    });

    this.speakerBadgeGfx = this.scene.add.graphics();
    this.speakerText = HDTextHelper.createText(this.scene, -boxW / 2 + 34, -boxH / 2 - 2, '', {
      fontSize: '16px',
      fontStyle: 'bold',
      color: '#f1c40f',
      stroke: '#060806',
      strokeThickness: 2.5,
      padding: { left: 6, right: 6, top: 2, bottom: 2 },
    }).setOrigin(0, 0.5);

    this.bodyText = HDTextHelper.createText(this.scene, -boxW / 2 + 36, -boxH / 2 + 30, '', {
      fontSize: '17px',
      color: '#f5eedc',
      wordWrap: { width: boxW - 76, useAdvancedWrap: true },
      lineSpacing: 6,
      stroke: '#060806',
      strokeThickness: 1.5,
      padding: { left: 4, right: 4, top: 4, bottom: 4 },
    });

    this.continueHint = HDTextHelper.createText(
      this.scene,
      boxW / 2 - 118,
      boxH / 2 - 18,
      '▶ [SPACE / CLICK] Tiếp tục',
      {
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#dfba78',
        stroke: '#060806',
        strokeThickness: 2,
      }
    ).setOrigin(1, 0.5);

    this.skipBtn = HDTextHelper.createText(
      this.scene,
      boxW / 2 - 24,
      boxH / 2 - 18,
      '[ESC] Bỏ qua',
      {
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#a89f8d',
        stroke: '#060806',
        strokeThickness: 2,
      }
    )
      .setOrigin(1, 0.5)
      .setInteractive({ useHandCursor: true });
    this.skipBtn.on('pointerover', () => this.skipBtn?.setColor('#f5eedc'));
    this.skipBtn.on('pointerout', () => this.skipBtn?.setColor('#a89f8d'));
    this.skipBtn.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event?.stopPropagation?.();
      AudioManager.getInstance().playUICancel();
      this.destroy(true);
    });

    const boxChildren: Phaser.GameObjects.GameObject[] = [
      frameGfx,
      ...(textureOverlay ? [textureOverlay] : []),
      hitZone,
      this.speakerBadgeGfx,
      this.speakerText,
      this.bodyText,
      this.continueHint,
      this.skipBtn,
    ];
    this.boxGroup.add(boxChildren);
    this.rootContainer.add(this.boxGroup);
  }

  private createPortraitCard(
    x: number,
    y: number,
    portraitKey: string,
    pixelArtMode: boolean,
    flipX: boolean
  ): {
    card: Phaser.GameObjects.Container;
    halo: Phaser.GameObjects.Graphics;
    img: Phaser.GameObjects.Image;
  } {
    const cardW = 248;
    const cardH = 264;
    const card = this.scene.add.container(x, y).setAlpha(0);

    // Ánh lửa nền dịu phía sau người đang nói
    const halo = this.scene.add.graphics();
    halo.fillStyle(0xf0a542, 0.24);
    halo.fillRoundedRect(-cardW / 2 - 8, -cardH / 2 - 8, cardW + 16, cardH + 16, 12);
    halo.setAlpha(0);

    // Bóng đổ mềm + khung Gothic Cameo Dark Moss & Aged Gold
    const shadow = this.scene.add.graphics();
    shadow.fillStyle(0x040504, 0.58);
    shadow.fillRoundedRect(-cardW / 2 + 5, -cardH / 2 + 8, cardW, cardH, 8);

    const panel = this.scene.add.graphics();
    panel.fillStyle(0x151813, 0.92);
    panel.fillRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 8);
    // Hắt sáng ấm nhẹ phía sau chân dung giúp silhouette giáp sắt & nét vẽ nổi bật trên nền tối
    panel.fillStyle(pixelArtMode ? 0x221d15 : 0x2c2419, 0.56);
    panel.fillRoundedRect(-cardW / 2 + 12, -cardH / 2 + 14, cardW - 24, cardH - 28, 6);
    panel.lineStyle(1.8, 0x9b7a43, 0.95);
    panel.strokeRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 8);
    panel.lineStyle(0.9, 0xd8a84e, 0.52);
    panel.strokeRoundedRect(-cardW / 2 + 5, -cardH / 2 + 5, cardW - 10, cardH - 10, 5);

    const img = this.scene.add.image(0, 6, portraitKey);
    if (pixelArtMode) {
      // Giữ sắc nét pixel art nguyên bản (integer 2x cho 96x96 -> 192x192, không làm nhòe)
      const tex = img.texture;
      if (tex) tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
      img.setDisplaySize(192, 192);
    } else {
      const scale = Math.min((cardW - 18) / Math.max(1, img.width), (cardH - 20) / Math.max(1, img.height));
      img.setScale(scale);
    }
    img.setFlipX(flipX);

    card.add([halo, shadow, panel, img]);
    return { card, halo, img };
  }

  private playEntranceAnimation(): void {
    const reduced = SettingsManager.getInstance().isReducedMotionPreferred();
    const fadeMs = reduced ? 120 : 380;

    if (this.titleGroup) {
      this.scene.tweens.add({
        targets: this.titleGroup,
        alpha: 1,
        duration: fadeMs + 150,
        ease: 'Sine.easeOut',
      });
    }

    if (this.leftCard) {
      this.leftCard.x = 166;
      this.scene.tweens.add({
        targets: this.leftCard,
        x: 188,
        alpha: 0.94,
        duration: fadeMs,
        ease: 'Cubic.easeOut',
      });
    }
    if (this.rightCard) {
      this.rightCard.x = 1114;
      this.scene.tweens.add({
        targets: this.rightCard,
        x: 1092,
        alpha: 0.94,
        duration: fadeMs,
        ease: 'Cubic.easeOut',
      });
    }

    if (!reduced && this.leftImg && this.rightImg) {
      this.floatTweenLeft = this.scene.tweens.add({
        targets: this.leftImg,
        y: { from: 4, to: 9 },
        duration: 2800,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
      this.floatTweenRight = this.scene.tweens.add({
        targets: this.rightImg,
        y: { from: 8, to: 3 },
        duration: 3100,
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
      this.bodyText.setColor(beat.isStageNote ? '#bfb59e' : '#f5eedc');
    }
    if (this.continueHint) {
      this.continueHint.setText(
        index === this.config.beats.length - 1 ? '▶ [SPACE / CLICK] Kết thúc' : '▶ [SPACE / CLICK] Tiếp tục'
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

    if (this.leftCard && this.leftImg && this.leftHalo) {
      const cardAlpha = isStageNote ? 0.92 : leftActive ? 1.0 : 0.88;
      const imgAlpha = isStageNote ? 0.88 : leftActive ? 1.0 : 0.82;
      const scale = isStageNote ? 0.99 : leftActive ? 1.03 : 0.97;
      const targetY = isStageNote ? 420 : leftActive ? 410 : 422;
      this.leftImg.setTint(leftActive || isStageNote ? 0xffffff : 0xd6d2c8);
      this.scene.tweens.add({ targets: this.leftCard, alpha: cardAlpha, scale, y: targetY, duration: dur, ease: 'Sine.easeOut' });
      this.scene.tweens.add({ targets: this.leftImg, alpha: imgAlpha, duration: dur, ease: 'Sine.easeOut' });
      this.scene.tweens.add({ targets: this.leftHalo, alpha: leftActive ? 1 : 0, duration: dur });
    }

    if (this.rightCard && this.rightImg && this.rightHalo) {
      const cardAlpha = isStageNote ? 0.92 : rightActive ? 1.0 : 0.88;
      const imgAlpha = isStageNote ? 0.88 : rightActive ? 1.0 : 0.62;
      const scale = isStageNote ? 0.99 : rightActive ? 1.03 : 0.97;
      const targetY = isStageNote ? 420 : rightActive ? 410 : 422;
      this.rightImg.setTint(rightActive || isStageNote ? 0xffffff : 0xa5aab8);
      this.scene.tweens.add({ targets: this.rightCard, alpha: cardAlpha, scale, y: targetY, duration: dur, ease: 'Sine.easeOut' });
      this.scene.tweens.add({ targets: this.rightImg, alpha: imgAlpha, duration: dur, ease: 'Sine.easeOut' });
      this.scene.tweens.add({ targets: this.rightHalo, alpha: rightActive ? 1 : 0, duration: dur });
    }
  }

  private renderSpeakerPlate(beat: CinematicDialogueBeat): void {
    if (!this.speakerBadgeGfx || !this.speakerText) return;
    this.speakerBadgeGfx.clear();

    if (beat.isStageNote || !beat.speaker) {
      this.speakerText.setVisible(false);
      return;
    }

    const boxW = 880;
    const boxH = 132;
    this.speakerText.setText(beat.speaker);
    this.speakerText.setVisible(true);

    const badgeW = Math.max(150, this.speakerText.width + 28);
    const badgeH = 28;
    const isRight = beat.side === 'right';
    const badgeX = isRight ? boxW / 2 - 24 - badgeW : -boxW / 2 + 24;
    const badgeY = -boxH / 2 - 14;

    this.speakerBadgeGfx.fillStyle(0x161914, 0.96);
    this.speakerBadgeGfx.fillRoundedRect(badgeX, badgeY, badgeW, badgeH, 4);
    this.speakerBadgeGfx.lineStyle(1.4, 0xc8963e, 0.95);
    this.speakerBadgeGfx.strokeRoundedRect(badgeX, badgeY, badgeW, badgeH, 4);

    this.speakerText.setOrigin(0.5, 0.5);
    this.speakerText.setPosition(badgeX + badgeW / 2, badgeY + badgeH / 2);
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

  private clearTimers(): void {
    if (this.typeTimer) {
      this.typeTimer.remove(false);
      this.typeTimer = undefined;
    }
    if (this.pauseTimer) {
      this.pauseTimer.remove(false);
      this.pauseTimer = undefined;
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
