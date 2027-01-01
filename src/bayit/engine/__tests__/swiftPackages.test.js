/**
 * Swift that runs with no build: the language itself, which packages can come
 * with their own, and a project's own module, against a phone made for the test.
 * @jest-environment node
 */
import { openSession } from "../../../../scripts/test-session.js";
import { objcSourceOf } from "../packages.js";
import { appsFromFiles } from "../miniApps.js";
import { cleanPaths } from "../projectFiles.js";
import { reachOf } from "../../store/pack.js";

const LANG = `import ExpoModulesCore
protocol Shape { var area: Double { get } ; func name() -> String }
extension Shape { func describe() -> String { return "\\(name()) \\(area)" } }
struct Sq: Shape { var side: Double = 2; var area: Double { side * side }; func name() -> String { "sq" }; mutating func grow(by n: Double) { side += n } ; static func == (a: Sq, b: Sq) -> Bool { a.side == b.side } }
class Animal { let n: String; var legs = 4; init(_ n: String) { self.n = n }; func speak() -> String { "..." }; func full() -> String { "\\(n) says \\(speak())" } }
final class Dog: Animal { var tricks: [String] = []; init(name: String, tricks: [String] = ["sit"]) { super.init(name); self.tricks = tricks }; override func speak() -> String { "woof" + (tricks.isEmpty ? "" : "!") } }
enum Op { case add(Int, Int), neg(value: Int), none
  var result: Int { switch self { case .add(let a, let b): return a + b; case .neg(value: let v): return -v; case .none: return 0 } } }
enum Err: Error { case bad(code: Int), worse }
enum Planet: Int, CaseIterable { case mercury = 1, venus, earth; static let home = Planet.earth }
public class T: Module {
  static var shared = 0
  func risky(_ n: Int) throws -> Int { if n > 2 { throw Err.bad(code: n) }; if n == 2 { throw Err.worse }; return n }
  func twice(_ f: (Int) -> Int, _ x: Int) -> Int { f(f(x)) }
  func sum(_ xs: Int...) -> Int { xs.reduce(0, +) }
  func wait(_ done: @escaping (Int) -> Void) { DispatchQueue.main.asyncAfter(deadline: .now() + 0.01) { done(7) } }
  func asyncOne() async throws -> Int { try await withCheckedThrowingContinuation { c in wait { v in c.resume(returning: v) } } }
  public func definition() -> ModuleDefinition {
    Name("T")
    AsyncFunction("all") { () -> [String: Any] in
      var out: [String: Any] = [:]
      let s = Sq(side: 3); var t = s; t.grow(by: 1)
      out["struct"] = "\\(s.side) \\(t.side) \\(s == t) \\(s.describe())"
      let d = Dog(name: "Rex"); let a: Animal = d
      out["class"] = [a.full(), "\\(a is Dog)", "\\((a as? Dog)?.tricks.count ?? -1)", "\\(d.legs)"]
      out["enum"] = [Op.add(2, 3).result, Op.neg(value: 4).result, Op.none.result]
      var log: [String] = []
      for i in 0..<4 { do { log.append("\\(try risky(i))") } catch Err.bad(let code) { log.append("bad\\(code)") } catch { log.append("other") } }
      out["errors"] = log.joined(separator: ",")
      out["fn"] = [twice({ $0 * 3 }, 2), sum(1, 2, 3)]
      out["async"] = try await asyncOne()
      out["planets"] = Planet.allCases.map { $0.rawValue }
      out["home"] = Planet.home.rawValue + (Planet(rawValue: 2) == .venus ? 10 : 0)
      let words = "the quick brown fox".split(separator: " ").map(String.init).sorted { $0.count != $1.count ? $0.count > $1.count : $0 < $1 }
      out["words"] = words
      var nested: [String: [Int]] = [:]; for (i, w) in words.enumerated() where i % 2 == 0 { nested[String(w.prefix(1)), default: []].append(i) }
      out["nested"] = nested
      if case .add(let x, _) = Op.add(9, 1), x > 5 { out["ifcase"] = x }
      let (q, r) = (17 / 5, 17 % 5); out["div"] = [q, r]
      var i = 0; outer: while true { i += 1; for j in stride(from: 0, to: 10, by: 3) { if i * j == 18 { break outer }; if j > 6 { continue outer } } }
      out["loop"] = i
      T.shared += 5; Self.shared += 1; out["static"] = T.shared
      var txt = "ab"; txt += "c"; txt.append("d"); out["text"] = txt.uppercased() + String(format: "%.2f", 3.14159) + "\\(Int("42") ?? 0)" + (Int("x") == nil ? "nil" : "no")
      let grade = { (n: Int) -> String in switch n { case 90...: return "A"; case 80..<90: return "B"; default: return "C" } }
      out["grade"] = [grade(95), grade(85), grade(10)].joined()
      var set: Set<Int> = [1, 2]; set.insert(2); set.insert(3); out["set"] = set.count
      defer { T.shared = 0 }
      let dict = Dictionary(uniqueKeysWithValues: [("a", 1), ("b", 2)]); out["dict"] = dict.mapValues { $0 * 2 }
      let opt: String? = nil; out["opt"] = opt?.count ?? 5
      let sw = if i > 3 { "big" } else { "small" }; out["ifexpr"] = sw
      guard let first = words.first, !first.isEmpty else { return out }
      out["first"] = first
      return out
    }
  }
}`;

const BATTERY = `import ExpoModulesCore
import UIKit

enum LevelUnit: String, Enumerable { case percent, fraction }
struct InfoOptions: Record {
  @Field var unit: LevelUnit = .fraction
  @Field var round: Bool = false
}
struct NoBattery: Error, LocalizedError { var errorDescription: String? { "no battery here" } }
final class EmptyException: Exception { override var reason: String { "It is empty at \\(1 + 1)%" } }

public class BatteryModule: Module {
  private var count = 0 { didSet { if count > 2 { count = 0 } } }
  private lazy var names: [String: Int] = ["a": 1, "b": 2]
  public func definition() -> ModuleDefinition {
    Name("Battery")
    Constants(["PI": Double.pi])
    Events("onLevel")
    Function("hello") { () -> String in "Hello world! 👋" }
    AsyncFunction("info") { (options: InfoOptions) -> [String: Any?] in
      let device = UIDevice.current
      device.isBatteryMonitoringEnabled = true
      count += 1
      var level = Double(device.batteryLevel)
      if options.unit == .percent { level *= 100 }
      if options.round { level = level.rounded() }
      let state: String
      switch device.batteryState {
      case .charging, .full: state = "plugged"
      case .unplugged: state = "unplugged"
      default: state = "unknown"
      }
      let big = names.filter { $0.value > 1 }.map { key, value in "\\(key)\\(value)" }.sorted()
      return ["level": level, "state": state, "count": count, "big": big, "none": nil, "name": device.name.uppercased()]
    }
    AsyncFunction("fail") { () throws in
      guard UIDevice.current.batteryLevel > 2 else { throw EmptyException() }
    }
    OnStartObserving {
      NotificationCenter.default.addObserver(self, selector: #selector(self.changed), name: UIDevice.batteryLevelDidChangeNotification, object: nil)
      self.sendEvent("onLevel", ["level": 0.5])
    }
  }
  @objc private func changed(_ note: Notification) { sendEvent("onLevel", ["level": 1]) }
}`;

const MODULE = { "package.json": '{"name":"x","main":"index.js"}', "ios/X.podspec": "s.dependency 'ExpoModulesCore'", "ios/X.swift": "import ExpoModulesCore\npublic class X: Module { public func definition() -> ModuleDefinition { Name(\"X\"); AsyncFunction(\"a\") { 1 } } }" };

test("a package with Swift comes when nobody else's library is behind it", () => {
  expect(Object.keys(objcSourceOf(MODULE))).toEqual(["ios/X.swift"]);
  expect(objcSourceOf({ ...MODULE, "ios/X.podspec": "s.dependency 'Lottie'" })).toBe(null);
  expect(objcSourceOf({ ...MODULE, "ios/Y.swift": "import Nuke" })).toBe(null);
  // Only a view, which the phone would have to draw.
  expect(objcSourceOf({ ...MODULE, "ios/X.swift": 'class X: Module { func definition() -> ModuleDefinition { View(V.self) { AsyncFunction("play") { } } } }' })).toBe(null);
  expect(Object.keys(objcSourceOf({ "ios/Y.swift": "@objc(Y) class Y: NSObject {}", "ios/Y.m": "@interface RCT_EXTERN_MODULE(Y, NSObject)\n@end" }))).toEqual(["ios/Y.swift", "ios/Y.m"]);
});

const project = {
  "my/package.json": '{"name":"my","main":"App.tsx","dependencies":{"expo":"~58.0.0"}}',
  "my/modules/battery/expo-module.config.json": "{}",
  "my/modules/battery/index.ts": "export { default } from './src/BatteryModule';",
  "my/modules/battery/src/BatteryModule.ts": "import { NativeModule, requireNativeModule } from 'expo';\ndeclare class BatteryModule extends NativeModule<{}> { PI: number; }\nexport default requireNativeModule<BatteryModule>('Battery');",
  "my/modules/battery/ios/BatteryModule.swift": BATTERY,
  "my/modules/lang/expo-module.config.json": "{}",
  "my/modules/lang/ios/T.swift": LANG,
  "my/ios/My/AppDelegate.swift": "import Nothing\nclass AppDelegate {}",
  "my/ios/My/Plain.m": "@implementation Plain\nRCT_EXPORT_MODULE()\nRCT_EXPORT_METHOD(add:(double)a to:(double)b resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject) { resolve(@(a + b)); }\n@end",
  "my/App.tsx": `import React, { useEffect, useState } from 'react'; import { Text, NativeModules } from 'react-native'; import { requireNativeModule } from 'expo-modules-core'; import Battery from './modules/battery';
export default function App() {
  const [o, set] = useState({}); const put = (k) => (v) => set((p) => ({ ...p, [k]: (v && v.message) || v }));
  useEffect(() => {
    put('hello')(Battery.hello()); put('pi')(Battery.PI);
    Battery.info({ unit: 'percent', round: true }).then(put('info'), put('info'));
    Battery.info({ unit: 'miles' }).catch(put('wrong'));
    Battery.fail().catch((e) => put('fail')(e.code + ': ' + e.message));
    const s = Battery.addListener('onLevel', put('event'));
    NativeModules.Plain.add(2, 3).then(put('add'), put('add'));
    requireNativeModule('T').all().then(put('lang'), put('lang'));
    return () => s.remove();
  }, []);
  return <Text>{JSON.stringify(o)}</Text>;
}`,
};

test("a project's own Swift and Objective-C run as they are", async () => {
  const { apps, problems } = appsFromFiles(Object.entries(project).map(([name, text]) => ({ name, text })), { name: "my" });
  expect(problems).toEqual([]);
  const { paths, modules } = apps[0];
  expect(Object.keys(paths.native).sort()).toEqual(["ios", "modules/battery", "modules/lang"]);
  expect(Object.keys(paths.native.ios)).toEqual(["ios/My/Plain.m"]); // not the app's own start
  expect(reachOf(apps[0])).toContain("native");
  expect(cleanPaths({ files: paths.files, native: { ios: { "x.js": "1" } } }).native).toBeUndefined();

  const device = { batteryLevel: 0.666, batteryState: 1, name: "Phone" };
  const calls = [];
  const box = (o, c) => ({ __ref: o, class: c, description: "" });
  const phone = (kind, q) => {
    if (kind !== "runtime") return null;
    if (q.op === "symbol") return q.name;
    if (q.op === "call") {
      calls.push(q.name);
      if (q.target.class === "UIDevice") return box("dev", "UIDevice");
      if (q.target.class === "NSNotificationCenter") return box("nc", "NSNotificationCenter");
      if (q.target.ref === "dev") return q.name in device ? device[q.name] : null;
      return null;
    }
    if (q.op === "delegate" || q.op === "block") return box("d", "X");
    return true;
  };
  const packages = Object.fromEntries(Object.entries(paths.native).map(([n, objc]) => [`./${n}`, { version: "0", files: {}, entries: {}, objc }]));
  const s = openSession();
  s.answer = async (kind, q) => phone(kind, q);
  s.start(project["my/App.tsx"], { modules, paths, packages, osVersion: "18.0" });
  await s.wait(1500);
  expect(s.errors()).toEqual([]);
  const o = JSON.parse(s.texts().join(""));
  s.stop();
  expect(o).toMatchObject({
    hello: "Hello world! 👋",
    pi: Math.PI,
    info: { level: 67, state: "unplugged", count: 1, big: ["b2"], none: null, name: "PHONE" },
    fail: "ERR_EMPTY: It is empty at 2%",
    event: { level: 0.5 },
    add: 5,
  });
  expect(o.wrong).toMatch(/miles/);
  expect(calls).toContain("addObserver:selector:name:object:");
  expect(o.lang).toEqual({
    struct: "3 4 false sq 9", class: ["Rex says woof!", "true", "1", "4"], enum: [5, -4, 0], errors: "0,1,other,bad3", fn: [18, 6], async: 7,
    planets: [1, 2, 3], home: 13, words: ["brown", "quick", "fox", "the"], nested: { b: [0], f: [2] }, ifcase: 9, div: [3, 2], loop: 2, static: 6,
    text: "ABCD3.1442nil", grade: "ABC", set: 3, dict: { a: 2, b: 4 }, opt: 5, ifexpr: "small", first: "brown",
  });
});
