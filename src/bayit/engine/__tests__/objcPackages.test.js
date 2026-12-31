/**
 * Packages that bring their own Objective-C: which ones can run, and a small
 * one running in the sandbox against a phone made for the test.
 * @jest-environment node
 */
import { openSession } from "../../../../scripts/test-session.js";
import { objcSourceOf, trimPackage, NeedsBuildError, lockOf } from "../packages.js";
import { reachOf } from "../../store/pack.js";

const HEADER = `#import <React/RCTBridgeModule.h>
#import <React/RCTEventEmitter.h>
#import <CoreLocation/CoreLocation.h>
typedef NS_ENUM(NSInteger, LampMode) { LampModeOff, LampModeOn = 4, LampModeBlink };
@interface Lamp : RCTEventEmitter <RCTBridgeModule, CLLocationManagerDelegate>
@property (nonatomic, strong) CLLocationManager *manager;
@end`;
const SOURCE = `#import "Lamp.h"
#define TWICE(x) ((x) * 2)
static NSString *const kName = @"lamp"; // a constant of this file
@implementation Lamp { NSMutableArray<NSString *> *_seen; NSInteger _count; }
RCT_EXPORT_MODULE()
- (instancetype)init { if ((self = [super init])) { _seen = [NSMutableArray new]; self.manager = [[CLLocationManager alloc] init]; self.manager.delegate = self; } return self; }
- (NSArray<NSString *> *)supportedEvents { return @[@"moved"]; }
- (NSDictionary *)constantsToExport { return @{ @"NAME": kName, @"BLINK": @(LampModeBlink), @"HALF": @(7 / 2) }; }
RCT_EXPORT_METHOD(set:(BOOL)on level:(CGFloat)level resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject) {
  NSError *error = nil;
  UIScreen *screen = [UIScreen mainScreen];
  if (level > 1) { reject(@"too_much", [NSString stringWithFormat:@"%.1f is more than %d", level, 1], nil); return; }
  dispatch_async(dispatch_get_main_queue(), ^{
    screen.brightness = on ? level : 0;
    [_seen addObject:[NSString stringWithFormat:@"%@-%02ld", on ? @"on" : @"off", (long)TWICE(++_count)]];
    resolve(@{ @"seen": [_seen componentsJoinedByString:@","], @"error": error ?: [NSNull null] });
  });
}
RCT_REMAP_METHOD(find, findWithCallback:(RCTResponseSenderBlock)callback) {
  for (NSString *w in @[@"b", @"a"]) { if ([w isEqualToString:@"a"]) { callback(@[[NSNull null], w.uppercaseString]); break; } }
  [self.manager startUpdatingLocation];
}
- (void)locationManager:(CLLocationManager *)manager didUpdateLocations:(NSArray<CLLocation *> *)locations {
  CLLocationCoordinate2D c = locations.lastObject.coordinate;
  [self sendEventWithName:@"moved" body:@{ @"lat": @(c.latitude) }];
}
@end`;
const files = {
  "package.json": JSON.stringify({ name: "lamp", version: "1.0.0", main: "index" }),
  "index.ios.js": `import { NativeModules, NativeEventEmitter } from "react-native"; const L = NativeModules.Lamp; export const events = new NativeEventEmitter(L); export default L;`,
  "ios/Lamp.h": HEADER,
  "ios/Lamp.m": SOURCE,
  "lamp.podspec": `s.dependency "React-Core"\ninstall_modules_dependencies(s)`,
};

test("only a package whose own code is all there runs", () => {
  expect(Object.keys(objcSourceOf(files))).toEqual(["ios/Lamp.h", "ios/Lamp.m"]);
  expect(objcSourceOf({ ...files, "lamp.podspec": `s.dependency 'BigLibrary', '1.0'` })).toBe(null);
  expect(objcSourceOf({ ...files, "ios/Lamp.m": "RCT_EXTERN_MODULE(Lamp, NSObject)" })).toBe(null);
  expect(() => trimPackage(files, { name: "lamp" })).toThrow(NeedsBuildError);
  const p = trimPackage(files, { name: "lamp", objc: true });
  expect(p.main).toBe("index.native.js");
  expect(Object.keys(p.objc)).toHaveLength(2);
});

test("the store shows that an app with such a package reaches the phone", () => {
  const lock = lockOf({ lamp: { version: "1.0.0", integrity: "sha512-x", objc: {} }, plain: { version: "1.0.0", integrity: "sha512-y" } });
  expect(lock).toEqual({ lamp: ["1.0.0", "sha512-x", "objc"], plain: ["1.0.0", "sha512-y"] });
  expect(reachOf({ layout: [], modules: [], packageLock: { npm: lock } })).toEqual(["native"]);
});

test("its Objective-C runs, through the same requests as api.objc", async () => {
  const S = openSession();
  const phone = { brightness: 0.5 };
  const asked = [];
  S.answer = async (kind, a) => {
    if (kind !== "runtime") return null;
    asked.push(`${a.op} ${a.name || a.class || ""}`.trim());
    if (a.op === "loadFramework") return true;
    if (a.op === "new") return { __ref: "manager", class: "CLLocationManager" };
    if (a.op === "delegate") { phone.delegate = a; return { __ref: "delegate", class: "SADelegate" }; }
    if (a.name === "mainScreen") return { __ref: "screen", class: "UIScreen" };
    if (a.name === "setBrightness:") phone.brightness = a.args[0];
    if (a.name === "setDelegate:") phone.set = a.args[0];
    if (a.name === "startUpdatingLocation") setTimeout(() => globalThis.onmessage({ data: { type: "nativeEvent", id: phone.delegate.callback, name: "locationManager:didUpdateLocations:", args: [{ __ref: "manager", class: "CLLocationManager" }, [{ __ref: "place", class: "CLLocation" }]] } }), 5);
    if (a.name === "coordinate") return { __struct: "{CLLocationCoordinate2D=dd}", values: [32.5, 34.9] };
    return null;
  };
  const app = `import React, { useState, useEffect } from "react"; import { Text } from "react-native"; import Lamp, { events } from "lamp";
export default function App() { const [t, set] = useState([Lamp.NAME, Lamp.BLINK, Lamp.HALF].join());
  useEffect(() => { const s = events.addListener("moved", (e) => set((x) => x + "|lat " + e.lat)); (async () => {
    const a = await Lamp.set(true, 0.8); const b = await Lamp.set(false, 0.1); set((x) => x + "|" + b.seen + "|" + a.error);
    await Lamp.set(true, 2).catch((e) => set((x) => x + "|" + e.code + ": " + e.message)); Lamp.find((e, w) => set((x) => x + "|" + w)); })(); return () => s.remove(); }, []);
  return <Text>{t}</Text>; }`;
  S.start(app, { packages: { lamp: { version: "1.0.0", user: true, deps: [], ...trimPackage(files, { name: "lamp", objc: true }) } }, osVersion: "18.0" });
  await S.wait(400);
  expect(S.texts().join("")).toBe("lamp,5,3|on-02,off-04|null|too_much: 2.0 is more than 1|A|lat 32.5");
  expect(phone.brightness).toBe(0);
  expect(phone.set).toEqual({ __ref: "delegate" });
  expect(phone.delegate.protocols).toEqual(["CLLocationManagerDelegate"]);
  expect(asked[0]).toBe("loadFramework CoreLocation");
  S.stop();
});
