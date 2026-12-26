const API_BASE = "https://continuum-core.onrender.com";
const SUPABASE_URL = "https://zvpnedbwvgdscoxnsqtu.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_IfnXzc5hURlYkBqoQSYJyg_xvFiBbme";

const $ = (id) => document.getElementById(id);
const status = (message, error = false) => {
  $("status").textContent = message;
  $("status").classList.toggle("error", error);
};
function confirmFlow(message, title = "Review before sending", actionLabel = "Approve and save", cancelLabel = "Go back") {
  return new Promise(resolve => {
    const dialog = document.createElement("dialog");
    dialog.className = "flow-dialog";
    const panel = document.createElement("div");
    panel.className = "flow-dialog-panel";
    const heading = document.createElement("h2");
    heading.id = "flow-dialog-title";
    heading.textContent = title;
    const copy = document.createElement("p");
    copy.id = "flow-dialog-description";
    copy.textContent = message;
    dialog.setAttribute("aria-labelledby", heading.id);
    dialog.setAttribute("aria-describedby", copy.id);
    const previousFocus = document.activeElement;
    const actions = document.createElement("div");
    actions.className = "flow-dialog-actions";
    const cancel = document.createElement("button");
    cancel.className = "secondary";
    cancel.textContent = cancelLabel;
    const approve = document.createElement("button");
    approve.textContent = actionLabel;
    actions.append(cancel, approve);
    panel.append(heading, copy, actions);
    dialog.append(panel);
    document.body.append(dialog);
    let done = false;
    const finish = value => {
      if (done) return;
      done = true;
      dialog.close();
      dialog.remove();
      if (previousFocus && typeof previousFocus.focus === "function") previousFocus.focus();
      resolve(value);
    };
    cancel.addEventListener("click", () => finish(false));
    approve.addEventListener("click", () => finish(true));
    dialog.addEventListener("cancel", event => { event.preventDefault(); finish(false); });
    dialog.showModal();
    cancel.focus();
  });
}

const PLATFORM_HOSTS = {"chatgpt.com":"chatgpt","chat.openai.com":"chatgpt","claude.ai":"claude","gemini.google.com":"gemini"};
const session = chrome.storage.session;
class AuthError extends Error {}

const readSession = () => session.get(["access_token","refresh_token"]);
const saveSession = (value) => session.set({
  access_token:value.access_token,
  ...(value.refresh_token ? {refresh_token:value.refresh_token} : {})
});
// Removes only the tokens, so an expired session does not throw away a draft.
const clearAuth = () => session.remove(["access_token","refresh_token"]);
async function readDeviceId() {
  const data = await chrome.storage.local.get("device_id");
  if (data.device_id) return data.device_id;
  const id = crypto.randomUUID();
  await chrome.storage.local.set({device_id:id});
  return id;
}

async function request(url, options) {
  try { return await fetch(url, options); }
  catch { throw new Error("Couldn’t reach Continuum. Check your connection and try again. You are still signed in."); }
}

let refreshPromise = null;
function refreshSession() {
  refreshPromise ||= (async () => {
    const { refresh_token } = await readSession();
    if (!refresh_token) throw new AuthError("Your session expired. Please sign in again.");
    const response = await request(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
      method:"POST",
      headers:{"Content-Type":"application/json",apikey:SUPABASE_PUBLISHABLE_KEY},
      body:JSON.stringify({refresh_token})
    });
    const payload = await response.json().catch(() => ({}));
    // Only a rejected token ends the session. Server trouble and rate limits do not.
    if ([400,401,403].includes(response.status)) {
      await clearAuth();
      throw new AuthError("Your session expired. Please sign in again.");
    }
    if (!response.ok || !payload.access_token) throw new Error("Couldn’t refresh your session just now. Try again shortly.");
    await saveSession(payload);
  })().finally(() => { refreshPromise = null; });
  return refreshPromise;
}

async function api(path, options = {}, retried = false) {
  const current = await readSession();
  if (!current.access_token) throw new AuthError("Please sign in.");
  const response = await request(API_BASE + path, {
    ...options,
    headers: {"Content-Type":"application/json", Authorization:`Bearer ${current.access_token}`, ...(options.headers || {})}
  });
  if (response.status === 401 && !retried) {
    await refreshSession();
    return api(path, options, true);
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.message || payload.error || `Request failed (${response.status})`);
  return payload;
}

async function signIn(email, password) {
  const response = await request(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method:"POST",
    headers:{"Content-Type":"application/json",apikey:SUPABASE_PUBLISHABLE_KEY},
    body:JSON.stringify({email,password})
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.access_token) throw new Error(payload.msg || payload.message || "Sign-in failed.");
  // Never show one account’s draft to another.
  const { owner } = await session.get("owner");
  if (owner && owner !== payload.user?.id) {
    await session.remove(["draft","incoming"]);
    restoreFields({});
  }
  await session.set({owner:payload.user?.id || ""});
  await saveSession(payload);
}

/* Drafts live in session storage: they survive closing the panel, not closing the browser. */
let sourceUrl = "";
let packWorkspace = "";
function updateCapture() {
  const length = $("capture-text").value.length;
  $("capture-count").textContent = length ? `${length.toLocaleString()} characters` : "Nothing captured";
  if (!length) sourceUrl = "";
  $("source-line").hidden = !sourceUrl;
  $("source-url").textContent = sourceUrl ? `From ${sourceUrl}` : "";
}
function saveDraft() {
  return session.set({draft:{
    capture:$("capture-text").value, platform:$("platform").value, sourceUrl,
    task:$("task").value, target:$("target").value,
    pack:$("pack-content").value, packWorkspace
  }}).catch(() => status("This draft is too large to keep if you close the panel.", true));
}
function restoreFields(draft) {
  $("capture-text").value = draft.capture || "";
  $("platform").value = draft.platform || "other";
  $("task").value = draft.task || "";
  $("target").value = draft.target || "generic";
  $("pack-content").value = draft.pack || "";
  sourceUrl = draft.sourceUrl || "";
  packWorkspace = draft.packWorkspace || "";
  updateCapture();
}
function showPack() {
  $("pack-result").hidden = !($("pack-content").value && packWorkspace === $("workspace").value);
}

function cleanUrl(raw) {
  try {
    const url = new URL(raw);
    if (!["http:","https:"].includes(url.protocol)) return "";
    const clean = url.origin + url.pathname;
    return clean.length <= 500 ? clean : "";
  } catch { return ""; }
}
function applyCapture({text, url}) {
  $("capture-text").value = text.slice(0,100000);
  sourceUrl = cleanUrl(url);
  $("platform").value = (sourceUrl && PLATFORM_HOSTS[new URL(sourceUrl).hostname]) || "other";
  updateCapture();
  status("Selection loaded for review. It has not been uploaded.");
  return saveDraft();
}

// Selections sent from the right-click menu, handled one at a time.
let incomingQueue = Promise.resolve();
function consumeIncoming() {
  incomingQueue = incomingQueue.then(async () => {
    if ($("workspace-panel").hidden) return;
    const { incoming } = await session.get("incoming");
    if (!incoming) return;
    await session.remove("incoming");
    const draft = $("capture-text").value.trim();
    if (draft && draft !== incoming.text.trim() && !await confirmFlow(
      "You have an unsent draft. Replace it with the text you just selected?", "Replace your draft?", "Replace draft", "Keep draft")) return;
    await applyCapture(incoming);
  }).catch(error => status(error.message, true));
  return incomingQueue;
}

async function loadWorkspaces() {
  const result = await api("/api/workspaces");
  const workspaces = result.workspaces || [];
  const { workspace_id } = await chrome.storage.local.get("workspace_id");
  const select = $("workspace");
  select.replaceChildren();
  const remembered = workspaces.some(item => item.id === workspace_id);
  if (!remembered && workspaces.length > 1) select.append(new Option("Choose a project…", ""));
  for (const workspace of workspaces) select.append(new Option(workspace.name, workspace.id));
  if (remembered) select.value = workspace_id;
  if (!workspaces.length) status("No workspaces yet. Create one in the Continuum app, then reopen this panel.", true);
  else status("Connected. Choose a workspace and review any capture before saving.");
}


async function loadCandidates() {
  const workspaceId = $("workspace").value;
  const list = $("candidate-list");
  list.replaceChildren();
  if (!workspaceId) {
    const note = document.createElement("p");
    note.className = "hint";
    note.textContent = "Choose a workspace to review candidates.";
    list.append(note);
    return;
  }
  const result = await api(`/api/workspaces/${encodeURIComponent(workspaceId)}/candidates`);
  if (!result.candidates?.length) {
    const note = document.createElement("p");
    note.className = "hint";
    note.textContent = "No pending candidates. Save a capture to extract suggestions.";
    list.append(note);
    return;
  }
  for (const candidate of result.candidates) {
    const card = document.createElement("article");
    card.className = "candidate";
    const title = document.createElement("h3");
    title.textContent = candidate.title || "Untitled suggestion";
    const description = document.createElement("p");
    description.textContent = candidate.description || "No additional detail.";
    const meta = document.createElement("p");
    meta.className = "hint";
    meta.textContent = `Category: ${candidate.category || "general"} · Status: pending`;
    const actions = document.createElement("div");
    actions.className = "candidate-actions";
    const promote = document.createElement("button");
    promote.className = "secondary";
    promote.type = "button";
    promote.textContent = "Create proposed decision";
    promote.addEventListener("click", async () => {
      promote.disabled = true;
      try {
        await api(`/api/candidates/${encodeURIComponent(candidate.id)}/accept`, {method:"POST",body:"{}"});
        status("Created as a proposed decision. It is not confirmed; confirm it in Continuum when ready.");
        await loadCandidates();
      } catch (error) { fail(error); promote.disabled = false; }
    });
    const dismiss = document.createElement("button");
    dismiss.className = "quiet";
    dismiss.type = "button";
    dismiss.textContent = "Dismiss";
    dismiss.addEventListener("click", async () => {
      if (!await confirmFlow("This removes the suggestion from your pending review queue. It will not be added to project memory.", "Dismiss this suggestion", "Dismiss suggestion")) return;
      dismiss.disabled = true;
      try {
        await api(`/api/candidates/${encodeURIComponent(candidate.id)}/dismiss`, {method:"POST",body:"{}"});
        status("Candidate dismissed.");
        await loadCandidates();
      } catch (error) { fail(error); dismiss.disabled = false; }
    });
    actions.append(promote, dismiss);
    card.append(title, description, meta, actions);
    list.append(card);
  }
}

function showPanel(signedIn) {
  $("login-panel").hidden = signedIn;
  $("workspace-panel").hidden = !signedIn;
}
function fail(error) {
  if (error instanceof AuthError) { showPanel(false); $("retry").hidden = true; }
  status(error.message, true);
}

async function showSignedIn() {
  showPanel(true);
  $("retry").hidden = true;
  try {
    await loadWorkspaces();
    showPack();
    await consumeIncoming();
    if ($("workspace").value) await loadCandidates();
  } catch (error) {
    $("retry").hidden = error instanceof AuthError;
    return fail(error);
  }
  try {
    const device_id = await readDeviceId();
    await api("/api/devices/register", {method:"POST",body:JSON.stringify({device_id,device_name:"Chrome extension",platform:"chrome"})});
  } catch (error) { status("Signed in, but connected-device status could not be updated: " + error.message, true); }
}

$("login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = event.submitter;
  button.disabled = true;
  try {
    status("Signing in…");
    await signIn($("email").value.trim(), $("password").value);
    $("password").value = "";
    await showSignedIn();
  } catch (error) {
    status(error.message, true);
  } finally { button.disabled = false; }
});

$("retry").addEventListener("click", showSignedIn);

$("sign-out").addEventListener("click", async () => {
  await session.clear();
  restoreFields({});
  showPack();
  $("candidate-list").replaceChildren();
  $("retry").hidden = true;
  showPanel(false);
  $("password").value = "";
  status("Signed out.");
});

$("capture-selection").addEventListener("click", async () => {
  try {
    const [tab] = await chrome.tabs.query({active:true,currentWindow:true});
    if (!tab?.id) throw new Error("No active tab found.");
    let result;
    try {
      [result] = await chrome.scripting.executeScript({
        target:{tabId:tab.id},
        func:() => ({text:window.getSelection()?.toString() || "", url:location.href})
      });
    } catch {
      throw new Error("Continuum can’t read this tab yet. Right-click your selection and choose Send to Continuum, or click the toolbar icon on this tab first.");
    }
    if (!result?.result?.text.trim()) throw new Error("Select some text on the page first, then press Capture selected text.");
    await applyCapture(result.result);
  } catch (error) { status(error.message, true); }
});

$("workspace").addEventListener("change", async () => {
  try {
    await chrome.storage.local.set({workspace_id:$("workspace").value});
    showPack();
    await loadCandidates();
  } catch (error) { fail(error); }
});
$("refresh-candidates").addEventListener("click", async () => { try { await loadCandidates(); status("Candidate list refreshed."); } catch (error) { fail(error); } });

$("capture-text").addEventListener("input", () => { updateCapture(); saveDraft(); });
$("task").addEventListener("input", saveDraft);
$("platform").addEventListener("change", saveDraft);
$("target").addEventListener("change", saveDraft);
$("remove-source").addEventListener("click", () => { sourceUrl = ""; updateCapture(); saveDraft(); });

$("save-capture").addEventListener("click", async () => {
  const content = $("capture-text").value.trim();
  const workspace_id = $("workspace").value;
  const source_platform = $("platform").value;
  const source_conversation = sourceUrl;
  if (!workspace_id) return status("Choose a workspace first.", true);
  if (!content) return status("There is no text to save.", true);
  const name = $("workspace").selectedOptions[0].textContent;
  if (!await confirmFlow(`This text will be saved to “${name}” and submitted for extraction. Continuum stores structured results, a content hash${source_conversation ? " and the page address" : ""}, not the raw text. Do not include passwords or secrets.`, "Approve this capture")) return;
  $("save-capture").disabled = true;
  try {
    const result = await api("/api/ingest", {
      method:"POST",
      headers:{"Idempotency-Key":crypto.randomUUID()},
      body:JSON.stringify({consent:true,workspace_id,source_platform,content,
        ...(source_conversation ? {source_conversation} : {}),
        metadata:{capture_method:"user_selected_text",client_version:chrome.runtime.getManifest().version}})
    });
    if ($("capture-text").value.trim() === content) {
      $("capture-text").value = "";
      updateCapture();
      await saveDraft();
    }
    status(`Saved. ${result.candidate_count || 0} candidate(s) found. Review each suggestion below.`);
    await loadCandidates();
  } catch (error) { fail(error); }
  finally { $("save-capture").disabled = false; }
});

$("build-pack").addEventListener("click", async () => {
  const workspace_id = $("workspace").value;
  const task = $("task").value.trim();
  if (!workspace_id || !task) return status("Choose a workspace and describe the task.", true);
  $("build-pack").disabled = true;
  try {
    const result = await api("/api/context/pack", {method:"POST",body:JSON.stringify({workspace_id,task,target_platform:$("target").value})});
    $("pack-content").value = formatContextPack(result.content);
    packWorkspace = workspace_id;
    showPack();
    await saveDraft();
    status("Context pack generated. Review it before pasting it into another AI assistant.");
  } catch (error) { fail(error); }
  finally { $("build-pack").disabled = false; }
});

$("copy-pack").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText($("pack-content").value);
    status("Context pack copied.");
  } catch {
    status("Clipboard access was blocked. Select and copy the context pack manually.", true);
  }
});

(async () => {
  const stored = await session.get(["access_token","draft"]);
  restoreFields(stored.draft || {});
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "session" && changes.incoming?.newValue) consumeIncoming();
  });
  if (stored.access_token) await showSignedIn();
})();
