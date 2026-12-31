import UIKit

/// Native UIKit puzzle workshop matching workshop.mjs:
/// - Scene background (workshop-studio / space / arctic-dock / coastal-dock)
/// - Top HUD: back, prev/next vehicle nav, title + progress, listen, mute, guide
/// - Center proportional VehicleStageView + native CAEmitterLayer confetti
/// - Wood-textured parts dock (bottom by default, right side for tall-rig in landscape)
/// - Full 0ms drag-and-drop with snap-ready glow & spring return + tap-to-install
final class WorkshopViewController: UIViewController {
    var onReturnToVehicle: ((Vehicle) -> Void)?

    private let allVehicles: [Vehicle]
    private var model: Vehicle
    private var placed: Set<String> = []
    private var selectedId: String?
    private var timing: TimingState = .empty
    private var clockStartedAt: CFTimeInterval?

    // Drag tracking
    private struct ActiveDrag {
        let partId: String
        let sourceTile: PartTrayTile
        let startPoint: CGPoint
        let grip: CGPoint
        var copyView: UIImageView?
    }
    private var activeDrag: ActiveDrag?

    // Background views
    private let bgImageView = UIImageView()
    private let spaceBackdrop = SpaceBackdropView()
    private let confettiView = ConfettiOverlayView()

    // Top HUD
    private let hudBar = UIView()
    private let backButton = TactileButton(style: .cream)
    private let prevButton = TactileButton(style: .cream)
    private let nextButton = TactileButton(style: .cream)
    private let titlePill = UIView()
    private let titleLabel = UILabel()
    private let progressBadge = UILabel()
    private let listenButton = TactileButton(style: .cream)
    private let muteButton = TactileButton(style: .cream)
    private let guideButton = TactileButton(style: .cream)

    // Stage & Dock
    private let stageView = VehicleStageView()
    private let dockContainer = UIView()
    private let floatBubbleLabel = UILabel()
    private let celebratePill = UIView()
    private let celebrateLabel = UILabel()
    private let celebrateNextButton = TactileButton(style: .coral)

    private let dockShell = UIView()
    private let woodBgView = UIImageView()
    private let trayContainer = UIView()
    private let resetButton = TactileButton(style: .cream)
    private var partTiles: [String: PartTrayTile] = [:]

    // Optional Guide Overlay (e.g. cable-laying-vessel)
    private let guideOverlay = UIView()
    private let guideImageView = UIImageView()
    private let guideCloseButton = TactileButton(style: .cream)

    // Dynamic layout constraints (normal bottom dock vs tall-rig right dock)
    private var dynamicConstraints: [NSLayoutConstraint] = []
    private var lastLayoutMode: String = ""

    init(allVehicles: [Vehicle], initialVehicle: Vehicle) {
        self.allVehicles = allVehicles
        self.model = initialVehicle
        super.init(nibName: nil, bundle: nil)
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    override var prefersStatusBarHidden: Bool { true }
    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { .all }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = Theme.warmCreamBackground
        setupViews()
        setupStaticConstraints()
        observeAppLifecycle()
        loadVehicle(model, announce: true)
    }

    override func viewWillDisappear(_ animated: Bool) {
        super.viewWillDisappear(animated)
        pauseClock()
        cleanupDrag(springBack: false)
        AudioManager.shared.stopVoice()
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        applyDynamicLayoutIfNeeded()
        layoutPartTiles()
    }

    deinit {
        NotificationCenter.default.removeObserver(self)
    }

    // MARK: - Setup

    private func setupViews() {
        bgImageView.contentMode = .scaleAspectFill
        bgImageView.clipsToBounds = true
        bgImageView.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(bgImageView)

        spaceBackdrop.translatesAutoresizingMaskIntoConstraints = false
        spaceBackdrop.isHidden = true
        view.addSubview(spaceBackdrop)

        stageView.translatesAutoresizingMaskIntoConstraints = false
        stageView.delegate = self
        view.addSubview(stageView)

        // HUD
        hudBar.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(hudBar)

        backButton.setImage(Theme.symbolImage("arrow.left", pointSize: 16, weight: .bold), for: .normal)
        backButton.setTitle(" 选车", for: .normal)
        backButton.contentEdgeInsets = UIEdgeInsets(top: 0, left: 14, bottom: 0, right: 16)
        backButton.addTarget(self, action: #selector(handleBack), for: .touchUpInside)
        backButton.translatesAutoresizingMaskIntoConstraints = false
        hudBar.addSubview(backButton)

        prevButton.setImage(Theme.symbolImage("chevron.left", pointSize: 16, weight: .bold), for: .normal)
        prevButton.addTarget(self, action: #selector(handlePrevVehicle), for: .touchUpInside)
        prevButton.translatesAutoresizingMaskIntoConstraints = false

        nextButton.setImage(Theme.symbolImage("chevron.right", pointSize: 16, weight: .bold), for: .normal)
        nextButton.addTarget(self, action: #selector(handleNextVehicle), for: .touchUpInside)
        nextButton.translatesAutoresizingMaskIntoConstraints = false

        titlePill.backgroundColor = UIColor(hex: 0xFFFDF7, alpha: 0.94)
        titlePill.layer.cornerRadius = 22
        titlePill.layer.borderWidth = 1.5
        titlePill.layer.borderColor = Theme.creamBorder.cgColor
        titlePill.translatesAutoresizingMaskIntoConstraints = false

        titleLabel.font = Theme.roundedFont(size: 18, weight: .heavy)
        titleLabel.textColor = Theme.ink
        titleLabel.lineBreakMode = .byTruncatingTail
        titleLabel.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
        titleLabel.translatesAutoresizingMaskIntoConstraints = false
        titlePill.addSubview(titleLabel)

        progressBadge.font = Theme.roundedFont(size: 14, weight: .heavy)
        progressBadge.textColor = .white
        progressBadge.backgroundColor = Theme.coralBot
        progressBadge.textAlignment = .center
        progressBadge.layer.cornerRadius = 13
        progressBadge.clipsToBounds = true
        progressBadge.translatesAutoresizingMaskIntoConstraints = false
        titlePill.addSubview(progressBadge)

        NSLayoutConstraint.activate([
            titleLabel.leadingAnchor.constraint(equalTo: titlePill.leadingAnchor, constant: 16),
            titleLabel.centerYAnchor.constraint(equalTo: titlePill.centerYAnchor),
            progressBadge.leadingAnchor.constraint(equalTo: titleLabel.trailingAnchor, constant: 10),
            progressBadge.trailingAnchor.constraint(equalTo: titlePill.trailingAnchor, constant: -10),
            progressBadge.centerYAnchor.constraint(equalTo: titlePill.centerYAnchor),
            progressBadge.widthAnchor.constraint(greaterThanOrEqualToConstant: 42),
            progressBadge.heightAnchor.constraint(equalToConstant: 26),
        ])

        let navGroup = UIStackView(arrangedSubviews: [prevButton, titlePill, nextButton])
        navGroup.axis = .horizontal
        navGroup.spacing = 10
        navGroup.alignment = .center
        navGroup.translatesAutoresizingMaskIntoConstraints = false
        hudBar.addSubview(navGroup)

        listenButton.setImage(Theme.symbolImage("speaker.wave.2.fill", pointSize: 15, weight: .bold), for: .normal)
        listenButton.setTitle(" 听介绍", for: .normal)
        listenButton.contentEdgeInsets = UIEdgeInsets(top: 0, left: 14, bottom: 0, right: 16)
        listenButton.addTarget(self, action: #selector(handleListen), for: .touchUpInside)
        listenButton.translatesAutoresizingMaskIntoConstraints = false

        muteButton.addTarget(self, action: #selector(handleToggleMute), for: .touchUpInside)
        muteButton.translatesAutoresizingMaskIntoConstraints = false

        guideButton.setTitle("?", for: .normal)
        guideButton.titleLabel?.font = Theme.roundedFont(size: 19, weight: .black)
        guideButton.addTarget(self, action: #selector(handleOpenGuide), for: .touchUpInside)
        guideButton.translatesAutoresizingMaskIntoConstraints = false

        let rightTools = UIStackView(arrangedSubviews: [listenButton, muteButton, guideButton])
        rightTools.axis = .horizontal
        rightTools.spacing = 10
        rightTools.alignment = .center
        rightTools.translatesAutoresizingMaskIntoConstraints = false
        hudBar.addSubview(rightTools)

        NSLayoutConstraint.activate([
            backButton.leadingAnchor.constraint(equalTo: hudBar.leadingAnchor),
            backButton.centerYAnchor.constraint(equalTo: hudBar.centerYAnchor),
            backButton.heightAnchor.constraint(equalToConstant: 44),

            navGroup.centerXAnchor.constraint(equalTo: hudBar.centerXAnchor),
            navGroup.centerYAnchor.constraint(equalTo: hudBar.centerYAnchor),
            navGroup.leadingAnchor.constraint(greaterThanOrEqualTo: backButton.trailingAnchor, constant: 8),
            navGroup.trailingAnchor.constraint(lessThanOrEqualTo: rightTools.leadingAnchor, constant: -8),
            prevButton.widthAnchor.constraint(equalToConstant: 44),
            prevButton.heightAnchor.constraint(equalToConstant: 44),
            nextButton.widthAnchor.constraint(equalToConstant: 44),
            nextButton.heightAnchor.constraint(equalToConstant: 44),
            titlePill.heightAnchor.constraint(equalToConstant: 44),

            rightTools.trailingAnchor.constraint(equalTo: hudBar.trailingAnchor),
            rightTools.centerYAnchor.constraint(equalTo: hudBar.centerYAnchor),
            listenButton.heightAnchor.constraint(equalToConstant: 44),
            muteButton.widthAnchor.constraint(equalToConstant: 44),
            muteButton.heightAnchor.constraint(equalToConstant: 44),
            guideButton.widthAnchor.constraint(equalToConstant: 44),
            guideButton.heightAnchor.constraint(equalToConstant: 44),
        ])

        // Parts Dock
        dockContainer.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(dockContainer)

        floatBubbleLabel.font = Theme.roundedFont(size: 16, weight: .heavy)
        floatBubbleLabel.textColor = Theme.ink
        floatBubbleLabel.backgroundColor = UIColor(hex: 0xFFFDF6, alpha: 0.96)
        floatBubbleLabel.textAlignment = .center
        floatBubbleLabel.layer.cornerRadius = 18
        floatBubbleLabel.layer.borderWidth = 1.5
        floatBubbleLabel.layer.borderColor = Theme.goldBot.cgColor
        floatBubbleLabel.clipsToBounds = true
        floatBubbleLabel.isHidden = true
        floatBubbleLabel.translatesAutoresizingMaskIntoConstraints = false
        dockContainer.addSubview(floatBubbleLabel)

        celebratePill.backgroundColor = UIColor(hex: 0xFFFDF6, alpha: 0.96)
        celebratePill.layer.cornerRadius = 23
        celebratePill.layer.borderWidth = 2
        celebratePill.layer.borderColor = Theme.goldBot.cgColor
        celebratePill.layer.shadowColor = UIColor(hex: 0x3D260E).cgColor
        celebratePill.layer.shadowOpacity = 0.2
        celebratePill.layer.shadowOffset = CGSize(width: 0, height: 6)
        celebratePill.layer.shadowRadius = 12
        celebratePill.isHidden = true
        celebratePill.translatesAutoresizingMaskIntoConstraints = false
        dockContainer.addSubview(celebratePill)

        let celStar = UIImageView(image: Theme.symbolImage("star.fill", pointSize: 18, weight: .bold))
        celStar.tintColor = Theme.goldBot
        celStar.translatesAutoresizingMaskIntoConstraints = false
        celebratePill.addSubview(celStar)

        celebrateLabel.font = Theme.roundedFont(size: 16, weight: .heavy)
        celebrateLabel.textColor = Theme.ink
        celebrateLabel.translatesAutoresizingMaskIntoConstraints = false
        celebratePill.addSubview(celebrateLabel)

        celebrateNextButton.titleLabel?.font = Theme.roundedFont(size: 15, weight: .heavy)
        celebrateNextButton.contentEdgeInsets = UIEdgeInsets(top: 7, left: 14, bottom: 7, right: 14)
        celebrateNextButton.addTarget(self, action: #selector(handleNextVehicle), for: .touchUpInside)
        celebrateNextButton.translatesAutoresizingMaskIntoConstraints = false
        celebratePill.addSubview(celebrateNextButton)

        NSLayoutConstraint.activate([
            celStar.leadingAnchor.constraint(equalTo: celebratePill.leadingAnchor, constant: 14),
            celStar.centerYAnchor.constraint(equalTo: celebratePill.centerYAnchor),
            celebrateLabel.leadingAnchor.constraint(equalTo: celStar.trailingAnchor, constant: 8),
            celebrateLabel.centerYAnchor.constraint(equalTo: celebratePill.centerYAnchor),
            celebrateNextButton.leadingAnchor.constraint(equalTo: celebrateLabel.trailingAnchor, constant: 14),
            celebrateNextButton.trailingAnchor.constraint(equalTo: celebratePill.trailingAnchor, constant: -6),
            celebrateNextButton.centerYAnchor.constraint(equalTo: celebratePill.centerYAnchor),
            celebrateNextButton.heightAnchor.constraint(equalToConstant: 34),
        ])

        dockShell.translatesAutoresizingMaskIntoConstraints = false
        dockShell.backgroundColor = Theme.woodDark
        dockShell.layer.cornerRadius = 24
        dockShell.layer.borderWidth = 3
        dockShell.layer.borderColor = Theme.woodBorder.cgColor
        dockShell.layer.shadowColor = UIColor(hex: 0x3A220A).cgColor
        dockShell.layer.shadowOpacity = 0.28
        dockShell.layer.shadowOffset = CGSize(width: 0, height: 10)
        dockShell.layer.shadowRadius = 18
        dockShell.clipsToBounds = false
        dockContainer.addSubview(dockShell)

        woodBgView.image = AssetLoader.shared.loadFullImage(relativePath: "puzzle/ui/wood-grain.webp")
        woodBgView.contentMode = .scaleAspectFill
        woodBgView.clipsToBounds = true
        woodBgView.layer.cornerRadius = 21
        woodBgView.alpha = 0.85
        woodBgView.translatesAutoresizingMaskIntoConstraints = false
        dockShell.addSubview(woodBgView)

        trayContainer.translatesAutoresizingMaskIntoConstraints = false
        dockShell.addSubview(trayContainer)

        resetButton.setImage(Theme.symbolImage("arrow.counterclockwise", pointSize: 16, weight: .bold), for: .normal)
        resetButton.setTitle(" 重拼", for: .normal)
        resetButton.titleLabel?.font = Theme.roundedFont(size: 15, weight: .heavy)
        resetButton.pillRadius = 16
        resetButton.addTarget(self, action: #selector(handleResetBench), for: .touchUpInside)
        resetButton.translatesAutoresizingMaskIntoConstraints = false
        dockShell.addSubview(resetButton)

        // Confetti overlay above everything except guide
        confettiView.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(confettiView)

        // Guide overlay
        guideOverlay.translatesAutoresizingMaskIntoConstraints = false
        guideOverlay.backgroundColor = UIColor(hex: 0x22180E, alpha: 0.78)
        guideOverlay.isHidden = true
        view.addSubview(guideOverlay)

        guideImageView.contentMode = .scaleAspectFit
        guideImageView.layer.cornerRadius = 18
        guideImageView.clipsToBounds = true
        guideImageView.translatesAutoresizingMaskIntoConstraints = false
        guideOverlay.addSubview(guideImageView)

        guideCloseButton.setImage(Theme.symbolImage("xmark", pointSize: 18, weight: .black), for: .normal)
        guideCloseButton.addTarget(self, action: #selector(handleCloseGuide), for: .touchUpInside)
        guideCloseButton.translatesAutoresizingMaskIntoConstraints = false
        guideOverlay.addSubview(guideCloseButton)

        let guideDismissTap = UITapGestureRecognizer(target: self, action: #selector(handleCloseGuide))
        guideOverlay.addGestureRecognizer(guideDismissTap)
    }

    private func setupStaticConstraints() {
        let safe = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            bgImageView.topAnchor.constraint(equalTo: view.topAnchor),
            bgImageView.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            bgImageView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            bgImageView.trailingAnchor.constraint(equalTo: view.trailingAnchor),

            spaceBackdrop.topAnchor.constraint(equalTo: view.topAnchor),
            spaceBackdrop.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            spaceBackdrop.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            spaceBackdrop.trailingAnchor.constraint(equalTo: view.trailingAnchor),

            confettiView.topAnchor.constraint(equalTo: view.topAnchor),
            confettiView.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            confettiView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            confettiView.trailingAnchor.constraint(equalTo: view.trailingAnchor),

            hudBar.topAnchor.constraint(equalTo: safe.topAnchor, constant: 12),
            hudBar.leadingAnchor.constraint(equalTo: safe.leadingAnchor, constant: 22),
            hudBar.trailingAnchor.constraint(equalTo: safe.trailingAnchor, constant: -22),
            hudBar.heightAnchor.constraint(equalToConstant: 48),

            woodBgView.topAnchor.constraint(equalTo: dockShell.topAnchor, constant: 3),
            woodBgView.bottomAnchor.constraint(equalTo: dockShell.bottomAnchor, constant: -3),
            woodBgView.leadingAnchor.constraint(equalTo: dockShell.leadingAnchor, constant: 3),
            woodBgView.trailingAnchor.constraint(equalTo: dockShell.trailingAnchor, constant: -3),

            floatBubbleLabel.centerXAnchor.constraint(equalTo: dockShell.centerXAnchor),
            floatBubbleLabel.bottomAnchor.constraint(equalTo: dockShell.topAnchor, constant: -10),
            floatBubbleLabel.heightAnchor.constraint(equalToConstant: 36),

            celebratePill.centerXAnchor.constraint(equalTo: dockShell.centerXAnchor),
            celebratePill.bottomAnchor.constraint(equalTo: dockShell.topAnchor, constant: -10),
            celebratePill.heightAnchor.constraint(equalToConstant: 46),

            guideOverlay.topAnchor.constraint(equalTo: view.topAnchor),
            guideOverlay.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            guideOverlay.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            guideOverlay.trailingAnchor.constraint(equalTo: view.trailingAnchor),

            guideImageView.topAnchor.constraint(equalTo: safe.topAnchor, constant: 48),
            guideImageView.bottomAnchor.constraint(equalTo: safe.bottomAnchor, constant: -48),
            guideImageView.leadingAnchor.constraint(equalTo: safe.leadingAnchor, constant: 48),
            guideImageView.trailingAnchor.constraint(equalTo: safe.trailingAnchor, constant: -48),

            guideCloseButton.topAnchor.constraint(equalTo: safe.topAnchor, constant: 18),
            guideCloseButton.trailingAnchor.constraint(equalTo: safe.trailingAnchor, constant: -18),
            guideCloseButton.widthAnchor.constraint(equalToConstant: 48),
            guideCloseButton.heightAnchor.constraint(equalToConstant: 48),
        ])
    }

    private func applyDynamicLayoutIfNeeded() {
        let isLandscape = view.bounds.width > view.bounds.height
        let useSideDock = isLandscape && model.isTallRig
        let mode = useSideDock ? "side" : (isLandscape ? "bottom-land" : "bottom-port")
        guard mode != lastLayoutMode else { return }
        lastLayoutMode = mode

        NSLayoutConstraint.deactivate(dynamicConstraints)
        let safe = view.safeAreaLayoutGuide

        if useSideDock {
            dynamicConstraints = [
                dockContainer.trailingAnchor.constraint(equalTo: safe.trailingAnchor, constant: -24),
                dockContainer.centerYAnchor.constraint(equalTo: stageView.centerYAnchor),
                dockContainer.widthAnchor.constraint(equalToConstant: 320),
                dockContainer.heightAnchor.constraint(equalToConstant: 440),

                dockShell.topAnchor.constraint(equalTo: dockContainer.topAnchor),
                dockShell.bottomAnchor.constraint(equalTo: dockContainer.bottomAnchor),
                dockShell.leadingAnchor.constraint(equalTo: dockContainer.leadingAnchor),
                dockShell.trailingAnchor.constraint(equalTo: dockContainer.trailingAnchor),

                resetButton.leadingAnchor.constraint(equalTo: dockShell.leadingAnchor, constant: 12),
                resetButton.trailingAnchor.constraint(equalTo: dockShell.trailingAnchor, constant: -12),
                resetButton.bottomAnchor.constraint(equalTo: dockShell.bottomAnchor, constant: -12),
                resetButton.heightAnchor.constraint(equalToConstant: 46),

                trayContainer.topAnchor.constraint(equalTo: dockShell.topAnchor, constant: 12),
                trayContainer.leadingAnchor.constraint(equalTo: dockShell.leadingAnchor, constant: 12),
                trayContainer.trailingAnchor.constraint(equalTo: dockShell.trailingAnchor, constant: -12),
                trayContainer.bottomAnchor.constraint(equalTo: resetButton.topAnchor, constant: -10),

                stageView.topAnchor.constraint(equalTo: hudBar.bottomAnchor, constant: 12),
                stageView.leadingAnchor.constraint(equalTo: safe.leadingAnchor, constant: 20),
                stageView.trailingAnchor.constraint(equalTo: dockContainer.leadingAnchor, constant: -16),
                stageView.bottomAnchor.constraint(equalTo: safe.bottomAnchor, constant: -18),
            ]
        } else {
            let dockH: CGFloat = isLandscape ? 148 : (model.parts.count >= 4 ? 216 : 164)
            dynamicConstraints = [
                dockContainer.leadingAnchor.constraint(equalTo: safe.leadingAnchor, constant: 26),
                dockContainer.trailingAnchor.constraint(equalTo: safe.trailingAnchor, constant: -26),
                dockContainer.bottomAnchor.constraint(equalTo: safe.bottomAnchor, constant: -16),
                dockContainer.heightAnchor.constraint(equalToConstant: dockH),

                dockShell.topAnchor.constraint(equalTo: dockContainer.topAnchor),
                dockShell.bottomAnchor.constraint(equalTo: dockContainer.bottomAnchor),
                dockShell.leadingAnchor.constraint(equalTo: dockContainer.leadingAnchor),
                dockShell.trailingAnchor.constraint(equalTo: dockContainer.trailingAnchor),

                resetButton.trailingAnchor.constraint(equalTo: dockShell.trailingAnchor, constant: -12),
                resetButton.topAnchor.constraint(equalTo: dockShell.topAnchor, constant: 12),
                resetButton.bottomAnchor.constraint(equalTo: dockShell.bottomAnchor, constant: -12),
                resetButton.widthAnchor.constraint(equalToConstant: 86),

                trayContainer.topAnchor.constraint(equalTo: dockShell.topAnchor, constant: 12),
                trayContainer.bottomAnchor.constraint(equalTo: dockShell.bottomAnchor, constant: -12),
                trayContainer.leadingAnchor.constraint(equalTo: dockShell.leadingAnchor, constant: 12),
                trayContainer.trailingAnchor.constraint(equalTo: resetButton.leadingAnchor, constant: -12),

                stageView.topAnchor.constraint(equalTo: hudBar.bottomAnchor, constant: 10),
                stageView.leadingAnchor.constraint(equalTo: safe.leadingAnchor, constant: 20),
                stageView.trailingAnchor.constraint(equalTo: safe.trailingAnchor, constant: -20),
                stageView.bottomAnchor.constraint(equalTo: dockContainer.topAnchor, constant: -58),
            ]
        }

        NSLayoutConstraint.activate(dynamicConstraints)
    }

    private func layoutPartTiles() {
        let bounds = trayContainer.bounds
        guard bounds.width > 10, bounds.height > 10 else { return }
        let orderedTiles = model.parts.compactMap { partTiles[$0.id] }
        let count = orderedTiles.count
        guard count > 0 else { return }

        let isLandscape = view.bounds.width > view.bounds.height
        let useSideDock = isLandscape && model.isTallRig
        let useTwoRows = useSideDock || (!isLandscape && count >= 4)

        let gap: CGFloat = 10
        if !useTwoRows {
            let tileW = (bounds.width - gap * CGFloat(count - 1)) / CGFloat(count)
            for (idx, tile) in orderedTiles.enumerated() {
                tile.frame = CGRect(
                    x: CGFloat(idx) * (tileW + gap),
                    y: 0,
                    width: tileW,
                    height: bounds.height
                )
            }
        } else {
            let cols = useSideDock ? 2 : (count >= 5 ? 3 : 2)
            let rows = Int(ceil(Double(count) / Double(cols)))
            let cellW = (bounds.width - gap * CGFloat(cols - 1)) / CGFloat(cols)
            let cellH = (bounds.height - gap * CGFloat(rows - 1)) / CGFloat(rows)

            for (idx, tile) in orderedTiles.enumerated() {
                let row = idx / cols
                let col = idx % cols
                let isLastOdd = useSideDock && (idx == count - 1) && (count % 2 == 1)
                let width = isLastOdd ? bounds.width : cellW
                tile.frame = CGRect(
                    x: isLastOdd ? 0 : CGFloat(col) * (cellW + gap),
                    y: CGFloat(row) * (cellH + gap),
                    width: width,
                    height: cellH
                )
            }
        }
    }

    // MARK: - Vehicle Loading & Round State

    private func loadVehicle(_ vehicle: Vehicle, announce: Bool) {
        pauseClock()
        cleanupDrag(springBack: false)
        confettiView.stop()
        AudioManager.shared.stopVoice()

        model = vehicle
        selectedId = nil
        let raw = ProgressStore.shared.rawJSON(for: vehicle)
        placed = ProgressStore.shared.savedParts(for: vehicle, raw: raw)
        timing = ProgressStore.shared.readTiming(raw: raw)
        clockStartedAt = nil
        resumeClock()

        // Scene background
        if vehicle.isSpaceScene {
            spaceBackdrop.isHidden = false
            bgImageView.isHidden = true
        } else {
            spaceBackdrop.isHidden = true
            bgImageView.isHidden = false
            let bgPath: String
            if vehicle.id == "polar-icebreaker" {
                bgPath = "puzzle/polar-icebreaker/arctic-dock.webp"
            } else if vehicle.id == "cable-laying-vessel" {
                bgPath = "puzzle/cable-laying-vessel/coastal-dock.webp"
            } else {
                bgPath = "puzzle/ui/workshop-studio.webp"
            }
            bgImageView.image = AssetLoader.shared.loadFullImage(relativePath: bgPath)
        }

        // HUD
        titleLabel.text = "#\(vehicle.formattedNumber) \(vehicle.name)"
        guideButton.isHidden = (vehicle.guide == nil)
        guideOverlay.isHidden = true
        if let guidePath = vehicle.guide {
            guideImageView.image = AssetLoader.shared.loadFullImage(relativePath: guidePath)
        } else {
            guideImageView.image = nil
        }

        // Stage
        stageView.configure(model: vehicle, placed: placed, selectedId: nil)

        // Rebuild part tray tiles
        partTiles.values.forEach { $0.removeFromSuperview() }
        partTiles.removeAll()
        for part in vehicle.parts {
            let tile = PartTrayTile(part: part, image: stageView.image(for: part.id))
            tile.isFitted = placed.contains(part.id)
            let gesture = UILongPressGestureRecognizer(target: self, action: #selector(handleTileGesture(_:)))
            gesture.minimumPressDuration = 0.0
            tile.addGestureRecognizer(gesture)
            trayContainer.addSubview(tile)
            partTiles[part.id] = tile
        }

        lastLayoutMode = ""
        applyDynamicLayoutIfNeeded()
        view.layoutIfNeeded()
        layoutPartTiles()

        updateMuteAppearance()
        updateProgressAndHints(justFinished: false)

        if announce {
            playDescription()
        }
    }

    private func adjacentVehicle(delta: Int) -> Vehicle {
        let idx = allVehicles.firstIndex(where: { $0.id == model.id }) ?? 0
        let nextIdx = (idx + delta + allVehicles.count) % allVehicles.count
        return allVehicles[nextIdx]
    }

    private func resumeClock() {
        if timing.elapsedMs != nil && clockStartedAt == nil && placed.count < model.parts.count {
            clockStartedAt = CACurrentMediaTime()
        }
    }

    private func checkpointClock() {
        guard let start = clockStartedAt else { return }
        let now = CACurrentMediaTime()
        timing.elapsedMs = (timing.elapsedMs ?? 0) + (now - start) * 1000.0
        clockStartedAt = now
    }

    private func pauseClock() {
        guard clockStartedAt != nil else { return }
        checkpointClock()
        clockStartedAt = nil
        persist()
    }

    private func persist() {
        ProgressStore.shared.writeParts(for: model, parts: placed, timing: timing)
        if !placed.isEmpty && placed.count < model.parts.count {
            ProgressStore.shared.lastPuzzleId = model.id
        }
    }

    private func choose(partId: String, announce: Bool) {
        guard !placed.contains(partId) else { return }
        AudioManager.shared.playSFX(.pick)
        if placed.isEmpty && timing.elapsedMs == nil {
            timing.elapsedMs = 0
            resumeClock()
            persist()
        }
        selectedId = partId
        for (id, tile) in partTiles {
            tile.isSelectedPart = (id == partId)
        }
        stageView.syncState(placed: placed, selectedId: selectedId, justInstalledId: nil)
        updateProgressAndHints(justFinished: false)
        if announce {
            playDescription()
        }
    }

    private func installSelected() {
        guard let id = selectedId, !placed.contains(id) else { return }
        checkpointClock()
        selectedId = nil
        placed.insert(id)

        let complete = placed.count == model.parts.count
        if complete, let elapsed = timing.elapsedMs {
            timing.previousSeconds = timing.seconds
            timing.seconds = max(1, Int(round(elapsed / 1000.0)))
            timing.elapsedMs = nil
            clockStartedAt = nil
        }
        persist()

        for (pid, tile) in partTiles {
            tile.isFitted = placed.contains(pid)
            tile.isSelectedPart = false
        }

        stageView.syncState(placed: placed, selectedId: nil, justInstalledId: id)
        stageView.spawnSparks(for: id)
        updateProgressAndHints(justFinished: complete)

        if complete {
            AudioManager.shared.playSFX(.celebrate)
            confettiView.burst()
            stageView.animateCelebrate()
            let feedback = ProgressStore.completionFeedback(timing: timing)
            AudioManager.shared.speak(clipId: feedback.voice)
        } else {
            AudioManager.shared.playSFX(.snap)
        }
    }

    private func updateProgressAndHints(justFinished: Bool) {
        let complete = placed.count == model.parts.count
        resetButton.isEnabled = !placed.isEmpty || selectedId != nil || timing.elapsedMs != nil

        if complete {
            progressBadge.text = "★"
            progressBadge.backgroundColor = Theme.goldBot
            progressBadge.textColor = UIColor(hex: 0x4F2C00)
        } else {
            progressBadge.text = "\(placed.count)/\(model.parts.count)"
            progressBadge.backgroundColor = Theme.coralBot
            progressBadge.textColor = .white
        }

        if complete {
            floatBubbleLabel.isHidden = true
            celebratePill.isHidden = false
            let fb = ProgressStore.completionFeedback(timing: timing)
            celebrateLabel.text = fb.text.isEmpty ? "拼好啦！" : fb.text
            let next = adjacentVehicle(delta: 1)
            celebrateNextButton.setTitle("下一辆 · \(next.name) →", for: .normal)
        } else {
            celebratePill.isHidden = true
            if let sel = selectedId, let part = model.part(id: sel) {
                floatBubbleLabel.text = "   \(part.name)   "
                floatBubbleLabel.isHidden = false
            } else {
                floatBubbleLabel.isHidden = true
            }
        }
    }

    private func playDescription() {
        guard !AudioManager.shared.isMuted else { return }
        AudioManager.shared.speak(clipId: selectedId ?? model.intro)
    }

    private func updateMuteAppearance() {
        let muted = AudioManager.shared.isMuted
        muteButton.setImage(
            Theme.symbolImage(muted ? "speaker.slash.fill" : "speaker.wave.2.fill", pointSize: 16, weight: .bold),
            for: .normal
        )
    }

    // MARK: - Unified Tap & Drag Gesture on Part Tray Tiles

    @objc private func handleTileGesture(_ gesture: UILongPressGestureRecognizer) {
        guard let tile = gesture.view as? PartTrayTile, !tile.isFitted else { return }
        let part = tile.part
        let locationInView = gesture.location(in: view)

        switch gesture.state {
        case .began:
            guard activeDrag == nil else { return }
            choose(partId: part.id, announce: false)

            // Compute proportional grip inside the fitted thumbnail (0.1...0.9)
            let tileImgFrame = tile.convert(tile.imageFrameInTile, to: view)
            let scale = min(tileImgFrame.width / CGFloat(part.w), tileImgFrame.height / CGFloat(part.h))
            let drawnW = max(1, CGFloat(part.w) * scale)
            let drawnH = max(1, CGFloat(part.h) * scale)
            let drawnX = tileImgFrame.minX + (tileImgFrame.width - drawnW) / 2.0
            let drawnY = tileImgFrame.minY + (tileImgFrame.height - drawnH) / 2.0
            let gx = max(0.1, min(0.9, (locationInView.x - drawnX) / drawnW))
            let gy = max(0.1, min(0.9, (locationInView.y - drawnY) / drawnH))

            activeDrag = ActiveDrag(
                partId: part.id,
                sourceTile: tile,
                startPoint: locationInView,
                grip: CGPoint(x: gx, y: gy),
                copyView: nil
            )

        case .changed:
            guard var drag = activeDrag, drag.partId == part.id else { return }
            let dist = hypot(locationInView.x - drag.startPoint.x, locationInView.y - drag.startPoint.y)
            guard drag.copyView != nil || dist >= 6.0 else { return }
            guard let ghostRect = stageView.ghostRect(in: view, partId: part.id) else { return }

            if drag.copyView == nil {
                let copy = UIImageView(image: stageView.image(for: part.id))
                copy.contentMode = .scaleToFill
                copy.isUserInteractionEnabled = false
                copy.layer.shadowColor = UIColor(hex: 0x3A240E).cgColor
                copy.layer.shadowOpacity = 0.28
                copy.layer.shadowOffset = CGSize(width: 0, height: 8)
                copy.layer.shadowRadius = 10
                view.addSubview(copy)
                drag.copyView = copy
                activeDrag = drag
            }

            guard let copy = drag.copyView else { return }
            copy.frame = CGRect(
                x: locationInView.x - drag.grip.x * ghostRect.width,
                y: locationInView.y - drag.grip.y * ghostRect.height,
                width: ghostRect.width,
                height: ghostRect.height
            )

            let near = HitTestEngine.isNearTarget(point: locationInView, grip: drag.grip, targetRect: ghostRect)
            stageView.setSnapReady(near, for: part.id)
            if near {
                copy.layer.shadowColor = UIColor(hex: 0xFFDE59).cgColor
                copy.layer.shadowOpacity = 0.95
                copy.layer.shadowRadius = 12
                copy.layer.shadowOffset = .zero
            } else {
                copy.layer.shadowColor = UIColor(hex: 0x3A240E).cgColor
                copy.layer.shadowOpacity = 0.28
                copy.layer.shadowRadius = 10
                copy.layer.shadowOffset = CGSize(width: 0, height: 8)
            }

        case .ended:
            guard let drag = activeDrag, drag.partId == part.id else { return }
            let ghostRect = stageView.ghostRect(in: view, partId: part.id)
            let isNear = ghostRect.map { HitTestEngine.isNearTarget(point: locationInView, grip: drag.grip, targetRect: $0) } ?? false
            let dragged = (drag.copyView != nil)
            let willFinish = dragged && isNear && (placed.count + 1 == model.parts.count)

            if !willFinish {
                playDescription()
            }
            cleanupDrag(springBack: dragged && !isNear)
            if dragged && isNear {
                installSelected()
            }

        case .cancelled, .failed:
            cleanupDrag(springBack: false)

        default:
            break
        }
    }

    private func cleanupDrag(springBack: Bool) {
        guard let drag = activeDrag else { return }
        activeDrag = nil
        stageView.setSnapReady(false, for: drag.partId)

        guard let copy = drag.copyView else { return }
        if springBack {
            let targetRect = drag.sourceTile.convert(drag.sourceTile.imageFrameInTile, to: view)
            UIView.animate(
                withDuration: 0.20,
                delay: 0,
                options: [.curveEaseOut],
                animations: {
                    copy.frame = targetRect
                    copy.alpha = 0.3
                },
                completion: { _ in
                    copy.removeFromSuperview()
                }
            )
        } else {
            copy.removeFromSuperview()
        }
    }

    // MARK: - Actions & Lifecycle

    private func observeAppLifecycle() {
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(handleAppResignActive),
            name: UIApplication.willResignActiveNotification,
            object: nil
        )
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(handleAppBecomeActive),
            name: UIApplication.didBecomeActiveNotification,
            object: nil
        )
    }

    @objc private func handleAppResignActive() {
        pauseClock()
        cleanupDrag(springBack: false)
    }

    @objc private func handleAppBecomeActive() {
        resumeClock()
    }

    @objc private func handleBack() {
        pauseClock()
        AudioManager.shared.stopVoice()
        onReturnToVehicle?(model)
        navigationController?.popViewController(animated: true)
    }

    @objc private func handlePrevVehicle() {
        AudioManager.shared.playSFX(.pick)
        loadVehicle(adjacentVehicle(delta: -1), announce: true)
    }

    @objc private func handleNextVehicle() {
        AudioManager.shared.playSFX(.pick)
        loadVehicle(adjacentVehicle(delta: 1), announce: true)
    }

    @objc private func handleListen() {
        if AudioManager.shared.isMuted {
            AudioManager.shared.isMuted = false
            updateMuteAppearance()
        }
        playDescription()
    }

    @objc private func handleToggleMute() {
        AudioManager.shared.isMuted.toggle()
        updateMuteAppearance()
    }

    @objc private func handleResetBench() {
        cleanupDrag(springBack: false)
        confettiView.stop()
        AudioManager.shared.stopVoice()
        placed.removeAll()
        selectedId = nil
        clockStartedAt = nil
        timing.elapsedMs = nil
        persist()
        loadVehicle(model, announce: false)
    }

    @objc private func handleOpenGuide() {
        guideOverlay.isHidden = false
    }

    @objc private func handleCloseGuide() {
        guideOverlay.isHidden = true
    }
}

extension WorkshopViewController: VehicleStageViewDelegate {
    func vehicleStageDidTapInstall(_ stageView: VehicleStageView) {
        installSelected()
    }
}

// MARK: - PartTrayTile

private final class PartTrayTile: UIView {
    let part: VehiclePart
    private let imageView = UIImageView()
    private let checkBadge = UIImageView()

    var isFitted: Bool = false {
        didSet { updateAppearance() }
    }

    var isSelectedPart: Bool = false {
        didSet { updateAppearance() }
    }

    var imageFrameInTile: CGRect {
        imageView.frame
    }

    init(part: VehiclePart, image: UIImage?) {
        self.part = part
        super.init(frame: .zero)
        layer.cornerRadius = 16
        layer.borderWidth = 2.5

        imageView.image = image
        imageView.contentMode = .scaleAspectFit
        imageView.isUserInteractionEnabled = false
        imageView.translatesAutoresizingMaskIntoConstraints = false
        addSubview(imageView)

        checkBadge.image = Theme.symbolImage("checkmark", pointSize: 13, weight: .black)
        checkBadge.tintColor = .white
        checkBadge.backgroundColor = Theme.mint
        checkBadge.contentMode = .center
        checkBadge.layer.cornerRadius = 12
        checkBadge.clipsToBounds = true
        checkBadge.isHidden = true
        checkBadge.translatesAutoresizingMaskIntoConstraints = false
        addSubview(checkBadge)

        NSLayoutConstraint.activate([
            imageView.topAnchor.constraint(equalTo: topAnchor, constant: 10),
            imageView.bottomAnchor.constraint(equalTo: bottomAnchor, constant: -10),
            imageView.leadingAnchor.constraint(equalTo: leadingAnchor, constant: 10),
            imageView.trailingAnchor.constraint(equalTo: trailingAnchor, constant: -10),

            checkBadge.widthAnchor.constraint(equalToConstant: 24),
            checkBadge.heightAnchor.constraint(equalToConstant: 24),
            checkBadge.topAnchor.constraint(equalTo: topAnchor, constant: 6),
            checkBadge.trailingAnchor.constraint(equalTo: trailingAnchor, constant: -6),
        ])

        updateAppearance()
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    private func updateAppearance() {
        if isFitted {
            backgroundColor = UIColor(hex: 0xF3EBDD, alpha: 0.55)
            layer.borderColor = UIColor(hex: 0xC6B79E, alpha: 0.6).cgColor
            imageView.alpha = 0.28
            checkBadge.isHidden = false
            isUserInteractionEnabled = false
        } else if isSelectedPart {
            backgroundColor = UIColor(hex: 0xFFF9DD)
            layer.borderColor = Theme.goldBot.cgColor
            imageView.alpha = 1.0
            checkBadge.isHidden = true
            isUserInteractionEnabled = true
        } else {
            backgroundColor = UIColor(hex: 0xFFFDF8, alpha: 0.96)
            layer.borderColor = Theme.creamBorder.cgColor
            imageView.alpha = 1.0
            checkBadge.isHidden = true
            isUserInteractionEnabled = true
        }
    }
}
