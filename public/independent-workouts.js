(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const endpoint = "/api/me/independent-workouts";
  const destinations = { "fitness-home": ["/fitness.html", "Back to My Fitness"], community: ["/community-hub.html", "Back to Community Hub"], rugby: ["/rugby-player.html", "Back to Rugby HQ"], fitness: ["/dashboard.html", "Back to dashboard"], pocketpt: ["/workout.html", "Back to Pocket PT"] };
  const params = new URLSearchParams(location.search);
  const from = params.get("from");
  const destination = Object.hasOwn(destinations, from) ? destinations[from] : destinations.fitness;
  $("return-link").href = destination[0]; $("return-link").textContent = destination[1];
  if (from === "fitness-home") { $("progress-link").href = "/fitness.html"; $("progress-link").textContent = "View My Fitness results"; document.querySelector("header .brand").href = "/fitness.html"; }
  function anatomyHref(id) { return "/anatomy-engine/exercise-preview.html?" + new URLSearchParams({ exercise: id, from: "journal", ...(Object.hasOwn(destinations, from) ? { journalFrom: from } : {}) }); }
  $("access-link").href = "/login.html?returnTo=" + encodeURIComponent(location.pathname + location.search);
  let owner, epoch = 0, historyVersion = 0, draft = [], reviewed = null, pending = null, busy = false, saved = false, aiDraft = null, aiConfirmed = false;
  let selectedFile = null, selectionVersion = 0, previewUrl = null, draftUrl = null;
  let recognition = null, voiceGeneration = 0;
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const localDate = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; };
  $("insights-date").value = localDate();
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
  const needsConfirmation = x => x.classification === "custom" && !x.confirmCustom || x.components?.length && !x.confirmComponents;
  function refreshControls() {
    $("workspace").disabled = !owner;
    document.querySelectorAll("#workspace input, #workspace textarea, #workspace button").forEach(node => { node.disabled = !owner || busy || Boolean(pending) || saved; });
    $("save").disabled = !owner || busy || saved || (!pending && (!reviewed || reviewed.exercises.some(needsConfirmation)));
    $("review").disabled = !owner || busy || Boolean(pending) || saved || Boolean(aiDraft && !aiConfirmed);
    if (aiDraft && !aiConfirmed && !pending) $("save").disabled = true;
    $("new-workout").disabled = !owner || busy || Boolean(pending);
    $("refresh").disabled = !owner || busy;
    $("refresh-insights").disabled = !owner || busy;
    $("insights-date").disabled = !owner || busy;
    document.querySelectorAll("#personal-library button, #history button").forEach(node => { node.disabled = !owner || busy || Boolean(pending) || saved; });
    $("voice-start").disabled ||= Boolean(recognition) || !(window.SpeechRecognition || window.webkitSpeechRecognition);
    $("voice-stop").disabled = !owner || !recognition;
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
      const visuals = el("div");
      const showVisual = () => {
        const name = exercise.name, exerciseId = exercise.exerciseId;
        const renderer = window.MileleWorkoutVisuals;
        const visual = renderer?.renderMovement({ name, exerciseId });
        visuals.replaceChildren(...(visual ? [visual] : []));
        if (!visual && exerciseId) {
          renderer?.renderSavedMovement({ name, exerciseId }).then(content => {
            if (content && visuals.isConnected && exercise.exerciseId === exerciseId && exercise.name === name) {
              visuals.replaceChildren(content);
            }
          }).catch(() => {});
        }
      };
      showVisual();
      card.append(el("h3", `Exercise ${index + 1}`), visuals, field("Exercise name", exercise.name, value => {
        exercise.name = value;
        delete exercise.exerciseId;
        showVisual();
      }, { maxlength: "160" }));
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
      card.append(actions, componentEditor(exercise, index)); root.append(card);
    }); refreshControls();
  }
  function componentEditor(exercise,index) {
    const root=el("details");root.append(el("summary","Break down a combined movement"),el("p","Choose only the components you actually did. Keep this as one performed exercise: parent sets, reps, load, time and distance count once. Optional reps per cycle describe the combination; they do not add workout reps."));
    const add=option=>{if((exercise.components||[]).some(c=>c.exerciseId===option.exerciseId))return announce("That component is already selected.");if((exercise.components||[]).length>=5)return announce("Use up to five components.");exercise.components||=[];exercise.components.push({exerciseId:option.exerciseId,name:option.name,repsPerCycle:null});invalidate();renderEditor();};
    (exercise.componentSuggestions||[]).forEach(option=>root.append(button("Consider "+option.name+" component",()=>add(option))));
    (exercise.components||[]).forEach((component,componentIndex)=>{const item=el("div",undefined,{class:"match"});item.append(el("strong",component.name),field("Reps per completed cycle (optional)",component.repsPerCycle,value=>{component.repsPerCycle=value===""?null:Number(value);},{type:"number",min:"1",max:"20",step:"1","aria-label":`Reps per cycle, exercise ${index+1}, component ${componentIndex+1}`}),button("Remove "+component.name+" component",()=>{exercise.components.splice(componentIndex,1);invalidate();renderEditor();}));root.append(item);});
    const label=el("label","Search component catalog"),query=el("input",undefined,{type:"search",maxlength:"100","aria-label":`Component search, exercise ${index+1}`}),results=el("div"),status=el("p",undefined,{role:"status"});label.append(query);let version=0;
    const find=button("Find components",async()=>{if(!owner||busy||pending||saved)return;const generation=epoch,search=++version;status.textContent="Searching…";try{const data=await request(endpoint+"/component-options?"+new URLSearchParams({q:query.value}));if(generation!==epoch||search!==version||!draft.includes(exercise))return;results.replaceChildren();data.items.forEach(option=>results.append(button("Add "+option.name+" component",()=>add(option))));status.textContent=`Showing ${data.items.length} of ${data.total} catalog matches. Select only a matching movement.`;refreshControls();}catch(error){if(generation===epoch&&search===version){status.textContent=error.message;showAccess(error);}}});
    (exercise.componentQueries||[]).forEach(text=>root.append(button("Search suggested fragment: "+text,()=>{query.value=text;find.click();})));
    root.append(label,find,status,results);
    return root;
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
      }
      if(exercise.components?.length){
        card.append(el("p","Component references: "+exercise.components.map(c=>c.name+(c.repsPerCycle?` (${c.repsPerCycle} per cycle)`:" (dose unspecified)")).join(", ")));
        const label=el("label",undefined,{class:"custom-check"}),check=el("input",undefined,{type:"checkbox"});check.addEventListener("change",()=>{exercise.confirmComponents=check.checked;refreshControls();});label.append(check,el("span",`I checked the components and cycle counts for “${exercise.name}”.`));card.append(label);
      } root.append(card);
    }); $("totals").textContent = totalsText(reviewed.measuredTotals); renderAnalysis($("draft-analysis"), reviewed.analysis); $("review-panel").hidden = false;
  }
  async function review() {
    if (aiDraft && !aiConfirmed) return announce("Check the AI draft and acknowledge your corrections before reviewing matches.");
    if (!$("workout-title").value.trim()) return announce("Give your workout a title.");
    stopVoice(); const generation = epoch; busy = true; refreshControls(); announce("Checking exercise matches and measurements…");
    try {
      const result = await request(endpoint + "/preview", "POST", { exercises: draft });
      if (generation !== epoch) return;
      reviewed = result; renderMatches(); announce("Review the matches below. Confirm any custom exercises before saving."); $("review-panel").scrollIntoView({ block: "start", behavior: "auto" });
    } catch (error) { if (generation === epoch) { announce(error.message); showAccess(error); } }
    finally { if (generation === epoch) { busy = false; refreshControls(); } }
  }
  function addStoredVisual(container, before, exercise) {
    const visual = el("div");
    before.after(visual);
    async function load() {
      if (!container.open) return;
      container.removeEventListener("toggle", load);
      try {
        const content = await window.MileleWorkoutVisuals?.renderSavedMovement(exercise);
        if (content) visual.replaceWith(content);
        else visual.remove();
      } catch (_) {
        visual.textContent = "Exercise pictures are temporarily unavailable.";
        container.addEventListener("toggle", load);
      }
    }
    container.addEventListener("toggle", load);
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
          const heading = el("h3", exercise.name + (exercise.classification === "custom" ? " · Custom" : ""));
          item.append(heading);
          addStoredVisual(item, heading, exercise);
          const list = el("ol"); exercise.sets.forEach(set => list.append(el("li", Object.entries(set).map(([key, value]) => `${value} ${{ reps: "reps", loadKg: "kg", durationSeconds: "seconds", distanceMeters: "meters" }[key] || key}`).join(" · ")))); item.append(list);
          if(exercise.components?.length)item.append(el("p","Reviewed components: "+exercise.components.map(c=>c.name+(c.repsPerCycle?` (${c.repsPerCycle} per cycle)`:" (dose unspecified)")).join(", ")));
        }); item.append(button("Use workout as a new draft", () => reuse(workout.exercises, workout.title))); $("history").append(item);
      }); refreshControls();
    } catch (error) { if (generation === epoch && version === historyVersion) { $("history-status").textContent = `History unavailable: ${error.message}`; showAccess(error); } }
  }
  async function save() {
    stopVoice(); const generation = epoch;
    if (!pending) {
      if (aiDraft && !aiConfirmed) return;
      if (!reviewed || reviewed.exercises.some(needsConfirmation)) return;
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
      announce("Workout saved to your account. Your progress now includes these measurements."); await history(); await Promise.all([loadInsights(), loadLibrary()]);
    } catch (error) { if (generation === epoch) { announce(`${error.message} Your workout is kept for a safe retry. Reuse Retry save before starting another.`); $("save").textContent = "Retry save"; showAccess(error); } }
    finally { if (generation === epoch) { busy = false; refreshControls(); } }
  }
  function reset() {
    stopVoice(); draft = []; reviewed = null; pending = null; saved = false; busy = false; clearAiDraft(); clearSelectedFile();
    $("workout-title").value = "My workout"; $("workout-text").value = ""; $("workout-file").value = ""; $("save").textContent = "Save completed workout";
    $("draft-analysis").replaceChildren(); $("review-panel").hidden = true; $("matches").replaceChildren(); $("totals").textContent = ""; announce(""); renderEditor();
  }
  function importText() { try { const next = window.IndependentWorkoutParser.parse($("workout-text").value); clearAiDraft(); draft = next; invalidate(); renderEditor(); announce(`Imported ${draft.length} exercises. Check each set, then review.`); } catch (error) { announce(error.message); } }
  function clearAiDraft() {
    if (draftUrl) URL.revokeObjectURL(draftUrl); draftUrl = null; $("ai-original").replaceChildren();
    aiDraft = null; aiConfirmed = false; $("ai-confirm").checked = false;
    $("ai-draft-panel").hidden = true; $("ai-questions").replaceChildren(); $("ai-sources").replaceChildren();
  }
  function clearSelectedFile() {
    selectionVersion++; selectedFile = null;
    if (previewUrl) URL.revokeObjectURL(previewUrl); previewUrl = null;
    $("workout-document").value = ""; $("file-preview").replaceChildren();
  }
  function showOriginal(root, file, url) {
    root.append(el("p", `Original file: ${file.name}`));
    if (file.type.startsWith("image/")) root.append(el("img", undefined, { src: url, alt: "Original workout image for comparison", class: "workout-image" }));
    else root.append(el("p", "Compare the transcription below with your original PDF in your document viewer. Check every page; missing content must be entered manually."));
  }
  function showAiDraft(result, text, file) {
    clearAiDraft(); aiDraft = result; draft = result.exercises; reviewed = null;
    $("review-panel").hidden = true; renderEditor();
    if (file) { draftUrl = URL.createObjectURL(file); showOriginal($("ai-original"), file, draftUrl); }
    const questions = $("ai-questions");
    if (result.questions.length) {
      questions.append(el("h3", "Details to check")); const list = el("ul");
      result.questions.forEach(question => list.append(el("li", question))); questions.append(list);
    } else questions.append(el("p", "Check every exercise and set against your original text, even if no questions were flagged."));
    $("ai-sources").append(el("p", file ? "AI-read transcription (may contain reading errors):" : "Original submitted text:"), el("p", text));
    result.sources.forEach(source => $("ai-sources").append(el("p", `Exercise ${source.exerciseIndex + 1}: ${source.text}`)));
    $("ai-draft-panel").hidden = false;
    announce(draft.length ? "AI draft ready. Correct the sets below, check the original source, then acknowledge your review." : "No completed exercises were identified. Review the questions or enter your completed exercises manually.");
    $("ai-draft-panel").scrollIntoView({ block: "start", behavior: "auto" });
  }
  $("workout-document").addEventListener("change", event => {
    const file = event.target.files[0];
    clearSelectedFile();
    if (!file) return;
    const extensions = { "image/png": /\.png$/i, "image/jpeg": /\.jpe?g$/i, "image/webp": /\.webp$/i, "application/pdf": /\.pdf$/i };
    if (!Object.hasOwn(extensions, file.type) || !extensions[file.type].test(file.name) || file.size === 0 || file.size > 5 * 1024 * 1024) return announce("Choose one PNG, JPEG, WebP or PDF up to 5 MB. Export HEIC as JPEG first.");
    selectedFile = file; previewUrl = URL.createObjectURL(file); showOriginal($("file-preview"), file, previewUrl);
    announce("File selected. Read it with AI, then compare the draft with your original.");
  });
  async function interpretFile() {
    if (!selectedFile) return announce("Choose a photo or PDF first.");
    stopVoice(); const file = selectedFile, generation = epoch, selection = selectionVersion;
    busy = true; refreshControls(); announce("Reading your file. Nothing is being logged…");
    try {
      const data = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(",")[1]); reader.onerror = () => reject(new Error("Unable to read this file. Choose it again.")); reader.readAsDataURL(file); });
      if (generation !== epoch || selection !== selectionVersion) return;
      const result = await request(endpoint + "/interpret-file", "POST", { filename: file.name, mimeType: file.type, data }, 60000);
      if (generation !== epoch || selection !== selectionVersion) return;
      showAiDraft(result, result.transcription, file);
    } catch (error) { if (generation === epoch) { announce(error.message); showAccess(error); } }
    finally { if (generation === epoch) { busy = false; refreshControls(); } }
  }
  $("interpret-file").addEventListener("click", interpretFile);
  async function interpretText() {
    const text = $("workout-text").value.trim();
    if (!text || text.length > 8000) return announce("Describe your completed workout in 8,000 characters or fewer, or use formatted text/manual entry.");
    stopVoice(); const generation = epoch; busy = true; refreshControls(); announce("Interpreting your workout. Nothing is being logged…");
    try {
      const result = await request(endpoint + "/interpret", "POST", { text }, 45000);
      if (generation !== epoch) return;
      showAiDraft(result, text);
    } catch (error) { if (generation === epoch) { announce(error.message); showAccess(error); } }
    finally { if (generation === epoch) { busy = false; refreshControls(); } }
  }
  $("interpret-text").addEventListener("click", interpretText);
  $("ai-confirm").addEventListener("change", () => { aiConfirmed = $("ai-confirm").checked; refreshControls(); });
  function renderAnalysis(root, analysis) {
    root.replaceChildren(); if (!analysis) return;
    const anatomy = window.MileleWorkoutVisuals?.renderExposure(analysis.muscleExposure);
    if (anatomy) root.append(anatomy);
    root.append(el("p", analysis.limitation));
    root.append(el("p", `${analysis.coverage.muscleMappedExercises} of ${analysis.coverage.totalExercises} exercise entries have recorded muscle-group metadata. ${analysis.coverage.unknownExercises.length} entries have no reviewed mapping.`));
    const patterns = el("ul"); analysis.movementPatterns.forEach(row => patterns.append(el("li", `${row.pattern.replaceAll("_", " ")}: ${row.sets} recorded sets`))); root.append(el("h3", "Movement patterns"), patterns);
    const groups = el("ul"); analysis.muscleExposure.forEach(row => groups.append(el("li", `${row.muscle.replaceAll("_", " ")}: ${row.primarySets} primary-role sets; ${row.secondarySets} secondary-role sets`))); root.append(el("h3", "Estimated muscle-group exposure"), groups);
    if(analysis.catalogCoverage)root.append(el("p",`Catalog coverage: ${analysis.catalogCoverage.coveredExercises}/${analysis.catalogCoverage.totalExercises} records have direct or documented reference muscle groups. Gaps: ${analysis.catalogCoverage.missing.map(e=>e.name).join(", ") || "None"}.`));
    if(analysis.referenceEvidence){const refs=el("details");refs.append(el("summary","Muscle reference sources and assumptions"));analysis.referenceEvidence.forEach(ref=>refs.append(el("p",`${ref.exerciseId} → ${ref.referenceExerciseId} · ${ref.source} · ${ref.assumption||"Direct catalog metadata."}`)));root.append(refs);}
    (analysis.componentBreakdowns||[]).forEach(row=>{const item=el("details");item.append(el("summary",row.name+" · component breakdown"),el("p",row.note));row.components.forEach(c=>item.append(el("p",`${c.name}: ${c.describedReps===null?"component repetitions unknown":c.describedReps+" described repetitions"}`)));root.append(item);});
    if (analysis.coverage.missingMuscleMetadata.length) root.append(el("p", "Catalog muscle metadata is missing for: " + analysis.coverage.missingMuscleMetadata.join(", ")));
    if (analysis.coverage.unknownExercises.length) root.append(el("p", "No anatomy estimate for: " + analysis.coverage.unknownExercises.join(", ")));
  }
  let insightVersion = 0, libraryVersion = 0;
  async function loadInsights() {
    if (!owner) return;
    const generation = epoch, version = ++insightVersion, date = $("insights-date").value;
    $("insights-status").textContent = "Loading your training overview…";
    try {
      const data = await request(endpoint + "/insights?" + new URLSearchParams({ date, timeZone }));
      if (generation !== epoch || version !== insightVersion) return;
      const root = $("training-insights"); root.replaceChildren();
      root.append(el("p", `${data.period.startDate} through ${data.period.endDate} · ${data.period.timeZone} · ${data.workouts} independent workouts`), el("p", totalsText(data.measuredTotals)));
      const analysis = el("details"); analysis.append(el("summary", "Muscle groups and movement patterns")); const body = el("div"); renderAnalysis(body,data); analysis.append(body); root.append(analysis);
      const performance = el("details"); performance.append(el("summary", "Exercise performance history"), el("p",data.comparisonNote));
      data.comparisons.forEach(row => { const item = el("div", undefined, { class: "match" }); item.append(el("h3",row.latest.name), el("p",`${row.latest.date}: ${totalsText(row.latest.totals)}`), el("p",row.previous ? `Previous ${row.previous.date}: ${totalsText(row.previous.totals)}` : "One recorded session in this period; no comparison yet.")); if(row.latest.exerciseId) item.append(el("a", "View exercise anatomy", {href:anatomyHref(row.latest.exerciseId)})); performance.append(item); }); root.append(performance);
      const context = el("details"); context.append(el("summary", "Nutrition and training for selected day"), el("p",`${data.selectedDay.date}: ${data.selectedDay.workouts} independent workouts · ${totalsText(data.selectedDay.measuredTotals)}`));
      if(data.nutrition){ const n=data.nutrition.fullDay; context.append(el("p", n.mealsLogged ? `${n.mealsLogged} food entries · ${n.calories} logged kcal · ${n.proteinGrams} g protein · ${n.carbohydrateGrams} g carbohydrate · ${n.fatGrams} g fat · ${n.estimatedEntryCount} estimated entries` : "No food entries logged for this date; intake is unknown."),el("p",data.nutrition.note)); }
      if(data.nutritionTraining){const nt=data.nutritionTraining;context.append(el("h3",`Training and food-log evidence · ${nt.startDate} through ${nt.endDate}`));nt.messages.forEach(message=>context.append(el("p",message.text+(message.dates.length?" Dates: "+message.dates.join(", "):""))));context.append(el("p",nt.goalsBasis));nt.goalProgress.forEach(goal=>context.append(el("p",`${goal.metric}: ${goal.logged===null?"intake unknown":goal.logged+" logged"} / ${goal.target} current saved target${goal.differenceFromTarget===null?"":` · logged-minus-target ${goal.differenceFromTarget}`}`)));const comparison=nt.trainingComparison;context.append(el("p",`This 7-day window: ${comparison.current.workouts} workouts; previous window: ${comparison.previous.workouts}.`),el("p",comparison.note),el("p",nt.limitation));}
      context.append(el("a","Open Nutrition Journal",{href:"/nutrition.html"}));root.append(context);
      $("insights-status").textContent = data.workouts ? "Overview updated from your saved independent workouts." : "No independent workouts recorded in this 28-day period.";
    } catch(error) { if(generation === epoch && version === insightVersion){$("insights-status").textContent=error.message;showAccess(error);} }
  }
  function reuse(exercises, title) {
    if(!owner || busy || pending || saved) return;
    reset(); draft=exercises.map(row=>({name:row.name,exerciseId:row.exerciseId,sets:structuredClone(row.sets),...(row.components?.length?{components:structuredClone(row.components)}:{})}));
    if(title) $("workout-title").value=title;
    invalidate();renderEditor();announce("Loaded a new draft from your own saved training. Check today’s sets, review matches and save only after completing it.");$("exercise-editor").scrollIntoView({block:"start"});
  }
  async function loadLibrary() {
    if(!owner)return;const generation=epoch,version=++libraryVersion;$("library-status").textContent="Loading your exercises…";
    try {const data=await request(endpoint+"/library");if(generation!==epoch||version!==libraryVersion)return;const root=$("personal-library");root.replaceChildren();
      for (const row of data.exercises) {
        const item = el("details");
        const summary = el("summary", row.name + (row.classification === "custom" ? " · Custom" : ""));
        item.append(summary, button("Use exercise as a new draft", () => reuse([row], "My workout")));
        addStoredVisual(item, summary, row);
        root.append(item);
      }
      $("library-status").textContent = data.exercises.length
        ? `Showing ${data.exercises.length} remembered exercises (up to ${data.limit}).`
        : "Save a workout to start your personal exercise library.";
      refreshControls();
    }catch(error){if(generation===epoch&&version===libraryVersion){$("library-status").textContent=error.message;showAccess(error);}}
  }
  function stopVoice() { voiceGeneration++; const active=recognition;recognition=null;try{active?.abort();}catch(_){}$("voice-status").textContent=(window.SpeechRecognition||window.webkitSpeechRecognition)?"Dictation stopped. Check the transcript before interpreting.":"Browser dictation is unavailable here. Use keyboard dictation or type your workout."; }
  $("voice-start").addEventListener("click",()=>{
    if(!owner||busy||pending||saved||recognition)return;
    const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;if(!Speech)return;
    const generation=epoch,version=++voiceGeneration,session=new Speech();recognition=session;session.lang=document.documentElement.lang||"en-US";session.interimResults=false;session.continuous=false;
    session.onresult=event=>{if(generation!==epoch||version!==voiceGeneration||busy||pending||saved)return;const text=Array.from(event.results).filter(r=>r.isFinal).map(r=>r[0].transcript).join(" ");if(!text)return;const combined=($("workout-text").value+" "+text).trim();if(combined.length>8000){$("voice-status").textContent="Transcript exceeds 8,000 characters. Shorten it before interpreting.";return;}$("workout-text").value=combined;$("voice-status").textContent="Transcript added. Check the text, then choose Interpret with AI.";};
    session.onerror=()=>{if(generation===epoch&&version===voiceGeneration)$("voice-status").textContent="Dictation could not finish. Check microphone permission or use keyboard dictation.";};
    session.onend=()=>{if(generation===epoch&&version===voiceGeneration){recognition=null;refreshControls();}};
    try{session.start();$("voice-status").textContent="Listening… Speak the exercises, sets, repetitions and weight units.";}catch(_){recognition=null;$("voice-status").textContent="Unable to start dictation. Use keyboard dictation or type.";}refreshControls();
  });
  $("voice-stop").addEventListener("click",()=>{stopVoice();refreshControls();});
  window.addEventListener("pagehide",stopVoice);
  document.addEventListener("visibilitychange",()=>{if(document.hidden){stopVoice();refreshControls();}});
  $("refresh-insights").addEventListener("click",loadInsights);
  function importQuickWorkout() {
    if (params.get("draft") !== "quick-workout" || pending) return;
    const key = "milele.quick-workout.draft." + owner;
    try {
      const handoff = JSON.parse(sessionStorage.getItem(key) || "null");
      sessionStorage.removeItem(key);
      if (handoff?.userId !== owner || !Array.isArray(handoff.exercises) ||
          !Number.isFinite(handoff.createdAt) || Date.now() - handoff.createdAt > 30 * 60 * 1000) return;
      reuse(handoff.exercises, handoff.title);
      announce("Your completed sets are ready to review. Check the reps, time, and any weight before saving.");
    } catch (_) {
      announce("The quick workout draft could not be loaded. You can enter your sets here.");
    }
  }
  function syncAuth() {
    const next = ownerId(); if (next === owner) return;
    if (owner) { try { sessionStorage.removeItem(storageKey()); } catch (_) {} }
    owner = next; epoch++; reset(); $("training-insights").replaceChildren(); $("personal-library").replaceChildren(); $("insights-status").textContent = ""; $("library-status").textContent = ""; $("history").replaceChildren(); $("history-status").textContent = "";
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
      importQuickWorkout(); history(); loadInsights(); loadLibrary();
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
