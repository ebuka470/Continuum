package app.continuum.mobile

import android.app.Activity
import android.app.AlertDialog
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.graphics.Typeface
import android.os.Bundle
import android.view.ViewGroup
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Spinner
import android.widget.TextView
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.nio.charset.StandardCharsets
import java.util.UUID
import java.util.concurrent.Executors

class MainActivity : Activity() {
  private val executor = Executors.newSingleThreadExecutor()
  private var accessToken: String? = null
  private var refreshToken: String? = null
  private var workspaces = JSONArray()
  private lateinit var root: LinearLayout
  private lateinit var status: TextView
  private lateinit var email: EditText
  private lateinit var password: EditText
  private lateinit var workspacePicker: Spinner
  private lateinit var capture: EditText
  private lateinit var task: EditText
  private lateinit var target: Spinner
  private lateinit var signedInPanel: LinearLayout

  private val apiBase = "https://continuum-core.onrender.com"
  private val supabaseUrl = "https://zvpnedbwvgdscoxnsqtu.supabase.co"
  private val publishableKey = "sb_publishable_IfnXzc5hURlYkBqoQSYJyg_xvFiBbme"

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    buildUi()
    acceptSharedText(intent)
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    acceptSharedText(intent)
  }

  private fun buildUi() {
    val scroll = ScrollView(this)
    root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(36, 40, 36, 32)
      setBackgroundColor(0xFFF5F7FA.toInt())
    }
    scroll.addView(root)
    setContentView(scroll)

    text("CONTINUUM", 25f, true)
    text("Keep the thread. Keep the decisions.", 14f)
    status = text("Sign in to your workspace. Shared text stays on this screen until you choose to save it.", 13f)
    status.setPadding(0, 18, 0, 18)

    email = edit("Email address")
    root.addView(email, matchWidth())
    password = edit("Password").apply { inputType = 129 }
    root.addView(password, matchWidth())
    button("Sign in", ::signIn)

    signedInPanel = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      visibility = android.view.View.GONE
    }
    root.addView(signedInPanel, matchWidth())
    signedInPanel.addView(label("Workspace"))
    workspacePicker = Spinner(this)
    signedInPanel.addView(workspacePicker, matchWidth())

    signedInPanel.addView(label("Review shared text before saving"))
    capture = edit("Text shared from another app or pasted here")
    capture.minLines = 5
    capture.gravity = 48
    signedInPanel.addView(capture, matchWidth())
    addButton(signedInPanel, "Save reviewed capture", ::saveCapture)

    signedInPanel.addView(label("Review pending decision suggestions"))
    addButton(signedInPanel, "Refresh candidates", ::loadCandidates)

    signedInPanel.addView(label("Generate a context pack"))
    task = edit("Describe the task you want to continue")
    task.minLines = 3
    task.gravity = 48
    signedInPanel.addView(task, matchWidth())
    target = Spinner(this)
    target.adapter = ArrayAdapter(this, android.R.layout.simple_spinner_dropdown_item, listOf("Any AI assistant", "ChatGPT", "Claude", "Gemini"))
    signedInPanel.addView(target, matchWidth())
    addButton(signedInPanel, "Generate context pack", ::generatePack)
    addButton(signedInPanel, "Sign out", ::signOut)
    text("No background reading. Shared content is uploaded only after review and confirmation.", 11f)
  }

  private fun signIn() {
    val address = email.text.toString().trim()
    val secret = password.text.toString()
    if (address.isBlank() || secret.isBlank()) { setStatus("Enter your email and password.", true); return }
    setStatus("Signing in…")
    runNetwork {
      val body = JSONObject().put("email", address).put("password", secret)
      val response = request("POST", "$supabaseUrl/auth/v1/token?grant_type=password", body, null, true)
      val token = response.optString("access_token")
      val refresh = response.optString("refresh_token")
      if (token.isBlank() || refresh.isBlank()) error("Sign-in did not return a complete session.")
      accessToken = token
      refreshToken = refresh
      try {
        request("POST", "$apiBase/api/devices/register",
          JSONObject().put("device_id", deviceId()).put("device_name", "Android companion").put("platform", "android"),
          token)
      } catch (_: Exception) {
        // Device registration is best-effort; it must not block sign-in.
      }
      val result = request("GET", "$apiBase/api/workspaces", null, token)
      val list = result.optJSONArray("workspaces") ?: JSONArray()
      runOnUiThread {
        workspaces = list
        val names = (0 until list.length()).map { list.getJSONObject(it).optString("name", "Workspace") }
        workspacePicker.adapter = ArrayAdapter(this, android.R.layout.simple_spinner_dropdown_item, names)
        signedInPanel.visibility = android.view.View.VISIBLE
        email.visibility = android.view.View.GONE
        password.visibility = android.view.View.GONE
        setStatus(if (names.isEmpty()) "Signed in. Create a workspace in Continuum before capturing." else "Signed in. Choose a workspace.")
      }
    }
  }

  private fun saveCapture() {
    val text = capture.text.toString().trim()
    val workspaceId = selectedWorkspaceId()
    if (workspaceId.isBlank() || text.isBlank()) { setStatus("Choose a workspace and review some text first.", true); return }
    AlertDialog.Builder(this)
      .setTitle("Save this capture?")
      .setMessage("Only the text shown above will be submitted. Continuum stores structured context and a content hash, not the raw text.")
      .setNegativeButton("Cancel", null)
      .setPositiveButton("Save") { _, _ ->
        setStatus("Saving reviewed capture…")
        runNetwork {
          val body = JSONObject()
            .put("consent", true)
            .put("workspace_id", workspaceId)
            .put("source_platform", "other")
            .put("content", text)
            .put("metadata", JSONObject().put("capture_method", "android_share_or_paste").put("client_version", "0.1.0"))
          val result = request("POST", "$apiBase/api/ingest", body, accessToken)
          runOnUiThread {
            capture.setText("")
            setStatus("Saved. ${result.optInt("candidate_count")} pending suggestion(s) found. Review them below.")
            loadCandidates()
          }
        }
      }.show()
  }

  private fun loadCandidates() {
    val workspaceId = selectedWorkspaceId()
    if (workspaceId.isBlank()) { setStatus("Choose a workspace first.", true); return }
    setStatus("Loading pending suggestions…")
    runNetwork {
      val result = request("GET", "$apiBase/api/workspaces/$workspaceId/candidates", null, accessToken)
      val candidates = result.optJSONArray("candidates") ?: JSONArray()
      runOnUiThread {
        if (candidates.length() == 0) { setStatus("No pending suggestions in this workspace."); return@runOnUiThread }
        val labels = (0 until candidates.length()).map { i ->
          val item = candidates.getJSONObject(i)
          "${item.optString("title")}\n${item.optString("description")}\nStatus: pending"
        }.toTypedArray()
        AlertDialog.Builder(this)
          .setTitle("Pending suggestions")
          .setItems(labels) { _, which -> candidateActions(candidates.getJSONObject(which)) }
          .setNegativeButton("Close", null)
          .show()
        setStatus("Select a suggestion to review it.")
      }
    }
  }

  private fun candidateActions(candidate: JSONObject) {
    AlertDialog.Builder(this)
      .setTitle(candidate.optString("title"))
      .setMessage(candidate.optString("description") + "\n\nCreating a proposed decision does not confirm it.")
      .setPositiveButton("Create proposed decision") { _, _ ->
        runNetwork {
          request("POST", "$apiBase/api/candidates/${candidate.optString("id")}/accept", JSONObject(), accessToken)
          runOnUiThread { setStatus("Proposed decision created. It still requires explicit confirmation."); loadCandidates() }
        }
      }
      .setNegativeButton("Dismiss") { _, _ ->
        runNetwork {
          request("POST", "$apiBase/api/candidates/${candidate.optString("id")}/dismiss", JSONObject(), accessToken)
          runOnUiThread { setStatus("Suggestion dismissed."); loadCandidates() }
        }
      }
      .setNeutralButton("Cancel", null)
      .show()
  }

  private fun generatePack() {
    val workspaceId = selectedWorkspaceId()
    val taskText = task.text.toString().trim()
    if (workspaceId.isBlank() || taskText.isBlank()) { setStatus("Choose a workspace and describe the task.", true); return }
    val platform = when (target.selectedItemPosition) { 1 -> "chatgpt"; 2 -> "claude"; 3 -> "gemini"; else -> "generic" }
    setStatus("Generating context pack…")
    runNetwork {
      val result = request("POST", "$apiBase/api/context/pack",
        JSONObject().put("workspace_id", workspaceId).put("task", taskText).put("target_platform", platform), accessToken)
      val content = result.opt("content")?.toString() ?: "{}"
      runOnUiThread {
        AlertDialog.Builder(this)
          .setTitle("Context pack")
          .setMessage(content)
          .setPositiveButton("Copy") { _, _ ->
            val clipboard = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            clipboard.setPrimaryClip(ClipData.newPlainText("Continuum context pack", content))
            setStatus("Context pack copied. Review it before pasting into another assistant.")
          }
          .setNegativeButton("Close", null)
          .show()
        setStatus("Context pack ready for review.")
      }
    }
  }

  private fun acceptSharedText(intent: Intent?) {
    if (intent?.action != Intent.ACTION_SEND || intent.type != "text/plain") return
    val shared = intent.getStringExtra(Intent.EXTRA_TEXT).orEmpty()
    if (shared.isNotBlank()) {
      capture.setText(shared.take(100000))
      setStatus("Shared text loaded for review. It has not been uploaded.")
    }
  }

  private fun deviceId(): String {
    val preferences = getSharedPreferences("continuum", Context.MODE_PRIVATE)
    val existing = preferences.getString("device_id", null)
    if (!existing.isNullOrBlank()) return existing
    val created = UUID.randomUUID().toString()
    preferences.edit().putString("device_id", created).apply()
    return created
  }

  private fun selectedWorkspaceId(): String {
    val index = workspacePicker.selectedItemPosition
    return if (index in 0 until workspaces.length()) workspaces.optJSONObject(index)?.optString("id").orEmpty() else ""
  }

  private fun request(
    method: String,
    url: String,
    body: JSONObject?,
    token: String?,
    authEndpoint: Boolean = false,
    retried: Boolean = false
  ): JSONObject {
    val connection = (URL(url).openConnection() as HttpURLConnection).apply {
      requestMethod = method
      connectTimeout = 15000
      readTimeout = 30000
      setRequestProperty("Accept", "application/json")
      if (authEndpoint) setRequestProperty("apikey", publishableKey)
      if (token != null) setRequestProperty("Authorization", "Bearer $token")
      if (body != null) {
        doOutput = true
        setRequestProperty("Content-Type", "application/json")
        outputStream.use { it.write(body.toString().toByteArray(StandardCharsets.UTF_8)) }
      }
    }
    val code = connection.responseCode
    val stream = if (code in 200..299) connection.inputStream else connection.errorStream
    val responseText = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
    connection.disconnect()
    val json = if (responseText.isBlank()) JSONObject() else JSONObject(responseText)
    if (code == 401 && token != null && !authEndpoint && !retried && refreshToken != null) {
      val refreshedToken = refreshSession()
      return request(method, url, body, refreshedToken, authEndpoint = false, retried = true)
    }
    if (code !in 200..299) throw IllegalStateException(json.optString("message", json.optString("error", "Request failed ($code)")))
    return json
  }

  private fun refreshSession(): String {
    val currentRefreshToken = refreshToken ?: error("Your session expired. Please sign in again.")
    val response = request(
      "POST",
      "$supabaseUrl/auth/v1/token?grant_type=refresh_token",
      JSONObject().put("refresh_token", currentRefreshToken),
      null,
      authEndpoint = true,
      retried = true
    )
    val nextAccessToken = response.optString("access_token")
    if (nextAccessToken.isBlank()) error("Your session expired. Please sign in again.")
    accessToken = nextAccessToken
    refreshToken = response.optString("refresh_token").ifBlank { currentRefreshToken }
    return nextAccessToken
  }

  private fun runNetwork(action: () -> Unit) {
    executor.execute {
      try { action() }
      catch (error: Exception) { runOnUiThread { setStatus(error.message ?: "Request failed.", true) } }
    }
  }

  private fun signOut() {
    accessToken = null
    refreshToken = null
    signedInPanel.visibility = android.view.View.GONE
    email.visibility = android.view.View.VISIBLE
    password.visibility = android.view.View.VISIBLE
    password.setText("")
    setStatus("Signed out. Session credentials were held only in memory.")
  }

  private fun setStatus(message: String, error: Boolean = false) {
    status.text = message
    status.setTextColor(if (error) 0xFFB42318.toInt() else 0xFF334155.toInt())
  }

  private fun text(value: String, size: Float, bold: Boolean = false): TextView {
    return TextView(this).apply {
      text = value
      textSize = size
      setTextColor(0xFF172033.toInt())
      if (bold) setTypeface(typeface, Typeface.BOLD)
      setPadding(0, 8, 0, 8)
      root.addView(this, matchWidth())
    }
  }

  private fun label(value: String) = TextView(this).apply {
    text = value
    textSize = 13f
    setTypeface(typeface, Typeface.BOLD)
    setTextColor(0xFF334155.toInt())
    setPadding(0, 14, 0, 4)
  }

  private fun edit(hintText: String) = EditText(this).apply {
    hint = hintText
    textSize = 14f
    setSingleLine(false)
    setPadding(18, 12, 18, 12)
    background = getDrawable(android.R.drawable.edit_text)
  }

  private fun button(title: String, action: () -> Unit) = addButton(root, title, action)

  private fun addButton(parent: LinearLayout, title: String, action: () -> Unit) {
    parent.addView(Button(this).apply {
      text = title
      setOnClickListener { action() }
    }, matchWidth())
  }

  private fun matchWidth() = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
    bottomMargin = 10
  }
}
