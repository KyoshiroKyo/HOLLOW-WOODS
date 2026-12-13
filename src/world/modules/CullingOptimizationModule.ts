/**
 * HOLLOW WOODS V1.4 — TILED PIPELINE
 * MODULE 2: CULLING OPTIMIZATION MODULE (TỐI ƯU RENDER & CULLING TILEMAP LỚN)
 * 
 * Kiểm soát qua: TILED_PIPELINE_CONFIG.enableCullingOptimization
 */

import * as Phaser from 'phaser';
import { TILED_PIPELINE_CONFIG } from '../../config/tiledPipelineConfig';

export interface CullableItem {
  gameObject: any;
  x: number;
  y: number;
  radius: number;
}

export class CullingOptimizationModule {
  private static instance: CullingOptimizationModule;
  private cullableList: CullableItem[] = [];
  // Static props only. Conservative bounds include each sprite's cull radius.
  private readonly sectors = new Map<string, {
    minX:number; minY:number; maxX:number; maxY:number; sleeping:boolean; items:CullableItem[]
  }>();
  private lastLogTime: number = 0;
  private lastViewX: number = Number.NaN;
  private lastViewY: number = Number.NaN;
  private lastViewW: number = Number.NaN;
  private lastViewH: number = Number.NaN;
  private lastStats: { total: number; visible: number; culled: number } = { total: 0, visible: 0, culled: 0 };
  private isDirty: boolean = true;

  public static getInstance(): CullingOptimizationModule {
    if (!CullingOptimizationModule.instance) {
      CullingOptimizationModule.instance = new CullingOptimizationModule();
    }
    return CullingOptimizationModule.instance;
  }

  /**
   * Đăng ký một GameObject vào hệ thống Culling
   */
  public register(gameObject: any, x?: number, y?: number, radius: number = 80): void {
    if (!gameObject || typeof gameObject.setVisible !== 'function') return;

    const posX = x !== undefined ? x : (gameObject.x || 0);
    const posY = y !== undefined ? y : (gameObject.y || 0);

    const item = {gameObject, x: posX, y: posY, radius};
    this.cullableList.push(item);
    const key = Math.floor(posX / 512) + ',' + Math.floor(posY / 512);
    let sector = this.sectors.get(key);
    if (!sector) {
      sector = { minX:Infinity, minY:Infinity, maxX:-Infinity, maxY:-Infinity, sleeping:false, items:[] };
      this.sectors.set(key, sector);
    }
    sector.minX = Math.min(sector.minX, posX - radius);
    sector.maxX = Math.max(sector.maxX, posX + radius);
    sector.minY = Math.min(sector.minY, posY - radius);
    sector.maxY = Math.max(sector.maxY, posY + radius);
    sector.items.push(item);
    this.isDirty = true;
  }

  /**
   * Xóa toàn bộ danh sách đăng ký culling khi đổi Scene hoặc dọn dẹp
   */
  public clear(): void {
    this.cullableList = [];
    this.sectors.clear();
    this.lastViewX = Number.NaN;
    this.lastViewY = Number.NaN;
    this.lastViewW = Number.NaN;
    this.lastViewH = Number.NaN;
    this.lastStats = { total: 0, visible: 0, culled: 0 };
    this.isDirty = true;
  }

  public markDirty(): void {
    this.isDirty = true;
  }

  /**
   * Ép hiển thị toàn bộ đối tượng khi tắt Culling Optimization
   */
  public forceShowAll(): void {
    this.isDirty = true;
    for (let i = 0; i < this.cullableList.length; i++) {
      const item = this.cullableList[i];
      if (item.gameObject) {
        if (!item.gameObject.visible) item.gameObject.setVisible(true);
        if (typeof item.gameObject.setActive === 'function' && !item.gameObject.active) {
          item.gameObject.setActive(true);
        }
      }
    }
  }

  /**
   * Cập nhật culling theo khung nhìn camera (Camera Frustum Viewport)
   * V1.5 (BƯỚC V15-27): Chuẩn hóa biên lề an toàn 160px giữ tốc độ 60 FPS
   */
  public update(camera: Phaser.Cameras.Scene2D.Camera, margin: number = 160): { total: number; visible: number; culled: number } {
    const total = this.cullableList.length;

    // Nếu công tắc Culling bị tắt, kích hoạt hiển thị 100% đối tượng và thoát sớm
    if (!TILED_PIPELINE_CONFIG.enableCullingOptimization) {
      this.forceShowAll();
      return { total, visible: total, culled: 0 };
    }

    if (!camera || !camera.worldView) {
      return { total, visible: total, culled: 0 };
    }

    const view = camera.worldView;
    if (
      !this.isDirty &&
      this.lastStats.total === total &&
      Math.abs(view.x - this.lastViewX) < 6 &&
      Math.abs(view.y - this.lastViewY) < 6 &&
      Math.abs(view.width - this.lastViewW) < 2 &&
      Math.abs(view.height - this.lastViewH) < 2
    ) {
      return this.lastStats;
    }
    this.lastViewX = view.x;
    this.lastViewY = view.y;
    this.lastViewW = view.width;
    this.lastViewH = view.height;
    const invalidate = this.isDirty;
    this.isDirty = false;
    const minX = view.x - margin;
    const maxX = view.right + margin;
    const minY = view.y - margin;
    const maxY = view.bottom + margin;

    let visibleCount = 0;

    for (const sector of this.sectors.values()) {
      const outside = sector.maxX < minX || sector.maxY < minY || sector.minX > maxX || sector.minY > maxY;
      if (outside && sector.sleeping && !invalidate) continue;
      sector.sleeping = outside;
      for (const item of sector.items) {
      const obj = item.gameObject;

      // Bảo vệ: Tuyệt đối không cull người chơi hoặc thực thể có cờ isPlayer
      if (obj.isPlayer || obj.name === 'wayfarer_player') {
        sector.sleeping = false;
        visibleCount++;
        continue;
      }

      const isInside = (
        item.x + item.radius >= minX &&
        item.x - item.radius <= maxX &&
        item.y + item.radius >= minY &&
        item.y - item.radius <= maxY
      );

      if (obj.visible !== isInside) {
        obj.setVisible(isInside);
      }

      // Đưa đối tượng ngoài camera vào trạng thái ngủ đông (ngừng tính toán transform)
      if (typeof obj.setActive === 'function' && obj.active !== isInside) {
        obj.setActive(isInside);
      }

      if (isInside) {
        visibleCount++;
      }
      }
    }

    const culledCount = total - visibleCount;

    if (TILED_PIPELINE_CONFIG.debugDrawModuleLogs) {
      const now = Date.now();
      if (now - this.lastLogTime > 4000) {
        this.lastLogTime = now;
        console.log(`[TiledPipeline:Culling] Active objects: ${visibleCount}/${total} visible (${culledCount} culled)`);
      }
    }

    const res = {
      total,
      visible: visibleCount,
      culled: culledCount
    };
    this.lastStats = res;
    return res;
  }

  /**
   * Lấy số liệu thống kê hiện thời
   */
  public getStats(): { total: number; visible: number; culled: number } {
    let visibleCount = 0;
    for (let i = 0; i < this.cullableList.length; i++) {
      if (this.cullableList[i].gameObject.visible) {
        visibleCount++;
      }
    }
    return {
      total: this.cullableList.length,
      visible: visibleCount,
      culled: this.cullableList.length - visibleCount
    };
  }
}
