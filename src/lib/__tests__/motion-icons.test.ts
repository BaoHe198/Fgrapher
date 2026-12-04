import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { ProfileCategory } from "@prisma/client";

import { DISCOVERABLE_ROLES } from "@/lib/constants";

// The motion icons (owner, 04/12/2026): drawings in components/icons/, their
// look and motion in globals.css. A drawing names a motion by class, so a
// class with no rule behind it is an icon that silently never moves, and a
// role with no drawing is a tab showing another role's icon. Both are held
// here, with where the icons are used.

const ICONS = "src/components/icons";
const read = (path: string) => readFileSync(path, "utf8");
const code = (path: string) =>
  read(path)
    .replace(/^\s*\/\/.*$/gm, "")
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "");

/** The keys of a file's DRAWINGS table. */
const drawn = (file: string) =>
  [...read(`${ICONS}/${file}`).matchAll(/^ {2}([A-Za-z_]+): \($/gm)].map(
    (m) => m[1],
  );

const css = read("src/app/globals.css");
const drawings = readdirSync(ICONS)
  .filter((file) => file.endsWith(".tsx"))
  .map((file) => read(`${ICONS}/${file}`))
  .join("\n");

describe("every place that shows an icon has a drawing for it", () => {
  it("each service a visitor can search for, and 'all of them'", () => {
    const have = drawn("service-icons.tsx");
    // CAMERA_SHOP joins the rails only while Chợ F is on; it is drawn too.
    for (const role of ["ALL", ...DISCOVERABLE_ROLES, "CAMERA_SHOP"]) {
      assert.ok(have.includes(role), `no service icon for ${role}`);
    }
  });

  it("a role without a drawing falls back to 'all', never to nothing", () => {
    assert.match(
      code(`${ICONS}/service-icons.tsx`),
      /\(role && DRAWINGS\[role\]\) \?\? DRAWINGS\.ALL/,
    );
  });

  it("each style on the home page", () => {
    const have = drawn("style-icons.tsx");
    const home = read("src/services/home.ts");
    const list = home.slice(home.indexOf("HOME_STYLES: ProfileCategory[] = ["));
    const styles = [
      ...list.slice(0, list.indexOf("];")).matchAll(/"([A-Z_]+)"/g),
    ].map((m) => m[1]);
    assert.ok(styles.length >= 6, "the home page's styles were not found");
    for (const style of styles) {
      assert.ok(have.includes(style), `no style icon for ${style}`);
    }
  });

  it("a style icon is only ever drawn for a real category", () => {
    const categories = Object.values(ProfileCategory) as string[];
    for (const style of drawn("style-icons.tsx")) {
      assert.ok(categories.includes(style), `${style} is not a category`);
    }
  });

  it("each tab of the phone's bar", () => {
    assert.deepEqual(drawn("nav-motion-icons.tsx"), [
      "explore",
      "search",
      "saved",
      "messages",
      "account",
    ]);
  });
});

describe("a motion named by a drawing exists", () => {
  const motions = [
    ...new Set([...drawings.matchAll(/\bi-a i-([a-z]+)/g)].map((m) => m[1])),
  ];

  it("finds the motions", () => {
    assert.ok(motions.length >= 20, `only ${motions.length} motions found`);
  });

  it("plays for the chosen tab, under a mouse, and has its keyframes", () => {
    for (const motion of motions) {
      const name = `animation-name: fg-ico-${motion};`;
      assert.ok(
        css.includes(`.fg-icon-on .i-${motion} {\n    ${name}`),
        `no .fg-icon-on rule for i-${motion}`,
      );
      assert.ok(
        css.includes(`.fg-icon-hover:hover .i-${motion} {\n      ${name}`),
        `no hover rule for i-${motion}`,
      );
      assert.ok(
        css.includes(`@keyframes fg-ico-${motion} {`),
        `no keyframes for i-${motion}`,
      );
    }
  });

  it("every part class a drawing uses has a rule", () => {
    const used = new Set(
      [...drawings.matchAll(/className="([^"]+)"/g)]
        .flatMap((m) => m[1].split(/\s+/))
        .filter((name) => /^i-[a-z0-9]+$/.test(name)),
    );
    assert.ok(used.size > 25);
    for (const name of used) {
      assert.match(
        css,
        new RegExp(`\\.i-${name.slice(2)}[ ,{]`),
        `${name} is used by a drawing and styled nowhere`,
      );
    }
  });
});

describe("how the motion behaves", () => {
  it("plays once, so the reduced-motion rule leaves the still icon", () => {
    assert.match(
      css,
      /\.fg-icon \.i-a \{\s*animation-duration: 2\.4s;\s*animation-timing-function: ease-in-out;\s*animation-iteration-count: 1;/,
    );
  });

  it("moves under a mouse only where there is one", () => {
    const hover = css.indexOf(".fg-icon-hover:hover");
    const media = css.lastIndexOf("@media (hover: hover)", hover);
    assert.ok(
      media > 0 && hover - media < 80,
      "the hover rules lost their @media",
    );
  });

  it("sits in the components layer, so a size or opacity class still wins", () => {
    const layer = css.lastIndexOf(
      "@layer components {",
      css.indexOf(".fg-icon {"),
    );
    assert.ok(layer > 0);
    assert.equal(
      css.slice(layer, css.indexOf(".fg-icon {")).includes("\n}\n"),
      false,
      "the layer closed before the icon rules",
    );
  });

  it("is decorative: the label beside it says what it is", () => {
    const icon = code(`${ICONS}/motion-icon.tsx`);
    assert.match(icon, /aria-hidden="true"/);
    assert.match(icon, /focusable="false"/);
    assert.match(icon, /viewBox="0 0 48 48"/);
  });

  it("needs no script: the drawings are not client components", () => {
    assert.doesNotMatch(drawings, /^"use client"/m);
  });
});

describe("where the motion icons are", () => {
  it("the role rails of Tìm kiếm F and Bản đồ F: icon over name, a line under the chosen one", () => {
    const rail = code("src/components/browse/chip-rail.tsx");
    assert.match(rail, /const tabs = items\.some\(\(item\) => item\.icon\);/);
    assert.match(rail, /on\s*\?\s*"fg-icon-on text-text-primary"/);
    assert.match(rail, /fg-icon-hover/);
    assert.match(rail, /aria-pressed=\{on\}/);
    for (const path of [
      "src/components/browse/role-rail.tsx",
      "src/components/fmap/fmap-filter-bar.tsx",
    ]) {
      const source = code(path);
      assert.match(
        source,
        /<ServiceIcon role=\{[^}]+\} className=\{RAIL_ICON\}/,
        path,
      );
    }
  });

  it("the home page's service tabs and service picker, so a service has one icon", () => {
    const tabs = code("src/components/home/home-search.tsx");
    const picker = code("src/components/home/search-pickers.tsx");
    assert.match(tabs, /<ServiceIcon\s+role=\{r\}/);
    assert.match(tabs, /active\s*\?\s*"fg-icon-on text-text-primary"/);
    assert.match(picker, /<ServiceIcon\s+role=\{item\.value\}/);
    assert.doesNotMatch(tabs + picker, /ROLE_ICONS/);
  });

  it("the home page's style tiles, beside the style's name", () => {
    const grid = code("src/components/home/style-grid.tsx");
    assert.match(grid, /<StyleIcon\s+category=\{tile\.category\}/);
    assert.match(grid, /fg-icon-hover/);
  });

  it("an icon on the page colour mixes its tint into the page colour", () => {
    // Left at the default the tint is mixed into the card colour and shows
    // as a pale square on a page of another colour.
    assert.match(
      code("src/components/browse/chip-rail.tsx"),
      /RAIL_ICON = "size-8 \[--fg-icon-bg:var\(--bg-page\)\]"/,
    );
  });
});

// Owner, 04/12/2026, after the phone's bar and the rails: "thêm cho tôi những
// icon này trên UI của máy tính nữa". The canvas says what each set is for:
// the navigation, the account menu and the buttons that save and share; the
// style filter.
describe("the motion icons on a computer", () => {
  const nav = code("src/components/layout/web-nav.tsx");

  it("the eleven canvas icons left over are drawn, the five the menu needed, the six the dashboard needed", () => {
    assert.deepEqual(drawn("feature-icons.tsx"), [
      "bell",
      "calendar",
      "booking",
      "place",
      "map",
      "review",
      "verified",
      "share",
      "heart",
      "filter",
      "settings",
      "about",
      "help",
      "globe",
      "card",
      "board",
      "home",
      "jobs",
      "admin",
      "requests",
      "add",
      "orders",
    ]);
  });

  it("every tab of the header has an icon, over its name", () => {
    const links = nav.slice(
      nav.indexOf("const NAV_LINKS = ["),
      nav.indexOf("const TAB_ICONS"),
    );
    const hrefs = [...links.matchAll(/href: "([^"]+)"/g)].map((m) => m[1]);
    assert.ok(hrefs.length >= 6, "the header's links were not found");
    for (const href of hrefs) {
      assert.ok(
        nav.includes(`"${href}": (c) => <`),
        `the ${href} tab has no icon`,
      );
    }
    // Over the name, so the row is no wider than it was: beside the name it
    // ran off a 1180-1440px screen.
    assert.match(nav, /fg-icon-hover flex flex-col items-center gap-0\.5/);
    assert.match(nav, /isActive \? cn\("fg-icon-on", ROW_LINK_ACTIVE\)/);
    assert.match(nav, /TAB_ICONS\[link\.href\]\?\.\(/);
  });

  it("a menu row with an icon has a motion icon, none a library's", () => {
    const menu = nav.slice(
      nav.indexOf("function AccountMenu"),
      nav.indexOf("function MobileNavSheet"),
    );
    const icons = menu.match(/className=\{MENU_ICON\}/g) ?? [];
    assert.ok(icons.length >= 10, `only ${icons.length} menu icons`);
    // What is left from the library there: the hamburger, the camera of the
    // invitation row, the tick and the sun or moon of the second menu.
    const library = [...menu.matchAll(/<([A-Z][A-Za-z]+) aria-hidden/g)]
      .map((m) => m[1])
      .filter((name) => !["Menu", "Check", "Sun", "Moon"].includes(name));
    assert.deepEqual(library, []);
    assert.match(
      nav,
      /const MENU_ROW =\s*"fg-icon-hover [^"]*\[--fg-icon-bg:var\(--surface-raised\)\]/,
      "A row's icon is tinted for the menu's colour and plays under a mouse.",
    );
  });

  it("the messages button and the bell", () => {
    assert.match(nav, /<NavMotionIcon\s+name="messages"\s+className="size-6/);
    assert.match(
      code("src/components/layout/notification-bell.tsx"),
      /<FeatureIcon\s+name="bell"\s+className="size-6/,
    );
    // The bell's own dot is left off: the real count sits there.
    const bell = read(`${ICONS}/feature-icons.tsx`);
    const drawing = bell.slice(
      bell.indexOf("  bell: ("),
      bell.indexOf("  calendar: ("),
    );
    assert.doesNotMatch(drawing, /i-blink/);
  });

  it("the style filter: every row of a list has an icon, or none has", () => {
    const filter = code("src/components/browse/filter-sidebar.tsx");
    assert.match(filter, /list\.some\(hasStyleIcon\) \? \(/);
    // A style not drawn yet shows the icon of the service it belongs to.
    assert.match(filter, /hasStyleIcon\(category\) \? \(\s*<StyleIcon/);
    assert.match(
      filter,
      /<ServiceIcon\s+role=\{\s*STYLE_ROLES\.find\(\(role\) =>\s*CATEGORIES_BY_ROLE\[role\]\?\.includes\(category\),\s*\) \?\? null\s*\}/,
    );
    assert.equal(
      (
        filter.match(
          /label=\{styleRow\(category, count, group\.categories\)\}/g,
        ) ?? []
      ).length,
      2,
      "the column and the sheet both draw a style's row the same way",
    );
  });

  it("a photographer's and a videographer's whole list is drawn", () => {
    const have = drawn("style-icons.tsx");
    const constants = read("src/lib/constants/index.ts");
    for (const role of ["PHOTOGRAPHER", "VIDEOGRAPHER"]) {
      const from = constants.indexOf(
        `  ${role}: [`,
        constants.indexOf("CATEGORIES_BY_ROLE"),
      );
      const list = constants.slice(from, constants.indexOf("]", from));
      const styles = [...list.matchAll(/"([A-Z_]+)"/g)].map((m) => m[1]);
      assert.ok(styles.length >= 7, `${role}'s styles were not found`);
      for (const style of styles) {
        assert.ok(have.includes(style), `no style icon for ${style}`);
      }
    }
  });

  it("the filter's heading, the map's filter button, the home page's three promises", () => {
    assert.match(
      code("src/app/(public)/browse/page.tsx"),
      /<FeatureIcon\s+name="filter"/,
    );
    assert.match(
      code("src/components/fmap/fmap-filter-bar.tsx"),
      /<FeatureIcon\s+name="filter"/,
    );
    const home = code("src/app/(public)/page.tsx");
    for (const icon of ["verified", "review", "booking"]) {
      assert.ok(home.includes(`["${icon}", t("hero.point`), icon);
    }
  });

  it("a profile's buttons: an outline until followed or saved, then filled", () => {
    const actions = code("src/components/profile/profile-actions.tsx");
    assert.match(actions, /<NavMotionIcon\s+name="saved"/);
    assert.match(actions, /<FeatureIcon\s+name="share"/);
    assert.match(actions, /<FeatureIcon\s+name="heart"/);
    assert.match(actions, /!isSaved && "\[--fg-icon-accent:transparent\]"/);
    assert.match(actions, /!isFollowing && "\[--fg-icon-accent:transparent\]"/);
    // It pops as the save is made, not each time the page opens.
    assert.match(actions, /isSaved && savePopped && "fg-icon-on"/);
  });
});

// Owner, 04/12/2026 ("oke approve hết", to "mở rộng sang bảng điều khiển,
// trang bảng giá và cài đặt vai trò?"): the last three places that still drew
// a library's icons for the same things the rest of the site draws its own.
describe("the motion icons in the dashboard, on the pricing page and in role settings", () => {
  const icons = code("src/components/layout/nav-icons.tsx");
  const sidebar = code("src/components/layout/dashboard-sidebar.tsx");

  it("every item of the dashboard's menu has a drawing of the site's own", () => {
    const model = code("src/lib/dashboard-nav.ts");
    const names = [
      ...model
        .slice(model.indexOf("export type NavIcon ="))
        .split(";")[0]
        .matchAll(/"([a-zA-Z]+)"/g),
    ].map((m) => m[1]);
    assert.ok(names.length >= 17, `only ${names.length} menu icons found`);
    for (const name of names) {
      assert.match(
        icons,
        new RegExp(
          `\\b${name}: \\(c\\) => <(FeatureIcon|NavMotionIcon|ServiceIcon) `,
        ),
        name,
      );
    }
    assert.doesNotMatch(icons, /lucide-react/);
    assert.doesNotMatch(icons, /"use client"/);
  });

  it("a place has one icon wherever it is offered", () => {
    // The dashboard's rows against the header's menu and the phone's bar.
    assert.match(icons, /messages: \(c\) => <NavMotionIcon name="messages"/);
    assert.match(icons, /saved: \(c\) => <NavMotionIcon name="saved"/);
    assert.match(icons, /settings: \(c\) => <FeatureIcon name="settings"/);
    assert.match(icons, /moodboard: \(c\) => <FeatureIcon name="board"/);
    assert.match(icons, /notifications: \(c\) => <FeatureIcon name="bell"/);
    assert.match(icons, /places: \(c\) => <FeatureIcon name="place"/);
    assert.match(icons, /shop: \(c\) => <ServiceIcon role="CAMERA_SHOP"/);
  });

  it("a row's icon moves under the mouse, and once on the page you are on", () => {
    assert.match(sidebar, /"group\/row fg-icon-hover flex min-h-11/);
    assert.match(
      sidebar,
      /"fg-icon-on bg-success-bg text-brand-primary \[--fg-icon-bg:var\(--success-bg\)\]"/,
      "The pale parts are mixed from the row's own green, not the page.",
    );
    assert.match(sidebar, /hover:\[--fg-icon-bg:var\(--bg-sunken\)\]/);
    assert.match(
      sidebar,
      /!active && "opacity-70 group-hover\/row:opacity-100"/,
    );
    // The desktop menu sits on the page, the phone's sheet on a card.
    assert.equal((sidebar.match(/surface="page"/g) ?? []).length, 2);
    assert.equal((sidebar.match(/surface="card"/g) ?? []).length, 1);
  });

  it("'Tiện ích khác' lists the same drawings", () => {
    const more = code("src/app/(dashboard)/dashboard/more/page.tsx");
    assert.match(more, /<DashboardNavIcon\s+icon=\{item\.icon\}/);
    assert.match(more, /fg-icon-hover flex min-h-14/);
    // ChevronRight, the row's arrow, is a utility and stays a line icon.
    assert.doesNotMatch(more, /NAV_ICON_COMPONENTS/);
  });

  it("the pricing page shows each group by its service's icon", () => {
    const pricing = code("src/app/(public)/pricing/page.tsx");
    assert.match(pricing, /<ServiceIcon role=\{key\} className="size-8" \/>/);
    assert.match(pricing, /\[--fg-icon-bg:var\(--bg-sunken\)\]/);
    assert.match(pricing, /import \{ Plus \} from "lucide-react";/);
    assert.doesNotMatch(pricing, /ROLE_ICONS/);
  });

  it("role settings shows each role by the same icon, the customer and the admin by their own", () => {
    const roles = code(
      "src/app/(dashboard)/dashboard/settings/roles/roles-settings.tsx",
    );
    assert.match(roles, /import \{ Loader2 \} from "lucide-react";/);
    assert.doesNotMatch(roles, /ROLE_ICONS/);
    assert.match(
      roles,
      /if \(role === "CUSTOMER"\)\s+return <NavMotionIcon name="account"/,
    );
    assert.match(
      roles,
      /if \(role === "ADMIN"\) return <FeatureIcon name="admin"/,
    );
    assert.match(roles, /return <ServiceIcon role=\{role\}/);
    assert.equal((roles.match(/<RoleIcon role=/g) ?? []).length, 3);
  });
});
