# TikTok product — Sprint 01 discovery and review readiness

## Scope
Public, multi-customer publishing software. This is an evidence inventory and implementation plan. No TikTok approval or production publishing is certified by this document.

## Repository findings
| Capability | Evidence | Status for this product |
|---|---|---|
| TikTok OAuth and PKCE | src/business-os/scout/tiktok-social-contract.js | Reuse patterns; current authority is TikTok Business organic social MCP |
| Encrypted credential storage | src/business-os/scout/tiktok-social-credential-vault.js | Owner-scoped vault; evaluate tenant isolation and compatibility before reuse |
| Research client | src/business-os/scout/tiktok-social-research-client.js | Read-only allowlist; no publishing authority |
| Owner connection UI | public/command-center-tiktok.js | Admin command center, not customer onboarding |
| Connection orchestration | src/business-os/organization/tiktok-connection.js | Organization-bound read-only research |
| Billing | reports/phase41-live-stripe-embedded-subscription-checkout.md | Existing checkout evidence; customer SaaS entitlements unverified |

Do not treat Business MCP credentials as Content Posting API credentials. Do not extend Scout's read-only authority to publishing.

## Review requirements
TikTok Content Posting requires a registered app, approved scopes, user authorization and an audit for public Direct Post. Internal-only upload utilities are excluded. The product must serve independent customers. TikTok controls approval.

- https://developers.tiktok.com/docs/en/app-review-guidelines
- https://developers.tiktok.com/docs/en/content-sharing-guidelines
- https://developers.tiktok.com/docs/en/content-posting-api-overview
- https://developers.tiktok.com/docs/en/getting-started-create-an-app

Public website must describe the working service, with visible active privacy and terms links. Provide a valid redirect URI, scoped permission explanations and end-to-end sandbox demonstration video. First-time review requires sandbox demonstration. Keep client secrets server-side.

## Next increments
1. Public product page and actual data-handling policies, support and deletion workflow.
2. Customer workspace authorization and isolation tests; billing entitlements.
3. Separate Content Posting integration with sandbox OAuth, token refresh and revocation.
4. Preview, editable caption, current creator info, manual privacy choice, interaction controls, disclosure and explicit consent.
5. Publish and track status; test errors, rate limits and duplicate prevention.
6. Scheduling only after confirming supported consent and platform requirements; analytics scopes separately.
7. Security and deployment verification, reviewer instructions and demo recording.
8. Submit through developer portal; record feedback and approval before public publishing.

## Sprint 01 acceptance
- [x] Identify existing TikTok connection and its authority boundary from source.
- [x] Identify reusable security components and distinguish product gaps.
- [x] Record official review requirements and ordered implementation backlog.
- [ ] Verify existing deployment and tests in the target environment.
- [ ] Validate public product pages and customer isolation in subsequent sprints.

## Planning
Source inspection is not runtime verification. Estimate remaining effort after sandbox configuration and the first customer connection pass. External approval time is unknown. No public posting, customer charge or external submission is authorized by this inventory.
