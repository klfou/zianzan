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

const model = catalog.find((v) => v.id === "airport-crash-tender");

test("机场泡沫消防车是消防救援分类中的第129号，紧随高喷消防车之后", () => {
  assert.ok(model, "airport-crash-tender missing from catalog");
  assert.equal(model.number, 129);
  assert.equal(catalog.indexOf(model), 128);
  assertGroupFollows("rescue", "water-tower-engine", "airport-crash-tender");
  assertCacheVersionSynced();
});

test("机场泡沫消防车四个完整机械部件按实物坐标对齐且为无损透明 WebP", () => {
  assert.deepEqual(
    model.parts.map((p) => p.name),
    ["六轮越野底盘", "全景斜坡驾驶舱", "泡沫水罐车厢", "车顶穿刺泡沫炮"]
  );
  assert.deepEqual(
    model.layers,
    ["arffChassis", "arffTank", "arffCab", "arffBoom"]
  );
  assert.equal(model.grounded, true);
  assert.equal(model.uniformTargets, true);
  assertLosslessWebpParts(model, { checkExactDims: true, checkAlpha: true });
});

test("先装底盘或先装驾驶舱、水罐车厢与车顶泡沫炮，未装轮廓均清晰可见且不盖住正面部件", () => {
  // 先装六轮越野底盘：全景斜坡驾驶舱与泡沫水罐车厢轮廓自动抬升清晰可见
  const chassisFirst = computeTargetLayerStates(model, new Set(["arffChassis"]));
  assert.equal(chassisFirst.targets.get("arffCab").layerTarget, true);
  assert.equal(chassisFirst.targets.get("arffTank").layerTarget, true);

  // 先装驾驶舱、水罐车厢与车顶泡沫炮：六轮越野底盘轮廓留在后方不遮挡正面已装部件
  const upperFirst = computeTargetLayerStates(
    model,
    new Set(["arffCab", "arffTank", "arffBoom"])
  );
  assert.equal(upperFirst.targets.get("arffChassis").layerTarget, false);
  assert.equal(upperFirst.targets.get("arffChassis").foregroundTarget, false);
});

test("机场泡沫消防车整车与四个部件均使用项目原音色 24 kHz 语音", () => {
  assertProjectVoiceLines(model, { minLength: 15 });
});
