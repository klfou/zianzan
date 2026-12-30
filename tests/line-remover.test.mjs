import assert from "node:assert/strict";
import test from "node:test";
import {
  assertGroupFollows,
  assertLosslessWebpParts,
  assertProjectVoiceLines,
  catalog,
  loadDist,
} from "./helpers/puzzle-test-utils.mjs";

const model = catalog.find((v) => v.id === "waterjet-line-remover");

test("number 106 is in sanitation with front axle attached to the cab and a separate paint-removal unit", () => {
  assert.ok(catalog.length >= 106);
  assert.equal(new Set(catalog.map((v) => v.id)).size, catalog.length);
  assert.equal(model.number, 106);
  assertGroupFollows("sanitation", "curb-weed-brush", "waterjet-line-remover");
  assert.deepEqual(
    model.parts.map((p) => p.name),
    ["车头", "后底盘", "水箱与回收舱", "清线装置"]
  );
  assert.deepEqual(model.layers, ["lineEraseRear", "lineEraseTank", "lineEraseFront", "lineEraseHead"]);
  assert.equal(model.uniformTargets, true);
  assert.deepEqual(model.foregroundTargets.lineEraseHead, ["lineEraseFront"]);
  assert.deepEqual(model.foregroundTargets.lineEraseFront, ["lineEraseRear", "lineEraseTank", "lineEraseHead"]);
  assert.equal(loadDist("puzzle/waterjet-line-remover.webp").subarray(8, 12).toString(), "WEBP");
  assertLosslessWebpParts(model);
});

test("vehicle and all four pieces link to project-generated PCM voice lines", () => {
  assertProjectVoiceLines(model);
});
