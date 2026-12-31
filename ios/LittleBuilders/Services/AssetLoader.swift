import Foundation
import ImageIO
import UIKit

/// Memory-safe WebP/PNG image loader tuned for iPad 8th Gen (3 GB RAM, iPadOS 14+).
/// Uses ImageIO native WebP decoding and downsampled thumbnails with bounded NSCache.
final class AssetLoader {
    static let shared = AssetLoader()

    private let thumbCache = NSCache<NSString, UIImage>()
    private let fullCache = NSCache<NSString, UIImage>()
    private let decodeQueue = DispatchQueue(label: "com.zianzan.littlebuilders.image", qos: .userInitiated, attributes: .concurrent)

    init() {
        // Keep image caches bounded to avoid memory pressure on 3 GB iPad 8
        thumbCache.totalCostLimit = 45 * 1024 * 1024
        thumbCache.countLimit = 180
        fullCache.totalCostLimit = 35 * 1024 * 1024
        fullCache.countLimit = 24
    }

    func url(forRelativePath relativePath: String, bundle: Bundle = .main) -> URL? {
        guard let resourceURL = bundle.resourceURL else { return nil }
        let cleaned = relativePath.hasPrefix("/") ? String(relativePath.dropFirst()) : relativePath
        let target = resourceURL.appendingPathComponent(cleaned)
        return FileManager.default.fileExists(atPath: target.path) ? target : nil
    }

    /// Loads a full-resolution image synchronously (for active workshop parts).
    func loadFullImage(relativePath: String, bundle: Bundle = .main) -> UIImage? {
        let key = relativePath as NSString
        if let cached = fullCache.object(forKey: key) {
            return cached
        }
        guard let fileURL = url(forRelativePath: relativePath, bundle: bundle),
              let image = decodeImage(at: fileURL, maxPixelSize: nil) else {
            return nil
        }
        fullCache.setObject(image, forKey: key, cost: estimatedBytes(of: image))
        return image
    }

    /// Loads a downsampled thumbnail asynchronously for showroom grids/hero previews.
    func loadThumbnail(
        relativePath: String,
        maxPixelSize: CGFloat,
        bundle: Bundle = .main,
        completion: @escaping (UIImage?) -> Void
    ) {
        let bucket = Int(ceil(maxPixelSize / 64.0) * 64.0)
        let key = "\(relativePath)#\(bucket)" as NSString
        if let cached = thumbCache.object(forKey: key) {
            completion(cached)
            return
        }
        decodeQueue.async { [weak self] in
            guard let self = self,
                  let fileURL = self.url(forRelativePath: relativePath, bundle: bundle),
                  let image = self.decodeImage(at: fileURL, maxPixelSize: CGFloat(bucket)) else {
                DispatchQueue.main.async { completion(nil) }
                return
            }
            self.thumbCache.setObject(image, forKey: key, cost: self.estimatedBytes(of: image))
            DispatchQueue.main.async { completion(image) }
        }
    }

    func clearWorkshopCache() {
        fullCache.removeAllObjects()
    }

    func clearMemoryCaches() {
        thumbCache.removeAllObjects()
        fullCache.removeAllObjects()
    }

    private func decodeImage(at url: URL, maxPixelSize: CGFloat?) -> UIImage? {
        let sourceOptions: [CFString: Any] = [kCGImageSourceShouldCache: false]
        guard let source = CGImageSourceCreateWithURL(url as CFURL, sourceOptions as CFDictionary) else {
            return UIImage(contentsOfFile: url.path)
        }
        if let maxPixel = maxPixelSize {
            let options: [CFString: Any] = [
                kCGImageSourceCreateThumbnailFromImageAlways: true,
                kCGImageSourceShouldCacheImmediately: true,
                kCGImageSourceCreateThumbnailWithTransform: true,
                kCGImageSourceThumbnailMaxPixelSize: maxPixel,
            ]
            if let cg = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary) {
                return UIImage(cgImage: cg)
            }
        }
        let fullOptions: [CFString: Any] = [kCGImageSourceShouldCacheImmediately: true]
        if let cg = CGImageSourceCreateImageAtIndex(source, 0, fullOptions as CFDictionary) {
            return UIImage(cgImage: cg)
        }
        return UIImage(contentsOfFile: url.path)
    }

    private func estimatedBytes(of image: UIImage) -> Int {
        guard let cg = image.cgImage else { return 1024 * 1024 }
        return cg.bytesPerRow * cg.height
    }
}
