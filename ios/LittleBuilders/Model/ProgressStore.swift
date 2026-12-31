import Foundation

struct TimingState: Codable, Equatable {
    var elapsedMs: Double?
    var seconds: Int?
    var previousSeconds: Int?

    static let empty = TimingState(elapsedMs: nil, seconds: nil, previousSeconds: nil)

    func sanitized() -> TimingState {
        func validDouble(_ value: Double?) -> Double? {
            guard let v = value, v.isFinite, v >= 0 else { return nil }
            return v
        }
        func validInt(_ value: Int?) -> Int? {
            guard let v = value, v >= 0 else { return nil }
            return v
        }
        return TimingState(
            elapsedMs: validDouble(elapsedMs),
            seconds: validInt(seconds),
            previousSeconds: validInt(previousSeconds)
        )
    }
}

struct SavedVehicleRecord: Codable {
    var partCount: Int?
    var parts: [String]?
    var timing: TimingState?
}

struct CompletionFeedback: Equatable {
    let text: String
    let voice: String
}

final class ProgressStore {
    static let shared = ProgressStore()

    private let defaults: UserDefaults
    private let lastPuzzleKey = "little-builders.last-puzzle"
    private let mutedKey = "little-builders.muted"

    init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
    }

    func progressKey(for vehicleId: String) -> String {
        "little-builders.\(vehicleId).v1"
    }

    var isMuted: Bool {
        get { defaults.string(forKey: mutedKey) == "1" }
        set { defaults.set(newValue ? "1" : "0", forKey: mutedKey) }
    }

    var lastPuzzleId: String? {
        get { defaults.string(forKey: lastPuzzleKey) }
        set {
            if let value = newValue {
                defaults.set(value, forKey: lastPuzzleKey)
            } else {
                defaults.removeObject(forKey: lastPuzzleKey)
            }
        }
    }

    // MARK: - Legacy Part-Split Migrations (1:1 parity with storage.mjs)

    private struct MigrationRule {
        let any: [String]?
        let all: [String]?
        let condition: ((SavedVehicleRecord) -> Bool)?
        let add: [String]
    }

    private static let legacyMigrations: [String: [MigrationRule]] = [
        "wind-turbine": [
            MigrationRule(any: ["windGenTower", "windGenNacelle"], all: nil, condition: nil, add: ["windGenSupport"]),
            MigrationRule(any: ["windGenRotor"], all: nil, condition: nil, add: ["windGenTopBlade", "windGenLeftBlade", "windGenRightBlade"]),
        ],
        "rocket-launch-platform": [
            MigrationRule(any: ["launchPadRocket"], all: nil, condition: nil, add: ["launchPadCore", "launchPadLeftBooster", "launchPadRightBooster"]),
        ],
        "modular-space-station": [
            MigrationRule(any: ["orbitLabLeftLab"], all: nil, condition: nil, add: ["orbitLabPortModule", "orbitLabLeftWing"]),
            MigrationRule(any: ["orbitLabRightLab"], all: nil, condition: nil, add: ["orbitLabStarboardModule", "orbitLabRightWing"]),
        ],
        "front-fork-refuse-truck": [
            MigrationRule(any: ["frontForkCarrier"], all: nil, condition: nil, add: ["frontForkRear", "frontForkCab", "frontForkArm"]),
        ],
        "water-tower-engine": [
            MigrationRule(any: ["waterTowerBody"], all: nil, condition: nil, add: ["waterTowerCab", "waterTowerRear"]),
        ],
        "refrigerated-truck": [
            MigrationRule(any: ["coldTruckChassis"], all: nil, condition: nil, add: ["coldTruckCab", "coldTruckRear"]),
            MigrationRule(any: ["coldTruckBox"], all: nil, condition: nil, add: ["coldTruckDoor"]),
            MigrationRule(any: ["coldTruckBox", "coldTruckCooler"], all: nil, condition: nil, add: ["coldTruckCargo"]),
        ],
        "turntable-ladder-engine": [
            MigrationRule(any: ["turnLadderLift"], all: nil, condition: nil, add: ["turnLadderBoom", "turnLadderBasket"]),
            MigrationRule(any: ["turnLadderCab"], all: nil, condition: nil, add: ["turnLadderFront"]),
            MigrationRule(any: ["turnLadderBase"], all: nil, condition: nil, add: ["turnLadderRear"]),
        ],
        "fire-water-tender": [
            MigrationRule(any: ["fireTenderCab", "fireTenderChassis"], all: nil, condition: nil, add: ["fireTenderFront"]),
            MigrationRule(any: ["fireTenderFrame", "fireTenderChassis"], all: nil, condition: nil, add: ["fireTenderTank"]),
            MigrationRule(any: ["fireTenderBody"], all: nil, condition: nil, add: ["fireTenderTank", "fireTenderDoor", "fireTenderPipe", "fireTenderValve"]),
        ],
        "swing-arm-skip-truck": [
            MigrationRule(any: ["swingSkipCarrier"], all: nil, condition: nil, add: ["swingSkipChassis", "swingSkipArms"]),
        ],
        "reversible-plough": [
            MigrationRule(any: nil, all: ["revPloughBase", "revPloughCab"], condition: nil, add: ["revPloughTractor"]),
        ],
        "sprinkler-truck": [
            MigrationRule(
                any: nil,
                all: ["sprinklerCab", "sprinklerTank", "sprinklerDeck"],
                condition: { ($0.partCount ?? 3) == 3 },
                add: ["sprinklerJets"]
            ),
        ],
        "crawler-dozer": [
            MigrationRule(
                any: ["crawlerDozerBase"],
                all: nil,
                condition: { $0.partCount == nil },
                add: ["crawlerDozerEngine"]
            ),
        ],
        "roller": [
            MigrationRule(any: nil, all: ["rollerFrame", "rollerTire"], condition: nil, add: ["rollerDrive"]),
        ],
    ]

    func rawJSON(for vehicle: Vehicle) -> String? {
        defaults.string(forKey: progressKey(for: vehicle.id))
    }

    func savedParts(for vehicle: Vehicle, raw: String? = nil) -> Set<String> {
        let json = raw ?? rawJSON(for: vehicle)
        guard let str = json,
              let data = str.data(using: .utf8),
              let record = try? JSONDecoder().decode(SavedVehicleRecord.self, from: data) else {
            return []
        }
        var saved = Set(record.parts ?? [])
        for rule in Self.legacyMigrations[vehicle.id] ?? [] {
            if let cond = rule.condition, !cond(record) {
                continue
            }
            let matched: Bool
            if let all = rule.all {
                matched = all.allSatisfy { saved.contains($0) }
            } else if let any = rule.any {
                matched = any.contains { saved.contains($0) }
            } else {
                matched = false
            }
            if matched {
                for id in rule.add {
                    saved.insert(id)
                }
            }
        }
        let validIds = Set(vehicle.parts.map { $0.id })
        return saved.intersection(validIds)
    }

    func readTiming(raw: String?) -> TimingState {
        guard let str = raw,
              let data = str.data(using: .utf8),
              let record = try? JSONDecoder().decode(SavedVehicleRecord.self, from: data),
              let timing = record.timing else {
            return .empty
        }
        return timing.sanitized()
    }

    func readTiming(for vehicle: Vehicle) -> TimingState {
        readTiming(raw: rawJSON(for: vehicle))
    }

    @discardableResult
    func writeParts(for vehicle: Vehicle, parts: Set<String>, timing: TimingState) -> String? {
        let record = SavedVehicleRecord(
            partCount: vehicle.parts.count,
            parts: vehicle.parts.map { $0.id }.filter { parts.contains($0) },
            timing: timing.sanitized()
        )
        guard let data = try? JSONEncoder().encode(record),
              let raw = String(data: data, encoding: .utf8) else {
            return nil
        }
        defaults.set(raw, forKey: progressKey(for: vehicle.id))
        return raw
    }

    func clearAllProgress(vehicles: [Vehicle]) {
        for vehicle in vehicles {
            let raw = rawJSON(for: vehicle)
            var clock = readTiming(raw: raw)
            if !savedParts(for: vehicle, raw: raw).isEmpty || clock.elapsedMs != nil {
                clock.elapsedMs = nil
                writeParts(for: vehicle, parts: [], timing: clock)
            }
        }
        lastPuzzleId = nil
    }

    static func completionFeedback(timing: TimingState) -> CompletionFeedback {
        guard let seconds = timing.seconds else {
            return CompletionFeedback(text: "", voice: "puzzleComplete")
        }
        let text = "用时 \(seconds) 秒"
        guard let previous = timing.previousSeconds else {
            return CompletionFeedback(text: text, voice: "puzzleComplete")
        }
        let gain = previous - seconds
        if abs(gain) <= 2 {
            return CompletionFeedback(text: text + " · 和上次差不多", voice: "puzzleSteady")
        }
        if gain > 0 {
            return CompletionFeedback(text: text + " · 快了 \(gain) 秒", voice: "puzzleFaster")
        }
        return CompletionFeedback(text: text + " · 上次 \(previous) 秒", voice: "puzzleCareful")
    }
}
