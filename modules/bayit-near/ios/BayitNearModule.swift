import ExpoModulesCore
import Foundation
import UIKit

/// Sends an app to a phone nearby and gets one from it (src/bayit/engine/nearby.js).
/// What goes between the phones is in Near.swift. Nothing listens unless a code
/// is on screen, and it stops when the code or בית leaves the screen.
/// Everything here runs on the main queue.
public class BayitNearModule: Module {
  private var offer: NearOffer?
  private var getting: NearGet?

  public func definition() -> ModuleDefinition {
    Name("BayitNear")

    Constant("version") { 1 }

    Events("near")

    AsyncFunction("offer") { (bytes: Data, promise: Promise) -> Void in
      self.endOffer()
      let sealed: NearWire.Sealed
      do {
        sealed = try NearWire.seal(bytes)
      } catch {
        promise.reject("unreachable", "\(error)")
        return
      }
      // A new name each time, so nobody can follow a phone by it.
      let service = String((0..<10).map { _ in "abcdefghijkmnpqrstuvwxyz23456789".randomElement() ?? "a" })
      let next = NearOffer(sealed: sealed, service: service) { [weak self] what in
        DispatchQueue.main.async { self?.sendEvent("near", ["what": what]) }
      }
      self.offer = next
      // The other phone needs a moment to scan: the screen stays on meanwhile.
      UIApplication.shared.isIdleTimerDisabled = true
      next.start { port in
        promise.resolve([
          "hosts": port == nil ? [String]() : Self.hosts(),
          "port": Int(port ?? 0),
          "service": service,
          "key": sealed.key.base64EncodedString(),
          "hash": sealed.hash.base64EncodedString(),
        ] as [String: Any])
      }
    }.runOnQueue(.main)

    AsyncFunction("stopOffer") { () -> Void in
      self.endOffer()
    }.runOnQueue(.main)

    AsyncFunction("get") { (from: [String: Any], promise: Promise) -> Void in
      self.getting?.cancel()
      let next = NearGet(
        hosts: (from["hosts"] as? [Any])?.compactMap { $0 as? String } ?? [],
        port: UInt16(exactly: (from["port"] as? NSNumber)?.intValue ?? 0) ?? 0,
        service: from["service"] as? String ?? "",
        key: Data(base64Encoded: from["key"] as? String ?? "") ?? Data(),
        hash: Data(base64Encoded: from["hash"] as? String ?? "") ?? Data(),
        onEvent: { [weak self] event in
          DispatchQueue.main.async { self?.sendEvent("near", event) }
        },
        done: { result in
          switch result {
          case .success(let app): promise.resolve(app)
          case .failure(let error): promise.reject(error.rawValue, error.rawValue)
          }
        }
      )
      self.getting = next
      next.start()
    }.runOnQueue(.main)

    AsyncFunction("stopGetting") { () -> Void in
      self.getting?.cancel()
      self.getting = nil
    }.runOnQueue(.main)

    OnAppEntersBackground {
      DispatchQueue.main.async {
        if self.offer != nil {
          self.endOffer()
          self.sendEvent("near", ["what": "closed"])
        }
      }
    }

    OnDestroy {
      let offer = self.offer
      let getting = self.getting
      DispatchQueue.main.async {
        offer?.stop()
        getting?.cancel()
      }
    }
  }

  private func endOffer() {
    guard let old = offer else { return }
    offer = nil
    old.stop()
    UIApplication.shared.isIdleTimerDisabled = false
  }

  /// This phone's addresses on Wi-Fi and on its own hotspot (not the mobile
  /// network or a VPN, which are point to point).
  private static func hosts() -> [String] {
    var list: UnsafeMutablePointer<ifaddrs>?
    guard getifaddrs(&list) == 0, let first = list else { return [] }
    defer { freeifaddrs(list) }
    var out: [String] = []
    for item in sequence(first: first, next: { $0.pointee.ifa_next }) {
      let flags = Int32(bitPattern: item.pointee.ifa_flags)
      guard flags & IFF_UP != 0, flags & IFF_RUNNING != 0, flags & IFF_BROADCAST != 0,
        let address = item.pointee.ifa_addr, address.pointee.sa_family == sa_family_t(AF_INET)
      else { continue }
      var name = [CChar](repeating: 0, count: Int(NI_MAXHOST))
      let size = socklen_t(address.pointee.sa_len)
      if getnameinfo(address, size, &name, socklen_t(name.count), nil, 0, NI_NUMERICHOST) == 0 {
        out.append(String(cString: name))
      }
    }
    return out
  }
}
