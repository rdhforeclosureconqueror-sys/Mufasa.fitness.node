# Rugby HQ position jobs and field assessments

Start with the job the athlete is assigned in the team’s system. Observe it in a game-like situation, then use the smallest supporting test that helps explain what happened. Choose practice for the observed issue and repeat the field task to see if the change carries over.

This is the planning crosswalk for the current development-priority work. It uses the [position guides](../../public/rugby-learning.html), [position profiles](../../data/rugby/full-xv-assessments/position-profiles.v1.json), [assessment catalog](../../data/rugby/full-xv-assessments/assessment-candidates.v1.json) and [current capture implementation](../../src/rugby/assessmentCapture.js). The 10 m and 20 m sprints and left/right 505s are built-in captures. The rugby-skill and movement guides below describe framework candidates. Check local registration and procedure before using a candidate for structured capture. Proposed variations in this map are coach-review scenarios and carry no approved scores or benchmarks.

## First field scenarios

| Position job | Cue and expected response | What the coach observes | Existing evidence to reuse |
| --- | --- | --- | --- |
| Wing 11/14 closes the edge, then recovers after a teammate tackles | Start in assigned edge spacing. Present a live passing threat, then a teammate tackle or a simulated phase change. Use the team’s agreed recovery line and next assignment. | Was the edge closed without breaking connection? Did the wing see the phase change, turn, regain the correct position and reconnect before the next play? Keep recovery time separate from position and decision. | [Defensive alignment and communication](../../public/rugby-assessment-guides/defence_connection.html) for spacing and reload. 10 m sprint and 505 for first steps and a planned turn, respectively. |
| Wing 11/14 closes space, then turns to cover a kick behind | Use the same approach for carry, pass and kick cues so the wing has to read the picture. Start kick trials uncontested. Mark the assigned coverage area and give the wing a teammate to communicate with. | Record first response, turn direction, pursuit angle, ball arrival or collection, communication and next action. Compare left and right where the assignment calls for both. | [Aerial skill and backfield decisions](../../public/rugby-assessment-guides/aerial_backfield.html) for positioning and the next decision. 20 m sprint and 505 for pursuit speed and planned turning. Add the close-to-turn cue to the field scenario. |
| Centre 12/13 or wing 11/14 reads the picture and uses space | Set a 2v1 or 3v2. Vary the defender holding, drifting or closing. Include a kick only when the team gives the player that option and the setup allows a chase. | Record what the player spotted, whether the choice fit the picture, then execution and the outcome separately. On a kick, observe the chaser’s response and the connection with support. | [Attack and support decisions](../../public/rugby-assessment-guides/attack_decision.html). Use [Role-specific kicking](../../public/rugby-assessment-guides/kick_role.html) for a player with that assigned job, including a 13 when appropriate. |
| Edge or midfield defender brakes and redirects as play shifts | Start on a forward track. Let a ball carrier or pass cue shift play right or left. On selected trials, introduce a second change after the first response. | Watch the first decision, false steps, braking, reacceleration and whether the defender closes the right lane while staying connected. | [Attacker-led tracking/evasion](../../public/rugby-assessment-guides/reactive_tracking.html) for the unpredictable cue. [Sprint-to-stop observation](../../public/rugby-assessment-guides/braking_control.html) and left/right 505 help explore movement after the read. |
| Tackler finishes, gets up and realigns or responds to a second threat | Use the existing tackle-and-reload scenario. Give a second cue that calls either for reconnecting to the line or covering another runner. Walk through the follow-up without contact first. Any contact follows the existing supervised progression. | Observe release, get-up, scan and next assignment after the first effort. On second-threat trials record appropriate action, timing and execution separately. | [Tackle in space and reload](../../public/rugby-assessment-guides/tackle_sequence.html) and [Defensive alignment and communication](../../public/rugby-assessment-guides/defence_connection.html). The second decision is a proposed variation of the current candidate. |

A cone can mark the space to defend. A person or ball supplies the cue. A predetermined cone route can rehearse braking and reacceleration. The field retest presents an unpredictable cue and checks whether the player reads it and moves into the right space.

## Starter map across the XV

These are examples to confirm against the coach’s actual assignments. Each position can share scenarios with teammates and have different evidence within the same scenario.

| Position | Example job to observe | Existing framework assessment to start from |
| --- | --- | --- |
| 1 loosehead prop and 3 tighthead prop | Execute the assigned side’s scrum role, then reconnect to the next phase | Role-specific scrum competence and defensive alignment and communication |
| 2 hooker | Deliver the throw to the called target and coordinate with the lineout unit | Hooker throwing accuracy and assigned lineout jump/lift role |
| 4 and 5 locks | Coordinate the called jump or lift and transition into the next job | Assigned lineout jump/lift role |
| 6 and 7 flankers | Read the next breakdown or reload assignment after the first defensive effort | Ruck arrival and decision, tackle in space and reload |
| 8 number eight | Control at the scrum base and choose the team’s next option | Number 8 base control and attack and support decisions |
| 9 scrum-half | Get to the ball and give useful service in the team’s tempo | Scrum-half service and tempo |
| 10 fly-half | Read defensive spacing and select the pass, carry or kick | Attack and support decisions and role-specific kicking |
| 11 and 14 wings | Close the edge, recover to position, or turn to cover a kick behind | Defensive alignment and communication and aerial skill and backfield decisions |
| 12 inside centre | Fix a defender and choose to carry or distribute | Attack and support decisions and carry and ball continuity |
| 13 outside centre | Connect with the wing and choose when to close, drift or hold | Defensive alignment and communication and attacker-led tracking/evasion |
| 15 fullback | Position for the kick, coordinate cover and decide the next action | Aerial skill and backfield decisions and role-specific kicking |

## How a coach would use it

A wing is late turning for a kick behind. Start with the field scenario and see whether the lag starts at the read, at the turn, or after the turn. If the wing reads the kick early but struggles to brake and push off in one direction, a planned 505 on that side or a sprint-to-stop observation may help refine the working priority. If the turn is clean and the first response is late, vary carry, pass and kick looks and practise the decision. A gym exercise can support a physical priority when the evidence points there.

Record the athlete’s role, starting geometry, cue choices, side, pressure, surface, and what happened. Keep the decision, movement and outcome separate in the notes. Retest with the same setup and a comparable mix of cues. Check whether the athlete got to the right place in time and could perform the next job. A better 505 or higher squat result is supporting evidence. Field transfer is evaluated in the field task.

## First product increment

On the existing position guides, show the job and cue beside the related assessment, with a short explanation of what the result can tell the coach. Start with wings and centres and the shared tackle reload. Reuse existing assessment guide links and the current athlete capture and review flow. Keep a distinction between candidate guidance, observations from a specific trial and evidence of repeatable field performance.

The first implementation passes when a coach can find the wing’s close-and-recover and kick-cover jobs, get to the right supporting guide, and identify what to observe on the field. Verify both wings, centre links and the shared reload example on mobile. Scope and review any new structured field-capture protocol separately. Resistance preview and its owner acceptance are tracked in the [R3 handoff](RUGBY_R3_RESISTANCE_REVIEW.md).
