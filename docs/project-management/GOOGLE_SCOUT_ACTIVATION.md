# Google Scout setup

Scout supports read-only GA4 channel reports, website Search Console queries and Search Console TikTok platform queries. Each request saves a timestamped assignment receipt and up to 100 rows for seven date labels ending UTC yesterday. Google interprets dates in the property timezone. Search Console uses Pacific time and returns top rows only. Empty reports do not establish zero activity. Reports do not authorize publishing or spending.

## Setup

1. In a Google Cloud project, enable the Google Analytics Data API and Search Console API.
2. Create a dedicated service account. Grant its email Viewer access to the GA4 property and the minimum Search Console permission that permits performance reporting. Check each property separately.
3. Find the numeric GA4 property ID. Confirm the website has a working Analytics tag separately.
4. Use the exact Search Console website and platform identifiers returned by `sites.list`. The platform property must be accessible to the service account. If it cannot be shared, user OAuth requires a separate integration.
5. Store the service-account JSON as a backend secret file. Keep credentials out of source control and browser code. Configure the following variables on the backend.

| Variable | Value |
| --- | --- |
| `ENABLE_MARKETING_PREPARATION_INTAKE` | `true` |
| `ENABLE_MARKETING_SCOUT_PREPARATION` | `true` |
| `ENABLE_MARKETING_GOOGLE_SCOUT` | `true` to enable |
| `GOOGLE_SCOUT_CREDENTIALS_FILE` | Absolute secret-file path |
| `GOOGLE_GA4_PROPERTY_ID` | Numeric property ID |
| `GOOGLE_SEARCH_CONSOLE_SITE_URL` | Exact website property identifier |
| `GOOGLE_SEARCH_CONSOLE_TIKTOK_SITE_URL` | Exact platform property identifier |

6. Open Command Center, select an assignment in Missions and check Google setup. Select a source, approve the read and retrieve evidence. Reopen saved evidence after refresh. A configured status alone does not verify Google access.

## Operations

Requests are limited to five per minute per route limiter, with a 100-row report cap, a 1 MiB response cap and provider timeouts. Reports are stored on the backend persistent volume. The evidence store permits 256 reports or 4 MiB and fails closed on corruption or contention. Retain evidence when disabling the feature. For a stale lock, stop the writer and confirm no writer remains before removing only the lock. Revoke the dedicated key in Google to remove access. Restart the backend after key rotation.

Disable `ENABLE_MARKETING_GOOGLE_SCOUT` to turn off the integration. A reviewed revert can remove the code while preserving saved evidence. The integration does not enable paid research, public web search or automatic Analyst advancement.
