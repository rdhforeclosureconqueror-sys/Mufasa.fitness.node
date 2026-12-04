"use strict";

const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");

Object.assign(process.env, { NODE_ENV: "test", MEMBERSHIP_GATE_TEST_ENFORCED: "true", AUTH_TOKEN_SECRET: "quick-workout-browser-test-only-secret", RESEND_API_KEY: "" });
const { createWorldBridgeApp } = require("../world-bridge-server");

async function main() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quick-workout-browser-"));
  const server = createWorldBridgeApp({ dataDir: dir }).listen(0, "127.0.0.1");
  const localFetch = global.fetch;
  let browser;
  try {
    await new Promise(resolve => server.once("listening", resolve));
    const base = "http://127.0.0.1:" + server.address().port;
    global.fetch = (url, options) => {
      if (new URL(url).origin !== base) throw Error("Only local traffic in simulated member tests");
      return localFetch(url, options);
    };
    async function api(route, token, body) {
      const response = await fetch(base + route, {
        method: body ? "POST" : "GET",
        headers: { ...(token ? { Authorization: "Bearer " + token } : {}), ...(body ? { "Content-Type": "application/json" } : {}) },
        body: body ? JSON.stringify(body) : undefined
      });
      assert.ok(response.ok, route + " returned " + response.status);
      return response.json();
    }
    async function register(name) {
      const account = { name, email: crypto.randomUUID() + "@example.invalid", password: crypto.randomBytes(18).toString("hex") };
      const result = await api("/api/auth/register", null, account);
      await api("/api/me/trial-access/accept", result.token, { accepted: true });
      return { ...account, ...result };
    }
    const mae = await register("Mae Scenario"), jordan = await register("Jordan Scenario");
    browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH });
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
      locale: "en-US", timezoneId: "America/Chicago", serviceWorkers: "block"
    });
    await context.addInitScript(origin => { window.MAAT_BACKEND_ORIGIN = origin; }, base);
    await context.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.origin !== base) return route.abort();
      if (url.pathname !== "/runtime-config.js") return route.continue();
      const response = await route.fetch();
      return route.fulfill({ response, contentType: "application/javascript",
        body: (await response.text()).replaceAll("https://mufasa-fitness-node.onrender.com", base) });
    });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const journal = "/api/me/independent-workouts";
    const build = page.getByRole("button", { name: "Build my workout" });
    const start = page.getByRole("button", { name: "Start workout" });
    const area = page.locator("#quick-result");
    const startLink = page.getByRole("link", { name: "Get a workout" });
    async function answer(location) {
      await page.selectOption("#quick-age", "65_plus");
      await page.selectOption("#quick-time", "20");
      await page.selectOption("#quick-focus", "legs_balance");
      await page.selectOption("#quick-location", location);
      await page.selectOption("#quick-experience", "starting");
      await page.selectOption("#quick-readiness", "ready");
    }
    await page.goto(base + "/fitness.html");
    await page.locator("#access-link").click();
    await page.locator("#email").fill(mae.email);
    await page.locator("#password").fill(mae.password);
    await page.locator("#submit").click();
    await page.waitForURL("**/fitness.html");
    await startLink.click();
    await build.waitFor();
    console.log("PASS My Fitness sign-in and workout entry");

    await answer("gym");
    await page.getByText("Equipment available today (optional)").click();
    await page.getByLabel("Stable chair").check();
    await page.getByLabel("Leg press").check();
    await build.click();
    await area.getByRole("heading", { name: "Legs and balance quick workout" }).waitFor();
    assert.match(await area.innerText(), /Chair sit-to-stand/);
    assert.match(await area.innerText(), /Supported side-to-side weight shift/);
    const overview = area.locator(":scope > .workout-anatomy-panel");
    assert.equal(await overview.getAttribute("open"), "");
    const overviewMap = overview.frameLocator("iframe");
    await overviewMap.locator("#models figure[data-model=neutral-male][data-view=anterior] [data-region-id][aria-label*='primary']").first().waitFor({state:"attached"});
    assert.equal(await overviewMap.locator("#model").inputValue(), "neutral-male");
    assert.match(await overview.innerText(), /quadriceps/);
    const firstCard = area.locator("li").first();
    const photo = firstCard.locator(".workout-visual img");
    await photo.waitFor();
    await page.waitForFunction(() => [...document.querySelectorAll("#quick-result .workout-visual img")].every(img => img.complete && img.naturalWidth > 0));
    assert.equal(await area.locator(".workout-visual img").count(), 3);
    await firstCard.locator("summary").click();
    const map = firstCard.frameLocator("iframe");
    await map.locator("#models figure[data-model=neutral-female] [data-region-id][aria-label*='primary']").first().waitFor({ state: "attached" });
    assert.equal(await map.locator("#model").inputValue(), "neutral-female");
    await map.locator("#model").selectOption("neutral-male");
    await map.locator("#view").selectOption("posterior");
    await map.locator("#models[data-model=neutral-male][data-view=posterior] figure[data-model=neutral-male][data-view=posterior]").waitFor();
    console.log("PASS Three movement illustrations and the embedded female and male front/back anatomy viewer");
    await page.getByRole("button", { name: "Swap Chair sit-to-stand" }).click();
    assert.match(await photo.getAttribute("src"), /mini-squat\.webp$/);
    assert.match(await area.innerText(), /Supported mini squat/);
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 844 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    }
    await start.click();
    assert.equal((await api(journal, mae.token)).data.total, 0);
    console.log("PASS 75-year-old beginner gym preview, swap, mobile width, and no automatic completion");

    const review = page.getByRole("button", { name: "Review in Workout Journal" });
    await review.click();
    await area.getByText("Enter at least one completed set").waitFor();
    await page.getByLabel("Supported mini squat, set 1, actual reps").fill("4");
    await review.click();
    await page.waitForURL("**/independent-workouts.html?from=fitness-home&draft=quick-workout");
    await page.getByText("Your completed sets are ready to review.").waitFor();
    assert.equal(await page.locator("#exercise-editor .exercise").count(), 1);
    assert.match(await page.locator("#exercise-editor .workout-visual img").getAttribute("src"), /mini-squat\.webp$/);
    assert.equal(await page.getByLabel("Reps, exercise 1, set 1", { exact: true }).inputValue(), "4");
    await page.locator("#review").click();
    await page.locator("#review-panel").waitFor();
    const custom = page.locator("#matches input[type=checkbox]");
    if (await custom.count()) await custom.check();
    await page.locator("#save").click();
    await page.getByRole("button", { name: "Workout saved", exact: true }).waitFor();
    const saved = (await api(journal, mae.token)).data;
    assert.equal(saved.total, 1);
    assert.equal(saved.items[0].measuredTotals.reps, 4);
    assert.equal(saved.items[0].measuredTotals.sets, 1);
    await page.locator("#return-link").click();
    await page.locator("#recent-workouts").getByText(/Legs and balance quick workout/).waitFor();
    await page.reload();
    await page.locator("#recent-workouts").getByText(/Legs and balance quick workout/).waitFor();
    console.log("PASS Journal imports only entered sets, saves explicitly, and returns to same-account refresh readback");

    await startLink.click();
    await answer("home");
    await build.click();
    await start.waitFor();
    assert.match(await area.innerText(), /Supported mini squat/);
    await page.selectOption("#quick-readiness", "review");
    await build.click();
    await area.getByRole("heading", { name: "Review before exercise" }).waitFor();
    assert.equal(await start.count(), 0);
    console.log("PASS Home without gym equipment and concern routes to review");

    await page.evaluate(({ token, user }) => window.AuthStateRuntime.setCanonicalAuthState({ token, user }), jordan);
    assert.equal(await area.isHidden(), true);
    assert.equal(await page.locator("#quick-age").inputValue(), "");
    await page.goto(base + journal.replace("/api/me", "") + ".html?from=fitness-home&draft=quick-workout");
    await page.getByText("Your saved workouts will appear here.").waitFor();
    assert.equal(await page.locator("#exercise-editor .exercise").count(), 0);
    assert.equal((await api(journal, jordan.token)).data.total, 0);
    assert.equal((await api(journal, mae.token)).data.total, 1);
    console.log("PASS Account switch clears the review and preserves isolated journals");
  } finally {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
    global.fetch = localFetch;
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
