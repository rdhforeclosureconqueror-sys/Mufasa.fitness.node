"use strict";

const express = require("express");
const fs = require("node:fs/promises");
const path = require("node:path");
const { createHash, randomUUID } = require("node:crypto");
const { asyncHandler } = require("../middleware/requestContext");
const { quickWorkoutMovements } = require("./quickWorkout");

const { generateExerciseDraft } = require("./exerciseMotionDraft");

const types = { mp4: "video/mp4", webm: "video/webm" };
const maxBytes = 8 * 1024 * 1024;
const movements = new Map(quickWorkoutMovements.map(item => [item.id, item]));
const motionSources = new Map([
  ["mini_squat", { approvedPreset: "coach-mini-squat" }],
  ["glute_bridge", { draftExerciseId: "glute_bridge" }]
]);
const reviewMovements = [
  ...quickWorkoutMovements.map(move => ({ ...move, ...motionSources.get(move.id) })),
  { id: "glute_bridge", name: "Glute Bridge", ...motionSources.get("glute_bridge") }
];
const revisionPattern = /^[a-f0-9]{64}\.(mp4|webm)$/;

function mediaType(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 20) return null;
  if (bytes.subarray(4, 8).toString() === "ftyp") return "mp4";
  if (bytes.readUInt32BE(0) === 0x1a45dfa3 && bytes.subarray(0, 128).includes(Buffer.from("webm"))) return "webm";
  return null;
}

async function writeAtomic(filename, content) {
  const temporary = filename + "." + randomUUID() + ".tmp";
  try {
    await fs.writeFile(temporary, content, { flag: "wx" });
    await fs.rename(temporary, filename);
  } finally {
    await fs.rm(temporary, { force: true });
  }
}

function installWorkoutDemonstrations({ app, dataDir, requireLabSession }) {
  const store = path.join(dataDir, "workout-demonstrations");
  const folder = id => path.join(store, id);
  const pointer = id => path.join(folder(id), "current");
  const mediaPath = (id, revision) => "/api/workout-demonstrations/" + id + "/" + revision;

  async function current(id) {
    try {
      const value = await fs.readFile(pointer(id), "utf8");
      return revisionPattern.test(value) ? value : null;
    } catch (error) {
      if (error.code === "ENOENT") return null;
      throw error;
    }
  }

  function sameOrigin(req, res, next) {
    try {
      if (new URL(req.get("origin")).host === req.get("host") &&
          req.get("x-milele-demo-review") === "confirmed") return next();
    } catch (_) {}
    return res.status(403).json({ message: "Publish from the Motion Lab review screen." });
  }

  app.get("/api/workout-demonstrations", asyncHandler(async (_req, res) => {
    const entries = await Promise.all([...movements.keys()].map(async id => {
      const revision = await current(id);
      return [id, revision ? mediaPath(id, revision) : null];
    }));
    res.set("Cache-Control", "no-cache");
    res.json({ demos: Object.fromEntries(entries.filter(([, url]) => url)) });
  }));

  app.get("/api/workout-demonstrations/:id/:revision", asyncHandler(async (req, res) => {
    const { id, revision } = req.params;
    if (!movements.has(id) || !revisionPattern.test(revision) || await current(id) !== revision) return res.sendStatus(404);
    res.set({
      "Cache-Control": "no-cache",
      "Content-Type": types[revision.split(".").at(-1)],
      "X-Content-Type-Options": "nosniff"
    });
    return res.sendFile(path.join(folder(id), revision));
  }));

  app.get("/api/dev/motion-lab/workout-demonstrations", requireLabSession, (_req, res) => {
    res.set("Cache-Control", "private, no-store").json({ movements: reviewMovements });
  });

  app.get("/api/dev/motion-lab/exercise-draft/:id", requireLabSession, (req, res) => {
    const result = generateExerciseDraft(req.params.id);
    res.set("Cache-Control", "private, no-store");
    if (result.status !== "ready") return res.status(422).json(result);
    return res.json({ status: result.status, spec: result.spec, diagnostics: result.diagnostics });
  });

  const rawVideo = express.raw({ type: Object.values(types), limit: maxBytes });
  app.put("/api/dev/motion-lab/workout-demonstrations/:id", requireLabSession, sameOrigin, rawVideo, asyncHandler(async (req, res) => {
    const id = req.params.id;
    if (motionSources.get(id)?.draftExerciseId) {
      return res.status(422).json({ message: "This metadata motion is available for review only." });
    }
    if (!movements.has(id)) return res.status(404).json({ message: "Choose an exact Quick Workout movement." });
    const extension = mediaType(req.body);
    if (!extension || req.get("content-type") !== types[extension]) {
      return res.status(415).json({ message: "Record an MP4 or WebM motion preview." });
    }
    const revision = createHash("sha256").update(req.body).digest("hex") + "." + extension;
    await fs.mkdir(folder(id), { recursive: true });
    await writeAtomic(path.join(folder(id), revision), req.body);
    await writeAtomic(pointer(id), revision);
    res.status(201).json({ id, url: mediaPath(id, revision) });
  }));
}

module.exports = { installWorkoutDemonstrations };
