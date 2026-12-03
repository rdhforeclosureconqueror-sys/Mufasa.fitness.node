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

## Additional primary source for the procedure review

Green, Blake and Caulfield’s separate 2009 conference paper, [Field testing to predict performance in rugby union players](https://ojs.ub.uni-konstanz.de/cpa/article/view/3242), gives a full method description for its cohort of 26 All-Ireland League players ages 18 to 23. In the Methods section, see “10/30 Meter Linear Speed” and “Data analysis and Statistical Testing.” The authors used a standing start with a 0.7 m start offset and electronic gates at the start, 10 m and 30 m. They used three trials separated by three minutes and analyzed the mean of three trials. Their 10 m measurement is a split in a longer run. Rugby HQ stores individual trial results in seconds.

For the reviewer, compare the actual local device, trigger, start setup, distance, run-through and trial reporting against that source before deciding which elements apply. The conference paper provides a documented electronic-gate example for a specific cohort. Local stopwatch equivalence, between-session measurement error and a threshold for individual change still require evidence. The separate 2011 paper’s full methods remain unverified, so retain its abstract as context.

## Procedure decision

Ask the reviewer to specify the allowed timing equipment and configuration, start stance and offset, trigger and finish event, distance measurement, warm-up, familiarization, recovery, valid trial and repeat rules, and how to report multiple trials. Identify which surface, footwear, weather and readiness differences block comparison and which only need a note. Identify the intended athlete population, known limitations and the evidence required to interpret a change beyond measurement variation.

Record reviewer name, role and relevant qualifications, date, exact local procedure version, exact source passages and versions, decision (accept for stated use, revise or insufficient evidence), scope and rationale. Leave unresolved fields open.

## Reviewer worksheet

Use one worksheet per timing setup. The current capture supports a hand stopwatch or electronic gates. Select the one actually used locally and identify the setup before reviewing its suitability.

| Decision area | Already captured | Reviewer input required |
| --- | --- | --- |
| Timing and start | Timing method, start procedure and equipment | Actual device and configuration, measured distance, start position and offset, trigger and finish event |
| Repeatability | Warm-up, recovery, trial rule and individual trial number | Required warm-up and familiarization, recovery, valid trial criteria, rerun rules and how multiple trials are reported |
| Conditions | Surface, footwear, conditions, declared readiness and separate pain response | Which differences prevent comparison and how to handle incomplete context |
| Interpretation | Raw seconds and dates for the two current results | Intended athletes and use, evidence for repeatability, and the limits of interpreting changes |

**Current evidence disposition.** The pair seen in the phone check displayed both results and flagged missing procedure information on both. Keep that pair in **further evidence required** for the worksheet until the timing and setup can be substantiated. This is a pre-review evidence finding. Record any recovered details with their provenance. If the details are unavailable, start a new baseline when the reviewed setup is available, then use it for a later retest.

Fill in the following to return the procedure decision:

- Reviewer, relevant qualification and date
- Local procedure name/version, timing setup and completed decisions from the table
- Exact sources reviewed and their relevance to this setup and athlete population
- Decision (**Accept for stated use**, **Revise**, or **Insufficient evidence**) and rationale
- Applicable use, limits and any follow-up evidence required

The reviewer decision is pending. Once returned, use it to define the fields and permissions for the formal decision in Rugby HQ. Keep athlete-specific evidence in the authorized workspace.

## Baseline/retest decision record

Apply the reviewed procedure to two current records for one athlete. Record the exact baseline and later result IDs and revisions, dates, metric/unit, actual procedure and session conditions. List mismatches and unknowns. The reviewer selects comparable for the stated purpose, not comparable, or further evidence required, with a reason and any follow-up measurement. A correction to either result or a material source/procedure change requires re-review against the new evidence, with the earlier decision retained as history. Store athlete-specific information through the authorized review workflow when available. Keep the repository copy blank of athlete identifiers and results.

**Owner phone feedback.** On December 3, 2026, Rashad reported that all phone checks in the #1539 saved-priority handoff and the separate #1533 comparison handoff passed. This is attributed owner feedback for those handoffs. Formal readiness verification and qualified method review remain pending. The comparison handoff tested the live read-only flow. Persisting a reviewer decision is a separate R2 requirement.
