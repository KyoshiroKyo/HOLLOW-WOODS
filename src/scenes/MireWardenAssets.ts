import * as Phaser from 'phaser';
import {
  SPRITE_BOSS_WETLANDS_IDLE, SPRITE_BOSS_WETLANDS_WALK, SPRITE_BOSS_WETLANDS_ATTACK1,
  SPRITE_BOSS_WETLANDS_ATTACK2, SPRITE_BOSS_WETLANDS_HIT, SPRITE_BOSS_WETLANDS_DEATH,
} from '../config/Constants';

const sheets = [
  { texture: SPRITE_BOSS_WETLANDS_IDLE, name: 'idle', end: 13, rate: 10, repeat: -1 },
  { texture: SPRITE_BOSS_WETLANDS_WALK, name: 'walk', end: 13, rate: 12, repeat: -1 },
  { texture: SPRITE_BOSS_WETLANDS_ATTACK1, name: 'attack1', end: 9, rate: 12, repeat: 0 },
  { texture: SPRITE_BOSS_WETLANDS_ATTACK2, name: 'attack2', end: 8, rate: 12, repeat: 0 },
  { texture: SPRITE_BOSS_WETLANDS_HIT, name: 'hit', end: 0, rate: 8, repeat: 0 },
  { texture: SPRITE_BOSS_WETLANDS_DEATH, name: 'death', end: 32, rate: 12, repeat: 0 },
];

const requests = new WeakMap<Phaser.Scene, Promise<boolean>>();

export function mireWardenAssetsReady(scene: Phaser.Scene): boolean {
  return sheets.every(({ texture, name }) => scene.textures.exists(texture) && scene.anims.exists('anim_boss_wetlands_' + name));
}

export function loadMireWardenAssets(scene: Phaser.Scene): Promise<boolean> {
  if (mireWardenAssetsReady(scene)) return Promise.resolve(true);
  const active = requests.get(scene);
  if (active) return active;

  const ready = new Promise<boolean>(resolve => {
    const shutdown = () => {
      scene.load.off(Phaser.Loader.Events.COMPLETE, complete);
      resolve(false);
    };
    const complete = () => {
      scene.events.off(Phaser.Scenes.Events.SHUTDOWN, shutdown);
      for (const { texture, name, end, rate, repeat } of sheets) {
        const key = 'anim_boss_wetlands_' + name;
        if (scene.textures.exists(texture) && !scene.anims.exists(key)) {
          scene.anims.create({ key, frames: scene.anims.generateFrameNumbers(texture, { start: 0, end }), frameRate: rate, repeat });
        }
      }
      resolve(mireWardenAssetsReady(scene));
    };
    const missing = sheets.filter(({ texture }) => !scene.textures.exists(texture));
    if (!missing.length) {
      complete();
      return;
    }
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, shutdown);
    scene.load.once(Phaser.Loader.Events.COMPLETE, complete);
    for (const { texture, name } of missing) {
      scene.load.spritesheet(texture, 'assets/characters/bosses/wetlands_boss/boss_wetlands_' + name + '.png', { frameWidth: 247, frameHeight: 87 });
    }
    scene.load.start();
  }).finally(() => requests.delete(scene));
  requests.set(scene, ready);
  return ready;
}
