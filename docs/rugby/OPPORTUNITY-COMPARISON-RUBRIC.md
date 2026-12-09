# Opportunity comparison rubric — draft for coach/referee review

Companion to WINDOW-OF-OPPORTUNITY-ENGINE.md; does not supersede W01–W10.

## Eligibility
Compare only within the same formation, defensive policy, initial positions, player capability settings, timestep, grid bounds/spacing and reference parameters. Record actual executed selections. A configuration is not an isolated running-line experiment when timing also differs. Missing evidence is unavailable, never zero. Preserve incomplete passes and terminal outcomes as separate observations; do not silently exclude unsuccessful alternatives.

## Evidence dimensions
- Possession-screened area before and after transfer (square metres of sampled cells); observed change is not causal.
- Largest connected positive sampled area, peak and endpoint duration: spatial proxies, not continuous reachable-space proof.
- Minimum planar ball/defender gap and close sample count: descriptive proximity, not interception probability.
- Fixed-target arrival margin: secondary diagnostic, not overall opportunity quality.
- Outcome and assigned possession: simulator events, not independently verified catches or law decisions.

## Comparison policy
Do not sum unlike units or invent weights. First report comparable evidence side by side. A provisional descriptive dominance relation may be reported only for complete, matched records on explicitly approved dimensions: no worse on every dimension and strictly better on at least one, using approved measurement tolerances. Tradeoffs remain unresolved, not ties; equality within tolerance is a tie. Missing evidence or unapproved tolerances prevents dominance claims. Area change alone must not determine preference; compare absolute accessible area as well. Do not reward a longer pass merely because it contains more samples. Duration metrics must use a common observation horizon or explicitly identify censoring.

## Release gates
No definitive tactical ranking while interception feasibility, legal eligibility, physical baseline and coach/referee acceptance remain unverified. Current 50-case matrix is bounded to five routes, one lane/draw setting and route-dependent release timing. Carry, kick, alternative timing and mirrored cases remain coverage gaps. No claim of exhaustive optimality. Keep question ID/version, selected answer, observed execution and replay recommendation distinct. Coach language must identify actual evidence, uncertainty and a practical next action.

## Next validation
Retrieve all 50 structured records from exact-head CI; verify unique formation/policy/candidate keys, expected counts, missingness, parameter parity and finite metrics. If logs truncate, persist structured artifacts rather than infer missing rows. Review metrics and tolerances with coach/referee before implementing rankings.
