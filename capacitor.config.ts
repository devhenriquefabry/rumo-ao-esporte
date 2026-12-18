import type { CapacitorConfig } from '@capacitor/cli';

/**
 * App nativo (Google Play e App Store).
 *
 * Só o SISTEMA vai para as lojas: o site institucional (pasta site/) fica de fora.
 * O conteúdo empacotado é o build do Vite gerado por `npm run build:mobile`
 * na pasta dist-mobile/ (separada da dist/ do Firebase Hosting).
 *
 * O appId é permanente: é o "nome do pacote" já registrado no Google Play
 * Console e o "Bundle ID" que será usado na App Store. Não altere.
 */
const config: CapacitorConfig = {
  appId: 'br.com.rumoaoesporte.app',
  appName: 'Rumo ao Esporte',
  webDir: 'dist-mobile',
  backgroundColor: '#f4f8fc',
  android: {
    // Downloads de PDF e uploads de foto passam pelo WebView; nada de conteúdo misto.
    allowMixedContent: false,
  },
  ios: {
    // iPad também recebe o layout de celular (e o user agent de iPad, não de Mac).
    preferredContentMode: 'mobile',
    scrollEnabled: true,
  },
  plugins: {
    SystemBars: {
      insetsHandling: 'native',
      style: 'LIGHT',
    },
  },
};

export default config;
