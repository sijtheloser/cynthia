export const FAVOURITE_DELTA_EVENT = 'saintly:favourite-delta';

/**
 * Broadcasts an optimistic +/-1 change to the TabBar favourites badge.
 * Safe no-op during SSR or non-browser tests.
 */
export function dispatchFavouriteDelta(delta: 1 | -1): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<1 | -1>(FAVOURITE_DELTA_EVENT, { detail: delta }));
}
