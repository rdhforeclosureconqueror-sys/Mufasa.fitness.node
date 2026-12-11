# RDH — Rugby Digital Headquarters SDLC
December 11, 2026. Planning baseline; no runtime implementation or release approval implied. Companion: [Pyramid founder vision](milele-fit-pyramid-virtual-world.md).

## Product boundary
Rugby HQ remains website development platform; RDH is the virtual social headquarters. Reuse Lion's Den and its existing multiplayer, avatar, animation and portal technology. Rename visible rugby entry/environment; preserve push-up functionality, expose Coming Soon for its RDH entrance without disabling existing working access. Preserve solo Rugby IQ, Free Play and Coach's Corner. Prefer adapting shared assets with isolated configuration rather than destructive replacement. Final branding/layout subject to owner review.

## Lifecycle
For each sprint: inspect current repository and dependencies; define scope and acceptance criteria; implement smallest reversible change; automated and manual tests; PR; review/fix; merge after required checks and authorization; verify deployment; report PASS/FAIL/NOT VERIFIED and rollback reference. Do not equate source inspection with runtime acceptance. Feature flags or isolated entry points where practical. No fixed sprint durations until capacity and dependencies are assessed. Reassess tooling at each phase.

## Foundation and training
- RDH-01 Lion's Den conversion: RDH name/signage, rugby art, lounge, website entry, push-up Coming Soon in RDH while preserving existing access/functionality. Acceptance: authenticated entry, correct avatar, existing movement, return to Rugby HQ; no regressions.
- RDH-02 multiplayer lounge (M1): two accounts/devices, personalized avatars, independent bidirectional movement and animation; then third participant, late join, leave/reconnect no ghosts, authorized team access. Owner previously verified two-device Push-Up Arena, not RDH; exact revision and voice not verified.
- RDH-03 portals: Rugby IQ and Free Play, existing solo functionality, authenticated round trip. No claim that portal navigation alone enables multiplayer.
- RDH-04 groups and private fields (M2): authorized coach or player creates group, selected members enter isolated session, remaining users stay in lounge, simultaneous groups do not leak state, return. Current server hardcodes lions_den; room isolation and experience authorization must be implemented before exposing restricted RDH or group rooms. Move minimum isolation work into RDH-01/02 if required.
- RDH-05 shared field: existing rugby controls via adapter, two then three humans, synchronized locomotion, shared ball and passing, no disruption to solo/AI. Server owns possession and validates actions.
- RDH-06 player-coach training (M3): existing play cards and geometry, shared lines, position assignments, countdown, execution, replay/reset; coach participates/observes; player-led sessions; AI defenders after human control is stable.

## Social, achievements and challenges
- RDH-07 communication: investigate existing voice, consent, mute/block/report, moderation, text and private/team channels; physical audio acceptance. Voice is not a blocker for initial lounge.
- RDH-08 recreation: lounge activities and mini-games, presence and invitations, safe session boundaries.
- RDH-09 honors wall (M4): approved player of month/match, personal bests, improvement, consistency, teamwork, fitness winners; consent, scoped visibility, correction/removal.
- RDH-10 challenge engine: preserve push-up challenge, reusable rules/enrollment/verification/rankings/rewards, burpees and other challenges.
- RDH-11 wearable ingestion: authorized provider integrations, deduplication, corrections, source provenance, privacy, safe limits; reassess native mobile/API requirements.
- RDH-12 Living Race (M5): synthetic prototype first, then validated activity; independent last-view snapshots, replay overtakes and current standings, non-controllable race avatars, accurate logical gaps and laps; distinguish illustrative interpolation from actual chronology. See companion vision for 5000/4999/5200 example.
- RDH-13 pyramid elevator/destination registry (M6): central hub, independently loaded rooms, scalable registry; can implement registry earlier as dependency. Preserve fitness destinations.
- RDH-14 competitive rugby: 2v2/3v3 touch, matchmaking/private games, authoritative state and performance gates.
- RDH-15 contact and athlete league (M7): staged tackle/maul/turbo, verified combine attributes, fitness-earned abilities, tournaments; up to 7v7 only after performance acceptance. No pay-to-win.

## Immediate gate
Before RDH-01 changes, finish targeted PCT-00 source/auth/permissions audit and identify actual working Godot build and safe scene/branding entry. Existing source references and owner evidence are in companion vision. No speculative rewrite, no unrelated Rugby IQ changes. First visible milestone is a rugby-branded multiplayer lounge, not a full pyramid or competitive game. Sprint order after RDH-06 is proposed and may be revised by owner. No implementation has been performed by this document.
