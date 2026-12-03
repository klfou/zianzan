import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
const load = path => readFileSync(new URL("../dist/" + path, import.meta.url));
const catalog = JSON.parse(load("puzzle/vehicles.json"));
const model = catalog.find(v => v.id === "self-propelled-forage-harvester");

test("青贮收获机紧接果园采摘平台车加入农用车目录", () => {
  assert.equal(model.number,113);
  assert.equal(new Set(catalog.map(v => v.id)).size, catalog.length);
  const game = load("puzzle/game.mjs").toString();
  assert.match(game, /farm:\[.*"orchard-picking-platform","self-propelled-forage-harvester"(?:,|\])/);
  const cache = load("index.html").toString().match(/game\.mjs\?v=([a-z0-9-]+)/)?.[1];
  assert.ok(game.includes("vehicles.json?catalog=" + cache));
});

test("四个原图零件组成整车，拼完不换图", () => {
  assert.deepEqual(model.parts.map(p => p.name), ["车头","后车身","玉米割台","抛料筒"]);
  assert.deepEqual(model.layers, ["forageRear","forageCab","forageHeader","forageSpout"]);
  assert.equal(model.completedView, undefined);
  assert.equal(model.grounded, true);
  for (const p of model.parts) {
    assert.ok(p.x >= 0 && p.y >= 0 && p.x+p.w <= model.width && p.y+p.h <= model.height);
    const sprite = load(p.file);
    assert.equal(sprite.subarray(8,16).toString(), "WEBPVP8L");
    const dims = sprite.readUInt32LE(21);
    assert.equal((dims & 0x3fff) + 1, p.w);
    assert.equal(((dims >>> 14) & 0x3fff) + 1, p.h);
  }
});

test("拼装提示保留同一颜色，让受遮挡的位置依然可见", () => {
  assert.equal(model.uniformTargets, true);
  assert.ok(model.foregroundTargets.forageRear.includes("forageSpout"));
  assert.ok(model.foregroundTargets.forageSpout.includes("forageRear"));
  assert.ok(model.foregroundTargets.forageCab.includes("forageHeader"));
  assert.ok(model.foregroundTargets.forageHeader.includes("forageCab"));
});

test("整车及零件均使用固定 24 kHz 单声道 WAV", () => {
  const source = load("excavator/audio.mjs").toString();
  for (const id of [model.intro, ...model.parts.map(p => p.id)]) {
    assert.equal(typeof model.voiceLines[id], "string");
    assert.ok(source.includes(id+":"));
    const wav = load("excavator/audio/"+id+".wav");
    assert.equal(wav.subarray(8,16).toString(), "WAVEfmt ");
    assert.equal(wav.readUInt16LE(20),1);
    assert.equal(wav.readUInt16LE(22),1);
    assert.equal(wav.readUInt32LE(24),24000);
    assert.equal(wav.readUInt16LE(34),16);
  }
});
