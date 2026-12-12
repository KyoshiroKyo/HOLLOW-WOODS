import { WardenNavigation } from './WardenNavigation';
import type { Box } from './WardenNavigation';
import { directions, vector } from './WardenData';
import type { Direction, Form, Point } from './WardenData';

export interface ArenaBounds extends Box {}
export const distance = (a:Point,b:Point): number => Math.hypot(a[0]-b[0],a[1]-b[1]);
export const toward = (from:Point,to:Point): Direction => {
  const dx=to[0]-from[0],dy=to[1]-from[1];
  return Math.abs(dx)>=Math.abs(dy)?dx>=0?'East':'West':dy>=0?'South':'North';
};
export function contains(b:Box,p:Point,pad=0):boolean {
  return p[0]>=b.x-pad&&p[0]<=b.x+b.width+pad&&p[1]>=b.y-pad&&p[1]<=b.y+b.height+pad;
}

export class ArenaNavigation extends WardenNavigation {
  private readonly local: WardenNavigation;
  constructor(readonly bounds:ArenaBounds, boxes:readonly Box[]) {
    super(bounds.width,bounds.height,boxes);
    this.local=new WardenNavigation(bounds.width,bounds.height,boxes.map(b=>({...b,x:b.x-bounds.x,y:b.y-bounds.y})));
  }
  override allows(p:Point,form:Form):boolean {
    return this.local.allows([p[0]-this.bounds.x,p[1]-this.bounds.y],form);
  }
  nearest(p:Point,form:Form):Point|null {
    if(this.allows(p,form))return p;
    for(let r=12;r<=100;r+=12){
      for(const [dx,dy] of [[r,0],[-r,0],[0,r],[0,-r],[r,r],[-r,r],[r,-r],[-r,-r]]){
        const candidate:Point=[p[0]+dx,p[1]+dy];
        if(this.allows(candidate,form))return candidate;
      }
    }
    return null;
  }
  heading(from:Point,to:Point,form:Form):Direction|null{
    if(distance(from,to)<8)return null;
    const first=toward(from,to);
    if(distance(this.move(from,vector[first],11,form),from)>10){
      const det=Math.abs(vector[first][0]?from[1]-to[1]:from[0]-to[0]);
      const axisDistance=vector[first][0]?Math.abs(from[0]-to[0]):Math.abs(from[1]-to[1]);
      if(axisDistance>=det||det<12)return first;
    }
    // Bounded cardinal search around the current root. Quantize relative to it
    // so the returned first hop is reachable by the same swept-body movement.
    const step=16,queue:{p:Point;dir:Direction|null}[]=[{p:from,dir:null}];
    const visited=new Set([from.join(',')]);
    let nearest=distance(from,to),best:Direction|null=null;
    for(let i=0;i<queue.length&&i<350;i++){
      const node=queue[i],gap=distance(node.p,to);
      if(node.dir&&gap<nearest){nearest=gap;best=node.dir;}
      if(gap<20)break;
      for(const dir of directions){
        const p=this.move(node.p,vector[dir],step,form);
        if(distance(node.p,p)<step-.1)continue;
        const key=p.map(v=>v.toFixed(2)).join(',');
        if(visited.has(key))continue;
        visited.add(key);
        queue.push({p,dir:node.dir??dir});
      }
    }
    return best;
  }
}
