// expo-widgets 58.0.31's layout-registry Metro config stubs every non-file module as empty,
// including Expo CLI's virtual `metro:runtime/polyfills/require`. The bundle then has no
// module system (`__d is not defined`) and the iOS "Build ExpoWidgets Bundle" phase fails.
// Let `metro:` specifiers resolve normally. Idempotent; a no-op once upstream fixes it.
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
let file;
try {
  file = require.resolve('expo-widgets/layout-registry.metro.config.js');
} catch {
  process.exit(0);
}
const src = fs.readFileSync(file, 'utf8');
const old = '    if (isFileSpecifier(moduleName)) {';
if (src.includes(old)) {
  fs.writeFileSync(file, src.replace(old, "    if (isFileSpecifier(moduleName) || moduleName.startsWith('metro:')) {"));
  console.log('patched expo-widgets layout registry resolver');
}
