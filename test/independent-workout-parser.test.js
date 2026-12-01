"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const { parse } = require("../public/independent-workout-parser");
test("parses explicit reps, timed and distance doses with bounded unit conversion", () => {
  const rows = parse("Pushup | 3 x 12\nBench press: 2x8 @ 100 lb\nPlank | 2 x 30 s\nRun | 1 x 1000 m");
  assert.equal(rows[0].sets.length, 3); assert.equal(rows[0].sets[0].reps, 12);
  assert.equal(rows[1].sets[0].loadKg, 45.359237); assert.equal(rows[2].sets[0].durationSeconds, 30); assert.equal(rows[3].sets[0].distanceMeters, 1000);
  rows[0].sets[0].reps = 5; assert.equal(rows[0].sets[1].reps, 12);
});
test("rejects ambiguous, partial and out-of-bounds imports without silently dropping lines", () => {
  for (const text of ["", "Pushup 3 10", "Pushup | 3x10\nBad line", "Run | 0 x 100 m", "Squat | 101x10", "Squat | 3x1.5", "Squat | 3x10 | 100", "Squat | 3x10 | 2001 kg", "Plank | 1x36001s", "Run | 1x1000001m", "x".repeat(50001)]) assert.throws(() => parse(text), Error, text.slice(0, 60));
});
