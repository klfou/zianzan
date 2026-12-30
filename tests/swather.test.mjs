import assert from "node:assert/strict";
import test from "node:test";
import {
  assertCacheVersionSynced,
  assertGroupFollows,
  assertLosslessWebpParts,
  assertProjectVoiceLines,
  catalog,
} from "./helpers/puzzle-test-utils.mjs";

const model = catalog.find((v) => v.id === "self-propelled-swather");

test("the farm garage lists the cotton picker before the swather", () => {
  assert.equal(model.number, 111);
  assert.equal(new Set(catalog.map((v) => v.id)).size, catalog.length);
  assertGroupFollows("farm", "cotton-picker", "self-propelled-swather");
  assertCacheVersionSynced();
});

test("the three complete assemblies share the same unscaled registration in the workshop", () => {
  assert.deepEqual(
    model.parts.map((p) => p.name),
    ["车头", "后车身", "割台"]
  );
  assert.deepEqual(model.layers, ["swatherBody", "swatherCab", "swatherHead"]);
  assert.equal(model.grounded, true);
  assertLosslessWebpParts(model, { checkExactDims: true });
});

test("the cutting head and cab hints remain visible when fitted in either order without changing the hint tone", () => {
  assert.equal(model.uniformTargets, true);
  assert.deepEqual(model.foregroundTargets.swatherHead, ["swatherCab"]);
  assert.ok(model.foregroundTargets.swatherCab.includes("swatherHead"));
});

test("the machine and every piece has its fixed 24 kHz project narration", () => {
  assertProjectVoiceLines(model);
});
