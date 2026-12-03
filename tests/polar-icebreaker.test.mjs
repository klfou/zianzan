import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
const read = path => readFileSync(new URL("../dist/"+path, import.meta.url));
const catalog = JSON.parse(read("puzzle/vehicles.json"));
const ship = catalog.find(v=>v.id==="polar-icebreaker");
const game = read("puzzle/game.mjs").toString();
test("第115号在独立的特种船舶分类中",()=>{
  assert.equal(ship.number,115);
  assert.ok(game.includes('id:"marine", name:"特种船舶", unit:"艘"'));
  assert.match(game,/marine:\["polar-icebreaker"(?:,|\])/);
  const cache = read("index.html").toString().match(/game\.mjs\?v=([^"]+)/)?.[1];
  assert.ok(cache && game.includes("vehicles.json?catalog="+cache));
});
test("船体和作业甲板各保留整块，白色直升机机库为第五种独立部件",()=>{
  assert.deepEqual(ship.parts.map(p=>p.name),["船体","驾驶台","作业甲板","直升机机库","甲板吊机"]);
  assert.deepEqual(ship.layers,["iceHull","iceBridge","iceWorkDeck","iceHangar","iceCrane"]);
  assert.equal(ship.completedView,undefined);
  const rect=id=>ship.parts.find(p=>p.id===id);
  const hull=rect("iceHull"), deck=rect("iceWorkDeck"), hangar=rect("iceHangar");
  assert.equal(hull.w,ship.width);
  assert.ok(deck.x+deck.w>ship.width*.98 && deck.w>ship.width*.45);
  assert.ok(hangar.x>deck.x && hangar.x+hangar.w<deck.x+deck.w);
  assert.deepEqual([ship.foreground.part,ship.foreground.withPart],["iceHull","iceWorkDeck"]);
  for(const p of ship.parts){
    assert.ok(p.x>=0 && p.y>=0 && p.x+p.w<=ship.width && p.y+p.h<=ship.height);
    const sprite=read(p.file);
    assert.equal(sprite.subarray(8,16).toString(),"WEBPVP8L");
    const dims=sprite.readUInt32LE(21);
    assert.deepEqual([(dims&0x3fff)+1,((dims>>>14)&0x3fff)+1],[p.w,p.h]);
  }
});
test("甲板和机库、吊机的提示各在对应承载面上，已装部件不被其他提示盖住",()=>{
  assert.equal(ship.uniformTargets,true);
  assert.equal(ship.foregroundTargets,undefined);
  assert.match(game,/stage\.classList\.toggle\("ice-hull-mounted", placed\.has\("iceHull"\)\)/);
  const css=read("puzzle/game.css").toString();
  assert.match(css,/\.icebreaker-workshop\.ice-hull-mounted \[data-ghost="iceWorkDeck"\]\s*\{\s*z-index: 2;\s*clip-path: polygon/);
  assert.ok(game.includes('stage.classList.toggle("ice-deck-mounted", placed.has("iceWorkDeck"));'));
  for(const id of ["iceHangar","iceCrane"]) assert.ok(css.includes('.icebreaker-workshop.ice-deck-mounted [data-ghost="'+id+'"]'));
  for(const id of ["iceBridge","iceHangar","iceCrane"]) assert.ok(css.includes('.icebreaker-workshop:not(.finished) .installed[data-mounted="'+id+'"]'));
  assert.match(css,/\.icebreaker-workshop \.tap-target\s*\{\s*z-index: 5/);
});
test("整船和五块零件各有一段固定的 24 kHz PCM 项目语音",()=>{
  const audio=read("excavator/audio.mjs").toString();
  for(const id of [ship.intro,...ship.parts.map(p=>p.id)]){
    assert.equal(typeof ship.voiceLines[id],"string");
    assert.ok(audio.includes(id+":"));
    const wav=read("excavator/audio/"+id+".wav");
    assert.equal(wav.subarray(8,16).toString(),"WAVEfmt ");
    assert.deepEqual([wav.readUInt16LE(20),wav.readUInt16LE(22),wav.readUInt32LE(24),wav.readUInt16LE(34)],[1,1,24000,16]);
  }
});

test("同一套拼位用于所有中间状态，甲板和机库落点未移动",()=>{
  const coords=id=>{const p=ship.parts.find(p=>p.id===id);return [p.x,p.y]};
  assert.deepEqual(coords("iceHull"),[0,252]);
  assert.deepEqual(coords("iceWorkDeck"),[653,212]);
  assert.deepEqual(coords("iceHangar"),[952,186]);
});
