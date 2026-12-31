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

const model = catalog.find((v) => v.id === "bale-loader-tractor");

test("前装抱草拖拉机是农用车辆分类中的第122号，紧随四履带重型拖拉机之后", () => {
  assert.ok(model, "bale-loader-tractor missing from catalog");
  assert.equal(model.number, 122);
  assert.equal(catalog.indexOf(model), 121);
  assertGroupFollows("farm", "quad-track-tractor", "bale-loader-tractor");
  assertCacheVersionSynced();
});

test("前装抱草拖拉机四个完整机械部件按实物坐标对齐且为无损透明 WebP", () => {
  assert.deepEqual(
    model.parts.map((p) => p.name),
    ["拖拉机底盘", "驾驶室", "前装载臂", "抱草爪和圆草捆"]
  );
  assert.deepEqual(
    model.layers,
    ["baleLoadCab", "baleLoadBase", "baleLoadArm", "baleLoadBale"]
  );
  assert.equal(model.grounded, true);
  assert.equal(model.uniformTargets, true);
  assertLosslessWebpParts(model, { checkExactDims: true, checkAlpha: true });
});

test("宝蓝车罩局部前景遮罩仅在底盘与前装载臂均装上时生效，正反拼装顺序轮廓清晰", () => {
  // 先装拖拉机底盘：前景遮罩尚未激活，前装载臂轮廓抬升在车罩前方清晰可见
  const baseFirst = computeTargetLayerStates(model, new Set(["baleLoadBase"]));
  assert.equal(baseFirst.showFront, false);
  assert.equal(baseFirst.targets.get("baleLoadArm").layerTarget, true);
  assert.equal(baseFirst.targets.get("baleLoadCab").layerTarget, false);

  // 底盘 + 前装载臂均已装上：激活车罩局部前景遮罩，抱草爪和圆草捆轮廓仍在最前方清晰可见
  const baseAndArm = computeTargetLayerStates(
    model,
    new Set(["baleLoadBase", "baleLoadArm"])
  );
  assert.equal(baseAndArm.showFront, true);
  assert.equal(baseAndArm.targets.get("baleLoadBale").layerTarget, true);

  // 先装前装载臂与抱草爪和圆草捆：拖拉机底盘轮廓留在后方不遮挡前装载臂与圆草捆
  const frontFirst = computeTargetLayerStates(
    model,
    new Set(["baleLoadArm", "baleLoadBale"])
  );
  assert.equal(frontFirst.showFront, false);
  assert.equal(frontFirst.targets.get("baleLoadBase").layerTarget, false);
  assert.equal(frontFirst.targets.get("baleLoadBase").foregroundTarget, false);
});

test("前装抱草拖拉机整车与四个部件均使用项目原音色 24 kHz 语音", () => {
  assertProjectVoiceLines(model, { minLength: 15 });
});
