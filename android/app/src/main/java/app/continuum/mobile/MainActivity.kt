package app.continuum.mobile

import android.app.Activity
import android.app.AlertDialog
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.content.res.ColorStateList
import androidx.work.Constraints
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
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
  private lateinit var homeSection: LinearLayout
  private lateinit var captureSection: LinearLayout
  private lateinit var handoffSection: LinearLayout
  private lateinit var connectionsSection: LinearLayout
  private lateinit var navBar: LinearLayout
  private lateinit var homeTab: TextView
  private lateinit var captureTab: TextView
  private lateinit var handoffTab: TextView
  private lateinit var connectionsTab: TextView

  private val apiBase = "https://continuum-core.onrender.com"
  private val supabaseUrl = "https://zvpnedbwvgdscoxnsqtu.supabase.co"
  private val publishableKey = "sb_publishable_IfnXzc5hURlYkBqoQSYJyg_xvFiBbme"

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    buildUi()
    val savedRefreshToken = SecureVault(this).refreshToken()
    if (!savedRefreshToken.isNullOrBlank()) {
      refreshToken = savedRefreshToken
      restoreSession()
    }
    acceptSharedText(intent)
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    acceptSharedText(intent)
  }

  private fun buildUi() {
    val shell = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setBackgroundColor(0xFFF4F1EB.toInt())
    }
    val scroll = ScrollView(this)
    root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(24, 24, 24, 20)
      setBackgroundColor(0xFFF4F1EB.toInt())
    }
    scroll.addView(root)
    shell.addView(scroll, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
    navBar = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      visibility = android.view.View.GONE
      setPadding(10, 8, 10, 8)
      background = rounded(0xFFFFFFFF.toInt(), 18)
    }
    homeTab = navTab("Home") { showSection("home") }
    captureTab = navTab("Capture") { showSection("capture") }
    handoffTab = navTab("Handoff") { showSection("handoff") }
    connectionsTab = navTab("Connect") { showSection("connections") }
    navBar.addView(homeTab, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
    navBar.addView(captureTab, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
    navBar.addView(handoffTab, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
    navBar.addView(connectionsTab, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
    shell.addView(navBar, matchWidth())
    setContentView(shell)

    text("Continuum", 32f, true).apply { typeface = Typeface.create("serif", Typeface.NORMAL) }
    text("Your thinking, carried across devices.", 14f)
    status = text("Sign in to your workspace. Shared text stays on this screen until you choose to save it.", 13f)
    status.setPadding(16, 14, 16, 14)
    status.background = rounded(0xFFEEE9E0.toInt(), 16)
    status.setTextColor(0xFF282722.toInt())

    email = edit("Email address")
    root.addView(email, matchWidth())
    password = edit("Password").apply { inputType = 129 }
    root.addView(password, matchWidth())
    button("Sign in", ::signIn)

    signedInPanel = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      visibility = android.view.View.GONE
      setPadding(18, 18, 18, 18)
      background = rounded(0xFFFFFFFF.toInt(), 20)
    }
    root.addView(signedInPanel, matchWidth())
    signedInPanel.addView(label("Workspace"))
    workspacePicker = Spinner(this)
    signedInPanel.addView(workspacePicker, matchWidth())

    homeSection = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
    homeSection.addView(label("Your workspace"))
    homeSection.addView(TextView(this).apply {
      text = "Review suggestions and keep important decisions in view."
      textSize = 14f
      setTextColor(0xFF5D5A52.toInt())
      setPadding(0, 4, 0, 14)
    })
    addButton(homeSection, "Review pending suggestions", ::loadCandidates)
    addButton(homeSection, "Sign out", ::signOut)

    captureSection = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; visibility = android.view.View.GONE }
    captureSection.addView(label("Capture context"))
    captureSection.addView(TextView(this).apply {
      text = "Share text from another app or paste it here. Nothing is uploaded until you review and approve it."
      textSize = 13f
      setTextColor(0xFF5D5A52.toInt())
      setPadding(0, 4, 0, 12)
    })
    capture = edit("Text shared from another app or pasted here")
    capture.minLines = 6
    capture.gravity = 48
    captureSection.addView(capture, matchWidth())
    addButton(captureSection, "Review and save capture", ::saveCapture)

    handoffSection = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; visibility = android.view.View.GONE }
    handoffSection.addView(label("Continue with an AI assistant"))
    handoffSection.addView(TextView(this).apply {
      text = "Build a focused handoff from your workspace, then review it before copying."
      textSize = 13f
      setTextColor(0xFF5D5A52.toInt())
      setPadding(0, 4, 0, 12)
    })
    task = edit("Describe the task you want to continue")
    task.minLines = 4
    task.gravity = 48
    handoffSection.addView(task, matchWidth())
    target = Spinner(this)
    target.adapter = ArrayAdapter(this, android.R.layout.simple_spinner_dropdown_item, listOf("Any AI assistant", "ChatGPT", "Claude", "Gemini"))
    handoffSection.addView(target, matchWidth())
    addButton(handoffSection, "Generate context pack", ::generatePack)

    signedInPanel.addView(homeSection, matchWidth())
    signedInPanel.addView(captureSection, matchWidth())
    signedInPanel.addView(handoffSection, matchWidth())

    connectionsSection = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; visibility = android.view.View.GONE }
    connectionsSection.addView(label("Connections"))
    connectionsSection.addView(TextView(this).apply {
      text = "Capture methods stay under your control. Continuum does not monitor other apps or collect content while closed."
      textSize = 13f
      setTextColor(0xFF5D5A52.toInt())
      setPadding(0, 4, 0, 12)
    })
    addConnectionInfo(connectionsSection, "Android Share", "Available", "Choose Share in another app and select Continuum. The text opens in Capture for review; it is not uploaded automatically.")
    addConnectionInfo(connectionsSection, "Browser extension", "Separate install", "Use the extension's explicit text-selection capture. It does not read entire pages or monitor browsing.")
    addConnectionInfo(connectionsSection, "Official provider APIs", "Not connected", "No external provider account is linked. Future connections will use documented APIs and permissions you approve.")
    addConnectionInfo(connectionsSection, "Manual import", "Available", "Paste only the project context you want to review and submit.")
    signedInPanel.addView(connectionsSection, matchWidth())

    text("Background sync is enabled for captures you explicitly approve. Continuum never reads other apps’ screens or keyboards.", 11f)
  }

  private fun restoreSession() {
    val saved = SecureVault(this).refreshToken() ?: return
    refreshToken = saved
    setStatus("Restoring your workspace securely…")
    runNetwork {
      try {
        val response = request(
          "POST",
          "$supabaseUrl/auth/v1/token?grant_type=refresh_token",
          JSONObject().put("refresh_token", saved),
          null,
          authEndpoint = true,
          retried = true
        )
        val token = response.optString("access_token")
        val nextRefresh = response.optString("refresh_token")
        if (token.isBlank()) error("Session could not be restored.")
        accessToken = token
        refreshToken = nextRefresh.ifBlank { saved }
        SecureVault(this).updateRefreshToken(refreshToken!!)
        try {
          request("POST", "$apiBase/api/devices/register",
            JSONObject().put("device_id", deviceId()).put("device_name", "Android companion").put("platform", "android"),
            token)
        } catch (_: Exception) { }
        val result = request("GET", "$apiBase/api/workspaces", null, token)
        val list = result.optJSONArray("workspaces") ?: JSONArray()
        runOnUiThread {
          workspaces = list
          val names = (0 until list.length()).map { list.getJSONObject(it).optString("name", "Workspace") }
          workspacePicker.adapter = ArrayAdapter(this, android.R.layout.simple_spinner_dropdown_item, names)
          signedInPanel.visibility = android.view.View.VISIBLE
          navBar.visibility = android.view.View.VISIBLE
          email.visibility = android.view.View.GONE
          password.visibility = android.view.View.GONE
          showSection(if (capture.text.toString().isNotBlank()) "capture" else "home")
          setStatus(if (names.isEmpty()) "Session restored. Create a workspace on Continuum to begin." else "Welcome back. Your workspace is ready.")
          refreshSyncStatus()
        }
      } catch (error: Exception) {
        SecureVault(this).clear()
        refreshToken = null
        runOnUiThread {
          email.visibility = android.view.View.VISIBLE
          password.visibility = android.view.View.VISIBLE
          signedInPanel.visibility = android.view.View.GONE
          setStatus("Please sign in again. Your saved session could not be restored.", true)
        }
      }
    }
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
      SecureVault(this).saveRefreshToken(refresh)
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
        navBar.visibility = android.view.View.VISIBLE
        email.visibility = android.view.View.GONE
        password.visibility = android.view.View.GONE
        showSection(if (capture.text.toString().isNotBlank()) "capture" else "home")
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
      .setMessage("Only the text shown above will be submitted to Continuum for extraction. The configured extraction provider processes it to identify decision candidates; Continuum stores a content hash and structured results, not the raw text. Do not submit passwords or other secrets.")
      .setNegativeButton("Cancel", null)
      .setPositiveButton("Save") { _, _ ->
        val payload = JSONObject()
          .put("consent", true)
          .put("workspace_id", workspaceId)
          .put("source_platform", "other")
          .put("content", text)
          .put("metadata", JSONObject().put("capture_method", "android_share_or_paste").put("client_version", "0.2.0"))
        SecureVault(this).enqueueCapture(payload)
        val constraints = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()
        val work = OneTimeWorkRequestBuilder<CaptureSyncWorker>().setConstraints(constraints).build()
        WorkManager.getInstance(this).enqueueUniqueWork("continuum-capture-sync", ExistingWorkPolicy.KEEP, work)
        capture.setText("")
        setStatus("Approved and encrypted on this device. Continuum will sync it automatically when a network is available.")
        refreshSyncStatus()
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
    val currentRefreshToken = SecureVault(this).refreshToken() ?: refreshToken ?: error("Your session expired. Please sign in again.")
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
    SecureVault(this).updateRefreshToken(refreshToken!!)
    return nextAccessToken
  }

  private fun runNetwork(action: () -> Unit) {
    executor.execute {
      try { action() }
      catch (error: Exception) { runOnUiThread { setStatus(error.message ?: "Request failed.", true) } }
    }
  }

  private fun signOut() {
    WorkManager.getInstance(this).cancelUniqueWork("continuum-capture-sync")
    SecureVault(this).clear()
    accessToken = null
    refreshToken = null
    signedInPanel.visibility = android.view.View.GONE
    navBar.visibility = android.view.View.GONE
    email.visibility = android.view.View.VISIBLE
    password.visibility = android.view.View.VISIBLE
    password.setText("")
    setStatus("Signed out. Saved credentials and pending captures were cleared from this device.")
  }

  private fun navTab(title: String, action: () -> Unit) = TextView(this).apply {
    text = title
    textSize = 13f
    gravity = android.view.Gravity.CENTER
    setPadding(8, 14, 8, 14)
    setTextColor(0xFF5D5A52.toInt())
    setOnClickListener { action() }
  }

  private fun showSection(section: String) {
    homeSection.visibility = if (section == "home") android.view.View.VISIBLE else android.view.View.GONE
    captureSection.visibility = if (section == "capture") android.view.View.VISIBLE else android.view.View.GONE
    handoffSection.visibility = if (section == "handoff") android.view.View.VISIBLE else android.view.View.GONE
    connectionsSection.visibility = if (section == "connections") android.view.View.VISIBLE else android.view.View.GONE
    homeTab.setTextColor(if (section == "home") 0xFF96533F.toInt() else 0xFF5D5A52.toInt())
    captureTab.setTextColor(if (section == "capture") 0xFF96533F.toInt() else 0xFF5D5A52.toInt())
    handoffTab.setTextColor(if (section == "handoff") 0xFF96533F.toInt() else 0xFF5D5A52.toInt())
    connectionsTab.setTextColor(if (section == "connections") 0xFF96533F.toInt() else 0xFF5D5A52.toInt())
    homeTab.setTypeface(null, if (section == "home") Typeface.BOLD else Typeface.NORMAL)
    captureTab.setTypeface(null, if (section == "capture") Typeface.BOLD else Typeface.NORMAL)
    handoffTab.setTypeface(null, if (section == "handoff") Typeface.BOLD else Typeface.NORMAL)
    connectionsTab.setTypeface(null, if (section == "connections") Typeface.BOLD else Typeface.NORMAL)
  }

  private fun addConnectionInfo(parent: LinearLayout, title: String, state: String, detail: String) {
    val card = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(14, 12, 14, 12)
      background = rounded(0xFFF8F6F1.toInt(), 14)
    }
    card.addView(TextView(this).apply {
      text = title + " · " + state
      textSize = 14f
      setTypeface(typeface, Typeface.BOLD)
      setTextColor(0xFF96533F.toInt())
    })
    card.addView(TextView(this).apply {
      text = detail
      textSize = 12f
      setTextColor(0xFF5D5A52.toInt())
      setPadding(0, 5, 0, 0)
    })
    parent.addView(card, matchWidth())
  }

  private fun setStatus(message: String, error: Boolean = false) {
    status.text = message
    status.setTextColor(if (error) 0xFF9A3F32.toInt() else 0xFF282722.toInt())
  }

  private fun refreshSyncStatus() {
    val pending = SecureVault(this).pendingCount()
    if (pending > 0) setStatus("$pending approved capture(s) waiting for secure background sync.")
  }

  private fun rounded(color: Int, radiusDp: Int): GradientDrawable =
    GradientDrawable().apply {
      setColor(color)
      cornerRadius = radiusDp * resources.displayMetrics.density
    }

  private fun text(value: String, size: Float, bold: Boolean = false): TextView {
    return TextView(this).apply {
      text = value
      textSize = size
      setTextColor(0xFF282722.toInt())
      if (bold) setTypeface(typeface, Typeface.BOLD)
      setPadding(0, 8, 0, 8)
      root.addView(this, matchWidth())
    }
  }

  private fun label(value: String) = TextView(this).apply {
    text = value
    textSize = 13f
    setTypeface(typeface, Typeface.BOLD)
    setTextColor(0xFF647767.toInt())
    setPadding(0, 14, 0, 4)
  }

  private fun edit(hintText: String) = EditText(this).apply {
    hint = hintText
    textSize = 14f
    setSingleLine(false)
    setPadding(18, 12, 18, 12)
    background = rounded(0xFFF8F6F1.toInt(), 12)
    setTextColor(0xFF282722.toInt())
    setHintTextColor(0xFF858176.toInt())
  }

  private fun button(title: String, action: () -> Unit) = addButton(root, title, action)

  private fun addButton(parent: LinearLayout, title: String, action: () -> Unit) {
    parent.addView(Button(this).apply {
      text = title
      isAllCaps = false
      textSize = 14f
      setTextColor(0xFFFFFFFF.toInt())
      backgroundTintList = ColorStateList.valueOf(0xFF96533F.toInt())
      minHeight = 48
      setOnClickListener { action() }
    }, matchWidth())
  }

  private fun matchWidth() = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
    bottomMargin = 10
  }
}
