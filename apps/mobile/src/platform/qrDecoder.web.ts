import { setZXingModuleOverrides, ZXING_WASM_VERSION } from 'barcode-detector';

/**
 * Browsers without a built-in BarcodeDetector (Safari, Firefox, Chrome on some desktops) decode
 * with expo-camera's ZXing polyfill. Its WebAssembly would otherwise be fetched from a public CDN
 * at scan time; serving it from this app keeps scanning working under our CSP and off third parties.
 */
export function prepareQrDecoder() {
  setZXingModuleOverrides({ locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? `/zxing_reader-${ZXING_WASM_VERSION}.wasm` : prefix + path) });
}
