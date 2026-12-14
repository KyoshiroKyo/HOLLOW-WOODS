import * as Phaser from 'phaser';
import { fanAngle, fanRange } from './WarhorseMoves';
import type { Point } from './WardenData';
import { GraphicsQualitySystem } from '../../systems/GraphicsQualitySystem';

const tau = Math.PI * 2;
const jade = 0x55efaa, lime = 0xdfff85, dark = 0x123c36;

// The encounter supplies the same world coordinates and radii used by the hit tests.
// No per-particle GameObjects or delayed callbacks survive an interruption.
export class Soulfire {
  private readonly floor: Phaser.GameObjects.Graphics;
  private readonly sparks: Phaser.GameObjects.Graphics;
  private time = 0;
  private count = 0;
  constructor(scene: Phaser.Scene) {
    this.floor = scene.add.graphics().setDepth(-6500);
    this.sparks = scene.add.graphics().setDepth(-1700);
  }
  clear(): void {
    this.floor.clear();
    this.sparks.clear();
  }
  begin(ms: number): void {
    this.clear();
    this.time = ms / 1000;
    const quality = GraphicsQualitySystem.getInstance().getQuality();
    this.count = quality === 'LOW' ? 6 : quality === 'HIGH' ? 18 : 12;
  }
  private flame(x: number, y: number, height: number, seed: number): void {
    // Staggered pixel tongues, each with a windward edge and a hotter core.
    const phase = this.time * 12 + seed * 4.1;
    const h = Math.max(3, height * (.88 + .18 * Math.sin(phase)));
    const w = Math.max(1, Math.round(h * .18));
    const rows = h > 16 ? 7 : 4;
    const step = h / rows;
    const wind = Math.cos(phase * .68) * w;
    let px = Math.round(x);
    for (let i=0; i<rows; i++) {
      const t = i / rows;
      const y0 = Math.round(y - step * (i+1));
      const size = Math.max(1, Math.round(w * (1 - t * t)));
      px = Math.round(x + t * (wind + Math.sin(phase - 5*t) * w));
      this.sparks.fillStyle(i < 2 ? 0x13a68a : 0x43ed95, .86)
        .fillRect(px-size, y0, 2*size, Math.ceil(step));
      if (t < .72) this.sparks.fillStyle(i < 2 ? 0xf3ffcc : lime, .95)
        .fillRect(px - Math.floor(size*.55), y0, size, Math.ceil(step));
    }
    const lift = (this.time * 2 + seed * .37) % 1;
    this.sparks.fillStyle(lime, 1-lift).fillRect(px, Math.round(y-h-2-lift*8), 2, 2);
  }
  ring(p: Point, r: number, strength: number, burst = false): void {
    const [x,y]=p;
    this.floor.lineStyle(4,dark,.9).strokeCircle(x,y,r)
      .lineStyle(1.7,lime,.95).strokeCircle(x,y,r)
      .lineStyle(1,jade,.82).strokeCircle(x,y,r-3);
    for(let i=0;i<this.count;i++){
      const angle=tau*i/this.count+this.time*(burst?1.7:.65);
      const c=Math.cos(angle),s=Math.sin(angle);
      const height=(burst?22:8)*strength*(.76+.24*Math.cos(17*angle+this.time*9));
      this.flame(x+c*(r-2),y+s*(r-2),height+2,i);
    }
  }
  seal(p:Point,r:number,progress:number,burst:boolean):void{
    const [x,y]=p;
    this.floor.fillStyle(dark,.57).fillCircle(x,y,r)
      .fillStyle(jade,.23).fillCircle(x,y,r*progress);
    this.ring(p,r,progress,burst);
    for(let i=0;i<4;i++){
      const a=this.time+i*tau/4;
      this.floor.lineStyle(1.2,lime,.83).lineBetween(x+Math.cos(a)*r*.68,y+Math.sin(a)*r*.68,
        x-Math.sin(a)*r*.68,y+Math.cos(a)*r*.68);
    }
    if(burst)this.flame(x,y,52*progress,1);
  }
  ray(origin:Point,dir:Point,length:number,width:number,burst:boolean):void{
    const [x,y]=origin,[u,v]=dir,ex=x+u*length,ey=y+v*length;
    this.floor.lineStyle(width*2,dark,.55).lineBetween(x,y,ex,ey)
      .lineStyle(burst?width*1.7:3,jade,burst?.67:.44).lineBetween(x,y,ex,ey);
    for(const sign of [-1,1]){
      const ax=-v*width*sign,ay=u*width*sign;
      this.floor.lineStyle(1.6,lime,.95).lineBetween(x+ax,y+ay,ex+ax,ey+ay);
    }
    for(let i=0;i<this.count;i++){
      const t=(i/this.count+this.time*.76)%1;
      this.flame(x+t*u*length,y+t*v*length,burst?15+9*Math.sin(7*t+this.time*11)**2:6,i);
    }
  }
  jet(mouth:Point,target:Point,progress:number,t:number,duration:number):void {
    if(t>duration)return;
    const [x,y]=mouth;
    if(t<0){
      this.flame(x,y,4+progress*12,3);
      return;
    }
    const fade=Math.min(1,(duration-t)/65);
    for(let i=0;i<this.count;i++){
      const u=(i/this.count+this.time*3)%1;
      const bend=Math.sin(Math.PI*u);
      this.flame(x+(target[0]-x)*u+3*bend*Math.sin(i+this.time*9),
        y+(target[1]-y)*u-7*bend,fade*(6+9*bend),i);
    }
  }
  fan(origin:Point,axis:Point,progress:number,t:number):void {
    const [x,y]=origin,angle=Math.atan2(axis[1],axis[0]);
    const start=angle-fanAngle,end=angle+fanAngle;
    const power=t<0?progress:Math.min(1,Math.max(0,(365-t)/105));
    this.floor.fillStyle(dark,.55).lineStyle(1.7,lime,.94)
      .beginPath().moveTo(x,y).arc(x,y,fanRange,start,end).closePath().fillPath().strokePath();
    this.floor.fillStyle(jade,(t<0?.21:.58)*power).beginPath().moveTo(x,y)
      .arc(x,y,fanRange*progress,start,end).closePath().fillPath();
    for(let i=0;i<=this.count;i++){
      const a=start+(end-start)*i/this.count;
      const r=t<0?fanRange-2:fanRange*(.46+.52*((t/170+i*.37)%1));
      this.flame(x+r*Math.cos(a),y+r*Math.sin(a),power*(t<0?9:24),i);
      if(t>=0)this.flame(x+r*.48*Math.cos(a),y+r*.48*Math.sin(a),power*18,i+3);
    }
  }
  band(p:Point,inner:number,outer:number,inward:boolean):void{
    const [x,y]=p;
    this.floor.lineStyle(outer-inner,inward?0xab81ff:jade,.24).strokeCircle(x,y,(inner+outer)/2);
    for(let i=0;i<8;i++){
      const a=tau*i/8,c=Math.cos(a),s=Math.sin(a);
      const r=(inner+outer)/2,d=inward?-6:6;
      const u=x+c*r,v=y+s*r;
      this.floor.fillStyle(inward?0xead7ff:lime,.88)
        .fillTriangle(u+c*d,v+s*d,u-c*d+4*s,v-s*d-4*c,u-c*d-4*s,v-s*d+4*c);
    }
  }
  orb(origin:Point,axis:Point,travel:number,r:number,power:number):void{
    const [u,v]=axis;
    const x=origin[0]+u*travel,y=origin[1]+v*travel;
    for(let i=5;i>=1;i--){
      const d=i*6,offset=Math.sin(this.time*15+i)*3;
      this.sparks.fillStyle(0x51dffc,.53-i*.07)
        .fillCircle(x-u*d-v*offset,y-v*d+u*offset,r*(1-i*.12));
    }
    this.sparks.fillStyle(0x37f9b0,.85).fillCircle(x,y,r)
      .fillStyle(0xe1fff2,.96).fillCircle(x,y,r*(.38+.36*power));
    this.flame(x,y-r*.6,11+power*11,1);
  }
  destroy():void{this.floor.destroy();this.sparks.destroy();}
}
