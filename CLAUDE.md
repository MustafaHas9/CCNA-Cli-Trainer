# CCNA CLI Trainer

Offline, single-file Cisco IOS practice tool for the CCNA 200-301 **v1.1** exam (last test date 2 Feb 2027). Plain JavaScript,
no packages, no runtime dependencies. The owner is studying for the exam, so correct IOS behaviour matters more than features.

## Commands

```
node tools/build.js            # writes dist/ccna-cli-trainer.html (dist/ is gitignored)
node tools/build.js --tests    # also builds dist/ccna-cli-trainer.tests.html
node tools/test.js [filter]    # unit, transcript and challenge tests; the full run takes about 5 minutes
node tools/check.js            # layering, header comments, forbidden APIs
node tools/browser-test.js     # tests in headless Edge (Windows paths; set EDGE_PATH elsewhere)
```

Before every commit run `node tools/test.js` and `node tools/check.js`. Use a filter (for example `node tools/test.js lab-`)
while iterating. The build warns above 1536 KB and fails above 2 MB; it is about 1430 KB now, so check the size after adding content.

## Rules that are easy to break

- **Every `src/**/*.js` and `*.css` file starts with a one-line header comment** (`// path — what it is.`). `check.js` fails without it.
- **Modules** use `CT.define(id, deps, fn)`. The id is the file path without `src/` and `.js`. A module may only depend on the
  layers allowed in `src/boot/loader.js` (`LAYER_DEPS`). For example `engine` may not depend on `sim`, `ui` only on `util`, and
  `CT.requireAll` is allowed only in `app`. If a lower layer needs something from `sim`, add a method to the lab facade in
  `src/app/lab-controller.js` and call that.
- **Forbidden in source**: `fetch`, `XMLHttpRequest`, `eval`, `innerHTML =`, and network APIs. Build DOM with `src/ui/dom.js`
  (text nodes only). `setTimeout`, `Date.now` and `Math.random` are allowed only in `sim/clock`, `util/hash`, `util/time` and
  `store`; use the injected clock and `hash.mulberry32` (seeded) instead.
- **CSS order**: `base.css` first, then the rest sorted by path. Name late-overriding files so they sort last (`zlabs.css`, `zz-appearance.css`).
- Do not put real device names, addresses or credentials in content. Lab text uses documentation ranges.
- `src/engine/registry.js` hides a keyword only when every command under it is hidden. Leave that behaviour alone; Tab and `?` depend on it.

## How it fits together (details in docs/ARCHITECTURE.md)

- The simulator has no packets. State such as routes, neighbours, STP roles and ping results is **derived from the device configs**
  each time it is asked for (`src/sim/`). Add a feature by adding the command, then the rule that reads the new config.
- Commands are one file each under `src/commands/<mode>/`, registered against a mode in `src/modes/` and run by `src/engine/session.js`.
- Devices: Cisco 2911 router, 2960 switch and 3560 multilayer switch (`src/devices/`). Lab PCs use the `pc` model and a Windows
  Command Prompt (`src/engine/windows-shell.js`) instead of IOS.
- Content: `src/content/days/` (challenge days and quizzes), `src/content/labs/` (the 18 labs), `src/content/presets/` (topologies).
- Persistence is in the browser's storage through `src/store/persist.js`, with checksums, migrations and a backup dialog.

## Labs

- A lab is data: `{id, order, group, title, objectives, level, minutes, scenario, start, devices, links, zones, setup, tasks, solution}`.
  Tasks are graded by `checks` (config or command-log rules) or by a multiple-choice `question`.
- `src/app/lab-variant.js` rewrites a lab per seed (addresses, IPv6 prefix, VLAN ids and names, access ports). Seed 0 is the original.
  When you edit a lab, keep addresses in `10.x`, `172.16-31.x`, `192.168.x`, `2001:DB8:` form so the rewrite still finds them, and avoid
  adjacent VLAN ids (IOS prints `199-200` as a range and breaks list checks). `tests/challenges/lab-variant.test.js` runs 8 seeds per lab.
- Diagram labels are placed by `src/ui/canvas/label-layout.js`. Changing positions in a lab can move labels; check at 1920x1080.
- Lab progress is saved per lab by `src/app/lab-progress.js` (configs, answers, elapsed time, seed). Restoring replays configs with
  `src/engine/config-loader.js`, which brings VLAN interfaces up as a baseline.

## Testing and checking changes

- Add a unit test in `tests/unit/`; add a transcript under `tests/transcripts/` for IOS output text.
- Lab and challenge changes: `node tools/test.js all-labs` and `lab-variant`.
- UI changes need a real browser look. Playwright with Chromium works: build, open `dist/ccna-cli-trainer.html`, drive it, and
  screenshot at 1920x1080 as well as smaller sizes (1366x650). Keep any browser setup in a scratch folder, not the repo.

## Git

`main` holds released work. Work on a branch, open a pull request and merge it; do not commit straight to `main` unless asked.
Commit messages are short sentences describing what changed for the user.

## Status and plans

Current work and next steps: `docs/ROADMAP.md`. Exam objectives and coverage: `docs/CCNA-OBJECTIVES.md`. Build rules: `docs/BUILD.md`.
`src/app/version.js` still says Phase 3; update it when releasing.
