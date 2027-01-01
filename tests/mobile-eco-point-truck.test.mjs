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

const model = catalog.find((v) => v.id === "mobile-eco-point-truck");

test("社区移动回收站车是环卫车辆分类中的第140号，紧随步入式侧投垃圾车之后", () => {
  assert.ok(model, "mobile-eco-point-truck missing from catalog");
  assert.equal(model.number, 140);
  assert.equal(catalog.indexOf(model), 139);
  assertGroupFollows("sanitation", "walk-in-side-loader", "mobile-eco-point-truck");
  assertCacheVersionSynced();
});

test("社区移动回收站车四个完整机械部件按实物坐标对齐且为无损透明 WebP", () => {
  assert.deepEqual(
    model.parts.map((p) => p.name),
    ["底盘与登车踏板", "环保车头", "分类回收主车厢", "太阳能展翼顶棚"]
  );
  assert.deepEqual(
    model.layers,
    ["ecoPointChassis", "ecoPointBody", "ecoPointCab", "ecoPointCanopy"]
  );
  assert.equal(model.grounded, true);
  assert.equal(model.uniformTargets, true);
  assertLosslessWebpParts(model, { checkExactDims: true, checkAlpha: true });
});

test("先装底盘与分类回收主车厢，或先装环保车头与太阳能展翼顶棚，未装轮廓均清晰可见且不遮挡正面部件", () => {
  const baseFirst = computeTargetLayerStates(
    model,
    new Set(["ecoPointChassis", "ecoPointBody"])
  );
  assert.equal(baseFirst.targets.get("ecoPointCanopy").layerTarget, true);
  assert.equal(baseFirst.targets.get("ecoPointCab").layerTarget, true);

  const frontFirst = computeTargetLayerStates(
    model,
    new Set(["ecoPointCab", "ecoPointCanopy"])
  );
  assert.equal(frontFirst.targets.get("ecoPointChassis").layerTarget, false);
  assert.equal(frontFirst.targets.get("ecoPointChassis").foregroundTarget, false);
  assert.equal(frontFirst.targets.get("ecoPointBody").layerTarget, false);
  assert.equal(frontFirst.targets.get("ecoPointBody").foregroundTarget, false);
});

test("社区移动回收站车整车与四个部件均使用项目原音色 24 kHz 语音", () => {
  assertProjectVoiceLines(model, { minLength: 15 });
});
