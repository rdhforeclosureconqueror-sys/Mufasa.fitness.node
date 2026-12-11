# Free Play corrective acceptance

PR #1624 failed owner live acceptance. Preserve Guided IQ and standalone Training. Do not merge corrective release until automated gates and owner approval are obtained.

## Confirmed root cause
- playbook_arena.gd _premium_execute lines 884–891 redirects non-guided reaction phases into training_drill.tscn, bypassing existing countdown and _start_reaction.
- Launch metadata omits tactical decision choices.
- _open_mobile_playbook_menu lines 2782–2790 opens legacy menu; _mobile_select_phase lines 2798–2804 opens another decision card over premium card.

## Corrective gates
- CR-02: execute in existing playbook arena; no Training scene transition from Free Play.
- CR-03: Pick a Play opens one Plan Your Combination card directly; no overlapping modal; compatible play/formation choices; automatic defense default.
- CR-04: apply original play geometry and selected tactical decisions to actual arena execution, including second pass timing; verify set plays execute and defenders react.
- CR-05: countdown, execution controls, replay/reset, card restoration and selection retention.
- CR-06: only after routing and tactical execution pass, verify defender locomotion, intensity and fairness; do not tune wrong runtime.
- CR-07: regression for Guided IQ and standalone Training; mobile end-to-end acceptance including fresh entry, play selection, execute, return and repeat. Owner approval link before merge if manual approval required. Production verification and owner gameplay acceptance required before closure.

Do not claim shared engine consolidation is complete; audit before any broader refactor. Existing production rollback baseline before #1624: a57b4e38.


### CR-06 provisional intensity calibration

Free Play only; Guided IQ and standalone Training retain their existing behavior.

| Parameter | Training | Match |
|---|---:|---:|
| Pursuit cap (m/s) | 3.6 | 4.2 |
| Blitz cap (m/s) | 4.2 | 4.8 |
| Acceleration (m/s²) | 7.0 | 8.5 |
| Recognition delay (s) | 0.35 | 0.25 |
| Committed recognition delay (s) | 0.60 | 0.45 |

These are provisional gameplay targets, not measured athlete benchmarks. Do not implement until natural arena completion passes. Validate identical scenarios at both intensities, bounded reversal, animation versus actual displacement, and legitimate attacking windows for early pass, draw-and-pass and switch. Preserve manual defense selection and replay picture. No release until owner approval and published candidate verification.
