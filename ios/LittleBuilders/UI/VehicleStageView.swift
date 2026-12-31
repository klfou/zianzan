import UIKit

protocol VehicleStageViewDelegate: AnyObject {
    func vehicleStageDidTapInstall(_ stageView: VehicleStageView)
}

/// Interactive proportional puzzle canvas rendering installed parts, tinted silhouettes,
/// local foreground masks, cable overlays, pulsing "+" anchor button, and spark bursts.
final class VehicleStageView: UIView {
    weak var delegate: VehicleStageViewDelegate?

    private(set) var model: Vehicle?
    private let hitTester = HitTestEngine()
    private var partImages: [String: UIImage] = [:]

    private let modelContainer = UIView()
    private let floorShadowView = UIView()
    private var installedViews: [String: UIImageView] = [:]
    private var ghostViews: [String: UIImageView] = [:]
    private var foregroundView: UIImageView?
    private var completedImageView: UIImageView?
    private var cableLineLayer: CAShapeLayer?
    private var cableHighlightLayer: CAShapeLayer?

    private let tapTargetButton = TactileButton(style: .gold)
    private var currentPlaced: Set<String> = []
    private var currentSelectedId: String?
    private var currentSnapReadyId: String?

    override init(frame: CGRect) {
        super.init(frame: frame)
        clipsToBounds = false

        floorShadowView.backgroundColor = UIColor(hex: 0x3C2610, alpha: 0.16)
        floorShadowView.isUserInteractionEnabled = false
        modelContainer.addSubview(floorShadowView)

        modelContainer.clipsToBounds = false
        addSubview(modelContainer)

        tapTargetButton.setTitle("＋", for: .normal)
        tapTargetButton.titleLabel?.font = Theme.roundedFont(size: 30, weight: .black)
        tapTargetButton.isHidden = true
        tapTargetButton.addTarget(self, action: #selector(handleTapTarget), for: .touchUpInside)
        modelContainer.addSubview(tapTargetButton)

        let canvasTap = UITapGestureRecognizer(target: self, action: #selector(handleCanvasTap(_:)))
        canvasTap.cancelsTouchesInView = false
        addGestureRecognizer(canvasTap)
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    func configure(model: Vehicle, placed: Set<String>, selectedId: String?) {
        clearPreviousViews()
        self.model = model
        self.currentPlaced = placed
        self.currentSelectedId = selectedId
        self.currentSnapReadyId = nil
        hitTester.reset()
        AssetLoader.shared.clearWorkshopCache()

        floorShadowView.isHidden = model.isSpaceScene
            || model.id == "polar-icebreaker"
            || model.id == "cable-laying-vessel"

        for part in model.parts {
            if let img = AssetLoader.shared.loadFullImage(relativePath: part.file) {
                partImages[part.id] = img
            }
        }

        for id in model.layers {
            guard let img = partImages[id] else { continue }

            let installed = UIImageView(image: img)
            installed.contentMode = .scaleToFill
            installed.isUserInteractionEnabled = false
            installed.layer.shadowColor = UIColor(hex: 0x2A1A0A).cgColor
            installed.layer.shadowOpacity = 0.14
            installed.layer.shadowOffset = CGSize(width: 0, height: 5)
            installed.layer.shadowRadius = 6
            installed.isHidden = !placed.contains(id)
            modelContainer.addSubview(installed)
            installedViews[id] = installed

            let ghost = UIImageView(image: img.withRenderingMode(.alwaysTemplate))
            ghost.contentMode = .scaleToFill
            ghost.isUserInteractionEnabled = false
            ghost.isHidden = placed.contains(id)
            modelContainer.addSubview(ghost)
            ghostViews[id] = ghost
        }

        if let fg = model.foreground, let img = partImages[fg.part] {
            let front = UIImageView(image: img)
            front.contentMode = .scaleToFill
            front.isUserInteractionEnabled = false
            front.isHidden = true
            modelContainer.addSubview(front)
            foregroundView = front
        }

        if model.id == "cable-laying-vessel" {
            let baseLine = CAShapeLayer()
            baseLine.fillColor = UIColor.clear.cgColor
            baseLine.strokeColor = UIColor(hex: 0x2C333B).cgColor
            baseLine.lineCap = .round
            baseLine.isHidden = true

            let highlight = CAShapeLayer()
            highlight.fillColor = UIColor.clear.cgColor
            highlight.strokeColor = UIColor(hex: 0x66717B).cgColor
            highlight.lineCap = .round
            highlight.isHidden = true

            modelContainer.layer.addSublayer(baseLine)
            modelContainer.layer.addSublayer(highlight)
            cableLineLayer = baseLine
            cableHighlightLayer = highlight
        }

        modelContainer.bringSubviewToFront(tapTargetButton)
        syncState(placed: placed, selectedId: selectedId, justInstalledId: nil)
        setNeedsLayout()
        layoutIfNeeded()
    }

    func image(for partId: String) -> UIImage? {
        partImages[partId]
    }

    func syncState(placed: Set<String>, selectedId: String?, justInstalledId: String?) {
        guard let model = model else { return }
        self.currentPlaced = placed
        self.currentSelectedId = selectedId
        let complete = placed.count == model.parts.count
        let state = LayerEngine.computeTargetLayerStates(model: model, placed: placed)

        for (index, id) in model.layers.enumerated() {
            let isPlaced = placed.contains(id)
            if let installed = installedViews[id] {
                installed.isHidden = !isPlaced
                installed.layer.zPosition = LayerEngine.installedZPosition(
                    id: id,
                    layerIndex: index,
                    model: model,
                    complete: complete
                )
                if id == justInstalledId {
                    animatePartSeat(installed)
                }
            }

            if let ghost = ghostViews[id] {
                ghost.isHidden = isPlaced
                let flags = state.targets[id]
                ghost.layer.zPosition = LayerEngine.ghostZPosition(
                    id: id,
                    layerIndex: index,
                    flags: flags,
                    state: state,
                    model: model
                )
                applyGhostStyle(ghost, partId: id, isChosen: id == selectedId, isSnapReady: id == currentSnapReadyId)

                // Special polar-icebreaker iceWorkDeck ghost clip when hull is mounted
                if model.id == "polar-icebreaker" && id == "iceWorkDeck" {
                    if state.iceHullMounted {
                        applyNormalizedPolygonMask(
                            to: ghost,
                            points: [CGPoint(x: 0, y: 0), CGPoint(x: 1, y: 0), CGPoint(x: 1, y: 0.47), CGPoint(x: 0, y: 0.92)]
                        )
                    } else {
                        ghost.layer.mask = nil
                    }
                }
            }
        }

        if let front = foregroundView {
            front.isHidden = !state.showFront
            front.layer.zPosition = LayerEngine.foregroundZPosition(model: model, complete: complete)
        }

        if let baseLine = cableLineLayer, let highlight = cableHighlightLayer {
            let hidden = !state.showCableLine
            baseLine.isHidden = hidden
            highlight.isHidden = hidden
            baseLine.zPosition = LayerEngine.cableLineZPosition()
            highlight.zPosition = LayerEngine.cableLineZPosition() + 0.5
        }

        updateTapTargetButton()
        updateCompletedViewIfNeeded(complete: complete)
    }

    func setSnapReady(_ ready: Bool, for partId: String) {
        let next = ready ? partId : nil
        guard next != currentSnapReadyId else { return }
        currentSnapReadyId = next
        if let ghost = ghostViews[partId] {
            applyGhostStyle(ghost, partId: partId, isChosen: partId == currentSelectedId, isSnapReady: ready)
        }
    }

    func ghostRect(in targetView: UIView, partId: String) -> CGRect? {
        guard let ghost = ghostViews[partId], !ghost.isHidden else { return nil }
        return modelContainer.convert(ghost.frame, to: targetView)
    }

    func spawnSparks(for partId: String) {
        guard let model = model, let part = model.part(id: partId) else { return }
        let anchor = hitTester.partAnchor(model: model, placed: currentPlaced, id: partId) { [weak self] id in
            self?.partImages[id]
        }
        let center = CGPoint(
            x: modelContainer.bounds.width * CGFloat((part.x + part.w * Double(anchor.x)) / model.width),
            y: modelContainer.bounds.height * CGFloat((part.y + part.h * Double(anchor.y)) / model.height)
        )

        let container = UIView(frame: CGRect(x: center.x, y: center.y, width: 1, height: 1))
        container.isUserInteractionEnabled = false
        container.layer.zPosition = 6000
        modelContainer.addSubview(container)

        for i in 0..<8 {
            let dot = UIView(frame: CGRect(x: -5, y: -5, width: 10, height: 10))
            dot.backgroundColor = UIColor(hex: 0xFFE055)
            dot.layer.cornerRadius = 5
            dot.layer.shadowColor = UIColor(hex: 0xFFAD1F).cgColor
            dot.layer.shadowOpacity = 0.9
            dot.layer.shadowRadius = 4
            dot.layer.shadowOffset = .zero
            container.addSubview(dot)

            let angle = CGFloat(i) * (.pi / 4.0)
            let dx = cos(angle) * 50.0
            let dy = sin(angle) * 50.0

            UIView.animate(withDuration: 0.48, delay: 0, options: [.curveEaseOut]) {
                dot.transform = CGAffineTransform(translationX: dx, y: dy).scaledBy(x: 0.2, y: 0.2)
                dot.alpha = 0
            }
        }

        DispatchQueue.main.asyncAfter(deadline: .now() + 0.54) {
            container.removeFromSuperview()
        }
    }

    func animateCelebrate() {
        let lift: CGFloat = (model?.grounded == true) ? -10.0 : -8.0
        UIView.animateKeyframes(withDuration: 0.55, delay: 0, options: []) {
            UIView.addKeyframe(withRelativeStartTime: 0.0, relativeDuration: 0.45) {
                self.modelContainer.transform = CGAffineTransform(translationX: 0, y: lift).scaledBy(x: 1.045, y: 1.045)
            }
            UIView.addKeyframe(withRelativeStartTime: 0.45, relativeDuration: 0.55) {
                self.modelContainer.transform = .identity
            }
        }
    }

    // MARK: - Layout

    override func layoutSubviews() {
        super.layoutSubviews()
        guard let model = model, bounds.width > 0, bounds.height > 0 else { return }

        let insetX: CGFloat = 20
        let insetY: CGFloat = 10
        let availW = max(1, bounds.width - insetX * 2)
        let availH = max(1, bounds.height - insetY * 2)
        let scale = min(availW / CGFloat(model.width), availH / CGFloat(model.height))
        let fittedW = CGFloat(model.width) * scale
        let fittedH = CGFloat(model.height) * scale

        let originX = (bounds.width - fittedW) / 2.0
        let originY: CGFloat
        if model.grounded == true {
            originY = bounds.height - fittedH - 6.0
        } else {
            originY = (bounds.height - fittedH) / 2.0
        }

        modelContainer.transform = .identity
        modelContainer.frame = CGRect(x: originX, y: originY, width: fittedW, height: fittedH)

        let shadowW = fittedW * 0.84
        let shadowH = max(12, fittedH * 0.08)
        floorShadowView.frame = CGRect(
            x: (fittedW - shadowW) / 2.0,
            y: fittedH - shadowH * 0.55,
            width: shadowW,
            height: shadowH
        )
        floorShadowView.layer.cornerRadius = shadowH / 2.0

        for part in model.parts {
            let rect = partRect(part, in: modelContainer.bounds, model: model)
            installedViews[part.id]?.frame = rect
            if let ghost = ghostViews[part.id] {
                ghost.frame = rect
                if model.id == "polar-icebreaker" && part.id == "iceWorkDeck" && currentPlaced.contains("iceHull") {
                    applyNormalizedPolygonMask(
                        to: ghost,
                        points: [CGPoint(x: 0, y: 0), CGPoint(x: 1, y: 0), CGPoint(x: 1, y: 0.47), CGPoint(x: 0, y: 0.92)]
                    )
                }
            }
        }

        if let fg = model.foreground, let part = model.part(id: fg.part), let front = foregroundView {
            front.frame = partRect(part, in: modelContainer.bounds, model: model)
            applyForegroundMask(fg, part: part, to: front)
        }

        if let completed = completedImageView {
            completed.frame = modelContainer.bounds
        }

        updateCableLinePaths()
        positionTapTargetButton()
    }

    private func partRect(_ part: VehiclePart, in containerBounds: CGRect, model: Vehicle) -> CGRect {
        let sx = containerBounds.width / CGFloat(model.width)
        let sy = containerBounds.height / CGFloat(model.height)
        return CGRect(
            x: CGFloat(part.x) * sx,
            y: CGFloat(part.y) * sy,
            width: CGFloat(part.w) * sx,
            height: CGFloat(part.h) * sy
        )
    }

    private func applyGhostStyle(_ ghost: UIImageView, partId: String, isChosen: Bool, isSnapReady: Bool) {
        let isSpace = model?.isSpaceScene == true
        if isChosen {
            ghost.tintColor = Theme.silhouetteChosen
        } else if isSpace {
            ghost.tintColor = Theme.silhouetteSpace
        } else {
            ghost.tintColor = Theme.silhouetteDefault
        }

        ghost.layer.shadowOffset = .zero
        if isSnapReady {
            ghost.layer.shadowColor = UIColor(hex: 0xFFDE59).cgColor
            ghost.layer.shadowOpacity = 1.0
            ghost.layer.shadowRadius = 7
        } else if isChosen {
            ghost.layer.shadowColor = UIColor(hex: 0xFFF4B2).cgColor
            ghost.layer.shadowOpacity = 0.95
            ghost.layer.shadowRadius = 4
        } else if isSpace {
            ghost.layer.shadowColor = UIColor(hex: 0xD9F0FF).cgColor
            ghost.layer.shadowOpacity = 0.85
            ghost.layer.shadowRadius = 2.5
        } else {
            ghost.layer.shadowColor = UIColor(hex: 0xFFFEF8).cgColor
            ghost.layer.shadowOpacity = 0.92
            ghost.layer.shadowRadius = 1.6
        }
    }

    private func applyForegroundMask(_ fg: ForegroundMask, part: VehiclePart, to view: UIImageView) {
        let w = view.bounds.width
        let h = view.bounds.height
        guard w > 0, h > 0 else { return }

        let path = UIBezierPath()
        if let outline = fg.outline, outline.count >= 3 {
            for (idx, pt) in outline.enumerated() where pt.count >= 2 {
                let p = CGPoint(
                    x: CGFloat(pt[0] / max(1.0, part.w)) * w,
                    y: CGFloat(pt[1] / max(1.0, part.h)) * h
                )
                if idx == 0 {
                    path.move(to: p)
                } else {
                    path.addLine(to: p)
                }
            }
            path.close()
        } else {
            let top: CGFloat
            let right: CGFloat
            let bottom: CGFloat
            let left: CGFloat
            if let pct = fg.insetPercent, pct.count >= 4 {
                top = CGFloat(pct[0] / 100.0) * h
                right = CGFloat(pct[1] / 100.0) * w
                bottom = CGFloat(pct[2] / 100.0) * h
                left = CGFloat(pct[3] / 100.0) * w
            } else if let hf = fg.heightFraction {
                top = 0
                right = 0
                bottom = CGFloat(1.0 - hf) * h
                left = 0
            } else if let f = fg.fraction {
                top = 0
                right = CGFloat(1.0 - f) * w
                bottom = 0
                left = 0
            } else {
                top = 0; right = 0; bottom = 0; left = 0
            }
            let rect = CGRect(x: left, y: top, width: max(0, w - left - right), height: max(0, h - top - bottom))
            path.append(UIBezierPath(rect: rect))
        }

        let maskLayer = CAShapeLayer()
        maskLayer.path = path.cgPath
        view.layer.mask = maskLayer
    }

    private func applyNormalizedPolygonMask(to view: UIView, points: [CGPoint]) {
        let w = view.bounds.width
        let h = view.bounds.height
        guard w > 0, h > 0, points.count >= 3 else { return }
        let path = UIBezierPath()
        for (idx, pt) in points.enumerated() {
            let p = CGPoint(x: pt.x * w, y: pt.y * h)
            if idx == 0 { path.move(to: p) } else { path.addLine(to: p) }
        }
        path.close()
        let maskLayer = CAShapeLayer()
        maskLayer.path = path.cgPath
        view.layer.mask = maskLayer
    }

    private func updateCableLinePaths() {
        guard let baseLine = cableLineLayer, let highlight = cableHighlightLayer else { return }
        let w = modelContainer.bounds.width
        let h = modelContainer.bounds.height
        guard w > 0, h > 0 else { return }
        let sx = w / 1240.0
        let sy = h / 489.0

        func pt(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: x * sx, y: y * sy) }

        let p1 = UIBezierPath()
        p1.move(to: pt(849, 220))
        p1.addCurve(to: pt(905, 241), controlPoint1: pt(869, 225), controlPoint2: pt(879, 240))
        p1.addLine(to: pt(970, 243))
        p1.move(to: pt(1198, 254))
        p1.addCurve(to: pt(1223, 310), controlPoint1: pt(1216, 265), controlPoint2: pt(1223, 282))
        p1.addLine(to: pt(1223, 371))
        baseLine.frame = modelContainer.bounds
        baseLine.path = p1.cgPath
        baseLine.lineWidth = max(2.5, 8.0 * sx)

        let p2 = UIBezierPath()
        p2.move(to: pt(851, 218))
        p2.addCurve(to: pt(905, 239), controlPoint1: pt(869, 223), controlPoint2: pt(881, 238))
        p2.addLine(to: pt(970, 241))
        p2.move(to: pt(1201, 254))
        p2.addCurve(to: pt(1225, 310), controlPoint1: pt(1218, 265), controlPoint2: pt(1225, 282))
        p2.addLine(to: pt(1225, 369))
        highlight.frame = modelContainer.bounds
        highlight.path = p2.cgPath
        highlight.lineWidth = max(1.0, 1.7 * sx)
    }

    private func updateTapTargetButton() {
        guard let model = model,
              let selectedId = currentSelectedId,
              !currentPlaced.contains(selectedId) else {
            tapTargetButton.layer.removeAnimation(forKey: "tapPulse")
            tapTargetButton.isHidden = true
            return
        }

        tapTargetButton.isHidden = false
        tapTargetButton.layer.zPosition = LayerEngine.tapTargetZPosition(model: model)
        positionTapTargetButton()

        if tapTargetButton.layer.animation(forKey: "tapPulse") == nil {
            let pulse = CABasicAnimation(keyPath: "transform.scale")
            pulse.fromValue = 1.0
            pulse.toValue = 1.09
            pulse.duration = 0.75
            pulse.autoreverses = true
            pulse.repeatCount = .infinity
            pulse.timingFunction = CAMediaTimingFunction(name: .easeInEaseOut)
            tapTargetButton.layer.add(pulse, forKey: "tapPulse")
        }
    }

    private func positionTapTargetButton() {
        guard let model = model,
              let selectedId = currentSelectedId,
              let part = model.part(id: selectedId),
              !tapTargetButton.isHidden else {
            return
        }
        let anchor = hitTester.partAnchor(model: model, placed: currentPlaced, id: selectedId) { [weak self] id in
            self?.partImages[id]
        }
        let cx = modelContainer.bounds.width * CGFloat((part.x + part.w * Double(anchor.x)) / model.width)
        let cy = modelContainer.bounds.height * CGFloat((part.y + part.h * Double(anchor.y)) / model.height)
        tapTargetButton.bounds = CGRect(x: 0, y: 0, width: 56, height: 56)
        tapTargetButton.center = CGPoint(x: cx, y: cy)
    }

    private func updateCompletedViewIfNeeded(complete: Bool) {
        guard let model = model, let completedPath = model.completedView else {
            completedImageView?.removeFromSuperview()
            completedImageView = nil
            return
        }
        if complete {
            if completedImageView == nil, let img = AssetLoader.shared.loadFullImage(relativePath: completedPath) {
                let iv = UIImageView(image: img)
                iv.contentMode = .scaleAspectFit
                iv.isUserInteractionEnabled = false
                iv.layer.zPosition = 4500
                iv.frame = modelContainer.bounds
                modelContainer.addSubview(iv)
                completedImageView = iv
            }
            for iv in installedViews.values { iv.isHidden = true }
            foregroundView?.isHidden = true
        } else {
            completedImageView?.removeFromSuperview()
            completedImageView = nil
        }
    }

    private func animatePartSeat(_ view: UIImageView) {
        view.transform = CGAffineTransform(scaleX: 1.04, y: 1.04)
        UIView.animate(withDuration: 0.28, delay: 0, usingSpringWithDamping: 0.65, initialSpringVelocity: 0.4, options: []) {
            view.transform = .identity
        }
    }

    private func clearPreviousViews() {
        installedViews.values.forEach { $0.removeFromSuperview() }
        installedViews.removeAll()
        ghostViews.values.forEach { $0.removeFromSuperview() }
        ghostViews.removeAll()
        foregroundView?.removeFromSuperview()
        foregroundView = nil
        completedImageView?.removeFromSuperview()
        completedImageView = nil
        cableLineLayer?.removeFromSuperlayer()
        cableLineLayer = nil
        cableHighlightLayer?.removeFromSuperlayer()
        cableHighlightLayer = nil
        partImages.removeAll()
    }

    @objc private func handleTapTarget() {
        delegate?.vehicleStageDidTapInstall(self)
    }

    @objc private func handleCanvasTap(_ gesture: UITapGestureRecognizer) {
        guard gesture.state == .ended,
              let selectedId = currentSelectedId,
              !currentPlaced.contains(selectedId),
              let ghost = ghostViews[selectedId],
              !ghost.isHidden else {
            return
        }
        let point = gesture.location(in: modelContainer)
        // Avoid double-triggering if the tap landed inside the "+" button
        if !tapTargetButton.isHidden && tapTargetButton.frame.contains(point) {
            return
        }
        if hitTester.touchesSelectedPart(
            partId: selectedId,
            image: partImages[selectedId],
            point: point,
            ghostRect: ghost.frame
        ) {
            delegate?.vehicleStageDidTapInstall(self)
        }
    }
}
