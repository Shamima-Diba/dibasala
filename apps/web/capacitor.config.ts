/**
 * Capacitor config for the DIBASALA Android app (APK/AAB).
 *
 * The native shell bundles the same production `dist/` the PWA ships, so the
 * whole UI, fonts and downloaded course bundles work with zero network.
 * `androidScheme: 'https'` serves the app from https://localhost, which keeps
 * IndexedDB/crypto.randomUUID/secure-context APIs available and matches the
 * ai-tutor CORS allowlist (https://localhost, capacitor://localhost).
 */
import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'bd.dibasala.app',
  appName: 'DIBASALA',
  webDir: 'dist',
  server: { androidScheme: 'https' },
  android: {
    // Low-end phones: avoid debuggable WebView in release builds.
    webContentsDebuggingEnabled: false,
    allowMixedContent: false,
  },
}

export default config
