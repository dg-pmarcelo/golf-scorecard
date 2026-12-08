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

## Step 1 test: Vista Valencia Golf Course, Santa Clarita CA (2026-12-08)

Green positions from golfclubxy (OSM way 305643538): holes 10-18 only. Their pars match the
Executive course's back nine in OpenGolfAPI. The front nine and the 9-hole Par 3 course are missing,
and golfclubxy warns that tees are estimated (20-40 m).

Elevation: USGS 1 m DEM `CA_LosAngeles_B23` (published 2025, 355 MB file, 512 x 512 internal tiles,
UTM 11N), read with geotiff.js by HTTP Range. Slope = least-squares plane over the pixels within 8 m of
each green center; direction is relative to the tee-to-green line.

| Hole | Par | Slope | Falls toward | Roughness (cm) |
|---|---|---|---|---|
| 10 | 4 | 1.7% | front-left | 5.6 |
| 11 | 3 | 4.9% | right | 4.5 |
| 12 | 3 | 3.8% | front-right | 8.2 |
| 13 | 3 | 4.3% | front-left | 4.6 |
| 14 | 3 | 1.1% | front-left | 4.7 |
| 15 | 4 | 2.9% | front | 5.3 |
| 16 | 4 | 2.6% | front | 6.8 |
| 17 | 3 | 1.5% | front-right | 2.8 |
| 18 | 3 | 1.3% | right | 3.9 |

Checks:
- An independent 2016 lidar survey gives the same tilt: slopes within 0.8 points, direction within
  1-10 degrees, center elevation within 6 cm (13 m radius run).
- The USGS point service (EPQS) agrees with the file within 2-6 cm at 3 green centers.
- A 13 m circle spilled off the smaller greens (hole 12 roughness 32 cm, slope 5.9%); 8 m keeps
  roughness at 3-8 cm, which is what a smooth putting surface looks like.
- Browser: works in Chromium (1.5 s) and WebKit (5.7 s) for 9 greens, no CORS errors, 17 requests,
  5.3 MB (about 600 KB per green; one compressed 512 x 512 tile each).

Not verified: that each golfclubxy green point is on the putting surface (the low roughness suggests
it is), and real green shapes (no outlines available). On very flat greens (about 1%) the direction is
unstable (hole 18 moved 22 degrees between the 13 m and 8 m runs). Short holes are sensitive to the
estimated tee position when describing "front/back".

Cost notes: geotiff.js is 540 KB (200 KB gzipped), about 7 times the app's own code (30 KB gzipped);
it would only be loaded while downloading green data. proj4 isn't needed (UTM conversion is a short
formula).
