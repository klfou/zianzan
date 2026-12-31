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

const model = catalog.find((v) => v.id === "rotary-drum-refuse-truck");

test("滚筒式垃圾车是环卫车辆分类中的第125号，紧随四色分类回收垃圾车之后", () => {
  assert.ok(model, "rotary-drum-refuse-truck missing from catalog");
  assert.equal(model.number, 125);
  assert.equal(catalog.indexOf(model), 124);
  assertGroupFollows("sanitation", "four-bin-recycling-truck", "rotary-drum-refuse-truck");
  assertCacheVersionSynced();
});

test("滚筒式垃圾车四个完整机械部件按实物坐标对齐且为无损透明 WebP", () => {
  assert.deepEqual(
    model.parts.map((p) => p.name),
    ["车头", "行驶底盘", "旋转压缩滚筒", "车尾投料斗"]
  );
  assert.deepEqual(
    model.layers,
    ["rotaryRefuseChassis", "rotaryRefuseHopper", "rotaryRefuseDrum", "rotaryRefuseCab"]
  );
  assert.equal(model.grounded, true);
  assert.equal(model.uniformTargets, true);
  assertLosslessWebpParts(model, { checkExactDims: true, checkAlpha: true });
});

test("先装底盘或先装滚筒、车头与车尾投料斗，未装轮廓均清晰可见且不盖住正面部件", () => {
  // 先装行驶底盘：车头、旋转压缩滚筒与车尾投料斗轮廓均自动抬升清晰可见
  const chassisFirst = computeTargetLayerStates(model, new Set(["rotaryRefuseChassis"]));
  assert.equal(chassisFirst.targets.get("rotaryRefuseCab").layerTarget, true);
  assert.equal(chassisFirst.targets.get("rotaryRefuseDrum").layerTarget, true);
  assert.equal(chassisFirst.targets.get("rotaryRefuseHopper").layerTarget, true);

  // 先装车头、旋转压缩滚筒与车尾投料斗：行驶底盘轮廓留在后方不遮挡任何正面已装组件
  const upperFirst = computeTargetLayerStates(
    model,
    new Set(["rotaryRefuseCab", "rotaryRefuseDrum", "rotaryRefuseHopper"])
  );
  assert.equal(upperFirst.targets.get("rotaryRefuseChassis").layerTarget, false);
  assert.equal(upperFirst.targets.get("rotaryRefuseChassis").foregroundTarget, false);
});

test("滚筒式垃圾车整车与四个部件均使用项目原音色 24 kHz 语音", () => {
  assertProjectVoiceLines(model, { minLength: 15 });
});
