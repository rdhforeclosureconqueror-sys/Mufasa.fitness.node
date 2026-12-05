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
    glute_bridge: ["Glute Bridge", null, ["glutes"], ["hamstrings"]],
    leg_press: ["Leg Press", "leg-press", ["quadriceps"], ["calves", "glutes", "hamstrings"]],
    bodyweight_squat: ["Bodyweight Squat", "bodyweight-squat", ["quadriceps"], ["glutes", "hamstrings"]],
    cable_row: ["Seated Cable Rows", "cable-row", ["middle_back"], ["biceps", "lats", "shoulders"]],
    bench_row: ["One-Arm Dumbbell Row", "dumbbell-row", ["middle_back"], ["biceps", "lats", "shoulders"]],
    stationary_bike: ["Bicycling, Stationary", "stationary-bike", ["quadriceps"], ["calves", "glutes", "hamstrings"]]
  };

  function anatomy(primary, secondary, title, overview = false) {
    if (!primary.length && !secondary.length) return null;
    const details = document.createElement("details");
    details.className = "workout-anatomy-panel";
    const summary = document.createElement("summary");
    summary.textContent = overview ? "Muscles in this workout" : "View muscles · male or female";
    details.append(summary);
    function loadViewer() {
      if (!details.open || details.querySelector("iframe")) return;
      const frame = document.createElement("iframe");
      frame.title = title;
      frame.addEventListener("load", () => {
        frame.contentWindow.postMessage({ type: "milele-workout-muscle-groups", primary, secondary }, location.origin);
      });
      const view = overview ? "&model=neutral-male&view=anterior" : "";
      frame.src = "/anatomy-engine/premium-preview.html?mode=exercise&embed=workout" + view;
      details.append(frame);
    }
    details.open = overview;
    if (overview) loadViewer();
    details.addEventListener("toggle", loadViewer);
    return details;
  }

  const studioIdsByExercise = {
    leg_press: "leg_press",
    bodyweight_squat: "bodyweight_squat",
    glute_bridge: "glute_bridge",
    seated_cable_rows: "cable_row",
    one_arm_dumbbell_row: "bench_row",
    bicycling_stationary: "stationary_bike"
  };
  const hasStudioDemo = id => Object.hasOwn(supported, id) || Object.hasOwn(catalog, id);

  function movementKey({ id, name, exerciseId }) {
    if (hasStudioDemo(id)) return id;
    if (exerciseId) return Object.hasOwn(studioIdsByExercise, exerciseId) ? studioIdsByExercise[exerciseId] : null;
    return [...Object.entries(supported), ...Object.entries(catalog)].find(([, row]) => row[0].toLowerCase() === name?.trim().toLowerCase())?.[0];
  }

  function movementReference(movement) {
    const key = movementKey(movement);
    if (key) return supported[key] || catalog[key];
    return movement.illustrations?.length
      ? [movement.name, null, movement.primaryMuscles || [], movement.secondaryMuscles || []]
      : null;
  }

  const groupLabel = group => group.replaceAll("_", " ");

  function renderPlan(exercises) {
    const groups = exercises.map(movementReference).filter(Boolean);
    const primary = [...new Set(groups.flatMap(row => row[2]))];
    const secondary = [...new Set(groups.flatMap(row => row[3] || []))].filter(group => !primary.includes(group));
    const panel = anatomy(primary, secondary, "Planned workout muscle groups", true);
    if (!panel) return null;
    const labels = document.createElement("p");
    labels.textContent = "Main groups · " + primary.map(groupLabel).join(", ");
    panel.children[0].after(labels);
    return panel;
  }

  const savedDemos = new Map();
  let demoLookup;
  function publishedDemos() {
    if (!demoLookup) {
      const origin = window.MaatApiClient?.origin?.() || location.origin;
      demoLookup = fetch(origin + "/api/workout-demonstrations", { cache: "no-cache", signal: AbortSignal.timeout(2500) })
        .then(response => response.ok ? response.json() : {})
        .then(({ demos }) => {
          for (const [id, url] of Object.entries(demos || {})) {
            if (!Object.hasOwn(supported, id) && !Object.hasOwn(catalog, id)) continue;
            const prefix = "/api/workout-demonstrations/" + id + "/";
            if (typeof url !== "string" || !url.startsWith(prefix) || !/^[a-f0-9]{64}\.(mp4|webm)$/.test(url.slice(prefix.length))) continue;
            savedDemos.set(id, origin + url);
          }
        })
        .catch(() => {});
    }
    return demoLookup;
  }

  function offerPlayback(block, image, label, key) {
    const fallback = key === "mini_squat" ? "/workout-visuals/mini-squat-coach-v1.mp4" : null;
    const play = document.createElement("button");
    play.type = "button";
    play.className = "workout-play-demo";
    play.textContent = "Play demo";
    play.setAttribute("aria-label", "Play " + label + " demo");
    const showPlay = () => image?.isConnected ? image.after(play) : block.prepend(play);
    if (fallback) showPlay();
    publishedDemos().then(() => {
      if (!fallback && savedDemos.has(key) && block.isConnected) showPlay();
    });
    play.addEventListener("click", async () => {
      play.disabled = true;
      await publishedDemos();
      play.disabled = false;
      if (!block.isConnected) return;
      const video = document.createElement("video");
      video.controls = true;
      video.playsInline = true;
      video.muted = true;
      if (image) video.poster = image.src;
      video.setAttribute("aria-label", label + " demonstration");
      video.src = savedDemos.get(key) || fallback;
      video.addEventListener("error", () => {
        video.remove();
        if (image) image.hidden = false;
        play.hidden = false;
        let message = block.querySelector(".workout-video-error");
        if (!message) {
          message = document.createElement("p");
          message.className = "workout-video-error";
          message.setAttribute("role", "status");
          play.after(message);
        }
        message.textContent = "The demo could not load. Use the written instructions.";
      }, { once: true });
      if (image) image.hidden = true;
      play.hidden = true;
      block.querySelector(".workout-video-error")?.remove();
      play.after(video);
      video.focus();
      video.play().catch(() => {});
    });
  }

  function renderMovement(movement) {
    const reference = movementReference(movement);
    if (!reference) return null;
    const [label, path, primary, secondary = [], note] = reference;
    const block = document.createElement("div");
    block.className = "workout-visual";
    const key = movementKey(movement);
    const view = window.MileleExerciseSequenceView;
    const sequence = key ? view?.workout(key, label) : view?.references(movement.illustrations, label);
    if (sequence) block.append(sequence);
    const image = !sequence && path ? document.createElement("img") : null;
    if (image) {
      image.alt = note || label + " demonstration";
      image.loading = "lazy";
      image.decoding = "async";
      image.addEventListener("error", () => image.remove(), { once: true });
      image.src = "/workout-visuals/" + (key === "mini_squat" ? "mini-squat-coach-v1" : path) + ".webp";
      block.append(image);
    }
    if (key) offerPlayback(block, image, label, key);
    if (note && !sequence) {
      const caption = document.createElement("p");
      caption.textContent = note;
      block.append(caption);
    }
    if (primary.length) {
      const targeted = document.createElement("p");
      targeted.textContent = "Main muscles · " + primary.map(groupLabel).join(", ");
      block.append(targeted);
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

  let catalogIndex;
  function loadCatalogIndex() {
    catalogIndex ??= fetch("/anatomy-engine/exercise-index.json")
      .then(response => {
        if (!response.ok) throw Error("Exercise pictures are unavailable.");
        return response.json();
      })
      .then(({ rows }) => new Map(rows.map(row => [row.id, row])))
      .catch(error => {
        catalogIndex = undefined;
        throw error;
      });
    return catalogIndex;
  }

  // Saved records resolve only by canonical ID, except for the named studio variants.
  async function renderSavedMovement(movement) {
    if (movementKey(movement)) return renderMovement(movement);
    if (!movement.exerciseId) return null;
    const reference = (await loadCatalogIndex()).get(movement.exerciseId);
    if (!reference) return null;
    return renderMovement({ ...reference, exerciseId: reference.id });
  }

  window.MileleWorkoutVisuals = { hasStudioDemo, renderMovement, renderSavedMovement, renderExposure, renderPlan };
})();
