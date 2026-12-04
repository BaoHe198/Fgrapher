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
