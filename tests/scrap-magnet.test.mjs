import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
const load = (path) => readFileSync(new URL("../dist/" + path, import.meta.url));
const fleet = JSON.parse(load("puzzle/vehicles.json"));
const truck = fleet.find(({ id }) => id === "scrap-magnet-truck");
test("the scrap magnet truck is #103 in sanitation, with four independent pieces", () => {
  assert.ok(fleet.length >= 103);
  assert.equal(new Set(fleet.map(({ id }) => id)).size, fleet.length);
  assert.equal(truck.number, 103);
  assert.match(load("puzzle/game.mjs").toString(), /sanitation:\[.*"garden-chipper-truck","scrap-magnet-truck"(?:,|\])/);
  assert.deepEqual(truck.parts.map(({ name }) => name), ["车头", "底盘", "液压臂", "电磁吸盘"]);
  assert.deepEqual(truck.layers, ["scrapMagnetChassis", "scrapMagnetBoom", "scrapMagnetCab", "scrapMagnetDisc"]);
  assert.deepEqual(truck.foregroundTargets.scrapMagnetDisc, ["scrapMagnetBoom"]);
  assert.equal(truck.uniformTargets, true);
  assert.equal(load("puzzle/scrap-magnet-truck.webp").subarray(8, 12).toString(), "WEBP");
  for (const p of truck.parts) {
    assert.ok(p.x >= 0 && p.y >= 0 && p.x+p.w <= truck.width && p.y+p.h <= truck.height);
    assert.equal(load(p.file).subarray(8, 16).toString(), "WEBPVP8L");
  }
});
test("each piece and the vehicle have local 24 kHz mono PCM voice lines", () => {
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
