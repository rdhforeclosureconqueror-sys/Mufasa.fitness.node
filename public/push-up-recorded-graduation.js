(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const auth = window.AuthStateRuntime;
  const mode = new URLSearchParams(location.search).get("view");
  const staff = mode === "staff";
  const reviewer = staff || mode === "community";
  const endpoint = staff ? "/api/admin/push-up-mastery/recorded" : reviewer ?
    "/api/push-up-mastery/community-review" : "/api/me/push-up-mastery/recorded";
  const form = $("send");
  let version = 0, pending, attemptId, activeToken, busy = false;
  const token = () => auth.getCanonicalAuthState()?.token;
  const el = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
  $("sign-in").href = "/login.html?returnTo=" + encodeURIComponent(location.pathname + location.search);
  if (reviewer) $("title").textContent = staff ? "Milele Fit final video reviews" : "Review a recorded attempt";

  function setBusy(value) {
    busy = value;
    document.querySelectorAll("button").forEach(button => { button.disabled = value; });
  }

  async function action(path, method, body) {
    const observedVersion = version;
    const observedToken = token();
    if (busy || !observedToken || observedToken !== activeToken) return;
    setBusy(true);
    try {
      const result = await window.MaatApiClient.request(endpoint + path, {
        auth: false, method, body, headers: { Authorization: "Bearer " + observedToken }
      });
      if (observedVersion !== version || observedToken !== token()) return;
      if (!result.ok) {
        if (result.response?.status === 401 || result.response?.status === 403) {
          clear();
          $("sign-in").hidden = result.response?.status !== 401;
        }
        $("status").textContent = result.payload?.error?.message || "We couldn’t complete that request. Try again.";
        return;
      }
      if (!reviewer) {
        pending = null;
        if (method !== "GET") form.reset();
        renderMember(result.payload.data);
      } else if (method === "GET") renderQueue(result.payload.data.attempts);
      else {
        setBusy(false);
        await action("", "GET");
      }
    } finally {
      if (observedVersion === version) setBusy(false);
    }
  }

  function renderMember(data) {
    const entry = data.attempt;
    attemptId = entry?.status === "pending" ? entry.id : null;
    $("instructions").hidden = false;
    $("submission").hidden = false;
    $("withdraw").hidden = !attemptId;
    form.hidden = !data.baselineReady || Boolean(attemptId) || data.level2Eligible;
    $("status").textContent = data.level2Eligible ? "Graduation approved. You’ve earned Level 2 eligibility." :
      entry?.status === "revise" ? "Review the feedback and submit a fresh attempt." :
      attemptId ? "Your video is pending final Milele Fit verification." :
      data.baselineReady ? "Submit a recorded attempt when you’re ready." : "Save a Level 1 baseline with a controlled rep before submitting.";
    $("attempt").textContent = entry ? `${entry.left} left · ${entry.right} right. ${entry.feedback || (entry.audience === "community" ?
      `${entry.community.passes} community passes · ${entry.community.concerns} concerns.` : "Staff-only review.")}` : "";
  }

  function renderQueue(entries) {
    $("status").textContent = entries.length ? "Watch the full clip before recording a review." : "There are no pending attempts to review.";
    $("queue").replaceChildren(...entries.map(entry => {
      const card = el("section", "");
      card.className = "panel";
      const link = el("a", "Watch recording");
      link.href = entry.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      card.append(el("h2", entry.participant ? "Participant · " + entry.participant : "One-arm push-up attempt"), link,
        el("p", `${entry.left} left · ${entry.right} right · ${entry.format === "five" ? "Switch every five" : "Alternate each rep"}`),
        el("p", `Community feedback · ${entry.community.passes} passes, ${entry.community.concerns} concerns`));
      if (!staff && entry.alreadyReviewed) {
        card.append(el("p", "Your review was recorded."));
        return card;
      }
      const controls = document.createElement("form");
      const feedback = document.createElement("textarea");
      const verified = document.createElement("input");
      if (staff) {
        feedback.required = true;
        feedback.minLength = 3;
        feedback.maxLength = 600;
        verified.type = "checkbox";
        const label = el("label", " Feedback for the participant ");
        label.append(feedback);
        const standard = el("label", " I verified continuous 60-second timing, both arms, the switching format, depth, stance and torso control.");
        standard.prepend(verified);
        controls.append(label, el("br", ""), standard);
      }
      const buttons = el("div", "");
      buttons.className = "actions";
      for (const [value, label] of staff ? [["approved", "Approve graduation"], ["revise", "Request another attempt"]] :
        [["pass", "Meets the standard"], ["concern", "Flag a concern"]]) {
        const button = el("button", label);
        button.type = "submit";
        button.value = value;
        buttons.append(button);
      }
      controls.append(buttons);
      controls.addEventListener("submit", event => {
        event.preventDefault();
        const verdict = event.submitter?.value;
        if (!verdict) return;
        action("/" + entry.id, "POST", staff ? { verdict, feedback: feedback.value, verified: verified.checked } : { verdict });
      });
      card.append(controls);
      return card;
    }));
  }

  function clear() {
    version++;
    attemptId = null;
    pending = null;
    form.reset();
    $("submission").hidden = true;
    $("instructions").hidden = true;
    $("queue").replaceChildren();
    setBusy(false);
  }
  function load() {
    clear();
    activeToken = token();
    $("sign-in").hidden = Boolean(activeToken);
    $("refresh").hidden = !activeToken;
    if (activeToken) action("", "GET");
    else $("status").textContent = "Sign in to continue.";
  }
  form.addEventListener("submit", event => {
    event.preventDefault();
    const fields = new FormData(form);
    const draft = { url: fields.get("url"), left: Number(fields.get("left")), right: Number(fields.get("right")),
      format: fields.get("format"), audience: fields.get("audience"), seconds: 60 };
    const fingerprint = JSON.stringify(draft);
    if (pending?.fingerprint !== fingerprint) pending = { fingerprint, id: crypto.randomUUID() };
    action("", "POST", { ...draft, id: pending.id });
  });
  $("withdraw").addEventListener("click", () => { if (attemptId) action("/" + attemptId, "DELETE"); });
  $("refresh").addEventListener("click", load);
  window.addEventListener("auth:changed", () => { if (activeToken !== token()) load(); });
  window.addEventListener("pagehide", clear);
  window.addEventListener("pageshow", event => { if (event.persisted) load(); });
  auth.whenReady().then(load).catch(() => { $("status").textContent = "Sign-in could not be checked."; });
})();
