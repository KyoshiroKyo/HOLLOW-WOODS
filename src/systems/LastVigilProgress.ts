import data from '../data/lastVigil.json';
import type { PlayerState, LoreEntry } from '../state/PlayerState';
import type { ZoneId } from '../types';

export const lastVigilQuest = data.quest;
export const lastVigilId = lastVigilQuest.id;
export const lastVigilAccepted = 'wdn05_accepted';
export const lastVigilReady = 'wdn05_ready';
export const lastVigilVictorious = 'wdn06_victory';

export const vigilJournal = data.journal.map(([number,title,content]): LoreEntry=>({
  id:'lore_wdn05_'+number, act:3, title:'Phiên Gác Cuối Cùng · '+number+' · '+title,
  author:'Sổ tay người lữ khách',content,
}));

export const sanctumJournal: LoreEntry[] = [
  {id:'lore_wdn06_sanctum_lake', act:3, title:'Hồ Linh Hồn', author:'Sổ tay người lữ khách',
    content:'Dấu móng dừng dưới bờ. Nước dâng đến đâu, Linh Hỏa lại hiện ra đến đó.'},
  {id:'lore_wdn06_sanctum_garden', act:3, title:'Vườn Linh Hỏa', author:'Sổ tay người lữ khách',
    content:'Những chén đèn được đặt theo lối qua cầu. Có lẽ từng dùng để dẫn đường cho phiên gác kế tiếp.'},
  {id:'lore_wdn06_sanctum_ruins', act:3, title:'Bệ đá phiên gác', author:'Sổ tay người lữ khách',
    content:'“Đợi người thay gác.” Bệ đá còn vết sửa lại nét khắc, còn phần tên đã vỡ.'},
];

export const milestones = [
  lastVigilAccepted,'wdn05_traces','wdn05_vaelen_heard','wdn05_sighting',lastVigilReady,
] as const;

export function lastVigilDestination(state: PlayerState): ZoneId {
  if(!state.hasFlag('wdn05_traces'))return 'crooked_path';
  if(!state.hasFlag('wdn05_ledger'))return 'sub_bell_workshop';
  if(!state.hasFlag('wdn05_oath_read'))return 'deep_forest';
  if(!state.hasFlag('wdn05_vaelen_heard'))return 'outer_woods';
  if(!state.hasFlag('wdn05_sighting'))return 'sub_whispering_clearing';
  return state.hasFlag('wdn06_sanctum_entered') ? 'forgotten_sanctum' : 'sub_whispering_clearing';
}

export function syncLastVigil(state: PlayerState, track=false): void {
  if(!state.hasFlag(lastVigilAccepted))return;
  for(const [index,flag] of milestones.entries()){
    if(!state.hasFlag(flag))break;
    state.completeQuestTask(lastVigilId,'t'+(index+1));
    state.unlockLore(vigilJournal[index].id);
  }
  if(state.hasFlag(lastVigilReady)&&state.hasFlag(lastVigilVictorious)){
    for(const task of ['t6','t7'])state.completeQuestTask(lastVigilId,task);
    for(const entry of vigilJournal.slice(5))state.unlockLore(entry.id);
  }
  if(track)state.trackQuest(lastVigilId);
}
