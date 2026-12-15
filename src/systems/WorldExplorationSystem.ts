import * as Phaser from 'phaser';
import {
  Q4_EXPLORATION_PUZZLES,
  Q4_COLLECTIBLES,
  Q4_SECRET_AREAS,
  type ExplorationPuzzleSpec,
  type ExplorationCollectibleSpec,
} from '../data/worldExplorationData';
import { PlayerState } from '../state/PlayerState';
import { AudioManager } from '../audio/AudioManager';
import type { ZoneId } from '../types';

const DIR_SYMBOLS = ['↑', '→', '↓', '←'] as const;
const DIR_NAMES = ['Bắc ↑', 'Đông →', 'Nam ↓', 'Tây ←'] as const;

interface PuzzleRuntime {
  spec: ExplorationPuzzleSpec;
  sequence: string[];
  /** Per-node state (0-3 for mechanism dials, 0/1 for lit soulfire/rune/bell) */
  nodeStates: Map<string, number>;
  clueContainer: Phaser.GameObjects.Container;
  nodeContainers: Map<string, {
    container: Phaser.GameObjects.Container;
    glow: Phaser.GameObjects.Graphics;
    labelText: Phaser.GameObjects.Text;
    symbolText: Phaser.GameObjects.Text;
  }>;
}

interface CollectibleRuntime {
  spec: ExplorationCollectibleSpec;
  container: Phaser.GameObjects.Container;
  glow: Phaser.GameObjects.Graphics;
}

export interface ExplorationPromptInfo {
  x: number;
  y: number;
  label: string;
  dist: number;
}

export interface ExplorationSummary {
  puzzlesSolved: number;
  puzzlesTotal: number;
  collectiblesFound: number;
  collectiblesTotal: number;
  secretsFound: number;
  secretsTotal: number;
  puzzles: Array<{ id: string; name: string; zoneId: ZoneId; type: string; solved: boolean; hint: string }>;
  secrets: Array<{ id: string; name: string; zoneId: ZoneId; discovered: boolean }>;
}

/**
 * HW-DEV05-Q4 (M6–M9): Hệ thống Giải Đố 5 Loại, Thu Thập Cổ Vật & Khu Vực Bí Mật
 * - Lưu bền vững bằng PlayerState.flags (Save Schema 3, không phá vỡ cấu trúc lưu)
 * - Chống nhận trùng vật phẩm khi Save/Continue hoặc chuyển vùng
 * - Có phản hồi hình ảnh (vòng sóng âm & ký hiệu) cho người chơi tắt âm thanh
 */
export class WorldExplorationSystem {
  private readonly scene: Phaser.Scene;
  private readonly playerState: PlayerState;
  private readonly puzzles = new Map<string, PuzzleRuntime>();
  private readonly collectibles = new Map<string, CollectibleRuntime>();
  private readonly secretMarkers = new Map<string, Phaser.GameObjects.Graphics>();
  private activeZoneId: ZoneId | null = null;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.playerState = PlayerState.getInstance();
    this.buildAllEntities();
  }

  private buildAllEntities(): void {
    for (const spec of Q4_EXPLORATION_PUZZLES) {
      this.createPuzzleVisuals(spec);
    }
    for (const col of Q4_COLLECTIBLES) {
      this.createCollectibleVisuals(col);
    }
    for (const sec of Q4_SECRET_AREAS) {
      const g = this.scene.add.graphics();
      g.setDepth(Math.floor(sec.y) - 6);
      g.setVisible(false);
      this.secretMarkers.set(sec.id, g);
    }
  }

  private createPuzzleVisuals(spec: ExplorationPuzzleSpec): void {
    const solved = this.playerState.hasFlag(spec.solvedFlag);
    const nodeStates = new Map<string, number>();

    // Clue stone tablet
    const clueContainer = this.scene.add.container(spec.cluePos.x, spec.cluePos.y);
    const cg = this.scene.add.graphics();
    cg.fillStyle(0x161a24, 0.94);
    cg.fillRoundedRect(-10, -24, 20, 24, 3);
    cg.lineStyle(1.4, 0xc9a86a, 0.9);
    cg.strokeRoundedRect(-10, -24, 20, 24, 3);
    cg.fillStyle(0xe8d5a3, 0.85);
    cg.fillRect(-5, -18, 10, 2);
    cg.fillRect(-6, -13, 12, 2);
    cg.fillRect(-4, -8, 8, 2);
    clueContainer.add(cg);
    clueContainer.setDepth(Math.floor(spec.cluePos.y));
    clueContainer.setVisible(false);

    const nodeContainers = new Map<string, {
      container: Phaser.GameObjects.Container;
      glow: Phaser.GameObjects.Graphics;
      labelText: Phaser.GameObjects.Text;
      symbolText: Phaser.GameObjects.Text;
    }>();

    for (const n of spec.nodes) {
      // Mechanisms start rotated away from solution so player must align them
      const initialState = spec.type === 'mechanism'
        ? (solved ? n.cueValue : (n.cueValue + 2) % 4)
        : (solved ? 1 : 0);
      nodeStates.set(n.id, initialState);

      const container = this.scene.add.container(n.x, n.y);
      const glow = this.scene.add.graphics();
      const base = this.scene.add.graphics();
      if (spec.type === 'bell') {
        // Gothic hanging bronze bell stand
        base.fillStyle(0x2a2118, 1);
        base.fillRect(-11, -30, 3, 30);
        base.fillRect(8, -30, 3, 30);
        base.fillRect(-12, -31, 24, 4);
        base.fillStyle(0xc89b3c, 1);
        base.fillRoundedRect(-7, -24, 14, 15, 5);
        base.fillStyle(0xf0d07a, 0.9);
        base.fillRect(-8, -11, 16, 3);
      } else if (spec.type === 'mechanism') {
        // Ancient stone dial plinth
        base.fillStyle(0x252b36, 1);
        base.fillRoundedRect(-12, -26, 24, 26, 4);
        base.lineStyle(1.4, 0x8ea0b5, 0.9);
        base.strokeRoundedRect(-12, -26, 24, 26, 4);
      } else if (spec.type === 'soulfire') {
        // Soulfire brazier
        base.fillStyle(0x1b2230, 1);
        base.fillRoundedRect(-10, -18, 20, 18, 4);
        base.lineStyle(1.2, 0x66d9ef, 0.75);
        base.strokeRoundedRect(-10, -18, 20, 18, 4);
      } else {
        // Carved rune monolith / environmental cairn
        base.fillStyle(0x202630, 1);
        base.fillRoundedRect(-10, -28, 20, 28, 4);
        base.lineStyle(1.3, n.color, 0.85);
        base.strokeRoundedRect(-10, -28, 20, 28, 4);
      }

      const displaySym = spec.type === 'mechanism' ? DIR_SYMBOLS[initialState] : n.symbol;
      const symbolText = this.scene.add.text(0, spec.type === 'soulfire' ? -10 : -16, displaySym, {
        fontFamily: '"Noto Serif", Georgia, serif',
        fontSize: '12px',
        fontStyle: 'bold',
        color: solved ? '#7dffb3' : '#f4e4bc',
        stroke: '#090b10',
        strokeThickness: 3,
      }).setOrigin(0.5);

      const labelText = this.scene.add.text(0, -36, n.label, {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '9px',
        color: '#d8cfb8',
        stroke: '#07090e',
        strokeThickness: 2,
      }).setOrigin(0.5).setVisible(false);

      container.add([glow, base, symbolText, labelText]);
      container.setDepth(Math.floor(n.y));
      container.setVisible(false);

      nodeContainers.set(n.id, { container, glow, labelText, symbolText });
    }

    const rt: PuzzleRuntime = { spec, sequence: [], nodeStates, clueContainer, nodeContainers };
    this.puzzles.set(spec.id, rt);
    this.refreshPuzzleGlow(rt);
  }

  private createCollectibleVisuals(col: ExplorationCollectibleSpec): void {
    const container = this.scene.add.container(col.x, col.y);
    const glow = this.scene.add.graphics();
    const chest = this.scene.add.graphics();
    if (col.category === 'treasure' || col.category === 'relic' || col.category === 'memory') {
      chest.fillStyle(0x3a2618, 1);
      chest.fillRoundedRect(-9, -14, 18, 13, 3);
      chest.lineStyle(1.2, 0xd4af37, 0.95);
      chest.strokeRoundedRect(-9, -14, 18, 13, 3);
      chest.fillStyle(0xf5d76e, 1);
      chest.fillRect(-2, -10, 4, 4);
    } else {
      chest.fillStyle(col.color, 0.95);
      chest.fillCircle(0, -8, 6);
      chest.lineStyle(1.2, 0xfff8e1, 0.9);
      chest.strokeCircle(0, -8, 6);
    }
    container.add([glow, chest]);
    container.setDepth(Math.floor(col.y));
    container.setVisible(false);
    this.collectibles.set(col.id, { spec: col, container, glow });
  }

  private refreshPuzzleGlow(rt: PuzzleRuntime): void {
    const solved = this.playerState.hasFlag(rt.spec.solvedFlag);
    for (const n of rt.spec.nodes) {
      const ui = rt.nodeContainers.get(n.id);
      if (!ui) continue;
      const st = rt.nodeStates.get(n.id) ?? 0;
      ui.glow.clear();
      if (solved || (rt.spec.type !== 'mechanism' && st > 0)) {
        ui.glow.fillStyle(solved ? 0x58d68d : n.color, 0.28);
        ui.glow.fillCircle(0, -14, 18);
      } else if (rt.spec.type === 'mechanism' && st === n.cueValue) {
        ui.glow.fillStyle(0xf5d76e, 0.24);
        ui.glow.fillCircle(0, -14, 16);
      }
      if (rt.spec.type === 'mechanism') {
        ui.symbolText.setText(DIR_SYMBOLS[st]);
        ui.symbolText.setColor(solved ? '#7dffb3' : (st === n.cueValue ? '#ffe082' : '#d8cfb8'));
      } else {
        ui.symbolText.setColor(solved ? '#7dffb3' : (st > 0 ? '#ffffff' : '#f4e4bc'));
      }
    }
  }

  public update(
    zoneId: ZoneId,
    playerX: number,
    playerY: number,
    isLanternOn: boolean,
    isNight: boolean,
    time: number
  ): void {
    if (this.activeZoneId !== zoneId) {
      this.activeZoneId = zoneId;
      for (const rt of this.puzzles.values()) {
        const vis = rt.spec.zoneId === zoneId;
        rt.clueContainer.setVisible(vis);
        for (const ui of rt.nodeContainers.values()) {
          ui.container.setVisible(vis);
        }
      }
      for (const col of this.collectibles.values()) {
        const vis = col.spec.zoneId === zoneId && !this.playerState.hasFlag(col.spec.flag);
        col.container.setVisible(vis);
      }
      for (const sec of Q4_SECRET_AREAS) {
        const g = this.secretMarkers.get(sec.id);
        if (g) g.setVisible(sec.zoneId === zoneId);
      }
    }

    const pulse = 0.55 + 0.35 * Math.sin(time * 0.005);

    // Update puzzles in active zone
    for (const rt of this.puzzles.values()) {
      if (rt.spec.zoneId !== zoneId) continue;
      const solved = this.playerState.hasFlag(rt.spec.solvedFlag);
      for (const n of rt.spec.nodes) {
        const ui = rt.nodeContainers.get(n.id);
        if (!ui) continue;
        const d = Math.hypot(playerX - n.x, playerY - n.y);
        if (rt.spec.requiresLantern && !solved) {
          const revealed = isLanternOn && d <= 165;
          ui.container.setAlpha(revealed ? 1 : 0.16);
          ui.labelText.setVisible(revealed && d <= 86);
        } else {
          ui.container.setAlpha(1);
          ui.labelText.setVisible(d <= 84);
        }
      }
    }

    // Update collectibles in active zone
    for (const col of this.collectibles.values()) {
      if (col.spec.zoneId !== zoneId) continue;
      if (this.playerState.hasFlag(col.spec.flag)) {
        if (col.container.visible) col.container.setVisible(false);
        continue;
      }
      if (!col.container.visible) col.container.setVisible(true);
      col.glow.clear();
      const glowAlpha = col.spec.nightOnlyGlow ? (isNight ? 0.38 * pulse : 0.10) : 0.24 * pulse;
      col.glow.fillStyle(col.spec.color, glowAlpha);
      col.glow.fillCircle(0, -8, 14);
    }

    // Check secret area discoveries + draw subtle environmental sigil ring
    for (const sec of Q4_SECRET_AREAS) {
      if (sec.zoneId !== zoneId) continue;
      const discovered = this.playerState.hasFlag(sec.flag);
      const g = this.secretMarkers.get(sec.id);
      if (g) {
        g.clear();
        const showSigil = discovered || (sec.nightOnlySign ? isNight : true);
        if (showSigil) {
          g.lineStyle(1.2, discovered ? 0x7dffb3 : 0xd4af37, discovered ? 0.22 : 0.28 * pulse);
          g.strokeCircle(sec.x, sec.y, 24);
        }
      }
      if (!discovered) {
        const dist = Math.hypot(playerX - sec.x, playerY - sec.y);
        if (dist <= sec.radius) {
          this.playerState.setFlag(sec.flag);
          if (sec.rewardLoreId) {
            this.playerState.unlockLore(sec.rewardLoreId);
          }
          AudioManager.getInstance().playSampled('ui_confirm', 0.72);
          this.scene.events.emit('show_toast', `✨ PHÁT HIỆN BÍ MẬT: ${sec.name} — ${sec.subtitle}`);
          this.scene.events.emit('secret_area_discovered', sec);
        }
      }
    }
  }

  public getNearestPrompt(zoneId: ZoneId, playerX: number, playerY: number, isLanternOn: boolean): ExplorationPromptInfo | null {
    let best: ExplorationPromptInfo | null = null;
    const consider = (x: number, y: number, label: string, maxDist: number) => {
      const dist = Math.hypot(playerX - x, playerY - y);
      if (dist <= maxDist && (!best || dist < best.dist)) {
        best = { x, y, label, dist };
      }
    };

    for (const col of this.collectibles.values()) {
      if (col.spec.zoneId !== zoneId || this.playerState.hasFlag(col.spec.flag)) continue;
      consider(col.spec.x, col.spec.y - 18, `[E] Thu thập ${col.spec.name}`, 58);
    }

    for (const rt of this.puzzles.values()) {
      if (rt.spec.zoneId !== zoneId) continue;
      consider(rt.spec.cluePos.x, rt.spec.cluePos.y - 26, `[E] Đọc ${rt.spec.clueTitle}`, 58);
      if (this.playerState.hasFlag(rt.spec.solvedFlag)) continue;
      for (const n of rt.spec.nodes) {
        if (rt.spec.requiresLantern && !isLanternOn) {
          consider(n.x, n.y - 24, `[F] Soi sáng ${n.label}`, 64);
        } else {
          const verb = rt.spec.type === 'bell' ? 'Gõ' : rt.spec.type === 'mechanism' ? 'Xoay' : rt.spec.type === 'soulfire' ? 'Thắp' : 'Chạm';
          consider(n.x, n.y - 26, `[E] ${verb} ${n.label}`, 60);
        }
      }
    }

    return best;
  }

  public tryInteract(zoneId: ZoneId, playerX: number, playerY: number, isLanternOn: boolean): boolean {
    // 1. Collectibles first (never duplicate thanks to persistent flag!)
    for (const col of this.collectibles.values()) {
      if (col.spec.zoneId !== zoneId || this.playerState.hasFlag(col.spec.flag)) continue;
      if (Math.hypot(playerX - col.spec.x, playerY - col.spec.y) <= 60) {
        this.playerState.setFlag(col.spec.flag);
        this.playerState.addItem(col.spec.itemId, col.spec.qty);
        if (col.spec.loreId) this.playerState.unlockLore(col.spec.loreId);
        col.container.setVisible(false);
        AudioManager.getInstance().playSampled('ui_confirm', 0.65);
        this.scene.events.emit('show_toast', `🎒 Đã thu thập: ${col.spec.name} (+${col.spec.qty})`);
        return true;
      }
    }

    // 2. Puzzles & Clue tablets — pick the TRUE closest target (clue tablet vs puzzle node)
    // so a nearby clue tablet NEVER hijacks a puzzle node the player is standing right on.
    for (const rt of this.puzzles.values()) {
      if (rt.spec.zoneId !== zoneId) continue;
      const clueDist = Math.hypot(playerX - rt.spec.cluePos.x, playerY - rt.spec.cluePos.y);
      let closestNode = null as (typeof rt.spec.nodes)[number] | null;
      let closestDist = 62;
      for (const cand of rt.spec.nodes) {
        const d = Math.hypot(playerX - cand.x, playerY - cand.y);
        if (d <= closestDist) {
          closestDist = d;
          closestNode = cand;
        }
      }
      if (clueDist <= 60 && (!closestNode || clueDist < closestDist)) {
        AudioManager.getInstance().playSampled('interact', 0.65);
        this.scene.events.emit('show_toast', `📜 ${rt.spec.clueTitle}: ${rt.spec.clueText}`);
        return true;
      }
      if (closestNode) {
        const n = closestNode;

        if (this.playerState.hasFlag(rt.spec.solvedFlag)) {
          this.scene.events.emit('show_toast', `✨ Câu đố "${rt.spec.name}" đã được giải mã hoàn toàn.`);
          return true;
        }

        if (rt.spec.requiresLantern && !isLanternOn) {
          this.scene.events.emit('show_toast', '💡 Ấn ký Linh Hỏa bị sương che khuất! Hãy bật Vòng Sáng Hộ Tâm [F] trước.');
          return true;
        }

        if (rt.spec.type === 'bell') {
          this.playBellVisualWave(n.x, n.y - 16, n.cueValue, n.color);
          AudioManager.getInstance().playSampled('interact', 0.72, 0.8 + n.cueValue * 0.16);
        } else {
          AudioManager.getInstance().playSampled('interact', 0.65);
        }

        if (rt.spec.type === 'mechanism') {
          const next = ((rt.nodeStates.get(n.id) ?? 0) + 1) % 4;
          rt.nodeStates.set(n.id, next);
          this.refreshPuzzleGlow(rt);
          const allMatched = rt.spec.nodes.every(node => rt.nodeStates.get(node.id) === node.cueValue);
          if (allMatched) {
            this.completePuzzle(rt);
          } else {
            this.scene.events.emit('show_toast', `⚙️ ${n.label} xoay về hướng ${DIR_NAMES[next]}.`);
          }
          return true;
        }

        if (rt.spec.type === 'soulfire') {
          rt.nodeStates.set(n.id, 1);
          this.refreshPuzzleGlow(rt);
          const litCount = rt.spec.nodes.filter(node => (rt.nodeStates.get(node.id) ?? 0) > 0).length;
          if (litCount >= rt.spec.nodes.length) {
            this.completePuzzle(rt);
          } else {
            this.scene.events.emit('show_toast', `🔥 Đã thắp ${n.label} (${litCount}/${rt.spec.nodes.length}).`);
          }
          return true;
        }

        // Sequence puzzles (rune, bell, environmental)
        const seq = rt.spec.expectedSequence ?? rt.spec.nodes.map(x => x.id);
        const expected = seq[rt.sequence.length];
        if (n.id === expected) {
          rt.sequence.push(n.id);
          rt.nodeStates.set(n.id, 1);
          this.refreshPuzzleGlow(rt);
          if (rt.sequence.length >= seq.length) {
            this.completePuzzle(rt);
          } else {
            this.scene.events.emit('show_toast', `✨ Kích hoạt đúng ${n.label} (${rt.sequence.length}/${seq.length}).`);
          }
        } else {
          // Wrong order -> safe reset with clear visual flash
          rt.sequence = [];
          for (const node of rt.spec.nodes) rt.nodeStates.set(node.id, 0);
          this.refreshPuzzleGlow(rt);
          this.playWrongFlash(n.x, n.y - 16);
          AudioManager.getInstance().playSampled('ui_cancel', 0.65);
          this.scene.events.emit('show_toast', `❌ Sai thứ tự "${rt.spec.name}"! Cơ quan đã đặt lại an toàn — hãy xem bia manh mối.`);
        }
        return true;
      }
    }

    return false;
  }

  private completePuzzle(rt: PuzzleRuntime): void {
    this.playerState.setFlag(rt.spec.solvedFlag);
    this.playerState.addItem(rt.spec.rewardItemId, rt.spec.rewardQty);
    if (rt.spec.rewardLoreId) {
      this.playerState.unlockLore(rt.spec.rewardLoreId);
    }
    this.refreshPuzzleGlow(rt);
    AudioManager.getInstance().playSampled('ui_confirm', 0.85);
    this.scene.events.emit('show_toast', `🎉 GIẢI ĐỐ THÀNH CÔNG: ${rt.spec.name}! Nhận: ${rt.spec.rewardSummary}`);
    this.scene.events.emit('exploration_puzzle_solved', rt.spec);
  }

  private playBellVisualWave(x: number, y: number, ringCount: number, color: number): void {
    for (let i = 0; i < ringCount; i++) {
      this.scene.time.delayedCall(i * 150, () => {
        const ring = this.scene.add.circle(x, y, 8, color, 0).setStrokeStyle(2, color, 0.95).setDepth(Math.floor(y) + 200);
        this.scene.tweens.add({
          targets: ring,
          scale: 3.4 + i * 0.45,
          alpha: 0,
          duration: 520,
          ease: 'Cubic.easeOut',
          onComplete: () => ring.destroy(),
        });
      });
    }
  }

  private playWrongFlash(x: number, y: number): void {
    const ring = this.scene.add.circle(x, y, 10, 0xff4757, 0.25).setStrokeStyle(2, 0xff4757, 0.95).setDepth(Math.floor(y) + 200);
    this.scene.tweens.add({
      targets: ring,
      scale: 2.6,
      alpha: 0,
      duration: 360,
      onComplete: () => ring.destroy(),
    });
  }

  public static getExplorationSummary(): ExplorationSummary {
    const state = PlayerState.getInstance();
    const puzzles = Q4_EXPLORATION_PUZZLES.map(p => ({
      id: p.id,
      name: p.name,
      zoneId: p.zoneId,
      type: p.type,
      solved: state.hasFlag(p.solvedFlag),
      hint: p.journalHint,
    }));
    const secrets = Q4_SECRET_AREAS.map(s => ({
      id: s.id,
      name: s.name,
      zoneId: s.zoneId,
      discovered: state.hasFlag(s.flag),
    }));
    const collectiblesFound = Q4_COLLECTIBLES.filter(c => state.hasFlag(c.flag)).length;
    return {
      puzzlesSolved: puzzles.filter(p => p.solved).length,
      puzzlesTotal: puzzles.length,
      collectiblesFound,
      collectiblesTotal: Q4_COLLECTIBLES.length,
      secretsFound: secrets.filter(s => s.discovered).length,
      secretsTotal: secrets.length,
      puzzles,
      secrets,
    };
  }

  public destroy(): void {
    for (const rt of this.puzzles.values()) {
      rt.clueContainer.destroy();
      for (const ui of rt.nodeContainers.values()) ui.container.destroy();
    }
    for (const col of this.collectibles.values()) col.container.destroy();
    for (const g of this.secretMarkers.values()) g.destroy();
    this.puzzles.clear();
    this.collectibles.clear();
    this.secretMarkers.clear();
  }
}
