# Defensive awareness contract — proposed, pending coach/referee review
## Verified baseline
Commit 83b937dbb2fb278e2a0066b7055169f48ef6c5b9; workflows 48358478262 and 48358478269 passed. Compile-export job 148498441500 emitted four RUGBY_SPARE_RESPONSE records. Peak displacement 0 m for PRESS, BLITZ, DRIFT and HOLD, spare x -8 vs -2, 30 steps at 1/60 s, fixed carrier and selected receiver paths. This is a bounded pre-pass experiment, not a universal defensive behavior claim. Prior unit geometry evidence remains separate.
## Proposed policy requirements
PRESS: lead pressures carrier; cover evaluates credible support threats, maintains connection and does not automatically chase widest attacker.
BLITZ: preserve committed carrier pressure during initial commitment; spare width alone need not change trajectory. Exposed outlets are a tactical tradeoff, not an automatic successful pass.
DRIFT: evaluate attacking width and direction, maintain connected coverage and avoid unjustified over-pursuit. Mirror inside/outside fixtures before claiming symmetry.
HOLD: preserve depth and channel responsibility; react to credible threats entering coverage rather than every remote support movement.
## Acceptance gates
D01 preserve original policy as explicit experimental control.
D02 matched initial conditions, carrier/receiver paths, speed, timestep and observation horizon; vary only spare positioning. Record actual trajectories and target selection.
D03 positive and negative counterexamples for each policy, including remote/deep support that should not force a response. Do not require nonzero displacement for all policies.
D04 mirrored fixtures; no arbitrary left/right preference. Verify separation and movement speed constraints, including post-separation correction.
D05 test before and after pass release separately; do not use future possession or player input as defender knowledge.
D06 measure opportunity union, assigned possession access and observed defender displacement separately; no causal claim beyond controlled intervention.
D07 preserve existing guided/free-play regression and 50-case matrix; record baseline versus candidate changes and review unintended effects.
D08 independent coach/referee acceptance of policy semantics and law constraints before tactical rankings or production promotion.
## Next implementation
Introduce a pure cover-target candidate function for PRESS only, behind an experimental test path. Use actual support positions and explicit bounded policy parameters; no invented calibrated thresholds. Test no-threat, credible-threat and mirrored counterexamples. Do not alter production defaults until regression and review gates pass.
