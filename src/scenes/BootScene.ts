import * as Phaser from 'phaser';
import { SCENE_BOOT, SCENE_MAIN_MENU, SPRITE_BELL_TOWER_GRAND_V15, SPRITE_FOG_SMOOTH, SPRITE_PROP_LANTERN_POST_V15, SPRITE_TREE_MIST_PINE_V15, VIRTUAL_WIDTH, VIRTUAL_HEIGHT } from '../config/Constants';

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: SCENE_BOOT });
  }

  public preload(): void {
    this.load.on(Phaser.Loader.Events.PROGRESS, () => window.dispatchEvent(new Event('hollow-woods:startup-progress')));
    window.dispatchEvent(new Event('hollow-woods:startup-preload'));
    this.load.image('menu_black_knight_woodland', 'assets/ui/menu/black_knight_woodland.png');
    this.load.image('menu_black_knight_fallback', 'assets/ui/menu/black_knight_fallback.png');
    this.load.image('menu_black_knight_button', 'assets/ui/menu/black_knight_button.png');
    this.load.image('menu_black_knight_button_hover', 'assets/ui/menu/black_knight_button_hover.png');
    this.load.spritesheet('menu_black_knight_cinematic', 'assets/ui/menu/black_knight_cinematic.png', {
      frameWidth: 640,
      frameHeight: 360,
    });
    this.load.image(SPRITE_FOG_SMOOTH, 'assets/environment/sprites/fog_smooth.png');
    this.load.image(SPRITE_BELL_TOWER_GRAND_V15, 'assets/buildings/bell_tower_grand.png');
    this.load.image(SPRITE_PROP_LANTERN_POST_V15, 'assets/environment/props/prop_lantern_post.png');
    this.load.image(SPRITE_TREE_MIST_PINE_V15, 'assets/environment/trees/tree_mist_pine.png');
    this.load.image('ui_pack_panel_modal', 'assets/ui/panels/ui_pack_panel_modal.png');
  }

  public create(): void {
    // Vẽ khung hình đầu tiên ngay lập tức tránh cảnh báo RT-004
    this.cameras.main.setBackgroundColor('#0b0c10');
    const bg = this.add.graphics();
    bg.fillStyle(0x0b0c10, 1);
    bg.fillRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);

    this.scene.start(SCENE_MAIN_MENU);
  }
}

