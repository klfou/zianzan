import CoreGraphics
import Foundation

struct TargetLayerFlags: Equatable {
    var layerTarget: Bool
    var interiorTarget: Bool
    var foregroundTarget: Bool
}

struct ModelLayerState: Equatable {
    let iceHullMounted: Bool
    let iceDeckMounted: Bool
    let cableHullMounted: Bool
    let showFront: Bool
    let showCableLine: Bool
    let targets: [String: TargetLayerFlags]
}

enum LayerEngine {
    private static let customMarineIds: Set<String> = ["polar-icebreaker", "cable-laying-vessel"]

    static func rectsOverlap(_ a: VehiclePart, _ b: VehiclePart) -> Bool {
        a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
    }

    /// Pure 1:1 port of dist/puzzle/modules/layers.mjs computeTargetLayerStates.
    static func computeTargetLayerStates(model: Vehicle, placed: Set<String>) -> ModelLayerState {
        let partMap = Dictionary(uniqueKeysWithValues: model.parts.map { ($0.id, $0) })
        let layerIndex = Dictionary(uniqueKeysWithValues: model.layers.enumerated().map { ($0.element, $0.offset) })

        let iceHullMounted = model.id == "polar-icebreaker" && placed.contains("iceHull")
        let iceDeckMounted = model.id == "polar-icebreaker" && placed.contains("iceWorkDeck")
        let cableHullMounted = model.id == "cable-laying-vessel" && placed.contains("cableShipHull")

        let showFront: Bool
        if let fg = model.foreground {
            showFront = placed.contains(fg.part) && placed.contains(fg.withPart)
        } else {
            showFront = false
        }

        let showCableLine = cableHullMounted
            && placed.contains("cableShipCarousel")
            && placed.contains("cableShipStern")

        let customLayered = customMarineIds.contains(model.id)
        var targets: [String: TargetLayerFlags] = [:]

        for (i, id) in model.layers.enumerated() {
            if placed.contains(id) { continue }

            var layerTarget = false
            var interiorTarget = false
            var foregroundTarget = false

            let interiorHost = model.interiorTargets?[id]
            let fgBlockers = model.foregroundTargets?[id]

            if let host = interiorHost {
                interiorTarget = placed.contains(host)
            }

            if let blockers = fgBlockers, !blockers.isEmpty {
                let mountedBlockers = blockers.filter { placed.contains($0) }
                if !mountedBlockers.isEmpty {
                    let occludedByFront = mountedBlockers.contains { (layerIndex[$0] ?? -1) > i }
                    if occludedByFront {
                        foregroundTarget = true
                        if model.uniformTargets != true {
                            interiorTarget = true
                        }
                    } else {
                        layerTarget = true
                    }
                }
            } else if !customLayered && interiorHost == nil, let part = partMap[id] {
                for j in 0..<i {
                    let lowerId = model.layers[j]
                    if placed.contains(lowerId),
                       let lowerPart = partMap[lowerId],
                       rectsOverlap(part, lowerPart) {
                        layerTarget = true
                        break
                    }
                }
            }

            targets[id] = TargetLayerFlags(
                layerTarget: layerTarget,
                interiorTarget: interiorTarget,
                foregroundTarget: foregroundTarget
            )
        }

        return ModelLayerState(
            iceHullMounted: iceHullMounted,
            iceDeckMounted: iceDeckMounted,
            cableHullMounted: cableHullMounted,
            showFront: showFront,
            showCableLine: showCableLine,
            targets: targets
        )
    }

    // MARK: - Deterministic UIKit zPosition mapping matching game.css DOM + z-index stacking

    static func installedZPosition(
        id: String,
        layerIndex: Int,
        model: Vehicle,
        complete: Bool
    ) -> CGFloat {
        let base = CGFloat(layerIndex) * 2
        if model.id == "polar-icebreaker" && !complete {
            switch id {
            case "iceWorkDeck":
                return 2000 + base
            case "iceBridge", "iceHangar", "iceCrane":
                return 4000 + base
            default:
                return 1000 + base
            }
        }
        if model.id == "cable-laying-vessel" {
            if id != "cableShipHull" {
                return 4000 + base
            }
            return 1000 + base
        }
        return 1000 + base
    }

    static func ghostZPosition(
        id: String,
        layerIndex: Int,
        flags: TargetLayerFlags?,
        state: ModelLayerState,
        model: Vehicle
    ) -> CGFloat {
        let base = CGFloat(layerIndex) * 2 + 1

        if model.id == "polar-icebreaker" {
            if state.iceHullMounted && id == "iceBridge" {
                return 1000 + base
            }
            if state.iceHullMounted && id == "iceWorkDeck" {
                return 2000 + base
            }
            if (state.iceHullMounted || state.iceDeckMounted) && (id == "iceHangar" || id == "iceCrane") {
                return 3000 + base
            }
            return base
        }

        if model.id == "cable-laying-vessel" {
            if state.cableHullMounted && id != "cableShipHull" {
                return 2000 + base
            }
            return base
        }

        if let flags = flags {
            if flags.foregroundTarget {
                return 2000 + base
            }
            if flags.layerTarget || flags.interiorTarget {
                return 1000 + base
            }
        }
        return base
    }

    static func foregroundZPosition(model: Vehicle, complete: Bool) -> CGFloat {
        if model.id == "polar-icebreaker" && !complete {
            return 3500
        }
        return 1990
    }

    static func cableLineZPosition() -> CGFloat {
        return 3000
    }

    static func tapTargetZPosition(model: Vehicle) -> CGFloat {
        if customMarineIds.contains(model.id) {
            return 5000
        }
        return 3500
    }
}
