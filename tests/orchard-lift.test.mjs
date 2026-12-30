import assert from "node:assert/strict";
import test from "node:test";
import {
  assertCacheVersionSynced,
  assertGroupFollows,
  assertLosslessWebpParts,
  assertProjectVoiceLines,
  catalog,
} from "./helpers/puzzle-test-utils.mjs";

const model = catalog.find((v) => v.id === "orchard-picking-platform");

test("the farm garage lists the swather before the orchard picking platform", () => {
  assert.equal(model.number, 112);
  assert.equal(new Set(catalog.map((v) => v.id)).size, catalog.length);
  assertGroupFollows("farm", "self-propelled-swather", "orchard-picking-platform");
  assertCacheVersionSynced();
});

test("the four complete assemblies share the same unscaled registration in the workshop", () => {
  assert.deepEqual(
    model.parts.map((p) => p.name),
    ["底盘", "升降架", "采摘平台", "苹果箱"]
  );
  assert.deepEqual(model.layers, ["orchardLiftBase", "orchardLiftScissor", "orchardLiftDeck", "orchardLiftCrate"]);
  assert.equal(model.grounded, true);
  assert.equal(model.foreground.part, "orchardLiftDeck");
  assert.equal(model.foreground.withPart, "orchardLiftCrate");
  assertLosslessWebpParts(model, { checkExactDims: true });
});

test("the crate hint stays visible after the deck is fitted without changing the hint tone", () => {
  assert.equal(model.uniformTargets, true);
  assert.deepEqual(model.foregroundTargets.orchardLiftCrate, ["orchardLiftDeck"]);
  assert.ok(model.foregroundTargets.orchardLiftDeck.includes("orchardLiftCrate"));
});

test("the machine and every piece has its fixed 24 kHz project narration", () => {
  assertProjectVoiceLines(model);
});
