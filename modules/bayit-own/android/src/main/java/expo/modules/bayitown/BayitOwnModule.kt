package expo.modules.bayitown

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

/**
 * Small files with the changes to Bayit's own code (src/bayit/own/store.js),
 * outside the folder that apps inside Bayit and the terminal work in.
 * Everything is synchronous: loader.js reads them before the app's code runs.
 * The switch in the phone's Settings exists only on iPhone.
 */
class BayitOwnModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("BayitOwn")

    Function("read") { name: String ->
      try {
        file(name)?.takeIf { it.isFile }?.readText()
      } catch (e: Throwable) {
        null
      }
    }

    // True when the whole text is on disk; the old file stays until then.
    Function("write") { name: String, text: String ->
      try {
        val to = file(name) ?: return@Function false
        to.parentFile?.mkdirs()
        val tmp = File(to.path + ".tmp")
        tmp.writeText(text)
        tmp.renameTo(to)
      } catch (e: Throwable) {
        false
      }
    }

    Function("remove") { name: String -> file(name)?.delete() ?: false }

    Function("off") { false }
    Function("setOff") { _: Boolean -> false }
  }

  private fun file(name: String): File? {
    if (!Regex("^[a-z]+\\.json$").matches(name)) return null
    val ctx = appContext.reactContext ?: return null
    return File(File(ctx.noBackupFilesDir, "bayit-own"), name)
  }
}
