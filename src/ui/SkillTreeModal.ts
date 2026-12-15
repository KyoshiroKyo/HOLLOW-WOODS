import * as Phaser from 'phaser';
import { arts, SKILL_TREE_NODES, SkillTreeNodeDef, MeliodasSkills } from '../systems/MeliodasSkills';
import { HDTextHelper } from '../utils/HDTextHelper';
import { HUDIconGenerator, SKILL_ICON_LOCKED } from '../utils/HUDIconGenerator';
import { AudioManager } from '../audio/AudioManager';
import type { BlackKnightPlayer } from '../entities/BlackKnightPlayer';

export class SkillTreeModal {
  private scene: Phaser.Scene;
  private container!: Phaser.GameObjects.Container;
  private backdrop!: Phaser.GameObjects.Rectangle;
  private linesGfx!: Phaser.GameObjects.Graphics;
  private pointsText!: Phaser.GameObjects.Text;
  private nodeViews = new Map<string, {
    frame: Phaser.GameObjects.Graphics;
    icon: Phaser.GameObjects.Image;
    lockImg: Phaser.GameObjects.Image;
    equipBadge: Phaser.GameObjects.Text;
    plusBadge: Phaser.GameObjects.Text;
    label: Phaser.GameObjects.Text;
    x: number;
    y: number;
  }>();

  private inspIcon!: Phaser.GameObjects.Image;
  private inspIconFrame!: Phaser.GameObjects.Graphics;
  private inspTitle!: Phaser.GameObjects.Text;
  private inspMeta!: Phaser.GameObjects.Text;
  private inspStatus!: Phaser.GameObjects.Text;
  private inspSummary!: Phaser.GameObjects.Text;
  private inspEffect!: Phaser.GameObjects.Text;
  private inspReq!: Phaser.GameObjects.Text;
  private actionBtnContainer!: Phaser.GameObjects.Container;

  public selectedNodeId: string = 'art_fang';
  public isOpen: boolean = false;
  private onOpenCb?: () => void;
  private onCloseCb?: () => void;

  constructor(scene: Phaser.Scene, onOpen?: () => void, onClose?: () => void) {
    this.scene = scene;
    this.onOpenCb = onOpen;
    this.onCloseCb = onClose;
    HUDIconGenerator.generateSkillIcons(scene);
    this.build();
  }

  private getSkills(): MeliodasSkills | null {
    const gs = this.scene.scene.get('GameScene') as (Phaser.Scene & { player?: BlackKnightPlayer }) | undefined;
    return gs?.player?.skills ?? null;
  }

  private getNodePos(node: SkillTreeNodeDef): { x: number; y: number } {
    const colX = node.col === -1 ? -310 : node.col === 0 ? -145 : 20;
    const tierY = node.tier === 0 ? -164 : node.tier === 1 ? -36 : node.tier === 2 ? 74 : 182;
    return { x: colX, y: tierY };
  }

  private build(): void {
    this.backdrop = this.scene.add.rectangle(640, 360, 1280, 720, 0x05070c, 0.82)
      .setDepth(9790)
      .setInteractive()
      .setVisible(false);

    this.container = this.scene.add.container(640, 360).setDepth(9800).setVisible(false);

    const W = 940;
    const H = 560;

    const bg = this.scene.add.graphics();
    bg.fillStyle(0x0c0f15, 0.97);
    bg.fillRoundedRect(-W / 2, -H / 2, W, H, 10);
    bg.fillStyle(0x19140e, 0.98);
    bg.fillRoundedRect(-W / 2 + 2, -H / 2 + 2, W - 4, 58, { tl: 9, tr: 9, bl: 0, br: 0 });
    bg.fillStyle(0x080b10, 0.92);
    bg.fillRoundedRect(-W / 2 + 18, -H / 2 + 72, 548, H - 90, 7);
    bg.lineStyle(1, 0x5c4829, 0.65);
    bg.strokeRoundedRect(-W / 2 + 18, -H / 2 + 72, 548, H - 90, 7);
    bg.fillStyle(0x11141c, 0.95);
    bg.fillRoundedRect(W / 2 - 356, -H / 2 + 72, 338, H - 90, 7);
    bg.lineStyle(1.2, 0x8f6f39, 0.75);
    bg.strokeRoundedRect(W / 2 - 356, -H / 2 + 72, 338, H - 90, 7);
    bg.lineStyle(2, 0xc99a45, 0.92);
    bg.strokeRoundedRect(-W / 2, -H / 2, W, H, 10);
    bg.lineStyle(1, 0x6b532d, 0.5);
    bg.strokeRoundedRect(-W / 2 + 4, -H / 2 + 4, W - 8, H - 8, 8);
    bg.lineStyle(1, 0xa47f3d, 0.6);
    bg.lineBetween(-W / 2 + 14, -H / 2 + 60, W / 2 - 14, -H / 2 + 60);
    this.container.add(bg);

    if (this.scene.textures.exists('ui_gothic_divider')) {
      const div = this.scene.add.image(-145, -H / 2 + 60, 'ui_gothic_divider')
        .setDisplaySize(260, 10)
        .setAlpha(0.75);
      this.container.add(div);
    }

    const title = HDTextHelper.createText(this.scene, -W / 2 + 24, -H / 2 + 14, '⚔  CÂY KỸ NĂNG — CON ĐƯỜNG LỜI THỀ', {
      fontSize: '18px',
      fontStyle: 'bold',
      color: '#f5d996',
      stroke: '#080604',
      strokeThickness: 3
    });
    const sub = HDTextHelper.createText(this.scene, -W / 2 + 24, -H / 2 + 37, 'Mở khóa kỹ năng chủ động qua hành trình · Đầu tư Điểm Kỹ Năng vào các nhánh nội tại', {
      fontSize: '11px',
      color: '#b7ae9c'
    });
    this.container.add([title, sub]);

    this.pointsText = HDTextHelper.createText(this.scene, W / 2 - 116, -H / 2 + 30, '✦ Điểm Kỹ Năng: 1', {
      fontSize: '13px',
      fontStyle: 'bold',
      color: '#ffd970',
      stroke: '#090704',
      strokeThickness: 2
    }).setOrigin(1, 0.5);
    this.container.add(this.pointsText);

    const closeBg = this.scene.add.rectangle(W / 2 - 54, -H / 2 + 30, 82, 28, 0x261a12, 0.95)
      .setStrokeStyle(1.2, 0xc99a45, 0.9)
      .setInteractive({ useHandCursor: true });
    const closeTxt = HDTextHelper.createText(this.scene, W / 2 - 54, -H / 2 + 30, '[ESC] Đóng', {
      fontSize: '11px',
      fontStyle: 'bold',
      color: '#f2dec0'
    }).setOrigin(0.5);
    closeBg.on('pointerover', () => closeBg.setFillStyle(0x3b281a, 1));
    closeBg.on('pointerout', () => closeBg.setFillStyle(0x261a12, 0.95));
    closeBg.on('pointerdown', () => this.close());
    this.container.add([closeBg, closeTxt]);

    this.linesGfx = this.scene.add.graphics();
    this.container.add(this.linesGfx);

    const branches = [
      { label: 'BẢN NĂNG', x: -310, color: '#f5b75c' },
      { label: 'KIẾM THUẬT', x: -145, color: '#8ddedb' },
      { label: 'LỜI THỀ', x: 20, color: '#d7b3fa' }
    ];
    for (const b of branches) {
      const bt = HDTextHelper.createText(this.scene, b.x, -76, b.label, {
        fontSize: '10px',
        fontStyle: 'bold',
        color: b.color,
        backgroundColor: '#080b10',
        padding: { x: 5, y: 1 },
        stroke: '#06080c',
        strokeThickness: 2
      }).setOrigin(0.5);
      this.container.add(bt);
    }

    for (const node of SKILL_TREE_NODES) {
      const { x, y } = this.getNodePos(node);
      const frame = this.scene.add.graphics();
      const icon = this.scene.add.image(x, y, node.iconKey).setDisplaySize(32, 32);
      const lockImg = this.scene.add.image(x + 17, y + 17, SKILL_ICON_LOCKED).setDisplaySize(14, 14).setVisible(false);
      const equipBadge = HDTextHelper.createText(this.scene, x + 20, y - 20, '', {
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#14100a',
        backgroundColor: '#f5c85c',
        padding: { x: 4, y: 1 }
      }).setOrigin(0.5).setVisible(false);
      const plusBadge = HDTextHelper.createText(this.scene, x + 19, y - 19, '+', {
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#10140c',
        backgroundColor: '#66e0a3',
        padding: { x: 4, y: 0 }
      }).setOrigin(0.5).setVisible(false);
      const label = HDTextHelper.createText(this.scene, x, y + 36, node.name, {
        fontSize: '10.5px',
        fontStyle: 'bold',
        color: '#e6dcc8',
        stroke: '#06080c',
        strokeThickness: 2,
        align: 'center'
      }).setOrigin(0.5, 0);

      const hit = this.scene.add.zone(x, y, 58, 58).setInteractive({ useHandCursor: true });
      hit.on('pointerdown', () => {
        AudioManager.getInstance().playInteract();
        this.selectedNodeId = node.id;
        this.refresh();
      });

      this.container.add([frame, icon, lockImg, equipBadge, plusBadge, label, hit]);
      this.nodeViews.set(node.id, { frame, icon, lockImg, equipBadge, plusBadge, label, x, y });
    }

    const rx = W / 2 - 187;
    const topY = -H / 2 + 122;

    this.inspIconFrame = this.scene.add.graphics();
    this.inspIcon = this.scene.add.image(rx, topY, SKILL_TREE_NODES[1].iconKey).setDisplaySize(44, 44);
    this.inspTitle = HDTextHelper.createText(this.scene, rx, topY + 42, '', {
      fontSize: '17px',
      fontStyle: 'bold',
      color: '#f8e6be',
      stroke: '#080604',
      strokeThickness: 2
    }).setOrigin(0.5, 0);
    this.inspMeta = HDTextHelper.createText(this.scene, rx, topY + 66, '', {
      fontSize: '11px',
      fontStyle: 'bold',
      color: '#c9b896'
    }).setOrigin(0.5, 0);
    this.inspStatus = HDTextHelper.createText(this.scene, rx, topY + 86, '', {
      fontSize: '11px',
      fontStyle: 'bold',
      color: '#66e0a3',
      stroke: '#070a08',
      strokeThickness: 2
    }).setOrigin(0.5, 0);

    this.inspSummary = HDTextHelper.createText(this.scene, rx - 148, topY + 118, '', {
      fontSize: '12px',
      color: '#ddd3c0',
      wordWrap: { width: 296, useAdvancedWrap: true },
      lineSpacing: 4
    });

    const effBox = this.scene.add.graphics();
    effBox.fillStyle(0x090c12, 0.92);
    effBox.fillRoundedRect(rx - 152, topY + 180, 304, 74, 6);
    effBox.lineStyle(1, 0x7a5f32, 0.65);
    effBox.strokeRoundedRect(rx - 152, topY + 180, 304, 74, 6);

    const effHeader = HDTextHelper.createText(this.scene, rx - 142, topY + 188, 'HIỆU ỨNG KỸ NĂNG', {
      fontSize: '10px',
      fontStyle: 'bold',
      color: '#c8a664'
    });
    this.inspEffect = HDTextHelper.createText(this.scene, rx - 142, topY + 206, '', {
      fontSize: '12px',
      fontStyle: 'bold',
      color: '#f6ead2',
      wordWrap: { width: 284, useAdvancedWrap: true },
      lineSpacing: 3
    });

    this.inspReq = HDTextHelper.createText(this.scene, rx - 148, topY + 266, '', {
      fontSize: '11px',
      color: '#a89f90',
      wordWrap: { width: 296, useAdvancedWrap: true }
    });

    this.actionBtnContainer = this.scene.add.container(rx, topY + 332);

    this.container.add([
      this.inspIconFrame, this.inspIcon, this.inspTitle, this.inspMeta,
      this.inspStatus, this.inspSummary, effBox, effHeader, this.inspEffect,
      this.inspReq, this.actionBtnContainer
    ]);
  }

  public refresh(): void {
    const skills = this.getSkills();
    if (!skills) return;

    const avail = skills.getAvailableSkillPoints();
    const total = skills.getTotalSkillPoints();
    this.pointsText.setText(`✦ Điểm Kỹ Năng: ${avail} / ${total}`);
    this.pointsText.setColor(avail > 0 ? '#ffd970' : '#9c9385');

    this.linesGfx.clear();
    for (const node of SKILL_TREE_NODES) {
      if (!node.parentId) continue;
      const pView = this.nodeViews.get(node.parentId);
      const cView = this.nodeViews.get(node.id);
      if (!pView || !cView) continue;

      const unlocked = skills.isNodeUnlocked(node.id);
      const canUnlock = skills.canUnlockNode(node.id);
      const lineColor = unlocked ? node.color : canUnlock ? 0xc99a45 : 0x3b352c;
      const lineAlpha = unlocked ? 0.92 : canUnlock ? 0.72 : 0.55;
      const lineW = unlocked ? 3 : 1.8;

      if (unlocked) {
        this.linesGfx.lineStyle(6, node.color, 0.18);
        this.drawOrthogonalConnector(this.linesGfx, pView.x, pView.y + 26, cView.x, cView.y - 26);
      }
      this.linesGfx.lineStyle(lineW, lineColor, lineAlpha);
      this.drawOrthogonalConnector(this.linesGfx, pView.x, pView.y + 26, cView.x, cView.y - 26);
    }

    const equipped = skills.equipped;
    for (const node of SKILL_TREE_NODES) {
      const view = this.nodeViews.get(node.id);
      if (!view) continue;
      const unlocked = skills.isNodeUnlocked(node.id);
      const canUnlock = skills.canUnlockNode(node.id);
      const selected = node.id === this.selectedNodeId;

      view.frame.clear();
      const s = 52;
      const half = s / 2;
      if (selected) {
        view.frame.lineStyle(3, 0xffe49c, 0.95);
        view.frame.strokeRoundedRect(view.x - half - 4, view.y - half - 4, s + 8, s + 8, 9);
      }
      view.frame.fillStyle(unlocked ? 0x171b24 : 0x0b0d12, 0.96);
      view.frame.fillRoundedRect(view.x - half, view.y - half, s, s, 7);
      if (unlocked) {
        view.frame.fillStyle(node.color, 0.14);
        view.frame.fillRoundedRect(view.x - half + 2, view.y - half + 2, s - 4, s - 4, 5);
      }
      view.frame.lineStyle(unlocked ? 2 : 1.4, unlocked ? node.color : canUnlock ? 0x66e0a3 : 0x4f4638, unlocked ? 0.95 : 0.85);
      view.frame.strokeRoundedRect(view.x - half, view.y - half, s, s, 7);

      view.icon.setTexture(node.iconKey);
      view.icon.setAlpha(unlocked ? 1 : canUnlock ? 0.82 : 0.38);
      view.icon.setTint(unlocked || canUnlock ? 0xffffff : 0x80796d);
      view.lockImg.setVisible(!unlocked && !canUnlock);
      view.plusBadge.setVisible(canUnlock);
      view.label.setColor(unlocked ? '#f5eedc' : canUnlock ? '#a8f0c8' : '#857d70');

      if (node.kind === 'active' && node.artIndex !== undefined && unlocked) {
        const slotIdx = equipped.indexOf(node.artIndex);
        if (slotIdx === 0 || slotIdx === 1) {
          view.equipBadge.setText(slotIdx === 0 ? 'T' : 'G').setVisible(true);
        } else {
          view.equipBadge.setVisible(false);
        }
      } else {
        view.equipBadge.setVisible(false);
      }
    }

    const node = SKILL_TREE_NODES.find(n => n.id === this.selectedNodeId) || SKILL_TREE_NODES[0];
    const unlocked = skills.isNodeUnlocked(node.id);
    const canUnlock = skills.canUnlockNode(node.id);

    this.inspIconFrame.clear();
    const rx = 940 / 2 - 187;
    const topY = -560 / 2 + 122;
    this.inspIconFrame.fillStyle(0x090b10, 0.96);
    this.inspIconFrame.fillRoundedRect(rx - 32, topY - 32, 64, 64, 8);
    this.inspIconFrame.lineStyle(2, unlocked ? node.color : 0x6b5c43, 0.95);
    this.inspIconFrame.strokeRoundedRect(rx - 32, topY - 32, 64, 64, 8);

    this.inspIcon.setTexture(node.iconKey).setAlpha(unlocked || canUnlock ? 1 : 0.45);
    this.inspTitle.setText(node.name).setColor(node.colorHex);
    const kindText = node.kind === 'root' ? 'Cội Nguồn' : node.kind === 'active' ? 'Kỹ Năng Chủ Động' : `Nội Tại · Bậc ${node.tier}`;
    this.inspMeta.setText(`${node.branchLabel}  ·  ${kindText}`);

    if (unlocked) {
      this.inspStatus.setText('✔ ĐÃ MỞ KHÓA').setColor('#66e0a3');
    } else if (canUnlock) {
      this.inspStatus.setText('✦ SẴN SÀNG HỌC (1 ĐIỂM)').setColor('#ffd970');
    } else {
      this.inspStatus.setText('🔒 CHƯA MỞ KHÓA').setColor('#a0927c');
    }

    this.inspSummary.setText(node.summary);

    if (node.kind === 'active' && node.artIndex !== undefined) {
      const art = arts[node.artIndex];
      const effCost = skills.getEffectiveCost(art);
      const effCd = (skills.getEffectiveCooldown(art) / 1000).toFixed(1);
      if (art.id === 'oath') {
        const dur = skills.isNodeUnlocked('oath_resolve') ? 11 : 8;
        this.inspEffect.setText(`+15% sát thương trong ${dur}s · ${effCost} TL · Hồi ${effCd}s`);
      } else {
        const effDmg = skills.getEffectiveDamage(art);
        const effPoise = skills.getEffectivePoise(art);
        const effRad = skills.getEffectiveRadius(art);
        this.inspEffect.setText(`${effDmg}× sát thương · ${effPoise} phá giáp · Tầm ${effRad}px\nTiêu hao ${effCost} TL · Hồi ${effCd}s`);
      }
    } else {
      this.inspEffect.setText(node.effectText);
    }

    this.inspReq.setText(`Điều kiện: ${node.unlockHint}`);

    this.actionBtnContainer.removeAll(true);
    if (node.kind === 'active' && node.artIndex !== undefined && unlocked) {
      const artIdx = node.artIndex;
      const inT = equipped[0] === artIdx;
      const inG = equipped[1] === artIdx;
      this.addActionButton(-76, 0, 140, 34, inT ? '✔ Đang ở Ô [T]' : 'Trang bị Ô [T]', inT ? 0x2a3b2a : 0x261d12, inT ? 0x66e0a3 : 0xc99a45, () => {
        skills.equipArtToSlot(artIdx, 0);
        AudioManager.getInstance().playInteract();
        this.refresh();
      });
      this.addActionButton(76, 0, 140, 34, inG ? '✔ Đang ở Ô [G]' : 'Trang bị Ô [G]', inG ? 0x2a3b2a : 0x261d12, inG ? 0x66e0a3 : 0xc99a45, () => {
        skills.equipArtToSlot(artIdx, 1);
        AudioManager.getInstance().playInteract();
        this.refresh();
      });
    } else if (node.kind === 'passive' && canUnlock) {
      this.addActionButton(0, 0, 260, 38, `✦ HỌC KỸ NĂNG (${node.costPoints} ĐIỂM)`, 0x2a2010, 0xf2c94c, () => {
        if (skills.unlockNode(node.id)) {
          AudioManager.getInstance().playInteract();
          this.refresh();
        }
      });
    } else if (node.kind === 'passive' && unlocked) {
      const done = HDTextHelper.createText(this.scene, 0, 0, '✔ Nội tại này đã được kích hoạt vĩnh viễn', {
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#66e0a3'
      }).setOrigin(0.5);
      this.actionBtnContainer.add(done);
    }
  }

  private drawOrthogonalConnector(g: Phaser.GameObjects.Graphics, x1: number, y1: number, x2: number, y2: number): void {
    if (Math.abs(x1 - x2) < 2) {
      g.lineBetween(x1, y1, x2, y2);
    } else {
      const midY = Math.round((y1 + y2) / 2);
      g.beginPath();
      g.moveTo(x1, y1);
      g.lineTo(x1, midY);
      g.lineTo(x2, midY);
      g.lineTo(x2, y2);
      g.strokePath();
    }
  }

  private addActionButton(x: number, y: number, w: number, h: number, label: string, fill: number, stroke: number, onClick: () => void): void {
    const rect = this.scene.add.rectangle(x, y, w, h, fill, 0.96)
      .setStrokeStyle(1.5, stroke, 0.95)
      .setInteractive({ useHandCursor: true });
    const txt = HDTextHelper.createText(this.scene, x, y, label, {
      fontSize: '11.5px',
      fontStyle: 'bold',
      color: '#fff4da',
      stroke: '#080604',
      strokeThickness: 2
    }).setOrigin(0.5);
    rect.on('pointerover', () => rect.setFillStyle(fill + 0x101010, 1));
    rect.on('pointerout', () => rect.setFillStyle(fill, 0.96));
    rect.on('pointerdown', onClick);
    this.actionBtnContainer.add([rect, txt]);
  }

  public open(): void {
    if (this.isOpen) return;
    this.isOpen = true;
    this.backdrop.setVisible(true);
    this.container.setVisible(true);
    this.refresh();
    this.onOpenCb?.();
  }

  public close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.backdrop.setVisible(false);
    this.container.setVisible(false);
    this.onCloseCb?.();
  }

  public toggle(): void {
    if (this.isOpen) this.close();
    else this.open();
  }

  public destroy(): void {
    this.backdrop?.destroy();
    this.container?.destroy();
  }
}
