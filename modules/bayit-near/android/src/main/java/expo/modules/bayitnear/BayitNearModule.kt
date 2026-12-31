package expo.modules.bayitnear

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.util.Base64
import android.view.WindowManager
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.net.Inet4Address
import java.net.NetworkInterface
import java.net.Socket

/**
 * Sends an app to a phone nearby and gets one from it (src/bayit/engine/nearby.js).
 * What goes between the phones is in Near.kt. Nothing listens unless a code is
 * on screen, and it stops when the code or בית leaves the screen.
 */
class BayitNearModule : Module() {
  private val lock = Any()
  private var offer: NearOffer? = null
  private var getting: NearGet? = null

  override fun definition() = ModuleDefinition {
    Name("BayitNear")

    Constant("version") { 1 }

    Events("near")

    AsyncFunction("offer") { bytes: ByteArray ->
      endOffer()
      val sealed = NearWire.seal(bytes)
      val next = NearOffer(sealed) { what -> sendEvent("near", mapOf("what" to what)) }
      synchronized(lock) { offer = next }
      next.start()
      keepAwake(true)
      mapOf(
        "hosts" to hosts(),
        "port" to next.port,
        // Finding a phone without a network is between iPhones only.
        "service" to "",
        "key" to Base64.encodeToString(sealed.key, Base64.NO_WRAP),
        "hash" to Base64.encodeToString(sealed.hash, Base64.NO_WRAP)
      )
    }

    AsyncFunction("stopOffer") { endOffer() }

    AsyncFunction("get") { from: Map<String, Any?>, promise: Promise ->
      val hosts = (from["hosts"] as? List<*>).orEmpty().map { it.toString() }
      val port = (from["port"] as? Number)?.toInt() ?: 0
      val key = Base64.decode(from["key"].toString(), Base64.DEFAULT)
      val hash = Base64.decode(from["hash"].toString(), Base64.DEFAULT)
      val next = NearGet(hosts, port, key, hash, waysOut(), onShare = { sendEvent("near", mapOf("what" to "getting", "share" to it)) })
      synchronized(lock) {
        getting?.cancel()
        getting = next
      }
      Thread {
        try {
          promise.resolve(next.run())
        } catch (e: NearError) {
          promise.reject(e.code, e.code, null)
        } catch (e: Throwable) {
          promise.reject("unreachable", e.message ?: e.toString(), e)
        } finally {
          synchronized(lock) { if (getting === next) getting = null }
        }
      }.start()
    }

    AsyncFunction("stopGetting") {
      synchronized(lock) { getting }?.cancel()
    }

    OnActivityEntersBackground {
      if (endOffer()) sendEvent("near", mapOf("what" to "closed"))
    }

    OnDestroy {
      endOffer()
      synchronized(lock) { getting }?.cancel()
    }
  }

  private fun endOffer(): Boolean {
    val old = synchronized(lock) { offer.also { offer = null } } ?: return false
    old.stop()
    keepAwake(false)
    return true
  }

  /** The other phone needs a moment to scan: the screen stays on meanwhile. */
  private fun keepAwake(on: Boolean) {
    val activity = appContext.currentActivity ?: return
    activity.runOnUiThread {
      if (on) activity.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
      else activity.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    }
  }

  /** This phone's addresses on Wi-Fi and on its own hotspot. */
  private fun hosts(): List<String> =
    try {
      NetworkInterface.getNetworkInterfaces().toList()
        .filter { it.isUp && !it.isLoopback && !it.isPointToPoint }
        .flatMap { it.inetAddresses.toList() }
        .filter { it is Inet4Address && it.isSiteLocalAddress }
        .mapNotNull { it.hostAddress }
    } catch (e: Exception) {
      emptyList()
    }

  /** The usual way out, and each Wi-Fi by name. */
  private fun waysOut(): List<() -> Socket> {
    val ways = mutableListOf<() -> Socket>({ Socket() })
    try {
      val manager = appContext.reactContext?.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
      @Suppress("DEPRECATION")
      manager?.allNetworks?.forEach { network ->
        val can = manager.getNetworkCapabilities(network)
        if (can?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true) ways.add { network.socketFactory.createSocket() }
      }
    } catch (e: Exception) {
      // The usual way is enough most of the time.
    }
    return ways
  }
}
