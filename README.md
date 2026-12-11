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
- **View:** *3D view* (orthographic, drag to orbit), *Top down* and *Reset view*. Scroll to zoom; in *Whole mission* view the
  zoom goes toward the mouse pointer.
- **Move the view:** hold **W A S D** to pan across the screen, and press **C** to centre on the point under the mouse without
  zooming. Both work in every camera mode (a follow mode keeps following, shifted). *Reset view* recentres. The side panel
  lists these two controls.
- **Camera dropdown:** Whole mission, Follow player, Dynamic (combat) (fits the combat-relevant area), the locked pair (named
  after both units, such as *REX + PROFESSOR*; available once one unit is locked and a different one is selected, and it frames
  exactly those two), Follow selected.
- **Buttons over the view:** *Unit Info* (details for the selected unit, with Lock), *Unit Tracker* (search units, see their
  kills and who destroyed them; the kill list is a timeline by default, or cumulative counts by type or label; clicking a kill
  jumps to 1 s before it and centres on the target) and *Legend* (a pop-up colour key).
- **Side panel (Display Settings):** show projectiles (on by default, including the player's firing line), components such as a
  ship's guns and missile cells, unlabeled child objects and destroyed unit markers; track component kills such as AA guns and
  turrets; *Smart unit scaling* (stretches a vehicle's marker, per axis, to reach its furthest components, and draws very large
  aircraft by their wingspan; on by default); and
  which units get name labels. *Weapons on projectiles* names each projectile's weapon beside it, such as MSL, LAAM or SOD
  (off by default). *Experimental: Kill source* shows the weapon next to kills,
  off by default because kill credit is not recorded by the game. The **»** button closes the panel and a *Display Settings* button,
  rightmost over the view, brings it back. On a narrow screen the panel starts closed and opens over the view.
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
are pentagonal prisms. Components are small dots. Very large aircraft (components reaching 100 m or more to each side, such
as the Celaeno and Podarge) are an open arrowhead pointing the way they fly, spanning their wings, with a diamond at their
position, while *Smart unit scaling* is on. Red lines run from an attacker to its target for 10 s after a kill. In 3D view, aircraft have a line and dot
below them showing altitude; their components, ground units and ships do not. Unlabeled fixed structures that the save files
under its aircraft carrier icon type are named *Structure*.

Magnolia's M21/M28 ESM support is shown as a moving cylinder (a circle in Top down), with a Display Settings toggle. Its **8 km horizontal radius is estimated** from missile telemetry; boosted and normal launches bracket the observed boundary at approximately 7.5–8.3 km. The cylinder's height is illustrative, not an altitude restriction. It disappears when the supporting E-767 is destroyed.

## Terrain

The viewer can draw terrain under a replay. This project includes no terrain. Once some is loaded, *Display Settings* has
*Show terrain* and *Show contour lines*, greyed out for missions it does not cover.

- **Stock terrain file:** the page asks for one when it opens, at the address in `STOCK_TERRAIN`. That address is currently a
  placeholder, `terrain.json` beside the viewer, and no such file is provided, so the page opens without terrain.
- **Open terrain file:** this button in *Display Settings* reads a terrain JSON file from your computer, on the online viewer
  too. The file is read in your browser and not uploaded. It is kept until you reload the page. Opening a file turns
  *Show terrain* on if both options were off, and for the missions it lists it is used in place of the stock file.
- A mission is drawn as flat land with its coastline, or as a shaded 3D surface (needs WebGL) with contour lines, where nearer
  ridges hide what is behind them. Units and trails are drawn on top.
- Where a 3D surface meets open sea, the shore is cut 0.5 m above the water and its corners are rounded. This smooths the
  height grid's steps and opens narrow inlets, but adds no detail the grid does not hold.
- Over a 3D surface that is being shown, aircraft altitude lines end at the ground instead of sea level, so their length is the
  height above ground.
- It is not part of Wallpaper Engine exports or of videos from the Node renderer.
- A terrain file lists, per Mission ID, flat outlines or a height grid (2 to 2048 points a side) in replay metres; the comment
  above `STOCK_TERRAIN` in `viewer.template.html` describes the fields. A file that fails the viewer's checks is not used.
- This project's license does not cover terrain files, which keep their own terms. Terrain derived from the game's files belongs
  to the game's rights holders; do not redistribute it.

### Creating your own terrain file

#### From height maps you have exported

`terrain_convert.py` turns debriefing height maps **that you have already exported** from your own copy of the game into a
terrain file. It reads only those files: it opens no game archive, decrypts nothing, and comes with no key or game data. Getting
the height maps out of the game is up to you and is not covered here. The game's license agreement and your local law may
restrict doing so, and using a tool like this one; check first.

1. Put the exported maps in a folder (subfolders are searched). They are the textures in the game's
   `BriefingDebriefing/Common/TerrainHeighMap` folder. Either form works:
   - the texture package, uncompressed: `T_MapNN_HeightMapMesh_I26.uasset` or `T_MapNN_HeightMesh_I26.uasset`
   - just its 1024 x 1024 little-endian 16-bit floats, row by row: `MapNN.raw` or `MapNN.r16f`
2. From the viewer's folder, run:

   ```powershell
   python terrain_convert.py "C:\path\to\your\exported\files"
   ```

   It writes `local/terrain.json` (change with `--out`; add `--force` to replace an existing file) and lists the missions it
   built and those it skipped for lack of a map.
3. In the viewer, choose **Open terrain file** and pick that file.

Placements were fitted by hand against recordings. Several are assumed or uncertain, and the file records which for each
mission. The converter has been checked only against the files this project's author had, not against any particular export
tool. Keep what it makes to yourself: do not publish it or use it as the stock terrain file. Test the converter on made-up data
with `python test_terrain_convert.py`.

#### From other sources

You can also write the file from data you are allowed to use. It is JSON with one entry per Mission ID (mission number + 1),
in replay metres. An entry holds `rings`, a list of closed outlines made of `[x, y]` points, or `mesh`, a height grid:

```json
{"missions": {
  "7": {"rings": [[[0, 0], [1000, 0], [1000, 800]]]},
  "29": {"mesh": {"cols": 2, "rows": 2, "x0": 0, "y0": 0, "step": 500, "low": 0, "high": 100, "heights": "AABkAAAAZAA="}}
}}
```

| `mesh` field | Meaning |
|---|---|
| `cols`, `rows` | Grid points across (x) and down (y), 2 to 2048 each; `size` does for both if the grid is square. |
| `x0`, `y0`, `step` | Position of the first point, and the spacing between points, in metres. |
| `heights` | Whole metres as little-endian 16-bit integers, row by row, encoded as base64. |
| `low`, `high` | Lowest and highest height, for coloring. |
| `sea` | Optional. `true` leaves ground at 0 m or lower as open sea. |
| `interval`, `floor` | Optional. Contour spacing in metres (default 250), and a 0 to 1 lift for low ground's color. |

Credit the sources of open data as their licenses require.

### Changing the stock file

In `viewer.template.html`, set `const STOCK_TERRAIN = '...';`, then rebuild:

```powershell
python build_viewer.py --out index.html
```

A file on the viewer's own site needs nothing else. For a file on another origin:

- Add that origin to `connect-src` in the `Content-Security-Policy` tag on the first line, such as
  `connect-src 'self' https://example.com`.
- The host must allow cross-origin requests (CORS). Use the file's final address, after any redirect.
- Update [Privacy and safety](#privacy-and-safety): that host will see your visitors' requests.

## Privacy and safety

- **Everything runs on your computer.** The viewer is static files. It reads `replays.json`, the replay you pick and the
  [stock terrain file](#terrain) from the same folder or site. **Open replay JSON**, **Open replay save (.sav)** and
  **Open terrain file** read your file inside the browser without uploading it.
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

### Kill credit is experimental

The saves record who fired each projectile and with what, but hold no kill credit. Most kills are matched to a logged hit; the
rest are estimated from projectile paths. When the player and a wingman attack the same target at the same time, the kill cannot be guaranteed to either of them.
See [Why kill credit is only inferred](#why-kill-credit-is-only-inferred).

### Some components may not be real targets

Some enemies have extra components that cannot be targeted. For example, Land Battleship 2 has a Core Unit that is never
destroyed in play. These are tracked and displayed, but the replay alone does not show whether they are active targets.

### Movement accuracy differs between aircraft

The player's movement is recorded in the most detail. NPC aircraft are sampled less often (in the two Mission 28 recordings,
about 5 positions per second for the player, 4 for wingmen and 1 to 2 for other aircraft), so their routes can look stiffer
than in the game. This is a limit of the replay data.

## Why kill credit is only inferred

The replay does not track kills. It stores positions, health, a destroyed flag, projectiles with the
[shooter and weapon of each](FORMAT.md#fire-record-type-35), and, in some saves, the player's trigger. Credit is a
reconstruction, so treat every kill as a best guess:

- No record found says who destroyed a unit: a hit, a collision, a crash or debris can look the same.
- Where the save logs a hit at the moment of the victim's final damage, that projectile is credited. Otherwise it is guessed from
  the paths, and a projectile near the victim at death may only have passed by; gun rounds do not home or explode near a target.
- The saves do not record the player's standard gun rounds, so player gun kills are guessed from the trigger (where the save has
  it) and the nose direction.
- Several shooters can damage one target; the credited one need not have dealt the killing damage.
- Usable trigger data was found only in some recordings (of Missions 1, 2, 4 and 5); elsewhere only aim is used.
- Components, collateral kills and collisions are credited by proximity and timing.
- Some recordings end before the mission does, so later kills are missing.
- Kills where the player's trigger was also down are marked "player also firing".

Replays converted before the shooter and weapon were read from the save (2026-12-11) guess both; convert the `.sav` again to
get the recorded ones.

The hit records are described in [FORMAT.md](FORMAT.md#hit-record-type-38).

## What to keep in mind

- Many kills have no identifiable shooter, and some attributions are marked uncertain (dashed kill lines).
- Positions are in metres. The saves hold no terrain or map boundary; the background is a reference grid, with optional
  [terrain](#terrain) for some missions.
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
| `terrain_convert.py`, `test_terrain_convert.py` | [Make a terrain file](#creating-your-own-terrain-file) from height maps you exported, and its tests. |
| `viewer.template.html`, `playback.mjs` | Viewer source; `python build_viewer.py --out index.html` combines them into `index.html`. |
| `web_convert.py`, `fetch_pyodide.py` | The in-browser converter's entry point, and the pinned, checksum-verified Pyodide download. |
| `.github/workflows/pages.yml` | Publishes the online demo to GitHub Pages. |
| `video-tools/` | Offline (headless) video renderer. |

No game files, executables, archives or encryption keys are included. The sample JSON files contain only extracted replay
telemetry.

## License and rights

The [MIT License](LICENSE) covers this project's own code and documentation. It grants no rights to ACE COMBAT 8 or to anything
taken from it: the game's name, its data (including any terrain derived from it) and its other content belong to Bandai Namco
Entertainment and the respective rights holders. This is an unofficial fan project, not affiliated with or endorsed by them.

