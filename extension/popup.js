const API_BASE = "https://continuum-core.onrender.com";
const SUPABASE_URL = "https://zvpnedbwvgdscoxnsqtu.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_IfnXzc5hURlYkBqoQSYJyg_xvFiBbme";

const $ = (id) => document.getElementById(id);
const status = (message, error = false) => {
  $("status").textContent = message;
  $("status").classList.toggle("error", error);
};
function confirmFlow(message, title = "Review before sending", actionLabel = "Approve and save") {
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
    cancel.textContent = "Go back";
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

const readSession = () => new Promise((resolve) => chrome.storage.session.get(["access_token","refresh_token"], resolve));
const saveSession = (session) => new Promise((resolve) => chrome.storage.session.set({
  access_token:session.access_token,
  ...(session.refresh_token ? {refresh_token:session.refresh_token} : {})
}, resolve));
const clearSession = () => new Promise((resolve) => chrome.storage.session.clear(resolve));
const readDeviceId = () => new Promise((resolve) => chrome.storage.local.get(["device_id"], (data) => {
  if (data.device_id) return resolve(data.device_id);
  const id = crypto.randomUUID();
  chrome.storage.local.set({device_id:id}, () => resolve(id));
}));
let refreshPromise = null;

async function refreshSession() {
  const session = await readSession();
  if (!session.refresh_token) throw new Error("Your session expired. Please sign in again.");
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
        method:"POST",
        headers:{"Content-Type":"application/json","apikey":SUPABASE_PUBLISHABLE_KEY},
        body:JSON.stringify({refresh_token:session.refresh_token})
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.access_token) {
        await clearSession();
        throw new Error("Your session expired. Please sign in again.");
      }
      await saveSession(payload);
    })().finally(() => { refreshPromise = null; });
  }
  return refreshPromise;
}

async function api(path, options = {}, retried = false) {
  const session = await readSession();
  const usedToken = session.access_token;
  const response = await fetch(API_BASE + path, {
    ...options,
    headers: {
      "Content-Type":"application/json",
      ...(usedToken ? {Authorization:`Bearer ${usedToken}`} : {}),
      ...(options.headers || {})
    }
  });
  if (response.status === 401 && !retried && session.refresh_token) {
    const latest = await readSession();
    if (latest.access_token === usedToken) await refreshSession();
    return api(path, options, true);
  }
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
      } catch (error) { status(error.message, true); promote.disabled = false; }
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
      } catch (error) { status(error.message, true); dismiss.disabled = false; }
    });
    actions.append(promote, dismiss);
    card.append(title, description, meta, actions);
    list.append(card);
  }
}

async function showSignedIn() {
  $("login-panel").hidden = true;
  $("workspace-panel").hidden = false;
  await loadWorkspaces();
  try {
    const device_id = await readDeviceId();
    await api("/api/devices/register", {method:"POST",body:JSON.stringify({device_id,device_name:"Chrome extension",platform:"chrome"})});
  } catch (error) { status("Signed in, but connected-device status could not be updated: " + error.message, true); }
  if ($("workspace").value) await loadCandidates();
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

$("workspace").addEventListener("change", async () => { try { await loadCandidates(); } catch (error) { status(error.message, true); } });
$("refresh-candidates").addEventListener("click", async () => { try { await loadCandidates(); status("Candidate list refreshed."); } catch (error) { status(error.message, true); } });

$("capture-text").addEventListener("input", () => {
  $("capture-count").textContent = $("capture-text").value ? `${$("capture-text").value.length.toLocaleString()} characters` : "Nothing captured";
});

$("save-capture").addEventListener("click", async () => {
  const content = $("capture-text").value.trim();
  const workspace_id = $("workspace").value;
  if (!workspace_id) return status("Choose a workspace first.", true);
  if (!content) return status("There is no text to save.", true);
  if (!await confirmFlow("Only this text excerpt will be submitted for extraction. Continuum stores structured results and a content hash, not the raw excerpt. Do not include passwords or secrets.", "Approve this capture")) return;
  $("save-capture").disabled = true;
  try {
    const result = await api("/api/ingest", {
      method:"POST",
      headers:{"Idempotency-Key":crypto.randomUUID()},
      body:JSON.stringify({consent:true,workspace_id,source_platform:$("platform").value,content,metadata:{capture_method:"user_selected_text",client_version:"0.1.0"}})
    });
    $("capture-text").value = "";
    $("capture-count").textContent = "Nothing captured";
    status(`Saved. ${result.candidate_count || 0} candidate(s) found. Review each suggestion below.`);
    await loadCandidates();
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
  try {
    await navigator.clipboard.writeText($("pack-content").value);
    status("Context pack copied.");
  } catch {
    status("Clipboard access was blocked. Select and copy the context pack manually.", true);
  }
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
