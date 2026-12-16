import * as Phaser from 'phaser';
import { arts } from '../systems/MeliodasSkills';
import { HDTextHelper } from '../utils/HDTextHelper';
import { HUDIconGenerator, SKILL_ICON_LOCKED, SKILL_ICON_TREE_BTN } from '../utils/HUDIconGenerator';
import { GOTHIC_COLORS } from './GothicTheme';
import type { BlackKnightPlayer } from '../entities/BlackKnightPlayer';

// Owned by the quick-slot container. Its visibility follows dialogue and modal policy.
export function mountSkillStrip(
  scene: Phaser.Scene,
  parent: Phaser.GameObjects.Container,
  onOpenSkillTree?: () => void
) {
  HUDIconGenerator.generateSkillIcons(scene);

  const panel = scene.add.container(306, 0);
  parent.add(panel);

  // Header bar: [Y] Đổi kỹ năng + clickable [U] Cây Kỹ Năng button + Oath buff badge
  const guideBg = scene.add.rectangle(0, -45, 140, 18, GOTHIC_COLORS.bgPanel, 0.94)
    .setOrigin(0, 0)
    .setStrokeStyle(1, GOTHIC_COLORS.bronzeMuted, 0.9);
  const guide = HDTextHelper.createText(scene, 7, -43, '[Y] Đổi kỹ năng', {
    fontSize: '10.5px',
    fontStyle: 'bold',
    color: '#efd192',
    stroke: '#070604',
    strokeThickness: 2
  });

  const treeBtnBg = scene.add.rectangle(146, -45, 146, 18, 0x1b150e, 0.94)
    .setOrigin(0, 0)
    .setStrokeStyle(1.1, 0xc99a45, 0.9)
    .setInteractive({ useHandCursor: true });
  const treeBtnIcon = scene.add.image(157, -36, SKILL_ICON_TREE_BTN).setDisplaySize(13, 13);
  const treeBtnTxt = HDTextHelper.createText(scene, 168, -43, '[U] Cây Kỹ Năng', {
    fontSize: '10.5px',
    fontStyle: 'bold',
    color: '#ffe08a',
    stroke: '#070604',
    strokeThickness: 2
  });
  const treePointDot = scene.add.circle(285, -36, 3.5, 0x66e0a3).setVisible(false);

  treeBtnBg.on('pointerover', () => {
    treeBtnBg.setFillStyle(0x2d2214, 1);
    treeBtnTxt.setColor('#fff4c4');
  });
  treeBtnBg.on('pointerout', () => {
    treeBtnBg.setFillStyle(0x1b150e, 0.94);
    treeBtnTxt.setColor('#ffe08a');
  });
  treeBtnBg.on('pointerdown', () => onOpenSkillTree?.());

  // Rich gothic hover tooltip
  const tipBg = scene.add.graphics().setVisible(false);
  const tip = HDTextHelper.createText(scene, 286, -64, '', {
    fontSize: '11.5px',
    color: '#f5ead2',
    stroke: '#070604',
    strokeThickness: 1.5,
    lineSpacing: 3
  }).setOrigin(1, 1).setVisible(false);

  panel.add([guideBg, guide, treeBtnBg, treeBtnIcon, treeBtnTxt, treePointDot, tipBg, tip]);

  let hover = -1;
  const slots = [0, 1].map((i) => {
    const x = i * 148;
    const box = scene.add.rectangle(x, -25, 144, 50, GOTHIC_COLORS.bgPanel, 0.95)
      .setOrigin(0)
      .setStrokeStyle(1.4, GOTHIC_COLORS.bronze, 0.94)
      .setInteractive({ useHandCursor: true });
    box.on('pointerover', () => { hover = i; });
    box.on('pointerout', () => { if (hover === i) hover = -1; });
    box.on('pointerdown', () => onOpenSkillTree?.());

    // Icon socket
    const socket = scene.add.rectangle(x + 24, 0, 36, 36, GOTHIC_COLORS.bgInset, 0.98)
      .setStrokeStyle(1.2, GOTHIC_COLORS.bronzeMuted, 0.92);
    const iconImg = scene.add.image(x + 24, 0, arts[i].iconKey).setDisplaySize(26, 26);
    const lockImg = scene.add.image(x + 35, 11, SKILL_ICON_LOCKED).setDisplaySize(13, 13).setVisible(false);
    const cdMask = scene.add.rectangle(x + 24, 18, 34, 34, 0x05070c, 0.65).setOrigin(0.5, 1).setVisible(false);

    // Keycap pill at top-left of icon socket
    const keyBg = scene.add.rectangle(x + 11, -13, 15, 13, 0x261c10, 0.98)
      .setStrokeStyle(1, 0xd4a952, 0.9);
    const keyTxt = HDTextHelper.createText(scene, x + 11, -13, i ? 'G' : 'T', {
      fontSize: '9.5px',
      fontStyle: 'bold',
      color: '#ffe59c'
    }).setOrigin(0.5);

    const title = HDTextHelper.createText(scene, x + 47, -19, '', {
      fontSize: '11.5px',
      fontStyle: 'bold',
      color: '#f5e4be',
      stroke: '#070604',
      strokeThickness: 2
    });
    const detail = HDTextHelper.createText(scene, x + 47, -1, '', {
      fontSize: '10.5px',
      fontStyle: 'bold',
      color: '#a8cbb7',
      stroke: '#070604',
      strokeThickness: 1.5
    });
    const lineBg = scene.add.rectangle(x + 47, 17, 90, 4, 0x07090d, 0.95).setOrigin(0, 0.5);
    const line = scene.add.rectangle(x + 47, 17, 90, 4, 0xe7b967, 0.95).setOrigin(0, 0.5);

    panel.add([box, socket, iconImg, cdMask, lockImg, keyBg, keyTxt, title, detail, lineBg, line]);
    return { box, socket, iconImg, lockImg, cdMask, title, detail, line };
  });

  let prev = '';
  let next = 0;

  const refresh = (time: number) => {
    if (time < next || !parent.visible) return;
    next = time + 90;
    const game = scene.scene.get('GameScene') as (Phaser.Scene & { player?: BlackKnightPlayer }) | undefined;
    const player = game?.player;
    if (!player?.active) return;

    const book = player.skills;
    const selection = book.equipped;
    const availPts = book.getAvailableSkillPoints();
    const key = [
      hover,
      ...selection,
      availPts,
      Math.ceil(book.oathMs / 1000),
      ...arts.map((a) => (book.unlocked(a) ? Math.ceil(book.remaining(a) / 100) : -1))
    ].join('/');
    if (key === prev) return;
    prev = key;

    guide.setText(book.oathMs ? `◆ Lời Thề ${Math.ceil(book.oathMs / 1000)}s` : '[Y] Đổi kỹ năng');
    guide.setColor(book.oathMs ? '#e5c8ff' : '#efd192');
    treePointDot.setVisible(availPts > 0);
    treeBtnTxt.setText(availPts > 0 ? `[U] Cây KN (+${availPts})` : '[U] Cây Kỹ Năng');

    tip.setVisible(hover >= 0);
    tipBg.setVisible(hover >= 0);

    slots.forEach(({ box, socket, iconImg, lockImg, cdMask, title, detail, line }, i) => {
      const art = arts[selection[i]];
      const ready = book.unlocked(art);
      const cd = book.remaining(art);
      const effCost = book.getEffectiveCost(art);
      const effCd = book.getEffectiveCooldown(art);
      const ratio = ready ? Math.max(0, Math.min(1, 1 - cd / Math.max(1, effCd))) : 0;

      box.setStrokeStyle(1.4, ready ? (cd > 0 ? 0x7c6a4a : art.color) : 0x4f4638, ready ? 0.95 : 0.7);
      socket.setStrokeStyle(1.2, ready ? art.color : 0x4a4236, ready ? 0.9 : 0.65);

      iconImg.setTexture(art.iconKey);
      iconImg.setAlpha(ready ? (cd > 0 ? 0.55 : 1) : 0.34);
      iconImg.setTint(ready ? 0xffffff : 0x80796d);
      lockImg.setVisible(!ready);

      if (ready && cd > 0) {
        cdMask.setVisible(true).setScale(1, Math.min(1, cd / Math.max(1, effCd)));
      } else {
        cdMask.setVisible(false);
      }

      title.setText(art.id === 'oath' ? 'Lời Thề' : art.name);
      title.setColor(ready ? '#f5e4be' : '#8d8578');
      detail.setText(!ready ? '🔒 Đã khóa' : `${effCost} TL · ${cd ? `${(Math.ceil(cd / 100) / 10).toFixed(1)}s` : 'Sẵn sàng'}`);
      detail.setColor(!ready ? '#8f8474' : cd > 0 ? '#f0b86c' : '#8ce0b3');
      line.setScale(ratio, 1).setFillStyle(art.color, 0.95);

      if (i === hover) {
        tip.setText([
          `✦ ${art.branch} · ${art.name}`,
          art.hint,
          `${effCost} Thể Lực · Hồi ${(effCd / 1000).toFixed(1)}s`,
          ready ? 'Nhấn [U] để mở Cây Kỹ Năng' : `Mở khóa: ${art.requires}`
        ].join('\n'));
        tipBg.clear();
        const padX = 12;
        const padY = 9;
        const bw = tip.width + padX * 2;
        const bh = tip.height + padY * 2;
        tipBg.fillStyle(0x0c0f15, 0.96);
        tipBg.fillRoundedRect(286 - bw + padX, -64 - bh + padY, bw, bh, 6);
        tipBg.lineStyle(1.3, ready ? art.color : 0x8f7242, 0.9);
        tipBg.strokeRoundedRect(286 - bw + padX, -64 - bh + padY, bw, bh, 6);
      }
    });
  };

  scene.events.on(Phaser.Scenes.Events.UPDATE, refresh);
  panel.once('destroy', () => scene.events.off(Phaser.Scenes.Events.UPDATE, refresh));
}
