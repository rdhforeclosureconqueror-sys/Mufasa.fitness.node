(function () {
  "use strict";

  // Exact movement illustrations. Similar variants can share only a deliberately named reference.
  const supported = {
    chair_stand: ["Chair sit-to-stand", "chair-stand", ["quadriceps", "glutes"], [], "Position reference. Use a stable chair set against a wall."],
    mini_squat: ["Supported mini squat", "mini-squat", ["quadriceps", "glutes"]],
    weight_shift: ["Supported side-to-side weight shift", "weight-shift", ["glutes", "abductors"]],
    side_step: ["Supported side steps", "side-step", ["glutes", "abductors"]],
    heel_raise: ["Supported heel raise", "heel-raise", ["calves"]],
    seated_heel_raise: ["Seated heel raise", "seated-heel-raise", ["calves"]],
    wall_press: ["Wall push-up", "wall-press", ["chest"], ["shoulders", "triceps"]],
    wall_press_close: ["Wall push-up with a closer stance", "wall-press", ["chest"], ["shoulders", "triceps"], "Wall push-up position. Use the closer stance for this version."],
    shoulder_blade_squeeze: ["Shoulder blade squeeze", "shoulder-blade-squeeze", ["middle_back"]],
    elbow_pullback: ["Standing elbow pullback", "elbow-pullback", ["middle_back"], ["shoulders"]],
    easy_walk: ["Easy walk", "easy-walk", []]
  };
  const catalog = {
    leg_press: ["Leg Press", "leg-press", ["quadriceps"], ["calves", "glutes", "hamstrings"]],
    bodyweight_squat: ["Bodyweight Squat", "bodyweight-squat", ["quadriceps"], ["glutes", "hamstrings"]],
    cable_row: ["Seated Cable Rows", "cable-row", ["middle_back"], ["biceps", "lats", "shoulders"]],
    bench_row: ["One-Arm Dumbbell Row", "dumbbell-row", ["middle_back"], ["biceps", "lats", "shoulders"]],
    stationary_bike: ["Bicycling, Stationary", "stationary-bike", ["quadriceps"], ["calves", "glutes", "hamstrings"]]
  };

  function anatomy(primary, secondary, title) {
    if (!primary.length && !secondary.length) return null;
    const details = document.createElement("details");
    details.className = "workout-anatomy-panel";
    const summary = document.createElement("summary");
    summary.textContent = "View muscles · male or female";
    details.append(summary);
    details.addEventListener("toggle", () => {
      if (!details.open || details.querySelector("iframe")) return;
      const frame = document.createElement("iframe");
      frame.title = title;
      frame.addEventListener("load", () => {
        frame.contentWindow.postMessage({ type: "milele-workout-muscle-groups", primary, secondary }, location.origin);
      });
      frame.src = "/anatomy-engine/premium-preview.html?mode=exercise&embed=workout";
      details.append(frame);
    });
    return details;
  }

  function renderMovement({ id, name }) {
    const key = Object.hasOwn(supported, id) || Object.hasOwn(catalog, id)
      ? id
      : [...Object.entries(supported), ...Object.entries(catalog)].find(([, row]) => row[0].toLowerCase() === name?.trim().toLowerCase())?.[0];
    if (!key) return null;
    const illustration = supported[key];
    const [label, path, primary, secondary = [], note] = illustration || catalog[key];
    const block = document.createElement("div");
    block.className = "workout-visual";
    const image = document.createElement("img");
    image.alt = note || label + " demonstration";
    image.loading = "lazy";
    image.decoding = "async";
    image.addEventListener("error", () => image.remove(), { once: true });
    image.src = "/workout-visuals/" + path + ".webp";
    block.append(image);
    if (note) {
      const caption = document.createElement("p");
      caption.textContent = note;
      block.append(caption);
    }
    const map = anatomy(primary, secondary, label + " muscle reference");
    if (map) block.append(map);
    return block;
  }

  function renderExposure(rows) {
    return anatomy(
      rows.filter(row => row.primarySets > 0).map(row => row.muscle),
      rows.filter(row => row.primarySets === 0 && row.secondarySets > 0).map(row => row.muscle),
      "Recorded workout muscle-group exposure"
    );
  }

  window.MileleWorkoutVisuals = { renderMovement, renderExposure };
})();
