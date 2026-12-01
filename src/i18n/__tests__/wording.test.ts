import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

// One name for one thing. The experience review of 30/11/2026 found the same
// account type called "nghệ sĩ", "nhà cung cấp", "nhà sáng tạo" and
// "provider", and a few English terms a customer would not know. The rule
// since then:
//
// - "nghệ sĩ": to a customer, the person or studio they are looking for
//   (Tìm kiếm F, Bản đồ F, a profile);
// - "nhà cung cấp": the kind of account, wherever the text is about signing
//   up, pricing, settings, administration or terms.
//
// Nothing else names it.

const ROOT = process.cwd();
type Tree = { [key: string]: string | Tree };

function strings(file: string): [string, string][] {
  const rows: [string, string][] = [];
  const walk = (node: Tree, prefix: string) => {
    for (const [key, value] of Object.entries(node)) {
      const at = prefix ? `${prefix}.${key}` : key;
      if (typeof value === "string") rows.push([at, value]);
      else walk(value, at);
    }
  };
  walk(JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8")) as Tree, "");
  return rows;
}

// What a reader sees: an ICU placeholder such as {providerName} is not text.
const visible = (value: string) => value.replace(/\{[^{}]*\}/g, " ");

const vi = strings("src/messages/vi.json");
const en = strings("src/messages/en.json");

function offenders(pattern: RegExp, only?: RegExp) {
  return vi
    .filter(([at]) => !only || only.test(at))
    .filter(([, value]) => pattern.test(visible(value)))
    .map(([at, value]) => `${at} = ${value.slice(0, 70)}`);
}

describe("câu chữ tiếng Việt: một tên cho một đối tượng", () => {
  it('không còn chữ "provider" tiếng Anh trong câu tiếng Việt', () => {
    assert.deepEqual(offenders(/\bproviders?\b/i), []);
  });

  it('không dùng "nhà sáng tạo" làm tên thứ ba cho nhà cung cấp', () => {
    assert.deepEqual(offenders(/nhà sáng tạo/i), []);
  });

  it('ở chỗ khách đi tìm người để đặt, người đó là "nghệ sĩ"', () => {
    assert.deepEqual(
      offenders(/nhà cung cấp/i, /^(fmap|publicPages\.browse)\./),
      [],
      'Bản đồ F và Tìm kiếm F nói với khách: dùng "nghệ sĩ". "Nhà cung cấp" ' +
        "là tên loại tài khoản, dành cho đăng ký, bảng giá, cài đặt, quản trị.",
    );
  });

  it('"call sheet" được gọi là "phiếu yêu cầu"', () => {
    assert.deepEqual(offenders(/call sheet/i), []);
  });

  it("không ghi một tên miền mà trang web chưa có", () => {
    assert.deepEqual(
      offenders(/fgrapher\.vn/i),
      [],
      "Trang đang chạy ở fgrapher.vercel.app. Chỗ nào cần hiện địa chỉ thì " +
        "truyền {host} từ appHost(); khi có tên miền riêng, nó tự đổi theo.",
    );
  });
});

describe("danh sách cuộc trò chuyện ghi thời gian bằng chữ của từng ngôn ngữ", () => {
  it("cả hai bảng câu chữ có đủ ba đơn vị", () => {
    for (const [name, rows] of [
      ["vi", vi],
      ["en", en],
    ] as const) {
      const keys = new Set(rows.map(([at]) => at));
      for (const key of ["minutesAgo", "hoursAgo", "daysAgo"]) {
        assert.ok(
          keys.has(`sharedComponents.conversationList.${key}`),
          `${name}.json thiếu sharedComponents.conversationList.${key}`,
        );
      }
    }
    const days = vi.find(
      ([at]) => at === "sharedComponents.conversationList.daysAgo",
    );
    assert.equal(days?.[1], "{count} ngày");
  });

  it('mã không tự ghép "3d", "5h"', () => {
    const source = fs.readFileSync(
      path.join(ROOT, "src/components/messaging/conversation-list.tsx"),
      "utf8",
    );
    assert.doesNotMatch(source, /\$\{(minutes|hours|days)\}[mhd]`/);
  });
});

describe("ô email không gợi ý một địa chỉ tiếng Anh", () => {
  for (const file of [
    "src/app/(auth)/forgot-password/forgot-password-form.tsx",
    "src/app/(auth)/login/login-form.tsx",
    "src/app/(auth)/register/register-form.tsx",
    "src/app/(auth)/verify-email/verify-email-panel.tsx",
  ]) {
    it(`${file} lấy gợi ý từ bảng câu chữ`, () => {
      const source = fs.readFileSync(path.join(ROOT, file), "utf8");
      assert.match(source, /placeholder=\{t\("emailPlaceholder"\)\}/);
      assert.doesNotMatch(source, /you@studio\.com/);
    });
  }
});
