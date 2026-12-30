import assert from "node:assert/strict";
import test from "node:test";
import {
  assertCacheVersionSynced,
  assertGroupFollows,
  assertLosslessWebpParts,
  assertProjectVoiceLines,
  catalog,
} from "./helpers/puzzle-test-utils.mjs";

const model = catalog.find((v) => v.id === "self-propelled-olive-harvester");

test("橄榄采收机紧接青贮收获机加入农用车目录", () => {
  assert.equal(model.number, 114);
  assert.equal(new Set(catalog.map((v) => v.id)).size, catalog.length);
  assertGroupFollows("farm", "self-propelled-forage-harvester", "self-propelled-olive-harvester");
  assertCacheVersionSynced();
});

test("四个原图零件组成整车，拼完不换图", () => {
  assert.deepEqual(
    model.parts.map((p) => p.name),
    ["驾驶舱", "底盘", "振动夹臂", "接果伞"]
  );
  assert.deepEqual(model.layers, ["oliveBase", "oliveCab", "oliveUmbrella", "oliveArm"]);
  assert.equal(model.completedView, undefined);
  assert.equal(model.grounded, true);
  assertLosslessWebpParts(model, { checkExactDims: true });
});

test("拼装提示保留同一颜色，让受遮挡的位置依然可见", () => {
  assert.equal(model.uniformTargets, true);
  assert.ok(model.foregroundTargets.oliveArm.includes("oliveUmbrella"));
  assert.ok(model.foregroundTargets.oliveUmbrella.includes("oliveArm"));
  assert.ok(model.foregroundTargets.oliveCab.includes("oliveBase"));
  assert.ok(model.foregroundTargets.oliveBase.includes("oliveCab"));
});

test("整车及零件均使用固定 24 kHz 单声道 WAV", () => {
  assertProjectVoiceLines(model);
});
