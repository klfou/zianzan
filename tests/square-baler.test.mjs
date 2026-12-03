import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
const load=path=>readFileSync(new URL("../dist/"+path,import.meta.url));
const catalog=JSON.parse(load("puzzle/vehicles.json"));
const model=catalog.find(v=>v.id==="tractor-square-baler");
test("number 108 is in farm and preserves the four approved square-baler pieces",()=>{
  assert.ok(catalog.length>=108);
  assert.equal(new Set(catalog.map(v=>v.id)).size,catalog.length);
  assert.equal(model.number,108);
  assert.match(load("puzzle/game.mjs").toString(),/farm:\[.*"grape-harvester","tractor-square-baler"(?:,|\])/);
  assert.deepEqual(model.parts.map(p=>p.name),["拖拉机","打捆机机身","捡拾器","方草捆"]);
  assert.deepEqual(model.layers,["squareBalePickup","squareBaleBody","squareBaleTractor","squareBaleHay"]);
  assert.equal(model.uniformTargets,true);
  assert.equal(model.grounded,true);
  assert.equal(model.foreground.part,"squareBaleBody");
  assert.equal(model.foreground.withPart,"squareBaleHay");
  assert.deepEqual(model.foregroundTargets.squareBaleHay,["squareBaleBody"]);
  assert.deepEqual(model.foregroundTargets.squareBaleBody,["squareBaleTractor","squareBalePickup","squareBaleHay"]);
  assert.equal(load("puzzle/tractor-square-baler.webp").subarray(8,12).toString(),"WEBP");
  for(const p of model.parts){
    assert.ok(p.x>=0&&p.y>=0&&p.x+p.w<=model.width&&p.y+p.h<=model.height);
    assert.equal(load(p.file).subarray(8,16).toString(),"WEBPVP8L");
  }
});
test("vehicle and all four pieces link to project-generated PCM voice lines",()=>{
  const source=load("excavator/audio.mjs").toString();
  for(const id of [model.intro,...model.parts.map(p=>p.id)]){
    assert.equal(typeof model.voiceLines[id],"string");
    assert.ok(source.includes(id+":"));
    const wav=load("excavator/audio/"+id+".wav");
    assert.equal(wav.subarray(8,16).toString(),"WAVEfmt ");
    assert.equal(wav.readUInt16LE(20),1);
    assert.equal(wav.readUInt16LE(22),1);
    assert.equal(wav.readUInt32LE(24),24000);
    assert.equal(wav.readUInt16LE(34),16);
  }
});
