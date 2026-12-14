import * as Phaser from 'phaser';
import { SCENE_ENDING, SCENE_GAME, SCENE_PRELOAD } from '../config/Constants';
import type { PreloadScene } from './PreloadScene';

export interface GameplayLoadRequest {
  showProgress: boolean;
  priorityZoneId?: string;
  complete: () => void;
}

const sceneLoads = new WeakMap<Phaser.Game, Promise<void>>();
const assetLoads = new WeakMap<Phaser.Game, { request: GameplayLoadRequest; ready: Promise<void> }>();

export function prepareGameplayScenes(game: Phaser.Game): Promise<void> {
  const pending = sceneLoads.get(game);
  if (pending) return pending;

  const ready = Promise.all([
    import('./PreloadScene'), import('./GameScene'), import('./UIScene'), import('./EndingScene'),
  ]).then(([preload, gameplay, ui, ending]) => {
    game.scene.add(SCENE_PRELOAD, preload.PreloadScene);
    game.scene.add(SCENE_GAME, gameplay.GameScene);
    game.scene.add('UIScene', ui.UIScene);
    game.scene.add(SCENE_ENDING, ending.EndingScene);
  }).catch((error: unknown) => {
    sceneLoads.delete(game);
    throw error;
  });
  sceneLoads.set(game, ready);
  return ready;
}

export function prepareGameplayAssets(game: Phaser.Game, showProgress = false, priorityZoneId?: string): Promise<void> {
  const pending = assetLoads.get(game);
  if (pending) {
    if (showProgress) {
      pending.request.showProgress = true;
      const loader = game.scene.keys[SCENE_PRELOAD] as PreloadScene | undefined;
      loader?.revealProgress();
    }
    return pending.ready;
  }

  const request: GameplayLoadRequest = { showProgress, priorityZoneId, complete: () => {} };
  const ready = prepareGameplayScenes(game).then(() => new Promise<void>((resolve) => {
    request.complete = resolve;
    game.scene.start(SCENE_PRELOAD, request);
  })).catch((error: unknown) => {
    assetLoads.delete(game);
    throw error;
  });
  assetLoads.set(game, { request, ready });
  return ready;
}
