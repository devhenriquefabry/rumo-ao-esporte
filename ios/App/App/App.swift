import SwiftUI
import Capacitor

// Mesmas cores do cabeçalho do sistema (#17428f -> #09245c).
private let azulInicio = Color(red: 0.090, green: 0.259, blue: 0.561)
private let azulFim = Color(red: 0.035, green: 0.141, blue: 0.361)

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
                    LinearGradient(colors: [azulInicio, azulFim], startPoint: .leading, endPoint: .trailing)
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
