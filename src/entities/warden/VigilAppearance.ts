import * as Phaser from 'phaser';
import { Animations, vector } from './WardenData';
import type { Direction, Point, Quality } from './WardenData';
import { HeadlessWarden } from './HeadlessWarden';
import { WardenAtlases } from './WardenAtlases';
import { WardenNavigation } from './WardenNavigation';
import type { Box } from './WardenNavigation';
import { ContentRegistry } from '../../registry/ContentRegistry';

export interface VigilBounds { x:number; y:number; width:number; height:number }
type RunKind='sighting'|'arena';
type Phase='loading'|'approach'|'recognition'|'departure'|'present';
interface Track { start:Point; stop:Point; end:Point; inDirection:Direction; gaze:Direction }

function findTrack(nav:WardenNavigation, near:Point, player:Point, kind:RunKind):Track|null {
  for(const dy of [0,-16,16,-32,32,-48,48]){
    for(const dx of [0,16,-16,32,-32]){
      const stop:Point=[near[0]+dx,near[1]+dy];
      const sign=stop[0]>=player[0]?1:-1;
      const start:Point=[stop[0]+sign*92,stop[1]];
      const end:Point=[stop[0]+sign*102,stop[1]];
      const gaze:Direction=sign>0?'West':'East';
      if(!nav.allows(stop,'mounted'))continue;
      if(kind==='arena')return {start:stop,stop,end:stop,inDirection:gaze,gaze};
      if(Math.abs(nav.move(start,[-sign,0],92,'mounted')[0]-stop[0])>1)continue;
      if(!nav.allows(start,'mounted')||!nav.allows(end,'mounted'))continue;
      if(Math.abs(nav.move(stop,[sign,0],102,'mounted')[0]-end[0])>1)continue;
      return {start,stop,end,inDirection:gaze,gaze};
    }
  }
  return null;
}

export class VigilAppearance {
  phase:Phase='loading';
  private actor?:HeadlessWarden;
  private atlases?:WardenAtlases;
  private abort=new AbortController();
  private hold=0;
  private visibleMs=0;
  private elapsed=0;
  private track:Track;
  private readonly navigation:WardenNavigation;
  readonly frameTimes:number[]=[];
  private fog?:Phaser.GameObjects.Ellipse;
  error?:string;
  constructor(private scene:Phaser.Scene, readonly kind:RunKind, near:Point, player:Point, bounds:VigilBounds, boxes:Box[]){
    const outside:Box[]=[
      {x:0,y:bounds.y-50,width:bounds.x,height:bounds.height+100},
      {x:bounds.x+bounds.width,y:bounds.y-50,width:80,height:bounds.height+100},
    ];
    // WardenNavigation uses positive coordinates. Project the game-space AABB into
    // the same origin used by the current Tiled zone, then adapt it back to world space.
    const mapBounds=new WardenNavigation(bounds.width,bounds.height,
      [...boxes,...outside].map(b=>({...b,x:b.x-bounds.x,y:b.y-bounds.y})));
    this.navigation=new WorldNavigation(mapBounds,bounds);
    const track=findTrack(this.navigation,near,player,kind);
    if(!track)throw Error('Không tìm được lối đi an toàn quanh dấu gác.');
    this.track=track;
  }
  async start():Promise<void>{
    const asset=ContentRegistry.getInstance().getAsset('HW-AST-CHAR-HEADLESSWARDEN')?.filePath;
    if(!asset)throw Error('Thiếu asset registry CHAR-006.');
    const base=new URL('../',new URL(asset,document.baseURI));
    const animations=await Animations.load(base,this.abort.signal);
    if(this.abort.signal.aborted)return;
    this.atlases=new WardenAtlases(this.scene.textures,animations,base,3);
    this.actor=new HeadlessWarden(this.scene,animations,this.atlases,this.navigation,this.track.start,
      'mounted',this.track.inDirection,{error:message=>{this.error=message;},marker:()=>{},contact:()=>{},detached:()=>{}});
    const warm=this.kind==='sighting'?['idle','walk','stop']:['idle'];
    await this.actor.enterPrepared(warm);
    this.abort.signal.throwIfAborted();
    if(!this.actor.clip)throw Error(this.error??'Không dựng được Kỵ Sĩ Vô Diện.');
    this.phase=this.kind==='arena'?'present':'approach';
    if(this.kind==='sighting'){
      const p=this.track.stop;
      this.fog=this.scene.add.ellipse(p[0]+27,p[1]+4,145,56,0xacc2ad,.11).setDepth(p[1]-1);
    }
  }
  get canSkip():boolean {return this.phase==='recognition'||this.phase==='departure';}
  get ready():boolean {return this.phase==='present';}
  update(dt:number,quality:Quality):boolean{
    if(!this.actor||this.phase==='loading')return false;
    this.elapsed+=dt;
    if(this.frameTimes.length<650)this.frameTimes.push(dt);
    this.actor.display(quality,false);
    const delta=Math.min(dt,60);
    let heading:Direction|null=null;
    if(this.phase==='approach'){
      const [x]=this.actor.point;
      if(Math.abs(x-this.track.stop[0])>2){
        heading=this.track.inDirection;
      }else{
        this.phase='recognition';
        this.hold=0;
      }
    }
    if(this.phase==='recognition'){
      this.hold+=delta;
      const glow=Math.sin(Math.min(1,this.hold/1050)*Math.PI);
      this.actor.look(glow);
      if(this.hold>1400){this.phase='departure';this.hold=0;}
    }else if(this.phase==='departure'){
      this.hold+=delta;
      this.actor.look(0,Math.max(.08,Math.min(1,1.45-this.hold/3700)));
      if(Math.abs(this.actor.point[0]-this.track.end[0])<=4)return true;
      heading=vector[this.track.gaze][0]>0?'West':'East';
    }
    this.actor.update(delta,{heading,pace:'walk',guard:false});
    this.visibleMs+=delta;
    return false;
  }
  snapshot(){
    return {kind:this.kind,phase:this.phase,actor:this.actor?.snapshot(),atlas:this.atlases?.stats(),
      visibleMs:this.visibleMs,elapsed:this.elapsed,samples:[...this.frameTimes],error:this.error};
  }
  destroy():void{
    this.abort.abort();
    this.actor?.destroy();
    this.atlases?.destroy();
    this.fog?.destroy();
  }
}

class WorldNavigation extends WardenNavigation {
  constructor(private readonly inner:WardenNavigation,private readonly bounds:VigilBounds){
    super(inner.width,inner.height,inner.obstacles);
  }
  override allows(point:Point,form:Parameters<WardenNavigation['allows']>[1]):boolean{
    return this.inner.allows([point[0]-this.bounds.x,point[1]-this.bounds.y],form);
  }
}
