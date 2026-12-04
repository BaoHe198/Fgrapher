import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, it } from "node:test";

import {
  loadSavedProfiles,
  resetSavedProfilesStore,
  savedProfilesServerSnapshot,
  savedProfilesSnapshot,
  setProfileSaved,
  subscribeSavedProfiles,
} from "../saved-profiles-store";

// The bookmark on an artist's card (03/12/2026). One list of saved ids for
// the whole page, so the card, the home row and the profile agree; a press
// shows at once and is taken back if the server did not keep it.

interface Call {
  method: string;
  url: string;
}

const realFetch = globalThis.fetch;
let calls: Call[] = [];

/** Answer every request from `route`, and remember what was asked. */
function server(route: (call: Call) => Response | Promise<Response>) {
  calls = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const call = { method: init?.method ?? "GET", url: String(input) };
    calls.push(call);
    return route(call);
  }) as typeof fetch;
}

const ids = (list: string[]) => Response.json({ data: list });
const ok = () => Response.json({ data: null });
const saved = () => [...savedProfilesSnapshot()].sort();

beforeEach(() => {
  resetSavedProfilesStore();
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

describe("the list of saved profiles", () => {
  it("is empty on the server and before anyone asked", () => {
    assert.equal(savedProfilesServerSnapshot().size, 0);
    assert.equal(savedProfilesSnapshot().size, 0);
  });

  it("is asked for once per viewer, however many cards are on the page", async () => {
    server(() => ids(["p1", "p2"]));
    await Promise.all([
      loadSavedProfiles("u1"),
      loadSavedProfiles("u1"),
      loadSavedProfiles("u1"),
    ]);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "/api/saved-profiles/ids");
    assert.deepEqual(saved(), ["p1", "p2"]);
  });

  it("tells every bookmark when it arrives", async () => {
    server(() => ids(["p1"]));
    let told = 0;
    const stop = subscribeSavedProfiles(() => {
      told += 1;
    });
    await loadSavedProfiles("u1");
    assert.ok(told >= 1);
    const before = told;
    stop();
    await setProfileSaved("p2", true);
    assert.equal(told, before, "a bookmark that left the page is not told");
  });

  it("does not carry one account's list over to the next", async () => {
    server(() => ids(["p1"]));
    await loadSavedProfiles("u1");
    assert.deepEqual(saved(), ["p1"]);

    server(() => ids(["p9"]));
    const second = loadSavedProfiles("u2");
    // Before the second list arrives, the first one is already gone.
    assert.deepEqual(saved(), []);
    await second;
    assert.deepEqual(saved(), ["p9"]);
  });

  it("drops a list that arrives after someone else signed in", async () => {
    let release: (value: Response) => void = () => {};
    server((call) =>
      calls.length === 1 && call.url.endsWith("/ids")
        ? new Promise<Response>((resolve) => {
            release = resolve;
          })
        : ids(["p9"]),
    );
    const first = loadSavedProfiles("u1");
    await loadSavedProfiles("u2");
    release(ids(["p1"]));
    await first;
    assert.deepEqual(saved(), ["p9"]);
  });

  it("stays empty when it could not be read, and a press still works", async () => {
    server((call) =>
      call.url.endsWith("/ids") ? new Response("x", { status: 500 }) : ok(),
    );
    await loadSavedProfiles("u1");
    assert.deepEqual(saved(), []);
    assert.equal(await setProfileSaved("p1", true), true);
    assert.deepEqual(saved(), ["p1"]);
  });

  it("does not undo a press made while it was on its way", async () => {
    let release: (value: Response) => void = () => {};
    server((call) =>
      call.url.endsWith("/ids")
        ? new Promise<Response>((resolve) => {
            release = resolve;
          })
        : ok(),
    );
    const loading = loadSavedProfiles("u1");
    await setProfileSaved("p3", true);
    // The list was read before the press reached the server.
    release(ids(["p1"]));
    await loading;
    assert.deepEqual(saved(), ["p1", "p3"]);
  });
});

describe("a press on the bookmark", () => {
  it("shows at once, before the server has answered", async () => {
    let release: (value: Response) => void = () => {};
    server(
      () =>
        new Promise<Response>((resolve) => {
          release = resolve;
        }),
    );
    const pending = setProfileSaved("p1", true);
    assert.deepEqual(saved(), ["p1"]);
    release(ok());
    assert.equal(await pending, true);
    assert.deepEqual(saved(), ["p1"]);
  });

  it("saves with a POST and removes with a DELETE for that profile", async () => {
    server(() => ok());
    await setProfileSaved("p 1", true);
    await setProfileSaved("p 1", false);
    assert.deepEqual(calls, [
      { method: "POST", url: "/api/saved-profiles" },
      { method: "DELETE", url: "/api/saved-profiles?profileId=p%201" },
    ]);
    assert.deepEqual(saved(), []);
  });

  it("is taken back when the server refuses", async () => {
    server(() => new Response("no", { status: 500 }));
    assert.equal(await setProfileSaved("p1", true), false);
    assert.deepEqual(saved(), []);
  });

  it("is taken back when the connection drops, in either direction", async () => {
    server((call) => (call.url.endsWith("/ids") ? ids(["p1"]) : ok()));
    await loadSavedProfiles("u1");
    globalThis.fetch = (async () => {
      throw new TypeError("Failed to fetch");
    }) as typeof fetch;
    assert.equal(await setProfileSaved("p1", false), false);
    assert.deepEqual(saved(), ["p1"], "the removal did not hold");
    assert.equal(await setProfileSaved("p2", true), false);
    assert.deepEqual(saved(), ["p1"], "the save did not hold");
  });

  it("a failed press does not undo a newer one", async () => {
    // Save (will fail, slowly), then remove (succeeds) before it answers.
    let failFirst: (value: Response) => void = () => {};
    server((call) =>
      call.method === "POST"
        ? new Promise<Response>((resolve) => {
            failFirst = resolve;
          })
        : ok(),
    );
    const first = setProfileSaved("p1", true);
    await setProfileSaved("p1", false);
    failFirst(new Response("no", { status: 500 }));
    assert.equal(await first, false);
    assert.deepEqual(saved(), [], "the newer press stands");
  });
});

// Comments explain the rule in words; only code counts.
const code = (path: string) =>
  readFileSync(path, "utf8")
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");

describe("the bookmark on a card", () => {
  for (const path of [
    "src/components/browse/browse-artist-card.tsx",
    "src/components/home/artist-row.tsx",
  ]) {
    it(`${path} puts it beside the card's link, never inside`, () => {
      const source = code(path);
      const button = source.indexOf("<SaveProfileButton");
      const link = source.indexOf("<ProfileCardLink", button);
      assert.ok(button > 0, "no save button");
      // A button in a link is invalid, and a press would open the profile.
      assert.ok(link > button, "the button must come before the link opens");
      assert.equal(
        /<\/(ProfileCard)?Link>/.test(source.slice(button, link)),
        false,
        "the button sits inside an earlier link",
      );
      // It saves the profile, and hides on the viewer's own card.
      assert.match(source, /profileId=\{artist\.profileId\}/);
      assert.match(source, /ownerId=\{artist\.id\}/);
    });
  }

  it("a search result names the profile the button saves", () => {
    // Without it a card has no button. The search is cached across deploys,
    // so the cache version moved with this (lib/cache-tags.ts, v5).
    assert.match(
      code("src/services/search.ts"),
      /profileId: userProfiles\[0\]\.id/,
    );
    for (const path of [
      "src/app/(public)/browse/page.tsx",
      "src/app/(public)/page.tsx",
    ]) {
      assert.match(code(path), /profileId: profile\.profileId/, path);
    }
  });

  const button = code("src/components/profile/save-profile-button.tsx");

  it("only a press pops the icon; one already saved just appears filled", () => {
    assert.match(button, /isSaved && popped && "animate-pop"/);
    assert.match(button, /setPopped\(next\)/);
  });

  it("has no button for the viewer's own card, and sends a guest to sign in", () => {
    assert.match(button, /viewerId === ownerId\) return null/);
    assert.match(
      button,
      /\/login\?callbackUrl=\$\{encodeURIComponent\(here\)\}/,
    );
  });

  it("says so when the press did not hold", () => {
    assert.match(
      button,
      /if \(!held\) \{[\s\S]{0,80}toast\.add\(\{ title: t\("failed"\), type: "error" \}\)/,
    );
  });

  it("the profile page's own button goes through the same list", () => {
    assert.match(
      code("src/components/profile/profile-actions.tsx"),
      /await setProfileSaved\(profileId, next\)/,
    );
  });

  it("the pop is one of the design system's own durations, and stills for reduced motion", () => {
    const css = readFileSync("src/app/globals.css", "utf8");
    assert.match(
      css,
      /@utility animate-pop \{\s*animation: fg-pop var\(--fg-dur-260\) var\(--fg-ease-out\) both;/,
    );
    // The global reduced-motion rule comes after it and so wins.
    const pop = css.indexOf("@keyframes fg-pop");
    const reduced = css.indexOf("prefers-reduced-motion", pop);
    assert.ok(pop > 0 && reduced > pop);
  });
});

describe("the bookmark on the other artist cards", () => {
  it("the landing page's card puts it beside the link and is told which profile", () => {
    const card = code("src/components/cards/artist-card.tsx");
    const button = card.indexOf("<SaveProfileButton");
    const link = card.indexOf("<ProfileCardLink", button);
    assert.ok(
      button > 0 && link > button,
      "the button must sit before the link",
    );
    assert.match(card, /profileId=\{save\.profileId\}/);
    assert.match(card, /ownerId=\{save\.ownerId\}/);
    assert.match(
      code("src/app/(public)/[roleSlug]/[provinceSlug]/page.tsx"),
      /save=\{\{ profileId: profile\.profileId, ownerId: profile\.userId \}\}/,
    );
  });

  it("the map's preview has it, and hides it on the viewer's own preview", () => {
    const preview = code("src/components/fmap/fmap-provider-preview.tsx");
    assert.match(preview, /profileId=\{preview\.profileId\}/);
    assert.match(preview, /ownerId=\{preview\.providerId\}/);
  });

  it("removing on the saved page goes through the same list", () => {
    // It used to send its own DELETE: a card opened afterwards without a
    // reload still showed the artist as saved.
    const remove = code("src/app/(dashboard)/saved/unsave-button.tsx");
    assert.match(remove, /await setProfileSaved\(profileId, false\)/);
    assert.equal(/fetch\(/.test(remove), false);
  });
});
