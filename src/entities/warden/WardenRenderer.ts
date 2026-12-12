import * as Phaser from 'phaser';
import { attach, scale } from './WardenData';
import type { Animations, Frame, Point, Quality } from './WardenData';
import type { WardenAtlases } from './WardenAtlases';

export class WardenRenderer {
  readonly container: Phaser.GameObjects.Container;
  private readonly images: Phaser.GameObjects.Image[];
  private readonly pins: Phaser.GameObjects.Graphics;
  quality: Quality = 'HIGH';
  guides = false;
  recognition = 0;
  constructor(scene: Phaser.Scene, private readonly data: Animations, private readonly atlases: WardenAtlases) {
    this.container = scene.add.container();
    this.images = data.manifest.layers.map(() => new Phaser.GameObjects.Image(scene, 0, 0, '__MISSING').setOrigin(0).setVisible(false));
    this.pins = new Phaser.GameObjects.Graphics(scene);
    this.container.add([...this.images, this.pins]);
  }
  show(frame: Frame, origin: Point, depth: number): void {
    const {manifest} = this.data;
    const ground = frame.anchors.ground;
    this.container.setPosition(origin[0], origin[1]).setDepth(depth);
    for (const [index,slot] of manifest.layers.entries()) {
      const image = this.images[index];
      const part = frame.layers[slot];
      if (!part || (slot === 'WeaponSoulfire' && this.quality === 'LOW')) {
        if (image.visible) image.setVisible(false).setTexture('__MISSING');
        continue;
      }
      const key = this.atlases.key(manifest.textures[part.handle].page);
      if (image.texture.key !== key || image.frame.name !== part.handle) image.setTexture(key, part.handle);
      if(slot==='Crown')image.setTint(this.recognition>.34?0xc4ebad:0xffffff);
      image.setPosition((part.x-ground[0])*scale, (part.y-ground[1])*scale)
        .setScale(scale).setAlpha(slot==='WeaponSoulfire' && this.quality==='MEDIUM' ? .55 : 1).setVisible(true);
    }
    this.pins.clear();
    if (!this.guides) return;
    const a = frame.anchors;
    const pins: [Point|null, number][] = [
      ...[...a.foot, ...a.hoof].map(p => [p.point, p.planted ? 0xe5c182 : 0x72bdb3] as [Point,number]),
      [a.saddle,0xd6a5ed], [a.grip,0xffd38a], [a.crown,0x98d679], [a.mane,0x98d679], [a.tail,0x98d679],
    ];
    for (const [pin,color] of pins) {
      if (!pin) continue;
      const [x,y]=attach([0,0],pin,ground);
      this.pins.fillStyle(color,1).fillCircle(x,y,1.7);
    }
  }
  destroy(): void { this.container.destroy(); }
}
