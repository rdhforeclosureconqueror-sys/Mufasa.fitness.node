// Position jobs from docs/rugby/RUGBY_POSITION_JOB_ASSESSMENT_MAP.md.
const mileleRugbyPositionJobs = {
  1: {
    Attack: [
      {"job":"Set the loosehead side on own scrum","observe":"Maintains assigned connection and shape as the unit delivers usable ball.","assessment":"scrum_role"},
      {"job":"Lift when assigned on own throw","observe":"Moves on the call, supports the jumper and coordinates the return.","assessment":"lineout_role"},
      {"job":"Carry close to the breakdown","observe":"Offers a usable short option and presents the ball for the next phase.","assessment":"carry_continuity"},
      {"job":"Secure possession as first support","observe":"Recognises whether support is needed and makes the assigned legal contribution.","assessment":"breakdown_decision"},
      {"job":"Reload as a close carrier or support option","observe":"Gets into a usable position with timing and depth for the next phase.","assessment":"attack_decision"}
    ],
    Defence: [
      {"job":"Hold the loosehead side on opposition scrum","observe":"Stays connected to the unit as it contests or contains.","assessment":"scrum_role"},
      {"job":"Contest opposition lineout when assigned","observe":"Responds to the call and coordinates the assigned lift or support.","assessment":"lineout_role"},
      {"job":"Defend the short channel","observe":"Matches the inside defender and closes available space on the call.","assessment":"defence_connection"},
      {"job":"Tackle a close carrier","observe":"Tracks and completes the assigned tackle then recovers for the next phase.","assessment":"tackle_sequence"},
      {"job":"Protect or contest the next breakdown","observe":"Reads whether to contest or return to the defensive line.","assessment":"breakdown_decision"}
    ]
  },
  2: {
    Attack: [
      {"job":"Coordinate the throw on own lineout","observe":"Delivers to the called target with the unit’s timing.","assessment":"lineout_throw"},
      {"job":"Execute the hooker role on own scrum","observe":"Coordinates strike and connection so the team can use the ball.","assessment":"scrum_role"},
      {"job":"Link or carry in the tight channel","observe":"Makes the called option available and keeps the ball usable through contact.","assessment":"carry_continuity"},
      {"job":"Support the carrier at the breakdown","observe":"Arrives in time and chooses the required support action.","assessment":"breakdown_decision"},
      {"job":"Rejoin the next attacking phase","observe":"Communicates and offers useful depth as a carrier or link.","assessment":"attack_decision"}
    ],
    Defence: [
      {"job":"Execute the hooker role on opposition scrum","observe":"Keeps the assigned front-row connection as the unit contests.","assessment":"scrum_role"},
      {"job":"Help organise the opposition lineout response","observe":"Knows the call and coordinates the assigned support or ground role.","assessment":"lineout_role"},
      {"job":"Track and tackle in the close channel","observe":"Tracks through the finish and reloads.","assessment":"tackle_sequence"},
      {"job":"Fill the inside defensive space","observe":"Reconnects to adjacent defenders before the next release.","assessment":"defence_connection"},
      {"job":"Respond to an exposed ball at the breakdown","observe":"Recognises the opportunity and chooses contest or fold.","assessment":"breakdown_decision"}
    ]
  },
  3: {
    Attack: [
      {"job":"Set the tighthead side on own scrum","observe":"Holds the assigned connection and shape as the unit delivers ball.","assessment":"scrum_role"},
      {"job":"Lift or support on own throw","observe":"Times the assigned contribution and stays coordinated with the unit.","assessment":"lineout_role"},
      {"job":"Carry on a called short line","observe":"Arrives on time and leaves a usable ball after contact.","assessment":"carry_continuity"},
      {"job":"Secure the carrier’s ball","observe":"Reads whether to assist and fulfils the assigned support role.","assessment":"breakdown_decision"},
      {"job":"Offer another close attacking option","observe":"Reloads into a usable lane, with timing that keeps the attack connected.","assessment":"attack_decision"}
    ],
    Defence: [
      {"job":"Hold the tighthead side on opposition scrum","observe":"Fulfils the assigned side’s role while maintaining unit connection.","assessment":"scrum_role"},
      {"job":"Support the defensive lineout contest","observe":"Answers the call and coordinates the assigned jump/lift support.","assessment":"lineout_role"},
      {"job":"Defend the close channel by the previous phase","observe":"Closes space on the call and covers the assigned inside lane.","assessment":"defence_connection"},
      {"job":"Complete a tackle and reload","observe":"Controls the approach and finish then regains a useful defensive position.","assessment":"tackle_sequence"},
      {"job":"Choose breakdown contest or line recovery","observe":"Reads the opportunity and makes the team’s next defensive action.","assessment":"breakdown_decision"}
    ]
  },
  4: {
    Attack: [
      {"job":"Connect the scrum from the second row","observe":"Maintains the assigned connection as the pack delivers the ball.","assessment":"scrum_role"},
      {"job":"Execute the called own-throw lineout role","observe":"Hits the called timing and helps deliver secure possession.","assessment":"lineout_role"},
      {"job":"Carry through a tight seam","observe":"Runs the called line and keeps continuity through contact.","assessment":"carry_continuity"},
      {"job":"Support the maul after the catch","observe":"Joins in the assigned role and helps the unit maintain usable ball.","assessment":null},
      {"job":"Secure the next breakdown","observe":"Recognises when support is needed and arrives in the required role.","assessment":"breakdown_decision"}
    ],
    Defence: [
      {"job":"Connect the second row on opposition scrum","observe":"Keeps the assigned connection as the pack contests or contains.","assessment":"scrum_role"},
      {"job":"Contest the lineout on the call","observe":"Reads the call and coordinates the assigned jump or lift.","assessment":"lineout_role"},
      {"job":"Respond to an opposition maul","observe":"Identifies the assigned role and stays connected to the team response.","assessment":null},
      {"job":"Tackle a close forward runner","observe":"Closes space, completes the tackle and recovers to the next role.","assessment":"tackle_sequence"},
      {"job":"Rebuild the close defensive line","observe":"Folds promptly and reconnects with adjacent defenders.","assessment":"defence_connection"}
    ]
  },
  5: {
    Attack: [
      {"job":"Connect the scrum from the second row","observe":"Maintains the assigned connection through ball delivery.","assessment":"scrum_role"},
      {"job":"Execute the own-throw jump or lift assignment","observe":"Responds to the call and helps deliver controlled possession.","assessment":"lineout_role"},
      {"job":"Link from set piece into the next carry","observe":"Gets into the assigned lane and keeps the ball available.","assessment":"carry_continuity"},
      {"job":"Support the maul after the catch","observe":"Takes the assigned place and helps preserve usable ball.","assessment":null},
      {"job":"Provide breakdown support on the next phase","observe":"Chooses whether to secure the ball or stay available for the next attack.","assessment":"breakdown_decision"}
    ],
    Defence: [
      {"job":"Connect the second row on opposition scrum","observe":"Maintains unit connection through the contest.","assessment":"scrum_role"},
      {"job":"Cover or contest the called lineout space","observe":"Moves in sync with the designated defensive unit.","assessment":"lineout_role"},
      {"job":"Respond to an opposition maul","observe":"Recognises the assigned role and stays with the unit from setup into play.","assessment":null},
      {"job":"Stop the assigned close runner","observe":"Tracks, completes the tackle and returns to an available defensive position.","assessment":"tackle_sequence"},
      {"job":"Fold and fill the next space","observe":"Reads the next threat and restores connection to the line.","assessment":"defence_connection"}
    ]
  },
  6: {
    Attack: [
      {"job":"Bind and transition from own scrum","observe":"Completes the assigned scrum role and becomes available on exit.","assessment":"scrum_role"},
      {"job":"Run the assigned first-phase support line","observe":"Arrives with depth and pace to offer an option after the break.","assessment":"attack_decision"},
      {"job":"Carry or link in the assigned channel","observe":"Keeps the next phase available through contact.","assessment":"carry_continuity"},
      {"job":"Secure the ball at the breakdown","observe":"Arrives in time and recognises where possession needs support.","assessment":"breakdown_decision"},
      {"job":"Join the own-throw lineout in the called role","observe":"Hits the called timing and coordinates the assigned jump or lift.","assessment":"lineout_role"}
    ],
    Defence: [
      {"job":"Cover the assigned opposition scrum exit","observe":"Reads the exit and protects the correct lane without opening a gap.","assessment":"defence_connection"},
      {"job":"Tackle and reload","observe":"Tracks, completes the tackle and becomes available for the next play.","assessment":"tackle_sequence"},
      {"job":"Choose between contest and line","observe":"Recognises a realistic opportunity and makes the assigned decision.","assessment":"breakdown_decision"},
      {"job":"Shift across when play moves away","observe":"Maintains spacing and joins the next defensive picture in time.","assessment":"defence_connection"},
      {"job":"Contest or cover the opposition lineout","observe":"Handles the assigned jump or lift within the unit’s call.","assessment":"lineout_role"}
    ]
  },
  7: {
    Attack: [
      {"job":"Support a break through the open channel","observe":"Reads the carrier and provides a usable option as the picture changes.","assessment":"attack_decision"},
      {"job":"Secure quick ball on the next phase","observe":"Identifies the breakdown that needs help and contributes in time.","assessment":"breakdown_decision"},
      {"job":"Link as a close option or carry","observe":"Keeps continuity when the first option closes.","assessment":"carry_continuity"},
      {"job":"Execute the assigned role on own scrum","observe":"Maintains connection and transitions to the called next job.","assessment":"scrum_role"},
      {"job":"Take the assigned own-throw lineout role","observe":"Coordinates the jump or lift and is ready for the next phase.","assessment":"lineout_role"}
    ],
    Defence: [
      {"job":"Track and tackle the assigned runner","observe":"Reads the approach, completes the tackle and reloads.","assessment":"tackle_sequence"},
      {"job":"Read turnover opportunity versus reload","observe":"Distinguishes a viable contest from a need to rejoin the line.","assessment":"breakdown_decision"},
      {"job":"Cover the first opposition scrum threat","observe":"Connects with nearby defenders and accounts for the assigned threat.","assessment":"defence_connection"},
      {"job":"Fold to the next phase under repeat effort","observe":"Restores spacing and identifies the next runner.","assessment":"defence_connection"},
      {"job":"Contest or cover the opposition lineout","observe":"Makes the agreed jump or support response on the call.","assessment":"lineout_role"}
    ]
  },
  8: {
    Attack: [
      {"job":"Control the ball at the base of own scrum","observe":"Keeps the ball available and coordinates the chosen exit with 9.","assessment":"scrum_base_control"},
      {"job":"Choose carry or link on the first phase","observe":"Reads the defence and makes the option that keeps the move usable.","assessment":"attack_decision"},
      {"job":"Carry through contact","observe":"Runs the line and presents or moves the ball for the next phase.","assessment":"carry_continuity"},
      {"job":"Provide second-phase support","observe":"Arrives on time and chooses secure, receive or reload.","assessment":"breakdown_decision"},
      {"job":"Execute the assigned own-throw lineout job","observe":"Coordinates the assigned jump or lift and transition.","assessment":"lineout_role"}
    ],
    Defence: [
      {"job":"Connect the pack on opposition scrum","observe":"Maintains the assigned role through the contest.","assessment":"scrum_role"},
      {"job":"Read the opposition scrum exit","observe":"Identifies the first threat and fills the assigned coverage space.","assessment":"defence_connection"},
      {"job":"Stop a close runner and reload","observe":"Finishes the tackle and returns in time for the next threat.","assessment":"tackle_sequence"},
      {"job":"Contest or leave the breakdown","observe":"Reads availability and acts in line with the team’s priority.","assessment":"breakdown_decision"},
      {"job":"Cover the next defensive phase","observe":"Reconnects with the line and communicates the next assignment.","assessment":"defence_connection"}
    ]
  },
  9: {
    Attack: [
      {"job":"Deliver service both ways","observe":"Moves to the ball and delivers a usable pass to the called option.","assessment":"scrum_half_service"},
      {"job":"Set tempo at the breakdown","observe":"Gets into position and times delivery for the team’s next action.","assessment":"scrum_half_service"},
      {"job":"Coordinate own scrum exit with 8","observe":"Reads availability and receives or distributes on the agreed cue.","assessment":"scrum_half_service"},
      {"job":"Choose pass, carry or kick from the base","observe":"Scans the picture and acts while the option is available.","assessment":"attack_decision"},
      {"job":"Execute the assigned territorial or contestable kick","observe":"Chooses the appropriate kick and reaches the intended area for the chase.","assessment":"kick_role"}
    ],
    Defence: [
      {"job":"Cover the opposition scrum release","observe":"Takes the assigned inside or sweeping space and communicates the first threat.","assessment":"defence_connection"},
      {"job":"Organise close spacing around the breakdown","observe":"Calls missing coverage and stays connected on release.","assessment":"defence_connection"},
      {"job":"Sweep behind the line when assigned","observe":"Reads the break and adjusts position to cover the next threat.","assessment":"defence_connection"},
      {"job":"Tackle a runner in the assigned channel","observe":"Tracks, completes and reloads into the next available job.","assessment":"tackle_sequence"},
      {"job":"Read and cover an attacking kick when assigned","observe":"Adjusts to the kick, communicates coverage and makes a usable next action.","assessment":null}
    ]
  },
  10: {
    Attack: [
      {"job":"Scan and call the attacking option","observe":"Identifies the space while the team still has time to act.","assessment":"attack_decision"},
      {"job":"Fix a defender and distribute","observe":"Threatens enough space to commit a defender and delivers a usable pass.","assessment":"attack_decision"},
      {"job":"Carry when the line opens","observe":"Attacks the available lane and preserves the next option if contacted.","assessment":"carry_continuity"},
      {"job":"Use the territorial or contestable kick","observe":"Reads coverage and executes to a target the chase can use.","assessment":"kick_role"},
      {"job":"Reposition as the next playmaker","observe":"Offers depth and calls the next play after the ball moves.","assessment":"attack_decision"}
    ],
    Defence: [
      {"job":"Organise the inside-to-midfield connection","observe":"Communicates numbering and responds with the adjacent defenders.","assessment":"defence_connection"},
      {"job":"Read press, drift or hold","observe":"Moves from the agreed cue and keeps the inside connection.","assessment":"defence_connection"},
      {"job":"Track and finish a channel tackle","observe":"Controls the approach, completes the tackle and reloads.","assessment":"tackle_sequence"},
      {"job":"Reset with the defensive line","observe":"Recovers to the assigned position and identifies the next threat.","assessment":"defence_connection"},
      {"job":"Cover behind the line when assigned","observe":"Communicates the coverage handoff and reaches the threatened space in time.","assessment":null}
    ]
  },
  11: {
    Attack: [
      {"job":"Finish in the assigned wide channel","observe":"Reads space near touch and chooses a usable finishing line.","assessment":"attack_decision"},
      {"job":"Hold width then time the support run","observe":"Remains available and enters at useful pace and depth.","assessment":"attack_decision"},
      {"job":"Receive and keep continuity in the wide channel","observe":"Controls the ball and gives the next phase a usable option through contact.","assessment":"carry_continuity"},
      {"job":"Chase the team’s kick in the assigned lane","observe":"Starts on the team’s cue and stays connected to cover the receiver’s next option.","assessment":null},
      {"job":"Join counterattack from the assigned side","observe":"Scans support and chooses to run or move the ball as space opens.","assessment":"attack_decision"}
    ],
    Defence: [
      {"job":"Close or hold the edge on the team’s call","observe":"Reads the picture with the centre and keeps the edge connected.","assessment":"defence_connection"},
      {"job":"Track and tackle a wide runner","observe":"Uses the available space and support to finish and reload.","assessment":"tackle_sequence"},
      {"job":"Recover a kick behind","observe":"Recognises the kick, covers the landing area and makes a usable next action.","assessment":"aerial_backfield"},
      {"job":"Rejoin the line after a phase change","observe":"Regains the assigned legal position and identifies the next threat.","assessment":"defence_connection"},
      {"job":"Share backfield coverage with 15 and the other wing","observe":"Adjusts depth and communicates who takes the ball and who covers.","assessment":"aerial_backfield"}
    ]
  },
  12: {
    Attack: [
      {"job":"Offer a direct carry threat","observe":"Receives on a useful line and keeps continuity if contact follows.","assessment":"carry_continuity"},
      {"job":"Link 10 to the wider attack","observe":"Fixes or bypasses the right defender and delivers usable ball to the next player.","assessment":"attack_decision"},
      {"job":"Act as second playmaker when assigned","observe":"Scans and makes the call in time for support to adjust.","assessment":"attack_decision"},
      {"job":"Use a kick when the picture and role call for it","observe":"Recognises the opportunity and gives the chase a usable target.","assessment":"kick_role"},
      {"job":"Support continuity after the first carry","observe":"Reads whether to secure the ball or remain available as a receiver.","assessment":"breakdown_decision"}
    ],
    Defence: [
      {"job":"Connect the midfield line with 10 and 13","observe":"Matches spacing and communicates the assigned runner.","assessment":"defence_connection"},
      {"job":"Read a direct runner versus a pass behind","observe":"Adjusts to the cue without abandoning the assigned inside threat.","assessment":"reactive_tracking"},
      {"job":"Tackle the assigned midfield carrier","observe":"Tracks, completes and transitions to the next job.","assessment":"tackle_sequence"},
      {"job":"Recover shape after contact or an offload","observe":"Reads the new ball location and covers the assigned next threat.","assessment":"defence_connection"},
      {"job":"Choose contest or reload","observe":"Distinguishes a viable contest from the need to fill space.","assessment":"breakdown_decision"}
    ]
  },
  13: {
    Attack: [
      {"job":"Connect midfield to the wing","observe":"Scans the edge and gives the wing a usable pass or support line.","assessment":"attack_decision"},
      {"job":"Threaten the outside gap","observe":"Times a carry or pass to use the space the defender gives.","assessment":"attack_decision"},
      {"job":"Stay connected when the first option closes","observe":"Retains a usable next option after contact.","assessment":"carry_continuity"},
      {"job":"Support the wide break","observe":"Repositions in time and gives the carrier a clear continuation option.","assessment":"attack_decision"},
      {"job":"Respond at a wide breakdown","observe":"Reads whether to secure the ball or preserve width.","assessment":"breakdown_decision"}
    ],
    Defence: [
      {"job":"Coordinate the edge with the wing","observe":"Communicates numbers and stays connected while closing or drifting.","assessment":"defence_connection"},
      {"job":"Track a late change of direction","observe":"Reads the shift and gets into the assigned lane without opening another.","assessment":"reactive_tracking"},
      {"job":"Tackle the assigned edge carrier","observe":"Controls the approach and finishes before recovering to the next job.","assessment":"tackle_sequence"},
      {"job":"Recover shape after contact or an offload","observe":"Reads the new threat and preserves the edge while reconnecting.","assessment":"defence_connection"},
      {"job":"Fill the edge after the next phase","observe":"Adjusts spacing and communicates the new assignment before release.","assessment":"defence_connection"}
    ]
  },
  14: {
    Attack: [
      {"job":"Finish in the assigned wide channel","observe":"Reads space near touch and chooses a usable finishing line.","assessment":"attack_decision"},
      {"job":"Hold width then time the support run","observe":"Remains available and enters at useful pace and depth.","assessment":"attack_decision"},
      {"job":"Receive and keep continuity in the wide channel","observe":"Controls the ball and gives the next phase a usable option through contact.","assessment":"carry_continuity"},
      {"job":"Chase the team’s kick in the assigned lane","observe":"Starts on the team’s cue and stays connected to cover the receiver’s next option.","assessment":null},
      {"job":"Join counterattack from the assigned side","observe":"Scans support and chooses to run or move the ball as space opens.","assessment":"attack_decision"}
    ],
    Defence: [
      {"job":"Close or hold the edge on the team’s call","observe":"Reads the picture with the centre and keeps the edge connected.","assessment":"defence_connection"},
      {"job":"Track and tackle a wide runner","observe":"Uses the available space and support to finish and reload.","assessment":"tackle_sequence"},
      {"job":"Recover a kick behind","observe":"Recognises the kick, covers the landing area and makes a usable next action.","assessment":"aerial_backfield"},
      {"job":"Rejoin the line after a phase change","observe":"Regains the assigned legal position and identifies the next threat.","assessment":"defence_connection"},
      {"job":"Share backfield coverage with 15 and the other wing","observe":"Adjusts depth and communicates who takes the ball and who covers.","assessment":"aerial_backfield"}
    ]
  },
  15: {
    Attack: [
      {"job":"Choose the first counterattack action","observe":"Reads the chasing line and chooses an available run, pass or kick option.","assessment":"attack_decision"},
      {"job":"Join the line as an extra attacker","observe":"Arrives at usable depth and timing without crowding the wing.","assessment":"attack_decision"},
      {"job":"Keep continuity on the return","observe":"Keeps the ball available for support if the first lane closes.","assessment":"carry_continuity"},
      {"job":"Execute the backfield exit kick","observe":"Reads field position and produces a usable clearance in the called direction.","assessment":"kick_role"},
      {"job":"Connect wide support after a break","observe":"Identifies the open lane and gives the carrier an option at pace.","assessment":"attack_decision"}
    ],
    Defence: [
      {"job":"Organise backfield spacing and coverage","observe":"Communicates who covers deep and who handles the next kick.","assessment":"aerial_backfield"},
      {"job":"Recover the kick and secure possession","observe":"Reads flight, gets into position and makes a usable first action after collection.","assessment":"aerial_backfield"},
      {"job":"Track a line break from depth","observe":"Reads carrier and support and protects the most dangerous route.","assessment":"reactive_tracking"},
      {"job":"Complete the last-line tackle","observe":"Tracks, completes the finish and recovers as play continues.","assessment":"tackle_sequence"},
      {"job":"Rebalance coverage after the ball moves across","observe":"Moves on the team cue and restores connection between the backfield and edge.","assessment":"defence_connection"}
    ]
  }
};

if (typeof window !== "undefined") window.RugbyPositionJobs = mileleRugbyPositionJobs;
if (typeof module !== "undefined" && module.exports) module.exports = mileleRugbyPositionJobs;
