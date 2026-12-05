(() => {
  "use strict";

  function report(message) {
    const status = document.getElementById("motionLabLaunchStatus");
    if (!status) return;
    status.hidden = false;
    status.textContent = message;
  }

  document.addEventListener("click", event => {
    const link = event.target.closest?.("[data-motion-lab-launch]");
    if (!link) return;
    event.preventDefault();
    if (link.getAttribute("aria-disabled") === "true") return;

    const token = window.AuthStateRuntime?.getAuthToken?.();
    if (!token) {
      report("Sign in again to open Motion Lab.");
      return;
    }

    const backendOrigin = window.MaatApiClient.origin();
    // The backend needs a first-party window to establish its HttpOnly session.
    const handoff = new URL("/dev/motion-lab-launch", backendOrigin);
    if (link.dataset.workoutMovements) handoff.searchParams.set("workoutMovements", link.dataset.workoutMovements);
    const popup = window.open(handoff, "_blank");
    if (!popup) {
      report("Allow pop-ups for Milele Fit, then choose Motion Lab again.");
      return;
    }

    report("Opening Motion Lab…");
    link.setAttribute("aria-disabled", "true");

    let authSent = false;
    const finish = message => {
      window.clearTimeout(timeout);
      window.removeEventListener("message", onMessage);
      link.removeAttribute("aria-disabled");
      report(message);
    };
    const timeout = window.setTimeout(() => {
      finish("Motion Lab did not respond. Try opening it again.");
      popup.close();
    }, 10000);

    function onMessage(message) {
      if (message.origin !== backendOrigin || message.source !== popup) return;

      switch (message.data?.type) {
        case "pocketpt:motion-lab-ready":
          if (authSent) break;
          if (window.AuthStateRuntime.getAuthToken() !== token) {
            finish("Your sign-in changed. Choose Motion Lab again.");
            popup.close();
            break;
          }
          authSent = true;
          popup.postMessage({ type: "pocketpt:motion-lab-auth", token }, backendOrigin);
          break;
        case "pocketpt:motion-lab-launched":
          if (authSent) finish("Motion Lab opened in a new tab.");
          break;
        case "pocketpt:motion-lab-error": {
          const code = message.data.code;
          const detail = typeof code === "string" && /^[a-z][a-z0-9_]{0,79}$/.test(code) ? ` (${code})` : "";
          finish(`Motion Lab could not verify access${detail}. Try opening it again.`);
          popup.close();
          break;
        }
      }
    }

    window.addEventListener("message", onMessage);
  });
})();
