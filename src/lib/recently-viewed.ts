/**
 * "Đã xem gần đây" (owner, 03/12/2026, after Airbnb's "recently viewed"):
 * the artists whose profile this visitor opened, newest first.
 *
 * The list lives in this browser only (localStorage), as usernames and
 * nothing else: no account is needed, nothing about it is stored on the
 * server, and the visitor can clear it. The cards are asked for fresh each
 * time (/api/search/cards), so the row can never show a photo or a profile
 * that has stopped being public since.
 *
 * The rules at the top are pure, and unit-tested; the store at the bottom is
 * the only part that touches the browser.
 */

export const RECENTLY_VIEWED_KEY = "fg-recently-viewed";
/** One row's worth. */
export const RECENTLY_VIEWED_MAX = 12;

// A username is lower-case letters, digits and underscores, 3 to 30 long
// (lib/account/username.ts); this is a little wider so an older address
// still counts. Anything else in storage is not ours and is dropped.
const USERNAME = /^[a-z0-9._-]{1,40}$/i;

/** Only real-looking usernames, no repeats, in the order given. */
export function cleanRecentlyViewed(values: unknown): string[] {
  if (!Array.isArray(values)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    if (typeof value !== "string" || !USERNAME.test(value)) continue;
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(value);
  }
  return out;
}

/** What storage holds, as a list; anything unreadable is an empty list. */
export function parseRecentlyViewed(raw: string | null): string[] {
  if (!raw) return [];
  try {
    return cleanRecentlyViewed(JSON.parse(raw)).slice(0, RECENTLY_VIEWED_MAX);
  } catch {
    return [];
  }
}

/** The list after one more profile was opened: it goes to the front. */
export function withRecentlyViewed(list: string[], username: string): string[] {
  return cleanRecentlyViewed([username, ...list]).slice(0, RECENTLY_VIEWED_MAX);
}

// ---------------------------------------------------------------------------
// The store: this browser's list, read with useSyncExternalStore.

type Listener = () => void;

const EMPTY: string[] = [];
const listeners = new Set<Listener>();
// The list as last read, kept so the same storage gives the same array
// (useSyncExternalStore compares by identity).
let held: { raw: string | null; list: string[] } = { raw: null, list: EMPTY };

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(RECENTLY_VIEWED_KEY);
  } catch {
    // Storage is blocked (private mode, a strict setting): no history.
    return null;
  }
}

function emit() {
  for (const listener of listeners) listener();
}

export function subscribeRecentlyViewed(listener: Listener): () => void {
  listeners.add(listener);
  // Another tab opened a profile, or cleared the list.
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === RECENTLY_VIEWED_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function recentlyViewedSnapshot(): string[] {
  const raw = readRaw();
  if (raw !== held.raw) {
    const list = parseRecentlyViewed(raw);
    held = { raw, list: list.length > 0 ? list : EMPTY };
  }
  return held.list;
}

/** On the server nobody has a history: the row is not in the page's HTML. */
export function recentlyViewedServerSnapshot(): string[] {
  return EMPTY;
}

/** A profile was opened in this browser. */
export function recordRecentlyViewed(username: string) {
  try {
    const next = withRecentlyViewed(parseRecentlyViewed(readRaw()), username);
    window.localStorage.setItem(RECENTLY_VIEWED_KEY, JSON.stringify(next));
  } catch {
    // Not remembered; nothing else depends on it.
    return;
  }
  emit();
}

/** "Xóa": forget the whole list. */
export function clearRecentlyViewed() {
  try {
    window.localStorage.removeItem(RECENTLY_VIEWED_KEY);
  } catch {
    return;
  }
  emit();
}
