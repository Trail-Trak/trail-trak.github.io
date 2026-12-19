// Checks the post reader against realistic captions.  npm test
import { readFileSync } from "node:fs";
import { buildMatchers, parsePost, distanceIn, distanceRange, tagsIn, cleanOcrText, mergeSameRuns, bikesIn, cleanPlace } from "../parser.js";

const places = JSON.parse(readFileSync("data/places.json", "utf8")).places;
// A fixed sample, so the tests don't change when the trail data is rebuilt
const trails = [{ id: "t1", name: "Rose Canyon Trail", center: [32.84, -117.22] }];
const matchers = buildMatchers(places, trails);

// Saturday Nov 14 2026, posted at noon Pacific
const postedAt = "2026-11-14T20:00:00Z";
const today = "2026-11-14";
let pass = 0, fail = 0;
function check(label, text, expect) {
  const ev = parsePost({ text, postedAt, today, matchers });
  const got = ev.map((e) => `${e.date} ${e.time ?? e.when ?? "?"} ${e.place?.name ?? "?"}${e.cancelled ? " CANCELLED" : ""}`);
  const ok = JSON.stringify(got) === JSON.stringify(expect);
  ok ? pass++ : fail++;
  console.log(`${ok ? "PASS" : "FAIL"} ${label}${ok ? "" : `\n   expected ${JSON.stringify(expect)}\n   got      ${JSON.stringify(got)}`}`);
}

check("single run with emoji pin", "Sunday long run 🏃‍♀️ 8:30am\n📍 Fiesta Island\n10 miles, all paces welcome!",
  ["2026-11-15 08:30 Fiesta Island"]);
check("weekly flyer lines", "THIS WEEK\nMON 11/16 6PM BONITA COVE 5K\nWED 11/18 6:15PM Morley Field\nSAT 11/21 7AM Cowles Mountain",
  ["2026-11-16 18:00 Bonita Cove", "2026-11-18 18:15 Morley Field"]);
check("two days, one time and place", "Join us Tues & Thurs at 6pm at Balboa Park at 6th and Laurel!",
  ["2026-11-17 18:00 Balboa Park at 6th & Laurel", "2026-11-19 18:00 Balboa Park at 6th & Laurel"]);
check("tonight", "Tonight! 6-7pm we meet at the Waterfront Park fountains", ["2026-11-14 18:00 Waterfront Park"]);
check("cancellation", "Heads up: Tuesday's run is CANCELLED due to rain. See you Thursday 6pm at Thorn Brewing",
  ["2026-11-17 ? ? CANCELLED", "2026-11-19 18:00 Thorn Brewing North Park"]);
check("recap is not an invite", "What a run this morning at Mission Trails! Thanks everyone 🙌", []);
check("recurring plural", "We run Wednesdays 6pm from Seek Beer, 5K & 10K", ["2026-11-18 18:00 Seek Beer Co."]);
check("trail name", "Saturday trail day: 7am, Rose Canyon Trail out and back", ["2026-11-14 07:00 Rose Canyon Trail"]);
check("ordinary words are not days", "the sun was out and we sat down for coffee at 9am", []);
check("place earlier in the sentence wins over the next sentence", "Beginning March 10, we meet at 6th Avenue & Laurel Street at 6 pm on Tuesday and Thursdays. Free parking in Balboa Park begins at 6 pm.",
  ["2026-11-17 18:00 Balboa Park at 6th & Laurel", "2026-11-19 18:00 Balboa Park at 6th & Laurel"]);
check("old blog dates are ignored", "Sat, 31 Oct 2026 04:00 AM\nSDTC Metro - Fall 2026 Track", []);
check("short times like 10a", "Saturdays at 10a. Rain or shine. South O Brewing", ["2026-11-14 10:00 South O Brewing"]);
check("tomorrow morning", "See you tomorrow morning 6:30 at the Star of India", ["2026-11-15 06:30 Star of India"]);

function eq(label, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  ok ? pass++ : fail++;
  console.log(`${ok ? "PASS" : "FAIL"} ${label}${ok ? "" : `\n   expected ${JSON.stringify(want)}\n   got      ${JSON.stringify(got)}`}`);
}
eq("distance range", distanceIn("easy 3-5 miles, all paces"), "3–5 mi");
eq("distance 5K/10K", distanceIn("choose the 5k or 10K"), "5K / 10K");
eq("distance six-mile", distanceIn("a 6-mile loop"), "6 mi");
eq("no distance in a time", distanceIn("meet at 6:30pm"), null);
eq("range of 5K/10K", distanceRange("5K / 10K").map((x) => +x.toFixed(1)), [3.1, 6.2]);
eq("range of 4 or 6 mi", distanceRange("4 or 6 mi along Sunset Cliffs"), [4, 6]);
eq("range of 3–5 mi", distanceRange("3–5 mi"), [3, 5]);
eq("tags", tagsIn("Trail run then beers at the taproom, dogs welcome! All paces"), ["trail", "beer", "dogs", "social"]);
eq("trailhead is not a trail tag", tagsIn("meet at the trailhead"), []);

// ---- From the first real Instagram run (Dec 1 2026, a Tuesday): what went wrong, and what went right ----
const dec = (label, text, expect, opts = {}) => {
  const ev = parsePost({ text, postedAt: "2026-12-01T18:00:00Z", today: "2026-12-01", matchers, needTime: true, ...opts });
  eq(label, ev.map((e) => `${e.date} ${e.time ?? e.when ?? "?"} ${e.place?.name ?? "?"}${e.cancelled ? " CANCELLED" : ""}`), expect);
};
const photoNoise = "PA a CE ET el PE Thm Ra eS Ts TR Ra eT SHE TUE ne Re a RE » Et IL 1\nASA WEE SR LLR FY VF Sul) Col AT fg BED x Sat £9 0s 3 pr 0 JN LG ESTE\n-— ar’ i Fri Tp » v A eS 4 [3 NE Sg + IRA] NA I SpA) 7”. re ts) a 3 X";
eq("OCR noise from a photo is dropped", cleanOcrText(photoNoise), "");
dec("OCR noise gives no runs", cleanOcrText(photoNoise), []);
const flyer = "THIS WEEK\nTUESDAY 12/1 6PM\nRose Canyon Trail\nTHURSDAY 12/3 5:30AM\nCowles Mountain";
eq("clean flyer text is kept whole", cleanOcrText(flyer), flyer);
dec("a 2 AM time is ignored", "Sat 2a meet at Fiesta Island", []);
dec("calendar grid without times gives no runs", cleanOcrText("Sun Mon Tue Wed Thu Fri Sat\n01 02 03 04 05 06 07\nCarlsbad O'side Run"), []);
dec("'sad to cancel' is a cancellation", "We’re quite sad to cancel our first December run tomorrow (Wednesday) due to the rain.", ["2026-12-02 ? ? CANCELLED"]);
dec("November Project caption", "WEDNESDAY, December 2nd • 6:29AM Bea Evanson Fountain, Balboa Park. Free, all fitness levels", ["2026-12-02 06:29 Bea Evenson Fountain"]);
dec("'tonight' counts as a time", "See you tonight for Track at UCSD", ["2026-12-01 evening UCSD Triton Track"]);
dec("PB Run Club caption with 8:30a", "Saturday 5K\nSt. Paul’s – 1376 Felspar St \\ 8:30a\nDistance \\ 5K", ["2026-12-05 08:30 1376 Felspar St"]);

// Caption and image of one Santa Mujeres post: same run, only the caption names the place
const capRun = { date: "2026-12-03", time: "18:00", cancelled: false, place: { name: "Balboa Park" }, tags: ["walkers"], trailIds: ["t488"] };
const imgRun = { date: "2026-12-03", time: "18:00", cancelled: false, place: null, tags: ["social"], trailIds: [] };
const other = { date: "2026-12-03", time: "18:00", cancelled: false, place: { name: "Oceanside Pier" }, tags: [], trailIds: [] };
const show = (rs) => rs.map((r) => `${r.date} ${r.time} ${r.place?.name ?? "?"} [${r.tags.join(",")}]`);
eq("caption + image of one run make one run", show(mergeSameRuns([capRun, imgRun])), ["2026-12-03 18:00 Balboa Park [walkers,social]"]);
eq("place-less copy first still takes the place", show(mergeSameRuns([imgRun, capRun])), ["2026-12-03 18:00 Balboa Park [social,walkers]"]);
eq("same time, different places stay apart", show(mergeSameRuns([capRun, other])).length, 2);

// ---- Bike groups (wording from their own posts and sites, Dec 2026). Today is Tuesday Dec 15. ----
const ride = (label, text, expect, opts = {}) => {
  const ev = parsePost({ text, postedAt: "2026-12-15T18:00:00Z", today: "2026-12-15", matchers, needTime: true, kind: "bike", ...opts });
  eq(label, ev.map((e) => `${e.date} ${e.time ?? e.when ?? "?"} ${e.place?.name ?? "?"}${e.cancelled ? " CANCELLED" : ""}`), expect);
};
ride("ride: meet and roll times", "Pretzel Gate! Meet every Wednesday at 6:00PM at Original 40, roll at 6:05PM, 23ish miles.", ["2026-12-16 18:00 Original 40 Brewing"]);
ride("ride: 9 sharp", "Sunday ride from Dark Horse CV, group rolls out at 9 SHARP", ["2026-12-20 09:00 Dark Horse Coffee Chula Vista"]);
ride("ride: 8:20:am", "Dec 19th 8:20:am Swami's World Famous Cadence Cyclery Sat Ride", ["2026-12-19 08:20 Cadence Cyclery Encinitas"], { strict: true });
ride("ride: next week's Sunday stays next week", "Dec 20th 8:00:am Swami's Sunday – Camino del Rey\nDec 27th 8:00:am Swamis Sunday – Coronado", ["2026-12-20 08:00 ?"], { strict: true });
ride("ride: START line beats the route name", "Dec 19: Black Mountain Open Space Loop\n42 / 2500 route\nSTART: Solana Beach Train Station\n8:30 AM", ["2026-12-19 08:30 Solana Beach Train Station"], { strict: true });
ride("ride: military time", "Saturday ride rolls at 0830 from UC Cyclery", ["2026-12-19 08:30 UC Cyclery, La Jolla"]);
ride("ride: bare 8:30 is morning", "Saturday, 8:30 at UC Cyclery", ["2026-12-19 08:30 UC Cyclery, La Jolla"]);
ride("ride: night ride without pm", "Thursday night ride, 7:30 at Golden Hill Park", ["2026-12-17 19:30 Golden Hill Park"]);
ride("ride: full moon, bring lights", "Full moon ride Sunday 7:00, Golden Hill Park. Bring lights!", ["2026-12-20 19:00 Golden Hill Park"]);
ride("ride: No Hands Wednesday at 8:00", "No Hands Wednesday, 8:00 at 3426 Adams", ["2026-12-16 20:00 Blind Lady Ale House"], { usualTimes: [{ dow: 3, time: "20:00" }] });
ride("ride: usual time settles am or pm", "Saturday 9:00, Best Pizza and Brew", ["2026-12-19 09:00 Best Pizza and Brew, Cardiff"], { home: [33.02, -117.28], usualTimes: [{ dow: 6, time: "09:00" }] });
ride("ride: a repair kit is not a repair clinic", "Saturday ride 8am from Cadence Cyclery, bring a tube and repair kit", ["2026-12-19 08:00 Cadence Cyclery Encinitas"]);
ride("ride: class 1 e-bikes, world-class views", "Saturday 8am at UC Cyclery. Class 1 e-bikes welcome, world-class views", ["2026-12-19 08:00 UC Cyclery, La Jolla"]);
ride("ride: cadence is pedaling speed", "Saturday 8am, high cadence drills on the hills. No drop!", ["2026-12-19 08:00 ?"]);
ride("ride: an address is not a time", "Thursday 5:30pm, meet at 0.5 mi past 1520 J St, Ale Tales", ["2026-12-17 17:30 Ale Tales Taproom"]);
ride("ride: no ride is a cancellation", "Rain in the forecast. No ride this Thursday!", ["2026-12-17 ? ? CANCELLED"]);
ride("ride: classes are not rides", "City Cycling class Saturday 9:00 AM, La Mesa. Classroom time and parking lot drills.", []);
ride("ride: group ride at a class series still counts", "Group ride Saturday 9am from Bikeway Village after our repair clinic", ["2026-12-19 09:00 Bikeway Village, Imperial Beach"]);
ride("ride: same name, nearer branch (Cardiff)", "Thunder Thursday, 5:15pm Best Pizza and Brew", ["2026-12-17 17:15 Best Pizza and Brew, Cardiff"], { home: [33.02, -117.28] });
ride("ride: same name, nearer branch (Clairemont)", "Thursday, 5:15pm Best Pizza and Brew", ["2026-12-17 17:15 Best Pizza and Brew, Clairemont"], { home: [32.8, -117.2] });
eq("bikes: mountain", bikesIn("Beginner MTB ride on singletrack"), ["mtb"]);
eq("bikes: gravel suits both", bikesIn("Thursday night gravel ride"), ["road", "mtb"]);
eq("bikes: not said", bikesIn("Social ride, all bikes welcome"), null);
eq("ride tags leave out run-only tags", tagsIn("No-drop gravel ride, 50 miles of trails, then beers", "bike"), ["beer", "gravel", "nodrop"]);
eq("run tags leave out ride tags", tagsIn("gravel trail run", "run"), ["trail"]);

// ---- Messy places from the Dec 18 refresh ----
const shop = places.find((p) => p.name === "Adams Avenue Bicycles");
const xmas = "Meet at the shop on Christmas Eve Eve (12/23) around 5pm for some pre-hangs followed by a slow party pace neighborhood stroll to check out some lights.";
ride("ride: 'the shop' is the club's shop", xmas, ["2026-12-23 17:00 Adams Avenue Bicycles"], { shop, postedAt: "2026-12-18T18:00:00Z", today: "2026-12-18" });
ride("ride: 'the shop' without a known shop gives no place", xmas, ["2026-12-23 17:00 ?"], { postedAt: "2026-12-18T18:00:00Z", today: "2026-12-18" });
ride("a time is not a place", "Friday happy hour run! Meet at 6pm, and all ages and abilities are invited", ["2026-12-18 18:00 ?"], { kind: "run" });
ride("a club trip to Honolulu stays off the map", "Saturday, Dec. 19 at 7 AM\n📍 Victoria Ward Park (in front of Dean & Deluca)", [], { kind: "run" });
for (const [raw, want] of [["Good Source Coffee", "Good Source Coffee"], ["Cafe by the Bay on Saturday at 8am", "Cafe by the Bay"], ["Bar on Fifth at 6pm", "Bar on Fifth"], ["our usual spot", ""],
  ["The Corner Bakery, 7:30am sharp", "The Corner Bakery"], ["Pier 5 at 5th Street", "Pier 5 at 5th Street"], ["Park for a quick 5K", "Park"], ["Sunset Park", "Sunset Park"]])
  eq(`place text: ${raw}`, cleanPlace(raw), want);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
