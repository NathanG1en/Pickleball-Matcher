-- Migration: Add skill_levels array column to challenge_templates and tag the 33 active drills

alter table challenge_templates
  add column if not exists skill_levels text[] not null default array['beginner', 'intermediate', 'advanced']::text[];

alter table challenge_templates
  drop constraint if exists challenge_templates_skill_levels_check;

alter table challenge_templates
  add constraint challenge_templates_skill_levels_check check (
    cardinality(skill_levels) > 0
    and skill_levels <@ array['beginner', 'intermediate', 'advanced']::text[]
  );

create index if not exists challenge_templates_skill_levels_idx
  on challenge_templates using gin (skill_levels);

-- Apply skill level tags from "The Big List of Pickleball Drills" (33 drills)
update challenge_templates as c
set
  skill_levels = v.skill_levels,
  updated_at = now()
from (values
  -- Sheet #1: Solo Paddle Hits (Beg)
  ('ch_solo_paddle_hits', array['beginner']::text[]),
  -- Sheet #2: Easy Dinking (Beg)
  ('ch_easy_dinking', array['beginner']::text[]),
  -- Sheet #3: Cross-Court Dinking (Mid, Adv)
  ('ch_crosscourt_dink_streak', array['intermediate', 'advanced']::text[]),
  -- Sheet #4: Soft Kitchen Volleys (Beg)
  ('ch_volley_rally_challenge', array['beginner']::text[]),
  -- Sheet #5: Moving Volleys (Mid)
  ('ch_moving_volleys', array['intermediate']::text[]),
  -- Sheet #6: Moving Volleys Alternating (Adv)
  ('ch_moving_volleys_alternating', array['advanced']::text[]),
  -- Sheet #7: Dinking to Inside Foot (Adv)
  ('ch_dink_inside_foot', array['advanced']::text[]),
  -- Sheet #8: Roll and Reset (Mid, Adv)
  ('ch_roll_and_reset', array['intermediate', 'advanced']::text[]),
  -- Sheet #9: 10-in-a-Row Transition Drives (Mid, Adv)
  ('ch_ten_row_transition_drives', array['intermediate', 'advanced']::text[]),
  -- Sheet #10: Drives & Blocks (Beg, Mid, Adv)
  ('ch_drives_and_blocks', array['beginner', 'intermediate', 'advanced']::text[]),
  -- Sheet #11: Drive and Then Drop (Mid, Adv)
  ('ch_drive_then_drop', array['intermediate', 'advanced']::text[]),
  -- Sheet #12: Drive-Initiated Reset or Punish (Mid, Adv)
  ('ch_drive_reset_or_punish', array['intermediate', 'advanced']::text[]),
  -- Sheet #13: Drop Variety (Mid, Adv)
  ('ch_third_shot_drop_repetition', array['intermediate', 'advanced']::text[]),
  -- Sheet #14: Protect the Towel (Beg, Mid)
  ('ch_protect_the_towel', array['beginner', 'intermediate']::text[]),
  -- Sheet #15: Towel Drops (Mid, Adv)
  ('ch_towel_drops', array['intermediate', 'advanced']::text[]),
  -- Sheet #16: Reflex Volleys (Mid, Adv)
  ('ch_hand_speed_battle', array['intermediate', 'advanced']::text[]),
  -- Sheet #17: Transition Warmup (Mid, Adv)
  ('ch_transition_zone_resets', array['intermediate', 'advanced']::text[]),
  -- Sheet #18: Transition Trouble (Mid, Adv)
  ('ch_transition_trouble', array['intermediate', 'advanced']::text[]),
  -- Sheet #19: Dink, Dink, Play (Beg, Mid, Adv)
  ('ch_dink_dink_play', array['beginner', 'intermediate', 'advanced']::text[]),
  -- Sheet #20: Cat & Mouse (Mid, Adv)
  ('ch_cat_and_mouse', array['intermediate', 'advanced']::text[]),
  -- Sheet #21: 7-11 (Mid, Adv)
  ('ch_dink_711_game', array['intermediate', 'advanced']::text[]),
  -- Sheet #22: Two-Touch Volley (Beg, Mid)
  ('ch_two_touch_volley', array['beginner', 'intermediate']::text[]),
  -- Sheet #23: Dink, Dink, Reset (Mid, Adv)
  ('ch_dink_dink_reset', array['intermediate', 'advanced']::text[]),
  -- Sheet #24: Mid-Court Blocks (Beg, Mid, Adv)
  ('ch_mid_court_blocks', array['beginner', 'intermediate', 'advanced']::text[]),
  -- Sheet #25: Dink Type Focus (Beg, Mid)
  ('ch_dink_type_focus', array['beginner', 'intermediate']::text[]),
  -- Sheet #26: Serve Placement (Beg, Mid, Adv)
  ('ch_serve_placement_challenge', array['beginner', 'intermediate', 'advanced']::text[]),
  -- Sheet #27: Serve Shoot-Out (Beg, Mid, Adv)
  ('ch_serve_shootout', array['beginner', 'intermediate', 'advanced']::text[]),
  -- Sheet #28: Shuffle Dinking (Beg, Mid)
  ('ch_shuffle_dinking', array['beginner', 'intermediate']::text[]),
  -- Sheet #29: Cross-Court Shuffle (Beg, Mid, Adv)
  ('ch_cross_court_shuffle', array['beginner', 'intermediate', 'advanced']::text[]),
  -- Sheet #30: 4-2 Dinking (Mid, Adv)
  ('ch_four_two_dinking', array['intermediate', 'advanced']::text[]),
  -- Sheet #31: Reset Progression (Beg, Mid, Adv)
  ('ch_reset_progression', array['beginner', 'intermediate', 'advanced']::text[]),
  -- Sheet #32: Reset Under Heavy Pressure (Mid, Adv)
  ('ch_reset_under_pressure', array['intermediate', 'advanced']::text[]),
  -- Sheet #33: Third Shot Drop to Outside Backhand (Mid, Adv)
  ('ch_drop_outside_backhand', array['intermediate', 'advanced']::text[])
) as v(id, skill_levels)
where c.id = v.id;
