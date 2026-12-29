# Map extract

`around-the-clinic.geojson` is the chart map's OpenStreetMap extract around the clinic's pin (`clinic.pin` in `../practice.yaml`): roads by class, building blocks, parks, water, metro stations, the crossing the way starts from, the way from there to the gate, and the gate. It is made once, by hand, with `node scripts/make-map.mjs` (one anonymous bounding-box read of the public Overpass service; nothing about the practice is sent) and drawn by `src/components/art/ChartMap.astro` (its geometry in `chart-map.ts`) at build or server time. Map data © OpenStreetMap contributors (ODbL).

Nothing in it is set by hand:

- The crossing is the one named right before the word "crossing" in `clinic.landmark.en` of `../practice.yaml`, found by that name in the data.
- The way is worked out on the road network the way traffic runs, and `meta.routeMetres` holds its length.
- `meta.view` is how far the extract reaches around the pin, in metres.

A new pin or another landmark means running the script again. The drawing says when the pin has moved away from the extract (`stale` in `chart-map.ts`), and `tests/logic/figures/chart-map.test.ts` fails until it is run. Then look at Visit us and Home on a laptop and a phone: the names of the crossing, the road and the metro station are written in `visit:map` and `visit:head.metro`, and their places on the drawing were chosen for this extract.
