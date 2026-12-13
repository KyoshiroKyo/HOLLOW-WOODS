import * as Phaser from 'phaser';
import { arts } from '../systems/MeliodasSkills';
import type { BlackKnightPlayer } from '../entities/BlackKnightPlayer';

// Owned by the quick-slot container. Its visibility follows dialogue and modal policy.
export function mountSkillStrip(scene:Phaser.Scene, parent:Phaser.GameObjects.Container) {
  const panel=scene.add.container(308,0);
  parent.add(panel);
  function label(x:number,y:number,size:number,color:string) {
    return scene.add.text(x,y,'',{fontFamily:'Arial',fontSize:size+'px',fontStyle:'bold',color});
  }
  const guide=label(0,-42,12,'#ffdc92').setBackgroundColor('#141712ee').setPadding(6,3);
  const tip=label(285,-56,14,'#f6eacc').setOrigin(1,1).setBackgroundColor('#131812f7').setPadding(12,10).setVisible(false);
  panel.add([guide,tip]);
  let hover=-1;
  const slots=[0,1].map(i=>{
    const x=i*145;
    const box=scene.add.rectangle(x,-26,141,50,0x111710,.95).setOrigin(0).setStrokeStyle(1,0xa47e42).setInteractive();
    box.on('pointerover',()=>{hover=i;});
    box.on('pointerout',()=>{hover=-1;});
    const title=label(x+35,-20,12,'#f4deb1'), detail=label(x+35,0,12,'#abcdb7');
    const line=scene.add.rectangle(x+1,20,139,2,0xe7b967).setOrigin(0);
    const icon=scene.add.graphics({x:x+17,y:-2});
    panel.add([box,title,detail,icon,line]);
    return {title,detail,line,icon};
  });
  let prev='', next=0;
  const refresh=(time:number)=>{
    if(time<next||!parent.visible)return;
    next=time+90;
    const game=scene.scene.get('GameScene') as Phaser.Scene & {player?:BlackKnightPlayer};
    const player=game?.player;
    if(!player?.active)return;
    const book=player.skills, selection=book.equipped;
    const key=[hover,...selection,Math.ceil(book.oathMs/1000),...arts.map(a=>book.unlocked(a)?Math.ceil(book.remaining(a)/100):-1)].join('/');
    if(key===prev)return;
    prev=key;
    guide.setText('Y   Đổi kỹ năng'+(book.oathMs?'    ◆  Lời thề  '+Math.ceil(book.oathMs/1000)+'s':''));
    tip.setVisible(hover>=0);
    slots.forEach(({title,detail,line,icon},i)=>{
      const art=arts[selection[i]],ready=book.unlocked(art),cd=book.remaining(art);
      title.setText((i?'G':'T')+'  '+(art.id==='oath'?'Lời Thề':art.name));
      detail.setText(!ready?'Đã khóa':art.cost+' TL  ·  '+(cd?(Math.ceil(cd/100)/10).toFixed(1)+'s':'Sẵn sàng'));
      line.setScale(ready?1-cd/art.cooldown:0,1).setFillStyle(art.color);
      icon.clear().lineStyle(2,ready?art.color:0x726955);
      if(!ready) icon.strokeRoundedRect(-5,-7,10,11,4).fillStyle(0x98896f).fillRect(-8,-2,16,11);
      else if(art.id==='fang') for(let k=-1;k<=1;k++)icon.lineBetween(-9+k*4,8,5+k*4,-9);
      else if(art.id==='crescent') icon.beginPath().arc(0,0,10,.3,4.4).strokePath().lineBetween(-5,9,9,-6);
      else icon.strokePoints([{x:0,y:-12},{x:10,y:-7},{x:8,y:5},{x:0,y:12},{x:-8,y:5},{x:-10,y:-7}].map(p=>new Phaser.Math.Vector2(p.x,p.y)),true).lineBetween(0,-6,0,6);
      if(i===hover) tip.setText([art.branch+'  /  '+art.name,art.hint,art.cost+' thể lực  ·  Hồi '+art.cooldown/1000+'s',ready?'Đã học':'Mở khóa · '+art.requires]);
    });
  };
  scene.events.on(Phaser.Scenes.Events.UPDATE,refresh);
  panel.once('destroy',()=>scene.events.off(Phaser.Scenes.Events.UPDATE,refresh));
}
