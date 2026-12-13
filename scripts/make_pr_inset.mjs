// Makes data/pr-albers.json: Puerto Rico's 78 municipios, projected into a small inset at the
// bottom right of the 975x610 map, because the Albers USA map file leaves Puerto Rico out.
// Input: counties-10m.json (unprojected, 2023 Census cartographic boundaries, from us-atlas-2023).
// Run:  node scripts/make_pr_inset.mjs <path to counties-10m.json> data/pr-albers.json
// Needs: npm install d3-geo topojson-client topojson-server
import fs from "node:fs";
import { geoMercator } from "d3-geo";
import { feature } from "topojson-client";
import { topology } from "topojson-server";

const [input, output] = process.argv.slice(2);
const us = JSON.parse(fs.readFileSync(input, "utf8"));
const all = feature(us, us.objects.counties);
const pr = { type: "FeatureCollection", features: all.features.filter(f => f.id.startsWith("72")) };

// Fit Puerto Rico into the empty space east of Florida.
const projection = geoMercator().fitExtent([[858, 562], [955, 596]], pr);
const project = ring => ring.map(([x, y]) => projection([x, y]).map(v => Math.round(v * 100) / 100));
for (const f of pr.features) {
  const g = f.geometry;
  if (g.type === "Polygon") g.coordinates = g.coordinates.map(project);
  else g.coordinates = g.coordinates.map(poly => poly.map(project));
}
fs.writeFileSync(output, JSON.stringify(topology({ counties: pr }, 1e5)));
console.log(`Wrote ${pr.features.length} municipios to ${output}`);
