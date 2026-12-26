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
import android.view.View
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
  private var darkMode = false
  private lateinit var root: LinearLayout
  private lateinit var status: TextView
  private lateinit var onboardingPanel: LinearLayout
  private lateinit var authPanel: LinearLayout
  private lateinit var onboardingStepLabel: TextView
  private lateinit var onboardingBody: LinearLayout
  private lateinit var email: EditText
  private lateinit var password: EditText
  private lateinit var workspacePicker: Spinner
  private lateinit var contextGraph: LinearLayout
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
  private var onboardingStep = 0
  private var authMode = "signin"
  private val selectedAiTools = linkedSetOf<String>()
  private val aiTools = listOf("ChatGPT", "Claude", "Gemini", "Other assistants")

  private val apiBase = "https://continuum-core.onrender.com"
  private val supabaseUrl = "https://zvpnedbwvgdscoxnsqtu.supabase.co"
  private val publishableKey = "sb_publishable_IfnXzc5hURlYkBqoQSYJyg_xvFiBbme"

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    val preferences = getSharedPreferences("continuum", Context.MODE_PRIVATE)
    darkMode = preferences.getBoolean("dark_mode", false)
    selectedAiTools.addAll(preferences.getStringSet("selected_ai_tools", emptySet()) ?: emptySet())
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
    val shell = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setBackgroundColor(bgColor()) }
    val scroll = ScrollView(this).apply { overScrollMode = View.OVER_SCROLL_NEVER; clipToPadding = false }
    root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(dp(22), dp(22), dp(22), dp(28))
      setBackgroundColor(bgColor())
    }
    scroll.addView(root)
    shell.addView(scroll, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
    navBar = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      visibility = android.view.View.GONE
      setPadding(dp(8), dp(8), dp(8), dp(8))
      background = rounded(surfaceColor(), 22)
      elevation = 8f
    }
    homeTab = navTab("⌂", "Home") { showSection("home") }
    captureTab = navTab("＋", "Capture") { showSection("capture") }
    handoffTab = navTab("↗", "Handoff") { showSection("handoff") }
    connectionsTab = navTab("⌘", "Connect") { showSection("connections") }
    listOf(homeTab, captureTab, handoffTab, connectionsTab).forEach {
      navBar.addView(it, LinearLayout.LayoutParams(0, dp(58), 1f))
    }
    val navWrap = LinearLayout(this).apply {
      setPadding(dp(16), dp(8), dp(16), dp(12))
      setBackgroundColor(bgColor())
      addView(navBar, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
    }
    shell.addView(navWrap)
    setContentView(shell)

    val brandRow = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = android.view.Gravity.CENTER_VERTICAL }
    brandRow.addView(TextView(this).apply {
      text = "continuum"
      textSize = 27f
      letterSpacing = -0.04f
      typeface = Typeface.create("serif", Typeface.NORMAL)
      setTextColor(inkColor())
    }, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
    brandRow.addView(TextView(this).apply {
      text = "◐"
      textSize = 20f
      gravity = android.view.Gravity.CENTER
      setTextColor(inkColor())
      background = rounded(surfaceColor(), 16)
      setPadding(dp(13), dp(8), dp(13), dp(8))
      contentDescription = "Toggle theme"
      setOnClickListener {
        val prefs = getSharedPreferences("continuum", Context.MODE_PRIVATE)
        prefs.edit().putBoolean("dark_mode", !prefs.getBoolean("dark_mode", false)).apply()
        recreate()
      }
    })
    root.addView(brandRow, matchWidth())
    onboardingPanel = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
    root.addView(onboardingPanel, matchWidth())
    buildOnboarding()

    authPanel = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; visibility = android.view.View.GONE }
    root.addView(authPanel, matchWidth())
    status = TextView(this).apply {
      textSize = 12.5f
      setTextColor(inkColor())
      setPadding(dp(15), dp(13), dp(15), dp(13))
      background = rounded(statusColor(), 16)
    }
    authPanel.addView(status, matchWidth())
    email = edit("Email address").apply { inputType = 33 }
    authPanel.addView(email, matchWidth())
    password = edit("Password").apply { inputType = 129 }
    authPanel.addView(password, matchWidth())
    val authSubmit = addAuthButton(authPanel, "Sign in") { submitAuth() }
    val authSwitch = TextView(this).apply {
      text = "New to Continuum? Create an account"
      textSize = 13f
      gravity = android.view.Gravity.CENTER
      setTextColor(terracottaColor())
      setPadding(0, dp(12), 0, dp(12))
      setOnClickListener { setAuthMode(if (authMode == "signin") "signup" else "signin") }
    }
    authPanel.addView(authSwitch, matchWidth())
    authPanel.tag = Pair(authSubmit, authSwitch)
    setStatus("Enter your details to continue.")

    signedInPanel = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; visibility = android.view.View.GONE }
    root.addView(signedInPanel, matchWidth())
    val workspaceCard = card()
    workspaceCard.addView(label("CURRENT WORKSPACE"))
    workspacePicker = Spinner(this).apply { background = rounded(insetColor(), 12); setPadding(10, 8, 10, 8) }
    workspaceCard.addView(workspacePicker, matchWidth())
    workspacePicker.onItemSelectedListener = object : android.widget.AdapterView.OnItemSelectedListener {
      override fun onItemSelected(parent: android.widget.AdapterView<*>?, view: View?, position: Int, id: Long) {
        if (accessToken != null) refreshContextGraph()
      }
      override fun onNothingSelected(parent: android.widget.AdapterView<*>?) {}
    }
    signedInPanel.addView(workspaceCard, matchWidth())

    homeSection = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
    addSectionHeading(homeSection, "Your workspace", "Keep important decisions and next steps in view.")
    val hero = card()
    hero.addView(label("YOUR CONTINUITY SPACE"))
    hero.addView(TextView(this).apply {
      text = "A clear thread through every conversation."
      textSize = 23f
      typeface = Typeface.create("serif", Typeface.NORMAL)
      setTextColor(inkColor())
      setPadding(0, dp(6), 0, dp(8))
    })
    hero.addView(bodyText("Decisions, constraints and open questions stay connected. Your next assistant gets the context, not a blank page."))
    hero.addView(label("THE PROJECT THREAD"))
    hero.addView(contextConstellation())
    addButton(hero, "Review pending suggestions", ::loadCandidates)
    homeSection.addView(hero, cardParams())
    val sync = card()
    sync.addView(TextView(this).apply { text = "●  QUIET BACKGROUND SYNC"; textSize = 11f; setTextColor(sageColor()); setTypeface(null, Typeface.BOLD) })
    sync.addView(bodyText("Only captures you explicitly approve are queued for background sync."))
    homeSection.addView(sync, cardParams())
    addButton(homeSection, "Sign out", ::signOut)
    signedInPanel.addView(homeSection, matchWidth())

    captureSection = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; visibility = android.view.View.GONE }
    addSectionHeading(captureSection, "Capture context", "Bring a useful piece of a conversation into Continuum.")
    val captureCard = card()
    captureCard.addView(label("REVIEW BEFORE SAVING"))
    captureCard.addView(serifText("Your context, on your terms."))
    captureCard.addView(bodyText("Share text from another app or paste it below. Nothing is uploaded until you review and approve it."))
    capture = edit("Paste or share the text you want to keep")
    capture.minLines = 7
    capture.gravity = 48
    captureCard.addView(capture, matchWidth())
    addButton(captureCard, "Review and save capture", ::saveCapture)
    captureSection.addView(captureCard, cardParams())
    captureSection.addView(label("PRIVACY NOTE"))
    captureSection.addView(bodyText("Avoid passwords, authentication codes and other secrets. Approved text is processed by the configured extraction provider to identify decision candidates."))
    signedInPanel.addView(captureSection, matchWidth())

    handoffSection = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; visibility = android.view.View.GONE }
    addSectionHeading(handoffSection, "Pick up where you left off", "A focused brief for the next conversation.")
    val handoffCard = card()
    handoffCard.addView(label("NEW HANDOFF"))
    handoffCard.addView(serifText("Give the next assistant the context that matters."))
    handoffCard.addView(bodyText("Continuum assembles relevant decisions, constraints and open questions for review."))
    task = edit("What are you working on next?")
    task.minLines = 4
    task.gravity = 48
    handoffCard.addView(task, matchWidth())
    handoffCard.addView(label("DESTINATION ASSISTANT"))
    target = Spinner(this)
    target.adapter = ArrayAdapter(this, android.R.layout.simple_spinner_dropdown_item, listOf("Any AI assistant", "ChatGPT", "Claude", "Gemini"))
    target.background = rounded(insetColor(), 12)
    handoffCard.addView(target, matchWidth())
    addButton(handoffCard, "Generate context pack", ::generatePack)
    handoffSection.addView(handoffCard, cardParams())
    signedInPanel.addView(handoffSection, matchWidth())

    connectionsSection = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; visibility = android.view.View.GONE }
    addSectionHeading(connectionsSection, "Connections", "Simple, deliberate ways to bring context in.")
    addConnectionInfo(connectionsSection, "↗", "Android Share", "Available", "Share text to Continuum for review. It is not uploaded automatically.")
    addConnectionInfo(connectionsSection, "▤", "Browser extension", "Separate install", "Use explicit text-selection capture. No whole-page or browsing monitoring.")
    addConnectionInfo(connectionsSection, "⌘", "Official provider APIs", "Not connected", "No external provider account is linked. Future connections require approved permissions.")
    addConnectionInfo(connectionsSection, "＋", "Manual import", "Available", "Paste only the project context you want to review and submit.")
    connectionsSection.addView(label("YOUR PRIVACY STAYS IN THE FOREGROUND"))
    connectionsSection.addView(bodyText("No keyboard, screen, notification or clipboard monitoring. Background sync only sends captures you have already approved."))
    signedInPanel.addView(connectionsSection, matchWidth())
  }


  private fun buildOnboarding() {
    onboardingPanel.removeAllViews()
    onboardingPanel.addView(TextView(this).apply {
      text = "continuum"
      textSize = 28f
      letterSpacing = -0.04f
      typeface = Typeface.create("serif", Typeface.NORMAL)
      setTextColor(inkColor())
      setPadding(0, dp(8), 0, dp(18))
    })
    onboardingStepLabel = label("WELCOME  ·  01 / 03")
    onboardingPanel.addView(onboardingStepLabel, matchWidth())
    onboardingBody = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
    onboardingPanel.addView(onboardingBody, matchWidth())
    renderOnboardingStep()
  }

  private fun renderOnboardingStep() {
    onboardingBody.removeAllViews()
    val title: String
    val subtitle: String
    when (onboardingStep) {
      0 -> {
        onboardingStepLabel.text = "WELCOME  ·  01 / 03"
        title = "Your work should remember where you left off."
        subtitle = "Continuum keeps decisions, context and next steps together, so moving between AI assistants doesn't mean starting over."
        val hero = card()
        hero.addView(label("ONE CONTINUOUS WORKSPACE"))
        hero.addView(serifText("Think across tools. Keep the thread.", 24f))
        hero.addView(bodyText("A shared home for what matters: confirmed decisions, open questions, rejected options and the work still in progress."))
        onboardingBody.addView(hero, cardParams())
        addOnboardingBullet(onboardingBody, "01", "Capture deliberately", "Choose the context you want to bring in.")
        addOnboardingBullet(onboardingBody, "02", "Keep decisions clear", "Suggestions stay proposed until you confirm them.")
        addOnboardingBullet(onboardingBody, "03", "Pick up anywhere", "Prepare a focused handoff for your next assistant.")
      }
      1 -> {
        onboardingStepLabel.text = "YOUR AI TOOLS  ·  02 / 03"
        title = "Which AI tools are part of your workflow?"
        subtitle = "Choose the assistants you use. This sets up your handoff preferences; it does not sign in to those services."
        onboardingBody.addView(serifText(title, 26f))
        onboardingBody.addView(bodyText(subtitle))
        aiTools.forEach { tool ->
          val selected = selectedAiTools.contains(tool)
          val item = card().apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = android.view.Gravity.CENTER_VERTICAL
            background = rounded(if (selected) insetColor() else surfaceColor(), 18)
            setOnClickListener {
              if (!selectedAiTools.add(tool)) selectedAiTools.remove(tool)
              renderOnboardingStep()
            }
          }
          item.addView(TextView(this).apply {
            text = when(tool) { "ChatGPT" -> "✳"; "Claude" -> "✺"; "Gemini" -> "✦"; else -> "⌘" }
            textSize = 22f
            gravity = android.view.Gravity.CENTER
            setTextColor(terracottaColor())
            background = rounded(insetColor(), 13)
            setPadding(dp(10), dp(8), dp(10), dp(8))
          }, LinearLayout.LayoutParams(dp(44), dp(44)))
          val name = TextView(this).apply {
            text = tool
            textSize = 15f
            setTypeface(null, Typeface.BOLD)
            setTextColor(inkColor())
            setPadding(dp(12), 0, 0, 0)
          }
          item.addView(name, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
          item.addView(TextView(this).apply {
            text = if (selected) "✓" else "+"
            textSize = 20f
            setTextColor(if (selected) sageColor() else mutedColor())
          })
          onboardingBody.addView(item, cardParams())
        }
        val note = card()
        note.addView(label("CONNECTION STATUS"))
        note.addView(bodyText("Direct account linking for these AI services is not available yet. You can still create handoffs for your chosen assistants and paste them into those apps."))
        onboardingBody.addView(note, cardParams())
      }
      else -> {
        onboardingStepLabel.text = "YOU'RE ALMOST THERE  ·  03 / 03"
        title = "A workspace that moves with you."
        subtitle = "Create an account to start fresh, or sign in to continue with your existing Continuum workspace."
        onboardingBody.addView(serifText(title, 27f))
        onboardingBody.addView(bodyText(subtitle))
        val summary = card()
        summary.addView(label("YOUR HANDOFF PREFERENCES"))
        summary.addView(bodyText(if (selectedAiTools.isEmpty()) "No AI tools selected yet. You can choose them later in Connections." else selectedAiTools.joinToString("  ·  ")))
        onboardingBody.addView(summary, cardParams())
        addPrimaryAction(onboardingBody, "Create account") {
          authMode = "signup"
          showAuth()
        }
        addSecondaryAction(onboardingBody, "I already have an account · Sign in") {
          authMode = "signin"
          showAuth()
        }
      }
    }
    if (onboardingStep < 2) {
      addPrimaryAction(onboardingBody, if (onboardingStep == 0) "Choose my AI tools" else "Continue") {
        onboardingStep++
        saveOnboardingPreferences()
        renderOnboardingStep()
      }
      if (onboardingStep == 1) addSecondaryAction(onboardingBody, "Skip for now") {
        onboardingStep = 2
        renderOnboardingStep()
      }
    } else {
      addSecondaryAction(onboardingBody, "Back") {
        onboardingStep = 1
        renderOnboardingStep()
      }
    }
  }

  private fun addOnboardingBullet(parent: LinearLayout, number: String, heading: String, detail: String) {
    val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = android.view.Gravity.TOP }
    row.addView(TextView(this).apply {
      text = number
      textSize = 11f
      setTypeface(null, Typeface.BOLD)
      setTextColor(terracottaColor())
      setPadding(0, dp(5), dp(14), 0)
    })
    val copy = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
    copy.addView(TextView(this).apply { text = heading; textSize = 14f; setTypeface(null, Typeface.BOLD); setTextColor(inkColor()) })
    copy.addView(bodyText(detail))
    row.addView(copy, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
    parent.addView(row, matchWidth())
  }

  private fun addPrimaryAction(parent: LinearLayout, title: String, action: () -> Unit) {
    parent.addView(TextView(this).apply {
      text = "$title     →"
      textSize = 14f
      gravity = android.view.Gravity.CENTER
      typeface = Typeface.create(typeface, Typeface.BOLD)
      setTextColor(0xFFFFFCF7.toInt())
      setPadding(dp(16), dp(16), dp(16), dp(16))
      background = rounded(terracottaColor(), 16)
      setOnClickListener { action() }
    }, matchWidth().apply { topMargin = dp(8); bottomMargin = dp(8) })
  }

  private fun addSecondaryAction(parent: LinearLayout, title: String, action: () -> Unit) {
    parent.addView(TextView(this).apply {
      text = title
      textSize = 13f
      gravity = android.view.Gravity.CENTER
      setTextColor(terracottaColor())
      setPadding(dp(12), dp(14), dp(12), dp(14))
      setOnClickListener { action() }
    }, matchWidth())
  }

  private fun addAuthButton(parent: LinearLayout, title: String, action: () -> Unit): TextView {
    val button = TextView(this).apply {
      text = title
      textSize = 14f
      gravity = android.view.Gravity.CENTER
      setTypeface(null, Typeface.BOLD)
      setTextColor(0xFFFFFCF7.toInt())
      setPadding(dp(16), dp(16), dp(16), dp(16))
      background = rounded(terracottaColor(), 16)
      setOnClickListener { action() }
    }
    parent.addView(button, matchWidth())
    return button
  }

  private fun setAuthMode(mode: String) {
    authMode = mode
    val pair = authPanel.tag as? Pair<*, *> ?: return
    (pair.first as? TextView)?.text = if (mode == "signup") "Create account" else "Sign in"
    (pair.second as? TextView)?.text = if (mode == "signup") "Already have an account? Sign in" else "New to Continuum? Create an account"
    password.hint = if (mode == "signup") "Create a password (8+ characters)" else "Password"
    password.inputType = 129
    setStatus(if (mode == "signup") "Create your Continuum account." else "Sign in to continue.")
  }

  private fun showAuth() {
    onboardingPanel.visibility = android.view.View.GONE
    authPanel.visibility = android.view.View.VISIBLE
    setAuthMode(authMode)
  }

  private fun showOnboarding() {
    authPanel.visibility = android.view.View.GONE
    onboardingPanel.visibility = android.view.View.VISIBLE
  }

  private fun saveOnboardingPreferences() {
    getSharedPreferences("continuum", Context.MODE_PRIVATE).edit()
      .putStringSet("selected_ai_tools", selectedAiTools.toSet())
      .putBoolean("onboarding_preferences_saved", true)
      .apply()
  }

  private fun submitAuth() {
    if (authMode == "signup") signUp() else signIn()
  }

  private fun signUp() {
    val address = email.text.toString().trim()
    val secret = password.text.toString()
    if (!android.util.Patterns.EMAIL_ADDRESS.matcher(address).matches() || secret.length < 8) {
      setStatus("Enter a valid email and a password with at least 8 characters.", true)
      return
    }
    setStatus("Creating your account…")
    runNetwork {
      val response = request("POST", "$apiBase/api/auth/signup",
        JSONObject().put("email", address).put("password", secret), null)
      val token = response.optString("access_token")
      val refresh = response.optString("refresh_token")
      if (token.isNotBlank() && refresh.isNotBlank()) {
        accessToken = token
        refreshToken = refresh
        SecureVault(this).saveRefreshToken(refresh)
        completeSignIn()
      } else {
        runOnUiThread {
          setAuthMode("signin")
          setStatus("Account created. Check your email for the confirmation link, then return here to sign in.")
        }
      }
    }
  }

  private fun contextConstellation(): View {
    val canvas = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(dp(13), dp(13), dp(13), dp(13))
      background = rounded(if (darkMode) 0xFF18211C.toInt() else 0xFF252D27.toInt(), 14)
    }
    canvas.addView(TextView(this).apply {
      text = "PROJECT CONTEXT  /  LIVE MAP"
      textSize = 9f
      letterSpacing = .14f
      setTypeface(null, Typeface.BOLD)
      setTextColor(if (darkMode) 0xFFA5B9A3.toInt() else 0xFFC5CDBD.toInt())
      setPadding(0, 0, 0, dp(9))
    })
    val nodes = listOf(
      "DECISIONS" to "Confirmed direction",
      "CONSTRAINTS" to "What must remain true",
      "OPEN QUESTIONS" to "What needs resolving"
    )
    nodes.forEachIndexed { index, pair ->
      val line = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = android.view.Gravity.CENTER_VERTICAL }
      addViewDot(line, if (index == 0) 0xFFD09275.toInt() else 0xFFA5B9A3.toInt())
      val copy = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(10), 0, 0, 0) }
      copy.addView(TextView(this).apply { text = pair.first; textSize = 8.5f; letterSpacing = .12f; setTypeface(null, Typeface.BOLD); setTextColor(0xFFD8D9CF.toInt()) })
      copy.addView(TextView(this).apply { text = pair.second; textSize = 12f; setTextColor(0xFFF3F0E7.toInt()) })
      line.addView(copy, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
      line.addView(TextView(this).apply { text = "↗"; textSize = 15f; setTextColor(0xFFB6C1B3.toInt()) })
      canvas.addView(line, matchWidth().apply { bottomMargin = dp(8) })
      if (index < nodes.lastIndex) canvas.addView(View(this).apply { setBackgroundColor(0xFF59665A.toInt()) }, LinearLayout.LayoutParams(dp(1), dp(10)).apply { leftMargin = dp(8) })
    }
    return canvas
  }

  private fun addViewDot(parent: LinearLayout, color: Int) {
    parent.addView(View(this).apply {
      background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(color) }
    }, LinearLayout.LayoutParams(dp(10), dp(10)))
  }

  private fun card() = LinearLayout(this).apply {
    orientation = LinearLayout.VERTICAL
    setPadding(dp(17), dp(16), dp(17), dp(16))
    background = rounded(surfaceColor(), 22)
  }

  private fun cardParams() = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { bottomMargin = 12 }

  private fun addSectionHeading(parent: LinearLayout, title: String, subtitle: String) {
    parent.addView(serifText(title, 27f), matchWidth())
    parent.addView(bodyText(subtitle), matchWidth())
  }

  private fun serifText(value: String, size: Float = 23f) = TextView(this).apply {
    text = value; textSize = size; typeface = Typeface.create("serif", Typeface.NORMAL)
    setTextColor(inkColor()); setPadding(0, 8, 0, 7)
  }

  private fun bodyText(value: String) = TextView(this).apply {
    text = value; textSize = 13f; setTextColor(mutedColor()); setPadding(0, 4, 0, 12)
  }

  private fun addConnectionInfo(parent: LinearLayout, glyph: String, title: String, state: String, detail: String) {
    val item = card().apply { orientation = LinearLayout.HORIZONTAL; gravity = android.view.Gravity.TOP }
    item.addView(TextView(this).apply {
      text = glyph; textSize = 20f; gravity = android.view.Gravity.CENTER
      setTextColor(0xFF96533F.toInt()); background = rounded(insetColor(), 14)
      setPadding(dp(12), dp(10), dp(12), dp(10))
    }, LinearLayout.LayoutParams(dp(44), dp(44)))
    val copy = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(12), 0, 0, 0) }
    copy.addView(TextView(this).apply { text = title; textSize = 14f; setTypeface(null, Typeface.BOLD); setTextColor(inkColor()) })
    copy.addView(TextView(this).apply { text = state.uppercase(); textSize = 9.5f; setTextColor(sageColor()); setTypeface(null, Typeface.BOLD); setPadding(0, dp(3), 0, dp(4)) })
    copy.addView(bodyText(detail))
    item.addView(copy, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
    parent.addView(item, cardParams())
  }

  private fun contextConstellation(): LinearLayout {
    contextGraph = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(dp(14), dp(12), dp(14), dp(12))
      background = rounded(if (darkMode) 0xFF202722.toInt() else 0xFFE9E5DC.toInt(), 18)
    }
    contextGraph.addView(label("LIVE WORKSPACE MAP"))
    contextGraph.addView(bodyText("Loading the records that belong to this workspace…"))
    return contextGraph
  }

  private fun refreshContextGraph() {
    if (!::contextGraph.isInitialized) return
    val workspaceId = selectedWorkspaceId()
    val token = accessToken ?: return
    if (workspaceId.isBlank()) {
      renderContextGraph(null)
      return
    }
    runNetwork {
      val state = request("GET", "$apiBase/api/workspaces/$workspaceId/state", null, token)
      runOnUiThread { renderContextGraph(state) }
    }
  }

  private fun renderContextGraph(state: JSONObject?) {
    if (!::contextGraph.isInitialized) return
    contextGraph.removeAllViews()
    if (state == null) {
      contextGraph.addView(label("LIVE WORKSPACE MAP"))
      contextGraph.addView(bodyText("Choose a workspace to see its current records."))
      return
    }

    val workspace = state.optJSONObject("workspace") ?: JSONObject()
    val workspaceName = workspace.optString("name", "Workspace")
    val version = workspace.optInt("state_version", 0)
    contextGraph.addView(label("LIVE WORKSPACE MAP  ·  STATE V$version"))
    val hub = TextView(this).apply {
      text = "◉   $workspaceName"
      textSize = 16f
      typeface = Typeface.create("serif", Typeface.BOLD)
      setTextColor(inkColor())
      setPadding(dp(13), dp(12), dp(13), dp(12))
      background = rounded(surfaceColor(), 14)
    }
    contextGraph.addView(hub, matchWidth())

    val groups = listOf(
      Triple("Decisions", "decisions", "confirmed and proposed"),
      Triple("Constraints", "constraints", "project boundaries"),
      Triple("Open questions", "open_questions", "items awaiting resolution"),
      Triple("Rejected options", "rejected_options", "alternatives kept for context"),
      Triple("Implementation", "implementation_state", "work in progress"),
      Triple("Drift alerts", "drift_alerts", "open conflicts to review")
    )
    groups.forEachIndexed { index, group ->
      val items = state.optJSONArray(group.second) ?: JSONArray()
      val node = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        setPadding(dp(12), dp(10), dp(12), dp(10))
        background = rounded(surfaceColor(), 13)
      }
      val heading = LinearLayout(this).apply {
        orientation = LinearLayout.HORIZONTAL
        gravity = android.view.Gravity.CENTER_VERTICAL
      }
      heading.addView(TextView(this).apply {
        text = group.first
        textSize = 13f
        setTypeface(null, Typeface.BOLD)
        setTextColor(inkColor())
      }, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
      heading.addView(TextView(this).apply {
        text = items.length().toString()
        textSize = 12f
        setTypeface(null, Typeface.BOLD)
        setTextColor(terracottaColor())
        setPadding(dp(9), dp(4), dp(9), dp(4))
        background = rounded(insetColor(), 10)
      })
      node.addView(heading)
      node.addView(TextView(this).apply {
        text = group.third
        textSize = 10.5f
        setTextColor(mutedColor())
        setPadding(0, dp(3), 0, dp(5))
      })
      if (items.length() == 0) {
        node.addView(TextView(this).apply {
          text = "No records yet"
          textSize = 11f
          setTextColor(hintColor())
        })
      } else {
        for (itemIndex in 0 until minOf(items.length(), 2)) {
          val item = items.optJSONObject(itemIndex) ?: JSONObject()
          val title = item.optString("title").ifBlank {
            item.optString("question").ifBlank { item.optString("name", "Untitled record") }
          }
          val status = item.optString("status")
          node.addView(TextView(this).apply {
            text = "•  $title" + if (status.isBlank()) "" else "  ·  $status"
            textSize = 11.5f
            setTextColor(inkColor())
            setPadding(0, dp(3), 0, dp(3))
          })
        }
        if (items.length() > 2) {
          node.addView(TextView(this).apply {
            text = "+ \${items.length() - 2} more"
            textSize = 10.5f
            setTextColor(sageColor())
            setPadding(0, dp(3), 0, 0)
          })
        }
      }
      val connector = TextView(this).apply {
        text = if (index == groups.lastIndex) "└" else "│"
        textSize = 13f
        gravity = android.view.Gravity.CENTER
        setTextColor(sageColor())
        setPadding(0, dp(1), 0, dp(1))
      }
      contextGraph.addView(connector, matchWidth())
      contextGraph.addView(node, matchWidth())
    }
    contextGraph.addView(TextView(this).apply {
      text = "Each group is linked to this workspace. Relationships between individual records are shown only when the data model provides them."
      textSize = 10f
      setTextColor(mutedColor())
      setPadding(0, dp(10), 0, 0)
    })
    val refresh = TextView(this).apply {
      text = "Refresh live map  ↻"
      textSize = 11.5f
      setTextColor(terracottaColor())
      setPadding(0, dp(10), 0, 0)
      isClickable = true
      isFocusable = true
      setOnClickListener { refreshContextGraph() }
    }
    contextGraph.addView(refresh)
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
          onboardingPanel.visibility = android.view.View.GONE
          authPanel.visibility = android.view.View.GONE
          signedInPanel.visibility = android.view.View.VISIBLE
          navBar.visibility = android.view.View.VISIBLE
          showSection(if (capture.text.toString().isNotBlank()) "capture" else "home")
          setStatus(if (names.isEmpty()) "Session restored. Create a workspace on Continuum to begin." else "Welcome back. Your workspace is ready.")
          refreshSyncStatus()
        }
      } catch (error: Exception) {
        SecureVault(this).clear()
        refreshToken = null
        runOnUiThread {
          onboardingPanel.visibility = android.view.View.GONE
          authPanel.visibility = android.view.View.VISIBLE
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
      val response = request("POST", "$apiBase/api/auth/signin", body, null)
      val token = response.optString("access_token")
      val refresh = response.optString("refresh_token")
      if (token.isBlank() || refresh.isBlank()) error("Sign-in did not return a complete session.")
      accessToken = token
      refreshToken = refresh
      SecureVault(this).saveRefreshToken(refresh)
      completeSignIn()
    }
  }

  private fun completeSignIn() {
    val token = accessToken ?: error("Sign-in session is missing.")
    try {
      request("POST", "$apiBase/api/devices/register",
        JSONObject().put("device_id", deviceId()).put("device_name", "Android companion").put("platform", "android"), token)
    } catch (_: Exception) { }
    val result = request("GET", "$apiBase/api/workspaces", null, token)
    val list = result.optJSONArray("workspaces") ?: JSONArray()
    runOnUiThread {
      workspaces = list
      val names = (0 until list.length()).map { list.getJSONObject(it).optString("name", "Workspace") }
      workspacePicker.adapter = ArrayAdapter(this, android.R.layout.simple_spinner_dropdown_item, names)
      onboardingPanel.visibility = android.view.View.GONE
      authPanel.visibility = android.view.View.GONE
      signedInPanel.visibility = android.view.View.VISIBLE
      navBar.visibility = android.view.View.VISIBLE
      showSection("home")
      setStatus(if (names.isEmpty()) "You're signed in. Create your first workspace to begin." else "Welcome back. Your workspace is ready.")
      refreshSyncStatus()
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
    password.setText("")
    showOnboarding()
    onboardingStep = 2
    renderOnboardingStep()
    setStatus("Signed out. Saved credentials and pending captures were cleared from this device.")
  }

  private fun navTab(glyph: String, title: String, action: () -> Unit) = TextView(this).apply {
    text = "$glyph\n$title"
    textSize = 10.5f
    gravity = android.view.Gravity.CENTER
    setPadding(dp(4), dp(7), dp(4), dp(7))
    setTextColor(mutedColor())
    setOnClickListener {
      animate().scaleX(0.97f).scaleY(0.97f).setDuration(80).withEndAction {
        animate().scaleX(1f).scaleY(1f).setDuration(120).start()
      }.start()
      action()
    }
    contentDescription = title
  }

  private fun showSection(section: String) {
    val sections = listOf("home" to homeSection, "capture" to captureSection,
      "handoff" to handoffSection, "connections" to connectionsSection)
    sections.forEach { (name, view) ->
      val visible = name == section
      view.visibility = if (visible) android.view.View.VISIBLE else android.view.View.GONE
      if (visible) {
        view.alpha = 0f
        view.translationY = 8f
        view.animate().alpha(1f).translationY(0f).setDuration(220).start()
      }
    }
    listOf("home" to homeTab, "capture" to captureTab, "handoff" to handoffTab,
      "connections" to connectionsTab).forEach { (name, tab) ->
      val active = name == section
      tab.setTextColor(if (active) terracottaColor() else mutedColor())
      tab.background = if (active) rounded(insetColor(), 16) else rounded(surfaceColor(), 16)
      tab.setTypeface(null, if (active) Typeface.BOLD else Typeface.NORMAL)
    }
  }

  private fun setStatus(message: String, error: Boolean = false) {
    status.text = message
    status.setTextColor(if (error) 0xFF9A3F32.toInt() else inkColor())
  }

  private fun refreshSyncStatus() {
    val pending = SecureVault(this).pendingCount()
    if (pending > 0) setStatus("$pending approved capture(s) waiting for secure background sync.")
  }

  private fun terracottaColor() = if (darkMode) 0xFFD09275.toInt() else 0xFFA45F48.toInt()

  private fun bgColor() = if (darkMode) 0xFF171C19.toInt() else 0xFFF2EFE8.toInt()
  private fun surfaceColor() = if (darkMode) 0xFF202722.toInt() else 0xFFFAF8F3.toInt()
  private fun statusColor() = if (darkMode) 0xFF2B352E.toInt() else 0xFFE9E4DA.toInt()
  private fun insetColor() = if (darkMode) 0xFF2B352E.toInt() else 0xFFECE7DD.toInt()
  private fun inkColor() = if (darkMode) 0xFFF0EEE5.toInt() else 0xFF252821.toInt()
  private fun mutedColor() = if (darkMode) 0xFFB7C0B5.toInt() else 0xFF656A60.toInt()
  private fun hintColor() = if (darkMode) 0xFF96958C.toInt() else 0xFF858176.toInt()
  private fun sageColor() = if (darkMode) 0xFFA5B9A3.toInt() else 0xFF708574.toInt()

  private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

  private fun rounded(color: Int, radiusDp: Int): GradientDrawable =
    GradientDrawable().apply { setColor(color); cornerRadius = radiusDp * resources.displayMetrics.density }

  private fun text(value: String, size: Float, bold: Boolean = false): TextView {
    return TextView(this).apply {
      text = value; textSize = size; setTextColor(inkColor())
      if (bold) typeface = Typeface.create("serif", Typeface.NORMAL)
      setPadding(0, 8, 0, 8)
      root.addView(this, matchWidth())
    }
  }

  private fun label(value: String) = TextView(this).apply {
    text = value; textSize = 10.5f; letterSpacing = 0.1f
    setTypeface(null, Typeface.BOLD); setTextColor(sageColor())
    setPadding(0, dp(8), 0, dp(5))
  }

  private fun edit(hintText: String) = EditText(this).apply {
    hint = hintText; textSize = 14f; setSingleLine(false)
    setPadding(16, 13, 16, 13); background = rounded(insetColor(), 14)
    setTextColor(inkColor()); setHintTextColor(hintColor())
    minHeight = 50
  }

  private fun button(title: String, action: () -> Unit) = addButton(root, title, action)

  private fun addButton(parent: LinearLayout, title: String, action: () -> Unit) {
    parent.addView(TextView(this).apply {
      text = "$title     →"; textSize = 14f; gravity = android.view.Gravity.CENTER
      typeface = Typeface.create(typeface, Typeface.BOLD); setTextColor(0xFFFFFCF7.toInt())
      setPadding(16, 15, 16, 15); minHeight = 52
      background = rounded(0xFF96533F.toInt(), 16)
      isClickable = true; isFocusable = true
      setOnClickListener {
        animate().scaleX(0.98f).scaleY(0.98f).setDuration(80).withEndAction {
          animate().scaleX(1f).scaleY(1f).setDuration(120).start()
        }.start()
        action()
      }
    }, matchWidth().apply { bottomMargin = 10; topMargin = 6 })
  }

  private fun matchWidth() = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
    bottomMargin = 10
  }
}
