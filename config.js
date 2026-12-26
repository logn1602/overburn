// PROTOTYPE - NOT FOR PRODUCTION
// Question: Does one tank for flying and shooting make every second a choice, and is that fun for a whole round?
// Date: 2026-12-25
// Every tuning value lives here, each with value, min, max and step. The game reads them live
// through tune.<name> (index.html); the tweak panel, an add-on, writes them back here.
// Distances are world pixels (a soldier is 54 tall, a tile is 40), times are seconds.
window.CONFIG = {
  seed: 1, // every gameplay random call reads rng(), seeded from this (or ?seed= in the address)

  // ---- One tank for everything ----
  tank:             { value: 100, min: 50, max: 200, step: 5 },      // fuel in a full tank
  burn_fly:         { value: 28, min: 8, max: 80, step: 1 },         // fuel a second while the jetpack burns
  refuel:           { value: 28, min: 4, max: 80, step: 1 },         // fuel a second while standing
  refuel_platform:  { value: 1, min: 0, max: 1, step: 0.1 },         // share of that on a floating platform (0: only the ground floor refuels)
  kill_fuel:        { value: 30, min: 0, max: 100, step: 5 },        // percent of a tank a kill gives back
  fuel_warn:        { value: 15, min: 5, max: 40, step: 1 },         // percent of a tank where the beep starts

  // ---- Weapons: what a shot costs, and what it does ----
  pistol_cost:      { value: 3, min: 0, max: 20, step: 0.5 },        // fuel a shot
  pistol_damage:    { value: 16, min: 2, max: 60, step: 1 },
  pistol_rate:      { value: 6, min: 1, max: 15, step: 0.5 },        // shots a second while held
  pistol_speed:     { value: 1700, min: 400, max: 2600, step: 50 },
  pistol_spread:    { value: 0.02, min: 0, max: 0.3, step: 0.01 },   // radians either way
  pistol_push:      { value: 120, min: 0, max: 600, step: 10 },      // speed a hit gives the target
  pistol_kick:      { value: 34, min: 0, max: 300, step: 2 },        // speed a shot gives you, backwards
  rocket_cost:      { value: 15, min: 0, max: 60, step: 1 },
  rocket_damage:    { value: 82, min: 10, max: 200, step: 2 },       // at the middle of the blast
  rocket_rate:      { value: 1.4, min: 0.3, max: 5, step: 0.1 },
  rocket_speed:     { value: 960, min: 300, max: 2000, step: 20 },
  rocket_spread:    { value: 0, min: 0, max: 0.3, step: 0.01 },
  rocket_radius:    { value: 135, min: 40, max: 300, step: 5 },
  rocket_push:      { value: 900, min: 0, max: 2000, step: 25 },     // speed the blast gives everyone else
  rocket_jump:      { value: 1160, min: 0, max: 2000, step: 20 },    // speed your own blast gives you: a jump of about 11 tiles, for some 60% of what flying it costs
  rocket_self:      { value: 0.1, min: 0, max: 1, step: 0.02 },     // share of the damage your own blast does to you
  rocket_kick:      { value: 90, min: 0, max: 600, step: 10 },
  punch_damage:     { value: 14, min: 0, max: 60, step: 1 },         // a punch is free: no fuel
  punch_push:       { value: 820, min: 0, max: 2000, step: 20 },
  punch_reach:      { value: 50, min: 20, max: 140, step: 2 },
  punch_rate:       { value: 2.2, min: 0.5, max: 6, step: 0.1 },
  punch_lunge:      { value: 190, min: 0, max: 700, step: 10 },
  health:           { value: 100, min: 20, max: 300, step: 5 },
  credit_time:      { value: 5, min: 0, max: 15, step: 0.5 },        // a fall this soon after your hit is your kill

  // ---- Moving ----
  gravity:          { value: 1500, min: 400, max: 3000, step: 50 },
  thrust:           { value: 3100, min: 1000, max: 6000, step: 50 }, // must beat gravity
  rise_speed:       { value: 440, min: 150, max: 900, step: 10 },
  fall_speed:       { value: 920, min: 300, max: 1600, step: 20 },
  takeoff:          { value: 210, min: 0, max: 600, step: 10 },      // the pop when the jet lights on the ground
  run_speed:        { value: 345, min: 100, max: 700, step: 5 },
  run_accel:        { value: 4200, min: 500, max: 9000, step: 100 },
  run_brake:        { value: 3600, min: 300, max: 9000, step: 100 },
  air_speed:        { value: 385, min: 100, max: 800, step: 5 },
  air_accel:        { value: 2100, min: 300, max: 6000, step: 50 },
  air_drag:         { value: 520, min: 0, max: 3000, step: 20 },     // low, so a blast sends bodies flying

  // ---- The arena falls apart ----
  crumble_every:    { value: 20, min: 6, max: 60, step: 1 },         // seconds between crumbles
  crumble_warn:     { value: 5, min: 1, max: 15, step: 0.5 },        // seconds of flashing before one
  crumble_spread:   { value: 1.1, min: 0.1, max: 6, step: 0.1 },     // seconds for a step to fall, outside in
  final_at:         { value: 100, min: 30, max: 300, step: 5 },      // when the last island starts to go
  final_time:       { value: 7, min: 1, max: 30, step: 0.5 },        // seconds it takes

  // ---- Crates ----
  crate_first:      { value: 12, min: 1, max: 60, step: 1 },
  crate_every:      { value: 11, min: 3, max: 60, step: 1 },
  crate_fall:       { value: 150, min: 40, max: 600, step: 10 },
  crate_heal:       { value: 40, min: 0, max: 100, step: 5 },        // health, when you already have the rocket launcher

  // ---- Bots: the same tank and the same rules, better or worse hands ----
  bot_count_easy:     { value: 3, min: 1, max: 5, step: 1 },
  bot_count_normal:   { value: 4, min: 1, max: 5, step: 1 },
  bot_count_hard:     { value: 5, min: 1, max: 5, step: 1 },
  bot_hurt:           { value: 0.45, min: 0, max: 1.5, step: 0.05 }, // share of a weapon's damage a bot does to you; the knockback stays whole
  bot_feud:           { value: 0.2, min: 0, max: 1.5, step: 0.05 }, // share it does to another bot: low, so the round lasts until the arena is small
  bot_crowd_easy:     { value: 1, min: 0, max: 5, step: 1 },         // how many may hunt you at once while others live
  bot_crowd_normal:   { value: 2, min: 0, max: 5, step: 1 },
  bot_crowd_hard:     { value: 2, min: 0, max: 5, step: 1 },
  bot_grace_easy:     { value: 9, min: 0, max: 30, step: 1 },        // seconds at the start they leave you alone, unless you hit them
  bot_grace_normal:   { value: 5, min: 0, max: 30, step: 1 },
  bot_grace_hard:     { value: 2, min: 0, max: 30, step: 1 },
  bot_aim_easy:       { value: 0.17, min: 0, max: 0.6, step: 0.01 }, // how far off they aim, in radians
  bot_aim_normal:     { value: 0.115, min: 0, max: 0.6, step: 0.005 },
  bot_aim_hard:       { value: 0.075, min: 0, max: 0.6, step: 0.005 },
  bot_react_easy:     { value: 0.65, min: 0, max: 2, step: 0.05 },   // seconds from seeing you to shooting
  bot_react_normal:   { value: 0.4, min: 0, max: 2, step: 0.05 },
  bot_react_hard:     { value: 0.22, min: 0, max: 2, step: 0.02 },
  bot_tempo_easy:     { value: 0.4, min: 0.1, max: 1.5, step: 0.05 }, // share of a weapon's fire rate they manage
  bot_tempo_normal:   { value: 0.55, min: 0.1, max: 1.5, step: 0.05 },
  bot_tempo_hard:     { value: 0.75, min: 0.1, max: 1.5, step: 0.05 },
  bot_rest_easy:      { value: 1.1, min: 0, max: 4, step: 0.1 },     // seconds between bursts
  bot_rest_normal:    { value: 0.75, min: 0, max: 4, step: 0.05 },
  bot_rest_hard:      { value: 0.45, min: 0, max: 4, step: 0.05 },
  bot_refuel_easy:    { value: 14, min: 0, max: 90, step: 1 },       // percent of a tank where they head for the ground
  bot_refuel_normal:  { value: 24, min: 0, max: 90, step: 1 },
  bot_refuel_hard:    { value: 34, min: 0, max: 90, step: 1 },
  bot_reserve_easy:   { value: 0, min: 0, max: 60, step: 1 },        // fuel they will not shoot away
  bot_reserve_normal: { value: 8, min: 0, max: 60, step: 1 },
  bot_reserve_hard:   { value: 18, min: 0, max: 60, step: 1 },
  bot_flee_easy:      { value: 2.5, min: 0, max: 15, step: 0.5 },    // seconds before a crumble that they run
  bot_flee_normal:    { value: 4.5, min: 0, max: 15, step: 0.5 },
  bot_flee_hard:      { value: 7, min: 0, max: 15, step: 0.5 },

  // ---- Feel ----
  zoom:             { value: 0.95, min: 0.5, max: 1.6, step: 0.05 },
  aim_lean:         { value: 0.22, min: 0, max: 0.6, step: 0.02 },   // how far the camera leans toward the mouse
  shake:            { value: 14, min: 0, max: 60, step: 1 },         // pixels at the worst (0: no shake)
  hit_stop:         { value: 0.055, min: 0, max: 0.3, step: 0.005 }, // the freeze on your kill
  slow_scale:       { value: 0.25, min: 0.05, max: 1, step: 0.05 },  // speed of time after the last kill
  slow_time:        { value: 1.4, min: 0, max: 4, step: 0.1 },       // real seconds it lasts
  ready_time:       { value: 1.7, min: 0, max: 5, step: 0.1 },       // the count before a round
  volume:           { value: 0.5, min: 0, max: 1, step: 0.05 },

  // ---- Online rooms (online.js): none of these touch a round on your own ----
  online_rate:      { value: 20, min: 5, max: 60, step: 1 },         // how many times a second the host sends out the fight
  online_delay:     { value: 0.07, min: 0.03, max: 0.3, step: 0.01 }, // the least time the others are shown behind the host's word, so they move smoothly; an uneven connection adds to it
  online_mend:      { value: 11, min: 2, max: 40, step: 1 },         // how fast a wrong guess about where you are is put right: higher is quicker and more abrupt
  online_rewind:    { value: 0.25, min: 0, max: 0.6, step: 0.05 },   // seconds: a client's bullets and punches meet people where that client saw them, up to this far back (0: off)
  online_wait:      { value: 0.2, min: 0, max: 1, step: 0.05 },      // seconds a client's soldier hangs still when its keys come late, before it drops like anyone else
  online_timeout:   { value: 7, min: 2, max: 30, step: 1 },          // seconds without a word before someone counts as gone
  online_scores:    { value: 14, min: 3, max: 60, step: 1 },         // seconds the scores stay up before the lobby comes back
  online_lag:       { value: 0, min: 0, max: 400, step: 10 },        // testing only: milliseconds this page adds to everything it receives, to feel a far-away friend on one machine

  // ---- Looks: none of these touch the fight ----
  glow:             { value: 1, min: 0, max: 2, step: 0.05 },        // strength of the light round flames, flashes and blasts
  blast_light:      { value: 1, min: 0, max: 2, step: 0.05 },        // how strongly a blast lights the platforms round it
  blast_shake:      { value: 0.0042, min: 0, max: 0.015, step: 0.0002 }, // shake for each pixel of a blast's radius: a bigger blast shakes harder
  vignette:         { value: 0.55, min: 0, max: 1, step: 0.05 },     // how dark the corners get
  particles:        { value: 1, min: 0, max: 1, step: 0.05 },        // share of the sparks, smoke and dust that is drawn
  low_particles:    { value: 0.3, min: 0, max: 1, step: 0.05 },      // the same with Low effects on
  parallax:         { value: 1, min: 0, max: 2, step: 0.1 },         // how far the three background layers slide
  flame:            { value: 1, min: 0.4, max: 2, step: 0.05 },      // size of the jet flames
  squash:           { value: 1, min: 0, max: 2.5, step: 0.1 },       // how much a body squashes on landing and stretches on takeoff
  lean:             { value: 1, min: 0, max: 2, step: 0.1 },         // how far a body leans into its flight
  recoil:           { value: 1, min: 0, max: 2.5, step: 0.1 },       // how hard a shot kicks the gun
  flinch:           { value: 1, min: 0, max: 2.5, step: 0.1 },       // how hard a hit rocks a body

  // ---- The five bots' temperaments: shares of the difficulty's numbers, so each plays its own way ----
  // range: how near it likes to fight. air: how often it attacks from the air. thrift: how early it
  // refuels. greed: how far it goes for a crate. aim: how far off it aims. tempo: how fast it shoots.
  smudge_range:     { value: 130, min: 60, max: 700, step: 10 },  // smudge: rushes in and punches
  smudge_air:       { value: 0.5, min: 0, max: 1, step: 0.05 },
  smudge_thrift:    { value: 0.9, min: 0, max: 3, step: 0.05 },
  smudge_greed:     { value: 1, min: 0, max: 3, step: 0.1 },
  smudge_aim:       { value: 1.2, min: 0.1, max: 3, step: 0.05 },
  smudge_tempo:     { value: 1.15, min: 0.1, max: 3, step: 0.05 },
  scrawl_range:     { value: 380, min: 60, max: 700, step: 10 },  // scrawl: keeps back and tops up early
  scrawl_air:       { value: 0.15, min: 0, max: 1, step: 0.05 },
  scrawl_thrift:    { value: 1.45, min: 0, max: 3, step: 0.05 },
  scrawl_greed:     { value: 0.9, min: 0, max: 3, step: 0.1 },
  scrawl_aim:       { value: 0.95, min: 0.1, max: 3, step: 0.05 },
  scrawl_tempo:     { value: 0.9, min: 0.1, max: 3, step: 0.05 },
  blot_range:       { value: 250, min: 60, max: 700, step: 10 },  // blot: lives in the air, so it runs dry first
  blot_air:         { value: 0.95, min: 0, max: 1, step: 0.05 },
  blot_thrift:      { value: 0.45, min: 0, max: 3, step: 0.05 },
  blot_greed:       { value: 0.9, min: 0, max: 3, step: 0.1 },
  blot_aim:         { value: 1.1, min: 0.1, max: 3, step: 0.05 },
  blot_tempo:       { value: 1, min: 0.1, max: 3, step: 0.05 },
  nib_range:        { value: 460, min: 60, max: 700, step: 10 },  // nib: far off, slow and sharp
  nib_air:          { value: 0.25, min: 0, max: 1, step: 0.05 },
  nib_thrift:       { value: 1.2, min: 0, max: 3, step: 0.05 },
  nib_greed:        { value: 0.8, min: 0, max: 3, step: 0.1 },
  nib_aim:          { value: 0.7, min: 0.1, max: 3, step: 0.05 },
  nib_tempo:        { value: 0.7, min: 0.1, max: 3, step: 0.05 },
  squiggle_range:   { value: 280, min: 60, max: 700, step: 10 },  // squiggle: crosses the map for a crate
  squiggle_air:     { value: 0.45, min: 0, max: 1, step: 0.05 },
  squiggle_thrift:  { value: 1, min: 0, max: 3, step: 0.05 },
  squiggle_greed:   { value: 1.9, min: 0, max: 3, step: 0.1 },
  squiggle_aim:     { value: 1, min: 0.1, max: 3, step: 0.05 },
  squiggle_tempo:   { value: 1, min: 0.1, max: 3, step: 0.05 },
};
