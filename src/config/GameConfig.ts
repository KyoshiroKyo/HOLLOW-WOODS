import * as Phaser from 'phaser';
import { BootScene } from '../scenes/BootScene';
import { MainMenuScene } from '../scenes/MainMenuScene';
import { PrologueScene } from '../scenes/PrologueScene';

const canUseWebGL = (() => {
  try {
    if (typeof window === 'undefined' || typeof document === 'undefined') return false;
    const canvas = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (canvas.getContext('webgl') || canvas.getContext('experimental-webgl')));
  } catch {
    return false;
  }
})();

export const GameConfig: Phaser.Types.Core.GameConfig = {
  type: canUseWebGL ? Phaser.WEBGL : Phaser.CANVAS,
  autoFocus: false,
  parent: 'game-container',
  width: 1280,
  height: 720,
  pixelArt: true,
  antialias: false,
  roundPixels: false,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: 1280,
    height: 720
  },
  physics: {
    default: 'arcade',
    arcade: {
      gravity: { x: 0, y: 0 },
      fixedStep: false,
      debug: false
    }
  },
  scene: [
    BootScene,
    MainMenuScene,
    PrologueScene
  ],
  backgroundColor: '#0b0c10'
};
