import assert from "node:assert/strict";
import test from "node:test";
import {
  assertGroupFollows,
  assertLosslessWebpParts,
  assertProjectVoiceLines,
  catalog,
  loadDist,
} from "./helpers/puzzle-test-utils.mjs";

const model = catalog.find((v) => v.id === "grape-harvester");

test("number 107 is in farm and preserves the four approved arch-harvester pieces", () => {
  assert.ok(catalog.length >= 107);
  assert.equal(new Set(catalog.map((v) => v.id)).size, catalog.length);
  assert.equal(model.number, 107);
  assertGroupFollows("farm", "ring-roller-tractor", "grape-harvester");
  assert.deepEqual(
    model.parts.map((p) => p.name),
    ["驾驶室", "跨行底盘", "集果箱", "采收组件"]
  );
  assert.deepEqual(model.layers, ["grapeHarvestPick", "grapeHarvestFrame", "grapeHarvestCab", "grapeHarvestBin"]);
  assert.equal(model.uniformTargets, true);
  assert.deepEqual(model.foregroundTargets.grapeHarvestPick, ["grapeHarvestFrame"]);
  assert.deepEqual(model.foregroundTargets.grapeHarvestFrame, [
    "grapeHarvestCab",
    "grapeHarvestBin",
    "grapeHarvestPick",
  ]);
  assert.equal(loadDist("puzzle/grape-harvester.webp").subarray(8, 12).toString(), "WEBP");
  assertLosslessWebpParts(model);
});

test("vehicle and all four pieces link to project-generated PCM voice lines", () => {
  assertProjectVoiceLines(model);
});
