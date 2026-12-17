# Map extract

`around-the-clinic.geojson` is the chart map's OpenStreetMap extract around the clinic's pin (`clinic.pin` in `../practice.yaml`): roads by class, building blocks, parks, water, the route from the landmark to the door, the landmark and the door. It is made once, by hand, with `node scripts/make-map.mjs` (one anonymous bounding-box read of the public Overpass service; nothing about the practice is sent) and drawn by `src/components/art/ChartMap.astro` at build or server time. A new pin means running the script again. Map data © OpenStreetMap contributors (ODbL).
