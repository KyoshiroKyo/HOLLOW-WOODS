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
import { WardenAtlases } from './WardenAtlases';
import type { AtlasLease } from './WardenAtlases';
import { overlapsContact } from './WardenCombat';
import type { Marker } from './Timeline';
import type { Box } from './WardenNavigation';

export type EncounterState = 'DORMANT'|'INTRO'|'MOUNTED_COMBAT'|'TRANSITION_PENDING'|'DISMOUNTING'|
  'DISMOUNTED_COMBAT'|'RECOGNITION'|'DEFEATED'|'POST_ENCOUNTER';
type Move = keyof typeof cfg.moves;
type AttackStage = 'warning'|'strike'|'recovery';
type Attack = {move:Move; stage:AttackStage; time:number; origin:Point; direction:Direction;
  tested:boolean};
const neutral:Intent={ heading:null,pace:'walk',guard:false };
const phaseHp=Math.round(cfg.hp*cfg.phaseThresholdRatio);
const active=(state:EncounterState)=>state==='MOUNTED_COMBAT'||state==='DISMOUNTED_COMBAT';
const mountedPlan:Move[]=['charge','spearI','hoof','spearII','veil'];
const footPlan:Move[]=['swordI','swordII','resonance','swordIII'];
const actorName=cfg.name;
const point=(list:number[]):Point=>[list[0],list[1]];
const scalePoint=(p:Point, vec:Point, n:number):Point=>[p[0]+vec[0]*n,p[1]+vec[1]*n];
const mountedSpeed='trot';
export const battleZone=cfg.arena;
export interface WardenHit { hp:number; sanity:number; origin:Point; source:Phaser.GameObjects.GameObject }
export interface WardenPlayerStrike {
  x:number;y:number;radius:number;playerX:number;playerY:number;isHeavy?:boolean;isWeaponArt?:boolean;
  isAoE?:boolean;poiseDamage?:number;
}
export interface WardenBattleHost {
  player():Point;
  blocked():boolean;
  cinematic(beats:CinematicDialogueBeat[],finished:()=>void):void;
  notify(text:string):void;
  hitPlayer(hit:WardenHit):boolean;
  phaseTwo():void;
  victory():void;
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
  private plan=0;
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
  constructor(private readonly scene:Phaser.Scene,boxes:Box[],private readonly host:WardenBattleHost,private readonly won:boolean, private readonly resumeOnFoot = false) {
    this.navigation=new ArenaNavigation(battleZone,boxes);
    this.field=scene.add.graphics().setDepth(-9850);
  }
  get busy():boolean{return !this.won&&this.state!=='DEFEATED'&&this.state!=='RECOGNITION'&&this.state!=='POST_ENCOUNTER';}
  get recognitionPoint():Point|undefined { return this.state==='DEFEATED'||this.state==='POST_ENCOUNTER'?this.actor?.point:undefined; }
  get status(){
    if(!active(this.state)&&this.state!=='TRANSITION_PENDING'&&this.state!=='DISMOUNTING')return undefined;
    const phase=this.state==='MOUNTED_COMBAT'?'I · Trường Thương':this.state==='DISMOUNTED_COMBAT'?'II · Hắc Kiếm':'Đang xuống ngựa';
    const text=this.attack?.stage==='warning'?cfg.moves[this.attack.move].name:this.guard>0?'Thế thủ':'';
    return {name:'THE HEADLESS WARDEN · '+actorName,hp:this.hp,maxHp:cfg.hp,phase:text?phase+' · '+text:phase};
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
          this.plan=0;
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
    this.atlas=new WardenAtlases(this.scene.textures,this.animation,base,1);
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
      if(horse)this.makeHorse(horse,'East');
      return;
    }
    if(this.resumeOnFoot){
      const horse=this.navigation.nearest(point(cfg.arena.horseRefuge),'warhorse');
      if(horse)this.makeHorse(horse,'East');
      this.hp=phaseHp;
      this.attackCooldown=1100;
      this.select('DISMOUNTED_COMBAT');
      this.host.notify('Phiên gác tiếp tục · Hắc Kiếm Linh Hỏa.');
      return;
    }
    this.select('INTRO');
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
    const clip=this.animation.clip('dismounted','West','idle');
    if(!clip)return;
    try{
      const lease=await this.atlas.acquire(clip);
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
    this.trace('warhorse_attached_to_world');
  }
  private clearAttack():void {
    this.attack=undefined;
    this.pendingPlan=undefined;
    this.field.clear();
  }
  private route(to:Point,form:Form):Direction|null {
    return this.actor?this.navigation.heading(this.actor.point,to,form):null;
  }
  private hit(origin:Point,move:Move):void {
    if(!this.actor||!this.attack||this.attack.tested||!active(this.state))return;
    this.attack.tested=true;
    if(this.recentHit>0||this.host.blocked())return;
    const {hp,sanity}=cfg.moves[move];
    if(this.host.hitPlayer({origin,hp,sanity,source:this.actor.combatSource})){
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
    if(a.move==='hoof'){
      if(distance(origin,player)<=info.range)this.hit(origin,a.move);
    }else if(a.move==='veil'){
      if(this.veilCenters(a).some(p=>distance(p,player)<=info.range))this.hit(origin,a.move);
    }else if(overlapsContact({origin,axis:vector[a.direction],reach:info.range,halfWidth:info.halfWidth},player,6)){
      this.hit(origin,a.move);
    }
    a.tested=true;
  }
  private veilCenters(a:Attack):Point[]{
    const v=vector[a.direction],side:Point=[-v[1],v[0]];
    const center=scalePoint(a.origin,v,46);
    return [scalePoint(center,side,-57),center,scalePoint(center,side,57)];
  }
  private drawTelegraph(a:Attack):void {
    const info=cfg.moves[a.move],v=vector[a.direction],side:Point=[-v[1],v[0]];
    const [x,y]=a.origin;
    this.field.clear();
    const opacity=GraphicsQualitySystem.getInstance().getQuality()==='LOW'?.12:.21;
    const glowing=a.move==='veil'||a.move==='resonance';
    this.field.fillStyle(glowing?0x63894d:0xaf7138,opacity).lineStyle(1.8,glowing?0xdbeb9a:0xf1c76c,.90);
    if(a.move==='hoof'){this.field.fillCircle(x,y,info.range).strokeCircle(x,y,info.range);return;}
    if(a.move==='veil'){
      for(const p of this.veilCenters(a))this.field.fillCircle(p[0],p[1],info.range).strokeCircle(p[0],p[1],info.range);
      return;
    }
    const tail=scalePoint(a.origin,v,-5);
    const front=a.move==='charge'?this.navigation.move(a.origin,v,info.range,'mounted'):scalePoint(a.origin,v,info.range);
    const corners=[scalePoint(tail,side,info.halfWidth),scalePoint(front,side,info.halfWidth),
      scalePoint(front,side,-info.halfWidth),scalePoint(tail,side,-info.halfWidth)].map(([x,y])=>new Phaser.Math.Vector2(x,y));
    this.field.fillPoints(corners,true).strokePoints(corners,true);
  }
  private beginStrike(move:Move):void {
    const actor=this.actor;
    if(!actor)return;
    this.pendingPlan=undefined;
    this.attack={move,stage:'warning',time:0,origin:actor.point,direction:actor.facing,tested:false};
    this.drawTelegraph(this.attack);
    if(move==='veil'||move==='resonance'||move==='counter')this.host.notify(cfg.moves[move].name+' · Né khỏi vệt sáng.');
    this.trace('telegraph:'+move);
  }
  private strikeUpdate(delta:number):Intent {
    const a=this.attack,actor=this.actor;
    if(!a||!actor)return neutral;
    a.time+=delta;
    const info=cfg.moves[a.move];
    if(a.stage==='warning'){
      if(a.time<info.warn)return neutral;
      this.field.clear();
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
      if(a.time>=info.recovery){
        this.clearAttack();
        this.attackCooldown=180;
      }
      return neutral;
    }
    if(a.move==='charge'){
      const [vx,vy]=vector[a.direction],p=actor.point,target=this.host.player();
      const dx=target[0]-p[0],dy=target[1]-p[1];
      if(dx*vx+dy*vy>=-13&&dx*vx+dy*vy<27&&Math.abs(dx*(-vy)+dy*vx)<info.halfWidth+6)this.hit(p,a.move);
      if(a.time>=info.active||!this.navigation.allows(scalePoint(p,[vx,vy],7),'mounted')){
        a.stage='recovery';
        a.time=0;
        this.trace('recovery:'+a.move);
        return neutral;
      }
      return {heading:a.direction,pace:'fast',guard:false,multiplier:cfg.chargeMultiplier};
    }
    if(a.move==='veil'||a.move==='hoof'){
      const frame=actor.snapshot().index??0;
      const trigger=a.move==='veil'?cfg.moves.veil.impactFrame:cfg.moves.hoof.impactFrame;
      if(!a.tested&&actor.clip?.action==='rear'&&frame>=trigger){
        this.trace('contact:'+a.move);
        this.resolveStrike(a);
      }
    }
    if(a.time>info.active||(a.time>250&&actor.canAct&&actor.clip?.action!==info.action)){
      a.stage='recovery';
      a.time=0;
      this.trace('recovery:'+a.move);
    }
    return neutral;
  }
  private combat(delta:number):Intent {
    const actor=this.actor;
    if(!actor)return neutral;
    const mounted=this.state==='MOUNTED_COMBAT';
    if(this.attack)return this.strikeUpdate(delta);
    if(this.guard>0)return {...neutral,guard:true};
    if(this.attackCooldown>0||!actor.canAct)return neutral;
    if(!mounted&&!this.ascended&&this.hp<=Math.round(cfg.hp*cfg.ascensionRatio)){
      this.ascended=true;
      this.attackCooldown=1780;
      this.host.notify('Soulfire Ascension · Linh Hỏa thức tỉnh.');
      this.trace('ascension');
      void actor.act('soulAwakening');
      return neutral;
    }
    const target=this.host.player();
    const gap=distance(actor.point,target);
    if(!mounted&&this.guardCooldown<=0&&gap<61&&this.plan%3===1){
      this.guard=cfg.guardMs;
      this.guardCooldown=cfg.guardCooldownMs;
      this.trace('guard');
      return {...neutral,guard:true};
    }
    const moves=mounted?mountedPlan:footPlan;
    const planned=this.pendingPlan??moves[this.plan%moves.length];
    const aim=toward(actor.point,target),v=vector[aim],dx=target[0]-actor.point[0],dy=target[1]-actor.point[1];
    const lane=planned==='charge'?distance(actor.point,this.navigation.move(actor.point,v,cfg.moves.charge.range,actor.form)):Infinity;
    const move=lane<cfg.minimumChargeLane
      ? (this.plan%2===0?'spearI':'spearII') : planned;
    const info=cfg.moves[move],lateral=Math.abs(dx*(-v[1])+dy*v[0]);
    if(gap>Math.min(info.range+5,move==='charge'?184:126)||lateral>Math.max(18,info.halfWidth-4)){
      const p:Point=lateral>Math.max(18,info.halfWidth-4)
        ?(v[0]?[actor.point[0],target[1]]:[target[0],actor.point[1]]):target;
      const heading=this.route(p,actor.form)??this.route(target,actor.form);
      return {heading,pace:mounted?(gap>165?'fast':mountedSpeed):gap>91?'fast':'walk',guard:false};
    }
    if(actor.facing!==aim)return {heading:aim,pace:'walk',guard:false};
    this.plan++;
    this.beginStrike(move);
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
    const way=this.route(point(cfg.arena.handoff),'mounted');
    return {heading:way??(this.mountedStalls%2?'South':'West'),pace:'walk',guard:false};
  }
  update(delta:number):void {
    const actor=this.actor;
    if(!actor||this.abort.signal.aborted||this.state==='DORMANT')return;
    const dt=Math.min(55,delta);
    if(this.state==='INTRO'){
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
    if(active(this.state))intent=this.combat(dt);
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
      const refuge=point(cfg.arena.horseRefuge),drift=distance(this.horse.point,refuge)>21&&this.state==='DISMOUNTED_COMBAT';
      this.horse.update(dt,{...neutral,heading:drift?this.navigation.heading(this.horse.point,refuge,'warhorse'):null});
      this.horse.display(GraphicsQualitySystem.getInstance().getQuality(),false);
    }
  }
  private damage(value:number):void {
    if(!active(this.state)||!this.actor)return;
    this.hp=Math.max(this.state==='MOUNTED_COMBAT'?phaseHp:0,this.hp-value);
    if(this.state==='MOUNTED_COMBAT'&&this.hp<=phaseHp){
      this.select('TRANSITION_PENDING');
      this.clearAttack();
      this.actor.interrupt();
    }else if(this.hp<=0){
      this.select('RECOGNITION');
      this.clearAttack();
      this.actor.interrupt();
      this.host.victory();
    }
  }
  strike(hit:WardenPlayerStrike,damage:number):boolean {
    if(!active(this.state)||!this.actor||this.host.blocked())return false;
    const p=this.actor.point,dx=p[0]-hit.playerX,dy=p[1]-hit.playerY;
    const mounted=this.state==='MOUNTED_COMBAT',rx=mounted?17:9,ry=mounted?11:8;
    const nearestX=Phaser.Math.Clamp(hit.x,p[0]-rx,p[0]+rx),nearestY=Phaser.Math.Clamp(hit.y,p[1]-ry,p[1]+ry);
    if(!hit.isAoE&&dx*(hit.x-hit.playerX)+dy*(hit.y-hit.playerY)<-20)return false;
    if(Math.hypot(hit.x-nearestX,hit.y-nearestY)>hit.radius)return false;
    const heavy=!!(hit.isHeavy||hit.isWeaponArt);
    const guarded=this.guard>0&&!heavy;
    const vulnerability=this.attack?.stage==='recovery'?cfg.recoveryPunishFactor:1;
    this.damage(Math.max(1,Math.round(damage*(guarded?cfg.guardDamageFactor:vulnerability))));
    if(!active(this.state))return true;
    if(guarded){
      this.guard=0;
      this.attackCooldown=260;
      this.pendingPlan='counter';
      this.trace('guard_counter_armed');
    }else{
      this.poise+=hit.poiseDamage??(heavy?28:8);
      this.poiseTime=cfg.poiseResetMs;
      if(this.poise>=cfg.poiseThreshold){
        this.stagger(cfg.staggerMs);
      }else if(!this.attack&&!mounted&&this.dodgeCooldown<=0&&this.plan%3===2){
        this.dodgeCooldown=cfg.dodgeCooldownMs;
        void this.actor.act('dodge');
        this.trace('dodge');
      }else if(!this.attack&&this.actor.canAct&&this.attackCooldown<200){
        void this.actor.act('hurt');
      }
    }
    return true;
  }
  parry(source:unknown):boolean {
    if(!this.actor||source!==this.actor.combatSource)return false;
    if(active(this.state)){
      this.trace('parry');
      this.damage(cfg.parryDamage);
      if(active(this.state))this.stagger(cfg.parryStaggerMs);
    }
    return true;
  }
  lantern(p:Point):void {
    if(!this.actor||!active(this.state)||this.attack?.stage!=='warning'||
      (this.attack.move!=='veil'&&this.attack.move!=='resonance')||distance(this.actor.point,p)>cfg.lightRadius)return;
    this.trace('lantern_interrupt');
    this.stagger(cfg.staggerMs);
  }
  private stagger(duration:number):void {
    this.poise=0;
    this.guard=0;
    this.clearAttack();
    this.attackCooldown=duration;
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
    return {state:this.state,hp:this.hp,maxHp:cfg.hp,phaseHp,actor:this.actor?.snapshot(),horse:this.horse?.snapshot(),
      atlas:this.atlas?.stats(),events:[...this.events],attack:this.attack?{...this.attack}:undefined,
      transitionFrames:[...this.transitionFrames],transitionPeak:this.transitionPeak,error:this.error};
  }
  destroy():void {
    this.abort.abort();
    this.actor?.destroy();
    this.horse?.destroy();
    this.warmed?.release();
    this.atlas?.destroy();
    this.field.destroy();
  }
}
