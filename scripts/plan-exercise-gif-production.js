"use strict";

// Offline production planning. This reads the same planner and Rugby sources as the apps.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { buildQuickWorkout, quickWorkoutMovements } = require("../src/workouts/quickWorkout");
const { getExercise, listExercises } = require("../src/exercise-intelligence/exerciseCatalog");
const { discover } = require("./build-gif-review");
const menus = require("../data/rugby/full-xv-assessments/development-links.v1.json");
const { protocols } = require("../data/rugby/full-xv-assessments/assessment-candidates.v1.json");
const { profiles: positions } = require("../data/rugby/full-xv-assessments/position-profiles.v1.json");
const manifest = require("../docs/project-management/exercise-gif-production-manifest.json");
const inputs = require("../docs/project-management/exercise-gif-scenario-inputs.json");

const root = path.join(__dirname, "..");
const output = path.join(root, "docs/project-management/exercise-gif-demand-queue.json");
const uploadRoot = "public/exercise-demos/gifs";
const exerciseKey = exercise => exercise.exerciseId || exercise.id;
const legacyById = new Map(manifest.entries.map(entry => [
  getExercise(entry.catalogId)?.exerciseId || entry.id, entry
]));
const inventory = discover(path.join(root, uploadRoot));
const reviewHtml = fs.readFileSync(path.join(root, "public/exercise-gif-review.html"), "utf8");

// Exact inventory links for legacy assets already labeled in the review gallery.
// The remaining files need identity review; none of these links constitutes approval.
const reviewLabels = {
  "Leg press": "leg_press",
  "Chair sit-to-stand": "chair_stand",
  "Bodyweight squat": "bodyweight_squat",
  "Glute bridge": "glute_bridge",
  "Wall push-up": "wall_press",
  "Seated cable row": "seated_cable_rows",
  "One-arm dumbbell row": "one_arm_dumbbell_row",
  "Close-stance wall push-up": "wall_press_close",
  "Shoulder blade squeeze": "shoulder_blade_squeeze"
};
const unresolvedRailIds = new Set(["mini_squat", "side_step", "weight_shift", "heel_raise"]);
const mappedCandidateUrls = new Map();
for (const [, label, url] of reviewHtml.matchAll(/<h2>([^<]+)<\/h2><img[^>]+src="([^"]+)"/g)) {
  if (reviewLabels[label]) mappedCandidateUrls.set(url, reviewLabels[label]);
}
const catalog = new Map(listExercises().filter(exercise => !exercise.deprecation.deprecated)
  .map(exercise => [exercise.exerciseId, exercise]));
const supportedIds = new Set(quickWorkoutMovements.filter(move => !move.exerciseId).map(move => move.id));
assert([...legacyById.keys()].every(id => catalog.has(id) || supportedIds.has(id)),
  "An existing production entry needs explicit identity reconciliation");
for (const candidate of inventory) {
  if (mappedCandidateUrls.has(candidate.url)) continue;
  const segments = candidate.url.split("/");
  const folderId = decodeURIComponent(segments.at(-2));
  if (segments.length === 5 && (catalog.has(folderId) || supportedIds.has(folderId))) {
    mappedCandidateUrls.set(candidate.url, folderId);
  }
}
const unmapped = inventory.filter(candidate => !mappedCandidateUrls.has(candidate.url));
const railReviewPending = unmapped.some(candidate => /\/(894279C1|AE09EDE1|F4CC9204)-/.test(candidate.url));
const uploadsById = Map.groupBy(inventory.filter(candidate => mappedCandidateUrls.has(candidate.url)),
  candidate => mappedCandidateUrls.get(candidate.url));

const associate = new Map(protocols.map(protocol => [protocol.id, protocol]));
const jobWindow = {};
vm.runInNewContext(fs.readFileSync(path.join(root, "public/rugby-position-jobs.js"), "utf8"),
  { window: jobWindow }, { timeout: 1000 });
const jobs = Object.entries(jobWindow.RugbyPositionJobs).flatMap(([position, phases]) =>
  Object.entries(phases).flatMap(([phase, rows]) => rows.map(row => ({
    position: Number(position), phase, job: row.job, assessment: row.assessment
  }))));
const menusByDomain = new Map(menus.links.map(menu => [menu.domain, menu]));
const directJobsById = new Map();
const jobGaps = [];
for (const job of jobs) {
  const protocol = associate.get(job.assessment);
  assert(!job.assessment || protocol, `Unknown Rugby job assessment: ${job.assessment}`);
  const canonicalIds = menusByDomain.get(protocol?.domain)?.canonicalExerciseExamples || [];
  if (!canonicalIds.length) jobGaps.push({ ...job, domain: protocol?.domain || null });
  for (const id of canonicalIds) {
    const linked = directJobsById.get(id) || [];
    directJobsById.set(id, [...linked, job]);
  }
}

const rugbyById = new Map();
for (const menu of menus.links) {
  for (const id of menu.canonicalExerciseExamples) {
    assert(catalog.has(id), `Unknown Rugby catalog ID: ${id}`);
    const candidatePaths = protocols.filter(protocol => protocol.domain === menu.domain)
      .map(protocol => ({
        assessment: protocol.id, builtin: protocol.liveBuiltinId || null,
        positions: positions.filter(position => position.assessmentIds.includes(protocol.id) ||
          Object.values(position.alternatives || {}).flat().includes(protocol.id)).map(position => position.number)
      }));
    const links = rugbyById.get(id) || [];
    rugbyById.set(id, [...links, { domain: menu.domain, candidatePaths, retest: menu.retest }]);
  }
}

const stats = new Map();
function tally(id, field) {
  const entry = stats.get(id) || { eligibleProfiles: 0, defaultSelections: 0, simulatedSelections: 0 };
  entry[field]++;
  stats.set(id, entry);
}
const equipment = ["chair", "leg_press", "cable_row", "dumbbells_and_bench", "stationary_bike", "treadmill"];
const equipmentSets = equipment.reduce((sets, id) => [...sets, ...sets.map(set => [...set, id])], [[]]);
let profileCount = 0;
let simulationCount = 0;
for (const ageBand of ["18_64", "65_plus"]) {
  for (const experience of ["starting", "regular"]) {
    for (const focus of ["legs_balance", "full_body", "upper_body", "cardio"]) {
      for (const gear of equipmentSets) {
        const profile = { ageBand, experience, focus, location: "other", equipment: gear, minutes: 30, readiness: "ready" };
        const initial = buildQuickWorkout(profile).plan.exercises;
        const eligible = new Set(initial.flatMap(exercise => [exercise, ...exercise.alternatives].map(exerciseKey)));
        for (const id of eligible) tally(id, "eligibleProfiles");
        for (const id of new Set(initial.map(exerciseKey))) tally(id, "defaultSelections");
        profileCount++;
        for (let variation = 0; variation < 20; variation++) {
          const { plan } = buildQuickWorkout({ ...profile, variation });
          for (const id of new Set(plan.exercises.map(exerciseKey))) tally(id, "simulatedSelections");
          simulationCount++;
        }
      }
    }
  }
}
const scenarios = inputs.sequence.map(([profile, variation], index) => {
  const { plan } = buildQuickWorkout({ ...inputs.profiles[profile], variation, minutes: 30, readiness: "ready" });
  return {
    number: index + 1, profile, variation, estimatedSeconds: plan.estimatedSeconds,
    movements: plan.exercises.map(exercise => ({
      id: exerciseKey(exercise), name: exercise.name, sets: exercise.sets, reps: exercise.reps,
      durationSeconds: exercise.durationSeconds
    }))
  };
});
const scenarioIds = new Map();
const scenarioSlots = new Map();
for (const scenario of scenarios) {
  for (const [slot, { id }] of scenario.movements.entries()) {
    if (!scenarioSlots.has(id)) scenarioSlots.set(id, slot);
    scenarioIds.set(id, [...(scenarioIds.get(id) || []), scenario.number]);
  }
}

const withEvidence = [...new Set([...rugbyById.keys(), ...stats.keys()])];
function compare(left, right) {
  const direct = id => directJobsById.get(id)?.length || 0;
  const rugby = id => rugbyById.get(id)?.length || 0;
  const firstScenario = id => scenarioIds.get(id)?.[0] ?? Infinity;
  const search = id => inputs.googleTrends.searchInterest[id]?.relative;
  const leftSearch = search(left);
  const rightSearch = search(right);
  const searchOrder = Number(rightSearch !== undefined) - Number(leftSearch !== undefined) ||
    (leftSearch !== undefined && rightSearch !== undefined ? rightSearch - leftSearch : 0);
  return Number(direct(right) > 0) - Number(direct(left) > 0) ||
    Number(rugby(right) > 0) - Number(rugby(left) > 0) ||
    (direct(right) - direct(left)) || (rugby(right) - rugby(left)) ||
    (firstScenario(left) - firstScenario(right)) ||
    ((scenarioSlots.get(left) ?? Infinity) - (scenarioSlots.get(right) ?? Infinity)) ||
    (stats.get(right)?.defaultSelections || 0) - (stats.get(left)?.defaultSelections || 0) ||
    (stats.get(right)?.simulatedSelections || 0) - (stats.get(left)?.simulatedSelections || 0) ||
    searchOrder || left.localeCompare(right);
}
const evidenceIds = withEvidence.sort(compare);
const libraryIds = [...new Set([...legacyById.keys(), ...catalog.keys()])];
const evidenceSet = new Set(evidenceIds);
const unrankedLibraryIds = libraryIds.filter(id => !evidenceSet.has(id));
const ranked = evidenceIds.map((id, index) => {
  const uploads = uploadsById.get(id) || [];
  return {
    rank: index + 1, id, name: legacyById.get(id)?.name || catalog.get(id)?.displayName ||
      scenarios.flatMap(scenario => scenario.movements).find(exercise => exercise.id === id)?.name || id,
    tier: directJobsById.has(id) ? "rugby_job_link" : rugbyById.has(id) ? "rugby_combine_menu" : "quick_workout",
    rugbyJobs: directJobsById.get(id) || [],
    rugby: rugbyById.get(id) || [],
    quickWorkout: stats.get(id) || null,
    scenarios: scenarioIds.get(id) || [],
    googleTrends: inputs.googleTrends.searchInterest[id] || null,
    priorQueuePosition: legacyById.get(id)?.number || null,
    uploadReview: uploads.length ? "candidate_present" :
      railReviewPending && unresolvedRailIds.has(id) ? "reconcile_rail_candidates" : "no_identified_upload",
    existingCandidates: uploads.map(candidate => ({ url: candidate.url, duplicate: candidate.duplicate })),
    folder: `${uploadRoot}/${id}`,
    filename: `${id}.gif`
  };
});
const nextProduction = ranked.filter(entry => entry.uploadReview === "no_identified_upload").slice(0, 10).map(entry => entry.id);
assert.equal(libraryIds.length, ranked.length + unrankedLibraryIds.length);
assert(ranked.every(entry => catalog.has(entry.id) || supportedIds.has(entry.id)));
assert(scenarios.every(scenario => scenario.movements.every(move => evidenceSet.has(move.id))));

const report = {
  schemaVersion: 1,
  milestones: { pilot: manifest.stopAfter, highUse: 300, fullLibrary: libraryIds.length },
  counts: {
    legacyQueue: manifest.entries.length, catalog: catalog.size, supportedMovementIds: supportedIds.size,
    rankedWithEvidence: ranked.length, rugbyMenuExercises: rugbyById.size, rugbyPositionJobs: jobs.length,
    directRugbyJobsWithExercise: jobs.length - jobGaps.length, quickWorkoutMovements: stats.size,
    quickWorkoutProfiles: profileCount, simulatedWorkouts: simulationCount, uploadedCandidates: inventory.length,
    identifiedCandidates: inventory.length - unmapped.length
  },
  observedUsage: null,
  searchSource: Object.fromEntries(Object.entries(inputs.googleTrends).filter(([key]) => key !== "searchInterest")),
  nextProduction,
  ranked,
  scenarios,
  rugbyJobGaps: jobGaps,
  unmappedUploads: unmapped.map(candidate => candidate.url),
  unrankedLibraryIds
};
const serialized = JSON.stringify(report, null, 2) + "\n";
if (process.argv.includes("--check")) {
  assert.equal(fs.readFileSync(output, "utf8"), serialized, "Regenerate the GIF demand queue and inspect the diff");
} else {
  fs.writeFileSync(output, serialized);
}
console.log(JSON.stringify(report.counts));
