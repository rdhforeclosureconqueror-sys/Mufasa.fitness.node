# MI-14E private production laboratory

MI-14E builds on the [master handoff](MASTER-DEVELOPER-HANDOFF.md). The private lab accepts the existing Movement Lego Recorder JSON. It runs the same standard push-up analysis locally. The test remains separate from competition and publishing.

## Release controls

- Keep `ENABLE_MOVEMENT_INTELLIGENCE=false` until checks pass and the owner account ID is verified. To enable, set it to `true` and configure `MOVEMENT_INTELLIGENCE_OWNER_USER_ID` to the exact application account ID. The existing Motion Lab must also be enabled. No role, email, or administrator fallback grants MI access.
- The owner signs in normally and opens Motion Lab from Admin Home. A valid Motion Lab browser session for the configured account is required for the MI page, private assets, and diagnostic API. Other admins retain their ordinary Motion Lab access. Anonymous and nonowner requests to the private routes receive 404.
- Deploy the backend and normal frontend from the reviewed main commit. Verify the deployed commit, health, ordinary member login and workout entry, and anonymous MI denial. Confirm a separate administrator gets no MI link and cannot retrieve or write diagnostics. Confirm the owner can open the private lab from a fresh session. Repeat after disable and verify ordinary Motion Lab remains available.
- The quickest rollback is setting `ENABLE_MOVEMENT_INTELLIGENCE=false` and restarting the backend. Then verify denial. For a code rollback, revert the reviewed merge on a rollback branch and deploy it through the normal release process. Confirm the current main SHA immediately before merging. History lives under the private backend data directory and stays in place during a code rollback. Use deletion before reverting if immediate removal is required.

## Diagnostics and DevBot handoff

Every analysis attempt creates a unique server-issued session ID while the owner's lab session is valid and history has capacity. Each entry stores the server build and commit, client processing time, relative frame quality and interruptions, camera and model metadata, candidate and sequence fingerprint, phase evidence, biomechanics ranges, rejection codes, and a structured owner feedback choice. Animation state stays unavailable during MI-14E. Reports are client observations intended for debugging. Physical verification is a separate owner action.

A fixed server-side field list excludes raw video, landmarks, source clock, recording IDs and labels, free text, credentials, browser session tokens, and member identifiers. A report is not publicly addressable. Select a session and use **Export diagnostic for DevBot** to download a sanitized JSON file. Share that file in the authorized developer conversation; the owner controls disclosure and no shared credential is needed. The ordinary report export remains local. GitHub Actions checks the owner and denial flows with disposable accounts and synthetic evidence.

Retain at most 60 reports for 14 days. The owner can delete individual reports and their feedback. Expired reports are filtered and deleted on history access, at production startup and during hourly production cleanup. A full history prompts deletion before a new entry can be saved. Local analysis and export remain available if saving a diagnostic fails.

## Physical test

1. Sign in to the owner account. Open **Workout → Create Exercise Template Draft → Movement Lego Recorder**. Select **Ground Support**, enter a label, set **Capture view** to **Side**, and select **5 seconds**. Connect the camera and keep the near shoulder, elbow, wrist, hip and ankle in frame.
2. Record one complete push-up. Hold the top briefly, descend, pause briefly at the bottom, rise and hold the completed top. Export recorder JSON and close the workout tab. Verify the camera indicator turns off.
3. From **Admin Home → Motion Lab → Open private Movement Intelligence**, select the JSON and analyze. Check one contiguous ordered phase path, approximate 3–5 s duration, observed side, geometry, quality, elbow angles, body alignment, and a sequence fingerprint.
4. Save feedback against the session and export the sanitized diagnostic if developer review is needed. Test a tracking interruption and a fresh take. Use [the report contract](movement-analysis-report.v1.md) for the detailed evidence checklist.

Prerecorded ingestion follows this live-camera path and requires its own acceptance. Automatic recognition and reconstruction remain gated by the master roadmap.
