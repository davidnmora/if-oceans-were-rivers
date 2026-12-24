# Progress and handoff

Source of truth between sessions. Update at the end of each phase.

## Done
- Poster vectorised, turned north-up, matched to Natural Earth; morphs between topology, Equal Earth and globe.
- Fills: poster green, continents, flags. Sea names. Hover lists neighbours. About panel lists changes from the poster.
- Alliances colouring: striped by bloc, hatched where suspended or disputed, with a key and memberships on hover. Data in `docs/alliances.json` (checked 2026-12-24).
- Live on GitHub Pages from `docs/` on `main`.

## Decisions
- Vanilla JS on canvas, no dependencies. About 39k points are redrawn each frame, so SVG was ruled out.
- Commit straight to `main`.
- The topology has no rotation relative to the map (exactly a quarter turn from the poster).
- Label sizes are settled in pixels per layout, then blended (`spot()` in `docs/main.js`), so nothing jumps.
- Alliances (settled with the user): all blocs at once as stripes, no picker. Suspended members hatched; observers and partners on hover only. US bilateral allies have their own colour.
- Alliances (our calls): bilateral treaties between countries sharing no other listed pact get one shared colour. Arab League, GCC, AU, EU and SADC defence clauses are not counted as defence pacts. Venezuela and Cuba (Rio Treaty), Armenia (CSTO), New Zealand (US) and Saudi Arabia (BRICS) are hatched. Official pages for ASEAN, Mercosur and BRICS could not be read, so those lists are from Wikipedia.

## How the code fits together
- `docs/data.json`: `c[]` countries with `id, name, nb` (neighbour ids), `tl`/`gl` label places, and `r[]` rings. Ring 0 is the main shape. `r.b` holds one digit per segment: bit 1 = land border on the real map, bit 2 = land border on the topology.
- `docs/main.js`: `build()` computes screen positions `X, Y` and the border paths; `paint()` draws backdrop, sea names, fills, borders, labels.
- `build/build.py`: `match()` pairs the main rings, `extra()` folds islands and exclaves onto borders.

## Working locally
`work/` is git-ignored and holds the build inputs (poster, font, Natural Earth, flag SVGs, Python venv). If it is missing, see README for the sources.

    work/venv/bin/python build/seg.py work/poster.jpg work && work/venv/bin/python build/build.py work
    python3 work/check-extras.py                                   # expect an empty list
    python3 -m http.server 8420 --bind 127.0.0.1 -d docs
    node work/shot.mjs "$PWD/work/shots" "$PWD/docs" "$PWD/work/shot-example.mjs"   # headless screenshots
    node work/shot.mjs "$PWD/work/shots" "$PWD/docs" "$PWD/work/check-label-jumps.mjs"   # last run: under 3% per step

## Next: "Relations" colouring
Request: a new colouring where shared borders glow. Red smear for tension or political/military rivalry, green for positive regard, in-between colours where it is mixed or ambiguous. Something special for bordering countries that are in, or recently had, armed conflict with each other.

Known facts:
- There are 318 bordering pairs on the topology (from `nb`).
- The data does not record which neighbour a segment faces. `build.py` knows it (the run's neighbour name) but drops it to a land/sea bit, so it must be exported per segment for a pair to be coloured.
- France-French Guiana is one country and needs no rating. France-UK and Malaysia-Singapore are fixed crossings, not land borders, and exist only on the topology.

Agreed with the user:
- Lean on official sources wherever possible: treaty texts, UN documents, government and alliance sites, court rulings. Use established conflict datasets (for example UCDP) for armed conflict. Where no official source rates a relationship, use a researched judgement and label it as one.
- Every rating carries a source, a one-line reason and the date checked.
- "Recent" armed conflict means active now or within the last 10 years, with the years shown on hover.
- Mark armed conflict with something besides colour, such as a jagged or pulsing border (still when reduced motion is on).

Suggested steps:
1. Settle the rating scale with the user (how many levels, and how mixed cases look).
2. Research all 318 pairs with web sources, not memory. Store them in a hand-editable file: pair, rating, armed conflict (yes/no, years), one-line reason, source, date checked.
3. Export the neighbour per segment and check that every pair resolves to a drawn border.
4. Draw the glow clipped inside each country so it hugs the border, and add a distinct treatment for conflict that does not rely on colour alone (red/green colour blindness). Check frame time during morphs.
5. Show the reason and date on hover, and add a legend and an About note saying these are dated judgements.
