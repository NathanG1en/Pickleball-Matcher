-- Migration: sync system training drills with "The Big List of Pickleball Drills" (33 drills)
-- 8 existing drills are updated in place, 25 are added, 28 are deactivated.
-- Nothing is deleted, so logged results and training plan items are preserved.
-- Group-scoped drills are not touched.

insert into challenge_templates (
  id, scope, group_id, title, slug, description, instructions, skill_category,
  participant_format, tracking_format, score_unit, higher_is_better, default_target_goal, recommended_duration_minutes, is_active
) values
-- Sheet #1: Solo Paddle Hits
(
  'ch_solo_paddle_hits', 'system', null,
  'Solo Paddle Hits', 'solo-paddle-hits',
  'Build paddle familiarity by keeping the ball in the air on your own.',
  'Hit the ball straight up repeatedly while moving as little as possible. Record your longest unbroken streak.',
  'volleys', 'individual', 'highest_score', 'hits', true, 50, 5, true
),
-- Sheet #2: Easy Dinking
(
  'ch_easy_dinking', 'system', null,
  'Easy Dinking', 'easy-dinking',
  'Develop soft touch with relaxed dinks in one half of the court.',
  'Stand with your toes at the kitchen line, opposite your partner. Land every dink in the kitchen within your half of the court. Record the longest streak.',
  'dinking', 'partner', 'highest_score', 'dinks', true, 30, 10, true
),
-- Sheet #3: Cross-Court Dinking (updates existing drill)
(
  'ch_crosscourt_dink_streak', 'system', null,
  'Cross-Court Dinking', 'cross-court-dinking',
  'Learn dinking angles by rallying diagonally across the kitchen.',
  'Both players stand at the kitchen line, diagonal from each other, and dink cross-court. Spend time in both directions. Record the longest streak.',
  'dinking', 'partner', 'highest_score', 'dinks', true, 40, 10, true
),
-- Sheet #4: Soft Kitchen Volleys (updates existing drill)
(
  'ch_volley_rally_challenge', 'system', null,
  'Soft Kitchen Volleys', 'soft-kitchen-volleys',
  'Build hand speed and volley angles with a controlled volley rally.',
  'Stand opposite your partner in one half of the court and trade easy volleys. As you improve, speed up and aim a little lower. Record the longest streak.',
  'volleys', 'partner', 'highest_score', 'volleys', true, 50, 10, true
),
-- Sheet #5: Moving Volleys
(
  'ch_moving_volleys', 'system', null,
  'Moving Volleys', 'moving-volleys',
  'Combine footwork and volley placement while shuffling along the kitchen line.',
  'Start with both players at the middle of the kitchen line. Hit a volley, then each shuffle to your own right. Hit one shot each and shuffle again until you reach the edge, then come back past the middle to the other side. Count full back-and-forth trips.',
  'volleys', 'partner', 'highest_score', 'trips', true, 3, 10, true
),
-- Sheet #6: Moving Volleys Alternating
(
  'ch_moving_volleys_alternating', 'system', null,
  'Moving Volleys Alternating', 'moving-volleys-alternating',
  'Moving volleys with the target switching between forehand and backhand.',
  'Run the Moving Volleys drill, alternating each shot between your partner''s forehand and backhand. Both players should shuffle a similar distance after every two hits. Count full back-and-forth trips.',
  'volleys', 'partner', 'highest_score', 'trips', true, 3, 10, true
),
-- Sheet #7: Dinking to Inside Foot
(
  'ch_dink_inside_foot', 'system', null,
  'Dinking to Inside Foot', 'dinking-to-inside-foot',
  'Practice handling and placing awkward dinks at the inside foot.',
  'Stand slightly off center (right of center if right-handed, left if left-handed). Dink toward the middle at your partner''s inside foot so they take it as a backhand. Works best when both players share the same dominant hand. Record the longest streak of on-target dinks.',
  'dinking', 'partner', 'highest_score', 'dinks', true, 15, 10, true
),
-- Sheet #8: Roll and Reset
(
  'ch_roll_and_reset', 'system', null,
  'Roll and Reset', 'roll-and-reset',
  'Practice resetting rolled shots from the transition zone.',
  'One player starts at the kitchen line and the other in the transition zone. The net player rolls shots at the transition player, who resets them. Record the most consecutive successful resets.',
  'resets', 'partner', 'highest_score', 'resets', true, 10, 10, true
),
-- Sheet #9: 10-in-a-Row Transition Drives
(
  'ch_ten_row_transition_drives', 'system', null,
  '10-in-a-Row Transition Drives', '10-in-a-row-transition-drives',
  'Practice driving from every depth of the court.',
  'One player stands at the kitchen line and the other starts at the baseline. Hit 10 straight drives to the net player''s paddle, take one step forward and repeat until you reach the kitchen. After a miss, restart the count at your current position. Record total drives from completed sets of 10.',
  'third_shot', 'partner', 'highest_score', 'drives', true, 40, 15, true
),
-- Sheet #10: Drives & Blocks
(
  'ch_drives_and_blocks', 'system', null,
  'Drives & Blocks', 'drives-blocks',
  'Train drive offense from the baseline and drive defense at the net.',
  'One side starts at the baseline and the other at the kitchen line (2 or 4 players, one or two balls). Drive from many positions and on the move, favoring comfort over the perfect shot. Net players avoid soft blocks and add pace and depth. Log drives completed.',
  'volleys', 'partner', 'completion', 'drives', true, 30, 15, true
),
-- Sheet #11: Drive and Then Drop
(
  'ch_drive_then_drop', 'system', null,
  'Drive and Then Drop', 'drive-and-then-drop',
  'Mix drives and drops to work your way to the kitchen.',
  'One side starts at the baseline and the other at the kitchen line. The kitchen player starts the rally and the baseline player drives. If the block comes back short, follow with a drop and advance to the kitchen. Count successful transitions.',
  'third_shot', 'partner', 'highest_score', 'transitions', true, 7, 15, true
),
-- Sheet #12: Drive-Initiated Reset or Punish
(
  'ch_drive_reset_or_punish', 'system', null,
  'Drive-Initiated Reset or Punish', 'drive-initiated-reset-or-punish',
  'Practice choosing the right response when defending a drive.',
  'The kitchen player feeds short to draw the baseline player forward. The baseline player drives and keeps advancing. Against a low drive, reset into the kitchen at their feet. Against a high drive, hit low and hard to catch them in transition. Record points won.',
  'resets', 'partner', 'wins', 'points', true, 7, 15, true
),
-- Sheet #13: Drop Variety (updates existing drill)
(
  'ch_third_shot_drop_repetition', 'system', null,
  'Drop Variety', 'drop-variety',
  'Practice different drop spins, strokes and placements.',
  'One side starts at the baseline and the other at the kitchen line (2 or 4 players). Kitchen players keep up pressure with deep shots. Baseline players hit topspin and backspin drops from forehand and backhand, including a two-handed backhand if you like. Record drops landed in the kitchen out of 20.',
  'third_shot', 'partner', 'accuracy', 'drops', true, 75, 15, true
),
-- Sheet #14: Protect the Towel
(
  'ch_protect_the_towel', 'system', null,
  'Protect the Towel', 'protect-the-towel',
  'Dink aggressively at a target while defending your own.',
  'Play in half the court. Place a small towel just inside the kitchen line, midway across the half, on one or both sides. Move your opponent so you can dink onto their towel without them blocking it. Record towel hits as points.',
  'dinking', 'partner', 'wins', 'points', true, 7, 15, true
),
-- Sheet #15: Towel Drops
(
  'ch_towel_drops', 'system', null,
  'Towel Drops', 'towel-drops',
  'Improve drop consistency by aiming at a towel in the kitchen.',
  'Play in half the court with one player at the kitchen and one at the baseline. Place a small towel in the middle of the net player''s kitchen. The net player returns deep with no smashes. Score +1 for hitting the towel and -1 for hitting the net.',
  'third_shot', 'partner', 'highest_score', 'points', true, 5, 15, true
),
-- Sheet #16: Reflex Volleys (updates existing drill)
(
  'ch_hand_speed_battle', 'system', null,
  'Reflex Volleys', 'reflex-volleys',
  'Build hand speed with close-range volleys.',
  'In half the court, both players take a small step inside the kitchen. Volley slowly enough to reach 20 in a row but fast enough to be challenging. After reaching 20, go a little faster. Repeat on the other side. Record the longest streak.',
  'volleys', 'partner', 'highest_score', 'volleys', true, 20, 10, true
),
-- Sheet #17: Transition Warmup (updates existing drill)
(
  'ch_transition_zone_resets', 'system', null,
  'Transition Warmup', 'transition-warmup',
  'Practice resetting balls of varying speed from the transition zone.',
  'One player stands at the kitchen line and the other in transition. The net player varies speed and location while the transition player resets into the non-volley zone. Record successful resets out of 20.',
  'resets', 'partner', 'accuracy', 'resets', true, 70, 10, true
),
-- Sheet #18: Transition Trouble
(
  'ch_transition_trouble', 'system', null,
  'Transition Trouble', 'transition-trouble',
  'Learn to recover after popping the ball up in transition.',
  'One player stands at the kitchen line and the other in transition. The transition player deliberately hits too high so the net player can attack, then stays calm and low and resets or drops back into the point. Record successful recoveries out of 10.',
  'resets', 'partner', 'accuracy', 'recoveries', true, 60, 10, true
),
-- Sheet #19: Dink, Dink, Play
(
  'ch_dink_dink_play', 'system', null,
  'Dink, Dink, Play', 'dink-dink-play',
  'Simulate live dinking points.',
  'Both players start at the kitchen line in half the court. Each hits one easy dink, then the point is live. Record points won.',
  'dinking', 'partner', 'wins', 'points', true, 7, 15, true
),
-- Sheet #20: Cat & Mouse
(
  'ch_cat_and_mouse', 'system', null,
  'Cat & Mouse', 'cat-mouse',
  'Practice speed-ups and speed-up defense in assigned roles.',
  'Assign an attacker and a defender, both at the kitchen line in half the court. After one easy dink each, the attacker waits for a good ball and speeds it up. The defender stays alert and answers with a solid reset or counter. Record points won.',
  'volleys', 'partner', 'wins', 'points', true, 7, 15, true
),
-- Sheet #21: 7-11 (updates existing drill)
(
  'ch_dink_711_game', 'system', null,
  '7-11', '7-11',
  'A half-court game pitting transition offense against transition defense.',
  'One player starts at the kitchen line and the other at the baseline, in half the court. The first shot is cooperative, then play out the point using rally scoring. The baseline player plays to 7 and the kitchen player plays to 11. Record games won.',
  'strategy', 'partner', 'wins', 'games', true, 3, 20, true
),
-- Sheet #22: Two-Touch Volley
(
  'ch_two_touch_volley', 'system', null,
  'Two-Touch Volley', 'two-touch-volley',
  'Develop soft hands by absorbing the ball before sending it back.',
  'Both players stand at the kitchen line. Tap the first volley up to yourself, absorbing its pace, then send the second touch softly to your partner. You can also have only one player absorb, then switch. Record the longest streak.',
  'volleys', 'partner', 'highest_score', 'exchanges', true, 15, 10, true
),
-- Sheet #23: Dink, Dink, Reset
(
  'ch_dink_dink_reset', 'system', null,
  'Dink, Dink, Reset', 'dink-dink-reset',
  'Practice resetting a speed-up out of a dink rally.',
  'Both players start at the kitchen line in half the court. Hit two cooperative dinks, speed up the third shot and reset the fourth. Start with gentle speed-ups and increase difficulty. Record consecutive successful resets.',
  'resets', 'partner', 'highest_score', 'resets', true, 10, 10, true
),
-- Sheet #24: Mid-Court Blocks
(
  'ch_mid_court_blocks', 'system', null,
  'Mid-Court Blocks', 'mid-court-blocks',
  'Practice block resets just behind the kitchen line.',
  'One player stands at the kitchen line and the other a step or two behind the opposite line. The net player hits at medium pace while the partner block-volleys resets into the kitchen. Progress to harder, lower balls. Record successful blocks out of 20.',
  'resets', 'partner', 'accuracy', 'blocks', true, 70, 10, true
),
-- Sheet #25: Dink Type Focus
(
  'ch_dink_type_focus', 'system', null,
  'Dink Type Focus', 'dink-type-focus',
  'Dink with intention by controlling whether your partner volleys or lets it bounce.',
  'Both players start at the kitchen. One tries to volley every dink and the other plays every dink off the bounce. Place your shots so your partner can do their job. Record the longest streak that follows both roles.',
  'dinking', 'partner', 'highest_score', 'dinks', true, 20, 10, true
),
-- Sheet #26: Serve Placement (updates existing drill)
(
  'ch_serve_placement_challenge', 'system', null,
  'Serve Placement', 'serve-placement',
  'Control serve location while keeping serves deep.',
  'Use cones to mark the back 25% of the service area. Serve 10 to the left, 10 to the middle and 10 to the right, at or just behind the cones. Your partner then takes a turn, and you both repeat from the ad side. Record on-target serves out of 30 for one side.',
  'serving', 'partner', 'accuracy', 'serves', true, 67, 15, true
),
-- Sheet #27: Serve Shoot-Out
(
  'ch_serve_shootout', 'system', null,
  'Serve Shoot-Out', 'serve-shoot-out',
  'A head-to-head contest for called serve targets.',
  'Place cones in the back 25% of the service target area. Stand on opposite sides of the net, one on the even side and one on the odd side. Take turns calling a cone and serving to it. The player with more hits wins the game.',
  'serving', 'partner', 'wins', 'games', true, 1, 10, true
),
-- Sheet #28: Shuffle Dinking
(
  'ch_shuffle_dinking', 'system', null,
  'Shuffle Dinking', 'shuffle-dinking',
  'Improve footwork on dinks fed from side to side.',
  'A feeder alternates dinks to each side. Move your feet to every ball without crossing them. Record the longest streak.',
  'dinking', 'partner', 'highest_score', 'dinks', true, 20, 10, true
),
-- Sheet #29: Cross-Court Shuffle
(
  'ch_cross_court_shuffle', 'system', null,
  'Cross-Court Shuffle', 'cross-court-shuffle',
  'Practice footwork and team shifting during cross-court dinks.',
  'Mark a ready position near the center of the kitchen line. Move wide for each cross-court dink, then recover to the marker to cover middle speed-ups. Record the longest streak with a full recovery each time.',
  'dinking', 'partner', 'highest_score', 'dinks', true, 20, 10, true
),
-- Sheet #30: 4-2 Dinking
(
  'ch_four_two_dinking', 'system', null,
  '4-2 Dinking', '4-2-dinking',
  'Practice a set dinking pattern to the outside and inside foot.',
  'One player acts as coach and dinks neutrally. The other hits 4 dinks to the outside foot, then 2 to the inside foot. Swap roles after succeeding. With two players, use both cross-court and straight-ahead positions. Record consecutive completed patterns.',
  'dinking', 'partner', 'highest_score', 'patterns', true, 5, 15, true
),
-- Sheet #31: Reset Progression
(
  'ch_reset_progression', 'system', null,
  'Reset Progression', 'reset-progression',
  'Learn how much swing each reset distance needs.',
  'Hit resets from inside the non-volley zone, then from the kitchen line, then progressively farther back, noticing how arm movement changes. Log successful resets.',
  'resets', 'partner', 'completion', 'resets', true, 30, 15, true
),
-- Sheet #32: Reset Under Heavy Pressure (updates existing drill)
(
  'ch_reset_under_pressure', 'system', null,
  'Reset Under Heavy Pressure', 'reset-under-heavy-pressure',
  'Reset hard attacks of the kind that follow a high drop or drive.',
  'The attacker stands inside the non-volley zone and the defender in transition. The attacker hits hard at the defender''s feet. Reset as softly as possible with forward momentum, then stay in transition for the next hard ball. Record consecutive successful resets.',
  'resets', 'partner', 'highest_score', 'resets', true, 10, 15, true
),
-- Sheet #33: Third Shot Drop to Outside Backhand
(
  'ch_drop_outside_backhand', 'system', null,
  'Third Shot Drop to Outside Backhand', 'third-shot-drop-to-outside-backhand',
  'Rehearse the first three shots with a drop to the returner''s backhand.',
  'Serve to the side where the returner''s backhand faces the outside of the court. The returner hits back to the server''s backhand, and the server drops into the returner''s backhand. Record successful third-shot drops out of 10.',
  'third_shot', 'partner', 'accuracy', 'drops', true, 70, 15, true
)
on conflict (id) do update set
  title = excluded.title,
  slug = excluded.slug,
  description = excluded.description,
  instructions = excluded.instructions,
  skill_category = excluded.skill_category,
  participant_format = excluded.participant_format,
  tracking_format = excluded.tracking_format,
  score_unit = excluded.score_unit,
  higher_is_better = excluded.higher_is_better,
  default_target_goal = excluded.default_target_goal,
  recommended_duration_minutes = excluded.recommended_duration_minutes,
  is_active = excluded.is_active,
  updated_at = now();

-- Retire system drills that are not in the new library
update challenge_templates
set is_active = false, updated_at = now()
where scope = 'system'
  and id in (
    'ch_wall_streak_100',
    'ch_drop_accuracy_20',
    'ch_group_drop_1000',
    'ch_kitchen_shuttle_timed',
    'ch_speed_volley_battle',
    'ch_dink_target_practice',
    'ch_backhand_dink_challenge',
    'ch_dink_and_speed_up',
    'ch_dink_under_pressure',
    'ch_short_and_deep_dinks',
    'ch_drop_and_advance',
    'ch_third_shot_drop_placement',
    'ch_drop_vs_drive_decision',
    'ch_five_ball_transition_drill',
    'ch_return_drop_and_dink',
    'ch_reset_master',
    'ch_block_and_counter',
    'ch_defensive_footwork',
    'ch_body_bag_defense',
    'ch_attack_and_counter',
    'ch_alternating_volley_targets',
    'ch_deep_serve_challenge',
    'ch_deep_return_challenge',
    'ch_return_placement_challenge',
    'ch_seven_shot_patience',
    'ch_skinny_singles',
    'ch_attack_vs_defense',
    'ch_situational_doubles'
  );