// Copies the QR decoder's WebAssembly into public/, so the web build serves it itself.
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
// Resolve zxing-wasm the way barcode-detector does, so the file matches the decoder's version.
const fromDetector = createRequire(createRequire(join(here, '..', 'package.json')).resolve('barcode-detector'));
const reader = fromDetector.resolve('zxing-wasm/reader');
// .../dist/cjs/reader/index.js -> .../dist/reader/zxing_reader.wasm
const source = join(dirname(reader), '..', '..', 'reader', 'zxing_reader.wasm');
const version = JSON.parse(readFileSync(join(dirname(reader), '..', '..', '..', 'package.json'), 'utf8')).version;
const publicDir = join(here, '..', 'public');
mkdirSync(publicDir, { recursive: true });
// The version in the name lets the service worker cache it for good.
for (const old of readdirSync(publicDir).filter((name) => /^zxing_reader.*\.wasm$/.test(name))) rmSync(join(publicDir, old));
copyFileSync(source, join(publicDir, `zxing_reader-${version}.wasm`));
console.log('Copied', source, 'as', `zxing_reader-${version}.wasm`);
