(() => {
  "use strict";

  const workoutSteps = Object.freeze({
    leg_press: ["Set your feet on the platform.", "Press without locking your knees.", "Bend your knees to return."],
    chair_stand: ["Sit with both feet planted.", "Stand up from the chair.", "Lower back to the seat."],
    mini_squat: ["Hold the rail and stand tall.", "Bend your knees a little.", "Return to standing."],
    bodyweight_squat: ["Plant both feet.", "Sit down and back.", "Press through your feet to stand."],
    glute_bridge: ["Lie back with knees bent.", "Lift your hips. Keep feet planted.", "Lower your hips to the floor."],
    weight_shift: ["Hold the rail with feet apart.", "Shift toward one foot.", "Shift toward the other foot."],
    side_step: ["Face the rail with feet close.", "Take a small step sideways.", "Bring the trailing foot in. Reverse."],
    heel_raise: ["Hold the rail with heels down.", "Lift both heels.", "Lower both heels."],
    seated_heel_raise: ["Sit with feet flat.", "Raise your heels. Keep toes down.", "Lower your heels."],
    wall_press: ["Hands on the wall, feet back.", "Bend your elbows toward the wall.", "Press back to the start."],
    wall_press_close: ["Stand close with hands on the wall.", "Bend your elbows a little.", "Press back to the start."],
    cable_row: ["Sit tall and reach for the handle.", "Pull the handle toward your ribs.", "Extend your arms under control."],
    bench_row: ["Brace on the bench. Let the weight hang.", "Pull the weight toward your side.", "Lower the weight. Switch sides."],
    shoulder_blade_squeeze: ["Stand tall with arms relaxed.", "Draw your shoulder blades together.", "Release your shoulders."],
    elbow_pullback: ["Bend your elbows at your sides.", "Draw your elbows back.", "Return your elbows to your sides."],
    stationary_bike: ["Sit on the bike with feet on pedals.", "Press one pedal down as the other rises.", "Switch legs and keep pedaling."],
    easy_walk: ["Step forward and land under control.", "Shift your weight over that foot.", "Step through with the other foot."]
  });

  const animatedMedia = Object.freeze({
  "leg_press": "48B8F31B-C6D4-4CA5-A247-AAD7E9625FE7.gif",
  "chair_stand": "batch-02/8071229E-D6F8-4825-83CF-DCFA49B489DC.gif",
  "bodyweight_squat": "batch-02/BE7816C5-B4FD-419B-9386-A5ABE7FB975A.gif",
  "glute_bridge": "batch-02/C9B7A85E-5E2A-437A-BF62-ECCC5FE56A8A.gif",
  "wall_press": "phase-01/group-01/04DD6B99-3941-4276-BE5C-3ABEB4A29AEB.gif",
  "wall_press_close": "phase-01/group-02/C84B1A57-CAA3-4FF1-842D-AA0B3670FE42.gif",
  "cable_row": "phase-01/group-02/05410B4F-F842-44AF-91D6-BCA91426CFB0.gif",
  "bench_row": "phase-01/group-02/7719DEF6-E7B7-42FC-B9C4-908D8E29C48A.gif",
  "shoulder_blade_squeeze": "phase-01/group-02/CA93F802-7CEE-483D-B9E7-29769C2A62B2.gif"
});

  function picture(src, alt) {
    const img = document.createElement("img");
    img.src = src;
    img.alt = alt;
    img.loading = "lazy";
    img.decoding = "async";
    return img;
  }

  function workout(id, name) {
    if (!Object.hasOwn(workoutSteps, id)) return null;
    const figure = document.createElement("figure");
    figure.className = "movement-sequence movement-sequence-strip";
    const fallback = "/workout-visuals/phases/" + id + ".webp";
    const animated = Object.hasOwn(animatedMedia, id) ? "/exercise-demos/gifs/" + animatedMedia[id] : null;
    const image = picture(animated || fallback, name + (animated ? " animated demonstration" : " in three stages"));
    const caption = document.createElement("figcaption");
    const steps = document.createElement("ol");
    for (const step of workoutSteps[id]) {
      const item = document.createElement("li");
      item.textContent = step;
      steps.append(item);
    }
    caption.append(steps);
    figure.append(image, caption);
    image.addEventListener("error", () => {
      if (animated && image.getAttribute("src") !== fallback) { image.src = fallback; image.alt = name + " in three stages"; }
      else image.remove();
    });
    return figure;
  }

  function references(illustrations, name) {
    if (!Array.isArray(illustrations) || !illustrations.length) return null;
    const group = document.createElement("div");
    group.className = "movement-sequence movement-sequence-reference";
    const names = illustrations.length === 1 ? ["Position reference"] : ["Starting position", "Movement position"];
    illustrations.slice(0, 2).forEach((src, index) => {
      const figure = document.createElement("figure");
      const caption = document.createElement("figcaption");
      caption.textContent = names[index];
      const image = picture(src, name + " · " + names[index]);
      image.addEventListener("error", () => { image.remove(); caption.textContent += " photo unavailable"; }, { once: true });
      figure.append(image, caption);
      group.append(figure);
    });
    return group;
  }

  window.MileleExerciseSequenceView = Object.freeze({ workout, references });
})();
