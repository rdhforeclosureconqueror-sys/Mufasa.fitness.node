# RDH-01C release evidence

Godot source: `270aee395e45d4f955c015af8b32a7d37db181b8`.
Candidate: `76470051aa55e66d042ea8e6dd539f884f0efe43`.
Staging run: https://github.com/rdhforeclosureconqueror-sys/Mufasa.fitness.node/actions/runs/48907460392

Producer hashes, lobby server tests and arena control tests passed. Staged PCK SHA-256: `e53f4c1dea0d00ea76c0e0319927600220dd910688ae39ffb93203405766b4f9`.

Full website PR checks, production deployment, mobile visual acceptance and authenticated multiplayer acceptance remain pending. The gallery affects the shared gym scene; no private-room isolation is introduced. Roll back by reverting the website package release if needed.
