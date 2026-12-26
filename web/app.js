const API = "";
const SUPABASE_URL = "https://zvpnedbwvgdscoxnsqtu.supabase.co";
const SUPABASE_KEY = "sb_publishable_IfnXzc5hURlYkBqoQSYJyg_xvFiBbme";
const $ = (id) => document.getElementById(id);
const SESSION_KEY = "continuum_refresh_token";
let token = null;
let refreshToken = (() => { try { return sessionStorage.getItem(SESSION_KEY); } catch { return null; } })();
let refreshPromise = null;
let currentDecisions = [];
let currentCandidates = [];
let resolvedSharedLink = null;
function persistSession() { try { if (refreshToken) sessionStorage.setItem(SESSION_KEY, refreshToken); else sessionStorage.removeItem(SESSION_KEY); } catch {} }
function clearSessionState() { token = null; refreshToken = null; persistSession(); }
let workspaceId = null;
let toastTimer;

function notify(message, error = false) {
  const el = $("toast");
  el.textContent = message;
  el.style.background = error ? "var(--red)" : "var(--nav)";
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 3200);
}
function node(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined && text !== null) el.textContent = String(text);
  return el;
}
function empty(target, message) { target.replaceChildren(node("p", "empty", message)); }
function recordTimestamp(item) {
  for (const key of ["updated_at","created_at","changed_at","resolved_at","last_seen_at","timestamp"]) {
    const value=item?.[key]; if(value && Number.isFinite(Date.parse(value))) return Date.parse(value);
  }
  return 0;
}
function sortRecent(items) { return [...(items || [])].sort((a,b)=>recordTimestamp(b)-recordTimestamp(a)); }
function openRecordDetails(item, category) {
  const dialog=node("dialog","profile-dialog record-detail-dialog");
  const panel=node("div","profile-dialog-panel");
  panel.append(node("p","eyebrow",category.toUpperCase()),node("h2","",item.title || item.question || item.name || "Memory record"));
  const fields=[
    ["Status",item.status],["Description",item.description],["Reason",item.reason],
    ["Constraint type",item.is_hard===true?"Hard constraint":item.is_hard===false?"Soft constraint":""],
    ["Category",item.category],["Context",item.context],["Source",item.source_platform],
    ["Created",item.created_at],["Last updated",item.updated_at],["Version",item.version]
  ];
  for(const [label,value] of fields) if(value!==undefined && value!==null && String(value).trim()!=="") {
    const section=node("section","record-detail-field");
    section.append(node("strong","",label),node("p","",["Created","Last updated"].includes(label) && Number.isFinite(Date.parse(value))?new Date(value).toLocaleString():String(value)));
    panel.append(section);
  }
  const close=node("button","primary","Done");close.type="button";
  const actions=node("div","profile-dialog-actions");actions.append(close);panel.append(actions);dialog.append(panel);
  document.body.append(dialog);dialog.addEventListener("close",()=>dialog.remove(),{once:true});
  close.addEventListener("click",()=>dialog.close());dialog.showModal();close.focus();
}

function confirmFlow(message, title = "Confirm this change", actionLabel = "Continue") {
  return new Promise(resolve => {
    const dialog = node("dialog", "flow-dialog");
    const panel = node("div", "flow-dialog-panel");
    const kicker = node("p", "eyebrow", "YOUR APPROVAL");
    const heading = node("h2", "", title);
    heading.id = "flow-dialog-title";
    const copy = node("p", "muted", message);
    copy.id = "flow-dialog-description";
    dialog.setAttribute("aria-labelledby", heading.id);
    dialog.setAttribute("aria-describedby", copy.id);
    const previousFocus = document.activeElement;
    const actions = node("div", "flow-dialog-actions");
    const cancel = node("button", "quiet", "Go back");
    const approve = node("button", "primary", actionLabel);
    cancel.type = approve.type = "button";
    actions.append(cancel, approve);
    panel.append(kicker, heading, copy, actions);
    dialog.append(panel);
    document.body.append(dialog);
    let settled = false;
    const finish = value => {
      if (settled) return;
      settled = true;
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


function packRecord(record) {
  if (!record || typeof record !== "object") return String(record ?? "");
  const title = record.title || record.question || record.name || "Untitled item";
  const details = [record.description, record.context, record.reason].filter(Boolean);
  const status = record.status ? " [" + record.status + "]" : "";
  const metadata = [record.category, record.is_hard === true ? "hard constraint" : "", record.source_platform ? "source: " + record.source_platform : ""].filter(Boolean);
  return "- **" + title + "**" + status + (metadata.length ? " (" + metadata.join(" · ") + ")" : "") + (details.length ? "\n  " + details.join(" — ") : "");
}
function formatContextPack(pack) {
  const lines = [
    "# " + (pack.workspace?.name || "Project") + " — Context handoff",
    "",
    "> Prepared by Continuum for " + (pack.target_platform || "any assistant") + ". This is project context, not permission to change project state.",
    "",
    "**Current task:** " + (pack.current_task || "Not specified"),
    "**Workspace state version:** " + (pack.workspace?.state_version ?? "Unknown"),
    "",
    "## Project purpose",
    pack.workspace?.goal || pack.workspace?.description || pack.purpose || "No project purpose recorded.",
    "",
    "## Confirmed decisions",
    ...(pack.confirmed_decisions?.length ? pack.confirmed_decisions.map(packRecord) : ["- None recorded."]),
    "",
    "## Relevant project context",
    ...(pack.relevant_project_items?.length ? pack.relevant_project_items.map(packRecord) : ["- No additional relevant items selected."]),
    "",
    "## Unresolved questions",
    ...(pack.unresolved_questions?.length ? pack.unresolved_questions.map(packRecord) : ["- None currently open."]),
    "",
    "## Rejected alternatives",
    ...(pack.rejected_alternatives?.length ? pack.rejected_alternatives.map(packRecord) : ["- None recorded."]),
    "",
    "## Implementation state",
    ...(pack.implementation_state?.length ? pack.implementation_state.map(packRecord) : ["- No implementation items recorded."]),
    "",
    "## Working rules",
    ...(pack.operating_rules || []).map(rule => "- " + rule),
    "",
    "## Why these records were included",
    pack.provenance?.selection_method || "Selection details are unavailable for this snapshot.",
    ...(pack.provenance?.records?.length ? pack.provenance.records.map(source => "- " + source.label + " — " + source.source_table + " · " + source.record_id + " · " + source.reason) : ["- Source-level manifest unavailable for this snapshot."]),
    "",
    "## Provenance",
    pack.provenance_note || "Check the source records before making consequential changes.",
    "",
    "---",
    "Continue the task while preserving confirmed decisions and constraints. If new information conflicts with this context, explain the conflict and ask before changing project state."
  ];
  return lines.join("\n");
}

/* Appearance preference: follow the operating system until the user chooses a theme. */
const themePreference = (() => { try { return localStorage.getItem("continuum_theme"); } catch { return null; } })();
function applyTheme(theme) {
  const selected = theme === "light" || theme === "dark" ? theme : (window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  document.documentElement.dataset.theme = selected;
  const themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor) themeColor.content = selected === "dark" ? "#1e201e" : "#f4f1eb";
  const button = $("theme-toggle");
  if (button) {
    button.querySelector(".theme-glyph").textContent = selected === "dark" ? "☼" : "◐";
    button.querySelector(".theme-label").textContent = selected === "dark" ? "Dark" : "Light";
    button.setAttribute("aria-label", "Switch to " + (selected === "dark" ? "light" : "dark") + " theme");
  }
}
applyTheme(themePreference);

function pill(status) { return node("span", "pill " + String(status || "").toLowerCase(), status || "unknown"); }

async function refreshSession() {
  if (!refreshToken) throw new Error("Your session expired. Please sign in again.");
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const response = await fetch(SUPABASE_URL + "/auth/v1/token?grant_type=refresh_token", {
        method:"POST",
        headers:{"Content-Type":"application/json", apikey:SUPABASE_KEY},
        body:JSON.stringify({refresh_token:refreshToken})
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.access_token) {
        clearSessionState();
        throw new Error("Your session expired. Please sign in again.");
      }
      token = data.access_token;
      refreshToken = data.refresh_token || refreshToken;
      persistSession();
    })().finally(() => { refreshPromise = null; });
  }
  return refreshPromise;
}
function getWebDeviceId() {
  let id = localStorage.getItem("continuum_device_id");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("continuum_device_id", id);
  }
  return id;
}
async function registerDevice() {
  return api("/api/devices/register", {
    method:"POST",
    body:JSON.stringify({device_id:getWebDeviceId(),device_name:"Web dashboard",platform:"web"})
  });
}
async function api(path, options = {}, retried = false) {
  const usedToken = token;
  const response = await fetch(API + path, {
    ...options,
    headers: { "Content-Type":"application/json", ...(usedToken ? {Authorization:"Bearer " + usedToken} : {}), ...(options.headers || {}) }
  });
  if (response.status === 401 && !retried && refreshToken) {
    if (token === usedToken) await refreshSession();
    return api(path, options, true);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = data.message || data.msg || data.error_description || data.error || data.code;
    const message = typeof detail === "string" ? detail : "Request failed (" + response.status + ")";
    throw new Error(message);
  }
  return data;
}
async function signIn(email, password) {
  const data = await api("/api/auth/signin", {
    method:"POST", body:JSON.stringify({email,password})
  });
  if (!data.access_token) throw new Error(data.msg || data.message || "Sign-in failed.");
  token = data.access_token;
  refreshToken = data.refresh_token || null;
  persistSession();
}
async function signUp(email,password) {
  const data = await api("/api/auth/signup", {
    method:"POST", body:JSON.stringify({email,password})
  });
  if (data.access_token) {
    token = data.access_token;
    refreshToken = data.refresh_token || null;
    persistSession();
    return true;
  }
  return false;
}
function setAuthMode(mode){authMode=mode;const signup=mode==="signup";$("password").minLength=signup?8:1;$("forgot-password").hidden=signup;$("auth-title").textContent=signup?"Create your account":"Welcome back";$("auth-subtitle").textContent=signup?"Start with your email and a password.":"Sign in to continue to your workspace.";$("auth-submit").textContent=signup?"Create account":"Sign in";$("password").autocomplete=signup?"new-password":"current-password";$("signin-tab").classList.toggle("active",!signup);$("signup-tab").classList.toggle("active",signup);$("signin-tab").setAttribute("aria-selected",String(!signup));$("signup-tab").setAttribute("aria-selected",String(signup));$("auth-footnote").replaceChildren(document.createTextNode(signup?"Already have an account? ":"New to Continuum? "));const link=node("button","inline-link",signup?"Sign in":"Create an account");link.type="button";link.addEventListener("click",()=>setAuthMode(signup?"signin":"signup"));$("auth-footnote").append(link);$("login-error").textContent="";}
function sessionProfile() {
  try {
    const payload = token ? JSON.parse(atob(token.split(".")[1].replace(/-/g,"+").replace(/_/g,"/"))) : {};
    const email = payload.email || "";
    const name = payload.user_metadata?.full_name || payload.user_metadata?.name || payload.name || "";
    const initials = name.trim().split(/\s+/).filter(Boolean).map(part=>part[0]).slice(0,2).join("").toUpperCase() || email.split("@")[0].slice(0,2).toUpperCase() || "U";
    return {email,name,initials};
  } catch { return {email:"",name:"",initials:"U"}; }
}
function syncProfileMenu() {
  const profile=sessionProfile();
  $("profile-initials").textContent=profile.initials;
  $("profile-name").textContent=profile.name || "Your account";
  $("profile-email").textContent=profile.email;
  $("profile-theme-label").textContent=document.documentElement.dataset.theme==="dark"?"Dark":"Light";
}
function signedIn(show) {
  $("session-restore-view").hidden = true;
  $("login-view").hidden = show;
  $("app-view").hidden = !show;
  $("sign-out").hidden = !show;
  $("profile-menu-wrap").hidden = !show;
  $("connection-state").textContent = show ? "Connected securely" : "Not connected";
  if(show)syncProfileMenu();
}
async function loadWorkspaces(){const result=await api("/api/workspaces");const select=$("workspace-select");select.replaceChildren();for(const workspace of result.workspaces||[]){const option=node("option","",workspace.name);option.value=workspace.id;select.append(option);}select.disabled=!select.options.length;const profileSelect=$("profile-workspace-select");profileSelect.replaceChildren();for(const workspace of result.workspaces||[]){const option=node("option","",workspace.name);option.value=workspace.id;profileSelect.append(option);}profileSelect.disabled=!profileSelect.options.length;const sections=document.querySelectorAll("#app-view > .home-start, #app-view > .section-grid, #app-view > .section-panel");if(!select.options.length){workspaceId=null;$("page-title").textContent="Create your first workspace";$("onboarding-view").hidden=false;$("overview").hidden=true;sections.forEach(el=>el.hidden=true);return;}$("onboarding-view").hidden=true;$("overview").hidden=false;sections.forEach(el=>el.hidden=false);workspaceId=select.value;profileSelect.value=workspaceId;await refreshWorkspace();if(window.continuumNavigate)window.continuumNavigate(location.hash.slice(1)||"overview");}
async function refreshWorkspace() {
  if (!workspaceId) return;
  const result = await api("/api/workspaces/" + encodeURIComponent(workspaceId) + "/state");
  const w = result.workspace;
  $("workspace-name").textContent = w.name;
  $("workspace-goal").textContent = w.goal || w.description || "No project goal has been added yet.";
  $("state-version").textContent = "STATE V" + w.state_version;
  const decisions = result.decisions || [];
  currentDecisions = decisions;
  $("stat-confirmed").textContent = decisions.filter(x => x.status === "confirmed").length;
  $("stat-proposed").textContent = decisions.filter(x => x.status === "proposed").length;
  $("stat-questions").textContent = (result.open_questions || []).filter(x => x.status === "open").length;
  $("stat-drift").textContent = (result.drift_alerts || []).length;
  renderDecisions(decisions);
  renderMemoryFeed(result);
  renderWorkspaceMap(w, result);
  renderAttention(decisions, result.open_questions || [], result.drift_alerts || []);
  renderRecords("constraint-list", result.constraints, x => x.title, x => x.description);
  renderRecords("rejected-list", result.rejected_options, x => x.title, x => (x.reason || x.description));
  renderQuestions(result.open_questions || []);
  renderImplementation(result.implementation_state || []);
  renderDrift(result.drift_alerts || []);
  void Promise.all([loadCandidates(), loadHistory(), loadDevices(), loadConnections(), loadContextPacks()])
    .then(()=>renderDrift(result.drift_alerts || []))
    .catch(error=>notify("Some workspace details are still loading: "+error.message,true));
}

function renderWorkspaceMap(workspace, state) {
  const target = $("workspace-map");
  if (!target) return;
  target.replaceChildren();

  const hub = node("div", "map-hub");
  const hubCopy = node("div", "map-hub-copy");
  hubCopy.append(node("span", "map-kicker", "ACTIVE WORKSPACE"), node("strong", "", workspace.name || "Workspace"));
  hub.append(hubCopy, node("span", "map-version", "STATE V" + (workspace.state_version ?? "—")));
  target.append(hub);

  const groups = [
    {key:"decisions", title:"Decisions", note:"confirmed and proposed"},
    {key:"constraints", title:"Constraints", note:"project boundaries"},
    {key:"open_questions", title:"Open questions", note:"items awaiting resolution"},
    {key:"rejected_options", title:"Rejected options", note:"alternatives retained for context"},
    {key:"implementation_state", title:"Implementation", note:"work in progress"},
    {key:"drift_alerts", title:"Drift alerts", note:"open conflicts to review"}
  ];
  const grid = node("div", "map-groups");
  for (const group of groups) {
    const items = Array.isArray(state[group.key]) ? state[group.key] : [];
    const card = node("article", "map-node");
    const head = node("div", "map-node-head");
    head.append(node("h3", "", group.title), node("span", "map-count", String(items.length)));
    card.append(head, node("p", "map-node-note", group.note));
    if (!items.length) {
      card.append(node("p", "map-empty", "No records yet"));
    } else {
      const samples = node("ul", "map-samples");
      for (const item of items.slice(0, 2)) {
        const title = item.title || item.question || item.name || "Untitled record";
        const status = item.status ? " · " + item.status : "";
        samples.append(node("li", "", title + status));
      }
      card.append(samples);
      if (items.length > 2) card.append(node("p", "map-more", "+" + (items.length - 2) + " more records"));
    }
    grid.append(card);
  }
  target.append(grid);
}

function renderAttention(decisions, questions, drift) {
  const target = $("attention-list");
  const count = $("attention-count");
  const items = [
    ...decisions.filter(item => item.status === "proposed").map(item => ({title:item.title,detail:"Decision proposal · awaiting your review",href:"#decisions",action:"Review decisions",tone:"proposal"})),
    ...drift.map(item => ({title:item.category + " conflict",detail:item.explanation || item.description || "A possible conflict needs your judgement.",href:"#drift",action:"Review conflict",tone:"conflict"})),
    ...questions.filter(item => item.status === "open").map(item => ({title:item.question,detail:"Open project question",href:"#project-state",action:"Review questions",tone:"question"}))
  ];
  count.textContent = items.length + (items.length === 1 ? " item" : " items");
  target.replaceChildren();
  if (!items.length) {
    const calm = node("div","attention-clear");
    calm.append(node("span","attention-check","✓"),node("p","","Nothing is waiting on you. Your project state is up to date."));
    target.append(calm);
    return;
  }
  for (const item of items.slice(0,5)) {
    const row = node("article","attention-item " + item.tone);
    const copy = node("div","attention-copy");
    copy.append(node("h3","",item.title),node("p","",item.detail));
    const link = node("a","attention-link",item.action);
    link.href = item.href;
    link.addEventListener("click",() => {
      document.querySelectorAll(".sidebar nav a").forEach(a => {
        const active = a.getAttribute("href") === item.href;
        a.classList.toggle("active",active);
        if(active)a.setAttribute("aria-current","location");else a.removeAttribute("aria-current");
      });
    });
    row.append(copy,link);target.append(row);
  }
  if(items.length>5)target.append(node("p","attention-more",(items.length-5)+" more items are listed in their sections below."));
}

function renderMemoryFeed(state) {
  const target=$("memory-feed-list");if(!target)return;target.replaceChildren();
  const groups=[
    ["decisions","Decision"],["constraints","Constraint"],["rejected_options","Rejected alternative"],
    ["open_questions","Open question"],["implementation_state","Implementation"],["drift_alerts","Drift alert"]
  ];
  const records=sortRecent(groups.flatMap(([key,kind])=>(Array.isArray(state[key])?state[key]:[]).map(item=>({...item,_memoryKind:kind}))));
  if(!records.length)return empty(target,"Your project memory will appear here as records are added.");
  for(const item of records){
    const row=node("article","memory-feed-item");
    const copy=node("div","memory-feed-copy");
    copy.append(node("span","memory-feed-kind",item._memoryKind),node("h3","",item.title||item.question||item.name||"Untitled record"));
    const detail=item.description||item.context||item.reason||item.explanation||"No additional detail recorded.";
    copy.append(node("p","",detail));
    const meta=node("span","memory-feed-time",item.updated_at||item.created_at||item.changed_at?new Date(item.updated_at||item.created_at||item.changed_at).toLocaleString():"Date unavailable");
    const status=node("span","pill",item.status||"recorded");
    const open=node("button","quiet memory-feed-open","View details");open.type="button";open.addEventListener("click",()=>openRecordDetails(item,item._memoryKind));
    row.append(copy,meta,status,open);target.append(row);
  }
}
function renderRecords(id, items, title, description) {
  const target = $(id); target.replaceChildren();
  if (!items?.length) return empty(target, "Nothing recorded here yet.");
  for (const item of sortRecent(items)) {
    const card = node("article","record");
    const top = node("div","record-top");
    const open=node("button","record-open",title(item));open.type="button";
    open.addEventListener("click",()=>openRecordDetails(item,id.replace("-list","")));
    top.append(open);
    if (item.is_hard !== undefined) top.append(pill(item.is_hard ? "hard" : "soft"));
    card.append(top);
    if (description(item)) card.append(node("p","",description(item)));
    const view=node("button","quiet record-view","View details");view.type="button";view.addEventListener("click",()=>openRecordDetails(item,id.replace("-list","")));
    card.append(view);target.append(card);
  }
}
function renderDecisions(items) {
  const target = $("decision-list"); target.replaceChildren();
  if (!items.length) return empty(target,"No decisions yet. Propose the first one.");
  for (const item of sortRecent(items)) {
    const card = node("article","record");
    const top = node("div","record-top");
    const title = node("button","record-open",item.title);title.type="button";
    title.addEventListener("click",()=>openRecordDetails(item,"decision"));
    top.append(title,pill(item.status));
    card.append(top);
    if (item.description) card.append(node("p","",item.description));
    if (item.reason) card.append(node("p","status-note","Reason: " + item.reason));
    if (item.status === "proposed") {
      const actions = node("div","record-actions");
      const confirm = node("button","secondary","Confirm decision");
      const reject = node("button","quiet","Reject");
      confirm.addEventListener("click", async () => {
        if (!await confirmFlow("This moves the proposal into confirmed project memory. You can supersede it later, and its history will remain available.", "Confirm this decision", "Confirm decision")) return;
        confirm.disabled = true;
        try { await api("/api/decisions/" + item.id + "/confirm",{method:"POST",body:"{}"}); notify("Decision confirmed."); await refreshWorkspace(); }
        catch(e){notify(e.message,true);confirm.disabled=false;}
      });
      reject.addEventListener("click", async () => {
        if (!await confirmFlow("This marks the proposal as rejected. It remains in the project record and will not become an active decision.", "Reject this proposal", "Reject proposal")) return;
        reject.disabled = true;
        try { await api("/api/decisions/" + item.id + "/reject",{method:"POST",body:"{}"}); notify("Proposal rejected."); await refreshWorkspace(); }
        catch(e){notify(e.message,true);reject.disabled=false;}
      });
      actions.append(confirm,reject); card.append(actions);
    } else if (item.status === "confirmed") {
      const actions = node("div","record-actions");
      const supersede = node("button","quiet","Supersede");
      supersede.addEventListener("click", () => {
        supersede.disabled = true;
        const form = node("form","inline-form");
        const titleLabel = node("label","","Replacement decision");
        const titleInput = document.createElement("input");
        titleInput.required = true;
        titleInput.maxLength = 240;
        titleInput.value = item.title;
        titleLabel.append(titleInput);
        const descriptionLabel = node("label","","Replacement details");
        const descriptionInput = document.createElement("textarea");
        descriptionInput.rows = 2;
        descriptionInput.maxLength = 12000;
        descriptionInput.value = item.description || "";
        descriptionLabel.append(descriptionInput);
        const reasonLabel = node("label","","Why is this decision changing?");
        const reasonInput = document.createElement("input");
        reasonInput.required = true;
        reasonInput.maxLength = 4000;
        reasonLabel.append(reasonInput);
        const submit = node("button","primary","Create confirmed successor");
        submit.type = "submit";
        const cancel = node("button","quiet","Cancel");
        cancel.type = "button";
        cancel.addEventListener("click", () => { form.remove(); supersede.disabled = false; });
        form.append(titleLabel,descriptionLabel,reasonLabel,submit,cancel);
        form.addEventListener("submit", async event => {
          event.preventDefault();
          if (!await confirmFlow("This creates a new confirmed decision and marks the current decision as superseded. The current record remains in the history.", "Confirm successor decision")) return;
          submit.disabled = true;
          try {
            await api("/api/decisions/" + item.id + "/supersede", {
              method:"POST",
              body:JSON.stringify({
                title:titleInput.value.trim(),
                description:descriptionInput.value,
                category:item.category || "general",
                source_platform:"user",
                reason:reasonInput.value.trim()
              })
            });
            notify("Decision superseded. The successor is now confirmed.");
            await refreshWorkspace();
          } catch(error) { notify(error.message,true); submit.disabled = false; }
        });
        card.append(form);
      });
      actions.append(supersede);
      card.append(actions);
    }
    target.append(card);
  }
}
async function loadCandidates() {
  if (!workspaceId) return;
  const result = await api("/api/workspaces/" + encodeURIComponent(workspaceId) + "/candidates");
  currentCandidates = result.candidates || [];
  const target = $("candidate-list"); target.replaceChildren();
  if (!result.candidates?.length) return empty(target,"No pending suggestions.");
  for (const item of result.candidates) {
    const card = node("article","record");
    const top = node("div","record-top"); top.append(node("h3","",item.title),pill("pending")); card.append(top);
    if (item.description) card.append(node("p","",item.description));
    const actions = node("div","record-actions");
    const accept = node("button","secondary","Create proposed decision");
    const dismiss = node("button","quiet","Dismiss");
    accept.addEventListener("click", async () => { accept.disabled=true; try { await api("/api/candidates/"+item.id+"/accept",{method:"POST",body:"{}"}); notify("Created a proposal. It still needs your confirmation."); await refreshWorkspace(); } catch(e){notify(e.message,true);accept.disabled=false;} });
    dismiss.addEventListener("click", async () => { if(!await confirmFlow("This removes the suggestion from your pending review queue. It will not be added to project memory.", "Dismiss this suggestion", "Dismiss suggestion"))return; dismiss.disabled=true; try { await api("/api/candidates/"+item.id+"/dismiss",{method:"POST",body:"{}"}); notify("Suggestion dismissed."); await refreshWorkspace(); } catch(e){notify(e.message,true);dismiss.disabled=false;} });
    actions.append(accept,dismiss);card.append(actions);target.append(card);
  }
}
function renderQuestions(items) {
  const target=$("question-list");target.replaceChildren();
  const open=sortRecent(items.filter(x=>x.status==="open"));
  if(!open.length)return empty(target,"No open questions.");
  for(const item of open){
    const card=node("article","record");const heading=node("button","record-open",item.question);heading.type="button";heading.addEventListener("click",()=>openRecordDetails(item,"open question"));card.append(heading);
    if(item.context)card.append(node("p","",item.context));
    const done=node("button","quiet","Mark resolved");done.className="quiet";
    done.addEventListener("click",async()=>{try{await api("/api/open-questions/"+item.id,{method:"PATCH",body:JSON.stringify({status:"resolved"})});notify("Question resolved.");await refreshWorkspace();}catch(e){notify(e.message,true);}});
    const actions=node("div","record-actions");actions.append(done);card.append(actions);target.append(card);
  }
}
function renderImplementation(items) {
  const target=$("implementation-list");target.replaceChildren();
  if(!items.length)return empty(target,"No implementation items.");
  for(const item of sortRecent(items)){
    const card=node("article","record");const top=node("div","record-top");const heading=node("button","record-open",item.title);heading.type="button";heading.addEventListener("click",()=>openRecordDetails(item,"implementation"));top.append(heading,pill(item.status));card.append(top);
    if(item.description)card.append(node("p","",item.description));
    const select=node("select");for(const s of ["not_started","in_progress","blocked","completed"]){const o=node("option","",s.replace("_"," "));o.value=s;o.selected=s===item.status;select.append(o);}
    select.addEventListener("change",async()=>{try{await api("/api/implementation-items/"+item.id,{method:"PATCH",body:JSON.stringify({status:select.value})});notify("Work item updated.");await refreshWorkspace();}catch(e){notify(e.message,true);}});
    const actions=node("div","record-actions");actions.append(select);card.append(actions);target.append(card);
  }
}
function renderDrift(items) {
  const target=$('drift-list');target.replaceChildren();
  if(!items.length)return empty(target,'No open conflicts detected.');
  for(const item of sortRecent(items)){
    const card=node('article','record');
    const heading=node('button','record-open',item.title || ((item.category || 'Project') + ' conflict'));heading.type='button';heading.addEventListener('click',()=>openRecordDetails(item,'drift alert'));card.append(heading);
    card.append(node('p','',item.explanation || item.description || 'A new suggestion may conflict with a confirmed decision.'));
    const actions=node('div','record-actions');
    const compare=node('button','quiet','Compare');
    const comparison=node('div','drift-compare');comparison.hidden=true;
    compare.addEventListener('click',()=>{
      comparison.hidden=!comparison.hidden;
      if(comparison.hidden)return;
      comparison.replaceChildren();
      const existing=currentDecisions.find(record=>record.id===item.existing_decision_id);
      const candidate=currentCandidates.find(record=>record.id===item.candidate_id);
      const left=node('section','drift-compare-side');
      left.append(node('h4','','Confirmed decision'),node('strong','',existing?.title || 'Decision unavailable'),node('p','',existing?.description || 'The source decision is no longer in the current list.'));
      const right=node('section','drift-compare-side');
      right.append(node('h4','','New suggestion'),node('strong','',candidate?.title || 'Suggestion unavailable'),node('p','',candidate?.description || 'The source suggestion is no longer pending.'));
      comparison.append(left,right);
    });
    actions.append(compare);
    for(const [label,resolution] of [['Keep existing','kept_existing'],['Approve change','approved_change'],['Defer','deferred'],['Dismiss','dismissed']]){
      const b=node('button','quiet',label);
      b.addEventListener('click',async()=>{b.disabled=true;try{if(resolution==='approved_change'&&item.candidate_id){await api('/api/candidates/'+item.candidate_id+'/accept',{method:'POST',body:'{}'});}await api('/api/drift/'+item.id+'/resolve',{method:'POST',body:JSON.stringify({resolution})});notify(resolution==='approved_change'?'Change accepted as a proposal. Confirm it separately in Decisions.':'Conflict review saved.');await refreshWorkspace();}catch(e){notify(e.message,true);b.disabled=false;}});
      actions.append(b);
    }
    card.append(actions,comparison);target.append(card);
  }
}
async function loadDevices() {
  const result = await api("/api/devices");
  const target = $("device-list");
  target.replaceChildren();
  if (!result.devices?.length) return empty(target, "No devices registered yet.");
  for (const device of result.devices) {
    const card = node("article","record");
    const top = node("div","record-top");
    top.append(node("h3","",device.device_name),pill(device.platform));
    card.append(top);
    const seen = device.last_seen_at ? new Date(device.last_seen_at).toLocaleString() : "Not seen yet";
    card.append(node("p","",seen + (device.id === getWebDeviceId() ? " · This device" : "")));
    target.append(card);
  }
}
const OAUTH_API = "https://continuum-core.onrender.com";

async function loadConnections() {
  const [deviceResult, connectionResult] = await Promise.all([
    api("/api/devices"),
    api("/api/connections?workspace_id=" + encodeURIComponent(workspaceId))
  ]);
  const devices = deviceResult.devices || [];
  const platformOf = device => String(device.platform || "").toLowerCase();
  const hasAndroid = devices.some(device => platformOf(device).includes("android"));
  const hasExtension = devices.some(device => ["chrome", "browser", "extension"].some(key => platformOf(device).includes(key)));
  const methods = $("connection-methods");
  methods.replaceChildren();

  const deviceCards = [
    {title:"Android share target",eyebrow:"USER-INITIATED CAPTURE",status:hasAndroid?"Device registered":"Available in Android app",detail:"Share selected text from another app to Continuum. Review it in Capture; nothing is uploaded until you approve it.",note:"Approved captures can sync in the background when Android allows scheduled work."},
    {title:"Browser extension",eyebrow:"EXPLICIT PAGE SELECTION",status:hasExtension?"Device registered":"Available when extension is installed",detail:"Select text and invoke Continuum from the extension. It does not read entire pages or monitor browsing activity.",note:"Each capture is reviewed before it is sent."},
    {title:"Manual import",eyebrow:"ALWAYS AVAILABLE",status:"Ready",detail:"Paste project context into the Capture flow when a share target or provider integration is unavailable.",note:"You choose exactly what enters the review screen."}
  ];
  for (const item of deviceCards) {
    const card=node("article","connection-method");
    card.append(node("p","eyebrow",item.eyebrow),node("h3","",item.title),pill(item.status),node("p","",item.detail),node("p","connection-note",item.note));
    methods.append(card);
  }

  const connected = new Map((connectionResult.connections || []).map(item => [item.provider,item]));
  const configured = new Map((connectionResult.providers || []).map(item => [item.provider,item.configured]));
  const providerInfo = [
    {id:"google",title:"Google",detail:"Connect Google and authorize read-only access to Drive files you explicitly select.",scopes:"openid · email · profile · Google Drive read-only"},
    {id:"github",title:"GitHub",detail:"Connect GitHub and authorize read-only access to public repositories you explicitly select.",scopes:"read:user · user:email · public repositories read-only"}
  ];
  const providerHeading=node("div","connection-provider-heading");
  providerHeading.append(node("p","eyebrow","ACCOUNT CONNECTIONS"),node("h3","","Connect an app"));
  methods.append(providerHeading);
  for (const item of providerInfo) {
    const existing=connected.get(item.id);
    const ready=configured.get(item.id)===true;
    const card=node("article","connection-method oauth-method");
    const head=node("div","record-top");
    head.append(node("h3","",item.title),pill(existing?"Connected":ready?"Ready to connect":"Setup required"));
    card.append(head,node("p","",item.detail),node("p","connection-scopes","Requested permissions: "+item.scopes));
    if (existing) {
      card.append(node("p","connection-account","Connected account: "+(existing.account_label||"Account")));
      const disconnect=node("button","quiet danger","Disconnect");
      disconnect.type="button";
      disconnect.addEventListener("click",async()=>{
        if(!await confirmFlow("This disconnects the provider from this workspace. Approved source records remain visible, but syncing will stop until you reconnect.", "Disconnect "+item.title, "Disconnect"))return;
        disconnect.disabled=true;
        try{await api("/api/connections/"+item.id+"?workspace_id="+encodeURIComponent(workspaceId),{method:"DELETE"});notify(item.title+" disconnected from this workspace.");await loadConnections();}
        catch(error){notify(error.message,true);disconnect.disabled=false;}
      });
      card.append(disconnect);
      const reconnect=node("button","secondary","Reconnect with read permissions");
      reconnect.type="button";
      reconnect.addEventListener("click",async()=>{
        reconnect.disabled=true;
        try{
          if(!token&&refreshToken)await refreshSession();
          const response=await fetch(OAUTH_API+"/api/connections/oauth/"+item.id+"/start",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({workspace_id:workspaceId})});
          const result=await response.json().catch(()=>({}));
          if(!response.ok||!result.authorization_url)throw new Error(result.message||"Could not restart authorization.");
          window.location.assign(result.authorization_url);
        }catch(error){notify(error.message,true);reconnect.disabled=false;}
      });
      card.append(reconnect);
    } else {
      const connect=node("button",ready?"secondary":"quiet",ready?"Connect "+item.title:"Not configured yet");
      connect.type="button";
      connect.disabled=!ready;
      connect.addEventListener("click",async()=>{
        connect.disabled=true;
        try{
          if(!token&&refreshToken)await refreshSession();
          const response=await fetch(OAUTH_API+"/api/connections/oauth/"+item.id+"/start",{
            method:"POST",credentials:"include",
            headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},
            body:JSON.stringify({workspace_id:workspaceId})
          });
          const result=await response.json().catch(()=>({}));
          if(!response.ok||!result.authorization_url)throw new Error(result.message||"Could not start the connection.");
          window.location.assign(result.authorization_url);
        }catch(error){notify(error.message,true);connect.disabled=false;}
      });
      card.append(connect);
    }
    methods.append(card);
  }
  const note=node("p","connection-disclosure","Google requests Drive read-only access; GitHub requests public-repository read access. Reauthorize existing connections to grant the expanded scopes. Private GitHub repositories are not included yet.");
  methods.append(note);
  await loadApprovedSources(connectionResult.connections || []);

  const target = $("connection-device-list");
  target.replaceChildren();
  if (!devices.length) return empty(target,"No devices have registered yet. Open Continuum on a device to see it here.");
  for (const device of devices) {
    const card=node("article","record");
    const top=node("div","record-top");
    top.append(node("h3","",device.device_name||"Unnamed device"),pill(device.platform||"unknown"));
    card.append(top);
    const seen=device.last_seen_at?new Date(device.last_seen_at).toLocaleString():"Not seen yet";
    card.append(node("p","","Last active: "+seen));
    target.append(card);
  }
}

async function loadApprovedSources(connections = null) {
  const target=$("approved-sources");
  if(!target||!workspaceId)return;
  target.replaceChildren();
  let approved;
  try {
    const result=await api("/api/sources?workspace_id="+encodeURIComponent(workspaceId));
    approved=result.sources||[];
  } catch(error) { return empty(target,error.message||"Could not load approved sources."); }
  const connectedMap=new Map((connections||[]).map(item=>[item.provider,item]));
  const savedIds=new Set(approved.map(item=>item.provider+":"+item.external_id));
  for(const source of approved) {
    const card=node("article","record");
    const head=node("div","record-top");
    head.append(node("h3","",source.display_name),pill(source.sync_enabled?"Sync enabled":"Paused"));
    card.append(head,node("p","","Provider: "+source.provider+" · Last synced: "+(source.last_synced_at?new Date(source.last_synced_at).toLocaleString():"Never")));
    if(source.last_error)card.append(node("p","error",source.last_error));
    const actions=node("div","record-actions");
    const sync=node("button","secondary","Sync now");
    sync.disabled=!source.sync_enabled;
    sync.addEventListener("click",async()=>{sync.disabled=true;try{const result=await api("/api/sources/"+source.id+"/sync",{method:"POST",body:"{}"});notify(result.unchanged?"Source is already up to date.":("Synced. "+result.candidate_count+" suggestions ready for review."));await loadApprovedSources(connections);await loadCandidates();}catch(e){notify(e.message,true);}finally{sync.disabled=!source.sync_enabled;}});
    const toggle=node("button","quiet",source.sync_enabled?"Pause":"Resume");
    toggle.addEventListener("click",async()=>{try{await api("/api/sources/"+source.id,{method:"PATCH",body:JSON.stringify({sync_enabled:!source.sync_enabled})});await loadApprovedSources(connections);}catch(e){notify(e.message,true);}});
    const remove=node("button","quiet danger","Remove");
    remove.addEventListener("click",async()=>{if(!await confirmFlow("This removes the approved source from this workspace. Continuum will stop syncing it. Existing project records are not deleted.", "Remove approved source", "Remove source"))return;try{await api("/api/sources/"+source.id,{method:"DELETE"});notify("Source removed.");await loadApprovedSources(connections);}catch(e){notify(e.message,true);}});
    actions.append(sync,toggle,remove);card.append(actions);target.append(card);
  }
  for(const provider of ["google","github"]) {
    if(!connectedMap.has(provider))continue;
    if(provider==="github") {
      const install=node("button","secondary","Install Continuum GitHub App · private repositories");
      install.type="button";
      install.addEventListener("click",async()=>{
        install.disabled=true;
        try {
          const result=await api("/api/connections/github-app/install",{method:"POST",body:JSON.stringify({workspace_id:workspaceId})});
          if(!result.installation_url)throw new Error("GitHub App installation is not configured yet.");
          window.location.assign(result.installation_url);
        } catch(error) { notify(error.message,true); install.disabled=false; }
      });
      target.append(install);
    }
    const browse=node("button","secondary",provider==="google"?"Browse Google Drive files":"Browse GitHub repositories");
    browse.type="button";
    browse.addEventListener("click",async()=>{
      browse.disabled=true;
      try {
        const result=await api("/api/sources/catalog?workspace_id="+encodeURIComponent(workspaceId)+"&provider="+provider);
        const items=result.items||[];
        if(!items.length){notify("No selectable sources were found.",true);return;}
        const picker=node("div","source-picker");
        const select=node("select");
        select.setAttribute("aria-label","Choose a source to approve");
        for(const item of items){
          const option=node("option","",item.name+(item.mime_type?" · "+item.mime_type:""));
          option.value=item.id;
          option.dataset.name=item.name;
          option.dataset.mime=item.mime_type||"";
          select.append(option);
        }
        const add=node("button","primary","Approve source");
        add.addEventListener("click",async()=>{
          add.disabled=true;
          const selected=items.find(item=>item.id===select.value);
          if(!selected)return;
          try {
            await api("/api/sources",{method:"POST",body:JSON.stringify({workspace_id:workspaceId,provider,external_id:selected.id,display_name:selected.name,mime_type:selected.mime_type})});
            notify("Source approved. Starting its first sync.");
            await loadApprovedSources(connections);
            const latest=await api("/api/sources?workspace_id="+encodeURIComponent(workspaceId));
            const created=(latest.sources||[]).find(item=>item.provider===provider&&item.external_id===selected.id);
            if(created){const syncResult=await api("/api/sources/"+created.id+"/sync",{method:"POST",body:"{}"});notify("First sync complete. "+(syncResult.candidate_count||0)+" suggestions ready for review.");await loadCandidates();}
            await loadApprovedSources(connections);
          }catch(e){notify(e.message,true);add.disabled=false;}
        });
        const cancel=node("button","quiet","Cancel");
        cancel.addEventListener("click",()=>picker.remove());
        picker.append(select,add,cancel);
        target.append(picker);
      }catch(e){notify(e.message,true);}
      finally{browse.disabled=false;}
    });
    target.append(browse);
  }
  const params=new URLSearchParams(window.location.search);
  if(params.get("github_app_install")==="success")notify("GitHub App installed. You can now select repositories granted by the installation.");
  if(params.has("github_app_install")){params.delete("github_app_install");const clean=window.location.pathname+(params.toString()?"?"+params.toString():"");window.history.replaceState({}, "", clean);}
  if(!approved.length&&!connectedMap.size)empty(target,"Connect Google or GitHub to choose sources.");
  else if(!approved.length)target.append(node("p","muted","No sources approved yet. Choose files or repositories above to begin."));
}

async function loadHistory(){
  if(!workspaceId)return;
  const result=await api("/api/history/"+encodeURIComponent(workspaceId)+"?limit=20");
  const target=$("history-list");target.replaceChildren();
  if(!result.events?.length)return empty(target,"No history recorded yet.");
  for(const item of result.events){
    const card=node("article","record");const top=node("div","record-top");
    top.append(node("h3","",item.summary||item.event_type),node("span","status-note",new Date(item.created_at).toLocaleString()));
    card.append(top);target.append(card);
  }
}
let authMode="signin";$("signin-tab").addEventListener("click",()=>setAuthMode("signin"));$("signup-tab").addEventListener("click",()=>setAuthMode("signup"));$("switch-signup").addEventListener("click",()=>setAuthMode("signup"));
$("forgot-password").addEventListener("click",async()=>{const email=$("email").value.trim();if(!email||!email.includes("@")){notify("Enter your account email address first.",true);$("email").focus();return;}const button=$("forgot-password");button.disabled=true;try{await api("/api/auth/recover",{method:"POST",body:JSON.stringify({email})});notify("If an account matches that address, a recovery email has been sent.");}catch(error){notify(error.message,true);}finally{button.disabled=false;}});
$("login-form").addEventListener("submit",async e=>{e.preventDefault();$("login-error").className="error";$("login-error").textContent="";const submit=$("auth-submit");submit.disabled=true;try{if(authMode==="signup"){const active=await signUp($("email").value.trim(),$("password").value);if(!active){$("login-error").className="auth-message";$("login-error").textContent="Account created. Check your email for a confirmation link, then return here to sign in.";return;}}else{await signIn($("email").value.trim(),$("password").value);}signedIn(true);try{await registerDevice();}catch(deviceError){notify("Device status could not be updated: "+deviceError.message,true);}await loadWorkspaces();}catch(error){clearSessionState();$("login-error").textContent=error instanceof TypeError?"Could not reach the sign-in service. Check your connection or try another browser/network.":error.message;signedIn(false);}finally{submit.disabled=false;}});
$("first-workspace-form").addEventListener("submit",async e=>{e.preventDefault();const submit=e.submitter;submit.disabled=true;try{await api("/api/workspaces",{method:"POST",body:JSON.stringify({name:$("first-workspace-name").value.trim(),goal:$("first-workspace-goal").value.trim()})});notify("Workspace created. Your project is ready.");await loadWorkspaces();}catch(error){notify(error.message,true);}finally{submit.disabled=false;}});
function openProfileDialog(kind) {
  const profile=sessionProfile();
  const dialog=node("dialog","profile-dialog");
  const panel=node("div","profile-dialog-panel");
  const kicker=node("p","eyebrow",kind==="account"?"ACCOUNT":"PREFERENCES");
  const heading=node("h2","",kind==="account"?"Your account":"Settings");
  panel.append(kicker,heading);
  if(kind==="account"){
    panel.append(node("p","",profile.name || "Continuum account"));
    panel.append(node("p","",profile.email || "Account email is unavailable."));
    panel.append(node("p","","Your sign-in is managed securely by your connected account."));
  }else{
    panel.append(node("p","", "Appearance"));
    const theme=node("button","secondary",document.documentElement.dataset.theme==="dark"?"Switch to light theme":"Switch to dark theme");
    theme.type="button";
    theme.addEventListener("click",()=>{
      const next=document.documentElement.dataset.theme==="dark"?"light":"dark";
      try{localStorage.setItem("continuum_theme",next);}catch{}
      applyTheme(next);syncProfileMenu();
      theme.textContent=next==="dark"?"Switch to light theme":"Switch to dark theme";
    });
    panel.append(theme);
    panel.append(node("p","", "Privacy & capture"));
    panel.append(node("p","", "Continuum only processes content you explicitly share or approve. It does not monitor other apps or silently collect conversations."));
  }
  const actions=node("div","profile-dialog-actions");
  const close=node("button","primary","Done");close.type="button";
  close.addEventListener("click",()=>dialog.close());
  actions.append(close);panel.append(actions);dialog.append(panel);
  document.body.append(dialog);dialog.addEventListener("close",()=>dialog.remove(),{once:true});
  dialog.showModal();close.focus();
}
$("profile-menu-button").addEventListener("click",()=>{
  const menu=$("profile-menu"),open=menu.hidden;
  menu.hidden=!open;$("profile-menu-button").setAttribute("aria-expanded",String(open));
});
$("profile-account").addEventListener("click",()=>{$("profile-menu").hidden=true;$("profile-menu-button").setAttribute("aria-expanded","false");openProfileDialog("account");});
$("profile-settings").addEventListener("click",()=>{$("profile-menu").hidden=true;$("profile-menu-button").setAttribute("aria-expanded","false");openProfileDialog("settings");});
$("profile-appearance").addEventListener("click",()=>{
  const next=document.documentElement.dataset.theme==="dark"?"light":"dark";
  try{localStorage.setItem("continuum_theme",next);}catch{}
  applyTheme(next);syncProfileMenu();
});
$("profile-sign-out").addEventListener("click",()=>{$("profile-menu").hidden=true;$("sign-out").click();});
$("profile-workspace-select").addEventListener("change",async e=>{
  workspaceId=e.target.value;$("workspace-select").value=workspaceId;
  $("profile-menu").hidden=true;$("profile-menu-button").setAttribute("aria-expanded","false");
  try{await refreshWorkspace();if(window.continuumNavigate)window.continuumNavigate(location.hash.slice(1)||"overview");}
  catch(error){notify(error.message,true);}
});
document.addEventListener("click",event=>{
  const wrap=$("profile-menu-wrap");
  if(wrap&&!wrap.contains(event.target)){$("profile-menu").hidden=true;$("profile-menu-button").setAttribute("aria-expanded","false");}
});
document.addEventListener("keydown",event=>{
  if(event.key==="Escape"){$("profile-menu").hidden=true;$("profile-menu-button").setAttribute("aria-expanded","false");}
});
$("sign-out").addEventListener("click",async()=>{try{if(!token&&refreshToken)await refreshSession();if(token)await fetch(SUPABASE_URL+"/auth/v1/logout",{method:"POST",headers:{"Content-Type":"application/json",apikey:SUPABASE_KEY,Authorization:"Bearer "+token},signal:AbortSignal.timeout(5000)});}catch{}clearSessionState();workspaceId=null;signedIn(false);$("password").value="";$("page-title").textContent="Welcome to Continuum";notify("Signed out.");});
$("workspace-select").addEventListener("change",async e=>{workspaceId=e.target.value;$("profile-workspace-select").value=workspaceId;try{await refreshWorkspace();}catch(err){notify(err.message,true);}});
$("new-decision-toggle").addEventListener("click",()=>$("decision-form").hidden=!$("decision-form").hidden);
$("cancel-decision").addEventListener("click",()=>$("decision-form").hidden=true);
$("decision-form").addEventListener("submit",async e=>{e.preventDefault();try{await api("/api/workspaces/"+workspaceId+"/decisions",{method:"POST",body:JSON.stringify({title:$("decision-title").value.trim(),description:$("decision-description").value,reason:$("decision-reason").value})});e.target.reset();e.target.hidden=true;notify("Saved as a proposal. It is not confirmed.");await refreshWorkspace();}catch(err){notify(err.message,true);}});
$("rejected-form").addEventListener("submit",async e=>{e.preventDefault();const submit=e.submitter;submit.disabled=true;try{await api("/api/rejected-options",{method:"POST",body:JSON.stringify({workspace_id:workspaceId,title:$("rejected-title").value.trim(),description:$("rejected-description").value,reason:$("rejected-reason").value.trim(),source_platform:"user"})});e.target.reset();notify("Rejected alternative recorded.");await refreshWorkspace();}catch(err){notify(err.message,true);}finally{submit.disabled=false;}});
$("constraint-form").addEventListener("submit",async e=>{e.preventDefault();try{await api("/api/constraints",{method:"POST",body:JSON.stringify({workspace_id:workspaceId,title:$("constraint-title").value.trim(),description:$("constraint-description").value,is_hard:true})});e.target.reset();notify("Constraint added.");await refreshWorkspace();}catch(err){notify(err.message,true);}});
$("question-form").addEventListener("submit",async e=>{e.preventDefault();try{await api("/api/open-questions",{method:"POST",body:JSON.stringify({workspace_id:workspaceId,question:$("question-text").value.trim(),context:$("question-context").value})});e.target.reset();notify("Question added.");await refreshWorkspace();}catch(err){notify(err.message,true);}});
$("implementation-form").addEventListener("submit",async e=>{e.preventDefault();try{await api("/api/implementation-items",{method:"POST",body:JSON.stringify({workspace_id:workspaceId,title:$("implementation-title").value.trim(),description:$("implementation-description").value})});e.target.reset();notify("Work item added.");await refreshWorkspace();}catch(err){notify(err.message,true);}});
$("shared-link-form").addEventListener("submit",async e=>{e.preventDefault();const submit=$("shared-link-preview-button");if(!workspaceId)return notify("Choose a workspace first.",true);const url=$("shared-link-url").value.trim();if(!url)return notify("Paste a public conversation link first.",true);submit.disabled=true;$("shared-link-preview").hidden=true;resolvedSharedLink=null;$("shared-link-consent").checked=false;$("shared-link-import-button").disabled=true;try{const result=await api("/api/shared-links/resolve",{method:"POST",body:JSON.stringify({workspace_id:workspaceId,url})});resolvedSharedLink=result;$("shared-link-content").value=result.content;$("shared-link-meta").textContent=(result.provider||"Provider")+" · "+(result.message_count||"") +" messages · "+(result.title||"Shared conversation")+" · Public page preview only";$("shared-link-preview").hidden=false;notify("Link read. Review the preview before approving import.");}catch(err){notify(err.message,true);}finally{submit.disabled=false;}});
$("shared-link-consent").addEventListener("change",()=>{$("shared-link-import-button").disabled=!resolvedSharedLink||!$("shared-link-consent").checked;});
$("shared-link-import-button").addEventListener("click",async()=>{if(!resolvedSharedLink||!$("shared-link-consent").checked)return notify("Review the preview and confirm approval first.",true);if(!workspaceId)return notify("Choose a workspace first.",true);const button=$("shared-link-import-button");button.disabled=true;try{const result=await api("/api/ingest",{method:"POST",headers:{"Idempotency-Key":crypto.randomUUID()},body:JSON.stringify({consent:true,workspace_id:workspaceId,source_platform:resolvedSharedLink.provider,source_conversation:resolvedSharedLink.canonical_url,content:resolvedSharedLink.content,metadata:{capture_method:"public_shared_link",client_version:"web-0.1.0"}})});$("shared-link-url").value="";$("shared-link-content").value="";$("shared-link-preview").hidden=true;$("shared-link-consent").checked=false;resolvedSharedLink=null;await refreshWorkspace();notify(result.extraction_configured?"Shared conversation imported. Review its suggestions before accepting anything.":"Link content recorded. Automated extraction is not configured yet.");}catch(err){notify(err.message,true);}finally{button.disabled=false;}});
$("manual-capture-form").addEventListener("submit",async e=>{e.preventDefault();const content=$("manual-capture-content").value.trim();const submit=e.submitter;if(!workspaceId)return notify("Choose a workspace first.",true);if(!content)return notify("Paste the text you want to review first.",true);if(!$("manual-capture-consent").checked)return notify("Confirm that you want to send this selected text for extraction.",true);submit.disabled=true;try{const result=await api("/api/ingest",{method:"POST",headers:{"Idempotency-Key":crypto.randomUUID()},body:JSON.stringify({consent:true,workspace_id:workspaceId,source_platform:$("manual-capture-source").value,content,metadata:{capture_method:"manual_import",client_version:"web-0.1.0"}})});e.target.reset();await refreshWorkspace();notify(result.extraction_configured?"Capture processed. Review the suggestions before accepting anything.":"Capture recorded. Automated extraction is not configured yet; no suggestions were generated.");}catch(err){notify(err.message,true);}finally{submit.disabled=false;}});
$("pack-form").addEventListener("submit",async e=>{e.preventDefault();const submit=e.submitter;submit.disabled=true;try{const result=await api("/api/context/pack",{method:"POST",body:JSON.stringify({workspace_id:workspaceId,task:$("pack-task").value.trim(),target_platform:$("pack-target").value})});const pack=result.content;$("pack-content").value=formatContextPack(pack);$("pack-meta").textContent="State v"+(result.context_pack?.state_version??pack.workspace?.state_version??"—")+" · "+(pack.confirmed_decisions?.length||0)+" confirmed decisions · "+(pack.unresolved_questions?.length||0)+" open questions · "+(pack.provenance?.records?.length||0)+" source records";$("pack-result").hidden=false;await loadContextPacks();notify("Context handoff generated. Its sources and snapshot are saved for review.");}catch(err){notify(err.message,true);}finally{submit.disabled=false;}});
$("copy-pack").addEventListener("click",async()=>{try{await navigator.clipboard.writeText($("pack-content").value);notify("Context pack copied.");}catch(e){notify("Clipboard access was blocked. Select and copy the text manually.",true);}});
function packSummary(pack) {
  const created = pack.created_at ? new Date(pack.created_at).toLocaleString() : "Saved snapshot";
  return created + " · State v" + pack.state_version + " · " + (pack.target_platform || "generic") + " · ~" + (pack.token_estimate || 0) + " tokens";
}
function showPackSnapshot(item) {
  const pack = item.content || {};
  $("pack-content").value = formatContextPack(pack);
  $("pack-meta").textContent = packSummary(item) + " · " + (pack.provenance?.records?.length || 0) + " source records";
  $("pack-result").hidden = false;
  $("pack-result").scrollIntoView({behavior:"smooth",block:"nearest"});
  notify("Loaded a saved handoff snapshot. Review it before copying.");
}
async function loadContextPacks() {
  if (!workspaceId) return;
  const result = await api("/api/context/packs/" + encodeURIComponent(workspaceId) + "?limit=20");
  const target = $("pack-history-list");
  target.replaceChildren();
  if (!result.context_packs?.length) return empty(target, "No saved handoffs yet. Generate one for a task to start the history.");
  for (const item of result.context_packs) {
    const card = node("article","record pack-history-item");
    const top = node("div","record-top");
    top.append(node("h3","",item.task || "Untitled handoff"),pill("state v" + item.state_version));
    card.append(top,node("p","",packSummary(item)));
    const actions = node("div","record-actions");
    const view = node("button","secondary","Preview snapshot");
    view.type = "button";
    view.addEventListener("click",()=>showPackSnapshot(item));
    actions.append(view);
    card.append(actions);
    target.append(card);
  }
}

$("refresh-workspace-map").addEventListener("click",async()=>{const button=$("refresh-workspace-map");button.disabled=true;try{const result=await api("/api/workspaces/"+encodeURIComponent(workspaceId)+"/state");renderWorkspaceMap(result.workspace,result);notify("Context map refreshed from the latest workspace state.");}catch(e){notify(e.message,true);}finally{button.disabled=false;}});
$("refresh-candidates").addEventListener("click",async()=>{try{await loadCandidates();notify("Suggestions refreshed.");}catch(e){notify(e.message,true);}});
$("check-drift").addEventListener("click",async()=>{try{const r=await api("/api/drift/check",{method:"POST",body:JSON.stringify({workspace_id:workspaceId,source_platform:"user"})});notify(r.created+" new conflict(s) found.");await refreshWorkspace();}catch(e){notify(e.message,true);}});
$("refresh-history").addEventListener("click",async()=>{try{await loadHistory();notify("History refreshed.");}catch(e){notify(e.message,true);}});
$("refresh-packs").addEventListener("click",async()=>{try{await loadContextPacks();notify("Handoff history refreshed.");}catch(e){notify(e.message,true);}});
$("refresh-devices").addEventListener("click",async()=>{try{await loadDevices();notify("Connected devices refreshed.");}catch(e){notify(e.message,true);}});
$("refresh-connections").addEventListener("click",async()=>{try{await loadConnections();notify("Connection status refreshed.");}catch(e){notify(e.message,true);}});

// Installable web app: cache only the static shell; authenticated API data is never cached.
if ("serviceWorker" in navigator && location.protocol === "https:") {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
}

$("theme-toggle")?.addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  try { localStorage.setItem("continuum_theme", next); } catch {}
  applyTheme(next);syncProfileMenu();
});

async function restoreSession(){
  if(!refreshToken){$("session-restore-view").hidden=true;$("login-view").hidden=false;return;}
  $("session-restore-view").hidden=false;$("login-view").hidden=true;
  try{
    await refreshSession();signedIn(true);
    try{await registerDevice();}catch{}
    await loadWorkspaces();
  }catch(error){
    $("session-restore-view").hidden=true;signedIn(false);
    notify(error.message || "Could not restore your session. Check your connection and try again.",true);
  }
}
void restoreSession();
const oauthReturn = new URLSearchParams(location.search);
if (oauthReturn.has("connection")) {
  const provider = oauthReturn.get("provider") || "Provider";
  const success = oauthReturn.get("connection") === "success";
  setTimeout(() => notify(success ? provider + " account connected to this workspace." : "Could not connect " + provider + ". Please try again.", !success), 450);
  history.replaceState({}, "", location.pathname + location.hash);
}
