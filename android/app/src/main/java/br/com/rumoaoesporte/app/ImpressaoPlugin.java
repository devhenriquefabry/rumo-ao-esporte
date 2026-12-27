package br.com.rumoaoesporte.app;

import android.content.Context;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.webkit.WebView;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * O WebView do Android ignora window.print(). Abre a impressão do sistema
 * (impressora / salvar em PDF) com o conteúdo da tela.
 */
@CapacitorPlugin(name = "Impressao")
public class ImpressaoPlugin extends Plugin {

    @PluginMethod
    public void imprimir(PluginCall call) {
        String titulo = call.getString("titulo", "Rumo ao Esporte");
        getActivity().runOnUiThread(() -> {
            try {
                WebView webView = getBridge().getWebView();
                PrintManager impressao = (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
                impressao.print(titulo, webView.createPrintDocumentAdapter(titulo), new PrintAttributes.Builder().build());
                call.resolve();
            } catch (Exception erro) {
                call.reject("Não foi possível abrir a impressão.", erro);
            }
        });
    }
}
