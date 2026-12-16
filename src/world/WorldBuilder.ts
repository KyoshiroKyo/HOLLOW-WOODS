import * as Phaser from 'phaser';
import { SanctumAtmosphere } from './SanctumAtmosphere';
import zonesData from '../data/zones.json';
import { ZoneData, ZoneId, InteractableSpec, TransitionZone, Point2D } from '../types';
import { PlayerState } from '../state/PlayerState';
import { ZoneConnectionRegistry } from './ZoneConnectionRegistry';
import { WorldGatingSystem } from './WorldGatingSystem';
import {
  TiledWorldMap,
  isTiledWorldMapZone,
  isTiledZoneAssetsReady,
  queueTiledZoneMap,
} from './TiledWorldMap';
import { CampSystem } from '../systems/CampSystem';
import {
  TILE_FOREST_GRASS,
  TILE_SWAMP_MUD,
  TILE_DIRT_TRAIL,
  TILE_TILLED_SOIL_V14,
  TILE_COBBLE_ROAD,
  TILE_STONE_FLOOR,
  ATLAS_RESURRECTED_PROPS,
  TILE_RESURRECTED_GRASS,
  TILE_RESURRECTED_DIRT_PATH,
  SPRITE_TREE_OAK_1,
  SPRITE_BUSH_DENSE_1,
  SPRITE_BUSH_DENSE_2,
  SPRITE_HOLLOW_TREE,
  SPRITE_TREE_HOLLOW_ANCIENT_V14,
  SPRITE_TREE_DEAD,
  SPRITE_HOUSE_EDDA,
  SPRITE_HOUSE_NERIS,
  SPRITE_BELL_TOWER,
  SPRITE_BROKEN_SHRINE,
  SPRITE_HOUSE_ELDER_EDDA_V15,
  SPRITE_HOUSE_HERBALIST_NERIS_V15,
  SPRITE_SMITHY_WORKSHOP_BRAM_V15,
  SPRITE_GATEHOUSE_GARTH_V15,
  SPRITE_BELL_TOWER_GRAND_V15,
  SPRITE_VILLAGE_WELL_DETAILED_V15,
  SPRITE_TREE_MOSSY_OAK_GRAND_V15,
  SPRITE_TREE_WITHERED_GNARLED_V15,
  SPRITE_DECAL_WILD_GRASS_V15,
  SPRITE_DECAL_FERN_CLUSTER_V15,
  SPRITE_DECAL_GLOWING_MUSHROOMS_V15,
  SPRITE_DECAL_AUTUMN_LEAVES_V15,
  SPRITE_DECAL_PEBBLES_STONES_V15,
  SPRITE_DECAL_SWAMP_PUDDLE_V15,
  SPRITE_CAMPFIRE_TIER1_V15,
  SPRITE_CAMPFIRE_TIER2_V15,
  SPRITE_CAMPFIRE_TIER3_V15,
  SPRITE_CAMPFIRE_UNLIT_V15,
  SPRITE_RES_RUNED_IRON,
  SPRITE_PROP_CHEST_BRONZE_V15,
  SPRITE_PROP_CAULDRON_TRIPOD_V15,
  SPRITE_PROP_WAYFARER_TENT_V15,
  SPRITE_PROP_LANTERN_POST_V15,
  SPRITE_PROP_SIGNPOST_WOOD_V15,
  SPRITE_BUILDING_RANGER_OUTPOST_V15,
  SPRITE_PILLAR_MOON,
  SPRITE_PILLAR_ROOT,
  SPRITE_PILLAR_EYE,
  SPRITE_VILLAGE_WELL,
  SPRITE_CRAFTING_BENCH,
  SPRITE_STONE_ALTAR,
  SPRITE_ROCK_LARGE,
  SPRITE_ROCK_MEDIUM,
  SPRITE_ROCK_LARGE_MOSSY_V14,
  SPRITE_WOODEN_FENCE,
  SPRITE_SIGNPOST,
  SPRITE_FOG_SMOOTH,
  SPRITE_THE_ECHO,
  SPRITE_PROP_CRATE_WEATHERED_V14,
  SPRITE_PROP_TANGLED_ROOTS_V14,
  SPRITE_STRUCTURE_ABYSSAL_GATE_V14,
  SPRITE_PROP_ANCIENT_MONOLITH_V14,
  DEPTH_GROUND_BASE,
  DEPTH_GROUND_FOOTING,
  DEPTH_GROUND_TURF,
  DEPTH_GROUND_STONES,
  DEPTH_GROUND_FLORA,
  DEPTH_GROUND_WATER,
  DEPTH_GROUND_DECALS,
  DEPTH_GROUND_MIST
} from '../config/Constants';
import { TILED_PIPELINE_CONFIG } from '../config/tiledPipelineConfig';
import {
  CullingOptimizationModule,
  AutoPerimeterWallsModule
} from './modules';

export interface RunestoneVisualEntry {
  id: string;
  name: string;
  x: number;
  y: number;
  glowColor: number;
  sprite: Phaser.GameObjects.Image;
  glowGraphics: Phaser.GameObjects.Graphics;
  beamGraphics: Phaser.GameObjects.Graphics;
  isLit: boolean;
}

export interface CullableObject {
  gameObject: Phaser.GameObjects.GameObject & { setVisible: (visible: boolean) => any; visible: boolean };
  x: number;
  y: number;
  radius: number;
}

export class WorldBuilder {
  private scene: Phaser.Scene;
  private zones: Map<ZoneId, ZoneData> = new Map();
  private sortedZonesByArea: ZoneData[] = [];
  private tiledMaps = new Map<ZoneId, TiledWorldMap>();
  private nestedGroundParents = new Map<ZoneId, ZoneId>();
  private cullableObjects: CullableObject[] = [];
  private placedTreeCoords: Array<{ x: number; y: number }> = [];
  private currentRenderZoneId: ZoneId = 'bellhollow';
  private activeZoneId: ZoneId = 'fog_crossing';
  private campfireUpdateHandler?: (data: { level: number; fuel: number }) => void;

  public colliderGroup!: Phaser.Physics.Arcade.StaticGroup;
  public treeCanopyGroup!: Phaser.GameObjects.Group;
  public interactables: InteractableSpec[] = [];
  private runedIronPickup?: Phaser.GameObjects.Image;
  public transitions: TransitionZone[] = [];

  // C4-12-03: Quản lý trạng thái và hình ảnh Cổng Đông làng Bellhollow
  private eastGateVisual?: Phaser.GameObjects.Graphics;
  private eastGateColliderBody?: Phaser.Physics.Arcade.Sprite;
  private isEastGateOpen: boolean = false;
  private eastGateX: number = 1485;
  private eastGateRoadY: number = 280;

  // C4-12-28: Quản lý trạng thái và rào ấn Kết Giới Cổng Miếu Chuông Phế Tích
  private shrineGateX: number = 3960;
  private shrineGateY: number = 280;
  private shrineWardVisual?: Phaser.GameObjects.Graphics;
  private shrineWardPillarsGfx?: Phaser.GameObjects.Graphics;
  private shrineWardColliderBody?: Phaser.Physics.Arcade.Sprite;
  private isShrineWardOpen: boolean = false;

  // C4-14-B03: Quản lý trạng thái và rào cản Cổng Hư Không & Bụi Gai Đầm Lầy tại Rừng Sâu
  public abyssalGateColliderBody?: Phaser.Physics.Arcade.Sprite;
  public deepForestMireColliderBody?: Phaser.Physics.Arcade.Sprite;

  // C4-12-24: Quản lý hiệu ứng trực quan và trạng thái phát sáng của 3 Cột Đá Cổ Ngữ
  public runestoneVisuals: Map<string, RunestoneVisualEntry> = new Map();
  public centralAltarGlow?: Phaser.GameObjects.Graphics;
  public centralAltarBeam?: Phaser.GameObjects.Graphics;

  // V152-07 (#13): Quản lý dựng phân khu bất đồng bộ ưu tiên cụm khởi đầu
  private renderedZones: Set<string> = new Set();
  private collidersBuiltZones: Set<string> = new Set();
  private pendingDeferredZones: ZoneId[] = [];
  private sanctumAtmosphere?: SanctumAtmosphere;
  private deferredTimer: Phaser.Time.TimerEvent | null = null;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.loadZonesData();
  }

  private loadZonesData(): void {
    for (const z of zonesData.zones as ZoneData[]) {
      this.zones.set(z.id, z);
    }
    // C4-12-29: Pre-sort zones theo diện tích 1 lần duy nhất lúc khởi tạo,
    // loại bỏ hoàn toàn việc cấp phát mảng Array.from() và gọi .sort() 60 lần/giây trong update()
    this.sortedZonesByArea = (zonesData.zones as ZoneData[]).slice().sort((a, b) => {
      const areaA = a.bounds.width * a.bounds.height;
      const areaB = b.bounds.width * b.bounds.height;
      return areaA - areaB;
    });
  }

  public getZone(id: ZoneId): ZoneData | undefined {
    return this.zones.get(id);
  }

  public hasRenderedZone(id: ZoneId): boolean {
    return this.renderedZones.has(id);
  }

  public getActiveZone(): ZoneData {
    return this.zones.get(this.activeZoneId) || (zonesData.zones[0] as ZoneData);
  }

  public setActiveZone(id: ZoneId): void {
    if (this.zones.has(id)) {
      this.activeZoneId = id;
    }
  }

  public getConnectionRegistry(): ZoneConnectionRegistry {
    return ZoneConnectionRegistry.getInstance();
  }

  // C4-12-27: Truy vấn danh sách điểm chuyển tiếp và tìm theo ID
  public getTransitions(): TransitionZone[] {
    return this.transitions;
  }

  /**
   * HW-V14-MINIMAP: Truy vấn các collider vật cản tĩnh thuộc phân khu để vẽ lên Mini-map
   */
  public getZoneColliders(zoneId: ZoneId): { x: number; y: number; width: number; height: number }[] {
    const list: { x: number; y: number; width: number; height: number }[] = [];
    if (!this.colliderGroup) return list;
    const zone = this.getZone(zoneId);
    if (!zone) return list;
    const b = zone.bounds;
    this.colliderGroup.getChildren().forEach(child => {
      const body = (child as Phaser.Physics.Arcade.Sprite).body as Phaser.Physics.Arcade.StaticBody | null;
      if (!body?.enable) return;
      if (body.right >= b.x - 50 && body.x <= b.x + b.width + 50 &&
          body.bottom >= b.y - 50 && body.y <= b.y + b.height + 50) {
        list.push({ x: body.x, y: body.y, width: body.width, height: body.height });
      }
    });
    return list;
  }

  public getTransitionById(id: string): TransitionZone | undefined {
    return this.transitions.find(t => t.id === id);
  }

  public buildWorld(): void {
    this.colliderGroup = this.scene.physics.add.staticGroup();
    this.treeCanopyGroup = this.scene.add.group();

    // V152-07 (#13): Đọc trước những Tiled map đã sẵn sàng từ PreloadScene; phần còn lại nạp nền bất đồng bộ.
    for (const zone of this.zones.values()) {
      if (zone.id === 'forgotten_sanctum') continue;
      if (isTiledWorldMapZone(zone.id) && !isTiledZoneAssetsReady(this.scene, zone.id)) continue;
      const map = TiledWorldMap.read(this.scene, zone.id, this.getTerrainBounds(zone));
      if (map?.prepareGround(this.scene)) this.tiledMaps.set(zone.id, map);
    }

    this.composeNestedGround('deep_forest', 'sub_whispering_clearing', 46);
    if (this.tiledMaps.has('deep_forest')) {
      this.buildMordricOathGate();
    }
    this.composeNestedGround('silent_mire', 'ancient_rune_puzzle', 42);
    for (const zone of this.zones.values()) {
      const canBuildColliders = zone.id !== 'forgotten_sanctum' &&
        (!isTiledWorldMapZone(zone.id) || this.tiledMaps.has(zone.id));
      if (canBuildColliders) {
        this.setupZoneColliders(zone);
        this.collidersBuiltZones.add(zone.id);
      }
      this.setupZoneInteractables(zone);
      this.setupZoneTransitions(zone);
    }

    // Dựng ưu tiên tức thì cụm vùng khởi đầu (những vùng Tiled đã sẵn sàng) để khung hình đầu hiện nhanh mượt
    const IMMEDIATE_ZONES: ZoneId[] = ['fog_crossing', 'bellhollow', 'sanctuary_farm', 'outer_woods'];
    const deferredImmediate: ZoneId[] = [];
    for (const zoneId of IMMEDIATE_ZONES) {
      const zone = this.zones.get(zoneId);
      if (!zone) continue;
      if (!isTiledWorldMapZone(zoneId) || this.tiledMaps.has(zoneId)) {
        this.renderZoneTerrain(zone);
        this.renderedZones.add(zoneId);
      } else {
        deferredImmediate.push(zoneId);
      }
    }

    // BUG-029: Bề mặt địa hình vai rừng Tây Nam (Southwest Forest Shoulder: x: 0..480, y: 360..1040)
    // Thay thế TileSprite sáng màu thô ráp bằng CanvasTexture hòa sắc hữu cơ, xóa sạch đường cắt hình chữ nhật.
    this.renderSouthwestForestShoulderTerrain();

    // C4-13-20: Dựng các dải tiếp giáp địa hình chuyển tiếp tự nhiên (180px–220px) xóa bỏ đường cắt dọc hai thái cực
    this.renderZoneBoundaryTransitions();

    // V1.5 - BƯỚC V15-19: Dựng các thực thể và đạo cụ Kể Chuyện Môi Trường (Environmental Storytelling)
    this.renderEnvironmentalStorytellingProps();

    // C4-13-06: Đảm bảo toàn bộ vật thể va chạm trong colliderGroup vô hình tuyệt đối (alpha 0, visible false) và đồng bộ physics
    const children = this.colliderGroup.getChildren();
    for (let i = 0; i < children.length; i++) {
      const spr = children[i] as Phaser.Physics.Arcade.Sprite;
      spr.setVisible(false);
      spr.setAlpha(0);
      if (spr.body && 'refreshBody' in spr) {
        (spr as any).refreshBody();
      }
    }
    this.colliderGroup.refresh();

    // V152-07 (#13): Giãn nhịp bất đồng bộ (deferred chunked) phần dựng địa hình & props các vùng sâu
    this.pendingDeferredZones = [
      ...deferredImmediate,
      'crooked_path',
      'deep_forest',
      'silent_mire',
      'ancient_rune_puzzle',
      'broken_bell_shrine',
      'sub_bell_workshop',
      'sub_root_cellar',
      'sub_whispering_clearing'
    ];
    this.scheduleDeferredZoneRendering();
  }

  /**
   * V152-07 (#13): Đảm bảo phân khu mục tiêu đã được dựng địa hình & đồ họa hoàn tất
   * Gọi tự động trước khi chuyển cảnh hoặc khi tải game tại vùng sâu.
   */
  private composeNestedGround(parentId: ZoneId, nestedId: ZoneId, feather: number): void {
    const parent = this.tiledMaps.get(parentId);
    const nested = this.tiledMaps.get(nestedId);
    if (parent && nested && parent.compositeNestedGround(this.scene, nested, feather)) {
      this.nestedGroundParents.set(nestedId, parentId);
    }
  }

  public prepareForgottenSanctum(): boolean {
    const zone = this.zones.get('forgotten_sanctum');
    if (!zone) return false;
    if (!this.tiledMaps.has(zone.id)) {
      const map = TiledWorldMap.read(this.scene, zone.id, zone.bounds);
      if (!map?.prepareGround(this.scene)) return false;
      this.tiledMaps.set(zone.id, map);
      this.setupZoneColliders(zone);
    }
    this.ensureZoneRendered(zone.id);
    return this.renderedZones.has(zone.id);
  }

  public updateSanctumAtmosphere(delta: number): void {
    this.sanctumAtmosphere?.update(delta, this.activeZoneId === 'forgotten_sanctum');
  }

  private syncZoneTiledMap(zoneId: ZoneId): boolean {
    if (this.tiledMaps.has(zoneId)) return true;
    const zone = this.zones.get(zoneId);
    if (!zone || !isTiledWorldMapZone(zoneId) || !isTiledZoneAssetsReady(this.scene, zoneId)) return false;

    const map = TiledWorldMap.read(this.scene, zoneId, this.getTerrainBounds(zone));
    if (!map?.prepareGround(this.scene)) return false;
    this.tiledMaps.set(zoneId, map);

    if (!this.collidersBuiltZones.has(zoneId)) {
      this.setupZoneColliders(zone);
      this.collidersBuiltZones.add(zoneId);
      this.colliderGroup?.refresh();
    }
    if (zoneId === 'deep_forest' && !this.mordricOathGate) {
      this.buildMordricOathGate();
    }
    if (zoneId === 'deep_forest' || zoneId === 'sub_whispering_clearing') {
      this.composeNestedGround('deep_forest', 'sub_whispering_clearing', 46);
    }
    if (zoneId === 'silent_mire' || zoneId === 'ancient_rune_puzzle') {
      this.composeNestedGround('silent_mire', 'ancient_rune_puzzle', 42);
    }
    return true;
  }

  public syncLoadedTiledMaps(): void {
    let syncedOne = false;
    let hasMoreReady = false;
    for (const zone of this.zones.values()) {
      if (zone.id === 'forgotten_sanctum') continue;
      if (isTiledWorldMapZone(zone.id) && !this.tiledMaps.has(zone.id) && isTiledZoneAssetsReady(this.scene, zone.id)) {
        if (!syncedOne) {
          this.syncZoneTiledMap(zone.id);
          syncedOne = true;
        } else {
          hasMoreReady = true;
          break;
        }
      }
    }
    if (hasMoreReady && this.scene?.time) {
      this.scene.time.delayedCall(24, () => {
        if (this.scene?.sys?.isActive()) this.syncLoadedTiledMaps();
      });
    }
    if (this.pendingDeferredZones.length > 0 && !this.deferredTimer) {
      this.scheduleDeferredZoneRendering();
    }
  }

  public async ensureZoneTiledLoaded(zoneId: ZoneId): Promise<boolean> {
    if (this.syncZoneTiledMap(zoneId) || !isTiledWorldMapZone(zoneId)) {
      this.ensureZoneRendered(zoneId);
      return true;
    }
    const queued = queueTiledZoneMap(this.scene, zoneId);
    if (queued) {
      await new Promise<void>(resolve => {
        const onComplete = () => resolve();
        this.scene.load.once(Phaser.Loader.Events.COMPLETE, onComplete);
        if (!this.scene.load.isLoading()) {
          this.scene.load.start();
        }
      });
    }
    this.syncZoneTiledMap(zoneId);
    this.ensureZoneRendered(zoneId);
    return this.tiledMaps.has(zoneId);
  }

  public ensureZoneRendered(zoneId: string): void {
    if (zoneId === 'forgotten_sanctum' && !this.tiledMaps.has(zoneId)) return;
    if (this.renderedZones.has(zoneId)) return;
    const typedId = zoneId as ZoneId;
    if (isTiledWorldMapZone(typedId) && !this.syncZoneTiledMap(typedId)) {
      // Wait for background/on-demand Tiled asset load instead of baking legacy fallback.
      return;
    }
    const zone = this.zones.get(typedId);
    if (zone) {
      const parent = this.nestedGroundParents.get(zone.id);
      if (parent) this.ensureZoneRendered(parent);
      this.renderZoneTerrain(zone);
      this.renderedZones.add(zoneId);
    }
    this.pendingDeferredZones = this.pendingDeferredZones.filter(id => id !== zoneId);
  }

  private scheduleDeferredZoneRendering(): void {
    if (this.pendingDeferredZones.length === 0 || !this.scene?.time) return;
    this.deferredTimer = this.scene.time.addEvent({
      delay: 140,
      callback: () => {
        this.deferredTimer = null;
        const readyIndex = this.pendingDeferredZones.findIndex(
          id => !isTiledWorldMapZone(id) || this.syncZoneTiledMap(id)
        );
        if (readyIndex >= 0) {
          const [nextZoneId] = this.pendingDeferredZones.splice(readyIndex, 1);
          if (nextZoneId) {
            this.ensureZoneRendered(nextZoneId);
          }
          if (this.pendingDeferredZones.length > 0) {
            this.scheduleDeferredZoneRendering();
          }
        }
      },
      loop: false
    });
  }

  /**
   * Dựng bề mặt đất, thảm cỏ, đường mòn và cảnh quan chi tiết cho từng phân khu bằng TileSprite.
   */
  private mordricOathGate?: { body: Phaser.Physics.Arcade.Body | Phaser.Physics.Arcade.StaticBody; glow: Phaser.GameObjects.Graphics };

  private buildMordricOathGate(): void {
    const markers = this.getTiledEncounterMarkers('deep_forest');
    const gate = markers?.get('oath_gate');
    if (!gate) return;
    const collider = this.createStaticBoxCollider(gate.x, gate.y, gate.width, gate.height, 'mordric_oath_gate');
    if (!collider.body) return;

    const glow = this.scene.add.graphics().setDepth(gate.y + gate.height);
    glow.fillStyle(0x365b48, 0.47).fillRoundedRect(gate.x, gate.y - 24, gate.width, gate.height + 24, 8);
    glow.lineStyle(2, 0x9ed9b0, 0.76).strokeRoundedRect(gate.x + 2, gate.y - 22, gate.width - 4, gate.height + 20, 7);
    for (let y = gate.y - 6; y < gate.y + gate.height; y += 22) {
      glow.lineBetween(gate.x + 5, y, gate.x + gate.width - 4, y + 9);
    }
    this.mordricOathGate = { body: collider.body, glow };

    for (const [name, title] of [['oath_clue', 'Bia Lời Thề'], ['oath_root', 'Ấn Rễ'], ['oath_flame', 'Ấn Lửa'], ['oath_bell', 'Ấn Chuông']]) {
      const point = markers?.get(name);
      if (!point) continue;
      this.interactables.push({
        id: name, name: title, type: 'clue', actionId: name, promptText: `[E] ${title}`,
        x: point.x, y: point.y, width: 26, height: 26
      });
    }
    this.syncMordricOathGate();
  }

  public syncMordricOathGate(): void {
    const gate = this.mordricOathGate;
    if (!gate) return;
    const state = PlayerState.getInstance();
    const open = state.hasFlag('mordric_oath_gate_open') || state.hasFlag('mordric_arena_open') ||
      state.hasFlag('boss_hooded_knight_defeated') || state.hasFlag('choice_hooded_knight_resolve') ||
      state.hasFlag('choice_hooded_knight_plea');
    gate.body.enable = !open;
    gate.body.checkCollision.none = open;
    gate.glow.setVisible(!open);
  }

  public getTiledEncounterMarkers(zone: ZoneId): ReadonlyMap<string, ZoneData['bounds']> | undefined {
    return this.tiledMaps.get(zone)?.encounterMarkers;
  }

  private getTerrainBounds(zone: ZoneData): ZoneData['bounds'] {
    // The village keeps its gameplay bounds. At the south seam the farm and woods
    // own the ground from their shared northern edge.
    if (zone.id !== 'bellhollow') return zone.bounds;
    const farm = this.zones.get('sanctuary_farm')?.bounds;
    const woods = this.zones.get('outer_woods')?.bounds;
    if (!farm || !woods || farm.y !== woods.y) return zone.bounds;
    return { ...zone.bounds, height: Phaser.Math.Clamp(farm.y - zone.bounds.y, 0, zone.bounds.height) };
  }

  private renderZoneTerrain(zone: ZoneData): void {
    const { id } = zone;
    const bounds = this.getTerrainBounds(zone);
    const map = this.tiledMaps.get(id);

    this.currentRenderZoneId = id;
    if (map) {
      if (!this.nestedGroundParents.has(id)) map.renderGround(this.scene);
      map.renderScenery(this.scene, (image, radius, propHeight) => {
        this.registerCullable(image, image.x, image.y, radius);
        if (propHeight >= 64) {
          this.registerOccluder(image, 0.40, image.y);
        }
      });
      if (id === 'forgotten_sanctum') this.sanctumAtmosphere = new SanctumAtmosphere(this.scene, map.effects);
    } else if (id === 'fog_crossing') {
      this.renderFogCrossingTerrain(bounds);
    } else if (id === 'bellhollow') {
      this.renderBellhollowTerrain(bounds);
    } else if (id === 'sanctuary_farm') {
      this.renderSanctuaryFarmTerrain(bounds);
    } else if (id === 'outer_woods') {
      this.renderOuterWoodsTerrain(bounds);
    } else if (id === 'crooked_path') {
      this.renderCrookedPathTerrain(bounds);
    } else if (id === 'deep_forest') {
      this.renderDeepForestTerrain(bounds);
    } else if (id === 'silent_mire') {
      this.renderSilentMireTerrain(bounds);
    } else if (id === 'ancient_rune_puzzle') {
      this.renderAncientRunePuzzleTerrain(bounds);
    } else if (id === 'broken_bell_shrine') {
      this.renderBrokenBellShrineTerrain(bounds);
    } else if (id === 'sub_bell_workshop') {
      this.renderSubBellWorkshopTerrain(bounds);
    } else if (id === 'sub_root_cellar') {
      this.renderSubRootCellarTerrain(bounds);
    } else if (id === 'sub_whispering_clearing') {
      this.renderSubWhisperingClearingTerrain(bounds);
    } else {
      const terrain = id === 'drowned_mire_depths' ? TILE_SWAMP_MUD
        : id === 'whispering_grove_sanctum' ? TILE_FOREST_GRASS : TILE_STONE_FLOOR;
      this.scene.add.tileSprite(bounds.x, bounds.y, bounds.width, bounds.height, terrain)
        .setOrigin(0, 0).setDepth(DEPTH_GROUND_BASE);
    }

    // 3. Dựng các chi tiết kiến trúc đặc thù
    if (id === 'outer_woods') this.renderOuterWoodsBrook(bounds);
    this.renderDecorations(zone);
  }

  /**
   * C4-12-18A (Mục 2A & 2D): Dựng địa hình Lối Mòn Xuyên Sương (Fog Crossing) trên 1 CanvasTexture duy nhất,
   * đảm bảo đường mòn đất nối liền mạch không đứt đoạn vào cổng Tây làng Bellhollow (x = 480, y ~ 230).
   */
  private renderFogCrossingTerrain(bounds: { x: number; y: number; width: number; height: number }): void {
    const texKey = 'fog_crossing_ground_baked_v12';
    if (!this.scene.textures.exists(texKey)) {
      const totalWidth = bounds.width;
      const canvasTex = this.scene.textures.createCanvas(texKey, totalWidth, bounds.height);
      if (canvasTex) {
        const ctx = canvasTex.getContext();
        ctx.imageSmoothingEnabled = false;

        // 1. Nền cỏ rừng sương mù tối màu có chiều sâu (Resurrected_RPG grass tiles + Hollow Woods dark-moss glaze)
        ctx.fillStyle = '#222f22';
        ctx.fillRect(0, 0, totalWidth, bounds.height);

        const resGrassImg = this.scene.textures.exists(TILE_RESURRECTED_GRASS)
          ? (this.scene.textures.get(TILE_RESURRECTED_GRASS).getSourceImage() as HTMLImageElement | HTMLCanvasElement)
          : null;
        if (resGrassImg && resGrassImg.width >= 448) {
          ctx.save();
          ctx.globalAlpha = 0.72;
          for (let gy = 0; gy < bounds.height; gy += 32) {
            for (let gx = 0; gx < totalWidth; gx += 32) {
              const h = Math.abs(Math.floor(gx * 73856093 ^ gy * 19349663));
              const col = 10 + (h % 4);
              const row = (h >> 2) % 2;
              ctx.drawImage(resGrassImg, col * 32, row * 32, 32, 32, gx, gy, 32, 32);
            }
          }
          ctx.restore();
          ctx.fillStyle = 'rgba(22, 33, 24, 0.34)';
          ctx.fillRect(0, 0, totalWidth, bounds.height);
        } else {
          const grassImg = this.scene.textures.get(TILE_FOREST_GRASS).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
          if (grassImg && grassImg.width > 0) {
            ctx.save();
            ctx.globalAlpha = 0.35;
            for (let gy = 0; gy < bounds.height; gy += 32) {
              for (let gx = 0; gx < totalWidth; gx += 32) {
                ctx.drawImage(grassImg, gx, gy, 32, 32);
              }
            }
            ctx.restore();
          }
        }

        // Bóng rừng sẫm màu hai bên rìa Bắc - Nam
        const topGrad = ctx.createLinearGradient(0, 0, 0, 95);
        topGrad.addColorStop(0, 'rgba(12, 18, 14, 0.85)');
        topGrad.addColorStop(1, 'rgba(12, 18, 14, 0)');
        ctx.fillStyle = topGrad;
        ctx.fillRect(0, 0, totalWidth, 95);

        const botGrad = ctx.createLinearGradient(0, bounds.height - 95, 0, bounds.height);
        botGrad.addColorStop(0, 'rgba(12, 18, 14, 0)');
        botGrad.addColorStop(1, 'rgba(12, 18, 14, 0.85)');
        ctx.fillStyle = botGrad;
        ctx.fillRect(0, bounds.height - 95, totalWidth, 95);

        // Thảm rêu và cụm cỏ Resurrected_RPG Overlay tự nhiên rải rác (tránh lặp lưới)
        let seed = 104729;
        const nextRand = () => {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          return seed / 4294967296;
        };
        for (let i = 0; i < 200; i++) {
          const px = Math.floor(nextRand() * totalWidth);
          const py = Math.floor(nextRand() * bounds.height);
          const w = 4 + Math.floor(nextRand() * 8);
          const h = 3 + Math.floor(nextRand() * 5);
          ctx.fillStyle = nextRand() > 0.5 ? 'rgba(26, 40, 27, 0.55)' : 'rgba(54, 74, 48, 0.35)';
          ctx.fillRect(px, py, w, h);
        }

        // 2. Đường mòn đất uốn lượn tự nhiên từ điểm xuất phát (80, 180) qua biển chỉ đường (240, 180)
        // và hạ dần xuống y = 232 tại ranh giới x = 480 để nối thẳng vào đường cổng Tây làng Bellhollow
        const trailCenterY = (x: number): number => {
          if (x <= 240) {
            return 184 + Math.sin(x * 0.025) * 4;
          }
          const t = Math.min(1.0, (x - 240) / 240); // 0..1 từ x=240 đến x=480, giữ ổn định ở 232 khi x >= 480
          const smooth = t * t * (3 - 2 * t);
          return 184 + smooth * 48; // 184 -> 232 tại x=480
        };

        const resDirtImg = this.scene.textures.exists(TILE_RESURRECTED_DIRT_PATH)
          ? (this.scene.textures.get(TILE_RESURRECTED_DIRT_PATH).getSourceImage() as HTMLImageElement | HTMLCanvasElement)
          : null;
        let resDirtPattern: CanvasPattern | null = null;
        if (resDirtImg && resDirtImg.width >= 64) {
          const dirtTileCanvas = document.createElement('canvas');
          dirtTileCanvas.width = 32;
          dirtTileCanvas.height = 32;
          const dCtx = dirtTileCanvas.getContext('2d');
          if (dCtx) {
            dCtx.imageSmoothingEnabled = false;
            dCtx.drawImage(resDirtImg, 96, 96, 32, 32, 0, 0, 32, 32);
            dCtx.fillStyle = 'rgba(42, 30, 20, 0.28)';
            dCtx.fillRect(0, 0, 32, 32);
            resDirtPattern = ctx.createPattern(dirtTileCanvas, 'repeat');
          }
        }

        for (let x = 0; x < totalWidth; x += 2) {
          const cy = Math.round(trailCenterY(x));
          const halfW = 22 + Math.round(Math.sin(x * 0.07) * 2);

          // Viền cỏ đạp dập / đất ẩm chuyển tiếp
          ctx.fillStyle = '#333425';
          ctx.fillRect(x, cy - halfW - 6, 2, halfW * 2 + 12);

          // Lớp đất nâu trầm bên ngoài
          ctx.fillStyle = '#473626';
          ctx.fillRect(x, cy - halfW - 2, 2, halfW * 2 + 4);

          // Lòng đường đất pixel art từ Resurrected_RPG (hoặc fallback ấm trầm)
          ctx.fillStyle = resDirtPattern || '#5e4732';
          ctx.fillRect(x, cy - halfW + 2, 2, halfW * 2 - 4);

          // Vệt đất mòn sáng nhẹ ở tâm lối đi
          ctx.fillStyle = resDirtPattern ? 'rgba(116, 90, 64, 0.24)' : '#6e543c';
          ctx.fillRect(x, cy - 8, 2, 16);
        }

        // Sỏi đá nhỏ và đá bước chân dọc lối mòn
        for (let i = 0; i < 150; i++) {
          const px = Math.floor(nextRand() * totalWidth);
          const cy = trailCenterY(px);
          const offset = (nextRand() - 0.5) * 38;
          const py = Math.round(cy + offset);
          ctx.fillStyle = nextRand() > 0.45 ? '#3d2f21' : '#7b6c59';
          ctx.fillRect(px, py, 2 + Math.floor(nextRand() * 2), 2);
        }

        // C4-14-B04: Chuỗi dấu chân bùn và cỏ dập dẫn hướng từ điểm xuất phát (80, 180) về phía Đông
        ctx.fillStyle = '#24180f';
        for (let fx = 95; fx < 450; fx += 24) {
          const fy = Math.round(trailCenterY(fx)) + ((fx % 48 === 0) ? -4 : 4);
          ctx.beginPath();
          ctx.ellipse(fx, fy, 3, 2, 0.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillRect(fx + 2, fy - 1, 2, 2);
        }

        // Bậc đá cổ dẫn vào cổng Tây làng ở x = 452..515 (mài tròn tự nhiên, có rêu viền)
        for (let sx = 452; sx < totalWidth - 8; sx += 11) {
          const sy = Math.round(trailCenterY(sx));
          const slabOffsets = [-10, 0, 10];
          for (const dy of slabOffsets) {
            const ox = Math.round((nextRand() - 0.5) * 3);
            ctx.fillStyle = '#3b4247';
            ctx.fillRect(sx + ox, sy + dy - 4, 9, 8);
            ctx.fillStyle = '#576067';
            ctx.fillRect(sx + ox + 1, sy + dy - 3, 7, 5);
            ctx.fillStyle = 'rgba(205, 220, 225, 0.16)';
            ctx.fillRect(sx + ox + 1, sy + dy - 3, 6, 1);
            if (nextRand() > 0.55) {
              ctx.fillStyle = '#334d30';
              ctx.fillRect(sx + ox, sy + dy + 2, 3, 2);
            }
          }
        }

        // C4-13-16: Gradient sương đen sâu thẳm che phủ và làm chìm hẳn con đường ở rìa Tây (x: 0..80)
        // kết hợp với thân cây cổ thụ đổ và bụi rậm xóa bỏ hoàn toàn hiện tượng đường bị cắt cụt vào nền đen
        const westEdgeGrad = ctx.createLinearGradient(0, 0, 80, 0);
        westEdgeGrad.addColorStop(0, 'rgba(8, 12, 10, 0.98)');
        westEdgeGrad.addColorStop(0.4, 'rgba(12, 18, 14, 0.85)');
        westEdgeGrad.addColorStop(0.7, 'rgba(20, 28, 22, 0.45)');
        westEdgeGrad.addColorStop(1, 'rgba(20, 28, 22, 0)');
        ctx.fillStyle = westEdgeGrad;
        ctx.fillRect(0, 0, 80, bounds.height);

        canvasTex.refresh();
      }
    }

    const groundImg = this.scene.add.image(bounds.x, bounds.y, texKey);
    groundImg.setOrigin(0, 0);
    groundImg.setDepth(DEPTH_GROUND_BASE);
  }

  /**
   * BUG-029: Bề mặt địa hình vai rừng Tây Nam (Southwest Forest Shoulder: x: 0..480, y: 360..1040).
   * Thay thế hoàn toàn mảng TileSprite sáng màu thô ráp bằng CanvasTexture hòa sắc hữu cơ,
   * khớp liền mạch với đáy Fog Crossing (y=360), rìa Tây Bellhollow và rìa Tây Sanctuary Farm (x=480).
   */
  private renderSouthwestForestShoulderTerrain(): void {
    const texKey = 'southwest_forest_shoulder_ground_baked_v15';
    if (!this.scene.textures.exists(texKey)) {
      const W = 480;
      const H = 680;
      const totalW = W;
      const canvasTex = this.scene.textures.createCanvas(texKey, totalW, H);
      if (canvasTex) {
        const ctx = canvasTex.getContext();
        ctx.imageSmoothingEnabled = false;

        let seed = 439812;
        const nextRand = () => {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          return seed / 4294967296;
        };

        // 1. Nền cỏ rừng tối màu có chiều sâu đồng điệu với Bellhollow và Fog Crossing
        ctx.fillStyle = '#263326';
        ctx.fillRect(0, 0, totalW, H);

        const grassImg = this.scene.textures.get(TILE_FOREST_GRASS).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
        if (grassImg && grassImg.width > 0) {
          ctx.save();
          ctx.globalAlpha = 0.28;
          for (let gy = 0; gy < H; gy += 32) {
            for (let gx = 0; gx < totalW; gx += 32) {
              ctx.drawImage(grassImg, gx, gy, 32, 32);
            }
          }
          ctx.restore();
        }

        // 2. Bóng tối bìa rừng phía Bắc (y: 0..100) khớp với đáy Fog Crossing (y=360 có botGrad rgba(12, 18, 14, 0.82))
        const northShade = ctx.createLinearGradient(0, 0, 0, 100);
        northShade.addColorStop(0, 'rgba(12, 18, 14, 0.82)');
        northShade.addColorStop(0.6, 'rgba(12, 18, 14, 0.45)');
        northShade.addColorStop(1, 'rgba(12, 18, 14, 0)');
        ctx.fillStyle = northShade;
        ctx.fillRect(0, 0, totalW, 100);

        // 3. Bóng râm rìa phía Đông (x: 400..512) khớp với westShade của Bellhollow và Farm
        const eastShade = ctx.createLinearGradient(400, 0, totalW, 0);
        eastShade.addColorStop(0, 'rgba(12, 18, 14, 0)');
        eastShade.addColorStop(0.7, 'rgba(12, 18, 14, 0.55)');
        eastShade.addColorStop(1, 'rgba(12, 18, 14, 0.80)');
        ctx.fillStyle = eastShade;
        ctx.fillRect(400, 0, totalW - 400, H);

        // 4. Bóng tối rừng sâu hoang sơ phía Tây (x < 120) và phía Nam (y > 580)
        const westDeepShade = ctx.createLinearGradient(0, 0, 120, 0);
        westDeepShade.addColorStop(0, 'rgba(10, 15, 12, 0.90)');
        westDeepShade.addColorStop(1, 'rgba(10, 15, 12, 0)');
        ctx.fillStyle = westDeepShade;
        ctx.fillRect(0, 0, 120, H);

        const southDeepShade = ctx.createLinearGradient(0, 560, 0, H);
        southDeepShade.addColorStop(0, 'rgba(10, 15, 12, 0)');
        southDeepShade.addColorStop(1, 'rgba(10, 15, 12, 0.88)');
        ctx.fillStyle = southDeepShade;
        ctx.fillRect(0, 560, totalW, H - 560);

        // 5. Thảm rêu và đốm rừng hữu cơ
        const shoulderMossPalette = ['#1e2d1d', '#283b27', '#344b31', '#1f2b1d', '#2c3624'];
        for (let i = 0; i < 700; i++) {
          const lx = Math.floor(nextRand() * totalW);
          const ly = Math.floor(nextRand() * H);
          const pw = 4 + Math.floor(nextRand() * 9);
          const ph = 3 + Math.floor(nextRand() * 6);
          ctx.fillStyle = shoulderMossPalette[Math.floor(nextRand() * shoulderMossPalette.length)];
          ctx.fillRect(lx, ly, pw, ph);
        }

        canvasTex.refresh();
      }
    }

    const groundImg = this.scene.add.image(0, 360, texKey);
    groundImg.setOrigin(0, 0);
    groundImg.setDepth(DEPTH_GROUND_BASE - 1);
  }

  /**
   * C4-12-18A (Mục 2A & 2D): Thiết kế lại toàn bộ mặt đất, Quảng trường trung tâm lát đá cuội
   * và mạng lưới đường mòn đất/đá kết nối chặt chẽ cho làng Bellhollow.
   * Tất cả được kết xuất vào 1 CanvasTexture duy nhất (bellhollow_ground_baked_v12) ở depth -98
   * để đảm bảo hiệu năng tối đa (không sinh hàng trăm GameObject nhỏ lẻ).
   */
  private renderBellhollowTerrain(bounds: { x: number; y: number; width: number; height: number }): void {
    const texKey = 'bellhollow_ground_baked_v12';
    if (!this.scene.textures.exists(texKey)) {
      const W = bounds.width;  // 1120 (x: 480..1600)
      const H = bounds.height; // 960  (y: -200..760)
      const ox = bounds.x;     // 480
      const oy = bounds.y;     // -200

      const canvasTex = this.scene.textures.createCanvas(texKey, W, H);
      if (canvasTex) {
        const ctx = canvasTex.getContext();
        ctx.imageSmoothingEnabled = false;

        let seed = 918273;
        const nextRand = () => {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          return seed / 4294967296;
        };

        // Hàm đổi tọa độ thế giới (wx, wy) sang tọa độ cục bộ trên Canvas (lx, ly)
        const toLX = (wx: number) => Math.round(wx - ox);
        const toLY = (wy: number) => Math.round(wy - oy);

        // =========================================================================
        // 1. NỀN CỎ RỪNG ĐA SẮC ĐỘ & CHUYỂN TIẾP BÌA RỪNG (RESURRECTED_RPG GRASS + MOSS GLAZE)
        // =========================================================================
        ctx.fillStyle = '#243521';
        ctx.fillRect(0, 0, W, H);

        const resBellGrass = this.scene.textures.exists(TILE_RESURRECTED_GRASS)
          ? (this.scene.textures.get(TILE_RESURRECTED_GRASS).getSourceImage() as HTMLImageElement | HTMLCanvasElement)
          : null;
        if (resBellGrass && resBellGrass.width >= 448) {
          ctx.save();
          ctx.globalAlpha = 0.65;
          for (let gy = 0; gy < H; gy += 32) {
            for (let gx = 0; gx < W; gx += 32) {
              const h = Math.abs(Math.floor(gx * 73856093 ^ gy * 19349663));
              const col = 10 + (h % 4);
              const row = (h >> 2) % 2;
              ctx.drawImage(resBellGrass, col * 32, row * 32, 32, 32, gx, gy, 32, 32);
            }
          }
          ctx.restore();
          ctx.fillStyle = 'rgba(24, 36, 22, 0.30)';
          ctx.fillRect(0, 0, W, H);
        } else {
          // Fallback: Pha trộn nhẹ vân cỏ từ TILE_FOREST_GRASS
          const grassImg = this.scene.textures.get(TILE_FOREST_GRASS).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
          if (grassImg && grassImg.width > 0) {
            ctx.save();
            ctx.globalAlpha = 0.26;
            for (let gy = 0; gy < H; gy += 32) {
              for (let gx = 0; gx < W; gx += 32) {
                ctx.drawImage(grassImg, gx, gy, 32, 32);
              }
            }
            ctx.restore();
          }
        }

        // Tạo vùng cỏ trảng làng ấm hơn quanh khu dân cư (wx: 520..1260, wy: 50..500)
        const meadowGrad = ctx.createRadialGradient(
          toLX(840), toLY(280), 60,
          toLX(860), toLY(280), 540
        );
        meadowGrad.addColorStop(0, 'rgba(72, 98, 52, 0.42)');
        meadowGrad.addColorStop(0.55, 'rgba(48, 70, 38, 0.25)');
        meadowGrad.addColorStop(1, 'rgba(18, 28, 18, 0.72)');
        ctx.fillStyle = meadowGrad;
        ctx.fillRect(0, 0, W, H);

        // Bóng tối bìa rừng phía Bắc (wy < 60), phía Nam (wy > 510) và bìa rừng phía Đông (wx > 1340)
        const northShade = ctx.createLinearGradient(0, toLY(-200), 0, toLY(90));
        northShade.addColorStop(0, 'rgba(12, 18, 14, 0.88)');
        northShade.addColorStop(0.75, 'rgba(16, 25, 18, 0.55)');
        northShade.addColorStop(1, 'rgba(16, 25, 18, 0)');
        ctx.fillStyle = northShade;
        ctx.fillRect(0, 0, W, toLY(90));

        const southShade = ctx.createLinearGradient(0, toLY(460), 0, toLY(760));
        southShade.addColorStop(0, 'rgba(16, 25, 18, 0)');
        southShade.addColorStop(0.35, 'rgba(16, 25, 18, 0.55)');
        southShade.addColorStop(1, 'rgba(10, 16, 12, 0.90)');
        ctx.fillStyle = southShade;
        ctx.fillRect(0, toLY(460), W, H - toLY(460));

        const eastForestShade = ctx.createLinearGradient(toLX(1280), 0, toLX(1600), 0);
        eastForestShade.addColorStop(0, 'rgba(16, 24, 18, 0)');
        eastForestShade.addColorStop(0.6, 'rgba(16, 24, 18, 0.42)');
        eastForestShade.addColorStop(1, 'rgba(12, 18, 15, 0.78)');
        ctx.fillStyle = eastForestShade;
        ctx.fillRect(toLX(1280), 0, W - toLX(1280), H);

        // Thảm rêu rừng, cụm cỏ non và lá rụng phân bố hữu cơ trên mặt đất
        const mossPalette = ['#23341e', '#314729', '#3a5330', '#445e37', '#293b22'];
        for (let i = 0; i < 1600; i++) {
          const lx = Math.floor(nextRand() * W);
          const ly = Math.floor(nextRand() * H);
          const pw = 4 + Math.floor(nextRand() * 12);
          const ph = 3 + Math.floor(nextRand() * 8);
          ctx.fillStyle = mossPalette[Math.floor(nextRand() * mossPalette.length)];
          ctx.fillRect(lx, ly, pw, ph);
          if (nextRand() > 0.6) {
            ctx.fillRect(lx + 2, ly - 2, Math.max(2, pw - 4), ph + 3);
          }
        }

        // =========================================================================
        // 2. HÀM VẼ ĐƯỜNG MÒN ĐẤT / SỎI HỮU CƠ (RESURRECTED_RPG DIRT PATTERN + STEPPING STONES)
        // =========================================================================
        let resBellDirtPattern: CanvasPattern | null = null;
        const resBellDirtImg = this.scene.textures.exists(TILE_RESURRECTED_DIRT_PATH)
          ? (this.scene.textures.get(TILE_RESURRECTED_DIRT_PATH).getSourceImage() as HTMLImageElement | HTMLCanvasElement)
          : null;
        if (resBellDirtImg && resBellDirtImg.width >= 64) {
          const dirtCanvas = document.createElement('canvas');
          dirtCanvas.width = 32;
          dirtCanvas.height = 32;
          const dCtx = dirtCanvas.getContext('2d');
          if (dCtx) {
            dCtx.imageSmoothingEnabled = false;
            dCtx.drawImage(resBellDirtImg, 96, 96, 32, 32, 0, 0, 32, 32);
            dCtx.fillStyle = 'rgba(42, 30, 20, 0.26)';
            dCtx.fillRect(0, 0, 32, 32);
            resBellDirtPattern = ctx.createPattern(dirtCanvas, 'repeat');
          }
        }
        const dirtPattern = resBellDirtPattern || this.createDirtTrailPattern(ctx, bounds.x, bounds.y);
        const drawOrganicDirtPath = (
          points: Array<{ x: number; y: number; r: number }>,
          withSteppingStones = false,
          useDirtTile = false
        ) => {
          // Nội suy dày dọc theo chuỗi điểm để tạo đường cong mượt
          const samples: Array<{ lx: number; ly: number; r: number }> = [];
          for (let i = 0; i < points.length - 1; i++) {
            const p0 = points[i];
            const p1 = points[i + 1];
            const dist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
            const steps = Math.max(1, Math.ceil(dist / 2));
            for (let s = 0; s <= steps; s++) {
              const t = s / steps;
              const wx = p0.x + (p1.x - p0.x) * t;
              const wy = p0.y + (p1.y - p0.y) * t;
              const wr = p0.r + (p1.r - p0.r) * t;
              const wobble = Math.sin(wx * 0.045 + wy * 0.035) * 2.5;
              samples.push({
                lx: toLX(wx),
                ly: toLY(wy + wobble),
                r: Math.round(wr)
              });
            }
          }

          // Lớp 1: V15-11 Viền chuyển tiếp tự nhiên (Feathered Edge Transition)
          // Đan xen các đốm đất ẩm, rêu phong và ngọn cỏ dập xù xì, xóa sạch vệt cắt thẳng
          for (let i = 0; i < samples.length; i += 2) {
            const sp = samples[i];
            const rBase = sp.r;
            for (let k = 0; k < 6; k++) {
              const ang = nextRand() * Math.PI * 2;
              const dist = rBase + 1 + nextRand() * 7;
              const fx = Math.round(sp.lx + Math.cos(ang) * dist);
              const fy = Math.round(sp.ly + Math.sin(ang) * dist * 0.82);
              const randVal = nextRand();
              if (randVal < 0.35) {
                ctx.fillStyle = '#2d4227'; // Moss green
              } else if (randVal < 0.70) {
                ctx.fillStyle = '#3c3a25'; // Damp loamy transition
              } else {
                ctx.fillStyle = '#4e3b29'; // Dark soil speck
              }
              ctx.fillRect(fx, fy, 2, 2);
            }
          }

          // Lớp 2: Bờ đất nâu sẫm (Dark Earth Rim)
          ctx.fillStyle = '#4e3b29';
          for (const sp of samples) {
            const rMid = sp.r + 2;
            ctx.beginPath();
            ctx.ellipse(sp.lx, sp.ly, rMid, Math.round(rMid * 0.82), 0, 0, Math.PI * 2);
            ctx.fill();
          }

          // Lớp 3: Lòng đường đất nâu ấm (Main Dirt Trail)
          ctx.fillStyle = (useDirtTile && dirtPattern) || '#684e37';
          for (const sp of samples) {
            ctx.beginPath();
            ctx.ellipse(sp.lx, sp.ly, sp.r, Math.round(sp.r * 0.8), 0, 0, Math.PI * 2);
            ctx.fill();
          }

          // Giữ vân pixel trên nhánh dùng tile.
          ctx.fillStyle = useDirtTile ? 'rgba(121, 92, 66, 0.18)' : '#795c42';
          ctx.beginPath();
          for (let i = 0; i < samples.length; i += 2) {
            const sp = samples[i];
            const rIn = Math.max(4, Math.round(sp.r * 0.52));
            ctx.moveTo(sp.lx + rIn, sp.ly);
            ctx.ellipse(sp.lx, sp.ly, rIn, Math.round(rIn * 0.75), 0, 0, Math.PI * 2);
          }
          ctx.fill();

          // Lớp 5: Rải sỏi nhỏ, vết bánh xe và lá khô dọc hai bên mép đường
          for (let i = 0; i < samples.length; i += 3) {
            const sp = samples[i];
            for (let k = 0; k < 2; k++) {
              const ang = nextRand() * Math.PI * 2;
              const rad = nextRand() * (sp.r + 4);
              const px = Math.round(sp.lx + Math.cos(ang) * rad);
              const py = Math.round(sp.ly + Math.sin(ang) * rad * 0.8);
              ctx.fillStyle = nextRand() > 0.5 ? '#433222' : '#8b7357';
              ctx.fillRect(px, py, 2 + Math.floor(nextRand() * 2), 2);
            }
          }

          // Tùy chọn: Đá lát bước chân (Stepping Stones) điểm xuyết tự nhiên trên lối mòn
          if (withSteppingStones) {
            for (let i = 10; i < samples.length - 8; i += 16) {
              const sp = samples[i];
              const oxStone = Math.round((nextRand() - 0.5) * 8);
              const oyStone = Math.round((nextRand() - 0.5) * 6);
              ctx.fillStyle = '#3c4246';
              ctx.fillRect(sp.lx + oxStone - 4, sp.ly + oyStone - 3, 8, 6);
              ctx.fillStyle = '#535b61';
              ctx.fillRect(sp.lx + oxStone - 3, sp.ly + oyStone - 2, 6, 4);
              ctx.fillStyle = 'rgba(195, 210, 215, 0.14)';
              ctx.fillRect(sp.lx + oxStone - 3, sp.ly + oyStone - 2, 5, 1);
              ctx.fillStyle = '#334c2e';
              ctx.fillRect(sp.lx + oxStone - 4, sp.ly + oyStone + 2, 3, 2);
            }
          }
        };

        // =========================================================================
        // 3. MẠNG LƯỚI ĐƯỜNG MÒN KẾT NỐI TẤT CẢ CÁC KHU VỰC TRONG LÀNG BELLHOLLOW
        // =========================================================================
        // 3.1. Đường Cổng Tây (nối liền mạch từ Fog Crossing tại x=480, y=232 qua vị trí Garth vào Ngã Ba Bảng Tin và Quảng Trường Trung Tâm)
        drawOrganicDirtPath([
          { x: 480, y: 232, r: 22 },
          { x: 525, y: 238, r: 24 },
          { x: 610, y: 256, r: 24 },
          { x: 665, y: 270, r: 25 },
          { x: 740, y: 278, r: 26 }
        ], true, true);

        // 3.2. Nhánh đường dẫn lên Tháp Chuông Cổ Đại ở phía Bắc (x=900, y=130)
        drawOrganicDirtPath([
          { x: 780, y: 270, r: 18 },
          { x: 840, y: 200, r: 18 },
          { x: 900, y: 155, r: 20 }
        ], true);

        // 3.3. Nhánh đường Đông-Bắc dẫn sang Nhà Bà Lão Edda (x=1160, y=130)
        drawOrganicDirtPath([
          { x: 900, y: 155, r: 18 },
          { x: 1030, y: 165, r: 17 },
          { x: 1140, y: 155, r: 20 }
        ], true);

        // 3.4. V152-03: Nhánh đường Tây-Nam dẫn xuống Nhà Thảo Mộc Neris và mở thông hành lang rộng >= 80px xuống Nông Trại Trú Ẩn
        drawOrganicDirtPath([
          { x: 710, y: 340, r: 24 },
          { x: 640, y: 390, r: 24 },
          { x: 580, y: 440, r: 24 },
          { x: 650, y: 480, r: 42 },
          { x: 650, y: 535, r: 28 },
          { x: 650, y: 560, r: 24 },
          { x: 650, y: 580, r: 24 }
        ], false, true);

        // 3.5. Nhánh đường Đông-Nam từ Quảng Trường xuống Lối Rừng Ngoại Vi (1210, 510) và rẽ vào Xưởng Rèn Bram mới (1330, 440)
        drawOrganicDirtPath([
          { x: 930, y: 340, r: 19 },
          { x: 1060, y: 360, r: 20 },
          { x: 1190, y: 375, r: 22 },
          { x: 1210, y: 510, r: 18 }
        ], true);
        drawOrganicDirtPath([
          { x: 1190, y: 375, r: 20 },
          { x: 1260, y: 410, r: 19 },
          { x: 1330, y: 440, r: 20 }
        ], false);

        // 3.6. Đường Rừng Phía Đông (từ Quảng Trường Trung Tâm x=935 uốn lượn mượt qua Cổng Đông x=1490 tới ranh giới The Crooked Path x=1600, y=280)
        drawOrganicDirtPath([
          { x: 935, y: 290, r: 23 },
          { x: 1060, y: 284, r: 21 },
          { x: 1200, y: 276, r: 20 },
          { x: 1340, y: 284, r: 20 },
          { x: 1475, y: 278, r: 21 },
          { x: 1600, y: 282, r: 22 }
        ], false, true);

        // =========================================================================
        // 4. HÀM VẼ SÂN ĐÁ CUỘI CỔ (COBBLESTONE COURTYARD / PLAZA) CÓ VIỀN ĐÁ & RÊU PHONG
        // =========================================================================
        const cobbleTileImg = this.scene.textures.get(TILE_COBBLE_ROAD).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
        const drawCobbleCourtyard = (
          wxCenter: number,
          wyCenter: number,
          radiusX: number,
          radiusY: number,
          shape: 'oval' | 'rounded_rect' = 'oval'
        ) => {
          const cx = toLX(wxCenter);
          const cy = toLY(wyCenter);
          const rx = Math.round(radiusX);
          const ry = Math.round(radiusY);

          const isInside = (dx: number, dy: number, pad: number): boolean => {
            const arx = Math.max(4, rx + pad);
            const ary = Math.max(4, ry + pad);
            if (shape === 'oval') {
              return (dx * dx) / (arx * arx) + (dy * dy) / (ary * ary) <= 1.0;
            }
            // Hình chữ nhật bo góc mềm (Superellipse bậc 4)
            const nx = Math.abs(dx) / arx;
            const ny = Math.abs(dy) / ary;
            return Math.pow(nx, 3.2) + Math.pow(ny, 3.2) <= 1.0;
          };

          // 4.1. V15-11 Viền chuyển tiếp tự nhiên (Feathered Border)
          // Đá lát xen kẽ cỏ mọc mềm mại, rêu xanh lan vào kẽ đá, xóa sạch vệt cắt thẳng
          for (let dy = -ry - 9; dy <= ry + 9; dy += 2) {
            for (let dx = -rx - 9; dx <= rx + 9; dx += 2) {
              if (isInside(dx, dy, 7) && !isInside(dx, dy, -3)) {
                const noise = Math.sin(dx * 0.35 + dy * 0.28) * Math.cos(dx * 0.17 - dy * 0.42);
                if (noise > -0.25) {
                  const rCol = nextRand();
                  if (rCol < 0.4) ctx.fillStyle = '#2f442b'; // Rêu cỏ xen kẽ
                  else if (rCol < 0.7) ctx.fillStyle = '#483c2e'; // Đất ẩm viền đá
                  else ctx.fillStyle = '#4e5652'; // Vụn sỏi đá cuội
                  ctx.fillRect(cx + dx, cy + dy, 2, 2);
                }
              }
            }
          }

          // 4.2. Nền vữa đá, vân TILE_COBBLE_ROAD mờ & mạch rêu phong dưới các viên đá cuội
          for (let dy = -ry; dy <= ry; dy += 2) {
            for (let dx = -rx; dx <= rx; dx += 2) {
              if (isInside(dx, dy, 0)) {
                ctx.fillStyle = nextRand() > 0.32 ? '#2c3230' : '#354831';
                ctx.fillRect(cx + dx, cy + dy, 2, 2);
              }
            }
          }
          if (cobbleTileImg && cobbleTileImg.width > 0) {
            ctx.save();
            ctx.globalAlpha = 0.22;
            for (let ty = -ry + 4; ty <= ry - 16; ty += 16) {
              for (let tx = -rx + 4; tx <= rx - 16; tx += 16) {
                if (isInside(tx + 8, ty + 8, -4)) {
                  ctx.drawImage(cobbleTileImg, cx + tx, cy + ty, 16, 16);
                }
              }
            }
            ctx.restore();
          }

          // 4.3. Lát từng viên đá cuội đa sắc độ (xám lam, xám ấm, đá rêu) theo hàng so le
          const stoneColors = ['#4f565c', '#5b636a', '#646c73', '#565c58', '#68655c', '#485056'];
          for (let row = -ry + 2; row <= ry - 3; row += 7) {
            const rowOffset = (Math.floor((row + ry) / 7) % 2) * 5;
            for (let col = -rx + 2 + rowOffset; col <= rx - 4; col += 10) {
              const stoneW = 7 + (Math.abs(col * 3 + row) % 3);
              const stoneH = 5;
              if (!isInside(col, row, -3) || !isInside(col + stoneW, row + stoneH, -3)) {
                continue;
              }
              const baseCol = stoneColors[Math.floor(nextRand() * stoneColors.length)];
              ctx.fillStyle = baseCol;
              ctx.fillRect(cx + col, cy + row, stoneW, stoneH);

              // Viền sáng phía trên viên đá tạo độ nổi khối pixel-art
              ctx.fillStyle = 'rgba(215, 225, 230, 0.16)';
              ctx.fillRect(cx + col, cy + row, stoneW - 1, 1);

              // Viền tối dưới chân viên đá
              ctx.fillStyle = 'rgba(15, 20, 24, 0.32)';
              ctx.fillRect(cx + col, cy + row + stoneH - 1, stoneW, 1);
            }
          }

          // 4.4. V15-11: Đá lát chuyển biên tự nhiên (Feathered Perimeter Pavers)
          // Thay thế vòng bó vỉa thẳng băng cứng nhắc bằng các phiến đá so le, đứt đoạn ngẫu nhiên
          const steps = Math.max(36, Math.round((rx + ry) * 0.9));
          for (let s = 0; s < steps; s++) {
            if (s % 5 === 0) continue;

            const ang = (s / steps) * Math.PI * 2;
            const edgeWobble = (Math.sin(ang * 8.3) + Math.cos(ang * 5.1)) * 1.8;
            let bx = Math.cos(ang) * (rx - 2 + edgeWobble);
            let by = Math.sin(ang) * (ry - 2 + edgeWobble);
            if (shape === 'rounded_rect') {
              const cosA = Math.cos(ang);
              const sinA = Math.sin(ang);
              const scale = Math.pow(Math.pow(Math.abs(cosA), 3.2) + Math.pow(Math.abs(sinA), 3.2), -1 / 3.2);
              bx = cosA * (rx - 2 + edgeWobble) * scale;
              by = sinA * (ry - 2 + edgeWobble) * scale;
            }
            const px = Math.round(cx + bx);
            const py = Math.round(cy + by);

            ctx.fillStyle = nextRand() > 0.4 ? '#434b52' : '#373f44';
            ctx.fillRect(px - 2, py - 2, 5, 4);
            ctx.fillStyle = 'rgba(200, 215, 225, 0.22)';
            ctx.fillRect(px - 1, py - 1, 3, 1);

            // Mảng rêu nhỏ bám kẽ đá viền
            if (s % 3 === 0) {
              ctx.fillStyle = '#345233';
              ctx.fillRect(px - 1, py + 1, 3, 2);
            }
          }
        };

        // =========================================================================
        // 5. DỰNG QUẢNG TRƯỜNG TRUNG TÂM BELLHOLLOW & CÁC SÂN ĐÁ CÔNG TRÌNH
        // =========================================================================
        // 5.1. Quảng Trường Trung Tâm (Central Village Square: wx = 665..955, wy = 235..405)
        // Mở rộng không gian thông thoáng bao quanh Lửa Trại (860, 310), Hiệp Sĩ Canh Lửa (825, 310), Lều (760, 255), Rương (775, 295) và Giếng (730, 375)
        drawCobbleCourtyard(810, 320, 145, 85, 'rounded_rect');

        // Họa tiết vòng đá cổ đồng tâm tại tâm Lửa Trại Trung Tâm & quanh Giếng Làng
        const drawStoneRing = (wx: number, wy: number, rRing: number) => {
          const rcx = toLX(wx);
          const rcy = toLY(wy);
          for (let a = 0; a < 36; a++) {
            const rad = (a / 36) * Math.PI * 2;
            const px = Math.round(rcx + Math.cos(rad) * rRing);
            const py = Math.round(rcy + Math.sin(rad) * (rRing * 0.72));
            ctx.fillStyle = a % 2 === 0 ? '#787e82' : '#586066';
            ctx.fillRect(px - 2, py - 2, 4, 3);
          }
        };
        drawStoneRing(840, 320, 40);
        drawStoneRing(730, 375, 24);

        // 5.2. Sân đá bậc thềm Tháp Chuông Cổ Đại ở phía Bắc (wx: 850..950, wy: 116..164)
        drawCobbleCourtyard(900, 140, 50, 24, 'rounded_rect');

        // 5.3. Sân hiên lát đá trước Nhà Bà Lão Edda ở Đông Bắc (wx: 1100..1220, wy: 118..172)
        drawCobbleCourtyard(1160, 145, 60, 26, 'rounded_rect');

        // 5.4. Sân đá Khu Xưởng Rèn & Lò Lửa Bram ở Đông Nam (wx: 1315..1380, wy: 430..465)
        drawCobbleCourtyard(1348, 447, 65, 30, 'rounded_rect');

        // 5.5. Sân đá Trạm Gác Cổng Tây chỗ Garth (wx: 474..546, wy: 191..239)
        drawCobbleCourtyard(563, 196, 40, 23, 'oval');

        // 5.6. Sân đá hiên Nhà Thảo Mộc Neris ở Tây Nam (wx: 514..626, wy: 419..471)
        drawCobbleCourtyard(570, 445, 56, 26, 'rounded_rect');

        // 5.7. Sân đá ngã ba Bảng Tin Dị Thường & Finn (wx: 621..689, wy: 245..285)
        drawCobbleCourtyard(655, 265, 34, 20, 'oval');

        // =========================================================================
        // 6. CHI TIẾT THẢM THỰC VẬT MẶT ĐẤT (HOA DẠI, LÁ RỤNG, ÁNH ĐÈN ẤM TRÊN NỀN ĐÁ)
        // =========================================================================
        // Ánh phản chiếu vàng ấm dịu trên mặt đá quanh Giếng Làng, Lửa Trại, Tháp Chuông và các công trình
        const addWarmGroundPool = (wx: number, wy: number, radius: number, alpha: number) => {
          const lx = toLX(wx);
          const ly = toLY(wy);
          const g = ctx.createRadialGradient(lx, ly, 4, lx, ly, radius);
          g.addColorStop(0, `rgba(243, 156, 18, ${alpha})`);
          g.addColorStop(0.6, `rgba(211, 84, 0, ${alpha * 0.45})`);
          g.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = g;
          ctx.fillRect(lx - radius, ly - radius, radius * 2, radius * 2);
        };
        addWarmGroundPool(730, 375, 50, 0.22); // Quanh giếng làng
        addWarmGroundPool(850, 315, 68, 0.24); // Quanh Lửa Trại & Hiệp Sĩ Canh Lửa
        addWarmGroundPool(900, 140, 52, 0.20); // Trước cửa tháp chuông
        addWarmGroundPool(1160, 145, 50, 0.20); // Trước hiên nhà Edda
        addWarmGroundPool(1343, 447, 56, 0.22); // HW-BUG-#5: Quanh bàn chế tạo & lò rèn Bram mới
        addWarmGroundPool(563, 196, 46, 0.18); // Trạm gác cổng Tây chỗ Garth
        addWarmGroundPool(570, 445, 52, 0.18); // Trước hiên nhà Neris & vườn dược
        addWarmGroundPool(655, 255, 36, 0.16); // Ngã ba bảng tin dị thường & Finn

        // Hoa dại nhỏ & lá thu rụng ven lối mòn trong vùng hiển thị chính (wy: 40..520)
        const flowerColors = ['#d4ac0d', '#e67e22', '#c0392b', '#a9dfbf', '#d2b4de'];
        for (let i = 0; i < 220; i++) {
          const wx = 500 + nextRand() * 1060;
          const wy = 55 + nextRand() * 440;
          const lx = toLX(wx);
          const ly = toLY(wy);
          // Tránh vẽ đè lên chính giữa tâm sân đá quảng trường
          if (wx > 680 && wx < 940 && wy > 240 && wy < 390) continue;
          ctx.fillStyle = '#1e3019';
          ctx.fillRect(lx - 1, ly, 3, 2);
          ctx.fillStyle = flowerColors[Math.floor(nextRand() * flowerColors.length)];
          ctx.fillRect(lx, ly - 1, 2, 2);
        }

        canvasTex.refresh();
      }
    }

    const groundImg = this.scene.add.image(bounds.x, bounds.y, texKey);
    groundImg.setOrigin(0, 0);
    groundImg.setDepth(DEPTH_GROUND_BASE);
  }

  /**
   * C4-12-17: Dựng bề mặt địa hình Nông Trại Trú Ẩn (Sanctuary Farm) trên 1 CanvasTexture duy nhất (sanctuary_farm_ground_baked_v12).
   * Khớp nối hoàn toàn với Lối Nam Bellhollow tại (650, 560) và lối sang Rừng Ngoại Vi tại (1120, 740).
   * Bao gồm thảm cỏ đồng quê ấm áp, 2 thửa ruộng thảo mộc cày luống màu mỡ, ao tưới nước tự nhiên và mạng lưới đường đất rộng rãi.
   */
  private renderSanctuaryFarmTerrain(bounds: { x: number; y: number; width: number; height: number }): void {
    const texKey = 'sanctuary_farm_ground_baked_v13';
    if (!this.scene.textures.exists(texKey)) {
      const W = bounds.width;  // 640 (x: 480..1120)
      const H = bounds.height; // 480 (y: 560..1040)
      const ox = bounds.x;     // 480
      const oy = bounds.y;     // 560

      const canvasTex = this.scene.textures.createCanvas(texKey, W, H);
      if (canvasTex) {
        const ctx = canvasTex.getContext();
        ctx.imageSmoothingEnabled = false;

        let seed = 823417;
        const nextRand = () => {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          return seed / 4294967296;
        };

        const toLX = (wx: number) => Math.round(wx - ox);
        const toLY = (wy: number) => Math.round(wy - oy);

        // 1. Nền thảm cỏ đồng quê màu nâu rêu sậm
        ctx.fillStyle = '#2b3c23';
        ctx.fillRect(0, 0, W, H);

        const grassImg = this.scene.textures.get(TILE_FOREST_GRASS).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
        if (grassImg && grassImg.width > 0) {
          ctx.save();
          ctx.globalAlpha = 0.28;
          for (let gy = 0; gy < H; gy += 32) {
            for (let gx = 0; gx < W; gx += 32) {
              ctx.drawImage(grassImg, gx, gy, 32, 32);
            }
          }
          ctx.restore();
        }

        // Quầng sáng đồng cỏ ấm áp ở trung tâm nông trại
        const farmWarmth = ctx.createRadialGradient(
          toLX(720), toLY(750), 40,
          toLX(720), toLY(750), 380
        );
        farmWarmth.addColorStop(0, 'rgba(78, 102, 54, 0.40)');
        farmWarmth.addColorStop(0.65, 'rgba(52, 74, 40, 0.22)');
        farmWarmth.addColorStop(1, 'rgba(16, 26, 16, 0.65)');
        ctx.fillStyle = farmWarmth;
        ctx.fillRect(0, 0, W, H);

        // Bóng râm thảm thực vật rìa Tây (wx < 530) và rìa Nam (wy > 980)
        const westShade = ctx.createLinearGradient(0, 0, toLX(530), 0);
        westShade.addColorStop(0, 'rgba(12, 18, 14, 0.78)');
        westShade.addColorStop(1, 'rgba(12, 18, 14, 0)');
        ctx.fillStyle = westShade;
        ctx.fillRect(0, 0, toLX(530), H);

        const southShade = ctx.createLinearGradient(0, toLY(980), 0, H);
        southShade.addColorStop(0, 'rgba(12, 18, 14, 0)');
        southShade.addColorStop(1, 'rgba(12, 18, 14, 0.85)');
        ctx.fillStyle = southShade;
        ctx.fillRect(0, toLY(980), W, H - toLY(980));

        // BUG-029: Bóng râm thảm thực vật rìa Bắc (wy < 620) hòa nhịp êm dịu vào bóng rừng phía Nam Bellhollow (southShade)
        const northShade = ctx.createLinearGradient(0, 0, 0, toLY(620));
        northShade.addColorStop(0, 'rgba(16, 25, 18, 0.65)');
        northShade.addColorStop(0.45, 'rgba(16, 25, 18, 0.35)');
        northShade.addColorStop(1, 'rgba(16, 25, 18, 0)');
        ctx.fillStyle = northShade;
        ctx.fillRect(0, 0, W, toLY(620));

        // BUG-029: Bóng râm thảm thực vật rìa Đông (wx > 1060) hòa nhịp vào nền rừng lá kim tối màu Outer Woods
        const eastShade = ctx.createLinearGradient(toLX(1060), 0, W, 0);
        eastShade.addColorStop(0, 'rgba(12, 18, 14, 0)');
        eastShade.addColorStop(0.6, 'rgba(12, 18, 14, 0.45)');
        eastShade.addColorStop(1, 'rgba(12, 18, 14, 0.75)');
        ctx.fillStyle = eastShade;
        ctx.fillRect(toLX(1060), 0, W - toLX(1060), H);

        // Rải rác đốm rêu và cỏ dại nông trại
        const farmMossPalette = ['#24351f', '#32482a', '#3c5532', '#48633c'];
        for (let i = 0; i < 900; i++) {
          const lx = Math.floor(nextRand() * W);
          const ly = Math.floor(nextRand() * H);
          const pw = 3 + Math.floor(nextRand() * 9);
          const ph = 3 + Math.floor(nextRand() * 6);
          ctx.fillStyle = farmMossPalette[Math.floor(nextRand() * farmMossPalette.length)];
          ctx.fillRect(lx, ly, pw, ph);
        }

        // 2. Sân làm việc trung tâm & Thềm đất Vườn ươm Thảo Dược (C4-12-19)
        // 2.1. Sân làm việc trung tâm lát đá sỏi nện mộc mạc (wx: 620..710, wy: 635..740)
        const yardLX = toLX(620);
        const yardLY = toLY(635);
        ctx.fillStyle = '#3e2e1e';
        ctx.fillRect(yardLX, yardLY, 92, 106);
        ctx.fillStyle = '#523f2c';
        ctx.fillRect(yardLX + 3, yardLY + 3, 86, 100);
        for (let y = yardLY + 6; y < yardLY + 98; y += 12) {
          for (let x = yardLX + 6; x < yardLX + 84; x += 14) {
            ctx.fillStyle = nextRand() > 0.5 ? '#67523b' : '#382a1c';
            ctx.fillRect(x + Math.floor((nextRand() - 0.5) * 4), y + Math.floor((nextRand() - 0.5) * 4), 6, 4);
          }
        }

        // 2.2. Thềm đất Vườn ươm Thảo Dược Sanctuary (wx: 735..865, wy: 625..720)
        const terraceLX = toLX(735);
        const terraceLY = toLY(625);
        ctx.fillStyle = '#2a1d13';
        ctx.fillRect(terraceLX, terraceLY, 130, 95);
        ctx.fillStyle = '#382519';
        ctx.fillRect(terraceLX + 3, terraceLY + 3, 124, 89);
        ctx.strokeStyle = '#4e5d6c';
        ctx.lineWidth = 2;
        ctx.strokeRect(terraceLX + 1, terraceLY + 1, 128, 93);

        // Lối đi kết nối giữa Sân trung tâm và Thềm vườn dược (wx: 700..740, wy: 650..690)
        ctx.fillStyle = '#523f2c';
        ctx.fillRect(toLX(700), toLY(650), 40, 42);

        // 3. Mạng lưới đường mòn đất nông trại
        const dirtPattern = this.createDirtTrailPattern(ctx, bounds.x, bounds.y);
        const drawFarmPath = (points: Array<{ x: number; y: number; r: number }>, useDirtTile = false) => {
          const samples: Array<{ lx: number; ly: number; r: number }> = [];
          for (let i = 0; i < points.length - 1; i++) {
            const p0 = points[i];
            const p1 = points[i + 1];
            const dist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
            const steps = Math.max(1, Math.ceil(dist / 2));
            for (let s = 0; s <= steps; s++) {
              const t = s / steps;
              const wx = p0.x + (p1.x - p0.x) * t;
              const wy = p0.y + (p1.y - p0.y) * t;
              const wr = p0.r + (p1.r - p0.r) * t;
              const wobble = Math.sin(wx * 0.05 + wy * 0.04) * 2;
              samples.push({
                lx: toLX(wx),
                ly: toLY(wy + wobble),
                r: Math.round(wr)
              });
            }
          }

          // Lớp 1: Viền đất ẩm cỏ dập
          ctx.fillStyle = '#3a3a28';
          for (const sp of samples) {
            const rOut = sp.r + 5;
            ctx.fillRect(sp.lx - rOut, sp.ly - Math.round(rOut * 0.8), rOut * 2, Math.round(rOut * 1.6));
          }
          // Lớp 2: Lòng đường đất nâu ấm
          ctx.fillStyle = (useDirtTile && dirtPattern) || '#654c35';
          for (const sp of samples) {
            ctx.fillRect(sp.lx - sp.r, sp.ly - Math.round(sp.r * 0.8), sp.r * 2, Math.round(sp.r * 1.6));
          }
          // Lớp 3: Vệt lối mòn sáng
          ctx.fillStyle = useDirtTile ? 'rgba(121, 92, 66, 0.18)' : '#7a5d43';
          ctx.beginPath();
          for (let i = 0; i < samples.length; i += 2) {
            const sp = samples[i];
            const rIn = Math.max(3, Math.round(sp.r * 0.5));
            ctx.rect(sp.lx - rIn, sp.ly - Math.round(rIn * 0.75), rIn * 2, Math.round(rIn * 1.5));
          }
          ctx.fill();
          // Lớp 4: Sỏi rải rác
          for (let i = 0; i < samples.length; i += 4) {
            const sp = samples[i];
            const sx = sp.lx + Math.round((nextRand() - 0.5) * sp.r * 1.5);
            const sy = sp.ly + Math.round((nextRand() - 0.5) * sp.r * 1.2);
            ctx.fillStyle = nextRand() > 0.5 ? '#8e775a' : '#453323';
            ctx.fillRect(sx, sy, 2, 2);
          }
        };

        // Đường Lối Bắc nối từ Cổng Nam Bellhollow (650, 560) xuống ngã ba nông trại (650, 740)
        drawFarmPath([
          { x: 650, y: 540, r: 24 },
          { x: 650, y: 580, r: 24 },
          { x: 650, y: 620, r: 21 },
          { x: 645, y: 680, r: 22 },
          { x: 650, y: 740, r: 24 }
        ], true);

        // Đường trục Đông-Tây nối từ Khu Nhà Kho (540, 740) qua Ngã Ba sang Rừng Ngoại Vi (1120, 740)
        drawFarmPath([
          { x: 535, y: 740, r: 18 },
          { x: 650, y: 740, r: 24 },
          { x: 770, y: 745, r: 20 },
          { x: 910, y: 740, r: 21 },
          { x: 1030, y: 745, r: 22 },
          { x: 1120, y: 740, r: 22 }
        ]);

        // Đường dẫn Nam đi giữa 2 khu ruộng canh tác
        drawFarmPath([
          { x: 650, y: 740, r: 22 },
          { x: 650, y: 820, r: 18 },
          { x: 655, y: 900, r: 18 },
          { x: 650, y: 970, r: 19 }
        ]);

        // 3. Hai thửa ruộng canh tác lớn (Furrowed Soil Crop Fields - theo layout concept)
        const drawTilledField = (fx: number, fy: number, fw: number, fh: number, seedColor: string) => {
          const lfx = toLX(fx);
          const lfy = toLY(fy);
          // Nền đất mùn hữu cơ sẫm màu
          ctx.fillStyle = '#342315';
          ctx.fillRect(lfx, lfy, fw, fh);
          // Viền bờ đất xới
          ctx.strokeStyle = '#23170d';
          ctx.lineWidth = 3;
          ctx.strokeRect(lfx, lfy, fw, fh);

          // Các luống đất xới ngang đều đặn với vệt rãnh và gờ đất
          const furrowH = 14;
          for (let y = lfy + 4; y < lfy + fh - 4; y += furrowH) {
            // Rãnh tối
            ctx.fillStyle = '#20150c';
            ctx.fillRect(lfx + 3, y, fw - 6, 4);
            // Gờ đất sáng
            ctx.fillStyle = '#48331e';
            ctx.fillRect(lfx + 3, y + 4, fw - 6, 6);
            // Vệt đất xốp
            ctx.fillStyle = '#5a3f27';
            ctx.fillRect(lfx + 5, y + 6, fw - 10, 2);

            // Mầm cây / luống thảo dược nhô lên đều đặn
            for (let x = lfx + 8; x < lfx + fw - 8; x += 16) {
              const sproutX = x + Math.floor((nextRand() - 0.5) * 4);
              ctx.fillStyle = seedColor;
              ctx.fillRect(sproutX, y + 3, 3, 3);
              ctx.fillStyle = '#78b857';
              ctx.fillRect(sproutX + 1, y + 2, 2, 2);
            }
          }
        };

        // Ruộng Tây (Thảo mộc xanh):
        drawTilledField(520, 800, 95, 160, '#4e8238');
        // Ruộng Đông (Thảo mộc hoa vàng/tím):
        drawTilledField(705, 800, 185, 160, '#5a8f42');

        // 4. V152-03: Hồ Nước Tưới Tiêu / Ao Nông Trại Tự Nhiên (dời sang góc trống cạnh luống rau Đông: wx 980, wy 885)
        // Giải phóng 100% trục đường đất chính Đông-Tây trước giếng nước (910..1030, 740..745)
        const pondLX = toLX(980);
        const pondLY = toLY(885);
        const prx = 44;
        const pry = 32;

        // Bờ đất sỏi quanh ao
        ctx.fillStyle = '#35271d';
        ctx.beginPath();
        ctx.ellipse(pondLX, pondLY, prx + 8, pry + 6, 0, 0, Math.PI * 2);
        ctx.fill();

        // Viền đá cuội quanh bờ ao
        for (let a = 0; a < Math.PI * 2; a += 0.35) {
          const bx = pondLX + Math.cos(a) * (prx + 5);
          const by = pondLY + Math.sin(a) * (pry + 4);
          ctx.fillStyle = nextRand() > 0.5 ? '#485257' : '#333b40';
          ctx.fillRect(Math.round(bx - 3), Math.round(by - 2), 6, 5);
        }

        // Lòng nước ao sâu màu xanh rêu
        const pondGrad = ctx.createRadialGradient(pondLX, pondLY, 6, pondLX, pondLY, prx);
        pondGrad.addColorStop(0, '#264858');
        pondGrad.addColorStop(0.7, '#1b323e');
        pondGrad.addColorStop(1, '#132129');
        ctx.fillStyle = pondGrad;
        ctx.beginPath();
        ctx.ellipse(pondLX, pondLY, prx, pry, 0, 0, Math.PI * 2);
        ctx.fill();

        // Vài cụm bèo tây / hoa súng trên mặt ao
        ctx.fillStyle = '#3b6e45';
        ctx.fillRect(pondLX - 16, pondLY - 8, 8, 5);
        ctx.fillRect(pondLX + 12, pondLY + 4, 7, 5);
        ctx.fillStyle = '#ecf0f1';
        ctx.fillRect(pondLX - 13, pondLY - 7, 2, 2);

        canvasTex.refresh();
      }
    }

    const groundImg = this.scene.add.image(bounds.x, bounds.y, texKey);
    groundImg.setOrigin(0, 0);
    groundImg.setDepth(DEPTH_GROUND_BASE);
  }

  /**
   * C4-12-17: Dựng bề mặt địa hình Rừng Ngoại Vi (Outer Woods) trên 1 CanvasTexture duy nhất (outer_woods_ground_baked_v12).
   * Khớp nối hoàn hảo với Lối Đông-Nam Bellhollow tại (1210, 560) và Lối Tây từ Nông Trại tại (1120, 740).
   * Bao gồm thảm lá kim tối màu, rêu rừng ẩm, bãi trại thợ săn và đường mòn đất uốn lượn tự nhiên.
   */
  private renderOuterWoodsTerrain(bounds: { x: number; y: number; width: number; height: number }): void {
    const texKey = 'outer_woods_ground_baked_v15';
    if (!this.scene.textures.exists(texKey)) {
      const W = bounds.width;  // 480 (x: 1120..1600)
      const H = bounds.height; // 480 (y: 560..1040)
      const ox = bounds.x;     // 1120
      const oy = bounds.y;     // 560

      const canvasTex = this.scene.textures.createCanvas(texKey, W, H);
      if (canvasTex) {
        const ctx = canvasTex.getContext();
        ctx.imageSmoothingEnabled = false;

        let seed = 614259;
        const nextRand = () => {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          return seed / 4294967296;
        };

        const toLX = (wx: number) => Math.round(wx - ox);
        const toLY = (wy: number) => Math.round(wy - oy);

        // 1. Nền cỏ rừng lá kim tối màu
        ctx.fillStyle = '#202f1d';
        ctx.fillRect(0, 0, W, H);

        const grassImg = this.scene.textures.get(TILE_FOREST_GRASS).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
        if (grassImg && grassImg.width > 0) {
          ctx.save();
          ctx.globalAlpha = 0.25;
          for (let gy = 0; gy < H; gy += 32) {
            for (let gx = 0; gx < W; gx += 32) {
              ctx.drawImage(grassImg, gx, gy, 32, 32);
            }
          }
          ctx.restore();
        }

        // Bóng tối rừng sâu sẫm màu ở phía Đông (wx > 1440) và phía Nam (wy > 960)
        const eastForestShade = ctx.createLinearGradient(toLX(1440), 0, W, 0);
        eastForestShade.addColorStop(0, 'rgba(10, 16, 12, 0)');
        eastForestShade.addColorStop(0.5, 'rgba(10, 16, 12, 0.45)');
        eastForestShade.addColorStop(1, 'rgba(10, 16, 12, 0.88)');
        ctx.fillStyle = eastForestShade;
        ctx.fillRect(toLX(1440), 0, W - toLX(1440), H);

        const southForestShade = ctx.createLinearGradient(0, toLY(960), 0, H);
        southForestShade.addColorStop(0, 'rgba(10, 16, 12, 0)');
        southForestShade.addColorStop(1, 'rgba(10, 16, 12, 0.85)');
        ctx.fillStyle = southForestShade;
        ctx.fillRect(0, toLY(960), W, H - toLY(960));

        // BUG-029: Bóng râm thảm thực vật rìa Bắc (wy < 620) khớp với bóng rừng phía Nam Bellhollow
        const northForestShade = ctx.createLinearGradient(0, 0, 0, toLY(620));
        northForestShade.addColorStop(0, 'rgba(12, 18, 14, 0.70)');
        northForestShade.addColorStop(0.5, 'rgba(12, 18, 14, 0.35)');
        northForestShade.addColorStop(1, 'rgba(12, 18, 14, 0)');
        ctx.fillStyle = northForestShade;
        ctx.fillRect(0, 0, W, toLY(620));

        // BUG-029: Bóng râm thảm thực vật rìa Tây (wx < 1180) khớp với eastShade của Sanctuary Farm
        const westForestShade = ctx.createLinearGradient(0, 0, toLX(1180), 0);
        westForestShade.addColorStop(0, 'rgba(12, 18, 14, 0.70)');
        westForestShade.addColorStop(0.5, 'rgba(12, 18, 14, 0.35)');
        westForestShade.addColorStop(1, 'rgba(12, 18, 14, 0)');
        ctx.fillStyle = westForestShade;
        ctx.fillRect(0, 0, toLX(1180), H);

        // Rải rác đốm rêu rừng và mùn lá kim sẫm màu
        const woodsMossPalette = ['#1a2918', '#253920', '#2d4428', '#1c2618', '#3b2c1b', '#2e2215'];
        for (let i = 0; i < 900; i++) {
          const lx = Math.floor(nextRand() * W);
          const ly = Math.floor(nextRand() * H);
          const pw = 4 + Math.floor(nextRand() * 8);
          const ph = 3 + Math.floor(nextRand() * 5);
          ctx.fillStyle = woodsMossPalette[Math.floor(nextRand() * woodsMossPalette.length)];
          ctx.fillRect(lx, ly, pw, ph);
        }

        // C4-12-20: Các khoảng rừng thưa tự nhiên (Forest Clearings)
        // 1.1. Bãi Cửa Rừng phía Bắc (North Entrance Clearing: quanh wx 1210, wy 620)
        const northLX = toLX(1210);
        const northLY = toLY(620);
        ctx.fillStyle = '#324426';
        ctx.beginPath();
        ctx.ellipse(northLX, northLY, 44, 32, 0, 0, Math.PI * 2);
        ctx.fill();

        // 1.2. Bãi Đất Trại Thợ Săn (Hunter's Camp Clearing: quanh wx 1330, wy 730)
        const campLX = toLX(1330);
        const campLY = toLY(730);
        ctx.fillStyle = '#423220';
        ctx.beginPath();
        ctx.ellipse(campLX, campLY, 48, 34, 0, 0, Math.PI * 2);
        ctx.fill();

        // Đống tro tàn và vòng đá lửa trại
        ctx.fillStyle = '#1c1c1c';
        ctx.beginPath();
        ctx.ellipse(campLX, campLY, 15, 11, 0, 0, Math.PI * 2);
        ctx.fill();

        // Viền đá cuội quanh bếp lửa
        for (let a = 0; a < Math.PI * 2; a += 0.5) {
          const rx = campLX + Math.cos(a) * 15;
          const ry = campLY + Math.sin(a) * 11;
          ctx.fillStyle = '#414a4e';
          ctx.fillRect(Math.round(rx - 2), Math.round(ry - 2), 5, 4);
        }

        // Than hồng âm ỉ
        ctx.fillStyle = '#d35400';
        ctx.fillRect(campLX - 4, campLY - 2, 8, 4);
        ctx.fillStyle = '#f39c12';
        ctx.fillRect(campLX - 2, campLY - 1, 4, 2);

        // 1.3. Bãi Suối Rừng Phía Đông (East Brook Clearing: quanh wx 1460, wy 810)
        const brookClearLX = toLX(1460);
        const brookClearLY = toLY(810);
        ctx.fillStyle = '#26382e';
        ctx.beginPath();
        ctx.ellipse(brookClearLX, brookClearLY, 42, 30, 0, 0, Math.PI * 2);
        ctx.fill();

        // 1.4. Bãi Liễu Cổ Thụ Bí Ẩn Phía Nam (South Willow Clearing: quanh wx 1260, wy 920)
        const willowLX = toLX(1260);
        const willowLY = toLY(920);
        ctx.fillStyle = '#2a3d22';
        ctx.beginPath();
        ctx.ellipse(willowLX, willowLY, 54, 40, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#344e2b';
        ctx.beginPath();
        ctx.ellipse(willowLX, willowLY, 38, 28, 0, 0, Math.PI * 2);
        ctx.fill();

        // Hoa dại tím và vàng mọc rải rác quanh bãi liễu
        const flowerPalette = ['#9b59b6', '#f1c40f', '#aed581', '#e082ba'];
        for (let f = 0; f < 35; f++) {
          const fx = willowLX + (nextRand() - 0.5) * 80;
          const fy = willowLY + (nextRand() - 0.5) * 60;
          ctx.fillStyle = flowerPalette[Math.floor(nextRand() * flowerPalette.length)];
          ctx.fillRect(Math.round(fx), Math.round(fy), 3, 3);
        }

        // 2. Mạng lưới đường mòn đất rừng tự nhiên & lối rẽ phụ
        const drawWoodsPath = (points: Array<{ x: number; y: number; r: number }>) => {
          const samples: Array<{ lx: number; ly: number; r: number }> = [];
          for (let i = 0; i < points.length - 1; i++) {
            const p0 = points[i];
            const p1 = points[i + 1];
            const dist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
            const steps = Math.max(1, Math.ceil(dist / 2));
            for (let s = 0; s <= steps; s++) {
              const t = s / steps;
              const wx = p0.x + (p1.x - p0.x) * t;
              const wy = p0.y + (p1.y - p0.y) * t;
              const wr = p0.r + (p1.r - p0.r) * t;
              const wobble = Math.sin(wx * 0.06 + wy * 0.05) * 2;
              samples.push({
                lx: toLX(wx),
                ly: toLY(wy + wobble),
                r: Math.round(wr)
              });
            }
          }

          // Lớp 1: Rìa cỏ dập
          ctx.fillStyle = '#323220';
          for (const sp of samples) {
            const rOut = sp.r + 5;
            ctx.fillRect(sp.lx - rOut, sp.ly - Math.round(rOut * 0.8), rOut * 2, Math.round(rOut * 1.6));
          }
          // Lớp 2: Đất nâu rừng
          ctx.fillStyle = '#5c452e';
          for (const sp of samples) {
            ctx.fillRect(sp.lx - sp.r, sp.ly - Math.round(sp.r * 0.8), sp.r * 2, Math.round(sp.r * 1.6));
          }
          // Lớp 3: Lối mòn mòn vẹt
          ctx.fillStyle = '#705439';
          for (let i = 0; i < samples.length; i += 2) {
            const sp = samples[i];
            const rIn = Math.max(3, Math.round(sp.r * 0.5));
            ctx.fillRect(sp.lx - rIn, sp.ly - Math.round(rIn * 0.75), rIn * 2, Math.round(rIn * 1.5));
          }
          // Lớp 4 (M3): Sỏi nhỏ & lá rụng rìa đường mòn giúp bề mặt có chiều sâu pixel art
          for (let i = 0; i < samples.length; i += 4) {
            const sp = samples[i];
            const px = sp.lx + Math.round((nextRand() - 0.5) * (sp.r * 1.8));
            const py = sp.ly + Math.round((nextRand() - 0.5) * (sp.r * 1.3));
            ctx.fillStyle = nextRand() > 0.45 ? '#3d2c1b' : '#856e54';
            ctx.fillRect(px, py, 2 + Math.floor(nextRand() * 2), 2);
          }
        };

        // V14-P8-13 Chặng 1: Tuyến đường vòng uốn lượn chữ S qua rặng thông & sồi rậm rạp
        // Từ Cổng Làng Bellhollow (1210, 560) lượn chữ S sang Tây rồi vòng Đông qua Trại Thợ Săn (1330, 730)
        drawWoodsPath([
          { x: 1210, y: 560, r: 20 },
          { x: 1170, y: 625, r: 21 }, // Cua chữ S sang Tây men rặng sồi
          { x: 1165, y: 685, r: 20 },
          { x: 1210, y: 715, r: 21 },
          { x: 1270, y: 735, r: 22 }, // Uốn sang Đông qua Trại Thợ Săn
          { x: 1330, y: 730, r: 24 }
        ]);

        // Nhánh liên thông từ Nông Trại Trú Ẩn (1120, 740) sang Ngã Ba Trại (1270, 740) và vào Bãi Trại (1330, 730)
        drawWoodsPath([
          { x: 1120, y: 740, r: 22 },
          { x: 1200, y: 745, r: 21 },
          { x: 1270, y: 740, r: 22 },
          { x: 1330, y: 730, r: 24 }
        ]);

        // Nhánh rẽ chính tiếp nối từ Bãi Trại uốn lượn chữ S qua Bãi Suối Rừng Đông-Nam tới lối mòn sang Crooked Path
        drawWoodsPath([
          { x: 1330, y: 730, r: 24 },
          { x: 1385, y: 770, r: 21 },
          { x: 1440, y: 810, r: 20 }, // Bờ suối & đá cuội
          { x: 1500, y: 805, r: 19 },
          { x: 1555, y: 775, r: 18 }  // Nối sang The Crooked Path
        ]);

        // C4-12-20: Nhánh rẽ phụ khám phá tiếp nối về phía Đông tiếp giáp biên giới Đường Mòn Quanh Co
        drawWoodsPath([
          { x: 1460, y: 810, r: 19 },
          { x: 1510, y: 795, r: 17 },
          { x: 1555, y: 780, r: 16 }
        ]);

        // C4-12-20: Nhánh rẽ phụ uốn lượn xuống Bãi Liễu Cổ Thụ Bí Ẩn Phía Nam (1270, 740 -> 1260, 920)
        drawWoodsPath([
          { x: 1270, y: 740, r: 21 },
          { x: 1265, y: 820, r: 18 },
          { x: 1260, y: 910, r: 22 }
        ]);

        // V152-04: Tuyến đường mòn huyết mạch nối thẳng Trạm Lửa Sir Vaelen / Bãi Trại Thợ Săn xuống Xưởng Chuông Bỏ Hoang (sub_bell_workshop)
        drawWoodsPath([
          { x: 1330, y: 730, r: 24 },
          { x: 1360, y: 760, r: 24 },
          { x: 1360, y: 840, r: 24 },
          { x: 1360, y: 920, r: 24 },
          { x: 1360, y: 980, r: 26 },
          { x: 1360, y: 1040, r: 28 }
        ]);
        // Nhánh nối từ Bãi Liễu sang lối vào Xưởng Chuông
        drawWoodsPath([
          { x: 1260, y: 910, r: 22 },
          { x: 1300, y: 960, r: 22 },
          { x: 1360, y: 980, r: 24 }
        ]);

        // 3. Con suối nhỏ / lạch nước rừng ven phía Đông (wx: 1445..1480, wy: 780..960)
        // Fix M3: reset fillStyle per scanline so water banks stay deep slate-blue without zebra striping
        const brookLX = toLX(1460);
        for (let by = toLY(780); by < toLY(960); by += 4) {
          const wobble = Math.sin(by * 0.08) * 7;
          ctx.fillStyle = '#15222c';
          ctx.fillRect(Math.round(brookLX + wobble - 9), by, 18, 4);
          ctx.fillStyle = '#1f3542';
          ctx.fillRect(Math.round(brookLX + wobble - 5), by + 1, 10, 3);
          ctx.fillStyle = '#2d4a5d';
          ctx.fillRect(Math.round(brookLX + wobble - 2), by + 1, 4, 2);
          if ((by & 7) === 0) {
            ctx.fillStyle = '#364137';
            ctx.fillRect(Math.round(brookLX + wobble + (nextRand() > 0.5 ? -10 : 8)), by, 3, 2);
          }
        }

        // Bờ đá cuội và đá bước qua suối (Stepping Stones) tại wy ~ 845
        for (let si = 0; si < 3; si++) {
          const sx = brookLX - 6 + si * 5;
          const sy = toLY(840 + si * 8);
          ctx.fillStyle = '#485250';
          ctx.fillRect(sx, sy, 8, 6);
          ctx.fillStyle = '#6f7a78';
          ctx.fillRect(sx + 1, sy + 1, 6, 3);
        }

        canvasTex.refresh();
      }
    }

    const groundImg = this.scene.add.image(bounds.x, bounds.y, texKey);
    groundImg.setOrigin(0, 0);
    groundImg.setDepth(DEPTH_GROUND_BASE);
  }

  private renderOuterWoodsBrook(bounds: ZoneData['bounds']): void {
    // M4: Tạo lớp ánh nước suối chuyển động nhẹ nhàng (2 pixel frames luân phiên, ZERO per-frame draw)
    const shimmerAKey = 'ow_brook_shimmer_a_v1';
    const shimmerBKey = 'ow_brook_shimmer_b_v1';
    if (!this.scene.textures.exists(shimmerAKey)) {
      for (const [key, phase] of [[shimmerAKey, 0], [shimmerBKey, 1]] as const) {
        const sTex = this.scene.textures.createCanvas(key, 44, 184);
        if (sTex) {
          const sCtx = sTex.getContext();
          sCtx.imageSmoothingEnabled = false;
          for (let by = 4; by < 176; by += 10) {
            const worldBy = by + (780 - bounds.y);
            const wobble = Math.sin(worldBy * 0.08) * 7;
            const cx = Math.round(22 + wobble);
            const dx = phase === 0 ? ((by / 10) % 2 === 0 ? -2 : 1) : ((by / 10) % 2 === 0 ? 1 : -2);
            sCtx.fillStyle = (phase + Math.floor(by / 10)) % 2 === 0 ? 'rgba(138, 196, 222, 0.52)' : 'rgba(92, 152, 182, 0.34)';
            sCtx.fillRect(cx + dx, by, 4, 1);
            sCtx.fillRect(cx + dx - 1, by + 4, 2, 1);
          }
          sTex.refresh();
        }
      }
    }
    const brookShimmer = this.scene.add.image(1460, 780, shimmerAKey);
    brookShimmer.setOrigin(0.5, 0);
    brookShimmer.setDepth(DEPTH_GROUND_WATER + 2);
    this.registerCullable(brookShimmer, 1460, 870, 120);
    if (this.scene.time) {
      let frameA = true;
      this.scene.time.addEvent({
        delay: 420,
        loop: true,
        callback: () => {
          if (!brookShimmer.scene || !brookShimmer.active || !brookShimmer.visible) return;
          frameA = !frameA;
          brookShimmer.setTexture(frameA ? shimmerAKey : shimmerBKey);
        }
      });
    }
  }

  /**
   * C4-12-12: Dựng bề mặt địa hình, nền rừng sậm màu và mạng lưới đường mòn đất uốn lượn tự nhiên
   * cho Đường Mòn Quanh Co (The Crooked Path) trên 1 CanvasTexture duy nhất (crooked_path_ground_baked_v12).
   * Khớp nối chuẩn xác 100% với Cổng Đông Bellhollow tại (1600, 282) và Đầm Lầy Tĩnh Lặng tại (2880, 300).
   */
  private renderCrookedPathTerrain(bounds: { x: number; y: number; width: number; height: number }): void {
    const texKey = 'crooked_path_ground_baked_v14';
    if (!this.scene.textures.exists(texKey)) {
      const W = bounds.width;  // 1280
      const H = bounds.height; // 640
      const ox = bounds.x;     // 1600
      const oy = bounds.y;     // 0

      const canvasTex = this.scene.textures.createCanvas(texKey, W, H);
      if (canvasTex) {
        const ctx = canvasTex.getContext();
        ctx.imageSmoothingEnabled = false;

        let seed = 716253;
        const nextRand = () => {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          return seed / 4294967296;
        };

        const toLX = (wx: number) => Math.round(wx - ox);
        const toLY = (wy: number) => Math.round(wy - oy);

        // 1. NỀN RỪNG SẬM MÀU CÓ CHIỀU SÂU
        ctx.fillStyle = '#22321e';
        ctx.fillRect(0, 0, W, H);

        const grassImg = this.scene.textures.get(TILE_FOREST_GRASS).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
        if (grassImg && grassImg.width > 0) {
          ctx.save();
          ctx.globalAlpha = 0.22;
          for (let gy = 0; gy < H; gy += 32) {
            for (let gx = 0; gx < W; gx += 32) {
              ctx.drawImage(grassImg, gx, gy, 32, 32);
            }
          }
          ctx.restore();
        }

        // Bóng rừng phía Bắc (wy < 140) và phía Nam (wy > 480)
        const northShade = ctx.createLinearGradient(0, 0, 0, 140);
        northShade.addColorStop(0, 'rgba(10, 16, 12, 0.90)');
        northShade.addColorStop(0.7, 'rgba(14, 22, 16, 0.45)');
        northShade.addColorStop(1, 'rgba(14, 22, 16, 0)');
        ctx.fillStyle = northShade;
        ctx.fillRect(0, 0, W, 140);

        const southShade = ctx.createLinearGradient(0, H - 140, 0, H);
        southShade.addColorStop(0, 'rgba(14, 22, 16, 0)');
        southShade.addColorStop(0.3, 'rgba(14, 22, 16, 0.45)');
        southShade.addColorStop(1, 'rgba(10, 16, 12, 0.90)');
        ctx.fillStyle = southShade;
        ctx.fillRect(0, H - 140, W, 140);

        // Thảm rêu, lá kim rụng và bụi đất rừng hữu cơ
        const forestPalette = ['#1d2919', '#273822', '#2f4429', '#3b5433', '#433120'];
        for (let i = 0; i < 1800; i++) {
          const lx = Math.floor(nextRand() * W);
          const ly = Math.floor(nextRand() * H);
          const pw = 3 + Math.floor(nextRand() * 10);
          const ph = 3 + Math.floor(nextRand() * 6);
          ctx.fillStyle = forestPalette[Math.floor(nextRand() * forestPalette.length)];
          ctx.fillRect(lx, ly, pw, ph);
        }

        // C4-13-20: Hòa sắc chuyển tiếp tự nhiên rộng 200px (2680..2880) giữa Đường Mòn Quanh Co và Đầm Lầy Tĩnh Lặng
        // Xóa bỏ hoàn toàn vạch cắt dọc thô sơ "hai thế cực" giữa nền cỏ và nền bùn đầm lầy tại x = 2880
        const eastMireTransition = ctx.createLinearGradient(toLX(2680), 0, toLX(2880), 0);
        eastMireTransition.addColorStop(0, 'rgba(28, 40, 34, 0)');
        eastMireTransition.addColorStop(0.35, 'rgba(28, 40, 34, 0.45)');
        eastMireTransition.addColorStop(0.7, 'rgba(24, 36, 30, 0.78)');
        eastMireTransition.addColorStop(1, 'rgba(28, 40, 34, 0.98)');
        ctx.fillStyle = eastMireTransition;
        ctx.fillRect(toLX(2680), 0, toLX(2880) - toLX(2680), H);

        // 2. HÀM VẼ ĐƯỜNG MÒN ĐẤT RỪNG UỐN LƯỢN TỰ NHIÊN
        const drawTrail = (points: Array<{ x: number; y: number; r: number }>, withStones: boolean = false) => {
          const samples: Array<{ lx: number; ly: number; r: number }> = [];
          for (let i = 0; i < points.length - 1; i++) {
            const p0 = points[i];
            const p1 = points[i + 1];
            const dist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
            const steps = Math.max(1, Math.ceil(dist / 2));
            for (let s = 0; s <= steps; s++) {
              const t = s / steps;
              const wx = p0.x + (p1.x - p0.x) * t;
              const wy = p0.y + (p1.y - p0.y) * t;
              const wr = p0.r + (p1.r - p0.r) * t;
              const wobble = Math.sin(wx * 0.05 + wy * 0.04) * 2.5;
              samples.push({
                lx: toLX(wx),
                ly: toLY(wy + wobble),
                r: Math.round(wr)
              });
            }
          }

          // Lớp 1: Viền đất ẩm & cỏ dập (Outer transition)
          ctx.fillStyle = '#343825';
          for (const sp of samples) {
            const rOut = sp.r + 6;
            ctx.fillRect(sp.lx - rOut, sp.ly - Math.round(rOut * 0.82), rOut * 2, Math.round(rOut * 1.64));
          }

          // Lớp 2: Bờ đất nâu sẫm
          ctx.fillStyle = '#4a3827';
          for (const sp of samples) {
            const rMid = sp.r + 3;
            ctx.fillRect(sp.lx - rMid, sp.ly - Math.round(rMid * 0.82), rMid * 2, Math.round(rMid * 1.64));
          }

          // Lớp 3: Lòng đường đất rừng ấm
          ctx.fillStyle = '#654c35';
          for (const sp of samples) {
            ctx.fillRect(sp.lx - sp.r, sp.ly - Math.round(sp.r * 0.8), sp.r * 2, Math.round(sp.r * 1.6));
          }

          // Lớp 4: Vệt đất mòn sáng
          ctx.fillStyle = '#775a3e';
          for (let i = 0; i < samples.length; i += 2) {
            const sp = samples[i];
            const rIn = Math.max(4, Math.round(sp.r * 0.52));
            ctx.fillRect(sp.lx - rIn, sp.ly - Math.round(rIn * 0.75), rIn * 2, Math.round(rIn * 1.5));
          }

          // C4-13-20: Hòa sắc lòng đường tiếp giáp Silent Mire (x: 2760..2880)
          // chuyển tiếp mượt mà từ đất rừng ấm sang gờ đất đầm lầy nâu rêu (#413a2c và #564d3b)
          for (const sp of samples) {
            if (sp.lx >= toLX(2760)) {
              const blendRatio = (sp.lx - toLX(2760)) / (toLX(2880) - toLX(2760));
              ctx.save();
              ctx.globalAlpha = Math.min(1.0, blendRatio * 0.95);
              ctx.fillStyle = '#413a2c';
              ctx.fillRect(sp.lx - sp.r, sp.ly - Math.round(sp.r * 0.78), sp.r * 2, Math.round(sp.r * 1.56));
              ctx.fillStyle = '#564d3b';
              const rIn = Math.max(4, Math.round(sp.r * 0.5));
              ctx.fillRect(sp.lx - rIn, sp.ly - Math.round(rIn * 0.75), rIn * 2, Math.round(rIn * 1.5));
              ctx.restore();
            }
          }

          // Lớp 5: Sỏi rừng và vết rễ cây gồ ghề
          for (let i = 0; i < samples.length; i += 3) {
            const sp = samples[i];
            for (let k = 0; k < 2; k++) {
              const ang = nextRand() * Math.PI * 2;
              const rad = nextRand() * (sp.r + 3);
              const px = Math.round(sp.lx + Math.cos(ang) * rad);
              const py = Math.round(sp.ly + Math.sin(ang) * rad * 0.8);
              ctx.fillStyle = nextRand() > 0.5 ? '#3a2b1c' : '#887256';
              ctx.fillRect(px, py, 2 + Math.floor(nextRand() * 2), 2);
            }
          }

          if (withStones) {
            for (let i = 10; i < samples.length - 10; i += 16) {
              const sp = samples[i];
              const oxStone = Math.round((nextRand() - 0.5) * 6);
              const oyStone = Math.round((nextRand() - 0.5) * 4);
              ctx.fillStyle = '#494f54';
              ctx.fillRect(sp.lx + oxStone - 5, sp.ly + oyStone - 3, 10, 6);
              ctx.fillStyle = '#6c747a';
              ctx.fillRect(sp.lx + oxStone - 4, sp.ly + oyStone - 2, 8, 4);
            }
          }
        };

        // Hàm vẽ bãi đất trống hữu cơ quanh hốc cây / tảng đá (pixel-art stippled clearing)
        const drawClearing = (wx: number, wy: number, rx: number, ry: number) => {
          const cx = toLX(wx);
          const cy = toLY(wy);
          ctx.fillStyle = '#343825';
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx + 5, ry + 3, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#4a3827';
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx + 2, ry + 1, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#5e4731';
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
          ctx.fill();
          // Rải sỏi, cỏ dại & đất ẩm để hòa vào nền pixel-art thay vì khối bầu dục trơn
          for (let i = 0; i < 42; i++) {
            const ang = nextRand() * Math.PI * 2;
            const distRatio = 0.25 + nextRand() * 0.85;
            const gx = Math.round(cx + Math.cos(ang) * rx * distRatio);
            const gy = Math.round(cy + Math.sin(ang) * ry * distRatio);
            ctx.fillStyle = i % 3 === 0 ? '#2b3a24' : i % 2 === 0 ? '#3b2c1d' : '#786248';
            ctx.fillRect(gx, gy, 2 + (i % 3), 2);
          }
        };

        // Bãi đất quanh các điểm mốc
        drawClearing(1900, 180, 34, 24); // Thân cây rỗng 1
        drawClearing(2129, 306, 40, 24); // Khối Đá Canh Gác Cổ Đại (căn đúng tâm sentinel)
        drawClearing(2350, 420, 34, 24); // Thân cây rỗng 2
        drawClearing(1750, 278, 30, 20); // Mép Tây Cầu Sập Chặn Lối Thẳng (V14-P8-13)
        drawClearing(2060, 170, 32, 20); // Ngã Rẽ Biển Chỉ Đường Tuyến Vòng (V14-P8-13)
        drawClearing(2740, 390, 36, 22); // Đầu Cầu Gỗ Phụ Xuyên Sương (V14-P8-13)

        // 3.1. V152-03: Tuyến đường mòn từ Cổng Đông (1600, 282) trải dài thông suốt, phẳng mượt liền mạch (#18)
        drawTrail([
          { x: 1600, y: 282, r: 22 }, // Khớp 100% Cổng Đông Bellhollow
          { x: 1680, y: 280, r: 22 },
          { x: 1760, y: 280, r: 22 },
          { x: 1860, y: 280, r: 22 },
          { x: 1980, y: 280, r: 21 }  // Nối thông suốt vào trục đường chính của rừng!
        ], true);

        // 3.2. V14-P8-13 Chặng 2: Tuyến đường vòng uốn lượn từ nhánh Outer Woods (1610, 500)
        // qua ngã ba tiền tuyến, vòng lên phía Bắc sát bìa Rừng Sâu và Xưởng Chuông Bỏ Hoang
        drawTrail([
          { x: 1610, y: 500, r: 22 }, // Khớp hoàn hảo vạch chuyển vùng Outer Woods
          { x: 1660, y: 440, r: 21 },
          { x: 1750, y: 410, r: 20 },
          { x: 1860, y: 360, r: 20 },
          { x: 1980, y: 280, r: 21 },
          { x: 2060, y: 200, r: 22 }, // Ngã rẽ Biển Chỉ Đường & bìa Rừng Sâu
          { x: 2140, y: 150, r: 21 },
          { x: 2280, y: 150, r: 22 }  // Bìa rừng phía Bắc
        ], true);

        // 3.3. V14-P8-13 Chặng 3: Từ nhánh Bắc vòng ngược xuống phía Nam qua Cây Cầu Gỗ Phụ Xuyên Sương (2740, 390) sang Silent Mire
        drawTrail([
          { x: 2280, y: 150, r: 22 },
          { x: 2420, y: 220, r: 21 },
          { x: 2540, y: 300, r: 21 },
          { x: 2660, y: 365, r: 20 },
          { x: 2740, y: 390, r: 21 }, // Bắc qua Cầu Gỗ Phụ Xuyên Sương
          { x: 2880, y: 380, r: 20 }  // Kết nối sang Đầm Lầy Tĩnh Lặng
        ], true);

        // 3.4. Nhánh rẽ phía Bắc lên Rừng Sâu (Deep Forest Branch)
        drawTrail([
          { x: 2060, y: 200, r: 20 },
          { x: 2085, y: 95, r: 17 },
          { x: 2100, y: 35, r: 18 }   // Tới biển cảnh báo Rừng Sâu (2100, 35)
        ], false);

        // Bãi đất quanh các điểm mốc mới
        drawClearing(1680, 320, 36, 24); // Ngã Ba Rừng Biên Giới
        drawClearing(2650, 260, 30, 20); // Bọc hành trang cũ

        canvasTex.refresh();
      }
    }

    const groundImg = this.scene.add.image(bounds.x, bounds.y, texKey);
    groundImg.setOrigin(0, 0);
    groundImg.setDepth(DEPTH_GROUND_BASE);
  }

  /**
   * C4-12-22: Dựng bề mặt địa hình phân khu Rừng Sâu (Deep Forest) trên 1 CanvasTexture duy nhất (deep_forest_ground_baked_v12).
   * Không gian nguyên sinh rậm rạp, thâm u hơn hẳn Outer Woods, với các bãi rừng tối, bãi nấm phát quang,
   * cây đại thụ đổ bắc ngang và đường mòn nối tiếp từ Đường Mòn Quanh Co (x: 2000..2160, y: 0) dẫn tới ngưỡng cửa Đầm Lầy Cổ Ngữ (x: 2840, y: -260).
   */
  private renderDeepForestTerrain(bounds: { x: number; y: number; width: number; height: number }): void {
    const texKey = 'deep_forest_ground_baked_v12';
    if (!this.scene.textures.exists(texKey)) {
      const W = bounds.width;  // 1280
      const H = bounds.height; // 640
      const ox = bounds.x;     // 1600
      const oy = bounds.y;     // -640

      const canvasTex = this.scene.textures.createCanvas(texKey, W, H);
      if (canvasTex) {
        const ctx = canvasTex.getContext();
        ctx.imageSmoothingEnabled = false;

        let seed = 482917;
        const nextRand = () => {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          return seed / 4294967296;
        };

        const toLX = (wx: number) => Math.round(wx - ox);
        const toLY = (wy: number) => Math.round(wy - oy);

        // 1. NỀN RỪNG NGUYÊN SINH TỐI TĂM THÂM U
        ctx.fillStyle = '#101813';
        ctx.fillRect(0, 0, W, H);

        const grassImg = this.scene.textures.get(TILE_FOREST_GRASS).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
        if (grassImg && grassImg.width > 0) {
          ctx.save();
          ctx.globalAlpha = 0.15;
          for (let gy = 0; gy < H; gy += 32) {
            for (let gx = 0; gx < W; gx += 32) {
              ctx.drawImage(grassImg, gx, gy, 32, 32);
            }
          }
          ctx.restore();
        }

        // Tán rừng rậm tối đặc phía Bắc (wy < -520 -> ly < 120) và hai bên mép rừng
        const northCanopy = ctx.createLinearGradient(0, 0, 0, 160);
        northCanopy.addColorStop(0, 'rgba(6, 10, 8, 0.94)');
        northCanopy.addColorStop(0.6, 'rgba(10, 16, 12, 0.55)');
        northCanopy.addColorStop(1, 'rgba(10, 16, 12, 0)');
        ctx.fillStyle = northCanopy;
        ctx.fillRect(0, 0, W, 160);

        const westCanopy = ctx.createLinearGradient(0, 0, 120, 0);
        westCanopy.addColorStop(0, 'rgba(6, 10, 8, 0.88)');
        westCanopy.addColorStop(1, 'rgba(6, 10, 8, 0)');
        ctx.fillStyle = westCanopy;
        ctx.fillRect(0, 0, 120, H);

        const eastCanopy = ctx.createLinearGradient(W - 120, 0, W, 0);
        eastCanopy.addColorStop(0, 'rgba(6, 10, 8, 0)');
        eastCanopy.addColorStop(1, 'rgba(6, 10, 8, 0.88)');
        ctx.fillStyle = eastCanopy;
        ctx.fillRect(W - 120, 0, 120, H);

        // Mảng thảm rêu ẩm ướt và đốm lá kim mục nát
        const deepForestPalette = ['#0c140f', '#142118', '#1a2b1f', '#223627', '#2b1e15'];
        for (let i = 0; i < 2200; i++) {
          const lx = Math.floor(nextRand() * W);
          const ly = Math.floor(nextRand() * H);
          const sz = 2 + Math.floor(nextRand() * 5);
          ctx.fillStyle = deepForestPalette[Math.floor(nextRand() * deepForestPalette.length)];
          ctx.globalAlpha = 0.45 + nextRand() * 0.4;
          ctx.fillRect(lx, ly, sz, sz);
        }

        // Mảng rêu phát quang lam lục quanh Khoảng Rừng Nấm (wx ~ 1780, wy ~ -220 -> lx ~ 180, ly ~ 420)
        ctx.save();
        for (let i = 0; i < 300; i++) {
          const angle = nextRand() * Math.PI * 2;
          const r = nextRand() * 65;
          const lx = 180 + Math.cos(angle) * r;
          const ly = 420 + Math.sin(angle) * r;
          ctx.fillStyle = nextRand() > 0.4 ? '#164336' : '#1f604e';
          ctx.globalAlpha = 0.35 + nextRand() * 0.35;
          ctx.fillRect(Math.round(lx), Math.round(ly), 2 + Math.floor(nextRand() * 3), 2 + Math.floor(nextRand() * 3));
        }
        ctx.restore();

        // 2. CÁC KHOẢNG ĐẤT RỪNG THƯA (CLEARINGS)
        const drawClearing = (wx: number, wy: number, rx: number, ry: number, isBioluminescent: boolean = false) => {
          const cx = toLX(wx);
          const cy = toLY(wy);
          ctx.save();
          const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
          if (isBioluminescent) {
            g.addColorStop(0, '#1d3e33');
            g.addColorStop(0.55, '#162e26');
            g.addColorStop(0.85, '#11221c');
            g.addColorStop(1, 'rgba(16, 24, 19, 0)');
          } else {
            g.addColorStop(0, '#38281a');
            g.addColorStop(0.5, '#2a1e14');
            g.addColorStop(0.8, '#1e1610');
            g.addColorStop(1, 'rgba(16, 24, 19, 0)');
          }
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        };

        // 2.1. Bãi cửa rừng phía Nam (nối với Crooked Path)
        drawClearing(2080, -60, 48, 32);
        // 2.2. Khoảng Rừng Nấm Phát Quang phía Tây
        drawClearing(1780, -220, 60, 44, true);
        // 2.3. Khoảng Rừng Cây Cổ Thụ Đổ Trung Tâm
        drawClearing(2140, -320, 68, 48);
        // 2.4. Khoảng Đá Ổ Kẻ Lắng Nghe phía Bắc
        drawClearing(2380, -480, 56, 40);
        // 2.5. Bãi ngưỡng cửa Đầm Lầy phía Đông
        drawClearing(2720, -280, 52, 36);

        // 3. MẠNG LƯỚI ĐƯỜNG MÒN ĐẤT NÉN TỰ NHIÊN RỪNG SÂU (Hài hòa hữu cơ, không tạo vệt hình ống giả cành cây)
        const drawTrail = (points: { x: number; y: number; r: number }[]) => {
          const samples: Array<{ lx: number; ly: number; r: number }> = [];
          for (let p = 0; p < points.length - 1; p++) {
            const p0 = points[p];
            const p1 = points[p + 1];
            const dx = p1.x - p0.x;
            const dy = p1.y - p0.y;
            const dist = Math.hypot(dx, dy);
            const steps = Math.max(1, Math.ceil(dist / 2));

            for (let s = 0; s <= steps; s++) {
              const t = s / steps;
              const wx = p0.x + dx * t;
              const wy = p0.y + dy * t;
              const wr = p0.r + (p1.r - p0.r) * t;
              const wobble = Math.sin(wx * 0.04 + wy * 0.05) * 1.8;
              samples.push({
                lx: toLX(wx),
                ly: toLY(wy + wobble),
                r: Math.round(wr)
              });
            }
          }

          // Lớp 1: Viền thảm cỏ rêu dập & đất ẩm ven lối mòn
          ctx.save();
          ctx.fillStyle = '#152219';
          ctx.globalAlpha = 0.50;
          for (const sp of samples) {
            const rOut = sp.r + 4;
            ctx.fillRect(sp.lx - rOut, sp.ly - Math.round(rOut * 0.78), rOut * 2, Math.round(rOut * 1.56));
          }

          // Lớp 2: Lòng đường đất mùn rừng sẫm màu
          ctx.fillStyle = '#221a14';
          ctx.globalAlpha = 0.78;
          for (const sp of samples) {
            const rMid = sp.r + 2;
            ctx.fillRect(sp.lx - rMid, sp.ly - Math.round(rMid * 0.75), rMid * 2, Math.round(rMid * 1.50));
          }

          // Lớp 3: Vệt đất nén tự nhiên của lối mòn
          ctx.fillStyle = '#2e2218';
          ctx.globalAlpha = 0.85;
          for (const sp of samples) {
            ctx.fillRect(sp.lx - sp.r, sp.ly - Math.round(sp.r * 0.72), sp.r * 2, Math.round(sp.r * 1.44));
          }

          // Lớp 4: Tim đường mòn nhẹ nhàng
          ctx.fillStyle = '#3a2c1f';
          ctx.globalAlpha = 0.65;
          for (let i = 0; i < samples.length; i += 2) {
            const sp = samples[i];
            const rIn = Math.max(3, Math.round(sp.r * 0.48));
            ctx.fillRect(sp.lx - rIn, sp.ly - Math.round(rIn * 0.68), rIn * 2, Math.round(rIn * 1.36));
          }

          // Lớp 5: Đốm mùn lá kim và sỏi đen rừng sâu tự nhiên
          for (let i = 0; i < samples.length; i += 3) {
            const sp = samples[i];
            for (let k = 0; k < 2; k++) {
              const ang = nextRand() * Math.PI * 2;
              const rad = nextRand() * (sp.r + 2);
              const px = Math.round(sp.lx + Math.cos(ang) * rad);
              const py = Math.round(sp.ly + Math.sin(ang) * rad * 0.7);
              ctx.fillStyle = nextRand() > 0.4 ? '#18261d' : '#453526';
              ctx.globalAlpha = 0.60;
              ctx.fillRect(px, py, 2, 2);
            }
          }
          ctx.restore();
        };

        // Tuyến chính từ Lối Nam (2080, 0) nối lên Trung Tâm (2140, -320)
        drawTrail([
          { x: 2080, y: 0, r: 12 },     // Khớp tuyệt đối với Cổng Bắc Đường Mòn Quanh Co
          { x: 2075, y: -80, r: 12 },
          { x: 2085, y: -160, r: 13 },
          { x: 2110, y: -240, r: 13 },
          { x: 2140, y: -320, r: 14 }   // Khoảng Rừng Cây Cổ Thụ Đổ Trung Tâm
        ]);

        // Nhánh rẽ sang Khoảng Rừng Nấm Phát Quang phía Tây
        drawTrail([
          { x: 2085, y: -160, r: 12 },
          { x: 2010, y: -180, r: 11 },
          { x: 1910, y: -195, r: 12 },
          { x: 1840, y: -210, r: 12 },
          { x: 1780, y: -220, r: 13 }
        ]);

        // Nhánh rẽ từ Trung Tâm uốn lên Ổ Kẻ Lắng Nghe phía Bắc
        drawTrail([
          { x: 2140, y: -320, r: 13 },
          { x: 2210, y: -380, r: 12 },
          { x: 2280, y: -430, r: 11 },
          { x: 2340, y: -465, r: 10 },
          { x: 2380, y: -480, r: 10 }
        ]);

        // Nhánh rẽ từ Trung Tâm sang Ngưỡng Cửa Đầm Lầy phía Đông
        drawTrail([
          { x: 2140, y: -320, r: 13 },
          { x: 2280, y: -310, r: 12 },
          { x: 2420, y: -300, r: 12 },
          { x: 2560, y: -290, r: 11 },
          { x: 2700, y: -280, r: 11 },
          { x: 2840, y: -260, r: 11 }   // Hướng tới Cổng ranh giới Đầm Lầy Silent Mire
        ]);

        canvasTex.refresh();
      }
    }

    const groundImg = this.scene.add.image(bounds.x, bounds.y, texKey);
    groundImg.setOrigin(0, 0);
    groundImg.setDepth(DEPTH_GROUND_BASE);
  }

  /**
   * C4-12-12: Dựng bề mặt địa hình đầm lầy, vũng bùn nước đen kịt, lối đi gờ đất nổi và cầu ván gỗ mục
   * cho Đầm Lầy Tĩnh Lặng (Silent Mire) trên 1 CanvasTexture duy nhất (silent_mire_ground_baked_v12).
   * Khớp nối chuẩn xác 100% với Đường Mòn Quanh Co tại (2880, 300) và Miếu Chuông tại (4000, 280).
   */
  private renderSilentMireTerrain(bounds: { x: number; y: number; width: number; height: number }): void {
    const texKey = 'silent_mire_ground_baked_v12';
    if (!this.scene.textures.exists(texKey)) {
      const W = bounds.width;  // 1120
      const H = bounds.height; // 640
      const ox = bounds.x;     // 2880
      const oy = bounds.y;     // 100

      const canvasTex = this.scene.textures.createCanvas(texKey, W, H);
      if (canvasTex) {
        const ctx = canvasTex.getContext();
        ctx.imageSmoothingEnabled = false;

        let seed = 543219;
        const nextRand = () => {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          return seed / 4294967296;
        };

        const toLX = (wx: number) => Math.round(wx - ox);
        const toLY = (wy: number) => Math.round(wy - oy);

        // 1. NỀN BÙN ĐẦM LẦY & VŨNG NƯỚC ĐEN KỊT HUYỀN BÍ
        ctx.fillStyle = '#1c2822';
        ctx.fillRect(0, 0, W, H);

        const swampImg = this.scene.textures.get(TILE_SWAMP_MUD).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
        if (swampImg && swampImg.width > 0) {
          ctx.save();
          ctx.globalAlpha = 0.28;
          for (let gy = 0; gy < H; gy += 32) {
            for (let gx = 0; gx < W; gx += 32) {
              ctx.drawImage(swampImg, gx, gy, 32, 32);
            }
          }
          ctx.restore();
        }

        // Vùng nước trũng sẫm màu đầm lầy
        const swampGrad = ctx.createRadialGradient(toLX(3400), toLY(300), 80, toLX(3400), toLY(300), 520);
        swampGrad.addColorStop(0, 'rgba(26, 44, 34, 0.45)');
        swampGrad.addColorStop(0.6, 'rgba(18, 30, 24, 0.65)');
        swampGrad.addColorStop(1, 'rgba(10, 18, 14, 0.90)');
        ctx.fillStyle = swampGrad;
        ctx.fillRect(0, 0, W, H);

        // Thảm rêu nước, bèo tây và bùn lầy rải rác
        const mirePalette = ['#15241b', '#1f3427', '#2a4435', '#334f3e', '#232b21'];
        for (let i = 0; i < 1600; i++) {
          const lx = Math.floor(nextRand() * W);
          const ly = Math.floor(nextRand() * H);
          const pw = 4 + Math.floor(nextRand() * 10);
          const ph = 3 + Math.floor(nextRand() * 6);
          ctx.fillStyle = mirePalette[Math.floor(nextRand() * mirePalette.length)];
          ctx.fillRect(lx, ly, pw, ph);
        }

        // C4-13-20: Hòa sắc chuyển tiếp tự nhiên rộng 200px (2880..3080) từ Đường Mòn Quanh Co sang Đầm Lầy Tĩnh Lặng
        const westForestTransition = ctx.createLinearGradient(0, 0, toLX(3080), 0);
        westForestTransition.addColorStop(0, 'rgba(28, 40, 34, 0.98)');
        westForestTransition.addColorStop(0.3, 'rgba(28, 40, 34, 0.70)');
        westForestTransition.addColorStop(0.7, 'rgba(28, 40, 34, 0.35)');
        westForestTransition.addColorStop(1, 'rgba(28, 40, 34, 0)');
        ctx.fillStyle = westForestTransition;
        ctx.fillRect(0, 0, toLX(3080), H);

        // 2. VẼ BỜ ĐẤT NỔI & CẦU VÁN GỖ MỤC (BOARDWALK)
        const drawMireTrail = (points: Array<{ x: number; y: number; r: number }>, isBoardwalk: boolean = false) => {
          const samples: Array<{ lx: number; ly: number; r: number }> = [];
          for (let i = 0; i < points.length - 1; i++) {
            const p0 = points[i];
            const p1 = points[i + 1];
            const dist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
            const steps = Math.max(1, Math.ceil(dist / 2));
            for (let s = 0; s <= steps; s++) {
              const t = s / steps;
              const wx = p0.x + (p1.x - p0.x) * t;
              const wy = p0.y + (p1.y - p0.y) * t;
              const wr = p0.r + (p1.r - p0.r) * t;
              const wobble = Math.sin(wx * 0.05 + wy * 0.04) * 2.0;
              samples.push({
                lx: toLX(wx),
                ly: toLY(wy + wobble),
                r: Math.round(wr)
              });
            }
          }

          // Lớp bờ bùn sẫm
          ctx.fillStyle = '#222d25';
          for (const sp of samples) {
            const rOut = sp.r + 5;
            ctx.fillRect(sp.lx - rOut, sp.ly - Math.round(rOut * 0.8), rOut * 2, Math.round(rOut * 1.6));
          }

          // Lòng gờ đất nâu rêu nổi trên bùn
          ctx.fillStyle = '#413a2c';
          for (const sp of samples) {
            ctx.fillRect(sp.lx - sp.r, sp.ly - Math.round(sp.r * 0.78), sp.r * 2, Math.round(sp.r * 1.56));
          }

          // Vệt đất nổi nén chặt
          ctx.fillStyle = '#564d3b';
          for (let i = 0; i < samples.length; i += 2) {
            const sp = samples[i];
            const rIn = Math.max(4, Math.round(sp.r * 0.5));
            ctx.fillRect(sp.lx - rIn, sp.ly - Math.round(rIn * 0.75), rIn * 2, Math.round(rIn * 1.5));
          }

          // Nếu là đoạn cầu ván gỗ (Wooden Boardwalk) bắc qua vũng sương lầy
          if (isBoardwalk) {
            for (let i = 4; i < samples.length - 4; i += 8) {
              const sp = samples[i];
              // C4-13-20: Chỉ bắt đầu lát ván gỗ khi đã đi vào sâu trong đầm lầy (sp.lx >= toLX(2940)),
              // để đoạn tiếp giáp (2880..2940) là gờ đất nén nâu rêu liền mạch 100% với Crooked Path
              if (sp.lx < toLX(2940)) continue;
              const bw = sp.r * 2 + 2;
              ctx.fillStyle = '#2c271f'; // Bóng thanh gỗ
              ctx.fillRect(sp.lx - Math.round(bw / 2), sp.ly - 2, bw, 6);
              ctx.fillStyle = '#4a4133'; // Ván gỗ mục
              ctx.fillRect(sp.lx - Math.round(bw / 2) + 1, sp.ly - 3, bw - 2, 5);
              ctx.fillStyle = '#635845'; // Vân sáng ván
              ctx.fillRect(sp.lx - Math.round(bw / 2) + 2, sp.ly - 3, bw - 4, 2);
            }
          }
        };

        // 3. TRẬN ĐỊA ĐÁ CỔ NGỮ (ANCIENT RUNE GROVE DAIS)
        // Khu vực gò đất đá cổ linh thiêng nổi giữa đầm lầy tại (3340..3700, 180..380)
        const daisCX = toLX(3520);
        const daisCY = toLY(290);
        ctx.fillStyle = '#28362b';
        ctx.beginPath();
        ctx.ellipse(daisCX, daisCY, 195, 115, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#3c4c3e';
        ctx.beginPath();
        ctx.ellipse(daisCX, daisCY, 180, 100, 0, 0, Math.PI * 2);
        ctx.fill();

        // Các phiến đá lát cổ hình tròn / elip kết nối 3 cột đá
        for (let a = 0; a < Math.PI * 2; a += 0.28) {
          const rRing = 135;
          const px = daisCX + Math.cos(a) * rRing;
          const py = daisCY + Math.sin(a) * (rRing * 0.55);
          ctx.fillStyle = '#4d555c';
          ctx.fillRect(px - 6, py - 4, 12, 8);
          ctx.fillStyle = '#656e75';
          ctx.fillRect(px - 5, py - 3, 10, 6);
        }

        // Bệ đá quanh từng Cột Đá Cổ Ngữ
        const drawPillarBase = (wx: number, wy: number) => {
          const px = toLX(wx);
          const py = toLY(wy);
          ctx.fillStyle = '#363d42';
          ctx.fillRect(px - 22, py - 14, 44, 28);
          ctx.fillStyle = '#545d63';
          ctx.fillRect(px - 18, py - 11, 36, 22);
          ctx.fillStyle = '#6d777e';
          ctx.fillRect(px - 14, py - 8, 28, 16);
        };
        drawPillarBase(3400, 220); // Cột Trăng Khuyết
        drawPillarBase(3520, 360); // Cột Rễ Rừng
        drawPillarBase(3640, 220); // Cột Con Mắt

        // 4. MẠNG LƯỚI ĐƯỜNG MÒN ĐẦM LẦY KẾT NỐI
        // 4.1. Lối vào phía Tây từ Crooked Path qua vũng nước tới gò đá cổ
        drawMireTrail([
          { x: 2880, y: 300, r: 20 }, // Khớp 100% Crooked Path!
          { x: 2990, y: 310, r: 19 },
          { x: 3110, y: 325, r: 19 }, // Đoạn cầu ván gỗ qua vũng nước
          { x: 3240, y: 295, r: 21 },
          { x: 3350, y: 260, r: 22 }  // Chạm vào bệ đá Trận Địa Cổ Ngữ
        ], true);

        // 4.2. Lối đi nội bộ giữa 3 cột đá trong gò đá cổ
        drawMireTrail([
          { x: 3350, y: 260, r: 18 },
          { x: 3400, y: 225, r: 18 },
          { x: 3520, y: 270, r: 20 },
          { x: 3520, y: 350, r: 18 }
        ], false);
        drawMireTrail([
          { x: 3520, y: 270, r: 20 },
          { x: 3640, y: 225, r: 18 },
          { x: 3680, y: 275, r: 20 }
        ], false);

        // 4.3. Tuyến đường phía Đông từ Trận Địa Cổ Ngữ sang cổng Miếu Chuông
        drawMireTrail([
          { x: 3680, y: 275, r: 20 },
          { x: 3790, y: 305, r: 19 }, // Đoạn ván gỗ thứ hai
          { x: 3900, y: 295, r: 20 },
          { x: 4000, y: 280, r: 20 }  // Khớp 100% cổng Miếu Chuông!
        ], true);

        canvasTex.refresh();
      }
    }

    const groundImg = this.scene.add.image(bounds.x, bounds.y, texKey);
    groundImg.setOrigin(0, 0);
    groundImg.setDepth(DEPTH_GROUND_BASE);
  }

  /**
   * C4-12-24: Dựng bề mặt địa hình Khu Vực Câu Đố Cổ Ngữ (Ancient Rune Puzzle Area)
   * trên 1 CanvasTexture riêng biệt (ancient_rune_puzzle_ground_baked_v12) tại độ sâu depth = -97.
   * Thiết kế một khoảng sân đá cổ kính, các phiến đá lát cổ, vòng tròn nghi thức kết nối 3 cột đá
   * và bệ thờ trung tâm với độ sắc nét pixel-art cao.
   */
  private renderAncientRunePuzzleTerrain(bounds: { x: number; y: number; width: number; height: number }): void {
    const texKey = 'ancient_rune_puzzle_ground_baked_v12';
    if (!this.scene.textures.exists(texKey)) {
      const W = bounds.width;  // 350
      const H = bounds.height; // 280
      const ox = bounds.x;     // 3350
      const oy = bounds.y;     // 150

      const canvasTex = this.scene.textures.createCanvas(texKey, W, H);
      if (canvasTex) {
        const ctx = canvasTex.getContext();
        ctx.imageSmoothingEnabled = false;

        const toLX = (wx: number) => Math.round(wx - ox);
        const toLY = (wy: number) => Math.round(wy - oy);

        ctx.clearRect(0, 0, W, H);

        const cx = toLX(3520);
        const cy = toLY(280);

        // 1. Khoảng sân đá cổ hình elip lớn (Ancient Stone Courtyard)
        ctx.fillStyle = '#1e2824';
        ctx.beginPath();
        ctx.ellipse(cx, cy, 155, 115, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#2b3632';
        ctx.beginPath();
        ctx.ellipse(cx, cy, 145, 105, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#3a4742';
        ctx.beginPath();
        ctx.ellipse(cx, cy, 135, 95, 0, 0, Math.PI * 2);
        ctx.fill();

        // 2. Viền đá phiến cổ bo quanh sân (Outer stone flagstones border)
        for (let a = 0; a < Math.PI * 2; a += 0.18) {
          const rx = 138;
          const ry = 98;
          const px = cx + Math.cos(a) * rx;
          const py = cy + Math.sin(a) * ry;
          ctx.fillStyle = '#26302c';
          ctx.fillRect(px - 5, py - 4, 10, 8);
          ctx.fillStyle = '#485550';
          ctx.fillRect(px - 4, py - 3, 8, 6);
          ctx.fillStyle = '#5c6b65';
          ctx.fillRect(px - 3, py - 2, 6, 4);
        }

        // 3. Vòng tròn nghi thức phù văn cổ (Ritual Arcane Rune Inlay)
        ctx.strokeStyle = '#324a42';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(cx, cy, 110, 75, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = '#4b6e62';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(cx, cy, 108, 73, 0, 0, Math.PI * 2);
        ctx.stroke();

        // Các đường dẫn năng lượng cổ từ tâm (3520, 280) nối tới 3 vị trí Cột Đá
        const drawEnergyChannel = (tx: number, ty: number) => {
          const tlx = toLX(tx);
          const tly = toLY(ty);
          ctx.strokeStyle = '#2b3f37';
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(tlx, tly);
          ctx.stroke();

          ctx.strokeStyle = '#445f54';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(tlx, tly);
          ctx.stroke();

          ctx.strokeStyle = '#688e80';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(tlx, tly);
          ctx.stroke();
        };

        drawEnergyChannel(3400, 220); // Dẫn tới Cột Trăng
        drawEnergyChannel(3520, 360); // Dẫn tới Cột Rễ
        drawEnergyChannel(3640, 220); // Dẫn tới Cột Mắt

        // 4. Các phiến đá lát sân đan xen (Interlocking Flagstones)
        const stonePalette = ['#3e4c46', '#475650', '#50615a', '#34413b'];
        for (let row = -5; row <= 5; row++) {
          for (let col = -7; col <= 7; col++) {
            const sx = cx + col * 18 + (row % 2) * 9;
            const sy = cy + row * 15;
            const distNorm = Math.hypot((sx - cx) / 125, (sy - cy) / 85);
            if (distNorm < 0.92) {
              const pIdx = Math.abs((row * 7 + col * 13) % stonePalette.length);
              ctx.fillStyle = stonePalette[pIdx];
              ctx.fillRect(sx - 7, sy - 5, 14, 10);
              ctx.fillStyle = '#2a3530';
              ctx.strokeRect(sx - 7.5, sy - 5.5, 15, 11);
              if ((row + col) % 3 === 0) {
                ctx.fillStyle = '#22382e';
                ctx.fillRect(sx - 3, sy - 2, 4, 3);
              }
            }
          }
        }

        // 5. Bệ đá móng nâng cao cho 3 Cột Đá Cổ Ngữ
        const drawPillarPedestal = (wx: number, wy: number) => {
          const px = toLX(wx);
          const py = toLY(wy);
          ctx.fillStyle = '#161e1a';
          ctx.beginPath();
          ctx.ellipse(px, py + 6, 26, 14, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#2d3834';
          ctx.fillRect(px - 22, py - 12, 44, 24);
          ctx.fillStyle = '#44524c';
          ctx.fillRect(px - 18, py - 9, 36, 18);
          ctx.fillStyle = '#596b63';
          ctx.fillRect(px - 14, py - 6, 28, 12);
          ctx.fillStyle = '#6f8379';
          ctx.strokeRect(px - 18, py - 9, 36, 18);
        };

        drawPillarPedestal(3400, 220); // Bệ Trăng Khuyết
        drawPillarPedestal(3520, 360); // Bệ Rễ Rừng
        drawPillarPedestal(3640, 220); // Bệ Con Mắt

        // 6. Nền móng Bệ Thờ Trung Tâm (Central Altar Foundation)
        ctx.fillStyle = '#1b2420';
        ctx.beginPath();
        ctx.ellipse(cx, cy + 8, 38, 20, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#32403a';
        ctx.fillRect(cx - 32, cy - 12, 64, 24);
        ctx.fillStyle = '#4b5e56';
        ctx.fillRect(cx - 28, cy - 9, 56, 18);
        ctx.fillStyle = '#657d73';
        ctx.fillRect(cx - 24, cy - 6, 48, 12);

        canvasTex.refresh();
      }
    }

    const groundImg = this.scene.add.image(bounds.x, bounds.y, texKey);
    groundImg.setOrigin(0, 0);
    groundImg.setDepth(DEPTH_GROUND_BASE);
  }

  /**
   * C4-12-12: Dựng bề mặt địa hình sân đá cuội cổ, sàn đá slate và lối đá tiếp cận miếu
   * cho Miếu Chuông Phế Tích (The Broken Bell Shrine) trên 1 CanvasTexture duy nhất (broken_bell_shrine_ground_baked_v12).
   * Khớp nối chuẩn xác 100% với Đầm Lầy Tĩnh Lặng tại (4000, 280).
   */
  private renderBrokenBellShrineTerrain(bounds: { x: number; y: number; width: number; height: number }): void {
    const texKey = 'broken_bell_shrine_ground_baked_v12';
    if (!this.scene.textures.exists(texKey)) {
      const W = bounds.width;  // 960
      const H = bounds.height; // 600
      const ox = bounds.x;     // 4000
      const oy = bounds.y;     // 0

      const canvasTex = this.scene.textures.createCanvas(texKey, W, H);
      if (canvasTex) {
        const ctx = canvasTex.getContext();
        ctx.imageSmoothingEnabled = false;

        let seed = 432198;
        const nextRand = () => {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          return seed / 4294967296;
        };

        const toLX = (wx: number) => Math.round(wx - ox);
        const toLY = (wy: number) => Math.round(wy - oy);

        // 1. NỀN RỪNG XÁM LẠNH RÊU PHONG QUANH MIẾU ĐỔ
        ctx.fillStyle = '#22232b';
        ctx.fillRect(0, 0, W, H);

        const grassImg = this.scene.textures.get(TILE_FOREST_GRASS).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
        if (grassImg && grassImg.width > 0) {
          ctx.save();
          ctx.globalAlpha = 0.20;
          for (let gy = 0; gy < H; gy += 32) {
            for (let gx = 0; gx < W; gx += 32) {
              ctx.drawImage(grassImg, gx, gy, 32, 32);
            }
          }
          ctx.restore();
        }

        // Quầng sáng mờ ảo uy nghiêm tỏa ra từ bàn thờ miếu
        const altarAura = ctx.createRadialGradient(toLX(4500), toLY(250), 40, toLX(4500), toLY(250), 420);
        altarAura.addColorStop(0, 'rgba(68, 72, 88, 0.45)');
        altarAura.addColorStop(0.5, 'rgba(42, 45, 56, 0.35)');
        altarAura.addColorStop(1, 'rgba(18, 19, 24, 0.85)');
        ctx.fillStyle = altarAura;
        ctx.fillRect(0, 0, W, H);

        // Rêu xám lạnh và bụi đá vôi rải rác
        const stonePalette = ['#20222a', '#2c2f3b', '#393d4a', '#474b5a', '#303a35'];
        for (let i = 0; i < 1400; i++) {
          const lx = Math.floor(nextRand() * W);
          const ly = Math.floor(nextRand() * H);
          const pw = 3 + Math.floor(nextRand() * 9);
          const ph = 3 + Math.floor(nextRand() * 5);
          ctx.fillStyle = stonePalette[Math.floor(nextRand() * stonePalette.length)];
          ctx.fillRect(lx, ly, pw, ph);
        }

        // 2. LỐI ĐÁ CỔ DẪN TỪ ĐẦM LẦY VÀO SÂN MIẾU
        const drawShrineApproach = (points: Array<{ x: number; y: number; r: number }>) => {
          const samples: Array<{ lx: number; ly: number; r: number }> = [];
          for (let i = 0; i < points.length - 1; i++) {
            const p0 = points[i];
            const p1 = points[i + 1];
            const dist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
            const steps = Math.max(1, Math.ceil(dist / 2));
            for (let s = 0; s <= steps; s++) {
              const t = s / steps;
              const wx = p0.x + (p1.x - p0.x) * t;
              const wy = p0.y + (p1.y - p0.y) * t;
              const wr = p0.r + (p1.r - p0.r) * t;
              const wobble = Math.sin(wx * 0.04 + wy * 0.05) * 2.0;
              samples.push({
                lx: toLX(wx),
                ly: toLY(wy + wobble),
                r: Math.round(wr)
              });
            }
          }

          // Viền chuyển tiếp đất cỏ rêu
          ctx.fillStyle = '#2f343a';
          for (const sp of samples) {
            const rOut = sp.r + 5;
            ctx.fillRect(sp.lx - rOut, sp.ly - Math.round(rOut * 0.8), rOut * 2, Math.round(rOut * 1.6));
          }

          // Nền đá cổ
          ctx.fillStyle = '#464c54';
          for (const sp of samples) {
            ctx.fillRect(sp.lx - sp.r, sp.ly - Math.round(sp.r * 0.78), sp.r * 2, Math.round(sp.r * 1.56));
          }

          // Đá lát phiến rải rác trên lối vào
          for (let i = 4; i < samples.length - 4; i += 7) {
            const sp = samples[i];
            ctx.fillStyle = '#5c646e';
            ctx.fillRect(sp.lx - 8, sp.ly - 5, 16, 10);
            ctx.fillStyle = '#78828e';
            ctx.fillRect(sp.lx - 6, sp.ly - 4, 12, 8);
          }
        };

        // 3. SÂN ĐÁ CUỘI CỔ / GẠCH ĐÁ MIẾU CHUÔNG (GRAND CEREMONIAL COURTYARD)
        const courtyardCX = toLX(4500);
        const courtyardCY = toLY(260);
        const crx = 240;
        const cry = 130;

        // Viền rêu đất ẩm quanh sân miếu
        ctx.fillStyle = '#2b3137';
        ctx.beginPath();
        ctx.ellipse(courtyardCX, courtyardCY, crx + 10, cry + 8, 0, 0, Math.PI * 2);
        ctx.fill();

        // Nền đá slate xám xanh cổ kính
        ctx.fillStyle = '#3c434b';
        ctx.beginPath();
        ctx.ellipse(courtyardCX, courtyardCY, crx + 4, cry + 4, 0, 0, Math.PI * 2);
        ctx.fill();

        // Mặt sàn lát đá cuội và phiến đá cổ
        const stoneTileImg = this.scene.textures.get(TILE_STONE_FLOOR).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
        if (stoneTileImg && stoneTileImg.width > 0) {
          ctx.save();
          ctx.beginPath();
          ctx.ellipse(courtyardCX, courtyardCY, crx, cry, 0, 0, Math.PI * 2);
          ctx.clip();
          ctx.globalAlpha = 0.45;
          for (let gy = courtyardCY - cry; gy < courtyardCY + cry; gy += 32) {
            for (let gx = courtyardCX - crx; gx < courtyardCX + crx; gx += 32) {
              ctx.drawImage(stoneTileImg, gx, gy, 32, 32);
            }
          }
          ctx.restore();
        }

        // C4-13-19: Xóa bỏ khối chữ nhật màu xám vẽ lót bị lệch, giữ mặt sàn đá cuội phế tích liền mạch và đồng bộ
        // Bậc đá dẫn lên 2 cột đá miếu và bệ thờ ẩn nấp
        const drawStep = (wx: number, wy: number, w: number, h: number) => {
          const px = toLX(wx);
          const py = toLY(wy);
          ctx.fillStyle = '#444c54';
          ctx.fillRect(px - Math.round(w / 2), py - Math.round(h / 2), w, h);
          ctx.fillStyle = '#65707c';
          ctx.fillRect(px - Math.round(w / 2) + 2, py - Math.round(h / 2) + 2, w - 4, h - 4);
        };
        drawStep(4350, 180, 48, 24); // Chân cột miếu trái
        drawStep(4650, 180, 48, 24); // Chân cột miếu phải
        drawStep(4360, 380, 52, 28); // Khu gạch đá ẩn nấp

        // 4. KẾT NỐI LỐI TIẾP CẬN TỪ RANH GIỚI ĐẦM LẦY
        drawShrineApproach([
          { x: 4000, y: 280, r: 20 }, // Khớp 100% ranh giới Silent Mire!
          { x: 4090, y: 275, r: 20 },
          { x: 4190, y: 268, r: 22 },
          { x: 4280, y: 262, r: 24 }  // Hòa vào sân đá cổ miếu chuông!
        ]);

        canvasTex.refresh();
      }
    }

    const groundImg = this.scene.add.image(bounds.x, bounds.y, texKey);
    groundImg.setOrigin(0, 0);
    groundImg.setDepth(DEPTH_GROUND_BASE);
  }

  private renderDecorations(zone: ZoneData): void {
    const { id, bounds } = zone;

    if (id === 'fog_crossing') {
      // C4-13-16 & Q4: Đặt cụm rào chắn sương mù tại rìa Tây thực tế (bounds.x + 28) thay vì chặn giữa đường mới mở rộng
      const westBarrier = zone.interactables.find(item => item.id === 'fog_west_barrier');
      if (westBarrier) this.createWestBarrierLandscape(bounds.x + 28, westBarrier.y);

      // C4-14-B04: Điểm hút 30-60 giây đầu: Mẩu nhật ký rách, gốc mục & đá rêu đơn khối sạch (không dùng lưới đá lặp)
      const journal = zone.interactables.find(item => item.id === 'fog_journal_scrap_1');
      if (journal) this.createTornJournalScrapProp(journal.x, journal.y, journal.id);
      this.placeResurrectedProp(222, 134, 'stump_moss_2', { scale: 1.0, colliderW: 20, colliderH: 10, label: 'Gốc Cây Mục', tint: 0xc2d0be });
      this.placeResurrectedProp(196, 128, 'rock_moss_outcrop_1', { scale: 0.62, colliderW: 22, colliderH: 10, label: 'Đá Phủ Rêu', tint: 0xaab8aa });
      this.placeResurrectedProp(346, 118, 'monolith_rune', { scale: 0.82, colliderW: 16, colliderH: 10, label: 'Bia Đá Cổ', tint: 0x7b8b7f });
      this.createRock(138, 294, 28, 16);
      this.placeResurrectedProp(414, 152, 'bush_moss_3', { scale: 0.78, tint: 0xb8c8b6 });
      this.placeResurrectedProp(390, 278, 'bush_moss_2', { scale: 0.82, tint: 0xb5c4b2 });
      this.createDenseBush(210, 120);
      this.placeGroundDecal(178, 228, SPRITE_DECAL_FERN_CLUSTER_V15, 0.78, 0.85);
      this.placeGroundDecal(292, 146, SPRITE_DECAL_AUTUMN_LEAVES_V15, 0.82, 0.76);
      this.placeGroundDecal(336, 256, SPRITE_DECAL_WILD_GRASS_V15, 0.82, 0.78);
      this.placeGroundDecal(432, 272, SPRITE_DECAL_FERN_CLUSTER_V15, 0.75, 0.80);

      // V15-61 & HW-V16-C02: Lối mòn xuyên sương y=180..255 thông suốt, rìa Bắc-Nam tách Trunk/Canopy
      this.createTree(160, 65, 'Cây Khô Sương Mù');
      this.createTree(300, 310, 'Cây Khô Sương Mù');
      this.placeResurrectedSplitTree(84, 72, 'moss_tall', 0.85, 0xc2d0be, false, false);
      this.placeResurrectedSplitTree(258, 56, 'forest_broad', 0.82, 0xb8c6b6, false, false);
      this.placeResurrectedSplitTree(386, 60, 'moss_slender', 0.86, 0xb4c2b2, false, false);
      this.placeResurrectedSplitTree(130, 344, 'moss_medium', 0.88, 0xb0beb0, false, true);
      this.placeResurrectedSplitTree(424, 342, 'moss_tall', 0.86, 0xacbcae, false, true);
      this.createZoneSignposts(zone, 'fog_sign');
    } else if (id === 'bellhollow') {
      // =========================================================================
      // Trạm gác lùi về phía bắc để chừa trục Cổng Tây.
      this.createWestWatchpost(562, 160);
      this.createZoneSignposts(zone, 'bellhollow_west_sign', 'bellhollow_farm_gate_sign', 'bellhollow_outer_woods_gate_sign');
      this.createVillageLanternPost(514, 183);

      const noticeBoard = zone.interactables.find(item => item.id === 'bellhollow_notice_board');
      if (noticeBoard) this.createAnomalyNoticeBoard(noticeBoard);
      this.createSanctuaryCampHub(zone);
      const well = this.tiledMaps.get(id)?.scenery.find(prop => prop.name === 'village_well');
      if (well) this.createVillageWellShadow(well.x, well.y);
      else this.createVillageWell(730, 375);
      // W20-BUG-002: Dời cột đèn từ giữa lòng đường (780, 250) lên mép Bắc quảng trường (772, 218)
      this.createVillageLanternPost(772, 218);

      // 4. Tháp Chuông Cổ Đại (Bắc Quảng Trường: tâm x=900, chân tháp y=130, đỉnh vươn cao qua tán rừng)
      this.createBellTower(900, 130, 160, 240);

      // 5. Nhà Bà Lão Edda (Đông-Bắc: tâm x=1160, chân móng y=130; Edda đứng hiên 1160, 160)
      this.createBuilding(1160, 130, 160, 144, 0x5a3d28, 0x8a6338, 'Nhà Edda – Người Giữ Chuông');
      this.createChimneySmoke(1114, 0);
      this.createVillagePropCluster(1100, 126, 'firewood');
      this.createVillagePropCluster(1230, 126, 'barrels');

      // 6. Xưởng Rèn & Lò Lửa của Bram (HW-BUG-#5: Di dời sang Đông-Nam mới tâm x=1373, chân móng y=432; Bram đứng tại 1333, 477)
      this.createCraftingWorkshopPavilion(1373, 432);
      const bench = zone.interactables.find(item => item.id === 'village_crafting_bench');
      if (bench) this.createCraftingBench(bench, 40);
      this.createVillagePropCluster(1433, 452, 'firewood');

      // 7. Nhà Thảo Mộc Neris & Vườn Dược Sanctuary (Tây-Nam: tâm x=570, chân móng y=430; Neris đứng tại 570, 460)
      this.createBuilding(570, 430, 152, 136, 0x4a4335, 0x6e7845, 'Nhà Neris – Thảo Mộc');
      this.createChimneySmoke(616, 302);
      this.createApothecaryTables(500, 435, 615, 434);
      this.createSanctuaryHerbGarden(765, 477);
      this.createVillagePropCluster(510, 435, 'barrels');

      // 8. Hệ thống Hàng Rào Gỗ Trung Cổ bao quanh làng và phân khu (chừa lối đi rộng rãi)
      this.createVillageFence(bounds);

      // 9. Cổng Rừng Phía Đông (Outer Woods Entrance: "Rừng Ngoại Vi →" dẫn tới to_crooked_path)
      this.createEastForestEntrance(1485, 280);

      // 10. Quần thể cây cổ thụ đa kích thước, bụi rậm, cành khô & thảm thực vật tự nhiên
      this.createBellhollowVegetation();

      // 11. Sương mù khí quyển đa tầng ven bìa rừng & dày đặc dần về phía Cổng Đông
      this.createBellhollowBoundaryFog();
    } else if (id === 'sanctuary_farm') {
      this.renderSanctuaryFarmDecorations(zone);
    } else if (id === 'outer_woods') {
      this.renderOuterWoodsDecorations(zone);
    } else if (id === 'crooked_path') {
      this.renderCrookedPathDecorations(zone);
    } else if (id === 'deep_forest') {
      this.renderDeepForestDecorations(zone);
    } else if (id === 'silent_mire') {
      this.renderSilentMireDecorations(zone);
    } else if (id === 'ancient_rune_puzzle') {
      this.renderAncientRunePuzzleDecorations(zone);
    } else if (id === 'broken_bell_shrine') {
      this.renderBrokenBellShrineDecorations(zone);
    } else if (id === 'sub_bell_workshop') {
      this.renderSubBellWorkshopDecorations(zone);
    } else if (id === 'sub_root_cellar') {
      this.renderSubRootCellarDecorations(zone);
    } else if (id === 'sub_whispering_clearing') {
      this.renderSubWhisperingClearingDecorations(zone);
    }
  }

  // --- CÁC HÀM TẠO ĐỐI TƯỢNG ĐỒ HỌA & VA CHẠM THỰC THẾ (SPRITES PIXEL ART THẬT - PASS T08) ---

  /**
   * C4-13-16: Dựng cụm cảnh quan kể chuyện chặn lối quay lại ở rìa phía Tây đầu màn chơi (x: 0..90).
   * Gồm:
   * 1. Thân cây cổ thụ đổ chắn ngang đường (Fallen Ancient Tree Trunk) với rễ xoắn, rêu phong và nấm rừng.
   * 2. Hàng rào gỗ gãy nát (Broken Wooden Fence) với các cọc gỗ xiêu vẹo, thanh ngang gãy vỡ.
   * 3. Bụi rậm rậm rạp (Dense bushes) và dây leo ken chặt quanh thân cây.
   * 4. Lớp sương mù dày đặc đa tầng cuộn trào che phủ hoàn toàn mép đen của bản đồ.
   * 5. Hộp va chạm vật lý chặn tuyệt đối nhân vật đi ngược vào hư vô.
   */
  private createWestBarrierLandscape(barrierX: number, roadCenterY: number): void {
    // 1. Hai cây cổ thụ phủ rêu rìa Tây Bắc - Tây Nam kẹp lấy lối mòn (đặt tương đối theo barrierX)
    this.placeResurrectedSplitTree(barrierX + 4, roadCenterY - 49, 'moss_gnarled', 0.85, 0xaab8aa, false, false);
    this.placeResurrectedSplitTree(barrierX + 2, roadCenterY + 51, 'moss_broad', 0.84, 0xa6b4a6, false, true);

    // 2. HW-V16-C02: Thay thế prop_fallen_log_mossy_v14 xoay ngang bằng gốc cây mục & cụm đá rêu thực tế
    this.placeResurrectedProp(barrierX + 2, roadCenterY - 4, 'stump_moss_2', { scale: 1.05, tint: 0xaab8aa, depthOffset: 8 });
    this.placeResurrectedProp(barrierX - 4, roadCenterY + 14, 'rock_moss_outcrop_1', { scale: 0.72, tint: 0x9ea89e, depthOffset: 10 });

    // 3. Hàng rào gỗ gãy nát (Broken Fence)
    const fenceGfx = this.scene.add.graphics();
    fenceGfx.save();
    fenceGfx.translateCanvas(barrierX + 8, roadCenterY);

    // Cọc 1 (phía Bắc: y = -32) - xiêu vẹo nghiêng sang trái
    fenceGfx.fillStyle(0x3a2414, 1);
    fenceGfx.fillRect(0, -38, 6, 22);
    fenceGfx.fillStyle(0x563b25, 1);
    fenceGfx.fillRect(1, -37, 4, 20);
    // Vết gãy nhọn trên đỉnh cọc
    fenceGfx.fillStyle(0x6d4c30, 1);
    fenceGfx.fillRect(2, -40, 2, 3);

    // Cọc 2 (ở giữa: y = 2) - gãy ngang lưng
    fenceGfx.fillStyle(0x3a2414, 1);
    fenceGfx.fillRect(-2, -6, 6, 18);
    fenceGfx.fillStyle(0x563b25, 1);
    fenceGfx.fillRect(-1, -5, 4, 16);

    // Cọc 3 (phía Nam: y = 30) - xiêu vẹo nghiêng sang phải
    fenceGfx.fillStyle(0x3a2414, 1);
    fenceGfx.fillRect(2, 22, 6, 24);
    fenceGfx.fillStyle(0x563b25, 1);
    fenceGfx.fillRect(3, 23, 4, 22);

    // Các thanh xà ngang gãy vỡ, chỏng chơ
    fenceGfx.fillStyle(0x422c1b, 1);
    fenceGfx.fillRect(-6, -26, 16, 4);
    fenceGfx.fillRect(-4, 12, 18, 4);
    // Thanh gãy chéo đâm xuống đất
    fenceGfx.lineStyle(3, 0x4a3220, 1);
    fenceGfx.lineBetween(4, -18, -4, 2);
    fenceGfx.lineBetween(2, 8, 8, 26);

    fenceGfx.restore();
    fenceGfx.setDepth(roadCenterY + 18);
    this.registerCullable(fenceGfx, barrierX + 8, roadCenterY, 60);

    // 4. Bụi rậm rậm rạp và rêu cỏ ken chặt hai bên chân rào chắn (tương đối theo barrierX)
    this.createDenseBush(barrierX - 4, roadCenterY - 20);
    this.createDenseBush(barrierX + 24, roadCenterY - 37);
    this.createDenseBush(barrierX + 28, roadCenterY - 13);
    this.createDenseBush(barrierX + 24, roadCenterY + 13);
    this.createDenseBush(barrierX + 10, roadCenterY + 39);
    this.createDenseBush(barrierX - 8, roadCenterY + 23);

    // C4-132-06: Bổ sung các khối đá tảng rêu phong tự nhiên kẹp chặt rào chắn phía Tây
    this.createRock(barrierX - 8, roadCenterY - 30, 34, 20);
    this.createRock(barrierX - 10, roadCenterY + 30, 32, 18);

    // 5. Lớp sương mù dày đặc cuộn trào che kín phần mép đen của bản đồ (x: 0..65)
    if (this.scene.textures.exists(SPRITE_FOG_SMOOTH)) {
      const addWestDenseMist = (
        mx: number,
        my: number,
        scaleX: number,
        scaleY: number,
        alpha: number,
        tint: number,
        depth: number,
        driftX: number = 16,
        duration: number = 6400
      ) => {
        const mist = this.scene.add.image(mx, my, SPRITE_FOG_SMOOTH);
        mist.setOrigin(0.5, 0.5);
        mist.setScale(scaleX, scaleY);
        mist.setAlpha(alpha);
        mist.setTint(tint);
        mist.setDepth(depth);
        this.registerCullable(mist, mx, my, 130);

        if (this.scene.tweens && driftX > 0) {
          this.scene.tweens.add({
            targets: mist,
            x: mx + driftX,
            alpha: Math.max(0.2, alpha - 0.12),
            duration,
            yoyo: true,
            repeat: -1,
            ease: 'Sine.easeInOut'
          });
        }
      };

      // Tầng sương mù nền (depth -60, che phủ mặt đất và mép ngoài x=0..40)
      addWestDenseMist(20, 130, 1.35, 0.85, 0.75, 0x3d4f47, -60, 12, 6200);
      addWestDenseMist(25, 185, 1.45, 1.05, 0.82, 0x2e3d37, -60, 16, 7000);
      addWestDenseMist(18, 240, 1.30, 0.90, 0.78, 0x3d4f47, -60, 14, 6600);

      // Tầng sương mù nổi cuộn trào phía trước (depth 260, trôi lững lờ trước thân cây và hàng rào)
      addWestDenseMist(42, 170, 1.25, 0.75, 0.65, 0x5a6d65, 260, 18, 5800);
      addWestDenseMist(36, 205, 1.20, 0.80, 0.60, 0x485952, 260, 15, 7400);
    }

    // 6. Vật thể va chạm vật lý chặn nhân vật trong colliderGroup
    this.createStaticBoxColliderCentered(barrierX, roadCenterY, 30, 120, 'Rào Sương Mù Cổng Tây');
  }

  /**
   * C4-13-11: Khởi tạo hình ảnh an toàn tuyệt đối chống thiếu Texture Placeholder (magenta/green missing texture)
   */
    /**
   * C4-14-FIX: Tạo một static collider hình chữ nhật chuẩn xác tuyệt đối theo AABB thế giới: [minX, minY, width, height].
   * Khắc phục triệt để lỗi lệch 16px của Phaser Arcade Physics khi dùng default texture 32x32.
   */
  public createStaticBoxCollider(
    minX: number,
    minY: number,
    width: number,
    height: number,
    name?: string
  ): Phaser.Physics.Arcade.Sprite {
    // Reuse the same rectangle only. Nearby prop footprints can overlap without being duplicates.
    const children = this.colliderGroup.getChildren();
    for (let i = 0; i < children.length; i++) {
      const existing = children[i] as Phaser.Physics.Arcade.Sprite;
      const body = existing.body as Phaser.Physics.Arcade.StaticBody;
      if (
        body &&
        Math.abs(body.x - minX) < 0.001 &&
        Math.abs(body.y - minY) < 0.001 &&
        Math.abs(body.width - width) < 0.001 &&
        Math.abs(body.height - height) < 0.001
      ) {
        if (name && !existing.name) {
          existing.setName(name);
        }
        return existing;
      }
    }

    const sprite = this.colliderGroup.create(minX, minY, undefined) as Phaser.Physics.Arcade.Sprite;
    sprite.setOrigin(0, 0);
    // Static groups refresh from the display box, including its size.
    sprite.setDisplaySize(width, height);
    sprite.setVisible(false).setAlpha(0);
    sprite.refreshBody();
    if (name) {
      sprite.setName(name);
    }
    return sprite;
  }

  /**
   * C4-14-FIX: Tạo một static collider chuẩn tâm thế giới: [cx, cy, width, height]
   */
  public createStaticBoxColliderCentered(
    cx: number,
    cy: number,
    width: number,
    height: number,
    name?: string
  ): Phaser.Physics.Arcade.Sprite {
    return this.createStaticBoxCollider(cx - width / 2, cy - height / 2, width, height, name);
  }

  /**
   * V1.4 - TILED OBJECT & TILEMAP LOADER STANDARDIZATION:
   * 1. Xử lý đúng gốc tọa độ (x, y) của Tiled Tile Object:
   *    Trong Tiled, Tile Object có gốc (x, y) tại Bottom-Left, trừ height để chuyển sang Top-Left của Phaser.
   *    Đồng thời cộng layerOffsetX / layerOffsetY nếu layer có offset.
   * 2. Áp dụng bitmask (gid >>> 0) & 0x1FFFFFFF để loại bỏ các bit lật/xoay (H-flip, V-flip, Diag-flip)
   *    giúp Phaser nhận diện chuẩn xác ID va chạm của tile.
   * 3. Hỗ trợ gọi refreshBody() cho static physics body sau khi áp dụng setScale().
   */
  public parseTiledObjectCoords(
    x: number,
    y: number,
    width: number,
    height: number,
    isTileObject: boolean = true,
    layerOffsetX: number = 0,
    layerOffsetY: number = 0
  ): { x: number; y: number; width: number; height: number } {
    const actualX = x + layerOffsetX;
    const actualY = (isTileObject ? (y - height) : y) + layerOffsetY;
    return { x: actualX, y: actualY, width, height };
  }

  public parseTiledObject(
    obj: { x: number; y: number; width?: number; height?: number; gid?: number },
    layerOffsetX: number = 0,
    layerOffsetY: number = 0
  ): { x: number; y: number; width: number; height: number; isTileObject: boolean; cleanGid?: number } {
    const isTileObject = typeof obj.gid === 'number' && obj.gid > 0;
    const width = obj.width ?? 16;
    const height = obj.height ?? 16;
    const coords = this.parseTiledObjectCoords(obj.x, obj.y, width, height, isTileObject, layerOffsetX, layerOffsetY);
    const cleanGid = isTileObject ? this.getCleanTiledGid(obj.gid!) : undefined;
    return { ...coords, isTileObject, cleanGid };
  }

  public getCleanTiledGid(rawGid: number): number {
    return (rawGid >>> 0) & 0x1FFFFFFF;
  }

  public isTiledFlipped(rawGid: number): { h: boolean; v: boolean; d: boolean } {
    const uGid = rawGid >>> 0;
    return {
      h: (uGid & 0x80000000) !== 0,
      v: (uGid & 0x40000000) !== 0,
      d: (uGid & 0x20000000) !== 0
    };
  }

  public applyScaleAndRefresh(sprite: Phaser.Physics.Arcade.Sprite | Phaser.Physics.Arcade.Image, scaleX: number, scaleY?: number): void {
    sprite.setScale(scaleX, scaleY ?? scaleX);
    if (sprite.body && 'refreshBody' in sprite) {
      (sprite as any).refreshBody();
    }
  }

  public refreshColliderGroup(): void {
    if (this.colliderGroup) {
      this.colliderGroup.refresh();
    }
  }

  private safeAddImage(x: number, y: number, key: string, fallbackKey: string = 'dummy_transparent'): Phaser.GameObjects.Image {
    const validKey = (this.scene.textures && this.scene.textures.exists(key))
      ? key
      : ((this.scene.textures && this.scene.textures.exists(fallbackKey)) ? fallbackKey : key);
    return this.scene.add.image(x, y, validKey);
  }

  private placeFootAnchoredSprite(x: number, y: number, key: string, scale = 1, originY = 1): Phaser.GameObjects.Image {
    const image = this.safeAddImage(x, y, key);
    image.setOrigin(0.5, originY).setScale(scale).setDepth(y);
    this.registerCullable(image, x, y, Math.max(image.displayWidth, image.displayHeight));
    return image;
  }

  private placeGroundDecal(
    x: number,
    y: number,
    textureKey: string,
    scale: number = 0.8,
    alpha: number = 0.82,
    tint: number = 0xd6dfd2
  ): void {
    if (!this.scene.textures?.exists(textureKey)) return;
    const decal = this.scene.add.image(x, y, textureKey);
    decal.setOrigin(0.5, 0.5).setScale(scale).setAlpha(alpha).setTint(tint);
    decal.setDepth(DEPTH_GROUND_FLORA + 4);
    this.registerCullable(decal, x, y, 48);
  }

  /**
   * HW-V16-C02: Đặt đạo cụ từ atlas Resurrected_RPG (neo chân 0.5, 1.0 + collider gọn tùy chọn)
   */
  private placeResurrectedProp(
    x: number,
    y: number,
    frame: string,
    opts?: { scale?: number; tint?: number; depthOffset?: number; colliderW?: number; colliderH?: number; label?: string }
  ): Phaser.GameObjects.Image | null {
    if (!this.scene.textures?.exists(ATLAS_RESURRECTED_PROPS)) return null;
    const scale = opts?.scale ?? 1.0;
    const img = this.scene.add.image(x, y, ATLAS_RESURRECTED_PROPS, frame);
    if (opts?.label) img.setName(opts.label);
    img.setOrigin(0.5, 1.0);
    img.setScale(scale);
    if (opts?.tint) img.setTint(opts.tint);
    img.setDepth(Math.round(y) + (opts?.depthOffset ?? 0));
    this.registerCullable(img, x, y, Math.max(img.displayWidth, img.displayHeight, 48));
    if (opts?.colliderW && opts?.colliderH) {
      this.createStaticBoxColliderCentered(x, y - 4, opts.colliderW, opts.colliderH, opts.label || 'Chướng ngại vật');
    }
    return img;
  }

  /**
   * HW-V16-C02: Phân tách tầng Trunk / Canopy theo kiến trúc LAB-01_RESURRECTED_FOREST
   * Shadow (DEPTH_GROUND_TURF + 10) -> Trunk (depth y) -> Canopy (depth y + 0.5, trong treeCanopyGroup) -> Collider chỉ ở chân gốc.
   */
  private getBiomeTreeTint(zoneId: ZoneId = this.currentRenderZoneId): number {
    switch (zoneId) {
      case 'bellhollow':
      case 'sanctuary_farm':
        return 0xdce6d2;
      case 'fog_crossing':
      case 'outer_woods':
      case 'crooked_path':
        return 0xbdccb8;
      case 'deep_forest':
      case 'sub_whispering_clearing':
        return 0x8ea8a2;
      case 'silent_mire':
      case 'ancient_rune_puzzle':
      case 'broken_bell_shrine':
        return 0x879da4;
      default:
        return 0xc6d0c8;
    }
  }

  private registerOccluder(obj: Phaser.GameObjects.Image, minAlpha: number = 0.40, baseY?: number): void {
    obj.setData('occluderMinAlpha', minAlpha);
    obj.setData('occluderBaseY', Math.round(baseY ?? obj.y));
    this.treeCanopyGroup.add(obj);
  }

  private hasNearbyTree(x: number, y: number, minDist: number = 26): boolean {
    const minDistSq = minDist * minDist;
    for (let i = 0; i < this.placedTreeCoords.length; i++) {
      const dx = this.placedTreeCoords[i].x - x;
      const dy = this.placedTreeCoords[i].y - y;
      if (dx * dx + dy * dy < minDistSq) return true;
    }
    return false;
  }

  private placeResurrectedSplitTree(
    x: number,
    y: number,
    variant: 'moss_tall' | 'forest_tall' | 'moss_broad' | 'forest_broad' | 'moss_gnarled' | 'forest_gnarled' | 'moss_slender' | 'moss_medium',
    scale: number = 0.85,
    tint: number = 0xffffff,
    withCollider: boolean = false,
    isSouthBorder: boolean = false
  ): void {
    if (!this.scene.textures?.exists(ATLAS_RESURRECTED_PROPS)) {
      this.createTree(x, y, 'Cây Cổ Thụ', withCollider);
      return;
    }
    if (this.hasNearbyTree(x, y, 26)) {
      return;
    }
    this.placedTreeCoords.push({ x, y });

    const finalTint = tint === 0xffffff ? this.getBiomeTreeTint() : tint;
    const trunkFrame = `tree_${variant}_trunk`;
    const canopyFrame = `tree_${variant}_canopy`;
    const shadowFrame = (variant.includes('broad') || variant.includes('gnarled') || variant.includes('tall'))
      ? 'shadow_tree_large'
      : 'shadow_tree_med';

    const rx = Math.round(x);
    const ry = Math.round(y);
    const shadow = this.scene.add.image(rx, ry - 2, ATLAS_RESURRECTED_PROPS, shadowFrame);
    shadow.setOrigin(0.5, 0.5).setScale(scale).setAlpha(0.52).setDepth(DEPTH_GROUND_TURF + 10);
    this.registerCullable(shadow, rx, ry, 80);

    const trunk = this.scene.add.image(rx, ry, ATLAS_RESURRECTED_PROPS, trunkFrame);
    trunk.setOrigin(0.5, 1.0).setScale(scale).setDepth(ry);
    if (finalTint !== 0xffffff) trunk.setTint(finalTint);
    this.registerCullable(trunk, rx, ry, 70);

    const trunkH = trunk.displayHeight || 40;
    const canopy = this.scene.add.image(rx, ry - trunkH, ATLAS_RESURRECTED_PROPS, canopyFrame);
    const canopyDepth = isSouthBorder ? Math.max(ry + 0.5, 700) : ry + 0.5;
    canopy.setOrigin(0.5, 1.0).setScale(scale).setDepth(canopyDepth);
    if (finalTint !== 0xffffff) canopy.setTint(finalTint);
    this.registerCullable(canopy, rx, ry - trunkH, 120);
    this.registerOccluder(canopy, 0.38, ry);

    if (withCollider) {
      this.createStaticBoxColliderCentered(rx, ry - 4, 18, 10, 'Gốc Cây Cổ Thụ');
    }
  }

  /**
   * V15-61 & HW-DEV05-Q6 (M2): Đồng bộ 100% cây rừng sang bộ Split Tree Gothic sắc nét (xóa mixel cây tròn phẳng),
   * giữ nguyên các cây khô/cây rỗng đặc thù với tint u trầm đồng bộ biome.
   */
  private createTree(x: number, y: number, label?: string, withCollider: boolean = true): void {
    const isDead = Boolean(label?.includes('Khô') || label?.includes('Dead') || label?.includes('Withered'));
    if (!isDead && this.scene.textures?.exists(ATLAS_RESURRECTED_PROPS)) {
      const variants: Array<'moss_tall' | 'forest_tall' | 'moss_broad' | 'forest_broad' | 'moss_gnarled' | 'forest_gnarled' | 'moss_slender' | 'moss_medium'> =
        label?.includes('Thông') || label?.includes('Pine')
          ? ['moss_slender', 'moss_tall', 'forest_tall']
          : label?.includes('Liễu') || label?.includes('Willow') || label?.includes('Đầm Lầy') || label?.includes('Mire')
            ? ['moss_gnarled', 'forest_gnarled', 'moss_broad']
            : ['moss_tall', 'forest_broad', 'moss_medium', 'forest_gnarled', 'moss_broad', 'moss_slender'];
      const hash = Math.abs(Math.floor(x * 13 + y * 29));
      const variant = variants[hash % variants.length];
      const scale = 0.80 + (hash % 5) * 0.032;
      this.placeResurrectedSplitTree(x, y, variant, scale, this.getBiomeTreeTint(), withCollider, false);
      return;
    }

    if (this.hasNearbyTree(x, y, 24)) return;
    this.placedTreeCoords.push({ x, y });

    let treeKey = SPRITE_TREE_WITHERED_GNARLED_V15;
    let fallbackKey = SPRITE_TREE_DEAD;
    if (!isDead) {
      treeKey = SPRITE_TREE_MOSSY_OAK_GRAND_V15;
      fallbackKey = SPRITE_TREE_OAK_1;
    }

    const rx = Math.round(x);
    const ry = Math.round(y);
    const tree = this.safeAddImage(rx, ry, treeKey, fallbackKey);
    tree.setOrigin(0.5, 1.0);
    tree.setDepth(ry);
    tree.setTint(isDead ? 0x9aa6a0 : this.getBiomeTreeTint());
    this.registerCullable(tree, rx, ry, 110);
    this.registerOccluder(tree, 0.38, ry);

    if (withCollider) {
      this.createStaticBoxColliderCentered(rx, ry - 4, 18, 10, 'Gốc Cây Pixel Art');
    }
  }

  /**
   * V15-11: Rải các chi tiết lớp phủ mặt đất không va chạm (Ground Foliage / Decals)
   * Phân tầng chiều sâu đúng chuẩn Constants (DEPTH_GROUND_STONES, DEPTH_GROUND_WATER, DEPTH_GROUND_DECALS, DEPTH_GROUND_FLORA).
   */
  public createGroundDecal(
    x: number,
    y: number,
    decalKey: string,
    scale: number = 1.0,
    alpha: number = 1.0,
    tint: number = 0xffffff,
    depthOffset: number = 0
  ): Phaser.GameObjects.Image {
    const decal = this.safeAddImage(x, y, decalKey);
    decal.setScale(scale);
    decal.setOrigin(0.5, 0.7);
    if (alpha < 1.0) {
      decal.setAlpha(alpha);
    }
    if (tint !== 0xffffff) {
      decal.setTint(tint);
    }

    let depth = DEPTH_GROUND_FLORA;
    if (decalKey === SPRITE_DECAL_PEBBLES_STONES_V15) {
      depth = DEPTH_GROUND_STONES;
    } else if (decalKey === SPRITE_DECAL_SWAMP_PUDDLE_V15) {
      depth = DEPTH_GROUND_WATER;
    } else if (decalKey === SPRITE_DECAL_GLOWING_MUSHROOMS_V15) {
      depth = DEPTH_GROUND_DECALS;
    } else if (decalKey === SPRITE_DECAL_AUTUMN_LEAVES_V15) {
      depth = DEPTH_GROUND_TURF;
    }
    decal.setDepth(depth + depthOffset);
    this.registerCullable(decal, x, y, 40);
    return decal;
  }

  private createHollowTree(x: number, y: number, _label?: string): void {
    const tree = this.safeAddImage(x, y, SPRITE_HOLLOW_TREE);
    tree.setOrigin(0.5, 1.0);
    tree.setDepth(y);
    this.registerCullable(tree, x, y, 70);
    this.treeCanopyGroup.add(tree);

    this.createStaticBoxColliderCentered(x, y - 4, 20, 10, 'Cây Rỗng');
  }

  private createDenseBush(x: number, y: number): void {
    // C4-132-03: Vùng cấm rải chướng ngại vật ngẫu nhiên (Exclusion Zone bán kính 220px quanh tâm Miếu Chuông Vỡ 4500, 250)
    // đảm bảo tuyệt đối không có bụi cây đè chồng lên giữa Miếu Chuông Vỡ
    if (Math.hypot(x - 4500, y - 250) < 220) {
      return;
    }

    const bushKey = (Math.floor(x) % 2 === 0) ? SPRITE_BUSH_DENSE_1 : SPRITE_BUSH_DENSE_2;
    const bush = this.safeAddImage(x, y, bushKey);
    bush.setOrigin(0.5, 1.0);
    bush.setDepth(y);
    this.registerCullable(bush, x, y, 40);
  }

  /**
   * V15-14: Tạo Cụm Rừng Tự Nhiên (Organic Clustering)
   * Gom cây cổ thụ thành từng rặng rừng tự nhiên kết hợp cây cao, cây thấp, bụi dương xỉ và đá rêu ở chân cây để tạo độ sâu thị giác.
   * Giữ lòng đường đi luôn thông suốt (lòng đường >= 140px), không để cây chắn lổn nhổn giữa lối mòn.
   */
  private createOrganicTreeCluster(
    centerX: number,
    centerY: number,
    options?: {
      primaryType?: 'pine' | 'willow' | 'oak' | 'withered';
      subTrees?: Array<{ dx: number; dy: number; type?: 'pine' | 'willow' | 'oak' | 'withered' }>;
      bushes?: Array<{ dx: number; dy: number }>;
      rocks?: Array<{ dx: number; dy: number; w?: number; h?: number }>;
      label?: string;
      withColliders?: boolean;
    }
  ): void {
    const withColliders = options?.withColliders ?? true;
    const primaryLabel = options?.label || (
      options?.primaryType === 'pine' ? 'Cụm Cây Thông Cổ Thụ'
      : options?.primaryType === 'willow' ? 'Cụm Cây Liễu Đầm Lầy'
      : options?.primaryType === 'withered' ? 'Cụm Cây Khô Cổ Thụ'
      : 'Cụm Cây Sồi Cổ Thụ'
    );

    // 1. Cây đại thụ trung tâm
    this.createTree(centerX, centerY, primaryLabel, withColliders);

    // 2. Cây phụ hoặc thấp hơn ở sườn
    const subTrees = options?.subTrees ?? [
      { dx: 30, dy: -14, type: options?.primaryType },
      { dx: -28, dy: 16, type: options?.primaryType }
    ];
    for (const sub of subTrees) {
      const subLabel = sub.type === 'pine' ? 'Cây Thông Phụ'
        : sub.type === 'willow' ? 'Cây Liễu Phụ'
        : sub.type === 'withered' ? 'Cây Khô Phụ'
        : 'Cây Sồi Phụ';
      this.createTree(centerX + sub.dx, centerY + sub.dy, subLabel, withColliders);
    }

    // 3. Bụi rậm / bụi dương xỉ ôm sát gốc cây (trang trí / che giấu, không collider)
    const bushes = options?.bushes ?? [
      { dx: -16, dy: 12 },
      { dx: 22, dy: 14 }
    ];
    for (const b of bushes) {
      this.createDenseBush(centerX + b.dx, centerY + b.dy);
    }

    // 4. Khối đá rêu phong ở chân cụm cây (nếu cấu hình)
    if (options?.rocks) {
      for (const r of options.rocks) {
        this.createRock(centerX + r.dx, centerY + r.dy, r.w ?? 22, r.h ?? 14);
      }
    }
  }

  /**
   * V15-12: Biển Chỉ Đường Gỗ Khắc Mũi Tên Cổ Điển (prop_signpost_wood.png 36×48 px)
   * Cọc gỗ sồi cắm đất, 2 thanh biển gỗ vát nhọn chỉ hướng có khắc ký hiệu cổ, chóp cọc phủ rêu xanh.
   */
  private createSignpost(x: number, y: number, id = 'Biển Chỉ Dẫn', scale = 1): void {
    const modern = this.scene.textures.exists(SPRITE_PROP_SIGNPOST_WOOD_V15);
    const key = modern ? SPRITE_PROP_SIGNPOST_WOOD_V15 : SPRITE_SIGNPOST;
    if (!this.scene.textures.exists(key)) return;
    this.placeFootAnchoredSprite(x, y, key, scale, modern ? 45 / 48 : 1).setName(id);
    this.createStaticBoxColliderCentered(x, y - 2 * scale, 14 * scale, 10 * scale, id);
  }

  private createZoneSignposts(zone: ZoneData, ...ids: string[]): void {
    for (const id of ids) {
      const item = zone.interactables.find(candidate => candidate.id === id);
      if (item) this.createSignpost(item.x, item.y, item.id);
    }
  }

  /**
   * C4-14-B04: Mẩu Nhật Ký Rách phát sáng hổ phách huyền ảo (Điểm hút 30-60 giây đầu)
   */
  private createTornJournalScrapProp(x: number, y: number, id: string): void {
    const g = this.scene.add.graphics().setName(id);
    // Quầng sáng phát quang hổ phách nhẹ
    g.fillStyle(0xf39c12, 0.22);
    g.fillCircle(x, y, 14);
    g.fillStyle(0xffe082, 0.35);
    g.fillCircle(x, y, 7);

    // Mẩu giấy da vàng úa rách góc
    g.fillStyle(0xfdebd0, 0.95);
    g.fillRoundedRect(x - 6, y - 5, 12, 10, 2);
    // Viền mép rách & dòng chữ mực mờ
    g.fillStyle(0x785c42, 0.85);
    g.fillRect(x - 4, y - 3, 7, 1);
    g.fillRect(x - 4, y - 1, 8, 1);
    g.fillRect(x - 4, y + 1, 5, 1);
    g.setDepth(y);
    this.registerCullable(g, x, y, 30);

    // Hiệu ứng nhịp thở phát quang nhẹ
    if (this.scene.tweens) {
      this.scene.tweens.add({
        targets: g,
        alpha: 0.55,
        duration: 1100,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });
    }
  }

  private createBuilding(x: number, y: number, w: number, h: number, _wallColor: number, _roofColor: number, name?: string): void {
    const isEdda = name?.includes('Edda');
    const houseKey = isEdda ? SPRITE_HOUSE_ELDER_EDDA_V15 : SPRITE_HOUSE_HERBALIST_NERIS_V15;
    const fallbackKey = isEdda ? SPRITE_HOUSE_EDDA : SPRITE_HOUSE_NERIS;

    // V15-10: Chân móng công trình mềm mại với bóng đổ tiếp xúc và viền đất đá rêu phong (depth -95)
    const footingGfx = this.scene.add.graphics();
    footingGfx.fillStyle(0x060907, 0.55);
    footingGfx.fillRoundedRect(x - w / 2 - 4, y - 8, w + 8, 14, 5);
    footingGfx.fillStyle(0x1a221b, 0.42);
    footingGfx.fillRect(x - w / 2 + 4, y - 4, w - 8, 7);
    footingGfx.setDepth(DEPTH_GROUND_FOOTING);
    this.registerCullable(footingGfx, x, y, Math.max(w, h));

    // V15-10 & Q6 (M2): Sprite nhà pixel art chuẩn hóa tỷ lệ trung cổ + hỗ trợ làm mờ mái nhà khi đi phía sau
    const house = this.safeAddImage(Math.round(x), Math.round(y), houseKey, fallbackKey);
    house.setOrigin(0.5, 1.0);
    house.setDepth(Math.round(y));
    this.registerCullable(house, x, y - h / 2, Math.max(w, h));
    this.registerOccluder(house, 0.44, y);

    // V15-15: Ánh sáng vàng hổ phách ấm áp le lói qua khung cửa sổ nhà dân (Window Ambient Warm Glow)
    const windowGlow = this.scene.add.graphics();
    const winY = y - Math.round(h * 0.42);
    const winX = isEdda ? x + 24 : x - 20;
    windowGlow.fillStyle(0xf39c12, 0.05);
    windowGlow.fillCircle(winX, winY, 46);
    windowGlow.fillStyle(0xf39c12, 0.12);
    windowGlow.fillCircle(winX, winY, 26);
    windowGlow.fillStyle(0xffe082, 0.25);
    windowGlow.fillCircle(winX, winY, 12);
    windowGlow.setDepth(y - 1);
    this.registerCullable(windowGlow, winX, winY, 52);

    // V15-10: Căn chỉnh hộp va chạm vật lý chân đế (Foot-level Hitbox ~22-26% phần đáy công trình).
    // Đáy sprite nằm tại y. Hitbox chân tường bao phủ 30-32px đáy, chừa toàn bộ mái và thân trên
    // cho phép nhân vật đi lướt tự nhiên sau mái nhà với Y-sorting hoàn hảo.
    const colW = isEdda ? 136 : 130;
    const colH = isEdda ? 32 : 30;
    this.createStaticBoxCollider(x - colW / 2, y - colH, colW, colH, name);
  }

  private createBellTower(x: number, y: number, w: number, h: number): void {
    // V15-10: Móng đá tiếp xúc và bóng đổ chân tháp chuông (depth -95)
    const towerFooting = this.scene.add.graphics();
    towerFooting.fillStyle(0x060907, 0.58);
    towerFooting.fillRoundedRect(x - 74, y - 10, 148, 16, 6);
    towerFooting.fillStyle(0x1d2620, 0.45);
    towerFooting.fillRect(x - 66, y - 5, 132, 8);
    towerFooting.setDepth(DEPTH_GROUND_FOOTING);
    this.registerCullable(towerFooting, x, y, Math.max(w, h));

    // V15-10 & Q6 (M2): Tháp chuông cổ đại + alpha occlusion khi Meliodas đi sau chân tháp
    const tower = this.safeAddImage(Math.round(x), Math.round(y), SPRITE_BELL_TOWER_GRAND_V15, SPRITE_BELL_TOWER);
    tower.setOrigin(0.5, 1.0);
    tower.setDepth(Math.round(y));
    this.registerCullable(tower, x, y - h / 2, Math.max(w, h));
    this.registerOccluder(tower, 0.44, y);

    // V15-10: Hitbox chân đế bệ đá tháp chuông (~15% phần đáy: 110x34 px tại đáy y)
    const colW = 110;
    const colH = 34;
    this.createStaticBoxCollider(x - colW / 2, y - colH, colW, colH, 'Tháp Chuông');
  }

  private createVillageWellShadow(x: number, wellY: number): void {
    const wellFooting = this.scene.add.graphics();
    wellFooting.fillStyle(0x060907, 0.52);
    wellFooting.fillEllipse(x, wellY - 4, 54, 16);
    wellFooting.setDepth(DEPTH_GROUND_FOOTING);
    this.registerCullable(wellFooting, x, wellY, 40);
  }

  private createVillageWell(x: number, y: number): void {
    const wellY = y + 8;
    this.createVillageWellShadow(x, wellY);

    // V15-10: Giếng đá cổ chi tiết (SPRITE_VILLAGE_WELL_DETAILED_V15 64×72 px)
    const well = this.safeAddImage(x, wellY, SPRITE_VILLAGE_WELL_DETAILED_V15, SPRITE_VILLAGE_WELL);
    well.setOrigin(0.5, 1.0);
    well.setDepth(wellY);
    this.registerCullable(well, x, wellY - 36, 40);

    // V15-10: Hộp va chạm thành giếng đá bao phủ chân đế (38x20 px)
    this.createStaticBoxColliderCentered(x, wellY - 10, 38, 20, 'Giếng Nước Làng');
  }

  private createCraftingBench(item: InteractableSpec, colliderWidth: number, scale = 1): void {
    const { x, y, id } = item;
    if (!this.scene.textures.exists(SPRITE_CRAFTING_BENCH)) return;
    this.placeFootAnchoredSprite(x, y, SPRITE_CRAFTING_BENCH, scale, 35 / 36).setName(id);
    const colliderHeight = 12 * scale;
    this.createStaticBoxCollider(x - colliderWidth / 2, y - colliderHeight, colliderWidth, colliderHeight, id);
  }

  /**
   * V15-10: Xưởng rèn & lò lửa kiên cố của Bram (SPRITE_SMITHY_WORKSHOP_BRAM_V15 176×148 px).
   * Tích hợp lò than hồng rực, đe thép mỏ nhọn, thùng nước tôi thép và giá vũ khí.
   */
  private createCraftingWorkshopPavilion(x: number, y: number): void {
    const w = 176;
    const h = 148;

    // Bóng đổ chân móng xưởng rèn
    const footing = this.scene.add.graphics();
    footing.fillStyle(0x060907, 0.55);
    footing.fillRoundedRect(x - w / 2 - 4, y - 8, w + 8, 14, 5);
    footing.fillStyle(0x1e2426, 0.42);
    footing.fillRect(x - w / 2 + 4, y - 4, w - 8, 7);
    footing.setDepth(DEPTH_GROUND_FOOTING);
    this.registerCullable(footing, x, y, Math.max(w, h));

    // Sprite xưởng rèn Bram + alpha occlusion khi đi phía sau mái xưởng
    const smithy = this.safeAddImage(Math.round(x), Math.round(y), SPRITE_SMITHY_WORKSHOP_BRAM_V15);
    smithy.setOrigin(0.5, 1.0);
    smithy.setDepth(Math.round(y));
    this.registerCullable(smithy, x, y - h / 2, Math.max(w, h));
    this.registerOccluder(smithy, 0.44, y);

    // V15-15: Quầng sáng than hồng rực ấm áp từ lò nung của Bram (Bram's Forge Hearth Glow)
    const forgeGlow = this.scene.add.graphics();
    const forgeX = x - 55;
    const forgeY = y - 24;
    forgeGlow.fillStyle(0xff4400, 0.06);
    forgeGlow.fillCircle(forgeX, forgeY, 70);
    forgeGlow.fillStyle(0xff7711, 0.15);
    forgeGlow.fillCircle(forgeX, forgeY, 44);
    forgeGlow.fillStyle(0xffaa22, 0.25);
    forgeGlow.fillCircle(forgeX, forgeY, 24);
    forgeGlow.fillStyle(0xffe066, 0.40);
    forgeGlow.fillCircle(forgeX, forgeY, 10);
    forgeGlow.setDepth(y - 1);
    this.registerCullable(forgeGlow, forgeX, forgeY, 75);

    // Hiệu ứng nhấp nháy bập bùng nhẹ như bể lò than đang thổi
    if (this.scene.tweens) {
      this.scene.tweens.add({
        targets: forgeGlow,
        alpha: 0.75,
        duration: 850,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });
    }

    // Khói bốc lên từ ống khói đá lò rèn (x - 48, y - h + 4)
    this.createChimneySmoke(x - 48, y - h + 4);

    // V15-10: Hitbox chân đế (~21% phần đáy công trình: 154x32 px)
    const colW = 154;
    const colH = 32;
    this.createStaticBoxCollider(x - colW / 2, y - colH, colW, colH, 'Mái Xưởng Rèn');
  }

  /**
   * V15-10: Trạm gác Cổng Tây của Garth (SPRITE_GATEHOUSE_GARTH_V15 128×136 px).
   * Kiến trúc chòi canh đá & gỗ lim uy nghi với cửa sổ quan sát sáng ấm và giá vũ khí canh gác.
   */
  private createWestWatchpost(x: number, y: number): void {
    const w = 128;
    const h = 136;

    // Bóng đổ chân trạm gác
    const footing = this.scene.add.graphics();
    footing.fillStyle(0x060907, 0.55);
    footing.fillRoundedRect(x - w / 2 - 4, y - 8, w + 8, 14, 5);
    footing.fillStyle(0x1e2522, 0.42);
    footing.fillRect(x - w / 2 + 4, y - 4, w - 8, 7);
    footing.setDepth(DEPTH_GROUND_FOOTING);
    this.registerCullable(footing, x, y, Math.max(w, h));

    // Sprite trạm gác cổng Tây + alpha occlusion
    const gatehouse = this.safeAddImage(Math.round(x), Math.round(y), SPRITE_GATEHOUSE_GARTH_V15);
    gatehouse.setOrigin(0.5, 1.0);
    gatehouse.setDepth(Math.round(y));
    this.registerCullable(gatehouse, x, y - h / 2, Math.max(w, h));
    this.registerOccluder(gatehouse, 0.44, y);

    // V15-15: Ánh đèn lồng trạm gác cổng Tây của Garth
    const watchGlow = this.scene.add.graphics();
    const lampX = x - 26;
    const lampY = y - Math.round(h * 0.45);
    watchGlow.fillStyle(0xf39c12, 0.08);
    watchGlow.fillCircle(lampX, lampY, 42);
    watchGlow.fillStyle(0xffe082, 0.22);
    watchGlow.fillCircle(lampX, lampY, 16);
    watchGlow.setDepth(y - 1);
    this.registerCullable(watchGlow, lampX, lampY, 48);

    // V15-10: Hitbox chân đế (~23% phần đáy công trình: 96x32 px)
    const colW = 96;
    const colH = 32;
    this.createStaticBoxCollider(x - colW / 2, y - colH, colW, colH, 'Trạm Gác Cổng Tây');
  }

  /**
   * Bàn bày thuốc & giá thảo dược hai bên hiên Nhà Thảo Mộc của Neris (không chắn lối vào gặp Neris tại 970,130).
   */
  private createApothecaryTables(leftX: number, leftY: number, rightX: number, rightY: number): void {
    this.placeFootAnchoredSprite(leftX, leftY + 2, SPRITE_PROP_CRATE_WEATHERED_V14, 0.7);
    this.placeFootAnchoredSprite(rightX, rightY + 2, SPRITE_PROP_CRATE_WEATHERED_V14, 0.7);

    // C4-13-17: Bổ sung hộp va chạm chân vật thể chuẩn xác cho cả 2 kệ bàn thảo dược cạnh nhà Neris
    this.createStaticBoxColliderCentered(leftX, leftY + 2, 24, 10, 'Bàn Thuốc Trái');
    this.createStaticBoxColliderCentered(rightX, rightY + 2, 24, 10, 'Bàn Thuốc Phải');
  }

  // Decorative beds only. FarmingSystem continues to own the interactive farm plots.
  private createSanctuaryHerbGarden(x: number, y: number): void {
    for (const rowY of [y, y + 23]) {
      const bed = this.scene.add.tileSprite(x, rowY, 80, 16, TILE_TILLED_SOIL_V14);
      bed.setOrigin(0, 1).setDepth(DEPTH_GROUND_DECALS);
      this.registerCullable(bed, x + 40, rowY, 52);
    }
    this.placeFootAnchoredSprite(x + 87, y + 22, 'prop_barrel_aged_v14', 0.6);
  }

  /**
   * Cụm đạo cụ làng (thùng gỗ, kiện hàng, đống củi) tạo sức sống quanh các công trình.
   */
  private createVillagePropCluster(x: number, y: number, type: 'barrels' | 'firewood', withCollider: boolean = true): void {
    const g = this.scene.add.graphics();
    g.fillStyle(0x0a0e0c, 0.45);
    g.fillEllipse(x, y + 6, 24, 8);

    if (type === 'barrels') {
      g.fillStyle(0x4a311e, 1);
      g.fillRect(x - 10, y - 6, 9, 12);
      g.fillStyle(0x5c3e26, 1);
      g.fillRect(x, y - 4, 10, 10);
      g.fillStyle(0x2c3e50, 1);
      g.fillRect(x - 10, y - 3, 9, 2);
      g.fillRect(x, y - 1, 10, 2);
    } else {
      g.fillStyle(0x3b2618, 1);
      g.fillRect(x - 10, y - 3, 20, 8);
      g.fillStyle(0x6e472b, 1);
      g.fillRect(x - 8, y - 6, 16, 4);
      g.fillStyle(0x855836, 1);
      g.fillRect(x - 6, y - 8, 12, 3);
    }
    g.setDepth(y + 6);
    this.registerCullable(g, x, y, 30);

    // C4-13-17: Bổ sung hộp va chạm chân cụm thùng gỗ & đống củi làng
    if (withCollider) {
      this.createStaticBoxColliderCentered(x, y + 2, 20, 12, 'Cụm Vật Phẩm Làng');
    }
  }

  /**
   * V15-12: Cột đèn lồng gỗ treo đèn lồng đung đưa nhẹ & nguồn sáng ấm tự nhiên
   * Thay thế hình khối đồ họa phẳng bằng sprite prop_lantern_post.png (32×64 px) pixel art sắc nét.
   */
  private createVillageLanternPost(x: number, y: number): void {
    // 1. Quầng sáng ấm chuyển sắc tự nhiên ở đèn lồng & ánh phản chiếu hổ phách nhẹ trên mặt đất
    const halo = this.scene.add.graphics();
    halo.fillStyle(0xf39c12, 0.042);
    halo.fillCircle(x + 10, y - 38, 25);
    halo.fillStyle(0xf39c12, 0.075);
    halo.fillCircle(x + 10, y - 38, 15);
    halo.fillStyle(0xffe082, 0.13);
    halo.fillCircle(x + 10, y - 38, 7);
    halo.fillStyle(0xf5b041, 0.045);
    halo.fillEllipse(x + 8, y + 4, 34, 16);
    halo.setDepth(DEPTH_GROUND_DECALS);
    this.registerCullable(halo, x + 10, y - 38, 26);

    // 2. Sprite cột đèn lồng pixel art V1.5
    const post = this.safeAddImage(x, y, SPRITE_PROP_LANTERN_POST_V15);
    post.setOrigin(0.38, 0.95);
    post.setDepth(y + 2);
    this.registerCullable(post, x, y, 42);

    // 3. Hiệu ứng đèn lồng đung đưa nhẹ và quầng sáng nhấp nháy êm dịu
    if (this.scene.tweens) {
      this.scene.tweens.add({
        targets: post,
        angle: 1.2,
        duration: 2600 + (Math.abs(Math.floor(x * 7)) % 1000),
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });
      this.scene.tweens.add({
        targets: halo,
        alpha: 0.82,
        duration: 1500 + (Math.abs(Math.floor(y * 11)) % 800),
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });
    }

    // 4. Hitbox chân đế cột đèn lồng gọn gàng
    this.createStaticBoxColliderCentered(x, y - 1, 10, 8, 'Cột Đèn Lồng');
  }

  /**
   * Hiệu ứng khói bếp nhẹ bay lên từ ống khói nhà dân làng Bellhollow.
   */
  private createChimneySmoke(x: number, y: number): void {
    const smoke = this.scene.add.graphics();
    smoke.fillStyle(0xd5dbdb, 0.28);
    smoke.fillCircle(0, 0, 5);
    smoke.fillCircle(4, -7, 6);
    smoke.fillCircle(1, -15, 7);
    smoke.setPosition(x, y);
    smoke.setDepth(Math.max(y + 140, 160));
    this.registerCullable(smoke, x, y, 30);

    if (this.scene.tweens) {
      this.scene.tweens.add({
        targets: smoke,
        y: y - 8,
        alpha: 0.12,
        duration: 2600,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });
    }
  }

  /**
   * Hệ thống hàng rào gỗ trung cổ phân tách không gian làng và bìa rừng,
   * có collider chuẩn xác và chừa lối đi thông thoáng tại mọi ngả đường.
   */
  private createVillageFence(_bounds: { x: number; y: number; width: number; height: number }): void {
    const addFenceSegment = (fx: number, fy: number) => {
      const fence = this.scene.add.image(fx, fy, SPRITE_WOODEN_FENCE);
      fence.setOrigin(0, 0.78);
      fence.setDepth(fy);
      this.registerCullable(fence, fx + 23, fy, 40);
    };

    // 1. Hàng rào gỗ trang trí hai bên Cổng Tây & lối dẫn vào Quảng Trường
    addFenceSegment(510, 290);
    addFenceSegment(556, 290);
    // V1.5 (BƯỚC V15-03): Gộp thành 1 thanh collider liền mạch duy nhất (w: 92px, h: 12px), xóa sạch rãnh kẹt 4px
    this.createStaticBoxColliderCentered(556, 286, 92, 12, 'Hàng Rào Cổng Tây');

    // 2. Hàng rào gỗ dọc khuôn viên giữa Nhà Edda và Nhà Neris ở phía Bắc (x: 775..895, y: 92)
    addFenceSegment(778, 92);
    addFenceSegment(826, 92);
    // V1.5: Gộp thành 1 thanh collider liền mạch duy nhất
    this.createStaticBoxColliderCentered(825, 88, 94, 12, 'Hàng Rào Bắc Làng');

    // 3. V152-03: Đã giải phóng hoàn toàn lối đi Nam từ nhà Neris xuống Nông Trại Trú Ẩn (x: 610..710)
    // Xóa bỏ 2 lớp rào gỗ xếp chồng và collider chắn lối, mở thông hành lang rộng >= 80px

    // 4. Hàng rào gỗ dọc rìa Cổng Đông (chừa hành lang rộng 144px tại x: 1072..1216 dẫn thẳng lên nhà bà Edda)
    addFenceSegment(1026, 236);
    this.createStaticBoxColliderCentered(1049, 232, 46, 12, 'Hàng Rào Tây Cổng Đông');
    addFenceSegment(1216, 236);
    this.createStaticBoxColliderCentered(1239, 232, 46, 12, 'Hàng Rào Đông Cổng Đông');

    // 5. Hàng rào ranh giới Bắc (y = 26) & Nam (y = 532) của ngôi làng trong tầm nhìn camera
    for (let fx = 490; fx < 1540; fx += 92) {
      addFenceSegment(fx, 26);
      // C4-12-17: Chừa lối đi thông thoáng cho Lối Nam Nông Trại (610..710) và Lối Đông-Nam Rừng Ngoại Vi (1150..1270)
      const inFarmGate = fx >= 580 && fx <= 710;
      const inOuterWoodsGate = fx >= 1150 && fx <= 1270;
      if (!inFarmGate && !inOuterWoodsGate) {
        addFenceSegment(fx, 532);
      }
    }
  }

  /**
   * C4-12-18A (Mục 2E): Thiết kế Cổng Rừng Phía Đông (Outer Woods Entrance: "Rừng Ngoại Vi →")
   * Nổi bật với cổng vòm gỗ-đá cổ, biển chỉ đường, đèn lồng treo và hàng rào dẫn lối thẳng tới
   * điểm chuyển vùng thực tế to_crooked_path (x = 1580, y = 200..360), sẵn sàng cho C4-12-20 & C4-12-27.
   */
  private createEastForestEntrance(gateX: number, roadY: number): void {
    this.eastGateX = gateX;
    this.eastGateRoadY = roadY;

    const northPostY = roadY - 40; // 240
    const southPostY = roadY + 42; // 322

    // 1. Hàng rào gỗ dẫn hướng hai bên lối vào Cổng Đông
    const northFence = this.scene.add.image(gateX - 54, northPostY, SPRITE_WOODEN_FENCE);
    northFence.setOrigin(0, 0.78);
    northFence.setDepth(northPostY);

    this.createStaticBoxColliderCentered(gateX - 31, northPostY - 4, 46, 12, 'Rào Bắc Cổng Đông');

    const southFence = this.scene.add.image(gateX - 54, southPostY, SPRITE_WOODEN_FENCE);
    southFence.setOrigin(0, 0.78);
    southFence.setDepth(southPostY);

    this.createStaticBoxColliderCentered(gateX - 31, southPostY - 4, 46, 12, 'Rào Nam Cổng Đông');

    // 2. Biển chỉ đường gỗ cổ (SPRITE_SIGNPOST) trước Cổng Đông
    this.createSignpost(gateX - 62, southPostY + 4);

    // 3. Trụ cổng đá - gỗ phía Bắc (depth = northPostY = 240)
    const northPillar = this.scene.add.graphics();
    northPillar.fillStyle(0x0a0e0c, 0.55);
    northPillar.fillEllipse(gateX, northPostY + 2, 22, 8);
    // Chân trụ đá rêu phong
    northPillar.fillStyle(0x252b30, 1);
    northPillar.fillRect(gateX - 8, northPostY - 18, 16, 20);
    northPillar.fillStyle(0x49525b, 1);
    northPillar.fillRect(gateX - 6, northPostY - 16, 12, 16);
    northPillar.fillStyle(0x36542d, 1);
    northPillar.fillRect(gateX - 7, northPostY - 4, 10, 5);
    // Thân cột gỗ sồi vươn lên vòm cổng
    northPillar.fillStyle(0x24170f, 1);
    northPillar.fillRect(gateX - 5, northPostY - 52, 10, 36);
    northPillar.fillStyle(0x422b1b, 1);
    northPillar.fillRect(gateX - 3, northPostY - 50, 6, 34);
    northPillar.setDepth(northPostY);

    this.createStaticBoxColliderCentered(gateX, northPostY - 4, 18, 14, 'Trụ Bắc Cổng Đông');

    // 4. Trụ cổng đá - gỗ phía Nam (depth = southPostY = 322)
    const southPillar = this.scene.add.graphics();
    southPillar.fillStyle(0x0a0e0c, 0.55);
    southPillar.fillEllipse(gateX, southPostY + 2, 22, 8);
    southPillar.fillStyle(0x252b30, 1);
    southPillar.fillRect(gateX - 8, southPostY - 18, 16, 20);
    southPillar.fillStyle(0x49525b, 1);
    southPillar.fillRect(gateX - 6, southPostY - 16, 12, 16);
    southPillar.fillStyle(0x36542d, 1);
    southPillar.fillRect(gateX - 6, southPostY - 4, 11, 5);
    southPillar.fillStyle(0x24170f, 1);
    southPillar.fillRect(gateX - 5, southPostY - 118, 10, 102);
    southPillar.fillStyle(0x422b1b, 1);
    southPillar.fillRect(gateX - 3, southPostY - 116, 6, 98);
    // Đèn lồng cảnh giới treo trên trụ cổng Đông
    southPillar.fillStyle(0xf39c12, 0.18);
    southPillar.fillCircle(gateX - 10, southPostY - 34, 18);
    southPillar.fillStyle(0xd35400, 1);
    southPillar.fillRect(gateX - 12, southPostY - 37, 5, 7);
    southPillar.fillStyle(0xfef9e7, 1);
    southPillar.fillRect(gateX - 11, southPostY - 35, 3, 3);
    southPillar.setDepth(southPostY);

    this.createStaticBoxColliderCentered(gateX, southPostY - 4, 18, 14, 'Trụ Nam Cổng Đông');

    // 5. Vòm cổng gỗ-đá trên cao & Bảng tên treo "Rừng Ngoại Vi →" (depth = southPostY + 35 để người chơi đi xuyên qua dưới vòm cổng)
    const archY = northPostY - 54; // 186
    const overheadArch = this.scene.add.graphics();
    // Xà ngang vòm cổng bằng gỗ sồi & ngói đá phủ rêu
    overheadArch.fillStyle(0x1b222a, 1);
    overheadArch.fillRect(gateX - 16, archY - 6, 32, 16);
    overheadArch.fillStyle(0x3d281a, 1);
    overheadArch.fillRect(gateX - 14, archY - 2, 28, 10);
    overheadArch.fillStyle(0x36542d, 1);
    overheadArch.fillRect(gateX - 10, archY - 5, 18, 4);

    // Bảng gỗ treo "Rừng Ngoại Vi →" dưới vòm cổng (theo đúng ảnh concept!)
    overheadArch.fillStyle(0x1a120b, 1);
    overheadArch.fillRect(gateX - 38, archY + 10, 76, 16);
    overheadArch.fillStyle(0x3b281a, 1);
    overheadArch.fillRect(gateX - 36, archY + 12, 72, 12);
    overheadArch.lineStyle(1, 0x8a6d3b, 0.85);
    overheadArch.strokeRect(gateX - 36, archY + 12, 72, 12);
    overheadArch.setDepth(southPostY + 35);

    const signLabel = this.scene.add.text(gateX, archY + 18, 'Rừng Ngoại Vi →', {
      fontFamily: 'serif',
      fontSize: '8px',
      color: '#f5e6c8',
      stroke: '#140d08',
      strokeThickness: 2
    });
    signLabel.setOrigin(0.5, 0.5);
    signLabel.setResolution(2);
    signLabel.setDepth(southPostY + 36);

    // 6. Hai cột mốc đá cổ dẫn thẳng tới vạch chuyển vùng to_crooked_path (x = 1580)
    const markerNorth = this.scene.add.image(gateX + 62, northPostY + 2, SPRITE_STONE_ALTAR);
    markerNorth.setScale(0.55);
    markerNorth.setOrigin(0.5, 0.8);
    markerNorth.setDepth(northPostY + 2);

    const markerSouth = this.scene.add.image(gateX + 62, southPostY - 2, SPRITE_STONE_ALTAR);
    markerSouth.setScale(0.55); // Image only (non-physics body, refreshBody handled on collider)
    markerSouth.setOrigin(0.5, 0.8);
    markerSouth.setDepth(southPostY - 2);

    // 7. C4-12-03: Khối va chạm chặn Cổng Đông (kết nối kín từ Trụ Bắc tới Trụ Nam)
    this.eastGateColliderBody = this.createStaticBoxColliderCentered(gateX, roadY, 16, 76, 'Cổng Đông');
    const gateBody = this.eastGateColliderBody.body as Phaser.Physics.Arcade.Body;
    if (gateBody) {
      gateBody.enable = !this.isEastGateOpen;
      gateBody.checkCollision.none = this.isEastGateOpen;
    }
    if (this.eastGateColliderBody && 'refreshBody' in this.eastGateColliderBody) {
      (this.eastGateColliderBody as any).refreshBody();
    }

    // 8. C4-12-03: Vẽ hình ảnh Cổng Đông (cổng đóng khóa xích vs cổng mở gập hai bên)
    this.renderEastGateBarrier(gateX, roadY, this.isEastGateOpen);
    this.updateEastGateInteractable(this.isEastGateOpen);
  }

  /**
   * C4-12-03: Kiểm tra trạng thái Cổng Đông đã mở hay chưa
   */
  public isEastGateUnlocked(): boolean {
    return this.isEastGateOpen;
  }

  /**
   * C4-12-03: Cập nhật trạng thái Cổng Đông (Mở/Khóa), đồng bộ collider và hình ảnh
   */
  public setEastGateOpen(open: boolean): void {
    this.isEastGateOpen = open;

    if (this.eastGateColliderBody) {
      const body = this.eastGateColliderBody.body as Phaser.Physics.Arcade.Body;
      if (body) {
        body.enable = !open;
        body.checkCollision.none = open;
      }
    }

    this.renderEastGateBarrier(this.eastGateX, this.eastGateRoadY, open);
    this.updateEastGateInteractable(open);
  }

  /**
   * C4-12-03 & C4-12-28: Cập nhật nội dung nhắc tương tác [E] cho Cổng Đông
   */
  public updateEastGateInteractable(isOpen: boolean): void {
    const gateInteractable = this.interactables.find(item => item.id === 'east_gate_barrier');
    if (gateInteractable) {
      gateInteractable.promptText = isOpen
        ? '[E] Cổng Đông (Đã mở - Đi vào Đường Mòn Quanh Co)'
        : '[E] Kiểm tra Cổng Đông (Khóa chặt)';
    }
  }

  /**
   * C4-12-28: Đồng bộ toàn bộ các cổng chặn thế giới tập trung theo trạng thái PlayerState
   */
  public syncAllWorldGates(playerState: PlayerState): void {
    const isEastGateOpen = playerState.isEastGateUnlocked();
    this.setEastGateOpen(isEastGateOpen);

    const isShrineOpen = playerState.isShrineUnlocked();
    this.setShrineWardOpen(isShrineOpen);

    const isMireOpen = playerState.isSilentMireUnlocked();
    const mireGate = this.interactables.find(
      i => i.id === 'df_mire_boundary_gate' || i.actionId === 'inspect_df_mire_boundary_gate'
    );
    if (mireGate) {
      mireGate.promptText = isMireOpen
        ? '[E] Ranh Giới Đầm Lầy (Đường mòn đã thông suốt)'
        : '[E] Kiểm tra Ranh Giới Đầm Lầy (Bụi gai phong tỏa)';
    }
  }

  /**
   * C4-12-28: Kiểm tra trạng thái Kết Giới Cổng Miếu Chuông đã mở hay chưa
   */
  public isShrineWardUnlocked(): boolean {
    return this.isShrineWardOpen;
  }

  /**
   * C4-12-28: Cập nhật trạng thái Kết Giới Cổng Miếu Chuông (Mở/Khóa), đồng bộ collider và hình ảnh
   */
  public setShrineWardOpen(open: boolean): void {
    this.isShrineWardOpen = open;

    if (this.shrineWardColliderBody) {
      const body = this.shrineWardColliderBody.body as Phaser.Physics.Arcade.Body;
      if (body) {
        body.enable = !open;
        body.checkCollision.none = open;
      }
    }

    this.renderShrineWardBarrier(this.shrineGateX, this.shrineGateY, open);
    this.updateShrineWardInteractable(open);
  }

  /**
   * C4-12-28: Cập nhật dòng nhắc tương tác [E] cho Kết Giới Cổng Miếu
   */
  public updateShrineWardInteractable(isOpen: boolean): void {
    const ward = this.interactables.find(item => item.id === 'sm_shrine_gate_ward');
    if (ward) {
      ward.promptText = isOpen
        ? '[E] Cổng Miếu Chuông (Đã giải phong ấn - Tiến vào)'
        : '[E] Kiểm tra Kết Giới Cổng Miếu (Phong ấn cổ xưa)';
    }
  }

  /**
   * C4-12-28: Vẽ hiệu ứng Kết Giới Cổng Miếu Chuông Phế Tích
   * - Khóa (isOpen = false): Màn kết giới năng lượng tím ma mị với ký hiệu cổ ngữ phong tỏa.
   * - Mở (isOpen = true): Màn năng lượng tan biến, để lại lối đi thông suốt với hào quang đồng cổ thanh bình.
   */
  public renderShrineWardBarrier(x: number, y: number, isOpen: boolean): void {
    if (!this.shrineWardVisual) return;
    this.shrineWardVisual.clear();

    if (!isOpen) {
      // Màn kết giới tím ma mị bao phủ lối đi (y - 20 .. y + 20)
      this.shrineWardVisual.fillStyle(0x8e44ad, 0.45);
      this.shrineWardVisual.fillRect(x - 4, y - 24, 8, 48);

      // Viền năng lượng tím sáng
      this.shrineWardVisual.lineStyle(2, 0xbb86fc, 0.9);
      this.shrineWardVisual.strokeRect(x - 4, y - 24, 8, 48);

      // Lõi năng lượng trung tâm
      this.shrineWardVisual.fillStyle(0xdda0dd, 0.7);
      this.shrineWardVisual.fillRect(x - 1, y - 20, 2, 40);

      // Ký hiệu 3 phong ấn cổ ngữ trên màn chắn
      this.shrineWardVisual.fillStyle(0xffffff, 0.9);
      this.shrineWardVisual.fillCircle(x, y - 12, 3); // Biểu tượng Trăng
      this.shrineWardVisual.fillCircle(x, y, 3);      // Biểu tượng Rễ
      this.shrineWardVisual.fillCircle(x, y + 12, 3); // Biểu tượng Mắt
    } else {
      // Khi đã mở: Màn kết giới tan biến, để lại 2 vệt sáng hoàng kim đồng dịu nhẹ dưới chân cột đá
      this.shrineWardVisual.fillStyle(0xd4af37, 0.4);
      this.shrineWardVisual.fillEllipse(x, y - 20, 16, 6);
      this.shrineWardVisual.fillEllipse(x, y + 20, 16, 6);
      this.shrineWardVisual.lineStyle(1, 0xf1c40f, 0.6);
      this.shrineWardVisual.strokeEllipse(x, y - 20, 16, 6);
      this.shrineWardVisual.strokeEllipse(x, y + 20, 16, 6);
    }
  }

  /**
   * C4-12-03: Vẽ pixel-art hiển thị Cổng Đông làng Bellhollow
   * - Khóa (isOpen = false): Hàng rào gỗ sồi kiên cố, xà ngang nẹp sắt, xích sắt quấn quanh và ổ khóa đồng niêm phong.
   * - Mở (isOpen = true): Cánh cổng gập áp sát hai bên trụ đá, xích khóa tháo rời, ánh sáng đèn lồng rọi thông suốt lối đi.
   */
  private renderEastGateBarrier(gateX: number, roadY: number, isOpen: boolean): void {
    if (!this.eastGateVisual) {
      this.eastGateVisual = this.scene.add.graphics();
    }
    this.eastGateVisual.clear();
    this.eastGateVisual.setDepth(roadY - 2);

    if (!isOpen) {
      // --- TRẠNG THÁI CỔNG ĐÓNG / KHÓA CHẶT (LOCKED) ---
      // 1. Bóng đổ nền đất dưới chân hàng rào cổng
      this.eastGateVisual.fillStyle(0x0a0e0c, 0.45);
      this.eastGateVisual.fillRect(gateX - 7, roadY - 37, 14, 74);

      // 2. Tấm ván gỗ sồi kiên cố cánh Bắc (y = 244..280)
      this.eastGateVisual.fillStyle(0x1a120b, 1);
      this.eastGateVisual.fillRect(gateX - 6, roadY - 36, 12, 36);
      this.eastGateVisual.fillStyle(0x382417, 1);
      this.eastGateVisual.fillRect(gateX - 5, roadY - 35, 10, 34);
      // Khe nẹp gỗ
      this.eastGateVisual.fillStyle(0x23170e, 1);
      this.eastGateVisual.fillRect(gateX - 1, roadY - 35, 2, 34);
      // Viền sáng vân gỗ
      this.eastGateVisual.fillStyle(0x4d3322, 1);
      this.eastGateVisual.fillRect(gateX - 4, roadY - 34, 2, 32);

      // 3. Tấm ván gỗ sồi kiên cố cánh Nam (y = 282..316)
      this.eastGateVisual.fillStyle(0x1a120b, 1);
      this.eastGateVisual.fillRect(gateX - 6, roadY + 1, 12, 35);
      this.eastGateVisual.fillStyle(0x382417, 1);
      this.eastGateVisual.fillRect(gateX - 5, roadY + 2, 10, 33);
      this.eastGateVisual.fillStyle(0x23170e, 1);
      this.eastGateVisual.fillRect(gateX - 1, roadY + 2, 2, 33);
      this.eastGateVisual.fillStyle(0x4d3322, 1);
      this.eastGateVisual.fillRect(gateX + 2, roadY + 3, 2, 31);

      // 4. Thanh giằng ngang gỗ gia cố (Horizontal Crossbeams)
      // Xà ngang trên (y = roadY - 26)
      this.eastGateVisual.fillStyle(0x22160d, 1);
      this.eastGateVisual.fillRect(gateX - 8, roadY - 27, 16, 6);
      this.eastGateVisual.fillStyle(0x422a1a, 1);
      this.eastGateVisual.fillRect(gateX - 7, roadY - 26, 14, 4);
      // Xà ngang giữa (y = roadY - 3..roadY + 3)
      this.eastGateVisual.fillStyle(0x22160d, 1);
      this.eastGateVisual.fillRect(gateX - 8, roadY - 3, 16, 6);
      this.eastGateVisual.fillStyle(0x422a1a, 1);
      this.eastGateVisual.fillRect(gateX - 7, roadY - 2, 14, 4);
      // Xà ngang dưới (y = roadY + 24)
      this.eastGateVisual.fillStyle(0x22160d, 1);
      this.eastGateVisual.fillRect(gateX - 8, roadY + 23, 16, 6);
      this.eastGateVisual.fillStyle(0x422a1a, 1);
      this.eastGateVisual.fillRect(gateX - 7, roadY + 24, 14, 4);

      // 5. Thanh chéo gia cố Z-brace cánh Bắc và Nam
      this.eastGateVisual.lineStyle(2, 0x2b1c11, 1);
      this.eastGateVisual.lineBetween(gateX - 5, roadY - 24, gateX + 4, roadY - 5);
      this.eastGateVisual.lineStyle(1, 0x4d3322, 0.9);
      this.eastGateVisual.lineBetween(gateX - 4, roadY - 24, gateX + 3, roadY - 5);

      this.eastGateVisual.lineStyle(2, 0x2b1c11, 1);
      this.eastGateVisual.lineBetween(gateX - 5, roadY + 5, gateX + 4, roadY + 23);
      this.eastGateVisual.lineStyle(1, 0x4d3322, 0.9);
      this.eastGateVisual.lineBetween(gateX - 4, roadY + 5, gateX + 3, roadY + 23);

      // 6. Bản lề sắt đúc rèn đen gắn vào hai trụ cổng
      this.eastGateVisual.fillStyle(0x1a2128, 1);
      this.eastGateVisual.fillRect(gateX - 9, roadY - 30, 4, 4);
      this.eastGateVisual.fillRect(gateX - 9, roadY + 26, 4, 4);
      this.eastGateVisual.fillStyle(0x5a6775, 1);
      this.eastGateVisual.fillRect(gateX - 8, roadY - 29, 2, 2);
      this.eastGateVisual.fillRect(gateX - 8, roadY + 27, 2, 2);

      // 7. Xích sắt quấn quanh và Ổ khóa đồng niêm phong (padlock & chain)
      this.eastGateVisual.fillStyle(0x2c353e, 1);
      this.eastGateVisual.fillRect(gateX - 7, roadY - 6, 14, 3);
      this.eastGateVisual.fillRect(gateX - 7, roadY + 3, 14, 3);
      this.eastGateVisual.fillStyle(0x616e7d, 1);
      this.eastGateVisual.fillRect(gateX - 6, roadY - 5, 3, 1);
      this.eastGateVisual.fillRect(gateX, roadY - 5, 3, 1);
      this.eastGateVisual.fillRect(gateX - 4, roadY + 4, 3, 1);
      this.eastGateVisual.fillRect(gateX + 2, roadY + 4, 3, 1);

      // Càng khóa đồng chữ U
      this.eastGateVisual.lineStyle(2, 0x8a6d3b, 1);
      this.eastGateVisual.strokeCircle(gateX, roadY - 3, 4);

      // Thân ổ khóa đồng đúc hình chữ nhật
      this.eastGateVisual.fillStyle(0x8a6d3b, 1);
      this.eastGateVisual.fillRect(gateX - 5, roadY - 2, 10, 8);
      this.eastGateVisual.fillStyle(0xd4af37, 1);
      this.eastGateVisual.fillRect(gateX - 4, roadY - 1, 8, 6);
      this.eastGateVisual.fillStyle(0x1a120b, 1);
      this.eastGateVisual.fillRect(gateX - 1, roadY + 1, 2, 3); // Lỗ tra chìa khóa

      // 8. Đốm rêu xanh rừng rậm bám chân cổng
      this.eastGateVisual.fillStyle(0x2d4624, 0.9);
      this.eastGateVisual.fillRect(gateX - 6, roadY - 36, 4, 3);
      this.eastGateVisual.fillRect(gateX + 2, roadY + 33, 4, 3);
      this.eastGateVisual.fillStyle(0x476d39, 0.85);
      this.eastGateVisual.fillRect(gateX - 5, roadY - 35, 2, 2);
      this.eastGateVisual.fillRect(gateX + 3, roadY + 34, 2, 2);

      // 9. Dấu ấn niêm phong cấm cổ ngữ màu đỏ sẫm mờ ảo
      this.eastGateVisual.fillStyle(0x8b0000, 0.65);
      this.eastGateVisual.fillCircle(gateX, roadY - 14, 4);
      this.eastGateVisual.fillStyle(0xff4d4d, 0.45);
      this.eastGateVisual.fillCircle(gateX, roadY - 14, 2);
    } else {
      // --- TRẠNG THÁI CỔNG MỞ RỘNG (UNLOCKED) ---
      // 1. Ánh sáng vàng ấm từ đèn lồng rọi qua lối đi thông thoáng
      this.eastGateVisual.fillStyle(0xf39c12, 0.15);
      this.eastGateVisual.fillEllipse(gateX + 10, roadY, 56, 32);
      this.eastGateVisual.fillStyle(0xfef9e7, 0.08);
      this.eastGateVisual.fillEllipse(gateX + 6, roadY, 30, 20);

      // 2. Cánh cổng Bắc được gập mở ép sát về phía trụ cổng Bắc (y: 242..260)
      this.eastGateVisual.fillStyle(0x0a0e0c, 0.35);
      this.eastGateVisual.fillEllipse(gateX + 6, roadY - 26, 14, 6);
      this.eastGateVisual.fillStyle(0x1a120b, 1);
      this.eastGateVisual.fillRect(gateX - 2, roadY - 36, 10, 18);
      this.eastGateVisual.fillStyle(0x382417, 1);
      this.eastGateVisual.fillRect(gateX - 1, roadY - 35, 8, 16);
      this.eastGateVisual.fillStyle(0x4d3322, 1);
      this.eastGateVisual.fillRect(gateX, roadY - 34, 2, 14);
      // Xà nẹp bản lề mở
      this.eastGateVisual.fillStyle(0x22160d, 1);
      this.eastGateVisual.fillRect(gateX - 3, roadY - 32, 12, 3);
      this.eastGateVisual.fillStyle(0x5a6775, 1);
      this.eastGateVisual.fillRect(gateX - 4, roadY - 32, 2, 3);

      // 3. Cánh cổng Nam được gập mở ép sát về phía trụ cổng Nam (y: 300..318)
      this.eastGateVisual.fillStyle(0x0a0e0c, 0.35);
      this.eastGateVisual.fillEllipse(gateX + 6, roadY + 26, 14, 6);
      this.eastGateVisual.fillStyle(0x1a120b, 1);
      this.eastGateVisual.fillRect(gateX - 2, roadY + 18, 10, 18);
      this.eastGateVisual.fillStyle(0x382417, 1);
      this.eastGateVisual.fillRect(gateX - 1, roadY + 19, 8, 16);
      this.eastGateVisual.fillStyle(0x4d3322, 1);
      this.eastGateVisual.fillRect(gateX, roadY + 20, 2, 14);
      // Xà nẹp bản lề mở
      this.eastGateVisual.fillStyle(0x22160d, 1);
      this.eastGateVisual.fillRect(gateX - 3, roadY + 29, 12, 3);
      this.eastGateVisual.fillStyle(0x5a6775, 1);
      this.eastGateVisual.fillRect(gateX - 4, roadY + 29, 2, 3);

      // 4. Xích sắt và ổ khóa đã tháo bỏ, treo buông lơi bên cạnh trụ Bắc
      this.eastGateVisual.fillStyle(0x5a6775, 0.8);
      this.eastGateVisual.fillRect(gateX - 6, roadY - 20, 2, 8);
      this.eastGateVisual.fillStyle(0xd4af37, 0.85);
      this.eastGateVisual.fillRect(gateX - 8, roadY - 14, 5, 5);

      // 5. Vệt bụi đất thông suốt trên lòng đường (y: 262..298 là hoàn toàn trống trải!)
      this.eastGateVisual.fillStyle(0x534335, 0.4);
      this.eastGateVisual.fillRect(gateX - 8, roadY - 14, 16, 28);
    }
  }

  /**
   * C4-12-18A (Mục 2C): Tăng mật độ cây cổ thụ đa kích thước (tree_oak_1..3, tree_dead, hollow_tree),
   * bụi rậm (bush_dense_1..2), cành cây khô, dương xỉ và hoa dại dọc ranh giới làng & quanh các cụm nhà.
   * Phân bố theo cụm tự nhiên (có khoảng dày, khoảng thưa) và chừa trống hoàn toàn mọi đường đi, NPC & mỏ tài nguyên.
   */
  private createBellhollowVegetation(): void {
    const placeVariantTree = (
      x: number,
      y: number,
      variant: 'oak1' | 'oak2' | 'oak3' | 'dead' | 'hollow' | 'pine' | 'oak' | 'willow',
      scale: number = 1.0,
      tint: number = 0xffffff,
      withCollider: boolean = true
    ) => {
      // HW-DEV05-Q6 (M2): Đồng bộ 100% cây xanh Bellhollow sang Split Tree Gothic sắc nét (xóa mixel cây tròn phẳng)
      if (variant !== 'dead' && variant !== 'hollow' && this.scene.textures?.exists(ATLAS_RESURRECTED_PROPS)) {
        const splitVariant: 'moss_tall' | 'forest_tall' | 'moss_broad' | 'forest_broad' | 'moss_gnarled' | 'forest_gnarled' | 'moss_slender' | 'moss_medium' =
          variant === 'oak2' || variant === 'pine'
            ? 'moss_slender'
            : variant === 'oak3' || variant === 'willow'
              ? 'moss_gnarled'
              : (Math.abs(Math.floor(x + y)) % 2 === 0 ? 'moss_tall' : 'forest_broad');
        const normalizedScale = Phaser.Math.Clamp(scale * 0.78, 0.76, 0.94);
        this.placeResurrectedSplitTree(x, y, splitVariant, normalizedScale, tint === 0xffffff ? this.getBiomeTreeTint('bellhollow') : tint, withCollider, y >= 530);
        return;
      }

      if (this.hasNearbyTree(x, y, 24)) return;
      this.placedTreeCoords.push({ x, y });

      const key = variant === 'hollow' ? SPRITE_HOLLOW_TREE : SPRITE_TREE_WITHERED_GNARLED_V15;
      const fallbackKey = variant === 'hollow' ? SPRITE_HOLLOW_TREE : SPRITE_TREE_DEAD;
      const rx = Math.round(x);
      const ry = Math.round(y);
      const tree = this.safeAddImage(rx, ry, key, fallbackKey);
      tree.setScale(variant === 'dead' ? scale * 0.95 : scale * 0.92);
      tree.setOrigin(0.5, 1.0);
      tree.setTint(tint !== 0xffffff ? tint : 0xa0aca2);
      tree.setDepth(ry);
      this.registerCullable(tree, rx, ry, 105);
      this.registerOccluder(tree, 0.38, ry);

      if (withCollider) {
        this.createStaticBoxColliderCentered(rx, ry - 4, 18, 10, 'Gốc Cây Rừng V1.5');
      }
    };

    const placeBush = (x: number, y: number, scale: number = 1.0, tint: number = 0xffffff) => {
      const bushKey = Math.floor(x + y) % 2 === 0 ? SPRITE_BUSH_DENSE_1 : SPRITE_BUSH_DENSE_2;
      const bush = this.scene.add.image(x, y, bushKey);
      bush.setScale(scale);
      bush.setOrigin(0.5, 1.0);
      if (tint !== 0xffffff) {
        bush.setTint(tint);
      }
      bush.setDepth(y);
      this.registerCullable(bush, x, y, 40);
    };

    // =========================================================================
    // 1. DẢI RỪNG BIÊN GIỚI PHÍA BẮC (North Woodland Rim: y <= 36, sau tường rào, không che nhà)
    // =========================================================================
    const northRimTrees: Array<{ x: number; y: number; v: 'oak1' | 'oak2' | 'oak3' | 'dead' | 'hollow'; s: number; t: number; c: boolean }> = [
      { x: 504, y: 34, v: 'oak2', s: 1.08, t: 0xc8d6c2, c: false },
      { x: 556, y: 24, v: 'oak1', s: 1.15, t: 0xb8ccb2, c: false },
      { x: 604, y: 36, v: 'oak3', s: 0.94, t: 0xd4e2ce, c: false },
      { x: 794, y: 30, v: 'oak1', s: 1.12, t: 0xc2d4bc, c: false },
      { x: 846, y: 22, v: 'oak3', s: 0.96, t: 0xb0c4aa, c: false },
      { x: 886, y: 34, v: 'oak2', s: 0.92, t: 0xd0dec8, c: false },
      { x: 1068, y: 32, v: 'oak2', s: 1.05, t: 0xc8d8c0, c: false },
      { x: 1126, y: 22, v: 'oak1', s: 1.18, t: 0xb4c8ae, c: false },
      { x: 1184, y: 36, v: 'oak3', s: 0.95, t: 0xcadac4, c: false },
      { x: 1246, y: 26, v: 'oak1', s: 1.14, t: 0xaec2a8, c: false },
      { x: 1308, y: 36, v: 'dead', s: 1.05, t: 0xb8c0b8, c: false },
      { x: 1364, y: 28, v: 'oak2', s: 1.16, t: 0xa8bc9e, c: false },
      { x: 1424, y: 36, v: 'oak3', s: 1.02, t: 0xb8ccb0, c: false },
      { x: 1492, y: 25, v: 'oak1', s: 1.20, t: 0x9eb296, c: false },
      { x: 1554, y: 35, v: 'oak2', s: 1.10, t: 0xa4b89c, c: false }
    ];
    for (const tr of northRimTrees) {
      placeVariantTree(tr.x, tr.y, tr.v, tr.s, tr.t, tr.c);
    }
    // HW-V16-C02: Bổ sung rặng thông/sồi phân tầng LAB-01 ngoài mép Bắc-Đông để tạo chiều sâu rừng bao quanh làng
    this.placeResurrectedSplitTree(660, 26, 'moss_tall', 0.85, 0xc2d2bc, false, false);
    this.placeResurrectedSplitTree(738, 22, 'forest_broad', 0.82, 0xb8cab2, false, false);
    this.placeResurrectedSplitTree(972, 24, 'moss_tall', 0.86, 0xbcd0b8, false, false);
    this.placeResurrectedSplitTree(1018, 32, 'moss_slender', 0.82, 0xc0d2bc, false, false);
    this.placeResurrectedSplitTree(1522, 174, 'moss_tall', 0.88, 0x9cb098, false, false);
    this.placeResurrectedSplitTree(1548, 368, 'forest_gnarled', 0.84, 0x9ab094, false, false);

    // =========================================================================
    // 2. V15-61: DỌN SẠCH 100% CÂY BÊN TRONG KHU DÂN CƯ & QUẢNG TRƯỜNG LÀNG BELLHOLLOW
    // Tuyệt đối không để cây che trước cửa nhà dân, lò rèn Bram, nhà Neris, tháp chuông hay đè lên NPC
    // =========================================================================
    const villageInteriorTrees: Array<{ x: number; y: number; v: 'oak1' | 'oak2' | 'oak3' | 'dead' | 'hollow'; s: number; t: number }> = [];
    for (const tr of villageInteriorTrees) {
      placeVariantTree(tr.x, tr.y, tr.v, tr.s, tr.t, true);
    }

    // =========================================================================
    // 3. DẢI RỪNG BIÊN GIỚI PHÍA NAM (South Woodland Rim: y >= 540, sau hàng rào Nam)
    // =========================================================================
    const southRimTrees: Array<{ x: number; y: number; v: 'oak1' | 'oak2' | 'oak3' | 'dead'; s: number; t: number }> = [
      { x: 518, y: 544, v: 'oak1', s: 1.12, t: 0xb4c8ae },
      { x: 574, y: 554, v: 'oak2', s: 1.02, t: 0xb8ccb0 },
      { x: 586, y: 552, v: 'oak3', s: 0.98, t: 0xc2d4bc },
      { x: 728, y: 556, v: 'oak1', s: 1.14, t: 0xaec2a8 },
      { x: 804, y: 544, v: 'oak3', s: 0.96, t: 0xc4d6be },
      { x: 882, y: 558, v: 'oak2', s: 1.10, t: 0xb6caa8 },
      { x: 958, y: 540, v: 'oak1', s: 1.12, t: 0xb0c4aa },
      { x: 1038, y: 556, v: 'oak3', s: 1.00, t: 0xbcccb4 },
      { x: 1118, y: 544, v: 'oak2', s: 1.08, t: 0xb2c6ac },
      { x: 1308, y: 558, v: 'dead', s: 1.10, t: 0xb4bcb4 },
      { x: 1276, y: 542, v: 'oak1', s: 1.16, t: 0xa6ba9e },
      { x: 1358, y: 556, v: 'oak2', s: 1.10, t: 0xa2b69a },
      { x: 1436, y: 540, v: 'oak3', s: 1.04, t: 0x9eb296 },
      { x: 1512, y: 554, v: 'oak1', s: 1.18, t: 0x96aa90 }
    ];
    for (const tr of southRimTrees) {
      placeVariantTree(tr.x, tr.y, tr.v, tr.s, tr.t, false);
    }

    // =========================================================================
    // 4. BỤI RẬM TỰ NHIÊN QUANH LÀNG (Đã dọn sạch các bụi đè lên lò rèn Bram & nồi Neris)
    // BUG-048 / HW-BUG-#1: Đã xóa chính xác 3 bụi cây cản trở quanh nhà Edda tại (1048, 94), (1084, 162), (1204, 204)
    // =========================================================================
    const bushPlacements: Array<{ x: number; y: number; s: number; t: number }> = [
      { x: 490, y: 168, s: 0.85, t: 0xc8dac2 },
      { x: 618, y: 122, s: 0.82, t: 0xd4e4ce },
      { x: 774, y: 104, s: 0.80, t: 0xd4e4ce },
      { x: 896, y: 86, s: 0.85, t: 0xcadac4 },
      { x: 1352, y: 214, s: 0.95, t: 0xaec2a6 },
      { x: 1418, y: 222, s: 0.88, t: 0xa8bc9e },
      { x: 1518, y: 224, s: 0.92, t: 0x9eb296 },
      { x: 510, y: 312, s: 0.84, t: 0xcadac4 },
      { x: 878, y: 452, s: 0.84, t: 0xcfdcc8 },
      { x: 1018, y: 468, s: 0.82, t: 0xc8dac2 },
      { x: 1152, y: 466, s: 0.90, t: 0xc2d4bc },
      { x: 1475, y: 410, s: 0.94, t: 0xaec2a6 }, // HW-BUG-#5: Dời khỏi (1416, 348) để nhường vị trí xưởng Bram mới
      { x: 1516, y: 344, s: 0.96, t: 0x9eb296 }
    ];
    for (const bp of bushPlacements) {
      placeBush(bp.x, bp.y, bp.s, bp.t);
    }
    // HW-V16-C02: Bụi rậm & đá rêu đơn khối sạch tại rìa Cổng Đông & góc tường (không chắn lối đi)
    this.placeResurrectedProp(1450, 214, 'rock_moss_outcrop_1', { scale: 0.62, tint: 0x9eb09e });
    this.createRock(1456, 352, 28, 16);
    this.placeResurrectedProp(772, 200, 'bush_moss_5', { scale: 0.84, tint: 0xbfd0ba });
    this.placeResurrectedProp(966, 364, 'bush_moss_1', { scale: 0.84, tint: 0xbacaba });

    // 5. Cành cây khô, khúc gỗ mục phủ rêu & cụm hoa/cỏ ven rừng (1 đối tượng Graphics nhẹ duy nhất ở depth -90)
    const floorFlora = this.scene.add.graphics();
    const fallenBranches = [
      { x: 590, y: 164, w: 16, h: 4 },
      { x: 806, y: 174, w: 14, h: 3 },
      { x: 1138, y: 196, w: 18, h: 4 },
      { x: 1268, y: 218, w: 20, h: 4 },
      { x: 1396, y: 230, w: 18, h: 4 },
      { x: 1250, y: 350, w: 20, h: 4 }, // HW-BUG-#5: Dời khỏi (1364, 340) sang bãi đất cũ để nhường nền móng xưởng Bram mới
      { x: 1218, y: 352, w: 16, h: 4 },
      { x: 684, y: 458, w: 18, h: 4 }
    ];
    for (const fb of fallenBranches) {
      floorFlora.fillStyle(0x0a0e0c, 0.4);
      floorFlora.fillRect(fb.x - 1, fb.y + 2, fb.w + 2, fb.h);
      floorFlora.fillStyle(0x4a321f, 1);
      floorFlora.fillRect(fb.x, fb.y, fb.w, fb.h);
      floorFlora.fillStyle(0x63442b, 1);
      floorFlora.fillRect(fb.x + 2, fb.y, fb.w - 4, 1);
      // Rêu xanh bám trên khúc gỗ mục
      floorFlora.fillStyle(0x3b5e31, 1);
      floorFlora.fillRect(fb.x + 4, fb.y + 1, 6, 2);
    }
    floorFlora.setDepth(DEPTH_GROUND_FLORA);

    // V15-11: Rải thảm decal mặt đất (sỏi đá, lá mùa thu, cỏ dại, dương xỉ, nấm phát sáng, vũng nước)
    this.createBellhollowGroundDecals();
  }

  /**
   * V15-11: Rải thảm thực vật nền và decal mặt đất tự nhiên cho Làng Bellhollow
   * Không có va chạm, tô điểm cho đường đi, chân tường nhà và các góc cây.
   */
  private createBellhollowGroundDecals(): void {
    // 1. Sỏi đá ven mép đường đá cuội và đường đất (DEPTH_GROUND_STONES)
    const stones = [
      { x: 535, y: 242, s: 0.9 },
      { x: 610, y: 236, s: 1.0 },
      { x: 745, y: 246, s: 1.0 },
      { x: 825, y: 252, s: 0.95 },
      { x: 940, y: 238, s: 1.0 },
      { x: 1045, y: 258, s: 0.9 },
      { x: 1140, y: 268, s: 1.05 },
      { x: 1260, y: 278, s: 0.95 },
      { x: 1390, y: 272, s: 1.0 },
      { x: 710, y: 195, s: 0.85 }, // Lối rẽ vào nhà Edda
      { x: 960, y: 185, s: 0.85 }, // Lối rẽ vào nhà Neris
      { x: 1145, y: 340, s: 0.9 }  // Lối rẽ vào xưởng rèn Bram
    ];
    for (const st of stones) {
      this.createGroundDecal(st.x, st.y, SPRITE_DECAL_PEBBLES_STONES_V15, st.s, 0.92);
    }

    // 2. Lá rụng mùa thu sương lạnh rải rác trên nền đất và rìa đường (DEPTH_GROUND_TURF)
    const autumnLeaves = [
      { x: 565, y: 228, s: 0.9 },
      { x: 690, y: 255, s: 1.0 },
      { x: 870, y: 238, s: 0.95 },
      { x: 1005, y: 268, s: 1.0 },
      { x: 1120, y: 252, s: 0.9 },
      { x: 1240, y: 284, s: 0.95 },
      { x: 1370, y: 265, s: 1.0 },
      { x: 630, y: 140, s: 0.85 },
      { x: 1060, y: 160, s: 0.85 },
      { x: 1310, y: 350, s: 0.9 }
    ];
    for (const lf of autumnLeaves) {
      this.createGroundDecal(lf.x, lf.y, SPRITE_DECAL_AUTUMN_LEAVES_V15, lf.s, 0.88);
    }

    // 3. Cụm cỏ dại ven bờ rào, chân tường và gốc cây (DEPTH_GROUND_FLORA)
    const wildGrass = [
      { x: 482, y: 196, s: 0.95 },
      { x: 512, y: 278, s: 1.0 },
      { x: 668, y: 362, s: 0.9 },
      { x: 752, y: 368, s: 0.95 },
      { x: 932, y: 162, s: 1.0 },
      { x: 1018, y: 166, s: 0.9 },
      { x: 1108, y: 396, s: 1.05 },
      { x: 1222, y: 412, s: 0.95 },
      { x: 792, y: 95, s: 1.0 },
      { x: 1170, y: 88, s: 0.9 },
      { x: 1440, y: 92, s: 1.0 }
    ];
    for (const wg of wildGrass) {
      this.createGroundDecal(wg.x, wg.y, SPRITE_DECAL_WILD_GRASS_V15, wg.s, 0.95);
    }

    // 4. Cụm dương xỉ râm mát ven chân rừng Bắc & Nam (DEPTH_GROUND_FLORA)
    const ferns = [
      { x: 528, y: 96, s: 0.95 },
      { x: 618, y: 88, s: 1.0 },
      { x: 812, y: 78, s: 0.9 },
      { x: 902, y: 82, s: 1.05 },
      { x: 1098, y: 76, s: 0.9 },
      { x: 1208, y: 92, s: 1.0 },
      { x: 1332, y: 96, s: 0.95 },
      { x: 1448, y: 86, s: 1.0 },
      { x: 560, y: 504, s: 0.95 },
      { x: 840, y: 508, s: 1.0 },
      { x: 1150, y: 506, s: 0.95 },
      { x: 1400, y: 502, s: 1.0 }
    ];
    for (const fn of ferns) {
      this.createGroundDecal(fn.x, fn.y, SPRITE_DECAL_FERN_CLUSTER_V15, fn.s, 0.92);
    }

    // 5. HW-V16-C02: Dời nấm phát sáng ra thảm cỏ râm mát & gốc cây ven rìa (không mọc trên gạch lát quảng trường)
    const glowingMushrooms = [
      { x: 504, y: 128, s: 0.9 },
      { x: 598, y: 368, s: 0.85 },
      { x: 982, y: 86, s: 0.95 },
      { x: 1048, y: 462, s: 0.9 },
      { x: 1282, y: 86, s: 0.85 },
      { x: 1396, y: 514, s: 0.9 }
    ];
    for (const gm of glowingMushrooms) {
      this.createGroundDecal(gm.x, gm.y, SPRITE_DECAL_GLOWING_MUSHROOMS_V15, gm.s, 0.92);
    }

    // 6. Vũng nước đầm lầy dời ra rãnh thoát nước bùn cỏ phía đông (tránh đặt giữa sân gạch đá)
    const puddles = [
      { x: 1310, y: 526, s: 0.85, a: 0.75 },
      { x: 1475, y: 332, s: 0.92, a: 0.82 }
    ];
    for (const pd of puddles) {
      this.createGroundDecal(pd.x, pd.y, SPRITE_DECAL_SWAMP_PUDDLE_V15, pd.s, pd.a);
    }
  }

  /**
   * C4-12-18A (Mục 2F): Hiệu ứng sương mù khí quyển nhiều tầng dọc theo ranh giới tiếp giáp rừng
   * của làng Bellhollow, dày và tối dần về phía lối vào rừng Outer Woods (Cổng Đông x: 1300..1600).
   * Tái sử dụng hoàn toàn texture SPRITE_FOG_SMOOTH (512×256) sẵn có, tuyệt đối không vẽ lại mỗi frame.
   */
  private createBellhollowBoundaryFog(): void {
    if (!this.scene.textures.exists(SPRITE_FOG_SMOOTH)) return;

    const addBoundaryMist = (
      x: number,
      y: number,
      scaleX: number,
      scaleY: number,
      alpha: number,
      tint: number,
      _depth: number = DEPTH_GROUND_MIST,
      driftX: number = 22,
      duration: number = 7200
    ) => {
      const mist = this.scene.add.image(x, y, SPRITE_FOG_SMOOTH);
      mist.setOrigin(0.5, 0.5);
      mist.setScale(scaleX, scaleY);
      mist.setAlpha(alpha);
      mist.setTint(tint);
      mist.setDepth(DEPTH_GROUND_MIST); // C4-12-30: Sương mù ranh giới ở depth -65 (trên nền đất, tuyệt đối không che người chơi, NPC, bảng tên hay tương tác)
      this.registerCullable(mist, x, y, 120);

      if (this.scene.tweens && driftX > 0) {
        this.scene.tweens.add({
          targets: mist,
          x: x + driftX,
          alpha: Math.max(0.08, alpha - 0.06),
          duration,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut'
        });
      }
    };

    // 1. Lớp sương mù nhẹ phảng phất dọc bìa rừng phía Bắc (y ~ 18..48) & phía Nam (y ~ 515..555)
    // Giữ vùng Quảng Trường Trung Tâm (x: 640..1080, y: 90..440) hoàn toàn trong trẻo, sắc nét!
    addBoundaryMist(640, 22, 1.15, 0.55, 0.20, 0x8ea39b, 600, 18, 6800);
    addBoundaryMist(980, 18, 1.25, 0.55, 0.22, 0x829992, 600, 24, 7600);
    addBoundaryMist(1320, 26, 1.30, 0.65, 0.28, 0x5c706b, 600, 20, 7100);

    addBoundaryMist(660, 535, 1.20, 0.60, 0.22, 0x829992, 600, 20, 7400);
    addBoundaryMist(1020, 540, 1.25, 0.60, 0.24, 0x768c86, 600, 22, 7900);
    addBoundaryMist(1360, 530, 1.30, 0.68, 0.30, 0x4f615d, 600, 18, 6900);

    // 2. C4-13-06: Sương mù ranh giới Cổng Tây được hòa trộn mềm mịn (BlendMode SCREEN, loại bỏ khối elip xám bất thường)
    // Giữ vùng giao cắt Cổng Tây tự nhiên, không tạo hình thoi/viên nang xám trên thảm cỏ
    addBoundaryMist(480, 140, 1.10, 0.45, 0.12, 0x5c706b, 580, 10, 6400);
    addBoundaryMist(480, 360, 1.10, 0.45, 0.12, 0x5c706b, 580, 10, 6600);

    // 3. Màn sương rừng dày và tối dần về phía Lối Vào Rừng Outer Woods (Cổng Đông x: 1280..1620)
    // Tầng ngoài (x ~ 1320): sương xám lục nhạt bắt đầu phủ lên đường rừng
    addBoundaryMist(1330, 175, 0.90, 0.85, 0.24, 0x526662, 590, 16, 6500);
    addBoundaryMist(1330, 520, 0.90, 0.85, 0.24, 0x526662, 590, 16, 6700); // HW-BUG-#5: Dời xuống sát hàng rào Nam tránh che lò than hồng Bram

    // Tầng giữa quanh Cổng Đông "Rừng Ngoại Vi →" (x ~ 1460..1500): sương rừng sẫm màu bao quanh vòm cổng
    addBoundaryMist(1465, 185, 0.95, 0.95, 0.34, 0x2c3b39, 610, 14, 5800);
    addBoundaryMist(1465, 385, 0.95, 0.95, 0.34, 0x2c3b39, 610, 14, 6100);
    addBoundaryMist(1510, 280, 0.82, 0.78, 0.28, 0x23302e, 615, 12, 5400);

    // Tầng sâu sát vạch chuyển vùng Outer Woods / The Crooked Path (x ~ 1575..1620): sương đêm dày & tối thẫm
    addBoundaryMist(1585, 210, 0.95, 1.05, 0.46, 0x141d1c, 620, 10, 5200);
    addBoundaryMist(1585, 355, 0.95, 1.05, 0.46, 0x141d1c, 620, 10, 5500);
    addBoundaryMist(1610, 280, 0.88, 0.95, 0.52, 0x0d1413, 625, 8, 4900);
  }

  /**
   * C4-13-06: Khởi tạo tảng đá / Cột mốc đá cổ pixel art sắc nét, thay thế hoàn toàn khối elip xám giữ chỗ.
   * Đồng bộ bóng đổ mờ mịn (alpha 0.25) và hitbox vật lý ẩn chuẩn xác.
   */
  private createRock(x: number, y: number, w: number, h: number): void {
    this.createRockAtFoot(x + w / 2, y + h - 2, w, h);
  }

  private createRockAtFoot(x: number, y: number, w: number, h: number, id = 'Tảng Đá'): void {
    // Preserve the clear approach to the Broken Bell Shrine.
    if (Math.hypot(x - 4500, y + 2 - h / 2 - 250) < 220) return;

    const isLarge = w >= 48 || h >= 30;
    const spriteKey = isLarge ? SPRITE_ROCK_LARGE : SPRITE_ROCK_MEDIUM;
    if (!this.scene.textures.exists(spriteKey)) return;

    const baseW = isLarge ? 32 : 24;
    const baseH = isLarge ? 30 : 20;
    const scale = Phaser.Math.Clamp(Math.max(w / baseW, h / baseH) * 0.75, 0.85, 1.4);
    // Opaque contact widths and last opaque rows of the authored atlas frames.
    const footWidth = Math.round((isLarge ? 22 : 14) * scale);
    const footHeight = Math.round((isLarge ? 9 : 7) * scale);
    this.placeFootAnchoredSprite(x, y, spriteKey, scale, isLarge ? 26 / 30 : 16 / 20).setName(id);
    const shadow = this.scene.add.graphics();
    shadow.fillStyle(0x000000, 0.25);
    shadow.fillEllipse(x, y - 1, footWidth * 1.2, Math.max(5, footHeight));
    shadow.setDepth(y - 1);
    this.registerCullable(shadow, x, y, footWidth);
    this.createStaticBoxCollider(x - footWidth / 2, y - footHeight, footWidth, footHeight, id);
  }

  private createMireWater(x: number, y: number, w: number, h: number): void {
    const water = this.scene.add.graphics();
    // 1. Bờ bùn lầy sũng nước ẩm ướt chuyển tiếp (Mud shoreline)
    water.fillStyle(0x221a14, 0.75);
    water.fillEllipse(x + w / 2, y + h / 2, w + 14, h + 10);
    water.fillStyle(0x19281e, 0.85);
    water.fillEllipse(x + w / 2, y + h / 2, w + 6, h + 4);

    // 2. Vùng nước lầy đục màu xanh rêu u tối (Murky swamp body)
    water.fillStyle(0x1a3328, 0.95);
    water.fillEllipse(x + w / 2, y + h / 2, w, h);

    // 3. Vực sâu giữa lòng nước lầy (Deep pool core)
    water.fillStyle(0x12241c, 0.95);
    water.fillEllipse(x + w / 2, y + h / 2, w * 0.75, h * 0.7);

    // 4. Viền mép nước phản quang mờ ảo và gợn sóng (Water ripples & highlight)
    water.lineStyle(1.5, 0x2d5241, 0.6);
    water.strokeEllipse(x + w / 2, y + h / 2, w * 0.88, h * 0.85);
    water.lineStyle(1, 0x41755d, 0.45);
    water.beginPath();
    water.arc(x + w / 2, y + h / 2 - 2, w * 0.35, Math.PI * 0.15, Math.PI * 0.85);
    water.strokePath();

    // 5. Thảm bèo tấm & tảo lục trôi nổi tự nhiên (Duckweed & moss specks)
    water.fillStyle(0x3e7a36, 0.75);
    water.fillCircle(x + w / 2 - w * 0.22, y + h / 2 - h * 0.15, 2);
    water.fillCircle(x + w / 2 - w * 0.18, y + h / 2 - h * 0.1, 1.5);
    water.fillCircle(x + w / 2 + w * 0.25, y + h / 2 + h * 0.12, 2.5);
    water.fillStyle(0x56a64b, 0.65);
    water.fillCircle(x + w / 2 + w * 0.28, y + h / 2 + h * 0.08, 1.5);
    water.fillCircle(x + w / 2 + 4, y + h / 2 + h * 0.22, 2);

    water.setDepth(DEPTH_GROUND_WATER);
    this.registerCullable(water, x + w / 2, y + h / 2, Math.max(w, h));

    this.createStaticBoxColliderCentered(x + w / 2, y + h / 2, Math.round(w * 0.75), Math.round(h * 0.65), 'Vùng Nước Sình Lầy');
  }

  /**
   * C4-12-24: Tạo Cột Đá Cổ Ngữ tương tác với vòng hào quang và hiệu ứng ánh sáng động.
   */
  private createRunestonePillar(x: number, y: number, runeName: string, glowColor: number): void {
    let pillarKey = SPRITE_PILLAR_MOON;
    let pillarId = 'pillar_moon';
    let color = glowColor || 0x5dade2;

    if (runeName.includes('Rễ') || runeName.includes('Root')) {
      pillarKey = SPRITE_PILLAR_ROOT;
      pillarId = 'pillar_root';
      color = glowColor || 0x58d68d;
    } else if (runeName.includes('Mắt') || runeName.includes('Eye')) {
      pillarKey = SPRITE_PILLAR_EYE;
      pillarId = 'pillar_eye';
      color = glowColor || 0xaf7ac5;
    }

    if (this.runestoneVisuals.has(pillarId)) {
      return;
    }

    // 1. Vòng hào quang chân đế & ký hiệu cổ ngữ
    const glowGraphics = this.scene.add.graphics();
    glowGraphics.fillStyle(color, 0.22);
    glowGraphics.fillEllipse(x, y + 4, 34, 15);
    glowGraphics.fillCircle(x, y - 28, 10);
    glowGraphics.setDepth(y - 2);

    // Hiệu ứng thở nhẹ nhàng khi ở trạng thái nghỉ
    if (this.scene.tweens) {
      this.scene.tweens.add({
        targets: glowGraphics,
        alpha: 0.38,
        duration: 1800 + Math.random() * 400,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });
    }

    // 2. Tia sáng năng lượng thiên giới vươn lên khi kích hoạt
    const beamGraphics = this.scene.add.graphics();
    beamGraphics.setDepth(650);
    beamGraphics.setAlpha(0);

    // 3. Sprite Cột Đá Cổ Ngữ (pixel art sắc nét)
    const pillar = this.safeAddImage(x, y, pillarKey);
    pillar.setOrigin(0.5, 0.85);
    pillar.setDepth(y);
    this.registerCullable(pillar, x, y, 60);
    this.registerCullable(glowGraphics, x, y, 60);
    this.registerCullable(beamGraphics, x, y, 60);

    // 4. Khối va chạm chân cột (16×12 px) - V15-40: Thu gọn hitbox sát đáy tiếp xúc chân đế, giải phóng lối đi lách góc
    this.createStaticBoxColliderCentered(x, y - 2, 16, 12, 'Cột Cổ Ngữ');

    // 5. Đăng ký vào sổ lưu trữ visual của WorldBuilder
    const entry: RunestoneVisualEntry = {
      id: pillarId,
      name: runeName,
      x,
      y,
      glowColor: color,
      sprite: pillar,
      glowGraphics,
      beamGraphics,
      isLit: false
    };
    this.runestoneVisuals.set(pillarId, entry);

    // Nếu câu đố đã giải từ trước (Savegame), khôi phục trạng thái phát sáng rực rỡ
    const isAlreadySolved = PlayerState.getInstance().hasFlag('mire_pillars_solved');
    if (isAlreadySolved) {
      this.setPillarLit(pillarId, true, false);
    }
  }

  /**
   * C4-12-24: Cập nhật trạng thái hiển thị phát sáng tức thì cho Cột Đá Cổ Ngữ.
   */
  public setPillarLit(pillarId: string, isLit: boolean, isFailed: boolean = false): void {
    const entry = this.runestoneVisuals.get(pillarId);
    if (!entry) return;

    entry.isLit = isLit;

    if (isFailed) {
      // Phản hồi lỗi: chớp đỏ và rung nhẹ
      entry.glowGraphics.clear();
      entry.glowGraphics.fillStyle(0xe74c3c, 0.85);
      entry.glowGraphics.fillEllipse(entry.x, entry.y + 4, 38, 18);
      entry.glowGraphics.fillCircle(entry.x, entry.y - 28, 16);
      entry.beamGraphics.setAlpha(0);

      if (this.scene.tweens) {
        this.scene.tweens.add({
          targets: entry.sprite,
          x: entry.x + 3,
          duration: 40,
          yoyo: true,
          repeat: 4,
          onComplete: () => {
            entry.sprite.x = entry.x;
            this.setPillarLit(pillarId, false, false);
          }
        });
      }
      return;
    }

    if (isLit) {
      // Hào quang sáng rực rỡ khi kích hoạt đúng thứ tự
      entry.glowGraphics.clear();
      entry.glowGraphics.fillStyle(entry.glowColor, 0.85);
      entry.glowGraphics.fillEllipse(entry.x, entry.y + 4, 40, 18);
      entry.glowGraphics.fillCircle(entry.x, entry.y - 28, 15);
      entry.glowGraphics.lineStyle(2, 0xffffff, 0.9);
      entry.glowGraphics.strokeCircle(entry.x, entry.y - 28, 15);

      // Cột tia sáng năng lượng
      entry.beamGraphics.clear();
      entry.beamGraphics.fillStyle(entry.glowColor, 0.45);
      entry.beamGraphics.fillRect(entry.x - 3, entry.y - 75, 6, 50);
      entry.beamGraphics.fillStyle(0xffffff, 0.75);
      entry.beamGraphics.fillRect(entry.x - 1, entry.y - 75, 2, 50);
      entry.beamGraphics.setAlpha(1);

      if (this.scene.tweens) {
        this.scene.tweens.add({
          targets: entry.beamGraphics,
          alpha: 0.65,
          duration: 900,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut'
        });
      }
    } else {
      // Trạng thái nghỉ ban đầu
      entry.glowGraphics.clear();
      entry.glowGraphics.fillStyle(entry.glowColor, 0.22);
      entry.glowGraphics.fillEllipse(entry.x, entry.y + 4, 34, 15);
      entry.glowGraphics.fillCircle(entry.x, entry.y - 28, 10);
      entry.beamGraphics.clear();
      entry.beamGraphics.setAlpha(0);
    }
  }

  /**
   * C4-12-24: Đặt lại trạng thái hào quang của tất cả các Cột Đá khi chọn sai thứ tự.
   */
  public resetAllPillars(): void {
    for (const [id] of this.runestoneVisuals) {
      this.setPillarLit(id, false, false);
    }
  }

  /**
   * C4-12-24: Kích hoạt toàn bộ hiệu ứng chúc mừng khi giải mã thành công Ba Cột Đá.
   */
  public triggerRunePuzzleSolvedCelebration(): void {
    for (const [id] of this.runestoneVisuals) {
      this.setPillarLit(id, true, false);
    }

    if (this.centralAltarGlow) {
      this.centralAltarGlow.clear();
      this.centralAltarGlow.fillStyle(0x38d8a2, 0.85);
      this.centralAltarGlow.fillEllipse(3520, 280, 52, 26);
      this.centralAltarGlow.lineStyle(2, 0xffffff, 0.95);
      this.centralAltarGlow.strokeEllipse(3520, 280, 52, 26);
    }

    if (this.centralAltarBeam) {
      this.centralAltarBeam.clear();
      this.centralAltarBeam.fillStyle(0x38d8a2, 0.5);
      this.centralAltarBeam.fillRect(3520 - 4, 280 - 110, 8, 110);
      this.centralAltarBeam.fillStyle(0xffffff, 0.85);
      this.centralAltarBeam.fillRect(3520 - 2, 280 - 110, 4, 110);
      this.centralAltarBeam.setAlpha(1);

      if (this.scene.tweens) {
        this.scene.tweens.add({
          targets: this.centralAltarBeam,
          alpha: 0.65,
          duration: 1200,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut'
        });
      }
    }
  }

  /**
   * C4-12-24: Tạo Bệ Thờ Trung Tâm Trận Địa (Stone Altar: stone_altar.png, 60×42 px).
   */
  private createStoneAltar(x: number, y: number): void {
    // Bóng bệ thờ trên mặt đá
    const shadow = this.scene.add.graphics();
    shadow.fillStyle(0x0c1214, 0.6);
    shadow.fillEllipse(x, y + 6, 68, 28);
    shadow.setDepth(y - 2);

    // Hào quang bệ thờ
    this.centralAltarGlow = this.scene.add.graphics();
    this.centralAltarGlow.fillStyle(0x38d8a2, 0.25);
    this.centralAltarGlow.fillEllipse(x, y + 2, 54, 22);
    this.centralAltarGlow.setDepth(y - 1);

    // Cột tia sáng trung tâm (khi giải thành công)
    this.centralAltarBeam = this.scene.add.graphics();
    this.centralAltarBeam.setDepth(600);

    // Sprite Bệ Thờ Cổ (stone_altar.png: 60×42 px)
    const altar = this.safeAddImage(x, y, SPRITE_STONE_ALTAR);
    altar.setOrigin(0.5, 0.78);
    altar.setDepth(y);
    this.registerCullable(altar, x, y, 70);
    this.registerCullable(shadow, x, y, 70);
    this.registerCullable(this.centralAltarGlow, x, y, 70);
    this.registerCullable(this.centralAltarBeam, x, y, 70);

    // V15-40: Khối va chạm chân bệ thờ nhỏ gọn (26×12 px), nhân vật đi lại xung quanh hoàn toàn thông thoáng
    this.createStaticBoxColliderCentered(x, y - 2, 26, 12, 'Bệ Thờ Đá');

    if (PlayerState.getInstance().hasFlag('mire_pillars_solved')) {
      this.triggerRunePuzzleSolvedCelebration();
    }
  }

  /**
   * C4-12-24: Tạo Bia Đá Cổ Thư Đầm Lầy (Ancient Rune Stele: 3460, 290).
   */
  private createAncientRuneStele(x: number, y: number): void {
    const g = this.scene.add.graphics();
    // Bóng bia đá
    g.fillStyle(0x0c1214, 0.55);
    g.fillEllipse(x + 3, y + 14, 26, 10);

    // Thân bia đá cổ
    g.fillStyle(0x28323a, 1);
    g.fillRoundedRect(x - 10, y - 16, 20, 28, 3);
    g.fillStyle(0x3c4954, 1);
    g.fillRoundedRect(x - 8, y - 14, 16, 24, 2);
    g.fillStyle(0x566572, 1);
    g.fillRect(x - 6, y - 12, 12, 4);

    // Ký hiệu khắc cổ ngữ rực sáng mờ
    g.fillStyle(0x5dade2, 0.75);
    g.fillRect(x - 4, y - 4, 8, 2);
    g.fillRect(x - 5, y, 10, 2);
    g.fillRect(x - 3, y + 4, 6, 2);

    g.setDepth(y + 10);

    // V15-40: Khối va chạm chân bia đá nhỏ gọn (14×12 px) sát mặt đất
    this.createStaticBoxColliderCentered(x, y + 4, 14, 12, 'Bia Đá Cổ Thư');
  }

  /**
   * C4-12-24: Tạo Đỉnh Đá Cổ Nghi Thức (Ancient Stone Brazier).
   */
  private createAncientBrazier(x: number, y: number): void {
    const g = this.scene.add.graphics();
    // Chân đế đá
    g.fillStyle(0x0c1214, 0.45);
    g.fillEllipse(x, y + 6, 18, 8);
    g.fillStyle(0x303840, 1);
    g.fillRect(x - 6, y - 10, 12, 16);
    g.fillStyle(0x4a5560, 1);
    g.fillRect(x - 8, y - 14, 16, 5);

    // Than hồng ma mị tím lam
    g.fillStyle(0x8e44ad, 0.65);
    g.fillCircle(x, y - 14, 4);
    g.fillStyle(0xbb86fc, 0.85);
    g.fillCircle(x, y - 15, 2);

    g.setDepth(y + 4);

    // V15-40: Khối va chạm chân đế đèn đá nghi thức (12×10 px)
    this.createStaticBoxColliderCentered(x, y + 2, 12, 10, 'Đèn Đá Nghi Thức');
  }

  /**
   * C4-12-25: Tạo Bệ Thờ Miếu Chuông Vỡ (SPRITE_BROKEN_SHRINE 96×80 px) cùng Bệ Đá Đặt Lưỡi Chuông
   * và quầng sáng đồng vàng lập lòe mời gọi khi chưa thu thập.
   */
  private createShrineAltar(x: number, y: number, w: number, h: number): void {
    // 1. Bóng đổ kiến trúc miếu phế tích
    const shadow = this.scene.add.graphics();
    shadow.fillStyle(0x0c1014, 0.65);
    shadow.fillEllipse(x + w / 2, y + h - 6, w * 1.15, h * 0.45);
    shadow.setDepth(y - 2);

    // 2. Sprite kiến trúc Miếu Chuông Phế Tích (broken_shrine.png 96×80 px) - Tích hợp quả chuông cổ vỡ bên trong belfry
    const shrine = this.safeAddImage(x + w / 2, y + 20, SPRITE_BROKEN_SHRINE);
    shrine.setOrigin(0.5, 0.82);
    shrine.setDepth(y + h);
    this.registerCullable(shrine, x + w / 2, y + h / 2, Math.max(w, h));
    this.registerCullable(shadow, x + w / 2, y + h - 6, Math.max(w, h));

    // 3. C4-13-19: Khối va chạm chân tường miếu (48×16 px) gọn gàng, giải phóng toàn bộ khoảng sân trước cho nhân vật đi lại
    this.createStaticBoxColliderCentered(x + w / 2, y + 10, 48, 16, 'Miếu Chuông Vỡ');

    // 4. Quầng sáng đồng vàng lập lòe tại bệ đặt Lưỡi Chuông Đồng nếu chưa thu hồi
    if (!PlayerState.getInstance().hasFlag('clapper_collected')) {
      const clapperAura = this.scene.add.graphics();
      clapperAura.fillStyle(0xd4ac0d, 0.35);
      clapperAura.fillCircle(x + w / 2, y + 16, 16);
      clapperAura.fillStyle(0xf39c12, 0.55);
      clapperAura.fillCircle(x + w / 2, y + 16, 9);
      clapperAura.fillStyle(0xfff3a8, 0.85);
      clapperAura.fillCircle(x + w / 2, y + 16, 4);
      clapperAura.setDepth(y + h + 2);
      this.registerCullable(clapperAura, x + w / 2, y + 16, 30);

      if (this.scene.tweens) {
        this.scene.tweens.add({
          targets: clapperAura,
          alpha: 0.45,
          duration: 1200,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut'
        });
      }
    }
  }

  /**
   * C4-12-25: Tạo Cột Đá Miếu Phong Hóa Cổ Kính với chân đế và khối va chạm gọn gàng.
   */
  private createShrinePillar(x: number, y: number): void {
    const shadow = this.scene.add.graphics();
    shadow.fillStyle(0x0e1114, 0.55);
    shadow.fillEllipse(x, y + 6, 32, 14);
    shadow.setDepth(y - 2);

    const pillar = this.scene.add.image(x, y, SPRITE_PILLAR_ROOT);
    pillar.setOrigin(0.5, 0.85);
    pillar.setDepth(y);
    this.registerCullable(pillar, x, y, 40);
    this.registerCullable(shadow, x, y + 6, 40);

    this.createStaticBoxColliderCentered(x, y - 4, 20, 16, 'Trụ Miếu Chuông');
  }

  /**
   * C4-12-25: Tạo Điểm Ẩn Nấp Khối Đá Đổ Nát (shrine_hiding_spot).
   */
  private createHidingRubble(x: number, y: number): void {
    const g = this.scene.add.graphics();
    g.fillStyle(0x0e1114, 0.6);
    g.fillEllipse(x, y + 8, 48, 20);

    g.fillStyle(0x353d45, 1);
    g.fillRoundedRect(x - 22, y - 14, 44, 24, 4);
    g.fillStyle(0x4c5762, 1);
    g.fillRoundedRect(x - 18, y - 11, 36, 18, 2);
    g.fillStyle(0x667482, 1);
    g.fillRect(x - 14, y - 8, 28, 8);

    // Rêu phong xám xanh
    g.fillStyle(0x2e463a, 0.85);
    g.fillRect(x - 16, y - 2, 12, 6);
    g.fillRect(x + 4, y - 6, 10, 5);

    g.setDepth(y + 10);
    this.registerCullable(g, x, y, 40);

    this.createStaticBoxColliderCentered(x, y - 2, 36, 16, 'Đống Đổ Nát');
  }

  /**
   * C4-12-25: Tạo Bia Đá Cổ Miếu Chuông ghi chép lời nguyền Màn Sương.
   */
  private createShrineInscribedStele(x: number, y: number): void {
    const g = this.scene.add.graphics();
    g.fillStyle(0x0e1114, 0.55);
    g.fillEllipse(x + 2, y + 14, 26, 10);

    g.fillStyle(0x2a3138, 1);
    g.fillRoundedRect(x - 10, y - 16, 20, 28, 3);
    g.fillStyle(0x3e4750, 1);
    g.fillRoundedRect(x - 8, y - 14, 16, 24, 2);
    g.fillStyle(0x57636e, 1);
    g.fillRect(x - 6, y - 12, 12, 4);

    // Ký tự cổ ngữ màu đồng ấm
    g.fillStyle(0xd4ac0d, 0.75);
    g.fillRect(x - 4, y - 4, 8, 2);
    g.fillRect(x - 5, y, 10, 2);
    g.fillRect(x - 3, y + 4, 6, 2);

    g.setDepth(y + 10);
    this.registerCullable(g, x, y, 30);

    this.createStaticBoxColliderCentered(x, y + 2, 16, 12, 'Bia Đá Cổ Ngữ');
  }

  /**
   * C4-12-25: Tạo Lớp Sương Mù Khí Quyển Tím Xám Huyền Bí quanh Miếu Chuông.
   */
  private createBrokenBellShrineAtmosphericFog(): void {
    const fogPositions = [
      { x: 4100, y: 150, alpha: 0.16, scale: 2.2 },
      { x: 4300, y: 440, alpha: 0.18, scale: 2.4 },
      { x: 4700, y: 180, alpha: 0.15, scale: 2.2 },
      { x: 4800, y: 420, alpha: 0.20, scale: 2.5 }
    ];

    for (const p of fogPositions) {
      const fog = this.scene.add.image(p.x, p.y, SPRITE_FOG_SMOOTH);
      fog.setTint(0x403d52);
      fog.setAlpha(p.alpha);
      fog.setScale(p.scale);
      fog.setDepth(DEPTH_GROUND_MIST); // C4-12-30: Sương mù ranh giới ở depth -65 (trên nền đất, tuyệt đối không che Miếu Chuông hay Bệ Thờ)
      this.registerCullable(fog, p.x, p.y, 140);

      if (this.scene.tweens) {
        this.scene.tweens.add({
          targets: fog,
          x: p.x + 35,
          alpha: p.alpha + 0.08,
          duration: 6500 + Math.random() * 2000,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut'
        });
      }
    }
  }

  private setupZoneColliders(zone: ZoneData): void {
    // V15-40: ancient_rune_puzzle là phân khu quảng trường mở cổ ngữ nằm trọn vẹn trong silent_mire,
    // tuyệt đối không sinh tường ranh giới hay tường chu vi để bảo toàn lối đi sang Miếu Chuông và hướng Nam.
    if (zone.id === 'ancient_rune_puzzle') {
      return;
    }

    const map = this.tiledMaps.get(zone.id);
    if (map) {
      for (const spec of map.collisions) {
        this.createStaticBoxCollider(spec.x, spec.y, spec.width, spec.height, spec.name).setVisible(false);
      }
    } else {
      for (const spec of zone.colliders) {
        if (spec.type === 'boundary' || (spec.type as string) === 'hazard') {
          this.createStaticBoxCollider(spec.x, spec.y, spec.width, spec.height, spec.id).setVisible(false);
        }
      }
    }

    // Tự động dựng tường chu vi nếu bật TILED_PIPELINE_CONFIG.enableAutoPerimeterWalls
    if (zone.id !== 'forgotten_sanctum' && TILED_PIPELINE_CONFIG.enableAutoPerimeterWalls && zone.bounds) {
      AutoPerimeterWallsModule.getInstance().generatePerimeterWalls(
        this.colliderGroup,
        zone.bounds,
        zone.transitions,
        zone.id
      );
    }
  }

  private setupZoneInteractables(zone: ZoneData): void {
    for (const item of zone.interactables) {
      if (item.actionId === 'collect_runed_iron_part' &&
          PlayerState.getInstance().hasFlag('has_runed_iron_part')) continue;
      if (item.actionId === 'inspect_bell_mold' &&
          PlayerState.getInstance().hasFlag('has_bell_mold')) continue;
      if (item.actionId === 'collect_rare_roots' &&
          PlayerState.getInstance().hasFlag('has_rare_roots')) continue;
      if (item.actionId === 'collect_bell_tongue' &&
          PlayerState.getInstance().hasFlag('clapper_collected')) continue;
      // A few expansion templates only have the editor's "prompt" field and no action.
      // Do not publish these as interactive runtime objects until their action is implemented.
      if (item.promptText && item.actionId) this.interactables.push(item);
    }

    // C4-132-05: Bổ sung 2 bụi rậm ẩn nấp (hiding spot) dọc trục đường chính phân khu The Crooked Path
    if (zone.id === 'crooked_path') {
      const extraSpot1: InteractableSpec = {
        id: 'hide_bush_cp_mid_1',
        name: 'Bụi Rậm Ẩn Nấp (Đường Mòn Giữa)',
        type: 'hiding_spot',
        x: 2040,
        y: 280,
        width: 38,
        height: 38,
        promptText: 'Nhấn [E] Ẩn nấp trong bụi rậm',
        actionId: 'hide_player'
      };
      const extraSpot2: InteractableSpec = {
        id: 'hide_bush_cp_mid_2',
        name: 'Bụi Rậm Ẩn Nấp (Bìa Đầm Lầy)',
        type: 'hiding_spot',
        x: 2680,
        y: 340,
        width: 38,
        height: 38,
        promptText: 'Nhấn [E] Ẩn nấp trong bụi rậm',
        actionId: 'hide_player'
      };
      if (!this.interactables.some(i => i.id === extraSpot1.id)) {
        this.interactables.push(extraSpot1);
      }
      if (!this.interactables.some(i => i.id === extraSpot2.id)) {
        this.interactables.push(extraSpot2);
      }

      // V14-P8-13: Đăng ký tương tác chướng ngại vật Cầu Đá Cổ Bị Sập
      const collapsedBridgeInteractable: InteractableSpec = {
        id: 'collapsed_shrine_bridge',
        name: 'Cầu Đá Cổ Bị Sập',
        type: 'clue',
        x: 1760,
        y: 280,
        width: 48,
        height: 48,
        promptText: '[E] Khảo sát Cầu Đá Bị Sập',
        actionId: 'inspect_collapsed_bridge'
      };
      if (!this.interactables.some(i => i.id === collapsedBridgeInteractable.id)) {
        this.interactables.push(collapsedBridgeInteractable);
      }
    }

    // V1.5 - BƯỚC V15-19: Bổ sung 10 điểm tương tác kể chuyện môi trường (Environmental Storytelling)
    const envProps: Record<string, InteractableSpec[]> = {
      bellhollow: [
        {
          id: 'env_ancient_oak_hollow',
          name: 'Gốc Sồi Cổ Thụ & Dấu Mạch Rễ',
          type: 'clue',
          x: 760,
          y: 120,
          width: 42,
          height: 42,
          promptText: '[E] Chạm Vào Hốc Sồi Ngàn Năm',
          actionId: 'inspect_ancient_oak_hollow'
        }
      ],
      outer_woods: [
        {
          id: 'env_knights_memorial_stele',
          name: 'Bia Đá Tưởng Niệm Kỵ Sĩ',
          type: 'clue',
          x: 1260,
          y: 645,
          width: 36,
          height: 36,
          promptText: '[E] Đọc Bia Đá Tưởng Niệm Kỵ Sĩ',
          actionId: 'inspect_knights_memorial_stele'
        },
        {
          id: 'env_echo_ruins_prayer',
          name: 'Tiếng Vọng Ký Ức (Tàn Tích)',
          type: 'clue',
          x: 1480,
          y: 840,
          width: 32,
          height: 32,
          promptText: '[E] Lắng Nghe Tiếng Vọng Ký Ức',
          actionId: 'inspect_echo_ruins_prayer'
        }
      ],
      crooked_path: [
        {
          id: 'env_elian_unsent_letter',
          name: 'Hốc Cây Giấu Thư Của Elian',
          type: 'clue',
          x: 1980,
          y: 240,
          width: 32,
          height: 32,
          promptText: '[E] Đọc Bức Thư Của Elian',
          actionId: 'inspect_elian_unsent_letter'
        },
        {
          id: 'env_stone_chessboard',
          name: 'Bàn Cờ Đá Của Hai Kỵ Sĩ',
          type: 'clue',
          x: 2340,
          y: 310,
          width: 36,
          height: 36,
          promptText: '[E] Xem Bàn Cờ Đá Giữa Sương',
          actionId: 'inspect_stone_chessboard'
        }
      ],
      silent_mire: [
        {
          id: 'env_broken_sword_mire',
          name: 'Thanh Kiếm Gãy Bên Bờ Đầm',
          type: 'clue',
          x: 3120,
          y: 460,
          width: 32,
          height: 32,
          promptText: '[E] Khảo sát Thanh Kiếm Gãy',
          actionId: 'inspect_broken_sword_mire'
        },
        {
          id: 'env_echo_mire_path',
          name: 'Tiếng Vọng Ký Ức (Đầm Lầy)',
          type: 'clue',
          x: 3420,
          y: 380,
          width: 32,
          height: 32,
          promptText: '[E] Lắng Nghe Tiếng Vọng Ký Ức',
          actionId: 'inspect_echo_mire_path'
        }
      ],
      broken_bell_shrine: [
        {
          id: 'env_shrine_parchment_map',
          name: 'Bản Đồ Da Cừu Mạch Rễ',
          type: 'clue',
          x: 4180,
          y: 260,
          width: 32,
          height: 32,
          promptText: '[E] Khảo Sát Bản Đồ Da Cừu',
          actionId: 'inspect_shrine_parchment_map'
        }
      ],
      sub_bell_workshop: [
        {
          id: 'env_bellmaker_dew_journal',
          name: 'Trang Nhật Ký Ướt Sương',
          type: 'clue',
          x: 1420,
          y: 1200,
          width: 28,
          height: 28,
          promptText: '[E] Đọc Trang Nhật Ký Ướt Sương',
          actionId: 'inspect_bellmaker_dew_journal'
        }
      ],
      sub_root_cellar: [
        {
          id: 'env_root_cellar_alchemy',
          name: 'Bàn Thảo Mộc Rêu Phong Hầm Rễ',
          type: 'clue',
          x: 780,
          y: 1220,
          width: 36,
          height: 36,
          promptText: '[E] Đọc Ghi Chép Thảo Mộc',
          actionId: 'inspect_root_cellar_alchemy'
        }
      ]
    };

    if (envProps[zone.id]) {
      for (const item of envProps[zone.id]) {
        if (!this.interactables.some(i => i.id === item.id)) {
          this.interactables.push(item);
        }
      }
    }
  }

  /**
   * V1.5 - BƯỚC V15-19: Dựng các thực thể và đạo cụ Kể Chuyện Môi Trường (Environmental Storytelling)
   */
  private renderEnvironmentalStorytellingProps(): void {
    // 1. Bia Đá Tưởng Niệm Kỵ Sĩ (outer_woods, 1260, 645) - HW-MAP-27: Dời về hốc trang nghiêm ven đường râm mát dưới tán sồi
    const stele = this.safeAddImage(1260, 645, SPRITE_STONE_ALTAR);
    stele.setDepth(645);
    this.registerCullable(stele, 1260, 645, 60);

    // 2. Trang Nhật Ký Ướt Sương của Thợ Đúc Chuông (sub_bell_workshop, 1420, 1200)
    const journalCrate = this.safeAddImage(1420, 1200, SPRITE_PROP_CRATE_WEATHERED_V14);
    journalCrate.setDepth(1200);
    this.registerCullable(journalCrate, 1420, 1200, 50);

    // 3. Thanh Kiếm Gãy Cắm Bên Bờ Đầm (silent_mire, 3120, 460)
    const brokenSwordMarker = this.safeAddImage(3120, 460, SPRITE_DECAL_PEBBLES_STONES_V15);
    brokenSwordMarker.setDepth(459);
    brokenSwordMarker.setTint(0x95a5a6);
    this.registerCullable(brokenSwordMarker, 3120, 460, 50);

    // 4. Hốc Cây Giấu Thư Của Elian (crooked_path, 1980, 240)
    const stump = this.safeAddImage(1980, 240, SPRITE_PROP_TANGLED_ROOTS_V14);
    stump.setDepth(240);
    this.registerCullable(stump, 1980, 240, 60);

    // 5. Gốc Sồi Ngàn Năm & Dấu Mạch Rễ (bellhollow, 760, 120)
    this.placeFootAnchoredSprite(760, 120, SPRITE_TREE_HOLLOW_ANCIENT_V14);
    this.createStaticBoxColliderCentered(760, 116, 18, 10, 'Hốc Sồi Ngàn Năm');

    // 6. Bàn Thảo Mộc Rêu Phong Hầm Rễ (sub_root_cellar, 780, 1220)
    const cellarTable = this.safeAddImage(780, 1220, SPRITE_PROP_CAULDRON_TRIPOD_V15);
    cellarTable.setDepth(1220);
    this.registerCullable(cellarTable, 780, 1220, 50);

    // 7. Tiếng Vọng Ký Ức: Lời Nguyện Cầu Tàn Tích (outer_woods, 1480, 840)
    const echoRuins = this.safeAddImage(1480, 840, SPRITE_THE_ECHO);
    echoRuins.setDepth(840);
    echoRuins.setAlpha(0.55);
    echoRuins.setScale(0.85);
    echoRuins.setTint(0x88ccff);
    this.registerCullable(echoRuins, 1480, 840, 50);
    this.scene.tweens.add({
      targets: echoRuins,
      y: 834,
      alpha: 0.75,
      duration: 1800,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });

    // 8. Tiếng Vọng Ký Ức: Bước Chân Trong Bùn Đầm (silent_mire, 3420, 380)
    const echoMire = this.safeAddImage(3420, 380, SPRITE_THE_ECHO);
    echoMire.setDepth(380);
    echoMire.setAlpha(0.55);
    echoMire.setScale(0.85);
    echoMire.setTint(0x77ddff);
    this.registerCullable(echoMire, 3420, 380, 50);
    this.scene.tweens.add({
      targets: echoMire,
      y: 374,
      alpha: 0.75,
      duration: 2000,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });

    // 9. Bàn Cờ Đá Của Hai Kỵ Sĩ (crooked_path, 2340, 310)
    const chessboard = this.safeAddImage(2340, 310, SPRITE_STONE_ALTAR);
    chessboard.setDepth(310);
    chessboard.setScale(0.9);
    chessboard.setTint(0xa0a8b0);
    this.registerCullable(chessboard, 2340, 310, 50);

    // 10. Bản Đồ Da Cừu Mạch Rễ (broken_bell_shrine, 4180, 260)
    const mapChest = this.safeAddImage(4180, 260, SPRITE_PROP_CHEST_BRONZE_V15);
    mapChest.setDepth(260);
    this.registerCullable(mapChest, 4180, 260, 50);
  }

  private setupZoneTransitions(zone: ZoneData): void {
    for (const trans of zone.transitions) {
      this.transitions.push(trans);
    }
  }

  /**
   * C4-12-19: Xây dựng bản đồ môi trường chi tiết cho Sanctuary Farm (Nông trại Trú Ẩn).
   * Bố trí kiến trúc gọn gàng, ấm cúng với lối vào rõ ràng, khu sân làm việc trung tâm,
   * mái che sơ chế thảo mộc, nguồn nước/giếng tưới, khu 4 ô đất trồng thảo mộc thông thoáng,
   * hàng rào gỗ và thảm thực vật cây cỏ tự nhiên bao quanh.
   */
  private renderSanctuaryFarmDecorations(zone: ZoneData): void {
    const { bounds } = zone;

    // 1. Biển Đón Vào Nông Trại Trú Ẩn tại cửa ngõ phía Bắc (615, 590)
    this.createZoneSignposts(zone, 'farm_welcome_sign');

    // 2. Nhà Kho / Chuồng Trại Nông Trại (x=540, y=680, w=100, h=50)
    this.createFarmBarnStructure(540, 680, 100, 50);

    // 3. Mái Che & Bàn Sơ Chế Thảo Mộc (Herbalist Processing Shelter & Workbench: 685, 625)
    const bench = zone.interactables.find(item => item.id === 'farm_processing_bench');
    if (bench) {
      this.placeFootAnchoredSprite(bench.x, bench.y + 4, SPRITE_PROP_WAYFARER_TENT_V15, 0.75);
      this.createCraftingBench(bench, 32, 0.7);
    }

    // 4. Giếng Nước Nông Trại & Nguồn nước tưới cây (920, 700)
    this.createVillageWell(920, 700);

    // 5. Khu Vườn Dược Sanctuary Terrace (Bờ đá, máng nước, biển đề danh: 730, 625)
    const terraceSign = zone.interactables.find(item => item.id === 'farm_herb_terrace_sign');
    if (terraceSign) {
      this.createSignpost(terraceSign.x, terraceSign.y, terraceSign.id, 0.6);
      this.placeFootAnchoredSprite(terraceSign.x + 16, terraceSign.y + 3, 'prop_barrel_aged_v14', 0.6);
    }

    // 6. Rương Trú Ẩn Nông Trại (680, 640)
    this.createChestProp(680, 640);

    // 7. Cụm thùng gỗ, bao tải nông sản, đống củi và thùng dụng cụ
    this.createVillagePropCluster(515, 725, 'barrels');
    // HW-TASK-1: Giữ nguyên đồ họa đống củi tại (650, 715), loại bỏ collider cản trở lối đi tại (648, 741)
    this.createVillagePropCluster(650, 715, 'firewood', false);
    this.placeFootAnchoredSprite(623, 722, SPRITE_PROP_CRATE_WEATHERED_V14, 0.7);

    // 9. Cây ăn trái & rặng cây xanh tự nhiên bao quanh (chừa trống hoàn toàn 4 ô đất 760..840, 640..690)
    this.createTree(760, 595, 'Cây Ăn Trái Nông Trại');
    this.createTree(850, 595, 'Cây Ăn Trái Nông Trại');
    this.createTree(905, 640, 'Cây Ăn Trái Nông Trại');
    this.createTree(505, 840, 'Cây Bìa Nông Trại');
    this.createTree(505, 960, 'Cây Bìa Nông Trại');

    // 10. Bụi cây rậm và hoa cỏ đồng quê tự nhiên
    this.createDenseBush(520, 770);
    this.createDenseBush(610, 610);
    this.createDenseBush(720, 725);
    this.createDenseBush(880, 660);
    this.createDenseBush(1030, 790);

    // 11. Hàng rào chu vi nông trại & rào bờ ruộng
    this.createFarmPerimeterFences(bounds);
  }

  /**
   * C4-12-17: Bố trí lều trại thợ săn, bếp lửa, đống củi, biển chỉ dẫn và quần thể thông rừng ven cho Outer Woods.
   */
  /**
   * C4-12-20: Xây dựng bản đồ môi trường chi tiết cho Rừng Ngoại Vi (Outer Woods).
   * Không gian khám phá mở với 4 khoảng rừng thưa (Cửa rừng Bắc, Bãi trại thợ săn, Bãi suối rừng, Bãi liễu cổ thụ),
   * đường mòn uốn lượn có tuyến chính và lối rẽ phụ tiếp cận nguồn tài nguyên đầu game (gỗ khô, đá lửa, nhựa cây, thảo mộc),
   * các cụm cây cổ thụ, thân cây đổ có nấm mọc, bụi rậm, đá tảng và lớp sương mù ranh giới nhẹ nhàng.
   */
  private renderOuterWoodsDecorations(zone: ZoneData): void {

    // 1. Biển Chỉ Dẫn Mộc Mạc tại cửa rừng phía Bắc (1220, 640)
    this.createZoneSignposts(zone, 'ow_signpost');

    // 2. Bãi Trại Thợ Săn (Hunter's Camp: 1320..1360, 700..740)
    this.createHunterLeanToShelter(1350, 690);
    // V153-02B: Dời hòm gỗ từ lề đường giao cắt (1295, 744) về sát cụm lều (1335, 705) giải phóng lòng đường
    this.placeFootAnchoredSprite(1335, 705, SPRITE_PROP_CRATE_WEATHERED_V14, 0.65);
    this.createVillagePropCluster(1385, 725, 'firewood');
    this.createVillagePropCluster(1275, 710, 'barrels');

    // V1.4 Blueprint: Nhà Trạm Kiểm Lâm Bỏ Hoang (Abandoned Ranger Outpost - Landmark tại 1420, 620)
    this.createAbandonedRangerOutpost(1420, 620);
    // V1.4 Blueprint: Cầu Thân Cây Đổ (Metroidvania-lite Shortcut Bridge phía Rừng Ngoài tại 1540, 680)
    this.createFallenTitanTrunkShortcut(1540, 680, 50);

    // V15-31: Trạm Lửa Rừng Tĩnh Lặng (Quiet Forest Bonfire Outpost) của Sir Vaelen tại điểm giao Rừng Ngoài & Đường Mòn Quanh Co (1470, 710)
    this.createQuietForestBonfireOutpost(1470, 710);

    // 4. Thân Cây Cổ Thụ Đổ (Fallen Logs)
    // HW-FIX-21: Dời thân cây đổ từ 1190 sang 1135 ôm sát mép Tây để giải phóng lòng đường khúc cua chữ S >= 72px
    this.createFallenLog(1135, 670, 48, 12);  // Gần bãi cửa rừng
    this.createFallenLog(1475, 795, 54, -20); // Ven suối rừng
    // HW-MAP-28: Căn chỉnh thân cây mục bãi liễu ôm sát viền cỏ Nam (1215, 955), tạo ranh giới tự nhiên phía trên hàng rào gỗ mục
    this.createFallenLog(1215, 955, 54, 6);   // Bãi Liễu cổ thụ phía Nam

    // 5. Nơi Ẩn Nấp & Thân Cây Cổ Thụ Rỗng (Stealth Hiding Spots vs. Dark Horseman / The Listener)
    // HW-MAP-27: Dời bụi rậm từ (1180, 650) sang ven đường phía Tây (1150, 655), giải phóng 100% tầm nhìn và lòng đường khúc cua S
    this.createDenseBush(1150, 655); // Bụi Rậm Khúc Cua Chữ S (Ven đường)
    this.createHollowTree(1360, 620, 'Cây Rỗng Rừng Ven');
    // HW-FIX-21: Xóa bụi cản đường (1260, 800) và (1420, 745)
    // HW-FIX-21: Dời Cây Rỗng Bãi Liễu sang sườn đồi tam giác giữa 2 nhánh đường (1305, 885)
    this.createHollowTree(1305, 885, 'Cây Rỗng Bãi Liễu');

    // 6. V15-14: Quần thể Cụm Rừng Tự Nhiên (Organic Clusters) & Viền Rừng Ngoại Vi
    // Cụm 1: Cụm Thông Cổ Thụ Ven Làng (Bìa Bắc - Tây Bắc) (HW-V16-C01: dời cây phụ ra khỏi triggerRect to_bellhollow_from_ow)
    this.createOrganicTreeCluster(1145, 595, {
      primaryType: 'pine',
      subTrees: [{ dx: -18, dy: 12, type: 'pine' }],
      bushes: [{ dx: -12, dy: 14 }],
      rocks: [{ dx: -15, dy: 15, w: 22, h: 14 }]
    });
    this.createTree(1280, 585, 'Cây Bìa Bắc Rừng Ven', true);

    // Cụm 2: Cụm Cổ Thụ Bìa Tây Rừng Ven (giáp Sanctuary Farm)
    // HW-MAP-28: Subtree lùi về dx: -15 mép rừng Tây (1115, 885) để giải phóng toàn bộ khoảng thở hành lang X: 1140..1180
    this.createOrganicTreeCluster(1130, 865, {
      primaryType: 'oak',
      subTrees: [{ dx: -15, dy: 20, type: 'oak' }],
      bushes: [{ dx: 10, dy: 14 }]
    });

    // Cụm 3: Cụm Sồi Đại Thụ Bãi Trại Thợ Săn (HW-FIX-21: Dời sang x=1400 giải phóng hoàn toàn trục đường X=1360 xuống Xưởng Chuông >= 72px)
    this.createOrganicTreeCluster(1400, 855, {
      primaryType: 'oak',
      subTrees: [{ dx: 28, dy: 24, type: 'oak' }],
      bushes: [{ dx: 16, dy: 12 }],
      rocks: [{ dx: 22, dy: 16, w: 22, h: 14 }]
    });

    // Cụm 4: Cụm Liễu Đại Ngàn Ven Suối Phía Nam (HW-MAP-28: Tinh chỉnh bố cục hữu cơ bãi liễu)
    // Cây Liễu Đại Thụ trung tâm đặt chuẩn tại (1200, 915) đồng bộ với ow_ancient_willow & ow_willow_trunk
    // Cây phụ lùi sâu về bìa rừng Tây (1162, 897), bụi ôm gốc (1184, 923) và đá rêu (1218, 927) mở toang khoảng thở mặt cỏ phía Đông
    this.createOrganicTreeCluster(1200, 915, {
      primaryType: 'willow',
      subTrees: [{ dx: -38, dy: -18, type: 'willow' }],
      bushes: [{ dx: -16, dy: 8 }, { dx: 14, dy: 6 }],
      rocks: [{ dx: 18, dy: 12, w: 22, h: 14 }]
    });

    // Cụm 5: Cụm Cổ Thụ Viền Đông
    this.createOrganicTreeCluster(1540, 845, {
      primaryType: 'oak',
      subTrees: [{ dx: -15, dy: -35, type: 'pine' }],
      bushes: [{ dx: -12, dy: 12 }]
    });

    // Cây viền chu vi đảm bảo cảnh quan khép kín
    this.createTree(1450, 650, 'Cây Cổ Thụ Rừng Ven', true);
    // HW-MAP-28: Cây viền Tây Nam lùi về (1175, 995) ôm sát hàng rào gỗ mục, giải phóng không gian bãi cỏ Nam
    this.createTree(1175, 995, 'Cây Cổ Thụ Viền Nam', true);
    // HW-MAP-28: Cây viền Nam trung tâm đặt tại (1235, 1010) sát hàng rào boundary, loại bỏ tán cây che lấp tầm nhìn nhân vật tại (1283, 923)
    this.createTree(1235, 1010, 'Cây Cổ Thụ Viền Nam', true);
    // V152-04: Biển chỉ dẫn nối liền sang phân khu Xưởng Chuông Bỏ Hoang (sub_bell_workshop)
    this.createZoneSignposts(zone, 'sign_sub_bell_workshop');
    this.createTree(1460, 985, 'Cây Cổ Thụ Viền Nam', true);
    this.createTree(1540, 980, 'Cây Cổ Thụ Viền Nam', true);
    this.createTree(1530, 630, 'Cây Cổ Thụ Viền Đông', true);
    this.createTree(1540, 730, 'Cây Cổ Thụ Viền Đông', true);
    this.createTree(1490, 880, 'Cây Sồi Ven Suối', true);

    // 7. Bụi Rậm & Đá Tảng Bờ Suối Cảnh Quan
    // HW-FIX-21: Xóa bụi cản đường (1180, 760) và (1350, 780) để bảo đảm thông thoáng >= 72px
    this.createDenseBush(1235, 780);
    this.createDenseBush(1400, 890);
    // V153-02B: Dời bụi cảnh quan từ (1495, 745) sang (1520, 755) ôm sát bìa rừng Đông, tạo khoảng thoáng quanh bếp Sir Vaelen
    this.createDenseBush(1520, 755);
    this.createDenseBush(1510, 830);
    // HW-MAP-28: Bụi rậm viền Nam dời nép sát cụm đá và biển chỉ dẫn (1275, 990), giải phóng mặt đường Route 4
    this.createDenseBush(1275, 990);
    // HW-MAP-28: Khối đá rêu phong tự nhiên neo góc ranh giới phía Nam (1265, 985)
    this.createRock(1265, 985, 28, 16);

    // V153-02B: Dời đá cảnh quan từ (1390, 765) sang (1415, 785) ôm sát mép suối tự nhiên, giải phóng ngã 3 rẽ
    this.createRock(1415, 785, 38, 22);
    this.createRock(1450, 840, 32, 18);
    this.createRock(1490, 920, 30, 16);

    // V15-14: Bố trí 5 Node Thu Thập Nguyên Liệu theo đúng Quy Luật Sinh Thái
    // 1. Nhựa Thông: Sát gốc cây thông già ven làng
    this.createGatheringNodeProp(1170, 630, 'resin', 'Nhựa Thông Rừng Già');
    // 2. Thảo Dược Bạc: Mọc gần bờ suối nước ẩm
    this.createGatheringNodeProp(1480, 830, 'herbs', 'Bụi Thảo Dược Ven Suối');
    // 3. Gỗ Khô: Cành cây mục rơi ven lối rẽ
    this.createGatheringNodeProp(1190, 675, 'wood', 'Cành Gỗ Khô Rơi');
    // 4. Phôi Sắt Cổ: Mảnh kim loại tàn tích cạnh Nhà Trạm Kiểm Lâm Bỏ Hoang
    this.createGatheringNodeProp(1435, 635, 'iron', 'Phôi Sắt Cổ Trạm Kiểm Lâm');
    // 5. Nấm Rừng: Mọc cạnh thân cây cổ thụ đổ ven suối
    this.createGatheringNodeProp(1475, 805, 'mushroom', 'Nấm Rừng Thân Gỗ Mục');

    // HW-MAP-27: Hàng rào gỗ mục ven rừng che chắn trực quan cho ranh giới vô hình ow_bound_bottom_left & farm_bound_right_bottom
    // Đảm bảo không tạo thêm body vật lý (tận dụng collider ranh giới sẵn có) và không chắn lối xuống Xưởng Chuông (x >= 1320)
    const southBorderFenceX = [1130, 1175, 1220, 1265];
    for (const fx of southBorderFenceX) {
      const fence = this.scene.add.image(fx, 1020, SPRITE_WOODEN_FENCE);
      fence.setOrigin(0, 0.78);
      fence.setDepth(1020);
      this.registerCullable(fence, fx + 23, 1020, 40);
    }
    const westBorderFenceY = [920, 965];
    for (const fy of westBorderFenceY) {
      const fence = this.scene.add.image(1125, fy, SPRITE_WOODEN_FENCE);
      fence.setOrigin(0, 0.78);
      fence.setDepth(fy);
      this.registerCullable(fence, 1125 + 23, fy, 40);
    }

    // 8. Sương Mù Ranh Giới Nhẹ Nhàng (Boundary Mist)
    this.createOuterWoodsBoundaryFog();
  }

  /**
   * Tạo công trình Nhà Kho / Chuồng Trại Nông Trại (Barn) với khung gỗ sồi và mái lợp rơm rạ rêu phong.
   */
  private createFarmBarnStructure(x: number, y: number, w: number, h: number): void {
    this.placeFootAnchoredSprite(x + w / 2, y + h, SPRITE_BUILDING_RANGER_OUTPOST_V15, 1.12)
      .setTint(0xd9ccac);

    // Collider chân tường
    const colW = w - 8;
    const colH = 22;
    this.createStaticBoxCollider(x + 4, y + h - colH, colW, colH, 'Kho Thóc');
  }

  /**
   * V1.4 (V14-P3-01) & V15-13: Xây dựng cụm Sanctuary Camp Hub thống nhất trong làng Bellhollow
   */
  private createSanctuaryCampHub(zone: ZoneData): void {
    this.createCentralCampfire(860, 310);
    // W20-BUG-002: Dời Rương & Lều xuống cánh Nam Sanctuary (dưới lửa trại, cạnh giếng), giải phóng hoàn toàn trục đường chính
    this.createChestProp(856, 376);
    this.createShelterTent(798, 378);
    const cauldron = zone.interactables.find(item => item.id === 'camp_herbal_cauldron');
    if (cauldron) this.createHerbalCauldron(cauldron.x, cauldron.y);
  }

  /**
   * V15-12: Lửa Trại Trung Tâm 3 Cấp (Central Campfire) tại làng Bellhollow
   * Thay thế hình khối đồ họa thô sơ bằng bộ sprite pixel art (campfire_tier1..3, campfire_unlit 48×48 px)
   * Tự động phản hồi theo cấp độ lửa trại và lượng nhiên liệu trong CampSystem.
   */
  private createCentralCampfire(x: number, y: number): void {
    const cx = x;
    const cy = y;
    const campSystem = CampSystem.getInstance();
    const currentLevel = campSystem.getCampfireLevel();
    const isLit = campSystem.isCampfireLit();

    let initialKey = SPRITE_CAMPFIRE_TIER1_V15;
    if (!isLit) {
      initialKey = SPRITE_CAMPFIRE_UNLIT_V15;
    } else if (currentLevel >= 3) {
      initialKey = SPRITE_CAMPFIRE_TIER3_V15;
    } else if (currentLevel === 2) {
      initialKey = SPRITE_CAMPFIRE_TIER2_V15;
    }

    // 1. Quầng sáng ấm chuyển sắc tự nhiên ở mặt đất
    const glow = this.scene.add.graphics();
    const updateGlow = (lvl: number, lit: boolean) => {
      glow.clear();
      if (!lit) {
        glow.fillStyle(0x8a2408, 0.08);
        glow.fillCircle(cx, cy, 26);
        return;
      }
      const r = lvl >= 3 ? 66 : lvl === 2 ? 48 : 36;
      glow.fillStyle(0xf39c12, 0.07);
      glow.fillCircle(cx, cy, r);
      glow.fillStyle(0xe67e22, 0.14);
      glow.fillCircle(cx, cy, r * 0.65);
      glow.fillStyle(0xffe082, 0.22);
      glow.fillCircle(cx, cy, r * 0.35);
    };
    updateGlow(currentLevel, isLit);
    glow.setDepth(DEPTH_GROUND_DECALS);
    this.registerCullable(glow, cx, cy, 80);

    // 2. Sprite lửa trại pixel art V1.5
    const fireSprite = this.safeAddImage(cx, cy + 5, initialKey);
    fireSprite.setOrigin(0.5, 0.85);
    fireSprite.setDepth(cy + 4);
    this.registerCullable(fireSprite, cx, cy, 50);

    // Lắng nghe cập nhật khi người chơi nạp củi / nâng cấp (gỡ handler cũ nếu có để tránh rò rỉ V15-27)
    const playerState = PlayerState.getInstance();
    if (this.campfireUpdateHandler) {
      playerState.off('campfire_updated', this.campfireUpdateHandler);
    }
    this.campfireUpdateHandler = (data: { level: number; fuel: number }) => {
      const lit = data.fuel > 0;
      let nextKey = SPRITE_CAMPFIRE_TIER1_V15;
      if (!lit) {
        nextKey = SPRITE_CAMPFIRE_UNLIT_V15;
      } else if (data.level >= 3) {
        nextKey = SPRITE_CAMPFIRE_TIER3_V15;
      } else if (data.level === 2) {
        nextKey = SPRITE_CAMPFIRE_TIER2_V15;
      }
      if (this.scene.textures && this.scene.textures.exists(nextKey)) {
        fireSprite.setTexture(nextKey);
      }
      updateGlow(data.level, lit);
    };
    playerState.on('campfire_updated', this.campfireUpdateHandler);

    if (this.scene.tweens) {
      // Hiệu ứng bập bùng ngọn lửa
      this.scene.tweens.add({
        targets: fireSprite,
        scaleY: 1.04,
        scaleX: 0.98,
        duration: 650,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });
      // Nhịp thở quầng sáng
      this.scene.tweens.add({
        targets: glow,
        alpha: 0.82,
        duration: 800,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });
    }

    this.createStaticBoxColliderCentered(cx, cy, 24, 16, 'Lửa Trại Làng');
  }

  /**
   * V15-12: Lều Trú Ẩn Sanctuary của Lữ Khách (prop_wayfarer_tent.png 64×56 px)
   * Khung cọc gỗ sồi chữ A, vải bạt da thú rêu sẫm, đệm rơm, đèn bão ấm áp.
   */
  private createShelterTent(x: number, y: number): void {
    const cx = x;
    const cy = y;
    const tent = this.safeAddImage(cx, cy + 6, SPRITE_PROP_WAYFARER_TENT_V15);
    tent.setOrigin(0.5, 0.90);
    tent.setDepth(cy + 4);
    this.registerCullable(tent, cx, cy, 65);

    // Quầng sáng ấm nhẹ từ chiếc đèn bão treo đỉnh lều
    const lampGlow = this.scene.add.graphics();
    lampGlow.fillStyle(0xf39c12, 0.10);
    lampGlow.fillCircle(cx, cy - 28, 20);
    lampGlow.fillStyle(0xffe082, 0.20);
    lampGlow.fillCircle(cx, cy - 28, 8);
    lampGlow.setDepth(cy + 5);
    this.registerCullable(lampGlow, cx, cy - 28, 30);

    if (this.scene.tweens) {
      this.scene.tweens.add({
        targets: lampGlow,
        alpha: 0.75,
        duration: 1400,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });
    }

    this.createStaticBoxColliderCentered(cx, cy + 2, 38, 16, 'Lều Trú Ẩn');
  }

  /**
   * V15-12: Nồi Sắc Thảo Dược Treo Trên Kiềng 3 Chân (prop_cauldron_tripod.png 36×44 px)
   * Kiềng sắt đen, xích treo nồi gang, than củi hồng rực, nước thuốc xanh ngọc bích sủi bọt.
   */
  private createHerbalCauldron(x: number, y: number): void {
    const cx = x;
    const cy = y;
    const cauldron = this.safeAddImage(cx, cy + 10, SPRITE_PROP_CAULDRON_TRIPOD_V15);
    cauldron.setOrigin(0.5, 0.90);
    cauldron.setDepth(cy + 10);
    this.registerCullable(cauldron, cx, cy, 40);

    // Hơi nước thuốc thảo dược bốc lên mờ ảo
    const steam = this.scene.add.graphics();
    steam.fillStyle(0x80cbc4, 0.35);
    steam.fillCircle(cx, cy - 18, 4);
    steam.fillCircle(cx + 2, y - 24, 5);
    steam.setDepth(cy + 11);
    this.registerCullable(steam, cx, cy - 20, 20);

    if (this.scene.tweens) {
      this.scene.tweens.add({
        targets: steam,
        y: steam.y - 6,
        alpha: 0.15,
        duration: 1800,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });
    }

    this.createStaticBoxColliderCentered(cx, cy + 2, 20, 14, 'Nồi Thảo Dược');
  }

  /**
   * V15-12: Rương Gỗ Đai Đồng Trú Ẩn (prop_chest_bronze.png 40×32 px)
   * Gỗ sồi nâu ấm bo góc, nẹp đai đồng cổ viền đinh tán vàng kim, ổ khóa đồng cổ điển.
   */
  private createChestProp(x: number, y: number): void {
    const cx = x;
    const cy = y;
    const chest = this.safeAddImage(cx, cy + 6, SPRITE_PROP_CHEST_BRONZE_V15);
    chest.setOrigin(0.5, 0.88);
    chest.setDepth(cy + 6);
    this.registerCullable(chest, cx, cy, 36);

    this.createStaticBoxColliderCentered(cx, cy + 2, 26, 14, 'Rương Gỗ Đai Đồng');
  }

  /**
   * V15-43: Rương Gỗ Đai Đồng với Hitbox siêu gọn chỉ ở đáy rương (chiều cao 8px)
   * Giúp nhân vật di chuyển quanh rương mượt mà, triệt tiêu hoàn toàn hốc chữ L bẫy góc
   */
  private createChestPropWithBaseHitbox(x: number, y: number): void {
    const cx = x;
    const cy = y;
    const chest = this.safeAddImage(cx, cy + 6, SPRITE_PROP_CHEST_BRONZE_V15);
    chest.setOrigin(0.5, 0.88);
    chest.setDepth(cy + 6);
    this.registerCullable(chest, cx, cy, 36);

    // Hitbox chân đế rương chỉ 20×8px sát đáy
    this.createStaticBoxColliderCentered(cx, cy + 8, 20, 8, 'Rương Gỗ Rừng Sâu');
  }

  /**
   * V15-31 & V15-37: Trạm Lửa Rừng Tĩnh Lặng (Quiet Forest Bonfire Outpost) của Sir Vaelen
   * Khu cắm trại yên bình tại rìa đường mòn nối Rừng Ngoài (Outer Woods) và Đường Mòn Quanh Co (The Crooked Path)
   * với đốm lửa trại bập bùng ánh sáng vàng cam ấm áp, phiến đá ngồi nghỉ, các vật dụng hành quân cổ và vùng bảo hộ Sanctuary Aura 180px.
   */
  private createQuietForestBonfireOutpost(x: number, y: number): void {
    const cx = x;
    const cy = y;

    // 1. Quầng sáng ấm áp nhiều lớp màu hổ phách/vàng ấm tỏa mịn (Warm Ambient Hearth Glow & Sanctuary Aura)
    const glow = this.scene.add.graphics();
    // Vòng bảo hộ ngoài cùng (Sanctuary Guard Aura Radius: 180px)
    glow.fillStyle(0xf39c12, 0.04);
    glow.fillCircle(cx, cy, 180);
    // Vòng ánh sáng khuếch tán trung bình (105px)
    glow.fillStyle(0xf39c12, 0.09);
    glow.fillCircle(cx, cy, 105);
    // Vòng hơi ấm bếp lửa hồng (60px)
    glow.fillStyle(0xe67e22, 0.18);
    glow.fillCircle(cx, cy, 60);
    // Lõi lửa sáng vàng ấm (28px)
    glow.fillStyle(0xffe082, 0.28);
    glow.fillCircle(cx, cy, 28);
    glow.setDepth(DEPTH_GROUND_DECALS);
    this.registerCullable(glow, cx, cy, 190);

    // 3. Sprite bếp lửa hồng đá cổ đang cháy rực (Campfire Tier 2 Pixel Art)
    const fireSprite = this.safeAddImage(cx, cy + 5, SPRITE_CAMPFIRE_TIER2_V15);
    fireSprite.setOrigin(0.5, 0.85);
    fireSprite.setDepth(cy + 4);
    this.registerCullable(fireSprite, cx, cy, 50);

    if (this.scene.tweens) {
      this.scene.tweens.add({
        targets: fireSprite,
        scaleY: 1.05,
        scaleX: 0.97,
        duration: 650,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });
      this.scene.tweens.add({
        targets: glow,
        alpha: 0.85,
        duration: 850,
        yoyo: true,
        repeat: -1,
        ease: 'Quad.easeInOut'
      });
    }

    this.placeFootAnchoredSprite(cx + 34, cy + 16, 'rock_large_mossy_v14', 0.65);
    this.placeFootAnchoredSprite(cx + 28, cy - 18, SPRITE_PROP_CRATE_WEATHERED_V14, 0.65);
    // HW-FIX-21: Xóa cây lá đỏ/tím prop_fallen_log_mossy_v14 tại (cx + 16, cy + 24) = (1486, 734) dưới bếp Sir Vaelen để mở thoáng quanh bếp

    // 6. Hộp va chạm nhỏ chống bước đè lên tâm ngọn lửa
    this.createStaticBoxColliderCentered(cx, cy, 24, 16, 'Bếp Lửa Hồng Đá Cổ');

    // 7. Điểm tương tác kiểm tra và sưởi ấm bếp lửa (V153-02B: Bảo toàn điểm tương tác warm_quiet_bonfire)
    if (!this.interactables.some(i => i.id === 'quiet_forest_bonfire')) {
      this.interactables.push({
        id: 'quiet_forest_bonfire',
        type: 'clue',
        x: cx,
        y: cy,
        width: 36,
        height: 28,
        name: 'Bếp Lửa Hồng Rừng Tĩnh Lặng',
        promptText: '[E] Sưởi Ấm Bên Lửa Cổ',
        actionId: 'warm_quiet_bonfire'
      });
    }

  }

  /**
   * Hàng rào gỗ bao quanh đồng ruộng Sanctuary Farm.
   */
  private createFarmPerimeterFences(_bounds: { x: number; y: number; width: number; height: number }): void {
    const addFarmFence = (fx: number, fy: number, withCollider: boolean = true) => {
      const fence = this.scene.add.image(fx, fy, SPRITE_WOODEN_FENCE);
      fence.setOrigin(0, 0.78);
      fence.setDepth(fy);
      this.registerCullable(fence, fx + 23, fy, 40);

      if (withCollider) {
        this.createStaticBoxColliderCentered(fx + 23, fy - 4, 42, 10, 'Hàng Rào Nông Trại');
      }
    };

    // Hàng rào phía Tây bảo vệ nông trại dọc theo bờ rừng (x = 496, y = 600..980)
    for (let fy = 620; fy < 980; fy += 70) {
      addFarmFence(496, fy, true);
    }

    // Hàng rào ngăn bờ ruộng phía Bắc (wy = 788) chừa lối đi giữa ruộng
    addFarmFence(520, 788, true);
    addFarmFence(568, 788, true);
    addFarmFence(710, 788, true);
    addFarmFence(758, 788, true);
    addFarmFence(806, 788, true);
    addFarmFence(854, 788, true);

    // Hàng rào gỗ nhỏ trang trí bao quanh phía Bắc & Đông Vườn Dược Sanctuary (chừa lối Tây thông thoáng)
    addFarmFence(740, 616, false);
    addFarmFence(788, 616, false);
    addFarmFence(836, 616, false);
    addFarmFence(868, 650, false);
    addFarmFence(868, 700, false);
  }

  /**
   * V152-04: Lều Trại Thợ Săn Pixel Art (prop_wayfarer_tent.png 64x56 px)
   * Thay thế 100% hình vẽ code Phaser.Graphics bằng Sprite Pixel Art thật.
   */
  private createHunterLeanToShelter(x: number, y: number): void {
    const cx = x + 15;
    const cy = y + 4;
    const tent = this.safeAddImage(cx, cy + 6, SPRITE_PROP_WAYFARER_TENT_V15);
    tent.setOrigin(0.5, 0.90);
    tent.setDepth(cy + 4);
    this.registerCullable(tent, cx, cy, 65);

    // Hitbox chân lều
    this.createStaticBoxColliderCentered(cx, cy + 2, 36, 14, 'Lều Thợ Săn');
  }

  /**
   * V15-61 & HW-V16-C01: Thân Cây Cổ Thụ Đổ (prop_fallen_log_mossy_v14)
   * Giữ nguyên key sprite gốc (chưa có asset thân cây đổ ngang thay thế hợp lệ),
   * nhưng neo chân gốc (0.5, 1.0) và đặt collider gọn tại gốc (18x10) thay vì lơ lửng giữa tán.
   */
  private createFallenLog(x: number, y: number, length: number = 50, angleDeg: number = 0): void {
    const log = this.safeAddImage(x, y, 'prop_fallen_log_mossy_v14', SPRITE_HOLLOW_TREE);
    log.setOrigin(0.5, 1.0);
    log.setScale(length / 46, 1.0);
    if (angleDeg !== 0) {
      log.setAngle(angleDeg);
    }
    log.setDepth(y);
    this.registerCullable(log, x, y, Math.max(length, 40));

    this.createStaticBoxColliderCentered(x, y - 4, 18, 10, 'Thân Cây Đổ');
  }

  /**
   * C4-12-20: Hiệu ứng sương mù khí quyển nhẹ nhàng bao quanh viền Rừng Ngoại Vi (Outer Woods).
   * Giữ 4 khoảng rừng thưa và các điểm mốc định hướng (trại thợ săn, biển chỉ dẫn, lối mòn) hoàn toàn rõ ràng.
   */
  private createOuterWoodsBoundaryFog(): void {
    if (!this.scene.textures.exists(SPRITE_FOG_SMOOTH)) return;

    const addMist = (
      x: number,
      y: number,
      scaleX: number,
      scaleY: number,
      alpha: number,
      tint: number,
      _depth: number = DEPTH_GROUND_MIST,
      driftX: number = 18,
      duration: number = 7500
    ) => {
      const mist = this.scene.add.image(x, y, SPRITE_FOG_SMOOTH);
      mist.setOrigin(0.5, 0.5);
      mist.setScale(scaleX, scaleY);
      mist.setAlpha(alpha);
      mist.setTint(tint);
      mist.setDepth(DEPTH_GROUND_MIST); // C4-12-30: Sương mù ranh giới ở depth -65 (trên nền đất, tuyệt đối không che người chơi, NPC, bảng tên hay tương tác)
      this.registerCullable(mist, x, y, 120);

      if (this.scene.tweens && driftX > 0) {
        this.scene.tweens.add({
          targets: mist,
          x: x + driftX,
          alpha: Math.max(0.06, alpha - 0.05),
          duration,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut'
        });
      }
    };

    // 1. Dải sương mù nhẹ nhàng dọc ranh giới phía Đông (tiếp giáp vùng rừng sâu hiểm trở x: 1540..1590)
    addMist(1560, 640, 0.85, 0.90, 0.22, 0x24352e, 600, 14, 7200);
    addMist(1570, 790, 0.90, 0.95, 0.26, 0x1d2c26, 605, 16, 7800);
    addMist(1560, 940, 0.85, 0.90, 0.24, 0x1a2621, 600, 15, 8200);

    // 2. Dải sương mù viền phía Nam (chân rặng núi đá & cây cổ thụ y: 990..1030)
    addMist(1200, 1010, 1.10, 0.65, 0.24, 0x283832, 600, 18, 7600);
    addMist(1380, 1015, 1.15, 0.65, 0.26, 0x22302b, 600, 20, 8000);
    addMist(1500, 1010, 1.05, 0.65, 0.28, 0x1c2823, 600, 16, 7400);

    // 3. Sương mù mỏng nhẹ phảng phất bên lạch nước rừng phía Đông
    addMist(1470, 870, 0.70, 0.75, 0.18, 0x364843, 595, 12, 6800);
  }

  /**
   * C4-12-21: Xây dựng bản đồ môi trường chi tiết cho phân khu Frontier: Lối Mòn Quanh Co (The Crooked Path).
   * Thiết kế con đường rừng uốn lượn tự nhiên với các khúc cua, khoảng rừng thưa, điểm mốc định hướng (landmarks),
   * ngách khám phá phụ, bố cục rễ cây, cụm cây sồi, tảng đá, gỗ mục và sương mù dẫn hướng người chơi một cách tự nhiên.
   */
  private renderCrookedPathDecorations(zone: ZoneData): void {
    const { bounds } = zone;

    // 1. Biển Báo & Cột Mốc Định Hướng (Signs & Landmark Totems)
    this.createZoneSignposts(zone, 'cp_frontier_sign', 'crooked_path_deep_forest_sign', 'sign_detour_winding');
    this.createStoneMarker(2760, 240); // Cột đá cổ Bắc ngưỡng cửa Đầm Lầy
    this.createStoneMarker(2760, 360); // Cột đá cổ Nam ngưỡng cửa Đầm Lầy

    // 3. Thân Cây Đổ, Rễ Cây Xoắn & Gỗ Mục (Fallen Timber & Tangled Roots)
    this.createFallenLog(1740, 350, 56, 15);   // Thân cây mục bên lối rẽ Outer Woods
    this.createFallenLog(2280, 380, 64, -18);  // Thân sồi bắc qua vực rễ
    this.createFallenLog(2580, 260, 52, 22);   // Cây mục ven bụi rậm đầm lầy
    this.createTangledRoots(1980, 210);        // Cụm rễ cây xoắn gồ ghề ngã ba
    this.createTangledRoots(2420, 330);        // Cụm rễ cây xoắn sườn đồi

    // 4. Nơi Ẩn Nấp & Thân Cây Cổ Thụ Rỗng (Stealth Hiding Spots)
    this.createHollowTree(1900, 180, 'Thân Cây Rỗng (Chỗ trốn)');
    this.createHollowTree(2350, 420, 'Thân Cây Rỗng (Chỗ trốn)');
    this.createDenseBush(1820, 260); // Bụi trốn 1
    this.createDenseBush(2180, 200); // Bụi trốn 2
    this.createDenseBush(2500, 380); // Bụi trốn 3
    // C4-132-05: 2 bụi rậm ẩn nấp bổ sung dọc trục đường chính The Crooked Path
    this.createDenseBush(2040, 280); // Bụi trốn bổ sung 1
    this.createDenseBush(2680, 340); // Bụi trốn bổ sung 2
    this.createDenseBush(1710, 390);
    this.createDenseBush(2010, 160);
    this.createDenseBush(2320, 300);
    this.createDenseBush(2620, 360);

    // 5. Khối Đá Canh Gác Cổ Đại & Đá Tảng (Great Sentinel Rock & Boulders)
    const sentinel = zone.interactables.find(item => item.id === 'cp_ancient_sentinel_rock');
    if (sentinel) this.createRockAtFoot(sentinel.x, sentinel.y, 58, 36, sentinel.id);
    this.createRock(1790, 220, 38, 22);
    this.createRock(2220, 330, 42, 26);
    this.createRock(2440, 410, 36, 20);
    this.createRock(2720, 270, 40, 24);
    // M3: Bụi dương xỉ, lá thu & cỏ rừng điểm xuyết hai bên đường mòn Crooked Path (phi va chạm)
    this.placeGroundDecal(1865, 318, SPRITE_DECAL_FERN_CLUSTER_V15, 0.82, 0.84);
    this.placeGroundDecal(2015, 225, SPRITE_DECAL_AUTUMN_LEAVES_V15, 0.86, 0.75);
    this.placeGroundDecal(2082, 342, SPRITE_DECAL_FERN_CLUSTER_V15, 0.85, 0.86);
    this.placeGroundDecal(2164, 245, SPRITE_DECAL_WILD_GRASS_V15, 0.82, 0.78);
    this.placeGroundDecal(2385, 290, SPRITE_DECAL_PEBBLES_STONES_V15, 0.78, 0.75);
    this.placeGroundDecal(2472, 365, SPRITE_DECAL_FERN_CLUSTER_V15, 0.82, 0.82);

    // 6. Bọc Hành Trang Người Đi Rừng (Hunter's Lost Cache)
    this.createHunterLostCache(2650, 260);

    // V152-03: Đã xóa hoàn toàn khúc cầu gỗ thừa, ô nước vuông, cây đổ và collider chặn lối phía Đông Cổng Đông (#18)
    // Tuyến đường mòn từ Cổng Đông giờ đây hoàn toàn thông suốt, phẳng mượt liền mạch
    this.createCollapsedStoneBridgeObstacle(1790, 280);

    // V14-P8-13: Cây Cầu Gỗ Phụ Xuyên Sương Đưa Lối Vòng Phía Nam Sang Silent Mire & Tháp Chuông
    this.createDetourWoodenBridge(2740, 390, 68);

    // V14-P8-13: Biển Chỉ Dẫn Tuyến Đường Vòng Tại Ngã Rẽ Bìa Rừng Sâu

    // V14-P8-13 & V15-14: Bố trí 5 Node Thu Thập Nguyên Liệu theo đúng Quy Luật Sinh Thái
    // 1. Nhựa Thông: Sát gốc thông già ngã rẽ Rừng Sâu
    this.createGatheringNodeProp(2240, 150, 'resin', 'Nhựa Thông Rừng');
    // 2. Thảo Dược Bạc: Ven bờ trũng sình lầy
    this.createGatheringNodeProp(2640, 350, 'herbs', 'Thảo Dược Đầm Lầy');
    // 3. Gỗ Khô: Gần thân cây mục bên lối rẽ
    this.createGatheringNodeProp(1740, 355, 'wood', 'Khúc Gỗ Sồi Mục');
    // 4. Phôi Sắt Cổ: Mảnh kim loại tàn tích cạnh Cầu Đá Cổ Bị Sập
    this.createGatheringNodeProp(1805, 295, 'iron', 'Phôi Sắt Cổ Cầu Đá');
    // 5. Nấm Rừng: Mọc ven thân sồi mục bắc qua vực rễ
    this.createGatheringNodeProp(2280, 390, 'mushroom', 'Nấm Rừng Vực Rễ');

    // 7. V15-14: Quần Thể Cụm Cây Tự Nhiên Dọc Viền Bắc/Nam (Natural Boundary Framing)
    // Cụm viền Bắc:
    this.createOrganicTreeCluster(1760, 100, {
      primaryType: 'oak',
      subTrees: [{ dx: 45, dy: 15, type: 'pine' }, { dx: -40, dy: 10, type: 'oak' }],
      bushes: [{ dx: 15, dy: 25 }],
      withColliders: false
    });
    this.createOrganicTreeCluster(1920, 95, {
      primaryType: 'pine',
      subTrees: [{ dx: -35, dy: 12, type: 'pine' }],
      bushes: [{ dx: 20, dy: 20 }],
      withColliders: false
    });
    this.createOrganicTreeCluster(2240, 95, {
      primaryType: 'pine',
      subTrees: [{ dx: 45, dy: 14, type: 'oak' }],
      bushes: [{ dx: -15, dy: 22 }],
      withColliders: false
    });
    this.createOrganicTreeCluster(2500, 100, {
      primaryType: 'oak',
      subTrees: [{ dx: 50, dy: 12, type: 'pine' }, { dx: -45, dy: 8, type: 'oak' }],
      bushes: [{ dx: 12, dy: 25 }],
      withColliders: false
    });

    // Cụm viền Nam:
    this.createOrganicTreeCluster(1820, 510, {
      primaryType: 'oak',
      subTrees: [{ dx: 45, dy: -12, type: 'oak' }, { dx: -50, dy: -10, type: 'pine' }],
      bushes: [{ dx: -10, dy: -25 }],
      withColliders: false
    });
    this.createOrganicTreeCluster(2150, 515, {
      primaryType: 'pine',
      subTrees: [{ dx: 55, dy: -15, type: 'pine' }, { dx: -45, dy: -10, type: 'oak' }],
      bushes: [{ dx: 15, dy: -24 }],
      withColliders: false
    });
    this.createOrganicTreeCluster(2480, 510, {
      primaryType: 'oak',
      subTrees: [{ dx: 50, dy: -12, type: 'oak' }, { dx: -45, dy: -8, type: 'willow' }],
      bushes: [{ dx: 12, dy: -25 }],
      withColliders: false
    });

    // V1.5 & HW-V16-C01: Mở rộng hành lang thông lên Rừng Sâu (1980..2160) và chừa lối Bắc sang sub_whispering_clearing (1796..1884)
    this.createStaticBoxCollider(bounds.x + 40, 90, 1796 - (bounds.x + 40), 30, 'Rặng Cây Viền Bắc Tây');
    this.createStaticBoxCollider(1884, 90, 1980 - 1884, 30, 'Rặng Cây Viền Bắc Giữa');
    this.createStaticBoxCollider(2160, 90, bounds.x + bounds.width - 40 - 2160, 30, 'Rặng Cây Viền Bắc Đông');
    this.createStaticBoxCollider(1660, 500, 2690 - 1660, 30, 'Rặng Cây Viền Nam');
    this.createStaticBoxCollider(2810, 500, bounds.x + bounds.width - 40 - 2810, 30, 'Rặng Cây Viền Nam Đông');

    // 8. Sương Mù Ranh Giới Khí Quyển (Crooked Path Atmospheric Fog)
    this.createCrookedPathAtmosphericFog();
  }

  /**
   * C4-12-21: Tạo Cột Mốc Đá Cổ Ngưỡng Cửa (Weathered Stone Marker).
   */
  private createStoneMarker(x: number, y: number): void {
    const g = this.scene.add.graphics();
    // Bóng chân cột đá
    g.fillStyle(0x0a0e0c, 0.45);
    g.fillEllipse(x + 5, y + 16, 22, 8);

    // Thân cột đá obelisk phong rêu sứt mẻ
    g.fillStyle(0x2f353b, 1);
    g.fillRect(x, y - 18, 12, 34);
    g.fillStyle(0x42494f, 1);
    g.fillRect(x + 2, y - 16, 8, 30);
    g.fillStyle(0x5a636a, 1);
    g.fillRect(x + 3, y - 14, 5, 26);

    // Ký hiệu cổ khắc chìm rỉ sáng mờ ảo
    g.fillStyle(0x2ecc71, 0.6);
    g.fillRect(x + 4, y - 6, 3, 10);
    g.fillRect(x + 3, y - 2, 5, 2);

    // Vệt rêu xanh bám chân cột
    g.fillStyle(0x388e3c, 0.85);
    g.fillRect(x + 1, y + 8, 10, 6);

    g.setDepth(y + 16);
    this.registerCullable(g, x + 6, y + 4, 30);

    this.createStaticBoxColliderCentered(x + 6, y + 4, 12, 10, 'Cột Mốc Đá');
  }

  /**
   * C4-12-21: Tạo Cụm Rễ Cây Xoắn Gồ Ghề (Tangled Roots).
   */
  private createTangledRoots(x: number, y: number): void {
    const g = this.scene.add.graphics();
    // Bóng rễ cây
    g.fillStyle(0x0a0e0c, 0.4);
    g.fillRoundedRect(x - 14, y + 2, 32, 10, 3);

    // Rễ sồi già gồ lên mặt đất
    g.fillStyle(0x2d1a0e, 1);
    g.fillRect(x - 12, y - 2, 28, 6);
    g.fillRect(x - 8, y - 5, 20, 5);
    g.fillStyle(0x3e2716, 1);
    g.fillRect(x - 10, y - 1, 24, 3);
    g.fillStyle(0x5d3a22, 1);
    g.fillRect(x - 6, y - 4, 16, 2);

    // Rêu ẩm bám kẽ rễ
    g.fillStyle(0x4caf50, 0.8);
    g.fillRect(x - 4, y - 2, 8, 2);

    g.setDepth(y + 4);
    this.registerCullable(g, x, y, 40);
  }

  /**
   * C4-12-21: Tạo Bọc Hành Trang Cũ Của Người Đi Rừng (Hunter's Lost Cache).
   */
  private createHunterLostCache(x: number, y: number): void {
    const g = this.scene.add.graphics();
    // Bóng đổ
    g.fillStyle(0x0a0e0c, 0.4);
    g.fillEllipse(x + 6, y + 8, 18, 6);

    // Nan gỗ bánh xe mục vỡ
    g.fillStyle(0x3e2723, 1);
    g.fillRect(x - 6, y - 4, 3, 14);
    g.fillRect(x - 8, y + 2, 16, 2);

    // Túi da cũ kỹ sờn rách
    g.fillStyle(0x5d4037, 1);
    g.fillRoundedRect(x, y - 2, 14, 10, 2);
    g.fillStyle(0x795548, 1);
    g.fillRect(x + 2, y, 10, 5);

    // Khóa kim loại hoen gỉ
    g.fillStyle(0xbcaaa4, 1);
    g.fillRect(x + 6, y + 1, 3, 3);

    g.setDepth(y + 6);
    this.registerCullable(g, x + 6, y + 8, 25);
  }

  /**
   * V14-P8-13: Dựng chướng ngại vật môi trường tự nhiên kết hợp cốt truyện chặn lối đi thẳng cũ tới Tháp Chuông:
   * 1. Cây cầu đá cổ bị sập nhịp giữa vực sương sâu (deep mist chasm & collapsed stone piers)
   * 2. Thân cây cổ thụ đổ chắn ngang toàn bộ bề rộng lối đi (massive fallen ancient tree trunk)
   * 3. Cổng sắt rỉ sét khóa chặt bằng xích đen và chông nhọn (rusted iron gate with heavy chains)
   * 4. Khối va chạm Arcade Physics body kiên cố chặn hoàn toàn người chơi và quái vật
   * 5. Điểm tương tác kiểm tra [E] dẫn hướng người chơi tìm đường vòng qua Rừng Ngoài và Đường Mòn Quanh Co
   */
  private createCollapsedStoneBridgeObstacle(_bridgeX: number, _roadY: number): void {
    // V152-03: Đã dọn sạch 100% khúc cầu sập thừa, ô nước vuông, thân cây đổ, cổng xích và collider (#18)
    // Đường đất từ Cổng Đông giờ đây phẳng mượt và thông suốt 100%.
  }

  /**
   * V14-P8-13: Dựng cây cầu gỗ phụ (Detour Wooden Footbridge) bắc qua khe sương lầy
   * đưa tuyến đường vòng từ phía Nam kết nối thông suốt sang Miếu Chuông / Đầm Lầy
   */
  private createDetourWoodenBridge(bridgeX: number, bridgeY: number, length: number = 70): void {
    const g = this.scene.add.graphics();
    g.setDepth(bridgeY - 4);

    const halfL = Math.round(length / 2);
    const bridgeH = 34;

    // 1. Bóng đổ và khe sương lầy bên dưới cầu
    g.fillStyle(0x0a1012, 0.65);
    g.fillRect(bridgeX - halfL - 4, bridgeY - bridgeH / 2 - 2, length + 8, bridgeH + 4);
    g.fillStyle(0x182824, 0.85);
    g.fillRect(bridgeX - halfL, bridgeY - bridgeH / 2, length, bridgeH);

    // Làn sương mờ trôi lững lờ dưới gầm cầu
    g.fillStyle(0x354e45, 0.42);
    g.fillEllipse(bridgeX, bridgeY, length * 0.8, 16);

    // 2. Các đà dầm gỗ sồi dọc đỡ cầu
    g.fillStyle(0x281a10, 1);
    g.fillRect(bridgeX - halfL, bridgeY - bridgeH / 2 + 2, length, 4);
    g.fillRect(bridgeX - halfL, bridgeY + bridgeH / 2 - 6, length, 4);
    g.fillStyle(0x422a1a, 1);
    g.fillRect(bridgeX - halfL, bridgeY - bridgeH / 2 + 3, length, 2);
    g.fillRect(bridgeX - halfL, bridgeY + bridgeH / 2 - 5, length, 2);

    // 3. Các tấm ván sàn cầu gỗ sồi xếp ngang
    for (let x = bridgeX - halfL + 3; x <= bridgeX + halfL - 3; x += 6) {
      g.fillStyle(0x1d130b, 1);
      g.fillRect(x - 2, bridgeY - bridgeH / 2 + 2, 5, bridgeH - 4);
      g.fillStyle(0x48321e, 1);
      g.fillRect(x - 1, bridgeY - bridgeH / 2 + 3, 3, bridgeH - 6);
      g.fillStyle(0x61442b, 1);
      g.fillRect(x - 1, bridgeY - bridgeH / 2 + 4, 2, bridgeH - 8);
      g.fillStyle(0x12100e, 1);
      g.fillRect(x, bridgeY - bridgeH / 2 + 4, 1, 1);
      g.fillRect(x, bridgeY + bridgeH / 2 - 5, 1, 1);
    }

    // 4. Cọc gỗ lan can hai bên và dây thừng rừng buộc chắc chắn
    const railGfx = this.scene.add.graphics();
    railGfx.setDepth(bridgeY + bridgeH / 2 + 6);

    const postPositions = [
      bridgeX - halfL + 6,
      bridgeX - Math.round(halfL / 3),
      bridgeX + Math.round(halfL / 3),
      bridgeX + halfL - 6
    ];
    for (const px of postPositions) {
      // Cọc bờ Bắc
      railGfx.fillStyle(0x23170e, 1);
      railGfx.fillRect(px - 2, bridgeY - bridgeH / 2 - 10, 4, 14);
      railGfx.fillStyle(0x48301d, 1);
      railGfx.fillRect(px - 1, bridgeY - bridgeH / 2 - 9, 2, 12);

      // Cọc bờ Nam
      railGfx.fillStyle(0x23170e, 1);
      railGfx.fillRect(px - 2, bridgeY + bridgeH / 2 - 4, 4, 14);
      railGfx.fillStyle(0x48301d, 1);
      railGfx.fillRect(px - 1, bridgeY + bridgeH / 2 - 3, 2, 12);
    }

    // Dây thừng rừng căng dọc hai bên lan can
    railGfx.lineStyle(2, 0x3d2c1c, 0.95);
    railGfx.lineBetween(bridgeX - halfL + 6, bridgeY - bridgeH / 2 - 7, bridgeX + halfL - 6, bridgeY - bridgeH / 2 - 7);
    railGfx.lineBetween(bridgeX - halfL + 6, bridgeY + bridgeH / 2 + 5, bridgeX + halfL - 6, bridgeY + bridgeH / 2 + 5);

    // Mảng rêu bám xanh tươi hai đầu mố cầu
    railGfx.fillStyle(0x2e5c30, 0.9);
    railGfx.fillRect(bridgeX - halfL, bridgeY - 8, 8, 16);
    railGfx.fillRect(bridgeX + halfL - 8, bridgeY - 8, 8, 16);

    this.registerCullable(g, bridgeX, bridgeY, length);
    this.registerCullable(railGfx, bridgeX, bridgeY, length);
  }

  /**
   * V14-P8-13 & V15-14: Tạo điểm thu thập nguyên liệu sinh tồn theo quy luật sinh thái
   * (Gỗ Khô, Nhựa Thông, Thảo Dược Bạc, Phôi Sắt Cổ, Nấm Rừng)
   */
  private createGatheringNodeProp(x: number, y: number, type: 'wood' | 'resin' | 'herbs' | 'iron' | 'mushroom', _label: string): void {
    const g = this.scene.add.graphics();
    g.setDepth(y - 1);

    // Bóng đổ nhẹ dưới đất
    g.fillStyle(0x0a0f0d, 0.42);
    g.fillEllipse(x, y + 4, 22, 10);

    if (type === 'wood') {
      g.fillStyle(0x2b1c11, 1);
      g.fillRoundedRect(x - 9, y - 4, 18, 7, 2);
      g.fillStyle(0x4a321f, 1);
      g.fillRect(x - 7, y - 3, 14, 4);
      g.fillStyle(0x355e2b, 0.85);
      g.fillRect(x - 3, y - 4, 6, 2);
    } else if (type === 'resin') {
      g.fillStyle(0x23170e, 1);
      g.fillRoundedRect(x - 6, y - 7, 12, 13, 3);
      g.fillStyle(0xd35400, 1);
      g.fillCircle(x, y - 2, 4);
      g.fillStyle(0xf39c12, 1);
      g.fillCircle(x - 1, y - 3, 2);
      g.fillStyle(0xfff5cc, 0.9);
      g.fillRect(x - 1, y - 4, 1, 1);
    } else if (type === 'herbs') {
      g.fillStyle(0x1d3a1f, 1);
      g.fillCircle(x - 4, y - 2, 5);
      g.fillCircle(x + 4, y - 2, 5);
      g.fillCircle(x, y - 6, 6);
      g.fillStyle(0x3a753e, 1);
      g.fillCircle(x - 3, y - 3, 3);
      g.fillCircle(x + 3, y - 3, 3);
      g.fillCircle(x, y - 6, 4);
      g.fillStyle(0xa8e6cf, 1);
      g.fillRect(x - 1, y - 7, 2, 2);
    } else if (type === 'iron') {
      // V15-14: Phôi sắt cổ gỉ sét nằm cạnh tàn tích / xe kéo hỏng
      g.fillStyle(0x2a2826, 1);
      g.fillRect(x - 7, y - 5, 14, 8);
      g.fillStyle(0x8b4513, 0.95);
      g.fillRect(x - 5, y - 4, 10, 6);
      g.fillStyle(0x5c5042, 1);
      g.fillRect(x - 6, y - 3, 4, 3);
      g.fillStyle(0xb0a898, 0.9);
      g.fillRect(x - 2, y - 3, 2, 2);
      g.fillStyle(0x6e2c00, 0.8);
      g.fillRect(x + 2, y - 2, 3, 2);
    } else if (type === 'mushroom') {
      // V15-14: Chùm nấm rừng dạ quang mọc cạnh thân gỗ mục
      g.fillStyle(0xdcd3b8, 1);
      g.fillRect(x - 4, y - 3, 3, 6);
      g.fillRect(x + 2, y - 2, 3, 5);
      g.fillStyle(0x3e1f57, 1);
      g.fillCircle(x - 3, y - 5, 5);
      g.fillStyle(0x6c3483, 1);
      g.fillCircle(x - 3, y - 6, 4);
      g.fillStyle(0x8e44ad, 1);
      g.fillCircle(x + 3, y - 4, 4);
      g.fillStyle(0x5dade2, 0.9);
      g.fillCircle(x - 2, y - 7, 2);
      g.fillStyle(0xa569bd, 0.9);
      g.fillRect(x + 2, y - 5, 2, 2);
    }

    this.registerCullable(g, x, y, 32);
  }

  /**
   * C4-12-21: Hiệu ứng sương mù khí quyển u ám dọc hai bên viền Đường Mòn Quanh Co (The Crooked Path).
   * Giữ lòng đường mòn và các ngọn đèn lồng rõ nét để người chơi định vị và lẩn trốn.
   */
  private createCrookedPathAtmosphericFog(): void {
    if (!this.scene.textures.exists(SPRITE_FOG_SMOOTH)) return;

    const addFog = (
      x: number,
      y: number,
      scaleX: number,
      scaleY: number,
      alpha: number,
      tint: number,
      _depth: number = DEPTH_GROUND_MIST,
      driftX: number = 20,
      duration: number = 7400
    ) => {
      const mist = this.scene.add.image(x, y, SPRITE_FOG_SMOOTH);
      mist.setOrigin(0.5, 0.5);
      mist.setScale(scaleX, scaleY);
      mist.setAlpha(alpha);
      mist.setTint(tint);
      mist.setDepth(DEPTH_GROUND_MIST); // C4-12-30: Sương mù ranh giới ở depth -65 (trên nền đất, tuyệt đối không che người chơi, NPC, bảng tên hay tương tác)
      this.registerCullable(mist, x, y, 120);

      if (this.scene.tweens && driftX > 0) {
        this.scene.tweens.add({
          targets: mist,
          x: x + driftX,
          alpha: Math.max(0.08, alpha - 0.06),
          duration,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut'
        });
      }
    };

    // Sương mù phía Bắc (dày đặc hướng lên Rừng Sâu)
    addFog(1820, 60, 1.25, 0.65, 0.32, 0x1b2723, 600, 18, 7200);
    addFog(2100, 40, 1.35, 0.70, 0.40, 0x141d1a, 600, 22, 6800);
    addFog(2480, 70, 1.30, 0.65, 0.34, 0x182420, 600, 16, 7600);
    addFog(2800, 65, 1.25, 0.65, 0.35, 0x17221e, 600, 18, 7400);

    // Sương mù phía Nam
    addFog(1940, 560, 1.25, 0.65, 0.30, 0x1d2924, 600, 20, 7800);
    addFog(2360, 570, 1.35, 0.70, 0.34, 0x17231f, 600, 18, 7200);
    addFog(2760, 560, 1.30, 0.65, 0.38, 0x121b18, 600, 16, 7500);

    // Sương mù đầm lầy phía Đông (tiếp giáp Silent Mire tại x ~ 2880)
    addFog(2860, 280, 0.90, 0.95, 0.42, 0x111a17, 605, 14, 6600);
  }

  /**
   * C4-12-22: Xây dựng đạo cụ trang trí và cảnh quan phân khu Rừng Sâu (Deep Forest).
   * Bố cục u tịch, rậm rạp với các hốc cây cổ thụ ẩn nấp, bụi rậm, nấm phát quang,
   * thân sồi mục khổng lồ, ổ đá Kẻ Lắng Nghe và hệ thống 4 cột đèn lồng định hướng.
   */
  private renderDeepForestDecorations(zone: ZoneData): void {
    const { bounds } = zone;

    // 1. Biển Báo & Cột Mốc Định Hướng (Signs & Landmark Markers)
    // V15-43: Dời biển báo Rừng Sâu và Rương gỗ lùi sang trái 36px (từ 2010 về 1974, y=-70) vào khoảng đất trống
    this.createSignpost(1974, -70); // Mép Tây hành lang cửa rừng
    this.createChestPropWithBaseHitbox(1984, -80); // Rương gỗ lùi sang trái 36px với hitbox gọn đáy
    this.createSignpost(2340, -490);
    this.createStoneMarker(2840, -220); // Cột đá cổ Bắc ranh giới Đầm Lầy
    this.createStoneMarker(2840, -320); // Cột đá cổ Nam ranh giới Đầm Lầy
    // V1.4 Blueprint: Cột Vật Tổ Thì Thầm (Whispering Totem Pillar - Landmark tại 2100, -320)
    this.createWhisperingTotemPillar(2100, -320);

    // 3. Thân Cây Cổ Thụ Đổ, Rễ Cây Xoắn & Gỗ Mục (Fallen Timber & Tangled Roots)
    this.createFallenLog(2120, -340, 72, 10);  // Colossal Fallen Titan Oak
    this.createFallenLog(1880, -200, 50, -25); // Thân cây mục ven bãi nấm
    this.createFallenLog(2260, -280, 58, 20);  // Cây mục khúc quanh phía Đông
    this.createFallenLog(2540, -360, 52, -15); // Cây mục ven ranh giới
    this.createTangledRoots(1960, -180);       // Búi rễ cây xoắn phía Tây
    this.createTangledRoots(2320, -420);       // Búi rễ cây sườn dốc phía Bắc
    this.createTangledRoots(2680, -250);       // Búi rễ cây ven Đầm Lầy

    // 4. Nơi Ẩn Nấp & Thân Cây Cổ Thụ Rỗng (Stealth Hiding Spots vs. The Listener)
    this.createHollowTree(1820, -240, 'Thân Cây Rỗng (Chỗ trốn)');
    this.createHollowTree(2180, -300, 'Cây Đổ Thân Rỗng (Chỗ trốn)');
    this.createHollowTree(2450, -470, 'Thân Cây Rỗng Vực Thẳm (Chỗ trốn)');
    this.createDenseBush(2020, -360); // Bụi trốn trung tâm
    this.createDenseBush(2240, -520); // Bụi trốn vực đá
    this.createDenseBush(2600, -300); // Bụi trốn đầm lầy

    // Các bụi rậm cảnh quan che chắn bổ sung
    this.createDenseBush(1750, -150);
    this.createDenseBush(2100, -420);
    this.createDenseBush(2480, -220);
    this.createDenseBush(2740, -340);

    // 5. Khối Đá & Mỏm Đá Rừng Sâu (Boulders & Rocks)
    this.createRock(2340, -490, 54, 34); // Khối đá ổ Kẻ Lắng Nghe
    this.createRock(1800, -260, 38, 24);
    this.createRock(2080, -360, 44, 28);
    this.createRock(2640, -260, 42, 26);

    // 6. Đạo Cụ Đặc Thù: Cụm Nấm Phát Quang & Ổ Kẻ Lắng Nghe
    this.createBioluminescentMushrooms(1760, -200);
    this.createBioluminescentMushrooms(1840, -260);
    this.createListenerNestClue(2340, -490);

    // V15-14: Bố trí 5 Node Thu Thập Nguyên Liệu theo đúng Quy Luật Sinh Thái
    // 1. Nhựa Thông: Sát gốc thông cổ thụ Rừng Sâu
    this.createGatheringNodeProp(2120, -180, 'resin', 'Nhựa Thông Cổ Thụ');
    // 2. Thảo Dược Bạc: Ven búi rễ cây ẩm ướt
    this.createGatheringNodeProp(1980, -170, 'herbs', 'Thảo Dược Búi Rễ');
    // 3. Gỗ Khô: Cành sồi mục rơi cạnh thân đổ
    this.createGatheringNodeProp(1880, -195, 'wood', 'Cành Gỗ Khô Rừng Sâu');
    // 4. Phôi Sắt Cổ: Mảnh kim loại tàn tích cạnh Cột Vật Tổ Thì Thầm
    this.createGatheringNodeProp(2110, -330, 'iron', 'Phôi Sắt Cổ Cột Vật Tổ');
    // 5. Nấm Rừng (Dạ Quang): Bám sát Thân Cây Cổ Thụ Đổ Khổng Lồ
    this.createGatheringNodeProp(2130, -350, 'mushroom', 'Nấm Dạ Quang Thân Đại Thụ');

    // 7. V15-14: Quần Thể Cụm Cây Rừng Tự Nhiên Viền Rừng Khép Kín (Natural Organic Framing)
    // Cụm viền Bắc (wy ~ -600, chừa lối vào Abyssal Chasm 2200..2280):
    this.createOrganicTreeCluster(1840, -600, {
      primaryType: 'withered',
      subTrees: [{ dx: 50, dy: 10, type: 'pine' }, { dx: -45, dy: 8, type: 'withered' }],
      bushes: [{ dx: 20, dy: 20 }],
      withColliders: false
    });
    this.createOrganicTreeCluster(2060, -595, {
      primaryType: 'pine',
      subTrees: [{ dx: -45, dy: 10, type: 'withered' }],
      bushes: [{ dx: 15, dy: 22 }],
      withColliders: false
    });
    this.createOrganicTreeCluster(2460, -595, {
      primaryType: 'withered',
      subTrees: [{ dx: 45, dy: 12, type: 'pine' }],
      bushes: [{ dx: -15, dy: 20 }],
      withColliders: false
    });
    this.createOrganicTreeCluster(2700, -600, {
      primaryType: 'pine',
      subTrees: [{ dx: 50, dy: 12, type: 'oak' }, { dx: -45, dy: 8, type: 'withered' }],
      bushes: [{ dx: 12, dy: 25 }],
      withColliders: false
    });

    // Cụm viền Tây (wx: 1620..1660):
    this.createOrganicTreeCluster(1630, -450, {
      primaryType: 'oak',
      subTrees: [{ dx: 12, dy: 45, type: 'withered' }, { dx: 8, dy: -45, type: 'pine' }],
      bushes: [{ dx: 18, dy: 10 }],
      withColliders: false
    });
    this.createOrganicTreeCluster(1630, -280, {
      primaryType: 'pine',
      subTrees: [{ dx: 10, dy: 45, type: 'withered' }, { dx: 12, dy: -40, type: 'oak' }],
      bushes: [{ dx: 16, dy: 15 }],
      withColliders: false
    });

    // Cụm viền Đông (wx: 2820..2860, chừa lối sang Đầm Lầy tại y ~ -320..-200):
    this.createOrganicTreeCluster(2850, -500, {
      primaryType: 'pine',
      subTrees: [{ dx: -12, dy: 45, type: 'withered' }, { dx: -8, dy: -45, type: 'oak' }],
      bushes: [{ dx: -15, dy: 15 }],
      withColliders: false
    });
    this.createOrganicTreeCluster(2850, -120, {
      primaryType: 'oak',
      subTrees: [{ dx: -10, dy: 35, type: 'withered' }, { dx: -12, dy: -35, type: 'pine' }],
      bushes: [{ dx: -14, dy: 12 }],
      withColliders: false
    });

    // Cụm viền Nam (wy ~ -35, chừa lối thông Crooked Path 1990..2170 và Whispering Clearing 1790..1890):
    this.createOrganicTreeCluster(1720, -35, {
      primaryType: 'oak',
      subTrees: [{ dx: -35, dy: 10, type: 'pine' }],
      bushes: [{ dx: 15, dy: 15 }],
      withColliders: false
    });
    this.createOrganicTreeCluster(1940, -35, {
      primaryType: 'pine',
      subTrees: [{ dx: 25, dy: 8, type: 'withered' }],
      bushes: [{ dx: -12, dy: 14 }],
      withColliders: false
    });
    this.createOrganicTreeCluster(2350, -35, {
      primaryType: 'oak',
      subTrees: [{ dx: 45, dy: 10, type: 'pine' }, { dx: -40, dy: 8, type: 'withered' }],
      bushes: [{ dx: 15, dy: 15 }],
      withColliders: false
    });
    this.createOrganicTreeCluster(2650, -35, {
      primaryType: 'pine',
      subTrees: [{ dx: 45, dy: 10, type: 'oak' }],
      bushes: [{ dx: -15, dy: 14 }],
      withColliders: false
    });

    // V1.5 (BƯỚC V15-03 & V15-43): Giữ các thanh collider viền ngoài khép kín biên thế giới,
    // và tháo dỡ triệt để các thanh collider cũ tại Y = -45 cắt ngang mặt đường ranh giới phía Nam.
    // Dàn cây viền tự nhiên (wy: -35..-15) đã có sẵn hitbox chân riêng, bảo đảm thông thoáng 100% giữa hai nửa bản đồ.
    this.createStaticBoxCollider(bounds.x + 40, -610, 2190 - (bounds.x + 40), 36, 'Rặng Cây Viền Bắc Tây Deep Forest');
    this.createStaticBoxCollider(2290, -610, bounds.x + bounds.width - 40 - 2290, 36, 'Rặng Cây Viền Bắc Đông Deep Forest');
    this.createStaticBoxCollider(1620, -600, 35, 560, 'Rặng Cây Viền Tây Deep Forest');
    if (!this.tiledMaps.has('deep_forest')) {
      this.createStaticBoxCollider(2845, -600, 35, 270, 'Rặng Cây Viền Đông Bắc Deep Forest');
    }
    this.createStaticBoxCollider(2845, -190, 35, 150, 'Rặng Cây Viền Đông Nam Deep Forest');

    // 8. C4-14-B03: Khóa kín 4 góc chu vi Rừng Sâu (Perimeter Corner Fortifications)
    // Góc Tây Bắc (NW):
    this.createRock(1620, -615, 54, 34);
    this.createDenseBush(1635, -600);
    this.createFallenLog(1640, -585, 52, 18);
    // Góc Đông Bắc (NE):
    this.createRock(2860, -615, 54, 34);
    this.createDenseBush(2845, -600);
    this.createDenseBush(2850, -580);
    // Góc Tây Nam (SW):
    this.createFallenLog(1630, -35, 54, 20);
    this.createDenseBush(1635, -25);
    this.createDenseBush(1650, -20);
    // Góc Đông Nam (SE):
    this.createRock(2860, -35, 54, 34);
    this.createDenseBush(2845, -30);
    this.createDenseBush(2840, -20);

    // 9. C4-14-B03: Cổng Cổ Ngữ Hư Không (Abyssal Void Gate) tại ngưỡng cửa Bắc (2240, -620)
    this.createAbyssalGateEntrance(2240, -620);

    // 10. C4-14-B03: Bụi Gai U Minh & Hàng Rào Chông phong tỏa Đầm Lầy tại cửa Đông (2844, -260)
    this.createDeepForestMireBarrier(2844, -260);

    // 11. C4-14-B03: Lối vào Khoảng Trống Thì Thầm (1840, -40)
    this.createWhisperingClearingEntrance(1840, -40);

    if (!this.tiledMaps.has('deep_forest')) {
      this.createGroundDecal(1980, -220, SPRITE_DECAL_AUTUMN_LEAVES_V15, 1.0, 0.9);
      this.createGroundDecal(2080, -420, SPRITE_DECAL_FERN_CLUSTER_V15, 1.0, 0.95);
      this.createGroundDecal(2280, -480, SPRITE_DECAL_GLOWING_MUSHROOMS_V15, 1.1, 1.0);
    }

    // 12. Sương Mù Khí Quyển Rừng Sâu (Deep Forest Atmospheric Fog)
    this.createDeepForestAtmosphericFog();
  }

  /**
   * C4-14-B03: Cổng Cổ Ngữ Hư Không (Abyssal Void Gate Archway: structure_abyssal_gate_v14.png)
   * Tọa lạc tại ngưỡng cửa phía Bắc Rừng Sâu (x=2240, y=-620) dẫn vào Vực Sâu Bóng Tối.
   */
  private createAbyssalGateEntrance(x: number, y: number): void {
    // 1. Khung vòm kiến trúc Cổng Cổ Ngữ (160×59 px)
    const gateImg = this.safeAddImage(x, y - 8, SPRITE_STRUCTURE_ABYSSAL_GATE_V14);
    gateImg.setOrigin(0.5, 0.85);
    gateImg.setDepth(y);
    this.registerCullable(gateImg, x, y, 120);

    // 2. Hai cột đá cự thạch hộ vệ hai bên cổng
    const pillarL = this.safeAddImage(x - 55, y + 4, SPRITE_PROP_ANCIENT_MONOLITH_V14);
    pillarL.setOrigin(0.5, 0.85);
    pillarL.setDepth(y + 2);
    this.createStaticBoxColliderCentered(x - 55, y, 22, 16, 'Trụ Cổ Ngữ Cổng Bắc T');

    const pillarR = this.safeAddImage(x + 55, y + 4, SPRITE_PROP_ANCIENT_MONOLITH_V14);
    pillarR.setOrigin(0.5, 0.85);
    pillarR.setDepth(y + 2);
    this.createStaticBoxColliderCentered(x + 55, y, 22, 16, 'Trụ Cổ Ngữ Cổng Bắc Đ');

    // 3. Khối va chạm chặn cổng khi Vực Sâu Bóng Tối chưa mở khóa (HW-V16-C01: đặt ngay trước mép trigger -624 để không chồng triggerRect)
    const playerState = PlayerState.getInstance();
    const isUnlocked = WorldGatingSystem.getInstance().isZoneUnlocked('abyssal_chasm', playerState);
    this.abyssalGateColliderBody = this.createStaticBoxColliderCentered(x, y + 6, 72, 16, 'Phong Ấn Cổng Hư Không');
    const gateBody = this.abyssalGateColliderBody.body as Phaser.Physics.Arcade.Body;
    if (gateBody) {
      gateBody.enable = !isUnlocked;
      gateBody.checkCollision.none = isUnlocked;
    }

    // 4. Màn năng lượng tím hư không (Void Barrier Visual)
    const barrierGfx = this.scene.add.graphics();
    barrierGfx.setDepth(y + 4);
    if (!isUnlocked) {
      barrierGfx.fillStyle(0x4a148c, 0.65);
      barrierGfx.fillRoundedRect(x - 34, y - 26, 68, 28, 4);
      barrierGfx.lineStyle(1.5, 0x9b59b6, 0.85);
      barrierGfx.strokeRoundedRect(x - 34, y - 26, 68, 28, 4);

      if (this.scene.tweens) {
        this.scene.tweens.add({
          targets: barrierGfx,
          alpha: 0.35,
          duration: 1200,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut'
        });
      }
    }
    this.registerCullable(barrierGfx, x, y, 80);
  }

  /**
   * C4-14-B03: Bụi Gai U Minh & Hàng Rào Chông Ngăn Cách Đầm Lầy (Deep Forest Mire Barrier)
   * Tọa lạc tại ranh giới phía Đông Rừng Sâu (x=2844, y=-260) dẫn sang Đầm Lầy Tĩnh Lặng.
   */
  private createDeepForestMireBarrier(x: number, y: number): void {
    const playerState = PlayerState.getInstance();
    const isUnlocked = WorldGatingSystem.getInstance().isZoneUnlocked('silent_mire', playerState);

    // 1. Đồ họa cụm bụi gai và dây leo phong tỏa (Thorn Briar Barrier)
    const g = this.scene.add.graphics();
    g.setDepth(y + 10);

    if (!isUnlocked) {
      g.fillStyle(0x0a0f0d, 0.65);
      g.fillEllipse(x - 4, y, 32, 110);

      g.fillStyle(0x1a130b, 1);
      g.fillRect(x - 12, y - 52, 18, 104);
      g.fillStyle(0x2d1f14, 1);
      g.fillRect(x - 9, y - 48, 14, 96);

      g.fillStyle(0x4a3221, 1);
      for (let gy = y - 45; gy <= y + 45; gy += 15) {
        g.fillTriangle(x - 12, gy, x - 22, gy + 4, x - 12, gy + 8);
        g.fillTriangle(x + 5, gy - 6, x + 15, gy - 2, x + 5, gy + 2);
      }

      g.fillStyle(0x27ae60, 0.65);
      g.fillRect(x - 10, y - 30, 8, 4);
      g.fillRect(x - 6, y + 10, 9, 5);
      g.fillRect(x - 8, y + 35, 7, 4);
    }
    this.registerCullable(g, x, y, 70);

    // 2. Khối va chạm chặn lối nếu Đầm Lầy chưa mở khóa
    this.deepForestMireColliderBody = this.createStaticBoxColliderCentered(x, y, 22, 106, 'Bụi Gai U Minh');
    const mireBody = this.deepForestMireColliderBody.body as Phaser.Physics.Arcade.Body;
    if (mireBody) {
      mireBody.enable = !isUnlocked;
      mireBody.checkCollision.none = isUnlocked;
    }
  }

  /**
   * C4-14-B03: Ngưỡng Cửa Khoảng Trống Thì Thầm (Whispering Clearing Pathway)
   */
  private createWhisperingClearingEntrance(x: number, y: number): void {
    const steleL = this.scene.add.graphics();
    steleL.fillStyle(0x2c3e50, 1);
    steleL.fillRect(x - 45, y - 14, 10, 22);
    steleL.fillStyle(0x1abc9c, 0.7);
    steleL.fillRect(x - 42, y - 8, 4, 10);
    steleL.setDepth(y + 8);
    this.registerCullable(steleL, x - 40, y, 20);
    this.createStaticBoxColliderCentered(x - 40, y, 12, 14, 'Cột Mốc Khoảng Trống Tây');

    const steleR = this.scene.add.graphics();
    steleR.fillStyle(0x2c3e50, 1);
    steleR.fillRect(x + 35, y - 14, 10, 22);
    steleR.fillStyle(0x1abc9c, 0.7);
    steleR.fillRect(x + 38, y - 8, 4, 10);
    steleR.setDepth(y + 8);
    this.registerCullable(steleR, x + 40, y, 20);
    this.createStaticBoxColliderCentered(x + 40, y, 12, 14, 'Cột Mốc Khoảng Trống Đông');
  }

  /**
   * C4-14-B03: Cập nhật trạng thái mở rào cản Deep Forest khi người chơi mở khóa phân khu
   */
  public updateDeepForestBarriers(isAbyssalOpen: boolean, isMireOpen: boolean): void {
    if (this.abyssalGateColliderBody && this.abyssalGateColliderBody.body) {
      const b = this.abyssalGateColliderBody.body as Phaser.Physics.Arcade.Body;
      b.enable = !isAbyssalOpen;
      b.checkCollision.none = isAbyssalOpen;
    }
    if (this.deepForestMireColliderBody && this.deepForestMireColliderBody.body) {
      const b = this.deepForestMireColliderBody.body as Phaser.Physics.Arcade.Body;
      b.enable = !isMireOpen;
      b.checkCollision.none = isMireOpen;
    }
  }

  /**
   * C4-12-22: Tạo Khóm Nấm Rừng Phát Quang (Bioluminescent Mushrooms).
   */
  private createBioluminescentMushrooms(x: number, y: number): void {
    const container = this.scene.add.container(x, y);

    const g = this.scene.add.graphics();
    // Vầng hào quang xanh ngọc mờ ảo
    g.fillStyle(0x1abc9c, 0.22);
    g.fillCircle(0, 0, 20);
    g.fillStyle(0x16a085, 0.35);
    g.fillCircle(0, 2, 12);

    // Thân và mũ nấm tí hon phát quang
    const mushrooms = [
      { ox: -6, oy: 4, r: 4, col: 0x2ecc71 },
      { ox: 0, oy: -2, r: 6, col: 0x1abc9c },
      { ox: 7, oy: 2, r: 5, col: 0x3498db },
      { ox: -2, oy: 8, r: 3, col: 0x5dade2 }
    ];

    for (const m of mushrooms) {
      // Chân nấm
      g.fillStyle(0xd5f5e3, 0.85);
      g.fillRect(m.ox - 1, m.oy + 1, 2, 5);
      // Mũ nấm phát sáng
      g.fillStyle(m.col, 0.95);
      g.fillCircle(m.ox, m.oy, m.r);
      // Chấm sáng lấp lánh trên nón nấm
      g.fillStyle(0xffffff, 0.9);
      g.fillRect(m.ox - 1, m.oy - 2, 2, 2);
    }

    container.add(g);
    container.setDepth(y + 8);
    this.registerCullable(container, x, y, 30);

    // Hiệu ứng thở nhẹ nhàng cho vầng sáng nấm
    if (this.scene.tweens) {
      this.scene.tweens.add({
        targets: container,
        alpha: 0.65,
        duration: 1800,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });
    }
  }

  /**
   * C4-12-22: Tạo Dấu Vết Ổ Đá Kẻ Lắng Nghe (The Listener's Clawed Altar).
   */
  private createListenerNestClue(x: number, y: number): void {
    const g = this.scene.add.graphics();
    // Vết cào móng vuốt rướm máu khô trên mỏm đá
    g.fillStyle(0x4a0e17, 0.85);
    g.fillRect(x - 12, y - 10, 2, 14);
    g.fillRect(x - 8, y - 12, 2, 16);
    g.fillRect(x - 4, y - 9, 2, 13);
    g.fillRect(x, y - 11, 2, 15);

    // Mẩu xương khô rải rác
    g.fillStyle(0xdfd8ca, 0.85);
    g.fillRect(x + 8, y + 4, 8, 3);
    g.fillRect(x + 12, y + 2, 2, 7);
    g.fillRect(x - 16, y + 6, 6, 2);

    g.setDepth(y + 12);
    this.registerCullable(g, x, y, 30);
  }

  /**
   * C4-12-22: Sương mù khí quyển u uất của phân khu Rừng Sâu (Deep Forest Atmospheric Fog).
   */
  private createDeepForestAtmosphericFog(): void {
    if (!this.scene.textures.exists(SPRITE_FOG_SMOOTH)) return;

    const addFog = (
      x: number,
      y: number,
      scaleX: number,
      scaleY: number,
      alpha: number,
      tint: number,
      _depth: number = DEPTH_GROUND_MIST,
      driftX: number = 22,
      duration: number = 7800
    ) => {
      const mist = this.scene.add.image(x, y, SPRITE_FOG_SMOOTH);
      mist.setOrigin(0.5, 0.5);
      mist.setScale(scaleX, scaleY);
      mist.setAlpha(alpha);
      mist.setTint(tint);
      mist.setDepth(DEPTH_GROUND_MIST); // C4-12-30: Sương mù ranh giới ở depth -65 (trên nền đất, tuyệt đối không che người chơi, NPC, bảng tên hay tương tác)
      this.registerCullable(mist, x, y, 120);

      if (this.scene.tweens && driftX > 0) {
        this.scene.tweens.add({
          targets: mist,
          x: x + driftX,
          alpha: Math.max(0.08, alpha - 0.08),
          duration,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut'
        });
      }
    };

    // Sương mù đỉnh Bắc (lãnh địa sâu hiểm trở)
    addFog(1840, -560, 1.40, 0.75, 0.38, 0x0f1814, 600, 24, 8200);
    addFog(2180, -580, 1.45, 0.80, 0.42, 0x0a120e, 600, 26, 7600);
    addFog(2540, -560, 1.40, 0.75, 0.40, 0x0d1511, 600, 22, 8000);

    // Sương mù khoảng rừng nấm phía Tây
    addFog(1760, -220, 1.25, 0.70, 0.32, 0x13231c, 600, 18, 7400);

    // Sương mù ranh giới phía Đông (tiếp giáp Silent Mire)
    addFog(2800, -280, 1.30, 0.75, 0.44, 0x0d1410, 600, 20, 7200);
  }

  /**
   * C4-12-23: Xây dựng đạo cụ trang trí và cảnh quan phân khu Đầm Lầy Tĩnh Lặng (Silent Mire).
   * Khắc họa vùng đất ngập nước sương độc ăn mòn tâm trí, gò đất Trận Địa Cổ Ngữ, cầu ván gỗ mục,
   * khối cự thạch chìm, gốc cổ thụ liễu héo tàn và hệ thống 4 cột đèn lồng định hướng.
   */
  private renderSilentMireDecorations(zone: ZoneData): void {
    const { bounds } = zone;

    // 1. Biển Báo & Cột Mốc Định Hướng (Signs & Landmark Markers)
    this.createZoneSignposts(zone, 'sm_entry_sign');
    this.createStoneMarker(2900, 222); // Cột đá mốc Tây Bắc
    this.createStoneMarker(2900, 370); // Cột đá mốc Tây Nam
    this.createStoneMarker(3960, 230); // Cột đá mốc Đông Bắc
    this.createStoneMarker(3960, 370); // Cột đá mốc Đông Nam

    // 3. Trận Địa 3 Cột Đá Cổ Ngữ & Bệ Thờ Cổ được khởi tạo chi tiết trong phân khu ancient_rune_puzzle
    // (renderAncientRunePuzzleDecorations) đảm bảo tính mô-đun và chống trùng lặp thực thể.

    // 4. Vùng Nước Lầy Sâu & Vực Nước Đen (Murky Deep Water Pools with Colliders)
    // V15-40: Đã gỡ bỏ createMireWater(3200, 250, 180, 90) vì đè trực tiếp lên mặt Cầu Ván Gỗ (Boardwalk Pier) phía Tây quảng trường cổ ngữ.
    this.createMireWater(3020, 380, 220, 110);  // Vũng lầy Tây Nam
    this.createMireWater(3180, 140, 200, 85);   // Vũng sụt Bắc
    this.createMireWater(3600, 430, 240, 120);  // Hồ lầy Đông Nam

    // 5. Cầu Ván Gỗ, Khối Cự Thạch Chìm, Cổ Thụ Liễu & Kết Giới Miếu Chuông
    this.createBoardwalkPier(3150, 320);
    this.createSunkenMonolithRuins(3220, 200, 44, 40);
    this.createSunkenMonolithRuins(3720, 390, 48, 42);
    // V15-40: Đã gỡ bỏ createSunkenMireShrine(3520, 280) vì trùng lặp đè lên Bệ Thờ Trung Tâm (createStoneAltar).
    // V1.4 Blueprint: Cầu Thân Cây Đổ (Metroidvania-lite Shortcut Bridge phía Đầm Lầy tại 2880, 420)
    this.createFallenTitanTrunkShortcut(2880, 420, 50);
    this.createDeadTitanWillow(3596, 162);
    this.createShrineGateWard(3960, 280);

    // 6. Cụm Lau Sậy & Cỏ Lác Đầm Lầy (Cattails & Marsh Reeds)
    this.createCattailsCluster(2980, 290);
    this.createCattailsCluster(3100, 350);
    this.createCattailsCluster(3280, 270);
    this.createCattailsCluster(3450, 410);
    this.createCattailsCluster(3680, 390);
    this.createCattailsCluster(3850, 320);

    // 7. Nơi Ẩn Nấp & Bụi Rậm Đầm Lầy (Stealth Hiding Spots vs. Wetlands Boss / Dark Horseman)
    this.createHollowTree(3080, 260, 'Hốc Cây Liễu Mục (Chỗ trốn)');
    this.createDenseBush(3320, 340); // Cụm lau sậy dày đầm lầy
    this.createDenseBush(3480, 190); // Bụi rậm gò Bắc
    this.createHollowTree(3596, 182, 'Gốc Cổ Thụ Liễu Héo Tàn');
    this.createDenseBush(3760, 320); // Bụi cỏ lác rậm rạp phía Đông

    // Bụi rậm cảnh quan đầm lầy
    this.createDenseBush(2960, 360);
    this.createDenseBush(3380, 180);
    this.createDenseBush(3680, 200);
    this.createDenseBush(3880, 340);

    // 8. Thân Cây Đổ & Búi Rễ Xoắn (Fallen Timber & Tangled Mire Roots)
    this.createFallenLog(3040, 240, 50, -15);
    this.createFallenLog(3720, 350, 54, 20);
    this.createTangledRoots(3300, 230);
    this.createTangledRoots(3700, 260);

    // V15-14: Bố trí 5 Node Thu Thập Nguyên Liệu theo đúng Quy Luật Sinh Thái
    // 1. Nhựa Thông: Sát gốc thông đầm lầy viền Đông
    this.createGatheringNodeProp(3920, 230, 'resin', 'Nhựa Thông Đầm Lầy');
    // 2. Thảo Dược Bạc: Ven bờ vũng lầy ẩm gò Tây
    this.createGatheringNodeProp(3060, 330, 'herbs', 'Thảo Dược Ven Nước');
    // 3. Phôi Sắt Cổ: Mảnh kim loại tàn tích dưới chân Cự Thạch Chìm
    this.createGatheringNodeProp(3230, 210, 'iron', 'Phôi Sắt Cổ Cự Thạch');
    // 4. Nấm Đầm Lầy: Bám sát thân cây gỗ mục gò Tây
    this.createGatheringNodeProp(3050, 245, 'mushroom', 'Nấm Mục Đầm Lầy');
    // 5. Gỗ Khô: Cành gỗ mục trôi dạt cạnh thân cây mục phía Đông
    this.createGatheringNodeProp(3720, 360, 'wood', 'Cành Gỗ Khô Đầm Lầy');

    // 9. V15-14: Quần Thể Cụm Cây Liễu Khô Tự Nhiên Viền Đầm Lầy (Natural Organic Mire Framing)
    // Cụm viền Bắc (wy ~ 130..140):
    this.createOrganicTreeCluster(3050, 130, {
      primaryType: 'willow',
      subTrees: [{ dx: 55, dy: 10, type: 'withered' }, { dx: -45, dy: 8, type: 'willow' }],
      bushes: [{ dx: 20, dy: 20 }],
      withColliders: false
    });
    this.createOrganicTreeCluster(3350, 130, {
      primaryType: 'withered',
      subTrees: [{ dx: 50, dy: 12, type: 'willow' }, { dx: -45, dy: 10, type: 'withered' }],
      bushes: [{ dx: -15, dy: 20 }],
      withColliders: false
    });
    this.createOrganicTreeCluster(3750, 130, {
      primaryType: 'willow',
      subTrees: [{ dx: 55, dy: 10, type: 'withered' }, { dx: -50, dy: 8, type: 'willow' }],
      bushes: [{ dx: 15, dy: 22 }],
      withColliders: false
    });

    // Cụm viền Nam (wy ~ 670..680):
    this.createOrganicTreeCluster(3050, 675, {
      primaryType: 'willow',
      subTrees: [{ dx: 55, dy: -12, type: 'withered' }, { dx: -50, dy: -8, type: 'willow' }],
      bushes: [{ dx: 15, dy: -22 }],
      withColliders: false
    });
    this.createOrganicTreeCluster(3400, 675, {
      primaryType: 'withered',
      subTrees: [{ dx: 60, dy: -10, type: 'willow' }, { dx: -55, dy: -12, type: 'withered' }],
      bushes: [{ dx: -18, dy: -24 }],
      withColliders: false
    });
    this.createOrganicTreeCluster(3800, 675, {
      primaryType: 'willow',
      subTrees: [{ dx: 50, dy: -10, type: 'withered' }, { dx: -50, dy: -8, type: 'willow' }],
      bushes: [{ dx: 15, dy: -22 }],
      withColliders: false
    });

    // Cụm viền Tây (chừa lối vào Crooked Path y: 260..400 và lối Rừng Sâu y: 160..240):
    this.createOrganicTreeCluster(2900, 130, {
      primaryType: 'withered',
      subTrees: [{ dx: 10, dy: 35, type: 'willow' }],
      bushes: [{ dx: 15, dy: 15 }],
      withColliders: false
    });
    this.createOrganicTreeCluster(2900, 480, {
      primaryType: 'willow',
      subTrees: [{ dx: 12, dy: 45, type: 'withered' }, { dx: 10, dy: -40, type: 'willow' }],
      bushes: [{ dx: 16, dy: 15 }],
      withColliders: false
    });

    // Cụm viền Đông (chừa lối sang Miếu Chuông y: 240..400):
    this.createOrganicTreeCluster(3960, 170, {
      primaryType: 'pine',
      subTrees: [{ dx: -12, dy: 35, type: 'willow' }],
      bushes: [{ dx: -15, dy: 15 }],
      withColliders: false
    });
    this.createOrganicTreeCluster(3960, 480, {
      primaryType: 'willow',
      subTrees: [{ dx: -12, dy: 45, type: 'withered' }, { dx: -10, dy: -40, type: 'willow' }],
      bushes: [{ dx: -16, dy: 15 }],
      withColliders: false
    });

    // V1.5 (BƯỚC V15-03): Gộp rặng cây viền Silent Mire thành các thanh collider liền mạch, xóa bỏ 28 ô vuông rời rạc
    // Chừa khe lối vào Hầm Mộ Cổ Ngữ (x=3495..3565) và Đầm Lầy Chìm (x=3335..3425)
    this.createStaticBoxCollider(bounds.x + 40, 125, 3495 - (bounds.x + 40), 35, 'Rặng Cây Khô Viền Bắc Tây Silent Mire');
    this.createStaticBoxCollider(3565, 125, bounds.x + bounds.width - 40 - 3565, 35, 'Rặng Cây Khô Viền Bắc Đông Silent Mire');
    this.createStaticBoxCollider(bounds.x + 40, 665, 3335 - (bounds.x + 40), 35, 'Rặng Cây Khô Viền Nam Tây Silent Mire');
    this.createStaticBoxCollider(3425, 665, bounds.x + bounds.width - 40 - 3425, 35, 'Rặng Cây Khô Viền Nam Đông Silent Mire');
    this.createStaticBoxCollider(2895, bounds.y + 40, 35, Math.max(20, 150 - (bounds.y + 40)), 'Rặng Cây Khô Viền Tây Bắc Silent Mire');
    this.createStaticBoxCollider(2895, 215, 35, 15, 'Rặng Cây Khô Viền Tây Giữa Silent Mire');
    // Preserve the tree line below the bridge opening (x=2880–2916, y=410–450).
    this.createStaticBoxCollider(2895, 452, 35, bounds.y + bounds.height - 40 - 452, 'Rặng Cây Khô Viền Tây Nam Silent Mire');
    this.createStaticBoxCollider(3955, bounds.y + 40, 35, 235 - (bounds.y + 40), 'Rặng Cây Khô Viền Đông Bắc Silent Mire');
    this.createStaticBoxCollider(3955, 400, 35, bounds.y + bounds.height - 40 - 400, 'Rặng Cây Khô Viền Đông Nam Silent Mire');

    // V15-11: Rải thảm thực vật đầm lầy & decal (vũng nước, nấm phát sáng, dương xỉ bùn)
    const mirePuddles = [
      { x: 3120, y: 320, s: 1.1 },
      { x: 3360, y: 380, s: 1.2 },
      { x: 3620, y: 310, s: 1.05 },
      { x: 3820, y: 410, s: 1.15 }
    ];
    for (const p of mirePuddles) {
      this.createGroundDecal(p.x, p.y, SPRITE_DECAL_SWAMP_PUDDLE_V15, p.s, 0.9);
    }
    const mireMushrooms = [
      { x: 3060, y: 265, s: 1.0 },
      { x: 3290, y: 240, s: 1.0 },
      { x: 3690, y: 270, s: 1.05 },
      { x: 3480, y: 430, s: 0.95 }
    ];
    for (const m of mireMushrooms) {
      this.createGroundDecal(m.x, m.y, SPRITE_DECAL_GLOWING_MUSHROOMS_V15, m.s, 1.0);
    }
    const mireFerns = [
      { x: 2980, y: 370, s: 1.0 },
      { x: 3400, y: 190, s: 1.0 },
      { x: 3700, y: 210, s: 1.0 },
      { x: 3860, y: 350, s: 0.95 }
    ];
    for (const f of mireFerns) {
      this.createGroundDecal(f.x, f.y, SPRITE_DECAL_FERN_CLUSTER_V15, f.s, 0.9);
    }

    // 10. Sương Mù Khí Quyển Đầm Lầy (Silent Mire Atmospheric Fog)
    this.createSilentMireAtmosphericFog();
  }

  /**
   * C4-12-24: Xây dựng đạo cụ trang trí và cấu trúc cho Khu Vực Câu Đố Cổ Ngữ (Ancient Rune Puzzle Area).
   * Tạo 3 Cột Đá Cổ Ngữ (pillar_moon, pillar_root, pillar_eye), Bệ Thờ Trung Tâm (stone_altar),
   * Bia Đá Cổ Thư (rune_clue_stele) và 4 Đỉnh Đá Nghi Thức thắp lửa ma mị tím lam.
   */
  private renderAncientRunePuzzleDecorations(_zone: ZoneData): void {
    // 1. Trận Địa 3 Cột Đá Cổ Ngữ
    this.createRunestonePillar(3400, 220, 'Trăng Khuyết', 0x5dade2);
    this.createRunestonePillar(3520, 360, 'Rễ Rừng', 0x58d68d);
    this.createRunestonePillar(3640, 220, 'Con Mắt', 0xaf7ac5);

    // 2. Bệ Thờ Trung Tâm Trận Địa (Stone Altar: stone_altar.png, 60×42 px)
    this.createStoneAltar(3520, 280);

    // 3. Bia Đá Cổ Thư Đầm Lầy (Gợi ý thứ tự giải đố)
    this.createAncientRuneStele(3460, 290);

    // 4. Bốn Đỉnh Đá Nghi Thức (Ancient Stone Braziers) tại 4 góc sân (HW-V16-C01: dời đỉnh Tây ra khỏi lối cầu ván gỗ và to_rune_puzzle)
    this.createAncientBrazier(3368, 200); // Tây Bắc (góc sân)
    this.createAncientBrazier(3660, 260); // Đông
    this.createAncientBrazier(3460, 370); // Tây Nam
    this.createAncientBrazier(3580, 370); // Đông Nam
  }

  /**
   * C4-12-25: Xây dựng đạo cụ trang trí và cấu trúc cho phân khu Miếu Chuông Phế Tích (The Broken Bell Shrine).
   * Tạo không gian miếu cổ uy nghiêm với Bệ Thờ Miếu Chuông (broken_shrine, stone_altar),
   * Quả Chuông Cổ Khổng Lồ vỡ rạn nứt, 4 Cột Đá Phế Tích, Bia Đá Cổ Miếu Chuông,
   * Khu ẩn nấp sau phiến đá vỡ & hốc cây cổ miếu, cùng hệ thống 3 cột đèn lồng dẫn hướng.
   */
  private renderBrokenBellShrineDecorations(zone: ZoneData): void {
    const { bounds } = zone;

    // 1. Kiến trúc Miếu Chuông Vỡ & Bệ Thờ Chính (4500, 250)
    // C4-13-19: Quả Chuông Cổ Khổng Lồ vỡ đã được tích hợp trực tiếp bên trong mái vòm miếu cổ (broken_shrine.png),
    // loại bỏ tảng đá đè phía trước và vật thể đồ họa tách rời lơ lửng phía trên nóc miếu.
    this.createShrineAltar(4500, 250, 96, 64);

    // 3. Hệ thống Cột Đá Miếu & Di Tích Phong Hóa
    this.createShrinePillar(4350, 180); // Cột Tây Bắc
    this.createShrinePillar(4650, 180); // Cột Đông Bắc
    this.createShrinePillar(4680, 380); // Cột Đông Nam
    this.createShrinePillar(4320, 380); // Cột Tây Nam

    // 4. Khu Vực Ẩn Nấp Sinh Tồn (Stealth Hiding Spots)
    this.createHidingRubble(4360, 380); // Khối đá đổ nát che chở shrine_hiding_spot
    this.createHollowTree(4140, 190, 'Hốc Cây Cổ Miếu (Chỗ trốn)');
    this.createDenseBush(4180, 360);   // Bụi rậm ngõ Nam
    this.createDenseBush(4730, 350);   // Bụi rậm phía Đông ngoài sân miếu (C4-132-03)

    // 5. Đạo Cụ Kể Chuyện Qua Môi Trường (Environmental Storytelling)
    this.createShrineInscribedStele(4280, 270); // Bia Đá Cổ Miếu Chuông

    // 7. Thân Cây Đổ & Búi Rễ Xoắn Cổ Miếu
    this.createFallenLog(4220, 330, 48, -12);
    this.createFallenLog(4620, 390, 52, 15);
    this.createTangledRoots(4420, 190);
    this.createTangledRoots(4580, 190);

    // 8. Quần Thể Cây Khô Viền Miếu Chuông (Boundary Trees)
    // Cây viền phía Bắc (wy: 30..60)
    for (let x = bounds.x + 30; x < bounds.x + bounds.width - 30; x += 105) {
      this.createTree(x, 40 + ((x % 3) * 14), 'Cây Khô Miếu Viền Bắc', false);
    }

    // Cây viền phía Nam (wy: 550..580)
    for (let x = bounds.x + 30; x < bounds.x + bounds.width - 30; x += 110) {
      this.createTree(x, 560 + ((x % 2) * 16), 'Cây Khô Miếu Viền Nam', false);
    }

    // Cây viền phía Đông (wx: 4910..4940)
    for (let y = bounds.y + 40; y < bounds.y + bounds.height - 40; y += 90) {
      this.createTree(4920 + ((Math.abs(y) % 2) * 16), y, 'Cây Khô Miếu Viền Đông', false);
    }

    // Cây viền phía Tây (chừa lối vào đầm lầy y: 220..360)
    for (let y = bounds.y + 40; y < bounds.y + bounds.height - 40; y += 90) {
      if (y < 210 || y > 370) {
        this.createTree(4010 + ((Math.abs(y) % 2) * 16), y, 'Cây Khô Miếu Viền Tây', false);
      }
    }

    // V1.5 (BƯỚC V15-03): Gộp rặng cây viền Broken Bell Shrine thành các thanh collider liền mạch, xóa bỏ 28 ô vuông rời rạc
    this.createStaticBoxCollider(bounds.x + 30, 35, bounds.width - 60, 35, 'Rặng Cây Khô Viền Bắc Miếu Chuông');
    this.createStaticBoxCollider(bounds.x + 30, 555, bounds.width - 60, 35, 'Rặng Cây Khô Viền Nam Miếu Chuông');
    this.createStaticBoxCollider(4915, bounds.y + 40, 35, bounds.height - 80, 'Rặng Cây Khô Viền Đông Miếu Chuông');
    this.createStaticBoxCollider(4005, bounds.y + 40, 35, 210 - (bounds.y + 40), 'Rặng Cây Khô Viền Tây Bắc Miếu Chuông');
    this.createStaticBoxCollider(4005, 370, 35, bounds.y + bounds.height - 40 - 370, 'Rặng Cây Khô Viền Tây Nam Miếu Chuông');

    // 9. Lớp Sương Mù Khí Quyển Miếu Chuông (Atmospheric Fog)
    this.createBrokenBellShrineAtmosphericFog();
  }

  /**
   * C4-12-23: Tạo Cầu Ván Gỗ Mục (Wooden Boardwalk Pier).
   */
  private createBoardwalkPier(x: number, y: number): void {
    const g = this.scene.add.graphics();
    // Bóng cầu gỗ trên mặt nước
    g.fillStyle(0x0a100d, 0.5);
    g.fillRoundedRect(x - 30, y - 10, 60, 24, 4);

    // Cọc gỗ cắm sâu dưới nước
    g.fillStyle(0x1e1610, 1);
    g.fillRect(x - 26, y + 2, 5, 14);
    g.fillRect(x + 21, y + 2, 5, 14);
    // Rêu bám mực nước chân cọc
    g.fillStyle(0x2d3a2f, 0.85);
    g.fillRect(x - 26, y + 10, 5, 6);
    g.fillRect(x + 21, y + 10, 5, 6);

    // Dầm đỡ ngang bằng gỗ
    g.fillStyle(0x2f2318, 1);
    g.fillRect(x - 28, y - 4, 56, 5);

    // Mặt sàn ván gỗ mục
    g.fillStyle(0x423525, 1);
    g.fillRect(x - 28, y - 8, 56, 12);

    // Kẽ ghép từng thanh ván gỗ
    g.fillStyle(0x2a1f14, 0.9);
    for (let px = -24; px <= 24; px += 8) {
      g.fillRect(x + px, y - 8, 1, 12);
    }

    // Vân sáng mép ván gỗ
    g.fillStyle(0x5a4a35, 0.8);
    g.fillRect(x - 27, y - 7, 54, 2);

    // Vệt rêu ẩm ướt bám mặt ván
    g.fillStyle(0x3e583c, 0.7);
    g.fillRect(x - 14, y - 4, 8, 3);
    g.fillRect(x + 10, y - 6, 6, 2);

    g.setDepth(y + 12);
    this.registerCullable(g, x, y, 40);
  }

  /**
   * C4-12-23: Tạo Khối Cự Thạch Chìm Phế Tích (Sunken Monolith Ruins).
   */
  private createSunkenMonolithRuins(x: number, y: number, w: number = 44, h: number = 40): void {
    const cx = x + w / 2;
    const cy = y + h / 2;

    // 1. Bóng bùn nước và ngấn lầy chân bia đá
    const shadow = this.scene.add.graphics();
    shadow.fillStyle(0x0c1613, 0.65);
    shadow.fillEllipse(cx, cy + 12, w + 16, 14);
    shadow.fillStyle(0x1a2e25, 0.8);
    shadow.fillEllipse(cx, cy + 10, w + 8, 8);
    shadow.setDepth(y + h - 2);
    this.registerCullable(shadow, cx, cy, Math.max(w, h));

    // 2. Sprite cự thạch cổ ngữ cao quý (hoặc đồ họa pixel art chi tiết)
    if (this.scene.textures && this.scene.textures.exists(SPRITE_PROP_ANCIENT_MONOLITH_V14)) {
      const monolithImg = this.scene.add.image(cx, cy + 8, SPRITE_PROP_ANCIENT_MONOLITH_V14);
      monolithImg.setOrigin(0.5, 0.88);
      monolithImg.setScale(0.85);
      monolithImg.setDepth(y + h);
      this.registerCullable(monolithImg, cx, cy, Math.max(w, h));
    } else {
      const g = this.scene.add.graphics();
      // Chân cự thạch chìm ngập trong bùn đen
      g.fillStyle(0x1b2824, 0.9);
      g.fillRect(x + 4, y + 14, w - 8, h - 14);

      // Viền ngấn nước lầy
      g.fillStyle(0x2d483e, 0.7);
      g.fillRect(x, y + 16, w, 3);

      // Thân bia đá cổ
      g.fillStyle(0x354148, 1);
      g.fillRect(x + 6, y - 6, w - 12, 26);
      g.fillStyle(0x4a5862, 1);
      g.fillRect(x + 8, y - 4, w - 16, 22);

      // Hoa văn cổ ngữ Bắc Âu (Rune lines) thay vì dấu thập chữ thập y tế!
      g.fillStyle(0x38d8a2, 0.85);
      // Rãnh rune dọc và các nét chéo cổ
      g.fillRect(cx - 1, y - 1, 2, 14);
      g.fillRect(cx - 4, y + 2, 4, 2);
      g.fillRect(cx + 1, y + 6, 4, 2);
      g.fillRect(cx - 3, y + 9, 3, 2);

      // Rêu phong bám chân bia
      g.fillStyle(0x2a5438, 0.85);
      g.fillRect(x + 6, y + 12, w - 12, 5);

      g.setDepth(y + h);
      this.registerCullable(g, cx, cy, Math.max(w, h));
    }

    // 3. Khung va chạm vật lý chân bia chuẩn xác
    this.createStaticBoxColliderCentered(cx, cy + 6, Math.round(w * 0.7), Math.round(Math.min(h * 0.5, 16)), 'Tàn Tích Bia Đá Cổ');
  }

  /**
   * C4-12-23: Tạo Gốc Cổ Thụ Liễu Héo Tàn (The Dead Titan Willow).
   */
  private createDeadTitanWillow(x: number, y: number): void {
    const g = this.scene.add.graphics();
    // Bóng cây khổng lồ trên bùn lầy
    g.fillStyle(0x09100d, 0.55);
    g.fillEllipse(x, y + 22, 54, 18);

    // Búi rễ cây gồ ghề vươn vào nước bùn
    g.fillStyle(0x1c1613, 1);
    g.fillRect(x - 28, y + 12, 20, 6);
    g.fillRect(x + 10, y + 14, 18, 5);
    g.fillStyle(0x284232, 0.7);
    g.fillRect(x - 22, y + 14, 10, 3);

    // Thân cây liễu cổ thụ xoắn ốc
    g.fillStyle(0x251e18, 1);
    g.fillRect(x - 16, y - 26, 32, 44);
    g.fillStyle(0x362c24, 1);
    g.fillRect(x - 12, y - 24, 24, 40);
    g.fillStyle(0x4c3e34, 1);
    g.fillRect(x - 6, y - 22, 12, 34);

    // Hốc rỗng lớn giữa thân cây mục
    g.fillStyle(0x0c0806, 0.95);
    g.fillEllipse(x, y + 4, 14, 18);

    // Các cành liễu khẳng khiu trơ trụi rủ xuống
    g.fillStyle(0x211a15, 1);
    g.fillRect(x - 24, y - 32, 10, 4);
    g.fillRect(x + 14, y - 30, 10, 4);
    g.fillRect(x - 26, y - 28, 3, 22);
    g.fillRect(x - 18, y - 24, 2, 26);
    g.fillRect(x + 18, y - 26, 2, 24);
    g.fillRect(x + 24, y - 24, 3, 20);

    // Các dải địa y / rêu xám rủ lơ lửng
    g.fillStyle(0x526658, 0.65);
    g.fillRect(x - 25, y - 14, 1, 14);
    g.fillRect(x - 17, y - 10, 1, 16);
    g.fillRect(x + 19, y - 12, 1, 14);
    g.fillRect(x + 25, y - 8, 1, 12);

    g.setDepth(y + 24);
    this.registerCullable(g, x, y, 60);

    this.createStaticBoxColliderCentered(x, y + 6, 32, 16, 'Liễu Titan Khô');
  }

  /**
   * C4-12-23: Tạo Cụm Lau Sậy & Cỏ Lác Đầm Lầy (Cattails & Marsh Reeds).
   */
  private createCattailsCluster(x: number, y: number): void {
    const g = this.scene.add.graphics();
    // Vạt nước và bèo tây nhỏ quanh gốc
    g.fillStyle(0x183024, 0.6);
    g.fillEllipse(x - 6, y + 6, 12, 5);
    g.fillEllipse(x + 8, y + 7, 10, 4);

    // Thân lau sậy mảnh mai
    g.fillStyle(0x405c32, 0.9);
    g.fillRect(x - 8, y - 14, 2, 20);
    g.fillRect(x - 3, y - 18, 2, 24);
    g.fillRect(x + 2, y - 16, 2, 22);
    g.fillRect(x + 7, y - 12, 2, 18);

    // Bông cỏ lác hình trụ màu nâu nhung
    g.fillStyle(0x3e2412, 1);
    g.fillRect(x - 8, y - 13, 3, 8);
    g.fillRect(x - 3, y - 17, 3, 9);
    g.fillRect(x + 2, y - 15, 3, 8);
    g.fillRect(x + 7, y - 11, 3, 7);

    // Vệt sáng trên bông cỏ lác
    g.fillStyle(0x613b1e, 0.85);
    g.fillRect(x - 7, y - 12, 1, 6);
    g.fillRect(x - 2, y - 16, 1, 7);

    // Ngọn nhọn trên đầu bông
    g.fillStyle(0x728a52, 0.9);
    g.fillRect(x - 7, y - 16, 1, 3);
    g.fillRect(x - 2, y - 20, 1, 3);
    g.fillRect(x + 3, y - 18, 1, 3);

    g.setDepth(y + 8);
    this.registerCullable(g, x, y, 30);
  }

  /**
   * C4-12-23 & C4-12-28: Tạo Kết Giới Cổng Miếu Phế Tích (Shrine Gate Ward)
   * Tích hợp đầy đủ trụ đá cổ ngữ, collider va chạm vật lý và màn năng lượng rào ấn.
   */
  private createShrineGateWard(x: number, y: number): void {
    this.shrineGateX = x;
    this.shrineGateY = y;

    // 1. Dựng 2 Cột đá phong hóa hai bên lối vào
    this.shrineWardPillarsGfx = this.scene.add.graphics();
    const g = this.shrineWardPillarsGfx;
    g.fillStyle(0x2a3036, 1);
    g.fillRect(x - 6, y - 56, 12, 36);
    g.fillRect(x - 6, y + 20, 12, 36);

    g.fillStyle(0x404850, 1);
    g.fillRect(x - 4, y - 54, 8, 32);
    g.fillRect(x - 4, y + 22, 8, 32);

    g.fillStyle(0x5e6872, 1);
    g.fillRect(x - 2, y - 52, 4, 28);
    g.fillRect(x - 2, y + 24, 4, 28);

    // Điểm nhấn hoa văn cổ ngữ khắc trên thân 2 cột đá
    g.fillStyle(0x8e44ad, 0.7);
    g.fillRect(x - 1, y - 44, 2, 8);
    g.fillRect(x - 1, y + 32, 2, 8);
    g.setDepth(y + 36);
    this.registerCullable(this.shrineWardPillarsGfx, x, y, 70);

    // 2. Tạo vật thể va chạm vật lý (Collider body) hoàn toàn vô hình
    this.shrineWardColliderBody = this.createStaticBoxColliderCentered(x, y, 16, 76, 'Phong Ấn Miếu');
    const wardBody = this.shrineWardColliderBody.body as Phaser.Physics.Arcade.Body;
    if (wardBody) {
      wardBody.enable = !this.isShrineWardOpen;
      wardBody.checkCollision.none = this.isShrineWardOpen;
    }

    // 3. Tạo đồ họa màn kết giới trực quan (Visual barrier)
    this.shrineWardVisual = this.scene.add.graphics();
    this.shrineWardVisual.setDepth(y + 38);
    this.renderShrineWardBarrier(x, y, this.isShrineWardOpen);
    this.registerCullable(this.shrineWardVisual, x, y, 70);

    if (this.scene.tweens) {
      this.scene.tweens.add({
        targets: this.shrineWardVisual,
        alpha: 0.7,
        duration: 2000,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });
    }
  }

  /**
   * C4-12-23: Sương mù khí quyển u ám của phân khu Đầm Lầy Tĩnh Lặng (Silent Mire Atmospheric Fog).
   */
  private createSilentMireAtmosphericFog(): void {
    if (!this.scene.textures.exists(SPRITE_FOG_SMOOTH)) return;

    const addFog = (
      x: number,
      y: number,
      scaleX: number,
      scaleY: number,
      alpha: number,
      tint: number,
      _depth: number = DEPTH_GROUND_MIST,
      driftX: number = 22,
      duration: number = 7600
    ) => {
      const mist = this.scene.add.image(x, y, SPRITE_FOG_SMOOTH);
      mist.setOrigin(0.5, 0.5);
      mist.setScale(scaleX, scaleY);
      mist.setAlpha(alpha);
      mist.setTint(tint);
      mist.setDepth(DEPTH_GROUND_MIST); // C4-12-30: Sương mù ranh giới ở depth -65 (trên nền đất, tuyệt đối không che người chơi, NPC, bảng tên hay tương tác)
      this.registerCullable(mist, x, y, 120);

      if (this.scene.tweens && driftX > 0) {
        this.scene.tweens.add({
          targets: mist,
          x: x + driftX,
          alpha: Math.max(0.08, alpha - 0.08),
          duration,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut'
        });
      }
    };

    // Sương mù viền Bắc (ngập nước u ám)
    addFog(3120, 140, 1.40, 0.75, 0.38, 0x141822, 600, 22, 7800);
    addFog(3520, 130, 1.45, 0.80, 0.40, 0x101a14, 600, 24, 8200);
    addFog(3880, 140, 1.35, 0.75, 0.36, 0x161324, 600, 20, 7400);

    // Sương mù viền Nam (vùng lầy sâu)
    addFog(3120, 680, 1.40, 0.75, 0.38, 0x121a16, 600, 22, 8000);
    addFog(3520, 670, 1.45, 0.80, 0.42, 0x0f1812, 600, 25, 7600);
    addFog(3880, 680, 1.35, 0.75, 0.36, 0x151222, 600, 20, 8200);

    // Sương mù ranh giới phía Tây (tiếp giáp Crooked Path)
    addFog(2920, 220, 1.25, 0.70, 0.32, 0x161c18, 600, 18, 7200);

    // Sương mù ranh giới phía Đông (tiếp giáp Miếu Chuông)
    addFog(3940, 220, 1.30, 0.75, 0.40, 0x161225, 600, 20, 7500);
  }

  /**
   * C4-13-20: Dựng các dải tiếp giáp địa hình chuyển tiếp tự nhiên rộng 180px–220px giữa các phân khu
   * (Đặc biệt giữa Crooked Path và Silent Mire tại x = 2880; Silent Mire và Broken Bell Shrine tại x = 4000;
   * Bellhollow và Crooked Path tại x = 1600).
   * Gồm: mảng cỏ sẫm, thảm rêu ẩm, đá cuội rải rác, bụi cây tự nhiên đan xen và lớp sương mù biên giới
   * xóa bỏ hoàn toàn đường cắt thẳng đứng "hai thái cực" chia đôi màn hình.
   */
  private renderZoneBoundaryTransitions(): void {
    // 0. C4-134-01: RANH GIỚI FOG CROSSING <-> BELLHOLLOW (x = 480, Dải tiếp giáp 100px: 430..530)
    this.renderFogCrossingToVillageTransition(480);

    // 1. RANH GIỚI CROOKED PATH <-> SILENT MIRE (x = 2880, Dải tiếp giáp 200px: 2780..2980)
    this.renderCrookedPathToMireTransition(2880, this.tiledMaps.has('crooked_path') && this.tiledMaps.has('silent_mire'));

    // 2. RANH GIỚI SILENT MIRE <-> BROKEN BELL SHRINE (x = 4000, Dải tiếp giáp 200px: 3900..4100)
    this.renderMireToShrineTransition(4000, this.tiledMaps.has('silent_mire') && this.tiledMaps.has('broken_bell_shrine'));

    // 3. RANH GIỚI BELLHOLLOW <-> CROOKED PATH (x = 1600, Dải tiếp giáp 180px: 1510..1690)
    this.renderVillageToForestTransition(1600);
    this.renderFarmTrailCrossing();

    // 4. BUG-029: RANH GIỚI BELLHOLLOW <-> SANCTUARY FARM (y = 560, Dải tiếp giáp Y: 530..590, X: 520..780)
    this.renderVillageToFarmTransition(560);
  }

  private renderFarmTrailCrossing(): void {
    const key = 'farm_woods_trail_connection';
    if (!this.scene.textures.exists(key)) {
      const canvas = this.scene.textures.createCanvas(key, 160, 70);
      if (canvas) {
        const ctx = canvas.getContext();
        ctx.imageSmoothingEnabled = false;
        ctx.beginPath();
        ctx.moveTo(0, 27);
        ctx.quadraticCurveTo(72, 13, 160, 30);
        ctx.lineTo(160, 46);
        ctx.quadraticCurveTo(90, 55, 0, 42);
        ctx.closePath();
        ctx.clip();
        ctx.filter = 'brightness(0.8) saturate(0.65)';
        this.paintGroundTiles(ctx, TILE_DIRT_TRAIL, 160, 70);
        ctx.filter = 'none';
        const ends = ctx.createLinearGradient(0, 0, 160, 0);
        ends.addColorStop(0, 'transparent');
        ends.addColorStop(0.18, 'white');
        ends.addColorStop(0.82, 'white');
        ends.addColorStop(1, 'transparent');
        ctx.globalCompositeOperation = 'destination-in';
        ctx.fillStyle = ends;
        ctx.fillRect(0, 0, 160, 70);
        canvas.refresh();
      }
    }
    this.scene.add.image(1040, 705, key).setOrigin(0, 0).setDepth(DEPTH_GROUND_BASE + 1);
  }

  /**
   * BUG-029: Dải chuyển tiếp địa hình tự nhiên giữa Làng Bellhollow và Nông Trại Trú Ẩn tại ranh giới y = 560.
   * Xóa sạch 100% đường cắt ngang và mảng khối sắc cạnh, hòa quyện mượt mà giữa đường mòn làng và đường nông trại.
   */
  private renderVillageToFarmTransition(seamY: number): void {
    const turfGfx = this.scene.add.graphics();
    turfGfx.setDepth(DEPTH_GROUND_TURF);

    // 1. Mảng rêu và cỏ rừng hữu cơ đan xen phía Tây lối đi (x: 520..620, y: 535..585)
    turfGfx.fillStyle(0x233324, 0.72);
    turfGfx.fillEllipse(570, seamY - 12, 100, 36);
    turfGfx.fillStyle(0x283b27, 0.65);
    turfGfx.fillEllipse(595, seamY + 10, 90, 32);
    turfGfx.fillStyle(0x1e2c1e, 0.80);
    turfGfx.fillEllipse(545, seamY + 4, 80, 28);

    // 2. Mảng rêu và cỏ rừng hữu cơ đan xen phía Đông lối đi (x: 680..780, y: 535..585)
    turfGfx.fillStyle(0x253526, 0.70);
    turfGfx.fillEllipse(720, seamY - 10, 95, 34);
    turfGfx.fillStyle(0x2b3d29, 0.62);
    turfGfx.fillEllipse(745, seamY + 12, 90, 32);
    turfGfx.fillStyle(0x1e2b1e, 0.78);
    turfGfx.fillEllipse(695, seamY + 6, 85, 30);

    // 3. Dải chuyển tiếp nền đường đất qua ranh giới (x: 625..675, y: seamY - 20 .. seamY + 20)
    turfGfx.fillStyle(0x4a3726, 0.50);
    turfGfx.fillRoundedRect(626, seamY - 16, 48, 32, 6);
    turfGfx.fillStyle(0x5c442f, 0.40);
    turfGfx.fillRoundedRect(632, seamY - 10, 36, 20, 4);

    this.registerCullable(turfGfx, 650, seamY, 200);

    // 4. Đá cuội và sỏi tự nhiên hai bên lề đường chuyển tiếp (depth -88)
    const stonesGfx = this.scene.add.graphics();
    stonesGfx.setDepth(DEPTH_GROUND_STONES);
    const borderStones = [
      { x: 628, y: seamY - 14, w: 8, h: 5, c: 0x545b61 },
      { x: 624, y: seamY + 6, w: 9, h: 6, c: 0x626a71 },
      { x: 627, y: seamY + 18, w: 7, h: 5, c: 0x4e555b },
      { x: 672, y: seamY - 12, w: 8, h: 5, c: 0x565d63 },
      { x: 675, y: seamY + 8, w: 10, h: 6, c: 0x656c73 },
      { x: 671, y: seamY + 20, w: 7, h: 4, c: 0x4f565c }
    ];
    for (const st of borderStones) {
      stonesGfx.fillStyle(0x101713, 0.45);
      stonesGfx.fillEllipse(st.x + 1, st.y + 2, st.w + 2, st.h);
      stonesGfx.fillStyle(st.c, 1);
      stonesGfx.fillRoundedRect(st.x - Math.round(st.w / 2), st.y - Math.round(st.h / 2), st.w, st.h, 2);
    }
    this.registerCullable(stonesGfx, 650, seamY, 200);
  }

  /**
   * C4-134-01: Dải chuyển tiếp địa hình tự nhiên giữa Lối Mòn Xuyên Sương (Fog Crossing) và Làng Chuông (Bellhollow) tại x = 480.
   * Xóa sạch 100% khe hở 1px dưới camera zoom 2.2x và xóa cảm giác bị cắt đôi theo đường thẳng.
   */
  private renderFogCrossingToVillageTransition(seamX: number): void {
    // 1. Mảng cỏ rêu đan xen và dải phủ ranh giới (Seam Cover Strip - depth -90)
    const turfGfx = this.scene.add.graphics();
    turfGfx.setDepth(DEPTH_GROUND_TURF);

    // Mảng rêu và cỏ rừng phía Bắc lối đi (y: 60..200)
    turfGfx.fillStyle(0x233324, 0.76);
    turfGfx.fillEllipse(seamX - 15, 95, 120, 48);
    turfGfx.fillStyle(0x2a3d28, 0.70);
    turfGfx.fillEllipse(seamX + 20, 135, 110, 42);
    turfGfx.fillStyle(0x203020, 0.82);
    turfGfx.fillEllipse(seamX - 10, 180, 100, 36);

    // Mảng rêu và cỏ rừng phía Nam lối đi (y: 260..360)
    turfGfx.fillStyle(0x223222, 0.78);
    turfGfx.fillEllipse(seamX + 10, 280, 110, 44);
    turfGfx.fillStyle(0x283b27, 0.72);
    turfGfx.fillEllipse(seamX - 20, 320, 120, 46);
    turfGfx.fillStyle(0x1e2d1f, 0.85);
    turfGfx.fillEllipse(seamX + 15, 350, 130, 48);

    // Dải chuyển tiếp mặt đường Transition Blend Strip (rộng 100px: seamX - 50 .. seamX + 50, y: 206..258)
    // Nối liền mạch nền đất nâu ấm từ Fog Crossing sang đường đá cuội của Bellhollow
    turfGfx.fillStyle(0x453424, 0.65);
    turfGfx.fillRect(seamX - 50, 210, 100, 44);
    turfGfx.fillStyle(0x5a4430, 0.55);
    turfGfx.fillRect(seamX - 35, 216, 70, 32);
    turfGfx.fillStyle(0x6e533b, 0.45);
    turfGfx.fillRect(seamX - 20, 222, 40, 20);

    this.registerCullable(turfGfx, seamX, 230, 200);

    // 2. Đá lát cổ, đá cuội và sỏi bước chân bắc cầu qua ranh giới (depth -88)
    const stonesGfx = this.scene.add.graphics();
    stonesGfx.setDepth(DEPTH_GROUND_STONES);
    const borderStones = [
      { x: seamX - 32, y: 216, w: 10, h: 6, c: 0x545b61 },
      { x: seamX - 12, y: 214, w: 12, h: 7, c: 0x626a71 },
      { x: seamX + 10, y: 215, w: 11, h: 6, c: 0x586066 },
      { x: seamX + 28, y: 218, w: 9, h: 5, c: 0x4e555b },
      { x: seamX - 25, y: 248, w: 11, h: 6, c: 0x565d63 },
      { x: seamX - 6, y: 250, w: 13, h: 7, c: 0x656c73 },
      { x: seamX + 16, y: 247, w: 10, h: 6, c: 0x596168 },
      { x: seamX + 34, y: 249, w: 8, h: 5, c: 0x4f565c },
      // Phiến đá bước chân ở lòng đường
      { x: seamX - 18, y: 232, w: 14, h: 8, c: 0x687077 },
      { x: seamX + 8, y: 231, w: 16, h: 9, c: 0x727b82 }
    ];
    for (const st of borderStones) {
      stonesGfx.fillStyle(0x101713, 0.45);
      stonesGfx.fillEllipse(st.x + 1, st.y + 2, st.w + 2, st.h);
      stonesGfx.fillStyle(st.c, 1);
      stonesGfx.fillRoundedRect(st.x - Math.round(st.w / 2), st.y - Math.round(st.h / 2), st.w, st.h, 2);
    }
    this.registerCullable(stonesGfx, seamX, 230, 200);

    // 3. V152-03: Tỉa gọn bụi cây quanh cổng Garth (#5): xóa bụi đè người và tràn lòng đường, chỉ giữ bụi gọn ở rìa hàng rào hai bên
    this.createDenseBush(seamX - 24, 186);
    this.createDenseBush(seamX - 22, 286);
  }

  /**
   * C4-13-20: Dải chuyển tiếp địa hình giữa Đường Mòn Quanh Co và Đầm Lầy Tĩnh Lặng tại x = 2880 (Dải rộng 200px: 2780..2980).
   */
  private renderCrookedPathToMireTransition(seamX: number, tiledRoad: boolean): void {
    // 1.1. Mảng cỏ sẫm, thảm rêu ẩm và bờ đất đan xen bắc cầu qua ranh giới (depth: -90)
    const turfGfx = this.scene.add.graphics();
    turfGfx.setDepth(DEPTH_GROUND_TURF);

    // Cụm rêu và bùn đất hữu cơ phía Bắc đường mòn (y: 110..265)
    turfGfx.fillStyle(0x1a2620, 0.72);
    turfGfx.fillEllipse(seamX - 10, 160, 160, 48);
    turfGfx.fillStyle(0x233328, 0.65);
    turfGfx.fillEllipse(seamX + 25, 205, 140, 42);
    turfGfx.fillStyle(0x18241d, 0.80);
    turfGfx.fillEllipse(seamX - 35, 235, 110, 36);

    // Cụm rêu và bùn đất hữu cơ phía Nam đường mòn (y: 335..600)
    turfGfx.fillStyle(0x1a2620, 0.75);
    turfGfx.fillEllipse(seamX + 15, 360, 150, 45);
    turfGfx.fillStyle(0x223226, 0.68);
    turfGfx.fillEllipse(seamX - 25, 410, 140, 44);
    turfGfx.fillStyle(0x17221b, 0.82);
    turfGfx.fillEllipse(seamX + 20, 480, 160, 50);
    turfGfx.fillStyle(0x1b2820, 0.70);
    turfGfx.fillEllipse(seamX - 15, 550, 150, 46);

    if (!tiledRoad) {
      // Mảng đất nén mờ mịn chuyển tiếp hai bên mép đường (y: 276..284 và y: 316..324)
      turfGfx.fillStyle(0x383125, 0.75);
      turfGfx.fillRect(seamX - 70, 276, 140, 7);
      turfGfx.fillRect(seamX - 70, 317, 140, 7);

      // C4-132-06: Dải chuyển tiếp địa hình mặt đường Transition Blend Strip (rộng 200px: seamX - 100 .. seamX + 100)
      // Nối liền mạch màu đất rừng sang bùn đầm lầy, xóa sạch đường cắt dọc
      turfGfx.fillStyle(0x383023, 0.50);
      turfGfx.fillRect(seamX - 100, 280, 200, 38);
      turfGfx.fillStyle(0x272b25, 0.45);
      turfGfx.fillRect(seamX - 35, 280, 85, 38);
    }

    this.registerCullable(turfGfx, seamX, 300, 260);

    // 1.2. Đá cuội, sỏi rừng và sỏi đầm lầy rải rác (Pebbles & Fieldstones)
    const stonesGfx = this.scene.add.graphics();
    stonesGfx.setDepth(DEPTH_GROUND_STONES);
    const stoneList = [
      { x: seamX - 42, y: 275, w: 9, h: 5, c: 0x48524d },
      { x: seamX - 16, y: 274, w: 7, h: 4, c: 0x36403b },
      { x: seamX + 14, y: 276, w: 10, h: 6, c: 0x4f5a54 },
      { x: seamX + 38, y: 273, w: 8, h: 5, c: 0x3a4540 },
      { x: seamX - 35, y: 325, w: 9, h: 5, c: 0x3d4742 },
      { x: seamX - 8, y: 326, w: 11, h: 6, c: 0x4e5852 },
      { x: seamX + 22, y: 324, w: 8, h: 4, c: 0x38423d },
      { x: seamX + 46, y: 327, w: 10, h: 5, c: 0x49534d },
      // Rải rác trên thảm cỏ
      { x: seamX - 55, y: 215, w: 12, h: 7, c: 0x39433e },
      { x: seamX + 48, y: 228, w: 10, h: 6, c: 0x47524c },
      { x: seamX - 30, y: 385, w: 11, h: 6, c: 0x3d4742 },
      { x: seamX + 35, y: 440, w: 13, h: 7, c: 0x45504a }
    ];
    for (const st of stoneList) {
      // Bóng sỏi
      stonesGfx.fillStyle(0x0e1411, 0.45);
      stonesGfx.fillEllipse(st.x + 1, st.y + 2, st.w + 2, st.h);
      // Thân đá cuội
      stonesGfx.fillStyle(st.c, 1);
      stonesGfx.fillRoundedRect(st.x - Math.round(st.w / 2), st.y - Math.round(st.h / 2), st.w, st.h, 2);
    }
    this.registerCullable(stonesGfx, seamX, 300, 260);

    // 1.3. Bụi cây tự nhiên (Dense Bushes & Shrubs) mọc đan xen hai bên xóa sổ đường cắt dọc
    this.createDenseBush(seamX - 35, 235);
    this.createDenseBush(seamX + 25, 245);
    this.createDenseBush(seamX - 25, 365);
    this.createDenseBush(seamX + 30, 370);
    this.createDenseBush(seamX - 60, 160);
    this.createDenseBush(seamX + 45, 490);

    // 1.4. Lớp sương mù biên giới đan xen (Border Mist Layer) tại depth -65
    const addSeamFog = (x: number, y: number, drift: number) => {
      const mist = this.scene.add.image(x, y, SPRITE_FOG_SMOOTH);
      mist.setOrigin(0.5, 0.5);
      mist.setScale(1.2, 0.85);
      mist.setAlpha(0.38);
      mist.setTint(0x1b2722);
      mist.setDepth(DEPTH_GROUND_MIST);
      this.registerCullable(mist, x, y, 110);
      if (this.scene.tweens && drift > 0) {
        this.scene.tweens.add({
          targets: mist,
          x: x + drift,
          duration: 6800,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut'
        });
      }
    };
    addSeamFog(seamX - 15, 195, 25);
    addSeamFog(seamX, 300, 20);
    addSeamFog(seamX + 15, 420, 28);
    addSeamFog(seamX - 10, 540, 22);
  }

  /**
   * C4-13-20: Dải chuyển tiếp địa hình giữa Đầm Lầy Tĩnh Lặng và Miếu Chuông Phế Tích tại x = 4000 (Dải rộng 200px: 3900..4100).
   */
  private renderMireToShrineTransition(seamX: number, tiledRoad: boolean): void {
    const turfGfx = this.scene.add.graphics();
    turfGfx.setDepth(DEPTH_GROUND_TURF);

    // Mảng đất và đá vụn chuyển tiếp từ bùn lầy sang sân đá phế tích miếu cổ
    turfGfx.fillStyle(0x1c2522, 0.75);
    turfGfx.fillEllipse(seamX - 15, 170, 150, 46);
    turfGfx.fillStyle(0x252e2c, 0.70);
    turfGfx.fillEllipse(seamX + 20, 210, 140, 42);
    turfGfx.fillStyle(0x1a2320, 0.78);
    turfGfx.fillEllipse(seamX - 20, 360, 150, 44);
    turfGfx.fillStyle(0x27302d, 0.68);
    turfGfx.fillEllipse(seamX + 25, 420, 140, 45);

    // Mảnh phiến đá lát cổ phong hóa vỡ rải rác
    turfGfx.fillStyle(0x353f45, 0.85);
    turfGfx.fillRect(seamX - 50, 275, 18, 10);
    turfGfx.fillRect(seamX - 15, 273, 22, 12);
    turfGfx.fillRect(seamX + 20, 276, 20, 11);
    turfGfx.fillRect(seamX + 55, 274, 18, 10);
    turfGfx.fillRect(seamX - 35, 287, 24, 12);
    turfGfx.fillRect(seamX + 8, 285, 22, 11);

    if (!tiledRoad) {
      // C4-132-06: Dải chuyển tiếp bùn lầy sang sân đá phế tích miếu cổ (Transition Blend Strip 200px)
      turfGfx.fillStyle(0x26302e, 0.55);
      turfGfx.fillRect(seamX - 100, 270, 200, 36);
      turfGfx.fillStyle(0x313d39, 0.40);
      turfGfx.fillRect(seamX - 25, 270, 80, 36);
    }

    this.registerCullable(turfGfx, seamX, 280, 260);

    // Bụi rậm và sỏi đá tự nhiên hai bên lối vào
    this.createDenseBush(seamX - 25, 235);
    this.createDenseBush(seamX + 25, 245);
    this.createDenseBush(seamX - 25, 335);
    this.createDenseBush(seamX + 20, 340);

    // Sương mù biên giới miếu cổ
    const mist = this.scene.add.image(seamX, 280, SPRITE_FOG_SMOOTH);
    mist.setOrigin(0.5, 0.5);
    mist.setScale(1.25, 0.85);
    mist.setAlpha(0.35);
    mist.setTint(0x181e26);
    mist.setDepth(DEPTH_GROUND_MIST);
    this.registerCullable(mist, seamX, 280, 120);
    if (this.scene.tweens) {
      this.scene.tweens.add({
        targets: mist,
        x: seamX + 20,
        duration: 7200,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });
    }
  }

  /**
   * C4-13-20 & V152-03: Dải chuyển tiếp địa hình giữa Làng Bellhollow và Đường Mòn Quanh Co / Rừng Ngoại Vi tại x = 1600.
   * Làm mượt (alpha blend) 100% đường cắt màu sáng–tối thẳng đứng ở ranh giới tiếp giáp (Dải rộng 160px: 1520..1680, Y: 0..560).
   */
  private renderVillageToForestTransition(seamX: number): void {
    const turfGfx = this.scene.add.graphics();
    turfGfx.setDepth(DEPTH_GROUND_TURF);

    // V152-03: Alpha Blend đa tầng phủ suốt chiều dọc Y (0..560) để triệt tiêu hoàn toàn đường cắt thẳng đứng
    const blendSteps = 16;
    const blendWidth = 160;
    const startX = seamX - blendWidth / 2;
    const stepW = blendWidth / blendSteps;
    for (let i = 0; i < blendSteps; i++) {
      const bx = startX + i * stepW;
      const progress = i / (blendSteps - 1);
      // Chuyển sắc từ cỏ sáng sang nền rừng tối
      turfGfx.fillStyle(0x22321e, 0.12 + progress * 0.48);
      turfGfx.fillRect(bx, 0, stepW + 1, 560);
    }

    // Mảng đất và rêu rừng bìa làng hữu cơ đan xen
    turfGfx.fillStyle(0x273622, 0.72);
    turfGfx.fillEllipse(seamX - 10, 180, 140, 44);
    turfGfx.fillStyle(0x2c3b26, 0.65);
    turfGfx.fillEllipse(seamX + 15, 220, 130, 40);
    turfGfx.fillStyle(0x253420, 0.75);
    turfGfx.fillEllipse(seamX - 15, 350, 140, 42);
    turfGfx.fillStyle(0x2b3924, 0.68);
    turfGfx.fillEllipse(seamX + 20, 400, 130, 40);

    // C4-132-06 & V152-03: Dải chuyển tiếp đường đất Làng sang Đường Mòn Quanh Co bo cong mượt mà
    turfGfx.fillStyle(0x3e3527, 0.50);
    turfGfx.fillRoundedRect(seamX - 90, 258, 180, 48, 8);
    turfGfx.fillStyle(0x312b20, 0.40);
    turfGfx.fillRoundedRect(seamX - 20, 260, 70, 44, 6);

    this.registerCullable(turfGfx, seamX, 280, 560);

    // Bụi cây tự nhiên và sương mù bìa rừng
    this.createDenseBush(seamX - 15, 240);
    this.createDenseBush(seamX + 20, 245);
    this.createDenseBush(seamX - 15, 325);
    this.createDenseBush(seamX + 20, 330);

    const mist = this.scene.add.image(seamX, 282, SPRITE_FOG_SMOOTH);
    mist.setOrigin(0.5, 0.5);
    mist.setScale(1.2, 0.8);
    mist.setAlpha(0.32);
    mist.setTint(0x17221b);
    mist.setDepth(DEPTH_GROUND_MIST);
    this.registerCullable(mist, seamX, 282, 110);
    if (this.scene.tweens) {
      this.scene.tweens.add({
        targets: mist,
        x: seamX + 20,
        duration: 7000,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });
    }
  }

  // ===========================================================================
  // V1.4 - P6: ĐỊA HÌNH & KIẾN TRÚC 3 TIỂU KHU KHÁM PHÁ (SUB-AREAS)
  // ===========================================================================

  private renderSubBellWorkshopTerrain(bounds: { x: number; y: number; width: number; height: number }): void {
    const texKey = 'sub_bell_workshop_ground_baked_v15';
    if (!this.scene.textures.exists(texKey)) {
      const canvasTex = this.scene.textures.createCanvas(texKey, bounds.width, bounds.height);
      if (canvasTex) {
        const ctx = canvasTex.getContext();
        ctx.imageSmoothingEnabled = false;
        ctx.filter = 'brightness(0.74) saturate(0.68)';
        this.paintGroundTiles(ctx, TILE_FOREST_GRASS, bounds.width, bounds.height);

        // The trail continues from (1360,1040) into the weathered workshop floor.
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(215, 0);
        ctx.lineTo(265, 0);
        ctx.lineTo(269, 63);
        ctx.lineTo(294, 114);
        ctx.lineTo(276, 173);
        ctx.lineTo(209, 168);
        ctx.lineTo(211, 112);
        ctx.lineTo(224, 65);
        ctx.closePath();
        ctx.clip();
        this.paintGroundTiles(ctx, TILE_DIRT_TRAIL, bounds.width, bounds.height);
        ctx.restore();

        ctx.save();
        ctx.beginPath();
        ctx.ellipse(240, 208, 141, 126, 0, 0, Math.PI * 2);
        ctx.clip();
        ctx.filter = 'brightness(0.58) saturate(0.66)';
        this.paintGroundTiles(ctx, TILE_STONE_FLOOR, bounds.width, bounds.height);
        ctx.restore();
        ctx.filter = 'none';
        canvasTex.refresh();
      }
    }
    this.scene.add.image(bounds.x, bounds.y, texKey).setOrigin(0, 0).setDepth(DEPTH_GROUND_BASE);
  }

  private createDirtTrailPattern(ctx: CanvasRenderingContext2D, worldX: number, worldY: number): CanvasPattern | null {
    const tile = this.scene.textures.get(TILE_DIRT_TRAIL).getSourceImage() as HTMLImageElement;
    const pattern = ctx.createPattern(tile, 'repeat');
    pattern?.setTransform(new DOMMatrix().translate(-(worldX % tile.width), -(worldY % tile.height)));
    return pattern;
  }

  private paintGroundTiles(ctx: CanvasRenderingContext2D, texture: string, width: number, height: number): void {
    const image = this.scene.textures.get(texture).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
    const pattern = ctx.createPattern(image, 'repeat');
    if (pattern) {
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, width, height);
    }
  }

  private renderSubRootCellarTerrain(bounds: { x: number; y: number; width: number; height: number }): void {
    const texKey = 'sub_root_cellar_ground_baked_v14';
    if (!this.scene.textures.exists(texKey)) {
      const W = bounds.width;
      const H = bounds.height;
      const canvasTex = this.scene.textures.createCanvas(texKey, W, H);
      if (canvasTex) {
        const ctx = canvasTex.getContext();
        ctx.imageSmoothingEnabled = false;
        ctx.fillStyle = '#171c18';
        ctx.fillRect(0, 0, W, H);

        ctx.fillStyle = '#222b24';
        ctx.fillRect(100, 50, 440, 300);

        ctx.strokeStyle = '#3d2e1e';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(120, 200);
        ctx.bezierCurveTo(220, 140, 320, 260, 520, 190);
        ctx.stroke();

        canvasTex.refresh();
      }
    }
    const ground = this.scene.add.image(bounds.x, bounds.y, texKey);
    ground.setOrigin(0, 0);
    ground.setDepth(DEPTH_GROUND_BASE);
    this.registerCullable(ground, bounds.x + bounds.width / 2, bounds.y + bounds.height / 2, bounds.width);
  }

  private renderSubWhisperingClearingTerrain(bounds: { x: number; y: number; width: number; height: number }): void {
    const texKey = 'sub_whispering_clearing_ground_baked_v14';
    if (!this.scene.textures.exists(texKey)) {
      const W = bounds.width;
      const H = bounds.height;
      const canvasTex = this.scene.textures.createCanvas(texKey, W, H);
      if (canvasTex) {
        const ctx = canvasTex.getContext();
        ctx.imageSmoothingEnabled = false;
        ctx.fillStyle = '#1f1a29';
        ctx.fillRect(0, 0, W, H);

        const cx = W / 2;
        const cy = H / 2;
        ctx.strokeStyle = 'rgba(110, 90, 150, 0.26)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, 130, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx, cy, 75, 0, Math.PI * 2);
        ctx.stroke();

        canvasTex.refresh();
      }
    }
    const ground = this.scene.add.image(bounds.x, bounds.y, texKey);
    ground.setOrigin(0, 0);
    ground.setDepth(DEPTH_GROUND_BASE);
    this.registerCullable(ground, bounds.x + bounds.width / 2, bounds.y + bounds.height / 2, bounds.width);
  }

  private renderSubBellWorkshopDecorations(zone: ZoneData): void {
    const b = zone.bounds;
    const bench = zone.interactables.find(item => item.id === 'inspect_ancient_workbench');
    if (bench) this.createCraftingBench(bench, 60);

    const debris = zone.colliders.find(spec => spec.id === 'bw_scrap_pile');
    if (debris?.isSolid && this.scene.textures.exists(SPRITE_ROCK_LARGE_MOSSY_V14)) {
      this.placeFootAnchoredSprite(debris.x + debris.width / 2, debris.y + debris.height,
        SPRITE_ROCK_LARGE_MOSSY_V14, 0.85, 26 / 30).setName(debris.id).setTint(0xc2b7a4);
      this.createStaticBoxCollider(debris.x, debris.y, debris.width, debris.height, debris.id);
    }

    const pickup = this.interactables.find(item => item.id === 'inspect_runed_iron_part');
    if (pickup) {
      this.runedIronPickup = this.scene.add.image(pickup.x, pickup.y, SPRITE_RES_RUNED_IRON)
        .setOrigin(0.5, 18 / 24).setScale(1.5).setDepth(pickup.y).setName(pickup.id);
    }

    // The mold is stored in a crate. Keep the crate after the quest item is taken.
    const mold = zone.interactables.find(item => item.id === 'inspect_bell_mold');
    if (mold) {
      this.placeFootAnchoredSprite(mold.x, mold.y, SPRITE_PROP_CRATE_WEATHERED_V14).setName(mold.id);
      this.createStaticBoxCollider(mold.x - 8, mold.y - 7, 16, 7, mold.id);
    }
    const journal = zone.interactables.find(item => item.id === 'inspect_blacksmith_journal');
    if (journal) this.createTornJournalScrapProp(journal.x, journal.y, journal.id);
    const stele = zone.interactables.find(item => item.id === 'inspect_black_knight_stele');
    if (stele) {
      this.placeFootAnchoredSprite(stele.x, stele.y, SPRITE_PROP_ANCIENT_MONOLITH_V14, 0.7).setName(stele.id);
      this.createStaticBoxCollider(stele.x - 9, stele.y - 8, 18, 8, stele.id);
    }

    // Quầng sáng đèn treo cổ
    const lampGfx = this.scene.add.graphics();
    lampGfx.fillStyle(0xffaa33, 0.25);
    lampGfx.fillCircle(b.x + 240, b.y + 80, 60);
    lampGfx.setDepth(DEPTH_GROUND_DECALS);
    this.registerCullable(lampGfx, b.x + 240, b.y + 80, 60);
  }

  public removeRunedIronPickup(): void {
    this.runedIronPickup?.destroy();
    this.runedIronPickup = undefined;
    this.interactables = this.interactables.filter(item => item.actionId !== 'collect_runed_iron_part');
  }

  private renderSubRootCellarDecorations(zone: ZoneData): void {
    const b = zone.bounds;
    // Masonry, spring and fungus have a single owner in the Tiled scene.
    // Khóm nấm rừng quý hiếm phát huỳnh quang lam ngọc
    const bioGfx = this.scene.add.graphics();
    bioGfx.fillStyle(0x38b2ac, 0.11);
    bioGfx.fillCircle(b.x + 120, b.y + 140, 36);
    bioGfx.fillCircle(b.x + 200, b.y + 180, 50);
    bioGfx.fillCircle(b.x + 440, b.y + 180, 50);

    bioGfx.setDepth(DEPTH_GROUND_DECALS);
    this.registerCullable(bioGfx, b.x + 320, b.y + 180, 240);
  }

  private renderSubWhisperingClearingDecorations(zone: ZoneData): void {
    const b = zone.bounds;
    const cx = b.x + zone.bounds.width / 2;
    const cy = b.y + zone.bounds.height / 2;

    // V15-FIX-09: Sử dụng 100% Sprite Cây Pixel Art thật thay vì vẽ Ellipse bằng Graphics
    const treeAngles = [0, 0.7, 1.4, 2.2, 2.9, 3.6, 4.3, 5.1, 5.8];
    for (const ang of treeAngles) {
      const tx = cx + Math.cos(ang) * 140;
      const ty = cy + Math.sin(ang) * 115;
      this.createTree(tx, ty, 'Cây Cổ Thụ Thì Thầm', false);
    }

    // 3 Cột đá vọng âm bố trí hình tam giác giao thoa tiếng chuông
    const pillarPositions = [
      { x: b.x + 140, y: b.y + 110, id: '1' },
      { x: b.x + 240, y: b.y + 210, id: '2' },
      { x: b.x + 340, y: b.y + 110, id: '3' }
    ];

    for (const p of pillarPositions) {
      // HW-AG-FIX-21: Thay thế khối chữ nhật tím placeholder bằng sprite Cột Đá Cổ Ngữ chính thức
      const pillarSprite = this.safeAddImage(p.x, p.y + 22, SPRITE_PILLAR_EYE, SPRITE_PROP_ANCIENT_MONOLITH_V14);
      pillarSprite.setOrigin(0.5, 1.0);
      pillarSprite.setScale(0.95);
      pillarSprite.setTint(0xd8c4f0);
      pillarSprite.setDepth(p.y + 10);
      this.registerCullable(pillarSprite, p.x, p.y, 48);

      // Quầng hào quang tím mờ ảo nhấp nháy
      const aura = this.scene.add.graphics();
      aura.fillStyle(0x8e44ad, 0.15);
      aura.fillCircle(p.x, p.y, 45);
      aura.setDepth(DEPTH_GROUND_DECALS);
      this.registerCullable(aura, p.x, p.y, 45);
      if (this.scene.tweens) {
        this.scene.tweens.add({
          targets: aura,
          alpha: 0.05,
          duration: 3000 + Math.random() * 1500,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut'
        });
      }
    }
  }

  public detectCurrentZone(pos: Point2D): ZoneId {
    // Resolve ownership without changing the active zone until GameScene accepts the crossing.
    for (const zone of this.sortedZonesByArea) {
      const b = zone.bounds;
      if (pos.x >= b.x && pos.x < b.x + b.width && pos.y >= b.y && pos.y < b.y + b.height) {
        return zone.id;
      }
    }
    return this.activeZoneId;
  }

  public checkInteractableNearby(pos: Point2D, radius: number = 38): InteractableSpec | null {
    // C4-12-29: Tối ưu so sánh khoảng cách với delta rejection và bình phương bán kính (loại bỏ Math.sqrt)
    const radiusSq = radius * radius;
    for (let i = 0; i < this.interactables.length; i++) {
      const item = this.interactables[i];
      const dx = pos.x - item.x;
      if (Math.abs(dx) > radius) continue;
      const dy = pos.y - item.y;
      if (Math.abs(dy) > radius) continue;
      if (dx * dx + dy * dy <= radiusSq) {
        return item;
      }
    }
    return null;
  }

  /**
   * C4-13-07: Tìm vật thể tương tác gần nhất trong phạm vi gợi ý (maxRadius mặc định 65px)
   * Trả về thông tin vật thể kèm khoảng cách chính xác để tính toán độ mờ (proximity alpha)
   */
  public checkInteractableProximity(pos: Point2D, maxRadius: number = 65): { item: InteractableSpec; dist: number } | null {
    let closestItem: InteractableSpec | null = null;
    let closestDistSq = maxRadius * maxRadius;

    for (let i = 0; i < this.interactables.length; i++) {
      const item = this.interactables[i];
      const dx = pos.x - item.x;
      if (Math.abs(dx) > maxRadius) continue;
      const dy = pos.y - item.y;
      if (Math.abs(dy) > maxRadius) continue;
      const distSq = dx * dx + dy * dy;
      if (distSq <= closestDistSq) {
        closestDistSq = distSq;
        closestItem = item;
      }
    }

    if (closestItem) {
      return { item: closestItem, dist: Math.sqrt(closestDistSq) };
    }
    return null;
  }

  /**
   * HW-BUG-#6 / BUG-049: Lấy danh sách toàn bộ vật thể tương tác hợp lệ trong bán kính gợi ý
   * giúp GameScene đánh giá đầy đủ tất cả candidate mà không bị vật thể gần hơn che lấp.
   */
  public getNearbyInteractables(pos: Point2D, maxRadius: number = 65): { item: InteractableSpec; dist: number }[] {
    const results: { item: InteractableSpec; dist: number }[] = [];
    const maxRadiusSq = maxRadius * maxRadius;
    for (let i = 0; i < this.interactables.length; i++) {
      const item = this.interactables[i];
      const dx = pos.x - item.x;
      if (Math.abs(dx) > maxRadius) continue;
      const dy = pos.y - item.y;
      if (Math.abs(dy) > maxRadius) continue;
      const distSq = dx * dx + dy * dy;
      if (distSq <= maxRadiusSq) {
        results.push({ item, dist: Math.sqrt(distSq) });
      }
    }
    return results;
  }

  /**
   * C4-12-29: Đăng ký một thực thể môi trường vào hệ thống Camera Frustum Culling
   */
  public registerCullable(gameObject: any, x?: number, y?: number, radius: number = 80): void {
    if (!gameObject || typeof gameObject.setVisible !== 'function') return;
    const posX = x !== undefined ? x : (gameObject.x || 0);
    const posY = y !== undefined ? y : (gameObject.y || 0);
    this.cullableObjects.push({
      gameObject,
      x: posX,
      y: posY,
      radius
    });
    CullingOptimizationModule.getInstance().register(gameObject, posX, posY, radius);
  }

  /**
   * C4-12-29: Thống kê hiệu năng Camera Culling (tổng số đối tượng đăng ký và số đối tượng đang hiển thị)
   */
  public getCullableStats(): { total: number; visible: number; culled: number } {
    return CullingOptimizationModule.getInstance().getStats();
  }

  /**
   * C4-12-29 / V15-27: Cập nhật culling theo camera frustum với biên lề an toàn 160px giữ vững 60 FPS
   */
  public updateCameraCulling(camera: Phaser.Cameras.Scene2D.Camera): void {
    if (!camera || !camera.worldView) return;
    CullingOptimizationModule.getInstance().update(camera, 160);
  }

  /**
   * C4-13-20: Tự động đặt trạng thái ngủ đông (setActive(false), setVisible(false))
   * cho các đối tượng trang trí của những phân khu ở xa ngoài tầm nhìn để máy nạp và xử lý ít tài nguyên hơn.
   */
  public hibernateDistantZoneObjects(currentZoneId: ZoneId): void {
    const activeZone = this.zones.get(currentZoneId);
    if (!activeZone) return;

    // Xác định biên an toàn quanh phân khu hiện tại (bao gồm cả phân khu liền kề trong cự ly 1200px)
    const activeMinX = activeZone.bounds.x - 1200;
    const activeMaxX = activeZone.bounds.x + activeZone.bounds.width + 1200;
    const activeMinY = activeZone.bounds.y - 1000;
    const activeMaxY = activeZone.bounds.y + activeZone.bounds.height + 1000;

    for (let i = 0; i < this.cullableObjects.length; i++) {
      const obj = this.cullableObjects[i];
      if ((obj.gameObject as any).isPlayer || obj.gameObject === (this.scene as any).player) {
        continue;
      }
      const isFarDistant = (
        obj.x < activeMinX || obj.x > activeMaxX ||
        obj.y < activeMinY || obj.y > activeMaxY
      );

      if (isFarDistant) {
        if (obj.gameObject.visible) obj.gameObject.setVisible(false);
        if (typeof obj.gameObject.setActive === 'function' && obj.gameObject.active) {
          obj.gameObject.setActive(false);
        }
      }
    }
    CullingOptimizationModule.getInstance().markDirty();
  }

  /**
   * C4-13-02: Tự động giảm độ đậm (alpha = 0.35) khi nhân vật đi bên dưới tán cây
   * để người chơi luôn luôn nhìn thấy rõ nhân vật của mình.
   */
  private lastCanopyPX: number = Number.NaN;
  private lastCanopyPY: number = Number.NaN;
  private canopyAlphaSettled: boolean = false;

  public updateCanopyTransparency(playerX: number, playerY: number): void {
    if (
      this.canopyAlphaSettled &&
      Math.abs(playerX - this.lastCanopyPX) < 3 &&
      Math.abs(playerY - this.lastCanopyPY) < 3
    ) {
      return;
    }
    this.lastCanopyPX = playerX;
    this.lastCanopyPY = playerY;
    let allSettled = true;
    const occluders = this.treeCanopyGroup.getChildren() as Phaser.GameObjects.Image[];
    for (let i = 0; i < occluders.length; i++) {
      const obj = occluders[i];
      if (!obj.active || !obj.visible) continue;

      // HW-DEV05-Q6 (M5): Fast distance early-reject giữ thời gian duyệt < 0.04ms ngay cả trong rừng dày
      const dx = Math.abs(obj.x - playerX);
      const dy = Math.abs(obj.y - playerY);
      if (dx > 210 || dy > 260) {
        if (obj.alpha !== 1.0) {
          obj.alpha = 1.0;
        }
        continue;
      }

      const halfW = (obj.displayWidth || 80) * 0.46;
      const height = obj.displayHeight || 110;
      const baseY = (obj.getData('occluderBaseY') as number | undefined) ?? obj.y;
      const topY = obj.y - height * (obj.originY || 0.9);
      const minAlpha = (obj.getData('occluderMinAlpha') as number | undefined) ?? 0.38;

      // HW-DEV05-Q6 (M2): Chỉ làm mờ mượt khi Meliodas thực sự đi KHUẤT PHÍA SAU mái nhà / tán cây (playerY < baseY - 2)
      const isOccludedBehind = (
        playerX >= obj.x - halfW &&
        playerX <= obj.x + halfW &&
        playerY >= topY - 4 &&
        playerY < baseY - 2
      );

      const targetAlpha = isOccludedBehind ? minAlpha : 1.0;
      if (Math.abs(obj.alpha - targetAlpha) > 0.04) {
        obj.alpha = Phaser.Math.Linear(obj.alpha, targetAlpha, 0.24);
        allSettled = false;
      } else if (obj.alpha !== targetAlpha) {
        obj.alpha = targetAlpha;
      }
    }
    this.canopyAlphaSettled = allSettled;
  }

  /**
   * V1.4: Bảng Tin Dị Thường (The Anomaly Notice Board) tại Quảng Trường Làng Bellhollow (x: 750, y: 270)
   */
  private createAnomalyNoticeBoard(item: InteractableSpec): void {
    const x = item.x - 14;
    const y = item.y - 26;
    const g = this.scene.add.graphics().setName(item.id);
    // Bóng chân bảng tin
    g.fillStyle(0x0a0e0c, 0.45);
    g.fillEllipse(x + 14, y + 26, 26, 8);

    // Cọc gỗ thông cắm đất
    g.fillStyle(0x3a2416, 1);
    g.fillRect(x + 12, y + 10, 4, 16);

    // Tấm bảng gỗ thông lớn
    g.fillStyle(0x563820, 1);
    g.fillRoundedRect(x, y, 28, 20, 3);
    g.fillStyle(0x734c2c, 1);
    g.fillRect(x + 2, y + 2, 24, 16);

    // 3 Mẩu giấy da cừu thông cáo đính đinh đồng
    g.fillStyle(0xf5edd6, 0.95);
    g.fillRect(x + 3, y + 3, 6, 8); // Manh mối Tây Bắc
    g.fillRect(x + 11, y + 4, 7, 9); // Manh mối Đông Nam
    g.fillRect(x + 20, y + 3, 5, 7); // Manh mối Đông Bắc

    // Đinh đồng và con dấu sáp đỏ
    g.fillStyle(0xc0392b, 1);
    g.fillCircle(x + 14, y + 10, 1.5);
    g.fillStyle(0xd4ac0d, 1);
    g.fillCircle(x + 6, y + 4, 1);
    g.fillCircle(x + 22, y + 4, 1);

    // Đèn bão nhỏ treo trên đỉnh bảng tin
    g.fillStyle(0x1a1a1a, 1);
    g.fillRect(x + 13, y - 5, 2, 5);
    g.fillStyle(0xf39c12, 0.9);
    g.fillCircle(x + 14, y - 2, 2.5);

    g.setDepth(item.y);
    this.registerCullable(g, item.x, item.y - 14, 36);

    // Hitbox chân đế chuẩn xác (25%-35% phần chân cọc)
    this.createStaticBoxColliderCentered(item.x, item.y - 4, 14, 8, item.id);
  }

  /**
   * V152-04: Nhà Trạm Kiểm Lâm Bỏ Hoang Pixel Art (ranger_cabin_wood.png 88x103 px) tại Rìa Rừng Ngoài (x: 1420, y: 620)
   * Thay thế 100% hình vẽ code Phaser.Graphics bằng Sprite Pixel Art thật từ The Fan-tasy Tileset.
   */
  private createAbandonedRangerOutpost(x: number, y: number): void {
    const cx = x + 28;
    const cy = y + 42;

    const cabin = this.safeAddImage(Math.round(cx), Math.round(cy), SPRITE_BUILDING_RANGER_OUTPOST_V15);
    cabin.setOrigin(0.5, 0.90);
    cabin.setDepth(Math.round(cy));
    this.registerCullable(cabin, cx, cy - 20, 100);
    this.registerOccluder(cabin, 0.44, cy);

    // Rương tiếp tế kiểm lâm đặt cạnh bậc thềm (1445, 645)
    this.createChestProp(1445, 645);

    // Hitbox chân đế chuẩn xác (30% đáy công trình)
    this.createStaticBoxColliderCentered(cx, cy - 10, 60, 20, 'Trạm Kiểm Lâm');
  }

  /**
   * V1.4: Cột Vật Tổ Thì Thầm (Whispering Totem Pillar) tại Rừng Sâu (x: 2100, y: -320)
   */
  private createWhisperingTotemPillar(x: number, y: number): void {
    const w = 28;
    const h = 56;
    const g = this.scene.add.graphics();

    // Bóng chân cột đá
    g.fillStyle(0x060a08, 0.6);
    g.fillEllipse(x + w / 2, y + h + 2, w + 12, 10);

    // Bệ đá cổ phong rêu
    g.fillStyle(0x202b25, 1);
    g.fillRoundedRect(x - 2, y + h - 8, w + 4, 10, 3);

    // Thân cột vật tổ chạm khắc phù văn
    g.fillStyle(0x2b3830, 1);
    g.fillRect(x + 2, y, w - 4, h - 8);
    g.fillStyle(0x384a40, 1);
    g.fillRect(x + 4, y + 2, w - 8, h - 12);

    // Đỉnh vật tổ đầu cú / sói cổ xưa
    g.fillStyle(0x1d2722, 1);
    g.fillTriangle(x + 2, y + 4, x + w / 2, y - 8, x + w - 2, y + 4);

    // Phù văn cổ ngữ phát quang tím huyền bí
    g.fillStyle(0x9b59b6, 0.85);
    g.fillRect(x + 10, y + 8, 8, 3);
    g.fillRect(x + 12, y + 16, 4, 8);
    g.fillRect(x + 8, y + 28, 12, 2);
    g.fillRect(x + 11, y + 34, 6, 6);

    // Hào quang mờ nhấp nháy
    g.fillStyle(0x8e44ad, 0.15);
    g.fillCircle(x + w / 2, y + 22, 22);

    g.setDepth(y + h);
    this.registerCullable(g, x + w / 2, y + h / 2, 45);

    // Hitbox chân đế chuẩn xác
    this.createStaticBoxColliderCentered(x + w / 2, y + h - 4, w - 6, 12, 'Cột Vật Tổ Thì Thầm');
  }

  /**
   * V1.4: Miếu Thờ Chìm & Bệ Cổ Vật Chuông Đồng Chìm tại Đầm Lầy Sương Mù (x: 3520, y: 280)
   * (V15-40: Đã tách khỏi Silent Mire để tránh trùng lặp với Bệ Thờ Trung Tâm Trận Địa Cổ Ngữ)
   */
  public createSunkenMireShrine(x: number, y: number): void {
    const w = 64;
    const h = 48;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const g = this.scene.add.graphics();

    // Bóng đổ chìm trong bùn nước lầy
    g.fillStyle(0x0e1814, 0.65);
    g.fillEllipse(cx, cy + 14, w + 16, 20);

    // Thềm đá bán nguyệt ngập nước
    g.fillStyle(0x1a2923, 0.9);
    g.fillEllipse(cx, cy + 8, w, 28);
    g.fillStyle(0x283d34, 0.95);
    g.fillEllipse(cx, cy + 6, w - 8, 22);

    // 3 Trụ đá rêu bọc hoa văn ngọc bích
    g.fillStyle(0x354b40, 1);
    g.fillRect(x + 4, y - 6, 8, 26);
    g.fillRect(x + w - 12, y - 6, 8, 26);
    g.fillRect(cx - 5, y - 16, 10, 32);

    // Hoa văn ngọc bích phát sáng nhẹ
    g.fillStyle(0x2ecc71, 0.7);
    g.fillRect(x + 6, y + 2, 4, 10);
    g.fillRect(x + w - 10, y + 2, 4, 10);
    g.fillRect(cx - 2, y - 8, 4, 14);

    // Bệ đá trung tâm đặt Cổ Vật: Chuông Đồng Chìm
    g.fillStyle(0x1f2e27, 1);
    g.fillRoundedRect(cx - 10, cy + 2, 20, 12, 3);

    // Chuông Đồng Chìm phát quang hổ phách ấm áp
    g.fillStyle(0xd4ac0d, 0.95);
    g.fillTriangle(cx - 6, cy + 10, cx, cy + 3, cx + 6, cy + 10);
    g.fillStyle(0xf39c12, 0.85);
    g.fillCircle(cx, cy + 10, 2);

    g.setDepth(y + h);
    this.registerCullable(g, cx, cy, 50);

    // Hitbox chân đế chuẩn xác
    this.createStaticBoxColliderCentered(cx, cy + 10, w - 16, 14, 'Miếu Thờ Chìm');
  }

  /**
   * V15-61: Cầu Thân Cây Cổ Thụ Đổ (Fallen Titan Trunk Shortcut Bridge) dùng Sprite Pixel Art Thật
   */
  private createFallenTitanTrunkShortcut(x: number, y: number, length: number = 72): void {
    const titanLog = this.safeAddImage(x + length / 2, y, 'prop_fallen_log_mossy_v14', SPRITE_HOLLOW_TREE);
    titanLog.setOrigin(0.5, 0.5);
    titanLog.setScale(length / 46, 1.2);
    titanLog.setDepth(y + 8);
    this.registerCullable(titanLog, x + length / 2, y, length);
  }

  public destroy(): void {
    this.sanctumAtmosphere?.destroy();
    this.tiledMaps.get('forgotten_sanctum')?.releaseGround(this.scene);
    if (this.deferredTimer) {
      this.deferredTimer.destroy();
      this.deferredTimer = null;
    }
    if (this.campfireUpdateHandler) {
      PlayerState.getInstance().off('campfire_updated', this.campfireUpdateHandler);
      this.campfireUpdateHandler = undefined;
    }
    CullingOptimizationModule.getInstance().clear();
    this.cullableObjects = [];
    this.placedTreeCoords = [];
  }
}
