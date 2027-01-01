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

const model = catalog.find((v) => v.id === "metro-rail-vacuum-train");

test("地铁轨道真空垃圾清扫列车是环卫车辆分类中的第133号，紧随玻璃瓶回收车之后", () => {
  assert.ok(model, "metro-rail-vacuum-train missing from catalog");
  assert.equal(model.number, 133);
  assert.equal(catalog.indexOf(model), 132);
  assertGroupFollows("sanitation", "glass-bottle-recycling-truck", "metro-rail-vacuum-train");
  assertCacheVersionSynced();
});

test("地铁轨道真空垃圾清扫列车四个完整机械部件按实物坐标对齐且为无损透明 WebP", () => {
  assert.deepEqual(
    model.parts.map((p) => p.name),
    ["轨道底盘与吸刷", "列车车头", "双旋风集尘筒", "车尾动力厢"]
  );
  assert.deepEqual(
    model.layers,
    ["railVacChassis", "railVacTurbine", "railVacCyclones", "railVacCab"]
  );
  assert.equal(model.grounded, true);
  assert.equal(model.uniformTargets, true);
  assertLosslessWebpParts(model, { checkExactDims: true, checkAlpha: true });
});

test("先装轨道底盘或先装车头、双旋风集尘筒与车尾动力厢，未装轮廓均清晰可见且不盖住正面部件", () => {
  // 先装轨道底盘与吸刷：列车车头、双旋风集尘筒与车尾动力厢轮廓自动抬升清晰可见
  const chassisFirst = computeTargetLayerStates(model, new Set(["railVacChassis"]));
  assert.equal(chassisFirst.targets.get("railVacCab").layerTarget, true);
  assert.equal(chassisFirst.targets.get("railVacCyclones").layerTarget, true);
  assert.equal(chassisFirst.targets.get("railVacTurbine").layerTarget, true);

  // 先装车头、双旋风集尘筒与车尾动力厢：轨道底盘与吸刷轮廓留在后方不遮挡正面已装组件
  const upperFirst = computeTargetLayerStates(
    model,
    new Set(["railVacCab", "railVacCyclones", "railVacTurbine"])
  );
  assert.equal(upperFirst.targets.get("railVacChassis").layerTarget, false);
  assert.equal(upperFirst.targets.get("railVacChassis").foregroundTarget, false);
});

test("地铁轨道真空垃圾清扫列车整车与四个部件均使用项目原音色 24 kHz 语音", () => {
  assertProjectVoiceLines(model, { minLength: 15 });
});
