(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const endpoint = "/api/me/independent-workouts";
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const signIn = "/login.html?returnTo=" + encodeURIComponent(location.pathname + location.search + location.hash);
  const trial = "/trial.html?returnTo=%2Ffitness.html";
  const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
  let owner = "", token = "", revision = 0, controller, ready = false, expired = false;
  const state = () => window.AuthStateRuntime?.getCanonicalAuthState?.();
  const identity = () => { const s = state(); return s?.isAuthenticated && s.token ? { owner: String(s.user?.userId || s.user?.id || ""), token: s.token } : { owner: "", token: "" }; };
  const el = (tag, text) => { const node = document.createElement(tag); if (text !== undefined) node.textContent = text; return node; };
  const isCurrent = (version, account, authToken) => { const now = identity(); return revision === version && owner === account && token === authToken && now.owner === account && now.token === authToken && !expired; };
  function clear() {
    for (const id of ["overview-results", "selected-day", "recent-workouts"]) $(id).replaceChildren();
    for (const id of ["overview-status", "history-status", "program-status"]) $(id).textContent = "";
    $("program-link").hidden = true;
  }
  function signInState(message) {
    $("fitness-workspace").hidden = true; clear();
    $("auth-status").textContent = message; $("access-link").hidden = false;
    $("access-link").href = signIn; $("access-link").textContent = "Sign in to My Fitness";
  }
  function metricList(totals, count) {
    const values = [["Workouts", count], ["Sets", totals?.sets], ["Repetitions", totals?.reps], ["Load volume (kg-reps)", totals?.volumeKg], ["Recorded exercise time (seconds)", totals?.durationSeconds], ["Distance (meters)", totals?.distanceMeters]];
    if (values.some(([, value]) => typeof value !== "number" || !Number.isFinite(value) || value < 0)) throw Error("Recorded totals are unavailable. Please refresh.");
    const list = el("dl"); list.className = "metrics";
    for (const [label, value] of values) { const row = el("div"); row.className = "metric"; row.append(el("dt", label), el("dd", number.format(value))); list.append(row); }
    return list;
  }
  async function request(path, authToken, signal) {
    const timeoutController = new AbortController();
    const abort = () => timeoutController.abort();
    signal.addEventListener("abort", abort, { once: true });
    const timer = setTimeout(abort, 15000);
    let result;
    try { result = await window.MaatApiClient.request(path, { auth: false, headers: { Authorization: "Bearer " + authToken }, cache: "no-store", signal: timeoutController.signal }); }
    finally { clearTimeout(timer); signal.removeEventListener("abort", abort); }
    if (!result.ok) { const error = Error(result.payload?.error?.message || "Unable to connect. Please try again."); error.status = result.response?.status; throw error; }
    const data = result.payload?.data;
    if (!data || typeof data !== "object") throw Error("Results are unavailable. Please refresh.");
    return data;
  }
  function showError(id, error) {
    if (error.status === 401) {
      expired = true; revision++; controller?.abort();
      signInState("Your session expired. Sign in again to view your fitness.");
      return;
    }
    if (error.status === 402) {
      $(id).textContent = "Your workout results need an active membership or an accepted, unexpired trial.";
      $("access-link").href = trial; $("access-link").textContent = "Explore fitness access"; $("access-link").hidden = false;
    } else $(id).textContent = "Unavailable: " + error.message;
  }
  async function load() {
    if (!owner || expired) return;
    controller?.abort(); controller = new AbortController();
    const version = ++revision, account = owner, authToken = token, signal = controller.signal;
    clear(); $("access-link").hidden = true; $("refresh").disabled = true;
    $("overview-status").textContent = "Loading your independent training…";
    $("history-status").textContent = "Loading recent workouts…";
    $("program-status").textContent = "Checking your program…";
    const current = () => isCurrent(version, account, authToken);
    async function section(path, id, render) {
      try { const data = await request(path, authToken, signal); if (!current()) return; if (data.userId !== undefined && data.userId !== account) throw Error("Account could not be confirmed. Sign in again."); render(data); }
      catch (error) { if (current()) showError(id, error); }
    }
    await Promise.all([
      section(endpoint + "/insights?" + new URLSearchParams({ date: $("period-date").value, timeZone: zone }), "overview-status", data => {
        if (data.userId !== account || data.period?.days !== 28 || !/^20\d\d-\d\d-\d\d$/.test(data.period.startDate) || !/^20\d\d-\d\d-\d\d$/.test(data.period.endDate) || typeof data.period.timeZone !== "string" || !data.selectedDay) throw Error("Training period could not be confirmed.");
        // Build both views before displaying either, so an incomplete response cannot leave partial totals.
        const period = metricList(data.measuredTotals, data.workouts), day = metricList(data.selectedDay.measuredTotals, data.selectedDay.workouts);
        $("overview-status").textContent = data.workouts ? "Independent training results updated." : "No independent workouts recorded in this period.";
        $("overview-results").append(el("h3", `${data.period.startDate} through ${data.period.endDate} · ${data.period.timeZone} · 28 days`), period);
        $("selected-day").append(el("h3", "Selected day · " + data.selectedDay.date), day);
      }),
      section(endpoint + "?limit=20", "history-status", data => {
        if (data.userId !== account || !Array.isArray(data.items) || !Number.isInteger(data.total) || data.total < data.items.length) throw Error("Workout history could not be confirmed.");
        const rows = data.items.map(item => { const row = el("li"); row.append(el("strong", item.title || "Independent workout"), el("p", typeof item.ts === "number" && Number.isFinite(item.ts) ? new Date(item.ts).toLocaleString() : "Saved date unavailable")); return row; });
        $("recent-workouts").append(...rows); $("history-status").textContent = data.total ? `Showing ${data.items.length} of ${data.total} saved independent workouts. Recent history is separate from the selected period above.` : "No saved independent workouts yet. Log your first completed workout when you are ready.";
      }),
      section("/api/programs/current", "program-status", data => {
        if (data.available === true) {
          if (!data.assignment || typeof data.assignment.status !== "string") throw Error("Program status could not be confirmed.");
          const active = data.assignment.status === "active";
          $("program-status").textContent = active ? "An assigned program is available. Its prescribed sessions are separate from your independent workout totals." : "Your program status is " + data.assignment.status + ". Independent workout totals are separate.";
          $("program-link").hidden = !active;
          return;
        }
        if (data.userId !== account || data.authoritative?.available !== false || !Object.hasOwn(data, "program") || data.program !== null && !(data.program?.programId && data.program?.assignedAt)) throw Error("Program status could not be confirmed.");
        const assigned = data.program !== null;
        $("program-status").textContent = assigned ? "An assigned program is available. Its prescribed sessions are separate from your independent workout totals." : "No assigned program. You can keep logging your own training.";
        $("program-link").hidden = !assigned;
      })
    ]);
    if (current()) $("refresh").disabled = false;
  }
  function sync(force = false) {
    const next = identity();
    if (!force && next.owner === owner && next.token === token) return;
    controller?.abort(); revision++; owner = next.owner; token = next.token; expired = false; clear();
    if (!owner) { signInState("Sign in to see your private fitness results."); return; }
    $("fitness-workspace").hidden = false; $("access-link").hidden = true;
    $("auth-status").textContent = "Your fitness results are private to your account.";
    load();
  }
  const now = new Date(); $("period-date").value = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  $("time-zone").textContent = "Calendar time zone: " + zone;
  $("period-form").addEventListener("submit", event => { event.preventDefault(); if ($("period-form").reportValidity()) load(); });
  window.addEventListener("auth:changed", () => { if (ready) sync(); });
  window.addEventListener("pagehide", () => { controller?.abort(); revision++; clear(); });
  window.addEventListener("pageshow", event => { if (ready && event.persisted) sync(true); });
  window.AuthStateRuntime.whenReady().then(() => { ready = true; sync(true); }).catch(() => { ready = true; signInState("Unable to check your sign-in. Sign in or reload to try again."); });
})();
