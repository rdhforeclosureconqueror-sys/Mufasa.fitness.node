"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { MI_PRIVATE_MOTION_FILES, isPrivateMotionAssetPath, excludePrivateMotionAssets } = require("../src/config/miPrivateAssets");

test("all MI-only modules and normalized static aliases are recognized", () => {
  assert.deepEqual([...MI_PRIVATE_MOTION_FILES].sort(), [
    "recorded-movement-analysis.js",
    "movement-analysis-report.js",
    "motion-lab-movement-import.js",
    "universal-motion-targets.js"
  ].sort());
  for (const name of MI_PRIVATE_MOTION_FILES) {
    for (const alias of ["/motion/" + name, "/motion//" + name,
      "/motion/sub/../" + name, "/motion%2F" + name,
      "/motion/%" + name.charCodeAt(0).toString(16) + name.slice(1),
      "/MOTION/" + name, "/motion\\" + name]) {
      assert.equal(isPrivateMotionAssetPath(alias), true, alias);
    }
  }
});

test("shared pose runtime and unrelated assets are not blocked", () => {
  for (const pathname of ["/motion/pose-observation-v2.js", "/motion/normalized-pose.js",
    "/generic-exercise-sequence-engine.js", "/motion/recorded-movement-analysis.js.map", "/%ZZ", null]) {
    assert.equal(isPrivateMotionAssetPath(pathname), false);
  }
});

test("frontend exclusion removes MI-only files, retains shared assets and is idempotent", t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "mi-static-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const source = path.join(root, "public"), output = path.join(root, "dist");
  fs.mkdirSync(path.join(source, "motion"), { recursive: true });
  const shared = "pose-observation-v2.js";
  for (const name of [...MI_PRIVATE_MOTION_FILES, shared]) fs.writeFileSync(path.join(source, "motion", name), name);
  fs.cpSync(source, output, { recursive: true });
  excludePrivateMotionAssets(output);
  excludePrivateMotionAssets(output);
  for (const name of MI_PRIVATE_MOTION_FILES) {
    assert.equal(fs.existsSync(path.join(output, "motion", name)), false);
    assert.equal(fs.readFileSync(path.join(source, "motion", name), "utf8"), name);
  }
  assert.equal(fs.readFileSync(path.join(output, "motion", shared), "utf8"), shared);
});
