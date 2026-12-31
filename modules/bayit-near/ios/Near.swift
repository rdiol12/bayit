import CryptoKit
import Foundation
import Network

/// One phone gives an app to another. The same words on Android: Near.kt.
///
///   the one that scanned    "BYT1", then 16 bytes that only the code's key gives
///   the one with the code   8 bytes: the size, then the app, locked
///   the one that scanned    1 byte, once what came is what the code promised
///
/// Locked: AES-256-GCM with the key in the code: 12 bytes nonce, data, 16 bytes tag.
/// The code also holds the SHA-256 of all of it.
enum NearWire {
  static let hello = Data("BYT1".utf8)
  static let maxBytes = 17 * 1024 * 1024
  /// Also in app.json, NSBonjourServices: iOS allows only the names listed there.
  static let serviceType = "_bayit-app._tcp"

  struct Sealed {
    let key: Data
    let hash: Data
    let bytes: Data
  }

  static func sha256(_ data: Data) -> Data { Data(SHA256.hash(data: data)) }

  /// What shows that the other phone has seen the code, without sending the key.
  static func pass(_ key: Data) -> Data { Data(sha256(key + Data("bayit-get".utf8)).prefix(16)) }

  static func seal(_ plain: Data) throws -> Sealed {
    let key = SymmetricKey(size: .bits256)
    guard let bytes = try AES.GCM.seal(plain, using: key).combined else { throw NearError.changed }
    return Sealed(key: key.withUnsafeBytes { Data($0) }, hash: sha256(bytes), bytes: bytes)
  }

  /// The app, or nil when it is not the one the code was made for.
  static func open(_ bytes: Data, key: Data, hash: Data) -> Data? {
    guard sha256(bytes) == hash, let box = try? AES.GCM.SealedBox(combined: bytes) else { return nil }
    return try? AES.GCM.open(box, using: SymmetricKey(data: key))
  }
}

/// Why an app didn't come. The names are the ones nearby.js explains.
enum NearError: String, Error {
  case closed, unreachable, changed, cut, cancelled
}

/// A yes or no that several callbacks of one queue share.
private final class Flag: @unchecked Sendable {
  var on = false
}

/// Gives one sealed app to every phone that has the code, until stop().
/// Two doors: a plain one, for phones on the same network, which iOS opens
/// without asking anything; and one with a name, which another iPhone finds
/// also without a network (Apple's peer-to-peer Wi-Fi). iOS asks once about
/// the local network for the second. If the answer is no, the first still works.
final class NearOffer: @unchecked Sendable {
  private let sealed: NearWire.Sealed
  private let service: String
  private let onEvent: (String) -> Void
  private let queue = DispatchQueue(label: "bayit.near.offer")
  private var listeners: [NWListener] = []
  private var connections: [ObjectIdentifier: NWConnection] = [:]

  init(sealed: NearWire.Sealed, service: String, onEvent: @escaping (String) -> Void) {
    self.sealed = sealed
    self.service = service
    self.onEvent = onEvent
  }

  /// ready gets the port of the plain door, or nil when it could not open.
  func start(ready: @escaping (UInt16?) -> Void) {
    queue.async {
      guard let plain = try? NWListener(using: .tcp, on: .any) else { return ready(nil) }
      let told = Flag()
      plain.stateUpdateHandler = { [weak self, weak plain] state in
        switch state {
        case .ready:
          if !told.on {
            told.on = true
            ready(plain?.port?.rawValue)
          }
        case .failed:
          if told.on { self?.onEvent("closed") } else { ready(nil) }
          told.on = true
        default:
          break
        }
      }
      self.open(plain)

      let nearby = NWParameters.tcp
      nearby.includePeerToPeer = true
      if let named = try? NWListener(using: nearby, on: .any) {
        named.service = NWListener.Service(name: self.service, type: NearWire.serviceType)
        self.open(named)
      }
    }
  }

  func stop() {
    queue.async {
      for listener in self.listeners {
        listener.stateUpdateHandler = nil
        listener.newConnectionHandler = nil
        listener.cancel()
      }
      self.listeners = []
      for connection in self.connections.values { connection.cancel() }
      self.connections = [:]
    }
  }

  private func open(_ listener: NWListener) {
    listener.newConnectionHandler = { [weak self] connection in self?.give(connection) }
    listeners.append(listener)
    listener.start(queue: queue)
  }

  private func give(_ connection: NWConnection) {
    guard connections.count < 16 else { return connection.cancel() }
    let id = ObjectIdentifier(connection)
    connections[id] = connection
    connection.stateUpdateHandler = { [weak self] state in
      switch state {
      case .failed, .cancelled:
        self?.connections[id] = nil
      default:
        break
      }
    }
    connection.start(queue: queue)

    let expected = NearWire.hello + NearWire.pass(sealed.key)
    let greeted = Flag()
    // Someone who connects and says nothing doesn't keep a place.
    queue.asyncAfter(deadline: .now() + 15) { [weak connection] in
      if !greeted.on { connection?.cancel() }
    }
    connection.receive(minimumIncompleteLength: expected.count, maximumLength: expected.count) { [weak self] data, _, _, _ in
      guard let self = self, data == expected else { return connection.cancel() }
      greeted.on = true
      self.onEvent("sending")
      let size = withUnsafeBytes(of: UInt64(self.sealed.bytes.count).bigEndian) { Data($0) }
      connection.send(content: size + self.sealed.bytes, completion: .contentProcessed { [weak self] error in
        guard error == nil else { return connection.cancel() }
        connection.receive(minimumIncompleteLength: 1, maximumLength: 1) { data, _, _, _ in
          if data?.count == 1 { self?.onEvent("received") }
          connection.cancel()
        }
      })
    }
  }
}

/// Gets an app from the phone that shows its code: by its addresses, and by
/// its name when it is an iPhone. The first way that starts to give wins.
final class NearGet: @unchecked Sendable {
  private let hosts: [String]
  private let port: UInt16
  private let service: String
  private let key: Data
  private let hash: Data
  private let onEvent: ([String: Any]) -> Void
  private let queue = DispatchQueue(label: "bayit.near.get")
  private var done: ((Result<Data, NearError>) -> Void)?
  private var connections: [ObjectIdentifier: NWConnection] = [:]
  private var browser: NWBrowser?
  private var chosen: ObjectIdentifier?
  private var bytes = Data()
  private var told = 0.0
  private var clock: DispatchSourceTimer?
  private var quiet = 0
  private var refused = Set<String>()
  private var blocked = Set<String>()
  private var blockedFor = 0

  init(
    hosts: [String], port: UInt16, service: String, key: Data, hash: Data,
    onEvent: @escaping ([String: Any]) -> Void, done: @escaping (Result<Data, NearError>) -> Void
  ) {
    self.hosts = hosts
    self.port = port
    self.service = service
    self.key = key
    self.hash = hash
    self.onEvent = onEvent
    self.done = done
  }

  func start() {
    queue.async {
      if let port = NWEndpoint.Port(rawValue: self.port), self.port > 0 {
        for host in self.hosts {
          let tcp = NWParameters.tcp
          // An address inside a home network means nothing on the mobile one.
          tcp.prohibitedInterfaceTypes = [.cellular]
          self.connect(NWConnection(host: NWEndpoint.Host(host), port: port, using: tcp), name: host)
        }
      }
      // The same network is faster, so it gets a short head start.
      self.queue.asyncAfter(deadline: .now() + (self.connections.isEmpty ? 0 : 1)) { [weak self] in self?.look() }
      let clock = DispatchSource.makeTimerSource(queue: self.queue)
      clock.schedule(deadline: .now() + 1, repeating: 1)
      clock.setEventHandler { [weak self] in self?.tick() }
      self.clock = clock
      clock.resume()
    }
  }

  func cancel() {
    queue.async { self.finish(.failure(.cancelled)) }
  }

  /// Gives up after 20 quiet seconds, or 90 while iOS waits for the answer
  /// about the local network (it goes on by itself once the answer is yes).
  private func tick() {
    if chosen == nil && !blocked.isEmpty {
      blockedFor += 1
      if blockedFor >= 90 { finish(.failure(.unreachable)) }
      return
    }
    quiet += 1
    if chosen != nil {
      if quiet >= 20 { finish(.failure(.cut)) }
      return
    }
    // Every address answered that nobody gives there, and no name was found.
    let allRefused = !hosts.isEmpty && refused.count == hosts.count
    if allRefused && quiet >= (service.isEmpty ? 2 : 8) {
      finish(.failure(.closed))
    } else if quiet >= 20 {
      finish(.failure(refused.isEmpty ? .unreachable : .closed))
    }
  }

  private func finish(_ result: Result<Data, NearError>) {
    guard let done = done else { return }
    self.done = nil
    clock?.cancel()
    clock = nil
    browser?.cancel()
    browser = nil
    let winner = chosen
    for (id, connection) in connections where id != winner || !result.isSuccess { connection.cancel() }
    connections = [:]
    done(result)
  }

  /// iOS holds everything on the local network until the person answers.
  private func block(_ name: String, _ on: Bool) {
    if on {
      let first = blocked.isEmpty
      blocked.insert(name)
      if first { onEvent(["what": "permission"]) }
    } else if blocked.remove(name) != nil {
      quiet = 0
    }
  }

  // MARK: - By name (iPhone to iPhone)

  private func look() {
    guard done != nil, chosen == nil, browser == nil, !service.isEmpty else { return }
    let nearby = NWParameters()
    nearby.includePeerToPeer = true
    let browser = NWBrowser(for: .bonjour(type: NearWire.serviceType, domain: nil), using: nearby)
    browser.stateUpdateHandler = { [weak self] state in
      switch state {
      case .waiting(let error):
        // kDNSServiceErr_PolicyDenied: not allowed on the local network (yet).
        if case .dns(let code) = error, code == -65570 { self?.block("name", true) }
      case .ready:
        self?.block("name", false)
      default:
        break
      }
    }
    browser.browseResultsChangedHandler = { [weak self] results, _ in
      guard let self = self, self.browser != nil else { return }
      for result in results {
        guard case .service(let name, _, _, _) = result.endpoint, name == self.service else { continue }
        // Looking on slows down the connection it was looking for.
        self.browser?.cancel()
        self.browser = nil
        let tcp = NWParameters.tcp
        tcp.includePeerToPeer = true
        self.connect(NWConnection(to: result.endpoint, using: tcp), name: "name")
        return
      }
    }
    self.browser = browser
    browser.start(queue: queue)
  }

  // MARK: - The connection

  private func connect(_ connection: NWConnection, name: String) {
    let id = ObjectIdentifier(connection)
    connections[id] = connection
    connection.stateUpdateHandler = { [weak self, weak connection] state in
      guard let self = self, let connection = connection else { return }
      switch state {
      case .ready:
        self.block(name, false)
        self.ask(connection, name: name)
      case .waiting(let error):
        let denied = connection.currentPath?.unsatisfiedReason == .localNetworkDenied
        self.block(name, denied)
        if case .posix(let code) = error, code == .ECONNREFUSED { self.lost(connection, name: name, refused: true) }
      case .failed:
        self.lost(connection, name: name, refused: false)
      default:
        break
      }
    }
    connection.start(queue: queue)
  }

  /// This way ended before the app came.
  private func lost(_ connection: NWConnection, name: String, refused turnedAway: Bool) {
    let id = ObjectIdentifier(connection)
    guard connections.removeValue(forKey: id) != nil else { return }
    connection.cancel()
    if chosen == id { return finish(.failure(.cut)) }
    if name == "name" {
      // Peer-to-peer Wi-Fi can miss the first time: look for it again.
      queue.asyncAfter(deadline: .now() + 1) { [weak self] in self?.look() }
    } else if turnedAway {
      refused.insert(name)
    }
  }

  private func ask(_ connection: NWConnection, name: String) {
    connection.send(content: NearWire.hello + NearWire.pass(key), completion: .contentProcessed { _ in })
    connection.receive(minimumIncompleteLength: 8, maximumLength: 8) { [weak self, weak connection] data, _, _, _ in
      guard let self = self, let connection = connection, self.done != nil else { return }
      guard let data = data, data.count == 8 else { return self.lost(connection, name: name, refused: true) }
      guard self.chosen == nil else { return connection.cancel() }
      let size = data.reduce(UInt64(0)) { $0 << 8 | UInt64($1) }
      self.chosen = ObjectIdentifier(connection)
      self.browser?.cancel()
      self.browser = nil
      self.quiet = 0
      guard size >= 28, size <= UInt64(NearWire.maxBytes) else { return self.finish(.failure(.changed)) }
      self.bytes.reserveCapacity(Int(size))
      self.read(connection, name: name, size: Int(size))
    }
  }

  private func read(_ connection: NWConnection, name: String, size: Int) {
    let most = min(256 * 1024, size - bytes.count)
    connection.receive(minimumIncompleteLength: 1, maximumLength: most) { [weak self, weak connection] data, _, ended, error in
      guard let self = self, let connection = connection, self.done != nil else { return }
      if let data = data, !data.isEmpty {
        self.quiet = 0
        self.bytes.append(data)
      }
      let share = Double(self.bytes.count) / Double(size)
      if share - self.told >= 0.05 || self.bytes.count == size {
        self.told = share
        self.onEvent(["what": "getting", "share": share])
      }
      if self.bytes.count == size {
        guard let app = NearWire.open(self.bytes, key: self.key, hash: self.hash) else {
          return self.finish(.failure(.changed))
        }
        // Tells the other phone, and closes once that is on its way.
        connection.send(content: Data([1]), completion: .contentProcessed { _ in
          DispatchQueue.global().asyncAfter(deadline: .now() + 1) { connection.cancel() }
        })
        return self.finish(.success(app))
      }
      if ended || error != nil { return self.lost(connection, name: name, refused: false) }
      self.read(connection, name: name, size: size)
    }
  }
}

private extension Result {
  var isSuccess: Bool {
    if case .success = self { return true }
    return false
  }
}
