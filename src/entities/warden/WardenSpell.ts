import cfg from '../../data/headlessWardenBattle.json';
import type { Point } from './WardenData';
import { distance, type ArenaNavigation } from './WardenArenaNavigation';
import { overlapsContact, type ContactWindow } from './WardenCombat';
import type { Soulfire } from './Soulfire';

export const advice = {
  veil: 'Rời ba dấu ấn.',
  trident: 'Né vào khe giữa các tia.',
  march: 'Bước ngang khỏi đường vó ngựa.',
  prison: 'Áp sát trước khi vòng siết lại.',
  rift: 'Né ngang vệt kiếm.',
  resonance: 'Áp sát hoặc lùi khỏi vòng.',
  cross: 'Né chéo khỏi tâm thập tự.',
  wisp: 'Lách ngang đường cầu lửa.',
};
export type Spell = keyof typeof advice;
export function isSpell(move: keyof typeof cfg.moves): move is Spell {
  return Object.prototype.hasOwnProperty.call(advice,move);
}

const offset = ([x,y]:Point,[u,v]:Point,n:number):Point=>[x+u*n,y+v*n];
const unit = (p:Point,q:Point,fallback:Point):Point=>{
  const n=distance(p,q);
  return n<.01?fallback:[(q[0]-p[0])/n,(q[1]-p[1])/n];
};
const perpendicular = ([u,v]:Point):Point=>[-v,u];

export interface Cast {
  kind: Spell;
  origin: Point;
  seals: Point[];
  rays: ContactWindow[];
  duration: number;
  elapsed: number;
}

// Lock every target when its warning appears. Actual hits and graphics read this
// same plan, including any short lanes clipped by the Tiled arena.
export function planSpell(kind:Spell, origin:Point, facing:Point, aim:Point, nav:ArenaNavigation):Cast {
  const {range,halfWidth}=cfg.moves[kind];
  const axis=unit(origin,aim,facing);
  const cast:Cast={kind,origin,seals:[],rays:[],duration:0,elapsed:-1};
  const line=(p:Point,dir:Point)=>{
    const reach=distance(p,nav.move(p,dir,range,'dismounted'));
    if(reach>1)cast.rays.push({origin:p,axis:dir,reach,halfWidth});
  };
  if(kind==='veil'){
    const center=nav.nearest(offset(origin,axis,Math.min(distance(origin,aim),cfg.moves.veil.castRange)),'dismounted')??origin;
    const side=perpendicular(facing);
    cast.seals=[nav.move(center,side,60,'dismounted'),center,nav.move(center,[-side[0],-side[1]],60,'dismounted')];
  }else if(kind==='trident'){
    const angle=Math.atan2(axis[1],axis[0]);
    for(const a of [angle-.55,angle,angle+.55])line(origin,[Math.cos(a),Math.sin(a)]);
  }else if(kind==='march'){
    for(const step of [34,76,118,160,202]){
      const p=nav.move(origin,axis,step,'dismounted');
      if(distance(origin,p)<step-1)break;
      cast.seals.push(p);
    }
    cast.duration=Math.max(0,cast.seals.length-1)*cfg.moves.march.interval;
  }else if(kind==='cross'){
    const p=nav.nearest(aim,'dismounted')??origin;
    for(const dir of [[1,0],[-1,0],[0,1],[0,-1]] as Point[])line(p,dir);
  }else if(kind==='rift'||kind==='wisp'){
    line(origin,axis);
    if(kind==='wisp')cast.duration=cfg.moves.wisp.flightMs;
  }else cast.duration=cfg.moves[kind].waveMs;
  return cast;
}

function waveRadius(cast:Cast,ms:number):number {
  const info=cfg.moves[cast.kind==='prison'?'prison':'resonance'];
  const t=Math.max(0,ms)/cast.duration;
  const start=info.safeCore+info.halfWidth;
  return start+(info.range-start)*(cast.kind==='prison'?1-t:t);
}

// Test the full distance travelled since the previous simulation tick. The
// encounter consumes at most one hit per cast, even at a ray intersection.
export function advanceSpell(cast:Cast,elapsed:number,player:Point):boolean {
  const {kind,origin,rays,seals,duration,elapsed:prev}=cast;
  if(prev>=duration)return false;
  const now=cast.elapsed=Math.min(elapsed,duration);
  const {range,halfWidth}=cfg.moves[kind];
  if(kind==='resonance'||kind==='prison'){
    const r=waveRadius(cast,now),last=waveRadius(cast,prev),gap=distance(player,origin);
    return gap>=Math.min(r,last)-halfWidth&&gap<=Math.max(r,last)+halfWidth;
  }
  if(kind==='march'||kind==='veil'){
    return seals.some((p,i)=>{
      const trigger=kind==='march'?i*cfg.moves.march.interval:0;
      return prev<trigger&&trigger<=now&&distance(p,player)<=range;
    });
  }
  if(kind==='wisp'){
    const ray=rays[0];
    if(!ray)return false;
    const dx=player[0]-origin[0],dy=player[1]-origin[1];
    const projected=dx*ray.axis[0]+dy*ray.axis[1];
    const along=Math.min(now*ray.reach/duration,Math.max(Math.max(0,prev)*ray.reach/duration,projected));
    return distance(offset(origin,ray.axis,along),player)<=halfWidth;
  }
  return rays.some(ray=>overlapsContact(ray,player,0));
}

export function drawSpell(fx:Soulfire,cast:Cast,progress:number,age:number):void {
  const {kind,origin,rays,seals,duration,elapsed}=cast;
  const burst=age>=0;
  const {range,halfWidth}=cfg.moves[kind];
  if(kind==='resonance'||kind==='prison'){
    const inner=cfg.moves[kind].safeCore,outer=range+halfWidth;
    if(!burst){
      fx.band(origin,inner,outer,kind==='prison');
      fx.ring(origin,inner,kind==='prison'?.25:progress);
      fx.ring(origin,outer,kind==='prison'?progress:.25);
    }else if(age<=duration){
      const radius=waveRadius(cast,elapsed);
      fx.band(origin,radius-halfWidth,radius+halfWidth,kind==='prison');
      fx.ring(origin,radius,1,true);
    }
  }else if(kind==='veil'||kind==='march'){
    seals.forEach((p,i)=>{
      const delay=kind==='march'?i*cfg.moves.march.interval:0;
      const t=age-delay;
      if(t<225)fx.seal(p,range,t>=0?1-t/225:Math.max(.16,progress-delay/1150),t>=0);
    });
  }else if(kind==='wisp'){
    const ray=rays[0];
    if(!ray)return;
    if(!burst)fx.ray(origin,ray.axis,ray.reach,halfWidth,false);
    if(age<=duration)fx.orb(origin,ray.axis,ray.reach*Math.max(0,elapsed)/duration,halfWidth,progress);
  }else if(age<225){
    for(const ray of rays)fx.ray(ray.origin,ray.axis,ray.reach,halfWidth,burst);
  }
}
