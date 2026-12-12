import * as Phaser from 'phaser';
import { Animations } from '../../entities/warden/WardenData';
import type { Direction, Form, Point, Quality } from '../../entities/warden/WardenData';
import { HeadlessWarden, SpectralWarhorseController } from '../../entities/warden/HeadlessWarden';
import type { Intent, WardenHooks } from '../../entities/warden/HeadlessWarden';
import { decodeTiled, WardenNavigation } from '../../entities/warden/WardenNavigation';
import type { TiledMap } from '../../entities/warden/WardenNavigation';
import { WardenAtlases } from '../../entities/warden/WardenAtlases';
import { overlapsContact } from '../../entities/warden/WardenCombat';

const base=new URL('./wdn-assets/',location.href);
const node=<T extends HTMLElement>(id:string):T=>document.getElementById(id) as T;
const select=(id:string)=>node<HTMLSelectElement>(id);
const has=(id:string)=>node<HTMLInputElement>(id).checked;
const art=(file:string)=>new URL('art/'+file,base).href;
const sceneKey='char006.technical-preview';
const buildTime=performance.now();
const abandoned: object[]=[];
const ticks:number[]=[];
const codes=['W','A','S','D','SHIFT','T','J','G','K','X','ESC','B'];
const tilesets=[
  ['Grass','TX Tileset Grass.png'],['Stone Ground','TX Tileset Stone Ground.png'],['Wall','TX Tileset Wall.png'],
] as const;
const neutral: Intent={ heading:null,pace:'walk',guard:false };

class Preview extends Phaser.Scene {
  private animationData?: Animations;
  private atlases?: WardenAtlases;
  private actor?: HeadlessWarden;
  private horse?: SpectralWarhorseController;
  private keys?: Record<string, Phaser.Input.Keyboard.Key>;
  private stage?: ReturnType<typeof decodeTiled>;
  private navigation?: WardenNavigation;
  private target: Point=[0,0];
  private targetMarker?: Phaser.GameObjects.Ellipse;
  private facingOrder: Direction[]=[];
  private mounts=0;
  private opening=0;
  private attackCount=0;
  private controllingHorse=false;
  private quality:Quality='HIGH';
  private lastAt=0;
  private lastState='';
  private trace: { block:string; name:string; index:number; time:number }[]=[];
  private errors:string[]=[];
  private contacts=0;
  private hits=0;
  constructor(){super(sceneKey);}
  preload():void{
    this.load.tilemapTiledJSON('char006.wdn.map',art('tiled/warden-training.tmj'));
    for(const [key,file] of tilesets){
      this.load.spritesheet('char006.wdn.tiles.'+key,art('tiled/'+file),{frameWidth:32,frameHeight:32});
    }
    this.load.image('char006.wdn.meliodas',art('basis/meliodas_West.png'));
  }
  create():void{
    document.body.dataset.ready='loading';
    this.trace=[];
    this.errors=[];
    this.contacts=0;
    this.hits=0;
    this.mounts=0;
    this.lastAt=0;
    this.lastState='';
    this.facingOrder=[];
    const raw=this.cache.tilemap.get('char006.wdn.map').data as TiledMap;
    const stage=decodeTiled(raw);
    this.stage=stage;
    this.navigation=new WardenNavigation(stage.width,stage.height,stage.obstacles);
    const map=this.make.tilemap({key:'char006.wdn.map'});
    const named=tilesets.map(([key])=>map.addTilesetImage(key,'char006.wdn.tiles.'+key)).filter((t):t is Phaser.Tilemaps.Tileset=>!!t);
    map.createLayer('Floor',named)?.setDepth(-1);
    const obstacleLayer=map.getLayer('Visible stone obstacles');
    for(const row of obstacleLayer?.data??[])for(const tile of row){
      if(tile.index<1)continue;
      const set=[...named].reverse().find(candidate=>candidate.firstgid<=tile.index);
      if(!set)continue;
      const obstacle=stage.obstacles.find(box=>tile.pixelX+16>=box.x&&tile.pixelX+16<box.x+box.width&&
        tile.pixelY+16>=box.y&&tile.pixelY+16<box.y+box.height);
      this.add.image(tile.pixelX,tile.pixelY,'char006.wdn.tiles.'+set.name,tile.index-set.firstgid)
        .setOrigin(0).setDepth(obstacle?obstacle.y+obstacle.height:tile.pixelY+32);
    }
    this.cameras.main.setBounds(0,0,stage.width,stage.height).setZoom(2.2).centerOn(...stage.spawn);
    this.add.image(stage.spawn[0]+89,stage.spawn[1]+8,'char006.wdn.meliodas').setOrigin(.5,1).setScale(1.5).setDepth(stage.spawn[1]+8);
    this.targetMarker=this.add.ellipse(0,0,13,14,0x977755).setOrigin(.5,.75).setStrokeStyle(1,0xc9a86a);
    this.placeDummy(stage.spawn,'West');

    const keyboard=this.input.keyboard;
    this.keys=keyboard?.addKeys(codes.join(',')) as typeof this.keys;
    if(this.keys){
      for(const [key,dir] of [['W','North'],['A','West'],['S','South'],['D','East']] as const){
        this.keys[key].on('down',()=>{
          this.facingOrder=this.facingOrder.filter(entry=>entry!==dir);
          this.facingOrder.push(dir);
        });
      }
      const execute:Record<string,()=>void>={
        X:()=>this.actor?.queue('dismount'),K:()=>this.controlled()?.queue('dodge'),
        ESC:()=>this.controlled()?.interrupt(),B:()=>{if(this.horse)this.controllingHorse=!this.controllingHorse;},
        J:()=>this.attack(),
      };
      for(const [key,callback] of Object.entries(execute))this.keys[key].on('down',callback);
    }
    const abort=new AbortController();
    this.sys.events.once(Phaser.Scenes.Events.SHUTDOWN,()=>{
      abort.abort();
      this.opening++;
      this.clearActors();
      for(const key of Object.values(this.keys??{}))key.removeAllListeners();
      this.keys=undefined;
      this.atlases?.destroy();
      abandoned.push({name:'shutdown',...this.atlases?.stats(),actors:0});
      this.atlases=undefined;
      this.animationData=undefined;
      document.body.dataset.ready='stopped';
    });
    void Animations.load(base,abort.signal).then(async data=>{
      if(abort.signal.aborted)return;
      this.animationData=data;
      this.atlases=new WardenAtlases(this.textures,data,base);
      await this.spawn();
    }).catch(error=>{if(!abort.signal.aborted)this.showError(String(error));});
  }
  controlled():HeadlessWarden|undefined { return this.controllingHorse ? this.horse : this.actor; }
  private clearActors():void{
    this.actor?.destroy();
    this.horse?.destroy();
    this.actor=undefined;
    this.horse=undefined;
    this.controllingHorse=false;
  }
  async spawn():Promise<void>{
    if(!this.animationData||!this.atlases||!this.navigation||!this.stage)return;
    const ticket=++this.opening;
    this.clearActors();
    this.attackCount=0;
    this.trace=[];
    this.hits=0;
    this.contacts=0;
    this.mounts=0;
    document.body.dataset.ready='loading';
    const form=select('form').value as Form,direction=select('direction').value as Direction;
    this.placeDummy(this.stage.spawn,direction,form);
    this.actor=new HeadlessWarden(this,this.animationData,this.atlases,this.navigation,this.stage.spawn,form,direction,this.hooks());
    await this.actor.enter();
    if(ticket!==this.opening)return;
    if(this.actor.clip)document.body.dataset.ready='true';
    else document.body.dataset.ready='error';
    node('stage').focus();
  }
  private attack():void{
    const actor=this.controlled();
    if(!actor||actor.form==='warhorse')return;
    const actions=actor.form==='mounted'?['spearAttack','spearAttackII']:
      ['swordAttack','swordAttackII','swordAttackIII'];
    actor.queue(actions[this.attackCount++%actions.length]);
  }
  private hooks():WardenHooks{
    return {
      marker:(event,clip)=>{
        this.trace.push({block:clip.id,name:event.name,index:event.index,time:performance.now()-buildTime});
        if(this.trace.length>100)this.trace.shift();
      },
      contact:window=>{
        this.contacts++;
        if(overlapsContact(window,this.target,7)){
          this.hits++;
          this.targetMarker?.setFillStyle(0xb55b49);
        }
      },
      detached:(point,direction)=>{
        if(!this.navigation||!this.animationData||!this.atlases||this.horse)return;
        this.mounts++;
        this.horse=new SpectralWarhorseController(this,this.animationData,this.atlases,this.navigation,point,direction,this.hooks());
        void this.horse.enter();
      },
      error:message=>this.showError(message),
    };
  }
  private placeDummy(origin:Point,dir:Direction,form:Form='mounted'):void{
    const reach=form==='dismounted'?30:42;
    const offset:Record<Direction,Point>={West:[-reach,0],East:[reach,0],North:[0,-reach],South:[0,reach]};
    this.target=[origin[0]+offset[dir][0],origin[1]+offset[dir][1]];
    this.targetMarker?.setPosition(...this.target).setDepth(this.target[1]).setFillStyle(0x977755);
  }
  private showError(message:string):void{
    this.errors.push(message);
    node('warning').textContent=message;
  }
  act(action:string):void{
    const actor=this.controlled();
    if(!actor)return;
    if(action==='dummy'){this.placeDummy(actor.point,actor.facing,actor.form);return;}
    if(action==='cancel'){actor.interrupt();return;}
    if(action==='dismount'){this.actor?.queue(action);return;}
    if(action==='attack'){this.attack();return;}
    if(action!=='idle')actor.queue(action);
  }
  update(_time:number,delta:number):void{
    if(!this.keys||!this.actor)return;
    const keys=this.keys;
    const down:Record<Direction,boolean>={North:keys.W.isDown,South:keys.S.isDown,West:keys.A.isDown,East:keys.D.isDown};
    const heading=this.facingOrder.filter(dir=>down[dir]).at(-1)??null;
    const input:Intent={heading,pace:keys.SHIFT.isDown?'fast':keys.T.isDown?'trot':'walk',guard:keys.G.isDown};
    const controlled=this.controlled();
    this.actor.update(delta,controlled===this.actor?input:neutral);
    this.horse?.update(delta,controlled===this.horse?input:neutral);
    this.quality=select('quality').value as Quality;
    this.actor.display(this.quality,has('anchors'));
    this.horse?.display(this.quality,has('anchors'));
    if(controlled)this.cameras.main.centerOn(...controlled.point);
    if(this.lastAt>0)ticks.push(performance.now()-this.lastAt);
    this.lastAt=performance.now();
    if(ticks.length>7200)ticks.shift();
    const active=controlled?.snapshot();
    const status=[active?.clip,active?.pending?'Đang tải atlas':'',this.trace.at(-1)?.name,
      'Chạm '+this.contacts,'Trúng '+this.hits,'Atlas '+(this.atlases?.stats().resident??0)].filter(Boolean).join(' · ');
    if(status!==this.lastState){node('status').textContent=status;this.lastState=status;}
  }
  inspect(){
    return { actor:this.actor?.snapshot(),horse:this.horse?.snapshot(),quality:this.quality,
      controlled:this.controllingHorse?'warhorse':'warden',contacts:this.contacts,hits:this.hits,detachments:this.mounts,
      events:[...this.trace],errors:[...this.errors],atlas:this.atlases?.stats(),target:this.target };
  }
}
const preview=new Preview();
const game=new Phaser.Game({
  type:location.search.includes('canvas=1')?Phaser.CANVAS:Phaser.AUTO,
  width:1280,height:720,parent:'game',pixelArt:true,roundPixels:true,
  backgroundColor:'#1e2a22',audio:{noAudio:true},scene:preview,
});
for(const id of ['form','direction'])select(id).addEventListener('change',()=>{void preview.spawn();});
for(const button of document.querySelectorAll<HTMLButtonElement>('button[data-act]')){
  button.addEventListener('click',()=>{preview.act(button.dataset.act??'');node('stage').focus();});
}
node('pause').addEventListener('click',()=>{
  if(game.scene.isPaused(sceneKey))game.scene.resume(sceneKey);else game.scene.pause(sceneKey);
  node('stage').focus();
});
node('zone').addEventListener('click',()=>{
  if(game.scene.isActive(sceneKey)||game.scene.isPaused(sceneKey)){
    game.scene.stop(sceneKey);node('zone').textContent='Vào lại sân thử';
  }else{
    game.scene.start(sceneKey);node('zone').textContent='Rời sân thử';
  }
});
Object.assign(window,{wardenQA:{
  inspect:()=>preview.inspect(),ticks:()=>[...ticks],clearTicks:()=>{ticks.length=0;},shutdown:()=>[...abandoned],
  renderer:()=>game.renderer.type===Phaser.WEBGL?'WebGL':'Canvas',offline:true,
}});
window.addEventListener('pagehide',()=>game.destroy(true),{once:true});
