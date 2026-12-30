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

const model = catalog.find((v) => v.id === "fireboat");

test("消防船是特种船舶分类中第117号，紧随海底电缆铺设船之后", () => {
  assert.ok(model, "fireboat missing from catalog");
  assert.equal(model.number, 117);
  assert.equal(catalog.indexOf(model), 116);
  assertGroupFollows("marine", "cable-laying-vessel", "fireboat");
  assertCacheVersionSynced();
});

test("消防船四个完整机械部件按甲板安装位等比定位且互不遮挡", () => {
  assert.deepEqual(
    model.parts.map((p) => p.name),
    ["船体与甲板", "驾驶台", "消防水炮塔", "救援艇与吊架"]
  );
  assert.deepEqual(
    model.layers,
    ["fireboatHull", "fireboatBridge", "fireboatTower", "fireboatRescue"]
  );
  const [, bridge, tower, rescue] = model.parts;
  assert.ok(bridge.x + bridge.w < tower.x, "Bridge and Tower should not overlap horizontally");
  assert.ok(tower.x + tower.w < rescue.x, "Tower and Rescue boat should not overlap horizontally");
  assertLosslessWebpParts(model, { checkExactDims: true, checkAlpha: true });
});

test("先装船体或先装上层设备两种顺序下，未装提示均清晰可见且不遮挡已装上层件", () => {
  assert.equal(model.uniformTargets, true);

  // 先装船体与甲板：三个上层甲板组件轮廓自动抬升为 layerTarget，在甲板上方清晰可见
  const hullFirst = computeTargetLayerStates(model, new Set(["fireboatHull"]));
  for (const id of ["fireboatBridge", "fireboatTower", "fireboatRescue"]) {
    assert.equal(hullFirst.targets.get(id).layerTarget, true, `${id} should sit above mounted hull`);
    assert.equal(hullFirst.targets.get(id).foregroundTarget, false);
  }

  // 先装上层设备：船体与甲板轮廓保持在已装上层件下方，避免灰蓝剪影盖住正面设备
  const upperFirst = computeTargetLayerStates(
    model,
    new Set(["fireboatBridge", "fireboatTower", "fireboatRescue"])
  );
  assert.equal(upperFirst.targets.get("fireboatHull").layerTarget, false);
  assert.equal(upperFirst.targets.get("fireboatHull").foregroundTarget, false);
});

test("消防船整船与四个部件均使用项目固定音色 24 kHz 语音", () => {
  assertProjectVoiceLines(model, { minLength: 15 });
});
