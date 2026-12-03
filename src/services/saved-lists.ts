import { randomBytes } from "node:crypto";

import { db } from "@/lib/db";
import { isUniqueViolation } from "@/lib/db-lock";
import { getProviderCards, type ProviderCard } from "@/services/search";

// "Danh sách đã lưu" (owner, 03/12/2026, after Airbnb's wishlists): the
// artists someone saved, grouped under names of their own, and one list
// handed to someone else by link. See SavedList in schema.prisma.
//
// Every card here is read through the search's own public filter
// (getProviderCards), so a list - the owner's or a shared one - can never
// show a profile that search would not. Whose list it is always comes from
// the session, never from the request.

/** Plenty for planning a wedding; keeps one account from making thousands. */
export const SAVED_LIST_LIMIT = 20;

export class SavedListNotFoundError extends Error {}
export class SavedListLimitError extends Error {}
export class SavedListNameTakenError extends Error {}

export interface SavedListSummary {
  id: string;
  name: string;
  /** The link's token while the list is shared, else null. */
  shareToken: string | null;
}

/** The owner's lists, oldest first, so a chip never changes place. */
export async function listSavedLists(
  userId: string,
): Promise<SavedListSummary[]> {
  return db.savedList.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, shareToken: true },
  });
}

/** Which list (or none) one saved artist is in; undefined when not saved. */
export async function savedProfileListId(userId: string, profileId: string) {
  const row = await db.savedProfile.findUnique({
    where: { userId_profileId: { userId, profileId } },
    select: { listId: true },
  });
  return row ? row.listId : undefined;
}

async function nameTaken(userId: string, name: string, exceptId?: string) {
  const same = await db.savedList.findFirst({
    where: {
      userId,
      name: { equals: name, mode: "insensitive" },
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
    select: { id: true },
  });
  return same !== null;
}

export async function createSavedList(
  userId: string,
  name: string,
): Promise<SavedListSummary> {
  if (await nameTaken(userId, name)) throw new SavedListNameTakenError();
  const count = await db.savedList.count({ where: { userId } });
  if (count >= SAVED_LIST_LIMIT) throw new SavedListLimitError();
  return db.savedList.create({
    data: { userId, name },
    select: { id: true, name: true, shareToken: true },
  });
}

async function ownList(userId: string, listId: string) {
  const list = await db.savedList.findFirst({
    where: { id: listId, userId },
    select: { id: true, name: true, shareToken: true },
  });
  if (!list) throw new SavedListNotFoundError();
  return list;
}

export async function renameSavedList(
  userId: string,
  listId: string,
  name: string,
): Promise<SavedListSummary> {
  await ownList(userId, listId);
  if (await nameTaken(userId, name, listId)) {
    throw new SavedListNameTakenError();
  }
  return db.savedList.update({
    where: { id: listId },
    data: { name },
    select: { id: true, name: true, shareToken: true },
  });
}

/**
 * Turn the link on or off. On: the list keeps the link it has, or gets a
 * new one. Off: the token is cleared, so the old link opens nothing, and
 * turning it on again gives a different link.
 */
export async function setSavedListShared(
  userId: string,
  listId: string,
  shared: boolean,
): Promise<SavedListSummary> {
  const list = await ownList(userId, listId);
  if (shared === (list.shareToken !== null)) return list;
  return db.savedList.update({
    where: { id: listId },
    data: shared
      ? // 18 random bytes: 24 characters nobody can guess.
        {
          shareToken: randomBytes(18).toString("base64url"),
          sharedAt: new Date(),
        }
      : { shareToken: null, sharedAt: null },
    select: { id: true, name: true, shareToken: true },
  });
}

/** The artists in it stay saved: the column goes back to null (SET NULL). */
export async function deleteSavedList(userId: string, listId: string) {
  const { count } = await db.savedList.deleteMany({
    where: { id: listId, userId },
  });
  if (count === 0) throw new SavedListNotFoundError();
}

/**
 * Put an artist in one of the owner's lists, or (null) in none. Someone not
 * saved yet is saved by this, the way choosing a list on Airbnb saves.
 */
export async function moveSavedProfile(
  userId: string,
  profileId: string,
  listId: string | null,
) {
  if (listId !== null) await ownList(userId, listId);
  await db.savedProfile
    .upsert({
      where: { userId_profileId: { userId, profileId } },
      create: { userId, profileId, listId },
      update: { listId },
    })
    .catch(async (error: unknown) => {
      // Saved by another press in the same instant: the row is there now.
      if (!isUniqueViolation(error)) throw error;
      await db.savedProfile.update({
        where: { userId_profileId: { userId, profileId } },
        data: { listId },
      });
    });
}

export interface SavedItem {
  /** The profile that was saved (what "Bỏ lưu" removes). */
  profileId: string;
  listId: string | null;
  card: ProviderCard;
}

/**
 * Rows of saved_profiles as cards, in the order given, without the ones
 * that are no longer public.
 */
async function savedRowsAsItems(
  rows: { profileId: string; listId: string | null }[],
): Promise<SavedItem[]> {
  if (rows.length === 0) return [];
  const profileIds = rows.map((row) => row.profileId);
  const [owners, cards] = await Promise.all([
    db.profile.findMany({
      where: { id: { in: profileIds } },
      select: { id: true, userId: true },
    }),
    getProviderCards({ profileIds }),
  ]);
  const userOfProfile = new Map(owners.map((row) => [row.id, row.userId]));
  const cardOfUser = new Map(cards.map((card) => [card.userId, card]));
  return rows.flatMap((row) => {
    const card = cardOfUser.get(userOfProfile.get(row.profileId) ?? "");
    return card ? [{ profileId: row.profileId, listId: row.listId, card }] : [];
  });
}

/** Everything the saved page shows: the lists, and every saved artist. */
export async function getSavedOverview(userId: string) {
  const [lists, rows] = await Promise.all([
    listSavedLists(userId),
    db.savedProfile.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      select: { profileId: true, listId: true },
    }),
  ]);
  return { lists, items: await savedRowsAsItems(rows) };
}

/**
 * A list as someone holding its link sees it: the name and the artists who
 * are public right now. Nothing about who made it. Null for a token that
 * opens nothing (never shared, or sharing was turned off).
 */
export async function getSharedList(token: string) {
  // A token is 24 url-safe characters; anything else cannot be one.
  if (!/^[A-Za-z0-9_-]{24}$/.test(token)) return null;
  const list = await db.savedList.findUnique({
    where: { shareToken: token },
    select: {
      name: true,
      items: {
        orderBy: { createdAt: "desc" },
        select: { profileId: true, listId: true },
      },
    },
  });
  if (!list) return null;
  return { name: list.name, items: await savedRowsAsItems(list.items) };
}
