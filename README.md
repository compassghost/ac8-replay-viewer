# ACE COMBAT 8 tactical replay viewer

A browser viewer for the post-mission tactical replay in ACE COMBAT 8 (the radar-style view with moving aircraft markers).
It reads the replay save files the game already writes, converts them to JSON, and plays them back with a 3D wireframe view,
kill tracking, projectile display and an offline video renderer. It is read-only: it never touches the game, and the original
`.sav` files are never modified.

This package contains the viewer and two sample replays: **Mission 2** (Mission ID 3, 7:02, loads first) and **Mission 4** (Mission ID 5, 5:16). Pick between them in the replay selector.

## Two ways to open your own replays

| | In the browser (online demo) | Locally (native Python) |
|---|---|---|
| How | **Open replay save (.sav)** on the hosted viewer; it names the save's mission and asks before converting | Download the package and run the scripts, yourself or through a coding agent |
| Install | Nothing | Python 3.10+ |
| Speed on the test machine | 7 s for a 5 MB save, 157 s for a 55 MB save | 3.5 s and 61 s |
| Video rendering | **Render video in browser** (Export panel), leads on the demo | `video-tools/` (Node.js), the robust option; the in-browser button works too |

Both run the same Python scripts; on the two saves compared, the browser's JSON matched the native output exactly. The browser
version runs them with [Pyodide](https://pyodide.org) (Python compiled to WebAssembly, Mozilla Public License 2.0). It
downloads about 13.5 MB of runtime (which the browser may cache), keeps no copy of your save after you close the page, and needs
much more memory than the save's size, so very large saves may fail on a machine or browser with little memory.

## Quick start

Get the package with **Code > Download ZIP** at <https://github.com/compassghost/ac8-replay-viewer> and unzip it. You need Python 3.10 or newer (no extra packages). From the unzipped folder:

```powershell
python -m http.server 5678
```

Open <http://localhost:5678/> in Edge or Chrome. The sample replay loads by itself.

The page must be served over HTTP. Opening `index.html` directly from disk (`file://`) cannot fetch `replays.json`; use the
**Open replay JSON** button there to load a file by hand.

Mission numbers follow the game's mission numbering: **Mission number = Mission ID - 1** (Mission ID 3 is Mission 2).

## Using the viewer

- **Playback:** Play, -5 s / +5 s, the timeline, and a speed slider. Click a marker to select it.
- **View:** *3D view* (orthographic, drag to orbit, scroll to zoom), *Top down*, *Reset view*.
- **Camera dropdown:** Whole mission, Follow player, Dynamic (combat) (fits the combat-relevant area), the locked pair (named
  after both units, such as *REX + PROFESSOR*; available once one unit is locked and a different one is selected, and it frames
  exactly those two), Follow selected.
- **Top left:** *Unit Info* (details for the selected unit, with Lock), *Unit Tracker* (search units, see their kills, who
  destroyed them; the kill list is a timeline by default, or cumulative counts by type or label; clicking a kill jumps to 1 s before it and centres on the target), *Display Settings* (show projectiles, on by default and including the player's firing line; show components such as a ship's guns and missile cells, track component kills such as AA guns and turrets, *Smart unit scaling* (stretches a vehicle's marker, per axis, to reach its furthest components, on by default), and which units get name labels; *Experimental: Kill source* shows the inferred weapon type (gun, missile, bomb) next to kills, off by default because the save records no weapon type).
- **Export** (bottom right) offers two choices:
  - *Export as Video:* draw a framing rectangle and set start/end markers, then either **Render video in browser** (an MP4 made in
    the page; needs a browser that can encode H.264) or copy a command for the Node renderer (optionally with a 3D orbit: one turn
    per 30 s of footage; see `RUNBOOK.md`).
  - *Wallpaper Engine* (offered where the in-browser converter is available): saves the loaded replay as one HTML file that runs from
    disk by itself, with your camera mode, speed and display settings, and opens as with `?hideui` (below). Put it in a folder of its
    own and drag it onto *Create Wallpaper* in the Wallpaper Engine editor. It follows the frame limit set in Wallpaper Engine. One
    replay per file; the file holds that replay's data, so share it only if you mean to share that.
- **Replay selector** (top right): switches between the replays listed in `replays.json`.
- **Hide the interface:** press **H** to hide or show the controls and panels. To open with them hidden, add `?hideui` to
  the address, such as <http://localhost:5678/?hideui>. The view is then fully zoomed out, the replay plays by itself, the camera circles it (one turn
  per 30 s, in 3D view, while playing) and it starts over at the end. H brings the controls back.

Colours (matching the in-game replay): green = player and wingmen, light blue = other allies, orange-red = enemies, yellow = unidentified, grey = scenery that is not a real target.
Aircraft are wireframe dorito shapes oriented by the recorded attitude; ground vehicles are cubes; ships with a recorded heading
are pentagonal prisms. Red lines run from an attacker to its target for 10 s after a kill.

## Privacy and safety

- **Everything runs on your computer.** The viewer is static files. It reads `replays.json` and the replay you pick from the same
  folder or site. **Open replay JSON** and **Open replay save (.sav)** read your file inside the browser without uploading it.
- **Enforced, not just promised.** The page carries a content security policy (`connect-src 'self'`), so the browser blocks any
  request to another site, including from the converter's background worker. You can check it in the page source.
- **Readable tooling.** The converters use only the Python standard library and never modify your `.sav` files. The optional video
  renderer installs puppeteer-core and ffmpeg-static through `npm install`.
- **Keep saves to yourself.** Don't send `.sav` files to converters that upload them.
- For data privacy, there is no upload service. A hosted copy (GitHub Pages) only serves the viewer and converter to your
  browser. Using it means trusting what that site serves; if you would rather not, run the package locally.

## Limitations

### Replays have a maximum capacity

The game records into a buffer of limited size (96 MiB in the saves examined). Missions with many enemies or long mission
timers, modded ones especially, can be incomplete: recording stops when the buffer is full and the rest of the mission is not in
the save.

- A modded Mission 28 filled the buffer and stopped at 33:55, after tracking 560 enemy aircraft (383 destroyed). The actual
  mission ran about 46 minutes, so its final phase was never recorded.
- An unmodded Mission 28 (34:28) used about 85% of the buffer.

### Weapon types and kill credit are estimates

In the saves tested so far, weapons and kills are not recorded in a form that says which weapon was used or who destroyed what,
so both can only be estimated. When the player and a wingman attack the same target at the same time, the kill cannot be
guaranteed to either of them. See [Why kill credit is only inferred](#why-kill-credit-is-only-inferred).

### Some components may not be real targets

Some enemies have extra components that cannot be targeted. For example, Land Battleship 2 has a Core Unit that is never
destroyed in play. These are tracked and displayed, but the replay alone does not show whether they are active targets.

### Movement accuracy differs between aircraft

The player's movement is recorded in the most detail. NPC aircraft are sampled less often (in the two Mission 28 recordings,
about 5 positions per second for the player, 4 for wingmen and 1 to 2 for other aircraft), so their routes can look stiffer
than in the game. This is a limit of the replay data.

## Why kill credit is only inferred

The replay does not track kills. It stores positions, health, a destroyed flag, projectiles (missiles and AI gun rounds) and the player's trigger. Credit is a reconstruction, so treat every kill as a best guess:

- A destruction has no recorded cause: a hit, a collision, a crash or debris all look the same.
- The shooter is the unit nearest a projectile's first sample, so aircraft in tight formation can be confused.
- A projectile near the victim at death may only have passed by; gun rounds do not home or explode near a target.
- The player's own gun rounds are not recorded. Player gun kills are guessed from the trigger (where the save has it) and the nose direction.
- Several shooters can damage one target; the credited one need not have dealt the killing damage.
- Trigger data exists only in some missions (1, 2 and 4 were checked); elsewhere only aim is used.
- Components, collateral kills and collisions are credited by proximity and timing.
- Some recordings end before the mission does, so later kills are missing.
- Kills where the player's trigger was also down are marked "player also firing".

## What to keep in mind

- Kill credit is **inferred** from projectile geometry. The save has no kill-credit field. Many kills have no identifiable
  shooter, and some attributions are marked uncertain (dashed kill lines).
- Positions are in metres. There is no terrain or map boundary in the saves; the background is a reference grid.
- Callsigns are the game's recorded labels. Where a save has none, names can be added by hand (see `RUNBOOK.md`).
- This is a diagnostic reconstruction, not a pixel-identical copy of the game's replay.

## Files

| File | Purpose |
|---|---|
| `index.html` | The viewer (no replay embedded; loads `replays.json` over HTTP). |
| `demo.html` | Landing page: embedded live demo and the self-service steps for using your own replays. |
| `replays.json` | List of replays the selector offers. |
| `Replay13.json`, `Replay7.json` | The samples: Mission 2 (Mission ID 3) and Mission 4 (Mission ID 5). |
| `RUNBOOK.md` | Deploying, adding replays, rendering video, troubleshooting. |
| `FORMAT.md` | Save and JSON format notes. |
| `ac8_replay.py` and the other `.py` files | Convert saves to JSON, attribute kills, add projectiles, round, rebuild the viewer. |
| `viewer.template.html`, `playback.mjs` | Viewer source; `python build_viewer.py --out index.html` combines them into `index.html`. |
| `web_convert.py`, `fetch_pyodide.py` | The in-browser converter's entry point, and the pinned, checksum-verified Pyodide download. |
| `.github/workflows/pages.yml` | Publishes the online demo to GitHub Pages. |
| `video-tools/` | Offline (headless) video renderer. |

No game files, executables, archives or encryption keys are included. The sample JSON files contain only extracted replay telemetry.

