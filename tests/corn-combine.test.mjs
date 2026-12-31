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

const model = catalog.find((v) => v.id === "corn-combine");

test("玉米联合收割机是农用车辆分类中的第120号，紧随双胎重型拖拉机之后", () => {
  assert.ok(model, "corn-combine missing from catalog");
  assert.equal(model.number, 120);
  assert.equal(catalog.indexOf(model), 119);
  assertGroupFollows("farm", "dual-wheel-tractor", "corn-combine");
  assertCacheVersionSynced();
});

test("玉米联合收割机四个完整机械部件按实物坐标对齐且为无损透明 WebP", () => {
  assert.deepEqual(
    model.parts.map((p) => p.name),
    ["收割车身", "驾驶室", "玉米割台", "卸粮筒"]
  );
  assert.deepEqual(
    model.layers,
    ["cornHarvBody", "cornHarvCab", "cornHarvHeader", "cornHarvAuger"]
  );
  assert.equal(model.grounded, true);
  assert.equal(model.uniformTargets, true);
  assertLosslessWebpParts(model, { checkExactDims: true, checkAlpha: true });
});

test("先装车身或先装割台、驾驶室、卸粮筒，未装轮廓均清晰可见且不盖住正面已装件", () => {
  // 先装收割车身：驾驶室、玉米割台、卸粮筒三件轮廓均自动抬升到车身前方清晰可见
  const bodyFirst = computeTargetLayerStates(model, new Set(["cornHarvBody"]));
  assert.equal(bodyFirst.targets.get("cornHarvCab").layerTarget, true);
  assert.equal(bodyFirst.targets.get("cornHarvHeader").layerTarget, true);
  assert.equal(bodyFirst.targets.get("cornHarvAuger").layerTarget, true);

  // 先装玉米割台、驾驶室、卸粮筒：收割车身轮廓留在后方不遮挡任何正面已装组件
  const frontFirst = computeTargetLayerStates(
    model,
    new Set(["cornHarvCab", "cornHarvHeader", "cornHarvAuger"])
  );
  assert.equal(frontFirst.targets.get("cornHarvBody").layerTarget, false);
  assert.equal(frontFirst.targets.get("cornHarvBody").foregroundTarget, false);
});

test("玉米联合收割机整车与四个部件均使用项目原音色 24 kHz 语音", () => {
  assertProjectVoiceLines(model, { minLength: 15 });
});
