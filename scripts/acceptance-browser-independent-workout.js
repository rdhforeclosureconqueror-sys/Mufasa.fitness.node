"use strict";
const { chromium } = require("playwright"), assert = require("node:assert/strict"), fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const env = { NODE_ENV: "test", AUTH_TEST_LOGIN_FIXTURE_ENABLED: "true", MEMBERSHIP_GATE_TEST_ENFORCED: "true", AUTH_TOKEN_SECRET: "independent-workout-isolated-auth-secret", PILOT_LOGIN_PASSWORD: "independent-isolated-password", LOGIN_SEED_EMAIL: "isolated-admin@example.invalid", RESEND_API_KEY: "" };
const previous = Object.fromEntries(Object.keys(env).map(key => [key, process.env[key]])); Object.assign(process.env, env);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "independent-browser-"));
const { createWorldBridgeApp } = require("../world-bridge-server");
let server, browser; const checks = []; let firstFailure = null, stepName = "setup";
async function step(name, fn) { stepName = name; await fn(); checks.push({ name, status: "PASS_LOCAL_BROWSER" }); }
(async () => { try {
  server = createWorldBridgeApp({ dataDir: dir }).listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve)); const base = "http://127.0.0.1:" + server.address().port;
  browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}) });
  async function api(route, token, method = "GET", body) { const response = await fetch(base + route, { method, headers: { "content-type": "application/json", ...(token ? { authorization: "Bearer " + token } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { status: response.status, body: await response.json() }; }
  async function login(id) { const result = await api("/api/auth/login", null, "POST", { email: id + "@example.invalid", password: env.PILOT_LOGIN_PASSWORD, testUserId: id }); assert.equal(result.status, 200); return result.body.token; }
  async function context(token) {
    const result = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
    await result.addInitScript(({ base, token }) => { window.MAAT_BACKEND_ORIGIN = base; if (token) sessionStorage.setItem("maatAuthToken", token); }, { base, token });
    await result.route("**/*", route => new URL(route.request().url()).origin === base ? route.continue() : route.abort()); return result;
  }
  const anonymous = await context(), signedOut = await anonymous.newPage();
  await step("signed-out-access-and-safe-return", async () => {
    await signedOut.goto(base + "/independent-workouts.html?from=rugby");
    await signedOut.getByText("Sign in to import and save your completed workouts.", { exact: true }).waitFor();
    assert.equal(await signedOut.locator("#review").isDisabled(), true);
    assert.equal(await signedOut.locator("#return-link").getAttribute("href"), "/rugby-player.html");
    assert.match(await signedOut.locator("#access-link").getAttribute("href"), /returnTo=%2Findependent-workouts.html%3Ffrom%3Drugby/);
  }); await anonymous.close();
  const free = await login("journal_free_browser"), lockedContext = await context(free), locked = await lockedContext.newPage();
  await step("entitlement-errors-are-visible", async () => {
    await locked.goto(base + "/independent-workouts.html"); await locked.locator("#history-status").filter({ hasText: "active membership" }).waitFor();
    assert.equal(await locked.locator("#access-link").getAttribute("href"), "/community-hub.html");
  }); await lockedContext.close();
  const token = await login("journal_browser_member"); assert.equal((await api("/api/me/trial-access/accept", token, "POST", { accepted: true })).status, 200);
  const memberContext = await context(token), page = await memberContext.newPage(); let firstKey;
  await step("paste-edit-preview-and-explicit-custom-confirmation", async () => {
    await page.goto(base + "/independent-workouts.html?from=fitness");
    await page.getByText("Signed in. Your journal is private to your account.", { exact: true }).waitFor();
    await page.locator("#workout-title").fill("My tested workout"); await page.locator("#workout-text").fill("pushup | 2x10 | 5 kg\nMy custom row | 1x8 | 20 lb\nPlank | 1x30s");
    await page.locator("#import-text").click(); assert.equal(await page.locator(".exercise").count(), 3);
    await page.getByRole("spinbutton", { name: "Reps, exercise 1, set 1", exact: true }).fill("12");
    await page.locator("#review").click(); await page.locator("#review-panel").waitFor({ state: "visible" });
    assert.match(await page.locator("#totals").innerText(), /4 sets · 30 reps/);
    assert.equal(await page.locator("#save").isDisabled(), true); assert.equal((await api("/api/me/independent-workouts", token)).body.data.total, 0, "preview never persists");
    await page.getByRole("checkbox", { name: /My custom row/ }).check(); assert.equal(await page.locator("#save").isEnabled(), true);
  });
  await step("lost-save-response-reload-retry-creates-exactly-one-workout", async () => {
    let loseResponse = true;
    await page.route("**/api/me/independent-workouts", async route => {
      if (route.request().method() !== "POST") return route.continue();
      const payload = route.request().postDataJSON(); firstKey ||= payload.idempotencyKey; assert.equal(payload.idempotencyKey, firstKey);
      if (loseResponse) { loseResponse = false; const response = await route.fetch(); assert.equal(response.status(), 201); return route.abort("failed"); }
      return route.continue();
    });
    await page.locator("#save").click(); await page.getByRole("button", { name: "Retry save", exact: true }).waitFor();
    assert.equal(await page.locator("#new-workout").isDisabled(), true);
    await page.reload(); await page.getByRole("button", { name: "Retry save", exact: true }).waitFor();
    assert.equal(await page.locator("#workout-title").inputValue(), "My tested workout");
    await page.locator("#save").click(); await page.getByRole("button", { name: "Workout saved", exact: true }).waitFor();
    const result = await api("/api/me/independent-workouts", token); assert.equal(result.body.data.total, 1); assert.equal(result.body.data.items[0].reps, 30);
    await page.locator("#history-status").filter({ hasText: "1 of 1" }).waitFor();
    assert.equal((await api("/api/progress/dashboard", token)).body.data.workoutsCompleted, 1);
    await page.locator("#history summary").click(); assert.match(await page.locator("#history").innerText(), /My custom row/);
  });
  await step("invalid-import-is-not-partially-added-and-file-input-works", async () => {
    await page.locator("#new-workout").click(); await page.locator("#workout-text").fill("Pushup | 2x10\nnot a dose"); await page.locator("#import-text").click();
    assert.match(await page.locator("#journal-status").innerText(), /Line 2/); assert.equal(await page.locator(".exercise").count(), 0);
    await page.locator("#workout-file").setInputFiles({ name: "my-workout.txt", mimeType: "text/plain", buffer: Buffer.from("Pushup | 1x10") });
    await page.waitForFunction(() => document.getElementById("workout-text").value === "Pushup | 1x10"); await page.locator("#import-text").click();
    assert.equal(await page.locator(".exercise").count(), 1);
  });
  await step("manual-entry-edit-invalidates-review-and-untrusted-names-stay-text", async () => {
    await page.locator("#new-workout").click(); await page.locator("#add-exercise").click();
    await page.getByLabel("Exercise name", { exact: true }).fill('<img src=x onerror="window.injected=true">');
    await page.getByRole("spinbutton", { name: "Reps, exercise 1, set 1", exact: true }).fill("5");
    await page.locator("#review").click(); await page.locator("#review-panel").waitFor({ state: "visible" }); assert.equal(await page.locator("#matches img").count(), 0);
    assert.equal(await page.evaluate(() => window.injected), undefined);
    await page.getByLabel("Exercise name", { exact: true }).fill("pushup"); assert.equal(await page.locator("#review-panel").isHidden(), true); assert.equal(await page.locator("#save").isDisabled(), true);
  });
  await step("mobile-desktop-layout-and-account-boundary", async () => {
    for (const width of [320, 390, 1280]) { await page.setViewportSize({ width, height: 844 }); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, "overflow at " + width); }
    if (process.env.INDEPENDENT_WORKOUT_SCREENSHOT) await page.screenshot({ path: process.env.INDEPENDENT_WORKOUT_SCREENSHOT, fullPage: true });
    await page.evaluate(() => window.AuthStateRuntime.setCanonicalAuthState({ token: null, user: null }));
    assert.equal(await page.locator("#history details").count(), 0); assert.equal(await page.locator(".exercise").count(), 0); assert.equal(await page.locator("#review").isDisabled(), true);
  });
} catch (error) { firstFailure = { step: stepName, message: error.message }; process.exitCode = 1; }
finally { await browser?.close(); if (server) await new Promise(resolve => server.close(resolve)); fs.rmSync(dir, { recursive: true, force: true }); for (const [key, value] of Object.entries(previous)) if (value === undefined) delete process.env[key]; else process.env[key] = value;
 console.log(JSON.stringify({ kind: "IndependentWorkoutBrowserAcceptance", checks, firstFailure, productionVerified: false, physicalDeviceVerified: false, humanAcceptance: false }, null, 2)); }
})();
