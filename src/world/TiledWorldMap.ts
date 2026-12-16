import * as Phaser from 'phaser';
import { DEPTH_GROUND_BASE } from '../config/Constants';
import { ZoneId } from '../types';
import maps from '../data/tiledWorldMaps.json';
import sanctum from '../data/forgottenSanctum.json';

interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Tileset {
  firstgid: number;
  image?: string;
  tiles?: Array<{ id: number; image: string }>;
  imagewidth: number;
  imageheight: number;
  tilewidth: number;
  tileheight: number;
  tilecount: number;
  columns: number;
  margin?: number;
  spacing?: number;
}

interface TiledRectangle extends Bounds {
  name: string;
  gid?: number;
  rotation?: number;
  ellipse?: boolean;
  point?: boolean;
  polygon?: unknown;
  polyline?: unknown;
  text?: unknown;
}

interface TiledProp extends Bounds {
  name: string;
  image: string;
}

interface TiledLayer {
  name: string;
  type: string;
  visible: boolean;
  opacity: number;
  width?: number;
  height?: number;
  offsetx?: number;
  offsety?: number;
  data?: number[];
  objects?: TiledRectangle[];
}

interface TiledMap {
  infinite: boolean;
  orientation: string;
  width: number;
  height: number;
  tilewidth: number;
  tileheight: number;
  properties: Array<{ name: string; value: unknown }>;
  tilesets: Tileset[];
  layers: TiledLayer[];
}

const MAP_DIR = 'assets/maps/world-reforge';
const mapKey = (id: string) => `world-reforge:map:${id}`;
const textureKey = (image: string) => `world-reforge:image:${image}`;
const groundKey = (id: string) => `world-reforge:ground:${id}`;
const FLIP_X = 0x80000000;
const FLIP_Y = 0x40000000;
const FLIP_DIAGONAL = 0x20000000;
const GID_MASK = 0x0fffffff;

export function isTiledWorldMapZone(id: string): boolean {
  return maps.some(entry => entry.id === id);
}

export function expandPriorityZones(zoneId?: string): string[] {
  const target = zoneId && isTiledWorldMapZone(zoneId) ? zoneId : 'fog_crossing';
  const result = new Set<string>([target]);
  if (target === 'fog_crossing') {
    result.add('bellhollow');
  } else if (target === 'bellhollow') {
    result.add('fog_crossing');
  } else if (target === 'sub_whispering_clearing' || target === 'deep_forest') {
    result.add('deep_forest');
    result.add('sub_whispering_clearing');
  } else if (target === 'ancient_rune_puzzle' || target === 'silent_mire') {
    result.add('silent_mire');
    result.add('ancient_rune_puzzle');
  }
  return [...result];
}

export function isTiledZoneAssetsReady(scene: Phaser.Scene, id: string): boolean {
  const mapEntry = maps.find(entry => entry.id === id);
  if (!mapEntry) return false;
  if (!scene.cache.json.exists(mapKey(id))) return false;
  return mapEntry.images.every(image => scene.textures.exists(textureKey(image)));
}

function queueMapEntry(scene: Phaser.Scene, map: (typeof maps)[number], queuedImages: Set<string>): boolean {
  let queued = false;
  if (!scene.cache.json.exists(mapKey(map.id))) {
    scene.load.json(mapKey(map.id), `${MAP_DIR}/${map.id}.tmj`);
    queued = true;
  }
  for (const image of map.images) {
    const key = textureKey(image);
    if (queuedImages.has(image) || scene.textures.exists(key)) continue;
    queuedImages.add(image);
    scene.load.image(key, `${MAP_DIR}/${image}`);
    queued = true;
  }
  return queued;
}

export function preloadTiledWorldMaps(scene: Phaser.Scene, priorityZones?: readonly string[]): void {
  const filter = priorityZones && priorityZones.length > 0 ? new Set(priorityZones) : null;
  const queuedImages = new Set<string>();
  for (const map of maps) {
    if (filter && !filter.has(map.id)) continue;
    queueMapEntry(scene, map, queuedImages);
  }
}

export function queueTiledZoneMap(scene: Phaser.Scene, id: string): boolean {
  const map = maps.find(entry => entry.id === id);
  if (!map) return false;
  return queueMapEntry(scene, map, new Set<string>());
}

export function queueRemainingTiledWorldMaps(scene: Phaser.Scene): boolean {
  let queued = false;
  const queuedImages = new Set<string>();
  for (const map of maps) {
    if (queueMapEntry(scene, map, queuedImages)) queued = true;
  }
  return queued;
}

export function queueForgottenSanctum(scene: Phaser.Scene): boolean {
  let queued = false;
  if (!scene.textures.exists('portrait_headless_warden')) {
    scene.load.image('portrait_headless_warden', 'assets/char006/warden-v32-portrait.png');
    queued = true;
  }
  if (!scene.cache.json.exists(mapKey(sanctum.id))) {
    scene.load.json(mapKey(sanctum.id), `${sanctum.mapDirectory}/${sanctum.id}.tmj`);
    queued = true;
  }
  for (const image of sanctum.images) {
    if (scene.textures.exists(textureKey(image))) continue;
    scene.load.image(textureKey(image), `${sanctum.mapDirectory}/${image}`);
    queued = true;
  }
  return queued;
}

export class TiledWorldMap {
  private constructor(
    private readonly id: ZoneId,
    private readonly bounds: Bounds,
    private readonly tilesets: Tileset[],
    private readonly layers: TiledLayer[],
    public readonly scenery: readonly TiledProp[],
    private readonly groundDetails: readonly TiledProp[],
    public readonly collisions: readonly TiledRectangle[],
    private readonly tileSize: number,
    public readonly encounterMarkers: ReadonlyMap<string, Bounds>,
    public readonly effects: ReadonlyArray<Bounds & { name: string }>
  ) {}

  static read(scene: Phaser.Scene, id: ZoneId, bounds: Bounds): TiledWorldMap | undefined {
    const map = scene.cache.json.get(mapKey(id)) as TiledMap | undefined;
    if (!map) return undefined;

    try {
      const property = (name: string) => map.properties?.find(entry => entry.name === name)?.value;
      if (map.infinite || map.orientation !== 'orthogonal' ||
          property('zoneId') !== id || property('worldX') !== bounds.x || property('worldY') !== bounds.y ||
          property('renderWidth') !== bounds.width || property('renderHeight') !== bounds.height ||
          !Number.isInteger(map.tilewidth) || map.tilewidth <= 0 || map.tilewidth !== map.tileheight ||
          map.width !== Math.ceil(bounds.width / map.tilewidth) ||
          map.height !== Math.ceil(bounds.height / map.tileheight)) {
        throw new Error('Tiled ground bounds do not match world bounds');
      }

      const tilesets = [...map.tilesets].sort((a, b) => b.firstgid - a.firstgid);
      const findTileset = (gid: number) => tilesets.find(entry => gid >= entry.firstgid);
      for (const tileset of tilesets) {
        if (tileset.image && (!scene.textures.exists(textureKey(tileset.image)) ||
            tileset.columns < 1 || tileset.tilewidth !== map.tilewidth || tileset.tileheight !== map.tileheight)) {
          throw new Error('Tileset image or tile dimensions invalid');
        }
      }

      const layers = map.layers.filter(layer => layer.type === 'tilelayer' && layer.visible);
      const ground = layers[0];
      if (!ground || ground.name !== 'Ground' || ground.opacity !== 1 ||
          ground.offsetx || ground.offsety || ground.data?.includes(0)) {
        throw new Error('Missing complete Ground layer');
      }
      for (const layer of layers) {
        if (!Array.isArray(layer.data) || layer.width !== map.width || layer.height !== map.height ||
            layer.data.length !== map.width * map.height) {
          throw new Error(`Unsupported tile layer ${layer.name}`);
        }
        for (const rawGid of layer.data) {
          const gid = rawGid & GID_MASK;
          if (gid === 0) continue;
          const tileset = findTileset(gid);
          if (!tileset?.image || gid >= tileset.firstgid + tileset.tilecount) {
            throw new Error(`Invalid tile ID ${gid} in ${layer.name}`);
          }
        }
      }

      const collisionLayer = map.layers.find(layer => layer.name === 'Static Collision');
      if (collisionLayer?.type !== 'objectgroup' || !Array.isArray(collisionLayer.objects)) {
        throw new Error('Missing Static Collision object layer');
      }
      const collisions = collisionLayer.objects.map(rect => {
        if (![rect.x, rect.y, rect.width, rect.height].every(Number.isFinite) ||
            rect.width <= 0 || rect.height <= 0 || rect.gid || rect.rotation ||
            rect.ellipse || rect.point || rect.polygon || rect.polyline || rect.text) {
          throw new Error(`Unsupported collider ${rect.name}`);
        }
        return {
          ...rect,
          x: bounds.x + (collisionLayer.offsetx ?? 0) + rect.x,
          y: bounds.y + (collisionLayer.offsety ?? 0) + rect.y
        };
      });

      const scenery: TiledProp[] = [];
      const groundDetails: TiledProp[] = [];
      for (const layer of map.layers) {
        if (layer.type !== 'objectgroup' || !layer.visible) continue;
        const props = layer.name === 'Scenery' ? scenery : layer.name === 'Ground Details' ? groundDetails : undefined;
        if (!props) continue;
        for (const obj of layer.objects ?? []) {
          const tileset = obj.gid && findTileset(obj.gid);
          const tile = tileset && tileset.tiles?.find(entry => entry.id === obj.gid! - tileset.firstgid);
          if (!tile || !scene.textures.exists(textureKey(tile.image)) || obj.rotation ||
              ![obj.x, obj.y, obj.width, obj.height].every(Number.isFinite) || obj.width <= 0 || obj.height <= 0) {
            throw new Error(`Unsupported scenery object ${obj.name}`);
          }
          props.push({
            name: obj.name, image: tile.image, width: obj.width, height: obj.height,
            x: bounds.x + (layer.offsetx ?? 0) + obj.x + obj.width / 2,
            y: bounds.y + (layer.offsety ?? 0) + obj.y
          });
        }
      }
      const encounterMarkers = new Map<string, Bounds>();
      const encounterLayer = map.layers.find(layer => layer.name === (id === 'forgotten_sanctum' ? 'Sanctum Landmarks' : 'Mordric Encounter'));
      for (const marker of encounterLayer?.objects ?? []) {
        if (!marker.name || encounterMarkers.has(marker.name) ||
            ![marker.x, marker.y, marker.width, marker.height].every(Number.isFinite) ||
            marker.x < 0 || marker.y < 0 || marker.width < 0 || marker.height < 0 ||
            marker.x + marker.width > bounds.width || marker.y + marker.height > bounds.height) {
          throw new Error(`Invalid encounter marker ${marker.name}`);
        }
        encounterMarkers.set(marker.name, {
          x: bounds.x + (encounterLayer?.offsetx ?? 0) + marker.x,
          y: bounds.y + (encounterLayer?.offsety ?? 0) + marker.y,
          width: marker.width,
          height: marker.height
        });
      }
      const effects = (map.layers.find(layer => layer.name === 'Sanctum Effects')?.objects ?? [])
        .map(obj => ({ ...obj, x: obj.x + bounds.x, y: obj.y + bounds.y }));
      return new TiledWorldMap(id, bounds, tilesets, layers, scenery, groundDetails, collisions, map.tilewidth, encounterMarkers, effects);
    } catch (error) {
      console.warn(`[World Reforge] Using legacy map for ${id}.`, error);
      return undefined;
    }
  }

  private static readonly compositedGround = new WeakSet<Phaser.Textures.CanvasTexture>();

  compositeNestedGround(scene: Phaser.Scene, nested: TiledWorldMap, feather: number): boolean {
    const { width, height } = nested.bounds;
    const x = nested.bounds.x - this.bounds.x;
    const y = nested.bounds.y - this.bounds.y;
    if (x < 0 || y < 0 || x + width > this.bounds.width || y + height > this.bounds.height) return false;

    const texture = scene.textures.get(groundKey(this.id)) as Phaser.Textures.CanvasTexture;
    if (TiledWorldMap.compositedGround.has(texture)) return true;
    const child = (scene.textures.get(groundKey(nested.id)) as Phaser.Textures.CanvasTexture).getCanvas();
    let overlay = child;
    if (feather > 0) {
      const blend = document.createElement('canvas');
      blend.width = width;
      blend.height = height;
      const mask = blend.getContext('2d');
      if (!mask) return false;
      mask.drawImage(child, 0, 0);
      mask.globalCompositeOperation = 'destination-in';
      const fade = (w: number, h: number, size: number) => {
        const gradient = mask.createLinearGradient(0, 0, w, h);
        gradient.addColorStop(0, 'transparent');
        gradient.addColorStop(feather / size, 'black');
        gradient.addColorStop(1 - feather / size, 'black');
        gradient.addColorStop(1, 'transparent');
        mask.fillStyle = gradient;
        mask.fillRect(0, 0, width, height);
      };
      fade(width, 0, width);
      fade(0, height, height);
      overlay = blend;
    }
    const context = texture.getContext();
    context.drawImage(overlay, x, y);
    texture.refresh();
    TiledWorldMap.compositedGround.add(texture);
    return true;
  }

  prepareGround(scene: Phaser.Scene): boolean {
    const key = groundKey(this.id);
    const { width, height } = this.bounds;
    const size = this.tileSize;

    if (!scene.textures.exists(key)) {
      const texture = scene.textures.createCanvas(key, width, height);
      if (!texture) return false;
      const context = texture.getContext();
      context.imageSmoothingEnabled = false;
      const tilesets = this.tilesets.filter(entry => entry.image).map(entry => ({
        ...entry,
        source: scene.textures.get(textureKey(entry.image!)).getSourceImage() as HTMLImageElement
      }));
      for (const layer of this.layers) {
        const columns = layer.width!;
        context.globalAlpha = layer.opacity;
        // A sequential painted sheet needs a single blit, not one draw per cell.
        // Tiled edits, flipped gids and sparse overlays retain the per-tile path.
        if (layer.name === 'Ground') {
          const ground = tilesets.find(s => s.firstgid === layer.data![0]);
          if (ground && !ground.spacing && !ground.margin && ground.columns === columns &&
              layer.data!.every((gid,i) => gid === ground.firstgid+i)) {
            context.drawImage(ground.source,0,0);
            continue;
          }
        }
        layer.data!.forEach((rawGid, index) => {
          const gid = rawGid & GID_MASK;
          if (gid === 0) return;
          const tileset = tilesets.find(entry => gid >= entry.firstgid)!;
          const source = tileset.source;
          const tileId = gid - tileset.firstgid;
          const step = size + (tileset.spacing ?? 0);
          const sx = (tileset.margin ?? 0) + (tileId % tileset.columns) * step;
          const sy = (tileset.margin ?? 0) + Math.floor(tileId / tileset.columns) * step;
          const dx = (layer.offsetx ?? 0) + (index % columns) * size;
          const dy = (layer.offsety ?? 0) + Math.floor(index / columns) * size;
          if (rawGid === gid) {
            context.drawImage(source, sx, sy, size, size, dx, dy, size, size);
            return;
          }
          context.save();
          context.translate(dx + size / 2, dy + size / 2);
          context.scale(rawGid & FLIP_X ? -1 : 1, rawGid & FLIP_Y ? -1 : 1);
          if (rawGid & FLIP_DIAGONAL) context.transform(0, 1, 1, 0, 0, 0);
          context.drawImage(source, sx, sy, size, size, -size / 2, -size / 2, size, size);
          context.restore();
        });
      }
      context.globalAlpha = 1;
      for (const prop of this.groundDetails) {
        const image = scene.textures.get(textureKey(prop.image)).getSourceImage() as HTMLImageElement;
        context.drawImage(image, prop.x - this.bounds.x - prop.width / 2,
          prop.y - this.bounds.y - prop.height, prop.width, prop.height);
      }
      texture.refresh();
    }

    return true;
  }

  private static getBiomeFoliageTint(zoneId: ZoneId): number {
    switch (zoneId) {
      case 'bellhollow':
      case 'sanctuary_farm':
        return 0xe2ead8; // Sanctuary: warm natural aged moss
      case 'fog_crossing':
      case 'outer_woods':
      case 'crooked_path':
        return 0xc2d0bc; // Threshold: somber misty olive
      case 'deep_forest':
      case 'sub_whispering_clearing':
        return 0x8ea8a2; // Frontier Horror: cold twilight slate-pine
      case 'silent_mire':
      case 'ancient_rune_puzzle':
      case 'broken_bell_shrine':
        return 0x879da4; // Mire & Ruins: cold drowned-stone dusk
      case 'sub_bell_workshop':
      case 'sub_root_cellar':
        return 0xc6ced2;
      default:
        return 0xffffff;
    }
  }

  renderScenery(
    scene: Phaser.Scene,
    register: (image: Phaser.GameObjects.Image, radius: number, propHeight: number) => void
  ): void {
    const foliageTint = TiledWorldMap.getBiomeFoliageTint(this.id);
    const foliageRe = /(tree|oak|ash|pine|willow|bush|shrub|canopy|hedge|foliage|plant)/i;
    for (const prop of this.scenery) {
      const image = scene.add.image(Math.round(prop.x), Math.round(prop.y), textureKey(prop.image))
        .setOrigin(0.5, 1).setDepth(Math.round(prop.y)).setDisplaySize(prop.width, prop.height).setName(prop.name);
      if (foliageTint !== 0xffffff && (foliageRe.test(prop.name) || foliageRe.test(prop.image))) {
        image.setTint(foliageTint);
      }
      register(image, Math.max(prop.width, prop.height), prop.height);
    }
  }

  releaseGround(scene: Phaser.Scene): void {
    if (scene.textures.exists(groundKey(this.id))) scene.textures.remove(groundKey(this.id));
  }

  renderGround(scene: Phaser.Scene): void {
    scene.add.image(this.bounds.x, this.bounds.y, groundKey(this.id))
      .setOrigin(0, 0).setDepth(DEPTH_GROUND_BASE);
  }
}
