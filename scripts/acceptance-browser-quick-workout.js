"use strict";

const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");

const adminFixture = { email: "quick-workout-admin@example.invalid", password: "quick-workout-isolated-admin-password" };
Object.assign(process.env, {
  NODE_ENV: "test", MEMBERSHIP_GATE_TEST_ENFORCED: "true", AUTH_TOKEN_SECRET: "quick-workout-browser-test-only-secret", RESEND_API_KEY: "",
  ENABLE_MOTION_LAB: "true", AUTHZ_BOOTSTRAP_SUPER_ADMIN_USER_IDS: "pilot_admin", LOGIN_SEED_EMAIL: adminFixture.email, PILOT_LOGIN_PASSWORD: adminFixture.password
});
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
    browser = await chromium.launch({
      headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
      args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"]
    });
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
    const catalog = path.join(dir, "test-anatomy-index.json");
    require("node:child_process").execFileSync(process.execPath, [path.join(__dirname, "build-anatomy-exercise-index.mjs"), catalog]);
    await context.route("**/anatomy-engine/exercise-index.json", route => route.fulfill({
      contentType: "application/json", body: fs.readFileSync(catalog, "utf8")
    }));
    const catalogPage = await context.newPage();
    for (const [id, count] of [["leg_press", 2], ["glute_bridge", 1], ["the_straddle", 1], ["band_row", 0]]) {
      await catalogPage.goto(base + "/anatomy-engine/exercise-preview.html?exercise=" + id);
      const sequence = catalogPage.locator("#exercise-visual-sequence");
      await catalogPage.locator("#selector").waitFor();
      assert.equal(await sequence.locator("img").count(), count);
      if (count) await sequence.locator("img").first().evaluate(image => image.decode());
      else await sequence.getByText("Movement pictures are pending for this exercise.").waitFor();
    }
    await catalogPage.close();
    console.log("PASS Intentional Movement shows catalog photo pairs, the Glute Bridge strip and an honest missing state");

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
    assert.equal(await firstCard.locator(".movement-sequence-strip li").count(), 3);
    const movementIds = require("../src/workouts/quickWorkout").quickWorkoutMovements.map(move => move.id);
    const visuals = await page.evaluate(async ids => Promise.all(ids.map(async id => {
      const sequence = window.MileleExerciseSequenceView.workout(id, id);
      const image = sequence.querySelector("img");
      image.loading = "eager";
      await image.decode();
      return { id, url: image.getAttribute("src"), width: image.naturalWidth, stages: sequence.querySelectorAll("li").length };
    })), movementIds);
    assert.equal(new Set(visuals.map(item => item.url)).size, movementIds.length);
    assert.ok(visuals.every(item => item.stages === 3 && item.width === 630));
    console.log("PASS All 17 exact-workout instructional strips load with three stages");
    await firstCard.locator("summary").click();
    const map = firstCard.frameLocator("iframe");
    await map.locator("#models figure[data-model=neutral-female] [data-region-id][aria-label*='primary']").first().waitFor({ state: "attached" });
    assert.equal(await map.locator("#model").inputValue(), "neutral-female");
    await map.locator("#model").selectOption("neutral-male");
    await map.locator("#view").selectOption("posterior");
    await map.locator("#models[data-model=neutral-male][data-view=posterior] figure[data-model=neutral-male][data-view=posterior]").waitFor();
    console.log("PASS Three movement illustrations and the embedded female and male front/back anatomy viewer");
    await page.getByRole("button", { name: "Swap Chair sit-to-stand" }).click();
    assert.match(await photo.getAttribute("src"), /phases\/mini_squat\.webp$/);
    assert.match(await area.innerText(), /Supported mini squat/);
    assert.equal(await page.getByRole("button", { name: "Review workout in Motion Lab" }).count(), 0);
    const demo = firstCard.getByRole("button", { name: "Play Supported mini squat demo" });
    await demo.waitFor();
    assert.equal(await firstCard.locator("video").count(), 0);
    await demo.click();
    const player = firstCard.locator("video");
    await player.waitFor();
    assert.match(await player.getAttribute("src"), /mini-squat-coach-v1\.mp4$/);
    await page.waitForFunction(() => document.querySelector("#quick-result video")?.readyState >= 2);
    await player.evaluate(video => video.pause());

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
    assert.match(await page.locator("#exercise-editor .workout-visual img").getAttribute("src"), /phases\/mini_squat\.webp$/);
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

    await page.goto(base + "/quick-workout.html");
    await answer("home");
    const previewRoute = "**/api/me/quick-workout/preview";
    const oldBackend = route => Object.hasOwn(route.request().postDataJSON(), "variation")
      ? route.fulfill({ status: 400, json: { ok: false, error: { code: "VALIDATION_ERROR", message: "Use the workout form to enter today's answers." } } })
      : route.continue();
    await context.route(previewRoute, oldBackend);
    await build.click();
    await start.waitFor();
    assert.equal(await page.getByRole("button", { name: "Try another workout" }).count(), 0);
    await context.unroute(previewRoute, oldBackend);
    await page.selectOption("#quick-age", "18_64");
    await page.selectOption("#quick-focus", "upper_body");
    await page.selectOption("#quick-experience", "regular");
    await build.click();
    const nextWorkout = page.getByRole("button", { name: "Try another workout" });
    await area.getByRole("heading", { name: "Wall push-up", exact: true }).waitFor();
    await nextWorkout.click();
    await area.getByRole("heading", { name: "Wall push-up with a closer stance", exact: true }).waitFor();
    await page.reload();
    await answer("home");
    await page.selectOption("#quick-age", "18_64");
    await page.selectOption("#quick-focus", "upper_body");
    await page.selectOption("#quick-experience", "regular");
    await build.click();
    const pushups = area.locator(".quick-exercises > li").filter({ has: page.getByRole("heading", { name: "Pushups", exact: true }) });
    await pushups.locator(".movement-sequence-reference img").first().waitFor();
    assert.equal(await pushups.locator(".movement-sequence-reference img").count(), 2);
    await start.click();
    await page.getByLabel("Pushups, set 1, actual reps").fill("6");
    await page.getByRole("button", { name: "Review in Workout Journal" }).click();
    await page.locator("#exercise-editor .movement-sequence-reference img").first().waitFor();
    await page.locator("#review").click();
    await page.locator("#save").click();
    await page.getByRole("button", { name: "Workout saved", exact: true }).waitFor();
    const remembered = page.locator("#personal-library details").filter({ hasText: "Pushups" });
    await remembered.locator("summary").click();
    await remembered.locator(".movement-sequence-reference img").first().waitFor();
    const history = page.locator("#history details").filter({ hasText: "Upper body quick workout" });
    await history.locator(":scope > summary").click();
    await history.locator(".movement-sequence-reference img").first().waitFor();
    await history.locator(".movement-sequence-reference img").first().evaluate(image => image.decode());
    await page.getByRole("link", { name: "Browse the full Exercise Library" }).click();
    await page.locator("#count").getByText("884 results").waitFor();
    await page.locator("#more").click();
    await page.waitForFunction(() => document.querySelectorAll("#cards > *").length > 24);
    console.log("PASS Repeat builds rotate across visits and reuse catalog pictures in Journal history and library. Full catalog paginates.");

    const admin = await api("/api/auth/login", null, adminFixture);
    await api("/api/me/trial-access/accept", admin.token, { accepted: true });
    await page.evaluate(({ token, user }) => window.AuthStateRuntime.setCanonicalAuthState({ token, user }), admin);
    await page.goto(base + "/quick-workout.html");
    await build.waitFor();
    await answer("home");
    await build.click();
    const send = page.getByRole("button", { name: "Review workout in Motion Lab" });
    const [lab] = await Promise.all([page.waitForEvent("popup"), send.click()]);
    await lab.waitForURL("**/dev/motion-lab?workoutMovements=*");
    assert.deepEqual(new URL(lab.url()).searchParams.get("workoutMovements").split(","), ["mini_squat", "weight_shift", "heel_raise"]);
    assert.equal(await lab.locator("#workoutDemoMovement").inputValue(), "mini_squat");
    await lab.locator("#initializeRuntime").click();
    await lab.locator("#startSession").click();
    await lab.locator("#loadCoachMiniSquat").click();
    await lab.getByText("Supported mini squat loaded on your Coach Avatar. Press Play.").first().waitFor();
    assert.equal(await lab.evaluate(() => { const panel=document.getElementById("workoutDemoPublishing"); return panel.previousElementSibling?.querySelector("#motionDiagnostics") !== null && panel.nextElementSibling?.id === "poseEditorPanel"; }), true, "Workout selector sits between Loaded Motion and Pose Editor");
    await lab.locator("#workoutDemoMovement").selectOption("glute_bridge");
    await lab.locator("#loadWorkoutDemoPreset").click();
    await lab.waitForFunction(() => /Glute Bridge metadata draft loaded|Metadata draft failed/.test(document.getElementById("workoutDemoStatus").textContent));
    assert.match(await lab.locator("#workoutDemoStatus").innerText(), /^Glute Bridge metadata draft loaded/, "Metadata compilation status");
    assert.equal(await lab.locator("#recordWorkoutDemo").isDisabled(), false);
    assert.equal(await lab.locator("#publishWorkoutDemo").isDisabled(), true);
    assert.equal(await lab.evaluate(() => {
      const session = window.PocketPTMotionLabPoseEditor.getActiveSession();
      return session.avatarProfile?.assetUrl.endsWith("/rashad_rugby_kit.glb") && session.motionSpec?.exerciseId === "glute_bridge" && !!session.action && session.sessionClip?.tracks.length > 0;
    }), true);
    assert.equal(await lab.locator("#playAnimation").isDisabled(), false);
    await lab.locator("#playAnimation").click();
    await lab.waitForFunction(() => window.PocketPTMotionLabPoseEditor.getActiveSession()?.action?.time > 0);
    const cameraFit = await lab.evaluate(async () => {
      const session = window.PocketPTMotionLabPoseEditor.getActiveSession();
      const { action, avatar, camera, mixer, sessionClip, THREE } = session;
      const initial = camera.position.toArray();
      let maxScreenOffset = 0;
      const initialTime = action.time;
      action.paused = true;
      for (let index = 0; index <= 12; index++) {
        action.time = Math.min(sessionClip.duration - .001, index * sessionClip.duration / 12);
        mixer.update(0);
        await new Promise(resolve => requestAnimationFrame(resolve));
        avatar.updateMatrixWorld(true);
        camera.updateMatrixWorld(true);
        const { min, max } = new THREE.Box3().setFromObject(avatar, true);
        for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) {
          const point = new THREE.Vector3(x, y, z).project(camera);
          maxScreenOffset = Math.max(maxScreenOffset, Math.abs(point.x), Math.abs(point.y));
        }
      }
      action.time = initialTime;
      action.paused = false;
      return { initial, stable: camera.position.toArray().every((value, index) => value === initial[index]), maxScreenOffset };
    });
    assert.equal(cameraFit.stable, true);
    assert.ok(cameraFit.maxScreenOffset < 1, "Glute Bridge fits the mobile viewport");
    const cameraPosition = () => lab.evaluate(() => window.PocketPTMotionLabPoseEditor.getActiveSession().camera.position.toArray());
    await lab.locator("#viewZoomIn").tap();
    assert.notDeepEqual(await cameraPosition(), cameraFit.initial);
    const devtools = await lab.context().newCDPSession(lab);
    const viewer = lab.locator("#viewer");
    await viewer.scrollIntoViewIfNeeded();
    const { x, y, width, height } = await viewer.boundingBox();
    async function dragViewer() {
      const start = { x: Math.round(x + width / 2), y: Math.round(y + height / 2) };
      await devtools.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [start] });
      await devtools.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: start.x + 45, y: start.y + 30 }] });
      await devtools.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    }
    const zoomed = await cameraPosition();
    await dragViewer();
    assert.notDeepEqual(await cameraPosition(), zoomed, "Touch drag orbits");
    await lab.locator("#viewPan").click();
    assert.equal(await lab.locator("#viewPan").getAttribute("aria-pressed"), "true");
    const orbited = await cameraPosition();
    await dragViewer();
    assert.notDeepEqual(await cameraPosition(), orbited, "Touch drag pans with Pan enabled");
    await lab.locator("#viewReset").click();
    assert.deepEqual(await cameraPosition(), cameraFit.initial);
    await devtools.detach();
    console.log("PASS Glute Bridge fits a stable mobile viewport with touch orbit, pan, zoom and reset");
    await lab.waitForFunction(() => !document.getElementById("poseEditorPhase").disabled && document.getElementById("poseEditorPhase").options.length > 0);
    await lab.locator("#poseEditorPhase").selectOption("target");
    await lab.locator("#poseEditorLoadPhase").click();
    await lab.locator("#poseEditorTarget").selectOption("spine");
    await lab.locator("#poseEditorMode").selectOption("rotate");
    await lab.locator("#poseEditorStep").selectOption("tiny");
    await lab.locator("#poseEditorPlus").click();
    assert.ok(Number(await lab.locator("#poseEditorEditCount").innerText()) > 0, await lab.locator("#poseEditorStatus").innerText());
    await lab.locator("#poseEditorSaveDraft").click();
    await lab.waitForFunction(() => !document.getElementById("poseEditorLoadDraft").disabled);
    await lab.locator("#poseEditorLoadDraft").click();
    await lab.getByText(/^Loaded saved authored motion from/).waitFor();
    await lab.waitForFunction(() => Number(document.getElementById("poseEditorEditCount").textContent) > 0);
    assert.equal(await lab.locator("#confirmWorkoutDemo").isDisabled(), true);
    await lab.locator("#recordWorkoutDemo").click();
    await lab.getByText("Play the recording and confirm that it shows the selected movement.").waitFor({ timeout: 20000 }).catch(async error => {
      throw new Error(await lab.locator("#workoutDemoStatus").innerText(), { cause: error });
    });
    await lab.waitForFunction(() => document.getElementById("workoutDemoPreview").readyState >= 2);
    assert.equal(await lab.locator("#publishWorkoutDemo").isDisabled(), true);
    assert.equal((await api("/api/workout-demonstrations")).demos.glute_bridge, undefined);
    await lab.locator("#confirmWorkoutDemo").check();
    await lab.locator("#publishWorkoutDemo").click();
    await lab.getByText("Glute Bridge demo published to Quick Workout.").waitFor();
    console.log("PASS Glute Bridge compiles, recovers a saved pose edit, and publishes only after reviewing the recorded preview");
    await lab.locator("#nextWorkoutDemo").click();
    assert.notEqual(await lab.locator("#workoutDemoMovement").inputValue(), "glute_bridge");
    assert.match(await lab.locator("#workoutDemoProgress").innerText(), /^1 of /);
    await lab.locator("#workoutDemoMovement").selectOption("bodyweight_squat");
    await lab.locator("#loadWorkoutDemoPreset").click();
    await lab.getByText(/^Bodyweight Squat metadata draft loaded/).waitFor();
    await lab.locator("#playAnimation").click();
    await lab.waitForFunction(() => {
      const session = window.PocketPTMotionLabPoseEditor.getActiveSession();
      return session.motionDiagnostics?.exerciseId === "bodyweight_squat" && session.action?.time > 0;
    });

    await lab.locator("#workoutDemoMovement").selectOption("weight_shift");
    await lab.getByRole("button", { name: "Start authoring", exact: true }).click();
    await lab.getByText(/^Authoring base loaded/).waitFor();
    await lab.locator("#recordWorkoutDemo").click();
    await lab.getByText(/^Add movement in the Pose Editor/).waitFor();
    assert.equal(await lab.locator("#publishWorkoutDemo").isDisabled(), true);
    await lab.locator("#poseEditorPhase").selectOption("target");
    await lab.locator("#poseEditorLoadPhase").click();
    await lab.locator("#poseEditorTarget").selectOption("hips");
    await lab.locator("#poseEditorMode").selectOption("move");
    await lab.locator("#poseEditorPlus").click();
    await lab.locator("#poseEditorSaveDraft").click();
    await lab.locator("#poseEditorLoadDraft").click();
    await lab.getByText(/^Loaded saved authored motion from/).waitFor();
    await lab.locator("#recordWorkoutDemo").click();
    await lab.getByText("Play the recording and confirm that it shows the selected movement.").waitFor({ timeout: 20000 });
    assert.equal(await lab.locator("#publishWorkoutDemo").isDisabled(), true);
    console.log("PASS Workout queue, metadata-generated squat, and self-service authoring through recorded review");

    await lab.route("**/pose-runtime.js", route => route.fulfill({
      contentType: "application/javascript",
      body: `window.PoseRuntime = {
        async initMoveNetDetector() { return { dispose() {} }; },
        startPoseLoop({ onPoseFrame }) {
          let frame = 0;
          const handle = setInterval(() => {
            const recording = !document.getElementById("cameraCaptureFinish").disabled;
            const raise = recording ? Math.min(60, ++frame * 3) : 0;
            window.cameraTestFrame = frame;
            const keypoints = [];
            for (const [side, sign] of [["left", 1], ["right", -1]]) {
              for (const [joint, x, y] of [
                ["shoulder", 40, 90], ["elbow", 55, 130 - raise], ["wrist", 65, 170 - 2 * raise],
                ["hip", 25, 170], ["knee", 28, 220], ["ankle", 30, 280]
              ]) keypoints.push({ name: side + "_" + joint, x: 200 + x * sign, y, score: recording && (frame === 13 || frame === 14) && side === "right" && joint === "wrist" ? .05 : .95 });
            }
            onPoseFrame({ posePacket: { at: Date.now(), video: { width: 400, height: 320 }, pose: { keypoints }, keypoints } });
          }, 70);
          return { stop() { clearInterval(handle); } };
        }
      };`
    }));
    await lab.getByText("Capture my movement", { exact: true }).click();
    await lab.locator("#cameraCaptureStart").click();
    await lab.getByText(/^Ready\. Start the take/).waitFor({ timeout: 20000 });
    await lab.evaluate(() => { window.cameraTestTrack = document.getElementById("cameraCaptureVideo").srcObject.getVideoTracks()[0]; });
    await lab.locator("#cameraCaptureRecord").click();
    await lab.waitForFunction(() => window.cameraTestFrame >= 32).catch(async error => {
      throw new Error(await lab.locator("#cameraCaptureStatus").innerText(), { cause: error });
    });
    await lab.locator("#cameraCaptureFinish").click();
    await lab.getByText(/^Camera draft loaded with brief tracking estimates/).waitFor();
    assert.equal(await lab.evaluate(() => window.cameraTestTrack.readyState), "ended");
    await lab.locator("#poseEditorSaveDraft").click();
    await lab.getByText(/^Saved authored motion draft for capture/).waitFor();
    await lab.locator("#workoutDemoMovement").selectOption("heel_raise");
    await lab.locator("#workoutDemoMovement").selectOption("weight_shift");
    await lab.locator("#cameraCaptureRestore").click();
    await lab.getByText(/^Saved camera draft loaded/).waitFor();
    await lab.locator("#playAnimation").click();
    await lab.waitForFunction(() => window.PocketPTMotionLabPoseEditor.getActiveSession()?.action?.time > 0);
    await lab.locator("#poseEditorPhase").selectOption("middle");
    await lab.locator("#poseEditorLoadPhase").click();
    await lab.locator("#poseEditorTarget").selectOption("spine");
    await lab.locator("#poseEditorMode").selectOption("rotate");
    await lab.locator("#poseEditorPlus").click();
    assert.ok(Number(await lab.locator("#poseEditorEditCount").innerText()) > 0);
    await lab.locator("#poseEditorSaveDraft").click();
    await lab.getByText(/^Saved authored motion draft for capture/).waitFor();
    await lab.locator("#recordWorkoutDemo").click();
    await lab.getByText("Play the recording and confirm that it shows the selected movement.").waitFor({ timeout: 20000 });
    assert.equal(await lab.locator("#publishWorkoutDemo").isDisabled(), true);
    console.log("PASS Camera draft with a simulated MoveNet take saves, reloads, edits and records for explicit review");

    await lab.locator("#workoutDemoMovement").selectOption("mini_squat");
    await lab.locator("#loadCoachMiniSquat").click();
    await lab.getByText("Supported mini squat loaded on your Coach Avatar. Press Play.").first().waitFor();
    await lab.locator("#recordWorkoutDemo").click();
    await lab.getByText("Play the recording and confirm that it shows the selected movement.").waitFor();
    assert.equal(await lab.locator("#publishWorkoutDemo").isDisabled(), true);
    await lab.locator("#confirmWorkoutDemo").check();
    await lab.locator("#publishWorkoutDemo").click();
    await lab.getByText("Supported mini squat demo published to Quick Workout.").waitFor();
    await lab.close();
    const published = (await api("/api/workout-demonstrations")).demos;
    assert.deepEqual(Object.keys(published).sort(), ["glute_bridge", "mini_squat"]);
    await page.evaluate(({ token, user }) => window.AuthStateRuntime.setCanonicalAuthState({ token, user }), jordan);
    await page.goto(base + "/quick-workout.html");
    await build.waitFor();
    await answer("home");
    await build.click();
    const approved = page.getByRole("button", { name: "Play Supported mini squat demo" });
    await approved.waitFor();
    await page.waitForFunction(async () => (await (await fetch("/api/workout-demonstrations")).json()).demos.mini_squat);
    await approved.click();
    await page.waitForFunction(url => document.querySelector("#quick-result video")?.getAttribute("src")?.endsWith(url), published.mini_squat);
    await page.waitForFunction(() => document.querySelector("#quick-result video")?.readyState >= 2);
    assert.equal(await send.count(), 0);
    console.log("PASS Member plays the published Supported Mini Squat recording");
    await page.reload();
    await build.waitFor();
    await answer("home");
    await page.selectOption("#quick-age", "18_64");
    await page.selectOption("#quick-experience", "regular");
    await build.click();
    for (const name of ["Supported mini squat", "Bodyweight Squat"]) {
      await page.getByRole("button", { name: "Swap " + name, exact: true }).click();
    }
    await page.getByRole("button", { name: "Play Glute Bridge demo" }).click();
    await page.waitForFunction(url => {
      const video = document.querySelector('#quick-result video[aria-label="Glute Bridge demonstration"]');
      return video?.getAttribute("src")?.endsWith(url) && video.readyState >= 2;
    }, published.glute_bridge);
    console.log("PASS Member swaps to Glute Bridge and plays the approved exact-exercise recording");
    await page.goto(base + "/independent-workouts.html?from=fitness-home");
    await page.locator("#add-exercise").click();
    await page.getByRole("textbox", { name: "Exercise name" }).fill("Glute Bridge");
    await page.getByRole("button", { name: "Play Glute Bridge demo" }).click();
    await page.waitForFunction(url => {
      const video = document.querySelector('#exercise-editor video[aria-label="Glute Bridge demonstration"]');
      return video?.getAttribute("src")?.endsWith(url) && video.readyState >= 2;
    }, published.glute_bridge);
    console.log("PASS Journal plays the same approved Glute Bridge recording");
  } finally {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
    global.fetch = localFetch;
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
