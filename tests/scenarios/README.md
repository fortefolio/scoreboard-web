# Shared Match Replay Scenarios

Canonical JSON match scenarios used by both nightly E2E runners (**Playwright** on Web, **Maestro** on Android & iOS) and schema validation tests.

See [fortefolio/scoreboard-mobile#45](https://github.com/fortefolio/scoreboard-mobile/issues/45).

## Coverage (All 11 Sports)
- `football-benfica-sporting.json` — Football (goals, assists, yellow cards, corners, fouls, substitutions, stoppage time, HT/2nd Half, `-1` undo/re-score)
- `futsal-brazil-argentina.json` — Futsal (20m halves, goals, fouls, yellow card, timeout, `-1` undo/re-score)
- `basketball-benfica-porto-fiba.json` — Basketball (Q1–Q4, 1/2/3-pointers, fouls, timeouts, substitutions, `-1` undo)
- `volleyball-kairos-viana-liga-una.json` — Volleyball (toss, rallies, timeout, FIVB substitution + return pairing, `-1` undo)
- `badminton-axelsen-vitidsarn-2024.json` — Badminton (toss, rallies, timeout regression path, `-1` undo)
- `rally-and-racket-scenarios.json` — Beach Volleyball, Table Tennis, Pickleball, Tennis, Padel, Ultimate Frisbee
