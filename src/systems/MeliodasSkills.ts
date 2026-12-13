import * as Phaser from 'phaser';
import { PlayerState } from '../state/PlayerState';
import { EXTENDED_SKILL_CLIPS, CORE_COMBAT_CLIPS } from '../animation/BlackKnightAnimations';

// Shared runtime & HUD definitions. Marker indices are zero based in the six-frame strips.
export const arts = [
  { id:'fang', name:'Lang Nha', branch:'Bản năng', hint:'Lao tới và đâm nhanh', requires:'Gặp Neris', flag:'talked_to_neris',
    action:'thrust', cost:17, cooldown:3600, frameMs:EXTENDED_SKILL_CLIPS.thrust.frameMs, impactFrame:2,
    reach:36, radius:28, damage:1.45, poise:12, color:0xf5b75c },
  { id:'crescent', name:'Nguyệt Trảm', branch:'Kiếm thuật', hint:'Chém rộng phía trước', requires:'Mở cổng Đông', flag:'east_gate_unlocked',
    action:'attack_combo', cost:22, cooldown:5100, frameMs:CORE_COMBAT_CLIPS.attack_combo.frameMs, impactFrame:2,
    reach:43, radius:54, damage:1.65, poise:16, color:0x8ddedb },
  { id:'oath', name:'Lời Thề Bất Diệt', branch:'Lời thề', hint:'Đòn thường và trọng kích +15% trong 8 giây', requires:'Vượt qua Mordric', flag:'boss_hooded_knight_defeated',
    action:'armed_buff', cost:24, cooldown:24000, frameMs:EXTENDED_SKILL_CLIPS.armed_buff.frameMs, impactFrame:3,
    reach:0, radius:0, damage:0, poise:0, color:0xd7b3fa }
] as const;
export type Art = typeof arts[number];
const layouts = [[0,1],[1,0],[0,2],[2,0],[1,2],[2,1]];
const prefix = 'meliodas_arts_';

export class MeliodasSkills {
  private clock = 0;
  private readonly ready = new Map<Art, number>();
  private effectEnd = 0;
  private get state() { return PlayerState.getInstance(); }
  private get preset() {
    for (let i=1;i<layouts.length;i++) if(this.state.hasFlag(prefix+i)) return i;
    return 0;
  }
  tick(delta:number) { this.clock += delta; }
  get oathMs() { return Math.max(0,this.effectEnd-this.clock); }
  empower() { this.effectEnd = this.clock + 8000; }
  clearEffect() { this.effectEnd = 0; }
  get equipped() { return layouts[this.preset]; }
  cycle() {
    const next = (this.preset+1)%layouts.length;
    // Persist only loadout preference in the existing serialised set. No story events.
    for(let i=1;i<layouts.length;i++) this.state.flags.delete(prefix+i);
    if(next) this.state.flags.add(prefix+next);
  }
  unlocked(art:Art) { return this.state.hasFlag(art.flag); }
  remaining(art:Art) { return Math.max(0,(this.ready.get(art)??0)-this.clock); }
  spend(art:Art) {
    if(!this.unlocked(art)||this.remaining(art)>0||this.state.stats.stamina<art.cost) return false;
    this.state.stats.stamina -= art.cost;
    this.ready.set(art,this.clock+art.cooldown);
    return true;
  }

  cue(scene:Phaser.Scene, x:number, y:number, art:Art, angle:number, impact=false) {
    const fx=scene.add.graphics({x,y:y-8}).setDepth(y+1);
    fx.lineStyle(impact?3:1,art.color,impact?.95:.64);
    if(art.id==='oath') {
      fx.strokeEllipse(0,0,52,19);
      for(let i=-2;i<=2;i++) fx.lineBetween(i*10,0,i*10,-10-(2-Math.abs(i))*7);
    } else if(art.id==='fang') {
      fx.setRotation(angle);
      for(const off of [-4,4]) fx.lineBetween(8,off,art.reach+art.radius,0);
    } else {
      fx.beginPath().arc(0,0,impact?78:62,angle-1.26,angle+1.26,false).strokePath();
    }
    scene.tweens.add({targets:fx,alpha:0,y:fx.y-(art.id==='oath'?28:0),
      duration:impact?215:art.frameMs*art.impactFrame,onComplete:()=>fx.destroy()});
  }
}
