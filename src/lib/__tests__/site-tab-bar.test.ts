import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import {
  showsSiteTabBar,
  TAB_BAR_AT_TOP,
  tabBarAfterScroll,
  type TabBarScroll,
} from "@/lib/site-tab-bar";

// Comments explain the rule in words; only code counts. Whole-line
// comments go first: one of them may hold a "/*" (a path like /dashboard/*)
// that would otherwise open a block comment and swallow real code.
const code = (path: string) =>
  readFileSync(path, "utf8")
    .replace(/^\s*\/\/.*$/gm, "")
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "");

const scroll = (positions: number[], from: TabBarScroll = TAB_BAR_AT_TOP) =>
  positions.reduce(tabBarAfterScroll, from);

describe("which pages have the phone's bottom tab bar", () => {
  it("the pages a visitor browses from", () => {
    for (const path of ["/", "/browse", "/dia-diem", "/shop", "/community"]) {
      assert.equal(showsSiteTabBar(path), true, path);
    }
  });

  it("not a page with its own bar or its own foot", () => {
    // A profile has the booking bar, the map fills the screen, a form's
    // button must not sit above a row of tabs.
    for (const path of [
      "/profile/nam",
      "/fmap",
      "/login",
      "/pricing",
      "/photographer/tp-ho-chi-minh",
      "/shop/abc",
      "/dia-diem/ho-guom",
      "/dashboard",
    ]) {
      assert.equal(showsSiteTabBar(path), false, path);
    }
  });
});

describe("the tab bar leaves while reading down and returns on the way up", () => {
  it("stays at the top of a page however the finger moves", () => {
    assert.equal(scroll([20, 60, 110]).hidden, false);
  });

  it("slides off once the page has left the top going down", () => {
    assert.equal(scroll([130, 150, 180]).hidden, true);
  });

  it("back on screen, it takes a steady 48px down to send it off again", () => {
    const back = scroll([300, 900, 880]);
    assert.equal(back.hidden, false);
    assert.equal(tabBarAfterScroll(back, 910).hidden, false, "30px so far");
    assert.equal(scroll([910, 930], back).hidden, true);
  });

  it("returns after 12px of scrolling back up", () => {
    const down = scroll([200, 400, 800]);
    assert.equal(down.hidden, true);
    assert.equal(tabBarAfterScroll(down, 792).hidden, true, "a twitch");
    assert.equal(scroll([792, 786], down).hidden, false);
  });

  it("is always there again at the top", () => {
    const down = scroll([300, 900]);
    assert.equal(tabBarAfterScroll(down, 100).hidden, false);
  });

  it("a small wobble while reading down does not bring it back", () => {
    const down = scroll([300, 900]);
    // Up 6, down 10, up 6: never 12 in one direction.
    assert.equal(scroll([894, 904, 898], down).hidden, true);
  });

  it("an address bar bounce below zero counts as the top", () => {
    assert.equal(tabBarAfterScroll(TAB_BAR_AT_TOP, -40).hidden, false);
  });
});

describe("the tab bar on the page", () => {
  const bar = code("src/components/layout/site-tab-bar.tsx");

  it("is mounted on the public pages, after the footer", () => {
    const layout = code("src/app/(public)/layout.tsx");
    const footer = layout.indexOf("<Footer />");
    const tabs = layout.indexOf("<SiteTabBar />");
    assert.ok(footer > 0 && tabs > footer);
  });

  it("is a phone's only, and keeps the page's end clear of itself", () => {
    assert.match(bar, /fixed inset-x-0 bottom-0[^"]*md:hidden/);
    assert.match(bar, /aria-hidden\s+className="h-\[calc\(4rem\+env/);
  });

  it("cannot be reached while it is off the screen", () => {
    assert.match(bar, /inert=\{hidden\}/);
    assert.match(bar, /hidden && "translate-y-full"/);
  });

  it("marks the page you are on by the header's own rule", () => {
    assert.match(bar, /isSiteLinkActive\(tab\.href, pathname\)/);
    assert.match(bar, /aria-current=\{active \? "page" : undefined\}/);
  });
});

// Measured on Airbnb, 03/12/2026: 1.5px on screen at every icon size, 2px
// for the tab you are on.
describe("icons are one weight whatever their size", () => {
  const css = readFileSync("src/app/globals.css", "utf8");

  it("the default weight is 1.5px on screen, set in the base layer", () => {
    assert.match(
      css,
      /@layer base \{\s*\.lucide\[stroke-width="2"\] \{\s*stroke-width: 1\.5px;\s*\}\s*\.lucide\[stroke-width="2"\] \* \{\s*vector-effect: non-scaling-stroke;\s*\}\s*\}/,
      "Outside a layer the rule would beat every utility class, and the " +
        "marked tab could not be drawn heavier.",
    );
  });

  // Owner, 04/12/2026 ("oke approve hết"): the dashboard's bar draws the
  // motion icons the way the public bar does, at the same size.
  it("the dashboard's phone bar draws the motion icons, the tab you are on in full colour", () => {
    const source = code("src/components/layout/dashboard-sidebar.tsx");
    assert.doesNotMatch(source, /lucide-react/);
    assert.match(
      source,
      /const TAB_ICON =\s*"size-\[26px\] \[--fg-icon-bg:var\(--surface-card\)\] \[--fg-icon-stroke:3\]/,
    );
    assert.match(
      source,
      /<DashboardNavIcon\s+icon=\{item\.icon\}\s+className=\{cn\(TAB_ICON, !active && "opacity-65"\)\}/,
    );
    assert.match(
      source,
      /active\s*\?\s*"fg-icon-on text-brand-primary"\s*:\s*"text-text-tertiary"/,
    );
    // "Thêm" is a tab like the others: the grid, marked while its sheet is
    // open or the page is one of the sheet's.
    assert.match(
      source,
      /<DashboardNavIcon\s+icon="more"\s+className=\{cn\(TAB_ICON, !moreActive && "opacity-65"\)\}/,
    );
  });

  // Owner, 04/12/2026: the public bar has the motion icons instead. The tab
  // you are on is told apart by colour and by moving once, not by weight.
  it("the public bar draws the motion icons, the tab you are on in full colour", () => {
    const source = code("src/components/layout/site-tab-bar.tsx");
    assert.doesNotMatch(source, /lucide-react/);
    assert.match(source, /<NavMotionIcon\s+name=\{tab\.icon\}/);
    assert.match(
      source,
      /active\s*\?\s*"fg-icon-on text-brand-primary"\s*:\s*"text-text-secondary"/,
      "fg-icon-on is what plays the icon's motion as the page arrives.",
    );
    assert.match(source, /!active && "opacity-65"/);
    // The tint is mixed into what the icon sits on: the bar, not the page.
    assert.match(source, /\[--fg-icon-bg:var\(--surface-card\)\]/);
  });
});

describe("the header, laid out as Airbnb's", () => {
  const nav = code("src/components/layout/web-nav.tsx");

  it("a tab is marked by colour and a line, never by weight", () => {
    // A heavier word is a wider word: the row shifted when the mark moved.
    assert.match(nav, /const ROW_LINK_ACTIVE = "text-text-primary";/);
    assert.match(nav, /data-tab-label/);
  });

  it("the line only slides for a move between tabs", () => {
    assert.match(
      nav,
      /measuredFor\.current !== null && measuredFor\.current !== activeHref/,
    );
    assert.match(nav, /line\.slide &&\s*"transition-\[translate,width\]/);
  });

  it("the account is two round buttons, and the globe lives in the menu", () => {
    assert.match(nav, /<AccountLink session=\{session\}/);
    assert.match(nav, /<AccountMenu isAuthenticated=\{isAuthenticated\} \/>/);
    assert.doesNotMatch(nav, /GlobeMenu/);
    assert.match(nav, /<DropdownMenuSubTrigger className=\{MENU_ROW\}>/);
  });

  it("signing out is the menu's last row", () => {
    const menu = nav.slice(nav.indexOf("<DropdownMenuContent"));
    const signedIn = menu.slice(0, menu.indexOf(") : ("));
    const rows = [...signedIn.matchAll(/\{t\("(\w+)"\)\}/g)].map((m) => m[1]);
    assert.equal(rows.at(-1), "signout");
    assert.equal(rows[0], "myBookings");
  });

  it("the home page's search has a small copy in the header once it has scrolled away", () => {
    assert.match(nav, /const onHome = isSiteLinkActive\("\/", pathname\);/);
    assert.match(nav, /const compact = useHomeSearchPassed\(onHome\);/);
    assert.match(
      nav,
      /\{onHome \? <CompactSearch shown=\{compact\} \/> : null\}/,
    );
    // Whichever of the two is away cannot be tabbed to or clicked.
    assert.match(nav, /inert=\{away\}/);
    assert.match(nav, /inert=\{!shown\}/);
    assert.match(
      code("src/components/home/home-search.tsx"),
      /<form\s+id="home-search"/,
      "The header looks the form up by this id.",
    );
  });
});

describe("the home rows, sized as Airbnb's", () => {
  const row = code("src/components/home/artist-row.tsx");

  it("six cards across on a wide screen, a little over two on a phone", () => {
    assert.match(row, /w-\[calc\(\(100%-3\.75rem\)\/6\)\]/);
    assert.match(row, /max-sm:w-\[44%\]/);
    assert.match(row, /gap-3 overflow-x-auto/);
  });

  it("asks for a photo the width a card really is", () => {
    // The browser picks the file from this: left at the old 20vw/66vw a
    // phone would fetch a photo half again as wide as its card.
    assert.match(
      row,
      /sizes="\(min-width: 1280px\) 17vw, \(min-width: 1024px\) 20vw, \(min-width: 768px\) 25vw, \(min-width: 640px\) 33vw, 44vw"/,
    );
  });

  it("the save button over a photo is the bare icon, still 40px to press", () => {
    const button = code("src/components/profile/save-profile-button.tsx");
    assert.match(row, /variant="photo"/);
    assert.match(button, /"focus-ring grid size-10 place-items-center/);
    assert.match(button, /isSaved \? "fill-gold-400" : "fill-black\/45"/);
  });
});
