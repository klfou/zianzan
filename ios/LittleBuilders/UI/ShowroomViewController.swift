import UIKit

/// Sunlit storybook showroom home screen matching garage.mjs:
/// - Top HUD: brand, 7 category tabs (+ 全部), star progress, mute, settings (resume / filter / reset)
/// - Middle hero stage: vehicle info, parts preview wells, CTA + listen, podium turntable + swipeable hero
/// - Bottom dock: 6-vehicle paged UICollectionView with swipe & pager controls
final class ShowroomViewController: UIViewController {
    enum FilterMode: String {
        case all
        case todo
        case done
    }

    private let allVehicles: [Vehicle]
    private var currentGroup: VehicleGroup?
    private var filterMode: FilterMode = .all
    private var displayedVehicles: [Vehicle] = []
    private var featuredId: String?
    private var currentPage: Int = 1
    private let pageSize = 6

    // Background
    private let bgImageView = UIImageView()
    private let bgGlowView = UIView()

    // Top HUD
    private let hudBar = UIView()
    private let brandButton = UIButton(type: .custom)
    private let catScrollView = UIScrollView()
    private let catStack = UIStackView()
    private var catButtons: [String: UIButton] = [:]
    private let starPill = UIView()
    private let starLabel = UILabel()
    private let muteButton = TactileButton(style: .cream)
    private let settingsButton = TactileButton(style: .cream)

    // Middle Hero Stage
    private let heroContainer = UIView()
    private let heroStack = UIStackView()
    private let infoColumn = UIView()
    private let kickerLabel = UILabel()
    private let nameLabel = UILabel()
    private let descLabel = UILabel()
    private let partsPreviewStack = UIStackView()
    private let ctaButton = TactileButton(style: .coral)
    private let listenButton = TactileButton(style: .cream)
    private let emptyStateView = UIView()
    private let emptyLabel = UILabel()
    private let emptyResetButton = TactileButton(style: .coral)

    private let showcaseColumn = UIView()
    private let watermarkLabel = UILabel()
    private let podiumImageView = UIImageView()
    private let heroImageView = UIImageView()

    // Bottom Dock
    private let dockBar = UIView()
    private let dockSurface = UIView()
    private var dockCollectionView: UICollectionView!
    private let pagerStack = UIStackView()
    private let prevPageButton = TactileButton(style: .cream)
    private let pageIndicatorLabel = UILabel()
    private let nextPageButton = TactileButton(style: .cream)

    init(vehicles: [Vehicle]) {
        self.allVehicles = vehicles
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
        setupBackground()
        setupTopHUD()
        setupHeroStage()
        setupBottomDock()
        setupLayoutConstraints()
        rebuildList(resetPage: true)
    }

    override func viewWillAppear(_ animated: Bool) {
        super.viewWillAppear(animated)
        refreshAfterProgressChange()
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        updateResponsiveLayout()
    }

    // MARK: - Setup UI

    private func setupBackground() {
        bgImageView.contentMode = .scaleAspectFill
        bgImageView.clipsToBounds = true
        bgImageView.image = AssetLoader.shared.loadFullImage(relativePath: "puzzle/ui/showroom-studio.webp")
        bgImageView.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(bgImageView)

        bgGlowView.backgroundColor = UIColor(hex: 0xFCF6EC, alpha: 0.28)
        bgGlowView.isUserInteractionEnabled = false
        bgGlowView.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(bgGlowView)
    }

    private func setupTopHUD() {
        hudBar.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(hudBar)

        brandButton.translatesAutoresizingMaskIntoConstraints = false
        brandButton.setImage(Theme.symbolImage("wrench.and.screwdriver.fill", pointSize: 18, weight: .bold), for: .normal)
        brandButton.setTitle(" 小小工程队", for: .normal)
        brandButton.setTitleColor(Theme.ink, for: .normal)
        brandButton.tintColor = UIColor(hex: 0x935D2A)
        brandButton.titleLabel?.font = Theme.roundedFont(size: 20, weight: .heavy)
        brandButton.addTarget(self, action: #selector(handleTapBrand), for: .touchUpInside)
        hudBar.addSubview(brandButton)

        catScrollView.translatesAutoresizingMaskIntoConstraints = false
        catScrollView.showsHorizontalScrollIndicator = false
        catScrollView.alwaysBounceHorizontal = true
        hudBar.addSubview(catScrollView)

        catStack.axis = .horizontal
        catStack.spacing = 8
        catStack.alignment = .center
        catStack.translatesAutoresizingMaskIntoConstraints = false
        catScrollView.addSubview(catStack)

        let allBtn = makeCategoryButton(id: "all", title: "全部")
        catButtons["all"] = allBtn
        catStack.addArrangedSubview(allBtn)
        for group in VehicleGroup.all {
            let btn = makeCategoryButton(id: group.id, title: group.short)
            catButtons[group.id] = btn
            catStack.addArrangedSubview(btn)
        }

        starPill.translatesAutoresizingMaskIntoConstraints = false
        starPill.backgroundColor = UIColor(hex: 0xFFFDF7, alpha: 0.92)
        starPill.layer.cornerRadius = 21
        starPill.layer.borderWidth = 1.5
        starPill.layer.borderColor = Theme.creamBorder.cgColor
        hudBar.addSubview(starPill)

        let starIcon = UIImageView(image: Theme.symbolImage("star.fill", pointSize: 15, weight: .bold))
        starIcon.tintColor = Theme.goldBot
        starIcon.translatesAutoresizingMaskIntoConstraints = false
        starPill.addSubview(starIcon)

        starLabel.font = Theme.roundedFont(size: 14, weight: .heavy)
        starLabel.textColor = Theme.ink
        starLabel.translatesAutoresizingMaskIntoConstraints = false
        starPill.addSubview(starLabel)

        NSLayoutConstraint.activate([
            starIcon.leadingAnchor.constraint(equalTo: starPill.leadingAnchor, constant: 12),
            starIcon.centerYAnchor.constraint(equalTo: starPill.centerYAnchor),
            starLabel.leadingAnchor.constraint(equalTo: starIcon.trailingAnchor, constant: 5),
            starLabel.trailingAnchor.constraint(equalTo: starPill.trailingAnchor, constant: -12),
            starLabel.centerYAnchor.constraint(equalTo: starPill.centerYAnchor),
        ])

        muteButton.translatesAutoresizingMaskIntoConstraints = false
        muteButton.addTarget(self, action: #selector(handleToggleMute), for: .touchUpInside)
        hudBar.addSubview(muteButton)

        settingsButton.translatesAutoresizingMaskIntoConstraints = false
        settingsButton.setImage(Theme.symbolImage("gearshape.fill", pointSize: 17, weight: .bold), for: .normal)
        settingsButton.addTarget(self, action: #selector(handleTapSettings), for: .touchUpInside)
        hudBar.addSubview(settingsButton)
    }

    private func makeCategoryButton(id: String, title: String) -> UIButton {
        let btn = UIButton(type: .custom)
        btn.setTitle(title, for: .normal)
        btn.titleLabel?.font = Theme.roundedFont(size: 15, weight: .bold)
        btn.contentEdgeInsets = UIEdgeInsets(top: 8, left: 15, bottom: 8, right: 15)
        btn.layer.cornerRadius = 18
        btn.layer.borderWidth = 1.5
        btn.accessibilityIdentifier = id
        btn.addTarget(self, action: #selector(handleSelectCategory(_:)), for: .touchUpInside)
        return btn
    }

    private func setupHeroStage() {
        heroContainer.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(heroContainer)

        heroStack.axis = .horizontal
        heroStack.alignment = .fill
        heroStack.distribution = .fill
        heroStack.spacing = 24
        heroStack.translatesAutoresizingMaskIntoConstraints = false
        heroContainer.addSubview(heroStack)

        // Left Info Column
        infoColumn.translatesAutoresizingMaskIntoConstraints = false
        heroStack.addArrangedSubview(infoColumn)

        kickerLabel.font = Theme.roundedFont(size: 14, weight: .heavy)
        kickerLabel.textColor = UIColor(hex: 0x9C6530)
        kickerLabel.translatesAutoresizingMaskIntoConstraints = false

        nameLabel.font = Theme.roundedFont(size: 38, weight: .black)
        nameLabel.textColor = Theme.ink
        nameLabel.numberOfLines = 2
        nameLabel.adjustsFontSizeToFitWidth = true
        nameLabel.minimumScaleFactor = 0.72
        nameLabel.translatesAutoresizingMaskIntoConstraints = false

        descLabel.font = Theme.roundedFont(size: 16.5, weight: .medium)
        descLabel.textColor = Theme.inkSoft
        descLabel.numberOfLines = 2
        descLabel.translatesAutoresizingMaskIntoConstraints = false

        partsPreviewStack.axis = .horizontal
        partsPreviewStack.spacing = 10
        partsPreviewStack.alignment = .center
        partsPreviewStack.translatesAutoresizingMaskIntoConstraints = false

        ctaButton.setImage(Theme.symbolImage("puzzlepiece.fill", pointSize: 18, weight: .bold), for: .normal)
        ctaButton.setTitle(" 开始拼装", for: .normal)
        ctaButton.titleLabel?.font = Theme.roundedFont(size: 18, weight: .heavy)
        ctaButton.contentEdgeInsets = UIEdgeInsets(top: 13, left: 24, bottom: 13, right: 26)
        ctaButton.addTarget(self, action: #selector(handleStartWorkshop), for: .touchUpInside)
        ctaButton.translatesAutoresizingMaskIntoConstraints = false

        listenButton.setImage(Theme.symbolImage("speaker.wave.2.fill", pointSize: 16, weight: .bold), for: .normal)
        listenButton.setTitle(" 听介绍", for: .normal)
        listenButton.titleLabel?.font = Theme.roundedFont(size: 16, weight: .bold)
        listenButton.contentEdgeInsets = UIEdgeInsets(top: 12, left: 18, bottom: 12, right: 20)
        listenButton.addTarget(self, action: #selector(handlePreviewListen), for: .touchUpInside)
        listenButton.translatesAutoresizingMaskIntoConstraints = false

        let actionRow = UIStackView(arrangedSubviews: [ctaButton, listenButton])
        actionRow.axis = .horizontal
        actionRow.spacing = 12
        actionRow.alignment = .center
        actionRow.translatesAutoresizingMaskIntoConstraints = false

        let infoVStack = UIStackView(arrangedSubviews: [kickerLabel, nameLabel, descLabel, partsPreviewStack, actionRow])
        infoVStack.axis = .vertical
        infoVStack.alignment = .leading
        infoVStack.spacing = 12
        infoVStack.setCustomSpacing(4, after: kickerLabel)
        infoVStack.setCustomSpacing(16, after: descLabel)
        infoVStack.setCustomSpacing(20, after: partsPreviewStack)
        infoVStack.translatesAutoresizingMaskIntoConstraints = false
        infoColumn.addSubview(infoVStack)

        NSLayoutConstraint.activate([
            infoVStack.leadingAnchor.constraint(equalTo: infoColumn.leadingAnchor),
            infoVStack.trailingAnchor.constraint(equalTo: infoColumn.trailingAnchor),
            infoVStack.centerYAnchor.constraint(equalTo: infoColumn.centerYAnchor),
        ])

        // Right Showcase Column
        showcaseColumn.translatesAutoresizingMaskIntoConstraints = false
        heroStack.addArrangedSubview(showcaseColumn)

        watermarkLabel.font = Theme.roundedFont(size: 168, weight: .black)
        watermarkLabel.textColor = UIColor(hex: 0x6B4B28, alpha: 0.09)
        watermarkLabel.textAlignment = .right
        watermarkLabel.translatesAutoresizingMaskIntoConstraints = false
        showcaseColumn.addSubview(watermarkLabel)

        podiumImageView.image = AssetLoader.shared.loadFullImage(relativePath: "puzzle/ui/podium.webp")
        podiumImageView.contentMode = .scaleAspectFit
        podiumImageView.isUserInteractionEnabled = false
        podiumImageView.translatesAutoresizingMaskIntoConstraints = false
        showcaseColumn.addSubview(podiumImageView)

        heroImageView.contentMode = .scaleAspectFit
        heroImageView.isUserInteractionEnabled = true
        heroImageView.layer.shadowColor = UIColor(hex: 0x3A240E).cgColor
        heroImageView.layer.shadowOpacity = 0.22
        heroImageView.layer.shadowOffset = CGSize(width: 0, height: 12)
        heroImageView.layer.shadowRadius = 16
        heroImageView.translatesAutoresizingMaskIntoConstraints = false
        showcaseColumn.addSubview(heroImageView)

        let heroTap = UITapGestureRecognizer(target: self, action: #selector(handleStartWorkshop))
        heroImageView.addGestureRecognizer(heroTap)

        let swipeLeft = UISwipeGestureRecognizer(target: self, action: #selector(handleHeroSwipe(_:)))
        swipeLeft.direction = .left
        showcaseColumn.addGestureRecognizer(swipeLeft)

        let swipeRight = UISwipeGestureRecognizer(target: self, action: #selector(handleHeroSwipe(_:)))
        swipeRight.direction = .right
        showcaseColumn.addGestureRecognizer(swipeRight)

        NSLayoutConstraint.activate([
            watermarkLabel.trailingAnchor.constraint(equalTo: showcaseColumn.trailingAnchor, constant: -8),
            watermarkLabel.topAnchor.constraint(equalTo: showcaseColumn.topAnchor, constant: -6),

            podiumImageView.leadingAnchor.constraint(equalTo: showcaseColumn.leadingAnchor, constant: 18),
            podiumImageView.trailingAnchor.constraint(equalTo: showcaseColumn.trailingAnchor, constant: -18),
            podiumImageView.bottomAnchor.constraint(equalTo: showcaseColumn.bottomAnchor, constant: -2),
            podiumImageView.heightAnchor.constraint(equalTo: showcaseColumn.heightAnchor, multiplier: 0.30),

            heroImageView.leadingAnchor.constraint(equalTo: showcaseColumn.leadingAnchor, constant: 16),
            heroImageView.trailingAnchor.constraint(equalTo: showcaseColumn.trailingAnchor, constant: -16),
            heroImageView.topAnchor.constraint(equalTo: showcaseColumn.topAnchor, constant: 8),
            heroImageView.bottomAnchor.constraint(equalTo: podiumImageView.bottomAnchor, constant: -18),
        ])

        // Empty filter state
        emptyStateView.translatesAutoresizingMaskIntoConstraints = false
        emptyStateView.isHidden = true
        heroContainer.addSubview(emptyStateView)

        emptyLabel.font = Theme.roundedFont(size: 24, weight: .bold)
        emptyLabel.textColor = Theme.ink
        emptyLabel.textAlignment = .center
        emptyLabel.translatesAutoresizingMaskIntoConstraints = false
        emptyStateView.addSubview(emptyLabel)

        emptyResetButton.setTitle("查看全部车辆", for: .normal)
        emptyResetButton.contentEdgeInsets = UIEdgeInsets(top: 12, left: 24, bottom: 12, right: 24)
        emptyResetButton.addTarget(self, action: #selector(handleClearFilter), for: .touchUpInside)
        emptyResetButton.translatesAutoresizingMaskIntoConstraints = false
        emptyStateView.addSubview(emptyResetButton)

        NSLayoutConstraint.activate([
            emptyLabel.centerXAnchor.constraint(equalTo: emptyStateView.centerXAnchor),
            emptyLabel.centerYAnchor.constraint(equalTo: emptyStateView.centerYAnchor, constant: -24),
            emptyResetButton.topAnchor.constraint(equalTo: emptyLabel.bottomAnchor, constant: 18),
            emptyResetButton.centerXAnchor.constraint(equalTo: emptyStateView.centerXAnchor),
        ])
    }

    private func setupBottomDock() {
        dockBar.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(dockBar)

        dockSurface.translatesAutoresizingMaskIntoConstraints = false
        dockSurface.backgroundColor = UIColor(hex: 0xFFFBF2, alpha: 0.88)
        dockSurface.layer.cornerRadius = 26
        dockSurface.layer.borderWidth = 1.5
        dockSurface.layer.borderColor = UIColor(white: 1.0, alpha: 0.9).cgColor
        dockSurface.layer.shadowColor = UIColor(hex: 0x4A3218).cgColor
        dockSurface.layer.shadowOpacity = 0.16
        dockSurface.layer.shadowOffset = CGSize(width: 0, height: 8)
        dockSurface.layer.shadowRadius = 18
        dockBar.addSubview(dockSurface)

        let layout = UICollectionViewFlowLayout()
        layout.scrollDirection = .horizontal
        layout.minimumLineSpacing = 0
        layout.minimumInteritemSpacing = 0

        dockCollectionView = UICollectionView(frame: .zero, collectionViewLayout: layout)
        dockCollectionView.translatesAutoresizingMaskIntoConstraints = false
        dockCollectionView.backgroundColor = .clear
        dockCollectionView.isPagingEnabled = true
        dockCollectionView.showsHorizontalScrollIndicator = false
        dockCollectionView.dataSource = self
        dockCollectionView.delegate = self
        dockCollectionView.register(ShelfPageCell.self, forCellWithReuseIdentifier: ShelfPageCell.reuseId)
        dockSurface.addSubview(dockCollectionView)

        prevPageButton.setImage(Theme.symbolImage("chevron.left", pointSize: 15, weight: .bold), for: .normal)
        prevPageButton.addTarget(self, action: #selector(handlePrevPage), for: .touchUpInside)
        prevPageButton.translatesAutoresizingMaskIntoConstraints = false

        nextPageButton.setImage(Theme.symbolImage("chevron.right", pointSize: 15, weight: .bold), for: .normal)
        nextPageButton.addTarget(self, action: #selector(handleNextPage), for: .touchUpInside)
        nextPageButton.translatesAutoresizingMaskIntoConstraints = false

        pageIndicatorLabel.font = Theme.roundedFont(size: 13.5, weight: .heavy)
        pageIndicatorLabel.textColor = Theme.inkSoft
        pageIndicatorLabel.textAlignment = .center
        pageIndicatorLabel.translatesAutoresizingMaskIntoConstraints = false

        pagerStack.axis = .horizontal
        pagerStack.alignment = .center
        pagerStack.spacing = 8
        pagerStack.translatesAutoresizingMaskIntoConstraints = false
        pagerStack.addArrangedSubview(prevPageButton)
        pagerStack.addArrangedSubview(pageIndicatorLabel)
        pagerStack.addArrangedSubview(nextPageButton)
        dockSurface.addSubview(pagerStack)

        NSLayoutConstraint.activate([
            prevPageButton.widthAnchor.constraint(equalToConstant: 36),
            prevPageButton.heightAnchor.constraint(equalToConstant: 36),
            nextPageButton.widthAnchor.constraint(equalToConstant: 36),
            nextPageButton.heightAnchor.constraint(equalToConstant: 36),
            pageIndicatorLabel.widthAnchor.constraint(greaterThanOrEqualToConstant: 42),
        ])
    }

    private func setupLayoutConstraints() {
        let safe = view.safeAreaLayoutGuide
        let infoWidth = infoColumn.widthAnchor.constraint(equalTo: heroStack.widthAnchor, multiplier: 0.44)
        infoWidth.priority = .defaultHigh

        NSLayoutConstraint.activate([
            bgImageView.topAnchor.constraint(equalTo: view.topAnchor),
            bgImageView.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            bgImageView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            bgImageView.trailingAnchor.constraint(equalTo: view.trailingAnchor),

            bgGlowView.topAnchor.constraint(equalTo: view.topAnchor),
            bgGlowView.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            bgGlowView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            bgGlowView.trailingAnchor.constraint(equalTo: view.trailingAnchor),

            hudBar.topAnchor.constraint(equalTo: safe.topAnchor, constant: 14),
            hudBar.leadingAnchor.constraint(equalTo: safe.leadingAnchor, constant: 24),
            hudBar.trailingAnchor.constraint(equalTo: safe.trailingAnchor, constant: -24),
            hudBar.heightAnchor.constraint(equalToConstant: 46),

            brandButton.leadingAnchor.constraint(equalTo: hudBar.leadingAnchor),
            brandButton.centerYAnchor.constraint(equalTo: hudBar.centerYAnchor),

            settingsButton.trailingAnchor.constraint(equalTo: hudBar.trailingAnchor),
            settingsButton.centerYAnchor.constraint(equalTo: hudBar.centerYAnchor),
            settingsButton.widthAnchor.constraint(equalToConstant: 42),
            settingsButton.heightAnchor.constraint(equalToConstant: 42),

            muteButton.trailingAnchor.constraint(equalTo: settingsButton.leadingAnchor, constant: -10),
            muteButton.centerYAnchor.constraint(equalTo: hudBar.centerYAnchor),
            muteButton.widthAnchor.constraint(equalToConstant: 42),
            muteButton.heightAnchor.constraint(equalToConstant: 42),

            starPill.trailingAnchor.constraint(equalTo: muteButton.leadingAnchor, constant: -10),
            starPill.centerYAnchor.constraint(equalTo: hudBar.centerYAnchor),
            starPill.heightAnchor.constraint(equalToConstant: 42),

            catScrollView.leadingAnchor.constraint(equalTo: brandButton.trailingAnchor, constant: 18),
            catScrollView.trailingAnchor.constraint(equalTo: starPill.leadingAnchor, constant: -16),
            catScrollView.topAnchor.constraint(equalTo: hudBar.topAnchor),
            catScrollView.bottomAnchor.constraint(equalTo: hudBar.bottomAnchor),

            catStack.leadingAnchor.constraint(equalTo: catScrollView.contentLayoutGuide.leadingAnchor),
            catStack.trailingAnchor.constraint(equalTo: catScrollView.contentLayoutGuide.trailingAnchor),
            catStack.topAnchor.constraint(equalTo: catScrollView.contentLayoutGuide.topAnchor),
            catStack.bottomAnchor.constraint(equalTo: catScrollView.contentLayoutGuide.bottomAnchor),
            catStack.heightAnchor.constraint(equalTo: catScrollView.frameLayoutGuide.heightAnchor),

            dockBar.leadingAnchor.constraint(equalTo: safe.leadingAnchor, constant: 24),
            dockBar.trailingAnchor.constraint(equalTo: safe.trailingAnchor, constant: -24),
            dockBar.bottomAnchor.constraint(equalTo: safe.bottomAnchor, constant: -14),
            dockBar.heightAnchor.constraint(equalToConstant: 146),

            dockSurface.topAnchor.constraint(equalTo: dockBar.topAnchor),
            dockSurface.bottomAnchor.constraint(equalTo: dockBar.bottomAnchor),
            dockSurface.leadingAnchor.constraint(equalTo: dockBar.leadingAnchor),
            dockSurface.trailingAnchor.constraint(equalTo: dockBar.trailingAnchor),

            pagerStack.trailingAnchor.constraint(equalTo: dockSurface.trailingAnchor, constant: -14),
            pagerStack.centerYAnchor.constraint(equalTo: dockSurface.centerYAnchor),

            dockCollectionView.leadingAnchor.constraint(equalTo: dockSurface.leadingAnchor, constant: 12),
            dockCollectionView.trailingAnchor.constraint(equalTo: pagerStack.leadingAnchor, constant: -10),
            dockCollectionView.topAnchor.constraint(equalTo: dockSurface.topAnchor, constant: 10),
            dockCollectionView.bottomAnchor.constraint(equalTo: dockSurface.bottomAnchor, constant: -10),

            heroContainer.topAnchor.constraint(equalTo: hudBar.bottomAnchor, constant: 10),
            heroContainer.leadingAnchor.constraint(equalTo: safe.leadingAnchor, constant: 32),
            heroContainer.trailingAnchor.constraint(equalTo: safe.trailingAnchor, constant: -32),
            heroContainer.bottomAnchor.constraint(equalTo: dockBar.topAnchor, constant: -12),

            heroStack.topAnchor.constraint(equalTo: heroContainer.topAnchor),
            heroStack.bottomAnchor.constraint(equalTo: heroContainer.bottomAnchor),
            heroStack.leadingAnchor.constraint(equalTo: heroContainer.leadingAnchor),
            heroStack.trailingAnchor.constraint(equalTo: heroContainer.trailingAnchor),
            infoWidth,

            emptyStateView.topAnchor.constraint(equalTo: heroContainer.topAnchor),
            emptyStateView.bottomAnchor.constraint(equalTo: heroContainer.bottomAnchor),
            emptyStateView.leadingAnchor.constraint(equalTo: heroContainer.leadingAnchor),
            emptyStateView.trailingAnchor.constraint(equalTo: heroContainer.trailingAnchor),
        ])
    }

    private func updateResponsiveLayout() {
        let isPortrait = view.bounds.height > view.bounds.width
        heroStack.axis = isPortrait ? .vertical : .horizontal
        if let layout = dockCollectionView.collectionViewLayout as? UICollectionViewFlowLayout {
            let targetSize = dockCollectionView.bounds.size
            if targetSize.width > 10 && targetSize.height > 10 && layout.itemSize != targetSize {
                layout.itemSize = targetSize
                layout.invalidateLayout()
                scrollToCurrentPage(animated: false)
            }
        }
    }

    // MARK: - State & Rendering

    private var totalPages: Int {
        max(1, Int(ceil(Double(displayedVehicles.count) / Double(pageSize))))
    }

    private func baseVehicles() -> [Vehicle] {
        if let grp = currentGroup {
            return allVehicles.filter { $0.resolvedGroupId == grp.id }
        }
        return allVehicles.reversed()
    }

    private func rebuildList(resetPage: Bool) {
        let base = baseVehicles()
        switch filterMode {
        case .all:
            displayedVehicles = base
        case .todo:
            displayedVehicles = base.filter { ProgressStore.shared.savedParts(for: $0).count < $0.parts.count }
        case .done:
            displayedVehicles = base.filter { ProgressStore.shared.savedParts(for: $0).count == $0.parts.count }
        }

        if resetPage {
            currentPage = 1
        } else {
            currentPage = max(1, min(currentPage, totalPages))
        }

        resolveFeaturedForCurrentPage()
        updateCategoryTabsAppearance()
        updateHUDStats()
        updateHeroStage()
        updatePager()
        dockCollectionView.reloadData()
        scrollToCurrentPage(animated: false)
    }

    private func refreshAfterProgressChange() {
        updateHUDStats()
        updateHeroStage()
        dockCollectionView.reloadData()
    }

    private func vehiclesOnPage(_ page: Int) -> [Vehicle] {
        let start = max(0, (page - 1) * pageSize)
        guard start < displayedVehicles.count else { return [] }
        let end = min(displayedVehicles.count, start + pageSize)
        return Array(displayedVehicles[start..<end])
    }

    private func resolveFeaturedForCurrentPage() {
        let slice = vehiclesOnPage(currentPage)
        guard !slice.isEmpty else {
            featuredId = nil
            return
        }
        if let id = featuredId, slice.contains(where: { $0.id == id }) {
            return
        }
        featuredId = slice[0].id
    }

    private var featuredVehicle: Vehicle? {
        guard let id = featuredId else { return nil }
        return displayedVehicles.first { $0.id == id }
    }

    private func updateCategoryTabsAppearance() {
        let activeKey = currentGroup?.id ?? "all"
        for (key, button) in catButtons {
            let active = (key == activeKey)
            if active {
                if let grp = VehicleGroup.all.first(where: { $0.id == key }) {
                    button.backgroundColor = grp.tabColor
                    button.setTitleColor(grp.tabInk, for: .normal)
                    button.layer.borderColor = UIColor(white: 1.0, alpha: 0.7).cgColor
                } else {
                    button.backgroundColor = Theme.ink
                    button.setTitleColor(.white, for: .normal)
                    button.layer.borderColor = Theme.ink.cgColor
                }
            } else {
                button.backgroundColor = UIColor(hex: 0xFFFDF7, alpha: 0.85)
                button.setTitleColor(Theme.inkSoft, for: .normal)
                button.layer.borderColor = Theme.creamBorder.cgColor
            }
        }
    }

    private func updateHUDStats() {
        let finished = allVehicles.filter { ProgressStore.shared.savedParts(for: $0).count == $0.parts.count }.count
        starLabel.text = "\(finished)/\(allVehicles.count)"
        let muted = AudioManager.shared.isMuted
        muteButton.setImage(
            Theme.symbolImage(muted ? "speaker.slash.fill" : "speaker.wave.2.fill", pointSize: 16, weight: .bold),
            for: .normal
        )
    }

    private func updateHeroStage() {
        guard let vehicle = featuredVehicle else {
            heroStack.isHidden = true
            emptyStateView.isHidden = false
            emptyLabel.text = filterMode == .todo
                ? "太棒啦！这一类已经全部拼好啦"
                : "这一类还没有拼好的车，挑一辆开始吧"
            return
        }

        heroStack.isHidden = false
        emptyStateView.isHidden = true

        let grp = VehicleGroup.find(id: vehicle.resolvedGroupId)
        let fitted = ProgressStore.shared.savedParts(for: vehicle)
        let done = fitted.count == vehicle.parts.count
        let wip = !fitted.isEmpty && !done

        kickerLabel.text = "NO.\(vehicle.formattedNumber) · \(grp.name)"
        nameLabel.text = vehicle.name
        descLabel.text = vehicle.introText ?? "包含 \(vehicle.parts.count) 个独立机械组件，点击开始拼装。"
        watermarkLabel.text = "\(vehicle.number)"

        let ctaText = done ? " 再拼一次" : (wip ? " 继续拼装 · \(fitted.count)/\(vehicle.parts.count)" : " 开始拼装")
        ctaButton.setTitle(ctaText, for: .normal)

        // Rebuild mini part preview wells
        partsPreviewStack.arrangedSubviews.forEach {
            partsPreviewStack.removeArrangedSubview($0)
            $0.removeFromSuperview()
        }
        let tileSide: CGFloat = vehicle.parts.count >= 5 ? 58 : 66
        for part in vehicle.parts {
            let well = UIView()
            well.translatesAutoresizingMaskIntoConstraints = false
            well.backgroundColor = UIColor(hex: 0xFFFBF2, alpha: 0.94)
            well.layer.cornerRadius = 14
            well.layer.borderWidth = 1.5
            well.layer.borderColor = fitted.contains(part.id) ? Theme.mint.cgColor : Theme.creamBorder.cgColor

            let iv = UIImageView()
            iv.contentMode = .scaleAspectFit
            iv.translatesAutoresizingMaskIntoConstraints = false
            well.addSubview(iv)

            NSLayoutConstraint.activate([
                well.widthAnchor.constraint(equalToConstant: tileSide),
                well.heightAnchor.constraint(equalToConstant: tileSide),
                iv.topAnchor.constraint(equalTo: well.topAnchor, constant: 6),
                iv.bottomAnchor.constraint(equalTo: well.bottomAnchor, constant: -6),
                iv.leadingAnchor.constraint(equalTo: well.leadingAnchor, constant: 6),
                iv.trailingAnchor.constraint(equalTo: well.trailingAnchor, constant: -6),
            ])

            AssetLoader.shared.loadThumbnail(relativePath: part.file, maxPixelSize: 160) { [weak iv] image in
                iv?.image = image
            }

            if fitted.contains(part.id) {
                let badge = UIImageView(image: Theme.symbolImage("checkmark", pointSize: 10, weight: .black))
                badge.tintColor = .white
                badge.backgroundColor = Theme.mint
                badge.contentMode = .center
                badge.layer.cornerRadius = 9
                badge.clipsToBounds = true
                badge.translatesAutoresizingMaskIntoConstraints = false
                well.addSubview(badge)
                NSLayoutConstraint.activate([
                    badge.widthAnchor.constraint(equalToConstant: 18),
                    badge.heightAnchor.constraint(equalToConstant: 18),
                    badge.topAnchor.constraint(equalTo: well.topAnchor, constant: -4),
                    badge.trailingAnchor.constraint(equalTo: well.trailingAnchor, constant: 4),
                ])
            }
            partsPreviewStack.addArrangedSubview(well)
        }

        let targetId = vehicle.id
        AssetLoader.shared.loadThumbnail(relativePath: vehicle.thumbnailFile, maxPixelSize: 960) { [weak self] image in
            guard let self = self, self.featuredId == targetId else { return }
            UIView.transition(with: self.heroImageView, duration: 0.16, options: .transitionCrossDissolve) {
                self.heroImageView.image = image
            }
        }
    }

    private func updatePager() {
        let pages = totalPages
        pagerStack.isHidden = pages <= 1
        prevPageButton.isEnabled = currentPage > 1
        nextPageButton.isEnabled = currentPage < pages
        pageIndicatorLabel.text = "\(currentPage)/\(pages)"
    }

    private func scrollToCurrentPage(animated: Bool) {
        let pageIndex = max(0, min(currentPage - 1, totalPages - 1))
        guard dockCollectionView.bounds.width > 10 else { return }
        let offset = CGPoint(x: CGFloat(pageIndex) * dockCollectionView.bounds.width, y: 0)
        dockCollectionView.setContentOffset(offset, animated: animated)
    }

    private func openWorkshop(for vehicle: Vehicle) {
        AudioManager.shared.stopVoice()
        let vc = WorkshopViewController(allVehicles: allVehicles, initialVehicle: vehicle)
        vc.onReturnToVehicle = { [weak self] lastVehicle in
            guard let self = self else { return }
            if let idx = self.displayedVehicles.firstIndex(where: { $0.id == lastVehicle.id }) {
                self.featuredId = lastVehicle.id
                self.currentPage = (idx / self.pageSize) + 1
                self.updatePager()
                self.scrollToCurrentPage(animated: false)
            }
            self.refreshAfterProgressChange()
        }
        navigationController?.pushViewController(vc, animated: true)
    }

    // MARK: - Actions

    @objc private func handleTapBrand() {
        currentGroup = nil
        filterMode = .all
        featuredId = nil
        AudioManager.shared.playSFX(.pick)
        rebuildList(resetPage: true)
    }

    @objc private func handleSelectCategory(_ sender: UIButton) {
        guard let key = sender.accessibilityIdentifier else { return }
        currentGroup = VehicleGroup.all.first { $0.id == key }
        filterMode = .all
        featuredId = nil
        AudioManager.shared.playSFX(.pick)
        rebuildList(resetPage: true)
    }

    @objc private func handleToggleMute() {
        AudioManager.shared.isMuted.toggle()
        updateHUDStats()
    }

    @objc private func handleTapSettings() {
        let base = baseVehicles()
        let doneCount = base.filter { ProgressStore.shared.savedParts(for: $0).count == $0.parts.count }.count
        let todoCount = base.count - doneCount

        let unfinished = allVehicles.filter {
            let c = ProgressStore.shared.savedParts(for: $0).count
            return c > 0 && c < $0.parts.count
        }
        let resumeVehicle = unfinished.first { $0.id == ProgressStore.shared.lastPuzzleId } ?? unfinished.first

        let sheet = UIAlertController(title: "展厅设置与筛选", message: nil, preferredStyle: .actionSheet)
        if let resume = resumeVehicle {
            sheet.addAction(UIAlertAction(title: "继续拼装 · \(resume.name)", style: .default) { [weak self] _ in
                self?.openWorkshop(for: resume)
            })
        }

        sheet.addAction(UIAlertAction(title: (filterMode == .all ? "✓ " : "") + "显示全部 (\(base.count))", style: .default) { [weak self] _ in
            self?.filterMode = .all
            self?.featuredId = nil
            self?.rebuildList(resetPage: true)
        })
        sheet.addAction(UIAlertAction(title: (filterMode == .todo ? "✓ " : "") + "只看未拼 (\(todoCount))", style: .default) { [weak self] _ in
            self?.filterMode = .todo
            self?.featuredId = nil
            self?.rebuildList(resetPage: true)
        })
        sheet.addAction(UIAlertAction(title: (filterMode == .done ? "✓ " : "") + "只看已拼 (\(doneCount))", style: .default) { [weak self] _ in
            self?.filterMode = .done
            self?.featuredId = nil
            self?.rebuildList(resetPage: true)
        })

        let hasAnyProgress = allVehicles.contains {
            !ProgressStore.shared.savedParts(for: $0).isEmpty || ProgressStore.shared.readTiming(for: $0).elapsedMs != nil
        }
        if hasAnyProgress {
            sheet.addAction(UIAlertAction(title: "重置所有车辆进度", style: .destructive) { [weak self] _ in
                self?.confirmResetAll()
            })
        }
        sheet.addAction(UIAlertAction(title: "取消", style: .cancel))

        if let popover = sheet.popoverPresentationController {
            popover.sourceView = settingsButton
            popover.sourceRect = settingsButton.bounds
        }
        present(sheet, animated: true)
    }

    private func confirmResetAll() {
        let alert = UIAlertController(
            title: "重置所有车辆？",
            message: "已拼好和拼到一半的车都会从头开始。",
            preferredStyle: .alert
        )
        alert.addAction(UIAlertAction(title: "取消", style: .cancel))
        alert.addAction(UIAlertAction(title: "确认重置", style: .destructive) { [weak self] _ in
            guard let self = self else { return }
            ProgressStore.shared.clearAllProgress(vehicles: self.allVehicles)
            self.rebuildList(resetPage: true)
        })
        present(alert, animated: true)
    }

    @objc private func handleClearFilter() {
        filterMode = .all
        featuredId = nil
        rebuildList(resetPage: true)
    }

    @objc private func handleStartWorkshop() {
        guard let vehicle = featuredVehicle else { return }
        openWorkshop(for: vehicle)
    }

    @objc private func handlePreviewListen() {
        guard let vehicle = featuredVehicle else { return }
        if AudioManager.shared.isMuted {
            AudioManager.shared.isMuted = false
            updateHUDStats()
        }
        AudioManager.shared.speak(clipId: vehicle.intro)
    }

    @objc private func handleHeroSwipe(_ gesture: UISwipeGestureRecognizer) {
        guard displayedVehicles.count > 1,
              let curIdx = displayedVehicles.firstIndex(where: { $0.id == featuredId }) else {
            return
        }
        let delta = (gesture.direction == .left) ? 1 : -1
        let nextIdx = (curIdx + delta + displayedVehicles.count) % displayedVehicles.count
        let nextVehicle = displayedVehicles[nextIdx]
        let targetPage = (nextIdx / pageSize) + 1
        featuredId = nextVehicle.id
        AudioManager.shared.playSFX(.pick)
        if targetPage != currentPage {
            currentPage = targetPage
            updatePager()
            scrollToCurrentPage(animated: true)
        }
        updateHeroStage()
        dockCollectionView.reloadData()
    }

    @objc private func handlePrevPage() {
        guard currentPage > 1 else { return }
        currentPage -= 1
        resolveFeaturedForCurrentPage()
        updatePager()
        updateHeroStage()
        scrollToCurrentPage(animated: true)
        dockCollectionView.reloadData()
    }

    @objc private func handleNextPage() {
        guard currentPage < totalPages else { return }
        currentPage += 1
        resolveFeaturedForCurrentPage()
        updatePager()
        updateHeroStage()
        scrollToCurrentPage(animated: true)
        dockCollectionView.reloadData()
    }
}

// MARK: - UICollectionViewDataSource & Delegate (6-vehicle Shelf Pages)

extension ShowroomViewController: UICollectionViewDataSource, UICollectionViewDelegate {
    func collectionView(_ collectionView: UICollectionView, numberOfItemsInSection section: Int) -> Int {
        totalPages
    }

    func collectionView(_ collectionView: UICollectionView, cellForItemAt indexPath: IndexPath) -> UICollectionViewCell {
        guard let cell = collectionView.dequeueReusableCell(withReuseIdentifier: ShelfPageCell.reuseId, for: indexPath) as? ShelfPageCell else {
            return UICollectionViewCell()
        }
        let slice = vehiclesOnPage(indexPath.item + 1)
        cell.configure(vehicles: slice, featuredId: featuredId, slotCount: pageSize) { [weak self] vehicle in
            guard let self = self else { return }
            if self.featuredId == vehicle.id {
                self.openWorkshop(for: vehicle)
            } else {
                self.featuredId = vehicle.id
                AudioManager.shared.playSFX(.pick)
                self.updateHeroStage()
                self.dockCollectionView.reloadData()
            }
        }
        return cell
    }

    func scrollViewDidEndDecelerating(_ scrollView: UIScrollView) {
        syncPageFromScroll(scrollView)
    }

    func scrollViewDidEndDragging(_ scrollView: UIScrollView, willDecelerate decelerate: Bool) {
        if !decelerate { syncPageFromScroll(scrollView) }
    }

    private func syncPageFromScroll(_ scrollView: UIScrollView) {
        guard scrollView.bounds.width > 10 else { return }
        let page = Int(round(scrollView.contentOffset.x / scrollView.bounds.width)) + 1
        let clamped = max(1, min(page, totalPages))
        guard clamped != currentPage else { return }
        currentPage = clamped
        resolveFeaturedForCurrentPage()
        updatePager()
        updateHeroStage()
        dockCollectionView.reloadData()
    }
}

// MARK: - ShelfPageCell & VehicleThumbCard

private final class ShelfPageCell: UICollectionViewCell {
    static let reuseId = "ShelfPageCell"

    private let stack = UIStackView()
    private var cards: [VehicleThumbCard] = []

    override init(frame: CGRect) {
        super.init(frame: frame)
        stack.axis = .horizontal
        stack.distribution = .fillEqually
        stack.spacing = 10
        stack.translatesAutoresizingMaskIntoConstraints = false
        contentView.addSubview(stack)

        NSLayoutConstraint.activate([
            stack.topAnchor.constraint(equalTo: contentView.topAnchor),
            stack.bottomAnchor.constraint(equalTo: contentView.bottomAnchor),
            stack.leadingAnchor.constraint(equalTo: contentView.leadingAnchor),
            stack.trailingAnchor.constraint(equalTo: contentView.trailingAnchor),
        ])
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    func configure(
        vehicles: [Vehicle],
        featuredId: String?,
        slotCount: Int,
        onTap: @escaping (Vehicle) -> Void
    ) {
        if cards.count != slotCount {
            cards.forEach {
                stack.removeArrangedSubview($0)
                $0.removeFromSuperview()
            }
            cards = (0..<slotCount).map { _ in
                let card = VehicleThumbCard()
                stack.addArrangedSubview(card)
                return card
            }
        }

        for i in 0..<slotCount {
            if i < vehicles.count {
                let v = vehicles[i]
                cards[i].isHidden = false
                cards[i].alpha = 1
                cards[i].configure(vehicle: v, isFeatured: v.id == featuredId, onTap: onTap)
            } else {
                cards[i].alpha = 0
                cards[i].isUserInteractionEnabled = false
            }
        }
    }
}

private final class VehicleThumbCard: UIControl {
    private let imageView = UIImageView()
    private let titleLabel = UILabel()
    private let badgeLabel = UILabel()
    private let starIcon = UIImageView()

    private var vehicle: Vehicle?
    private var onTap: ((Vehicle) -> Void)?

    override init(frame: CGRect) {
        super.init(frame: frame)
        layer.cornerRadius = 16
        layer.borderWidth = 2
        clipsToBounds = true

        imageView.contentMode = .scaleAspectFit
        imageView.isUserInteractionEnabled = false
        imageView.translatesAutoresizingMaskIntoConstraints = false
        addSubview(imageView)

        titleLabel.font = Theme.roundedFont(size: 13, weight: .bold)
        titleLabel.textColor = Theme.ink
        titleLabel.textAlignment = .center
        titleLabel.lineBreakMode = .byTruncatingTail
        titleLabel.translatesAutoresizingMaskIntoConstraints = false
        addSubview(titleLabel)

        badgeLabel.font = Theme.roundedFont(size: 11, weight: .heavy)
        badgeLabel.textColor = .white
        badgeLabel.backgroundColor = Theme.coralBot
        badgeLabel.textAlignment = .center
        badgeLabel.layer.cornerRadius = 9
        badgeLabel.clipsToBounds = true
        badgeLabel.isHidden = true
        badgeLabel.translatesAutoresizingMaskIntoConstraints = false
        addSubview(badgeLabel)

        starIcon.image = Theme.symbolImage("star.fill", pointSize: 14, weight: .bold)
        starIcon.tintColor = Theme.goldBot
        starIcon.isHidden = true
        starIcon.translatesAutoresizingMaskIntoConstraints = false
        addSubview(starIcon)

        NSLayoutConstraint.activate([
            imageView.topAnchor.constraint(equalTo: topAnchor, constant: 8),
            imageView.leadingAnchor.constraint(equalTo: leadingAnchor, constant: 8),
            imageView.trailingAnchor.constraint(equalTo: trailingAnchor, constant: -8),
            imageView.bottomAnchor.constraint(equalTo: titleLabel.topAnchor, constant: -4),

            titleLabel.leadingAnchor.constraint(equalTo: leadingAnchor, constant: 6),
            titleLabel.trailingAnchor.constraint(equalTo: trailingAnchor, constant: -6),
            titleLabel.bottomAnchor.constraint(equalTo: bottomAnchor, constant: -7),
            titleLabel.heightAnchor.constraint(equalToConstant: 18),

            badgeLabel.topAnchor.constraint(equalTo: topAnchor, constant: 6),
            badgeLabel.trailingAnchor.constraint(equalTo: trailingAnchor, constant: -6),
            badgeLabel.widthAnchor.constraint(greaterThanOrEqualToConstant: 28),
            badgeLabel.heightAnchor.constraint(equalToConstant: 18),

            starIcon.topAnchor.constraint(equalTo: topAnchor, constant: 6),
            starIcon.trailingAnchor.constraint(equalTo: trailingAnchor, constant: -6),
        ])

        addTarget(self, action: #selector(handleTouchUp), for: .touchUpInside)
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    override var isHighlighted: Bool {
        didSet {
            UIView.animate(withDuration: 0.1) {
                self.transform = self.isHighlighted ? CGAffineTransform(scaleX: 0.96, y: 0.96) : .identity
            }
        }
    }

    func configure(vehicle: Vehicle, isFeatured: Bool, onTap: @escaping (Vehicle) -> Void) {
        self.vehicle = vehicle
        self.onTap = onTap
        self.isUserInteractionEnabled = true

        titleLabel.text = vehicle.name
        let fitted = ProgressStore.shared.savedParts(for: vehicle).count
        let done = fitted == vehicle.parts.count
        let wip = fitted > 0 && !done

        starIcon.isHidden = !done
        badgeLabel.isHidden = !wip
        badgeLabel.text = " \(fitted)/\(vehicle.parts.count) "

        if isFeatured {
            backgroundColor = UIColor(hex: 0xFFF9E6)
            layer.borderColor = Theme.goldBot.cgColor
        } else {
            backgroundColor = UIColor(hex: 0xFFFDF8, alpha: 0.92)
            layer.borderColor = Theme.creamBorder.cgColor
        }

        let targetId = vehicle.id
        imageView.image = nil
        AssetLoader.shared.loadThumbnail(relativePath: vehicle.thumbnailFile, maxPixelSize: 320) { [weak self] image in
            guard let self = self, self.vehicle?.id == targetId else { return }
            self.imageView.image = image
        }
    }

    @objc private func handleTouchUp() {
        guard let vehicle = vehicle else { return }
        onTap?(vehicle)
    }
}
