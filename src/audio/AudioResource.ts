// Only the Windows save-bridge server advertises these binary asset routes.
// Other hosts (including Vite) still serve the original media URLs.
const localAudio = typeof document !== 'undefined' &&
  !!document.querySelector('meta[name="hw-local-audio"][content="1"]');

export function audioResource(url: string): string {
  if (!localAudio || !url.startsWith('assets/audio/')) return url;
  return url.replace(/\.wav$/, '.wbin').replace(/\.mp3$/, '.mbin');
}

export async function playMusicSource(audio: HTMLAudioElement, file: string, current: () => boolean): Promise<void> {
  if (localAudio) {
    // Fetch only the requested track. Play its compressed bytes locally without a media download.
    const response = await fetch(audioResource(file));
    if (!response.ok) throw new Error('Music HTTP ' + response.status);
    const data = await response.blob();
    if (!current()) return;
    audio.src = URL.createObjectURL(data.slice(0, data.size, 'audio/mpeg'));
  } else {
    audio.src = file;
  }
  return audio.play();
}

export function releaseMusicSource(audio: HTMLAudioElement): void {
  const src = audio.src;
  audio.removeAttribute('src');
  if (src.startsWith('blob:')) URL.revokeObjectURL(src);
}
