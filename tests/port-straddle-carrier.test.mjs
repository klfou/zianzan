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

const model = catalog.find((v) => v.id === "port-straddle-carrier");

test("港口跨运车是特种车辆分类中的第132号，紧随重型道路清障车之后", () => {
  assert.ok(model, "port-straddle-carrier missing from catalog");
  assert.equal(model.number, 132);
  assert.equal(catalog.indexOf(model), 131);
  assertGroupFollows("special", "heavy-tow-truck", "port-straddle-carrier");
  assertCacheVersionSynced();
});

test("港口跨运车四个完整机械部件按实物坐标对齐且为无损透明 WebP", () => {
  assert.deepEqual(
    model.parts.map((p) => p.name),
    ["八轮行走底架", "门字形主车架", "高空驾驶室", "吊具与集装箱"]
  );
  assert.deepEqual(
    model.layers,
    ["straddleBogies", "straddleFrame", "straddleSpreader", "straddleCab"]
  );
  assert.equal(model.grounded, true);
  assert.equal(model.uniformTargets, true);
  assertLosslessWebpParts(model, { checkExactDims: true, checkAlpha: true });
});

test("先装底架与门字形主车架，或先装高空驾驶室与吊具集装箱，未装轮廓均清晰可见且不盖住正面部件", () => {
  // 先装八轮行走底架和门字形主车架：吊具与集装箱、高空驾驶室轮廓自动抬升清晰可见
  const frameFirst = computeTargetLayerStates(
    model,
    new Set(["straddleBogies", "straddleFrame"])
  );
  assert.equal(frameFirst.targets.get("straddleSpreader").layerTarget, true);
  assert.equal(frameFirst.targets.get("straddleCab").layerTarget, true);

  // 先装高空驾驶室与吊具集装箱：底架与门字形主车架轮廓留在后方不遮挡已装正面组件
  const frontFirst = computeTargetLayerStates(
    model,
    new Set(["straddleCab", "straddleSpreader"])
  );
  assert.equal(frontFirst.targets.get("straddleBogies").layerTarget, false);
  assert.equal(frontFirst.targets.get("straddleFrame").layerTarget, false);
  assert.equal(frontFirst.targets.get("straddleFrame").foregroundTarget, false);
});

test("港口跨运车整车与四个部件均使用项目原音色 24 kHz 语音", () => {
  assertProjectVoiceLines(model, { minLength: 15 });
});
