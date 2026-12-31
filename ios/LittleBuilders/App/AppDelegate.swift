import UIKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?

    func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
    ) -> Bool {
        AudioManager.shared.configureAudioSession()

        let window = UIWindow(frame: UIScreen.main.bounds)
        let vehicles = CatalogLoader.loadCatalog()
        let showroom = ShowroomViewController(vehicles: vehicles)
        let nav = UINavigationController(rootViewController: showroom)
        nav.isNavigationBarHidden = true
        nav.interactivePopGestureRecognizer?.isEnabled = false
        window.rootViewController = nav
        window.backgroundColor = Theme.warmCreamBackground
        window.makeKeyAndVisible()
        self.window = window
        return true
    }

    func applicationWillResignActive(_ application: UIApplication) {
        AudioManager.shared.stopVoice()
    }

    func applicationDidEnterBackground(_ application: UIApplication) {
        AudioManager.shared.stopVoice()
    }

    func applicationDidReceiveMemoryWarning(_ application: UIApplication) {
        AssetLoader.shared.clearMemoryCaches()
    }
}
