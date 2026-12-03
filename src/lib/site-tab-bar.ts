/**
 * The bottom tab bar on a phone's public pages, as on Airbnb's mobile site
 * (measured 03/12/2026): it sits at the foot of the pages a visitor browses
 * from, slides away while they read down a list and comes back as soon as
 * they turn around.
 *
 * Pure: no React and no DOM, so both rules are unit-tested.
 */

/**
 * The pages that show it: the ones a visitor starts from. A page with its
 * own bar at the bottom (a profile's "Đặt lịch", the map's results sheet, a
 * form's next step) must not get a second one, so this is a list of pages
 * that have it, never a list of pages that do not.
 */
const TAB_BAR_PATHS = [
  "/",
  "/browse",
  "/dia-diem",
  "/shop",
  "/community",
  "/requests",
];

export function showsSiteTabBar(pathname: string): boolean {
  return TAB_BAR_PATHS.includes(pathname);
}

export interface TabBarScroll {
  hidden: boolean;
  /** Where the page was at the last scroll event. */
  lastY: number;
  /** Where the current run in one direction began. */
  turnY: number;
  dir: 1 | -1;
}

export const TAB_BAR_AT_TOP: TabBarScroll = {
  hidden: false,
  lastY: 0,
  turnY: 0,
  dir: 1,
};

/** Near the top of a page the bar always shows. */
const TOP_ZONE = 120;
/** A run downward this long hides it: a nudge does not. */
const HIDE_AFTER = 48;
/** Turning back up shows it almost at once. */
const SHOW_AFTER = 12;

export function tabBarAfterScroll(
  state: TabBarScroll,
  scrollY: number,
): TabBarScroll {
  // iOS reports a negative position while the page rubber-bands at the top.
  const y = Math.max(0, scrollY);
  if (y === state.lastY) return state;
  const dir = y > state.lastY ? 1 : -1;
  const turnY = dir === state.dir ? state.turnY : state.lastY;
  const run = Math.abs(y - turnY);

  let hidden = state.hidden;
  if (y <= TOP_ZONE) hidden = false;
  else if (dir === 1 && run >= HIDE_AFTER) hidden = true;
  else if (dir === -1 && run >= SHOW_AFTER) hidden = false;

  return { hidden, lastY: y, turnY, dir };
}
