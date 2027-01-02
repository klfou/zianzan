import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { GROUPS, groupId, sceneClass } from "../dist/puzzle/modules/config.mjs";
import { filterGarageVehicles, sortVehiclesNewestFirst } from "../dist/puzzle/modules/garage.mjs";
import { isNearTarget, partAnchor } from "../dist/puzzle/modules/hit-test.mjs";
import {
  computeTargetLayerStates,
  getActiveStepId,
  getStepIndex,
} from "../dist/puzzle/modules/layers.mjs";
import {
  COMPLETE_VOICES,
  FASTER_VOICES,
  completionFeedback,
  pickPraiseVoice,
  readTiming,
  savedParts,
} from "../dist/puzzle/modules/storage.mjs";
import { assertCacheVersionSynced, catalog, loadDist } from "./helpers/puzzle-test-utils.mjs";

test("版本号在 app-version.txt、index.html、sw.js 与 config.mjs 之间完全一致", () => {
  assertCacheVersionSynced();
  const sw = loadDist("sw.js").toString();
  for (const mod of ["config", "voice", "sfx", "storage", "layers", "hit-test", "garage", "workshop"]) {
    assert.ok(sw.includes(`./puzzle/modules/${mod}.mjs`), `sw.js missing module ${mod}`);
  }
});

test("核心拼装引擎零单车硬编码，且不再保留旧版遮挡补丁与单车特判", () => {
  const layersSrc = loadDist("puzzle/modules/layers.mjs").toString();
  const workshopSrc = loadDist("puzzle/modules/workshop.mjs").toString();
  const hitTestSrc = loadDist("puzzle/modules/hit-test.mjs").toString();
  assert.doesNotMatch(layersSrc, /model\.id\s*===/);
  assert.doesNotMatch(workshopSrc, /model\.id\s*===/);
  assert.doesNotMatch(hitTestSrc, /getImageData|createElement\(["']canvas["']\)/);
});

test("vehicles.json 保持精简，全部137辆车无历史遗留字段且具备合法分组与 model.json", () => {
  const validGroups = new Set(GROUPS.map((g) => g.id));
  assert.equal(catalog.length, 137);
  for (let i = 0; i < catalog.length; i++) {
    const v = catalog[i];
    assert.equal(v.number, i + 1);
    for (const dead of ["voiceLines", "foregroundTargets", "interiorTargets", "uniformTargets", "guide", "completedView"]) {
      assert.equal(v[dead], undefined, `${v.id} should not carry unused field ${dead}`);
    }
    assert.ok(validGroups.has(groupId(v)), `${v.id} has invalid group ${v.group}`);
    if (v.scene) assert.equal(sceneClass(v), ` scene-${v.scene}`);
    else assert.equal(sceneClass(v), "");
    assert.ok(
      existsSync(new URL(`../dist/puzzle/${v.id}/model.json`, import.meta.url)),
      `${v.id} missing unified model.json`
    );
  }
});

test("固定步骤引擎按 model.parts 从左到右依次推进，每一步仅高亮当前待拼轮廓", () => {
  for (const v of catalog) {
    const placed = new Set();
    for (let step = 0; step < v.parts.length; step++) {
      const expectedId = v.parts[step].id;
      assert.equal(getActiveStepId(v, placed), expectedId, `${v.id} step ${step} active id`);
      assert.equal(getStepIndex(v, placed), step, `${v.id} step ${step} index`);

      const state = computeTargetLayerStates(v, placed);
      assert.equal(state.activeStepId, expectedId);
      assert.equal(state.targets.size, v.parts.length - step);

      for (const [id, flags] of state.targets) {
        assert.deepEqual(
          flags,
          id === expectedId ? { isCurrent: true, isFuture: false } : { isCurrent: false, isFuture: true }
        );
      }
      placed.add(expectedId);
    }

    assert.equal(getActiveStepId(v, placed), null);
    assert.equal(getStepIndex(v, placed), v.parts.length);
    assert.equal(computeTargetLayerStates(v, placed).targets.size, 0);
  }
});

test("恢复旧版乱序存档时，自动以最早未装的一步作为当前步骤继续拼装", () => {
  const exc = catalog.find((v) => v.id === "excavator");
  const outOfOrder = new Set([exc.parts[2].id]);
  assert.equal(getActiveStepId(exc, outOfOrder), exc.parts[0].id);
  outOfOrder.add(exc.parts[0].id);
  assert.equal(getActiveStepId(exc, outOfOrder), exc.parts[1].id);
  outOfOrder.add(exc.parts[1].id);
  assert.equal(getActiveStepId(exc, outOfOrder), exc.parts[3].id);
});

test("保留的15辆车通用 foreground 局部遮罩仅在两个互锁件均装上时激活，且 part 位于 withPart 之前", () => {
  const fgVehicles = catalog.filter((v) => v.foreground);
  assert.equal(fgVehicles.length, 15);
  for (const v of fgVehicles) {
    const { part, withPart } = v.foreground;
    assert.ok(
      v.layers.indexOf(part) < v.layers.indexOf(withPart),
      `${v.id}: foreground.part (${part}) must precede withPart (${withPart}) in layers`
    );
    assert.equal(computeTargetLayerStates(v, new Set()).showFront, false);
    assert.equal(computeTargetLayerStates(v, new Set([part])).showFront, false);
    assert.equal(computeTargetLayerStates(v, new Set([withPart])).showFront, false);
    assert.equal(computeTargetLayerStates(v, new Set([part, withPart])).showFront, true);
  }
});

test("轻量几何命中与预计算锚点行为正确", () => {
  assert.deepEqual(partAnchor({ id: "plain" }), [0.5, 0.5]);
  assert.deepEqual(partAnchor({ id: "custom", anchor: [0.32, 0.41] }), [0.32, 0.41]);
  const rect = { left: 100, top: 100, width: 200, height: 100 };
  assert.equal(isNearTarget(200, 150, { gx: 0.5, gy: 0.5 }, rect), true);
  assert.equal(isNearTarget(360, 360, { gx: 0.5, gy: 0.5 }, rect), false);
});

test("历史旧版零件存档迁移与计时反馈保持兼容", () => {
  const wind = catalog.find((v) => v.id === "wind-turbine");
  const migratedWind = savedParts(wind, JSON.stringify({ parts: ["windGenTower", "windGenRotor"] }));
  for (const id of ["windGenSupport", "windGenTopBlade", "windGenLeftBlade", "windGenRightBlade"]) {
    assert.ok(migratedWind.has(id), `wind-turbine migration missing ${id}`);
  }

  const sprinkler = catalog.find((v) => v.id === "sprinkler-truck");
  const migratedSprinkler = savedParts(
    sprinkler,
    JSON.stringify({ partCount: 3, parts: ["sprinklerCab", "sprinklerTank", "sprinklerDeck"] })
  );
  assert.ok(migratedSprinkler.has("sprinklerJets"));

  const dozer = catalog.find((v) => v.id === "crawler-dozer");
  const migratedDozer = savedParts(dozer, JSON.stringify({ parts: ["crawlerDozerBase"] }));
  assert.ok(migratedDozer.has("crawlerDozerEngine"));

  assert.deepEqual(readTiming(JSON.stringify({ timing: { elapsedMs: 1200, seconds: 15, previousSeconds: 20 } })), {
    elapsedMs: 1200,
    seconds: 15,
    previousSeconds: 20,
  });
  assert.equal(completionFeedback({ seconds: 12, previousSeconds: 18 }).voice, "puzzleFaster");
  assert.equal(completionFeedback({ seconds: 17, previousSeconds: 18 }).voice, "puzzleSteady");
  assert.equal(completionFeedback({ seconds: 25, previousSeconds: 18 }).voice, "puzzleCareful");
});

test("全部12条完成夸奖语音均为 24 kHz 原音色 WAV 且随机轮播避免连续重复", () => {
  const allClips = [...COMPLETE_VOICES, ...FASTER_VOICES, "puzzleSteady", "puzzleCareful"];
  assert.equal(allClips.length, 12);
  for (const clip of allClips) {
    const wav = loadDist(`puzzle/audio/${clip}.wav`);
    assert.equal(wav.subarray(8, 16).toString(), "WAVEfmt ", `${clip}.wav must be WAV`);
    assert.deepEqual(
      [wav.readUInt16LE(20), wav.readUInt16LE(22), wav.readUInt32LE(24), wav.readUInt16LE(34)],
      [1, 1, 24000, 16],
      `${clip}.wav must be 24 kHz 16-bit mono PCM`
    );
  }

  let prev = null;
  for (let i = 0; i < 30; i++) {
    const picked = pickPraiseVoice(COMPLETE_VOICES, prev, () => (i * 0.37) % 1);
    assert.ok(COMPLETE_VOICES.includes(picked));
    assert.notEqual(picked, prev, "must not repeat the same praise clip twice in a row");
    prev = picked;
  }
  assert.equal(pickPraiseVoice(FASTER_VOICES, "puzzleFaster"), "puzzleFaster2");
  assert.equal(pickPraiseVoice(FASTER_VOICES, "puzzleFaster2"), "puzzleFaster");
});

test("图鉴默认全部与各分类统一按最新编号倒序排列，并支持状态筛选与车名/编号搜索", () => {
  const allNewest = sortVehiclesNewestFirst(catalog);
  assert.equal(allNewest.length, catalog.length);
  assert.equal(allNewest[0].number, catalog.length);
  assert.equal(allNewest.at(-1).number, 1);

  const rescueNewest = sortVehiclesNewestFirst(catalog, "rescue");
  assert.equal(rescueNewest[0].id, "heavy-rescue-fire-truck");
  assert.equal(rescueNewest[1].id, "airport-crash-tender");
  assert.equal(rescueNewest.at(-1).id, "fire-water-tender");

  const constructionNewest = sortVehiclesNewestFirst(catalog, "construction");
  assert.equal(constructionNewest[0].id, "cold-milling-machine");
  assert.equal(constructionNewest[1].id, "tower-crane");

  const straddle = catalog.find((v) => v.id === "port-straddle-carrier");
  const byNum = filterGarageVehicles(allNewest, { query: String(straddle.number) });
  assert.equal(byNum.length, 1);
  assert.equal(byNum[0].id, "port-straddle-carrier");

  const byName = filterGarageVehicles(allNewest, { query: "塔式" });
  assert.ok(byName.some((v) => v.id === "tower-crane"));

  const doneIds = new Set(["port-straddle-carrier", "tower-crane"]);
  const countSaved = (v) => (doneIds.has(v.id) ? v.parts.length : 0);
  const doneOnly = filterGarageVehicles(allNewest, { filter: "done", countSaved });
  assert.deepEqual(doneOnly.map((v) => v.id), ["port-straddle-carrier", "tower-crane"]);
  const todoOnly = filterGarageVehicles(allNewest, { filter: "todo", countSaved });
  assert.equal(todoOnly.length, catalog.length - 2);
});
