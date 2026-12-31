import UIKit

extension UIColor {
    convenience init(hex: UInt32, alpha: CGFloat = 1.0) {
        let r = CGFloat((hex >> 16) & 0xFF) / 255.0
        let g = CGFloat((hex >> 8) & 0xFF) / 255.0
        let b = CGFloat(hex & 0xFF) / 255.0
        self.init(red: r, green: g, blue: b, alpha: alpha)
    }
}

enum Theme {
    static let warmCreamBackground = UIColor(hex: 0xF5ECDC)
    static let ink = UIColor(hex: 0x2F1F12)
    static let inkSoft = UIColor(hex: 0x644F39)
    static let inkFaint = UIColor(hex: 0x9A8468)

    static let creamTop = UIColor(hex: 0xFFFDF7)
    static let creamBot = UIColor(hex: 0xFBF4E6)
    static let creamBorder = UIColor(hex: 0xEFE4CF)
    static let creamEdge = UIColor(hex: 0xD8C6A8)

    static let coralTop = UIColor(hex: 0xF27A52)
    static let coralBot = UIColor(hex: 0xD8502B)
    static let coralEdge = UIColor(hex: 0xA33416)

    static let goldTop = UIColor(hex: 0xFFE673)
    static let goldBot = UIColor(hex: 0xF2B422)
    static let goldEdge = UIColor(hex: 0xBC7B04)

    static let mint = UIColor(hex: 0x3FB374)
    static let mintDeep = UIColor(hex: 0x258752)

    static let woodDark = UIColor(hex: 0x8F5E34)
    static let woodBorder = UIColor(hex: 0xC69A64)

    static let silhouetteDefault = UIColor(hex: 0x5A87A6, alpha: 0.51)
    static let silhouetteChosen = UIColor(hex: 0xFFE47A, alpha: 0.72)
    static let silhouetteSpace = UIColor(hex: 0x8EC8F5, alpha: 0.56)

    static func roundedFont(size: CGFloat, weight: UIFont.Weight) -> UIFont {
        let base = UIFont.systemFont(ofSize: size, weight: weight)
        if let descriptor = base.fontDescriptor.withDesign(.rounded) {
            return UIFont(descriptor: descriptor, size: size)
        }
        return base
    }

    static func symbolImage(_ name: String, pointSize: CGFloat, weight: UIImage.SymbolWeight = .bold) -> UIImage? {
        let config = UIImage.SymbolConfiguration(pointSize: pointSize, weight: weight)
        return UIImage(systemName: name, withConfiguration: config)
    }
}

/// Tactile storybook button with gradient background, border, bottom lip shadow, and spring press.
final class TactileButton: UIButton {
    enum Style {
        case cream
        case coral
        case gold
        case mint
        case custom(top: UIColor, bottom: UIColor, border: UIColor, text: UIColor)
    }

    private let gradientLayer = CAGradientLayer()
    private var style: Style = .cream
    var pillRadius: CGFloat?

    init(style: Style = .cream) {
        self.style = style
        super.init(frame: .zero)
        setup()
        applyStyle(style)
    }

    required init?(coder: NSCoder) {
        super.init(coder: coder)
        setup()
        applyStyle(.cream)
    }

    private func setup() {
        gradientLayer.startPoint = CGPoint(x: 0.5, y: 0.0)
        gradientLayer.endPoint = CGPoint(x: 0.5, y: 1.0)
        layer.insertSublayer(gradientLayer, at: 0)
        layer.shadowColor = UIColor(hex: 0x301E0C).cgColor
        layer.shadowOpacity = 0.16
        layer.shadowOffset = CGSize(width: 0, height: 4)
        layer.shadowRadius = 7
        adjustsImageWhenHighlighted = false
        titleLabel?.font = Theme.roundedFont(size: 16, weight: .bold)
    }

    func applyStyle(_ newStyle: Style) {
        self.style = newStyle
        switch newStyle {
        case .cream:
            gradientLayer.colors = [Theme.creamTop.cgColor, Theme.creamBot.cgColor]
            layer.borderColor = Theme.creamBorder.cgColor
            layer.borderWidth = 1.5
            setTitleColor(Theme.ink, for: .normal)
            tintColor = Theme.ink
        case .coral:
            gradientLayer.colors = [Theme.coralTop.cgColor, Theme.coralBot.cgColor]
            layer.borderColor = UIColor(white: 1.0, alpha: 0.45).cgColor
            layer.borderWidth = 1.5
            setTitleColor(.white, for: .normal)
            tintColor = .white
        case .gold:
            gradientLayer.colors = [Theme.goldTop.cgColor, Theme.goldBot.cgColor]
            layer.borderColor = UIColor(hex: 0xFFFDF5).cgColor
            layer.borderWidth = 2.5
            setTitleColor(UIColor(hex: 0x4F2C00), for: .normal)
            tintColor = UIColor(hex: 0x4F2C00)
        case .mint:
            gradientLayer.colors = [Theme.mint.cgColor, Theme.mintDeep.cgColor]
            layer.borderColor = UIColor(white: 1.0, alpha: 0.45).cgColor
            layer.borderWidth = 1.5
            setTitleColor(.white, for: .normal)
            tintColor = .white
        case let .custom(top, bottom, border, text):
            gradientLayer.colors = [top.cgColor, bottom.cgColor]
            layer.borderColor = border.cgColor
            layer.borderWidth = 1.5
            setTitleColor(text, for: .normal)
            tintColor = text
        }
        updateDisabledAppearance()
    }

    override var isEnabled: Bool {
        didSet { updateDisabledAppearance() }
    }

    private func updateDisabledAppearance() {
        alpha = isEnabled ? 1.0 : 0.42
    }

    override var isHighlighted: Bool {
        didSet {
            UIView.animate(withDuration: 0.12, delay: 0, options: [.allowUserInteraction, .beginFromCurrentState]) {
                self.transform = self.isHighlighted ? CGAffineTransform(scaleX: 0.95, y: 0.95) : .identity
            }
        }
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        let radius = pillRadius ?? (bounds.height / 2.0)
        layer.cornerRadius = radius
        gradientLayer.frame = bounds
        gradientLayer.cornerRadius = radius
        layer.shadowPath = UIBezierPath(roundedRect: bounds, cornerRadius: radius).cgPath
    }
}

/// Starry deep-space sky + atmospheric horizon for space vehicles.
final class SpaceBackdropView: UIView {
    private let gradient = CAGradientLayer()
    private let horizonLayer = CAGradientLayer()
    private let stars: [(x: CGFloat, y: CGFloat, r: CGFloat, color: UIColor)] = [
        (0.09, 0.16, 2.4, .white),
        (0.18, 0.34, 1.8, UIColor(hex: 0xB8E4FF)),
        (0.29, 0.12, 2.8, UIColor(hex: 0xFFE785)),
        (0.42, 0.24, 1.8, UIColor(white: 1.0, alpha: 0.8)),
        (0.57, 0.10, 2.6, .white),
        (0.66, 0.29, 1.8, UIColor(hex: 0xFFD480)),
        (0.79, 0.15, 2.6, .white),
        (0.89, 0.27, 2.2, UIColor(hex: 0xA6DAFF)),
        (0.14, 0.56, 1.7, UIColor(white: 1.0, alpha: 0.7)),
        (0.84, 0.48, 2.0, UIColor(hex: 0xD4EEFF)),
        (0.49, 0.38, 1.6, .white),
        (0.72, 0.08, 2.1, UIColor(hex: 0xFFF2B8)),
    ]

    override init(frame: CGRect) {
        super.init(frame: frame)
        isUserInteractionEnabled = false
        gradient.colors = [
            UIColor(hex: 0x090E2B).cgColor,
            UIColor(hex: 0x162154).cgColor,
            UIColor(hex: 0x233070).cgColor,
        ]
        gradient.locations = [0.0, 0.55, 1.0]
        layer.addSublayer(gradient)

        horizonLayer.type = .radial
        horizonLayer.colors = [
            UIColor(hex: 0x4257B8, alpha: 0.95).cgColor,
            UIColor(hex: 0x24337A, alpha: 0.75).cgColor,
            UIColor.clear.cgColor,
        ]
        horizonLayer.locations = [0.0, 0.54, 1.0]
        horizonLayer.startPoint = CGPoint(x: 0.5, y: 0.98)
        horizonLayer.endPoint = CGPoint(x: 1.15, y: 0.35)
        layer.addSublayer(horizonLayer)
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        gradient.frame = bounds
        horizonLayer.frame = bounds
        setNeedsDisplay()
    }

    override func draw(_ rect: CGRect) {
        guard let ctx = UIGraphicsGetCurrentContext() else { return }
        for star in stars {
            ctx.setFillColor(star.color.cgColor)
            let cx = star.x * rect.width
            let cy = star.y * rect.height
            ctx.fillEllipse(in: CGRect(x: cx - star.r, y: cy - star.r, width: star.r * 2, height: star.r * 2))
        }
    }
}

/// Native Core Animation confetti shower for puzzle completion.
final class ConfettiOverlayView: UIView {
    private var emitter: CAEmitterLayer?

    override init(frame: CGRect) {
        super.init(frame: frame)
        isUserInteractionEnabled = false
        clipsToBounds = true
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    func burst() {
        stop()
        let layer = CAEmitterLayer()
        layer.emitterPosition = CGPoint(x: bounds.midX, y: -12)
        layer.emitterShape = .line
        layer.emitterSize = CGSize(width: max(200, bounds.width * 0.88), height: 2)

        let colors: [UIColor] = [
            UIColor(hex: 0xFFBE26),
            UIColor(hex: 0xFF6B57),
            UIColor(hex: 0x2EC4B6),
            UIColor(hex: 0x3FA2FF),
            UIColor(hex: 0x9D7AFF),
            UIColor(hex: 0x4EC968),
            UIColor(hex: 0xFF85C0),
        ]

        let swatch = Self.makeConfettiImage()
        layer.emitterCells = colors.map { color in
            let cell = CAEmitterCell()
            cell.birthRate = 10
            cell.lifetime = 2.6
            cell.velocity = 260
            cell.velocityRange = 110
            cell.emissionLongitude = .pi
            cell.emissionRange = .pi / 5.0
            cell.spin = 3.2
            cell.spinRange = 4.0
            cell.yAcceleration = 220
            cell.scale = 0.85
            cell.scaleRange = 0.35
            cell.color = color.cgColor
            cell.contents = swatch.cgImage
            return cell
        }

        self.layer.addSublayer(layer)
        self.emitter = layer

        DispatchQueue.main.asyncAfter(deadline: .now() + 0.65) { [weak layer] in
            layer?.birthRate = 0
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 3.4) { [weak self, weak layer] in
            layer?.removeFromSuperlayer()
            if self?.emitter === layer {
                self?.emitter = nil
            }
        }
    }

    func stop() {
        emitter?.removeFromSuperlayer()
        emitter = nil
    }

    private static func makeConfettiImage() -> UIImage {
        let size = CGSize(width: 14, height: 18)
        let renderer = UIGraphicsImageRenderer(size: size)
        return renderer.image { ctx in
            UIColor.white.setFill()
            UIBezierPath(roundedRect: CGRect(origin: .zero, size: size), cornerRadius: 4).fill()
        }
    }
}
