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

Status: requirements recorded; implementation and tuning not yet validated. No numerical tuning approved yet.
