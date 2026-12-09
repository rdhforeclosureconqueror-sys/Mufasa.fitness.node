# V2 closure audit — 2026-12-09
Source baseline 06e99c19fdab7f87729d6fdd6cd48ae528c5f624, PR 1610. Original contract RUGBY-INTELLIGENCE-V2.md; coaching quality and law validation contracts retained. V3 stack 1611–1615 preserved and excluded from this closure branch. No runtime changes.
## Evidence and gaps
M0: charter and executable baseline present; retain historical 100% pending readiness record reconciliation.
M1: guided smoke checks five scenarios, formation, actual early release and delayed hold across three formations; historical 100% retained.
M2: route geometry, mirrored routes, preview/runtime and free-play restoration assertions present; retain 99% until remaining browser/route acceptance identified.
M3: switch release/catch proxy, attacker separation, reactive defenders and behind-release catch coordinates tested. Historical 100% is provisional: catch coordinates do not establish throw direction or obstruction legality. Defined law fixtures and referee review outstanding.
M4: evidence-conditioned feedback, same-look replay, question/answer linkage, Four Ps and unknown communication/causation/continuity disclosed. Historical 60% retained until coaching coverage and independent acceptance reviewed. Do not expand into multiphase or definitive ranking to close original V2.
M5: PR 1610 merged, both Render services verified live exact SHA; workflows 48315733296 and 48315732781 passed. Browser/mobile acceptance and independent coach/referee review outstanding. Release artifact hashes and rollback evidence require reconciliation. Historical 0% retained as conservative pending gate-based reconciliation.
Historical weighted estimate 78.75%, target 85%; no new estimate until acceptance criteria reconciled. Not formal certification.
## Critical path
1. Verify original release evidence and exact-head test logs; identify specific M2 residual rather than assume new code required.
2. Review original legal pass and scissors fixtures against applicable law; implement only necessary original-scope corrections, no generalized law engine.
3. Review M4 representative feedback and replay with coach/referee; distinguish unknowns from assessed skills. Keep W01–W10 for expanded opportunity ranking, do not release unverified ranking.
4. Exact-head CI, technical review, export and rollback evidence; merge only approved fixes; verify both services and browser/mobile product acceptance.
## Scope freeze
No new defensive policies, expanded formations, solver integration or V3 comparison expansion. Existing V3 research remains on draft stack. Material change requires impact assessment and owner decision. No deletion or merging of experimental branches.

## Recovered release execution evidence
Source build run 48315201171 job 148342889303: import/compile, Training and Playbook smoke, Guided IQ regression (0 failures), Web export, manifest/package contracts and candidate upload all success; 15 comparison log records, unranked. Publication job 148344030099 success. Source rugby-contract run 48315201286 job 148342625099 success. Published head run 48315733296 job 148370084322 verified already-published package without rebuild; compile-export intentionally skipped. Final rugby-contract run 48315732781 job 148369814335 all steps success, including desktop/mobile browser-size tests, assessment integration, asset smoke and eligibility restrictions. Skipped compile job has no log; not a failure. Automated browser-size tests are not interactive production Godot acceptance.
Production manifest recovered from exact deployed commit:
```json
{
  "engine": "4.5.1.stable.official.f62fdbde1",
  "renderer": "gl_compatibility",
  "threads": false,
  "files": {
    "index.apple-touch-icon.png": {
      "bytes": 11929,
      "sha256": "3b26f608cccdebe8006a7309a1da219cafa5e29304055bed7b8eb8a3b6825938"
    },
    "index.audio.position.worklet.js": {
      "bytes": 2973,
      "sha256": "be33985bc7160d6bf9646f259cd86b259cd67b02ccb297ee5c44f8ac84327bc8"
    },
    "index.audio.worklet.js": {
      "bytes": 7298,
      "sha256": "5b476a9c9ce642c0ee4256436d1bc31d9c38f868aca0f9a8e2a57c18d2dec2a3"
    },
    "index.html": {
      "bytes": 12159,
      "sha256": "cf1c17f5cedd89459ec375b9b936ffeeb14950738bee1ada1b4f339108a79d04"
    },
    "index.icon.png": {
      "bytes": 5769,
      "sha256": "0f7988acc72fcb26c666c5cf10f3aebbfc0ac73ad2322c73ea832ea5f7f3cf8f"
    },
    "index.js": {
      "bytes": 305185,
      "sha256": "8a7c7d57f7da69bb71da9de302480b87e4c7ecb467ce643665b4a288683cd18f"
    },
    "index.pck": {
      "bytes": 42602012,
      "sha256": "d7ec387b9647a9fcc83ae631d945cafd2f9741cf1a46ff90f51f1813ff293a5d"
    },
    "index.png": {
      "bytes": 21443,
      "sha256": "3cb4495c0b98dfbe4b663cbf2b6836473572339beb66d902367893162a70be0e"
    },
    "index.wasm": {
      "bytes": 38034280,
      "sha256": "6498359ba889796a0d95a2f71113ac184badc0f2d84cf28f4103c7e399d2d547"
    }
  }
}

```
Next critical path: original-scope pass/scissors law evidence review, coaching acceptance and interactive production checks. Do not rebuild merely to repeat already verified historical evidence. No new scope or runtime changes.
