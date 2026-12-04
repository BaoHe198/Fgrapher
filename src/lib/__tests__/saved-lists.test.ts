import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { cardRating, toArtistCardData } from "@/lib/artist-card-data";
import {
  cleanRecentlyViewed,
  parseRecentlyViewed,
  RECENTLY_VIEWED_MAX,
  withRecentlyViewed,
} from "@/lib/recently-viewed";
import {
  createSavedListSchema,
  moveSavedProfileSchema,
  SAVED_LIST_NAME_MAX,
  updateSavedListSchema,
} from "@/lib/validations/saved-list";

// Four things built together on 03/12/2026, after Airbnb: photos to swipe on
// an artist card, named lists for saved artists, one list shared by link,
// and "recently viewed". The rules that can be tested without a browser or
// a database are here; the source checks hold the lines that keep a shared
// list from showing more than it should.

// Comments explain the rule in words; only code counts. Whole-line comments
// go first: one of them may hold a "/*" that would open a block comment.
const code = (path: string) =>
  readFileSync(path, "utf8")
    .replace(/^\s*\/\/.*$/gm, "")
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "");

describe("a list's name", () => {
  it("is trimmed, and runs of spaces inside become one", () => {
    const parsed = createSavedListSchema.parse({ name: "  Cưới   tháng 3 " });
    assert.equal(parsed.name, "Cưới tháng 3");
  });

  it("cannot be empty or only spaces", () => {
    assert.equal(createSavedListSchema.safeParse({ name: "" }).success, false);
    assert.equal(
      createSavedListSchema.safeParse({ name: "   " }).success,
      false,
    );
  });

  it("is at most 60 characters", () => {
    const longest = "a".repeat(SAVED_LIST_NAME_MAX);
    assert.equal(
      createSavedListSchema.safeParse({ name: longest }).success,
      true,
    );
    assert.equal(
      createSavedListSchema.safeParse({ name: `${longest}a` }).success,
      false,
    );
  });

  it("a change names at least one thing to change", () => {
    assert.equal(updateSavedListSchema.safeParse({}).success, false);
    assert.equal(
      updateSavedListSchema.safeParse({ shared: true }).success,
      true,
    );
    assert.equal(
      updateSavedListSchema.safeParse({ name: "Kỷ yếu" }).success,
      true,
    );
    assert.equal(
      updateSavedListSchema.safeParse({ shared: "yes" }).success,
      false,
    );
  });

  it("an artist goes into a list, or (null) out of every list", () => {
    assert.equal(
      moveSavedProfileSchema.safeParse({ profileId: "p1", listId: "l1" })
        .success,
      true,
    );
    assert.equal(
      moveSavedProfileSchema.safeParse({ profileId: "p1", listId: null })
        .success,
      true,
    );
    assert.equal(
      moveSavedProfileSchema.safeParse({ profileId: "p1" }).success,
      false,
      "leaving listId out is not the same as saying null",
    );
  });
});

describe("a card's plain data", () => {
  const found = {
    userId: "u1",
    profileId: "p1",
    user: { username: "namdang", name: "Đặng Nam" },
    displayName: "Nam Đặng Photography",
    roles: ["PHOTOGRAPHER" as const, "VIDEOGRAPHER" as const],
    location: "Phường Sài Gòn, Thành phố Hồ Chí Minh",
    priceMin: 1500000,
    avgRating: 4.86,
    reviewCount: 12,
    media: [
      { url: "https://img/1.jpg", type: "IMAGE" },
      { url: "https://vimeo/9", type: "VIDEO" },
      { url: "https://img/2.jpg", type: "IMAGE" },
    ],
  };

  it("takes the trading name, the first role, and photos only", () => {
    const data = toArtistCardData(found);
    assert.equal(data.name, "Nam Đặng Photography");
    assert.equal(data.role, "PHOTOGRAPHER");
    assert.deepEqual(data.photos, ["https://img/1.jpg", "https://img/2.jpg"]);
    assert.equal(cardRating(data), "4,9");
  });

  it("has no rating before the first review, whatever the average says", () => {
    const data = toArtistCardData({ ...found, reviewCount: 0, avgRating: 5 });
    assert.equal(data.rating, 0);
    assert.equal(cardRating(data), null);
  });

  it("falls back to the person's name, then to none", () => {
    assert.equal(
      toArtistCardData({ ...found, displayName: null }).name,
      "Đặng Nam",
    );
    assert.equal(
      toArtistCardData({
        ...found,
        displayName: null,
        user: { username: null, name: null },
      }).name,
      null,
    );
  });
});

describe("recently viewed, kept in the browser", () => {
  it("the profile just opened goes to the front, once", () => {
    assert.deepEqual(withRecentlyViewed(["an", "binh", "chi"], "binh"), [
      "binh",
      "an",
      "chi",
    ]);
  });

  it("the same name in another case is the same artist", () => {
    assert.deepEqual(withRecentlyViewed(["NamDang", "an"], "namdang"), [
      "namdang",
      "an",
    ]);
  });

  it("keeps one row's worth, dropping the oldest", () => {
    const full = Array.from(
      { length: RECENTLY_VIEWED_MAX },
      (_, at) => `artist_${at}`,
    );
    const next = withRecentlyViewed(full, "newest");
    assert.equal(next.length, RECENTLY_VIEWED_MAX);
    assert.equal(next[0], "newest");
    assert.equal(next.includes(`artist_${RECENTLY_VIEWED_MAX - 1}`), false);
  });

  it("anything in storage that is not a list of usernames is dropped", () => {
    assert.deepEqual(parseRecentlyViewed(null), []);
    assert.deepEqual(parseRecentlyViewed("not json"), []);
    assert.deepEqual(parseRecentlyViewed('{"a":1}'), []);
    assert.deepEqual(
      parseRecentlyViewed(
        JSON.stringify(["ok_name", 7, "../../etc", "a b", "", "ok2"]),
      ),
      ["ok_name", "ok2"],
    );
  });

  it("an address cannot smuggle anything but usernames to the server", () => {
    assert.deepEqual(
      cleanRecentlyViewed(["nam", "x,y", "a%20b", "<script>", "nam"]),
      ["nam"],
    );
  });

  const row = code("src/components/home/recently-viewed-row.tsx");
  const cards = code("src/app/api/search/cards/route.ts");

  it("is recorded on someone else's profile only, and only in the browser", () => {
    const page = code("src/app/(public)/profile/[username]/page.tsx");
    assert.match(
      page,
      /\{isOwnProfile \? null : <RecordProfileView username=\{username\} \/>\}/,
    );
    const recorder = code("src/components/profile/record-profile-view.tsx");
    assert.doesNotMatch(recorder, /fetch\(/);
    assert.match(recorder, /recordRecentlyViewed\(username\)/);
  });

  it("the cards come through the search's own public filter", () => {
    assert.match(cards, /getProviderCards\(\{ usernames \}\)/);
    const search = code("src/services/search.ts");
    const cardsFn = search.slice(
      search.indexOf("export async function getProviderCards"),
    );
    assert.match(cardsFn.slice(0, 900), /const base = buildBaseWhere\(\{\}\)/);
    assert.match(cardsFn.slice(0, 900), /\.\.\.PUBLIC_USER_FILTER/);
  });

  it("the endpoint is rate-limited, capped, and never held by a shared cache", () => {
    assert.match(cards, /checkRateLimit\(/);
    assert.match(cards, /\.slice\(\s*0,\s*RECENTLY_VIEWED_MAX,?\s*\)/);
    assert.match(cards, /"Cache-Control": "private, no-store"/);
  });

  it("is the last row of the home page, and absent from the page's HTML", () => {
    const home = code("src/app/(public)/page.tsx");
    const rows = home.slice(home.indexOf("<HomeRows>"));
    assert.ok(
      rows.indexOf("<RecentlyViewedRow />") > rows.indexOf("<ArtistRow"),
    );
    assert.ok(
      rows.indexOf("<RecentlyViewedRow />") < rows.indexOf("</HomeRows>"),
    );
    assert.match(row, /recentlyViewedServerSnapshot,/);
    assert.match(row, /if \(!asked\) return null;/);
  });

  it("can be cleared by the visitor", () => {
    assert.match(row, /clearRecentlyViewed\(\);/);
  });

  it("is told to the visitor on the privacy page, under a policy version of its own", () => {
    const privacy = code("src/app/(public)/privacy/page.tsx");
    // One line of text, however the source wraps it.
    const section = privacy
      .slice(privacy.indexOf('id="da-xem-gan-day"'))
      .replace(/\s+/g, " ");
    assert.ok(section.length < privacy.length, "no section for it");
    // The number in the text is the one the code keeps to.
    assert.match(section, /\{RECENTLY_VIEWED_MAX\} hồ sơ/);
    // Where it is kept, what is sent, and how to remove it.
    assert.match(section, /trong trình duyệt bạn đang dùng/);
    assert.match(section, /gửi tên các hồ sơ đó lên máy chủ/);
    assert.match(section, /nút “Xóa”/);
    // The route it describes reads no account and writes nothing.
    assert.doesNotMatch(cards, /auth\(|requireAuth|db\./);
    // New text, new version: an answer given under the old one is asked again.
    const constants = code("src/lib/constants/index.ts");
    const version = /CURRENT_POLICY_VERSION = "([^"]+)"/.exec(constants)?.[1];
    assert.ok(version && version > "2026-12-04", `still ${version}`);
  });
});

describe("a list shared by link", () => {
  const service = code("src/services/saved-lists.ts");

  it("has a link nobody can guess, and none until the owner asks", () => {
    assert.match(service, /randomBytes\(18\)\.toString\("base64url"\)/);
    assert.match(service, /: \{ shareToken: null, sharedAt: null \}/);
    const schema = readFileSync("prisma/schema.prisma", "utf8");
    assert.match(schema, /shareToken String\?\s+@unique/);
  });

  it("only opens for a well-formed token, and says nothing of its owner", () => {
    const shared = service.slice(
      service.indexOf("export async function getSharedList"),
    );
    assert.match(
      shared,
      /if \(!\/\^\[A-Za-z0-9_-\]\{24\}\$\/\.test\(token\)\)/,
    );
    assert.match(shared, /where: \{ shareToken: token \}/);
    assert.doesNotMatch(shared, /userId|user:/);
  });

  it("shows only artists the search would show", () => {
    assert.match(service, /getProviderCards\(\{ profileIds \}\)/);
    assert.doesNotMatch(service, /db\.profile\.findMany\(\{[^}]*include/);
  });

  it("every change to a list is the signed-in owner's own", () => {
    for (const path of [
      "src/app/api/saved-lists/route.ts",
      "src/app/api/saved-lists/[id]/route.ts",
      "src/app/api/saved-profiles/list/route.ts",
    ]) {
      const route = code(path);
      const handlers = route.match(/export async function \w+/g) ?? [];
      const guards = route.match(/await requireAuth\(\)/g) ?? [];
      assert.ok(handlers.length > 0, path);
      assert.equal(guards.length, handlers.length, path);
      assert.doesNotMatch(route, /userId: (body|parsed)/, path);
    }
    assert.match(service, /where: \{ id: listId, userId \}/);
  });

  it("the page keeps search engines out, and a dead link is not found", () => {
    const page = code("src/app/(public)/lists/[token]/page.tsx");
    assert.match(page, /robots: \{ index: false, follow: false \}/);
    assert.match(page, /if \(!list\) notFound\(\);/);
    assert.match(code("src/app/robots.ts"), /"\/lists",/);
  });

  it("the dialog says what the link shows before the owner makes one", () => {
    const dialog = code("src/app/(dashboard)/saved/share-list-dialog.tsx");
    assert.match(dialog, /\{token \? t\("onBody"\) : t\("offBody"\)\}/);
    assert.match(dialog, /onClick=\{\(\) => setShared\(true\)\}/);
    for (const file of ["src/messages/vi.json", "src/messages/en.json"]) {
      const share = JSON.parse(readFileSync(file, "utf8")).dashboardCore.saved
        .shareDialog;
      assert.ok(share.offBody.length > 80, file);
      assert.ok(share.turnOff, file);
    }
  });

  it("deleting a list unsaves nobody", () => {
    const migration = readFileSync(
      "prisma/migrations/20261203100000_add_saved_lists/migration.sql",
      "utf8",
    );
    assert.match(
      migration,
      /FOREIGN KEY \("listId"\) REFERENCES "saved_lists"\("id"\) ON DELETE SET NULL/,
    );
  });
});

describe("the list dialog reaches only someone signed in", () => {
  for (const path of [
    "src/components/profile/save-profile-button.tsx",
    "src/app/(dashboard)/saved/list-button.tsx",
  ]) {
    it(`${path} loads it when it is first opened`, () => {
      const source = code(path);
      assert.match(source, /const SaveListDialog = dynamic\(/);
      assert.doesNotMatch(
        source,
        /import \{ SaveListDialog \} from/,
        "Imported at the top, every visitor would download the dialog.",
      );
      assert.match(source, /!== null \? \(\s*<SaveListDialog/);
    });
  }

  it("a save offers the lists", () => {
    const button = code("src/components/profile/save-profile-button.tsx");
    assert.match(button, /children: t\("chooseList"\)/);
    assert.match(button, /onClick: \(\) => setChoosing\(true\)/);
  });
});

describe("the photos on an artist card", () => {
  const card = code("src/components/browse/browse-artist-card.tsx");
  const photos = code("src/components/browse/card-photos.tsx");

  it("the arrows sit beside the card's link, never inside it", () => {
    const arrows = card.indexOf("<CardPhotoArrows");
    const link = card.indexOf("<ProfileCardLink");
    assert.ok(arrows > 0 && arrows < link);
    assert.ok(card.indexOf("<CardPhotoStrip") > link);
  });

  it("the card stays one tab stop: the arrows are a mouse's only", () => {
    const buttons = photos.match(/<button[\s\S]*?>/g) ?? [];
    assert.equal(buttons.length, 2);
    for (const button of buttons) assert.match(button, /tabIndex=\{-1\}/);
    assert.match(photos, /\[@media\(hover:hover\)_and_\(pointer:fine\)\]:flex/);
  });

  it("costs one photo until someone shows interest", () => {
    assert.match(photos, /const \[reach, setReach\] = useState\(0\);/);
    assert.match(photos, /\{at <= reach \? \(/);
    assert.match(photos, /Math\.max\(before, now \+ 1\)/);
  });

  it("never rests between two photos, and never moves under a finger", () => {
    // Scroll snap does this by itself; under test tooling a flick ended
    // where the finger left it in 6 of 8 fresh pages (03/12/2026).
    assert.match(photos, /if \(touching\.current \|\| !slide\) return;/);
    assert.match(photos, /if \(Math\.abs\(off\) <= 1\) return;/);
    assert.match(photos, /strip\.scrollBy\(\{\s*left: off,/);
    assert.match(
      photos,
      /onTouchEnd=\{\(event\) => \{\s*touching\.current = false;/,
    );
  });

  it("a swipe past the last photo does not become the browser's back", () => {
    assert.match(photos, /overscroll-x-contain/);
  });

  it("the search hands the card its approved photos", () => {
    const browse = code("src/app/(public)/browse/page.tsx");
    assert.match(
      browse,
      /photos: profile\.media\s*\.filter\(\(media\) => media\.type === "IMAGE"\)/,
    );
  });
});
