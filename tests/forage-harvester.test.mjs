import assert from "node:assert/strict";
import test from "node:test";
import {
  assertCacheVersionSynced,
  assertGroupFollows,
  assertLosslessWebpParts,
  assertProjectVoiceLines,
  catalog,
} from "./helpers/puzzle-test-utils.mjs";

const model = catalog.find((v) => v.id === "self-propelled-forage-harvester");

test("青贮收获机紧接果园采摘平台车加入农用车目录", () => {
  assert.equal(model.number, 113);
  assert.equal(new Set(catalog.map((v) => v.id)).size, catalog.length);
  assertGroupFollows("farm", "orchard-picking-platform", "self-propelled-forage-harvester");
  assertCacheVersionSynced();
});

test("四个原图零件组成整车，拼完不换图", () => {
  assert.deepEqual(
    model.parts.map((p) => p.name),
    ["车头", "后车身", "玉米割台", "抛料筒"]
  );
  assert.deepEqual(model.layers, ["forageRear", "forageCab", "forageHeader", "forageSpout"]);
  assert.equal(model.completedView, undefined);
  assert.equal(model.grounded, true);
  assertLosslessWebpParts(model, { checkExactDims: true });
});

test("拼装提示保留同一颜色，让受遮挡的位置依然可见", () => {
  assert.equal(model.uniformTargets, true);
  assert.ok(model.foregroundTargets.forageRear.includes("forageSpout"));
  assert.ok(model.foregroundTargets.forageSpout.includes("forageRear"));
  assert.ok(model.foregroundTargets.forageCab.includes("forageHeader"));
  assert.ok(model.foregroundTargets.forageHeader.includes("forageCab"));
});

test("整车及零件均使用固定 24 kHz 单声道 WAV", () => {
  assertProjectVoiceLines(model);
});
