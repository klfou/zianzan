import assert from "node:assert/strict";
import test from "node:test";
import { GROUPS } from "../dist/puzzle/modules/config.mjs";
import { computeTargetLayerStates } from "../dist/puzzle/modules/layers.mjs";
import {
  assertCacheVersionSynced,
  assertLosslessWebpParts,
  assertProjectVoiceLines,
  catalog,
  groupOrder,
  loadDist,
} from "./helpers/puzzle-test-utils.mjs";

const ship = catalog.find((v) => v.id === "polar-icebreaker");

test("第115号在独立的特种船舶分类中", () => {
  assert.equal(ship.number, 115);
  const marine = GROUPS.find((g) => g.id === "marine");
  assert.equal(marine?.name, "特种船舶");
  assert.equal(marine?.unit, "艘");
  assert.equal(groupOrder("marine")[0], "polar-icebreaker");
  assertCacheVersionSynced();
});

test("船体和作业甲板各保留整块，白色直升机机库为第五种独立部件", () => {
  assert.deepEqual(
    ship.parts.map((p) => p.name),
    ["船体", "驾驶台", "作业甲板", "直升机机库", "甲板吊机"]
  );
  assert.deepEqual(ship.layers, ["iceHull", "iceBridge", "iceWorkDeck", "iceHangar", "iceCrane"]);
  assert.equal(ship.completedView, undefined);
  const rect = (id) => ship.parts.find((p) => p.id === id);
  const hull = rect("iceHull");
  const deck = rect("iceWorkDeck");
  const hangar = rect("iceHangar");
  assert.equal(hull.w, ship.width);
  assert.ok(deck.x + deck.w > ship.width * 0.98 && deck.w > ship.width * 0.45);
  assert.ok(hangar.x > deck.x && hangar.x + hangar.w < deck.x + deck.w);
  assert.deepEqual([ship.foreground.part, ship.foreground.withPart], ["iceHull", "iceWorkDeck"]);
  assertLosslessWebpParts(ship, { checkExactDims: true });
});

test("甲板和机库、吊机的提示各在对应承载面上，已装部件不被其他提示盖住", () => {
  assert.equal(ship.uniformTargets, true);
  assert.equal(ship.foregroundTargets, undefined);
  assert.equal(computeTargetLayerStates(ship, new Set(["iceHull"])).customClasses["ice-hull-mounted"], true);
  assert.equal(computeTargetLayerStates(ship, new Set(["iceWorkDeck"])).customClasses["ice-deck-mounted"], true);
  const css = loadDist("puzzle/game.css").toString();
  assert.match(css, /\.icebreaker-workshop\.ice-hull-mounted \[data-ghost="iceWorkDeck"\]\s*\{\s*z-index: 2;\s*clip-path: polygon/);
  for (const id of ["iceHangar", "iceCrane"]) {
    assert.ok(css.includes('.icebreaker-workshop.ice-deck-mounted [data-ghost="' + id + '"]'));
  }
  for (const id of ["iceBridge", "iceHangar", "iceCrane"]) {
    assert.ok(css.includes('.icebreaker-workshop:not(.finished) .installed[data-mounted="' + id + '"]'));
  }
  assert.match(css, /\.icebreaker-workshop \.tap-target\s*\{\s*z-index: 5/);
});

test("整船和五块零件各有一段固定的 24 kHz PCM 项目语音", () => {
  assertProjectVoiceLines(ship);
});

test("同一套拼位用于所有中间状态，甲板和机库落点未移动", () => {
  const coords = (id) => {
    const p = ship.parts.find((x) => x.id === id);
    return [p.x, p.y];
  };
  assert.deepEqual(coords("iceHull"), [0, 252]);
  assert.deepEqual(coords("iceWorkDeck"), [653, 212]);
  assert.deepEqual(coords("iceHangar"), [952, 186]);
});
