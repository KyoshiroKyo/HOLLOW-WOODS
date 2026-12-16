import * as Phaser from 'phaser';
import { arts, SKILL_TREE_NODES, SkillTreeNodeDef, MeliodasSkills } from '../systems/MeliodasSkills';
import { MeliodasProgression, type EnhanceCategory } from '../systems/MeliodasProgression';
import { EquipmentSystem } from '../systems/EquipmentSystem';
import { PlayerState } from '../state/PlayerState';
import { HDTextHelper } from '../utils/HDTextHelper';
import { GOTHIC_COLORS, drawGothicPanel } from './GothicTheme';
import { HUDIconGenerator, SKILL_ICON_LOCKED } from '../utils/HUDIconGenerator';
import { AudioManager } from '../audio/AudioManager';
import type { BlackKnightPlayer } from '../entities/BlackKnightPlayer';

type ModalTab = 'skills' | 'character';

export class SkillTreeModal {
  private scene: Phaser.Scene;
  private container!: Phaser.GameObjects.Container;
  private backdrop!: Phaser.GameObjects.Rectangle;
  private skillsTabContainer!: Phaser.GameObjects.Container;
  private charTabContainer!: Phaser.GameObjects.Container;
  private linesGfx!: Phaser.GameObjects.Graphics;
  private pointsText!: Phaser.GameObjects.Text;
  private tabSkillsBtn!: Phaser.GameObjects.Text;
  private tabCharBtn!: Phaser.GameObjects.Text;
  private activeTab: ModalTab = 'skills';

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
    if (node.kind === 'canon_locked') {
      return { x: 46, y: -172 };
    }
    const colX = node.col === -1 ? -330 : node.col === 0 ? -160 : 10;
    const tierY = node.tier === 0 ? -172 : node.tier === 1 ? -76 : node.tier === 2 ? 12 : node.tier === 3 ? 100 : 188;
    return { x: colX, y: tierY };
  }

  private build(): void {
    this.backdrop = this.scene.add.rectangle(640, 360, 1280, 720, 0x05070c, 0.84)
      .setDepth(9790)
      .setInteractive()
      .setVisible(false);

    this.container = this.scene.add.container(640, 360).setDepth(9800).setVisible(false);

    const W = 960;
    const H = 580;

    const bg = this.scene.add.graphics();
    drawGothicPanel(bg, -W / 2, -H / 2, W, H, {
      fillColor: GOTHIC_COLORS.bgPanel,
      fillAlpha: 0.98,
      borderColor: GOTHIC_COLORS.bronze,
      radius: 10,
      rivets: true,
      topAccent: false
    });
    bg.fillStyle(GOTHIC_COLORS.bgPanelElevated, 0.98);
    bg.fillRoundedRect(-W / 2 + 4, -H / 2 + 4, W - 8, 58, { tl: 7, tr: 7, bl: 0, br: 0 });
    bg.lineStyle(1, GOTHIC_COLORS.bronze, 0.65);
    bg.lineBetween(-W / 2 + 14, -H / 2 + 62, W / 2 - 14, -H / 2 + 62);
    this.container.add(bg);

    const title = HDTextHelper.createText(this.scene, -W / 2 + 22, -H / 2 + 12, '⚔  NHÂN VẬT & CÂY KỸ NĂNG', {
      fontFamily: '"Noto Serif", Georgia, serif',
      fontSize: '17px',
      fontStyle: 'bold',
      color: '#f5d996',
      stroke: '#080604',
      strokeThickness: 3
    });
    this.container.add(title);

    // 2 Tab chuyển nhanh: Cây Kỹ Năng & Hồ Sơ Nhân Vật / Rèn (không tạo menu trùng lặp)
    this.tabSkillsBtn = HDTextHelper.createText(this.scene, -W / 2 + 22, -H / 2 + 37, '[1] ⚔ Cây Kỹ Năng (3 Nhánh)', {
      fontSize: '11.5px',
      fontStyle: 'bold',
      color: '#ffe082',
      stroke: '#080604',
      strokeThickness: 2
    }).setInteractive({ useHandCursor: true });
    this.tabSkillsBtn.on('pointerdown', () => {
      AudioManager.getInstance().playSampled('ui_select', 0.45);
      this.activeTab = 'skills';
      this.refresh();
    });

    this.tabCharBtn = HDTextHelper.createText(this.scene, -W / 2 + 222, -H / 2 + 37, '[2] 🛡 Thuộc Tính & Rèn Cường Hóa', {
      fontSize: '11.5px',
      fontStyle: 'bold',
      color: '#9b9487',
      stroke: '#080604',
      strokeThickness: 2
    }).setInteractive({ useHandCursor: true });
    this.tabCharBtn.on('pointerdown', () => {
      AudioManager.getInstance().playSampled('ui_select', 0.45);
      this.activeTab = 'character';
      this.refresh();
    });
    this.container.add([this.tabSkillsBtn, this.tabCharBtn]);

    this.pointsText = HDTextHelper.createText(this.scene, W / 2 - 116, -H / 2 + 30, '✦ Điểm Kỹ Năng: 1', {
      fontSize: '12.5px',
      fontStyle: 'bold',
      color: '#ffd970',
      stroke: '#090704',
      strokeThickness: 2
    }).setOrigin(1, 0.5);
    this.container.add(this.pointsText);

    const closeBg = this.scene.add.rectangle(W / 2 - 54, -H / 2 + 30, 82, 28, 0x261a12, 0.95)
      .setStrokeStyle(1.2, 0xc99a45, 0.85)
      .setInteractive({ useHandCursor: true });
    const closeLbl = HDTextHelper.createText(this.scene, W / 2 - 54, -H / 2 + 30, '[ESC] Đóng', {
      fontSize: '11px',
      fontStyle: 'bold',
      color: '#f5e4bc'
    }).setOrigin(0.5);
    closeBg.on('pointerdown', () => this.close());
    this.container.add([closeBg, closeLbl]);

    // === TAB 1: SKILLS TREE ===
    this.skillsTabContainer = this.scene.add.container(0, 0);
    const treeBg = this.scene.add.graphics();
    treeBg.fillStyle(GOTHIC_COLORS.bgInset, 0.94);
    treeBg.fillRoundedRect(-W / 2 + 16, -H / 2 + 72, 574, H - 88, 7);
    treeBg.lineStyle(1, GOTHIC_COLORS.bronzeMuted, 0.72);
    treeBg.strokeRoundedRect(-W / 2 + 16, -H / 2 + 72, 574, H - 88, 7);
    treeBg.fillStyle(GOTHIC_COLORS.bgPanelElevated, 0.96);
    treeBg.fillRoundedRect(W / 2 - 354, -H / 2 + 72, 338, H - 88, 7);
    treeBg.lineStyle(1.2, GOTHIC_COLORS.bronze, 0.82);
    treeBg.strokeRoundedRect(W / 2 - 354, -H / 2 + 72, 338, H - 88, 7);
    this.skillsTabContainer.add(treeBg);

    const branchHeaders = [
      { x: -330, label: 'BẢN NĂNG', color: '#f5b75c' },
      { x: -160, label: 'KIẾM THUẬT', color: '#8ddedb' },
      { x: 10, label: 'Ý CHÍ', color: '#d7b3fa' },
    ];
    for (const bh of branchHeaders) {
      const t = HDTextHelper.createText(this.scene, bh.x, -118, bh.label, {
        fontSize: '10px',
        fontStyle: 'bold',
        color: bh.color,
        stroke: '#06080c',
        strokeThickness: 2
      }).setOrigin(0.5);
      this.skillsTabContainer.add(t);
    }

    this.linesGfx = this.scene.add.graphics();
    this.skillsTabContainer.add(this.linesGfx);

    for (const node of SKILL_TREE_NODES) {
      const pos = this.getNodePos(node);
      const frame = this.scene.add.graphics();
      const icon = this.scene.add.image(pos.x, pos.y, node.iconKey).setDisplaySize(26, 26);
      const lockImg = this.scene.add.image(pos.x + 15, pos.y + 15, SKILL_ICON_LOCKED).setDisplaySize(13, 13);
      const equipBadge = HDTextHelper.createText(this.scene, pos.x + 16, pos.y - 16, '', {
        fontSize: '9px',
        fontStyle: 'bold',
        color: '#0b0e14',
        backgroundColor: '#f5d27a',
        padding: { x: 3, y: 1 }
      }).setOrigin(0.5).setVisible(false);
      const plusBadge = HDTextHelper.createText(this.scene, pos.x + 16, pos.y - 16, '+', {
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#061a12',
        backgroundColor: '#48d69a',
        padding: { x: 3, y: 0 }
      }).setOrigin(0.5).setVisible(false);
      const label = HDTextHelper.createText(this.scene, pos.x, pos.y + 28, node.name, {
        fontSize: '9.5px',
        fontStyle: 'bold',
        color: '#e8dec5',
        stroke: '#06080c',
        strokeThickness: 2
      }).setOrigin(0.5);

      const hit = this.scene.add.rectangle(pos.x, pos.y, 48, 48, 0x000000, 0)
        .setInteractive({ useHandCursor: true });
      hit.on('pointerdown', () => {
        AudioManager.getInstance().playSampled('ui_select', 0.45);
        this.selectedNodeId = node.id;
        this.refresh();
      });

      this.skillsTabContainer.add([frame, icon, lockImg, equipBadge, plusBadge, label, hit]);
      this.nodeViews.set(node.id, { frame, icon, lockImg, equipBadge, plusBadge, label, x: pos.x, y: pos.y });
    }

    // Inspector Panel (Right)
    const inspCx = W / 2 - 185;
    this.inspIconFrame = this.scene.add.graphics();
    this.inspIcon = this.scene.add.image(inspCx, -162, SKILL_TREE_NODES[1].iconKey).setDisplaySize(38, 38);
    this.inspTitle = HDTextHelper.createText(this.scene, inspCx, -110, '', {
      fontFamily: '"Noto Serif", Georgia, serif',
      fontSize: '15px',
      fontStyle: 'bold',
      color: '#f5d996',
      stroke: '#080604',
      strokeThickness: 2
    }).setOrigin(0.5);
    this.inspMeta = HDTextHelper.createText(this.scene, inspCx, -90, '', {
      fontSize: '10.5px',
      color: '#a9a292'
    }).setOrigin(0.5);
    this.inspStatus = HDTextHelper.createText(this.scene, inspCx, -70, '', {
      fontSize: '10.5px',
      fontStyle: 'bold',
      color: '#5fe0a8'
    }).setOrigin(0.5);
    this.inspSummary = HDTextHelper.createText(this.scene, W / 2 - 338, -46, '', {
      fontSize: '11px',
      color: '#e2dac8',
      wordWrap: { width: 306 },
      lineSpacing: 3
    });

    const effBox = this.scene.add.graphics();
    effBox.fillStyle(0x090c12, 0.94);
    effBox.fillRoundedRect(W / 2 - 338, 12, 306, 102, 5);
    effBox.lineStyle(1, 0x6b5632, 0.65);
    effBox.strokeRoundedRect(W / 2 - 338, 12, 306, 102, 5);
    const effHeader = HDTextHelper.createText(this.scene, W / 2 - 328, 20, 'HIỆU ỨNG & SO SÁNH (TRƯỚC / SAU)', {
      fontSize: '9.5px',
      fontStyle: 'bold',
      color: '#d9b56a'
    });
    this.inspEffect = HDTextHelper.createText(this.scene, W / 2 - 328, 38, '', {
      fontSize: '10.5px',
      fontStyle: 'bold',
      color: '#f7efd8',
      wordWrap: { width: 286 },
      lineSpacing: 3
    });
    this.inspReq = HDTextHelper.createText(this.scene, W / 2 - 338, 124, '', {
      fontSize: '10.5px',
      color: '#b5ab98',
      wordWrap: { width: 306 },
      lineSpacing: 3
    });

    this.actionBtnContainer = this.scene.add.container(0, 0);
    this.skillsTabContainer.add([
      this.inspIconFrame, this.inspIcon, this.inspTitle, this.inspMeta,
      this.inspStatus, this.inspSummary, effBox, effHeader, this.inspEffect,
      this.inspReq, this.actionBtnContainer
    ]);

    // === TAB 2: CHARACTER ATTRIBUTES & BLACKSMITH TEMPERING ===
    this.charTabContainer = this.scene.add.container(0, 0).setVisible(false);

    this.container.add([this.skillsTabContainer, this.charTabContainer]);
  }

  public open(initialTab: ModalTab = 'skills'): void {
    if (this.isOpen) return;
    this.isOpen = true;
    this.activeTab = initialTab;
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
    else this.open('skills');
  }

  public refresh(): void {
    const skills = this.getSkills();
    if (!skills) return;

    const avail = skills.getAvailableSkillPoints();
    const total = skills.getTotalSkillPoints();
    const attrs = MeliodasProgression.getInstance().getComputedAttributes();
    this.pointsText.setText(`Lv.${attrs.level}  ·  ✦ Điểm Kỹ Năng: ${avail} / ${total}`);

    this.tabSkillsBtn.setColor(this.activeTab === 'skills' ? '#ffe082' : '#8f887b');
    this.tabCharBtn.setColor(this.activeTab === 'character' ? '#ffe082' : '#8f887b');
    this.skillsTabContainer.setVisible(this.activeTab === 'skills');
    this.charTabContainer.setVisible(this.activeTab === 'character');

    if (this.activeTab === 'character') {
      this.renderCharacterTab();
      return;
    }

    const eq = skills.equipped;
    this.linesGfx.clear();
    for (const node of SKILL_TREE_NODES) {
      if (!node.parentId) continue;
      const pView = this.nodeViews.get(node.parentId);
      const cView = this.nodeViews.get(node.id);
      if (!pView || !cView) continue;
      const unlocked = skills.isNodeUnlocked(node.id);
      const canBuy = skills.canUnlockNode(node.id);
      const lineColor = unlocked ? node.color : canBuy ? 0x57d19b : 0x3b3f4a;
      const lineAlpha = unlocked ? 0.92 : canBuy ? 0.72 : 0.45;
      this.linesGfx.lineStyle(unlocked ? 2.4 : 1.5, lineColor, lineAlpha);
      const midY = Math.round((pView.y + cView.y) / 2);
      this.linesGfx.beginPath();
      this.linesGfx.moveTo(pView.x, pView.y + 22);
      this.linesGfx.lineTo(pView.x, midY);
      this.linesGfx.lineTo(cView.x, midY);
      this.linesGfx.lineTo(cView.x, cView.y - 22);
      this.linesGfx.strokePath();
    }

    for (const node of SKILL_TREE_NODES) {
      const v = this.nodeViews.get(node.id);
      if (!v) continue;
      const unlocked = skills.isNodeUnlocked(node.id);
      const canBuy = skills.canUnlockNode(node.id);
      const selected = node.id === this.selectedNodeId;

      v.frame.clear();
      const fillCol = unlocked ? 0x1a1c26 : canBuy ? 0x10241d : 0x0d0f15;
      const strokeCol = selected ? 0xfff0b8 : unlocked ? node.color : canBuy ? 0x48d69a : 0x454954;
      v.frame.fillStyle(fillCol, 0.98);
      v.frame.fillRoundedRect(v.x - 22, v.y - 22, 44, 44, 6);
      v.frame.lineStyle(selected ? 2.4 : 1.5, strokeCol, unlocked || selected || canBuy ? 1 : 0.55);
      v.frame.strokeRoundedRect(v.x - 22, v.y - 22, 44, 44, 6);

      v.icon.setAlpha(unlocked ? 1 : canBuy ? 0.85 : 0.32);
      v.lockImg.setVisible(!unlocked && !canBuy);
      v.plusBadge.setVisible(canBuy);
      v.label.setColor(unlocked ? '#f4ebd4' : canBuy ? '#8ef0c3' : '#7b7870');

      if (node.kind === 'active' && node.artIndex !== undefined && unlocked) {
        const slotStr = eq[0] === node.artIndex ? 'T' : eq[1] === node.artIndex ? 'G' : '';
        v.equipBadge.setText(slotStr).setVisible(Boolean(slotStr));
      } else {
        v.equipBadge.setVisible(false);
      }
    }

    const sel = SKILL_TREE_NODES.find(n => n.id === this.selectedNodeId) ?? SKILL_TREE_NODES[1];
    const selUnlocked = skills.isNodeUnlocked(sel.id);
    const selCanBuy = skills.canUnlockNode(sel.id);

    const inspCx = 960 / 2 - 185;
    this.inspIconFrame.clear();
    this.inspIconFrame.fillStyle(0x161820, 0.98);
    this.inspIconFrame.fillRoundedRect(inspCx - 28, -190, 56, 56, 7);
    this.inspIconFrame.lineStyle(2, selUnlocked ? sel.color : 0x6b675f, 0.95);
    this.inspIconFrame.strokeRoundedRect(inspCx - 28, -190, 56, 56, 7);
    this.inspIcon.setTexture(sel.iconKey).setAlpha(selUnlocked ? 1 : 0.5);

    this.inspTitle.setText(sel.name).setColor(sel.colorHex);
    const kindLbl = sel.kind === 'root' ? 'Nền Tảng' : sel.kind === 'active' ? 'Kỹ Năng Chủ Động' : sel.kind === 'canon_locked' ? 'Niêm Phong Canon' : 'Nội Tại';
    this.inspMeta.setText(`${sel.branchLabel}  ·  ${kindLbl}`);
    this.inspStatus.setText(
      sel.kind === 'canon_locked' ? '🔒 NIÊM PHONG BỞI CỔNG KÝ ỨC'
        : selUnlocked ? '✔ ĐÃ MỞ KHÓA'
        : selCanBuy ? `✦ SẴN SÀNG MỞ KHÓA (${sel.costPoints} ĐKN)`
        : '🔒 CHƯA MỞ KHÓA'
    ).setColor(selUnlocked ? '#5fe0a8' : selCanBuy ? '#ffd970' : '#d6827c');
    this.inspSummary.setText(sel.summary);

    let effTxt = sel.effectText;
    if (sel.kind === 'active' && sel.artIndex !== undefined) {
      const a = arts[sel.artIndex];
      if (a.id === 'oath') {
        const dur = skills.isNodeUnlocked('oath_resolve') ? '11s' : '8s';
        const san = skills.isNodeUnlocked('oath_vigil') ? ' · +12 Tinh Thần' : '';
        effTxt = `+15% sát thương đòn thường & trọng kích (${dur})${san}\nTiêu hao ${skills.getEffectiveCost(a)} TL · Hồi ${(skills.getEffectiveCooldown(a) / 1000).toFixed(1)}s`;
      } else {
        effTxt = `${skills.getEffectiveDamage(a)}× ST · ${skills.getEffectivePoise(a)} phá giáp · Tầm ${skills.getEffectiveRadius(a)}px\nTiêu hao ${skills.getEffectiveCost(a)} TL · Hồi ${(skills.getEffectiveCooldown(a) / 1000).toFixed(1)}s`;
      }
    }
    if (sel.beforeAfterText) {
      effTxt += `\n${sel.beforeAfterText}`;
    }
    this.inspEffect.setText(effTxt);
    this.inspReq.setText(`Điều kiện: ${sel.unlockHint}`);

    this.actionBtnContainer.removeAll(true);
    const btnY = 205;
    if (selCanBuy) {
      this.addActionButton(inspCx, btnY, 240, 34, `✦ MỞ KHÓA (${sel.costPoints} ĐKN)`, 0x1f4d3a, 0x5fe0a8, () => {
        if (skills.unlockNode(sel.id)) {
          AudioManager.getInstance().playSampled('ui_confirm', 0.75);
          this.refresh();
        }
      });
    } else if (sel.kind === 'active' && sel.artIndex !== undefined && selUnlocked) {
      const artIdx = sel.artIndex;
      const inT = eq[0] === artIdx;
      const inG = eq[1] === artIdx;
      this.addActionButton(inspCx - 74, btnY, 138, 32, inT ? '✔ Đang ở Ô [T]' : 'Trang bị Ô [T]', inT ? 0x1e382e : 0x261e12, inT ? 0x5fe0a8 : 0xd9a84c, () => {
        skills.equipArtToSlot(artIdx, 0);
        AudioManager.getInstance().playSampled('ui_confirm', 0.65);
        this.refresh();
      });
      this.addActionButton(inspCx + 74, btnY, 138, 32, inG ? '✔ Đang ở Ô [G]' : 'Trang bị Ô [G]', inG ? 0x1e382e : 0x261e12, inG ? 0x5fe0a8 : 0xd9a84c, () => {
        skills.equipArtToSlot(artIdx, 1);
        AudioManager.getInstance().playSampled('ui_confirm', 0.65);
        this.refresh();
      });
    }
  }

  private renderCharacterTab(): void {
    this.charTabContainer.removeAll(true);
    const W = 960;
    const H = 580;
    const prog = MeliodasProgression.getInstance();
    const attrs = prog.getComputedAttributes();
    const ps = PlayerState.getInstance();
    const identity = ps.getPlayerDisplayIdentity();
    const eqSys = EquipmentSystem.getInstance();
    const equipped = eqSys.getAllEquipped();

    const g = this.scene.add.graphics();
    // Left column: Level, EXP & 8 Unified RPG Attributes
    g.fillStyle(0x090c12, 0.94);
    g.fillRoundedRect(-W / 2 + 18, -H / 2 + 74, 446, H - 92, 7);
    g.lineStyle(1.1, 0x6b5632, 0.72);
    g.strokeRoundedRect(-W / 2 + 18, -H / 2 + 74, 446, H - 92, 7);

    // Right column: Equipped Gear + Blacksmith Tempering (+0 -> +3)
    g.fillStyle(0x10141d, 0.95);
    g.fillRoundedRect(-W / 2 + 480, -H / 2 + 74, 462, H - 92, 7);
    g.lineStyle(1.1, 0x8f6f39, 0.75);
    g.strokeRoundedRect(-W / 2 + 480, -H / 2 + 74, 462, H - 92, 7);

    // EXP Progress bar
    const expX = -W / 2 + 36;
    const expY = -H / 2 + 148;
    const expW = 410;
    const expRatio = attrs.nextLevelExp > 0 ? Math.min(1, attrs.exp / attrs.nextLevelExp) : 1;
    g.fillStyle(0x06080d, 1);
    g.fillRoundedRect(expX, expY, expW, 12, 4);
    g.fillStyle(0xd9a84c, 0.95);
    g.fillRoundedRect(expX + 1, expY + 1, Math.max(4, Math.round((expW - 2) * expRatio)), 10, 3);
    g.lineStyle(1, 0x8a6d3b, 0.8);
    g.strokeRoundedRect(expX, expY, expW, 12, 4);
    this.charTabContainer.add(g);

    const lx = -W / 2 + 36;
    const ly = -H / 2 + 88;
    this.charTabContainer.add(HDTextHelper.createText(this.scene, lx, ly, identity.hudBadge.toUpperCase(), {
      fontFamily: '"Noto Serif", Georgia, serif',
      fontSize: '15px',
      fontStyle: 'bold',
      color: identity.isRevealed ? '#ffd473' : '#f4e3bd'
    }));
    const expStr = attrs.nextLevelExp > 0 ? `Cấp ${attrs.level}   ·   EXP: ${attrs.exp} / ${attrs.nextLevelExp}` : `Cấp ${attrs.level} (TỐI ĐA)`;
    this.charTabContainer.add(HDTextHelper.createText(this.scene, lx, ly + 26, expStr, {
      fontSize: '12px',
      fontStyle: 'bold',
      color: '#ffe082'
    }));
    this.charTabContainer.add(HDTextHelper.createText(this.scene, lx, ly + 44, `Điểm kỹ năng thưởng từ Cấp độ: +${attrs.bonusSkillPointsFromLevel} ĐKN (mỗi 2 cấp +1)`, {
      fontSize: '10px',
      color: '#a89f90'
    }));

    this.charTabContainer.add(HDTextHelper.createText(this.scene, lx, ly + 86, '✦ CHỈ SỐ TỔNG HỢP (BASE + CẤP + CÂY KN + TRANG BỊ + RÈN)', {
      fontSize: '10px',
      fontStyle: 'bold',
      color: '#d9b56a'
    }));

    const statRows = [
      ['❤ Sinh Lực Tối Đa (HP)', `${attrs.maxHp}`],
      ['⚡ Thể Lực Tối Đa (Stamina)', `${attrs.maxStamina}`],
      ['⚔ Công Kích (Attack Power)', `${attrs.attackPower} (Tôi Kiếm +${attrs.bladeTier})`],
      ['🛡 Phòng Thủ (Defense)', `${attrs.defense} (Gia Cố Giáp +${attrs.armorTier})`],
      ['💥 Phá Giáp (Poise)', `${attrs.poise}`],
      ['🎯 Tỷ Lệ Chí Mạng (Crit)', `${attrs.critChancePct}% (1.35× ST)`],
      ['🧠 Kháng Tinh Thần (Sanity)', `${attrs.sanityResistPct}%`],
      ['🥾 Hệ Số Tốc Độ', `${attrs.moveSpeedPct}%`],
    ];
    statRows.forEach(([k, v], idx) => {
      const rowY = ly + 112 + idx * 31;
      this.charTabContainer.add(HDTextHelper.createText(this.scene, lx, rowY, k, { fontSize: '11.5px', color: '#cfc7b5' }));
      this.charTabContainer.add(HDTextHelper.createText(this.scene, lx + 408, rowY, v, {
        fontSize: '11.5px', fontStyle: 'bold', color: '#f7efd8'
      }).setOrigin(1, 0));
    });

    // Right column: Equipped Gear + Blacksmith Enhancement (+0 -> +3)
    const rx = -W / 2 + 498;
    const ry = -H / 2 + 88;
    this.charTabContainer.add(HDTextHelper.createText(this.scene, rx, ry, '🎒 TRANG BỊ ĐANG MANG', {
      fontSize: '12px', fontStyle: 'bold', color: '#f5d996'
    }));
    const slotLabels: Array<[keyof typeof equipped, string]> = [
      ['body', 'Áo Choàng'],
      ['feet', 'Giày Ủng'],
      ['back', 'Hành Trang'],
      ['charm', 'Bùa Hộ Mệnh'],
    ];
    slotLabels.forEach(([slot, lbl], idx) => {
      const id = equipped[slot];
      const def = id ? eqSys.getEquipmentDef(id) : undefined;
      const rarityMap = { common: 'Thường', rare: 'Hiếm', relic: 'Cổ Vật', legacy: 'Di Sản' };
      const rTxt = def?.rarity ? ` [${rarityMap[def.rarity]}]` : '';
      const val = def ? `${def.name}${rTxt}` : '— Trống —';
      this.charTabContainer.add(HDTextHelper.createText(this.scene, rx, ry + 26 + idx * 24, `${lbl}: ${val}`, {
        fontSize: '11px', color: def ? '#e8e0cc' : '#736d64'
      }));
    });

    // Blacksmith Tempering Section
    const forgeY = ry + 142;
    this.charTabContainer.add(HDTextHelper.createText(this.scene, rx, forgeY, '🔨 RÈN CƯỜNG HÓA TRANG BỊ (NGUYÊN LIỆU KHÁM PHÁ Q4)', {
      fontSize: '11px', fontStyle: 'bold', color: '#f5b75c'
    }));

    const renderEnhanceCard = (cat: EnhanceCategory, cardY: number, titleTxt: string, curTier: number) => {
      const recipe = prog.getNextEnhancementRecipe(cat);
      const can = prog.canEnhance(cat);
      const cg = this.scene.add.graphics();
      cg.fillStyle(0x090c13, 0.94);
      cg.fillRoundedRect(rx, cardY, 426, 118, 6);
      cg.lineStyle(1, can ? 0x5fe0a8 : 0x5c4a2d, 0.8);
      cg.strokeRoundedRect(rx, cardY, 426, 118, 6);
      this.charTabContainer.add(cg);

      this.charTabContainer.add(HDTextHelper.createText(this.scene, rx + 12, cardY + 10, `${titleTxt} — Hiện tại: +${curTier} / +3`, {
        fontSize: '12px', fontStyle: 'bold', color: '#f7e5b7'
      }));
      if (!recipe) {
        this.charTabContainer.add(HDTextHelper.createText(this.scene, rx + 12, cardY + 38, '✔ Đã đạt bậc cường hóa tối đa (+3)!', {
          fontSize: '11px', fontStyle: 'bold', color: '#5fe0a8'
        }));
      } else {
        const matLine = recipe.materials.map(m => `${m.label}: ${ps.getItemCount(m.itemId)}/${m.qty}`).join('  ·  ');
        this.charTabContainer.add(HDTextHelper.createText(this.scene, rx + 12, cardY + 32, `Cấp kế: ${recipe.label}  →  ${recipe.effectSummary}`, {
          fontSize: '10.5px', color: '#d8ceb8', wordWrap: { width: 402 }
        }));
        this.charTabContainer.add(HDTextHelper.createText(this.scene, rx + 12, cardY + 54, `Nguyên liệu: ${matLine}`, {
          fontSize: '10px', color: can ? '#7dffb3' : '#e09a7a'
        }));
        const bBg = this.scene.add.rectangle(rx + 92, cardY + 92, 160, 28, can ? 0x1f4d3a : 0x1c1e26, 0.95)
          .setStrokeStyle(1.2, can ? 0x5fe0a8 : 0x5c5850, 0.9)
          .setInteractive({ useHandCursor: can });
        const bTxt = HDTextHelper.createText(this.scene, rx + 92, cardY + 92, can ? `🔨 RÈN LÊN +${recipe.tier}` : 'Thiếu nguyên liệu', {
          fontSize: '10.5px', fontStyle: 'bold', color: can ? '#ffffff' : '#8a857c'
        }).setOrigin(0.5);
        if (can) {
          bBg.on('pointerdown', () => {
            const res = prog.performEnhance(cat);
            AudioManager.getInstance().playSampled(res.ok ? 'ui_confirm' : 'ui_cancel', 0.72);
            const ui = this.scene as unknown as { showPopupMessage?(m: string): void; redrawStats?(): void };
            ui.showPopupMessage?.(res.msg);
            ui.redrawStats?.();
            this.refresh();
          });
        }
        this.charTabContainer.add([bBg, bTxt]);
      }
    };

    renderEnhanceCard('blade', forgeY + 26, '⚔ Tôi Luyện Kiếm Đen', attrs.bladeTier);
    renderEnhanceCard('armor', forgeY + 158, '🛡 Gia Cố Giáp Hắc Thiết', attrs.armorTier);
  }

  private addActionButton(
    x: number, y: number, w: number, h: number, label: string,
    fill: number, stroke: number, onClick: () => void
  ): void {
    const bg = this.scene.add.rectangle(x, y, w, h, fill, 0.96)
      .setStrokeStyle(1.4, stroke, 0.92)
      .setInteractive({ useHandCursor: true });
    const txt = HDTextHelper.createText(this.scene, x, y, label, {
      fontSize: '11px',
      fontStyle: 'bold',
      color: '#fbf3de'
    }).setOrigin(0.5);
    bg.on('pointerdown', onClick);
    this.actionBtnContainer.add([bg, txt]);
  }

  public destroy(): void {
    this.backdrop?.destroy();
    this.container?.destroy();
  }
}
