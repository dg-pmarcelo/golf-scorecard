# Research: reading green slopes from open data (2026-12-08)

Not planned for implementation. Recorded so the findings aren't lost.

## Short answer

Feasible for many US courses, with real limits. No open golf dataset has green contours. USGS 3DEP 1 m
lidar elevation (public domain, free, no key, CORS open) can show a green's overall tilt (direction and
percent), not subtle breaks or tiers.

## Sources checked

| Source | Resolution / coverage | License | CORS | Key | Notes |
|---|---|---|---|---|---|
| OpenGolfAPI detail (`/api/v1/courses/{id}`) | per-hole `elevation`, `green_polygon` fields | ODbL | yes | none | Fields were empty on every course sampled |
| golfclubxy (`golfclubxy.willconia.com`) | green/tee center points from OSM | ODbL | yes | none | No elevation |
| USGS EPQS (`epqs.nationalmap.gov/v1/json`) | returns 1 m 3DEP, US | public domain | yes | none | 9-13 s per point; one 504 |
| USGS 1 m DEM GeoTIFFs (`prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/`) | 1 m, partial US | public domain | yes, Range requests work | none | ~228 MB tiles; would need a GeoTIFF reader (e.g. geotiff.js). Internal tiling unverified |
| 3DEP ImageServer (`elevation.nationalmap.gov/.../3DEPElevation/ImageServer`) | 1 m | public domain | untested | none | Returned 502 during testing |
| AWS Terrain Tiles (Terrarium) | ~5 m at best | attribution required | yes | none | Too coarse |
| OpenTopography | 1 m | varies | untested | required | Key would be exposed in client code |
| SRTM / Copernicus | 30 m | varies | untested | varies | Too coarse |

## Pebble Beach test (hole 18 green, EPQS, 5x5 grid at 3 m spacing)

Source returned: 1 m 3DEP, acquired 2019. Elevations 8.68-8.98 m over 12 x 12 m: about 1.8 % falling east
and 1.0 % falling south, roughly 2 % toward the south-east. Plausible. 25 requests took 80 s.

## If built later

Fetch once per course when online (TNM Access to find the 1 m tile, then a ~40 x 40 m window per green via
HTTP Range), compute slope per cell inside the green outline, store per green on the phone, show arrows or a
heatmap. Rough effort 3-6 days. Caveats: 1 m resolution, lidar may be years old, greens get rebuilt, US only,
USGS services were flaky during testing. Add the USGS hosts to the CSP `connect-src` and keep them out of the
service worker cache.
