import XCTest
@testable import LittleBuilders

final class LittleBuildersTests: XCTestCase {
    private var catalog: [Vehicle]!
    private var testSuiteName: String!
    private var store: ProgressStore!

    override func setUp() {
        super.setUp()
        catalog = CatalogLoader.loadCatalog(bundle: .main)
        testSuiteName = "com.zianzan.littlebuilders.tests.\(UUID().uuidString)"
        let defaults = UserDefaults(suiteName: testSuiteName)!
        store = ProgressStore(defaults: defaults)
    }

    override func tearDown() {
        if let suite = testSuiteName {
            UserDefaults().removePersistentDomain(forName: suite)
        }
        super.tearDown()
    }

    func testCatalogLoadsAllVehiclesSequentiallyWithValidAssets() {
        XCTAssertGreaterThanOrEqual(catalog.count, 126, "Expected bundled catalog to contain all vehicles")
        let validGroups = Set(VehicleGroup.all.map { $0.id })

        for (index, vehicle) in catalog.enumerated() {
            XCTAssertEqual(vehicle.number, index + 1, "\(vehicle.id) has out-of-order number")
            XCTAssertTrue(validGroups.contains(vehicle.resolvedGroupId), "\(vehicle.id) has invalid group")
            XCTAssertFalse(vehicle.parts.isEmpty, "\(vehicle.id) has no parts")
            XCTAssertEqual(Set(vehicle.layers), Set(vehicle.parts.map { $0.id }), "\(vehicle.id) layers/parts mismatch")
            XCTAssertNotNil(
                AssetLoader.shared.url(forRelativePath: vehicle.thumbnailFile),
                "\(vehicle.id) missing thumbnail \(vehicle.thumbnailFile)"
            )
            for part in vehicle.parts {
                XCTAssertNotNil(
                    AssetLoader.shared.url(forRelativePath: part.file),
                    "\(vehicle.id) missing part image \(part.file)"
                )
            }
        }
    }

    func testForegroundTargetsRaiseOccludedSilhouettesCorrectly() {
        let fgVehicles = catalog.filter { !($0.foregroundTargets ?? [:]).isEmpty }
        XCTAssertGreaterThanOrEqual(fgVehicles.count, 22)

        for vehicle in fgVehicles {
            for (targetId, blockers) in vehicle.foregroundTargets ?? [:] {
                guard let targetIdx = vehicle.layers.firstIndex(of: targetId) else {
                    XCTFail("\(vehicle.id): target \(targetId) not in layers")
                    continue
                }
                for blockerId in blockers {
                    guard let blockerIdx = vehicle.layers.firstIndex(of: blockerId) else {
                        XCTFail("\(vehicle.id): blocker \(blockerId) not in layers")
                        continue
                    }
                    let state = LayerEngine.computeTargetLayerStates(model: vehicle, placed: [blockerId])
                    guard let flags = state.targets[targetId] else {
                        XCTFail("\(vehicle.id): missing target state for \(targetId)")
                        continue
                    }
                    if blockerIdx > targetIdx {
                        XCTAssertTrue(
                            flags.foregroundTarget,
                            "\(vehicle.id): \(targetId) must raise to foregroundTarget when front blocker \(blockerId) is mounted"
                        )
                    } else {
                        XCTAssertTrue(
                            flags.layerTarget,
                            "\(vehicle.id): \(targetId) must raise to layerTarget when lower blocker \(blockerId) is mounted"
                        )
                    }
                }
            }
        }
    }

    func testInteriorTargetsRaiseOnlyAfterContainerMounted() {
        guard let paper = catalog.first(where: { $0.id == "wing-body-paper-recycler" }) else {
            XCTFail("Missing wing-body-paper-recycler in catalog")
            return
        }
        let before = LayerEngine.computeTargetLayerStates(model: paper, placed: [])
        XCTAssertEqual(before.targets["paperWingBigBox"]?.interiorTarget, false)

        let after = LayerEngine.computeTargetLayerStates(model: paper, placed: ["paperWingBody"])
        XCTAssertEqual(after.targets["paperWingBigBox"]?.interiorTarget, true)
        XCTAssertEqual(after.targets["paperWingSmallBox"]?.interiorTarget, true)
    }

    func testSpecialMarineVesselsLayerAndCableLogic() {
        guard let ice = catalog.first(where: { $0.id == "polar-icebreaker" }) else {
            XCTFail("Missing polar-icebreaker")
            return
        }
        let ice0 = LayerEngine.computeTargetLayerStates(model: ice, placed: [])
        XCTAssertFalse(ice0.iceHullMounted)
        XCTAssertFalse(ice0.showFront)

        let ice2 = LayerEngine.computeTargetLayerStates(model: ice, placed: ["iceHull", "iceWorkDeck"])
        XCTAssertTrue(ice2.iceHullMounted)
        XCTAssertTrue(ice2.iceDeckMounted)
        XCTAssertTrue(ice2.showFront)

        guard let cable = catalog.first(where: { $0.id == "cable-laying-vessel" }) else {
            XCTFail("Missing cable-laying-vessel")
            return
        }
        XCTAssertFalse(LayerEngine.computeTargetLayerStates(model: cable, placed: ["cableShipHull"]).showCableLine)
        XCTAssertTrue(
            LayerEngine.computeTargetLayerStates(
                model: cable,
                placed: ["cableShipHull", "cableShipCarousel", "cableShipStern"]
            ).showCableLine
        )
    }

    func testLegacyProgressMigrationsAndTimingFeedback() {
        if let wind = catalog.first(where: { $0.id == "wind-turbine" }) {
            let migrated = store.savedParts(
                for: wind,
                raw: #"{"parts":["windGenTower","windGenRotor"]}"#
            )
            for id in ["windGenSupport", "windGenTopBlade", "windGenLeftBlade", "windGenRightBlade"] {
                XCTAssertTrue(migrated.contains(id), "wind-turbine migration missing \(id)")
            }
        }

        if let sprinkler = catalog.first(where: { $0.id == "sprinkler-truck" }) {
            let migrated = store.savedParts(
                for: sprinkler,
                raw: #"{"partCount":3,"parts":["sprinklerCab","sprinklerTank","sprinklerDeck"]}"#
            )
            XCTAssertTrue(migrated.contains("sprinklerJets"))
        }

        if let dozer = catalog.first(where: { $0.id == "crawler-dozer" }) {
            let migrated = store.savedParts(
                for: dozer,
                raw: #"{"parts":["crawlerDozerBase"]}"#
            )
            XCTAssertTrue(migrated.contains("crawlerDozerEngine"))
        }

        let timing = store.readTiming(raw: #"{"timing":{"elapsedMs":1200,"seconds":15,"previousSeconds":20}}"#)
        XCTAssertEqual(timing, TimingState(elapsedMs: 1200, seconds: 15, previousSeconds: 20))

        XCTAssertEqual(ProgressStore.completionFeedback(timing: TimingState(elapsedMs: nil, seconds: 12, previousSeconds: 18)).voice, "puzzleFaster")
        XCTAssertEqual(ProgressStore.completionFeedback(timing: TimingState(elapsedMs: nil, seconds: 17, previousSeconds: 18)).voice, "puzzleSteady")
        XCTAssertEqual(ProgressStore.completionFeedback(timing: TimingState(elapsedMs: nil, seconds: 25, previousSeconds: 18)).voice, "puzzleCareful")
    }

    func testProgressStoreWriteAndClearAll() {
        guard let excavator = catalog.first(where: { $0.id == "excavator" }) else {
            XCTFail("Missing excavator")
            return
        }
        store.writeParts(for: excavator, parts: ["tracks", "cab"], timing: TimingState(elapsedMs: 4200, seconds: nil, previousSeconds: nil))
        store.lastPuzzleId = excavator.id

        XCTAssertEqual(store.savedParts(for: excavator), ["tracks", "cab"])
        XCTAssertEqual(store.readTiming(for: excavator).elapsedMs, 4200)
        XCTAssertEqual(store.lastPuzzleId, "excavator")

        store.clearAllProgress(vehicles: [excavator])
        XCTAssertTrue(store.savedParts(for: excavator).isEmpty)
        XCTAssertNil(store.readTiming(for: excavator).elapsedMs)
        XCTAssertNil(store.lastPuzzleId)
    }

    func testHitTestNearTargetAndAlphaMaskDecoding() {
        let targetRect = CGRect(x: 100, y: 100, width: 200, height: 100)
        XCTAssertTrue(HitTestEngine.isNearTarget(point: CGPoint(x: 200, y: 150), grip: CGPoint(x: 0.5, y: 0.5), targetRect: targetRect))
        XCTAssertFalse(HitTestEngine.isNearTarget(point: CGPoint(x: 350, y: 350), grip: CGPoint(x: 0.5, y: 0.5), targetRect: targetRect))

        if let excavator = catalog.first(where: { $0.id == "excavator" }),
           let tracks = excavator.part(id: "tracks"),
           let img = AssetLoader.shared.loadFullImage(relativePath: tracks.file) {
            let engine = HitTestEngine()
            let mask = engine.mask(for: tracks.id, image: img)
            XCTAssertNotNil(mask)
            XCTAssertGreaterThan(mask?.width ?? 0, 0)
            let anchor = engine.partAnchor(model: excavator, placed: [], id: tracks.id) { _ in img }
            XCTAssertTrue((0.0...1.0).contains(anchor.x))
            XCTAssertTrue((0.0...1.0).contains(anchor.y))
        }
    }
}
