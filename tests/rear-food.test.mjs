import assert from "node:assert/strict";
import test from "node:test";
import {
  assertGroupFollows,
  assertLosslessWebpParts,
  assertProjectVoiceLines,
  catalog,
  loadDist,
} from "./helpers/puzzle-test-utils.mjs";

const truck = catalog.find(({ id }) => id === "rear-food-bin-collector");

test("the rear food bin collector appends five independent, correctly ordered parts", () => {
  assert.ok(catalog.length >= 104);
  assert.equal(new Set(catalog.map(({ id }) => id)).size, catalog.length);
  assert.equal(truck.number, 104);
  assertGroupFollows("sanitation", "scrap-magnet-truck", "rear-food-bin-collector");
  assert.deepEqual(
    truck.parts.map(({ name }) => name),
    ["车头", "底盘", "密封车厢", "翻桶架", "餐厨桶"]
  );
  assert.deepEqual(truck.layers, ["rearFoodChassis", "rearFoodCab", "rearFoodBody", "rearFoodLift", "rearFoodBin"]);
  assert.deepEqual(truck.foregroundTargets.rearFoodBin, ["rearFoodBody", "rearFoodLift"]);
  assert.deepEqual(truck.foregroundTargets.rearFoodLift, ["rearFoodChassis", "rearFoodBody", "rearFoodBin"]);
  assert.equal(truck.uniformTargets, true);
  assert.equal(truck.foreground.part, "rearFoodLift");
  assert.equal(truck.foreground.withPart, "rearFoodBin");
  assert.equal(loadDist("puzzle/rear-food-bin-collector.webp").subarray(8, 12).toString(), "WEBP");
  assertLosslessWebpParts(truck);
});

test("the introduction and five parts use local mono PCM WAV", () => {
  assertProjectVoiceLines(truck);
});
