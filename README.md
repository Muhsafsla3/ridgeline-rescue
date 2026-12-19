[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/Muhsafsla3/ridgeline-rescue/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/Muhsafsla3/ridgeline-rescue/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

# ridgeline-rescue

**Ridgeline Rescue** is a STOL bush-pilot flight game set in a mountain valley at dawn. You fly a small single-engine plane down a winding river valley: thread glowing target rings for points and extra time, drop supply crates onto marked zones with smoke beacons, and land on short dirt strips to refuel and load the next crates. One run, escalating crosswind gusts and narrowing margins — supply all six drop zones, then land on the final strip to complete the run. Everything is procedural (no assets, no network): layered ridges, snowcaps, pine forest, a winding river and a low dawn sun, drawn on a plain 2D canvas, with tiny WebAudio bleeps for the engine, rings, drops, landings and crashes.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in desktop Chrome.

Controls: W/S throttle, Arrow Left/Right or A/D bank and turn, Arrow Up/Down pitch, Space drop a crate, P pause, R restart, M mute. The valley, rings, zones and wind are seeded — add `?seed=N` to the URL to fly a different valley, or `?shot=start|play|drop|end&seed=1` to see the staged scenes.

Built for [make.fun](https://make.fun/bounty/best-flight-game-20261219-1200) — referral: https://make.fun/r/q57gty39
