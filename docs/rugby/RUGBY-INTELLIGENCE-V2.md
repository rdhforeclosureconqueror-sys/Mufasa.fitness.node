# Rugby Intelligence V2 — delivery contract
Owner: Milele Fit product owner. Scrum Master: development agent. Parent roadmap: DIGITAL-ACADEMY-ROADMAP.md (P02/P03/P07); preserve security gates and existing functionality.
Next means highest-value evidence-backed unblocked action: audit, plan, build, test, correct, review, merge, deploy, verify and report. Never invent test evidence. Owner performs product acceptance; agent performs technical verification.

## Weighted milestones
- M0 Foundation (10%): charter, scope, source audit, readiness registration, executable regression baseline.
- M1 Scenario intelligence (15%): five concise match situations with formation and phase context, no defensive answer giveaway; verify early/late/auto pass for 2v1, 2v2, 3v2.
- M2 Running-line intelligence (25%): independent starting position and straight, unders, overs, hold-width routes; shared preview/runtime geometry.
- M3 Combination intelligence (20%): switch/scissors, legal passing, credible reactive defense.
- M4 Coaching intelligence (15%): awareness, communication, depth, manipulation, timing, execution, continuity; compare replay with same defensive look. Separate decision quality from outcome.
- M5 Release (15%): full regression, review, corrections, export, merge, deployment verification, owner acceptance.
V2.1 deferred: loop/wraparound, Pass & Release, multiple possession transfers and advanced multi-phase combinations.
Progress: report verified milestone weights separately from work in progress. M0 baseline not yet accepted.

## SDLC / DMAIC / PMP controls
Define scope and CTQs; measure current behavior; analyze route/possession dependencies; improve in small PRs; control via automated regression and versioned rollback. Each sprint includes requirements, design, implementation, tests, review and evidence. Track scope changes, dependencies, risks and defects.
CTQs: 5/5 scenarios; five core routes including switch; all applicable formations allow early pass; zero known critical/high release defects; all mandatory tests pass; no illegal passes in defined legality cases; existing controls and modes preserved. No private club content or athlete data in public exports.
Risks: route/preview divergence, obstruction, forward passes, implausible defense, mobile clipping, regression, stale exported package. Mitigate with shared route calculation, deterministic cases, mirrored geometry, legal ball events, device checks and exact-head export validation.

## Initial source evidence (not runtime)
Canonical godot/rugby-hq-web/playbook/playbook_arena.gd contains premium controls, camera framing, route arrows, defensive selection and feedback. GUIDED_LESSONS still has five short defense-label questions. _can_choose_pass_timing already enables selection for all reactive phases with Pass selected; verify actual release and UI before modifying. _pass_lane_at currently derives support movement from lane, carrier tracking and receiver cut; separate line selection from starting lane.
Scenario backlog: scrum breakout 2v1, kick-return counterattack 2v1, midfield combination 2v2, turnover 3v2, broken-field attack 3v2. Match context must agree with actual geometry; do not claim touchline or player roles absent from simulation.
## Release evidence
Record exact PR/head, test runs, defects and corrections, generated package hashes, deployment commit, rollback target and owner checks. Roll back by targeted revert of release PR and verified rebuild/redeploy, preserving unrelated changes.
Next: establish executable baseline using existing Godot guided smoke and rugby contract workflows; inspect timing, route and legality assertions; then implement M1.
