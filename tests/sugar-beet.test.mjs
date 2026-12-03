import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
const load=path=>readFileSync(new URL("../dist/"+path,import.meta.url));
const catalog=JSON.parse(load("puzzle/vehicles.json"));
const model=catalog.find(v=>v.id==="sugar-beet-harvester");
test("the farm garage lists the tractor baler before sugar beet harvester",()=>{
  assert.equal(model.number,109);
  assert.equal(new Set(catalog.map(v=>v.id)).size,catalog.length);
  assert.match(load("puzzle/game.mjs").toString(),/farm:\[.*"tractor-square-baler","sugar-beet-harvester"(?:,|\])/);
});
test("the four complete assemblies share the same unscaled registration in the workshop",()=>{
  assert.deepEqual(model.parts.map(p=>p.name),["车头","后车身","挖掘台","提升带"]);
  assert.deepEqual(model.layers,["sugarBeetBody","sugarBeetElevator","sugarBeetCab","sugarBeetDigger"]);
  assert.equal(model.grounded,true);
  for(const p of model.parts){
    assert.ok(p.x>=0&&p.y>=0&&p.x+p.w<=model.width&&p.y+p.h<=model.height);
    const sprite=load(p.file);
    assert.equal(sprite.subarray(8,16).toString(),"WEBPVP8L");
    const dims=sprite.readUInt32LE(21);
    assert.equal((dims&0x3fff)+1,p.w);
    assert.equal((dims>>>14&0x3fff)+1,p.h);
  }
});
test("the elevator stays visible after either adjacent body section is fitted without changing the hint tone",()=>{
  assert.equal(model.uniformTargets,true);
  assert.deepEqual(model.foregroundTargets.sugarBeetElevator,["sugarBeetCab","sugarBeetBody"]);
  assert.ok(model.foregroundTargets.sugarBeetBody.includes("sugarBeetElevator"));
});
test("the machine and every piece has its fixed 24 kHz project narration",()=>{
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
