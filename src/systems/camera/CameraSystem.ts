import * as Phaser from 'phaser';
import { BlackKnightPlayer } from '../../entities/BlackKnightPlayer';
import { BoundsRect } from '../../types';
import { SettingsManager } from '../SettingsManager';

const DEFAULT_WORLD_ZOOM = 2.2;
const BASE_FOLLOW_LERP = 0.22;

export class CameraSystem {
  private camera: Phaser.Cameras.Scene2D.Camera;
  private zoneZoom = DEFAULT_WORLD_ZOOM;
  private lastFlashTimestamp: number = 0;
  private lastShakeTimestamp: number = 0;

  constructor(scene: Phaser.Scene) {
    this.camera = scene.cameras.main;
    this.setupCamera();
  }

  private setupCamera(): void {
    this.camera.setSize(1280, 720);
    // Keep Nearest-Neighbor pixelArt sharpness while avoiding +/-2.2px sub-pixel zoom judder.
    this.camera.setRoundPixels(false);
    this.camera.setZoom(DEFAULT_WORLD_ZOOM);
  }

  public follow(target: BlackKnightPlayer): void {
    this.camera.startFollow(target, false, BASE_FOLLOW_LERP, BASE_FOLLOW_LERP);
    this.camera.setDeadzone(0, 0);
  }

  public update(delta: number): void {
    const dtFrames = Phaser.Math.Clamp(delta, 1, 50) / 16.6667;
    const smoothLerp = 1 - Math.pow(1 - BASE_FOLLOW_LERP, dtFrames);
    this.camera.setLerp(smoothLerp, smoothLerp);
  }

  public setWorldBounds(bounds: BoundsRect): void {
    const current = this.camera.getBounds();
    if (current.x !== bounds.x || current.y !== bounds.y ||
        current.width !== bounds.width || current.height !== bounds.height) {
      this.camera.setBounds(bounds.x, bounds.y, bounds.width, bounds.height);
    }

    // A narrow room must still cover the viewport at its camera clamp.
    const fit = Math.max(this.camera.width / bounds.width, this.camera.height / bounds.height);
    const zoom = Math.max(DEFAULT_WORLD_ZOOM, Math.ceil(fit * 100) / 100);
    if (zoom !== this.zoneZoom) {
      this.zoneZoom = zoom;
      this.camera.setZoom(zoom);
    }
  }

  /**
   * C4-13-02: Lập tức canh giữa camera vào tọa độ đích mà không bị trễ hay giật lag khi chuyển vùng
   */
  public centerOn(x: number, y: number): void {
    this.camera.centerOn(x, y);
  }

  public shake(duration: number = 250, intensity: number = 0.008): void {
    const settings = SettingsManager.getInstance();
    if (!settings.isScreenShakeEnabled()) return;

    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this.lastShakeTimestamp < 120) return;
    this.lastShakeTimestamp = now;

    const safeIntensity = Math.min(0.018, intensity);
    const safeDuration = Math.min(400, duration);
    this.camera.shake(safeDuration, safeIntensity);
  }

  public flash(duration: number = 300, red: number = 255, green: number = 255, blue: number = 255): void {
    const settings = SettingsManager.getInstance();
    if (!settings.isScreenFlashEnabled()) return;

    // V1.5.3 (BUG-023 FIX): Chống nhấp nháy/chớp camera dồn dập (thời gian giãn cách tối thiểu 450ms)
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this.lastFlashTimestamp < 450) return;
    this.lastFlashTimestamp = now;

    // Giảm độ gắt RGB để bảo vệ mắt, tránh flash chói lóa tương phản cực mạnh
    const safeR = Math.min(190, red);
    const safeG = Math.min(190, green);
    const safeB = Math.min(190, blue);
    const safeDuration = Math.min(380, Math.max(140, duration));

    this.camera.flash(safeDuration, safeR, safeG, safeB);
  }

  public zoomTo(zoom: number, duration: number = 500): void {
    this.camera.zoomTo(zoom, duration, 'Linear', true);
  }
}
