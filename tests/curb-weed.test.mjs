import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
const load=path=>readFileSync(new URL("../dist/"+path,import.meta.url));
const catalog=JSON.parse(load("puzzle/vehicles.json"));
const model=catalog.find(v=>v.id==="curb-weed-brush");
test("number 105 is in sanitation with each axle attached to its body and the arm and brush separate",()=>{
  assert.ok(catalog.length>=105);
  assert.equal(new Set(catalog.map(v=>v.id)).size,catalog.length);
  assert.equal(model.number,105);
  assert.match(load("puzzle/game.mjs").toString(),/sanitation:\[.*"rear-food-bin-collector","curb-weed-brush"(?:,|\])/);
  assert.deepEqual(model.parts.map(p=>p.name),["车头","后车身","调节臂","除草盘刷"]);
  assert.deepEqual(model.layers,["curbWeedRear","curbWeedFront","curbWeedBrush","curbWeedArm"]);
  assert.equal(model.uniformTargets,true);
  assert.deepEqual(model.foregroundTargets.curbWeedBrush,["curbWeedArm"]);
  assert.deepEqual(model.foregroundTargets.curbWeedArm,["curbWeedFront","curbWeedBrush"]);
  assert.equal(load("puzzle/curb-weed-brush.webp").subarray(8,12).toString(),"WEBP");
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
