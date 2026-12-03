import { apiGet } from "@/lib/api-get";

/**
 * Which profiles the signed-in viewer has saved, held once for the whole
 * page so every bookmark on it agrees: the cards on the home page and Tìm
 * kiếm F, and the button on a profile.
 *
 * A module-level store read with useSyncExternalStore, not a context: the
 * buttons sit in several route groups, and a provider would have to wrap
 * each. Nothing is fetched until a button of a signed-in viewer mounts.
 *
 * Pure of React and of the DOM (fetch aside), so the rules are unit-tested.
 */

type Listener = () => void;

const EMPTY: ReadonlySet<string> = new Set();

/** The user the set below belongs to; null before anyone asked. */
let owner: string | null = null;
let saved: ReadonlySet<string> = EMPTY;
/**
 * What the viewer pressed since the list was asked for. The list can come
 * back after a press, and must not undo it.
 */
const pressed = new Map<string, boolean>();
const listeners = new Set<Listener>();

function emit() {
  for (const listener of listeners) listener();
}

function withPresses(ids: Iterable<string>): ReadonlySet<string> {
  const next = new Set(ids);
  for (const [profileId, isSaved] of pressed) {
    if (isSaved) next.add(profileId);
    else next.delete(profileId);
  }
  return next;
}

export function subscribeSavedProfiles(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function savedProfilesSnapshot(): ReadonlySet<string> {
  return saved;
}

/** On the server, and before the list arrives, nothing is marked saved. */
export function savedProfilesServerSnapshot(): ReadonlySet<string> {
  return EMPTY;
}

/**
 * Ask for the viewer's saved ids, once per user. A second account in the
 * same tab (sign out, sign in as someone else) starts from nothing.
 */
export async function loadSavedProfiles(userId: string): Promise<void> {
  if (owner === userId) return;
  owner = userId;
  pressed.clear();
  saved = EMPTY;
  emit();

  const body = await apiGet<string[]>("/api/saved-profiles/ids");
  // Someone else signed in while this was on its way, or it failed: a list
  // that could not be read leaves the bookmarks empty, and a press still
  // works (the server is the judge of what is saved).
  if (owner !== userId || !body) return;
  saved = withPresses(body.data ?? []);
  emit();
}

async function send(profileId: string, next: boolean): Promise<boolean> {
  try {
    const res = next
      ? await fetch("/api/saved-profiles", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ profileId }),
        })
      : await fetch(
          `/api/saved-profiles?profileId=${encodeURIComponent(profileId)}`,
          { method: "DELETE" },
        );
    return res.ok;
  } catch {
    return false;
  }
}

function mark(profileId: string, next: boolean) {
  pressed.set(profileId, next);
  saved = withPresses(saved);
  emit();
}

/**
 * Save or unsave, shown at once and taken back if the server did not agree.
 * Resolves to whether it held, so the caller can say so.
 */
export async function setProfileSaved(
  profileId: string,
  next: boolean,
): Promise<boolean> {
  const before = saved.has(profileId);
  mark(profileId, next);
  const ok = await send(profileId, next);
  // Only take it back if nothing newer was pressed meanwhile.
  if (!ok && pressed.get(profileId) === next) mark(profileId, before);
  return ok;
}

/** Tests only: forget everything. */
export function resetSavedProfilesStore() {
  owner = null;
  saved = EMPTY;
  pressed.clear();
  listeners.clear();
}
