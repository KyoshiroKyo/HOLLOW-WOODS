import * as Phaser from 'phaser';
import type { Animations, Clip } from './WardenData';

export interface AtlasLease { release(): void }
interface ScheduledUpload { run(): void; reject(reason: unknown): void }
interface RecordEntry { refs: number; touched: number; load: Promise<void>; ready: boolean }
export class WardenAtlases {
  private readonly abort = new AbortController();
  private readonly records = new Map<number, RecordEntry>();
  private readonly jsonCache = new Map<number, object>();
  private serial = 0;
  private reads = 0;
  private maximum = 0;
  private uploads: ScheduledUpload[] = [];
  private uploadFrame: number | undefined;
  constructor(
    private readonly textures: Phaser.Textures.TextureManager,
    private readonly data: Animations,
    private readonly base: URL,
    private readonly idleBudget = 32,
  ) {}
  key(index: number): string { return 'char006.wdn.atlas.' + index; }
  isReady(index: number): boolean { return Boolean(this.records.get(index)?.ready && this.textures.exists(this.key(index))); }
  get posePage(): number { return this.data.manifest.pages.length; }
  private upload(task: () => void): Promise<void> {
    this.abort.signal.throwIfAborted();
    return new Promise((resolve,reject) => {
      this.uploads.push({run:()=>{try{task();resolve();}catch(error){reject(error);}},reject});
      this.scheduleUploads();
    });
  }
  private scheduleUploads(): void {
    if(this.uploadFrame!==undefined||!this.uploads.length)return;
    this.uploadFrame=requestAnimationFrame(()=>{
      this.uploadFrame=undefined;
      for(const job of this.uploads.splice(0,1))job.run();
      this.scheduleUploads();
    });
  }
  private async open(index: number): Promise<void> {
    const name = index===this.posePage?'stance/poses':this.data.manifest.pages[index];
    const signal = this.abort.signal;
    const read = async (suffix: string): Promise<Response> => {
      const response = await fetch(new URL(name + suffix, this.base), { signal });
      if (!response.ok) throw Error(name + suffix + ' HTTP ' + response.status);
      return response;
    };
    this.reads++;
    const cachedJson = this.jsonCache.get(index);
    const [blob, json] = await Promise.all([
      read('.png').then(response => response.blob()),
      cachedJson ? Promise.resolve(cachedJson) : read('.json').then(response => response.json() as Promise<object>),
    ]);
    if (!cachedJson) this.jsonCache.set(index, json);
    const image = new Image();
    const url = URL.createObjectURL(blob);
    try {
      image.src = url;
      await image.decode();
      signal.throwIfAborted();
      await this.upload(()=>{
        const texture = this.textures.addAtlas(this.key(index), image, json);
        if (!texture) throw Error('Failed to create atlas ' + name);
        texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
      });
    } finally { URL.revokeObjectURL(url); }
  }
  async acquire(...clips: Clip[]): Promise<AtlasLease> {
    this.abort.signal.throwIfAborted();
    const pages = [...new Set([this.posePage,...clips.flatMap(clip => this.data.atlasPages(clip))])];
    const jobs = pages.map(index => {
      let record = this.records.get(index);
      if (!record) {
        const created: RecordEntry = { refs: 0, touched: 0, ready: false, load: Promise.resolve() };
        this.records.set(index, created);
        created.load = this.open(index).then(() => {
          created.ready = true;
          this.maximum = Math.max(this.maximum, this.stats().resident);
        }, error => {
          this.records.delete(index);
          throw error;
        });
        record = created;
      }
      record.refs++;
      record.touched = ++this.serial;
      return record;
    });
    let released = false;
    const release = (): void => {
      if (released) return;
      released = true;
      for (const record of jobs) record.refs--;
      this.evict();
    };
    try {
      // Wait for all acquisitions even if one fails, so unreferenced successes can be evicted.
      const outcomes = await Promise.allSettled(jobs.map(record => record.load));
      const failure = outcomes.find(result => result.status === 'rejected');
      if (failure?.status === 'rejected') throw failure.reason;
      this.abort.signal.throwIfAborted();
      return { release };
    } catch (error) {
      release();
      throw error;
    }
  }
  private evict(): void {
    const idle = [...this.records].filter(([, record]) => record.ready && record.refs === 0);
    idle.sort((a,b) => b[1].touched - a[1].touched);
    for (const [index] of idle.slice(this.idleBudget)) {
      this.textures.remove(this.key(index));
      this.records.delete(index);
    }
  }
  stats(): { resident: number; requested: number; peak: number; active: number; estimatedMiB: number } {
    const records = [...this.records.values()];
    const resident = records.filter(record => record.ready).length;
    return { resident, requested: this.reads, peak: this.maximum,
      active: records.filter(record => record.refs > 0).length, estimatedMiB: resident * 768 * 768 * 4 / 1048576 };
  }
  destroy(): void {
    this.abort.abort();
    if(this.uploadFrame!==undefined)cancelAnimationFrame(this.uploadFrame);
    this.uploadFrame=undefined;
    for(const job of this.uploads.splice(0))job.reject(this.abort.signal.reason);
    for (const [index, record] of this.records) if (record.ready) this.textures.remove(this.key(index));
    this.records.clear();
    this.jsonCache.clear();
  }
}
