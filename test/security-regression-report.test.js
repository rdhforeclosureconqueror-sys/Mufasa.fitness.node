"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { summarizeRegression } = require("../scripts/security-regression-report");

test("regression report retains failing test locations and completion status", () => {
  const report = summarizeRegression("✖ failing tests:\n\ntest at test/example.test.js:4:1\n✖ rejects invalid input (2.5ms)\n  Error\nℹ tests 3\nℹ pass 2\nℹ fail 1\nℹ skipped 0\n");
  assert.deepEqual(report, { counts: { tests: 3, pass: 2, fail: 1, skipped: 0 }, failures: [{ location: "test/example.test.js:4:1", name: "rejects invalid input" }], complete: true });
});
test("interrupted runs are not reported as successful", () => {
  assert.equal(summarizeRegression("process terminated").complete, false);
});
test("TAP reports preserve failure details and final counts", () => {
  const report = summarizeRegression("not ok 1 - rejects invalid input\n  ---\n  location: '/runner/test/example.test.js:4:1'\n  ...\n# tests 3\n# pass 2\n# fail 1\n# skipped 0\n");
  assert.deepEqual(report.failures, [{ location: "test/example.test.js:4:1", name: "rejects invalid input" }]);
  assert.equal(report.complete, true);
  assert.equal(report.counts.fail, 1);
});
