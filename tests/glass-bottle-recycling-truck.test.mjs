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

const model = catalog.find((v) => v.id === "glass-bottle-recycling-truck");

test("玻璃瓶回收车是环卫车辆分类中的第126号，紧随滚筒式垃圾车之后", () => {
  assert.ok(model, "glass-bottle-recycling-truck missing from catalog");
  assert.equal(model.number, 126);
  assert.equal(catalog.indexOf(model), 125);
  assertGroupFollows("sanitation", "rotary-drum-refuse-truck", "glass-bottle-recycling-truck");
  assertCacheVersionSynced();
});

test("玻璃瓶回收车四个完整机械部件按实物坐标对齐且为无损透明 WebP", () => {
  assert.deepEqual(
    model.parts.map((p) => p.name),
    ["车头", "行驶底盘", "玻璃回收车厢", "上料输送斗"]
  );
  assert.deepEqual(
    model.layers,
    ["glassRecChassis", "glassRecBody", "glassRecCab", "glassRecLift"]
  );
  assert.equal(model.grounded, true);
  assert.equal(model.uniformTargets, true);
  assertLosslessWebpParts(model, { checkExactDims: true, checkAlpha: true });
});

test("先装底盘或先装车头、玻璃回收车厢与上料输送斗，未装轮廓均清晰可见且不盖住正面部件", () => {
  // 先装行驶底盘：车头、玻璃回收车厢轮廓均自动抬升清晰可见
  const chassisFirst = computeTargetLayerStates(model, new Set(["glassRecChassis"]));
  assert.equal(chassisFirst.targets.get("glassRecCab").layerTarget, true);
  assert.equal(chassisFirst.targets.get("glassRecBody").layerTarget, true);

  // 先装车头、玻璃回收车厢与上料输送斗：行驶底盘轮廓留在后方不遮挡任何正面已装组件
  const upperFirst = computeTargetLayerStates(
    model,
    new Set(["glassRecCab", "glassRecBody", "glassRecLift"])
  );
  assert.equal(upperFirst.targets.get("glassRecChassis").layerTarget, false);
  assert.equal(upperFirst.targets.get("glassRecChassis").foregroundTarget, false);
});

test("玻璃瓶回收车整车与四个部件均使用项目原音色 24 kHz 语音", () => {
  assertProjectVoiceLines(model, { minLength: 15 });
});
