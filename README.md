# Breakwater

Breakwater is an offline browser fishing game set on a sunset pier. Open `index.html` (or `Breakwater.html`) in a browser to play. Turn on **Sound** for the electric-piano soundtrack and surf.

[Play Breakwater](https://fishing.bonanza.dev/). GitHub Pages serves the game directly from `index.html`. Online progress is saved separately from the local HTML version.

## Play

1. Press **Space** to cast. A fish bites 2–20 seconds after the cast.
2. Press **Space** again to hook it. Reel in short bursts with **Space**, and release when the fish turns or surges. Holding continuously can snap the line; waiting too long lets the fish escape. The on-screen button also supports casting, hooking, and holding to reel.
3. Sell landed fish at the **Fishmonger** for **VicCoin**. The **Gear shop** stocks **14 rods and 21 lures** across five levels. A new game starts with a free **Basic Rod** and **Basic Lure**, with no coins. Upgrades cost 90–38,000 VicCoin; specialist lures favor particular species. Buy and equip stronger gear to reach rarer fish.

On iPad and other touch screens, use the large **Cast / Hook / Hold to reel** button. Pressing hooks and starts reeling immediately; lift your finger to ease the tension. The fishing control suppresses text selection and long-press menus while the rest of the page remains scrollable.

In the **Gear shop**, owned rods and lures have a **Sell** button worth **50% of the current shop price** (free starter gear sells for 0). You must keep at least one rod and one lure. Selling equipped gear equips your best remaining item automatically. Sold gear stays sold after reloading.

The catch log tracks personal bests for 56 saltwater species, including Atlantic salmon, tuna, swordfish, hammerhead sharks, rays, eels, flatfish, bream, and many more. Rarer fish sell for more. Each species has its own artwork, weight range, rarity, and gear requirements.

Fish now swim in curved runs with body waves, moving tails, smooth turns, depth changes, shadows, and wakes. Small schooling fish also move beneath the pier's open water. Reduced-motion settings keep the scene still.

While you reel, the angler's winding hand follows the reel handle and his other hand lifts the rod. Releasing pauses the winding. Retrieving an empty line also plays the reeling motion. A landed fish displays its name, weight, and value: “You caught a Mackerel that is 1.2 kg. Well done! Worth 32 VicCoin.” Catches that beat your best weight also display “New record for a Mackerel — weight 1.2 kg!” Your first catch of a species sets its initial record; ties do not trigger a new record.

## Continue development

Open the extracted project folder as a workspace in Codex. Edit the source and build from the project folder using Python 3.9 or later and its standard library.

```sh
python3 build.py
```

On Windows, use `python build.py` or `py build.py` with Python installed. The build uses only Python's standard library. Node.js is needed only for the checks below.

The build regenerates `index.html` and the identical offline copy `Breakwater.html`, with scripts, styles, and artwork embedded. Open either file or reload its browser tab to verify changes. Commit both files after source changes so GitHub Pages stays current.

GitHub Pages publishes from the root of `main`. `CNAME` preserves `fishing.bonanza.dev`, and `.nojekyll` serves the generated game as a static page.

| Source | Responsibility |
| --- | --- |
| `src/engine.js` | Species, rarity prices, bite timing, reel battles, inventory, and saves |
| `src/fish.json` | All 56 sea fish, weight ranges, rarities, gear requirements, and artwork settings |
| `src/gear.json` | Rods, lures, prices, stats, species preferences, and gear artwork settings |
| `src/game.js`, `src/page.html`, `src/style.css` | Main screen, player input, and interface updates |
| `src/angler.js`, `src/art/` | Canvas animation and visual assets |
| `src/market.js`, `src/market.html`, `src/market.css` | Fishmonger and gear shop |
| `src/audio.js` | Music and sound effects |

For a smoke test, cast, hook, land a fish, sell it, then buy and equip an upgrade once you have enough VicCoin. Reload and verify the catch log, balance, and gear.

After building, `node tests/smoke.cjs` checks the catalog, battle difficulty, catch/sell/buy loop, and save compatibility. `node tests/messages.cjs` checks catch announcements, personal records, and the expanded catch log. The build and game have no third-party dependencies or network requirements.

`node tests/interactions.cjs` checks touch and keyboard input, cancellation, assistive clicks, and the gear-selling shop controls. Physical iPad Safari testing is still recommended for native long-press behavior.

Saves live in browser `localStorage` under `breakwater.fishing.v2`. Browser saves are outside this project and may be unavailable from a new path, profile, or machine. The game can read the original `breakwater.fishing.v1` catch log when the browser makes that save available and no v2 save exists.

Existing gear IDs are preserved: the old Worn Rod and Plain Hook are now named Basic Rod and Basic Lure. Previously purchased gear, coins, fish, and records remain yours; higher prices apply to future purchases.

## Prompt for the next Codex

> Continue developing Breakwater in this folder. Read README.md and edit the sources in `src/`. Use `python3 build.py` to regenerate the playable `Breakwater.html`, and verify changes in a browser. Keep the game playable offline and preserve existing saves. My next change is…
