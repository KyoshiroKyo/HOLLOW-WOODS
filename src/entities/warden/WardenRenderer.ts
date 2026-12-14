import * as Phaser from 'phaser';
import { attach, scale } from './WardenData';
import { posture } from './WardenPosture';
import type { Animations, Clip, Frame, Point, Quality } from './WardenData';
import type { WardenAtlases } from './WardenAtlases';

export class WardenRenderer {
  readonly container: Phaser.GameObjects.Container;
  private readonly images: Phaser.GameObjects.Image[];
  private readonly silhouette: Phaser.GameObjects.Image;
  private readonly boots: Phaser.GameObjects.Image[];
  private readonly pins: Phaser.GameObjects.Graphics;
  quality: Quality = 'HIGH';
  guides = false;
  recognition = 0;
  lift = 0;
  constructor(scene: Phaser.Scene, private readonly data: Animations, private readonly atlases: WardenAtlases) {
    this.container = scene.add.container();
    this.images = data.manifest.layers.map(() => new Phaser.GameObjects.Image(scene, 0, 0, '__MISSING').setOrigin(0).setVisible(false));
    this.pins = new Phaser.GameObjects.Graphics(scene);
    const piece=()=>new Phaser.GameObjects.Image(scene,0,0,'__MISSING').setOrigin(0).setScale(scale).setVisible(false);
    this.silhouette=piece();
    this.boots=[piece(),piece()];
    const layers=[...this.images];
    layers.splice(data.manifest.layers.indexOf('Weapon'),0,this.silhouette);
    layers.splice(data.manifest.layers.indexOf('RiderBody'),0,...this.boots);
    this.container.add([...layers, this.pins]);
  }
  show(clip: Clip, frame: Frame, origin: Point, depth: number): void {
    const {manifest} = this.data;
    const ground = frame.anchors.ground;
    const pose=posture(clip,frame);
    const sheet=this.atlases.key(this.atlases.posePage);
    this.silhouette.setVisible(!!pose?.pose);
    for(const [i,boot] of this.boots.entries()){
      boot.setVisible(false);
      if(boot.isCropped)boot.setCrop();
      if(pose?.boots){
        const foot=frame.anchors.foot[i];
        // The old rig uses a full side stride even in front view. Foreshorten
        // its depth on screen and keep both greaves tucked under the skirt.
        const dx=pose.pivot?pose.origin[0]+64+(i?-3:3):0;
        const dy=Math.round((foot.point[1]-ground[1]+4)*.36);
        boot.setTexture(sheet,pose.boots+i).setPosition((dx-64)*scale,(dy-118)*scale-this.lift).setVisible(true);
      }
    }
    if(pose?.planted){
      const [x,y]=pose.bootOffset??[0,0];
      const spread=pose.spread??0;
      // Split only at the dodge apex. A planted or landing rider uses a
      // single continuous pair, so no seam persists in the next pose.
      for(let i=0;i<(spread?2:1);i++){
        const boot=this.boots[i];
        boot.setTexture(sheet,pose.planted).setVisible(true);
        if(spread)boot.setCrop(i*64,0,64,128);
        const shift=clip.direction==='West'?spread*2:0;
        boot.setPosition((x-64+shift+(i?spread:-spread))*scale,(y-118)*scale-this.lift);
      }
    }
    if(pose?.pose){
      if(this.silhouette.frame.name!==pose.pose)this.silhouette.setTexture(sheet,pose.pose);
      this.silhouette.setPosition(pose.origin[0]*scale,pose.origin[1]*scale-this.lift);
    }
    this.container.setPosition(origin[0], origin[1]).setDepth(depth);
    for (const [index,slot] of manifest.layers.entries()) {
      const image = this.images[index];
      const part = frame.layers[slot];
      const leg=slot==='FarLimbs'||slot===(clip.form==='mounted'?'HorseNearLegs':'RiderBody');
      const hoofFire=slot==='HorseSoulfire'&&pose?.legsBelow!==undefined;
      const replaced=pose?.pivot
        ? clip.form==='mounted'
          ? ['Cloak','RiderBody','BackCloak','Weapon','RiderNearArm'].includes(slot)
          : !['Cloak','Shadow','Crown'].includes(slot)
        : pose?.full&&slot!=='Shadow'&&slot!=='Crown'&&!hoofFire&&!(leg&&pose.legsBelow!==undefined);
      if (replaced || (pose?.planted&&clip.form==='dismounted'&&slot==='FarLimbs') || !part || (slot === 'WeaponSoulfire' && this.quality === 'LOW')) {
        if (image.visible) image.setVisible(false);
        continue;
      }
      const page = manifest.textures[part.handle].page;
      if (!this.atlases.isReady(page)) {
        if (image.visible) image.setVisible(false);
        continue;
      }
      const key = this.atlases.key(page);
      if (image.texture.key !== key || image.frame.name !== part.handle) image.setTexture(key, part.handle);
      if(slot==='Crown')image.setTint(this.recognition>.34?0xc4ebad:0xffffff);
      let x=part.x-ground[0],y=part.y-ground[1];
      if(leg||slot==='HorseSoulfire'||slot==='RiderBody'){
        const {width,height}=image.frame;
        if(pose?.legsBelow!==undefined){
          const top=Math.max(0,(hoofFire?-41:pose.legsBelow)-y);
          if(top>=height){image.setVisible(false);continue;}
          image.setCrop(0,top,width,height-top);
        }else if(pose?.planted&&slot==='RiderBody'){
          // RiderBody also contains the old bent shin. Cut it above the
          // greaves, leaving overlap at the waist even at full extension.
          const bottom=Math.min(height,(pose.bootOffset?.[1]??0)-32+(pose.kneeDrop??0)-y);
          if(bottom<=0){image.setVisible(false);continue;}
          image.setCrop(0,0,width,bottom);
        }else if(image.isCropped)image.setCrop();
      }
      if(slot==='Crown'&&frame.anchors.crown){
        const [cx,cy]=frame.anchors.crown;
        if(pose?.crown){
          x+=ground[0]+pose.crown[0]-cx;
          y+=ground[1]+pose.crown[1]-cy;
        }
      }
      const liftShadow = slot === 'Shadow' && this.lift > 0 ? Math.max(0.74, 1 - this.lift / 160) : 1;
      const alpha = slot === 'WeaponSoulfire' && this.quality === 'MEDIUM'
        ? .55
        : slot === 'Shadow' && this.lift > 0
          ? Math.max(0.55, 1 - this.lift / 90)
          : 1;
      image.setPosition(x*scale, y*scale-(slot==='Shadow'?0:this.lift))
        .setScale(scale * liftShadow).setAlpha(alpha).setVisible(true);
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
