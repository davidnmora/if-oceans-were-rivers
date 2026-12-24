# Progress and handoff

Source of truth between sessions. Update at the end of each phase.

## Done
- Poster vectorised, turned north-up, matched to Natural Earth; morphs between topology, Equal Earth and globe.
- Fills: continents (default), flags. The poster-green fill was removed at the user's request. Sea names. Hover lists neighbours. About panel lists changes from the poster.
- Alliances colouring: striped by bloc, hatched where suspended or disputed, with a key and memberships on hover. Data in `docs/alliances.json` (checked 2026-12-24).
- Relations colouring: borders glow on a five-level scale, zigzag for armed conflict since December 2016, missiles if active, reason on hover. Data in `docs/relations.json` (323 pairs, checked 2026-12-24).
- Attacks and Support overlay (two switches, any colouring): missiles for attacks between non-neighbours since December 2016 and for active fighting between neighbours; rifles, shields, coins and helmets for weapons, military funding, other funding and troops. Data in `docs/exchanges.json` (35 attacks, 87 support flows).
- Look panel: neutral presets and live controls for sea, surround, text, glow, stripes, borders and labels. Saved in the browser. The user is trying these out; ask which settings to keep, then make them the default (`START` in `docs/main.js`).
- Live on GitHub Pages from `docs/` on `main`.

## Decisions
- Vanilla JS on canvas, no dependencies. About 39k points are redrawn each frame, so SVG was ruled out.
- Commit straight to `main`.
- The topology has no rotation relative to the map (exactly a quarter turn from the poster).
- Label sizes are settled in pixels per layout, then blended (`spot()` in `docs/main.js`), so nothing jumps.
- Alliances (settled with the user): all blocs at once as stripes, no picker. Suspended members hatched; observers and partners on hover only. US bilateral allies have their own colour.
- Alliances (our calls): bilateral treaties between countries sharing no other listed pact get one shared colour. Arab League, GCC, AU, EU and SADC defence clauses are not counted as defence pacts. Venezuela and Cuba (Rio Treaty), Armenia (CSTO), New Zealand (US) and Saudi Arabia (BRICS) are hatched. Official pages for ASEAN, Mercosur and BRICS could not be read, so those lists are from Wikipedia.
- Relations (settled with the user): hostile, tense, mixed (solid yellow), good, close. Conflict means state forces clashing, or one striking or fighting on the other's territory without consent; proxy backing does not count. Active ones pulse (1.1 s) and show missiles flying across; `by` in the data says which side strikes.
- Relations: Saudi Arabia-Yemen is a deliberate exception with a zigzag, treating the Houthis as a party; the hover text says the recognised government sides with Riyadh.
- Rim order on the topology differs from the poster at the user's request: Japan, Taiwan, Philippines beside Sri Lanka (`SPIN` in `build/build.py`). Pieces past the map's left edge are wrapped to its right (`wrap()` in `docs/main.js`).
- Push updates to the live site without asking.
- Relations: the six real borders the poster leaves out (Kaliningrad, Cabinda, Gaza-Egypt, Croatia-Montenegro, Nakhchivan-Turkey) are rated too and appear on the map and globe.
- Exchanges (settled with the user): major support flows only; support to an armed group flies to the territory where it operates, dashed, with the group named. Relations always shows missiles for active neighbour conflicts. Weapons, military funding and troops are all shades of red, as a related group; other funding is green.
- Hovering a country dims every country not linked to it (`linked()`: neighbours, shown arcs, shared blocs in Alliances). Unselected arcs stay faintly visible but carry no icons.
- Exchanges (our calls): left out a UAE attack on Sudan (one side's denied accusation) and strikes made with the host's consent. Kiel Institute military-aid figures came through a third-party copy of its tracker.

## How the code fits together
- `docs/data.json`: `c[]` countries with `id, name, nb` (neighbour ids), `tl`/`gl` label places, and `r[]` rings. Ring 0 is the main shape. `r.n` is run-length data, three numbers at a time: segment count, neighbour on the real map, neighbour on the topology. 0 is sea, otherwise the position in `c[]` counted from 1; 201 is a disputed area with no country of its own.
- `docs/main.js`: `build()` computes screen positions `X, Y` and the border paths; `paint()` draws backdrop, sea names, fills and glow, borders, zigzags, labels. The halo of active conflicts is on `#pulse`, faded by CSS. Flying icons are on their own canvas (`#fly`) with their own loop, so they never redraw the map.
- `build/build.py`: `match()` pairs the main rings, `extra()` folds islands and exclaves onto borders.

## Working locally
`work/` is git-ignored and holds the build inputs (poster, font, Natural Earth, flag SVGs, Python venv). If it is missing, see README for the sources.

    work/venv/bin/python build/seg.py work/poster.jpg work && work/venv/bin/python build/build.py work
    python3 work/check-extras.py                                   # expect an empty list
    python3 -m http.server 8420 --bind 127.0.0.1 -d docs
    node work/shot.mjs "$PWD/work/shots" "$PWD/docs" "$PWD/work/shot-example.mjs"   # headless screenshots
    node work/shot.mjs "$PWD/work/shots" "$PWD/docs" "$PWD/work/check-label-jumps.mjs"   # last run: under 3% per step

## Next
- Get the user's preferred Look settings (the "Copy settings" button gives them as text) and make them the default in `START`; then ask whether visitors should still see the Look button.
- Ratings, alliances and exchanges are dated 24 December 2026 and will age. Refresh by editing the JSON files; `work/research/` has the briefs and raw research.
