# Rugby R2 baseline and retest working notes

Readiness card `launch-development-rugby-r2-comparison-notes`.

The dependent #1533 comparison phone test and the #1539 saved source context phone test are complete based on Rashad's feedback. This slice uses the existing 10 m comparison and adds a working note for the selected pair. Verified admins can save a limitation or follow-up, reopen the pair, and see its previous notes. The server links the note to the current record IDs and records the admin and date. Correcting either result keeps the old note in history and excludes it when the new pair is selected.

A working note is preparatory evidence for the [qualified procedure review](RUGBY_R2_10M_PROCEDURE_REVIEW.md). The formal comparison decision remains pending.

## Phone acceptance

Rashad reported PASS on iPhone on December 3, 2026. He saved a later 10 m result, opened the comparison and saved a working note. The note disappeared when he selected another athlete and returned when he reopened the original athlete’s comparison. The screenshot shows the saved note. This records his observed workflow for #1541.

1. In Admin Home, open Development priorities and select an athlete with two current 10 m results on different dates.
2. Choose the earlier baseline and later result, open the comparison and save a real limitation or follow-up.
3. Confirm the saved note appears, then refresh and reopen the same pair to confirm readback.
4. Switch to a different pair or athlete and check that the previous note clears. Reopen the first pair and confirm the note returns.

Rollback uses a reviewed revert and redeploy of the existing frontend and backend. There is no migration. Existing notes remain in the athlete record and the previous runtime ignores the extra field.
