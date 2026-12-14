import type cfg from '../../data/headlessWardenBattle.json';
import type { Point } from './WardenData';
import { distance } from './WardenArenaNavigation';
import { unit } from './WarhorseMoves';

type Move=keyof typeof cfg.moves;
export type Habit='neutral'|'defend'|'parry'|'roll'|'rush';
type Signal=Exclude<Habit,'neutral'>;
export type Pose='guard'|'roll'|'free';
const melee:Move[]=['spearI','spearII','swordI','swordII','swordIII','counter'];
const protectedMoves:Move[]=['prison','veil','charge','resonance','cross','rift','swordIII'];
// A heavy swing has a 1.2s cooldown. Keep its pressure across a short
// reposition so a second committed swing can interrupt a protected cast.
export class ArmorPressure {
  private total=0;
  private expires=0;
  add(now:number,force:number){
    if(now>=this.expires)this.total=0;
    this.total+=force;
    this.expires=now+2300;
    return this.total>=100;
  }
  reset(){this.total=0;}
}

// Only observed poses, completed parries and released hitboxes enter the history.
// Delay recognition by 180 ms. A committed attack never retargets.
export class WardenTactics {
  private readonly history:Record<Signal,number[]>={defend:[],parry:[],roll:[],rush:[]};
  private pose:Pose='free';
  private rollOrigin?:Point;
  private lastLanding=-Infinity;
  private lastEarly=-Infinity;
  private lastSwing=-Infinity;
  private nextBreak=0;
  private nextFake=0;
  private nextDelay=0;
  private nextCombo=0;
  private nextTrap=0;
  private lastChain?:Move;
  private turn=0;
  private style:Habit='neutral';
  private escape?:Point;
  get habit(){return this.style;}
  private note(signal:Signal,now:number){
    const list=this.history[signal];
    list.push(now);
    if(list.length>12)list.shift();
  }
  parried(now:number){this.note('parry',now);}
  swing(now:number,gap:number){
    if(gap<=92&&now-this.lastSwing>=225){
      this.lastSwing=now;
      this.note('rush',now);
    }
  }
  observe(now:number,pose:Pose,p:Point,windup:boolean){
    if(this.pose!==pose){
      if(this.pose==='roll'&&this.rollOrigin){
        if(distance(this.rollOrigin,p)>14)this.escape=unit(this.rollOrigin,p);
        this.lastLanding=now;
      }
      if(pose==='roll'){
        this.rollOrigin=p;
        this.note('roll',now);
        if(windup)this.lastEarly=now;
      }else if(pose==='guard')this.note('defend',now);
      this.pose=pose;
    }
    let best=0;
    this.style='neutral';
    const score=(signal:Signal,min:number,weight:number)=>{
      const list=this.history[signal];
      while(list.length&&now-list[0]>9000)list.shift();
      let count=0;
      for(const t of list)if(now-t>=180)count++;
      const value=count*weight;
      if(count>=min&&value>best){best=value;this.style=signal;}
    };
    score('parry',2,2.3);
    score('defend',3,1);
    score('roll',3,1.15);
    score('rush',3,1.05);
  }
  get defensive(){return this.style==='defend'||this.style==='parry';}
  early(now:number){return now-this.lastEarly>=320&&now-this.lastEarly<2350;}
  trap(now:number,enraged:boolean,spell:boolean):Point|undefined {
    if(now<this.nextTrap||(!spell&&!this.early(now)))return;
    if(!enraged&&this.style==='neutral'&&!this.early(now))return;
    this.nextTrap=now+(enraged?7200:9400);
    return this.escape&&now-this.lastLanding<5500?this.escape:[0,0];
  }
  wantsBreak(now:number,gap:number,lateral:number,mounted:boolean){
    return this.defensive&&now>=this.nextBreak&&gap<=(mounted?69:62)&&lateral<=(mounted?41:28);
  }
  plan(now:number,move:Move,enraged:boolean,breaker:boolean,chained:boolean){
    this.turn++;
    const fast=melee.includes(move);
    const bait=this.defensive||this.style==='roll'||enraged;
    const fake=fast&&!breaker&&!chained&&now>=this.nextFake&&(bait||this.turn%5===0);
    if(breaker)this.nextBreak=now+6700;
    if(fake)this.nextFake=now+6100;
    const wait=(fast||move==='cross'||move==='veil'||move==='rift')&&!breaker&&!fake&&!chained&&now>=this.nextDelay&&
      (bait||this.turn%3===0);
    if(wait)this.nextDelay=now+2900;
    const delay=wait?210+(this.turn*83%161):0;
    const armor=breaker||protectedMoves.includes(move)||this.style==='rush'&&fast&&this.turn%2===0;
    return {armor,fake,delay,breaker,chained};
  }
  follow(now:number,previous:Move,mounted:boolean,gap:number,enraged:boolean):Move|undefined {
    if(now<this.nextCombo||gap>150)return;
    const punish=this.early(now)||this.style==='roll';
    if(!punish&&!enraged&&this.style!=='rush'&&(!melee.includes(previous)||this.turn%3!==1))return;
    let choices:Move[];
    if(gap>66){
      if(!punish&&!enraged)return;
      choices=mounted?['march','veil']:['rift','wisp'];
    }else if(mounted){
      choices=punish?['spearII','hoof']:['spearI','spearII','hoof'];
    }else{
      choices=punish?['swordII','cross']:['swordII','swordIII','swordI'];
    }
    const valid=choices.filter(x=>x!==previous&&x!==this.lastChain&&(x!=='hoof'||gap<=52));
    if(!valid.length)return;
    this.nextCombo=now+(enraged?2750:4100);
    this.lastChain=valid[this.turn%valid.length];
    return this.lastChain;
  }
}
