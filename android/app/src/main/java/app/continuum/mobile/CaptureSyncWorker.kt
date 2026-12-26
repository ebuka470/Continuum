package app.continuum.mobile

import android.content.Context
import androidx.work.Worker
import androidx.work.WorkerParameters
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/** Syncs only captures explicitly approved in the foreground UI. */
class CaptureSyncWorker(context: Context, params: WorkerParameters) : Worker(context, params) {
  private val apiBase = "https://continuum-core.onrender.com"
  private val supabaseUrl = "https://zvpnedbwvgdscoxnsqtu.supabase.co"
  private val publishableKey = "sb_publishable_IfnXzc5hURlYkBqoQSYJyg_xvFiBbme"

  override fun doWork(): Result {
    val vault = SecureVault(applicationContext)
    return try {
      while (true) {
        val payload = vault.nextCapture() ?: break
        val refresh = vault.refreshToken() ?: return Result.failure()
        val session = post("$supabaseUrl/auth/v1/token?grant_type=refresh_token",
          JSONObject().put("refresh_token", refresh), null, auth = true)
        val access = session.optString("access_token")
        if (access.isBlank()) return Result.retry()
        session.optString("refresh_token").takeIf { it.isNotBlank() }?.let(vault::updateRefreshToken)
        post("$apiBase/api/ingest", payload, access)
        vault.removeFirstCapture()
      }
      Result.success()
    } catch (_: Exception) { Result.retry() }
  }

  private fun post(url: String, body: JSONObject, token: String?, auth: Boolean = false): JSONObject {
    val connection = (URL(url).openConnection() as HttpURLConnection).apply {
      requestMethod = "POST"
      connectTimeout = 15000
      readTimeout = 30000
      doOutput = true
      setRequestProperty("Accept", "application/json")
      setRequestProperty("Content-Type", "application/json")
      if (auth) setRequestProperty("apikey", publishableKey)
      if (token != null) setRequestProperty("Authorization", "Bearer $token")
      outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
    }
    val code = connection.responseCode
    val stream = if (code in 200..299) connection.inputStream else connection.errorStream
    val response = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
    connection.disconnect()
    if (code !in 200..299) throw IllegalStateException("Sync failed ($code)")
    return if (response.isBlank()) JSONObject() else JSONObject(response)
  }
}
