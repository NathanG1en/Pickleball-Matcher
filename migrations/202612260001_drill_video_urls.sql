-- Migration: Add video_url column to challenge_templates and populate drill demo videos
-- Source: "The Big List of Pickleball Drills" (gid=2069128008)

alter table challenge_templates
  add column if not exists video_url text;

update challenge_templates as c
set
  video_url = v.video_url,
  updated_at = now()
from (values
  -- Sheet #3: Cross-Court Dinking (Starts at 1:10)
  ('ch_crosscourt_dink_streak', 'https://youtu.be/ZpESv_bhoyE?t=70'),
  -- Sheet #7: Dinking to Inside Foot (Starts at 0:00)
  ('ch_dink_inside_foot', 'https://www.youtube.com/watch?v=gbaeXdXUqXc&t=0'),
  -- Sheet #8: Roll and Reset (Starts at 5:40)
  ('ch_roll_and_reset', 'https://youtu.be/eQ9FKwiFGhQ?t=339'),
  -- Sheet #9: 10-in-a-Row Transition Drives (Starts at 2:44)
  ('ch_ten_row_transition_drives', 'https://youtu.be/y4BPwk7N-50?t=164'),
  -- Sheet #14: Protect the Towel (Starts at 0:35)
  ('ch_protect_the_towel', 'https://youtu.be/y4BPwk7N-50?t=35'),
  -- Sheet #15: Towel Drops (Starts at 3:50)
  ('ch_towel_drops', 'https://youtu.be/y4BPwk7N-50?t=230'),
  -- Sheet #16: Reflex Volleys (Starts at 5:06)
  ('ch_hand_speed_battle', 'https://youtu.be/y4BPwk7N-50?t=305'),
  -- Sheet #17: Transition Warmup (Starts at 4:10)
  ('ch_transition_zone_resets', 'https://youtu.be/ZpESv_bhoyE?t=249'),
  -- Sheet #18: Transition Trouble (Starts at 5:20)
  ('ch_transition_trouble', 'https://youtu.be/ZpESv_bhoyE?t=319'),
  -- Sheet #19: Dink, Dink, Play (Starts at 1:37)
  ('ch_dink_dink_play', 'https://youtu.be/dMTFnE-u1y8?t=97'),
  -- Sheet #21: 7-11 (Starts at 4:05)
  ('ch_dink_711_game', 'https://youtu.be/dMTFnE-u1y8?t=245'),
  -- Sheet #22: Two-Touch Volley (Starts at 0:35)
  ('ch_two_touch_volley', 'https://youtu.be/KeA4ffpFWh8?t=36'),
  -- Sheet #23: Dink, Dink, Reset (Starts at 3:11)
  ('ch_dink_dink_reset', 'https://youtu.be/KeA4ffpFWh8?t=191'),
  -- Sheet #24: Mid-Court Blocks (Starts at 4:30)
  ('ch_mid_court_blocks', 'https://youtu.be/KeA4ffpFWh8?t=268'),
  -- Sheet #25: Dink Type Focus (Starts at 1:30)
  ('ch_dink_type_focus', 'https://youtu.be/umpiVjbSsN4?t=91'),
  -- Sheet #26: Serve Placement (Starts at 0:23)
  ('ch_serve_placement_challenge', 'https://youtu.be/HS379qDFeBg?t=23'),
  -- Sheet #27: Serve Shoot-Out (Starts at 1:15)
  ('ch_serve_shootout', 'https://youtu.be/v05SxT0l0RU?t=75'),
  -- Sheet #28: Shuffle Dinking (Starts at 0:09)
  ('ch_shuffle_dinking', 'https://youtu.be/VKR6XWj2DLs?t=9'),
  -- Sheet #29: Cross-Court Shuffle (Starts at 5:54)
  ('ch_cross_court_shuffle', 'https://youtu.be/VKR6XWj2DLs?t=354'),
  -- Sheet #30: 4-2 Dinking (Starts at 7:00)
  ('ch_four_two_dinking', 'https://youtu.be/wG8_QQ0ChpQ?t=419'),
  -- Sheet #31: Reset Progression (Starts at 0:55)
  ('ch_reset_progression', 'https://youtu.be/iBQ3PV_Q9bM?t=55')
) as v(id, video_url)
where c.id = v.id;
