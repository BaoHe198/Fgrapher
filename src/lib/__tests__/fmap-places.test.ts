import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

import {
  HOVER_CARD,
  hoverCardAnchor,
} from "@/components/fmap/hover-card-anchor";
import {
  orderPreviewPhotos,
  PLACE_PREVIEW_PHOTO_LIMIT,
} from "@/lib/places/preview-photos";

// Photo spots on Bản đồ F, 02/12/2026. The owner turned the layer on and
// could not choose a spot; and wanted pointing at one to show its photos.

const read = (file: string) =>
  fs.readFileSync(path.join(process.cwd(), file), "utf8");

describe("chấm địa điểm trên bản đồ bấm được", () => {
  const map = read("src/components/fmap/fmap-map.tsx");
  const body = (name: string) => {
    const start = map.indexOf(`function ${name}(`);
    assert.notEqual(start, -1, `${name} không còn trong fmap-map.tsx`);
    return map.slice(start, map.indexOf("\nfunction ", start + 1));
  };

  for (const name of ["placeMarkerElement", "placeClusterElement"]) {
    it(`${name}: thứ MapLibre định vị là khung bọc, nút nằm bên trong`, () => {
      const source = body(name);
      assert.match(
        source,
        /const wrapper = document\.createElement\("div"\)/,
        "MapLibre đặt vị trí bằng transform ngay trên phần tử được trao cho nó. " +
          "globals.css phóng mọi <button> 4% khi rê chuột; trên phần tử đó phép " +
          "phóng nhân luôn cả vị trí, chấm chạy khỏi con trỏ và cú bấm bị mất.",
      );
      assert.match(source, /wrapper\.appendChild\(button\)/);
      assert.match(source, /return wrapper;/);
      assert.doesNotMatch(source, /return button;/);
    });
  }

  it("mọi Marker của lớp địa điểm nhận phần tử từ hai hàm đó", () => {
    assert.match(map, /element = placeClusterElement\(/);
    assert.match(map, /element = placeMarkerElement\(/);
  });
});

describe("rê chuột vào một địa điểm thì hiện thẻ ảnh", () => {
  const map = read("src/components/fmap/fmap-map.tsx");

  it("chấm báo khi con trỏ vào, ra, và khi được chọn bằng bàn phím", () => {
    for (const event of ["mouseenter", "mouseleave", "focus", "blur"]) {
      assert.match(map, new RegExp(`addEventListener\\("${event}"`));
    }
  });

  it("thẻ không bao giờ chắn giữa con trỏ và một chấm", () => {
    const line = /const PLACE_HOVER_POPUP_CLASS =\s*"([^"]+)"/.exec(map);
    assert.ok(line, "PLACE_HOVER_POPUP_CLASS không còn");
    const classes = line[1].split(" ");
    assert.ok(
      classes.includes("[&_.maplibregl-popup-content]:pointer-events-none!"),
    );
    for (const name of classes.filter((c) => c.startsWith("[&_"))) {
      assert.ok(
        name.endsWith("!"),
        `${name} thiếu dấu "!": tệp CSS của MapLibre nằm ngoài mọi layer nên ` +
          "thắng mọi utility của Tailwind, trừ khi utility là !important.",
      );
    }
  });

  it("điện thoại không có thẻ rê chuột", () => {
    assert.match(map, /\(hover: hover\) and \(pointer: fine\)/);
  });

  it("các chấm không bị dựng lại khi dữ liệu tải lại y như cũ", () => {
    assert.match(map, /\}, \[placesKey\]\);/);
    assert.match(map, /key\.startsWith\("c:"\) \|\| !still\.has\(key\)/);
  });
});

describe("thẻ rê chuột mở về phía còn chỗ", () => {
  const laptop = { width: 966, height: 546 };
  const needed = HOVER_CARD.height + HOVER_CARD.clearance;

  it("đủ chỗ phía trên thì mở lên trên", () => {
    assert.equal(hoverCardAnchor({ x: 480, y: needed + 10 }, laptop), "bottom");
  });

  it("sát mép trên thì mở xuống dưới", () => {
    assert.equal(hoverCardAnchor({ x: 480, y: 60 }, laptop), "top");
  });

  it("trên dưới đều không đủ thì mở sang bên rộng hơn", () => {
    assert.equal(hoverCardAnchor({ x: 200, y: 273 }, laptop), "left");
    assert.equal(hoverCardAnchor({ x: 800, y: 273 }, laptop), "right");
  });

  it("sát mép trái, phải thì bám theo góc, không tràn ngang", () => {
    assert.equal(hoverCardAnchor({ x: 20, y: 60 }, laptop), "top-left");
    assert.equal(hoverCardAnchor({ x: 950, y: 60 }, laptop), "top-right");
    assert.equal(hoverCardAnchor({ x: 20, y: 520 }, laptop), "bottom-left");
    assert.equal(hoverCardAnchor({ x: 950, y: 520 }, laptop), "bottom-right");
  });

  it("ở đâu trên bản đồ laptop thẻ cũng nằm trọn trong khung", () => {
    const { width: w, height: h } = HOVER_CARD;
    const gap = 18;
    for (let x = 0; x <= laptop.width; x += 23) {
      for (let y = 0; y <= laptop.height; y += 19) {
        const anchor = hoverCardAnchor({ x, y }, laptop);
        const top = anchor.startsWith("bottom")
          ? y - gap - h
          : anchor.startsWith("top")
            ? y + gap
            : y - h / 2;
        const left = anchor.endsWith("left")
          ? anchor === "left"
            ? x + gap
            : x
          : anchor.endsWith("right")
            ? anchor === "right"
              ? x - gap - w
              : x - w
            : x - w / 2;
        const where = `chấm ở ${x},${y}, mở "${anchor}"`;
        if (anchor !== "left" && anchor !== "right") {
          assert.ok(top >= 0 && top + h <= laptop.height, where);
        }
        if (anchor === "top" || anchor === "bottom") {
          assert.ok(left >= 0 && left + w <= laptop.width, where);
        }
      }
    }
  });
});

describe("ảnh của một địa điểm: ảnh nào trước, ảnh nào sau", () => {
  const album = (name: string, photos: string[]) => ({
    photos,
    credit: name,
    href: `/profile/${name}/albums/1`,
  });

  it("ảnh bìa của địa điểm đứng đầu, rồi tới ảnh của nhà cung cấp", () => {
    const { photos } = orderPreviewPhotos({
      own: ["cover", "own-2"],
      albums: [album("nam", ["nam-1"])],
    });
    assert.deepEqual(
      photos.map((photo) => photo.url),
      ["cover", "nam-1", "own-2"],
    );
    assert.equal(photos[0].credit, null);
    assert.equal(photos[1].credit, "nam");
    assert.equal(photos[1].href, "/profile/nam/albums/1");
  });

  it("mỗi album một ảnh trước, rồi mới tới ảnh thứ hai của album nào đó", () => {
    const { photos } = orderPreviewPhotos({
      own: [],
      albums: [album("a", ["a-1", "a-2"]), album("b", ["b-1", "b-2"])],
    });
    assert.deepEqual(
      photos.map((photo) => photo.url),
      ["a-1", "b-1", "a-2", "b-2"],
    );
  });

  it("ảnh trùng chỉ hiện một lần, ở chỗ nó xuất hiện trước", () => {
    const { photos, total } = orderPreviewPhotos({
      own: ["same", "own-2"],
      albums: [album("a", ["same", "a-2"])],
    });
    assert.deepEqual(
      photos.map((photo) => photo.url),
      ["same", "a-2", "own-2"],
    );
    assert.equal(total, 3);
  });

  it("không quá số ảnh cho phép, và vẫn báo tổng số", () => {
    const { photos, total } = orderPreviewPhotos({
      own: ["o1", "o2", "o3", "o4", "o5"],
      albums: [album("a", ["a1", "a2"]), album("b", ["b1", "b2"])],
    });
    assert.equal(photos.length, PLACE_PREVIEW_PHOTO_LIMIT);
    assert.equal(total, 9);
  });

  it("địa điểm chưa có ảnh nào thì danh sách rỗng", () => {
    assert.deepEqual(orderPreviewPhotos({ own: [], albums: [] }), {
      photos: [],
      total: 0,
    });
  });
});

describe("ảnh xem nhanh chỉ lấy thứ trang địa điểm đã công khai", () => {
  const service = read("src/services/places.ts");
  const start = service.indexOf("export async function placePreviewPhotos(");
  const fn = service.slice(start, service.indexOf("\n}\n", start));

  it("địa điểm phải công khai, ảnh phải đã duyệt", () => {
    assert.notEqual(start, -1);
    assert.match(fn, /where: \{ id: placeId, \.\.\.PUBLIC_PLACE \}/);
    assert.match(fn, /where: APPROVED_PHOTO/);
    assert.match(fn, /if \(!place\) return null;/);
  });

  it("album phải đang công khai, của nhà cung cấp công chúng được thấy", () => {
    assert.match(fn, /isPublished: true/);
    assert.match(fn, /deletedAt: null/);
    assert.match(fn, /where: APPROVED_ALBUM_IMAGE/);
    assert.match(
      fn,
      /profile: \{ isPublished: true, user: PUBLIC_USER_FILTER \}/,
    );
  });

  it("đường dẫn API trả 404 cho địa điểm không công khai", () => {
    const route = read("src/app/api/places/[id]/photos/route.ts");
    assert.match(route, /status: 404/);
    assert.doesNotMatch(route, /requireAuth/);
  });
});
