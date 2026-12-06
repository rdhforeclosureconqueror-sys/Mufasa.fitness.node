'use strict';

const saqDrills = {
  ladder: { id: 'ladder_in_in_out_out', name: 'In-in, out-out ladder' },
  lateral: { id: 'ladder_lateral_two_in', name: 'Lateral two-in ladder' },
  cones: { id: 'cone_brake_cut_exit', name: 'Cone brake, cut and exit' },
  sprint: { id: 'field_sprint_mechanics', name: 'Cone-marked acceleration' }
};
const saqWarmupStart = 'Start with 60–90 seconds of easy walking or marching.';
const saqCalfRaises = 'Do 8 slow calf raises. Use support for balance if needed.';
const saqDynamicMobility = [
  saqWarmupStart,
  'Do 5 ankle rocks per side. Keep your heel down and move the knee forward within a comfortable range.',
  'Do 4 reverse lunges per side. Add a small upper-body twist toward the front leg, return to center, then come back to standing.',
  saqCalfRaises
];
const saqEasyMobility = [
  saqWarmupStart,
  'Do 5 ankle rocks per side and 4 shallow reverse lunges per side. Add a small twist if comfortable.',
  saqCalfRaises
];
const saqWarriorFlow = [
  saqWarmupStart,
  'Step into Warrior I with a comfortable stance. Bend the front knee slightly and straighten it again as you breathe. Keep the back heel down if comfortable, or shorten your stance.',
  'Step back to center and reposition your feet for Warrior II. Open your arms, soften the front knee, then straighten and return to standing.',
  'Repeat on the other side. Flow through the sequence twice per side and finish with 8 slow calf raises.'
];
const saqWarmupBridge = 'Walk through the first ladder pattern and the first cone route before building pace. Keep both at a walk on easy days.';

function saqWarmup(effort) {
  const dynamic = effort === 'Easy' ? saqEasyMobility : saqDynamicMobility;
  return {
    dynamic: effort === 'Practice'
      ? [...dynamic, 'If small two-foot pogo hops are already familiar and comfortable, add 5–8 light hops. If you skip the hops, finish with a brisk march.']
      : dynamic,
    warrior: saqWarriorFlow,
    bridge: saqWarmupBridge
  };
}

const saqBalance = {
  hold: { name: 'Single-leg stand', cue: 'Stand on one leg with a soft knee and eyes up for up to 10 seconds, then switch. Use a light toe tap for support if needed. For a check-in, note how many times you touch down on each side.' },
  reach: { name: 'Single-leg reach', cue: 'Stand on one leg and lightly tap the other foot forward, sideways and back. Reset in the middle and repeat on the other side. Shorten the reach if you lose balance.' },
  squat: { name: 'Shallow single-leg squat', cue: 'On one leg, sit back a little and return to standing. Try 2 or 3 controlled reps per side. Use a kickstand toe touch if needed.' },
  step: { name: 'Lateral step and stick', cue: 'Step sideways onto one foot and settle before stepping back. Repeat in both directions with a short step and a quiet landing.' },
  hop: { name: 'Single-leg hop to balance', cue: 'If ready for hops, make a small forward hop, land on the same foot and pause until steady. Reset before the next hop and try both sides. Use a forward step and stick if needed.' },
  bound: { name: 'Lateral bound to balance', cue: 'If small hops are controlled, make a short sideways bound onto the other foot and hold until steady. Reset before switching sides. Use a lateral step and stick if needed.' },
  lunge: { name: 'Reverse lunge to balance', cue: 'Step into a shallow reverse lunge, then return to a brief single-leg stand before switching sides. Tap the free foot down for support if needed.' },
  switch: { name: 'Split-lunge switch', cue: 'Start with a step-back lunge on each side. If your coach has already checked your jump-land control, try a small switch jump and land softly in a split lunge. Pause and reset before switching again.' }
};
const saqBalanceByDay = [
  'hold', 'reach', 'step', 'lunge', 'squat', 'reach', 'hold',
  'step', 'hop', 'squat', 'reach', 'bound', 'lunge', 'hold',
  'step', 'switch', 'hop', 'reach', 'bound', 'hold', 'hold'
].map(key => saqBalance[key]);

const saqCheck = {
  warmup: saqWarmup('Check-in'),
  balance: saqBalance.hold,
  ladder: { ...saqDrills.ladder, cue: 'Use the same six rungs. Take two passes at a repeatable pace and record clean rungs and missed contacts.' },
  cone: { ...saqDrills.cones, cue: 'Use a 5 m approach and two 45-degree exits marked 3 m past the turn. Take two controlled attempts each way. Record clean exits per side and time only if the same timing method is available.' }
};
function saqDay(day, focus, effort, ladder, ladderCue, cone, coneCue) {
  return { day, focus, effort, warmup: saqWarmup(effort), balance: saqBalanceByDay[day - 1],
    ladder: { ...saqDrills[ladder], cue: ladderCue }, cone: { ...saqDrills[cone], cue: coneCue } };
}
const saqWeeks = [
  [
    { day: 1, focus: 'Set your baseline', effort: 'Check-in', ...saqCheck },
    saqDay(2, 'Find an even rhythm', 'Technique', 'ladder', 'Walk the pattern first. Keep the same rhythm through all six rungs.',
      'cones', 'Walk into the turn, stop in balance, then walk out into the marked lane. Alternate sides.'),
    saqDay(3, 'Move sideways under control', 'Technique', 'lateral', 'Take two steps per rung. Turn around and lead with the other foot on the return.',
      'cones', 'Use a shallow cut on each side. Slow down before the cone and finish in the marked lane.'),
    saqDay(4, 'Own the first steps', 'Practice', 'ladder', 'Finish the last rung in balance and walk back to reset.',
      'sprint', 'Mark a short straight lane with two cones. From a standing start, rehearse three smooth accelerating steps.'),
    saqDay(5, 'Brake before you plant', 'Practice', 'lateral', 'Keep both contacts inside each rung. Use the same pace in both directions.',
      'cones', 'Approach at an easy jog. Slow before the cone, plant under control and exit without an extra shuffle.'),
    saqDay(6, 'Rehearse both sides', 'Technique', 'ladder', 'Lead with the opposite foot on the next pass.',
      'cones', 'Walk a left cut and a right cut. Pause after the plant to check where your foot landed.'),
    saqDay(7, 'Easy reset', 'Easy', 'ladder', 'Walk one clean pass or rehearse the pattern without equipment.',
      'cones', 'Walk the course on both sides. Rehearse the brake point and exit without timing.'),
  ],
  [
    saqDay(8, 'Exit without a pause', 'Technique', 'lateral', 'Step out of the last rung into a balanced stance. Alternate the lead side.',
      'cones', 'Use the Day 1 layout. Rehearse a controlled plant and a smooth first step out.'),
    saqDay(9, 'First three steps', 'Practice', 'ladder', 'Keep the steps tidy as you pick up the rhythm slightly.',
      'sprint', 'Put one cone at the start and one at the end of a short straight lane. Build speed over the first three steps and give yourself space to slow.'),
    saqDay(10, 'Change the angle', 'Practice', 'lateral', 'Go each way at the same pace and check which lead foot is less consistent.',
      'cones', 'Rehearse a shallow cut, then a wider cut at the same controlled entry pace. Alternate sides.'),
    saqDay(11, 'Clean up the weaker side', 'Easy', 'ladder', 'Walk a pass leading with the foot that misses rungs most often.',
      'cones', 'Walk the less controlled turn. Rehearse braking, planting and exiting in order.'),
    saqDay(12, 'Link two planned cuts', 'Practice', 'ladder', 'Keep one steady rhythm through the ladder without rushing the last rungs.',
      'cones', 'Lay out a short zigzag. Use enough space to brake before each cone and accelerate only once you control the exit.'),
    saqDay(13, 'Accelerate out of the cut', 'Technique', 'lateral', 'Finish the last square with both feet under control.',
      'cones', 'Use the familiar 45-degree course. Build speed gradually over the first few exit steps.'),
    saqDay(14, 'Easy reset', 'Easy', 'lateral', 'Walk one relaxed pass in each direction.',
      'cones', 'Walk the Day 1 course. Leave the stopwatch off and note the cleaner side.'),
  ],
  [
    saqDay(15, 'Rebuild the course', 'Technique', 'ladder', 'Use the same six-rung setup as Day 1 and rehearse clean contacts.',
      'cones', 'Set the Day 1 approach and exit markers. Practice one controlled run each way without scoring.'),
    saqDay(16, 'Reaccelerate after slowing', 'Practice', 'lateral', 'Alternate lead sides and hold the same rhythm as speed increases slightly.',
      'cones', 'Use a known exit. Brake before the plant, then take three smooth steps out of the cut.'),
    saqDay(17, 'Read a late cue', 'Practice', 'ladder', 'Keep your eyes up as soon as the pattern feels controlled.',
      'cones', 'Mark two exits and have a partner call a side before the brake point. Score correct choice and clean exit separately. Solo option: choose your exit before each attempt.'),
    saqDay(18, 'Keep the movement easy', 'Easy', 'lateral', 'Walk each direction and give both feet equal practice.',
      'cones', 'Walk both exit routes. Pause at the plant and check balance before stepping out.'),
    saqDay(19, 'Make the first step match the cue', 'Practice', 'ladder', 'Begin slowly and lead with the opposite foot on the next pass.',
      'cones', 'Use the two exits again. Ask a partner for an unpredictable cue with time to brake. Solo option: alternate preset sides and compare exit control.'),
    saqDay(20, 'Rehearse the retest', 'Easy', 'ladder', 'Walk one six-rung pass and check that the setup matches Day 1.',
      'cones', 'Walk both sides of the Day 1 layout. Confirm distances and the timing method if you used one.'),
    { day: 21, focus: 'Repeat your baseline', effort: 'Check-in', ...saqCheck },
  ]
];

function warmupSteps(doc, cues) {
  const list = doc.createElement('ol');
  for (const cue of cues) {
    const step = doc.createElement('li');
    step.textContent = cue;
    list.append(step);
  }
  return list;
}

function renderWarmup(doc, warmup) {
  const section = doc.createElement('div');
  section.className = 'session-warmup';
  const heading = doc.createElement('h3');
  heading.textContent = 'Warm-up';
  const label = doc.createElement('p');
  label.textContent = 'Choose the dynamic warm-up below or open the Warrior flow.';
  const yoga = doc.createElement('details');
  yoga.className = 'warrior-option';
  const summary = doc.createElement('summary');
  summary.textContent = 'Warrior flow option';
  yoga.append(summary, warmupSteps(doc, warmup.warrior));
  const bridge = doc.createElement('p');
  bridge.textContent = warmup.bridge;
  section.append(heading, label, warmupSteps(doc, warmup.dynamic), yoga, bridge);
  return section;
}

function renderSaqWeeks(doc, weeks = saqWeeks) {
  for (const [index, week] of weeks.entries()) {
    const list = doc.getElementById(`saq-week-${index + 1}`);
    for (const session of week) {
      const panel = doc.createElement('details');
      panel.className = 'session';
      panel.id = `saq-day-${session.day}`;
      panel.open = session.day === 1;
      const title = doc.createElement('summary');
      title.textContent = `Day ${session.day} · ${session.focus}`;
      const effort = doc.createElement('p');
      effort.className = 'effort';
      effort.textContent = session.effort;
      panel.append(title, effort, renderWarmup(doc, session.warmup));

      const drills = doc.createElement('dl');
      for (const [label, drill] of [['Ladder', session.ladder], ['Balance', session.balance], ['Cones', session.cone]]) {
        const name = doc.createElement('dt');
        name.textContent = `${label} · ${drill.name}`;
        const cue = doc.createElement('dd');
        cue.textContent = drill.cue;
        drills.append(name, cue);
      }
      panel.append(drills);
      list.append(panel);
    }
  }
}

if (typeof module !== 'undefined' && module.exports) module.exports = { saqWeeks, renderSaqWeeks };
if (typeof document !== 'undefined') renderSaqWeeks(document);
