import * as Phaser from 'phaser';
import cfg from '../../data/headlessWardenBattle.json';
import dialogue from '../../data/headlessWardenCinematic.json';
import { ContentRegistry } from '../../registry/ContentRegistry';
import { GraphicsQualitySystem } from '../../systems/GraphicsQualitySystem';
import type { CinematicDialogueBeat } from '../../ui/CinematicDialoguePlayer';
import { ArenaNavigation, distance, toward } from './WardenArenaNavigation';
import { Animations, vector } from './WardenData';
import type { Clip, Direction, Form, Point } from './WardenData';
import { HeadlessWarden, SpectralWarhorseController } from './HeadlessWarden';
import type { Intent, WardenHooks } from './HeadlessWarden';
import { advanceSpell, advice, drawSpell, isSpell, planSpell, type Cast, type Spell } from './WardenSpell';
import { Soulfire } from './Soulfire';
import { WardenTactics, ArmorPressure, type Pose } from './WardenTactics';
import { WarhorseCombat } from './WarhorseCombat';
import { moves as horseMoves } from './WarhorseMoves';
import { WardenAtlases } from './WardenAtlases';
import type { AtlasLease } from './WardenAtlases';
import { overlapsContact } from './WardenCombat';
import {
  classifyHorseMove, classifyWardenMove, hasSafeEscapeLane, isHorseMoveParryable, isWardenMoveParryable,
  pickSafeIntercept, POST_STAGGER_RESILIENCE_MS, resolveWardenPoise, type AttackKind, type ThreatVolume,
} from './WardenCombatResolver';
import type { Marker } from './Timeline';
import type { Box } from './WardenNavigation';

export type EncounterState = 'DORMANT'|'INTRO'|'MOUNTED_COMBAT'|'TRANSITION_PENDING'|'DISMOUNTING'|
  'DISMOUNTED_COMBAT'|'RECOGNITION'|'DEFEATED'|'POST_ENCOUNTER';
type Move = keyof typeof cfg.moves;
type AttackStage = 'feint'|'warning'|'strike'|'recovery';
type Attack = {move:Move; stage:AttackStage; time:number; origin:Point; direction:Direction;
  tested:boolean; cast?:Cast; impact?:number; warn:number;
  tactics:ReturnType<WardenTactics['plan']>};
const neutral:Intent={ heading:null,pace:'walk',guard:false };
const phaseHp=Math.round(cfg.hp*cfg.phaseThresholdRatio);
const active=(state:EncounterState)=>state==='MOUNTED_COMBAT'||state==='DISMOUNTED_COMBAT';
const actorName=cfg.name;
const point=(list:number[]):Point=>[list[0],list[1]];
const scalePoint=(p:Point, vec:Point, n:number):Point=>[p[0]+vec[0]*n,p[1]+vec[1]*n];

export const battleZone=cfg.arena;
export interface WardenHit {
  guardBreak?:boolean; hp:number; sanity:number; origin:Point; source:Phaser.GameObjects.GameObject;
  kind?:AttackKind; parryable?:boolean;
}
export interface WardenPlayerStrike {
  x:number;y:number;radius:number;playerX:number;playerY:number;isHeavy?:boolean;isWeaponArt?:boolean;
  isAoE?:boolean;poiseDamage?:number;skill?:string;
}
export interface WardenBattleHost {
  player():Point;
  defensePose():Pose;
  blocked():boolean;
  cinematic(beats:CinematicDialogueBeat[],finished:()=>void):void;
  notify(text:string):void;
  hitPlayer(hit:WardenHit):boolean;
  phaseTwo():void;
  victory(horseFell:boolean):void;
  recognition():void;
  hoofSfx():void;
}

export class WardenEncounter {
  state:EncounterState='DORMANT';
  hp=cfg.hp;
  private readonly abort=new AbortController();
  private readonly field:Phaser.GameObjects.Graphics;
  private readonly navigation:ArenaNavigation;
  private atlas?:WardenAtlases;
  private animation?:Animations;
  private actor?:HeadlessWarden;
  private horse?:SpectralWarhorseController;
  private partner?:WarhorseCombat;
  private covering=false;
  private readonly mind=new WardenTactics();
  private readonly pressure=new ArmorPressure();
  private readonly cue:Phaser.GameObjects.Graphics;
  private lightReady=0;
  private readonly trapFx:Soulfire;
  private trap?:{center:Point;start:number};
  private resilientUntil=0;
  private hurtUntil=0;
  private distractUntil=0;
  private nextDistract=0;
  private followUp?:{move:Move;expires:number};
  private enraged=false;
  private warmed?:AtlasLease;
  private pendingPlan?:Move;
  private attack?:Attack;
  private attackCooldown=0;
  private meter=0;
  private guard=0;
  private guardCooldown=0;
  private dodgeCooldown=0;
  private poise=0;
  private poiseTime=0;
  private readonly casts=new Map<Spell,number>();
  private lastMove?:Move;
  private nextSpell=1800;
  private lastPlayerHit=-Infinity;
  private previousTarget?:Point;
  private velocity:Point=[0,0];
  private readonly magic:Soulfire;
  private readonly cameraZoom:number;
  private framing=false;
  private recentHit=0;
  private mountedStalls=0;
  private recognized=false;
  private ascended=false;
  private loadingMotion=false;
  private defeatedMotion=0;
  private recognitionStarted=false;
  private transitionFrames:number[]=[];
  private transitionPeak=0;
  private readonly events:{name:string;state:EncounterState;hp:number;ms:number}[]=[];
  private error?:string;
  constructor(private readonly scene:Phaser.Scene,boxes:Box[],private readonly host:WardenBattleHost,private readonly won:boolean, private readonly resumeOnFoot = false, private readonly fallen = false) {
    this.navigation=new ArenaNavigation(battleZone,boxes);
    this.field=scene.add.graphics().setDepth(-6500);
    this.magic=new Soulfire(scene);
    this.trapFx=new Soulfire(scene);
    this.cue=scene.add.graphics().setDepth(-6400);
    this.cameraZoom=scene.cameras.main.zoom;
  }
  get busy():boolean{return !this.won&&this.state!=='DEFEATED'&&this.state!=='RECOGNITION'&&this.state!=='POST_ENCOUNTER';}
  get recognitionPoint():Point|undefined { return this.state==='DEFEATED'||this.state==='POST_ENCOUNTER'?this.actor?.point:undefined; }
  get status(){
    if(!active(this.state)&&this.state!=='TRANSITION_PENDING'&&this.state!=='DISMOUNTING')return undefined;
    const phase=this.state==='MOUNTED_COMBAT'?'I · Trường Thương':this.state==='DISMOUNTED_COMBAT'?'II · Hắc Kiếm':'Đang xuống ngựa';
    const a=this.attack;
    const text=a?.tactics.breaker&&a.stage!=='recovery'?'Phá thế · Né vệt đỏ':
      a?.stage==='feint'||this.meter<this.distractUntil?'Lấy đà':
      a?.stage==='warning'?cfg.moves[a.move].name+(a.tactics.armor?' · Giáp':''):this.guard>0?'Thế thủ':'';
    const title=phase+(this.enraged?' · Cuồng nộ':'');
    return {name:'THE HEADLESS WARDEN · '+actorName,hp:this.hp,maxHp:cfg.hp,
      horse:this.state==='DISMOUNTED_COMBAT'&&this.partner?.hp?this.partner.status:undefined,phase:text?title+' · '+text:title};
  }
  private trace(name:string):void {
    this.events.push({name,state:this.state,hp:this.hp,ms:this.meter});
  }
  private select(state:EncounterState):void {
    this.state=state;
    this.trace(state);
  }
  private clipHooks():WardenHooks {
    return {
      marker:(event,clip)=>this.event(event,clip),
      contact:()=>{},
      detached:(p,dir)=>{
        this.makeHorse(p,dir);
        if(this.state==='DISMOUNTING'){
          this.transitionPeak=this.atlas?.stats().peak??0;
          this.warmed?.release();
          this.warmed=undefined;
          this.casts.clear();
          this.guard=0;
          this.nextSpell=this.meter+1750;
          this.attackCooldown=1100;
          this.select('DISMOUNTED_COMBAT');
          this.host.phaseTwo();
        }
      },
      error:error=>{this.error=error;},
    };
  }
  async open():Promise<void>{
    const asset=ContentRegistry.getInstance().getAsset('HW-AST-CHAR-HEADLESSWARDEN')?.filePath;
    if(!asset)throw Error('Thiếu manifest CHAR-006');
    const base=new URL('../',new URL(asset,document.baseURI));
    this.animation=await Animations.load(base,this.abort.signal);
    this.abort.signal.throwIfAborted();
    const quality=GraphicsQualitySystem.getInstance().getQuality();
    const idleBudget=quality==='LOW'?18:32;
    this.atlas=new WardenAtlases(this.scene.textures,this.animation,base,idleBudget);
    const form:Form=this.won||this.resumeOnFoot?'dismounted':'mounted';
    const spawn=this.navigation.nearest(point(form==='dismounted'?cfg.arena.recognition:cfg.arena.spawn),form);
    if(!spawn)throw Error('Sân gác chưa có điểm đứng an toàn.');
    this.actor=new HeadlessWarden(this.scene,this.animation,this.atlas,this.navigation,spawn,form,'West',this.clipHooks());
    await this.actor.enterPrepared(this.won?['idle','kneeling']:this.resumeOnFoot?['idle','walk','swordAttack']:['idle','walk','gallop','spearAttack']);
    this.abort.signal.throwIfAborted();
    if(!this.actor.clip)throw Error(this.error??'Thiếu pose bắt đầu Warden');
    if(this.won){
      this.hp=0;
      this.select('POST_ENCOUNTER');
      await this.actor.act('kneeling',true);
      const horse=this.navigation.nearest(point(cfg.arena.horseRefuge),'warhorse');
      if(horse&&!this.fallen)this.makeHorse(horse,'East');
      return;
    }
    this.framing=true;
    if(this.resumeOnFoot){
      this.frameDuel(0,true);
      const horse=this.navigation.nearest(scalePoint(spawn,[1,.6],117),'warhorse')
        ??this.navigation.nearest(point(cfg.arena.horseRefuge),'warhorse');
      if(!horse)throw Error('Thiếu vị trí chiến mã ở điểm lưu.');
      this.makeHorse(horse,'East');
      this.hp=phaseHp;
      this.attackCooldown=1100;
      this.select('DISMOUNTED_COMBAT');
      // The two bars and move cues carry the phase information on Continue.
      return;
    }
    this.select('INTRO');
    this.frameCemetery(0);
    const beats=dialogue.intro.map(([speaker,text]):CinematicDialogueBeat=>({
      speaker:speaker==='warden'?actorName:'Lữ khách',side:speaker==='warden'?'right':'left',text,
    }));
    this.host.cinematic(beats,()=>{
      if(this.abort.signal.aborted||this.state!=='INTRO')return;
      this.attackCooldown=cfg.initialGraceMs;
      this.select('MOUNTED_COMBAT');
    });
    void this.primePhaseTwo();
  }
  private async primePhaseTwo():Promise<void>{
    if(!this.animation||!this.atlas)return;
    const clips=[
      this.animation.clip('dismounted','West','idle'),
      this.animation.clip('dismounted','West','walk'),
      this.animation.clip('dismounted','West','swordAttack'),
      this.animation.clip('warhorse','East','idle'),
      this.animation.clip('warhorse','East','gallop'),
      this.animation.clip('warhorse','East','rear'),
    ].filter((c):c is Clip=>!!c);
    if(!clips.length)return;
    try{
      const lease=await this.atlas.acquire(...clips);
      if(this.abort.signal.aborted||!this.busy){lease.release();return;}
      this.warmed=lease;
    }catch(error){
      if(!this.abort.signal.aborted)this.error=String(error);
    }
  }
  private makeHorse(p:Point,dir:Direction):void{
    if(!this.atlas||!this.animation||this.horse)return;
    this.horse=new SpectralWarhorseController(this.scene,this.animation,this.atlas,this.navigation,p,dir,
      {marker:()=>{},contact:()=>{},detached:()=>{},error:e=>{this.error=e;}});
    void this.horse.enter();
    if(!this.won)this.partner=new WarhorseCombat(this.scene,this.horse,this.navigation,{
      trace:name=>this.trace(name),
      hoof:()=>this.host.hoofSfx(),
      hit:(move,origin)=>{
        if(!this.horse||this.recentHit>0||this.state!=='DISMOUNTED_COMBAT'||this.host.blocked())return;
        const {hp,sanity}=horseMoves[move];
        const meta=classifyHorseMove(move);
        if(this.host.hitPlayer({origin,hp,sanity,source:this.horse.combatSource,kind:meta.kind,parryable:meta.parryable})){
          this.recentHit=cfg.playerIFrameGraceMs;
          this.trace('player_hit:horse_'+move);
        }
      },
    });
    this.trace('warhorse_attached_to_world');
  }
  private clearAttack():void {
    this.attack=undefined;
    this.cue.clear();
    this.distractUntil=0;
    this.followUp=undefined;
    this.pendingPlan=undefined;
    this.field.clear();
    this.magic.clear();
  }
  private route(to:Point,form:Form):Direction|null {
    return this.actor?this.navigation.heading(this.actor.point,to,form):null;
  }
  private hit(origin:Point,move:Move):void {
    if(!this.actor||!this.attack||this.attack.tested||!active(this.state))return;
    this.attack.tested=true;
    if(this.recentHit>0||this.host.blocked())return;
    const guardBreak=this.attack.tactics.breaker;
    const {hp,sanity}=cfg.moves[move];
    const meta=classifyWardenMove(move,guardBreak);
    if(guardBreak&&this.host.defensePose()==='guard')this.trace('guard_broken');
    if(this.host.hitPlayer({origin,hp:guardBreak?18:hp,sanity,guardBreak,source:this.actor.combatSource,kind:meta.kind,parryable:meta.parryable})){
      this.recentHit=cfg.playerIFrameGraceMs;
      this.trace('player_hit:'+move);
    }
  }
  private event(event:Marker,clip:Clip):void {
    if(this.abort.signal.aborted)return;
    if(clip.action==='dismount'&&this.state==='DISMOUNTING'){
      this.trace(event.name);
      if(event.name==='readied')this.host.notify(dialogue.transition[0]);
      if(event.name==='handoff')this.host.notify(dialogue.transition[1]);
      if(event.name==='soulblade_visible')this.host.notify(dialogue.transition[2]);
    }
    const a=this.attack;
    if(!a||a.stage!=='strike'||!active(this.state)||event.name!=='contact'||clip.action!==cfg.moves[a.move].action)return;
    this.trace('contact:'+a.move);
    this.resolveStrike(a);
  }
  private resolveStrike(a:Attack):void {
    if(a.tested)return;
    const info=cfg.moves[a.move],player=this.host.player(),origin=this.actor?.point??a.origin;
    a.impact=a.time;
    this.trace('impact:'+a.move);
    this.placeTrap(!!a.cast);
    if(a.cast){
      this.advanceCast(a);
      return;
    }
    if(a.move==='hoof'){
      if(distance(origin,player)<=info.range)this.hit(origin,a.move);
    }else if(overlapsContact({origin,axis:vector[a.direction],reach:info.range,halfWidth:info.halfWidth},player,a.tactics.breaker?0:6)){
      this.hit(origin,a.move);
    }
    a.tested=true;
  }
  private advanceCast(a:Attack):void {
    const cast=a.cast;
    if(!cast||a.impact===undefined)return;
    if(advanceSpell(cast,a.time-a.impact,this.host.player())&&!a.tested)this.hit(a.origin,a.move);
    if(cast.elapsed>=cast.duration)a.tested=true;
  }
  private magicFrame(a:Attack):void {
    if(!a.cast)return;
    const progress=a.stage==='strike'?1:Math.min(1,a.time/a.warn);
    this.magic.begin(this.meter);
    drawSpell(this.magic,a.cast,progress,a.impact===undefined?-1:a.time-a.impact);
  }

  private drawTelegraph(a:Attack):void {
    const info=cfg.moves[a.move],v=vector[a.direction],side:Point=[-v[1],v[0]];
    const [x,y]=a.origin;
    this.field.clear();
    const opacity=GraphicsQualitySystem.getInstance().getQuality()==='LOW'?.12:.21;
    const red=a.tactics.breaker;
    this.field.fillStyle(red?0xff263f:0xeb9147,red?.38:opacity)
      .lineStyle(red?3:1.8,red?0xff5850:0xffcc72,.94);
    if(red){
      for(let i=12;i<info.range;i+=16){
        const [cx,cy]=scalePoint(a.origin,v,i);
        this.field.lineBetween(cx-7*side[0],cy-7*side[1],cx+7*side[0],cy+7*side[1]);
      }
    }
    if(a.move==='hoof'){this.field.fillCircle(x,y,info.range).strokeCircle(x,y,info.range);return;}
    const tail=scalePoint(a.origin,v,-5);
    const front=a.move==='charge'?this.navigation.move(a.origin,v,info.range,'mounted'):scalePoint(a.origin,v,info.range);
    const corners=[scalePoint(tail,side,info.halfWidth),scalePoint(front,side,info.halfWidth),
      scalePoint(front,side,-info.halfWidth),scalePoint(tail,side,-info.halfWidth)].map(([x,y])=>new Phaser.Math.Vector2(x,y));
    this.field.fillPoints(corners,true).strokePoints(corners,true);
  }
  private beginStrike(move:Move,breaker=false,chained=false):void {
    const actor=this.actor;
    if(!actor)return;
    this.pendingPlan=undefined;
    this.followUp=undefined;
    const tactics=this.mind.plan(this.meter,move,this.enraged,breaker,chained);
    const warn=breaker?570:cfg.moves[move].warn+tactics.delay;
    const a:Attack={move,stage:tactics.fake?'feint':'warning',time:0,origin:actor.point,
      direction:actor.facing,tested:false,tactics,warn};
    this.attack=a;
    void actor.prepare(cfg.moves[move].action);
    if(tactics.fake){
      const bait=this.state==='MOUNTED_COMBAT'?(move==='spearI'?'spearII':'spearI'):
        (move==='swordI'?'swordII':'swordI');
      this.drawTelegraph({...a,move:bait});
      void actor.act(cfg.moves[bait].action);
      this.trace('feint:'+bait);
      return;
    }
    this.warn(a);
  }
  private warn(a:Attack):void {
    const move=a.move;
    if(a.tactics.breaker)this.trace('guard_break');
    if(a.tactics.delay)this.trace('delay:'+a.tactics.delay);
    if(a.tactics.armor)this.trace('armor:'+move);
    if(a.tactics.chained)this.trace('follow:'+move);
    if(isSpell(move)){
      const lead=move==='veil'||move==='march'?.23:.16;
      a.cast=planSpell(move,a.origin,vector[a.direction],this.predict(lead),this.navigation);
      this.casts.set(move,this.meter);
      this.nextSpell=this.meter+(this.ascended?3400:4500);
      this.magicFrame(a);
      this.host.notify(cfg.moves[move].name+' · '+advice[move]);
    }else this.drawTelegraph(a);
    this.trace('telegraph:'+move);
  }
  private strikeUpdate(delta:number):Intent {
    const a=this.attack,actor=this.actor;
    if(!a||!actor)return neutral;
    a.time+=delta;
    const info=cfg.moves[a.move];
    if(a.stage==='feint'){
      if(a.time>=225){
        actor.interrupt();
        this.field.clear();
        a.stage='warning';
        a.time=0;
        a.warn+=155;
        this.warn(a);
      }
      return neutral;
    }
    if(a.stage==='strike'&&a.cast)this.advanceCast(a);
    if(this.attack!==a)return neutral;
    if(a.stage!=='recovery')this.magicFrame(a);
    if(a.stage==='warning'){
      // Two arcs close at release, before the authored impact pose.
      const [x,y]=a.origin,p=Math.min(1,a.time/a.warn);
      this.cue.clear();
      if(a.tactics.armor||a.tactics.delay){
        const color=a.tactics.breaker?0xff674f:a.tactics.armor?0x9cf5ff:0xffcd78;
        this.cue.lineStyle(2.4,color,.95);
        for(const start of [0,Math.PI]){
          this.cue.beginPath().arc(x,y,23,start,start+Math.PI*p).strokePath();
        }
      }
      if(a.time<a.warn)return neutral;
      this.cue.clear();
      a.stage='strike';
      a.time=0;
      if(a.move==='charge'){
        this.host.hoofSfx();
        return {heading:a.direction,pace:'fast',guard:false,multiplier:cfg.chargeMultiplier};
      }
      void actor.act(info.action);
      return neutral;
    }
    if(a.stage==='recovery'){
      const time=info.recovery*(this.enraged?.76:1);
      if(a.time>=time){
        this.clearAttack();
        this.attackCooldown=65;
        if(!a.tactics.chained&&!this.partner?.attacking){
          const gap=distance(actor.point,this.host.player());
          const next=this.mind.follow(this.meter,a.move,this.state==='MOUNTED_COMBAT',gap,this.enraged);
          if(next){
            this.followUp={move:next,expires:this.meter+870};
            this.attackCooldown=0;
            this.trace(this.mind.early(this.meter)?'counter_dodge':'chain_ready');
          }
        }
      }
      return neutral;
    }
    if(a.move==='charge'){
      const [vx,vy]=vector[a.direction],p=actor.point,target=this.host.player();
      const dx=target[0]-p[0],dy=target[1]-p[1];
      if(dx*vx+dy*vy>=-13&&dx*vx+dy*vy<27&&Math.abs(dx*(-vy)+dy*vx)<info.halfWidth+6)this.hit(p,a.move);
      if(this.attack!==a)return neutral;
      const remaining=info.range-distance(a.origin,p);
      if(remaining<=.1||a.time>=info.active||!this.navigation.allows(scalePoint(p,[vx,vy],7),'mounted')){
        a.stage='recovery';
        a.time=0;
        this.field.clear();
        this.trace('recovery:'+a.move);
        return neutral;
      }
      return {heading:a.direction,pace:'fast',guard:false,multiplier:cfg.chargeMultiplier,maxStep:remaining};
    }
    if(a.move==='veil'||a.move==='hoof'||a.move==='prison'){
      const frame=actor.snapshot().index??0;
      const trigger=cfg.moves[a.move].impactFrame;
      if(a.impact===undefined&&actor.clip?.action==='rear'&&frame>=trigger){
        this.trace('contact:'+a.move);
        this.resolveStrike(a);
      }
    }
    if(this.attack!==a)return neutral;
    if(a.tested)this.field.clear();
    if(a.time>info.active||(a.time>250&&actor.canAct&&actor.clip?.action!==info.action&&
        (!a.cast||a.cast.elapsed>=a.cast.duration))){
      this.field.clear();
      this.magic.clear();
      a.stage='recovery';
      a.time=0;
      this.trace('recovery:'+a.move);
    }
    return neutral;
  }
  private collectActiveThreats():ThreatVolume[]{
    const threats:ThreatVolume[]=[];
    if(this.trap)threats.push({center:this.trap.center,radius:36});
    if(this.attack&&this.attack.stage!=='recovery'){
      const info=cfg.moves[this.attack.move];
      const v=vector[this.attack.direction];
      const center:Point=this.attack.move==='hoof'||isSpell(this.attack.move)
        ?this.attack.origin
        :scalePoint(this.attack.origin,v,Math.min(info.range*0.5,48));
      threats.push({center,radius:Math.max(34,Math.min(72,info.halfWidth+18))});
    }
    const horseThreat=this.partner?.activeThreat();
    if(horseThreat)threats.push(horseThreat);
    return threats;
  }
  private placeTrap(spell:boolean):void {
    if(this.trap||!this.actor)return;
    const path=this.mind.trap(this.meter,this.enraged,spell);
    if(!path)return;
    const player=this.host.player();
    const center=this.navigation.nearest(scalePoint(player,path,39),'dismounted');
    if(!center)return;
    const currentThreats=this.collectActiveThreats();
    if(!hasSafeEscapeLane(this.navigation,player,[...currentThreats,{center,radius:38}],1)){
      this.trace('director_escape_preserved');
      return;
    }
    this.trap={center,start:this.meter};
    this.trace(this.mind.early(this.meter)?'counter_dodge_trap':'trap_warning');
  }
  private clearTrap():void{
    this.trap=undefined;
    this.trapFx.clear();
  }
  private updateTrap():void{
    if(!this.trap)return;
    const {center,start}=this.trap,age=this.meter-start;
    if(age>=3300){this.clearTrap();return;}
    const armed=age>=950;
    this.trapFx.begin(this.meter);
    this.trapFx.seal(center,31,Math.min(1,age/950),armed);
    if(!armed||this.recentHit>0||distance(center,this.host.player())>31)return;
    this.clearTrap();
    // An independent seal cannot send a reflected hit into an unrelated rider action.
    if(this.host.hitPlayer({hp:9,sanity:3,origin:center,source:this.field,kind:'hazard',parryable:false})){
      this.recentHit=cfg.playerIFrameGraceMs;
      this.trace('player_hit:trap');
    }
  }
  private distract(gap:number):boolean{
    const horse=this.horse,actor=this.actor;
    if(!horse||!actor)return false;
    if(this.meter<this.distractUntil)return true;
    if(this.covering||this.meter<this.nextDistract||gap>90)return false;
    const p=this.host.player(),r=actor.point,h=horse.point;
    const cosine=((r[0]-p[0])*(h[0]-p[0])+(r[1]-p[1])*(h[1]-p[1]))/Math.max(1,gap*distance(p,h));
    if(cosine>.25)return false;
    this.nextDistract=this.meter+6500;
    this.distractUntil=this.meter+235;
    const move='swordII';
    this.drawTelegraph({move,stage:'feint',origin:r,direction:actor.facing,time:0,
      tested:false,warn:0,tactics:{armor:false,breaker:false,chained:false,fake:true,delay:0}});
    void actor.act(cfg.moves[move].action);
    this.trace('flank_feint');
    return true;
  }
  private track(delta:number):void{
    const now=this.host.player(),last=this.previousTarget;
    this.previousTarget=[now[0],now[1]];
    if(!last||delta<=0)return;
    const gain=1-Math.exp(-delta/96);
    const dx=now[0]-last[0],dy=now[1]-last[1];
    const factor=Math.min(1000/delta,140/Math.max(.01,Math.hypot(dx,dy)));
    this.velocity=[this.velocity[0]*(1-gain)+dx*factor*gain,this.velocity[1]*(1-gain)+dy*factor*gain];
  }
  private predict(seconds:number):Point{
    return scalePoint(this.host.player(),this.velocity,seconds);
  }
  private pursue(actor:HeadlessWarden,target:Point,mounted:boolean):Intent {
    const from=actor.point, gap=distance(from,target);
    if(gap<6)return neutral;
    const dx=target[0]-from[0],dy=target[1]-from[1];
    const travel:Point=[dx/gap,dy/gap];
    // Keep the directional art stable near the diagonal. Sweep the actual diagonal against Tiled.
    const [u,v]=vector[actor.facing];
    const ahead=dx*u+dy*v,side=Math.abs(dy*u-dx*v);
    let heading:Direction|null=ahead>side*.76?actor.facing:toward(from,target);
    const step=Math.min(15,gap);
    const direct=distance(from,this.navigation.move(from,travel,step,actor.form))>=step-.1;
    if(!direct)heading=this.route(target,actor.form);
    return {heading,travel:direct?travel:undefined,pace:mounted&&gap<119?'trot':'fast',
      guard:false,multiplier:mounted?(gap<119?1.52:1.2):(this.ascended?1.32:1.17),maxStep:gap};
  }
  private chooseSpell(mounted:boolean,gap:number,circling:boolean,retreating:boolean):Spell|undefined {
    if(this.meter<this.nextSpell||gap>196)return;
    // Prefer the least recently used spell that fits the current spacing.
    // Ties favour cutting off moving targets or breaking close pressure.
    const options:Spell[]=[];
    if(mounted){
      if(gap>55&&retreating)options.push('march');
      if(gap>=58&&circling)options.push('trident');
      if(gap<=cfg.moves.veil.castRange)options.push('veil');
      if(gap<=108)options.push('prison');
      if(gap>=25)options.push('march');
      if(gap>=46)options.push('trident');
    }else{
      if(gap>112)options.push('rift');
      if(circling)options.push('cross');
      if(gap>=32&&gap<=116)options.push('resonance');
      options.push('cross');
      if(gap>=25)options.push('wisp');
      if(gap>=36)options.push('rift');
    }
    return options.sort((a,b)=>(this.casts.get(a)??0)-(this.casts.get(b)??0))[0];
  }
  private combat(delta:number):Intent {
    const actor=this.actor;
    if(!actor)return neutral;
    const mounted=this.state==='MOUNTED_COMBAT';
    if(this.distractUntil){
      if(this.meter<this.distractUntil)return neutral;
      this.distractUntil=0;
      this.field.clear();
      actor.interrupt();
      return neutral;
    }
    if(this.attack)return this.strikeUpdate(delta);
    if(this.guard>0)return {...neutral,guard:true};
    if(!actor.canAct||this.attackCooldown>0)return neutral;
    if(!mounted&&!this.ascended&&this.enraged){
      this.ascended=true;
      this.attackCooldown=1050;
      this.nextSpell=Math.min(this.nextSpell,this.meter+1150);
      this.host.notify('Soulfire Ascension · Linh Hỏa thức tỉnh.');
      this.trace('ascension');
      void actor.act('soulAwakening');
      return neutral;
    }
    const target=this.host.player(),from=actor.point,gap=distance(from,target);
    const dx=target[0]-from[0],dy=target[1]-from[1];
    const aim=toward(from,target),[u,v]=vector[aim];
    const lateral=Math.abs(dx*v-dy*u);
    const retreating=(this.velocity[0]*dx+this.velocity[1]*dy)/Math.max(1,gap)>46;
    const circling=Math.abs(this.velocity[0]*v-this.velocity[1]*u)>50;
    const pair=!mounted&&this.partner?.hp?this.partner:undefined;
    if(pair?.attacking){
      if(this.distract(gap))return neutral;
      if(!this.covering)this.trace('rider_intercept');
      this.covering=true;
      const rawExit=pair.intercept(target,this.velocity,from);
      const horseThreats=this.collectActiveThreats();
      const exit=pickSafeIntercept(this.navigation,rawExit,target,from,horseThreats);
      if(exit!==rawExit)this.trace('director_escape_preserved');
      return distance(from,exit)>14?this.pursue(actor,exit,false):neutral;
    }
    this.covering=false;
    // Punish tunnel vision on the horse with a ranged peel or a close counter.
    const peel=pair?.needsCover&&gap<=190&&this.lastMove!=='counter';
    if(peel&&gap>56&&this.meter>=this.nextSpell-850)this.nextSpell=this.meter;
    const spell=this.chooseSpell(mounted,gap,circling,retreating);
    const breaker=this.mind.wantsBreak(this.meter,gap,lateral,mounted);
    const chain=this.followUp&&this.meter<this.followUp.expires?this.followUp.move:undefined;
    const punishRoll=this.mind.habit==='roll'||this.mind.early(this.meter);
    let move:Move;
    if(breaker)move=mounted?'spearII':'swordIII';
    else if(chain)move=chain;
    else if(mounted){
      const lined=gap>=88&&gap<=212&&lateral<=19;
      if(spell)move=spell;
      else if(lined&&this.lastMove!=='charge'&&
        distance(from,this.navigation.move(from,vector[aim],cfg.moves.charge.range,'mounted'))>=Math.max(gap-8,cfg.minimumChargeLane)){
        move='charge';
      }else if(gap<=50&&this.lastMove!=='hoof'&&(gap<32||circling||this.lastMove==='spearII')){
        move='hoof';
      }else move=punishRoll||circling||lateral>11||this.lastMove==='spearI'?'spearII':'spearI';
    }else{
      if(this.pendingPlan&&gap>78)this.pendingPlan=undefined;
      if(this.pendingPlan)move=this.pendingPlan;
      else if(peel&&gap<=52&&lateral<=25)move='counter';
      else if(spell)move=spell;
      else if(!peel&&this.guardCooldown<=0&&gap<62&&(this.meter-this.lastPlayerHit<1100||this.mind.habit==='rush')&&this.lastMove!=='counter'){
        this.guard=cfg.guardMs;
        this.guardCooldown=this.mind.habit==='rush'?Math.round(cfg.guardCooldownMs*0.65):cfg.guardCooldownMs;
        this.trace('guard');
        return {...neutral,guard:true};
      }else if(this.lastMove==='swordII'||(gap>53&&gap<=62&&!circling))move='swordIII';
      else move=punishRoll||circling||lateral>16||this.lastMove==='swordI'?'swordII':'swordI';
    }
    const info=cfg.moves[move];
    const radial=move==='hoof'||move==='veil'||move==='resonance'||move==='prison'||move==='cross';
    if(!radial&&!isSpell(move)&&(gap>info.range||lateral>info.halfWidth+1)){
      const lead=this.predict(gap>100?.18:.075);
      const goal=this.navigation.allows(lead,actor.form)?lead:target;
      return this.pursue(actor,goal,mounted);
    }
    if(!radial&&actor.facing!==aim)return {heading:aim,pace:'walk',guard:false};
    this.lastMove=move;
    this.beginStrike(move,breaker,!breaker&&!!chain);
    return neutral;
  }

  private updateDismount(delta:number):Intent {
    const actor=this.actor;
    if(!actor)return neutral;
    if(this.state==='DISMOUNTING'){
      this.transitionFrames.push(delta);
      return neutral;
    }
    if(this.loadingMotion||!actor.canAct)return neutral;
    if(actor.canDismountHere()){
      this.loadingMotion=true;
      this.transitionFrames=[];
      this.select('DISMOUNTING');
      void actor.act('dismount').then(ok=>{
        this.loadingMotion=false;
        if(!ok&&!this.abort.signal.aborted)this.select('TRANSITION_PENDING');
      });
      return neutral;
    }
    this.mountedStalls++;
    const handoff=point(cfg.arena.handoff);
    if(this.mountedStalls>110){
      const safe=this.navigation.nearest(handoff,'mounted');
      if(safe){
        const dx=safe[0]-actor.point[0],dy=safe[1]-actor.point[1],len=Math.hypot(dx,dy)||1;
        this.trace('dismount_stall_recovery');
        return {heading:toward(actor.point,safe),travel:[dx/len,dy/len],pace:'fast',guard:false,multiplier:1.4,maxStep:len};
      }
    }
    const way=this.route(handoff,'mounted');
    return {heading:way??(this.mountedStalls%2?'South':'West'),pace:this.mountedStalls>45?'fast':'walk',guard:false};
  }
  // Open on the crypt and both grave rows, then ease back into the duel.
  private introElapsed=0;
  private frameCemetery(dt:number):void {
    this.introElapsed+=dt;
    if(this.introElapsed>1350){
      this.frameDuel(dt*.25);
      return;
    }
    const camera=this.scene.cameras.main,player=this.host.player();
    const centerX=battleZone.x+battleZone.width/2;
    const centerY=battleZone.y+battleZone.height*.47;
    camera.setFollowOffset(player[0]-centerX,player[1]-centerY).setZoom(.89);
  }
  // Both fighters stay inside the playable strip between the HUD and the inventory.
  private frameDuel(ms:number,snap=false):void {
    if(!this.actor||!this.framing)return;
    const camera=this.scene.cameras.main,player=this.host.player(),enemy=this.actor.point;
    const flank=this.partner?.hp&&this.horse?this.horse.point:undefined;
    const mid=(i:0|1)=>flank?(Math.max(player[i],enemy[i],flank[i])+Math.min(player[i],enemy[i],flank[i]))/2:enemy[i];
    const x=Phaser.Math.Clamp((player[0]-mid(0))*(flank ? .84 : .41),-122,122);
    const y=Phaser.Math.Clamp((player[1]-mid(1))*(flank ? .98 : .46)+(flank?57:28),-78,flank?149:112);
    const blend=snap?1:1-Math.exp(-ms/120);
    camera.setFollowOffset(Phaser.Math.Linear(camera.followOffset.x,x,blend),
      Phaser.Math.Linear(camera.followOffset.y,y,blend));
    camera.setZoom(Phaser.Math.Linear(camera.zoom,flank?1.53:1.8,blend));
  }
  private releaseCamera():void{
    if(!this.framing)return;
    this.framing=false;
    this.scene.cameras.main?.setFollowOffset(0,0).setZoom(this.cameraZoom);
  }
  update(delta:number):void {
    const actor=this.actor;
    if(!actor||this.abort.signal.aborted||this.state==='DORMANT')return;
    const dt=Math.min(55,delta);
    if(this.state==='INTRO'){
      this.frameCemetery(dt);
      actor.update(dt,neutral);
      return;
    }
    if(this.host.blocked())return;
    this.meter+=dt;
    this.recentHit=Math.max(0,this.recentHit-dt);
    this.attackCooldown=Math.max(0,this.attackCooldown-dt);
    this.guard=Math.max(0,this.guard-dt);
    this.guardCooldown=Math.max(0,this.guardCooldown-dt);
    this.dodgeCooldown=Math.max(0,this.dodgeCooldown-dt);
    this.poiseTime=Math.max(0,this.poiseTime-dt);
    if(!this.poiseTime)this.poise=0;
    let intent=neutral;
    if(active(this.state)){
      this.track(dt);
      const previous=this.mind.habit;
      this.mind.observe(this.meter,this.host.defensePose(),this.host.player(),
        this.attack?.stage==='warning'||this.attack?.stage==='feint'||!!this.partner?.status.warning);
      if(previous!==this.mind.habit)this.trace('habit:'+this.mind.habit);
      this.updateTrap();
      if(this.abort.signal.aborted)return;
      if(!this.enraged&&this.state==='DISMOUNTED_COMBAT'&&
          (this.hp<=Math.round(cfg.hp*cfg.ascensionRatio)||this.partner?.hp===0)){
        this.enraged=true;
        this.trace(this.partner?.hp===0?'rage:horse':'rage:hp');
      }
      if(this.state==='DISMOUNTED_COMBAT'&&this.partner){
        this.partner.update(dt,{player:this.host.player(),velocity:this.velocity,rider:actor.point,
          habit:this.mind.habit,
          riderBusy:!!this.attack&&this.attack.stage!=='recovery'||!!this.pendingPlan||
            !!this.followUp&&this.meter<this.followUp.expires,
          riderExposed:this.attack?.stage==='recovery'||actor.clip?.action==='stagger'||this.guard>0,
          activeThreats:this.collectActiveThreats()});
        if(this.abort.signal.aborted)return;
      }
      intent={...this.combat(dt),combat:true};
    }
    this.frameDuel(dt);
    if(this.state==='TRANSITION_PENDING'||this.state==='DISMOUNTING')intent=this.updateDismount(delta);
    if(this.state==='DEFEATED'||this.state==='RECOGNITION'){
      this.defeatedMotion+=dt;
      if(!this.recognitionStarted&&actor.canAct&&this.state==='RECOGNITION'){
        this.recognitionStarted=true;
        void actor.act('soulRecognition');
      }else if(this.recognitionStarted&&this.defeatedMotion>1250&&actor.canAct&&this.state==='RECOGNITION'){
        this.select('DEFEATED');
        void actor.act('kneeling',true);
      }
    }
    actor.update(dt,intent);
    actor.display(GraphicsQualitySystem.getInstance().getQuality(),false);
    if(this.horse){
      if(!this.partner)this.horse.update(dt,neutral);
      this.horse.display(GraphicsQualitySystem.getInstance().getQuality(),false);
    }
  }
  private damage(value:number):void {
    if(!active(this.state)||!this.actor)return;
    this.hp=Math.max(this.state==='MOUNTED_COMBAT'?phaseHp:0,this.hp-value);
    if(this.state==='MOUNTED_COMBAT'&&this.hp<=phaseHp){
      this.select('TRANSITION_PENDING');
      this.pressure.reset();
      this.clearTrap();
      this.clearAttack();
      this.actor.interrupt();
    }else if(this.hp<=0){
      this.select('RECOGNITION');
      this.clearTrap();
      this.clearAttack();
      this.actor.interrupt();
      this.releaseCamera();
      const horseFell=this.partner?.hp===0;
      this.partner?.destroy();
      this.partner=undefined;
      if(horseFell){
        this.horse?.destroy();
        this.horse=undefined;
      }else{
        this.horse?.combatSource.setAlpha(1);
        this.horse?.interrupt();
      }
      this.host.victory(horseFell);
    }
  }
  strike(hit:WardenPlayerStrike,damage:number):boolean {
    if(!active(this.state)||!this.actor||this.host.blocked())return false;
    const p=this.actor.point,dx=p[0]-hit.playerX,dy=p[1]-hit.playerY;
    const mounted=this.state==='MOUNTED_COMBAT',rx=mounted?17:9,ry=mounted?11:8;
    const touches=([x,y]:Point,w:number,h:number)=>{
      if(!hit.isAoE&&(x-hit.playerX)*(hit.x-hit.playerX)+(y-hit.playerY)*(hit.y-hit.playerY)<-20)return false;
      return Math.hypot(Math.max(0,Math.abs(hit.x-x)-w),Math.max(0,Math.abs(hit.y-y)-h))<=hit.radius;
    };
    this.mind.swing(this.meter,Math.min(Math.hypot(dx,dy),this.partner?.hp&&this.horse?
      distance(this.horse.point,[hit.playerX,hit.playerY]):Infinity));
    const riderHit=touches(p,rx,ry);
    const horse=this.horse?.point;
    if(!mounted&&horse&&this.partner?.hp&&!this.partner.airborne&&touches(horse,17,10)){
      const center:Point=[hit.x,hit.y];
      if(hit.isAoE||!riderHit||distance(center,horse)<distance(center,p)){
        this.partner.hurt(damage);
        if(!hit.isAoE||!riderHit)return true;
      }
    }
    if(!riderHit)return false;
    const heavy=!!(hit.isHeavy||hit.isWeaponArt);
    this.lastPlayerHit=this.meter;
    const guarded=this.guard>0&&!heavy;
    const vulnerability=this.attack?.stage==='recovery'?cfg.recoveryPunishFactor:1;
    this.damage(Math.max(1,Math.round(damage*(guarded?cfg.guardDamageFactor:vulnerability))));
    if(!active(this.state))return true;
    if(guarded){
      this.guard=0;
      this.attackCooldown=125;
      this.pendingPlan='counter';
      this.trace('guard_counter_armed');
    }else{
      const force=hit.poiseDamage??(heavy?50:15);
      const cracked=(heavy||!!hit.skill)&&this.pressure.add(this.meter,force);
      const a=this.attack;
      const inActiveAttack=!!a&&(a.stage==='warning'||a.stage==='strike');
      const hasSuperArmor=!!a?.tactics.armor||(inActiveAttack&&this.enraged&&isSpell(a.move));
      const outcome=resolveWardenPoise({
        meter:this.meter,
        resilientUntil:this.resilientUntil,
        distractUntil:this.distractUntil,
        inAwakening:this.actor.clip?.action==='soulAwakening',
        inActiveAttack,
        hasSuperArmor,
        isHeavyOrArt:heavy,
        isSkill:!!hit.skill,
        poiseForce:force,
        armorCracked:cracked,
        currentPoise:this.poise,
        poiseThreshold:cfg.poiseThreshold,
      });
      if(outcome.kind==='armor_broken'){
        this.trace('armor_broken');
        this.stagger(cfg.staggerMs);
        return true;
      }
      if(outcome.kind==='armor_held'){
        this.trace('armor_held');
        return true;
      }
      if(outcome.kind==='resilient'){
        return true;
      }
      if(outcome.kind==='stagger'){
        this.stagger(cfg.staggerMs);
        return true;
      }
      this.poise=outcome.nextPoise;
      this.poiseTime=cfg.poiseResetMs;
      if(!this.attack&&!mounted&&this.dodgeCooldown<=0&&heavy&&this.actor.canAct&&Math.hypot(dx,dy)<57&&this.guard<=0){
        this.dodgeCooldown=cfg.dodgeCooldownMs;
        void this.actor.act('dodge');
        this.trace('dodge');
      }else if(outcome.allowFlinch&&!this.attack&&this.actor.canAct&&this.attackCooldown<200&&this.meter>=this.hurtUntil){
        this.hurtUntil=this.meter+1850;
        void this.actor.act('hurt');
      }
    }
    return true;
  }
  parry(source:unknown):boolean {
    if(source===this.field){
      this.trace('parry_non_melee_ignored');
      return true;
    }
    if(this.horse&&source===this.horse.combatSource){
      if(!isHorseMoveParryable(this.partner?.activeMove)){
        this.trace('parry_non_melee_ignored');
        return true;
      }
      this.mind.parried(this.meter);
      if(this.state==='DISMOUNTED_COMBAT')this.partner?.hurt(cfg.parryDamage,true);
      return true;
    }
    if(!this.actor||source!==this.actor.combatSource)return false;
    if(active(this.state)){
      if(!isWardenMoveParryable(this.attack?.move,this.attack?.tactics.breaker)){
        this.trace('parry_non_melee_ignored');
        return true;
      }
      this.trace('parry');
      this.mind.parried(this.meter);
      this.damage(cfg.parryDamage);
      if(active(this.state)){
        if(this.attack?.tactics.armor||this.meter<this.resilientUntil)this.trace('parry_resisted');
        else this.stagger(cfg.parryStaggerMs);
      }
    }
    return true;
  }
  lantern(p:Point):void {
    if(this.horse&&distance(p,this.horse.point)<=cfg.lightRadius)this.partner?.interrupt();
    if(!this.actor||!active(this.state)||this.attack?.stage!=='warning'||
      !isSpell(this.attack.move)||distance(this.actor.point,p)>cfg.lightRadius)return;
    if(this.meter<this.lightReady)return;
    this.lightReady=this.meter+4800;
    this.trace('lantern_interrupt');
    this.stagger(cfg.staggerMs);
  }
  private stagger(duration:number):void {
    this.pressure.reset();
    this.poise=0;
    this.guard=0;
    this.clearAttack();
    this.attackCooldown=duration;
    this.resilientUntil=this.meter+duration+POST_STAGGER_RESILIENCE_MS;
    void this.actor?.act('stagger');
    this.trace('stagger');
  }
  recognize():void{
    if(this.recognized||this.state!=='DEFEATED'&&this.state!=='POST_ENCOUNTER')return;
    this.recognized=true;
    if(this.actor?.canAct)void this.actor.act('soulRecognition');
    const beats=dialogue.recognition.map(([,text]):CinematicDialogueBeat=>({speaker:actorName,side:'right',text}));
    this.host.cinematic(beats,()=>{
      if(this.abort.signal.aborted)return;
      this.select('POST_ENCOUNTER');
      void this.actor?.act('kneeling',true);
      this.host.recognition();
    });
  }
  snapshot(){
    return {state:this.state,hp:this.hp,maxHp:cfg.hp,phaseHp,actor:this.actor?.snapshot(),horse:this.horse?{...this.horse.snapshot(),...this.partner?.snapshot()}:undefined,
      habit:this.mind.habit,enraged:this.enraged,trap:this.trap,
      atlas:this.atlas?.stats(),events:[...this.events],attack:this.attack?{...this.attack}:undefined,
      transitionFrames:[...this.transitionFrames],transitionPeak:this.transitionPeak,error:this.error};
  }
  destroy():void {
    this.abort.abort();
    this.partner?.destroy();
    this.actor?.destroy();
    this.horse?.destroy();
    this.warmed?.release();
    this.atlas?.destroy();
    this.releaseCamera();
    this.cue.destroy();
    this.trapFx.destroy();
    this.magic.destroy();
    this.field.destroy();
  }
}
