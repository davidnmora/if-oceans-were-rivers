# Progress and handoff

Source of truth between sessions. Update at the end of each phase.

## Done
- Poster vectorised, turned north-up, matched to Natural Earth; morphs between topology, Equal Earth and globe.
- Fills: continents (default), flags. The poster-green fill was removed at the user's request. Sea names. Hover lists neighbours. About panel lists changes from the poster.
- Alliances colouring: striped by bloc, hatched where suspended or disputed, with a key and memberships on hover. Data in `docs/alliances.json` (checked 2026-12-24).
- Relations colouring: borders glow on a five-level scale, zigzag for armed conflict since December 2016, pulsing if active, reason on hover. Data in `docs/relations.json` (323 pairs, checked 2026-12-24).
- Look panel: neutral presets and live controls for sea, surround, text, glow, stripes, borders and labels. Saved in the browser. The user is trying these out; ask which settings to keep, then make them the default (`START` in `docs/main.js`).
- Live on GitHub Pages from `docs/` on `main`.

## Decisions
- Vanilla JS on canvas, no dependencies. About 39k points are redrawn each frame, so SVG was ruled out.
- Commit straight to `main`.
- The topology has no rotation relative to the map (exactly a quarter turn from the poster).
- Label sizes are settled in pixels per layout, then blended (`spot()` in `docs/main.js`), so nothing jumps.
- Alliances (settled with the user): all blocs at once as stripes, no picker. Suspended members hatched; observers and partners on hover only. US bilateral allies have their own colour.
- Alliances (our calls): bilateral treaties between countries sharing no other listed pact get one shared colour. Arab League, GCC, AU, EU and SADC defence clauses are not counted as defence pacts. Venezuela and Cuba (Rio Treaty), Armenia (CSTO), New Zealand (US) and Saudi Arabia (BRICS) are hatched. Official pages for ASEAN, Mercosur and BRICS could not be read, so those lists are from Wikipedia.
- Relations (settled with the user): hostile, tense, mixed (solid yellow), good, close. Conflict means state forces clashing, or one striking or fighting on the other's territory without consent; proxy backing does not count. Active ones pulse, except with reduced motion.
- Relations: Saudi Arabia-Yemen is a deliberate exception with a zigzag, treating the Houthis as a party; the hover text says the recognised government sides with Riyadh.
- Rim order on the topology differs from the poster at the user's request: Japan, Taiwan, Philippines beside Sri Lanka (`SPIN` in `build/build.py`). Pieces past the map's left edge are wrapped to its right (`wrap()` in `docs/main.js`).
- Push updates to the live site without asking.
- Relations: the six real borders the poster leaves out (Kaliningrad, Cabinda, Gaza-Egypt, Croatia-Montenegro, Nakhchivan-Turkey) are rated too and appear on the map and globe.

## How the code fits together
- `docs/data.json`: `c[]` countries with `id, name, nb` (neighbour ids), `tl`/`gl` label places, and `r[]` rings. Ring 0 is the main shape. `r.n` is run-length data, three numbers at a time: segment count, neighbour on the real map, neighbour on the topology. 0 is sea, otherwise the position in `c[]` counted from 1; 201 is a disputed area with no country of its own.
- `docs/main.js`: `build()` computes screen positions `X, Y` and the border paths; `paint()` draws backdrop, sea names, fills and glow, borders, zigzags, labels. The halo of active conflicts is on a second canvas (`#pulse`) that CSS fades, so pulsing costs no redraws.
- `build/build.py`: `match()` pairs the main rings, `extra()` folds islands and exclaves onto borders.

## Working locally
`work/` is git-ignored and holds the build inputs (poster, font, Natural Earth, flag SVGs, Python venv). If it is missing, see README for the sources.

    work/venv/bin/python build/seg.py work/poster.jpg work && work/venv/bin/python build/build.py work
    python3 work/check-extras.py                                   # expect an empty list
    python3 -m http.server 8420 --bind 127.0.0.1 -d docs
    node work/shot.mjs "$PWD/work/shots" "$PWD/docs" "$PWD/work/shot-example.mjs"   # headless screenshots
    node work/shot.mjs "$PWD/work/shots" "$PWD/docs" "$PWD/work/check-label-jumps.mjs"   # last run: under 3% per step

## In progress: "Exchanges" overlay
Settled with the user:
- Two switches, Attacks and Support, that work over any colouring.
- Attacks: armed attacks between states that do not share a border, since December 2016, as flying missiles. Neighbours already have the zigzag in Relations.
- Support: major flows only (about 60 to 80), since December 2016. Four kinds, each with its own icon: weapons, military funding, other funding, troops.
- Support to an armed group flies to the territory where the group operates, on a dashed line; hover names the group.
- Data: `docs/exchanges.json`, hand-editable, every entry with a source and date checked. Research brief and raw batches in `work/research/ex/`.
