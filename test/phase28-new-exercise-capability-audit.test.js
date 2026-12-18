"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function loadPilotFormEngine() {
  const code = fs.readFileSync(path.join(__dirname, "..", "public", "workout-runtime.js"), "utf8");
  const sandbox = {
    console,
    Date,
    Math,
    setTimeout: () => 0,
    clearTimeout: () => {},
    module: { exports: {} },
    globalThis: null
  };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(code, sandbox, { filename: "public/workout-runtime.js" });
  return sandbox.__PILOT_FORM_RULE_ENGINE;
}

test("Phase 28 Request New Exercise is visible and opens pilot-safe unavailable messaging", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "public", "workout.html"), "utf8");
  assert.match(html, /id="defineExerciseBtn"[^>]*>Request New Exercise<\/button>/);
  assert.match(html, /Custom exercise creation is coming soon\. For this pilot, use Squat, Push-Up, Lunge, or Push-Up Challenge\./);
  assert.doesNotMatch(html, /id="defineExerciseBtn"[^>]*disabled/);
});

test("Phase 28 unknown exercise does not silently fall back to squat scoring", () => {
  const engine = loadPilotFormEngine();
  const analysis = engine.analyzeMovement({ exercise: { exerciseId: "library_mystery_move", name: "Mystery Move" }, pose: { keypoints: [] } });
  assert.equal(analysis.movementPattern, "unknown");
  assert.equal(analysis.unsupportedExercise, true);
  assert.equal(analysis.depthStatus, "tracking unavailable");
  assert.match(analysis.feedback, /Live form judging is not available for Mystery Move/);

  const cycle = engine.completeCycle(analysis);
  assert.equal(cycle.repDetected, false);
  assert.equal(cycle.goodRep, false);
});

test("Phase 28 pilot movement mappings remain intact", () => {
  const engine = loadPilotFormEngine();
  assert.equal(engine.mapExerciseToMovementPattern({ name: "Bodyweight Squat" }), "squat");
  assert.equal(engine.mapExerciseToMovementPattern({ exerciseId: "push_up" }), "pushup");
  assert.equal(engine.mapExerciseToMovementPattern({ name: "Lunge" }), "lunge");
});

test("Exercise Library sends the chosen exercise to the active workout", async () => {
  const source = fs.readFileSync(path.join(__dirname, "..", "public", "exercise-library.js"), "utf8");
  const fixture = {
    exerciseId: "bodyweight_squat",
    contentVersion: 2,
    name: "Bodyweight Squat",
    media: {},
    classification: {difficulty: "beginner", equipment: "none", movementPattern: "squat"}
  };
  function element(tag) {
    const events = new Map();
    return {
      tag,
      children: [],
      classList: { add() {}, remove() {}, toggle() {} },
      append(...children) { this.children.push(...children); },
      replaceChildren() { this.children = []; },
      setAttribute() {},
      addEventListener(type, handler) { events.set(type, handler); },
      click() { events.get("click")(); }
    };
  }
  const elements = new Map();
  const storage = new Map();
  const location = { search: "", href: "/exercise-library.html" };
  const document = {
    createElement: element,
    querySelectorAll: () => [],
    querySelector(selector) {
      if (!elements.has(selector)) elements.set(selector, element(selector));
      return elements.get(selector);
    }
  };
  const requested = [];
  const window = {
    location,
    AuthStateRuntime: { whenReady: async () => ({ok: true}) },
    MaatApiClient: { async request(url) {
      requested.push(url);
      return { ok: true, payload: { data: { exercises: [fixture], total: 1, hasMore: false } } };
    } }
  };
  vm.runInNewContext(source, {
    window, document, location, URLSearchParams,
    localStorage: { setItem: (key, value) => storage.set(key, value) },
    setInterval: () => 0,
    setTimeout: () => 0
  });
  await new Promise(resolve => setImmediate(resolve));

  assert.match(requested[0], /^\/api\/me\/exercises\?/);
  const [card] = elements.get("#cards").children;
  const button = card.children.flatMap(child => child.children).find(child => child.tag === "button");
  assert.equal(button.textContent, "Use for workout");
  button.click();
  assert.equal(location.href, "/workout.html?source=exercise-hub");
  const selection = JSON.parse(storage.get("ACTIVE_WORKOUT_SELECTION_V1"));
  assert.equal(selection.schemaVersion, 1);
  assert.equal(selection.source, "exercise-hub");
  assert.equal(selection.exercises.length, 1);
  assert.equal(selection.exercises[0].exerciseId, fixture.exerciseId);
  assert.equal(selection.exercises[0].contentVersion, fixture.contentVersion);
});
