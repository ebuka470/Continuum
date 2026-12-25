const API_BASE = "https://continuum-core.onrender.com";
const SUPABASE_URL = "https://zvpnedbwvgdscoxnsqtu.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_IfnXzc5hURlYkBqoQSYJyg_xvFiBbme";

const $ = (id) => document.getElementById(id);
const status = (message, error = false) => {
  $("status").textContent = message;
  $("status").classList.toggle("error", error);
};
const readSession = () => new Promise((resolve) => chrome.storage.session.get(["access_token"], resolve));
const saveSession = (session) => new Promise((resolve) => chrome.storage.session.set({access_token:session.access_token}, resolve));
const clearSession = () => new Promise((resolve) => chrome.storage.session.clear(resolve));

async function api(path, options = {}) {
  const {access_token} = await readSession();
  const response = await fetch(API_BASE + path, {
    ...options,
    headers: {
      "Content-Type":"application/json",
      ...(access_token ? {Authorization:`Bearer ${access_token}`} : {}),
      ...(options.headers || {})
    }
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.message || payload.error || `Request failed (${response.status})`);
  return payload;
}

async function signIn(email, password) {
  const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method:"POST",
    headers:{"Content-Type":"application/json","apikey":SUPABASE_PUBLISHABLE_KEY},
    body:JSON.stringify({email,password})
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.access_token) throw new Error(payload.msg || payload.message || "Sign-in failed.");
  await saveSession(payload);
}

async function loadWorkspaces() {
  const result = await api("/api/workspaces");
  const select = $("workspace");
  select.replaceChildren();
  for (const workspace of result.workspaces || []) {
    const option = document.createElement("option");
    option.value = workspace.id;
    option.textContent = workspace.name;
    select.append(option);
  }
  if (!select.options.length) status("No workspaces yet. Create one in the Continuum app, then reopen this extension.", true);
  else status("Connected. Choose a workspace and review any capture before saving.");
}

async function showSignedIn() {
  $("login-panel").hidden = true;
  $("workspace-panel").hidden = false;
  await loadWorkspaces();
}

$("login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = event.submitter;
  button.disabled = true;
  try {
    status("Signing in…");
    await signIn($("email").value.trim(), $("password").value);
    await showSignedIn();
  } catch (error) {
    await clearSession();
    status(error.message, true);
  } finally { button.disabled = false; }
});

$("sign-out").addEventListener("click", async () => {
  await clearSession();
  $("workspace-panel").hidden = true;
  $("login-panel").hidden = false;
  $("password").value = "";
  status("Signed out.");
});

$("capture-selection").addEventListener("click", async () => {
  try {
    const [tab] = await chrome.tabs.query({active:true,currentWindow:true});
    if (!tab?.id) throw new Error("No active tab found.");
    const [result] = await chrome.scripting.executeScript({
      target:{tabId:tab.id},
      func:() => window.getSelection()?.toString() || ""
    });
    const selected = result?.result || "";
    if (!selected.trim()) throw new Error("Select some text on the page first, then press Capture selected text.");
    $("capture-text").value = selected.slice(0,100000);
    $("capture-count").textContent = `${$("capture-text").value.length.toLocaleString()} characters`;
    status("Selection loaded for review. It has not been uploaded.");
  } catch (error) { status(error.message, true); }
});

$("capture-text").addEventListener("input", () => {
  $("capture-count").textContent = $("capture-text").value ? `${$("capture-text").value.length.toLocaleString()} characters` : "Nothing captured";
});

$("save-capture").addEventListener("click", async () => {
  const content = $("capture-text").value.trim();
  const workspace_id = $("workspace").value;
  if (!workspace_id) return status("Choose a workspace first.", true);
  if (!content) return status("There is no text to save.", true);
  if (!confirm("Save this reviewed text to Continuum? The raw conversation text is not retained by the server; only extracted structured context and metadata are stored.")) return;
  $("save-capture").disabled = true;
  try {
    const result = await api("/api/ingest", {
      method:"POST",
      headers:{"Idempotency-Key":crypto.randomUUID()},
      body:JSON.stringify({consent:true,workspace_id,source_platform:$("platform").value,content,metadata:{capture_method:"user_selected_text",client_version:"0.1.0"}})
    });
    $("capture-text").value = "";
    $("capture-count").textContent = "Nothing captured";
    status(`Saved. ${result.candidate_count || 0} decision candidate(s) found. Review them in Continuum before accepting.`);
  } catch (error) { status(error.message, true); }
  finally { $("save-capture").disabled = false; }
});

$("build-pack").addEventListener("click", async () => {
  const workspace_id = $("workspace").value;
  const task = $("task").value.trim();
  if (!workspace_id || !task) return status("Choose a workspace and describe the task.", true);
  $("build-pack").disabled = true;
  try {
    const result = await api("/api/context/pack", {method:"POST",body:JSON.stringify({workspace_id,task,target_platform:$("target").value})});
    const content = typeof result.content === "string" ? result.content : JSON.stringify(result.content,null,2);
    $("pack-content").value = content;
    $("pack-result").hidden = false;
    status("Context pack generated. Review it before pasting it into another AI assistant.");
  } catch (error) { status(error.message, true); }
  finally { $("build-pack").disabled = false; }
});

$("copy-pack").addEventListener("click", async () => {
  await navigator.clipboard.writeText($("pack-content").value);
  status("Context pack copied.");
});

(async () => {
  if (SUPABASE_PUBLISHABLE_KEY === "REPLACE_WITH_SUPABASE_PUBLISHABLE_KEY") {
    status("Setup required: add the Supabase publishable key to extension/popup.js before loading the extension.", true);
    return;
  }
  const session = await readSession();
  if (session.access_token) {
    try { await showSignedIn(); }
    catch (error) { await clearSession(); $("login-panel").hidden = false; $("workspace-panel").hidden = true; status(error.message, true); }
  }
})();
