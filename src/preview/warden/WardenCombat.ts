import { attach, vector } from './WardenData';
import type { Clip, Point } from './WardenData';
import type { Marker } from './Timeline';

export interface ContactWindow {
  origin: Point;
  axis: Point;
  reach: number;
  halfWidth: number;
}
const ranges: Record<string,Point> = {
  spearAttack:[49,10], spearAttackII:[56,12], swordAttack:[33,19], swordAttackII:[37,21], swordAttackIII:[41,20],
};
export function resolveContact(clip: Clip, event: Marker, root: Point): ContactWindow | null {
  const limits = ranges[clip.action], pin=event.frame.anchors.grip;
  if(event.name!=='contact'||!limits||!pin)return null;
  const axis=vector[clip.direction];
  const grip=attach(root,pin,event.frame.anchors.ground);
  // Top-down combat uses the same ground plane in all four directions. Elevation of
  // the hand belongs to the sprite, while lateral hand offset adjusts the corridor.
  const lateral: Point=[-axis[1],axis[0]];
  const handOffset=(grip[0]-root[0])*lateral[0]+(grip[1]-root[1])*lateral[1];
  return { origin:[root[0]+lateral[0]*Math.max(-6,Math.min(6,handOffset)),
    root[1]+lateral[1]*Math.max(-6,Math.min(6,handOffset))], axis, reach:limits[0],halfWidth:limits[1] };
}
export function overlapsContact(window: ContactWindow, target: Point, radius: number): boolean {
  const dx=target[0]-window.origin[0],dy=target[1]-window.origin[1], [x,y]=window.axis;
  const forward=dx*x+dy*y, lateral=dx*-y+dy*x;
  return forward>=-radius && forward<=window.reach+radius && Math.abs(lateral)<=window.halfWidth+radius;
}
