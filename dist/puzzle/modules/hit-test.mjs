/**
 * Lightweight geometry hit-testing for fixed step-by-step assembly.
 * No offscreen canvas or pixel mask decoding needed at runtime:
 * non-center solid anchors are precomputed into `part.anchor` in model.json.
 */

export function partAnchor(part) {
  return Array.isArray(part?.anchor) ? part.anchor : [0.5, 0.5];
}

export function isNearTarget(clientX, clientY, drag, rect) {
  const radius = Math.max(44, Math.min(82, Math.max(rect.width, rect.height) * 0.28));
  return (
    Math.hypot(
      clientX - (rect.left + drag.gx * rect.width),
      clientY - (rect.top + drag.gy * rect.height)
    ) <= radius
  );
}

export function touchesActivePart(stage, activeId, x, y) {
  const ghost = stage.querySelector(`[data-ghost="${activeId}"]`);
  if (!ghost) return false;
  const rect = ghost.getBoundingClientRect();
  const halo = 20;
  return x >= rect.left - halo && x <= rect.right + halo && y >= rect.top - halo && y <= rect.bottom + halo;
}
