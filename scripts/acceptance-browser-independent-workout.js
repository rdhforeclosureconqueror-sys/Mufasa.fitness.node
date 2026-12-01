"use strict";
const { chromium } = require("playwright"), assert = require("node:assert/strict"), fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const env = { NODE_ENV: "test", AUTH_TEST_LOGIN_FIXTURE_ENABLED: "true", MEMBERSHIP_GATE_TEST_ENFORCED: "true", AUTH_TOKEN_SECRET: "independent-workout-isolated-auth-secret", PILOT_LOGIN_PASSWORD: "independent-isolated-password", LOGIN_SEED_EMAIL: "isolated-admin@example.invalid", RESEND_API_KEY: "", OPENAI_API_KEY: "isolated-test-key" };
const previous = Object.fromEntries(Object.keys(env).map(key => [key, process.env[key]])); Object.assign(process.env, env);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "independent-browser-"));
const { createWorldBridgeApp } = require("../world-bridge-server");
let server, browser; const checks = []; let firstFailure = null, stepName = "setup";
async function step(name, fn) { stepName = name; await fn(); checks.push({ name, status: "PASS_LOCAL_BROWSER" }); }
(async () => { try {
  server = createWorldBridgeApp({ dataDir: dir, workoutTextFetch: async (_url, options) => {
    const input = JSON.parse(options.body).input;
    const isFile = Array.isArray(input);
    const text = isFile ? "I completed three sets of ten pushup." : JSON.parse(input).workoutText;
    if (text.includes("connectionfailure")) return { ok: false };
    if (text.includes("late reply")) await new Promise(resolve => setTimeout(resolve, 250));
    const source = "I completed three sets of ten pushup.";
    return { ok: true, json: async () => ({ output: [{ content: [{ type: "output_text", text: JSON.stringify({ ...(isFile ? { transcription:text, fileWarnings:["Check cropped content and all pages against the original."] } : {}), exercises: [{ name: "pushup", sourceText: source, setCountText: "three sets", sets: Array.from({length:3},()=>({reps:"ten",load:null,duration:null,distance:null})), questions: [] }], unresolved: text.includes("forgot") ? [{ sourceText:"My bench press weight was 135 but I forgot the units.", question:"Check the bench press reps, sets and load units, or exclude it." }] : [] }) }] }] }) };
  } }).listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve)); const base = "http://127.0.0.1:" + server.address().port;
  browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}) });
  async function api(route, token, method = "GET", body) { const response = await fetch(base + route, { method, headers: { "content-type": "application/json", ...(token ? { authorization: "Bearer " + token } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { status: response.status, body: await response.json() }; }
  async function login(id) { const result = await api("/api/auth/login", null, "POST", { email: id + "@example.invalid", password: env.PILOT_LOGIN_PASSWORD, testUserId: id }); assert.equal(result.status, 200); return result.body.token; }
  async function context(token) {
    const result = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
    await result.addInitScript(({ base, token }) => { window.SpeechRecognition = class { start(){window.__testSpeech=this;} abort(){this.aborted=true;} };
      window.MAAT_BACKEND_ORIGIN = base; if (token) sessionStorage.setItem("maatAuthToken", token); }, { base, token });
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
  await step("community-entry-has-journal-and-safe-return",async()=>{
    const communityToken=await login("community_journal_browser");
    assert.equal((await api("/api/me/residential-wellness",communityToken,"PUT",{communicationConsent:true,interests:["general_wellness"]})).status,200);
    await api("/api/me/trial-access/accept",communityToken,"POST",{accepted:true});
    const publicContext=await context(communityToken),publicPage=await publicContext.newPage();await publicPage.goto(base+"/community-hub.html");await publicPage.locator('a[href="/independent-workouts.html?from=community"]').waitFor();assert.equal(await publicPage.locator('a[href="/independent-workouts.html?from=community"]').count(),1);
    await publicPage.goto(base+"/independent-workouts.html?from=community");assert.equal(await publicPage.locator("#return-link").getAttribute("href"),"/community-hub.html");await publicContext.close();
  });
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
    await page.unroute("**/api/me/independent-workouts");
  });
  await step("training-overview-shows-own-ledger-coverage-and-missing-nutrition",async()=>{
    await page.locator("#insights-status").filter({hasText:"Overview updated"}).waitFor();
    assert.match(await page.locator("#training-insights").textContent(),/1 independent workouts/);
    assert.match(await page.locator("#training-insights").textContent(),/not measured activation/);
    assert.match(await page.locator("#training-insights").textContent(),/My custom row/);
    assert.match(await page.locator("#training-insights").textContent(),/intake is unknown/);
  });
  await step("saved-workout-and-custom-exercise-reuse-create-drafts-without-saving",async()=>{
    await page.locator("#new-workout").click();
    await page.getByRole("button",{name:"Use workout as a new draft",exact:true}).click();assert.equal(await page.locator(".exercise").count(),3);assert.equal(await page.locator("#save").isDisabled(),true);
    await page.locator("#personal-library summary").filter({hasText:"My custom row"}).click();
    await page.locator("#personal-library details").filter({hasText:"My custom row"}).getByRole("button").click();assert.equal(await page.locator(".exercise").count(),1);assert.equal(await page.getByLabel("Exercise name",{exact:true}).inputValue(),"My custom row");
    await page.locator("#review").click();await page.locator("#review-panel").waitFor({state:"visible"});assert.equal(await page.locator("#save").isDisabled(),true);assert.equal((await api("/api/me/independent-workouts",token)).body.data.total,1);
  });
  await step("voice-final-results-are-editable-text-and-stopped-results-are-discarded",async()=>{
    await page.locator("#new-workout").click();await page.locator("#voice-entry summary").click();await page.locator("#voice-start").click();
    await page.evaluate(()=>{const result=[{transcript:"I completed ten pushups"}];result.isFinal=true;window.__testSpeech.onresult({results:[result]});});
    assert.equal(await page.locator("#workout-text").inputValue(),"I completed ten pushups");assert.equal(await page.locator(".exercise").count(),0);
    await page.locator("#voice-stop").click();await page.evaluate(()=>{const result=[{transcript:"late private text"}];result.isFinal=true;window.__testSpeech.onresult({results:[result]});});assert.equal(await page.locator("#workout-text").inputValue(),"I completed ten pushups");assert.equal((await api("/api/me/independent-workouts",token)).body.data.total,1);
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
  await step("AI-draft-never-saves-without-acknowledgement-review-and-explicit-save", async () => {
    await page.locator("#new-workout").click();
    await page.locator("#workout-text").fill("I completed three sets of ten pushup. My bench press weight was 135 but I forgot the units.");
    await page.getByText("Describe your workout in your own words",{exact:true}).click();
    await page.locator("#interpret-text").click(); await page.locator("#ai-draft-panel").waitFor({state:"visible"});
    assert.match(await page.locator("#ai-questions").innerText(),/units/); assert.equal(await page.locator("#review").isDisabled(),true); assert.equal((await api("/api/me/independent-workouts",token)).body.data.total,1);
    await page.getByRole("spinbutton",{name:"Reps, exercise 1, set 1",exact:true}).fill("12");
    await page.locator("#ai-confirm").check(); assert.equal(await page.locator("#review").isEnabled(),true);
    await page.locator("#review").click(); await page.locator("#review-panel").waitFor({state:"visible"}); assert.match(await page.locator("#totals").innerText(),/32 reps/);
    assert.equal((await api("/api/me/independent-workouts",token)).body.data.total,1,"review does not save");
    await page.locator("#save").click(); await page.getByRole("button",{name:"Workout saved",exact:true}).waitFor();
    assert.equal((await api("/api/me/independent-workouts",token)).body.data.total,2);
  });
  await step("AI-provider-failure-preserves-existing-draft-and-original-text", async () => {
    await page.locator("#new-workout").click(); await page.locator("#workout-text").fill("Pushup | 1x5"); await page.locator("#import-text").click();
    await page.locator("#workout-text").fill("connectionfailure: keep my text"); await page.locator("#interpret-text").click();
    await page.locator("#journal-status").filter({hasText:"temporarily unavailable"}).waitFor();
    assert.equal(await page.getByRole("spinbutton",{name:"Reps, exercise 1, set 1",exact:true}).inputValue(),"5");assert.equal(await page.locator("#workout-text").inputValue(),"connectionfailure: keep my text");
  });
  const fileToken = await login("journal_file_browser"); await api("/api/me/trial-access/accept",fileToken,"POST",{accepted:true});
  const fileContext = await context(fileToken), filePage = await fileContext.newPage();
  await filePage.goto(base + "/independent-workouts.html"); await filePage.getByText("Signed in. Your journal is private to your account.",{exact:true}).waitFor();
  await filePage.locator("#file-import summary").click();
  await step("photo-import-shows-original-and-needs-review-before-explicit-save",async()=>{
    await filePage.locator("#workout-document").setInputFiles({name:"workout.png",mimeType:"image/png",buffer:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a1ioAAAAASUVORK5CYII=","base64")});
    await filePage.waitForFunction(()=>document.querySelector("#file-preview img")?.naturalWidth>0);
    await filePage.locator("#interpret-file").click();await filePage.locator("#ai-draft-panel").waitFor({state:"visible"});
    assert.equal(await filePage.locator("#ai-original img").count(),1);assert.match(await filePage.locator("#ai-sources").textContent(),/AI-read transcription/);assert.equal(await filePage.locator("#review").isDisabled(),true);
    assert.equal((await api("/api/me/independent-workouts",fileToken)).body.data.total,0);
    await filePage.locator("#ai-confirm").check();await filePage.locator("#review").click();await filePage.locator("#review-panel").waitFor({state:"visible"});assert.equal((await api("/api/me/independent-workouts",fileToken)).body.data.total,0);
    await filePage.locator("#save").click();await filePage.getByRole("button",{name:"Workout saved",exact:true}).waitFor();assert.equal((await api("/api/me/independent-workouts",fileToken)).body.data.total,1);
  });
  await step("PDF-import-requires-page-comparison-and-invalid-file-preserves-draft",async()=>{
    await filePage.locator("#new-workout").click();assert.equal(await filePage.locator("#file-preview img").count(),0);
    await filePage.locator("#workout-document").setInputFiles({name:"workout.pdf",mimeType:"application/pdf",buffer:Buffer.from("%PDF-1.7\nfixture\n%%EOF")});await filePage.locator("#interpret-file").click();await filePage.locator("#ai-draft-panel").waitFor({state:"visible"});
    assert.match(await filePage.locator("#ai-original").textContent(),/every page/);assert.equal(await filePage.locator("#ai-original iframe").count(),0);assert.equal(await filePage.locator("#review").isDisabled(),true);
    await filePage.locator("#workout-document").setInputFiles({name:"wrong.png",mimeType:"image/png",buffer:Buffer.from("not an image")});await filePage.locator("#interpret-file").click();await filePage.locator("#journal-status").filter({hasText:"contents must match"}).waitFor();
    assert.equal(await filePage.locator(".exercise").count(),1);assert.match(await filePage.locator("#ai-original").textContent(),/workout.pdf/);assert.equal((await api("/api/me/independent-workouts",fileToken)).body.data.total,1);
  });
  await step("file-response-after-signout-cannot-repopulate-a-draft-or-original",async()=>{
    let release;const gate=new Promise(resolve=>{release=resolve;});
    await filePage.route("**/api/me/independent-workouts/interpret-file",async route=>{const response=await route.fetch();await gate;await route.fulfill({response});});
    await filePage.locator("#workout-document").setInputFiles({name:"workout.pdf",mimeType:"application/pdf",buffer:Buffer.from("%PDF-1.7\nfixture\n%%EOF")});
    const started=filePage.waitForRequest(request=>request.url().endsWith("/interpret-file"));const finished=filePage.waitForResponse(response=>response.url().endsWith("/interpret-file"));await filePage.locator("#interpret-file").click();await started;
    await filePage.evaluate(()=>window.AuthStateRuntime.setCanonicalAuthState({token:null,user:null}));release();await finished;
    assert.equal(await filePage.locator("#ai-draft-panel").isHidden(),true);assert.equal(await filePage.locator("#file-preview").textContent(),"");assert.equal(await filePage.locator("#ai-original").textContent(),"");assert.equal(await filePage.locator(".exercise").count(),0);
  });await fileContext.close();
  const compoundToken=await login("journal_compound_browser");await api("/api/me/trial-access/accept",compoundToken,"POST",{accepted:true});
  await api("/api/me/nutrition/daily-goals",compoundToken,"PUT",{calories:2200,proteinGrams:120});
  const compoundContext=await context(compoundToken),compoundPage=await compoundContext.newPage();await compoundPage.goto(base+"/independent-workouts.html");await compoundPage.getByText("Signed in. Your journal is private to your account.",{exact:true}).waitFor();
  await step("reviewed-compound-components-do-not-inflate-ledger-or-rewards",async()=>{
    await compoundPage.locator("#workout-text").fill("Pushup with Russian Twist | 2 x 10");await compoundPage.locator("#import-text").click();
    await compoundPage.locator(".exercise").getByText("Break down a combined movement",{exact:true}).click();await compoundPage.getByRole("searchbox",{name:"Component search, exercise 1",exact:true}).fill("pushups");await compoundPage.getByRole("button",{name:"Find components",exact:true}).click();await compoundPage.getByRole("button",{name:"Add Pushups component",exact:true}).click();
    await compoundPage.locator(".exercise").getByText("Break down a combined movement",{exact:true}).click();await compoundPage.getByRole("searchbox",{name:"Component search, exercise 1",exact:true}).fill("Russian Twist");await compoundPage.getByRole("button",{name:"Find components",exact:true}).click();await compoundPage.getByRole("button",{name:"Add Russian Twist component",exact:true}).click();
    await compoundPage.locator(".exercise").getByText("Break down a combined movement",{exact:true}).click();await compoundPage.getByRole("spinbutton",{name:"Reps per cycle, exercise 1, component 1",exact:true}).fill("1");await compoundPage.getByRole("spinbutton",{name:"Reps per cycle, exercise 1, component 2",exact:true}).fill("2");
    await compoundPage.locator("#review").click();await compoundPage.locator("#review-panel").waitFor({state:"visible"});assert.match(await compoundPage.locator("#totals").textContent(),/2 sets · 20 reps/);await compoundPage.getByRole("checkbox",{name:/Keep.*as my custom exercise/}).check();assert.equal(await compoundPage.locator("#save").isDisabled(),true);assert.equal((await api("/api/me/independent-workouts",compoundToken)).body.data.total,0);
    await compoundPage.getByRole("checkbox",{name:/I checked the components and cycle counts/}).check();await compoundPage.locator("#save").click();await compoundPage.getByRole("button",{name:"Workout saved",exact:true}).waitFor();
    const history=(await api("/api/me/independent-workouts",compoundToken)).body.data;assert.equal(history.total,1);assert.equal(history.items[0].reps,20);assert.equal(history.items[0].sets,2);assert.equal(history.items[0].exercises[0].components.length,2);assert.match(await compoundPage.locator("#history").textContent(),/Reviewed components/);
  });
  await step("nutrition-evidence-keeps-missing-intake-unknown-and-mapping-reuse-needs-review",async()=>{
    await compoundPage.locator("#insights-status").filter({hasText:"Overview updated"}).waitFor();assert.match(await compoundPage.locator("#training-insights").textContent(),/intake unknown \/ 2200/);assert.match(await compoundPage.locator("#training-insights").textContent(),/Catalog coverage: 882\/884/);assert.match(await compoundPage.locator("#training-insights").textContent(),/Parent sets\/reps\/load\/time\/distance count once/);
    await compoundPage.locator("#new-workout").click();await compoundPage.locator("#history summary").click();await compoundPage.getByRole("button",{name:"Use workout as a new draft",exact:true}).click();await compoundPage.locator("#review").click();await compoundPage.locator("#review-panel").waitFor({state:"visible"});await compoundPage.getByRole("checkbox",{name:/Keep.*as my custom exercise/}).check();assert.equal(await compoundPage.locator("#save").isDisabled(),true);assert.equal((await api("/api/me/independent-workouts",compoundToken)).body.data.total,1);
  });await compoundContext.close();
  await step("mobile-desktop-layout-and-account-boundary", async () => {
    for (const width of [320, 390, 1280]) { await page.setViewportSize({ width, height: 844 }); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, "overflow at " + width); }
    if (process.env.INDEPENDENT_WORKOUT_SCREENSHOT) await page.screenshot({ path: process.env.INDEPENDENT_WORKOUT_SCREENSHOT, fullPage: true });
    await page.locator("#workout-text").fill("late reply: I completed three sets of ten pushup.");
    const lateResponse=page.waitForResponse(response=>response.url().endsWith("/api/me/independent-workouts/interpret"));
    const lateRequest=page.waitForRequest(request=>request.url().endsWith("/api/me/independent-workouts/interpret"));
    await page.locator("#interpret-text").click(); await lateRequest;
    await page.evaluate(() => window.AuthStateRuntime.setCanonicalAuthState({ token: null, user: null }));
    assert.equal((await lateResponse).status(),200); assert.equal(await page.locator("#ai-draft-panel").isHidden(),true);
    assert.equal(await page.locator("#training-insights").textContent(), "");assert.equal(await page.locator("#personal-library").textContent(), "");
    assert.equal(await page.locator("#history details").count(), 0); assert.equal(await page.locator(".exercise").count(), 0); assert.equal(await page.locator("#review").isDisabled(), true);
  });
} catch (error) { firstFailure = { step: stepName, message: error.message }; process.exitCode = 1; }
finally { await browser?.close(); if (server) await new Promise(resolve => server.close(resolve)); fs.rmSync(dir, { recursive: true, force: true }); for (const [key, value] of Object.entries(previous)) if (value === undefined) delete process.env[key]; else process.env[key] = value;
 console.log(JSON.stringify({ kind: "IndependentWorkoutBrowserAcceptance", checks, firstFailure, productionVerified: false, physicalDeviceVerified: false, humanAcceptance: false }, null, 2)); }
})();
