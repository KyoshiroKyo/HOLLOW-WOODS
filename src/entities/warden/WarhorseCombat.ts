import * as Phaser from 'phaser';
import type { Habit } from './WardenTactics';
import { SPRITE_WANDERING_SHADE } from '../../config/Constants';
import { type Intent, type SpectralWarhorseController } from './HeadlessWarden';
import { ArenaNavigation, distance, toward } from './WardenArenaNavigation';
import { attach, type Point, vector } from './WardenData';
import { Soulfire } from './Soulfire';
import { hasSafeEscapeLane, OVERLAP_DEFER_MS, type ThreatVolume } from './WardenCombatResolver';
import { boltRange, chooseHorseMove, clamp01, dot, horseHP, inFan, moves, offset, side, stompRadius,
  swept, unit, type HorseMove } from './WarhorseMoves';

interface Situation {
  habit?:Habit; player:Point; rider:Point; velocity:Point; riderBusy:boolean; riderExposed:boolean;
  activeThreats?:readonly ThreatVolume[];
}
interface Cast {
  kind:HorseMove; origin:Point; axis:Point; range:number; age:number; hit:boolean;
  spirits:{from:Point; to:Point}[];
}
interface Hooks {
  trace(name:string):void;
  hit(move:HorseMove,origin:Point):void;
  hoof():void;
}
const idle:Intent={heading:null,guard:false,pace:'walk',combat:true};

export class WarhorseCombat {
  hp=horseHP;
  private now=0;
  private ready=1050;
  private recover=0;
  private dodgeReady=0;
  private evading?:Point;
  private evadeUntil=0;
  private wing=1;
  private lastHit=-Infinity;
  private fellAt=0;
  private cast?:Cast;
  private readonly used:Partial<Record<HorseMove,number>>={};
  private readonly fx:Soulfire;
  private readonly ghosts:Phaser.GameObjects.Image[];
  private role='flank';

  constructor(scene:Phaser.Scene,private readonly body:SpectralWarhorseController,
    private readonly nav:ArenaNavigation,private readonly hooks:Hooks){
    this.fx=new Soulfire(scene);
    this.ghosts=[0,1].map(()=>scene.add.image(0,0,SPRITE_WANDERING_SHADE,0)
      .setOrigin(.5,1).setScale(1.25).setTint(0xa0ffdc).setVisible(false));
  }
  get status(){
    const move=this.cast?.kind;
    return {hp:this.hp,maxHp:horseHP,warning:move&&this.cast&&this.cast.age<moves[move].warn?moves[move].name:''};
  }
  get attacking(){return !!this.cast;}
  get activeMove():HorseMove|undefined{return this.cast?.kind;}
  get needsCover(){return this.now-this.lastHit<1350;}
  get airborne(){return this.cast?.kind==='stomp'&&this.cast.age>=245&&this.cast.age<moves.stomp.warn;}
  activeThreat():ThreatVolume|undefined{
    if(!this.cast)return undefined;
    const radius=this.cast.kind==='stomp'?stompRadius:this.cast.kind==='breath'?72:44;
    return {center:this.cast.kind==='ram'?offset(this.body.point,this.cast.axis,36):this.body.point,radius};
  }
  snapshot(){
    return {...this.status,role:this.role,move:this.cast?.kind,elapsed:this.cast?.age,airborne:this.airborne};
  }
  private clear(){
    this.cast=undefined;
    this.fx.clear();
    for(const ghost of this.ghosts)ghost.setVisible(false);
    this.body.setLift(0);
  }
  private recoverFor(ms:number){
    this.clear();
    this.role='recover';
    this.recover=this.now+ms;
    this.ready=this.recover+1420;
    this.wing*=-1;
  }
  hurt(amount:number,parry=false){
    if(!this.hp)return;
    this.lastHit=this.now;
    const punish=this.recover>this.now&&!parry;
    this.hp=Math.max(0,this.hp-Math.max(1,Math.round(amount*(punish?1.22:1))));
    this.hooks.trace(parry?'horse_parry':'horse_hit');
    if(!this.hp){
      this.clear();
      this.role='fallen';
      this.fellAt=this.now;
      this.body.interrupt();
      void this.body.act('mistDisappear',true);
      this.hooks.trace('horse_defeated');
    }else if(parry){
      this.body.interrupt();
      this.recoverFor(900);
    }
  }
  interrupt(){
    if(!this.cast||this.cast.age>=moves[this.cast.kind].warn||this.cast.kind==='ram'||this.cast.kind==='stomp')return;
    this.hooks.trace('horse_lantern_interrupt');
    this.body.interrupt();
    this.recoverFor(800);
  }
  // The rider takes the unguarded exit while a lane or area is occupied.
  intercept(player:Point,velocity:Point,rider:Point):Point {
    const axis=unit(this.body.point,player),lateral=side(axis);
    const escape=dot(velocity,lateral);
    const sign=Math.abs(escape)>16?Math.sign(escape):Math.sign(dot(unit(player,rider),lateral))||this.wing;
    const exit=offset(offset(player,axis,37),lateral,sign*(this.cast?.kind==='ram'?56:32));
    return this.nav.nearest(exit,'dismounted')??player;
  }
  private run(to:Point,multiplier:number):Intent {
    const from=this.body.point,gap=distance(from,to);
    if(gap<8)return idle;
    const travel=unit(from,to),step=Math.min(18,gap);
    const direct=distance(from,this.nav.move(from,travel,step,'warhorse'))>=step-.1;
    const facing=dot(vector[this.body.facing],travel)>.62?this.body.facing:toward(from,to);
    return {...idle,heading:direct?facing:this.nav.heading(from,to,'warhorse'),travel:direct?travel:undefined,
      pace:'fast',multiplier,maxStep:gap};
  }
  private maneuver(s:Situation):Intent {
    const {rider,player,velocity}=s,from=this.body.point;
    const gap=distance(from,player),out=unit(rider,player),radial=unit(player,from);
    const flanked=dot(out,radial)>.4;
    const pressured=distance(rider,player)<63||s.riderExposed;
    if(this.evading&&(this.now>=this.evadeUntil||distance(from,this.evading)<10))this.evading=undefined;
    if(!this.evading&&this.now>=this.dodgeReady&&gap<68&&
       (this.needsCover||dot(velocity,radial)>60&&s.riderBusy)){
      for(const sign of [this.wing,-this.wing]){
        const dir=unit([0,0],offset(radial,side(radial),sign*1.35));
        const goal=this.nav.move(from,dir,95,'warhorse');
        if(distance(goal,from)<45)continue;
        this.evading=goal;
        this.evadeUntil=this.now+1090;
        this.dodgeReady=this.now+4400;
        this.hooks.trace('horse_evade');
        break;
      }
    }
    if(this.evading){
      this.role='evade';
      return this.run(this.evading,2.12);
    }
    // Avoid cutting through the player on the way to the far side.
    const tangent=side(out);
    const lead=offset(player,velocity,s.habit==='roll'?.25:.18);
    const around=dot(radial,out)<-.13&&gap<160;
    const sign=around&&Math.abs(dot(radial,tangent))>.22?Math.sign(dot(radial,tangent)):this.wing;
    const ambush=s.habit==='parry'||s.habit==='defend';
    const flank=offset(offset(lead,out,around?12:ambush?107:88),tangent,sign*(around?110:ambush?25:46));
    const goal=this.nav.nearest(flank,'warhorse')??this.nav.nearest(offset(player,tangent,-sign*93),'warhorse')??player;
    this.role=flanked?'contain':'flank';
    // Turn into position during the rider's strike. Do not turn back toward
    // the flank waypoint every time the rider starts a new attack.
    if(this.now>=this.ready-480&&gap<=212&&(flanked||!s.riderBusy||this.now>this.ready+800)){
      if(!this.body.canAct)return idle;
      const aim=offset(player,velocity,.13),axis=unit(from,aim);
      const lane=distance(from,this.nav.move(from,axis,Math.min(233,gap+54),'warhorse'));
      const kind=chooseHorseMove({habit:s.habit,gap,lane,flanked,pressured,running:dot(velocity,axis)>46,
        circling:Math.abs(dot(velocity,side(axis)))>45,now:this.now,used:this.used});
      if(kind){
        if(kind!=='stomp'&&kind!=='shades'&&dot(vector[this.body.facing],axis)<.60)
          return {...idle,heading:toward(from,aim)};
        if(!s.riderBusy&&this.now>=this.ready){
          const riderThreats=s.activeThreats??[];
          const proposedRadius=kind==='stomp'?stompRadius:kind==='breath'?72:44;
          const proposedCenter=kind==='ram'?offset(from,axis,Math.min(gap,64)):from;
          if(riderThreats.length>0&&!hasSafeEscapeLane(this.nav,player,[...riderThreats,{center:proposedCenter,radius:proposedRadius}],1)){
            this.ready=this.now+OVERLAP_DEFER_MS;
            this.wing*=-1;
            this.hooks.trace('director_escape_preserved');
            return this.run(goal,1.25);
          }
          this.start(kind,axis,lane,aim);
        }
        return idle;
      }
    }
    return this.run(goal,gap>160?1.52:1.12);
  }
  private start(kind:HorseMove,axis:Point,range:number,aim:Point){
    const origin=this.body.point;
    const spirits=kind==='shades'?[-1,1].map(sign=>{
      const across=side(axis);
      const spawn=offset(offset(aim,across,sign*86),axis,44);
      const from=this.nav.nearest(spawn,'dismounted')??origin;
      return {from,to:this.nav.move(from,unit(from,aim),distance(from,aim)+37,'dismounted')};
    }):[];
    if(kind==='bolt')range=distance(origin,this.nav.move(origin,axis,boltRange,'dismounted'));
    this.cast={kind,axis,origin,range,age:0,hit:false,spirits};
    this.used[kind]=this.now;
    this.role='attack';
    if(kind==='ram')void this.body.prepare('gallop');
    else void this.body.act('rear');
    this.hooks.trace('horse_warning:'+kind);
  }
  private execute(c:Cast,dt:number,player:Point):Intent {
    const {kind,axis,origin,range}=c,info=moves[kind];
    c.age+=dt;
    const t=c.age-info.warn,progress=clamp01(c.age/info.warn);
    const at=this.body.point;
    let done=false,contact=false,source=origin;
    let intent=idle;
    if(t>=0&&t<dt){
      this.hooks.trace('horse_release:'+kind);
      if(kind==='ram'||kind==='stomp')this.hooks.hoof();
    }
    this.fx.begin(this.now);
    if(kind==='breath'||kind==='bolt'){
      const pins=this.body.frame?.anchors;
      if(pins?.mane){
        const facing=vector[this.body.facing];
        const head=offset(attach(origin,pins.mane,pins.ground),facing,10);
        const mouth:Point=[head[0],head[1]+19];
        const reach=kind==='bolt'?Math.min(range,boltRange*clamp01(t/600)):74;
        this.fx.jet(mouth,offset(origin,axis,reach),progress,t,kind==='bolt'?155:310);
      }
    }
    switch(kind){
      case 'ram': {
        const remaining=Math.max(0,range-distance(origin,at));
        this.fx.ray(at,axis,remaining,19,t>=0);
        if(t>=0){
          source=at;
          contact=swept(player,offset(at,axis,-10),offset(at,axis,12),19);
          done=remaining<1||t>=1000;
          if(!done)intent={...idle,heading:this.body.facing,travel:axis,pace:'fast',multiplier:2.65,maxStep:remaining};
        }
        break;
      }
      case 'stomp': {
        const u=clamp01((c.age-245)/(info.warn-245));
        this.body.setLift(4*39*u*(1-u));
        this.fx.seal(origin,stompRadius,progress,t>=0);
        if(t>=0)this.fx.ring(origin,7+53*clamp01(t/240),1-t/300,true);
        contact=t>=0&&t<dt&&distance(player,origin)<=stompRadius;
        done=t>=265;
        break;
      }
      case 'bolt': {
        const travel=(ms:number)=>Math.min(range,boltRange*clamp01(ms/600));
        const pos=(ms:number)=>offset(origin,axis,travel(ms));
        if(t<0)this.fx.ray(origin,axis,range,12,false);
        else{
          this.fx.orb(origin,axis,travel(t),12,1);
          contact=swept(player,pos(t-dt),pos(t),12);
        }
        done=t>=600*range/boltRange;
        break;
      }
      case 'breath':
        this.fx.fan(origin,axis,progress,t);
        contact=t>=0&&t<=260&&inFan(player,origin,axis);
        done=t>=365;
        break;
      case 'shades':
        c.spirits.forEach(({from,to},i)=>{
          const ghost=this.ghosts[i],age=t-310*i;
          const dir=unit(from,to),length=distance(from,to);
          const pos=(ms:number)=>offset(from,dir,length*clamp01(ms/470));
          const p=pos(age);
          ghost.setVisible(age<550).setPosition(p[0],p[1]+4*Math.sin(c.age/98+i))
            .setFrame(Math.floor(c.age/115)%6).setDepth(p[1]+1).setFlipX(dir[0]<0)
            .setAlpha(age<0?.28+.57*progress:.95*clamp01((550-age)/100));
          if(age<0)this.fx.ray(from,dir,length,13,false);
          else if(age-dt<470){
            this.fx.ring(p,13,.7);
            if(swept(player,pos(age-dt),p,13)){contact=true;source=from;}
          }
        });
        done=t>=860;
        break;
    }
    if(contact&&!c.hit){
      c.hit=true;
      this.hooks.hit(kind,source);
    }
    if(done&&this.cast===c)this.recoverFor(info.recovery);
    return intent;
  }
  update(dt:number,s:Situation){
    this.now+=dt;
    if(!this.hp){
      this.body.update(dt,idle);
      this.body.combatSource.setAlpha(clamp01(1-(this.now-this.fellAt-500)/650));
      return;
    }
    const intent=this.cast?this.execute(this.cast,dt,s.player):this.now<this.recover?idle:this.maneuver(s);
    this.body.update(dt,intent);
    this.body.combatSource.setAlpha(this.now-this.lastHit<115?.55:1);
  }
  destroy(){
    this.clear();
    this.fx.destroy();
    for(const ghost of this.ghosts)ghost.destroy();
  }
}
