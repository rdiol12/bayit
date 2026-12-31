/**
 * Runs before anything else in בית (metro.config.js puts it right after the
 * bundler's runtime): when there are changed files, defines them, so the
 * built-in ones with the same numbers are ignored (see core.js).
 *
 * If the changed code did not reach the first screen, the next launch goes
 * back by itself to the code before it, or to the built-in code. The switch
 * in the iPhone's Settings page of בית turns every change off.
 *
 * A plain script: no import or require. __STAMP__ is filled in by the build
 * (scripts/own-code.js). Anything that goes wrong here leaves the built-in
 * code, untouched.
 */
(function (root, STAMP) {
  var own = { stamp: STAMP, running: null, off: false, stale: false, failed: null };
  root.__bayitOwn = own;
  var native = null;
  var read = function (name) {
    var text = native.read(name);
    return text ? JSON.parse(text) : null;
  };
  try {
    if (!root.expo) {
      // Android installs its modules on first use (expo-modules-core does the same).
      var core = root.__turboModuleProxy ? root.__turboModuleProxy("ExpoModulesCore") : root.nativeModuleProxy && root.nativeModuleProxy.ExpoModulesCore;
      if (core && core.installModules) core.installModules();
    }
    native = root.expo && root.expo.modules && root.expo.modules.BayitOwn;
    if (!native) return;
    var state = read("state.json");
    if (!state) return;
    own.failed = state.failed || null;
    own.off = !!native.off();
    if (own.off || !state.cur) return;
    if (state.cur.stamp !== STAMP) {
      own.stale = true; // made for another build: its numbers mean other files here
      return;
    }
    // Launches in a row that did not reach the first screen. Code that worked
    // before gets more chances: a launch can also end because the user closed it.
    while (state.cur && state.cur.tries >= (state.cur.proven ? 3 : 1)) {
      var error = null;
      try {
        error = read("error.json");
      } catch (e) {}
      state.failed = { label: state.cur.label, at: state.cur.at, error: error };
      own.failed = state.failed;
      own.failedNow = true;
      state.cur = state.prev && state.prev.stamp === STAMP ? state.prev : null;
      if (state.cur) state.cur.tries = 0;
      state.prev = null;
    }
    native.remove("error.json");
    if (!state.cur) {
      native.write("state.json", JSON.stringify(state));
      return;
    }
    state.cur.tries = (state.cur.tries || 0) + 1;
    // Not written, not run: a crash could not be counted.
    if (!native.write("state.json", JSON.stringify(state))) return;
    var code = read(state.cur.slot + ".json");
    if (!code || !code.modules) return;
    own.running = state.cur;
    code.modules.forEach(define);
  } catch (e) {
    note("loader", e);
  }

  /** Remembers why the changed code failed, for בית's page after going back. */
  function note(path, e) {
    try {
      if (native) native.write("error.json", JSON.stringify({ path: path, message: String((e && e.message) || e), stack: String((e && e.stack) || "").slice(0, 1500) }));
    } catch (x) {}
  }
  own.note = note;

  function define(m) {
    root.__d(
      function (global, require, importDefault, importAll, module, exports) {
        try {
          var ask = function (name) {
            if (!Object.prototype.hasOwnProperty.call(m.needs, name)) throw new Error(m.path + " asks for " + name + ", which is not in this build");
            return require(m.needs[name]);
          };
          // On line 1, so a line in an error is the line in the file.
          (0, eval)("(function(global,require,module,exports){" + m.code + "\n})\n//# sourceURL=" + m.path)(global, ask, module, module.exports);
        } catch (e) {
          note(m.path, e);
          throw e;
        }
      },
      m.id,
      [],
    );
  }
})(typeof globalThis !== "undefined" ? globalThis : global, "__STAMP__");
