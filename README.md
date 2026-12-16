# TrailTrak

Live site: https://trail-trak.github.io/ · Repo: https://github.com/Trail-Trak/trail-trak.github.io

San Diego's run clubs and bike groups on one map. TrailTrak shows every named trail, path and
running route in San Diego County, colored by terrain:

- **Off-road** (canyon brown): dirt, gravel, sand, singletrack, fire roads
- **On-road** (sky blue): paved paths, bikeways, boardwalks, promenades

The **Both / Runs / Rides** switch picks what the map and lists show. Under
**Rides**, a second switch picks **All / Mountain / Road**, and trails that allow
bikes get a colored glow: **green** for mountain bikes, **red** for road bikes,
**purple** for trails that suit both. The choice is remembered on the device.

Tap trails to highlight them. The **Trails** tab then lists which clubs meet
on or near them this week, and when. **This week** lists every run and ride by day,
**Clubs** shows each club and how its last refresh went, and **Add a post** reads
a pasted caption or a screenshot (with OCR) and puts the runs on your map.

Each run shows its distance and run-type tags: 🌵 trail, ⏱️ workout, 💜 women,
🏳️‍🌈 LGBTQ+, 🍺 beer after, ☕ coffee after, 🐕 dogs welcome, 🚶 walkers welcome,
🛣️ long run and 🎉 social. Rides can also be 🪨 gravel and 🤝 no-drop. Tags come from each club's profile in
`clubs.json` and from words in their posts.

On the map you can:
- star clubs (☆ on the Clubs tab) and turn on **★ My clubs** to see only
  those clubs; favorites are saved on the device, with no account needed;
- pick **☀️ AM / 🌙 PM** next to the day picker;
- open **Filters** to filter by distance (up to 5K, 3–6 mi, 6+ mi for
  runs; up to 15, 15–30 and 30+ mi for rides) and type.

The search box finds clubs by what they do, too: try "mountain bike", "gravel",
"women bike" or "run club beer".

The map pins, day counts, Trails tab and This week list all use the same
filters.

It is a static site with no build step. Run it locally:

```bash
npm install
npm run serve      # then open http://localhost:8642
```

## How schedules stay fresh

`scripts/refresh.mjs` rebuilds `data/schedule.json` (every run in the next 7
days). A GitHub Action (`.github/workflows/refresh.yml`) runs it every day at
**12:00 AM and 12:00 PM Pacific**, adjusting for daylight time, and commits the
result. An open TrailTrak tab re-checks every 10 minutes and picks up the new
schedule on its own.

For each club in `data/clubs.json` the refresh:

1. reads the club's recent Instagram posts (last 10 days) through the official
   Instagram Graph API, if a token is set (see below);
2. runs **OCR** (tesseract.js) on the post images: flyers, weekly schedule
   graphics, carousel slides;
3. reads the club's website, if it lists one;
4. reads posts you pasted into `data/manual-posts.json`;
5. pulls out days, dates, times, meeting spots, trail names and cancellations
   (`parser.js`), then fills in any day without a fresh post from the club's
   usual schedule.

Each run in the app is labeled with where it came from: Instagram, club site,
added post, or usual schedule.

Run it yourself any time:

```bash
npm run refresh             # all clubs
ONLY=pb-run-club npm run refresh   # one club, prints what it found, writes nothing
NO_OCR=1 npm run refresh    # skip image reading
npm test                    # post-reader checks
```

## Turning on Instagram reading

Instagram doesn't allow scraping, so TrailTrak uses Meta's official
**Business Discovery** API. With your own Instagram professional account, it can
read the public posts of other Business or Creator accounts. Most run clubs use
one of those account types. Personal accounts can't be read; add those clubs'
posts by hand in **Add a post**.

Business Discovery only works through **Instagram API with Facebook Login**,
so the TrailTrak Instagram account needs a linked Facebook Page.

1. **Instagram account.** In the Instagram app, go to Settings → Account type
   and tools → Switch to professional account → **Business**.
2. **Facebook Page.** Create a "TrailTrak" Facebook Page. In Instagram, go to
   Edit profile → Page and connect it.
3. **Business portfolio.** At business.facebook.com, create a business
   portfolio and add the Page and the Instagram account to it.
4. **Developer app.** At developers.facebook.com, create an app (type
   **Business**) connected to that portfolio. Add the **Instagram** product
   and choose "API setup with Facebook Login".
5. **Permissions.** In Tools → Graph API Explorer, pick the app and generate a
   user token with these permissions:
   - `instagram_basic`, `instagram_manage_insights`, `pages_read_engagement`:
     what Business Discovery needs
   - `pages_show_list`: to find your Instagram user ID in step 6
   - `business_management`: needed when your Page access comes through the
     business portfolio
6. **Instagram user ID.** In the Explorer, run
   `me/accounts?fields=name,instagram_business_account`. The
   `instagram_business_account.id` is your `IG_USER_ID`.
7. **Test.** Run
   `{IG_USER_ID}?fields=business_discovery.username(pbrunclub){media.limit(3){caption,timestamp}}`.
   If captions come back, it works.
8. **Token that doesn't expire.** Explorer and long-lived user tokens stop
   working after about 60 days, and the refresh would quietly lose Instagram.
   Instead, in Business settings → Users → **System users**, add an Admin
   system user and assign it the app, the Page and the Instagram account. Then
   click **Generate token** with the step 5 permissions and set the expiry to
   **Never**.
9. **GitHub secrets.** Save both values as repo secrets. Each command asks you
   to paste the value, so it never appears in a file or chat:

   ```bash
   gh secret set IG_ACCESS_TOKEN --repo Trail-Trak/trail-trak.github.io
   gh secret set IG_USER_ID --repo Trail-Trak/trail-trak.github.io
   ```

10. **Run it.** On the Actions tab, choose "Refresh club schedules", then
    "Run workflow". The Clubs tab on the site then shows "✓ Instagram read"
    for each club it could read, and "Instagram error" for clubs on personal
    accounts.

To test from your computer instead, set the two values in your shell and
refresh one club:
`ONLY=pb-run-club IG_ACCESS_TOKEN=… IG_USER_ID=… npm run refresh`.

The app uses only your own token, so Meta's standard access should be enough.
If Meta refuses the Business Discovery calls, submit the app for App Review and
complete business verification.

Until then the app still works from club websites, added posts and usual
schedules. The Clubs tab says Instagram is off.

Meta limits how much an app can ask per hour. The refresh watches Meta's usage
meter and stops before the limit. Clubs it didn't reach keep the runs from
their last read and go first next time, and handles Meta rejects are retried
once a week. Running the refresh by hand several times in an hour can use up
the limit.

## Data files

| File | What it is | Edit it? |
| --- | --- | --- |
| `data/clubs.json` | Run clubs and bike groups (`kind: "bike"`, `bikes: ["road", "mtb"]`), Instagram handles, websites, usual weekly schedule | Yes |
| `data/places.json` | Meeting spots the reader recognizes (names, aliases, coordinates) | Yes |
| `data/manual-posts.json` | Posts pasted by hand (the app's "Copy" button makes the entry) | Yes |
| `data/trails.geojson` | Trails (OSM + City + County + SANDAG) with terrain and bike access | Rebuild with `npm run trails` |
| `data/schedule.json` | This week's runs and rides | Written by the refresh |
| `data/ocr-cache.json` | Text already read from images, so they aren't OCR'd twice | Written by the refresh |

Usual schedules come from club websites and public run-club lists (San Diego
Running Co, SD Ultra Running Friends, Sweatpals, In Motion Events,
LocallyWell) and, for bike groups, the groups' own sites, Biking Is Fun,
Smorgcycle and grouprides.cc. Groups that ride only some weeks have no usual
schedule, so only their posts put rides on the map. `"readSite": false` links to
a website without reading rides from it. Instagram handles were checked against the links those pages use. The guides disagree on some times and
places; `note` in `clubs.json` flags those. Coordinates marked `approx` in
`places.json` are estimates. Check them on the map and fix any that are off.

## Trails and terrain

`npm run trails` builds `data/trails.geojson` from four sources:

1. **OpenStreetMap**: every *named* path, track, bridleway, footway and
   cycleway in San Diego County, plus the unnamed paths inside run-club
   hotspots that OSM leaves unnamed (Balboa Park, Mission Bay, Fiesta Island,
   Lake Murray, Sunset Cliffs, Silver Strand and others, listed in `PARKS`).
2. **City of San Diego Parks & Recreation "Official Park Trails"**: Mission
   Trails, Los Peñasquitos, Tecolote, Rose Canyon, Chollas Lake, Black Mountain
   and more.
3. **County of San Diego Parks & Recreation trails** (hosted by SANDAG):
   county preserves and parks, with a surface field.
4. **SANDAG Bikeways**, Class 1 only: paved bike paths separate from traffic.
   Class 2 and 3 are lanes and routes on streets, so they aren't included.

Where an official trail repeats one already in OSM, it's added only once.
Walkways inside paid attractions (the Zoo, Safari Park, SeaWorld, LEGOLAND)
are left out.

**Terrain:**
- **OSM** uses the `surface` tag. With no surface tag, paths, tracks and
  bridleways count as off-road, and footways and cycleways count as on-road.
- **County trails** marked Asphalt, Concrete or Paved count as on-road. DG,
  Natural and Trail count as off-road.
- **City park trails** count as off-road.

**Bikes** (`bikes` is yes, no or unknown; `ride` is mtb, road or both):
- **OSM** uses the `bicycle` tag; cycleways and trails with an `mtb:scale` allow
  bikes. Where OSM doesn't say, the City, County or SANDAG record for the same
  path fills it in.
- **City**: Hike-Bike and Multi-Use allow bikes; Hike Only and Hike-Equestrian
  don't. **County** has its own yes/no field.
- Bike-legal dirt is mountain, paved is road. Hard-packed dirt, and trails with
  both paved and dirt stretches, are both.
- Trails with no record say "Bikes: not listed, check signs".

The public Overpass server is often busy, so downloaded OSM tiles are cached
in `data/.trail-tiles/`. A run that stops partway picks up where it left off.

Trail data © OpenStreetMap contributors (ODbL), City of San Diego, County of
San Diego, SANDAG. Base map © Esri, HERE, Garmin, OpenStreetMap contributors.

## Hosting

GitHub Pages serves the site from the `main` branch of
`Trail-Trak/trail-trak.github.io`. The refresh Action commits the new
schedule to `main`, so each refresh goes live automatically. To refresh by hand,
open the repo's Actions tab, choose "Refresh club schedules", then "Run workflow".
