# Defensive balance correction — V2.1

Owner feedback: Rugby IQ and Free Play defenders recover too perfectly after successful switches and passes, making correct decisions unrewarding. Apply correction across both modes, not standalone Training in this sprint. Interactive Free Play must inherit the same fairness principles.

## Implementation requirements
- Audit first and second possession defensive movement, including scripted and interactive paths. No omniscient targeting of future receivers.
- Bound speed, acceleration, braking and turning; preserve momentum and commitment when a defender is drawn. Introduce observable-cue recognition and recovery delays. Cover remains capable when correctly positioned.
- Use deterministic, shared tuning rather than random misses or guaranteed tries. Compare equivalent attacker/defender speed and travel distance. Tune from replay evidence, not arbitrary global nerfs.
- Preserve distinct defensive pictures and existing tackle rules. Do not alter standalone Training tuning without separate approval.

## Acceptance gates
1. Correctly timed 2v1 draw/pass can beat committed defender; late pass can fail.
2. 3v2 switch then switch/pass can exploit genuine space; defender cannot instantly reverse or teleport to receiver.
3. Early pass into open space is viable; passing into covered space can fail.
4. Drift, blitz, hold and other supported pictures remain distinct; well-positioned cover can tackle.
5. Replay same inputs deterministically; log recognition delay, speed, commitment, separation and outcome. Compare before/after for Rugby IQ and Free Play.
6. Existing guided lessons, standalone Training, kicks and mobile controls regressions pass; owner confirms gameplay is enjoyable and fair.

## Implementation and evidence ledger

Status: source implementation advanced; release and owner acceptance remain open.

- Scripted Rugby IQ: bounded planar pursuit, acceleration and braking; target spacing without position teleportation; observed-carrier recognition delay.
- Interactive Free Play: observed-carrier recognition, pursuit caps and opt-in vector acceleration. Standalone Training retains its original tuning.
- Provisional tuning (subject to gameplay acceptance): standard pursuit 3.6 m/s, blitz 4.2 m/s, acceleration 7 m/s², recognition 0.25 s or 0.45 s when committed. These are simulator parameters, not validated athlete norms.

| Gate | Evidence | Remaining |
| --- | --- | --- |
| 1 | Godot #269 matched early/delayed release and explicit late-touch fixture passed | Natural draw/pass terminal outcome comparison |
| 2 | Godot #271 live mirrored double switches: histories [0,1,0] and [0,2,0], two transfers each; #267 physics regression passed | Strict two-transfer assertion at 94ba6e6 pending CI; no try guarantee |
| 3 | #269 release timing passed | Open versus covered terminal outcomes |
| 4 | Scripted defensive-picture and cover regression passed | Interactive picture differentiation |
| 5 | Deterministic fixtures and possession telemetry | Full matched before/after replay evidence |
| 6 | Godot #271 and acceptance #710 passed | Final candidate CI, mobile and owner gameplay acceptance |

Do not equate successful possession transfer with scoring a try. Do not mark the complete PR release-ready until interactive playbook geometry, controls, package and deployment gates are satisfied.

Evidence: https://github.com/rdhforeclosureconqueror-sys/Mufasa.fitness.node/actions/runs/48702308898

