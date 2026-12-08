# Course lookup plan

Goal: on the Card screen, search for a course, pick it, and have the round name and all pars
filled in. Free, no API key, no backend, and the app keeps working offline and when the
lookup service is down.

Status legend: [ ] todo, [x] done.

## Data source: OpenGolfAPI

- https://opengolfapi.org, data repo https://github.com/opengolfapi/data. Free, no key, no signup.
- Browser calls are allowed (`Access-Control-Allow-Origin: *`), so the static site can call it directly.
- License ODbL 1.0: the app must show "Contains data from OpenGolfAPI (opengolfapi.org)".
  Share-alike only applies if we publish a database derived from it; caching courses on the
  phone for personal use is fine.
- Rate limit: the response header says 500 calls/day (README says 1,000), per caller. A round
  uses 2-5 calls.
- Rejected: golfapi.io. It needs a key from sales with unpublished pricing; a key in public client
  code would be exposed; terms forbid sharing data with third parties.

Endpoints (checked 2026-12-08):

| Call | Returns |
|---|---|
| `GET https://api.opengolfapi.org/v1/courses/search?q=TEXT&limit=N` | `{ courses: [{ id, name, course_name, city, state, par, ... }], total }`, max 20 by default |
| `GET https://api.opengolfapi.org/v1/courses/{id}` | `{ id, name, city, state, par, holes, scorecard: [{ hole, par }] }` |
| unknown id | HTTP 404 `{ "error": "Course not found" }` |

What the data looks like in practice:
- Search covers non-US courses too, but most of those have no scorecard (`holes: 0`, empty `scorecard`).
- Some US courses have 9 holes (`scorecard` has 9 entries).
- Search results don't say whether a scorecard exists; only the course fetch does.
- Scorecards have `hole` and `par` only (no handicap index in the data we sampled).

## User experience

On the Card screen, under the round name:

1. A **Find course** button opens a search panel: a text field and a results list.
2. Typing searches after a short pause (300 ms, at least 3 characters), showing up to 10 results
   as "Name, City, ST". Courses you've used before are listed first, and work offline.
3. Tapping a result fetches the course:
   - **18-hole scorecard:** fills the round name and all 18 pars.
   - **9-hole scorecard:** fills holes 1-9 and asks "Play the 9 twice?" to copy pars to 10-18.
   - **No scorecard:** fills the round name only and says pars aren't available for that course.
   - If any pars are already entered, it asks before overwriting them. Scores and other marks are never touched.
4. Errors are plain messages, and manual entry always still works:
   - **Offline:** "Search needs a connection. Saved courses are listed below."
   - **Service down or rate limited:** "Course lookup isn't available right now."
5. A small attribution line under the panel: "Course data: OpenGolfAPI (ODbL)".
6. **Copy pars from your last round here:** when the round name matches an earlier round
   (case-insensitive) that has pars, offer a one-tap copy. Works with no network at all.

## Design

New and changed modules, following the existing layout (see AGENTS.md):

- `js/data/course-api.js`: the only code that talks to OpenGolfAPI.
  `searchCourses(text, { fetch, signal })` and `getCourse(id, { fetch, signal })`. `fetch` is
  injectable for unit tests; `signal` cancels a search when the user keeps typing. 8 s timeout.
  Returns parsed, validated results or throws a `CourseLookupError` with a kind:
  `offline | unavailable | rate-limited | not-found | bad-data`.
- `js/data/course.js`: turns an API response into our own course format and validates it,
  treating it as untrusted input:
  `{ id, name, city, state, source: 'opengolfapi', pars: number[] (9 or 18 entries, 3-6) | null }`.
  Names are trimmed and length-capped; anything malformed becomes `pars: null`, never a crash.
- `js/data/schema.js`:
  - Round gets `course: { id, name, source } | null`. A missing field loads as `null`, so rounds
    saved before this change still load (same approach as `shanks`).
  - Saved courses list: `{ version: 1, courses: Course[] }`, newest first, capped at 50.
- `js/data/store.js`: new key `golf-scorecard:courses` with `loadCourses()` / `saveCourses()`.
- `js/domain/course-fill.js` (pure): `applyCourse(round, course, { repeatNine })` returns the
  new pars plus whether it would overwrite entered pars; `lastParsFor(rounds, name)` finds pars
  from an earlier round with the same name.
- `js/app-state.js`: actions `applyCourse(course, opts)`, `rememberCourse(course)`,
  `copyParsFrom(roundId)`. Same update flow as every other change.
- `js/ui/views/course-search.js`: the search panel (rendered inside the Card view). Builds DOM
  with `el()`/`button()`; course names go in as text only.
- `index.html`: the Card screen gets a container for the panel.
- CSP: add `connect-src 'self' https://api.opengolfapi.org`. Nothing else is allowed out.
- `sw.js`: handles only same-origin requests, so API responses are never cached there (it used to
  cache every GET, which would have grown with each search). Courses are kept in localStorage instead.

## Tests

No test calls the real API. Unit tests inject a fake `fetch`; browser tests intercept
`api.opengolfapi.org` with `page.route` and serve fixture JSON from `tests/fixtures/opengolfapi/`
(trimmed copies of real responses).

- Unit:
  - `course-api`: query encoding, limit, 3-character minimum, timeout, abort, HTTP 404/429/5xx
    and network failure mapped to error kinds.
  - `course`: real 18-hole, 9-hole and no-scorecard responses; malformed pars, extra holes,
    huge or HTML-looking names.
  - `course-fill`: fill 18, fill 9, repeat 9, overwrite detection, scores untouched,
    `lastParsFor` matching.
  - `schema`/`store`: rounds without `course` still load; saved-courses cap and ordering.
- Browser (Chromium and WebKit):
  - search, pick an 18-hole course, and check the name, pars, Out/In totals and Scoring Zone hints;
  - 9-hole course with and without "play twice";
  - a course with no scorecard;
  - the overwrite prompt (accept and decline);
  - offline (`context.setOffline`): saved courses only, with the message;
  - API 500 and 429 messages;
  - typing quickly sends one request (debounce and abort);
  - copy pars from the last round here;
  - attribution shown;
  - CSP still blocks every other outside host;
  - nothing breaks with the API blocked entirely.

## Steps

Each step: `npm test` passes, commit, push to `main`, confirm CI is green.

- [x] 1. Fixtures: save trimmed real responses (18-hole, 9-hole, no scorecard, search, 404).
- [x] 2. `course.js` + `course-api.js` with unit tests (no UI yet).
- [x] 3. Schema/store: `round.course`, saved courses list, with unit tests.
- [x] 4. `course-fill.js` + actions, with unit tests.
- [x] 5. Search panel UI, CSP update, attribution, and browser tests for the main flows.
- [x] 6. Error, offline, overwrite and 9-hole flows, with browser tests.
- [x] 7. "Copy pars from your last round here", with tests.
- [x] 8. Docs: README (feature + attribution), AGENTS.md layout, this plan's checkboxes.
- [x] 9. Checked on the live site in Chromium and WebKit against the real API (Pebble Beach: 18 pars, 36/36). iPhone check is with the owner.

## Open questions

- US only. If you play outside the US, most courses there have no pars in this data set.
- Tees and yardages: the API's detailed endpoint (`/api/v1/courses/{id}`) has more data (tees,
  yardage). Out of scope here; the scorecard only records par.
