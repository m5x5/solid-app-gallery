// What every step of every journey does to the pod, in one file for the views that compare apps (src/pages/ideas):
//   JOURNEYS_BASE=<the journeys folder, with a slash at the end> node scripts/journey-actions.mjs → public/journey-actions.json
// Read from the *.ujg.jsonld, *.requests.ttl and *.screenshots.json next to index.ttl. Run again after journeys change.
import { writeFileSync } from "node:fs";
import { Parser, Store } from "n3";
import { projectJourneyGraph } from "@journey-viewer/ujg-jsonld";

const BASE = process.env.JOURNEYS_BASE;
if (!BASE) throw new Error("Set JOURNEYS_BASE");
const SDO = "http://schema.org/", DCT = "http://purl.org/dc/terms/", SH = "http://www.w3.org/ns/shacl#";
const get = async (url, accept) => {
  const r = await fetch(url, { headers: { Accept: accept } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.text();
};
const parse = (text, url) => new Store(new Parser({ baseIRI: url }).parse(text));
const index = parse(await get(`${BASE}index.ttl`, "text/turtle"), `${BASE}index.ttl`);
// A journey can be about two entries of the same app: the public catalog's address counts, not that of a project list.
const seenDocs = new Set();
const local = (q) => Number(q.object.value.startsWith("urn:asana:"));
const docs = index.getQuads(null, SDO + "about", null, null).sort((a, b) => local(a) - local(b)).filter((q) => /\.ujg\.json(ld)?$/.test(q.subject.value) && !seenDocs.has(q.subject.value) && seenDocs.add(q.subject.value));

const apps = await Promise.all(
  docs.map(async ({ subject, object }) => {
    const url = subject.value, stem = url.replace(/\.ujg\.json(ld)?$/, "");
    const [doc, ttl, shots] = await Promise.all([get(url, "application/ld+json, application/json"), get(`${stem}.requests.ttl`, "text/turtle"), get(`${stem}.screenshots.json`, "application/json")]);
    if (!doc || !ttl) return null;
    const graph = projectJourneyGraph(JSON.parse(doc)), store = parse(ttl, `${stem}.requests.ttl`), pictures = shots ? JSON.parse(shots) : {};
    const one = (s, p) => store.getObjects(s, p, null)[0];
    // The classes a request carries: its shape's own and those of the shapes nested in it.
    const classes = (shape, seen = new Set()) => {
      if (!shape || seen.has(shape.value)) return [];
      seen.add(shape.value);
      return [
        ...store.getObjects(shape, SH + "targetClass", null).map((c) => c.value.replace("https://schema.org/", SDO)),
        ...store.getObjects(shape, SH + "property", null).flatMap((p) => classes(one(p, SH + "node"), seen)),
      ];
    };
    const effects = (id) =>
      store
        .getObjects(id, SDO + "potentialAction", null)
        .sort((a, b) => Number(one(a, SDO + "position")?.value) - Number(one(b, SDO + "position")?.value))
        .flatMap((a) => {
          const t = one(a, SDO + "target"), method = one(t, SDO + "httpMethod")?.value ?? "", at = one(t, SDO + "urlTemplate")?.value ?? "";
          return { method, at, why: one(a, DCT + "description")?.value ?? one(a, SDO + "description")?.value ?? "", types: [...new Set(classes(one(a, DCT + "conformsTo")))] };
        });
    const picture = (id) => pictures[`${id}-surface`];
    const states = new Map(graph.states.map((s) => [s.id, s]));
    const partOf = new Map(graph.journeys.flatMap((j) => j.states.map((s) => [s.id, j.label])));
    const actions = [
      ...graph.states.map((s) => ({ step: s.id, part: partOf.get(s.id), label: s.label, picture: picture(s.id), does: effects(s.id) })),
      ...graph.transitions.map((t) => ({ step: t.from, part: partOf.get(t.from), to: states.has(t.to) ? t.to : undefined, label: t.label, picture: picture(t.from) ?? picture(t.to), does: effects(t.id) })),
    ].filter((a) => a.does.length);
    return { app: object.value, pictures: stem.replace(/[^/]*$/, ""), actions };
  })
);
const out = apps.filter(Boolean);
writeFileSync("public/journey-actions.json", JSON.stringify(out));
console.log(out.length, "apps,", out.reduce((n, a) => n + a.actions.length, 0), "steps and actions with requests");
