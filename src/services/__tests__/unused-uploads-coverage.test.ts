import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { it } from "node:test";

// The upload clean-up cron deletes a Cloudinary file for good when no row
// points at it. A new table that stores an uploaded photo but is missing
// from that check would lose its photos a week after upload, so every
// model holding a media address must be named in services/unused-uploads.ts.
const MEDIA_FIELD =
  /^\s+(url|publicId|mediaUrl|proofUrl|referenceImages|avatar|avatarPublicId|coverImage|coverImagePublicId)\s/;

// Not uploaded through the shared signature: identity documents have their
// own private upload path and retention cron, an export file is ours, and
// pending_cloud_uploads is the clean-up's own list of files to look at.
const NOT_FROM_SHARED_UPLOADS = new Set([
  "user_roles",
  "data_requests",
  "pending_cloud_uploads",
]);

it("checks every table that stores an uploaded file before deleting one", () => {
  const schema = readFileSync(
    join(process.cwd(), "prisma/schema.prisma"),
    "utf8",
  );
  const cleanup = readFileSync(
    join(process.cwd(), "src/services/unused-uploads.ts"),
    "utf8",
  );

  const tables = new Set<string>();
  for (const block of schema.split(/\nmodel /).slice(1)) {
    const body = block.slice(0, block.indexOf("\n}"));
    if (!body.split("\n").some((line) => MEDIA_FIELD.test(line))) continue;
    const table = /@@map\("([^"]+)"\)/.exec(body)?.[1];
    assert.ok(table, `model ${block.split(/\s/)[0]} has no @@map`);
    if (!NOT_FROM_SHARED_UPLOADS.has(table)) tables.add(table);
  }

  assert.ok(tables.size >= 9, "expected the known media tables");
  for (const table of tables) {
    assert.ok(
      cleanup.includes(`FROM "${table}"`),
      `${table} stores media but the clean-up does not check it`,
    );
  }
});
