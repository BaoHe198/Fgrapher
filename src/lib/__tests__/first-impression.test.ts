import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

// What a first-time visitor and a search engine learn from a page before
// anything else. Both were found wanting in the experience review of
// 30/11/2026 (reports/, not in git): the home page said nothing about what
// Fgrapher is, and every canonical address went out without a domain.

const read = (file: string) =>
  fs.readFileSync(path.join(process.cwd(), file), "utf8");

describe("trang chủ nói Fgrapher là gì", () => {
  const home = read("src/app/(public)/page.tsx");

  it("câu tiêu đề hiện cho người nhìn, không chỉ cho trình đọc màn hình", () => {
    assert.doesNotMatch(
      home,
      /<h1 className="sr-only">/,
      "Tiêu đề trang chủ lại bị ẩn: người mới vào chỉ thấy biểu tượng và ô tìm kiếm.",
    );
    assert.match(home, /<h1 className="[^"]*text-display-md[^"]*">/);
    assert.match(home, /\{t\("hero\.title"\)\}/);
  });

  it("điều tạo niềm tin nằm ngay dưới tiêu đề: ba ý trên màn hình rộng, một dòng trên điện thoại", () => {
    for (const key of [
      "pointVerified",
      "pointReviews",
      "pointFree",
      "trustLine",
    ]) {
      assert.match(home, new RegExp(`t\\("hero\\.${key}"\\)`));
    }
  });
});

describe("địa chỉ chuẩn của trang có đủ tên miền", () => {
  it("layout gốc đặt metadataBase từ địa chỉ của chính trang web", () => {
    const layout = read("src/app/layout.tsx");
    assert.match(
      layout,
      /metadataBase: new URL\(appUrl\("\/"\)\)/,
      'Thiếu metadataBase thì `alternates: { canonical: "/browse" }` ra ngoài ' +
        "nguyên dạng đường dẫn, và công cụ tìm kiếm bỏ qua nó.",
    );
  });
});
