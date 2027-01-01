import assert from "node:assert/strict";
import test from "node:test";
import { computeTargetLayerStates } from "../dist/puzzle/modules/layers.mjs";
import {
  assertCacheVersionSynced,
  assertGroupFollows,
  assertLosslessWebpParts,
  assertProjectVoiceLines,
  catalog,
} from "./helpers/puzzle-test-utils.mjs";

const model = catalog.find((v) => v.id === "walk-in-side-loader");

test("步入式侧投垃圾车是环卫车辆分类中的第139号，紧随袋鼠前斗垃圾车之后", () => {
  assert.ok(model, "walk-in-side-loader missing from catalog");
  assert.equal(model.number, 139);
  assert.equal(catalog.indexOf(model), 138);
  assertGroupFollows("sanitation", "curotto-can-refuse-truck", "walk-in-side-loader");
  assertCacheVersionSynced();
});

test("步入式侧投垃圾车四个完整机械部件按实物坐标对齐且为无损透明 WebP", () => {
  assert.deepEqual(
    model.parts.map((p) => p.name),
    ["低底盘与车轮", "步入式低舱驾驶室", "齐腰侧投料斗", "后部压实车厢"]
  );
  assert.deepEqual(
    model.layers,
    ["walkInChassis", "walkInBody", "walkInHopper", "walkInCab"]
  );
  assert.equal(model.grounded, true);
  assert.equal(model.uniformTargets, true);
  assertLosslessWebpParts(model, { checkExactDims: true, checkAlpha: true });
});

test("先装底盘与后部车厢，或先装驾驶室与齐腰侧投料斗，未装轮廓均清晰可见且不遮挡正面部件", () => {
  const rearFirst = computeTargetLayerStates(
    model,
    new Set(["walkInChassis", "walkInBody"])
  );
  assert.equal(rearFirst.targets.get("walkInHopper").layerTarget, true);
  assert.equal(rearFirst.targets.get("walkInCab").layerTarget, true);

  const frontFirst = computeTargetLayerStates(
    model,
    new Set(["walkInCab", "walkInHopper"])
  );
  assert.equal(frontFirst.targets.get("walkInChassis").layerTarget, false);
  assert.equal(frontFirst.targets.get("walkInChassis").foregroundTarget, false);
  assert.equal(frontFirst.targets.get("walkInBody").layerTarget, false);
  assert.equal(frontFirst.targets.get("walkInBody").foregroundTarget, false);
});

test("步入式侧投垃圾车整车与四个部件均使用项目原音色 24 kHz 语音", () => {
  assertProjectVoiceLines(model, { minLength: 15 });
});
