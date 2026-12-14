import * as Phaser from 'phaser';
import { adjacent, attach, characterId, directions, isGait, scale, vector } from './WardenData';
import type { Animations, Clip, Direction, Form, Frame, Point, Quality } from './WardenData';
import type { WardenNavigation } from './WardenNavigation';
import { Timeline } from './Timeline';
import type { Marker } from './Timeline';
import type { AtlasLease, WardenAtlases } from './WardenAtlases';
import { WardenRenderer } from './WardenRenderer';
import { resolveContact } from './WardenCombat';
import type { ContactWindow } from './WardenCombat';

export interface Intent { heading: Direction | null; pace: 'walk' | 'trot' | 'fast'; guard: boolean; multiplier?: number; travel?: Point; combat?: boolean; maxStep?: number }
export interface WardenHooks {
  marker: (event: Marker, clip: Clip) => void;
  contact: (window: ContactWindow) => void;
  detached: (point: Point, direction: Direction) => void;
  error: (message: string) => void;
}
const gait: Record<string, readonly [number,number]> = {
  run:[38,.35], trot:[29,.50], gallop:[42,.34], dismountedWalk:[24,.62], horseWalk:[21,.62],
};

function combatTempo(action: string): number {
  if (action==='turn') return 2.15;
  if (action==='hurt'||action==='dodge') return 1.55;
  if (action==='rear'||action.startsWith('swordAttack')||action.startsWith('spearAttack')) return 1.32;
  return 1;
}

export class HeadlessWarden {
  readonly characterId = characterId;
  private clock: Timeline | null = null;
  private lease: AtlasLease | null = null;
  private prepared: AtlasLease | null = null;
  private revision = 0;
  private pending: string | null = null;
  private dead = false;
  private request: { action: string; expires: number } | null = null;
  private readonly renderer: WardenRenderer;
  private formValue: Form;
  private facingValue: Direction;
  private pointValue: Point;
  private time = 0;
  private dismountOrigin: Point | null = null;
  private separatedHorse: Point | null = null;
  private handoff = false;
  private interrupted = false;
  private defeat = false;
  private previousSpeed = 0;
  private holdAction?: string;
  constructor(
    scene: Phaser.Scene, private readonly animations: Animations, private readonly atlases: WardenAtlases,
    private readonly navigation: WardenNavigation, spawn: Point, form: Form, direction: Direction,
    private readonly hooks: WardenHooks,
  ) {
    this.renderer = new WardenRenderer(scene,animations,atlases);
    this.pointValue=spawn;
    this.formValue=form;
    this.facingValue=direction;
  }
  get point(): Point { return this.pointValue; }
  get form(): Form { return this.formValue; }
  get facing(): Direction { return this.facingValue; }
  get clip(): Clip | undefined { return this.clock?.clip; }
  get frame(): Frame | undefined { return this.clock?.frame; }
  get combatSource(): Phaser.GameObjects.Container { return this.renderer.container; }
  get canAct(): boolean { return !!this.clock && !this.pending && (this.clock.clip.loop || this.clock.done); }
  canDismountHere(): boolean {
    const clip=this.animations.clip(this.form,this.facing,'dismount');
    return !!clip&&this.canDismount(clip);
  }
  // Give the loader the warning interval to decode the next action.
  async prepare(action:string):Promise<void>{
    const clip=this.animations.clip(this.form,this.facing,action);
    if(!clip||this.dead)return;
    try{
      const lease=await this.atlases.acquire(clip);
      lease.release();
    }catch(error){if(!this.dead)this.hooks.error(String(error));}
  }
  async act(action:string,hold=false):Promise<boolean>{
    this.holdAction=hold?action:undefined;
    return this.play(action);
  }
  async enter(): Promise<void> { await this.play('idle'); }
  async enterPrepared(actions: readonly string[]): Promise<void> {
    const clips=actions.map(action=>this.animations.clip(this.form,this.facing,action))
      .filter((clip):clip is Clip=>!!clip);
    // Preload the other standing poses so a change of heading can settle
    // without waiting on a decode. Combat clips still stream on demand.
    for(const side of directions){
      const idle=this.animations.clip(this.form,side,'idle');
      if(idle)clips.push(idle);
    }
    const reservation=await this.atlases.acquire(...clips);
    if(this.dead){reservation.release();return;}
    this.prepared?.release();
    this.prepared=reservation;
    await this.enter();
  }
  setLift(height:number):void {
    if(this.renderer.lift===height||this.dead)return;
    this.renderer.lift=height;
    this.draw();
  }
  look(strength: number, opacity=1): void {
    this.renderer.recognition=strength;
    this.renderer.container.setAlpha(opacity);
    this.draw();
  }
  display(quality: Quality, guides: boolean): void {
    if(this.renderer.quality===quality&&this.renderer.guides===guides)return;
    this.renderer.quality=quality;
    this.renderer.guides=guides;
    this.draw();
  }
  private draw(): void {
    if(this.frame&&this.clip){
      const y=Math.max(this.point[1],this.separatedHorse?.[1]??this.point[1]);
      this.renderer.show(this.clip,this.frame,this.dismountOrigin??this.point,y);
    }
  }
  private dispatch(events: readonly Marker[],clip: Clip): void {
    for(const event of events){
      if(event.name==='facing_commit'&&clip.to)this.facingValue=clip.to;
      if(event.name==='handoff'&&!this.handoff&&this.dismountOrigin){
        this.handoff=true;
        this.formValue='dismounted';
        this.updateRoots(event.frame);
      }
      const window=resolveContact(clip,event,this.point);
      if(window)this.hooks.contact(window);
      this.hooks.marker(event,clip);
    }
  }
  private updateRoots(frame: Frame): void {
    if(!this.dismountOrigin||!this.handoff)return;
    const {anchors}=frame;
    if(anchors.riderRoot)this.pointValue=attach(this.dismountOrigin,anchors.riderRoot,anchors.ground);
    if(anchors.horseRoot)this.separatedHorse=attach(this.dismountOrigin,anchors.horseRoot,anchors.ground);
  }
  private canDismount(clip: Clip): boolean {
    return clip.entries.every(({anchors:a}) => a.horseRoot&&a.riderRoot&&
      this.navigation.allows(attach(this.point,a.horseRoot,a.ground),'warhorse')&&
      this.navigation.allows(attach(this.point,a.riderRoot,a.ground),'dismounted'));
  }
  private async play(action: string): Promise<boolean> {
    const clip=this.animations.clip(this.form,this.facing,action);
    if(this.dead||!clip||this.pending===clip.id)return false;
    if(action==='dismount'&&!this.canDismount(clip)){
      this.hooks.error('Cần chỗ trống để xuống ngựa.');
      return false;
    }
    const previous=this.lease;
    const ticket=++this.revision;
    this.pending=clip.id;
    const reserve=action==='dismount'?
      [...directions.map(side=>this.animations.clip('dismounted',side,'idle')),this.animations.clip('warhorse',this.facing,'idle')]
        .filter((item):item is Clip=>!!item):[];
    try{
      const lease=await this.atlases.acquire(clip,...reserve);
      if(this.dead||ticket!==this.revision){lease.release();return false;}
      this.pending=null;
      this.lease=lease;
      this.clock=new Timeline(clip);
      if(action==='dismount'){
        this.dismountOrigin=this.point;
        this.handoff=false;
        this.interrupted=false;
      }
      this.dispatch(this.clock.enter(),clip);
      if(this.handoff&&action==='idle')this.dismountOrigin=null;
      this.draw();
      // During the handoff the old lease owns both actors' idle textures.
      // detached() acquires the horse synchronously before we release it.
      if(this.handoff&&action==='idle'&&this.separatedHorse){
        this.hooks.detached(this.separatedHorse,this.facing);
        this.handoff=false;
        this.separatedHorse=null;
        this.prepared?.release();
        this.prepared=null;
      }
      previous?.release();
      return true;
    }catch(error){
      if(!this.dead&&ticket===this.revision){
        this.pending=null;
        this.hooks.error(String(error));
      }
      return false;
    }
  }
  queue(action: string): void { this.request={action,expires:this.time+550}; }
  interrupt(): void {
    this.request=null;
    if(this.dead||!this.clock)return;
    const action=this.clock.clip.action;
    if(action==='defeat')return;
    if(action==='dismount'&&this.interrupted)return;
    if(!this.clock.done&&!this.clock.clip.loop)this.dispatch(this.clock.interrupt(),this.clock.clip);
    if(action==='dismount'&&this.handoff){
      // Root transfer is committed. Finish the authored landing once, with no combat.
      this.interrupted=true;
      return;
    }
    this.revision++;
    this.pending=null;
    this.dismountOrigin=null;
    this.separatedHorse=null;
    void this.play('idle');
  }
  update(delta: number, input: Intent): void {
    const clock=this.clock;
    if(this.dead||!clock)return;
    const dt=Math.max(0,Math.min(250,delta));
    this.time+=dt;
    if(this.request&&this.request.expires<this.time)this.request=null;
    if(this.pending)return;
    const {clip}=clock;
    // A turn lands in the next direction's standing pose. Let combat pick the
    // next gait or action directly, without loading an intermediate idle.
    const landed=input.combat&&clip.action==='turn'&&clock.done;
    if(!clip.loop&&!landed){
      if(clock.done)return;
      const start=clock.progress;
      // Advance authored poses and contact markers on the same clock. Never retime handoff.
      const rate = input.combat ? combatTempo(clip.action) : 1;
      const events=clock.advance(dt*rate);
      if(clip.action==='dodge'){
        const phase=(t:number)=>Math.max(0,Math.min(1,(t-.15)/.45));
        const [x,y]=vector[this.facing];
        this.pointValue=this.navigation.move(this.point,[-x,-y],20*(phase(clock.progress)-phase(start)),this.form);
      }else if(clip.action==='stop'){
        const distance=this.previousSpeed*(1-clock.progress)**2*dt/1000;
        this.pointValue=this.navigation.move(this.point,vector[this.facing],distance,this.form);
      }
      this.dispatch(events,clip);
      this.updateRoots(clock.frame);
      this.draw();
      if(clock.done){
        if(clip.action==='dismount')void this.play('idle');
        else if(clip.action==='defeat'||clip.action===this.holdAction)this.defeat=clip.action==='defeat';
        else if(!input.combat||clip.action!=='turn')void this.play('idle');
      }
      return;
    }
    if(this.defeat)return;
    if(this.request){
      const {action}=this.request;
      this.request=null;
      if(this.animations.clip(this.form,this.facing,action)){void this.play(action);return;}
    }
    if(input.guard&&this.form==='dismounted'){
      if(clip.action!=='guard')void this.play('guard');
    }else if(input.heading&&input.heading!==this.facing){
      void this.play('turn'+adjacent(this.facing,input.heading));
    }else if(input.heading){
      const action=input.pace==='fast'?(this.form==='dismounted'?'run':'gallop'):
        input.pace==='trot'&&this.form!=='dismounted'?'trot':'walk';
      if(clip.action!==action){void this.play(action);return;}
      const cycle=gait[action==='walk'?(this.form==='dismounted'?'dismountedWalk':'horseWalk'):action];
      const speed=(cycle[0]*scale/cycle[1])/(clip.durationMs/1000);
      this.previousSpeed=speed;
      const pace=dt*(input.multiplier??1);
      const distance=speed*pace/1000;
      const next=this.navigation.move(this.point,input.travel??vector[input.heading],
        Math.min(input.maxStep??Infinity,distance),this.form);
      const moved=Math.hypot(next[0]-this.point[0],next[1]-this.point[1]);
      this.pointValue=next;
      if(distance>0) this.dispatch(clock.advance(pace*moved/distance),clip);
      this.draw();
      return;
    }else if(clip.action!=='idle'){
      // A stationary windup must not slide forward under a locked telegraph.
      void this.play(!input.combat&&isGait(clip.action)&&this.form!=='dismounted'?'stop':'idle');
    }
    this.dispatch(clock.advance(dt),clip);
    this.draw();
  }
  snapshot() {
    return { id:this.characterId,form:this.form,facing:this.facing,point:this.point,clip:this.clip?.id,
      index:this.clock?.index,frame:this.clock?.index,pending:this.pending,owner:this.frame?.ownership.riderRoot,
      horseRoot:this.separatedHorse,poseAngle:this.frame?.artAngle };
  }
  destroy(): void {
    if(this.dead)return;
    this.dead=true;
    this.revision++;
    this.renderer.destroy();
    this.lease?.release();
    this.prepared?.release();
  }
}

export class SpectralWarhorseController extends HeadlessWarden {
  constructor(scene: Phaser.Scene, animations: Animations, atlases: WardenAtlases,
    navigation: WardenNavigation, spawn: Point, direction: Direction, hooks: WardenHooks) {
    super(scene,animations,atlases,navigation,spawn,'warhorse',direction,hooks);
  }
}
