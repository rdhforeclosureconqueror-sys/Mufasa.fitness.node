(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.PocketPTAvatarProfiles = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const baseProfiles = Object.freeze({
    reference: Object.freeze({ avatarId: "phase-e-reference", displayName: "Phase E Reference Avatar", source: "phase-e-canonical", assetUrl: "/motion/assets/phase-e/canonical-avatar.glb", skeletonProfile: "mixamo-phase-e", status: "reference-fallback", developmentOnly: true, role: "legacy-reference", canonicalDemoTarget: false }),
    personalized: Object.freeze({
      avatarId: "avaturn-personalized-candidate",
      displayName: "PocketPT Personalized Coach Avatar",
      source: "exercise-generation/source-assets/avaturn/avaturn-push-up-source.glb",
      assetUrl: "/dev/motion-lab-avatar-assets/avaturn-push-up-source.glb",
      productAssetUrl: "/motion/assets/exercises/push-up/avaturn-push-up-avatar.glb",
      assetResolver: "motion-lab-session-gate",
      skeletonProfile: "avaturn-native-v1",
      status: "canonical-coach-demo-target",
      developmentOnly: true,
      role: "coach",
      canonicalDemoTarget: true
    })
  });
  const workoutCoach = Object.freeze({
    ...baseProfiles.personalized,
    displayName: "Coach Avatar · Rugby HQ outfit",
    source: "godot/rugby-hq-web/assets/characters/rashad/rashad_rugby_kit.glb",
    assetUrl: "/dev/motion-lab-avatar-assets/rashad_rugby_kit.glb"
  });
  const profiles = Object.freeze({ ...baseProfiles, workoutCoach });
  function get(avatarId) { return Object.values(profiles).find(profile => profile.avatarId === avatarId) || null; }
  return Object.freeze({ profiles, get });
});
