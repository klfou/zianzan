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

const model = catalog.find((v) => v.id === "tower-crane");

test("塔式起重机是工程车辆分类中的第127号，紧随履带式露天采矿机之后", () => {
  assert.ok(model, "tower-crane missing from catalog");
  assert.equal(model.number, 127);
  assert.equal(catalog.indexOf(model), 126);
  assertGroupFollows("construction", "surface-miner", "tower-crane");
  assertCacheVersionSynced();
});

test("塔式起重机五个完整机械部件按实物坐标对齐且为无损透明 WebP", () => {
  assert.deepEqual(
    model.parts.map((p) => p.name),
    ["压重底座", "桁架塔身", "驾驶室与平衡臂", "起重长臂", "小车与吊钩"]
  );
  assert.deepEqual(
    model.layers,
    ["towerCraneBase", "towerCraneMast", "towerCraneJib", "towerCraneCab", "towerCraneHook"]
  );
  assert.equal(model.grounded, true);
  assert.equal(model.uniformTargets, true);
  assertLosslessWebpParts(model, { checkExactDims: true, checkAlpha: true });
});

test("先装底座和塔身，或先装驾驶室与小车吊钩，未装轮廓均清晰可见且不盖住正面部件", () => {
  // 先装底座、塔身和起重长臂：驾驶室与小车吊钩轮廓自动抬升清晰可见
  const lowerFirst = computeTargetLayerStates(
    model,
    new Set(["towerCraneBase", "towerCraneMast", "towerCraneJib"])
  );
  assert.equal(lowerFirst.targets.get("towerCraneCab").layerTarget, true);
  assert.equal(lowerFirst.targets.get("towerCraneHook").layerTarget, true);

  // 先装驾驶室与平衡臂、小车与吊钩：后层底座、塔身与长臂轮廓留在后方不遮挡正面已装组件
  const upperFirst = computeTargetLayerStates(
    model,
    new Set(["towerCraneCab", "towerCraneHook"])
  );
  assert.equal(upperFirst.targets.get("towerCraneBase").layerTarget, false);
  assert.equal(upperFirst.targets.get("towerCraneMast").layerTarget, false);
  assert.equal(upperFirst.targets.get("towerCraneJib").layerTarget, false);
  assert.equal(upperFirst.targets.get("towerCraneJib").foregroundTarget, false);
});

test("塔式起重机整车与五个部件均使用项目原音色 24 kHz 语音", () => {
  assertProjectVoiceLines(model, { minLength: 15 });
});
