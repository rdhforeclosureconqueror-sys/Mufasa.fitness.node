# Rugby R2 10 m procedure and baseline/retest review

**Review requested:** Determine whether a versioned local 10 m procedure is suitable for descriptive baseline/retest comparison and specify the evidence needed for a comparison decision. Reviewer and decision are pending.

## Evidence for the reviewer

The live `sprint_10m` version 1 captures a 10 m result in seconds and optional assessor-declared procedure fields. The comparison displays two current records for the same athlete on different dates. Matching declarations require review. Known material differences can make records non-comparable. Missing historical details remain unknown. See the [comparison behavior and acceptance](RUGBY_R2_SPRINT_COMPARISON_ACCEPTANCE.md).

| Source | Review question |
| --- | --- |
| ACR-059 | Which short sprint split concepts apply specifically to the 10 m result? |
| ACR-716 | How should acceleration evidence stay distinct from maximum speed evidence? |
| ACR-737 | Which timing setup and measurement quality details are necessary for repeatability? |
| `archive:M1-05` | Which statements apply to the local assessment? Resolve against the qualified archive record because the thread record uses the same bare ID for a different meaning. |

The [source audit](master-intelligence-v1/R2_SPRINT_PROTOCOL_SOURCE_AUDIT.md) locates each exact record. Green, Blake and Caulfield studied a battery that included 10 m and 30 m speed measures in academy and club groups. The abstract supplies study context. Compare the full methods with the actual local setup before relying on that study for a method decision. [PubMed abstract](https://pubmed.ncbi.nlm.nih.gov/21116198/)

## Procedure decision

Ask the reviewer to specify the allowed timing equipment and configuration, start stance and offset, trigger and finish event, distance measurement, warm-up, familiarization, recovery, valid trial and repeat rules, and how to report multiple trials. Identify which surface, footwear, weather and readiness differences block comparison and which only need a note. Identify the intended athlete population, known limitations and the evidence required to interpret a change beyond measurement variation.

Record reviewer name, role and relevant qualifications, date, exact local procedure version, exact source passages and versions, decision (accept for stated use, revise or insufficient evidence), scope and rationale. Leave unresolved fields open.

## Baseline/retest decision record

Apply the reviewed procedure to two current records for one athlete. Record the exact baseline and later result IDs and revisions, dates, metric/unit, actual procedure and session conditions. List mismatches and unknowns. The reviewer selects comparable for the stated purpose, not comparable, or further evidence required, with a reason and any follow-up measurement. A correction to either result or a material source/procedure change requires re-review against the new evidence, with the earlier decision retained as history. Store athlete-specific information through the authorized review workflow when available. Keep the repository copy blank of athlete identifiers and results.

**Owner phone feedback.** On December 3, 2026, Rashad reported that all phone checks in the #1539 saved-priority handoff and the separate #1533 comparison handoff passed. This is attributed owner feedback for those handoffs. Formal readiness verification and qualified method review remain pending. The comparison handoff tested the live read-only flow. Persisting a reviewer decision is a separate R2 requirement.
