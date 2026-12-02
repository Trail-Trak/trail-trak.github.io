// Checks the post reader against realistic captions.  npm test
import { readFileSync } from "node:fs";
import { buildMatchers, parsePost, distanceIn, distanceRange, tagsIn, cleanOcrText, mergeSameRuns } from "../parser.js";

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
dec("November Project caption", "WEDNESDAY, December 2nd • 6:29AM Bea Evanson Fountain, Balboa Park. Free, all fitness levels", ["2026-12-02 06:29 Balboa Park"]);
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

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
