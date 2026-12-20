# Architecture

How the trainer is put together. Rules and commands for working on it are in `CLAUDE.md`.

## Shape

One HTML file is built from many small source files (`docs/BUILD.md`). There is no framework and no bundler. At start-up
`src/boot/loader.js` provides `CT.define` and `CT.require`, a small module system that also enforces which layer may use which.
`src/boot/start.js` runs `app/main`, which builds the devices, the views and the saved state.

## Layers

| Layer | Role |
|---|---|
| `util` | hashing, seeded random, time helpers |
| `model` | plain data: devices, config tree, topology, VLAN database, ACLs, QoS, VTP, AAA |
| `devices` | the 2911, 2960 and 3560 profiles (interfaces, features, show text) |
| `modes`, `paramtypes`, `commands` | the IOS command tree: one file per command, grouped by mode |
| `engine` | tokenizer, matcher, Tab and `?` help, line editor, pager, session, config loader, Windows shell |
| `sim` | rules that derive state from configs: links, STP, routing, OSPF, EIGRP, BGP, NAT, ACL, DHCP, HSRP and so on |
| `challenge` | challenge engine, validators, scoring, spaced review, mock exam |
| `content` | challenge days, quiz packs, labs, topology presets |
| `store` | storage, schema and migrations, backup |
| `ui` | terminal, topology canvas, dialogs, views, appearance |
| `app` | composition root: wires everything, lab catalog and controller, progress, variants |

Allowed dependencies are listed in `LAYER_DEPS` in `src/boot/loader.js` and checked by `tools/check.js`.

## Derived state

Nothing moves through the network. When a command, a `show` output or a ping needs a fact, `sim/` computes it from the current
configs of all devices: which links are up, who is root, which routes exist, whether a ping would arrive. Ping replies are timed and
sometimes lost by the clock and the plan from `sim/ping.js`. Some state is not in the running config: the VLAN database lives in
`device.flash.vlans` (like `vlan.dat`) and RSA keys live in flash.

## Commands and sessions

A command file declares its syntax, help text and an action. `src/engine/registry.js` groups commands by mode. `session.js` handles the
prompt, mode changes, history, paging and abbreviations. A session has a `shell` of `ios` or `windows`. Every executed command is also
written to the device's command log, which lab checks can read (for example `exec.ping`).

## Labs

Lab data is under `src/content/labs/`. `app/lab-catalog.js` builds the devices and links, applies the variant, and grades the tasks.
`app/lab-controller.js` is the facade the checks and UI use. `ui/views/labs-view.js` shows the scenario, tasks, terminals and diagram.
The diagram is SVG built by `ui/canvas/topology-view.js`; `label-layout.js` positions labels so they stay off the cables.

## Saving

`store/persist.js` writes checksummed values under the `ccnaTrainer:` prefix with a schema version. `progress.labs[id]` holds a lab's best
score and saved work. `persist.set(name, value, {quiet:true})` saves without counting toward the backup reminder. Backup merge logic is in
`store/backup.js`.
