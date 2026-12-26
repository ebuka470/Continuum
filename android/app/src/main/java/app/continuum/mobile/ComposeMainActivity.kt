package app.continuum.mobile

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.util.Base64
import android.view.HapticFeedbackConstants
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.preferencesDataStore
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.core.view.WindowCompat
import androidx.compose.animation.AnimatedContent
import androidx.compose.material.ExperimentalMaterialApi
import androidx.compose.material.pullrefresh.PullRefreshIndicator
import androidx.compose.material.pullrefresh.pullRefresh
import androidx.compose.material.pullrefresh.rememberPullRefreshState
import androidx.compose.animation.animateContentSize
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.animation.core.tween
import androidx.compose.animation.core.spring
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.automirrored.outlined.Send
import androidx.compose.material.icons.outlined.AccountTree
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.outlined.Devices
import androidx.compose.material.icons.outlined.FactCheck
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.MailOutline
import androidx.compose.material.icons.outlined.PersonOutline
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material.icons.outlined.VisibilityOff
import androidx.compose.material.icons.outlined.MoreHoriz
import androidx.compose.material.icons.outlined.PendingActions
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.Shield
import androidx.compose.material.icons.outlined.SyncProblem
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.SideEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.lifecycleScope
import androidx.work.Constraints
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.UUID
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.Duration

private val Context.continuumDataStore by preferencesDataStore(name = "continuum_settings")
private val ONBOARDING_COMPLETE = booleanPreferencesKey("onboarding_complete")
private val LocalCompactHeight = staticCompositionLocalOf { false }

private val LightScheme = lightColorScheme(
  primary = FlowColors.blue, onPrimary = Color.White,
  primaryContainer = Color(0xFFE8EDFF), onPrimaryContainer = Color(0xFF182B72),
  secondary = FlowColors.teal, onSecondary = Color(0xFF062B2A),
  secondaryContainer = Color(0xFFDDF7F3), onSecondaryContainer = Color(0xFF123F3C),
  tertiary = FlowColors.warning, onTertiary = Color.White,
  tertiaryContainer = FlowColors.warningContainer, onTertiaryContainer = Color(0xFF49310A),
  background = FlowColors.lightCanvas, onBackground = FlowColors.lightText,
  surface = FlowColors.lightSurface, onSurface = FlowColors.lightText,
  surfaceVariant = FlowColors.lightSurfaceSoft, onSurfaceVariant = FlowColors.lightTextSecondary,
  outline = FlowColors.lightBorderStrong, outlineVariant = FlowColors.lightBorder,
  error = FlowColors.error, onError = Color.White
)
private val DarkScheme = darkColorScheme(
  primary = Color(0xFF9BACFF), onPrimary = Color(0xFF101A32),
  primaryContainer = Color(0xFF293A70), onPrimaryContainer = Color(0xFFE8EDFF),
  secondary = Color(0xFF48D4C4), onSecondary = Color(0xFF062B2A),
  secondaryContainer = Color(0xFF173F43), onSecondaryContainer = Color(0xFFDDF7F3),
  tertiary = Color(0xFFF0BD62), onTertiary = Color(0xFF49391F),
  tertiaryContainer = Color(0xFF49391F), onTertiaryContainer = Color(0xFFFFE6B5),
  background = Color(0xFF111B2E), onBackground = FlowColors.darkText,
  surface = FlowColors.lightText, onSurface = FlowColors.darkText,
  surfaceVariant = FlowColors.darkSurfaceSoft, onSurfaceVariant = FlowColors.darkTextSecondary,
  outline = FlowColors.darkBorderStrong, outlineVariant = FlowColors.darkBorder,
  error = FlowColors.errorDark, onError = Color(0xFF4A292F)
)

private enum class Destination(val label: String) {
  HOME("Home"), MEMORY("Memory"), REVIEW("Review"), CONNECT("Connect")
}
private enum class EntryStage { ONBOARDING, AUTH, WORKSPACE, RESTORING, APP }
private data class Workspace(val id: String, val name: String)
private data class RecordItem(val id: String, val title: String, val detail: String = "", val status: String = "", val metadata: String = "", val timestamp: String = "")
private data class SourceChoice(val id: String, val name: String, val mimeType: String, val provider: String)

private data class UiState(
  val stage: EntryStage = EntryStage.ONBOARDING,
  val onboardingPage: Int = 0,
  val authMode: String = "signin",
  val email: String = "",
  val fullName: String = "",
  val password: String = "",
  val workspaceName: String = "",
  val workspaceDescription: String = "",
  val aiTargets: Set<String> = emptySet(),
  val workspaces: List<Workspace> = emptyList(),
  val selectedWorkspaceId: String = "",
  val selectedWorkspaceName: String = "",
  val destination: Destination = Destination.HOME,
  val memoryTab: Int = 0,
  val state: JSONObject = JSONObject(),
  val candidates: List<RecordItem> = emptyList(),
  val devices: List<RecordItem> = emptyList(),
  val history: List<RecordItem> = emptyList(),
  val providerConnections: List<RecordItem> = emptyList(),
  val approvedSources: List<RecordItem> = emptyList(),
  val sourceCatalog: List<SourceChoice> = emptyList(),
  val catalogProvider: String = "google",
  val captureText: String = "",
  val captureSourcePlatform: String = "other",
  val captureSourceConversation: String = "",
  val taskText: String = "",
  val targetPlatform: String = "generic",
  val handoffPreview: String = "",
  val status: String = "",
  val busy: Boolean = false,
  val dark: Boolean = false,
  val workspaceSheet: Boolean = false,
  val captureConfirm: Boolean = false,
  val newItemSheet: Boolean = false
)

class ComposeMainActivity : ComponentActivity() {
  private val vault by lazy { SecureVault(this) }
  private val api = ContinuumApi()
  private var ui by mutableStateOf(UiState())
  private var accessToken: String? = null
  private var pendingConnectionRefresh = false
  private var refreshToken: String? = null
  private val deviceId: String by lazy {
    val prefs = getSharedPreferences("continuum", Context.MODE_PRIVATE)
    prefs.getString("device_id", null) ?: UUID.randomUUID().toString().also {
      prefs.edit().putString("device_id", it).apply()
    }
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    enableEdgeToEdge()
    WindowCompat.getInsetsController(window, window.decorView).isAppearanceLightStatusBars = true
    val prefs = getSharedPreferences("continuum", Context.MODE_PRIVATE)
    val saved = vault.refreshToken()
    ui = ui.copy(
      stage = if (!saved.isNullOrBlank()) EntryStage.RESTORING else EntryStage.ONBOARDING,
      dark = prefs.getBoolean("dark_mode", false),
      aiTargets = prefs.getStringSet("selected_ai_tools", emptySet())?.toSet() ?: emptySet()
    )
    val shared = if (intent?.action == Intent.ACTION_SEND && intent.type == "text/plain")
      intent.getStringExtra(Intent.EXTRA_TEXT).orEmpty() else ""
    if (shared.isNotBlank()) ui = ui.copy(destination = Destination.HOME, captureText = shared.take(100000), captureConfirm = true, status = "Shared content is ready for your approval. Nothing has been uploaded.")
    handleAuthReturn(intent)
    setContent {
      SideEffect {
        WindowCompat.getInsetsController(window, window.decorView).isAppearanceLightStatusBars = !ui.dark
      }
      ContinuumTheme(ui.dark) {
        ContinuumRoot(
          state = ui,
          onState = { ui = it },
          onSignIn = ::signIn,
          onRecoverPassword = ::recoverPassword,
          onSignUp = ::signUp,
          onCreateWorkspace = ::createWorkspace,
          onRefresh = ::refreshWorkspace,
          onLoadCandidates = ::loadCandidates,
          onLoadConnections = ::loadConnections,
          onConnectProvider = ::connectProvider,
          onLoadSourceCatalog = ::loadSourceCatalog,
          onApproveSource = ::approveSource,
          onToggleSource = ::toggleSource,
          onRemoveSource = ::removeSource,
          onInstallGithubApp = ::installGithubApp,
          onResolveDrift = ::resolveDrift,
          onAcceptCandidate = ::acceptCandidate,
          onDismissCandidate = ::dismissCandidate,
          onGeneratePack = ::generatePack,
          onCopyPack = ::copyPack,
          onApproveCapture = ::approveCapture,
          onCreateDecision = ::createDecision,
          onSignOut = ::signOut,
          onToggleTheme = {
            val next = !ui.dark
            getSharedPreferences("continuum", Context.MODE_PRIVATE).edit().putBoolean("dark_mode", next).apply()
            ui = ui.copy(dark = next)
          }
        )
      }
    }
    lifecycleScope.launch {
      val completed = continuumDataStore.data.first()[ONBOARDING_COMPLETE] ?: false
      if (saved.isNullOrBlank() && completed) ui = ui.copy(stage = EntryStage.AUTH)
    }
    if (!saved.isNullOrBlank()) restoreSession(saved)
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    handleAuthReturn(intent)
    if (intent.action == Intent.ACTION_SEND && intent.type == "text/plain") {
      val text = intent.getStringExtra(Intent.EXTRA_TEXT).orEmpty()
      if (text.isNotBlank()) ui = ui.copy(destination = Destination.HOME, captureText = text.take(100000), captureConfirm = true, status = "Shared content is ready for your approval. Nothing has been uploaded.")
    }
  }

  private fun launchWork(block: suspend () -> Unit) {
    lifecycleScope.launch {
      ui = ui.copy(busy = true)
      try { block() }
      catch (e: Exception) { ui = ui.copy(status = e.message ?: "Something went wrong.", busy = false) }
    }
  }

  private suspend fun recoverPassword() = launchWork {
    require(ui.email.contains("@")) { "Enter the email address for your account first." }
    withContext(Dispatchers.IO) { api.recover(ui.email.trim()) }
    ui = ui.copy(status = "If an account matches that address, a recovery email has been sent.", busy = false)
  }

  private suspend fun signIn() = launchWork {
    val response = withContext(Dispatchers.IO) {
      api.post("/api/auth/signin", JSONObject().put("email", ui.email.trim()).put("password", ui.password))
    }
    establishSession(response)
  }

  private suspend fun signUp() = launchWork {
    val response = withContext(Dispatchers.IO) {
      api.post("/api/auth/signup", JSONObject().put("email", ui.email.trim()).put("password", ui.password).put("full_name", ui.fullName.trim()))
    }
    if (response.optString("access_token").isBlank()) {
      ui = ui.copy(stage = EntryStage.AUTH, authMode = "signin", password = "", busy = false,
        status = "Account created. Check your email for the confirmation link, then sign in.")
    } else establishSession(response)
  }

  private suspend fun establishSession(response: JSONObject) {
    accessToken = response.optString("access_token")
    refreshToken = response.optString("refresh_token")
    check(!accessToken.isNullOrBlank() && !refreshToken.isNullOrBlank()) { "The sign-in service did not return a complete session." }
    vault.saveRefreshToken(refreshToken!!)
    withContext(Dispatchers.IO) {
      runCatching { api.authorized("POST", "/api/devices/register",
        JSONObject().put("device_id", deviceId).put("device_name", "Android companion").put("platform", "android"), accessToken!!) }
    }
    loadWorkspaces()
  }

  private fun restoreSession(saved: String) {
    lifecycleScope.launch {
      ui = ui.copy(busy = true)
      try {
        val session = withContext(Dispatchers.IO) { api.refresh(saved) }
        accessToken = session.optString("access_token")
        val restoredEmail = session.optJSONObject("user")?.optString("email").orEmpty().ifBlank {
          runCatching { JSONObject(String(Base64.decode(accessToken!!.split(".")[1], Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING))).optString("email") }.getOrDefault("")
        }
        ui = ui.copy(email = restoredEmail)
        refreshToken = session.optString("refresh_token").ifBlank { saved }
        vault.updateRefreshToken(refreshToken!!)
        withContext(Dispatchers.IO) {
          runCatching { api.authorized("POST", "/api/devices/register",
            JSONObject().put("device_id", deviceId).put("device_name", "Android companion").put("platform", "android"), accessToken!!) }
        }
        loadWorkspaces()
      } catch (error: Exception) {
        vault.clear()
        accessToken = null
        refreshToken = null
        ui = ui.copy(stage = EntryStage.AUTH, authMode = "signin", password = "", busy = false,
          status = error.message ?: "Your session could not be restored. Please sign in again.")
      }
    }
  }

  private suspend fun loadWorkspaces() {
    val response = withContext(Dispatchers.IO) { api.authorized("GET", "/api/workspaces", null, accessToken!!) }
    val array = response.optJSONArray("workspaces") ?: JSONArray()
    val list = (0 until array.length()).mapNotNull { i ->
      array.optJSONObject(i)?.let { Workspace(it.optString("id"), it.optString("name", "Workspace")) }
    }
    ui = ui.copy(
      stage = if (list.isEmpty()) EntryStage.WORKSPACE else EntryStage.APP,
      workspaces = list,
      selectedWorkspaceId = list.firstOrNull()?.id.orEmpty(),
      selectedWorkspaceName = list.firstOrNull()?.name.orEmpty(),
      status = if (list.isEmpty()) "Create your first workspace to begin." else "Your workspace is ready.",
      busy = false
    )
    if (list.isNotEmpty()) refreshWorkspace()
    if (pendingConnectionRefresh && list.isNotEmpty()) {
      pendingConnectionRefresh = false
      loadConnections()
    }
  }

  private suspend fun createWorkspace() = launchWork {
    require(ui.workspaceName.trim().isNotEmpty()) { "Give your workspace a name to continue." }
    val response = withContext(Dispatchers.IO) {
      api.authorized("POST", "/api/workspaces",
        JSONObject().put("name", ui.workspaceName.trim())
          .put("description", ui.workspaceDescription.trim()).put("goal", ""), accessToken!!)
    }
    val workspace = response.optJSONObject("workspace") ?: error("Workspace creation did not return a workspace.")
    val item = Workspace(workspace.optString("id"), workspace.optString("name"))
    ui = ui.copy(workspaces = listOf(item) + ui.workspaces, selectedWorkspaceId = item.id,
      selectedWorkspaceName = item.name, stage = EntryStage.APP, status = "Your workspace is ready.", busy = false)
    refreshWorkspace()
  }

  private fun refreshWorkspace() = launchWork {
    val id = ui.selectedWorkspaceId
    if (id.isBlank()) { ui = ui.copy(state = JSONObject(), busy = false); return@launchWork }
    val result = withContext(Dispatchers.IO) { api.authorized("GET", "/api/workspaces/$id/state", null, accessToken!!) }
    ui = ui.copy(state = result, selectedWorkspaceName = result.optJSONObject("workspace")?.optString("name") ?: ui.selectedWorkspaceName, busy = false)
  }

  private fun loadCandidates() = launchWork {
    val response = withContext(Dispatchers.IO) { api.authorized("GET", "/api/candidates?workspace_id=${ui.selectedWorkspaceId}", null, accessToken!!) }
    val arr = response.optJSONArray("candidates") ?: JSONArray()
    ui = ui.copy(candidates = (0 until arr.length()).mapNotNull { i ->
      arr.optJSONObject(i)?.let { RecordItem(it.optString("id"), it.optString("title"), it.optString("description"), it.optString("status", "pending")) }
    }, destination = Destination.REVIEW, busy = false)
  }

  private fun loadConnections() = launchWork {
    val workspaceId = ui.selectedWorkspaceId
    val pair = withContext(Dispatchers.IO) {
      val devices = api.authorized("GET", "/api/devices", null, accessToken!!)
      val history = api.authorized("GET", "/api/history/$workspaceId?limit=30", null, accessToken!!)
      val connections = api.authorized("GET", "/api/connections?workspace_id=$workspaceId", null, accessToken!!)
      val sources = api.authorized("GET", "/api/sources?workspace_id=$workspaceId", null, accessToken!!)
      arrayOf(devices, history, connections, sources)
    }
    val deviceArray = pair[0].optJSONArray("devices") ?: JSONArray()
    val eventArray = pair[1].optJSONArray("events") ?: JSONArray()
    val versionArray = pair[1].optJSONArray("decision_versions") ?: JSONArray()
    val connectionArray = pair[2].optJSONArray("connections") ?: JSONArray()
    val sourceArray = pair[3].optJSONArray("sources") ?: JSONArray()
    val devices = (0 until deviceArray.length()).mapNotNull { i ->
      deviceArray.optJSONObject(i)?.let { obj ->
        val platform = obj.optString("platform")
        val deviceName = obj.optString("device_name", "Device")
        val stableDeviceId = obj.optString("device_id").ifBlank { obj.optString("id", i.toString()) }
        val label = if (stableDeviceId == deviceId) "$deviceName (This device)" else deviceName
        RecordItem(stableDeviceId, label,
          "$platform · Active ${humanTime(obj.optString("last_seen_at"))}", "REGISTERED")
      }
    }
    val history = (0 until eventArray.length()).mapNotNull { i ->
      eventArray.optJSONObject(i)?.let { obj ->
        RecordItem(obj.optString("id", i.toString()), obj.optString("summary", obj.optString("event_type", "Workspace activity")),
          humanTime(obj.optString("created_at")), obj.optString("event_type"))
      }
    } + (0 until versionArray.length()).mapNotNull { i ->
      versionArray.optJSONObject(i)?.let { obj ->
        RecordItem("version-$i", "Decision updated", obj.optString("change_reason", obj.optString("change_type", "Decision history")), obj.optString("changed_at"))
      }
    }
    val connections = (0 until connectionArray.length()).mapNotNull { i -> connectionArray.optJSONObject(i)?.let { obj -> RecordItem(obj.optString("provider"), obj.optString("provider").replaceFirstChar { it.uppercase() }, obj.optString("account_label"), "CONNECTED", obj.optJSONArray("scopes")?.let { a -> (0 until a.length()).joinToString(" · ") { n -> a.optString(n) } }.orEmpty()) } }
    val sources = (0 until sourceArray.length()).mapNotNull { i -> sourceArray.optJSONObject(i)?.let { obj -> RecordItem(obj.optString("id"), obj.optString("display_name"), obj.optString("provider") + " · " + obj.optString("external_id"), if (obj.optBoolean("sync_enabled")) "ACTIVE" else "PAUSED", obj.optString("last_error").ifBlank { obj.optString("last_synced_at").ifBlank { "Not synced yet" } }) } }
    ui = ui.copy(devices = devices, history = history, providerConnections = connections, approvedSources = sources, busy = false)
  }

  private fun handleAuthReturn(intent: Intent?) {
    val uri = intent?.data ?: return
    if (uri.scheme != "continuum") return
    val isGithubApp = uri.host == "github-app"
    val success = if (isGithubApp) uri.getQueryParameter("github_app_install") == "success"
      else uri.getQueryParameter("connection") == "success"
    val provider = uri.getQueryParameter("provider")?.replaceFirstChar { it.uppercase() } ?: "Google/GitHub"
    ui = ui.copy(
      destination = Destination.CONNECT,
      status = if (success) {
        if (isGithubApp) "GitHub App installation completed. Refreshing your connections…"
        else "$provider account connected. Refreshing your connections…"
      } else {
        if (isGithubApp) "GitHub App installation was not completed. You can try again."
        else "$provider connection was not completed. You can try again."
      }
    )
    if (success) {
      pendingConnectionRefresh = true
      if (!accessToken.isNullOrBlank() && ui.selectedWorkspaceId.isNotBlank()) {
        pendingConnectionRefresh = false
        loadConnections()
      }
    }
  }

  private fun connectProvider(provider: String) = launchWork {
    require(provider == "google" || provider == "github") { "Unsupported provider." }
    val response = withContext(Dispatchers.IO) { api.authorized("POST", "/api/connections/oauth/$provider/start", JSONObject().put("workspace_id", ui.selectedWorkspaceId), accessToken!!) }
    val url = response.optString("authorization_url")
    require(url.startsWith("https://")) { "The provider did not return a secure authorization link." }
    startActivity(Intent(Intent.ACTION_VIEW, android.net.Uri.parse(url)))
    ui = ui.copy(status = "Complete authorization in your browser, then return to Continuum and refresh Connections.", busy = false)
  }

  private fun installGithubApp() = launchWork {
    val response = withContext(Dispatchers.IO) { api.authorized("POST", "/api/connections/github-app/install", JSONObject().put("workspace_id", ui.selectedWorkspaceId), accessToken!!) }
    val url = response.optString("installation_url")
    require(url.startsWith("https://")) { "GitHub did not return a secure installation link." }
    startActivity(Intent(Intent.ACTION_VIEW, android.net.Uri.parse(url)))
    ui = ui.copy(status = "Finish GitHub App installation in your browser, then return and refresh.", busy = false)
  }

  private fun loadSourceCatalog(provider: String) = launchWork {
    require(provider == "google" || provider == "github") { "Choose Google Drive or GitHub." }
    val response = withContext(Dispatchers.IO) { api.authorized("GET", "/api/sources/catalog?workspace_id=${ui.selectedWorkspaceId}&provider=$provider", null, accessToken!!) }
    val items = response.optJSONArray("items") ?: JSONArray()
    val catalog = (0 until items.length()).mapNotNull { i -> items.optJSONObject(i)?.let { SourceChoice(it.optString("id"), it.optString("name"), it.optString("mime_type"), provider) } }
    ui = ui.copy(sourceCatalog = catalog, catalogProvider = provider, status = if (catalog.isEmpty()) "No selectable sources were found." else "${catalog.size} sources available. Choose only items you want Continuum to read.", busy = false)
  }

  private fun approveSource(source: SourceChoice) = launchWork {
    val saved = withContext(Dispatchers.IO) { api.authorized("POST", "/api/sources", JSONObject().put("workspace_id", ui.selectedWorkspaceId).put("provider", source.provider).put("external_id", source.id).put("display_name", source.name).put("mime_type", source.mimeType), accessToken!!) }
    val sourceId = saved.optJSONObject("source")?.optString("id").orEmpty()
    require(sourceId.isNotBlank()) { "The selected source was not saved." }
    val result = withContext(Dispatchers.IO) { api.authorized("POST", "/api/sources/$sourceId/sync", JSONObject(), accessToken!!) }
    ui = ui.copy(status = if (result.optBoolean("unchanged")) "Approved source checked. No new changes were found." else "Approved source synced. ${result.optInt("candidate_count")} suggestions are ready for review.", busy = false)
    loadConnections()
  }

  private fun toggleSource(sourceId: String, enabled: Boolean) = launchWork {
    withContext(Dispatchers.IO) { api.authorized("PATCH", "/api/sources/$sourceId", JSONObject().put("sync_enabled", enabled), accessToken!!) }
    ui = ui.copy(status = if (enabled) "Source sync resumed." else "Source sync paused.", busy = false)
    loadConnections()
  }

  private fun removeSource(sourceId: String) = launchWork {
    withContext(Dispatchers.IO) { api.authorized("DELETE", "/api/sources/$sourceId", null, accessToken!!) }
    ui = ui.copy(status = "Approved source removed.", busy = false)
    loadConnections()
  }
  private fun resolveDrift(id: String, resolution: String) = launchWork {
    withContext(Dispatchers.IO) {
      api.authorized("POST", "/api/drift/$id/resolve",
        JSONObject().put("resolution", resolution).put("resolution_note", "Reviewed in the Continuum Android app."), accessToken!!)
    }
    ui = ui.copy(status = "Drift alert updated. Confirmed decisions were not changed.", busy = false)
    refreshWorkspace()
  }

  private fun acceptCandidate(item: RecordItem) = launchWork {
    withContext(Dispatchers.IO) { api.authorized("POST", "/api/candidates/${item.id}/accept", JSONObject(), accessToken!!) }
    ui = ui.copy(status = "A proposed decision was created. It is not confirmed automatically.", busy = false)
    loadCandidates()
  }

  private fun dismissCandidate(item: RecordItem) = launchWork {
    withContext(Dispatchers.IO) { api.authorized("POST", "/api/candidates/${item.id}/dismiss", JSONObject(), accessToken!!) }
    ui = ui.copy(candidates = ui.candidates.filterNot { it.id == item.id }, status = "Suggestion dismissed.", busy = false)
  }

  private fun generatePack() = launchWork {
    require(ui.taskText.trim().isNotEmpty()) { "Describe what you want to work on next." }
    val response = withContext(Dispatchers.IO) {
      api.authorized("POST", "/api/context/pack",
        JSONObject().put("workspace_id", ui.selectedWorkspaceId).put("task", ui.taskText.trim())
          .put("target_platform", ui.targetPlatform), accessToken!!)
    }
    val content = when (val value = response.opt("content")) {
      is JSONObject -> value.toString(2)
      is JSONArray -> value.toString(2)
      null -> ""
      else -> value.toString()
    }
    ui = ui.copy(handoffPreview = content, busy = false, status = "Review and edit this context before copying.")
  }

  private fun copyPack() {
    val clipboard = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
    clipboard.setPrimaryClip(ClipData.newPlainText("Continuum context pack", ui.handoffPreview))
    window.decorView.performHapticFeedback(HapticFeedbackConstants.CONFIRM)
    ui = ui.copy(status = "Handoff copied. Review it before pasting into another assistant.")
  }

  private fun approveCapture() = launchWork {
    require(ui.captureText.trim().isNotEmpty()) { "Add or share some text to review first." }
    if (isHttpLinkOnly(ui.captureText)) {
      val result = withContext(Dispatchers.IO) {
        api.authorized("POST", "/api/shared-links/resolve",
          JSONObject().put("workspace_id", ui.selectedWorkspaceId).put("url", ui.captureText.trim()), accessToken!!)
      }
      val provider = result.optString("provider", "shared provider")
      val content = result.optString("content")
      require(content.isNotBlank()) { "The provider did not return readable conversation text." }
      ui = ui.copy(captureText = content, captureSourcePlatform = provider,
        captureSourceConversation = result.optString("canonical_url"), captureConfirm = true, busy = false,
        status = "$provider link read. Review the conversation preview, then approve it to sync.")
      return@launchWork
    }
    val payload = JSONObject().put("consent", true).put("workspace_id", ui.selectedWorkspaceId)
       .put("source_platform", ui.captureSourcePlatform).put("content", ui.captureText.trim())
      .put("metadata", JSONObject().put("capture_method", if (ui.captureSourceConversation.isNotBlank()) "public_shared_link" else "android_share_or_paste").put("client_version", "1.0.0").put("device_id", deviceId).put("capture_id", UUID.randomUUID().toString()))
    if (ui.captureSourceConversation.isNotBlank()) payload.put("source_conversation", ui.captureSourceConversation)
    vault.enqueueCapture(payload)
    val constraints = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()
    val work = OneTimeWorkRequestBuilder<CaptureSyncWorker>().setConstraints(constraints).build()
    WorkManager.getInstance(this).enqueueUniqueWork("continuum-capture-sync", ExistingWorkPolicy.APPEND_OR_REPLACE, work)
    window.decorView.performHapticFeedback(HapticFeedbackConstants.CONFIRM)
    ui = ui.copy(captureText = "", captureSourcePlatform = "other", captureSourceConversation = "", captureConfirm = false, busy = false,
      status = "Approved and encrypted on this device. It will sync when a network is available.")
  }

  private fun createDecision(title: String, detail: String) = launchWork {
    withContext(Dispatchers.IO) {
      api.authorized("POST", "/api/workspaces/${ui.selectedWorkspaceId}/decisions",
        JSONObject().put("title", title).put("description", detail).put("category", "general")
          .put("source_platform", "user").put("reason", "Created by the user in the Continuum Android app."), accessToken!!)
    }
    ui = ui.copy(newItemSheet = false, status = "Decision saved as a proposed item.", busy = false)
    refreshWorkspace()
  }

  private fun signOut() {
    WorkManager.getInstance(this).cancelUniqueWork("continuum-capture-sync")
    vault.clear()
    accessToken = null
    refreshToken = null
    ui = ui.copy(stage = EntryStage.AUTH, authMode = "signin", password = "", workspaces = emptyList(),
      selectedWorkspaceId = "", state = JSONObject(), destination = Destination.HOME, status = "Signed out.")
  }
}

private class ContinuumApi {
  private val base = "https://continuum-core.onrender.com"
  private val supabase = "https://zvpnedbwvgdscoxnsqtu.supabase.co"
  private val publishableKey = "sb_publishable_IfnXzc5hURlYkBqoQSYJyg_xvFiBbme"

  fun post(path: String, body: JSONObject): JSONObject = request("POST", "$base$path", body, null)
  fun recover(email: String): JSONObject = post("/api/auth/recover", JSONObject().put("email", email))
  fun authorized(method: String, path: String, body: JSONObject? = null, token: String): JSONObject =
    request(method, "$base$path", body, token)
  fun refresh(token: String): JSONObject = request("POST", "$supabase/auth/v1/token?grant_type=refresh_token",
    JSONObject().put("refresh_token", token), null, true)

  private fun request(method: String, url: String, body: JSONObject?, token: String?, auth: Boolean = false): JSONObject {
    val connection = (URL(url).openConnection() as HttpURLConnection).apply {
      requestMethod = method
      connectTimeout = 15000
      readTimeout = 30000
      setRequestProperty("Accept", "application/json")
      if (auth) setRequestProperty("apikey", publishableKey)
      if (token != null) setRequestProperty("Authorization", "Bearer $token")
      if (body != null) {
        doOutput = true
        setRequestProperty("Content-Type", "application/json")
        outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
      }
    }
    val code = connection.responseCode
    val stream = if (code in 200..299) connection.inputStream else connection.errorStream
    val raw = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
    connection.disconnect()
    val json = if (raw.isBlank()) JSONObject() else JSONObject(raw)
    if (code !in 200..299) throw IllegalStateException(json.optString("message", json.optString("error", "Request failed ($code)")))
    return json
  }
}


@Composable
private fun ContinuumBrandLockup(modifier: Modifier = Modifier) {
  Row(modifier, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
    ContinuumMark()
    Text("Continuum", style = MaterialTheme.typography.titleLarge.copy(fontFamily = FlowTypography.family, fontWeight = FontWeight.Bold, letterSpacing = (-0.45).sp))
  }
}

@Composable
private fun ContinuumMark() {
  Box(
    Modifier.size(40.dp).clip(RoundedCornerShape(12.dp))
      .background(Brush.linearGradient(listOf(FlowColors.blue, FlowColors.teal))),
    contentAlignment = Alignment.Center
  ) {
    Canvas(Modifier.size(27.dp)) {
      drawArc(Color.White, 48f, 264f, false, style = Stroke(width = 3.dp.toPx(), cap = StrokeCap.Round))
      drawLine(Color.White, androidx.compose.ui.geometry.Offset(size.width * .69f, size.height * .23f), androidx.compose.ui.geometry.Offset(size.width * .48f, size.height * .23f), strokeWidth = 3.dp.toPx(), cap = StrokeCap.Round)
      drawLine(Color.White, androidx.compose.ui.geometry.Offset(size.width * .69f, size.height * .23f), androidx.compose.ui.geometry.Offset(size.width * .69f, size.height * .44f), strokeWidth = 3.dp.toPx(), cap = StrokeCap.Round)
      drawCircle(FlowColors.teal, radius = 2.2.dp.toPx(), center = androidx.compose.ui.geometry.Offset(size.width * .72f, size.height * .76f))
    }
  }
}

@Composable
private fun ContinuumTheme(dark: Boolean, content: @Composable () -> Unit) {
  val typography = Typography(
    displaySmall = MaterialTheme.typography.displaySmall.copy(fontFamily = FlowTypography.family, fontSize = FlowTypography.displaySize, lineHeight = FlowTypography.displayLineHeight, fontWeight = FontWeight.Bold, letterSpacing = (-0.7).sp),
    headlineMedium = MaterialTheme.typography.headlineMedium.copy(fontFamily = FlowTypography.family, fontSize = FlowTypography.pageTitleSize, lineHeight = FlowTypography.pageTitleLineHeight, fontWeight = FontWeight.Bold, letterSpacing = (-0.45).sp),
    titleLarge = MaterialTheme.typography.titleLarge.copy(fontFamily = FlowTypography.family, fontSize = FlowTypography.sectionSize, lineHeight = FlowTypography.sectionLineHeight, fontWeight = FontWeight.Bold),
    titleMedium = MaterialTheme.typography.titleMedium.copy(fontFamily = FlowTypography.family, fontSize = FlowTypography.cardTitleSize, fontWeight = FontWeight.SemiBold),
    bodyLarge = MaterialTheme.typography.bodyLarge.copy(fontFamily = FlowTypography.family, fontSize = FlowTypography.bodySize, lineHeight = FlowTypography.bodyLineHeight),
    bodyMedium = MaterialTheme.typography.bodyMedium.copy(fontFamily = FlowTypography.family, fontSize = FlowTypography.supportingSize, lineHeight = FlowTypography.supportingLineHeight),
    labelSmall = MaterialTheme.typography.labelSmall.copy(fontFamily = FlowTypography.family, fontSize = FlowTypography.labelSize, letterSpacing = 0.35.sp, fontWeight = FontWeight.Medium)
  )
  MaterialTheme(colorScheme = if (dark) DarkScheme else LightScheme, typography = typography, shapes = Shapes(small = RoundedCornerShape(12.dp), medium = RoundedCornerShape(18.dp), large = RoundedCornerShape(26.dp)), content = content)
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ContinuumRoot(
  state: UiState, onState: (UiState) -> Unit,
  onSignIn: suspend () -> Unit, onSignUp: suspend () -> Unit, onRecoverPassword: suspend () -> Unit, onCreateWorkspace: suspend () -> Unit,
  onRefresh: () -> Unit, onLoadCandidates: () -> Unit, onLoadConnections: () -> Unit,
  onConnectProvider: (String) -> Unit, onLoadSourceCatalog: (String) -> Unit, onApproveSource: (SourceChoice) -> Unit,
  onToggleSource: (String, Boolean) -> Unit, onRemoveSource: (String) -> Unit, onInstallGithubApp: () -> Unit, onResolveDrift: (String, String) -> Unit, onAcceptCandidate: (RecordItem) -> Unit,
  onDismissCandidate: (RecordItem) -> Unit, onGeneratePack: () -> Unit, onCopyPack: () -> Unit,
  onApproveCapture: () -> Unit, onCreateDecision: (String, String) -> Unit, onSignOut: () -> Unit,
  onToggleTheme: () -> Unit
) {
  val context = LocalContext.current
  val haptics = LocalHapticFeedback.current
  var showCapture by remember { mutableStateOf(false) }
  var newTitle by remember { mutableStateOf("") }
  var newDetail by remember { mutableStateOf("") }
  var reviewItem by remember { mutableStateOf<RecordItem?>(null) }
  var rejectItem by remember { mutableStateOf<RecordItem?>(null) }

  if (rejectItem != null) {
    val candidate = rejectItem!!
    AlertDialog(
      onDismissRequest = { rejectItem = null },
      title = { Text("Reject this suggestion?") },
      text = { Text("This removes the suggestion from the pending review queue. It will not become a confirmed project decision.") },
      confirmButton = { TextButton(onClick = { onDismissCandidate(candidate); rejectItem = null; reviewItem = null }) { Text("Reject suggestion") } },
      dismissButton = { TextButton(onClick = { rejectItem = null }) { Text("Go back") } }
    )
  }

  if (state.captureConfirm) AlertDialog(
    onDismissRequest = { onState(state.copy(captureConfirm = false)) },
    title = { Text("Review shared content") },
    text = {
      Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        if (isHttpLinkOnly(state.captureText)) {
          StatusPill("LINK ONLY", Semantic.Pending)
          Text("Continuum will try to read this public ChatGPT, Claude or Gemini share page. Private, expired or unsupported links cannot be accessed. Review the returned conversation before approving import.", style = MaterialTheme.typography.bodyMedium)
          if (state.status.isNotBlank()) StatusMessage(state.status)
        } else {
          Text("Review the content below. Only this text will be sent to Continuum for extraction; nothing is uploaded until you approve.", style = MaterialTheme.typography.bodyMedium)
          Surface(color = MaterialTheme.colorScheme.surfaceVariant, shape = RoundedCornerShape(12.dp)) {
            Text(state.captureText.take(900), Modifier.fillMaxWidth().padding(12.dp), style = MaterialTheme.typography.bodySmall, maxLines = 8, overflow = TextOverflow.Ellipsis)
          }
          Text("The configured extraction provider processes the approved text. Continuum stores structured results and a content hash, not the raw excerpt. Do not submit passwords or secrets.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
      }
    },
    confirmButton = {
      TextButton(onClick = onApproveCapture, enabled = !state.busy) { Text(if (state.busy) "Reading link…" else if (isHttpLinkOnly(state.captureText)) "Read public link" else "Approve and sync") }
    },
    dismissButton = { TextButton(onClick = { onState(state.copy(captureConfirm = false, captureText = "", captureSourcePlatform = "other", captureSourceConversation = "")) }) { Text("Cancel") } }
  )

  if (state.workspaceSheet) ModalBottomSheet(onDismissRequest = { onState(state.copy(workspaceSheet = false)) }, shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp), containerColor = MaterialTheme.colorScheme.surface) {
    Column(Modifier.fillMaxWidth().padding(horizontal = 24.dp).padding(bottom = 30.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
      Eyebrow("YOUR WORKSPACES")
      Text("Switch workspace", style = MaterialTheme.typography.headlineMedium)
      state.workspaces.forEach { workspace ->
        ListItem(
          headlineContent = { Text(workspace.name, fontWeight = FontWeight.SemiBold) },
          supportingContent = { Text(if (workspace.id == state.selectedWorkspaceId) "Current workspace" else "Open workspace") },
          leadingContent = { Icon(Icons.Outlined.AccountTree, null, tint = MaterialTheme.colorScheme.primary) },
          trailingContent = { if (workspace.id == state.selectedWorkspaceId) Icon(Icons.Outlined.CheckCircle, null, tint = MaterialTheme.colorScheme.secondary) },
          modifier = Modifier.clip(RoundedCornerShape(FlowDimensions.radiusMedium)).clickable {
            onState(state.copy(workspaceSheet = false, selectedWorkspaceId = workspace.id, selectedWorkspaceName = workspace.name))
            onRefresh()
          }
        )
      }
    }
  }

  if (state.newItemSheet) ModalBottomSheet(onDismissRequest = { onState(state.copy(newItemSheet = false)) }, shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp), containerColor = MaterialTheme.colorScheme.surface) {
    Column(Modifier.fillMaxWidth().imePadding().padding(24.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
      Eyebrow("ADD TO PROJECT MEMORY")
      Text("Propose a decision", style = MaterialTheme.typography.headlineMedium)
      OutlinedTextField(newTitle, { newTitle = it }, label = { Text("Decision title") }, singleLine = true, modifier = Modifier.fillMaxWidth())
      OutlinedTextField(newDetail, { newDetail = it }, label = { Text("Context (optional)") }, modifier = Modifier.fillMaxWidth(), minLines = 3)
      Text("New items are proposed first. They do not become confirmed without an explicit confirmation flow.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
      Button(onClick = { onCreateDecision(newTitle.trim(), newDetail); newTitle = ""; newDetail = "" }, enabled = !state.busy && newTitle.isNotBlank(), modifier = Modifier.fillMaxWidth()) { if (state.busy) CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp) else Text("Save as proposed") }
      TextButton(onClick = { newTitle = ""; newDetail = ""; onState(state.copy(newItemSheet = false)) }, enabled = !state.busy, modifier = Modifier.fillMaxWidth()) { Text("Cancel") }
      Spacer(Modifier.height(12.dp))
    }
  }

  if (reviewItem != null) ModalBottomSheet(onDismissRequest = { reviewItem = null }, shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp), containerColor = MaterialTheme.colorScheme.surface) {
    val item = reviewItem!!
    Column(Modifier.fillMaxWidth().padding(24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
      StatusPill("PENDING REVIEW", Semantic.Pending)
      Text(item.title, style = MaterialTheme.typography.headlineMedium)
      Text(item.detail.ifBlank { "No additional description was provided." }, style = MaterialTheme.typography.bodyLarge)
      Text("This action creates a proposed decision. It does not lock or confirm the rule.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
      if (item.status == "reject") {
        OutlinedButton(onClick = { rejectItem = item }, modifier = Modifier.fillMaxWidth()) { Text("Reject suggestion") }
      } else {
        Button(onClick = { onAcceptCandidate(item); reviewItem = null }, modifier = Modifier.fillMaxWidth()) { Text("Accept as proposed decision") }
        OutlinedButton(onClick = { rejectItem = item }, modifier = Modifier.fillMaxWidth()) { Text("Reject suggestion") }
      }
      Spacer(Modifier.height(12.dp))
    }
  }

  Scaffold(
    containerColor = MaterialTheme.colorScheme.background,
    contentWindowInsets = WindowInsets.safeDrawing,
    bottomBar = {
      if (state.stage == EntryStage.APP) NavigationBar(containerColor = MaterialTheme.colorScheme.surface, tonalElevation = 2.dp, windowInsets = WindowInsets.navigationBars) {
        Destination.entries.forEach { destination ->
          val selected = state.destination == destination
          NavigationBarItem(
            selected = selected,
            onClick = { haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove); onState(state.copy(destination = destination)) },
            icon = {
              Box {
                Icon(when(destination) {
                  Destination.HOME -> Icons.Outlined.Home
                  Destination.MEMORY -> Icons.Outlined.AccountTree
                  Destination.REVIEW -> Icons.Outlined.FactCheck
                  Destination.CONNECT -> Icons.Outlined.Devices
                }, contentDescription = destination.label)
                val reviewCount = (state.state.optJSONArray("drift_alerts")?.length() ?: 0) + state.candidates.size
                if (destination == Destination.REVIEW && reviewCount > 0) {
                  Badge(Modifier.align(Alignment.TopEnd)) { Text(reviewCount.toString()) }
                }
              }
            },
            label = { Text(destination.label) },
            alwaysShowLabel = true,
            colors = NavigationBarItemDefaults.colors(indicatorColor = MaterialTheme.colorScheme.primaryContainer, selectedIconColor = MaterialTheme.colorScheme.primary, selectedTextColor = MaterialTheme.colorScheme.primary)
          )
        }
      }
    }
  ) { padding ->
    AnimatedContent(
      targetState = state.stage,
      label = "entry-stage",
      modifier = Modifier.fillMaxSize().padding(padding),
      transitionSpec = {
        (fadeIn(tween(420)) + slideInVertically(tween(520)) { it / 18 }) togetherWith
          (fadeOut(tween(180)) + slideOutVertically(tween(180)) { -it / 24 })
      }
    ) { stage ->
      when (stage) {
        EntryStage.ONBOARDING -> OnboardingScreen(state, onState)
        EntryStage.AUTH -> AuthScreen(state, onState, onSignIn, onSignUp, onRecoverPassword)
        EntryStage.WORKSPACE -> WorkspaceSetupScreen(state, onState, onCreateWorkspace)
        EntryStage.RESTORING -> SessionRestoreScreen()
        EntryStage.APP -> MainWorkspaceScreen(
          state, onState, onRefresh, onLoadCandidates, onLoadConnections,
          onConnectProvider, onLoadSourceCatalog, onApproveSource, onToggleSource, onRemoveSource, onInstallGithubApp, onResolveDrift,
          onGeneratePack, onCopyPack, onApproveCapture, onToggleTheme, onSignOut,
          onOpenWorkspace = { onState(state.copy(workspaceSheet = true)) },
          onOpenNewItem = { onState(state.copy(newItemSheet = true)) },
          onReview = { reviewItem = it }
        )
      }
    }
  }
}

@Composable
private fun SessionRestoreScreen() {
  Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background), contentAlignment = Alignment.Center) {
    Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(14.dp)) {
      ContinuumBrandLockup()
      CircularProgressIndicator(color = MaterialTheme.colorScheme.primary, modifier = Modifier.size(28.dp), strokeWidth = 2.dp)
      Text("Continuing your workspace…", style = MaterialTheme.typography.titleMedium)
      Text("Restoring your secure session.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
  }
}

@Composable
private fun OnboardingScreen(state: UiState, onState: (UiState) -> Unit) {
  val context = LocalContext.current
  val scope = rememberCoroutineScope()
  val pagerState = rememberPagerState(initialPage = state.onboardingPage, pageCount = { 3 })
  LaunchedEffect(state.onboardingPage) { if (pagerState.currentPage != state.onboardingPage) pagerState.animateScrollToPage(state.onboardingPage) }
  LaunchedEffect(pagerState.currentPage) { if (pagerState.currentPage != state.onboardingPage) onState(state.copy(onboardingPage = pagerState.currentPage)) }
  val pages = listOf(
    "Your work should remember where you left off." to "Continuum keeps project decisions, constraints and next steps together, so moving between AI assistants does not mean starting over.",
    "Your context stays under your control." to "Nothing is silently collected from other apps. You choose what to share, review what Continuum extracts, and approve changes before they become part of project memory.",
    "Choose where you want to continue." to "Select the AI assistants you use. These are handoff preferences only; they do not connect your accounts."
  )
  Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).imePadding().padding(horizontal = 24.dp).padding(top = 34.dp, bottom = 28.dp), verticalArrangement = Arrangement.spacedBy(20.dp)) {
    Row(verticalAlignment = Alignment.CenterVertically) {
      ContinuumBrandLockup(Modifier.weight(1f))
      Text("PRIVATE BY DESIGN", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.secondary)
    }
    Row(verticalAlignment = Alignment.CenterVertically) {
      Row(Modifier.weight(1f), horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
        repeat(3) { index -> Box(Modifier.padding(horizontal = 3.dp).size(if (index == state.onboardingPage) 18.dp else 6.dp, 6.dp).clip(CircleShape).background(if (index == state.onboardingPage) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant)) }
      }
      if (state.onboardingPage < 2) TextButton(onClick = { onState(state.copy(onboardingPage = 2)) }, contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp)) { Text("Skip") }
    }
    HorizontalPager(state = pagerState, modifier = Modifier.fillMaxWidth().heightIn(min = 380.dp, max = 500.dp)) { page ->
      Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Eyebrow("CONTINUITY  ·  0${page + 1} / 03")
        Text(pages[page].first, style = MaterialTheme.typography.displaySmall)
        Text(pages[page].second, style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
        FlowCard {
          when (page) {
            0 -> {
              Eyebrow("ONE CONTINUOUS WORKSPACE")
              Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                listOf("ChatGPT", "Claude", "Gemini").forEachIndexed { index, name ->
                  Surface(color = MaterialTheme.colorScheme.primaryContainer, shape = RoundedCornerShape(12.dp)) { Text(name, Modifier.padding(horizontal = 9.dp, vertical = 10.dp), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary) }
                  if (index < 2) Icon(Icons.AutoMirrored.Outlined.Send, null, tint = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.size(13.dp))
                }
              }
              Text("Decisions · Constraints · Open questions", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            1 -> {
              Eyebrow("SHARE WHEN YOU’RE READY")
              Text("Your AI conversations, connected.", style = MaterialTheme.typography.titleMedium)
              Text("When you want to save a conversation, tap Share in that AI app and choose Continuum. We’ll extract the important decisions, project details and context, then let you review before syncing.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
              HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
              Row(verticalAlignment = Alignment.CenterVertically) { Icon(Icons.Outlined.CheckCircle, null, tint = MaterialTheme.colorScheme.primary); Spacer(Modifier.width(10.dp)); Text("You choose what gets shared and saved", style = MaterialTheme.typography.titleMedium) }
              HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
              Row(verticalAlignment = Alignment.CenterVertically) { Icon(Icons.Outlined.Shield, null, tint = MaterialTheme.colorScheme.primary); Spacer(Modifier.width(10.dp)); Text("No silent reading or app monitoring", style = MaterialTheme.typography.titleMedium) }
            }
            else -> { Eyebrow("HANDOFF DESTINATIONS"); Text("Choose the assistants you use.", style = MaterialTheme.typography.titleMedium); Text("Preferences only. No AI account is connected.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant) }
          }
        }
      }
    }
    if (state.onboardingPage == 2) {
      listOf("ChatGPT", "Claude", "Gemini", "Other assistants").forEach { target ->
        val selected = target in state.aiTargets
        Surface(
          shape = RoundedCornerShape(16.dp),
          color = if (selected) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surface,
          border = BorderStroke(1.dp, if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant),
          modifier = Modifier.fillMaxWidth().clickable {
            val next = if (selected) state.aiTargets - target else state.aiTargets + target
            onState(state.copy(aiTargets = next))
          }
        ) {
          Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(target, Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
            Text(if (selected) "✓ Selected" else "+ Add", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary)
          }
        }
      }
    }
    Spacer(Modifier.weight(1f))
    Button(onClick = {
      if (state.onboardingPage < 2) onState(state.copy(onboardingPage = state.onboardingPage + 1))
      else {
        context.getSharedPreferences("continuum", Context.MODE_PRIVATE).edit().putStringSet("selected_ai_tools", state.aiTargets).apply()
        scope.launch { context.continuumDataStore.edit { it[ONBOARDING_COMPLETE] = true } }
        onState(state.copy(stage = EntryStage.AUTH, authMode = "signup"))
      }
    }, modifier = Modifier.fillMaxWidth().height(54.dp)) { Text(if (state.onboardingPage == 2) "Continue to account" else "Continue") }
    if (state.onboardingPage == 2) TextButton(onClick = { scope.launch { context.continuumDataStore.edit { it[ONBOARDING_COMPLETE] = true } }; onState(state.copy(stage = EntryStage.AUTH, authMode = "signin")) }, modifier = Modifier.fillMaxWidth()) { Text("I already have an account · Sign in") }
  }
}

@Composable
private fun AuthScreen(state: UiState, onState: (UiState) -> Unit, onSignIn: suspend () -> Unit, onSignUp: suspend () -> Unit, onRecoverPassword: suspend () -> Unit) {
  val scope = rememberCoroutineScope()
  var passwordVisible by remember { mutableStateOf(false) }
  Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).imePadding().padding(horizontal = 24.dp, vertical = 28.dp), verticalArrangement = Arrangement.spacedBy(18.dp)) {
    ContinuumBrandLockup()
    Column(verticalArrangement = Arrangement.spacedBy(7.dp)) {
      Eyebrow("YOUR PROJECT MEMORY")
      AnimatedContent(targetState = state.authMode, label = "auth-mode") { mode ->
        Text(if (mode == "signup") "Create your account." else "Welcome back.", style = MaterialTheme.typography.displaySmall)
      }
      Text("One place for the context that should travel with your work.", style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
    FlowCard {
      Row(verticalAlignment = Alignment.CenterVertically) {
        Text(if (state.authMode == "signup") "Create account" else "Sign in", Modifier.weight(1f), style = MaterialTheme.typography.titleLarge)
        StatusPill("PRIVATE BY DESIGN", Semantic.Confirmed)
      }
      if (state.authMode == "signup") OutlinedTextField(state.fullName, { onState(state.copy(fullName = it)) }, label = { Text("Full name (optional)") }, singleLine = true, leadingIcon = { Icon(Icons.Outlined.PersonOutline, null) }, keyboardOptions = KeyboardOptions(imeAction = ImeAction.Next), modifier = Modifier.fillMaxWidth())
      OutlinedTextField(state.email, { onState(state.copy(email = it)) }, label = { Text("Email address") }, singleLine = true, leadingIcon = { Icon(Icons.Outlined.MailOutline, null) }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, imeAction = ImeAction.Next), modifier = Modifier.fillMaxWidth())
      OutlinedTextField(state.password, { onState(state.copy(password = it)) }, label = { Text("Password") }, singleLine = true, leadingIcon = { Icon(Icons.Outlined.Lock, null) }, trailingIcon = { IconButton(onClick = { passwordVisible = !passwordVisible }) { Icon(if (passwordVisible) Icons.Outlined.VisibilityOff else Icons.Outlined.Visibility, if (passwordVisible) "Hide password" else "Show password") } }, visualTransformation = if (passwordVisible) androidx.compose.ui.text.input.VisualTransformation.None else PasswordVisualTransformation(), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Done), modifier = Modifier.fillMaxWidth())
      if (state.authMode == "signin") Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
        TextButton(onClick = { scope.launch { onRecoverPassword() } }, enabled = !state.busy && state.email.contains("@")) { Text("Forgot password?") }
      }
      Button(onClick = { scope.launch { if (state.authMode == "signup") onSignUp() else onSignIn() } }, enabled = !state.busy && state.email.contains("@") && state.password.length >= 8, modifier = Modifier.fillMaxWidth().height(54.dp)) {
        if (state.busy) CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp) else Text(if (state.authMode == "signup") "Create account" else "Sign in")
      }
      TextButton(onClick = { onState(state.copy(authMode = if (state.authMode == "signup") "signin" else "signup", status = "")) }, modifier = Modifier.fillMaxWidth()) {
        Text(if (state.authMode == "signup") "Already have an account? Sign in" else "New to Continuum? Create an account")
      }
      if (state.status.isNotBlank()) StatusMessage(state.status)
    }
    Text("Your AI destination choices are handoff preferences only. Continuum does not connect to or sign in to those services.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
  }
}
@Composable
private fun WorkspaceSetupScreen(state: UiState, onState: (UiState) -> Unit, onCreateWorkspace: suspend () -> Unit) {
  val scope = rememberCoroutineScope()
  Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).imePadding().padding(horizontal = 24.dp, vertical = 28.dp), verticalArrangement = Arrangement.spacedBy(18.dp)) {
    ContinuumBrandLockup()
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
      Eyebrow("FIRST WORKSPACE")
      Text("Give your project a home.", style = MaterialTheme.typography.displaySmall)
      Text("This is where confirmed decisions, constraints, rejected options and open questions will live.", style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
    FlowCard {
      Eyebrow("WORKSPACE SETUP")
      Text("Start with the essentials.", style = MaterialTheme.typography.titleLarge)
      OutlinedTextField(state.workspaceName, { onState(state.copy(workspaceName = it)) }, label = { Text("Workspace name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
      OutlinedTextField(state.workspaceDescription, { onState(state.copy(workspaceDescription = it)) }, label = { Text("What is this project about? (optional)") }, minLines = 3, modifier = Modifier.fillMaxWidth())
      Text("You can add more structure and invite context later. Nothing is imported automatically.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
      Button(onClick = { scope.launch { onCreateWorkspace() } }, enabled = !state.busy && state.workspaceName.isNotBlank(), modifier = Modifier.fillMaxWidth().height(54.dp)) {
        if (state.busy) CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp) else Text("Create workspace")
      }
      if (state.status.isNotBlank()) StatusMessage(state.status)
    }
  }
}
@OptIn(ExperimentalMaterial3Api::class, ExperimentalMaterialApi::class)
@Composable
private fun MainWorkspaceScreen(
  state: UiState, onState: (UiState) -> Unit, onRefresh: () -> Unit, onLoadCandidates: () -> Unit, onLoadConnections: () -> Unit,
  onConnectProvider: (String) -> Unit, onLoadSourceCatalog: (String) -> Unit, onApproveSource: (SourceChoice) -> Unit,
  onToggleSource: (String, Boolean) -> Unit, onRemoveSource: (String) -> Unit, onInstallGithubApp: () -> Unit, onResolveDrift: (String, String) -> Unit,
  onGeneratePack: () -> Unit, onCopyPack: () -> Unit, onApproveCapture: () -> Unit,
  onToggleTheme: () -> Unit, onSignOut: () -> Unit, onOpenWorkspace: () -> Unit,
  onOpenNewItem: () -> Unit, onReview: (RecordItem) -> Unit
) {
  var menuExpanded by remember { mutableStateOf(false) }
  var accountDialog by remember { mutableStateOf(false) }
  var settingsDialog by remember { mutableStateOf(false) }
  LaunchedEffect(state.destination, state.selectedWorkspaceId) {
    when (state.destination) {
      Destination.CONNECT, Destination.MEMORY -> if (state.selectedWorkspaceId.isNotBlank()) onLoadConnections()
      Destination.REVIEW -> onLoadCandidates()
      else -> Unit
    }
  }
  BoxWithConstraints(Modifier.fillMaxSize()) {
    val compactHeight = maxHeight < 720.dp
    CompositionLocalProvider(LocalCompactHeight provides compactHeight) {
    Column(Modifier.fillMaxSize().imePadding()) {
    TopAppBar(
      title = {
        Column(Modifier.clickable(onClick = onOpenWorkspace)) {
          Row(verticalAlignment = Alignment.CenterVertically) {
            Text(state.selectedWorkspaceName.ifBlank { "Your workspace" }, style = MaterialTheme.typography.titleMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Spacer(Modifier.width(4.dp))
            Text("▾", color = MaterialTheme.colorScheme.primary)
          }
          val workspace = state.state.optJSONObject("workspace")
          val version = workspace?.optInt("state_version", 0) ?: 0
          val updatedAt = workspace?.optString("updated_at").orEmpty()
          val syncLabel = if (state.busy) "Syncing…" else if (updatedAt.isNotBlank()) "Synced ${humanTime(updatedAt)}" else "Synced"
          Row(verticalAlignment = Alignment.CenterVertically) { Box(Modifier.size(6.dp).clip(CircleShape).background(if (state.busy) MaterialTheme.colorScheme.tertiary else MaterialTheme.colorScheme.secondary)); Spacer(Modifier.width(5.dp)); Text("State v$version · $syncLabel", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
        }
      },
      actions = {
        val initials = state.fullName.trim().split(Regex("\\s+")).filter { it.isNotBlank() }.mapNotNull { it.firstOrNull()?.uppercaseChar() }.take(2).joinToString("")
          .ifBlank { state.email.substringBefore("@").take(2).uppercase().ifBlank { "U" } }
        Box {
          Surface(
            modifier = Modifier.padding(end = 8.dp).size(40.dp).clip(CircleShape).clickable { menuExpanded = true },
            shape = CircleShape, color = MaterialTheme.colorScheme.primaryContainer,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
          ) { Box(contentAlignment = Alignment.Center) { Text(initials, style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onPrimaryContainer, fontWeight = FontWeight.Bold) } }
          DropdownMenu(expanded = menuExpanded, onDismissRequest = { menuExpanded = false }) {
            DropdownMenuItem(text = { Text("Account") }, onClick = { menuExpanded = false; accountDialog = true })
            DropdownMenuItem(text = { Text("Appearance") }, onClick = { menuExpanded = false; onToggleTheme() })
            DropdownMenuItem(text = { Text("Settings") }, onClick = { menuExpanded = false; settingsDialog = true })
            HorizontalDivider()
            DropdownMenuItem(text = { Text("Switch workspace") }, onClick = { menuExpanded = false; onOpenWorkspace() })
            DropdownMenuItem(text = { Text("Sign out") }, onClick = { menuExpanded = false; onSignOut() })
          }
        }
      },
      modifier = Modifier.height(if (compactHeight) 56.dp else 64.dp),
      colors = TopAppBarDefaults.topAppBarColors(containerColor = MaterialTheme.colorScheme.background)
    )
    val refreshState = rememberPullRefreshState(
      refreshing = state.busy,
      onRefresh = {
        onRefresh()
        if (state.destination == Destination.REVIEW) onLoadCandidates()
        if (state.destination == Destination.CONNECT || state.destination == Destination.MEMORY) onLoadConnections()
      }
    )
    Box(Modifier.weight(1f).fillMaxWidth().pullRefresh(refreshState)) {
      Box(Modifier.fillMaxSize(), contentAlignment = Alignment.TopCenter) {
        AnimatedContent(targetState = state.destination, label = "main-destination",
          modifier = Modifier.fillMaxWidth().widthIn(max = 760.dp).fillMaxHeight()) { destination ->
          when (destination) {
            Destination.HOME -> HomeScreen(state, onState, onRefresh, onLoadCandidates, onGeneratePack, onCopyPack, onApproveCapture)
            Destination.MEMORY -> MemoryScreen(state, onState, onOpenNewItem)
            Destination.REVIEW -> ReviewScreen(state, onReview, onLoadCandidates, onResolveDrift)
            Destination.CONNECT -> ConnectionsScreen(state, onSignOut, onLoadConnections, onConnectProvider, onLoadSourceCatalog, onApproveSource, onToggleSource, onRemoveSource, onInstallGithubApp)
          }
        }
      }
      PullRefreshIndicator(state.busy, refreshState, Modifier.align(Alignment.TopCenter))
    }
    }
  }
  }
  if (accountDialog) AlertDialog(
    onDismissRequest = { accountDialog = false },
    title = { Text("Your account") },
    text = { Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
      Text(state.fullName.ifBlank { "Continuum account" }, style = MaterialTheme.typography.titleMedium)
      Text(state.email.ifBlank { "Account email is unavailable." }, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
    } },
    confirmButton = { TextButton(onClick = { accountDialog = false }) { Text("Close") } }
  )
  if (settingsDialog) AlertDialog(
    onDismissRequest = { settingsDialog = false },
    title = { Text("Settings") },
    text = { Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
      Text("Appearance", style = MaterialTheme.typography.titleSmall)
      Text(if (state.dark) "Dark theme is active." else "Light theme is active.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
      OutlinedButton(onClick = onToggleTheme, modifier = Modifier.fillMaxWidth()) { Text("Switch theme") }
      HorizontalDivider()
      Text("Privacy & capture", style = MaterialTheme.typography.titleSmall)
      Text("Continuum only processes content you explicitly share or approve. It does not monitor other apps.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    } },
    confirmButton = { TextButton(onClick = { settingsDialog = false }) { Text("Done") } }
  )
}

@Composable
private fun HomeScreen(
  state: UiState, onState: (UiState) -> Unit, onRefresh: () -> Unit, onLoadCandidates: () -> Unit,
  onGeneratePack: () -> Unit, onCopyPack: () -> Unit, onApproveCapture: () -> Unit
) {
  val context = LocalContext.current
  val decisions = state.state.optJSONArray("decisions")?.length() ?: 0
  val constraints = state.state.optJSONArray("constraints")?.length() ?: 0
  val questions = state.state.optJSONArray("open_questions")?.length() ?: 0
  val alerts = state.state.optJSONArray("drift_alerts")?.length() ?: 0
  val pending = state.candidates.size
  val compact = LocalCompactHeight.current
  LazyColumn(contentPadding = PaddingValues(horizontal = 20.dp, vertical = if (compact) 8.dp else 12.dp), verticalArrangement = Arrangement.spacedBy(if (compact) 9.dp else 14.dp)) {
    item {
      FlowPageHeader("PROJECT CONTINUITY  ·  STATE V${state.state.optJSONObject("workspace")?.optInt("state_version", 0) ?: 0}", "Keep the thread.", "A clear view of what is known, what needs attention, and what comes next.", "Workspace overview")
    }
    item {
      Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
        CompactMetricCard("DECISIONS", decisions.toString(), Semantic.Confirmed, Modifier.weight(1f)) {
          onState(state.copy(destination = Destination.MEMORY, memoryTab = 1))
        }
        CompactMetricCard("CONSTRAINTS", constraints.toString(), Semantic.Constraint, Modifier.weight(1f)) {
          onState(state.copy(destination = Destination.MEMORY, memoryTab = 2))
        }
        CompactMetricCard("OPEN QUESTIONS", questions.toString(), Semantic.Neutral, Modifier.weight(1f)) {
          onState(state.copy(destination = Destination.MEMORY, memoryTab = 4))
        }
      }
    }
    item {
      FlowCard {
        Row(verticalAlignment = Alignment.CenterVertically) {
          Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(5.dp)) {
            Eyebrow("CONTEXT HANDOFF")
            Text("Continue in another AI", style = MaterialTheme.typography.titleLarge)
            Text("Compile confirmed decisions & constraints for your next prompt.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
          }
          Icon(Icons.AutoMirrored.Outlined.Send, null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(26.dp))
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
          Button(
            onClick = { if (state.handoffPreview.isBlank()) { onState(state.copy(taskText = "Continue the current project using its confirmed context.")); onGeneratePack() } else onCopyPack() },
            enabled = !state.busy,
            modifier = Modifier.weight(1f),
            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF2563EB), contentColor = Color.White)
          ) { Icon(Icons.Outlined.ContentCopy, null); Spacer(Modifier.width(6.dp)); Text(if (state.handoffPreview.isBlank()) "Prepare Context Pack" else "Copy Context Pack") }
          OutlinedButton(onClick = {
            if (state.handoffPreview.isNotBlank()) {
              val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, state.handoffPreview)
              context.startActivity(Intent.createChooser(send, "Share context pack"))
            }
          }, enabled = state.handoffPreview.isNotBlank()) { Text("Share") }
        }
      }
    }
    item {
      if (alerts > 0 || pending > 0) FlowCard {
        Row(verticalAlignment = Alignment.CenterVertically) {
          Column(Modifier.weight(1f)) {
            Eyebrow("NEEDS YOUR ATTENTION")
            Text(if (alerts > 0) "$alerts possible conflicts" else "$pending suggestions to review", style = MaterialTheme.typography.titleLarge)
          }
          if (alerts > 0) StatusPill("CHECK", Semantic.Drift)
        }
        Text("Review suggestions before they become part of confirmed project memory.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        OutlinedButton(onClick = { onState(state.copy(destination = Destination.REVIEW)) }, modifier = Modifier.fillMaxWidth()) { Icon(Icons.Outlined.FactCheck, null); Spacer(Modifier.width(8.dp)); Text("Review project state") }
      } else {
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(MaterialTheme.colorScheme.surfaceVariant).padding(14.dp)) {
          Icon(Icons.Outlined.CheckCircle, null, tint = MaterialTheme.colorScheme.secondary)
          Spacer(Modifier.width(10.dp))
          Text("All caught up · No conflicts detected", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurface)
        }
      }
    }
    item {
      FlowCard {
        Eyebrow("CONTEXT PACK BUILDER")
        Text("Pick up where you left off.", style = MaterialTheme.typography.titleLarge)
        Text("Build a focused brief from the current workspace state.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Row(
          modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
          horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
          listOf("ChatGPT" to "chatgpt", "Claude" to "claude", "Gemini" to "gemini", "Other" to "generic").forEach { (label, value) ->
            FilterChip(selected = state.targetPlatform == value, onClick = { onState(state.copy(targetPlatform = value)) }, label = { Text(label) })
          }
        }
        OutlinedTextField(state.taskText, { onState(state.copy(taskText = it)) }, label = { Text("What are you working on next?") }, minLines = 2, modifier = Modifier.fillMaxWidth())
        Button(onClick = onGeneratePack, enabled = !state.busy && state.taskText.isNotBlank(), modifier = Modifier.fillMaxWidth()) { Text("Generate context pack") }
        if (state.handoffPreview.isNotBlank()) {
          HorizontalDivider()
          Text("EDITABLE PREVIEW", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.secondary)
          OutlinedTextField(state.handoffPreview, { onState(state.copy(handoffPreview = it)) }, minLines = 6, modifier = Modifier.fillMaxWidth())
          Button(onClick = onCopyPack, modifier = Modifier.fillMaxWidth()) { Icon(Icons.Outlined.ContentCopy, null); Spacer(Modifier.width(8.dp)); Text("Copy handoff") }
        }
      }
    }
    item {
      FlowCard {
        Eyebrow("CAPTURE WITH CONSENT")
        Text("Bring in one useful piece of context.", style = MaterialTheme.typography.titleLarge)
        OutlinedTextField(state.captureText, { onState(state.copy(captureText = it, captureSourcePlatform = "other", captureSourceConversation = "")) }, label = { Text("Paste or review shared text") }, minLines = 4, modifier = Modifier.fillMaxWidth())
        Text("Shared text is only prefilled. It is not uploaded until you approve it. Avoid passwords and authentication secrets.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Button(onClick = { onState(state.copy(captureConfirm = true)) }, enabled = state.captureText.isNotBlank() && state.selectedWorkspaceId.isNotBlank(), modifier = Modifier.fillMaxWidth()) { Text("Review approval") }
      }
    }
  }
}


private fun isHttpLinkOnly(raw: String): Boolean = raw.trim().matches(Regex("(?i)^https?://\\S+$"))

private fun humanTime(raw: String): String {
  val instant = runCatching { Instant.parse(raw) }.getOrNull() ?: return raw.take(32)
  val now = Instant.now()
  val minutes = Duration.between(instant, now).toMinutes().coerceAtLeast(0)
  val zone = ZoneId.systemDefault()
  val clock = DateTimeFormatter.ofPattern("h:mm a").withZone(zone)
  return when {
    minutes < 1 -> "Just now"
    minutes < 60 -> "${minutes}m ago"
    instant.atZone(zone).toLocalDate() == now.atZone(zone).toLocalDate() -> "Today, ${clock.format(instant)}"
    else -> DateTimeFormatter.ofPattern("MMM d · h:mm a").withZone(zone).format(instant)
  }
}

private enum class Semantic { Confirmed, Pending, Constraint, Drift, Neutral }

@Composable
private fun MemoryScreen(state: UiState, onState: (UiState) -> Unit, onOpenNewItem: () -> Unit) {
  val tabs = listOf("All", "Decisions", "Constraints", "Rejected", "Open", "Implementation")
  val keys = listOf("all", "decisions", "constraints", "rejected_options", "open_questions", "implementation_state")
  var selectedMemoryRecord by remember { mutableStateOf<RecordItem?>(null) }
  val selectedKeys = if (state.memoryTab == 0) keys.drop(1) else listOf(keys[state.memoryTab])
  val records = selectedKeys.flatMap { key ->
    val array = state.state.optJSONArray(key) ?: JSONArray()
    (0 until array.length()).mapNotNull { i ->
      array.optJSONObject(i)?.let { obj ->
        val created = obj.optString("created_at")
        val updated = obj.optString("updated_at").ifBlank { created }
        val kind = when (key) {
          "decisions" -> "Decision"
          "constraints" -> "Constraint"
          "rejected_options" -> "Rejected alternative"
          "open_questions" -> "Open question"
          else -> "Implementation"
        }
        val metadata = listOf(
          kind, obj.optString("source_platform"), obj.optString("category"),
          obj.optString("reason").takeIf { it.isNotBlank() }?.let { "Reason: $it" }.orEmpty(),
          if (obj.has("is_hard")) if (obj.optBoolean("is_hard")) "Hard constraint" else "Soft constraint" else "",
          if (updated.isNotBlank()) "Updated ${humanTime(updated)}" else "",
          if (obj.has("version")) "v${obj.optInt("version")}" else ""
        ).filter { it.isNotBlank() }.joinToString(" · ")
        RecordItem(obj.optString("id", i.toString()), obj.optString("title").ifBlank { obj.optString("question", obj.optString("name", "Untitled record")) },
          obj.optString("description").ifBlank { obj.optString("context") }, obj.optString("status"), metadata, updated)
      }
    }
  }.sortedByDescending { it.timestamp }
  Column(Modifier.fillMaxSize()) {
    Column(Modifier.padding(horizontal = 20.dp, vertical = 18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
      FlowPageHeader("PROJECT MEMORY", "What your project knows.", "Decisions, constraints, rejected paths and unanswered questions.", "A structured record, always under your control.")
      ScrollableTabRow(selectedTabIndex = state.memoryTab, edgePadding = 0.dp, containerColor = Color.Transparent) {
        tabs.forEachIndexed { index, label -> Tab(selected = state.memoryTab == index, onClick = { onState(state.copy(memoryTab = index)) }, text = { Text(label) }) }
      }
    }
    if (records.isEmpty()) Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
      Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Icon(Icons.Outlined.AccountTree, null, tint = MaterialTheme.colorScheme.secondary, modifier = Modifier.size(36.dp))
        Spacer(Modifier.height(10.dp))
        Text("Nothing here yet", style = MaterialTheme.typography.titleLarge)
        Text("Your project records will appear here.", color = MaterialTheme.colorScheme.onSurfaceVariant)
      }
    } else LazyColumn(Modifier.weight(1f), contentPadding = PaddingValues(horizontal = 20.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
    if (state.memoryTab == 1 && state.history.isNotEmpty()) item {
      FlowCard {
        Eyebrow("DECISION HISTORY")
        state.history.take(12).forEach { event ->
          Text(event.title, style = MaterialTheme.typography.titleMedium)
          Text(event.detail, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
          if (event.status.isNotBlank()) Text(event.status.uppercase(), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
          HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
        }
      }
    }
      items(records) { record ->
        FlowCard {
          Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).clickable { selectedMemoryRecord = record }, verticalArrangement = Arrangement.spacedBy(8.dp)) {
          Row(verticalAlignment = Alignment.CenterVertically) {
            Text(record.title, Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
            if (record.status.isNotBlank()) StatusPill(record.status.uppercase(), when (record.status.lowercase()) {
              "confirmed" -> Semantic.Confirmed
              "rejected" -> Semantic.Drift
              "superseded" -> Semantic.Neutral
              "proposed", "pending" -> Semantic.Pending
              else -> Semantic.Neutral
            })
          }
          if (record.detail.isNotBlank()) Text(record.detail, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 2, overflow = TextOverflow.Ellipsis)
          if (record.metadata.isNotBlank()) Text(record.metadata, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
          Text("View full record  →", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
          }
        }
      }
    }
    if (selectedMemoryRecord != null) {
      val record = selectedMemoryRecord!!
      AlertDialog(
        onDismissRequest = { selectedMemoryRecord = null },
        title = { Text(record.title) },
        text = { Column(Modifier.heightIn(max = 420.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(9.dp)) {
          if (record.status.isNotBlank()) StatusPill(record.status.uppercase(), when(record.status.lowercase()) { "confirmed" -> Semantic.Confirmed; "proposed","pending" -> Semantic.Pending; "rejected" -> Semantic.Drift; else -> Semantic.Neutral })
          Text(record.detail.ifBlank { "No description was recorded." }, style = MaterialTheme.typography.bodyMedium)
          if (record.metadata.isNotBlank()) Text(record.metadata, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
          Text("This record remains part of the workspace history. Its status is shown separately from its content.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        } },
        confirmButton = { TextButton(onClick = { selectedMemoryRecord = null }) { Text("Close") } }
      )
    }
    if (state.memoryTab in 0..1) Box(Modifier.fillMaxWidth().padding(16.dp), contentAlignment = Alignment.CenterEnd) {
      ExtendedFloatingActionButton(onClick = onOpenNewItem, icon = { Icon(Icons.Outlined.Add, null) }, text = { Text("Propose") }, containerColor = MaterialTheme.colorScheme.primaryContainer, contentColor = MaterialTheme.colorScheme.primary)
    }
  }
}

@Composable
private fun ReviewScreen(state: UiState, onReview: (RecordItem) -> Unit, onReload: () -> Unit, onResolveDrift: (String, String) -> Unit) {
  val alerts = state.state.optJSONArray("drift_alerts") ?: JSONArray()
  var compareAlert by remember { mutableStateOf<JSONObject?>(null) }
  var approveAlert by remember { mutableStateOf<JSONObject?>(null) }
  var keepAlert by remember { mutableStateOf<JSONObject?>(null) }
  var dismissAlert by remember { mutableStateOf<JSONObject?>(null) }
  var selectedQueue by remember(alerts.length()) { mutableStateOf(if (alerts.length() > 0) 1 else 0) }
  if (keepAlert != null) {
    val alert = keepAlert!!
    AlertDialog(
      onDismissRequest = { keepAlert = null },
      title = { Text("Keep the confirmed decision?") },
      text = { Text("This records that you reviewed the possible conflict and want the existing confirmed decision to remain in effect.") },
      confirmButton = { TextButton(onClick = { onResolveDrift(alert.optString("id"), "kept_existing"); keepAlert = null }) { Text("Keep existing") } },
      dismissButton = { TextButton(onClick = { keepAlert = null }) { Text("Go back") } }
    )
  }
  if (dismissAlert != null) {
    val alert = dismissAlert!!
    AlertDialog(
      onDismissRequest = { dismissAlert = null },
      title = { Text("Dismiss this conflict alert?") },
      text = { Text("The alert will be marked as reviewed and dismissed. The underlying project records will remain unchanged.") },
      confirmButton = { TextButton(onClick = { onResolveDrift(alert.optString("id"), "dismissed"); dismissAlert = null }) { Text("Dismiss alert") } },
      dismissButton = { TextButton(onClick = { dismissAlert = null }) { Text("Go back") } }
    )
  }
  if (approveAlert != null) {
    val alert = approveAlert!!
    AlertDialog(
      onDismissRequest = { approveAlert = null },
      title = { Text("Approve this proposed change?") },
      text = { Text("This records your approval for the drift alert. Review the comparison first if you are unsure; the existing confirmed decision is not silently rewritten.") },
      confirmButton = { TextButton(onClick = { onResolveDrift(alert.optString("id"), "approved_change"); approveAlert = null }) { Text("Approve change") } },
      dismissButton = { TextButton(onClick = { approveAlert = null }) { Text("Go back") } }
    )
  }
  if (compareAlert != null) {
    val alert = compareAlert!!
    val decision = (0 until (state.state.optJSONArray("decisions")?.length() ?: 0))
      .mapNotNull { state.state.optJSONArray("decisions")?.optJSONObject(it) }
      .firstOrNull { it.optString("id") == alert.optString("existing_decision_id") }
    val candidate = state.candidates.firstOrNull { it.id == alert.optString("candidate_id") }
    AlertDialog(
      onDismissRequest = { compareAlert = null },
      title = { Text("Compare the two records") },
      text = {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
          Text("CONFIRMED", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.secondary)
          Text(decision?.optString("title").orEmpty().ifBlank { "Confirmed decision" }, fontWeight = FontWeight.SemiBold)
          Text(decision?.optString("description").orEmpty().ifBlank { "The existing decision details are not available in this view." }, style = MaterialTheme.typography.bodySmall)
          HorizontalDivider()
          Text("PROPOSED", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.tertiary)
          Text(candidate?.title ?: "Proposed candidate", fontWeight = FontWeight.SemiBold)
          Text(candidate?.detail ?: alert.optString("explanation"), style = MaterialTheme.typography.bodySmall)
          Text("Approving this alert records your review choice; it does not silently rewrite the confirmed decision.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
      },
      confirmButton = { TextButton(onClick = { compareAlert = null }) { Text("Close") } }
    )
  }
  val compact = LocalCompactHeight.current
  LazyColumn(
    Modifier.fillMaxSize().padding(horizontal = if (compact) 14.dp else 20.dp, vertical = if (compact) 10.dp else 16.dp),
    verticalArrangement = Arrangement.spacedBy(if (compact) 9.dp else 12.dp)
  ) {
    item {
      FlowPageHeader("HUMAN-IN-THE-LOOP", "Your review queue.", "Suggestions and possible conflicts stay separate until you decide what belongs in project memory.", "Nothing is confirmed by an AI suggestion alone.")
      SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth()) {
        SegmentedButton(selected = selectedQueue == 0, onClick = { selectedQueue = 0 }, shape = SegmentedButtonDefaults.itemShape(index = 0, count = 2)) { Text("Proposed (${state.candidates.size})") }
        SegmentedButton(selected = selectedQueue == 1, onClick = { selectedQueue = 1 }, shape = SegmentedButtonDefaults.itemShape(index = 1, count = 2)) { Text("Drift Alerts (${alerts.length()})") }
      }
    }
    if (selectedQueue == 1 && alerts.length() > 0) {
      item {
        Eyebrow("POSSIBLE CONFLICTS · ${alerts.length()}")
      }
      items((0 until alerts.length()).mapNotNull { alerts.optJSONObject(it) }) { alert ->
        FlowCard {
          StatusPill(if (alert.optString("severity") == "high") "HIGH PRIORITY" else "CHECK CONSISTENCY", Semantic.Drift)
          Text(alert.optString("title", "Possible conflict"), style = MaterialTheme.typography.titleLarge)
          Text(alert.optString("explanation"), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
          Text("This is a review signal. It does not change confirmed project memory.", style = MaterialTheme.typography.bodySmall)
          OutlinedButton(onClick = { keepAlert = alert }, modifier = Modifier.fillMaxWidth()) { Text("Keep existing") }
          Button(onClick = { approveAlert = alert }, modifier = Modifier.fillMaxWidth()) { Text("Approve change") }
          TextButton(onClick = { compareAlert = alert }, modifier = Modifier.fillMaxWidth()) { Text("Compare") }
              TextButton(onClick = { dismissAlert = alert }, modifier = Modifier.fillMaxWidth()) { Text("Dismiss") }
        }
      }
    }
    if (selectedQueue == 0) item {
      Row(verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
          Eyebrow("PROPOSED DECISIONS · ${state.candidates.size}")
          Text("Proposed memory", style = MaterialTheme.typography.titleLarge)
        }
      }
    }
    if (selectedQueue == 0 && state.candidates.isEmpty()) {
      item {
        Column(Modifier.fillMaxWidth().padding(vertical = 56.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(10.dp)) {
          Icon(Icons.Outlined.CheckCircle, null, tint = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.size(34.dp))
          Text(if (selectedQueue == 0) "You’re all caught up." else "No active conflicts.", style = MaterialTheme.typography.titleMedium)
          Text(if (selectedQueue == 0) "Suggestions stay separate until you approve them." else "Potential conflicts will appear here for your review.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
      }
    } else if (selectedQueue == 0) {
      items(state.candidates) { candidate ->
        FlowCard {
          StatusPill("PENDING REVIEW", Semantic.Pending)
          Text(candidate.title, style = MaterialTheme.typography.titleLarge)
          Text(candidate.detail, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
          Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(onClick = { onReview(candidate) }, modifier = Modifier.weight(1f)) { Text("Review & accept") }
            OutlinedButton(onClick = { onReview(candidate.copy(status = "reject")) }, modifier = Modifier.weight(1f)) { Text("Reject") }
          }
        }
      }
    }
  }
}

@Composable
private fun ConnectionsScreen(state: UiState, onSignOut: () -> Unit, onRefresh: () -> Unit, onConnectProvider: (String) -> Unit, onLoadCatalog: (String) -> Unit, onApproveSource: (SourceChoice) -> Unit, onToggleSource: (String, Boolean) -> Unit, onRemoveSource: (String) -> Unit, onInstallGithubApp: () -> Unit) {
  var sourceToRemove by remember { mutableStateOf<RecordItem?>(null) }
  var showOlderDeviceSessions by remember { mutableStateOf(false) }
  val groupedDeviceSessions = state.devices.groupBy { "${it.title.removeSuffix(" (This device)").trim().lowercase()}|${it.detail.substringBefore(" ·").trim().lowercase()}" }.values.toList()
  val primaryDevices = groupedDeviceSessions.mapNotNull { it.firstOrNull() }
  val olderDeviceSessions = groupedDeviceSessions.flatMap { it.drop(1) }
  if (sourceToRemove != null) {
    val source = sourceToRemove!!
    AlertDialog(
      onDismissRequest = { sourceToRemove = null },
      title = { Text("Remove approved source?") },
      text = { Text("Continuum will stop syncing ${source.title}. Existing project records created from earlier syncs remain in your workspace.") },
      confirmButton = { TextButton(onClick = { onRemoveSource(source.id); sourceToRemove = null }) { Text("Remove source") } },
      dismissButton = { TextButton(onClick = { sourceToRemove = null }) { Text("Keep source") } }
    )
  }
  val compact = LocalCompactHeight.current
  LazyColumn(contentPadding = PaddingValues(if (compact) 14.dp else 20.dp), verticalArrangement = Arrangement.spacedBy(if (compact) 9.dp else 12.dp)) {
    item { FlowPageHeader("ACCOUNTS & SOURCES", "Connected with intention.", "Connect Google or GitHub, then approve only the files or repositories Continuum may read.", "Authorization and source approval are separate."); OutlinedButton(onClick = onRefresh, enabled = !state.busy, modifier = Modifier.fillMaxWidth()) { Icon(Icons.Outlined.Refresh, null); Spacer(Modifier.width(8.dp)); Text("Refresh connections") } }
    item { FlowCard {
      Eyebrow("PROVIDER ACCOUNTS")
      listOf("google" to "Google", "github" to "GitHub").forEach { (key, label) ->
        val connected = state.providerConnections.firstOrNull { it.id == key }
        Row(verticalAlignment = Alignment.CenterVertically) { Column(Modifier.weight(1f)) { Text(label, style = MaterialTheme.typography.titleMedium); Text(connected?.detail ?: "Not connected", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant); if (connected != null) Text(connected.metadata, style = MaterialTheme.typography.labelSmall, maxLines = 2, overflow = TextOverflow.Ellipsis) }; if (connected == null) Button(onClick = { onConnectProvider(key) }, enabled = !state.busy) { Text("Connect") } else StatusPill("CONNECTED", Semantic.Confirmed) }
        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
      }
      Text("Authorization does not automatically import content. You choose each source below.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    } }
    item { FlowCard { Eyebrow("GITHUB PRIVATE REPOSITORIES"); Text("Install the Continuum GitHub App", style = MaterialTheme.typography.titleMedium); Text("The GitHub App separately grants repository access, limited to repositories you select during installation.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant); OutlinedButton(onClick = onInstallGithubApp, enabled = !state.busy && state.providerConnections.any { it.id == "github" }, modifier = Modifier.fillMaxWidth()) { Text("Install / manage GitHub App") } } }
    item { FlowCard { Eyebrow("CHOOSE WHAT CONTINUUM CAN READ"); Text("Google Drive", style = MaterialTheme.typography.titleMedium); Text("Browse Drive files after connecting Google. Only selected supported text files and Google Docs are synced.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant); OutlinedButton(onClick = { onLoadCatalog("google") }, enabled = !state.busy && state.providerConnections.any { it.id == "google" }, modifier = Modifier.fillMaxWidth()) { Text("Browse Google Drive") }; HorizontalDivider(); Text("GitHub repositories", style = MaterialTheme.typography.titleMedium); Text("Browse repositories available to your account or GitHub App installation.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant); OutlinedButton(onClick = { onLoadCatalog("github") }, enabled = !state.busy && state.providerConnections.any { it.id == "github" }, modifier = Modifier.fillMaxWidth()) { Text("Browse GitHub repositories") } } }
    if (state.sourceCatalog.isNotEmpty()) item { FlowCard { Eyebrow("AVAILABLE ${state.catalogProvider.uppercase()} SOURCES"); state.sourceCatalog.forEach { source -> Row(verticalAlignment = Alignment.CenterVertically) { Column(Modifier.weight(1f)) { Text(source.name, style = MaterialTheme.typography.titleSmall); Text(source.id, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis) }; Button(onClick = { onApproveSource(source) }, enabled = !state.busy) { Text("Approve & sync") } }; HorizontalDivider() } } }
    item { FlowCard { Eyebrow("APPROVED SOURCES"); if (state.approvedSources.isEmpty()) Text("No sources approved yet.", color = MaterialTheme.colorScheme.onSurfaceVariant); state.approvedSources.forEach { source -> Text(source.title, style = MaterialTheme.typography.titleMedium); Text(source.detail, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant); Text(source.metadata, style = MaterialTheme.typography.labelSmall); Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { OutlinedButton(onClick = { onToggleSource(source.id, source.status != "ACTIVE") }, enabled = !state.busy, modifier = Modifier.weight(1f)) { Text(if (source.status == "ACTIVE") "Pause" else "Resume") }; TextButton(onClick = { sourceToRemove = source }, enabled = !state.busy) { Text("Remove") } }; HorizontalDivider() } } }
    item {
      FlowCard {
        Eyebrow("YOUR DEVICES")
        if (primaryDevices.isEmpty()) {
          Text("No registered devices found.", color = MaterialTheme.colorScheme.onSurfaceVariant)
        } else {
          primaryDevices.forEach { device ->
            DeviceSessionRow(device)
            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
          }
          if (olderDeviceSessions.isNotEmpty()) {
            TextButton(onClick = { showOlderDeviceSessions = !showOlderDeviceSessions }, modifier = Modifier.fillMaxWidth()) {
              Text(if (showOlderDeviceSessions) "Hide older sessions" else "Older sessions (${olderDeviceSessions.size})")
            }
            if (showOlderDeviceSessions) {
              olderDeviceSessions.forEach { device ->
                DeviceSessionRow(device)
                HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
              }
            }
          }
        }
      }
    }
    item { ConnectionRow("Android Share", "AVAILABLE", "Share selected text to Continuum. Review it before approving.", Icons.AutoMirrored.Outlined.Send) }
    item { ConnectionRow("Background sync", "APPROVED SOURCES ONLY", "Only sources you approved can be synced. Pause or remove each source at any time.", Icons.Outlined.Shield) }
    item { ConnectionRow("Privacy boundary", "NO PASSIVE MONITORING", "No keyboard, screen, notification or clipboard monitoring. No background conversation scraping.", Icons.Outlined.Lock) }
    item { OutlinedButton(onClick = onSignOut, modifier = Modifier.fillMaxWidth()) { Text("Sign out") } }
  }
}
@Composable
private fun DeviceSessionRow(device: RecordItem) {
  Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp)) {
    Icon(Icons.Outlined.Devices, null, tint = MaterialTheme.colorScheme.primary)
    Spacer(Modifier.width(12.dp))
    Column(Modifier.weight(1f)) {
      Text(device.title, style = MaterialTheme.typography.titleMedium)
      Text(device.detail, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
  }
}

@Composable
private fun ConnectionRow(title: String, state: String, detail: String, icon: androidx.compose.ui.graphics.vector.ImageVector) {
  FlowCard {
    Row(verticalAlignment = Alignment.CenterVertically) {
      Icon(icon, null, tint = MaterialTheme.colorScheme.primary)
      Spacer(Modifier.width(12.dp))
      Column(Modifier.weight(1f)) {
        Text(title, style = MaterialTheme.typography.titleMedium)
        Text(state, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.secondary)
      }
    }
    Text(detail, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
  }
}

@Composable
private fun CompactMetricCard(label: String, value: String, semantic: Semantic, modifier: Modifier = Modifier, onClick: () -> Unit) {
  Surface(
    modifier = modifier.clickable(onClick = onClick),
    shape = RoundedCornerShape(13.dp),
    color = MaterialTheme.colorScheme.surface,
    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
    shadowElevation = 1.dp
  ) {
    Column(
      Modifier.fillMaxWidth().padding(horizontal = 9.dp, vertical = 10.dp),
      verticalArrangement = Arrangement.spacedBy(3.dp)
    ) {
      Text(label, style = MaterialTheme.typography.labelSmall.copy(fontSize = 9.sp, letterSpacing = 0.35.sp),
        color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 2, minLines = 2, overflow = TextOverflow.Ellipsis)
      Text(value, style = MaterialTheme.typography.headlineSmall, color = when (semantic) {
        Semantic.Confirmed -> MaterialTheme.colorScheme.secondary
        Semantic.Constraint -> MaterialTheme.colorScheme.primary
        else -> MaterialTheme.colorScheme.onSurface
      })
    }
  }
}

@Composable
private fun MetricCard(label: String, value: String, detail: String, modifier: Modifier, semantic: Semantic, onClick: (() -> Unit)? = null) {
  val compact = LocalCompactHeight.current
  Surface(modifier.then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier), shape = RoundedCornerShape(16.dp), color = MaterialTheme.colorScheme.surface, border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)) {
    Column(Modifier.padding(horizontal = 16.dp, vertical = if (compact) 9.dp else 14.dp).heightIn(min = if (compact) 76.dp else 104.dp).animateContentSize(spring())) {
      Eyebrow(label)
      Text(value, style = MaterialTheme.typography.headlineMedium, color = when (semantic) {
        Semantic.Confirmed -> MaterialTheme.colorScheme.secondary
        Semantic.Pending -> MaterialTheme.colorScheme.tertiary
        Semantic.Drift -> MaterialTheme.colorScheme.error
        else -> MaterialTheme.colorScheme.onSurface
      })
      Text(detail, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 2, overflow = TextOverflow.Ellipsis)
    }
  }
}

@Composable
private fun FlowPageHeader(kicker: String, title: String, description: String, footnote: String) {
  val compact = LocalCompactHeight.current
  Column(Modifier.fillMaxWidth().padding(bottom = 4.dp), verticalArrangement = Arrangement.spacedBy(if (compact) 4.dp else 7.dp)) {
    Eyebrow(kicker)
    Text(title, style = if (compact) MaterialTheme.typography.headlineMedium else MaterialTheme.typography.displaySmall, color = MaterialTheme.colorScheme.onBackground)
    Text(description, style = if (compact) MaterialTheme.typography.bodyMedium else MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
    Surface(color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = .55f), shape = RoundedCornerShape(10.dp)) {
      Row(Modifier.padding(horizontal = 11.dp, vertical = if (compact) 6.dp else 8.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(6.dp).clip(CircleShape).background(MaterialTheme.colorScheme.secondary))
        Spacer(Modifier.width(8.dp))
        Text(footnote, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
      }
    }
  }
}

@Composable
private fun FlowCard(content: @Composable ColumnScope.() -> Unit) {
  val compact = LocalCompactHeight.current
  Surface(
    shape = RoundedCornerShape(22.dp),
    color = MaterialTheme.colorScheme.surface,
    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
    shadowElevation = 1.dp,
    tonalElevation = 0.dp,
    modifier = Modifier.fillMaxWidth()
  ) { Column(Modifier.padding(if (compact) 14.dp else 18.dp).animateContentSize(spring()), verticalArrangement = Arrangement.spacedBy(if (compact) 10.dp else 14.dp), content = content) }
}

@Composable
private fun Eyebrow(text: String) {
  Text(text.uppercase(), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
}

@Composable
private fun StatusPill(text: String, semantic: Semantic) {
  val color = when (semantic) {
    Semantic.Confirmed -> MaterialTheme.colorScheme.secondary
    Semantic.Pending -> MaterialTheme.colorScheme.tertiary
    Semantic.Drift -> MaterialTheme.colorScheme.error
    Semantic.Constraint -> MaterialTheme.colorScheme.primary
    Semantic.Neutral -> MaterialTheme.colorScheme.onSurfaceVariant
  }
  val container = when (semantic) {
    Semantic.Confirmed -> MaterialTheme.colorScheme.secondaryContainer
    Semantic.Pending -> MaterialTheme.colorScheme.tertiaryContainer
    Semantic.Drift -> MaterialTheme.colorScheme.errorContainer
    Semantic.Constraint -> MaterialTheme.colorScheme.primaryContainer
    Semantic.Neutral -> MaterialTheme.colorScheme.surfaceVariant
  }
  Surface(shape = CircleShape, color = container, border = BorderStroke(1.dp, if (semantic == Semantic.Drift) MaterialTheme.colorScheme.errorContainer else container)) {
    Text(text, Modifier.padding(horizontal = 10.dp, vertical = 5.dp), style = MaterialTheme.typography.labelSmall, color = color)
  }
}

@Composable
private fun StatusMessage(message: String, modifier: Modifier = Modifier) {
  Surface(modifier.fillMaxWidth(), color = MaterialTheme.colorScheme.surfaceVariant, shape = RoundedCornerShape(14.dp)) {
    Text(message, Modifier.padding(12.dp), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
  }
}