import * as Phaser from 'phaser';

export interface SteeringTracker {
  lastX: number;
  lastY: number;
  stuckMs: number;
  detourSign: 1 | -1;
  detourTimer: number;
}

export function createSteeringTracker(x: number, y: number): SteeringTracker {
  return { lastX: x, lastY: y, stuckMs: 0, detourSign: 1, detourTimer: 0 };
}

/**
 * Shared obstacle-aware steering helper for enemies.
 * Detects blocked Arcade Body axes or stalled movement and applies a smooth tangential detour.
 */
export function steerAroundObstacles(
  sprite: Phaser.Physics.Arcade.Sprite,
  tracker: SteeringTracker,
  targetX: number,
  targetY: number,
  speed: number,
  delta: number
): boolean {
  const body = sprite.body as Phaser.Physics.Arcade.Body | undefined;
  let angle = Phaser.Math.Angle.Between(sprite.x, sprite.y, targetX, targetY);

  if (tracker.detourTimer > 0) {
    tracker.detourTimer -= delta;
  }

  const moved = Math.hypot(sprite.x - tracker.lastX, sprite.y - tracker.lastY);
  tracker.lastX = sprite.x;
  tracker.lastY = sprite.y;

  const expectedMin = (speed * delta) / 1000 * 0.25;
  const isBlocked = Boolean(
    body && (body.blocked.left || body.blocked.right || body.blocked.up || body.blocked.down)
  );

  if (isBlocked || moved < Math.max(0.25, expectedMin)) {
    tracker.stuckMs += delta;
    if (tracker.stuckMs >= 240) {
      if (tracker.detourTimer <= 0) {
        tracker.detourSign = tracker.detourSign === 1 ? -1 : 1;
        tracker.detourTimer = 550;
      }
      angle += tracker.detourSign * (Math.PI * 0.45);
    }
  } else {
    tracker.stuckMs = Math.max(0, tracker.stuckMs - delta * 2);
  }

  sprite.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
  return tracker.stuckMs >= 700;
}
