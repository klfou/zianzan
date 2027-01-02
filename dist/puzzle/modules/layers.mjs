/**
 * Fixed step-by-step puzzle layer engine (zero per-vehicle special cases).
 *
 * Rules:
 * - Assembly follows `model.parts` strictly from left to right (first unplaced part is active).
 * - Installed parts and the active-step ghost sit at z-index: 1 in `model.layers` DOM order.
 * - Future unplaced ghosts sit at z-index: 0 as a faint whole-vehicle reference outline.
 * - Optional `model.foreground` local clip mask sits directly after `foreground.withPart`
 *   in DOM order and shows only when both `foreground.part` and `foreground.withPart` are placed.
 */

export function getActiveStepId(model, placed) {
  for (const part of model.parts) {
    if (!placed.has(part.id)) return part.id;
  }
  return null;
}

export function getStepIndex(model, placed) {
  const idx = model.parts.findIndex((part) => !placed.has(part.id));
  return idx === -1 ? model.parts.length : idx;
}

export function computeTargetLayerStates(model, placed) {
  const activeStepId = getActiveStepId(model, placed);
  const targets = new Map();

  const showFront = Boolean(
    model.foreground && placed.has(model.foreground.part) && placed.has(model.foreground.withPart)
  );

  for (const id of model.layers) {
    if (placed.has(id)) continue;
    const isCurrent = id === activeStepId;
    targets.set(id, { isCurrent, isFuture: !isCurrent });
  }

  return { activeStepId, showFront, targets };
}

export function syncModelLayers(stage, model, placed) {
  const state = computeTargetLayerStates(model, placed);

  const frontEl = stage.querySelector("[data-front]");
  if (frontEl) frontEl.hidden = !state.showFront;

  for (const [id, flags] of state.targets) {
    const target = stage.querySelector(`[data-ghost="${id}"]`);
    if (!target) continue;
    target.classList.toggle("ghost-current", flags.isCurrent);
    target.classList.toggle("ghost-future", flags.isFuture);
  }

  return state;
}
