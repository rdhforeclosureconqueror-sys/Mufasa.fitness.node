(function () {
  "use strict";
  const get = id => document.getElementById(id);
  const form = get("quick-form");
  const questions = get("quick-questions");
  const result = get("quick-result");
  const status = get("quick-status");
  const access = get("quick-access");
  const loginUrl = access.getAttribute("href");
  let owner = "", revision = 0;
  let cursor = {};

  function readCursor() {
    try {
      const stored = JSON.parse(localStorage.getItem("milele.quick-workout.rotation." + owner));
      return stored && typeof stored === "object" && !Array.isArray(stored) ? stored : {};
    }
    catch (_) { return null; }
  }

  function rememberVariation(focus, variation) {
    cursor[focus] = variation;
    try { localStorage.setItem("milele.quick-workout.rotation." + owner, JSON.stringify(cursor)); }
    catch (_) { /* Rotation is still available during this visit. */ }
  }

  function element(tag, text, attrs = {}) {
    const node = document.createElement(tag);
    if (text !== null) node.textContent = text;
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    return node;
  }
  function button(text, action, attrs = {}) {
    const node = element("button", text, { type: "button", ...attrs });
    node.addEventListener("click", action);
    return node;
  }
  function currentOwner() {
    const state = window.AuthStateRuntime.getCanonicalAuthState();
    return state?.isAuthenticated ? String(state.user?.userId || state.user?.id || "") : "";
  }
  function clearResult() {
    result.hidden = true;
    result.replaceChildren();
  }
  function syncAuth(force = false) {
    const next = currentOwner();
    if (!force && next === owner) return;
    owner = next;
    cursor = owner ? readCursor() || {} : {};
    revision++;
    form.reset();
    form.hidden = !owner;
    questions.disabled = false;
    get("quick-urgent").hidden = true;
    clearResult();
    access.hidden = Boolean(owner);
    access.href = loginUrl;
    access.textContent = "Sign in to continue";
    status.textContent = owner ? "" : "Sign in to build a workout.";
  }
  function time(seconds) {
    if (seconds < 60) return seconds + " sec";
    return Math.floor(seconds / 60) + " min" + (seconds % 60 ? " " + seconds % 60 + " sec" : "");
  }
  function sendToJournal(plan, actual, message) {
    for (const row of actual) for (const input of row.inputs) if (!input.reportValidity()) return;
    const exercises = actual.map(({ name, exerciseId, key, inputs }) => ({
      name, exerciseId, sets: inputs.filter(input => input.value !== "").map(input => ({ [key]: input.valueAsNumber }))
    })).filter(exercise => exercise.sets.length);
    if (!exercises.length) {
      message.textContent = "Enter at least one completed set to review in the Journal.";
      return;
    }
    if (!owner || owner !== currentOwner()) return;
    try {
      sessionStorage.setItem("milele.quick-workout.draft." + owner, JSON.stringify({ userId: owner, title: plan.title, exercises, createdAt: Date.now() }));
    } catch (_) {
      message.textContent = "Your browser could not carry this draft. Keep this page open and enter the sets in the Journal.";
      return;
    }
    location.assign("/independent-workouts.html?from=fitness-home&draft=quick-workout");
  }
  function renderWorkout(plan, started = false, canRotate = true) {
    result.replaceChildren();
    const setting = { home: "At home", gym: "At the gym", other: "In your available space" }[plan.location];
    result.append(
      element("h2", (started ? "In progress · " : "") + plan.title),
      element("p", "About " + time(plan.estimatedSeconds) + " of the " + plan.requestedMinutes + " minutes available, including warm-up, rest, transitions, and cooldown."),
      element("p", setting + ". " + plan.guidance),
      element("p", "Warm-up · " + time(plan.warmup.durationSeconds) + ". " + plan.warmup.cue)
    );
    if (!started) {
      const map = window.MileleWorkoutVisuals?.renderPlan(plan.exercises);
      if (map) result.append(map);
      const user = window.AuthStateRuntime.getCanonicalAuthState()?.user;
      const labMoves = plan.exercises.filter(move => window.MileleWorkoutVisuals?.hasStudioDemo(move.id));
      if (labMoves.length && [user?.role, ...(user?.roles || [])].some(role => role === "admin" || role === "super_admin")) {
        const review = element("button", "Review workout in Motion Lab", {
          type: "button", "data-motion-lab-launch": "",
          "data-workout-movements": labMoves.map(move => move.id).join(",")
        });
        result.append(review, element("p", "", { id: "motionLabLaunchStatus", role: "status", hidden: "" }));
      }

    }
    const list = element("ol", null, { class: "quick-exercises" });
    const actual = [];
    plan.exercises.forEach((move, index) => {
      const item = element("li", null);
      const dose = move.reps === null ? time(move.durationSeconds) : move.reps + " reps";
      item.append(
        element("h3", move.name, { tabindex: "-1" }),
        element("p", move.sets + (move.sets === 1 ? " set" : " sets") + " · " + dose + " per set")
      );
      const visual = window.MileleWorkoutVisuals?.renderMovement(move);
      if (visual) item.append(visual);
      if (move.sets > 1) item.append(element("p", "Rest " + time(move.restSeconds) + " between sets."));
      item.append(element("p", move.cue));
      const actions = element("div", null, { class: "actions" });
      if (move.exerciseId) {
        const href = "/anatomy-engine/exercise-preview.html?" + new URLSearchParams({ exercise: move.exerciseId, from: "fitness-home" });
        actions.append(element("a", "Exercise details (new tab)", { href, target: "_blank", rel: "noopener" }));
      }
      if (!started && move.alternatives.length) {
        actions.append(button("Swap exercise", () => {
          const { focus, alternatives, sets, reps, durationSeconds, setSeconds, restSeconds, ...previous } = move;
          const [replacement, ...rest] = alternatives;
          plan.exercises[index] = { ...replacement, focus, sets, reps, durationSeconds, setSeconds, restSeconds, alternatives: [...rest, previous] };
          renderWorkout(plan, false, canRotate);
          result.querySelectorAll("li h3")[index].focus();
          status.textContent = "Swapped to " + replacement.name + ".";
        }, { class: "secondary", "aria-label": "Swap " + move.name }));
      }
      if (actions.childElementCount) item.append(actions);
      if (started) {
        const timed = move.reps === null, unit = timed ? "seconds" : "reps";
        const inputs = Array.from({ length: move.sets }, (_, set) => {
          const labelText = "Set " + (set + 1) + " · actual " + unit;
          const label = element("label", labelText);
          const input = element("input", null, { type: "number", min: "1", max: timed ? "36000" : "2000", step: "1", inputmode: "numeric", "aria-label": move.name + ", set " + (set + 1) + ", actual " + unit });
          label.append(input);
          item.append(label);
          return input;
        });
        actual.push({ name: move.name, exerciseId: move.exerciseId, key: timed ? "durationSeconds" : "reps", inputs });
      }
      list.append(item);
    });
    result.append(list,
      element("p", "Allow " + plan.transitionSeconds + " seconds to move between activities."),
      element("p", "Cooldown · " + time(plan.cooldown.durationSeconds) + ". " + plan.cooldown.cue)
    );
    if (started) {
      const message = element("p", "Enter only the sets you completed. Leave skipped sets blank.", { role: "status" });
      result.append(message, button("Review in Workout Journal", () => sendToJournal(plan, actual, message)));
    } else {
      const actions = element("div", null, { class: "actions" });
      actions.append(button("Start workout", () => {
        form.hidden = true;
        renderWorkout(plan, true);
        result.focus();
      }));
      if (canRotate && plan.exercises.some(move => move.alternatives.length)) {
        actions.append(button("Try another workout", () => form.requestSubmit(), { class: "secondary" }));
      }
      result.append(actions);
    }
    result.hidden = false;
  }
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (!owner || owner !== currentOwner()) return;
    const current = ++revision;
    const fields = new FormData(form);
    const body = { ...Object.fromEntries(fields), minutes: Number(fields.get("minutes")), equipment: fields.getAll("equipment") };
    const rotationKey = [body.ageBand, body.experience, body.focus, body.equipment.sort().join(",")].join("|");
    const previous = cursor[rotationKey];
    body.variation = Number.isSafeInteger(previous) && previous >= 0 && previous < 1000000 ? previous + 1 : 0;
    clearResult();
    questions.disabled = true;
    status.textContent = "Building your workout…";
    try {
      const preview = answers => window.MaatApiClient.request("/api/me/quick-workout/preview", { method: "POST", body: answers, cache: "no-store" });
      let reply = await preview(body);
      if (current !== revision || owner !== currentOwner()) return;
      // Frontend and backend deploy separately. The preceding API rejects new fields.
      const canRotate = reply.response?.status !== 400 || reply.payload?.error?.message !== "Use the workout form to enter today's answers.";
      if (!canRotate) {
        const { variation, ...answers } = body;
        answers.equipment = answers.equipment.filter(item => item !== "treadmill");
        reply = await preview(answers);
        if (current !== revision || owner !== currentOwner()) return;
      }
      const { ok, response, payload } = reply;
      if (!ok || payload?.ok !== true) {
        const trial = response?.status === 402, login = response?.status === 401;
        access.hidden = !(trial || login);
        access.href = trial ? "/trial.html?returnTo=%2Fquick-workout.html" : loginUrl;
        access.textContent = trial ? "Open trial access" : "Sign in again";
        status.textContent = trial ? "Activate your trial or membership to build a workout." : login ? "Your session expired." : payload?.error?.message || "Unable to build a workout. Try again.";
        return;
      }
      access.hidden = true;
      status.textContent = "";
      const { status: decision, plan, message } = payload.data;
      if (decision === "ready") {
        if (canRotate) rememberVariation(rotationKey, body.variation);
        renderWorkout(plan, false, canRotate);
      } else {
        result.append(element("h2", decision === "urgent" ? "Get urgent help" : "Review before exercise"), element("p", message));
        result.hidden = false;
      }
      result.focus();
    } catch (_) {
      if (current === revision) {
        clearResult();
        status.textContent = "Unable to build a workout. Try again.";
      }
    } finally {
      if (current === revision) questions.disabled = false;
    }
  });
  form.addEventListener("change", () => {
    if (!result.hidden) clearResult();
    status.textContent = "";
    get("quick-urgent").hidden = get("quick-readiness").value !== "urgent";
  });
  window.addEventListener("auth:changed", () => syncAuth());
  window.addEventListener("pageshow", event => { if (event.persisted) syncAuth(true); });
  window.AuthStateRuntime.whenReady().then(() => syncAuth(true)).catch(() => {
    status.textContent = "Unable to check your sign-in. Reload to try again.";
  });
})();
