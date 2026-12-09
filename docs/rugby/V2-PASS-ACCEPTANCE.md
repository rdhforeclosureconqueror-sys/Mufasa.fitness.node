# V2 M3 — passing and scissors acceptance
Reviewed 2026-12-09 against production 06e99c19fdab7f87729d6fdd6cd48ae528c5f624.
Sources checked: https://passport.world.rugby/laws-of-the-game/laws-by-number/11-knock-forward-or-throw-forward/ (11.6, 11.7); https://passport.world.rugby/laws-of-the-game/laws-by-number/9-foul-play/ (9.2–9.5, 9.15). Adult union open play; referee confirms applicable variation.
Source _update_reaction schedules release and interpolates from release point toward moving receiver hands; assigns possession by scheduled catch time. No independent hand throw direction, interception or obstruction event. Existing catch-behind-release and attacker separation tests are geometric evidence only. Do not classify as legally verified.
## Bounded original-scope acceptance fixtures
- Early/auto/late ordinary passes across 2v1, 2v2, 3v2: verify actual release and modeled direction; distinguish moving receiver and carrier momentum from throw direction.
- Mirrored scissors in eligible formations: verify crossing behind, actual release and modeled direction, no deliberate blocking of defender access.
- Counterexample forward-directed throw: must not be accepted as a legal pass even if later catch coordinates are behind release.
- Counterexample intentional blocking of defender access: must not be rewarded as legal manipulation.
- Missing direction or interference evidence: unverified, no legal verdict.
## Disposition
Existing regression proves geometry and scheduled execution, not full legality. Fixtures above are requirements, not executed tests. Next inspect exact release geometry and introduce only bounded modeled-direction evidence/test corrections needed for original scope. No general officiating engine, new formations or V3 dependency. Independent referee review remains mandatory before legal acceptance. No runtime changes in this commit.

## Executed modeled-direction regression
Corrected head d0d7654258d92eb07a8476634469a114976f54d2. Godot run 48383545852 job 148588025311 success; log reports 78 route/timing combinations and GUIDED IQ regression failures: 0. Rugby contract run 48383545840 job 148587754823 success. Earlier head 90c1990 failed 15 timing assertions because scissors selection leaked into ordinary timing tests. Reset selectors and explicitly initialize ordinary timing fixtures; corrective regression passes. Candidate publication skipped, no production change. The 78 cases cover two lateral starting lanes, four ordinary routes with three timings and fixed scissors across three formations; central lane and legacy route are not included. This is modeled initial interpolation direction relative to carrier velocity, not hand motion or referee-approved law compliance. Obstruction evidence and independent review remain open. Earlier source-access statement in this document is not independently substantiated by a retrieved official source in this audit; verify current law text before referee acceptance.
