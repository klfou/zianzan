import CoreGraphics
import UIKit

struct AlphaMask {
    let width: Int
    let height: Int
    let alpha: [UInt8]

    func isOpaque(x: Int, y: Int, threshold: UInt8 = 64) -> Bool {
        guard x >= 0, x < width, y >= 0, y < height else { return false }
        return alpha[y * width + x] > threshold
    }
}

/// Pure 1:1 Swift port of dist/puzzle/modules/hit-test.mjs.
/// Keeps masks scoped to the active vehicle so 3 GB iPad 8 RAM stays flat.
final class HitTestEngine {
    private var masksByPartId: [String: AlphaMask] = [:]
    private var anchorCache: [String: CGPoint] = [:]

    func reset() {
        masksByPartId.removeAll()
        anchorCache.removeAll()
    }

    func mask(for partId: String, image: UIImage?) -> AlphaMask? {
        if let cached = masksByPartId[partId] {
            return cached
        }
        guard let cgImage = image?.cgImage else { return nil }
        let mask = Self.buildAlphaMask(from: cgImage)
        if let mask = mask {
            masksByPartId[partId] = mask
        }
        return mask
    }

    static func buildAlphaMask(from cgImage: CGImage, maxDim: Int = 384) -> AlphaMask? {
        let srcW = cgImage.width
        let srcH = cgImage.height
        guard srcW > 0, srcH > 0 else { return nil }

        let scale = min(1.0, Double(maxDim) / Double(max(srcW, srcH)))
        let width = max(1, Int(round(Double(srcW) * scale)))
        let height = max(1, Int(round(Double(srcH) * scale)))

        var rgba = [UInt8](repeating: 0, count: width * height * 4)
        let colorSpace = CGColorSpaceCreateDeviceRGB()
        let bitmapInfo = CGImageAlphaInfo.premultipliedLast.rawValue | CGBitmapInfo.byteOrder32Big.rawValue

        guard let ctx = CGContext(
            data: &rgba,
            width: width,
            height: height,
            bitsPerComponent: 8,
            bytesPerRow: width * 4,
            space: colorSpace,
            bitmapInfo: bitmapInfo
        ) else {
            return nil
        }

        // Flip vertical axis so row 0 corresponds to top edge (matching HTML Canvas coordinates)
        ctx.clear(CGRect(x: 0, y: 0, width: width, height: height))
        ctx.translateBy(x: 0, y: CGFloat(height))
        ctx.scaleBy(x: 1.0, y: -1.0)
        ctx.draw(cgImage, in: CGRect(x: 0, y: 0, width: width, height: height))

        var alpha = [UInt8](repeating: 0, count: width * height)
        for idx in 0..<(width * height) {
            alpha[idx] = rgba[idx * 4 + 3]
        }
        return AlphaMask(width: width, height: height, alpha: alpha)
    }

    func pointCoveredByFrontInstalled(
        model: Vehicle,
        placed: Set<String>,
        partObj: VehiclePart,
        nx: Double,
        ny: Double,
        imageProvider: (String) -> UIImage?
    ) -> Bool {
        guard let myIdx = model.layers.firstIndex(of: partObj.id) else { return false }
        let gx = partObj.x + partObj.w * nx
        let gy = partObj.y + partObj.h * ny

        if myIdx + 1 >= model.layers.count { return false }
        for j in (myIdx + 1)..<model.layers.count {
            let fid = model.layers[j]
            guard placed.contains(fid),
                  let fp = model.part(id: fid),
                  gx >= fp.x, gx <= fp.x + fp.w,
                  gy >= fp.y, gy <= fp.y + fp.h,
                  let fMask = mask(for: fid, image: imageProvider(fid)) else {
                continue
            }
            let fx = Int(floor(((gx - fp.x) / fp.w) * Double(fMask.width)))
            let fy = Int(floor(((gy - fp.y) / fp.h) * Double(fMask.height)))
            if fMask.isOpaque(x: fx, y: fy) {
                return true
            }
        }
        return false
    }

    /// Computes the best exposed solid pixel anchor inside a part for the "+" tap button and sparks.
    func partAnchor(
        model: Vehicle,
        placed: Set<String>,
        id: String,
        imageProvider: (String) -> UIImage?
    ) -> CGPoint {
        guard let pObj = model.part(id: id),
              let mask = mask(for: id, image: imageProvider(id)) else {
            return CGPoint(x: 0.5, y: 0.5)
        }

        let myIdx = model.layers.firstIndex(of: id) ?? 0
        let frontKey: String
        if myIdx + 1 < model.layers.count {
            frontKey = model.layers[(myIdx + 1)...].filter { placed.contains($0) }.joined(separator: ",")
        } else {
            frontKey = ""
        }
        let cacheKey = "\(id)|\(frontKey)"
        if let cached = anchorCache[cacheKey] {
            return cached
        }

        let w = mask.width
        let h = mask.height
        let cx = w / 2
        let cy = h / 2

        var centerHit = false
        for dy in -2...2 where !centerHit {
            for dx in -2...2 where !centerHit {
                if mask.isOpaque(x: cx + dx, y: cy + dy) {
                    centerHit = true
                }
            }
        }

        let result: CGPoint
        if centerHit && !pointCoveredByFrontInstalled(
            model: model,
            placed: placed,
            partObj: pObj,
            nx: 0.5,
            ny: 0.5,
            imageProvider: imageProvider
        ) {
            result = CGPoint(x: 0.5, y: 0.5)
        } else {
            let step = max(1, min(w, h) / 40)
            var bestExposed: CGPoint?
            var bestExposedScore = Double.infinity
            var bestAny: CGPoint?
            var bestAnyScore = Double.infinity

            let offsets = [(-4, 0), (4, 0), (0, -4), (0, 4)]
            var y = 0
            while y < h {
                var x = 0
                while x < w {
                    if mask.isOpaque(x: x, y: y) {
                        var solid = 0
                        for (ox, oy) in offsets where mask.isOpaque(x: x + ox, y: y + oy) {
                            solid += 1
                        }
                        let nx = Double(x) / Double(w)
                        let ny = Double(y) / Double(h)
                        let dist = hypot(Double(x - cx) / Double(max(1, w)), Double(y - cy) / Double(max(1, h)))
                        let score = dist - Double(solid) * 0.015
                        if score < bestAnyScore {
                            bestAnyScore = score
                            bestAny = CGPoint(x: nx, y: ny)
                        }
                        if !pointCoveredByFrontInstalled(
                            model: model,
                            placed: placed,
                            partObj: pObj,
                            nx: nx,
                            ny: ny,
                            imageProvider: imageProvider
                        ) && score < bestExposedScore {
                            bestExposedScore = score
                            bestExposed = CGPoint(x: nx, y: ny)
                        }
                    }
                    x += step
                }
                y += step
            }
            result = bestExposed ?? bestAny ?? CGPoint(x: 0.5, y: 0.5)
        }

        anchorCache[cacheKey] = result
        return result
    }

    static func isNearTarget(
        point: CGPoint,
        grip: CGPoint,
        targetRect: CGRect
    ) -> Bool {
        let radius = max(44.0, min(82.0, max(targetRect.width, targetRect.height) * 0.28))
        let targetPoint = CGPoint(
            x: targetRect.minX + grip.x * targetRect.width,
            y: targetRect.minY + grip.y * targetRect.height
        )
        return hypot(point.x - targetPoint.x, point.y - targetPoint.y) <= radius
    }

    func touchesSelectedPart(
        partId: String,
        image: UIImage?,
        point: CGPoint,
        ghostRect: CGRect
    ) -> Bool {
        guard let mask = mask(for: partId, image: image),
              ghostRect.width > 0, ghostRect.height > 0 else {
            return false
        }
        let halo: CGFloat = 14.0
        guard point.x >= ghostRect.minX - halo,
              point.x <= ghostRect.maxX + halo,
              point.y >= ghostRect.minY - halo,
              point.y <= ghostRect.maxY + halo else {
            return false
        }

        let sx = CGFloat(mask.width) / ghostRect.width
        let sy = CGFloat(mask.height) / ghostRect.height
        let localX = point.x - ghostRect.minX
        let localY = point.y - ghostRect.minY

        let rowStart = max(0, Int(floor((localY - halo) * sy)))
        let rowEnd = min(mask.height, Int(ceil((localY + halo) * sy)))
        let colStart = max(0, Int(floor((localX - halo) * sx)))
        let colEnd = min(mask.width, Int(ceil((localX + halo) * sx)))

        guard rowStart < rowEnd, colStart < colEnd else { return false }
        for row in rowStart..<rowEnd {
            for col in colStart..<colEnd {
                if mask.isOpaque(x: col, y: row) {
                    return true
                }
            }
        }
        return false
    }
}
