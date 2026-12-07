(function () {
  "use strict";

  const $ = id => document.getElementById(id);
  const baseEndpoint = "/api/me/push-up-mastery";
  const levelOne = new URLSearchParams(location.search).get("level") === "1";
  const endpoint = levelOne ? baseEndpoint + "/level-1" : baseEndpoint;
  const fromRugby = new URLSearchParams(location.search).get("from") === "rugby";
  const auth = window.AuthStateRuntime;
  const identity = () => {
    const state = auth.getCanonicalAuthState();
    return state?.isAuthenticated && state.token ? { token: state.token, userId: state.user?.userId || state.user?.id } : {};
  };
  const element = (tag, content) => Object.assign(document.createElement(tag), { textContent: content });
  let active = {};
  let generation = 0;
  let data = null;
  let pending = null;
  let ready = false;
  let graduationVersion = 0;
  let graduationDraft = null;
  const courseUrl = level => "/push-up-mastery.html?" + new URLSearchParams({ from: fromRugby ? "rugby" : "fitness", level });

  $("level-one-link").href = courseUrl(1);
  $("level-zero-link").href = courseUrl(0);
  $("start-level-one").href = courseUrl(1);
  $(levelOne ? "start-level-one" : "level-zero-link").setAttribute("aria-current", "page");
  if (levelOne) {
    $("level-heading").textContent = "Level 1 · Bilateral Mastery";
    $("level-zero-link").hidden = false;
    $("assisted-lesson").hidden = true;
    $("bilateral-lesson").hidden = false;
    $("graduation-heading").textContent = "Level 1 graduation · recorded one-arm push-ups";
    $("graduation-default-message").hidden = true;
    $("recorded-graduation-link").hidden = false;
    $("graduation-guide").querySelector("p").textContent =
      "Eligibility for Level 2 requires one continuous, recorded minute of clean one-arm push-ups on both arms and a final approval from Milele Fit.";
    $("setup").replaceChildren(new Option("Choose a setup", ""), new Option("Two-hand push-up · shorter range", "bilateral-short"),
      new Option("Two-hand push-up · full controlled range", "bilateral"));
  }

  if (fromRugby) {
    $("return-link").href = "/rugby-player.html";
    $("return-link").textContent = "Back to My Rugby HQ";
  }
  $("sign-in").href = "/login.html?returnTo=" + encodeURIComponent(location.pathname + location.search);

  function clear() {
    generation++;
    graduationVersion++;
    graduationDraft = null;
    $("graduation-workspace").hidden = true;
    $("graduation-form").reset();
    $("graduation-form").querySelector("button").disabled = false;
    $("graduation-reload").disabled = false;
    data = null;
    pending = null;
    $("course").hidden = true;
    $("workout-form").hidden = true;
    $("baseline-form").reset();
    $("baseline-form").querySelector("button").disabled = false;
    $("workout-form").querySelector("button").disabled = false;
    for (const id of ["next-step", "session-count", "sessions", "movements", "workout", "workout-message", "baseline-message"]) $(id).replaceChildren();
  }

  function showUnavailable(message, status) {
    $("access-status").textContent = message;
    $("sign-in").hidden = status !== 401;
    $("retry").hidden = status === 401 || status === 403;
  }

  const current = version => {
    const latest = identity();
    return version === generation && latest.token === active.token && latest.userId === active.userId;
  };

  async function request(suffix = "", method = "GET", body, route = endpoint) {
    const result = await window.MaatApiClient.request(route + suffix, {
      auth: false, method, body, headers: { Authorization: "Bearer " + active.token }
    });
    if (!result.ok) {
      const error = Error(result.payload?.error?.message || "Unable to connect. Please try again.");
      error.status = result.response?.status;
      throw error;
    }
    const resultData = result.payload?.data;
    if (!resultData || resultData.userId !== active.userId) throw Error("Unable to confirm your account.");
    return resultData;
  }

  function renderWorkout() {
    const workout = data.workouts.find(item => item.id === $("workout").value);
    $("movements").replaceChildren(...workout.movements.map((movement, index) => {
      const row = element("div", "");
      row.className = "movement";
      const label = element("label", "Completed " + movement.unit);
      const input = document.createElement("input");
      input.id = "amount-" + index;
      input.type = "number";
      input.min = 0;
      input.max = 600;
      input.step = 1;
      label.htmlFor = input.id;
      row.append(element("strong", movement.name + " · " + movement.target), element("p", movement.cue), label, input);
      return row;
    }));
  }

  function render() {
    $("course").hidden = false;
    $("retry").hidden = true;
    $("access-status").textContent = "";
    $("setup").value = data.baseline?.setup || "";
    $("baseline-reps").value = data.baseline?.reps ?? "";
    const canTrain = !!data.baseline?.reps;
    $("workout-form").hidden = !canTrain;
    const suggestion = data.workouts.find(item => item.id === data.nextWorkout);
    $("next-step").textContent = canTrain ? "Next workout · " + suggestion.id + " — " + suggestion.name :
      data.baseline ? "Try an easier setup or a smaller range you can control, then update your baseline." :
      "Start with the lesson, then save your first baseline.";
    if (canTrain) {
      $("workout").replaceChildren(...data.workouts.map(workout => new Option(workout.id + " — " + workout.name, workout.id)));
      $("workout").value = data.nextWorkout;
      renderWorkout();
    }
    $("session-count").textContent = data.sessionCount ?
      `${data.sessionCount} saved ${data.sessionCount === 1 ? "workout" : "workouts"}. Showing the latest ${data.sessions.length}.` :
      "Your saved workouts will appear here.";
    $("sessions").replaceChildren(...data.sessions.map(session => {
      const row = element("li", "");
      row.append(element("strong", `Workout ${session.workoutId} · ${new Date(session.savedAt).toLocaleDateString()}`), element("p", session.setup),
        element("p", session.results.filter(item => item.amount > 0).map(item => `${item.name} · ${item.amount} ${item.unit}`).join(" · ")));
      return row;
    }));
  }

  async function load(force = false) {
    const next = identity();
    if (!force && next.token === active.token && next.userId === active.userId) return;
    active = next;
    clear();
    const version = generation;
    if (!active.token || !active.userId) return showUnavailable("Sign in to open your Level 0 course.", 401);
    $("sign-in").hidden = true;
    $("retry").hidden = true;
    $("access-status").textContent = "Loading your course…";
    try {
      const result = await request();
      if (!current(version)) return;
      data = result;
      render();
      loadGraduation();
    } catch (error) {
      if (current(version)) showUnavailable(error.message, error.status);
    }
  }

  async function save(form, suffix, method, body, success) {
    const version = generation;
    const message = $(form === "baseline-form" ? "baseline-message" : "workout-message");
    const buttons = [...$("course").querySelectorAll("button")];
    buttons.forEach(button => { button.disabled = true; });
    message.textContent = "Saving…";
    try {
      const result = await request(suffix, method, body);
      if (!current(version)) return;
      data = result;
      pending = null;
      render();
      message.textContent = success;
      if (suffix === "/baseline") loadGraduation();
    } catch (error) {
      if (!current(version)) return;
      if (error.status === 401 || error.status === 403) {
        clear();
        showUnavailable(error.message, error.status);
      } else {
        if (error.status === 400) pending = null;
        message.textContent = error.message;
        if (error.status === 409) $("retry").hidden = false;
      }
    } finally {
      if (current(version)) buttons.forEach(button => { button.disabled = false; });
    }
  }

  function renderGraduation(result) {
    const attempt = result.attempt;
    const status = attempt?.status;
    $("graduation-workspace").hidden = false;
    $("graduation-guide").open ||= Boolean(status);
    $("level-one-link").hidden = !result.level1Unlocked;
    $("graduation-form").hidden = !result.baselineReady || status === "pending" || status === "approved";
    $("graduation-feedback").textContent = attempt?.feedback || "";
    $("graduation-feedback").hidden = !attempt?.feedback;
    $("graduation-status").textContent = status === "approved" ? "Level 0 verified. Level 1 is open." :
      status === "pending" ? `${attempt.reps} valid reps reported. Waiting for your trainer’s review.` :
      status === "revise" ? "Practice using your trainer’s feedback, then submit a fresh attempt." :
      result.baselineReady ? "Ready to record an observed graduation attempt." : "Save a baseline with a controlled rep to begin.";
  }

  async function loadGraduation() {
    if (levelOne || graduationDraft) return;
    const accountVersion = generation;
    const version = ++graduationVersion;
    try {
      const result = await request("/graduation", "GET", undefined, baseEndpoint);
      if (current(accountVersion) && version === graduationVersion) renderGraduation(result);
    } catch (error) {
      if (current(accountVersion) && version === graduationVersion) {
        $("graduation-workspace").hidden = error.status === 403;
        $("graduation-form").hidden = true;
        $("level-one-link").hidden = true;
        $("graduation-feedback").hidden = true;
        $("graduation-status").textContent = error.message;
      }
    }
  }

  $("graduation-reload").addEventListener("click", () => {
    graduationDraft = null;
    loadGraduation();
  });
  $("graduation-form").addEventListener("submit", async event => {
    event.preventDefault();
    const accountVersion = generation;
    const version = ++graduationVersion;
    const reps = $("graduation-reps").valueAsNumber;
    if (graduationDraft && graduationDraft.reps !== reps) {
      $("graduation-status").textContent = "Retry with the original rep count, or refresh to check the previous submission.";
      return;
    }
    graduationDraft ||= { id: crypto.randomUUID(), reps, seconds: 60 };
    const button = event.target.querySelector("button");
    button.disabled = true;
    $("graduation-reload").disabled = true;
    $("graduation-status").textContent = "Sending for review…";
    try {
      const result = await request("/graduation", "POST", graduationDraft, baseEndpoint);
      if (current(accountVersion) && version === graduationVersion) {
        graduationDraft = null;
        $("graduation-form").reset();
        renderGraduation(result);
      }
    } catch (error) {
      if (current(accountVersion) && version === graduationVersion) {
        if (error.status === 400 || error.status === 409) graduationDraft = null;
        $("graduation-status").textContent = error.message;
      }
    } finally {
      if (current(accountVersion) && version === graduationVersion) {
        button.disabled = false;
        $("graduation-reload").disabled = false;
      }
    }
  });

  $("baseline-form").addEventListener("submit", event => {
    event.preventDefault();
    if (pending) {
      $("baseline-message").textContent = "Retry the pending workout before changing your baseline.";
      return;
    }
    save("baseline-form", "/baseline", "PUT", { setup: $("setup").value, reps: $("baseline-reps").valueAsNumber }, "Baseline saved.");
  });
  $("workout").addEventListener("change", renderWorkout);
  $("workout-form").addEventListener("submit", event => {
    event.preventDefault();
    const selected = data.workouts.find(item => item.id === $("workout").value);
    const draft = { workoutId: selected.id, baselineAt: data.baseline.savedAt,
      results: selected.movements.map((_, index) => Number($("amount-" + index).value)) };
    if (!draft.results.some(Boolean)) {
      $("workout-message").textContent = "Enter at least one completed exercise.";
      return;
    }
    const fingerprint = JSON.stringify(draft);
    if (pending && pending.fingerprint !== fingerprint) {
      $("workout-message").textContent = "Restore the original values and retry, or reload to check whether the previous save went through.";
      $("retry").hidden = false;
      return;
    }
    pending ||= { fingerprint, idempotencyKey: crypto.randomUUID() };
    save("workout-form", "/sessions", "POST", { ...draft, idempotencyKey: pending.idempotencyKey }, "Workout saved.");
  });
  $("retry").addEventListener("click", () => load(true));
  window.addEventListener("auth:changed", () => { if (ready) load(); });
  window.addEventListener("pagehide", clear);
  window.addEventListener("pageshow", event => { if (ready && event.persisted) load(true); });
  auth.whenReady().then(() => { ready = true; load(true); }).catch(() => showUnavailable("Unable to check your sign-in.", 401));
})();
