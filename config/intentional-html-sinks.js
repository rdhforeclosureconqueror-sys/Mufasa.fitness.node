"use strict";
// Temporary, reviewed template-rendering sinks. Every entry requires escaping of interpolated untrusted values.
module.exports = Object.freeze({
  "public/challenges.js": "Challenge library templates escape every definition-derived string with safe(); structural URLs use encodeURIComponent().",
  "public/challenge-page.js": "Challenge detail and mission templates escape every definition and progress string with safe(); structural identifiers are server-generated and URL components are encoded.",
  "public/kettlebell-workout-runtime.js": "Active workout templates escape every canonical workout, education, progress, and error string with safe(); URLs are fixed application routes or encoded identifiers.",
  "public/gamification.js": "Member progression templates encode every projection-derived string with esc(); numeric and state values are validated server projections.",
  "public/generated-workout-runtime.js": "Member workout templates use the local esc() encoder for all persisted display values.",
  "public/retention-journey-wizard.js": "Journey review templates encode persisted answers with esc().",
  "public/nutrition-runtime.js": "Nutrition templates encode provider/member strings with escapeHtml(); structural templates are constants.",
  "public/workout-runtime.js": "Challenge table template is reviewed and member strings must remain encoded.",
  "public/retention-flow.js": "Legacy retention structural templates use esc() for interpolated member data.",
  "public/dashboard.js": "Dashboard structural templates require follow-up consolidation; error formatter escapes text.",
  "public/profile-runtime.js": "Profile summary uses escaped fixed status output only.",
  "public/member-home-runtime.js": "Member home template uses local esc() for API strings.",
  "public/exercise-library.js": "Exercise cards encode catalog data; error output is rendered as text.",
  "public/app-hydration-runtime.js": "Only clears an existing container.",
  "public/coach-runtime.js": "Only clears a select before createElement option rendering."
  ,"public/notifications.js": "Constant structural shell only; all notification fields are rendered with textContent and action URLs are allow-listed."
  ,"public/leaderboards.js": "Constant structural shell and table header only; every ranking field is rendered with textContent."
  ,"public/workout.html": "Compatibility bootstrap writes a constant local script tag only; no untrusted interpolation."
  ,"public/greatness.js": "Greatness templates render server-controlled activity enums, identifiers, numeric metrics, and fixed application copy; route geometry is drawn to canvas."
  ,"public/map-diagnostics.js": "Temporary diagnostics templates escape every browser, URL, error, and event value; structural markup is fixed."
  ,"public/admin-trail-routes.js": "Admin route templates encode every persisted value before rendering; structural markup is fixed."
  ,"public/yoga.js": "Yoga session templates encode every catalog string with esc(); structural empty, error, and completion templates are fixed."
  ,"public/yoga-workout-runtime.js": "Yoga target SVG is derived from numeric canonical BodyFrame coordinates; completion markup uses only the already rendered canonical session name via text outside the structural template."
  ,"public/pocketpt-youth-program.js": "Youth program templates encode all server and participant strings with esc(); numeric values are canonical projections and inline actions are fixed same-origin reloads."
  ,"public/admin-members.js": "CRM summary templates encode every API-derived string with esc(); action identifiers are URL-encoded."
  ,"public/admin-client.js": "Client profile and message templates encode every API-derived value with esc(); structural routes use encoded identifiers."
  ,"public/inbox.js": "Member message templates encode every body and timestamp with esc(); conversation identifiers originate server-side."
  ,"public/global-nav.js": "Navigation templates use only fixed local definitions, document.title text, and the backend-authenticated user's display fields; destinations are fixed same-origin routes."
  ,"public/guided-experience.js": "Tour structure and tour identifiers are fixed internal definitions; user-facing step text is assigned with textContent."
  ,"public/admin-launch-readiness.js": "Administrative board templates encode every durable/API-derived display string with esc(); status values and identifiers are server-validated enums/slugs."
  ,"public/rugby-attack-intelligence.js": "Reviewed fixed literal teaching shell; no interpolation in the HTML assignment. Static-shell regression test rejects new or interpolated sinks."
  ,"public/rugby-iq-quiz.js": "Reviewed fixed literal teaching shell; no interpolation in the HTML assignment. Static-shell regression test rejects new or interpolated sinks."
  ,"public/rugby-tactical-board.js": "Reviewed fixed literal teaching shell; no interpolation in the HTML assignment. Static-shell regression test rejects new or interpolated sinks."
  ,"public/rugby-three-v-two.js": "Reviewed fixed literal teaching shell; no interpolation in the HTML assignment. Static-shell regression test rejects new or interpolated sinks."
  ,"public/rugby-watch-first.js": "Reviewed fixed literal teaching shell; no interpolation in the HTML assignment. Static-shell regression test rejects new or interpolated sinks."
  ,"public/community-entrance.js": "Two fixed literal shells for appearance controls and local avatar-setup link; neither interpolates data. Exact reviewed source is guarded by SEC-12D regression tests; re-review changes."
  ,"public/eight-limbs-adinkra.js": "Fixed local curriculum and computed numeric week/day; fetched lesson/story strings pass escapeHtml; fixed local links and start shell. Exact reviewed source is guarded by SEC-12D regression tests; re-review changes."
  ,"public/mindfulness-snapshot-v1.js": "Fixed local curriculum and symbol label arguments, computed numeric week/day, escaped fetched lesson/story text, fixed local image and navigation. Exact reviewed source is guarded by SEC-12D regression tests; re-review changes."
  ,"public/mirror-debug-center.js": "Fixed header and acceptance controls; diagnostics and error strings escaped, status class and controls selected from literals, count numeric. Exact reviewed source is guarded by SEC-12D regression tests; re-review changes."
  ,"public/mirror-motion-live-acceptance-controls.js": "Fixed literal controls; status, notes and diagnostic text assigned outside the HTML shell. Exact reviewed source is guarded by SEC-12D regression tests; re-review changes."
  ,"public/push-up-challenge-page.js": "Three fixed internal competition and verification shells; no data interpolation in assignments. Exact reviewed source is guarded by SEC-12D regression tests; re-review changes."
  ,"public/sound-assessment.js": "Question and result templates escape fetched content; selection classes and numeric option index are derived locally; structural sections and actions fixed. Exact reviewed source is guarded by SEC-12D regression tests; re-review changes."
});
