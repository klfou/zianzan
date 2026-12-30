const CUSTOM_MARINE_IDS = new Set(["polar-icebreaker", "cable-laying-vessel"]);

export function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/**
 * Compute pure layer visibility and z-order states for every unplaced ghost target.
 *
 * Rules:
 * - Installed parts sit at z-index: 1 in `model.layers` DOM order.
 * - Default ghosts sit below installed parts (z-index: auto).
 * - `interiorTargets[id] = host`: raises ghost to `interior-target` (z-index: 1) when `host`
 *   is mounted, keeping it above `host` and below later foreground layers.
 * - `foregroundTargets[id] = blockers[]`: when any blocker is mounted:
 *   - If an installed blocker sits ABOVE `id` in `model.layers`, raise ghost to
 *     `foreground-target` (z-index: 2, above occluding parts, below `.tap-target` z-index: 3).
 *   - Otherwise (only lower blockers are mounted), raise ghost to `layer-target` (z-index: 1)
 *     so it stays above those blockers without covering unrelated upper installed parts.
 * - Automatic fallback: if no explicit target rule applies and an overlapping lower layer
 *   (`j < i`) is mounted, apply `layer-target` (z-index: 1).
 */
export function computeTargetLayerStates(model, placed) {
  const partMap = new Map(model.parts.map((p) => [p.id, p]));
  const layerIndex = new Map(model.layers.map((id, idx) => [id, idx]));
  const customClasses = {};
  const targets = new Map();

  if (model.id === "polar-icebreaker") {
    customClasses["ice-hull-mounted"] = placed.has("iceHull");
    customClasses["ice-deck-mounted"] = placed.has("iceWorkDeck");
  }
  const hasCableHull = model.id === "cable-laying-vessel" && placed.has("cableShipHull");
  if (model.id === "cable-laying-vessel") {
    customClasses["cable-hull-mounted"] = hasCableHull;
  }

  const showFront = Boolean(
    model.foreground && placed.has(model.foreground.part) && placed.has(model.foreground.withPart)
  );
  const showCableLine = Boolean(
    hasCableHull && placed.has("cableShipCarousel") && placed.has("cableShipStern")
  );

  const customLayered = CUSTOM_MARINE_IDS.has(model.id);

  for (let i = 0; i < model.layers.length; i++) {
    const id = model.layers[i];
    if (placed.has(id)) continue;

    let layerTarget = false;
    let interiorTarget = false;
    let foregroundTarget = false;

    const interiorHost = model.interiorTargets?.[id];
    const fgBlockers = model.foregroundTargets?.[id];

    if (interiorHost) {
      interiorTarget = placed.has(interiorHost);
    }

    if (fgBlockers?.length) {
      const mountedBlockers = fgBlockers.filter((b) => placed.has(b));
      if (mountedBlockers.length) {
        const occludedByFront = mountedBlockers.some((b) => (layerIndex.get(b) ?? -1) > i);
        if (occludedByFront) {
          foregroundTarget = true;
          if (!model.uniformTargets) interiorTarget = true;
        } else {
          layerTarget = true;
        }
      }
    } else if (!customLayered && !interiorHost) {
      const p = partMap.get(id);
      for (let j = 0; j < i; j++) {
        const lowerId = model.layers[j];
        if (placed.has(lowerId) && rectsOverlap(p, partMap.get(lowerId))) {
          layerTarget = true;
          break;
        }
      }
    }

    targets.set(id, { layerTarget, interiorTarget, foregroundTarget });
  }

  return { customClasses, showFront, showCableLine, targets };
}

export function syncModelLayers(stage, model, placed) {
  const state = computeTargetLayerStates(model, placed);

  for (const [cls, active] of Object.entries(state.customClasses)) {
    stage.classList.toggle(cls, active);
  }
  const frontEl = stage.querySelector("[data-front]");
  if (frontEl) frontEl.hidden = !state.showFront;

  const cableLine = stage.querySelector("[data-cable-line]");
  if (cableLine) cableLine.toggleAttribute("hidden", !state.showCableLine);

  for (const [id, flags] of state.targets) {
    const target = stage.querySelector(`[data-ghost="${id}"]`);
    if (!target) continue;
    target.classList.toggle("layer-target", flags.layerTarget);
    target.classList.toggle("interior-target", flags.interiorTarget);
    target.classList.toggle("foreground-target", flags.foregroundTarget);
  }
}
