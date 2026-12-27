import SwiftUI
import Capacitor

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        AppViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

class AppViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(ImpressaoPlugin())
    }
}

/// O WKWebView ignora window.print(). Este plugin abre a impressão do iPhone
/// (AirPrint / salvar em PDF) com o conteúdo da tela, usando o CSS @media print.
@objc(ImpressaoPlugin)
class ImpressaoPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "ImpressaoPlugin"
    let jsName = "Impressao"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "imprimir", returnType: CAPPluginReturnPromise)
    ]

    @objc func imprimir(_ call: CAPPluginCall) {
        let titulo = call.getString("titulo") ?? "Rumo ao Esporte"
        DispatchQueue.main.async {
            guard let webView = self.bridge?.webView else {
                call.reject("Tela indisponível para impressão.")
                return
            }
            let info = UIPrintInfo(dictionary: nil)
            info.outputType = .general
            info.jobName = titulo

            let impressao = UIPrintInteractionController.shared
            impressao.printInfo = info
            impressao.printFormatter = webView.viewPrintFormatter()
            if impressao.present(animated: true, completionHandler: nil) {
                call.resolve()
            } else {
                call.reject("Não foi possível abrir a impressão.")
            }
        }
    }
}
