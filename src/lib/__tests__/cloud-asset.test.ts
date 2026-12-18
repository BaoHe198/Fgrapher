import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import {
  cloudAssetFromUrl,
  cloudAssetOf,
  isOwnUpload,
  ownCloudAssets,
} from "@/lib/media/cloud-asset";

const USER = "cm1user";
const ID = `fgrapher/portfolio/${USER}/fg-1765000000000-0f8fad5b-d9cb-469f-a165-70867728950e`;

describe("naming the file behind a stored address", () => {
  it("reads a plain delivery URL", () => {
    assert.deepEqual(
      cloudAssetFromUrl(
        `https://res.cloudinary.com/demo/image/upload/v1765000000/${ID}.jpg`,
      ),
      { publicId: ID, resourceType: "image" },
    );
  });

  it("skips transformations and keeps the resource type", () => {
    assert.deepEqual(
      cloudAssetFromUrl(
        `https://res.cloudinary.com/demo/video/upload/c_fill,w_400/q_auto/v12/${ID}.mp4?x=1`,
      ),
      { publicId: ID, resourceType: "video" },
    );
  });

  it("ignores what is not ours", () => {
    for (const url of [
      "https://lh3.googleusercontent.com/a/photo.jpg",
      "https://res.cloudinary.com/demo/image/upload/v1/samples/people/boy.jpg",
      // Identity documents: authenticated delivery, their own purge.
      `https://res.cloudinary.com/demo/image/authenticated/s--x--/v1/fgrapher-kyc/${USER}/id.jpg`,
      "https://images.unsplash.com/photo-1",
    ]) {
      assert.equal(cloudAssetFromUrl(url), null, url);
    }
  });

  it("prefers the stored public ID, typed by the row", () => {
    assert.deepEqual(cloudAssetOf({ publicId: ID, type: "VIDEO" }), {
      publicId: ID,
      resourceType: "video",
    });
    assert.equal(cloudAssetOf({ url: null }), null);
  });
});

describe("whose file it is", () => {
  it("is the user's only inside their own upload folder", () => {
    assert.equal(isOwnUpload(ID, USER), true);
    assert.equal(isOwnUpload(ID, "someone-else"), false);
    assert.equal(isOwnUpload(`fgrapher-kyc/${USER}/x`, USER), false);
    assert.equal(isOwnUpload(`samples/${USER}/x/y`, USER), false);
  });

  it("collects each of the user's files once and nobody else's", () => {
    const assets = ownCloudAssets(
      [
        { publicId: ID, url: null },
        { url: `https://res.cloudinary.com/demo/image/upload/v1/${ID}.jpg` },
        { publicId: `fgrapher/chat/other/fg-1-x` },
        { url: "https://lh3.googleusercontent.com/a/photo.jpg" },
      ],
      USER,
    );
    assert.deepEqual(assets, [{ publicId: ID, resourceType: "image" }]);
  });
});

describe("where files are queued", () => {
  it("queues them with the profile delete when an admin changes a role", () => {
    // Users can no longer remove a provider role themselves (18/12/2026);
    // the only path that deletes a profile is changeProviderRole.
    const source = readFileSync("src/services/role-change-requests.ts", "utf8");
    const transaction = source.slice(source.indexOf("$transaction(async"));
    assert.ok(
      source.indexOf("profileMediaAssets(") <
        source.indexOf("$transaction(async"),
    );
    assert.match(
      transaction,
      /profile\.deleteMany[\s\S]*queueCloudDeletion\(oldProfileFiles, tx\)/,
    );
  });

  it("hands them to the upload clean-up rather than calling Cloudinary", () => {
    const cleanup = readFileSync("src/services/media-cleanup.ts", "utf8");
    assert.match(cleanup, /client\.pendingCloudUpload\.createMany\(/);
    assert.match(cleanup, /skipDuplicates: true/);
    assert.doesNotMatch(cleanup, /deleteCloudinaryAsset|uploader\.destroy/);
  });
});
