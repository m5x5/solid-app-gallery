import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import { fileURLToPath } from "node:url";
import { Parser, Store } from "n3";
import { createServer } from "vite";

const EX = "http://example.org#";
const CDATA = "https://solidproject.solidcommunity.net/catalog/data#";
const ADA = "https://ada.test/profile/card#me";
const EVE = "https://eve.test/profile/card#me";
const CATALOG = `@prefix ex: <${EX}> . @prefix con: <https://solidproject.solidcommunity.net/catalog/taxonomy#> . @prefix schema: <http://schema.org/> . @prefix dcterms: <http://purl.org/dc/terms/> . @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
<${CDATA}Notes_1> a ex:Software ; ex:name "Notes" ; ex:subType con:PodApp ; ex:author <${ADA}> ; ex:landingPage <https://notes.test/> .
<${CDATA}Other_1> a ex:Software ; ex:name "Other" ; ex:subType con:PodApp .
<${ADA}> a ex:Person ; ex:name "Ada" .
`;
let files; // url → body, on the signed-in side
let open; // urls anyone can read
let calls;
let refuseAcl;

const isOpen = (u) => {
  // The nearest rules count, as in Web Access Control.
  for (let at = u; ; at = at.replace(/[^/]+\/?$/, "")) {
    if (files.has(`${at}.acl`)) return /foaf\/0\.1\/Agent/.test(files.get(`${at}.acl`));
    if (open.has(at)) return true;
    if (/^https:\/\/[^/]+\/$/.test(at)) return false;
  }
};
globalThis.galleryFetch = async (input, init = {}) => {
  const url = String(input?.url ?? input);
  const method = init.method ?? "GET";
  calls.push({ url, method, body: init.body });
  if (method === "PUT") {
    if (url.endsWith(".acl") && refuseAcl) return new Response("", { status: 403 });
    files.set(url, String(init.body));
    return new Response(null, { status: 205 });
  }
  if (method === "POST") {
    const at = `${url}note-${calls.length}`;
    files.set(at, String(init.body));
    return new Response(null, { status: 201, headers: { location: at } });
  }
  if (url.endsWith("/")) return new Response("<> a <http://www.w3.org/ns/ldp#Container>.", { headers: { "content-type": "text/turtle" } });
  return files.has(url) ? new Response(files.get(url), { headers: { "content-type": "text/turtle" } }) : new Response("", { status: 404 });
};
const realFetch = globalThis.fetch;
globalThis.fetch = async (input) => new Response("", { status: isOpen(String(input?.url ?? input)) ? 200 : 401 });

const server = await createServer({
  configFile: false,
  logLevel: "silent",
  server: { middlewareMode: true },
  optimizeDeps: { noDiscovery: true, include: [] },
  resolve: { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } },
  plugins: [{
    name: "mock-auth",
    enforce: "pre",
    resolveId(id) {
      if (id.endsWith("solid-auth")) return "\0mock-auth";
      if (id.endsWith("sai-storage")) return "\0mock-storage";
    },
    load(id) {
      if (id === "\0mock-auth") return `export const CLIENT_ID = "https://example.test/client"; export const solidFetch = (...a) => globalThis.galleryFetch(...a);`;
      if (id === "\0mock-storage") return `export const galleryStorageRoot = async (webId) => new URL("/solid-gallery/", webId).href; export const storageRoot = async () => undefined;`;
    },
  }],
});
const data = await server.ssrLoadModule("/src/lib/solid-data.ts");
const { CATALOG_URL } = await server.ssrLoadModule("/src/config.ts");
const { NotTheirApp } = await server.ssrLoadModule("/src/lib/catalog-values.ts");
after(async () => {
  globalThis.fetch = realFetch;
  await server.close();
});
beforeEach(() => {
  files = new Map([[CATALOG_URL, CATALOG]]);
  open = new Set();
  calls = [];
  refuseAcl = false;
});

const catalog = () => new Store(new Parser({ baseIRI: CATALOG_URL }).parse(files.get(CATALOG_URL)));
const values = (id, p) => catalog().getObjects(id, EX + p, null).map((o) => o.value);
const sub = (more) => ({ id: `${CDATA}New_1`, name: "New", subType: "PodApp", ...more });
const publish = (s, by = EVE, confirmed) => data.publishSubmissionToCatalog(s, "https://eve.test/s.ttl", { by, at: "2026-12-29T10:00:00Z" }, confirmed);

test("an ordinary submission is published and everything else stays", async () => {
  const id = await publish(sub({ description: 'Says "hi"\r\nand \\ more', landingPage: "https://new.test/a?b=1&c=ü", authorWebId: EVE, status: "Production" }));
  assert.deepEqual(values(id, "description"), ['Says "hi"\r\nand \\ more']);
  assert.deepEqual(values(id, "landingPage"), ["https://new.test/a?b=1&c=ü"]);
  assert.deepEqual(values(`${CDATA}Notes_1`, "landingPage"), ["https://notes.test/"]);
});

const attack = `https://x.test/> . <${CDATA}Other_1> ex:deleted "yes" . <https://x.test/`;
for (const [what, bad] of Object.entries({
  "address that says something about another app": { landingPage: attack },
  "repository": { repository: attack },
  "author": { authorWebId: attack },
  "category": { subType: `PodApp . <${CDATA}Other_1> ex:deleted "yes" . <x:y> a con:PodApp` },
  "status": { status: `Production ; ex:deleted "yes"` },
  "id": { id: `${CDATA}New_1> ex:deleted "yes" . <x:y` },
  "broken address": { landingPage: "https://exa mple.test" },
  "script address": { landingPage: "javascript:alert(1)" },
  "screenshot's id": { id: `${CDATA}Notes_1#screenshot-1` },
  "missing name": { name: " " },
}))
  test(`refuses a submission with a bad value: ${what}`, async () => {
    await assert.rejects(publish(sub(bad)));
    assert.equal(files.get(CATALOG_URL), CATALOG);
  });

test("someone else's app is only replaced when the moderator confirms it", async () => {
  const taken = sub({ id: `${CDATA}Notes_1`, name: "Notes", landingPage: "https://eve.test/" });
  await assert.rejects(publish(taken), NotTheirApp);
  await assert.rejects(publish(taken, undefined), NotTheirApp);
  assert.equal(files.get(CATALOG_URL), CATALOG);
  await publish(taken, ADA);
  assert.deepEqual(values(`${CDATA}Notes_1`, "landingPage"), ["https://eve.test/"]);
  files.set(CATALOG_URL, CATALOG);
  await publish(taken, EVE, true);
  assert.deepEqual(values(`${CDATA}Notes_1`, "landingPage"), ["https://eve.test/"]);
});

test("the id of a person can't be used for an app", async () => {
  await assert.rejects(publish(sub({ id: ADA }), ADA, true), /not an app/);
});

test("edits by moderators are checked too", async () => {
  await assert.rejects(data.setAppLinks(`${CDATA}Notes_1`, { landingPage: "https://a b" }));
  await assert.rejects(data.addAppAuthor(`${CDATA}Notes_1`, attack));
  await assert.rejects(data.updateAppRecord(`${CDATA}Notes_1`, { repository: "nope" }));
  assert.equal(files.get(CATALOG_URL), CATALOG);
});

const note = (visibility) => data.addComment(ADA, "Ada", "app::0", "just for me", visibility);
const PRIVATE = "https://ada.test/solid-gallery/private-comments/";

test("a private note in a public folder is locked before it is written", async () => {
  open.add("https://ada.test/solid-gallery/");
  const c = await note("private");
  assert.ok(!isOpen(c.id));
  const acl = calls.findIndex((x) => x.url === `${PRIVATE}.acl` && x.method === "PUT");
  assert.ok(acl >= 0 && acl < calls.findIndex((x) => x.method === "POST"), "rules first");
  assert.ok(isOpen("https://ada.test/solid-gallery/screens/"), "the rest stays as it was");
  assert.equal(calls.filter((x) => x.method === "POST").length, 1, "nobody is told about it");
});

test("a note that can't be made private is not saved", async () => {
  open.add("https://ada.test/solid-gallery/");
  refuseAcl = true;
  await assert.rejects(note("private"), /not saved/);
  assert.ok(!calls.some((x) => x.method === "POST"));
});

test("a pod that is private already keeps its rules", async () => {
  await note("private");
  assert.ok(!calls.some((x) => x.url.endsWith(".acl")));
});

test("public comments still reach the gallery and its moderators", async () => {
  await note("public");
  assert.equal(calls.filter((x) => x.method === "POST").length, 2);
  assert.ok(!calls.some((x) => x.url.endsWith(".acl")));
});

test("the sitemap answers a Node request with full addresses", async () => {
  const sitemap = await server.ssrLoadModule("/api/sitemap.ts", {}).catch(async () => server.ssrLoadModule(fileURLToPath(new URL("../api/sitemap.ts", import.meta.url))));
  const mine = globalThis.fetch;
  for (const catalogAnswers of [true, false]) {
    globalThis.fetch = async () => new Response(CATALOG, { status: catalogAnswers ? 200 : 503 });
    const headers = {};
    let body = "";
    await sitemap.default({ url: "/sitemap.xml", headers: { host: "gallery.test", "x-forwarded-proto": "https" } }, { setHeader: (k, v) => (headers[k] = v), end: (b) => (body = b) });
    assert.match(headers["Content-Type"], /xml/);
    assert.ok(body.includes("<loc>https://gallery.test/screens</loc>"));
    assert.equal(body.includes("Notes_1"), catalogAnswers);
  }
  globalThis.fetch = mine;
});
