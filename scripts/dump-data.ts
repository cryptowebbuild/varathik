// ভাড়াঠিক? — রুট পেজের ডেটা ডাম্প।
// অ্যাপের নিজের হিসাব (computeResults ইত্যাদি) চালিয়ে জনপ্রিয় রুটগুলোর
// ভাড়া JSON আকারে dist/routes-data.json-এ লেখে — যাতে SEO রুট পেজের সংখ্যা
// অ্যাপের সংখ্যার সঙ্গে হুবহু মেলে, আলাদা করে হিসাব করতে না হয়।
// চালানো হয় esbuild দিয়ে বান্ডল করে (package.json-এর build চেইনে আছে)।

import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { PLACES, findPlace } from "../src/data/places";
import { computeResults, transferFareFor } from "../src/lib/fare";
import { BUS_ROUTES, chartFor } from "../src/data/busRoutes";
import { METRO_STATIONS, METRO_SCHEDULE, metroFare } from "../src/data/metro";

// যেসব রুটের আলাদা পেজ হবে (মানুষ সার্চে এভাবেই খোঁজে)
const PAIRS: Array<[string, string]> = [
  ["mirpur-10", "motijheel"],
  ["uttara", "motijheel"],
  ["dhanmondi", "motijheel"],
  ["mirpur-10", "gulistan"],
  ["gabtoli", "motijheel"],
  ["mohammadpur", "motijheel"],
  ["uttara", "farmgate"],
  ["mirpur-10", "farmgate"],
  ["badda", "motijheel"],
  ["jatrabari", "motijheel"],
  ["savar", "motijheel"],
  ["tongi", "motijheel"],
  ["airport", "motijheel"],
  ["dhanmondi", "new-market"],
  ["demra", "motijheel"],
  ["kuril", "motijheel"],
];

// ---------- আরও রুট পেজ: জনপ্রিয় হাবগুলোর জোড়া (সরাসরি বাস বা মেট্রো থাকলেই) ----------
const HUBS = ["mirpur-10", "motijheel", "farmgate", "gulistan", "uttara", "dhanmondi", "mohammadpur",
  "gabtoli", "jatrabari", "badda", "kuril", "airport", "new-market", "shahbag", "mirpur-1",
  "savar", "tongi", "banani", "mohakhali", "azimpur", "sayedabad", "demra", "khilgaon", "rampura"];
const seenPair = new Set(PAIRS.map(([a, b]) => `${a}>${b}`));
const extraPairs: Array<[string, string]> = [];
for (const a of HUBS) {
  for (const b of HUBS) {
    if (a === b || seenPair.has(`${a}>${b}`) || seenPair.has(`${b}>${a}`)) continue;
    const res = computeResults(a, b);
    const hasDirectBus = (res.find((r) => r.mode === "bus")?.buses?.length ?? 0) > 0;
    const hasMetro = res.some((r) => r.mode === "metro");
    if (!hasDirectBus && !hasMetro) continue;
    seenPair.add(`${a}>${b}`);
    extraPairs.push([a, b]);
  }
}
const ALL_PAIRS: Array<[string, string]> = [...PAIRS, ...extraPairs].slice(0, 60);

const valid = new Set(PLACES.map((p) => p.id));
const routes = [];

for (const [fromId, toId] of ALL_PAIRS) {
  if (!valid.has(fromId) || !valid.has(toId)) {
    console.warn("skip (unknown place):", fromId, toId);
    continue;
  }
  const from = findPlace(fromId)!;
  const to = findPlace(toId)!;
  const results = computeResults(fromId, toId);
  const bus = results.find((r) => r.mode === "bus");
  const transfer = transferFareFor(fromId, toId);

  routes.push({
    slug: `${fromId}-to-${toId}`,
    fromId,
    toId,
    fromBn: from.bn,
    toBn: to.bn,
    fromEn: from.en,
    toEn: to.en,
    modes: results.map((r) => ({
      mode: r.mode,
      titleBn: r.titleBn,
      fare: r.fare,
      fareNote: r.fareNote ?? null,
      km: Math.round(r.km * 10) / 10,
      minutes: r.minutes,
      official: r.official,
      detailBn: r.detailBn,
    })),
    buses: (bus?.buses ?? []).map((b) => ({
      nameBn: b.route.nameBn,
      examples: b.route.examples,
      km: Math.round(b.km * 10) / 10,
      fare: Math.max(10, Math.round(b.km * 2.7)),
      stopsBn: b.directionStops.map((id) => findPlace(id)!.bn),
    })),
    transfer: transfer
      ? {
          firstRouteBn: transfer.firstRouteBn,
          secondRouteBn: transfer.secondRouteBn,
          transferBn: transfer.transferBn,
          fareFirst: transfer.fareFirst,
          fareSecond: transfer.fareSecond,
          totalFare: transfer.totalFare,
        }
      : null,
    cheapest: results.length
      ? { titleBn: results[0].titleBn, fare: results[0].fare }
      : null,
    monthlyCheapest: results.length ? results[0].fare * 2 * 26 : null,
  });
}

// আউটপুট পাথ প্রজেক্ট রুট (cwd) থেকে — বান্ডল যেখানেই থাকুক, ফল dist/-এই যাবে
const distDir = join(process.cwd(), "dist");
mkdirSync(distDir, { recursive: true });
writeFileSync(join(distDir, "routes-data.json"), JSON.stringify(routes, null, 1));
console.log(`routes-data: ${routes.length} routes dumped`);

// ---------- বাস করিডর পেজের ডেটা (প্রতিটা রুটের পূর্ণ স্টপ-চার্ট) ----------
const corridors = BUS_ROUTES.map((route) => {
  const totalKm = Math.round(route.segmentKm.reduce((x, y) => x + y, 0) * 10) / 10;
  const chart = chartFor({ route, km: totalKm, fromIdx: 0, toIdx: route.stops.length - 1, directionStops: route.stops });
  return {
    slug: route.id,
    nameBn: route.nameBn,
    examples: route.examples,
    totalKm,
    firstId: route.stops[0],
    lastId: route.stops[route.stops.length - 1],
    firstBn: findPlace(route.stops[0])!.bn,
    lastBn: findPlace(route.stops[route.stops.length - 1])!.bn,
    stopsBn: route.stops.map((id) => findPlace(id)!.bn),
    stops: route.stops,
    chart: chart.map((row) => ({
      stopBn: findPlace(row.stopId)!.bn,
      km: Math.round(row.km * 10) / 10,
      fare: row.fare,
    })),
  };
});
writeFileSync(join(distDir, "corridors-data.json"), JSON.stringify(corridors, null, 1));
console.log(`corridors-data: ${corridors.length} corridors dumped`);

// ---------- মেট্রো স্টেশন পেজের ডেটা (সব স্টেশনের ভাড়া + কাছের এলাকা) ----------
const stations = METRO_STATIONS.map((st) => {
  const fares = METRO_STATIONS.filter((o) => o.id !== st.id).map((o) => {
    const f = metroFare(st.id, o.id)!;
    return { toBn: o.bn, km: f.km, fare: f.fare, cardFare: Math.round(f.fare * 0.9) };
  });
  const assigned = PLACES.filter((pl) => pl.metro === st.id).map((pl) => pl.bn);
  return { id: st.id, bn: st.bn, en: st.en, kmFromStart: st.kmFromStart, fares, assigned, scheduleBn: METRO_SCHEDULE.bn };
});
writeFileSync(join(distDir, "stations-data.json"), JSON.stringify(stations, null, 1));
console.log(`stations-data: ${stations.length} stations dumped`);
