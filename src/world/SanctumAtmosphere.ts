import * as Phaser from 'phaser';
import { DEPTH_GROUND_BASE } from '../config/Constants';
import { GraphicsQualitySystem } from '../systems/GraphicsQualitySystem';
import type { BoundsRect } from '../types';

export class SanctumAtmosphere {
  private readonly graphics: Phaser.GameObjects.Graphics;
  private elapsed = 0;
  private lastDraw = 0;
  constructor(private readonly scene: Phaser.Scene, private readonly effects: ReadonlyArray<BoundsRect & { name: string }>) {
    this.graphics = scene.add.graphics().setDepth(DEPTH_GROUND_BASE + 2);
  }

  update(delta: number, active: boolean): void {
    this.graphics.setVisible(active);
    if (!active) return;
    this.elapsed += delta;
    if (this.elapsed - this.lastDraw < 43) return;
    this.lastDraw = this.elapsed;
    const view = this.scene.cameras.main.worldView;
    const quality = GraphicsQualitySystem.getInstance().getQuality();
    this.graphics.clear();
    for (const source of this.effects) {
      const { x, y, width: w, height: h, name } = source;
      if (x + w < view.left || x - w > view.right || y + h < view.top || y - h > view.bottom) continue;
      const t = this.elapsed / 1000;
      if (name === 'votive') {
        const bright = w > 100;
        const pulse = .86 + .09 * Math.sin(t * 9 + x) + .05 * Math.cos(t * 16 + y);
        const layers = quality === 'LOW' ? 3 : 7;
        for (let i = 1; i <= layers; i++) {
          const d = w * i * pulse / layers;
          this.graphics.fillStyle(0xff8c36, (.46 - .38 * i / layers) * pulse / layers)
            .fillEllipse(x, y, d, d * .87);
        }
        if (bright && quality !== 'LOW') {
          for (let i = 0; i < 8; i++) {
            const p = (t * (.45 + i * .032) + i * .39 + x) % 1;
            const px = Math.round(x + Math.sin(t * 2 + i * 7) * (4 + p * 10) + p * 9);
            this.graphics.fillStyle(i % 2 ? 0xffce74 : 0xff832e, 1 - p)
              .fillRect(px, Math.round(y - p * 44), 1 + i % 2, 2);
          }
        }
      } else if (name === 'grave_mist' && quality !== 'LOW') {
        // Low ribbons kept beneath the actors and spell telegraphs.
        const strips = quality === 'HIGH' ? 7 : 4;
        for (let i = 0; i < strips; i++) {
          const phase = x + i * 2.4 + t * (.16 + .012 * i);
          const px = x + Math.sin(phase) * w * .27;
          const py = y + Math.cos(phase * 1.8) * h * .29;
          const drift = .5 + .5 * Math.cos(phase * 1.4);
          this.graphics.fillStyle(0xb6cbe0, .013 + .028 * drift)
            .fillEllipse(px, py, w * (.44 + .23 * drift), h * (.1 + .21 * drift));
        }
      } else if (name === 'cascade') {
        for (let column = 0; column < 6; column++) {
          const rate = Math.sin(t * 1.5 + column * 1.4);
          const left = Math.round(x - w / 2 + column * w / 6);
          const bottom = h * (.92 + .08 * Math.sin(column + .8));
          this.graphics.fillStyle(column % 2 === 0 ? 0x397875 : 0x548d83, .66 + rate * .07)
            .fillRect(left, y + 3 * Math.abs(rate), Math.ceil(w / 6), bottom);
        }
        for (let i = 0; i < 13; i++) {
          const px = Math.floor(x - w * .46 + i * w / 14);
          const py = Math.floor(y + (t * (65 + i % 4 * 21) + i * 17) % h);
          this.graphics.fillStyle(i % 3 ? 0x9dccc0 : 0xd4e6d3, .49 + .05 * (i % 5))
            .fillRect(px, py, 2 + i % 3, Math.min(17, y + h - py));
        }
        for (let i = 0; i < 5; i++) {
          const k = (t * .55 + i * .18) % 1;
          this.graphics.lineStyle(1, 0xa2ddcf, (1 - k) * .46)
            .strokeEllipse(x, y + h + k * 10, w + 45 * k, 7 + 17 * k);
        }
      } else if (name === 'water_ripples') {
        for (let i = 0; i < 9; i++) {
          const a = i * 2.399;
          const frac = (t * .09 + .13 * i) % 1;
          const px = Math.round(x + Math.cos(a) * w * .26 + Math.sin(t + i) * 5);
          const py = Math.round(y + Math.sin(a) * h * .24);
          this.graphics.fillStyle(0x88b7ac, Math.sin(frac * Math.PI) * .48).fillRect(px, py, 4 + Math.round(16 * frac), 1);
        }
      } else if (name === 'soulfire') {
        const count = quality === 'HIGH' ? 22 : quality === 'MEDIUM' ? 13 : 7;
        for (let i = 0; i < count; i++) {
          const a = i * 2.399;
          const flicker = .25 + .23 * Math.sin(i * 3 + t * 1.8);
          const px = Math.round(x + Math.cos(a) * w * (.15 + (i % 6) * .055) + Math.sin(t + i) * 8);
          const py = Math.round(y + Math.sin(a) * h * (.13 + (i % 7) * .043) - (t * 6 + i * 4) % 16);
          this.graphics.fillStyle(0x83c973, flicker * .32).fillEllipse(px, py, 10, 5);
          this.graphics.fillStyle(0xb5e791, flicker).fillRect(px, py, i % 8 === 0 ? 3 : 2, 2);
        }
      } else if (quality !== 'LOW' && name === 'mist') {
        for (let i = 0; i < 4; i++) {
          const px = x + Math.sin(t * .22 + i * 1.7) * w * .27;
          this.graphics.fillStyle(0xa7c8b6, .035 + i * .008).fillEllipse(px, y - 8 + i * 9, w * (.7 + i * .05), h * (.27 + i * .06));
        }
      } else if (quality !== 'LOW' && name === 'light') {
        const drift = Math.sin(t * .35) * 5;
        for (let ray = 0; ray < 3; ray++) {
          const start = x + ray * 16 - 28 + drift;
          this.graphics.fillStyle(0xb8d4a3, .023 + .011 * ray);
          this.graphics.fillPoints([
            new Phaser.Math.Vector2(start, y - h * .5),
            new Phaser.Math.Vector2(start + 8, y - h * .5),
            new Phaser.Math.Vector2(start + w * .47, y + h * .36),
            new Phaser.Math.Vector2(start + w * .18, y + h * .36),
          ], true);
        }
        this.graphics.fillStyle(0xc9dfab, .042).fillEllipse(x + 12, y + 8, w * .65, h * .68);
      }
    }
  }

  destroy(): void {
    this.graphics.destroy();
  }
}
