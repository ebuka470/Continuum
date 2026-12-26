package app.continuum.mobile

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Encrypted storage for refresh credentials and captures explicitly approved by the user. */
class SecureVault(context: Context) {
  private val prefs = context.applicationContext.getSharedPreferences("continuum_vault", Context.MODE_PRIVATE)
  private val alias = "continuum.capture.vault.v1"
  private val key: SecretKey
    get() {
      val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
      (store.getKey(alias, null) as? SecretKey)?.let { return it }
      val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
      generator.init(KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
        .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
        .setRandomizedEncryptionRequired(true).build())
      return generator.generateKey()
    }

  @Synchronized private fun read(): JSONObject {
    val encoded = prefs.getString("vault", null) ?: return JSONObject()
    return try {
      val bytes = Base64.decode(encoded, Base64.NO_WRAP)
      val cipher = Cipher.getInstance("AES/GCM/NoPadding")
      cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, bytes.copyOfRange(0, 12)))
      JSONObject(String(cipher.doFinal(bytes.copyOfRange(12, bytes.size)), Charsets.UTF_8))
    } catch (_: Exception) { JSONObject() }
  }

  @Synchronized private fun write(value: JSONObject) {
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.ENCRYPT_MODE, key)
    val encrypted = cipher.iv + cipher.doFinal(value.toString().toByteArray(Charsets.UTF_8))
    check(prefs.edit().putString("vault", Base64.encodeToString(encrypted, Base64.NO_WRAP)).commit())
  }

  @Synchronized fun saveRefreshToken(token: String) = write(read().put("refresh_token", token))
  @Synchronized fun refreshToken(): String? = read().optString("refresh_token").takeIf { it.isNotBlank() }
  @Synchronized fun updateRefreshToken(token: String) = saveRefreshToken(token)

  @Synchronized fun enqueueCapture(payload: JSONObject) {
    val state = read()
    val queue = state.optJSONArray("pending_captures") ?: JSONArray()
    queue.put(payload)
    state.put("pending_captures", queue)
    write(state)
  }

  @Synchronized fun nextCapture(): JSONObject? = read().optJSONArray("pending_captures")?.optJSONObject(0)
  @Synchronized fun pendingCount(): Int = read().optJSONArray("pending_captures")?.length() ?: 0

  @Synchronized fun removeFirstCapture() {
    val state = read()
    val old = state.optJSONArray("pending_captures") ?: JSONArray()
    val next = JSONArray()
    for (index in 1 until old.length()) next.put(old.get(index))
    state.put("pending_captures", next)
    write(state)
  }

  @Synchronized fun clear() { prefs.edit().remove("vault").commit() }
}
