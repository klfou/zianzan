import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
const read = path => readFileSync(new URL("../dist/"+path, import.meta.url));
const catalog = JSON.parse(read("puzzle/vehicles.json"));
const model = catalog.find(v => v.id === "cable-laying-vessel");
const game = read("puzzle/game.mjs").toString();
const css = read("puzzle/game.css").toString();
test("海底电缆铺设船是特种船舶分类中第116号，帮助图可打开", () => {
  assert.equal(model.number, 116);
  assert.equal(catalog.indexOf(model), 115);
  assert.match(game, /marine:\["polar-icebreaker", "cable-laying-vessel"\]/);
  assert.equal(read(model.guide).subarray(8,12).toString(), "WEBP");
  assert.equal(read("puzzle/cable-laying-vessel/coastal-dock.webp").subarray(8,12).toString(), "WEBP");
  assert.match(game, /aria-controls="model-guide"/);
});
test("四个完整部件按真实安装点等比定位，甲板上三件互不遮挡", () => {
  assert.deepEqual(model.parts.map(p=>p.name), ["船体与甲板","驾驶台","电缆转盘","船尾布缆装置"]);
  assert.deepEqual(model.layers, model.parts.map(p=>p.id));
  assert.equal(model.completedView, undefined);
  const [, bridge, carousel, stern] = model.parts;
  assert.ok(bridge.x+bridge.w < carousel.x && carousel.x+carousel.w < stern.x);
  for (const p of model.parts) {
    assert.ok(p.x>=0 && p.y>=0 && p.x+p.w<=model.width && p.y+p.h<=model.height);
    const sprite = read(p.file);
    assert.equal(sprite.subarray(8,16).toString(), "WEBPVP8L");
    const block = sprite.readUInt32LE(21);
    assert.deepEqual([(block&0x3fff)+1,((block>>>14)&0x3fff)+1],[p.w,p.h]);
    assert.ok((block>>>28)&1);
  }
});
test("裸甲板上保留原色提示，装上的设备在提示上方", () => {
  assert.equal(model.uniformTargets, true);
  assert.match(css, /cable-hull-mounted \[data-ghost\]:not\(\[data-ghost="cableShipHull"\]\) \{ z-index: 2; \}/);
  assert.match(css, /cable-laying-workshop \.installed:not\(\[data-mounted="cableShipHull"\]\) \{ z-index: 4; \}/);
  assert.match(game, /!\(hasHull && placed.has\("cableShipCarousel"\) && placed.has\("cableShipStern"\)\)/);
});
test("整船和四个部件播放项目固定音色的24 kHz语音", () => {
  const audio = read("excavator/audio.mjs").toString();
  for (const id of [model.intro,...model.layers]) {
    assert.ok(model.voiceLines[id].length > 10);
    assert.ok(audio.includes(id+":"));
    const wav = read("excavator/audio/"+id+".wav");
    assert.equal(wav.subarray(8,16).toString(),"WAVEfmt ");
    assert.deepEqual([wav.readUInt16LE(20),wav.readUInt16LE(22),wav.readUInt32LE(24),wav.readUInt16LE(34)],[1,1,24000,16]);
  }
});
