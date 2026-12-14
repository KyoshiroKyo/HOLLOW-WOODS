import type { Habit } from './WardenTactics';
import type { Point } from './WardenData';
import { distance } from './WardenArenaNavigation';

export const horseHP = 800;
export const moves = {
  ram:    { name: 'U Ảnh Xung',    warn: 610, cooldown: 6700, recovery: 820, hp: 15, sanity: 4 },
  shades: { name: 'Gọi Âm Hồn',    warn: 840, cooldown: 12500, recovery: 680, hp: 10, sanity: 5 },
  bolt:   { name: 'Linh Hỏa Tiễn', warn: 520, cooldown: 4800, recovery: 580, hp: 11, sanity: 3 },
  breath: { name: 'Biển Linh Hỏa', warn: 800, cooldown: 9100, recovery: 790, hp: 14, sanity: 5 },
  stomp:  { name: 'Địa Chấn',      warn: 760, cooldown: 7300, recovery: 870, hp: 16, sanity: 4 },
};
export type HorseMove = keyof typeof moves;
export const offset = (p:Point, d:Point, n:number):Point => [p[0]+d[0]*n,p[1]+d[1]*n];
export function unit(from:Point, to:Point):Point {
  const len=distance(from,to);
  return len<.001 ? [1,0] : [(to[0]-from[0])/len,(to[1]-from[1])/len];
}
export const side = ([x,y]:Point):Point => [-y,x];
export const dot = (a:Point,b:Point) => a[0]*b[0]+a[1]*b[1];
export const clamp01 = (n:number) => Math.max(0,Math.min(1,n));

// Sweep the entire frame, even at the 55ms simulation cap.
export function swept(p:Point,a:Point,b:Point,r:number):boolean {
  const dx=b[0]-a[0],dy=b[1]-a[1];
  const t=clamp01(((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1));
  return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy)<=r;
}

export const fanAngle=.61, fanRange=123, stompRadius=60, boltRange=223;
export function inFan(p:Point,origin:Point,axis:Point):boolean {
  const gap=distance(origin,p);
  return gap<=fanRange && (gap<1||dot(unit(origin,p),axis)>=Math.cos(fanAngle));
}

export interface Decision {
  habit?:Habit; gap:number; lane:number; flanked:boolean; pressured:boolean; running:boolean;
  circling:boolean; now:number; used:Partial<Record<HorseMove,number>>;
}
export function chooseHorseMove(d:Decision):HorseMove|undefined {
  const {gap,used,now}=d;
  const scores:[HorseMove,number][]=[];
  function consider(move:HorseMove,score:number) {
    const last=used[move];
    if(last!==undefined&&now-last<moves[move].cooldown)return;
    const variety=last===undefined?5:Math.min(5,(now-last)/4000);
    const pressure=d.habit==='rush'&&(move==='stomp'||move==='ram');
    const zone=d.habit==='roll'&&(move==='breath'||move==='shades');
    const bait=(d.habit==='defend'||d.habit==='parry')&&(move==='shades'||d.flanked&&move==='ram');
    scores.push([move,score+variety+(pressure||zone||bait?3:0)]);
  }
  if(gap<=65)consider('stomp',d.pressured?8:6);
  if(gap>=68&&gap<=185&&d.lane>=gap-8)consider('ram',d.flanked||d.running?6:4);
  if(gap<=fanRange-4)consider('breath',d.circling||d.pressured?6:4);
  if(gap>=70&&gap<=212)consider('bolt',d.running?5:3);
  if(gap>=42&&gap<=207)consider('shades',d.pressured||!d.flanked?5:3);
  return scores.sort((a,b)=>b[1]-a[1])[0]?.[0];
}
