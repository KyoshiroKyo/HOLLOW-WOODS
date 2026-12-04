export const GUARD_REVIEW_TEXTURE = 'fallen_knight_review_sheet';

export function isGuardArtReview(): boolean {
  return typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('guardPreview') === '1';
}
