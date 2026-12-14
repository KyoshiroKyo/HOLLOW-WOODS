export const characterId = 'CHAR-006';
export const scale = 0.80;
export const directions = ['North', 'East', 'South', 'West'] as const;
export type Direction = typeof directions[number];
export type Form = 'mounted' | 'dismounted' | 'warhorse';
export type Point = readonly [number, number];
export type Quality = 'HIGH' | 'MEDIUM' | 'LOW';
export type RootOwner = 'saddle' | 'dismounted' | null;
export interface ContactPin { point: Point; planted: boolean; groundY: number }
export interface Anchors {
  ground: Point;
  foot: ContactPin[];
  hoof: ContactPin[];
  horseRoot: Point | null;
  riderRoot: Point | null;
  saddle: Point | null;
  hip: Point | null;
  grip: Point | null;
  crown: Point | null;
  cape: Point | null;
  mane: Point | null;
  tail: Point | null;
}
export interface Piece { handle: string; x: number; y: number }
export interface Frame {
  id: string;
  tMs: number;
  anchors: Anchors;
  ownership: { horses: number; riders: number; riderRoot: RootOwner };
  markers: string[];
  layers: Record<string, Piece | null>;
  artAngle?: string;
}
export interface Clip {
  id: string;
  direction: Direction;
  to?: Direction;
  form: Form;
  action: string;
  frames: number;
  fps: number;
  durationMs: number;
  loop: boolean;
  entries: Frame[];
}
export interface Manifest {
  size: Point;
  revision: string;
  authority: string;
  defaultScale: number;
  clips: Clip[];
  pages: string[];
  layers: string[];
  textures: Record<string, { page: number }>;
}
export const vector: Record<Direction, Point> = {
  North: [0, -1], East: [1, 0], South: [0, 1], West: [-1, 0],
};
export function adjacent(from: Direction, target: Direction): Direction {
  const current = directions.indexOf(from);
  return (directions.indexOf(target) - current + 4) % 4 === 2 ? directions[(current + 1) % 4] : target;
}
export function attach(origin: Point, pin: Point, ground: Point): Point {
  return [origin[0] + (pin[0] - ground[0]) * scale, origin[1] + (pin[1] - ground[1]) * scale];
}
export function isGait(action: string): boolean {
  return action === 'walk' || action === 'run' || action === 'trot' || action === 'gallop';
}

// Additional V3.2 horse layers. Clip timing, contacts, ownership, rider
// anchors and the ground transform always come from the original package.
interface HorseMotion {
  pages: string[];
  textures: Record<string,number>;
  frames: Record<string,{
    layers: Partial<Record<'FarLimbs'|'HorseNearLegs'|'HorseTail'|'HorseBody'|'HorseSoulfire', Piece|null>>;
    anchors?: Pick<Anchors,'hoof'|'mane'|'tail'>;
  }>;
}

export class Animations {
  private readonly clips = new Map<string, Clip>();
  private readonly pages = new Map<string, readonly number[]>();
  constructor(readonly manifest: Manifest, horse?: HorseMotion) {
    if (manifest.revision !== 'WDN-03B-R1' || manifest.authority !== 'V3.2 Original' ||
        manifest.defaultScale !== scale || manifest.clips.length !== 176 || manifest.pages.length !== 85) {
      throw Error('Unexpected CHAR-006 animation package');
    }
    if(horse){
      const base=manifest.pages.length;
      manifest.pages.push(...horse.pages);
      for(const [handle,index] of Object.entries(horse.textures)){
        manifest.textures[handle]={page:base+index};
      }
    }
    for (const clip of manifest.clips) {
      if (this.clips.has(clip.id) || clip.entries.length !== clip.frames || clip.fps <= 0 ||
          !Number.isFinite(clip.durationMs) || clip.durationMs <= 0) throw Error('Invalid clip ' + clip.id);
      const pages = new Set<number>();
      for (const [index, frame] of clip.entries.entries()) {
        if (!frame.anchors.ground.every(Number.isFinite) ||
            Math.abs(frame.tMs - index * 1000 / clip.fps) > .05) throw Error('Invalid frame ' + frame.id);
        const correction=horse?.frames[frame.id];
        if(correction&&clip.form!=='dismounted'){
          Object.assign(frame.layers,correction.layers);
          if(correction.anchors)Object.assign(frame.anchors,correction.anchors);
        }
        for (const part of Object.values(frame.layers)) {
          if (!part) continue;
          const page = manifest.textures[part.handle]?.page;
          if (page === undefined || !manifest.pages[page]) throw Error('Missing atlas for ' + part.handle);
          pages.add(page);
        }
      }
      this.clips.set(clip.id, clip);
      this.pages.set(clip.id, [...pages]);
    }
  }
  static async load(base: URL, signal: AbortSignal): Promise<Animations> {
    const read=async <T>(file:string):Promise<T>=>{
      const response=await fetch(new URL(file,base),{signal});
      if(!response.ok)throw Error('CHAR-006 '+file+' HTTP '+response.status);
      return response.json() as Promise<T>;
    };
    const [manifest,horse]=await Promise.all([
      read<Manifest>('art/RUNTIME_METADATA.json'),read<HorseMotion>('stance/horse.json'),
    ]);
    return new Animations(manifest,horse);
  }
  clip(form: Form, direction: Direction, action: string): Clip | undefined {
    return this.clips.get(form + '/' + direction + '/' + action);
  }
  atlasPages(clip: Clip): readonly number[] {
    return this.pages.get(clip.id) ?? [];
  }
}
