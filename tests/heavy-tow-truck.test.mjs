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

const model = catalog.find((v) => v.id === "heavy-tow-truck");

test("重型道路清障车是特种车辆分类中的第131号，紧随扫雷工程车之后", () => {
  assert.ok(model, "heavy-tow-truck missing from catalog");
  assert.equal(model.number, 131);
  assert.equal(catalog.indexOf(model), 130);
  assertGroupFollows("special", "armored-clearance-vehicle", "heavy-tow-truck");
  assertCacheVersionSynced();
});

test("重型道路清障车五个完整机械部件按实物坐标对齐且为无损透明 WebP", () => {
  assert.deepEqual(
    model.parts.map((p) => p.name),
    ["三轴重型底盘", "清障车头", "器材工具厢", "重型救援吊臂", "车尾托举轮叉"]
  );
  assert.deepEqual(
    model.layers,
    ["towTruckFork", "towTruckChassis", "towTruckBody", "towTruckCab", "towTruckBoom"]
  );
  assert.equal(model.grounded, true);
  assert.equal(model.uniformTargets, true);
  assertLosslessWebpParts(model, { checkExactDims: true, checkAlpha: true });
});

test("先装底盘或先装车头、器材厢与救援吊臂，未装轮廓均清晰可见且不盖住正面部件", () => {
  // 先装三轴重型底盘：清障车头与器材工具厢轮廓自动抬升清晰可见
  const chassisFirst = computeTargetLayerStates(model, new Set(["towTruckChassis"]));
  assert.equal(chassisFirst.targets.get("towTruckCab").layerTarget, true);
  assert.equal(chassisFirst.targets.get("towTruckBody").layerTarget, true);

  // 先装车头、器材工具厢与重型救援吊臂：底盘与车尾托举轮叉轮廓留在后方不遮挡正面已装组件
  const upperFirst = computeTargetLayerStates(
    model,
    new Set(["towTruckCab", "towTruckBody", "towTruckBoom"])
  );
  assert.equal(upperFirst.targets.get("towTruckChassis").layerTarget, false);
  assert.equal(upperFirst.targets.get("towTruckChassis").foregroundTarget, false);
  assert.equal(upperFirst.targets.get("towTruckFork").layerTarget, false);
});

test("重型道路清障车整车与五个部件均使用项目原音色 24 kHz 语音", () => {
  assertProjectVoiceLines(model, { minLength: 15 });
});
