import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

// Two habits of a computer screen taken from Airbnb (owner, 04/12/2026):
// an artist's card opens in a new tab, and the page keeps 48px clear at each
// side once the window is wide. Both are easy to lose one file at a time, so
// they are held here from the source.

const code = (path: string) =>
  readFileSync(path, "utf8")
    .replace(/^\s*\/\/.*$/gm, "")
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "");

describe("an artist's card opens in a new tab on a computer", () => {
  const link = code("src/components/cards/profile-card-link.tsx");
  const hook = code("src/hooks/use-is-computer.ts");

  it("a computer is a wide window driven by a mouse, and never the server", () => {
    assert.match(
      hook,
      /"\(min-width: 768px\) and \(hover: hover\) and \(pointer: fine\)"/,
    );
    // The first HTML is the phone's: no hydration mismatch, no flash.
    assert.match(hook, /\(\) => false,\s*\);/);
  });

  it("only then does the link carry a target, and it says so aloud", () => {
    assert.match(link, /const newTab = useIsComputer\(\);/);
    assert.match(
      link,
      /newTab \? \{ target: "_blank", rel: "noopener" \} : null/,
    );
    assert.match(link, /href=\{`\/profile\/\$\{username\}`\}/);
    // A card with its own name gets the note in the name; one without, as
    // hidden text.
    assert.match(link, /t\("labelNewTab", \{ label \}\)/);
    assert.match(link, /<span className="sr-only">\{t\("newTab"\)\}<\/span>/);
    for (const locale of ["vi", "en"]) {
      const messages = JSON.parse(
        readFileSync(`src/messages/${locale}.json`, "utf8"),
      ) as { sharedComponents: { profileCardLink?: Record<string, string> } };
      const keys = messages.sharedComponents.profileCardLink;
      assert.ok(keys?.newTab, `${locale}: newTab`);
      assert.match(keys?.labelNewTab ?? "", /\{label\}/);
    }
  });

  it("every artist card, and the map's, is that link", () => {
    for (const path of [
      "src/components/cards/artist-card.tsx",
      "src/components/browse/browse-artist-card.tsx",
      "src/components/home/artist-row.tsx",
      "src/components/fmap/fmap-provider-preview.tsx",
    ]) {
      const source = code(path);
      assert.match(source, /<ProfileCardLink\s+username=\{/, path);
      // No card builds the address itself any more.
      assert.doesNotMatch(source, /href=\{`\/profile\/\$\{[a-z.]+\}`\}/, path);
    }
  });

  it("the shutter does not play over a page that is staying", () => {
    const shutter = code("src/components/ui/shutter-transition.tsx");
    assert.match(
      shutter,
      /if \(link\.target && link\.target !== "_self"\) return;/,
    );
  });
});

describe("the page's margin on a wide screen", () => {
  const files = execSync('git ls-files "src/**/*.tsx"', { encoding: "utf8" })
    .split("\n")
    .filter(Boolean);
  // Flows with a top bar of their own, and the admin's shell.
  const OWN_FRAME =
    /booking-wizard|request-wizard|\(admin\)|review-page-content/;
  const PAGE_BOX = /max-w-\[1440px\]|max-w-7xl|max-w-\[1280px\]/;
  const GUTTER = /(^|[\s"`])((sm|md|lg):)?px-8(?=[\s"`])/;

  it("every page box that had 32px has 48px from 1280px up", () => {
    const missed: string[] = [];
    let boxes = 0;
    for (const file of files) {
      if (OWN_FRAME.test(file)) continue;
      readFileSync(file, "utf8")
        .split("\n")
        .forEach((line, index) => {
          if (!PAGE_BOX.test(line) || !GUTTER.test(line)) return;
          boxes += 1;
          if (!/xl:px-12/.test(line)) missed.push(`${file}:${index + 1}`);
        });
    }
    assert.ok(boxes >= 30, `only ${boxes} page boxes found`);
    assert.deepEqual(missed, []);
  });

  it("the header and the footer keep the same margin as the page", () => {
    assert.match(
      code("src/components/layout/web-nav.tsx"),
      /max-w-\[1440px\] items-center gap-4 px-6 md:flex lg:px-8 xl:px-12/,
    );
    assert.match(
      code("src/components/layout/footer.tsx"),
      /max-w-\[1440px\] px-8 [^"]*xl:px-12/,
    );
  });

  it("a row that runs to the screen's edge runs the new distance", () => {
    assert.match(
      code("src/components/home/artist-row.tsx"),
      /xl:-mx-12 xl:scroll-px-12 xl:px-12/,
    );
    assert.match(
      code("src/components/shop/shop-quick-bar.tsx"),
      /xl:-mx-12[^"]*xl:px-12|xl:px-12[^"]*xl:-mx-12/,
    );
  });
});

// Found while measuring the new margin: on a 1280px laptop the search page's
// tools row was 32px shorter, and the third view, "Album dự án", slid under
// the keyword box (it already did below 1330px). The box is now the part
// that gives.
describe("the search page's tools row when it is short of room", () => {
  const page = code("src/app/(public)/browse/page.tsx");

  it("the keyword box narrows before the views do", () => {
    // Between 112px and 256px, taking what is left.
    assert.match(
      page,
      /<SearchInput\s+className="max-w-64 min-w-28 flex-1 max-lg:hidden"/,
    );
    // The tools take the room the views leave, kept to the right, and never
    // go below their own narrowest: the row cannot push the page sideways.
    assert.match(
      page,
      /<div className="flex min-w-min flex-1 items-center justify-end gap-2">/,
    );
    // The sort box and the map button keep their size.
    assert.match(page, /<div className="w-52 shrink-0 max-md:hidden">/);
  });
});
