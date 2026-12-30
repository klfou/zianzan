import assert from "node:assert/strict";
import test from "node:test";
import {
  assertGroupFollows,
  assertLosslessWebpParts,
  assertProjectVoiceLines,
  catalog,
} from "./helpers/puzzle-test-utils.mjs";

const model = catalog.find((v) => v.id === "sugar-beet-harvester");

test("the farm garage lists the tractor baler before sugar beet harvester", () => {
  assert.equal(model.number, 109);
  assert.equal(new Set(catalog.map((v) => v.id)).size, catalog.length);
  assertGroupFollows("farm", "tractor-square-baler", "sugar-beet-harvester");
});

test("the four complete assemblies share the same unscaled registration in the workshop", () => {
  assert.deepEqual(
    model.parts.map((p) => p.name),
    ["车头", "后车身", "挖掘台", "提升带"]
  );
  assert.deepEqual(model.layers, ["sugarBeetBody", "sugarBeetElevator", "sugarBeetCab", "sugarBeetDigger"]);
  assert.equal(model.grounded, true);
  assertLosslessWebpParts(model, { checkExactDims: true });
});

test("the elevator stays visible after either adjacent body section is fitted without changing the hint tone", () => {
  assert.equal(model.uniformTargets, true);
  assert.deepEqual(model.foregroundTargets.sugarBeetElevator, ["sugarBeetCab", "sugarBeetBody"]);
  assert.ok(model.foregroundTargets.sugarBeetBody.includes("sugarBeetElevator"));
});

test("the machine and every piece has its fixed 24 kHz project narration", () => {
  assertProjectVoiceLines(model);
});
