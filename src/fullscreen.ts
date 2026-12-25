const KEY = 'ev-fullscreen';
/** Set by the app shell when the game runs as an installed app. */
const inApp = !!(window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.();
const phone = matchMedia('(pointer: coarse)').matches;

/** The Android app is always full screen; iPhone Safari offers no full screen, only "Add to Home Screen". */
export const canFullscreen = () => !!document.fullscreenEnabled && !inApp;
export const isFullscreen = () => !!document.fullscreenElement;

/** Phones and tablets play full screen unless the player turned it off; desktops only when asked. */
const wanted = () => (localStorage.getItem(KEY) ?? (phone ? 'on' : 'off')) === 'on';

/** Must run inside a tap. */
export async function enterFullscreen() {
  if (!canFullscreen() || isFullscreen() || !wanted()) return;
  // the browser may refuse (embedded page, no tap): the game simply stays in the window
  await document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
}

export async function toggleFullscreen() {
  const on = !isFullscreen();
  localStorage.setItem(KEY, on ? 'on' : 'off');
  if (on) await enterFullscreen();
  else await document.exitFullscreen().catch(() => {});
}

/** Phone browsers drop full screen when the player switches apps; take it back on the next tap in the game. */
export function keepFullscreen(playing: () => boolean) {
  if (phone) document.addEventListener('click', (e) => {
    if (playing() && !(e.target as HTMLElement).closest?.('#fs-btn')) void enterFullscreen();
  });
}
