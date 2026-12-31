// Expo's own settings, and one addition for releases: בית's sources and the
// small script that lets its code be changed from inside it
// (scripts/own-code.js, src/bayit/own/core.js).
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

if (process.env.CI || process.argv.some((a) => /^export(:|$)/.test(a))) {
  let loader = null;
  try {
    loader = require("./scripts/own-code.js").prepare();
  } catch (e) {
    // The app is then built as before, without changing its code from inside.
    console.warn(`::warning::own-code: ${e.message}`);
  }
  if (loader) {
    const polyfills = config.serializer.getPolyfills;
    // Last, so it finds the bundler's runtime and the error handling ready.
    config.serializer.getPolyfills = (ctx) => [...(polyfills ? polyfills(ctx) : []), ...(ctx?.platform === "web" ? [] : [loader])];
  }
}

module.exports = config;
