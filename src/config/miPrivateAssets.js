"use strict";
const fs = require("node:fs");
const path = require("node:path");

// The pose-observation runtime is intentionally shared with ordinary workouts.
const MI_PRIVATE_MOTION_FILES = Object.freeze([
  "recorded-movement-analysis.js",
  "movement-analysis-report.js",
  "motion-lab-movement-import.js",
  "universal-motion-targets.js"
]);
const privatePaths = new Set(MI_PRIVATE_MOTION_FILES.map(name => "/motion/" + name));

function isPrivateMotionAssetPath(pathname) {
  if (typeof pathname !== "string") return false;
  try {
    const decoded = decodeURIComponent(pathname).replace(/\\/g, "/");
    return privatePaths.has(path.posix.normalize("/" + decoded).toLowerCase());
  } catch (_) {
    // Malformed URI escapes cannot resolve to a valid static file.
    return false;
  }
}

function excludePrivateMotionAssets(output) {
  for (const filename of MI_PRIVATE_MOTION_FILES) {
    const target = path.join(output, "motion", filename);
    fs.rmSync(target, { force: true });
    if (fs.existsSync(target)) throw new Error("Private MI asset leaked into frontend build: " + filename);
  }
}

module.exports = { MI_PRIVATE_MOTION_FILES, isPrivateMotionAssetPath, excludePrivateMotionAssets };
