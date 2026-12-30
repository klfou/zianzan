import assert from "node:assert/strict";
import test from "node:test";
import {
  assertGroupFollows,
  assertLosslessWebpParts,
  assertProjectVoiceLines,
  catalog,
  loadDist,
} from "./helpers/puzzle-test-utils.mjs";

const model = catalog.find((v) => v.id === "tractor-square-baler");

test("number 108 is in farm and preserves the four approved square-baler pieces", () => {
  assert.ok(catalog.length >= 108);
  assert.equal(new Set(catalog.map((v) => v.id)).size, catalog.length);
  assert.equal(model.number, 108);
  assertGroupFollows("farm", "grape-harvester", "tractor-square-baler");
  assert.deepEqual(
    model.parts.map((p) => p.name),
    ["拖拉机", "打捆机机身", "捡拾器", "方草捆"]
  );
  assert.deepEqual(model.layers, ["squareBalePickup", "squareBaleBody", "squareBaleTractor", "squareBaleHay"]);
  assert.equal(model.uniformTargets, true);
  assert.equal(model.grounded, true);
  assert.equal(model.foreground.part, "squareBaleBody");
  assert.equal(model.foreground.withPart, "squareBaleHay");
  assert.deepEqual(model.foregroundTargets.squareBaleHay, ["squareBaleBody"]);
  assert.deepEqual(model.foregroundTargets.squareBaleBody, [
    "squareBaleTractor",
    "squareBalePickup",
    "squareBaleHay",
  ]);
  assert.equal(loadDist("puzzle/tractor-square-baler.webp").subarray(8, 12).toString(), "WEBP");
  assertLosslessWebpParts(model);
});

test("vehicle and all four pieces link to project-generated PCM voice lines", () => {
  assertProjectVoiceLines(model);
});
