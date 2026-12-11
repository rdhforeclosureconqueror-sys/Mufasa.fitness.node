# Milele Fit Pyramid — founder vision and future development reference

Captured December 11, 2026. Status: vision archive, not an implementation authorization or claim of shipped functionality. Reassess tools, costs, architecture and priorities when resumed. Working names are provisional.

## Mission
A persistent virtual wellness community powered by real-world activity. The real world is where members earn progress; the virtual world is where they experience, share and celebrate it. Social presence, autonomy, teamwork and healthy sustainable competition are central.

## Pyramid and destination architecture
A central Lion's Den community hub in a large pyramid, with an elevator/destination directory and portals/tunnels to independent scenes. Virtually unlimited destinations through a registry rather than rendering an infinite physical building. Preserve the existing Push-Up Arena and challenges. Adapt the Lion's Den as a template for a rugby-themed Rugby Den / coaches lounge, accessible from Rugby HQ. Coach's Corner remains the administrative dashboard. Future destinations include recreation, fitness challenges, endurance and competition arenas. Names, floor layout and visual design remain flexible; emerald/black/gold is a suggested brand direction.

## Rugby Den: a virtual clubhouse
Players and coaches enter as personalized avatars, meet teammates, relax, talk, message, play mini-games, view rugby imagery and tactical boards, or practice without a coach. This should complement the team's existing Discord communication. Players can spontaneously organize practice and eventually 2v2 or 3v3 friendly competition. Coaches select a subset of players and lead them through a tunnel to their own private training field; others remain in the lounge or enter other fields. Multiple simultaneous groups must have isolated session state. Support authorized team membership, private invitations, moderation, voice/text consent and safety controls.

First functional journey: Rugby HQ -> Rugby Den -> training tunnel -> shared rugby field -> return to Rugby Den. Test two authenticated accounts on separate devices, then three. Preserve solo training, Guided Rugby IQ, Free Play and Push-Up Arena. Synchronize play selection, running lines, positions, countdown, movement, passing, possession and reset. Coach can participate or observe; players can create permitted self-directed practice sessions. Defer contact, turbo and competitive gameplay until shared training works.

## Honors Wall
A living digital display celebrating teammates: player of the month, player of the match, weekly personal bests, assessment improvements, fitness challenge winners, consistency, leadership, teamwork and other team values. Use approved tracked fitness/assessment results and coach-awarded honors; allow authorized photos/videos and results with explicit display consent, access controls and removal. Reward improvement and commitment, not only top athletic performance. Members see friends recognized and understand how to earn recognition themselves.

## Fitness challenge destinations
Keep push-up challenge; add burpee, walking, running, distance, team endurance, consistency and improvement challenges. Reuse a universal challenge engine: enrollment, rules, time windows, validated activity, rankings, history, rewards and honors events. Separate virtual presentations from scoring. Avoid pressure to sacrifice sleep, recovery or safety; support rest and accessible participation.

## Living Race — founder's detailed scenario
Connect authorized wearable activity (Apple Watch, Fitbit or other supported sources). A continuous race persists while members are offline. Each participant's avatar represents cumulative real-world steps or distance, not joystick-controlled progress. A spectator can enter the room and see their own race representation and others; race avatars cannot be manually driven to earn progress.

Example: Athlete A has 5,000 steps; Athlete B has 4,999 and is exactly one step behind in logical race distance. A stops for the day. B later exercises and reaches 5,200. On B's next visit, first show the positions from B's previous visit, then animate B overtaking A and show other athletes' progress since that visit. Settle at current positions: B leads A by 200 steps. When A returns, show A's own last-viewed snapshot, animate B passing A and the other changes, then settle at current standings. Each viewer has an independent last-viewed snapshot. The race continues in real life even while nobody is logged in. Provide optional replay since last visit, then-versus-now labels, and clear current totals/gaps.

Implementation concept: persist validated activity events, cumulative totals, challenge windows and per-viewer snapshot cursors. Reconstruct the race on entry instead of running a 3D simulation continuously. Use timestamped activity history for faithful overtakes where available; otherwise label interpolation as illustrative, not exact chronology. Track laps and cumulative distance independently of track coordinates; close gaps and large gaps may need zoom or alternate views. Steps and actual distance are separate metrics; do not infer precise physical distance from steps without a defined conversion. Idle animations or stationary positions must not imply new earned activity. Spectator identity can coexist with a non-controllable race avatar. Define ties, late sync, corrections, duplicate sources, time zones, privacy, consent, anti-cheat and safe challenge limits. No overnight exercise incentives or compulsive engagement mechanics.

Wearables: investigate native iOS HealthKit, Android Health Connect and authorized provider APIs (e.g. Garmin/Fitbit) at implementation time. Website-only access is not guaranteed; permissions, provider terms, data availability and native app requirements must be reassessed. No credentials or private health data in repository.

## Evidence and technical references
Owner reports physical two-device Push-Up Arena acceptance: separate accounts and personalized avatars, simultaneous spawn, bidirectional movement, Thriller animation, both users entering and returning from maze portals. Voice not tested; three-device acceptance and exact physically tested revision not independently verified.
- Server audit revision: 768e6f2542377844f458e7ba7d6d703ea3cf8d19; src/world/lobbyBridge.js, src/world/worldBridge.js, test/world-lobby-bridge.test.js, docs/review-handoffs/living-lobby-milestone1-godot-handoff.md.
- Godot build manifest: public/game/push-up-arena/pocketpt-world-build.json. Source revision referenced by manifest: https://github.com/rdhforeclosureconqueror-sys/mufasagodot/tree/7492057e951d863cb64125b20451643688e01bb1 ; scripts/pocketpt/pocketpt_lobby_client.gd and pocketpt_remote_player.gd. Preserve fixes for transport throttling, reconnect, avatar animation retargeting and interpolation.
- Existing lobby protocol uses one hardcoded lions_den room, authenticated WebSocket, room snapshot/join/state/leave, 30 Hz server cap and ~12.5 Hz client updates. Private rooms and scene/group isolation are new work. Portal traversal does not prove private room isolation.
- Rugby sources: godot/rugby-hq-web/scripts/game/training_drill.gd and godot/rugby-hq-web/playbook/playbook_arena.gd. Existing play geometry and local launch metadata are integration points. Gym controller coupling requires a rugby adapter. Server-authoritative possession and stronger competitive movement validation are future work.

## Progressive roadmap
1. Finish PCT-00 audit: current source/build, auth, coach permissions, integration contract and regression plan.
2. Preserve existing arena; create Rugby Den entry and rugby-themed scene using working multiplayer foundation.
3. Connect training portal and round-trip navigation; verify two then three physical devices, independent controls, correct avatars, movement, animation, late join, leave/reconnect without ghosts.
4. Add isolated private field sessions and coach/player group selection; verify cross-room authorization and no state leakage.
5. Player-Coach Training: shared play geometry, assignments, countdown, passing, possession, reset and self-directed training.
6. Expand social lounge, moderated communication, mini-games and honors wall.
7. Universal challenge engine, wearable ingestion and Living Race prototype with synthetic data before real integrations.
8. Expand pyramid elevator/destination registry and rooms as useful; architecture can precede visual construction.
9. 3v3 touch competition, later contact and verified athlete attributes, fitness-earned turbo and digital league; eventually up to 7v7 subject to performance. Preserve current graphical quality.
10. Reassess newer tools and architecture at every milestone; do not treat this archive as a fixed implementation specification.

## Resume instructions
Read this document before restarting virtual world planning. Compare with current repo and deployed functionality; identify what has changed since December 2026. Keep owner-verified, code-inspected, automated-test and production-verified evidence separate. Follow established implement/test/PR/review/fix/merge/verify/report workflow. Do not interrupt active Rugby IQ development or start speculative features merely because they are recorded here.
