import assert from "node:assert/strict";
import test from "node:test";
import {
  assertGroupFollows,
  assertLosslessWebpParts,
  assertProjectVoiceLines,
  catalog,
  loadDist,
} from "./helpers/puzzle-test-utils.mjs";

const truck = catalog.find(({ id }) => id === "scrap-magnet-truck");

test("the scrap magnet truck is #103 in sanitation, with four independent pieces", () => {
  assert.ok(catalog.length >= 103);
  assert.equal(new Set(catalog.map(({ id }) => id)).size, catalog.length);
  assert.equal(truck.number, 103);
  assertGroupFollows("sanitation", "garden-chipper-truck", "scrap-magnet-truck");
  assert.deepEqual(
    truck.parts.map(({ name }) => name),
    ["车头", "底盘", "液压臂", "电磁吸盘"]
  );
  assert.deepEqual(truck.layers, ["scrapMagnetChassis", "scrapMagnetBoom", "scrapMagnetCab", "scrapMagnetDisc"]);
  assert.deepEqual(truck.foregroundTargets.scrapMagnetDisc, ["scrapMagnetBoom"]);
  assert.equal(truck.uniformTargets, true);
  assert.equal(loadDist("puzzle/scrap-magnet-truck.webp").subarray(8, 12).toString(), "WEBP");
  assertLosslessWebpParts(truck);
});

test("each piece and the vehicle have local 24 kHz mono PCM voice lines", () => {
  assertProjectVoiceLines(truck);
});
