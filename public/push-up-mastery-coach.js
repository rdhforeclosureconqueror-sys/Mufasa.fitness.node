(function () {
  "use strict";

  const $ = id => document.getElementById(id);
  const athlete = new URLSearchParams(location.search).get("athlete");
  const endpoint = "/api/trainer/clients/" + encodeURIComponent(athlete || "") + "/push-up-mastery";
  const form = $("review-form");
  const buttons = [...form.querySelectorAll("button"), $("reload-review")];
  const auth = window.AuthStateRuntime;
  let activeToken, generation = 0, pendingId = null, ready = false;

  function token() {
    const state = auth.getCanonicalAuthState();
    return state?.isAuthenticated ? state.token : null;
  }

  function clear() {
    generation++;
    pendingId = null;
    form.reset();
    form.hidden = true;
    $("review-assessment").hidden = true;
    for (const id of ["review-athlete", "review-attempt", "review-feedback"]) $(id).textContent = "";
    buttons.forEach(button => { button.disabled = false; });
  }

  function render(data) {
    const attempt = data.attempt;
    $("review-assessment").hidden = false;
    $("review-athlete").textContent = "Athlete · " + data.userId;
    $("review-attempt").textContent = attempt ?
      `${attempt.reps} valid reps reported in ${attempt.seconds} seconds · ${new Date(attempt.submittedAt).toLocaleString()}` :
      "This athlete has not submitted an assessment.";
    $("review-feedback").textContent = attempt?.feedback || "";
    pendingId = attempt?.status === "pending" ? attempt.id : null;
    form.hidden = !pendingId;
    $("review-status").textContent = data.level1Unlocked ? "Level 0 approved. Level 1 is open for this athlete." :
      attempt?.status === "revise" ? "Feedback sent. The athlete can submit another attempt." :
      pendingId ? "Assessment waiting for your decision." : "No assessment waiting for review.";
  }

  async function request(method = "GET", body) {
    const version = generation;
    buttons.forEach(button => { button.disabled = true; });
    $("review-status").textContent = method === "POST" ? "Saving your decision…" : "Loading assessment…";
    try {
      const response = await window.MaatApiClient.request(endpoint, {
        auth: false, method, body, headers: { Authorization: "Bearer " + activeToken }
      });
      if (version !== generation || token() !== activeToken) return;
      if (!response.ok) {
        if ([401, 403].includes(response.response?.status)) clear();
        $("review-status").textContent = response.payload?.error?.message || "Unable to load the assessment. Try again.";
        return;
      }
      if (response.payload?.data?.userId !== athlete) {
        clear();
        $("review-status").textContent = "Unable to confirm the selected athlete.";
        return;
      }
      form.reset();
      render(response.payload.data);
    } finally {
      if (version === generation) buttons.forEach(button => { button.disabled = false; });
    }
  }

  function load() {
    clear();
    activeToken = token();
    if (!activeToken || !athlete) {
      $("review-status").textContent = "Sign in as the assigned trainer and select an athlete from Trainer Workspace.";
      return;
    }
    request();
  }

  form.addEventListener("submit", event => {
    event.preventDefault();
    if (!pendingId || token() !== activeToken) return;
    const decision = event.submitter?.value;
    const formVerified = form.elements.formVerified.checked;
    const plankVerified = form.elements.plankVerified.checked;
    if (decision === "approved" && (!formVerified || !plankVerified)) {
      $("review-status").textContent = "Confirm both observed checks before approving.";
      return;
    }
    request("POST", { id: pendingId, decision, formVerified, plankVerified, feedback: form.elements.feedback.value });
  });
  $("reload-review").addEventListener("click", load);
  window.addEventListener("auth:changed", () => { if (ready && token() !== activeToken) load(); });
  window.addEventListener("pagehide", clear);
  window.addEventListener("pageshow", event => { if (ready && event.persisted) load(); });
  auth.whenReady().then(() => { ready = true; load(); }).catch(() => {
    $("review-status").textContent = "Trainer sign-in could not be confirmed.";
  });
})();
