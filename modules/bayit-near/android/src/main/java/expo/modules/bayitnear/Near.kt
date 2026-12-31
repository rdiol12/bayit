package expo.modules.bayitnear

import java.io.DataInputStream
import java.io.IOException
import java.net.ConnectException
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.Socket
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Collections
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicReference
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

/*
 * One phone gives an app to another. The same words on iPhone: ios/Near.swift.
 *
 *   the one that scanned    "BYT1", then 16 bytes that only the code's key gives
 *   the one with the code   8 bytes: the size, then the app, locked
 *   the one that scanned    1 byte, once what came is what the code promised
 *
 * Locked: AES-256-GCM with the key in the code: 12 bytes nonce, data, 16 bytes tag.
 * The code also holds the SHA-256 of all of it.
 * No Android classes here, so this file also runs on a computer.
 */
object NearWire {
  val HELLO: ByteArray = "BYT1".toByteArray()
  const val MAX_BYTES = 17 * 1024 * 1024

  class Sealed(val key: ByteArray, val hash: ByteArray, val bytes: ByteArray)

  fun sha256(vararg parts: ByteArray): ByteArray =
    MessageDigest.getInstance("SHA-256").run {
      parts.forEach { update(it) }
      digest()
    }

  /** What shows that the other phone has seen the code, without sending the key. */
  fun pass(key: ByteArray): ByteArray = sha256(key, "bayit-get".toByteArray()).copyOf(16)

  fun seal(plain: ByteArray): Sealed {
    val random = SecureRandom()
    val key = ByteArray(32).also { random.nextBytes(it) }
    val nonce = ByteArray(12).also { random.nextBytes(it) }
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.ENCRYPT_MODE, SecretKeySpec(key, "AES"), GCMParameterSpec(128, nonce))
    val bytes = nonce + cipher.doFinal(plain)
    return Sealed(key, sha256(bytes), bytes)
  }

  /** The app, or null when it is not the one the code was made for. */
  fun open(bytes: ByteArray, key: ByteArray, hash: ByteArray): ByteArray? {
    if (bytes.size < 28 || !MessageDigest.isEqual(sha256(bytes), hash)) return null
    return try {
      val cipher = Cipher.getInstance("AES/GCM/NoPadding")
      cipher.init(Cipher.DECRYPT_MODE, SecretKeySpec(key, "AES"), GCMParameterSpec(128, bytes, 0, 12))
      cipher.doFinal(bytes, 12, bytes.size - 12)
    } catch (e: Exception) {
      null
    }
  }
}

/** Gives one sealed app to every phone that has the code, until stop(). */
class NearOffer(private val sealed: NearWire.Sealed, private val onEvent: (String) -> Unit) {
  private val server = ServerSocket(0)
  private val open = Collections.synchronizedSet(HashSet<Socket>())
  private val pass = NearWire.pass(sealed.key)

  val port: Int get() = server.localPort

  fun start() {
    thread("bayit-near-offer") {
      while (!server.isClosed) {
        val socket = try {
          server.accept()
        } catch (e: IOException) {
          break
        }
        if (open.size >= MAX_AT_ONCE) {
          closeQuietly(socket)
          continue
        }
        open.add(socket)
        thread("bayit-near-give") { give(socket) }
      }
    }
  }

  fun stop() {
    try {
      server.close()
    } catch (e: IOException) {
    }
    synchronized(open) { open.toList() }.forEach { closeQuietly(it) }
  }

  private fun give(socket: Socket) {
    try {
      socket.use {
        it.soTimeout = 15_000
        it.tcpNoDelay = true
        val input = DataInputStream(it.getInputStream())
        val asked = ByteArray(NearWire.HELLO.size + pass.size)
        input.readFully(asked)
        if (!MessageDigest.isEqual(asked, NearWire.HELLO + pass)) return
        onEvent("sending")
        val out = it.getOutputStream()
        out.write(java.nio.ByteBuffer.allocate(8).putLong(sealed.bytes.size.toLong()).array())
        out.write(sealed.bytes)
        out.flush()
        it.soTimeout = 60_000
        if (input.read() >= 0) onEvent("received")
      }
    } catch (e: IOException) {
      // It went away; it can ask again while the code is on screen.
    } finally {
      open.remove(socket)
    }
  }

  private companion object {
    const val MAX_AT_ONCE = 16
  }
}

/** Why an app didn't come. The names are the ones nearby.js explains. */
class NearError(val code: String) : Exception(code)

/**
 * Gets an app from the phone that shows its code. sockets: the ways out of
 * this phone to try (Android may prefer the mobile network when the Wi-Fi has
 * no internet, and the other phone is only on the Wi-Fi).
 */
class NearGet(
  private val hosts: List<String>,
  private val port: Int,
  private val key: ByteArray,
  private val hash: ByteArray,
  private val sockets: List<() -> Socket> = listOf({ Socket() }),
  private val patience: Long = 20_000,
  private val onShare: (Double) -> Unit = {},
) {
  private val open = Collections.synchronizedSet(HashSet<Socket>())
  private val chosen = AtomicReference<Socket?>(null)
  private val refused = AtomicInteger(0)
  @Volatile private var cancelled = false

  fun cancel() {
    cancelled = true
    synchronized(open) { open.toList() }.forEach { closeQuietly(it) }
  }

  /** Waits for the app. Throws NearError. */
  fun run(): ByteArray {
    val until = System.nanoTime() + patience * 1_000_000
    val result = AtomicReference<Any?>(null)
    val ways = hosts.flatMap { host -> sockets.map { host to it } }
    if (ways.isEmpty()) throw NearError("unreachable")
    val over = CountDownLatch(1)
    val left = AtomicInteger(ways.size)
    for ((host, make) in ways) {
      thread("bayit-near-get") {
        try {
          val got = tryUntil(host, make, until)
          if (got != null && result.compareAndSet(null, got)) over.countDown()
        } finally {
          if (left.decrementAndGet() == 0) over.countDown()
        }
      }
    }
    over.await(patience + 120_000, TimeUnit.MILLISECONDS)
    synchronized(open) { open.toList() }.forEach { closeQuietly(it) }
    if (cancelled) throw NearError("cancelled")
    return when (val r = result.get()) {
      is ByteArray -> r
      is NearError -> throw r
      else -> throw NearError(if (refused.get() > 0) "closed" else "unreachable")
    }
  }

  /** One way in, again and again until it answers. A ByteArray, a NearError, or null. */
  private fun tryUntil(host: String, make: () -> Socket, until: Long): Any? {
    var turnedAway = 0
    while (!cancelled && chosen.get() == null && System.nanoTime() < until) {
      val socket = try {
        make()
      } catch (e: Exception) {
        return null
      }
      open.add(socket)
      try {
        socket.connect(InetSocketAddress(host, port), 5_000)
        val r = take(socket)
        if (r != null) return r
        turnedAway++
      } catch (e: ConnectException) {
        // Other causes (no way there yet) come as the same exception.
        if (e.message.orEmpty().contains("refused", ignoreCase = true)) turnedAway++
      } catch (e: Exception) {
        // Not there yet (the phone may be joining the Wi-Fi): again.
      } finally {
        open.remove(socket)
        closeQuietly(socket)
      }
      // The phone is there and nobody gives this app: the code was closed.
      if (turnedAway >= 3) {
        refused.incrementAndGet()
        return null
      }
      if (!cancelled && chosen.get() == null) Thread.sleep(700)
    }
    return null
  }

  /** null: it didn't start to give (or another way was first). */
  private fun take(socket: Socket): Any? {
    socket.soTimeout = 15_000
    socket.tcpNoDelay = true
    val out = socket.getOutputStream()
    val input = DataInputStream(socket.getInputStream())
    val size = try {
      out.write(NearWire.HELLO + NearWire.pass(key))
      out.flush()
      input.readLong()
    } catch (e: IOException) {
      return null
    }
    if (!chosen.compareAndSet(null, socket)) return null
    if (size < 28 || size > NearWire.MAX_BYTES) return NearError("changed")
    val bytes = ByteArray(size.toInt())
    var got = 0
    var told = 0.0
    try {
      while (got < bytes.size) {
        val n = input.read(bytes, got, minOf(bytes.size - got, 256 * 1024))
        if (n < 0) return NearError("cut")
        got += n
        val share = got.toDouble() / bytes.size
        if (share - told >= 0.05 || got == bytes.size) {
          told = share
          onShare(share)
        }
      }
    } catch (e: IOException) {
      return NearError("cut")
    }
    val app = NearWire.open(bytes, key, hash) ?: return NearError("changed")
    try {
      out.write(1)
      out.flush()
    } catch (e: IOException) {
      // The app is here; the other phone just won't say so.
    }
    return app
  }
}

private fun thread(name: String, body: () -> Unit) {
  Thread(body, name).apply { isDaemon = true }.start()
}

private fun closeQuietly(socket: Socket) {
  try {
    socket.close()
  } catch (e: IOException) {
  }
}
