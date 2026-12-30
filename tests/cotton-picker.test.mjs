import assert from "node:assert/strict";
import test from "node:test";
import {
  assertCacheVersionSynced,
  assertGroupFollows,
  assertLosslessWebpParts,
  assertProjectVoiceLines,
  catalog,
} from "./helpers/puzzle-test-utils.mjs";

const model = catalog.find((v) => v.id === "cotton-picker");

test("the farm garage lists the beet harvester before the cotton picker", () => {
  assert.equal(model.number, 110);
  assert.equal(new Set(catalog.map((v) => v.id)).size, catalog.length);
  assertGroupFollows("farm", "sugar-beet-harvester", "cotton-picker");
  assertCacheVersionSynced();
});

test("the four complete assemblies share the same unscaled registration in the workshop", () => {
  assert.deepEqual(
    model.parts.map((p) => p.name),
    ["车头", "后车身", "采棉头", "打包舱"]
  );
  assert.deepEqual(model.layers, ["cottonPickerBaler", "cottonPickerBody", "cottonPickerCab", "cottonPickerHead"]);
  assert.equal(model.grounded, true);
  assert.equal(model.foreground.part, "cottonPickerBaler");
  assert.equal(model.foreground.withPart, "cottonPickerBody");
  assertLosslessWebpParts(model, { checkExactDims: true });
});

test("the packing chamber target stays visible after the rear chassis is fitted without changing the hint tone", () => {
  assert.equal(model.uniformTargets, true);
  assert.deepEqual(model.foregroundTargets.cottonPickerBaler, ["cottonPickerBody"]);
  assert.ok(model.foregroundTargets.cottonPickerBody.includes("cottonPickerBaler"));
});

test("the machine and every piece has its fixed 24 kHz project narration", () => {
  assertProjectVoiceLines(model);
});
