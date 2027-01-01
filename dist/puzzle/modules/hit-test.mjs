const hitMasks = new WeakMap();
const anchorCache = new WeakMap();

export function getPartMask(image) {
  if (!image?.naturalWidth) return null;
  let mask = hitMasks.get(image);
  if (!mask) {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 384 / Math.max(image.naturalWidth, image.naturalHeight));
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    mask = context.getImageData(0, 0, canvas.width, canvas.height);
    hitMasks.set(image, mask);
  }
  return mask;
}

export function pointCoveredByFrontInstalled(stage, model, placed, partObj, nx, ny) {
  const myIdx = model.layers.indexOf(partObj.id);
  const gx = partObj.x + partObj.w * nx;
  const gy = partObj.y + partObj.h * ny;
  for (let j = myIdx + 1; j < model.layers.length; j++) {
    const fid = model.layers[j];
    if (!placed.has(fid)) continue;
    const fp = model.parts.find((p) => p.id === fid);
    if (!fp || gx < fp.x || gx > fp.x + fp.w || gy < fp.y || gy > fp.y + fp.h) continue;
    const fImg = stage.querySelector(`[data-mounted="${fid}"]`);
    const fMask = getPartMask(fImg);
    if (!fMask) continue;
    const fx = Math.floor(((gx - fp.x) / fp.w) * fMask.width);
    const fy = Math.floor(((gy - fp.y) / fp.h) * fMask.height);
    if (
      fx >= 0 &&
      fx < fMask.width &&
      fy >= 0 &&
      fy < fMask.height &&
      fMask.data[(fy * fMask.width + fx) * 4 + 3] > 64
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Find the best exposed solid pixel anchor inside a part for the "+" tap button and spark burst.
 * Results are cached per (image, mountedFrontLayersKey) so repeated clicks/sparks skip re-scanning.
 */
export function partAnchor(stage, model, placed, id) {
  const image = stage.querySelector(`[data-mounted="${id}"]`);
  if (!image?.naturalWidth) return [0.5, 0.5];
  const mask = getPartMask(image);
  if (!mask) return [0.5, 0.5];

  const myIdx = model.layers.indexOf(id);
  const frontKey = model.layers
    .slice(myIdx + 1)
    .filter((fid) => placed.has(fid))
    .join(",");

  let perImage = anchorCache.get(image);
  if (perImage?.has(frontKey)) {
    return perImage.get(frontKey);
  }

  const pObj = model.parts.find((p) => p.id === id);
  const { width: w, height: h, data } = mask;
  const cx = Math.floor(w / 2);
  const cy = Math.floor(h / 2);
  const opaque = (x, y) => x >= 0 && x < w && y >= 0 && y < h && data[(y * w + x) * 4 + 3] > 64;

  let centerHit = false;
  for (let dy = -2; dy <= 2 && !centerHit; dy++) {
    for (let dx = -2; dx <= 2 && !centerHit; dx++) {
      if (opaque(cx + dx, cy + dy)) centerHit = true;
    }
  }

  let result;
  if (centerHit && !pointCoveredByFrontInstalled(stage, model, placed, pObj, 0.5, 0.5)) {
    result = [0.5, 0.5];
  } else {
    const step = Math.max(1, Math.floor(Math.min(w, h) / 40));
    let bestExposed = null;
    let bestExposedScore = Infinity;
    let bestAny = null;
    let bestAnyScore = Infinity;
    for (let y = 0; y < h; y += step) {
      for (let x = 0; x < w; x += step) {
        if (!opaque(x, y)) continue;
        let solid = 0;
        for (const [ox, oy] of [[-4, 0], [4, 0], [0, -4], [0, 4]]) {
          if (opaque(x + ox, y + oy)) solid++;
        }
        const nx = x / w;
        const ny = y / h;
        const dist = Math.hypot((x - cx) / Math.max(1, w), (y - cy) / Math.max(1, h));
        const score = dist - solid * 0.015;
        if (score < bestAnyScore) {
          bestAnyScore = score;
          bestAny = [nx, ny];
        }
        if (!pointCoveredByFrontInstalled(stage, model, placed, pObj, nx, ny) && score < bestExposedScore) {
          bestExposedScore = score;
          bestExposed = [nx, ny];
        }
      }
    }
    result = bestExposed || bestAny || [0.5, 0.5];
  }

  if (!perImage) {
    perImage = new Map();
    anchorCache.set(image, perImage);
  }
  perImage.set(frontKey, result);
  return result;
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

export function touchesSelectedPart(stage, selectedId, x, y) {
  const image = stage.querySelector(`[data-mounted="${selectedId}"]`);
  const mask = getPartMask(image);
  const ghost = stage.querySelector(`[data-ghost="${selectedId}"]`);
  if (!ghost) return false;
  const rect = ghost.getBoundingClientRect();
  const halo = 20;
  if (x < rect.left - halo || x > rect.right + halo || y < rect.top - halo || y > rect.bottom + halo) {
    return false;
  }
  if (!mask) return true;
  const sx = mask.width / Math.max(1, rect.width);
  const sy = mask.height / Math.max(1, rect.height);
  const localX = x - rect.left;
  const localY = y - rect.top;
  for (let row = Math.max(0, Math.floor((localY - halo) * sy)); row < Math.min(mask.height, (localY + halo) * sy); row++) {
    for (let col = Math.max(0, Math.floor((localX - halo) * sx)); col < Math.min(mask.width, (localX + halo) * sx); col++) {
      if (mask.data[(row * mask.width + col) * 4 + 3] > 64) return true;
    }
  }
  // Allow tapping inside the interior of hollow/lattice parts (e.g., tower crane mast/jib, straddle frame).
  return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
}
