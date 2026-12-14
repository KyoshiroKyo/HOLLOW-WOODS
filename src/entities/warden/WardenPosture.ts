import { directions, isGait } from './WardenData';
import type { Clip, Direction, Frame, Point } from './WardenData';

// V3.2 Composite coordinates measured from ground_anchor, in source pixels.
// Keep the painted silhouette intact wherever no limb has to articulate.
const crowns: Record<'mounted'|'dismounted', Record<Direction,Point>> = {
  mounted: {North:[-2,-95],East:[1,-88],South:[0,-95],West:[-3,-88]},
  dismounted: {North:[0,-80],East:[3,-79],South:[-4,-80],West:[-5,-79]},
};

export interface Posture {
  pose?: string;
  origin: Point;
  crown?: Point;
  legsBelow?: number;
  planted?: string;
  kneeDrop?: number;
  bootOffset?: Point;
  spread?: number;
  full?: boolean;
  pivot?: boolean;
  boots?: string;
}

export function posture(clip: Clip, frame: Frame): Posture | undefined {
  const {form,action,direction}=clip;
  if(form==='warhorse')return;
  const {ground,hip,saddle,foot,riderRoot}=frame.anchors;
  const mounted=form==='mounted';
  const turn=action==='turn';
  const side=turn?directions.find(d=>d===frame.artAngle):direction;
  const stride=isGait(action)||action==='soulMovement'||action==='stop';
  if(side&&(action==='idle'||turn||stride)){
    const [cx,cy]=crowns[form][side];
    const pivot=mounted?saddle:hip;
    const base=clip.entries[0].anchors;
    const rest=mounted?base.saddle:base.hip;
    const bob=stride&&pivot&&rest?pivot[1]-rest[1]+(mounted?0:action==='run'?4:2):0;
    const dy=Math.round(bob*.8);
    const boots=!mounted&&stride&&(side==='North'||side==='South')?form+side:undefined;
    return {
      boots,full:true,pose:form+side+(stride?'Stride':''),
      origin:mounted?[-80,-147+dy]:[-64,-118+dy],
      crown:[cx,cy+dy],legsBelow:stride&&!boots?(mounted?-38:-31)+dy:undefined,
    };
  }
  // Keep the turning horse and cloak on the original facing clock.
  // Anchor the shoulders to the saddle/hips, never the bounds of a bent leg.
  if(turn&&frame.artAngle&&hip){
    const profile=frame.artAngle.includes('East')?'East':'West';
    const vertical=frame.artAngle.includes('North')?'North':'South';
    const facing=mounted?profile:vertical;
    const [cx,cy]=crowns[form][facing];
    const dx=hip[0]-ground[0]+(mounted?3:profile==='West'?-2:2);
    const dy=Math.round((hip[1]-ground[1]+(mounted?63:35))*.5);
    return {
      pivot:true,pose:form+facing+(mounted?'Pivot':'Stride'),origin:[dx-(mounted?80:64),dy-(mounted?147:118)],
      crown:[cx+dx,cy+dy],boots:mounted?undefined:form+vertical,
    };
  }
  // The front bridle sits above the rider's legs until the saddle handoff.
  if(mounted&&direction==='South'&&saddle&&frame.ownership.riderRoot==='saddle')
    return {pose:'bridle',origin:[saddle[0]-ground[0]-80,saddle[1]-ground[1]-85]};

  // Choose the lower body by contact, not by a whitelist of combat actions.
  // Keep the boots on the ground while the hips shift through a swing or hit.
  const lowering=action==='kneeling'||action==='defeat';
  const dodge=action==='dodge';
  const landing=action==='dismount'&&frame.ownership.riderRoot==='dismounted';
  if((!mounted||landing)&&hip&&riderRoot&&foot.length===2&&(lowering||dodge||foot.every(pin=>pin.planted))){
    const planted='stance'+direction;
    // The kneel starts at standing height. Cover the greaves progressively
    // with the descending skirt instead of swapping legs on the first frame.
    const kneeDrop=lowering||dodge?Math.max(0,hip[1]-riderRoot[1]+35):0;
    // Before the last dismount frame the rider shares the horse's canvas.
    // Offset the boots to the landing point instead of the saddle.
    const bootOffset:Point=[riderRoot[0]-ground[0],riderRoot[1]-ground[1]];
    const spread=dodge?Math.round(Math.max(0,kneeDrop-1)*.30):0;
    const legs={planted,kneeDrop,bootOffset,spread};
    if(direction==='South')
      return {...legs,pose:'plate',origin:[hip[0]-ground[0]-64,hip[1]-ground[1]-83]};
    return {...legs,origin:[-64,-118]};
  }
}
