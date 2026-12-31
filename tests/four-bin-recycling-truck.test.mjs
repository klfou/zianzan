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

const model = catalog.find((v) => v.id === "four-bin-recycling-truck");

test("四色分类回收垃圾车是环卫车辆分类中的第124号，紧随高压水射流标线清除车之后", () => {
  assert.ok(model, "four-bin-recycling-truck missing from catalog");
  assert.equal(model.number, 124);
  assert.equal(catalog.indexOf(model), 123);
  assertGroupFollows("sanitation", "waterjet-line-remover", "four-bin-recycling-truck");
  assertCacheVersionSynced();
});

test("四色分类回收垃圾车四个完整机械部件按实物坐标对齐且为无损透明 WebP", () => {
  assert.deepEqual(
    model.parts.map((p) => p.name),
    ["车头", "行驶底盘", "四色分类车厢", "翻桶架和回收桶"]
  );
  assert.deepEqual(
    model.layers,
    ["sortTruckChassis", "sortTruckBody", "sortTruckCab", "sortTruckLift"]
  );
  assert.equal(model.grounded, true);
  assert.equal(model.uniformTargets, true);
  assertLosslessWebpParts(model, { checkExactDims: true, checkAlpha: true });
});

test("先装底盘或先装车头、四色车厢与翻桶架，未装轮廓均清晰可见且不盖住正面部件", () => {
  // 先装行驶底盘：车头、四色分类车厢与翻桶架轮廓均自动抬升清晰可见
  const chassisFirst = computeTargetLayerStates(model, new Set(["sortTruckChassis"]));
  assert.equal(chassisFirst.targets.get("sortTruckCab").layerTarget, true);
  assert.equal(chassisFirst.targets.get("sortTruckBody").layerTarget, true);

  // 先装车头、四色分类车厢与翻桶架：行驶底盘轮廓留在后方不遮挡任何正面已装组件
  const upperFirst = computeTargetLayerStates(
    model,
    new Set(["sortTruckCab", "sortTruckBody", "sortTruckLift"])
  );
  assert.equal(upperFirst.targets.get("sortTruckChassis").layerTarget, false);
  assert.equal(upperFirst.targets.get("sortTruckChassis").foregroundTarget, false);
});

test("四色分类回收垃圾车整车与四个部件均使用项目原音色 24 kHz 语音", () => {
  assertProjectVoiceLines(model, { minLength: 15 });
});
