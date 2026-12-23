import { useSyncExternalStore } from 'react';

/** Phone rows and drawers start here; it matches the main breakpoint in visual.css. */
export const phone = '(max-width: 760px)';
/** Any phone, upright or on its side. */
export const handheld = '(max-width: 760px), (max-height: 500px)';
/** Below this width the lesson guide docks beside or under the diagram. */
export const docked = '(max-width: 1180px)';
/** Whether a media query matches now, updating when the screen turns or resizes. */
export function useMedia(query: string) {
  return useSyncExternalStore(
    (changed) => {
      const media = window.matchMedia(query);
      media.addEventListener('change', changed);
      return () => media.removeEventListener('change', changed);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
