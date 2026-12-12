import type { Clip, Frame } from './WardenData';

export interface Marker { name: string; frame: Frame; index: number }
export class Timeline {
  private tick = 0;
  private elapsed = 0;
  done = false;
  private entered = false;
  private interrupted = false;
  constructor(readonly clip: Clip) {}
  get progress(): number { return Math.min(1,this.elapsed/this.clip.durationMs); }
  get index(): number { return this.tick % this.clip.frames; }
  get frame(): Frame { return this.clip.entries[this.index]; }
  enter(): Marker[] {
    if(this.entered)return [];
    this.entered=true;
    return this.eventsAt(this.tick);
  }
  interrupt(): Marker[] {
    if(this.interrupted||this.done)return [];
    this.interrupted=true;
    return [{ name: 'interrupt', frame: this.frame, index: this.index }];
  }
  private eventsAt(tick: number): Marker[] {
    const index = tick % this.clip.frames;
    const frame = this.clip.entries[index];
    return frame.markers.map(name => ({ name, frame, index }));
  }
  advance(delta: number): Marker[] {
    if (this.done || !Number.isFinite(delta) || delta <= 0) return [];
    this.elapsed += delta;
    const next = Math.floor(this.elapsed * this.clip.fps / 1000 + 1e-8);
    const end = this.clip.loop ? next : Math.min(next, this.clip.frames - 1);
    const events: Marker[] = [];
    while (this.tick < end) events.push(...this.eventsAt(++this.tick));
    if (!this.clip.loop && this.elapsed + 1e-7 >= this.clip.durationMs) {
      this.done = true;
      events.push({ name: 'completion', frame: this.frame, index: this.index });
    }
    return events;
  }
}
