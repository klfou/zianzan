import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
const load = (path) => readFileSync(new URL("../dist/" + path, import.meta.url));
const fleet = JSON.parse(load("puzzle/vehicles.json"));
const truck = fleet.find(({ id }) => id === "rear-food-bin-collector");
test("the rear food bin collector appends five independent, correctly ordered parts", () => {
  assert.ok(fleet.length >= 104);
  assert.equal(new Set(fleet.map(({ id }) => id)).size, fleet.length);
  assert.equal(truck.number, 104);
  assert.match(load("puzzle/game.mjs").toString(), /sanitation:\[.*"scrap-magnet-truck","rear-food-bin-collector"(?:,|\])/);
  assert.deepEqual(truck.parts.map(({ name }) => name), ["车头", "底盘", "密封车厢", "翻桶架", "餐厨桶"]);
  assert.deepEqual(truck.layers, ["rearFoodChassis", "rearFoodCab", "rearFoodBody", "rearFoodLift", "rearFoodBin"]);
  assert.deepEqual(truck.foregroundTargets.rearFoodBin, ["rearFoodBody", "rearFoodLift"]);
  assert.deepEqual(truck.foregroundTargets.rearFoodLift, ["rearFoodChassis", "rearFoodBody", "rearFoodBin"]);
  assert.equal(truck.uniformTargets, true);
  assert.equal(truck.foreground.part, "rearFoodLift");
  assert.equal(truck.foreground.withPart, "rearFoodBin");
  assert.equal(load("puzzle/rear-food-bin-collector.webp").subarray(8, 12).toString(), "WEBP");
  for (const p of truck.parts) {
    assert.ok(p.x >= 0 && p.y >= 0 && p.x+p.w <= truck.width && p.y+p.h <= truck.height);
    assert.equal(load(p.file).subarray(8, 16).toString(), "WEBPVP8L");
  }
});
test("the introduction and five parts use local mono PCM WAV", () => {
  const registered = load("excavator/audio.mjs").toString();
  for (const id of [truck.intro, ...truck.parts.map(p => p.id)]) {
    assert.ok(truck.voiceLines[id]);
    assert.ok(registered.includes(id + ":"));
    const wav = load("excavator/audio/" + id + ".wav");
    assert.equal(wav.subarray(8, 16).toString(), "WAVEfmt ");
    assert.equal(wav.readUInt16LE(20), 1);
    assert.equal(wav.readUInt16LE(22), 1);
    assert.equal(wav.readUInt32LE(24), 24000);
    assert.equal(wav.readUInt16LE(34), 16);
  }
});
