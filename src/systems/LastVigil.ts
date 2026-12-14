import battleData from '../data/headlessWardenBattle.json';
import type { CinematicDialogueBeat } from '../ui/CinematicDialoguePlayer';
import type { SaveData } from './SaveManager';
import type { WardenEncounter,WardenHit,WardenPlayerStrike } from '../entities/warden/WardenEncounter';
import * as Phaser from 'phaser';
import type { ZoneId } from '../types';
import type { PlayerState } from '../state/PlayerState';
import type { Box } from '../entities/warden/WardenNavigation';
import type { Point } from '../entities/warden/WardenData';
import type { VigilAppearance, VigilBounds } from '../entities/warden/VigilAppearance';
import data from '../data/lastVigil.json';
import { GraphicsQualitySystem } from './GraphicsQualitySystem';
import { lastVigilAccepted,lastVigilReady,lastVigilVictorious,sanctumJournal,syncLastVigil } from './LastVigilProgress';

interface Site { id:string; zone:ZoneId; point:Point; title:string }
const sites:Site[]=data.sites.map(([id,zone,x,y,title])=>({
  id:String(id),zone:zone as ZoneId,point:[Number(x),Number(y)],title:String(title),
}));
const stoneIds=['stone1','stone2','stone3'];
const trailIds=['trail1','trail2','trail3'];
const phaseTwoCheckpoint='wdn06r1_phase2_checkpoint';
const flags=(id:string)=>'wdn05_'+id;
const clues:Record<string,string>={
  hoof:'Dấu móng hằn sâu rồi quay lại. Vết khắc trên đá cũng hướng về lối bắc.',
  ember:'Tàn lửa xanh nằm lạnh dưới rễ đá. Một dấu tuần đường chỉ về Xưởng Chuông Bỏ Hoang.',
  ledger:'Sổ gác ghi ba dấu đục trên bia dọc lối đá Rừng Sâu. Số dấu đục tăng dần theo hướng người đi.',
  stone1:'“Khi người đi đường trở lại…”',
  stone2:'“Chớ đóng lối…”',
  stone3:'“Cho tới khi nghe lời hồi đáp.”',
  trail1:'Những vết móng còn cháy dẫn lên cầu đá. Có vệt sáng đọng nơi chân cầu.',
  trail2:'Bia gác hướng về sân phía bắc. Một dấu lửa còn sót ở chân đường lên tàn tích.',
  trail3:'Sân gác nằm sau vòm đá. Màn sương ở phía nam vẫn là lối về.',
};


export interface VigilHost {
  zone():ZoneId;
  position():Point;
  bounds(zone:ZoneId):VigilBounds|undefined;
  boxes(zone:ZoneId):Box[];
  busy():boolean;
  message(text:string):void;
  hoofbeats():void;
  sanctumPortal(returning:boolean):void;
  dialogue(key:string):void;
  changed():void;
  battleCinematic(beats:CinematicDialogueBeat[],finished:()=>void):void;
  defensePose(): 'roll'|'guard'|'free';
  hitPlayer(hit:WardenHit):boolean;
  battleSave(name:string, position?:{x:number;y:number}):SaveData;
  savedAfterBattle():void;
}
export class LastVigil {
  private stoneStep=0;
  private zone?:ZoneId;
  private markers=new Map<string,Phaser.GameObjects.Container>();
  private appearance?:VigilAppearance;
  private request=0;
  private loading=false;
  private retryAt=0;
  private dying=false;
  private pendingFinal=false;
  private sight?:ReturnType<VigilAppearance['snapshot']>;
  private current?:Site;
  private battle?:WardenEncounter;
  private battleLoad=0;
  private battleStarting=false;
  private recovery?:SaveData;
  private lastBattle?:ReturnType<WardenEncounter['snapshot']>;
  private playerDead=false;
  constructor(private readonly scene:Phaser.Scene,private readonly state:PlayerState,private readonly host:VigilHost){
    syncLastVigil(state);
  }
  private has(id:string):boolean {return this.state.hasFlag(flags(id));}
  private all(ids:readonly string[]):boolean{return ids.every(id=>this.has(id));}
  private mark(id:string):void{
    if(this.has(id))return;
    this.state.setFlag(flags(id));
    syncLastVigil(this.state);
    this.host.changed();
  }
  mordric():string|undefined{
    if(!this.state.hasFlag('boss_hooded_knight_defeated')||!this.state.hasFlag('mordric_memory_intro_heard'))return undefined;
    if(!this.state.hasFlag('campfire_knight_q3_completed')&&!this.state.isQuestTaskCompleted('SQ08_PURIFY_FALLEN','t3'))return 'wdn05_mordric_crest';
    return !this.state.hasFlag(lastVigilAccepted)?'wdn05_mordric_offer':undefined;
  }
  vaelen():boolean {
    return this.has('accepted')&&this.has('oath_read')&&!this.has('vaelen_heard');
  }
  dialogueCompleted(flag?:string):void {
    if(flag===lastVigilAccepted){
      syncLastVigil(this.state,true);
      this.host.message('Phiên Gác Cuối Cùng · Tìm hai dấu vết ở lề Bắc Đường Mòn Quanh Co [J].');
    }else if(flag==='wdn05_vaelen_heard'||flag===lastVigilReady){
      syncLastVigil(this.state);
      this.host.message(flag===lastVigilReady?'Chương V · Đã đến phiên gác. Cuộc đối đầu chưa bắt đầu.':'Tìm điểm nghe vọng ở mép Khoảng Trống Thì Thầm [J].');
    }else return;
    this.host.changed();
  }
  private available(site:Site):boolean{
    if(site.zone!==this.zone)return false;
    if(site.id==='hoof'||site.id==='ember')return !this.has('traces')&&!this.has(site.id);
    if(site.id==='ledger')return this.has('traces')&&!this.has('ledger');
    if(stoneIds.includes(site.id))return this.has('ledger')&&!this.has('oath_read');
    if(site.id==='watch')return this.has('vaelen_heard')&&!this.has('sighting');
    if(site.id==='sanctum_entry'||site.id==='sanctum_exit')return this.has('sighting')||this.has('ready');
    if(site.id.startsWith('sanctum_'))return !this.state.hasFlag('wdn06_'+site.id);
    if(trailIds.includes(site.id))return this.has('sighting')&&!this.has(site.id);
    return this.has('ready')||(this.has('sighting')&&this.all(trailIds));
  }
  private setZone(next:ZoneId):void{
    if(this.zone===next)return;
    this.zone=next;
    this.stoneStep=0;
    this.current=undefined;
    this.clearAppearance();
    this.clearBattle();
    for(const image of this.markers.values())image.destroy();
    this.markers.clear();
  }
  private renderMarker(site:Site):void{
    if(this.markers.has(site.id))return;
    const [x,y]=site.point;
    const halo=this.scene.add.ellipse(0,-2,23,9,0x71b35c,.24);
    const rune=this.scene.add.text(0,-7,site.id.startsWith('stone')?'⌑':'·',{
      color:'#bbdda5',fontSize:'19px',fontFamily:'Georgia',stroke:'#17251b',strokeThickness:2,
    }).setOrigin(.5);
    this.markers.set(site.id,this.scene.add.container(x,y,[halo,rune]).setDepth(y+1));
  }
  candidate(): {x:number;y:number;dist:number;promptText:string;hasQuestPriority:boolean;action:()=>void}|undefined{
    const site=this.current;
    if(!site||!this.available(site))return undefined;
    const [x,y]=site.point,p=this.host.position();
    const dist=Math.hypot(x-p[0],y-p[1]);
    if(dist>52)return undefined;
    let title=site.title;
    if(site.id==='arena'&&this.has('ready')){
      if(this.battle?.busy||this.battleStarting)return undefined;
      title=this.state.hasFlag(lastVigilVictorious)?'Lắng nghe Người Gác':'Đáp lời thách đấu';
    }
    if(site.id==='watch'&&this.appearance)title=this.appearance.canSkip?'Bỏ qua cảnh quan sát':'Rời điểm quan sát';
    if(stoneIds.includes(site.id)&&this.all(stoneIds))title='Đối chiếu '+site.title.toLowerCase();
    return {x,y,dist,promptText:'[E] '+title,hasQuestPriority:site.id.startsWith('sanctum_')||(site.id==='arena'&&this.has('ready')),
      action:()=>this.interact(site)};
  }
  update(dt:number):void{
    if(this.dying||this.playerDead||!this.has('accepted'))return;
    this.setZone(this.host.zone());
    const p=this.host.position();
    this.current=undefined;
    let nearest=53;
    for(const site of sites){
      if(!this.available(site)){
        this.markers.get(site.id)?.destroy();
        this.markers.delete(site.id);
        continue;
      }
      const livePoint=site.id==='arena'?this.battle?.recognitionPoint:undefined;
      const activeSite=livePoint?{...site,point:livePoint}:site;
      const distance=Math.hypot(activeSite.point[0]-p[0],activeSite.point[1]-p[1]);
      if(distance<190)this.renderMarker(activeSite);
      const marker=this.markers.get(site.id);
      if(marker){
        const [x,y]=activeSite.point;
        marker.setPosition(x,y).setDepth(y+1).setVisible(distance<190);
      }
      if(distance<nearest){nearest=distance;this.current=activeSite;}
    }
    const arena=sites.find(site=>site.id==='arena')!;
    const nearArena=this.available(arena)&&Math.hypot(arena.point[0]-p[0],arena.point[1]-p[1])<250;
    if(this.appearance?.kind==='sighting'){
      const watch=sites.find(site=>site.id==='watch')!;
      if(Math.hypot(watch.point[0]-p[0],watch.point[1]-p[1])>107){
        this.clearAppearance();
        this.host.message('Tiếng vó tan trong sương. Có thể quay lại điểm quan sát.');
      }
    }else if(this.appearance?.kind==='arena'&&!nearArena){
      this.clearAppearance();
    }
    const b=battleData.arena;
    const within=this.zone==='forgotten_sanctum'&&p[0]>=b.x-12&&p[0]<=b.x+b.width+12&&p[1]>=b.y-12&&p[1]<=b.y+b.height+12;
    if(this.battle&&!within){
      const abandoned=this.battle.busy;
      this.clearBattle();
      if(abandoned)this.host.message('Đã rời sân gác. Hãy đáp lời thách đấu để bắt đầu lại.');
    }
    if(nearArena&&!this.appearance&&!this.loading&&!this.battle&&!this.battleStarting&&performance.now()>this.retryAt){
      if(this.state.hasFlag(lastVigilVictorious))void this.startBattle(true);
      else if(!this.has('ready'))void this.begin('arena',arena);
    }
    this.battle?.update(dt);
    if(this.appearance?.update(dt,GraphicsQualitySystem.getInstance().getQuality()))this.finishSighting();
    if(this.pendingFinal&&this.appearance?.ready&&this.current?.id==='arena'&&!this.host.busy()){
      this.pendingFinal=false;
      this.host.dialogue(this.has('ready')?'wdn05_final_return':'wdn05_final');
    }
  }
  private interact(site:Site):void{
    if(!this.available(site))return;
    if(site.id==='watch'){
      if(this.appearance?.canSkip){this.finishSighting();return;}
      if(this.appearance||this.loading){this.clearAppearance();return;}
      this.host.hoofbeats();
      this.host.message('Một tiếng… hai tiếng… Đừng bước vào vòng đá.');
      void this.begin('sighting',site);
      return;
    }
    if(site.id==='sanctum_entry'||site.id==='sanctum_exit'){
      this.host.sanctumPortal(site.id==='sanctum_exit');
      return;
    }
    if(site.id.startsWith('sanctum_')){
      const id='wdn06_'+site.id;
      this.state.setFlag(id);
      this.state.unlockLore(sanctumJournal.find(entry=>entry.id==='lore_'+id)!.id);
      this.host.dialogue(id);
      return;
    }
    if(site.id==='arena'){
      if(this.has('ready')){
        if(this.state.hasFlag(lastVigilVictorious)){
          if(this.battle)this.battle.recognize();
          else void this.startBattle(true);
        }else if(!this.battle)void this.startBattle(false);
        return;
      }
      this.pendingFinal=true;
      if(!this.appearance&&!this.loading)void this.begin('arena',site);
      return;
    }
    if(stoneIds.includes(site.id)){
      if(!this.all(stoneIds)){
        this.mark(site.id);
        this.host.message(clues[site.id]+(this.all(stoneIds)?' · Đối chiếu theo số vết đục từ một đến ba.':''));
        return;
      }
      if(stoneIds[this.stoneStep]!==site.id){
        this.stoneStep=0;
        this.host.message('Thứ tự chưa khớp. Bắt đầu ở mảnh có một vết đục.');
        return;
      }
      this.stoneStep++;
      if(this.stoneStep===stoneIds.length){
        this.mark('oath_read');
        this.host.message('Lời thề đã liền mạch. Hỏi Vaelen ở Trạm Lửa Rừng Ngoại Vi.');
      }else this.host.message(clues[site.id]);
      return;
    }
    this.mark(site.id);
    this.host.message(clues[site.id]);
    if(this.all(['hoof','ember'])&&!this.has('traces'))this.mark('traces');
  }
  private async begin(kind:'sighting'|'arena',site:Site):Promise<void>{
    const generation=++this.request,zone=site.zone;
    this.loading=true;
    const bounds=this.host.bounds(zone);
    if(!bounds){this.loading=false;return;}
    try{
      const {VigilAppearance}=await import('../entities/warden/VigilAppearance');
      if(this.dying||generation!==this.request||zone!==this.host.zone())return;
      const p:Point=kind==='arena'?[site.point[0]+57,site.point[1]-11]:[1800,-108];
      this.appearance=new VigilAppearance(this.scene,kind,p,this.host.position(),bounds,this.host.boxes(zone));
      await this.appearance.start();
      if(this.dying||generation!==this.request||zone!==this.host.zone())return;
      if(kind==='sighting')this.host.message('Tiếng thứ ba tắt hẳn. Có người đang đi qua sương.');
    }catch(error){
      if(this.dying||generation!==this.request)return;
      console.warn('[The Last Vigil]',error);
      this.clearAppearance();
      this.retryAt=performance.now()+3000;
      this.host.message('Đường gác đang khuất. Hãy lùi lại một bước rồi thử lại.');
    }finally{
      if(generation===this.request)this.loading=false;
    }
  }
  private finishSighting():void{
    this.sight=this.appearance?.snapshot();
    this.clearAppearance();
    this.mark('sighting');
    this.host.hoofbeats();
    this.host.message('Tiếng vó vọng qua màn sương. Cổng vừa hé ở mép Khoảng Trống Thì Thầm [E].');
  }
  private clearAppearance():void{
    this.request++;
    this.appearance?.destroy();
    this.appearance=undefined;
    this.loading=false;
    this.pendingFinal=false;
  }
  private async startBattle(won:boolean):Promise<void>{
    if(this.zone!=='forgotten_sanctum'||this.battle||this.battleStarting||this.dying||this.playerDead)return;
    const ticket=++this.battleLoad;
    this.battleStarting=true;
    this.clearAppearance();
    const resumeOnFoot=!won&&this.state.hasFlag(phaseTwoCheckpoint);
    if(!won)this.recovery=this.host.battleSave(resumeOnFoot?'PHIÊN GÁC · HẮC KIẾM':'TRƯỚC PHIÊN GÁC');
    try{
      const { WardenEncounter }=await import('../entities/warden/WardenEncounter');
      if(ticket!==this.battleLoad||this.dying)return;
      this.battle=new WardenEncounter(this.scene,this.host.boxes('forgotten_sanctum'),{
        player:()=>this.host.position(),
        defensePose:()=>this.host.defensePose(),
        blocked:()=>this.host.busy(),
        cinematic:(beats,onDone)=>this.host.battleCinematic(beats,onDone),
        notify:text=>this.host.message(text),
        hitPlayer:hit=>this.host.hitPlayer(hit),
        phaseTwo:()=>{
          if(this.state.hasFlag(phaseTwoCheckpoint))return;
          this.state.setFlag(phaseTwoCheckpoint);
          this.recovery=this.host.battleSave('PHIÊN GÁC · HẮC KIẾM',this.recovery?.playerPos);
        },
        victory:(horseFell)=>{
          if(this.state.hasFlag(lastVigilVictorious))return;
          if(horseFell)this.state.setFlag('wdn06_warhorse_fallen');
          this.state.setFlag(lastVigilVictorious);
          this.state.flags.delete(phaseTwoCheckpoint);
          syncLastVigil(this.state);
          this.recovery=undefined;
          this.host.changed();
          this.host.savedAfterBattle();
          this.host.message('Chương VII · Người gác đã hạ kiếm. Có thể tiến lại gần.');
        },
        recognition:()=>{
          if(!this.state.hasFlag('wdn06_recognition_heard')){
            this.state.setFlag('wdn06_recognition_heard');
            this.host.savedAfterBattle();
          }
        },
        hoofSfx:()=>this.host.hoofbeats(),
      },won,resumeOnFoot,this.state.hasFlag('wdn06_warhorse_fallen'));
      await this.battle.open();
    }catch(error){
      if(ticket!==this.battleLoad)return;
      console.warn('[WDN-06]',error);
      this.clearBattle();
      this.retryAt=performance.now()+2500;
      this.host.message('Lối gác chưa sẵn sàng. Hãy thử lại.');
    }finally{
      if(ticket===this.battleLoad)this.battleStarting=false;
    }
  }
  private clearBattle():void{
    this.battleLoad++;
    this.battleStarting=false;
    if(this.battle){
      this.lastBattle=this.battle.snapshot();
      this.battle.destroy();
      this.battle=undefined;
    }
    this.recovery=undefined;
  }
  death():void {this.playerDead=true;this.clearBattle();}
  checkpoint():SaveData|undefined{return this.recovery;}
  hud(){return this.battle?.status;}
  get inBattle():boolean{return this.battle?.busy??false;}
  strike(hit:WardenPlayerStrike,damage:number):boolean{return this.battle?.strike(hit,damage)??false;}
  parry(source:unknown):boolean{return this.battle?.parry(source)??false;}
  lantern(p:Point):void{this.battle?.lantern(p);}
  inspect(){return {site:this.current?.id,appearance:this.appearance?.snapshot(),lastSighting:this.sight,zone:this.zone,
    battle:this.battle?.snapshot(),lastBattle:this.lastBattle};}
  destroy():void{
    this.dying=true;
    this.clearBattle();
    this.clearAppearance();
    for(const image of this.markers.values())image.destroy();
    this.markers.clear();
  }
}
