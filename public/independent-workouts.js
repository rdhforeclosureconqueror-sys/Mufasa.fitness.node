(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const endpoint = "/api/me/independent-workouts";
  const destinations = { rugby: ["/rugby-player.html", "Back to Rugby HQ"], fitness: ["/dashboard.html", "Back to dashboard"], pocketpt: ["/workout.html", "Back to Pocket PT"] };
  const from = new URLSearchParams(location.search).get("from");
  const destination = destinations[from] || destinations.fitness;
  $("return-link").href = destination[0]; $("return-link").textContent = destination[1];
  $("access-link").href = "/login.html?returnTo=" + encodeURIComponent(location.pathname + location.search);
  let owner, epoch = 0, historyVersion = 0, draft = [], reviewed = null, pending = null, busy = false, saved = false, aiDraft = null, aiConfirmed = false;
  const ownerId = () => {
    const state = window.AuthStateRuntime?.getCanonicalAuthState?.();
    return state?.isAuthenticated ? String(state.user?.userId || state.user?.id || "") : "";
  };
  const storageKey = () => `milele.independent.pending.${owner}`;
  function el(tag, text, attrs = {}) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    return node;
  }
  function announce(text) { $("journal-status").textContent = text; }
  function totalsText(t) { return `${t.sets} sets · ${t.reps} reps · ${Number(t.volumeKg.toFixed(2))} kg rep-volume · ${t.durationSeconds} seconds · ${t.distanceMeters} meters`; }
  function refreshControls() {
    $("workspace").disabled = !owner;
    document.querySelectorAll("#workspace input, #workspace textarea, #workspace button").forEach(node => { node.disabled = !owner || busy || Boolean(pending) || saved; });
    $("save").disabled = !owner || busy || saved || (!pending && (!reviewed || reviewed.exercises.some(x => x.classification === "custom" && !x.confirmCustom)));
    $("review").disabled = !owner || busy || Boolean(pending) || saved || Boolean(aiDraft && !aiConfirmed);
    if (aiDraft && !aiConfirmed && !pending) $("save").disabled = true;
    $("new-workout").disabled = !owner || busy || Boolean(pending);
    $("refresh").disabled = !owner || busy;
  }
  function invalidate() { if (aiDraft) { aiConfirmed = false; $("ai-confirm").checked = false; } reviewed = null; $("review-panel").hidden = true; refreshControls(); }
  function field(label, value, update, attrs = {}) {
    const wrap = el("label", label), input = el("input", undefined, attrs);
    input.value = value ?? ""; input.addEventListener("input", () => { update(input.value); invalidate(); });
    wrap.append(input); return wrap;
  }
  function button(text, action, secondary = true) { const node = el("button", text, { type: "button", ...(secondary ? { class: "secondary" } : {}) }); node.addEventListener("click", action); return node; }
  function renderEditor() {
    const root = $("exercise-editor"); root.replaceChildren();
    if (!draft.length) root.append(el("p", "No exercises yet. Paste your workout or add one above."));
    draft.forEach((exercise, index) => {
      const card = el("section", undefined, { class: "exercise" });
      card.append(el("h3", `Exercise ${index + 1}`), field("Exercise name", exercise.name, value => { exercise.name = value; }, { maxlength: "160" }));
      exercise.sets.forEach((set, setIndex) => {
        card.append(el("p", `Set ${setIndex + 1}`, { class: "set-label" }));
        const row = el("div", undefined, { class: "set-fields" });
        for (const [key, label, max, step] of [["reps", "Reps", 2000, 1], ["loadKg", "Load (kg)", 2000, "any"], ["durationSeconds", "Seconds", 36000, "any"], ["distanceMeters", "Meters", 1000000, "any"]]) {
          row.append(field(label, set[key], value => { if (value === "") delete set[key]; else set[key] = Number(value); }, { type: "number", min: "0", max: String(max), step: String(step), "aria-label": `${label}, exercise ${index + 1}, set ${setIndex + 1}` }));
        }
        row.append(button("Remove set", () => { exercise.sets.splice(setIndex, 1); invalidate(); renderEditor(); })); card.append(row);
      });
      const actions = el("div", undefined, { class: "actions" });
      actions.append(button("+ Add set", () => { if (exercise.sets.length >= 100) return announce("Use up to 100 sets per exercise."); exercise.sets.push({}); invalidate(); renderEditor(); }), button("Remove exercise", () => { draft.splice(index, 1); invalidate(); renderEditor(); }));
      card.append(actions); root.append(card);
    }); refreshControls();
  }
  async function request(path, method = "GET", body, timeoutMs = 15000) {
    const result = await window.MaatApiClient.request(path, { method, body, cache: "no-store", timeoutMs });
    if (!result.ok || result.payload?.ok !== true) {
      const status = result.response?.status;
      const message = status === 402 ? "An active membership or accepted, unexpired trial is needed. Open Community Hub to manage access." : status === 401 ? "Your session expired. Sign in again to continue." : result.payload?.error?.message || "Connection interrupted. Please try again.";
      const error = new Error(message); error.status = status; throw error;
    }
    return result.payload.data;
  }
  function showAccess(error) {
    if (error.status === 402) { $("access-link").hidden = false; $("access-link").href = "/community-hub.html"; $("access-link").textContent = "Open Community Hub"; }
    if (error.status === 401) { $("access-link").hidden = false; $("access-link").href = "/login.html?returnTo=" + encodeURIComponent(location.pathname + location.search); $("access-link").textContent = "Sign in again"; }
  }
  function renderMatches() {
    const root = $("matches"); root.replaceChildren();
    reviewed.exercises.forEach(exercise => {
      const card = el("div", undefined, { class: "match" }); card.append(el("strong", exercise.name));
      if (exercise.classification === "canonical") card.append(el("p", "Matched to Intentional Movement."));
      else {
        card.append(el("p", exercise.candidates?.length ? "More than one catalog match. Keep this as your own exercise only if that is what you intend." : "No exact catalog match. Check the name or confirm your own exercise."));
        const label = el("label", undefined, { class: "custom-check" }), checkbox = el("input", undefined, { type: "checkbox" });
        checkbox.addEventListener("change", () => { exercise.confirmCustom = checkbox.checked; refreshControls(); });
        label.append(checkbox, el("span", `Keep “${exercise.name}” as my custom exercise`)); card.append(label);
      } root.append(card);
    }); $("totals").textContent = totalsText(reviewed.measuredTotals); $("review-panel").hidden = false;
  }
  async function review() {
    if (aiDraft && !aiConfirmed) return announce("Check the AI draft and acknowledge your corrections before reviewing matches.");
    if (!$("workout-title").value.trim()) return announce("Give your workout a title.");
    const generation = epoch; busy = true; refreshControls(); announce("Checking exercise matches and measurements…");
    try {
      const result = await request(endpoint + "/preview", "POST", { exercises: draft });
      if (generation !== epoch) return;
      reviewed = result; renderMatches(); announce("Review the matches below. Confirm any custom exercises before saving."); $("review-panel").scrollIntoView({ block: "start", behavior: "auto" });
    } catch (error) { if (generation === epoch) { announce(error.message); showAccess(error); } }
    finally { if (generation === epoch) { busy = false; refreshControls(); } }
  }
  async function history() {
    if (!owner) return;
    const generation = epoch, version = ++historyVersion; $("history-status").textContent = "Loading saved workouts…";
    try {
      const result = await request(endpoint + "?limit=20"); if (generation !== epoch || version !== historyVersion) return;
      $("history").replaceChildren(); $("history-status").textContent = result.total ? `Showing ${result.items.length} of ${result.total} saved workouts.` : "Your saved workouts will appear here.";
      result.items.forEach(workout => {
        const item = el("details", undefined, { class: "saved" });
        item.append(el("summary", `${workout.title} · ${new Date(workout.ts).toLocaleDateString()}`), el("p", totalsText(workout.measuredTotals)));
        (workout.exercises || []).forEach(exercise => {
          item.append(el("h3", exercise.name + (exercise.classification === "custom" ? " · Custom" : "")));
          const list = el("ol"); exercise.sets.forEach(set => list.append(el("li", Object.entries(set).map(([key, value]) => `${value} ${{ reps: "reps", loadKg: "kg", durationSeconds: "seconds", distanceMeters: "meters" }[key] || key}`).join(" · ")))); item.append(list);
        }); $("history").append(item);
      });
    } catch (error) { if (generation === epoch && version === historyVersion) { $("history-status").textContent = `History unavailable: ${error.message}`; showAccess(error); } }
  }
  async function save() {
    const generation = epoch;
    if (!pending) {
      if (aiDraft && !aiConfirmed) return;
      if (!reviewed || reviewed.exercises.some(x => x.classification === "custom" && !x.confirmCustom)) return;
      pending = { idempotencyKey: crypto.randomUUID(), userId: owner, title: $("workout-title").value.trim(), exercises: reviewed.exercises.map((exercise, index) => ({ ...structuredClone(exercise), name: draft[index].name })) };
      try { sessionStorage.setItem(storageKey(), JSON.stringify(pending)); }
      catch (_) { pending = null; return announce("Browser session storage is unavailable. Enable it so a retry can safely reuse this workout."); }
    }
    busy = true; refreshControls(); announce("Saving your completed workout…");
    try {
      const result = await request(endpoint, "POST", pending); if (generation !== epoch) return;
      if (result?.userId !== owner || result.workout?.idempotencyKey !== `independent:${pending.idempotencyKey}`) throw new Error("The save could not be confirmed.");
      try { sessionStorage.removeItem(storageKey()); } catch (_) {}
      pending = null; saved = true; $("save").textContent = "Workout saved";
      announce("Workout saved to your account. Your progress now includes these measurements."); await history();
    } catch (error) { if (generation === epoch) { announce(`${error.message} Your workout is kept for a safe retry. Reuse Retry save before starting another.`); $("save").textContent = "Retry save"; showAccess(error); } }
    finally { if (generation === epoch) { busy = false; refreshControls(); } }
  }
  function reset() {
    draft = []; reviewed = null; pending = null; saved = false; busy = false; clearAiDraft();
    $("workout-title").value = "My workout"; $("workout-text").value = ""; $("workout-file").value = ""; $("save").textContent = "Save completed workout";
    $("review-panel").hidden = true; $("matches").replaceChildren(); $("totals").textContent = ""; announce(""); renderEditor();
  }
  function importText() { try { const next = window.IndependentWorkoutParser.parse($("workout-text").value); clearAiDraft(); draft = next; invalidate(); renderEditor(); announce(`Imported ${draft.length} exercises. Check each set, then review.`); } catch (error) { announce(error.message); } }
  function clearAiDraft() {
    aiDraft = null; aiConfirmed = false; $("ai-confirm").checked = false;
    $("ai-draft-panel").hidden = true; $("ai-questions").replaceChildren(); $("ai-sources").replaceChildren();
  }
  async function interpretText() {
    const text = $("workout-text").value.trim();
    if (!text || text.length > 8000) return announce("Describe your completed workout in 8,000 characters or fewer, or use formatted text/manual entry.");
    const generation = epoch; busy = true; refreshControls(); announce("Interpreting your workout. Nothing is being logged…");
    try {
      const result = await request(endpoint + "/interpret", "POST", { text }, 45000);
      if (generation !== epoch) return;
      clearAiDraft(); aiDraft = result; draft = result.exercises; reviewed = null;
      $("review-panel").hidden = true; renderEditor();
      const questions = $("ai-questions");
      if (result.questions.length) {
        questions.append(el("h3", "Details to check")); const list = el("ul");
        result.questions.forEach(question => list.append(el("li", question))); questions.append(list);
      } else questions.append(el("p", "Check every exercise and set against your original text, even if no questions were flagged."));
      $("ai-sources").append(el("p", text));
      result.sources.forEach(source => $("ai-sources").append(el("p", `Exercise ${source.exerciseIndex + 1}: ${source.text}`)));
      $("ai-draft-panel").hidden = false;
      announce(draft.length ? "AI draft ready. Correct the sets below, check the source text, then acknowledge your review." : "No completed exercises were identified. Review the questions or enter your completed exercises manually.");
      $("ai-draft-panel").scrollIntoView({ block: "start", behavior: "auto" });
    } catch (error) { if (generation === epoch) { announce(error.message); showAccess(error); } }
    finally { if (generation === epoch) { busy = false; refreshControls(); } }
  }
  $("interpret-text").addEventListener("click", interpretText);
  $("ai-confirm").addEventListener("change", () => { aiConfirmed = $("ai-confirm").checked; refreshControls(); });
  function syncAuth() {
    const next = ownerId(); if (next === owner) return;
    if (owner) { try { sessionStorage.removeItem(storageKey()); } catch (_) {} }
    owner = next; epoch++; reset(); $("history").replaceChildren(); $("history-status").textContent = "";
    $("auth-message").textContent = owner ? "Signed in. Your journal is private to your account." : "Sign in to import and save your completed workouts.";
    $("access-link").hidden = Boolean(owner);
    if (owner) {
      try {
        const restored = JSON.parse(sessionStorage.getItem(storageKey()) || "null");
        if (restored?.userId === owner && Array.isArray(restored.exercises) && typeof restored.idempotencyKey === "string") {
          pending = restored; draft = structuredClone(restored.exercises); $("workout-title").value = restored.title; renderEditor();
          $("review-panel").hidden = false; $("save").textContent = "Retry save"; announce("A save was interrupted. Retry the same workout to check whether it was saved, without duplicating it.");
        }
      } catch (_) { announce("The saved retry could not be loaded. Please check your recent history before starting another workout."); }
      history();
    } refreshControls();
  }
  $("import-text").addEventListener("click", importText);
  $("example").addEventListener("click", () => { $("workout-text").value = "Pushup | 3 x 12\nBench press | 3 x 8 | 95 lb\nPlank | 2 x 30 s"; });
  $("workout-title").addEventListener("input", invalidate);
  $("workout-file").addEventListener("change", async event => {
    const file = event.target.files[0], generation = epoch; if (!file) return;
    if (!/\.txt$/i.test(file.name) || file.size > 50000) return announce("Choose a .txt file up to 50 KB.");
    try { const text = await file.text(); if (generation === epoch && !busy && !pending && !saved) { $("workout-text").value = text; announce("Text loaded. Select Build my workout to import it."); } } catch (_) { if (generation === epoch) announce("Unable to read that text file. Try pasting its contents."); }
  });
  $("add-exercise").addEventListener("click", () => { if (draft.length >= 100) return announce("Use up to 100 exercises."); draft.push({ name: "", sets: [{}] }); invalidate(); renderEditor(); });
  $("review").addEventListener("click", review); $("save").addEventListener("click", save); $("new-workout").addEventListener("click", reset); $("refresh").addEventListener("click", history);
  window.addEventListener("auth:changed", syncAuth);
  window.AuthStateRuntime.whenReady().then(syncAuth).catch(() => { $("auth-message").textContent = "Unable to check your sign-in. Reload to try again."; });
})();
