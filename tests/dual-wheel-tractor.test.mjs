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

const model = catalog.find((v) => v.id === "dual-wheel-tractor");

test("双胎重型拖拉机是农用车辆分类中的第119号，紧随运粮卸粮拖拉机之后", () => {
  assert.ok(model, "dual-wheel-tractor missing from catalog");
  assert.equal(model.number, 119);
  assert.equal(catalog.indexOf(model), 118);
  assertGroupFollows("farm", "grain-cart-tractor", "dual-wheel-tractor");
  assertCacheVersionSynced();
});

test("双胎重型拖拉机三个完整机械部件按实物坐标对齐且为无损透明 WebP", () => {
  assert.deepEqual(
    model.parts.map((p) => p.name),
    ["拖拉机底盘", "驾驶室", "前置配重块"]
  );
  assert.deepEqual(
    model.layers,
    ["dualWheelCab", "dualWheelBase", "dualWheelWeight"]
  );
  assert.equal(model.grounded, true);
  assert.equal(model.uniformTargets, true);
  assertLosslessWebpParts(model, { checkExactDims: true, checkAlpha: true });
});

test("先装底盘、驾驶室或前置配重块任意顺序下，未装轮廓均清晰可见且不盖住已装正面部件", () => {
  // 先装底盘：前置配重块轮廓抬升到车头前方清晰可见，驾驶室轮廓从发动机罩上方自然露出且不遮挡车罩
  const baseFirst = computeTargetLayerStates(model, new Set(["dualWheelBase"]));
  assert.equal(baseFirst.targets.get("dualWheelWeight").layerTarget, true);
  assert.equal(baseFirst.targets.get("dualWheelCab").layerTarget, false);
  assert.equal(baseFirst.targets.get("dualWheelCab").foregroundTarget, false);

  // 先装前置配重块：底盘与驾驶室轮廓留在已装前置配重块下方，不遮挡最前方的配重块
  const weightFirst = computeTargetLayerStates(model, new Set(["dualWheelWeight"]));
  assert.equal(weightFirst.targets.get("dualWheelBase").layerTarget, false);
  assert.equal(weightFirst.targets.get("dualWheelBase").foregroundTarget, false);
  assert.equal(weightFirst.targets.get("dualWheelCab").layerTarget, false);

  // 先装驾驶室和前置配重块：底盘轮廓在 DOM 顺序中位于驾驶室与配重块之间，既不盖住配重块又自然衔接驾驶室下缘
  const cabAndWeight = computeTargetLayerStates(
    model,
    new Set(["dualWheelCab", "dualWheelWeight"])
  );
  assert.equal(cabAndWeight.targets.get("dualWheelBase").layerTarget, true);
  assert.equal(cabAndWeight.targets.get("dualWheelBase").foregroundTarget, false);
});

test("双胎重型拖拉机整车与三个部件均使用项目原音色 24 kHz 语音", () => {
  assertProjectVoiceLines(model, { minLength: 15 });
});
