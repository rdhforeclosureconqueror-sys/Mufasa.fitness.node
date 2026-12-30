"use strict";
const fs = require("node:fs");

function summarizeRegression(log) {
  const plain = log.replace(/\x1b\[[0-9;]*m/g, "");
  const marker = plain.lastIndexOf("✖ failing tests:");
  const failures = [];
  if (marker >= 0) {
    let location = "";
    for (const line of plain.slice(marker).split(/\r?\n/)) {
      if (line.startsWith("test at ")) location = line.slice(8).trim();
      else if (line.startsWith("✖ ") && location) {
        failures.push({ location, name: line.slice(2).replace(/ \([\d.]+ms\)$/, "") });
        location = "";
      }
    }
  } else {
    let failure = null;
    for (const line of plain.split(/\r?\n/)) {
      const match = line.match(/^not ok \d+ - (.+)$/);
      if (match) {
        failure = { location: "unknown", name: match[1] };
        failures.push(failure);
      } else if (failure) {
        const location = line.match(/^\s+location: ['"]?(.+?)['"]?\s*$/);
        if (location) {
          failure.location = location[1].replace(/^.*\/test\//, "test/");
          failure = null;
        }
      }
    }
  }
  const counts = {};
  for (const key of ["tests", "pass", "fail", "skipped"]) {
    const matches = [...plain.matchAll(new RegExp(`^(?:ℹ|#) ${key} (\\d+)`, "gm"))];
    if (matches.length) counts[key] = Number(matches.at(-1)[1]);
  }
  return { counts, failures, complete: Object.hasOwn(counts, "tests") && Object.hasOwn(counts, "fail") };
}

if (require.main === module) {
  const report = summarizeRegression(fs.readFileSync(process.argv[2], "utf8"));
  process.stdout.write(JSON.stringify(report, null, 2) + "\n");
}
module.exports = { summarizeRegression };
