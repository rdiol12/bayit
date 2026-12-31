import Foundation
import ExpoModulesCore

/// Small files with the changes to Bayit's own code (src/bayit/own/store.js),
/// and the switch in the iPhone's Settings page of Bayit that turns them off.
/// They are in Application Support: not in the Files app, and not in a folder
/// that apps inside Bayit or the terminal work in.
/// Everything is synchronous: loader.js reads them before the app's code runs.
public class BayitOwnModule: Module {
  static let offKey = "bayit_own_off"

  public func definition() -> ModuleDefinition {
    Name("BayitOwn")

    Function("read") { (name: String) -> String? in
      guard let url = Self.file(name) else { return nil }
      return try? String(contentsOf: url, encoding: .utf8)
    }

    /// True when the whole text is on disk; the old file stays until then.
    Function("write") { (name: String, text: String) -> Bool in
      guard let url = Self.file(name) else { return false }
      do {
        try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        // Readable after the first unlock, for launches in the background.
        try Data(text.utf8).write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        return true
      } catch {
        return false
      }
    }

    Function("remove") { (name: String) in
      if let url = Self.file(name) { try? FileManager.default.removeItem(at: url) }
    }

    Function("off") { () -> Bool in UserDefaults.standard.bool(forKey: Self.offKey) }
    Function("setOff") { (off: Bool) in UserDefaults.standard.set(off, forKey: Self.offKey) }
  }

  static func file(_ name: String) -> URL? {
    guard name.range(of: "^[a-z]+\\.json$", options: .regularExpression) != nil,
      let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
    else { return nil }
    return dir.appendingPathComponent("bayit-own", isDirectory: true).appendingPathComponent(name)
  }
}
