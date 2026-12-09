# Rugby IQ — Window of Opportunity Engine

## Owner direction
Teach recognition, creation, expansion and exploitation of the greatest accessible opportunity. Assess tactical intelligence rather than physical superiority. Coaching must combine the question, selected answer and observed execution, with positive, caring and firm delivery.

## Scenario contract
Each question has a stable ID/version, match context, initial positions, defensive policy, legal action set, physical baseline and candidate attacking combinations. Record selected support position, running line, draw, finish and timing at execution. Preserve question context separately from player selections; do not infer intent beyond answers. Free play uses the same engine without a question ID.

## Comparison protocol
Run viable alternatives against identical initial conditions, defender policy, player capabilities, simulation timestep and random seed where applicable. Defenders react to each alternative; do not freeze their trajectories. Compare straight, unders, overs, hold width, scissors and available finish/timing choices. Enumerate compatible choices only. Report the best observed candidate among tested alternatives, ties and uncertainty, not a universal optimal play. Do not rank illegal or unverified-law candidates as definitively legal. Do not use try outcome alone.

## Opportunity evidence
Sample reachable space, time until defender interception, receiver arrival, pass feasibility, support depth and defensive recovery. Track window onset, peak, duration, accessibility and closure; distinguish geometric clearance from reachable opportunity. Use fixed field coordinates for comparison and label any moving reference points. Continuity is unmeasured until multiphase support exists. Establish metric definitions and thresholds with coach/referee review before scoring. No invented numeric weights or probabilities.

## Teaching cases
- Outward drift: credible outside threat with outside support crossing behind on scissors may open inside space; check inside cover, depth, timing and obstruction.
- Single defender: draw toward a credible channel, compare opposite support access, early pass and carry; defender may hold or recover.
- Blitz: compare early release and other feasible options; no guaranteed success.
- Hold: compare carry and pass without presuming a gap.

## Acceptance gates
W01 question/answer/execution linkage; W02 deterministic matched baseline; W03 compatible candidate enumeration; W04 sampled window evidence and missing-data handling; W05 legal feasibility with versioned law references; W06 comparative ranking with ties and tested-set limits; W07 coaching cites observed evidence and recommends a replay; W08 mirrored and counterexample tests; W09 no physical advantage confound in controlled comparison; W10 independent coach/referee review. Preserve existing simulator and guided regression gates.

## Delivery sequence
First validate current coaching code; then instrument question and execution context, build offline comparison harness, validate opportunity metrics, integrate report and replay. No runtime scoring or expert validation is established by this document. Loop and multiphase continuity remain deferred.
