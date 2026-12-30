// The fields behind the requests in public/journey-actions.json: per app its shapes (class, fields, datatype, how often)
// and which request uses which shape, for "Same kind of data" on /ideas and in an app's Data tab.
//   JOURNEYS_BASE=<the journeys folder, with a slash at the end> node scripts/journey-shapes.mjs
//     → public/journey-shapes.json, and src/pages/ideas/apps-with-data.json (only the apps' ids)
// Read from the *.requests.ttl next to index.ttl. Run it together with journey-actions.mjs.
// Addresses stay as the app writes them: http://schema.org/ and https://schema.org/ are two different things to a program.
import { writeFileSync } from "node:fs";
import { Parser, Store } from "n3";

const BASE = process.env.JOURNEYS_BASE;
if (!BASE) throw new Error("Set JOURNEYS_BASE");
const SDO = "http://schema.org/", DCT = "http://purl.org/dc/terms/", SH = "http://www.w3.org/ns/shacl#";
const read = async (url) => {
  const r = await fetch(url, { headers: { Accept: "text/turtle" } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return new Store(new Parser({ baseIRI: url }).parse(await r.text()));
};
const index = await read(`${BASE}index.ttl`);
// As in journey-actions.mjs: one app per journey, the public catalog's address first.
const seen = new Set(), local = (q) => Number(q.object.value.startsWith("urn:asana:"));
const docs = index
  .getQuads(null, SDO + "about", null, null)
  .sort((a, b) => local(a) - local(b))
  .filter((q) => /\.ujg\.json(ld)?$/.test(q.subject.value) && !seen.has(q.subject.value) && seen.add(q.subject.value));

const apps = await Promise.all(
  docs.map(async ({ subject, object }) => {
    const stem = subject.value.replace(/\.ujg\.json(ld)?$/, "");
    const store = await read(`${stem}.requests.ttl`);
    if (!store) return null;
    const one = (s, p) => store.getObjects(s, p, null)[0];
    const num = (s, p) => Number(one(s, p)?.value ?? 0);
    const id = (term) => term?.value.split("#").pop().replace(/Shape$/, "");
    const shapes = {};
    for (const s of store.getSubjects(SH + "property", null, null)) {
      shapes[id(s)] = {
        classes: store.getObjects(s, SH + "targetClass", null).map((c) => c.value),
        fields: store
          .getObjects(s, SH + "property", null)
          .sort((a, b) => num(a, SH + "order") - num(b, SH + "order"))
          .map((p) => {
            const node = one(p, SH + "node"), note = one(p, SH + "description")?.value;
            return {
              path: one(p, SH + "path").value,
              ...(node ? { node: id(node) } : { type: one(p, SH + "datatype")?.value.split("#").pop() ?? "IRI" }),
              ...(num(p, SH + "minCount") > 0 && { always: true }),
              ...(!one(p, SH + "maxCount") && { many: true }),
              ...(note && { note }),
            };
          }),
      };
    }
    // Each combination of method, place and shape once; the steps come from journey-actions.json.
    const uses = new Map();
    for (const a of store.getObjects(null, SDO + "potentialAction", null)) {
      const t = one(a, SDO + "target"), use = { method: one(t, SDO + "httpMethod")?.value ?? "", at: one(t, SDO + "urlTemplate")?.value ?? "", shape: id(one(a, DCT + "conformsTo")) };
      const key = `${use.method} ${use.at} ${use.shape}`, had = uses.get(key);
      if (had) had.requests++;
      else uses.set(key, { ...use, requests: 1, source: one(a, DCT + "source")?.value });
    }
    return { app: object.value, slug: stem.split("/").pop(), shapes, uses: [...uses.values()] };
  })
);
const out = apps.filter(Boolean);
writeFileSync("public/journey-shapes.json", JSON.stringify(out));
writeFileSync("src/pages/ideas/apps-with-data.json", JSON.stringify(out.map((a) => a.app), null, 1) + "\n");
const count = (f) => out.reduce((n, a) => n + f(a), 0);
console.log(out.length, "apps,", count((a) => Object.keys(a.shapes).length), "shapes,", count((a) => Object.values(a.shapes).reduce((n, s) => n + s.fields.length, 0)), "fields,", count((a) => a.uses.reduce((n, u) => n + u.requests, 0)), "requests");
