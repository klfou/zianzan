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

const model = catalog.find((v) => v.id === "cold-milling-machine");

test("路面冷铣刨机是工程车辆分类中的第128号，紧随塔式起重机之后", () => {
  assert.ok(model, "cold-milling-machine missing from catalog");
  assert.equal(model.number, 128);
  assert.equal(catalog.indexOf(model), 127);
  assertGroupFollows("construction", "tower-crane", "cold-milling-machine");
  assertCacheVersionSynced();
});

test("路面冷铣刨机四个完整机械部件按实物坐标对齐且为无损透明 WebP", () => {
  assert.deepEqual(
    model.parts.map((p) => p.name),
    ["四履带行走架", "铣刨滚筒箱", "机身与驾驶台", "前伸出料输送带"]
  );
  assert.deepEqual(
    model.layers,
    ["coldMillTracks", "coldMillDrum", "coldMillConveyor", "coldMillBody"]
  );
  assert.equal(model.grounded, true);
  assert.equal(model.uniformTargets, true);
  assertLosslessWebpParts(model, { checkExactDims: true, checkAlpha: true });
});

test("先装履带行走架或先装机身与驾驶台，未装轮廓均清晰可见且不盖住正面部件", () => {
  // 先装四履带行走架：铣刨滚筒箱与机身轮廓均自动抬升清晰可见
  const tracksFirst = computeTargetLayerStates(model, new Set(["coldMillTracks"]));
  assert.equal(tracksFirst.targets.get("coldMillDrum").layerTarget, true);
  assert.equal(tracksFirst.targets.get("coldMillBody").layerTarget, true);

  // 先装机身与驾驶台：下层履带、铣刨滚筒箱与前伸输送带轮廓留在后方不遮挡机身
  const bodyFirst = computeTargetLayerStates(model, new Set(["coldMillBody"]));
  assert.equal(bodyFirst.targets.get("coldMillTracks").layerTarget, false);
  assert.equal(bodyFirst.targets.get("coldMillDrum").layerTarget, false);
  assert.equal(bodyFirst.targets.get("coldMillConveyor").layerTarget, false);
  assert.equal(bodyFirst.targets.get("coldMillConveyor").foregroundTarget, false);
});

test("路面冷铣刨机整车与四个部件均使用项目原音色 24 kHz 语音", () => {
  assertProjectVoiceLines(model, { minLength: 15 });
});
