(() => {
  "use strict";

  function report(message) {
    const status = document.getElementById("motionLabLaunchStatus");
    if (!status) return;
    status.hidden = false;
    status.textContent = message;
  }

  document.addEventListener("click", async event => {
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
    const handoff = new URL("/dev/motion-lab-launch", backendOrigin);
    if (link.hasAttribute("data-movement-intelligence")) handoff.searchParams.set("destination", "movement-intelligence");
    if (link.dataset.workoutMovements) handoff.searchParams.set("workoutMovements", link.dataset.workoutMovements);
    const popup = window.open("about:blank", "_blank");
    if (popup) {
      popup.opener = null;
      popup.document.body.textContent = "Opening Motion Lab…";
    }

    report("Opening Motion Lab…");
    link.setAttribute("aria-disabled", "true");
    try {
      const response = await fetch(backendOrigin + "/api/dev/motion-lab/ticket", {
        method: "POST",
        credentials: "omit",
        headers: { Authorization: "Bearer " + token },
        signal: AbortSignal.timeout(30000)
      });
      if (!response.ok) {
        throw Error(response.status === 401 ? "Sign in again to open Motion Lab."
          : response.status === 403 ? "This account does not have Motion Lab access."
          : "Motion Lab is unavailable. Try opening it again.");
      }
      const { data } = await response.json();
      if (!/^[A-Za-z0-9_-]{43}$/.test(data?.ticket)) throw Error("Motion Lab did not provide a launch pass.");
      if (window.AuthStateRuntime.getAuthToken() !== token) throw Error("Your sign-in changed. Choose Motion Lab again.");

      // Only the one-time pass travels in the fragment. It is exchanged on the
      // backend origin, where Safari can set the session as a first-party cookie.
      handoff.hash = new URLSearchParams({ ticket: data.ticket });
      if (popup && !popup.closed) {
        popup.location.replace(handoff.href);
        report("Motion Lab opened in a new tab.");
      } else {
        window.location.assign(handoff.href);
      }
    } catch (error) {
      popup?.close();
      report(error instanceof TypeError || error.name === "TimeoutError"
        ? "Motion Lab could not connect. Try opening it again." : error.message);
    } finally {
      link.removeAttribute("aria-disabled");
    }
  });
})();
