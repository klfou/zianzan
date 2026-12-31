import Foundation
import UIKit

struct VehiclePart: Codable, Equatable {
    let id: String
    let name: String
    let file: String
    let x: Double
    let y: Double
    let w: Double
    let h: Double
}

struct ForegroundMask: Codable, Equatable {
    let part: String
    let withPart: String
    let insetPercent: [Double]?
    let fraction: Double?
    let heightFraction: Double?
    let outline: [[Double]]?
}

struct Vehicle: Codable, Equatable {
    let id: String
    let number: Int
    let name: String
    let intro: String
    let introText: String?
    let group: String?
    let scene: String?
    let width: Double
    let height: Double
    let parts: [VehiclePart]
    let layers: [String]
    let foreground: ForegroundMask?
    let foregroundTargets: [String: [String]]?
    let interiorTargets: [String: String]?
    let uniformTargets: Bool?
    let grounded: Bool?
    let completedView: String?
    let guide: String?

    var resolvedGroupId: String {
        group ?? "construction"
    }

    var resolvedScene: String {
        if let scene = scene, !scene.isEmpty {
            return scene
        }
        switch resolvedGroupId {
        case "farm": return "farm"
        case "sanitation": return "city"
        case "transport": return "road"
        case "rescue": return "rescue"
        case "construction": return "site"
        default: return "sky"
        }
    }

    var isTallRig: Bool {
        id == "rotary-piling-rig" || (width / max(1.0, height) < 0.85)
    }

    var isSpaceScene: Bool {
        resolvedScene == "space"
    }

    var thumbnailFile: String {
        "puzzle/\(id).webp"
    }

    var formattedNumber: String {
        String(format: "%03d", number)
    }

    func part(id: String) -> VehiclePart? {
        parts.first { $0.id == id }
    }
}

struct VehicleGroup: Equatable {
    let id: String
    let name: String
    let short: String
    let slogan: String
    let symbolName: String
    let tabColorHex: UInt32
    let tabInkHex: UInt32

    var tabColor: UIColor { UIColor(hex: tabColorHex) }
    var tabInk: UIColor { UIColor(hex: tabInkHex) }

    static let all: [VehicleGroup] = [
        VehicleGroup(id: "construction", name: "工程车辆", short: "工程", slogan: "挖土修路大力士", symbolName: "hammer.fill", tabColorHex: 0xDBA35A, tabInkHex: 0x432C16),
        VehicleGroup(id: "farm", name: "农用车辆", short: "农用", slogan: "丰收田野好帮手", symbolName: "leaf.fill", tabColorHex: 0xA8BE80, tabInkHex: 0x36421F),
        VehicleGroup(id: "sanitation", name: "环卫车辆", short: "环卫", slogan: "城市洁净小卫士", symbolName: "drop.fill", tabColorHex: 0x74ADA0, tabInkHex: 0x1D4039),
        VehicleGroup(id: "transport", name: "运输车辆", short: "运输", slogan: "翻山越岭运货忙", symbolName: "shippingbox.fill", tabColorHex: 0xE6C667, tabInkHex: 0x4A3712),
        VehicleGroup(id: "special", name: "特种车辆", short: "特种", slogan: "上天入地本领大", symbolName: "sparkles", tabColorHex: 0xA58EB8, tabInkHex: 0x362547),
        VehicleGroup(id: "rescue", name: "消防救援", short: "消防", slogan: "英勇出动守平安", symbolName: "flame.fill", tabColorHex: 0xD57B6E, tabInkHex: 0x4D1E18),
        VehicleGroup(id: "marine", name: "特种船舶", short: "船舶", slogan: "乘风破浪探深海", symbolName: "safari.fill", tabColorHex: 0x2D6F8E, tabInkHex: 0xFFFDF8),
    ]

    static func find(id: String) -> VehicleGroup {
        all.first { $0.id == id } ?? all[0]
    }
}

enum CatalogLoader {
    static func loadCatalog(bundle: Bundle = .main) -> [Vehicle] {
        guard let url = bundle.url(forResource: "vehicles", withExtension: "json", subdirectory: "puzzle"),
              let data = try? Data(contentsOf: url),
              let vehicles = try? JSONDecoder().decode([Vehicle].self, from: data) else {
            return []
        }
        return vehicles
    }
}
