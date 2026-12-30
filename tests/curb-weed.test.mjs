import assert from "node:assert/strict";
import test from "node:test";
import {
  assertGroupFollows,
  assertLosslessWebpParts,
  assertProjectVoiceLines,
  catalog,
  loadDist,
} from "./helpers/puzzle-test-utils.mjs";

const model = catalog.find((v) => v.id === "curb-weed-brush");

test("number 105 is in sanitation with each axle attached to its body and the arm and brush separate", () => {
  assert.ok(catalog.length >= 105);
  assert.equal(new Set(catalog.map((v) => v.id)).size, catalog.length);
  assert.equal(model.number, 105);
  assertGroupFollows("sanitation", "rear-food-bin-collector", "curb-weed-brush");
  assert.deepEqual(
    model.parts.map((p) => p.name),
    ["车头", "后车身", "调节臂", "除草盘刷"]
  );
  assert.deepEqual(model.layers, ["curbWeedRear", "curbWeedFront", "curbWeedBrush", "curbWeedArm"]);
  assert.equal(model.uniformTargets, true);
  assert.deepEqual(model.foregroundTargets.curbWeedBrush, ["curbWeedArm"]);
  assert.deepEqual(model.foregroundTargets.curbWeedArm, ["curbWeedFront", "curbWeedBrush"]);
  assert.equal(loadDist("puzzle/curb-weed-brush.webp").subarray(8, 12).toString(), "WEBP");
  assertLosslessWebpParts(model);
});

test("vehicle and all four pieces link to project-generated PCM voice lines", () => {
  assertProjectVoiceLines(model);
});
