export const FALLEN_KNIGHT_ART_PREVIEW_FLAG = 'guardPreview';

export function isGuardArtReview(): boolean {
  return typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('guardPreview') === '1';
}
