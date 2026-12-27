import SwiftUI
import Capacitor

@main
struct CapacitorApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) var appDelegate

    var body: some Scene {
        WindowGroup {
            CapacitorView()
                // O sistema fica ABAIXO do relógio/notch: assim cabeçalhos fixos,
                // modais e botões do topo de todas as telas continuam clicáveis.
                .ignoresSafeArea(.container, edges: [.horizontal, .bottom])
                .ignoresSafeArea(.keyboard)
                .background(
                    LinearGradient(
                        colors: [
                            Color(red: 23 / 255, green: 66 / 255, blue: 143 / 255),
                            Color(red: 9 / 255, green: 36 / 255, blue: 92 / 255)
                        ],
                        startPoint: .leading,
                        endPoint: .trailing
                    )
                    .ignoresSafeArea()
                )
                .onOpenURL { url in
                    SceneDelegateProxy.shared.handle(openURL: url)
                }
                .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { activity in
                    SceneDelegateProxy.shared.handle(userActivity: activity)
                }
        }
    }
}
