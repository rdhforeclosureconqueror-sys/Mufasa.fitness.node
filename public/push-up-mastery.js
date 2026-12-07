(function () {
  "use strict";

  const $ = id => document.getElementById(id);
  const endpoint = "/api/me/push-up-mastery";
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

  if (fromRugby) {
    $("return-link").href = "/rugby-player.html";
    $("return-link").textContent = "Back to My Rugby HQ";
  }
  $("sign-in").href = "/login.html?returnTo=" + encodeURIComponent(location.pathname + location.search);

  function clear() {
    generation++;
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

  async function request(suffix = "", method = "GET", body) {
    const result = await window.MaatApiClient.request(endpoint + suffix, {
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
