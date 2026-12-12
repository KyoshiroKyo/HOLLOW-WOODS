import type { Form, Point } from './WardenData';

export interface Box { x: number; y: number; width: number; height: number }
export interface TiledMap {
  width: number;
  height: number;
  tilewidth: number;
  tileheight: number;
  layers: { type: string; objects?: (Box & { type: string; rotation: number })[] }[];
}
export function decodeTiled(map: TiledMap): { width: number; height: number; spawn: Point; obstacles: Box[] } {
  const objects = map.layers.flatMap(layer => layer.type==='objectgroup' ? layer.objects ?? [] : []);
  const obstacles = objects.filter(object => object.type==='collision');
  const spawn = objects.find(object => ['spawn','player_spawn','warden_spawn'].includes(object.type));
  if (!spawn || !obstacles.length || obstacles.some(box => box.rotation || box.width<=0 || box.height<=0)) {
    throw Error('Invalid Warden Tiled collider or spawn group: '+objects.map(o=>o.type).join(', '));
  }
  return { width:map.width*map.tilewidth, height:map.height*map.tileheight,
    spawn:[spawn.x,spawn.y],obstacles };
}

const footprint: Record<Form,Point> = {
  dismounted:[7,5], mounted:[15,7], warhorse:[15,7],
};
export class WardenNavigation {
  constructor(readonly width: number, readonly height: number, readonly obstacles: readonly Box[]) {}
  allows(point: Point, form: Form): boolean {
    const [x,y] = point, [halfW,halfH] = footprint[form];
    if (x-halfW < 0 || x+halfW > this.width || y-halfH < 0 || y+halfH > this.height) return false;
    return !this.obstacles.some(box => x+halfW>box.x && x-halfW<box.x+box.width &&
      y+halfH>box.y && y-halfH<box.y+box.height);
  }
  move(point: Point, vector: Point, distance: number, form: Form): Point {
    const divisions = Math.max(1,Math.ceil(distance/3));
    const step = distance/divisions;
    let [x,y]=point;
    for(let i=0;i<divisions;i++){
      const next: Point = [x+vector[0]*step,y+vector[1]*step];
      if(!this.allows(next,form)) break;
      [x,y]=next;
    }
    return [x,y];
  }
}
